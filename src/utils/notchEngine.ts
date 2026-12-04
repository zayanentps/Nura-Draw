import * as fabric from 'fabric';
import { convertObjectToCurves, normalizePathToCubic } from './curveEngine';
import { ensureObjectId } from './canvasHelpers';

export type NotchTargetScope = 'per_edge' | 'whole_path';
export type NotchEdgeFilter =
  | 'all'
  | 'horizontal'
  | 'vertical'
  | 'top_edge'
  | 'bottom_edge'
  | 'left_edge'
  | 'right_edge'
  | 'longest_edge';
export type NotchPlacementMode = 'center_even' | 'balanced' | 'fixed_interval';
export type NotchCapStyle = 'butt' | 'round';

export interface NotchConfig {
  gapWidthPx: number;
  count: number;
  targetScope: NotchTargetScope;
  edgeFilter: NotchEdgeFilter;
  placementMode: NotchPlacementMode;
  intervalSpacingPx: number;
  offsetPct: number;
  cornerMarginPx: number;
  doubleNick: boolean;
  capStyle: NotchCapStyle;
  preserveFill: boolean;
}

export const DEFAULT_NOTCH_CONFIG: NotchConfig = {
  gapWidthPx: 11.34, // ~3 mm at 96 DPI
  count: 1,
  targetScope: 'per_edge',
  edgeFilter: 'all',
  placementMode: 'center_even',
  intervalSpacingPx: 75.59, // ~20 mm
  offsetPct: 0,
  cornerMarginPx: 6,
  doubleNick: false,
  capStyle: 'butt',
  preserveFill: true,
};

export interface NotchSourceData {
  /** Base un-notched path centered around (0,0) in object's unrotated scaled coordinate space */
  centeredPath: string;
  /** Frame offset (pathOffset of notched path or group center offset) at creation */
  frameOffsetX: number;
  frameOffsetY: number;
  /** Original visual attributes for clean restore */
  originalFill: any;
  originalStroke: any;
  originalStrokeWidth: number;
  originalStrokeLineCap: string;
  originalStrokeDashArray: number[] | null;
  originalName: string;
  originalNodeTypes?: Record<number, string>;
}

const NOTCH_CUSTOM_PROPS = [
  'isNotchedObject',
  'isNotchedGroup',
  'notchConfig',
  'notchSource',
];

// Ensure Fabric clone() / toObject() automatically retains notch metadata
if (typeof (fabric.FabricObject as any).customProperties !== 'undefined') {
  const existing = (fabric.FabricObject as any).customProperties;
  if (Array.isArray(existing)) {
    for (const k of NOTCH_CUSTOM_PROPS) {
      if (!existing.includes(k)) existing.push(k);
    }
  }
} else {
  (fabric.FabricObject as any).customProperties = [...NOTCH_CUSTOM_PROPS];
}

interface Pt {
  x: number;
  y: number;
}

interface LineSeg {
  kind: 'L';
  p0: Pt;
  p1: Pt;
  len: number;
}

interface CubicSeg {
  kind: 'C';
  p0: Pt;
  cp1: Pt;
  cp2: Pt;
  p1: Pt;
  len: number;
  lut: { t: number; s: number }[];
}

type Seg = LineSeg | CubicSeg;

interface SubpathSpans {
  spans: Seg[][];
  isClosed: boolean;
}

const fmt = (n: number): string => {
  const v = Math.abs(n) < 1e-4 ? 0 : n;
  return Number(v.toFixed(3)).toString();
};

function distPt(a: Pt, b: Pt): number {
  return Math.hypot(b.x - a.x, b.y - a.y);
}

function lerpPt(a: Pt, b: Pt, t: number): Pt {
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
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

function splitCubicAt(
  p0: Pt,
  cp1: Pt,
  cp2: Pt,
  p1: Pt,
  t: number
): [
  { p0: Pt; cp1: Pt; cp2: Pt; p1: Pt },
  { p0: Pt; cp1: Pt; cp2: Pt; p1: Pt }
] {
  const q0 = lerpPt(p0, cp1, t);
  const q1 = lerpPt(cp1, cp2, t);
  const q2 = lerpPt(cp2, p1, t);
  const r0 = lerpPt(q0, q1, t);
  const r1 = lerpPt(q1, q2, t);
  const s = lerpPt(r0, r1, t);
  return [
    { p0, cp1: q0, cp2: r0, p1: s },
    { p0: s, cp1: r1, cp2: q2, p1 },
  ];
}

function makeLineSeg(p0: Pt, p1: Pt): LineSeg {
  return { kind: 'L', p0, p1, len: distPt(p0, p1) };
}

function makeCubicSeg(p0: Pt, cp1: Pt, cp2: Pt, p1: Pt): CubicSeg {
  const steps = 16;
  const lut: { t: number; s: number }[] = [{ t: 0, s: 0 }];
  let prev = p0;
  let total = 0;
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const pt = evalCubic(p0, cp1, cp2, p1, t);
    total += distPt(prev, pt);
    lut.push({ t, s: total });
    prev = pt;
  }
  return { kind: 'C', p0, cp1, cp2, p1, len: total, lut };
}

function cubicArcLengthToT(seg: CubicSeg, sTarget: number): number {
  if (sTarget <= 0 || seg.len <= 1e-6) return 0;
  if (sTarget >= seg.len) return 1;
  const lut = seg.lut;
  for (let i = 1; i < lut.length; i++) {
    if (lut[i].s >= sTarget) {
      const s0 = lut[i - 1].s;
      const s1 = lut[i].s;
      const t0 = lut[i - 1].t;
      const t1 = lut[i].t;
      const frac = s1 - s0 > 1e-6 ? (sTarget - s0) / (s1 - s0) : 0;
      return t0 + (t1 - t0) * frac;
    }
  }
  return 1;
}

function sliceSegmentByDistances(seg: Seg, sStart: number, sEnd: number): Seg | null {
  const a = Math.max(0, Math.min(seg.len, sStart));
  const b = Math.max(0, Math.min(seg.len, sEnd));
  if (b - a <= 0.05) return null;

  if (seg.kind === 'L') {
    const t0 = a / seg.len;
    const t1 = b / seg.len;
    return makeLineSeg(lerpPt(seg.p0, seg.p1, t0), lerpPt(seg.p0, seg.p1, t1));
  }

  const t0 = cubicArcLengthToT(seg, a);
  const t1 = cubicArcLengthToT(seg, b);
  if (t1 - t0 <= 1e-5) return null;

  if (t0 <= 1e-5 && t1 >= 1 - 1e-5) {
    return seg;
  }

  const [leftHalf] = splitCubicAt(seg.p0, seg.cp1, seg.cp2, seg.p1, t1);
  if (t0 <= 1e-5) {
    return makeCubicSeg(leftHalf.p0, leftHalf.cp1, leftHalf.cp2, leftHalf.p1);
  }
  const relT0 = Math.max(0, Math.min(1, t0 / t1));
  const [, sub] = splitCubicAt(leftHalf.p0, leftHalf.cp1, leftHalf.cp2, leftHalf.p1, relT0);
  return makeCubicSeg(sub.p0, sub.cp1, sub.cp2, sub.p1);
}

function segStartTangent(seg: Seg): Pt {
  if (seg.kind === 'L') {
    const dx = seg.p1.x - seg.p0.x;
    const dy = seg.p1.y - seg.p0.y;
    const l = Math.hypot(dx, dy) || 1;
    return { x: dx / l, y: dy / l };
  }
  const v = distPt(seg.p0, seg.cp1) > 0.2
    ? { x: seg.cp1.x - seg.p0.x, y: seg.cp1.y - seg.p0.y }
    : distPt(seg.p0, seg.cp2) > 0.2
    ? { x: seg.cp2.x - seg.p0.x, y: seg.cp2.y - seg.p0.y }
    : { x: seg.p1.x - seg.p0.x, y: seg.p1.y - seg.p0.y };
  const l = Math.hypot(v.x, v.y) || 1;
  return { x: v.x / l, y: v.y / l };
}

function segEndTangent(seg: Seg): Pt {
  if (seg.kind === 'L') {
    const dx = seg.p1.x - seg.p0.x;
    const dy = seg.p1.y - seg.p0.y;
    const l = Math.hypot(dx, dy) || 1;
    return { x: dx / l, y: dy / l };
  }
  const v = distPt(seg.cp2, seg.p1) > 0.2
    ? { x: seg.p1.x - seg.cp2.x, y: seg.p1.y - seg.cp2.y }
    : distPt(seg.cp1, seg.p1) > 0.2
    ? { x: seg.p1.x - seg.cp1.x, y: seg.p1.y - seg.cp1.y }
    : { x: seg.p1.x - seg.p0.x, y: seg.p1.y - seg.p0.y };
  const l = Math.hypot(v.x, v.y) || 1;
  return { x: v.x / l, y: v.y / l };
}

function pathCommandsToSubpaths(cmds: any[][]): { segs: Seg[]; isClosed: boolean }[] {
  const out: { segs: Seg[]; isClosed: boolean }[] = [];
  let curSegs: Seg[] = [];
  let curPt: Pt = { x: 0, y: 0 };
  let startPt: Pt = { x: 0, y: 0 };

  const flush = (isClosed: boolean) => {
    if (curSegs.length > 0) {
      out.push({ segs: curSegs, isClosed });
    }
    curSegs = [];
  };

  for (let i = 0; i < cmds.length; i++) {
    const c = cmds[i];
    const op = String(c[0]).toUpperCase();
    if (op === 'M') {
      flush(false);
      curPt = { x: Number(c[1]), y: Number(c[2]) };
      startPt = { ...curPt };
    } else if (op === 'L') {
      const next: Pt = { x: Number(c[1]), y: Number(c[2]) };
      if (distPt(curPt, next) > 0.05) {
        curSegs.push(makeLineSeg(curPt, next));
      }
      curPt = next;
    } else if (op === 'H') {
      const next: Pt = { x: Number(c[1]), y: curPt.y };
      if (distPt(curPt, next) > 0.05) {
        curSegs.push(makeLineSeg(curPt, next));
      }
      curPt = next;
    } else if (op === 'V') {
      const next: Pt = { x: curPt.x, y: Number(c[1]) };
      if (distPt(curPt, next) > 0.05) {
        curSegs.push(makeLineSeg(curPt, next));
      }
      curPt = next;
    } else if (op === 'Q') {
      const q: Pt = { x: Number(c[1]), y: Number(c[2]) };
      const next: Pt = { x: Number(c[3]), y: Number(c[4]) };
      const cp1 = { x: curPt.x + (2 / 3) * (q.x - curPt.x), y: curPt.y + (2 / 3) * (q.y - curPt.y) };
      const cp2 = { x: next.x + (2 / 3) * (q.x - next.x), y: next.y + (2 / 3) * (q.y - next.y) };
      const seg = makeCubicSeg(curPt, cp1, cp2, next);
      if (seg.len > 0.05) curSegs.push(seg);
      curPt = next;
    } else if (op === 'C') {
      const cp1: Pt = { x: Number(c[1]), y: Number(c[2]) };
      const cp2: Pt = { x: Number(c[3]), y: Number(c[4]) };
      const next: Pt = { x: Number(c[5]), y: Number(c[6]) };
      const seg = makeCubicSeg(curPt, cp1, cp2, next);
      if (seg.len > 0.05) curSegs.push(seg);
      curPt = next;
    } else if (op === 'Z') {
      if (distPt(curPt, startPt) > 0.1) {
        curSegs.push(makeLineSeg(curPt, startPt));
      }
      curPt = { ...startPt };
      flush(true);
    }
  }
  flush(false);
  return out;
}

function splitSubpathIntoSpans(segs: Seg[], isClosed: boolean, targetScope: NotchTargetScope): SubpathSpans {
  if (segs.length === 0) return { spans: [], isClosed };
  if (targetScope === 'whole_path' || segs.length === 1) {
    return { spans: [segs], isClosed };
  }

  // Per-edge / segment grouping: split at sharp corners (> 24 deg), or straight-to-curve transitions,
  // while keeping smooth circle/ellipse quadrants (<= 4 cubics) distinct so circles get 4 balanced edges
  const allCubics = segs.every((s) => s.kind === 'C');
  if (allCubics && segs.length <= 6) {
    return { spans: segs.map((s) => [s]), isClosed };
  }

  const spans: Seg[][] = [];
  let current: Seg[] = [segs[0]];

  for (let i = 1; i < segs.length; i++) {
    const prev = segs[i - 1];
    const curr = segs[i];
    const tPrev = segEndTangent(prev);
    const tCurr = segStartTangent(curr);
    const dot = Math.max(-1, Math.min(1, tPrev.x * tCurr.x + tPrev.y * tCurr.y));
    const angleDeg = (Math.acos(dot) * 180) / Math.PI;
    const isLineCorner = prev.kind === 'L' && curr.kind === 'L' && angleDeg > 12;
    const isSharpCorner = angleDeg > 24;
    const isLineCurveBoundary = prev.kind !== curr.kind && (prev.kind === 'L' ? prev.len > 14 : curr.len > 14);

    if (isLineCorner || isSharpCorner || isLineCurveBoundary) {
      spans.push(current);
      current = [curr];
    } else {
      current.push(curr);
    }
  }
  if (current.length > 0) spans.push(current);

  return { spans, isClosed };
}

function computePathBBox(subpaths: { segs: Seg[] }[]): { minX: number; minY: number; maxX: number; maxY: number } {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  const expand = (pt: Pt) => {
    if (pt.x < minX) minX = pt.x;
    if (pt.y < minY) minY = pt.y;
    if (pt.x > maxX) maxX = pt.x;
    if (pt.y > maxY) maxY = pt.y;
  };

  for (const sp of subpaths) {
    for (const seg of sp.segs) {
      expand(seg.p0);
      expand(seg.p1);
      if (seg.kind === 'C') {
        for (let k = 1; k < 4; k++) {
          expand(evalCubic(seg.p0, seg.cp1, seg.cp2, seg.p1, k / 4));
        }
      }
    }
  }

  if (!Number.isFinite(minX)) {
    return { minX: 0, minY: 0, maxX: 0, maxY: 0 };
  }
  return { minX, minY, maxX, maxY };
}

function spanPointAtFraction(segs: Seg[], frac: number): Pt {
  const total = segs.reduce((acc, s) => acc + s.len, 0);
  const target = Math.max(0, Math.min(total, total * frac));
  let acc = 0;
  for (const s of segs) {
    if (acc + s.len >= target || s === segs[segs.length - 1]) {
      const localS = Math.max(0, Math.min(s.len, target - acc));
      if (s.kind === 'L') {
        return lerpPt(s.p0, s.p1, s.len > 1e-6 ? localS / s.len : 0);
      }
      return evalCubic(s.p0, s.cp1, s.cp2, s.p1, cubicArcLengthToT(s, localS));
    }
    acc += s.len;
  }
  return segs[0].p0;
}

function matchesEdgeFilter(
  segs: Seg[],
  bbox: { minX: number; minY: number; maxX: number; maxY: number },
  filter: NotchEdgeFilter,
  longestSpanLen: number
): boolean {
  if (filter === 'all') return true;
  const spanLen = segs.reduce((acc, s) => acc + s.len, 0);
  if (filter === 'longest_edge') {
    return spanLen >= longestSpanLen - 0.5;
  }

  const start = segs[0].p0;
  const end = segs[segs.length - 1].p1;
  const mid = spanPointAtFraction(segs, 0.5);
  const dx = Math.abs(end.x - start.x);
  const dy = Math.abs(end.y - start.y);
  const isHoriz = dx >= dy * 2.1 && dx > 1;
  const isVert = dy >= dx * 2.1 && dy > 1;
  const centerX = (bbox.minX + bbox.maxX) * 0.5;
  const centerY = (bbox.minY + bbox.maxY) * 0.5;

  if (filter === 'horizontal') return isHoriz;
  if (filter === 'vertical') return isVert;
  if (filter === 'top_edge') return isHoriz && mid.y <= centerY + 0.5;
  if (filter === 'bottom_edge') return isHoriz && mid.y > centerY + 0.5;
  if (filter === 'left_edge') return isVert && mid.x <= centerX + 0.5;
  if (filter === 'right_edge') return isVert && mid.x > centerX + 0.5;
  return true;
}

function computeGapIntervalsForSpan(spanLen: number, config: NotchConfig): { intervals: Array<[number, number]>; count: number } {
  const gapW = Math.max(1, config.gapWidthPx);
  const margin = Math.max(0, Math.min(spanLen * 0.12, config.cornerMarginPx));
  const usable = spanLen - margin * 2;
  if (usable <= gapW + 0.5) {
    return { intervals: [], count: 0 };
  }

  const halfG = gapW * 0.5;
  const shiftPx = (Math.max(-48, Math.min(48, config.offsetPct)) / 100) * spanLen;
  const centers: number[] = [];

  if (config.placementMode === 'fixed_interval') {
    const step = Math.max(gapW + 4, config.intervalSpacingPx);
    const maxK = Math.min(40, Math.floor((usable - gapW) / step));
    const halfSpanCount = Math.floor(maxK / 2);
    const baseCenter = spanLen * 0.5 + shiftPx;
    for (let k = -halfSpanCount; k <= halfSpanCount; k++) {
      const c = baseCenter + k * step;
      if (c - halfG >= margin && c + halfG <= spanLen - margin) {
        centers.push(c);
      }
    }
    if (centers.length === 0 && baseCenter - halfG >= margin && baseCenter + halfG <= spanLen - margin) {
      centers.push(baseCenter);
    }
  } else {
    const count = Math.max(1, Math.min(24, Math.round(config.count)));
    for (let i = 0; i < count; i++) {
      const frac =
        config.placementMode === 'balanced'
          ? (i + 0.5) / count
          : (i + 1) / (count + 1);
      const rawC = frac * spanLen + shiftPx;
      const clampedC = Math.max(margin + halfG, Math.min(spanLen - margin - halfG, rawC));
      centers.push(clampedC);
    }
  }

  const rawIntervals: Array<[number, number]> = [];
  for (const c of centers) {
    if (config.doubleNick) {
      const bridge = Math.max(2, Math.min(gapW * 0.9, 6));
      const a1 = c - bridge * 0.5 - gapW;
      const b1 = c - bridge * 0.5;
      const a2 = c + bridge * 0.5;
      const b2 = c + bridge * 0.5 + gapW;
      if (a1 >= margin && b2 <= spanLen - margin) {
        rawIntervals.push([a1, b1], [a2, b2]);
      } else {
        rawIntervals.push([Math.max(margin, c - halfG), Math.min(spanLen - margin, c + halfG)]);
      }
    } else {
      rawIntervals.push([Math.max(margin, c - halfG), Math.min(spanLen - margin, c + halfG)]);
    }
  }

  if (rawIntervals.length === 0) return { intervals: [], count: 0 };

  rawIntervals.sort((a, b) => a[0] - b[0]);
  const merged: Array<[number, number]> = [rawIntervals[0]];
  for (let i = 1; i < rawIntervals.length; i++) {
    const prev = merged[merged.length - 1];
    const cur = rawIntervals[i];
    if (cur[0] <= prev[1] + 0.35) {
      prev[1] = Math.max(prev[1], cur[1]);
    } else {
      merged.push(cur);
    }
  }

  return { intervals: merged, count: merged.length };
}

function sliceSpanSegsByKeptIntervals(
  segs: Seg[],
  keptIntervals: Array<[number, number]>
): Seg[][] {
  const pieces: Seg[][] = [];
  for (const [kStart, kEnd] of keptIntervals) {
    if (kEnd - kStart <= 0.1) continue;
    const pieceSegs: Seg[] = [];
    let acc = 0;
    for (const seg of segs) {
      const segEnd = acc + seg.len;
      const overlapA = Math.max(acc, kStart);
      const overlapB = Math.min(segEnd, kEnd);
      if (overlapB - overlapA > 0.08) {
        const sliced = sliceSegmentByDistances(seg, overlapA - acc, overlapB - acc);
        if (sliced) pieceSegs.push(sliced);
      }
      acc = segEnd;
    }
    if (pieceSegs.length > 0) pieces.push(pieceSegs);
  }
  return pieces;
}

function segChainsToSvgPath(chains: Seg[][], closeContinuousClosedLoop: boolean): string {
  const parts: string[] = [];
  for (let ci = 0; ci < chains.length; ci++) {
    const chain = chains[ci];
    if (chain.length === 0) continue;
    parts.push(`M ${fmt(chain[0].p0.x)} ${fmt(chain[0].p0.y)}`);
    for (const seg of chain) {
      if (seg.kind === 'L') {
        parts.push(`L ${fmt(seg.p1.x)} ${fmt(seg.p1.y)}`);
      } else {
        parts.push(
          `C ${fmt(seg.cp1.x)} ${fmt(seg.cp1.y)} ${fmt(seg.cp2.x)} ${fmt(seg.cp2.y)} ${fmt(seg.p1.x)} ${fmt(seg.p1.y)}`
        );
      }
    }
    if (closeContinuousClosedLoop && distPt(chain[0].p0, chain[chain.length - 1].p1) < 0.25) {
      parts.push('Z');
    }
  }
  return parts.join(' ');
}

export function applyNotchesToCenteredSvgPath(
  centeredSvgPath: string,
  config: NotchConfig
): { d: string; notchesCreated: number; matchedSpans: number } {
  const temp = new fabric.Path(centeredSvgPath);
  normalizePathToCubic(temp);
  const subpaths = pathCommandsToSubpaths((temp.path || []) as any[][]);
  if (subpaths.length === 0) {
    return { d: centeredSvgPath, notchesCreated: 0, matchedSpans: 0 };
  }

  const bbox = computePathBBox(subpaths);
  const splitSubpaths = subpaths.map((sp) => splitSubpathIntoSpans(sp.segs, sp.isClosed, config.targetScope));

  let longestSpanLen = 0;
  for (const sp of splitSubpaths) {
    for (const span of sp.spans) {
      const l = span.reduce((acc, s) => acc + s.len, 0);
      if (l > longestSpanLen) longestSpanLen = l;
    }
  }

  let notchesCreated = 0;
  let matchedSpans = 0;
  const outputDParts: string[] = [];

  for (const sp of splitSubpaths) {
    const chainsInSubpath: Seg[][] = [];
    let currentChain: Seg[] = [];

    const flushChain = () => {
      if (currentChain.length > 0) {
        chainsInSubpath.push(currentChain);
        currentChain = [];
      }
    };

    for (const span of sp.spans) {
      const spanLen = span.reduce((acc, s) => acc + s.len, 0);
      const shouldNotch = matchesEdgeFilter(span, bbox, config.edgeFilter, longestSpanLen);
      let gapResult: { intervals: Array<[number, number]>; count: number } = { intervals: [], count: 0 };
      if (shouldNotch) {
        matchedSpans++;
        gapResult = computeGapIntervalsForSpan(spanLen, config);
      }

      if (gapResult.intervals.length === 0) {
        currentChain.push(...span);
      } else {
        notchesCreated += gapResult.count;
        const kept: Array<[number, number]> = [];
        let cursor = 0;
        for (const [ga, gb] of gapResult.intervals) {
          if (ga > cursor + 0.08) kept.push([cursor, ga]);
          cursor = gb;
        }
        if (cursor < spanLen - 0.08) kept.push([cursor, spanLen]);

        const pieces = sliceSpanSegsByKeptIntervals(span, kept);
        for (let pi = 0; pi < pieces.length; pi++) {
          const piece = pieces[pi];
          const startsAtBeginning = kept[pi][0] <= 0.08;
          const endsAtEnd = kept[pi][1] >= spanLen - 0.08;
          if (pi === 0 && startsAtBeginning) {
            currentChain.push(...piece);
          } else {
            flushChain();
            currentChain.push(...piece);
          }
          if (!endsAtEnd && pi === pieces.length - 1) {
            flushChain();
          }
        }
        if (pieces.length === 0) {
          flushChain();
        }
      }
    }
    flushChain();

    // If a closed shape broke cleanly across its seam (no gap at 0 / end), stitch end chain onto start chain
    // so it doesn't show a corner cap artifact where M started!
    if (sp.isClosed && chainsInSubpath.length > 1) {
      const first = chainsInSubpath[0];
      const last = chainsInSubpath[chainsInSubpath.length - 1];
      if (distPt(last[last.length - 1].p1, first[0].p0) < 0.25) {
        const merged = [...last, ...first];
        chainsInSubpath[0] = merged;
        chainsInSubpath.pop();
      }
    }

    const dSub = segChainsToSvgPath(chainsInSubpath, sp.isClosed && notchesCreated === 0);
    if (dSub) outputDParts.push(dSub);
  }

  return {
    d: outputDParts.join(' ') || centeredSvgPath,
    notchesCreated,
    matchedSpans,
  };
}

function commandsToSvgString(cmds: any[][], offsetX = 0, offsetY = 0): string {
  const parts: string[] = [];
  for (const c of cmds) {
    const op = String(c[0]).toUpperCase();
    if (op === 'M' || op === 'L') {
      parts.push(`${op} ${fmt(Number(c[1]) + offsetX)} ${fmt(Number(c[2]) + offsetY)}`);
    } else if (op === 'Q') {
      parts.push(
        `Q ${fmt(Number(c[1]) + offsetX)} ${fmt(Number(c[2]) + offsetY)} ${fmt(Number(c[3]) + offsetX)} ${fmt(Number(c[4]) + offsetY)}`
      );
    } else if (op === 'C') {
      parts.push(
        `C ${fmt(Number(c[1]) + offsetX)} ${fmt(Number(c[2]) + offsetY)} ${fmt(Number(c[3]) + offsetX)} ${fmt(Number(c[4]) + offsetY)} ${fmt(Number(c[5]) + offsetX)} ${fmt(Number(c[6]) + offsetY)}`
      );
    } else if (op === 'Z') {
      parts.push('Z');
    }
  }
  return parts.join(' ');
}

function transformSvgPathCommands(
  cmds: any[][],
  txFn: (x: number, y: number) => Pt
): string {
  const parts: string[] = [];
  for (const c of cmds) {
    const op = String(c[0]).toUpperCase();
    if (op === 'M' || op === 'L') {
      const p = txFn(Number(c[1]), Number(c[2]));
      parts.push(`${op} ${fmt(p.x)} ${fmt(p.y)}`);
    } else if (op === 'Q') {
      const q = txFn(Number(c[1]), Number(c[2]));
      const p = txFn(Number(c[3]), Number(c[4]));
      parts.push(`Q ${fmt(q.x)} ${fmt(q.y)} ${fmt(p.x)} ${fmt(p.y)}`);
    } else if (op === 'C') {
      const cp1 = txFn(Number(c[1]), Number(c[2]));
      const cp2 = txFn(Number(c[3]), Number(c[4]));
      const p = txFn(Number(c[5]), Number(c[6]));
      parts.push(`C ${fmt(cp1.x)} ${fmt(cp1.y)} ${fmt(cp2.x)} ${fmt(cp2.y)} ${fmt(p.x)} ${fmt(p.y)}`);
    } else if (op === 'Z') {
      parts.push('Z');
    }
  }
  return parts.join(' ');
}

function rotateVector(x: number, y: number, deg: number): Pt {
  const rad = (deg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  return { x: x * cos - y * sin, y: x * sin + y * cos };
}

export function isNotchSupportedObject(obj: fabric.FabricObject | null | undefined): boolean {
  if (!obj) return false;
  if ((obj as any).isGuideline || (obj as any).isDimension) return false;
  if (obj.type === 'activeselection') {
    const children = (obj as fabric.ActiveSelection).getObjects();
    return children.some((c) => isNotchSupportedObject(c));
  }
  if (obj.type === 'group') {
    if ((obj as any).isNotchedGroup) return true;
    const children = (obj as fabric.Group).getObjects();
    return children.some((c) => isNotchSupportedObject(c));
  }
  return ['line', 'polyline', 'polygon', 'rect', 'circle', 'ellipse', 'path'].includes(obj.type || '');
}

export function countNotchedInSelection(obj: fabric.FabricObject | null | undefined): number {
  if (!obj) return 0;
  if ((obj as any).isNotchedObject) return 1;
  if (obj.type === 'activeselection') {
    return (obj as fabric.ActiveSelection).getObjects().reduce((acc, c) => acc + countNotchedInSelection(c), 0);
  }
  if (obj.type === 'group') {
    return (obj as fabric.Group).getObjects().reduce((acc, c) => acc + countNotchedInSelection(c), 0);
  }
  return 0;
}

export function extractExistingNotchConfig(obj: fabric.FabricObject | null | undefined): NotchConfig | null {
  if (!obj) return null;
  if ((obj as any).isNotchedObject && (obj as any).notchConfig) {
    return { ...DEFAULT_NOTCH_CONFIG, ...(obj as any).notchConfig };
  }
  if (obj.type === 'activeselection' || obj.type === 'group') {
    const children = (obj as fabric.Group).getObjects();
    for (const c of children) {
      const cfg = extractExistingNotchConfig(c);
      if (cfg) return cfg;
    }
  }
  return null;
}

function hasVisibleFill(fill: any): boolean {
  if (!fill) return false;
  if (typeof fill === 'string') {
    const lc = fill.trim().toLowerCase();
    return lc !== '' && lc !== 'transparent' && lc !== 'none';
  }
  return true;
}

interface ExtractedUnnotchedFrame {
  centeredPath: string;
  center: Pt;
  angle: number;
  sourceMeta: Omit<NotchSourceData, 'centeredPath' | 'frameOffsetX' | 'frameOffsetY'>;
}

function extractUnnotchedFrameFromObject(
  obj: fabric.FabricObject,
  overrideSceneMatrix?: fabric.TMat2D
): ExtractedUnnotchedFrame | null {
  const mat = overrideSceneMatrix || obj.calcTransformMatrix();
  const center = overrideSceneMatrix
    ? fabric.util.transformPoint(new fabric.Point(0, 0), mat)
    : obj.getCenterPoint();
  const angle = overrideSceneMatrix ? fabric.util.qrDecompose(mat).angle : (obj.angle || 0);

  if ((obj as any).isNotchedObject && (obj as any).notchSource) {
    const src = (obj as any).notchSource as NotchSourceData;
    const baseTemp = new fabric.Path(src.centeredPath);
    normalizePathToCubic(baseTemp);

    const rawCenterPath = transformSvgPathCommands(baseTemp.path as any[][], (x, y) => {
      const lx = x - src.frameOffsetX;
      const ly = y - src.frameOffsetY;
      const world = fabric.util.transformPoint(new fabric.Point(lx, ly), mat);
      return rotateVector(world.x - center.x, world.y - center.y, -angle);
    });

    const rePath = new fabric.Path(rawCenterPath);
    const reOff = rePath.pathOffset || { x: 0, y: 0 };
    const centeredPath = commandsToSvgString(rePath.path as any[][], -reOff.x, -reOff.y);
    const adjustedCenter = (() => {
      const rot = rotateVector(reOff.x, reOff.y, angle);
      return { x: center.x + rot.x, y: center.y + rot.y };
    })();

    return {
      centeredPath,
      center: adjustedCenter,
      angle,
      sourceMeta: {
        originalFill: src.originalFill,
        originalStroke: src.originalStroke,
        originalStrokeWidth: src.originalStrokeWidth,
        originalStrokeLineCap: src.originalStrokeLineCap,
        originalStrokeDashArray: src.originalStrokeDashArray,
        originalName: src.originalName,
        originalNodeTypes: src.originalNodeTypes,
      },
    };
  }

  // Fresh un-notched object: convert to Path first so Rect/Circle/Ellipse/Line/Polygon/Polyline all normalize cleanly
  const curveRef = obj.type === 'path' ? (obj as fabric.Path) : convertObjectToCurves(obj);
  if (!curveRef) return null;
  if (obj.type === 'path') {
    normalizePathToCubic(curveRef);
  }
  const refOff = curveRef.pathOffset || { x: 0, y: 0 };
  const refMat = overrideSceneMatrix || curveRef.calcTransformMatrix();
  const refCenter = overrideSceneMatrix ? center : curveRef.getCenterPoint();
  const refAngle = overrideSceneMatrix ? angle : (curveRef.angle || 0);

  const rawPath = transformSvgPathCommands(curveRef.path as any[][], (x, y) => {
    const world = fabric.util.transformPoint(new fabric.Point(x - refOff.x, y - refOff.y), refMat);
    return rotateVector(world.x - refCenter.x, world.y - refCenter.y, -refAngle);
  });

  const rePath = new fabric.Path(rawPath);
  const reOff = rePath.pathOffset || { x: 0, y: 0 };
  const centeredPath = commandsToSvgString(rePath.path as any[][], -reOff.x, -reOff.y);
  const adjustedCenter = (() => {
    const rot = rotateVector(reOff.x, reOff.y, refAngle);
    return { x: refCenter.x + rot.x, y: refCenter.y + rot.y };
  })();

  const origStroke = obj.stroke || (hasVisibleFill(obj.fill) ? '#000000' : '#000000');
  const origStrokeWidth = typeof obj.strokeWidth === 'number' && obj.strokeWidth > 0 ? obj.strokeWidth : 1.5;

  return {
    centeredPath,
    center: adjustedCenter,
    angle: refAngle,
    sourceMeta: {
      originalFill: obj.fill ?? 'transparent',
      originalStroke: origStroke,
      originalStrokeWidth: origStrokeWidth,
      originalStrokeLineCap: (obj.strokeLineCap as string) || 'butt',
      originalStrokeDashArray: Array.isArray(obj.strokeDashArray) ? [...obj.strokeDashArray] : null,
      originalName: (obj as any).name || obj.type || 'Line',
      originalNodeTypes: (curveRef as any).nodeTypes ? { ...(curveRef as any).nodeTypes } : undefined,
    },
  };
}

function buildNotchedFabricObject(
  frame: ExtractedUnnotchedFrame,
  config: NotchConfig,
  templateObj: fabric.FabricObject
): { obj: fabric.FabricObject; notchesCreated: number; matchedSpans: number } {
  const { d, notchesCreated, matchedSpans } = applyNotchesToCenteredSvgPath(frame.centeredPath, config);
  const keepFill = config.preserveFill && hasVisibleFill(frame.sourceMeta.originalFill);
  const strokeColor = frame.sourceMeta.originalStroke || '#000000';
  const strokeW = frame.sourceMeta.originalStrokeWidth || 1.5;

  const strokePath = new fabric.Path(d, {
    fill: 'transparent',
    stroke: strokeColor,
    strokeWidth: strokeW,
    strokeLineCap: config.capStyle,
    strokeLineJoin: (templateObj.strokeLineJoin as any) || 'miter',
    strokeMiterLimit: templateObj.strokeMiterLimit ?? 4,
    strokeDashArray: frame.sourceMeta.originalStrokeDashArray ? [...frame.sourceMeta.originalStrokeDashArray] : undefined,
    strokeUniform: true,
    opacity: templateObj.opacity ?? 1,
    visible: templateObj.visible !== false,
    originX: 'center',
    originY: 'center',
    angle: frame.angle,
    objectCaching: false,
  });

  const pOff = strokePath.pathOffset || { x: 0, y: 0 };
  const rotShift = rotateVector(pOff.x, pOff.y, frame.angle);

  let resultObj: fabric.FabricObject;

  if (keepFill) {
    // Use a 2-part group so interior fill stays intact without open-subpath diagonal fill chords
    const fillPath = new fabric.Path(frame.centeredPath, {
      fill: frame.sourceMeta.originalFill,
      stroke: null,
      strokeWidth: 0,
      originX: 'center',
      originY: 'center',
      objectCaching: false,
    });
    const fillOff = fillPath.pathOffset || { x: 0, y: 0 };
    fillPath.set({ left: fillOff.x, top: fillOff.y });

    strokePath.set({ angle: 0, opacity: 1, left: pOff.x, top: pOff.y });
    const grp = new fabric.Group([fillPath, strokePath], {
      originX: 'center',
      originY: 'center',
      angle: frame.angle,
      opacity: templateObj.opacity ?? 1,
      visible: templateObj.visible !== false,
      objectCaching: false,
    });
    grp.setPositionByOrigin(new fabric.Point(frame.center.x, frame.center.y), 'center', 'center');
    grp.setCoords();
    (grp as any).isNotchedGroup = true;
    (grp as any).isNotchedObject = true;
    (grp as any).notchConfig = { ...config };
    (grp as any).notchSource = {
      centeredPath: frame.centeredPath,
      frameOffsetX: 0,
      frameOffsetY: 0,
      ...frame.sourceMeta,
    } satisfies NotchSourceData;
    resultObj = grp;
  } else {
    strokePath.setPositionByOrigin(
      new fabric.Point(frame.center.x + rotShift.x, frame.center.y + rotShift.y),
      'center',
      'center'
    );
    strokePath.setCoords();
    (strokePath as any).isCurve = true;
    (strokePath as any).isNotchedObject = true;
    (strokePath as any).notchConfig = { ...config };
    (strokePath as any).notchSource = {
      centeredPath: frame.centeredPath,
      frameOffsetX: pOff.x,
      frameOffsetY: pOff.y,
      ...frame.sourceMeta,
    } satisfies NotchSourceData;
    resultObj = strokePath;
  }

  (resultObj as any).id = (templateObj as any).id;
  ensureObjectId(resultObj, frame.sourceMeta.originalName || 'Notched Line');
  return { obj: resultObj, notchesCreated, matchedSpans };
}

function buildRestoredFabricObject(
  frame: ExtractedUnnotchedFrame,
  templateObj: fabric.FabricObject
): fabric.FabricObject {
  const restored = new fabric.Path(frame.centeredPath, {
    fill: frame.sourceMeta.originalFill ?? 'transparent',
    stroke: frame.sourceMeta.originalStroke || '#000000',
    strokeWidth: frame.sourceMeta.originalStrokeWidth || 1.5,
    strokeLineCap: (frame.sourceMeta.originalStrokeLineCap as any) || 'butt',
    strokeLineJoin: (templateObj.strokeLineJoin as any) || 'miter',
    strokeMiterLimit: templateObj.strokeMiterLimit ?? 4,
    strokeDashArray: frame.sourceMeta.originalStrokeDashArray ? [...frame.sourceMeta.originalStrokeDashArray] : undefined,
    strokeUniform: true,
    opacity: templateObj.opacity ?? 1,
    visible: templateObj.visible !== false,
    originX: 'center',
    originY: 'center',
    angle: frame.angle,
  });
  const rOff = restored.pathOffset || { x: 0, y: 0 };
  const rotShift = rotateVector(rOff.x, rOff.y, frame.angle);
  restored.setPositionByOrigin(
    new fabric.Point(frame.center.x + rotShift.x, frame.center.y + rotShift.y),
    'center',
    'center'
  );
  restored.setCoords();
  (restored as any).isCurve = true;
  if (frame.sourceMeta.originalNodeTypes) {
    (restored as any).nodeTypes = { ...frame.sourceMeta.originalNodeTypes };
  }
  (restored as any).id = (templateObj as any).id;
  ensureObjectId(restored, frame.sourceMeta.originalName || 'Line');
  return restored;
}

export interface NotchPreviewResult {
  viewBox: string;
  paths: Array<{
    d: string;
    fill: string;
    stroke: string;
    strokeWidth: number;
    cap: NotchCapStyle;
  }>;
  totalNotches: number;
  matchedSpans: number;
  eligibleCount: number;
}

export function buildNotchPreviewSvg(
  target: fabric.FabricObject | null,
  config: NotchConfig
): NotchPreviewResult {
  if (!target) {
    return { viewBox: '0 0 100 100', paths: [], totalNotches: 0, matchedSpans: 0, eligibleCount: 0 };
  }

  const collectLeaves = (o: fabric.FabricObject): fabric.FabricObject[] => {
    if ((o as any).isNotchedGroup) return [o];
    if (o.type === 'activeselection' || o.type === 'group') {
      return (o as fabric.Group).getObjects().flatMap(collectLeaves);
    }
    return isNotchSupportedObject(o) ? [o] : [];
  };

  const leaves = collectLeaves(target);
  if (leaves.length === 0) {
    return { viewBox: '0 0 100 100', paths: [], totalNotches: 0, matchedSpans: 0, eligibleCount: 0 };
  }

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  let totalNotches = 0;
  let matchedSpans = 0;
  const outPaths: NotchPreviewResult['paths'] = [];

  for (const leaf of leaves) {
    const frame = extractUnnotchedFrameFromObject(
      leaf,
      leaf.group ? leaf.calcTransformMatrix() : undefined
    );
    if (!frame) continue;

    // Transform centeredPath back to world space to preserve relative layout across multiple selected lines
    const tmpPath = new fabric.Path(frame.centeredPath);
    normalizePathToCubic(tmpPath);
    const { d, notchesCreated, matchedSpans: ms } = applyNotchesToCenteredSvgPath(frame.centeredPath, config);
    totalNotches += notchesCreated;
    matchedSpans += ms;

    const slicedPath = new fabric.Path(d);
    const worldD = transformSvgPathCommands(slicedPath.path as any[][], (x, y) => {
      const rot = rotateVector(x, y, frame.angle);
      return { x: frame.center.x + rot.x, y: frame.center.y + rot.y };
    });

    const wBox = computePathBBox(pathCommandsToSubpaths(new fabric.Path(worldD).path as any[][]));
    if (wBox.minX < minX) minX = wBox.minX;
    if (wBox.minY < minY) minY = wBox.minY;
    if (wBox.maxX > maxX) maxX = wBox.maxX;
    if (wBox.maxY > maxY) maxY = wBox.maxY;

    if (config.preserveFill && hasVisibleFill(frame.sourceMeta.originalFill)) {
      const worldFillD = transformSvgPathCommands(tmpPath.path as any[][], (x, y) => {
        const rot = rotateVector(x, y, frame.angle);
        return { x: frame.center.x + rot.x, y: frame.center.y + rot.y };
      });
      outPaths.push({
        d: worldFillD,
        fill: typeof frame.sourceMeta.originalFill === 'string' ? frame.sourceMeta.originalFill : '#e5e7eb',
        stroke: 'none',
        strokeWidth: 0,
        cap: 'butt',
      });
    }

    const sw = Math.max(1.2, frame.sourceMeta.originalStrokeWidth || 1.5);
    outPaths.push({
      d: worldD,
      fill: 'none',
      stroke: typeof frame.sourceMeta.originalStroke === 'string' && frame.sourceMeta.originalStroke !== 'transparent'
        ? frame.sourceMeta.originalStroke
        : '#111827',
      strokeWidth: sw,
      cap: config.capStyle,
    });
  }

  if (!Number.isFinite(minX)) {
    return { viewBox: '0 0 100 100', paths: [], totalNotches: 0, matchedSpans: 0, eligibleCount: leaves.length };
  }

  const w = Math.max(20, maxX - minX);
  const h = Math.max(20, maxY - minY);
  const pad = Math.max(10, Math.max(w, h) * 0.1);

  return {
    viewBox: `${fmt(minX - pad)} ${fmt(minY - pad)} ${fmt(w + pad * 2)} ${fmt(h + pad * 2)}`,
    paths: outPaths,
    totalNotches,
    matchedSpans,
    eligibleCount: leaves.length,
  };
}

function applyRecursiveToSingleOrGroup(
  obj: fabric.FabricObject,
  config: NotchConfig,
  restoreOnly: boolean
): { nextObj: fabric.FabricObject; notchesCreated: number; changed: boolean } {
  if ((obj as any).isNotchedGroup || obj.type !== 'group') {
    if (!isNotchSupportedObject(obj)) {
      return { nextObj: obj, notchesCreated: 0, changed: false };
    }
    if (restoreOnly && !(obj as any).isNotchedObject) {
      return { nextObj: obj, notchesCreated: 0, changed: false };
    }
    const frame = extractUnnotchedFrameFromObject(obj);
    if (!frame) return { nextObj: obj, notchesCreated: 0, changed: false };
    if (restoreOnly) {
      return { nextObj: buildRestoredFabricObject(frame, obj), notchesCreated: 0, changed: true };
    }
    const built = buildNotchedFabricObject(frame, config, obj);
    return { nextObj: built.obj, notchesCreated: built.notchesCreated, changed: true };
  }

  // Regular Group of lines/shapes: update each child inside group cleanly
  const grp = obj as fabric.Group;
  const children = [...grp.getObjects()];
  let anyChanged = false;
  let totalNotches = 0;

  // Bake group matrix temporarily by ungrouping logically or converting child coords cleanly
  const grpMat = grp.calcTransformMatrix();
  const nextChildren: fabric.FabricObject[] = [];

  for (const child of children) {
    if (!isNotchSupportedObject(child)) {
      nextChildren.push(child);
      continue;
    }
    if (restoreOnly && !(child as any).isNotchedObject) {
      nextChildren.push(child);
      continue;
    }

    // Compute exact scene transform matrix for child inside group
    const sceneMat = fabric.util.multiplyTransformMatrices(grpMat, child.calcOwnMatrix());
    const frame = extractUnnotchedFrameFromObject(child, sceneMat);

    if (!frame) {
      nextChildren.push(child);
      continue;
    }

    const nextWorldChild = restoreOnly
      ? buildRestoredFabricObject(frame, child)
      : (() => {
          const b = buildNotchedFabricObject(frame, config, child);
          totalNotches += b.notchesCreated;
          return b.obj;
        })();
    nextChildren.push(nextWorldChild);
    anyChanged = true;
  }

  if (!anyChanged) {
    return { nextObj: obj, notchesCreated: 0, changed: false };
  }

  const nextGrp = new fabric.Group(nextChildren, {
    opacity: grp.opacity ?? 1,
    visible: grp.visible !== false,
    objectCaching: false,
  });
  (nextGrp as any).id = (grp as any).id;
  ensureObjectId(nextGrp, (grp as any).name || 'Dieline Group');
  return { nextObj: nextGrp, notchesCreated: totalNotches, changed: true };
}

export function applyNotchToSelection(
  canvas: fabric.Canvas,
  target: fabric.FabricObject,
  config: NotchConfig
): { nextSelected: fabric.FabricObject; totalNotches: number; updatedCount: number } {
  let totalNotches = 0;
  let updatedCount = 0;

  if (target.type === 'activeselection') {
    const members = [...(target as fabric.ActiveSelection).getObjects()];
    canvas.discardActiveObject();

    const nextMembers: fabric.FabricObject[] = [];
    for (const member of members) {
      const idx = canvas.getObjects().indexOf(member);
      const res = applyRecursiveToSingleOrGroup(member, config, false);
      if (res.changed) {
        totalNotches += res.notchesCreated;
        updatedCount++;
        if (idx >= 0) {
          canvas.remove(member);
          canvas.insertAt(idx, res.nextObj);
        } else {
          canvas.add(res.nextObj);
        }
        nextMembers.push(res.nextObj);
      } else {
        nextMembers.push(member);
      }
    }

    let nextSelected: fabric.FabricObject;
    if (nextMembers.length === 1) {
      canvas.setActiveObject(nextMembers[0]);
      nextMembers[0].setCoords();
      nextSelected = nextMembers[0];
    } else {
      const sel = new fabric.ActiveSelection(nextMembers, { canvas });
      canvas.setActiveObject(sel);
      sel.setCoords();
      nextSelected = sel;
    }
    canvas.requestRenderAll();
    return { nextSelected, totalNotches, updatedCount };
  }

  const idx = canvas.getObjects().indexOf(target);
  const res = applyRecursiveToSingleOrGroup(target, config, false);
  if (res.changed) {
    totalNotches += res.notchesCreated;
    updatedCount = 1;
    canvas.discardActiveObject();
    if (idx >= 0) {
      canvas.remove(target);
      canvas.insertAt(idx, res.nextObj);
    } else {
      canvas.add(res.nextObj);
    }
    canvas.setActiveObject(res.nextObj);
    res.nextObj.setCoords();
    canvas.requestRenderAll();
    return { nextSelected: res.nextObj, totalNotches, updatedCount };
  }

  return { nextSelected: target, totalNotches: 0, updatedCount: 0 };
}

export function restoreNotchOnSelection(
  canvas: fabric.Canvas,
  target: fabric.FabricObject
): { nextSelected: fabric.FabricObject; restoredCount: number } {
  let restoredCount = 0;

  if (target.type === 'activeselection') {
    const members = [...(target as fabric.ActiveSelection).getObjects()];
    canvas.discardActiveObject();
    const nextMembers: fabric.FabricObject[] = [];
    for (const member of members) {
      const idx = canvas.getObjects().indexOf(member);
      const res = applyRecursiveToSingleOrGroup(member, DEFAULT_NOTCH_CONFIG, true);
      if (res.changed) {
        restoredCount++;
        if (idx >= 0) {
          canvas.remove(member);
          canvas.insertAt(idx, res.nextObj);
        } else {
          canvas.add(res.nextObj);
        }
        nextMembers.push(res.nextObj);
      } else {
        nextMembers.push(member);
      }
    }
    let nextSelected: fabric.FabricObject;
    if (nextMembers.length === 1) {
      canvas.setActiveObject(nextMembers[0]);
      nextSelected = nextMembers[0];
    } else {
      const sel = new fabric.ActiveSelection(nextMembers, { canvas });
      canvas.setActiveObject(sel);
      nextSelected = sel;
    }
    canvas.requestRenderAll();
    return { nextSelected, restoredCount };
  }

  const idx = canvas.getObjects().indexOf(target);
  const res = applyRecursiveToSingleOrGroup(target, DEFAULT_NOTCH_CONFIG, true);
  if (res.changed) {
    restoredCount = 1;
    canvas.discardActiveObject();
    if (idx >= 0) {
      canvas.remove(target);
      canvas.insertAt(idx, res.nextObj);
    } else {
      canvas.add(res.nextObj);
    }
    canvas.setActiveObject(res.nextObj);
    res.nextObj.setCoords();
    canvas.requestRenderAll();
    return { nextSelected: res.nextObj, restoredCount };
  }

  return { nextSelected: target, restoredCount: 0 };
}
