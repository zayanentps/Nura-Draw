import * as fabric from 'fabric';
import { unzipSync, unzlibSync } from 'fflate';
import { PageConfig } from '../types';
import { disableObjectCaching } from './canvasHelpers';

export interface CdrParseResult {
  objects: fabric.FabricObject[];
  pageWidthPx?: number;
  pageHeightPx?: number;
  sourceKind: 'riff-vector' | 'riff-preview' | 'zip-riff' | 'zip-preview' | 'svg' | 'json';
  versionLabel?: string;
}

const DEFAULT_DPI = 96;
const CDR_UNITS_PER_INCH_V6_PLUS = 254000;
const CDR_UNITS_PER_INCH_LEGACY = 1000;

function readFourCC(bytes: Uint8Array, offset: number): string {
  if (offset + 4 > bytes.length) return '';
  return String.fromCharCode(
    bytes[offset],
    bytes[offset + 1],
    bytes[offset + 2],
    bytes[offset + 3]
  );
}

function isPrintableFourCC(tag: string): boolean {
  if (tag.length !== 4) return false;
  for (let i = 0; i < 4; i++) {
    const c = tag.charCodeAt(i);
    if (c < 0x20 || c > 0x7e) return false;
  }
  return true;
}

function parseCdrVersion(formType: string): number {
  if (!formType || formType.length < 4) return 9;
  const ch = formType[3];
  const code = ch.charCodeAt(0);
  if (code >= 48 && code <= 57) return code - 48; // '0'..'9'
  if (code >= 65 && code <= 90) return 10 + (code - 65); // 'A'..'Z' -> 10..35
  if (code >= 97 && code <= 122) return 10 + (code - 97); // 'a'..'z'
  return 9;
}

function cmykToHex(c: number, m: number, y: number, k: number, maxVal = 100): string {
  const cn = Math.max(0, Math.min(1, c / maxVal));
  const mn = Math.max(0, Math.min(1, m / maxVal));
  const yn = Math.max(0, Math.min(1, y / maxVal));
  const kn = Math.max(0, Math.min(1, k / maxVal));
  const r = Math.round(255 * (1 - cn) * (1 - kn));
  const g = Math.round(255 * (1 - mn) * (1 - kn));
  const b = Math.round(255 * (1 - yn) * (1 - kn));
  return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`;
}

function rgbToHex(r: number, g: number, b: number): string {
  const rc = Math.max(0, Math.min(255, Math.round(r)));
  const gc = Math.max(0, Math.min(255, Math.round(g)));
  const bc = Math.max(0, Math.min(255, Math.round(b)));
  return `#${rc.toString(16).padStart(2, '0')}${gc.toString(16).padStart(2, '0')}${bc.toString(16).padStart(2, '0')}`;
}

function parseCdrColor(bytes: Uint8Array, offset: number, version: number): string | null {
  if (offset + 12 > bytes.length) return null;
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const model = dv.getUint16(offset, true);

  // CorelDRAW color models:
  // 2 / 3 = CMYK (0..100 or 0..255), 4 = CMYK255, 5 = RGB/BGR, 9 = Grayscale, 17 = Lab
  if (model === 5 || model === 6) {
    // RGB stored in 4 bytes at offset+8 (B, G, R, unused) or offset+6..9
    const b0 = bytes[offset + 8];
    const b1 = bytes[offset + 9];
    const b2 = bytes[offset + 10];
    return rgbToHex(b2, b1, b0);
  }
  if (model === 4) {
    const c = bytes[offset + 8];
    const m = bytes[offset + 9];
    const y = bytes[offset + 10];
    const k = bytes[offset + 11];
    return cmykToHex(c, m, y, k, 255);
  }
  if (model === 2 || model === 3) {
    const c = bytes[offset + 8];
    const m = bytes[offset + 9];
    const y = bytes[offset + 10];
    const k = bytes[offset + 11];
    const scale = c > 100 || m > 100 || y > 100 || k > 100 ? 255 : 100;
    return cmykToHex(c, m, y, k, scale);
  }
  if (model === 9) {
    const g = version >= 6 ? bytes[offset + 8] : 255 - bytes[offset + 8];
    return rgbToHex(g, g, g);
  }

  // Heuristic fallback for unknown models if non-zero RGB bytes exist at +8
  const r = bytes[offset + 10];
  const g = bytes[offset + 9];
  const b = bytes[offset + 8];
  if (r !== undefined && g !== undefined && b !== undefined) {
    return rgbToHex(r, g, b);
  }
  return null;
}

interface RiffChunk {
  tag: string;
  listType?: string;
  data: Uint8Array;
  children: RiffChunk[];
}

function findZlibOffsets(bytes: Uint8Array, maxScan = 128): number[] {
  const hits: number[] = [];
  const limit = Math.min(bytes.length - 2, maxScan);
  for (let i = 0; i < limit; i++) {
    if (bytes[i] === 0x78 && (bytes[i + 1] === 0x9c || bytes[i + 1] === 0xda || bytes[i + 1] === 0x01 || bytes[i + 1] === 0x5e)) {
      hits.push(i);
    }
  }
  return hits;
}

function decompressCmprList(
  payload: Uint8Array,
  littleEndian: boolean
): RiffChunk[] {
  // LIST cmpr contains compressed Part 1 (chunks) and optional Part 2 (uint32 sizes)
  const dv = new DataView(payload.buffer, payload.byteOffset, payload.byteLength);
  let pos = 0;

  let part1Uncompressed: Uint8Array | null = null;
  let part2Sizes: number[] = [];

  if (payload.length >= 12) {
    const compressedSize = dv.getUint32(0, littleEndian);
    const blocksCount = dv.getUint32(8, littleEndian);
    // Scan for zlib header in payload
    const zlibHits = findZlibOffsets(payload, Math.min(payload.length, 96));
    for (const zOff of zlibHits) {
      try {
        const endHint =
          compressedSize > 0 && zOff + compressedSize <= payload.length
            ? zOff + compressedSize
            : payload.length;
        const raw = unzlibSync(payload.subarray(zOff, endHint));
        if (raw.length >= 8 && isPrintableFourCC(readFourCC(raw, 0))) {
          part1Uncompressed = raw;
          pos = endHint;
          break;
        }
      } catch {
        // try full slice
        try {
          const raw = unzlibSync(payload.subarray(zOff));
          if (raw.length >= 8 && isPrintableFourCC(readFourCC(raw, 0))) {
            part1Uncompressed = raw;
            break;
          }
        } catch {
          // continue scanning
        }
      }
    }

    // Try decompressing Part 2 size table if blocksCount looks plausible
    if (part1Uncompressed && blocksCount > 0 && blocksCount < 200000 && pos > 0 && pos < payload.length - 4) {
      const p2Hits = findZlibOffsets(payload.subarray(pos), Math.min(payload.length - pos, 64));
      for (const relOff of p2Hits) {
        try {
          const rawSizes = unzlibSync(payload.subarray(pos + relOff));
          const sdv = new DataView(rawSizes.buffer, rawSizes.byteOffset, rawSizes.byteLength);
          const count = Math.floor(rawSizes.length / 4);
          const arr: number[] = [];
          for (let i = 0; i < count; i++) {
            arr.push(sdv.getUint32(i * 4, littleEndian));
          }
          if (arr.length > 0) {
            part2Sizes = arr;
            break;
          }
        } catch {
          // ignore
        }
      }
    }
  }

  if (!part1Uncompressed) return [];
  return parseRiffChunkSequence(part1Uncompressed, 0, part1Uncompressed.length, littleEndian, part2Sizes);
}

function parseRiffChunkSequence(
  bytes: Uint8Array,
  start: number,
  end: number,
  littleEndian: boolean,
  sizeLookup?: number[]
): RiffChunk[] {
  const out: RiffChunk[] = [];
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let pos = start;

  while (pos + 8 <= end) {
    const tag = readFourCC(bytes, pos);
    if (!isPrintableFourCC(tag)) break;
    const rawSize = dv.getUint32(pos + 4, littleEndian);
    const size =
      sizeLookup && sizeLookup.length > 0 && rawSize < sizeLookup.length
        ? sizeLookup[rawSize]
        : rawSize;

    pos += 8;
    if (size > end - pos) break;

    const payload = bytes.subarray(pos, pos + size);
    const paddedNext = pos + size + (size % 2);

    if ((tag === 'RIFF' || tag === 'RIFX' || tag === 'LIST') && size >= 4) {
      const listType = readFourCC(payload, 0);
      let children: RiffChunk[] = [];
      if (tag === 'LIST' && listType === 'cmpr') {
        children = decompressCmprList(payload.subarray(4), littleEndian);
      } else {
        children = parseRiffChunkSequence(payload, 4, payload.length, littleEndian, sizeLookup);
      }
      out.push({ tag, listType, data: payload, children });
    } else {
      out.push({ tag, data: payload, children: [] });
    }

    pos = paddedNext;
  }

  return out;
}

function collectChunksByTag(chunks: RiffChunk[], tag: string, listType?: string): RiffChunk[] {
  const res: RiffChunk[] = [];
  const visit = (list: RiffChunk[]) => {
    for (const c of list) {
      if (c.tag === tag && (!listType || c.listType === listType)) {
        res.push(c);
      }
      if (c.children.length > 0) visit(c.children);
    }
  };
  visit(chunks);
  return res;
}

function wrapDibAsBmpDataUrl(dibBytes: Uint8Array): string | null {
  if (dibBytes.length < 40) return null;
  const dv = new DataView(dibBytes.buffer, dibBytes.byteOffset, dibBytes.byteLength);
  const headerSize = dv.getUint32(0, true);
  if (headerSize < 12 || headerSize > 124) return null;

  const bitCount = headerSize >= 40 ? dv.getUint16(14, true) : dv.getUint16(10, true);
  const clrUsed = headerSize >= 40 ? dv.getUint32(32, true) : 0;
  let paletteBytes = 0;
  if (bitCount <= 8) {
    const entries = clrUsed > 0 ? clrUsed : 1 << bitCount;
    paletteBytes = entries * (headerSize === 12 ? 3 : 4);
  }

  const pixelOffset = 14 + headerSize + paletteBytes;
  const bmpBuffer = new Uint8Array(14 + dibBytes.length);
  const bmpView = new DataView(bmpBuffer.buffer);
  bmpBuffer[0] = 0x42; // 'B'
  bmpBuffer[1] = 0x4d; // 'M'
  bmpView.setUint32(2, bmpBuffer.length, true);
  bmpView.setUint32(6, 0, true);
  bmpView.setUint32(10, Math.min(bmpBuffer.length, pixelOffset), true);
  bmpBuffer.set(dibBytes, 14);

  return uint8ToDataUrl(bmpBuffer, 'image/bmp');
}

function uint8ToDataUrl(bytes: Uint8Array, mime: string): string {
  let bin = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    bin += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return `data:${mime};base64,${btoa(bin)}`;
}

async function createImageObjectFromDataUrl(
  dataUrl: string,
  targetPageW: number,
  targetPageH: number
): Promise<fabric.FabricImage | null> {
  try {
    const img = await fabric.FabricImage.fromURL(dataUrl);
    const iw = img.width || 100;
    const ih = img.height || 100;
    const maxW = Math.max(120, targetPageW * 0.85);
    const maxH = Math.max(120, targetPageH * 0.85);
    const scale = Math.min(maxW / iw, maxH / ih, 2);
    img.set({
      left: Math.max(0, (targetPageW - iw * scale) / 2),
      top: Math.max(0, (targetPageH - ih * scale) / 2),
      scaleX: scale,
      scaleY: scale,
      originX: 'left',
      originY: 'top',
    });
    disableObjectCaching(img);
    return img;
  } catch {
    return null;
  }
}

interface CdrStyleFill {
  fill: string;
}

interface CdrStyleOutline {
  stroke: string;
  strokeWidth: number;
}

function parseRiffCdrVectorContent(
  bytes: Uint8Array,
  fallbackPage: PageConfig
): {
  objects: fabric.FabricObject[];
  pageWidthPx: number;
  pageHeightPx: number;
  version: number;
  previewDataUrl: string | null;
} {
  const sig = readFourCC(bytes, 0);
  const littleEndian = sig !== 'RIFX';
  const formType = readFourCC(bytes, 8);
  const version = parseCdrVersion(formType);
  const unitToPx =
    version >= 6
      ? DEFAULT_DPI / CDR_UNITS_PER_INCH_V6_PLUS
      : DEFAULT_DPI / CDR_UNITS_PER_INCH_LEGACY;

  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const totalSize = Math.min(bytes.length, 8 + dv.getUint32(4, littleEndian));
  const rootChildren = parseRiffChunkSequence(bytes, 12, totalSize, littleEndian);

  let pageWidthPx = fallbackPage.width || 794;
  let pageHeightPx = fallbackPage.height || 1123;

  // 1. Page configuration (mcfg)
  const mcfgChunks = collectChunksByTag(rootChildren, 'mcfg');
  for (const mcfg of mcfgChunks) {
    if (mcfg.data.length >= 16) {
      const mdv = new DataView(mcfg.data.buffer, mcfg.data.byteOffset, mcfg.data.byteLength);
      const offsetCandidates = version >= 6 ? [4, 8, 0] : [0, 4];
      for (const off of offsetCandidates) {
        if (off + 8 > mcfg.data.length) continue;
        const wRaw = Math.abs(mdv.getInt32(off, littleEndian));
        const hRaw = Math.abs(mdv.getInt32(off + 4, littleEndian));
        const wPx = wRaw * unitToPx;
        const hPx = hRaw * unitToPx;
        if (wPx >= 120 && wPx <= 16000 && hPx >= 120 && hPx <= 16000) {
          pageWidthPx = Math.round(wPx);
          pageHeightPx = Math.round(hPx);
          break;
        }
      }
    }
  }

  // 2. Fill table (fild)
  const fillMap = new Map<number, CdrStyleFill>();
  const fildChunks = collectChunksByTag(rootChildren, 'fild');
  for (const fc of fildChunks) {
    if (fc.data.length < 8) continue;
    const fdv = new DataView(fc.data.buffer, fc.data.byteOffset, fc.data.byteLength);
    const fillId = fdv.getUint32(0, littleEndian);
    const fillType = version >= 13 ? fdv.getUint32(4, littleEndian) : fdv.getUint16(4, littleEndian);
    if (fillType === 0) {
      fillMap.set(fillId, { fill: 'transparent' });
    } else if (fillType === 1) {
      const colorOff = version >= 13 ? 12 : 8;
      const hex = parseCdrColor(fc.data, colorOff, version);
      if (hex) fillMap.set(fillId, { fill: hex });
    } else if (fillType === 2 && fc.data.length >= 44) {
      const hex = parseCdrColor(fc.data, 28, version) || parseCdrColor(fc.data, 16, version);
      if (hex) fillMap.set(fillId, { fill: hex });
    }
  }

  // 3. Outline table (outl)
  const outlMap = new Map<number, CdrStyleOutline>();
  const outlChunks = collectChunksByTag(rootChildren, 'outl');
  for (const oc of outlChunks) {
    if (oc.data.length < 24) continue;
    const odv = new DataView(oc.data.buffer, oc.data.byteOffset, oc.data.byteLength);
    const outlId = odv.getUint32(0, littleEndian);
    const lineType = version >= 13 ? odv.getUint32(4, littleEndian) : odv.getUint16(4, littleEndian);
    if (lineType === 0) {
      outlMap.set(outlId, { stroke: 'transparent', strokeWidth: 0 });
      continue;
    }
    const widthOff = version >= 13 ? 16 : 12;
    const rawW = widthOff + 4 <= oc.data.length ? Math.abs(odv.getInt32(widthOff, littleEndian)) : 0;
    const strokeW = Math.max(0.75, Math.min(80, rawW * unitToPx || 1));
    const colorOff = version >= 13 ? 48 : 36;
    const hex = parseCdrColor(oc.data, colorOff, version) || '#111827';
    outlMap.set(outlId, { stroke: hex, strokeWidth: Number(strokeW.toFixed(2)) });
  }

  // 4. Vector Objects inside LIST obj / LIST spnd
  const objLists = [
    ...collectChunksByTag(rootChildren, 'LIST', 'obj '),
    ...collectChunksByTag(rootChildren, 'LIST', 'spnd'),
  ];

  const toCanvasPt = (cx: number, cy: number, m?: number[]) => {
    let tx = cx;
    let ty = cy;
    if (m) {
      tx = m[0] * cx + m[1] * cy + m[2];
      ty = m[3] * cx + m[4] * cy + m[5];
    }
    return {
      x: pageWidthPx / 2 + tx * unitToPx,
      y: pageHeightPx / 2 - ty * unitToPx,
    };
  };

  const objects: fabric.FabricObject[] = [];

  for (const objChunk of objLists) {
    const loda = objChunk.children.find((c) => c.tag === 'loda');
    if (!loda || loda.data.length < 16) continue;

    // Optional trfd transform matrix
    let matrix: number[] | undefined;
    const trfd = objChunk.children.find((c) => c.tag === 'trfd');
    if (trfd && trfd.data.length >= 56) {
      const tdv = new DataView(trfd.data.buffer, trfd.data.byteOffset, trfd.data.byteLength);
      const base = version >= 13 ? 16 : 8;
      if (base + 48 <= trfd.data.length) {
        const m0 = tdv.getFloat64(base, littleEndian);
        const m1 = tdv.getFloat64(base + 8, littleEndian);
        const m2 = tdv.getFloat64(base + 16, littleEndian);
        const m3 = tdv.getFloat64(base + 24, littleEndian);
        const m4 = tdv.getFloat64(base + 32, littleEndian);
        const m5 = tdv.getFloat64(base + 40, littleEndian);
        if ([m0, m1, m2, m3, m4, m5].every((v) => Number.isFinite(v) && Math.abs(v) < 1e9)) {
          matrix = [m0, m1, m2, m3, m4, m5];
        }
      }
    }

    const ldv = new DataView(loda.data.buffer, loda.data.byteOffset, loda.data.byteLength);
    const lodaType = ldv.getUint32(4, littleEndian);
    const numArgs = ldv.getUint32(8, littleEndian);
    const argsStart = ldv.getUint32(12, littleEndian);

    if (numArgs === 0 || numArgs > 64 || argsStart + numArgs * 8 > loda.data.length) continue;

    const argOffsets: number[] = [];
    const argTypes: number[] = [];
    for (let i = 0; i < numArgs; i++) {
      argOffsets.push(ldv.getUint32(argsStart + i * 4, littleEndian));
    }
    const typesBase = argsStart + numArgs * 4;
    if (typesBase + numArgs * 4 <= loda.data.length) {
      for (let i = 0; i < numArgs; i++) {
        argTypes.push(ldv.getUint32(typesBase + i * 4, littleEndian));
      }
    }

    let fillColor = 'transparent';
    let strokeColor = '#111827';
    let strokeWidth = 1;

    for (let i = 0; i < numArgs; i++) {
      const aType = argTypes[i];
      const aOff = argOffsets[i];
      if (aOff + 4 > loda.data.length) continue;
      if (aType === 0x0a || aType === 10) {
        const fid = ldv.getUint32(aOff, littleEndian);
        const f = fillMap.get(fid);
        if (f) fillColor = f.fill;
      } else if (aType === 0x14 || aType === 20) {
        const oid = ldv.getUint32(aOff, littleEndian);
        const o = outlMap.get(oid);
        if (o) {
          strokeColor = o.stroke;
          strokeWidth = o.strokeWidth;
        }
      }
    }

    if (fillColor === 'transparent' && strokeColor === 'transparent') {
      strokeColor = '#111827';
      strokeWidth = 1;
    }

    // Extract geometry arg (type 0x1e / 30 or first arg)
    const geomIdx = argTypes.findIndex((t) => t === 0x1e || t === 30);
    const gOff = geomIdx >= 0 ? argOffsets[geomIdx] : argOffsets[0];
    if (gOff === undefined || gOff >= loda.data.length) continue;

    const readCoord = (off: number): number => {
      if (version >= 6) {
        return off + 4 <= loda.data.length ? ldv.getInt32(off, littleEndian) : 0;
      }
      return off + 2 <= loda.data.length ? ldv.getInt16(off, littleEndian) : 0;
    };
    const cSize = version >= 6 ? 4 : 2;

    if (lodaType === 1 && gOff + cSize * 2 <= loda.data.length) {
      // Rectangle (width, height in local coords from (0,0))
      const rw = readCoord(gOff);
      const rh = readCoord(gOff + cSize);
      if (Math.abs(rw) > 0 && Math.abs(rh) > 0) {
        const p0 = toCanvasPt(0, 0, matrix);
        const p1 = toCanvasPt(rw, 0, matrix);
        const p2 = toCanvasPt(rw, rh, matrix);
        const p3 = toCanvasPt(0, rh, matrix);
        const d = `M ${p0.x.toFixed(2)} ${p0.y.toFixed(2)} L ${p1.x.toFixed(2)} ${p1.y.toFixed(2)} L ${p2.x.toFixed(2)} ${p2.y.toFixed(2)} L ${p3.x.toFixed(2)} ${p3.y.toFixed(2)} Z`;
        const path = new fabric.Path(d, {
          fill: fillColor,
          stroke: strokeColor,
          strokeWidth,
        });
        disableObjectCaching(path);
        objects.push(path);
      }
    } else if (lodaType === 2 && gOff + cSize * 2 <= loda.data.length) {
      // Ellipse (cx = rw/2, cy = rh/2)
      const rw = readCoord(gOff);
      const rh = readCoord(gOff + cSize);
      const rxPx = Math.abs(rw * unitToPx) / 2;
      const ryPx = Math.abs(rh * unitToPx) / 2;
      if (rxPx >= 1 && ryPx >= 1) {
        const center = toCanvasPt(rw / 2, rh / 2, matrix);
        const ellipse = new fabric.Ellipse({
          left: center.x - rxPx,
          top: center.y - ryPx,
          rx: rxPx,
          ry: ryPx,
          fill: fillColor,
          stroke: strokeColor,
          strokeWidth,
          originX: 'left',
          originY: 'top',
        });
        disableObjectCaching(ellipse);
        objects.push(ellipse);
      }
    } else if ((lodaType === 3 || lodaType === 4 || lodaType === 5) && gOff + 4 <= loda.data.length) {
      // Path / Polyline / Curve
      const numPts = version >= 6 ? ldv.getUint32(gOff, littleEndian) : ldv.getUint16(gOff, littleEndian);
      const ptsStart = gOff + (version >= 6 ? 4 : 2);
      const coordsBytes = numPts * cSize * 2;
      if (numPts >= 2 && numPts <= 25000 && ptsStart + coordsBytes + numPts <= loda.data.length) {
        const pts: { x: number; y: number }[] = [];
        for (let i = 0; i < numPts; i++) {
          const cx = readCoord(ptsStart + i * cSize * 2);
          const cy = readCoord(ptsStart + i * cSize * 2 + cSize);
          pts.push(toCanvasPt(cx, cy, matrix));
        }
        const flagsStart = ptsStart + coordsBytes;
        const cmds: string[] = [];
        let i = 0;
        while (i < numPts) {
          const flag = loda.data[flagsStart + i];
          const nodeType = flag & 0xc0;
          const isClosed = (flag & 0x08) !== 0;
          if (i === 0 || nodeType === 0x00) {
            cmds.push(`M ${pts[i].x.toFixed(2)} ${pts[i].y.toFixed(2)}`);
            i++;
          } else if (nodeType === 0x40) {
            cmds.push(`L ${pts[i].x.toFixed(2)} ${pts[i].y.toFixed(2)}`);
            if (isClosed) cmds.push('Z');
            i++;
          } else if (nodeType === 0x80 && i + 2 < numPts) {
            cmds.push(
              `C ${pts[i].x.toFixed(2)} ${pts[i].y.toFixed(2)} ${pts[i + 1].x.toFixed(2)} ${pts[i + 1].y.toFixed(2)} ${pts[i + 2].x.toFixed(2)} ${pts[i + 2].y.toFixed(2)}`
            );
            const endClosed = (loda.data[flagsStart + i + 2] & 0x08) !== 0;
            if (endClosed) cmds.push('Z');
            i += 3;
          } else {
            cmds.push(`L ${pts[i].x.toFixed(2)} ${pts[i].y.toFixed(2)}`);
            if (isClosed) cmds.push('Z');
            i++;
          }
        }
        if (cmds.length >= 2) {
          const path = new fabric.Path(cmds.join(' '), {
            fill: fillColor,
            stroke: strokeColor,
            strokeWidth,
          });
          disableObjectCaching(path);
          objects.push(path);
        }
      }
    }
  }

  // 5. Embedded DISP / bmpt preview fallback
  let previewDataUrl: string | null = null;
  if (objects.length === 0) {
    const dispChunks = [
      ...collectChunksByTag(rootChildren, 'DISP'),
      ...collectChunksByTag(rootChildren, 'disp'),
      ...collectChunksByTag(rootChildren, 'bmpt'),
    ];
    for (const dc of dispChunks) {
      // Try raw DIB or DIB after 4-byte clipboard format header (e.g. CF_DIB = 8)
      const candidates = [dc.data, dc.data.length > 4 ? dc.data.subarray(4) : null];
      for (const cand of candidates) {
        if (!cand) continue;
        const url = wrapDibAsBmpDataUrl(cand);
        if (url) {
          previewDataUrl = url;
          break;
        }
      }
      if (previewDataUrl) break;
    }
  }

  return { objects, pageWidthPx, pageHeightPx, version, previewDataUrl };
}

function parseXmlPageDimensions(xmlText: string): { widthPx?: number; heightPx?: number } {
  const wMatch = xmlText.match(/(?:width|pageWidth)\s*=\s*["']([\d.]+)\s*(mm|cm|in|pt|px)?["']/i);
  const hMatch = xmlText.match(/(?:height|pageHeight)\s*=\s*["']([\d.]+)\s*(mm|cm|in|pt|px)?["']/i);
  const toPx = (val: number, unit?: string) => {
    if (!Number.isFinite(val) || val <= 0) return undefined;
    switch ((unit || '').toLowerCase()) {
      case 'mm':
        return (val / 25.4) * DEFAULT_DPI;
      case 'cm':
        return (val / 2.54) * DEFAULT_DPI;
      case 'in':
        return val * DEFAULT_DPI;
      case 'pt':
        return (val / 72) * DEFAULT_DPI;
      default:
        return val > 10000 ? (val / CDR_UNITS_PER_INCH_V6_PLUS) * DEFAULT_DPI : val;
    }
  };
  const widthPx = wMatch ? toPx(parseFloat(wMatch[1]), wMatch[2]) : undefined;
  const heightPx = hMatch ? toPx(parseFloat(hMatch[1]), hMatch[2]) : undefined;
  return {
    widthPx: widthPx && widthPx >= 100 && widthPx <= 16000 ? Math.round(widthPx) : undefined,
    heightPx: heightPx && heightPx >= 100 && heightPx <= 16000 ? Math.round(heightPx) : undefined,
  };
}

export async function parseCdrFile(
  file: File,
  fallbackPage: PageConfig
): Promise<CdrParseResult | null> {
  const buf = await file.arrayBuffer();
  const bytes = new Uint8Array(buf);
  if (bytes.length < 12) return null;

  // 1. Check PKZIP container (CorelDRAW X4 - 2025 .cdr)
  if (bytes[0] === 0x50 && bytes[1] === 0x4b && (bytes[2] === 0x03 || bytes[2] === 0x05)) {
    try {
      const files = unzipSync(bytes);
      const entries = Object.entries(files);
      let pageWidthPx = fallbackPage.width;
      let pageHeightPx = fallbackPage.height;

      // Read page size hints from XML entries
      for (const [name, data] of entries) {
        if (/\.xml$/i.test(name)) {
          try {
            const xml = new TextDecoder().decode(data);
            const dims = parseXmlPageDimensions(xml);
            if (dims.widthPx && dims.heightPx) {
              pageWidthPx = dims.widthPx;
              pageHeightPx = dims.heightPx;
              break;
            }
          } catch {}
        }
      }

      // Check for embedded SVG or NuraDraw JSON inside ZIP first
      for (const [name, data] of entries) {
        if (/\.svg$/i.test(name)) {
          const svgText = new TextDecoder().decode(data);
          if (svgText.includes('<svg')) {
            const res = await fabric.loadSVGFromString(svgText);
            const objs = (res.objects || []).filter(Boolean) as fabric.FabricObject[];
            objs.forEach((o) => disableObjectCaching(o));
            if (objs.length > 0) {
              return { objects: objs, pageWidthPx, pageHeightPx, sourceKind: 'svg' };
            }
          }
        }
      }

      // Check for content/riffData.cdr (CorelDRAW X4-X5) or any RIFF stream inside ZIP
      const riffEntry =
        entries.find(([name]) => /riffdata\.cdr$/i.test(name)) ||
        entries.find(([, data]) => {
          const s = readFourCC(data, 0);
          return s === 'RIFF' || s === 'RIFX';
        });

      if (riffEntry) {
        const parsed = parseRiffCdrVectorContent(riffEntry[1], {
          ...fallbackPage,
          width: pageWidthPx,
          height: pageHeightPx,
        });
        if (parsed.objects.length > 0) {
          return {
            objects: parsed.objects,
            pageWidthPx: parsed.pageWidthPx,
            pageHeightPx: parsed.pageHeightPx,
            sourceKind: 'zip-riff',
            versionLabel: `CorelDRAW v${parsed.version}`,
          };
        }
        if (parsed.previewDataUrl) {
          const img = await createImageObjectFromDataUrl(
            parsed.previewDataUrl,
            parsed.pageWidthPx,
            parsed.pageHeightPx
          );
          if (img) {
            return {
              objects: [img],
              pageWidthPx: parsed.pageWidthPx,
              pageHeightPx: parsed.pageHeightPx,
              sourceKind: 'zip-preview',
              versionLabel: `CorelDRAW v${parsed.version}`,
            };
          }
        }
      }

      // Preview image fallback for CorelDRAW X6+ ZIP (.cdr) using proprietary root.dat
      const previewPriority = [
        /metadata\/thumbnails\/thumbnail\.(png|jpe?g|bmp)$/i,
        /previews\/thumbnail\.(png|jpe?g|bmp)$/i,
        /thumbnails?\/.*\.(png|jpe?g|bmp)$/i,
        /\.(png|jpe?g|bmp)$/i,
      ];
      for (const rx of previewPriority) {
        const match = entries.find(([name]) => rx.test(name));
        if (match) {
          const [pName, pBytes] = match;
          const mime = /\.png$/i.test(pName)
            ? 'image/png'
            : /\.bmp$/i.test(pName)
            ? 'image/bmp'
            : 'image/jpeg';
          const url = uint8ToDataUrl(pBytes, mime);
          const img = await createImageObjectFromDataUrl(url, pageWidthPx, pageHeightPx);
          if (img) {
            return {
              objects: [img],
              pageWidthPx,
              pageHeightPx,
              sourceKind: 'zip-preview',
              versionLabel: 'CorelDRAW X4+ Preview',
            };
          }
        }
      }
    } catch (err) {
      console.warn('ZIP CDR unpack failed:', err);
    }
  }

  // 2. Check classic RIFF / RIFX CDR or CMX stream
  const sig = readFourCC(bytes, 0);
  if (sig === 'RIFF' || sig === 'RIFX') {
    const parsed = parseRiffCdrVectorContent(bytes, fallbackPage);
    if (parsed.objects.length > 0) {
      return {
        objects: parsed.objects,
        pageWidthPx: parsed.pageWidthPx,
        pageHeightPx: parsed.pageHeightPx,
        sourceKind: 'riff-vector',
        versionLabel: `CorelDRAW v${parsed.version}`,
      };
    }
    if (parsed.previewDataUrl) {
      const img = await createImageObjectFromDataUrl(
        parsed.previewDataUrl,
        parsed.pageWidthPx,
        parsed.pageHeightPx
      );
      if (img) {
        return {
          objects: [img],
          pageWidthPx: parsed.pageWidthPx,
          pageHeightPx: parsed.pageHeightPx,
          sourceKind: 'riff-preview',
          versionLabel: `CorelDRAW v${parsed.version}`,
        };
      }
    }
  }

  // 3. Fallback: SVG / XML / JSON wrapped inside .cdr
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

  return null;
}
