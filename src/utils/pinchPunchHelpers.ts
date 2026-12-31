import * as fabric from 'fabric';
import { disableObjectCaching, ensureObjectId } from './canvasHelpers';
import { applyVectorPinchPunch, isPureVectorWarpTarget } from './vectorEffectWarp';

export interface PinchPunchParams {
  enabled: boolean;
  amount: number; // -100..100 (+ = Pinch inward, - = Punch outward)
  centerX: number; // normalized 0..1
  centerY: number; // normalized 0..1
}

export const DEFAULT_PINCH_PUNCH_PARAMS: PinchPunchParams = {
  enabled: true,
  amount: 50,
  centerX: 0.5,
  centerY: 0.5,
};

const sourceCanvasCache = new Map<string, HTMLCanvasElement>();
const inFlightConversion = new WeakMap<fabric.FabricObject, Promise<fabric.FabricObject>>();

export function sanitizePinchPunchParams(
  raw?: Partial<PinchPunchParams> | null
): PinchPunchParams {
  const amtRaw = Number(raw?.amount);
  const cxRaw = Number(raw?.centerX);
  const cyRaw = Number(raw?.centerY);
  return {
    enabled:
      raw?.enabled !== undefined ? Boolean(raw.enabled) : DEFAULT_PINCH_PUNCH_PARAMS.enabled,
    amount: Number.isFinite(amtRaw)
      ? Math.max(-100, Math.min(100, Math.round(amtRaw)))
      : DEFAULT_PINCH_PUNCH_PARAMS.amount,
    centerX: Number.isFinite(cxRaw)
      ? Math.max(0, Math.min(1, cxRaw))
      : DEFAULT_PINCH_PUNCH_PARAMS.centerX,
    centerY: Number.isFinite(cyRaw)
      ? Math.max(0, Math.min(1, cyRaw))
      : DEFAULT_PINCH_PUNCH_PARAMS.centerY,
  };
}

/**
 * Inverse radial Pinch/Punch mapping.
 * Positive amount (Pinch) pulls image inward toward (cx, cy).
 * Negative amount (Punch) pushes/bulges image outward from (cx, cy).
 */
export function mapPinchPunchPoint(
  x: number,
  y: number,
  cx: number,
  cy: number,
  radius: number,
  amount: number
): { sx: number; sy: number } {
  const k = Math.max(-1, Math.min(1, amount / 100));
  if (Math.abs(k) < 1e-4 || radius <= 0) {
    return { sx: x, sy: y };
  }

  const dx = x - cx;
  const dy = y - cy;
  const r = Math.hypot(dx, dy);
  if (r < 1e-5 || r >= radius) {
    return { sx: x, sy: y };
  }

  const rn = r / radius; // 0..1
  // Symmetric inverse pair: +100% -> exp = 0.38, -100% -> exp = 1/0.38 ≈ 2.63
  const exp = k >= 0 ? 1 - k * 0.62 : 1 / (1 + k * 0.62);
  const srcRn = Math.pow(rn, exp);
  const scale = (srcRn * radius) / r;

  return {
    sx: cx + dx * scale,
    sy: cy + dy * scale,
  };
}

export function applyPinchPunchToCanvas(
  srcCanvas: HTMLCanvasElement,
  rawParams: Partial<PinchPunchParams>
): HTMLCanvasElement {
  const params = sanitizePinchPunchParams(rawParams);
  const w = Math.max(1, srcCanvas.width);
  const h = Math.max(1, srcCanvas.height);
  const out = document.createElement('canvas');
  out.width = w;
  out.height = h;
  const ctx = out.getContext('2d');
  if (!ctx) return out;

  if (!params.enabled || params.amount === 0) {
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
  const radius = Math.min(w, h) * 0.58;

  for (let y = 0; y < h; y++) {
    let di = y * w * 4;
    for (let x = 0; x < w; x++, di += 4) {
      const { sx, sy } = mapPinchPunchPoint(x, y, cx, cy, radius, params.amount);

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

export function extractTargetPinchPunchForUi(target: fabric.FabricObject | null): {
  hasPinchPunch: boolean;
  params: PinchPunchParams;
} {
  if (!target) {
    return { hasPinchPunch: false, params: { ...DEFAULT_PINCH_PUNCH_PARAMS } };
  }
  const cfg = (target as any).pinchPunchConfig as Partial<PinchPunchParams> | undefined;
  if (!cfg) {
    return { hasPinchPunch: false, params: { ...DEFAULT_PINCH_PUNCH_PARAMS } };
  }
  return {
    hasPinchPunch: true,
    params: sanitizePinchPunchParams(cfg),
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
  let sourceId = typeof anyObj.pinchPunchSourceId === 'string' ? anyObj.pinchPunchSourceId : '';
  let sourceDataUrl =
    typeof anyObj.pinchPunchSourceDataUrl === 'string' ? anyObj.pinchPunchSourceDataUrl : '';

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
    sourceId = `pp_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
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

export async function applyPinchPunchParamsToTarget(
  canvas: fabric.Canvas,
  target: fabric.FabricObject,
  rawParams: Partial<PinchPunchParams>
): Promise<fabric.FabricObject> {
  const params = sanitizePinchPunchParams(rawParams);
  if (isPureVectorWarpTarget(target)) {
    return applyVectorPinchPunch(canvas, target, params);
  }
  const existingFlight = inFlightConversion.get(target);
  if (existingFlight) {
    const resolved = await existingFlight;
    return applyPinchPunchParamsToTarget(canvas, resolved, params);
  }

  const anyTarget = target as any;

  if (target.type === 'image' && anyTarget.pinchPunchSourceDataUrl) {
    const { sourceId, sourceDataUrl, srcCanvas } = await getSourceCanvasForTarget(target);
    const outCanvas = applyPinchPunchToCanvas(srcCanvas, params);
    const imgTarget = target as fabric.FabricImage;
    imgTarget.setElement(outCanvas);
    imgTarget.set({
      dirty: true,
      objectCaching: false,
    });
    anyTarget.pinchPunchSourceId = sourceId;
    anyTarget.pinchPunchSourceDataUrl = sourceDataUrl;
    anyTarget.pinchPunchConfig = { ...params };
    anyTarget.hasEffects = Boolean(
      params.enabled ||
        anyTarget.embossConfig?.enabled ||
        anyTarget.rotate3dConfig?.enabled ||
        anyTarget.cylinderConfig?.enabled ||
        anyTarget.pageCurlConfig?.enabled
    );
    imgTarget.setCoords();
    canvas.requestRenderAll();
    return imgTarget;
  }

  const conversionPromise = (async (): Promise<fabric.FabricObject> => {
    let prePinchPunchObjectJson: any = null;
    if (target.type !== 'activeselection') {
      try {
        prePinchPunchObjectJson = target.toObject([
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
        ]);
      } catch {
        prePinchPunchObjectJson = null;
      }
    }

    const bound = target.getBoundingRect();
    const { sourceId, sourceDataUrl, srcCanvas } = await getSourceCanvasForTarget(target);
    const outCanvas = applyPinchPunchToCanvas(srcCanvas, params);

    const origIndex =
      target.type === 'activeselection'
        ? Math.max(0, canvas.getObjects().indexOf((target as fabric.ActiveSelection).getObjects()[0]))
        : Math.max(0, canvas.getObjects().indexOf(target));

    const origId = anyTarget.id;
    const origName = anyTarget.name || 'Pinch/Punch Object';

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
    anyNew.pinchPunchSourceId = sourceId;
    anyNew.pinchPunchSourceDataUrl = sourceDataUrl;
    anyNew.pinchPunchConfig = { ...params };
    anyNew.prePinchPunchObjectJson = prePinchPunchObjectJson;
    anyNew.hasEffects = params.enabled;
    if (origId) anyNew.id = origId;
    anyNew.name = origName.includes('Pinch/Punch') ? origName : `${origName} (Pinch/Punch)`;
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

export async function removePinchPunchFromTarget(
  canvas: fabric.Canvas,
  target: fabric.FabricObject
): Promise<fabric.FabricObject> {
  const anyTarget = target as any;
  if (!anyTarget.pinchPunchConfig && !anyTarget.pinchPunchSourceDataUrl) {
    return target;
  }

  const origIndex = Math.max(0, canvas.getObjects().indexOf(target));
  const curBound = target.getBoundingRect();

  if (anyTarget.prePinchPunchObjectJson) {
    try {
      const restoredList = await fabric.util.enlivenObjects([anyTarget.prePinchPunchObjectJson]);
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

  if (target.type === 'image' && anyTarget.pinchPunchSourceDataUrl) {
    const { srcCanvas } = await getSourceCanvasForTarget(target);
    const imgTarget = target as fabric.FabricImage;
    imgTarget.setElement(srcCanvas);
    delete anyTarget.pinchPunchConfig;
    delete anyTarget.pinchPunchSourceDataUrl;
    delete anyTarget.pinchPunchSourceId;
    delete anyTarget.prePinchPunchObjectJson;
    anyTarget.hasEffects = Boolean(
      anyTarget.embossConfig?.enabled ||
        anyTarget.rotate3dConfig?.enabled ||
        anyTarget.cylinderConfig?.enabled ||
        anyTarget.pageCurlConfig?.enabled
    );
    imgTarget.set({ dirty: true });
    imgTarget.setCoords();
    canvas.requestRenderAll();
    return imgTarget;
  }

  return target;
}
