import * as THREE from 'three';
import {
  ConvertibleShapeData,
  ConvertibleShapeKind,
  ShapeFontFamily,
} from '../types/three3d';

export interface ConvertibleShapeCatalogEntry {
  kind: ConvertibleShapeKind;
  label: string;
  shortLabel: string;
  description: string;
}

export const CONVERTIBLE_SHAPE_CATALOG: ConvertibleShapeCatalogEntry[] = [
  { kind: 'line', label: 'Line / Curve', shortLabel: 'Line', description: 'Straight or curved path convertible to wall/rail' },
  { kind: 'rectangle', label: 'Rectangle', shortLabel: 'Rect', description: 'Parametric box profile with rounded corners & hollow' },
  { kind: 'circle', label: 'Circle', shortLabel: 'Circle', description: 'Full circle or pie sector with optional hollow wall' },
  { kind: 'ellipse', label: 'Ellipse', shortLabel: 'Ellipse', description: 'Oval profile with independent width & height' },
  { kind: 'polygon', label: 'Polygon', shortLabel: 'Polygon', description: '3–16 sided regular polygon with hollow option' },
  { kind: 'star', label: 'Star', shortLabel: 'Star', description: 'Multi-point star with inner & outer radius' },
  { kind: 'ring', label: 'Ring / Washer', shortLabel: 'Ring', description: 'Concentric inner & outer circle washer' },
  { kind: 'arc', label: 'Arc Band', shortLabel: 'Arc', description: 'Curved arc band with adjustable sweep angle' },
  { kind: 'arrow', label: 'Arrow', shortLabel: 'Arrow', description: 'Directional arrow with shaft & head controls' },
  { kind: 'text', label: 'Text', shortLabel: 'Text', description: 'Convertible typography with font, bold & spacing' },
];

export function createDefaultConvertibleShape(
  kind: ConvertibleShapeKind
): ConvertibleShapeData {
  const base: ConvertibleShapeData = {
    kind,
    isConverted: false,
    convertMode: 'extrude',
    orientation: kind === 'text' ? 'upright' : 'ground',
    width: kind === 'ellipse' ? 2.2 : kind === 'arrow' ? 2.4 : 2.0,
    height: kind === 'ellipse' ? 1.3 : kind === 'arrow' ? 0.5 : 1.4,
    cornerRadius: kind === 'rectangle' ? 0.12 : 0,
    radius: kind === 'arc' || kind === 'ring' ? 1.15 : 1.0,
    innerRadius: kind === 'star' ? 0.45 : kind === 'ring' || kind === 'arc' ? 0.68 : 0.55,
    sides: 6,
    points: 5,
    arcAngleDeg: kind === 'arc' ? 210 : 360,
    lineLength: 2.6,
    lineThickness: 0.16,
    lineCurve: 0,
    arrowHeadLength: 0.72,
    arrowHeadWidth: 1.05,
    hollow: false,
    wallThickness: 0.18,
    text: 'Nura',
    fontFamily: 'sans-serif',
    fontSize: 0.95,
    fontBold: true,
    letterSpacing: 0.04,
    curveSegments: 24,
    extrudeDepth: kind === 'text' ? 0.35 : 0.65,
    bevelEnabled: true,
    bevelThickness: 0.05,
    bevelSize: 0.04,
    bevelSegments: 2,
    revolveAngleDeg: 360,
    revolveOffset: kind === 'circle' || kind === 'ellipse' ? 1.2 : 0.4,
  };
  return base;
}

// ============================================================================
// Exact Corner-Graph Pixel-Boundary Tracer for Real System-Font 2D/3D Text
// Guarantees non-self-intersecting outer CCW & inner CW hole loops with zero 404s.
// ============================================================================

interface Pt2 {
  x: number;
  y: number;
}

function signedArea2D(pts: Pt2[]): number {
  let a = 0;
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i];
    const q = pts[(i + 1) % pts.length];
    a += p.x * q.y - q.x * p.y;
  }
  return a * 0.5;
}

function pointInPolygon2D(pt: Pt2, poly: Pt2[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i].x;
    const yi = poly[i].y;
    const xj = poly[j].x;
    const yj = poly[j].y;
    const intersect =
      yi > pt.y !== yj > pt.y &&
      pt.x < ((xj - xi) * (pt.y - yi)) / (yj - yi + 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

function simplifyCollinear(pts: Pt2[]): Pt2[] {
  const n = pts.length;
  if (n < 3) return pts;
  const out: Pt2[] = [];
  for (let i = 0; i < n; i++) {
    const prev = pts[(i - 1 + n) % n];
    const curr = pts[i];
    const next = pts[(i + 1) % n];
    const dx1 = curr.x - prev.x;
    const dy1 = curr.y - prev.y;
    const dx2 = next.x - curr.x;
    const dy2 = next.y - curr.y;
    const cross = Math.abs(dx1 * dy2 - dy1 * dx2);
    if (cross > 1e-6) {
      out.push(curr);
    }
  }
  return out;
}

function smoothChaikinClosed(pts: Pt2[], iterations: number): Pt2[] {
  let cur = pts;
  for (let it = 0; it < iterations; it++) {
    if (cur.length < 3 || cur.length > 900) break;
    const next: Pt2[] = [];
    for (let i = 0; i < cur.length; i++) {
      const a = cur[i];
      const b = cur[(i + 1) % cur.length];
      next.push({ x: a.x * 0.72 + b.x * 0.28, y: a.y * 0.72 + b.y * 0.28 });
      next.push({ x: a.x * 0.28 + b.x * 0.72, y: a.y * 0.28 + b.y * 0.72 });
    }
    cur = next;
  }
  return cur;
}

const textShapeCache = new Map<string, THREE.Shape[]>();

function buildShapesFromText(
  rawText: string,
  fontFamily: ShapeFontFamily,
  fontBold: boolean,
  fontSize: number,
  letterSpacing: number
): THREE.Shape[] {
  const text = (rawText || 'A').slice(0, 24);
  const safeSize = Math.max(0.25, Math.min(3.5, fontSize));
  const key = `${text}|${fontFamily}|${fontBold ? 1 : 0}|${safeSize.toFixed(2)}|${letterSpacing.toFixed(2)}`;
  const cached = textShapeCache.get(key);
  if (cached) return cached;

  if (typeof document === 'undefined') {
    const fallback = new THREE.Shape();
    fallback.moveTo(-0.8, -0.35);
    fallback.lineTo(0.8, -0.35);
    fallback.lineTo(0.8, 0.35);
    fallback.lineTo(-0.8, 0.35);
    fallback.closePath();
    return [fallback];
  }

  const pxFont = 64;
  const pad = 8;
  const spacingPx = letterSpacing * pxFont;
  const measureCanvas = document.createElement('canvas');
  const mctx = measureCanvas.getContext('2d');
  if (!mctx) return [];
  const cssFont = `${fontBold ? 'bold ' : ''}${pxFont}px ${fontFamily}`;
  mctx.font = cssFont;

  const chars = Array.from(text);
  let totalW = 0;
  const widths = chars.map((ch) => {
    const w = Math.max(4, mctx.measureText(ch).width);
    totalW += w;
    return w;
  });
  totalW += Math.max(0, chars.length - 1) * spacingPx;

  const maxW = 540;
  const renderScale = totalW + pad * 2 > maxW ? (maxW - pad * 2) / Math.max(1, totalW) : 1;
  const drawFontPx = Math.max(20, Math.round(pxFont * renderScale));
  const w = Math.max(16, Math.min(maxW, Math.ceil(totalW * renderScale + pad * 2)));
  const h = Math.max(24, Math.ceil(drawFontPx * 1.45 + pad * 2));

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return [];

  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#ffffff';
  ctx.font = `${fontBold ? 'bold ' : ''}${drawFontPx}px ${fontFamily}`;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';

  let cursorX = pad;
  const baselineY = h / 2;
  for (let i = 0; i < chars.length; i++) {
    ctx.fillText(chars[i], cursorX, baselineY);
    cursorX += (widths[i] + spacingPx) * renderScale;
  }

  const img = ctx.getImageData(0, 0, w, h).data;
  const isFilled = (x: number, y: number): boolean => {
    if (x < 0 || y < 0 || x >= w || y >= h) return false;
    return img[(y * w + x) * 4] > 110;
  };

  // Build directed boundary edges around filled pixels in screen coords (Y down).
  // In screen coords, keeping the filled pixel on the RIGHT means:
  //   top edge (y):    (x, y) -> (x+1, y)
  //   right edge (x+1):(x+1, y) -> (x+1, y+1)
  //   bottom edge (y+1):(x+1, y+1) -> (x, y+1)
  //   left edge (x):   (x, y+1) -> (x, y)
  // When converted to world Y-up, outer loops become CCW and holes become CW.
  interface Edge {
    x0: number;
    y0: number;
    x1: number;
    y1: number;
    used: boolean;
  }
  const outgoing = new Map<number, Edge[]>();
  const keyOf = (x: number, y: number) => y * (w + 2) + x;
  const addEdge = (x0: number, y0: number, x1: number, y1: number) => {
    const e: Edge = { x0, y0, x1, y1, used: false };
    const k = keyOf(x0, y0);
    let arr = outgoing.get(k);
    if (!arr) {
      arr = [];
      outgoing.set(k, arr);
    }
    arr.push(e);
  };

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (!isFilled(x, y)) continue;
      if (!isFilled(x, y - 1)) addEdge(x, y, x + 1, y);
      if (!isFilled(x + 1, y)) addEdge(x + 1, y, x + 1, y + 1);
      if (!isFilled(x, y + 1)) addEdge(x + 1, y + 1, x, y + 1);
      if (!isFilled(x - 1, y)) addEdge(x, y + 1, x, y);
    }
  }

  const rawLoops: Pt2[][] = [];
  outgoing.forEach((edges) => {
    for (const start of edges) {
      if (start.used) continue;
      const pts: Pt2[] = [];
      let cur: Edge | undefined = start;
      let guard = 0;
      while (cur && !cur.used && guard < 12000) {
        guard++;
        cur.used = true;
        pts.push({ x: cur.x0, y: cur.y0 });
        const dx = cur.x1 - cur.x0;
        const dy = cur.y1 - cur.y0;
        const nextList = outgoing.get(keyOf(cur.x1, cur.y1));
        if (!nextList) break;
        const avail = nextList.filter((e) => !e.used);
        if (avail.length === 0) break;
        if (avail.length === 1) {
          cur = avail[0];
        } else {
          // Turn right (keep filled pixel on the right) to avoid self-crossing at checker corners
          let chosen = avail[0];
          let bestScore = -999;
          for (const cand of avail) {
            const ndx = cand.x1 - cand.x0;
            const ndy = cand.y1 - cand.y0;
            // In Y-down coords: right turn = (ndx,ndy) == (-dy, dx)
            const score =
              ndx === -dy && ndy === dx
                ? 3
                : ndx === dx && ndy === dy
                ? 2
                : 1;
            if (score > bestScore) {
              bestScore = score;
              chosen = cand;
            }
          }
          cur = chosen;
        }
      }
      if (pts.length >= 4) {
        rawLoops.push(pts);
      }
    }
  });

  if (rawLoops.length === 0) {
    const fallback = new THREE.Shape();
    fallback.moveTo(-0.8, -0.35);
    fallback.lineTo(0.8, -0.35);
    fallback.lineTo(0.8, 0.35);
    fallback.lineTo(-0.8, 0.35);
    fallback.closePath();
    return [fallback];
  }

  // Convert screen-pixel coordinates (Y down) -> centered world units (Y up)
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const loop of rawLoops) {
    for (const p of loop) {
      if (p.x < minX) minX = p.x;
      if (p.x > maxX) maxX = p.x;
      if (p.y < minY) minY = p.y;
      if (p.y > maxY) maxY = p.y;
    }
  }
  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;
  const worldScale = safeSize / Math.max(12, drawFontPx * 0.9);

  interface PolyLoop {
    pts: Pt2[];
    absArea: number;
    isHole: boolean;
    holes: Pt2[][];
  }

  const outers: PolyLoop[] = [];
  const holes: PolyLoop[] = [];

  for (const raw of rawLoops) {
    const simplified = simplifyCollinear(raw);
    if (simplified.length < 3) continue;
    const worldPts = simplified.map((p) => ({
      x: (p.x - cx) * worldScale,
      y: -(p.y - cy) * worldScale,
    }));
    const smooth = smoothChaikinClosed(worldPts, 1);
    const area = signedArea2D(smooth);
    const absArea = Math.abs(area);
    if (absArea < 0.00018 * safeSize * safeSize) continue;

    if (area > 0) {
      outers.push({ pts: smooth, absArea, isHole: false, holes: [] });
    } else {
      holes.push({ pts: smooth, absArea, isHole: true, holes: [] });
    }
  }

  // Assign each hole to the smallest enclosing outer contour
  for (const hole of holes) {
    const testPt = hole.pts[0];
    let bestOwner: PolyLoop | null = null;
    for (const outer of outers) {
      if (outer.absArea <= hole.absArea) continue;
      if (pointInPolygon2D(testPt, outer.pts)) {
        if (!bestOwner || outer.absArea < bestOwner.absArea) {
          bestOwner = outer;
        }
      }
    }
    if (bestOwner) {
      bestOwner.holes.push(hole.pts);
    }
  }

  const shapes: THREE.Shape[] = outers.map((outer) => {
    const sh = new THREE.Shape();
    outer.pts.forEach((p, idx) => {
      if (idx === 0) sh.moveTo(p.x, p.y);
      else sh.lineTo(p.x, p.y);
    });
    sh.closePath();
    for (const hp of outer.holes) {
      const holePath = new THREE.Path();
      hp.forEach((p, idx) => {
        if (idx === 0) holePath.moveTo(p.x, p.y);
        else holePath.lineTo(p.x, p.y);
      });
      holePath.closePath();
      sh.holes.push(holePath);
    }
    return sh;
  });

  if (textShapeCache.size > 36) {
    const firstKey = textShapeCache.keys().next().value;
    if (firstKey) textShapeCache.delete(firstKey);
  }
  textShapeCache.set(key, shapes);
  return shapes;
}

// ============================================================================
// Parametric 2D Shape Builders (with optional Rounded Corners & Hollow Holes)
// ============================================================================

function appendRoundedRectPath(
  path: THREE.Shape | THREE.Path,
  w: number,
  h: number,
  r: number,
  clockwise: boolean
): void {
  const hw = w / 2;
  const hh = h / 2;
  const cr = Math.max(0, Math.min(r, hw * 0.96, hh * 0.96));

  if (!clockwise) {
    path.moveTo(-hw + cr, -hh);
    path.lineTo(hw - cr, -hh);
    if (cr > 0.001) path.quadraticCurveTo(hw, -hh, hw, -hh + cr);
    path.lineTo(hw, hh - cr);
    if (cr > 0.001) path.quadraticCurveTo(hw, hh, hw - cr, hh);
    path.lineTo(-hw + cr, hh);
    if (cr > 0.001) path.quadraticCurveTo(-hw, hh, -hw, hh - cr);
    path.lineTo(-hw, -hh + cr);
    if (cr > 0.001) path.quadraticCurveTo(-hw, -hh, -hw + cr, -hh);
  } else {
    path.moveTo(-hw + cr, -hh);
    if (cr > 0.001) path.quadraticCurveTo(-hw, -hh, -hw, -hh + cr);
    path.lineTo(-hw, hh - cr);
    if (cr > 0.001) path.quadraticCurveTo(-hw, hh, -hw + cr, hh);
    path.lineTo(hw - cr, hh);
    if (cr > 0.001) path.quadraticCurveTo(hw, hh, hw, hh - cr);
    path.lineTo(hw, -hh + cr);
    if (cr > 0.001) path.quadraticCurveTo(hw, -hh, hw - cr, -hh);
    path.lineTo(-hw + cr, -hh);
  }
  path.closePath();
}

export function build2DShapesFromConvertible(data: ConvertibleShapeData): THREE.Shape[] {
  const segs = Math.max(6, Math.min(64, Math.round(data.curveSegments || 24)));

  if (data.kind === 'text') {
    return buildShapesFromText(
      data.text,
      data.fontFamily,
      data.fontBold,
      data.fontSize,
      data.letterSpacing
    );
  }

  const shape = new THREE.Shape();

  switch (data.kind) {
    case 'line': {
      const len = Math.max(0.2, data.lineLength);
      const halfT = Math.max(0.025, data.lineThickness * 0.5);
      const bend = data.lineCurve;
      const steps = Math.max(4, Math.round(segs));
      const topPts: THREE.Vector2[] = [];
      const botPts: THREE.Vector2[] = [];

      const evalPt = (t: number): { x: number; y: number; nx: number; ny: number } => {
        // Quadratic curve from (-len/2, 0) through (0, bend) to (len/2, 0)
        const u = 1 - t;
        const x = (t - 0.5) * len;
        const y = 2 * u * t * bend;
        const tx = len;
        const ty = 2 * (1 - 2 * t) * bend;
        const mag = Math.hypot(tx, ty) || 1;
        return { x, y, nx: -ty / mag, ny: tx / mag };
      };

      for (let i = 0; i <= steps; i++) {
        const p = evalPt(i / steps);
        topPts.push(new THREE.Vector2(p.x + p.nx * halfT, p.y + p.ny * halfT));
        botPts.push(new THREE.Vector2(p.x - p.nx * halfT, p.y - p.ny * halfT));
      }
      shape.moveTo(topPts[0].x, topPts[0].y);
      for (let i = 1; i < topPts.length; i++) shape.lineTo(topPts[i].x, topPts[i].y);
      for (let i = botPts.length - 1; i >= 0; i--) shape.lineTo(botPts[i].x, botPts[i].y);
      shape.closePath();
      return [shape];
    }

    case 'rectangle': {
      const w = Math.max(0.15, data.width);
      const h = Math.max(0.15, data.height);
      appendRoundedRectPath(shape, w, h, data.cornerRadius, false);
      if (data.hollow) {
        const wall = Math.max(0.04, Math.min(data.wallThickness, Math.min(w, h) * 0.42));
        const iw = w - wall * 2;
        const ih = h - wall * 2;
        if (iw > 0.06 && ih > 0.06) {
          const hole = new THREE.Path();
          appendRoundedRectPath(hole, iw, ih, Math.max(0, data.cornerRadius - wall * 0.7), true);
          shape.holes.push(hole);
        }
      }
      return [shape];
    }

    case 'circle': {
      const r = Math.max(0.12, data.radius);
      const arcDeg = Math.max(15, Math.min(360, data.arcAngleDeg));
      const arcRad = THREE.MathUtils.degToRad(arcDeg);
      if (arcDeg >= 359.5) {
        shape.absarc(0, 0, r, 0, Math.PI * 2, false);
        if (data.hollow) {
          const ir = Math.max(0.04, r - Math.max(0.04, data.wallThickness));
          if (ir < r - 0.03) {
            const hole = new THREE.Path();
            hole.absarc(0, 0, ir, 0, Math.PI * 2, true);
            shape.holes.push(hole);
          }
        }
      } else {
        const start = Math.PI / 2 - arcRad / 2;
        const end = start + arcRad;
        if (data.hollow) {
          const ir = Math.max(0.05, r - Math.max(0.04, data.wallThickness));
          shape.absarc(0, 0, r, start, end, false);
          shape.absarc(0, 0, ir, end, start, true);
          shape.closePath();
        } else {
          shape.moveTo(0, 0);
          shape.absarc(0, 0, r, start, end, false);
          shape.closePath();
        }
      }
      return [shape];
    }

    case 'ellipse': {
      const rx = Math.max(0.12, data.width / 2);
      const ry = Math.max(0.12, data.height / 2);
      shape.absellipse(0, 0, rx, ry, 0, Math.PI * 2, false, 0);
      if (data.hollow) {
        const wall = Math.max(0.04, Math.min(data.wallThickness, Math.min(rx, ry) * 0.8));
        const hole = new THREE.Path();
        hole.absellipse(0, 0, rx - wall, ry - wall, 0, Math.PI * 2, true, 0);
        shape.holes.push(hole);
      }
      return [shape];
    }

    case 'polygon': {
      const n = Math.max(3, Math.min(16, Math.round(data.sides)));
      const r = Math.max(0.12, data.radius);
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 + Math.PI / 2;
        const px = Math.cos(a) * r;
        const py = Math.sin(a) * r;
        if (i === 0) shape.moveTo(px, py);
        else shape.lineTo(px, py);
      }
      shape.closePath();
      if (data.hollow) {
        const ir = Math.max(0.05, r - Math.max(0.04, data.wallThickness));
        if (ir < r - 0.03) {
          const hole = new THREE.Path();
          for (let i = n - 1; i >= 0; i--) {
            const a = (i / n) * Math.PI * 2 + Math.PI / 2;
            const px = Math.cos(a) * ir;
            const py = Math.sin(a) * ir;
            if (i === n - 1) hole.moveTo(px, py);
            else hole.lineTo(px, py);
          }
          hole.closePath();
          shape.holes.push(hole);
        }
      }
      return [shape];
    }

    case 'star': {
      const pts = Math.max(3, Math.min(16, Math.round(data.points)));
      const outer = Math.max(0.2, data.radius);
      const inner = Math.max(0.06, Math.min(outer * 0.92, data.innerRadius));
      const total = pts * 2;
      for (let i = 0; i < total; i++) {
        const r = i % 2 === 0 ? outer : inner;
        const a = (i / total) * Math.PI * 2 + Math.PI / 2;
        const px = Math.cos(a) * r;
        const py = Math.sin(a) * r;
        if (i === 0) shape.moveTo(px, py);
        else shape.lineTo(px, py);
      }
      shape.closePath();
      return [shape];
    }

    case 'ring': {
      const outer = Math.max(0.2, data.radius);
      const inner = Math.max(0.05, Math.min(outer - 0.04, data.innerRadius));
      shape.absarc(0, 0, outer, 0, Math.PI * 2, false);
      const hole = new THREE.Path();
      hole.absarc(0, 0, inner, 0, Math.PI * 2, true);
      shape.holes.push(hole);
      return [shape];
    }

    case 'arc': {
      const outer = Math.max(0.2, data.radius);
      const inner = Math.max(0.05, Math.min(outer - 0.04, data.innerRadius));
      const arcRad = THREE.MathUtils.degToRad(Math.max(15, Math.min(355, data.arcAngleDeg)));
      const start = Math.PI / 2 - arcRad / 2;
      const end = start + arcRad;
      shape.absarc(0, 0, outer, start, end, false);
      shape.absarc(0, 0, inner, end, start, true);
      shape.closePath();
      return [shape];
    }

    case 'arrow': {
      const totalL = Math.max(0.4, data.width);
      const shaftH = Math.max(0.08, data.height * 0.5);
      const headL = Math.max(0.15, Math.min(totalL * 0.72, data.arrowHeadLength));
      const headHalf = Math.max(shaftH + 0.06, data.arrowHeadWidth * 0.5);
      const xStart = -totalL / 2;
      const xEnd = totalL / 2;
      const xNeck = xEnd - headL;
      shape.moveTo(xStart, -shaftH);
      shape.lineTo(xNeck, -shaftH);
      shape.lineTo(xNeck, -headHalf);
      shape.lineTo(xEnd, 0);
      shape.lineTo(xNeck, headHalf);
      shape.lineTo(xNeck, shaftH);
      shape.lineTo(xStart, shaftH);
      shape.closePath();
      return [shape];
    }
  }
}

export function buildConvertibleShapeGeometry(data: ConvertibleShapeData): {
  geometry: THREE.BufferGeometry;
  outlineGeometry: THREE.BufferGeometry;
} {
  const segs = Math.max(6, Math.min(64, Math.round(data.curveSegments || 24)));
  const shapes = build2DShapesFromConvertible(data);

  // Build crisp 2D sketch contour outline from exact shape paths
  const outlineVerts: number[] = [];
  const pushCurveLoop = (pts: THREE.Vector2[]) => {
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i];
      const b = pts[(i + 1) % pts.length];
      outlineVerts.push(a.x, a.y, 0.006, b.x, b.y, 0.006);
    }
  };
  for (const sh of shapes) {
    const outerPts = sh.getPoints(segs);
    if (outerPts.length >= 2) pushCurveLoop(outerPts);
    for (const h of sh.holes) {
      const hp = h.getPoints(segs);
      if (hp.length >= 2) pushCurveLoop(hp);
    }
  }
  const outlineGeometry = new THREE.BufferGeometry();
  outlineGeometry.setAttribute('position', new THREE.Float32BufferAttribute(outlineVerts, 3));

  let geometry: THREE.BufferGeometry;

  if (!data.isConverted) {
    // 2D Editable Shape: flat ShapeGeometry with crisp outline overlay
    geometry = new THREE.ShapeGeometry(shapes, segs);
  } else if (data.convertMode === 'revolve') {
    // 3D Revolve / Lathe Mode
    const offset = Math.max(0, data.revolveOffset);
    const phi = THREE.MathUtils.degToRad(Math.max(15, Math.min(360, data.revolveAngleDeg)));
    const first = shapes[0];
    const pts2 = first ? first.getPoints(Math.min(40, segs)) : [];
    const lathePts = pts2.map((p) => new THREE.Vector2(Math.max(0.01, p.x + offset), p.y));
    if (lathePts.length >= 2) {
      lathePts.push(lathePts[0].clone());
      geometry = new THREE.LatheGeometry(lathePts, Math.max(12, Math.min(64, segs)), 0, phi);
    } else {
      geometry = new THREE.CylinderGeometry(0.5, 0.5, 1, 24);
    }
  } else {
    // 3D Extrude Mode (with optional bevel)
    const depth = Math.max(0.001, data.extrudeDepth);
    const bevelOn = data.bevelEnabled && data.bevelSize > 0.002 && data.bevelThickness > 0.002;
    const effBevelThickness = bevelOn
      ? Math.min(Math.max(0.001, data.bevelThickness), Math.max(0.001, depth * 0.45))
      : 0;
    const effBevelSize = bevelOn
      ? Math.min(Math.max(0.001, data.bevelSize), Math.max(0.001, depth * 0.45))
      : 0;
    geometry = new THREE.ExtrudeGeometry(shapes, {
      depth,
      steps: 1,
      curveSegments: segs,
      bevelEnabled: bevelOn,
      bevelThickness: effBevelThickness,
      bevelSize: effBevelSize,
      bevelSegments: bevelOn ? Math.max(1, Math.min(6, Math.round(data.bevelSegments))) : 1,
    });
  }

  // Orient geometry nicely:
  // 'ground' = flat on XZ plane, extruded upward (+Y)
  // 'upright' = standing vertically facing +Z
  if (data.orientation === 'ground') {
    if (!data.isConverted || data.convertMode !== 'revolve') {
      geometry.rotateX(-Math.PI / 2);
      outlineGeometry.rotateX(-Math.PI / 2);
    }
  }

  // Align pivot cleanly at center X/Z and bottom at Y=0
  geometry.computeBoundingBox();
  if (geometry.boundingBox && !geometry.boundingBox.isEmpty()) {
    const bb = geometry.boundingBox;
    const cx = (bb.min.x + bb.max.x) * 0.5;
    const cz = (bb.min.z + bb.max.z) * 0.5;
    const yShift = data.orientation === 'ground' && !data.isConverted ? -bb.min.y + 0.015 : -bb.min.y;
    geometry.translate(-cx, yShift, -cz);
    outlineGeometry.translate(-cx, yShift, -cz);
  }

  geometry.computeVertexNormals();
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  outlineGeometry.computeBoundingSphere();

  return { geometry, outlineGeometry };
}
