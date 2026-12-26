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

export function extrudeGeometryFaces(
  geo: THREE.BufferGeometry,
  faceIndices: number[] | null,
  distance = 0.45
): THREE.BufferGeometry {
  const work = ensureNonIndexedWithUV(geo);
  const pos = work.getAttribute('position');
  const uv = work.getAttribute('uv');
  const triCount = Math.floor(pos.count / 3);

  let targetSet: Set<number>;
  if (faceIndices && faceIndices.length > 0) {
    targetSet = getTargetFaceSet(triCount, faceIndices);
  } else {
    // Default smart extrude: pick all upward-facing (+Y) triangles
    targetSet = new Set<number>();
    const a = new THREE.Vector3();
    const b = new THREE.Vector3();
    const c = new THREE.Vector3();
    const n = new THREE.Vector3();
    for (let t = 0; t < triCount; t++) {
      a.fromBufferAttribute(pos, t * 3);
      b.fromBufferAttribute(pos, t * 3 + 1);
      c.fromBufferAttribute(pos, t * 3 + 2);
      n.subVectors(b, a).cross(c.clone().sub(a)).normalize();
      if (n.y > 0.65) targetSet.add(t);
    }
    if (targetSet.size === 0) targetSet.add(0);
  }

  // Average normal across selected region for clean cohesive extrusion
  const avgNormal = new THREE.Vector3();
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  const n = new THREE.Vector3();
  for (const t of targetSet) {
    a.fromBufferAttribute(pos, t * 3);
    b.fromBufferAttribute(pos, t * 3 + 1);
    c.fromBufferAttribute(pos, t * 3 + 2);
    n.subVectors(b, a).cross(c.clone().sub(a));
    avgNormal.add(n);
  }
  if (avgNormal.lengthSq() < 1e-8) avgNormal.set(0, 1, 0);
  else avgNormal.normalize();

  // Detect boundary edges inside the selected face region
  const directedEdges = new Map<string, { p0: THREE.Vector3; p1: THREE.Vector3; count: number }>();
  const addDir = (p0: THREE.Vector3, p1: THREE.Vector3) => {
    const revKey = `${quantKey(p1.x, p1.y, p1.z)}->${quantKey(p0.x, p0.y, p0.z)}`;
    if (directedEdges.has(revKey)) {
      directedEdges.get(revKey)!.count += 1;
    } else {
      const fwdKey = `${quantKey(p0.x, p0.y, p0.z)}->${quantKey(p1.x, p1.y, p1.z)}`;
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

  const outPos: number[] = [];
  const outUv: number[] = [];
  const pushTri = (
    p0: THREE.Vector3,
    p1: THREE.Vector3,
    p2: THREE.Vector3,
    u0 = [0, 0],
    u1 = [1, 0],
    u2 = [0.5, 1]
  ) => {
    outPos.push(p0.x, p0.y, p0.z, p1.x, p1.y, p1.z, p2.x, p2.y, p2.z);
    outUv.push(u0[0], u0[1], u1[0], u1[1], u2[0], u2[1]);
  };

  for (let t = 0; t < triCount; t++) {
    const i0 = t * 3;
    a.fromBufferAttribute(pos, i0);
    b.fromBufferAttribute(pos, i0 + 1);
    c.fromBufferAttribute(pos, i0 + 2);
    const u0 = [uv.getX(i0), uv.getY(i0)];
    const u1 = [uv.getX(i0 + 1), uv.getY(i0 + 1)];
    const u2 = [uv.getX(i0 + 2), uv.getY(i0 + 2)];
    if (targetSet.has(t)) {
      a.addScaledVector(avgNormal, distance);
      b.addScaledVector(avgNormal, distance);
      c.addScaledVector(avgNormal, distance);
    }
    pushTri(a, b, c, u0, u1, u2);
  }

  // Side walls on boundary edges
  for (const edge of directedEdges.values()) {
    if (edge.count !== 1) continue;
    const e0 = edge.p0.clone().addScaledVector(avgNormal, distance);
    const e1 = edge.p1.clone().addScaledVector(avgNormal, distance);
    pushTri(edge.p0, edge.p1, e1, [0, 0], [1, 0], [1, 1]);
    pushTri(edge.p0, e1, e0, [0, 0], [1, 1], [0, 1]);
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

export function insetGeometryFaces(
  geo: THREE.BufferGeometry,
  faceIndices: number[] | null,
  amount = 0.22
): THREE.BufferGeometry {
  const work = ensureNonIndexedWithUV(geo);
  const pos = work.getAttribute('position');
  const uv = work.getAttribute('uv');
  const triCount = Math.floor(pos.count / 3);
  const factor = THREE.MathUtils.clamp(amount, 0.05, 0.72);

  let targetSet: Set<number>;
  if (faceIndices && faceIndices.length > 0) {
    targetSet = getTargetFaceSet(triCount, faceIndices);
  } else {
    targetSet = new Set<number>();
    for (let t = 0; t < triCount; t++) targetSet.add(t);
  }

  const outPos: number[] = [];
  const outUv: number[] = [];
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  const center = new THREE.Vector3();

  // Group centroid for selected faces so coplanar quads inset cleanly together
  const useRegionCentroid = Boolean(faceIndices && faceIndices.length > 1 && faceIndices.length < triCount);
  const regionCenter = new THREE.Vector3();
  if (useRegionCentroid) {
    for (const t of targetSet) {
      a.fromBufferAttribute(pos, t * 3);
      b.fromBufferAttribute(pos, t * 3 + 1);
      c.fromBufferAttribute(pos, t * 3 + 2);
      regionCenter.add(a).add(b).add(c);
    }
    regionCenter.divideScalar(Math.max(1, targetSet.size * 3));
  }

  const pushTri = (
    p0: THREE.Vector3,
    p1: THREE.Vector3,
    p2: THREE.Vector3,
    u0: [number, number],
    u1: [number, number],
    u2: [number, number]
  ) => {
    outPos.push(p0.x, p0.y, p0.z, p1.x, p1.y, p1.z, p2.x, p2.y, p2.z);
    outUv.push(u0[0], u0[1], u1[0], u1[1], u2[0], u2[1]);
  };

  for (let t = 0; t < triCount; t++) {
    const i0 = t * 3;
    a.fromBufferAttribute(pos, i0);
    b.fromBufferAttribute(pos, i0 + 1);
    c.fromBufferAttribute(pos, i0 + 2);
    const u0: [number, number] = [uv.getX(i0), uv.getY(i0)];
    const u1: [number, number] = [uv.getX(i0 + 1), uv.getY(i0 + 1)];
    const u2: [number, number] = [uv.getX(i0 + 2), uv.getY(i0 + 2)];

    if (!targetSet.has(t)) {
      pushTri(a, b, c, u0, u1, u2);
      continue;
    }

    if (useRegionCentroid) center.copy(regionCenter);
    else center.copy(a).add(b).add(c).multiplyScalar(1 / 3);

    const ia = a.clone().lerp(center, factor);
    const ib = b.clone().lerp(center, factor);
    const ic = c.clone().lerp(center, factor);
    const uc: [number, number] = [
      (u0[0] + u1[0] + u2[0]) / 3,
      (u0[1] + u1[1] + u2[1]) / 3,
    ];
    const iua: [number, number] = [
      THREE.MathUtils.lerp(u0[0], uc[0], factor),
      THREE.MathUtils.lerp(u0[1], uc[1], factor),
    ];
    const iub: [number, number] = [
      THREE.MathUtils.lerp(u1[0], uc[0], factor),
      THREE.MathUtils.lerp(u1[1], uc[1], factor),
    ];
    const iuc: [number, number] = [
      THREE.MathUtils.lerp(u2[0], uc[0], factor),
      THREE.MathUtils.lerp(u2[1], uc[1], factor),
    ];

    // Inner face
    pushTri(ia, ib, ic, iua, iub, iuc);
    // Border rim strips (slightly recessed? Keep flush so follow-up Extrude works cleanly)
    pushTri(a, b, ib, u0, u1, iub);
    pushTri(a, ib, ia, u0, iub, iua);
    pushTri(b, c, ic, u1, u2, iuc);
    pushTri(b, ic, ib, u1, iuc, iub);
    pushTri(c, a, ia, u2, u0, iua);
    pushTri(c, ia, ic, u2, iua, iuc);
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
  const cutCoord = THREE.MathUtils.lerp(minVal, maxVal, THREE.MathUtils.clamp(ratio, 0.08, 0.92));

  const pos = work.getAttribute('position');
  const uv = work.getAttribute('uv');
  const triCount = Math.floor(pos.count / 3);
  const outPos: number[] = [];
  const outUv: number[] = [];

  const getC = (v: THREE.Vector3) => (axis === 'x' ? v.x : axis === 'y' ? v.y : v.z);
  const pushTri = (
    p0: THREE.Vector3,
    p1: THREE.Vector3,
    p2: THREE.Vector3,
    u0: THREE.Vector2,
    u1: THREE.Vector2,
    u2: THREE.Vector2
  ) => {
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
    const dists = pts.map((p) => getC(p) - cutCoord);
    const posSide = dists.filter((d) => d > BSP_EPS).length;
    const negSide = dists.filter((d) => d < -BSP_EPS).length;

    if (posSide === 0 || negSide === 0) {
      pushTri(pts[0], pts[1], pts[2], uvs[0], uvs[1], uvs[2]);
      continue;
    }

    // Clip into front and back polygons and fan-triangulate both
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
          rp.push(pA.clone().lerp(pB, frac));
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

export function bevelEditGeometry(
  geo: THREE.BufferGeometry,
  amount = 0.08
): THREE.BufferGeometry {
  const work = mergeVertices(ensureNonIndexedWithUV(geo), 1e-4);
  work.computeVertexNormals();
  const pos = work.getAttribute('position');
  const norm = work.getAttribute('normal');
  work.computeBoundingBox();
  const center = new THREE.Vector3();
  work.boundingBox?.getCenter(center);

  const v = new THREE.Vector3();
  const n = new THREE.Vector3();
  const dir = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    n.fromBufferAttribute(norm, i);
    dir.copy(v).sub(center);
    const len = dir.length();
    if (len > 1e-5) {
      dir.normalize();
      v.addScaledVector(n, amount * 0.42);
      v.lerp(
        center.clone().addScaledVector(dir, len + amount * 0.2),
        Math.min(0.45, amount * 1.35)
      );
      pos.setXYZ(i, v.x, v.y, v.z);
    }
  }
  pos.needsUpdate = true;
  work.computeVertexNormals();
  work.computeBoundingBox();
  work.computeBoundingSphere();
  return work;
}

/**
 * Welds vertices either globally within `tolerance` or merges the selected vertex indices
 * into their shared centroid.
 */
export function mergeWeldGeometry(
  geo: THREE.BufferGeometry,
  tolerance = 0.08,
  selectedVertexPositions?: THREE.Vector3[]
): THREE.BufferGeometry {
  if (selectedVertexPositions && selectedVertexPositions.length >= 2) {
    const centroid = new THREE.Vector3();
    selectedVertexPositions.forEach((p) => centroid.add(p));
    centroid.divideScalar(selectedVertexPositions.length);

    const work = geo.clone();
    const pos = work.getAttribute('position');
    const v = new THREE.Vector3();
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i);
      if (selectedVertexPositions.some((sv) => sv.distanceToSquared(v) < 1e-4)) {
        pos.setXYZ(i, centroid.x, centroid.y, centroid.z);
      }
    }
    pos.needsUpdate = true;
    const cleaned = mergeVertices(work, 1e-4);
    work.dispose();
    cleaned.computeVertexNormals();
    cleaned.computeBoundingBox();
    cleaned.computeBoundingSphere();
    return cleaned;
  }

  const welded = mergeVertices(ensureNonIndexedWithUV(geo), Math.max(0.005, tolerance));
  welded.computeVertexNormals();
  welded.computeBoundingBox();
  welded.computeBoundingSphere();
  return welded;
}

/**
 * Creates quad bridge faces between selected edges (or caps open boundary loops).
 */
export function bridgeFillGeometry(
  geo: THREE.BufferGeometry,
  selectedEdges?: { pA: THREE.Vector3; pB: THREE.Vector3 }[]
): THREE.BufferGeometry {
  const base = ensureNonIndexedWithUV(geo);
  const newPos: number[] = [];
  const newUv: number[] = [];

  if (selectedEdges && selectedEdges.length >= 2) {
    const e0 = selectedEdges[0];
    const e1 = selectedEdges[1];
    // Connect matching orientation (avoid bowtie)
    const dStraight = e0.pA.distanceTo(e1.pA) + e0.pB.distanceTo(e1.pB);
    const dCross = e0.pA.distanceTo(e1.pB) + e0.pB.distanceTo(e1.pA);
    const bA = dStraight <= dCross ? e1.pA : e1.pB;
    const bB = dStraight <= dCross ? e1.pB : e1.pA;
    newPos.push(
      e0.pA.x, e0.pA.y, e0.pA.z,
      e0.pB.x, e0.pB.y, e0.pB.z,
      bB.x, bB.y, bB.z,
      e0.pA.x, e0.pA.y, e0.pA.z,
      bB.x, bB.y, bB.z,
      bA.x, bA.y, bA.z
    );
    newUv.push(0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1);
  } else {
    // Auto-fill open boundary hole edges using fan to centroid
    const pos = base.getAttribute('position');
    const triCount = Math.floor(pos.count / 3);
    const edgeCounts = new Map<string, { a: THREE.Vector3; b: THREE.Vector3; count: number }>();
    const addE = (p0: THREE.Vector3, p1: THREE.Vector3) => {
      const k0 = quantKey(p0.x, p0.y, p0.z);
      const k1 = quantKey(p1.x, p1.y, p1.z);
      const key = k0 < k1 ? `${k0}|${k1}` : `${k1}|${k0}`;
      const existing = edgeCounts.get(key);
      if (existing) existing.count += 1;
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
    if (openEdges.length > 0) {
      const centroid = new THREE.Vector3();
      openEdges.forEach((e) => centroid.add(e.a).add(e.b));
      centroid.divideScalar(openEdges.length * 2);
      for (const e of openEdges) {
        newPos.push(
          e.b.x, e.b.y, e.b.z,
          e.a.x, e.a.y, e.a.z,
          centroid.x, centroid.y, centroid.z
        );
        newUv.push(0, 0, 1, 0, 0.5, 1);
      }
    }
  }

  if (newPos.length === 0) return base;

  const patch = new THREE.BufferGeometry();
  patch.setAttribute('position', new THREE.Float32BufferAttribute(newPos, 3));
  patch.setAttribute('uv', new THREE.Float32BufferAttribute(newUv, 2));
  patch.computeVertexNormals();

  for (const attr of Object.keys(base.attributes)) {
    if (attr !== 'position' && attr !== 'normal' && attr !== 'uv') {
      base.deleteAttribute(attr);
    }
  }
  const merged = mergeGeometries([base, patch], false);
  base.dispose();
  patch.dispose();
  if (!merged) return ensureNonIndexedWithUV(geo);
  merged.computeVertexNormals();
  merged.computeBoundingBox();
  merged.computeBoundingSphere();
  return merged;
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

