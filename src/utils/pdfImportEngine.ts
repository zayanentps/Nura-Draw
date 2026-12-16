import * as fabric from 'fabric';
import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { disableObjectCaching, ensureObjectId } from './canvasHelpers';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

export type PdfImportMode = 'vector' | 'bitmap';

export interface PdfPageMeta {
  pageNumber: number;
  widthPt: number;
  heightPt: number;
  widthPx: number;
  heightPx: number;
}

export interface PdfDocumentInspectResult {
  numPages: number;
  pages: PdfPageMeta[];
  previewDataUrl: string | null;
  title?: string;
  errorMessage?: string;
}

export interface PdfExtractedPage {
  pageNumber: number;
  name: string;
  widthPx: number;
  heightPx: number;
  objects: fabric.FabricObject[];
  usedFallbackBitmap: boolean;
}

export interface PdfImportResult {
  pages: PdfExtractedPage[];
  objects: fabric.FabricObject[];
  totalPages: number;
  errorMessage?: string;
}

const PDF_PT_TO_PX = 96 / 72;

// DrawOPS codes from pdfjs-dist v6 constructPath data stream
const DRAW_OPS = {
  moveTo: 0,
  lineTo: 1,
  curveTo: 2,
  quadraticCurveTo: 3,
  closePath: 4,
} as const;

type Matrix6 = [number, number, number, number, number, number];

function multiplyMatrix(m1: Matrix6, m2: readonly number[]): Matrix6 {
  const a1 = m1[0], b1 = m1[1], c1 = m1[2], d1 = m1[3], e1 = m1[4], f1 = m1[5];
  const a2 = m2[0] ?? 1, b2 = m2[1] ?? 0, c2 = m2[2] ?? 0, d2 = m2[3] ?? 1, e2 = m2[4] ?? 0, f2 = m2[5] ?? 0;
  return [
    a1 * a2 + c1 * b2,
    b1 * a2 + d1 * b2,
    a1 * c2 + c1 * d2,
    b1 * c2 + d1 * d2,
    a1 * e2 + c1 * f2 + e1,
    b1 * e2 + d1 * f2 + f1,
  ];
}

function applyMatrix(m: Matrix6, x: number, y: number): { x: number; y: number } {
  return {
    x: m[0] * x + m[2] * y + m[4],
    y: m[1] * x + m[3] * y + m[5],
  };
}

function fmtNum(n: number): string {
  if (!Number.isFinite(n)) return '0';
  const r = Math.round(n * 1000) / 1000;
  return Object.is(r, -0) ? '0' : String(r);
}

function normalizeColorArg(args: any[]): string {
  if (!args || args.length === 0) return '#000000';
  const first = args[0];
  if (typeof first === 'string') {
    return first;
  }
  if (args.length >= 3 && typeof args[0] === 'number' && typeof args[1] === 'number' && typeof args[2] === 'number') {
    const scale = args[0] <= 1 && args[1] <= 1 && args[2] <= 1 ? 255 : 1;
    const r = Math.max(0, Math.min(255, Math.round(args[0] * scale)));
    const g = Math.max(0, Math.min(255, Math.round(args[1] * scale)));
    const b = Math.max(0, Math.min(255, Math.round(args[2] * scale)));
    return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`;
  }
  return '#000000';
}

function cmykToHex(c: number, m: number, y: number, k: number): string {
  const nc = c > 1 ? c / 100 : c;
  const nm = m > 1 ? m / 100 : m;
  const ny = y > 1 ? y / 100 : y;
  const nk = k > 1 ? k / 100 : k;
  const r = Math.max(0, Math.min(255, Math.round(255 * (1 - nc) * (1 - nk))));
  const g = Math.max(0, Math.min(255, Math.round(255 * (1 - nm) * (1 - nk))));
  const b = Math.max(0, Math.min(255, Math.round(255 * (1 - ny) * (1 - nk))));
  return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`;
}

export async function isPdfFile(file: File): Promise<boolean> {
  const lower = file.name.toLowerCase();
  if (lower.endsWith('.pdf') || file.type === 'application/pdf') {
    return true;
  }
  try {
    const slice = await file.slice(0, 16).arrayBuffer();
    const bytes = new Uint8Array(slice);
    // Scan first 16 bytes for %PDF-
    for (let i = 0; i <= bytes.length - 5; i++) {
      if (
        bytes[i] === 0x25 &&
        bytes[i + 1] === 0x50 &&
        bytes[i + 2] === 0x44 &&
        bytes[i + 3] === 0x46 &&
        bytes[i + 4] === 0x2d
      ) {
        return true;
      }
    }
  } catch {
    // Ignore read error
  }
  return false;
}

export function parsePageRange(rangeText: string, totalPages: number): number[] {
  const clean = rangeText.trim();
  if (!clean || /^all$/i.test(clean)) {
    return Array.from({ length: totalPages }, (_, i) => i + 1);
  }
  const result = new Set<number>();
  const parts = clean.split(',');
  for (const rawPart of parts) {
    const part = rawPart.trim();
    if (!part) continue;
    const dashMatch = part.match(/^(\d+)\s*-\s*(\d+)$/);
    if (dashMatch) {
      let a = Math.max(1, parseInt(dashMatch[1], 10));
      let b = Math.min(totalPages, parseInt(dashMatch[2], 10));
      if (a > b) [a, b] = [b, a];
      for (let p = a; p <= b; p++) {
        if (p >= 1 && p <= totalPages) result.add(p);
      }
    } else {
      const single = parseInt(part, 10);
      if (Number.isFinite(single) && single >= 1 && single <= totalPages) {
        result.add(single);
      }
    }
  }
  if (result.size === 0) {
    return [1];
  }
  return Array.from(result).sort((a, b) => a - b);
}

function formatPdfError(err: any, fileName: string): string {
  const msg = String(err?.message || err || '');
  if (/password/i.test(msg) || err?.name === 'PasswordException') {
    return `"${fileName}" is password-protected. Please remove the password and try again.`;
  }
  if (/invalid pdf/i.test(msg) || err?.name === 'InvalidPDFException') {
    return `"${fileName}" is not a valid or supported PDF document.`;
  }
  return `Failed to read PDF "${fileName}": ${msg || 'Unknown error'}`;
}

function createPdfLoadingTask(fileBuffer: ArrayBuffer): pdfjsLib.PDFDocumentLoadingTask {
  return pdfjsLib.getDocument({
    data: new Uint8Array(fileBuffer),
    verbosity: pdfjsLib.VerbosityLevel.ERRORS,
  });
}

async function renderPageToCanvas(
  page: pdfjsLib.PDFPageProxy,
  scale: number
): Promise<HTMLCanvasElement> {
  const baseVp = page.getViewport({ scale: 1 });
  const maxPixels = 16_000_000;
  let safeScale = scale;
  const estPixels = baseVp.width * safeScale * baseVp.height * safeScale;
  if (estPixels > maxPixels && estPixels > 0) {
    safeScale = safeScale * Math.sqrt(maxPixels / estPixels);
  }
  const viewport = page.getViewport({ scale: safeScale });
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(viewport.width));
  canvas.height = Math.max(1, Math.round(viewport.height));
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Could not create 2D context for PDF rendering');
  }
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  await page.render({
    canvas,
    canvasContext: ctx,
    viewport,
  }).promise;

  return canvas;
}

export async function renderPdfPagePreview(
  file: File,
  pageNumber: number,
  maxDim = 280
): Promise<string | null> {
  let loadingTask: pdfjsLib.PDFDocumentLoadingTask | null = null;
  try {
    const buf = await file.arrayBuffer();
    loadingTask = createPdfLoadingTask(buf);
    const doc = await loadingTask.promise;
    const clampedPage = Math.max(1, Math.min(doc.numPages, pageNumber));
    const page = await doc.getPage(clampedPage);
    const vp1 = page.getViewport({ scale: 1 });
    const scale = Math.max(0.15, Math.min(2, maxDim / Math.max(1, vp1.width, vp1.height)));
    const canvas = await renderPageToCanvas(page, scale);
    return canvas.toDataURL('image/png');
  } catch {
    return null;
  } finally {
    await loadingTask?.destroy().catch(() => {});
  }
}

export async function inspectPdfFile(
  file: File,
  previewPageNumber = 1
): Promise<PdfDocumentInspectResult> {
  let loadingTask: pdfjsLib.PDFDocumentLoadingTask | null = null;
  try {
    const buf = await file.arrayBuffer();
    loadingTask = createPdfLoadingTask(buf);
    const doc = await loadingTask.promise;
    const numPages = doc.numPages;
    const pages: PdfPageMeta[] = [];
    const metaLimit = Math.min(numPages, 100);
    for (let i = 1; i <= metaLimit; i++) {
      const p = await doc.getPage(i);
      const vp = p.getViewport({ scale: 1 });
      pages.push({
        pageNumber: i,
        widthPt: vp.width,
        heightPt: vp.height,
        widthPx: Math.max(1, Math.round(vp.width * PDF_PT_TO_PX)),
        heightPx: Math.max(1, Math.round(vp.height * PDF_PT_TO_PX)),
      });
    }
    if (numPages > metaLimit && pages.length > 0) {
      const lastMeta = pages[pages.length - 1];
      for (let i = metaLimit + 1; i <= numPages; i++) {
        pages.push({ ...lastMeta, pageNumber: i });
      }
    }

    let title: string | undefined;
    try {
      const meta = await doc.getMetadata();
      const infoTitle = (meta?.info as any)?.Title;
      if (typeof infoTitle === 'string' && infoTitle.trim()) {
        title = infoTitle.trim();
      }
    } catch {
      // Optional metadata
    }

    const previewIdx = Math.max(1, Math.min(numPages, previewPageNumber));
    const prevPage = await doc.getPage(previewIdx);
    const vp1 = prevPage.getViewport({ scale: 1 });
    const prevScale = Math.max(0.15, Math.min(2, 280 / Math.max(1, vp1.width, vp1.height)));
    const prevCanvas = await renderPageToCanvas(prevPage, prevScale);

    return {
      numPages,
      pages,
      previewDataUrl: prevCanvas.toDataURL('image/png'),
      title,
    };
  } catch (err) {
    return {
      numPages: 0,
      pages: [],
      previewDataUrl: null,
      errorMessage: formatPdfError(err, file.name),
    };
  } finally {
    await loadingTask?.destroy().catch(() => {});
  }
}

interface PdfGraphicsState {
  ctm: Matrix6;
  fillColor: string;
  strokeColor: string;
  fillAlpha: number;
  strokeAlpha: number;
  lineWidth: number;
  lineCap: CanvasLineCap;
  lineJoin: CanvasLineJoin;
  miterLimit: number;
  dashArray: number[];
  dashOffset: number;
  hasFillPattern: boolean;
  hasStrokePattern: boolean;
  fontSize: number;
  textRenderingMode: number;
  textMatrix: Matrix6;
  textX: number;
  textY: number;
  textLineX: number;
  textLineY: number;
  textLeading: number;
}

function cloneGraphicsState(s: PdfGraphicsState): PdfGraphicsState {
  return {
    ...s,
    ctm: [...s.ctm] as Matrix6,
    dashArray: [...s.dashArray],
    textMatrix: [...s.textMatrix] as Matrix6,
  };
}

async function resolvePdfObj(page: pdfjsLib.PDFPageProxy, objId: string): Promise<any | null> {
  const store: any = objId.startsWith('g_') ? page.commonObjs : page.objs;
  if (!store) return null;
  if (typeof store.has === 'function' && store.has(objId)) {
    try {
      return store.get(objId);
    } catch {
      return null;
    }
  }
  return await new Promise((resolve) => {
    let settled = false;
    const timer = window.setTimeout(() => {
      if (!settled) {
        settled = true;
        resolve(null);
      }
    }, 600);
    try {
      store.get(objId, (val: any) => {
        if (!settled) {
          settled = true;
          window.clearTimeout(timer);
          resolve(val ?? null);
        }
      });
    } catch {
      if (!settled) {
        settled = true;
        window.clearTimeout(timer);
        resolve(null);
      }
    }
  });
}

function pdfImageDataToDataUrl(imgData: any): { dataUrl: string; width: number; height: number } | null {
  if (!imgData) return null;
  const width = Number(imgData.width) || 0;
  const height = Number(imgData.height) || 0;
  if (width <= 0 || height <= 0) return null;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  if (imgData.bitmap) {
    ctx.drawImage(imgData.bitmap, 0, 0, width, height);
    return { dataUrl: canvas.toDataURL('image/png'), width, height };
  }

  const raw: Uint8Array | Uint8ClampedArray | undefined = imgData.data;
  if (!raw || raw.length === 0) return null;

  const out = ctx.createImageData(width, height);
  const rgba = out.data;
  const kind = imgData.kind;

  if (kind === pdfjsLib.ImageKind.RGBA_32BPP || raw.length === width * height * 4) {
    rgba.set(raw.subarray(0, width * height * 4));
  } else if (kind === pdfjsLib.ImageKind.RGB_24BPP || raw.length === width * height * 3) {
    let src = 0;
    let dst = 0;
    const total = width * height;
    for (let i = 0; i < total; i++) {
      rgba[dst++] = raw[src++];
      rgba[dst++] = raw[src++];
      rgba[dst++] = raw[src++];
      rgba[dst++] = 255;
    }
  } else if (kind === pdfjsLib.ImageKind.GRAYSCALE_1BPP) {
    const rowBytes = Math.ceil(width / 8);
    for (let y = 0; y < height; y++) {
      const rowOffset = y * rowBytes;
      for (let x = 0; x < width; x++) {
        const byteVal = raw[rowOffset + (x >> 3)] ?? 0;
        const bit = (byteVal >> (7 - (x & 7))) & 1;
        const v = bit ? 255 : 0;
        const idx = (y * width + x) * 4;
        rgba[idx] = v;
        rgba[idx + 1] = v;
        rgba[idx + 2] = v;
        rgba[idx + 3] = 255;
      }
    }
  } else if (raw.length === width * height) {
    for (let i = 0, j = 0; i < width * height; i++, j += 4) {
      const v = raw[i];
      rgba[j] = v;
      rgba[j + 1] = v;
      rgba[j + 2] = v;
      rgba[j + 3] = 255;
    }
  } else {
    return null;
  }

  ctx.putImageData(out, 0, 0);
  return { dataUrl: canvas.toDataURL('image/png'), width, height };
}

function buildSvgPathFromDrawOps(
  drawOps: ArrayLike<number>,
  ctm: Matrix6,
  forceClose = false
): { d: string; minX: number; minY: number; maxX: number; maxY: number } | null {
  if (!drawOps || drawOps.length === 0) return null;
  const segments: string[] = [];
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  let hasSubpath = false;
  let lastClosed = false;

  const track = (px: number, py: number) => {
    if (px < minX) minX = px;
    if (py < minY) minY = py;
    if (px > maxX) maxX = px;
    if (py > maxY) maxY = py;
  };

  for (let i = 0, len = drawOps.length; i < len; ) {
    const op = drawOps[i++];
    switch (op) {
      case DRAW_OPS.moveTo: {
        const x = drawOps[i++];
        const y = drawOps[i++];
        const p = applyMatrix(ctm, x, y);
        track(p.x, p.y);
        segments.push(`M ${fmtNum(p.x)} ${fmtNum(p.y)}`);
        hasSubpath = true;
        lastClosed = false;
        break;
      }
      case DRAW_OPS.lineTo: {
        const x = drawOps[i++];
        const y = drawOps[i++];
        const p = applyMatrix(ctm, x, y);
        track(p.x, p.y);
        segments.push(`L ${fmtNum(p.x)} ${fmtNum(p.y)}`);
        hasSubpath = true;
        lastClosed = false;
        break;
      }
      case DRAW_OPS.curveTo: {
        const x1 = drawOps[i++];
        const y1 = drawOps[i++];
        const x2 = drawOps[i++];
        const y2 = drawOps[i++];
        const x3 = drawOps[i++];
        const y3 = drawOps[i++];
        const p1 = applyMatrix(ctm, x1, y1);
        const p2 = applyMatrix(ctm, x2, y2);
        const p3 = applyMatrix(ctm, x3, y3);
        track(p1.x, p1.y);
        track(p2.x, p2.y);
        track(p3.x, p3.y);
        segments.push(
          `C ${fmtNum(p1.x)} ${fmtNum(p1.y)} ${fmtNum(p2.x)} ${fmtNum(p2.y)} ${fmtNum(p3.x)} ${fmtNum(p3.y)}`
        );
        hasSubpath = true;
        lastClosed = false;
        break;
      }
      case DRAW_OPS.quadraticCurveTo: {
        const cx = drawOps[i++];
        const cy = drawOps[i++];
        const x = drawOps[i++];
        const y = drawOps[i++];
        const pc = applyMatrix(ctm, cx, cy);
        const p = applyMatrix(ctm, x, y);
        track(pc.x, pc.y);
        track(p.x, p.y);
        segments.push(`Q ${fmtNum(pc.x)} ${fmtNum(pc.y)} ${fmtNum(p.x)} ${fmtNum(p.y)}`);
        hasSubpath = true;
        lastClosed = false;
        break;
      }
      case DRAW_OPS.closePath: {
        segments.push('Z');
        lastClosed = true;
        break;
      }
      default:
        // Unknown DrawOPS opcode — stop iterating safely
        i = len;
        break;
    }
  }

  if (!hasSubpath || segments.length === 0) return null;
  if (forceClose && !lastClosed) {
    segments.push('Z');
  }
  return {
    d: segments.join(' '),
    minX,
    minY,
    maxX,
    maxY,
  };
}

interface TextColorSample {
  x: number;
  y: number;
  color: string;
  alpha: number;
  isStrokeOnly: boolean;
}

const CAP_STYLES: CanvasLineCap[] = ['butt', 'round', 'square'];
const JOIN_STYLES: CanvasLineJoin[] = ['miter', 'round', 'bevel'];

async function extractVectorPage(
  page: pdfjsLib.PDFPageProxy,
  pageNumber: number
): Promise<PdfExtractedPage> {
  const viewport = page.getViewport({ scale: PDF_PT_TO_PX });
  const widthPx = Math.max(1, Math.round(viewport.width));
  const heightPx = Math.max(1, Math.round(viewport.height));
  const pageLabel = `Page ${pageNumber}`;

  const opList = await page.getOperatorList();
  const OPS = pdfjsLib.OPS;

  const initialState: PdfGraphicsState = {
    ctm: [...viewport.transform] as Matrix6,
    fillColor: '#000000',
    strokeColor: '#000000',
    fillAlpha: 1,
    strokeAlpha: 1,
    lineWidth: 1,
    lineCap: 'butt',
    lineJoin: 'miter',
    miterLimit: 10,
    dashArray: [],
    dashOffset: 0,
    hasFillPattern: false,
    hasStrokePattern: false,
    fontSize: 12,
    textRenderingMode: 0,
    textMatrix: [1, 0, 0, 1, 0, 0],
    textX: 0,
    textY: 0,
    textLineX: 0,
    textLineY: 0,
    textLeading: 0,
  };

  let state = initialState;
  const stack: PdfGraphicsState[] = [];
  const extractedObjects: fabric.FabricObject[] = [];
  const textColorSamples: TextColorSample[] = [];

  let currentPathOps: number[] = [];
  let currentX = 0;
  let currentY = 0;
  let lastConstructedDrawOps: ArrayLike<number> | null = null;
  let usedComplexShading = false;

  const emitPathFromDrawOps = (
    drawOps: ArrayLike<number>,
    paintOp: number,
    pageWidth: number,
    pageHeight: number
  ) => {
    const isClose =
      paintOp === OPS.closeStroke ||
      paintOp === OPS.closeFillStroke ||
      paintOp === OPS.closeEOFillStroke;
    const doFill =
      paintOp === OPS.fill ||
      paintOp === OPS.eoFill ||
      paintOp === OPS.fillStroke ||
      paintOp === OPS.eoFillStroke ||
      paintOp === OPS.closeFillStroke ||
      paintOp === OPS.closeEOFillStroke ||
      paintOp === OPS.rawFillPath;
    const doStroke =
      paintOp === OPS.stroke ||
      paintOp === OPS.closeStroke ||
      paintOp === OPS.fillStroke ||
      paintOp === OPS.eoFillStroke ||
      paintOp === OPS.closeFillStroke ||
      paintOp === OPS.closeEOFillStroke;

    if (!doFill && !doStroke) return;

    const built = buildSvgPathFromDrawOps(drawOps, state.ctm, isClose);
    if (!built) return;

    const bw = built.maxX - built.minX;
    const bh = built.maxY - built.minY;
    if (bw < 0.05 && bh < 0.05) return;

    // Filter out giant full-page clip/backdrop white boxes that cover the entire sheet cleanly?
    // Keep non-white or smaller rects; skip redundant pure-white exact page-size backdrop rect if it's the very first op
    const isFullWhiteBackdrop =
      extractedObjects.length === 0 &&
      doFill &&
      !doStroke &&
      (state.fillColor === '#ffffff' || state.fillColor === 'rgb(255, 255, 255)') &&
      bw >= pageWidth * 0.96 &&
      bh >= pageHeight * 0.96;
    if (isFullWhiteBackdrop) return;

    const fillVal =
      doFill && state.fillColor !== 'transparent'
        ? state.fillColor
        : 'transparent';
    const strokeVal =
      doStroke && state.strokeColor !== 'transparent'
        ? state.strokeColor
        : undefined;

    if (fillVal === 'transparent' && !strokeVal) return;

    const ctmScale =
      (Math.hypot(state.ctm[0], state.ctm[1]) + Math.hypot(state.ctm[2], state.ctm[3])) / 2 || 1;
    const strokeWidth = strokeVal ? Math.max(0.25, state.lineWidth * ctmScale) : 0;

    const isEvenOdd =
      paintOp === OPS.eoFill ||
      paintOp === OPS.eoFillStroke ||
      paintOp === OPS.closeEOFillStroke;

    const alpha = doFill
      ? state.fillAlpha
      : state.strokeAlpha;

    const pathObj = new fabric.Path(built.d, {
      fill: fillVal,
      fillRule: isEvenOdd ? 'evenodd' : 'nonzero',
      stroke: strokeVal,
      strokeWidth,
      strokeUniform: true,
      strokeLineCap: state.lineCap,
      strokeLineJoin: state.lineJoin,
      strokeMiterLimit: state.miterLimit,
      strokeDashArray:
        state.dashArray.length > 0
          ? state.dashArray.map((d) => Math.max(0.5, d * ctmScale))
          : undefined,
      strokeDashOffset: state.dashOffset * ctmScale,
      opacity: Math.max(0.01, Math.min(1, alpha)),
      selectable: true,
      evented: true,
    });
    disableObjectCaching(pathObj);
    ensureObjectId(pathObj, `PDF Path ${extractedObjects.length + 1}`);
    (pathObj as any).cdrLayerName = pageLabel;
    (pathObj as any).cdrLayerIndex = pageNumber - 1;
    extractedObjects.push(pathObj);
  };

  const emitImageFromData = async (imgData: any) => {
    const converted = pdfImageDataToDataUrl(imgData);
    if (!converted) return;
    try {
      const fabImg = await fabric.FabricImage.fromURL(converted.dataUrl);
      const p00 = applyMatrix(state.ctm, 0, 0);
      const p10 = applyMatrix(state.ctm, 1, 0);
      const p01 = applyMatrix(state.ctm, 0, 1);
      const p11 = applyMatrix(state.ctm, 1, 1);

      const vxX = p11.x - p01.x;
      const vxY = p11.y - p01.y;
      const vyX = p00.x - p01.x;
      const vyY = p00.y - p01.y;

      const drawW = Math.hypot(vxX, vxY);
      const drawH = Math.hypot(vyX, vyY);
      if (drawW < 0.5 || drawH < 0.5) return;

      const det = vxX * vyY - vxY * vyX;
      const angle = (Math.atan2(vxY, vxX) * 180) / Math.PI;

      fabImg.set({
        originX: 'left',
        originY: 'top',
        left: p01.x,
        top: p01.y,
        scaleX: drawW / Math.max(1, converted.width),
        scaleY: drawH / Math.max(1, converted.height),
        angle,
        flipY: det < 0,
        opacity: Math.max(0.01, Math.min(1, state.fillAlpha)),
        selectable: true,
        evented: true,
      });
      // Verify axis orientation matches p10
      void p10;
      disableObjectCaching(fabImg);
      ensureObjectId(fabImg, `PDF Image ${extractedObjects.length + 1}`);
      (fabImg as any).cdrLayerName = pageLabel;
      (fabImg as any).cdrLayerIndex = pageNumber - 1;
      extractedObjects.push(fabImg);
    } catch {
      // Skip unreadable raster
    }
  };

  const { fnArray, argsArray } = opList;
  for (let i = 0; i < fnArray.length; i++) {
    const fn = fnArray[i];
    const args: any[] = argsArray[i] || [];

    switch (fn) {
      case OPS.save:
        stack.push(cloneGraphicsState(state));
        break;
      case OPS.restore:
        if (stack.length > 0) {
          state = stack.pop()!;
        }
        break;
      case OPS.transform:
        if (args.length >= 6) {
          state.ctm = multiplyMatrix(state.ctm, args);
        }
        break;
      case OPS.paintFormXObjectBegin: {
        stack.push(cloneGraphicsState(state));
        const matrix = args[0];
        if (Array.isArray(matrix) && matrix.length >= 6) {
          state.ctm = multiplyMatrix(state.ctm, matrix);
        }
        break;
      }
      case OPS.paintFormXObjectEnd:
        if (stack.length > 0) {
          state = stack.pop()!;
        }
        break;
      case OPS.beginGroup: {
        stack.push(cloneGraphicsState(state));
        const group = args[0];
        if (
          group &&
          Array.isArray(group.matrix) &&
          group.matrix.length >= 6 &&
          (group.isolated || group.knockout || group.hasSoftMask || group.needsIsolation)
        ) {
          state.ctm = multiplyMatrix(state.ctm, group.matrix);
        }
        break;
      }
      case OPS.endGroup:
        if (stack.length > 0) {
          state = stack.pop()!;
        }
        break;
      case OPS.setLineWidth:
        state.lineWidth = Number(args[0]) || 1;
        break;
      case OPS.setLineCap:
        state.lineCap = CAP_STYLES[Number(args[0]) || 0] || 'butt';
        break;
      case OPS.setLineJoin:
        state.lineJoin = JOIN_STYLES[Number(args[0]) || 0] || 'miter';
        break;
      case OPS.setMiterLimit:
        state.miterLimit = Number(args[0]) || 10;
        break;
      case OPS.setDash:
        state.dashArray = Array.isArray(args[0]) ? args[0].map(Number) : [];
        state.dashOffset = Number(args[1]) || 0;
        break;
      case OPS.setGState:
        if (Array.isArray(args[0])) {
          for (const [k, v] of args[0]) {
            if (k === 'LW') state.lineWidth = Number(v) || 1;
            else if (k === 'LC') state.lineCap = CAP_STYLES[Number(v) || 0] || 'butt';
            else if (k === 'LJ') state.lineJoin = JOIN_STYLES[Number(v) || 0] || 'miter';
            else if (k === 'ML') state.miterLimit = Number(v) || 10;
            else if (k === 'ca') state.fillAlpha = Number(v) ?? 1;
            else if (k === 'CA') state.strokeAlpha = Number(v) ?? 1;
            else if (k === 'D' && Array.isArray(v)) {
              state.dashArray = Array.isArray(v[0]) ? v[0].map(Number) : [];
              state.dashOffset = Number(v[1]) || 0;
            }
          }
        }
        break;
      case OPS.setFillRGBColor:
        state.fillColor = normalizeColorArg(args);
        state.hasFillPattern = false;
        break;
      case OPS.setStrokeRGBColor:
        state.strokeColor = normalizeColorArg(args);
        state.hasStrokePattern = false;
        break;
      case OPS.setFillTransparent:
        state.fillColor = 'transparent';
        state.hasFillPattern = false;
        break;
      case OPS.setStrokeTransparent:
        state.strokeColor = 'transparent';
        state.hasStrokePattern = false;
        break;
      case OPS.setFillGray: {
        const g = Math.max(0, Math.min(255, Math.round((Number(args[0]) || 0) * 255)));
        state.fillColor = `#${g.toString(16).padStart(2, '0').repeat(3)}`;
        break;
      }
      case OPS.setStrokeGray: {
        const g = Math.max(0, Math.min(255, Math.round((Number(args[0]) || 0) * 255)));
        state.strokeColor = `#${g.toString(16).padStart(2, '0').repeat(3)}`;
        break;
      }
      case OPS.setFillCMYKColor:
        state.fillColor = cmykToHex(
          Number(args[0]) || 0,
          Number(args[1]) || 0,
          Number(args[2]) || 0,
          Number(args[3]) || 0
        );
        break;
      case OPS.setStrokeCMYKColor:
        state.strokeColor = cmykToHex(
          Number(args[0]) || 0,
          Number(args[1]) || 0,
          Number(args[2]) || 0,
          Number(args[3]) || 0
        );
        break;
      case OPS.setFillColorN:
        state.hasFillPattern = true;
        break;
      case OPS.setStrokeColorN:
        state.hasStrokePattern = true;
        break;
      case OPS.shadingFill:
        usedComplexShading = true;
        break;

      // PDF.js v6 consolidated constructPath(op, [drawOps], minMax)
      case OPS.constructPath: {
        const drawOp = args[0] as number;
        const data = args[1];
        const minMax = args[2];
        const drawOps: ArrayLike<number> | null =
          minMax && data && data[0] ? data[0] : lastConstructedDrawOps;
        if (minMax && data && data[0]) {
          lastConstructedDrawOps = data[0];
        }
        if (drawOps) {
          emitPathFromDrawOps(drawOps, drawOp, widthPx, heightPx);
        }
        break;
      }

      // Direct path ops fallback
      case OPS.moveTo:
        currentX = Number(args[0]) || 0;
        currentY = Number(args[1]) || 0;
        currentPathOps.push(DRAW_OPS.moveTo, currentX, currentY);
        break;
      case OPS.lineTo:
        currentX = Number(args[0]) || 0;
        currentY = Number(args[1]) || 0;
        currentPathOps.push(DRAW_OPS.lineTo, currentX, currentY);
        break;
      case OPS.curveTo:
        currentX = Number(args[4]) || 0;
        currentY = Number(args[5]) || 0;
        currentPathOps.push(
          DRAW_OPS.curveTo,
          Number(args[0]) || 0,
          Number(args[1]) || 0,
          Number(args[2]) || 0,
          Number(args[3]) || 0,
          currentX,
          currentY
        );
        break;
      case OPS.curveTo2:
        currentX = Number(args[2]) || 0;
        currentY = Number(args[3]) || 0;
        currentPathOps.push(
          DRAW_OPS.curveTo,
          currentX,
          currentY,
          Number(args[0]) || 0,
          Number(args[1]) || 0,
          currentX,
          currentY
        );
        break;
      case OPS.curveTo3:
        currentPathOps.push(
          DRAW_OPS.curveTo,
          Number(args[0]) || 0,
          Number(args[1]) || 0,
          Number(args[2]) || 0,
          Number(args[3]) || 0,
          Number(args[2]) || 0,
          Number(args[3]) || 0
        );
        currentX = Number(args[2]) || 0;
        currentY = Number(args[3]) || 0;
        break;
      case OPS.closePath:
        currentPathOps.push(DRAW_OPS.closePath);
        break;
      case OPS.rectangle: {
        const rx = Number(args[0]) || 0;
        const ry = Number(args[1]) || 0;
        const rw = Number(args[2]) || 0;
        const rh = Number(args[3]) || 0;
        currentPathOps.push(
          DRAW_OPS.moveTo,
          rx,
          ry,
          DRAW_OPS.lineTo,
          rx + rw,
          ry,
          DRAW_OPS.lineTo,
          rx + rw,
          ry + rh,
          DRAW_OPS.lineTo,
          rx,
          ry + rh,
          DRAW_OPS.closePath
        );
        currentX = rx;
        currentY = ry;
        break;
      }
      case OPS.stroke:
      case OPS.closeStroke:
      case OPS.fill:
      case OPS.eoFill:
      case OPS.fillStroke:
      case OPS.eoFillStroke:
      case OPS.closeFillStroke:
      case OPS.closeEOFillStroke:
      case OPS.rawFillPath:
        if (currentPathOps.length > 0) {
          emitPathFromDrawOps(currentPathOps, fn, widthPx, heightPx);
          currentPathOps = [];
        }
        break;
      case OPS.endPath:
      case OPS.clip:
      case OPS.eoClip:
        currentPathOps = [];
        break;

      // Images
      case OPS.paintImageXObject:
      case OPS.paintImageMaskXObject: {
        const objId = args[0];
        if (typeof objId === 'string') {
          const imgObj = await resolvePdfObj(page, objId);
          if (imgObj) {
            await emitImageFromData(imgObj);
          }
        }
        break;
      }
      case OPS.paintInlineImageXObject: {
        if (args[0]) {
          await emitImageFromData(args[0]);
        }
        break;
      }

      // Text graphics state tracking for accurate text color extraction
      case OPS.beginText:
        state.textMatrix = [1, 0, 0, 1, 0, 0];
        state.textX = 0;
        state.textY = 0;
        state.textLineX = 0;
        state.textLineY = 0;
        break;
      case OPS.setFont:
        state.fontSize = Math.abs(Number(args[1]) || 12);
        break;
      case OPS.setTextRenderingMode:
        state.textRenderingMode = Number(args[0]) || 0;
        break;
      case OPS.setLeading:
        state.textLeading = -(Number(args[0]) || 0);
        break;
      case OPS.moveText:
        state.textLineX += Number(args[0]) || 0;
        state.textLineY += Number(args[1]) || 0;
        state.textX = state.textLineX;
        state.textY = state.textLineY;
        break;
      case OPS.setLeadingMoveText:
        state.textLeading = Number(args[1]) || 0;
        state.textLineX += Number(args[0]) || 0;
        state.textLineY += Number(args[1]) || 0;
        state.textX = state.textLineX;
        state.textY = state.textLineY;
        break;
      case OPS.setTextMatrix:
        if (Array.isArray(args[0]) && args[0].length >= 6) {
          state.textMatrix = [...args[0]] as Matrix6;
          state.textX = 0;
          state.textY = 0;
          state.textLineX = 0;
          state.textLineY = 0;
        }
        break;
      case OPS.nextLine:
        state.textLineY += state.textLeading;
        state.textX = state.textLineX;
        state.textY = state.textLineY;
        break;
      case OPS.showText:
      case OPS.showSpacedText: {
        const tm = multiplyMatrix(state.ctm, state.textMatrix);
        const pos = applyMatrix(tm, state.textX, state.textY);
        const isStrokeOnly = (state.textRenderingMode & 3) === 1;
        const color = isStrokeOnly ? state.strokeColor : state.fillColor;
        const alpha = isStrokeOnly ? state.strokeAlpha : state.fillAlpha;
        if (state.textRenderingMode !== 3) {
          textColorSamples.push({
            x: pos.x,
            y: pos.y,
            color: color === 'transparent' ? '#000000' : color,
            alpha,
            isStrokeOnly,
          });
        }
        break;
      }
      default:
        break;
    }
  }

  // Extract editable Unicode text runs and merge adjacent spans on the same baseline
  const textContent = await page.getTextContent();
  interface RawTextSpan {
    str: string;
    x: number;
    y: number;
    endX: number;
    fontSize: number;
    angle: number;
    fontFamily: string;
    fontWeight: string;
    fontStyle: 'normal' | 'italic';
    fill: string;
    opacity: number;
    ascent: number;
  }

  const rawSpans: RawTextSpan[] = [];
  for (const rawItem of textContent.items) {
    if (!('str' in rawItem) || !rawItem.str || !rawItem.str.trim()) continue;
    const m = multiplyMatrix(viewport.transform as Matrix6, rawItem.transform);
    const fontHeight = Math.hypot(m[2], m[3]) || Math.abs(rawItem.height * PDF_PT_TO_PX) || 12;
    const angle = (Math.atan2(m[1], m[0]) * 180) / Math.PI;
    const styleInfo = textContent.styles?.[rawItem.fontName];
    const fontFamily = styleInfo?.fontFamily || 'Arial, sans-serif';
    const ascent = styleInfo?.ascent && styleInfo.ascent > 0 ? styleInfo.ascent : 0.85;
    const lowerFont = `${rawItem.fontName} ${fontFamily}`.toLowerCase();
    const isBold = /bold|black|heavy|700|800|900/.test(lowerFont);
    const isItalic = /italic|oblique/.test(lowerFont);

    // Match closest text color sample from operator list
    let bestColor = '#000000';
    let bestAlpha = 1;
    let bestDist = 48;
    for (const s of textColorSamples) {
      const d = Math.hypot(s.x - m[4], s.y - m[5]);
      if (d < bestDist) {
        bestDist = d;
        bestColor = s.color;
        bestAlpha = s.alpha;
      }
    }

    const spanWidthPx = Math.abs(rawItem.width) * PDF_PT_TO_PX;
    const rad = (angle * Math.PI) / 180;
    rawSpans.push({
      str: rawItem.str,
      x: m[4],
      y: m[5],
      endX: m[4] + Math.cos(rad) * spanWidthPx,
      fontSize: Math.max(4, fontHeight),
      angle,
      fontFamily,
      fontWeight: isBold ? 'bold' : 'normal',
      fontStyle: isItalic ? 'italic' : 'normal',
      fill: bestColor,
      opacity: Math.max(0.05, Math.min(1, bestAlpha)),
      ascent,
    });
  }

  // Merge spans on the same baseline with small gap into clean editable lines
  const mergedLines: RawTextSpan[] = [];
  for (const span of rawSpans) {
    const prev = mergedLines[mergedLines.length - 1];
    const sameBaseline =
      prev &&
      Math.abs(prev.angle - span.angle) < 1 &&
      Math.abs(prev.fontSize - span.fontSize) < Math.max(1.5, prev.fontSize * 0.12) &&
      prev.fill === span.fill &&
      prev.fontWeight === span.fontWeight &&
      Math.abs(prev.y - span.y) < Math.max(2, prev.fontSize * 0.25) &&
      span.x - prev.endX >= -prev.fontSize * 0.3 &&
      span.x - prev.endX <= prev.fontSize * 1.4;

    if (sameBaseline) {
      const gap = span.x - prev.endX;
      const needsSpace =
        gap > prev.fontSize * 0.18 &&
        !prev.str.endsWith(' ') &&
        !span.str.startsWith(' ');
      prev.str += (needsSpace ? ' ' : '') + span.str;
      prev.endX = Math.max(prev.endX, span.endX);
    } else {
      mergedLines.push({ ...span });
    }
  }

  for (const line of mergedLines) {
    const rad = (line.angle * Math.PI) / 180;
    const ascPx = line.fontSize * line.ascent;
    // Offset upward along perpendicular to baseline to convert PDF baseline origin to Fabric top origin
    const topX = line.x + Math.sin(rad) * ascPx;
    const topY = line.y - Math.cos(rad) * ascPx;

    const itext = new fabric.IText(line.str, {
      left: topX,
      top: topY,
      originX: 'left',
      originY: 'top',
      fontSize: line.fontSize,
      fontFamily: line.fontFamily,
      fontWeight: line.fontWeight,
      fontStyle: line.fontStyle,
      fill: line.fill,
      angle: Math.abs(line.angle) < 0.05 ? 0 : line.angle,
      opacity: line.opacity,
      selectable: true,
      evented: true,
    });
    disableObjectCaching(itext);
    ensureObjectId(itext, line.str.slice(0, 24));
    (itext as any).cdrLayerName = pageLabel;
    (itext as any).cdrLayerIndex = pageNumber - 1;
    extractedObjects.push(itext);
  }

  // Fallback to crisp high-DPI page render when vector extraction yielded nothing (e.g., scanned PDF)
  let usedFallbackBitmap = false;
  if (extractedObjects.length === 0 || (usedComplexShading && extractedObjects.length <= 2)) {
    if (extractedObjects.length === 0) {
      const targetDpi = 192;
      const renderedCanvas = await renderPageToCanvas(page, targetDpi / 72);
      const dataUrl = renderedCanvas.toDataURL('image/png');
      const img = await fabric.FabricImage.fromURL(dataUrl);
      img.set({
        originX: 'left',
        originY: 'top',
        left: 0,
        top: 0,
        scaleX: widthPx / Math.max(1, renderedCanvas.width),
        scaleY: heightPx / Math.max(1, renderedCanvas.height),
        selectable: true,
        evented: true,
      });
      disableObjectCaching(img);
      ensureObjectId(img, `PDF ${pageLabel}`);
      (img as any).cdrLayerName = pageLabel;
      (img as any).cdrLayerIndex = pageNumber - 1;
      extractedObjects.push(img);
      usedFallbackBitmap = true;
    }
  }

  return {
    pageNumber,
    name: pageLabel,
    widthPx,
    heightPx,
    objects: extractedObjects,
    usedFallbackBitmap,
  };
}

async function renderBitmapPage(
  page: pdfjsLib.PDFPageProxy,
  pageNumber: number,
  dpi: number
): Promise<PdfExtractedPage> {
  const viewport96 = page.getViewport({ scale: PDF_PT_TO_PX });
  const widthPx = Math.max(1, Math.round(viewport96.width));
  const heightPx = Math.max(1, Math.round(viewport96.height));
  const pageLabel = `Page ${pageNumber}`;

  const renderCanvas = await renderPageToCanvas(page, Math.max(72, Math.min(300, dpi)) / 72);
  const dataUrl = renderCanvas.toDataURL('image/png');
  const img = await fabric.FabricImage.fromURL(dataUrl);
  img.set({
    originX: 'left',
    originY: 'top',
    left: 0,
    top: 0,
    scaleX: widthPx / Math.max(1, renderCanvas.width),
    scaleY: heightPx / Math.max(1, renderCanvas.height),
    selectable: true,
    evented: true,
  });
  disableObjectCaching(img);
  ensureObjectId(img, `PDF ${pageLabel}`);
  (img as any).cdrLayerName = pageLabel;
  (img as any).cdrLayerIndex = pageNumber - 1;

  return {
    pageNumber,
    name: pageLabel,
    widthPx,
    heightPx,
    objects: [img],
    usedFallbackBitmap: true,
  };
}

export async function importPdfPages(
  file: File,
  options: {
    mode?: PdfImportMode;
    pageNumbers?: number[];
    dpi?: number;
  } = {}
): Promise<PdfImportResult> {
  const mode: PdfImportMode = options.mode || 'vector';
  const dpi = options.dpi || 200;
  let loadingTask: pdfjsLib.PDFDocumentLoadingTask | null = null;

  try {
    const buf = await file.arrayBuffer();
    loadingTask = createPdfLoadingTask(buf);
    const doc = await loadingTask.promise;
    const totalPages = doc.numPages;
    const requested =
      options.pageNumbers && options.pageNumbers.length > 0
        ? options.pageNumbers.filter((n) => n >= 1 && n <= totalPages)
        : Array.from({ length: totalPages }, (_, i) => i + 1);

    const targetPages = requested.length > 0 ? requested : [1];
    const pages: PdfExtractedPage[] = [];
    const allObjects: fabric.FabricObject[] = [];

    for (const pageNum of targetPages) {
      const pdfPage = await doc.getPage(pageNum);
      const extracted =
        mode === 'bitmap'
          ? await renderBitmapPage(pdfPage, pageNum, dpi)
          : await extractVectorPage(pdfPage, pageNum);
      pages.push(extracted);
      allObjects.push(...extracted.objects);
    }

    return {
      pages,
      objects: allObjects,
      totalPages,
    };
  } catch (err) {
    return {
      pages: [],
      objects: [],
      totalPages: 0,
      errorMessage: formatPdfError(err, file.name),
    };
  } finally {
    await loadingTask?.destroy().catch(() => {});
  }
}

/**
 * Builds a single placeable FabricObject (or unwrap-marked Group) from selected PDF pages
 * for NuraDraw's interactive import placement workflow.
 */
export async function extractPdfImportPlacementObject(
  file: File,
  options: {
    mode: PdfImportMode;
    pageNumbers: number[];
    dpi: number;
  }
): Promise<{ object: fabric.FabricObject | null; usedFallbackBitmap: boolean; errorMessage?: string }> {
  const res = await importPdfPages(file, options);
  if (res.errorMessage) {
    return { object: null, usedFallbackBitmap: false, errorMessage: res.errorMessage };
  }
  if (res.pages.length === 0) {
    return {
      object: null,
      usedFallbackBitmap: false,
      errorMessage: `No importable objects found in "${file.name}".`,
    };
  }

  // Offset multi-page imports horizontally so pages sit neatly side-by-side when placed
  const combinedObjects: fabric.FabricObject[] = [];
  let cursorX = 0;
  let anyFallback = false;

  for (const pg of res.pages) {
    if (pg.usedFallbackBitmap) anyFallback = true;
    for (const obj of pg.objects) {
      if (cursorX > 0) {
        obj.set({ left: (obj.left || 0) + cursorX });
        obj.setCoords();
      }
      combinedObjects.push(obj);
    }
    cursorX += pg.widthPx + 36;
  }

  if (combinedObjects.length === 0) {
    return {
      object: null,
      usedFallbackBitmap: anyFallback,
      errorMessage: `No drawable vectors, text, or images found in "${file.name}".`,
    };
  }

  if (combinedObjects.length === 1) {
    disableObjectCaching(combinedObjects[0]);
    return { object: combinedObjects[0], usedFallbackBitmap: anyFallback };
  }

  combinedObjects.forEach((o) => disableObjectCaching(o));
  const grp = new fabric.Group(combinedObjects, {
    originX: 'left',
    originY: 'top',
    subTargetCheck: true,
  });
  disableObjectCaching(grp);
  (grp as any).__cdrImportWrapper = true;
  return { object: grp, usedFallbackBitmap: anyFallback };
}
