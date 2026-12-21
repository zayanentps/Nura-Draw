import * as fabric from 'fabric';
import { convertObjectToCurves, normalizePathToCubic } from './curveEngine';
import { disableObjectCaching, ensureObjectId, getObjectLabel } from './canvasHelpers';

export type CornerMode = 'fillet' | 'scallop' | 'chamfer';

export interface CornersConfig {
  mode: CornerMode;
  radiusPx: number;
  chamferAPx: number;
  chamferBPx: number;
  chamferLocked: boolean;
}

export const DEFAULT_CORNERS_CONFIG: CornersConfig = {
  mode: 'fillet',
  // 0.118" at 96 DPI (~3 mm), matching the reference screenshot default
  radiusPx: 0.118 * 96,
  chamferAPx: 0.5 * 96,
  chamferBPx: 0.5 * 96,
  chamferLocked: true,
};

interface Pt {
  x: number;
  y: number;
}

type Seg =
  | { type: 'L'; p0: Pt; p1: Pt }
  | { type: 'C'; p0: Pt; cp1: Pt; cp2: Pt; p1: Pt };

interface Subpath {
  segs: Seg[];
  closed: boolean;
}

interface ArcTable {
  ts: number[];
  ls: number[];
  total: number;
}

const EPS = 1e-6;
const SUBPATH_SAMPLES = 36;
const KAPPA_FACTOR = 4 / 3;

function dist(a: Pt, b: Pt): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function add(a: Pt, b: Pt): Pt {
  return { x: a.x + b.x, y: a.y + b.y };
}

function sub(a: Pt, b: Pt): Pt {
  return { x: a.x - b.x, y: a.y - b.y };
}

function scale(v: Pt, s: number): Pt {
  return { x: v.x * s, y: v.y * s };
}

function dot(a: Pt, b: Pt): number {
  return a.x * b.x + a.y * b.y;
}

function cross(a: Pt, b: Pt): number {
  return a.x * b.y - a.y * b.x;
}

function normalize(v: Pt): Pt {
  const len = Math.hypot(v.x, v.y);
  if (len < EPS) return { x: 0, y: 0 };
  return { x: v.x / len, y: v.y / len };
}

function lerp(a: Pt, b: Pt, t: number): Pt {
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function evalCubic(p0: Pt, cp1: Pt, cp2: Pt, p1: Pt, t: number): Pt {
  const mt = 1 - t;
  const mt2 = mt * mt;
  const t2 = t * t;
  return {
    x: mt2 * mt * p0.x + 3 * mt2 * t * cp1.x + 3 * mt * t2 * cp2.x + t2 * t * p1.x,
    y: mt2 * mt * p0.y + 3 * mt2 * t * cp1.y + 3 * mt * t2 * cp2.y + t2 * t * p1.y,
  };
}

function evalCubicDeriv(p0: Pt, cp1: Pt, cp2: Pt, p1: Pt, t: number): Pt {
  const mt = 1 - t;
  return {
    x:
      3 * mt * mt * (cp1.x - p0.x) +
      6 * mt * t * (cp2.x - cp1.x) +
      3 * t * t * (p1.x - cp2.x),
    y:
      3 * mt * mt * (cp1.y - p0.y) +
      6 * mt * t * (cp2.y - cp1.y) +
      3 * t * t * (p1.y - cp2.y),
  };
}

function splitCubic(
  p0: Pt,
  cp1: Pt,
  cp2: Pt,
  p1: Pt,
  t: number
): [
  { type: 'C'; p0: Pt; cp1: Pt; cp2: Pt; p1: Pt },
  { type: 'C'; p0: Pt; cp1: Pt; cp2: Pt; p1: Pt }
] {
  const p01 = lerp(p0, cp1, t);
  const p12 = lerp(cp1, cp2, t);
  const p23 = lerp(cp2, p1, t);
  const p012 = lerp(p01, p12, t);
  const p123 = lerp(p12, p23, t);
  const mid = lerp(p012, p123, t);
  return [
    { type: 'C', p0, cp1: p01, cp2: p012, p1: mid },
    { type: 'C', p0: mid, cp1: p123, cp2: p23, p1 },
  ];
}

function buildArcTable(seg: Seg): ArcTable {
  if (seg.type === 'L') {
    const total = dist(seg.p0, seg.p1);
    return { ts: [0, 1], ls: [0, total], total };
  }
  const ts: number[] = [0];
  const ls: number[] = [0];
  let prev = seg.p0;
  let total = 0;
  for (let i = 1; i <= SUBPATH_SAMPLES; i++) {
    const t = i / SUBPATH_SAMPLES;
    const pt = evalCubic(seg.p0, seg.cp1, seg.cp2, seg.p1, t);
    total += dist(prev, pt);
    ts.push(t);
    ls.push(total);
    prev = pt;
  }
  return { ts, ls, total };
}

function paramAtArcLength(table: ArcTable, targetLen: number): number {
  if (table.total < EPS) return 0;
  const clamped = clamp(targetLen, 0, table.total);
  if (clamped <= 0) return 0;
  if (clamped >= table.total) return 1;
  let lo = 0;
  let hi = table.ls.length - 1;
  while (lo + 1 < hi) {
    const mid = (lo + hi) >> 1;
    if (table.ls[mid] <= clamped) lo = mid;
    else hi = mid;
  }
  const span = table.ls[hi] - table.ls[lo];
  if (span < EPS) return table.ts[lo];
  const frac = (clamped - table.ls[lo]) / span;
  return table.ts[lo] + (table.ts[hi] - table.ts[lo]) * frac;
}

function evalSegPoint(seg: Seg, t: number): Pt {
  if (seg.type === 'L') return lerp(seg.p0, seg.p1, t);
  return evalCubic(seg.p0, seg.cp1, seg.cp2, seg.p1, t);
}

/**
 * Unit tangent pointing FORWARD along the segment (from p0 toward p1) at parameter t.
 */
function evalSegForwardTangent(seg: Seg, t: number): Pt {
  if (seg.type === 'L') {
    return normalize(sub(seg.p1, seg.p0));
  }
  let d = evalCubicDeriv(seg.p0, seg.cp1, seg.cp2, seg.p1, t);
  if (Math.hypot(d.x, d.y) < EPS) {
    // Handle coincident control points cleanly (degenerate cubic derivative at endpoints)
    if (t <= 0.01) {
      d = sub(seg.cp2, seg.p0);
      if (Math.hypot(d.x, d.y) < EPS) d = sub(seg.p1, seg.p0);
    } else if (t >= 0.99) {
      d = sub(seg.p1, seg.cp1);
      if (Math.hypot(d.x, d.y) < EPS) d = sub(seg.p1, seg.p0);
    } else {
      const a = evalCubic(seg.p0, seg.cp1, seg.cp2, seg.p1, Math.max(0, t - 0.01));
      const b = evalCubic(seg.p0, seg.cp1, seg.cp2, seg.p1, Math.min(1, t + 0.01));
      d = sub(b, a);
    }
  }
  return normalize(d);
}

function trimSegment(seg: Seg, tStart: number, tEnd: number): Seg | null {
  const s = clamp(tStart, 0, 1);
  const e = clamp(tEnd, 0, 1);
  if (e - s < 1e-5) return null;
  if (seg.type === 'L') {
    const p0 = lerp(seg.p0, seg.p1, s);
    const p1 = lerp(seg.p0, seg.p1, e);
    if (dist(p0, p1) < 1e-4) return null;
    return { type: 'L', p0, p1 };
  }
  let cur: { type: 'C'; p0: Pt; cp1: Pt; cp2: Pt; p1: Pt } = seg;
  let endLocal = e;
  if (s > 1e-5) {
    const [, right] = splitCubic(cur.p0, cur.cp1, cur.cp2, cur.p1, s);
    cur = right;
    endLocal = (e - s) / Math.max(EPS, 1 - s);
  }
  if (endLocal < 1 - 1e-5) {
    const [left] = splitCubic(cur.p0, cur.cp1, cur.cp2, cur.p1, clamp(endLocal, 0, 1));
    cur = left;
  }
  if (dist(cur.p0, cur.p1) < 1e-4 && dist(cur.p0, cur.cp1) < 1e-4 && dist(cur.p1, cur.cp2) < 1e-4) {
    return null;
  }
  return cur;
}

function rayIntersection(p1: Pt, d1: Pt, p2: Pt, d2: Pt): Pt | null {
  const denom = cross(d1, d2);
  if (Math.abs(denom) < 1e-5) return null;
  const diff = sub(p2, p1);
  const t = cross(diff, d2) / denom;
  return add(p1, scale(d1, t));
}

function parseCommandsToSubpaths(cmds: any[][]): Subpath[] {
  const subpaths: Subpath[] = [];
  let curSegs: Seg[] = [];
  let cur: Pt = { x: 0, y: 0 };
  let start: Pt = { x: 0, y: 0 };

  const flush = (closed: boolean) => {
    if (curSegs.length === 0) return;
    if (closed) {
      const lastEnd = curSegs[curSegs.length - 1].p1;
      const firstStart = curSegs[0].p0;
      if (dist(lastEnd, firstStart) > 0.05) {
        curSegs.push({ type: 'L', p0: { ...lastEnd }, p1: { ...firstStart } });
      }
    }
    if (curSegs.length > 0) {
      subpaths.push({ segs: curSegs, closed });
    }
    curSegs = [];
  };

  for (const cmd of cmds) {
    if (!Array.isArray(cmd) || cmd.length === 0) continue;
    const op = String(cmd[0]).toUpperCase();
    if (op === 'M') {
      flush(false);
      cur = { x: Number(cmd[1]), y: Number(cmd[2]) };
      start = { ...cur };
    } else if (op === 'L') {
      const next = { x: Number(cmd[1]), y: Number(cmd[2]) };
      if (dist(cur, next) > 1e-4) {
        curSegs.push({ type: 'L', p0: { ...cur }, p1: next });
      }
      cur = next;
    } else if (op === 'H') {
      const next = { x: Number(cmd[1]), y: cur.y };
      if (dist(cur, next) > 1e-4) {
        curSegs.push({ type: 'L', p0: { ...cur }, p1: next });
      }
      cur = next;
    } else if (op === 'V') {
      const next = { x: cur.x, y: Number(cmd[1]) };
      if (dist(cur, next) > 1e-4) {
        curSegs.push({ type: 'L', p0: { ...cur }, p1: next });
      }
      cur = next;
    } else if (op === 'Q') {
      const q = { x: Number(cmd[1]), y: Number(cmd[2]) };
      const next = { x: Number(cmd[3]), y: Number(cmd[4]) };
      const cp1 = add(cur, scale(sub(q, cur), 2 / 3));
      const cp2 = add(next, scale(sub(q, next), 2 / 3));
      curSegs.push({ type: 'C', p0: { ...cur }, cp1, cp2, p1: next });
      cur = next;
    } else if (op === 'C') {
      const cp1 = { x: Number(cmd[1]), y: Number(cmd[2]) };
      const cp2 = { x: Number(cmd[3]), y: Number(cmd[4]) };
      const next = { x: Number(cmd[5]), y: Number(cmd[6]) };
      if (dist(cur, next) > 1e-4 || dist(cur, cp1) > 1e-4 || dist(next, cp2) > 1e-4) {
        curSegs.push({ type: 'C', p0: { ...cur }, cp1, cp2, p1: next });
      }
      cur = next;
    } else if (op === 'Z') {
      flush(true);
      cur = { ...start };
    }
  }
  flush(false);
  return subpaths;
}

function subpathsToCommands(subpaths: Subpath[]): any[][] {
  const out: any[][] = [];
  const r = (v: number) => Math.round(v * 1000) / 1000;
  for (const sp of subpaths) {
    if (sp.segs.length === 0) continue;
    out.push(['M', r(sp.segs[0].p0.x), r(sp.segs[0].p0.y)]);
    for (const seg of sp.segs) {
      if (seg.type === 'L') {
        out.push(['L', r(seg.p1.x), r(seg.p1.y)]);
      } else {
        out.push(['C', r(seg.cp1.x), r(seg.cp1.y), r(seg.cp2.x), r(seg.cp2.y), r(seg.p1.x), r(seg.p1.y)]);
      }
    }
    if (sp.closed) {
      out.push(['Z']);
    }
  }
  return out;
}

function transformPtByMatrix(pt: Pt, m: number[]): Pt {
  return {
    x: m[0] * pt.x + m[2] * pt.y + m[4],
    y: m[1] * pt.x + m[3] * pt.y + m[5],
  };
}

function transformSubpaths(subpaths: Subpath[], m: number[]): Subpath[] {
  return subpaths.map((sp) => ({
    closed: sp.closed,
    segs: sp.segs.map((seg) =>
      seg.type === 'L'
        ? {
            type: 'L',
            p0: transformPtByMatrix(seg.p0, m),
            p1: transformPtByMatrix(seg.p1, m),
          }
        : {
            type: 'C',
            p0: transformPtByMatrix(seg.p0, m),
            cp1: transformPtByMatrix(seg.cp1, m),
            cp2: transformPtByMatrix(seg.cp2, m),
            p1: transformPtByMatrix(seg.p1, m),
          }
    ),
  }));
}

function buildCornerBridge(
  mode: CornerMode,
  vertex: Pt,
  pIn: Pt,
  tIn: Pt,
  pOut: Pt,
  tOut: Pt,
  dIn: number,
  dOut: number,
  theta: number
): Seg {
  if (mode === 'chamfer') {
    return { type: 'L', p0: pIn, p1: pOut };
  }

  if (mode === 'fillet') {
    // Tangent-continuous circular-arc approximation using local curve tangents at pIn and pOut.
    // On straight corners this equals the exact circular Kappa handle length r * (4/3) * tan(alpha / 4).
    const alpha = Math.acos(clamp(dot(tIn, tOut), -1, 1));
    if (alpha < 0.02 || alpha > Math.PI - 0.02) {
      return { type: 'L', p0: pIn, p1: pOut };
    }
    const q = rayIntersection(pIn, tIn, pOut, scale(tOut, -1));
    let legIn = dIn;
    let legOut = dOut;
    if (q) {
      const qdIn = dist(pIn, q);
      const qdOut = dist(pOut, q);
      const maxReasonable = Math.max(dIn, dOut) * 2.5 + 1;
      if (qdIn > EPS && qdIn < maxReasonable && qdOut > EPS && qdOut < maxReasonable) {
        legIn = qdIn;
        legOut = qdOut;
      }
    }
    const ratio = (KAPPA_FACTOR * Math.tan(alpha / 4)) / Math.max(EPS, Math.tan(alpha / 2));
    const cp1 = add(pIn, scale(tIn, legIn * ratio));
    const cp2 = sub(pOut, scale(tOut, legOut * ratio));
    return { type: 'C', p0: pIn, cp1, cp2, p1: pOut };
  }

  // Scallop: inward concave circular arc bowed back from chord pIn->pOut toward shape interior (opposite vertex V)
  const chord = sub(pOut, pIn);
  const chordLen = Math.hypot(chord.x, chord.y);
  if (chordLen < EPS) {
    return { type: 'L', p0: pIn, p1: pOut };
  }

  const uIn = normalize(sub(pIn, vertex));
  const uOut = normalize(sub(pOut, vertex));
  const cornerAngle = clamp(theta, 0.04, Math.PI - 0.04);
  // Exact radius of circle centered at vertex passing through pIn/pOut = average trim distance
  const rScallop = (dist(vertex, pIn) + dist(vertex, pOut)) * 0.5;
  const h = rScallop * KAPPA_FACTOR * Math.tan(cornerAngle / 4);

  // Pick perpendiculars to uIn and uOut that point toward the OTHER trim point (inward concavity)
  const nInA = { x: -uIn.y, y: uIn.x };
  const nInB = { x: uIn.y, y: -uIn.x };
  const dirIn = dot(nInA, sub(pOut, pIn)) >= dot(nInB, sub(pOut, pIn)) ? nInA : nInB;

  const nOutA = { x: -uOut.y, y: uOut.x };
  const nOutB = { x: uOut.y, y: -uOut.x };
  const dirOut = dot(nOutA, sub(pIn, pOut)) >= dot(nOutB, sub(pIn, pOut)) ? nOutA : nOutB;

  const cp1 = add(pIn, scale(dirIn, h));
  const cp2 = add(pOut, scale(dirOut, h));
  return { type: 'C', p0: pIn, cp1, cp2, p1: pOut };
}

/**
 * Applies Fillet, Scallop, or Chamfer to all sharp/angled corners of every subpath.
 * Works identically on straight edges (Rect, Polygon, Star, Polyline) and curved Bézier paths
 * (leaves smooth C1/G1 curves untouched while transforming corners where curves/lines meet at an angle).
 */
export function applyCornersToSubpaths(
  subpaths: Subpath[],
  config: CornersConfig
): { subpaths: Subpath[]; cornersModified: number } {
  const { mode } = config;
  const radius = Math.max(0, config.radiusPx);
  const chamferA = Math.max(0, config.chamferAPx);
  const chamferB = Math.max(0, config.chamferBPx);

  if (mode !== 'chamfer' && radius < 0.05) {
    return { subpaths, cornersModified: 0 };
  }
  if (mode === 'chamfer' && chamferA < 0.05 && chamferB < 0.05) {
    return { subpaths, cornersModified: 0 };
  }

  let cornersModified = 0;
  const result: Subpath[] = [];

  for (const sp of subpaths) {
    const n = sp.segs.length;
    if (n < 2) {
      result.push(sp);
      continue;
    }

    const tables = sp.segs.map((s) => buildArcTable(s));
    // Desired trim distances per corner vertex i (between seg[i-1] and seg[i])
    const desiredIn = new Array<number>(n).fill(0);
    const desiredOut = new Array<number>(n).fill(0);
    const cornerTheta = new Array<number>(n).fill(Math.PI);
    const isActiveCorner = new Array<boolean>(n).fill(false);

    const startIdx = sp.closed ? 0 : 1;
    for (let i = startIdx; i < n; i++) {
      const prevIdx = (i - 1 + n) % n;
      const segIn = sp.segs[prevIdx];
      const segOut = sp.segs[i];

      // Vectors pointing AWAY from corner vertex along each adjacent segment
      const fwdInEnd = evalSegForwardTangent(segIn, 1);
      const uIn = scale(fwdInEnd, -1);
      const uOut = evalSegForwardTangent(segOut, 0);

      const theta = Math.acos(clamp(dot(uIn, uOut), -1, 1));
      // Skip smooth/tangent joints (> 175 deg) and degenerate spikes (< 2 deg)
      if (theta > (175 * Math.PI) / 180 || theta < (2 * Math.PI) / 180) continue;

      let dIn = 0;
      let dOut = 0;
      if (mode === 'fillet') {
        const halfTan = Math.tan(theta / 2);
        if (halfTan < 1e-4) continue;
        const d = radius / halfTan;
        dIn = d;
        dOut = d;
      } else if (mode === 'scallop') {
        dIn = radius;
        dOut = radius;
      } else {
        dIn = chamferA;
        dOut = chamferB;
      }

      if (dIn < 0.05 && dOut < 0.05) continue;
      desiredIn[i] = dIn;
      desiredOut[i] = dOut;
      cornerTheta[i] = theta;
      isActiveCorner[i] = true;
    }

    // Budget trims per segment so adjacent corners on the same segment never overlap
    const effIn = [...desiredIn];
    const effOut = [...desiredOut];
    for (let sIdx = 0; sIdx < n; sIdx++) {
      const totalLen = tables[sIdx].total;
      if (totalLen < EPS) {
        effOut[sIdx] = 0;
        effIn[(sIdx + 1) % n] = 0;
        continue;
      }
      const startCornerIdx = sIdx;
      const endCornerIdx = (sIdx + 1) % n;
      const hasStart = sp.closed || startCornerIdx > 0;
      const hasEnd = sp.closed || endCornerIdx > 0;
      const reqStart = hasStart ? effOut[startCornerIdx] : 0;
      const reqEnd = hasEnd ? effIn[endCornerIdx] : 0;
      const maxUsable = totalLen * 0.96;

      if (reqStart + reqEnd > maxUsable && reqStart + reqEnd > EPS) {
        const k = maxUsable / (reqStart + reqEnd);
        if (hasStart) effOut[startCornerIdx] = reqStart * k;
        if (hasEnd) effIn[endCornerIdx] = reqEnd * k;
      }
    }

    // Keep fillet/scallop trims symmetric at each corner after segment clamping
    if (mode === 'fillet' || mode === 'scallop') {
      for (let i = startIdx; i < n; i++) {
        if (!isActiveCorner[i]) continue;
        const sym = Math.min(effIn[i], effOut[i]);
        effIn[i] = sym;
        effOut[i] = sym;
      }
    }

    // Build output segments: [trimmed seg 0, bridge at corner 1, trimmed seg 1, ...]
    const outSegs: Seg[] = [];
    for (let sIdx = 0; sIdx < n; sIdx++) {
      const seg = sp.segs[sIdx];
      const table = tables[sIdx];
      const startTrimLen = sp.closed || sIdx > 0 ? effOut[sIdx] : 0;
      const endTrimLen = sp.closed || sIdx < n - 1 ? effIn[(sIdx + 1) % n] : 0;

      const tStart = startTrimLen > 0 ? paramAtArcLength(table, startTrimLen) : 0;
      const tEnd = endTrimLen > 0 ? paramAtArcLength(table, table.total - endTrimLen) : 1;

      const trimmed = trimSegment(seg, tStart, tEnd);
      if (trimmed) {
        outSegs.push(trimmed);
      }

      const cornerIdx = (sIdx + 1) % n;
      const emitBridge = (sp.closed || cornerIdx > 0) && isActiveCorner[cornerIdx];
      if (emitBridge && (effIn[cornerIdx] >= 0.05 || effOut[cornerIdx] >= 0.05)) {
        const prevSeg = seg;
        const nextSeg = sp.segs[cornerIdx];
        const prevTable = table;
        const nextTable = tables[cornerIdx];

        const tPrev = paramAtArcLength(prevTable, Math.max(0, prevTable.total - effIn[cornerIdx]));
        const tNext = paramAtArcLength(nextTable, Math.min(nextTable.total, effOut[cornerIdx]));
        const pIn = evalSegPoint(prevSeg, tPrev);
        const pOut = evalSegPoint(nextSeg, tNext);
        const tIn = evalSegForwardTangent(prevSeg, tPrev);
        const tOut = evalSegForwardTangent(nextSeg, tNext);

        const bridge = buildCornerBridge(
          mode,
          nextSeg.p0,
          pIn,
          tIn,
          pOut,
          tOut,
          effIn[cornerIdx],
          effOut[cornerIdx],
          cornerTheta[cornerIdx]
        );
        outSegs.push(bridge);
        cornersModified++;
      }
    }

    if (outSegs.length > 0) {
      result.push({ segs: outSegs, closed: sp.closed });
    }
  }

  return { subpaths: result, cornersModified };
}

const SUPPORTED_VECTOR_TYPES = new Set([
  'path',
  'rect',
  'polygon',
  'polyline',
  'circle',
  'ellipse',
  'line',
]);

export function canApplyCornersToObject(obj: fabric.FabricObject | null | undefined): boolean {
  if (!obj) return false;
  if (obj.type === 'activeselection') {
    return (obj as fabric.ActiveSelection).getObjects().some((o) => canApplyCornersToObject(o));
  }
  if (obj.type === 'group') {
    const anyObj = obj as any;
    if (anyObj.isDimension || anyObj.isPowerClip || anyObj.customType === 'powerclip' || anyObj.customType === 'qrcode') {
      return false;
    }
    return (obj as fabric.Group).getObjects().some((o) => canApplyCornersToObject(o));
  }
  return SUPPORTED_VECTOR_TYPES.has(obj.type || '');
}

export function extractExistingCornersConfig(obj: fabric.FabricObject | null | undefined): CornersConfig | null {
  if (!obj) return null;
  const target =
    obj.type === 'activeselection'
      ? (obj as fabric.ActiveSelection).getObjects().find((o) => (o as any).cornersConfig)
      : obj;
  const cfg = (target as any)?.cornersConfig as CornersConfig | undefined;
  if (cfg && typeof cfg === 'object' && cfg.mode) {
    return {
      mode: cfg.mode,
      radiusPx: Number.isFinite(cfg.radiusPx) ? cfg.radiusPx : DEFAULT_CORNERS_CONFIG.radiusPx,
      chamferAPx: Number.isFinite(cfg.chamferAPx) ? cfg.chamferAPx : DEFAULT_CORNERS_CONFIG.chamferAPx,
      chamferBPx: Number.isFinite(cfg.chamferBPx) ? cfg.chamferBPx : DEFAULT_CORNERS_CONFIG.chamferBPx,
      chamferLocked: cfg.chamferLocked !== false,
    };
  }
  return null;
}

function getSourceSceneSubpaths(obj: fabric.FabricObject): {
  sourcePath: fabric.Path;
  sceneSubpaths: Subpath[];
  originalScenePathCmds: any[][];
} | null {
  const anyObj = obj as any;

  // If we already saved the original unmodified scene path commands on this object, reuse them!
  if (obj.type === 'path' && Array.isArray(anyObj.cornersOriginalPath) && anyObj.cornersOriginalPath.length > 0) {
    const originalCmds = anyObj.cornersOriginalPath as any[][];
    const sceneSubpaths = parseCommandsToSubpaths(originalCmds);
    if (sceneSubpaths.length === 0) return null;
    // Transform original saved path by any delta transform if user moved/rotated/scaled the object since last apply
    const baseMat = Array.isArray(anyObj.cornersBaseMatrix) ? (anyObj.cornersBaseMatrix as number[]) : null;
    if (baseMat && baseMat.length === 6) {
      const curMat = obj.calcTransformMatrix();
      const invBase = fabric.util.invertTransform(baseMat as fabric.TMat2D);
      const delta = fabric.util.multiplyTransformMatrices(curMat, invBase);
      return {
        sourcePath: obj as fabric.Path,
        sceneSubpaths: transformSubpaths(sceneSubpaths, delta),
        originalScenePathCmds: subpathsToCommands(transformSubpaths(sceneSubpaths, delta)),
      };
    }
    return {
      sourcePath: obj as fabric.Path,
      sceneSubpaths,
      originalScenePathCmds: originalCmds,
    };
  }

  const converted = obj.type === 'path' ? (obj as fabric.Path) : convertObjectToCurves(obj);
  if (!converted) return null;
  normalizePathToCubic(converted);

  const cmds = converted.path as any[][];
  if (!Array.isArray(cmds) || cmds.length === 0) return null;
  const localSubpaths = parseCommandsToSubpaths(cmds);
  if (localSubpaths.length === 0) return null;

  // Convert local path commands (centered by pathOffset) into world scene coords
  const mat = obj.calcTransformMatrix();
  const off = converted.pathOffset || { x: 0, y: 0 };
  const shiftedLocal: Subpath[] = localSubpaths.map((sp) => ({
    closed: sp.closed,
    segs: sp.segs.map((seg) =>
      seg.type === 'L'
        ? {
            type: 'L',
            p0: { x: seg.p0.x - off.x, y: seg.p0.y - off.y },
            p1: { x: seg.p1.x - off.x, y: seg.p1.y - off.y },
          }
        : {
            type: 'C',
            p0: { x: seg.p0.x - off.x, y: seg.p0.y - off.y },
            cp1: { x: seg.cp1.x - off.x, y: seg.cp1.y - off.y },
            cp2: { x: seg.cp2.x - off.x, y: seg.cp2.y - off.y },
            p1: { x: seg.p1.x - off.x, y: seg.p1.y - off.y },
          }
    ),
  }));

  const sceneSubpaths = transformSubpaths(shiftedLocal, mat);
  return {
    sourcePath: converted,
    sceneSubpaths,
    originalScenePathCmds: subpathsToCommands(sceneSubpaths),
  };
}

function buildCorneredFabricPath(
  source: fabric.FabricObject,
  sceneSubpaths: Subpath[],
  originalScenePathCmds: any[][],
  config: CornersConfig
): fabric.Path | null {
  const cmds = subpathsToCommands(sceneSubpaths);
  if (cmds.length === 0) return null;

  const newPath = new fabric.Path(cmds as any, {
    fill: source.type === 'line' ? 'transparent' : source.fill,
    fillRule: (source as any).fillRule || 'nonzero',
    stroke: source.stroke,
    strokeWidth: source.strokeWidth,
    strokeDashArray: source.strokeDashArray ? [...source.strokeDashArray] : undefined,
    strokeLineCap: source.strokeLineCap,
    strokeLineJoin: source.strokeLineJoin,
    strokeMiterLimit: source.strokeMiterLimit,
    strokeUniform: true,
    opacity: source.opacity,
    shadow: source.shadow,
    visible: source.visible,
    originX: 'left',
    originY: 'top',
    angle: 0,
    scaleX: 1,
    scaleY: 1,
    skewX: 0,
    skewY: 0,
    flipX: false,
    flipY: false,
  });

  // Align the new path precisely to its computed scene bounding box via pathOffset
  const off = newPath.pathOffset || { x: 0, y: 0 };
  const w = newPath.width || 0;
  const h = newPath.height || 0;
  newPath.set({
    left: off.x - w / 2,
    top: off.y - h / 2,
  });
  newPath.setCoords();

  const anyNew = newPath as any;
  anyNew.id = (source as any).id;
  anyNew.name = (source as any).name || `${getObjectLabel(source)} (Corners)`;
  anyNew.isCurve = true;
  anyNew.cornersOriginalPath = originalScenePathCmds;
  anyNew.cornersBaseMatrix = [...newPath.calcTransformMatrix()];
  anyNew.cornersConfig = { ...config };
  ensureObjectId(newPath, anyNew.name);
  disableObjectCaching(newPath);
  return newPath;
}

export function applyCornersToSingleObject(
  obj: fabric.FabricObject,
  config: CornersConfig
): { replacement: fabric.Path | null; cornersModified: number } {
  const srcInfo = getSourceSceneSubpaths(obj);
  if (!srcInfo) return { replacement: null, cornersModified: 0 };

  const { subpaths: corneredSubpaths, cornersModified } = applyCornersToSubpaths(
    srcInfo.sceneSubpaths,
    config
  );
  if (cornersModified === 0) {
    return { replacement: null, cornersModified: 0 };
  }

  const replacement = buildCorneredFabricPath(
    obj,
    corneredSubpaths,
    srcInfo.originalScenePathCmds,
    config
  );
  return { replacement, cornersModified };
}

export interface ApplyCornersResult {
  ok: boolean;
  message: string;
  cornersModified: number;
  replacement: fabric.FabricObject | null;
}

export function applyCornersToCanvasSelection(
  canvas: fabric.Canvas,
  target: fabric.FabricObject,
  config: CornersConfig
): ApplyCornersResult {
  const modeLabel =
    config.mode === 'fillet' ? 'Fillet' : config.mode === 'scallop' ? 'Scallop' : 'Chamfer';

  if (target.type === 'activeselection') {
    const items = [...(target as fabric.ActiveSelection).getObjects()];
    canvas.discardActiveObject();
    let totalModified = 0;
    const nextSelection: fabric.FabricObject[] = [];

    for (const item of items) {
      if (!canApplyCornersToObject(item)) {
        nextSelection.push(item);
        continue;
      }
      const idx = canvas.getObjects().indexOf(item);
      const { replacement, cornersModified } = applyCornersToSingleObject(item, config);
      if (replacement && cornersModified > 0) {
        totalModified += cornersModified;
        canvas.remove(item);
        canvas.add(replacement);
        if (idx >= 0 && typeof canvas.moveObjectTo === 'function') {
          canvas.moveObjectTo(replacement, idx);
        }
        nextSelection.push(replacement);
      } else {
        nextSelection.push(item);
      }
    }

    if (nextSelection.length === 1) {
      canvas.setActiveObject(nextSelection[0]);
      canvas.requestRenderAll();
      return {
        ok: totalModified > 0,
        message:
          totalModified > 0
            ? `Applied ${modeLabel} to ${totalModified} corner${totalModified === 1 ? '' : 's'}`
            : 'No sharp corners found to modify',
        cornersModified: totalModified,
        replacement: nextSelection[0],
      };
    }

    if (nextSelection.length > 1) {
      const sel = new fabric.ActiveSelection(nextSelection, { canvas });
      canvas.setActiveObject(sel);
      canvas.requestRenderAll();
      return {
        ok: totalModified > 0,
        message:
          totalModified > 0
            ? `Applied ${modeLabel} to ${totalModified} corner${totalModified === 1 ? '' : 's'}`
            : 'No sharp corners found to modify',
        cornersModified: totalModified,
        replacement: sel,
      };
    }

    return { ok: false, message: 'No sharp corners found to modify', cornersModified: 0, replacement: null };
  }

  if (target.type === 'group') {
    const group = target as fabric.Group;
    const groupObjs = [...group.getObjects()];
    const groupIdx = canvas.getObjects().indexOf(group);
    let totalModified = 0;

    // Ungroup into scene objects temporarily to transform children cleanly
    const parentMat = group.calcTransformMatrix();
    const updatedChildren: fabric.FabricObject[] = [];
    for (const child of groupObjs) {
      if (!canApplyCornersToObject(child)) {
        updatedChildren.push(child);
        continue;
      }
      // Bake group transform temporarily on clone
      const cloneMat = fabric.util.multiplyTransformMatrices(parentMat, child.calcTransformMatrix());
      const srcInfo = getSourceSceneSubpaths(child);
      if (!srcInfo) {
        updatedChildren.push(child);
        continue;
      }
      const childOwnInv = fabric.util.invertTransform(child.calcTransformMatrix());
      const relSubpaths = transformSubpaths(srcInfo.sceneSubpaths, childOwnInv);
      const sceneChildSubpaths = transformSubpaths(relSubpaths, cloneMat);
      const { subpaths: cornered, cornersModified } = applyCornersToSubpaths(sceneChildSubpaths, config);
      if (cornersModified > 0) {
        totalModified += cornersModified;
        const rep = buildCorneredFabricPath(
          child,
          cornered,
          subpathsToCommands(sceneChildSubpaths),
          config
        );
        updatedChildren.push(rep || child);
      } else {
        updatedChildren.push(child);
      }
    }

    if (totalModified === 0) {
      return { ok: false, message: 'No sharp corners found to modify', cornersModified: 0, replacement: null };
    }

    const nextGroup = new fabric.Group(updatedChildren, {
      objectCaching: false,
    });
    (nextGroup as any).id = (group as any).id;
    (nextGroup as any).name = (group as any).name;
    ensureObjectId(nextGroup);
    canvas.discardActiveObject();
    canvas.remove(group);
    canvas.add(nextGroup);
    if (groupIdx >= 0 && typeof canvas.moveObjectTo === 'function') {
      canvas.moveObjectTo(nextGroup, groupIdx);
    }
    canvas.setActiveObject(nextGroup);
    canvas.requestRenderAll();
    return {
      ok: true,
      message: `Applied ${modeLabel} to ${totalModified} corner${totalModified === 1 ? '' : 's'}`,
      cornersModified: totalModified,
      replacement: nextGroup,
    };
  }

  if (!canApplyCornersToObject(target)) {
    return {
      ok: false,
      message: 'Select a vector shape, rectangle, polygon, line, or curved path',
      cornersModified: 0,
      replacement: null,
    };
  }

  const stackIdx = canvas.getObjects().indexOf(target);
  const { replacement, cornersModified } = applyCornersToSingleObject(target, config);
  if (!replacement || cornersModified === 0) {
    return {
      ok: false,
      message: 'No sharp corners found to modify (try a shape or curved path with corner vertices)',
      cornersModified: 0,
      replacement: null,
    };
  }

  canvas.discardActiveObject();
  canvas.remove(target);
  canvas.add(replacement);
  if (stackIdx >= 0 && typeof canvas.moveObjectTo === 'function') {
    canvas.moveObjectTo(replacement, stackIdx);
  }
  canvas.setActiveObject(replacement);
  canvas.requestRenderAll();
  return {
    ok: true,
    message: `Applied ${modeLabel} to ${cornersModified} corner${cornersModified === 1 ? '' : 's'}`,
    cornersModified,
    replacement,
  };
}
