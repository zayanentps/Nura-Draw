import * as fabric from 'fabric';
import { disableObjectCaching, ensureObjectId } from './canvasHelpers';
import { applyVectorSphere, isPureVectorWarpTarget } from './vectorEffectWarp';

export type SphereOptimize = 'speed' | 'quality';

export interface SphereParams {
  enabled: boolean;
  optimize: SphereOptimize;
  percentage: number; // -100..100
  centerX: number; // normalized 0..1
  centerY: number; // normalized 0..1
}

export const DEFAULT_SPHERE_PARAMS: SphereParams = {
  enabled: true,
  optimize: 'speed',
  percentage: 25,
  centerX: 0.5,
  centerY: 0.5,
};

const sourceCanvasCache = new Map<string, HTMLCanvasElement>();
const inFlightConversion = new WeakMap<fabric.FabricObject, Promise<fabric.FabricObject>>();

export function sanitizeSphereParams(raw?: Partial<SphereParams> | null): SphereParams {
  const optimize: SphereOptimize =
    raw?.optimize === 'quality' || raw?.optimize === 'speed'
      ? raw.optimize
      : DEFAULT_SPHERE_PARAMS.optimize;
  const pctRaw = Number(raw?.percentage);
  const cxRaw = Number(raw?.centerX);
  const cyRaw = Number(raw?.centerY);
  return {
    enabled: raw?.enabled !== undefined ? Boolean(raw.enabled) : DEFAULT_SPHERE_PARAMS.enabled,
    optimize,
    percentage: Number.isFinite(pctRaw)
      ? Math.max(-100, Math.min(100, Math.round(pctRaw)))
      : DEFAULT_SPHERE_PARAMS.percentage,
    centerX: Number.isFinite(cxRaw)
      ? Math.max(0, Math.min(1, cxRaw))
      : DEFAULT_SPHERE_PARAMS.centerX,
    centerY: Number.isFinite(cyRaw)
      ? Math.max(0, Math.min(1, cyRaw))
      : DEFAULT_SPHERE_PARAMS.centerY,
  };
}

/**
 * Inverse spherical lens warp inside a circle of given radius around (cx, cy).
 * Positive percentage bulges outward like a convex sphere; negative pinches inward.
 */
export function mapSpherePoint(
  x: number,
  y: number,
  cx: number,
  cy: number,
  radius: number,
  percentage: number
): { sx: number; sy: number } {
  const k = Math.max(-1, Math.min(1, percentage / 100));
  if (Math.abs(k) < 1e-4 || radius <= 0) {
    return { sx: x, sy: y };
  }

  const dx = x - cx;
  const dy = y - cy;
  const r = Math.hypot(dx, dy);
  if (r < 1e-5 || r >= radius) {
    return { sx: x, sy: y };
  }

  const rn = r / radius;
  // Smooth curve so low percentages (like 25%) show a clear convex globe while 0% is exact identity
  const blend = Math.pow(Math.abs(k), 0.68);
  const targetRn =
    k > 0
      ? Math.asin(Math.min(1, rn)) / (Math.PI / 2)
      : Math.sin(rn * (Math.PI / 2));
  const srcRn = rn * (1 - blend) + targetRn * blend;
  const scale = (srcRn * radius) / r;

  return {
    sx: cx + dx * scale,
    sy: cy + dy * scale,
  };
}

export function applySphereToCanvas(
  srcCanvas: HTMLCanvasElement,
  rawParams: Partial<SphereParams>
): HTMLCanvasElement {
  const params = sanitizeSphereParams(rawParams);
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
  const cx = params.centerX * wMax;
  const cy = params.centerY * hMax;
  const radius = Math.min(w, h) * 0.49;
  const useBilinear = params.optimize === 'quality';

  for (let y = 0; y < h; y++) {
    let di = y * w * 4;
    for (let x = 0; x < w; x++, di += 4) {
      const { sx, sy } = mapSpherePoint(x, y, cx, cy, radius, params.percentage);
      const csx = sx < 0 ? 0 : sx > wMax ? wMax : sx;
      const csy = sy < 0 ? 0 : sy > hMax ? hMax : sy;

      if (!useBilinear) {
        const ix = Math.round(csx);
        const iy = Math.round(csy);
        const si = (iy * w + ix) * 4;
        od[di] = sd[si];
        od[di + 1] = sd[si + 1];
        od[di + 2] = sd[si + 2];
        od[di + 3] = sd[si + 3];
        continue;
      }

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

      const rSum = sd[i00] * a00 * w00 + sd[i10] * a10 * w10 + sd[i01] * a01 * w01 + sd[i11] * a11 * w11;
      const gSum = sd[i00 + 1] * a00 * w00 + sd[i10 + 1] * a10 * w10 + sd[i01 + 1] * a01 * w01 + sd[i11 + 1] * a11 * w11;
      const bSum = sd[i00 + 2] * a00 * w00 + sd[i10 + 2] * a10 * w10 + sd[i01 + 2] * a01 * w01 + sd[i11 + 2] * a11 * w11;

      od[di] = Math.min(255, Math.max(0, Math.round(rSum / alphaSum)));
      od[di + 1] = Math.min(255, Math.max(0, Math.round(gSum / alphaSum)));
      od[di + 2] = Math.min(255, Math.max(0, Math.round(bSum / alphaSum)));
      od[di + 3] = Math.min(255, Math.round(alphaSum));
    }
  }

  ctx.putImageData(outImg, 0, 0);
  return out;
}

export function extractTargetSphereForUi(target: fabric.FabricObject | null): {
  hasSphere: boolean;
  params: SphereParams;
} {
  if (!target) {
    return { hasSphere: false, params: { ...DEFAULT_SPHERE_PARAMS } };
  }
  const cfg = (target as any).sphereConfig as Partial<SphereParams> | undefined;
  if (!cfg) {
    return { hasSphere: false, params: { ...DEFAULT_SPHERE_PARAMS } };
  }
  return {
    hasSphere: true,
    params: sanitizeSphereParams(cfg),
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
  let sourceId = typeof anyObj.sphereSourceId === 'string' ? anyObj.sphereSourceId : '';
  let sourceDataUrl =
    typeof anyObj.sphereSourceDataUrl === 'string' ? anyObj.sphereSourceDataUrl : '';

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
    sourceId = `sph_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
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

export async function applySphereParamsToTarget(
  canvas: fabric.Canvas,
  target: fabric.FabricObject,
  rawParams: Partial<SphereParams>
): Promise<fabric.FabricObject> {
  const params = sanitizeSphereParams(rawParams);
  if (isPureVectorWarpTarget(target)) {
    return applyVectorSphere(canvas, target, params);
  }
  const existingFlight = inFlightConversion.get(target);
  if (existingFlight) {
    const resolved = await existingFlight;
    return applySphereParamsToTarget(canvas, resolved, params);
  }

  const anyTarget = target as any;

  if (target.type === 'image' && anyTarget.sphereSourceDataUrl) {
    const { sourceId, sourceDataUrl, srcCanvas } = await getSourceCanvasForTarget(target);
    const outCanvas = applySphereToCanvas(srcCanvas, params);
    const imgTarget = target as fabric.FabricImage;
    imgTarget.setElement(outCanvas);
    imgTarget.set({
      dirty: true,
      objectCaching: false,
    });
    anyTarget.sphereSourceId = sourceId;
    anyTarget.sphereSourceDataUrl = sourceDataUrl;
    anyTarget.sphereConfig = { ...params };
    anyTarget.hasEffects = Boolean(
      params.enabled ||
        anyTarget.embossConfig?.enabled ||
        anyTarget.rotate3dConfig?.enabled ||
        anyTarget.cylinderConfig?.enabled ||
        anyTarget.pageCurlConfig?.enabled ||
        anyTarget.pinchPunchConfig?.enabled ||
        anyTarget.zigZagConfig?.enabled
    );
    imgTarget.setCoords();
    canvas.requestRenderAll();
    return imgTarget;
  }

  const conversionPromise = (async (): Promise<fabric.FabricObject> => {
    let preSphereObjectJson: any = null;
    if (target.type !== 'activeselection') {
      try {
        preSphereObjectJson = target.toObject([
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
          'cylinderConfig',
          'cylinderSourceId',
          'cylinderSourceDataUrl',
          'preCylinderObjectJson',
          'pageCurlConfig',
          'pageCurlSourceId',
          'pageCurlSourceDataUrl',
          'prePageCurlObjectJson',
          'pinchPunchConfig',
          'pinchPunchSourceId',
          'pinchPunchSourceDataUrl',
          'prePinchPunchObjectJson',
          'zigZagConfig',
          'zigZagSourceId',
          'zigZagSourceDataUrl',
          'preZigZagObjectJson',
        ]);
      } catch {
        preSphereObjectJson = null;
      }
    }

    const bound = target.getBoundingRect();
    const { sourceId, sourceDataUrl, srcCanvas } = await getSourceCanvasForTarget(target);
    const outCanvas = applySphereToCanvas(srcCanvas, params);

    const origIndex =
      target.type === 'activeselection'
        ? Math.max(0, canvas.getObjects().indexOf((target as fabric.ActiveSelection).getObjects()[0]))
        : Math.max(0, canvas.getObjects().indexOf(target));

    const origId = anyTarget.id;
    const origName = anyTarget.name || 'Sphere Object';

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
    anyNew.sphereSourceId = sourceId;
    anyNew.sphereSourceDataUrl = sourceDataUrl;
    anyNew.sphereConfig = { ...params };
    anyNew.preSphereObjectJson = preSphereObjectJson;
    anyNew.hasEffects = params.enabled;
    if (origId) anyNew.id = origId;
    anyNew.name = origName.includes('Sphere') ? origName : `${origName} (Sphere)`;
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

export async function removeSphereFromTarget(
  canvas: fabric.Canvas,
  target: fabric.FabricObject
): Promise<fabric.FabricObject> {
  const anyTarget = target as any;
  if (!anyTarget.sphereConfig && !anyTarget.sphereSourceDataUrl) {
    return target;
  }

  const origIndex = Math.max(0, canvas.getObjects().indexOf(target));
  const curBound = target.getBoundingRect();

  if (anyTarget.preSphereObjectJson) {
    try {
      const restoredList = await fabric.util.enlivenObjects([anyTarget.preSphereObjectJson]);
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
      // Fallback to source raster
    }
  }

  if (target.type === 'image' && anyTarget.sphereSourceDataUrl) {
    const { srcCanvas } = await getSourceCanvasForTarget(target);
    const imgTarget = target as fabric.FabricImage;
    imgTarget.setElement(srcCanvas);
    delete anyTarget.sphereConfig;
    delete anyTarget.sphereSourceDataUrl;
    delete anyTarget.sphereSourceId;
    delete anyTarget.preSphereObjectJson;
    anyTarget.hasEffects = Boolean(
      anyTarget.embossConfig?.enabled ||
        anyTarget.rotate3dConfig?.enabled ||
        anyTarget.cylinderConfig?.enabled ||
        anyTarget.pageCurlConfig?.enabled ||
        anyTarget.pinchPunchConfig?.enabled ||
        anyTarget.zigZagConfig?.enabled
    );
    imgTarget.set({ dirty: true });
    imgTarget.setCoords();
    canvas.requestRenderAll();
    return imgTarget;
  }

  return target;
}
