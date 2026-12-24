import { EffectParamValues } from './effectsCatalog';
import {
  CANVAS_LUT_MASK,
  CANVAS_LUT_SIZE,
  getCanvasTextureMap,
} from './canvasTexturePatterns';

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function clamp255(v: number): number {
  return v < 0 ? 0 : v > 255 ? 255 : Math.round(v);
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = (hex || '#000000').trim().replace(/^#/, '');
  if (clean.length === 3) {
    return [
      parseInt(clean[0] + clean[0], 16) || 0,
      parseInt(clean[1] + clean[1], 16) || 0,
      parseInt(clean[2] + clean[2], 16) || 0,
    ];
  }
  return [
    parseInt(clean.slice(0, 2), 16) || 0,
    parseInt(clean.slice(2, 4), 16) || 0,
    parseInt(clean.slice(4, 6), 16) || 0,
  ];
}

function lumOf(r: number, g: number, b: number): number {
  return 0.299 * r + 0.587 * g + 0.114 * b;
}

function hash2D(x: number, y: number, seed = 17): number {
  let n = Math.imul(Math.floor(x), 374761393) + Math.imul(Math.floor(y), 668265263) + Math.imul(seed, 1442695041);
  n = (n ^ (n >>> 13)) >>> 0;
  n = Math.imul(n, 1274126177) >>> 0;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

function valueNoise(x: number, y: number, seed = 17): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;
  const u = xf * xf * (3 - 2 * xf);
  const v = yf * yf * (3 - 2 * yf);
  const n00 = hash2D(xi, yi, seed);
  const n10 = hash2D(xi + 1, yi, seed);
  const n01 = hash2D(xi, yi + 1, seed);
  const n11 = hash2D(xi + 1, yi + 1, seed);
  const nx0 = n00 + (n10 - n00) * u;
  const nx1 = n01 + (n11 - n01) * u;
  return nx0 + (nx1 - nx0) * v;
}

function fbm(x: number, y: number, seed = 17, octaves = 3): number {
  let sum = 0;
  let amp = 0.5;
  let freq = 1;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    sum += valueNoise(x * freq, y * freq, seed + i * 31) * amp;
    norm += amp;
    amp *= 0.5;
    freq *= 2;
  }
  return sum / norm;
}

function hslToRgb(h: number, s: number, l: number): [number, number, number] {
  const hn = (((h % 360) + 360) % 360) / 360;
  const sn = clamp(s, 0, 1);
  const ln = clamp(l, 0, 1);
  if (sn === 0) {
    const v = Math.round(ln * 255);
    return [v, v, v];
  }
  const q = ln < 0.5 ? ln * (1 + sn) : ln + sn - ln * sn;
  const p = 2 * ln - q;
  const h2r = (t: number) => {
    let tt = t;
    if (tt < 0) tt += 1;
    if (tt > 1) tt -= 1;
    if (tt < 1 / 6) return p + (q - p) * 6 * tt;
    if (tt < 1 / 2) return q;
    if (tt < 2 / 3) return p + (q - p) * (2 / 3 - tt) * 6;
    return p;
  };
  return [
    Math.round(h2r(hn + 1 / 3) * 255),
    Math.round(h2r(hn) * 255),
    Math.round(h2r(hn - 1 / 3) * 255),
  ];
}

function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) * 0.5;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = 0;
  if (max === rn) h = ((gn - bn) / d + (gn < bn ? 6 : 0)) / 6;
  else if (max === gn) h = ((bn - rn) / d + 2) / 6;
  else h = ((rn - gn) / d + 4) / 6;
  return [h * 360, s, l];
}

function cloneCanvas(src: HTMLCanvasElement): HTMLCanvasElement {
  const out = document.createElement('canvas');
  out.width = Math.max(1, src.width);
  out.height = Math.max(1, src.height);
  out.getContext('2d')!.drawImage(src, 0, 0);
  return out;
}

function resolveScale(w: number, h: number): number {
  return Math.max(0.45, Math.min(3.5, Math.sqrt(Math.min(w, h) / 260)));
}

/**
 * Exact energy-conserving clamped sliding-window box blur on RGBA Uint8ClampedArray.
 */
function boxBlurRGBA(
  src: Uint8ClampedArray,
  w: number,
  h: number,
  radius: number,
  passes = 2
): Uint8ClampedArray {
  const r = Math.max(1, Math.round(radius));
  let cur = new Float32Array(src.length);
  for (let i = 0; i < src.length; i += 4) {
    const af = src[i + 3] / 255;
    cur[i] = src[i] * af;
    cur[i + 1] = src[i + 1] * af;
    cur[i + 2] = src[i + 2] * af;
    cur[i + 3] = src[i + 3];
  }
  const tmp = new Float32Array(cur.length);
  const maxX = w - 1;
  const maxY = h - 1;
  const iarr = 1 / (r + r + 1);
  const stride = w * 4;

  for (let p = 0; p < passes; p++) {
    // Horizontal
    if (w > 1) {
      for (let y = 0; y < h; y++) {
        const rb = y * w;
        const fi = rb * 4;
        let v0 = (r + 1) * cur[fi];
        let v1 = (r + 1) * cur[fi + 1];
        let v2 = (r + 1) * cur[fi + 2];
        let v3 = (r + 1) * cur[fi + 3];
        for (let k = 1; k <= r; k++) {
          const i = (rb + (k < maxX ? k : maxX)) * 4;
          v0 += cur[i]; v1 += cur[i + 1]; v2 += cur[i + 2]; v3 += cur[i + 3];
        }
        tmp[fi] = v0 * iarr; tmp[fi + 1] = v1 * iarr; tmp[fi + 2] = v2 * iarr; tmp[fi + 3] = v3 * iarr;
        for (let x = 1; x < w; x++) {
          const ai = (rb + (x + r < maxX ? x + r : maxX)) * 4;
          const si = (rb + (x - r - 1 > 0 ? x - r - 1 : 0)) * 4;
          v0 += cur[ai] - cur[si];
          v1 += cur[ai + 1] - cur[si + 1];
          v2 += cur[ai + 2] - cur[si + 2];
          v3 += cur[ai + 3] - cur[si + 3];
          const di = (rb + x) * 4;
          tmp[di] = v0 * iarr; tmp[di + 1] = v1 * iarr; tmp[di + 2] = v2 * iarr; tmp[di + 3] = v3 * iarr;
        }
      }
    } else {
      tmp.set(cur);
    }

    // Vertical
    if (h > 1) {
      for (let x = 0; x < w; x++) {
        const cb = x * 4;
        let v0 = (r + 1) * tmp[cb];
        let v1 = (r + 1) * tmp[cb + 1];
        let v2 = (r + 1) * tmp[cb + 2];
        let v3 = (r + 1) * tmp[cb + 3];
        for (let k = 1; k <= r; k++) {
          const i = cb + (k < maxY ? k : maxY) * stride;
          v0 += tmp[i]; v1 += tmp[i + 1]; v2 += tmp[i + 2]; v3 += tmp[i + 3];
        }
        cur[cb] = v0 * iarr; cur[cb + 1] = v1 * iarr; cur[cb + 2] = v2 * iarr; cur[cb + 3] = v3 * iarr;
        for (let y = 1; y < h; y++) {
          const ai = cb + (y + r < maxY ? y + r : maxY) * stride;
          const si = cb + (y - r - 1 > 0 ? y - r - 1 : 0) * stride;
          v0 += tmp[ai] - tmp[si];
          v1 += tmp[ai + 1] - tmp[si + 1];
          v2 += tmp[ai + 2] - tmp[si + 2];
          v3 += tmp[ai + 3] - tmp[si + 3];
          const di = cb + y * stride;
          cur[di] = v0 * iarr; cur[di + 1] = v1 * iarr; cur[di + 2] = v2 * iarr; cur[di + 3] = v3 * iarr;
        }
      }
    } else {
      cur.set(tmp);
    }
  }

  const out = new Uint8ClampedArray(src.length);
  for (let i = 0; i < out.length; i += 4) {
    const a = cur[i + 3];
    if (a <= 0.35) continue;
    const inv = 255 / a;
    out[i] = clamp255(cur[i] * inv);
    out[i + 1] = clamp255(cur[i + 1] * inv);
    out[i + 2] = clamp255(cur[i + 2] * inv);
    out[i + 3] = clamp255(a);
  }
  return out;
}

function sampleBilinear(
  src: Uint8ClampedArray,
  w: number,
  h: number,
  sx: number,
  sy: number,
  edgeMode: 'clamp' | 'wrap' | 'transparent' = 'clamp',
  dst?: number[]
): [number, number, number, number] {
  let x = sx;
  let y = sy;
  if (edgeMode === 'transparent') {
    if (x < 0 || y < 0 || x > w - 1 || y > h - 1) return [0, 0, 0, 0];
  } else if (edgeMode === 'wrap') {
    x = ((x % w) + w) % w;
    y = ((y % h) + h) % h;
  } else {
    x = clamp(x, 0, w - 1);
    y = clamp(y, 0, h - 1);
  }
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const x1 = edgeMode === 'wrap' ? (x0 + 1) % w : Math.min(w - 1, x0 + 1);
  const y1 = edgeMode === 'wrap' ? (y0 + 1) % h : Math.min(h - 1, y0 + 1);
  const fx = x - x0;
  const fy = y - y0;
  const i00 = (y0 * w + x0) * 4;
  const i10 = (y0 * w + x1) * 4;
  const i01 = (y1 * w + x0) * 4;
  const i11 = (y1 * w + x1) * 4;
  const w00 = (1 - fx) * (1 - fy);
  const w10 = fx * (1 - fy);
  const w01 = (1 - fx) * fy;
  const w11 = fx * fy;
  const r = src[i00] * w00 + src[i10] * w10 + src[i01] * w01 + src[i11] * w11;
  const g = src[i00 + 1] * w00 + src[i10 + 1] * w10 + src[i01 + 1] * w01 + src[i11 + 1] * w11;
  const b = src[i00 + 2] * w00 + src[i10 + 2] * w10 + src[i01 + 2] * w01 + src[i11 + 2] * w11;
  const a = src[i00 + 3] * w00 + src[i10 + 3] * w10 + src[i01 + 3] * w01 + src[i11 + 3] * w11;
  if (dst) { dst[0] = r; dst[1] = g; dst[2] = b; dst[3] = a; }
  return [r, g, b, a];
}

function computeSobel(data: Uint8ClampedArray, w: number, h: number): {
  mag: Float32Array;
  gx: Float32Array;
  gy: Float32Array;
} {
  const lum = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) {
    const p = i * 4;
    lum[i] = lumOf(data[p], data[p + 1], data[p + 2]);
  }
  const mag = new Float32Array(w * h);
  const gx = new Float32Array(w * h);
  const gy = new Float32Array(w * h);
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const i = y * w + x;
      const tl = lum[i - w - 1], tc = lum[i - w], tr = lum[i - w + 1];
      const ml = lum[i - 1], mr = lum[i + 1];
      const bl = lum[i + w - 1], bc = lum[i + w], br = lum[i + w + 1];
      const dx = -tl + tr - 2 * ml + 2 * mr - bl + br;
      const dy = -tl - 2 * tc - tr + bl + 2 * bc + br;
      gx[i] = dx;
      gy[i] = dy;
      mag[i] = Math.hypot(dx, dy);
    }
  }
  return { mag, gx, gy };
}

function applyRankFilter(
  src: Uint8ClampedArray,
  w: number,
  h: number,
  radius: number,
  mode: 'min' | 'max' | 'median',
  blend = 1
): Uint8ClampedArray {
  const r = clamp(Math.round(radius), 1, 6);
  const out = new Uint8ClampedArray(src);
  const maxSamples = (r * 2 + 1) * (r * 2 + 1);
  const rs = new Uint8Array(maxSamples);
  const gs = new Uint8Array(maxSamples);
  const bs = new Uint8Array(maxSamples);
  const stride = r > 3 ? 2 : 1;

  for (let y = 0; y < h; y++) {
    const y0 = Math.max(0, y - r);
    const y1 = Math.min(h - 1, y + r);
    for (let x = 0; x < w; x++) {
      const di = (y * w + x) * 4;
      if (src[di + 3] === 0) continue;
      const x0 = Math.max(0, x - r);
      const x1 = Math.min(w - 1, x + r);
      if (mode === 'median') {
        let n = 0;
        for (let ky = y0; ky <= y1; ky += stride) {
          for (let kx = x0; kx <= x1; kx += stride) {
            const si = (ky * w + kx) * 4;
            rs[n] = src[si];
            gs[n] = src[si + 1];
            bs[n] = src[si + 2];
            n++;
          }
        }
        const subR = rs.subarray(0, n).sort();
        const subG = gs.subarray(0, n).sort();
        const subB = bs.subarray(0, n).sort();
        const mid = n >> 1;
        out[di] = clamp255(src[di] + (subR[mid] - src[di]) * blend);
        out[di + 1] = clamp255(src[di + 1] + (subG[mid] - src[di + 1]) * blend);
        out[di + 2] = clamp255(src[di + 2] + (subB[mid] - src[di + 2]) * blend);
      } else {
        let vr = src[di];
        let vg = src[di + 1];
        let vb = src[di + 2];
        for (let ky = y0; ky <= y1; ky++) {
          for (let kx = x0; kx <= x1; kx++) {
            const si = (ky * w + kx) * 4;
            if (mode === 'max') {
              if (src[si] > vr) vr = src[si];
              if (src[si + 1] > vg) vg = src[si + 1];
              if (src[si + 2] > vb) vb = src[si + 2];
            } else {
              if (src[si] < vr) vr = src[si];
              if (src[si + 1] < vg) vg = src[si + 1];
              if (src[si + 2] < vb) vb = src[si + 2];
            }
          }
        }
        out[di] = clamp255(src[di] + (vr - src[di]) * blend);
        out[di + 1] = clamp255(src[di + 1] + (vg - src[di + 1]) * blend);
        out[di + 2] = clamp255(src[di + 2] + (vb - src[di + 2]) * blend);
      }
    }
  }
  return out;
}

function applyHeightLighting(
  data: Uint8ClampedArray,
  heightMap: Float32Array,
  w: number,
  h: number,
  depth: number,
  lightAngleDeg: number,
  shininess = 0,
  ambient = 0.5,
  grayBase = false
): void {
  const rad = (lightAngleDeg * Math.PI) / 180;
  const lx = Math.cos(rad) * 0.72;
  const ly = Math.sin(rad) * 0.72;
  const lz = 0.69;
  const strength = depth * 0.14;

  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const idx = y * w + x;
      const p = idx * 4;
      if (data[p + 3] === 0) continue;
      const dx = (heightMap[idx + 1] - heightMap[idx - 1]) * strength;
      const dy = (heightMap[idx + w] - heightMap[idx - w]) * strength;
      const nx = -dx;
      const ny = -dy;
      const nz = 1;
      const len = Math.hypot(nx, ny, nz) || 1;
      const dot = clamp((nx * lx + ny * ly + nz * lz) / len, 0, 1);
      const diffuse = ambient + dot * (1.25 - ambient * 0.5);
      const spec = shininess > 0 ? Math.pow(Math.max(0, dot), 8 + (1 - shininess) * 14) * shininess * 180 : 0;

      if (grayBase) {
        const g = clamp255(130 * diffuse + spec);
        data[p] = g;
        data[p + 1] = g;
        data[p + 2] = g;
      } else {
        data[p] = clamp255(data[p] * diffuse + spec);
        data[p + 1] = clamp255(data[p + 1] * diffuse + spec);
        data[p + 2] = clamp255(data[p + 2] * diffuse + spec);
      }
    }
  }
}

function applyConvolution(
  src: Uint8ClampedArray,
  w: number,
  h: number,
  kernel: number[],
  divisor: number,
  offset: number
): Uint8ClampedArray {
  const out = new Uint8ClampedArray(src);
  const div = divisor === 0 ? 1 : divisor;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const di = (y * w + x) * 4;
      if (src[di + 3] === 0) continue;
      let r = 0, g = 0, b = 0;
      let k = 0;
      for (let ky = -1; ky <= 1; ky++) {
        const sy = clamp(y + ky, 0, h - 1);
        for (let kx = -1; kx <= 1; kx++) {
          const sx = clamp(x + kx, 0, w - 1);
          const si = (sy * w + sx) * 4;
          const wt = kernel[k++];
          r += src[si] * wt;
          g += src[si + 1] * wt;
          b += src[si + 2] * wt;
        }
      }
      out[di] = clamp255(r / div + offset);
      out[di + 1] = clamp255(g / div + offset);
      out[di + 2] = clamp255(b / div + offset);
    }
  }
  return out;
}

function applyUnsharp(
  src: Uint8ClampedArray,
  w: number,
  h: number,
  amountPct: number,
  radiusPx: number,
  threshold: number,
  adaptive = false,
  haloSuppress = 0
): Uint8ClampedArray {
  const blurred = boxBlurRGBA(src, w, h, Math.max(1, radiusPx * resolveScale(w, h) * 0.7), 2);
  const out = new Uint8ClampedArray(src);
  const amt = amountPct / 100;
  const thresh = threshold * 2.55;
  const haloCap = haloSuppress > 0 ? 255 * (1 - haloSuppress * 0.0085) : 255;

  for (let i = 0; i < src.length; i += 4) {
    if (src[i + 3] === 0) continue;
    for (let c = 0; c < 3; c++) {
      let diff = src[i + c] - blurred[i + c];
      const absD = Math.abs(diff);
      if (absD < thresh) continue;
      if (haloSuppress > 0 && absD > haloCap) {
        diff = Math.sign(diff) * haloCap;
      }
      const boost = adaptive ? amt * (1 - Math.exp(-(absD * absD) / (40 * 40))) : amt;
      out[i + c] = clamp255(src[i + c] + diff * boost);
    }
  }
  return out;
}

function renderVoronoi(
  src: Uint8ClampedArray,
  w: number,
  h: number,
  cellSizePx: number,
  jitter: number,
  edgeWidth: number,
  edgeColor: [number, number, number] | null,
  lightBoost = 0
): Uint8ClampedArray {
  const cell = Math.max(4, Math.round(cellSizePx * resolveScale(w, h) * 0.65));
  const cols = Math.ceil(w / cell) + 2;
  const rows = Math.ceil(h / cell) + 2;
  const seedX = new Float32Array(cols * rows);
  const seedY = new Float32Array(cols * rows);
  const seedR = new Float32Array(cols * rows);
  const seedG = new Float32Array(cols * rows);
  const seedB = new Float32Array(cols * rows);
  const jit = clamp(jitter, 0, 1);

  for (let gy = 0; gy < rows; gy++) {
    for (let gx = 0; gx < cols; gx++) {
      const idx = gy * cols + gx;
      const ox = (hash2D(gx, gy, 11) - 0.5) * jit * 0.9;
      const oy = (hash2D(gx, gy, 29) - 0.5) * jit * 0.9;
      const sx = (gx - 0.5 + ox) * cell;
      const sy = (gy - 0.5 + oy) * cell;
      seedX[idx] = sx;
      seedY[idx] = sy;
      const p = (clamp(Math.round(sy), 0, h - 1) * w + clamp(Math.round(sx), 0, w - 1)) * 4;
      seedR[idx] = src[p];
      seedG[idx] = src[p + 1];
      seedB[idx] = src[p + 2];
    }
  }

  const out = new Uint8ClampedArray(src);
  for (let y = 0; y < h; y++) {
    const gy0 = Math.floor(y / cell) + 1;
    for (let x = 0; x < w; x++) {
      const di = (y * w + x) * 4;
      if (src[di + 3] === 0) continue;
      const gx0 = Math.floor(x / cell) + 1;
      let d1 = Infinity;
      let d2 = Infinity;
      let best = 0;
      for (let dy = -1; dy <= 1; dy++) {
        const ny = gy0 + dy;
        if (ny < 0 || ny >= rows) continue;
        for (let dx = -1; dx <= 1; dx++) {
          const nx = gx0 + dx;
          if (nx < 0 || nx >= cols) continue;
          const id = ny * cols + nx;
          const dist = Math.hypot(x - seedX[id], y - seedY[id]);
          if (dist < d1) {
            d2 = d1;
            d1 = dist;
            best = id;
          } else if (dist < d2) {
            d2 = dist;
          }
        }
      }
      const gap = d2 - d1;
      if (edgeColor && gap < edgeWidth) {
        out[di] = edgeColor[0];
        out[di + 1] = edgeColor[1];
        out[di + 2] = edgeColor[2];
      } else {
        const glow = lightBoost > 0 ? (1 - clamp(d1 / (cell * 0.8), 0, 1)) * lightBoost * 55 : 0;
        out[di] = clamp255(seedR[best] + glow);
        out[di + 1] = clamp255(seedG[best] + glow);
        out[di + 2] = clamp255(seedB[best] + glow);
      }
    }
  }
  return out;
}

/**
 * Main entry point executing all 80 cataloged CorelDRAW-style Effects.
 */
export function applyCatalogEffect(
  srcCanvas: HTMLCanvasElement,
  id: string,
  params: EffectParamValues
): HTMLCanvasElement {
  const out = cloneCanvas(srcCanvas);
  if (!params.enabled) return out;

  const w = out.width;
  const h = out.height;
  const scale = resolveScale(w, h);
  const ctx = out.getContext('2d')!;
  const img = ctx.getImageData(0, 0, w, h);
  const orig = new Uint8ClampedArray(img.data);
  const data = img.data;

  switch (id) {
    // ========== PERSPECTIVE ==========
    case 'perspective': {
      ctx.clearRect(0, 0, w, h);
      const plane = params.plane || 'vertical';
      const depth = (params.depth ?? 45) / 100;
      const shear = (params.shear ?? 0) / 100;
      const strips = Math.min(260, Math.max(60, Math.round(plane === 'vertical' ? h : w)));
      if (plane === 'vertical') {
        for (let i = 0; i < strips; i++) {
          const t = i / strips;
          const sy = t * h;
          const sh = h / strips + 0.6;
          const factor = 1 + depth * (t - 0.5) * 0.9;
          const dw = Math.max(1, w * factor);
          const dx = (w - dw) * 0.5 + shear * (t - 0.5) * w * 0.5;
          ctx.drawImage(srcCanvas, 0, sy, w, sh, dx, sy, dw, sh);
        }
      } else {
        for (let i = 0; i < strips; i++) {
          const t = i / strips;
          const sx = t * w;
          const sw = w / strips + 0.6;
          const factor = 1 + depth * (t - 0.5) * 0.9;
          const dh = Math.max(1, h * factor);
          const dy = (h - dh) * 0.5 + shear * (t - 0.5) * h * 0.5;
          ctx.drawImage(srcCanvas, sx, 0, sw, h, sx, dy, sw, dh);
        }
      }
      return out;
    }

    // ========== ART STROKES ==========
    case 'charcoal': {
      const { mag } = computeSobel(orig, w, h);
      const [ir, ig, ib] = hexToRgb(params.inkColor || '#1a1a1a');
      const [pr, pg, pb] = hexToRgb(params.paperColor || '#f5f2eb');
      const edgeGain = 0.5 + (params.edge ?? 55) / 40;
      const grainAmp = (params.size ?? 35) / 100;
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const i = y * w + x;
          const p = i * 4;
          if (orig[p + 3] === 0) continue;
          const lum = lumOf(orig[p], orig[p + 1], orig[p + 2]) / 255;
          const e = clamp((mag[i] / 280) * edgeGain, 0, 1);
          const stroke = fbm(x * 0.14, y * 0.04, 3, 2);
          const shade = clamp((1 - lum) * 0.72 + e * 0.85 - stroke * grainAmp * 0.45, 0, 1);
          data[p] = clamp255(pr + (ir - pr) * shade);
          data[p + 1] = clamp255(pg + (ig - pg) * shade);
          data[p + 2] = clamp255(pb + (ib - pb) * shade);
        }
      }
      ctx.putImageData(img, 0, 0);
      return out;
    }

    case 'conte_crayon': {
      const mode = params.crayonMode || 'sanguine';
      const press = (params.pressure ?? 55) / 100;
      const gran = (params.granularity ?? 50) / 100;
      const [pr, pg, pb] = hexToRgb(params.paperColor || '#f3e9d8');
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const p = (y * w + x) * 4;
          if (orig[p + 3] === 0) continue;
          const lum = lumOf(orig[p], orig[p + 1], orig[p + 2]) / 255;
          const grain = fbm(x * 0.35, y * 0.28, 71, 2);
          const mask = clamp((1 - lum) * (0.65 + press * 0.8) + (grain - 0.5) * gran * 0.85, 0, 1);
          if (mode === 'sanguine') {
            const tr = lum < 0.35 ? 30 : 178;
            const tg = lum < 0.35 ? 24 : 74;
            const tb = lum < 0.35 ? 22 : 52;
            data[p] = clamp255(pr + (tr - pr) * mask);
            data[p + 1] = clamp255(pg + (tg - pg) * mask);
            data[p + 2] = clamp255(pb + (tb - pb) * mask);
          } else if (mode === 'sepia') {
            const tr = 98, tg = 66, tb = 42;
            data[p] = clamp255(pr + (tr - pr) * mask);
            data[p + 1] = clamp255(pg + (tg - pg) * mask);
            data[p + 2] = clamp255(pb + (tb - pb) * mask);
          } else if (mode === 'mono') {
            const v = clamp255(250 - mask * 230);
            data[p] = v; data[p + 1] = v; data[p + 2] = v;
          } else {
            const cov = clamp(press + (grain - 0.5) * gran * 0.9, 0, 1);
            data[p] = clamp255(pr + (orig[p] - pr) * cov);
            data[p + 1] = clamp255(pg + (orig[p + 1] - pg) * cov);
            data[p + 2] = clamp255(pb + (orig[p + 2] - pb) * cov);
          }
        }
      }
      ctx.putImageData(img, 0, 0);
      return out;
    }

    case 'crayon': {
      const { mag } = computeSobel(orig, w, h);
      const press = (params.pressure ?? 60) / 100;
      const outline = (params.outline ?? 35) / 100;
      const grainAmp = (params.grain ?? 45) / 100;
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const i = y * w + x;
          const p = i * 4;
          if (orig[p + 3] === 0) continue;
          const tex = fbm(x * 0.25, y * 0.14, 19, 2);
          const cov = clamp(press + (tex - 0.5) * grainAmp * 0.95, 0.2, 1);
          const edge = clamp((mag[i] / 260) * outline * 1.6, 0, 1);
          const r = (248 + (orig[p] - 248) * cov) * (1 - edge);
          const g = (246 + (orig[p + 1] - 246) * cov) * (1 - edge);
          const b = (240 + (orig[p + 2] - 240) * cov) * (1 - edge);
          data[p] = clamp255(r); data[p + 1] = clamp255(g); data[p + 2] = clamp255(b);
        }
      }
      ctx.putImageData(img, 0, 0);
      return out;
    }

    case 'cubist': {
      const sz = Math.max(6, Math.round((params.size ?? 28) * scale * 0.65));
      const light = (params.light ?? 35) / 100;
      const jit = (params.jitter ?? 40) / 100;
      const [br, bg, bb] = hexToRgb(params.paperColor || '#f1f5f9');
      ctx.fillStyle = `rgb(${br},${bg},${bb})`;
      ctx.fillRect(0, 0, w, h);
      for (let gy = 0; gy < h + sz; gy += Math.max(4, Math.round(sz * 0.8))) {
        for (let gx = 0; gx < w + sz; gx += Math.max(4, Math.round(sz * 0.8))) {
          const sx = clamp(gx, 0, w - 1);
          const sy = clamp(gy, 0, h - 1);
          const p = (sy * w + sx) * 4;
          if (orig[p + 3] < 20) continue;
          const ang = (hash2D(gx, gy, 33) - 0.5) * jit * 1.4;
          const lumBoost = (hash2D(gx, gy, 55) - 0.5) * light * 60;
          ctx.save();
          ctx.translate(gx, gy);
          ctx.rotate(ang);
          ctx.fillStyle = `rgba(${clamp255(orig[p] + lumBoost)},${clamp255(orig[p + 1] + lumBoost)},${clamp255(orig[p + 2] + lumBoost)},0.88)`;
          ctx.fillRect(-sz * 0.55, -sz * 0.55, sz * 1.1, sz * 1.1);
          ctx.strokeStyle = 'rgba(0,0,0,0.12)';
          ctx.lineWidth = 0.8;
          ctx.strokeRect(-sz * 0.55, -sz * 0.55, sz * 1.1, sz * 1.1);
          ctx.restore();
        }
      }
      // Restore original alpha silhouette
      const res = ctx.getImageData(0, 0, w, h);
      for (let i = 3; i < res.data.length; i += 4) res.data[i] = orig[i];
      ctx.putImageData(res, 0, 0);
      return out;
    }

    case 'dabble':
    case 'impressionist':
    case 'palette_knife':
    case 'pastels': {
      const sz = Math.max(3, Math.round((params.size ?? params.brushSize ?? 25) * scale * 0.36));
      const step = Math.max(2, Math.round(sz * (id === 'impressionist' ? 0.65 : 0.72)));
      const rad = (((params.angle ?? 35) as number) * Math.PI) / 180;
      const vari = ((params.variation ?? params.hueVar ?? 25) as number) / 100;
      ctx.fillStyle = 'rgba(255,255,255,0)';
      ctx.clearRect(0, 0, w, h);
      if (id === 'pastels') {
        ctx.drawImage(srcCanvas, 0, 0);
      } else {
        ctx.fillStyle = '#00000000';
        ctx.drawImage(srcCanvas, 0, 0);
      }
      for (let y = 0; y < h; y += step) {
        for (let x = 0; x < w; x += step) {
          const jx = Math.round((hash2D(x, y, 7) - 0.5) * step);
          const jy = Math.round((hash2D(x, y, 13) - 0.5) * step);
          const sx = clamp(x + jx, 0, w - 1);
          const sy = clamp(y + jy, 0, h - 1);
          const p = (sy * w + sx) * 4;
          if (orig[p + 3] < 20) continue;
          const shift = (hash2D(x, y, 47) - 0.5) * vari * 55;
          const r = clamp255(orig[p] + shift);
          const g = clamp255(orig[p + 1] + shift * 0.8);
          const b = clamp255(orig[p + 2] - shift * 0.5);
          ctx.save();
          ctx.translate(sx, sy);
          const strokeAng = rad + (hash2D(x, y, 83) - 0.5) * (id === 'palette_knife' ? 0.18 : 0.85);
          ctx.rotate(strokeAng);
          if (id === 'palette_knife') {
            ctx.fillStyle = `rgba(${r},${g},${b},0.85)`;
            ctx.fillRect(-sz * 1.1, -sz * 0.28, sz * 2.2, sz * 0.56);
          } else if (id === 'impressionist' && params.style === 'dabs') {
            ctx.fillStyle = `rgba(${r},${g},${b},0.82)`;
            ctx.beginPath();
            ctx.ellipse(0, 0, sz * 0.9, sz * 0.45, 0, 0, Math.PI * 2);
            ctx.fill();
          } else {
            ctx.fillStyle = `rgba(${r},${g},${b},${id === 'pastels' ? 0.72 : 0.84})`;
            ctx.beginPath();
            ctx.ellipse(0, 0, sz * 1.05, sz * 0.48, 0, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.restore();
        }
      }
      const res = ctx.getImageData(0, 0, w, h);
      if (id === 'pastels') {
        const gAmp = ((params.grain ?? params.texture ?? 45) as number) / 100;
        for (let y = 0; y < h; y++) {
          for (let x = 0; x < w; x++) {
            const p = (y * w + x) * 4;
            const n = (fbm(x * 0.3, y * 0.3, 61, 2) - 0.5) * gAmp * 38;
            res.data[p] = clamp255(res.data[p] + n);
            res.data[p + 1] = clamp255(res.data[p + 1] + n);
            res.data[p + 2] = clamp255(res.data[p + 2] + n);
            res.data[p + 3] = orig[p + 3];
          }
        }
      } else {
        for (let i = 3; i < res.data.length; i += 4) res.data[i] = orig[i];
      }
      ctx.putImageData(res, 0, 0);
      return out;
    }

    case 'pen_ink': {
      const style = params.style || 'crosshatch';
      const dens = (params.density ?? 55) / 100;
      const pool = (params.inkPool ?? 40) / 100;
      const [ir, ig, ib] = hexToRgb(params.inkColor || '#111827');
      const [pr, pg, pb] = hexToRgb(params.paperColor || '#f8f5ee');
      const { mag } = computeSobel(orig, w, h);
      const spacing = Math.max(3, Math.round(9 - dens * 5.5));
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const i = y * w + x;
          const p = i * 4;
          if (orig[p + 3] === 0) continue;
          const lum = lumOf(orig[p], orig[p + 1], orig[p + 2]) / 255;
          let ink = mag[i] / 240 > 0.38 ? 1 : 0;
          if (style === 'stipple') {
            if (hash2D(x, y, 27) < (1 - lum) * (0.4 + dens * 0.75)) ink = 1;
          } else {
            if (lum < 0.75 && (x + y) % spacing === 0) ink = 1;
            if (style === 'crosshatch' && lum < 0.45 && (x - y + w * 4) % spacing === 0) ink = 1;
            if (lum < 0.2 && hash2D(x, y, 9) < pool) ink = 1;
          }
          data[p] = ink ? ir : pr;
          data[p + 1] = ink ? ig : pg;
          data[p + 2] = ink ? ib : pb;
        }
      }
      ctx.putImageData(img, 0, 0);
      return out;
    }

    case 'pointillist': {
      const sz = Math.max(3, Math.round((params.size ?? 22) * scale * 0.32));
      const brt = params.brightness ?? 0;
      const pop = (params.contrast ?? 35) / 100;
      const [br, bg, bb] = hexToRgb(params.bgColor || '#ffffff');
      ctx.fillStyle = `rgb(${br},${bg},${bb})`;
      ctx.fillRect(0, 0, w, h);
      const step = Math.max(2, Math.round(sz * 0.85));
      for (let y = 0; y < h; y += step) {
        for (let x = 0; x < w; x += step) {
          const sx = clamp(Math.round(x + (hash2D(x, y, 1) - 0.5) * step), 0, w - 1);
          const sy = clamp(Math.round(y + (hash2D(x, y, 2) - 0.5) * step), 0, h - 1);
          const p = (sy * w + sx) * 4;
          if (orig[p + 3] < 20) continue;
          const [hue, sat, lum] = rgbToHsl(orig[p], orig[p + 1], orig[p + 2]);
          const [nr, ng, nb] = hslToRgb(
            hue + (hash2D(x, y, 5) - 0.5) * 18,
            clamp(sat * (1 + pop * 0.8), 0, 1),
            clamp(lum + brt / 200, 0, 1)
          );
          ctx.fillStyle = `rgb(${nr},${ng},${nb})`;
          ctx.beginPath();
          ctx.arc(sx, sy, sz * (0.42 + hash2D(x, y, 9) * 0.25), 0, Math.PI * 2);
          ctx.fill();
        }
      }
      const res = ctx.getImageData(0, 0, w, h);
      for (let i = 3; i < res.data.length; i += 4) res.data[i] = orig[i];
      ctx.putImageData(res, 0, 0);
      return out;
    }

    case 'scraperboard': {
      const thresh = ((params.threshold ?? 50) / 100) * 255;
      const bw = params.mode !== 'color';
      const spacing = Math.max(2, Math.round(10 - (params.density ?? 55) * 0.07));
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const p = (y * w + x) * 4;
          if (orig[p + 3] === 0) continue;
          const lum = lumOf(orig[p], orig[p + 1], orig[p + 2]);
          const line = (Math.floor(x * 0.7 + y * 0.7) % spacing) === 0;
          const lit = lum > thresh || (lum > thresh * 0.55 && line);
          if (bw) {
            const v = lit ? 248 : 16;
            data[p] = v; data[p + 1] = v; data[p + 2] = v;
          } else {
            const f = lit ? 1.05 : 0.14;
            data[p] = clamp255(orig[p] * f);
            data[p + 1] = clamp255(orig[p + 1] * f);
            data[p + 2] = clamp255(orig[p + 2] * f);
          }
        }
      }
      ctx.putImageData(img, 0, 0);
      return out;
    }

    case 'sketch_pad': {
      const { mag } = computeSobel(orig, w, h);
      const outline = (params.outline ?? 60) / 100;
      const shadeAmt = (params.shading ?? 55) / 100;
      const isColor = params.style === 'color_pencil';
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const i = y * w + x;
          const p = i * 4;
          if (orig[p + 3] === 0) continue;
          const lum = lumOf(orig[p], orig[p + 1], orig[p + 2]) / 255;
          const edge = clamp((mag[i] / 250) * outline * 1.4, 0, 1);
          const grain = fbm(x * 0.25, y * 0.08, 41, 2);
          const pencil = clamp(lum * (0.95 - shadeAmt * 0.25) + grain * 0.18 - edge * 0.85, 0, 1);
          if (isColor) {
            const s = clamp(1 - edge * 0.75, 0, 1);
            data[p] = clamp255((246 + (orig[p] - 246) * shadeAmt) * s * (0.85 + grain * 0.25));
            data[p + 1] = clamp255((246 + (orig[p + 1] - 246) * shadeAmt) * s * (0.85 + grain * 0.25));
            data[p + 2] = clamp255((244 + (orig[p + 2] - 244) * shadeAmt) * s * (0.85 + grain * 0.25));
          } else {
            const v = clamp255(pencil * 252);
            data[p] = v; data[p + 1] = v; data[p + 2] = v;
          }
        }
      }
      ctx.putImageData(img, 0, 0);
      return out;
    }

    case 'watercolor': {
      const r = Math.max(1, Math.round((params.brushSize ?? 35) * 0.09 * scale));
      const soft = boxBlurRGBA(orig, w, h, r + 1, 2);
      const { mag } = computeSobel(soft, w, h);
      const gran = (params.granulation ?? 35) / 100;
      const water = (params.water ?? 50) / 100;
      const bleed = (params.bleed ?? 40) / 100;
      const brt = (params.brightness ?? 8) * 1.4;
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const i = y * w + x;
          const p = i * 4;
          if (orig[p + 3] === 0) continue;
          const n = (fbm(x * 0.14, y * 0.14, 99, 2) - 0.5) * gran * 42;
          const edgePool = clamp(mag[i] / 260, 0, 1) * bleed * 42;
          data[p] = clamp255(soft[p] + (orig[p] - soft[p]) * (1 - water * 0.85) + n - edgePool + brt);
          data[p + 1] = clamp255(soft[p + 1] + (orig[p + 1] - soft[p + 1]) * (1 - water * 0.85) + n - edgePool + brt);
          data[p + 2] = clamp255(soft[p + 2] + (orig[p + 2] - soft[p + 2]) * (1 - water * 0.85) + n - edgePool + brt);
        }
      }
      ctx.putImageData(img, 0, 0);
      return out;
    }

    case 'water_marker': {
      const r = Math.max(1, Math.round((params.size ?? 30) * 0.09 * scale));
      const soft = boxBlurRGBA(orig, w, h, r, 2);
      const satBoost = 1 + (params.saturation ?? 30) / 100;
      const mono = params.mode === 'bw';
      for (let i = 0; i < data.length; i += 4) {
        if (orig[i + 3] === 0) continue;
        const qr = Math.round(soft[i] / 28) * 28;
        const qg = Math.round(soft[i + 1] / 28) * 28;
        const qb = Math.round(soft[i + 2] / 28) * 28;
        if (mono) {
          const l = clamp255(lumOf(qr, qg, qb));
          data[i] = l; data[i + 1] = l; data[i + 2] = l;
        } else {
          const [hu, sa, lu] = rgbToHsl(qr, qg, qb);
          const [nr, ng, nb] = hslToRgb(hu, clamp(sa * satBoost, 0, 1), lu);
          data[i] = nr; data[i + 1] = ng; data[i + 2] = nb;
        }
      }
      ctx.putImageData(img, 0, 0);
      return out;
    }

    case 'wave_paper': {
      const press = (params.pressure ?? 55) / 100;
      const amp = (params.waveHeight ?? 45) / 100;
      const freq = 0.04 + ((params.waveFreq ?? 45) / 100) * 0.25;
      const [pr, pg, pb] = hexToRgb(params.paperColor || '#f5f0e6');
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const p = (y * w + x) * 4;
          if (orig[p + 3] === 0) continue;
          const wave = (Math.sin(y * freq + Math.sin(x * freq * 0.35) * 2.0) * 0.5 + 0.5);
          const cov = clamp(press * 0.75 + (wave - 0.5) * amp * 1.1, 0.05, 1);
          data[p] = clamp255(pr + (orig[p] - pr) * cov);
          data[p + 1] = clamp255(pg + (orig[p + 1] - pg) * cov);
          data[p + 2] = clamp255(pb + (orig[p + 2] - pb) * cov);
        }
      }
      ctx.putImageData(img, 0, 0);
      return out;
    }

    // ========== COLOR TRANSFORM ==========
    case 'bit_planes': {
      const rShift = 8 - clamp(Math.round(params.redBits ?? 2), 1, 8);
      const gShift = 8 - clamp(Math.round(params.greenBits ?? 2), 1, 8);
      const bShift = 8 - clamp(Math.round(params.blueBits ?? 2), 1, 8);
      for (let i = 0; i < data.length; i += 4) {
        if (orig[i + 3] === 0) continue;
        data[i] = clamp255(((orig[i] >> rShift) << rShift) * (rShift > 0 ? 1.15 : 1));
        data[i + 1] = clamp255(((orig[i + 1] >> gShift) << gShift) * (gShift > 0 ? 1.15 : 1));
        data[i + 2] = clamp255(((orig[i + 2] >> bShift) << bShift) * (bShift > 0 ? 1.15 : 1));
      }
      ctx.putImageData(img, 0, 0);
      return out;
    }

    case 'halftone': {
      const maxR = Math.max(2, Math.round((params.dotRadius ?? 8) * scale * 0.85));
      const mode = params.colorMode || 'cmyk';
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, w, h);
      const step = maxR * 1.65;
      const drawScreen = (angDeg: number, color: string, pick: (r: number, g: number, b: number) => number) => {
        const rad = (angDeg * Math.PI) / 180;
        const cos = Math.cos(rad);
        const sin = Math.sin(rad);
        const diag = Math.hypot(w, h);
        ctx.fillStyle = color;
        for (let v = -diag; v < diag; v += step) {
          for (let u = -diag; u < diag; u += step) {
            const x = w * 0.5 + u * cos - v * sin;
            const y = h * 0.5 + u * sin + v * cos;
            if (x < -maxR || y < -maxR || x > w + maxR || y > h + maxR) continue;
            const sx = clamp(Math.round(x), 0, w - 1);
            const sy = clamp(Math.round(y), 0, h - 1);
            const p = (sy * w + sx) * 4;
            if (orig[p + 3] < 16) continue;
            const amt = clamp(pick(orig[p], orig[p + 1], orig[p + 2]), 0, 1);
            const dr = Math.sqrt(amt) * maxR * 0.85;
            if (dr < 0.45) continue;
            ctx.beginPath();
            ctx.arc(x, y, dr, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      };
      if (mode === 'mono') {
        drawScreen(params.cyanAngle ?? 45, '#111827', (r, g, b) => 1 - lumOf(r, g, b) / 255);
      } else if (mode === 'duotone') {
        drawScreen(params.cyanAngle ?? 15, '#1d4ed8', (r, g, b) => 1 - lumOf(r, g, b) / 255);
        ctx.globalCompositeOperation = 'multiply';
        drawScreen(params.blackAngle ?? 75, '#0f172a', (r, g, b) => Math.max(0, 0.7 - lumOf(r, g, b) / 255));
        ctx.globalCompositeOperation = 'source-over';
      } else {
        ctx.globalCompositeOperation = 'multiply';
        drawScreen(params.cyanAngle ?? 15, '#00b7eb', (r, g, b) => {
          const k = 1 - Math.max(r, g, b) / 255;
          return k >= 0.99 ? 0 : (1 - r / 255 - k) / (1 - k);
        });
        drawScreen(params.magentaAngle ?? 75, '#e6007e', (r, g, b) => {
          const k = 1 - Math.max(r, g, b) / 255;
          return k >= 0.99 ? 0 : (1 - g / 255 - k) / (1 - k);
        });
        drawScreen(params.yellowAngle ?? 0, '#ffdd00', (r, g, b) => {
          const k = 1 - Math.max(r, g, b) / 255;
          return k >= 0.99 ? 0 : (1 - b / 255 - k) / (1 - k);
        });
        drawScreen(params.blackAngle ?? 45, '#111111', (r, g, b) => 1 - Math.max(r, g, b) / 255);
        ctx.globalCompositeOperation = 'source-over';
      }
      const res = ctx.getImageData(0, 0, w, h);
      for (let i = 3; i < res.data.length; i += 4) res.data[i] = orig[i];
      ctx.putImageData(res, 0, 0);
      return out;
    }

    case 'psychedelic': {
      const freq = 0.6 + ((params.level ?? 50) / 100) * 3.8;
      const shift = params.hueShift ?? 0;
      const sat = (params.saturation ?? 90) / 100;
      for (let i = 0; i < data.length; i += 4) {
        if (orig[i + 3] === 0) continue;
        const lum = lumOf(orig[i], orig[i + 1], orig[i + 2]) / 255;
        const [r, g, b] = hslToRgb((lum * 360 * freq + shift) % 360, sat, 0.52);
        data[i] = r; data[i + 1] = g; data[i + 2] = b;
      }
      ctx.putImageData(img, 0, 0);
      return out;
    }

    case 'solarize': {
      const th = params.threshold ?? 128;
      const invAbove = params.invertAbove !== false;
      const blend = (params.blend ?? 100) / 100;
      for (let i = 0; i < data.length; i += 4) {
        if (orig[i + 3] === 0) continue;
        for (let c = 0; c < 3; c++) {
          const v = orig[i + c];
          const s = (invAbove ? v > th : v < th) ? 255 - v : v;
          data[i + c] = clamp255(v + (s - v) * blend);
        }
      }
      ctx.putImageData(img, 0, 0);
      return out;
    }

    // ========== CONTOUR ==========
    case 'edge_detect': {
      const { mag } = computeSobel(orig, w, h);
      const gain = 0.4 + ((params.sensitivity ?? 55) / 100) * 2.2;
      const [br, bg, bb] = hexToRgb(params.bgColor || '#000000');
      const mono = !!params.mono;
      for (let i = 0; i < w * h; i++) {
        const p = i * 4;
        if (orig[p + 3] === 0) continue;
        const e = clamp((mag[i] / 255) * gain, 0, 1);
        if (mono) {
          data[p] = clamp255(br + (255 - br) * e);
          data[p + 1] = clamp255(bg + (255 - bg) * e);
          data[p + 2] = clamp255(bb + (255 - bb) * e);
        } else {
          data[p] = clamp255(br + (orig[p] - br) * e * 1.45);
          data[p + 1] = clamp255(bg + (orig[p + 1] - bg) * e * 1.45);
          data[p + 2] = clamp255(bb + (orig[p + 2] - bb) * e * 1.45);
        }
      }
      ctx.putImageData(img, 0, 0);
      return out;
    }

    case 'find_edges': {
      const { mag } = computeSobel(orig, w, h);
      const gain = 0.5 + ((params.level ?? 50) / 100) * 2.4;
      const type = params.edgeType || 'solid';
      const inv = !!params.invert;
      for (let i = 0; i < w * h; i++) {
        const p = i * 4;
        if (orig[p + 3] === 0) continue;
        const e = clamp((mag[i] / 255) * gain, 0, 1);
        let r = 0, g = 0, b = 0;
        if (type === 'neon') {
          r = orig[p] * e * 1.6;
          g = orig[p + 1] * e * 1.6;
          b = orig[p + 2] * e * 1.6;
        } else if (type === 'soft') {
          r = 255 - (255 - orig[p] * 0.4) * e;
          g = 255 - (255 - orig[p + 1] * 0.4) * e;
          b = 255 - (255 - orig[p + 2] * 0.4) * e;
        } else {
          const v = 255 * (1 - e);
          r = v; g = v; b = v;
        }
        data[p] = clamp255(inv ? 255 - r : r);
        data[p + 1] = clamp255(inv ? 255 - g : g);
        data[p + 2] = clamp255(inv ? 255 - b : b);
      }
      ctx.putImageData(img, 0, 0);
      return out;
    }

    case 'trace_contour': {
      const lvl = params.level ?? 128;
      const upper = params.edge === 'upper';
      const [lr, lg, lb] = hexToRgb(params.lineColor || '#0f172a');
      const [br, bg, bb] = hexToRgb(params.bgColor || '#ffffff');
      const lum = new Float32Array(w * h);
      for (let i = 0; i < w * h; i++) {
        const p = i * 4;
        lum[i] = lumOf(orig[p], orig[p + 1], orig[p + 2]);
      }
      for (let y = 1; y < h - 1; y++) {
        for (let x = 1; x < w - 1; x++) {
          const i = y * w + x;
          const p = i * 4;
          if (orig[p + 3] === 0) continue;
          const c = lum[i];
          const hit = upper
            ? c >= lvl && (lum[i - 1] < lvl || lum[i + 1] < lvl || lum[i - w] < lvl || lum[i + w] < lvl)
            : c <= lvl && (lum[i - 1] > lvl || lum[i + 1] > lvl || lum[i - w] > lvl || lum[i + w] > lvl);
          data[p] = hit ? lr : br;
          data[p + 1] = hit ? lg : bg;
          data[p + 2] = hit ? lb : bb;
        }
      }
      ctx.putImageData(img, 0, 0);
      return out;
    }

    // ========== CORRECTION ==========
    case 'dust_scratch': {
      const med = applyRankFilter(orig, w, h, params.radius ?? 2, 'median', 1);
      const th = (params.threshold ?? 22) * 2.55;
      for (let i = 0; i < data.length; i += 4) {
        if (orig[i + 3] === 0) continue;
        const diff = (Math.abs(orig[i] - med[i]) + Math.abs(orig[i + 1] - med[i + 1]) + Math.abs(orig[i + 2] - med[i + 2])) / 3;
        if (diff > th) {
          data[i] = med[i]; data[i + 1] = med[i + 1]; data[i + 2] = med[i + 2];
        }
      }
      ctx.putImageData(img, 0, 0);
      return out;
    }

    case 'tune_sharpen': {
      const res = applyUnsharp(orig, w, h, params.amount ?? 65, params.radius ?? 2, params.threshold ?? 12, true, params.halo ?? 25);
      data.set(res);
      ctx.putImageData(img, 0, 0);
      return out;
    }

    // ========== CREATIVE ==========
    case 'art_style': {
      const preset = params.preset || 'poster_ink';
      const inten = (params.intensity ?? 80) / 100;
      const sm = Math.max(1, Math.round(((params.smooth ?? 35) / 100) * 4 * scale));
      const soft = boxBlurRGBA(orig, w, h, sm, 2);
      const { mag } = computeSobel(soft, w, h);
      const detail = (params.detail ?? 55) / 100;
      for (let i = 0; i < w * h; i++) {
        const p = i * 4;
        if (orig[p + 3] === 0) continue;
        let r = soft[p], g = soft[p + 1], b = soft[p + 2];
        const lum = lumOf(r, g, b) / 255;
        if (preset === 'poster_ink') {
          const edge = mag[i] > 110 - detail * 55 ? 0.12 : 1;
          r = Math.round(r / 48) * 48 * edge;
          g = Math.round(g / 48) * 48 * edge;
          b = Math.round(b / 48) * 48 * edge;
        } else if (preset === 'blueprint') {
          const e = clamp((mag[i] / 220) * (0.8 + detail), 0, 1);
          r = 14 + e * 225;
          g = 52 + lum * 45 + e * 200;
          b = 128 + lum * 75 + e * 127;
        } else if (preset === 'pastel_glow') {
          r = r * 0.72 + 72;
          g = g * 0.72 + 68;
          b = b * 0.72 + 82;
        } else if (preset === 'sunset_pop') {
          r = Math.min(255, r * 1.24 + 22);
          g = g * 0.92 + 12;
          b = Math.min(255, b * 0.76 + (1 - lum) * 45);
        } else if (preset === 'golden_foil') {
          r = Math.min(255, lum * 255 * 1.15 + 24);
          g = Math.min(255, lum * 212 + 14);
          b = lum * 92;
        } else {
          // oil_paint
          r = Math.round(r / 24) * 24;
          g = Math.round(g / 24) * 24;
          b = Math.round(b / 24) * 24;
        }
        data[p] = clamp255(orig[p] + (r - orig[p]) * inten);
        data[p + 1] = clamp255(orig[p + 1] + (g - orig[p + 1]) * inten);
        data[p + 2] = clamp255(orig[p + 2] + (b - orig[p + 2]) * inten);
      }
      ctx.putImageData(img, 0, 0);
      return out;
    }

    case 'crystalize': {
      const res = renderVoronoi(orig, w, h, params.size ?? 22, (params.jitter ?? 75) / 100, 0, null, (params.edge ?? 15) / 100);
      data.set(res);
      ctx.putImageData(img, 0, 0);
      return out;
    }

    case 'stained_glass': {
      const ec = hexToRgb(params.solderColor || '#111827');
      const res = renderVoronoi(orig, w, h, params.size ?? 26, 0.85, (params.solderWidth ?? 2) * scale * 0.65, ec, (params.light ?? 30) / 100);
      data.set(res);
      ctx.putImageData(img, 0, 0);
      return out;
    }

    case 'fabric': {
      const weave = params.weave || 'linen';
      const freq = Math.max(2, Math.round((params.scale ?? 24) * 0.25));
      const depth = (params.depth ?? 48) / 100;
      const brt = params.brightness ?? 0;
      const hm = new Float32Array(w * h);
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          let v = 0;
          if (weave === 'twill') {
            v = Math.sin(((x + y) / freq) * Math.PI) * 0.5 + 0.5;
          } else if (weave === 'burlap') {
            v = (Math.sin((x / freq) * Math.PI) * 0.5 + 0.5) * (Math.sin((y / freq) * Math.PI) * 0.5 + 0.5) + (hash2D(x, y, 5) - 0.5) * 0.35;
          } else if (weave === 'silk') {
            v = Math.sin((x / Math.max(1.5, freq * 0.5)) * Math.PI) * 0.25 + 0.5;
          } else {
            const cell = ((Math.floor(x / freq) + Math.floor(y / freq)) & 1) === 0;
            v = cell ? Math.sin((x / freq) * Math.PI) : Math.sin((y / freq) * Math.PI);
          }
          hm[y * w + x] = v * 255;
        }
      }
      applyHeightLighting(data, hm, w, h, depth * 0.9, 135, 0.08, 0.72, false);
      if (brt !== 0) {
        for (let i = 0; i < data.length; i += 4) {
          if (data[i + 3] === 0) continue;
          data[i] = clamp255(data[i] + brt);
          data[i + 1] = clamp255(data[i + 1] + brt);
          data[i + 2] = clamp255(data[i + 2] + brt);
        }
      }
      ctx.putImageData(img, 0, 0);
      return out;
    }

    case 'frame': {
      const style = params.style || 'classic';
      const fw = Math.max(4, Math.min(w, h) * ((params.width ?? 28) / 220));
      const fth = Math.max(1, fw * ((params.feather ?? 25) / 100));
      const op = (params.opacity ?? 100) / 100;
      const [cr, cg, cb] = hexToRgb(params.color || '#ffffff');
      const bottomBoost = style === 'polaroid' ? fw * 1.9 : fw;
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const p = (y * w + x) * 4;
          if (orig[p + 3] === 0) continue;
          let edge = Math.min(x, w - 1 - x, y, h - 1 - y);
          if (style === 'polaroid') edge = Math.min(x, w - 1 - x, y, (h - 1 - y) * (fw / bottomBoost));
          if (style === 'torn') edge += (fbm(x * 0.08, y * 0.08, 37, 2) - 0.5) * fw * 0.8;
          let m = 0;
          if (style === 'soft_edge') {
            m = clamp(1 - edge / Math.max(1, fw * 1.8), 0, 1);
            m = m * m;
          } else if (style === 'film') {
            const onSide = x < fw * 1.1 || x > w - fw * 1.1;
            const hole = onSide && (y % Math.max(12, Math.round(fw * 1.1))) < fw * 0.55 && (x > fw * 0.25 && x < fw * 0.85 || x < w - fw * 0.25 && x > w - fw * 0.85);
            m = onSide && !hole ? 1 : hole ? 0.15 : 0;
          } else {
            if (edge < fw) m = 1;
            else if (edge < fw + fth) m = 1 - (edge - fw) / fth;
          }
          const a = m * op;
          data[p] = clamp255(orig[p] + (cr - orig[p]) * a);
          data[p + 1] = clamp255(orig[p + 1] + (cg - orig[p + 1]) * a);
          data[p + 2] = clamp255(orig[p + 2] + (cb - orig[p + 2]) * a);
        }
      }
      ctx.putImageData(img, 0, 0);
      return out;
    }

    case 'glass_block': {
      const bs = Math.max(6, Math.round((params.blockSize ?? 28) * scale * 0.75));
      const dist = ((params.distortion ?? 45) / 100) * bs * 0.55;
      const bev = (params.bevel ?? 55) / 100;
      for (let y = 0; y < h; y++) {
        const ly = (y % bs) / bs - 0.5;
        for (let x = 0; x < w; x++) {
          const lx = (x % bs) / bs - 0.5;
          const p = (y * w + x) * 4;
          const sx = x + lx * dist;
          const sy = y + ly * dist;
          const [r, g, b, a] = sampleBilinear(orig, w, h, sx, sy, 'clamp');
          const edgeDist = 0.5 - Math.max(Math.abs(lx), Math.abs(ly));
          const highlight = edgeDist < 0.1 ? (lx + ly < 0 ? 1 : -1) * bev * 45 : 0;
          data[p] = clamp255(r + highlight);
          data[p + 1] = clamp255(g + highlight);
          data[p + 2] = clamp255(b + highlight);
          data[p + 3] = Math.round(a);
        }
      }
      ctx.putImageData(img, 0, 0);
      return out;
    }

    case 'mosaic': {
      const sz = Math.max(4, Math.round((params.size ?? 20) * scale * 0.7));
      const gw = Math.max(0, Math.round(((params.groutWidth ?? 12) / 100) * sz * 0.5));
      const enh = (params.enhance ?? 35) / 100;
      const [gr, gg, gb] = hexToRgb(params.groutColor || '#1e293b');
      for (let by = 0; by < h; by += sz) {
        for (let bx = 0; bx < w; bx += sz) {
          const bw = Math.min(sz, w - bx);
          const bh = Math.min(sz, h - by);
          let sr = 0, sg = 0, sb = 0, cnt = 0;
          for (let y = by; y < by + bh; y++) {
            for (let x = bx; x < bx + bw; x++) {
              const p = (y * w + x) * 4;
              if (orig[p + 3] === 0) continue;
              sr += orig[p]; sg += orig[p + 1]; sb += orig[p + 2]; cnt++;
            }
          }
          if (cnt === 0) continue;
          const ar = sr / cnt, ag = sg / cnt, ab = sb / cnt;
          for (let y = by; y < by + bh; y++) {
            for (let x = bx; x < bx + bw; x++) {
              const p = (y * w + x) * 4;
              if (orig[p + 3] === 0) continue;
              const isGrout = gw > 0 && (x - bx < gw || y - by < gw || bx + bw - 1 - x < gw || by + bh - 1 - y < gw);
              if (isGrout) {
                data[p] = gr; data[p + 1] = gg; data[p + 2] = gb;
              } else {
                const vx = ((x - bx) / Math.max(1, bw)) - 0.5;
                const vy = ((y - by) / Math.max(1, bh)) - 0.5;
                const vig = 1 - (vx * vx + vy * vy) * enh * 0.9;
                data[p] = clamp255(ar * vig);
                data[p + 1] = clamp255(ag * vig);
                data[p + 2] = clamp255(ab * vig);
              }
            }
          }
        }
      }
      ctx.putImageData(img, 0, 0);
      return out;
    }

    case 'scatter': {
      const rx = ((params.horizontal ?? 35) / 100) * 18 * scale;
      const ry = ((params.vertical ?? 35) / 100) * 18 * scale;
      const dens = (params.density ?? 85) / 100;
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const p = (y * w + x) * 4;
          if (hash2D(x, y, 123) > dens) continue;
          const ox = (hash2D(x, y, 17) * 2 - 1) * rx;
          const oy = (hash2D(x, y, 53) * 2 - 1) * ry;
          const sx = clamp(Math.round(x + ox), 0, w - 1);
          const sy = clamp(Math.round(y + oy), 0, h - 1);
          const sp = (sy * w + sx) * 4;
          data[p] = orig[sp];
          data[p + 1] = orig[sp + 1];
          data[p + 2] = orig[sp + 2];
          data[p + 3] = orig[p + 3] > 0 ? orig[p + 3] : orig[sp + 3];
        }
      }
      ctx.putImageData(img, 0, 0);
      return out;
    }

    case 'smoked_glass': {
      const tint = (params.tint ?? 55) / 100;
      const blurR = Math.round(((params.blur ?? 25) / 100) * 8 * scale);
      const sheen = (params.sheen ?? 35) / 100;
      const [cr, cg, cb] = hexToRgb(params.color || '#1e293b');
      const base = blurR >= 1 ? boxBlurRGBA(orig, w, h, blurR, 2) : orig;
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const p = (y * w + x) * 4;
          if (orig[p + 3] === 0) continue;
          const diag = Math.max(0, 1 - Math.abs(x / w + y / h - 0.65) * 3.2) * sheen * 95;
          data[p] = clamp255(base[p] + (cr - base[p]) * tint + diag);
          data[p + 1] = clamp255(base[p + 1] + (cg - base[p + 1]) * tint + diag);
          data[p + 2] = clamp255(base[p + 2] + (cb - base[p + 2]) * tint + diag);
        }
      }
      ctx.putImageData(img, 0, 0);
      return out;
    }

    case 'vignette': {
      const shape = params.shape || 'ellipse';
      const offset = clamp((params.offset ?? 52) / 100, 0.05, 1);
      const fade = Math.max(0.05, (params.fade ?? 55) / 100);
      const op = (params.opacity ?? 80) / 100;
      const [vr, vg, vb] = hexToRgb(params.color || '#000000');
      const [cxN, cyN] = Array.isArray(params.center) ? params.center : [0.5, 0.5];
      const cx = cxN * w;
      const cy = cyN * h;
      const rx = w * 0.5;
      const ry = h * 0.5;
      const maxC = Math.min(rx, ry);
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const p = (y * w + x) * 4;
          if (orig[p + 3] === 0) continue;
          let d = 0;
          if (shape === 'circle') d = Math.hypot(x - cx, y - cy) / Math.max(1, maxC);
          else if (shape === 'rect') d = Math.max(Math.abs(x - cx) / Math.max(1, rx), Math.abs(y - cy) / Math.max(1, ry));
          else d = Math.hypot((x - cx) / Math.max(1, rx), (y - cy) / Math.max(1, ry));
          if (d <= offset) continue;
          const t = clamp((d - offset) / fade, 0, 1);
          const a = t * t * (3 - 2 * t) * op;
          data[p] = clamp255(orig[p] + (vr - orig[p]) * a);
          data[p + 1] = clamp255(orig[p + 1] + (vg - orig[p + 1]) * a);
          data[p + 2] = clamp255(orig[p + 2] + (vb - orig[p + 2]) * a);
        }
      }
      ctx.putImageData(img, 0, 0);
      return out;
    }

    case 'vortex': {
      const str = (params.strength ?? 55) / 100;
      const radN = (params.radius ?? 75) / 100;
      const edgeMode = params.mode === 'transparent' ? 'transparent' : 'clamp';
      const [cxN, cyN] = Array.isArray(params.center) ? params.center : [0.5, 0.5];
      const cx = cxN * w;
      const cy = cyN * h;
      const maxR = Math.min(w, h) * 0.55 * radN;
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const dx = x - cx;
          const dy = y - cy;
          const d = Math.hypot(dx, dy);
          let sx = x;
          let sy = y;
          if (d < maxR && maxR > 1) {
            const pct = 1 - d / maxR;
            const ang = pct * pct * str * 6.2;
            const cs = Math.cos(ang), sn = Math.sin(ang);
            sx = cx + dx * cs - dy * sn;
            sy = cy + dx * sn + dy * cs;
          }
          const [r, g, b, a] = sampleBilinear(orig, w, h, sx, sy, edgeMode);
          const p = (y * w + x) * 4;
          data[p] = clamp255(r); data[p + 1] = clamp255(g); data[p + 2] = clamp255(b); data[p + 3] = Math.round(a);
        }
      }
      ctx.putImageData(img, 0, 0);
      return out;
    }

    // ========== CUSTOM ==========
    case 'band_pass': {
      const lo = clamp(Math.round((params.low ?? 15) * 0.14 * scale), 0, 18);
      const hi = Math.max(lo + 1, Math.round((params.high ?? 65) * 0.25 * scale));
      const gain = (params.gain ?? 120) / 100;
      const mono = !!params.mono;
      const lowBuf = lo > 0 ? boxBlurRGBA(orig, w, h, lo, 2) : orig;
      const highBuf = boxBlurRGBA(orig, w, h, hi, 2);
      for (let i = 0; i < data.length; i += 4) {
        if (orig[i + 3] === 0) continue;
        const dr = 128 + (lowBuf[i] - highBuf[i]) * gain;
        const dg = 128 + (lowBuf[i + 1] - highBuf[i + 1]) * gain;
        const db = 128 + (lowBuf[i + 2] - highBuf[i + 2]) * gain;
        if (mono) {
          const l = clamp255(lumOf(dr, dg, db));
          data[i] = l; data[i + 1] = l; data[i + 2] = l;
        } else {
          data[i] = clamp255(dr); data[i + 1] = clamp255(dg); data[i + 2] = clamp255(db);
        }
      }
      ctx.putImageData(img, 0, 0);
      return out;
    }

    case 'bump_map': {
      const surf = params.surface || 'source';
      const hm = new Float32Array(w * h);
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const idx = y * w + x;
          if (surf === 'waves') hm[idx] = (Math.sin(x * 0.15) * Math.cos(y * 0.15) * 0.5 + 0.5) * 255;
          else if (surf === 'grid') hm[idx] = (((x % 18 < 3) || (y % 18 < 3)) ? 40 : 220);
          else if (surf === 'noise') hm[idx] = fbm(x * 0.12, y * 0.12, 23, 3) * 255;
          else hm[idx] = lumOf(orig[idx * 4], orig[idx * 4 + 1], orig[idx * 4 + 2]);
        }
      }
      applyHeightLighting(data, hm, w, h, params.depth ?? 60, params.lightAngle ?? 135, (params.shininess ?? 45) / 100, (params.ambient ?? 45) / 100, false);
      ctx.putImageData(img, 0, 0);
      return out;
    }

    case 'user_defined': {
      const mat = Array.isArray(params.matrix) && params.matrix.length === 9
        ? params.matrix.map((v: any) => Number(v) || 0)
        : [0, -1, 0, -1, 5, -1, 0, -1, 0];
      const div = Number(params.divisor) || 1;
      const off = Number(params.offset) || 0;
      const res = applyConvolution(orig, w, h, mat, div, off);
      data.set(res);
      ctx.putImageData(img, 0, 0);
      return out;
    }

    // ========== DISTORT ==========
    case 'blocks': {
      const sz = Math.max(6, Math.round((params.blockSize ?? 26) * scale * 0.8));
      const dist = ((params.distance ?? 45) / 100) * sz * 1.4;
      const gap = Math.round((params.gap ?? 0) * scale * 0.6);
      const [br, bg, bb] = hexToRgb(params.bgColor || '#ffffff');
      ctx.fillStyle = `rgb(${br},${bg},${bb})`;
      ctx.fillRect(0, 0, w, h);
      for (let by = 0; by < h; by += sz) {
        for (let bx = 0; bx < w; bx += sz) {
          const ox = Math.round((hash2D(bx, by, 7) - 0.5) * dist);
          const oy = Math.round((hash2D(bx, by, 23) - 0.5) * dist);
          const bw = Math.max(1, sz - gap);
          ctx.drawImage(srcCanvas, bx, by, sz, sz, bx + ox, by + oy, bw, bw);
        }
      }
      return out;
    }

    case 'displace': {
      const map = params.map || 'self';
      const hx = ((params.horizontal ?? 25) / 100) * 42 * scale;
      const hy = ((params.vertical ?? 25) / 100) * 42 * scale;
      const freq = 0.015 + ((params.scale ?? 40) / 100) * 0.12;
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const p = (y * w + x) * 4;
          let d = 0.5;
          if (map === 'wave') d = Math.sin(x * freq) * Math.cos(y * freq) * 0.5 + 0.5;
          else if (map === 'radial') d = Math.sin(Math.hypot(x - w * 0.5, y - h * 0.5) * freq * 1.5) * 0.5 + 0.5;
          else if (map === 'noise') d = fbm(x * freq, y * freq, 43, 3);
          else d = lumOf(orig[p], orig[p + 1], orig[p + 2]) / 255;
          const off = (d - 0.5) * 2;
          const [r, g, b, a] = sampleBilinear(orig, w, h, x + off * hx, y + off * hy, 'clamp');
          data[p] = clamp255(r); data[p + 1] = clamp255(g); data[p + 2] = clamp255(b); data[p + 3] = Math.round(a);
        }
      }
      ctx.putImageData(img, 0, 0);
      return out;
    }

    case 'mesh_warp': {
      const gx = clamp(params.gridX ?? 4, 2, 10);
      const gy = clamp(params.gridY ?? 4, 2, 10);
      const amp = ((params.amplitude ?? 45) / 100) * Math.min(w, h) * 0.14;
      const phase = ((params.phase ?? 20) * Math.PI) / 180;
      const mode = params.pattern || 'wave';
      for (let y = 0; y < h; y++) {
        const ny = y / h;
        for (let x = 0; x < w; x++) {
          const nx = x / w;
          let dx = 0, dy = 0;
          if (mode === 'bulge') {
            const cx = nx - 0.5, cy = ny - 0.5;
            const r = Math.hypot(cx, cy);
            const f = Math.exp(-r * r * 6) * amp * 1.4;
            dx = -cx * f; dy = -cy * f;
          } else if (mode === 'twist') {
            const cx = nx - 0.5, cy = ny - 0.5;
            dx = Math.sin(cy * Math.PI * gy + phase) * amp;
            dy = Math.sin(cx * Math.PI * gx + phase) * amp;
          } else if (mode === 'saddle') {
            const cx = nx - 0.5, cy = ny - 0.5;
            dx = (cx * cy) * amp * 4;
            dy = (cx * cx - cy * cy) * amp * 2;
          } else {
            dx = Math.sin(ny * Math.PI * gy + phase) * amp;
            dy = Math.cos(nx * Math.PI * gx + phase) * amp;
          }
          const [r, g, b, a] = sampleBilinear(orig, w, h, x + dx, y + dy, 'clamp');
          const p = (y * w + x) * 4;
          data[p] = clamp255(r); data[p + 1] = clamp255(g); data[p + 2] = clamp255(b); data[p + 3] = Math.round(a);
        }
      }
      ctx.putImageData(img, 0, 0);
      return out;
    }

    case 'offset': {
      const ox = ((params.horizontal ?? 25) / 100) * w;
      const oy = ((params.vertical ?? 0) / 100) * h;
      const edgeMode = (params.edgeMode || 'wrap') as 'wrap' | 'clamp' | 'transparent';
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const [r, g, b, a] = sampleBilinear(orig, w, h, x - ox, y - oy, edgeMode);
          const p = (y * w + x) * 4;
          data[p] = clamp255(r); data[p + 1] = clamp255(g); data[p + 2] = clamp255(b); data[p + 3] = Math.round(a);
        }
      }
      ctx.putImageData(img, 0, 0);
      return out;
    }

    case 'pixelate': {
      const pw = Math.max(2, Math.round((params.width ?? 16) * scale * 0.7));
      const ph = params.square ? pw : Math.max(2, Math.round((params.height ?? 16) * scale * 0.7));
      for (let by = 0; by < h; by += ph) {
        for (let bx = 0; bx < w; bx += pw) {
          const bw = Math.min(pw, w - bx);
          const bh = Math.min(ph, h - by);
          let sr = 0, sg = 0, sb = 0, sa = 0, cnt = 0;
          for (let y = by; y < by + bh; y++) {
            for (let x = bx; x < bx + bw; x++) {
              const p = (y * w + x) * 4;
              sr += orig[p]; sg += orig[p + 1]; sb += orig[p + 2]; sa += orig[p + 3]; cnt++;
            }
          }
          const ar = clamp255(sr / cnt), ag = clamp255(sg / cnt), ab = clamp255(sb / cnt), aa = clamp255(sa / cnt);
          for (let y = by; y < by + bh; y++) {
            for (let x = bx; x < bx + bw; x++) {
              const p = (y * w + x) * 4;
              data[p] = ar; data[p + 1] = ag; data[p + 2] = ab; data[p + 3] = aa;
            }
          }
        }
      }
      ctx.putImageData(img, 0, 0);
      return out;
    }

    case 'ripple': {
      const amp = ((params.amplitude ?? 45) / 100) * 26 * scale;
      const period = Math.max(5, (params.period ?? 30) * scale * 1.1);
      const freq = (Math.PI * 2) / period;
      const dir = params.direction || 'horizontal';
      const [cxN, cyN] = Array.isArray(params.center) ? params.center : [0.5, 0.5];
      const cx = cxN * w;
      const cy = cyN * h;
      const rad = ((params.angle ?? 0) * Math.PI) / 180;
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          let sx = x, sy = y;
          if (dir === 'radial') {
            const dx = x - cx, dy = y - cy;
            const d = Math.hypot(dx, dy) || 1;
            const off = Math.sin(d * freq) * amp;
            sx = x + (dx / d) * off;
            sy = y + (dy / d) * off;
          } else if (dir === 'vertical') {
            sy = y + Math.sin(x * freq + rad) * amp;
          } else {
            sx = x + Math.sin(y * freq + rad) * amp;
          }
          const [r, g, b, a] = sampleBilinear(orig, w, h, sx, sy, 'clamp');
          const p = (y * w + x) * 4;
          data[p] = clamp255(r); data[p + 1] = clamp255(g); data[p + 2] = clamp255(b); data[p + 3] = Math.round(a);
        }
      }
      ctx.putImageData(img, 0, 0);
      return out;
    }

    case 'shear': {
      const hx = (params.horizontal ?? 30) / 100;
      const vy = (params.vertical ?? 0) / 100;
      const wave = (params.wave ?? 35) / 100;
      const edgeMode = (params.edgeMode || 'transparent') as 'wrap' | 'clamp' | 'transparent';
      for (let y = 0; y < h; y++) {
        const ny = y / Math.max(1, h - 1) - 0.5;
        for (let x = 0; x < w; x++) {
          const nx = x / Math.max(1, w - 1) - 0.5;
          const sx = x - (ny * hx * w * 0.65 + Math.sin(ny * Math.PI * 2) * wave * w * 0.22);
          const sy = y - (nx * vy * h * 0.65);
          const [r, g, b, a] = sampleBilinear(orig, w, h, sx, sy, edgeMode);
          const p = (y * w + x) * 4;
          data[p] = clamp255(r); data[p + 1] = clamp255(g); data[p + 2] = clamp255(b); data[p + 3] = Math.round(a);
        }
      }
      ctx.putImageData(img, 0, 0);
      return out;
    }

    case 'swirl': {
      const deg = (params.angle ?? 160) * (params.clockwise === false ? -1 : 1);
      const radMax = (deg * Math.PI) / 180;
      const radius = Math.min(w, h) * 0.55 * ((params.radius ?? 78) / 100);
      const [cxN, cyN] = Array.isArray(params.center) ? params.center : [0.5, 0.5];
      const cx = cxN * w;
      const cy = cyN * h;
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const dx = x - cx, dy = y - cy;
          const d = Math.hypot(dx, dy);
          let sx = x, sy = y;
          if (d < radius && radius > 1) {
            const t = 1 - d / radius;
            const ang = t * t * radMax;
            const cs = Math.cos(ang), sn = Math.sin(ang);
            sx = cx + dx * cs - dy * sn;
            sy = cy + dx * sn + dy * cs;
          }
          const [r, g, b, a] = sampleBilinear(orig, w, h, sx, sy, 'clamp');
          const p = (y * w + x) * 4;
          data[p] = clamp255(r); data[p + 1] = clamp255(g); data[p + 2] = clamp255(b); data[p + 3] = Math.round(a);
        }
      }
      ctx.putImageData(img, 0, 0);
      return out;
    }

    case 'tile': {
      const cols = Math.max(1, Math.round(params.cols ?? 3));
      const rows = Math.max(1, Math.round(params.rows ?? 3));
      const gap = Math.round((params.gap ?? 0) * scale * 0.5);
      const mirror = !!params.mirror;
      ctx.clearRect(0, 0, w, h);
      const cw = w / cols;
      const ch = h / rows;
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          ctx.save();
          const mx = mirror && (c & 1) === 1;
          const my = mirror && (r & 1) === 1;
          ctx.translate(c * cw + (mx ? cw : 0), r * ch + (my ? ch : 0));
          ctx.scale(mx ? -1 : 1, my ? -1 : 1);
          ctx.drawImage(srcCanvas, gap * 0.5, gap * 0.5, Math.max(1, cw - gap), Math.max(1, ch - gap));
          ctx.restore();
        }
      }
      return out;
    }

    case 'wet_paint': {
      const wet = (params.wetness ?? 55) / 100;
      const pct = (params.percent ?? 65) / 100;
      const len = Math.max(2, Math.round(((params.dripLength ?? 45) / 100) * h * 0.2));
      for (let x = 0; x < w; x++) {
        const colNoise = fbm(x * 0.14, 2.3, 67, 2);
        if (colNoise > pct) continue;
        const drip = Math.round(colNoise * len * (0.4 + wet));
        for (let y = h - 1; y >= 0; y--) {
          const sy = clamp(y - Math.round((drip * (y / h)) * (0.3 + hash2D(x, 1, 88) * 0.7)), 0, h - 1);
          const p = (y * w + x) * 4;
          const sp = (sy * w + x) * 4;
          data[p] = orig[sp];
          data[p + 1] = orig[sp + 1];
          data[p + 2] = orig[sp + 2];
          data[p + 3] = orig[sp + 3];
        }
      }
      ctx.putImageData(img, 0, 0);
      return out;
    }

    case 'whirlpool': {
      const smear = (params.smear ?? 55) / 100;
      const spacing = Math.max(4, (params.spacing ?? 40) * 0.7);
      const twist = (params.twist ?? 60) / 100;
      const [cxN, cyN] = Array.isArray(params.center) ? params.center : [0.5, 0.5];
      const cx = cxN * w;
      const cy = cyN * h;
      const maxR = Math.hypot(w, h) * 0.55;
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const dx = x - cx, dy = y - cy;
          const d = Math.hypot(dx, dy);
          const wave = Math.sin(d / spacing * Math.PI * 2) * smear * 0.65;
          const ang = ((1 - d / maxR) * twist * 3.8) + wave;
          const cs = Math.cos(ang), sn = Math.sin(ang);
          const [r, g, b, a] = sampleBilinear(orig, w, h, cx + dx * cs - dy * sn, cy + dx * sn + dy * cs, 'clamp');
          const p = (y * w + x) * 4;
          data[p] = clamp255(r); data[p + 1] = clamp255(g); data[p + 2] = clamp255(b); data[p + 3] = Math.round(a);
        }
      }
      ctx.putImageData(img, 0, 0);
      return out;
    }

    case 'wind': {
      const str = Math.max(2, Math.round(((params.strength ?? 55) / 100) * 32 * scale));
      const op = (params.opacity ?? 75) / 100;
      const rad = ((params.angle ?? 0) * Math.PI) / 180;
      const dx = Math.cos(rad);
      const dy = Math.sin(rad);
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const p = (y * w + x) * 4;
          const streak = Math.round(hash2D(y, x >> 3, 131) * str);
          let rAcc = orig[p], gAcc = orig[p + 1], bAcc = orig[p + 2], aAcc = orig[p + 3], wt = 1;
          const taps = 5;
          for (let t = 1; t <= taps; t++) {
            const dist = (t / taps) * streak;
            const [sr, sg, sb, sa] = sampleBilinear(orig, w, h, x - dx * dist, y - dy * dist, 'clamp');
            const wgt = (1 - t / (taps + 1)) * op;
            rAcc += sr * wgt; gAcc += sg * wgt; bAcc += sb * wgt; aAcc += sa * wgt; wt += wgt;
          }
          data[p] = clamp255(rAcc / wt);
          data[p + 1] = clamp255(gAcc / wt);
          data[p + 2] = clamp255(bAcc / wt);
          data[p + 3] = clamp255(aAcc / wt);
        }
      }
      ctx.putImageData(img, 0, 0);
      return out;
    }

    // ========== NOISE ==========
    case 'tune_noise':
    case 'add_noise': {
      const lvl = ((params.level ?? 25) / 100) * 140;
      const dens = (params.density ?? 100) / 100;
      const type = params.noiseType || 'gaussian';
      const mono = params.mono === true || params.colorMode === 'single';
      const rand = (x: number, y: number, s: number) => {
        if (type === 'gaussian') return (hash2D(x, y, s) + hash2D(x, y, s + 7) + hash2D(x, y, s + 19)) / 1.5 - 1;
        if (type === 'spike') return hash2D(x, y, s) > 0.85 ? 1 : hash2D(x, y, s) < 0.15 ? -1 : 0;
        return hash2D(x, y, s) * 2 - 1;
      };
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const p = (y * w + x) * 4;
          if (orig[p + 3] === 0) continue;
          if (dens < 0.99 && hash2D(x, y, 211) > dens) continue;
          if (mono) {
            const n = rand(x, y, 17) * lvl;
            data[p] = clamp255(orig[p] + n);
            data[p + 1] = clamp255(orig[p + 1] + n);
            data[p + 2] = clamp255(orig[p + 2] + n);
          } else {
            data[p] = clamp255(orig[p] + rand(x, y, 17) * lvl);
            data[p + 1] = clamp255(orig[p + 1] + rand(x, y, 53) * lvl);
            data[p + 2] = clamp255(orig[p + 2] + rand(x, y, 97) * lvl);
          }
        }
      }
      ctx.putImageData(img, 0, 0);
      return out;
    }

    case 'stereo_noise': {
      const shift = Math.max(2, Math.round((params.depth ?? 14) * scale * 0.7));
      const lvl = (params.level ?? 55) / 100;
      const noise = new Float32Array(w * h);
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const idx = y * w + x;
          const lum = lumOf(orig[idx * 4], orig[idx * 4 + 1], orig[idx * 4 + 2]) / 255;
          const disp = Math.round(lum * shift);
          noise[idx] = x >= disp ? noise[idx - disp] : hash2D(x, y, 313);
        }
      }
      for (let i = 0; i < w * h; i++) {
        const p = i * 4;
        if (orig[p + 3] === 0) continue;
        const nv = noise[i] * 255;
        data[p] = clamp255(orig[p] + (nv - orig[p]) * lvl);
        data[p + 1] = clamp255(orig[p + 1] + (nv - orig[p + 1]) * lvl);
        data[p + 2] = clamp255(orig[p + 2] + (nv - orig[p + 2]) * lvl);
      }
      ctx.putImageData(img, 0, 0);
      return out;
    }

    case 'maximum': {
      data.set(applyRankFilter(orig, w, h, params.radius ?? 2, 'max', (params.strength ?? 100) / 100));
      ctx.putImageData(img, 0, 0);
      return out;
    }

    case 'median': {
      data.set(applyRankFilter(orig, w, h, params.radius ?? 2, 'median', (params.blend ?? 100) / 100));
      ctx.putImageData(img, 0, 0);
      return out;
    }

    case 'minimum': {
      data.set(applyRankFilter(orig, w, h, params.radius ?? 2, 'min', (params.strength ?? 100) / 100));
      ctx.putImageData(img, 0, 0);
      return out;
    }

    case 'remove_moire': {
      const r = Math.max(1, Math.round(((params.amount ?? 45) / 100) * 4 * scale));
      const soft = boxBlurRGBA(orig, w, h, r, 2);
      const keep = (params.detail ?? 55) / 100;
      for (let i = 0; i < data.length; i += 4) {
        if (orig[i + 3] === 0) continue;
        const diff = (Math.abs(orig[i] - soft[i]) + Math.abs(orig[i + 1] - soft[i + 1]) + Math.abs(orig[i + 2] - soft[i + 2])) / 765;
        const blend = clamp(1 - diff * (1 + keep * 2.5), 0.15, 0.95);
        data[i] = clamp255(orig[i] + (soft[i] - orig[i]) * blend);
        data[i + 1] = clamp255(orig[i + 1] + (soft[i + 1] - orig[i + 1]) * blend);
        data[i + 2] = clamp255(orig[i + 2] + (soft[i + 2] - orig[i + 2]) * blend);
      }
      ctx.putImageData(img, 0, 0);
      return out;
    }

    case 'remove_noise': {
      const str = (params.strength ?? 55) / 100;
      const preserve = (params.preserve ?? 50) / 100;
      const med = applyRankFilter(orig, w, h, Math.max(1, Math.round(1 + str * 2)), 'median', 1);
      for (let i = 0; i < data.length; i += 4) {
        if (orig[i + 3] === 0) continue;
        const diff = (Math.abs(orig[i] - med[i]) + Math.abs(orig[i + 1] - med[i + 1]) + Math.abs(orig[i + 2] - med[i + 2])) / 765;
        const wt = clamp(str * Math.max(0.15, 1 - diff * (1 + preserve * 3.5)), 0, 1);
        data[i] = clamp255(orig[i] + (med[i] - orig[i]) * wt);
        data[i + 1] = clamp255(orig[i + 1] + (med[i + 1] - orig[i + 1]) * wt);
        data[i + 2] = clamp255(orig[i + 2] + (med[i + 2] - orig[i + 2]) * wt);
      }
      ctx.putImageData(img, 0, 0);
      return out;
    }

    // ========== SHARPEN ==========
    case 'adaptive_unsharp': {
      data.set(applyUnsharp(orig, w, h, params.amount ?? 70, params.radius ?? 3, params.threshold ?? 15, true, 20));
      ctx.putImageData(img, 0, 0);
      return out;
    }

    case 'directional_sharpen': {
      const amt = (params.amount ?? 65) / 100;
      const rad = ((params.angle ?? 45) * Math.PI) / 180;
      const dx = Math.round(Math.cos(rad) * 1.4);
      const dy = Math.round(Math.sin(rad) * 1.4);
      const th = (params.threshold ?? 8) * 2.55;
      for (let y = 1; y < h - 1; y++) {
        for (let x = 1; x < w - 1; x++) {
          const p = (y * w + x) * 4;
          if (orig[p + 3] === 0) continue;
          const p1 = (clamp(y + dy, 0, h - 1) * w + clamp(x + dx, 0, w - 1)) * 4;
          const p2 = (clamp(y - dy, 0, h - 1) * w + clamp(x - dx, 0, w - 1)) * 4;
          for (let c = 0; c < 3; c++) {
            const diff = orig[p + c] - (orig[p1 + c] + orig[p2 + c]) * 0.5;
            if (Math.abs(diff) >= th) data[p + c] = clamp255(orig[p + c] + diff * amt * 1.8);
          }
        }
      }
      ctx.putImageData(img, 0, 0);
      return out;
    }

    case 'high_pass': {
      const r = Math.max(1, Math.round((params.radius ?? 10) * scale * 0.65));
      const str = (params.strength ?? 100) / 100;
      const low = boxBlurRGBA(orig, w, h, r, 2);
      const overlay = !!params.overlayBlend;
      for (let i = 0; i < data.length; i += 4) {
        if (orig[i + 3] === 0) continue;
        for (let c = 0; c < 3; c++) {
          const hp = clamp(128 + (orig[i + c] - low[i + c]) * str, 0, 255);
          if (overlay) {
            const b = orig[i + c] / 255;
            const o = hp / 255;
            data[i + c] = clamp255((b < 0.5 ? 2 * b * o : 1 - 2 * (1 - b) * (1 - o)) * 255);
          } else {
            data[i + c] = clamp255(hp);
          }
        }
      }
      ctx.putImageData(img, 0, 0);
      return out;
    }

    case 'sharpen': {
      data.set(applyUnsharp(orig, w, h, (params.edgeLevel ?? 55) * 2.1, 1.5, params.threshold ?? 10, false, params.preserveColors ? 25 : 0));
      ctx.putImageData(img, 0, 0);
      return out;
    }

    case 'unsharp_mask': {
      data.set(applyUnsharp(orig, w, h, params.percentage ?? 90, params.radius ?? 2, params.threshold ?? 8, false, 0));
      ctx.putImageData(img, 0, 0);
      return out;
    }

    // ========== TEXTURE ==========
    case 'brick_wall': {
      const roughnessPct = clamp(Number(params.roughness ?? 23), 0, 100);
      const brickWidthRaw = clamp(Number(params.brickWidth ?? 71), 10, 400);
      const brickHeightRaw = clamp(Number(params.brickHeight ?? 33), 10, 400);
      const groutWidthRaw = clamp(Number(params.groutWidth ?? 5), 1, 50);
      const lightDeg = Number(params.lightDirection ?? 315);

      // Scale all brick dimensions & grain proportionally so 560px preview matches 1200–2048px Apply identically
      const refDim = Math.max(64, Math.min(w, h));
      const u = refDim / 330;
      const bw = Math.max(8, brickWidthRaw * u);
      const bh = Math.max(8, brickHeightRaw * u);
      const gw = Math.max(1.5, groutWidthRaw * u);
      const hg = gw * 0.5;
      const bevelW = Math.max(1.6 * u, Math.min(gw * 0.72, 4.2 * u));
      const roughAmp = roughnessPct / 100;

      // CorelDRAW CCW Light Direction: 315° lights top & left brick bevels, shades bottom & right bevels
      const rad = (lightDeg * Math.PI) / 180;
      const lx = -Math.cos(rad) * 0.76;
      const ly = Math.sin(rad) * 0.76;
      const lz = 0.65;

      // Fast seamless 256x256 organic masonry grain LUT (bilinearly sampled = zero pixelation & 5× faster)
      const lutSize = 256;
      const lutMask = lutSize - 1;
      const grainLut = new Float32Array(lutSize * lutSize);
      if (roughAmp > 0.001) {
        for (let gy = 0; gy < lutSize; gy++) {
          const rowOff = gy * lutSize;
          for (let gx = 0; gx < lutSize; gx++) {
            // Wrap-safe trigonometric + smooth noise mix creates crisp, non-repeating sand pits
            const ax = (gx / lutSize) * Math.PI * 2;
            const ay = (gy / lutSize) * Math.PI * 2;
            const p1 = hash2D(gx & lutMask, gy & lutMask, 19) - 0.5;
            const p2 = hash2D((gx + 1) & lutMask, gy & lutMask, 19) - 0.5;
            const p3 = hash2D(gx & lutMask, (gy + 1) & lutMask, 19) - 0.5;
            const p4 = hash2D((gx + 1) & lutMask, (gy + 1) & lutMask, 19) - 0.5;
            const fine = (p1 * 0.5 + (p2 + p3 + p4) * 0.1667) * 1.4;
            const wave =
              Math.sin(ax * 7 + Math.cos(ay * 5) * 1.3) * 0.18 +
              Math.cos(ay * 9 - Math.sin(ax * 6) * 1.2) * 0.18;
            const med =
              (fbm((gx / lutSize) * 12, (gy / lutSize) * 12, 47, 2) - 0.5) * 0.9;
            grainLut[rowOff + gx] = fine + wave * 0.45 + med;
          }
        }
      }

      const smooth01 = (e0: number, e1: number, x: number) => {
        const t = clamp((x - e0) / Math.max(1e-5, e1 - e0), 0, 1);
        return t * t * (3 - 2 * t);
      };

      // World-space grain frequency matched to CorelDRAW screenshot (~1.35 LUT px per normalized unit)
      const invGrainScale = 1.35 / Math.max(0.25, u);
      const grainBump = (0.55 + roughAmp * 3.1) * (roughAmp > 0 ? 1 : 0);

      for (let y = 0; y < h; y++) {
        const row = Math.floor(y / bh);
        const lyCell = y - row * bh;
        const rowOffset = (row & 1) !== 0 ? bw * 0.5 : 0;
        const rowOff = y * w;
        const wyBase = y * invGrainScale + row * 13.7;
        const iy0 = Math.floor(wyBase);
        const ty = wyBase - iy0;
        const r0 = (iy0 & lutMask) * lutSize;
        const r1 = ((iy0 + 1) & lutMask) * lutSize;
        const iyd = Math.floor(wyBase + 1);
        const tyd = wyBase + 1 - iyd;
        const r0d = (iyd & lutMask) * lutSize;
        const r1d = ((iyd + 1) & lutMask) * lutSize;

        // Vertical signed distance inside brick face (negative = inside recessed grout)
        const dTop = lyCell - hg;
        const dBot = bh - lyCell - hg;
        const dY = Math.min(dTop, dBot);

        for (let x = 0; x < w; x++) {
          const idx = rowOff + x;
          const p = idx * 4;
          if (orig[p + 3] === 0) continue;

          const xShifted = x + rowOffset;
          const col = Math.floor(xShifted / bw);
          const lxCell = xShifted - col * bw;

          // Horizontal signed distance inside brick face
          const dLeft = lxCell - hg;
          const dRight = bw - lxCell - hg;
          const dX = Math.min(dLeft, dRight);

          // Smooth anti-aliased brick height mask (0 = recessed grout trough, 1 = raised brick face)
          const mx = smooth01(-bevelW * 0.3, bevelW, dX);
          const my = smooth01(-bevelW * 0.3, bevelW, dY);
          const faceMask = mx * my;

          // Subtle per-brick tonal variation matching CorelDRAW masonry
          const brickRand = hash2D(col, row, 71);
          const brickTone = (brickRand - 0.5) * 0.11;

          // Corrected outward bevel normal on all 4 brick edges (1 - mx is strongest along the sloped edge!)
          let nx = 0;
          let ny = 0;
          const slopeX = (1 - mx) * (0.4 + 0.6 * my);
          const slopeY = (1 - my) * (0.4 + 0.6 * mx);
          if (dX < bevelW) {
            const signX = dLeft < dRight ? -1 : 1;
            nx += signX * slopeX * 1.15;
          }
          if (dY < bevelW) {
            const signY = dTop < dBot ? -1 : 1;
            ny += signY * slopeY * 1.15;
          }

          // Fast bitwise-wrapped bilinear grain normal + subtle pitting height (visible even at Roughness = 23)
          let grainVal = 0;
          if (roughAmp > 0.001) {
            const wx = x * invGrainScale + col * 19.3;
            const ix0 = Math.floor(wx);
            const tx = wx - ix0;
            const x0 = ix0 & lutMask;
            const x1 = (x0 + 1) & lutMask;
            const x2 = (x1 + 1) & lutMask;
            const v00 = grainLut[r0 + x0];
            const v01 = grainLut[r0 + x1];
            const v10 = grainLut[r1 + x0];
            const v11 = grainLut[r1 + x1];
            grainVal = (v00 + (v01 - v00) * tx) + ((v10 + (v11 - v10) * tx) - (v00 + (v01 - v00) * tx)) * ty;
            const v02 = grainLut[r0 + x2];
            const v12 = grainLut[r1 + x2];
            const gR = (v01 + (v02 - v01) * tx) + ((v11 + (v12 - v11) * tx) - (v01 + (v02 - v01) * tx)) * ty;
            const vd0 = grainLut[r0d + x0] + (grainLut[r0d + x1] - grainLut[r0d + x0]) * tx;
            const vd1 = grainLut[r1d + x0] + (grainLut[r1d + x1] - grainLut[r1d + x0]) * tx;
            const gD = vd0 + (vd1 - vd0) * tyd;
            const gScale = grainBump * (0.65 + 0.35 * faceMask);
            nx += (grainVal - gR) * gScale;
            ny += (grainVal - gD) * gScale;
          }

          const nLen = Math.hypot(nx, ny, 1.0) || 1;
          const unx = nx / nLen;
          const uny = ny / nLen;
          const unz = 1.0 / nLen;

          // Directional Lambertian lighting aligned with Light Direction dial
          const ndotl = clamp(unx * lx + uny * ly + unz * lz, 0, 1);
          const relLight = (ndotl - lz) * 1.12;

          // Self-colored recessed grout shading (matches CorelDRAW: darker recessed channel, NOT gray!)
          const groutBase = 0.78 + 0.22 * faceMask;
          const pitTone = grainVal * (0.04 + roughAmp * 0.26);
          const shade = clamp(groutBase + relLight + pitTone + brickTone * faceMask, 0.36, 1.32);

          // Crisp highlight lift along lit top/left brick bevels and grain crests (also visible on dark fills)
          const hi = relLight > 0.08 ? (relLight - 0.08) * 58 : 0;

          data[p] = clamp255(orig[p] * shade + hi);
          data[p + 1] = clamp255(orig[p + 1] * shade + hi * 0.85);
          data[p + 2] = clamp255(orig[p + 2] * shade + hi * 0.8);
        }
      }
      ctx.putImageData(img, 0, 0);
      return out;
    }

    case 'bubbles': {
      const diameterRaw = clamp(Number(params.diameter ?? 117), 10, 400);
      const coveragePct = clamp(Number(params.coverage ?? 50), 1, 100);
      const lightDeg = Number(params.lightDirection ?? 315);
      const useRefraction = params.refraction !== false;

      // Scale diameter proportionally to image size so preview matches full-res export
      const refDim = Math.max(64, Math.min(w, h));
      const maxR = Math.max(4, (diameterRaw * 0.5) * (refDim / 460));
      const minR = Math.max(2.5, maxR * 0.3);

      // Compute bubble count so Coverage slider fills the canvas proportionally
      const avgR = (minR + maxR) * 0.5;
      const avgArea = Math.PI * avgR * avgR;
      const targetBubbles = Math.round(((w * h) * (coveragePct / 100) * 0.85) / Math.max(12, avgArea));
      const count = clamp(targetBubbles, 4, 240);

      // CorelDRAW CCW Light Direction: 315° places bright specular at top-left, shadow at bottom-right
      const rad = (lightDeg * Math.PI) / 180;
      const lx = -Math.cos(rad) * 0.68;
      const ly = Math.sin(rad) * 0.68;
      const lz = 0.73;

      // Halfway vector for silky specular highlight
      const hx = lx;
      const hy = ly;
      const hz = lz + 1;
      const hLen = Math.hypot(hx, hy, hz) || 1;
      const hnx = hx / hLen;
      const hny = hy / hLen;
      const hnz = hz / hLen;

      // Height, normal, radius & outer AA coverage buffers for smooth anti-aliased sculptural clusters
      const heightBuf = new Float32Array(w * h);
      const nxBuf = new Float32Array(w * h);
      const nyBuf = new Float32Array(w * h);
      const nzBuf = new Float32Array(w * h);
      const rBuf = new Float32Array(w * h);
      const covBuf = new Float32Array(w * h);

      // Small pixel-width smooth-max factor eliminates 1px stair-stepped overlap seams while keeping crisp spheres
      const aaWidth = Math.max(1.25, refDim / 520);
      const seamBlend = aaWidth * 1.1;

      for (let i = 0; i < count; i++) {
        const bx = hash2D(i, 1, 7) * w;
        const by = hash2D(i, 2, 13) * h;
        const br = minR + Math.pow(hash2D(i, 3, 19), 0.75) * (maxR - minR);
        const outerR = br + aaWidth;
        const outerRSq = outerR * outerR;
        const brSq = br * br;

        const x0 = Math.max(0, Math.floor(bx - outerR));
        const x1 = Math.min(w - 1, Math.ceil(bx + outerR));
        const y0 = Math.max(0, Math.floor(by - outerR));
        const y1 = Math.min(h - 1, Math.ceil(by + outerR));

        for (let y = y0; y <= y1; y++) {
          const dy = y - by;
          const dySq = dy * dy;
          const rowOff = y * w;
          for (let x = x0; x <= x1; x++) {
            const dx = x - bx;
            const dSq = dx * dx + dySq;
            if (dSq >= outerRSq) continue;

            const dist = Math.sqrt(dSq);
            const tCov = clamp((outerR - dist) / (aaWidth * 1.45), 0, 1);
            const edgeCov = tCov * tCov * (3 - 2 * tCov);
            if (edgeCov <= 0.001) continue;

            const clampedD2 = Math.min(dSq, brSq);
            const z = Math.sqrt(Math.max(0, brSq - clampedD2));
            const cnx = dx / Math.max(br, dist);
            const cny = dy / Math.max(br, dist);
            const cnz = z / br;

            const idx = rowOff + x;
            const prevH = heightBuf[idx];
            const prevCov = covBuf[idx];

            if (prevCov <= 0) {
              heightBuf[idx] = z;
              nxBuf[idx] = cnx;
              nyBuf[idx] = cny;
              nzBuf[idx] = cnz;
              rBuf[idx] = br;
              covBuf[idx] = edgeCov;
            } else {
              // Smooth anti-aliased blend across intersecting bubble seams
              const blendW = clamp(0.5 + (0.5 * (z - prevH)) / seamBlend, 0, 1);
              const sW = blendW * blendW * (3 - 2 * blendW);
              const mixNx = nxBuf[idx] + (cnx - nxBuf[idx]) * sW;
              const mixNy = nyBuf[idx] + (cny - nyBuf[idx]) * sW;
              const mixNz = nzBuf[idx] + (cnz - nzBuf[idx]) * sW;
              const nLen = Math.hypot(mixNx, mixNy, mixNz) || 1;
              nxBuf[idx] = mixNx / nLen;
              nyBuf[idx] = mixNy / nLen;
              nzBuf[idx] = mixNz / nLen;
              heightBuf[idx] = prevH + (z - prevH) * sW;
              rBuf[idx] = rBuf[idx] + (br - rBuf[idx]) * sW;
              covBuf[idx] = Math.max(prevCov, edgeCov);
            }
          }
        }
      }

      for (let y = 0; y < h; y++) {
        const rowOff = y * w;
        for (let x = 0; x < w; x++) {
          const idx = rowOff + x;
          const p = idx * 4;
          const origA = orig[p + 3];
          if (origA === 0) continue;
          const edgeAA = covBuf[idx];
          if (edgeAA <= 0.001) continue;

          const nx = nxBuf[idx];
          const ny = nyBuf[idx];
          const nz = nzBuf[idx];
          const br = rBuf[idx];

          // Alpha-safe spherical refraction bends underlying image without pulling black outside transparent edges
          let sr = orig[p];
          let sg = orig[p + 1];
          let sb = orig[p + 2];
          if (useRefraction) {
            const refractScale = (1 - nz) * br * 0.34;
            const sx = x - nx * refractScale;
            const sy = y - ny * refractScale;
            const sampled = sampleBilinear(orig, w, h, sx, sy, 'clamp');
            const sa = sampled[3] / 255;
            if (sa > 0.35) {
              // Blend toward unrefracted pixel near transparent object borders to avoid dark edge fringes
              const blendA = clamp((sa - 0.35) / 0.6, 0, 1);
              const invA = sa < 0.99 ? 1 / sa : 1;
              const rr = clamp255(sampled[0] * invA);
              const rg = clamp255(sampled[1] * invA);
              const rb = clamp255(sampled[2] * invA);
              sr = orig[p] + (rr - orig[p]) * blendA;
              sg = orig[p + 1] + (rg - orig[p + 1]) * blendA;
              sb = orig[p + 2] + (rb - orig[p + 2]) * blendA;
            }
          }

          // Smooth warm sculptural shading + soft rim shadow + silky specular dome highlight
          const ndotl = clamp(nx * lx + ny * ly + nz * lz, 0, 1);
          const ndoth = clamp(nx * hnx + ny * hny + nz * hnz, 0, 1);
          const rimAO = 0.84 + 0.16 * Math.pow(nz, 0.5);
          const shade = (0.58 + ndotl * 0.56) * rimAO;
          const spec = Math.pow(ndoth, 22) * 145 + Math.pow(ndoth, 5) * 32;

          // Blend slightly softer at the outermost rim for silky anti-aliased integration
          const litR = clamp255(sr * shade + spec);
          const litG = clamp255(sg * shade + spec * 0.97);
          const litB = clamp255(sb * shade + spec * 0.91);

          data[p] = clamp255(orig[p] + (litR - orig[p]) * edgeAA);
          data[p + 1] = clamp255(orig[p + 1] + (litG - orig[p + 1]) * edgeAA);
          data[p + 2] = clamp255(orig[p + 2] + (litB - orig[p + 2]) * edgeAA);
        }
      }
      ctx.putImageData(img, 0, 0);
      return out;
    }

    case 'canvas_tex': {
      const transparencyPct = clamp(Number(params.transparency ?? 100), 0, 100);
      const embossPct = clamp(Number(params.emboss ?? 100), 0, 200);
      const xOffsetPct = clamp(Number(params.xOffset ?? 0), -100, 100);
      const yOffsetPct = clamp(Number(params.yOffset ?? 0), -100, 100);
      const tileMode = String(params.tileOffset || 'rows');
      const offsetPct = clamp(Number(params.offset ?? 0), 0, 100);
      const textureId = String(params.textureId || 'linen');

      const blend = transparencyPct / 100;
      if (blend <= 0.001) return out;

      const map = getCanvasTextureMap(textureId);
      const refDim = Math.max(64, Math.min(w, h));
      const tileW = tileMode === 'stretch' ? Math.max(1, w) : Math.max(24, refDim * 0.56);
      const tileH = tileMode === 'stretch' ? Math.max(1, h) : Math.max(24, refDim * 0.56);
      const invTileW = CANVAS_LUT_SIZE / tileW;
      const invTileH = CANVAS_LUT_SIZE / tileH;
      const shiftX = (xOffsetPct / 100) * CANVAS_LUT_SIZE;
      const shiftY = (yOffsetPct / 100) * CANVAS_LUT_SIZE;
      const altShift = (offsetPct / 100) * CANVAS_LUT_SIZE;

      // CorelDRAW-style directional weave relief driven by Emboss (0..200)
      const embossAmt = embossPct / 100;
      const lx = -0.54;
      const ly = -0.54;
      const lz = 0.65;
      const bumpScale = embossAmt * 2.15;

      for (let y = 0; y < h; y++) {
        const rowOff = y * w;
        const rowTileIdx = Math.floor(y / tileH);
        const rowAltShiftX = tileMode === 'rows' && (rowTileIdx & 1) !== 0 ? altShift : 0;
        const wyBase = y * invTileH + shiftY;

        for (let x = 0; x < w; x++) {
          const idx = rowOff + x;
          const p = idx * 4;
          if (orig[p + 3] === 0) continue;

          const colTileIdx = Math.floor(x / tileW);
          const colAltShiftY = tileMode === 'columns' && (colTileIdx & 1) !== 0 ? altShift : 0;

          const wx = x * invTileW + shiftX + rowAltShiftX;
          const wy = wyBase + colAltShiftY;

          // Fast bitwise-wrapped bilinear weave sample (zero pixelation at any resolution)
          const ix0 = Math.floor(wx);
          const iy0 = Math.floor(wy);
          const tx = wx - ix0;
          const ty = wy - iy0;
          const x0 = ix0 & CANVAS_LUT_MASK;
          const x1 = (x0 + 1) & CANVAS_LUT_MASK;
          const y0 = (iy0 & CANVAS_LUT_MASK) * CANVAS_LUT_SIZE;
          const y1 = ((iy0 + 1) & CANVAS_LUT_MASK) * CANVAS_LUT_SIZE;

          const v00 = map[y0 + x0];
          const v01 = map[y0 + x1];
          const v10 = map[y1 + x0];
          const v11 = map[y1 + x1];
          const hC = v00 + (v01 - v00) * tx + (v10 + (v11 - v10) * tx - (v00 + (v01 - v00) * tx)) * ty;

          let relLight = 0;
          if (embossAmt > 0.001) {
            const x2 = (x1 + 1) & CANVAS_LUT_MASK;
            const hR =
              map[y0 + x1] +
              (map[y0 + x2] - map[y0 + x1]) * tx +
              (map[y1 + x1] + (map[y1 + x2] - map[y1 + x1]) * tx - (map[y0 + x1] + (map[y0 + x2] - map[y0 + x1]) * tx)) * ty;
            const y2 = ((iy0 + 2) & CANVAS_LUT_MASK) * CANVAS_LUT_SIZE;
            const hD =
              map[y1 + x0] +
              (map[y1 + x1] - map[y1 + x0]) * tx +
              (map[y2 + x0] + (map[y2 + x1] - map[y2 + x0]) * tx - (map[y1 + x0] + (map[y1 + x1] - map[y1 + x0]) * tx)) * ty;

            const nx = (hC - hR) * bumpScale;
            const ny = (hC - hD) * bumpScale;
            const nLen = Math.hypot(nx, ny, 1.0) || 1;
            const ndotl = clamp((nx * lx + ny * ly + lz) / nLen, 0, 1);
            relLight = (ndotl - lz) * 0.72;
          }

          // Preserve vibrant object color while carving crisp woven threads & dark crevices
          const tone = 0.72 + hC * 0.56;
          const shade = clamp(tone + relLight, 0.42, 1.34);
          const hi = relLight > 0.1 ? (relLight - 0.1) * 26 : 0;

          const tr = clamp255(orig[p] * shade + hi);
          const tg = clamp255(orig[p + 1] * shade + hi);
          const tb = clamp255(orig[p + 2] * shade + hi);

          data[p] = clamp255(orig[p] + (tr - orig[p]) * blend);
          data[p + 1] = clamp255(orig[p + 1] + (tg - orig[p + 1]) * blend);
          data[p + 2] = clamp255(orig[p + 2] + (tb - orig[p + 2]) * blend);
        }
      }
      ctx.putImageData(img, 0, 0);
      return out;
    }

    case 'cobblestone': {
      const roughnessPct = clamp(Number(params.roughness ?? 10), 0, 100);
      const sizeRaw = clamp(Number(params.size ?? 20), 5, 100);
      const groutRaw = clamp(Number(params.groutWidth ?? 10), 1, 50);
      const lightDeg = Number(params.lightDirection ?? 315);
      const useWarp = Boolean(params.warp);

      // Scale cell size, grout width & grain proportionally so 560px preview matches 1200–2048px Apply identically
      const refDim = Math.max(64, Math.min(w, h));
      const u = refDim / 360;
      const cellSize = Math.max(16, (28 + sizeRaw * 2.4) * u);
      const invCell = 1 / cellSize;
      const gw = Math.max(1.6, groutRaw * 0.72 * u);
      const hg = gw * 0.5;
      const bevelW = Math.max(1.6 * u, Math.min(gw * 0.48, 3.8 * u));
      const roughAmp = roughnessPct / 100;

      // CorelDRAW CCW Light Direction: 315° lights top-left stone bevels, shades bottom-right bevels
      const rad = (lightDeg * Math.PI) / 180;
      const lx = -Math.cos(rad) * 0.76;
      const ly = Math.sin(rad) * 0.76;
      const lz = 0.65;

      // Precompute jittered Voronoi feature points on a padded grid (fast zero-alloc lookups)
      const gridW = Math.ceil(w * invCell) + 4;
      const gridH = Math.ceil(h * invCell) + 4;
      const ptsX = new Float32Array(gridW * gridH);
      const ptsY = new Float32Array(gridW * gridH);
      const cellTone = new Float32Array(gridW * gridH);
      const jitter = 0.84;
      for (let gy = 0; gy < gridH; gy++) {
        const gRow = gy * gridW;
        for (let gx = 0; gx < gridW; gx++) {
          const idx = gRow + gx;
          ptsX[idx] = (gx - 1.5 + 0.5 + (hash2D(gx, gy, 31) - 0.5) * jitter) * cellSize;
          ptsY[idx] = (gy - 1.5 + 0.5 + (hash2D(gx, gy, 67) - 0.5) * jitter) * cellSize;
          cellTone[idx] = (hash2D(gx, gy, 113) - 0.5) * 0.055;
        }
      }

      // Fast seamless 256×256 fine stone/sand grain LUT (bilinearly sampled = zero pixelation)
      const lutSize = 256;
      const lutMask = lutSize - 1;
      const grainLut = new Float32Array(lutSize * lutSize);
      if (roughAmp > 0.001) {
        for (let gy = 0; gy < lutSize; gy++) {
          const rOff = gy * lutSize;
          for (let gx = 0; gx < lutSize; gx++) {
            const p1 = hash2D(gx & lutMask, gy & lutMask, 19) - 0.5;
            const p2 = hash2D((gx + 1) & lutMask, gy & lutMask, 19) - 0.5;
            const p3 = hash2D(gx & lutMask, (gy + 1) & lutMask, 19) - 0.5;
            const fine = (p1 * 0.6 + (p2 + p3) * 0.2) * 1.45;
            const med = (fbm((gx / lutSize) * 16, (gy / lutSize) * 16, 43, 2) - 0.5) * 0.55;
            grainLut[rOff + gx] = fine + med;
          }
        }
      }

      const smooth01 = (e0: number, e1: number, x: number) => {
        const t = clamp((x - e0) / Math.max(1e-5, e1 - e0), 0, 1);
        return t * t * (3 - 2 * t);
      };

      const invGrainScale = 1.6 / Math.max(0.25, u);
      const grainBump = (0.35 + roughAmp * 3.4) * (roughAmp > 0 ? 1 : 0);

      for (let y = 0; y < h; y++) {
        const rowOff = y * w;
        const fgy = y * invCell + 1.5;
        const baseGy = Math.floor(fgy);
        const wyBase = y * invGrainScale;
        const iy0 = Math.floor(wyBase);
        const ty = wyBase - iy0;
        const r0 = (iy0 & lutMask) * lutSize;
        const r1 = ((iy0 + 1) & lutMask) * lutSize;
        const r2 = ((iy0 + 2) & lutMask) * lutSize;

        for (let x = 0; x < w; x++) {
          const idx = rowOff + x;
          const p = idx * 4;
          if (orig[p + 3] === 0) continue;

          const fgx = x * invCell + 1.5;
          const baseGx = Math.floor(fgx);

          // Pass 1: find nearest Voronoi site (center of current stone)
          let bestD2 = 1e20;
          let r1x = 0;
          let r1y = 0;
          let bestIdx = 0;

          for (let oy = -1; oy <= 1; oy++) {
            const cgy = baseGy + oy;
            if (cgy < 0 || cgy >= gridH) continue;
            const gRow = cgy * gridW;
            for (let ox = -1; ox <= 1; ox++) {
              const cgx = baseGx + ox;
              if (cgx < 0 || cgx >= gridW) continue;
              const gi = gRow + cgx;
              const dx = ptsX[gi] - x;
              const dy = ptsY[gi] - y;
              const d2 = dx * dx + dy * dy;
              if (d2 < bestD2) {
                bestD2 = d2;
                r1x = dx;
                r1y = dy;
                bestIdx = gi;
              }
            }
          }

          // Pass 2: exact perpendicular Euclidean distance to nearest polygonal bisector (uniform crisp grout!)
          let edgeD = 1e20;
          let eNx = 0;
          let eNy = 0;

          for (let oy = -1; oy <= 1; oy++) {
            const cgy = baseGy + oy;
            if (cgy < 0 || cgy >= gridH) continue;
            const gRow = cgy * gridW;
            for (let ox = -1; ox <= 1; ox++) {
              const cgx = baseGx + ox;
              if (cgx < 0 || cgx >= gridW) continue;
              const gi = gRow + cgx;
              if (gi === bestIdx) continue;
              const r2x = ptsX[gi] - x;
              const r2y = ptsY[gi] - y;
              const bdx = r2x - r1x;
              const bdy = r2y - r1y;
              const bLen = Math.hypot(bdx, bdy);
              if (bLen < 1e-4) continue;
              const bnx = bdx / bLen;
              const bny = bdy / bLen;
              const midX = (r1x + r2x) * 0.5;
              const midY = (r1y + r2y) * 0.5;
              const dist = midX * bnx + midY * bny;
              if (dist < edgeD) {
                edgeD = dist;
                eNx = bnx;
                eNy = bny;
              }
            }
          }

          // Smooth anti-aliased bevel mask (0 = recessed flat grout channel, 1 = raised stone face)
          const faceMask = smooth01(hg, hg + bevelW, edgeD);
          // Subtle raised edge rim along grout wall shoulder matching CorelDRAW
          const bevelSlope =
            edgeD >= hg - bevelW * 0.35 && edgeD <= hg + bevelW
              ? Math.sin(clamp((edgeD - (hg - bevelW * 0.35)) / (bevelW * 1.35), 0, 1) * Math.PI)
              : 0;

          let nx = eNx * bevelSlope * 1.05;
          let ny = eNy * bevelSlope * 1.05;

          // Subtle fine sand-grain micro-relief across stones & grout
          let grainVal = 0;
          if (roughAmp > 0.001) {
            const wx = x * invGrainScale;
            const ix0 = Math.floor(wx);
            const tx = wx - ix0;
            const x0 = ix0 & lutMask;
            const x1 = (x0 + 1) & lutMask;
            const x2 = (x1 + 1) & lutMask;
            const v00 = grainLut[r0 + x0];
            const v01 = grainLut[r0 + x1];
            const v10 = grainLut[r1 + x0];
            const v11 = grainLut[r1 + x1];
            grainVal =
              v00 + (v01 - v00) * tx + (v10 + (v11 - v10) * tx - (v00 + (v01 - v00) * tx)) * ty;
            const v02 = grainLut[r0 + x2];
            const v12 = grainLut[r1 + x2];
            const gR =
              v01 + (v02 - v01) * tx + (v11 + (v12 - v11) * tx - (v01 + (v02 - v01) * tx)) * ty;
            const gD =
              grainLut[r1 + x0] +
              (grainLut[r1 + x1] - grainLut[r1 + x0]) * tx +
              (grainLut[r2 + x0] +
                (grainLut[r2 + x1] - grainLut[r2 + x0]) * tx -
                (grainLut[r1 + x0] + (grainLut[r1 + x1] - grainLut[r1 + x0]) * tx)) *
                ty;
            nx += (grainVal - gR) * grainBump;
            ny += (grainVal - gD) * grainBump;
          }

          // Optional alpha-safe subtle image warp inside each stone cell
          let sr = orig[p];
          let sg = orig[p + 1];
          let sb = orig[p + 2];
          if (useWarp && faceMask > 0.01) {
            const warpStrength = cellSize * 0.08 * faceMask;
            const sx = x + eNx * (1 - clamp(edgeD / Math.max(1, cellSize * 0.4), 0, 1)) * warpStrength + r1x * 0.04;
            const sy = y + eNy * (1 - clamp(edgeD / Math.max(1, cellSize * 0.4), 0, 1)) * warpStrength + r1y * 0.04;
            const sampled = sampleBilinear(orig, w, h, sx, sy, 'clamp');
            const sa = sampled[3] / 255;
            if (sa > 0.35) {
              const blendA = clamp((sa - 0.35) / 0.6, 0, 1);
              const invA = sa < 0.99 ? 1 / sa : 1;
              sr = orig[p] + (clamp255(sampled[0] * invA) - orig[p]) * blendA;
              sg = orig[p + 1] + (clamp255(sampled[1] * invA) - orig[p + 1]) * blendA;
              sb = orig[p + 2] + (clamp255(sampled[2] * invA) - orig[p + 2]) * blendA;
            }
          }

          // Crisp directional Lambertian lighting aligned with Light direction dial
          const nLen = Math.hypot(nx, ny, 1.0) || 1;
          const ndotl = clamp((nx * lx + ny * ly + lz) / nLen, 0, 1);
          const relLight = (ndotl - lz) * 0.92;

          // Self-colored recessed grout ribbon + delicate per-stone tint + fine grain pitting
          const groutShade = 0.88 + 0.12 * faceMask;
          const pitTone = grainVal * (0.03 + roughAmp * 0.22);
          const shade = clamp(groutShade + relLight + pitTone + cellTone[bestIdx] * faceMask, 0.46, 1.28);

          // Crisp subtle specular edge lift matching CorelDRAW pink cobblestone screenshot
          const hi = relLight > 0.08 ? (relLight - 0.08) * 44 : 0;

          data[p] = clamp255(sr * shade + hi);
          data[p + 1] = clamp255(sg * shade + hi * 0.94);
          data[p + 2] = clamp255(sb * shade + hi * 0.92);
        }
      }
      ctx.putImageData(img, 0, 0);
      return out;
    }

    case 'elephant_skin': {
      const age = clamp(Number(params.age ?? 20), 1, 100);
      const seed = Math.max(1, Math.round(Number(params.seed ?? 1)));
      const [cr, cg, cb] = hexToRgb(String(params.color || '#000000'));

      const ageNorm = age / 100;
      // Scale wrinkle pattern proportionally so 560px live preview matches 1200–2048px Apply identically
      const refDim = Math.max(64, Math.min(w, h));
      const invU = 380 / refDim;

      // Seed offsets make Randomize deterministically generate fresh organic swirl layouts
      const sx1 = (hash2D(seed, 1, 13) - 0.5) * 40;
      const sy1 = (hash2D(seed, 2, 29) - 0.5) * 40;
      const sx2 = (hash2D(seed, 3, 53) - 0.5) * 40;
      const sy2 = (hash2D(seed, 4, 71) - 0.5) * 40;
      const baseSeed = 101 + (seed * 37) % 997;

      // Build crisp swirled crease heightmap matching CorelDRAW's curled elephant hide folds
      const hm = new Float32Array(w * h);
      const warpAmp = 1.65 + ageNorm * 2.15;
      const swirlScale = 0.0115;
      const creaseScale = 0.022 + ageNorm * 0.008;

      for (let y = 0; y < h; y++) {
        const ny = y * invU;
        const rowOff = y * w;
        for (let x = 0; x < w; x++) {
          const nx = x * invU;

          // Two-stage swirl/curl domain warp forms the signature spiral-clustered wrinkles
          const wx0 = valueNoise(nx * swirlScale + sx1, ny * swirlScale + sy1, baseSeed) - 0.5;
          const wy0 = valueNoise(nx * swirlScale + sx2 + 7.3, ny * swirlScale + sy2 + 11.1, baseSeed + 17) - 0.5;
          const angle = (wx0 + wy0) * Math.PI * (2.6 + ageNorm * 1.4);
          const ca = Math.cos(angle);
          const sa = Math.sin(angle);
          const swirlX = nx + (ca * wx0 - sa * wy0) * 68 * warpAmp;
          const swirlY = ny + (sa * wx0 + ca * wy0) * 68 * warpAmp;

          // Primary curling engraved folds (sharp narrow valleys, smooth hide plateaus)
          const n1 = valueNoise(swirlX * creaseScale + sx1, swirlY * creaseScale + sy1, baseSeed + 31);
          const n2 = valueNoise(swirlX * creaseScale * 1.85 + sx2, swirlY * creaseScale * 1.85 + sy2, baseSeed + 61);
          const r1 = 1 - Math.abs(n1 * 2 - 1);
          const r2 = 1 - Math.abs(n2 * 2 - 1);

          // Crisp narrow ridge creases via high exponent (looks carved like leather skin)
          const mainCrease = Math.pow(r1, 5.5);
          const subCrease = Math.pow(r2, 4.8) * (0.45 + ageNorm * 0.5);

          // Secondary intersecting fine crackle lines that grow denser with Age
          const fineN = valueNoise((nx + wy0 * 44) * 0.055 + sx2, (ny - wx0 * 44) * 0.055 + sy1, baseSeed + 97);
          const fineCrease = Math.pow(1 - Math.abs(fineN * 2 - 1), 6.2) * (0.28 + ageNorm * 0.58);

          // Local hide aging density modulation (creates natural dense wrinkle clusters & smoother patches)
          const cluster = 0.48 + 0.72 * valueNoise(nx * 0.0085 + sx1, ny * 0.0085 + sy2, baseSeed + 131);

          // Subtle pebbled skin bump on flat islands
          const pebble = (valueNoise(nx * 0.14 + sx1, ny * 0.14 + sy2, baseSeed + 173) - 0.5) * 0.12;

          const groove = clamp((mainCrease * 0.92 + subCrease * 0.62 + fineCrease * 0.48) * cluster, 0, 1.35);
          hm[rowOff + x] = 1 - groove + pebble;
        }
      }

      // 3D directional emboss lighting + deep Color crevice tint scaled cleanly by Age
      const lx = -0.56;
      const ly = -0.56;
      const lz = 0.61;
      const step = Math.max(1, Math.round(refDim / 480));
      const bumpStrength = 2.4 + ageNorm * 4.4;
      const colorMixMax = 0.36 + ageNorm * 0.52;

      for (let y = 0; y < h; y++) {
        const yU = Math.max(0, y - step);
        const yD = Math.min(h - 1, y + step);
        const rowOff = y * w;
        for (let x = 0; x < w; x++) {
          const idx = rowOff + x;
          const p = idx * 4;
          if (orig[p + 3] === 0) continue;

          const xL = Math.max(0, x - step);
          const xR = Math.min(w - 1, x + step);
          const hL = hm[rowOff + xL];
          const hR = hm[rowOff + xR];
          const hU = hm[yU * w + x];
          const hD = hm[yD * w + x];

          const nx = (hL - hR) * bumpStrength;
          const ny = (hU - hD) * bumpStrength;
          const nLen = Math.hypot(nx, ny, 1.0) || 1;
          const ndotl = clamp((nx * lx + ny * ly + lz) / nLen, 0, 1);
          const relLight = (ndotl - lz) * (0.68 + ageNorm * 0.48);

          // Blend deep engraved valleys toward user's chosen Color (default black)
          const depth = clamp((0.88 - hm[idx]) * 1.45, 0, 1);
          const tintAmt = depth * depth * colorMixMax;

          const shade = clamp(1 + relLight - depth * (0.08 + ageNorm * 0.14), 0.52, 1.24);
          const hi = relLight > 0.08 ? (relLight - 0.08) * 32 : 0;

          const lr = clamp255(orig[p] * shade + hi);
          const lg = clamp255(orig[p + 1] * shade + hi * 0.96);
          const lb = clamp255(orig[p + 2] * shade + hi * 0.92);

          data[p] = clamp255(lr + (cr - lr) * tintAmt);
          data[p + 1] = clamp255(lg + (cg - lg) * tintAmt);
          data[p + 2] = clamp255(lb + (cb - lb) * tintAmt);
        }
      }
      ctx.putImageData(img, 0, 0);
      return out;
    }

    case 'plaster_wall': {
      const detailPct = clamp(Number(params.detail ?? 50), 1, 100);
      const brightnessPct = clamp(Number(params.brightness ?? 50), 0, 100);
      const seed = Math.max(1, Math.round(Number(params.seed ?? 1)));

      const detailNorm = detailPct / 100;
      const brightDelta = ((brightnessPct - 50) / 50) * 0.42;
      const refDim = Math.max(64, Math.min(w, h));
      const u = refDim / 360;

      // Build seamless 256×256 organic troweled stucco height LUT seeded deterministically by Randomize
      const lutSize = 256;
      const lutMask = lutSize - 1;
      const baseSeed = 73 + ((seed * 53) % 991);
      const plasterLut = new Float32Array(lutSize * lutSize);

      const periodic = (ux: number, uy: number, freq: number, sd: number) => {
        const fx = ux * freq;
        const fy = uy * freq;
        const x0 = ((Math.floor(fx) % freq) + freq) % freq;
        const y0 = ((Math.floor(fy) % freq) + freq) % freq;
        const x1 = (x0 + 1) % freq;
        const y1 = (y0 + 1) % freq;
        const tx = fx - Math.floor(fx);
        const ty = fy - Math.floor(fy);
        const sx = tx * tx * (3 - 2 * tx);
        const sy = ty * ty * (3 - 2 * ty);
        const n00 = hash2D(x0, y0, sd);
        const n10 = hash2D(x1, y0, sd);
        const n01 = hash2D(x0, y1, sd);
        const n11 = hash2D(x1, y1, sd);
        return (n00 + (n10 - n00) * sx) + ((n01 + (n11 - n01) * sx) - (n00 + (n10 - n00) * sx)) * sy;
      };

      for (let gy = 0; gy < lutSize; gy++) {
        const vy = gy / lutSize;
        const rOff = gy * lutSize;
        for (let gx = 0; gx < lutSize; gx++) {
          const vx = gx / lutSize;
          // Gentle domain warp produces hand-troweled overlapping stucco streaks
          const wx = (periodic(vx, vy, 12, baseSeed) - 0.5) * 0.08;
          const wy = (periodic(vx, vy, 12, baseSeed + 19) - 0.5) * 0.08;
          const sx = vx + wx;
          const sy = vy + wy;

          const broad = periodic(sx, sy, 14, baseSeed + 37);
          const med = periodic(sx + 0.13, sy - 0.09, 28, baseSeed + 61);
          const fine = periodic(vx * 0.92 + vy * 0.38, vy * 0.92 - vx * 0.38, 56, baseSeed + 89);
          const micro = periodic(vx, vy, 96, baseSeed + 127);

          plasterLut[rOff + gx] =
            broad * 0.32 +
            med * 0.32 +
            fine * (0.18 + detailNorm * 0.22) +
            micro * (0.06 + detailNorm * 0.16);
        }
      }

      // World-space scale matched to screenshot stucco density (identical on 560px preview & 1200–2048px Apply)
      const invScale = 1.05 / Math.max(0.25, u);
      const offX = (hash2D(seed, 1, 17) * 190);
      const offY = (hash2D(seed, 2, 41) * 190);

      // Soft warm directional stucco lighting (top-left light creates glowing crests & gentle amber valleys)
      const lx = -0.58;
      const ly = -0.58;
      const lz = 0.57;
      const bumpScale = 1.85 + detailNorm * 3.1;

      for (let y = 0; y < h; y++) {
        const rowOff = y * w;
        const wy = y * invScale + offY;
        const iy0 = Math.floor(wy);
        const ty = wy - iy0;
        const y0 = (iy0 & lutMask) * lutSize;
        const y1 = ((iy0 + 1) & lutMask) * lutSize;
        const y2 = ((iy0 + 2) & lutMask) * lutSize;

        for (let x = 0; x < w; x++) {
          const idx = rowOff + x;
          const p = idx * 4;
          if (orig[p + 3] === 0) continue;

          const wx = x * invScale + offX;
          const ix0 = Math.floor(wx);
          const tx = wx - ix0;
          const x0 = ix0 & lutMask;
          const x1 = (x0 + 1) & lutMask;
          const x2 = (x1 + 1) & lutMask;

          const v00 = plasterLut[y0 + x0];
          const v01 = plasterLut[y0 + x1];
          const v10 = plasterLut[y1 + x0];
          const v11 = plasterLut[y1 + x1];
          const hC = v00 + (v01 - v00) * tx + (v10 + (v11 - v10) * tx - (v00 + (v01 - v00) * tx)) * ty;

          const v02 = plasterLut[y0 + x2];
          const v12 = plasterLut[y1 + x2];
          const hR = v01 + (v02 - v01) * tx + (v11 + (v12 - v11) * tx - (v01 + (v02 - v01) * tx)) * ty;

          const hD =
            plasterLut[y1 + x0] +
            (plasterLut[y1 + x1] - plasterLut[y1 + x0]) * tx +
            (plasterLut[y2 + x0] + (plasterLut[y2 + x1] - plasterLut[y2 + x0]) * tx -
              (plasterLut[y1 + x0] + (plasterLut[y1 + x1] - plasterLut[y1 + x0]) * tx)) * ty;

          const nx = (hC - hR) * bumpScale;
          const ny = (hC - hD) * bumpScale;
          const nLen = Math.hypot(nx, ny, 1.0) || 1;
          const ndotl = clamp((nx * lx + ny * ly + lz) / nLen, 0, 1);
          const relLight = (ndotl - lz) * (0.62 + detailNorm * 0.42);

          // Combine warm crest variation + directional bump + Brightness slider (50 = natural screenshot look)
          const grainTone = (hC - 0.5) * (0.24 + detailNorm * 0.2);
          const shade = clamp(1.0 + brightDelta + grainTone + relLight, 0.48, 1.38);

          // Subtle warm plaster crest highlight matches sunlit orange stucco screenshot
          const hi = relLight > 0.06 ? (relLight - 0.06) * (46 + detailNorm * 38) : 0;

          data[p] = clamp255(orig[p] * shade + hi);
          data[p + 1] = clamp255(orig[p + 1] * shade + hi * 0.96);
          data[p + 2] = clamp255(orig[p + 2] * shade + hi * 0.88);
        }
      }
      ctx.putImageData(img, 0, 0);
      return out;
    }

    case 'stone': {
      const roughPct = clamp(Number(params.roughness ?? 100), 0, 100);
      const detailPct = clamp(Number(params.detail ?? 100), 0, 100);
      const lightDeg = Number(params.lightDirection ?? 315);
      const invert = Boolean(params.invert ?? false);

      const roughAmt = roughPct / 100;
      const detailAmt = detailPct / 100;
      const refDim = Math.max(64, Math.min(w, h));
      const u = refDim / 360;

      // CorelDRAW CCW Light Direction (315° lights top-left slopes, shades bottom-right crevices)
      const rad = (lightDeg * Math.PI) / 180;
      const lx = -Math.cos(rad) * 0.78;
      const ly = Math.sin(rad) * 0.78;
      const lz = 0.62;

      // Fast seamless 256×256 multi-octave chipped stone/sandstone LUT (bilinearly sampled = zero pixelation)
      const lutSize = 256;
      const lutMask = lutSize - 1;
      const periodicStone = (ux: number, uy: number, freq: number, sd: number) => {
        const fx = ux * freq;
        const fy = uy * freq;
        const x0 = ((Math.floor(fx) % freq) + freq) % freq;
        const y0 = ((Math.floor(fy) % freq) + freq) % freq;
        const x1 = (x0 + 1) % freq;
        const y1 = (y0 + 1) % freq;
        const tx = fx - Math.floor(fx);
        const ty = fy - Math.floor(fy);
        const sx = tx * tx * (3 - 2 * tx);
        const sy = ty * ty * (3 - 2 * ty);
        const n00 = hash2D(x0, y0, sd);
        const n10 = hash2D(x1, y0, sd);
        const n01 = hash2D(x0, y1, sd);
        const n11 = hash2D(x1, y1, sd);
        return (n00 + (n10 - n00) * sx) + ((n01 + (n11 - n01) * sx) - (n00 + (n10 - n00) * sx)) * sy;
      };

      // Blend base macro/mid stone beds with fine granular grit scaled by Detail
      const stoneLut = new Float32Array(lutSize * lutSize);
      const midWeight = 0.34 + (1 - detailAmt) * 0.22;
      const fineWeight = 0.14 + detailAmt * 0.34;
      const microWeight = detailAmt * 0.26;
      const normFactor = 0.22 + midWeight + fineWeight + microWeight;

      for (let gy = 0; gy < lutSize; gy++) {
        const vy = gy / lutSize;
        const rOff = gy * lutSize;
        for (let gx = 0; gx < lutSize; gx++) {
          const vx = gx / lutSize;
          // Mild domain warp breaks up grid alignment for natural crushed-stone clusters
          const wx = (periodicStone(vx, vy, 16, 41) - 0.5) * 0.045;
          const wy = (periodicStone(vx, vy, 16, 79) - 0.5) * 0.045;
          const sx = vx + wx;
          const sy = vy + wy;

          const macro = periodicStone(sx, sy, 20, 113);
          const mid = periodicStone(sx + 0.17, sy - 0.11, 44, 151);
          // Slight angular ridge sharpness creates chiselled sandstone dimples
          const fineRaw = periodicStone(vx * 0.88 + vy * 0.47, vy * 0.88 - vx * 0.47, 88, 197);
          const fine = Math.pow(fineRaw, 0.82);
          const micro = periodicStone(vx + 0.31, vy + 0.23, 144, 241);

          let hVal = (macro * 0.22 + mid * midWeight + fine * fineWeight + micro * microWeight) / normFactor;
          // Sharpen slightly around mid-tone for crisp tactile stone pitting
          hVal = clamp(0.5 + (hVal - 0.5) * (1.15 + detailAmt * 0.38), 0, 1);
          stoneLut[rOff + gx] = invert ? 1 - hVal : hVal;
        }
      }

      // World-space scale matched to screenshot grain density (identical across 560px preview & 1200–2048px Apply)
      const invScale = (1.18 - detailAmt * 0.16) / Math.max(0.25, u);
      const bumpScale = roughAmt * (2.6 + detailAmt * 4.4);
      const reliefContrast = roughAmt * (0.68 + detailAmt * 0.36);

      const sampleLut = (wx: number, wy: number) => {
        const ix0 = Math.floor(wx);
        const iy0 = Math.floor(wy);
        const tx = wx - ix0;
        const ty = wy - iy0;
        const x0 = ix0 & lutMask;
        const x1 = (x0 + 1) & lutMask;
        const y0 = (iy0 & lutMask) * lutSize;
        const y1 = ((iy0 + 1) & lutMask) * lutSize;
        const v00 = stoneLut[y0 + x0];
        const v01 = stoneLut[y0 + x1];
        const v10 = stoneLut[y1 + x0];
        const v11 = stoneLut[y1 + x1];
        const top = v00 + (v01 - v00) * tx;
        const bot = v10 + (v11 - v10) * tx;
        return top + (bot - top) * ty;
      };

      for (let y = 0; y < h; y++) {
        const rowOff = y * w;
        const wy = y * invScale;
        const wyD = wy + 1.0;

        for (let x = 0; x < w; x++) {
          const idx = rowOff + x;
          const p = idx * 4;
          if (orig[p + 3] === 0) continue;

          if (roughAmt <= 0.001) {
            data[p] = orig[p];
            data[p + 1] = orig[p + 1];
            data[p + 2] = orig[p + 2];
            continue;
          }

          const wx = x * invScale;
          const hC = sampleLut(wx, wy);
          const hR = sampleLut(wx + 1.0, wy);
          const hD = sampleLut(wx, wyD);

          const nx = (hC - hR) * bumpScale;
          const ny = (hC - hD) * bumpScale;
          const nLen = Math.hypot(nx, ny, 1.0) || 1;
          const ndotl = clamp((nx * lx + ny * ly + lz) / nLen, 0, 1);

          // Combine directional bump lighting + subtle stone crevice darkening (preserves original hue)
          const relLight = (ndotl - lz) * reliefContrast;
          const crevice = (hC - 0.5) * roughAmt * (0.24 + detailAmt * 0.16);
          const shade = clamp(1.0 + relLight + crevice, 0.44, 1.32);

          // Crisp micro-facet highlight on sunlit stone peaks
          const hi = relLight > 0.08 ? (relLight - 0.08) * roughAmt * (26 + detailAmt * 28) : 0;

          data[p] = clamp255(orig[p] * shade + hi);
          data[p + 1] = clamp255(orig[p + 1] * shade + hi * 0.94);
          data[p + 2] = clamp255(orig[p + 2] * shade + hi * 0.86);
        }
      }
      ctx.putImageData(img, 0, 0);
      return out;
    }

    case 'underpainting': {
      const amount = clamp(Number(params.amount ?? 10), 0, 20);
      const brightnessPct = clamp(Number(params.brightness ?? 50), 0, 100);

      const amtNorm = amount / 10; // 1.0 at default 10, up to 2.0 at 20
      const brightDelta = ((brightnessPct - 50) / 50) * 0.45;
      const refDim = Math.max(64, Math.min(w, h));
      // Tight vertical woven oil-canvas underpainting rib spacing (~28 columns across refDim)
      const cellX = Math.max(4, refDim / 28);
      const cellY = cellX * 0.92;
      const invCellX = (Math.PI * 2) / cellX;
      const invCellY = (Math.PI * 2) / cellY;

      // Subtle directional canvas lighting (top-left light lifts left edge of each vertical woven rib)
      const lx = -0.62;
      const ly = -0.58;
      const lz = 0.53;
      const bumpScale = amtNorm * 1.45;

      // Fast seamless micro tooth LUT so woven threads look painted, never synthetic/plastic
      const lutSize = 256;
      const lutMask = lutSize - 1;
      const toothLut = new Float32Array(lutSize * lutSize);
      for (let gy = 0; gy < lutSize; gy++) {
        const rOff = gy * lutSize;
        for (let gx = 0; gx < lutSize; gx++) {
          toothLut[rOff + gx] = hash2D(gx, gy, 307) - 0.5;
        }
      }
      const grainScale = 280 / refDim;

      const weaveHeight = (px: number, py: number) => {
        const ax = px * invCellX;
        const ay = py * invCellY;
        const colIdx = Math.floor(px / cellX);
        // Alternating half-step stagger between adjacent vertical warp columns creates classic woven rib bead
        const stagger = (colIdx & 1) ? Math.PI : 0;
        const warp = Math.cos(ax); // strong continuous vertical ridges
        const weft = Math.cos(ay + stagger) * (0.48 + 0.34 * warp); // soft interlocking horizontal bumps
        const bevel = Math.cos(ax * 2) * 0.14; // rounded rib crown & subtle groove crease
        const softDiagonal = Math.sin(ax * 0.5 + ay * 0.25) * 0.08; // faint painter's cloth undulation
        return warp * 0.58 + weft * 0.42 + bevel + softDiagonal;
      };

      const stepEps = Math.max(0.5, cellX * 0.08);
      for (let y = 0; y < h; y++) {
        const rowOff = y * w;
        const gy = (Math.floor(y * grainScale) & lutMask) * lutSize;

        for (let x = 0; x < w; x++) {
          const idx = rowOff + x;
          const p = idx * 4;
          if (orig[p + 3] === 0) continue;

          if (amtNorm <= 0.001) {
            const flatShade = clamp(1.0 + brightDelta, 0.35, 1.65);
            data[p] = clamp255(orig[p] * flatShade);
            data[p + 1] = clamp255(orig[p + 1] * flatShade);
            data[p + 2] = clamp255(orig[p + 2] * flatShade);
            continue;
          }

          const hC = weaveHeight(x, y);
          const hR = weaveHeight(x + stepEps, y);
          const hD = weaveHeight(x, y + stepEps);

          const nx = (hC - hR) * bumpScale * 3.1;
          const ny = (hC - hD) * bumpScale * 3.1;
          const nLen = Math.hypot(nx, ny, 1.0) || 1;
          const ndotl = clamp((nx * lx + ny * ly + lz) / nLen, 0, 1);

          const gx = Math.floor(x * grainScale) & lutMask;
          const micro = toothLut[gy + gx] * 0.028 * Math.min(1.4, amtNorm);

          // Combine directional woven bevel shading + gentle rib-groove tonal lift (matches warm amber screenshot)
          const relLight = (ndotl - lz) * (0.28 + 0.14 * Math.min(amtNorm, 1.6)) * Math.min(1.8, amtNorm);
          const ribTone = hC * 0.055 * Math.min(1.6, amtNorm);
          const shade = clamp(1.0 + brightDelta + relLight + ribTone + micro, 0.42, 1.55);

          // Subtle soft warm paint highlight on raised weave crests
          const hi = relLight > 0.04 ? (relLight - 0.04) * 28 * Math.min(1.5, amtNorm) : 0;

          data[p] = clamp255(orig[p] * shade + hi);
          data[p + 1] = clamp255(orig[p + 1] * shade + hi * 0.92);
          data[p + 2] = clamp255(orig[p + 2] * shade + hi * 0.78);
        }
      }
      ctx.putImageData(img, 0, 0);
      return out;
    }

    case 'etching': {
      const { mag } = computeSobel(orig, w, h);
      const rad = ((params.angle ?? 45) * Math.PI) / 180;
      const cs = Math.cos(rad), sn = Math.sin(rad);
      const [ir, ig, ib] = hexToRgb(params.inkColor || '#1e293b');
      const spacing = Math.max(3, Math.round(9 - (params.detail ?? 55) * 0.055));
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const i = y * w + x;
          const p = i * 4;
          if (orig[p + 3] === 0) continue;
          const lum = lumOf(orig[p], orig[p + 1], orig[p + 2]) / 255;
          const u = Math.floor(x * cs + y * sn);
          const ink = mag[i] > 120 || (lum < 0.72 && (Math.abs(u) % spacing === 0)) || (lum < 0.35 && (Math.abs(Math.floor(-x * sn + y * cs)) % spacing === 0));
          data[p] = ink ? ir : 244;
          data[p + 1] = ink ? ig : 239;
          data[p + 2] = ink ? ib : 228;
        }
      }
      ctx.putImageData(img, 0, 0);
      return out;
    }

    case 'plastic': {
      const highlightPct = clamp(Number(params.highlight ?? 59), 0, 100);
      const depthPct = clamp(Number(params.depth ?? 68), 0, 100);
      const smoothPct = clamp(Number(params.smoothness ?? 90), 0, 100);
      const lightDeg = Number(params.lightDirection ?? 173);
      const [lr, lg, lb] = hexToRgb(String(params.lightColor || '#ffffff'));

      const refDim = Math.max(64, Math.min(w, h));
      const hiAmt = highlightPct / 100;
      const depthAmt = depthPct / 100;
      const smoothAmt = smoothPct / 100;

      // Light vector: standard math CCW direction (at 173° light comes from upper-left toward bottom-right)
      const rad = (lightDeg * Math.PI) / 180;
      const lx = Math.cos(rad) * 0.82;
      const ly = -Math.sin(rad) * 0.82;
      const lz = 0.57;

      // Halfway vector for tight glossy plastic specular highlights
      const hx = lx;
      const hy = ly;
      const hz = lz + 1;
      const hLen = Math.hypot(hx, hy, hz) || 1;
      const hnx = hx / hLen;
      const hny = hy / hLen;
      const hnz = hz / hLen;

      // Smooth BOTH luminance and alpha silhouette proportionally so 560px preview === 1200–2048px Apply
      const lumBlurR = Math.max(1, Math.round(smoothAmt * 8 * (refDim / 480)));
      const rimBlurR = Math.max(2, Math.round((3 + smoothAmt * 5) * (refDim / 480)));
      const softLum = boxBlurRGBA(orig, w, h, lumBlurR, 2);
      const softRim = boxBlurRGBA(orig, w, h, rimBlurR, 2);

      // Compute combined heightfield (luminance detail + smooth rounded outer bevel from alpha)
      const hm = new Float32Array(w * h);
      const bevelWeight = 0.6 + depthAmt * 0.85;
      const detailWeight = 0.72 + (1 - smoothAmt) * 0.55;
      for (let i = 0; i < w * h; i++) {
        const p = i * 4;
        const aNorm = softRim[p + 3] / 255;
        // Soft dome curve along outer object edges creates the glossy molded plastic rim
        const edgeDome = Math.sin(clamp(aNorm, 0, 1) * Math.PI * 0.5);
        const lum = lumOf(softLum[p], softLum[p + 1], softLum[p + 2]) / 255;
        hm[i] = edgeDome * bevelWeight * 0.65 + lum * detailWeight * 0.55;
      }

      // Compute tight object bounds so directional glossy sheen sweeps smoothly across flat solid shapes too
      const invW = 1 / Math.max(1, w - 1);
      const invH = 1 / Math.max(1, h - 1);
      const gradStep = Math.max(1, Math.round(refDim / 480));
      const bumpStrength = (1.6 + depthAmt * 6.8) * (0.75 + (1 - smoothAmt) * 0.75);
      const specExp = 10 + smoothAmt * 34;

      // Diagonal light axis projected onto normalized surface coordinates for glossy curved plastic falloff
      const dirLen = Math.hypot(lx, ly) || 1;
      const dx = lx / dirLen;
      const dy = ly / dirLen;

      for (let y = 0; y < h; y++) {
        const yU = Math.max(0, y - gradStep);
        const yD = Math.min(h - 1, y + gradStep);
        const cy = (y * invH - 0.5) * 2;
        const rowOff = y * w;

        for (let x = 0; x < w; x++) {
          const idx = rowOff + x;
          const p = idx * 4;
          if (orig[p + 3] === 0) continue;

          const xL = Math.max(0, x - gradStep);
          const xR = Math.min(w - 1, x + gradStep);
          const cx = (x * invW - 0.5) * 2;

          // Surface normal from smoothed heightfield (outer bevel + interior luminance relief)
          const gx = (hm[rowOff + xL] - hm[rowOff + xR]) * bumpStrength;
          const gy = (hm[yU * w + x] - hm[yD * w + x]) * bumpStrength;

          // Gentle curved sheen tilt so even flat solid-color vector shapes get rich glossy plastic falloff
          const sheenTilt = (0.38 + depthAmt * 0.52);
          const nx = gx + cx * sheenTilt * 0.42;
          const ny = gy + cy * sheenTilt * 0.42;
          const nLen = Math.hypot(nx, ny, 1.0) || 1;
          const unx = nx / nLen;
          const uny = ny / nLen;
          const unz = 1.0 / nLen;

          const ndotl = clamp(unx * lx + uny * ly + unz * lz, 0, 1);
          const ndoth = clamp(unx * hnx + uny * hny + unz * hnz, 0, 1);

          // Glossy directional sweep matching CorelDRAW screenshot (bright lit side -> rich deep shadow side)
          const sweep = clamp((cx * dx + cy * dy) * 0.5 + 0.5, 0, 1);
          const bodyShade =
            (0.24 + (1 - depthAmt) * 0.34) +
            Math.pow(sweep, 1.15) * (0.48 + depthAmt * 0.48) +
            (ndotl - lz) * (0.55 + depthAmt * 0.45);

          // Crisp molded rim specular + broad glossy plastic wrap sheen tinted by Light Color
          const rimFactor = clamp((1 - softRim[p + 3] / 255) * 2.2, 0, 1);
          const tightSpec = Math.pow(ndoth, specExp) * (0.35 + hiAmt * 1.15);
          const rimSpec = rimFactor * Math.max(0, ndotl - 0.15) * (0.28 + hiAmt * 0.72);
          const sheenBand = Math.pow(clamp(1 - Math.abs(sweep - 0.62) * 3.4, 0, 1), 2.2) * hiAmt * 0.12;
          const spec = clamp(tightSpec + rimSpec + sheenBand, 0, 1.15);

          const shade = clamp(bodyShade, 0.18, 1.24);
          const baseR = orig[p] * shade;
          const baseG = orig[p + 1] * shade;
          const baseB = orig[p + 2] * shade;

          // Screen-style highlight blend tinted by user's Light Color
          data[p] = clamp255(baseR + (lr - baseR * 0.35) * spec * 0.78);
          data[p + 1] = clamp255(baseG + (lg - baseG * 0.35) * spec * 0.78);
          data[p + 2] = clamp255(baseB + (lb - baseB * 0.35) * spec * 0.78);
        }
      }
      ctx.putImageData(img, 0, 0);
      return out;
    }

    case 'relief_sculpture': {
      const sm = Math.max(1, Math.round(((params.smooth ?? 30) / 100) * 3 * scale));
      const soft = boxBlurRGBA(orig, w, h, sm, 2);
      const hm = new Float32Array(w * h);
      for (let i = 0; i < w * h; i++) hm[i] = lumOf(soft[i * 4], soft[i * 4 + 1], soft[i * 4 + 2]);
      applyHeightLighting(data, hm, w, h, params.depth ?? 65, params.lightAngle ?? 135, 0.18, 0.65, !params.preserveColor);
      ctx.putImageData(img, 0, 0);
      return out;
    }

    case 'screen_door': {
      const bgMode = String(params.backgroundColor || 'bw');
      const density = clamp(Number(params.meshDensity ?? 40), 1, 100);
      const softnessPct = clamp(Number(params.softness ?? 85), 0, 100);
      const brightnessPct = clamp(Number(params.brightness ?? 100), 0, 100);

      // Scale wire spacing & feathering proportionally so 560px preview === 1200–2048px Apply identically
      const refDim = Math.max(64, Math.min(w, h));
      const wireCount = 8 + density * 0.8; // At default 40 -> 40 organic wires across refDim
      const pitch = refDim / wireCount;
      const invPitch = 1 / pitch;
      const softAmt = softnessPct / 100;
      const brightAmt = brightnessPct / 100;

      // Wire half-width and feathered edge softness match the soft charcoal look at Softness = 85
      const halfWire = Math.max(0.08, 0.145 + softAmt * 0.045);
      const feather = Math.max(0.02, 0.03 + softAmt * 0.24);

      const smooth01 = (e0: number, e1: number, x: number) => {
        const t = clamp((x - e0) / Math.max(1e-5, e1 - e0), 0, 1);
        return t * t * (3 - 2 * t);
      };

      const invU = 380 / refDim;
      // Precompute mild per-wire horizontal/vertical position jitter & base weight
      const maxCols = Math.ceil(w * invPitch) + 4;
      const maxRows = Math.ceil(h * invPitch) + 4;
      const colShift = new Float32Array(maxCols);
      const colWeight = new Float32Array(maxCols);
      const rowShift = new Float32Array(maxRows);
      const rowWeight = new Float32Array(maxRows);
      for (let i = 0; i < maxCols; i++) {
        colShift[i] = (hash2D(i, 1, 23) - 0.5) * 0.18;
        colWeight[i] = 0.55 + hash2D(i, 2, 47) * 0.58;
      }
      for (let j = 0; j < maxRows; j++) {
        rowShift[j] = (hash2D(1, j, 61) - 0.5) * 0.18;
        rowWeight[j] = 0.52 + hash2D(2, j, 89) * 0.56;
      }

      for (let y = 0; y < h; y++) {
        const rowOff = y * w;
        const ny = y * invU;
        const gyBase = y * invPitch;

        for (let x = 0; x < w; x++) {
          const idx = rowOff + x;
          const p = idx * 4;
          if (orig[p + 3] === 0) continue;

          const nx = x * invU;

          // Subtle organic hand-woven wobble so wires look authentic instead of rigid digital grid lines
          const wobbleX = (valueNoise(nx * 0.04, ny * 0.04, 13) - 0.5) * 0.22;
          const wobbleY = (valueNoise(nx * 0.04 + 7.7, ny * 0.04 + 3.1, 29) - 0.5) * 0.22;

          const fx = x * invPitch + wobbleX;
          const fy = gyBase + wobbleY;
          const ci = clamp(Math.floor(fx + 0.5), 0, maxCols - 1);
          const ri = clamp(Math.floor(fy + 0.5), 0, maxRows - 1);

          // Distance to nearest vertical and horizontal wire centerlines (0 = on wire, 0.5 = open cell center)
          const dx = Math.abs(fx + colShift[ci] - Math.floor(fx + colShift[ci] + 0.5));
          const dy = Math.abs(fy + rowShift[ri] - Math.floor(fy + rowShift[ri] + 0.5));

          // Organic variation in wire darkness/continuity along each strand (matches sketchy charcoal screenshot)
          const breakV = 0.35 + valueNoise(nx * 0.14 + ci * 2.1, ny * 0.075, 71) * 0.9;
          const breakH = 0.35 + valueNoise(nx * 0.075, ny * 0.14 + ri * 2.3, 103) * 0.9;

          const wV = (1 - smooth01(halfWire - feather * 0.45, halfWire + feather, dx)) * colWeight[ci] * breakV;
          const wH = (1 - smooth01(halfWire - feather * 0.45, halfWire + feather, dy)) * rowWeight[ri] * breakH;

          // Blend intersecting wires naturally (darker at overlaps without harsh clipping)
          const wireCov = clamp(Math.max(wV, wH) + Math.min(wV, wH) * 0.32, 0, 1);

          // Subtle fine paper/screen grain inside open openings
          const cellGrain = (valueNoise(nx * 0.32, ny * 0.32, 151) - 0.5) * (0.06 + softAmt * 0.08);
          const darkAmt = clamp(wireCov * (0.76 - (1 - softAmt) * -0.14) - cellGrain * 0.35, 0, 0.92);

          if (bgMode === 'bw') {
            // Black and White mode: crisp charcoal wire mesh over bright white/grayscale background
            const baseLum = lumOf(orig[p], orig[p + 1], orig[p + 2]) / 255;
            // Keep high-value shapes bright like CorelDRAW screenshot while honoring dark source values
            const bgLum = clamp((0.35 + baseLum * 0.65) * brightAmt + cellGrain * 0.5, 0, 1);
            const inkLum = bgLum * (1 - darkAmt) + 0.09 * darkAmt;
            const v = clamp255(inkLum * 255);
            data[p] = v;
            data[p + 1] = v;
            data[p + 2] = v;
          } else {
            // Color mode: preserve object's original colors behind the soft dark woven wire mesh
            const tone = brightAmt;
            const br = orig[p] * tone;
            const bg = orig[p + 1] * tone;
            const bb = orig[p + 2] * tone;
            data[p] = clamp255(br * (1 - darkAmt) + 20 * darkAmt);
            data[p + 1] = clamp255(bg * (1 - darkAmt) + 20 * darkAmt);
            data[p + 2] = clamp255(bb * (1 - darkAmt) + 20 * darkAmt);
          }
        }
      }
      ctx.putImageData(img, 0, 0);
      return out;
    }

    // ========== TRANSFORM ==========
    case 'deinterlace': {
      const start = params.eliminate === 'odd' ? 1 : 0;
      const interp = params.create !== 'duplicate';
      for (let y = start; y < h; y += 2) {
        const up = Math.max(0, y - 1);
        const dn = Math.min(h - 1, y + 1);
        for (let x = 0; x < w; x++) {
          const p = (y * w + x) * 4;
          const pu = (up * w + x) * 4;
          const pd = (dn * w + x) * 4;
          if (interp) {
            data[p] = Math.round((orig[pu] + orig[pd]) * 0.5);
            data[p + 1] = Math.round((orig[pu + 1] + orig[pd + 1]) * 0.5);
            data[p + 2] = Math.round((orig[pu + 2] + orig[pd + 2]) * 0.5);
          } else {
            data[p] = orig[pu];
            data[p + 1] = orig[pu + 1];
            data[p + 2] = orig[pu + 2];
          }
        }
      }
      ctx.putImageData(img, 0, 0);
      return out;
    }

    case 'invert_colors': {
      const amt = (params.amount ?? 100) / 100;
      const ir = params.invertR !== false;
      const ig = params.invertG !== false;
      const ib = params.invertB !== false;
      for (let i = 0; i < data.length; i += 4) {
        if (orig[i + 3] === 0) continue;
        if (ir) data[i] = clamp255(orig[i] + (255 - 2 * orig[i]) * amt);
        if (ig) data[i + 1] = clamp255(orig[i + 1] + (255 - 2 * orig[i + 1]) * amt);
        if (ib) data[i + 2] = clamp255(orig[i + 2] + (255 - 2 * orig[i + 2]) * amt);
      }
      ctx.putImageData(img, 0, 0);
      return out;
    }

    case 'posterize': {
      const lvls = Math.max(2, Math.round(params.levels ?? 4));
      const step = 255 / (lvls - 1);
      const dither = !!params.preserveLum;
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const p = (y * w + x) * 4;
          if (orig[p + 3] === 0) continue;
          const d = dither ? (hash2D(x, y, 71) - 0.5) * (step * 0.45) : 0;
          data[p] = clamp255(Math.round((orig[p] + d) / step) * step);
          data[p + 1] = clamp255(Math.round((orig[p + 1] + d) / step) * step);
          data[p + 2] = clamp255(Math.round((orig[p + 2] + d) / step) * step);
        }
      }
      ctx.putImageData(img, 0, 0);
      return out;
    }

    case 'threshold': {
      const lvl = params.level ?? 128;
      const inv = !!params.invert;
      const [dr, dg, db] = hexToRgb(params.darkColor || '#000000');
      const [lr, lg, lb] = hexToRgb(params.lightColor || '#ffffff');
      for (let i = 0; i < data.length; i += 4) {
        if (orig[i + 3] === 0) continue;
        const lum = lumOf(orig[i], orig[i + 1], orig[i + 2]);
        const hi = inv ? lum < lvl : lum >= lvl;
        data[i] = hi ? lr : dr;
        data[i + 1] = hi ? lg : dg;
        data[i + 2] = hi ? lb : db;
      }
      ctx.putImageData(img, 0, 0);
      return out;
    }

    default:
      return out;
  }
}
