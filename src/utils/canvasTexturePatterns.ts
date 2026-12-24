export interface CanvasTextureDef {
  id: string;
  label: string;
}

export const CANVAS_TEXTURES: CanvasTextureDef[] = [
  { id: 'linen', label: 'Fine Linen' },
  { id: 'burlap', label: 'Heavy Burlap' },
  { id: 'cross_weave', label: 'Cross Weave' },
  { id: 'twill', label: 'Diagonal Twill' },
  { id: 'cotton_duck', label: 'Cotton Duck' },
  { id: 'slub', label: 'Slub Canvas' },
];

export const CANVAS_LUT_SIZE = 256;
export const CANVAS_LUT_MASK = CANVAS_LUT_SIZE - 1;

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function hash2(ix: number, iy: number, seed: number): number {
  let n =
    Math.imul(ix & CANVAS_LUT_MASK, 374761393) +
    Math.imul(iy & CANVAS_LUT_MASK, 668265263) +
    Math.imul(seed, 1442695041);
  n = (n ^ (n >>> 13)) >>> 0;
  n = Math.imul(n, 1274126177) >>> 0;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

// Wrap-safe 1D thread variation curve so tiles wrap seamlessly with zero visible borders
function periodicNoise1D(t: number, freq: number, seed: number): number {
  const x = t * freq;
  const i0 = Math.floor(x) % freq;
  const i0w = i0 < 0 ? i0 + freq : i0;
  const i1w = (i0w + 1) % freq;
  const f = x - Math.floor(x);
  const u = f * f * (3 - 2 * f);
  const v0 = hash2(i0w, seed, seed + 11);
  const v1 = hash2(i1w, seed, seed + 11);
  return v0 + (v1 - v0) * u;
}

function periodicNoise2D(u: number, v: number, freqX: number, freqY: number, seed: number): number {
  const x = u * freqX;
  const y = v * freqY;
  const ix0 = ((Math.floor(x) % freqX) + freqX) % freqX;
  const iy0 = ((Math.floor(y) % freqY) + freqY) % freqY;
  const ix1 = (ix0 + 1) % freqX;
  const iy1 = (iy0 + 1) % freqY;
  const fx = x - Math.floor(x);
  const fy = y - Math.floor(y);
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);
  const n00 = hash2(ix0, iy0, seed);
  const n10 = hash2(ix1, iy0, seed);
  const n01 = hash2(ix0, iy1, seed);
  const n11 = hash2(ix1, iy1, seed);
  const a = n00 + (n10 - n00) * sx;
  const b = n01 + (n11 - n01) * sx;
  return a + (b - a) * sy;
}

const mapCache = new Map<string, Float32Array>();
const thumbCache = new Map<string, string>();

/**
 * Generates a seamless 256×256 organic woven canvas heightmap (values in 0..1).
 * Cached so both the Properties thumbnail gallery and the effect engine share identical patterns.
 */
export function getCanvasTextureMap(textureId: string): Float32Array {
  const key = CANVAS_TEXTURES.some((t) => t.id === textureId) ? textureId : 'linen';
  const existing = mapCache.get(key);
  if (existing) return existing;

  const S = CANVAS_LUT_SIZE;
  const buf = new Float32Array(S * S);

  for (let y = 0; y < S; y++) {
    const v = y / S;
    const rowOff = y * S;
    for (let x = 0; x < S; x++) {
      const u = x / S;
      let val = 0.5;

      if (key === 'linen') {
        // Matches CorelDRAW's default Fine Linen canvas weave: prominent organic vertical warp + softer horizontal weft
        const warpThreads = 36;
        const weftThreads = 28;
        const warpIdx = Math.floor(u * warpThreads);
        const weftIdx = Math.floor(v * weftThreads);
        const warpJitter = (periodicNoise1D(v, 10, warpIdx + 3) - 0.5) * 0.22;
        const weftJitter = (periodicNoise1D(u, 8, weftIdx + 73) - 0.5) * 0.16;

        const wu = Math.sin((u * warpThreads + warpJitter) * Math.PI * 2) * 0.5 + 0.5;
        const wv = Math.sin((v * weftThreads + weftJitter) * Math.PI * 2) * 0.5 + 0.5;

        // Slight yarn thickness & brightness variation per thread + slub knots
        const warpVar = 0.72 + periodicNoise1D(u, warpThreads, 19) * 0.34;
        const weftVar = 0.78 + periodicNoise1D(v, weftThreads, 53) * 0.26;
        const slubV = Math.pow(periodicNoise2D(u, v, 32, 8, 91), 2.2) * 0.26;
        const slubH = Math.pow(periodicNoise2D(u, v, 10, 24, 131), 2.5) * 0.18;

        // Plain-weave over/under alternation creates natural recessed dark crevices
        const over = ((warpIdx + weftIdx) & 1) === 0;
        const warpCrown = Math.pow(wu, 0.72) * warpVar;
        const weftCrown = Math.pow(wv, 0.85) * weftVar;
        const woven = over
          ? warpCrown * 0.7 + weftCrown * 0.38
          : weftCrown * 0.58 + warpCrown * 0.44;
        const grain = (periodicNoise2D(u, v, 64, 64, 173) - 0.5) * 0.14;
        val = 0.14 + woven * 0.72 + slubV - slubH * 0.45 + grain;
      } else if (key === 'burlap') {
        const freqX = 16;
        const freqY = 16;
        const wx = Math.floor(u * freqX);
        const wy = Math.floor(v * freqY);
        const jx = (periodicNoise1D(v, 8, wx + 21) - 0.5) * 0.14;
        const jy = (periodicNoise1D(u, 8, wy + 57) - 0.5) * 0.14;
        const su = Math.pow(Math.sin((u * freqX + jx) * Math.PI * 2) * 0.5 + 0.5, 0.65);
        const sv = Math.pow(Math.sin((v * freqY + jy) * Math.PI * 2) * 0.5 + 0.5, 0.65);
        const over = ((wx + wy) & 1) === 0;
        const thread = over ? Math.max(su * 0.95, sv * 0.42) : Math.max(sv * 0.95, su * 0.42);
        const grain = (periodicNoise2D(u, v, 48, 48, 211) - 0.5) * 0.18;
        val = 0.08 + thread * 0.84 + grain;
      } else if (key === 'cross_weave') {
        const freq = 24;
        const wx = Math.floor(u * freq);
        const wy = Math.floor(v * freq);
        const su = Math.pow(Math.sin(u * freq * Math.PI * 2) * 0.5 + 0.5, 0.8);
        const sv = Math.pow(Math.sin(v * freq * Math.PI * 2) * 0.5 + 0.5, 0.8);
        const checker = ((Math.floor(wx * 0.5) + Math.floor(wy * 0.5)) & 1) === 0;
        const strand = checker ? su * 0.78 + sv * 0.25 : sv * 0.78 + su * 0.25;
        const fine = (periodicNoise2D(u, v, 56, 56, 149) - 0.5) * 0.1;
        val = 0.16 + strand * 0.74 + fine;
      } else if (key === 'twill') {
        const diagA = Math.sin((u * 28 + v * 28) * Math.PI * 2) * 0.5 + 0.5;
        const diagB = Math.sin((u * 28 - v * 28) * Math.PI * 2) * 0.5 + 0.5;
        const ridge = Math.pow(diagA, 0.72) * 0.78 + diagB * 0.18;
        const grain = (periodicNoise2D(u, v, 48, 48, 67) - 0.5) * 0.16;
        val = 0.14 + ridge * 0.76 + grain;
      } else if (key === 'cotton_duck') {
        const freqX = 42;
        const freqY = 40;
        const su = Math.sin(u * freqX * Math.PI * 2) * 0.5 + 0.5;
        const sv = Math.sin(v * freqY * Math.PI * 2) * 0.5 + 0.5;
        const over = ((Math.floor(u * freqX) + Math.floor(v * freqY)) & 1) === 0;
        const woven = over ? su * 0.6 + sv * 0.42 : sv * 0.6 + su * 0.42;
        const soft = (periodicNoise2D(u, v, 32, 32, 83) - 0.5) * 0.18;
        val = 0.22 + woven * 0.64 + soft;
      } else {
        // Slub Canvas: horizontal & vertical uneven raw linen yarns
        const warp = Math.pow(Math.sin(u * 30 * Math.PI * 2) * 0.5 + 0.5, 0.85);
        const weft = Math.pow(Math.sin(v * 20 * Math.PI * 2) * 0.5 + 0.5, 0.8);
        const streakH = periodicNoise2D(u, v, 4, 28, 37) * 0.42;
        const streakV = periodicNoise2D(u, v, 28, 4, 59) * 0.36;
        const pits = (periodicNoise2D(u, v, 64, 64, 193) - 0.5) * 0.2;
        val = 0.18 + warp * 0.34 + weft * 0.32 + streakH * 0.36 + streakV * 0.32 - 0.22 + pits;
      }

      buf[rowOff + x] = clamp01(val);
    }
  }

  mapCache.set(key, buf);
  return buf;
}

/**
 * Generates a cached grayscale thumbnail data URL for the Texture gallery in Properties Docker.
 */
export function getCanvasTextureThumbUrl(textureId: string): string {
  const key = CANVAS_TEXTURES.some((t) => t.id === textureId) ? textureId : 'linen';
  const cached = thumbCache.get(key);
  if (cached) return cached;
  if (typeof document === 'undefined') return '';

  const map = getCanvasTextureMap(key);
  const c = document.createElement('canvas');
  c.width = CANVAS_LUT_SIZE;
  c.height = CANVAS_LUT_SIZE;
  const ctx = c.getContext('2d')!;
  const img = ctx.createImageData(CANVAS_LUT_SIZE, CANVAS_LUT_SIZE);
  const d = img.data;
  for (let i = 0; i < map.length; i++) {
    // Stretch slightly around mid-gray so the swatch matches CorelDRAW's crisp canvas preview
    const v = Math.round(clamp01(0.18 + map[i] * 0.72) * 255);
    const p = i * 4;
    d[p] = v;
    d[p + 1] = v;
    d[p + 2] = v;
    d[p + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  const url = c.toDataURL('image/png');
  thumbCache.set(key, url);
  return url;
}
