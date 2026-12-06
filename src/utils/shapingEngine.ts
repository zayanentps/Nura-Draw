import * as fabric from 'fabric';
import * as polygonClippingNs from 'polygon-clipping';
import type { MultiPolygon, Pair, Polygon, Ring } from 'polygon-clipping';
import { extractSceneSubpaths, VecPt } from './vectorSplit';
import { disableObjectCaching, ensureObjectId, getObjectLabel } from './canvasHelpers';

type PolygonClippingApi = {
  union: (geom: MultiPolygon, ...more: MultiPolygon[]) => MultiPolygon;
  intersection: (geom: MultiPolygon, ...more: MultiPolygon[]) => MultiPolygon;
  xor: (geom: MultiPolygon, ...more: MultiPolygon[]) => MultiPolygon;
  difference: (subjectGeom: MultiPolygon, ...clippingGeoms: MultiPolygon[]) => MultiPolygon;
};

function resolvePolygonClipping(): PolygonClippingApi {
  let candidate: any = polygonClippingNs;
  for (let i = 0; i < 4; i++) {
    if (
      candidate &&
      typeof candidate.union === 'function' &&
      typeof candidate.difference === 'function' &&
      typeof candidate.intersection === 'function' &&
      typeof candidate.xor === 'function'
    ) {
      return candidate as PolygonClippingApi;
    }
    if (candidate && candidate.default) {
      candidate = candidate.default;
    } else {
      break;
    }
  }
  const winPc = typeof window !== 'undefined' ? (window as any).polygonClipping : null;
  if (winPc && typeof winPc.union === 'function') {
    return winPc as PolygonClippingApi;
  }
  throw new Error('Polygon clipping engine failed to load');
}

const pc = resolvePolygonClipping();

export type ShapeOperation =
  | 'combine'
  | 'weld'
  | 'trim'
  | 'intersect'
  | 'simplify'
  | 'front_minus_back'
  | 'back_minus_front'
  | 'create_boundary';

export interface ShapeOpResult {
  ok: boolean;
  message: string;
  label?: string;
  createdCount?: number;
}

type SceneSeg =
  | { type: 'L'; p0: VecPt; p1: VecPt }
  | { type: 'C'; p0: VecPt; cp1: VecPt; cp2: VecPt; p1: VecPt };

interface SceneSubpath {
  segs: SceneSeg[];
  closed: boolean;
}

function isSpecialCompoundGroup(obj: fabric.FabricObject): boolean {
  const anyObj = obj as any;
  return Boolean(
    anyObj.isDimension ||
      anyObj.isTextOnPath ||
      anyObj.isPowerClip ||
      anyObj.customType === 'powerclip' ||
      anyObj.customType === 'qrcode' ||
      anyObj.isBlendGroup ||
      anyObj.isExtrudeGroup ||
      anyObj.isSymmetryGroup ||
      anyObj.isBlockShadowGroup ||
      anyObj.isContourGroup
  );
}

/**
 * Returns true if the given Fabric selection/object is eligible for multi-object
 * Shaping / Combine operations (either an ActiveSelection with >= 2 objects or
 * a regular Group with >= 2 objects).
 */
export function canShapeSelection(obj: fabric.FabricObject | null | undefined): boolean {
  if (!obj) return false;
  if (obj.type === 'activeselection') {
    const members = (obj as fabric.ActiveSelection).getObjects?.() || [];
    return members.length >= 2;
  }
  if (obj.type === 'group' && !isSpecialCompoundGroup(obj)) {
    const members = (obj as fabric.Group).getObjects?.() || [];
    return members.length >= 2;
  }
  return false;
}

function ptDist(a: VecPt, b: VecPt): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function lerpPt(a: VecPt, b: VecPt, t: number): VecPt {
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
}

function pointToLineDist(p: VecPt, a: VecPt, b: VecPt): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy);
  if (len < 1e-9) return ptDist(p, a);
  return Math.abs((p.x - a.x) * dy - (p.y - a.y) * dx) / len;
}

function flattenCubicToRingPts(
  p0: VecPt,
  cp1: VecPt,
  cp2: VecPt,
  p1: VecPt,
  out: VecPt[],
  depth: number = 0
): void {
  const chord = ptDist(p0, p1);
  const d1 = pointToLineDist(cp1, p0, p1);
  const d2 = pointToLineDist(cp2, p0, p1);
  const ctrlSpan = ptDist(p0, cp1) + ptDist(cp1, cp2) + ptDist(cp2, p1);

  const needsSplit =
    depth < 8 &&
    ((depth < 2 && ctrlSpan > 2.0) || (Math.max(d1, d2) > 0.035 && chord > 0.4));

  if (!needsSplit) {
    out.push(p1);
    return;
  }

  const p01 = lerpPt(p0, cp1, 0.5);
  const p12 = lerpPt(cp1, cp2, 0.5);
  const p23 = lerpPt(cp2, p1, 0.5);
  const p012 = lerpPt(p01, p12, 0.5);
  const p123 = lerpPt(p12, p23, 0.5);
  const mid = lerpPt(p012, p123, 0.5);

  flattenCubicToRingPts(p0, p01, p012, mid, out, depth + 1);
  flattenCubicToRingPts(mid, p123, p23, p1, out, depth + 1);
}

function extractTriangleSceneSubpaths(obj: fabric.FabricObject): SceneSubpath[] | null {
  const w = obj.width || 0;
  const h = obj.height || 0;
  if (w <= 0 || h <= 0) return null;
  const mat = obj.calcTransformMatrix();
  const toScene = (lx: number, ly: number): VecPt => {
    const p = fabric.util.transformPoint(new fabric.Point(lx, ly), mat);
    return { x: p.x, y: p.y };
  };
  const top = toScene(0, -h / 2);
  const br = toScene(w / 2, h / 2);
  const bl = toScene(-w / 2, h / 2);
  return [
    {
      closed: true,
      segs: [
        { type: 'L', p0: top, p1: br },
        { type: 'L', p0: br, p1: bl },
        { type: 'L', p0: bl, p1: top },
      ],
    },
  ];
}

function extractBoundingBoxSceneSubpaths(obj: fabric.FabricObject): SceneSubpath[] | null {
  const w = obj.width || 0;
  const h = obj.height || 0;
  if (w <= 0 || h <= 0) return null;
  const mat = obj.calcTransformMatrix();
  const toScene = (lx: number, ly: number): VecPt => {
    const p = fabric.util.transformPoint(new fabric.Point(lx, ly), mat);
    return { x: p.x, y: p.y };
  };
  const tl = toScene(-w / 2, -h / 2);
  const tr = toScene(w / 2, -h / 2);
  const br = toScene(w / 2, h / 2);
  const bl = toScene(-w / 2, h / 2);
  return [
    {
      closed: true,
      segs: [
        { type: 'L', p0: tl, p1: tr },
        { type: 'L', p0: tr, p1: br },
        { type: 'L', p0: br, p1: bl },
        { type: 'L', p0: bl, p1: tl },
      ],
    },
  ];
}

function collectObjectSceneSubpaths(obj: fabric.FabricObject): SceneSubpath[] {
  if (!obj) return [];
  if (obj.type === 'group') {
    const children = (obj as fabric.Group).getObjects?.() || [];
    const out: SceneSubpath[] = [];
    for (const child of children) {
      out.push(...collectObjectSceneSubpaths(child));
    }
    return out;
  }
  if (obj.type === 'triangle') {
    return extractTriangleSceneSubpaths(obj) || [];
  }
  const direct = extractSceneSubpaths(obj);
  if (direct && direct.length > 0) {
    return direct as SceneSubpath[];
  }
  return extractBoundingBoxSceneSubpaths(obj) || [];
}

function ringSignedArea(ring: Ring): number {
  let area = 0;
  for (let i = 0; i < ring.length - 1; i++) {
    const [x0, y0] = ring[i];
    const [x1, y1] = ring[i + 1];
    area += x0 * y1 - x1 * y0;
  }
  return area * 0.5;
}

function ringBBox(ring: Ring): { minX: number; minY: number; maxX: number; maxY: number; w: number; h: number } {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const [x, y] of ring) {
    if (x < minX) minX = x;
    if (y < minY) minY = y;
    if (x > maxX) maxX = x;
    if (y > maxY) maxY = y;
  }
  if (!Number.isFinite(minX)) {
    return { minX: 0, minY: 0, maxX: 0, maxY: 0, w: 0, h: 0 };
  }
  return { minX, minY, maxX, maxY, w: Math.max(0, maxX - minX), h: Math.max(0, maxY - minY) };
}

function ringBBoxArea(ring: Ring): number {
  const bb = ringBBox(ring);
  return bb.w * bb.h;
}

function pointInRing(pt: Pair, ring: Ring): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i][0];
    const yi = ring[i][1];
    const xj = ring[j][0];
    const yj = ring[j][1];
    const intersect =
      yi > pt[1] !== yj > pt[1] && pt[0] < ((xj - xi) * (pt[1] - yi)) / (yj - yi + 1e-18) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

function findInteriorPointInRing(ring: Ring): Pair | null {
  if (ring.length < 4) return null;
  const bb = ringBBox(ring);
  // 1. Try vertex triangle midpoints / centroid first
  let sx = 0;
  let sy = 0;
  const n = ring.length - 1;
  for (let i = 0; i < n; i++) {
    sx += ring[i][0];
    sy += ring[i][1];
  }
  const centroid: Pair = [sx / n, sy / n];
  if (pointInRing(centroid, ring)) return centroid;

  // 2. Scan a mid-height horizontal scanline
  const midY = (bb.minY + bb.maxY) * 0.5;
  const xs: number[] = [];
  for (let i = 0; i < n; i++) {
    const a = ring[i];
    const b = ring[i + 1];
    if ((a[1] <= midY && b[1] > midY) || (b[1] <= midY && a[1] > midY)) {
      const ix = a[0] + ((midY - a[1]) * (b[0] - a[0])) / (b[1] - a[1]);
      xs.push(ix);
    }
  }
  xs.sort((a, b) => a - b);
  if (xs.length >= 2) {
    const cand: Pair = [(xs[0] + xs[1]) * 0.5, midY];
    if (pointInRing(cand, ring)) return cand;
  }
  return ring[0];
}

function sanitizeRing(ring: Ring, decimals: number = 4, minSegLen: number = 0.002): Ring | null {
  const clean: Pair[] = [];
  for (const pt of ring) {
    if (!Number.isFinite(pt[0]) || !Number.isFinite(pt[1])) continue;
    const x = Number(pt[0].toFixed(decimals));
    const y = Number(pt[1].toFixed(decimals));
    const prev = clean[clean.length - 1];
    if (!prev || Math.hypot(x - prev[0], y - prev[1]) > minSegLen) {
      clean.push([x, y]);
    }
  }
  if (clean.length < 3) return null;
  const first = clean[0];
  const last = clean[clean.length - 1];
  if (Math.hypot(first[0] - last[0], first[1] - last[1]) > minSegLen) {
    clean.push([first[0], first[1]]);
  } else {
    clean[clean.length - 1] = [first[0], first[1]];
  }
  if (clean.length < 4) return null;
  if (ringBBoxArea(clean) <= 0.02) return null;
  return clean;
}

function quantizeMultiPolygon(geom: MultiPolygon, decimals: number): MultiPolygon {
  const out: MultiPolygon = [];
  for (const poly of geom) {
    const cleanPoly: Polygon = [];
    for (const ring of poly) {
      const sanitized = sanitizeRing(ring, decimals);
      if (sanitized) cleanPoly.push(sanitized);
    }
    if (cleanPoly.length > 0) out.push(cleanPoly);
  }
  return out;
}

function jitterMultiPolygon(geom: MultiPolygon, dx: number, dy: number): MultiPolygon {
  return geom.map((poly) =>
    poly.map((ring) => ring.map(([x, y]): Pair => [x + dx, y + dy]))
  );
}

function safePcOp(
  op: 'union' | 'intersection' | 'difference' | 'xor',
  first: MultiPolygon,
  rest: MultiPolygon[]
): MultiPolygon {
  const cleanFirst = quantizeMultiPolygon(first, 4);
  const cleanRest = rest.map((g) => quantizeMultiPolygon(g, 4)).filter((g) => g.length > 0);
  if (cleanFirst.length === 0) {
    if (op === 'union' || op === 'xor') {
      if (cleanRest.length === 0) return [];
      if (cleanRest.length === 1) return cleanRest[0];
      return safePcOp(op, cleanRest[0], cleanRest.slice(1));
    }
    return [];
  }
  if (cleanRest.length === 0 && op !== 'union') {
    return op === 'intersection' ? [] : cleanFirst;
  }

  const runWith = (a: MultiPolygon, others: MultiPolygon[]): MultiPolygon => {
    if (op === 'union') return pc.union(a, ...others);
    if (op === 'intersection') return pc.intersection(a, ...others);
    if (op === 'difference') return pc.difference(a, ...others);
    return pc.xor(a, ...others);
  };

  try {
    return quantizeMultiPolygon(runWith(cleanFirst, cleanRest), 4);
  } catch {
    // 1. Try microscopic perturbation on operands to escape exact-degeneracy sweep-line cases
    for (const eps of [1e-4, -1e-4, 5e-4]) {
      try {
        const jOthers = cleanRest.map((g, idx) => jitterMultiPolygon(g, eps * (idx + 1), -eps * (idx + 1)));
        return quantizeMultiPolygon(runWith(cleanFirst, jOthers), 4);
      } catch {
        // continue
      }
    }
    // 2. Fallback to coarser quantization only if exact perturbation fails
    for (const dec of [3, 2]) {
      try {
        const qa = quantizeMultiPolygon(cleanFirst, dec);
        const qOthers = cleanRest.map((g) => quantizeMultiPolygon(g, dec)).filter((g) => g.length > 0);
        if (qa.length === 0) continue;
        return quantizeMultiPolygon(runWith(qa, qOthers), dec);
      } catch {
        // continue
      }
    }
    return [];
  }
}

/**
 * Divide-and-conquer binary-tree union so large collections of touching panels
 * merge cleanly without hitting multi-operand sweep-line bottlenecks.
 */
function unionGeomsTree(geoms: MultiPolygon[]): MultiPolygon {
  const nonEmpty = geoms.map((g) => quantizeMultiPolygon(g, 4)).filter((g) => g.length > 0);
  if (nonEmpty.length === 0) return [];
  if (nonEmpty.length === 1) return safePcOp('union', nonEmpty[0], []);

  let layer = nonEmpty;
  while (layer.length > 1) {
    const nextLayer: MultiPolygon[] = [];
    for (let i = 0; i < layer.length; i += 2) {
      if (i + 1 >= layer.length) {
        nextLayer.push(layer[i]);
      } else {
        const merged = safePcOp('union', layer[i], [layer[i + 1]]);
        if (merged.length > 0) {
          nextLayer.push(merged);
        } else {
          // Preserve both if pairwise merge unexpectedly returned empty
          nextLayer.push([...layer[i], ...layer[i + 1]]);
        }
      }
    }
    layer = nextLayer;
  }
  return quantizeMultiPolygon(layer[0], 4);
}

/**
 * Removes microscopic numerical sliver polygons or sliver holes left by near-coincident boolean seams.
 */
function removeMicroSliverRings(geom: MultiPolygon, aggressiveHoleCleanup: boolean): MultiPolygon {
  const out: MultiPolygon = [];
  for (const poly of geom) {
    if (!poly || poly.length === 0) continue;
    const outer = poly[0];
    const outerArea = Math.abs(ringSignedArea(outer));
    const outerBB = ringBBox(outer);
    if (outerArea < 0.05 || (outerArea < 0.25 && Math.min(outerBB.w, outerBB.h) < 0.2)) {
      continue;
    }

    const keptRings: Ring[] = [outer];
    for (let i = 1; i < poly.length; i++) {
      const hole = poly[i];
      const holeArea = Math.abs(ringSignedArea(hole));
      const holeBB = ringBBox(hole);
      const minDim = Math.min(holeBB.w, holeBB.h);
      if (aggressiveHoleCleanup) {
        // Drop hairline seam slits / kissing corner gaps inside welded solids
        if (holeArea < 0.8 || (minDim < 0.4 && holeArea < 12)) {
          continue;
        }
      } else if (holeArea < 0.05 || (minDim < 0.15 && holeArea < 0.25)) {
        continue;
      }
      keptRings.push(hole);
    }
    out.push(keptRings);
  }
  return out;
}

/**
 * Snaps nearly-coincident seams between DIFFERENT objects so touching panels with
 * sub-pixel mm-rounding, strokeWidth/2 offsets, or OSNAP float drift weld cleanly
 * without leaving double internal edges or creating bevels.
 */
function canonicalizeSeamCoordinates(geoms: MultiPolygon[], seamTol: number): MultiPolygon[] {
  if (geoms.length < 2 || seamTol <= 0) return geoms;

  // Clone deeply so we can mutate coordinates safely
  const cloned: MultiPolygon[] = geoms.map((mp) =>
    mp.map((poly) => poly.map((ring) => ring.map(([x, y]): Pair => [x, y])))
  );

  // --- Phase 1: Axis-Aligned Edge Clustering across distinct objects ---
  interface AxisEdge {
    geomIdx: number;
    coord: number; // x for vertical, y for horizontal
    spanMin: number;
    spanMax: number;
    spanLen: number;
    refs: { polyIdx: number; ringIdx: number; ptIdx: number }[];
  }

  const vEdges: AxisEdge[] = [];
  const hEdges: AxisEdge[] = [];

  for (let gi = 0; gi < cloned.length; gi++) {
    const mp = cloned[gi];
    for (let pi = 0; pi < mp.length; pi++) {
      const poly = mp[pi];
      for (let ri = 0; ri < poly.length; ri++) {
        const ring = poly[ri];
        const n = ring.length - 1;
        for (let k = 0; k < n; k++) {
          const a = ring[k];
          const b = ring[k + 1];
          const dx = Math.abs(b[0] - a[0]);
          const dy = Math.abs(b[1] - a[1]);
          if (dx <= 0.025 && dy >= 1.2) {
            const minY = Math.min(a[1], b[1]);
            const maxY = Math.max(a[1], b[1]);
            vEdges.push({
              geomIdx: gi,
              coord: (a[0] + b[0]) * 0.5,
              spanMin: minY,
              spanMax: maxY,
              spanLen: maxY - minY,
              refs: [
                { polyIdx: pi, ringIdx: ri, ptIdx: k },
                { polyIdx: pi, ringIdx: ri, ptIdx: (k + 1) % n },
              ],
            });
          } else if (dy <= 0.025 && dx >= 1.2) {
            const minX = Math.min(a[0], b[0]);
            const maxX = Math.max(a[0], b[0]);
            hEdges.push({
              geomIdx: gi,
              coord: (a[1] + b[1]) * 0.5,
              spanMin: minX,
              spanMax: maxX,
              spanLen: maxX - minX,
              refs: [
                { polyIdx: pi, ringIdx: ri, ptIdx: k },
                { polyIdx: pi, ringIdx: ri, ptIdx: (k + 1) % n },
              ],
            });
          }
        }
      }
    }
  }

  const snapAxisEdges = (edges: AxisEdge[], coordIndex: 0 | 1) => {
    if (edges.length < 2) return;
    const parent = edges.map((_, i) => i);
    const find = (i: number): number => {
      while (parent[i] !== i) {
        parent[i] = parent[parent[i]];
        i = parent[i];
      }
      return i;
    };
    const unite = (a: number, b: number) => {
      const ra = find(a);
      const rb = find(b);
      if (ra !== rb) parent[rb] = ra;
    };

    for (let i = 0; i < edges.length; i++) {
      for (let j = i + 1; j < edges.length; j++) {
        const ea = edges[i];
        const eb = edges[j];
        if (ea.geomIdx === eb.geomIdx) continue;
        if (Math.abs(ea.coord - eb.coord) > seamTol) continue;
        // Require overlapping or touching perpendicular span so unrelated edges never snap
        if (Math.max(ea.spanMin, eb.spanMin) <= Math.min(ea.spanMax, eb.spanMax) + seamTol) {
          unite(i, j);
        }
      }
    }

    const clusters = new Map<number, AxisEdge[]>();
    for (let i = 0; i < edges.length; i++) {
      const root = find(i);
      const list = clusters.get(root);
      if (list) list.push(edges[i]);
      else clusters.set(root, [edges[i]]);
    }

    for (const group of clusters.values()) {
      if (group.length < 2) continue;
      // Only snap if cluster spans <= 1.25 * seamTol (prevent chain-drifting across multiple steps)
      let minC = Infinity;
      let maxC = -Infinity;
      let bestAnchor = group[0];
      for (const e of group) {
        if (e.coord < minC) minC = e.coord;
        if (e.coord > maxC) maxC = e.coord;
        if (e.spanLen > bestAnchor.spanLen) bestAnchor = e;
      }
      if (maxC - minC > seamTol * 1.25) continue;
      const targetCoord = Number(bestAnchor.coord.toFixed(4));
      for (const e of group) {
        const mp = cloned[e.geomIdx];
        for (const r of e.refs) {
          const ring = mp[r.polyIdx][r.ringIdx];
          const n = ring.length - 1;
          ring[r.ptIdx][coordIndex] = targetCoord;
          if (r.ptIdx === 0) ring[n][coordIndex] = targetCoord;
        }
      }
    }
  };

  snapAxisEdges(vEdges, 0);
  snapAxisEdges(hEdges, 1);

  // --- Phase 2: Angled / Diagonal Seam Snap (Vertex-to-Vertex & Vertex-to-Straight-Edge) ---
  interface StraightSeg {
    geomIdx: number;
    ax: number;
    ay: number;
    bx: number;
    by: number;
    len: number;
  }

  const straightSegs: StraightSeg[] = [];
  for (let gi = 0; gi < cloned.length; gi++) {
    for (const poly of cloned[gi]) {
      for (const ring of poly) {
        const n = ring.length - 1;
        for (let k = 0; k < n; k++) {
          const a = ring[k];
          const b = ring[k + 1];
          const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
          if (len >= 2.0) {
            straightSegs.push({
              geomIdx: gi,
              ax: a[0],
              ay: a[1],
              bx: b[0],
              by: b[1],
              len,
            });
          }
        }
      }
    }
  }

  if (straightSegs.length > 0) {
    for (let gi = 0; gi < cloned.length; gi++) {
      for (const poly of cloned[gi]) {
        for (const ring of poly) {
          const n = ring.length - 1;
          for (let k = 0; k < n; k++) {
            const prev = ring[(k - 1 + n) % n];
            const curr = ring[k];
            const next = ring[(k + 1) % n];
            const prevLen = Math.hypot(curr[0] - prev[0], curr[1] - prev[1]);
            const nextLen = Math.hypot(next[0] - curr[0], next[1] - curr[1]);
            // Do not jitter dense curve tessellation vertices
            if (prevLen < 2.0 || nextLen < 2.0) continue;

            let bestDist = seamTol;
            let bestPt: Pair | null = null;
            const localTol = Math.min(seamTol, Math.min(prevLen, nextLen) * 0.25);
            bestDist = localTol;

            for (const seg of straightSegs) {
              if (seg.geomIdx === gi) continue;
              // Quick bbox reject
              if (
                curr[0] < Math.min(seg.ax, seg.bx) - localTol ||
                curr[0] > Math.max(seg.ax, seg.bx) + localTol ||
                curr[1] < Math.min(seg.ay, seg.by) - localTol ||
                curr[1] > Math.max(seg.ay, seg.by) + localTol
              ) {
                continue;
              }
              const dA = Math.hypot(curr[0] - seg.ax, curr[1] - seg.ay);
              if (dA > 1e-4 && dA <= bestDist) {
                bestDist = dA;
                bestPt = [seg.ax, seg.ay];
                continue;
              }
              const dB = Math.hypot(curr[0] - seg.bx, curr[1] - seg.by);
              if (dB > 1e-4 && dB <= bestDist) {
                bestDist = dB;
                bestPt = [seg.bx, seg.by];
                continue;
              }
              const dx = seg.bx - seg.ax;
              const dy = seg.by - seg.ay;
              const len2 = dx * dx + dy * dy;
              if (len2 < 1e-6) continue;
              const t = ((curr[0] - seg.ax) * dx + (curr[1] - seg.ay) * dy) / len2;
              if (t >= 0 && t <= 1) {
                const px = seg.ax + t * dx;
                const py = seg.ay + t * dy;
                const dp = Math.hypot(curr[0] - px, curr[1] - py);
                if (dp > 1e-4 && dp <= bestDist) {
                  bestDist = dp;
                  bestPt = [Number(px.toFixed(4)), Number(py.toFixed(4))];
                }
              }
            }

            if (bestPt) {
              curr[0] = bestPt[0];
              curr[1] = bestPt[1];
              if (k === 0) {
                ring[n][0] = bestPt[0];
                ring[n][1] = bestPt[1];
              }
            }
          }
        }
      }
    }
  }

  return cloned.map((mp) => quantizeMultiPolygon(mp, 4));
}

/**
 * Chains open polylines whose endpoints meet within `tol` into closed loops or longer chains.
 */
function chainOpenPolylines(
  items: { pts: VecPt[]; halfWidth: number }[],
  tol: number = 0.5
): { closedRings: Ring[]; remainingOpen: { pts: VecPt[]; halfWidth: number }[] } {
  if (items.length === 0) return { closedRings: [], remainingOpen: [] };

  const chains = items.map((it) => ({
    pts: it.pts.map((p) => ({ ...p })),
    halfWidth: it.halfWidth,
    used: false,
  }));

  let mergedAny = true;
  while (mergedAny) {
    mergedAny = false;
    for (let i = 0; i < chains.length; i++) {
      const a = chains[i];
      if (a.used || a.pts.length < 2) continue;
      // Already closed on its own?
      if (a.pts.length >= 3 && ptDist(a.pts[0], a.pts[a.pts.length - 1]) <= tol) continue;

      for (let j = i + 1; j < chains.length; j++) {
        const b = chains[j];
        if (b.used || b.pts.length < 2) continue;
        const a0 = a.pts[0];
        const a1 = a.pts[a.pts.length - 1];
        const b0 = b.pts[0];
        const b1 = b.pts[b.pts.length - 1];

        if (ptDist(a1, b0) <= tol) {
          a.pts = [...a.pts, ...b.pts.slice(1)];
          a.halfWidth = Math.max(a.halfWidth, b.halfWidth);
          b.used = true;
          mergedAny = true;
          break;
        }
        if (ptDist(a1, b1) <= tol) {
          a.pts = [...a.pts, ...[...b.pts].reverse().slice(1)];
          a.halfWidth = Math.max(a.halfWidth, b.halfWidth);
          b.used = true;
          mergedAny = true;
          break;
        }
        if (ptDist(a0, b1) <= tol) {
          a.pts = [...b.pts, ...a.pts.slice(1)];
          a.halfWidth = Math.max(a.halfWidth, b.halfWidth);
          b.used = true;
          mergedAny = true;
          break;
        }
        if (ptDist(a0, b0) <= tol) {
          a.pts = [...[...b.pts].reverse(), ...a.pts.slice(1)];
          a.halfWidth = Math.max(a.halfWidth, b.halfWidth);
          b.used = true;
          mergedAny = true;
          break;
        }
      }
      if (mergedAny) break;
    }
  }

  const closedRings: Ring[] = [];
  const remainingOpen: { pts: VecPt[]; halfWidth: number }[] = [];

  for (const ch of chains) {
    if (ch.used || ch.pts.length < 2) continue;
    const first = ch.pts[0];
    const last = ch.pts[ch.pts.length - 1];
    if (ch.pts.length >= 3 && ptDist(first, last) <= tol) {
      const ring: Ring = ch.pts.map((p): Pair => [Number(p.x.toFixed(4)), Number(p.y.toFixed(4))]);
      ring[ring.length - 1] = [ring[0][0], ring[0][1]];
      if (Math.abs(ringSignedArea(ring)) > 0.05) {
        closedRings.push(ring);
        continue;
      }
    }
    remainingOpen.push({ pts: ch.pts, halfWidth: ch.halfWidth });
  }

  return { closedRings, remainingOpen };
}

/**
 * Expands an open polyline into a clean closed stroke ribbon polygon with joined corners.
 */
function buildOpenStrokeRibbon(pts: VecPt[], halfWidth: number): MultiPolygon {
  if (pts.length < 2) return [];
  const hw = Math.max(0.25, halfWidth);
  const segGeoms: MultiPolygon[] = [];

  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len = Math.hypot(dx, dy);
    if (len < 0.02) continue;
    const nx = (-dy / len) * hw;
    const ny = (dx / len) * hw;
    const ring: Ring = [
      [Number((a.x + nx).toFixed(4)), Number((a.y + ny).toFixed(4))],
      [Number((b.x + nx).toFixed(4)), Number((b.y + ny).toFixed(4))],
      [Number((b.x - nx).toFixed(4)), Number((b.y - ny).toFixed(4))],
      [Number((a.x - nx).toFixed(4)), Number((a.y - ny).toFixed(4))],
      [Number((a.x + nx).toFixed(4)), Number((a.y + ny).toFixed(4))],
    ];
    segGeoms.push([[ring]]);

    // Add octagonal join cap at interior vertices so bends have zero V-gaps
    if (i > 0) {
      const capRing: Ring = [];
      const sides = 8;
      for (let s = 0; s < sides; s++) {
        const ang = (s * Math.PI * 2) / sides;
        capRing.push([
          Number((a.x + Math.cos(ang) * hw).toFixed(4)),
          Number((a.y + Math.sin(ang) * hw).toFixed(4)),
        ]);
      }
      capRing.push([capRing[0][0], capRing[0][1]]);
      segGeoms.push([[capRing]]);
    }
  }

  return unionGeomsTree(segGeoms);
}

interface ExtractedObjectGeom {
  geom: MultiPolygon;
  openPolylines: { pts: VecPt[]; halfWidth: number }[];
  hadClosedShape: boolean;
}

function combineRingsByFillRule(rings: Ring[], fillRule: string): MultiPolygon {
  if (rings.length === 0) return [];
  if (rings.length === 1) {
    return safePcOp('union', [[rings[0]]], []);
  }
  if (fillRule === 'evenodd') {
    let acc = safePcOp('union', [[rings[0]]], []);
    for (let i = 1; i < rings.length; i++) {
      const nextRing = safePcOp('union', [[rings[i]]], []);
      if (nextRing.length > 0) {
        acc = acc.length === 0 ? nextRing : safePcOp('xor', acc, [nextRing]);
      }
    }
    return acc;
  }

  // SVG / Fabric 'nonzero' winding rule:
  // Separate rings by winding orientation; larger-area winding group is primary fill,
  // opposite-winding rings subtract if enclosed inside primary fill, else union.
  const posList: MultiPolygon[] = [];
  const negList: MultiPolygon[] = [];
  let posTotalArea = 0;
  let negTotalArea = 0;

  for (const r of rings) {
    const area = ringSignedArea(r);
    const norm = safePcOp('union', [[r]], []);
    if (norm.length === 0) continue;
    if (area >= 0) {
      posTotalArea += Math.abs(area);
      posList.push(norm);
    } else {
      negTotalArea += Math.abs(area);
      negList.push(norm);
    }
  }

  if (posList.length === 0) return unionGeomsTree(negList);
  if (negList.length === 0) return unionGeomsTree(posList);

  const primary = posTotalArea >= negTotalArea ? unionGeomsTree(posList) : unionGeomsTree(negList);
  const secondary = posTotalArea >= negTotalArea ? negList : posList;

  let acc = primary;
  for (const sec of secondary) {
    const sample = sec[0]?.[0] ? findInteriorPointInRing(sec[0][0]) : null;
    const isInsidePrimary =
      sample !== null &&
      acc.some((poly) => poly[0] && pointInRing(sample, poly[0]));
    if (isInsidePrimary) {
      acc = safePcOp('difference', acc, [sec]);
    } else {
      acc = safePcOp('union', acc, [sec]);
    }
  }
  return acc;
}

function extractObjectGeometry(obj: fabric.FabricObject): ExtractedObjectGeom {
  const subs = collectObjectSceneSubpaths(obj);
  const rings: Ring[] = [];
  const rawOpenPolylines: VecPt[][] = [];

  const sw = typeof obj.strokeWidth === 'number' && obj.strokeWidth > 0 ? obj.strokeWidth : 0.5;
  const avgScale = ((Math.abs(obj.scaleX || 1) + Math.abs(obj.scaleY || 1)) * 0.5) || 1;
  const halfW = Math.max(0.25, sw * (obj.strokeUniform ? 1 : avgScale) * 0.5);

  const objHasFill = hasVisibleFill(obj.fill);

  for (const sp of subs) {
    if (!sp.segs || sp.segs.length === 0) continue;
    const pts: VecPt[] = [sp.segs[0].p0];
    for (const seg of sp.segs) {
      if (seg.type === 'L') {
        pts.push(seg.p1);
      } else {
        flattenCubicToRingPts(seg.p0, seg.cp1, seg.cp2, seg.p1, pts, 0);
      }
    }

    // Remove near-duplicate consecutive vertices
    const dedupOpen: VecPt[] = [];
    for (const p of pts) {
      const prev = dedupOpen[dedupOpen.length - 1];
      if (!prev || Math.hypot(p.x - prev.x, p.y - prev.y) > 0.005) {
        dedupOpen.push({ x: Number(p.x.toFixed(4)), y: Number(p.y.toFixed(4)) });
      }
    }
    if (dedupOpen.length < 2) continue;

    // A subpath is closed ONLY if explicitly closed OR filled non-line/non-polyline shape
    const treatAsClosed =
      sp.closed ||
      (obj.type !== 'line' && obj.type !== 'polyline' && objHasFill && dedupOpen.length >= 3);

    if (treatAsClosed) {
      const dedup: Pair[] = dedupOpen.map((p) => [p.x, p.y]);
      const first = dedup[0];
      const last = dedup[dedup.length - 1];
      if (Math.hypot(first[0] - last[0], first[1] - last[1]) > 0.005) {
        dedup.push([first[0], first[1]]);
      } else {
        dedup[dedup.length - 1] = [first[0], first[1]];
      }

      const signedArea = Math.abs(ringSignedArea(dedup));
      const bboxArea = ringBBoxArea(dedup);
      if (dedup.length >= 4 && (signedArea > 0.02 || (sp.closed && bboxArea > 0.25))) {
        rings.push(dedup);
      } else if (!sp.closed) {
        rawOpenPolylines.push(dedupOpen);
      }
    } else {
      rawOpenPolylines.push(dedupOpen);
    }
  }

  // Chain open polylines belonging to the same object if they form closed loops
  const chained = chainOpenPolylines(
    rawOpenPolylines.map((pts) => ({ pts, halfWidth: halfW })),
    0.5
  );
  for (const r of chained.closedRings) {
    rings.push(r);
  }

  const fillRule = ((obj as any).fillRule as string) || 'nonzero';
  const geom = combineRingsByFillRule(rings, fillRule);

  return {
    geom,
    openPolylines: chained.remainingOpen,
    hadClosedShape: rings.length > 0 && geom.length > 0,
  };
}

/**
 * Curve-safe collinear point simplification tracking `lastKept` rather than immediate neighbor,
 * so straight segments merge cleanly while smooth arcs never collapse into chords.
 */
function simplifyCollinearRing(ring: Ring): Pair[] {
  const n =
    ring.length > 1 &&
    ring[0][0] === ring[ring.length - 1][0] &&
    ring[0][1] === ring[ring.length - 1][1]
      ? ring.length - 1
      : ring.length;
  if (n < 3) return [];

  const openPts: Pair[] = ring.slice(0, n);
  const cleaned: Pair[] = [openPts[0]];

  for (let i = 1; i < openPts.length; i++) {
    const lastKept = cleaned[cleaned.length - 1];
    const curr = openPts[i];
    const next = openPts[(i + 1) % openPts.length];

    // If curr coincides with lastKept, skip
    if (Math.hypot(curr[0] - lastKept[0], curr[1] - lastKept[1]) < 0.002) {
      continue;
    }

    const d = pointToLineDist(
      { x: curr[0], y: curr[1] },
      { x: lastKept[0], y: lastKept[1] },
      { x: next[0], y: next[1] }
    );

    if (d > 0.004) {
      cleaned.push(curr);
    }
  }

  // Check if first point is collinear between cleaned[last] and cleaned[1]
  if (cleaned.length >= 4) {
    const prev = cleaned[cleaned.length - 1];
    const first = cleaned[0];
    const second = cleaned[1];
    const d0 = pointToLineDist(
      { x: first[0], y: first[1] },
      { x: prev[0], y: prev[1] },
      { x: second[0], y: second[1] }
    );
    if (d0 <= 0.004) {
      cleaned.shift();
    }
  }

  return cleaned.length >= 3 ? cleaned : openPts;
}

function hasVisibleFill(fill: unknown): boolean {
  if (!fill) return false;
  if (typeof fill === 'string') {
    const s = fill.trim().toLowerCase();
    return s !== '' && s !== 'transparent' && s !== 'none';
  }
  return true;
}

function pickStyleSource(objs: fabric.FabricObject[], preferLast: boolean): fabric.FabricObject {
  const ordered = preferLast ? [...objs].reverse() : objs;
  const withFill = ordered.find((o) => hasVisibleFill(o.fill));
  return withFill || ordered[0];
}

function cloneFillForNewPath(
  styleSource: fabric.FabricObject,
  pathLeft: number,
  pathTop: number,
  pathWidth: number,
  pathHeight: number
): fabric.FabricObject['fill'] {
  const fill = styleSource.fill;
  if (!fill || typeof fill === 'string') return fill;

  if (typeof (fill as any).toObject === 'function') {
    const raw = (fill as any).toObject();
    if (raw && (raw.type === 'linear' || raw.type === 'radial')) {
      const coords = { ...(raw.coords || {}) };
      if ((raw.gradientUnits || 'pixels') === 'pixels') {
        const mat = styleSource.calcTransformMatrix();
        const off = (styleSource as any).pathOffset
          ? { x: (styleSource as any).pathOffset.x || 0, y: (styleSource as any).pathOffset.y || 0 }
          : { x: (styleSource.width || 0) / 2, y: (styleSource.height || 0) / 2 };
        const mapCoord = (gx: number, gy: number) => {
          const scene = fabric.util.transformPoint(new fabric.Point(gx - off.x, gy - off.y), mat);
          return {
            x: scene.x - pathLeft,
            y: scene.y - pathTop,
          };
        };
        if (typeof coords.x1 === 'number' && typeof coords.y1 === 'number') {
          const p1 = mapCoord(coords.x1, coords.y1);
          coords.x1 = p1.x;
          coords.y1 = p1.y;
        }
        if (typeof coords.x2 === 'number' && typeof coords.y2 === 'number') {
          const p2 = mapCoord(coords.x2, coords.y2);
          coords.x2 = p2.x;
          coords.y2 = p2.y;
        }
        if (typeof coords.r1 === 'number' && pathWidth > 0 && (styleSource.width || 0) > 0) {
          coords.r1 = coords.r1 * (pathWidth / (styleSource.width || 1));
        }
        if (typeof coords.r2 === 'number' && pathHeight > 0 && (styleSource.height || 0) > 0) {
          coords.r2 = coords.r2 * (pathHeight / (styleSource.height || 1));
        }
      }
      if (raw.type === 'radial') {
        return new fabric.Gradient<'radial'>({ ...raw, type: 'radial', coords });
      }
      return new fabric.Gradient<'linear'>({ ...raw, type: 'linear', coords });
    }
  }
  return fill;
}

function buildPathFromSubpaths(
  subpaths: SceneSubpath[],
  styleSource: fabric.FabricObject,
  label: string,
  overrideOutlineOnly: boolean = false,
  treatLineRibbonAsSolidFill: boolean = false
): fabric.Path | null {
  const parts: string[] = [];
  for (const sp of subpaths) {
    if (!sp.segs || sp.segs.length === 0) continue;
    const start = sp.segs[0].p0;
    parts.push(`M ${Number(start.x.toFixed(3))} ${Number(start.y.toFixed(3))}`);
    for (const seg of sp.segs) {
      if (seg.type === 'L') {
        parts.push(`L ${Number(seg.p1.x.toFixed(3))} ${Number(seg.p1.y.toFixed(3))}`);
      } else {
        parts.push(
          `C ${Number(seg.cp1.x.toFixed(3))} ${Number(seg.cp1.y.toFixed(3))} ${Number(seg.cp2.x.toFixed(3))} ${Number(seg.cp2.y.toFixed(3))} ${Number(seg.p1.x.toFixed(3))} ${Number(seg.p1.y.toFixed(3))}`
        );
      }
    }
    if (sp.closed) parts.push('Z');
  }
  if (parts.length === 0) return null;

  const d = parts.join(' ');
  const allOpenSubpaths = subpaths.every((sp) => !sp.closed);

  let rawFill: any = overrideOutlineOnly
    ? 'transparent'
    : allOpenSubpaths
    ? 'transparent'
    : styleSource.type === 'line'
    ? treatLineRibbonAsSolidFill
      ? styleSource.stroke || '#000000'
      : 'transparent'
    : styleSource.fill !== undefined
    ? styleSource.fill || 'transparent'
    : '#00a651';

  let stroke = overrideOutlineOnly
    ? '#000000'
    : treatLineRibbonAsSolidFill && styleSource.type === 'line'
    ? 'transparent'
    : styleSource.stroke !== undefined
    ? styleSource.stroke
    : '#000000';
  let strokeWidth = overrideOutlineOnly
    ? 0.25
    : treatLineRibbonAsSolidFill && styleSource.type === 'line'
    ? 0
    : styleSource.strokeWidth !== undefined
    ? styleSource.strokeWidth
    : 0.25;

  if (!overrideOutlineOnly && !hasVisibleFill(rawFill) && (!stroke || stroke === 'transparent' || strokeWidth <= 0)) {
    stroke = '#000000';
    strokeWidth = Math.max(1, strokeWidth || 0);
  }

  const pathObj = new fabric.Path(d, {
    fill: typeof rawFill === 'string' ? rawFill : '#00a651',
    stroke,
    strokeWidth,
    strokeDashArray:
      !overrideOutlineOnly && Array.isArray(styleSource.strokeDashArray)
        ? [...styleSource.strokeDashArray]
        : undefined,
    strokeUniform: true,
    fillRule: 'evenodd',
    opacity: overrideOutlineOnly ? 1 : styleSource.opacity ?? 1,
    originX: 'left',
    originY: 'top',
  });
  if (!overrideOutlineOnly && rawFill && typeof rawFill !== 'string') {
    const mappedFill = cloneFillForNewPath(
      styleSource,
      pathObj.left || 0,
      pathObj.top || 0,
      pathObj.width || 1,
      pathObj.height || 1
    );
    if (mappedFill) pathObj.set('fill', mappedFill);
  }
  (pathObj as any).isCurve = true;
  (pathObj as any).isCombinedCurve = subpaths.length > 1;
  disableObjectCaching(pathObj);
  ensureObjectId(pathObj, label);
  pathObj.setCoords();
  return pathObj;
}

function buildPathFromMultiPolygon(
  geom: MultiPolygon,
  styleSource: fabric.FabricObject,
  label: string,
  overrideOutlineOnly: boolean = false,
  treatLineRibbonAsSolidFill: boolean = false
): fabric.Path | null {
  if (!geom || geom.length === 0) return null;

  const subpaths: SceneSubpath[] = [];
  for (const poly of geom) {
    for (const ring of poly) {
      const pts = simplifyCollinearRing(ring);
      if (pts.length < 3) continue;
      const segs: SceneSeg[] = [];
      for (let i = 0; i < pts.length; i++) {
        const a = pts[i];
        const b = pts[(i + 1) % pts.length];
        segs.push({
          type: 'L',
          p0: { x: a[0], y: a[1] },
          p1: { x: b[0], y: b[1] },
        });
      }
      subpaths.push({ segs, closed: true });
    }
  }

  if (subpaths.length === 0) return null;
  return buildPathFromSubpaths(
    subpaths,
    styleSource,
    label,
    overrideOutlineOnly,
    treatLineRibbonAsSolidFill
  );
}

/**
 * Splits a multi-subpath fabric.Path (e.g. from Combine) back into separate fabric.Path objects.
 * Returns null if the path only has 1 subpath.
 */
export function breakApartCombinedPath(pathObj: fabric.Path): fabric.Path[] | null {
  const subs = extractSceneSubpaths(pathObj);
  if (!subs || subs.length <= 1) return null;

  const created: fabric.Path[] = [];
  for (let i = 0; i < subs.length; i++) {
    const sp = subs[i];
    const single = buildPathFromSubpaths(
      [sp as SceneSubpath],
      pathObj,
      `${getObjectLabel(pathObj)} (${i + 1})`,
      false
    );
    if (single) created.push(single);
  }
  return created.length > 1 ? created : null;
}

/**
 * Executes NuraDraw multi-object shaping / boolean / combine operations on the current canvas selection.
 */
export function executeShapeOperation(
  canvas: fabric.Canvas,
  op: ShapeOperation
): ShapeOpResult {
  const activeObj = canvas.getActiveObject();
  if (!canShapeSelection(activeObj)) {
    return { ok: false, message: 'Select two or more objects first' };
  }

  let wasGroup: fabric.Group | null = null;
  let selectedSorted: fabric.FabricObject[] = [];
  let minIndex = 0;
  let maxIndex = 0;
  let needsGroupUnpackOnCommit = false;

  if (activeObj!.type === 'activeselection') {
    const sel = activeObj as fabric.ActiveSelection;
    const allCanvasObjs = canvas.getObjects();
    selectedSorted = [...sel.getObjects()].sort(
      (a, b) => allCanvasObjs.indexOf(a) - allCanvasObjs.indexOf(b)
    );
    const indices = selectedSorted.map((o) => allCanvasObjs.indexOf(o)).filter((i) => i >= 0);
    minIndex = indices.length > 0 ? Math.min(...indices) : allCanvasObjs.length;
    maxIndex = indices.length > 0 ? Math.max(...indices) : allCanvasObjs.length;
    // Bake ActiveSelection transforms cleanly onto each independent object before extracting scene geometry
    canvas.discardActiveObject();
  } else if (activeObj!.type === 'group') {
    const grp = activeObj as fabric.Group;
    const allCanvasObjs = canvas.getObjects();
    const grpIdx = Math.max(0, allCanvasObjs.indexOf(grp));
    minIndex = grpIdx;
    maxIndex = grpIdx;
    // Inspect Group children non-destructively first; only unpack if operation succeeds & requires it
    selectedSorted = [...(grp.getObjects() || [])];
    wasGroup = grp;
    needsGroupUnpackOnCommit = op === 'trim' || op === 'simplify';
  }

  if (selectedSorted.length < 2) {
    return { ok: false, message: 'Select at least two objects' };
  }

  selectedSorted.forEach((o) => {
    if (typeof o.setCoords === 'function') o.setCoords();
  });

  const unpackGroupOnCanvas = (): fabric.FabricObject[] => {
    if (!wasGroup) return selectedSorted;
    const allCanvasObjs = canvas.getObjects();
    const grpIdx = Math.max(0, allCanvasObjs.indexOf(wasGroup));
    const children = wasGroup.removeAll();
    canvas.discardActiveObject();
    canvas.remove(wasGroup);
    children.forEach((child) => {
      child.set({ selectable: true, evented: true });
      child.setCoords();
    });
    if (children.length > 0) {
      canvas.insertAt(Math.min(grpIdx, canvas.getObjects().length), ...children);
    }
    wasGroup = null;
    selectedSorted = children;
    maxIndex = grpIdx + Math.max(0, children.length - 1);
    return children;
  };

  const removeOriginalSelectionFromCanvas = () => {
    if (wasGroup && canvas.getObjects().includes(wasGroup)) {
      canvas.discardActiveObject();
      canvas.remove(wasGroup);
      wasGroup = null;
      return;
    }
    selectedSorted.forEach((o) => canvas.remove(o));
  };

  const restoreSelection = () => {
    if (wasGroup && canvas.getObjects().includes(wasGroup)) {
      canvas.setActiveObject(wasGroup);
      canvas.requestRenderAll();
      return;
    }
    const present = selectedSorted.filter((o) => canvas.getObjects().includes(o));
    if (present.length > 1) {
      present.forEach((o) => o.setCoords());
      const nextSel = new fabric.ActiveSelection(present, { canvas });
      nextSel.setCoords();
      canvas.setActiveObject(nextSel);
    } else if (present.length === 1) {
      canvas.setActiveObject(present[0]);
    }
    canvas.requestRenderAll();
  };

  try {
    // 1. COMBINE (keeps exact Bezier curves with evenodd fill)
    if (op === 'combine') {
      const allSubpaths: SceneSubpath[] = [];
      for (const obj of selectedSorted) {
        allSubpaths.push(...collectObjectSceneSubpaths(obj));
      }
      if (allSubpaths.length === 0) {
        restoreSelection();
        return { ok: false, message: 'No vector paths available to Combine' };
      }
      const styleSrc = pickStyleSource(selectedSorted, true);
      const combined = buildPathFromSubpaths(allSubpaths, styleSrc, 'Combined Curve');
      if (!combined) {
        restoreSelection();
        return { ok: false, message: 'Failed to Combine selected objects' };
      }
      removeOriginalSelectionFromCanvas();
      canvas.insertAt(Math.min(minIndex, canvas.getObjects().length), combined);
      canvas.setActiveObject(combined);
      canvas.requestRenderAll();
      return {
        ok: true,
        label: 'Combine Objects',
        message: `Combined ${selectedSorted.length} objects into 1 curve (${allSubpaths.length} subpaths)`,
        createdCount: 1,
      };
    }

    // Extract closed polygon geometries + open polylines for all boolean operations
    const extracted = selectedSorted.map((o) => ({
      obj: o,
      ...extractObjectGeometry(o),
    }));

    // If open polylines exist across multiple objects (e.g. separate lines forming a closed box),
    // chain them together across objects first!
    const allOpenItems: { objIdx: number; pts: VecPt[]; halfWidth: number }[] = [];
    extracted.forEach((ex, objIdx) => {
      for (const opItem of ex.openPolylines) {
        allOpenItems.push({ objIdx, pts: opItem.pts, halfWidth: opItem.halfWidth });
      }
    });

    let chainedCrossClosed: MultiPolygon = [];
    if (allOpenItems.length > 0) {
      const chainedCross = chainOpenPolylines(
        allOpenItems.map((it) => ({ pts: it.pts, halfWidth: it.halfWidth })),
        0.5
      );
      if (chainedCross.closedRings.length > 0) {
        chainedCrossClosed = unionGeomsTree(
          chainedCross.closedRings.map((r) => safePcOp('union', [[r]], []))
        );
      }
      // Convert remaining unclosed polylines on each object to stroke ribbons
      for (let i = 0; i < extracted.length; i++) {
        const ex = extracted[i];
        if (!ex.hadClosedShape && ex.openPolylines.length > 0) {
          // If cross-chaining closed everything and this object has no closed shape of its own,
          // check if any unclosed tail remains
          const ribbons = ex.openPolylines
            .map((p) => buildOpenStrokeRibbon(p.pts, p.halfWidth))
            .filter((g) => g.length > 0);
          if (ribbons.length > 0) {
            ex.geom = unionGeomsTree(ribbons);
          }
        }
      }
    }

    let validGeoms = extracted
      .map((ex) => ({
        obj: ex.obj,
        geom: ex.geom,
        hadClosedShape: ex.hadClosedShape,
      }))
      .filter((g) => g.geom.length > 0);

    // For weld / create_boundary, if separate open lines chained across objects into closed loops,
    // use those clean closed polygons instead of stroke ribbons!
    if ((op === 'weld' || op === 'create_boundary') && chainedCrossClosed.length > 0) {
      const closedOnly = extracted
        .filter((ex) => ex.hadClosedShape)
        .map((ex) => ({ obj: ex.obj, geom: ex.geom, hadClosedShape: true }));
      const baseGeoms = [
        ...closedOnly,
        { obj: selectedSorted[0], geom: chainedCrossClosed, hadClosedShape: true },
      ];
      if (baseGeoms.length >= 1) {
        const rawGeoms = baseGeoms.map((g) => g.geom);
        const snapped = canonicalizeSeamCoordinates(rawGeoms, 0.65);
        const merged = removeMicroSliverRings(unionGeomsTree(snapped), true);
        if (merged.length > 0) {
          const styleSrc = pickStyleSource(selectedSorted, true);
          if (op === 'weld') {
            const welded = buildPathFromMultiPolygon(merged, styleSrc, 'Welded Curve');
            if (welded) {
              removeOriginalSelectionFromCanvas();
              canvas.insertAt(Math.min(minIndex, canvas.getObjects().length), welded);
              canvas.setActiveObject(welded);
              canvas.requestRenderAll();
              return {
                ok: true,
                label: 'Weld',
                message: `Welded ${selectedSorted.length} objects`,
                createdCount: 1,
              };
            }
          } else {
            const outerOnly: MultiPolygon = merged
              .filter((poly: Polygon) => poly.length > 0)
              .map((poly: Polygon) => [poly[0]]);
            const boundary = buildPathFromMultiPolygon(outerOnly, selectedSorted[0], 'Boundary', true);
            if (boundary) {
              canvas.insertAt(Math.min(maxIndex + 1, canvas.getObjects().length), boundary);
              canvas.setActiveObject(boundary);
              canvas.requestRenderAll();
              return {
                ok: true,
                label: 'Create Boundary',
                message: 'Created outer boundary path',
                createdCount: 1,
              };
            }
          }
        }
      }
    }

    if (validGeoms.length < 2) {
      restoreSelection();
      return { ok: false, message: 'Select at least two vector shapes' };
    }

    // Canonicalize near-coincident seams between objects before boolean clipping
    const isWeldOrBoundary = op === 'weld' || op === 'create_boundary';
    const seamTol = isWeldOrBoundary ? 0.65 : 0.05;
    const snappedGeoms = canonicalizeSeamCoordinates(
      validGeoms.map((g) => g.geom),
      seamTol
    );
    validGeoms = validGeoms.map((g, idx) => ({
      ...g,
      geom: snappedGeoms[idx] && snappedGeoms[idx].length > 0 ? snappedGeoms[idx] : g.geom,
    }));

    const allRibbonOnly = validGeoms.every((g) => !g.hadClosedShape);

    // 2. WELD (Union of all selected objects)
    if (op === 'weld') {
      const merged = removeMicroSliverRings(
        unionGeomsTree(validGeoms.map((g) => g.geom)),
        true
      );
      const styleSrc = pickStyleSource(selectedSorted, true);
      const welded = buildPathFromMultiPolygon(
        merged,
        styleSrc,
        'Welded Curve',
        false,
        allRibbonOnly
      );
      if (!welded) {
        restoreSelection();
        return { ok: false, message: 'Weld produced an empty result' };
      }
      removeOriginalSelectionFromCanvas();
      canvas.insertAt(Math.min(minIndex, canvas.getObjects().length), welded);
      canvas.setActiveObject(welded);
      canvas.requestRenderAll();
      return {
        ok: true,
        label: 'Weld',
        message: `Welded ${selectedSorted.length} objects`,
        createdCount: 1,
      };
    }

    // Unpack Group safely now that we know geometry is valid for Trim / Simplify
    if (needsGroupUnpackOnCommit && wasGroup) {
      const unpacked = unpackGroupOnCanvas();
      // Remap validGeoms objects to the unpacked canvas references (they are the same instances!)
      validGeoms = validGeoms.filter((g) => unpacked.includes(g.obj));
      if (validGeoms.length < 2) {
        restoreSelection();
        return { ok: false, message: 'Select at least two vector shapes' };
      }
    }

    // 3. TRIM (Top/front objects cut into bottom/back target object; cutters stay intact)
    if (op === 'trim') {
      const targetEntry = validGeoms[0];
      const cutterUnion = unionGeomsTree(validGeoms.slice(1).map((g) => g.geom));
      const trimmedGeom = removeMicroSliverRings(
        safePcOp('difference', targetEntry.geom, [cutterUnion]),
        false
      );

      const targetIdx = canvas.getObjects().indexOf(targetEntry.obj);
      canvas.remove(targetEntry.obj);

      const trimmedPath = buildPathFromMultiPolygon(
        trimmedGeom,
        targetEntry.obj,
        `${getObjectLabel(targetEntry.obj)} (Trimmed)`,
        false,
        !targetEntry.hadClosedShape
      );
      if (trimmedPath) {
        canvas.insertAt(Math.max(0, Math.min(targetIdx, canvas.getObjects().length)), trimmedPath);
        canvas.setActiveObject(trimmedPath);
        canvas.requestRenderAll();
        return { ok: true, label: 'Trim', message: 'Trimmed target object', createdCount: 1 };
      }
      canvas.requestRenderAll();
      return { ok: true, label: 'Trim', message: 'Target object completely trimmed away', createdCount: 0 };
    }

    // 4. INTERSECT (Creates new object from overlap; original objects remain intact)
    if (op === 'intersect') {
      let overlap: MultiPolygon = validGeoms[0].geom;
      for (let i = 1; i < validGeoms.length; i++) {
        overlap = safePcOp('intersection', overlap, [validGeoms[i].geom]);
        if (overlap.length === 0) break;
      }
      overlap = removeMicroSliverRings(overlap, false);
      if (overlap.length === 0) {
        restoreSelection();
        return { ok: false, message: 'Selected objects do not intersect' };
      }
      const styleSrc = pickStyleSource(selectedSorted, false);
      const intersected = buildPathFromMultiPolygon(
        overlap,
        styleSrc,
        'Intersection',
        false,
        allRibbonOnly
      );
      if (!intersected) {
        restoreSelection();
        return { ok: false, message: 'Selected objects do not intersect' };
      }
      canvas.insertAt(Math.min(maxIndex + 1, canvas.getObjects().length), intersected);
      canvas.setActiveObject(intersected);
      canvas.requestRenderAll();
      return { ok: true, label: 'Intersect', message: 'Created intersection object', createdCount: 1 };
    }

    // 5. SIMPLIFY (Each lower object has upper overlapping objects trimmed out of it)
    if (op === 'simplify') {
      const resultingObjs: fabric.FabricObject[] = [];
      for (let i = 0; i < validGeoms.length; i++) {
        const entry = validGeoms[i];
        if (i === validGeoms.length - 1) {
          resultingObjs.push(entry.obj);
          continue;
        }
        const upperUnion = unionGeomsTree(validGeoms.slice(i + 1).map((g) => g.geom));
        const hasOverlap =
          removeMicroSliverRings(safePcOp('intersection', entry.geom, [upperUnion]), false).length > 0;
        if (!hasOverlap) {
          // Preserve untouched non-overlapping native objects (Rect, Circle, etc.)
          resultingObjs.push(entry.obj);
          continue;
        }
        const diff = removeMicroSliverRings(
          safePcOp('difference', entry.geom, [upperUnion]),
          false
        );
        const idx = canvas.getObjects().indexOf(entry.obj);
        canvas.remove(entry.obj);
        const simplifiedPath = buildPathFromMultiPolygon(
          diff,
          entry.obj,
          `${getObjectLabel(entry.obj)}`,
          false,
          !entry.hadClosedShape
        );
        if (simplifiedPath) {
          canvas.insertAt(Math.max(0, Math.min(idx, canvas.getObjects().length)), simplifiedPath);
          resultingObjs.push(simplifiedPath);
        }
      }
      resultingObjs.forEach((o) => o.setCoords());
      if (resultingObjs.length > 1) {
        const nextSel = new fabric.ActiveSelection(resultingObjs, { canvas });
        nextSel.setCoords();
        canvas.setActiveObject(nextSel);
      } else if (resultingObjs.length === 1) {
        canvas.setActiveObject(resultingObjs[0]);
      }
      canvas.requestRenderAll();
      return {
        ok: true,
        label: 'Simplify',
        message: 'Simplified overlapping objects',
        createdCount: resultingObjs.length,
      };
    }

    // 6. FRONT MINUS BACK (Topmost front object minus all objects behind it; back objects removed)
    if (op === 'front_minus_back') {
      const frontEntry = validGeoms[validGeoms.length - 1];
      const backUnion = unionGeomsTree(validGeoms.slice(0, -1).map((g) => g.geom));
      const diff = removeMicroSliverRings(
        safePcOp('difference', frontEntry.geom, [backUnion]),
        false
      );

      removeOriginalSelectionFromCanvas();
      const resultPath = buildPathFromMultiPolygon(
        diff,
        frontEntry.obj,
        'Front Minus Back',
        false,
        !frontEntry.hadClosedShape
      );
      if (resultPath) {
        canvas.insertAt(Math.min(minIndex, canvas.getObjects().length), resultPath);
        canvas.setActiveObject(resultPath);
        canvas.requestRenderAll();
        return { ok: true, label: 'Front Minus Back', message: 'Applied Front Minus Back', createdCount: 1 };
      }
      canvas.requestRenderAll();
      return { ok: true, label: 'Front Minus Back', message: 'Front object completely subtracted', createdCount: 0 };
    }

    // 7. BACK MINUS FRONT (Bottommost back object minus all objects in front; front objects removed)
    if (op === 'back_minus_front') {
      const backEntry = validGeoms[0];
      const frontUnion = unionGeomsTree(validGeoms.slice(1).map((g) => g.geom));
      const diff = removeMicroSliverRings(
        safePcOp('difference', backEntry.geom, [frontUnion]),
        false
      );

      removeOriginalSelectionFromCanvas();
      const resultPath = buildPathFromMultiPolygon(
        diff,
        backEntry.obj,
        'Back Minus Front',
        false,
        !backEntry.hadClosedShape
      );
      if (resultPath) {
        canvas.insertAt(Math.min(minIndex, canvas.getObjects().length), resultPath);
        canvas.setActiveObject(resultPath);
        canvas.requestRenderAll();
        return { ok: true, label: 'Back Minus Front', message: 'Applied Back Minus Front', createdCount: 1 };
      }
      canvas.requestRenderAll();
      return { ok: true, label: 'Back Minus Front', message: 'Back object completely subtracted', createdCount: 0 };
    }

    // 8. CREATE BOUNDARY (Creates outer closed perimeter around selected objects; originals stay intact)
    if (op === 'create_boundary') {
      const merged = removeMicroSliverRings(
        unionGeomsTree(validGeoms.map((g) => g.geom)),
        true
      );
      const outerCandidates = merged
        .filter((poly: Polygon) => poly.length > 0)
        .map((poly: Polygon) => poly[0]);
      // Filter out any island completely enclosed inside another polygon's outer ring
      const outerOnly: MultiPolygon = outerCandidates
        .filter((ring, idx) => {
          const pt = findInteriorPointInRing(ring);
          if (!pt) return true;
          for (let j = 0; j < outerCandidates.length; j++) {
            if (j !== idx && pointInRing(pt, outerCandidates[j])) {
              return false;
            }
          }
          return true;
        })
        .map((ring) => [ring]);

      const boundary = buildPathFromMultiPolygon(
        outerOnly,
        validGeoms[0].obj,
        'Boundary',
        true
      );
      if (!boundary) {
        restoreSelection();
        return { ok: false, message: 'Could not create boundary from selection' };
      }
      canvas.insertAt(Math.min(maxIndex + 1, canvas.getObjects().length), boundary);
      canvas.setActiveObject(boundary);
      canvas.requestRenderAll();
      return { ok: true, label: 'Create Boundary', message: 'Created outer boundary path', createdCount: 1 };
    }

    restoreSelection();
    return { ok: false, message: 'Unsupported shaping operation' };
  } catch (err) {
    restoreSelection();
    return {
      ok: false,
      message: err instanceof Error ? err.message : 'Shaping operation failed',
    };
  }
}
