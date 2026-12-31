import * as fabric from 'fabric';

export type InteractiveFillMode =
  | 'none'
  | 'uniform'
  | 'linear'
  | 'elliptical'
  | 'conical'
  | 'rectangular';

export interface InteractiveFillConfig {
  mode: InteractiveFillMode;
  startColor: string;
  endColor: string;
  /** 5..95 midpoint balance along the fill vector (%) */
  midpoint: number;
  /** Normalized coords (0..1) relative to target local bbox */
  startX: number;
  startY: number;
  endX: number;
  endY: number;
  /** Edge repeat option for fountain fills */
  repeat?: boolean;
}

export const DEFAULT_INTERACTIVE_FILL_CONFIG: InteractiveFillConfig = {
  mode: 'linear',
  startColor: '#00a651',
  endColor: '#fff200',
  midpoint: 50,
  startX: 0.05,
  startY: 0.5,
  endX: 0.95,
  endY: 0.5,
  repeat: false,
};

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function normalizeHexColor(c: unknown, fallback = '#00a651'): string {
  if (typeof c !== 'string') return fallback;
  const s = c.trim();
  if (/^#[0-9a-f]{6}$/i.test(s)) return s.toLowerCase();
  if (/^#[0-9a-f]{3}$/i.test(s)) {
    return `#${s[1]}${s[1]}${s[2]}${s[2]}${s[3]}${s[3]}`.toLowerCase();
  }
  const m = s.match(/rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i);
  if (m) {
    const h = (n: number) => clamp(n, 0, 255).toString(16).padStart(2, '0');
    return `#${h(Number(m[1]))}${h(Number(m[2]))}${h(Number(m[3]))}`;
  }
  return fallback;
}

function hexToRgb(hex: string): [number, number, number] {
  const norm = normalizeHexColor(hex, '#000000');
  return [
    parseInt(norm.slice(1, 3), 16) || 0,
    parseInt(norm.slice(3, 5), 16) || 0,
    parseInt(norm.slice(5, 7), 16) || 0,
  ];
}

function lerpColorHex(aHex: string, bHex: string, t: number): string {
  const [ar, ag, ab] = hexToRgb(aHex);
  const [br, bg, bb] = hexToRgb(bHex);
  const f = clamp(t, 0, 1);
  const h = (v: number) => clamp(Math.round(v), 0, 255).toString(16).padStart(2, '0');
  return `#${h(ar + (br - ar) * f)}${h(ag + (bg - ag) * f)}${h(ab + (bb - ab) * f)}`;
}

/** Converts normalized [0..1] object bbox coords to scene coords */
export function interactiveFillNormToScene(
  target: fabric.FabricObject,
  nx: number,
  ny: number
): { x: number; y: number } {
  const w = Math.max(1, target.width || 100);
  const h = Math.max(1, target.height || 100);
  const lx = (nx - 0.5) * w;
  const ly = (ny - 0.5) * h;
  const pt = fabric.util.transformPoint(new fabric.Point(lx, ly), target.calcTransformMatrix());
  return { x: pt.x, y: pt.y };
}

/** Converts scene coords to normalized object bbox coords (can exceed [0..1] slightly for smooth dragging) */
export function sceneToInteractiveFillNorm(
  target: fabric.FabricObject,
  sx: number,
  sy: number
): { nx: number; ny: number } {
  const inv = fabric.util.invertTransform(target.calcTransformMatrix());
  const local = fabric.util.transformPoint(new fabric.Point(sx, sy), inv);
  const w = Math.max(1, target.width || 100);
  const h = Math.max(1, target.height || 100);
  return {
    nx: clamp(local.x / w + 0.5, -0.5, 1.5),
    ny: clamp(local.y / h + 0.5, -0.5, 1.5),
  };
}

export function getInteractiveFillHandlesScene(
  target: fabric.FabricObject,
  cfg: InteractiveFillConfig
): {
  start: { x: number; y: number };
  end: { x: number; y: number };
  mid: { x: number; y: number };
} {
  const start = interactiveFillNormToScene(target, cfg.startX, cfg.startY);
  const end = interactiveFillNormToScene(target, cfg.endX, cfg.endY);
  const t = clamp(cfg.midpoint / 100, 0.05, 0.95);
  return {
    start,
    end,
    mid: {
      x: start.x + (end.x - start.x) * t,
      y: start.y + (end.y - start.y) * t,
    },
  };
}

export function computeInteractiveFillAngleDeg(cfg: InteractiveFillConfig): number {
  const dx = cfg.endX - cfg.startX;
  const dy = cfg.endY - cfg.startY;
  if (Math.hypot(dx, dy) < 1e-4) return 0;
  let deg = (Math.atan2(dy, dx) * 180) / Math.PI;
  if (deg < 0) deg += 360;
  return Math.round(deg * 10) / 10;
}

export function rotateInteractiveFillByAngle(
  cfg: InteractiveFillConfig,
  angleDeg: number
): InteractiveFillConfig {
  const cx = (cfg.startX + cfg.endX) / 2;
  const cy = (cfg.startY + cfg.endY) / 2;
  const len = Math.max(0.25, Math.hypot(cfg.endX - cfg.startX, cfg.endY - cfg.startY));
  const rad = (angleDeg * Math.PI) / 180;
  const hx = (Math.cos(rad) * len) / 2;
  const hy = (Math.sin(rad) * len) / 2;
  return {
    ...cfg,
    startX: cx - hx,
    startY: cy - hy,
    endX: cx + hx,
    endY: cy + hy,
  };
}

export function extractInteractiveFillConfig(
  target: fabric.FabricObject | null,
  fallbackColor = '#00a651'
): InteractiveFillConfig {
  const saved = (target as any)?.interactiveFillConfig as Partial<InteractiveFillConfig> | undefined;
  if (saved && saved.mode) {
    return {
      ...DEFAULT_INTERACTIVE_FILL_CONFIG,
      ...saved,
      startColor: normalizeHexColor(saved.startColor, fallbackColor),
      endColor: normalizeHexColor(saved.endColor, '#ffffff'),
      midpoint: clamp(Number(saved.midpoint ?? 50), 5, 95),
    };
  }

  const fill = target?.fill as any;
  if (fill && typeof fill === 'object' && Array.isArray(fill.colorStops) && fill.colorStops.length >= 2) {
    const first = fill.colorStops[0];
    const last = fill.colorStops[fill.colorStops.length - 1];
    const isRadial = fill.type === 'radial';
    const unitsPct = fill.gradientUnits === 'percentage';
    const w = Math.max(1, target?.width || 100);
    const h = Math.max(1, target?.height || 100);
    const sx = unitsPct ? Number(fill.coords?.x1 ?? 0) : Number(fill.coords?.x1 ?? 0) / w;
    const sy = unitsPct ? Number(fill.coords?.y1 ?? 0.5) : Number(fill.coords?.y1 ?? h / 2) / h;
    const ex = isRadial
      ? sx + (unitsPct ? Number(fill.coords?.r2 ?? 0.5) : Number(fill.coords?.r2 ?? w / 2) / w)
      : unitsPct
      ? Number(fill.coords?.x2 ?? 1)
      : Number(fill.coords?.x2 ?? w) / w;
    const ey = isRadial
      ? sy
      : unitsPct
      ? Number(fill.coords?.y2 ?? 0.5)
      : Number(fill.coords?.y2 ?? h / 2) / h;

    return {
      mode: isRadial ? 'elliptical' : 'linear',
      startColor: normalizeHexColor(first.color, fallbackColor),
      endColor: normalizeHexColor(last.color, '#ffffff'),
      midpoint: 50,
      startX: clamp(sx, -0.5, 1.5),
      startY: clamp(sy, -0.5, 1.5),
      endX: clamp(ex, -0.5, 1.5),
      endY: clamp(ey, -0.5, 1.5),
    };
  }

  const solid =
    typeof fill === 'string' && fill !== 'transparent' && fill !== 'none'
      ? normalizeHexColor(fill, fallbackColor)
      : normalizeHexColor(fallbackColor, '#00a651');
  return {
    ...DEFAULT_INTERACTIVE_FILL_CONFIG,
    mode: fill === 'transparent' || fill === 'none' ? 'none' : 'linear',
    startColor: solid,
    endColor: solid === '#ffffff' ? '#0078d7' : '#ffffff',
  };
}

function buildPatternCanvasForFountain(
  target: fabric.FabricObject,
  cfg: InteractiveFillConfig
): HTMLCanvasElement {
  const c = document.createElement('canvas');
  const w = 512;
  const h = 512;
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  if (!ctx) return c;

  const [sr, sg, sb] = hexToRgb(cfg.startColor);
  const [er, eg, eb] = hexToRgb(cfg.endColor);
  const mid = clamp(cfg.midpoint / 100, 0.05, 0.95);
  const sx = cfg.startX * w;
  const sy = cfg.startY * h;
  const dx = (cfg.endX - cfg.startX) * w;
  const dy = (cfg.endY - cfg.startY) * h;
  const radius = Math.max(12, Math.hypot(dx, dy));
  const angOffset = Math.atan2(dy, dx);

  const img = ctx.createImageData(w, h);
  const data = img.data;

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let t = 0;
      if (cfg.mode === 'conical') {
        let a = Math.atan2(y - sy, x - sx) - angOffset;
        while (a < 0) a += Math.PI * 2;
        const norm = (a / (Math.PI * 2)) % 1;
        // Symmetrical conical sweep matching CorelDRAW
        const wave = norm <= 0.5 ? norm * 2 : (1 - norm) * 2;
        t = wave <= mid ? (wave / mid) * 0.5 : 0.5 + ((wave - mid) / Math.max(0.05, 1 - mid)) * 0.5;
      } else {
        // rectangular diamond/square fountain centered on startX/Y
        const cos = Math.cos(-angOffset);
        const sin = Math.sin(-angOffset);
        const rx = (x - sx) * cos - (y - sy) * sin;
        const ry = (x - sx) * sin + (y - sy) * cos;
        const d = Math.max(Math.abs(rx), Math.abs(ry)) / radius;
        const dClamped = cfg.repeat ? d % 1 : clamp(d, 0, 1);
        t = dClamped <= mid ? (dClamped / mid) * 0.5 : 0.5 + ((dClamped - mid) / Math.max(0.05, 1 - mid)) * 0.5;
      }
      t = clamp(t, 0, 1);
      const i = (y * w + x) * 4;
      data[i] = Math.round(sr + (er - sr) * t);
      data[i + 1] = Math.round(sg + (eg - sg) * t);
      data[i + 2] = Math.round(sb + (eb - sb) * t);
      data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  // Scale pattern back to object dimensions cleanly
  const out = document.createElement('canvas');
  const tw = Math.max(32, Math.round(target.width || 128));
  const th = Math.max(32, Math.round(target.height || 128));
  out.width = Math.min(512, tw * 2);
  out.height = Math.min(512, th * 2);
  const octx = out.getContext('2d');
  if (octx) {
    octx.drawImage(c, 0, 0, out.width, out.height);
  }
  return out;
}

export function applyInteractiveFillToTarget(
  canvas: fabric.Canvas | null,
  target: fabric.FabricObject,
  cfg: InteractiveFillConfig
): void {
  if (!target) return;

  const cleanCfg: InteractiveFillConfig = {
    ...cfg,
    startColor: normalizeHexColor(cfg.startColor, '#00a651'),
    endColor: normalizeHexColor(cfg.endColor, '#ffffff'),
    midpoint: clamp(Number(cfg.midpoint ?? 50), 5, 95),
  };

  if (cleanCfg.mode === 'none') {
    target.set({ fill: 'transparent', objectCaching: false, noScaleCache: true });
  } else if (cleanCfg.mode === 'uniform') {
    target.set({ fill: cleanCfg.startColor, objectCaching: false, noScaleCache: true });
  } else if (cleanCfg.mode === 'linear') {
    const mid = clamp(cleanCfg.midpoint / 100, 0.05, 0.95);
    const midColor = lerpColorHex(cleanCfg.startColor, cleanCfg.endColor, 0.5);
    const grad = new fabric.Gradient({
      type: 'linear',
      gradientUnits: 'percentage',
      coords: {
        x1: cleanCfg.startX,
        y1: cleanCfg.startY,
        x2: cleanCfg.endX,
        y2: cleanCfg.endY,
      },
      colorStops: [
        { offset: 0, color: cleanCfg.startColor },
        { offset: mid, color: midColor },
        { offset: 1, color: cleanCfg.endColor },
      ],
    });
    target.set({ fill: grad, objectCaching: false, noScaleCache: true });
  } else if (cleanCfg.mode === 'elliptical') {
    const mid = clamp(cleanCfg.midpoint / 100, 0.05, 0.95);
    const midColor = lerpColorHex(cleanCfg.startColor, cleanCfg.endColor, 0.5);
    const r = Math.max(0.05, Math.hypot(cleanCfg.endX - cleanCfg.startX, cleanCfg.endY - cleanCfg.startY));
    const grad = new fabric.Gradient({
      type: 'radial',
      gradientUnits: 'percentage',
      coords: {
        x1: cleanCfg.startX,
        y1: cleanCfg.startY,
        r1: 0,
        x2: cleanCfg.startX,
        y2: cleanCfg.startY,
        r2: r,
      },
      colorStops: [
        { offset: 0, color: cleanCfg.startColor },
        { offset: mid, color: midColor },
        { offset: 1, color: cleanCfg.endColor },
      ],
    });
    target.set({ fill: grad, objectCaching: false, noScaleCache: true });
  } else {
    // conical / rectangular high-DPI procedural pattern mapped across exact object bounds
    const patCanvas = buildPatternCanvasForFountain(target, cleanCfg);
    const tw = Math.max(1, target.width || 100);
    const th = Math.max(1, target.height || 100);
    const pattern = new fabric.Pattern({
      source: patCanvas,
      repeat: 'no-repeat',
      patternTransform: [tw / patCanvas.width, 0, 0, th / patCanvas.height, 0, 0],
    });
    target.set({ fill: pattern, objectCaching: false, noScaleCache: true });
  }

  (target as any).interactiveFillConfig = { ...cleanCfg };
  target.set('dirty', true);
  target.setCoords?.();
  canvas?.requestRenderAll();
}
