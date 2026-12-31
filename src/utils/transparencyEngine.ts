import * as fabric from 'fabric';

export type TransparencyType =
  | 'none'
  | 'uniform'
  | 'fountain'
  | 'vector_pattern'
  | 'bitmap_pattern'
  | 'two_color_pattern'
  | 'texture';

export type TransparencyFountainShape =
  | 'linear'
  | 'elliptical'
  | 'conical'
  | 'rectangular';

export type TransparencyScope = 'all' | 'fill' | 'outline';

export type TransparencyMergeMode =
  | 'Normal'
  | 'Add'
  | 'Subtract'
  | 'Difference'
  | 'Multiply'
  | 'Divide'
  | 'If Lighter'
  | 'If Darker'
  | 'Texturize'
  | 'Color'
  | 'Hue'
  | 'Saturation'
  | 'Lightness'
  | 'Invert'
  | 'Logical AND'
  | 'Logical OR'
  | 'Logical XOR'
  | 'Behind'
  | 'Screen'
  | 'Overlay'
  | 'Soft Light'
  | 'Hard Light'
  | 'Color Dodge'
  | 'Color Burn'
  | 'Exclusion'
  | 'Red'
  | 'Green'
  | 'Blue';

export interface TransparencyParams {
  type: TransparencyType;
  mergeMode: TransparencyMergeMode;
  presetId?: string;
  fountainShape: TransparencyFountainShape;
  /** 0 (opaque) to 100 (fully transparent) */
  startTransparency: number;
  /** 0 (opaque) to 100 (fully transparent) — used in fountain/pattern modes */
  endTransparency: number;
  /** 1..99 midpoint position */
  midpoint: number;
  /** Angle in degrees (-360..360) */
  angle: number;
  scope: TransparencyScope;
  freeze: boolean;
  edgePad: boolean;
  editing: boolean;
}

export interface TransparencyConfigMeta {
  params: TransparencyParams;
  origOpacity?: number;
  origComposite?: string;
  origFill?: string | null;
  origStroke?: string | null;
  origFillObj?: any;
}

export type TransparencyPresetCategory =
  | 'All categories'
  | 'Linear'
  | 'Elliptical'
  | 'Conical'
  | 'Rectangular'
  | 'Patterns';

export interface TransparencyPreset {
  id: string;
  name: string;
  category: Exclude<TransparencyPresetCategory, 'All categories'>;
  builtIn?: boolean;
  /** CSS background used to preview the transparency mask over a checkerboard */
  previewCss: string;
  params: Partial<TransparencyParams>;
}

export const MERGE_MODE_LIST: TransparencyMergeMode[] = [
  'Normal',
  'Add',
  'Subtract',
  'Difference',
  'Multiply',
  'Divide',
  'If Lighter',
  'If Darker',
  'Texturize',
  'Color',
  'Hue',
  'Saturation',
  'Lightness',
  'Invert',
  'Logical AND',
  'Logical OR',
  'Logical XOR',
  'Behind',
  'Screen',
  'Overlay',
  'Soft Light',
  'Hard Light',
  'Color Dodge',
  'Color Burn',
  'Exclusion',
  'Red',
  'Green',
  'Blue',
];

export const MERGE_MODE_TO_COMPOSITE: Record<TransparencyMergeMode, GlobalCompositeOperation> = {
  Normal: 'source-over',
  Add: 'lighter',
  Subtract: 'difference',
  Difference: 'difference',
  Multiply: 'multiply',
  Divide: 'color-dodge',
  'If Lighter': 'lighten',
  'If Darker': 'darken',
  Texturize: 'soft-light',
  Color: 'color',
  Hue: 'hue',
  Saturation: 'saturation',
  Lightness: 'luminosity',
  Invert: 'exclusion',
  'Logical AND': 'multiply',
  'Logical OR': 'screen',
  'Logical XOR': 'xor',
  Behind: 'destination-over',
  Screen: 'screen',
  Overlay: 'overlay',
  'Soft Light': 'soft-light',
  'Hard Light': 'hard-light',
  'Color Dodge': 'color-dodge',
  'Color Burn': 'color-burn',
  Exclusion: 'exclusion',
  Red: 'multiply',
  Green: 'multiply',
  Blue: 'multiply',
};

export const DEFAULT_TRANSPARENCY_PARAMS: TransparencyParams = {
  type: 'none',
  mergeMode: 'Normal',
  presetId: undefined,
  fountainShape: 'linear',
  startTransparency: 0,
  endTransparency: 100,
  midpoint: 50,
  angle: 0,
  scope: 'all',
  freeze: false,
  edgePad: true,
  editing: false,
};

export const BUILT_IN_TRANSPARENCY_PRESETS: TransparencyPreset[] = [
  {
    id: 'linear_band',
    name: 'Linear Band',
    category: 'Linear',
    builtIn: true,
    previewCss:
      'linear-gradient(180deg, rgba(18,18,18,0.92) 0%, rgba(18,18,18,0.88) 42%, rgba(255,255,255,0.95) 54%, rgba(255,255,255,0.92) 64%, rgba(18,18,18,0.92) 82%, rgba(18,18,18,0.96) 100%)',
    params: {
      type: 'fountain',
      fountainShape: 'linear',
      startTransparency: 10,
      endTransparency: 92,
      midpoint: 52,
      angle: 90,
    },
  },
  {
    id: 'diagonal_fade',
    name: 'Diagonal Fade',
    category: 'Linear',
    builtIn: true,
    previewCss:
      'linear-gradient(135deg, rgba(20,20,20,0.92) 0%, rgba(35,35,35,0.86) 55%, rgba(220,220,220,0.68) 100%)',
    params: {
      type: 'fountain',
      fountainShape: 'linear',
      startTransparency: 15,
      endTransparency: 95,
      midpoint: 65,
      angle: 45,
    },
  },
  {
    id: 'uniform_soft',
    name: 'Uniform Soft',
    category: 'Linear',
    builtIn: true,
    previewCss: 'rgba(24,24,24,0.82)',
    params: {
      type: 'uniform',
      startTransparency: 34,
      endTransparency: 0,
      midpoint: 50,
      angle: 0,
    },
  },
  {
    id: 'conical_rays',
    name: 'Conical Rays',
    category: 'Conical',
    builtIn: true,
    previewCss:
      'conic-gradient(from 0deg, rgba(30,30,30,0.85), rgba(225,225,225,0.82), rgba(35,35,35,0.85), rgba(215,215,215,0.8), rgba(30,30,30,0.88), rgba(230,230,230,0.82), rgba(30,30,30,0.85))',
    params: {
      type: 'fountain',
      fountainShape: 'conical',
      startTransparency: 10,
      endTransparency: 88,
      midpoint: 50,
      angle: 0,
    },
  },
  {
    id: 'concentric_ripples',
    name: 'Concentric Ripples',
    category: 'Elliptical',
    builtIn: true,
    previewCss:
      'repeating-radial-gradient(circle at 40% 42%, rgba(25,25,25,0.82) 0px, rgba(25,25,25,0.82) 5px, rgba(130,130,130,0.68) 7px, rgba(130,130,130,0.68) 10px)',
    params: {
      type: 'bitmap_pattern',
      fountainShape: 'elliptical',
      startTransparency: 20,
      endTransparency: 75,
      midpoint: 50,
      angle: 0,
    },
  },
  {
    id: 'vertical_fade',
    name: 'Vertical Fade',
    category: 'Linear',
    builtIn: true,
    previewCss:
      'linear-gradient(180deg, rgba(20,20,20,0.92) 0%, rgba(20,20,20,0.12) 100%)',
    params: {
      type: 'fountain',
      fountainShape: 'linear',
      startTransparency: 0,
      endTransparency: 100,
      midpoint: 50,
      angle: 90,
    },
  },
  {
    id: 'horizontal_fade',
    name: 'Horizontal Fade',
    category: 'Linear',
    builtIn: true,
    previewCss:
      'linear-gradient(90deg, rgba(20,20,20,0.92) 0%, rgba(20,20,20,0.12) 100%)',
    params: {
      type: 'fountain',
      fountainShape: 'linear',
      startTransparency: 0,
      endTransparency: 100,
      midpoint: 50,
      angle: 0,
    },
  },
  {
    id: 'soft_radial_vignette',
    name: 'Soft Radial Vignette',
    category: 'Elliptical',
    builtIn: true,
    previewCss:
      'radial-gradient(circle, rgba(25,25,25,0.92) 0%, rgba(25,25,25,0.45) 60%, rgba(255,255,255,0.08) 100%)',
    params: {
      type: 'fountain',
      fountainShape: 'elliptical',
      startTransparency: 0,
      endTransparency: 100,
      midpoint: 55,
      angle: 0,
    },
  },
  {
    id: 'rectangular_frame',
    name: 'Rectangular Frame',
    category: 'Rectangular',
    builtIn: true,
    previewCss:
      'radial-gradient(closest-side, rgba(20,20,20,0.9) 0%, rgba(80,80,80,0.65) 68%, rgba(245,245,245,0.15) 100%)',
    params: {
      type: 'fountain',
      fountainShape: 'rectangular',
      startTransparency: 10,
      endTransparency: 95,
      midpoint: 60,
      angle: 0,
    },
  },
  {
    id: 'diamond_pattern',
    name: 'Diamond Pattern',
    category: 'Patterns',
    builtIn: true,
    previewCss:
      'repeating-linear-gradient(45deg, rgba(25,25,25,0.85) 0 6px, rgba(235,235,235,0.22) 6px 12px), repeating-linear-gradient(-45deg, rgba(25,25,25,0.5) 0 6px, rgba(235,235,235,0.12) 6px 12px)',
    params: {
      type: 'vector_pattern',
      startTransparency: 15,
      endTransparency: 85,
      midpoint: 50,
      angle: 0,
    },
  },
  {
    id: 'split_two_color',
    name: 'Two-Color Split',
    category: 'Patterns',
    builtIn: true,
    previewCss:
      'linear-gradient(90deg, rgba(22,22,22,0.88) 0 50%, rgba(235,235,235,0.18) 50% 100%)',
    params: {
      type: 'two_color_pattern',
      startTransparency: 12,
      endTransparency: 88,
      midpoint: 50,
      angle: 0,
    },
  },
  {
    id: 'maze_texture',
    name: 'Maze Texture',
    category: 'Patterns',
    builtIn: true,
    previewCss:
      'repeating-conic-gradient(from 0deg at 50% 50%, rgba(30,30,30,0.82) 0deg 90deg, rgba(220,220,220,0.2) 90deg 180deg)',
    params: {
      type: 'texture',
      startTransparency: 20,
      endTransparency: 82,
      midpoint: 50,
      angle: 0,
    },
  },
];

const CUSTOM_PRESETS_STORAGE_KEY = 'nuradraw_transparency_presets_v1';

export function loadCustomTransparencyPresets(): TransparencyPreset[] {
  try {
    const raw = window.localStorage.getItem(CUSTOM_PRESETS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((p) => p && typeof p.id === 'string' && typeof p.name === 'string');
  } catch {
    return [];
  }
}

export function saveCustomTransparencyPresets(presets: TransparencyPreset[]): void {
  try {
    window.localStorage.setItem(CUSTOM_PRESETS_STORAGE_KEY, JSON.stringify(presets));
  } catch {
    // ignore quota errors
  }
}

export function buildPreviewCssForParams(params: TransparencyParams): string {
  const sA = clamp01(1 - params.startTransparency / 100);
  const eA = clamp01(1 - params.endTransparency / 100);
  const mid = Math.max(5, Math.min(95, params.midpoint || 50));

  if (params.type === 'none') {
    return 'rgba(20,20,20,0.92)';
  }
  if (params.type === 'uniform') {
    return `rgba(22,22,22,${sA.toFixed(2)})`;
  }
  if (params.type === 'fountain') {
    if (params.fountainShape === 'elliptical') {
      return `radial-gradient(circle, rgba(22,22,22,${sA.toFixed(2)}) 0%, rgba(22,22,22,${((sA + eA) / 2).toFixed(2)}) ${mid}%, rgba(22,22,22,${eA.toFixed(2)}) 100%)`;
    }
    if (params.fountainShape === 'conical') {
      return `conic-gradient(from ${params.angle}deg, rgba(22,22,22,${sA.toFixed(2)}), rgba(22,22,22,${eA.toFixed(2)}), rgba(22,22,22,${sA.toFixed(2)}), rgba(22,22,22,${eA.toFixed(2)}), rgba(22,22,22,${sA.toFixed(2)}))`;
    }
    if (params.fountainShape === 'rectangular') {
      return `radial-gradient(closest-side, rgba(22,22,22,${sA.toFixed(2)}) 0%, rgba(22,22,22,${((sA + eA) / 2).toFixed(2)}) ${mid}%, rgba(22,22,22,${eA.toFixed(2)}) 100%)`;
    }
    return `linear-gradient(${params.angle + 90}deg, rgba(22,22,22,${sA.toFixed(2)}) 0%, rgba(22,22,22,${((sA + eA) / 2).toFixed(2)}) ${mid}%, rgba(22,22,22,${eA.toFixed(2)}) 100%)`;
  }
  if (params.type === 'vector_pattern') {
    return `repeating-linear-gradient(45deg, rgba(22,22,22,${sA.toFixed(2)}) 0 5px, rgba(22,22,22,${eA.toFixed(2)}) 5px 10px)`;
  }
  if (params.type === 'bitmap_pattern') {
    return `repeating-radial-gradient(circle, rgba(22,22,22,${sA.toFixed(2)}) 0 4px, rgba(22,22,22,${eA.toFixed(2)}) 4px 8px)`;
  }
  if (params.type === 'two_color_pattern') {
    return `linear-gradient(90deg, rgba(22,22,22,${sA.toFixed(2)}) 0 50%, rgba(22,22,22,${eA.toFixed(2)}) 50% 100%)`;
  }
  return `repeating-conic-gradient(from 0deg, rgba(22,22,22,${sA.toFixed(2)}) 0deg 90deg, rgba(22,22,22,${eA.toFixed(2)}) 90deg 180deg)`;
}

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function parseColorToRgb(color: unknown, fallback: [number, number, number] = [30, 64, 175]): [number, number, number] {
  if (typeof color !== 'string') return fallback;
  const trimmed = color.trim();
  if (!trimmed || trimmed === 'transparent' || trimmed === 'none') return fallback;

  if (trimmed.startsWith('#')) {
    const hex = trimmed.slice(1);
    if (hex.length === 3 || hex.length === 4) {
      return [
        parseInt(hex[0] + hex[0], 16) || 0,
        parseInt(hex[1] + hex[1], 16) || 0,
        parseInt(hex[2] + hex[2], 16) || 0,
      ];
    }
    if (hex.length >= 6) {
      return [
        parseInt(hex.slice(0, 2), 16) || 0,
        parseInt(hex.slice(2, 4), 16) || 0,
        parseInt(hex.slice(4, 6), 16) || 0,
      ];
    }
  }

  const rgbMatch = trimmed.match(/rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i);
  if (rgbMatch) {
    return [Number(rgbMatch[1]) || 0, Number(rgbMatch[2]) || 0, Number(rgbMatch[3]) || 0];
  }

  // Browser canvas fallback for named colors
  try {
    const probe = document.createElement('canvas');
    probe.width = 1;
    probe.height = 1;
    const pctx = probe.getContext('2d');
    if (pctx) {
      pctx.fillStyle = trimmed;
      const normalized = pctx.fillStyle;
      if (normalized.startsWith('#') && normalized.length >= 7) {
        return [
          parseInt(normalized.slice(1, 3), 16) || 0,
          parseInt(normalized.slice(3, 5), 16) || 0,
          parseInt(normalized.slice(5, 7), 16) || 0,
        ];
      }
    }
  } catch {
    // ignore
  }

  return fallback;
}

function rgbaStr([r, g, b]: [number, number, number], alpha: number): string {
  return `rgba(${r}, ${g}, ${b}, ${clamp01(alpha).toFixed(3)})`;
}

function createMaskPatternCanvas(
  rgb: [number, number, number],
  params: TransparencyParams,
  width: number,
  height: number
): HTMLCanvasElement {
  const c = document.createElement('canvas');
  const w = Math.max(128, Math.min(512, Math.round(width * 2) || 256));
  const h = Math.max(128, Math.min(512, Math.round(height * 2) || 256));
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  if (!ctx) return c;

  const sA = clamp01(1 - params.startTransparency / 100);
  const eA = clamp01(1 - params.endTransparency / 100);
  const mid = Math.max(0.05, Math.min(0.95, (params.midpoint || 50) / 100));

  if (params.type === 'fountain' && params.fountainShape === 'conical') {
    const cx = w / 2;
    const cy = h / 2;
    const img = ctx.createImageData(w, h);
    const data = img.data;
    const offsetRad = ((params.angle || 0) * Math.PI) / 180;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        let ang = Math.atan2(y - cy, x - cx) - offsetRad;
        while (ang < 0) ang += Math.PI * 2;
        const norm = (ang / (Math.PI * 2)) % 1;
        // 6-ray conical wave for rich visual match with preset
        const wave = 0.5 + 0.5 * Math.cos(norm * Math.PI * 2 * 3);
        const alpha = eA + (sA - eA) * wave;
        const i = (y * w + x) * 4;
        data[i] = rgb[0];
        data[i + 1] = rgb[1];
        data[i + 2] = rgb[2];
        data[i + 3] = Math.round(clamp01(alpha) * 255);
      }
    }
    ctx.putImageData(img, 0, 0);
    return c;
  }

  if (params.type === 'fountain' && params.fountainShape === 'rectangular') {
    const cx = w / 2;
    const cy = h / 2;
    const img = ctx.createImageData(w, h);
    const data = img.data;
    const rad = ((params.angle || 0) * Math.PI) / 180;
    const cos = Math.cos(-rad);
    const sin = Math.sin(-rad);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const dx = (x - cx) / cx;
        const dy = (y - cy) / cy;
        const rx = Math.abs(dx * cos - dy * sin);
        const ry = Math.abs(dx * sin + dy * cos);
        const d = Math.max(rx, ry);
        const t = d <= mid ? (d / mid) * 0.5 : 0.5 + ((d - mid) / Math.max(0.05, 1 - mid)) * 0.5;
        const alpha = sA + (eA - sA) * clamp01(t);
        const i = (y * w + x) * 4;
        data[i] = rgb[0];
        data[i + 1] = rgb[1];
        data[i + 2] = rgb[2];
        data[i + 3] = Math.round(clamp01(alpha) * 255);
      }
    }
    ctx.putImageData(img, 0, 0);
    return c;
  }

  if (params.type === 'vector_pattern') {
    const tile = 24;
    c.width = tile;
    c.height = tile;
    ctx.fillStyle = rgbaStr(rgb, eA);
    ctx.fillRect(0, 0, tile, tile);
    ctx.fillStyle = rgbaStr(rgb, sA);
    ctx.beginPath();
    ctx.moveTo(tile / 2, 1);
    ctx.lineTo(tile - 1, tile / 2);
    ctx.lineTo(tile / 2, tile - 1);
    ctx.lineTo(1, tile / 2);
    ctx.closePath();
    ctx.fill();
    return c;
  }

  if (params.type === 'bitmap_pattern') {
    const cx = w / 2;
    const cy = h / 2;
    const img = ctx.createImageData(w, h);
    const data = img.data;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const dist = Math.hypot(x - cx, y - cy);
        const wave = 0.5 + 0.5 * Math.sin(dist * 0.52);
        const alpha = eA + (sA - eA) * wave;
        const i = (y * w + x) * 4;
        data[i] = rgb[0];
        data[i + 1] = rgb[1];
        data[i + 2] = rgb[2];
        data[i + 3] = Math.round(clamp01(alpha) * 255);
      }
    }
    ctx.putImageData(img, 0, 0);
    return c;
  }

  if (params.type === 'two_color_pattern') {
    const tile = 28;
    c.width = tile;
    c.height = tile;
    ctx.fillStyle = rgbaStr(rgb, eA);
    ctx.fillRect(0, 0, tile, tile);
    ctx.fillStyle = rgbaStr(rgb, sA);
    ctx.fillRect(0, 0, tile / 2, tile);
    return c;
  }

  // texture (procedural maze / organic grain)
  const tile = 48;
  c.width = tile;
  c.height = tile;
  const img = ctx.createImageData(tile, tile);
  const data = img.data;
  for (let y = 0; y < tile; y++) {
    for (let x = 0; x < tile; x++) {
      const n =
        Math.sin(x * 0.65 + Math.cos(y * 0.45) * 2.1) *
        Math.cos(y * 0.55 - Math.sin(x * 0.35) * 1.8);
      const t = clamp01(0.5 + n * 0.5);
      const alpha = eA + (sA - eA) * t;
      const i = (y * tile + x) * 4;
      data[i] = rgb[0];
      data[i + 1] = rgb[1];
      data[i + 2] = rgb[2];
      data[i + 3] = Math.round(clamp01(alpha) * 255);
    }
  }
  ctx.putImageData(img, 0, 0);
  return c;
}

function buildFountainGradient(
  target: any,
  rgb: [number, number, number],
  params: TransparencyParams
): fabric.Gradient<any> {
  const sA = clamp01(1 - params.startTransparency / 100);
  const eA = clamp01(1 - params.endTransparency / 100);
  const mid = Math.max(0.05, Math.min(0.95, (params.midpoint || 50) / 100));
  const w = Math.max(1, target.width || 100);
  const h = Math.max(1, target.height || 100);

  if (params.fountainShape === 'elliptical') {
    const r = Math.max(w, h) * 0.6;
    return new fabric.Gradient({
      type: 'radial',
      coords: { x1: w / 2, y1: h / 2, r1: 0, x2: w / 2, y2: h / 2, r2: r },
      colorStops: [
        { offset: 0, color: rgbaStr(rgb, sA) },
        { offset: mid, color: rgbaStr(rgb, (sA + eA) / 2) },
        { offset: 1, color: rgbaStr(rgb, eA) },
      ],
    });
  }

  const rad = ((params.angle || 0) * Math.PI) / 180;
  const cx = w / 2;
  const cy = h / 2;
  const halfLen = Math.abs(Math.cos(rad)) * (w / 2) + Math.abs(Math.sin(rad)) * (h / 2);
  const x1 = cx - Math.cos(rad) * halfLen;
  const y1 = cy - Math.sin(rad) * halfLen;
  const x2 = cx + Math.cos(rad) * halfLen;
  const y2 = cy + Math.sin(rad) * halfLen;

  return new fabric.Gradient({
    type: 'linear',
    coords: { x1, y1, x2, y2 },
    colorStops: [
      { offset: 0, color: rgbaStr(rgb, sA) },
      { offset: mid, color: rgbaStr(rgb, (sA + eA) / 2) },
      { offset: 1, color: rgbaStr(rgb, eA) },
    ],
  });
}

function getOrCaptureOriginals(target: any): TransparencyConfigMeta {
  const existing = target.transparencyConfig as TransparencyConfigMeta | undefined;
  if (existing && (existing.origOpacity !== undefined || existing.origFill !== undefined)) {
    return existing;
  }
  const origFillRaw = target.fill;
  const origFillStr = typeof origFillRaw === 'string' ? origFillRaw : null;
  const origStrokeRaw = target.stroke;
  const origStrokeStr = typeof origStrokeRaw === 'string' ? origStrokeRaw : null;

  return {
    params: { ...DEFAULT_TRANSPARENCY_PARAMS },
    origOpacity: typeof target.opacity === 'number' ? target.opacity : 1,
    origComposite: target.globalCompositeOperation || 'source-over',
    origFill: origFillStr,
    origStroke: origStrokeStr,
    origFillObj: origFillRaw && typeof origFillRaw === 'object' ? origFillRaw : undefined,
  };
}

function canTintFill(target: any): boolean {
  if (!target) return false;
  const t = String(target.type || '').toLowerCase();
  if (t === 'image' || t === 'group' || t === 'activeselection') return false;
  return true;
}

export function clearTransparencyFromObject(canvas: fabric.Canvas | null, target: any): void {
  if (!target) return;
  const meta = target.transparencyConfig as TransparencyConfigMeta | undefined;
  if (meta) {
    if (meta.origOpacity !== undefined) target.set('opacity', meta.origOpacity);
    target.set('globalCompositeOperation', meta.origComposite || 'source-over');
    if (meta.origFillObj) {
      target.set('fill', meta.origFillObj);
    } else if (meta.origFill !== undefined && meta.origFill !== null) {
      target.set('fill', meta.origFill);
    }
    if (meta.origStroke !== undefined && meta.origStroke !== null) {
      target.set('stroke', meta.origStroke);
    }
    delete target.transparencyConfig;
  } else {
    target.set({
      opacity: 1,
      globalCompositeOperation: 'source-over',
    });
  }
  target.set('dirty', true);
  target.setCoords?.();
  canvas?.requestRenderAll();
}

export function applyTransparencyToObject(
  canvas: fabric.Canvas | null,
  target: any,
  params: TransparencyParams
): void {
  if (!target) return;
  if (params.type === 'none') {
    clearTransparencyFromObject(canvas, target);
    return;
  }

  const baseMeta = getOrCaptureOriginals(target);
  const composite = MERGE_MODE_TO_COMPOSITE[params.mergeMode] || 'source-over';
  const origOpacity = baseMeta.origOpacity ?? 1;
  const origFill = baseMeta.origFillObj ?? baseMeta.origFill ?? target.fill;
  const origStroke = baseMeta.origStroke ?? target.stroke;
  const fillRgb = parseColorToRgb(baseMeta.origFill ?? target.fill, [30, 64, 175]);
  const strokeRgb = parseColorToRgb(baseMeta.origStroke ?? target.stroke, [15, 23, 42]);

  // Restore base fill/stroke first so changing modes never compounds alpha
  if (canTintFill(target) && origFill !== undefined) {
    target.set('fill', origFill);
  }
  if (origStroke !== undefined) {
    target.set('stroke', origStroke);
  }

  target.set('globalCompositeOperation', composite);

  const avgTransPct =
    params.type === 'uniform'
      ? params.startTransparency
      : (params.startTransparency + params.endTransparency) / 2;

  if (params.type === 'uniform') {
    const alpha = clamp01(1 - params.startTransparency / 100);
    if (params.scope === 'all' || !canTintFill(target)) {
      target.set('opacity', clamp01(origOpacity * alpha));
    } else if (params.scope === 'fill') {
      target.set('opacity', origOpacity);
      if (baseMeta.origFill && baseMeta.origFill !== 'transparent' && baseMeta.origFill !== 'none') {
        target.set('fill', rgbaStr(fillRgb, alpha));
      } else {
        target.set('opacity', clamp01(origOpacity * alpha));
      }
    } else if (params.scope === 'outline') {
      target.set('opacity', origOpacity);
      if (baseMeta.origStroke && baseMeta.origStroke !== 'transparent' && baseMeta.origStroke !== 'none') {
        target.set('stroke', rgbaStr(strokeRgb, alpha));
      } else {
        target.set('opacity', clamp01(origOpacity * alpha));
      }
    }
  } else if (
    params.type === 'fountain' &&
    (params.fountainShape === 'linear' || params.fountainShape === 'elliptical')
  ) {
    if (canTintFill(target)) {
      target.set('opacity', origOpacity);
      if (params.scope === 'fill' || params.scope === 'all') {
        target.set('fill', buildFountainGradient(target, fillRgb, params));
      }
      if (
        (params.scope === 'outline' || params.scope === 'all') &&
        baseMeta.origStroke &&
        baseMeta.origStroke !== 'transparent' &&
        baseMeta.origStroke !== 'none'
      ) {
        target.set('stroke', buildFountainGradient(target, strokeRgb, params));
      }
    } else {
      target.set('opacity', clamp01(origOpacity * (1 - avgTransPct / 100)));
    }
  } else {
    // Conical, Rectangular, Vector Pattern, Bitmap Pattern, Two-Color Pattern, Texture
    if (canTintFill(target)) {
      target.set('opacity', origOpacity);
      const isTilingPattern =
        params.type === 'vector_pattern' ||
        params.type === 'bitmap_pattern' ||
        params.type === 'two_color_pattern' ||
        params.type === 'texture';
      const repeatMode = isTilingPattern || params.edgePad ? 'repeat' : 'no-repeat';
      if (params.scope === 'fill' || params.scope === 'all') {
        const maskCanvas = createMaskPatternCanvas(
          fillRgb,
          params,
          target.width || 128,
          target.height || 128
        );
        target.set(
          'fill',
          new fabric.Pattern({
            source: maskCanvas,
            repeat: repeatMode,
          })
        );
      }
      if (
        (params.scope === 'outline' || params.scope === 'all') &&
        baseMeta.origStroke &&
        baseMeta.origStroke !== 'transparent' &&
        baseMeta.origStroke !== 'none'
      ) {
        target.set('stroke', rgbaStr(strokeRgb, 1 - avgTransPct / 100));
      }
    } else {
      target.set('opacity', clamp01(origOpacity * (1 - avgTransPct / 100)));
    }
  }

  target.set({ objectCaching: false, noScaleCache: true });
  target.transparencyConfig = {
    params: { ...params },
    origOpacity: baseMeta.origOpacity,
    origComposite: baseMeta.origComposite,
    origFill: baseMeta.origFill,
    origStroke: baseMeta.origStroke,
    origFillObj: baseMeta.origFillObj,
  } satisfies TransparencyConfigMeta;
  target.set('dirty', true);
  target.setCoords?.();
  canvas?.requestRenderAll();
}

export function extractTransparencyParams(target: any, fallback: TransparencyParams): TransparencyParams {
  const cfg = target?.transparencyConfig as TransparencyConfigMeta | undefined;
  if (cfg?.params) {
    return { ...DEFAULT_TRANSPARENCY_PARAMS, ...cfg.params };
  }
  if (target) {
    const op = typeof target.opacity === 'number' ? target.opacity : 1;
    const pct = Math.round((1 - clamp01(op)) * 100);
    if (pct > 0) {
      return {
        ...fallback,
        type: 'uniform',
        startTransparency: pct,
      };
    }
  }
  return fallback;
}
