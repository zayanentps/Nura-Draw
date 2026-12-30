import * as fabric from 'fabric';
import { ensureObjectId, getObjectLabel } from './canvasHelpers';

export interface OriginalTextMetadata {
  text: string;
  fontFamily: string;
  fontSize: number;
  fontWeight: string;
  fontStyle: string;
  charSpacing: number;
  lineHeight: number;
  textAlign: string;
  fill: any;
  stroke: any;
  strokeWidth: number;
  centerX: number;
  centerY: number;
  angle: number;
  scaleX: number;
  scaleY: number;
  skewX: number;
  skewY: number;
  flipX: boolean;
  flipY: boolean;
  opacity: number;
}

interface Pt {
  x: number;
  y: number;
}

interface Seg {
  a: Pt;
  b: Pt;
  used: boolean;
}

const Q_SCALE = 100; // sub-pixel endpoint quantization for loop stitching
const ptKey = (p: Pt): string => `${Math.round(p.x * Q_SCALE)},${Math.round(p.y * Q_SCALE)}`;

/**
 * Perpendicular distance from point P to segment AB.
 */
function distToSeg(p: Pt, a: Pt, b: Pt): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lenSq = dx * dx + dy * dy;
  if (lenSq < 1e-12) return Math.hypot(p.x - a.x, p.y - a.y);
  let t = ((p.x - a.x) * dx + (p.y - a.y) * dy) / lenSq;
  if (t < 0) t = 0;
  else if (t > 1) t = 1;
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}

/**
 * Iterative Ramer-Douglas-Peucker polyline simplification (no stack overflow risk).
 */
function simplifyOpen(pts: Pt[], eps: number): Pt[] {
  const n = pts.length;
  if (n <= 2) return pts.slice();
  const keep = new Uint8Array(n);
  keep[0] = 1;
  keep[n - 1] = 1;
  const stack: Array<[number, number]> = [[0, n - 1]];
  while (stack.length > 0) {
    const [s, e] = stack.pop()!;
    let maxD = -1;
    let idx = -1;
    const a = pts[s];
    const b = pts[e];
    for (let i = s + 1; i < e; i++) {
      const d = distToSeg(pts[i], a, b);
      if (d > maxD) {
        maxD = d;
        idx = i;
      }
    }
    if (maxD > eps && idx > s) {
      keep[idx] = 1;
      stack.push([s, idx], [idx, e]);
    }
  }
  const out: Pt[] = [];
  for (let i = 0; i < n; i++) {
    if (keep[i]) out.push(pts[i]);
  }
  return out;
}

/**
 * Simplifies a closed polygon loop using RDP split at the two farthest vertices.
 */
function simplifyClosedLoop(pts: Pt[], eps: number): Pt[] {
  const n = pts.length;
  if (n <= 4) return pts.slice();
  let maxDist = -1;
  let splitIdx = 1;
  const p0 = pts[0];
  for (let i = 1; i < n; i++) {
    const d = Math.hypot(pts[i].x - p0.x, pts[i].y - p0.y);
    if (d > maxDist) {
      maxDist = d;
      splitIdx = i;
    }
  }
  const firstHalf = simplifyOpen(pts.slice(0, splitIdx + 1), eps);
  const secondHalf = simplifyOpen(pts.slice(splitIdx).concat([pts[0]]), eps);
  const merged = firstHalf.slice(0, -1).concat(secondHalf.slice(0, -1));
  // Drop near-duplicate adjacent points
  const clean: Pt[] = [];
  for (let i = 0; i < merged.length; i++) {
    const prev = clean[clean.length - 1];
    if (!prev || Math.hypot(merged[i].x - prev.x, merged[i].y - prev.y) > eps * 0.25) {
      clean.push(merged[i]);
    }
  }
  if (clean.length > 2 && Math.hypot(clean[0].x - clean[clean.length - 1].x, clean[0].y - clean[clean.length - 1].y) <= eps * 0.25) {
    clean.pop();
  }
  return clean;
}

/**
 * Extract sub-pixel contour loops from a grayscale alpha bitmap using Marching Squares.
 * Supports both outer glyph boundaries and inner counters/holes (O, A, B, D, e, 8...).
 */
function extractAlphaContours(alpha: Uint8Array, w: number, h: number, iso = 128): Pt[][] {
  const segs: Seg[] = [];

  const getA = (x: number, y: number): number => {
    if (x < 0 || y < 0 || x >= w || y >= h) return 0;
    return alpha[y * w + x];
  };

  const interp = (v0: number, v1: number): number => {
    const d = v1 - v0;
    if (Math.abs(d) < 1e-5) return 0.5;
    const t = (iso - v0) / d;
    return t < 0 ? 0 : t > 1 ? 1 : t;
  };

  // Sample grid expanded by 1px border so contours touching edges close cleanly
  for (let y = -1; y < h; y++) {
    for (let x = -1; x < w; x++) {
      const tl = getA(x, y);
      const tr = getA(x + 1, y);
      const br = getA(x + 1, y + 1);
      const bl = getA(x, y + 1);

      const code =
        (tl >= iso ? 8 : 0) |
        (tr >= iso ? 4 : 0) |
        (br >= iso ? 2 : 0) |
        (bl >= iso ? 1 : 0);
      if (code === 0 || code === 15) continue;

      const top: Pt = { x: x + interp(tl, tr), y };
      const right: Pt = { x: x + 1, y: y + interp(tr, br) };
      const bottom: Pt = { x: x + interp(bl, br), y: y + 1 };
      const left: Pt = { x, y: y + interp(tl, bl) };

      const push = (a: Pt, b: Pt) => {
        if (Math.hypot(a.x - b.x, a.y - b.y) > 1e-4) {
          segs.push({ a, b, used: false });
        }
      };

      switch (code) {
        case 1:
          push(left, bottom);
          break;
        case 2:
          push(bottom, right);
          break;
        case 3:
          push(left, right);
          break;
        case 4:
          push(right, top);
          break;
        case 5: {
          // Saddle: resolve using center average
          const avg = (tl + tr + br + bl) * 0.25;
          if (avg >= iso) {
            push(left, top);
            push(bottom, right);
          } else {
            push(left, bottom);
            push(right, top);
          }
          break;
        }
        case 6:
          push(bottom, top);
          break;
        case 7:
          push(left, top);
          break;
        case 8:
          push(top, left);
          break;
        case 9:
          push(top, bottom);
          break;
        case 10: {
          const avg = (tl + tr + br + bl) * 0.25;
          if (avg >= iso) {
            push(top, right);
            push(left, bottom);
          } else {
            push(top, left);
            push(bottom, right);
          }
          break;
        }
        case 11:
          push(top, right);
          break;
        case 12:
          push(right, left);
          break;
        case 13:
          push(right, bottom);
          break;
        case 14:
          push(bottom, left);
          break;
      }
    }
  }

  // Adjacency map from quantized point -> incident segment indices
  const adj = new Map<string, number[]>();
  const addAdj = (key: string, idx: number) => {
    let arr = adj.get(key);
    if (!arr) {
      arr = [];
      adj.set(key, arr);
    }
    arr.push(idx);
  };
  for (let i = 0; i < segs.length; i++) {
    addAdj(ptKey(segs[i].a), i);
    addAdj(ptKey(segs[i].b), i);
  }

  const loops: Pt[][] = [];
  for (let i = 0; i < segs.length; i++) {
    if (segs[i].used) continue;
    segs[i].used = true;
    const loop: Pt[] = [segs[i].a, segs[i].b];
    const startKey = ptKey(segs[i].a);
    let curPt = segs[i].b;
    let curKey = ptKey(curPt);

    let guard = segs.length + 4;
    while (curKey !== startKey && guard-- > 0) {
      const candidates = adj.get(curKey);
      if (!candidates) break;
      let nextIdx = -1;
      for (let c = 0; c < candidates.length; c++) {
        const si = candidates[c];
        if (!segs[si].used) {
          nextIdx = si;
          break;
        }
      }
      if (nextIdx === -1) break;
      const seg = segs[nextIdx];
      seg.used = true;
      const ka = ptKey(seg.a);
      const nextPt = ka === curKey ? seg.b : seg.a;
      curPt = nextPt;
      curKey = ptKey(curPt);
      if (curKey !== startKey) {
        loop.push(curPt);
      }
    }

    if (loop.length >= 3) {
      loops.push(loop);
    }
  }

  return loops;
}

/**
 * Signed polygon area (used to discard tiny speck artifacts).
 */
function polyArea(pts: Pt[]): number {
  let sum = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    sum += a.x * b.y - b.x * a.y;
  }
  return Math.abs(sum) * 0.5;
}

function fmt(n: number): string {
  return (Math.round(n * 100) / 100).toString();
}

/**
 * Converts a simplified closed loop into an SVG subpath string with crisp corners
 * on sharp angles and smooth cubic Beziers on rounded glyph arcs.
 */
function loopToSvgPath(pts: Pt[], invScale: number, offsetX: number, offsetY: number): string {
  const n = pts.length;
  if (n < 3) return '';

  const scaled = pts.map((p) => ({
    x: p.x * invScale + offsetX,
    y: p.y * invScale + offsetY,
  }));

  // Detect sharp corners where turn angle exceeds threshold (~36 deg)
  const cosThresh = Math.cos((36 * Math.PI) / 180);
  const isCorner: boolean[] = new Array(n).fill(false);

  for (let i = 0; i < n; i++) {
    const prev = scaled[(i - 1 + n) % n];
    const curr = scaled[i];
    const next = scaled[(i + 1) % n];
    const v1x = curr.x - prev.x;
    const v1y = curr.y - prev.y;
    const v2x = next.x - curr.x;
    const v2y = next.y - curr.y;
    const l1 = Math.hypot(v1x, v1y);
    const l2 = Math.hypot(v2x, v2y);
    if (l1 < 1e-4 || l2 < 1e-4) {
      isCorner[i] = true;
      continue;
    }
    const dot = (v1x * v2x + v1y * v2y) / (l1 * l2);
    if (dot < cosThresh) {
      isCorner[i] = true;
    }
  }

  let d = `M ${fmt(scaled[0].x)} ${fmt(scaled[0].y)}`;
  for (let i = 0; i < n; i++) {
    const p0 = scaled[(i - 1 + n) % n];
    const p1 = scaled[i];
    const p2 = scaled[(i + 1) % n];
    const p3 = scaled[(i + 2) % n];

    const segLen = Math.hypot(p2.x - p1.x, p2.y - p1.y);
    // Keep straight segments or corner-to-corner segments crisp lines
    if ((isCorner[i] && isCorner[(i + 1) % n]) || segLen > 24) {
      d += ` L ${fmt(p2.x)} ${fmt(p2.y)}`;
      continue;
    }

    // Catmull-Rom tangents flattened to zero on sharp corners
    const t1x = isCorner[i] ? (p2.x - p1.x) * 0.25 : (p2.x - p0.x) / 6;
    const t1y = isCorner[i] ? (p2.y - p1.y) * 0.25 : (p2.y - p0.y) / 6;
    const t2x = isCorner[(i + 1) % n] ? (p2.x - p1.x) * 0.25 : (p3.x - p1.x) / 6;
    const t2y = isCorner[(i + 1) % n] ? (p2.y - p1.y) * 0.25 : (p3.y - p1.y) / 6;

    d += ` C ${fmt(p1.x + t1x)} ${fmt(p1.y + t1y)} ${fmt(p2.x - t2x)} ${fmt(p2.y - t2y)} ${fmt(p2.x)} ${fmt(p2.y)}`;
  }
  d += ' Z';
  return d;
}

/**
 * Converts a Fabric text object (IText, Text, Textbox) or a Text-on-Path Group
 * into a single editable vector glyph-outline fabric.Path (`isCurve: true`, `fillRule: 'evenodd'`).
 * Preserves exact font styling, holes (O, A, B, e, 8...), position, rotation, scale, fill & stroke.
 */
export function convertTextObjectToCurves(obj: fabric.FabricObject): fabric.Path | null {
  if (!obj) return null;

  const isText = obj.type === 'i-text' || obj.type === 'text' || obj.type === 'textbox';
  const isTextPath = Boolean((obj as any).isTextOnPath || (obj as any).customType === 'text_on_path');
  if (!isText && !isTextPath) return null;

  const w = Math.max(8, obj.width || 100);
  const h = Math.max(8, obj.height || 40);
  const pad = Math.max(8, Math.min(28, Math.round(Math.max(w, h) * 0.08)));
  const srcW = w + pad * 2;
  const srcH = h + pad * 2;

  // High-res supersampling (target ~260px glyph height, max 1900px canvas dimension)
  const desiredScale = Math.min(6, Math.max(2.5, 220 / Math.max(20, h)));
  const maxDimScale = 1900 / Math.max(srcW, srcH);
  const ss = Math.max(1.25, Math.min(desiredScale, maxDimScale));

  const cw = Math.max(16, Math.ceil(srcW * ss));
  const ch = Math.max(16, Math.ceil(srcH * ss));

  const offscreen = document.createElement('canvas');
  offscreen.width = cw;
  offscreen.height = ch;
  const ctx = offscreen.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;

  ctx.clearRect(0, 0, cw, ch);
  ctx.save();
  ctx.scale(ss, ss);
  ctx.translate(srcW / 2, srcH / 2);

  // Render pure solid black silhouette (alpha channel encodes crisp anti-aliased glyph shapes)
  const renderObjectAlpha = (target: fabric.FabricObject) => {
    const prevFill = target.fill;
    const prevStroke = target.stroke;
    const prevStrokeWidth = target.strokeWidth;
    const prevShadow = target.shadow;
    const prevOpacity = target.opacity;
    const prevCache = target.objectCaching;
    const prevBg = (target as any).textBackgroundColor;
    const prevStyles = (target as any).styles;

    try {
      target.set({
        objectCaching: false,
        shadow: null,
        opacity: 1,
        stroke: null,
        strokeWidth: 0,
        fill: '#000000',
      });
      if ('textBackgroundColor' in target) {
        (target as any).textBackgroundColor = '';
      }
      // Temporarily strip per-character fill overrides so light-colored characters remain solid alpha
      if (prevStyles && typeof prevStyles === 'object') {
        const clonedStyles: Record<string, Record<string, any>> = {};
        for (const row of Object.keys(prevStyles)) {
          clonedStyles[row] = {};
          for (const col of Object.keys(prevStyles[row] || {})) {
            const st = { ...prevStyles[row][col] };
            delete st.fill;
            delete st.textBackgroundColor;
            clonedStyles[row][col] = st;
          }
        }
        (target as any).styles = clonedStyles;
      }

      if (typeof (target as any)._render === 'function') {
        (target as any)._render(ctx);
      } else {
        target.render(ctx);
      }
    } finally {
      target.set({
        objectCaching: prevCache,
        shadow: prevShadow,
        opacity: prevOpacity,
        stroke: prevStroke,
        strokeWidth: prevStrokeWidth,
        fill: prevFill,
      });
      if ('textBackgroundColor' in target) {
        (target as any).textBackgroundColor = prevBg;
      }
      if (prevStyles && typeof prevStyles === 'object') {
        (target as any).styles = prevStyles;
      }
    }
  };

  if (isTextPath && obj.type === 'group') {
    const grp = obj as fabric.Group;
    const children = grp.getObjects ? grp.getObjects() : [];
    for (const child of children) {
      ctx.save();
      const left = Number(child.left) || 0;
      const top = Number(child.top) || 0;
      const angleRad = ((Number(child.angle) || 0) * Math.PI) / 180;
      const sx = Number(child.scaleX) || 1;
      const sy = Number(child.scaleY) || 1;
      ctx.translate(left, top);
      ctx.rotate(angleRad);
      ctx.scale(sx, sy);
      renderObjectAlpha(child);
      ctx.restore();
    }
  } else {
    renderObjectAlpha(obj);
  }

  ctx.restore();

  const imgData = ctx.getImageData(0, 0, cw, ch).data;
  const alpha = new Uint8Array(cw * ch);
  let hasInk = false;
  for (let i = 0; i < cw * ch; i++) {
    const a = imgData[i * 4 + 3];
    alpha[i] = a;
    if (a >= 128) hasInk = true;
  }
  if (!hasInk) return null;

  const rawLoops = extractAlphaContours(alpha, cw, ch, 128);
  if (rawLoops.length === 0) return null;

  const eps = Math.max(0.55, Math.min(1.15, ss * 0.24));
  const minArea = Math.max(6, ss * ss * 1.5);
  const invScale = 1 / ss;
  const subpaths: string[] = [];

  for (const raw of rawLoops) {
    if (polyArea(raw) < minArea) continue;
    const simp = simplifyClosedLoop(raw, eps);
    if (simp.length < 3) continue;
    const subD = loopToSvgPath(simp, invScale, -pad, -pad);
    if (subD) subpaths.push(subD);
  }

  if (subpaths.length === 0) return null;

  // Inherit fill cleanly (for textOnPath group, grab original fill from metadata)
  const metaFill = isTextPath ? (obj as any).textOnPathData?.fill : undefined;
  const metaStroke = isTextPath ? (obj as any).textOnPathData?.stroke : undefined;
  const metaStrokeWidth = isTextPath ? Number((obj as any).textOnPathData?.strokeWidth) || 0 : undefined;

  const resolvedFill =
    (typeof obj.fill === 'string' && obj.fill && obj.fill !== 'transparent'
      ? obj.fill
      : undefined) ||
    (typeof metaFill === 'string' && metaFill && metaFill !== 'transparent'
      ? metaFill
      : undefined) ||
    (obj.fill && typeof obj.fill !== 'string' ? obj.fill : '#111827');

  const resolvedStroke =
    metaStroke && metaStroke !== 'transparent' && (metaStrokeWidth || 0) > 0
      ? metaStroke
      : obj.stroke;
  const resolvedStrokeWidth =
    metaStrokeWidth !== undefined && metaStrokeWidth > 0
      ? metaStrokeWidth
      : obj.strokeWidth;

  const center = obj.getCenterPoint();
  const pathObj = new fabric.Path(subpaths.join(' '), {
    angle: obj.angle,
    scaleX: obj.scaleX,
    scaleY: obj.scaleY,
    skewX: obj.skewX,
    skewY: obj.skewY,
    flipX: obj.flipX,
    flipY: obj.flipY,
    fill: resolvedFill,
    fillRule: 'evenodd',
    stroke: resolvedStroke,
    strokeWidth: resolvedStrokeWidth,
    strokeDashArray: obj.strokeDashArray ? [...obj.strokeDashArray] : undefined,
    strokeUniform: true,
    opacity: obj.opacity,
    shadow: obj.shadow,
    originX: 'center',
    originY: 'center',
    objectCaching: false,
  });

  // Preserve exact visual position of tight glyph ink inside the source line box
  const rawLeft = Number((pathObj as any).pathOffset?.x ?? w / 2);
  const rawTop = Number((pathObj as any).pathOffset?.y ?? h / 2);
  const dxLocal = rawLeft - w / 2;
  const dyLocal = rawTop - h / 2;
  const sx = (obj.scaleX || 1) * (obj.flipX ? -1 : 1);
  const sy = (obj.scaleY || 1) * (obj.flipY ? -1 : 1);
  const rad = ((obj.angle || 0) * Math.PI) / 180;
  const cosA = Math.cos(rad);
  const sinA = Math.sin(rad);
  const shiftX = dxLocal * sx * cosA - dyLocal * sy * sinA;
  const shiftY = dxLocal * sx * sinA + dyLocal * sy * cosA;

  pathObj.setPositionByOrigin(
    new fabric.Point(center.x + shiftX, center.y + shiftY),
    'center',
    'center'
  );
  pathObj.setCoords();
  (pathObj as any).isCurve = true;
  (pathObj as any).nodeTypes = {};

  // Preserve original text metadata so the user can always restore editable IText
  const metaText = isTextPath
    ? String((obj as any).textOnPathData?.text || '')
    : String((obj as any).text || '');
  if (metaText) {
    const srcMeta: OriginalTextMetadata = {
      text: metaText,
      fontFamily: String(
        (isTextPath ? (obj as any).textOnPathData?.fontFamily : (obj as any).fontFamily) || 'Arial'
      ),
      fontSize: Number(
        (isTextPath ? (obj as any).textOnPathData?.fontSize : (obj as any).fontSize) || 28
      ),
      fontWeight: String(
        (isTextPath ? (obj as any).textOnPathData?.fontWeight : (obj as any).fontWeight) || 'normal'
      ),
      fontStyle: String(
        (isTextPath ? (obj as any).textOnPathData?.fontStyle : (obj as any).fontStyle) || 'normal'
      ),
      charSpacing: Number(
        (isTextPath ? (obj as any).textOnPathData?.charSpacing : (obj as any).charSpacing) || 0
      ),
      lineHeight: Number((obj as any).lineHeight || 1.16),
      textAlign: String((obj as any).textAlign || 'left'),
      fill: resolvedFill,
      stroke: resolvedStroke || null,
      strokeWidth: Number(resolvedStrokeWidth) || 0,
      centerX: center.x,
      centerY: center.y,
      angle: Number(obj.angle) || 0,
      scaleX: Number(obj.scaleX) || 1,
      scaleY: Number(obj.scaleY) || 1,
      skewX: Number(obj.skewX) || 0,
      skewY: Number(obj.skewY) || 0,
      flipX: Boolean(obj.flipX),
      flipY: Boolean(obj.flipY),
      opacity: obj.opacity !== undefined ? Number(obj.opacity) : 1,
    };
    (pathObj as any).originalTextData = srcMeta;
  }

  ensureObjectId(pathObj, `${getObjectLabel(obj)} (Curves)`);
  return pathObj;
}

/**
 * Turns a non-editable text object (static fabric.Text, curved text-on-path group,
 * or a curve converted from text with originalTextData) into live editable fabric.IText.
 */
export function convertToEditableText(obj: fabric.FabricObject | null | undefined): fabric.IText | null {
  if (!obj) return null;

  // 1. Static non-editable fabric.Text or Textbox -> live IText
  if (obj.type === 'text' || obj.type === 'textbox') {
    const center = obj.getCenterPoint();
    const itext = new fabric.IText(String((obj as any).text || ''), {
      fontFamily: (obj as any).fontFamily || 'Arial',
      fontSize: Number((obj as any).fontSize) || 28,
      fontWeight: ((obj as any).fontWeight as any) || 'normal',
      fontStyle: ((obj as any).fontStyle as any) || 'normal',
      charSpacing: Number((obj as any).charSpacing) || 0,
      lineHeight: Number((obj as any).lineHeight) || 1.16,
      textAlign: ((obj as any).textAlign as any) || 'left',
      underline: Boolean((obj as any).underline),
      linethrough: Boolean((obj as any).linethrough),
      fill: obj.fill || '#111827',
      stroke: obj.stroke || undefined,
      strokeWidth: Number(obj.strokeWidth) || 0,
      angle: Number(obj.angle) || 0,
      scaleX: Number(obj.scaleX) || 1,
      scaleY: Number(obj.scaleY) || 1,
      skewX: Number(obj.skewX) || 0,
      skewY: Number(obj.skewY) || 0,
      flipX: Boolean(obj.flipX),
      flipY: Boolean(obj.flipY),
      opacity: obj.opacity !== undefined ? Number(obj.opacity) : 1,
      originX: 'center',
      originY: 'center',
      objectCaching: false,
    });
    itext.setPositionByOrigin(center, 'center', 'center');
    itext.setCoords();
    ensureObjectId(itext, 'Editable Text');
    return itext;
  }

  // 2. Curve Path converted from text (has originalTextData) -> restore live IText
  const orig = (obj as any).originalTextData as OriginalTextMetadata | undefined;
  if (orig && typeof orig.text === 'string' && orig.text.length > 0) {
    const center = obj.getCenterPoint();
    const itext = new fabric.IText(orig.text, {
      fontFamily: orig.fontFamily || 'Arial',
      fontSize: Number(orig.fontSize) || 28,
      fontWeight: (orig.fontWeight as any) || 'normal',
      fontStyle: (orig.fontStyle as any) || 'normal',
      charSpacing: Number(orig.charSpacing) || 0,
      lineHeight: Number(orig.lineHeight) || 1.16,
      textAlign: (orig.textAlign as any) || 'left',
      fill: orig.fill || '#111827',
      stroke: orig.strokeWidth > 0 && orig.stroke ? orig.stroke : undefined,
      strokeWidth: Number(orig.strokeWidth) || 0,
      angle: Number(obj.angle ?? orig.angle) || 0,
      scaleX: Number(obj.scaleX ?? orig.scaleX) || 1,
      scaleY: Number(obj.scaleY ?? orig.scaleY) || 1,
      skewX: Number(obj.skewX ?? orig.skewX) || 0,
      skewY: Number(obj.skewY ?? orig.skewY) || 0,
      flipX: Boolean(obj.flipX),
      flipY: Boolean(obj.flipY),
      opacity: obj.opacity !== undefined ? Number(obj.opacity) : 1,
      originX: 'center',
      originY: 'center',
      objectCaching: false,
    });
    itext.setPositionByOrigin(center, 'center', 'center');
    itext.setCoords();
    ensureObjectId(itext, 'Editable Text');
    return itext;
  }

  // 3. Curved Text-on-Path Group -> restore live IText
  if ((obj as any).isTextOnPath && (obj as any).textOnPathData?.text) {
    const data = (obj as any).textOnPathData;
    const center = obj.getCenterPoint();
    const itext = new fabric.IText(String(data.text), {
      fontFamily: data.fontFamily || 'Arial',
      fontSize: Number(data.fontSize) || 28,
      fontWeight: (data.fontWeight as any) || 'normal',
      fontStyle: (data.fontStyle as any) || 'normal',
      charSpacing: Number(data.charSpacing) || 0,
      fill: data.fill || '#111827',
      stroke: data.strokeWidth > 0 && data.stroke !== 'transparent' ? data.stroke : undefined,
      strokeWidth: Number(data.strokeWidth) || 0,
      originX: 'center',
      originY: 'center',
      objectCaching: false,
    });
    itext.setPositionByOrigin(center, 'center', 'center');
    itext.setCoords();
    ensureObjectId(itext, 'Editable Text');
    return itext;
  }

  return null;
}
