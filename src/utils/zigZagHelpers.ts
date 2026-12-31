import * as fabric from 'fabric';
import { disableObjectCaching, ensureObjectId } from './canvasHelpers';
import { applyVectorZigZag, isPureVectorWarpTarget } from './vectorEffectWarp';

export type ZigZagType = 'pond_ripples' | 'out_from_center' | 'around_center';
export type ZigZagOptimize = 'speed' | 'quality';

export interface ZigZagParams {
  enabled: boolean;
  type: ZigZagType;
  optimize: ZigZagOptimize;
  waves: number; // 0..100
  strength: number; // -100..100
  centerX: number; // normalized 0..1
  centerY: number; // normalized 0..1
}

export const DEFAULT_ZIG_ZAG_PARAMS: ZigZagParams = {
  enabled: true,
  type: 'out_from_center',
  optimize: 'speed',
  waves: 20,
  strength: 20,
  centerX: 0.5,
  centerY: 0.5,
};

const sourceCanvasCache = new Map<string, HTMLCanvasElement>();
const inFlightConversion = new WeakMap<fabric.FabricObject, Promise<fabric.FabricObject>>();

export function sanitizeZigZagParams(raw?: Partial<ZigZagParams> | null): ZigZagParams {
  const type: ZigZagType =
    raw?.type === 'pond_ripples' ||
    raw?.type === 'out_from_center' ||
    raw?.type === 'around_center'
      ? raw.type
      : DEFAULT_ZIG_ZAG_PARAMS.type;
  const optimize: ZigZagOptimize =
    raw?.optimize === 'quality' || raw?.optimize === 'speed'
      ? raw.optimize
      : DEFAULT_ZIG_ZAG_PARAMS.optimize;
  const wavesRaw = Number(raw?.waves);
  const strengthRaw = Number(raw?.strength);
  const cxRaw = Number(raw?.centerX);
  const cyRaw = Number(raw?.centerY);

  return {
    enabled: raw?.enabled !== undefined ? Boolean(raw.enabled) : DEFAULT_ZIG_ZAG_PARAMS.enabled,
    type,
    optimize,
    waves: Number.isFinite(wavesRaw)
      ? Math.max(0, Math.min(100, Math.round(wavesRaw)))
      : DEFAULT_ZIG_ZAG_PARAMS.waves,
    strength: Number.isFinite(strengthRaw)
      ? Math.max(-100, Math.min(100, Math.round(strengthRaw)))
      : DEFAULT_ZIG_ZAG_PARAMS.strength,
    centerX: Number.isFinite(cxRaw)
      ? Math.max(0, Math.min(1, cxRaw))
      : DEFAULT_ZIG_ZAG_PARAMS.centerX,
    centerY: Number.isFinite(cyRaw)
      ? Math.max(0, Math.min(1, cyRaw))
      : DEFAULT_ZIG_ZAG_PARAMS.centerY,
  };
}

/**
 * Inverse Zig Zag distortion mapping around (cx, cy) inside radius.
 * Supports Pond Ripples, Out from center, and Around center wave modes.
 */
export function mapZigZagPoint(
  x: number,
  y: number,
  cx: number,
  cy: number,
  radius: number,
  type: ZigZagType,
  waves: number,
  strength: number
): { sx: number; sy: number } {
  if (waves <= 0 || strength === 0 || radius <= 0) {
    return { sx: x, sy: y };
  }

  const dx = x - cx;
  const dy = y - cy;
  const r = Math.hypot(dx, dy);
  if (r < 1e-5 || r >= radius) {
    return { sx: x, sy: y };
  }

  const rn = r / radius;
  const env = (1 - rn) * (1 - rn * 0.2);
  const waveCount = Math.max(1, waves * 0.25);
  const phase = rn * waveCount * Math.PI * 2;
  const osc = Math.sin(phase);
  const k = Math.max(-1, Math.min(1, strength / 100));
  const amp = k * radius * 0.22 * env;

  const ux = dx / r;
  const uy = dy / r;

  if (type === 'out_from_center') {
    return {
      sx: x + ux * osc * amp,
      sy: y + uy * osc * amp,
    };
  }

  if (type === 'around_center') {
    const angle = osc * k * 0.72 * env;
    const cosA = Math.cos(angle);
    const sinA = Math.sin(angle);
    return {
      sx: cx + dx * cosA - dy * sinA,
      sy: cy + dx * sinA + dy * cosA,
    };
  }

  // pond_ripples: radial + subtle concentric tangential wave
  const tang = Math.cos(phase) * amp * 0.32;
  return {
    sx: x + ux * osc * amp - uy * tang,
    sy: y + uy * osc * amp + ux * tang,
  };
}

export function applyZigZagToCanvas(
  srcCanvas: HTMLCanvasElement,
  rawParams: Partial<ZigZagParams>
): HTMLCanvasElement {
  const params = sanitizeZigZagParams(rawParams);
  const w = Math.max(1, srcCanvas.width);
  const h = Math.max(1, srcCanvas.height);
  const out = document.createElement('canvas');
  out.width = w;
  out.height = h;
  const ctx = out.getContext('2d');
  if (!ctx) return out;

  if (!params.enabled || params.waves === 0 || params.strength === 0) {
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
  const radius = Math.min(w, h) * 0.5;
  const useBilinear = params.optimize === 'quality';

  for (let y = 0; y < h; y++) {
    let di = y * w * 4;
    for (let x = 0; x < w; x++, di += 4) {
      const { sx, sy } = mapZigZagPoint(
        x,
        y,
        cx,
        cy,
        radius,
        params.type,
        params.waves,
        params.strength
      );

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

export function extractTargetZigZagForUi(target: fabric.FabricObject | null): {
  hasZigZag: boolean;
  params: ZigZagParams;
} {
  if (!target) {
    return { hasZigZag: false, params: { ...DEFAULT_ZIG_ZAG_PARAMS } };
  }
  const cfg = (target as any).zigZagConfig as Partial<ZigZagParams> | undefined;
  if (!cfg) {
    return { hasZigZag: false, params: { ...DEFAULT_ZIG_ZAG_PARAMS } };
  }
  return {
    hasZigZag: true,
    params: sanitizeZigZagParams(cfg),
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
  let sourceId = typeof anyObj.zigZagSourceId === 'string' ? anyObj.zigZagSourceId : '';
  let sourceDataUrl =
    typeof anyObj.zigZagSourceDataUrl === 'string' ? anyObj.zigZagSourceDataUrl : '';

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
    sourceId = `zz_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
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

export async function applyZigZagParamsToTarget(
  canvas: fabric.Canvas,
  target: fabric.FabricObject,
  rawParams: Partial<ZigZagParams>
): Promise<fabric.FabricObject> {
  const params = sanitizeZigZagParams(rawParams);
  if (isPureVectorWarpTarget(target)) {
    return applyVectorZigZag(canvas, target, params);
  }
  const existingFlight = inFlightConversion.get(target);
  if (existingFlight) {
    const resolved = await existingFlight;
    return applyZigZagParamsToTarget(canvas, resolved, params);
  }

  const anyTarget = target as any;

  if (target.type === 'image' && anyTarget.zigZagSourceDataUrl) {
    const { sourceId, sourceDataUrl, srcCanvas } = await getSourceCanvasForTarget(target);
    const outCanvas = applyZigZagToCanvas(srcCanvas, params);
    const imgTarget = target as fabric.FabricImage;
    imgTarget.setElement(outCanvas);
    imgTarget.set({
      dirty: true,
      objectCaching: false,
    });
    anyTarget.zigZagSourceId = sourceId;
    anyTarget.zigZagSourceDataUrl = sourceDataUrl;
    anyTarget.zigZagConfig = { ...params };
    anyTarget.hasEffects = Boolean(
      params.enabled ||
        anyTarget.embossConfig?.enabled ||
        anyTarget.rotate3dConfig?.enabled ||
        anyTarget.cylinderConfig?.enabled ||
        anyTarget.pageCurlConfig?.enabled ||
        anyTarget.pinchPunchConfig?.enabled ||
        anyTarget.sphereConfig?.enabled
    );
    imgTarget.setCoords();
    canvas.requestRenderAll();
    return imgTarget;
  }

  const conversionPromise = (async (): Promise<fabric.FabricObject> => {
    let preZigZagObjectJson: any = null;
    if (target.type !== 'activeselection') {
      try {
        preZigZagObjectJson = target.toObject([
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
          'sphereConfig',
          'sphereSourceId',
          'sphereSourceDataUrl',
          'preSphereObjectJson',
        ]);
      } catch {
        preZigZagObjectJson = null;
      }
    }

    const bound = target.getBoundingRect();
    const { sourceId, sourceDataUrl, srcCanvas } = await getSourceCanvasForTarget(target);
    const outCanvas = applyZigZagToCanvas(srcCanvas, params);

    const origIndex =
      target.type === 'activeselection'
        ? Math.max(0, canvas.getObjects().indexOf((target as fabric.ActiveSelection).getObjects()[0]))
        : Math.max(0, canvas.getObjects().indexOf(target));

    const origId = anyTarget.id;
    const origName = anyTarget.name || 'Zig Zag Object';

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
    anyNew.zigZagSourceId = sourceId;
    anyNew.zigZagSourceDataUrl = sourceDataUrl;
    anyNew.zigZagConfig = { ...params };
    anyNew.preZigZagObjectJson = preZigZagObjectJson;
    anyNew.hasEffects = params.enabled;
    if (origId) anyNew.id = origId;
    anyNew.name = origName.includes('Zig Zag') ? origName : `${origName} (Zig Zag)`;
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

export async function removeZigZagFromTarget(
  canvas: fabric.Canvas,
  target: fabric.FabricObject
): Promise<fabric.FabricObject> {
  const anyTarget = target as any;
  if (!anyTarget.zigZagConfig && !anyTarget.zigZagSourceDataUrl) {
    return target;
  }

  const origIndex = Math.max(0, canvas.getObjects().indexOf(target));
  const curBound = target.getBoundingRect();

  if (anyTarget.preZigZagObjectJson) {
    try {
      const restoredList = await fabric.util.enlivenObjects([anyTarget.preZigZagObjectJson]);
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

  if (target.type === 'image' && anyTarget.zigZagSourceDataUrl) {
    const { srcCanvas } = await getSourceCanvasForTarget(target);
    const imgTarget = target as fabric.FabricImage;
    imgTarget.setElement(srcCanvas);
    delete anyTarget.zigZagConfig;
    delete anyTarget.zigZagSourceDataUrl;
    delete anyTarget.zigZagSourceId;
    delete anyTarget.preZigZagObjectJson;
    anyTarget.hasEffects = Boolean(
      anyTarget.embossConfig?.enabled ||
        anyTarget.rotate3dConfig?.enabled ||
        anyTarget.cylinderConfig?.enabled ||
        anyTarget.pageCurlConfig?.enabled ||
        anyTarget.pinchPunchConfig?.enabled ||
        anyTarget.sphereConfig?.enabled
    );
    imgTarget.set({ dirty: true });
    imgTarget.setCoords();
    canvas.requestRenderAll();
    return imgTarget;
  }

  return target;
}
