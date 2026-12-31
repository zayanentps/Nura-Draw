import * as fabric from 'fabric';
import { disableObjectCaching, ensureObjectId } from './canvasHelpers';
import { applyVectorRotate3D, isPureVectorWarpTarget } from './vectorEffectWarp';

export interface Rotate3DParams {
  enabled: boolean;
  vertical: number; // -180..180 deg (X-axis tilt)
  horizontal: number; // -180..180 deg (Y-axis yaw)
  bestFit: boolean;
}

export interface Point2D {
  x: number;
  y: number;
}

export interface Point3D {
  x: number;
  y: number;
  z: number;
}

export const DEFAULT_ROTATE3D_PARAMS: Rotate3DParams = {
  enabled: true,
  vertical: 0,
  horizontal: 0,
  bestFit: true,
};

export interface Rotate3DPreset {
  id: string;
  label: string;
  params: Rotate3DParams;
}

export const ROTATE3D_PRESETS: Rotate3DPreset[] = [
  { id: 'reset', label: 'Flat (Reset)', params: { enabled: true, vertical: 0, horizontal: 0, bestFit: true } },
  { id: 'tilt_back', label: 'Tilt Back', params: { enabled: true, vertical: 35, horizontal: 0, bestFit: true } },
  { id: 'tilt_forward', label: 'Tilt Forward', params: { enabled: true, vertical: -35, horizontal: 0, bestFit: true } },
  { id: 'turn_left', label: 'Turn Left', params: { enabled: true, vertical: 0, horizontal: 35, bestFit: true } },
  { id: 'turn_right', label: 'Turn Right', params: { enabled: true, vertical: 0, horizontal: -35, bestFit: true } },
  { id: 'iso_card', label: 'Perspective Card', params: { enabled: true, vertical: 22, horizontal: -28, bestFit: true } },
  { id: 'dramatic_floor', label: 'Floor Plane', params: { enabled: true, vertical: 58, horizontal: 18, bestFit: true } },
];

const sourceCanvasCache = new Map<string, HTMLCanvasElement>();
const inFlightConversion = new WeakMap<fabric.FabricObject, Promise<fabric.FabricObject>>();

export function clampRotate3DAngle(deg: number): number {
  if (!Number.isFinite(deg)) return 0;
  let n = Math.round(deg);
  while (n > 180) n -= 360;
  while (n < -180) n += 360;
  return n;
}

export function sanitizeRotate3DParams(raw?: Partial<Rotate3DParams> | null): Rotate3DParams {
  const vRaw = Number(raw?.vertical);
  const hRaw = Number(raw?.horizontal);
  return {
    enabled: raw?.enabled !== undefined ? Boolean(raw.enabled) : DEFAULT_ROTATE3D_PARAMS.enabled,
    vertical: Number.isFinite(vRaw)
      ? Math.max(-180, Math.min(180, Math.round(vRaw)))
      : DEFAULT_ROTATE3D_PARAMS.vertical,
    horizontal: Number.isFinite(hRaw)
      ? Math.max(-180, Math.min(180, Math.round(hRaw)))
      : DEFAULT_ROTATE3D_PARAMS.horizontal,
    bestFit: raw?.bestFit !== undefined ? Boolean(raw.bestFit) : DEFAULT_ROTATE3D_PARAMS.bestFit,
  };
}

/**
 * Shared 3D rotation used by BOTH the interactive cube widget and the canvas
 * perspective warp so the preview cube orientation matches the rendered output.
 * Screen convention: +x right, +y down, +z toward viewer.
 */
export function rotate3DPoint(
  x: number,
  y: number,
  z: number,
  verticalDeg: number,
  horizontalDeg: number
): Point3D {
  const hRad = (horizontalDeg * Math.PI) / 180;
  const vRad = (verticalDeg * Math.PI) / 180;
  const cosH = Math.cos(hRad);
  const sinH = Math.sin(hRad);
  const cosV = Math.cos(vRad);
  const sinV = Math.sin(vRad);

  // Horizontal yaw (around Y axis)
  const x1 = x * cosH + z * sinH;
  const z1 = -x * sinH + z * cosH;

  // Vertical pitch (around X axis)
  const y2 = y * cosV - z1 * sinV;
  const z2 = y * sinV + z1 * cosV;

  return { x: x1, y: y2, z: z2 };
}

export function project3DPoint(p: Point3D, cameraDist: number): Point2D {
  const safeDenom = Math.max(cameraDist * 0.14, cameraDist - p.z);
  const scale = cameraDist / safeDenom;
  return { x: p.x * scale, y: p.y * scale };
}

export interface ProjectedQuadResult {
  corners: [Point2D, Point2D, Point2D, Point2D]; // TL, TR, BR, BL in output canvas pixels
  bbox: { minX: number; minY: number; maxX: number; maxY: number; width: number; height: number };
  scale: number;
  degenerate: boolean;
}

/**
 * Projects the source rectangle (w x h) under 3D Rotate parameters and computes
 * destination corner coordinates in output canvas pixel space (also w x h).
 */
export function projectRotate3DQuad(
  w: number,
  h: number,
  rawParams: Partial<Rotate3DParams>
): ProjectedQuadResult {
  const params = sanitizeRotate3DParams(rawParams);
  const hw = w / 2;
  const hh = h / 2;
  const cameraDist = Math.max(w, h, 1) * 2.2;

  const src3D: [Point3D, Point3D, Point3D, Point3D] = [
    { x: -hw, y: -hh, z: 0 },
    { x: hw, y: -hh, z: 0 },
    { x: hw, y: hh, z: 0 },
    { x: -hw, y: hh, z: 0 },
  ];

  const projected = src3D.map((pt) =>
    project3DPoint(rotate3DPoint(pt.x, pt.y, pt.z, params.vertical, params.horizontal), cameraDist)
  ) as [Point2D, Point2D, Point2D, Point2D];

  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const pt of projected) {
    if (pt.x < minX) minX = pt.x;
    if (pt.x > maxX) maxX = pt.x;
    if (pt.y < minY) minY = pt.y;
    if (pt.y > maxY) maxY = pt.y;
  }

  const quadW = Math.max(0, maxX - minX);
  const quadH = Math.max(0, maxY - minY);
  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;

  // Signed area check for edge-on degeneracy
  let signedArea = 0;
  for (let i = 0; i < 4; i++) {
    const a = projected[i];
    const b = projected[(i + 1) % 4];
    signedArea += a.x * b.y - b.x * a.y;
  }
  const absArea = Math.abs(signedArea) * 0.5;
  const degenerate = absArea < 1.5 || quadW < 0.5 || quadH < 0.5;

  let scale = 1;
  let offsetX = hw;
  let offsetY = hh;
  if (params.bestFit && !degenerate) {
    const targetW = Math.max(1, w - 2);
    const targetH = Math.max(1, h - 2);
    scale = Math.min(targetW / Math.max(1, quadW), targetH / Math.max(1, quadH));
    offsetX = hw - cx * scale;
    offsetY = hh - cy * scale;
  }

  const corners = projected.map((pt) => ({
    x: pt.x * scale + offsetX,
    y: pt.y * scale + offsetY,
  })) as [Point2D, Point2D, Point2D, Point2D];

  let outMinX = Infinity;
  let outMaxX = -Infinity;
  let outMinY = Infinity;
  let outMaxY = -Infinity;
  for (const pt of corners) {
    if (pt.x < outMinX) outMinX = pt.x;
    if (pt.x > outMaxX) outMaxX = pt.x;
    if (pt.y < outMinY) outMinY = pt.y;
    if (pt.y > outMaxY) outMaxY = pt.y;
  }

  return {
    corners,
    bbox: {
      minX: outMinX,
      minY: outMinY,
      maxX: outMaxX,
      maxY: outMaxY,
      width: Math.max(0, outMaxX - outMinX),
      height: Math.max(0, outMaxY - outMinY),
    },
    scale,
    degenerate,
  };
}

/**
 * Computes exact 3x3 homography matrix H (with h22 = 1) mapping src[i] -> dst[i].
 * Returns 9-element row-major array [h0..h8], or null if singular.
 */
export function computeHomography(
  src: [Point2D, Point2D, Point2D, Point2D],
  dst: [Point2D, Point2D, Point2D, Point2D]
): number[] | null {
  // Build 8x9 augmented matrix for A * h = b
  const A: number[][] = [];
  for (let i = 0; i < 4; i++) {
    const sx = src[i].x;
    const sy = src[i].y;
    const dx = dst[i].x;
    const dy = dst[i].y;
    A.push([sx, sy, 1, 0, 0, 0, -dx * sx, -dx * sy, dx]);
    A.push([0, 0, 0, sx, sy, 1, -dy * sx, -dy * sy, dy]);
  }

  // Gaussian elimination with partial pivoting
  const n = 8;
  for (let col = 0; col < n; col++) {
    let pivotRow = col;
    let maxVal = Math.abs(A[col][col]);
    for (let r = col + 1; r < n; r++) {
      const val = Math.abs(A[r][col]);
      if (val > maxVal) {
        maxVal = val;
        pivotRow = r;
      }
    }
    if (maxVal < 1e-10) return null;
    if (pivotRow !== col) {
      const tmp = A[col];
      A[col] = A[pivotRow];
      A[pivotRow] = tmp;
    }

    const pivot = A[col][col];
    for (let c = col; c <= n; c++) {
      A[col][c] /= pivot;
    }
    for (let r = 0; r < n; r++) {
      if (r === col) continue;
      const factor = A[r][col];
      if (factor === 0) continue;
      for (let c = col; c <= n; c++) {
        A[r][c] -= factor * A[col][c];
      }
    }
  }

  return [A[0][8], A[1][8], A[2][8], A[3][8], A[4][8], A[5][8], A[6][8], A[7][8], 1];
}

export function applyHomography(H: number[], x: number, y: number): Point2D {
  const denom = H[6] * x + H[7] * y + H[8];
  if (Math.abs(denom) < 1e-12) return { x: NaN, y: NaN };
  return {
    x: (H[0] * x + H[1] * y + H[2]) / denom,
    y: (H[3] * x + H[4] * y + H[5]) / denom,
  };
}

export function applyRotate3DToCanvas(
  srcCanvas: HTMLCanvasElement,
  rawParams: Partial<Rotate3DParams>
): HTMLCanvasElement {
  const params = sanitizeRotate3DParams(rawParams);
  const w = Math.max(1, srcCanvas.width);
  const h = Math.max(1, srcCanvas.height);
  const out = document.createElement('canvas');
  out.width = w;
  out.height = h;
  const ctx = out.getContext('2d');
  if (!ctx) return out;

  // Identity / disabled shortcut
  if (!params.enabled || (params.vertical === 0 && params.horizontal === 0)) {
    ctx.drawImage(srcCanvas, 0, 0);
    return out;
  }

  const quad = projectRotate3DQuad(w, h, params);
  if (quad.degenerate) {
    // Edge-on projection: draw nothing (clean empty plane at 90°)
    return out;
  }

  const srcCorners: [Point2D, Point2D, Point2D, Point2D] = [
    { x: 0, y: 0 },
    { x: w - 1, y: 0 },
    { x: w - 1, y: h - 1 },
    { x: 0, y: h - 1 },
  ];

  // Solve inverse homography: destination (dx, dy) -> source (sx, sy)
  const Hinv = computeHomography(quad.corners, srcCorners);
  if (!Hinv) {
    ctx.drawImage(srcCanvas, 0, 0);
    return out;
  }

  const srcCtx = srcCanvas.getContext('2d');
  if (!srcCtx) return out;
  const srcImg = srcCtx.getImageData(0, 0, w, h);
  const sd = srcImg.data;
  const outImg = ctx.createImageData(w, h);
  const od = outImg.data;

  const h0 = Hinv[0];
  const h1 = Hinv[1];
  const h2 = Hinv[2];
  const h3 = Hinv[3];
  const h4 = Hinv[4];
  const h5 = Hinv[5];
  const h6 = Hinv[6];
  const h7 = Hinv[7];
  const h8 = Hinv[8];

  const minX = Math.max(0, Math.floor(quad.bbox.minX) - 2);
  const maxX = Math.min(w - 1, Math.ceil(quad.bbox.maxX) + 2);
  const minY = Math.max(0, Math.floor(quad.bbox.minY) - 2);
  const maxY = Math.min(h - 1, Math.ceil(quad.bbox.maxY) + 2);

  const wMax = w - 1;
  const hMax = h - 1;

  for (let y = minY; y <= maxY; y++) {
    let rowBaseX = h0 * minX + h1 * y + h2;
    let rowBaseY = h3 * minX + h4 * y + h5;
    let rowBaseW = h6 * minX + h7 * y + h8;
    let di = (y * w + minX) * 4;

    for (let x = minX; x <= maxX; x++, di += 4) {
      const denom = rowBaseW;
      rowBaseW += h6;
      const numX = rowBaseX;
      rowBaseX += h0;
      const numY = rowBaseY;
      rowBaseY += h3;

      if (Math.abs(denom) < 1e-8) continue;
      const sx = numX / denom;
      const sy = numY / denom;

      // Smooth 1px edge anti-aliasing around source bounds
      if (sx < -0.5 || sx > wMax + 0.5 || sy < -0.5 || sy > hMax + 0.5) continue;

      let edgeCov = 1;
      if (sx < 0) edgeCov *= 1 + sx * 2;
      else if (sx > wMax) edgeCov *= 1 - (sx - wMax) * 2;
      if (sy < 0) edgeCov *= 1 + sy * 2;
      else if (sy > hMax) edgeCov *= 1 - (sy - hMax) * 2;
      if (edgeCov <= 0) continue;

      const csx = sx < 0 ? 0 : sx > wMax ? wMax : sx;
      const csy = sy < 0 ? 0 : sy > hMax ? hMax : sy;

      const x0 = Math.floor(csx);
      const y0 = Math.floor(csy);
      const x1 = x0 < wMax ? x0 + 1 : wMax;
      const y1 = y0 < hMax ? y0 + 1 : hMax;
      const fx = csx - x0;
      const fy = csy - y0;

      const i00 = (y0 * w + x0) * 4;
      const i10 = (y0 * w + x1) * 4;
      const i01 = (y1 * w + x0) * 4;
      const i11 = (y1 * w + x1) * 4;

      const w00 = (1 - fx) * (1 - fy);
      const w10 = fx * (1 - fy);
      const w01 = (1 - fx) * fy;
      const w11 = fx * fy;

      const a00 = sd[i00 + 3];
      const a10 = sd[i10 + 3];
      const a01 = sd[i01 + 3];
      const a11 = sd[i11 + 3];

      const alphaSum = a00 * w00 + a10 * w10 + a01 * w01 + a11 * w11;
      if (alphaSum <= 0.01) continue;

      // Premultiplied bilinear interpolation to avoid dark fringes along transparent edges
      const rSum = sd[i00] * a00 * w00 + sd[i10] * a10 * w10 + sd[i01] * a01 * w01 + sd[i11] * a11 * w11;
      const gSum = sd[i00 + 1] * a00 * w00 + sd[i10 + 1] * a10 * w10 + sd[i01 + 1] * a01 * w01 + sd[i11 + 1] * a11 * w11;
      const bSum = sd[i00 + 2] * a00 * w00 + sd[i10 + 2] * a10 * w10 + sd[i01 + 2] * a01 * w01 + sd[i11 + 2] * a11 * w11;

      od[di] = Math.min(255, Math.round(rSum / alphaSum));
      od[di + 1] = Math.min(255, Math.round(gSum / alphaSum));
      od[di + 2] = Math.min(255, Math.round(bSum / alphaSum));
      od[di + 3] = Math.min(255, Math.round(alphaSum * edgeCov));
    }
  }

  ctx.putImageData(outImg, 0, 0);
  return out;
}

export function extractTargetRotate3DForUi(target: fabric.FabricObject | null): {
  hasRotate3D: boolean;
  params: Rotate3DParams;
} {
  if (!target) {
    return { hasRotate3D: false, params: { ...DEFAULT_ROTATE3D_PARAMS } };
  }
  const cfg = (target as any).rotate3dConfig as Partial<Rotate3DParams> | undefined;
  if (!cfg) {
    return { hasRotate3D: false, params: { ...DEFAULT_ROTATE3D_PARAMS } };
  }
  return {
    hasRotate3D: true,
    params: sanitizeRotate3DParams(cfg),
  };
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = (err) => reject(err);
    img.src = src;
  });
}

async function getSourceCanvasForTarget(
  target: fabric.FabricObject
): Promise<{ sourceId: string; sourceDataUrl: string; srcCanvas: HTMLCanvasElement }> {
  const anyObj = target as any;
  let sourceId = typeof anyObj.rotate3dSourceId === 'string' ? anyObj.rotate3dSourceId : '';
  let sourceDataUrl =
    typeof anyObj.rotate3dSourceDataUrl === 'string' ? anyObj.rotate3dSourceDataUrl : '';

  if (sourceId && sourceCanvasCache.has(sourceId)) {
    return {
      sourceId,
      sourceDataUrl,
      srcCanvas: sourceCanvasCache.get(sourceId)!,
    };
  }

  if (!sourceDataUrl) {
    sourceDataUrl = target.toDataURL({
      format: 'png',
      multiplier: 2,
      withoutShadow: true,
      enableRetinaScaling: true,
    });
  }

  if (!sourceId) {
    sourceId = `r3d_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  }

  const img = await loadImageElement(sourceDataUrl);
  const c = document.createElement('canvas');
  c.width = Math.max(1, img.width);
  c.height = Math.max(1, img.height);
  const cx = c.getContext('2d')!;
  cx.drawImage(img, 0, 0);
  sourceCanvasCache.set(sourceId, c);

  return { sourceId, sourceDataUrl, srcCanvas: c };
}

export async function applyRotate3DParamsToTarget(
  canvas: fabric.Canvas,
  target: fabric.FabricObject,
  rawParams: Partial<Rotate3DParams>
): Promise<fabric.FabricObject> {
  const params = sanitizeRotate3DParams(rawParams);
  if (isPureVectorWarpTarget(target)) {
    return applyVectorRotate3D(canvas, target, params);
  }
  const existingFlight = inFlightConversion.get(target);
  if (existingFlight) {
    const resolved = await existingFlight;
    return applyRotate3DParamsToTarget(canvas, resolved, params);
  }

  const anyTarget = target as any;

  // Update existing 3D-rotated FabricImage in place for zero flicker
  if (target.type === 'image' && anyTarget.rotate3dSourceDataUrl) {
    const { sourceId, sourceDataUrl, srcCanvas } = await getSourceCanvasForTarget(target);
    const outCanvas = applyRotate3DToCanvas(srcCanvas, params);
    const imgTarget = target as fabric.FabricImage;
    imgTarget.setElement(outCanvas);
    imgTarget.set({
      dirty: true,
      objectCaching: false,
    });
    anyTarget.rotate3dSourceId = sourceId;
    anyTarget.rotate3dSourceDataUrl = sourceDataUrl;
    anyTarget.rotate3dConfig = { ...params };
    anyTarget.hasEffects = Boolean(params.enabled || anyTarget.embossConfig?.enabled);
    imgTarget.setCoords();
    canvas.requestRenderAll();
    return imgTarget;
  }

  const conversionPromise = (async (): Promise<fabric.FabricObject> => {
    let preRotate3DObjectJson: any = null;
    if (target.type !== 'activeselection') {
      try {
        preRotate3DObjectJson = target.toObject([
          'id',
          'name',
          'customType',
          'isCurve',
          'nodeTypes',
          'embossConfig',
          'embossSourceId',
          'embossSourceDataUrl',
          'preEmbossObjectJson',
        ]);
      } catch {
        preRotate3DObjectJson = null;
      }
    }

    const bound = target.getBoundingRect();
    const { sourceId, sourceDataUrl, srcCanvas } = await getSourceCanvasForTarget(target);
    const outCanvas = applyRotate3DToCanvas(srcCanvas, params);

    const origIndex =
      target.type === 'activeselection'
        ? Math.max(0, canvas.getObjects().indexOf((target as fabric.ActiveSelection).getObjects()[0]))
        : Math.max(0, canvas.getObjects().indexOf(target));

    const origId = anyTarget.id;
    const origName = anyTarget.name || '3D Rotated Object';

    const imgObj = new fabric.FabricImage(outCanvas, {
      left: bound.left,
      top: bound.top,
      scaleX: bound.width / Math.max(1, outCanvas.width),
      scaleY: bound.height / Math.max(1, outCanvas.height),
      originX: 'left',
      originY: 'top',
      objectCaching: false,
    });

    const anyNew = imgObj as any;
    anyNew.rotate3dSourceId = sourceId;
    anyNew.rotate3dSourceDataUrl = sourceDataUrl;
    anyNew.rotate3dConfig = { ...params };
    anyNew.preRotate3DObjectJson = preRotate3DObjectJson;
    anyNew.hasEffects = params.enabled;
    if (origId) anyNew.id = origId;
    anyNew.name = origName.includes('3D Rotate') ? origName : `${origName} (3D Rotate)`;
    ensureObjectId(imgObj, anyNew.name);
    disableObjectCaching(imgObj);

    if (target.type === 'activeselection') {
      const items = [...(target as fabric.ActiveSelection).getObjects()];
      canvas.discardActiveObject();
      items.forEach((o) => canvas.remove(o));
    } else {
      canvas.discardActiveObject();
      canvas.remove(target);
    }

    canvas.add(imgObj);
    if (typeof canvas.moveObjectTo === 'function') {
      canvas.moveObjectTo(imgObj, Math.min(origIndex, Math.max(0, canvas.getObjects().length - 1)));
    }
    canvas.setActiveObject(imgObj);
    imgObj.setCoords();
    canvas.requestRenderAll();
    return imgObj;
  })();

  inFlightConversion.set(target, conversionPromise);
  try {
    return await conversionPromise;
  } finally {
    inFlightConversion.delete(target);
  }
}

export async function removeRotate3DFromTarget(
  canvas: fabric.Canvas,
  target: fabric.FabricObject
): Promise<fabric.FabricObject> {
  const anyTarget = target as any;
  if (!anyTarget.rotate3dConfig && !anyTarget.rotate3dSourceDataUrl) {
    return target;
  }

  const origIndex = Math.max(0, canvas.getObjects().indexOf(target));
  const curBound = target.getBoundingRect();

  if (anyTarget.preRotate3DObjectJson) {
    try {
      const restoredList = await fabric.util.enlivenObjects([anyTarget.preRotate3DObjectJson]);
      const restored = restoredList[0] as fabric.FabricObject | undefined;
      if (restored) {
        const prevBound = restored.getBoundingRect();
        if (prevBound.width > 1 && prevBound.height > 1) {
          const curCenter = new fabric.Point(
            curBound.left + curBound.width / 2,
            curBound.top + curBound.height / 2
          );
          restored.setPositionByOrigin(curCenter, 'center', 'center');
        }
        disableObjectCaching(restored);
        canvas.discardActiveObject();
        canvas.remove(target);
        canvas.add(restored);
        if (typeof canvas.moveObjectTo === 'function') {
          canvas.moveObjectTo(
            restored,
            Math.min(origIndex, Math.max(0, canvas.getObjects().length - 1))
          );
        }
        canvas.setActiveObject(restored);
        restored.setCoords();
        canvas.requestRenderAll();
        return restored;
      }
    } catch {
      // Fallback to un-rotated source raster
    }
  }

  if (target.type === 'image' && anyTarget.rotate3dSourceDataUrl) {
    const { srcCanvas } = await getSourceCanvasForTarget(target);
    const imgTarget = target as fabric.FabricImage;
    imgTarget.setElement(srcCanvas);
    delete anyTarget.rotate3dConfig;
    delete anyTarget.rotate3dSourceDataUrl;
    delete anyTarget.rotate3dSourceId;
    delete anyTarget.preRotate3DObjectJson;
    anyTarget.hasEffects = Boolean(anyTarget.embossConfig?.enabled);
    imgTarget.set({ dirty: true });
    imgTarget.setCoords();
    canvas.requestRenderAll();
    return imgTarget;
  }

  return target;
}
