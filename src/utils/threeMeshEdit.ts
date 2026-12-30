import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { BooleanOperation } from '../types/three3d';

const MAX_CSG_TRIANGLES = 3500;
const BSP_EPS = 1e-4;

export interface UniqueVertexSet {
  positions: Float32Array; // unique [x,y,z,...]
  count: number;
  coordToGroup: Map<string, number>;
}

export interface UniqueEdgeItem {
  a: number;
  b: number;
  pA: THREE.Vector3;
  pB: THREE.Vector3;
  mid: THREE.Vector3;
}

function quantKey(x: number, y: number, z: number, prec = 1000): string {
  return `${Math.round(x * prec)}_${Math.round(y * prec)}_${Math.round(z * prec)}`;
}

function ensureNonIndexedWithUV(geo: THREE.BufferGeometry): THREE.BufferGeometry {
  const work = geo.index ? geo.toNonIndexed() : geo.clone();
  if (!work.getAttribute('normal')) work.computeVertexNormals();
  if (!work.getAttribute('uv')) {
    const pos = work.getAttribute('position');
    const uvs = new Float32Array(pos.count * 2);
    for (let i = 0; i < pos.count; i++) {
      uvs[i * 2] = pos.getX(i) * 0.5 + 0.5;
      uvs[i * 2 + 1] = pos.getY(i) * 0.5 + 0.5;
    }
    work.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  }
  return work;
}

export function extractUniqueVertices(geo: THREE.BufferGeometry): UniqueVertexSet {
  const pos = geo.getAttribute('position');
  const coordToGroup = new Map<string, number>();
  const coords: number[] = [];
  if (pos) {
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);
      const key = quantKey(x, y, z);
      if (!coordToGroup.has(key)) {
        coordToGroup.set(key, coords.length / 3);
        coords.push(x, y, z);
      }
    }
  }
  return {
    positions: new Float32Array(coords),
    count: coords.length / 3,
    coordToGroup,
  };
}

export function extractUniqueEdges(geo: THREE.BufferGeometry, angleLimit = 0): UniqueEdgeItem[] {
  const pos = geo.getAttribute('position');
  if (!pos) return [];
  const verts = extractUniqueVertices(geo);
  const edgeMap = new Map<string, { a: number; b: number; normals: THREE.Vector3[] }>();
  const v0 = new THREE.Vector3();
  const v1 = new THREE.Vector3();
  const v2 = new THREE.Vector3();
  const triN = new THREE.Vector3();
  const index = geo.index;
  const triCount = index ? Math.floor(index.count / 3) : Math.floor(pos.count / 3);

  const registerEdge = (iA: number, iB: number, n: THREE.Vector3) => {
    const kA = quantKey(pos.getX(iA), pos.getY(iA), pos.getZ(iA));
    const kB = quantKey(pos.getX(iB), pos.getY(iB), pos.getZ(iB));
    const gA = verts.coordToGroup.get(kA);
    const gB = verts.coordToGroup.get(kB);
    if (gA === undefined || gB === undefined || gA === gB) return;
    const lo = Math.min(gA, gB);
    const hi = Math.max(gA, gB);
    const eKey = `${lo}_${hi}`;
    const existing = edgeMap.get(eKey);
    if (existing) {
      existing.normals.push(n.clone());
    } else {
      edgeMap.set(eKey, { a: lo, b: hi, normals: [n.clone()] });
    }
  };

  for (let t = 0; t < triCount; t++) {
    const i0 = index ? index.getX(t * 3) : t * 3;
    const i1 = index ? index.getX(t * 3 + 1) : t * 3 + 1;
    const i2 = index ? index.getX(t * 3 + 2) : t * 3 + 2;
    v0.fromBufferAttribute(pos, i0);
    v1.fromBufferAttribute(pos, i1);
    v2.fromBufferAttribute(pos, i2);
    triN.subVectors(v1, v0).cross(v2.clone().sub(v0));
    if (triN.lengthSq() > 1e-10) triN.normalize();
    registerEdge(i0, i1, triN);
    registerEdge(i1, i2, triN);
    registerEdge(i2, i0, triN);
  }

  const cosThresh = angleLimit > 0 ? Math.cos(THREE.MathUtils.degToRad(angleLimit)) : 2;
  const out: UniqueEdgeItem[] = [];
  for (const e of edgeMap.values()) {
    if (angleLimit > 0 && e.normals.length >= 2) {
      if (e.normals[0].dot(e.normals[1]) > cosThresh) continue;
    }
    const pA = new THREE.Vector3(
      verts.positions[e.a * 3],
      verts.positions[e.a * 3 + 1],
      verts.positions[e.a * 3 + 2]
    );
    const pB = new THREE.Vector3(
      verts.positions[e.b * 3],
      verts.positions[e.b * 3 + 1],
      verts.positions[e.b * 3 + 2]
    );
    out.push({ a: e.a, b: e.b, pA, pB, mid: pA.clone().add(pB).multiplyScalar(0.5) });
  }
  return out;
}

/**
 * Translates all vertices in geometry by a local vector offset.
 * Callers pair this with offsetting mesh.position by the rotated inverse
 * to move the pivot/origin without visually jumping the mesh.
 */
export function shiftGeometryOrigin(
  geo: THREE.BufferGeometry,
  shiftLocal: THREE.Vector3
): THREE.BufferGeometry {
  const next = geo.clone();
  next.translate(shiftLocal.x, shiftLocal.y, shiftLocal.z);
  next.computeBoundingBox();
  next.computeBoundingSphere();
  return next;
}

function getTargetFaceSet(
  triCount: number,
  selectedFaces: number[] | null
): Set<number> {
  if (selectedFaces && selectedFaces.length > 0) {
    return new Set(selectedFaces.filter((i) => i >= 0 && i < triCount));
  }
  // If no explicit face selected in Object mode, target top-most faces automatically
  const s = new Set<number>();
  for (let i = 0; i < triCount; i++) s.add(i);
  return s;
}

export interface ExtrudeDetailedResult {
  geometry: THREE.BufferGeometry;
  previewGeometry: THREE.BufferGeometry;
  outlineSegments: number[];
  capFaceIndices: number[];
  avgNormal: THREE.Vector3;
  faceCenter: THREE.Vector3;
}

export function extrudeGeometryFacesDetailed(
  geo: THREE.BufferGeometry,
  faceIndices: number[] | null,
  distance = 0.45,
  opts?: { previewOnly?: boolean }
): ExtrudeDetailedResult {
  const work = ensureNonIndexedWithUV(geo);
  const pos = work.getAttribute('position');
  const uv = work.getAttribute('uv');
  const triCount = Math.floor(pos.count / 3);
  const previewOnly = Boolean(opts?.previewOnly);

  let targetSet: Set<number>;
  if (faceIndices && faceIndices.length > 0) {
    targetSet = getTargetFaceSet(triCount, faceIndices);
  } else {
    // Default smart extrude: pick all upward-facing (+Y) triangles
    targetSet = new Set<number>();
    const a = new THREE.Vector3();
    const b = new THREE.Vector3();
    const c = new THREE.Vector3();
    const e1 = new THREE.Vector3();
    const e2 = new THREE.Vector3();
    const n = new THREE.Vector3();
    for (let t = 0; t < triCount; t++) {
      a.fromBufferAttribute(pos, t * 3);
      b.fromBufferAttribute(pos, t * 3 + 1);
      c.fromBufferAttribute(pos, t * 3 + 2);
      e1.subVectors(b, a);
      e2.subVectors(c, a);
      n.crossVectors(e1, e2);
      if (n.lengthSq() > 1e-12) {
        n.normalize();
        if (n.y > 0.65) targetSet.add(t);
      }
    }
    if (targetSet.size === 0 && triCount > 0) targetSet.add(0);
  }

  // Area-weighted average normal and centroid across selected region for cohesive extrusion
  const avgNormal = new THREE.Vector3();
  const faceCenter = new THREE.Vector3();
  let centerWeight = 0;
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  const e1 = new THREE.Vector3();
  const e2 = new THREE.Vector3();
  const n = new THREE.Vector3();
  for (const t of targetSet) {
    a.fromBufferAttribute(pos, t * 3);
    b.fromBufferAttribute(pos, t * 3 + 1);
    c.fromBufferAttribute(pos, t * 3 + 2);
    e1.subVectors(b, a);
    e2.subVectors(c, a);
    n.crossVectors(e1, e2);
    const area = n.length() * 0.5;
    avgNormal.add(n);
    if (area > 1e-9) {
      faceCenter.x += ((a.x + b.x + c.x) / 3) * area;
      faceCenter.y += ((a.y + b.y + c.y) / 3) * area;
      faceCenter.z += ((a.z + b.z + c.z) / 3) * area;
      centerWeight += area;
    }
  }
  if (avgNormal.lengthSq() < 1e-8) avgNormal.set(0, 1, 0);
  else avgNormal.normalize();
  if (centerWeight > 1e-9) faceCenter.multiplyScalar(1 / centerWeight);

  if (Math.abs(distance) < 1e-4) {
    work.computeVertexNormals();
    work.computeBoundingBox();
    work.computeBoundingSphere();
    return {
      geometry: work,
      previewGeometry: new THREE.BufferGeometry(),
      outlineSegments: [],
      capFaceIndices: Array.from(targetSet),
      avgNormal,
      faceCenter,
    };
  }

  // Detect outer boundary edges inside the selected face region
  const directedEdges = new Map<string, { p0: THREE.Vector3; p1: THREE.Vector3; count: number }>();
  const addDir = (p0: THREE.Vector3, p1: THREE.Vector3) => {
    const k0 = quantKey(p0.x, p0.y, p0.z);
    const k1 = quantKey(p1.x, p1.y, p1.z);
    if (k0 === k1) return;
    const revKey = `${k1}->${k0}`;
    if (directedEdges.has(revKey)) {
      directedEdges.get(revKey)!.count += 1;
    } else {
      const fwdKey = `${k0}->${k1}`;
      const existing = directedEdges.get(fwdKey);
      if (existing) existing.count += 1;
      else directedEdges.set(fwdKey, { p0: p0.clone(), p1: p1.clone(), count: 1 });
    }
  };

  for (const t of targetSet) {
    a.fromBufferAttribute(pos, t * 3);
    b.fromBufferAttribute(pos, t * 3 + 1);
    c.fromBufferAttribute(pos, t * 3 + 2);
    addDir(a, b);
    addDir(b, c);
    addDir(c, a);
  }

  const isInward = distance < 0;

  // True SOLID CSG Cut for negative Face Extrude (when committing, not dragging preview):
  // - Full-face push/pull shrinks/cuts the solid cleanly with zero leftover side skin.
  // - Inset/interior face push cuts a watertight solid recess pocket (or punches a full through-hole).
  if (isInward && !previewOnly && targetSet.size > 0 && triCount <= MAX_CSG_TRIANGLES) {
    const capEps = 0.002;
    const sideEps = 0.002;

    // Detect which boundary edges touch perpendicular outer side faces of the solid
    const nonSelectedEdgeNormals = new Map<string, THREE.Vector3[]>();
    const undirKey = (ka: string, kb: string) => (ka < kb ? `${ka}|${kb}` : `${kb}|${ka}`);
    const triNorm = new THREE.Vector3();
    for (let t = 0; t < triCount; t++) {
      if (targetSet.has(t)) continue;
      a.fromBufferAttribute(pos, t * 3);
      b.fromBufferAttribute(pos, t * 3 + 1);
      c.fromBufferAttribute(pos, t * 3 + 2);
      e1.subVectors(b, a);
      e2.subVectors(c, a);
      triNorm.crossVectors(e1, e2);
      if (triNorm.lengthSq() < 1e-12) continue;
      triNorm.normalize();
      const ka = quantKey(a.x, a.y, a.z);
      const kb = quantKey(b.x, b.y, b.z);
      const kc = quantKey(c.x, c.y, c.z);
      for (const [x, y] of [
        [ka, kb],
        [kb, kc],
        [kc, ka],
      ]) {
        const uk = undirKey(x, y);
        let list = nonSelectedEdgeNormals.get(uk);
        if (!list) {
          list = [];
          nonSelectedEdgeNormals.set(uk, list);
        }
        list.push(triNorm.clone());
      }
    }

    // Only expand boundary edges touching perpendicular outer walls (never nibble into coplanar inset borders!)
    const vertExpandMap = new Map<string, THREE.Vector3>();
    const accumulateExpand = (key: string, dir: THREE.Vector3) => {
      const existing = vertExpandMap.get(key);
      if (!existing) {
        vertExpandMap.set(key, dir.clone());
      } else {
        // Avoid doubling parallel segments along the same straight edge
        if (existing.dot(dir) < 0.95) {
          existing.add(dir);
        }
      }
    };

    for (const edge of directedEdges.values()) {
      if (edge.count !== 1) continue;
      const k0 = quantKey(edge.p0.x, edge.p0.y, edge.p0.z);
      const k1 = quantKey(edge.p1.x, edge.p1.y, edge.p1.z);
      const adjNorms = nonSelectedEdgeNormals.get(undirKey(k0, k1));
      const touchesPerpWall =
        adjNorms?.some((an) => Math.abs(an.dot(avgNormal)) < 0.35) ?? false;
      if (touchesPerpWall) {
        const edgeDir = new THREE.Vector3().subVectors(edge.p1, edge.p0);
        const outPerp = new THREE.Vector3().crossVectors(edgeDir, avgNormal);
        if (outPerp.lengthSq() > 1e-10) {
          outPerp.normalize();
          accumulateExpand(k0, outPerp);
          accumulateExpand(k1, outPerp);
        }
      }
    }

    const expandPt = (p: THREE.Vector3): THREE.Vector3 => {
      const k = quantKey(p.x, p.y, p.z);
      const shift = vertExpandMap.get(k);
      if (!shift) return p.clone();
      return p.clone().addScaledVector(shift, sideEps);
    };

    const cutPos: number[] = [];
    const cutUv: number[] = [];
    const _cw1 = new THREE.Vector3();
    const _cw2 = new THREE.Vector3();
    const _cwc = new THREE.Vector3();
    const pushCutTri = (p0: THREE.Vector3, p1: THREE.Vector3, p2: THREE.Vector3) => {
      _cw1.subVectors(p1, p0);
      _cw2.subVectors(p2, p0);
      _cwc.crossVectors(_cw1, _cw2);
      if (_cwc.lengthSq() < 1e-12) return;
      cutPos.push(p0.x, p0.y, p0.z, p1.x, p1.y, p1.z, p2.x, p2.y, p2.z);
      cutUv.push(0, 0, 1, 0, 0.5, 1);
    };

    // 1. Outer cap (+avgNormal, lifted slightly by +capEps)
    // 2. Inner cap (-avgNormal, pushed to exact distance)
    for (const t of targetSet) {
      const i0 = t * 3;
      const p0 = expandPt(new THREE.Vector3().fromBufferAttribute(pos, i0));
      const p1 = expandPt(new THREE.Vector3().fromBufferAttribute(pos, i0 + 1));
      const p2 = expandPt(new THREE.Vector3().fromBufferAttribute(pos, i0 + 2));
      const o0 = p0.clone().addScaledVector(avgNormal, capEps);
      const o1 = p1.clone().addScaledVector(avgNormal, capEps);
      const o2 = p2.clone().addScaledVector(avgNormal, capEps);
      const iA = p0.clone().addScaledVector(avgNormal, distance);
      const iB = p1.clone().addScaledVector(avgNormal, distance);
      const iC = p2.clone().addScaledVector(avgNormal, distance);
      pushCutTri(o0, o1, o2);
      pushCutTri(iA, iC, iB);
    }

    // 3. Cutter side walls (pointing STRICTLY OUTWARD from the cutter prism)
    for (const edge of directedEdges.values()) {
      if (edge.count !== 1) continue;
      const ep0 = expandPt(edge.p0);
      const ep1 = expandPt(edge.p1);
      const o0 = ep0.clone().addScaledVector(avgNormal, capEps);
      const o1 = ep1.clone().addScaledVector(avgNormal, capEps);
      const i0 = ep0.clone().addScaledVector(avgNormal, distance);
      const i1 = ep1.clone().addScaledVector(avgNormal, distance);
      pushCutTri(o0, i1, o1);
      pushCutTri(o0, i0, i1);
    }

    if (cutPos.length >= 12) {
      const cutterGeo = new THREE.BufferGeometry();
      cutterGeo.setAttribute('position', new THREE.Float32BufferAttribute(cutPos, 3));
      cutterGeo.setAttribute('uv', new THREE.Float32BufferAttribute(cutUv, 2));
      cutterGeo.computeVertexNormals();
      const ident = new THREE.Matrix4();
      const csgResult = computeBooleanCSG(work, cutterGeo, ident, 'difference');
      cutterGeo.dispose();

      const resPos = csgResult.getAttribute('position');
      if (resPos && resPos.count >= 9) {
        // Locate newly cut floor cap triangles at target depth so user can keep extruding/insetting seamlessly
        const floorPlanePt = faceCenter.clone().addScaledVector(avgNormal, distance);
        const foundCap: number[] = [];
        const rTriCount = Math.floor(resPos.count / 3);
        const ra = new THREE.Vector3();
        const rb = new THREE.Vector3();
        const rc = new THREE.Vector3();
        const re1 = new THREE.Vector3();
        const re2 = new THREE.Vector3();
        const rn = new THREE.Vector3();
        for (let t = 0; t < rTriCount; t++) {
          ra.fromBufferAttribute(resPos, t * 3);
          rb.fromBufferAttribute(resPos, t * 3 + 1);
          rc.fromBufferAttribute(resPos, t * 3 + 2);
          re1.subVectors(rb, ra);
          re2.subVectors(rc, ra);
          rn.crossVectors(re1, re2);
          if (rn.lengthSq() < 1e-12) continue;
          rn.normalize();
          if (rn.dot(avgNormal) > 0.96) {
            const distToFloor = Math.abs(ra.clone().sub(floorPlanePt).dot(avgNormal));
            if (distToFloor < 0.015) {
              foundCap.push(t);
            }
          }
        }
        work.dispose();
        return {
          geometry: csgResult,
          previewGeometry: new THREE.BufferGeometry(),
          outlineSegments: [],
          capFaceIndices: foundCap,
          avgNormal,
          faceCenter,
        };
      }
      csgResult.dispose();
    }
  }

  const outPos: number[] = [];
  const outUv: number[] = [];
  const prevPos: number[] = [];
  const outlineSegments: number[] = [];
  const capFaceIndices: number[] = [];
  const _w1 = new THREE.Vector3();
  const _w2 = new THREE.Vector3();
  const _wc = new THREE.Vector3();
  const pushTri = (
    p0: THREE.Vector3,
    p1: THREE.Vector3,
    p2: THREE.Vector3,
    u0: [number, number] = [0, 0],
    u1: [number, number] = [1, 0],
    u2: [number, number] = [0.5, 1],
    includeInPreview = false
  ): number => {
    _w1.subVectors(p1, p0);
    _w2.subVectors(p2, p0);
    _wc.crossVectors(_w1, _w2);
    if (_wc.lengthSq() < 1e-12) return -1;
    const triIdx = Math.floor(outPos.length / 9);
    outPos.push(p0.x, p0.y, p0.z, p1.x, p1.y, p1.z, p2.x, p2.y, p2.z);
    outUv.push(u0[0], u0[1], u1[0], u1[1], u2[0], u2[1]);
    if (includeInPreview) {
      prevPos.push(p0.x, p0.y, p0.z, p1.x, p1.y, p1.z, p2.x, p2.y, p2.z);
    }
    return triIdx;
  };

  for (let t = 0; t < triCount; t++) {
    const i0 = t * 3;
    a.fromBufferAttribute(pos, i0);
    b.fromBufferAttribute(pos, i0 + 1);
    c.fromBufferAttribute(pos, i0 + 2);
    const u0: [number, number] = [uv.getX(i0), uv.getY(i0)];
    const u1: [number, number] = [uv.getX(i0 + 1), uv.getY(i0 + 1)];
    const u2: [number, number] = [uv.getX(i0 + 2), uv.getY(i0 + 2)];
    const isCap = targetSet.has(t);
    if (isCap) {
      a.addScaledVector(avgNormal, distance);
      b.addScaledVector(avgNormal, distance);
      c.addScaledVector(avgNormal, distance);
    }
    const idx = pushTri(a, b, c, u0, u1, u2, isCap);
    if (isCap && idx >= 0) {
      capFaceIndices.push(idx);
    }
  }

  // Right-handed side walls: automatically orient OUTWARD for distance > 0
  // and INWARD (facing into the pocket, never back-face culled) for distance < 0.
  const vRepeat = Math.max(0.25, Math.abs(distance));
  const seenStrutKeys = new Set<string>();
  for (const edge of directedEdges.values()) {
    if (edge.count !== 1) continue;
    const e0 = edge.p0.clone().addScaledVector(avgNormal, distance);
    const e1 = edge.p1.clone().addScaledVector(avgNormal, distance);
    const edgeLen = Math.max(0.1, edge.p0.distanceTo(edge.p1));
    pushTri(edge.p0, edge.p1, e1, [0, 0], [edgeLen, 0], [edgeLen, vRepeat], true);
    pushTri(edge.p0, e1, e0, [0, 0], [edgeLen, vRepeat], [0, vRepeat], true);
    // Extruded cap boundary loop segment
    outlineSegments.push(e0.x, e0.y, e0.z, e1.x, e1.y, e1.z);
    // Vertical/normal connecting struts (deduped by corner key)
    const k0 = quantKey(edge.p0.x, edge.p0.y, edge.p0.z);
    if (!seenStrutKeys.has(k0)) {
      seenStrutKeys.add(k0);
      outlineSegments.push(edge.p0.x, edge.p0.y, edge.p0.z, e0.x, e0.y, e0.z);
    }
    const k1 = quantKey(edge.p1.x, edge.p1.y, edge.p1.z);
    if (!seenStrutKeys.has(k1)) {
      seenStrutKeys.add(k1);
      outlineSegments.push(edge.p1.x, edge.p1.y, edge.p1.z, e1.x, e1.y, e1.z);
    }
  }

  work.dispose();
  const result = new THREE.BufferGeometry();
  result.setAttribute('position', new THREE.Float32BufferAttribute(outPos, 3));
  result.setAttribute('uv', new THREE.Float32BufferAttribute(outUv, 2));
  result.computeVertexNormals();
  result.computeBoundingBox();
  result.computeBoundingSphere();

  const previewGeometry = new THREE.BufferGeometry();
  if (prevPos.length > 0) {
    previewGeometry.setAttribute('position', new THREE.Float32BufferAttribute(prevPos, 3));
    previewGeometry.computeVertexNormals();
  }

  return {
    geometry: result,
    previewGeometry,
    outlineSegments,
    capFaceIndices,
    avgNormal,
    faceCenter,
  };
}

export function extrudeGeometryFaces(
  geo: THREE.BufferGeometry,
  faceIndices: number[] | null,
  distance = 0.45
): THREE.BufferGeometry {
  const res = extrudeGeometryFacesDetailed(geo, faceIndices, distance);
  res.previewGeometry.dispose();
  return res.geometry;
}

/**
 * Extrudes selected edges outward/inward along the average adjacent face normal, creating clean quad strips.
 */
export function extrudeEdgesGeometry(
  geo: THREE.BufferGeometry,
  selectedEdges: { pA: THREE.Vector3; pB: THREE.Vector3 }[],
  distance = 0.45
): THREE.BufferGeometry {
  const base = ensureNonIndexedWithUV(geo);
  if (selectedEdges.length === 0 || Math.abs(distance) < 1e-4) return base;

  const pos = base.getAttribute('position');
  const triCount = Math.floor(pos.count / 3);
  const edgeNormalSum = new Map<string, THREE.Vector3>();
  const undir = (k1: string, k2: string) => (k1 < k2 ? `${k1}|${k2}` : `${k2}|${k1}`);
  const p0 = new THREE.Vector3();
  const p1 = new THREE.Vector3();
  const p2 = new THREE.Vector3();
  const n = new THREE.Vector3();

  for (let t = 0; t < triCount; t++) {
    p0.fromBufferAttribute(pos, t * 3);
    p1.fromBufferAttribute(pos, t * 3 + 1);
    p2.fromBufferAttribute(pos, t * 3 + 2);
    n.subVectors(p1, p0).cross(p2.clone().sub(p0));
    if (n.lengthSq() < 1e-12) continue;
    n.normalize();
    const ks = [quantizePosKey(p0), quantizePosKey(p1), quantizePosKey(p2)];
    for (let k = 0; k < 3; k++) {
      const ek = undir(ks[k], ks[(k + 1) % 3]);
      let acc = edgeNormalSum.get(ek);
      if (!acc) {
        acc = new THREE.Vector3();
        edgeNormalSum.set(ek, acc);
      }
      acc.add(n);
    }
  }

  const newPos: number[] = [];
  const newUv: number[] = [];
  const _w1 = new THREE.Vector3();
  const _w2 = new THREE.Vector3();
  const _wc = new THREE.Vector3();
  const push = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, ua: [number, number], ub: [number, number], uc: [number, number]) => {
    _w1.subVectors(b, a);
    _w2.subVectors(c, a);
    _wc.crossVectors(_w1, _w2);
    if (_wc.lengthSq() < 1e-12) return;
    newPos.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
    newUv.push(ua[0], ua[1], ub[0], ub[1], uc[0], uc[1]);
  };

  for (const e of selectedEdges) {
    const ek = undir(quantizePosKey(e.pA), quantizePosKey(e.pB));
    const dir = edgeNormalSum.get(ek)?.clone() ?? new THREE.Vector3(0, 1, 0);
    if (dir.lengthSq() < 1e-8) dir.set(0, 1, 0);
    else dir.normalize();
    const a2 = e.pA.clone().addScaledVector(dir, distance);
    const b2 = e.pB.clone().addScaledVector(dir, distance);
    const edgeLen = Math.max(0.1, e.pA.distanceTo(e.pB));
    const vRep = Math.max(0.1, Math.abs(distance));
    if (distance < 0) {
      push(e.pA, b2, e.pB, [0, 0], [edgeLen, vRep], [edgeLen, 0]);
      push(e.pA, a2, b2, [0, 0], [0, vRep], [edgeLen, vRep]);
    } else {
      push(e.pA, e.pB, b2, [0, 0], [edgeLen, 0], [edgeLen, vRep]);
      push(e.pA, b2, a2, [0, 0], [edgeLen, vRep], [0, vRep]);
    }
  }

  if (newPos.length === 0) return base;
  const patch = new THREE.BufferGeometry();
  patch.setAttribute('position', new THREE.Float32BufferAttribute(newPos, 3));
  patch.setAttribute('uv', new THREE.Float32BufferAttribute(newUv, 2));
  for (const attr of Object.keys(base.attributes)) {
    if (attr !== 'position' && attr !== 'normal' && attr !== 'uv') base.deleteAttribute(attr);
  }
  patch.computeVertexNormals();
  const merged = mergeGeometries([base, patch], false);
  base.dispose();
  patch.dispose();
  if (!merged) return ensureNonIndexedWithUV(geo);
  merged.computeVertexNormals();
  merged.computeBoundingBox();
  merged.computeBoundingSphere();
  return merged;
}

/**
 * Extrudes (pushes) selected vertices along their averaged surface normal.
 */
export function extrudeVerticesGeometry(
  geo: THREE.BufferGeometry,
  selectedVertexPositions: THREE.Vector3[],
  distance = 0.35
): THREE.BufferGeometry {
  const work = ensureNonIndexedWithUV(geo);
  if (selectedVertexPositions.length === 0 || Math.abs(distance) < 1e-4) return work;
  work.computeVertexNormals();
  const pos = work.getAttribute('position');
  const norm = work.getAttribute('normal');
  const selKeys = new Set(selectedVertexPositions.map((p) => quantizePosKey(p)));

  const normalSum = new Map<string, THREE.Vector3>();
  const v = new THREE.Vector3();
  const n = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const k = quantizePosKey(v);
    if (!selKeys.has(k)) continue;
    n.fromBufferAttribute(norm, i);
    let acc = normalSum.get(k);
    if (!acc) {
      acc = new THREE.Vector3();
      normalSum.set(k, acc);
    }
    acc.add(n);
  }

  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const k = quantizePosKey(v);
    const dir = normalSum.get(k);
    if (!dir) continue;
    const u = dir.clone();
    if (u.lengthSq() < 1e-8) u.set(0, 1, 0);
    else u.normalize();
    v.addScaledVector(u, distance);
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  pos.needsUpdate = true;
  work.computeVertexNormals();
  work.computeBoundingBox();
  work.computeBoundingSphere();
  return work;
}

export type InsetMode = 'boundary' | 'individual';

export interface InsetOptions {
  /** Multi-face mode: 'boundary' merges connected coplanar faces into one outer frame; 'individual' insets each logical face separately. */
  mode?: InsetMode;
  /** Optional depth offset along the face normal (default 0 keeps the inset strictly coplanar / flat). */
  depth?: number;
}

interface RegionTri {
  idx: number;
  verts: [THREE.Vector3, THREE.Vector3, THREE.Vector3];
  uvs: [THREE.Vector2, THREE.Vector2, THREE.Vector2];
  keys: [string, string, string];
  normal: THREE.Vector3;
  area: number;
}

function quantizePosKey(v: THREE.Vector3): string {
  const s = 10000;
  return `${Math.round(v.x * s)}_${Math.round(v.y * s)}_${Math.round(v.z * s)}`;
}

function signedArea2D(pts: THREE.Vector2[]): number {
  let sum = 0;
  const n = pts.length;
  for (let i = 0; i < n; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % n];
    sum += a.x * b.y - b.x * a.y;
  }
  return sum * 0.5;
}

function pointInTri2D(
  p: THREE.Vector2,
  a: THREE.Vector2,
  b: THREE.Vector2,
  c: THREE.Vector2
): [number, number, number] | null {
  const v0x = c.x - a.x;
  const v0y = c.y - a.y;
  const v1x = b.x - a.x;
  const v1y = b.y - a.y;
  const v2x = p.x - a.x;
  const v2y = p.y - a.y;
  const dot00 = v0x * v0x + v0y * v0y;
  const dot01 = v0x * v1x + v0y * v1y;
  const dot02 = v0x * v2x + v0y * v2y;
  const dot11 = v1x * v1x + v1y * v1y;
  const dot12 = v1x * v2x + v1y * v2y;
  const denom = dot00 * dot11 - dot01 * dot01;
  if (Math.abs(denom) < 1e-12) return null;
  const inv = 1 / denom;
  const w = (dot11 * dot02 - dot01 * dot12) * inv;
  const v = (dot00 * dot12 - dot01 * dot02) * inv;
  const u = 1 - v - w;
  if (u >= -1e-4 && v >= -1e-4 && w >= -1e-4) {
    return [u, v, w];
  }
  return null;
}

function buildPlaneBasis(normal: THREE.Vector3): { U: THREE.Vector3; V: THREE.Vector3 } {
  const ref = Math.abs(normal.y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0);
  const U = new THREE.Vector3().crossVectors(ref, normal).normalize();
  const V = new THREE.Vector3().crossVectors(normal, U).normalize();
  return { U, V };
}

function findCornerIndices2D(pts: THREE.Vector2[]): number[] {
  const corners: number[] = [];
  const n = pts.length;
  for (let i = 0; i < n; i++) {
    const prev = pts[(i - 1 + n) % n];
    const cur = pts[i];
    const next = pts[(i + 1) % n];
    const d1x = cur.x - prev.x;
    const d1y = cur.y - prev.y;
    const d2x = next.x - cur.x;
    const d2y = next.y - cur.y;
    const l1 = Math.hypot(d1x, d1y);
    const l2 = Math.hypot(d2x, d2y);
    if (l1 < 1e-6 || l2 < 1e-6) continue;
    const cross = Math.abs(d1x * d2y - d1y * d2x) / (l1 * l2);
    const dot = (d1x * d2x + d1y * d2y) / (l1 * l2);
    if (!(cross < 1e-3 && dot > 0.99)) {
      corners.push(i);
    }
  }
  return corners;
}

function isConvexQuad2D(pts: THREE.Vector2[]): boolean {
  if (pts.length !== 4) return false;
  let sign = 0;
  for (let i = 0; i < 4; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % 4];
    const c = pts[(i + 2) % 4];
    const cross = (b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x);
    if (Math.abs(cross) < 1e-6) return false;
    const s = cross > 0 ? 1 : -1;
    if (sign === 0) sign = s;
    else if (s !== sign) return false;
  }
  return true;
}

/**
 * Computes uniform perpendicular inward offset (miter) for a simple 2D polygon loop.
 * - CCW loops (outer boundary) offset inward.
 * - CW loops (holes) offset outward into the surrounding solid region.
 * Automatically clamps distance so edges never invert or create overlapping corners.
 */
function offsetLoopUniform2D(loop: THREE.Vector2[], requestedDist: number): THREE.Vector2[] | null {
  const n = loop.length;
  if (n < 3) return null;

  const dirs: THREE.Vector2[] = [];
  const lengths: number[] = [];
  const normals: THREE.Vector2[] = [];
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;

  for (let i = 0; i < n; i++) {
    const p = loop[i];
    const q = loop[(i + 1) % n];
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.y > maxY) maxY = p.y;
    const dx = q.x - p.x;
    const dy = q.y - p.y;
    const len = Math.hypot(dx, dy);
    if (len < 1e-6) return null;
    const dir = new THREE.Vector2(dx / len, dy / len);
    dirs.push(dir);
    lengths.push(len);
    // For CCW outer loops (-dy, dx) points strictly inward; for CW holes it points into the solid.
    normals.push(new THREE.Vector2(-dir.y, dir.x));
  }

  const miters: THREE.Vector2[] = [];
  for (let i = 0; i < n; i++) {
    const nPrev = normals[(i - 1 + n) % n];
    const nCur = normals[i];
    const bis = new THREE.Vector2(nPrev.x + nCur.x, nPrev.y + nCur.y);
    const bisLen = bis.length();
    if (bisLen < 1e-5) {
      miters.push(nCur.clone());
    } else {
      bis.divideScalar(bisLen);
      const cosHalf = bis.x * nCur.x + bis.y * nCur.y;
      const scale = Math.abs(cosHalf) > 0.2 ? Math.min(3.5, 1 / cosHalf) : 1.0;
      miters.push(bis.multiplyScalar(scale));
    }
  }

  const isOutward = requestedDist < 0;
  const absReq = Math.abs(requestedDist);
  if (absReq < 1e-4) return null;

  const areaSign = Math.sign(signedArea2D(loop));
  const buildWith = (dist: number) =>
    loop.map((p, i) => new THREE.Vector2(p.x + miters[i].x * dist, p.y + miters[i].y * dist));

  // For inward (positive) offsets clamp tightly against bounding span + edge collapse rate.
  // For outward (negative) offsets expand freely along exact perpendicular miters.
  const spanMin = Math.min(maxX - minX, maxY - minY);
  let safeAbs = isOutward
    ? Math.max(0.002, Math.min(absReq, 50))
    : Math.max(0.002, Math.min(absReq, spanMin * 0.46));

  if (!isOutward) {
    for (let i = 0; i < n; i++) {
      const m0 = miters[i];
      const m1 = miters[(i + 1) % n];
      const d = dirs[i];
      // Rate at which edge i shrinks per unit inward offset distance
      const shrinkRate = (m0.x * d.x + m0.y * d.y) - (m1.x * d.x + m1.y * d.y);
      if (shrinkRate > 1e-5) {
        safeAbs = Math.min(safeAbs, (lengths[i] * 0.9) / shrinkRate);
      }
    }
  } else {
    // Prevent concave outward edges from inverting
    for (let i = 0; i < n; i++) {
      const m0 = miters[i];
      const m1 = miters[(i + 1) % n];
      const d = dirs[i];
      const shrinkRate = -((m0.x * d.x + m0.y * d.y) - (m1.x * d.x + m1.y * d.y));
      if (shrinkRate > 1e-5) {
        safeAbs = Math.min(safeAbs, (lengths[i] * 0.9) / shrinkRate);
      }
    }
  }

  let testAbs = Math.max(0.001, safeAbs);
  for (let attempt = 0; attempt < 8; attempt++) {
    const signedDist = isOutward ? -testAbs : testAbs;
    const candidate = buildWith(signedDist);
    // Validate no edge inverted and loop orientation preserved
    let valid = Math.sign(signedArea2D(candidate)) === areaSign && Math.abs(signedArea2D(candidate)) > 1e-7;
    if (valid) {
      for (let i = 0; i < n; i++) {
        const a = candidate[i];
        const b = candidate[(i + 1) % n];
        const dot = (b.x - a.x) * dirs[i].x + (b.y - a.y) * dirs[i].y;
        if (dot <= 1e-5) {
          valid = false;
          break;
        }
      }
    }
    if (valid) return candidate;
    testAbs *= 0.65;
  }

  return null;
}

export function insetGeometryFacesDetailed(
  geo: THREE.BufferGeometry,
  faceIndices: number[] | null,
  amount = 0.16,
  options?: InsetOptions
): {
  geometry: THREE.BufferGeometry;
  previewGeometry: THREE.BufferGeometry;
  innerFaceIndices: number[];
  outlineSegments: number[];
} {
  const work = ensureNonIndexedWithUV(geo);
  const pos = work.getAttribute('position');
  const uv = work.getAttribute('uv');
  const triCount = Math.floor(pos.count / 3);
  const rawAmt = Number.isFinite(amount) ? amount : 0.16;
  const isOutward = rawAmt < 0;
  const insetDist = Math.abs(rawAmt) < 0.0005 ? 0 : rawAmt;
  const mode: InsetMode = options?.mode === 'individual' ? 'individual' : 'boundary';
  const depth = Number.isFinite(options?.depth) ? (options!.depth as number) : 0;

  let targetSet: Set<number>;
  if (faceIndices && faceIndices.length > 0) {
    targetSet = getTargetFaceSet(triCount, faceIndices);
  } else {
    targetSet = new Set<number>();
    for (let t = 0; t < triCount; t++) targetSet.add(t);
  }

  const outPos: number[] = [];
  const outUv: number[] = [];
  const prevPos: number[] = [];
  const innerFaceIndices: number[] = [];
  const borderFaceIndices: number[] = [];
  const outlineSegments: number[] = [];
  const newPolyEdges: number[] = [];
  const _e1 = new THREE.Vector3();
  const _e2 = new THREE.Vector3();
  const _cross = new THREE.Vector3();

  // If offset is 0, return clean unchanged geometry with no outline offset
  if (insetDist === 0 && Math.abs(depth) < 1e-5) {
    work.computeVertexNormals();
    work.computeBoundingBox();
    work.computeBoundingSphere();
    return {
      geometry: work,
      previewGeometry: new THREE.BufferGeometry(),
      innerFaceIndices: Array.from(targetSet),
      outlineSegments,
    };
  }

  // Strictly drop any zero-area / degenerate triangle
  const pushCleanTri = (
    p0: THREE.Vector3,
    p1: THREE.Vector3,
    p2: THREE.Vector3,
    u0: THREE.Vector2,
    u1: THREE.Vector2,
    u2: THREE.Vector2,
    role: 'untouched' | 'inner' | 'border' = 'untouched'
  ) => {
    _e1.subVectors(p1, p0);
    _e2.subVectors(p2, p0);
    _cross.crossVectors(_e1, _e2);
    if (_cross.lengthSq() < 1e-12) return;
    const triIdx = Math.floor(outPos.length / 9);
    if (role === 'inner') innerFaceIndices.push(triIdx);
    if (role === 'border') borderFaceIndices.push(triIdx);
    outPos.push(p0.x, p0.y, p0.z, p1.x, p1.y, p1.z, p2.x, p2.y, p2.z);
    outUv.push(u0.x, u0.y, u1.x, u1.y, u2.x, u2.y);
    if (role === 'inner' || role === 'border') {
      prevPos.push(p0.x, p0.y, p0.z, p1.x, p1.y, p1.z, p2.x, p2.y, p2.z);
    }
  };

  // Helper to push a crisp visible polygon edge into preview outline & Edged Faces metadata
  const pushPolyEdge = (a: THREE.Vector3, b: THREE.Vector3) => {
    outlineSegments.push(a.x, a.y, a.z, b.x, b.y, b.z);
    newPolyEdges.push(a.x, a.y, a.z, b.x, b.y, b.z);
  };

  // Pre-build triangle records for targetSet
  const triRecords = new Map<number, RegionTri>();
  const edgeToTris = new Map<string, number[]>();

  const undirEdgeKey = (k1: string, k2: string) => (k1 < k2 ? `${k1}|${k2}` : `${k2}|${k1}`);

  for (let t = 0; t < triCount; t++) {
    const i0 = t * 3;
    const p0 = new THREE.Vector3().fromBufferAttribute(pos, i0);
    const p1 = new THREE.Vector3().fromBufferAttribute(pos, i0 + 1);
    const p2 = new THREE.Vector3().fromBufferAttribute(pos, i0 + 2);
    const u0 = new THREE.Vector2(uv.getX(i0), uv.getY(i0));
    const u1 = new THREE.Vector2(uv.getX(i0 + 1), uv.getY(i0 + 1));
    const u2 = new THREE.Vector2(uv.getX(i0 + 2), uv.getY(i0 + 2));

    if (!targetSet.has(t)) {
      pushCleanTri(p0, p1, p2, u0, u1, u2);
      continue;
    }

    const e1 = new THREE.Vector3().subVectors(p1, p0);
    const e2 = new THREE.Vector3().subVectors(p2, p0);
    const n = new THREE.Vector3().crossVectors(e1, e2);
    const area2 = n.length();
    if (area2 < 1e-8) continue;
    n.divideScalar(area2);

    const k0 = quantizePosKey(p0);
    const k1 = quantizePosKey(p1);
    const k2 = quantizePosKey(p2);

    triRecords.set(t, {
      idx: t,
      verts: [p0, p1, p2],
      uvs: [u0, u1, u2],
      keys: [k0, k1, k2],
      normal: n,
      area: area2 * 0.5,
    });

    const edges: [string, string][] = [
      [k0, k1],
      [k1, k2],
      [k2, k0],
    ];
    for (const [ka, kb] of edges) {
      const ek = undirEdgeKey(ka, kb);
      let list = edgeToTris.get(ek);
      if (!list) {
        list = [];
        edgeToTris.set(ek, list);
      }
      list.push(t);
    }
  }

  // Group triangles into planar regions depending on InsetMode
  const regions: RegionTri[][] = [];
  const assigned = new Set<number>();

  if (mode === 'individual') {
    // Pair coplanar triangles that share a diagonal edge into clean convex quads
    for (const [tIdx, rec] of triRecords.entries()) {
      if (assigned.has(tIdx)) continue;
      assigned.add(tIdx);

      let paired: RegionTri | null = null;
      const triEdges: [number, number][] = [
        [0, 1],
        [1, 2],
        [2, 0],
      ];
      for (const [ei, ej] of triEdges) {
        const ka = rec.keys[ei];
        const kb = rec.keys[ej];
        const ek = undirEdgeKey(ka, kb);
        const neighs = edgeToTris.get(ek);
        if (!neighs) continue;
        for (const nIdx of neighs) {
          if (nIdx === tIdx || assigned.has(nIdx)) continue;
          const nRec = triRecords.get(nIdx);
          if (!nRec) continue;
          if (rec.normal.dot(nRec.normal) < 0.992) continue;

          // Find opposite vertex of each triangle across shared edge (ka, kb)
          const oppAIdx = 3 - ei - ej;
          const nPosA = nRec.keys.indexOf(ka);
          const nPosB = nRec.keys.indexOf(kb);
          if (nPosA === -1 || nPosB === -1) continue;
          const oppBIdx = 3 - nPosA - nPosB;

          const avgN = rec.normal.clone().add(nRec.normal).normalize();
          const { U, V } = buildPlaneBasis(avgN);
          const O = rec.verts[0];
          const to2D = (p: THREE.Vector3) =>
            new THREE.Vector2(
              (p.x - O.x) * U.x + (p.y - O.y) * U.y + (p.z - O.z) * U.z,
              (p.x - O.x) * V.x + (p.y - O.y) * V.y + (p.z - O.z) * V.z
            );

          // Ordered quad around perimeter: oppA -> va -> oppB -> vb
          const quad2D = [
            to2D(rec.verts[oppAIdx]),
            to2D(rec.verts[ei]),
            to2D(nRec.verts[oppBIdx]),
            to2D(rec.verts[ej]),
          ];
          if (isConvexQuad2D(quad2D)) {
            paired = nRec;
            break;
          }
        }
        if (paired) break;
      }

      if (paired) {
        assigned.add(paired.idx);
        regions.push([rec, paired]);
      } else {
        regions.push([rec]);
      }
    }
  } else {
    // Connected / Outer Boundary Inset: merge adjacent coplanar selected triangles
    for (const [startIdx, startRec] of triRecords.entries()) {
      if (assigned.has(startIdx)) continue;
      const group: RegionTri[] = [];
      const queue: number[] = [startIdx];
      assigned.add(startIdx);
      const seedNormal = startRec.normal;
      const seedOrigin = startRec.verts[0];

      while (queue.length > 0) {
        const curIdx = queue.pop()!;
        const cur = triRecords.get(curIdx)!;
        group.push(cur);

        for (let k = 0; k < 3; k++) {
          const ka = cur.keys[k];
          const kb = cur.keys[(k + 1) % 3];
          const neighs = edgeToTris.get(undirEdgeKey(ka, kb));
          if (!neighs) continue;
          for (const nIdx of neighs) {
            if (assigned.has(nIdx)) continue;
            const nRec = triRecords.get(nIdx);
            if (!nRec) continue;
            if (seedNormal.dot(nRec.normal) < 0.985) continue;
            // Verify strict coplanarity
            const delta = new THREE.Vector3().subVectors(nRec.verts[0], seedOrigin);
            if (Math.abs(delta.dot(seedNormal)) > 0.015) continue;
            assigned.add(nIdx);
            queue.push(nIdx);
          }
        }
      }
      regions.push(group);
    }
  }

  // Fallback helper for non-planar/closed single-triangle edge cases
  const emitSingleTriUniformInset = (rec: RegionTri) => {
    const N = rec.normal;
    const { U, V } = buildPlaneBasis(N);
    const O = rec.verts[0];
    const to2D = (p: THREE.Vector3) =>
      new THREE.Vector2(
        (p.x - O.x) * U.x + (p.y - O.y) * U.y + (p.z - O.z) * U.z,
        (p.x - O.x) * V.x + (p.y - O.y) * V.y + (p.z - O.z) * V.z
      );
    const p2 = rec.verts.map(to2D);
    if (signedArea2D(p2) < 0) p2.reverse();
    const inner2 = offsetLoopUniform2D(p2, insetDist);
    if (!inner2) {
      pushCleanTri(rec.verts[0], rec.verts[1], rec.verts[2], rec.uvs[0], rec.uvs[1], rec.uvs[2]);
      return;
    }
    const liftOuter = (pt: THREE.Vector2) =>
      O.clone().addScaledVector(U, pt.x).addScaledVector(V, pt.y);
    const liftInner = (pt: THREE.Vector2) =>
      O.clone().addScaledVector(U, pt.x).addScaledVector(V, pt.y).addScaledVector(N, depth);
    const sampleUv = (pt: THREE.Vector2) => {
      const bary = pointInTri2D(pt, p2[0], p2[1], p2[2]);
      if (bary) {
        return new THREE.Vector2(
          rec.uvs[0].x * bary[0] + rec.uvs[1].x * bary[1] + rec.uvs[2].x * bary[2],
          rec.uvs[0].y * bary[0] + rec.uvs[1].y * bary[1] + rec.uvs[2].y * bary[2]
        );
      }
      return rec.uvs[0].clone();
    };
    const P = p2.map(liftOuter);
    const Q = inner2.map(liftInner);
    const UP = p2.map(sampleUv);
    const UQ = inner2.map(sampleUv);

    pushCleanTri(Q[0], Q[1], Q[2], UQ[0], UQ[1], UQ[2], 'inner');
    for (let i = 0; i < 3; i++) {
      const j = (i + 1) % 3;
      pushPolyEdge(P[i], P[j]);
      pushPolyEdge(Q[i], Q[j]);
      pushPolyEdge(P[i], Q[i]);
      if (isOutward) {
        // Flip border quad winding so outward flange faces +N
        pushCleanTri(P[i], Q[i], Q[j], UP[i], UQ[i], UQ[j], 'border');
        pushCleanTri(P[i], Q[j], P[j], UP[i], UQ[j], UP[j], 'border');
      } else {
        pushCleanTri(P[i], P[j], Q[j], UP[i], UP[j], UQ[j], 'border');
        pushCleanTri(P[i], Q[j], Q[i], UP[i], UQ[j], UQ[i], 'border');
      }
    }
  };

  // Process every planar region with exact uniform miter border + ShapeUtils triangulation
  for (const group of regions) {
    if (group.length === 1) {
      emitSingleTriUniformInset(group[0]);
      continue;
    }

    // Area-weighted region normal
    const N = new THREE.Vector3();
    for (const r of group) N.addScaledVector(r.normal, r.area);
    if (N.lengthSq() < 1e-10) {
      for (const r of group) {
        pushCleanTri(r.verts[0], r.verts[1], r.verts[2], r.uvs[0], r.uvs[1], r.uvs[2]);
      }
      continue;
    }
    N.normalize();

    const { U, V } = buildPlaneBasis(N);
    const O = group[0].verts[0].clone();
    const to2D = (p: THREE.Vector3) =>
      new THREE.Vector2(
        (p.x - O.x) * U.x + (p.y - O.y) * U.y + (p.z - O.z) * U.z,
        (p.x - O.x) * V.x + (p.y - O.y) * V.y + (p.z - O.z) * V.z
      );
    const liftOuter = (pt: THREE.Vector2) =>
      O.clone().addScaledVector(U, pt.x).addScaledVector(V, pt.y);
    const liftInner = (pt: THREE.Vector2) =>
      O.clone().addScaledVector(U, pt.x).addScaledVector(V, pt.y).addScaledVector(N, depth);

    // Collect directed half-edges inside region to extract exact outer & hole boundary loops
    const directedCounts = new Map<string, number>();
    const edgeData = new Map<string, { from: string; to: string; pFrom: THREE.Vector3; pTo: THREE.Vector3; uFrom: THREE.Vector2 }>();
    const vertexPosMap = new Map<string, THREE.Vector3>();
    const vertexUvMap = new Map<string, THREE.Vector2>();

    const dirKey = (a: string, b: string) => `${a}->${b}`;

    for (const r of group) {
      for (let i = 0; i < 3; i++) {
        const j = (i + 1) % 3;
        const ka = r.keys[i];
        const kb = r.keys[j];
        vertexPosMap.set(ka, r.verts[i]);
        vertexUvMap.set(ka, r.uvs[i]);
        const dk = dirKey(ka, kb);
        directedCounts.set(dk, (directedCounts.get(dk) || 0) + 1);
        if (!edgeData.has(dk)) {
          edgeData.set(dk, { from: ka, to: kb, pFrom: r.verts[i], pTo: r.verts[j], uFrom: r.uvs[i] });
        }
      }
    }

    // Build boundary adjacency (edges whose opposite direction is missing)
    const outAdj = new Map<string, string[]>();
    let boundaryEdgeCount = 0;
    for (const [dk, count] of directedCounts.entries()) {
      const info = edgeData.get(dk)!;
      const revCount = directedCounts.get(dirKey(info.to, info.from)) || 0;
      if (count > revCount) {
        let list = outAdj.get(info.from);
        if (!list) {
          list = [];
          outAdj.set(info.from, list);
        }
        for (let c = 0; c < count - revCount; c++) {
          list.push(info.to);
          boundaryEdgeCount++;
        }
      }
    }

    // Closed region with no boundary (e.g. entire sphere selected in boundary mode) -> inset individually
    if (boundaryEdgeCount === 0) {
      for (const r of group) emitSingleTriUniformInset(r);
      continue;
    }

    // Chain directed boundary edges into simple closed loops
    const rawLoops: THREE.Vector2[][] = [];
    const usedFromTo = new Map<string, number>();

    const consumeEdge = (from: string, to: string) => {
      const k = dirKey(from, to);
      usedFromTo.set(k, (usedFromTo.get(k) || 0) + 1);
    };

    const availableTargets = (from: string) => {
      const targets = outAdj.get(from) || [];
      const avail: string[] = [];
      const tempCount = new Map<string, number>();
      for (const t of targets) {
        const k = dirKey(from, t);
        const used = usedFromTo.get(k) || 0;
        const seen = tempCount.get(k) || 0;
        if (seen >= used) avail.push(t);
        tempCount.set(k, seen + 1);
      }
      return avail;
    };

    for (const [startKey] of outAdj.entries()) {
      while (true) {
        const firstChoices = availableTargets(startKey);
        if (firstChoices.length === 0) break;

        const loopKeys: string[] = [startKey];
        let prev = startKey;
        let cur = firstChoices[0];
        consumeEdge(prev, cur);

        let guard = 0;
        while (cur !== startKey && guard < boundaryEdgeCount + 4) {
          guard++;
          loopKeys.push(cur);
          const nexts = availableTargets(cur);
          if (nexts.length === 0) break;

          let chosen = nexts[0];
          if (nexts.length > 1) {
            // Choose sharpest CCW left turn to keep loops non-crossing at pinch vertices
            const pPrev = to2D(vertexPosMap.get(prev)!);
            const pCur = to2D(vertexPosMap.get(cur)!);
            const inDir = pCur.clone().sub(pPrev).normalize();
            let bestScore = -Infinity;
            for (const cand of nexts) {
              const pCand = to2D(vertexPosMap.get(cand)!);
              const outDir = pCand.clone().sub(pCur).normalize();
              const angle = Math.atan2(
                inDir.x * outDir.y - inDir.y * outDir.x,
                inDir.x * outDir.x + inDir.y * outDir.y
              );
              if (angle > bestScore) {
                bestScore = angle;
                chosen = cand;
              }
            }
          }
          prev = cur;
          cur = chosen;
          consumeEdge(prev, cur);
        }

        if (loopKeys.length >= 3) {
          // Preserve all collinear boundary vertices so segmented sides stay 100% watertight (zero T-junctions!)
          const pts2 = loopKeys.map((k) => to2D(vertexPosMap.get(k)!));
          // Drop only exact zero-length duplicates while keeping segment grid divisions
          const cleaned: THREE.Vector2[] = [];
          for (let i = 0; i < pts2.length; i++) {
            const cur = pts2[i];
            const prev = cleaned.length > 0 ? cleaned[cleaned.length - 1] : pts2[pts2.length - 1];
            if (cur.distanceToSquared(prev) > 1e-10) {
              cleaned.push(cur);
            }
          }
          if (cleaned.length >= 3 && Math.abs(signedArea2D(cleaned)) > 1e-7) {
            rawLoops.push(cleaned);
          }
        }
      }
    }

    if (rawLoops.length === 0) {
      for (const r of group) emitSingleTriUniformInset(r);
      continue;
    }

    // Prepare 2D triangle array for exact planar UV sampling
    const tris2D = group.map((r) => ({
      p: [to2D(r.verts[0]), to2D(r.verts[1]), to2D(r.verts[2])] as [THREE.Vector2, THREE.Vector2, THREE.Vector2],
      u: r.uvs,
    }));

    const sampleRegionUv = (pt: THREE.Vector2): THREE.Vector2 => {
      for (const t of tris2D) {
        const bary = pointInTri2D(pt, t.p[0], t.p[1], t.p[2]);
        if (bary) {
          return new THREE.Vector2(
            t.u[0].x * bary[0] + t.u[1].x * bary[1] + t.u[2].x * bary[2],
            t.u[0].y * bary[0] + t.u[1].y * bary[1] + t.u[2].y * bary[2]
          );
        }
      }
      // Fallback: nearest original vertex UV
      let bestD = Infinity;
      let bestUv = tris2D[0].u[0];
      for (const t of tris2D) {
        for (let k = 0; k < 3; k++) {
          const d = t.p[k].distanceToSquared(pt);
          if (d < bestD) {
            bestD = d;
            bestUv = t.u[k];
          }
        }
      }
      return bestUv.clone();
    };

    // Separate outer CCW loops and CW hole loops
    const outerLoops = rawLoops.filter((l) => signedArea2D(l) > 0);
    const holeLoops = rawLoops.filter((l) => signedArea2D(l) < 0);

    // Offset every loop with exact uniform perpendicular miter distance
    let regionOk = true;
    const processedOuters: { outer: THREE.Vector2[]; inner: THREE.Vector2[] }[] = [];
    const processedHoles: { outer: THREE.Vector2[]; inner: THREE.Vector2[] }[] = [];

    for (const ol of outerLoops) {
      const il = offsetLoopUniform2D(ol, insetDist);
      if (!il) {
        regionOk = false;
        break;
      }
      processedOuters.push({ outer: ol, inner: il });
    }
    if (regionOk) {
      for (const hl of holeLoops) {
        const il = offsetLoopUniform2D(hl, insetDist);
        if (!il) {
          regionOk = false;
          break;
        }
        processedHoles.push({ outer: hl, inner: il });
      }
    }

    if (!regionOk || processedOuters.length === 0) {
      for (const r of group) emitSingleTriUniformInset(r);
      continue;
    }

    // Emit clean border frame quads for every outer loop & hole loop (handles both inside & outside offset!)
    const emitBorderQuads = (outer2: THREE.Vector2[], inner2: THREE.Vector2[]) => {
      const n = outer2.length;
      const P = outer2.map(liftOuter);
      const Q = inner2.map(liftInner);
      const UP = outer2.map(sampleRegionUv);
      const UQ = inner2.map(sampleRegionUv);
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n;
        pushPolyEdge(P[i], P[j]);
        pushPolyEdge(Q[i], Q[j]);
        pushPolyEdge(P[i], Q[i]);
        if (isOutward) {
          // Flip border quad winding so expanded outer flange faces +N cleanly
          pushCleanTri(P[i], Q[i], Q[j], UP[i], UQ[i], UQ[j], 'border');
          pushCleanTri(P[i], Q[j], P[j], UP[i], UQ[j], UP[j], 'border');
        } else {
          pushCleanTri(P[i], P[j], Q[j], UP[i], UP[j], UQ[j], 'border');
          pushCleanTri(P[i], Q[j], Q[i], UP[i], UQ[j], UQ[i], 'border');
        }
      }
    };

    for (const p of processedOuters) emitBorderQuads(p.outer, p.inner);
    for (const h of processedHoles) emitBorderQuads(h.outer, h.inner);

    // Triangulate inner flat face(s) cleanly:
    // - Structured 4-corner grid (Coons patch) for boxes/planes/rectangles -> ZERO spiderweb triangle fans!
    // - ShapeUtils fallback for concave polygons & shapes with holes.
    const primaryOuter = isOutward ? processedOuters[0].outer : processedOuters[0].inner;
    const allHoleInners = isOutward
      ? processedHoles.map((h) => h.outer)
      : processedHoles.map((h) => h.inner);

    const emitCleanCap = (contour: THREE.Vector2[], holes: THREE.Vector2[][]) => {
      const liftFn = isOutward ? liftOuter : liftInner;
      if (holes.length === 0) {
        const corners = findCornerIndices2D(contour);
        if (corners.length === 4) {
          const n = contour.length;
          const [c0, c1, c2, c3] = corners;
          const collectChain = (start: number, end: number) => {
            const chain: THREE.Vector2[] = [];
            let idx = start;
            while (true) {
              chain.push(contour[idx]);
              if (idx === end) break;
              idx = (idx + 1) % n;
            }
            return chain;
          };
          const s0 = collectChain(c0, c1); // bottom: c0 -> c1
          const s1 = collectChain(c1, c2); // right:  c1 -> c2
          const s2 = collectChain(c2, c3).reverse(); // top: c0-side -> c1-side
          const s3 = collectChain(c3, c0).reverse(); // left: bottom -> top
          if (s0.length === s2.length && s1.length === s3.length && s0.length >= 2 && s1.length >= 2) {
            const nx = s0.length - 1;
            const ny = s1.length - 1;
            const grid2D: THREE.Vector2[][] = [];
            const grid3D: THREE.Vector3[][] = [];
            const gridUV: THREE.Vector2[][] = [];
            const p00 = s0[0];
            const p10 = s0[nx];
            const p11 = s2[nx];
            const p01 = s2[0];
            for (let v = 0; v <= ny; v++) {
              const tv = v / ny;
              const row2: THREE.Vector2[] = [];
              const row3: THREE.Vector3[] = [];
              const rowU: THREE.Vector2[] = [];
              for (let u = 0; u <= nx; u++) {
                const tu = u / nx;
                const pt = new THREE.Vector2(
                  (1 - tv) * s0[u].x + tv * s2[u].x + (1 - tu) * s3[v].x + tu * s1[v].x -
                    ((1 - tu) * (1 - tv) * p00.x + tu * (1 - tv) * p10.x + tu * tv * p11.x + (1 - tu) * tv * p01.x),
                  (1 - tv) * s0[u].y + tv * s2[u].y + (1 - tu) * s3[v].y + tu * s1[v].y -
                    ((1 - tu) * (1 - tv) * p00.y + tu * (1 - tv) * p10.y + tu * tv * p11.y + (1 - tu) * tv * p01.y)
                );
                row2.push(pt);
                row3.push(liftFn(pt));
                rowU.push(sampleRegionUv(pt));
              }
              grid2D.push(row2);
              grid3D.push(row3);
              gridUV.push(rowU);
            }
            // Emit clean internal quad grid lines so segmented caps stay neat
            for (let v = 0; v <= ny; v++) {
              for (let u = 0; u < nx; u++) {
                if (v > 0 && v < ny) pushPolyEdge(grid3D[v][u], grid3D[v][u + 1]);
              }
            }
            for (let u = 0; u <= nx; u++) {
              for (let v = 0; v < ny; v++) {
                if (u > 0 && u < nx) pushPolyEdge(grid3D[v][u], grid3D[v + 1][u]);
              }
            }
            for (let v = 0; v < ny; v++) {
              for (let u = 0; u < nx; u++) {
                const a3 = grid3D[v][u], b3 = grid3D[v][u + 1], c3p = grid3D[v + 1][u + 1], d3 = grid3D[v + 1][u];
                const aU = gridUV[v][u], bU = gridUV[v][u + 1], cU = gridUV[v + 1][u + 1], dU = gridUV[v + 1][u];
                const a2 = grid2D[v][u], b2 = grid2D[v][u + 1], c2p = grid2D[v + 1][u + 1];
                const area = (b2.x - a2.x) * (c2p.y - a2.y) - (b2.y - a2.y) * (c2p.x - a2.x);
                if (area >= 0) {
                  pushCleanTri(a3, b3, c3p, aU, bU, cU, 'inner');
                  pushCleanTri(a3, c3p, d3, aU, cU, dU, 'inner');
                } else {
                  pushCleanTri(a3, c3p, b3, aU, cU, bU, 'inner');
                  pushCleanTri(a3, d3, c3p, aU, dU, cU, 'inner');
                }
              }
            }
            return;
          }
        }
      }
      const faces = THREE.ShapeUtils.triangulateShape(contour, holes);
      const allPts = contour.slice();
      for (const h of holes) allPts.push(...h);
      const all3D = allPts.map(liftFn);
      const allUv = allPts.map(sampleRegionUv);

      for (const [ia, ib, ic] of faces) {
        const p2a = allPts[ia];
        const p2b = allPts[ib];
        const p2c = allPts[ic];
        const area2D = (p2b.x - p2a.x) * (p2c.y - p2a.y) - (p2b.y - p2a.y) * (p2c.x - p2a.x);
        if (Math.abs(area2D) < 1e-8) continue;
        if (area2D > 0) {
          pushCleanTri(all3D[ia], all3D[ib], all3D[ic], allUv[ia], allUv[ib], allUv[ic], 'inner');
        } else {
          pushCleanTri(all3D[ia], all3D[ic], all3D[ib], allUv[ia], allUv[ic], allUv[ib], 'inner');
        }
      }
    };

    emitCleanCap(primaryOuter, allHoleInners);
    for (let k = 1; k < processedOuters.length; k++) {
      emitCleanCap(isOutward ? processedOuters[k].outer : processedOuters[k].inner, []);
    }
  }

  work.dispose();
  const result = new THREE.BufferGeometry();
  result.setAttribute('position', new THREE.Float32BufferAttribute(outPos, 3));
  result.setAttribute('uv', new THREE.Float32BufferAttribute(outUv, 2));
  result.computeVertexNormals();
  result.computeBoundingBox();
  result.computeBoundingSphere();

  // Merge clean non-diagonal polygon edge segments so Edged Faces (F4) keeps flat inset borders razor-sharp
  const prevEdges = geo.userData?.polyEdges as Float32Array | undefined;
  const combinedLen = (prevEdges ? prevEdges.length : 0) + newPolyEdges.length;
  if (combinedLen > 0) {
    const mergedEdges = new Float32Array(combinedLen);
    if (prevEdges) mergedEdges.set(prevEdges, 0);
    mergedEdges.set(newPolyEdges, prevEdges ? prevEdges.length : 0);
    result.userData.polyEdges = mergedEdges;
  }

  // Store exact inner & border face regions so future clicks cleanly select the red inner face like 3ds Max
  const regionsMeta: { triIndices: number[]; label: string }[] = [];
  if (innerFaceIndices.length > 0) {
    regionsMeta.push({
      triIndices: innerFaceIndices,
      label: isOutward ? 'Inset Center Face' : 'Inset Inner Face',
    });
  }
  if (borderFaceIndices.length > 0) {
    regionsMeta.push({
      triIndices: borderFaceIndices,
      label: isOutward ? 'Inset Outer Border' : 'Inset Border Frame',
    });
  }
  if (regionsMeta.length > 0) {
    result.userData.insetRegions = regionsMeta;
  }

  const previewGeometry = new THREE.BufferGeometry();
  if (prevPos.length > 0) {
    previewGeometry.setAttribute('position', new THREE.Float32BufferAttribute(prevPos, 3));
    previewGeometry.computeVertexNormals();
  }

  return { geometry: result, previewGeometry, innerFaceIndices, outlineSegments };
}

export function insetGeometryFaces(
  geo: THREE.BufferGeometry,
  faceIndices: number[] | null,
  amount = 0.16,
  options?: InsetOptions
): THREE.BufferGeometry {
  const res = insetGeometryFacesDetailed(geo, faceIndices, amount, options);
  res.previewGeometry.dispose();
  return res.geometry;
}

/**
 * Slices every triangle crossed by a coordinate plane along X/Y/Z (Loop Cut / Knife).
 */
export function loopCutGeometry(
  geo: THREE.BufferGeometry,
  axis: 'x' | 'y' | 'z' = 'y',
  ratio = 0.5
): THREE.BufferGeometry {
  const work = ensureNonIndexedWithUV(geo);
  work.computeBoundingBox();
  const bb = work.boundingBox!;
  const minVal = axis === 'x' ? bb.min.x : axis === 'y' ? bb.min.y : bb.min.z;
  const maxVal = axis === 'x' ? bb.max.x : axis === 'y' ? bb.max.y : bb.max.z;
  const cutCoord = THREE.MathUtils.lerp(minVal, maxVal, THREE.MathUtils.clamp(ratio, 0.05, 0.95));

  const pos = work.getAttribute('position');
  const uv = work.getAttribute('uv');
  const triCount = Math.floor(pos.count / 3);
  const outPos: number[] = [];
  const outUv: number[] = [];
  const _w1 = new THREE.Vector3();
  const _w2 = new THREE.Vector3();
  const _wc = new THREE.Vector3();

  const getC = (v: THREE.Vector3) => (axis === 'x' ? v.x : axis === 'y' ? v.y : v.z);
  const setC = (v: THREE.Vector3, val: number) => {
    if (axis === 'x') v.x = val;
    else if (axis === 'y') v.y = val;
    else v.z = val;
  };
  const pushTri = (
    p0: THREE.Vector3,
    p1: THREE.Vector3,
    p2: THREE.Vector3,
    u0: THREE.Vector2,
    u1: THREE.Vector2,
    u2: THREE.Vector2
  ) => {
    _w1.subVectors(p1, p0);
    _w2.subVectors(p2, p0);
    _wc.crossVectors(_w1, _w2);
    if (_wc.lengthSq() < 1e-12) return;
    outPos.push(p0.x, p0.y, p0.z, p1.x, p1.y, p1.z, p2.x, p2.y, p2.z);
    outUv.push(u0.x, u0.y, u1.x, u1.y, u2.x, u2.y);
  };

  for (let t = 0; t < triCount; t++) {
    const i0 = t * 3;
    const pts = [
      new THREE.Vector3().fromBufferAttribute(pos, i0),
      new THREE.Vector3().fromBufferAttribute(pos, i0 + 1),
      new THREE.Vector3().fromBufferAttribute(pos, i0 + 2),
    ];
    const uvs = [
      new THREE.Vector2(uv.getX(i0), uv.getY(i0)),
      new THREE.Vector2(uv.getX(i0 + 1), uv.getY(i0 + 1)),
      new THREE.Vector2(uv.getX(i0 + 2), uv.getY(i0 + 2)),
    ];
    const dists = pts.map((p) => {
      const d = getC(p) - cutCoord;
      if (Math.abs(d) < 1e-5) {
        setC(p, cutCoord);
        return 0;
      }
      return d;
    });
    const posSide = dists.filter((d) => d > BSP_EPS).length;
    const negSide = dists.filter((d) => d < -BSP_EPS).length;

    if (posSide === 0 || negSide === 0) {
      pushTri(pts[0], pts[1], pts[2], uvs[0], uvs[1], uvs[2]);
      continue;
    }

    const clipPoly = (sign: 1 | -1) => {
      const rp: THREE.Vector3[] = [];
      const ru: THREE.Vector2[] = [];
      for (let i = 0; i < 3; i++) {
        const j = (i + 1) % 3;
        const pA = pts[i];
        const pB = pts[j];
        const uA = uvs[i];
        const uB = uvs[j];
        const dA = dists[i] * sign;
        const dB = dists[j] * sign;
        if (dA >= -BSP_EPS) {
          rp.push(pA);
          ru.push(uA);
        }
        if ((dA > BSP_EPS && dB < -BSP_EPS) || (dA < -BSP_EPS && dB > BSP_EPS)) {
          const frac = dA / (dA - dB);
          const mid = pA.clone().lerp(pB, frac);
          setC(mid, cutCoord);
          rp.push(mid);
          ru.push(uA.clone().lerp(uB, frac));
        }
      }
      for (let k = 1; k < rp.length - 1; k++) {
        pushTri(rp[0], rp[k], rp[k + 1], ru[0], ru[k], ru[k + 1]);
      }
    };

    clipPoly(1);
    clipPoly(-1);
  }

  work.dispose();
  const result = new THREE.BufferGeometry();
  result.setAttribute('position', new THREE.Float32BufferAttribute(outPos, 3));
  result.setAttribute('uv', new THREE.Float32BufferAttribute(outUv, 2));
  result.computeVertexNormals();
  result.computeBoundingBox();
  result.computeBoundingSphere();
  return result;
}

/* -------------------------------------------------------------------------- */
/* True CAD Edge Bevel / Chamfer (1 segment = flat chamfer, 2+ = smooth arc)  */
/* -------------------------------------------------------------------------- */

export interface BevelOptions {
  segments?: number;
  selectedEdges?: { pA: THREE.Vector3; pB: THREE.Vector3 }[];
}

function pointToSegmentDistSq(p: THREE.Vector3, a: THREE.Vector3, b: THREE.Vector3): number {
  const abx = b.x - a.x;
  const aby = b.y - a.y;
  const abz = b.z - a.z;
  const lenSq = abx * abx + aby * aby + abz * abz;
  if (lenSq < 1e-12) return p.distanceToSquared(a);
  const t = Math.max(
    0,
    Math.min(1, ((p.x - a.x) * abx + (p.y - a.y) * aby + (p.z - a.z) * abz) / lenSq)
  );
  const cx = a.x + abx * t - p.x;
  const cy = a.y + aby * t - p.y;
  const cz = a.z + abz * t - p.z;
  return cx * cx + cy * cy + cz * cz;
}

function sampleRegionUvFromTris(
  tris: RegionTri[],
  pt2D: THREE.Vector2,
  to2D: (p: THREE.Vector3) => THREE.Vector2
): THREE.Vector2 {
  for (const t of tris) {
    const a2 = to2D(t.verts[0]);
    const b2 = to2D(t.verts[1]);
    const c2 = to2D(t.verts[2]);
    const bary = pointInTri2D(pt2D, a2, b2, c2);
    if (bary) {
      return new THREE.Vector2(
        t.uvs[0].x * bary[0] + t.uvs[1].x * bary[1] + t.uvs[2].x * bary[2],
        t.uvs[0].y * bary[0] + t.uvs[1].y * bary[1] + t.uvs[2].y * bary[2]
      );
    }
  }
  const ref = tris[0];
  return ref ? ref.uvs[0].clone() : new THREE.Vector2(0, 0);
}

/**
 * Splits sharp edges between coplanar flat faces into a flat chamfer (segments = 1)
 * or a smooth rounded quadratic arc (segments >= 2) with watertight corners.
 */
export function bevelEditGeometryDetailed(
  geo: THREE.BufferGeometry,
  amount = 0.08,
  options?: BevelOptions
): { geometry: THREE.BufferGeometry; beveledEdges: number } {
  const work = ensureNonIndexedWithUV(geo);
  const pos = work.getAttribute('position');
  const uv = work.getAttribute('uv');
  const triCount = Math.floor(pos.count / 3);
  const segments = Math.max(1, Math.min(6, Math.round(options?.segments ?? 1)));
  const reqWidth = Math.max(0.005, Math.min(0.4, Number.isFinite(amount) ? amount : 0.08));
  const selEdges = options?.selectedEdges && options.selectedEdges.length > 0 ? options.selectedEdges : null;

  const undirEdgeKey = (k1: string, k2: string) => (k1 < k2 ? `${k1}|${k2}` : `${k2}|${k1}`);

  // 1. Collect valid triangles and edge adjacency
  const triRecords = new Map<number, RegionTri>();
  const triEdgeToTris = new Map<string, number[]>();
  const _e1 = new THREE.Vector3();
  const _e2 = new THREE.Vector3();

  for (let t = 0; t < triCount; t++) {
    const i0 = t * 3;
    const p0 = new THREE.Vector3().fromBufferAttribute(pos, i0);
    const p1 = new THREE.Vector3().fromBufferAttribute(pos, i0 + 1);
    const p2 = new THREE.Vector3().fromBufferAttribute(pos, i0 + 2);
    _e1.subVectors(p1, p0);
    _e2.subVectors(p2, p0);
    const n = new THREE.Vector3().crossVectors(_e1, _e2);
    const area2 = n.length();
    if (area2 < 1e-8) continue;
    n.divideScalar(area2);
    const u0 = new THREE.Vector2(uv.getX(i0), uv.getY(i0));
    const u1 = new THREE.Vector2(uv.getX(i0 + 1), uv.getY(i0 + 1));
    const u2 = new THREE.Vector2(uv.getX(i0 + 2), uv.getY(i0 + 2));
    const k0 = quantizePosKey(p0);
    const k1 = quantizePosKey(p1);
    const k2 = quantizePosKey(p2);
    triRecords.set(t, {
      idx: t,
      verts: [p0, p1, p2],
      uvs: [u0, u1, u2],
      keys: [k0, k1, k2],
      normal: n,
      area: area2 * 0.5,
    });
    const pairs: [string, string][] = [
      [k0, k1],
      [k1, k2],
      [k2, k0],
    ];
    for (const [ka, kb] of pairs) {
      const ek = undirEdgeKey(ka, kb);
      let list = triEdgeToTris.get(ek);
      if (!list) {
        list = [];
        triEdgeToTris.set(ek, list);
      }
      list.push(t);
    }
  }

  // 2. Group coplanar adjacent triangles into flat face regions
  interface FlatRegion {
    idx: number;
    tris: RegionTri[];
    normal: THREE.Vector3;
    origin: THREE.Vector3;
    U: THREE.Vector3;
    V: THREE.Vector3;
    outer3D: THREE.Vector3[];
    outerKeys: string[];
    outer2D: THREE.Vector2[];
    holes3D: THREE.Vector3[][];
    holesKeys: string[][];
    holes2D: THREE.Vector2[][];
    minSpan: number;
    beveledOuter: THREE.Vector3[];
  }

  const regions: FlatRegion[] = [];
  const assigned = new Set<number>();

  for (const [startIdx, startRec] of triRecords.entries()) {
    if (assigned.has(startIdx)) continue;
    const group: RegionTri[] = [];
    const queue = [startIdx];
    assigned.add(startIdx);
    const seedNormal = startRec.normal;
    const seedOrigin = startRec.verts[0];

    while (queue.length > 0) {
      const curIdx = queue.pop()!;
      const cur = triRecords.get(curIdx)!;
      group.push(cur);
      for (let k = 0; k < 3; k++) {
        const ek = undirEdgeKey(cur.keys[k], cur.keys[(k + 1) % 3]);
        const neighs = triEdgeToTris.get(ek);
        if (!neighs) continue;
        for (const nIdx of neighs) {
          if (assigned.has(nIdx)) continue;
          const nRec = triRecords.get(nIdx);
          if (!nRec) continue;
          if (seedNormal.dot(nRec.normal) < 0.985) continue;
          const d = new THREE.Vector3().subVectors(nRec.verts[0], seedOrigin);
          if (Math.abs(d.dot(seedNormal)) > 0.015) continue;
          assigned.add(nIdx);
          queue.push(nIdx);
        }
      }
    }

    // Average area-weighted normal
    const N = new THREE.Vector3();
    for (const tr of group) N.addScaledVector(tr.normal, tr.area);
    if (N.lengthSq() < 1e-10) continue;
    N.normalize();
    const { U, V } = buildPlaneBasis(N);
    const O = group[0].verts[0].clone();
    const to2D = (p: THREE.Vector3) =>
      new THREE.Vector2(
        (p.x - O.x) * U.x + (p.y - O.y) * U.y + (p.z - O.z) * U.z,
        (p.x - O.x) * V.x + (p.y - O.y) * V.y + (p.z - O.z) * V.z
      );

    // Extract boundary directed edges
    const dirMap = new Map<string, { a: THREE.Vector3; b: THREE.Vector3; ka: string; kb: string; count: number }>();
    for (const tr of group) {
      for (let k = 0; k < 3; k++) {
        const pA = tr.verts[k];
        const pB = tr.verts[(k + 1) % 3];
        const kA = tr.keys[k];
        const kB = tr.keys[(k + 1) % 3];
        if (kA === kB) continue;
        const revKey = `${kB}->${kA}`;
        const rev = dirMap.get(revKey);
        if (rev) {
          rev.count -= 1;
          if (rev.count === 0) dirMap.delete(revKey);
        } else {
          const fwdKey = `${kA}->${kB}`;
          const fwd = dirMap.get(fwdKey);
          if (fwd) fwd.count += 1;
          else dirMap.set(fwdKey, { a: pA, b: pB, ka: kA, kb: kB, count: 1 });
        }
      }
    }

    // Chain directed boundary edges into closed loops
    const outgoing = new Map<string, { a: THREE.Vector3; b: THREE.Vector3; ka: string; kb: string }[]>();
    for (const e of dirMap.values()) {
      if (e.count <= 0) continue;
      let list = outgoing.get(e.ka);
      if (!list) {
        list = [];
        outgoing.set(e.ka, list);
      }
      list.push(e);
    }

    const used = new Set<string>();
    const loops3D: THREE.Vector3[][] = [];
    const loopsKeys: string[][] = [];
    for (const [startK, list] of outgoing.entries()) {
      for (const edge of list) {
        const firstKey = `${edge.ka}->${edge.kb}`;
        if (used.has(firstKey)) continue;
        const pts3: THREE.Vector3[] = [];
        const keys: string[] = [];
        let cur = edge;
        let guard = 0;
        while (cur && guard++ < 4000) {
          const ek = `${cur.ka}->${cur.kb}`;
          if (used.has(ek)) break;
          used.add(ek);
          pts3.push(cur.a.clone());
          keys.push(cur.ka);
          if (cur.kb === startK) break;
          const nextList = outgoing.get(cur.kb);
          if (!nextList || nextList.length === 0) break;
          const nextEdge = nextList.find((cand) => !used.has(`${cand.ka}->${cand.kb}`));
          if (!nextEdge) break;
          cur = nextEdge;
        }
        if (pts3.length >= 3) {
          // Simplify strictly collinear points on 3D loop (collapses 8x8 box face straight into 4 corners)
          const sPts: THREE.Vector3[] = [];
          const sKeys: string[] = [];
          const n = pts3.length;
          for (let i = 0; i < n; i++) {
            const prev = pts3[(i - 1 + n) % n];
            const cPt = pts3[i];
            const next = pts3[(i + 1) % n];
            const d1 = new THREE.Vector3().subVectors(cPt, prev);
            const d2 = new THREE.Vector3().subVectors(next, cPt);
            const l1 = d1.length();
            const l2 = d2.length();
            if (l1 < 1e-6 || l2 < 1e-6) continue;
            d1.divideScalar(l1);
            d2.divideScalar(l2);
            if (d1.dot(d2) > 0.9995) continue;
            sPts.push(cPt);
            sKeys.push(keys[i]);
          }
          if (sPts.length >= 3) {
            loops3D.push(sPts);
            loopsKeys.push(sKeys);
          }
        }
      }
    }

    if (loops3D.length === 0) continue;

    // Identify outer loop (largest |signedArea2D|) and holes
    let bestIdx = 0;
    let bestAbs = -1;
    const loops2D = loops3D.map((l) => l.map((p) => to2D(p)));
    for (let i = 0; i < loops2D.length; i++) {
      const a = Math.abs(signedArea2D(loops2D[i]));
      if (a > bestAbs) {
        bestAbs = a;
        bestIdx = i;
      }
    }
    if (signedArea2D(loops2D[bestIdx]) < 0) {
      loops3D[bestIdx].reverse();
      loopsKeys[bestIdx].reverse();
      loops2D[bestIdx].reverse();
    }

    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (const p of loops2D[bestIdx]) {
      if (p.x < minX) minX = p.x;
      if (p.x > maxX) maxX = p.x;
      if (p.y < minY) minY = p.y;
      if (p.y > maxY) maxY = p.y;
    }

    const holes3D: THREE.Vector3[][] = [];
    const holesKeys: string[][] = [];
    const holes2D: THREE.Vector2[][] = [];
    for (let i = 0; i < loops3D.length; i++) {
      if (i === bestIdx) continue;
      if (signedArea2D(loops2D[i]) > 0) {
        loops3D[i].reverse();
        loopsKeys[i].reverse();
        loops2D[i].reverse();
      }
      holes3D.push(loops3D[i]);
      holesKeys.push(loopsKeys[i]);
      holes2D.push(loops2D[i]);
    }

    regions.push({
      idx: regions.length,
      tris: group,
      normal: N,
      origin: O,
      U,
      V,
      outer3D: loops3D[bestIdx],
      outerKeys: loopsKeys[bestIdx],
      outer2D: loops2D[bestIdx],
      holes3D,
      holesKeys,
      holes2D,
      minSpan: Math.min(maxX - minX, maxY - minY),
      beveledOuter: loops3D[bestIdx].map((p) => p.clone()),
    });
  }

  // 3. Match shared macro-edges across flat regions to find sharp edges
  interface EdgeRef {
    regionIdx: number;
    vertA: number;
    vertB: number;
    pA: THREE.Vector3;
    pB: THREE.Vector3;
    kA: string;
    kB: string;
  }
  const macroEdgeMap = new Map<string, EdgeRef[]>();
  for (const reg of regions) {
    const n = reg.outer3D.length;
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      const ek = undirEdgeKey(reg.outerKeys[i], reg.outerKeys[j]);
      let list = macroEdgeMap.get(ek);
      if (!list) {
        list = [];
        macroEdgeMap.set(ek, list);
      }
      list.push({
        regionIdx: reg.idx,
        vertA: i,
        vertB: j,
        pA: reg.outer3D[i],
        pB: reg.outer3D[j],
        kA: reg.outerKeys[i],
        kB: reg.outerKeys[j],
      });
    }
  }

  const matchesSelection = (pA: THREE.Vector3, pB: THREE.Vector3): boolean => {
    if (!selEdges) return true;
    const tolSq = 0.03 * 0.03;
    for (const se of selEdges) {
      // Either the selected edge lies on macro edge (pA, pB) or vice versa
      const midSel = se.pA.clone().add(se.pB).multiplyScalar(0.5);
      if (pointToSegmentDistSq(midSel, pA, pB) <= tolSq) return true;
      const midMac = pA.clone().add(pB).multiplyScalar(0.5);
      if (pointToSegmentDistSq(midMac, se.pA, se.pB) <= tolSq) return true;
    }
    return false;
  };

  interface SharpEdgePair {
    key: string;
    rA: EdgeRef;
    rB: EdgeRef;
    k0: string;
    k1: string;
    p0: THREE.Vector3;
    p1: THREE.Vector3;
  }
  const sharpEdges: SharpEdgePair[] = [];
  const regionBeveledEdgeFlags = regions.map((r) => new Array<boolean>(r.outer3D.length).fill(false));

  for (const [ek, refs] of macroEdgeMap.entries()) {
    if (refs.length !== 2) continue;
    const rA = refs[0];
    const rB = refs[1];
    const regA = regions[rA.regionIdx];
    const regB = regions[rB.regionIdx];
    if (regA.normal.dot(regB.normal) >= 0.92) continue;
    if (!matchesSelection(rA.pA, rA.pB)) continue;
    sharpEdges.push({
      key: ek,
      rA,
      rB,
      k0: rA.kA,
      k1: rA.kB,
      p0: rA.pA.clone(),
      p1: rA.pB.clone(),
    });
    regionBeveledEdgeFlags[rA.regionIdx][rA.vertA] = true;
    regionBeveledEdgeFlags[rB.regionIdx][rB.vertA] = true;
  }

  if (sharpEdges.length === 0) {
    work.computeVertexNormals();
    work.computeBoundingBox();
    work.computeBoundingSphere();
    return { geometry: work, beveledEdges: 0 };
  }

  // Clamp bevel width globally against smallest region incident to a beveled edge
  let safeW = reqWidth;
  for (const reg of regions) {
    const flags = regionBeveledEdgeFlags[reg.idx];
    if (flags.some(Boolean) && reg.minSpan > 1e-4) {
      safeW = Math.min(safeW, reg.minSpan * 0.42);
    }
  }
  safeW = Math.max(0.004, safeW);

  // 4. Pull back beveled outer loop vertices strictly in each face's plane
  for (const reg of regions) {
    const flags = regionBeveledEdgeFlags[reg.idx];
    if (!flags.some(Boolean)) continue;
    const loop = reg.outer2D;
    const n = loop.length;
    const dirs: THREE.Vector2[] = [];
    const normals: THREE.Vector2[] = [];
    for (let i = 0; i < n; i++) {
      const a = loop[i];
      const b = loop[(i + 1) % n];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const len = Math.max(1e-6, Math.hypot(dx, dy));
      const d = new THREE.Vector2(dx / len, dy / len);
      dirs.push(d);
      normals.push(new THREE.Vector2(-d.y, d.x)); // inward for CCW
    }
    const pulled3D: THREE.Vector3[] = [];
    for (let i = 0; i < n; i++) {
      const bPrev = flags[(i - 1 + n) % n];
      const bNext = flags[i];
      const p2 = loop[i].clone();
      if (bPrev && bNext) {
        const nPrev = normals[(i - 1 + n) % n];
        const nCur = normals[i];
        const bis = new THREE.Vector2(nPrev.x + nCur.x, nPrev.y + nCur.y);
        const bl = bis.length();
        if (bl > 1e-5) {
          bis.divideScalar(bl);
          const cosHalf = bis.x * nCur.x + bis.y * nCur.y;
          const sc = Math.abs(cosHalf) > 0.25 ? Math.min(2.6, 1 / cosHalf) : 1.0;
          p2.addScaledVector(bis, safeW * sc);
        } else {
          p2.addScaledVector(nCur, safeW);
        }
      } else if (bPrev) {
        // Slide strictly along next (unbeveled) edge direction until perpendicular distance from prev edge = safeW
        const dSlide = dirs[i];
        const nPrev = normals[(i - 1 + n) % n];
        const proj = dSlide.x * nPrev.x + dSlide.y * nPrev.y;
        const step = Math.abs(proj) > 0.25 ? Math.min(safeW * 2.5, safeW / proj) : safeW;
        p2.addScaledVector(dSlide, step);
      } else if (bNext) {
        // Slide strictly backward along prev (unbeveled) edge direction until perpendicular distance from next edge = safeW
        const dSlide = dirs[(i - 1 + n) % n].clone().negate();
        const nNext = normals[i];
        const proj = dSlide.x * nNext.x + dSlide.y * nNext.y;
        const step = Math.abs(proj) > 0.25 ? Math.min(safeW * 2.5, safeW / proj) : safeW;
        p2.addScaledVector(dSlide, step);
      }
      pulled3D.push(
        reg.origin.clone().addScaledVector(reg.U, p2.x).addScaledVector(reg.V, p2.y)
      );
    }
    reg.beveledOuter = pulled3D;
  }

  // Output builder with strict outward normal orientation + zero-area filter
  const outPos: number[] = [];
  const outUv: number[] = [];
  const _w1 = new THREE.Vector3();
  const _w2 = new THREE.Vector3();
  const _wc = new THREE.Vector3();

  const pushOrientedTri = (
    p0: THREE.Vector3,
    p1: THREE.Vector3,
    p2: THREE.Vector3,
    u0: THREE.Vector2,
    u1: THREE.Vector2,
    u2: THREE.Vector2,
    expectedNormal: THREE.Vector3
  ) => {
    _w1.subVectors(p1, p0);
    _w2.subVectors(p2, p0);
    _wc.crossVectors(_w1, _w2);
    if (_wc.lengthSq() < 1e-12) return;
    if (_wc.dot(expectedNormal) >= 0) {
      outPos.push(p0.x, p0.y, p0.z, p1.x, p1.y, p1.z, p2.x, p2.y, p2.z);
      outUv.push(u0.x, u0.y, u1.x, u1.y, u2.x, u2.y);
    } else {
      outPos.push(p0.x, p0.y, p0.z, p2.x, p2.y, p2.z, p1.x, p1.y, p1.z);
      outUv.push(u0.x, u0.y, u2.x, u2.y, u1.x, u1.y);
    }
  };

  // 5. Emit flat face caps (untouched tris verbatim if region has no beveled edges; cleanly retriangulated otherwise)
  for (const reg of regions) {
    if (!regionBeveledEdgeFlags[reg.idx].some(Boolean)) {
      for (const tr of reg.tris) {
        pushOrientedTri(
          tr.verts[0],
          tr.verts[1],
          tr.verts[2],
          tr.uvs[0],
          tr.uvs[1],
          tr.uvs[2],
          reg.normal
        );
      }
      continue;
    }

    const to2D = (p: THREE.Vector3) =>
      new THREE.Vector2(
        (p.x - reg.origin.x) * reg.U.x + (p.y - reg.origin.y) * reg.U.y + (p.z - reg.origin.z) * reg.U.z,
        (p.x - reg.origin.x) * reg.V.x + (p.y - reg.origin.y) * reg.V.y + (p.z - reg.origin.z) * reg.V.z
      );
    const contour2D = reg.beveledOuter.map((p) => to2D(p));
    const all2D = contour2D.slice();
    const all3D = reg.beveledOuter.slice();
    const holesArr: THREE.Vector2[][] = [];
    for (let h = 0; h < reg.holes2D.length; h++) {
      holesArr.push(reg.holes2D[h]);
      all2D.push(...reg.holes2D[h]);
      all3D.push(...reg.holes3D[h]);
    }
    const allUv = all2D.map((p2) => sampleRegionUvFromTris(reg.tris, p2, to2D));
    const faces = THREE.ShapeUtils.triangulateShape(contour2D, holesArr);
    for (const [ia, ib, ic] of faces) {
      pushOrientedTri(all3D[ia], all3D[ib], all3D[ic], allUv[ia], allUv[ib], allUv[ic], reg.normal);
    }
  }

  // Quadratic curve evaluator anchored at original sharp corner point
  const evalBevelArc = (
    pA: THREE.Vector3,
    pB: THREE.Vector3,
    ctrl: THREE.Vector3,
    t: number
  ): THREE.Vector3 => {
    if (segments === 1) return pA.clone().lerp(pB, t);
    const s = 1 - t;
    return new THREE.Vector3(
      s * s * pA.x + 2 * s * t * ctrl.x + t * t * pB.x,
      s * s * pA.y + 2 * s * t * ctrl.y + t * t * pB.y,
      s * s * pA.z + 2 * s * t * ctrl.z + t * t * pB.z
    );
  };

  // Track corner arcs for watertight corner caps
  interface CornerEntry {
    orig: THREE.Vector3;
    normalSum: THREE.Vector3;
    regionPoints: Map<number, THREE.Vector3>;
    edges: { regA: number; regB: number; arc: THREE.Vector3[] }[];
  }
  const corners = new Map<string, CornerEntry>();
  const ensureCorner = (key: string, orig: THREE.Vector3): CornerEntry => {
    let c = corners.get(key);
    if (!c) {
      c = {
        orig: orig.clone(),
        normalSum: new THREE.Vector3(),
        regionPoints: new Map(),
        edges: [],
      };
      corners.set(key, c);
    }
    return c;
  };

  // 6. Emit beveled edge strips (segments = 1 flat chamfer, 2+ smooth quadratic curve)
  for (const se of sharpEdges) {
    const regA = regions[se.rA.regionIdx];
    const regB = regions[se.rB.regionIdx];
    const a0 = regA.beveledOuter[se.rA.vertA];
    const a1 = regA.beveledOuter[se.rA.vertB];

    // Match B's pulled vertices to A's endpoint order (k0, k1)
    const bAt0 = se.rB.kA === se.k0 ? regB.beveledOuter[se.rB.vertA] : regB.beveledOuter[se.rB.vertB];
    const bAt1 = se.rB.kA === se.k0 ? regB.beveledOuter[se.rB.vertB] : regB.beveledOuter[se.rB.vertA];

    const avgN = regA.normal.clone().add(regB.normal);
    if (avgN.lengthSq() < 1e-8) avgN.copy(regA.normal);
    else avgN.normalize();

    const row0: THREE.Vector3[] = [];
    const row1: THREE.Vector3[] = [];
    for (let s = 0; s <= segments; s++) {
      const t = s / segments;
      row0.push(evalBevelArc(a0, bAt0, se.p0, t));
      row1.push(evalBevelArc(a1, bAt1, se.p1, t));
    }

    const lenU = Math.max(0.1, se.p0.distanceTo(se.p1));
    for (let s = 0; s < segments; s++) {
      const v0 = s / segments;
      const v1 = (s + 1) / segments;
      const q00 = row0[s];
      const q01 = row0[s + 1];
      const q10 = row1[s];
      const q11 = row1[s + 1];
      pushOrientedTri(
        q00,
        q10,
        q11,
        new THREE.Vector2(0, v0),
        new THREE.Vector2(lenU, v0),
        new THREE.Vector2(lenU, v1),
        avgN
      );
      pushOrientedTri(
        q00,
        q11,
        q01,
        new THREE.Vector2(0, v0),
        new THREE.Vector2(lenU, v1),
        new THREE.Vector2(0, v1),
        avgN
      );
    }

    // Register corner entries for both endpoints
    const c0 = ensureCorner(se.k0, se.p0);
    c0.regionPoints.set(regA.idx, a0);
    c0.regionPoints.set(regB.idx, bAt0);
    c0.normalSum.add(regA.normal).add(regB.normal);
    c0.edges.push({ regA: regA.idx, regB: regB.idx, arc: row0 });

    const c1 = ensureCorner(se.k1, se.p1);
    c1.regionPoints.set(regA.idx, a1);
    c1.regionPoints.set(regB.idx, bAt1);
    c1.normalSum.add(regA.normal).add(regB.normal);
    c1.edges.push({ regA: regA.idx, regB: regB.idx, arc: row1 });
  }

  // 7. Emit watertight corner caps
  for (const c of corners.values()) {
    const pts = Array.from(c.regionPoints.entries());
    if (pts.length < 3) continue;
    const avgN = c.normalSum.clone();
    if (avgN.lengthSq() < 1e-8) avgN.set(0, 1, 0);
    else avgN.normalize();

    if (pts.length === 3 && c.edges.length === 3) {
      // Exact watertight triangular curved patch matching all 3 adjacent edge arcs!
      const [idA, pA] = pts[0];
      const [idB, pB] = pts[1];
      const [idC, pC] = pts[2];
      const getArc = (rFrom: number, rTo: number): THREE.Vector3[] | null => {
        for (const e of c.edges) {
          if (e.regA === rFrom && e.regB === rTo) return e.arc.slice();
          if (e.regA === rTo && e.regB === rFrom) return e.arc.slice().reverse();
        }
        return null;
      };
      const arcAB = getArc(idA, idB);
      const arcAC = getArc(idA, idC);
      const arcBC = getArc(idB, idC);

      if (arcAB && arcAC && arcBC) {
        if (segments === 1) {
          pushOrientedTri(
            pA,
            pB,
            pC,
            new THREE.Vector2(0, 0),
            new THREE.Vector2(1, 0),
            new THREE.Vector2(0.5, 1),
            avgN
          );
        } else {
          // Build triangular grid row i = 0..segments, col j = 0..i
          // Row 0 = pA, left side = arcAB[i], right side = arcAC[i], bottom row = arcBC[j]
          const grid: THREE.Vector3[][] = [];
          for (let i = 0; i <= segments; i++) {
            const row: THREE.Vector3[] = [];
            for (let j = 0; j <= i; j++) {
              if (i === 0) {
                row.push(pA.clone());
              } else if (j === 0) {
                row.push(arcAB[i].clone());
              } else if (j === i) {
                row.push(arcAC[i].clone());
              } else if (i === segments) {
                row.push(arcBC[j].clone());
              } else {
                // Smooth interior Coons/spherical blend anchored toward original corner
                const u = j / i;
                const v = i / segments;
                const leftRight = arcAB[i].clone().lerp(arcAC[i], u);
                const bottomProj = arcBC[j].clone().lerp(pA, 1 - v);
                const p = leftRight.lerp(bottomProj, 0.35);
                // Gently bow outward toward original corner for silky spherical highlight
                const bow = 4 * v * (1 - v) * u * (1 - u);
                p.lerp(c.orig, bow * 0.45);
                row.push(p);
              }
            }
            grid.push(row);
          }
          for (let i = 0; i < segments; i++) {
            for (let j = 0; j <= i; j++) {
              const pTop = grid[i][j];
              const pBL = grid[i + 1][j];
              const pBR = grid[i + 1][j + 1];
              pushOrientedTri(
                pTop,
                pBL,
                pBR,
                new THREE.Vector2(j / segments, i / segments),
                new THREE.Vector2(j / segments, (i + 1) / segments),
                new THREE.Vector2((j + 1) / segments, (i + 1) / segments),
                avgN
              );
              if (j < i) {
                const pTR = grid[i][j + 1];
                pushOrientedTri(
                  pTop,
                  pBR,
                  pTR,
                  new THREE.Vector2(j / segments, i / segments),
                  new THREE.Vector2((j + 1) / segments, (i + 1) / segments),
                  new THREE.Vector2((j + 1) / segments, i / segments),
                  avgN
                );
              }
            }
          }
        }
        continue;
      }
    }

    // Fallback fan for 4+ edge corners (cyclic angle ordering around avgN)
    const { U, V } = buildPlaneBasis(avgN);
    const centroid = new THREE.Vector3();
    pts.forEach(([, p]) => centroid.add(p));
    centroid.divideScalar(pts.length);
    const sorted = pts
      .map(([, p]) => {
        const d = new THREE.Vector3().subVectors(p, centroid);
        return { p, ang: Math.atan2(d.dot(V), d.dot(U)) };
      })
      .sort((x, y) => x.ang - y.ang);
    const apex = segments > 1 ? centroid.clone().lerp(c.orig, 0.35) : centroid;
    for (let i = 0; i < sorted.length; i++) {
      const a = sorted[i].p;
      const b = sorted[(i + 1) % sorted.length].p;
      pushOrientedTri(
        apex,
        a,
        b,
        new THREE.Vector2(0.5, 0.5),
        new THREE.Vector2(0, 0),
        new THREE.Vector2(1, 0),
        avgN
      );
    }
  }

  work.dispose();
  const result = new THREE.BufferGeometry();
  result.setAttribute('position', new THREE.Float32BufferAttribute(outPos, 3));
  result.setAttribute('uv', new THREE.Float32BufferAttribute(outUv, 2));
  result.computeVertexNormals();
  result.computeBoundingBox();
  result.computeBoundingSphere();
  return { geometry: result, beveledEdges: sharpEdges.length };
}

export function bevelEditGeometry(
  geo: THREE.BufferGeometry,
  amount = 0.08,
  options?: BevelOptions
): THREE.BufferGeometry {
  return bevelEditGeometryDetailed(geo, amount, options).geometry;
}

/* -------------------------------------------------------------------------- */
/* Weld / Merge Vertices (By Distance threshold OR At Center midpoint)        */
/* -------------------------------------------------------------------------- */

export interface WeldOptions {
  mode?: 'distance' | 'center';
  selectedVertexPositions?: THREE.Vector3[];
}

function countUniqueQuantizedVertices(geo: THREE.BufferGeometry): number {
  const pos = geo.getAttribute('position');
  if (!pos) return 0;
  const set = new Set<string>();
  for (let i = 0; i < pos.count; i++) {
    set.add(quantKey(pos.getX(i), pos.getY(i), pos.getZ(i)));
  }
  return set.size;
}

/**
 * Welds vertices either by distance threshold (selected-only if vertices are selected)
 * or collapses all selected vertices directly to their center midpoint.
 */
export function mergeWeldGeometryDetailed(
  geo: THREE.BufferGeometry,
  tolerance = 0.08,
  options?: WeldOptions
): { geometry: THREE.BufferGeometry; beforeCount: number; afterCount: number; merged: number } {
  const mode = options?.mode === 'center' ? 'center' : 'distance';
  const sel = options?.selectedVertexPositions;
  const base = ensureNonIndexedWithUV(geo);
  const beforeCount = countUniqueQuantizedVertices(base);

  if (mode === 'center' && sel && sel.length >= 2) {
    const centroid = new THREE.Vector3();
    sel.forEach((p) => centroid.add(p));
    centroid.divideScalar(sel.length);
    const selKeys = new Set(sel.map((p) => quantizePosKey(p)));
    const pos = base.getAttribute('position');
    const v = new THREE.Vector3();
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i);
      if (selKeys.has(quantizePosKey(v)) || sel.some((sv) => sv.distanceToSquared(v) < 1e-4)) {
        pos.setXYZ(i, centroid.x, centroid.y, centroid.z);
      }
    }
    pos.needsUpdate = true;
    const cleaned = ensureNonIndexedWithUV(mergeVertices(base, 1e-4));
    base.dispose();
    const afterCount = countUniqueQuantizedVertices(cleaned);
    cleaned.computeVertexNormals();
    cleaned.computeBoundingBox();
    cleaned.computeBoundingSphere();
    return { geometry: cleaned, beforeCount, afterCount, merged: Math.max(0, beforeCount - afterCount) };
  }

  if (sel && sel.length >= 2) {
    // By Distance ONLY among selected vertices (leaves surrounding mesh untouched!)
    const thr = Math.max(0.002, tolerance);
    const thrSq = thr * thr;
    const parent = sel.map((_, i) => i);
    const find = (x: number): number => {
      while (parent[x] !== x) {
        parent[x] = parent[parent[x]];
        x = parent[x];
      }
      return x;
    };
    const union = (a: number, b: number) => {
      const ra = find(a);
      const rb = find(b);
      if (ra !== rb) parent[rb] = ra;
    };
    for (let i = 0; i < sel.length; i++) {
      for (let j = i + 1; j < sel.length; j++) {
        if (sel[i].distanceToSquared(sel[j]) <= thrSq) union(i, j);
      }
    }
    const groups = new Map<number, THREE.Vector3[]>();
    for (let i = 0; i < sel.length; i++) {
      const r = find(i);
      let g = groups.get(r);
      if (!g) {
        g = [];
        groups.set(r, g);
      }
      g.push(sel[i]);
    }
    const remap = new Map<string, THREE.Vector3>();
    for (const g of groups.values()) {
      if (g.length < 2) continue;
      const mid = new THREE.Vector3();
      g.forEach((p) => mid.add(p));
      mid.divideScalar(g.length);
      for (const p of g) remap.set(quantizePosKey(p), mid);
    }
    const pos = base.getAttribute('position');
    const v = new THREE.Vector3();
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i);
      const target = remap.get(quantizePosKey(v));
      if (target) pos.setXYZ(i, target.x, target.y, target.z);
    }
    pos.needsUpdate = true;
    const cleaned = ensureNonIndexedWithUV(mergeVertices(base, 1e-4));
    base.dispose();
    const afterCount = countUniqueQuantizedVertices(cleaned);
    cleaned.computeVertexNormals();
    cleaned.computeBoundingBox();
    cleaned.computeBoundingSphere();
    return { geometry: cleaned, beforeCount, afterCount, merged: Math.max(0, beforeCount - afterCount) };
  }

  // Global By Distance weld across entire mesh
  const weldedIdx = mergeVertices(base, Math.max(0.002, tolerance));
  base.dispose();
  const welded = ensureNonIndexedWithUV(weldedIdx);
  weldedIdx.dispose();
  const afterCount = countUniqueQuantizedVertices(welded);
  welded.computeVertexNormals();
  welded.computeBoundingBox();
  welded.computeBoundingSphere();
  return { geometry: welded, beforeCount, afterCount, merged: Math.max(0, beforeCount - afterCount) };
}

export function mergeWeldGeometry(
  geo: THREE.BufferGeometry,
  tolerance = 0.08,
  selectedVertexPositions?: THREE.Vector3[]
): THREE.BufferGeometry {
  return mergeWeldGeometryDetailed(geo, tolerance, {
    mode: selectedVertexPositions && selectedVertexPositions.length >= 2 ? 'center' : 'distance',
    selectedVertexPositions,
  }).geometry;
}

/* -------------------------------------------------------------------------- */
/* Bridge Edge Loops / Opposite Faces / Open Holes (segments + twist control) */
/* -------------------------------------------------------------------------- */

export interface BridgeOptions {
  selectedEdges?: { pA: THREE.Vector3; pB: THREE.Vector3 }[];
  selectedFaceTris?: number[];
  segments?: number;
  twist?: number;
}

function resampleClosedLoop3D(loop: THREE.Vector3[], count: number): THREE.Vector3[] {
  if (loop.length === count) return loop.map((p) => p.clone());
  const n = loop.length;
  const cumLen = [0];
  let total = 0;
  for (let i = 0; i < n; i++) {
    total += loop[i].distanceTo(loop[(i + 1) % n]);
    cumLen.push(total);
  }
  if (total < 1e-6) return loop.slice(0, count);
  const out: THREE.Vector3[] = [];
  for (let k = 0; k < count; k++) {
    const target = (k / count) * total;
    let seg = 0;
    while (seg < n - 1 && cumLen[seg + 1] < target) seg++;
    const segLen = Math.max(1e-6, cumLen[seg + 1] - cumLen[seg]);
    const t = (target - cumLen[seg]) / segLen;
    out.push(loop[seg].clone().lerp(loop[(seg + 1) % n], t));
  }
  return out;
}

function alignLoopsMinTwist(
  loopA: THREE.Vector3[],
  loopB: THREE.Vector3[],
  twistShift: number
): THREE.Vector3[] {
  const n = loopA.length;
  const tryOrient = (cand: THREE.Vector3[]) => {
    let bestShift = 0;
    let bestCost = Infinity;
    for (let s = 0; s < n; s++) {
      let cost = 0;
      for (let i = 0; i < n; i++) {
        cost += loopA[i].distanceToSquared(cand[(i + s) % n]);
      }
      if (cost < bestCost) {
        bestCost = cost;
        bestShift = s;
      }
    }
    return { bestShift, bestCost };
  };
  const fwd = tryOrient(loopB);
  const revCand = loopB.slice().reverse();
  const rev = tryOrient(revCand);
  const chosen = rev.bestCost < fwd.bestCost ? revCand : loopB;
  const shift = ((rev.bestCost < fwd.bestCost ? rev.bestShift : fwd.bestShift) + twistShift % n + n) % n;
  return Array.from({ length: n }, (_, i) => chosen[(i + shift) % n].clone());
}

function stitchClosedLoops(
  loopA: THREE.Vector3[],
  loopB: THREE.Vector3[],
  segments: number,
  twist: number,
  outPos: number[],
  outUv: number[]
) {
  const count = Math.max(loopA.length, loopB.length, 3);
  const rA = resampleClosedLoop3D(loopA, count);
  const rB = alignLoopsMinTwist(rA, resampleClosedLoop3D(loopB, count), twist);
  const centA = new THREE.Vector3();
  const centB = new THREE.Vector3();
  rA.forEach((p) => centA.add(p));
  rB.forEach((p) => centB.add(p));
  centA.divideScalar(count);
  centB.divideScalar(count);
  const midAxis = centA.clone().add(centB).multiplyScalar(0.5);

  const rings: THREE.Vector3[][] = [];
  for (let s = 0; s <= segments; s++) {
    const t = s / segments;
    rings.push(rA.map((p, i) => p.clone().lerp(rB[i], t)));
  }

  const _w1 = new THREE.Vector3();
  const _w2 = new THREE.Vector3();
  const _wc = new THREE.Vector3();
  const pushBridgeTri = (
    p0: THREE.Vector3,
    p1: THREE.Vector3,
    p2: THREE.Vector3,
    u0: [number, number],
    u1: [number, number],
    u2: [number, number],
    outHint: THREE.Vector3
  ) => {
    _w1.subVectors(p1, p0);
    _w2.subVectors(p2, p0);
    _wc.crossVectors(_w1, _w2);
    if (_wc.lengthSq() < 1e-12) return;
    if (_wc.dot(outHint) >= 0) {
      outPos.push(p0.x, p0.y, p0.z, p1.x, p1.y, p1.z, p2.x, p2.y, p2.z);
      outUv.push(u0[0], u0[1], u1[0], u1[1], u2[0], u2[1]);
    } else {
      outPos.push(p0.x, p0.y, p0.z, p2.x, p2.y, p2.z, p1.x, p1.y, p1.z);
      outUv.push(u0[0], u0[1], u2[0], u2[1], u1[0], u1[1]);
    }
  };

  for (let s = 0; s < segments; s++) {
    const v0 = s / segments;
    const v1 = (s + 1) / segments;
    const ring0 = rings[s];
    const ring1 = rings[s + 1];
    for (let i = 0; i < count; i++) {
      const j = (i + 1) % count;
      const u0 = i / count;
      const u1 = (i + 1) / count;
      const quadMid = ring0[i]
        .clone()
        .add(ring0[j])
        .add(ring1[i])
        .add(ring1[j])
        .multiplyScalar(0.25);
      const axisPt = centA.clone().lerp(centB, (v0 + v1) * 0.5);
      const outHint = quadMid.sub(axisPt);
      if (outHint.lengthSq() < 1e-8) outHint.subVectors(quadMid, midAxis);
      pushBridgeTri(ring0[i], ring0[j], ring1[j], [u0, v0], [u1, v0], [u1, v1], outHint);
      pushBridgeTri(ring0[i], ring1[j], ring1[i], [u0, v0], [u1, v1], [u0, v1], outHint);
    }
  }
}

function extractBoundaryLoopsFromEdges(edges: { a: THREE.Vector3; b: THREE.Vector3 }[]): THREE.Vector3[][] {
  const adj = new Map<string, { a: THREE.Vector3; b: THREE.Vector3; ka: string; kb: string; id: number }[]>();
  const used = new Set<number>();
  edges.forEach((e, idx) => {
    const ka = quantizePosKey(e.a);
    const kb = quantizePosKey(e.b);
    if (ka === kb) return;
    const rec = { a: e.a, b: e.b, ka, kb, id: idx };
    if (!adj.has(ka)) adj.set(ka, []);
    if (!adj.has(kb)) adj.set(kb, []);
    adj.get(ka)!.push(rec);
    adj.get(kb)!.push(rec);
  });

  const loops: THREE.Vector3[][] = [];
  for (let idx = 0; idx < edges.length; idx++) {
    if (used.has(idx)) continue;
    const startE = edges[idx];
    const startK = quantizePosKey(startE.a);
    const nextK = quantizePosKey(startE.b);
    if (startK === nextK) continue;
    used.add(idx);
    const pts: THREE.Vector3[] = [startE.a.clone(), startE.b.clone()];
    let curK = nextK;
    let guard = 0;
    while (curK !== startK && guard++ < 4000) {
      const list = adj.get(curK);
      if (!list) break;
      const nxt = list.find((item) => !used.has(item.id));
      if (!nxt) break;
      used.add(nxt.id);
      const otherK = nxt.ka === curK ? nxt.kb : nxt.ka;
      const otherP = nxt.ka === curK ? nxt.b : nxt.a;
      if (otherK === startK) break;
      pts.push(otherP.clone());
      curK = otherK;
    }
    if (pts.length >= 2) loops.push(pts);
  }
  return loops;
}

/**
 * Connects two separate selected face regions, two selected edges/edge loops, or two open holes
 * with a clean segmented bridge tunnel (twist-aligned to eliminate bowtie crossings).
 */
export function bridgeFillGeometryDetailed(
  geo: THREE.BufferGeometry,
  options?: BridgeOptions
): {
  geometry: THREE.BufferGeometry;
  bridged: boolean;
  mode: 'faces' | 'edges' | 'holes' | 'cap' | 'none';
} {
  const base = ensureNonIndexedWithUV(geo);
  const pos = base.getAttribute('position');
  const uv = base.getAttribute('uv');
  const triCount = Math.floor(pos.count / 3);
  const segments = Math.max(1, Math.min(8, Math.round(options?.segments ?? 1)));
  const twist = Math.round(options?.twist ?? 0);
  const undir = (k1: string, k2: string) => (k1 < k2 ? `${k1}|${k2}` : `${k2}|${k1}`);

  // MODE 1: Two or more separate selected face regions → open both & stitch tunnel!
  if (options?.selectedFaceTris && options.selectedFaceTris.length >= 2) {
    const targetSet = getTargetFaceSet(triCount, options.selectedFaceTris);
    // Split target triangles into connected components
    const compAdj = new Map<string, number[]>();
    const triVerts = new Map<number, [THREE.Vector3, THREE.Vector3, THREE.Vector3]>();
    const triKeys = new Map<number, [string, string, string]>();
    for (const t of targetSet) {
      const p0 = new THREE.Vector3().fromBufferAttribute(pos, t * 3);
      const p1 = new THREE.Vector3().fromBufferAttribute(pos, t * 3 + 1);
      const p2 = new THREE.Vector3().fromBufferAttribute(pos, t * 3 + 2);
      const ks: [string, string, string] = [quantizePosKey(p0), quantizePosKey(p1), quantizePosKey(p2)];
      triVerts.set(t, [p0, p1, p2]);
      triKeys.set(t, ks);
      for (let k = 0; k < 3; k++) {
        const ek = undir(ks[k], ks[(k + 1) % 3]);
        if (!compAdj.has(ek)) compAdj.set(ek, []);
        compAdj.get(ek)!.push(t);
      }
    }
    const visited = new Set<number>();
    const comps: number[][] = [];
    for (const t of targetSet) {
      if (visited.has(t)) continue;
      const comp: number[] = [];
      const q = [t];
      visited.add(t);
      while (q.length > 0) {
        const cur = q.pop()!;
        comp.push(cur);
        const ks = triKeys.get(cur)!;
        for (let k = 0; k < 3; k++) {
          const ek = undir(ks[k], ks[(k + 1) % 3]);
          for (const nb of compAdj.get(ek) || []) {
            if (!visited.has(nb)) {
              visited.add(nb);
              q.push(nb);
            }
          }
        }
      }
      comps.push(comp);
    }

    if (comps.length >= 2) {
      const compToLoop = (comp: number[]): THREE.Vector3[] => {
        const dirMap = new Map<string, { a: THREE.Vector3; b: THREE.Vector3; count: number }>();
        for (const t of comp) {
          const vs = triVerts.get(t)!;
          const ks = triKeys.get(t)!;
          for (let k = 0; k < 3; k++) {
            const ka = ks[k];
            const kb = ks[(k + 1) % 3];
            const rk = `${kb}->${ka}`;
            if (dirMap.has(rk)) {
              dirMap.get(rk)!.count -= 1;
              if (dirMap.get(rk)!.count === 0) dirMap.delete(rk);
            } else {
              const fk = `${ka}->${kb}`;
              const ex = dirMap.get(fk);
              if (ex) ex.count += 1;
              else dirMap.set(fk, { a: vs[k], b: vs[(k + 1) % 3], count: 1 });
            }
          }
        }
        const loops = extractBoundaryLoopsFromEdges(
          Array.from(dirMap.values()).filter((e) => e.count > 0)
        );
        loops.sort((a, b) => b.length - a.length);
        return loops[0] ?? [];
      };

      const loopA = compToLoop(comps[0]);
      const loopB = compToLoop(comps[1]);
      if (loopA.length >= 3 && loopB.length >= 3) {
        const removeSet = new Set<number>([...comps[0], ...comps[1]]);
        const outPos: number[] = [];
        const outUv: number[] = [];
        for (let t = 0; t < triCount; t++) {
          if (removeSet.has(t)) continue;
          const i0 = t * 3;
          for (let k = 0; k < 3; k++) {
            outPos.push(pos.getX(i0 + k), pos.getY(i0 + k), pos.getZ(i0 + k));
            outUv.push(uv.getX(i0 + k), uv.getY(i0 + k));
          }
        }
        stitchClosedLoops(loopA, loopB, segments, twist, outPos, outUv);
        base.dispose();
        const result = new THREE.BufferGeometry();
        result.setAttribute('position', new THREE.Float32BufferAttribute(outPos, 3));
        result.setAttribute('uv', new THREE.Float32BufferAttribute(outUv, 2));
        result.computeVertexNormals();
        result.computeBoundingBox();
        result.computeBoundingSphere();
        return { geometry: result, bridged: true, mode: 'faces' };
      }
    }
  }

  // MODE 2: Selected edges (either 2 individual edges or 2 connected edge loops)
  const newPos: number[] = [];
  const newUv: number[] = [];
  if (options?.selectedEdges && options.selectedEdges.length >= 2) {
    const rawLoops = extractBoundaryLoopsFromEdges(
      options.selectedEdges.map((e) => ({ a: e.pA, b: e.pB }))
    );
    if (rawLoops.length >= 2 && rawLoops[0].length >= 3 && rawLoops[1].length >= 3) {
      stitchClosedLoops(rawLoops[0], rawLoops[1], segments, twist, newPos, newUv);
    } else {
      // Connect 2 selected edges directly with `segments` quad strips, avoiding bowtie crossing
      const e0 = options.selectedEdges[0];
      const e1 = options.selectedEdges[1];
      const dStraight = e0.pA.distanceTo(e1.pA) + e0.pB.distanceTo(e1.pB);
      const dCross = e0.pA.distanceTo(e1.pB) + e0.pB.distanceTo(e1.pA);
      const bA = dStraight <= dCross ? e1.pA : e1.pB;
      const bB = dStraight <= dCross ? e1.pB : e1.pA;
      for (let s = 0; s < segments; s++) {
        const t0 = s / segments;
        const t1 = (s + 1) / segments;
        const p00 = e0.pA.clone().lerp(bA, t0);
        const p10 = e0.pB.clone().lerp(bB, t0);
        const p01 = e0.pA.clone().lerp(bA, t1);
        const p11 = e0.pB.clone().lerp(bB, t1);
        newPos.push(
          p00.x, p00.y, p00.z, p10.x, p10.y, p10.z, p11.x, p11.y, p11.z,
          p00.x, p00.y, p00.z, p11.x, p11.y, p11.z, p01.x, p01.y, p01.z
        );
        newUv.push(0, t0, 1, t0, 1, t1, 0, t0, 1, t1, 0, t1);
      }
    }

    if (newPos.length > 0) {
      const patch = new THREE.BufferGeometry();
      patch.setAttribute('position', new THREE.Float32BufferAttribute(newPos, 3));
      patch.setAttribute('uv', new THREE.Float32BufferAttribute(newUv, 2));
      patch.computeVertexNormals();
      for (const attr of Object.keys(base.attributes)) {
        if (attr !== 'position' && attr !== 'normal' && attr !== 'uv') base.deleteAttribute(attr);
      }
      const merged = mergeGeometries([base, patch], false);
      base.dispose();
      patch.dispose();
      if (!merged) return { geometry: ensureNonIndexedWithUV(geo), bridged: false, mode: 'none' };
      merged.computeVertexNormals();
      merged.computeBoundingBox();
      merged.computeBoundingSphere();
      return { geometry: merged, bridged: true, mode: 'edges' };
    }
  }

  // MODE 3 & 4: Auto-detect open boundary holes (`count === 1`)
  const edgeCounts = new Map<string, { a: THREE.Vector3; b: THREE.Vector3; count: number }>();
  const addE = (p0: THREE.Vector3, p1: THREE.Vector3) => {
    const k0 = quantKey(p0.x, p0.y, p0.z);
    const k1 = quantKey(p1.x, p1.y, p1.z);
    if (k0 === k1) return;
    const key = k0 < k1 ? `${k0}|${k1}` : `${k1}|${k0}`;
    const ex = edgeCounts.get(key);
    if (ex) ex.count += 1;
    else edgeCounts.set(key, { a: p0.clone(), b: p1.clone(), count: 1 });
  };
  const v0 = new THREE.Vector3();
  const v1 = new THREE.Vector3();
  const v2 = new THREE.Vector3();
  for (let t = 0; t < triCount; t++) {
    v0.fromBufferAttribute(pos, t * 3);
    v1.fromBufferAttribute(pos, t * 3 + 1);
    v2.fromBufferAttribute(pos, t * 3 + 2);
    addE(v0, v1);
    addE(v1, v2);
    addE(v2, v0);
  }
  const openEdges = Array.from(edgeCounts.values()).filter((e) => e.count === 1);
  if (openEdges.length === 0) {
    return { geometry: base, bridged: false, mode: 'none' };
  }

  const openLoops = extractBoundaryLoopsFromEdges(openEdges).filter((l) => l.length >= 3);
  if (openLoops.length >= 2) {
    // Bridge the first two open loops cleanly into a solid tunnel!
    stitchClosedLoops(openLoops[0], openLoops[1], segments, twist, newPos, newUv);
    const patch = new THREE.BufferGeometry();
    patch.setAttribute('position', new THREE.Float32BufferAttribute(newPos, 3));
    patch.setAttribute('uv', new THREE.Float32BufferAttribute(newUv, 2));
    patch.computeVertexNormals();
    for (const attr of Object.keys(base.attributes)) {
      if (attr !== 'position' && attr !== 'normal' && attr !== 'uv') base.deleteAttribute(attr);
    }
    const merged = mergeGeometries([base, patch], false);
    base.dispose();
    patch.dispose();
    if (!merged) return { geometry: ensureNonIndexedWithUV(geo), bridged: false, mode: 'none' };
    merged.computeVertexNormals();
    merged.computeBoundingBox();
    merged.computeBoundingSphere();
    return { geometry: merged, bridged: true, mode: 'holes' };
  }

  // Single open hole: cap cleanly to centroid
  const centroid = new THREE.Vector3();
  openEdges.forEach((e) => centroid.add(e.a).add(e.b));
  centroid.divideScalar(openEdges.length * 2);
  for (const e of openEdges) {
    newPos.push(e.b.x, e.b.y, e.b.z, e.a.x, e.a.y, e.a.z, centroid.x, centroid.y, centroid.z);
    newUv.push(0, 0, 1, 0, 0.5, 1);
  }
  const patch = new THREE.BufferGeometry();
  patch.setAttribute('position', new THREE.Float32BufferAttribute(newPos, 3));
  patch.setAttribute('uv', new THREE.Float32BufferAttribute(newUv, 2));
  patch.computeVertexNormals();
  for (const attr of Object.keys(base.attributes)) {
    if (attr !== 'position' && attr !== 'normal' && attr !== 'uv') base.deleteAttribute(attr);
  }
  const merged = mergeGeometries([base, patch], false);
  base.dispose();
  patch.dispose();
  if (!merged) return { geometry: ensureNonIndexedWithUV(geo), bridged: false, mode: 'none' };
  merged.computeVertexNormals();
  merged.computeBoundingBox();
  merged.computeBoundingSphere();
  return { geometry: merged, bridged: true, mode: 'cap' };
}

export function bridgeFillGeometry(
  geo: THREE.BufferGeometry,
  selectedEdges?: { pA: THREE.Vector3; pB: THREE.Vector3 }[]
): THREE.BufferGeometry {
  return bridgeFillGeometryDetailed(geo, { selectedEdges }).geometry;
}

/* -------------------------------------------------------------------------- */
/* Bounded Zero-Dependency Triangle-BSP CSG Boolean Engine                    */
/* -------------------------------------------------------------------------- */

interface CsgVertex {
  pos: THREE.Vector3;
  normal: THREE.Vector3;
  uv: THREE.Vector2;
}

function lerpCsgVert(a: CsgVertex, b: CsgVertex, t: number): CsgVertex {
  return {
    pos: a.pos.clone().lerp(b.pos, t),
    normal: a.normal.clone().lerp(b.normal, t).normalize(),
    uv: a.uv.clone().lerp(b.uv, t),
  };
}

class CsgPlane {
  normal: THREE.Vector3;
  w: number;

  constructor(normal: THREE.Vector3, w: number) {
    this.normal = normal;
    this.w = w;
  }

  static fromPoints(a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3): CsgPlane | null {
    const n = b.clone().sub(a).cross(c.clone().sub(a));
    const len = n.length();
    if (len < 1e-8) return null;
    n.divideScalar(len);
    return new CsgPlane(n, n.dot(a));
  }

  flip(): void {
    this.normal.negate();
    this.w = -this.w;
  }

  splitPolygon(
    poly: CsgPolygon,
    coplanarFront: CsgPolygon[],
    coplanarBack: CsgPolygon[],
    front: CsgPolygon[],
    back: CsgPolygon[]
  ): void {
    let polygonType = 0;
    const types: number[] = [];
    for (let i = 0; i < poly.vertices.length; i++) {
      const t = this.normal.dot(poly.vertices[i].pos) - this.w;
      const type = t < -BSP_EPS ? 2 : t > BSP_EPS ? 1 : 0;
      polygonType |= type;
      types.push(type);
    }

    switch (polygonType) {
      case 0:
        if (this.normal.dot(poly.plane.normal) > 0) coplanarFront.push(poly);
        else coplanarBack.push(poly);
        break;
      case 1:
        front.push(poly);
        break;
      case 2:
        back.push(poly);
        break;
      case 3: {
        const f: CsgVertex[] = [];
        const b: CsgVertex[] = [];
        for (let i = 0; i < poly.vertices.length; i++) {
          const j = (i + 1) % poly.vertices.length;
          const ti = types[i];
          const tj = types[j];
          const vi = poly.vertices[i];
          const vj = poly.vertices[j];
          if (ti !== 2) f.push(vi);
          if (ti !== 1) b.push(vi);
          if ((ti | tj) === 3) {
            const denom = this.normal.dot(vj.pos.clone().sub(vi.pos));
            const t = Math.abs(denom) > 1e-8 ? (this.w - this.normal.dot(vi.pos)) / denom : 0.5;
            const v = lerpCsgVert(vi, vj, THREE.MathUtils.clamp(t, 0, 1));
            f.push(v);
            b.push({
              pos: v.pos.clone(),
              normal: v.normal.clone(),
              uv: v.uv.clone(),
            });
          }
        }
        if (f.length >= 3) front.push(new CsgPolygon(f, poly.plane));
        if (b.length >= 3) back.push(new CsgPolygon(b, poly.plane));
        break;
      }
    }
  }
}

class CsgPolygon {
  vertices: CsgVertex[];
  plane: CsgPlane;

  constructor(vertices: CsgVertex[], plane?: CsgPlane) {
    this.vertices = vertices;
    this.plane =
      plane ||
      CsgPlane.fromPoints(vertices[0].pos, vertices[1].pos, vertices[2].pos) ||
      new CsgPlane(new THREE.Vector3(0, 1, 0), 0);
  }

  clone(): CsgPolygon {
    return new CsgPolygon(
      this.vertices.map((v) => ({
        pos: v.pos.clone(),
        normal: v.normal.clone(),
        uv: v.uv.clone(),
      })),
      new CsgPlane(this.plane.normal.clone(), this.plane.w)
    );
  }

  flip(): void {
    this.vertices.reverse();
    this.vertices.forEach((v) => v.normal.negate());
    this.plane.flip();
  }
}

class BspNode {
  plane: CsgPlane | null = null;
  front: BspNode | null = null;
  back: BspNode | null = null;
  polygons: CsgPolygon[] = [];

  build(polygons: CsgPolygon[], depth = 0): void {
    if (!polygons.length || depth > 28) return;
    if (!this.plane) this.plane = new CsgPlane(polygons[0].plane.normal.clone(), polygons[0].plane.w);
    const front: CsgPolygon[] = [];
    const back: CsgPolygon[] = [];
    for (let i = 0; i < polygons.length; i++) {
      this.plane.splitPolygon(polygons[i], this.polygons, this.polygons, front, back);
    }
    if (front.length) {
      if (!this.front) this.front = new BspNode();
      this.front.build(front, depth + 1);
    }
    if (back.length) {
      if (!this.back) this.back = new BspNode();
      this.back.build(back, depth + 1);
    }
  }

  invert(): void {
    for (let i = 0; i < this.polygons.length; i++) this.polygons[i].flip();
    this.plane?.flip();
    this.front?.invert();
    this.back?.invert();
    const tmp = this.front;
    this.front = this.back;
    this.back = tmp;
  }

  clipPolygons(polygons: CsgPolygon[]): CsgPolygon[] {
    if (!this.plane) return polygons.slice();
    let front: CsgPolygon[] = [];
    let back: CsgPolygon[] = [];
    for (let i = 0; i < polygons.length; i++) {
      this.plane.splitPolygon(polygons[i], front, back, front, back);
    }
    if (this.front) front = this.front.clipPolygons(front);
    if (this.back) back = this.back.clipPolygons(back);
    else back = [];
    return front.concat(back);
  }

  clipTo(bsp: BspNode): void {
    this.polygons = bsp.clipPolygons(this.polygons);
    this.front?.clipTo(bsp);
    this.back?.clipTo(bsp);
  }

  allPolygons(): CsgPolygon[] {
    let polys = this.polygons.slice();
    if (this.front) polys = polys.concat(this.front.allPolygons());
    if (this.back) polys = polys.concat(this.back.allPolygons());
    return polys;
  }
}

function geometryToPolygons(geo: THREE.BufferGeometry, matrix?: THREE.Matrix4): CsgPolygon[] {
  const work = ensureNonIndexedWithUV(geo);
  if (matrix) work.applyMatrix4(matrix);
  work.computeVertexNormals();
  const pos = work.getAttribute('position');
  const norm = work.getAttribute('normal');
  const uv = work.getAttribute('uv');
  const polys: CsgPolygon[] = [];
  const triCount = Math.floor(pos.count / 3);
  const stride = triCount > MAX_CSG_TRIANGLES ? Math.ceil(triCount / MAX_CSG_TRIANGLES) : 1;

  for (let t = 0; t < triCount; t += stride) {
    const i0 = t * 3;
    const p0 = new THREE.Vector3().fromBufferAttribute(pos, i0);
    const p1 = new THREE.Vector3().fromBufferAttribute(pos, i0 + 1);
    const p2 = new THREE.Vector3().fromBufferAttribute(pos, i0 + 2);
    const plane = CsgPlane.fromPoints(p0, p1, p2);
    if (!plane) continue;
    polys.push(
      new CsgPolygon(
        [
          {
            pos: p0,
            normal: new THREE.Vector3().fromBufferAttribute(norm, i0),
            uv: new THREE.Vector2(uv.getX(i0), uv.getY(i0)),
          },
          {
            pos: p1,
            normal: new THREE.Vector3().fromBufferAttribute(norm, i0 + 1),
            uv: new THREE.Vector2(uv.getX(i0 + 1), uv.getY(i0 + 1)),
          },
          {
            pos: p2,
            normal: new THREE.Vector3().fromBufferAttribute(norm, i0 + 2),
            uv: new THREE.Vector2(uv.getX(i0 + 2), uv.getY(i0 + 2)),
          },
        ],
        plane
      )
    );
  }
  work.dispose();
  return polys;
}

function polygonsToGeometry(polys: CsgPolygon[]): THREE.BufferGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  for (const poly of polys) {
    for (let i = 2; i < poly.vertices.length; i++) {
      const tri = [poly.vertices[0], poly.vertices[i - 1], poly.vertices[i]];
      for (const v of tri) {
        positions.push(v.pos.x, v.pos.y, v.pos.z);
        normals.push(v.normal.x, v.normal.y, v.normal.z);
        uvs.push(v.uv.x, v.uv.y);
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.computeVertexNormals();
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  return geo;
}

/**
 * Evaluates Boolean CSG (Union / Difference / Intersect) between geometry A and
 * geometry B transformed into A's local space via `bToAMatrix`.
 */
export function computeBooleanCSG(
  geoA: THREE.BufferGeometry,
  geoB: THREE.BufferGeometry,
  bToAMatrix: THREE.Matrix4,
  op: BooleanOperation
): THREE.BufferGeometry {
  try {
    const polysA = geometryToPolygons(geoA);
    const polysB = geometryToPolygons(geoB, bToAMatrix);
    if (polysA.length === 0 || polysB.length === 0) return geoA.clone();

    const a = new BspNode();
    const b = new BspNode();
    a.build(polysA);
    b.build(polysB);

    if (op === 'union') {
      a.clipTo(b);
      b.clipTo(a);
      b.invert();
      b.clipTo(a);
      b.invert();
      a.build(b.allPolygons());
    } else if (op === 'difference') {
      a.invert();
      a.clipTo(b);
      b.clipTo(a);
      b.invert();
      b.clipTo(a);
      b.invert();
      a.build(b.allPolygons());
      a.invert();
    } else {
      // intersect
      a.invert();
      b.clipTo(a);
      b.invert();
      a.clipTo(b);
      b.clipTo(a);
      a.build(b.allPolygons());
      a.invert();
    }

    const resultPolys = a.allPolygons();
    if (resultPolys.length === 0) return geoA.clone();
    return polygonsToGeometry(resultPolys);
  } catch {
    return geoA.clone();
  }
}

// ============================================================================
// Edit Poly Sub-Object Operations (Border, Element, Break, Flip, Delete, Cap, Detach)
// ============================================================================

/**
 * Extracts open border edges (edges belonging to exactly 1 triangle, i.e., holes/deleted faces).
 */
export function extractBorderEdges(geo: THREE.BufferGeometry): UniqueEdgeItem[] {
  const pos = geo.getAttribute('position');
  if (!pos) return [];
  const verts = extractUniqueVertices(geo);
  const edgeMap = new Map<string, { a: number; b: number; count: number }>();
  const index = geo.index;
  const triCount = index ? Math.floor(index.count / 3) : Math.floor(pos.count / 3);

  const register = (iA: number, iB: number) => {
    const gA = verts.coordToGroup.get(quantKey(pos.getX(iA), pos.getY(iA), pos.getZ(iA)));
    const gB = verts.coordToGroup.get(quantKey(pos.getX(iB), pos.getY(iB), pos.getZ(iB)));
    if (gA === undefined || gB === undefined || gA === gB) return;
    const lo = Math.min(gA, gB);
    const hi = Math.max(gA, gB);
    const k = `${lo}_${hi}`;
    const prev = edgeMap.get(k);
    if (prev) prev.count += 1;
    else edgeMap.set(k, { a: lo, b: hi, count: 1 });
  };

  for (let t = 0; t < triCount; t++) {
    const i0 = index ? index.getX(t * 3) : t * 3;
    const i1 = index ? index.getX(t * 3 + 1) : t * 3 + 1;
    const i2 = index ? index.getX(t * 3 + 2) : t * 3 + 2;
    register(i0, i1);
    register(i1, i2);
    register(i2, i0);
  }

  const out: UniqueEdgeItem[] = [];
  edgeMap.forEach((e) => {
    if (e.count === 1) {
      const pA = new THREE.Vector3(
        verts.positions[e.a * 3],
        verts.positions[e.a * 3 + 1],
        verts.positions[e.a * 3 + 2]
      );
      const pB = new THREE.Vector3(
        verts.positions[e.b * 3],
        verts.positions[e.b * 3 + 1],
        verts.positions[e.b * 3 + 2]
      );
      out.push({
        a: e.a,
        b: e.b,
        pA,
        pB,
        mid: pA.clone().add(pB).multiplyScalar(0.5),
      });
    }
  });
  return out;
}

/**
 * Finds all connected triangle shells (Elements) in a BufferGeometry.
 */
export function extractConnectedElements(geo: THREE.BufferGeometry): number[][] {
  const pos = geo.getAttribute('position');
  if (!pos) return [];
  const verts = extractUniqueVertices(geo);
  const index = geo.index;
  const triCount = index ? Math.floor(index.count / 3) : Math.floor(pos.count / 3);
  if (triCount === 0) return [];

  const vertToTris = new Map<number, number[]>();
  const triVerts: [number, number, number][] = [];

  for (let t = 0; t < triCount; t++) {
    const i0 = index ? index.getX(t * 3) : t * 3;
    const i1 = index ? index.getX(t * 3 + 1) : t * 3 + 1;
    const i2 = index ? index.getX(t * 3 + 2) : t * 3 + 2;
    const g0 = verts.coordToGroup.get(quantKey(pos.getX(i0), pos.getY(i0), pos.getZ(i0))) ?? -1;
    const g1 = verts.coordToGroup.get(quantKey(pos.getX(i1), pos.getY(i1), pos.getZ(i1))) ?? -1;
    const g2 = verts.coordToGroup.get(quantKey(pos.getX(i2), pos.getY(i2), pos.getZ(i2))) ?? -1;
    triVerts.push([g0, g1, g2]);
    for (const g of [g0, g1, g2]) {
      if (g < 0) continue;
      let arr = vertToTris.get(g);
      if (!arr) {
        arr = [];
        vertToTris.set(g, arr);
      }
      arr.push(t);
    }
  }

  const visited = new Uint8Array(triCount);
  const elements: number[][] = [];
  for (let start = 0; start < triCount; start++) {
    if (visited[start]) continue;
    const shell: number[] = [];
    const stack: number[] = [start];
    visited[start] = 1;
    while (stack.length > 0) {
      const t = stack.pop()!;
      shell.push(t);
      const [g0, g1, g2] = triVerts[t];
      for (const g of [g0, g1, g2]) {
        const adj = vertToTris.get(g);
        if (!adj) continue;
        for (const nt of adj) {
          if (!visited[nt]) {
            visited[nt] = 1;
            stack.push(nt);
          }
        }
      }
    }
    elements.push(shell);
  }
  return elements;
}

/**
 * Breaks apart vertices by splitting triangles slightly around their centroids.
 */
export function breakVerticesGeometry(
  geo: THREE.BufferGeometry,
  gapAmount = 0.08
): THREE.BufferGeometry {
  const work = ensureNonIndexedWithUV(geo);
  const pos = work.getAttribute('position');
  const triCount = Math.floor(pos.count / 3);
  const shrink = Math.max(0.55, Math.min(0.98, 1 - gapAmount));
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  const center = new THREE.Vector3();

  for (let t = 0; t < triCount; t++) {
    a.fromBufferAttribute(pos, t * 3);
    b.fromBufferAttribute(pos, t * 3 + 1);
    c.fromBufferAttribute(pos, t * 3 + 2);
    center.copy(a).add(b).add(c).multiplyScalar(1 / 3);
    a.lerp(center, 1 - shrink);
    b.lerp(center, 1 - shrink);
    c.lerp(center, 1 - shrink);
    pos.setXYZ(t * 3, a.x, a.y, a.z);
    pos.setXYZ(t * 3 + 1, b.x, b.y, b.z);
    pos.setXYZ(t * 3 + 2, c.x, c.y, c.z);
  }
  pos.needsUpdate = true;
  work.computeVertexNormals();
  work.computeBoundingBox();
  work.computeBoundingSphere();
  return work;
}

/**
 * Flips triangle normals for selected triangles or entire geometry.
 */
export function flipNormalsGeometry(
  geo: THREE.BufferGeometry,
  targetTris?: number[] | null
): THREE.BufferGeometry {
  const work = ensureNonIndexedWithUV(geo);
  const pos = work.getAttribute('position');
  const uv = work.getAttribute('uv');
  const triCount = Math.floor(pos.count / 3);
  const targetSet = targetTris && targetTris.length > 0 ? new Set(targetTris) : null;

  for (let t = 0; t < triCount; t++) {
    if (targetSet && !targetSet.has(t)) continue;
    const i1 = t * 3 + 1;
    const i2 = t * 3 + 2;
    const x1 = pos.getX(i1);
    const y1 = pos.getY(i1);
    const z1 = pos.getZ(i1);
    pos.setXYZ(i1, pos.getX(i2), pos.getY(i2), pos.getZ(i2));
    pos.setXYZ(i2, x1, y1, z1);
    if (uv) {
      const u1 = uv.getX(i1);
      const v1 = uv.getY(i1);
      uv.setXY(i1, uv.getX(i2), uv.getY(i2));
      uv.setXY(i2, u1, v1);
    }
  }
  pos.needsUpdate = true;
  if (uv) uv.needsUpdate = true;
  work.computeVertexNormals();
  return work;
}

/**
 * Deletes selected triangles from the mesh, creating genuine open Borders around the hole.
 */
export function deleteFacesGeometry(
  geo: THREE.BufferGeometry,
  targetTris: number[]
): THREE.BufferGeometry {
  const work = ensureNonIndexedWithUV(geo);
  const pos = work.getAttribute('position');
  const uv = work.getAttribute('uv');
  const triCount = Math.floor(pos.count / 3);
  const removeSet = new Set(targetTris);

  const outPos: number[] = [];
  const outUv: number[] = [];
  for (let t = 0; t < triCount; t++) {
    if (removeSet.has(t)) continue;
    for (let k = 0; k < 3; k++) {
      const idx = t * 3 + k;
      outPos.push(pos.getX(idx), pos.getY(idx), pos.getZ(idx));
      if (uv) outUv.push(uv.getX(idx), uv.getY(idx));
    }
  }
  if (outPos.length < 9) {
    // Prevent destroying the entire geometry
    return work;
  }
  const result = new THREE.BufferGeometry();
  result.setAttribute('position', new THREE.Float32BufferAttribute(outPos, 3));
  if (outUv.length > 0) {
    result.setAttribute('uv', new THREE.Float32BufferAttribute(outUv, 2));
  }
  result.computeVertexNormals();
  result.computeBoundingBox();
  result.computeBoundingSphere();
  work.dispose();
  return result;
}

/**
 * Caps open border loops with centroid-fan triangles to close holes.
 */
export function capBorderGeometry(geo: THREE.BufferGeometry): {
  geometry: THREE.BufferGeometry;
  cappedEdges: number;
} {
  const borders = extractBorderEdges(geo);
  if (borders.length === 0) {
    return { geometry: geo.clone(), cappedEdges: 0 };
  }
  const work = ensureNonIndexedWithUV(geo);
  const pos = work.getAttribute('position');
  const outPos: number[] = Array.from(pos.array as Float32Array);

  // Average center of all border vertices for simple watertight fan cap
  const center = new THREE.Vector3();
  for (const b of borders) {
    center.add(b.pA).add(b.pB);
  }
  center.divideScalar(borders.length * 2);

  for (const b of borders) {
    outPos.push(b.pA.x, b.pA.y, b.pA.z, b.pB.x, b.pB.y, b.pB.z, center.x, center.y, center.z);
  }

  const res = new THREE.BufferGeometry();
  res.setAttribute('position', new THREE.Float32BufferAttribute(outPos, 3));
  res.computeVertexNormals();
  res.computeBoundingBox();
  res.computeBoundingSphere();
  work.dispose();
  return { geometry: res, cappedEdges: borders.length };
}

/**
 * Detaches selected triangles (e.g., Polygon or Element) into a separate BufferGeometry.
 */
export function detachElementGeometry(
  geo: THREE.BufferGeometry,
  targetTris: number[]
): { kept: THREE.BufferGeometry; detached: THREE.BufferGeometry } | null {
  const work = ensureNonIndexedWithUV(geo);
  const pos = work.getAttribute('position');
  const uv = work.getAttribute('uv');
  const triCount = Math.floor(pos.count / 3);
  const targetSet = new Set(targetTris);

  const keptPos: number[] = [];
  const keptUv: number[] = [];
  const detPos: number[] = [];
  const detUv: number[] = [];

  for (let t = 0; t < triCount; t++) {
    const isDet = targetSet.has(t);
    const pArr = isDet ? detPos : keptPos;
    const uArr = isDet ? detUv : keptUv;
    for (let k = 0; k < 3; k++) {
      const idx = t * 3 + k;
      pArr.push(pos.getX(idx), pos.getY(idx), pos.getZ(idx));
      if (uv) uArr.push(uv.getX(idx), uv.getY(idx));
    }
  }
  work.dispose();
  if (keptPos.length < 9 || detPos.length < 9) return null;

  const mk = (p: number[], u: number[]) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    if (u.length > 0) g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2));
    g.computeVertexNormals();
    g.computeBoundingBox();
    g.computeBoundingSphere();
    return g;
  };
  return { kept: mk(keptPos, keptUv), detached: mk(detPos, detUv) };
}

/**
 * Connects edges by inserting midpoint subdivisions into every triangle (1->4 split).
 */
export function connectEdgesGeometry(geo: THREE.BufferGeometry): THREE.BufferGeometry {
  const work = ensureNonIndexedWithUV(geo);
  const pos = work.getAttribute('position');
  const triCount = Math.floor(pos.count / 3);
  if (triCount > 4500) return work;

  const out: number[] = [];
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  const ab = new THREE.Vector3();
  const bc = new THREE.Vector3();
  const ca = new THREE.Vector3();
  const push = (p1: THREE.Vector3, p2: THREE.Vector3, p3: THREE.Vector3) => {
    out.push(p1.x, p1.y, p1.z, p2.x, p2.y, p2.z, p3.x, p3.y, p3.z);
  };

  for (let t = 0; t < triCount; t++) {
    a.fromBufferAttribute(pos, t * 3);
    b.fromBufferAttribute(pos, t * 3 + 1);
    c.fromBufferAttribute(pos, t * 3 + 2);
    ab.copy(a).add(b).multiplyScalar(0.5);
    bc.copy(b).add(c).multiplyScalar(0.5);
    ca.copy(c).add(a).multiplyScalar(0.5);
    push(a, ab, ca);
    push(ab, b, bc);
    push(ca, bc, c);
    push(ab, bc, ca);
  }
  const res = new THREE.BufferGeometry();
  res.setAttribute('position', new THREE.Float32BufferAttribute(out, 3));
  res.computeVertexNormals();
  res.computeBoundingBox();
  res.computeBoundingSphere();
  work.dispose();
  return res;
}

