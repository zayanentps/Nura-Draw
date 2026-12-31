import * as fabric from 'fabric';
import { inflateSync, unzipSync, unzlibSync } from 'fflate';
import { PageConfig } from '../types';
import { disableObjectCaching } from './canvasHelpers';
import {
  CdrColor,
  cdrColorToHex,
  parseCdrColorString,
  readCdrColor,
} from './cdrColors';
import { tryNativeDesktopCdrToSvg } from './desktopBridge';

export interface CdrParsedPage {
  name: string;
  pageWidthPx: number;
  pageHeightPx: number;
  objects: fabric.FabricObject[];
}

export interface CdrParseResult {
  objects: fabric.FabricObject[];
  pages?: CdrParsedPage[];
  pageWidthPx?: number;
  pageHeightPx?: number;
  sourceKind: 'riff-vector' | 'zip-riff' | 'svg' | 'json';
  versionLabel?: string;
  errorMessage?: string;
}

const INCHES_TO_PX = 96.0;
const CDR_EPSILON = 1e-6;

// ============================================================================
// Binary Cursor & Decompression Helpers
// ============================================================================

class BinaryCursor {
  readonly bytes: Uint8Array;
  private readonly dv: DataView;
  pos = 0;

  constructor(bytes: Uint8Array, initialPos = 0) {
    this.bytes = bytes;
    this.dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    this.pos = Math.max(0, Math.min(bytes.length, initialPos));
  }

  get length(): number {
    return this.bytes.length;
  }

  tell(): number {
    return this.pos;
  }

  remaining(): number {
    return Math.max(0, this.bytes.length - this.pos);
  }

  isEnd(): boolean {
    return this.pos >= this.bytes.length;
  }

  seek(offset: number, relative = false): void {
    const target = relative ? this.pos + offset : offset;
    this.pos = Math.max(0, Math.min(this.bytes.length, target));
  }

  peekU8(offset = 0): number {
    const idx = this.pos + offset;
    if (idx < 0 || idx >= this.bytes.length) return 0;
    return this.bytes[idx];
  }

  readU8(): number {
    if (this.pos >= this.bytes.length) return 0;
    return this.bytes[this.pos++];
  }

  readS8(): number {
    if (this.pos >= this.bytes.length) return 0;
    const v = this.dv.getInt8(this.pos);
    this.pos += 1;
    return v;
  }

  readU16(bigEndian = false): number {
    if (this.pos + 2 > this.bytes.length) {
      this.pos = this.bytes.length;
      return 0;
    }
    const v = this.dv.getUint16(this.pos, !bigEndian);
    this.pos += 2;
    return v;
  }

  readS16(bigEndian = false): number {
    if (this.pos + 2 > this.bytes.length) {
      this.pos = this.bytes.length;
      return 0;
    }
    const v = this.dv.getInt16(this.pos, !bigEndian);
    this.pos += 2;
    return v;
  }

  readU32(bigEndian = false): number {
    if (this.pos + 4 > this.bytes.length) {
      this.pos = this.bytes.length;
      return 0;
    }
    const v = this.dv.getUint32(this.pos, !bigEndian);
    this.pos += 4;
    return v;
  }

  readS32(bigEndian = false): number {
    if (this.pos + 4 > this.bytes.length) {
      this.pos = this.bytes.length;
      return 0;
    }
    const v = this.dv.getInt32(this.pos, !bigEndian);
    this.pos += 4;
    return v;
  }

  readDouble(bigEndian = false): number {
    if (this.pos + 8 > this.bytes.length) {
      this.pos = this.bytes.length;
      return 0;
    }
    const v = this.dv.getFloat64(this.pos, !bigEndian);
    this.pos += 8;
    return Number.isFinite(v) ? v : 0;
  }

  readFixedPoint(bigEndian = false): number {
    if (bigEndian) {
      const i = this.readS16(true);
      const f = this.readU16(true);
      return f / 65536.0 + i;
    }
    const f = this.readU16(false);
    const i = this.readS16(false);
    return f / 65536.0 + i;
  }

  readCoordinate(precision: 16 | 32, bigEndian = false): number {
    if (precision < 32) {
      return this.readS16(bigEndian) / 1000.0;
    }
    return this.readS32(bigEndian) / 254000.0;
  }

  readUnsigned(precision: 16 | 32, bigEndian = false): number {
    if (precision < 32) return this.readU16(bigEndian);
    return this.readU32(bigEndian);
  }

  readInteger(precision: 16 | 32, bigEndian = false): number {
    if (precision < 32) return this.readS16(bigEndian);
    return this.readS32(bigEndian);
  }

  readRectCoord(version: number, precision: 16 | 32, bigEndian = false): number {
    if (version < 1500) {
      return this.readCoordinate(precision, bigEndian);
    }
    return this.readDouble(bigEndian) / 254000.0;
  }

  readAngle(precision: 16 | 32, bigEndian = false): number {
    if (precision < 32) {
      return (this.readS16(bigEndian) * Math.PI) / 1800.0;
    }
    return (this.readS32(bigEndian) * Math.PI) / 180000000.0;
  }

  readFourCC(): string {
    if (this.pos + 4 > this.bytes.length) {
      this.pos = this.bytes.length;
      return '';
    }
    const s = String.fromCharCode(
      this.bytes[this.pos],
      this.bytes[this.pos + 1],
      this.bytes[this.pos + 2],
      this.bytes[this.pos + 3]
    );
    this.pos += 4;
    return s;
  }

  readBytes(len: number): Uint8Array {
    if (len <= 0) return new Uint8Array(0);
    const end = Math.min(this.bytes.length, this.pos + len);
    const slice = this.bytes.subarray(this.pos, end);
    this.pos = end;
    return slice;
  }

  subCursor(len: number): BinaryCursor {
    const slice = this.readBytes(len);
    return new BinaryCursor(slice, 0);
  }
}

function readFourCCAt(bytes: Uint8Array, offset: number): string {
  if (offset < 0 || offset + 4 > bytes.length) return '';
  return String.fromCharCode(
    bytes[offset],
    bytes[offset + 1],
    bytes[offset + 2],
    bytes[offset + 3]
  );
}

function isZlibHeaderAt(bytes: Uint8Array, i: number): boolean {
  if (i < 0 || i + 2 >= bytes.length) return false;
  const cmf = bytes[i];
  const flg = bytes[i + 1];
  return (
    (cmf & 0x0f) === 8 &&
    (cmf >> 4) <= 7 &&
    ((cmf << 8) | flg) % 31 === 0 &&
    (flg & 0x20) === 0
  );
}

function tryDecompressZlib(slice: Uint8Array, maxInputBytes = 40 * 1024 * 1024): Uint8Array | null {
  if (!slice || slice.length < 2 || slice.length > maxInputBytes) return null;
  try {
    return unzlibSync(slice);
  } catch {
    try {
      return inflateSync(slice);
    } catch {
      return null;
    }
  }
}

function uint8ToBase64(bytes: Uint8Array): string {
  const CHUNK = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += CHUNK) {
    const sub = bytes.subarray(i, Math.min(i + CHUNK, bytes.length));
    binary += String.fromCharCode(...sub);
  }
  return btoa(binary);
}

function uint8ToDataUrl(bytes: Uint8Array, mime: string): string {
  return `data:${mime};base64,${uint8ToBase64(bytes)}`;
}

// ============================================================================
// Geometry: Transform, Path, Polygon, Spline
// ============================================================================

interface Point2D {
  x: number;
  y: number;
}

class CDRTransform {
  constructor(
    public v0 = 1.0,
    public v1 = 0.0,
    public x0 = 0.0,
    public v3 = 0.0,
    public v4 = 1.0,
    public y0 = 0.0
  ) {}

  applyToPoint(pt: Point2D): Point2D {
    const nx = this.v0 * pt.x + this.v1 * pt.y + this.x0;
    const ny = this.v3 * pt.x + this.v4 * pt.y + this.y0;
    return { x: nx, y: ny };
  }

  getScaleX(): number {
    return Math.hypot(this.v0, this.v3);
  }

  getScaleY(): number {
    return Math.hypot(this.v1, this.v4);
  }

  getFlipX(): boolean {
    return this.v0 * this.v4 - this.v1 * this.v3 < 0;
  }

  getRotateAngle(): number {
    return Math.atan2(this.v3, this.v0);
  }
}

type PathCmd =
  | { type: 'M'; x: number; y: number }
  | { type: 'L'; x: number; y: number }
  | { type: 'C'; x1: number; y1: number; x2: number; y2: number; x: number; y: number }
  | { type: 'Q'; x1: number; y1: number; x: number; y: number }
  | { type: 'Z' };

class CDRPath {
  cmds: PathCmd[] = [];
  isClosed = false;

  clear(): void {
    this.cmds = [];
    this.isClosed = false;
  }

  empty(): boolean {
    return this.cmds.length === 0;
  }

  appendMoveTo(x: number, y: number): void {
    this.cmds.push({ type: 'M', x, y });
  }

  appendLineTo(x: number, y: number): void {
    this.cmds.push({ type: 'L', x, y });
  }

  appendCubicBezierTo(x1: number, y1: number, x2: number, y2: number, x: number, y: number): void {
    this.cmds.push({ type: 'C', x1, y1, x2, y2, x, y });
  }

  appendQuadraticBezierTo(x1: number, y1: number, x: number, y: number): void {
    this.cmds.push({ type: 'Q', x1, y1, x, y });
  }

  appendClosePath(): void {
    if (this.cmds.length > 0 && this.cmds[this.cmds.length - 1].type !== 'Z') {
      this.cmds.push({ type: 'Z' });
    }
    this.isClosed = true;
  }

  appendPath(other: CDRPath): void {
    for (const c of other.cmds) {
      this.cmds.push({ ...c });
    }
    if (other.isClosed) this.isClosed = true;
  }

  appendArcSegments(
    cx: number,
    cy: number,
    rx: number,
    ry: number,
    startAngle: number,
    sweepAngle: number,
    moveToFirst: boolean
  ): void {
    if (Math.abs(rx) < 1e-9 || Math.abs(ry) < 1e-9) return;
    const totalSegs = Math.max(1, Math.ceil(Math.abs(sweepAngle) / (Math.PI / 2)));
    const step = sweepAngle / totalSegs;
    const p0x = cx + rx * Math.cos(startAngle);
    const p0y = cy + ry * Math.sin(startAngle);
    if (moveToFirst) {
      this.appendMoveTo(p0x, p0y);
    } else {
      this.appendLineTo(p0x, p0y);
    }

    for (let i = 0; i < totalSegs; i++) {
      const t0 = startAngle + i * step;
      const t1 = t0 + step;
      const alpha = (4 / 3) * Math.tan((t1 - t0) / 4);
      const cos0 = Math.cos(t0);
      const sin0 = Math.sin(t0);
      const cos1 = Math.cos(t1);
      const sin1 = Math.sin(t1);

      const x1 = cx + rx * (cos0 - alpha * sin0);
      const y1 = cy + ry * (sin0 + alpha * cos0);
      const x2 = cx + rx * (cos1 + alpha * sin1);
      const y2 = cy + ry * (sin1 - alpha * cos1);
      const x = cx + rx * cos1;
      const y = cy + ry * sin1;
      this.appendCubicBezierTo(x1, y1, x2, y2, x, y);
    }
  }

  transform(tr: CDRTransform): void {
    for (const c of this.cmds) {
      if (c.type === 'M' || c.type === 'L') {
        const p = tr.applyToPoint({ x: c.x, y: c.y });
        c.x = p.x;
        c.y = p.y;
      } else if (c.type === 'Q') {
        const p1 = tr.applyToPoint({ x: c.x1, y: c.y1 });
        const p = tr.applyToPoint({ x: c.x, y: c.y });
        c.x1 = p1.x;
        c.y1 = p1.y;
        c.x = p.x;
        c.y = p.y;
      } else if (c.type === 'C') {
        const p1 = tr.applyToPoint({ x: c.x1, y: c.y1 });
        const p2 = tr.applyToPoint({ x: c.x2, y: c.y2 });
        const p = tr.applyToPoint({ x: c.x, y: c.y });
        c.x1 = p1.x;
        c.y1 = p1.y;
        c.x2 = p2.x;
        c.y2 = p2.y;
        c.x = p.x;
        c.y = p.y;
      }
    }
  }

  toPageCanvasPx(offsetX: number, offsetY: number, pageHeightIn: number): string {
    const mapX = (x: number) => ((x - offsetX) * INCHES_TO_PX).toFixed(3);
    const mapY = (y: number) => ((pageHeightIn - (y - offsetY)) * INCHES_TO_PX).toFixed(3);
    const parts: string[] = [];
    for (const c of this.cmds) {
      switch (c.type) {
        case 'M':
          parts.push(`M ${mapX(c.x)} ${mapY(c.y)}`);
          break;
        case 'L':
          parts.push(`L ${mapX(c.x)} ${mapY(c.y)}`);
          break;
        case 'Q':
          parts.push(`Q ${mapX(c.x1)} ${mapY(c.y1)} ${mapX(c.x)} ${mapY(c.y)}`);
          break;
        case 'C':
          parts.push(
            `C ${mapX(c.x1)} ${mapY(c.y1)} ${mapX(c.x2)} ${mapY(c.y2)} ${mapX(c.x)} ${mapY(c.y)}`
          );
          break;
        case 'Z':
          parts.push('Z');
          break;
      }
    }
    return parts.join(' ');
  }

  getBoundsIn(): { minX: number; minY: number; maxX: number; maxY: number } | null {
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    const expand = (x: number, y: number) => {
      if (!Number.isFinite(x) || !Number.isFinite(y)) return;
      if (x < minX) minX = x;
      if (y < minY) minY = y;
      if (x > maxX) maxX = x;
      if (y > maxY) maxY = y;
    };
    for (const c of this.cmds) {
      if (c.type === 'M' || c.type === 'L') {
        expand(c.x, c.y);
      } else if (c.type === 'Q') {
        expand(c.x1, c.y1);
        expand(c.x, c.y);
      } else if (c.type === 'C') {
        expand(c.x1, c.y1);
        expand(c.x2, c.y2);
        expand(c.x, c.y);
      }
    }
    if (!Number.isFinite(minX)) return null;
    return { minX, minY, maxX, maxY };
  }
}

function processPath(points: Point2D[], types: number[], path: CDRPath): void {
  let isClosedPath = false;
  const tmpPoints: Point2D[] = [];

  for (let k = 0; k < points.length && k < types.length; k++) {
    const type = types[k];
    const pt = points[k];
    if (!Number.isFinite(pt.x) || !Number.isFinite(pt.y)) continue;

    if (path.empty() || (!(type & 0x40) && !(type & 0x80))) {
      if (isClosedPath) {
        path.appendClosePath();
      }
      isClosedPath = (type & 0x08) !== 0;
      path.appendMoveTo(pt.x, pt.y);
      tmpPoints.length = 0;
    } else if ((type & 0x40) && !(type & 0x80)) {
      path.appendLineTo(pt.x, pt.y);
      if (type & 0x08) isClosedPath = true;
      tmpPoints.length = 0;
    } else if ((type & 0x40) && (type & 0x80)) {
      tmpPoints.push(pt);
    } else if (!(type & 0x40) && (type & 0x80)) {
      if (tmpPoints.length >= 2) {
        path.appendCubicBezierTo(
          tmpPoints[0].x,
          tmpPoints[0].y,
          tmpPoints[1].x,
          tmpPoints[1].y,
          pt.x,
          pt.y
        );
      } else {
        path.appendLineTo(pt.x, pt.y);
      }
      if (type & 0x08) isClosedPath = true;
      tmpPoints.length = 0;
    }
  }

  if (isClosedPath) {
    path.appendClosePath();
  }
}

class CDRPolygon {
  constructor(
    public points: Point2D[],
    public types: number[],
    public numAngles = 5,
    public nextPoint = 0,
    public rx = 0,
    public ry = 0,
    public cx = 0,
    public cy = 0
  ) {}

  createPath(out: CDRPath): void {
    if (this.points.length === 0) return;

    if (this.numAngles < 3) {
      processPath(this.points, this.types, out);
      return;
    }

    const stepAngle = (2.0 * Math.PI) / this.numAngles;
    const allPoints: Point2D[] = [];
    const allTypes: number[] = [];

    for (let j = 0; j < this.numAngles; j++) {
      const ang = j * stepAngle;
      const cosA = Math.cos(ang);
      const sinA = Math.sin(ang);
      for (let i = 0; i < this.points.length; i++) {
        const dx = this.points[i].x - this.cx;
        const dy = this.points[i].y - this.cy;
        const rxp = this.cx + dx * cosA - dy * sinA;
        const ryp = this.cy + dx * sinA + dy * cosA;
        let t = this.types[i] ?? 0x40;
        if (allPoints.length === 0) {
          t = 0x00 | (t & 0x08);
        } else if ((t & 0xc0) === 0x00) {
          // Stitch repeating sectors into one continuous closed contour
          t = 0x40 | (t & 0x08);
        }
        allPoints.push({ x: rxp, y: ryp });
        allTypes.push(t);
      }
    }

    if (allTypes.length > 0) {
      allTypes[0] |= 0x08;
    }
    processPath(allPoints, allTypes, out);
    if (!out.isClosed) out.appendClosePath();
  }
}

class CDRSplineData {
  constructor(public points: Point2D[], public knots: number[]) {}

  createPath(out: CDRPath): void {
    const n = this.points.length;
    if (n < 2) return;
    if (n === 2) {
      out.appendMoveTo(this.points[0].x, this.points[0].y);
      out.appendLineTo(this.points[1].x, this.points[1].y);
      return;
    }

    // Uniform / Cox-de Boor cubic B-spline evaluation sampled cleanly into cubic/polyline path
    const degree = Math.min(3, n - 1);
    const knots =
      this.knots.length >= n + degree + 1
        ? this.knots
        : this.buildUniformClampedKnots(n, degree);

    const tMin = knots[degree];
    const tMax = knots[n];
    if (!(tMax > tMin)) {
      out.appendMoveTo(this.points[0].x, this.points[0].y);
      for (let i = 1; i < n; i++) out.appendLineTo(this.points[i].x, this.points[i].y);
      return;
    }

    const totalSamples = Math.max(12, n * 6);
    const evaluateDeBoor = (u: number): Point2D => {
      // Find knot span k such that knots[k] <= u < knots[k+1]
      let k = degree;
      if (u >= tMax) {
        k = n - 1;
      } else {
        for (let i = degree; i < n; i++) {
          if (u >= knots[i] && u < knots[i + 1]) {
            k = i;
            break;
          }
        }
      }

      const d: Point2D[] = [];
      for (let j = 0; j <= degree; j++) {
        const idx = Math.max(0, Math.min(n - 1, k - degree + j));
        d.push({ x: this.points[idx].x, y: this.points[idx].y });
      }

      for (let r = 1; r <= degree; r++) {
        for (let j = degree; j >= r; j--) {
          const iKnot = k - degree + j;
          const denom = knots[iKnot + 1 + degree - r] - knots[iKnot];
          const alpha = denom > 1e-12 ? (u - knots[iKnot]) / denom : 0;
          d[j] = {
            x: (1 - alpha) * d[j - 1].x + alpha * d[j].x,
            y: (1 - alpha) * d[j - 1].y + alpha * d[j].y,
          };
        }
      }
      return d[degree];
    };

    const first = evaluateDeBoor(tMin);
    out.appendMoveTo(first.x, first.y);
    for (let s = 1; s <= totalSamples; s++) {
      const u = tMin + ((tMax - tMin) * s) / totalSamples;
      const pt = evaluateDeBoor(u);
      out.appendLineTo(pt.x, pt.y);
    }
  }

  private buildUniformClampedKnots(n: number, degree: number): number[] {
    const m = n + degree + 1;
    const knots: number[] = new Array(m).fill(0);
    for (let i = 0; i < m; i++) {
      if (i <= degree) knots[i] = 0;
      else if (i >= n) knots[i] = n - degree;
      else knots[i] = i - degree;
    }
    return knots;
  }
}

// ============================================================================
// Styles & Document State Models
// ============================================================================

interface CdrGradientStop {
  color: CdrColor;
  offset: number;
}

interface CdrGradient {
  type: number; // 1=linear, 2=radial, 3=conical, 4=square
  angle: number;
  edgeOffset: number;
  centerX: number;
  centerY: number;
  mode: number;
  midPoint: number;
  stops: CdrGradientStop[];
}

interface CdrFill {
  fillType: number;
  color1?: CdrColor;
  color2?: CdrColor;
  gradient?: CdrGradient;
}

interface CdrOutl {
  lineType: number;
  capsType: number;
  joinType: number;
  lineWidth: number;
  stretch: number;
  angle: number;
  color: CdrColor;
  dashArray: number[];
}

interface CdrCharacterStyle {
  charSet?: number;
  fontName?: string;
  fontSizeIn?: number; // inches
  color?: CdrColor;
  fillHex?: string;
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  lineThrough?: boolean;
  align?: 'left' | 'center' | 'right' | 'justify';
}

interface CdrTextSpan {
  text: string;
  style: CdrCharacterStyle;
}

interface CdrTextLine {
  align?: 'left' | 'center' | 'right' | 'justify';
  spans: CdrTextSpan[];
}

interface CdrTextBlock {
  textId: number;
  lines: CdrTextLine[];
}

interface CdrStyleEntry {
  fillId?: number;
  outlId?: number;
  parentId?: number;
  charStyle?: CdrCharacterStyle;
}

interface CdrFontDef {
  name: string;
  encoding: number;
}

interface CdrPageSpec {
  widthIn: number;
  heightIn: number;
  offsetX: number;
  offsetY: number;
  ignore: boolean;
}

interface CdrBitmapSpec {
  width: number;
  height: number;
  dataUrl?: string;
}

class CdrStyleRegistry {
  version = 900;
  precision: 16 | 32 = 32;
  fills = new Map<number, CdrFill>();
  outls = new Map<number, CdrOutl>();
  fonts = new Map<number, CdrFontDef>();
  styles = new Map<number, CdrStyleEntry>();
  styleFillMap = new Map<number, number>();
  styleOutlMap = new Map<number, number>();
  styleFontMap = new Map<number, { fontId: number; encoding: number; fontSizeIn: number }>();
  styleAlignMap = new Map<number, 'left' | 'center' | 'right' | 'justify'>();
  documentPalette = new Map<number, CdrColor>();
  bitmaps = new Map<number, CdrBitmapSpec>();
  texts = new Map<number, CdrTextBlock>();
  pages: CdrPageSpec[] = [];
  defaultPage: CdrPageSpec = {
    widthIn: 8.5,
    heightIn: 11.0,
    offsetX: -4.25,
    offsetY: -5.5,
    ignore: false,
  };
}

// ============================================================================
// Text & Encoding Helpers
// ============================================================================

function charsetToEncoding(charset: number): string {
  switch (charset) {
    case 0:
    case 1:
    case 2:
    case 77:
    case 255:
      return 'windows-1252';
    case 128:
      return 'shift_jis';
    case 129:
      return 'euc-kr';
    case 134:
      return 'gbk';
    case 136:
      return 'big5';
    case 161:
      return 'windows-1253';
    case 162:
      return 'windows-1254';
    case 163:
      return 'windows-1258';
    case 177:
      return 'windows-1255';
    case 178:
      return 'windows-1256';
    case 186:
      return 'windows-1257';
    case 204:
      return 'windows-1251';
    case 222:
      return 'windows-874';
    case 238:
      return 'windows-1250';
    default:
      return 'windows-1252';
  }
}

function decodeEncodedBytes(bytes: Uint8Array, encoding = 'windows-1252'): string {
  if (bytes.length === 0) return '';
  try {
    return new TextDecoder(encoding, { fatal: false }).decode(bytes);
  } catch {
    try {
      return new TextDecoder('windows-1252', { fatal: false }).decode(bytes);
    } catch {
      return new TextDecoder().decode(bytes);
    }
  }
}

function decodeUtf16LeNullTerm(bytes: Uint8Array): string {
  const usableLen = bytes.length - (bytes.length % 2);
  let end = usableLen;
  for (let i = 0; i + 1 < usableLen; i += 2) {
    if (bytes[i] === 0 && bytes[i + 1] === 0) {
      end = i;
      break;
    }
  }
  if (end <= 0) return '';
  try {
    return new TextDecoder('utf-16le').decode(bytes.subarray(0, end)).trim();
  } catch {
    return '';
  }
}

function decodeNullTermAsciiOrLatin(bytes: Uint8Array): string {
  let end = bytes.length;
  for (let i = 0; i < bytes.length; i++) {
    if (bytes[i] === 0) {
      end = i;
      break;
    }
  }
  if (end <= 0) return '';
  return decodeEncodedBytes(bytes.subarray(0, end), 'windows-1252').trim();
}

function isCorruptOrCodingText(raw: string): boolean {
  const s = raw.trim();
  if (!s) return true;
  // Filter out CorelDRAW X6+ JSON style metadata or raw color strings so coding NEVER leaks onto canvas
  if (
    s.startsWith('{') ||
    s.includes('"Character"') ||
    s.includes('"Paragraph"') ||
    s.includes('"Font"') ||
    s.includes('"Fill"') ||
    s.includes('"Outline"') ||
    s.includes('"RGB255,') ||
    s.includes('"CMYK100,') ||
    s.includes('"CMYK,') ||
    s.includes('"SPOT,') ||
    /^\s*"?[A-Za-z0-9_]+"?\s*:\s*\{/.test(s) ||
    /^(?:RGB255|CMYK100|CMYK255|SPOT|GRAY255|LAB255),(?:USER|SPOT|HKS|TOYO|DIC),/i.test(s)
  ) {
    return true;
  }
  let ctrlCount = 0;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    if (c < 0x20 && c !== 0x09 && c !== 0x0a && c !== 0x0d) ctrlCount++;
    if (c === 0xfffd) ctrlCount += 2;
  }
  return ctrlCount > Math.max(1, Math.floor(s.length * 0.25));
}

function sanitizeCdrText(raw: string): string {
  let s = raw.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  while (s.startsWith('\n')) s = s.slice(1);
  // Remove stray NUL and replacement chars
  s = s.replace(/\u0000/g, '').replace(/\uFFFD/g, '');
  if (isCorruptOrCodingText(s)) return '';
  return s;
}

function cdrAlignFromCode(code: number): 'left' | 'center' | 'right' | 'justify' {
  switch (code) {
    case 2:
      return 'center';
    case 3:
      return 'right';
    case 4:
    case 5:
      return 'justify';
    default:
      return 'left';
  }
}

function applyJsonTextStyle(jsonText: string, outStyle: CdrCharacterStyle, registry: CdrStyleRegistry): void {
  const trimmed = jsonText.trim();
  if (!trimmed.startsWith('{')) return;
  try {
    const obj = JSON.parse(trimmed);
    const charNode = obj?.Character || obj;
    const paraNode = obj?.Paragraph;

    if (paraNode && typeof paraNode.Alignment === 'number') {
      outStyle.align = cdrAlignFromCode(paraNode.Alignment);
    } else if (typeof obj?.Alignment === 'number') {
      outStyle.align = cdrAlignFromCode(obj.Alignment);
    } else if (typeof obj?.Paragraph?.Align === 'string') {
      const a = obj.Paragraph.Align.toLowerCase();
      if (a === 'center' || a === 'right' || a === 'left' || a === 'justify') {
        outStyle.align = a;
      }
    }

    const fontNode = charNode?.Font;
    if (fontNode) {
      if (typeof fontNode.Name === 'string' && fontNode.Name.trim()) {
        outStyle.fontName = fontNode.Name.trim();
      }
      if (fontNode.Size !== undefined) {
        const num = Number(fontNode.Size);
        if (Number.isFinite(num) && num > 0) {
          // CorelDRAW X6 JSON font size is either 1/254000 inch or pt if < 500
          outStyle.fontSizeIn = num > 500 ? num / 254000.0 : num / 72.0;
        }
      }
      if (fontNode.Weight !== undefined && Number(fontNode.Weight) >= 700) {
        outStyle.bold = true;
      }
      if (fontNode.Bold === true || fontNode.Bold === 1) outStyle.bold = true;
      if (fontNode.Italic === true || fontNode.Italic === 1) outStyle.italic = true;
      if (fontNode.Underline && fontNode.Underline !== 'None') outStyle.underline = true;
    }

    if (typeof charNode?.FontName === 'string' && charNode.FontName.trim()) {
      outStyle.fontName = charNode.FontName.trim();
    }
    if (charNode?.FontSize !== undefined) {
      const num = Number(charNode.FontSize);
      if (Number.isFinite(num) && num > 0) {
        outStyle.fontSizeIn = num > 500 ? num / 254000.0 : num / 72.0;
      }
    }

    const fillColorStr =
      typeof charNode?.Fill?.Color === 'string'
        ? charNode.Fill.Color
        : typeof charNode?.Color === 'string'
        ? charNode.Color
        : typeof obj?.FillColor === 'string'
        ? obj.FillColor
        : null;

    if (fillColorStr) {
      const parsed = parseCdrColorString(fillColorStr);
      if (parsed) {
        outStyle.color = parsed.color;
        outStyle.fillHex = cdrColorToHex(parsed.color, registry.documentPalette);
      }
    }
  } catch {
    // Malformed JSON metadata — silently ignore
  }
}

// ============================================================================
// DIB -> BMP Data URL Helper (for embedded CorelDRAW Bitmap objects)
// ============================================================================

function dibBytesToBmpDataUrl(dibBytes: Uint8Array, widthHint = 0, heightHint = 0): string | null {
  if (dibBytes.length < 40 || dibBytes.length > 6 * 1024 * 1024) return null;
  const dv = new DataView(dibBytes.buffer, dibBytes.byteOffset, dibBytes.byteLength);
  const headerSize = dv.getUint32(0, true);
  if (headerSize !== 40 && headerSize !== 108 && headerSize !== 124) return null;

  const w = dv.getInt32(4, true) || widthHint;
  const h = Math.abs(dv.getInt32(8, true)) || heightHint;
  const bpp = dv.getUint16(14, true);
  const compression = dv.getUint32(16, true);
  if (w <= 0 || h <= 0 || w > 6000 || h > 6000) return null;
  if (bpp !== 1 && bpp !== 4 && bpp !== 8 && bpp !== 16 && bpp !== 24 && bpp !== 32) return null;

  const colorsUsed = dv.getUint32(32, true);
  const paletteEntries = bpp <= 8 ? (colorsUsed > 0 ? colorsUsed : 1 << bpp) : 0;
  const bitfields = compression === 3 && headerSize === 40 ? 12 : 0;
  const pixelOffset = 14 + headerSize + paletteEntries * 4 + bitfields;
  if (pixelOffset >= 14 + dibBytes.length) return null;

  const bmp = new Uint8Array(14 + dibBytes.length);
  bmp[0] = 0x42; // 'B'
  bmp[1] = 0x4d; // 'M'
  const bdv = new DataView(bmp.buffer);
  bdv.setUint32(2, bmp.length, true);
  bdv.setUint32(10, pixelOffset, true);
  bmp.set(dibBytes, 14);
  return uint8ToDataUrl(bmp, 'image/bmp');
}

// ============================================================================
// Z-Order Tree + Fabric Object Builder (CDRContentCollector equivalent)
// ============================================================================

type RenderedNode =
  | { kind: 'object'; obj: fabric.FabricObject }
  | { kind: 'group'; children: RenderedNode[] };

interface CollectedLayer {
  name: string;
  layerIndex: number;
  nodes: RenderedNode[];
}

function stampLayerMetadata(
  obj: fabric.FabricObject,
  layerName: string,
  layerIndex: number
): void {
  (obj as any).cdrLayerName = layerName;
  (obj as any).cdrLayerIndex = layerIndex;
  if (obj.type === 'group') {
    const children = (obj as fabric.Group).getObjects();
    for (const child of children) {
      stampLayerMetadata(child, layerName, layerIndex);
    }
  }
}

function flattenRenderedNodes(
  nodes: RenderedNode[],
  layerName?: string,
  layerIndex?: number
): fabric.FabricObject[] {
  const out: fabric.FabricObject[] = [];
  for (const n of nodes) {
    if (n.kind === 'object') {
      if (layerName !== undefined && layerIndex !== undefined) {
        stampLayerMetadata(n.obj, layerName, layerIndex);
      }
      out.push(n.obj);
    } else if (n.children.length > 0) {
      const inner = flattenRenderedNodes(n.children, layerName, layerIndex);
      if (inner.length === 1) {
        if (layerName !== undefined && layerIndex !== undefined) {
          stampLayerMetadata(inner[0], layerName, layerIndex);
        }
        out.push(inner[0]);
      } else if (inner.length > 1) {
        inner.forEach((o) => disableObjectCaching(o));
        const grp = new fabric.Group(inner, {
          originX: 'left',
          originY: 'top',
          subTargetCheck: true,
        });
        if (layerName !== undefined && layerIndex !== undefined) {
          stampLayerMetadata(grp, layerName, layerIndex);
        }
        disableObjectCaching(grp);
        out.push(grp);
      }
    }
  }
  return out;
}

function getLinearGradientPageAngle(
  rawAngleRad: number,
  transforms: CDRTransform[]
): { dx: number; dy: number } {
  let vx = Math.cos(rawAngleRad);
  let vy = Math.sin(rawAngleRad);
  for (const t of transforms) {
    const nx = t.v0 * vx + t.v1 * vy;
    const ny = t.v3 * vx + t.v4 * vy;
    vx = nx;
    vy = ny;
  }
  const len = Math.hypot(vx, vy);
  if (len < 1e-9) return { dx: 1, dy: 0 };
  // Map CDR Y-up vector into Canvas Y-down direction
  return { dx: vx / len, dy: -vy / len };
}

function buildFabricFill(
  fill: CdrFill | undefined,
  opacity: number,
  transforms: CDRTransform[],
  documentPalette: Map<number, CdrColor>
): string | fabric.Gradient<'linear'> | fabric.Gradient<'radial'> {
  if (!fill || fill.fillType === 0) return 'transparent';

  if (fill.fillType === 1 && fill.color1) {
    return cdrColorToHex(fill.color1, documentPalette);
  }

  if (fill.fillType === 2 && fill.gradient && fill.gradient.stops.length > 0) {
    const g = fill.gradient;
    const isRadial = g.type === 2 || g.type === 4;
    const rawStops = [...g.stops].sort((a, b) => a.offset - b.offset);

    const mappedStops: Array<{ offset: number; color: string }> = [];
    const pad = Math.max(0, Math.min(0.48, g.edgeOffset / 100.0));

    for (let i = 0; i < rawStops.length; i++) {
      const st = rawStops[i];
      let off = Math.max(0, Math.min(1, st.offset));
      if (isRadial) {
        // CDR radial gradient stop 0 is outer ring, 1 is center
        off = 1.0 - off;
      }
      if (pad > 0) {
        off = pad + off * (1 - 2 * pad);
      }
      const hex = cdrColorToHex(st.color, documentPalette);
      mappedStops.push({ offset: Math.max(0, Math.min(1, off)), color: hex });
    }

    mappedStops.sort((a, b) => a.offset - b.offset);

    // Ensure unique strictly increasing-or-equal stops
    if (mappedStops.length === 1) {
      return mappedStops[0].color;
    }

    if (isRadial) {
      const cx = Math.max(0, Math.min(1, 0.5 + g.centerX / 100.0));
      const cy = Math.max(0, Math.min(1, 0.5 - g.centerY / 100.0));
      const r2 = Math.max(0.15, 0.5 * (1.0 - pad));
      return new fabric.Gradient<'radial'>({
        type: 'radial',
        gradientUnits: 'percentage',
        coords: {
          x1: cx,
          y1: cy,
          x2: cx,
          y2: cy,
          r1: 0,
          r2,
        },
        colorStops: mappedStops,
      });
    }

    const { dx, dy } = getLinearGradientPageAngle(g.angle, transforms);
    const scale = 0.5 / Math.max(Math.abs(dx), Math.abs(dy), 1e-6);
    const x1 = 0.5 - dx * scale;
    const y1 = 0.5 - dy * scale;
    const x2 = 0.5 + dx * scale;
    const y2 = 0.5 + dy * scale;

    return new fabric.Gradient<'linear'>({
      type: 'linear',
      gradientUnits: 'percentage',
      coords: { x1, y1, x2, y2 },
      colorStops: mappedStops,
    });
  }

  // Pattern / two-color / texture fallback -> primary color
  if (fill.color1) {
    return cdrColorToHex(fill.color1, documentPalette);
  }
  return opacity > 0 ? '#cccccc' : 'transparent';
}

function buildFabricStroke(
  outl: CdrOutl | undefined,
  transforms: CDRTransform[],
  documentPalette: Map<number, CdrColor>
): {
  stroke: string | null;
  strokeWidth: number;
  strokeLineCap: 'butt' | 'round' | 'square';
  strokeLineJoin: 'miter' | 'round' | 'bevel';
  strokeDashArray: number[] | null;
} {
  if (!outl) {
    return {
      stroke: null,
      strokeWidth: 0,
      strokeLineCap: 'butt',
      strokeLineJoin: 'miter',
      strokeDashArray: null,
    };
  }

  // Exact libcdr visibility check: bit 0 = no outline, bits 1|2 = solid/dashed visible
  if ((outl.lineType & 0x1) !== 0 || (outl.lineType & 0x6) === 0) {
    return {
      stroke: null,
      strokeWidth: 0,
      strokeLineCap: 'butt',
      strokeLineJoin: 'miter',
      strokeDashArray: null,
    };
  }

  let scaleFactor = 1.0;
  if (outl.lineType & 0x20) {
    // "Scale with image/object" flag
    let sx = 1.0;
    let sy = 1.0;
    for (const t of transforms) {
      sx *= t.getScaleX() || 1.0;
      sy *= t.getScaleY() || 1.0;
    }
    const maxS = Math.max(Math.abs(sx), Math.abs(sy));
    if (Number.isFinite(maxS) && maxS > 1e-4 && maxS < 1e4) {
      scaleFactor = maxS;
    }
  }

  const stretch = outl.stretch > 0 && Number.isFinite(outl.stretch) ? outl.stretch : 1.0;
  const rawWidthPx = Math.max(0, outl.lineWidth) * stretch * scaleFactor * INCHES_TO_PX;
  // Hairline outlines in CDR (lineWidth === 0) render at crisp 0.75px
  const strokeWidth = rawWidthPx > 0.01 ? rawWidthPx : 0.75;

  const strokeLineCap: 'butt' | 'round' | 'square' =
    outl.capsType === 1 ? 'round' : outl.capsType === 2 ? 'square' : 'butt';
  const strokeLineJoin: 'miter' | 'round' | 'bevel' =
    outl.joinType === 1 ? 'round' : outl.joinType === 2 ? 'bevel' : 'miter';

  let strokeDashArray: number[] | null = null;
  if ((outl.lineType & 0x4) !== 0 && outl.dashArray.length > 0) {
    const unit = Math.max(1, strokeWidth);
    strokeDashArray = outl.dashArray.map((d) => Math.max(1, d) * unit);
  }

  return {
    stroke: cdrColorToHex(outl.color, documentPalette),
    strokeWidth,
    strokeLineCap,
    strokeLineJoin,
    strokeDashArray,
  };
}

// ============================================================================
// CDR RIFF Parser (Faithful Port of LibreOffice libcdr CDRParser)
// ============================================================================

interface PendingObjectState {
  inObject: boolean;
  isText: boolean;
  isParagraphText: boolean;
  isSpline: boolean;
  textId?: number;
  fillId?: number;
  outlId?: number;
  styleId?: number;
  opacity?: number;
  bitmapSpec?: {
    x1: number;
    y1: number;
    x2: number;
    y2: number;
    imageId: number;
  };
  path: CDRPath;
  polygon?: CDRPolygon;
  ppdtSpline?: CDRSplineData;
  trfdTransforms: CDRTransform[];
  bboxIn?: { minX: number; minY: number; maxX: number; maxY: number };
  childNodes: RenderedNode[];
}

function createEmptyPendingObject(): PendingObjectState {
  return {
    inObject: true,
    isText: false,
    isParagraphText: false,
    isSpline: false,
    path: new CDRPath(),
    trfdTransforms: [],
    childNodes: [],
  };
}

class LibCdrParser {
  private readonly registry = new CdrStyleRegistry();
  private readonly externalStreams: Uint8Array[];
  private readonly knownSpndIds = new Set<number>();
  private readonly pendingTxsmRaw: Array<{ bytes: Uint8Array; bigEndian: boolean }> = [];

  // Pass 2 state
  private pass: 'styles' | 'content' = 'styles';
  private ignoreLayerFlags = false;
  private pageCursor = -1;
  private currentPageSpec: CdrPageSpec = this.registry.defaultPage;
  private isPageProperties = false;
  private layerLevel = -1;
  private skipLayer = false;
  private isLayerFirstFlags = false;
  private layerCounterInPage = 0;
  private currentLayerName = 'Layer 1';
  private currentLayerIndex = 0;
  private groupStack: Array<{ level: number; transforms: CDRTransform[]; nodes: RenderedNode[] }> = [];
  private currentPageLayers: CollectedLayer[] = [];
  private currentLayerNodes: RenderedNode[] = [];
  private allCollectedPages: Array<{
    spec: CdrPageSpec;
    layers: CollectedLayer[];
  }> = [];

  private pendingObj: PendingObjectState | null = null;
  private objStack: Array<{ level: number; state: PendingObjectState }> = [];

  constructor(externalStreams: Uint8Array[] = []) {
    this.externalStreams = externalStreams;
  }

  private runContentPass(
    rootBytes: Uint8Array,
    payloadEnd: number,
    bigEndian: boolean,
    ignoreLayerFlags: boolean
  ): {
    pages: CdrParsedPage[];
    totalObjects: number;
  } {
    this.pass = 'content';
    this.ignoreLayerFlags = ignoreLayerFlags;
    this.pageCursor = -1;
    this.currentPageSpec = this.registry.defaultPage;
    this.isPageProperties = false;
    this.layerLevel = -1;
    this.skipLayer = false;
    this.isLayerFirstFlags = false;
    this.layerCounterInPage = 0;
    this.currentLayerName = 'Layer 1';
    this.currentLayerIndex = 0;
    this.groupStack = [];
    this.currentPageLayers = [];
    this.currentLayerNodes = [];
    this.allCollectedPages = [];
    this.pendingObj = null;
    this.objStack = [];

    const c2 = new BinaryCursor(rootBytes, 12);
    this.parseRecords(c2, payloadEnd, bigEndian, 0, []);

    const renderedPages: CdrParsedPage[] = [];
    const fallbackPages: CdrParsedPage[] = [];

    for (let i = 0; i < this.allCollectedPages.length; i++) {
      const pg = this.allCollectedPages[i];
      // Reverse layers within page, and reverse nodes within each layer/group
      const revLayers = [...pg.layers].reverse();
      const pageObjs: fabric.FabricObject[] = [];
      for (const layer of revLayers) {
        const revNodes = reverseNodeTree(layer.nodes);
        pageObjs.push(...flattenRenderedNodes(revNodes, layer.name, layer.layerIndex));
      }

      const pageW = Math.max(40, Math.round(pg.spec.widthIn * INCHES_TO_PX));
      const pageH = Math.max(40, Math.round(pg.spec.heightIn * INCHES_TO_PX));
      const entry: CdrParsedPage = {
        name: `Page ${pg.spec.ignore ? i + 1 : renderedPages.length + 1}`,
        pageWidthPx: pageW,
        pageHeightPx: pageH,
        objects: pageObjs,
      };
      if (!pg.spec.ignore || ignoreLayerFlags) {
        renderedPages.push(entry);
      } else if (pageObjs.length > 0) {
        fallbackPages.push(entry);
      }
    }

    renderedPages.forEach((p, idx) => {
      p.name = `Page ${idx + 1}`;
    });

    let finalPages = renderedPages;
    const anyPrintableHasObjects = renderedPages.some((p) => p.objects.length > 0);
    if (!anyPrintableHasObjects && fallbackPages.length > 0) {
      fallbackPages.forEach((p, idx) => {
        p.name = `Page ${idx + 1}`;
      });
      finalPages = fallbackPages;
    }

    // Rescue objects emitted outside LIST 'page' (e.g. partial fragment or CDR3)
    if (finalPages.length === 0 && this.currentLayerNodes.length > 0) {
      const revNodes = reverseNodeTree(this.currentLayerNodes);
      const objs = flattenRenderedNodes(revNodes, 'Layer 1', 0);
      if (objs.length > 0) {
        finalPages = [
          {
            name: 'Page 1',
            pageWidthPx: Math.max(40, Math.round(this.registry.defaultPage.widthIn * INCHES_TO_PX)),
            pageHeightPx: Math.max(40, Math.round(this.registry.defaultPage.heightIn * INCHES_TO_PX)),
            objects: objs,
          },
        ];
      }
    }

    const totalObjects = finalPages.reduce((sum, p) => sum + p.objects.length, 0);
    return { pages: finalPages, totalObjects };
  }

  parse(rootBytes: Uint8Array): {
    pages: CdrParsedPage[];
    version: number;
  } {
    // Try Waldo CDR v1/v2 first
    if (rootBytes.length >= 8 && rootBytes[0] === 0x57 && rootBytes[1] === 0x4c) {
      return this.parseWaldoDocument(rootBytes);
    }

    const sig = readFourCCAt(rootBytes, 0);
    if (sig !== 'RIFF' && sig !== 'RIFX') {
      return { pages: [], version: 0 };
    }
    const bigEndian = sig === 'RIFX';
    const dv = new DataView(rootBytes.buffer, rootBytes.byteOffset, rootBytes.byteLength);
    const riffSize = dv.getUint32(4, !bigEndian);
    const formType = readFourCCAt(rootBytes, 8);
    this.detectVersionFromFormType(formType);

    const payloadEnd = Math.min(rootBytes.length, 8 + riffSize);

    // Pass 1: StylesCollector
    this.pass = 'styles';
    const c1 = new BinaryCursor(rootBytes, 12);
    this.parseRecords(c1, payloadEnd, bigEndian, 0, []);

    // Decode txsm chunks after all spnd IDs have been discovered across the document
    for (const rawTx of this.pendingTxsmRaw) {
      this.readTxsm(new BinaryCursor(rawTx.bytes, 0), rawTx.bytes.length, rawTx.bigEndian);
    }

    // Pass 2: ContentCollector (with automatic retry ignoring skipLayer/page.ignore if 0 vectors found)
    let result = this.runContentPass(rootBytes, payloadEnd, bigEndian, false);
    if (result.totalObjects === 0) {
      const rescued = this.runContentPass(rootBytes, payloadEnd, bigEndian, true);
      if (rescued.totalObjects > 0) {
        result = rescued;
      }
    }

    return {
      pages: result.pages,
      version: Math.round(this.registry.version / 100),
    };
  }

  private detectVersionFromFormType(formType: string): void {
    if (!formType || formType.length < 4) return;
    const ch = formType[3];
    const code = ch.charCodeAt(0);
    if (ch === ' ') {
      this.registry.version = 300;
      this.registry.precision = 16;
    } else if (code >= 48 && code <= 57) {
      this.registry.version = (code - 48) * 100;
      this.registry.precision = this.registry.version < 600 ? 16 : 32;
    } else if (code >= 65 && code <= 90) {
      this.registry.version = (10 + (code - 65)) * 100;
      this.registry.precision = 32;
    } else if (code >= 97 && code <= 122) {
      this.registry.version = (10 + (code - 97)) * 100;
      this.registry.precision = 32;
    }
  }

  private redirectX6Chunk(
    fourCC: string,
    cursor: BinaryCursor,
    length: number,
    bigEndian: boolean
  ): { cursor: BinaryCursor; length: number } | null {
    if (
      this.registry.version >= 1600 &&
      length === 0x10 &&
      cursor.remaining() >= 12 &&
      fourCC !== 'bbox' &&
      fourCC !== 'vrsn' &&
      fourCC !== 'flgs' &&
      fourCC !== 'spnd'
    ) {
      const savedPos = cursor.tell();
      const streamNumber = cursor.readU32(bigEndian);
      let newLen = cursor.readU32(bigEndian);
      const streamOffset = cursor.readU32(bigEndian);
      const ext = this.externalStreams[streamNumber];
      if (ext && streamOffset < ext.length) {
        if (newLen === 0xffffffff) {
          newLen = ext.length - streamOffset;
        }
        const safeLen = Math.min(newLen, ext.length - streamOffset);
        return {
          cursor: new BinaryCursor(ext.subarray(streamOffset, streamOffset + safeLen), 0),
          length: safeLen,
        };
      }
      if (newLen === 0xffffffff) return null;
      cursor.seek(savedPos);
    }
    return { cursor, length };
  }

  private parseRecords(
    cursor: BinaryCursor,
    endPos: number,
    bigEndian: boolean,
    level: number,
    blockLengths: number[]
  ): void {
    while (cursor.tell() + 8 <= endPos) {
      // Inside cmpr streams skip null padding bytes
      if (blockLengths.length > 0) {
        while (cursor.tell() < endPos && cursor.peekU8() === 0) {
          cursor.readU8();
        }
        if (cursor.tell() + 8 > endPos) break;
      }

      if (level > 64) break;
      const fourCC = cursor.readFourCC();
      let length = cursor.readU32(bigEndian);
      if (blockLengths.length > 0 && length < blockLengths.length) {
        length = blockLengths[length];
      }
      if (!Number.isFinite(length) || length < 0) break;

      const dataStart = cursor.tell();
      const dataEnd = Math.min(endPos, dataStart + length);
      if (dataEnd < dataStart) break;

      if (fourCC === 'LIST') {
        if (dataStart + 4 <= dataEnd) {
          const listType = cursor.readFourCC();
          const listPayloadCursor = new BinaryCursor(
            cursor.bytes.subarray(dataStart + 4, dataEnd),
            0
          );
          this.handleList(listType, listPayloadCursor, dataEnd - (dataStart + 4), bigEndian, level + 1, blockLengths);
        }
      } else {
        const chunkSlice = cursor.bytes.subarray(dataStart, dataEnd);
        this.handleChunk(fourCC, new BinaryCursor(chunkSlice, 0), chunkSlice.length, bigEndian, level);
      }

      let nextPos = dataEnd;
      if (blockLengths.length === 0 && (length & 1) === 1 && nextPos < endPos) {
        nextPos += 1;
      }
      if (nextPos <= dataStart && length === 0) {
        cursor.seek(Math.min(endPos, dataStart + 1));
      } else {
        cursor.seek(nextPos);
      }
    }
  }

  private handleList(
    listType: string,
    cursor: BinaryCursor,
    length: number,
    bigEndian: boolean,
    level: number,
    blockLengths: number[]
  ): void {
    // Completely skip symbol tables, guidelines, grids, and vector fill definition lists
    if (listType === 'sytr' || listType === 'guid' || listType === 'grid' || listType === 'vect') {
      return;
    }

    if (listType === 'cmpr') {
      this.parseCompressedList(cursor, length, bigEndian, level);
      return;
    }

    if (listType === 'page') {
      if (this.pass === 'styles') {
        const prev = this.registry.pages[this.registry.pages.length - 1] || this.registry.defaultPage;
        this.registry.pages.push({
          widthIn: prev.widthIn,
          heightIn: prev.heightIn,
          offsetX: prev.offsetX,
          offsetY: prev.offsetY,
          ignore: false,
        });
        this.isPageProperties = true;
        this.parseRecords(cursor, length, bigEndian, level, blockLengths);
        this.isPageProperties = false;
      } else {
        this.pageCursor += 1;
        this.currentPageSpec = this.registry.pages[this.pageCursor] || this.registry.defaultPage;
        this.isPageProperties = true;
        this.currentPageLayers = [];
        this.currentLayerNodes = [];
        this.layerCounterInPage = 0;
        this.currentLayerName = 'Layer 1';
        this.currentLayerIndex = 0;
        this.groupStack = [];
        this.skipLayer = false;
        this.layerLevel = -1;

        this.parseRecords(cursor, length, bigEndian, level, blockLengths);

        if (this.currentLayerNodes.length > 0) {
          this.currentPageLayers.push({
            name: this.currentLayerName,
            layerIndex: this.currentLayerIndex,
            nodes: this.currentLayerNodes,
          });
          this.currentLayerNodes = [];
        }
        this.allCollectedPages.push({
          spec: this.currentPageSpec,
          layers: this.currentPageLayers,
        });
        this.isPageProperties = false;
      }
      return;
    }

    if (listType === 'layr') {
      this.isPageProperties = false;
      if (this.pass === 'styles') {
        this.parseRecords(cursor, length, bigEndian, level, blockLengths);
        return;
      }
      const prevLayerLevel = this.layerLevel;
      const prevSkipLayer = this.skipLayer;
      const prevLayerName = this.currentLayerName;
      const prevLayerIndex = this.currentLayerIndex;
      this.layerLevel = level;
      this.skipLayer = false;
      this.isLayerFirstFlags = true;
      this.currentLayerIndex = this.layerCounterInPage++;
      this.currentLayerName = `Layer ${this.currentLayerIndex + 1}`;
      this.currentLayerNodes = [];

      this.parseRecords(cursor, length, bigEndian, level, blockLengths);

      if (this.currentLayerNodes.length > 0) {
        this.currentPageLayers.push({
          name: this.currentLayerName,
          layerIndex: this.currentLayerIndex,
          nodes: this.currentLayerNodes,
        });
      }
      this.currentLayerNodes = [];
      this.layerLevel = prevLayerLevel;
      this.skipLayer = prevSkipLayer;
      this.currentLayerName = prevLayerName;
      this.currentLayerIndex = prevLayerIndex;
      this.isLayerFirstFlags = false;
      return;
    }

    if (listType === 'grp ' || listType === 'lnkg') {
      if (this.pass === 'content') {
        if (!this.ignoreLayerFlags && this.skipLayer && level > this.layerLevel) return;
        const savedPendingObj = this.pendingObj;
        this.pendingObj = null;
        this.groupStack.push({ level, transforms: [], nodes: [] });
        this.parseRecords(cursor, length, bigEndian, level, blockLengths);
        const popped = this.groupStack.pop();
        this.pendingObj = savedPendingObj;
        if (popped && popped.nodes.length > 0) {
          const groupNode: RenderedNode = { kind: 'group', children: popped.nodes };
          if (this.groupStack.length > 0) {
            this.groupStack[this.groupStack.length - 1].nodes.push(groupNode);
          } else if (this.pendingObj) {
            this.pendingObj.childNodes.push(groupNode);
          } else {
            this.currentLayerNodes.push(groupNode);
          }
        }
        return;
      }
    }

    if (listType === 'obj ') {
      this.isPageProperties = false;
      if (this.pass === 'content' && !this.ignoreLayerFlags && this.skipLayer && level > this.layerLevel) {
        return;
      }
      if (this.pass === 'content') {
        if (this.pendingObj) {
          this.objStack.push({ level, state: this.pendingObj });
        }
        const curObj = createEmptyPendingObject();
        this.pendingObj = curObj;
        this.parseRecords(cursor, length, bigEndian, level, blockLengths);
        const prev = this.objStack.pop();
        this.pendingObj = prev ? prev.state : null;
        this.emitPendingObject(curObj);
        return;
      }
    }

    this.parseRecords(cursor, length, bigEndian, level, blockLengths);
  }

  private parseCompressedList(
    cursor: BinaryCursor,
    length: number,
    bigEndian: boolean,
    level: number
  ): void {
    const raw = cursor.bytes;
    if (raw.length < 16) return;

    const cmprSize = cursor.readU32(bigEndian);
    cursor.seek(12, true);
    const sig = cursor.readFourCC();
    const u1 = cursor.readU16(bigEndian);
    const u2 = cursor.readU16(bigEndian);

    let dataOffset = -1;
    let blocksOffset = -1;
    if (sig === 'CPng' && u1 === 1 && u2 === 4) {
      dataOffset = cursor.tell();
      if (cmprSize > 4 && dataOffset + cmprSize <= raw.length) {
        blocksOffset = dataOffset + cmprSize;
      }
    } else {
      // Fallback: locate zlib streams inside cmpr payload
      for (let i = 0; i < Math.min(64, raw.length - 4); i++) {
        if (isZlibHeaderAt(raw, i)) {
          dataOffset = i;
          if (cmprSize > 4 && dataOffset + cmprSize <= raw.length && isZlibHeaderAt(raw, dataOffset + cmprSize)) {
            blocksOffset = dataOffset + cmprSize;
          }
          break;
        }
      }
    }

    if (blocksOffset < 0 || !isZlibHeaderAt(raw, blocksOffset)) {
      const scanStart = Math.max(dataOffset + 4, cmprSize > 4 ? dataOffset + cmprSize - 32 : dataOffset + 4);
      const scanEnd = Math.min(raw.length - 6, scanStart + 256);
      let probes = 0;
      for (let k = scanStart; k < scanEnd && probes < 8; k++) {
        if (isZlibHeaderAt(raw, k)) {
          probes++;
          const decTest = tryDecompressZlib(raw.subarray(k), 4 * 1024 * 1024);
          if (decTest && decTest.length >= 4 && decTest.length % 4 === 0) {
            blocksOffset = k;
            break;
          }
        }
      }
    }

    if (dataOffset < 0) return;

    const cmprSlice =
      blocksOffset > dataOffset
        ? raw.subarray(dataOffset, blocksOffset)
        : raw.subarray(dataOffset);
    const decompressedMain =
      tryDecompressZlib(cmprSlice) ||
      (blocksOffset > dataOffset ? tryDecompressZlib(raw.subarray(dataOffset)) : null);
    if (!decompressedMain || decompressedMain.length < 8) return;

    const blockLengths: number[] = [];
    if (blocksOffset > 0 && blocksOffset < raw.length) {
      const decBlocks = tryDecompressZlib(raw.subarray(blocksOffset));
      if (decBlocks && decBlocks.length >= 4) {
        const bc = new BinaryCursor(decBlocks, 0);
        while (bc.remaining() >= 4) {
          blockLengths.push(bc.readU32(bigEndian));
        }
      }
    }

    this.parseRecords(
      new BinaryCursor(decompressedMain, 0),
      decompressedMain.length,
      bigEndian,
      level,
      blockLengths
    );
  }

  private tryExtractLayerName(bytes: Uint8Array): string | null {
    if (bytes.length < 2) return null;
    // Direct UTF-16LE or ASCII layer name string
    const u16 = decodeUtf16LeNullTerm(bytes);
    if (u16 && /^[A-Za-z0-9 _\-.()#]{2,48}$/.test(u16) && !isCorruptOrCodingText(u16)) {
      return u16;
    }
    const ascii = decodeNullTermAsciiOrLatin(bytes);
    if (ascii && /^[A-Za-z0-9 _\-.()#]{2,48}$/.test(ascii) && !isCorruptOrCodingText(ascii)) {
      return ascii;
    }
    return null;
  }

  private handleChunk(
    fourCC: string,
    rawCursor: BinaryCursor,
    rawLength: number,
    bigEndian: boolean,
    level: number
  ): void {
    const redirected = this.redirectX6Chunk(fourCC, rawCursor, rawLength, bigEndian);
    if (!redirected) return;
    const { cursor, length } = redirected;
    if (length === 0) return;

    switch (fourCC) {
      case 'vrsn':
        if (length >= 2) {
          this.registry.version = cursor.readU16(bigEndian);
          this.registry.precision = this.registry.version < 600 ? 16 : 32;
        }
        break;

      case 'name':
      case 'strn':
      case 'lnam':
        if (this.pass === 'content' && this.layerLevel >= 0 && level === this.layerLevel && !this.pendingObj && this.groupStack.length === 0) {
          const candidate = this.tryExtractLayerName(cursor.bytes);
          if (candidate) {
            this.currentLayerName = candidate;
          }
        }
        break;

      case 'spnd':
        if (length >= 4) {
          const spndId = cursor.readU32(bigEndian);
          this.knownSpndIds.add(spndId);
          if (this.pendingObj) {
            this.pendingObj.textId = spndId;
            this.pendingObj.isText = true;
          }
        }
        break;

      case 'flgs':
        if (length >= 4) {
          const flags = cursor.readU32(bigEndian);
          if (this.pass === 'styles') {
            if (this.isPageProperties && this.registry.version >= 400 && (flags & 0x00ff0000) !== 0) {
              const lastPage = this.registry.pages[this.registry.pages.length - 1];
              if (lastPage) lastPage.ignore = true;
            }
          } else {
            if (this.isLayerFirstFlags && level === this.layerLevel) {
              this.isLayerFirstFlags = false;
            }
          }
        }
        break;

      case 'mcfg':
        if (this.pass === 'styles') {
          this.readMcfg(cursor, bigEndian);
        }
        break;

      case 'uidr':
        if (this.pass === 'styles') {
          this.readUidr(cursor, bigEndian);
        }
        break;

      case 'fild':
      case 'fill':
        if (this.pass === 'styles') {
          this.readFild(cursor, bigEndian);
        }
        break;

      case 'outl':
        if (this.pass === 'styles') {
          this.readOutl(cursor, bigEndian);
        }
        break;

      case 'font':
        if (this.pass === 'styles') {
          this.readFont(cursor, length, bigEndian);
        }
        break;

      case 'stlt':
        if (this.pass === 'styles') {
          this.readStlt(cursor, bigEndian);
        }
        break;

      case 'styd':
        if (this.pass === 'styles') {
          this.readStyd(cursor, bigEndian);
        }
        break;

      case 'txsm':
        if (this.pass === 'styles') {
          this.pendingTxsmRaw.push({ bytes: cursor.bytes, bigEndian });
        }
        break;

      case 'bmp ':
      case 'bmpf':
        if (this.pass === 'styles') {
          this.readBmp(cursor, length, bigEndian);
        }
        break;

      case 'bbox':
        if (this.pass === 'content' && this.pendingObj && length >= 8) {
          const coordSize = this.registry.precision < 32 ? 2 : 4;
          if (cursor.remaining() >= coordSize * 4) {
            const x0 = cursor.readCoordinate(this.registry.precision, bigEndian);
            const y0 = cursor.readCoordinate(this.registry.precision, bigEndian);
            const x1 = cursor.readCoordinate(this.registry.precision, bigEndian);
            const y1 = cursor.readCoordinate(this.registry.precision, bigEndian);
            this.pendingObj.bboxIn = {
              minX: Math.min(x0, x1),
              minY: Math.min(y0, y1),
              maxX: Math.max(x0, x1),
              maxY: Math.max(y0, y1),
            };
          }
        }
        break;

      case 'trfd':
        if (this.pass === 'content') {
          const trs = this.readTrfd(cursor, bigEndian);
          if (trs.length > 0) {
            if (this.pendingObj) {
              this.pendingObj.trfdTransforms.push(...trs);
            } else if (this.groupStack.length > 0) {
              this.groupStack[this.groupStack.length - 1].transforms.push(...trs);
            }
          }
        }
        break;

      case 'ppdt':
        if (this.pass === 'content' && this.pendingObj) {
          this.pendingObj.ppdtSpline = this.readPpdt(cursor, bigEndian) || undefined;
        }
        break;

      case 'loda':
      case 'lobj':
        this.readLoda(cursor, length, bigEndian);
        break;
    }
  }

  private readMcfg(cursor: BinaryCursor, bigEndian: boolean): void {
    const v = this.registry.version;
    if (v >= 1300) {
      cursor.seek(12, true);
    } else if (v >= 900) {
      cursor.seek(4, true);
    } else if (v >= 600 && v < 700) {
      cursor.seek(0x1c, true);
    }
    const coordSize = this.registry.precision < 32 ? 2 : 4;
    if (cursor.remaining() < coordSize * 2) return;
    const widthIn = Math.abs(cursor.readCoordinate(this.registry.precision, bigEndian));
    const heightIn = Math.abs(cursor.readCoordinate(this.registry.precision, bigEndian));
    if (widthIn > 0.1 && heightIn > 0.1 && widthIn < 500 && heightIn < 500) {
      const target =
        this.registry.pages.length > 0
          ? this.registry.pages[this.registry.pages.length - 1]
          : this.registry.defaultPage;
      target.widthIn = widthIn;
      target.heightIn = heightIn;
      target.offsetX = -widthIn / 2.0;
      target.offsetY = -heightIn / 2.0;
    }
  }

  private readUidr(cursor: BinaryCursor, bigEndian: boolean): void {
    if (cursor.remaining() < 12) return;
    const colorId = cursor.readU32(bigEndian);
    const col = readCdrColor(cursor, this.registry.version, bigEndian);
    this.registry.documentPalette.set(colorId, col);
  }

  private probeColorNear(
    cursor: BinaryCursor,
    expectedOffset: number,
    version: number,
    bigEndian: boolean
  ): CdrColor {
    cursor.seek(Math.max(0, expectedOffset));
    const direct = readCdrColor(cursor, version, bigEndian);
    if (direct.colorModel <= 0x1e) {
      return direct;
    }
    if (version >= 500) {
      const deltas = [2, -2, 4, -4, 6, -6, 8, -8, 12, -12, 16, -16];
      for (const d of deltas) {
        const off = expectedOffset + d;
        if (off >= 0 && off + 12 <= cursor.length) {
          const b0 = cursor.bytes[off] | (cursor.bytes[off + 1] << 8);
          const pal = cursor.bytes[off + 2] | (cursor.bytes[off + 3] << 8);
          const pad =
            cursor.bytes[off + 4] |
            cursor.bytes[off + 5] |
            cursor.bytes[off + 6] |
            cursor.bytes[off + 7];
          if (b0 >= 1 && b0 <= 0x1e && pal <= 0x40 && pad === 0) {
            cursor.seek(off);
            return readCdrColor(cursor, version, bigEndian);
          }
        }
      }
    }
    return direct;
  }

  private extractColorStringsFromBytes(bytes: Uint8Array): CdrColor[] {
    const out: CdrColor[] = [];
    if (bytes.length < 8) return out;
    const candidates: string[] = [];
    try {
      candidates.push(new TextDecoder('utf-8', { fatal: false }).decode(bytes));
    } catch {}
    try {
      const evenLen = bytes.length - (bytes.length % 2);
      if (evenLen >= 8) {
        candidates.push(new TextDecoder('utf-16le', { fatal: false }).decode(bytes.subarray(0, evenLen)));
      }
    } catch {}
    const rx = /(?:RGB255|CMYK100|CMYK255|CMYK|GRAY255|LAB255|LAB|HSB|HLS|SPOT|PANTONEHX|REGCOLOR),[A-Z0-9_]+,[0-9.,~A-Z_\s]+/gi;
    for (const txt of candidates) {
      const matches = txt.match(rx);
      if (matches) {
        for (const m of matches) {
          const parsed = parseCdrColorString(m.trim());
          if (parsed && parsed.color.colorModel <= 0x1e) {
            out.push(parsed.color);
          }
        }
      }
    }
    return out;
  }

  private scanValidCdrColor(cursor: BinaryCursor, startOff: number, version: number, bigEndian: boolean): CdrColor | null {
    const end = Math.min(cursor.length - 12, startOff + 96);
    for (let off = Math.max(4, startOff); off <= end; off += 2) {
      const model = cursor.bytes[off] | (cursor.bytes[off + 1] << 8);
      const pal = cursor.bytes[off + 2] | (cursor.bytes[off + 3] << 8);
      const pad =
        cursor.bytes[off + 4] |
        cursor.bytes[off + 5] |
        cursor.bytes[off + 6] |
        cursor.bytes[off + 7];
      if (model >= 1 && model <= 0x1e && pal <= 0x40 && pad === 0) {
        cursor.seek(off);
        return readCdrColor(cursor, version, bigEndian);
      }
    }
    return null;
  }

  private readFild(cursor: BinaryCursor, bigEndian: boolean): void {
    const v = this.registry.version;
    if (cursor.remaining() < 6) return;
    const fillId = cursor.readU32(bigEndian);
    if (v >= 1300) cursor.seek(8, true);
    const afterHeaderPos = cursor.tell();
    const fillType = cursor.remaining() >= 2 ? cursor.readU16(bigEndian) : 0xffff;

    if (fillType === 0) {
      this.registry.fills.set(fillId, { fillType: 0 });
      return;
    }

    if (fillType === 1) {
      cursor.seek(v >= 1300 ? 13 : 2, true);
      if (cursor.remaining() >= 5) {
        const color1 = this.probeColorNear(cursor, cursor.tell(), v, bigEndian);
        if (color1.colorModel <= 0x1e) {
          this.registry.fills.set(fillId, { fillType: 1, color1 });
          return;
        }
      }
    }

    if (fillType === 2) {
      cursor.seek(v >= 1300 ? 8 : 2, true);
      const gradType = cursor.readU8();
      let edgeOffset = 0;
      if (v >= 1300) {
        cursor.seek(17, true);
        edgeOffset = cursor.readS16(bigEndian);
      } else if (v >= 600) {
        cursor.seek(15, true);
        edgeOffset = cursor.readS16(bigEndian);
      } else {
        cursor.seek(6, true);
        edgeOffset = cursor.readS16(bigEndian);
      }

      const angle = cursor.readAngle(this.registry.precision, bigEndian);
      const centerX = cursor.readInteger(this.registry.precision, bigEndian);
      const centerY = cursor.readInteger(this.registry.precision, bigEndian);
      if (v >= 600) cursor.seek(2, true);
      const mode = cursor.readU16(bigEndian);
      const midPoint = cursor.readU8() / 100.0;
      cursor.seek(1, true);
      const numStops = cursor.readU16(bigEndian);
      if (v >= 600) cursor.seek(3, true);

      const stops: CdrGradientStop[] = [];
      const minStopBytes = (v >= 500 ? 12 : v >= 400 ? 12 : 5) + (v >= 1500 ? 26 : v >= 1300 ? 5 : 0) + 2;
      for (let i = 0; i < numStops && i < 64 && cursor.remaining() >= minStopBytes; i++) {
        const color = readCdrColor(cursor, v, bigEndian);
        if (v >= 1500) cursor.seek(26, true);
        else if (v >= 1300) cursor.seek(5, true);
        const offset = Math.max(0, Math.min(1, cursor.readU16(bigEndian) / 100.0));
        if (v >= 1300) cursor.seek(3, true);
        stops.push({ color, offset });
      }

      if (stops.length > 0) {
        this.registry.fills.set(fillId, {
          fillType: 2,
          gradient: {
            type: gradType,
            angle,
            edgeOffset,
            centerX,
            centerY,
            mode,
            midPoint: Number.isFinite(midPoint) ? midPoint : 0.5,
            stops,
          },
        });
        return;
      }
    }

    if (fillType === 10) {
      cursor.seek(v >= 1300 ? 22 : 16, true);
      if (cursor.remaining() >= 24) {
        const color1 = readCdrColor(cursor, v, bigEndian);
        const color2 = readCdrColor(cursor, v, bigEndian);
        this.registry.fills.set(fillId, { fillType: 10, color1, color2 });
        return;
      }
    }

    // CorelDRAW X6+ / X7+ fallback: extract embedded color strings or valid binary CdrColor headers
    const strColors = this.extractColorStringsFromBytes(cursor.bytes);
    if (strColors.length >= 2) {
      this.registry.fills.set(fillId, {
        fillType: 2,
        color1: strColors[0],
        gradient: {
          type: 1,
          angle: 0,
          edgeOffset: 0,
          centerX: 0,
          centerY: 0,
          mode: 0,
          midPoint: 0.5,
          stops: strColors.slice(0, 16).map((c, idx) => ({
            color: c,
            offset: idx / Math.max(1, Math.min(16, strColors.length) - 1),
          })),
        },
      });
      return;
    }
    if (strColors.length === 1) {
      this.registry.fills.set(fillId, { fillType: 1, color1: strColors[0] });
      return;
    }

    const scanned = this.scanValidCdrColor(cursor, Math.max(4, afterHeaderPos - 4), v, bigEndian);
    if (scanned) {
      this.registry.fills.set(fillId, { fillType: 1, color1: scanned });
      return;
    }

    if (fillType <= 12) {
      this.registry.fills.set(fillId, { fillType });
    }
  }

  private readOutl(cursor: BinaryCursor, bigEndian: boolean): void {
    const v = this.registry.version;
    if (cursor.remaining() < 12) return;
    const lineId = cursor.readU32(bigEndian);

    if (v >= 1300) {
      let id = 0;
      let lngth = 0;
      while (id !== 1 && cursor.remaining() >= 8) {
        cursor.seek(lngth, true);
        if (cursor.remaining() < 8) break;
        id = cursor.readU32(bigEndian);
        lngth = cursor.readU32(bigEndian);
      }
      if (id !== 1) {
        const strColors = this.extractColorStringsFromBytes(cursor.bytes);
        if (strColors.length > 0) {
          this.registry.outls.set(lineId, {
            lineType: 2,
            capsType: 0,
            joinType: 0,
            lineWidth: 0,
            stretch: 1.0,
            angle: 0,
            color: strColors[0],
            dashArray: [],
          });
        }
        return;
      }
    }

    const lineType = cursor.readU16(bigEndian);
    const capsType = cursor.readU16(bigEndian);
    const joinType = cursor.readU16(bigEndian);
    if (v < 1300 && v >= 600) cursor.seek(2, true);

    const lineWidth = cursor.readCoordinate(this.registry.precision, bigEndian);
    const stretch = cursor.readU16(bigEndian) / 100.0;
    if (v >= 600) cursor.seek(2, true);
    const angle = cursor.readAngle(this.registry.precision, bigEndian);
    cursor.seek(v >= 1300 ? 46 : v >= 600 ? 52 : 0, true);

    let color: CdrColor | null = null;
    if (cursor.remaining() >= 5) {
      const candidate = this.probeColorNear(cursor, cursor.tell(), v, bigEndian);
      if (candidate.colorModel <= 0x1e) color = candidate;
    }
    if (!color) {
      const strColors = this.extractColorStringsFromBytes(cursor.bytes);
      color = strColors[0] || this.scanValidCdrColor(cursor, 8, v, bigEndian);
    }
    if (!color) return;

    let dashArray: number[] = [];
    const dashSkip = v < 600 ? 10 : 16;
    if (cursor.remaining() >= dashSkip + 2) {
      cursor.seek(dashSkip, true);
      const numDash = cursor.readU16(bigEndian);
      for (let i = 0; i < numDash && i < 16 && cursor.remaining() >= 2; i++) {
        const val = cursor.readU16(bigEndian);
        if (val > 0) dashArray.push(val);
      }
    }

    this.registry.outls.set(lineId, {
      lineType,
      capsType,
      joinType,
      lineWidth: Number.isFinite(lineWidth) ? lineWidth : 0,
      stretch: stretch > 0 ? stretch : 1.0,
      angle,
      color,
      dashArray,
    });
  }

  private readFont(cursor: BinaryCursor, length: number, bigEndian: boolean): void {
    if (length < 4) return;
    const fontId = cursor.readU16(bigEndian);
    const fontEncoding = cursor.readU16(bigEndian);
    cursor.seek(this.registry.version >= 600 ? 14 : 0, true);
    const rest = cursor.bytes.subarray(cursor.tell());
    let name = '';
    if (this.registry.version >= 1200) {
      name = decodeUtf16LeNullTerm(rest) || decodeNullTermAsciiOrLatin(rest);
    } else {
      name = decodeNullTermAsciiOrLatin(rest) || decodeUtf16LeNullTerm(rest);
    }
    if (name) {
      this.registry.fonts.set(fontId, { name, encoding: fontEncoding });
    }
  }

  private readStlt(cursor: BinaryCursor, bigEndian: boolean): void {
    if (cursor.remaining() < 8) return;
    const numRecords = cursor.readU32(bigEndian);
    if (!numRecords) return;

    const numFills = cursor.readU32(bigEndian);
    for (let i = 0; i < numFills && cursor.remaining() >= 12; i++) {
      const id = cursor.readU32(bigEndian);
      cursor.seek(4, true);
      const fillId = cursor.readU32(bigEndian);
      this.registry.styleFillMap.set(id, fillId);
    }

    if (cursor.remaining() < 4) return;
    const numOutls = cursor.readU32(bigEndian);
    for (let i = 0; i < numOutls && cursor.remaining() >= 8; i++) {
      const id = cursor.readU32(bigEndian);
      const outlId = cursor.readU32(bigEndian);
      this.registry.styleOutlMap.set(id, outlId);
    }

    if (cursor.remaining() < 4) return;
    const numFonts = cursor.readU32(bigEndian);
    const fontEntryMin = (this.registry.version >= 1000 ? 16 : 12) + (this.registry.precision < 32 ? 2 : 4);
    for (let i = 0; i < numFonts && cursor.remaining() >= fontEntryMin; i++) {
      const id = cursor.readU32(bigEndian);
      if (this.registry.version >= 1000) cursor.seek(4, true);
      const fontId = cursor.readU16(bigEndian);
      const encoding = cursor.readU16(bigEndian);
      cursor.seek(8, true);
      const fontSizeIn = cursor.readCoordinate(this.registry.precision, bigEndian);
      this.registry.styleFontMap.set(id, {
        fontId,
        encoding,
        fontSizeIn: fontSizeIn > 0 && fontSizeIn < 20 ? fontSizeIn : 0.167,
      });
    }

    if (cursor.remaining() < 4) return;
    const numAligns = cursor.readU32(bigEndian);
    for (let i = 0; i < numAligns && cursor.remaining() >= 12; i++) {
      const id = cursor.readU32(bigEndian);
      cursor.seek(4, true);
      const align = cursor.readU32(bigEndian);
      this.registry.styleAlignMap.set(id, cdrAlignFromCode(align));
    }
  }

  private readStyd(cursor: BinaryCursor, bigEndian: boolean): void {
    const v = this.registry.version;
    if (cursor.remaining() < 8) return;
    const styleId = cursor.readUnsigned(this.registry.precision, bigEndian);
    const entry: CdrStyleEntry = {};
    if (v >= 600 && cursor.remaining() >= 20) {
      cursor.seek(4, true);
      const fillId = cursor.readU32(bigEndian);
      const outlId = cursor.readU32(bigEndian);
      if (this.registry.fills.has(fillId)) entry.fillId = fillId;
      if (this.registry.outls.has(outlId)) entry.outlId = outlId;
    }
    if (v >= 1600 && entry.fillId === undefined) {
      const strColors = this.extractColorStringsFromBytes(cursor.bytes);
      if (strColors.length > 0) {
        const synthFillId = -(this.registry.fills.size + 1000);
        this.registry.fills.set(synthFillId, { fillType: 1, color1: strColors[0] });
        entry.fillId = synthFillId;
      }
    }
    if (entry.fillId !== undefined || entry.outlId !== undefined) {
      this.registry.styles.set(styleId, entry);
    }
  }

  private readBmp(cursor: BinaryCursor, length: number, bigEndian: boolean): void {
    if (length < 44) return;
    const imageId = cursor.readU32(bigEndian);
    if (this.registry.version < 600) {
      cursor.seek(14, true);
    } else {
      cursor.seek(46, true);
    }
    const rest = cursor.bytes.subarray(cursor.tell());
    const dataUrl = dibBytesToBmpDataUrl(rest);
    if (dataUrl && rest.length >= 16) {
      const dv = new DataView(rest.buffer, rest.byteOffset, rest.byteLength);
      const w = dv.getInt32(4, true);
      const h = Math.abs(dv.getInt32(8, true));
      this.registry.bitmaps.set(imageId, { width: w, height: h, dataUrl });
    }
  }

  private readTrfd(cursor: BinaryCursor, bigEndian: boolean): CDRTransform[] {
    const v = this.registry.version;
    const startPos = cursor.tell();
    const uSize = this.registry.precision < 32 ? 2 : 4;
    if (cursor.remaining() < uSize * 3) return [];

    const chunkLen = cursor.readUnsigned(this.registry.precision, bigEndian);
    const numArgs = cursor.readUnsigned(this.registry.precision, bigEndian);
    const startOfArgs = cursor.readUnsigned(this.registry.precision, bigEndian);
    if (chunkLen === 0 || numArgs === 0 || numArgs > 64) return [];

    cursor.seek(startPos + startOfArgs);
    const argOffsets: number[] = [];
    for (let i = 0; i < numArgs && cursor.remaining() >= uSize; i++) {
      argOffsets.push(cursor.readUnsigned(this.registry.precision, bigEndian));
    }

    const out: CDRTransform[] = [];
    const coordScale = v < 600 ? 1000.0 : 254000.0;

    for (const off of argOffsets) {
      if (off <= 0 || startPos + off >= cursor.length) continue;
      cursor.seek(startPos + off);
      if (v >= 1300) cursor.seek(8, true);
      if (cursor.remaining() < 2) continue;
      const tmpType = cursor.readU16(bigEndian);
      if (tmpType === 0x08) {
        if (v >= 600) cursor.seek(6, true);
        if (v >= 500) {
          if (cursor.remaining() < 48) continue;
          const v0 = cursor.readDouble(bigEndian);
          const v1 = cursor.readDouble(bigEndian);
          const x0 = cursor.readDouble(bigEndian) / coordScale;
          const v3 = cursor.readDouble(bigEndian);
          const v4 = cursor.readDouble(bigEndian);
          const y0 = cursor.readDouble(bigEndian) / coordScale;
          if (
            [v0, v1, x0, v3, v4, y0].every((n) => Number.isFinite(n) && Math.abs(n) < 1e7)
          ) {
            out.push(new CDRTransform(v0, v1, x0, v3, v4, y0));
          }
        } else {
          if (cursor.remaining() < 24) continue;
          const v0 = cursor.readFixedPoint(bigEndian);
          const v1 = cursor.readFixedPoint(bigEndian);
          const x0 = cursor.readS32(bigEndian) / 1000.0;
          const v3 = cursor.readFixedPoint(bigEndian);
          const v4 = cursor.readFixedPoint(bigEndian);
          const y0 = cursor.readS32(bigEndian) / 1000.0;
          if ([v0, v1, x0, v3, v4, y0].every((n) => Number.isFinite(n))) {
            out.push(new CDRTransform(v0, v1, x0, v3, v4, y0));
          }
        }
      }
    }
    return out;
  }

  private readPpdt(cursor: BinaryCursor, bigEndian: boolean): CDRSplineData | null {
    if (cursor.remaining() < 6) return null;
    const pointNum = cursor.readU16(bigEndian);
    cursor.seek(4, true);
    const coordSize = this.registry.precision < 32 ? 2 : 4;
    if (pointNum === 0 || pointNum > 20000 || cursor.remaining() < pointNum * coordSize * 2) {
      return null;
    }
    const points: Point2D[] = [];
    for (let i = 0; i < pointNum; i++) {
      points.push({
        x: cursor.readCoordinate(this.registry.precision, bigEndian),
        y: cursor.readCoordinate(this.registry.precision, bigEndian),
      });
    }
    const knots: number[] = [];
    const expectedKnots = pointNum + 4;
    for (let i = 0; i < expectedKnots && cursor.remaining() >= 4; i++) {
      knots.push(cursor.readU32(bigEndian));
    }
    return new CDRSplineData(points, knots);
  }

  private readLoda(cursor: BinaryCursor, _length: number, bigEndian: boolean): void {
    const startPos = cursor.tell();
    const uSize = this.registry.precision < 32 ? 2 : 4;
    if (cursor.remaining() < uSize * 5) return;

    const chunkLen = cursor.readUnsigned(this.registry.precision, bigEndian);
    const numArgs = cursor.readUnsigned(this.registry.precision, bigEndian);
    const startOfArgs = cursor.readUnsigned(this.registry.precision, bigEndian);
    const startOfArgTypes = cursor.readUnsigned(this.registry.precision, bigEndian);
    let chunkType = cursor.readUnsigned(this.registry.precision, bigEndian);

    if (chunkLen === 0 || numArgs > 10000) return;
    if (this.registry.version < 400) chunkType += 1;

    if (this.pass === 'content' && this.pendingObj) {
      if (chunkType === 0x26) this.pendingObj.isSpline = true;
      if (chunkType === 0x04 || chunkType === 0x06) {
        this.pendingObj.isText = true;
        if (chunkType === 0x06) this.pendingObj.isParagraphText = true;
      }
    }

    cursor.seek(startPos + startOfArgs);
    const argOffsets: number[] = [];
    for (let i = 0; i < numArgs && cursor.remaining() >= uSize; i++) {
      argOffsets.push(cursor.readUnsigned(this.registry.precision, bigEndian));
    }

    cursor.seek(startPos + startOfArgTypes);
    const argTypes: number[] = new Array(argOffsets.length).fill(0);
    let idx = argOffsets.length;
    while (idx > 0 && cursor.remaining() >= uSize) {
      argTypes[--idx] = cursor.readUnsigned(this.registry.precision, bigEndian);
    }

    let polyPoints: Point2D[] | null = null;
    let polyTypes: number[] | null = null;
    let polyTransform: {
      numAngles: number;
      nextPoint: number;
      rx: number;
      ry: number;
      cx: number;
      cy: number;
    } | null = null;

    for (let i = 0; i < argOffsets.length; i++) {
      const off = argOffsets[i];
      const argType = argTypes[i];
      if (off <= 0 || startPos + off >= cursor.length) continue;
      cursor.seek(startPos + off);

      if (argType === 0x4aba) {
        // Page size override inside LIST 'page'
        if (this.pass === 'styles') {
          const coordSize = this.registry.precision < 32 ? 2 : 4;
          if (cursor.remaining() >= coordSize * 2) {
            const w = Math.abs(cursor.readCoordinate(this.registry.precision, bigEndian));
            const h = Math.abs(cursor.readCoordinate(this.registry.precision, bigEndian));
            if (w > 0.1 && h > 0.1 && w < 500 && h < 500) {
              const target =
                this.registry.pages.length > 0
                  ? this.registry.pages[this.registry.pages.length - 1]
                  : this.registry.defaultPage;
              target.widthIn = w;
              target.heightIn = h;
              target.offsetX = -w / 2.0;
              target.offsetY = -h / 2.0;
            }
          }
        }
        continue;
      }

      if (this.pass !== 'content' || !this.pendingObj) continue;

      switch (argType) {
        case 0x14: // Fill ID
          if (cursor.remaining() >= 4) {
            this.pendingObj.fillId = cursor.readU32(bigEndian);
          }
          break;

        case 0x0a: // Outline ID
          if (cursor.remaining() >= 4) {
            this.pendingObj.outlId = cursor.readU32(bigEndian);
          }
          break;

        case 0xc8: // Style ID
          this.pendingObj.styleId = cursor.readUnsigned(this.registry.precision, bigEndian);
          break;

        case 0x1f40: {
          // Transparency (0..1000)
          const skip = this.registry.version < 1300 ? 10 : 14;
          if (cursor.remaining() >= skip + 2) {
            cursor.seek(skip, true);
            const transp = cursor.readU16(bigEndian);
            if (transp <= 1000) {
              this.pendingObj.opacity = Math.max(0, Math.min(1, 1.0 - transp / 1000.0));
            }
          }
          break;
        }

        case 0x2af8: {
          // Polygon transform
          const coordSize = this.registry.precision < 32 ? 2 : 4;
          if (cursor.remaining() >= 16 + coordSize * 2) {
            const numAngles = cursor.readU32(bigEndian);
            const nextPoint = cursor.readU32(bigEndian);
            cursor.seek(8, true);
            const cx = cursor.readCoordinate(this.registry.precision, bigEndian);
            const cy = cursor.readCoordinate(this.registry.precision, bigEndian);
            polyTransform = {
              numAngles,
              nextPoint,
              rx: 0,
              ry: 0,
              cx,
              cy,
            };
          }
          break;
        }

        case 0x1e: {
          // Geometry by chunkType
          if (chunkType === 0x01) {
            this.readRectangleGeometry(cursor, bigEndian, this.pendingObj.path);
          } else if (chunkType === 0x02) {
            this.readEllipseGeometry(cursor, bigEndian, this.pendingObj.path);
          } else if (chunkType === 0x03) {
            this.readLineAndCurveGeometry(cursor, bigEndian, this.pendingObj.path);
          } else if (chunkType === 0x25) {
            this.readPathGeometry(cursor, bigEndian, this.pendingObj.path);
          } else if (chunkType === 0x14) {
            const pts = this.readRawPointsAndTypes(cursor, bigEndian, false);
            if (pts) {
              polyPoints = pts.points;
              polyTypes = pts.types;
            }
          } else if (chunkType === 0x04 && this.registry.version < 600) {
            // Legacy CDR4/5 inline artistic text
            this.readArtisticText4(cursor, bigEndian);
          } else if (chunkType === 0x05) {
            // Bitmap bounds
            const coordSize = this.registry.precision < 32 ? 2 : 4;
            if (cursor.remaining() >= coordSize * 4 + (this.registry.version < 600 ? 6 : 20)) {
              const x1 = cursor.readCoordinate(this.registry.precision, bigEndian);
              const y1 = cursor.readCoordinate(this.registry.precision, bigEndian);
              const x2 = cursor.readCoordinate(this.registry.precision, bigEndian);
              const y2 = cursor.readCoordinate(this.registry.precision, bigEndian);
              cursor.seek(this.registry.version < 600 ? 2 : 16, true);
              const imageId = cursor.readU32(bigEndian);
              this.pendingObj.bitmapSpec = { x1, y1, x2, y2, imageId };
            }
          }
          break;
        }
      }
    }

    if (this.pass === 'content' && this.pendingObj && polyPoints && polyTypes) {
      if (polyTransform && polyTransform.numAngles >= 3) {
        this.pendingObj.polygon = new CDRPolygon(
          polyPoints,
          polyTypes,
          polyTransform.numAngles,
          polyTransform.nextPoint,
          polyTransform.rx,
          polyTransform.ry,
          polyTransform.cx,
          polyTransform.cy
        );
      } else {
        processPath(polyPoints, polyTypes, this.pendingObj.path);
      }
    }
  }

  private readRectangleGeometry(cursor: BinaryCursor, bigEndian: boolean, out: CDRPath): void {
    const v = this.registry.version;
    const p = this.registry.precision;
    const x1 = cursor.readRectCoord(v, p, bigEndian);
    const y1 = cursor.readRectCoord(v, p, bigEndian);
    if (!Number.isFinite(x1) || !Number.isFinite(y1) || (Math.abs(x1) < 1e-9 && Math.abs(y1) < 1e-9)) {
      return;
    }

    let r0 = 0;
    let r1 = 0;
    let r2 = 0;
    let r3 = 0;
    let cornerType = 0;

    if (v < 1500) {
      r3 = cursor.remaining() >= (p < 32 ? 2 : 4) ? cursor.readCoordinate(p, bigEndian) : 0;
      r2 = r3;
      r1 = r3;
      r0 = r3;
      if (v >= 900 && cursor.remaining() >= (p < 32 ? 6 : 12)) {
        r2 = cursor.readCoordinate(p, bigEndian);
        r1 = cursor.readCoordinate(p, bigEndian);
        r0 = cursor.readCoordinate(p, bigEndian);
      }
    } else if (cursor.remaining() >= 64) {
      cursor.seek(16, true); // scaleX, scaleY
      cursor.readU8(); // scale_with
      cursor.seek(7, true);
      cornerType = cursor.readU8();
      cursor.seek(15, true);
      if (cursor.remaining() >= 32) {
        r3 = cursor.readDouble(bigEndian) / 254000.0;
        r2 = cursor.readDouble(bigEndian) / 254000.0;
        r1 = cursor.readDouble(bigEndian) / 254000.0;
        r0 = cursor.readDouble(bigEndian) / 254000.0;
      }
    }

    const left = Math.min(0, x1);
    const right = Math.max(0, x1);
    const bottom = Math.min(0, y1);
    const top = Math.max(0, y1);
    const maxR = Math.min((right - left) / 2.0, (top - bottom) / 2.0);
    const clampR = (val: number) =>
      Number.isFinite(val) && val > 1e-6 ? Math.min(val, maxR) : 0;

    const c0 = clampR(r0);
    const c1 = clampR(r1);
    const c2 = clampR(r2);
    const c3 = clampR(r3);

    if (c0 === 0 && c1 === 0 && c2 === 0 && c3 === 0) {
      out.appendMoveTo(left, bottom);
      out.appendLineTo(right, bottom);
      out.appendLineTo(right, top);
      out.appendLineTo(left, top);
      out.appendClosePath();
      return;
    }

    const emitCorner = (
      ax: number,
      ay: number,
      cx: number,
      cy: number,
      bx: number,
      by: number,
      rad: number,
      invertX: number,
      invertY: number
    ) => {
      if (rad <= 1e-6) {
        out.appendLineTo(cx, cy);
        return;
      }
      if (cornerType === 2) {
        // Chamfered corner
        out.appendLineTo(bx, by);
      } else if (cornerType === 1) {
        // Scalloped inward corner
        out.appendQuadraticBezierTo(cx + invertX * rad, cy + invertY * rad, bx, by);
      } else {
        // Standard rounded corner
        const k = 0.55228475;
        out.appendCubicBezierTo(
          ax + (cx - ax) * k,
          ay + (cy - ay) * k,
          bx + (cx - bx) * k,
          by + (cy - by) * k,
          bx,
          by
        );
      }
    };

    out.appendMoveTo(left + c0, bottom);
    out.appendLineTo(right - c1, bottom);
    emitCorner(right - c1, bottom, right, bottom, right, bottom + c1, c1, -1, 1);
    out.appendLineTo(right, top - c2);
    emitCorner(right, top - c2, right, top, right - c2, top, c2, -1, -1);
    out.appendLineTo(left + c3, top);
    emitCorner(left + c3, top, left, top, left, top - c3, c3, 1, -1);
    out.appendLineTo(left, bottom + c0);
    emitCorner(left, bottom + c0, left, bottom, left + c0, bottom, c0, 1, 1);
    out.appendClosePath();
  }

  private readEllipseGeometry(cursor: BinaryCursor, bigEndian: boolean, out: CDRPath): void {
    const p = this.registry.precision;
    const coordSize = p < 32 ? 2 : 4;
    if (cursor.remaining() < coordSize * 2) return;

    const x = cursor.readCoordinate(p, bigEndian);
    const y = cursor.readCoordinate(p, bigEndian);
    let angle1 = cursor.remaining() >= coordSize ? cursor.readAngle(p, bigEndian) : 0;
    let angle2 = cursor.remaining() >= coordSize ? cursor.readAngle(p, bigEndian) : 0;
    const pie = cursor.remaining() >= (p < 32 ? 2 : 4) ? cursor.readUnsigned(p, bigEndian) : 0;

    const cx = x / 2.0;
    const cy = y / 2.0;
    const rx = Math.abs(x / 2.0);
    const ry = Math.abs(y / 2.0);
    if (rx < 1e-7 || ry < 1e-7) return;

    const TWO_PI = Math.PI * 2;
    angle1 = ((angle1 % TWO_PI) + TWO_PI) % TWO_PI;
    angle2 = ((angle2 % TWO_PI) + TWO_PI) % TWO_PI;

    const diff = Math.abs(angle1 - angle2);
    if (diff < 1e-6 || Math.abs(diff - TWO_PI) < 1e-6) {
      out.appendArcSegments(cx, cy, rx, ry, 0, TWO_PI, true);
      out.appendClosePath();
    } else {
      let sweep = angle2 - angle1;
      if (sweep <= 0) sweep += TWO_PI;
      out.appendArcSegments(cx, cy, rx, ry, angle1, sweep, true);
      if (pie) {
        out.appendLineTo(cx, cy);
        out.appendClosePath();
      }
    }
  }

  private readRawPointsAndTypes(
    cursor: BinaryCursor,
    bigEndian: boolean,
    isPathChunk: boolean
  ): { points: Point2D[]; types: number[] } | null {
    const p = this.registry.precision;
    const coordSize = p < 32 ? 2 : 4;

    let pointNum = 0;
    if (isPathChunk) {
      if (cursor.remaining() < 24) return null;
      cursor.seek(4, true);
      pointNum = cursor.readU16(bigEndian) + cursor.readU16(bigEndian);
      cursor.seek(16, true);
    } else {
      if (cursor.remaining() < 4) return null;
      pointNum = cursor.readU16(bigEndian);
      cursor.seek(2, true);
    }

    if (pointNum === 0 || pointNum > 500000) return null;
    const needed = pointNum * (coordSize * 2 + 1);
    if (cursor.remaining() < needed) return null;

    const points: Point2D[] = [];
    for (let i = 0; i < pointNum; i++) {
      points.push({
        x: cursor.readCoordinate(p, bigEndian),
        y: cursor.readCoordinate(p, bigEndian),
      });
    }
    const types: number[] = [];
    for (let i = 0; i < pointNum; i++) {
      types.push(cursor.readU8());
    }
    return { points, types };
  }

  private readLineAndCurveGeometry(cursor: BinaryCursor, bigEndian: boolean, out: CDRPath): void {
    const raw = this.readRawPointsAndTypes(cursor, bigEndian, false);
    if (raw) processPath(raw.points, raw.types, out);
  }

  private readPathGeometry(cursor: BinaryCursor, bigEndian: boolean, out: CDRPath): void {
    const raw = this.readRawPointsAndTypes(cursor, bigEndian, true);
    if (raw) processPath(raw.points, raw.types, out);
  }

  private readArtisticText4(cursor: BinaryCursor, bigEndian: boolean): void {
    if (cursor.remaining() < 4 || !this.pendingObj) return;
    const numChars = cursor.readU16(bigEndian);
    if (numChars === 0 || numChars > 10000) return;
    cursor.seek(2, true);
    const bytes = cursor.readBytes(Math.min(numChars, cursor.remaining()));
    const text = sanitizeCdrText(decodeEncodedBytes(bytes, 'windows-1252'));
    if (text) {
      const syntheticId = -(this.registry.texts.size + 1);
      this.pendingObj.textId = syntheticId;
      this.pendingObj.isText = true;
      this.registry.texts.set(syntheticId, {
        textId: syntheticId,
        lines: [{ align: 'left', spans: [{ text, style: { fontName: 'Arial', fontSizeIn: 0.25 } }] }],
      });
    }
  }

  private readTxsm(cursor: BinaryCursor, length: number, bigEndian: boolean): void {
    if (this.registry.version >= 1600) {
      this.readTxsm16(cursor, length, bigEndian);
    } else if (this.registry.version >= 600) {
      this.readTxsm6(cursor, bigEndian);
    } else {
      this.readTxsm5(cursor, bigEndian);
    }
  }

  private readTxsm5(cursor: BinaryCursor, bigEndian: boolean): void {
    if (cursor.remaining() < 36) return;
    cursor.seek(24, true);
    const textId = cursor.readU32(bigEndian);
    const numParas = cursor.readU32(bigEndian);
    if (numParas === 0 || numParas > 500) return;

    const lines: CdrTextLine[] = [];
    for (let pIdx = 0; pIdx < numParas && cursor.remaining() >= 12; pIdx++) {
      cursor.readU16(bigEndian);
      const stlId = cursor.readU16(bigEndian);
      const numChars = cursor.readU32(bigEndian);
      if (numChars > 100000) break;

      const fontInfo = this.registry.styleFontMap.get(stlId);
      const fontDef = fontInfo ? this.registry.fonts.get(fontInfo.fontId) : undefined;
      const encoding = charsetToEncoding(fontInfo?.encoding ?? fontDef?.encoding ?? 0);
      const style: CdrCharacterStyle = {
        fontName: fontDef?.name || 'Arial',
        fontSizeIn: fontInfo?.fontSizeIn || 0.25,
        align: this.registry.styleAlignMap.get(stlId) || 'left',
      };
      const fillId = this.registry.styleFillMap.get(stlId);
      if (fillId !== undefined) {
        const f = this.registry.fills.get(fillId);
        if (f?.color1) {
          style.color = f.color1;
          style.fillHex = cdrColorToHex(f.color1, this.registry.documentPalette);
        }
      }

      const textBytes = cursor.readBytes(Math.min(numChars, cursor.remaining()));
      const text = sanitizeCdrText(decodeEncodedBytes(textBytes, encoding));
      if (text) {
        lines.push({ align: style.align, spans: [{ text, style }] });
      }
    }
    if (lines.length > 0) {
      this.registry.texts.set(textId, { textId, lines });
    }
  }

  private readTxsm6(cursor: BinaryCursor, bigEndian: boolean): void {
    const v = this.registry.version;
    if (cursor.remaining() < 0x30) return;
    const frameFlag = cursor.readU32(bigEndian);
    cursor.seek(0x24, true);
    if (v >= 1500 && frameFlag === 0) {
      // Text on path / extra header
      if (cursor.remaining() < 40) return;
      cursor.seek(37, true);
    } else if (frameFlag !== 0) {
      const numFrames = cursor.readU32(bigEndian);
      if (numFrames > 100) return;
      cursor.seek(numFrames * (v >= 1500 ? 52 : 40), true);
    }

    if (cursor.remaining() < 12) return;
    const textId = cursor.readU32(bigEndian);
    const numParas = cursor.readU32(bigEndian);
    if (numParas === 0 || numParas > 1000) return;

    const lines: CdrTextLine[] = [];
    for (let pIdx = 0; pIdx < numParas && cursor.remaining() >= 8; pIdx++) {
      const pStlId = cursor.readU32(bigEndian);
      const fontInfo = this.registry.styleFontMap.get(pStlId);
      const fontDef = fontInfo ? this.registry.fonts.get(fontInfo.fontId) : undefined;
      const baseStyle: CdrCharacterStyle = {
        fontName: fontDef?.name || 'Arial',
        fontSizeIn: fontInfo?.fontSizeIn || 0.25,
        align: this.registry.styleAlignMap.get(pStlId) || 'left',
      };
      const fillId = this.registry.styleFillMap.get(pStlId);
      if (fillId !== undefined) {
        const f = this.registry.fills.get(fillId);
        if (f?.color1) {
          baseStyle.color = f.color1;
          baseStyle.fillHex = cdrColorToHex(f.color1, this.registry.documentPalette);
        }
      }

      if (cursor.remaining() < 4) break;
      const numStls = cursor.readU32(bigEndian);
      if (numStls > 2000) break;
      const charStyles = new Map<number, CdrCharacterStyle>();
      for (let s = 0; s < numStls && cursor.remaining() >= 12; s++) {
        const charIdx = cursor.readU32(bigEndian);
        const flag = cursor.readU16(bigEndian);
        const st: CdrCharacterStyle = { ...baseStyle };
        if (flag & 0x01 && cursor.remaining() >= 6) {
          const fId = cursor.readU16(bigEndian);
          const enc = cursor.readU16(bigEndian);
          const fd = this.registry.fonts.get(fId);
          if (fd?.name) st.fontName = fd.name;
          st.charSet = enc;
          cursor.seek(2, true);
        }
        if (flag & 0x04 && cursor.remaining() >= 4) {
          const sz = cursor.readCoordinate(this.registry.precision, bigEndian);
          if (sz > 0 && sz < 20) st.fontSizeIn = sz;
        }
        if (flag & 0x10 && cursor.remaining() >= 4) {
          const fRef = cursor.readU32(bigEndian);
          const f = this.registry.fills.get(fRef);
          if (f?.color1) {
            st.color = f.color1;
            st.fillHex = cdrColorToHex(f.color1, this.registry.documentPalette);
          }
        }
        charStyles.set(charIdx, st);
      }

      if (cursor.remaining() < 8) break;
      const numChars = cursor.readU32(bigEndian);
      if (numChars > 100000 || cursor.remaining() < numChars * 2) break;

      if (v >= 1200) {
        // UTF-16LE chars
        const charBytes = cursor.readBytes(numChars * 2);
        const decoded = sanitizeCdrText(new TextDecoder('utf-16le').decode(charBytes));
        if (decoded) {
          lines.push({
            align: baseStyle.align,
            spans: [{ text: decoded, style: charStyles.get(0) || baseStyle }],
          });
        }
      } else {
        const encoding = charsetToEncoding(fontInfo?.encoding ?? fontDef?.encoding ?? 0);
        const charBytes = cursor.readBytes(numChars);
        const decoded = sanitizeCdrText(decodeEncodedBytes(charBytes, encoding));
        if (decoded) {
          lines.push({
            align: baseStyle.align,
            spans: [{ text: decoded, style: charStyles.get(0) || baseStyle }],
          });
        }
      }
    }

    if (lines.length > 0) {
      this.registry.texts.set(textId, { textId, lines });
    }
  }

  private readTxsm16(cursor: BinaryCursor, length: number, bigEndian: boolean): void {
    const bytes = cursor.bytes;
    if (length < 16) return;

    // 1. Identify textId by matching known spnd IDs or libcdr standard offset
    let textId: number | undefined;
    const candidateOffsets = [0x28, 0x2c, 0x30, 0x34, 0x38, 0x3c, 0x40, 0x44, 0x04, 0x08];
    const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    for (const off of candidateOffsets) {
      if (off + 4 <= length) {
        const val = dv.getUint32(off, !bigEndian);
        if (this.knownSpndIds.has(val)) {
          textId = val;
          break;
        }
      }
    }

    // 2. Parse structured JSON style blocks and UTF-16LE text payload deterministically
    const extractedStyle: CdrCharacterStyle = {
      fontName: 'Arial',
      fontSizeIn: 0.25,
      align: 'left',
    };

    const jsonStyleRanges: Array<{ start: number; end: number }> = [];
    for (let i = 0; i + 4 < length; i++) {
      // Look for length-prefixed JSON style block: uint32 len followed by '{'
      if (bytes[i] === 0x7b && bytes[i + 1] === 0x22) {
        let depth = 0;
        let inStr = false;
        let esc = false;
        let end = -1;
        for (let j = i; j < Math.min(length, i + 16384); j++) {
          const ch = bytes[j];
          if (esc) {
            esc = false;
            continue;
          }
          if (ch === 0x5c && inStr) {
            esc = true;
            continue;
          }
          if (ch === 0x22) {
            inStr = !inStr;
            continue;
          }
          if (!inStr) {
            if (ch === 0x7b) depth++;
            else if (ch === 0x7d) {
              depth--;
              if (depth === 0) {
                end = j + 1;
                break;
              }
            }
          }
        }
        if (end > i + 2) {
          const jsonStr = new TextDecoder('utf-8', { fatal: false }).decode(bytes.subarray(i, end));
          applyJsonTextStyle(jsonStr, extractedStyle, this.registry);
          jsonStyleRanges.push({ start: Math.max(0, i - 4), end });
          i = end - 1;
        }
      }
    }

    const insideJsonRange = (pos: number): boolean =>
      jsonStyleRanges.some((r) => pos >= r.start && pos < r.end);

    // 3. Parse length-prefixed UTF-16LE text runs outside JSON style blocks
    const lines: CdrTextLine[] = [];
    const seen = new Set<string>();
    const afterJsonPos =
      jsonStyleRanges.length > 0 ? jsonStyleRanges[jsonStyleRanges.length - 1].end : 0;

    // Scan after the style JSON blocks first for exact (u32 charCount / byteCount) + UTF-16LE text
    for (let off = Math.max(0x28, afterJsonPos - 64); off + 8 < length; off += 2) {
      if (insideJsonRange(off)) continue;
      const byteLen = dv.getUint32(off, !bigEndian);
      if (byteLen >= 2 && byteLen <= 8192 && byteLen % 2 === 0 && off + 4 + byteLen <= length) {
        const sub = bytes.subarray(off + 4, off + 4 + byteLen);
        if (isLikelyUtf16Text(sub)) {
          const decoded = sanitizeCdrText(new TextDecoder('utf-16le').decode(sub));
          if (decoded && !seen.has(decoded)) {
            seen.add(decoded);
            lines.push({
              align: extractedStyle.align,
              spans: [{ text: decoded, style: { ...extractedStyle } }],
            });
            off += 4 + byteLen - 2;
          }
        }
      }
    }

    // Fallback for X6 (charCount * 2 bytes where some bytes are non-ASCII UTF-16LE e.g. Arabic/Hindi)
    if (lines.length === 0) {
      let runStart = -1;
      for (let off = Math.max(0x28, afterJsonPos); off + 1 < length; off += 2) {
        if (insideJsonRange(off)) {
          runStart = -1;
          continue;
        }
        const code = dv.getUint16(off, !bigEndian);
        const validChar =
          (code >= 0x20 && code <= 0x06ff) || // Latin + Arabic + Hebrew
          (code >= 0x0900 && code <= 0x097f) || // Devanagari
          code === 0x0d ||
          code === 0x0a;
        if (validChar) {
          if (runStart < 0) runStart = off;
        } else {
          if (runStart >= 0 && off - runStart >= 4) {
            const decoded = sanitizeCdrText(
              new TextDecoder('utf-16le').decode(bytes.subarray(runStart, off))
            );
            if (decoded && !seen.has(decoded)) {
              seen.add(decoded);
              lines.push({
                align: extractedStyle.align,
                spans: [{ text: decoded, style: { ...extractedStyle } }],
              });
            }
          }
          runStart = -1;
        }
      }
      if (runStart >= 0 && length - runStart >= 4) {
        const decoded = sanitizeCdrText(
          new TextDecoder('utf-16le').decode(bytes.subarray(runStart, length - (length % 2)))
        );
        if (decoded && !seen.has(decoded)) {
          lines.push({
            align: extractedStyle.align,
            spans: [{ text: decoded, style: { ...extractedStyle } }],
          });
        }
      }
    }

    if (lines.length > 0) {
      if (textId === undefined && cursor.length >= 4) {
        textId = dv.getUint32(0, !bigEndian);
      }
      if (textId !== undefined) {
        this.registry.texts.set(textId, { textId, lines });
      }
    }
  }

  private emitPendingObject(objArg?: PendingObjectState | null): void {
    const obj = objArg ?? this.pendingObj;
    if (!obj) return;

    const allTransforms = [...obj.trfdTransforms];
    for (let i = this.groupStack.length - 1; i >= 0; i--) {
      allTransforms.push(...this.groupStack[i].transforms);
    }

    const resolvedStyle = obj.styleId !== undefined ? this.registry.styles.get(obj.styleId) : undefined;
    const fillId = obj.fillId ?? resolvedStyle?.fillId;
    const outlId = obj.outlId ?? resolvedStyle?.outlId;
    const fillDef = fillId !== undefined ? this.registry.fills.get(fillId) : undefined;
    const outlDef = outlId !== undefined ? this.registry.outls.get(outlId) : undefined;
    const opacity = obj.opacity !== undefined ? obj.opacity : 1.0;

    // 1. Resolve Polygon or Spline path if present
    const path = obj.path;
    if (obj.polygon && path.empty()) {
      obj.polygon.createPath(path);
    } else if (obj.isSpline && obj.ppdtSpline && path.empty()) {
      obj.ppdtSpline.createPath(path);
    }

    // 2. Render Vector Path Object (or PowerClip container wrapping childNodes)
    if (!path.empty()) {
      for (const tr of allTransforms) {
        path.transform(tr);
      }
      const d = path.toPageCanvasPx(
        this.currentPageSpec.offsetX,
        this.currentPageSpec.offsetY,
        this.currentPageSpec.heightIn
      );
      if (d.length > 0) {
        const strokeInfo = buildFabricStroke(
          outlDef,
          allTransforms,
          this.registry.documentPalette
        );
        const fillVal = path.isClosed
          ? buildFabricFill(fillDef, opacity, allTransforms, this.registry.documentPalette)
          : 'transparent';

        const isExplicitNoFill = fillDef?.fillType === 0;
        const isExplicitNoStroke =
          outlDef !== undefined && ((outlDef.lineType & 0x1) !== 0 || (outlDef.lineType & 0x6) === 0);
        const stylesUnresolved = fillDef === undefined && outlDef === undefined;

        const hasVisibleFill = fillVal !== 'transparent' && fillVal !== '';
        const hasVisibleStroke = Boolean(strokeInfo.stroke) && strokeInfo.strokeWidth > 0;

        if (obj.childNodes.length > 0) {
          // CorelDRAW PowerClip container: clip nested childNodes cleanly to container vector path
          const containerFill = hasVisibleFill ? fillVal : 'transparent';
          const containerStroke = strokeInfo.stroke || (hasVisibleFill ? undefined : '#111827');
          const containerStrokeWidth =
            strokeInfo.strokeWidth > 0 ? strokeInfo.strokeWidth : hasVisibleFill ? 0 : 0.75;
          const framePath = new fabric.Path(d, {
            fill: containerFill,
            fillRule: 'evenodd',
            stroke: containerStroke,
            strokeWidth: containerStrokeWidth,
            strokeUniform: true,
            strokeLineCap: strokeInfo.strokeLineCap,
            strokeLineJoin: strokeInfo.strokeLineJoin,
            strokeDashArray: strokeInfo.strokeDashArray || undefined,
            opacity,
          });
          (framePath as any).isCurve = true;
          (framePath as any).name = 'PowerClip Frame';
          disableObjectCaching(framePath);

          const revChildren = reverseNodeTree(obj.childNodes);
          const childObjs = flattenRenderedNodes(revChildren, this.currentLayerName, this.currentLayerIndex);
          if (childObjs.length > 0) {
            childObjs.forEach((c) => disableObjectCaching(c));
            const contentGroup = new fabric.Group(childObjs, {
              originX: 'left',
              originY: 'top',
              subTargetCheck: true,
              objectCaching: false,
            });
            (contentGroup as any).isCombinedContentGroup = true;
            disableObjectCaching(contentGroup);

            try {
              const clipShape = new fabric.Path(d, {
                stroke: 'transparent',
                fill: 'black',
                originX: framePath.originX,
                originY: framePath.originY,
                objectCaching: false,
              });
              fabric.util.sendObjectToPlane(clipShape, undefined, contentGroup.calcTransformMatrix());
              contentGroup.clipPath = clipShape;
            } catch {
              // Keep content visible even if clip plane transform cannot be computed
            }

            const powerClipGrp = new fabric.Group([framePath, contentGroup], {
              originX: 'left',
              originY: 'top',
              subTargetCheck: true,
              objectCaching: false,
            });
            (powerClipGrp as any).isPowerClip = true;
            (powerClipGrp as any).customType = 'powerclip';
            (powerClipGrp as any).name = 'PowerClip';
            disableObjectCaching(powerClipGrp);
            this.pushRenderedNode({ kind: 'object', obj: powerClipGrp });
          } else if (hasVisibleFill || hasVisibleStroke || stylesUnresolved || (!isExplicitNoFill && !isExplicitNoStroke)) {
            this.pushRenderedNode({ kind: 'object', obj: framePath });
          }
          return;
        }

        if (hasVisibleFill || hasVisibleStroke || stylesUnresolved || (!isExplicitNoFill && !isExplicitNoStroke)) {
          const finalStroke =
            strokeInfo.stroke || (hasVisibleFill ? undefined : '#111827');
          const finalStrokeWidth =
            strokeInfo.strokeWidth > 0 ? strokeInfo.strokeWidth : hasVisibleFill ? 0 : 0.75;
          const fabricPath = new fabric.Path(d, {
            fill: fillVal,
            fillRule: 'evenodd',
            stroke: finalStroke,
            strokeWidth: finalStrokeWidth,
            strokeUniform: true,
            strokeLineCap: strokeInfo.strokeLineCap,
            strokeLineJoin: strokeInfo.strokeLineJoin,
            strokeDashArray: strokeInfo.strokeDashArray || undefined,
            opacity,
          });
          (fabricPath as any).isCurve = true;
          (fabricPath as any).name = 'Curve / Path';
          disableObjectCaching(fabricPath);
          this.pushRenderedNode({ kind: 'object', obj: fabricPath });
        }
      }
      return;
    }

    // Flush orphaned nested childNodes if outer obj had no container path
    if (obj.childNodes.length > 0 && !obj.isText && !obj.bitmapSpec) {
      for (const childNode of obj.childNodes) {
        this.pushRenderedNode(childNode);
      }
      return;
    }

    // 3. Render Text Object (txsm linked via spnd or CDR4 inline)
    if (obj.isText && obj.textId !== undefined) {
      const textBlock = this.registry.texts.get(obj.textId);
      if (textBlock && textBlock.lines.length > 0) {
        const fullText = textBlock.lines
          .map((l) => l.spans.map((sp) => sp.text).join(''))
          .join('\n')
          .trim();
        if (fullText) {
          const firstSpan = textBlock.lines[0].spans[0];
          const baseStyle = firstSpan?.style || {};

          // Compute anchor & transform
          let originPt: Point2D = { x: 0, y: 0 };
          if (obj.isParagraphText && obj.bboxIn) {
            originPt = { x: obj.bboxIn.minX, y: obj.bboxIn.maxY };
          }
          for (const tr of allTransforms) {
            originPt = tr.applyToPoint(originPt);
          }

          let totalScaleX = 1.0;
          let totalScaleY = 1.0;
          let totalAngleRad = 0;
          for (const tr of allTransforms) {
            totalScaleX *= tr.getScaleX() || 1.0;
            totalScaleY *= tr.getScaleY() || 1.0;
            totalAngleRad += tr.getRotateAngle();
          }
          if (!Number.isFinite(totalScaleX) || totalScaleX <= 0.01 || totalScaleX > 500) {
            totalScaleX = 1.0;
          }
          if (!Number.isFinite(totalScaleY) || totalScaleY <= 0.01 || totalScaleY > 500) {
            totalScaleY = 1.0;
          }

          const fontSizePx = Math.max(
            6,
            (baseStyle.fontSizeIn || 0.22) * totalScaleY * INCHES_TO_PX
          );
          const canvasX = (originPt.x - this.currentPageSpec.offsetX) * INCHES_TO_PX;
          const canvasY =
            (this.currentPageSpec.heightIn - (originPt.y - this.currentPageSpec.offsetY)) *
            INCHES_TO_PX;

          const textFill =
            baseStyle.fillHex ||
            (fillDef ? (buildFabricFill(fillDef, opacity, allTransforms, this.registry.documentPalette) as string) : '#000000');

          const strokeInfo = buildFabricStroke(
            outlDef,
            allTransforms,
            this.registry.documentPalette
          );

          const align = baseStyle.align || 'left';
          const textObj =
            obj.isParagraphText && obj.bboxIn
              ? new fabric.Textbox(fullText, {
                  left: canvasX,
                  top: canvasY,
                  width: Math.max(
                    40,
                    Math.abs(obj.bboxIn.maxX - obj.bboxIn.minX) * totalScaleX * INCHES_TO_PX
                  ),
                  fontFamily: baseStyle.fontName || 'Arial',
                  fontSize: fontSizePx,
                  fontWeight: baseStyle.bold ? 'bold' : 'normal',
                  fontStyle: baseStyle.italic ? 'italic' : 'normal',
                  underline: Boolean(baseStyle.underline),
                  textAlign: align,
                  fill: textFill,
                  stroke: strokeInfo.stroke || undefined,
                  strokeWidth: strokeInfo.strokeWidth,
                  angle: -(totalAngleRad * 180) / Math.PI,
                  opacity,
                  originX: 'left',
                  originY: 'top',
                })
              : new fabric.IText(fullText, {
                  left: canvasX,
                  top: canvasY,
                  fontFamily: baseStyle.fontName || 'Arial',
                  fontSize: fontSizePx,
                  fontWeight: baseStyle.bold ? 'bold' : 'normal',
                  fontStyle: baseStyle.italic ? 'italic' : 'normal',
                  underline: Boolean(baseStyle.underline),
                  textAlign: align,
                  fill: textFill,
                  stroke: strokeInfo.stroke || undefined,
                  strokeWidth: strokeInfo.strokeWidth,
                  angle: -(totalAngleRad * 180) / Math.PI,
                  opacity,
                  originX: align === 'center' ? 'center' : align === 'right' ? 'right' : 'left',
                  originY: fullText.includes('\n') ? 'top' : 'bottom',
                });
          (textObj as any).name = fullText.slice(0, 24);
          disableObjectCaching(textObj);
          this.pushRenderedNode({ kind: 'object', obj: textObj });
        }
      }
      return;
    }

    // 4. Render Embedded Bitmap Object if available
    if (obj.bitmapSpec && typeof document !== 'undefined') {
      const bmpSpec = this.registry.bitmaps.get(obj.bitmapSpec.imageId);
      if (bmpSpec?.dataUrl) {
        let p0: Point2D = { x: obj.bitmapSpec.x1, y: obj.bitmapSpec.y1 };
        let p1: Point2D = { x: obj.bitmapSpec.x2, y: obj.bitmapSpec.y2 };
        for (const tr of allTransforms) {
          p0 = tr.applyToPoint(p0);
          p1 = tr.applyToPoint(p1);
        }
        const cx0 = (Math.min(p0.x, p1.x) - this.currentPageSpec.offsetX) * INCHES_TO_PX;
        const cx1 = (Math.max(p0.x, p1.x) - this.currentPageSpec.offsetX) * INCHES_TO_PX;
        const cy0 =
          (this.currentPageSpec.heightIn - (Math.max(p0.y, p1.y) - this.currentPageSpec.offsetY)) *
          INCHES_TO_PX;
        const cy1 =
          (this.currentPageSpec.heightIn - (Math.min(p0.y, p1.y) - this.currentPageSpec.offsetY)) *
          INCHES_TO_PX;
        const targetW = Math.max(4, cx1 - cx0);
        const targetH = Math.max(4, cy1 - cy0);
        const imgEl = new Image();
        imgEl.decoding = 'async';
        const natW = Math.max(1, bmpSpec.width || targetW);
        const natH = Math.max(1, bmpSpec.height || targetH);
        imgEl.src = bmpSpec.dataUrl;
        const fImg = new fabric.FabricImage(imgEl, {
          left: cx0,
          top: cy0,
          width: natW,
          height: natH,
          scaleX: targetW / natW,
          scaleY: targetH / natH,
          originX: 'left',
          originY: 'top',
          opacity,
          objectCaching: false,
        });
        imgEl.onload = () => {
          const rw = imgEl.naturalWidth || natW;
          const rh = imgEl.naturalHeight || natH;
          fImg.set({
            width: rw,
            height: rh,
            scaleX: targetW / Math.max(1, rw),
            scaleY: targetH / Math.max(1, rh),
            dirty: true,
          });
          fImg.setCoords();
          fImg.canvas?.requestRenderAll();
        };
        disableObjectCaching(fImg);
        this.pushRenderedNode({ kind: 'object', obj: fImg });
      }
    }
  }

  private pushRenderedNode(node: RenderedNode): void {
    if (this.groupStack.length > 0) {
      this.groupStack[this.groupStack.length - 1].nodes.push(node);
    } else if (this.pendingObj) {
      this.pendingObj.childNodes.push(node);
    } else {
      this.currentLayerNodes.push(node);
    }
  }

  private parseWaldoDocument(bytes: Uint8Array): {
    pages: CdrParsedPage[];
    version: number;
  } {
    // Classic CorelDRAW 1/2 ('WL') vector parser
    const vChar = bytes[2];
    const version = vChar === 0x65 ? 200 : 100;
    this.registry.version = version;
    this.registry.precision = 16;

    const c = new BinaryCursor(bytes, 8);
    const nodes: RenderedNode[] = [];
    const pageW = 8.5;
    const pageH = 11.0;

    while (c.remaining() >= 16) {
      const len = c.readU16();
      const type = c.readU8();
      if (len < 4 || c.remaining() < len - 3) break;
      const chunk = c.subCursor(len - 3);
      if (type === 0x01 || type === 0x02) {
        const fillCol = readCdrColor(chunk, version);
        const pts: Point2D[] = [];
        const types: number[] = [];
        while (chunk.remaining() >= 5) {
          const x = chunk.readCoordinate(16);
          const y = chunk.readCoordinate(16);
          const t = chunk.readU8();
          pts.push({ x, y });
          types.push(t);
        }
        if (pts.length >= 2) {
          const p = new CDRPath();
          processPath(pts, types, p);
          const d = p.toPageCanvasPx(-pageW / 2, -pageH / 2, pageH);
          if (d) {
            const fp = new fabric.Path(d, {
              fill: p.isClosed ? cdrColorToHex(fillCol) : 'transparent',
              fillRule: 'evenodd',
              stroke: '#111827',
              strokeWidth: 1,
              strokeUniform: true,
            });
            disableObjectCaching(fp);
            nodes.push({ kind: 'object', obj: fp });
          }
        }
      }
    }

    const objs = flattenRenderedNodes(nodes, 'Layer 1', 0);
    return {
      pages:
        objs.length > 0
          ? [
              {
                name: 'Page 1',
                pageWidthPx: Math.round(pageW * INCHES_TO_PX),
                pageHeightPx: Math.round(pageH * INCHES_TO_PX),
                objects: objs,
              },
            ]
          : [],
      version: Math.round(version / 100),
    };
  }
}

function reverseNodeTree(nodes: RenderedNode[]): RenderedNode[] {
  const reversed: RenderedNode[] = [];
  for (let i = nodes.length - 1; i >= 0; i--) {
    const n = nodes[i];
    if (n.kind === 'group') {
      reversed.push({ kind: 'group', children: reverseNodeTree(n.children) });
    } else {
      reversed.push(n);
    }
  }
  return reversed;
}

function isLikelyUtf16Text(sub: Uint8Array): boolean {
  if (sub.length < 2 || sub.length % 2 !== 0) return false;
  let printable = 0;
  let total = sub.length / 2;
  for (let i = 0; i + 1 < sub.length; i += 2) {
    const code = sub[i] | (sub[i + 1] << 8);
    if (code === 0) return false;
    if (
      (code >= 0x20 && code <= 0x06ff) ||
      (code >= 0x0900 && code <= 0x097f) ||
      code === 0x0d ||
      code === 0x0a
    ) {
      printable++;
    }
  }
  return printable === total;
}

// ============================================================================
// CMX RIFF Parser (for .cmx vector exchange files)
// ============================================================================

function parseCmxDocument(bytes: Uint8Array): CdrParsedPage[] {
  const sig = readFourCCAt(bytes, 0);
  if (sig !== 'RIFF' && sig !== 'RIFX') return [];
  const bigEndian = sig === 'RIFX';
  const form = readFourCCAt(bytes, 8);
  if (!form.startsWith('CMX')) return [];

  const pages: CdrParsedPage[] = [];
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const riffSize = dv.getUint32(4, !bigEndian);
  const endPos = Math.min(bytes.length, 8 + riffSize);

  const cursor = new BinaryCursor(bytes, 12);
  let unitScaleIn = 1 / 1000.0; // default mils -> inches unless 'cont' sets 254000
  const pageW = 8.5;
  const pageH = 11.0;

  const parseList = (c: BinaryCursor, stop: number) => {
    while (c.tell() + 8 <= stop) {
      const tag = c.readFourCC();
      const len = c.readU32(bigEndian);
      const start = c.tell();
      const end = Math.min(stop, start + len);

      if (tag === 'LIST') {
        const lType = c.readFourCC();
        if (lType === 'page') {
          const pageObjs: fabric.FabricObject[] = [];
          const pc = new BinaryCursor(bytes.subarray(start + 4, end), 0);
          while (pc.tell() + 8 <= pc.length) {
            const pTag = pc.readFourCC();
            const pLen = pc.readU32(bigEndian);
            const pStart = pc.tell();
            const pEnd = Math.min(pc.length, pStart + pLen);
            if (pTag === 'poly' && pLen >= 12) {
              const sub = new BinaryCursor(pc.bytes.subarray(pStart, pEnd), 0);
              const count = sub.readU16(bigEndian);
              const pts: Point2D[] = [];
              const types: number[] = [];
              for (let i = 0; i < count && sub.remaining() >= 4; i++) {
                pts.push({
                  x: sub.readS16(bigEndian) * unitScaleIn,
                  y: sub.readS16(bigEndian) * unitScaleIn,
                });
              }
              for (let i = 0; i < count && sub.remaining() >= 1; i++) {
                types.push(sub.readU8());
              }
              if (pts.length >= 2) {
                const path = new CDRPath();
                processPath(pts, types, path);
                const d = path.toPageCanvasPx(-pageW / 2, -pageH / 2, pageH);
                if (d) {
                  const fp = new fabric.Path(d, {
                    fill: path.isClosed ? '#e5e7eb' : 'transparent',
                    fillRule: 'evenodd',
                    stroke: '#111827',
                    strokeWidth: 1,
                    strokeUniform: true,
                  });
                  disableObjectCaching(fp);
                  pageObjs.push(fp);
                }
              }
            }
            pc.seek(pEnd + ((pLen & 1) === 1 && pEnd < pc.length ? 1 : 0));
          }
          if (pageObjs.length > 0) {
            pages.push({
              name: `Page ${pages.length + 1}`,
              pageWidthPx: Math.round(pageW * INCHES_TO_PX),
              pageHeightPx: Math.round(pageH * INCHES_TO_PX),
              objects: pageObjs,
            });
          }
        } else {
          parseList(new BinaryCursor(bytes, start + 4), end);
        }
      } else if (tag === 'cont' && len >= 40) {
        const sub = new BinaryCursor(bytes.subarray(start, end), 0);
        sub.seek(28, true);
        const unit = sub.readU16(bigEndian);
        if (unit === 0x23) unitScaleIn = 1 / 254000.0;
      }
      c.seek(end + ((len & 1) === 1 && end < stop ? 1 : 0));
    }
  };

  parseList(cursor, endPos);
  return pages;
}

// ============================================================================
// ZIP Container Manifest Extractor (dataFileList.dat)
// ============================================================================

function decodeManifestText(rawManifest: Uint8Array): string {
  if (rawManifest.length >= 2 && rawManifest[0] === 0xff && rawManifest[1] === 0xfe) {
    return new TextDecoder('utf-16le', { fatal: false }).decode(rawManifest.subarray(2));
  }
  if (rawManifest.length >= 2 && rawManifest[0] === 0xfe && rawManifest[1] === 0xff) {
    return new TextDecoder('utf-16be', { fatal: false }).decode(rawManifest.subarray(2));
  }
  if (
    rawManifest.length >= 3 &&
    rawManifest[0] === 0xef &&
    rawManifest[1] === 0xbb &&
    rawManifest[2] === 0xbf
  ) {
    return new TextDecoder('utf-8', { fatal: false }).decode(rawManifest.subarray(3));
  }
  // Heuristic for UTF-16LE without BOM (every second byte is 0x00)
  if (rawManifest.length >= 4 && rawManifest[1] === 0 && rawManifest[3] === 0) {
    return new TextDecoder('utf-16le', { fatal: false }).decode(rawManifest);
  }
  return new TextDecoder('utf-8', { fatal: false }).decode(rawManifest);
}

function resolveExternalDatStreams(
  entries: Array<[string, Uint8Array]>
): { rootBytes: Uint8Array | null; externalStreams: Uint8Array[] } {
  const datLookup = new Map<string, Uint8Array>();
  const sortedDatStreams: Array<{ norm: string; data: Uint8Array }> = [];

  for (const [name, data] of entries) {
    if (!data || data.length === 0) continue;
    const norm = name.replace(/\\/g, '/').replace(/^\/+/, '').replace(/^\.\//, '').toLowerCase();
    const isDataStream =
      (/\.dat$/i.test(norm) || /(?:^|\/)(?:content\/)?data\//i.test(norm)) &&
      !/root\.dat$/i.test(norm) &&
      !/datafilelist\.dat$/i.test(norm);

    if (isDataStream) {
      datLookup.set(norm, data);
      const base = norm.split('/').pop() || norm;
      datLookup.set(base, data);
      sortedDatStreams.push({ norm, data });
    }
  }

  sortedDatStreams.sort((a, b) =>
    a.norm.localeCompare(b.norm, undefined, { numeric: true })
  );

  // Ordered manifest from content/dataFileList.dat (exact 0-based streamNumber index)
  const manifestEntry = entries.find(([name]) => /datafilelist\.dat$/i.test(name));
  const externalStreams: Uint8Array[] = [];

  if (manifestEntry) {
    let rawManifest = manifestEntry[1];
    if (isZlibHeaderAt(rawManifest, 0)) {
      rawManifest = tryDecompressZlib(rawManifest) || rawManifest;
    }
    const text = decodeManifestText(rawManifest).replace(/[\u0000\uFEFF\uFFFD]/g, '');
    const names = text
      .split(/\r?\n/)
      .map((s) =>
        s
          .trim()
          .replace(/\\/g, '/')
          .replace(/^\/+/, '')
          .replace(/^\.\//, '')
          .toLowerCase()
      )
      .filter(Boolean);

    for (const fname of names) {
      const base = fname.split('/').pop() || fname;
      const hit =
        datLookup.get(`content/data/${fname}`) ||
        datLookup.get(`content/${fname}`) ||
        datLookup.get(fname) ||
        datLookup.get(base);
      if (hit) {
        externalStreams.push(hit);
      } else {
        externalStreams.push(new Uint8Array(0));
      }
    }
  }

  if (!externalStreams.some((b) => b.length > 0)) {
    externalStreams.length = 0;
    externalStreams.push(...sortedDatStreams.map((e) => e.data));
  }

  const riffEntry =
    entries.find(([name]) => /content\/riffdata\.cdr$/i.test(name)) ||
    entries.find(([name]) => /riffdata\.cdr$/i.test(name)) ||
    entries.find(([name]) => /content\/root\.dat$/i.test(name)) ||
    entries.find(([name]) => /root\.dat$/i.test(name)) ||
    entries.find(([, data]) => {
      const s = readFourCCAt(data, 0);
      return s === 'RIFF' || s === 'RIFX';
    });

  let rootBytes: Uint8Array | null = null;
  if (riffEntry) {
    const raw = riffEntry[1];
    const sig = readFourCCAt(raw, 0);
    if (sig !== 'RIFF' && sig !== 'RIFX' && isZlibHeaderAt(raw, 0)) {
      rootBytes = tryDecompressZlib(raw) || raw;
    } else {
      rootBytes = raw;
    }
  } else if (sortedDatStreams.length > 0) {
    rootBytes = sortedDatStreams[0].data;
  }

  return { rootBytes, externalStreams };
}

// ============================================================================
// Public Entry Point (Pure Vector Extraction Only — NO Raster Preview Fallbacks)
// ============================================================================

export async function parseCdrFile(
  file: File,
  fallbackPage: PageConfig
): Promise<CdrParseResult | null> {
  // Optional Electron/desktop backend lossless SVG bridge (e.g., Inkscape/LibreOffice)
  const nativeSvg = await tryNativeDesktopCdrToSvg(file);
  if (nativeSvg) {
    try {
      const parseSvgLenPx = (raw: string | undefined): number | null => {
        if (!raw) return null;
        const m = raw.trim().match(/^([\d.]+)\s*(mm|cm|in|pt|px)?$/i);
        if (!m) return null;
        const v = Number(m[1]);
        if (!Number.isFinite(v) || v <= 0) return null;
        const unit = (m[2] || 'px').toLowerCase();
        if (unit === 'mm') return Math.round((v / 25.4) * 96);
        if (unit === 'cm') return Math.round((v / 2.54) * 96);
        if (unit === 'in') return Math.round(v * 96);
        if (unit === 'pt') return Math.round((v / 72) * 96);
        return Math.round(v);
      };
      const svgTag = nativeSvg.match(/<svg\b[^>]*>/i)?.[0] || '';
      const wAttr = svgTag.match(/\bwidth\s*=\s*["']([^"']+)["']/i)?.[1];
      const hAttr = svgTag.match(/\bheight\s*=\s*["']([^"']+)["']/i)?.[1];
      const vbMatch = svgTag.match(/\bviewBox\s*=\s*["']\s*[-.\d]+\s+[-.\d]+\s+([\d.]+)\s+([\d.]+)\s*["']/i);
      const parsedW = parseSvgLenPx(wAttr) || (vbMatch ? Math.round(Number(vbMatch[1])) : null);
      const parsedH = parseSvgLenPx(hAttr) || (vbMatch ? Math.round(Number(vbMatch[2])) : null);

      const res = await fabric.loadSVGFromString(nativeSvg);
      const objs = (res.objects || []).filter(Boolean) as fabric.FabricObject[];
      objs.forEach((o) => disableObjectCaching(o));
      if (objs.length > 0) {
        return {
          objects: objs,
          pageWidthPx: parsedW && parsedW >= 32 ? parsedW : fallbackPage.width,
          pageHeightPx: parsedH && parsedH >= 32 ? parsedH : fallbackPage.height,
          sourceKind: 'svg',
        };
      }
    } catch {}
  }

  const buf = await file.arrayBuffer();
  const bytes = new Uint8Array(buf);
  if (bytes.length < 12) {
    return {
      objects: [],
      sourceKind: 'riff-vector',
      errorMessage: `"${file.name}" is empty or corrupted — no CorelDRAW vector data found.`,
    };
  }

  // 1. PKZIP Container (CorelDRAW X4 - 2025 .cdr)
  if (bytes[0] === 0x50 && bytes[1] === 0x4b && (bytes[2] === 0x03 || bytes[2] === 0x05)) {
    try {
      const files = unzipSync(bytes, {
        filter(file) {
          const norm = file.name.replace(/\\/g, '/').replace(/^\/+/, '').toLowerCase();
          // Skip previews, thumbnails, metadata, color profiles, and fonts to avoid OOM crashes on 15MB+ CDRs
          if (/^(previews?|thumbnails?|metadata|color|styles|fonts?)\//.test(norm)) return false;
          if (/\.(png|jpe?g|gif|webp|bmp|tiff?|icc|icm|xml|pdf|eps|ps)$/i.test(norm)) return false;
          // Skip single streams over 32MB uncompressed
          if (file.originalSize > 32 * 1024 * 1024) return false;
          return true;
        },
      });
      const entries = Object.entries(files);

      // Parse primary RIFF/DAT vector stream first
      const { rootBytes, externalStreams } = resolveExternalDatStreams(entries);
      let detectedVersion = 0;
      if (rootBytes) {
        const parser = new LibCdrParser(externalStreams);
        const parsed = parser.parse(rootBytes);
        detectedVersion = parsed.version;
        const hasAnyVector = parsed.pages.some((p) => p.objects.length > 0);
        if (hasAnyVector) {
          const primaryObjs =
            parsed.pages[0]?.objects.length > 0
              ? parsed.pages[0].objects
              : parsed.pages.find((p) => p.objects.length > 0)?.objects || [];
          return {
            objects: primaryObjs,
            pages: parsed.pages,
            pageWidthPx: parsed.pages[0]?.pageWidthPx || fallbackPage.width,
            pageHeightPx: parsed.pages[0]?.pageHeightPx || fallbackPage.height,
            sourceKind: 'zip-riff',
            versionLabel: `CorelDRAW v${parsed.version}`,
          };
        }
      }

      // Check for embedded vector SVG inside content/ (never preview/thumbnail folders)
      for (const [name, data] of entries) {
        if (/\.svg$/i.test(name) && !/^(previews?|metadata|thumbnails?)\//i.test(name.replace(/\\/g, '/'))) {
          const svgText = new TextDecoder().decode(data);
          if (svgText.includes('<svg')) {
            const res = await fabric.loadSVGFromString(svgText);
            const objs = (res.objects || []).filter(Boolean) as fabric.FabricObject[];
            objs.forEach((o) => disableObjectCaching(o));
            if (objs.length > 0) {
              return {
                objects: objs,
                pageWidthPx: fallbackPage.width,
                pageHeightPx: fallbackPage.height,
                sourceKind: 'svg',
              };
            }
          }
        }
      }

      const verHint = detectedVersion > 0 ? ` (CorelDRAW v${detectedVersion})` : '';
      return {
        objects: [],
        sourceKind: 'zip-riff',
        versionLabel: detectedVersion > 0 ? `CorelDRAW v${detectedVersion}` : undefined,
        errorMessage: `Could not extract raw vector paths from "${file.name}"${verHint}. Re-save as CorelDRAW X5/X6 with uncompressed vectors or SVG to edit shapes cleanly.`,
      };
    } catch (err) {
      console.warn('ZIP CDR unpack failed:', err);
      return {
        objects: [],
        sourceKind: 'zip-riff',
        errorMessage: `Could not unpack "${file.name}" — the CorelDRAW archive may be corrupted or encrypted.`,
      };
    }
  }

  // 2. Classic RIFF / RIFX CDR or CMX or Waldo WL stream
  const sig = readFourCCAt(bytes, 0);
  if (sig === 'RIFF' || sig === 'RIFX' || (bytes[0] === 0x57 && bytes[1] === 0x4c)) {
    const form = readFourCCAt(bytes, 8);
    if (form.startsWith('CMX')) {
      const cmxPages = parseCmxDocument(bytes);
      if (cmxPages.length > 0 && cmxPages.some((p) => p.objects.length > 0)) {
        return {
          objects: cmxPages[0].objects,
          pages: cmxPages,
          pageWidthPx: cmxPages[0].pageWidthPx,
          pageHeightPx: cmxPages[0].pageHeightPx,
          sourceKind: 'riff-vector',
          versionLabel: 'CorelDRAW CMX',
        };
      }
    }

    const parser = new LibCdrParser([]);
    const parsed = parser.parse(bytes);
    const hasAnyVector = parsed.pages.some((p) => p.objects.length > 0);
    if (hasAnyVector) {
      const primaryObjs =
        parsed.pages[0]?.objects.length > 0
          ? parsed.pages[0].objects
          : parsed.pages.find((p) => p.objects.length > 0)?.objects || [];
      return {
        objects: primaryObjs,
        pages: parsed.pages,
        pageWidthPx: parsed.pages[0]?.pageWidthPx || fallbackPage.width,
        pageHeightPx: parsed.pages[0]?.pageHeightPx || fallbackPage.height,
        sourceKind: 'riff-vector',
        versionLabel: `CorelDRAW v${parsed.version}`,
      };
    }

    const verHint = parsed.version > 0 ? ` (CorelDRAW v${parsed.version})` : '';
    return {
      objects: [],
      sourceKind: 'riff-vector',
      versionLabel: parsed.version > 0 ? `CorelDRAW v${parsed.version}` : undefined,
      errorMessage: `No editable vector paths found in "${file.name}"${verHint} — the file may be empty, locked, or use an unsupported version.`,
    };
  }

  // 3. SVG / XML wrapped inside .cdr
  try {
    const text = new TextDecoder().decode(bytes).trim();
    if (text.includes('<svg')) {
      const res = await fabric.loadSVGFromString(text);
      const objs = (res.objects || []).filter(Boolean) as fabric.FabricObject[];
      objs.forEach((o) => disableObjectCaching(o));
      if (objs.length > 0) {
        return { objects: objs, sourceKind: 'svg' };
      }
    }
  } catch {}

  return {
    objects: [],
    sourceKind: 'riff-vector',
    errorMessage: `"${file.name}" is not a supported or uncorrupted CorelDRAW vector file.`,
  };
}
