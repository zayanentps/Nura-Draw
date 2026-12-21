export type BlurEffectId =
  | 'gaussian'
  | 'directional_smooth'
  | 'feather'
  | 'jaggy_despeckle'
  | 'low_pass'
  | 'motion_blur'
  | 'radial_blur'
  | 'smart_blur'
  | 'smooth'
  | 'soften'
  | 'tune_blur'
  | 'zoom_blur';

export type FeatherEdgeMode = 'linear' | 'curved' | 'smooth';
export type RadialBlurMode = 'spin' | 'zoom';

export interface BlurEffectParams {
  amount: number; // 1..100
  angle: number; // 0..360 (Directional Smooth, Motion Blur)
  threshold: number; // 5..100 (Smart Blur)
  edgeMode: FeatherEdgeMode; // Feather
  radialMode: RadialBlurMode; // Radial Blur
  centerX: number; // 0..1 (Radial Blur, Zoom)
  centerY: number; // 0..1 (Radial Blur, Zoom)
}

export const DEFAULT_BLUR_PARAMS: BlurEffectParams = {
  amount: 45,
  angle: 0,
  threshold: 35,
  edgeMode: 'smooth',
  radialMode: 'spin',
  centerX: 0.5,
  centerY: 0.5,
};

export interface BlurRenderResult {
  canvas: HTMLCanvasElement;
  padX: number;
  padY: number;
}

export function detectBlurEffectId(effectName: string): BlurEffectId | null {
  const eff = effectName.toLowerCase();
  if (eff.includes('tune blur')) return 'tune_blur';
  if (eff.includes('directional smooth')) return 'directional_smooth';
  if (eff.includes('feather')) return 'feather';
  if (eff.includes('gaussian blur')) return 'gaussian';
  if (eff.includes('jaggy despeckle')) return 'jaggy_despeckle';
  if (eff.includes('low pass')) return 'low_pass';
  if (eff.includes('motion blur')) return 'motion_blur';
  if (eff.includes('radial blur')) return 'radial_blur';
  if (eff.includes('smart blur')) return 'smart_blur';
  if (eff.includes('soften')) return 'soften';
  if (eff.includes('smooth')) return 'smooth';
  if (eff.includes('zoom')) return 'zoom_blur';
  return null;
}

export function isBlurEffectName(effectName: string): boolean {
  return detectBlurEffectId(effectName) !== null;
}

export function getBlurAmountLabel(id: BlurEffectId): string {
  switch (id) {
    case 'gaussian':
    case 'low_pass':
    case 'smart_blur':
      return 'Radius';
    case 'feather':
      return 'Width';
    case 'motion_blur':
      return 'Distance';
    case 'directional_smooth':
    case 'jaggy_despeckle':
    case 'radial_blur':
    case 'smooth':
    case 'soften':
    case 'tune_blur':
    case 'zoom_blur':
    default:
      return 'Amount';
  }
}

function clamp255(v: number): number {
  return v < 0 ? 0 : v > 255 ? 255 : Math.round(v);
}

/**
 * Scales a 0..100 slider value proportionally to image dimensions so blur feels
 * equally noticeable on both small logos and large high-res photos.
 */
function resolveRadiusPx(w: number, h: number, amount: number, scaleFactor = 1): number {
  const norm = Math.max(0, Math.min(1, amount / 100));
  if (norm <= 0.001) return 0;
  const minDim = Math.max(32, Math.min(w, h));
  // At 50% on a 400px image: ~14px radius; on a 1200px image: ~34px radius; on 100px: ~5px
  const baseScale = Math.max(0.4, Math.min(3.5, Math.sqrt(minDim / 260)));
  const px = (0.6 + Math.pow(norm, 1.25) * 26) * baseScale * scaleFactor;
  return Math.max(0.5, Math.min(96, px));
}

function createPaddedCanvas(
  src: HTMLCanvasElement,
  padX: number,
  padY: number
): { canvas: HTMLCanvasElement; w: number; h: number } {
  const w = Math.max(1, src.width + padX * 2);
  const h = Math.max(1, src.height + padY * 2);
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  ctx.drawImage(src, padX, padY);
  return { canvas: c, w, h };
}

/**
 * Converts RGBA Uint8ClampedArray into Float32 premultiplied RGBA buffers for halo-free blurring.
 */
function toPremultiplied(data: Uint8ClampedArray): Float32Array {
  const len = data.length;
  const out = new Float32Array(len);
  for (let i = 0; i < len; i += 4) {
    const a = data[i + 3];
    if (a === 0) continue;
    const af = a / 255;
    out[i] = data[i] * af;
    out[i + 1] = data[i + 1] * af;
    out[i + 2] = data[i + 2] * af;
    out[i + 3] = a;
  }
  return out;
}

function fromPremultiplied(src: Float32Array, dst: Uint8ClampedArray): void {
  const len = dst.length;
  for (let i = 0; i < len; i += 4) {
    const a = src[i + 3];
    if (a <= 0.35) {
      dst[i] = 0;
      dst[i + 1] = 0;
      dst[i + 2] = 0;
      dst[i + 3] = 0;
    } else {
      const inv = 255 / a;
      dst[i] = clamp255(src[i] * inv);
      dst[i + 1] = clamp255(src[i + 1] * inv);
      dst[i + 2] = clamp255(src[i + 2] * inv);
      dst[i + 3] = clamp255(a);
    }
  }
}

/**
 * Computes optimal box-blur radii for a 3-pass separable Gaussian approximation (Kovesi / Kutskir).
 */
function boxesForGauss(sigma: number, n: number): number[] {
  const wIdeal = Math.sqrt((12 * sigma * sigma) / n + 1);
  let wl = Math.floor(wIdeal);
  if (wl % 2 === 0) wl--;
  const wu = wl + 2;
  const mIdeal =
    (12 * sigma * sigma - n * wl * wl - 4 * n * wl - 3 * n) / (-4 * wl - 4);
  const m = Math.round(mIdeal);
  const sizes: number[] = [];
  for (let i = 0; i < n; i++) {
    sizes.push(i < m ? wl : wu);
  }
  return sizes;
}

function boxBlurH(
  src: Float32Array,
  dst: Float32Array,
  w: number,
  h: number,
  r: number
): void {
  if (r <= 0) {
    dst.set(src);
    return;
  }
  const iarr = 1 / (r + r + 1);
  for (let y = 0; y < h; y++) {
    const rowOff = y * w;
    let ti = rowOff * 4;
    let li = ti;
    let ri = (rowOff + Math.min(w - 1, r)) * 4;

    const fv0 = src[ti];
    const fv1 = src[ti + 1];
    const fv2 = src[ti + 2];
    const fv3 = src[ti + 3];
    const lastIdx = (rowOff + w - 1) * 4;
    const lv0 = src[lastIdx];
    const lv1 = src[lastIdx + 1];
    const lv2 = src[lastIdx + 2];
    const lv3 = src[lastIdx + 3];

    let val0 = (r + 1) * fv0;
    let val1 = (r + 1) * fv1;
    let val2 = (r + 1) * fv2;
    let val3 = (r + 1) * fv3;

    for (let j = 0; j < r; j++) {
      const idx = (rowOff + Math.min(w - 1, j)) * 4;
      val0 += src[idx];
      val1 += src[idx + 1];
      val2 += src[idx + 2];
      val3 += src[idx + 3];
    }

    for (let j = 0; j <= r && j < w; j++) {
      const idx = (rowOff + Math.min(w - 1, j + r)) * 4;
      val0 += src[idx] - fv0;
      val1 += src[idx + 1] - fv1;
      val2 += src[idx + 2] - fv2;
      val3 += src[idx + 3] - fv3;
      dst[ti] = val0 * iarr;
      dst[ti + 1] = val1 * iarr;
      dst[ti + 2] = val2 * iarr;
      dst[ti + 3] = val3 * iarr;
      ti += 4;
    }

    for (let j = r + 1; j < w - r; j++) {
      val0 += src[ri] - src[li];
      val1 += src[ri + 1] - src[li + 1];
      val2 += src[ri + 2] - src[li + 2];
      val3 += src[ri + 3] - src[li + 3];
      dst[ti] = val0 * iarr;
      dst[ti + 1] = val1 * iarr;
      dst[ti + 2] = val2 * iarr;
      dst[ti + 3] = val3 * iarr;
      li += 4;
      ri += 4;
      ti += 4;
    }

    for (let j = Math.max(r + 1, w - r); j < w; j++) {
      val0 += lv0 - src[li];
      val1 += lv1 - src[li + 1];
      val2 += lv2 - src[li + 2];
      val3 += lv3 - src[li + 3];
      dst[ti] = val0 * iarr;
      dst[ti + 1] = val1 * iarr;
      dst[ti + 2] = val2 * iarr;
      dst[ti + 3] = val3 * iarr;
      li += 4;
      ti += 4;
    }
  }
}

function boxBlurV(
  src: Float32Array,
  dst: Float32Array,
  w: number,
  h: number,
  r: number
): void {
  if (r <= 0) {
    dst.set(src);
    return;
  }
  const stride = w * 4;
  const iarr = 1 / (r + r + 1);
  for (let x = 0; x < w; x++) {
    let ti = x * 4;
    let li = ti;
    let ri = ti + Math.min(h - 1, r) * stride;

    const fv0 = src[ti];
    const fv1 = src[ti + 1];
    const fv2 = src[ti + 2];
    const fv3 = src[ti + 3];
    const lastIdx = ti + (h - 1) * stride;
    const lv0 = src[lastIdx];
    const lv1 = src[lastIdx + 1];
    const lv2 = src[lastIdx + 2];
    const lv3 = src[lastIdx + 3];

    let val0 = (r + 1) * fv0;
    let val1 = (r + 1) * fv1;
    let val2 = (r + 1) * fv2;
    let val3 = (r + 1) * fv3;

    for (let j = 0; j < r; j++) {
      const idx = ti + Math.min(h - 1, j) * stride;
      val0 += src[idx];
      val1 += src[idx + 1];
      val2 += src[idx + 2];
      val3 += src[idx + 3];
    }

    for (let j = 0; j <= r && j < h; j++) {
      const idx = ti + Math.min(h - 1, j + r) * stride;
      val0 += src[idx] - fv0;
      val1 += src[idx + 1] - fv1;
      val2 += src[idx + 2] - fv2;
      val3 += src[idx + 3] - fv3;
      dst[ti] = val0 * iarr;
      dst[ti + 1] = val1 * iarr;
      dst[ti + 2] = val2 * iarr;
      dst[ti + 3] = val3 * iarr;
      ti += stride;
    }

    for (let j = r + 1; j < h - r; j++) {
      val0 += src[ri] - src[li];
      val1 += src[ri + 1] - src[li + 1];
      val2 += src[ri + 2] - src[li + 2];
      val3 += src[ri + 3] - src[li + 3];
      dst[ti] = val0 * iarr;
      dst[ti + 1] = val1 * iarr;
      dst[ti + 2] = val2 * iarr;
      dst[ti + 3] = val3 * iarr;
      li += stride;
      ri += stride;
      ti += stride;
    }

    for (let j = Math.max(r + 1, h - r); j < h; j++) {
      val0 += lv0 - src[li];
      val1 += lv1 - src[li + 1];
      val2 += lv2 - src[li + 2];
      val3 += lv3 - src[li + 3];
      dst[ti] = val0 * iarr;
      dst[ti + 1] = val1 * iarr;
      dst[ti + 2] = val2 * iarr;
      dst[ti + 3] = val3 * iarr;
      li += stride;
      ti += stride;
    }
  }
}

/**
 * Pure, cross-browser 3-pass separable Gaussian blur in premultiplied RGBA float space.
 */
function gaussianBlurBuffer(
  src: Float32Array,
  w: number,
  h: number,
  sigma: number,
  passes = 3
): Float32Array {
  const work = new Float32Array(src);
  if (sigma <= 0.1) return work;
  const tmp = new Float32Array(work.length);
  const sizes = boxesForGauss(sigma, passes);
  for (let i = 0; i < passes; i++) {
    const r = Math.max(0, Math.floor((sizes[i] - 1) / 2));
    if (r === 0) continue;
    boxBlurH(work, tmp, w, h, r);
    boxBlurV(tmp, work, w, h, r);
  }
  return work;
}

/**
 * Bilinear sample from premultiplied RGBA float buffer. Out-of-bounds returns transparent (0,0,0,0).
 */
function sampleBilinearPremul(
  buf: Float32Array,
  w: number,
  h: number,
  sx: number,
  sy: number,
  out: Float32Array
): void {
  if (sx < -0.5 || sy < -0.5 || sx > w - 0.5 || sy > h - 0.5) {
    out[0] = 0;
    out[1] = 0;
    out[2] = 0;
    out[3] = 0;
    return;
  }
  const cx = sx < 0 ? 0 : sx > w - 1 ? w - 1 : sx;
  const cy = sy < 0 ? 0 : sy > h - 1 ? h - 1 : sy;
  const x0 = Math.floor(cx);
  const y0 = Math.floor(cy);
  const x1 = x0 + 1 < w ? x0 + 1 : x0;
  const y1 = y0 + 1 < h ? y0 + 1 : y0;
  const fx = cx - x0;
  const fy = cy - y0;
  const w00 = (1 - fx) * (1 - fy);
  const w10 = fx * (1 - fy);
  const w01 = (1 - fx) * fy;
  const w11 = fx * fy;

  const i00 = (y0 * w + x0) * 4;
  const i10 = (y0 * w + x1) * 4;
  const i01 = (y1 * w + x0) * 4;
  const i11 = (y1 * w + x1) * 4;

  out[0] = buf[i00] * w00 + buf[i10] * w10 + buf[i01] * w01 + buf[i11] * w11;
  out[1] = buf[i00 + 1] * w00 + buf[i10 + 1] * w10 + buf[i01 + 1] * w01 + buf[i11 + 1] * w11;
  out[2] = buf[i00 + 2] * w00 + buf[i10 + 2] * w10 + buf[i01 + 2] * w01 + buf[i11 + 2] * w11;
  out[3] = buf[i00 + 3] * w00 + buf[i10 + 3] * w10 + buf[i01 + 3] * w01 + buf[i11 + 3] * w11;
}

function easeEdge(t: number, mode: FeatherEdgeMode): number {
  const c = t < 0 ? 0 : t > 1 ? 1 : t;
  if (mode === 'curved') return Math.sin(c * Math.PI * 0.5);
  if (mode === 'smooth') return c * c * (3 - 2 * c);
  return c;
}

function hasTransparentBorder(data: Uint8ClampedArray, w: number, h: number): boolean {
  let transparentCount = 0;
  const samples = Math.min(w, 64);
  const stepX = Math.max(1, Math.floor(w / samples));
  for (let x = 0; x < w; x += stepX) {
    if (data[x * 4 + 3] < 245) transparentCount++;
    if (data[((h - 1) * w + x) * 4 + 3] < 245) transparentCount++;
  }
  const stepY = Math.max(1, Math.floor(h / samples));
  for (let y = 0; y < h; y += stepY) {
    if (data[y * w * 4 + 3] < 245) transparentCount++;
    if (data[(y * w + w - 1) * 4 + 3] < 245) transparentCount++;
  }
  return transparentCount >= 4;
}

function applyRankMedian3x3(
  srcData: Uint8ClampedArray,
  dstData: Uint8ClampedArray,
  w: number,
  h: number,
  blend: number
): void {
  const rs = new Uint8Array(9);
  const gs = new Uint8Array(9);
  const bs = new Uint8Array(9);
  const as = new Uint8Array(9);
  dstData.set(srcData);

  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      let n = 0;
      for (let ky = -1; ky <= 1; ky++) {
        for (let kx = -1; kx <= 1; kx++) {
          const idx = ((y + ky) * w + (x + kx)) * 4;
          rs[n] = srcData[idx];
          gs[n] = srcData[idx + 1];
          bs[n] = srcData[idx + 2];
          as[n] = srcData[idx + 3];
          n++;
        }
      }
      rs.sort();
      gs.sort();
      bs.sort();
      as.sort();
      const di = (y * w + x) * 4;
      dstData[di] = clamp255(srcData[di] + (rs[4] - srcData[di]) * blend);
      dstData[di + 1] = clamp255(srcData[di + 1] + (gs[4] - srcData[di + 1]) * blend);
      dstData[di + 2] = clamp255(srcData[di + 2] + (bs[4] - srcData[di + 2]) * blend);
      dstData[di + 3] = clamp255(srcData[di + 3] + (as[4] - srcData[di + 3]) * blend);
    }
  }
}

/**
 * Applies any of the 12 Blur effects with pure cross-browser pixel algorithms
 * and optional transparent padding so edges never clip abruptly.
 */
export function applyBlurEffect(
  srcCanvas: HTMLCanvasElement,
  effectId: BlurEffectId,
  rawParams: Partial<BlurEffectParams>,
  allowPadding = true
): BlurRenderResult {
  const params: BlurEffectParams = {
    ...DEFAULT_BLUR_PARAMS,
    ...rawParams,
  };
  const sw = Math.max(1, srcCanvas.width);
  const sh = Math.max(1, srcCanvas.height);
  const norm = Math.max(0, Math.min(1, params.amount / 100));

  // Detect whether we should add outer transparent padding so blur spreads beyond object bounds
  let padX = 0;
  let padY = 0;
  if (allowPadding) {
    const srcCtxCheck = srcCanvas.getContext('2d');
    const sampleImg = srcCtxCheck?.getImageData(0, 0, sw, sh).data;
    const isCutout = sampleImg ? hasTransparentBorder(sampleImg, sw, sh) : false;

    if (
      effectId === 'gaussian' ||
      effectId === 'low_pass' ||
      effectId === 'smooth' ||
      effectId === 'soften'
    ) {
      const r = resolveRadiusPx(sw, sh, params.amount, effectId === 'low_pass' ? 1.15 : 1);
      // Always pad Gaussian/Low Pass/Smooth/Soften so edges blur softly without a hard crop line
      const pad = Math.min(Math.round(Math.min(sw, sh) * 0.45), Math.ceil(r * 2.1), 110);
      padX = pad;
      padY = pad;
    } else if (effectId === 'motion_blur') {
      const rad = (params.angle * Math.PI) / 180;
      const dist = resolveRadiusPx(sw, sh, params.amount, 1.5);
      padX = Math.min(Math.round(sw * 0.45), Math.ceil(Math.abs(Math.cos(rad)) * dist), 110);
      padY = Math.min(Math.round(sh * 0.45), Math.ceil(Math.abs(Math.sin(rad)) * dist), 110);
    } else if (effectId === 'directional_smooth') {
      const rad = (params.angle * Math.PI) / 180;
      const dist = resolveRadiusPx(sw, sh, params.amount, 0.9);
      if (isCutout) {
        padX = Math.min(Math.round(sw * 0.35), Math.ceil(Math.abs(Math.cos(rad)) * dist * 1.4), 72);
        padY = Math.min(Math.round(sh * 0.35), Math.ceil(Math.abs(Math.sin(rad)) * dist * 1.4), 72);
      }
    } else if ((effectId === 'radial_blur' || effectId === 'zoom_blur') && isCutout) {
      const pad = Math.min(Math.round(Math.min(sw, sh) * 0.2), Math.ceil(norm * 36), 48);
      padX = pad;
      padY = pad;
    }
  }

  const { canvas: workCanvas, w, h } = createPaddedCanvas(srcCanvas, padX, padY);
  const ctx = workCanvas.getContext('2d')!;
  const imgData = ctx.getImageData(0, 0, w, h);
  const srcData = new Uint8ClampedArray(imgData.data);
  const outData = imgData.data;

  if (norm <= 0.001) {
    return { canvas: workCanvas, padX, padY };
  }

  // 1. FEATHER — Smooth inward alpha fade on both opaque boxes & cutout silhouettes
  if (effectId === 'feather') {
    const rad = Math.max(2, Math.round(2 + norm * Math.min(w, h) * 0.42));
    const premul = toPremultiplied(srcData);
    // Blur alpha mask smoothly via separable Gaussian
    const maskBlur = gaussianBlurBuffer(premul, w, h, Math.max(1.2, rad * 0.42), 3);

    for (let y = 0; y < h; y++) {
      const edgeY = Math.min(y + 1, h - y) / rad;
      for (let x = 0; x < w; x++) {
        const idx = (y * w + x) * 4;
        const origA = srcData[idx + 3];
        if (origA === 0) continue;
        const edgeX = Math.min(x + 1, w - x) / rad;
        const rectFactor = easeEdge(edgeX, params.edgeMode) * easeEdge(edgeY, params.edgeMode);
        const contourT = Math.min(1, maskBlur[idx + 3] / Math.max(1, origA));
        const contourFactor = easeEdge(contourT, params.edgeMode);
        // Stronger of inward box fade or cutout contour fade
        const alphaScale = Math.min(rectFactor, contourFactor);
        outData[idx + 3] = clamp255(origA * alphaScale);
      }
    }
    ctx.putImageData(imgData, 0, 0);
    return { canvas: workCanvas, padX, padY };
  }

  // 2. GAUSSIAN BLUR — True 3-pass separable premultiplied Gaussian
  if (effectId === 'gaussian') {
    const sigma = resolveRadiusPx(sw, sh, params.amount, 1);
    const premul = toPremultiplied(srcData);
    const blurred = gaussianBlurBuffer(premul, w, h, sigma, 3);
    fromPremultiplied(blurred, outData);
    ctx.putImageData(imgData, 0, 0);
    return { canvas: workCanvas, padX, padY };
  }

  // 3. LOW PASS — Wide low-frequency smoothing filter
  if (effectId === 'low_pass') {
    const sigma = resolveRadiusPx(sw, sh, params.amount, 1.25);
    const premul = toPremultiplied(srcData);
    const blurred = gaussianBlurBuffer(premul, w, h, sigma, 3);
    fromPremultiplied(blurred, outData);
    ctx.putImageData(imgData, 0, 0);
    return { canvas: workCanvas, padX, padY };
  }

  // 4. SMOOTH — Gentle balanced multi-pass smoothing
  if (effectId === 'smooth') {
    const sigma = resolveRadiusPx(sw, sh, params.amount, 0.72);
    const premul = toPremultiplied(srcData);
    const blurred = gaussianBlurBuffer(premul, w, h, sigma, 2);
    const mix = 0.45 + norm * 0.55;
    for (let i = 0; i < premul.length; i++) {
      blurred[i] = premul[i] + (blurred[i] - premul[i]) * mix;
    }
    fromPremultiplied(blurred, outData);
    ctx.putImageData(imgData, 0, 0);
    return { canvas: workCanvas, padX, padY };
  }

  // 5. SOFTEN — Dreamy optical glow (premultiplied Gaussian + gentle screen blend)
  if (effectId === 'soften') {
    const sigma = resolveRadiusPx(sw, sh, params.amount, 0.95);
    const premul = toPremultiplied(srcData);
    const blurred = gaussianBlurBuffer(premul, w, h, sigma, 3);
    const blurTmp = new Uint8ClampedArray(outData.length);
    fromPremultiplied(blurred, blurTmp);
    const mix = 0.35 + norm * 0.55;
    for (let i = 0; i < outData.length; i += 4) {
      const ba = blurTmp[i + 3];
      const oa = srcData[i + 3];
      if (oa === 0 && ba === 0) {
        outData[i] = 0;
        outData[i + 1] = 0;
        outData[i + 2] = 0;
        outData[i + 3] = 0;
        continue;
      }
      if (oa === 0) {
        outData[i] = blurTmp[i];
        outData[i + 1] = blurTmp[i + 1];
        outData[i + 2] = blurTmp[i + 2];
        outData[i + 3] = clamp255(ba * mix);
        continue;
      }
      const sr = 255 - ((255 - srcData[i]) * (255 - blurTmp[i])) / 255;
      const sg = 255 - ((255 - srcData[i + 1]) * (255 - blurTmp[i + 1])) / 255;
      const sb = 255 - ((255 - srcData[i + 2]) * (255 - blurTmp[i + 2])) / 255;
      const dreamR = blurTmp[i] * 0.62 + sr * 0.38;
      const dreamG = blurTmp[i + 1] * 0.62 + sg * 0.38;
      const dreamB = blurTmp[i + 2] * 0.62 + sb * 0.38;
      outData[i] = clamp255(srcData[i] + (dreamR - srcData[i]) * mix);
      outData[i + 1] = clamp255(srcData[i + 1] + (dreamG - srcData[i + 1]) * mix);
      outData[i + 2] = clamp255(srcData[i + 2] + (dreamB - srcData[i + 2]) * mix);
      outData[i + 3] = clamp255(Math.max(oa, ba * mix));
    }
    ctx.putImageData(imgData, 0, 0);
    return { canvas: workCanvas, padX, padY };
  }

  // 6. TUNE BLUR — Adaptive contrast-weighted Gaussian blend
  if (effectId === 'tune_blur') {
    const sigma = resolveRadiusPx(sw, sh, params.amount, 0.9);
    const premul = toPremultiplied(srcData);
    const blurred = gaussianBlurBuffer(premul, w, h, sigma, 3);
    const blurTmp = new Uint8ClampedArray(outData.length);
    fromPremultiplied(blurred, blurTmp);
    const maxBlend = 0.3 + norm * 0.68;
    for (let i = 0; i < outData.length; i += 4) {
      const oa = srcData[i + 3];
      const ba = blurTmp[i + 3];
      if (oa === 0 && ba === 0) continue;
      if (oa === 0) {
        outData[i] = blurTmp[i];
        outData[i + 1] = blurTmp[i + 1];
        outData[i + 2] = blurTmp[i + 2];
        outData[i + 3] = clamp255(ba * maxBlend * 0.5);
        continue;
      }
      const diff =
        (Math.abs(srcData[i] - blurTmp[i]) +
          Math.abs(srcData[i + 1] - blurTmp[i + 1]) +
          Math.abs(srcData[i + 2] - blurTmp[i + 2])) /
        765;
      const weight = maxBlend * Math.max(0.22, 1 - diff * 1.45);
      outData[i] = clamp255(srcData[i] + (blurTmp[i] - srcData[i]) * weight);
      outData[i + 1] = clamp255(srcData[i + 1] + (blurTmp[i + 1] - srcData[i + 1]) * weight);
      outData[i + 2] = clamp255(srcData[i + 2] + (blurTmp[i + 2] - srcData[i + 2]) * weight);
      outData[i + 3] = clamp255(oa + (ba - oa) * weight * 0.4);
    }
    ctx.putImageData(imgData, 0, 0);
    return { canvas: workCanvas, padX, padY };
  }

  // 7. SMART BLUR — True edge-preserving bilateral-like filter
  if (effectId === 'smart_blur') {
    const sigma = resolveRadiusPx(sw, sh, params.amount, 0.85);
    const premul = toPremultiplied(srcData);
    const blurred = gaussianBlurBuffer(premul, w, h, sigma, 3);
    const blurTmp = new Uint8ClampedArray(outData.length);
    fromPremultiplied(blurred, blurTmp);
    const thresh = Math.max(8, params.threshold * 1.45);
    const invTwoThreshSq = 1 / (2 * thresh * thresh);
    for (let i = 0; i < outData.length; i += 4) {
      if (srcData[i + 3] === 0) continue;
      const dr = srcData[i] - blurTmp[i];
      const dg = srcData[i + 1] - blurTmp[i + 1];
      const db = srcData[i + 2] - blurTmp[i + 2];
      const distSq = (dr * dr + dg * dg + db * db) / 3;
      const weight = Math.exp(-distSq * invTwoThreshSq);
      outData[i] = clamp255(srcData[i] + (blurTmp[i] - srcData[i]) * weight);
      outData[i + 1] = clamp255(srcData[i + 1] + (blurTmp[i + 1] - srcData[i + 1]) * weight);
      outData[i + 2] = clamp255(srcData[i + 2] + (blurTmp[i + 2] - srcData[i + 2]) * weight);
    }
    ctx.putImageData(imgData, 0, 0);
    return { canvas: workCanvas, padX, padY };
  }

  // 8. JAGGY DESPECKLE — Multi-pass 3x3 median + light anti-alias smoothing
  if (effectId === 'jaggy_despeckle') {
    const passes = norm > 0.72 ? 3 : norm > 0.36 ? 2 : 1;
    let current = new Uint8ClampedArray(srcData);
    let next = new Uint8ClampedArray(srcData.length);
    const blend = Math.min(1, 0.45 + norm * 0.55);
    for (let p = 0; p < passes; p++) {
      applyRankMedian3x3(current, next, w, h, blend);
      const swap = current;
      current = next;
      next = swap;
    }
    // Gentle anti-alias pass so jagged staircase diagonals soften cleanly
    const premul = toPremultiplied(current);
    const aa = gaussianBlurBuffer(premul, w, h, 0.75 + norm * 1.15, 2);
    const aaBytes = new Uint8ClampedArray(current.length);
    fromPremultiplied(aa, aaBytes);
    const aaMix = 0.25 + norm * 0.45;
    for (let i = 0; i < outData.length; i += 4) {
      outData[i] = clamp255(current[i] + (aaBytes[i] - current[i]) * aaMix);
      outData[i + 1] = clamp255(current[i + 1] + (aaBytes[i + 1] - current[i + 1]) * aaMix);
      outData[i + 2] = clamp255(current[i + 2] + (aaBytes[i + 2] - current[i + 2]) * aaMix);
      outData[i + 3] = clamp255(current[i + 3] + (aaBytes[i + 3] - current[i + 3]) * aaMix);
    }
    ctx.putImageData(imgData, 0, 0);
    return { canvas: workCanvas, padX, padY };
  }

  // 9. DIRECTIONAL SMOOTH — Real anisotropic smoothing along user angle
  if (effectId === 'directional_smooth') {
    const premul = toPremultiplied(srcData);
    const rad = (params.angle * Math.PI) / 180;
    const dx = Math.cos(rad);
    const dy = Math.sin(rad);
    const dist = resolveRadiusPx(sw, sh, params.amount, 0.9);
    const samples = 17;
    const half = (samples - 1) / 2;
    const tmp = new Float32Array(4);
    const res = new Float32Array(premul.length);

    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        let rAcc = 0;
        let gAcc = 0;
        let bAcc = 0;
        let aAcc = 0;
        let wSum = 0;
        const cIdx = (y * w + x) * 4;
        const cR = premul[cIdx];
        const cG = premul[cIdx + 1];
        const cB = premul[cIdx + 2];
        const cA = premul[cIdx + 3];

        for (let s = 0; s < samples; s++) {
          const t = (s - half) / half; // -1..1
          const offset = t * dist;
          sampleBilinearPremul(premul, w, h, x + dx * offset, y + dy * offset, tmp);
          // Smooth Gaussian spatial weight along direction
          const wt = Math.exp(-2.2 * t * t);
          rAcc += tmp[0] * wt;
          gAcc += tmp[1] * wt;
          bAcc += tmp[2] * wt;
          aAcc += tmp[3] * wt;
          wSum += wt;
        }
        const inv = 1 / wSum;
        // Blend slightly with center to keep crisp cross-direction edge structure
        const blend = 0.72 + norm * 0.25;
        res[cIdx] = cR + (rAcc * inv - cR) * blend;
        res[cIdx + 1] = cG + (gAcc * inv - cG) * blend;
        res[cIdx + 2] = cB + (bAcc * inv - cB) * blend;
        res[cIdx + 3] = cA + (aAcc * inv - cA) * blend;
      }
    }
    fromPremultiplied(res, outData);
    ctx.putImageData(imgData, 0, 0);
    return { canvas: workCanvas, padX, padY };
  }

  // 10. MOTION BLUR — Smooth 33-tap directional streak integration
  if (effectId === 'motion_blur') {
    const premul = toPremultiplied(srcData);
    const rad = (params.angle * Math.PI) / 180;
    const dx = Math.cos(rad);
    const dy = Math.sin(rad);
    const dist = resolveRadiusPx(sw, sh, params.amount, 1.5);
    const samples = 33;
    const half = (samples - 1) / 2;
    const tmp = new Float32Array(4);
    const res = new Float32Array(premul.length);

    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        let rAcc = 0;
        let gAcc = 0;
        let bAcc = 0;
        let aAcc = 0;
        for (let s = 0; s < samples; s++) {
          const t = (s - half) / half; // -1..1
          const offset = t * dist;
          sampleBilinearPremul(premul, w, h, x + dx * offset, y + dy * offset, tmp);
          rAcc += tmp[0];
          gAcc += tmp[1];
          bAcc += tmp[2];
          aAcc += tmp[3];
        }
        const di = (y * w + x) * 4;
        const inv = 1 / samples;
        res[di] = rAcc * inv;
        res[di + 1] = gAcc * inv;
        res[di + 2] = bAcc * inv;
        res[di + 3] = aAcc * inv;
      }
    }
    fromPremultiplied(res, outData);
    ctx.putImageData(imgData, 0, 0);
    return { canvas: workCanvas, padX, padY };
  }

  // 11. RADIAL BLUR (Spin / Zoom) & 12. ZOOM BLUR — Smooth 29-tap rotational or radial zoom integration
  const useZoom = effectId === 'zoom_blur' || params.radialMode === 'zoom';
  const premul = toPremultiplied(srcData);
  const cx = padX + params.centerX * Math.max(1, sw - 1);
  const cy = padY + params.centerY * Math.max(1, sh - 1);
  const samples = 29;
  const half = (samples - 1) / 2;
  const tmp = new Float32Array(4);
  const res = new Float32Array(premul.length);

  if (useZoom) {
    const zoomStrength = 0.04 + norm * 0.42;
    for (let y = 0; y < h; y++) {
      const ry = y - cy;
      for (let x = 0; x < w; x++) {
        const rx = x - cx;
        let rAcc = 0;
        let gAcc = 0;
        let bAcc = 0;
        let aAcc = 0;
        for (let s = 0; s < samples; s++) {
          const t = s / (samples - 1); // 0..1 inward/outward streak
          const scale = 1 - t * zoomStrength;
          sampleBilinearPremul(premul, w, h, cx + rx * scale, cy + ry * scale, tmp);
          rAcc += tmp[0];
          gAcc += tmp[1];
          bAcc += tmp[2];
          aAcc += tmp[3];
        }
        const di = (y * w + x) * 4;
        const inv = 1 / samples;
        res[di] = rAcc * inv;
        res[di + 1] = gAcc * inv;
        res[di + 2] = bAcc * inv;
        res[di + 3] = aAcc * inv;
      }
    }
  } else {
    const maxAngle = (norm * 42 * Math.PI) / 180;
    const cosTab = new Float32Array(samples);
    const sinTab = new Float32Array(samples);
    for (let s = 0; s < samples; s++) {
      const a = ((s - half) / half) * maxAngle;
      cosTab[s] = Math.cos(a);
      sinTab[s] = Math.sin(a);
    }
    for (let y = 0; y < h; y++) {
      const ry = y - cy;
      for (let x = 0; x < w; x++) {
        const rx = x - cx;
        let rAcc = 0;
        let gAcc = 0;
        let bAcc = 0;
        let aAcc = 0;
        for (let s = 0; s < samples; s++) {
          const cs = cosTab[s];
          const sn = sinTab[s];
          const sx = cx + rx * cs - ry * sn;
          const sy = cy + rx * sn + ry * cs;
          sampleBilinearPremul(premul, w, h, sx, sy, tmp);
          rAcc += tmp[0];
          gAcc += tmp[1];
          bAcc += tmp[2];
          aAcc += tmp[3];
        }
        const di = (y * w + x) * 4;
        const inv = 1 / samples;
        res[di] = rAcc * inv;
        res[di + 1] = gAcc * inv;
        res[di + 2] = bAcc * inv;
        res[di + 3] = aAcc * inv;
      }
    }
  }

  fromPremultiplied(res, outData);
  ctx.putImageData(imgData, 0, 0);
  return { canvas: workCanvas, padX, padY };
}
