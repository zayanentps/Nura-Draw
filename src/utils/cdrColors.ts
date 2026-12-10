import { getPaletteTable } from './cdrPalettes';

export interface CdrColor {
  colorModel: number;
  colorPalette: number;
  colorValue: number;
}

export interface BinaryCursor {
  readU8(): number;
  readU16(bigEndian?: boolean): number;
  readU32(bigEndian?: boolean): number;
  seek(offset: number, fromCurrent?: boolean): void;
}

function clampByte(n: number): number {
  return Math.max(0, Math.min(255, Math.round(n)));
}

export function rgbTupleToHex(r: number, g: number, b: number): string {
  return `#${clampByte(r).toString(16).padStart(2, '0')}${clampByte(g)
    .toString(16)
    .padStart(2, '0')}${clampByte(b).toString(16).padStart(2, '0')}`;
}

export function cmyk100ToRgb(c: number, m: number, y: number, k: number): [number, number, number] {
  const cn = Math.max(0, Math.min(1, c / 100));
  const mn = Math.max(0, Math.min(1, m / 100));
  const yn = Math.max(0, Math.min(1, y / 100));
  const kn = Math.max(0, Math.min(1, k / 100));
  return [
    clampByte(255 * (1 - cn) * (1 - kn)),
    clampByte(255 * (1 - mn) * (1 - kn)),
    clampByte(255 * (1 - yn) * (1 - kn)),
  ];
}

function labToRgb(L: number, a: number, b: number): [number, number, number] {
  const fy = (L + 16) / 116;
  const fx = a / 500 + fy;
  const fz = fy - b / 200;
  const cube = (t: number) => (t > 0.206897 ? t * t * t : (t - 16 / 116) / 7.787);
  const x = 0.95047 * cube(fx);
  const y = 1.0 * cube(fy);
  const z = 1.08883 * cube(fz);
  const compand = (u: number) =>
    u <= 0.0031308 ? 12.92 * u : 1.055 * Math.pow(Math.max(0, u), 1 / 2.4) - 0.055;
  return [
    clampByte(compand(3.2406 * x - 1.5372 * y - 0.4986 * z) * 255),
    clampByte(compand(-0.9689 * x + 1.8758 * y + 0.0415 * z) * 255),
    clampByte(compand(0.0557 * x - 0.204 * y + 1.057 * z) * 255),
  ];
}

function resolvePalette19Lookup(
  paletteHex: string,
  ix: number,
  zeroBased: boolean
): [number, number, number, number] | null {
  const idx = zeroBased ? ix : ix - 1;
  if (idx < 0) return null;
  const tc = getPaletteTable(`palette_19_${paletteHex}_C`);
  const tm = getPaletteTable(`palette_19_${paletteHex}_M`);
  const ty = getPaletteTable(`palette_19_${paletteHex}_Y`);
  const tk = getPaletteTable(`palette_19_${paletteHex}_K`);
  if (!tc || !tm || !ty || !tk) return null;
  if (idx >= tc.length || idx >= tm.length || idx >= ty.length || idx >= tk.length) return null;
  return [tc[idx], tm[idx], ty[idx], tk[idx]];
}

function resolvePalette19RgbLookup(
  paletteHex: string,
  ix: number
): [number, number, number] | null {
  const idx = ix - 1;
  if (idx < 0) return null;
  const tr = getPaletteTable(`palette_19_${paletteHex}_R`);
  const tg = getPaletteTable(`palette_19_${paletteHex}_G`);
  const tb = getPaletteTable(`palette_19_${paletteHex}_B`);
  if (!tr || !tg || !tb) return null;
  if (idx >= tr.length || idx >= tg.length || idx >= tb.length) return null;
  return [tr[idx], tg[idx], tb[idx]];
}

function resolvePaletteLabLookup(
  prefix: string,
  ix: number
): [number, number, number] | null {
  const idx = ix - 1;
  if (idx < 0) return null;
  const tl = getPaletteTable(`palette_${prefix}_L`);
  const ta = getPaletteTable(`palette_${prefix}_A`);
  const tb = getPaletteTable(`palette_${prefix}_B`);
  if (!tl || !ta || !tb) return null;
  if (idx >= tl.length || idx >= ta.length || idx >= tb.length) return null;
  return [tl[idx], ta[idx], tb[idx]];
}

export function resolveColorPalette(color: CdrColor): CdrColor {
  const ix = color.colorValue & 0xffff;
  const tint = (color.colorValue >>> 16) & 0xffff;

  if (color.colorModel === 0x19) {
    const cmykPalettes: Record<number, { hex: string; zeroBased?: boolean }> = {
      0x03: { hex: '03' },
      0x08: { hex: '08' },
      0x0a: { hex: '0A' },
      0x0b: { hex: '0B' },
      0x11: { hex: '11' },
      0x12: { hex: '12' },
      0x14: { hex: '14' },
      0x15: { hex: '15' },
      0x16: { hex: '16' },
      0x17: { hex: '17' },
      0x1a: { hex: '1A', zeroBased: true },
      0x1b: { hex: '1B', zeroBased: true },
      0x1c: { hex: '1C', zeroBased: true },
      0x1d: { hex: '1D', zeroBased: true },
      0x23: { hex: '23' },
      0x24: { hex: '24' },
      0x25: { hex: '25' },
    };

    const cmykMeta = cmykPalettes[color.colorPalette];
    if (cmykMeta) {
      const cmyk = resolvePalette19Lookup(cmykMeta.hex, ix, Boolean(cmykMeta.zeroBased)) || [0, 0, 0, 100];
      const cyan = Math.floor((tint * cmyk[0]) / 100) & 0xff;
      const magenta = Math.floor((tint * cmyk[1]) / 100) & 0xff;
      const yellow = Math.floor((tint * cmyk[2]) / 100) & 0xff;
      const black = Math.floor((tint * cmyk[3]) / 100) & 0xff;
      return {
        colorModel: 0x02,
        colorPalette: 0,
        colorValue: (cyan | (magenta << 8) | (yellow << 16) | (black << 24)) >>> 0,
      };
    }

    if (color.colorPalette === 0x1e || color.colorPalette === 0x1f || color.colorPalette === 0x20) {
      const hex = color.colorPalette === 0x1e ? '1E' : color.colorPalette === 0x1f ? '1F' : '20';
      const rgb = resolvePalette19RgbLookup(hex, ix) || [0, 0, 0];
      const red = Math.floor((tint * rgb[0] + 255 * (100 - tint)) / 100) & 0xff;
      const green = Math.floor((tint * rgb[1] + 255 * (100 - tint)) / 100) & 0xff;
      const blue = Math.floor((tint * rgb[2] + 255 * (100 - tint)) / 100) & 0xff;
      return {
        colorModel: 0x05,
        colorPalette: 0,
        colorValue: (red | (green << 8) | (blue << 16)) >>> 0,
      };
    }

    if (color.colorPalette === 0x09) {
      const lab = resolvePaletteLabLookup('19_09', ix);
      if (lab) {
        return {
          colorModel: 0x12,
          colorPalette: 0,
          colorValue: (lab[0] | (lab[1] << 8) | (lab[2] << 16)) >>> 0,
        };
      }
    }
  } else if (color.colorModel === 0x0e) {
    const labHex =
      color.colorPalette === 0x0c
        ? '0E_0C'
        : color.colorPalette === 0x18
        ? '0E_18'
        : color.colorPalette === 0x21
        ? '0E_21'
        : null;
    if (labHex) {
      const lab = resolvePaletteLabLookup(labHex, ix);
      if (lab) {
        return {
          colorModel: 0x12,
          colorPalette: 0,
          colorValue: (lab[0] | (lab[1] << 8) | (lab[2] << 16)) >>> 0,
        };
      }
    }
  }

  return color;
}

export function readCdrColor(cursor: BinaryCursor, version: number, bigEndian = false): CdrColor {
  let colorModel = 0;
  let colorPalette = 0;
  let colorValue = 0;

  if (version >= 500) {
    colorModel = cursor.readU16(bigEndian);
    if (colorModel === 0x01 && version >= 1300) {
      colorModel = 0x19;
    }
    if (colorModel === 0x1e) {
      colorModel = 0x19;
      colorPalette = 0x1e;
      cursor.seek(6, true);
    } else {
      colorPalette = cursor.readU16(bigEndian);
      cursor.seek(4, true);
    }
    colorValue = cursor.readU32(bigEndian);
  } else if (version >= 400) {
    colorModel = cursor.readU16(bigEndian);
    const c = cursor.readU16(bigEndian);
    const m = cursor.readU16(bigEndian);
    const y = cursor.readU16(bigEndian);
    const k = cursor.readU16(bigEndian);
    colorValue = ((c & 0xff) | ((m & 0xff) << 8) | ((y & 0xff) << 16) | ((k & 0xff) << 24)) >>> 0;
    cursor.seek(2, true);
  } else {
    colorModel = cursor.readU8();
    colorValue = cursor.readU32(bigEndian);
  }

  return resolveColorPalette({ colorModel, colorPalette, colorValue });
}

export function cdrColorToRgbInt(
  color: CdrColor,
  documentPalette?: Map<number, CdrColor>
): number {
  let model = color.colorModel;
  let val = color.colorValue >>> 0;

  if (model === 0x19 && documentPalette) {
    const idx = val & 0xffff;
    const docCol = documentPalette.get(idx);
    if (docCol) {
      model = docCol.colorModel;
      val = docCol.colorValue >>> 0;
    }
  }

  const col0 = val & 0xff;
  const col1 = (val >>> 8) & 0xff;
  const col2 = (val >>> 16) & 0xff;
  const col3 = (val >>> 24) & 0xff;

  let red = 0;
  let green = 0;
  let blue = 0;

  switch (model) {
    case 0x00: {
      // Pantone palette in CDR 1/2 (Waldo)
      const pantoneIndex = (col1 << 8) | col0;
      const sat = Math.min(1.0, ((col3 << 8) | col2) / 100.0);
      const tr = getPaletteTable('WaldoColorType0_R');
      const tg = getPaletteTable('WaldoColorType0_G');
      const tb = getPaletteTable('WaldoColorType0_B');
      let pr = 0;
      let pg = 0;
      let pb = 0;
      if (tr && tg && tb && pantoneIndex < tr.length && pantoneIndex < tg.length && pantoneIndex < tb.length) {
        pr = tr[pantoneIndex];
        pg = tg[pantoneIndex];
        pb = tb[pantoneIndex];
      }
      red = clampByte(255 * (1 - sat) + pr * sat);
      green = clampByte(255 * (1 - sat) + pg * sat);
      blue = clampByte(255 * (1 - sat) + pb * sat);
      break;
    }
    case 0x01:
    case 0x02:
    case 0x15: {
      [red, green, blue] = cmyk100ToRgb(col0, col1, col2, col3);
      break;
    }
    case 0x03:
    case 0x11: {
      [red, green, blue] = cmyk100ToRgb(
        (col0 * 100) / 255,
        (col1 * 100) / 255,
        (col2 * 100) / 255,
        (col3 * 100) / 255
      );
      break;
    }
    case 0x04: {
      red = 255 - col0;
      green = 255 - col1;
      blue = 255 - col2;
      break;
    }
    case 0x05: {
      red = col2;
      green = col1;
      blue = col0;
      break;
    }
    case 0x06: {
      let hue = (col1 << 8) | col0;
      const saturation = col2 / 255.0;
      const brightness = col3 / 255.0;
      while (hue > 360) hue -= 360;
      let satR = 0;
      let satG = 0;
      let satB = 0;
      if (hue < 120) {
        satR = (120 - hue) / 60.0;
        satG = hue / 60.0;
      } else if (hue < 240) {
        satG = (240 - hue) / 60.0;
        satB = (hue - 120) / 60.0;
      } else {
        satR = (hue - 240) / 60.0;
        satB = (360 - hue) / 60.0;
      }
      red = clampByte(255 * (1 - saturation + saturation * Math.min(1, satR)) * brightness);
      green = clampByte(255 * (1 - saturation + saturation * Math.min(1, satG)) * brightness);
      blue = clampByte(255 * (1 - saturation + saturation * Math.min(1, satB)) * brightness);
      break;
    }
    case 0x07: {
      let hue = (col1 << 8) | col0;
      const lightness = col2 / 255.0;
      const saturation = col3 / 255.0;
      while (hue > 360) hue -= 360;
      let satR = 0;
      let satG = 0;
      let satB = 0;
      if (hue < 120) {
        satR = (120 - hue) / 60.0;
        satG = hue / 60.0;
      } else if (hue < 240) {
        satG = (240 - hue) / 60.0;
        satB = (hue - 120) / 60.0;
      } else {
        satR = (hue - 240) / 60.0;
        satB = (360 - hue) / 60.0;
      }
      const tmpR = 2 * saturation * Math.min(1, satR) + 1 - saturation;
      const tmpG = 2 * saturation * Math.min(1, satG) + 1 - saturation;
      const tmpB = 2 * saturation * Math.min(1, satB) + 1 - saturation;
      if (lightness < 0.5) {
        red = clampByte(255 * lightness * tmpR);
        green = clampByte(255 * lightness * tmpG);
        blue = clampByte(255 * lightness * tmpB);
      } else {
        red = clampByte(255 * ((1 - lightness) * tmpR + 2 * lightness - 1));
        green = clampByte(255 * ((1 - lightness) * tmpG + 2 * lightness - 1));
        blue = clampByte(255 * ((1 - lightness) * tmpB + 2 * lightness - 1));
      }
      break;
    }
    case 0x08: {
      red = col0 ? 0 : 255;
      green = col0 ? 0 : 255;
      blue = col0 ? 0 : 255;
      break;
    }
    case 0x09: {
      red = col0;
      green = col0;
      blue = col0;
      break;
    }
    case 0x0b: {
      let y = col0 - 100.0;
      y = (y < 0 ? y / 100.0 : y / 155.0) * 0.5 + 0.5;
      let i = col1 - 100.0;
      i = (i <= 0 ? i / 100.0 : i / 155.0) * 0.5957;
      let q = col2 - 100.0;
      q = (q <= 0 ? q / 100.0 : q / 155.0) * 0.5226;
      const rr = Math.max(0, Math.min(1, y + 0.9563 * i + 0.621 * q));
      const gg = Math.max(0, Math.min(1, y - 0.2127 * i - 0.6474 * q));
      const bb = Math.max(0, Math.min(1, y - 1.107 * i + 1.7046 * q));
      red = clampByte(255 * rr);
      green = clampByte(255 * gg);
      blue = clampByte(255 * bb);
      break;
    }
    case 0x0c: {
      const a = col1 >= 128 ? col1 - 256 : col1;
      const b = col2 >= 128 ? col2 - 256 : col2;
      [red, green, blue] = labToRgb((col0 * 100) / 255, a, b);
      break;
    }
    case 0x12: {
      const a = col1 - 128;
      const b = col2 - 128;
      [red, green, blue] = labToRgb((col0 * 100) / 255, a, b);
      break;
    }
    case 0x14: {
      const v = clampByte((255 * col0) / 100);
      red = v;
      green = v;
      blue = v;
      break;
    }
    default:
      break;
  }

  return ((red << 16) | (green << 8) | blue) >>> 0;
}

export function cdrColorToHex(
  color: CdrColor,
  documentPalette?: Map<number, CdrColor>
): string {
  const rgb = cdrColorToRgbInt(color, documentPalette);
  const r = (rgb >>> 16) & 0xff;
  const g = (rgb >>> 8) & 0xff;
  const b = rgb & 0xff;
  return rgbTupleToHex(r, g, b);
}

const CMODEL_MAP: Record<string, number> = {
  CMYK: 2,
  CMYK100: 2,
  CMYK255: 3,
  RGB255: 5,
  HSB: 6,
  HLS: 7,
  GRAY255: 9,
  YIQ255: 11,
  LAB: 12,
  PANTONEHX: 14,
  LAB255: 18,
  REGCOLOR: 20,
  SPOT: 25,
};

const CPALETTE_MAP: Record<string, number> = {
  USER: 5,
  FOCTONE: 8,
  DUPONT: 9,
  TOYO: 10,
  DIC: 11,
  PAN_HEX: 12,
  HKS: 0x17,
  HKS_K: 0x1a,
  HKS_N: 0x1b,
  HKS_Z: 0x1c,
  HKS_E: 0x1d,
};

export function parseCdrColorString(
  raw: string
): { color: CdrColor; opacity: number } | null {
  if (!raw || typeof raw !== 'string') return null;

  // Handle fallback spot colour strings separated by "~,"
  const tildeIdx = raw.indexOf('~,~,');
  if (tildeIdx >= 0) {
    const after = raw.slice(tildeIdx + 4).trim();
    if (after) {
      const fb = parseCdrColorString(after);
      if (fb) return fb;
    }
  }
  const altFallback = raw.split('~,').find((seg, i) => i > 0 && /^[A-Z0-9_]+,/.test(seg.trim()));
  if (altFallback) {
    const fb = parseCdrColorString(altFallback.trim());
    if (fb) return fb;
  }

  const parts = raw.split(',').map((s) => s.trim());
  if (parts.length < 3) return null;

  const modelKey = parts[0].toUpperCase();
  const palKey = parts[1].toUpperCase();
  const colorModel = CMODEL_MAP[modelKey] ?? 0;
  const colorPalette = CPALETTE_MAP[palKey] ?? 0;

  const vals: number[] = [];
  for (let i = 2; i < parts.length; i++) {
    if (/^\d+$/.test(parts[i])) {
      vals.push(parseInt(parts[i], 10));
    } else {
      break;
    }
  }

  let colorValue = 0;
  let opacity = 1.0;

  if (vals.length >= 5) {
    colorValue = ((vals[0] & 0xff) | ((vals[1] & 0xff) << 8) | ((vals[2] & 0xff) << 16) | ((vals[3] & 0xff) << 24)) >>> 0;
    opacity = vals[4] / 100.0;
  } else if (vals.length >= 4) {
    if (colorModel === 5) {
      colorValue = ((vals[2] & 0xff) | ((vals[1] & 0xff) << 8) | ((vals[0] & 0xff) << 16)) >>> 0;
    } else if (colorModel === 6 || colorModel === 7) {
      colorValue = ((vals[0] & 0xffff) | ((vals[1] & 0xff) << 16) | ((vals[2] & 0xff) << 24)) >>> 0;
    } else {
      colorValue = ((vals[0] & 0xff) | ((vals[1] & 0xff) << 8) | ((vals[2] & 0xff) << 16)) >>> 0;
    }
    opacity = vals[3] / 100.0;
  } else if (vals.length >= 2) {
    if (colorModel === 25 || colorModel === 14) {
      colorValue = (((vals[1] & 0xffff) << 16) | (vals[0] & 0xffff)) >>> 0;
    } else {
      colorValue = vals[0] >>> 0;
      opacity = vals[1] / 100.0;
    }
  } else if (vals.length >= 1) {
    colorValue = vals[0] >>> 0;
    opacity = 1.0;
  }

  const resolved = resolveColorPalette({ colorModel, colorPalette, colorValue });
  return { color: resolved, opacity: Math.max(0, Math.min(1, opacity)) };
}
