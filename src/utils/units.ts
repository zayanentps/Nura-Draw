export type UnitType = 'in' | 'mm' | 'cm' | 'px' | 'pt' | 'pc' | 'ft' | 'm' | 'yd';

export type PagePreset =
  | 'Letter'
  | 'Legal'
  | 'Tabloid'
  | 'A3'
  | 'A4'
  | 'A5'
  | 'A6'
  | 'B4'
  | 'B5'
  | 'BusinessCard'
  | 'BusinessCardEuro'
  | 'Postcard'
  | 'EnvelopeDL'
  | 'FHD'
  | 'UHD4K'
  | 'InstagramPost'
  | 'InstagramStory'
  | 'FacebookCover'
  | 'YouTubeThumbnail'
  | 'TwitterHeader'
  | 'Custom';

export interface UnitInfo {
  id: UnitType;
  label: string;
  symbol: string;
  pxPerUnit: number; // At standard 96 DPI: 1 inch = 96 px
  decimals: number;
  step: number;
}

// 96 CSS pixels per inch standard
export const UNITS_DATA: Record<UnitType, UnitInfo> = {
  in: {
    id: 'in',
    label: 'Inches',
    symbol: '"',
    pxPerUnit: 96,
    decimals: 3,
    step: 0.1,
  },
  mm: {
    id: 'mm',
    label: 'Millimeters',
    symbol: 'mm',
    pxPerUnit: 96 / 25.4, // ~3.7795 px
    decimals: 1,
    step: 1,
  },
  cm: {
    id: 'cm',
    label: 'Centimeters',
    symbol: 'cm',
    pxPerUnit: 96 / 2.54, // ~37.795 px
    decimals: 2,
    step: 0.5,
  },
  px: {
    id: 'px',
    label: 'Pixels',
    symbol: 'px',
    pxPerUnit: 1,
    decimals: 0,
    step: 10,
  },
  pt: {
    id: 'pt',
    label: 'Points (1/72")',
    symbol: 'pt',
    pxPerUnit: 96 / 72, // 4/3 px
    decimals: 1,
    step: 1,
  },
  pc: {
    id: 'pc',
    label: 'Picas (12 pt)',
    symbol: 'pc',
    pxPerUnit: 16, // 12 * (4/3)
    decimals: 2,
    step: 0.5,
  },
  ft: {
    id: 'ft',
    label: 'Feet',
    symbol: 'ft',
    pxPerUnit: 96 * 12, // 1152 px
    decimals: 3,
    step: 0.1,
  },
  m: {
    id: 'm',
    label: 'Meters',
    symbol: 'm',
    pxPerUnit: (96 / 2.54) * 100, // 3779.528 px
    decimals: 3,
    step: 0.05,
  },
  yd: {
    id: 'yd',
    label: 'Yards',
    symbol: 'yd',
    pxPerUnit: 96 * 36, // 3456 px
    decimals: 3,
    step: 0.1,
  },
};

export const ALL_UNITS: UnitInfo[] = [
  UNITS_DATA.in,
  UNITS_DATA.mm,
  UNITS_DATA.cm,
  UNITS_DATA.px,
  UNITS_DATA.pt,
  UNITS_DATA.pc,
  UNITS_DATA.ft,
  UNITS_DATA.m,
  UNITS_DATA.yd,
];

// Convert pixels to given unit
export function pxToUnit(px: number, unit: UnitType, decimals?: number): number {
  const info = UNITS_DATA[unit] || UNITS_DATA.px;
  const val = px / info.pxPerUnit;
  const dec = decimals !== undefined ? decimals : info.decimals;
  return Number(val.toFixed(dec));
}

// Convert given unit to pixels
export function unitToPx(val: number, unit: UnitType): number {
  const info = UNITS_DATA[unit] || UNITS_DATA.px;
  return val * info.pxPerUnit;
}

// Convert between any two units
export function convertUnit(val: number, from: UnitType, to: UnitType): number {
  if (from === to) return val;
  const px = unitToPx(val, from);
  return pxToUnit(px, to);
}

// Format number with unit symbol
export function formatWithUnit(val: number, unit: UnitType, decimals?: number): string {
  const num = pxToUnit(val, unit, decimals);
  const info = UNITS_DATA[unit] || UNITS_DATA.px;
  return `${num} ${info.symbol}`;
}

const UNIT_ALIASES: Record<string, UnitType> = {
  millimeters: 'mm',
  millimeter: 'mm',
  millimetres: 'mm',
  millimetre: 'mm',
  mm: 'mm',
  centimeters: 'cm',
  centimeter: 'cm',
  centimetres: 'cm',
  centimetre: 'cm',
  cm: 'cm',
  inches: 'in',
  inch: 'in',
  in: 'in',
  '"': 'in',
  pixels: 'px',
  pixel: 'px',
  px: 'px',
  points: 'pt',
  point: 'pt',
  pts: 'pt',
  pt: 'pt',
  picas: 'pc',
  pica: 'pc',
  pc: 'pc',
  feet: 'ft',
  foot: 'ft',
  ft: 'ft',
  "'": 'ft',
  meters: 'm',
  meter: 'm',
  metres: 'm',
  metre: 'm',
  m: 'm',
  yards: 'yd',
  yard: 'yd',
  yds: 'yd',
  yd: 'yd',
};

export function parseUnitToken(raw: string): UnitType | null {
  const cleaned = (raw || '').trim().replace(/[“”″]/g, '"').replace(/[‘’′]/g, "'").toLowerCase();
  return UNIT_ALIASES[cleaned] || null;
}

type MeasureToken =
  | { type: 'qty'; raw: number; unit: UnitType | null }
  | { type: 'op'; value: '+' | '-' | '*' | '/' }
  | { type: 'paren'; value: '(' | ')' };

function tokenizeMeasurementInput(raw: string): MeasureToken[] | null {
  const normalized = raw
    .replace(/[“”″]/g, '"')
    .replace(/[‘’′]/g, "'")
    .replace(/−/g, '-')
    .replace(/×/g, '*')
    .replace(/÷/g, '/')
    .trim();

  if (!normalized) return null;

  const tokens: MeasureToken[] = [];
  let i = 0;

  while (i < normalized.length) {
    const ch = normalized[i];
    if (/\s/.test(ch)) {
      i++;
      continue;
    }

    if ((ch >= '0' && ch <= '9') || (ch === '.' && i + 1 < normalized.length && normalized[i + 1] >= '0' && normalized[i + 1] <= '9')) {
      let end = i;
      let dotCount = 0;
      while (end < normalized.length && ((normalized[end] >= '0' && normalized[end] <= '9') || (normalized[end] === '.' && dotCount === 0))) {
        if (normalized[end] === '.') dotCount++;
        end++;
      }
      // Scientific notation e.g. 1e-3
      if (end < normalized.length && (normalized[end] === 'e' || normalized[end] === 'E')) {
        let expEnd = end + 1;
        if (expEnd < normalized.length && (normalized[expEnd] === '+' || normalized[expEnd] === '-')) expEnd++;
        if (expEnd < normalized.length && normalized[expEnd] >= '0' && normalized[expEnd] <= '9') {
          while (expEnd < normalized.length && normalized[expEnd] >= '0' && normalized[expEnd] <= '9') expEnd++;
          end = expEnd;
        }
      }
      const num = parseFloat(normalized.slice(i, end));
      if (!Number.isFinite(num)) return null;
      i = end;

      // Optional whitespace before inline unit suffix
      let j = i;
      while (j < normalized.length && (normalized[j] === ' ' || normalized[j] === '\t')) j++;

      let unit: UnitType | null = null;
      if (j < normalized.length && (normalized[j] === '"' || normalized[j] === "'")) {
        unit = normalized[j] === '"' ? 'in' : 'ft';
        i = j + 1;
      } else if (j < normalized.length && ((normalized[j] >= 'a' && normalized[j] <= 'z') || (normalized[j] >= 'A' && normalized[j] <= 'Z'))) {
        let wordEnd = j;
        while (
          wordEnd < normalized.length &&
          ((normalized[wordEnd] >= 'a' && normalized[wordEnd] <= 'z') ||
            (normalized[wordEnd] >= 'A' && normalized[wordEnd] <= 'Z'))
        ) {
          wordEnd++;
        }
        const candidate = normalized.slice(j, wordEnd);
        const mapped = parseUnitToken(candidate);
        if (!mapped) return null;
        unit = mapped;
        i = wordEnd;
      }

      tokens.push({ type: 'qty', raw: num, unit });
      continue;
    }

    if (ch === '+' || ch === '-' || ch === '*' || ch === '/') {
      tokens.push({ type: 'op', value: ch });
      i++;
      continue;
    }

    if (ch === '(' || ch === ')') {
      tokens.push({ type: 'paren', value: ch });
      i++;
      continue;
    }

    return null;
  }

  return tokens.length > 0 ? tokens : null;
}

interface MeasureEvalVal {
  val: number; // In px if hasUnit is true; scalar otherwise
  hasUnit: boolean;
  unit: UnitType | null;
  rawInUnit?: number;
}

/**
 * Parses a measurement string or number into pixels.
 * Supports explicit unit suffixes (e.g. `1"`, `25.4mm`, `2.54 cm`, `72pt`, `96px`, `1' 6"`),
 * mixed-unit arithmetic (`1" + 5mm`, `25.4mm / 2`, `1/2"`), and falls back to `fallbackUnit`
 * for unitless numbers. Returns `null` for empty or invalid inputs.
 */
export function parseMeasurementToPx(
  input: string | number,
  fallbackUnit: UnitType
): number | null {
  if (typeof input === 'number') {
    return Number.isFinite(input) ? unitToPx(input, fallbackUnit) : null;
  }
  const tokens = tokenizeMeasurementInput(String(input ?? ''));
  if (!tokens) return null;

  let pos = 0;
  const peek = (): MeasureToken | undefined => tokens[pos];
  const consume = (): MeasureToken => tokens[pos++];

  const toPxVal = (v: MeasureEvalVal): number => (v.hasUnit ? v.val : unitToPx(v.val, fallbackUnit));

  const parseExpr = (): MeasureEvalVal | null => parseAddSub();

  const parseAddSub = (): MeasureEvalVal | null => {
    let left = parseMulDiv();
    if (!left) return null;

    while (true) {
      const tok = peek();
      if (!tok || tok.type !== 'op' || (tok.value !== '+' && tok.value !== '-')) break;
      consume();
      const right = parseMulDiv();
      if (!right) return null;

      if (!left.hasUnit && !right.hasUnit) {
        left = {
          val: tok.value === '+' ? left.val + right.val : left.val - right.val,
          hasUnit: false,
          unit: null,
        };
      } else {
        const lpx = toPxVal(left);
        const rpx = toPxVal(right);
        left = {
          val: tok.value === '+' ? lpx + rpx : lpx - rpx,
          hasUnit: true,
          unit: left.unit || right.unit,
        };
      }
    }
    return left;
  };

  const parseMulDiv = (): MeasureEvalVal | null => {
    let left = parseUnary();
    if (!left) return null;

    while (true) {
      const tok = peek();
      if (!tok || tok.type !== 'op' || (tok.value !== '*' && tok.value !== '/')) break;
      consume();
      const right = parseUnary();
      if (!right) return null;

      if (tok.value === '*') {
        if (left.hasUnit && !right.hasUnit) {
          left = { val: left.val * right.val, hasUnit: true, unit: left.unit };
        } else if (!left.hasUnit && right.hasUnit) {
          left = { val: left.val * right.val, hasUnit: true, unit: right.unit };
        } else if (!left.hasUnit && !right.hasUnit) {
          left = { val: left.val * right.val, hasUnit: false, unit: null };
        } else {
          left = { val: toPxVal(left) * toPxVal(right), hasUnit: true, unit: left.unit };
        }
      } else {
        // Division
        if (Math.abs(right.val) < 1e-12) return null;
        if (left.hasUnit && !right.hasUnit) {
          left = { val: left.val / right.val, hasUnit: true, unit: left.unit };
        } else if (!left.hasUnit && right.hasUnit && right.unit && right.rawInUnit !== undefined && Math.abs(right.rawInUnit) > 1e-12) {
          // Support fractional inch notation such as 1/2" or 3/8" -> (1/2) in
          left = {
            val: unitToPx(left.val / right.rawInUnit, right.unit),
            hasUnit: true,
            unit: right.unit,
          };
        } else if (!left.hasUnit && !right.hasUnit) {
          left = { val: left.val / right.val, hasUnit: false, unit: null };
        } else {
          left = { val: left.val / right.val, hasUnit: false, unit: null };
        }
      }
    }
    return left;
  };

  const parseUnary = (): MeasureEvalVal | null => {
    const tok = peek();
    if (tok && tok.type === 'op' && (tok.value === '+' || tok.value === '-')) {
      consume();
      const inner = parseUnary();
      if (!inner) return null;
      return tok.value === '-'
        ? {
            ...inner,
            val: -inner.val,
            rawInUnit: inner.rawInUnit !== undefined ? -inner.rawInUnit : undefined,
          }
        : inner;
    }
    return parsePrimary();
  };

  const parsePrimary = (): MeasureEvalVal | null => {
    const tok = peek();
    if (!tok) return null;

    if (tok.type === 'qty') {
      consume();
      if (tok.unit) {
        let pxVal = unitToPx(tok.raw, tok.unit);
        // Compound feet + inches shorthand, e.g. 1' 6"
        const next = peek();
        if (tok.unit === 'ft' && next && next.type === 'qty' && next.unit === 'in') {
          consume();
          pxVal += unitToPx(next.raw, 'in');
          return { val: pxVal, hasUnit: true, unit: 'in' };
        }
        return { val: pxVal, hasUnit: true, unit: tok.unit, rawInUnit: tok.raw };
      }
      return { val: tok.raw, hasUnit: false, unit: null };
    }

    if (tok.type === 'paren' && tok.value === '(') {
      consume();
      const inner = parseExpr();
      if (!inner) return null;
      const close = peek();
      if (!close || close.type !== 'paren' || close.value !== ')') return null;
      consume();
      return inner;
    }

    return null;
  };

  const result = parseExpr();
  if (!result || pos < tokens.length) return null;

  const finalPx = toPxVal(result);
  return Number.isFinite(finalPx) ? finalPx : null;
}

/**
 * Parses a measurement string or number and converts it into `targetUnit`.
 * Unitless numbers default to `fallbackUnit` (which defaults to `targetUnit`).
 */
export function parseMeasurementToUnit(
  input: string | number,
  targetUnit: UnitType,
  fallbackUnit: UnitType = targetUnit,
  decimals?: number
): number | null {
  const px = parseMeasurementToPx(input, fallbackUnit);
  if (px === null) return null;
  if (decimals !== undefined) {
    return pxToUnit(px, targetUnit, decimals);
  }
  const info = UNITS_DATA[targetUnit] || UNITS_DATA.px;
  const raw = px / info.pxPerUnit;
  return Number(raw.toFixed(6));
}

export interface PresetInfo {
  id: PagePreset;
  name: string;
  category: 'Print' | 'Stationery' | 'Digital / Web' | 'Social Media' | 'Custom';
  widthPx: number; // width in px
  heightPx: number; // height in px
  description: string;
}

export const PAGE_PRESETS: PresetInfo[] = [
  // Standard Print
  {
    id: 'Letter',
    name: 'Letter',
    category: 'Print',
    widthPx: 816, // 8.5" * 96
    heightPx: 1056, // 11" * 96
    description: '8.5 × 11 in (215.9 × 279.4 mm)',
  },
  {
    id: 'Legal',
    name: 'Legal',
    category: 'Print',
    widthPx: 816, // 8.5" * 96
    heightPx: 1344, // 14" * 96
    description: '8.5 × 14 in (215.9 × 355.6 mm)',
  },
  {
    id: 'Tabloid',
    name: 'Tabloid / Ledger',
    category: 'Print',
    widthPx: 1056, // 11" * 96
    heightPx: 1632, // 17" * 96
    description: '11 × 17 in (279.4 × 431.8 mm)',
  },
  {
    id: 'A3',
    name: 'A3',
    category: 'Print',
    widthPx: 1123, // 297 mm
    heightPx: 1587, // 420 mm
    description: '297 × 420 mm (11.7 × 16.5 in)',
  },
  {
    id: 'A4',
    name: 'A4',
    category: 'Print',
    widthPx: 794, // 210 mm
    heightPx: 1123, // 297 mm
    description: '210 × 297 mm (8.3 × 11.7 in)',
  },
  {
    id: 'A5',
    name: 'A5',
    category: 'Print',
    widthPx: 559, // 148 mm
    heightPx: 794, // 210 mm
    description: '148 × 210 mm (5.8 × 8.3 in)',
  },
  {
    id: 'A6',
    name: 'A6',
    category: 'Print',
    widthPx: 397, // 105 mm
    heightPx: 559, // 148 mm
    description: '105 × 148 mm (4.1 × 5.8 in)',
  },
  {
    id: 'B4',
    name: 'B4 (ISO)',
    category: 'Print',
    widthPx: 945, // 250 mm
    heightPx: 1334, // 353 mm
    description: '250 × 353 mm (9.8 × 13.9 in)',
  },
  {
    id: 'B5',
    name: 'B5 (ISO)',
    category: 'Print',
    widthPx: 665, // 176 mm
    heightPx: 945, // 250 mm
    description: '176 × 250 mm (6.9 × 9.8 in)',
  },

  // Stationery
  {
    id: 'BusinessCard',
    name: 'Business Card (US)',
    category: 'Stationery',
    widthPx: 336, // 3.5" * 96
    heightPx: 192, // 2" * 96
    description: '3.5 × 2.0 in (88.9 × 50.8 mm)',
  },
  {
    id: 'BusinessCardEuro',
    name: 'Business Card (Euro)',
    category: 'Stationery',
    widthPx: 321, // 85 mm
    heightPx: 208, // 55 mm
    description: '85 × 55 mm',
  },
  {
    id: 'Postcard',
    name: 'Postcard',
    category: 'Stationery',
    widthPx: 576, // 6" * 96
    heightPx: 384, // 4" * 96
    description: '6 × 4 in (152.4 × 101.6 mm)',
  },
  {
    id: 'EnvelopeDL',
    name: 'Envelope DL',
    category: 'Stationery',
    widthPx: 831, // 220 mm
    heightPx: 416, // 110 mm
    description: '220 × 110 mm (8.66 × 4.33 in)',
  },

  // Digital / Web
  {
    id: 'FHD',
    name: 'Full HD 1080p',
    category: 'Digital / Web',
    widthPx: 1920,
    heightPx: 1080,
    description: '1920 × 1080 px (16:9)',
  },
  {
    id: 'UHD4K',
    name: '4K Ultra HD',
    category: 'Digital / Web',
    widthPx: 3840,
    heightPx: 2160,
    description: '3840 × 2160 px (16:9)',
  },

  // Social Media
  {
    id: 'InstagramPost',
    name: 'Instagram Post (Square)',
    category: 'Social Media',
    widthPx: 1080,
    heightPx: 1080,
    description: '1080 × 1080 px (1:1)',
  },
  {
    id: 'InstagramStory',
    name: 'Instagram Story / Reel',
    category: 'Social Media',
    widthPx: 1080,
    heightPx: 1920,
    description: '1080 × 1920 px (9:16)',
  },
  {
    id: 'FacebookCover',
    name: 'Facebook Cover',
    category: 'Social Media',
    widthPx: 820,
    heightPx: 312,
    description: '820 × 312 px',
  },
  {
    id: 'YouTubeThumbnail',
    name: 'YouTube Thumbnail',
    category: 'Social Media',
    widthPx: 1280,
    heightPx: 720,
    description: '1280 × 720 px (16:9)',
  },
  {
    id: 'TwitterHeader',
    name: 'Twitter / X Header',
    category: 'Social Media',
    widthPx: 1500,
    heightPx: 500,
    description: '1500 × 500 px (3:1)',
  },

  // Custom
  {
    id: 'Custom',
    name: 'Custom Size',
    category: 'Custom',
    widthPx: 816,
    heightPx: 1056,
    description: 'User specified width and height',
  },
];
