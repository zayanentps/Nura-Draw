import * as fabric from 'fabric';
import { PageConfig } from '../types';
import { disableObjectCaching, ensureObjectId } from './canvasHelpers';
import { DEFAULT_QR_CONFIG, buildQrFabricGroup } from './qrCodeBuilder';

export interface PrintMergeDataset {
  sourceType: 'file' | 'manual';
  fileName: string;
  fields: string[];
  records: Record<string, string>[];
  selectedRowIndices?: number[];
}

export type PrintMergeFieldType = 'text' | 'image' | 'qr';

export interface ParsedCsvResult {
  fields: string[];
  records: Record<string, string>[];
  blankColumnsSkipped: number;
  delimiterUsed: ',' | '\t';
}

export function withIdentityViewport<T>(canvas: fabric.Canvas, fn: () => T): T {
  const prevVpt = canvas.viewportTransform ? [...canvas.viewportTransform] : [1, 0, 0, 1, 0, 0];
  canvas.setViewportTransform([1, 0, 0, 1, 0, 0]);
  canvas.forEachObject((o) => o.setCoords());
  try {
    return fn();
  } finally {
    canvas.setViewportTransform(prevVpt as any);
    canvas.forEachObject((o) => o.setCoords());
  }
}

/**
 * Parses an RFC-4180 CSV or TSV string into trimmed header fields and row records.
 * Skips blank trailing columns so exported Excel CSVs remain clean.
 */
export function parseDelimitedText(
  rawText: string,
  delimiterMode: 'auto' | ',' | '\t' = 'auto'
): ParsedCsvResult {
  const cleanText = rawText.replace(/^\uFEFF/, '');
  if (!cleanText.trim()) {
    return { fields: [], records: [], blankColumnsSkipped: 0, delimiterUsed: ',' };
  }

  let delimiter: ',' | '\t' = delimiterMode === '\t' ? '\t' : ',';
  if (delimiterMode === 'auto') {
    const firstLine = cleanText.split(/\r?\n/)[0] || '';
    const commaCount = (firstLine.match(/,/g) || []).length;
    const tabCount = (firstLine.match(/\t/g) || []).length;
    delimiter = tabCount > commaCount ? '\t' : ',';
  }

  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;

  for (let i = 0; i < cleanText.length; i++) {
    const ch = cleanText[i];
    if (inQuotes) {
      if (ch === '"') {
        if (cleanText[i + 1] === '"') {
          cell += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      row.push(cell);
      cell = '';
    } else if (ch === '\r') {
      if (cleanText[i + 1] === '\n') i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else if (ch === '\n') {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else {
      cell += ch;
    }
  }
  if (cell.length > 0 || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }

  const nonEmptyRows = rows.filter((r) => r.some((c) => c.trim().length > 0));
  if (nonEmptyRows.length === 0) {
    return { fields: [], records: [], blankColumnsSkipped: 0, delimiterUsed: delimiter };
  }

  const rawHeaders = nonEmptyRows[0].map((h) => h.trim());
  const validColIndices: number[] = [];
  const fields: string[] = [];
  const usedNames = new Set<string>();
  let blankColumnsSkipped = 0;

  rawHeaders.forEach((h, colIdx) => {
    if (!h) {
      blankColumnsSkipped++;
      return;
    }
    let uniqueName = h;
    let suffix = 2;
    while (usedNames.has(uniqueName)) {
      uniqueName = `${h}_${suffix}`;
      suffix++;
    }
    usedNames.add(uniqueName);
    validColIndices.push(colIdx);
    fields.push(uniqueName);
  });

  if (fields.length === 0) {
    return { fields: [], records: [], blankColumnsSkipped, delimiterUsed: delimiter };
  }

  const records: Record<string, string>[] = [];
  for (let r = 1; r < nonEmptyRows.length; r++) {
    const rawRow = nonEmptyRows[r];
    const rec: Record<string, string> = {};
    let hasValue = false;
    validColIndices.forEach((colIdx, fieldIdx) => {
      const val = (rawRow[colIdx] ?? '').trim();
      if (val.length > 0) hasValue = true;
      rec[fields[fieldIdx]] = val;
    });
    if (hasValue) {
      records.push(rec);
    }
  }

  return {
    fields,
    records,
    blankColumnsSkipped,
    delimiterUsed: delimiter,
  };
}

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function substituteMergeFieldsInText(
  text: string,
  fields: string[],
  record: Record<string, string>
): string {
  let out = text;
  for (const field of fields) {
    const val = record[field] ?? '';
    const esc = escapeRegExp(field);
    // Replace double-angle first so `<<Name>>` doesn't leave stray `<` or `>`
    out = out.replace(new RegExp(`<<\\s*${esc}\\s*>>`, 'gi'), val);
    out = out.replace(new RegExp(`<\\s*${esc}\\s*>`, 'gi'), val);
  }
  return out;
}

/**
 * Counts how many Print Merge placeholders (`<Field>`, `<<Field>>`, or tagged QR/Image objects)
 * currently exist on the canvas.
 */
export function countPrintMergeFieldsOnCanvas(
  objects: fabric.FabricObject[],
  fields: string[]
): number {
  if (!fields || fields.length === 0) return 0;
  let count = 0;

  const visit = (obj: fabric.FabricObject) => {
    if (!obj) return;
    if ((obj as any).printMergeField) {
      count++;
      return;
    }
    if (obj.type === 'group' && typeof (obj as fabric.Group).getObjects === 'function') {
      (obj as fabric.Group).getObjects().forEach(visit);
      return;
    }
    const isText = obj.type === 'i-text' || obj.type === 'text' || obj.type === 'textbox';
    if (isText && typeof (obj as any).text === 'string') {
      const txt: string = (obj as any).text;
      const matchesAny = fields.some((f) => {
        const esc = escapeRegExp(f);
        return new RegExp(`<<?\\s*${esc}\\s*>>?`, 'i').test(txt);
      });
      if (matchesAny) count++;
    }
  };

  objects.forEach(visit);
  return count;
}

function resolveFieldRecordValue(
  fieldName: string,
  fields: string[],
  record: Record<string, string>
): string {
  if (fieldName in record) return record[fieldName] ?? '';
  const lower = fieldName.toLowerCase();
  const matched = fields.find((f) => f.toLowerCase() === lower);
  return matched ? record[matched] ?? '' : '';
}

/**
 * Synchronous text-only field substitution (kept pure and deterministic for unit tests
 * and standalone Fabric object arrays).
 */
export function applyRecordToFabricObjects(
  objects: fabric.FabricObject[],
  fields: string[],
  record: Record<string, string>
): number {
  let replacedCount = 0;

  const visit = (obj: fabric.FabricObject) => {
    if (!obj) return;
    if (obj.type === 'group' && typeof (obj as fabric.Group).getObjects === 'function') {
      const children = (obj as fabric.Group).getObjects();
      children.forEach(visit);
      obj.setCoords();
      return;
    }

    const isText = obj.type === 'i-text' || obj.type === 'text' || obj.type === 'textbox';
    if (!isText || typeof (obj as any).text !== 'string') return;

    const oldText: string = (obj as any).text;
    const newText = substituteMergeFieldsInText(oldText, fields, record);
    if (newText === oldText) return;

    const textAlign: string = (obj as any).textAlign || 'left';
    const isTextbox = obj.type === 'textbox';
    obj.setCoords();
    const beforeBr = obj.getBoundingRect();
    const beforeCenterX = beforeBr.left + beforeBr.width * 0.5;
    const beforeRightX = beforeBr.left + beforeBr.width;
    const beforeLeftX = beforeBr.left;

    (obj as any).set('text', newText);
    if (typeof (obj as any).initDimensions === 'function') {
      (obj as any).initDimensions();
    }
    obj.setCoords();

    if (!isTextbox) {
      const afterBr = obj.getBoundingRect();
      let dx = 0;
      if (textAlign === 'center') {
        const afterCenterX = afterBr.left + afterBr.width * 0.5;
        dx = beforeCenterX - afterCenterX;
      } else if (textAlign === 'right') {
        const afterRightX = afterBr.left + afterBr.width;
        dx = beforeRightX - afterRightX;
      } else {
        dx = beforeLeftX - afterBr.left;
      }
      if (Math.abs(dx) > 0.01) {
        obj.set('left', (obj.left || 0) + dx);
        obj.setCoords();
      }
    }

    replacedCount++;
  };

  objects.forEach(visit);
  return replacedCount;
}

/**
 * Full async record applicator for Text, QR Code, and Image Print Merge objects on a StaticCanvas.
 */
async function applyRecordToCanvasAsync(
  targetCanvas: fabric.StaticCanvas,
  fields: string[],
  record: Record<string, string>
): Promise<number> {
  let replaced = applyRecordToFabricObjects(targetCanvas.getObjects(), fields, record);

  const snapshot = [...targetCanvas.getObjects()];
  for (const obj of snapshot) {
    const mergeField: string | undefined = (obj as any).printMergeField;
    const mergeType: PrintMergeFieldType | undefined = (obj as any).printMergeType;
    if (!mergeField || !mergeType || mergeType === 'text') continue;

    const val = resolveFieldRecordValue(mergeField, fields, record);
    obj.setCoords();
    const br = obj.getBoundingRect();
    const targetW = Math.max(24, br.width);
    const targetH = Math.max(24, br.height);
    const centerX = br.left + targetW * 0.5;
    const centerY = br.top + targetH * 0.5;

    if (mergeType === 'qr') {
      const payloadText = val || ' ';
      const built = buildQrFabricGroup({
        ...DEFAULT_QR_CONFIG,
        dataType: 'text',
        text: payloadText,
        sizePx: Math.round(Math.min(targetW, targetH)),
      });
      if (built) {
        const { group } = built;
        group.setCoords();
        const gBr = group.getBoundingRect();
        const scale = Math.min(targetW / Math.max(1, gBr.width), targetH / Math.max(1, gBr.height));
        group.set({
          left: centerX,
          top: centerY,
          originX: 'center',
          originY: 'center',
          scaleX: scale,
          scaleY: scale,
          angle: obj.angle || 0,
          opacity: obj.opacity ?? 1,
        });
        ensureObjectId(group, `QR ${mergeField}`);
        disableObjectCaching(group);
        const idx = targetCanvas.getObjects().indexOf(obj);
        targetCanvas.remove(obj);
        if (idx >= 0) targetCanvas.insertAt(idx, group);
        else targetCanvas.add(group);
        group.setCoords();
        replaced++;
      }
    } else if (mergeType === 'image' && val) {
      try {
        const img = await fabric.FabricImage.fromURL(val, { crossOrigin: 'anonymous' });
        const iw = Math.max(1, img.width || 100);
        const ih = Math.max(1, img.height || 100);
        const scale = Math.min(targetW / iw, targetH / ih);
        img.set({
          left: centerX,
          top: centerY,
          originX: 'center',
          originY: 'center',
          scaleX: scale,
          scaleY: scale,
          angle: obj.angle || 0,
          opacity: obj.opacity ?? 1,
        });
        ensureObjectId(img, `Image ${mergeField}`);
        disableObjectCaching(img);
        const idx = targetCanvas.getObjects().indexOf(obj);
        targetCanvas.remove(obj);
        if (idx >= 0) targetCanvas.insertAt(idx, img);
        else targetCanvas.add(img);
        img.setCoords();
        replaced++;
      } catch {
        // Keep fallback frame if image URL fails to load
      }
    }
  }

  return replaced;
}

export function getActiveMergeRecords(dataset: PrintMergeDataset): Record<string, string>[] {
  if (!dataset.selectedRowIndices || dataset.selectedRowIndices.length === 0) {
    return dataset.records;
  }
  const set = new Set(dataset.selectedRowIndices);
  return dataset.records.filter((_, idx) => set.has(idx));
}

/**
 * Generates serialized Fabric JSON snapshots for every record in the Print Merge dataset
 * by cloning the current canvas template onto an offscreen StaticCanvas.
 */
export async function generateMergedPagesJson(
  templateCanvas: fabric.Canvas,
  dataset: PrintMergeDataset,
  serializeProps: string[],
  pageConfig: PageConfig
): Promise<string[]> {
  const activeRecords = getActiveMergeRecords(dataset);
  if (activeRecords.length === 0) return [];

  const activeObj = templateCanvas.getActiveObject() as any;
  if (activeObj && activeObj.isEditing && typeof activeObj.exitEditing === 'function') {
    activeObj.exitEditing();
    templateCanvas.requestRenderAll();
  }

  const templateObj = templateCanvas.toObject(serializeProps as any);
  const el = typeof document !== 'undefined' ? document.createElement('canvas') : undefined;
  const offscreen = new fabric.StaticCanvas(el, {
    width: pageConfig.width,
    height: pageConfig.height,
    enableRetinaScaling: false,
  });

  const results: string[] = [];
  try {
    for (const record of activeRecords) {
      await offscreen.loadFromJSON(JSON.parse(JSON.stringify(templateObj)));
      offscreen.setViewportTransform([1, 0, 0, 1, 0, 0]);
      offscreen.set('backgroundColor', 'transparent');
      offscreen.forEachObject((o) => {
        disableObjectCaching(o);
        o.setCoords();
      });
      await applyRecordToCanvasAsync(offscreen, dataset.fields, record);
      offscreen.renderAll();
      results.push(JSON.stringify(offscreen.toObject(serializeProps as any)));
    }
  } finally {
    offscreen.dispose();
  }

  return results;
}

/**
 * Renders a live Fabric canvas (single page) cleanly onto the page bounds with identity viewport
 * and explicit page background fill so Print Preview never renders black or shifted crops.
 */
export function renderLiveCanvasToPageDataUrl(
  canvas: fabric.Canvas,
  pageConfig: PageConfig,
  multiplier = 1.5
): string {
  const prevBg = canvas.backgroundColor;
  const bgHex = pageConfig.backgroundColor || '#ffffff';
  return withIdentityViewport(canvas, () => {
    canvas.backgroundColor = bgHex;
    try {
      return canvas.toDataURL({
        format: 'png',
        multiplier,
        left: 0,
        top: 0,
        width: pageConfig.width,
        height: pageConfig.height,
        enableRetinaScaling: false,
        filter: (o) => !(o as any).isGuideline && !(o as any).excludeFromExport,
      });
    } finally {
      canvas.backgroundColor = prevBg;
    }
  });
}

/**
 * Renders an array of serialized Fabric page JSON strings to crisp PNG data URLs
 * for multi-page Print Preview & Imposition Layout rendering.
 */
export async function renderPageJsonsToDataUrls(
  pageJsons: string[],
  pageConfig: PageConfig | PageConfig[],
  multiplier = 1.5
): Promise<string[]> {
  const configs = Array.isArray(pageConfig) ? pageConfig : [pageConfig];
  const fallbackCfg = configs[0];
  const el = typeof document !== 'undefined' ? document.createElement('canvas') : undefined;
  const offscreen = new fabric.StaticCanvas(el, {
    width: fallbackCfg.width,
    height: fallbackCfg.height,
    enableRetinaScaling: false,
  });
  const urls: string[] = [];

  try {
    for (let i = 0; i < pageJsons.length; i++) {
      const rawJson = pageJsons[i];
      const pg = configs[i] || fallbackCfg;
      const bgHex = pg.backgroundColor || '#ffffff';

      offscreen.clear();
      offscreen.setDimensions(
        { width: Math.max(1, pg.width), height: Math.max(1, pg.height) },
        { backstoreOnly: false }
      );
      await offscreen.loadFromJSON(JSON.parse(rawJson));
      offscreen.setViewportTransform([1, 0, 0, 1, 0, 0]);
      offscreen.set('backgroundColor', bgHex);
      offscreen.forEachObject((o) => {
        disableObjectCaching(o);
        o.setCoords();
      });
      offscreen.renderAll();

      const dataUrl = offscreen.toDataURL({
        format: 'png',
        multiplier,
        left: 0,
        top: 0,
        width: pg.width,
        height: pg.height,
        enableRetinaScaling: false,
        filter: (o) => !(o as any).isGuideline && !(o as any).excludeFromExport,
      });
      urls.push(dataUrl);
    }
  } finally {
    offscreen.dispose();
  }

  return urls;
}

