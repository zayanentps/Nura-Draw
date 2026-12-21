export type CameraEffectId =
  | 'colorize'
  | 'diffuse'
  | 'photo_filter'
  | 'lens_flare'
  | 'lighting_effects'
  | 'sepia_toning'
  | 'spot_filter'
  | 'time_machine';

export interface ColorizeParams {
  enabled: boolean;
  hue: number; // 0..360
  saturation: number; // 0..100
}

export interface DiffuseParams {
  enabled: boolean;
  level: number; // 0..100
}

export interface PhotoFilterParams {
  enabled: boolean;
  color: string; // hex
  density: number; // 0..100
  preserveLuminosity: boolean;
}

export type LensFlareStyle = 'star' | 'sun';
export type LensFlareCategory = 'General' | 'Cinema' | 'Anamorphic' | 'Golden';

export interface LensFlareParams {
  enabled: boolean;
  centerX: number; // 0..1
  centerY: number; // 0..1
  aspectRatio: number; // 20..200 (%)
  style: LensFlareStyle;
  category: LensFlareCategory;
  size: number; // 1..100
  brightness: number; // 0..100
  falloff: number; // 0..100
  color: string; // hex
}

export type LightSourceType = 'spotlight' | 'directional';

export interface LightSource {
  id: string;
  enabled: boolean;
  type: LightSourceType;
  x: number; // normalized; may be negative or > 1
  y: number; // normalized; may be negative or > 1
  brightness: number; // 0..100
  coneSize: number; // 10..180 degrees
  opacity: number; // 0..100 (ambient/shadow contrast or fill opacity)
  edge: number; // 0..100 (softness of cone edge)
  angle: number; // 0..360 degrees (0 = right, 45 = down-right, 90 = down)
  color: string; // hex
}

export interface LightingEffectsParams {
  enabled: boolean;
  lights: LightSource[];
  activeLightId: string;
}

export interface SepiaToningParams {
  enabled: boolean;
  amount: number; // 0..100
  warmth: number; // -50..50
  fade: number; // 0..100
}

export type SpotFilterMode = 'spotlight' | 'vignette' | 'desaturate' | 'blur';

export interface SpotFilterParams {
  enabled: boolean;
  centerX: number; // 0..1
  centerY: number; // 0..1
  radius: number; // 5..100
  softness: number; // 0..100
  strength: number; // 0..100
  mode: SpotFilterMode;
}

export type TimeMachineEra =
  | 'daguerreotype'
  | 'albumen'
  | 'cyanotype'
  | 'sepia'
  | 'polaroid'
  | 'vintage'
  | 'vhs';

export interface TimeMachineParams {
  enabled: boolean;
  era: TimeMachineEra;
  intensity: number; // 0..100
  grain: number; // 0..100
  vignette: number; // 0..100
}

export interface CameraEffectsState {
  colorize: ColorizeParams;
  diffuse: DiffuseParams;
  photo_filter: PhotoFilterParams;
  lens_flare: LensFlareParams;
  lighting_effects: LightingEffectsParams;
  sepia_toning: SepiaToningParams;
  spot_filter: SpotFilterParams;
  time_machine: TimeMachineParams;
}

export interface CameraPreset<T> {
  name: string;
  values: T;
  builtin?: boolean;
}

export const DEFAULT_COLORIZE_PARAMS: ColorizeParams = {
  enabled: true,
  hue: 77,
  saturation: 27,
};

export const DEFAULT_DIFFUSE_PARAMS: DiffuseParams = {
  enabled: true,
  level: 27,
};

export const DEFAULT_PHOTO_FILTER_PARAMS: PhotoFilterParams = {
  enabled: true,
  color: '#ff0000',
  density: 100,
  preserveLuminosity: false,
};

export const DEFAULT_LENS_FLARE_PARAMS: LensFlareParams = {
  enabled: true,
  centerX: 0.36,
  centerY: 0.28,
  aspectRatio: 100,
  style: 'star',
  category: 'General',
  size: 10,
  brightness: 23,
  falloff: 18,
  color: '#ff0000',
};

export const BUILTIN_LENS_FLARE_PRESETS: CameraPreset<Omit<LensFlareParams, 'enabled'>>[] = [
  {
    name: 'Default',
    builtin: true,
    values: {
      centerX: 0.36,
      centerY: 0.28,
      aspectRatio: 100,
      style: 'star',
      category: 'General',
      size: 10,
      brightness: 23,
      falloff: 18,
      color: '#ff0000',
    },
  },
  {
    name: 'Warm Sun',
    builtin: true,
    values: {
      centerX: 0.25,
      centerY: 0.22,
      aspectRatio: 100,
      style: 'sun',
      category: 'Golden',
      size: 48,
      brightness: 72,
      falloff: 42,
      color: '#ffaa33',
    },
  },
  {
    name: 'Blue Anamorphic',
    builtin: true,
    values: {
      centerX: 0.5,
      centerY: 0.36,
      aspectRatio: 185,
      style: 'star',
      category: 'Anamorphic',
      size: 42,
      brightness: 68,
      falloff: 35,
      color: '#3b82f6',
    },
  },
  {
    name: 'Cinema Burst',
    builtin: true,
    values: {
      centerX: 0.68,
      centerY: 0.24,
      aspectRatio: 120,
      style: 'sun',
      category: 'Cinema',
      size: 55,
      brightness: 80,
      falloff: 48,
      color: '#ffe4b5',
    },
  },
];

export function createLightSource(partial?: Partial<LightSource>): LightSource {
  const id = partial?.id || `light_${Date.now()}_${Math.floor(Math.random() * 10000)}`;
  return {
    id,
    enabled: partial?.enabled ?? true,
    type: partial?.type ?? 'spotlight',
    x: partial?.x ?? 0.074,
    y: partial?.y ?? -0.07,
    brightness: partial?.brightness ?? 100,
    coneSize: partial?.coneSize ?? 90,
    opacity: partial?.opacity ?? 30,
    edge: partial?.edge ?? 67,
    angle: partial?.angle ?? 45,
    color: partial?.color ?? '#ffffff',
  };
}

export const DEFAULT_LIGHTING_EFFECTS_PARAMS: LightingEffectsParams = {
  enabled: true,
  lights: [createLightSource({ id: 'light_1' })],
  activeLightId: 'light_1',
};

export const BUILTIN_LIGHTING_PRESETS: CameraPreset<{ lights: Omit<LightSource, 'id'>[] }>[] = [
  {
    name: 'Default',
    builtin: true,
    values: {
      lights: [
        {
          enabled: true,
          type: 'spotlight',
          x: 0.074,
          y: -0.07,
          brightness: 100,
          coneSize: 90,
          opacity: 30,
          edge: 67,
          angle: 45,
          color: '#ffffff',
        },
      ],
    },
  },
  {
    name: 'Warm Spotlight',
    builtin: true,
    values: {
      lights: [
        {
          enabled: true,
          type: 'spotlight',
          x: 0.15,
          y: -0.05,
          brightness: 95,
          coneSize: 75,
          opacity: 45,
          edge: 55,
          angle: 55,
          color: '#ffd699',
        },
      ],
    },
  },
  {
    name: 'Studio Soft',
    builtin: true,
    values: {
      lights: [
        {
          enabled: true,
          type: 'spotlight',
          x: 0.0,
          y: -0.1,
          brightness: 80,
          coneSize: 120,
          opacity: 20,
          edge: 85,
          angle: 45,
          color: '#f0f7ff',
        },
        {
          enabled: true,
          type: 'directional',
          x: 0.95,
          y: 0.15,
          brightness: 45,
          coneSize: 110,
          opacity: 20,
          edge: 90,
          angle: 155,
          color: '#c7d2fe',
        },
      ],
    },
  },
  {
    name: 'Dramatic Side',
    builtin: true,
    values: {
      lights: [
        {
          enabled: true,
          type: 'directional',
          x: -0.1,
          y: 0.45,
          brightness: 100,
          coneSize: 65,
          opacity: 65,
          edge: 38,
          angle: 8,
          color: '#ffe8cc',
        },
      ],
    },
  },
];

export const DEFAULT_SEPIA_TONING_PARAMS: SepiaToningParams = {
  enabled: true,
  amount: 80,
  warmth: 12,
  fade: 12,
};

export const DEFAULT_SPOT_FILTER_PARAMS: SpotFilterParams = {
  enabled: true,
  centerX: 0.5,
  centerY: 0.5,
  radius: 42,
  softness: 52,
  strength: 72,
  mode: 'spotlight',
};

export const DEFAULT_TIME_MACHINE_PARAMS: TimeMachineParams = {
  enabled: true,
  era: 'vintage',
  intensity: 80,
  grain: 32,
  vignette: 38,
};

export const TIME_MACHINE_ERAS: { id: TimeMachineEra; label: string }[] = [
  { id: 'daguerreotype', label: '1839 Daguerreotype' },
  { id: 'albumen', label: '1888 Albumen Print' },
  { id: 'cyanotype', label: '1910 Cyanotype' },
  { id: 'sepia', label: '1930 Sepia Plate' },
  { id: 'polaroid', label: '1960 Polaroid Fade' },
  { id: 'vintage', label: '1970 Vintage Warm' },
  { id: 'vhs', label: '1980 Cross-Process' },
];

export function createDefaultCameraState(): CameraEffectsState {
  return {
    colorize: { ...DEFAULT_COLORIZE_PARAMS },
    diffuse: { ...DEFAULT_DIFFUSE_PARAMS },
    photo_filter: { ...DEFAULT_PHOTO_FILTER_PARAMS },
    lens_flare: { ...DEFAULT_LENS_FLARE_PARAMS },
    lighting_effects: {
      enabled: DEFAULT_LIGHTING_EFFECTS_PARAMS.enabled,
      lights: [createLightSource({ id: 'light_1' })],
      activeLightId: 'light_1',
    },
    sepia_toning: { ...DEFAULT_SEPIA_TONING_PARAMS },
    spot_filter: { ...DEFAULT_SPOT_FILTER_PARAMS },
    time_machine: { ...DEFAULT_TIME_MACHINE_PARAMS },
  };
}

export function detectCameraEffectId(
  effectName: string,
  category?: string
): CameraEffectId | null {
  const eff = effectName.toLowerCase();
  const cat = (category || '').toLowerCase();
  if (eff.includes('colorize')) return 'colorize';
  if (eff.includes('diffuse') && (cat === 'camera' || !eff.includes('particles'))) return 'diffuse';
  if (eff.includes('photo filter')) return 'photo_filter';
  if (eff.includes('lens flare')) return 'lens_flare';
  if (eff.includes('lighting effects')) return 'lighting_effects';
  if (eff.includes('sepia')) return 'sepia_toning';
  if (eff.includes('spot filter')) return 'spot_filter';
  if (eff.includes('time machine')) return 'time_machine';
  return null;
}

export function isCameraEffectName(effectName: string, category?: string): boolean {
  return detectCameraEffectId(effectName, category) !== null;
}

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function clamp255(v: number): number {
  return v < 0 ? 0 : v > 255 ? 255 : Math.round(v);
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = (hex || '#ffffff').trim().replace(/^#/, '');
  if (clean.length === 3) {
    const r = parseInt(clean[0] + clean[0], 16);
    const g = parseInt(clean[1] + clean[1], 16);
    const b = parseInt(clean[2] + clean[2], 16);
    return [Number.isFinite(r) ? r : 255, Number.isFinite(g) ? g : 255, Number.isFinite(b) ? b : 255];
  }
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return [Number.isFinite(r) ? r : 255, Number.isFinite(g) ? g : 255, Number.isFinite(b) ? b : 255];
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
  const hue2rgb = (t: number) => {
    let tt = t;
    if (tt < 0) tt += 1;
    if (tt > 1) tt -= 1;
    if (tt < 1 / 6) return p + (q - p) * 6 * tt;
    if (tt < 1 / 2) return q;
    if (tt < 2 / 3) return p + (q - p) * (2 / 3 - tt) * 6;
    return p;
  };
  return [
    Math.round(hue2rgb(hn + 1 / 3) * 255),
    Math.round(hue2rgb(hn) * 255),
    Math.round(hue2rgb(hn - 1 / 3) * 255),
  ];
}

function hash2D(x: number, y: number, seed: number): number {
  let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 1442695041);
  n = (n ^ (n >>> 13)) >>> 0;
  n = Math.imul(n, 1274126177) >>> 0;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

function cloneCanvas(src: HTMLCanvasElement): HTMLCanvasElement {
  const out = document.createElement('canvas');
  out.width = Math.max(1, src.width);
  out.height = Math.max(1, src.height);
  const ctx = out.getContext('2d')!;
  ctx.drawImage(src, 0, 0);
  return out;
}

function applyColorize(src: HTMLCanvasElement, params: ColorizeParams): HTMLCanvasElement {
  const out = cloneCanvas(src);
  if (!params.enabled) return out;
  const ctx = out.getContext('2d')!;
  const img = ctx.getImageData(0, 0, out.width, out.height);
  const d = img.data;
  const h = ((params.hue % 360) + 360) % 360;
  const s = clamp(params.saturation / 100, 0, 1);

  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] === 0) continue;
    const r = d[i];
    const g = d[i + 1];
    const b = d[i + 2];
    // Perceptual luminance keeps photo contrast crisp when colorized
    const lum = clamp((0.299 * r + 0.587 * g + 0.114 * b) / 255, 0, 1);
    const [nr, ng, nb] = hslToRgb(h, s, lum);
    d[i] = nr;
    d[i + 1] = ng;
    d[i + 2] = nb;
  }
  ctx.putImageData(img, 0, 0);
  return out;
}

function applyDiffuse(src: HTMLCanvasElement, params: DiffuseParams): HTMLCanvasElement {
  const out = cloneCanvas(src);
  if (!params.enabled || params.level <= 0) return out;
  const w = out.width;
  const h = out.height;
  const ctx = out.getContext('2d')!;
  const srcImg = ctx.getImageData(0, 0, w, h);
  const sData = srcImg.data;
  const outImg = ctx.createImageData(w, h);
  const d = outImg.data;

  // Scale radius proportionally to image dimensions so preview matches full-res export
  const minDim = Math.max(32, Math.min(w, h));
  const scaleFactor = Math.max(0.55, Math.min(3.5, Math.sqrt(minDim / 260)));
  const maxRadius = Math.max(1, Math.round((params.level / 100) * 18 * scaleFactor));

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const idx = (y * w + x) * 4;
      const rx = hash2D(x, y, 17) * 2 - 1;
      const ry = hash2D(x, y, 91) * 2 - 1;
      const sx = clamp(Math.round(x + rx * maxRadius), 0, w - 1);
      const sy = clamp(Math.round(y + ry * maxRadius), 0, h - 1);
      const sIdx = (sy * w + sx) * 4;
      // Preserve alpha when target has opacity, scatter edges naturally on semi-opaque artwork
      if (sData[sIdx + 3] === 0 && sData[idx + 3] === 0) {
        d[idx + 3] = 0;
        continue;
      }
      if (sData[idx + 3] > 0 && sData[sIdx + 3] === 0) {
        // Keep interior pixels colored with their nearest opaque sample if needed
        d[idx] = sData[idx];
        d[idx + 1] = sData[idx + 1];
        d[idx + 2] = sData[idx + 2];
        d[idx + 3] = sData[idx + 3];
      } else {
        d[idx] = sData[sIdx];
        d[idx + 1] = sData[sIdx + 1];
        d[idx + 2] = sData[sIdx + 2];
        d[idx + 3] = sData[idx + 3] > 0 ? sData[idx + 3] : Math.round(sData[sIdx + 3] * 0.65);
      }
    }
  }
  ctx.putImageData(outImg, 0, 0);
  return out;
}

function applyPhotoFilter(src: HTMLCanvasElement, params: PhotoFilterParams): HTMLCanvasElement {
  const out = cloneCanvas(src);
  if (!params.enabled || params.density <= 0) return out;
  const ctx = out.getContext('2d')!;
  const img = ctx.getImageData(0, 0, out.width, out.height);
  const d = img.data;
  const [fr, fg, fb] = hexToRgb(params.color);
  const density = clamp(params.density / 100, 0, 1);

  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] === 0) continue;
    const r = d[i];
    const g = d[i + 1];
    const b = d[i + 2];

    // Authentic optical filter: multiply source by filter transmission color
    const mr = (r * fr) / 255;
    const mg = (g * fg) / 255;
    const mb = (b * fb) / 255;

    let nr = r + (mr - r) * density;
    let ng = g + (mg - g) * density;
    let nb = b + (mb - b) * density;

    if (params.preserveLuminosity) {
      const origLum = 0.299 * r + 0.587 * g + 0.114 * b;
      const newLum = 0.299 * nr + 0.587 * ng + 0.114 * nb;
      if (newLum > 0.001) {
        const gain = origLum / newLum;
        // Blend luminance preservation smoothly to prevent harsh channel clipping
        const sr = clamp255(nr * gain);
        const sg = clamp255(ng * gain);
        const sb = clamp255(nb * gain);
        nr = sr;
        ng = sg;
        nb = sb;
      } else {
        // Pure dark filter with luminosity preserved keeps monochrome lightness
        nr = origLum;
        ng = origLum;
        nb = origLum;
      }
    }

    d[i] = clamp255(nr);
    d[i + 1] = clamp255(ng);
    d[i + 2] = clamp255(nb);
  }
  ctx.putImageData(img, 0, 0);
  return out;
}

function applyLensFlare(src: HTMLCanvasElement, params: LensFlareParams): HTMLCanvasElement {
  const out = cloneCanvas(src);
  if (!params.enabled || params.brightness <= 0) return out;
  const w = out.width;
  const h = out.height;
  const minDim = Math.max(32, Math.min(w, h));
  const fx = clamp(params.centerX, -0.5, 1.5) * w;
  const fy = clamp(params.centerY, -0.5, 1.5) * h;

  const [cr, cg, cb] = hexToRgb(params.color);
  const bright = clamp(params.brightness / 100, 0, 1.5);
  const sizeNorm = clamp(params.size / 100, 0.02, 1.2);
  const falloffNorm = clamp(params.falloff / 100, 0, 1);
  const aspect = clamp(params.aspectRatio / 100, 0.2, 2.5);

  const flareLayer = document.createElement('canvas');
  flareLayer.width = w;
  flareLayer.height = h;
  const fctx = flareLayer.getContext('2d')!;

  const baseRadius = minDim * (0.14 + sizeNorm * 0.72);
  // Falloff controls how tightly the halo concentrates around the core
  const innerStop = clamp(0.06 + (1 - falloffNorm) * 0.22, 0.03, 0.45);
  const midStop = clamp(0.28 + (1 - falloffNorm) * 0.34, 0.15, 0.8);

  fctx.save();
  fctx.globalCompositeOperation = 'lighter';

  // Outer soft glow halo with aspect ratio support
  fctx.save();
  fctx.translate(fx, fy);
  fctx.scale(aspect, 1);
  const halo = fctx.createRadialGradient(0, 0, 0, 0, 0, baseRadius);
  halo.addColorStop(0, `rgba(255, 255, 255, ${clamp(bright * 1.15, 0, 1).toFixed(3)})`);
  halo.addColorStop(innerStop, `rgba(${cr}, ${cg}, ${cb}, ${clamp(bright * 0.85, 0, 1).toFixed(3)})`);
  halo.addColorStop(midStop, `rgba(${cr}, ${cg}, ${cb}, ${clamp(bright * 0.28 * (1 - falloffNorm * 0.4), 0, 1).toFixed(3)})`);
  halo.addColorStop(1, `rgba(${cr}, ${cg}, ${cb}, 0)`);
  fctx.fillStyle = halo;
  fctx.beginPath();
  fctx.arc(0, 0, baseRadius, 0, Math.PI * 2);
  fctx.fill();
  fctx.restore();

  // Sharp core spark
  const coreR = Math.max(2, baseRadius * 0.14);
  const core = fctx.createRadialGradient(fx, fy, 0, fx, fy, coreR);
  core.addColorStop(0, `rgba(255, 255, 255, ${clamp(bright * 1.4, 0, 1).toFixed(3)})`);
  core.addColorStop(0.55, `rgba(${Math.min(255, cr + 90)}, ${Math.min(255, cg + 90)}, ${Math.min(255, cb + 90)}, ${clamp(bright * 0.8, 0, 1).toFixed(3)})`);
  core.addColorStop(1, 'rgba(255, 255, 255, 0)');
  fctx.fillStyle = core;
  fctx.beginPath();
  fctx.arc(fx, fy, coreR, 0, Math.PI * 2);
  fctx.fill();

  // Rays / Starburst spikes
  const spikeLen = baseRadius * (params.style === 'star' ? 1.55 : 1.9);
  const rayCount =
    params.style === 'star'
      ? params.category === 'Anamorphic'
        ? 4
        : 8
      : 16;

  fctx.save();
  fctx.translate(fx, fy);
  for (let i = 0; i < rayCount; i++) {
    const theta = (i / rayCount) * Math.PI * 2;
    const isMajor = params.style === 'star' ? i % 2 === 0 : i % 4 === 0;
    let len = spikeLen * (isMajor ? 1.0 : 0.48);
    if (params.category === 'Anamorphic') {
      const horiz = Math.abs(Math.cos(theta));
      len *= 0.4 + horiz * 1.65;
    } else if (params.category === 'Cinema') {
      len *= 0.85 + Math.abs(Math.cos(theta * 2)) * 0.35;
    }
    const dx = Math.cos(theta) * len * (params.style === 'star' && isMajor ? aspect : 1);
    const dy = Math.sin(theta) * len;
    const grad = fctx.createLinearGradient(0, 0, dx, dy);
    const alpha = clamp(bright * (isMajor ? 0.92 : 0.42), 0, 1);
    grad.addColorStop(0, `rgba(255, 255, 255, ${alpha.toFixed(3)})`);
    grad.addColorStop(0.28, `rgba(${cr}, ${cg}, ${cb}, ${(alpha * 0.72).toFixed(3)})`);
    grad.addColorStop(1, `rgba(${cr}, ${cg}, ${cb}, 0)`);

    const perpX = -Math.sin(theta) * Math.max(1.2, baseRadius * (isMajor ? 0.045 : 0.022));
    const perpY = Math.cos(theta) * Math.max(1.2, baseRadius * (isMajor ? 0.045 : 0.022));
    fctx.fillStyle = grad;
    fctx.beginPath();
    fctx.moveTo(perpX, perpY);
    fctx.lineTo(dx, dy);
    fctx.lineTo(-perpX, -perpY);
    fctx.closePath();
    fctx.fill();
  }
  fctx.restore();

  // Horizontal anamorphic streak
  if (params.category === 'Anamorphic' || params.category === 'Cinema') {
    const streakW = w * (0.45 + sizeNorm * 0.55) * (params.category === 'Anamorphic' ? 1.25 : 0.8);
    const streakH = Math.max(2, baseRadius * (params.category === 'Anamorphic' ? 0.09 : 0.045));
    const sGrad = fctx.createLinearGradient(fx - streakW, fy, fx + streakW, fy);
    const sAlpha = clamp(bright * (params.category === 'Anamorphic' ? 0.65 : 0.35), 0, 1);
    sGrad.addColorStop(0, `rgba(${cr}, ${cg}, ${cb}, 0)`);
    sGrad.addColorStop(0.5, `rgba(255, 255, 255, ${sAlpha.toFixed(3)})`);
    sGrad.addColorStop(1, `rgba(${cr}, ${cg}, ${cb}, 0)`);
    fctx.fillStyle = sGrad;
    fctx.fillRect(fx - streakW, fy - streakH * 0.5, streakW * 2, streakH);
  }

  // Secondary optical ghost rings opposite image center
  const cx = w * 0.5;
  const cy = h * 0.5;
  const vx = cx - fx;
  const vy = cy - fy;
  const ghosts = [
    { t: 0.45, r: 0.24, a: 0.18, tint: [cr, cg, cb] },
    { t: 0.88, r: 0.12, a: 0.22, tint: [Math.min(255, cb + 60), Math.min(255, cr + 30), Math.min(255, cg + 90)] },
    { t: 1.32, r: 0.36, a: 0.14, tint: [cr, Math.min(255, cg + 60), Math.min(255, cb + 40)] },
    { t: 1.68, r: 0.18, a: 0.2, tint: [Math.min(255, cr + 40), cg, Math.min(255, cb + 80)] },
  ];
  const ghostScale = params.category === 'Golden' ? 1.2 : 1.0;
  for (const g of ghosts) {
    const gx = fx + vx * g.t;
    const gy = fy + vy * g.t;
    const gr = Math.max(4, baseRadius * g.r * ghostScale);
    const gg = fctx.createRadialGradient(gx, gy, gr * 0.55, gx, gy, gr);
    const ga = clamp(bright * g.a, 0, 0.7);
    gg.addColorStop(0, `rgba(${g.tint[0]}, ${g.tint[1]}, ${g.tint[2]}, ${(ga * 0.25).toFixed(3)})`);
    gg.addColorStop(0.8, `rgba(${g.tint[0]}, ${g.tint[1]}, ${g.tint[2]}, ${ga.toFixed(3)})`);
    gg.addColorStop(1, `rgba(${g.tint[0]}, ${g.tint[1]}, ${g.tint[2]}, 0)`);
    fctx.fillStyle = gg;
    fctx.beginPath();
    fctx.arc(gx, gy, gr, 0, Math.PI * 2);
    fctx.fill();
  }
  fctx.restore();

  // Screen-blend onto original respecting original pixel alpha
  const ctx = out.getContext('2d')!;
  const origImg = ctx.getImageData(0, 0, w, h);
  const flareImg = fctx.getImageData(0, 0, w, h);
  const od = origImg.data;
  const fd = flareImg.data;
  for (let i = 0; i < od.length; i += 4) {
    if (od[i + 3] === 0) continue;
    const fa = fd[i + 3] / 255;
    if (fa <= 0.001) continue;
    const fr = fd[i] * fa;
    const fg = fd[i + 1] * fa;
    const fb = fd[i + 2] * fa;
    // Screen blend avoids harsh clipping while keeping vivid color glow
    od[i] = clamp255(255 - ((255 - od[i]) * (255 - fr)) / 255);
    od[i + 1] = clamp255(255 - ((255 - od[i + 1]) * (255 - fg)) / 255);
    od[i + 2] = clamp255(255 - ((255 - od[i + 2]) * (255 - fb)) / 255);
  }
  ctx.putImageData(origImg, 0, 0);
  return out;
}

function applyLightingEffects(
  src: HTMLCanvasElement,
  params: LightingEffectsParams
): HTMLCanvasElement {
  const out = cloneCanvas(src);
  if (!params.enabled) return out;
  const activeLights = params.lights.filter((l) => l.enabled);
  if (activeLights.length === 0) return out;

  const w = out.width;
  const h = out.height;
  const diag = Math.hypot(w, h) || 1;
  const ctx = out.getContext('2d')!;
  const img = ctx.getImageData(0, 0, w, h);
  const d = img.data;

  // Precompute light vectors & colors
  const pre = activeLights.map((l) => {
    const rad = (l.angle * Math.PI) / 180;
    const dirX = Math.cos(rad);
    const dirY = Math.sin(rad);
    const halfConeRad = (clamp(l.coneSize, 10, 180) * 0.5 * Math.PI) / 180;
    const [cr, cg, cb] = hexToRgb(l.color);
    return {
      ...l,
      lx: l.x * w,
      ly: l.y * h,
      dirX,
      dirY,
      halfConeRad,
      cosOuter: Math.cos(halfConeRad),
      edgeSoft: clamp(l.edge / 100, 0.02, 1),
      brightNorm: clamp(l.brightness / 100, 0, 1.5),
      opacityNorm: clamp(l.opacity / 100, 0, 1),
      cr: cr / 255,
      cg: cg / 255,
      cb: cb / 255,
    };
  });

  // Ambient shadow floor driven by highest light opacity so unlit zones darken smoothly
  const maxOpacity = pre.reduce((m, l) => Math.max(m, l.opacityNorm), 0);
  const ambient = clamp(1 - maxOpacity * 0.85, 0.12, 1);

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const idx = (y * w + x) * 4;
      if (d[idx + 3] === 0) continue;

      let litR = ambient;
      let litG = ambient;
      let litB = ambient;

      for (let li = 0; li < pre.length; li++) {
        const L = pre[li];
        let intensity = 0;
        if (L.type === 'spotlight') {
          const dx = x - L.lx;
          const dy = y - L.ly;
          const dist = Math.hypot(dx, dy) || 0.0001;
          const ndx = dx / dist;
          const ndy = dy / dist;
          const dot = clamp(ndx * L.dirX + ndy * L.dirY, -1, 1);
          const ang = Math.acos(dot);

          // Soft angular falloff controlled by Edge slider (0=sharp cone, 100=very soft)
          const innerAng = L.halfConeRad * (1 - L.edgeSoft * 0.92);
          let coneFactor = 0;
          if (ang <= innerAng) {
            coneFactor = 1;
          } else if (ang < L.halfConeRad) {
            const t = (ang - innerAng) / Math.max(0.0001, L.halfConeRad - innerAng);
            coneFactor = 1 - t * t * (3 - 2 * t);
          }

          // Distance attenuation across image diagonal
          const range = diag * (1.05 + L.opacityNorm * 0.25);
          const distFactor = Math.pow(clamp(1 - (dist / range) * 0.72, 0, 1), 0.75 + (1 - L.edgeSoft) * 0.45);
          intensity = coneFactor * distFactor * L.brightNorm;
        } else {
          // Directional parallel beam with soft edge gradient perpendicular to light angle
          const proj = (x - L.lx) * L.dirX + (y - L.ly) * L.dirY;
          const perp = Math.abs(-(x - L.lx) * L.dirY + (y - L.ly) * L.dirX);
          const halfWidth = diag * (0.14 + (L.coneSize / 180) * 0.85);
          const innerW = halfWidth * (1 - L.edgeSoft * 0.9);
          let beam = 0;
          if (perp <= innerW) beam = 1;
          else if (perp < halfWidth) {
            const t = (perp - innerW) / Math.max(1, halfWidth - innerW);
            beam = 1 - t * t * (3 - 2 * t);
          }
          const forward = clamp(0.55 + (proj / diag) * -0.55 + 0.35, 0.15, 1.05);
          intensity = beam * forward * L.brightNorm;
        }

        // Accumulate light contribution (boosts lit areas cleanly without blowing out blacks)
        const gain = intensity * (0.48 + L.opacityNorm * 0.75);
        litR += L.cr * gain;
        litG += L.cg * gain;
        litB += L.cb * gain;
      }

      const nr = d[idx] * Math.min(1.65, litR);
      const ng = d[idx + 1] * Math.min(1.65, litG);
      const nb = d[idx + 2] * Math.min(1.65, litB);

      // Gentle specular lift where light exceeds 1.0
      const specR = Math.max(0, litR - 1.0) * 58;
      const specG = Math.max(0, litG - 1.0) * 58;
      const specB = Math.max(0, litB - 1.0) * 58;

      d[idx] = clamp255(nr + specR);
      d[idx + 1] = clamp255(ng + specG);
      d[idx + 2] = clamp255(nb + specB);
    }
  }
  ctx.putImageData(img, 0, 0);
  return out;
}

function applySepiaToning(src: HTMLCanvasElement, params: SepiaToningParams): HTMLCanvasElement {
  const out = cloneCanvas(src);
  if (!params.enabled || params.amount <= 0) return out;
  const ctx = out.getContext('2d')!;
  const img = ctx.getImageData(0, 0, out.width, out.height);
  const d = img.data;
  const norm = clamp(params.amount / 100, 0, 1);
  const warmth = clamp(params.warmth, -50, 50);
  const fade = clamp(params.fade / 100, 0, 1);

  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] === 0) continue;
    const r = d[i];
    const g = d[i + 1];
    const b = d[i + 2];
    const sr = Math.min(255, 0.393 * r + 0.769 * g + 0.189 * b + warmth * 0.9);
    const sg = Math.min(255, 0.349 * r + 0.686 * g + 0.168 * b + warmth * 0.35);
    const sb = Math.min(255, 0.272 * r + 0.534 * g + 0.131 * b - warmth * 0.75);
    const liftedR = sr + (228 - sr) * fade * 0.32;
    const liftedG = sg + (212 - sg) * fade * 0.28;
    const liftedB = sb + (186 - sb) * fade * 0.26;
    d[i] = clamp255(r + (liftedR - r) * norm);
    d[i + 1] = clamp255(g + (liftedG - g) * norm);
    d[i + 2] = clamp255(b + (liftedB - b) * norm);
  }
  ctx.putImageData(img, 0, 0);
  return out;
}

function applySpotFilter(src: HTMLCanvasElement, params: SpotFilterParams): HTMLCanvasElement {
  const out = cloneCanvas(src);
  if (!params.enabled || params.strength <= 0) return out;
  const w = out.width;
  const h = out.height;
  const cx = clamp(params.centerX, 0, 1) * w;
  const cy = clamp(params.centerY, 0, 1) * h;
  const maxR = Math.hypot(w, h) * 0.52;
  const innerR = maxR * clamp(params.radius / 100, 0.05, 0.95);
  const feather = maxR * (0.04 + clamp(params.softness / 100, 0, 1) * 0.65);
  const outerR = innerR + feather;
  const strength = clamp(params.strength / 100, 0, 1);

  const ctx = out.getContext('2d')!;
  const origImg = ctx.getImageData(0, 0, w, h);
  const od = origImg.data;

  // Optional blurred surround buffer for 'blur' mode
  let blurData: Uint8ClampedArray | null = null;
  if (params.mode === 'blur') {
    const tmp = document.createElement('canvas');
    tmp.width = w;
    tmp.height = h;
    const bctx = tmp.getContext('2d')!;
    const blurPx = Math.max(1, Math.round(strength * Math.max(w, h) * 0.025));
    // Box-downscale blur works reliably across every browser regardless of ctx.filter support
    const scale = Math.max(0.08, Math.min(0.5, 1 / (1 + blurPx * 0.45)));
    const sw = Math.max(2, Math.round(w * scale));
    const sh = Math.max(2, Math.round(h * scale));
    const tiny = document.createElement('canvas');
    tiny.width = sw;
    tiny.height = sh;
    tiny.getContext('2d')!.drawImage(src, 0, 0, sw, sh);
    bctx.imageSmoothingEnabled = true;
    bctx.imageSmoothingQuality = 'high';
    bctx.drawImage(tiny, 0, 0, w, h);
    blurData = bctx.getImageData(0, 0, w, h).data;
  }

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      if (od[i + 3] === 0) continue;
      const dist = Math.hypot(x - cx, y - cy);
      if (dist <= innerR) continue;
      const t = clamp((dist - innerR) / Math.max(1, outerR - innerR), 0, 1);
      const mask = t * t * (3 - 2 * t) * strength;
      const r = od[i];
      const g = od[i + 1];
      const b = od[i + 2];

      if (params.mode === 'spotlight') {
        const lum = 0.299 * r + 0.587 * g + 0.114 * b;
        const dr = (r * 0.65 + lum * 0.35) * 0.28;
        const dg = (g * 0.65 + lum * 0.35) * 0.28;
        const db = (b * 0.65 + lum * 0.35) * 0.32;
        od[i] = clamp255(r + (dr - r) * mask);
        od[i + 1] = clamp255(g + (dg - g) * mask);
        od[i + 2] = clamp255(b + (db - b) * mask);
      } else if (params.mode === 'vignette') {
        const dark = 1 - mask * 0.85;
        od[i] = clamp255(r * dark);
        od[i + 1] = clamp255(g * dark);
        od[i + 2] = clamp255(b * dark);
      } else if (params.mode === 'desaturate') {
        const lum = 0.299 * r + 0.587 * g + 0.114 * b;
        od[i] = clamp255(r + (lum - r) * mask);
        od[i + 1] = clamp255(g + (lum - g) * mask);
        od[i + 2] = clamp255(b + (lum - b) * mask);
      } else if (blurData) {
        od[i] = clamp255(r + (blurData[i] - r) * mask);
        od[i + 1] = clamp255(g + (blurData[i + 1] - g) * mask);
        od[i + 2] = clamp255(b + (blurData[i + 2] - b) * mask);
      }
    }
  }
  ctx.putImageData(origImg, 0, 0);
  return out;
}

function applyTimeMachine(src: HTMLCanvasElement, params: TimeMachineParams): HTMLCanvasElement {
  const out = cloneCanvas(src);
  if (!params.enabled || params.intensity <= 0) return out;
  const w = out.width;
  const h = out.height;
  const ctx = out.getContext('2d')!;
  const img = ctx.getImageData(0, 0, w, h);
  const d = img.data;
  const norm = clamp(params.intensity / 100, 0, 1);
  const grainAmp = clamp(params.grain / 100, 0, 1) * 38;
  const vigAmp = clamp(params.vignette / 100, 0, 1) * 0.65;
  const cx = w * 0.5;
  const cy = h * 0.5;
  const maxR = Math.hypot(cx, cy) || 1;

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      if (d[i + 3] === 0) continue;
      const r = d[i];
      const g = d[i + 1];
      const b = d[i + 2];
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;

      let tr = r;
      let tg = g;
      let tb = b;
      switch (params.era) {
        case 'daguerreotype': {
          const c = clamp((lum - 128) * 1.25 + 128, 0, 255);
          tr = c * 0.96 + 8;
          tg = c * 0.95 + 6;
          tb = c * 0.92 + 4;
          break;
        }
        case 'albumen': {
          tr = Math.min(255, lum * 1.05 + 32);
          tg = Math.min(255, lum * 0.9 + 18);
          tb = Math.min(255, lum * 0.68 + 8);
          break;
        }
        case 'cyanotype': {
          tr = lum * 0.22 + 12;
          tg = lum * 0.58 + 24;
          tb = Math.min(255, lum * 1.08 + 42);
          break;
        }
        case 'sepia': {
          tr = Math.min(255, 0.393 * r + 0.769 * g + 0.189 * b);
          tg = Math.min(255, 0.349 * r + 0.686 * g + 0.168 * b);
          tb = Math.min(255, 0.272 * r + 0.534 * g + 0.131 * b);
          break;
        }
        case 'polaroid': {
          tr = Math.min(255, r * 1.06 + 18);
          tg = Math.min(255, g * 1.02 + 22);
          tb = Math.min(255, b * 0.86 + 34);
          break;
        }
        case 'vhs': {
          tr = Math.min(255, r * 0.92 + 22);
          tg = Math.min(255, g * 1.08 + 8);
          tb = Math.min(255, b * 1.18 + 26);
          break;
        }
        case 'vintage':
        default: {
          tr = Math.min(255, lum * 0.35 + r * 0.72 + 26);
          tg = Math.min(255, lum * 0.35 + g * 0.66 + 16);
          tb = Math.min(255, lum * 0.35 + b * 0.52 + 8);
          break;
        }
      }

      let nr = r + (tr - r) * norm;
      let ng = g + (tg - g) * norm;
      let nb = b + (tb - b) * norm;

      if (vigAmp > 0.001) {
        const dist = Math.hypot(x - cx, y - cy) / maxR;
        const edge = 1 - Math.pow(dist, 2.0) * vigAmp * norm;
        nr *= edge;
        ng *= edge;
        nb *= edge;
      }
      if (grainAmp > 0.001) {
        const grain = (hash2D(x, y, 409) - 0.5) * grainAmp * norm;
        nr += grain;
        ng += grain;
        nb += grain;
      }
      d[i] = clamp255(nr);
      d[i + 1] = clamp255(ng);
      d[i + 2] = clamp255(nb);
    }
  }
  ctx.putImageData(img, 0, 0);
  return out;
}

export function applyCameraEffect(
  srcCanvas: HTMLCanvasElement,
  id: CameraEffectId,
  state: CameraEffectsState
): HTMLCanvasElement {
  switch (id) {
    case 'colorize':
      return applyColorize(srcCanvas, state.colorize);
    case 'diffuse':
      return applyDiffuse(srcCanvas, state.diffuse);
    case 'photo_filter':
      return applyPhotoFilter(srcCanvas, state.photo_filter);
    case 'lens_flare':
      return applyLensFlare(srcCanvas, state.lens_flare);
    case 'lighting_effects':
      return applyLightingEffects(srcCanvas, state.lighting_effects);
    case 'sepia_toning':
      return applySepiaToning(srcCanvas, state.sepia_toning);
    case 'spot_filter':
      return applySpotFilter(srcCanvas, state.spot_filter);
    case 'time_machine':
      return applyTimeMachine(srcCanvas, state.time_machine);
    default:
      return cloneCanvas(srcCanvas);
  }
}

export function isCameraEffectEnabled(
  id: CameraEffectId,
  state: CameraEffectsState
): boolean {
  return state[id].enabled;
}
