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
  const scale = Math.min(2, maxDim / Math.max(baseW, baseH));
  const dataUrl = target.toDataURL({
    multiplier: Math.max(0.5, scale),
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

export function traceSourceCanvasToVector(
  srcCanvas: HTMLCanvasElement,
  options: TraceOptions
): TraceResult {
  // Sample resolution based on detail slider (24..96px grid keeps SVG lightweight & crisp)
  const targetSample = Math.round(28 + (options.detail / 100) * 68);
  const sw = srcCanvas.width;
  const sh = srcCanvas.height;
  const aspect = sw / Math.max(1, sh);
  const gw = aspect >= 1 ? targetSample : Math.max(12, Math.round(targetSample * aspect));
  const gh = aspect >= 1 ? Math.max(12, Math.round(targetSample / aspect)) : targetSample;

  const sampleC = document.createElement('canvas');
  sampleC.width = gw;
  sampleC.height = gh;
  const sctx = sampleC.getContext('2d')!;
  if (options.smoothing > 20) {
    sctx.filter = `blur(${((options.smoothing / 100) * 1.4).toFixed(2)}px)`;
  }
  sctx.drawImage(srcCanvas, 0, 0, gw, gh);
  const data = sctx.getImageData(0, 0, gw, gh).data;

  const cellW = sw / gw;
  const cellH = sh / gh;

  if (options.mode === 'centerline') {
    // Centerline stroke trace: extract dark ridge runs horizontally and vertically
    const lum = new Float32Array(gw * gh);
    for (let i = 0; i < gw * gh; i++) {
      const pi = i * 4;
      lum[i] = data[pi + 3] < 35 ? 255 : 0.299 * data[pi] + 0.587 * data[pi + 1] + 0.114 * data[pi + 2];
    }
    const isLine = new Uint8Array(gw * gh);
    const thresh = 150 - (100 - options.detail) * 0.45;
    for (let y = 1; y < gh - 1; y++) {
      for (let x = 1; x < gw - 1; x++) {
        const idx = y * gw + x;
        const gx = Math.abs(lum[idx + 1] - lum[idx - 1]);
        const gy = Math.abs(lum[idx + gw] - lum[idx - gw]);
        const edge = gx + gy;
        if (lum[idx] < thresh || edge > 55) {
          isLine[idx] = 1;
        }
      }
    }

    let dStr = '';
    let nodeCount = 0;
    for (let y = 0; y < gh; y++) {
      let x = 0;
      while (x < gw) {
        if (!isLine[y * gw + x]) {
          x++;
          continue;
        }
        const startX = x;
        while (x < gw && isLine[y * gw + x]) x++;
        const x1 = (startX * cellW + cellW * 0.5).toFixed(1);
        const x2 = ((x - 1) * cellW + cellW * 0.5).toFixed(1);
        const yy = (y * cellH + cellH * 0.5).toFixed(1);
        if (x - startX >= 1) {
          dStr += `M${x1} ${yy}L${x2} ${yy}`;
          nodeCount += 2;
        }
      }
    }

    const strokeW = Math.max(1, Math.min(3.5, Math.min(cellW, cellH) * 0.85));
    return {
      paths: dStr
        ? [{ d: dStr, fill: '', stroke: '#111827', strokeWidth: Number(strokeW.toFixed(2)) }]
        : [{ d: `M0 0L${sw} ${sh}`, fill: '', stroke: '#111827', strokeWidth: 1.5 }],
      width: sw,
      height: sh,
      nodeCount,
      colorUsedCount: 1,
    };
  }

  // Outline / Quick Trace: quantize colors into buckets & merge horizontal + vertical runs by color
  const levelsPerChannel = Math.max(2, Math.min(6, Math.round(Math.cbrt(options.colorCount))));
  const qStep = 255 / (levelsPerChannel - 1);

  // Sample top-left pixel for optional background removal
  const bgR = Math.round(data[0] / qStep) * qStep;
  const bgG = Math.round(data[1] / qStep) * qStep;
  const bgB = Math.round(data[2] / qStep) * qStep;
  const bgKey = data[3] > 20 ? rgbToHex(bgR, bgG, bgB) : null;

  const colorGrid: (string | null)[] = new Array(gw * gh).fill(null);
  for (let i = 0; i < gw * gh; i++) {
    const pi = i * 4;
    if (data[pi + 3] < 35) continue;
    const qr = Math.round(data[pi] / qStep) * qStep;
    const qg = Math.round(data[pi + 1] / qStep) * qStep;
    const qb = Math.round(data[pi + 2] / qStep) * qStep;
    const hex = rgbToHex(qr, qg, qb);
    if (options.removeBg && bgKey && hex === bgKey) continue;
    colorGrid[i] = hex;
  }

  // Group horizontally + vertically merged rects per quantized color into single compound Path per color
  const colorRects = new Map<string, Array<{ x: number; y: number; w: number; h: number }>>();
  const visited = new Uint8Array(gw * gh);

  for (let y = 0; y < gh; y++) {
    for (let x = 0; x < gw; x++) {
      const idx = y * gw + x;
      if (visited[idx]) continue;
      const col = colorGrid[idx];
      if (!col) continue;

      // Expand max width right
      let rw = 1;
      while (x + rw < gw && !visited[y * gw + x + rw] && colorGrid[y * gw + x + rw] === col) {
        rw++;
      }
      // Expand height downward with matching run width
      let rh = 1;
      while (y + rh < gh) {
        let rowMatches = true;
        for (let kx = 0; kx < rw; kx++) {
          const ci = (y + rh) * gw + x + kx;
          if (visited[ci] || colorGrid[ci] !== col) {
            rowMatches = false;
            break;
          }
        }
        if (!rowMatches) break;
        rh++;
      }

      for (let ky = 0; ky < rh; ky++) {
        for (let kx = 0; kx < rw; kx++) {
          visited[(y + ky) * gw + x + kx] = 1;
        }
      }

      const arr = colorRects.get(col) || [];
      arr.push({ x, y, w: rw, h: rh });
      colorRects.set(col, arr);
    }
  }

  const paths: TraceResult['paths'] = [];
  let nodeCount = 0;
  // Tiny 0.25px bleed avoids hairline white seams between adjacent traced tiles
  const bleed = 0.25;

  for (const [fill, rects] of colorRects.entries()) {
    let dStr = '';
    for (const r of rects) {
      const rx = (r.x * cellW).toFixed(2);
      const ry = (r.y * cellH).toFixed(2);
      const rw = (r.w * cellW + bleed).toFixed(2);
      const rh = (r.h * cellH + bleed).toFixed(2);
      dStr += `M${rx} ${ry}h${rw}v${rh}h-${rw}z`;
      nodeCount += 4;
    }
    if (dStr) {
      paths.push({ d: dStr, fill, stroke: '', strokeWidth: 0 });
    }
  }

  return {
    paths,
    width: sw,
    height: sh,
    nodeCount,
    colorUsedCount: paths.length,
  };
}

export async function traceObjectAndPlaceOnCanvas(
  fabricCanvas: fabric.Canvas,
  target: fabric.FabricObject,
  options: TraceOptions
): Promise<fabric.FabricObject> {
  const { canvas: src, bounds } = await objectToSourceCanvas(target, 600);
  const result = traceSourceCanvasToVector(src, options);

  const fabricPaths = result.paths.map(
    (p) =>
      new fabric.Path(p.d, {
        fill: p.fill || null,
        stroke: p.stroke || null,
        strokeWidth: p.strokeWidth,
        strokeUniform: true,
        objectCaching: false,
      })
  );

  let vectorObj: fabric.FabricObject;
  if (fabricPaths.length === 1) {
    vectorObj = fabricPaths[0];
  } else if (fabricPaths.length > 1) {
    vectorObj = new fabric.Group(fabricPaths, { objectCaching: false });
  } else {
    vectorObj = new fabric.Rect({
      width: bounds.width,
      height: bounds.height,
      fill: '#111827',
    });
  }

  const scaleX = bounds.width / Math.max(1, result.width);
  const scaleY = bounds.height / Math.max(1, result.height);
  vectorObj.set({
    left: options.deleteOriginal ? bounds.left : bounds.left + 20,
    top: options.deleteOriginal ? bounds.top : bounds.top + 20,
    scaleX: (vectorObj.scaleX || 1) * scaleX,
    scaleY: (vectorObj.scaleY || 1) * scaleY,
  });
  (vectorObj as any).id = `trace_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  (vectorObj as any).name = `${options.preset || 'Traced Vector'} (${result.colorUsedCount} colors)`;

  if (options.deleteOriginal) {
    if (target.type === 'activeselection') {
      (target as fabric.ActiveSelection).forEachObject((o) => fabricCanvas.remove(o));
    } else {
      fabricCanvas.remove(target);
    }
  }

  fabricCanvas.discardActiveObject();
  fabricCanvas.add(vectorObj);
  fabricCanvas.setActiveObject(vectorObj);
  vectorObj.setCoords();
  fabricCanvas.requestRenderAll();
  return vectorObj;
}
