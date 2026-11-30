export type AdjustEffectId =
  | 'auto_adjust'
  | 'levels'
  | 'equalize'
  | 'sample_target'
  | 'tone_curve'
  | 'light'
  | 'color_balance'
  | 'gamma'
  | 'white_balance'
  | 'hsl'
  | 'black_white'
  | 'vibrance'
  | 'selective_color'
  | 'replace_colors'
  | 'desaturate'
  | 'channel_mixer';

export type AdjustChannel = 'master' | 'r' | 'g' | 'b';
export type ToneRange = 'shadows' | 'midtones' | 'highlights';
export type SelectiveBand =
  | 'reds'
  | 'yellows'
  | 'greens'
  | 'cyans'
  | 'blues'
  | 'magentas'
  | 'whites'
  | 'neutrals'
  | 'blacks';

export interface CurvePoint {
  x: number; // 0..255
  y: number; // 0..255
}

export interface LevelsChannelParams {
  inBlack: number;
  inGamma: number;
  inWhite: number;
  outBlack: number;
  outWhite: number;
}

export interface LevelsParams {
  activeChannel: AdjustChannel;
  channels: Record<AdjustChannel, LevelsChannelParams>;
}

export interface EqualizeParams {
  mode: 'luminance' | 'rgb';
  strength: number; // 0..100
}

export interface SampleTargetParams {
  sampleShadow: string;
  sampleMidtone: string;
  sampleHighlight: string;
  targetShadow: string;
  targetMidtone: string;
  targetHighlight: string;
  strength: number; // 0..100
}

export interface ToneCurveParams {
  activeChannel: AdjustChannel;
  channels: Record<AdjustChannel, CurvePoint[]>;
}

export interface LightParams {
  brightness: number; // -100..100
  contrast: number; // -100..100
  intensity: number; // -100..100
  shadows: number; // -100..100
  highlights: number; // -100..100
}

export interface ColorBalanceTriplet {
  cr: number; // -100..100 (Cyan <-> Red)
  mg: number; // -100..100 (Magenta <-> Green)
  yb: number; // -100..100 (Yellow <-> Blue)
}

export interface ColorBalanceParams {
  activeRange: ToneRange;
  preserveLuminance: boolean;
  ranges: Record<ToneRange, ColorBalanceTriplet>;
}

export interface GammaParams {
  linkChannels: boolean;
  gamma: number; // 0.1..5.0
  rGamma: number;
  gGamma: number;
  bGamma: number;
}

export interface WhiteBalanceParams {
  temperature: number; // -100..100 (Cool <-> Warm)
  tint: number; // -100..100 (Green <-> Magenta)
  luminance: number; // -50..50
}

export interface HSLParams {
  hue: number; // -180..180
  saturation: number; // -100..100
  lightness: number; // -100..100
  colorize: boolean;
}

export interface BlackWhiteParams {
  reds: number; // -100..200
  yellows: number;
  greens: number;
  cyans: number;
  blues: number;
  magentas: number;
  tintEnabled: boolean;
  tintHex: string;
}

export interface VibranceParams {
  vibrance: number; // -100..100
  saturation: number; // -100..100
}

export interface SelectiveColorCMYK {
  c: number; // -100..100
  m: number;
  y: number;
  k: number;
}

export interface SelectiveColorParams {
  activeBand: SelectiveBand;
  method: 'relative' | 'absolute';
  bands: Record<SelectiveBand, SelectiveColorCMYK>;
}

export interface ReplaceColorsParams {
  sourceHex: string;
  range: number; // 5..200
  mode: 'hsl' | 'target';
  replaceHue: number; // -180..180
  replaceSat: number; // -100..100
  replaceLight: number; // -100..100
  targetHex: string;
}

export interface ChannelMixRow {
  r: number; // -200..200
  g: number;
  b: number;
  constant: number; // -100..100
}

export interface ChannelMixerParams {
  activeOutput: 'red' | 'green' | 'blue';
  monochrome: boolean;
  red: ChannelMixRow;
  green: ChannelMixRow;
  blue: ChannelMixRow;
  mono: ChannelMixRow;
}

export interface AdjustHistogram {
  lum: Uint32Array;
  r: Uint32Array;
  g: Uint32Array;
  b: Uint32Array;
  maxCount: number;
}

export function clamp255(v: number): number {
  return v < 0 ? 0 : v > 255 ? 255 : Math.round(v);
}

export function clampRange(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

export function parseHexRgb(hex: string): { r: number; g: number; b: number } {
  const clean = (hex || '#000000').replace('#', '').trim();
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean.padEnd(6, '0').slice(0, 6);
  const num = parseInt(full, 16);
  if (Number.isNaN(num)) return { r: 0, g: 0, b: 0 };
  return {
    r: (num >> 16) & 255,
    g: (num >> 8) & 255,
    b: num & 255,
  };
}

export function formatHexRgb(r: number, g: number, b: number): string {
  const toH = (n: number) => clamp255(n).toString(16).padStart(2, '0');
  return `#${toH(r)}${toH(g)}${toH(b)}`;
}

export function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  let h = 0;
  let s = 0;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case rn:
        h = (gn - bn) / d + (gn < bn ? 6 : 0);
        break;
      case gn:
        h = (bn - rn) / d + 2;
        break;
      default:
        h = (rn - gn) / d + 4;
        break;
    }
    h *= 60;
  }
  return [h, s, l];
}

export function hslToRgb(hDeg: number, s: number, l: number): [number, number, number] {
  const h = (((hDeg % 360) + 360) % 360) / 360;
  if (s <= 0) {
    const v = clamp255(l * 255);
    return [v, v, v];
  }
  const hue2rgb = (p: number, q: number, t: number) => {
    let tt = t;
    if (tt < 0) tt += 1;
    if (tt > 1) tt -= 1;
    if (tt < 1 / 6) return p + (q - p) * 6 * tt;
    if (tt < 1 / 2) return q;
    if (tt < 2 / 3) return p + (q - p) * (2 / 3 - tt) * 6;
    return p;
  };
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  return [
    clamp255(hue2rgb(p, q, h + 1 / 3) * 255),
    clamp255(hue2rgb(p, q, h) * 255),
    clamp255(hue2rgb(p, q, h - 1 / 3) * 255),
  ];
}

export function createDefaultLevelsParams(): LevelsParams {
  const def = (): LevelsChannelParams => ({
    inBlack: 0,
    inGamma: 1,
    inWhite: 255,
    outBlack: 0,
    outWhite: 255,
  });
  return {
    activeChannel: 'master',
    channels: { master: def(), r: def(), g: def(), b: def() },
  };
}

export function createDefaultToneCurveParams(): ToneCurveParams {
  const line = (): CurvePoint[] => [
    { x: 0, y: 0 },
    { x: 255, y: 255 },
  ];
  return {
    activeChannel: 'master',
    channels: { master: line(), r: line(), g: line(), b: line() },
  };
}

export function createDefaultLightParams(): LightParams {
  return { brightness: 0, contrast: 0, intensity: 0, shadows: 0, highlights: 0 };
}

export function createDefaultColorBalanceParams(): ColorBalanceParams {
  return {
    activeRange: 'midtones',
    preserveLuminance: true,
    ranges: {
      shadows: { cr: 0, mg: 0, yb: 0 },
      midtones: { cr: 0, mg: 0, yb: 0 },
      highlights: { cr: 0, mg: 0, yb: 0 },
    },
  };
}

export function createDefaultGammaParams(): GammaParams {
  return { linkChannels: true, gamma: 1.0, rGamma: 1.0, gGamma: 1.0, bGamma: 1.0 };
}

export function createDefaultWhiteBalanceParams(): WhiteBalanceParams {
  return { temperature: 0, tint: 0, luminance: 0 };
}

export function createDefaultHSLParams(): HSLParams {
  return { hue: 0, saturation: 0, lightness: 0, colorize: false };
}

export function createDefaultBlackWhiteParams(): BlackWhiteParams {
  return {
    reds: 40,
    yellows: 60,
    greens: 40,
    cyans: 60,
    blues: 20,
    magentas: 80,
    tintEnabled: false,
    tintHex: '#d4a373',
  };
}

export function createDefaultVibranceParams(): VibranceParams {
  return { vibrance: 0, saturation: 0 };
}

export function createDefaultSelectiveColorParams(): SelectiveColorParams {
  const z = (): SelectiveColorCMYK => ({ c: 0, m: 0, y: 0, k: 0 });
  return {
    activeBand: 'reds',
    method: 'relative',
    bands: {
      reds: z(),
      yellows: z(),
      greens: z(),
      cyans: z(),
      blues: z(),
      magentas: z(),
      whites: z(),
      neutrals: z(),
      blacks: z(),
    },
  };
}

export function createDefaultReplaceColorsParams(): ReplaceColorsParams {
  return {
    sourceHex: '#ef4444',
    range: 48,
    mode: 'hsl',
    replaceHue: 120,
    replaceSat: 0,
    replaceLight: 0,
    targetHex: '#3b82f6',
  };
}

export function createDefaultChannelMixerParams(): ChannelMixerParams {
  return {
    activeOutput: 'red',
    monochrome: false,
    red: { r: 100, g: 0, b: 0, constant: 0 },
    green: { r: 0, g: 100, b: 0, constant: 0 },
    blue: { r: 0, g: 0, b: 100, constant: 0 },
    mono: { r: 30, g: 59, b: 11, constant: 0 },
  };
}

export function createDefaultEqualizeParams(): EqualizeParams {
  return { mode: 'luminance', strength: 100 };
}

export function createDefaultSampleTargetParams(): SampleTargetParams {
  return {
    sampleShadow: '#18181b',
    sampleMidtone: '#808080',
    sampleHighlight: '#f4f4f5',
    targetShadow: '#000000',
    targetMidtone: '#808080',
    targetHighlight: '#ffffff',
    strength: 100,
  };
}

export function computeHistogram(srcCanvas: HTMLCanvasElement): AdjustHistogram {
  const lum = new Uint32Array(256);
  const r = new Uint32Array(256);
  const g = new Uint32Array(256);
  const b = new Uint32Array(256);
  const ctx = srcCanvas.getContext('2d');
  if (!ctx) return { lum, r, g, b, maxCount: 1 };
  const img = ctx.getImageData(0, 0, srcCanvas.width, srcCanvas.height);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] < 8) continue;
    const rv = d[i];
    const gv = d[i + 1];
    const bv = d[i + 2];
    const lv = clamp255(0.2126 * rv + 0.7152 * gv + 0.0722 * bv);
    r[rv]++;
    g[gv]++;
    b[bv]++;
    lum[lv]++;
  }
  let maxCount = 1;
  for (let i = 1; i < 255; i++) {
    if (lum[i] > maxCount) maxCount = lum[i];
  }
  return { lum, r, g, b, maxCount };
}

export function evaluateCurveLUT(points: CurvePoint[]): Uint8Array {
  const lut = new Uint8Array(256);
  const sorted = [...points]
    .map((p) => ({ x: clampRange(p.x, 0, 255), y: clampRange(p.y, 0, 255) }))
    .sort((a, b) => a.x - b.x);
  if (sorted.length === 0) {
    for (let i = 0; i < 256; i++) lut[i] = i;
    return lut;
  }
  const n = sorted.length;
  // Catmull-Rom spline clamped to [0..255]
  for (let x = 0; x < 256; x++) {
    if (x <= sorted[0].x) {
      lut[x] = clamp255(sorted[0].y);
      continue;
    }
    if (x >= sorted[n - 1].x) {
      lut[x] = clamp255(sorted[n - 1].y);
      continue;
    }
    let idx = 0;
    for (let i = 0; i < n - 1; i++) {
      if (x >= sorted[i].x && x <= sorted[i + 1].x) {
        idx = i;
        break;
      }
    }
    const p0 = sorted[Math.max(0, idx - 1)];
    const p1 = sorted[idx];
    const p2 = sorted[idx + 1];
    const p3 = sorted[Math.min(n - 1, idx + 2)];
    const span = Math.max(0.0001, p2.x - p1.x);
    const t = (x - p1.x) / span;
    const t2 = t * t;
    const t3 = t2 * t;
    const y =
      0.5 *
      (2 * p1.y +
        (-p0.y + p2.y) * t +
        (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 +
        (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3);
    lut[x] = clamp255(y);
  }
  return lut;
}

function cloneCanvasAndPixels(srcCanvas: HTMLCanvasElement): {
  out: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  imgData: ImageData;
  data: Uint8ClampedArray;
} {
  const w = Math.max(1, srcCanvas.width);
  const h = Math.max(1, srcCanvas.height);
  const out = document.createElement('canvas');
  out.width = w;
  out.height = h;
  const ctx = out.getContext('2d')!;
  ctx.drawImage(srcCanvas, 0, 0);
  const imgData = ctx.getImageData(0, 0, w, h);
  return { out, ctx, imgData, data: imgData.data };
}

export function applyAutoAdjustCanvas(srcCanvas: HTMLCanvasElement): HTMLCanvasElement {
  const { out, ctx, imgData, data } = cloneCanvasAndPixels(srcCanvas);
  const histR = new Uint32Array(256);
  const histG = new Uint32Array(256);
  const histB = new Uint32Array(256);
  let total = 0;
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] < 8) continue;
    histR[data[i]]++;
    histG[data[i + 1]]++;
    histB[data[i + 2]]++;
    total++;
  }
  if (total === 0) return out;
  const findBounds = (hist: Uint32Array): [number, number] => {
    const lowCut = total * 0.005;
    const highCut = total * 0.995;
    let cum = 0;
    let low = 0;
    let high = 255;
    let foundLow = false;
    for (let v = 0; v < 256; v++) {
      cum += hist[v];
      if (!foundLow && cum >= lowCut) {
        low = v;
        foundLow = true;
      }
      if (cum >= highCut) {
        high = v;
        break;
      }
    }
    if (high <= low) return [0, 255];
    return [low, high];
  };
  const [rLo, rHi] = findBounds(histR);
  const [gLo, gHi] = findBounds(histG);
  const [bLo, bHi] = findBounds(histB);

  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] === 0) continue;
    data[i] = clamp255(((data[i] - rLo) / Math.max(1, rHi - rLo)) * 255);
    data[i + 1] = clamp255(((data[i + 1] - gLo) / Math.max(1, gHi - gLo)) * 255);
    data[i + 2] = clamp255(((data[i + 2] - bLo) / Math.max(1, bHi - bLo)) * 255);
  }
  ctx.putImageData(imgData, 0, 0);
  return out;
}

export function applyDesaturateCanvas(srcCanvas: HTMLCanvasElement): HTMLCanvasElement {
  const { out, ctx, imgData, data } = cloneCanvasAndPixels(srcCanvas);
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] === 0) continue;
    const gray = clamp255(0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2]);
    data[i] = gray;
    data[i + 1] = gray;
    data[i + 2] = gray;
  }
  ctx.putImageData(imgData, 0, 0);
  return out;
}

export function applyLevelsCanvas(srcCanvas: HTMLCanvasElement, params: LevelsParams): HTMLCanvasElement {
  const { out, ctx, imgData, data } = cloneCanvasAndPixels(srcCanvas);
  const buildLut = (ch: LevelsChannelParams) => {
    const lut = new Uint8Array(256);
    const inSpan = Math.max(1, ch.inWhite - ch.inBlack);
    const invGamma = 1 / clampRange(ch.inGamma, 0.1, 5.0);
    const outSpan = ch.outWhite - ch.outBlack;
    for (let i = 0; i < 256; i++) {
      const norm = clampRange((i - ch.inBlack) / inSpan, 0, 1);
      const gammaVal = Math.pow(norm, invGamma);
      lut[i] = clamp255(ch.outBlack + gammaVal * outSpan);
    }
    return lut;
  };
  const masterLut = buildLut(params.channels.master);
  const rLut = buildLut(params.channels.r);
  const gLut = buildLut(params.channels.g);
  const bLut = buildLut(params.channels.b);

  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] === 0) continue;
    data[i] = masterLut[rLut[data[i]]];
    data[i + 1] = masterLut[gLut[data[i + 1]]];
    data[i + 2] = masterLut[bLut[data[i + 2]]];
  }
  ctx.putImageData(imgData, 0, 0);
  return out;
}

export function applyEqualizeCanvas(srcCanvas: HTMLCanvasElement, params: EqualizeParams): HTMLCanvasElement {
  const { out, ctx, imgData, data } = cloneCanvasAndPixels(srcCanvas);
  const strength = clampRange(params.strength / 100, 0, 1);
  let total = 0;
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] >= 8) total++;
  }
  if (total === 0) return out;

  const makeCdfLut = (hist: Uint32Array) => {
    const lut = new Uint8Array(256);
    let cum = 0;
    let cdfMin = -1;
    for (let v = 0; v < 256; v++) {
      cum += hist[v];
      if (cdfMin < 0 && cum > 0) cdfMin = cum;
      lut[v] = cum <= 0 ? 0 : clamp255(((cum - cdfMin) / Math.max(1, total - cdfMin)) * 255);
    }
    return lut;
  };

  if (params.mode === 'rgb') {
    const hr = new Uint32Array(256);
    const hg = new Uint32Array(256);
    const hb = new Uint32Array(256);
    for (let i = 0; i < data.length; i += 4) {
      if (data[i + 3] < 8) continue;
      hr[data[i]]++;
      hg[data[i + 1]]++;
      hb[data[i + 2]]++;
    }
    const lr = makeCdfLut(hr);
    const lg = makeCdfLut(hg);
    const lb = makeCdfLut(hb);
    for (let i = 0; i < data.length; i += 4) {
      if (data[i + 3] === 0) continue;
      data[i] = clamp255(data[i] + (lr[data[i]] - data[i]) * strength);
      data[i + 1] = clamp255(data[i + 1] + (lg[data[i + 1]] - data[i + 1]) * strength);
      data[i + 2] = clamp255(data[i + 2] + (lb[data[i + 2]] - data[i + 2]) * strength);
    }
  } else {
    const hl = new Uint32Array(256);
    for (let i = 0; i < data.length; i += 4) {
      if (data[i + 3] < 8) continue;
      const lum = clamp255(0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2]);
      hl[lum]++;
    }
    const ll = makeCdfLut(hl);
    for (let i = 0; i < data.length; i += 4) {
      if (data[i + 3] === 0) continue;
      const lum = clamp255(0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2]);
      const eqLum = ll[lum];
      const ratio = lum > 1 ? eqLum / lum : eqLum > 0 ? 1.5 : 1;
      for (let c = 0; c < 3; c++) {
        const target = clamp255(data[i + c] * ratio);
        data[i + c] = clamp255(data[i + c] + (target - data[i + c]) * strength);
      }
    }
  }
  ctx.putImageData(imgData, 0, 0);
  return out;
}

export function applySampleTargetCanvas(srcCanvas: HTMLCanvasElement, params: SampleTargetParams): HTMLCanvasElement {
  const { out, ctx, imgData, data } = cloneCanvasAndPixels(srcCanvas);
  const sS = parseHexRgb(params.sampleShadow);
  const sM = parseHexRgb(params.sampleMidtone);
  const sH = parseHexRgb(params.sampleHighlight);
  const tS = parseHexRgb(params.targetShadow);
  const tM = parseHexRgb(params.targetMidtone);
  const tH = parseHexRgb(params.targetHighlight);
  const strength = clampRange(params.strength / 100, 0, 1);

  const dS = { r: tS.r - sS.r, g: tS.g - sS.g, b: tS.b - sS.b };
  const dM = { r: tM.r - sM.r, g: tM.g - sM.g, b: tM.b - sM.b };
  const dH = { r: tH.r - sH.r, g: tH.g - sH.g, b: tH.b - sH.b };

  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] === 0) continue;
    const lum = (0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2]) / 255;
    const wS = Math.max(0, 1 - lum * 2);
    const wH = Math.max(0, (lum - 0.5) * 2);
    const wM = Math.max(0, 1 - wS - wH);
    data[i] = clamp255(data[i] + (dS.r * wS + dM.r * wM + dH.r * wH) * strength);
    data[i + 1] = clamp255(data[i + 1] + (dS.g * wS + dM.g * wM + dH.g * wH) * strength);
    data[i + 2] = clamp255(data[i + 2] + (dS.b * wS + dM.b * wM + dH.b * wH) * strength);
  }
  ctx.putImageData(imgData, 0, 0);
  return out;
}

export function applyToneCurveCanvas(srcCanvas: HTMLCanvasElement, params: ToneCurveParams): HTMLCanvasElement {
  const { out, ctx, imgData, data } = cloneCanvasAndPixels(srcCanvas);
  const mLut = evaluateCurveLUT(params.channels.master);
  const rLut = evaluateCurveLUT(params.channels.r);
  const gLut = evaluateCurveLUT(params.channels.g);
  const bLut = evaluateCurveLUT(params.channels.b);
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] === 0) continue;
    data[i] = mLut[rLut[data[i]]];
    data[i + 1] = mLut[gLut[data[i + 1]]];
    data[i + 2] = mLut[bLut[data[i + 2]]];
  }
  ctx.putImageData(imgData, 0, 0);
  return out;
}

export function applyLightCanvas(srcCanvas: HTMLCanvasElement, params: LightParams): HTMLCanvasElement {
  const { out, ctx, imgData, data } = cloneCanvasAndPixels(srcCanvas);
  const brightShift = (params.brightness / 100) * 128;
  const cVal = clampRange(params.contrast, -100, 100) * 2.55;
  const cFactor = (259 * (cVal + 255)) / (255 * (259 - cVal));
  const intFactor = 1 + (params.intensity / 100) * 0.8;
  const shAmt = (params.shadows / 100) * 85;
  const hiAmt = (params.highlights / 100) * 85;

  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] === 0) continue;
    const lum = (0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2]) / 255;
    const shWeight = Math.pow(1 - lum, 2);
    const hiWeight = Math.pow(lum, 2);
    const toneShift = shAmt * shWeight + hiAmt * hiWeight;
    for (let c = 0; c < 3; c++) {
      let v = data[i + c] * intFactor + brightShift + toneShift;
      v = cFactor * (v - 128) + 128;
      data[i + c] = clamp255(v);
    }
  }
  ctx.putImageData(imgData, 0, 0);
  return out;
}

export function applyColorBalanceCanvas(srcCanvas: HTMLCanvasElement, params: ColorBalanceParams): HTMLCanvasElement {
  const { out, ctx, imgData, data } = cloneCanvasAndPixels(srcCanvas);
  const sh = params.ranges.shadows;
  const md = params.ranges.midtones;
  const hi = params.ranges.highlights;

  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] === 0) continue;
    const r0 = data[i];
    const g0 = data[i + 1];
    const b0 = data[i + 2];
    const lum0 = 0.2126 * r0 + 0.7152 * g0 + 0.0722 * b0;
    const l = lum0 / 255;
    const wSh = Math.max(0, 1 - l * 1.85);
    const wHi = Math.max(0, (l - 0.45) * 1.85);
    const wMd = Math.max(0, 1 - Math.abs(l - 0.5) * 1.6);

    const dR = (sh.cr * wSh + md.cr * wMd + hi.cr * wHi) * 0.9;
    const dG = (sh.mg * wSh + md.mg * wMd + hi.mg * wHi) * 0.9;
    const dB = (sh.yb * wSh + md.yb * wMd + hi.yb * wHi) * 0.9;

    let nr = r0 + dR - dG * 0.35 - dB * 0.35;
    let ng = g0 + dG - dR * 0.35 - dB * 0.35;
    let nb = b0 + dB - dR * 0.35 - dG * 0.35;

    if (params.preserveLuminance) {
      const lum1 = 0.2126 * nr + 0.7152 * ng + 0.0722 * nb;
      const diff = lum0 - lum1;
      nr += diff;
      ng += diff;
      nb += diff;
    }

    data[i] = clamp255(nr);
    data[i + 1] = clamp255(ng);
    data[i + 2] = clamp255(nb);
  }
  ctx.putImageData(imgData, 0, 0);
  return out;
}

export function applyGammaCanvas(srcCanvas: HTMLCanvasElement, params: GammaParams): HTMLCanvasElement {
  const { out, ctx, imgData, data } = cloneCanvasAndPixels(srcCanvas);
  const gR = clampRange(params.linkChannels ? params.gamma : params.rGamma, 0.1, 5.0);
  const gG = clampRange(params.linkChannels ? params.gamma : params.gGamma, 0.1, 5.0);
  const gB = clampRange(params.linkChannels ? params.gamma : params.bGamma, 0.1, 5.0);
  const makeLut = (g: number) => {
    const lut = new Uint8Array(256);
    const inv = 1 / g;
    for (let i = 0; i < 256; i++) lut[i] = clamp255(Math.pow(i / 255, inv) * 255);
    return lut;
  };
  const lR = makeLut(gR);
  const lG = makeLut(gG);
  const lB = makeLut(gB);
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] === 0) continue;
    data[i] = lR[data[i]];
    data[i + 1] = lG[data[i + 1]];
    data[i + 2] = lB[data[i + 2]];
  }
  ctx.putImageData(imgData, 0, 0);
  return out;
}

export function pickWhiteBalanceFromRgb(r: number, g: number, b: number): WhiteBalanceParams {
  const avg = (r + g + b) / 3 || 1;
  // Neutralize warmth (R vs B) and tint (G vs avg)
  const temp = clampRange(((b - r) / avg) * 100, -100, 100);
  const tint = clampRange(((avg - g) / avg) * 120, -100, 100);
  return {
    temperature: Math.round(temp),
    tint: Math.round(tint),
    luminance: 0,
  };
}

export function applyWhiteBalanceCanvas(srcCanvas: HTMLCanvasElement, params: WhiteBalanceParams): HTMLCanvasElement {
  const { out, ctx, imgData, data } = cloneCanvasAndPixels(srcCanvas);
  const t = params.temperature / 100;
  const ti = params.tint / 100;
  const lShift = (params.luminance / 100) * 90;
  const rMul = 1 + t * 0.35 + ti * 0.15;
  const gMul = 1 - ti * 0.32;
  const bMul = 1 - t * 0.35 + ti * 0.15;

  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] === 0) continue;
    data[i] = clamp255(data[i] * rMul + lShift);
    data[i + 1] = clamp255(data[i + 1] * gMul + lShift);
    data[i + 2] = clamp255(data[i + 2] * bMul + lShift);
  }
  ctx.putImageData(imgData, 0, 0);
  return out;
}

export function applyHSLCanvas(srcCanvas: HTMLCanvasElement, params: HSLParams): HTMLCanvasElement {
  const { out, ctx, imgData, data } = cloneCanvasAndPixels(srcCanvas);
  const satDelta = params.saturation / 100;
  const lightDelta = params.lightness / 100;

  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] === 0) continue;
    let [h, s, l] = rgbToHsl(data[i], data[i + 1], data[i + 2]);
    if (params.colorize) {
      h = ((params.hue % 360) + 360) % 360;
      s = clampRange((params.saturation + 100) / 200, 0, 1);
    } else {
      h = h + params.hue;
      s = satDelta >= 0 ? s + (1 - s) * satDelta : s * (1 + satDelta);
    }
    l = lightDelta >= 0 ? l + (1 - l) * lightDelta : l * (1 + lightDelta);
    const [nr, ng, nb] = hslToRgb(h, clampRange(s, 0, 1), clampRange(l, 0, 1));
    data[i] = nr;
    data[i + 1] = ng;
    data[i + 2] = nb;
  }
  ctx.putImageData(imgData, 0, 0);
  return out;
}

export function applyBlackWhiteCanvas(srcCanvas: HTMLCanvasElement, params: BlackWhiteParams): HTMLCanvasElement {
  const { out, ctx, imgData, data } = cloneCanvasAndPixels(srcCanvas);
  const tintRgb = parseHexRgb(params.tintHex);
  const [tintH, tintS] = rgbToHsl(tintRgb.r, tintRgb.g, tintRgb.b);

  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] === 0) continue;
    const rn = data[i] / 255;
    const gn = data[i + 1] / 255;
    const bn = data[i + 2] / 255;
    const max = Math.max(rn, gn, bn);
    const min = Math.min(rn, gn, bn);
    const [h] = rgbToHsl(data[i], data[i + 1], data[i + 2]);
    // Interpolate 6 spectral hue weights smoothly
    const sector = (((h % 360) + 360) % 360) / 60; // 0..6
    const weights = [
      params.reds / 100,
      params.yellows / 100,
      params.greens / 100,
      params.cyans / 100,
      params.blues / 100,
      params.magentas / 100,
    ];
    const i0 = Math.floor(sector) % 6;
    const i1 = (i0 + 1) % 6;
    const frac = sector - Math.floor(sector);
    const wHue = weights[i0] * (1 - frac) + weights[i1] * frac;
    const grayNorm = clampRange(min + (max - min) * wHue, 0, 1);

    if (params.tintEnabled) {
      const [tr, tg, tb] = hslToRgb(tintH, Math.min(0.6, tintS * 0.6 + 0.15), grayNorm);
      data[i] = tr;
      data[i + 1] = tg;
      data[i + 2] = tb;
    } else {
      const g = clamp255(grayNorm * 255);
      data[i] = g;
      data[i + 1] = g;
      data[i + 2] = g;
    }
  }
  ctx.putImageData(imgData, 0, 0);
  return out;
}

export function applyVibranceCanvas(srcCanvas: HTMLCanvasElement, params: VibranceParams): HTMLCanvasElement {
  const { out, ctx, imgData, data } = cloneCanvasAndPixels(srcCanvas);
  const vib = params.vibrance / 100;
  const sat = params.saturation / 100;

  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] === 0) continue;
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    const max = Math.max(r, g, b);
    const avg = (r + g + b) / 3;
    const curSat = (max - avg) / 255;
    // Vibrance boosts muted colors more while protecting saturated/skin tones
    const vibBoost = vib * (1 - Math.min(1, curSat * 2.2)) * 1.15;
    const totalAmt = vibBoost + sat;
    if (totalAmt >= 0) {
      data[i] = clamp255(r + (r - avg) * totalAmt);
      data[i + 1] = clamp255(g + (g - avg) * totalAmt);
      data[i + 2] = clamp255(b + (b - avg) * totalAmt);
    } else {
      const k = Math.max(-1, totalAmt);
      data[i] = clamp255(r + (r - avg) * k);
      data[i + 1] = clamp255(g + (g - avg) * k);
      data[i + 2] = clamp255(b + (b - avg) * k);
    }
  }
  ctx.putImageData(imgData, 0, 0);
  return out;
}

export function applySelectiveColorCanvas(srcCanvas: HTMLCanvasElement, params: SelectiveColorParams): HTMLCanvasElement {
  const { out, ctx, imgData, data } = cloneCanvasAndPixels(srcCanvas);
  const bandKeys: SelectiveBand[] = ['reds', 'yellows', 'greens', 'cyans', 'blues', 'magentas', 'whites', 'neutrals', 'blacks'];

  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] === 0) continue;
    const rn = data[i] / 255;
    const gn = data[i + 1] / 255;
    const bn = data[i + 2] / 255;
    const max = Math.max(rn, gn, bn);
    const min = Math.min(rn, gn, bn);
    const chroma = max - min;
    const [h] = rgbToHsl(data[i], data[i + 1], data[i + 2]);

    const hueWeights: Record<SelectiveBand, number> = {
      reds: 0,
      yellows: 0,
      greens: 0,
      cyans: 0,
      blues: 0,
      magentas: 0,
      whites: min > 0.5 ? (min - 0.5) * 2 : 0,
      neutrals: max > 0 && min < 1 ? 1 - Math.abs((max + min) / 2 - 0.5) * 2 : 0,
      blacks: max < 0.5 ? (0.5 - max) * 2 : 0,
    };

    if (chroma > 0.02) {
      const hueBandCenters: Array<[SelectiveBand, number]> = [
        ['reds', 0],
        ['yellows', 60],
        ['greens', 120],
        ['cyans', 180],
        ['blues', 240],
        ['magentas', 300],
      ];
      for (const [bName, center] of hueBandCenters) {
        let dist = Math.abs((((h - center) % 360) + 540) % 360 - 180);
        if (dist < 60) {
          hueWeights[bName] = ((60 - dist) / 60) * chroma;
        }
      }
    }

    let c = 1 - rn;
    let m = 1 - gn;
    let y = 1 - bn;

    for (const bk of bandKeys) {
      const w = hueWeights[bk];
      if (w <= 0.001) continue;
      const adj = params.bands[bk];
      if (!adj || (adj.c === 0 && adj.m === 0 && adj.y === 0 && adj.k === 0)) continue;

      const applyComp = (origVal: number, pct: number) => {
        const delta = pct / 100;
        if (params.method === 'absolute') {
          return clampRange(origVal + delta * w, 0, 1);
        }
        return clampRange(origVal + delta * (delta >= 0 ? 1 - origVal : origVal) * w, 0, 1);
      };

      const kShift = (adj.k / 100) * w;
      c = applyComp(c, adj.c) + kShift * (params.method === 'absolute' ? 1 : 1 - c);
      m = applyComp(m, adj.m) + kShift * (params.method === 'absolute' ? 1 : 1 - m);
      y = applyComp(y, adj.y) + kShift * (params.method === 'absolute' ? 1 : 1 - y);
    }

    data[i] = clamp255((1 - clampRange(c, 0, 1)) * 255);
    data[i + 1] = clamp255((1 - clampRange(m, 0, 1)) * 255);
    data[i + 2] = clamp255((1 - clampRange(y, 0, 1)) * 255);
  }
  ctx.putImageData(imgData, 0, 0);
  return out;
}

export function applyReplaceColorsCanvas(srcCanvas: HTMLCanvasElement, params: ReplaceColorsParams): HTMLCanvasElement {
  const { out, ctx, imgData, data } = cloneCanvasAndPixels(srcCanvas);
  const srcRgb = parseHexRgb(params.sourceHex);
  const tgtRgb = parseHexRgb(params.targetHex);
  const [tgtH, tgtS, tgtL] = rgbToHsl(tgtRgb.r, tgtRgb.g, tgtRgb.b);
  const maxDist = Math.max(8, params.range * 1.9);

  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] === 0) continue;
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    const dist = Math.hypot(r - srcRgb.r, g - srcRgb.g, b - srcRgb.b);
    if (dist >= maxDist) continue;
    const mask = Math.pow(1 - dist / maxDist, 0.75);
    const [h, s, l] = rgbToHsl(r, g, b);
    let nr = r;
    let ng = g;
    let nb = b;
    if (params.mode === 'target') {
      const [tr, tg, tb] = hslToRgb(
        tgtH,
        clampRange(tgtS * 0.8 + s * 0.2, 0, 1),
        clampRange(l * 0.65 + tgtL * 0.35, 0, 1)
      );
      nr = tr;
      ng = tg;
      nb = tb;
    } else {
      const ns = params.replaceSat >= 0 ? s + (1 - s) * (params.replaceSat / 100) : s * (1 + params.replaceSat / 100);
      const nl = params.replaceLight >= 0 ? l + (1 - l) * (params.replaceLight / 100) : l * (1 + params.replaceLight / 100);
      const [tr, tg, tb] = hslToRgb(h + params.replaceHue, clampRange(ns, 0, 1), clampRange(nl, 0, 1));
      nr = tr;
      ng = tg;
      nb = tb;
    }
    data[i] = clamp255(r + (nr - r) * mask);
    data[i + 1] = clamp255(g + (ng - g) * mask);
    data[i + 2] = clamp255(b + (nb - b) * mask);
  }
  ctx.putImageData(imgData, 0, 0);
  return out;
}

export function applyChannelMixerCanvas(srcCanvas: HTMLCanvasElement, params: ChannelMixerParams): HTMLCanvasElement {
  const { out, ctx, imgData, data } = cloneCanvasAndPixels(srcCanvas);
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] === 0) continue;
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    if (params.monochrome) {
      const row = params.mono;
      const v = clamp255(
        (r * row.r + g * row.g + b * row.b) / 100 + (row.constant / 100) * 255
      );
      data[i] = v;
      data[i + 1] = v;
      data[i + 2] = v;
    } else {
      data[i] = clamp255(
        (r * params.red.r + g * params.red.g + b * params.red.b) / 100 +
          (params.red.constant / 100) * 255
      );
      data[i + 1] = clamp255(
        (r * params.green.r + g * params.green.g + b * params.green.b) / 100 +
          (params.green.constant / 100) * 255
      );
      data[i + 2] = clamp255(
        (r * params.blue.r + g * params.blue.g + b * params.blue.b) / 100 +
          (params.blue.constant / 100) * 255
      );
    }
  }
  ctx.putImageData(imgData, 0, 0);
  return out;
}
