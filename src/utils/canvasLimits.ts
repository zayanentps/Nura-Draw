export const HISTORY_MAX_STEPS = 50;
export const HISTORY_MIN_STEPS = 3;
export const HISTORY_MAX_BYTES = 120 * 1024 * 1024; // 120 MB soft RAM budget for undo history
export const MAX_EXPORT_DPI = 2400;
export const BASE_CSS_DPI = 96;
export const MAX_EXPORT_MULTIPLIER = MAX_EXPORT_DPI / BASE_CSS_DPI; // 25x
export const EXPORT_TILE_SIZE = 2048;

let cachedMaxSide: number | null = null;

/**
 * Probes the maximum 2D canvas side length supported by the current browser/GPU.
 * Desktop Chromium typically supports 16,384 px; Safari/mobile may be 8,192 or 4,096 px.
 */
export function probeMaxCanvasDimension(): number {
  if (cachedMaxSide !== null) return cachedMaxSide;
  if (typeof document === 'undefined') {
    cachedMaxSide = 8192;
    return cachedMaxSide;
  }

  const candidates = [16384, 12288, 8192, 4096];
  for (const size of candidates) {
    try {
      const c = document.createElement('canvas');
      c.width = size;
      c.height = 1;
      const ctx = c.getContext('2d');
      if (ctx) {
        ctx.fillStyle = '#000';
        ctx.fillRect(size - 1, 0, 1, 1);
        const px = ctx.getImageData(size - 1, 0, 1, 1).data;
        c.width = 0;
        c.height = 0;
        if (px[3] === 255) {
          cachedMaxSide = size;
          return size;
        }
      }
      c.width = 0;
      c.height = 0;
    } catch {
      // Try next smaller size
    }
  }
  cachedMaxSide = 4096;
  return cachedMaxSide;
}

/**
 * Conservative total pixel area limit to avoid tab OOM crashes during raster export.
 * Respects deviceMemory hints when available.
 */
export function getSafeMaxTotalPixels(): number {
  const deviceMemGb =
    typeof navigator !== 'undefined' && 'deviceMemory' in navigator
      ? Number((navigator as any).deviceMemory) || 4
      : 4;
  if (deviceMemGb >= 8) return 220_000_000; // ~220 MP (e.g. ~14800 x 14800)
  if (deviceMemGb >= 4) return 140_000_000; // ~140 MP (e.g. ~11800 x 11800)
  return 64_000_000; // ~64 MP (e.g. 8000 x 8000)
}

export interface SafeExportResolution {
  multiplier: number;
  outWidth: number;
  outHeight: number;
  effectiveDpi: number;
  maxAllowedDpi: number;
  totalMegapixels: number;
  estimatedRawMB: number;
  clamped: boolean;
  maxSide: number;
}

/**
 * Computes the highest safe raster output dimensions and multiplier within both
 * browser max canvas side length and total pixel area budgets.
 */
export function computeSafeExportScale(
  width: number,
  height: number,
  requestedMultiplier: number
): SafeExportResolution {
  const safeW = Math.max(1, width);
  const safeH = Math.max(1, height);
  const maxSide = probeMaxCanvasDimension();
  const maxPixels = getSafeMaxTotalPixels();

  const maxMultBySide = Math.min(maxSide / safeW, maxSide / safeH);
  const maxMultByArea = Math.sqrt(maxPixels / (safeW * safeH));
  const hardwareMaxMult = Math.max(0.1, Math.min(MAX_EXPORT_MULTIPLIER, maxMultBySide, maxMultByArea));

  const req = Math.max(0.1, Number.isFinite(requestedMultiplier) ? requestedMultiplier : 1);
  const clamped = req > hardwareMaxMult + 1e-4;
  const finalMult = clamped ? hardwareMaxMult : req;

  const outWidth = Math.max(1, Math.min(maxSide, Math.round(safeW * finalMult)));
  const outHeight = Math.max(1, Math.min(maxSide, Math.round(safeH * finalMult)));
  const totalPixels = outWidth * outHeight;

  return {
    multiplier: finalMult,
    outWidth,
    outHeight,
    effectiveDpi: Math.round(finalMult * BASE_CSS_DPI),
    maxAllowedDpi: Math.max(36, Math.floor(hardwareMaxMult * BASE_CSS_DPI)),
    totalMegapixels: Math.round((totalPixels / 1_000_000) * 10) / 10,
    estimatedRawMB: Math.round(((totalPixels * 4) / (1024 * 1024)) * 10) / 10,
    clamped,
    maxSide,
  };
}

/** Releases backing GPU/RAM memory allocated to a temporary HTMLCanvasElement. */
export function releaseCanvas(el: HTMLCanvasElement | null | undefined): void {
  if (!el) return;
  try {
    el.width = 0;
    el.height = 0;
  } catch {
    // Ignore release errors
  }
}

/** Fast UTF-16 in-memory byte estimate for JS strings (used by undo history budget). */
export function estimateStringBytes(str: string): number {
  return str.length * 2;
}
