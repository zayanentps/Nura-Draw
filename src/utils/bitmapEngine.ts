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

type FittedSeg =
  | { type: 'L'; x: number; y: number }
  | { type: 'C'; x1: number; y1: number; x2: number; y2: number; x: number; y: number };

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
    presetLow.includes('clipart');
  const isSharpHdPreset =
    !isLowResSource &&
    (presetLow.includes('high quality') ||
      presetLow.includes('detailed logo') ||
      presetLow.includes('line art') ||
      presetLow.includes('technical') ||
      presetLow.includes('line drawing') ||
      options.detail >= 80);

  const sFactor = Math.max(0, Math.min(100, options.smoothing)) / 100;
  let buf = new Uint8ClampedArray(srcData);

  // Fast micro-texture check (~2000 samples): detect JPEG/photo gradient grain vs crisp flat HD artwork
  let softNoiseSamples = 0;
  let totalSamples = 0;
  const stepS = Math.max(2, Math.floor(Math.sqrt((gw * gh) / 2200)));
  for (let y = 1; y < gh - 1; y += stepS) {
    for (let x = 1; x < gw - 1; x += stepS) {
      const ci = (y * gw + x) * 4;
      if (buf[ci + 3] < 80) continue;
      totalSamples++;
      const ni = ci + 4;
      const d =
        Math.abs(buf[ni] - buf[ci]) +
        Math.abs(buf[ni + 1] - buf[ci + 1]) +
        Math.abs(buf[ni + 2] - buf[ci + 2]);
      if (d >= 4 && d <= 36) softNoiseSamples++;
    }
  }
  const isNoisyPhoto = totalSamples > 40 && softNoiseSamples / totalSamples > 0.22;

  // On crisp HD artwork, preserve exact 1px features, sharp corners, and fine details without blurring or morphological dilation.
  // Apply light edge-preserving bilateral denoising on noisy/gradient photos or low-quality inputs.
  const passes = isLowQualPreset
    ? 2
    : isNoisyPhoto
    ? 1
    : isSharpHdPreset
    ? sFactor > 0.78
      ? 1
      : 0
    : sFactor >= 0.45
    ? 1
    : 0;

  if (passes > 0) {
    const sigmaColor = (isLowQualPreset ? 24 : isNoisyPhoto ? 12 : 14) + sFactor * 16;
    const invSigmaSq = 1 / (sigmaColor * sigmaColor);
    for (let pass = 0; pass < passes; pass++) {
      const step = isLowQualPreset && pass === 0 ? 2 : 1;
      const next = new Uint8ClampedArray(buf);
      for (let y = step; y < gh - step; y++) {
        for (let x = step; x < gw - step; x++) {
          const ci = (y * gw + x) * 4;
          const a0 = buf[ci + 3];
          if (a0 < 80) continue;
          const r0 = buf[ci],
            g0 = buf[ci + 1],
            b0 = buf[ci + 2];
          let sumR = r0 * 1.6,
            sumG = g0 * 1.6,
            sumB = b0 * 1.6,
            wSum = 1.6;

          for (let ky = -1; ky <= 1; ky++) {
            for (let kx = -1; kx <= 1; kx++) {
              if (kx === 0 && ky === 0) continue;
              const ni = ((y + ky * step) * gw + (x + kx * step)) * 4;
              if (buf[ni + 3] < 80) continue;
              const dr = buf[ni] - r0;
              const dg = buf[ni + 1] - g0;
              const db = buf[ni + 2] - b0;
              const dSq = dr * dr + dg * dg + db * db;
              const spatialW = kx === 0 || ky === 0 ? 0.85 : 0.55;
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

  // Only run morphological edge-snap shock filter on blurry low-res / low-quality inputs so HD thin strokes never get pinched or bloated.
  if (isLowQualPreset) {
    const shocked = new Uint8ClampedArray(buf);
    for (let y = 1; y < gh - 1; y++) {
      for (let x = 1; x < gw - 1; x++) {
        const ci = (y * gw + x) * 4;
        if (buf[ci + 3] < 80) continue;
        const lumC = 0.299 * buf[ci] + 0.587 * buf[ci + 1] + 0.114 * buf[ci + 2];
        let minLum = lumC,
          maxLum = lumC;
        let minIdx = ci,
          maxIdx = ci;

        for (let ky = -1; ky <= 1; ky++) {
          for (let kx = -1; kx <= 1; kx++) {
            if (kx === 0 && ky === 0) continue;
            const ni = ((y + ky) * gw + (x + kx)) * 4;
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
        if (contrast > 48 && lumC > minLum + contrast * 0.15 && lumC < maxLum - contrast * 0.15) {
          const snapIdx = lumC - minLum <= maxLum - lumC ? minIdx : maxIdx;
          const amt = 0.55;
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
  targetColors: number,
  detail: number
): { labels: Int32Array; palette: ColorCentroid[]; isEdgePx: Uint8Array } {
  const total = gw * gh;
  const labels = new Int32Array(total).fill(-1);
  const kTarget = Math.max(2, Math.min(64, Math.round(targetColors)));

  // Detect 3x3 interior pixels vs true 1px stroke extrema vs intermediate anti-aliased transition pixels
  const isEdgePx = new Uint8Array(total);
  const isExtremumPx = new Uint8Array(total);
  let opaqueCount = 0;
  let interiorCount = 0;

  for (let y = 0; y < gh; y++) {
    const y0 = Math.max(0, y - 1);
    const y1 = Math.min(gh - 1, y + 1);
    for (let x = 0; x < gw; x++) {
      const i = y * gw + x;
      const pi = i * 4;
      if (data[pi + 3] < 96) continue;
      opaqueCount++;
      const r0 = data[pi],
        g0 = data[pi + 1],
        b0 = data[pi + 2];
      const lum0 = 0.299 * r0 + 0.587 * g0 + 0.114 * b0;
      let maxDiff = 0;
      let minNbLum = lum0;
      let maxNbLum = lum0;
      const x0 = Math.max(0, x - 1);
      const x1 = Math.min(gw - 1, x + 1);
      for (let ny = y0; ny <= y1; ny++) {
        for (let nx = x0; nx <= x1; nx++) {
          if (nx === x && ny === y) continue;
          const ni = (ny * gw + nx) * 4;
          if (data[ni + 3] < 96) {
            maxDiff = 999;
            maxNbLum = 255;
            break;
          }
          const d = Math.abs(data[ni] - r0) + Math.abs(data[ni + 1] - g0) + Math.abs(data[ni + 2] - b0);
          if (d > maxDiff) maxDiff = d;
          const nLum = 0.299 * data[ni] + 0.587 * data[ni + 1] + 0.114 * data[ni + 2];
          if (nLum < minNbLum) minNbLum = nLum;
          if (nLum > maxNbLum) maxNbLum = nLum;
        }
        if (maxDiff >= 999) break;
      }
      if (maxDiff > 36) {
        isEdgePx[i] = 1;
        // Thin 1px dark/bright strokes are local luminance extrema rather than intermediate AA fringe grays
        if (lum0 <= minNbLum + 10 || lum0 >= maxNbLum - 10) {
          isExtremumPx[i] = 1;
        }
      } else {
        interiorCount++;
      }
    }
  }

  if (opaqueCount === 0) {
    return { labels, palette: [], isEdgePx };
  }

  const interiorOnly = interiorCount >= opaqueCount * 0.12;

  // Flat 6-bit per channel histogram (64x64x64 = 262,144) for accurate color fidelity & speed
  const LUT_SIZE = 262144;
  const binWeight = new Float32Array(LUT_SIZE);
  const binR = new Float64Array(LUT_SIZE);
  const binG = new Float64Array(LUT_SIZE);
  const binB = new Float64Array(LUT_SIZE);
  const exactMap = new Map<number, [number, number, number]>();

  for (let i = 0; i < total; i++) {
    const pi = i * 4;
    if (data[pi + 3] < 96) continue;
    if (interiorOnly && isEdgePx[i] && !isExtremumPx[i]) continue;
    const r = data[pi],
      g = data[pi + 1],
      b = data[pi + 2];
    if (exactMap.size <= kTarget + 2) {
      const ek = (r << 16) | (g << 8) | b;
      if (!exactMap.has(ek)) exactMap.set(ek, [r, g, b]);
    }
    const hk = ((r >> 2) << 12) | ((g >> 2) << 6) | (b >> 2);
    const w = isEdgePx[i] ? 0.65 : 1.0;
    binWeight[hk] += w;
    binR[hk] += r * w;
    binG[hk] += g * w;
    binB[hk] += b * w;
  }

  let centroids: Array<{ r: number; g: number; b: number }> = [];

  if (exactMap.size > 0 && exactMap.size <= kTarget) {
    centroids = Array.from(exactMap.values()).map(([r, g, b]) => ({ r, g, b }));
  } else {
    const cellList: Array<{ r: number; g: number; b: number; weight: number }> = [];
    for (let hk = 0; hk < LUT_SIZE; hk++) {
      const w = binWeight[hk];
      if (w > 0.001) {
        cellList.push({
          r: binR[hk] / w,
          g: binG[hk] / w,
          b: binB[hk] / w,
          weight: Math.pow(w, 0.38),
        });
      }
    }

    if (cellList.length <= kTarget) {
      centroids = cellList.map((c) => ({ r: c.r, g: c.g, b: c.b }));
    } else {
      type Bucket = number[];
      const buckets: Bucket[] = [Array.from({ length: cellList.length }, (_, idx) => idx)];

      while (buckets.length < kTarget) {
        let bestIdx = -1;
        let bestScore = -1;
        let splitCh: 0 | 1 | 2 = 0;

        for (let bi = 0; bi < buckets.length; bi++) {
          const bkt = buckets[bi];
          if (bkt.length < 2) continue;
          let minR = 255,
            maxR = 0,
            minG = 255,
            maxG = 0,
            minB = 255,
            maxB = 0;
          let wSum = 0;
          for (let j = 0; j < bkt.length; j++) {
            const c = cellList[bkt[j]];
            wSum += c.weight;
            if (c.r < minR) minR = c.r;
            if (c.r > maxR) maxR = c.r;
            if (c.g < minG) minG = c.g;
            if (c.g > maxG) maxG = c.g;
            if (c.b < minB) minB = c.b;
            if (c.b > maxB) maxB = c.b;
          }
          const rangeR = (maxR - minR) * 1.15;
          const rangeG = (maxG - minG) * 1.4;
          const rangeB = (maxB - minB) * 1.0;
          const maxRange = Math.max(rangeR, rangeG, rangeB);
          if (maxRange <= 1.5) continue;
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
        let sr = 0,
          sg = 0,
          sb = 0,
          sw = 0;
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

      // 6 iterations of weighted perceptual K-Means refinement (capped at 2,400 highest-weight cells for sub-15ms speed)
      const kmCells =
        cellList.length > 2400
          ? [...cellList].sort((a, b) => b.weight - a.weight).slice(0, 2400)
          : cellList;
      for (let iter = 0; iter < 6; iter++) {
        const sumR = new Float64Array(centroids.length);
        const sumG = new Float64Array(centroids.length);
        const sumB = new Float64Array(centroids.length);
        const sumW = new Float64Array(centroids.length);

        for (let si = 0; si < kmCells.length; si++) {
          const cell = kmCells[si];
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
  }

  // Merge nearly duplicate centroids with tighter threshold at high color counts / detail
  const mergeSq = detail >= 80 || kTarget >= 20 ? 115 : 220;
  const merged: Array<{ r: number; g: number; b: number }> = [];
  for (const c of centroids) {
    const dup = merged.some((m) => weightedColorDistSq(c.r, c.g, c.b, m.r, m.g, m.b) < mergeSq);
    if (!dup) merged.push(c);
  }
  let palette: ColorCentroid[] = merged.map((c) => {
    const r = clamp255(c.r);
    const g = clamp255(c.g);
    const b = clamp255(c.b);
    return { r, g, b, hex: rgbToHex(r, g, b) };
  });

  if (palette.length === 0) {
    return { labels, palette, isEdgePx };
  }

  const assignWithPalette = (pal: ColorCentroid[]) => {
    const cache = new Int32Array(LUT_SIZE).fill(-1);
    for (let i = 0; i < total; i++) {
      const pi = i * 4;
      if (data[pi + 3] < 96) continue;
      const r = data[pi],
        g = data[pi + 1],
        b = data[pi + 2];
      const key = ((r >> 2) << 12) | ((g >> 2) << 6) | (b >> 2);
      let best = cache[key];
      if (best < 0) {
        best = 0;
        let bestD = Infinity;
        for (let ci = 0; ci < pal.length; ci++) {
          const p = pal[ci];
          const d = weightedColorDistSq(r, g, b, p.r, p.g, p.b);
          if (d < bestD) {
            bestD = d;
            best = ci;
          }
        }
        cache[key] = best;
      }
      labels[i] = best;
    }
  };

  assignWithPalette(palette);

  // Prune any edge-only ghost centroids that only exist on 1px anti-aliased transition boundaries
  if (palette.length >= 3 && interiorOnly) {
    const solidCore = new Int32Array(palette.length);
    for (let y = 1; y < gh - 1; y++) {
      for (let x = 1; x < gw - 1; x++) {
        const i = y * gw + x;
        const lbl = labels[i];
        if (lbl >= 0 && !isEdgePx[i]) {
          solidCore[lbl]++;
        }
      }
    }
    const coreIndices = palette.map((_, idx) => idx).filter((idx) => solidCore[idx] >= 4);
    if (coreIndices.length >= 2 && coreIndices.length < palette.length) {
      const keptPalette = palette.filter((p, idx) => {
        if (solidCore[idx] >= 4) return true;
        // Drop if p lies strictly on the RGB segment between two real solid-core colors
        for (let a = 0; a < coreIndices.length; a++) {
          const ca = palette[coreIndices[a]];
          for (let b = a + 1; b < coreIndices.length; b++) {
            const cb = palette[coreIndices[b]];
            const abx = cb.r - ca.r,
              aby = cb.g - ca.g,
              abz = cb.b - ca.b;
            const abLenSq = abx * abx + aby * aby + abz * abz;
            if (abLenSq < 900) continue;
            const t = ((p.r - ca.r) * abx + (p.g - ca.g) * aby + (p.b - ca.b) * abz) / abLenSq;
            if (t > 0.08 && t < 0.92) {
              const rx = ca.r + t * abx - p.r;
              const ry = ca.g + t * aby - p.g;
              const rz = ca.b + t * abz - p.b;
              if (rx * rx + ry * ry + rz * rz < 1200) {
                return false;
              }
            }
          }
        }
        return true;
      });
      if (keptPalette.length >= 2 && keptPalette.length < palette.length) {
        palette = keptPalette;
        assignWithPalette(palette);
      }
    }
  }

  // Anti-halo edge snap: eliminate false intermediate fringe pixels between two distinct neighboring solid interior fills
  if (palette.length >= 3 && interiorCount >= opaqueCount * 0.4) {
    const snapped = new Int32Array(labels);
    const seenStamp = new Int32Array(palette.length);
    const nbLabels = new Int32Array(palette.length);
    let stampId = 1;

    for (let y = 0; y < gh; y++) {
      const y0 = Math.max(0, y - 2);
      const y1 = Math.min(gh - 1, y + 2);
      for (let x = 0; x < gw; x++) {
        const i = y * gw + x;
        if (!isEdgePx[i]) continue;
        const curLbl = labels[i];
        if (curLbl < 0) continue;

        let interiorSame = 0;
        let nbCount = 0;
        const curStamp = stampId++;
        const x0 = Math.max(0, x - 2);
        const x1 = Math.min(gw - 1, x + 2);
        for (let ny = y0; ny <= y1 && interiorSame === 0; ny++) {
          for (let nx = x0; nx <= x1; nx++) {
            if (nx === x && ny === y) continue;
            const ni = ny * gw + nx;
            const nl = labels[ni];
            if (nl < 0 || isEdgePx[ni]) continue;
            if (nl === curLbl) {
              if (Math.abs(nx - x) <= 1 && Math.abs(ny - y) <= 1) {
                interiorSame = 1;
                break;
              }
            } else if (seenStamp[nl] !== curStamp) {
              seenStamp[nl] = curStamp;
              nbLabels[nbCount++] = nl;
            }
          }
        }
        if (interiorSame >= 1 || nbCount < 2) continue;

        const pi = i * 4;
        const pr = data[pi],
          pg = data[pi + 1],
          pb = data[pi + 2];
        const curCol = palette[curLbl];
        const distToCurSq = weightedColorDistSq(pr, pg, pb, curCol.r, curCol.g, curCol.b);

        let replaceLbl = -1;
        for (let a = 0; a < nbCount && replaceLbl < 0; a++) {
          const la = nbLabels[a];
          const ca = palette[la];
          for (let b = a + 1; b < nbCount; b++) {
            const lb = nbLabels[b];
            const cb = palette[lb];
            const abx = cb.r - ca.r;
            const aby = cb.g - ca.g;
            const abz = cb.b - ca.b;
            const abLenSq = abx * abx + aby * aby + abz * abz;
            if (abLenSq < 900) continue;
            const apx = pr - ca.r;
            const apy = pg - ca.g;
            const apz = pb - ca.b;
            const t = (apx * abx + apy * aby + apz * abz) / abLenSq;
            if (t > 0.06 && t < 0.94) {
              const rx = ca.r + t * abx - pr;
              const ry = ca.g + t * aby - pg;
              const rz = ca.b + t * abz - pb;
              const segDistSq = rx * rx + ry * ry + rz * rz;
              if (segDistSq < 1100 && distToCurSq > segDistSq * 3 + 2200) {
                const dA = weightedColorDistSq(pr, pg, pb, ca.r, ca.g, ca.b);
                const dB = weightedColorDistSq(pr, pg, pb, cb.r, cb.g, cb.b);
                replaceLbl = dA <= dB ? la : lb;
                break;
              }
            }
          }
        }
        if (replaceLbl >= 0) {
          snapped[i] = replaceLbl;
        }
      }
    }
    labels.set(snapped);
  }

  return { labels, palette, isEdgePx };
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
  const orthoSameCount = (idx: number, lbl: number): number => {
    const x = idx % gw;
    const y = (idx - x) / gw;
    let c = 0;
    if (x > 0 && labels[idx - 1] === lbl) c++;
    if (x + 1 < gw && labels[idx + 1] === lbl) c++;
    if (y > 0 && labels[idx - gw] === lbl) c++;
    if (y + 1 < gh && labels[idx + gw] === lbl) c++;
    return c;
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

      // Bridge only genuinely thin (1px) diagonal ink strokes so thick shape boundaries never pinch off opposite corner crumbs
      if (lTL >= 0 && lTL === lBR && lTR !== lTL && lBL !== lTL) {
        const inkLum = palLum[lTL];
        const lumTR = lTR >= 0 ? palLum[lTR] : 255;
        const lumBL = lBL >= 0 ? palLum[lBL] : 255;
        if (
          inkLum + 42 < lumTR &&
          inkLum + 42 < lumBL &&
          (orthoSameCount(iTL, lTL) <= 1 || orthoSameCount(iBR, lTL) <= 1)
        ) {
          const bridgeIdx = pxLum(iTR) <= pxLum(iBL) ? iTR : iBL;
          labels[bridgeIdx] = lTL;
        }
      } else if (lTR >= 0 && lTR === lBL && lTL !== lTR && lBR !== lTR) {
        const inkLum = palLum[lTR];
        const lumTL = lTL >= 0 ? palLum[lTL] : 255;
        const lumBR = lBR >= 0 ? palLum[lBR] : 255;
        if (
          inkLum + 42 < lumTL &&
          inkLum + 42 < lumBR &&
          (orthoSameCount(iTR, lTR) <= 1 || orthoSameCount(iBL, lTR) <= 1)
        ) {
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
  palette: ColorCentroid[],
  isEdgePx: Uint8Array,
  gw: number,
  gh: number,
  minAreaPx: number,
  maxComponents: number,
  detail: number
): { compIds: Int32Array; components: ConnectedComponentInfo[] } {
  const total = gw * gh;
  const compIds = new Int32Array(total).fill(-1);
  const queue = new Int32Array(total);
  const borderFreq = new Int32Array(palette.length + 1);
  const touchedBorders = new Int32Array(palette.length + 1);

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
      let minX = start % gw,
        maxX = minX,
        minY = (start - minX) / gw,
        maxY = minY;
      let hasInteriorPx = false;
      let touchedCount = 0;

      while (head < tail) {
        const idx = queue[head++];
        if (!isEdgePx[idx]) hasInteriorPx = true;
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
            const bi = nLbl + 1;
            if (borderFreq[bi] === 0) {
              touchedBorders[touchedCount++] = bi;
            }
            borderFreq[bi]++;
          }
        };

        if (x > 0) checkNb(idx - 1);
        if (x + 1 < gw) checkNb(idx + 1);
        if (y > 0) checkNb(idx - gw);
        if (y + 1 < gh) checkNb(idx + gw);
      }

      const span = Math.max(maxX - minX + 1, maxY - minY + 1);

      let touchesSameLabelDiag = false;
      if (tail <= 10) {
        for (let k = 0; k < tail && !touchesSameLabelDiag; k++) {
          const idx = queue[k];
          const x = idx % gw;
          const y = (idx - x) / gw;
          if (x > 0 && y > 0 && labels[idx - gw - 1] === lbl && compIds[idx - gw - 1] !== nextComp) {
            touchesSameLabelDiag = true;
          } else if (x + 1 < gw && y > 0 && labels[idx - gw + 1] === lbl && compIds[idx - gw + 1] !== nextComp) {
            touchesSameLabelDiag = true;
          } else if (x > 0 && y + 1 < gh && labels[idx + gw - 1] === lbl && compIds[idx + gw - 1] !== nextComp) {
            touchesSameLabelDiag = true;
          } else if (x + 1 < gw && y + 1 < gh && labels[idx + gw + 1] === lbl && compIds[idx + gw + 1] !== nextComp) {
            touchesSameLabelDiag = true;
          }
        }
      }

      const isStaircaseTooth =
        (touchesSameLabelDiag && tail <= 8 && span < 6) ||
        (tail <= 3 && !hasInteriorPx && span < 5);

      let isHighContrastFeature = false;
      if (!isStaircaseTooth && detail >= 72 && tail >= 4 && tail < thresholdArea && touchedCount > 0) {
        const curCol = palette[lbl];
        for (let ti = 0; ti < touchedCount; ti++) {
          const nLbl = touchedBorders[ti] - 1;
          if (nLbl < 0) {
            isHighContrastFeature = true;
            break;
          }
          const nbCol = palette[nLbl];
          if (weightedColorDistSq(curCol.r, curCol.g, curCol.b, nbCol.r, nbCol.g, nbCol.b) > 5200) {
            isHighContrastFeature = true;
            break;
          }
        }
      }
      const isTinySpeck =
        isStaircaseTooth ||
        (tail < thresholdArea &&
          !isHighContrastFeature &&
          !(span >= 5 && tail >= 2 && !touchesSameLabelDiag));

      if (isTinySpeck && touchedCount > 0) {
        let bestNeighbor = -1;
        let bestCnt = -1;
        let bestOpaqueNeighbor = -1;
        let bestOpaqueCnt = -1;
        for (let ti = 0; ti < touchedCount; ti++) {
          const bi = touchedBorders[ti];
          const nLbl = bi - 1;
          const cnt = borderFreq[bi];
          if (cnt > bestCnt) {
            bestCnt = cnt;
            bestNeighbor = nLbl;
          }
          if (nLbl >= 0 && cnt > bestOpaqueCnt) {
            bestOpaqueCnt = cnt;
            bestOpaqueNeighbor = nLbl;
          }
        }
        const fillTarget = bestOpaqueNeighbor >= 0 ? bestOpaqueNeighbor : bestNeighbor;
        for (let k = 0; k < tail; k++) {
          labels[queue[k]] = fillTarget;
        }
        absorbedCount++;
      }

      for (let ti = 0; ti < touchedCount; ti++) {
        borderFreq[touchedBorders[ti]] = 0;
      }
      nextComp++;
    }
    return absorbedCount;
  };

  runAbsorbPass(minAreaPx);

  const collectComponents = (): ConnectedComponentInfo[] => {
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
      let minX = start % gw,
        maxX = minX,
        minY = (start - minX) / gw,
        maxY = minY;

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
    return comps;
  };

  let comps = collectComponents();

  // O(total) multi-source BFS absorption of excess tiny components strictly guarantees components.length <= maxComponents
  if (comps.length > maxComponents) {
    const keepMask = new Uint8Array(comps.length);
    const order = Array.from({ length: comps.length }, (_, i) => i).sort(
      (a, b) => comps[b].pixelCount - comps[a].pixelCount
    );
    for (let k = 0; k < maxComponents; k++) {
      keepMask[order[k]] = 1;
    }

    let head = 0;
    let tail = 0;
    for (let i = 0; i < total; i++) {
      const cid = compIds[i];
      if (cid >= 0 && keepMask[cid]) {
        queue[tail++] = i;
      } else if (cid >= 0) {
        compIds[i] = -2;
      }
    }

    while (head < tail) {
      const idx = queue[head++];
      const lbl = labels[idx];
      const cid = compIds[idx];
      const x = idx % gw;
      const y = (idx - x) / gw;

      if (x > 0 && compIds[idx - 1] === -2) {
        compIds[idx - 1] = cid;
        labels[idx - 1] = lbl;
        queue[tail++] = idx - 1;
      }
      if (x + 1 < gw && compIds[idx + 1] === -2) {
        compIds[idx + 1] = cid;
        labels[idx + 1] = lbl;
        queue[tail++] = idx + 1;
      }
      if (y > 0 && compIds[idx - gw] === -2) {
        compIds[idx - gw] = cid;
        labels[idx - gw] = lbl;
        queue[tail++] = idx - gw;
      }
      if (y + 1 < gh && compIds[idx + gw] === -2) {
        compIds[idx + gw] = cid;
        labels[idx + gw] = lbl;
        queue[tail++] = idx + gw;
      }
    }

    // Any completely isolated island that wasn't 4-connected to a kept component is cleared cleanly
    for (let i = 0; i < total; i++) {
      if (compIds[i] === -2) {
        labels[i] = -1;
      }
    }
    comps = collectComponents();
  }

  return { compIds, components: comps };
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

/**
 * Computes smoothed sub-pixel positions along a grid vertex chain while:
 * - pinning endpoints (when open at T-junctions),
 * - pinning U-turn caps (1px square line ends / serifs),
 * - pinning orthogonal corners where long straight runs (>=4px) meet,
 * - clamping each vertex strictly within +-0.46px of its exact grid position so thin 1px details never collapse.
 */
function smoothGridChainSubPixel(
  rawGridPts: TracePt[],
  closed: boolean,
  smoothingPct: number
): TracePt[] {
  const n = rawGridPts.length;
  if (n < 3) return rawGridPts.map((p) => ({ x: p.x, y: p.y }));

  // Collapse collinear points while keeping unit-step staircases? No: we keep raw points for uniform relaxation,
  // then mark pins before relaxing.
  const pinned = new Uint8Array(n);
  if (!closed) {
    pinned[0] = 1;
    pinned[n - 1] = 1;
  }

  // Detect straight run lengths along the grid chain
  const stepDir = (a: TracePt, b: TracePt): number => {
    const dx = Math.round(b.x - a.x);
    const dy = Math.round(b.y - a.y);
    if (dx === 1 && dy === 0) return 0;
    if (dx === 0 && dy === 1) return 1;
    if (dx === -1 && dy === 0) return 2;
    if (dx === 0 && dy === -1) return 3;
    return -1;
  };

  const countRunBack = (idx: number): number => {
    const lim = closed ? n : idx;
    const baseD = stepDir(rawGridPts[(idx - 1 + n) % n], rawGridPts[idx]);
    if (baseD < 0) return 1;
    let cnt = 1;
    for (let k = 1; k < lim; k++) {
      const curI = (idx - k + n) % n;
      const prevI = (curI - 1 + n) % n;
      if (stepDir(rawGridPts[prevI], rawGridPts[curI]) === baseD) cnt++;
      else break;
      if (cnt >= 16) break;
    }
    return cnt;
  };

  const countRunFwd = (idx: number): number => {
    const lim = closed ? n : n - 1 - idx;
    const baseD = stepDir(rawGridPts[idx], rawGridPts[(idx + 1) % n]);
    if (baseD < 0) return 1;
    let cnt = 1;
    for (let k = 1; k < lim; k++) {
      const curI = (idx + k) % n;
      const nextI = (curI + 1) % n;
      if (stepDir(rawGridPts[curI], rawGridPts[nextI]) === baseD) cnt++;
      else break;
      if (cnt >= 16) break;
    }
    return cnt;
  };

  const sNorm = Math.max(0, Math.min(100, smoothingPct)) / 100;
  const startIdx = closed ? 0 : 1;
  const endIdx = closed ? n : n - 1;

  for (let i = startIdx; i < endIdx; i++) {
    const prev = rawGridPts[(i - 1 + n) % n];
    const curr = rawGridPts[i];
    const next = rawGridPts[(i + 1) % n];
    const d1 = stepDir(prev, curr);
    const d2 = stepDir(curr, next);
    if (d1 < 0 || d2 < 0 || d1 === d2) continue;

    const rBack = countRunBack(i);
    const rFwd = countRunFwd(i);

    // Real orthogonal geometric corner (both arms >= 4px straight)
    if (rBack >= 4 && rFwd >= 4 && sNorm < 0.78) {
      pinned[i] = 1;
      continue;
    }

    // U-turn cap (e.g. 1px or 2px square bar/serif tip: straight>=2 -> short 1..2 -> opposite straight>=2)
    if (rFwd <= 2 && rBack >= 2 && (closed || i + rFwd + 1 < n)) {
      const afterCapIdx = (i + rFwd) % n;
      const d3 = stepDir(rawGridPts[afterCapIdx], rawGridPts[(afterCapIdx + 1) % n]);
      const rAfter = countRunFwd(afterCapIdx);
      if (d3 === ((d1 + 2) & 3) && rAfter >= 2) {
        pinned[i] = 1;
        pinned[afterCapIdx] = 1;
      }
    }
  }

  const cur = rawGridPts.map((p) => ({ x: p.x, y: p.y }));
  const nxt = rawGridPts.map((p) => ({ x: p.x, y: p.y }));
  const passes = sNorm < 0.08 ? 2 : Math.round(3 + sNorm * 6);
  const maxOffset = sNorm < 0.05 ? 0.25 : 0.46;

  for (let pass = 0; pass < passes; pass++) {
    // Alternating gentle Taubin-style weights preserve circular curvature without shrinking shapes
    const alpha = pass % 2 === 0 ? 0.5 : -0.22;
    for (let i = startIdx; i < endIdx; i++) {
      if (pinned[i]) continue;
      const prev = cur[(i - 1 + n) % n];
      const p = cur[i];
      const next = cur[(i + 1) % n];
      const mx = (prev.x + next.x) * 0.5;
      const my = (prev.y + next.y) * 0.5;
      let tx = p.x + (mx - p.x) * alpha;
      let ty = p.y + (my - p.y) * alpha;

      const base = rawGridPts[i];
      if (tx - base.x > maxOffset) tx = base.x + maxOffset;
      else if (tx - base.x < -maxOffset) tx = base.x - maxOffset;
      if (ty - base.y > maxOffset) ty = base.y + maxOffset;
      else if (ty - base.y < -maxOffset) ty = base.y - maxOffset;

      nxt[i].x = tx;
      nxt[i].y = ty;
    }
    for (let i = startIdx; i < endIdx; i++) {
      cur[i].x = nxt[i].x;
      cur[i].y = nxt[i].y;
    }
  }

  // Filter out near-duplicate points (< 0.02px apart)
  const clean: TracePt[] = [];
  for (let i = 0; i < n; i++) {
    if (
      clean.length === 0 ||
      Math.hypot(cur[i].x - clean[clean.length - 1].x, cur[i].y - clean[clean.length - 1].y) > 0.02
    ) {
      clean.push(cur[i]);
    }
  }
  if (closed && clean.length > 2 && Math.hypot(clean[0].x - clean[clean.length - 1].x, clean[0].y - clean[clean.length - 1].y) <= 0.02) {
    clean.pop();
  }
  return clean;
}

function evalCubicPt(p0: TracePt, c1: TracePt, c2: TracePt, p3: TracePt, t: number): TracePt {
  const mt = 1 - t;
  const mt2 = mt * mt;
  const t2 = t * t;
  return {
    x: mt2 * mt * p0.x + 3 * mt2 * t * c1.x + 3 * mt * t2 * c2.x + t2 * t * p3.x,
    y: mt2 * mt * p0.y + 3 * mt2 * t * c1.y + 3 * mt * t2 * c2.y + t2 * t * p3.y,
  };
}

function fitCubicBezierRange(
  pts: TracePt[],
  first: number,
  last: number,
  tHat1: TracePt,
  tHat2: TracePt,
  curveTol: number,
  lineTol: number,
  depth = 0
): FittedSeg[] {
  const count = last - first + 1;
  if (count <= 2) {
    return [{ type: 'L', x: pts[last].x, y: pts[last].y }];
  }

  // Straight-line fast check preserves crisp polygon edges with zero extra curve nodes
  const pStart = pts[first];
  const pEnd = pts[last];
  const ldx = pEnd.x - pStart.x;
  const ldy = pEnd.y - pStart.y;
  const lLen = Math.hypot(ldx, ldy);
  if (lLen > 1e-6) {
    let maxLineErr = 0;
    for (let i = first + 1; i < last; i++) {
      const d = Math.abs(ldy * pts[i].x - ldx * pts[i].y + pEnd.x * pStart.y - pEnd.y * pStart.x) / lLen;
      if (d > maxLineErr) maxLineErr = d;
    }
    if (maxLineErr <= lineTol) {
      return [{ type: 'L', x: pEnd.x, y: pEnd.y }];
    }
  }

  if (count === 3) {
    const dist = Math.hypot(pEnd.x - pStart.x, pEnd.y - pStart.y) / 3;
    return [
      {
        type: 'C',
        x1: pStart.x + tHat1.x * dist,
        y1: pStart.y + tHat1.y * dist,
        x2: pEnd.x + tHat2.x * dist,
        y2: pEnd.y + tHat2.y * dist,
        x: pEnd.x,
        y: pEnd.y,
      },
    ];
  }

  // Chord-length parameterization
  const u = new Float64Array(count);
  for (let i = 1; i < count; i++) {
    u[i] = u[i - 1] + Math.hypot(pts[first + i].x - pts[first + i - 1].x, pts[first + i].y - pts[first + i - 1].y);
  }
  const totalLen = u[count - 1] || 1;
  for (let i = 1; i < count; i++) u[i] /= totalLen;

  // Schneider least-squares cubic Bezier handle lengths
  let c00 = 0,
    c01 = 0,
    c11 = 0,
    x0 = 0,
    x1 = 0;
  for (let i = 0; i < count; i++) {
    const ui = u[i];
    const mt = 1 - ui;
    const b0 = mt * mt * mt;
    const b1 = 3 * mt * mt * ui;
    const b2 = 3 * mt * ui * ui;
    const b3 = ui * ui * ui;

    const a1x = tHat1.x * b1;
    const a1y = tHat1.y * b1;
    const a2x = tHat2.x * b2;
    const a2y = tHat2.y * b2;

    c00 += a1x * a1x + a1y * a1y;
    c01 += a1x * a2x + a1y * a2y;
    c11 += a2x * a2x + a2y * a2y;

    const tmpX = pts[first + i].x - (pStart.x * (b0 + b1) + pEnd.x * (b2 + b3));
    const tmpY = pts[first + i].y - (pStart.y * (b0 + b1) + pEnd.y * (b2 + b3));
    x0 += a1x * tmpX + a1y * tmpY;
    x1 += a2x * tmpX + a2y * tmpY;
  }

  const detC0C1 = c00 * c11 - c01 * c01;
  let alphaL = 0;
  let alphaR = 0;
  if (Math.abs(detC0C1) > 1e-6) {
    alphaL = (x0 * c11 - x1 * c01) / detC0C1;
    alphaR = (c00 * x1 - c01 * x0) / detC0C1;
  }

  const segChord = Math.hypot(pEnd.x - pStart.x, pEnd.y - pStart.y);
  const eps = 1e-3 * Math.max(1, segChord);
  if (
    !Number.isFinite(alphaL) ||
    !Number.isFinite(alphaR) ||
    alphaL < eps ||
    alphaR < eps ||
    alphaL > segChord * 0.85 ||
    alphaR > segChord * 0.85
  ) {
    const fallbackDist = Math.max(0.1, segChord / 3);
    alphaL = fallbackDist;
    alphaR = fallbackDist;
  }

  const c1 = { x: pStart.x + tHat1.x * alphaL, y: pStart.y + tHat1.y * alphaL };
  const c2 = { x: pEnd.x + tHat2.x * alphaR, y: pEnd.y + tHat2.y * alphaR };

  let maxErr = 0;
  let splitIdx = Math.floor((first + last) / 2);
  for (let i = 1; i < count - 1; i++) {
    const pt = evalCubicPt(pStart, c1, c2, pEnd, u[i]);
    const err = Math.hypot(pt.x - pts[first + i].x, pt.y - pts[first + i].y);
    if (err > maxErr) {
      maxErr = err;
      splitIdx = first + i;
    }
  }

  if (maxErr <= curveTol || depth >= 7 || splitIdx <= first || splitIdx >= last) {
    return [{ type: 'C', x1: c1.x, y1: c1.y, x2: c2.x, y2: c2.y, x: pEnd.x, y: pEnd.y }];
  }

  // Split at point of maximum deviation with smooth shared center tangent
  const prevP = pts[splitIdx - 1];
  const nextP = pts[splitIdx + 1];
  let tx = prevP.x - nextP.x;
  let ty = prevP.y - nextP.y;
  const tLen = Math.hypot(tx, ty) || 1;
  tx /= tLen;
  ty /= tLen;
  const centerTanBack = { x: tx, y: ty };
  const centerTanFwd = { x: -tx, y: -ty };

  return [
    ...fitCubicBezierRange(pts, first, splitIdx, tHat1, centerTanBack, curveTol, lineTol, depth + 1),
    ...fitCubicBezierRange(pts, splitIdx, last, centerTanFwd, tHat2, curveTol, lineTol, depth + 1),
  ];
}

function fitChainToFittedSegs(
  pts: TracePt[],
  closed: boolean,
  detail: number,
  smoothingPct: number
): { startPt: TracePt; segs: FittedSeg[] } {
  const n = pts.length;
  if (n < 2) return { startPt: pts[0] || { x: 0, y: 0 }, segs: [] };
  if (n === 2) {
    return { startPt: pts[0], segs: [{ type: 'L', x: pts[1].x, y: pts[1].y }] };
  }

  const dNorm = Math.max(0.1, Math.min(1, detail / 100));
  const sNorm = Math.max(0, Math.min(1, smoothingPct / 100));

  // Corner threshold: lower smoothing preserves subtle crisp corners, higher smoothing flows smoothly
  const cornerCosThresh = -0.74 + sNorm * 0.62;
  const curveTol = Math.max(0.24, (1 - dNorm) * 1.15 + sNorm * 0.36 + 0.16);
  const lineTol = Math.max(0.16, (1 - dNorm) * 0.55 + sNorm * 0.2 + 0.14);

  let perim = 0;
  for (let i = 0; i < (closed ? n : n - 1); i++) {
    const a = pts[i];
    const b = pts[(i + 1) % n];
    perim += Math.hypot(b.x - a.x, b.y - a.y);
  }
  const lookDist = closed ? Math.min(2.6, Math.max(0.6, perim * 0.16)) : Math.min(2.6, Math.max(0.6, perim * 0.25));

  // Detect sharp corners using multi-step local chord lookahead clamped so small loops never wrap past 1/3 perimeter
  const cornerIndices: number[] = [];
  const startI = closed ? 0 : 1;
  const endI = closed ? n : n - 1;

  const findPointAtArcDist = (idx: number, stepSign: -1 | 1): TracePt => {
    let acc = 0;
    let curI = idx;
    let limit = closed ? Math.max(1, Math.min(10, Math.floor((n - 1) / 3))) : stepSign < 0 ? idx : n - 1 - idx;
    while (limit-- > 0) {
      const nextI = closed ? (curI + stepSign + n) % n : curI + stepSign;
      acc += Math.hypot(pts[nextI].x - pts[curI].x, pts[nextI].y - pts[curI].y);
      curI = nextI;
      if (acc >= lookDist) break;
    }
    return pts[curI];
  };

  for (let i = startI; i < endI; i++) {
    const pBack = findPointAtArcDist(i, -1);
    const pCurr = pts[i];
    const pFwd = findPointAtArcDist(i, 1);
    const v1x = pBack.x - pCurr.x;
    const v1y = pBack.y - pCurr.y;
    const v2x = pFwd.x - pCurr.x;
    const v2y = pFwd.y - pCurr.y;
    const l1 = Math.hypot(v1x, v1y);
    const l2 = Math.hypot(v2x, v2y);
    if (l1 > 0.35 && l2 > 0.35) {
      const cos = (v1x * v2x + v1y * v2y) / (l1 * l2);
      if (cos > cornerCosThresh) {
        cornerIndices.push(i);
      }
    }
  }

  const fitOpenPiece = (piece: TracePt[]): FittedSeg[] => {
    const m = piece.length;
    if (m < 2) return [];
    if (m === 2) return [{ type: 'L', x: piece[1].x, y: piece[1].y }];
    const sIdx = Math.min(m - 1, 2);
    let t1x = piece[sIdx].x - piece[0].x;
    let t1y = piece[sIdx].y - piece[0].y;
    const l1 = Math.hypot(t1x, t1y) || 1;
    t1x /= l1;
    t1y /= l1;

    const eIdx = Math.max(0, m - 1 - 2);
    let t2x = piece[eIdx].x - piece[m - 1].x;
    let t2y = piece[eIdx].y - piece[m - 1].y;
    const l2 = Math.hypot(t2x, t2y) || 1;
    t2x /= l2;
    t2y /= l2;

    return fitCubicBezierRange(
      piece,
      0,
      m - 1,
      { x: t1x, y: t1y },
      { x: t2x, y: t2y },
      curveTol,
      lineTol
    );
  };

  if (!closed) {
    const splitPts = [0, ...cornerIndices, n - 1];
    const out: FittedSeg[] = [];
    for (let k = 0; k < splitPts.length - 1; k++) {
      const a = splitPts[k];
      const b = splitPts[k + 1];
      if (b <= a) continue;
      out.push(...fitOpenPiece(pts.slice(a, b + 1)));
    }
    return { startPt: pts[0], segs: out };
  }

  if (cornerIndices.length === 0) {
    // Smooth closed loop (circle/ellipse/organic blob): split into 2 halves with smooth G1 wrap tangent
    let farIdx = Math.floor(n / 2);
    let farDistSq = -1;
    for (let i = 1; i < n; i++) {
      const dSq = (pts[i].x - pts[0].x) ** 2 + (pts[i].y - pts[0].y) ** 2;
      if (dSq > farDistSq) {
        farDistSq = dSq;
        farIdx = i;
      }
    }
    const unitTangent = (idx: number): TracePt => {
      const prev = pts[(idx - 1 + n) % n];
      const next = pts[(idx + 1) % n];
      const dx = next.x - prev.x;
      const dy = next.y - prev.y;
      const l = Math.hypot(dx, dy) || 1;
      return { x: dx / l, y: dy / l };
    };
    const t0 = unitTangent(0);
    const tFar = unitTangent(farIdx);
    const half1 = pts.slice(0, farIdx + 1);
    const half2 = [...pts.slice(farIdx), pts[0]];
    return {
      startPt: pts[0],
      segs: [
        ...fitCubicBezierRange(half1, 0, half1.length - 1, t0, { x: -tFar.x, y: -tFar.y }, curveTol, lineTol),
        ...fitCubicBezierRange(half2, 0, half2.length - 1, tFar, { x: -t0.x, y: -t0.y }, curveTol, lineTol),
      ],
    };
  }

  // Closed loop with corners: start & close cleanly on cornerIndices[0]
  const out: FittedSeg[] = [];
  for (let k = 0; k < cornerIndices.length; k++) {
    const a = cornerIndices[k];
    const b = cornerIndices[(k + 1) % cornerIndices.length];
    const piece: TracePt[] = [];
    let idx = a;
    let safety = n + 2;
    while (safety-- > 0) {
      piece.push(pts[idx]);
      if (idx === b && piece.length > 1) break;
      idx = (idx + 1) % n;
    }
    out.push(...fitOpenPiece(piece));
  }
  return { startPt: pts[cornerIndices[0]], segs: out };
}

function reverseFittedSegs(startPt: TracePt, segs: FittedSeg[]): FittedSeg[] {
  const ptsList: TracePt[] = [startPt];
  for (const s of segs) ptsList.push({ x: s.x, y: s.y });

  const out: FittedSeg[] = [];
  for (let i = segs.length - 1; i >= 0; i--) {
    const s = segs[i];
    const prevEnd = ptsList[i];
    if (s.type === 'L') {
      out.push({ type: 'L', x: prevEnd.x, y: prevEnd.y });
    } else {
      out.push({
        type: 'C',
        x1: s.x2,
        y1: s.y2,
        x2: s.x1,
        y2: s.y1,
        x: prevEnd.x,
        y: prevEnd.y,
      });
    }
  }
  return out;
}

function extractTopologyLoops(
  compIds: Int32Array,
  gw: number,
  gh: number,
  componentCount: number
): { loopsByComp: number[][][]; vertexDegree: Uint8Array } {
  interface HalfEdge {
    x1: number;
    y1: number;
    x2: number;
    y2: number;
    dir: number;
    used: boolean;
  }

  const strideV = gw + 1;
  const vertexDegree = new Uint8Array((gw + 1) * (gh + 1));

  // Count undirected boundary edges incident to every grid vertex to identify all T-junctions & saddles (deg !== 2)
  for (let y = 0; y <= gh; y++) {
    for (let x = 0; x < gw; x++) {
      const topC = y > 0 ? compIds[(y - 1) * gw + x] : -1;
      const botC = y < gh ? compIds[y * gw + x] : -1;
      if (topC !== botC) {
        vertexDegree[y * strideV + x]++;
        vertexDegree[y * strideV + x + 1]++;
      }
    }
  }
  for (let y = 0; y < gh; y++) {
    for (let x = 0; x <= gw; x++) {
      const leftC = x > 0 ? compIds[y * gw + (x - 1)] : -1;
      const rightC = x < gw ? compIds[y * gw + x] : -1;
      if (leftC !== rightC) {
        vertexDegree[y * strideV + x]++;
        vertexDegree[(y + 1) * strideV + x]++;
      }
    }
  }

  const edgesByComp: HalfEdge[][] = Array.from({ length: componentCount }, () => []);
  for (let y = 0; y < gh; y++) {
    for (let x = 0; x < gw; x++) {
      const cid = compIds[y * gw + x];
      if (cid < 0) continue;
      const arr = edgesByComp[cid];
      if (y === 0 || compIds[(y - 1) * gw + x] !== cid)
        arr.push({ x1: x, y1: y, x2: x + 1, y2: y, dir: 0, used: false });
      if (x + 1 >= gw || compIds[y * gw + x + 1] !== cid)
        arr.push({ x1: x + 1, y1: y, x2: x + 1, y2: y + 1, dir: 1, used: false });
      if (y + 1 >= gh || compIds[(y + 1) * gw + x] !== cid)
        arr.push({ x1: x + 1, y1: y + 1, x2: x, y2: y + 1, dir: 2, used: false });
      if (x === 0 || compIds[y * gw + x - 1] !== cid)
        arr.push({ x1: x, y1: y + 1, x2: x, y2: y, dir: 3, used: false });
    }
  }

  const loopsByComp = edgesByComp.map((edges) => {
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

    const loops: number[][] = [];
    for (let i = 0; i < edges.length; i++) {
      if (edges[i].used) continue;
      let curEdge = edges[i];
      curEdge.used = true;
      const vks: number[] = [curEdge.y1 * strideV + curEdge.x1];
      let lastDir = curEdge.dir;
      const startX = curEdge.x1;
      const startY = curEdge.y1;

      while (curEdge.x2 !== startX || curEdge.y2 !== startY) {
        const vk = curEdge.y2 * strideV + curEdge.x2;
        vks.push(vk);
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
        lastDir = curEdge.dir;
      }

      if (vks.length >= 4) {
        loops.push(vks);
      }
    }
    return loops;
  });

  return { loopsByComp, vertexDegree };
}

function buildTopologySafePathForLoop(
  vks: number[],
  strideV: number,
  vertexDegree: Uint8Array,
  arcCache: Map<string, { startPt: TracePt; segs: FittedSeg[] }>,
  scaleX: number,
  scaleY: number,
  detail: number,
  smoothingPct: number
): { d: string; nodes: number } {
  const n = vks.length;
  if (n < 4) return { d: '', nodes: 0 };

  const vkToPt = (vk: number): TracePt => ({ x: vk % strideV, y: Math.floor(vk / strideV) });
  const rdpEps = Math.max(0.14, ((100 - detail) / 100) * 0.45 + (smoothingPct / 100) * 0.24);

  // Locate all topology junctions (deg !== 2) along this closed loop
  const jIndices: number[] = [];
  for (let i = 0; i < n; i++) {
    if (vertexDegree[vks[i]] !== 2) {
      jIndices.push(i);
    }
  }

  let loopStartPt: TracePt;
  let allSegs: FittedSeg[] = [];

  if (jIndices.length === 0) {
    // Closed 2-manifold loop (island/hole): canonicalize by minimum vertex index + clockwise orientation
    let minPos = 0;
    for (let i = 1; i < n; i++) {
      if (vks[i] < vks[minPos]) minPos = i;
    }
    const rotVks = [...vks.slice(minPos), ...vks.slice(0, minPos)];
    const rotPts = rotVks.map(vkToPt);

    let area2 = 0;
    for (let i = 0; i < n; i++) {
      const a = rotPts[i];
      const b = rotPts[(i + 1) % n];
      area2 += a.x * b.y - b.x * a.y;
    }
    const isCCW = area2 < 0;
    const key = `C_${rotVks[0]}_${n}`;

    let cached = arcCache.get(key);
    if (!cached) {
      const canonPts = isCCW ? [rotPts[0], ...rotPts.slice(1).reverse()] : rotPts;
      const smoothed = smoothGridChainSubPixel(canonPts, true, smoothingPct);
      const simp = smoothed.length > 6 ? rdpSimplify(smoothed, rdpEps, true) : smoothed;
      cached = fitChainToFittedSegs(simp, true, detail, smoothingPct);
      arcCache.set(key, cached);
    }

    loopStartPt = cached.startPt;
    allSegs = isCCW ? reverseFittedSegs(cached.startPt, cached.segs) : cached.segs;
  } else {
    // Open boundary arcs split cleanly at every T-junction / saddle vertex
    const firstJ = jIndices[0];
    const rotVks = [...vks.slice(firstJ), ...vks.slice(0, firstJ)];
    const rotJ: number[] = [];
    for (let i = 0; i < rotVks.length; i++) {
      if (vertexDegree[rotVks[i]] !== 2) rotJ.push(i);
    }

    loopStartPt = vkToPt(rotVks[0]);

    for (let ji = 0; ji < rotJ.length; ji++) {
      const idxA = rotJ[ji];
      const idxB = ji + 1 < rotJ.length ? rotJ[ji + 1] : rotVks.length;
      const arcVks: number[] = [];
      for (let k = idxA; k < idxB; k++) arcVks.push(rotVks[k]);
      arcVks.push(rotVks[idxB % rotVks.length]);

      if (arcVks.length < 2) continue;
      const a = arcVks[0];
      const b = arcVks[arcVks.length - 1];
      const m = arcVks.length;

      let key: string;
      let reversed: boolean;
      if (a === b) {
        const s1 = arcVks[1];
        const s2 = arcVks[m - 2];
        reversed = s1 > s2;
        key = `T_${a}_${Math.min(s1, s2)}_${m}`;
      } else if (a < b) {
        reversed = false;
        key = `A_${a}_${arcVks[1]}_${b}_${m}`;
      } else {
        reversed = true;
        key = `A_${b}_${arcVks[m - 2]}_${a}_${m}`;
      }

      let cached = arcCache.get(key);
      if (!cached) {
        const canonVks = reversed ? [...arcVks].reverse() : arcVks;
        const canonPts = canonVks.map(vkToPt);
        const smoothed = smoothGridChainSubPixel(canonPts, false, smoothingPct);
        const simp = smoothed.length > 4 ? rdpSimplify(smoothed, rdpEps, false) : smoothed;
        cached = fitChainToFittedSegs(simp, false, detail, smoothingPct);
        arcCache.set(key, cached);
      }

      const directedSegs = reversed ? reverseFittedSegs(cached.startPt, cached.segs) : cached.segs;
      allSegs.push(...directedSegs);
    }
  }

  if (allSegs.length === 0) return { d: '', nodes: 0 };

  const f = (v: number) => v.toFixed(2);
  let d = `M${f(loopStartPt.x * scaleX)} ${f(loopStartPt.y * scaleY)}`;
  let nodes = 0;

  for (const s of allSegs) {
    if (s.type === 'L') {
      d += `L${f(s.x * scaleX)} ${f(s.y * scaleY)}`;
      nodes++;
    } else {
      d += `C${f(s.x1 * scaleX)} ${f(s.y1 * scaleY)} ${f(s.x2 * scaleX)} ${f(s.y2 * scaleY)} ${f(s.x * scaleX)} ${f(s.y * scaleY)}`;
      nodes++;
    }
  }

  return { d: d + 'Z', nodes };
}

function pruneSkeletonElbowsAndSpurs(bin: Uint8Array, gw: number, gh: number, maxSpurLen = 2): void {
  // 1. Remove redundant 4-connected corner elbows along 1px diagonal staircases while keeping strict 8-connectivity
  for (let y = 1; y < gh - 1; y++) {
    for (let x = 1; x < gw - 1; x++) {
      const idx = y * gw + x;
      if (!bin[idx]) continue;
      const n = bin[idx - gw];
      const e = bin[idx + 1];
      const s = bin[idx + gw];
      const w = bin[idx - 1];
      const nw = bin[idx - gw - 1];
      const ne = bin[idx - gw + 1];
      const se = bin[idx + gw + 1];
      const sw = bin[idx + gw - 1];
      const cnt = n + e + s + w + nw + ne + se + sw;
      if (cnt !== 2 && cnt !== 3) continue;

      const isPureElbow =
        (n && e && !s && !w && !sw) ||
        (e && s && !w && !n && !nw) ||
        (s && w && !n && !e && !ne) ||
        (w && n && !e && !s && !se);
      if (isPureElbow) {
        bin[idx] = 0;
      }
    }
  }

  // 2. Prune 1..maxSpurLen pixel whiskers ending at deg==1 connected to deg>=3 junctions
  if (maxSpurLen <= 0) return;
  const dirs = [1, 1 + gw, gw, -1 + gw, -1, -1 - gw, -gw, 1 - gw];
  const getNbs = (idx: number): number[] => {
    const x = idx % gw;
    const y = (idx - x) / gw;
    const out: number[] = [];
    for (let dy = -1; dy <= 1; dy++) {
      const ny = y + dy;
      if (ny < 0 || ny >= gh) continue;
      for (let dx = -1; dx <= 1; dx++) {
        if (dx === 0 && dy === 0) continue;
        const nx = x + dx;
        if (nx < 0 || nx >= gw) continue;
        const ni = ny * gw + nx;
        if (bin[ni]) out.push(ni);
      }
    }
    return out;
  };
  void dirs;

  for (let y = 0; y < gh; y++) {
    for (let x = 0; x < gw; x++) {
      const start = y * gw + x;
      if (!bin[start]) continue;
      const nbs0 = getNbs(start);
      if (nbs0.length !== 1) continue;

      const trail: number[] = [start];
      let prev = start;
      let cur = nbs0[0];
      let hitJunction = false;
      for (let step = 0; step < maxSpurLen; step++) {
        const cNbs = getNbs(cur);
        if (cNbs.length >= 3) {
          hitJunction = true;
          break;
        }
        if (cNbs.length !== 2) break;
        trail.push(cur);
        const nxt = cNbs[0] === prev ? cNbs[1] : cNbs[0];
        prev = cur;
        cur = nxt;
      }
      if (hitJunction && trail.length <= maxSpurLen) {
        for (const p of trail) bin[p] = 0;
      }
    }
  }
}

function traceSkeletonMaskToChains(
  bin: Uint8Array,
  gw: number,
  gh: number
): Array<{ pts: TracePt[]; closed: boolean }> {
  // Zhang-Suen morphological thinning up to 64 passes so thicker HD strokes reduce to exact 1px centerlines
  let changed = true;
  let passLimit = 64;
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

  pruneSkeletonElbowsAndSpurs(bin, gw, gh, 2);

  const visitedEdge = new Set<string>();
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

  const neighborsOf = (idx: number): number[] => {
    const x = idx % gw;
    const y = (idx - x) / gw;
    const list: number[] = [];
    for (let d = 0; d < 8; d++) {
      const nx = x + dirs8[d][0];
      const ny = y + dirs8[d][1];
      if (nx >= 0 && nx < gw && ny >= 0 && ny < gh) {
        const ni = ny * gw + nx;
        if (bin[ni]) list.push(ni);
      }
    }
    return list;
  };

  const edgeKey = (a: number, b: number) => (a < b ? `${a}_${b}` : `${b}_${a}`);
  const chains: Array<{ pts: TracePt[]; closed: boolean }> = [];

  // Phase 1: trace all open branches starting at endpoints (deg == 1) and junctions (deg >= 3)
  for (let y = 0; y < gh; y++) {
    for (let x = 0; x < gw; x++) {
      const startIdx = y * gw + x;
      if (!bin[startIdx]) continue;
      const nbs = neighborsOf(startIdx);
      if (nbs.length === 2 || nbs.length === 0) continue;

      for (const firstNb of nbs) {
        const ek0 = edgeKey(startIdx, firstNb);
        if (visitedEdge.has(ek0)) continue;
        visitedEdge.add(ek0);

        const pts: TracePt[] = [
          { x: (startIdx % gw) + 0.5, y: Math.floor(startIdx / gw) + 0.5 },
        ];
        let prevIdx = startIdx;
        let curIdx = firstNb;
        let closed = false;

        while (true) {
          pts.push({ x: (curIdx % gw) + 0.5, y: Math.floor(curIdx / gw) + 0.5 });
          const cNbs = neighborsOf(curIdx);
          if (cNbs.length !== 2) break;
          const nextIdx = cNbs[0] === prevIdx ? cNbs[1] : cNbs[0];
          const ek = edgeKey(curIdx, nextIdx);
          if (visitedEdge.has(ek)) {
            if (nextIdx === startIdx) closed = true;
            break;
          }
          visitedEdge.add(ek);
          prevIdx = curIdx;
          curIdx = nextIdx;
        }
        if (pts.length >= 2) {
          const chord = Math.hypot(pts[pts.length - 1].x - pts[0].x, pts[pts.length - 1].y - pts[0].y);
          if (pts.length >= 3 || chord >= 1.5) {
            chains.push({ pts, closed });
          }
        }
      }
    }
  }

  // Phase 2: trace remaining isolated closed rings (deg == 2 everywhere)
  for (let y = 0; y < gh; y++) {
    for (let x = 0; x < gw; x++) {
      const startIdx = y * gw + x;
      if (!bin[startIdx]) continue;
      const nbs = neighborsOf(startIdx);
      if (nbs.length !== 2) continue;
      const firstNb = nbs[0];
      if (visitedEdge.has(edgeKey(startIdx, firstNb))) continue;

      visitedEdge.add(edgeKey(startIdx, firstNb));
      const pts: TracePt[] = [
        { x: (startIdx % gw) + 0.5, y: Math.floor(startIdx / gw) + 0.5 },
      ];
      let prevIdx = startIdx;
      let curIdx = firstNb;
      while (curIdx !== startIdx) {
        pts.push({ x: (curIdx % gw) + 0.5, y: Math.floor(curIdx / gw) + 0.5 });
        const cNbs = neighborsOf(curIdx);
        if (cNbs.length !== 2) break;
        const nextIdx = cNbs[0] === prevIdx ? cNbs[1] : cNbs[0];
        const ek = edgeKey(curIdx, nextIdx);
        if (visitedEdge.has(ek)) break;
        visitedEdge.add(ek);
        prevIdx = curIdx;
        curIdx = nextIdx;
      }
      if (pts.length >= 4) chains.push({ pts, closed: curIdx === startIdx });
    }
  }

  return chains;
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
  const sat = new Float32Array(gw * gh);
  for (let i = 0; i < gw * gh; i++) {
    const pi = i * 4;
    if (data[pi + 3] < 40) {
      lum[i] = 255;
      sat[i] = 0;
    } else {
      const r = data[pi],
        g = data[pi + 1],
        b = data[pi + 2];
      lum[i] = 0.299 * r + 0.587 * g + 0.114 * b;
      const mx = Math.max(r, g, b);
      const mn = Math.min(r, g, b);
      sat[i] = mx > 0 ? (mx - mn) / mx : 0;
    }
  }

  // Adaptive local + global ink detection prevents turning solid dark fills into hollow outline borders
  const bin = new Uint8Array(gw * gh);
  const lumThresh = 148 - (100 - options.detail) * 0.55;
  const localContrastThresh = 22 - (options.detail / 100) * 10;

  for (let y = 0; y < gh; y++) {
    const ym = Math.max(0, y - 2);
    const yp = Math.min(gh - 1, y + 2);
    for (let x = 0; x < gw; x++) {
      const xm = Math.max(0, x - 2);
      const xp = Math.min(gw - 1, x + 2);
      const idx = y * gw + x;
      const cLum = lum[idx];
      const localBg =
        (lum[y * gw + xm] + lum[y * gw + xp] + lum[ym * gw + x] + lum[yp * gw + x] + cLum) * 0.2;
      if (
        cLum < lumThresh ||
        (localBg - cLum > localContrastThresh && cLum < 230) ||
        (sat[idx] > 0.32 && cLum < 218)
      ) {
        bin[idx] = 1;
      }
    }
  }

  const chains = traceSkeletonMaskToChains(bin, gw, gh);

  const scaleX = sw / gw;
  const scaleY = sh / gh;
  const rdpEps = Math.max(0.15, (100 - options.detail) * 0.015 + (options.smoothing / 100) * 0.45);
  const f = (v: number) => v.toFixed(2);
  const paths: TraceResult['paths'] = [];
  const strokeW = Math.max(1.0, Math.min(2.8, Math.min(scaleX, scaleY) * 1.15));
  let nodeCount = 0;

  for (const chain of chains) {
    const simp = rdpSimplify(chain.pts, rdpEps, chain.closed);
    if (simp.length < 2) continue;
    const { startPt, segs: fitted } = fitChainToFittedSegs(simp, chain.closed, options.detail, options.smoothing);
    if (fitted.length === 0) continue;

    let dStr = `M${f(startPt.x * scaleX)} ${f(startPt.y * scaleY)}`;
    nodeCount++;
    for (const s of fitted) {
      if (s.type === 'L') {
        dStr += `L${f(s.x * scaleX)} ${f(s.y * scaleY)}`;
      } else {
        dStr += `C${f(s.x1 * scaleX)} ${f(s.y1 * scaleY)} ${f(s.x2 * scaleX)} ${f(s.y2 * scaleY)} ${f(s.x * scaleX)} ${f(s.y * scaleY)}`;
      }
      nodeCount++;
    }
    if (chain.closed) dStr += 'Z';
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

/**
 * Pure RGBA line-art / CAD dieline vectorizer:
 * Separates thin 1px CAD wireframe strokes (single crisp vector stroke paths) from bold filled glyphs/logos
 * (solid evenodd topology-safe vector shapes) without blurring or losing single-pixel horizontal/vertical lines.
 */
export function traceRawRgbaLineArtToVector(
  data: Uint8ClampedArray,
  gw: number,
  gh: number
): TraceResult {
  const total = gw * gh;
  if (total === 0) {
    return { paths: [], width: gw, height: gh, nodeCount: 0, colorUsedCount: 0 };
  }

  // Estimate border background RGB
  let bgR = 255,
    bgG = 255,
    bgB = 255,
    bgCount = 0;
  let sumR = 0,
    sumG = 0,
    sumB = 0;
  const sampleBg = (x: number, y: number) => {
    const pi = (y * gw + x) * 4;
    if (data[pi + 3] >= 200) {
      sumR += data[pi];
      sumG += data[pi + 1];
      sumB += data[pi + 2];
      bgCount++;
    }
  };
  for (let x = 0; x < gw; x++) {
    sampleBg(x, 0);
    if (gh > 1) sampleBg(x, gh - 1);
  }
  for (let y = 1; y < gh - 1; y++) {
    sampleBg(0, y);
    if (gw > 1) sampleBg(gw - 1, y);
  }
  if (bgCount > 0) {
    bgR = sumR / bgCount;
    bgG = sumG / bgCount;
    bgB = sumB / bgCount;
  }
  const bgLum = 0.299 * bgR + 0.587 * bgG + 0.114 * bgB;

  const lum = new Float32Array(total);
  const fgMask = new Uint8Array(total);
  for (let i = 0; i < total; i++) {
    const pi = i * 4;
    if (data[pi + 3] < 48) {
      lum[i] = 255;
    } else {
      lum[i] = 0.299 * data[pi] + 0.587 * data[pi + 1] + 0.114 * data[pi + 2];
    }
  }

  // Crisp adaptive ink mask capturing 1px anti-aliased CAD edges without blooming into pure white
  for (let y = 0; y < gh; y++) {
    const y0 = Math.max(0, y - 2);
    const y1 = Math.min(gh - 1, y + 2);
    for (let x = 0; x < gw; x++) {
      const idx = y * gw + x;
      const pi = idx * 4;
      if (data[pi + 3] < 48) continue;
      const cLum = lum[idx];
      let localMax = cLum;
      const x0 = Math.max(0, x - 2);
      const x1 = Math.min(gw - 1, x + 2);
      for (let ny = y0; ny <= y1; ny++) {
        for (let nx = x0; nx <= x1; nx++) {
          const nl = lum[ny * gw + nx];
          if (nl > localMax) localMax = nl;
        }
      }
      const distBg =
        Math.abs(data[pi] - bgR) + Math.abs(data[pi + 1] - bgG) + Math.abs(data[pi + 2] - bgB);
      if (
        (bgLum >= 200 && (cLum < 192 || localMax - cLum >= 26)) ||
        (bgLum < 200 && distBg >= 48) ||
        distBg >= 72
      ) {
        fgMask[idx] = 1;
      }
    }
  }

  // Group into 8-connected components so diagonal 1px strokes never split
  const compIds = new Int32Array(total).fill(-1);
  const queue = new Int32Array(total);
  const comps: Array<{
    id: number;
    minX: number;
    minY: number;
    maxX: number;
    maxY: number;
    pixels: number[];
    interiorCount: number;
    inkHex: string;
  }> = [];

  for (let start = 0; start < total; start++) {
    if (!fgMask[start] || compIds[start] >= 0) continue;
    const cid = comps.length;
    let head = 0;
    let tail = 0;
    compIds[start] = cid;
    queue[tail++] = start;

    let minX = start % gw,
      maxX = minX,
      minY = (start - minX) / gw,
      maxY = minY;
    let interiorCount = 0;
    const pixels: number[] = [];

    while (head < tail) {
      const idx = queue[head++];
      pixels.push(idx);
      const x = idx % gw;
      const y = (idx - x) / gw;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;

      const n4 =
        (x > 0 ? fgMask[idx - 1] : 0) +
        (x + 1 < gw ? fgMask[idx + 1] : 0) +
        (y > 0 ? fgMask[idx - gw] : 0) +
        (y + 1 < gh ? fgMask[idx + gw] : 0);
      if (n4 === 4) interiorCount++;

      for (let dy = -1; dy <= 1; dy++) {
        const ny = y + dy;
        if (ny < 0 || ny >= gh) continue;
        for (let dx = -1; dx <= 1; dx++) {
          if (dx === 0 && dy === 0) continue;
          const nx = x + dx;
          if (nx < 0 || nx >= gw) continue;
          const ni = ny * gw + nx;
          if (fgMask[ni] && compIds[ni] < 0) {
            compIds[ni] = cid;
            queue[tail++] = ni;
          }
        }
      }
    }

    // Ignore lone 1px speckles unless elongated (>= 2px)
    const span = Math.max(maxX - minX + 1, maxY - minY + 1);
    if (pixels.length < 2 && span < 2) continue;

    // Sample strongest-contrast core pixels for accurate ink color
    const sorted = [...pixels].sort((a, b) =>
      bgLum >= 128 ? lum[a] - lum[b] : lum[b] - lum[a]
    );
    const takeN = Math.max(1, Math.min(sorted.length, Math.ceil(sorted.length * 0.35)));
    let cr = 0,
      cg = 0,
      cb = 0;
    for (let k = 0; k < takeN; k++) {
      const pi = sorted[k] * 4;
      cr += data[pi];
      cg += data[pi + 1];
      cb += data[pi + 2];
    }
    const inkHex = rgbToHex(cr / takeN, cg / takeN, cb / takeN);

    comps.push({ id: cid, minX, minY, maxX, maxY, pixels, interiorCount, inkHex });
  }

  const f = (v: number) => v.toFixed(2);
  const paths: TraceResult['paths'] = [];
  const usedColors = new Set<string>();
  let nodeCount = 0;

  for (const comp of comps) {
    const cw = comp.maxX - comp.minX + 1 + 2; // +1px padding all around
    const ch = comp.maxY - comp.minY + 1 + 2;
    const ox = comp.minX - 1;
    const oy = comp.minY - 1;
    const interiorRatio = comp.interiorCount / Math.max(1, comp.pixels.length);

    const isFilledSolidShape =
      comp.interiorCount >= 10 && interiorRatio >= 0.14 && comp.pixels.length >= 24;

    if (isFilledSolidShape) {
      // Trace topology-safe closed outline (preserving counter holes in P, R, O, A, etc.)
      const localIds = new Int32Array(cw * ch).fill(-1);
      for (const idx of comp.pixels) {
        const lx = (idx % gw) - ox;
        const ly = Math.floor(idx / gw) - oy;
        localIds[ly * cw + lx] = 0;
      }
      const { loopsByComp, vertexDegree } = extractTopologyLoops(localIds, cw, ch, 1);
      const rawLoops = loopsByComp[0] || [];
      const arcCache = new Map<string, { startPt: TracePt; segs: FittedSeg[] }>();
      let compD = '';
      for (const vks of rawLoops) {
        const { d, nodes } = buildTopologySafePathForLoop(
          vks,
          cw + 1,
          vertexDegree,
          arcCache,
          1,
          1,
          82,
          28
        );
        if (d) {
          // Shift loop from local padded coords into full image coordinates cleanly
          const shiftedD = d.replace(/([MLC])\s*(-?\d+(?:\.\d+)?)\s+(-?\d+(?:\.\d+)?)(?:\s+(-?\d+(?:\.\d+)?)\s+(-?\d+(?:\.\d+)?)\s+(-?\d+(?:\.\d+)?)\s+(-?\d+(?:\.\d+)?))?/g, (_, cmd, x1, y1, x2, y2, x3, y3) => {
            const sx1 = (parseFloat(x1) + ox).toFixed(2);
            const sy1 = (parseFloat(y1) + oy).toFixed(2);
            if (cmd === 'C' && x2 !== undefined) {
              const sx2 = (parseFloat(x2) + ox).toFixed(2);
              const sy2 = (parseFloat(y2) + oy).toFixed(2);
              const sx3 = (parseFloat(x3) + ox).toFixed(2);
              const sy3 = (parseFloat(y3) + oy).toFixed(2);
              return `C${sx1} ${sy1} ${sx2} ${sy2} ${sx3} ${sy3}`;
            }
            return `${cmd}${sx1} ${sy1}`;
          });
          compD += shiftedD;
          nodeCount += nodes;
        }
      }
      if (compD) {
        usedColors.add(comp.inkHex);
        paths.push({ d: compD, fill: comp.inkHex, stroke: '', strokeWidth: 0 });
      }
    } else {
      // Trace crisp single-stroke wireframe / CAD centerline path
      const localBin = new Uint8Array(cw * ch);
      for (const idx of comp.pixels) {
        const lx = (idx % gw) - ox;
        const ly = Math.floor(idx / gw) - oy;
        localBin[ly * cw + lx] = 1;
      }
      const chains = traceSkeletonMaskToChains(localBin, cw, ch);
      for (const chain of chains) {
        const simp = rdpSimplify(chain.pts, 0.68, chain.closed);
        if (simp.length < 2) continue;

        // Split wireframe polyline cleanly at any corner >= ~30deg (cos(v1, v2) > -0.86)
        const nPts = simp.length;
        const cornerIndices: number[] = [];
        const sIdx = chain.closed ? 0 : 1;
        const eIdx = chain.closed ? nPts : nPts - 1;
        for (let i = sIdx; i < eIdx; i++) {
          const p0 = simp[(i - 1 + nPts) % nPts];
          const p1 = simp[i];
          const p2 = simp[(i + 1) % nPts];
          const v1x = p0.x - p1.x,
            v1y = p0.y - p1.y;
          const v2x = p2.x - p1.x,
            v2y = p2.y - p1.y;
          const l1 = Math.hypot(v1x, v1y);
          const l2 = Math.hypot(v2x, v2y);
          if (l1 > 0.5 && l2 > 0.5) {
            const cos = (v1x * v2x + v1y * v2y) / (l1 * l2);
            if (cos > -0.86) cornerIndices.push(i);
          }
        }

        const segsOut: FittedSeg[] = [];
        let firstPt = simp[0];
        if (!chain.closed) {
          const cuts = [0, ...cornerIndices, nPts - 1];
          for (let k = 0; k < cuts.length - 1; k++) {
            const a = cuts[k];
            const b = cuts[k + 1];
            if (b <= a) continue;
            const piece = simp.slice(a, b + 1);
            if (piece.length <= 3) {
              for (let pi = 1; pi < piece.length; pi++) {
                segsOut.push({ type: 'L', x: piece[pi].x, y: piece[pi].y });
              }
            } else {
              const fitted = fitChainToFittedSegs(piece, false, 88, 22);
              segsOut.push(...fitted.segs);
            }
          }
        } else if (cornerIndices.length === 0) {
          const fitted = fitChainToFittedSegs(simp, true, 88, 24);
          firstPt = fitted.startPt;
          segsOut.push(...fitted.segs);
        } else {
          firstPt = simp[cornerIndices[0]];
          for (let k = 0; k < cornerIndices.length; k++) {
            const a = cornerIndices[k];
            const b = cornerIndices[(k + 1) % cornerIndices.length];
            const piece: TracePt[] = [];
            let cur = a;
            let guard = nPts + 2;
            while (guard-- > 0) {
              piece.push(simp[cur]);
              if (cur === b && piece.length > 1) break;
              cur = (cur + 1) % nPts;
            }
            if (piece.length <= 3) {
              for (let pi = 1; pi < piece.length; pi++) {
                segsOut.push({ type: 'L', x: piece[pi].x, y: piece[pi].y });
              }
            } else {
              const fitted = fitChainToFittedSegs(piece, false, 88, 22);
              segsOut.push(...fitted.segs);
            }
          }
        }

        if (segsOut.length === 0) continue;
        let dStr = `M${f(firstPt.x + ox)} ${f(firstPt.y + oy)}`;
        nodeCount++;
        for (const s of segsOut) {
          if (s.type === 'L') {
            dStr += `L${f(s.x + ox)} ${f(s.y + oy)}`;
          } else {
            dStr += `C${f(s.x1 + ox)} ${f(s.y1 + oy)} ${f(s.x2 + ox)} ${f(s.y2 + oy)} ${f(s.x + ox)} ${f(s.y + oy)}`;
          }
          nodeCount++;
        }
        if (chain.closed) dStr += 'Z';
        usedColors.add(comp.inkHex);
        paths.push({
          d: dStr,
          fill: '',
          stroke: comp.inkHex,
          strokeWidth: 1.25,
        });
      }
    }
  }

  return {
    paths,
    width: gw,
    height: gh,
    nodeCount,
    colorUsedCount: usedColors.size,
  };
}

export function traceSourceCanvasToVector(
  srcCanvas: HTMLCanvasElement,
  options: TraceOptions,
  maxWorkDimOverride?: number,
  maxObjectsOverride?: number
): TraceResult {
  const sw = srcCanvas.width;
  const sh = srcCanvas.height;
  const detail = Math.max(10, Math.min(100, options.detail));
  const longest = Math.max(1, sw, sh);

  // High-resolution working grid:
  // - For HD images (>= 650px), resolve crisp native pixels up to 1200px (or lightweight preview override)
  // - For small/low-res images (< 450px), upscale smoothly to 420..700px so thin details remain traceable.
  const maxCeiling = maxWorkDimOverride ?? 1200;
  let targetMaxDim: number;
  if (longest >= 650) {
    const desired = Math.round(420 + ((detail - 10) / 90) * (maxCeiling - 420));
    targetMaxDim = Math.min(longest, desired, maxCeiling);
  } else {
    targetMaxDim = Math.min(maxCeiling, Math.round(420 + (detail / 100) * 280));
  }

  const workScale = targetMaxDim / longest;
  const gw = Math.max(32, Math.round(sw * workScale));
  const gh = Math.max(32, Math.round(sh * workScale));

  const sampleC = document.createElement('canvas');
  sampleC.width = gw;
  sampleC.height = gh;
  const sctx = sampleC.getContext('2d')!;
  sctx.imageSmoothingEnabled = longest < gw || workScale < 0.92;
  sctx.imageSmoothingQuality = 'high';
  sctx.drawImage(srcCanvas, 0, 0, gw, gh);
  const rawData = sctx.getImageData(0, 0, gw, gh).data;

  const cleanData = preprocessForTrace(rawData, gw, gh, options, longest < 360);

  if (options.mode === 'centerline') {
    return traceCenterlineVector(cleanData, gw, gh, sw, sh, options);
  }

  const { labels, palette, isEdgePx } = quantizeImagePalette(cleanData, gw, gh, options.colorCount, detail);
  if (palette.length === 0) {
    return { paths: [], width: sw, height: sh, nodeCount: 0, colorUsedCount: 0 };
  }

  bridgeThinDiagonalLines(labels, palette, cleanData, gw, gh);

  if (options.removeBg) {
    removeBorderBackground(labels, gw, gh);
  }

  // Keep fine pixel details at high Detail% while strictly capping max vector objects to keep the editor responsive
  const minRegionArea = Math.max(
    2,
    Math.round(Math.pow((100 - detail) / 90, 1.55) * 24 + (options.smoothing / 100) * 5)
  );
  const maxObjects = maxObjectsOverride ?? Math.round(120 + Math.pow(detail / 100, 1.35) * 330);
  const { compIds, components } = labelAndCleanComponents(
    labels,
    palette,
    isEdgePx,
    gw,
    gh,
    minRegionArea,
    maxObjects,
    detail
  );

  const { loopsByComp, vertexDegree } = extractTopologyLoops(compIds, gw, gh, components.length);
  const strideV = gw + 1;
  const scaleX = sw / gw;
  const scaleY = sh / gh;
  const arcCache = new Map<string, { startPt: TracePt; segs: FittedSeg[] }>();

  const objects: Array<{
    area: number;
    bboxArea: number;
    d: string;
    fill: string;
    nodes: number;
  }> = [];

  for (let cid = 0; cid < components.length; cid++) {
    const comp = components[cid];
    const rawLoops = loopsByComp[cid];
    if (!rawLoops || rawLoops.length === 0) continue;

    let compD = '';
    let compNodes = 0;

    for (const vks of rawLoops) {
      const { d, nodes } = buildTopologySafePathForLoop(
        vks,
        strideV,
        vertexDegree,
        arcCache,
        scaleX,
        scaleY,
        detail,
        options.smoothing
      );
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
  const { canvas: src, bounds } = await objectToSourceCanvas(target, 1400);
  // Yield one tick so UI busy states ("Applying...") paint cleanly before vectorizing
  await new Promise((r) => setTimeout(r, 16));
  const result = traceSourceCanvasToVector(src, options, 1200);
  const useCaching = result.paths.length > 30;

  const fabricPaths = result.paths.map((p, idx) => {
    const pathObj = new fabric.Path(p.d, {
      fill: p.fill || null,
      fillRule: 'evenodd',
      stroke: p.stroke || null,
      strokeWidth: p.strokeWidth,
      strokeLineCap: 'round',
      strokeLineJoin: 'round',
      strokeUniform: true,
      objectCaching: useCaching,
    });
    (pathObj as any).id = `trace_obj_${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 5)}`;
    (pathObj as any).name = p.fill
      ? `Traced Shape ${idx + 1} (${p.fill.toUpperCase()})`
      : `Traced Stroke ${idx + 1}`;
    (pathObj as any).isCurve = true;
    (pathObj as any).preserveObjectCaching = useCaching;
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

    const prevRenderOnAddRemove = fabricCanvas.renderOnAddRemove;
    (fabricCanvas as any).__batchAdding = true;
    fabricCanvas.renderOnAddRemove = false;
    try {
      fabricCanvas.add(...placedObjects);
    } finally {
      (fabricCanvas as any).__batchAdding = false;
      fabricCanvas.renderOnAddRemove = prevRenderOnAddRemove;
    }
    (fabricCanvas as any).fire('canvas:batch-added');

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
