import * as THREE from 'three';
import { Material3DConfig } from '../types/three3d';
import { DEFAULT_MATERIAL_CONFIG } from './threeMaterials';

export interface SelectedFaceTarget {
  mesh: THREE.Mesh;
  rootObj: THREE.Object3D;
  triIndices: number[];
  label: string;
}

const _vA = new THREE.Vector3();
const _vB = new THREE.Vector3();
const _vC = new THREE.Vector3();
const _e1 = new THREE.Vector3();
const _e2 = new THREE.Vector3();
const _triNormal = new THREE.Vector3();
const _seedNormal = new THREE.Vector3();
const _seedPoint = new THREE.Vector3();
const _diff = new THREE.Vector3();

function getTriVertexIndices(
  geo: THREE.BufferGeometry,
  triIndex: number
): [number, number, number] | null {
  const index = geo.getIndex();
  const pos = geo.getAttribute('position');
  if (!pos) return null;
  if (index) {
    const base = triIndex * 3;
    if (base + 2 >= index.count) return null;
    return [index.getX(base), index.getX(base + 1), index.getX(base + 2)];
  }
  const base = triIndex * 3;
  if (base + 2 >= pos.count) return null;
  return [base, base + 1, base + 2];
}

export function getGeometryTriangleCount(geo: THREE.BufferGeometry): number {
  const index = geo.getIndex();
  if (index) return Math.floor(index.count / 3);
  const pos = geo.getAttribute('position');
  return pos ? Math.floor(pos.count / 3) : 0;
}

function quantizeVertexKey(pos: THREE.BufferAttribute | THREE.InterleavedBufferAttribute, vIdx: number): string {
  const x = Math.round(pos.getX(vIdx) * 1000);
  const y = Math.round(pos.getY(vIdx) * 1000);
  const z = Math.round(pos.getZ(vIdx) * 1000);
  return `${x},${y},${z}`;
}

function computeTriangleNormalAndVertex(
  pos: THREE.BufferAttribute | THREE.InterleavedBufferAttribute,
  ia: number,
  ib: number,
  ic: number,
  outNormal: THREE.Vector3,
  outPoint?: THREE.Vector3
): boolean {
  _vA.fromBufferAttribute(pos, ia);
  _vB.fromBufferAttribute(pos, ib);
  _vC.fromBufferAttribute(pos, ic);
  _e1.subVectors(_vB, _vA);
  _e2.subVectors(_vC, _vA);
  outNormal.crossVectors(_e1, _e2);
  const lenSq = outNormal.lengthSq();
  if (lenSq < 1e-12) return false;
  outNormal.divideScalar(Math.sqrt(lenSq));
  if (outPoint) outPoint.copy(_vA);
  return true;
}

export function getReadableFaceLabel(localNormal: THREE.Vector3, fallbackIdx?: number): string {
  const ax = Math.abs(localNormal.x);
  const ay = Math.abs(localNormal.y);
  const az = Math.abs(localNormal.z);
  const max = Math.max(ax, ay, az);

  if (max > 0.85) {
    if (ax >= ay && ax >= az) return localNormal.x > 0 ? 'Right Face' : 'Left Face';
    if (ay >= ax && ay >= az) return localNormal.y > 0 ? 'Top Face' : 'Bottom Face';
    return localNormal.z > 0 ? 'Front Face' : 'Back Face';
  }
  if (fallbackIdx !== undefined && fallbackIdx >= 0) {
    return `Face ${fallbackIdx + 1}`;
  }
  return 'Side Face';
}

function findGeometryGroupForTri(
  geo: THREE.BufferGeometry,
  triIndex: number
): THREE.GeometryGroup | null {
  if (!geo.groups || geo.groups.length === 0) return null;
  const elemIdx = triIndex * 3;
  for (const g of geo.groups) {
    if (elemIdx >= g.start && elemIdx < g.start + g.count) {
      return g;
    }
  }
  return null;
}

/**
 * Selects the full logical face containing `hitFaceIndex` on `mesh`.
 * - Cubes / Hex Prisms / Extrusions / Geodesics: connected coplanar flood-fill selects the exact flat face.
 * - Cylinders / Cones / multi-group shapes: curved sides fall back cleanly to their geometry group.
 */
export function detectLogicalFace(
  mesh: THREE.Mesh,
  hitFaceIndex: number
): { triIndices: number[]; label: string } | null {
  const geo = mesh.geometry;
  if (!geo) return null;
  const pos = geo.getAttribute('position');
  if (!pos) return null;

  const triCount = getGeometryTriangleCount(geo);
  if (hitFaceIndex < 0 || hitFaceIndex >= triCount) return null;

  // Respect exact stored polygon regions from Inset so inner cap vs border frame stay cleanly selectable
  const storedRegions = geo.userData?.insetRegions as
    | { triIndices: number[]; label: string }[]
    | undefined;
  if (Array.isArray(storedRegions) && storedRegions.length > 0) {
    for (const reg of storedRegions) {
      if (reg.triIndices.includes(hitFaceIndex)) {
        const valid = reg.triIndices.filter((t) => t >= 0 && t < triCount);
        if (valid.length > 0) {
          valid.sort((a, b) => a - b);
          return { triIndices: valid, label: reg.label };
        }
      }
    }
  }

  const seedVerts = getTriVertexIndices(geo, hitFaceIndex);
  if (!seedVerts) return null;
  if (!computeTriangleNormalAndVertex(pos, seedVerts[0], seedVerts[1], seedVerts[2], _seedNormal, _seedPoint)) {
    return null;
  }

  const label = getReadableFaceLabel(_seedNormal, hitFaceIndex);

  // If this mesh already has custom per-face material slots, keep slot picking snappy on tiny meshes
  const hasMultipleOrigGroups =
    geo.groups.length >= 2 &&
    !Array.isArray(mesh.userData?.faceMaterialSlots);

  // For BoxGeometry (6 groups) or exact coplanar flat faces, flood-fill gives clean logical faces
  const MAX_FLOOD_TRIS = 6000;
  if (triCount <= MAX_FLOOD_TRIS) {
    const vertToTris = new Map<string, number[]>();
    for (let t = 0; t < triCount; t++) {
      const verts = getTriVertexIndices(geo, t);
      if (!verts) continue;
      for (let k = 0; k < 3; k++) {
        const key = quantizeVertexKey(pos, verts[k]);
        let list = vertToTris.get(key);
        if (!list) {
          list = [];
          vertToTris.set(key, list);
        }
        list.push(t);
      }
    }

    const visited = new Uint8Array(triCount);
    const queue: number[] = [hitFaceIndex];
    visited[hitFaceIndex] = 1;
    const matched: number[] = [];

    const normalDotMin = 0.992;
    const planeTol = 0.02;

    while (queue.length > 0) {
      const cur = queue.pop()!;
      const cv = getTriVertexIndices(geo, cur);
      if (!cv) continue;
      matched.push(cur);

      for (let k = 0; k < 3; k++) {
        const key = quantizeVertexKey(pos, cv[k]);
        const neighbors = vertToTris.get(key);
        if (!neighbors) continue;
        for (let i = 0; i < neighbors.length; i++) {
          const nb = neighbors[i];
          if (visited[nb]) continue;
          const nv = getTriVertexIndices(geo, nb);
          if (!nv) continue;
          if (!computeTriangleNormalAndVertex(pos, nv[0], nv[1], nv[2], _triNormal)) {
            visited[nb] = 1;
            continue;
          }
          if (_triNormal.dot(_seedNormal) >= normalDotMin) {
            _vA.fromBufferAttribute(pos, nv[0]);
            _diff.subVectors(_vA, _seedPoint);
            if (Math.abs(_diff.dot(_seedNormal)) <= planeTol) {
              visited[nb] = 1;
              queue.push(nb);
            }
          }
        }
      }
    }

    // Check if the coplanar face is substantial (e.g. cube side, hex prism side, cap, extrude face)
    // On smooth curved surfaces like Cylinder side (where matched is only 1 strip), fall back to the group.
    const rootKind = mesh.parent?.userData?.kind || mesh.userData?.kind;
    const isCylinderCurvedSide =
      (rootKind === 'cylinder' || rootKind === 'cone') && Math.abs(_seedNormal.y) < 0.75;

    if (matched.length >= 2 && !isCylinderCurvedSide) {
      matched.sort((a, b) => a - b);
      return { triIndices: matched, label };
    }

    if (hasMultipleOrigGroups) {
      const grp = findGeometryGroupForTri(geo, hitFaceIndex);
      if (grp && grp.count >= 3) {
        const startTri = Math.floor(grp.start / 3);
        const endTri = Math.min(triCount, Math.floor((grp.start + grp.count) / 3));
        const groupTris: number[] = [];
        for (let t = startTri; t < endTri; t++) groupTris.push(t);
        const grpLabel =
          isCylinderCurvedSide
            ? 'Side Surface'
            : Math.abs(_seedNormal.y) > 0.85
            ? _seedNormal.y > 0
              ? 'Top Cap'
              : 'Bottom Cap'
            : label;
        return { triIndices: groupTris, label: grpLabel };
      }
    }

    // For smooth single-group surfaces (Sphere, Torus, Lathe) where flat flood-fill only caught 1-2 tris,
    // allow picking that exact facet or a small normal-matched patch for clean face painting.
    if (matched.length > 0) {
      matched.sort((a, b) => a - b);
      return { triIndices: matched, label };
    }
  }

  // Fallback for very high-poly meshes (> 6000 tris): use material group if present, else hit triangle
  const grp = findGeometryGroupForTri(geo, hitFaceIndex);
  if (grp && grp.count >= 3 && hasMultipleOrigGroups) {
    const startTri = Math.floor(grp.start / 3);
    const endTri = Math.min(triCount, Math.floor((grp.start + grp.count) / 3));
    const groupTris: number[] = [];
    for (let t = startTri; t < endTri; t++) groupTris.push(t);
    return { triIndices: groupTris, label };
  }

  return { triIndices: [hitFaceIndex], label };
}

/**
 * Ensures geometry has a mutable index buffer so triangles can be cleanly grouped by material slot.
 */
export function ensureIndexedForFaceMaterials(geo: THREE.BufferGeometry): THREE.BufferAttribute {
  const existing = geo.getIndex();
  if (existing) return existing as THREE.BufferAttribute;
  const pos = geo.getAttribute('position');
  const count = pos ? pos.count : 0;
  const arr = count > 65535 ? new Uint32Array(count) : new Uint16Array(count);
  for (let i = 0; i < count; i++) arr[i] = i;
  const attr = new THREE.BufferAttribute(arr, 1);
  geo.setIndex(attr);
  return attr;
}

export function getMeshFaceMaterialConfig(
  mesh: THREE.Mesh,
  triIndices: number[]
): Material3DConfig {
  const slots = mesh.userData?.faceMaterialSlots as Material3DConfig[] | undefined;
  const triSlots = mesh.userData?.triangleSlots as Uint16Array | undefined;
  if (Array.isArray(slots) && triSlots && triIndices.length > 0) {
    const slotId = triSlots[triIndices[0]] ?? 0;
    if (slots[slotId]) return { ...slots[slotId] };
  }
  return { ...(mesh.userData?.materialConfig || DEFAULT_MATERIAL_CONFIG) };
}

export function hasPerFaceMaterials(mesh: THREE.Mesh): boolean {
  const slots = mesh.userData?.faceMaterialSlots as Material3DConfig[] | undefined;
  return Array.isArray(slots) && slots.length > 1;
}

/**
 * Clears per-face slots on a mesh and assigns one unified material.
 */
export function clearMeshFaceMaterials(
  mesh: THREE.Mesh,
  nextCfg: Material3DConfig,
  buildMaterial: (cfg: Material3DConfig) => THREE.MeshPhysicalMaterial
): void {
  const geo = mesh.geometry;
  const triCount = getGeometryTriangleCount(geo);

  // Dispose old materials
  if (Array.isArray(mesh.material)) {
    mesh.material.forEach((m) => m.dispose());
  } else if (mesh.material) {
    mesh.material.dispose();
  }

  mesh.material = buildMaterial(nextCfg);
  mesh.userData.materialConfig = { ...nextCfg };
  mesh.userData.faceMaterialSlots = undefined;
  mesh.userData.triangleSlots = undefined;

  // Keep a single clean group covering all triangles so single material renders reliably
  geo.clearGroups();
  if (triCount > 0) {
    geo.addGroup(0, triCount * 3, 0);
  }
}

/**
 * Assigns `nextCfg` ONLY to `triIndices` on `mesh`.
 * Compacts unused slots, reorders the index buffer cleanly by slot, updates `geo.groups`,
 * disposes previous materials, and returns the updated triangle indices for those exact faces
 * after index compaction so face selection stays locked on the same face!
 */
export function applyMaterialToMeshFaces(
  mesh: THREE.Mesh,
  triIndices: number[],
  nextCfg: Material3DConfig,
  buildMaterial: (cfg: Material3DConfig) => THREE.MeshPhysicalMaterial
): number[] {
  const geo = mesh.geometry;
  const indexAttr = ensureIndexedForFaceMaterials(geo);
  const triCount = Math.floor(indexAttr.count / 3);
  if (triCount === 0 || triIndices.length === 0) return triIndices;

  // Initialize slot table if not already present
  let slots: Material3DConfig[] = Array.isArray(mesh.userData?.faceMaterialSlots)
    ? (mesh.userData.faceMaterialSlots as Material3DConfig[]).map((c) => ({ ...c }))
    : [{ ...(mesh.userData?.materialConfig || DEFAULT_MATERIAL_CONFIG) }];

  let triSlots: Uint16Array =
    mesh.userData?.triangleSlots instanceof Uint16Array &&
    mesh.userData.triangleSlots.length === triCount
      ? new Uint16Array(mesh.userData.triangleSlots)
      : new Uint16Array(triCount);

  // Mark target triangles
  const targetMask = new Uint8Array(triCount);
  let validTargetCount = 0;
  for (let i = 0; i < triIndices.length; i++) {
    const t = triIndices[i];
    if (t >= 0 && t < triCount && !targetMask[t]) {
      targetMask[t] = 1;
      validTargetCount++;
    }
  }
  if (validTargetCount === 0) return triIndices;

  // If the selected triangles already occupy ALL triangles of a single slot, update that slot in place
  const firstTriSlot = triSlots[triIndices[0]] ?? 0;
  let allSameSlot = true;
  let slotTotalCount = 0;
  for (let t = 0; t < triCount; t++) {
    if (triSlots[t] === firstTriSlot) slotTotalCount++;
    if (targetMask[t] && triSlots[t] !== firstTriSlot) allSameSlot = false;
  }

  if (allSameSlot && slotTotalCount === validTargetCount) {
    slots[firstTriSlot] = { ...nextCfg };
  } else {
    const newSlotId = slots.length;
    slots.push({ ...nextCfg });
    for (let t = 0; t < triCount; t++) {
      if (targetMask[t]) {
        triSlots[t] = newSlotId;
      }
    }
  }

  // Compact unused slots
  const usageCounts = new Int32Array(slots.length);
  for (let t = 0; t < triCount; t++) {
    usageCounts[triSlots[t]]++;
  }
  const remap = new Int32Array(slots.length).fill(-1);
  const compactSlots: Material3DConfig[] = [];
  for (let s = 0; s < slots.length; s++) {
    if (usageCounts[s] > 0) {
      remap[s] = compactSlots.length;
      compactSlots.push(slots[s]);
    }
  }

  // Bucket triangles by compacted slot index
  const slotCount = compactSlots.length;
  const buckets: number[][] = Array.from({ length: slotCount }, () => []);
  for (let t = 0; t < triCount; t++) {
    const newS = remap[triSlots[t]];
    buckets[newS].push(t);
  }

  // Build reordered index buffer & track where target triangles landed
  const oldIndices = indexAttr.array;
  const posCount = geo.getAttribute('position')?.count || 0;
  const nextArr =
    posCount > 65535 || oldIndices instanceof Uint32Array
      ? new Uint32Array(triCount * 3)
      : new Uint16Array(triCount * 3);
  const nextTriSlots = new Uint16Array(triCount);
  const nextTargetTris: number[] = [];

  geo.clearGroups();
  let writeTri = 0;
  for (let s = 0; s < slotCount; s++) {
    const bucket = buckets[s];
    if (bucket.length === 0) continue;
    const startElem = writeTri * 3;
    for (let i = 0; i < bucket.length; i++) {
      const oldTri = bucket[i];
      const dst = writeTri * 3;
      const src = oldTri * 3;
      nextArr[dst] = oldIndices[src];
      nextArr[dst + 1] = oldIndices[src + 1];
      nextArr[dst + 2] = oldIndices[src + 2];
      nextTriSlots[writeTri] = s;
      if (targetMask[oldTri]) {
        nextTargetTris.push(writeTri);
      }
      writeTri++;
    }
    geo.addGroup(startElem, bucket.length * 3, s);
  }

  geo.setIndex(new THREE.BufferAttribute(nextArr, 1));

  // Dispose old materials cleanly
  if (Array.isArray(mesh.material)) {
    mesh.material.forEach((m) => m.dispose());
  } else if (mesh.material) {
    mesh.material.dispose();
  }

  const nextMaterials = compactSlots.map((cfg) => buildMaterial(cfg));
  mesh.material = nextMaterials.length === 1 ? nextMaterials[0] : nextMaterials;
  mesh.userData.faceMaterialSlots = compactSlots;
  mesh.userData.triangleSlots = nextTriSlots;
  // Keep object's fallback materialConfig pointing to slot 0
  if (compactSlots[0]) {
    mesh.userData.materialConfig = { ...compactSlots[0] };
  }

  return nextTargetTris;
}

/**
 * Builds a lightweight world-space BufferGeometry covering ONLY `triIndices` on `mesh`
 * for rendering crisp translucent face selection / hover highlights.
 */
export function buildFaceHighlightGeometry(
  mesh: THREE.Mesh,
  triIndices: number[]
): THREE.BufferGeometry | null {
  const geo = mesh.geometry;
  const pos = geo?.getAttribute('position');
  if (!pos || triIndices.length === 0) return null;

  mesh.updateMatrixWorld(true);
  const positions = new Float32Array(triIndices.length * 9);
  let ptr = 0;

  for (let i = 0; i < triIndices.length; i++) {
    const verts = getTriVertexIndices(geo, triIndices[i]);
    if (!verts) continue;
    for (let k = 0; k < 3; k++) {
      _vA.fromBufferAttribute(pos, verts[k]).applyMatrix4(mesh.matrixWorld);
      positions[ptr++] = _vA.x;
      positions[ptr++] = _vA.y;
      positions[ptr++] = _vA.z;
    }
  }

  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(positions.subarray(0, ptr), 3));
  out.computeVertexNormals();
  return out;
}

/**
 * Builds world-space LineSegments containing ONLY the outer boundary perimeter edges
 * of `triIndices` (excludes internal triangulation diagonals for crisp 3ds Max-style face outlines).
 */
export function buildFaceBoundarySegments(
  mesh: THREE.Mesh,
  triIndices: number[]
): THREE.BufferGeometry | null {
  const geo = mesh.geometry;
  const pos = geo?.getAttribute('position');
  if (!pos || triIndices.length === 0) return null;

  mesh.updateMatrixWorld(true);
  const edgeMap = new Map<string, { count: number; a: THREE.Vector3; b: THREE.Vector3 }>();

  for (let i = 0; i < triIndices.length; i++) {
    const verts = getTriVertexIndices(geo, triIndices[i]);
    if (!verts) continue;
    const keys = [
      quantizeVertexKey(pos, verts[0]),
      quantizeVertexKey(pos, verts[1]),
      quantizeVertexKey(pos, verts[2]),
    ];
    for (let k = 0; k < 3; k++) {
      const k2 = (k + 1) % 3;
      const ka = keys[k];
      const kb = keys[k2];
      if (ka === kb) continue;
      const ek = ka < kb ? `${ka}|${kb}` : `${kb}|${ka}`;
      const existing = edgeMap.get(ek);
      if (existing) {
        existing.count += 1;
      } else {
        const pa = new THREE.Vector3().fromBufferAttribute(pos, verts[k]).applyMatrix4(mesh.matrixWorld);
        const pb = new THREE.Vector3().fromBufferAttribute(pos, verts[k2]).applyMatrix4(mesh.matrixWorld);
        edgeMap.set(ek, { count: 1, a: pa, b: pb });
      }
    }
  }

  const coords: number[] = [];
  for (const entry of edgeMap.values()) {
    if (entry.count === 1) {
      coords.push(entry.a.x, entry.a.y, entry.a.z, entry.b.x, entry.b.y, entry.b.z);
    }
  }

  if (coords.length === 0) return null;
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(coords, 3));
  return out;
}
