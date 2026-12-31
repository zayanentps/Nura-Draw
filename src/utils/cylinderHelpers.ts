import * as fabric from 'fabric';
import { disableObjectCaching, ensureObjectId } from './canvasHelpers';
import { applyVectorCylinder, isPureVectorWarpTarget } from './vectorEffectWarp';

export type CylinderMode = 'horizontal' | 'vertical';

export interface CylinderParams {
  enabled: boolean;
  mode: CylinderMode;
  percentage: number; // -100..100
}

export const DEFAULT_CYLINDER_PARAMS: CylinderParams = {
  enabled: true,
  mode: 'horizontal',
  percentage: 28,
};

const sourceCanvasCache = new Map<string, HTMLCanvasElement>();
const inFlightConversion = new WeakMap<fabric.FabricObject, Promise<fabric.FabricObject>>();

export function sanitizeCylinderParams(raw?: Partial<CylinderParams> | null): CylinderParams {
  const mode: CylinderMode =
    raw?.mode === 'vertical' || raw?.mode === 'horizontal'
      ? raw.mode
      : DEFAULT_CYLINDER_PARAMS.mode;
  const pctRaw = Number(raw?.percentage);
  return {
    enabled: raw?.enabled !== undefined ? Boolean(raw.enabled) : DEFAULT_CYLINDER_PARAMS.enabled,
    mode,
    percentage: Number.isFinite(pctRaw)
      ? Math.max(-100, Math.min(100, Math.round(pctRaw)))
      : DEFAULT_CYLINDER_PARAMS.percentage,
  };
}

/**
 * Inverse cylindrical coordinate warp mapping normalized output coordinates
 * (nx, ny) in [-1, 1] back to normalized source coordinates (sx, sy).
 */
export function mapCylinderNormalized(
  nx: number,
  ny: number,
  mode: CylinderMode,
  percentage: number
): { sx: number; sy: number; light: number } {
  const k = Math.max(-1, Math.min(1, percentage / 100));
  if (Math.abs(k) < 1e-4) {
    return { sx: nx, sy: ny, light: 1 };
  }

  const u = mode === 'horizontal' ? nx : ny;
  const v = mode === 'horizontal' ? ny : nx;
  const clampedU = Math.max(-1, Math.min(1, u));
  const absK = Math.abs(k);

  // Convex (k > 0): center magnifies, edges wrap around cylinder via arcsin
  // Concave (k < 0): center pinches inward via sin
  const wrappedU =
    k > 0
      ? Math.asin(clampedU) / (Math.PI / 2)
      : Math.sin(clampedU * (Math.PI / 2));
  const srcU = clampedU * (1 - absK) + wrappedU * absK;

  // Bow orthogonal axis so edges pull inward on convex or center dips on concave without clipping
  const bowScale =
    k > 0
      ? 1 + absK * 0.28 * (clampedU * clampedU)
      : 1 + absK * 0.28 * (1 - clampedU * clampedU);
  const srcV = v * bowScale;

  // Subtle cylindrical diffuse lighting cue (1.0 at center, gently shaded toward wrapped edges)
  const cosTerm = Math.sqrt(Math.max(0, 1 - clampedU * clampedU));
  const light = k > 0 ? 1 - absK * 0.16 * (1 - cosTerm) : 1 - absK * 0.14 * cosTerm;

  return mode === 'horizontal'
    ? { sx: srcU, sy: srcV, light }
    : { sx: srcV, sy: srcU, light };
}

export function applyCylinderToCanvas(
  srcCanvas: HTMLCanvasElement,
  rawParams: Partial<CylinderParams>,
  options?: { applyShading?: boolean }
): HTMLCanvasElement {
  const params = sanitizeCylinderParams(rawParams);
  const applyShading = options?.applyShading !== false;
  const w = Math.max(1, srcCanvas.width);
  const h = Math.max(1, srcCanvas.height);
  const out = document.createElement('canvas');
  out.width = w;
  out.height = h;
  const ctx = out.getContext('2d');
  if (!ctx) return out;

  if (!params.enabled || params.percentage === 0) {
    ctx.drawImage(srcCanvas, 0, 0);
    return out;
  }

  const srcCtx = srcCanvas.getContext('2d');
  if (!srcCtx) return out;
  const sd = srcCtx.getImageData(0, 0, w, h).data;
  const outImg = ctx.createImageData(w, h);
  const od = outImg.data;

  const wMax = w - 1;
  const hMax = h - 1;
  const invW = wMax > 0 ? 2 / wMax : 0;
  const invH = hMax > 0 ? 2 / hMax : 0;

  for (let y = 0; y < h; y++) {
    const ny = y * invH - 1;
    let di = y * w * 4;
    for (let x = 0; x < w; x++, di += 4) {
      const nx = x * invW - 1;
      const { sx: nSx, sy: nSy, light } = mapCylinderNormalized(nx, ny, params.mode, params.percentage);

      const sx = (nSx + 1) * 0.5 * wMax;
      const sy = (nSy + 1) * 0.5 * hMax;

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

      const shade = applyShading ? light : 1;
      const rSum = sd[i00] * a00 * w00 + sd[i10] * a10 * w10 + sd[i01] * a01 * w01 + sd[i11] * a11 * w11;
      const gSum = sd[i00 + 1] * a00 * w00 + sd[i10 + 1] * a10 * w10 + sd[i01 + 1] * a01 * w01 + sd[i11 + 1] * a11 * w11;
      const bSum = sd[i00 + 2] * a00 * w00 + sd[i10 + 2] * a10 * w10 + sd[i01 + 2] * a01 * w01 + sd[i11 + 2] * a11 * w11;

      od[di] = Math.min(255, Math.max(0, Math.round((rSum / alphaSum) * shade)));
      od[di + 1] = Math.min(255, Math.max(0, Math.round((gSum / alphaSum) * shade)));
      od[di + 2] = Math.min(255, Math.max(0, Math.round((bSum / alphaSum) * shade)));
      od[di + 3] = Math.min(255, Math.round(alphaSum * edgeCov));
    }
  }

  ctx.putImageData(outImg, 0, 0);
  return out;
}

export function extractTargetCylinderForUi(target: fabric.FabricObject | null): {
  hasCylinder: boolean;
  params: CylinderParams;
} {
  if (!target) {
    return { hasCylinder: false, params: { ...DEFAULT_CYLINDER_PARAMS } };
  }
  const cfg = (target as any).cylinderConfig as Partial<CylinderParams> | undefined;
  if (!cfg) {
    return { hasCylinder: false, params: { ...DEFAULT_CYLINDER_PARAMS } };
  }
  return {
    hasCylinder: true,
    params: sanitizeCylinderParams(cfg),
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
  let sourceId = typeof anyObj.cylinderSourceId === 'string' ? anyObj.cylinderSourceId : '';
  let sourceDataUrl =
    typeof anyObj.cylinderSourceDataUrl === 'string' ? anyObj.cylinderSourceDataUrl : '';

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
    sourceId = `cyl_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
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

export async function applyCylinderParamsToTarget(
  canvas: fabric.Canvas,
  target: fabric.FabricObject,
  rawParams: Partial<CylinderParams>
): Promise<fabric.FabricObject> {
  const params = sanitizeCylinderParams(rawParams);
  if (isPureVectorWarpTarget(target)) {
    return applyVectorCylinder(canvas, target, params);
  }
  const existingFlight = inFlightConversion.get(target);
  if (existingFlight) {
    const resolved = await existingFlight;
    return applyCylinderParamsToTarget(canvas, resolved, params);
  }

  const anyTarget = target as any;

  if (target.type === 'image' && anyTarget.cylinderSourceDataUrl) {
    const { sourceId, sourceDataUrl, srcCanvas } = await getSourceCanvasForTarget(target);
    const outCanvas = applyCylinderToCanvas(srcCanvas, params);
    const imgTarget = target as fabric.FabricImage;
    imgTarget.setElement(outCanvas);
    imgTarget.set({
      dirty: true,
      objectCaching: false,
    });
    anyTarget.cylinderSourceId = sourceId;
    anyTarget.cylinderSourceDataUrl = sourceDataUrl;
    anyTarget.cylinderConfig = { ...params };
    anyTarget.hasEffects = Boolean(
      params.enabled ||
        anyTarget.embossConfig?.enabled ||
        anyTarget.rotate3dConfig?.enabled ||
        anyTarget.pageCurlConfig?.enabled
    );
    imgTarget.setCoords();
    canvas.requestRenderAll();
    return imgTarget;
  }

  const conversionPromise = (async (): Promise<fabric.FabricObject> => {
    let preCylinderObjectJson: any = null;
    if (target.type !== 'activeselection') {
      try {
        preCylinderObjectJson = target.toObject([
          'id',
          'name',
          'customType',
          'isCurve',
          'nodeTypes',
          'embossConfig',
          'embossSourceId',
          'embossSourceDataUrl',
          'preEmbossObjectJson',
          'rotate3dConfig',
          'rotate3dSourceId',
          'rotate3dSourceDataUrl',
          'preRotate3DObjectJson',
          'pageCurlConfig',
          'pageCurlSourceId',
          'pageCurlSourceDataUrl',
          'prePageCurlObjectJson',
        ]);
      } catch {
        preCylinderObjectJson = null;
      }
    }

    const bound = target.getBoundingRect();
    const { sourceId, sourceDataUrl, srcCanvas } = await getSourceCanvasForTarget(target);
    const outCanvas = applyCylinderToCanvas(srcCanvas, params);

    const origIndex =
      target.type === 'activeselection'
        ? Math.max(0, canvas.getObjects().indexOf((target as fabric.ActiveSelection).getObjects()[0]))
        : Math.max(0, canvas.getObjects().indexOf(target));

    const origId = anyTarget.id;
    const origName = anyTarget.name || 'Cylinder Object';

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
    anyNew.cylinderSourceId = sourceId;
    anyNew.cylinderSourceDataUrl = sourceDataUrl;
    anyNew.cylinderConfig = { ...params };
    anyNew.preCylinderObjectJson = preCylinderObjectJson;
    anyNew.hasEffects = params.enabled;
    if (origId) anyNew.id = origId;
    anyNew.name = origName.includes('Cylinder') ? origName : `${origName} (Cylinder)`;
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

export async function removeCylinderFromTarget(
  canvas: fabric.Canvas,
  target: fabric.FabricObject
): Promise<fabric.FabricObject> {
  const anyTarget = target as any;
  if (!anyTarget.cylinderConfig && !anyTarget.cylinderSourceDataUrl) {
    return target;
  }

  const origIndex = Math.max(0, canvas.getObjects().indexOf(target));
  const curBound = target.getBoundingRect();

  if (anyTarget.preCylinderObjectJson) {
    try {
      const restoredList = await fabric.util.enlivenObjects([anyTarget.preCylinderObjectJson]);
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
      // Fallback to un-warped source raster
    }
  }

  if (target.type === 'image' && anyTarget.cylinderSourceDataUrl) {
    const { srcCanvas } = await getSourceCanvasForTarget(target);
    const imgTarget = target as fabric.FabricImage;
    imgTarget.setElement(srcCanvas);
    delete anyTarget.cylinderConfig;
    delete anyTarget.cylinderSourceDataUrl;
    delete anyTarget.cylinderSourceId;
    delete anyTarget.preCylinderObjectJson;
    anyTarget.hasEffects = Boolean(
      anyTarget.embossConfig?.enabled ||
        anyTarget.rotate3dConfig?.enabled ||
        anyTarget.pageCurlConfig?.enabled
    );
    imgTarget.set({ dirty: true });
    imgTarget.setCoords();
    canvas.requestRenderAll();
    return imgTarget;
  }

  return target;
}
