import * as fabric from 'fabric';
import { PageConfig } from '../types';
import { disableObjectCaching, ensureObjectId, getObjectLabel } from './canvasHelpers';
import { buildCorelCleanSvgString, withIdentityViewport } from './exportUtils';
import { syncObjectEndpointControls, EndpointControlCallbacks } from './lineEndpointControls';

export type ParsedClipboardContent =
  | { kind: 'nuradraw-internal'; clipId: string }
  | { kind: 'nuradraw-json'; objects: any[]; clipId?: string }
  | { kind: 'svg'; svgText: string; label?: string }
  | { kind: 'image'; dataUrl: string; label?: string }
  | { kind: 'import-file'; file: File }
  | { kind: 'text'; text: string };

const CLIP_MARKER_ATTR = 'data-nuradraw-clip';
const CLIP_PAYLOAD_ATTR = 'data-nuradraw-payload';
const MAX_EMBEDDED_JSON_CHARS = 1_500_000;

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') resolve(reader.result);
      else reject(new Error('Failed to read blob'));
    };
    reader.onerror = () => reject(reader.error || new Error('Blob read error'));
    reader.readAsDataURL(blob);
  });
}

function escapeHtmlAttr(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function unescapeHtmlAttr(str: string): string {
  return str
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');
}

function extractSvgSnippet(raw: string): string | null {
  if (!raw) return null;
  const match = raw.match(/<svg\b[\s\S]*?<\/svg>/i);
  return match ? match[0] : null;
}

function extractImgSrcFromHtml(html: string): string | null {
  if (!html) return null;
  const match = html.match(/<img\b[^>]*\bsrc\s*=\s*["']([^"']+)["']/i);
  return match?.[1] || null;
}

function extractNuraMarkerFromHtml(
  html: string,
  activeClipId: string | null
): ParsedClipboardContent | null {
  if (!html) return null;
  const idMatch = html.match(new RegExp(`${CLIP_MARKER_ATTR}\\s*=\\s*["']([^"']+)["']`, 'i'));
  const clipId = idMatch?.[1] || '';

  if (clipId && activeClipId && clipId === activeClipId) {
    return { kind: 'nuradraw-internal', clipId };
  }

  const payloadMatch = html.match(new RegExp(`${CLIP_PAYLOAD_ATTR}\\s*=\\s*["']([^"']+)["']`, 'i'));
  if (payloadMatch?.[1]) {
    try {
      const jsonStr = decodeURIComponent(unescapeHtmlAttr(payloadMatch[1]));
      const parsed = JSON.parse(jsonStr);
      if (Array.isArray(parsed?.objects) && parsed.objects.length > 0) {
        return { kind: 'nuradraw-json', objects: parsed.objects, clipId };
      }
    } catch {
      // ignore malformed payload and fall back to image/svg
    }
  }

  return null;
}

function buildClipboardExportBundle(
  canvas: fabric.Canvas,
  activeObj: fabric.FabricObject,
  pageConfig: PageConfig,
  clipId: string,
  serializeProps: readonly string[]
): {
  pngCanvasEl: HTMLCanvasElement;
  pngDataUrl: string;
  svgString: string;
  plainText: string;
  htmlString: string;
} {
  const bounds = withIdentityViewport(canvas, () => {
    activeObj.setCoords();
    const br = activeObj.getBoundingRect();
    return {
      left: Number.isFinite(br.left) ? br.left : 0,
      top: Number.isFinite(br.top) ? br.top : 0,
      width: Math.max(1, Number.isFinite(br.width) ? br.width : 100),
      height: Math.max(1, Number.isFinite(br.height) ? br.height : 100),
    };
  });

  const maxSide = Math.max(bounds.width, bounds.height, 1);
  const multiplier = maxSide > 1800 ? 1 : maxSide > 800 ? 2 : 3;

  const pngCanvasEl = activeObj.toCanvasElement({
    multiplier,
    enableRetinaScaling: false,
  });
  const pngDataUrl = pngCanvasEl.toDataURL('image/png');

  const cleanPageCfg: PageConfig = {
    ...pageConfig,
    backgroundColor: '#ffffff',
  };
  const svgString = buildCorelCleanSvgString(canvas, cleanPageCfg, bounds, {
    exportRange: 'selection',
  });

  const isPureText =
    activeObj.type === 'i-text' || activeObj.type === 'text' || activeObj.type === 'textbox';
  const plainText = isPureText ? String((activeObj as any).text || '') : svgString;

  let encodedPayloadAttr = '';
  try {
    const rawObjects =
      activeObj.type === 'activeselection'
        ? (activeObj as fabric.ActiveSelection)
            .getObjects()
            .map((o) => o.toObject(serializeProps as any))
        : [activeObj.toObject(serializeProps as any)];
    const serialized = JSON.stringify({ objects: rawObjects });
    if (serialized.length <= MAX_EMBEDDED_JSON_CHARS) {
      encodedPayloadAttr = ` ${CLIP_PAYLOAD_ATTR}="${escapeHtmlAttr(encodeURIComponent(serialized))}"`;
    }
  } catch {
    // ignore serialization fallback
  }

  const htmlString = `<div ${CLIP_MARKER_ATTR}="${escapeHtmlAttr(clipId)}"${encodedPayloadAttr}><img src="${pngDataUrl}" width="${Math.round(bounds.width)}" height="${Math.round(bounds.height)}" alt="${escapeHtmlAttr(getObjectLabel(activeObj))}" /></div>`;

  return {
    pngCanvasEl,
    pngDataUrl,
    svgString,
    plainText,
    htmlString,
  };
}

/**
 * Writes the current selection to the system OS clipboard in multi-format:
 * - image/png (for Paint, Word, PowerPoint, WhatsApp, Photoshop, CorelDRAW, browsers)
 * - image/svg+xml (when supported by Chromium/Electron, for vector design apps)
 * - text/html (rich embedded <img> + lossless cross-tab NuraDraw vector payload)
 * - text/plain (raw text for text objects, or SVG XML markup for vector objects)
 */
export async function writeSelectionToSystemClipboard(
  canvas: fabric.Canvas,
  activeObj: fabric.FabricObject,
  pageConfig: PageConfig,
  clipId: string,
  serializeProps: readonly string[]
): Promise<{ ok: boolean; plainText: string; htmlString: string }> {
  const { pngCanvasEl, svgString, plainText, htmlString } = buildClipboardExportBundle(
    canvas,
    activeObj,
    pageConfig,
    clipId,
    serializeProps
  );

  const pngBlob = await new Promise<Blob>((resolve) =>
    pngCanvasEl.toBlob((b) => resolve(b || new Blob()), 'image/png')
  );

  if (typeof navigator !== 'undefined' && navigator.clipboard?.write && typeof ClipboardItem !== 'undefined') {
    const textBlob = new Blob([plainText], { type: 'text/plain' });
    const htmlBlob = new Blob([htmlString], { type: 'text/html' });
    const svgSupported =
      typeof (ClipboardItem as any).supports === 'function'
        ? Boolean((ClipboardItem as any).supports('image/svg+xml'))
        : false;

    const attempts: Array<Record<string, Blob>> = [];
    if (svgSupported) {
      attempts.push({
        'image/png': pngBlob,
        'image/svg+xml': new Blob([svgString], { type: 'image/svg+xml' }),
        'text/html': htmlBlob,
        'text/plain': textBlob,
      });
    }
    attempts.push({
      'image/png': pngBlob,
      'text/html': htmlBlob,
      'text/plain': textBlob,
    });
    attempts.push({
      'image/png': pngBlob,
      'text/plain': textBlob,
    });
    attempts.push({
      'image/png': pngBlob,
    });

    for (const payload of attempts) {
      try {
        await navigator.clipboard.write([new ClipboardItem(payload)]);
        return { ok: true, plainText, htmlString };
      } catch {
        // try narrower MIME subset
      }
    }
  }

  try {
    await navigator.clipboard?.writeText(plainText);
    return { ok: true, plainText, htmlString };
  } catch {
    return { ok: false, plainText, htmlString };
  }
}

async function parseHtmlOrPlainClipboardText(
  html: string,
  plain: string,
  activeClipId: string | null
): Promise<ParsedClipboardContent | null> {
  if (html) {
    const internalOrJson = extractNuraMarkerFromHtml(html, activeClipId);
    if (internalOrJson) return internalOrJson;

    const htmlSvg = extractSvgSnippet(html);
    if (htmlSvg) {
      return { kind: 'svg', svgText: htmlSvg, label: 'Pasted Vector Graphic' };
    }

    const imgSrc = extractImgSrcFromHtml(html);
    if (imgSrc) {
      if (imgSrc.startsWith('data:image/svg+xml')) {
        try {
          const [, encoded] = imgSrc.split(',', 2);
          const decoded = imgSrc.includes(';base64,')
            ? atob(encoded || '')
            : decodeURIComponent(encoded || '');
          const svg = extractSvgSnippet(decoded);
          if (svg) return { kind: 'svg', svgText: svg, label: 'Pasted SVG' };
        } catch {
          // ignore
        }
      }
      return { kind: 'image', dataUrl: imgSrc, label: 'Pasted Image' };
    }
  }

  const trimmed = (plain || '').trim();
  if (trimmed) {
    const plainSvg = extractSvgSnippet(trimmed);
    if (plainSvg) {
      return { kind: 'svg', svgText: plainSvg, label: 'Pasted SVG Vector' };
    }
    if (/^data:image\/(png|jpeg|jpg|webp|gif|bmp);/i.test(trimmed)) {
      return { kind: 'image', dataUrl: trimmed, label: 'Pasted Image' };
    }
    return { kind: 'text', text: plain };
  }

  return null;
}

/**
 * Synchronously inspects native ClipboardEvent.clipboardData (works without Clipboard read permissions!).
 */
export async function readExternalClipboardFromDataTransfer(
  dataTransfer: DataTransfer,
  activeClipId: string | null
): Promise<ParsedClipboardContent | null> {
  const html = dataTransfer.getData('text/html') || '';
  const plain = dataTransfer.getData('text/plain') || '';
  const svgMime = dataTransfer.getData('image/svg+xml') || '';

  // 1. Check if this matches NuraDraw's own active clipboard copy first
  if (html) {
    const marker = extractNuraMarkerFromHtml(html, activeClipId);
    if (marker) return marker;
  }

  // 2. Check explicit SVG MIME type
  if (svgMime) {
    const svg = extractSvgSnippet(svgMime) || svgMime;
    if (svg.includes('<svg')) {
      return { kind: 'svg', svgText: svg, label: 'Pasted SVG' };
    }
  }

  // 3. Check copied files / image blobs (Explorer files, Snipping Tool screenshots, Chrome Copy Image)
  const files: File[] = [];
  if (dataTransfer.files && dataTransfer.files.length > 0) {
    for (let i = 0; i < dataTransfer.files.length; i++) {
      const f = dataTransfer.files[i];
      if (f) files.push(f);
    }
  } else if (dataTransfer.items && dataTransfer.items.length > 0) {
    for (let i = 0; i < dataTransfer.items.length; i++) {
      const item = dataTransfer.items[i];
      if (item.kind === 'file') {
        const f = item.getAsFile();
        if (f) files.push(f);
      }
    }
  }

  for (const file of files) {
    const lower = (file.name || '').toLowerCase();
    if (file.type === 'image/svg+xml' || lower.endsWith('.svg')) {
      const svgText = await file.text();
      return { kind: 'svg', svgText, label: file.name || 'Pasted SVG' };
    }
    if (/\.(cdr|cmx|pdf|dwg|dxf|ndr|nuradraw)$/i.test(lower) || file.type === 'application/pdf') {
      return { kind: 'import-file', file };
    }
    if (file.type.startsWith('image/') || /\.(png|jpe?g|gif|webp|bmp|ico|avif)$/i.test(lower)) {
      const dataUrl = await blobToDataUrl(file);
      return { kind: 'image', dataUrl, label: file.name || 'Pasted Image' };
    }
  }

  // 4. Fallback to HTML <img> / <svg> or Plain Text
  return parseHtmlOrPlainClipboardText(html, plain, activeClipId);
}

/**
 * Reads system clipboard via Async Clipboard API (used when clicking toolbar/menu/context Paste buttons).
 */
export async function readExternalClipboardViaAsyncApi(
  activeClipId: string | null
): Promise<{ content: ParsedClipboardContent | null; permissionBlocked: boolean }> {
  if (typeof navigator === 'undefined' || !navigator.clipboard) {
    return { content: null, permissionBlocked: true };
  }

  if (navigator.clipboard.read) {
    try {
      const items = await navigator.clipboard.read();
      let htmlStr = '';
      let plainStr = '';
      let svgStr = '';
      let imageBlob: Blob | null = null;

      for (const item of items) {
        if (item.types.includes('text/html') && !htmlStr) {
          htmlStr = await (await item.getType('text/html')).text();
        }
        if (item.types.includes('image/svg+xml') && !svgStr) {
          svgStr = await (await item.getType('image/svg+xml')).text();
        }
        if (!imageBlob) {
          const imgType = item.types.find((t) => t.startsWith('image/') && t !== 'image/svg+xml');
          if (imgType) {
            imageBlob = await item.getType(imgType);
          }
        }
        if (item.types.includes('text/plain') && !plainStr) {
          plainStr = await (await item.getType('text/plain')).text();
        }
      }

      if (htmlStr) {
        const marker = extractNuraMarkerFromHtml(htmlStr, activeClipId);
        if (marker) return { content: marker, permissionBlocked: false };
      }

      if (svgStr && svgStr.includes('<svg')) {
        return {
          content: { kind: 'svg', svgText: extractSvgSnippet(svgStr) || svgStr, label: 'Pasted SVG' },
          permissionBlocked: false,
        };
      }

      if (imageBlob) {
        const dataUrl = await blobToDataUrl(imageBlob);
        return {
          content: { kind: 'image', dataUrl, label: 'Pasted Image' },
          permissionBlocked: false,
        };
      }

      const parsedText = await parseHtmlOrPlainClipboardText(htmlStr, plainStr, activeClipId);
      return { content: parsedText, permissionBlocked: false };
    } catch {
      // Fall back to readText below if navigator.clipboard.read fails
    }
  }

  if (navigator.clipboard.readText) {
    try {
      const plain = await navigator.clipboard.readText();
      const parsed = await parseHtmlOrPlainClipboardText('', plain, activeClipId);
      return { content: parsed, permissionBlocked: false };
    } catch {
      return { content: null, permissionBlocked: true };
    }
  }

  return { content: null, permissionBlocked: true };
}

function getViewportCenterScene(canvas: fabric.Canvas): { x: number; y: number } {
  const vpt = canvas.viewportTransform || [1, 0, 0, 1, 0, 0];
  const w = canvas.getWidth() || 800;
  const h = canvas.getHeight() || 600;
  return {
    x: (w / 2 - vpt[4]) / (vpt[0] || 1),
    y: (h / 2 - vpt[5]) / (vpt[3] || 1),
  };
}

function centerFabricObjectAtPoint(obj: fabric.FabricObject, cx: number, cy: number) {
  obj.set({ originX: 'left', originY: 'top' });
  obj.setCoords();
  const br = obj.getBoundingRect();
  const curCx = br.left + br.width / 2;
  const curCy = br.top + br.height / 2;
  obj.set({
    left: (obj.left || 0) + (cx - curCx),
    top: (obj.top || 0) + (cy - curCy),
    selectable: true,
    evented: true,
  });
  obj.setCoords();
}

export async function placeParsedClipboardContentOnCanvas(
  canvas: fabric.Canvas,
  parsed: ParsedClipboardContent,
  options: {
    powerClipEditing?: boolean;
    endpointCallbacks?: EndpointControlCallbacks;
    onImportFile?: (file: File) => Promise<void>;
  }
): Promise<{ placed: boolean; label: string }> {
  const center = getViewportCenterScene(canvas);

  if (parsed.kind === 'import-file') {
    if (options.onImportFile) {
      await options.onImportFile(parsed.file);
      return { placed: true, label: `Imported "${parsed.file.name}"` };
    }
    return { placed: false, label: '' };
  }

  if (parsed.kind === 'nuradraw-json') {
    const enlivened = (await fabric.util.enlivenObjects(parsed.objects)) as fabric.FabricObject[];
    if (enlivened.length === 0) return { placed: false, label: '' };

    canvas.discardActiveObject();
    const placedObjs: fabric.FabricObject[] = [];
    for (const o of enlivened) {
      delete (o as any).id;
      disableObjectCaching(o);
      ensureObjectId(o);
      if (options.powerClipEditing) (o as any).isPowerClipContent = true;
      o.set({
        left: (o.left || 0) + 20,
        top: (o.top || 0) + 20,
        selectable: true,
        evented: true,
      });
      syncObjectEndpointControls(o, options.endpointCallbacks);
      canvas.add(o);
      placedObjs.push(o);
    }

    const active =
      placedObjs.length === 1 ? placedObjs[0] : new fabric.ActiveSelection(placedObjs, { canvas });
    canvas.setActiveObject(active);
    canvas.requestRenderAll();
    return { placed: true, label: 'Pasted Vector Object' };
  }

  if (parsed.kind === 'svg') {
    const result = await fabric.loadSVGFromString(parsed.svgText);
    const objs = (result.objects || []).filter(Boolean) as fabric.FabricObject[];
    if (objs.length === 0) return { placed: false, label: '' };

    const targetObj =
      objs.length === 1 ? objs[0] : fabric.util.groupSVGElements(objs, result.options);
    disableObjectCaching(targetObj);
    targetObj.set({ strokeUniform: true });
    centerFabricObjectAtPoint(targetObj, center.x, center.y);
    ensureObjectId(targetObj, parsed.label || 'Pasted SVG');
    if (options.powerClipEditing) (targetObj as any).isPowerClipContent = true;
    syncObjectEndpointControls(targetObj, options.endpointCallbacks);

    canvas.discardActiveObject();
    canvas.add(targetObj);
    canvas.setActiveObject(targetObj);
    canvas.requestRenderAll();
    return { placed: true, label: 'Pasted Vector Drawing (SVG)' };
  }

  if (parsed.kind === 'image') {
    let img: fabric.FabricImage | null = null;
    try {
      const isRemote = /^https?:\/\//i.test(parsed.dataUrl);
      img = await fabric.FabricImage.fromURL(
        parsed.dataUrl,
        isRemote ? { crossOrigin: 'anonymous' } : undefined
      );
    } catch {
      try {
        img = await fabric.FabricImage.fromURL(parsed.dataUrl);
      } catch {
        img = null;
      }
    }
    if (!img) return { placed: false, label: '' };

    disableObjectCaching(img);
    centerFabricObjectAtPoint(img, center.x, center.y);
    ensureObjectId(img, parsed.label || 'Pasted Image');
    if (options.powerClipEditing) (img as any).isPowerClipContent = true;

    canvas.discardActiveObject();
    canvas.add(img);
    canvas.setActiveObject(img);
    canvas.requestRenderAll();
    return {
      placed: true,
      label: `Pasted Image (${Math.round(img.getScaledWidth())}×${Math.round(img.getScaledHeight())} px)`,
    };
  }

  if (parsed.kind === 'text') {
    const textVal = parsed.text.replace(/\r\n/g, '\n').trimEnd();
    if (!textVal) return { placed: false, label: '' };

    const textObj = new fabric.IText(textVal, {
      fontFamily: 'Montserrat',
      fontSize: 24,
      fill: '#111827',
      stroke: 'transparent',
      strokeWidth: 0,
      objectCaching: false,
    });
    disableObjectCaching(textObj);
    centerFabricObjectAtPoint(textObj, center.x, center.y);
    ensureObjectId(textObj, 'Pasted Text');
    if (options.powerClipEditing) (textObj as any).isPowerClipContent = true;

    canvas.discardActiveObject();
    canvas.add(textObj);
    canvas.setActiveObject(textObj);
    canvas.requestRenderAll();
    return { placed: true, label: 'Pasted Text' };
  }

  return { placed: false, label: '' };
}
