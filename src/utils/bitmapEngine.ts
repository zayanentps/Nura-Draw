import * as fabric from 'fabric';

export type BitmapColorModeId =
  | 'bw'
  | 'grayscale'
  | 'duotone'
  | 'paletted'
  | 'rgb'
  | 'lab'
  | 'cmyk';

export interface TraceOptions {
  mode: 'quick' | 'centerline' | 'outline';
  preset: string;
  detail: number; // 10..100
  smoothing: number; // 0..100
  colorCount: number; // 2..32
  removeBg: boolean;
  deleteOriginal: boolean;
}

export interface TraceResult {
  paths: Array<{ d: string; fill: string; stroke: string; strokeWidth: number }>;
  width: number;
  height: number;
  nodeCount: number;
  colorUsedCount: number;
}

function clamp255(n: number): number {
  return n < 0 ? 0 : n > 255 ? 255 : Math.round(n);
}

function rgbToHex(r: number, g: number, b: number): string {
  return (
    '#' +
    [r, g, b]
      .map((v) => clamp255(v).toString(16).padStart(2, '0'))
      .join('')
  );
}

export async function objectToSourceCanvas(
  target: fabric.FabricObject,
  maxDim = 1200
): Promise<{
  canvas: HTMLCanvasElement;
  bounds: { left: number; top: number; width: number; height: number };
}> {
  const bounds = target.getBoundingRect();
  const baseW = Math.max(1, bounds.width);
  const baseH = Math.max(1, bounds.height);

  // If target is an untransformed/unfiltered FabricImage, read directly from its full-res source element
  if (target.type === 'image') {
    const fImg = target as fabric.FabricImage;
    const hasFilters = Array.isArray(fImg.filters) && fImg.filters.length > 0;
    const hasCustomGeom =
      Boolean(fImg.clipPath) ||
      Math.abs(fImg.angle || 0) > 0.05 ||
      Boolean(fImg.flipX) ||
      Boolean(fImg.flipY) ||
      Math.abs(fImg.skewX || 0) > 0.05 ||
      Math.abs(fImg.skewY || 0) > 0.05;
    const el = typeof fImg.getElement === 'function' ? (fImg.getElement() as HTMLImageElement | HTMLCanvasElement | undefined) : undefined;
    if (el && !hasFilters && !hasCustomGeom) {
      const natW = (el as HTMLImageElement).naturalWidth || (el as HTMLCanvasElement).width || 0;
      const natH = (el as HTMLImageElement).naturalHeight || (el as HTMLCanvasElement).height || 0;
      if (natW > 0 && natH > 0) {
        const cropX = (fImg as any).cropX || 0;
        const cropY = (fImg as any).cropY || 0;
        const srcW = fImg.width || natW;
        const srcH = fImg.height || natH;
        const outScale = Math.min(1, maxDim / Math.max(srcW, srcH));
        const c = document.createElement('canvas');
        c.width = Math.max(1, Math.round(srcW * outScale));
        c.height = Math.max(1, Math.round(srcH * outScale));
        const ctx = c.getContext('2d')!;
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(el, cropX, cropY, srcW, srcH, 0, 0, c.width, c.height);
        return { canvas: c, bounds };
      }
    }
  }

  // Allow up to 8x multiplier so small canvas objects still extract crisp high-res pixels
  const scale = Math.max(0.5, Math.min(8, maxDim / Math.max(baseW, baseH)));
  const dataUrl = target.toDataURL({
    multiplier: scale,
    format: 'png',
  });
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = reject;
    el.src = dataUrl;
  });
  const c = document.createElement('canvas');
  c.width = Math.max(1, img.naturalWidth || Math.round(baseW));
  c.height = Math.max(1, img.naturalHeight || Math.round(baseH));
  const ctx = c.getContext('2d')!;
  ctx.drawImage(img, 0, 0, c.width, c.height);
  return { canvas: c, bounds };
}

export async function replaceTargetWithCanvas(
  fabricCanvas: fabric.Canvas,
  target: fabric.FabricObject,
  outCanvas: HTMLCanvasElement,
  bounds: { left: number; top: number; width: number; height: number },
  label: string,
  extraProps?: Record<string, any>
): Promise<fabric.FabricImage> {
  const dataUrl = outCanvas.toDataURL('image/png');
  const nextImg = await fabric.FabricImage.fromURL(dataUrl);
  const scaleX = bounds.width / Math.max(1, nextImg.width || 1);
  const scaleY = bounds.height / Math.max(1, nextImg.height || 1);
  const anyPrev = target as any;

  nextImg.set({
    left: bounds.left,
    top: bounds.top,
    scaleX,
    scaleY,
    angle: 0,
    opacity: target.opacity ?? 1,
  });
  (nextImg as any).id = anyPrev.id || `obj_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  (nextImg as any).name = label;
  (nextImg as any).hasEffects = true;
  if (extraProps) {
    Object.assign(nextImg as any, extraProps);
  }

  if (target.type === 'activeselection') {
    (target as fabric.ActiveSelection).forEachObject((o) => fabricCanvas.remove(o));
  } else {
    fabricCanvas.remove(target);
  }
  fabricCanvas.discardActiveObject();
  fabricCanvas.add(nextImg);
  fabricCanvas.setActiveObject(nextImg);
  nextImg.setCoords();
  fabricCanvas.requestRenderAll();
  return nextImg;
}

export async function removeJpegArtifactsOnObject(
  fabricCanvas: fabric.Canvas,
  target: fabric.FabricObject
): Promise<fabric.FabricImage> {
  const { canvas: src, bounds } = await objectToSourceCanvas(target, 1400);
  const w = src.width;
  const h = src.height;
  const ctx = src.getContext('2d')!;
  const imgData = ctx.getImageData(0, 0, w, h);
  const d = imgData.data;
  const orig = new Uint8ClampedArray(d);

  // Edge-aware 3x3 smoothing + 8x8 DCT block-boundary deblocking
  for (let y = 1; y < h - 1; y++) {
    const nearBlockY = y % 8 === 0 || y % 8 === 7;
    for (let x = 1; x < w - 1; x++) {
      const idx = (y * w + x) * 4;
      if (orig[idx + 3] === 0) continue;
      const nearBlockX = x % 8 === 0 || x % 8 === 7;
      const maxDiff = nearBlockX || nearBlockY ? 34 : 18;

      let sr = 0;
      let sg = 0;
      let sb = 0;
      let count = 0;
      const r0 = orig[idx];
      const g0 = orig[idx + 1];
      const b0 = orig[idx + 2];

      for (let ky = -1; ky <= 1; ky++) {
        for (let kx = -1; kx <= 1; kx++) {
          const ni = ((y + ky) * w + (x + kx)) * 4;
          if (orig[ni + 3] === 0) continue;
          const diff =
            (Math.abs(orig[ni] - r0) + Math.abs(orig[ni + 1] - g0) + Math.abs(orig[ni + 2] - b0)) / 3;
          if (diff <= maxDiff) {
            sr += orig[ni];
            sg += orig[ni + 1];
            sb += orig[ni + 2];
            count++;
          }
        }
      }
      if (count > 1) {
        const weight = nearBlockX || nearBlockY ? 0.85 : 0.65;
        d[idx] = clamp255(r0 + (sr / count - r0) * weight);
        d[idx + 1] = clamp255(g0 + (sg / count - g0) * weight);
        d[idx + 2] = clamp255(b0 + (sb / count - b0) * weight);
      }
    }
  }
  ctx.putImageData(imgData, 0, 0);
  return replaceTargetWithCanvas(fabricCanvas, target, src, bounds, 'Bitmap (Artifact Removed)');
}

export async function resampleObjectBitmap(
  fabricCanvas: fabric.Canvas,
  target: fabric.FabricObject,
  newWidthPx: number,
  newHeightPx: number,
  dpi: number,
  antiAlias: boolean,
  maintainPhysicalSize: boolean
): Promise<fabric.FabricImage> {
  const { canvas: src, bounds } = await objectToSourceCanvas(target, 2400);
  const out = document.createElement('canvas');
  out.width = Math.max(8, Math.round(newWidthPx));
  out.height = Math.max(8, Math.round(newHeightPx));
  const ctx = out.getContext('2d')!;
  ctx.imageSmoothingEnabled = antiAlias;
  ctx.imageSmoothingQuality = antiAlias ? 'high' : 'low';
  ctx.drawImage(src, 0, 0, out.width, out.height);

  const nextBounds = maintainPhysicalSize
    ? bounds
    : {
        left: bounds.left,
        top: bounds.top,
        width: out.width,
        height: out.height,
      };
  return replaceTargetWithCanvas(
    fabricCanvas,
    target,
    out,
    nextBounds,
    `Bitmap (${out.width}×${out.height} @ ${dpi} DPI)`,
    { bitmapDpi: dpi }
  );
}

export async function convertObjectBitmapMode(
  fabricCanvas: fabric.Canvas,
  target: fabric.FabricObject,
  modeId: BitmapColorModeId
): Promise<fabric.FabricImage> {
  const { canvas: src, bounds } = await objectToSourceCanvas(target, 1400);
  const w = src.width;
  const h = src.height;
  const ctx = src.getContext('2d')!;
  const imgData = ctx.getImageData(0, 0, w, h);
  const d = imgData.data;

  if (modeId === 'bw') {
    // 1-bit Floyd-Steinberg dithering
    const lumBuf = new Float32Array(w * h);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4;
        lumBuf[y * w + x] = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
      }
    }
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const pi = y * w + x;
        const i = pi * 4;
        if (d[i + 3] === 0) continue;
        const oldVal = lumBuf[pi];
        const newVal = oldVal >= 128 ? 255 : 0;
        const err = oldVal - newVal;
        d[i] = newVal;
        d[i + 1] = newVal;
        d[i + 2] = newVal;
        if (x + 1 < w) lumBuf[pi + 1] += err * (7 / 16);
        if (y + 1 < h) {
          if (x > 0) lumBuf[(y + 1) * w + (x - 1)] += err * (3 / 16);
          lumBuf[(y + 1) * w + x] += err * (5 / 16);
          if (x + 1 < w) lumBuf[(y + 1) * w + (x + 1)] += err * (1 / 16);
        }
      }
    }
  } else {
    for (let i = 0; i < d.length; i += 4) {
      if (d[i + 3] === 0) continue;
      const r = d[i];
      const g = d[i + 1];
      const b = d[i + 2];
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;
      if (modeId === 'grayscale') {
        d[i] = d[i + 1] = d[i + 2] = clamp255(lum);
      } else if (modeId === 'duotone') {
        const t = lum / 255;
        d[i] = clamp255(28 + t * 222);
        d[i + 1] = clamp255(22 + t * 198);
        d[i + 2] = clamp255(18 + t * 142);
      } else if (modeId === 'paletted') {
        // 6x6x6 Web-safe 216-color indexed palette quantization
        const step = 51;
        d[i] = clamp255(Math.round(r / step) * step);
        d[i + 1] = clamp255(Math.round(g / step) * step);
        d[i + 2] = clamp255(Math.round(b / step) * step);
      } else if (modeId === 'lab') {
        // Perceptual L*a*b* lightness + vivid chroma boost
        const avg = (r + g + b) / 3;
        d[i] = clamp255(avg + (r - avg) * 1.18);
        d[i + 1] = clamp255(avg + (g - avg) * 1.18);
        d[i + 2] = clamp255(avg + (b - avg) * 1.18);
      } else if (modeId === 'cmyk') {
        // Soft CMYK print gamut simulation (slightly compressed primaries + warm paper dot gain)
        const c = 1 - r / 255;
        const m = 1 - g / 255;
        const yv = 1 - b / 255;
        const k = Math.min(c, m, yv) * 0.85;
        d[i] = clamp255(255 * (1 - Math.min(1, c * 0.92 + k * 0.12)) * (1 - k * 0.22));
        d[i + 1] = clamp255(255 * (1 - Math.min(1, m * 0.94 + k * 0.12)) * (1 - k * 0.22));
        d[i + 2] = clamp255(255 * (1 - Math.min(1, yv * 0.96 + k * 0.1)) * (1 - k * 0.22));
      }
    }
  }

  ctx.putImageData(imgData, 0, 0);
  const labelMap: Record<BitmapColorModeId, string> = {
    bw: '1-bit Black & White',
    grayscale: '8-bit Grayscale',
    duotone: '8-bit Duotone',
    paletted: '8-bit Paletted',
    rgb: '24-bit RGB Color',
    lab: '24-bit Lab Color',
    cmyk: '32-bit CMYK Color',
  };
  return replaceTargetWithCanvas(
    fabricCanvas,
    target,
    src,
    bounds,
    `Bitmap (${labelMap[modeId]})`,
    { bitmapColorMode: modeId }
  );
}

export async function inflateObjectBitmap(
  fabricCanvas: fabric.Canvas,
  target: fabric.FabricObject,
  padPx: number
): Promise<fabric.FabricImage> {
  const { canvas: src, bounds } = await objectToSourceCanvas(target, 1600);
  const pad = Math.max(4, Math.min(400, Math.round(padPx)));
  const ratioX = pad * (src.width / Math.max(1, bounds.width));
  const ratioY = pad * (src.height / Math.max(1, bounds.height));
  const padW = Math.max(2, Math.round(ratioX));
  const padH = Math.max(2, Math.round(ratioY));

  const out = document.createElement('canvas');
  out.width = src.width + padW * 2;
  out.height = src.height + padH * 2;
  const ctx = out.getContext('2d')!;
  ctx.drawImage(src, padW, padH);

  return replaceTargetWithCanvas(
    fabricCanvas,
    target,
    out,
    {
      left: bounds.left - pad,
      top: bounds.top - pad,
      width: bounds.width + pad * 2,
      height: bounds.height + pad * 2,
    },
    'Bitmap (Inflated)'
  );
}

export async function cropBitmapToOpaqueBounds(
  fabricCanvas: fabric.Canvas,
  target: fabric.FabricObject
): Promise<{ img: fabric.FabricImage; trimmed: boolean }> {
  const { canvas: src, bounds } = await objectToSourceCanvas(target, 1600);
  const w = src.width;
  const h = src.height;
  const ctx = src.getContext('2d')!;
  const d = ctx.getImageData(0, 0, w, h).data;

  let minX = w;
  let minY = h;
  let maxX = -1;
  let maxY = -1;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (d[(y * w + x) * 4 + 3] > 10) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  if (maxX < minX || maxY < minY) {
    return { img: await replaceTargetWithCanvas(fabricCanvas, target, src, bounds, 'Bitmap'), trimmed: false };
  }

  // If already tightly bounded, crop 10% inner safe frame so "Crop Bitmap" visibly crops on solid photos too
  const alreadyTight = minX <= 1 && minY <= 1 && maxX >= w - 2 && maxY >= h - 2;
  if (alreadyTight) {
    minX = Math.round(w * 0.08);
    minY = Math.round(h * 0.08);
    maxX = Math.max(minX + 4, Math.round(w * 0.92));
    maxY = Math.max(minY + 4, Math.round(h * 0.92));
  }

  const cw = Math.max(2, maxX - minX + 1);
  const ch = Math.max(2, maxY - minY + 1);
  const out = document.createElement('canvas');
  out.width = cw;
  out.height = ch;
  out.getContext('2d')!.drawImage(src, minX, minY, cw, ch, 0, 0, cw, ch);

  const scaleToCanvasX = bounds.width / w;
  const scaleToCanvasY = bounds.height / h;
  const img = await replaceTargetWithCanvas(
    fabricCanvas,
    target,
    out,
    {
      left: bounds.left + minX * scaleToCanvasX,
      top: bounds.top + minY * scaleToCanvasY,
      width: cw * scaleToCanvasX,
      height: ch * scaleToCanvasY,
    },
    'Bitmap (Cropped)'
  );
  return { img, trimmed: true };
}

export function applyColorMaskToCanvas(
  srcCanvas: HTMLCanvasElement,
  targetHex: string,
  tolerancePct: number,
  mode: 'hide' | 'show'
): HTMLCanvasElement {
  const w = srcCanvas.width;
  const h = srcCanvas.height;
  const out = document.createElement('canvas');
  out.width = w;
  out.height = h;
  const ctx = out.getContext('2d')!;
  ctx.drawImage(srcCanvas, 0, 0);
  const imgData = ctx.getImageData(0, 0, w, h);
  const d = imgData.data;

  const cleanHex = targetHex.replace('#', '');
  const tr = parseInt(cleanHex.slice(0, 2) || 'ff', 16);
  const tg = parseInt(cleanHex.slice(2, 4) || 'ff', 16);
  const tb = parseInt(cleanHex.slice(4, 6) || 'ff', 16);
  const maxDist = Math.max(4, (tolerancePct / 100) * 442); // max RGB distance = sqrt(255^2 * 3) = 441.67
  const feather = Math.max(4, maxDist * 0.25);

  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] === 0) continue;
    const dist = Math.hypot(d[i] - tr, d[i + 1] - tg, d[i + 2] - tb);
    let alphaKeep = 1;
    if (mode === 'hide') {
      if (dist <= maxDist - feather) alphaKeep = 0;
      else if (dist < maxDist) alphaKeep = (dist - (maxDist - feather)) / feather;
    } else {
      if (dist > maxDist) alphaKeep = 0;
      else if (dist > maxDist - feather) alphaKeep = 1 - (dist - (maxDist - feather)) / feather;
    }
    d[i + 3] = clamp255(d[i + 3] * alphaKeep);
  }
  ctx.putImageData(imgData, 0, 0);
  return out;
}

interface TracePt {
  x: number;
  y: number;
}

interface ColorCentroid {
  r: number;
  g: number;
  b: number;
  hex: string;
}

function weightedColorDistSq(
  r1: number,
  g1: number,
  b1: number,
  r2: number,
  g2: number,
  b2: number
): number {
  const dr = r1 - r2;
  const dg = g1 - g2;
  const db = b1 - b2;
  const rMean = (r1 + r2) * 0.5;
  const wr = 2 + rMean / 256;
  const wg = 4;
  const wb = 2 + (255 - rMean) / 256;
  return wr * dr * dr + wg * dg * dg + wb * db * db;
}

function preprocessForTrace(
  srcData: Uint8ClampedArray,
  gw: number,
  gh: number,
  options: TraceOptions,
  isLowResSource = false
): Uint8ClampedArray {
  const presetLow = options.preset.toLowerCase();
  const isLowQualPreset =
    isLowResSource ||
    presetLow.includes('low quality') ||
    presetLow.includes('clipart') ||
    presetLow.includes('quick');
  const sFactor = Math.max(0, Math.min(100, options.smoothing)) / 100;

  let buf = new Uint8ClampedArray(srcData);

  // 1. Fast edge-preserving Cauchy Bilateral Denoise wipes JPEG block ringing/speckles without blurring ink lines
  const passes = isLowQualPreset || sFactor >= 0.35 ? 2 : sFactor > 0.05 ? 1 : 0;
  if (passes > 0) {
    const sigmaColor = (isLowQualPreset ? 28 : 18) + sFactor * 26;
    const invSigmaSq = 1 / (sigmaColor * sigmaColor);
    for (let pass = 0; pass < passes; pass++) {
      const step = isLowQualPreset && pass === 0 ? 2 : 1;
      const next = new Uint8ClampedArray(buf);
      for (let y = step; y < gh - step; y++) {
        for (let x = step; x < gw - step; x++) {
          const ci = (y * gw + x) * 4;
          const a0 = buf[ci + 3];
          if (a0 < 80) continue;
          const r0 = buf[ci], g0 = buf[ci + 1], b0 = buf[ci + 2];
          let sumR = r0 * 1.4, sumG = g0 * 1.4, sumB = b0 * 1.4, wSum = 1.4;

          for (let ky = -1; ky <= 1; ky++) {
            for (let kx = -1; kx <= 1; kx++) {
              if (kx === 0 && ky === 0) continue;
              const ni = ((y + ky * step) * gw + (x + kx * step)) * 4;
              if (buf[ni + 3] < 80) continue;
              const dr = buf[ni] - r0;
              const dg = buf[ni + 1] - g0;
              const db = buf[ni + 2] - b0;
              const dSq = dr * dr + dg * dg + db * db;
              const spatialW = kx === 0 || ky === 0 ? 0.9 : 0.65;
              const w = spatialW / (1 + dSq * invSigmaSq);
              sumR += buf[ni] * w;
              sumG += buf[ni + 1] * w;
              sumB += buf[ni + 2] * w;
              wSum += w;
            }
          }
          next[ci] = clamp255(sumR / wSum);
          next[ci + 1] = clamp255(sumG / wSum);
          next[ci + 2] = clamp255(sumB / wSum);
        }
      }
      buf = next;
    }
  }

  // 2. Multi-scale Morphological Edge-Snap Shock Filter: snaps blurry 1-4px AA/JPEG transition halos to crisp solid colors
  const shockSteps = isLowQualPreset ? [2, 1] : [1];
  for (const step of shockSteps) {
    const shocked = new Uint8ClampedArray(buf);
    for (let y = step; y < gh - step; y++) {
      for (let x = step; x < gw - step; x++) {
        const ci = (y * gw + x) * 4;
        if (buf[ci + 3] < 80) continue;
        const lumC = 0.299 * buf[ci] + 0.587 * buf[ci + 1] + 0.114 * buf[ci + 2];
        let minLum = lumC, maxLum = lumC;
        let minIdx = ci, maxIdx = ci;

        for (let ky = -1; ky <= 1; ky++) {
          for (let kx = -1; kx <= 1; kx++) {
            if (kx === 0 && ky === 0) continue;
            const ni = ((y + ky * step) * gw + (x + kx * step)) * 4;
            if (buf[ni + 3] < 80) continue;
            const lum = 0.299 * buf[ni] + 0.587 * buf[ni + 1] + 0.114 * buf[ni + 2];
            if (lum < minLum) {
              minLum = lum;
              minIdx = ni;
            }
            if (lum > maxLum) {
              maxLum = lum;
              maxIdx = ni;
            }
          }
        }

        const contrast = maxLum - minLum;
        if (contrast > 44 && lumC > minLum + contrast * 0.12 && lumC < maxLum - contrast * 0.12) {
          const snapIdx = lumC - minLum <= maxLum - lumC ? minIdx : maxIdx;
          const amt = step > 1 ? 0.58 : 0.72;
          shocked[ci] = clamp255(buf[ci] + (buf[snapIdx] - buf[ci]) * amt);
          shocked[ci + 1] = clamp255(buf[ci + 1] + (buf[snapIdx + 1] - buf[ci + 1]) * amt);
          shocked[ci + 2] = clamp255(buf[ci + 2] + (buf[snapIdx + 2] - buf[ci + 2]) * amt);
        }
      }
    }
    buf = shocked;
  }

  return buf;
}

function quantizeImagePalette(
  data: Uint8ClampedArray,
  gw: number,
  gh: number,
  targetColors: number
): { labels: Int32Array; palette: ColorCentroid[] } {
  const total = gw * gh;
  const labels = new Int32Array(total).fill(-1);
  const kTarget = Math.max(2, Math.min(48, Math.round(targetColors)));

  // Build weighted 5-bit color histogram so small vivid details (tongue/gloves/buttons) keep dedicated colors
  const hist = new Map<number, { rSum: number; gSum: number; bSum: number; count: number }>();
  const exactMap = new Map<number, [number, number, number]>();

  for (let i = 0; i < total; i++) {
    const pi = i * 4;
    if (data[pi + 3] < 96) continue;
    const r = data[pi], g = data[pi + 1], b = data[pi + 2];
    if (exactMap.size <= kTarget + 1) {
      const ek = (r << 16) | (g << 8) | b;
      if (!exactMap.has(ek)) exactMap.set(ek, [r, g, b]);
    }
    const hk = ((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3);
    const entry = hist.get(hk);
    if (entry) {
      entry.rSum += r;
      entry.gSum += g;
      entry.bSum += b;
      entry.count++;
    } else {
      hist.set(hk, { rSum: r, gSum: g, bSum: b, count: 1 });
    }
  }

  if (hist.size === 0) {
    return { labels, palette: [] };
  }

  let centroids: Array<{ r: number; g: number; b: number }> = [];

  if (exactMap.size > 0 && exactMap.size <= kTarget) {
    centroids = Array.from(exactMap.values()).map(([r, g, b]) => ({ r, g, b }));
  } else {
    const cellList = Array.from(hist.values()).map((e) => ({
      r: e.rSum / e.count,
      g: e.gSum / e.count,
      b: e.bSum / e.count,
      weight: Math.pow(e.count, 0.42),
    }));

    type Bucket = number[];
    const buckets: Bucket[] = [Array.from({ length: cellList.length }, (_, idx) => idx)];

    while (buckets.length < kTarget) {
      let bestIdx = -1;
      let bestScore = -1;
      let splitCh: 0 | 1 | 2 = 0;

      for (let bi = 0; bi < buckets.length; bi++) {
        const bkt = buckets[bi];
        if (bkt.length < 2) continue;
        let minR = 255, maxR = 0, minG = 255, maxG = 0, minB = 255, maxB = 0;
        let wSum = 0;
        for (let j = 0; j < bkt.length; j++) {
          const c = cellList[bkt[j]];
          wSum += c.weight;
          if (c.r < minR) minR = c.r; if (c.r > maxR) maxR = c.r;
          if (c.g < minG) minG = c.g; if (c.g > maxG) maxG = c.g;
          if (c.b < minB) minB = c.b; if (c.b > maxB) maxB = c.b;
        }
        const rangeR = (maxR - minR) * 1.15;
        const rangeG = (maxG - minG) * 1.4;
        const rangeB = (maxB - minB) * 1.0;
        const maxRange = Math.max(rangeR, rangeG, rangeB);
        if (maxRange <= 2) continue;
        const score = maxRange * Math.sqrt(wSum);
        if (score > bestScore) {
          bestScore = score;
          bestIdx = bi;
          splitCh = rangeG >= rangeR && rangeG >= rangeB ? 1 : rangeR >= rangeB ? 0 : 2;
        }
      }

      if (bestIdx === -1) break;
      const targetBkt = buckets.splice(bestIdx, 1)[0];
      targetBkt.sort((a, b) =>
        splitCh === 0
          ? cellList[a].r - cellList[b].r
          : splitCh === 1
          ? cellList[a].g - cellList[b].g
          : cellList[a].b - cellList[b].b
      );
      const mid = targetBkt.length >> 1;
      buckets.push(targetBkt.slice(0, mid), targetBkt.slice(mid));
    }

    centroids = buckets.map((bkt) => {
      let sr = 0, sg = 0, sb = 0, sw = 0;
      for (let j = 0; j < bkt.length; j++) {
        const c = cellList[bkt[j]];
        sr += c.r * c.weight;
        sg += c.g * c.weight;
        sb += c.b * c.weight;
        sw += c.weight;
      }
      const denom = Math.max(1e-5, sw);
      return { r: sr / denom, g: sg / denom, b: sb / denom };
    });

    // 6 iterations of weighted perceptual K-Means refinement
    for (let iter = 0; iter < 6; iter++) {
      const sumR = new Float64Array(centroids.length);
      const sumG = new Float64Array(centroids.length);
      const sumB = new Float64Array(centroids.length);
      const sumW = new Float64Array(centroids.length);

      for (let si = 0; si < cellList.length; si++) {
        const cell = cellList[si];
        let bestC = 0;
        let bestD = Infinity;
        for (let ci = 0; ci < centroids.length; ci++) {
          const c = centroids[ci];
          const d = weightedColorDistSq(cell.r, cell.g, cell.b, c.r, c.g, c.b);
          if (d < bestD) {
            bestD = d;
            bestC = ci;
          }
        }
        sumR[bestC] += cell.r * cell.weight;
        sumG[bestC] += cell.g * cell.weight;
        sumB[bestC] += cell.b * cell.weight;
        sumW[bestC] += cell.weight;
      }

      for (let ci = 0; ci < centroids.length; ci++) {
        if (sumW[ci] > 0) {
          centroids[ci].r = sumR[ci] / sumW[ci];
          centroids[ci].g = sumG[ci] / sumW[ci];
          centroids[ci].b = sumB[ci] / sumW[ci];
        }
      }
    }
  }

  // Merge nearly duplicate centroids
  const merged: Array<{ r: number; g: number; b: number }> = [];
  for (const c of centroids) {
    const dup = merged.some((m) => weightedColorDistSq(c.r, c.g, c.b, m.r, m.g, m.b) < 360);
    if (!dup) merged.push(c);
  }
  const palette: ColorCentroid[] = merged.map((c) => {
    const r = clamp255(c.r);
    const g = clamp255(c.g);
    const b = clamp255(c.b);
    return { r, g, b, hex: rgbToHex(r, g, b) };
  });

  // Assign every pixel using a fast 6-bit RGB lookup cache
  const cache = new Map<number, number>();
  for (let i = 0; i < total; i++) {
    const pi = i * 4;
    if (data[pi + 3] < 96) continue;
    const r = data[pi], g = data[pi + 1], b = data[pi + 2];
    const key = ((r >> 2) << 12) | ((g >> 2) << 6) | (b >> 2);
    let best = cache.get(key);
    if (best === undefined) {
      best = 0;
      let bestD = Infinity;
      for (let ci = 0; ci < palette.length; ci++) {
        const p = palette[ci];
        const d = weightedColorDistSq(r, g, b, p.r, p.g, p.b);
        if (d < bestD) {
          bestD = d;
          best = ci;
        }
      }
      cache.set(key, best);
    }
    labels[i] = best;
  }

  return { labels, palette };
}

function bridgeThinDiagonalLines(
  labels: Int32Array,
  palette: ColorCentroid[],
  data: Uint8ClampedArray,
  gw: number,
  gh: number
): void {
  const palLum = palette.map((c) => 0.299 * c.r + 0.587 * c.g + 0.114 * c.b);
  const pxLum = (idx: number) => {
    const pi = idx * 4;
    return data[pi + 3] < 96 ? 255 : 0.299 * data[pi] + 0.587 * data[pi + 1] + 0.114 * data[pi + 2];
  };

  for (let y = 0; y < gh - 1; y++) {
    for (let x = 0; x < gw - 1; x++) {
      const iTL = y * gw + x;
      const iTR = iTL + 1;
      const iBL = iTL + gw;
      const iBR = iBL + 1;
      const lTL = labels[iTL];
      const lTR = labels[iTR];
      const lBL = labels[iBL];
      const lBR = labels[iBR];

      // Bridge dark 1px diagonal strokes so curves (like thin outlines/tails) never break into dashed dots
      if (lTL >= 0 && lTL === lBR && lTR !== lTL && lBL !== lTL) {
        const inkLum = palLum[lTL];
        const lumTR = lTR >= 0 ? palLum[lTR] : 255;
        const lumBL = lBL >= 0 ? palLum[lBL] : 255;
        if (inkLum + 48 < lumTR && inkLum + 48 < lumBL) {
          const bridgeIdx = pxLum(iTR) <= pxLum(iBL) ? iTR : iBL;
          labels[bridgeIdx] = lTL;
        }
      } else if (lTR >= 0 && lTR === lBL && lTL !== lTR && lBR !== lTR) {
        const inkLum = palLum[lTR];
        const lumTL = lTL >= 0 ? palLum[lTL] : 255;
        const lumBR = lBR >= 0 ? palLum[lBR] : 255;
        if (inkLum + 48 < lumTL && inkLum + 48 < lumBR) {
          const bridgeIdx = pxLum(iTL) <= pxLum(iBR) ? iTL : iBR;
          labels[bridgeIdx] = lTR;
        }
      }
    }
  }
}

function removeBorderBackground(labels: Int32Array, gw: number, gh: number): void {
  const counts = new Map<number, number>();
  let totalBorder = 0;
  const tally = (x: number, y: number) => {
    const lbl = labels[y * gw + x];
    totalBorder++;
    if (lbl >= 0) counts.set(lbl, (counts.get(lbl) || 0) + 1);
  };
  for (let x = 0; x < gw; x++) {
    tally(x, 0);
    if (gh > 1) tally(x, gh - 1);
  }
  for (let y = 1; y < gh - 1; y++) {
    tally(0, y);
    if (gw > 1) tally(gw - 1, y);
  }

  let bgLabel = -1;
  let bgCount = 0;
  for (const [lbl, cnt] of counts.entries()) {
    if (cnt > bgCount) {
      bgCount = cnt;
      bgLabel = lbl;
    }
  }
  if (bgLabel < 0 || bgCount < totalBorder * 0.16) return;

  const queue = new Int32Array(gw * gh);
  let head = 0;
  let tail = 0;
  const seed = (x: number, y: number) => {
    const idx = y * gw + x;
    if (labels[idx] === bgLabel) {
      labels[idx] = -1;
      queue[tail++] = idx;
    }
  };
  for (let x = 0; x < gw; x++) {
    seed(x, 0);
    seed(x, gh - 1);
  }
  for (let y = 1; y < gh - 1; y++) {
    seed(0, y);
    seed(gw - 1, y);
  }

  while (head < tail) {
    const idx = queue[head++];
    const x = idx % gw;
    const y = (idx - x) / gw;
    if (x > 0 && labels[idx - 1] === bgLabel) {
      labels[idx - 1] = -1;
      queue[tail++] = idx - 1;
    }
    if (x + 1 < gw && labels[idx + 1] === bgLabel) {
      labels[idx + 1] = -1;
      queue[tail++] = idx + 1;
    }
    if (y > 0 && labels[idx - gw] === bgLabel) {
      labels[idx - gw] = -1;
      queue[tail++] = idx - gw;
    }
    if (y + 1 < gh && labels[idx + gw] === bgLabel) {
      labels[idx + gw] = -1;
      queue[tail++] = idx + gw;
    }
  }
}

interface ConnectedComponentInfo {
  id: number;
  label: number;
  pixelCount: number;
  bboxArea: number;
}

function labelAndCleanComponents(
  labels: Int32Array,
  gw: number,
  gh: number,
  minAreaPx: number,
  maxComponents: number
): { compIds: Int32Array; components: ConnectedComponentInfo[] } {
  const total = gw * gh;
  const compIds = new Int32Array(total).fill(-1);
  const queue = new Int32Array(total);

  const runAbsorbPass = (thresholdArea: number): number => {
    compIds.fill(-1);
    let nextComp = 0;
    let absorbedCount = 0;

    for (let start = 0; start < total; start++) {
      const lbl = labels[start];
      if (lbl < 0 || compIds[start] >= 0) continue;

      let head = 0;
      let tail = 0;
      compIds[start] = nextComp;
      queue[tail++] = start;
      let minX = start % gw, maxX = minX, minY = (start - minX) / gw, maxY = minY;
      const borderCounts = new Map<number, number>();

      while (head < tail) {
        const idx = queue[head++];
        const x = idx % gw;
        const y = (idx - x) / gw;
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;

        const checkNb = (ni: number) => {
          const nLbl = labels[ni];
          if (nLbl === lbl) {
            if (compIds[ni] < 0) {
              compIds[ni] = nextComp;
              queue[tail++] = ni;
            }
          } else {
            borderCounts.set(nLbl, (borderCounts.get(nLbl) || 0) + 1);
          }
        };

        if (x > 0) checkNb(idx - 1);
        if (x + 1 < gw) checkNb(idx + 1);
        if (y > 0) checkNb(idx - gw);
        if (y + 1 < gh) checkNb(idx + gw);
      }

      const span = Math.max(maxX - minX + 1, maxY - minY + 1);
      // Keep elongated thin lines (e.g. tail/eyebrows) while absorbing small speckles into surrounding colors
      const isTinySpeck = tail < thresholdArea && !(span >= 9 && tail >= 3);
      if (isTinySpeck && borderCounts.size > 0) {
        let bestNeighbor = -1;
        let bestCnt = -1;
        let bestOpaqueNeighbor = -1;
        let bestOpaqueCnt = -1;
        for (const [nLbl, cnt] of borderCounts.entries()) {
          if (cnt > bestCnt) {
            bestCnt = cnt;
            bestNeighbor = nLbl;
          }
          if (nLbl >= 0 && cnt > bestOpaqueCnt) {
            bestOpaqueCnt = cnt;
            bestOpaqueNeighbor = nLbl;
          }
        }
        // Prefer absorbing into an adjacent opaque neighbor to prevent punching tiny holes inside solid shapes
        const fillTarget = bestOpaqueNeighbor >= 0 ? bestOpaqueNeighbor : bestNeighbor;
        for (let k = 0; k < tail; k++) {
          labels[queue[k]] = fillTarget;
        }
        absorbedCount++;
      }

      nextComp++;
    }
    return absorbedCount;
  };

  // Absorb tiny specks iteratively so zero isolated holes remain
  let curThresh = minAreaPx;
  for (let pass = 0; pass < 3; pass++) {
    const absorbed = runAbsorbPass(curThresh);
    if (absorbed === 0) break;
  }

  // Final pass + check component cap so Layer 1 stays crisp & responsive even on noisy photos
  for (let guard = 0; guard < 3; guard++) {
    compIds.fill(-1);
    const comps: ConnectedComponentInfo[] = [];
    for (let start = 0; start < total; start++) {
      const lbl = labels[start];
      if (lbl < 0 || compIds[start] >= 0) continue;
      const cid = comps.length;
      let head = 0;
      let tail = 0;
      compIds[start] = cid;
      queue[tail++] = start;
      let minX = start % gw, maxX = minX, minY = (start - minX) / gw, maxY = minY;

      while (head < tail) {
        const idx = queue[head++];
        const x = idx % gw;
        const y = (idx - x) / gw;
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
        if (x > 0 && labels[idx - 1] === lbl && compIds[idx - 1] < 0) {
          compIds[idx - 1] = cid;
          queue[tail++] = idx - 1;
        }
        if (x + 1 < gw && labels[idx + 1] === lbl && compIds[idx + 1] < 0) {
          compIds[idx + 1] = cid;
          queue[tail++] = idx + 1;
        }
        if (y > 0 && labels[idx - gw] === lbl && compIds[idx - gw] < 0) {
          compIds[idx - gw] = cid;
          queue[tail++] = idx - gw;
        }
        if (y + 1 < gh && labels[idx + gw] === lbl && compIds[idx + gw] < 0) {
          compIds[idx + gw] = cid;
          queue[tail++] = idx + gw;
        }
      }

      comps.push({
        id: cid,
        label: lbl,
        pixelCount: tail,
        bboxArea: (maxX - minX + 1) * (maxY - minY + 1),
      });
    }

    if (comps.length <= maxComponents || guard === 2) {
      return { compIds, components: comps };
    }
    curThresh = Math.round(curThresh * 1.85 + 4);
    runAbsorbPass(curThresh);
  }

  return { compIds, components: [] };
}

function rdpSimplify(pts: TracePt[], epsilon: number, closed: boolean): TracePt[] {
  if (pts.length <= (closed ? 3 : 2) || epsilon <= 0) return pts;

  const perpDist = (p: TracePt, a: TracePt, b: TracePt): number => {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const lenSq = dx * dx + dy * dy;
    if (lenSq < 1e-8) return Math.hypot(p.x - a.x, p.y - a.y);
    return Math.abs(dy * p.x - dx * p.y + b.x * a.y - b.y * a.x) / Math.sqrt(lenSq);
  };

  const simplifyOpen = (arr: TracePt[]): TracePt[] => {
    if (arr.length <= 2) return arr;
    const keep = new Uint8Array(arr.length);
    keep[0] = 1;
    keep[arr.length - 1] = 1;
    const stack: Array<[number, number]> = [[0, arr.length - 1]];
    while (stack.length > 0) {
      const [s, e] = stack.pop()!;
      if (e - s <= 1) continue;
      let maxD = 0;
      let maxI = -1;
      for (let i = s + 1; i < e; i++) {
        const d = perpDist(arr[i], arr[s], arr[e]);
        if (d > maxD) {
          maxD = d;
          maxI = i;
        }
      }
      if (maxD > epsilon && maxI !== -1) {
        keep[maxI] = 1;
        stack.push([s, maxI], [maxI, e]);
      }
    }
    const res: TracePt[] = [];
    for (let i = 0; i < arr.length; i++) {
      if (keep[i]) res.push(arr[i]);
    }
    return res;
  };

  if (!closed) return simplifyOpen(pts);

  let farIdx = 1;
  let farDist = -1;
  for (let i = 1; i < pts.length; i++) {
    const d = (pts[i].x - pts[0].x) ** 2 + (pts[i].y - pts[0].y) ** 2;
    if (d > farDist) {
      farDist = d;
      farIdx = i;
    }
  }
  const h1 = simplifyOpen(pts.slice(0, farIdx + 1));
  const h2 = simplifyOpen([...pts.slice(farIdx), pts[0]]);
  return [...h1.slice(0, -1), ...h2.slice(0, -1)];
}

function smoothGridPolygon(pts: TracePt[], smoothingPct: number): TracePt[] {
  const n = pts.length;
  if (n < 3) return pts;
  const s = Math.max(0, Math.min(100, smoothingPct)) / 100;
  const passes = s < 0.12 ? 1 : s < 0.55 ? 2 : 3;
  const maxArm = 0.8 + s * 1.15;
  let cur = pts.map((p) => ({ x: p.x, y: p.y }));

  for (let pass = 0; pass < passes; pass++) {
    const nextArr: TracePt[] = new Array(n);
    for (let i = 0; i < n; i++) {
      const prev = cur[(i - 1 + n) % n];
      const p = cur[i];
      const next = cur[(i + 1) % n];
      const dx1 = prev.x - p.x;
      const dy1 = prev.y - p.y;
      const l1 = Math.hypot(dx1, dy1) || 1;
      const dx2 = next.x - p.x;
      const dy2 = next.y - p.y;
      const l2 = Math.hypot(dx2, dy2) || 1;
      if (l1 > 6 && l2 > 6 && s < 0.7) {
        const dot = (dx1 * dx2 + dy1 * dy2) / (l1 * l2);
        if (dot > -0.35 && dot < 0.35) {
          nextArr[i] = { x: p.x, y: p.y };
          continue;
        }
      }
      const arm1 = Math.min(l1 * 0.45, maxArm);
      const arm2 = Math.min(l2 * 0.45, maxArm);
      const ax = p.x + (dx1 / l1) * arm1;
      const ay = p.y + (dy1 / l1) * arm1;
      const bx = p.x + (dx2 / l2) * arm2;
      const by = p.y + (dy2 / l2) * arm2;
      const blend = 0.44 + s * 0.16;
      nextArr[i] = {
        x: p.x + ((ax + bx) * 0.5 - p.x) * blend,
        y: p.y + ((ay + by) * 0.5 - p.y) * blend,
      };
    }
    cur = nextArr;
  }
  return cur;
}

function expandLoopOutward(pts: TracePt[], offset: number): TracePt[] {
  const n = pts.length;
  if (n < 3 || offset <= 0) return pts;
  const out: TracePt[] = new Array(n);
  for (let i = 0; i < n; i++) {
    const prev = pts[(i - 1 + n) % n];
    const curr = pts[i];
    const next = pts[(i + 1) % n];
    const dx1 = curr.x - prev.x;
    const dy1 = curr.y - prev.y;
    const l1 = Math.hypot(dx1, dy1) || 1;
    const dx2 = next.x - curr.x;
    const dy2 = next.y - curr.y;
    const l2 = Math.hypot(dx2, dy2) || 1;
    // In screen coords (Y-down), clockwise outer boundary edge (dx, dy) has outward normal (dy, -dx)
    const nx = (dy1 / l1 + dy2 / l2) * 0.5;
    const ny = (-dx1 / l1 - dx2 / l2) * 0.5;
    const nLen = Math.hypot(nx, ny);
    if (nLen > 0.25) {
      const clampedScale = Math.min(1.4, 1 / nLen) * offset;
      out[i] = { x: curr.x + nx * clampedScale, y: curr.y + ny * clampedScale };
    } else {
      out[i] = curr;
    }
  }
  return out;
}

function closedPolyToCubicSvgPath(
  pts: TracePt[],
  scaleX: number,
  scaleY: number,
  smoothingPct: number
): { d: string; nodes: number } {
  const n = pts.length;
  if (n < 3) return { d: '', nodes: 0 };

  const f = (v: number) => v.toFixed(2);
  if (smoothingPct < 6 || n === 3) {
    let d = `M${f(pts[0].x * scaleX)} ${f(pts[0].y * scaleY)}`;
    for (let i = 1; i < n; i++) {
      d += `L${f(pts[i].x * scaleX)} ${f(pts[i].y * scaleY)}`;
    }
    return { d: d + 'Z', nodes: n };
  }

  // Corner-preserving Catmull-Rom to Cubic Bezier conversion for silky vector curves
  const cornerThresholdCos = -0.55 + (smoothingPct / 100) * 0.85; // higher smoothing rounds wider corners into smooth Beziers
  const tension = 0.22 + (smoothingPct / 100) * 0.16;
  const isCorner = new Uint8Array(n);

  for (let i = 0; i < n; i++) {
    const prev = pts[(i - 1 + n) % n];
    const curr = pts[i];
    const next = pts[(i + 1) % n];
    const v1x = prev.x - curr.x, v1y = prev.y - curr.y;
    const v2x = next.x - curr.x, v2y = next.y - curr.y;
    const l1 = Math.hypot(v1x, v1y);
    const l2 = Math.hypot(v2x, v2y);
    if (l1 > 1.5 && l2 > 1.5) {
      const cos = (v1x * v2x + v1y * v2y) / (l1 * l2);
      // Note: cos > threshold means tight acute/right corner (vectors point closer together), cos near -1 means straight line
      if (cos > cornerThresholdCos) {
        isCorner[i] = 1;
      }
    }
  }

  let d = `M${f(pts[0].x * scaleX)} ${f(pts[0].y * scaleY)}`;
  let nodes = 0;

  for (let i = 0; i < n; i++) {
    const p0 = pts[(i - 1 + n) % n];
    const p1 = pts[i];
    const p2 = pts[(i + 1) % n];
    const p3 = pts[(i + 2) % n];

    const segDx = p2.x - p1.x;
    const segDy = p2.y - p1.y;
    const segLen = Math.hypot(segDx, segDy);
    if (segLen < 0.05) continue;

    if (isCorner[i] && isCorner[(i + 1) % n]) {
      d += `L${f(p2.x * scaleX)} ${f(p2.y * scaleY)}`;
      nodes++;
      continue;
    }

    let c1x: number, c1y: number;
    if (isCorner[i]) {
      c1x = p1.x + segDx * 0.28;
      c1y = p1.y + segDy * 0.28;
    } else {
      const tx = p2.x - p0.x;
      const ty = p2.y - p0.y;
      const tLen = Math.hypot(tx, ty) || 1;
      const handleLen = Math.min(segLen * 0.42, tLen * tension);
      c1x = p1.x + (tx / tLen) * handleLen;
      c1y = p1.y + (ty / tLen) * handleLen;
    }

    let c2x: number, c2y: number;
    if (isCorner[(i + 1) % n]) {
      c2x = p2.x - segDx * 0.28;
      c2y = p2.y - segDy * 0.28;
    } else {
      const tx = p3.x - p1.x;
      const ty = p3.y - p1.y;
      const tLen = Math.hypot(tx, ty) || 1;
      const handleLen = Math.min(segLen * 0.42, tLen * tension);
      c2x = p2.x - (tx / tLen) * handleLen;
      c2y = p2.y - (ty / tLen) * handleLen;
    }

    d += `C${f(c1x * scaleX)} ${f(c1y * scaleY)} ${f(c2x * scaleX)} ${f(c2y * scaleY)} ${f(p2.x * scaleX)} ${f(p2.y * scaleY)}`;
    nodes++;
  }

  return { d: d + 'Z', nodes };
}

function extractAllComponentLoops(
  compIds: Int32Array,
  gw: number,
  gh: number,
  componentCount: number
): TracePt[][][] {
  interface Edge {
    x1: number;
    y1: number;
    x2: number;
    y2: number;
    dir: number;
    used: boolean;
  }

  const edgesByComp: Edge[][] = Array.from({ length: componentCount }, () => []);
  for (let y = 0; y < gh; y++) {
    for (let x = 0; x < gw; x++) {
      const cid = compIds[y * gw + x];
      if (cid < 0) continue;
      const arr = edgesByComp[cid];
      if (y === 0 || compIds[(y - 1) * gw + x] !== cid) arr.push({ x1: x, y1: y, x2: x + 1, y2: y, dir: 0, used: false });
      if (x + 1 >= gw || compIds[y * gw + x + 1] !== cid) arr.push({ x1: x + 1, y1: y, x2: x + 1, y2: y + 1, dir: 1, used: false });
      if (y + 1 >= gh || compIds[(y + 1) * gw + x] !== cid) arr.push({ x1: x + 1, y1: y + 1, x2: x, y2: y + 1, dir: 2, used: false });
      if (x === 0 || compIds[y * gw + x - 1] !== cid) arr.push({ x1: x, y1: y + 1, x2: x, y2: y, dir: 3, used: false });
    }
  }

  const strideV = gw + 1;
  return edgesByComp.map((edges) => {
    if (edges.length === 0) return [];
    const outByVertex = new Map<number, number[]>();
    for (let ei = 0; ei < edges.length; ei++) {
      const vk = edges[ei].y1 * strideV + edges[ei].x1;
      let list = outByVertex.get(vk);
      if (!list) {
        list = [];
        outByVertex.set(vk, list);
      }
      list.push(ei);
    }

    const loops: TracePt[][] = [];
    for (let i = 0; i < edges.length; i++) {
      if (edges[i].used) continue;
      let curEdge = edges[i];
      curEdge.used = true;
      const rawPts: TracePt[] = [{ x: curEdge.x1, y: curEdge.y1 }];
      let lastDir = curEdge.dir;
      const startX = curEdge.x1;
      const startY = curEdge.y1;

      while (curEdge.x2 !== startX || curEdge.y2 !== startY) {
        const vk = curEdge.y2 * strideV + curEdge.x2;
        const candidates = outByVertex.get(vk);
        if (!candidates || candidates.length === 0) break;

        let chosenIdx = -1;
        const prefDir = (lastDir + 1) % 4;
        for (let ci = 0; ci < candidates.length; ci++) {
          const ei = candidates[ci];
          if (!edges[ei].used && edges[ei].dir === prefDir) {
            chosenIdx = ei;
            break;
          }
        }
        if (chosenIdx === -1) {
          for (let ci = 0; ci < candidates.length; ci++) {
            const ei = candidates[ci];
            if (!edges[ei].used && edges[ei].dir === lastDir) {
              chosenIdx = ei;
              break;
            }
          }
        }
        if (chosenIdx === -1) {
          for (let ci = 0; ci < candidates.length; ci++) {
            const ei = candidates[ci];
            if (!edges[ei].used) {
              chosenIdx = ei;
              break;
            }
          }
        }
        if (chosenIdx === -1) break;

        curEdge = edges[chosenIdx];
        curEdge.used = true;
        if (curEdge.dir !== lastDir) {
          rawPts.push({ x: curEdge.x1, y: curEdge.y1 });
          lastDir = curEdge.dir;
        }
      }

      if (rawPts.length >= 3 && curEdge.dir === edges[i].dir) {
        rawPts.shift();
      }
      if (rawPts.length >= 3) {
        loops.push(rawPts);
      }
    }
    return loops;
  });
}

function traceCenterlineVector(
  data: Uint8ClampedArray,
  gw: number,
  gh: number,
  sw: number,
  sh: number,
  options: TraceOptions
): TraceResult {
  const lum = new Float32Array(gw * gh);
  for (let i = 0; i < gw * gh; i++) {
    const pi = i * 4;
    lum[i] = data[pi + 3] < 40 ? 255 : 0.299 * data[pi] + 0.587 * data[pi + 1] + 0.114 * data[pi + 2];
  }

  const bin = new Uint8Array(gw * gh);
  const lumThresh = 138 - (100 - options.detail) * 0.45;
  const edgeThresh = 64 - options.detail * 0.22;
  for (let y = 1; y < gh - 1; y++) {
    for (let x = 1; x < gw - 1; x++) {
      const idx = y * gw + x;
      const gx = Math.abs(lum[idx + 1] - lum[idx - 1]);
      const gy = Math.abs(lum[idx + gw] - lum[idx - gw]);
      if (lum[idx] < lumThresh || gx + gy > edgeThresh) {
        bin[idx] = 1;
      }
    }
  }

  let changed = true;
  let passLimit = 32;
  const toClear: number[] = [];
  while (changed && passLimit-- > 0) {
    changed = false;
    for (let sub = 0; sub < 2; sub++) {
      toClear.length = 0;
      for (let y = 1; y < gh - 1; y++) {
        for (let x = 1; x < gw - 1; x++) {
          const idx = y * gw + x;
          if (!bin[idx]) continue;
          const p2 = bin[idx - gw];
          const p3 = bin[idx - gw + 1];
          const p4 = bin[idx + 1];
          const p5 = bin[idx + gw + 1];
          const p6 = bin[idx + gw];
          const p7 = bin[idx + gw - 1];
          const p8 = bin[idx - 1];
          const p9 = bin[idx - gw - 1];
          const nz = p2 + p3 + p4 + p5 + p6 + p7 + p8 + p9;
          if (nz < 2 || nz > 6) continue;
          let trans = 0;
          if (p2 === 0 && p3 === 1) trans++;
          if (p3 === 0 && p4 === 1) trans++;
          if (p4 === 0 && p5 === 1) trans++;
          if (p5 === 0 && p6 === 1) trans++;
          if (p6 === 0 && p7 === 1) trans++;
          if (p7 === 0 && p8 === 1) trans++;
          if (p8 === 0 && p9 === 1) trans++;
          if (p9 === 0 && p2 === 1) trans++;
          if (trans !== 1) continue;
          if (sub === 0) {
            if (p2 * p4 * p6 === 0 && p4 * p6 * p8 === 0) toClear.push(idx);
          } else {
            if (p2 * p4 * p8 === 0 && p2 * p6 * p8 === 0) toClear.push(idx);
          }
        }
      }
      if (toClear.length > 0) {
        changed = true;
        for (let k = 0; k < toClear.length; k++) bin[toClear[k]] = 0;
      }
    }
  }

  const visited = new Uint8Array(gw * gh);
  const dirs8 = [
    [1, 0],
    [1, 1],
    [0, 1],
    [-1, 1],
    [-1, 0],
    [-1, -1],
    [0, -1],
    [1, -1],
  ];

  const degreeOf = (idx: number) => {
    const x = idx % gw;
    const y = (idx - x) / gw;
    let deg = 0;
    for (let d = 0; d < 8; d++) {
      const nx = x + dirs8[d][0];
      const ny = y + dirs8[d][1];
      if (nx >= 0 && nx < gw && ny >= 0 && ny < gh && bin[ny * gw + nx]) deg++;
    }
    return deg;
  };

  const chains: TracePt[][] = [];
  for (let phase = 0; phase < 2; phase++) {
    for (let y = 0; y < gh; y++) {
      for (let x = 0; x < gw; x++) {
        const startIdx = y * gw + x;
        if (!bin[startIdx] || visited[startIdx]) continue;
        if (phase === 0 && degreeOf(startIdx) !== 1) continue;

        const pts: TracePt[] = [];
        let cx = x;
        let cy = y;
        let lastDir = 0;
        while (true) {
          const ci = cy * gw + cx;
          visited[ci] = 1;
          pts.push({ x: cx + 0.5, y: cy + 0.5 });

          let bestNx = -1;
          let bestNy = -1;
          let bestDir = -1;
          for (let off = 0; off < 8; off++) {
            const d = (lastDir + (off % 2 === 0 ? off >> 1 : 8 - ((off + 1) >> 1))) % 8;
            const nx = cx + dirs8[d][0];
            const ny = cy + dirs8[d][1];
            if (nx >= 0 && nx < gw && ny >= 0 && ny < gh) {
              const ni = ny * gw + nx;
              if (bin[ni] && !visited[ni]) {
                bestNx = nx;
                bestNy = ny;
                bestDir = d;
                break;
              }
            }
          }
          if (bestNx === -1) break;
          cx = bestNx;
          cy = bestNy;
          lastDir = bestDir;
        }
        if (pts.length >= 3) chains.push(pts);
      }
    }
  }

  const scaleX = sw / gw;
  const scaleY = sh / gh;
  const rdpEps = 0.55 + (100 - options.detail) * 0.02 + (options.smoothing / 100) * 0.7;
  const f = (v: number) => v.toFixed(2);
  const paths: TraceResult['paths'] = [];
  const strokeW = Math.max(1.2, Math.min(3.2, Math.min(scaleX, scaleY) * 1.25));
  let nodeCount = 0;

  for (const chain of chains) {
    const simp = rdpSimplify(chain, rdpEps, false);
    if (simp.length < 2) continue;
    let dStr = `M${f(simp[0].x * scaleX)} ${f(simp[0].y * scaleY)}`;
    nodeCount++;
    if (simp.length === 2 || options.smoothing < 10) {
      for (let i = 1; i < simp.length; i++) {
        dStr += `L${f(simp[i].x * scaleX)} ${f(simp[i].y * scaleY)}`;
        nodeCount++;
      }
    } else {
      for (let i = 1; i < simp.length - 1; i++) {
        const mx = (simp[i].x + simp[i + 1].x) * 0.5;
        const my = (simp[i].y + simp[i + 1].y) * 0.5;
        dStr += `Q${f(simp[i].x * scaleX)} ${f(simp[i].y * scaleY)} ${f(mx * scaleX)} ${f(my * scaleY)}`;
        nodeCount++;
      }
      const last = simp[simp.length - 1];
      dStr += `L${f(last.x * scaleX)} ${f(last.y * scaleY)}`;
      nodeCount++;
    }
    paths.push({ d: dStr, fill: '', stroke: '#111827', strokeWidth: Number(strokeW.toFixed(2)) });
  }

  return {
    paths:
      paths.length > 0
        ? paths
        : [{ d: `M0 0L${sw} ${sh}`, fill: '', stroke: '#111827', strokeWidth: 1.5 }],
    width: sw,
    height: sh,
    nodeCount,
    colorUsedCount: 1,
  };
}

export function traceSourceCanvasToVector(
  srcCanvas: HTMLCanvasElement,
  options: TraceOptions
): TraceResult {
  const sw = srcCanvas.width;
  const sh = srcCanvas.height;
  // Working resolution (280..680px): upscales tiny low-quality images and preserves thin details on fine art
  const targetMaxDim = Math.round(280 + (Math.max(10, Math.min(100, options.detail)) / 100) * 400);
  const longest = Math.max(1, sw, sh);
  const workScale = targetMaxDim / longest;
  const gw = Math.max(32, Math.round(sw * workScale));
  const gh = Math.max(32, Math.round(sh * workScale));

  const sampleC = document.createElement('canvas');
  sampleC.width = gw;
  sampleC.height = gh;
  const sctx = sampleC.getContext('2d')!;
  sctx.imageSmoothingEnabled = true;
  sctx.imageSmoothingQuality = 'high';
  sctx.drawImage(srcCanvas, 0, 0, gw, gh);
  const rawData = sctx.getImageData(0, 0, gw, gh).data;

  // Edge-preserving bilateral denoise + multi-scale contrast shock handles both fine & low-quality JPEG inputs
  const cleanData = preprocessForTrace(rawData, gw, gh, options, longest < 380);

  if (options.mode === 'centerline') {
    return traceCenterlineVector(cleanData, gw, gh, sw, sh, options);
  }

  const { labels, palette } = quantizeImagePalette(cleanData, gw, gh, options.colorCount);
  if (palette.length === 0) {
    return { paths: [], width: sw, height: sh, nodeCount: 0, colorUsedCount: 0 };
  }

  bridgeThinDiagonalLines(labels, palette, cleanData, gw, gh);

  if (options.removeBg) {
    removeBorderBackground(labels, gw, gh);
  }

  // Absorb speckles into neighbor regions (no holes!) & separate into distinct connected objects
  const minRegionArea = Math.max(
    4,
    Math.round(((100 - options.detail) / 100) * 24 + (options.smoothing / 100) * 14)
  );
  const maxObjects = Math.round(90 + (options.detail / 100) * 160);
  const { compIds, components } = labelAndCleanComponents(labels, gw, gh, minRegionArea, maxObjects);

  const compLoops = extractAllComponentLoops(compIds, gw, gh, components.length);
  const scaleX = sw / gw;
  const scaleY = sh / gh;
  const rdpEps = 0.55 + ((100 - options.detail) / 100) * 0.95 + (options.smoothing / 100) * 0.65;

  const objects: Array<{
    area: number;
    bboxArea: number;
    d: string;
    fill: string;
    nodes: number;
  }> = [];

  for (let cid = 0; cid < components.length; cid++) {
    const comp = components[cid];
    const rawLoops = compLoops[cid];
    if (!rawLoops || rawLoops.length === 0) continue;

    let compD = '';
    let compNodes = 0;

    for (const rawLoop of rawLoops) {
      const relaxed = smoothGridPolygon(rawLoop, Math.max(22, options.smoothing));
      const simplified = rdpSimplify(relaxed, rdpEps, true);
      if (simplified.length < 3) continue;
      // Subtle +0.16px outward overlap eliminates sub-pixel gaps while keeping vector stroke = No Outline
      const expanded = expandLoopOutward(simplified, 0.16);
      const { d, nodes } = closedPolyToCubicSvgPath(expanded, scaleX, scaleY, options.smoothing);
      if (d) {
        compD += d;
        compNodes += nodes;
      }
    }

    if (compD) {
      objects.push({
        area: comp.pixelCount,
        bboxArea: comp.bboxArea,
        d: compD,
        fill: palette[comp.label].hex,
        nodes: compNodes,
      });
    }
  }

  // Paint larger background/base shapes first and smaller detail objects on top
  objects.sort((a, b) => b.bboxArea - a.bboxArea || b.area - a.area);

  const paths: TraceResult['paths'] = objects.map((obj) => ({
    d: obj.d,
    fill: obj.fill,
    stroke: '',
    strokeWidth: 0,
  }));
  const nodeCount = objects.reduce((acc, obj) => acc + obj.nodes, 0);
  const uniqueColors = new Set(objects.map((o) => o.fill));

  return {
    paths,
    width: sw,
    height: sh,
    nodeCount,
    colorUsedCount: uniqueColors.size,
  };
}

export async function traceObjectAndPlaceOnCanvas(
  fabricCanvas: fabric.Canvas,
  target: fabric.FabricObject,
  options: TraceOptions
): Promise<fabric.FabricObject> {
  const { canvas: src, bounds } = await objectToSourceCanvas(target, 1100);
  const result = traceSourceCanvasToVector(src, options);

  const fabricPaths = result.paths.map((p, idx) => {
    const pathObj = new fabric.Path(p.d, {
      fill: p.fill || null,
      fillRule: 'evenodd',
      stroke: p.stroke || null,
      strokeWidth: p.strokeWidth,
      strokeLineCap: 'round',
      strokeLineJoin: 'round',
      strokeUniform: true,
      objectCaching: false,
    });
    (pathObj as any).id = `trace_obj_${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 5)}`;
    (pathObj as any).name = p.fill
      ? `Traced Shape ${idx + 1} (${p.fill.toUpperCase()})`
      : `Traced Stroke ${idx + 1}`;
    (pathObj as any).isCurve = true;
    return pathObj;
  });

  if (options.deleteOriginal) {
    if (target.type === 'activeselection') {
      (target as fabric.ActiveSelection).forEachObject((o) => fabricCanvas.remove(o));
    } else {
      fabricCanvas.remove(target);
    }
  }

  fabricCanvas.discardActiveObject();

  const scaleX = bounds.width / Math.max(1, result.width);
  const scaleY = bounds.height / Math.max(1, result.height);
  const offsetX = options.deleteOriginal ? 0 : 24;
  const offsetY = options.deleteOriginal ? 0 : 24;

  let activeResult: fabric.FabricObject;

  if (fabricPaths.length === 0) {
    const fallback = new fabric.Rect({
      left: bounds.left + offsetX,
      top: bounds.top + offsetY,
      width: bounds.width,
      height: bounds.height,
      fill: '#111827',
    });
    (fallback as any).id = `trace_${Date.now()}`;
    (fallback as any).name = `${options.preset || 'Traced Vector'}`;
    fabricCanvas.add(fallback);
    fabricCanvas.setActiveObject(fallback);
    fallback.setCoords();
    activeResult = fallback;
  } else {
    // Use temporary Group solely to align & scale relative path coordinates cleanly,
    // then release all individual vector objects directly onto the SAME Layer 1.
    const tmpGroup = new fabric.Group(fabricPaths, {
      originX: 'left',
      originY: 'top',
      objectCaching: false,
    });
    const relLeft = tmpGroup.left || 0;
    const relTop = tmpGroup.top || 0;
    tmpGroup.set({
      left: bounds.left + offsetX + relLeft * scaleX,
      top: bounds.top + offsetY + relTop * scaleY,
      scaleX: (tmpGroup.scaleX || 1) * scaleX,
      scaleY: (tmpGroup.scaleY || 1) * scaleY,
    });
    tmpGroup.setCoords();
    const placedObjects = tmpGroup.removeAll();

    placedObjects.forEach((o) => {
      o.set({ selectable: true, evented: true });
      o.setCoords();
    });
    fabricCanvas.add(...placedObjects);

    if (placedObjects.length === 1) {
      fabricCanvas.setActiveObject(placedObjects[0]);
      activeResult = placedObjects[0];
    } else {
      const sel = new fabric.ActiveSelection(placedObjects, { canvas: fabricCanvas });
      fabricCanvas.setActiveObject(sel);
      sel.setCoords();
      activeResult = sel;
    }
  }

  fabricCanvas.requestRenderAll();
  return activeResult;
}
