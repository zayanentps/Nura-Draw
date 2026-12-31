import * as fabric from 'fabric';
import { disableObjectCaching, ensureObjectId } from './canvasHelpers';
import { applyVectorPageCurl, isPureVectorWarpTarget } from './vectorEffectWarp';
import { normalizeHex } from './colorConversion';

export type PageCurlCorner = 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right';
export type PageCurlDirection = 'vertical' | 'horizontal';
export type PageCurlPaper = 'opaque' | 'transparent';

export interface PageCurlParams {
  enabled: boolean;
  corner: PageCurlCorner;
  direction: PageCurlDirection;
  paper: PageCurlPaper;
  curlColor: string;
  backgroundColor: string;
  width: number; // 1..100
  height: number; // 1..100
}

export const DEFAULT_PAGE_CURL_PARAMS: PageCurlParams = {
  enabled: true,
  corner: 'top-right',
  direction: 'vertical',
  paper: 'transparent',
  curlColor: '#808080',
  backgroundColor: '#ffffff',
  width: 50,
  height: 50,
};

const sourceCanvasCache = new Map<string, HTMLCanvasElement>();
const inFlightConversion = new WeakMap<fabric.FabricObject, Promise<fabric.FabricObject>>();

export function sanitizePageCurlParams(raw?: Partial<PageCurlParams> | null): PageCurlParams {
  const corner: PageCurlCorner =
    raw?.corner === 'top-left' ||
    raw?.corner === 'top-right' ||
    raw?.corner === 'bottom-left' ||
    raw?.corner === 'bottom-right'
      ? raw.corner
      : DEFAULT_PAGE_CURL_PARAMS.corner;
  const direction: PageCurlDirection =
    raw?.direction === 'horizontal' || raw?.direction === 'vertical'
      ? raw.direction
      : DEFAULT_PAGE_CURL_PARAMS.direction;
  const paper: PageCurlPaper =
    raw?.paper === 'opaque' || raw?.paper === 'transparent'
      ? raw.paper
      : DEFAULT_PAGE_CURL_PARAMS.paper;
  const widthRaw = Number(raw?.width);
  const heightRaw = Number(raw?.height);

  return {
    enabled: raw?.enabled !== undefined ? Boolean(raw.enabled) : DEFAULT_PAGE_CURL_PARAMS.enabled,
    corner,
    direction,
    paper,
    curlColor: normalizeHex(raw?.curlColor || '') || DEFAULT_PAGE_CURL_PARAMS.curlColor,
    backgroundColor:
      normalizeHex(raw?.backgroundColor || '') || DEFAULT_PAGE_CURL_PARAMS.backgroundColor,
    width: Number.isFinite(widthRaw)
      ? Math.max(1, Math.min(100, Math.round(widthRaw)))
      : DEFAULT_PAGE_CURL_PARAMS.width,
    height: Number.isFinite(heightRaw)
      ? Math.max(1, Math.min(100, Math.round(heightRaw)))
      : DEFAULT_PAGE_CURL_PARAMS.height,
  };
}

function hexToRgbTuple(hex: string): [number, number, number] {
  const norm = (normalizeHex(hex) || '#808080').replace('#', '');
  return [
    parseInt(norm.slice(0, 2), 16) || 0,
    parseInt(norm.slice(2, 4), 16) || 0,
    parseInt(norm.slice(4, 6), 16) || 0,
  ];
}

function shadeHex(hex: string, delta: number): string {
  const [r, g, b] = hexToRgbTuple(hex);
  const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  return `rgb(${clamp(r + delta)}, ${clamp(g + delta)}, ${clamp(b + delta)})`;
}

export function getPageCurlGeometry(
  w: number,
  h: number,
  rawParams: Partial<PageCurlParams>
): {
  topFoldX: number;
  rightFoldY: number;
  tipX: number;
  tipY: number;
  curlW: number;
  curlH: number;
} {
  const params = sanitizePageCurlParams(rawParams);
  const dirScaleX = params.direction === 'horizontal' ? 1.15 : 0.85;
  const dirScaleY = params.direction === 'vertical' ? 1.15 : 0.85;
  const curlW = Math.max(4, Math.min(w * 0.92, (params.width / 100) * w * 0.62 * dirScaleX));
  const curlH = Math.max(4, Math.min(h * 0.92, (params.height / 100) * h * 0.62 * dirScaleY));

  const topFoldX = w - curlW;
  const rightFoldY = curlH;

  // Reflect corner C=(w,0) across fold line from P1=(topFoldX,0) to P2=(w,rightFoldY)
  const dx = w - topFoldX;
  const dy = rightFoldY;
  const lenSq = dx * dx + dy * dy || 1;
  const t = ((w - topFoldX) * dx + (0 - 0) * dy) / lenSq;
  const projX = topFoldX + t * dx;
  const projY = t * dy;
  const tipX = 2 * projX - w;
  const tipY = 2 * projY;

  return { topFoldX, rightFoldY, tipX, tipY, curlW, curlH };
}

/**
 * Renders realistic Page Curl effect onto a new canvas of the same dimensions.
 * Computes geometry in canonical top-right corner space, then flips for other corners.
 */
export function applyPageCurlToCanvas(
  srcCanvas: HTMLCanvasElement,
  rawParams: Partial<PageCurlParams>
): HTMLCanvasElement {
  const params = sanitizePageCurlParams(rawParams);
  const w = Math.max(1, srcCanvas.width);
  const h = Math.max(1, srcCanvas.height);
  const out = document.createElement('canvas');
  out.width = w;
  out.height = h;
  const ctx = out.getContext('2d');
  if (!ctx) return out;

  if (!params.enabled) {
    ctx.drawImage(srcCanvas, 0, 0);
    return out;
  }

  const flipX = params.corner === 'top-left' || params.corner === 'bottom-left';
  const flipY = params.corner === 'bottom-left' || params.corner === 'bottom-right';

  // Work in canonical top-right orientation
  const work = document.createElement('canvas');
  work.width = w;
  work.height = h;
  const wctx = work.getContext('2d')!;
  wctx.save();
  if (flipX || flipY) {
    wctx.translate(flipX ? w : 0, flipY ? h : 0);
    wctx.scale(flipX ? -1 : 1, flipY ? -1 : 1);
  }
  wctx.drawImage(srcCanvas, 0, 0);
  wctx.restore();

  const { topFoldX, rightFoldY, tipX, tipY, curlW, curlH } = getPageCurlGeometry(w, h, params);
  const creaseLen = Math.hypot(curlW, curlH);
  const shadowWidth = Math.max(4, Math.min(28, creaseLen * 0.16));

  // Cut away curled corner triangle
  wctx.save();
  wctx.globalCompositeOperation = 'destination-out';
  wctx.beginPath();
  wctx.moveTo(topFoldX, 0);
  wctx.lineTo(w, 0);
  wctx.lineTo(w, rightFoldY);
  wctx.closePath();
  wctx.fill();
  wctx.restore();

  // If paper is Opaque, fill exposed corner area with backgroundColor
  if (params.paper === 'opaque') {
    wctx.save();
    wctx.globalCompositeOperation = 'destination-over';
    wctx.fillStyle = params.backgroundColor;
    wctx.beginPath();
    wctx.moveTo(topFoldX, 0);
    wctx.lineTo(w, 0);
    wctx.lineTo(w, rightFoldY);
    wctx.closePath();
    wctx.fill();
    wctx.restore();
  }

  // Unit normal pointing from crease toward the curled flap (inward toward page)
  const nx = -curlH / (creaseLen || 1);
  const ny = curlW / (creaseLen || 1);

  // Soft cast shadow from curled flap onto flat page
  wctx.save();
  wctx.beginPath();
  wctx.moveTo(topFoldX, 0);
  wctx.lineTo(w, rightFoldY);
  wctx.lineTo(tipX + nx * shadowWidth * 0.8, tipY + ny * shadowWidth * 0.8);
  wctx.closePath();
  wctx.clip();
  const shadowMidX = (topFoldX + w) * 0.5;
  const shadowMidY = rightFoldY * 0.5;
  const shGrad = wctx.createLinearGradient(
    shadowMidX,
    shadowMidY,
    shadowMidX + nx * (shadowWidth + Math.hypot(tipX - shadowMidX, tipY - shadowMidY) * 0.35),
    shadowMidY + ny * (shadowWidth + Math.hypot(tipX - shadowMidX, tipY - shadowMidY) * 0.35)
  );
  shGrad.addColorStop(0, 'rgba(0,0,0,0.42)');
  shGrad.addColorStop(0.55, 'rgba(0,0,0,0.16)');
  shGrad.addColorStop(1, 'rgba(0,0,0,0)');
  wctx.fillStyle = shGrad;
  wctx.fillRect(0, 0, w, h);
  wctx.restore();

  // Draw curled cylindrical back-flap with smooth specular/shadow gradient
  const foldMidX = (topFoldX + w) * 0.5;
  const foldMidY = rightFoldY * 0.5;
  const ctrlTopX =
    params.direction === 'vertical' ? topFoldX + (tipX - topFoldX) * 0.38 : topFoldX + (tipX - topFoldX) * 0.25;
  const ctrlTopY =
    params.direction === 'vertical' ? tipY * 0.28 : tipY * 0.52;
  const ctrlRightX =
    params.direction === 'horizontal' ? w + (tipX - w) * 0.38 : w + (tipX - w) * 0.52;
  const ctrlRightY =
    params.direction === 'horizontal' ? rightFoldY + (tipY - rightFoldY) * 0.32 : rightFoldY + (tipY - rightFoldY) * 0.25;

  wctx.save();
  wctx.beginPath();
  wctx.moveTo(topFoldX, 0);
  wctx.quadraticCurveTo(ctrlTopX, ctrlTopY, tipX, tipY);
  wctx.quadraticCurveTo(ctrlRightX, ctrlRightY, w, rightFoldY);
  wctx.closePath();

  const curlGrad = wctx.createLinearGradient(foldMidX, foldMidY, tipX, tipY);
  curlGrad.addColorStop(0, shadeHex(params.curlColor, -42));
  curlGrad.addColorStop(0.28, shadeHex(params.curlColor, 38));
  curlGrad.addColorStop(0.62, shadeHex(params.curlColor, 72));
  curlGrad.addColorStop(0.9, shadeHex(params.curlColor, 14));
  curlGrad.addColorStop(1, shadeHex(params.curlColor, -26));

  wctx.fillStyle = curlGrad;
  wctx.fill();

  wctx.strokeStyle = 'rgba(0,0,0,0.28)';
  wctx.lineWidth = Math.max(0.75, Math.min(2, Math.min(w, h) * 0.004));
  wctx.stroke();
  wctx.restore();

  // Transform back to selected corner orientation
  ctx.save();
  if (flipX || flipY) {
    ctx.translate(flipX ? w : 0, flipY ? h : 0);
    ctx.scale(flipX ? -1 : 1, flipY ? -1 : 1);
  }
  ctx.drawImage(work, 0, 0);
  ctx.restore();

  return out;
}

export function extractTargetPageCurlForUi(target: fabric.FabricObject | null): {
  hasPageCurl: boolean;
  params: PageCurlParams;
} {
  if (!target) {
    return { hasPageCurl: false, params: { ...DEFAULT_PAGE_CURL_PARAMS } };
  }
  const cfg = (target as any).pageCurlConfig as Partial<PageCurlParams> | undefined;
  if (!cfg) {
    return { hasPageCurl: false, params: { ...DEFAULT_PAGE_CURL_PARAMS } };
  }
  return {
    hasPageCurl: true,
    params: sanitizePageCurlParams(cfg),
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
  let sourceId = typeof anyObj.pageCurlSourceId === 'string' ? anyObj.pageCurlSourceId : '';
  let sourceDataUrl =
    typeof anyObj.pageCurlSourceDataUrl === 'string' ? anyObj.pageCurlSourceDataUrl : '';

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
    sourceId = `pcurl_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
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

export async function applyPageCurlParamsToTarget(
  canvas: fabric.Canvas,
  target: fabric.FabricObject,
  rawParams: Partial<PageCurlParams>
): Promise<fabric.FabricObject> {
  const params = sanitizePageCurlParams(rawParams);
  if (isPureVectorWarpTarget(target) && !(target as any).pageCurlSourceDataUrl) {
    return applyVectorPageCurl(canvas, target, params);
  }
  const existingFlight = inFlightConversion.get(target);
  if (existingFlight) {
    const resolved = await existingFlight;
    return applyPageCurlParamsToTarget(canvas, resolved, params);
  }

  const anyTarget = target as any;

  if (target.type === 'image' && anyTarget.pageCurlSourceDataUrl) {
    const { sourceId, sourceDataUrl, srcCanvas } = await getSourceCanvasForTarget(target);
    const outCanvas = applyPageCurlToCanvas(srcCanvas, params);
    const imgTarget = target as fabric.FabricImage;
    imgTarget.setElement(outCanvas);
    imgTarget.set({
      dirty: true,
      objectCaching: false,
    });
    anyTarget.pageCurlSourceId = sourceId;
    anyTarget.pageCurlSourceDataUrl = sourceDataUrl;
    anyTarget.pageCurlConfig = { ...params };
    anyTarget.hasEffects = Boolean(
      params.enabled ||
        anyTarget.embossConfig?.enabled ||
        anyTarget.rotate3dConfig?.enabled ||
        anyTarget.cylinderConfig?.enabled
    );
    imgTarget.setCoords();
    canvas.requestRenderAll();
    return imgTarget;
  }

  const conversionPromise = (async (): Promise<fabric.FabricObject> => {
    let prePageCurlObjectJson: any = null;
    if (target.type !== 'activeselection') {
      try {
        prePageCurlObjectJson = target.toObject([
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
        ]);
      } catch {
        prePageCurlObjectJson = null;
      }
    }

    const bound = target.getBoundingRect();
    const { sourceId, sourceDataUrl, srcCanvas } = await getSourceCanvasForTarget(target);
    const outCanvas = applyPageCurlToCanvas(srcCanvas, params);

    const origIndex =
      target.type === 'activeselection'
        ? Math.max(0, canvas.getObjects().indexOf((target as fabric.ActiveSelection).getObjects()[0]))
        : Math.max(0, canvas.getObjects().indexOf(target));

    const origId = anyTarget.id;
    const origName = anyTarget.name || 'Page Curl Object';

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
    anyNew.pageCurlSourceId = sourceId;
    anyNew.pageCurlSourceDataUrl = sourceDataUrl;
    anyNew.pageCurlConfig = { ...params };
    anyNew.prePageCurlObjectJson = prePageCurlObjectJson;
    anyNew.hasEffects = params.enabled;
    if (origId) anyNew.id = origId;
    anyNew.name = origName.includes('Page Curl') ? origName : `${origName} (Page Curl)`;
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

export async function removePageCurlFromTarget(
  canvas: fabric.Canvas,
  target: fabric.FabricObject
): Promise<fabric.FabricObject> {
  const anyTarget = target as any;
  if (!anyTarget.pageCurlConfig && !anyTarget.pageCurlSourceDataUrl) {
    return target;
  }

  const origIndex = Math.max(0, canvas.getObjects().indexOf(target));
  const curBound = target.getBoundingRect();

  if (anyTarget.prePageCurlObjectJson) {
    try {
      const restoredList = await fabric.util.enlivenObjects([anyTarget.prePageCurlObjectJson]);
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
      // Fallback to un-curled source raster
    }
  }

  if (target.type === 'image' && anyTarget.pageCurlSourceDataUrl) {
    const { srcCanvas } = await getSourceCanvasForTarget(target);
    const imgTarget = target as fabric.FabricImage;
    imgTarget.setElement(srcCanvas);
    delete anyTarget.pageCurlConfig;
    delete anyTarget.pageCurlSourceDataUrl;
    delete anyTarget.pageCurlSourceId;
    delete anyTarget.prePageCurlObjectJson;
    anyTarget.hasEffects = Boolean(
      anyTarget.embossConfig?.enabled ||
        anyTarget.rotate3dConfig?.enabled ||
        anyTarget.cylinderConfig?.enabled
    );
    imgTarget.set({ dirty: true });
    imgTarget.setCoords();
    canvas.requestRenderAll();
    return imgTarget;
  }

  return target;
}
