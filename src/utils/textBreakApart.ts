import * as fabric from 'fabric';
import { ensureObjectId, disableObjectCaching } from './canvasHelpers';

export interface TextLineMetricsInput {
  text: string;
  lineWidth: number;
  lineLeftOffset: number;
  lineHeightImpl: number;
  fullLineHeight: number;
}

export type AnchorOriginX = 'left' | 'center' | 'right';

export interface TextLinePlacement {
  index: number;
  text: string;
  localAnchorX: number;
  localCenterY: number;
  anchorOriginX: AnchorOriginX;
  isBlank: boolean;
}

export interface SmartDuplicateSession {
  cloneIds: string[];
  baseCenter: { x: number; y: number };
  baseAngle: number;
  dx: number;
  dy: number;
  dAngle: number;
}

export function normalizeAngleDelta(deg: number): number {
  let d = ((deg % 360) + 360) % 360;
  if (d > 180) d -= 360;
  return d;
}

export function getTargetObjectIds(obj: fabric.FabricObject | null | undefined): string[] {
  if (!obj) return [];
  if (obj.type === 'activeselection') {
    return (obj as fabric.ActiveSelection)
      .getObjects()
      .map((o) => String((o as any).id || ''))
      .filter(Boolean)
      .sort();
  }
  const id = String((obj as any).id || '');
  return id ? [id] : [];
}

export function areIdSetsEqual(a: string[], b: string[]): boolean {
  if (a.length === 0 || a.length !== b.length) return false;
  const sortedA = [...a].sort();
  const sortedB = [...b].sort();
  for (let i = 0; i < sortedA.length; i++) {
    if (sortedA[i] !== sortedB[i]) return false;
  }
  return true;
}

export function computeSmartDuplicateOffset(
  session: SmartDuplicateSession | null,
  activeIds: string[],
  defaultDx = 20,
  defaultDy = 20
): { dx: number; dy: number; dAngle: number; isChained: boolean } {
  if (session && areIdSetsEqual(session.cloneIds, activeIds)) {
    return {
      dx: session.dx,
      dy: session.dy,
      dAngle: session.dAngle,
      isChained: true,
    };
  }
  return {
    dx: defaultDx,
    dy: defaultDy,
    dAngle: 0,
    isChained: false,
  };
}

export function updateSmartDuplicateFromTransform(
  session: SmartDuplicateSession | null,
  modifiedIds: string[],
  newCenter: { x: number; y: number },
  newAngle: number
): SmartDuplicateSession | null {
  if (!session || !areIdSetsEqual(session.cloneIds, modifiedIds)) {
    return session;
  }
  return {
    ...session,
    dx: newCenter.x - session.baseCenter.x,
    dy: newCenter.y - session.baseCenter.y,
    dAngle: normalizeAngleDelta(newAngle - session.baseAngle),
  };
}

export function resolveAnchorOriginX(textAlign?: string): AnchorOriginX {
  const align = String(textAlign || 'left').toLowerCase();
  if (align === 'center' || align === 'justify-center') return 'center';
  if (align === 'right' || align === 'justify-right') return 'right';
  return 'left';
}

export function computeTextLinePlacements(params: {
  srcWidth: number;
  srcHeight: number;
  direction?: string;
  textAlign?: string;
  lines: TextLineMetricsInput[];
}): TextLinePlacement[] {
  const { srcWidth, srcHeight, direction = 'ltr', textAlign = 'left', lines } = params;
  const anchorOriginX = resolveAnchorOriginX(textAlign);
  const isRtl = direction === 'rtl';
  const leftOffsetBase = isRtl ? srcWidth / 2 : -srcWidth / 2;
  const topOffsetBase = -srcHeight / 2;

  let accY = 0;
  const placements: TextLinePlacement[] = [];

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const lineLeft = isRtl
      ? leftOffsetBase + line.lineLeftOffset - line.lineWidth
      : leftOffsetBase + line.lineLeftOffset;
    const lineRight = lineLeft + line.lineWidth;
    const lineCenterX = lineLeft + line.lineWidth / 2;

    let localAnchorX = lineLeft;
    if (anchorOriginX === 'center') {
      localAnchorX = lineCenterX;
    } else if (anchorOriginX === 'right') {
      localAnchorX = lineRight;
    }

    const localCenterY = topOffsetBase + accY + line.lineHeightImpl / 2;
    accY += line.fullLineHeight;

    placements.push({
      index: i,
      text: line.text,
      localAnchorX,
      localCenterY,
      anchorOriginX,
      isBlank: line.text.length === 0,
    });
  }

  return placements;
}

export function canBreakApartText(obj: fabric.FabricObject | null | undefined): boolean {
  if (!obj) return false;
  if (obj.type !== 'i-text' && obj.type !== 'text' && obj.type !== 'textbox') return false;
  const t = obj as fabric.IText;
  if (Array.isArray(t.textLines) && t.textLines.length > 1) return true;
  const raw = typeof t.text === 'string' ? t.text : '';
  return raw.split(/\r?\n/).length > 1;
}

function extractLineStyles(
  src: fabric.IText,
  lineIdx: number,
  lineLen: number
): Record<number, Record<number, any>> | undefined {
  if (!src.styles || Object.keys(src.styles).length === 0) return undefined;
  const getDecl = (src as any)._getStyleDeclaration;
  const row: Record<number, any> = {};
  let hasAny = false;

  for (let c = 0; c < lineLen; c++) {
    let decl: any = undefined;
    if (typeof getDecl === 'function') {
      try {
        decl = getDecl.call(src, lineIdx, c);
      } catch {
        decl = src.styles?.[lineIdx]?.[c];
      }
    } else {
      decl = src.styles?.[lineIdx]?.[c];
    }
    if (decl && typeof decl === 'object' && Object.keys(decl).length > 0) {
      row[c] = { ...decl };
      hasAny = true;
    }
  }

  return hasAny ? { 0: row } : undefined;
}

export function breakApartTextObject(
  canvas: fabric.Canvas,
  textObj: fabric.FabricObject,
  options?: { isPowerClipContent?: boolean }
): fabric.IText[] | null {
  if (
    textObj.type !== 'i-text' &&
    textObj.type !== 'text' &&
    textObj.type !== 'textbox'
  ) {
    return null;
  }

  const src = textObj as fabric.IText;
  if ((src as any).isEditing && typeof src.exitEditing === 'function') {
    src.exitEditing();
  }

  src.initDimensions();
  src.setCoords();

  const rawLines =
    Array.isArray(src.textLines) && src.textLines.length > 0
      ? [...src.textLines]
      : (src.text || '').split(/\r?\n/);

  if (rawLines.length <= 1) return null;

  const lineMetrics: TextLineMetricsInput[] = rawLines.map((lineStr, idx) => {
    const lineWidth =
      typeof src.getLineWidth === 'function' ? src.getLineWidth(idx) : 0;
    const lineLeftOffset =
      typeof (src as any)._getLineLeftOffset === 'function'
        ? (src as any)._getLineLeftOffset(idx)
        : 0;
    const fullLineHeight =
      typeof src.getHeightOfLine === 'function'
        ? src.getHeightOfLine(idx)
        : (src.fontSize || 24) * (src.lineHeight || 1.16);
    const implFn = (src as any).getHeightOfLineImpl;
    const lineHeightImpl =
      typeof implFn === 'function'
        ? implFn.call(src, idx)
        : fullLineHeight / Math.max(0.01, src.lineHeight || 1.16);

    return {
      text: lineStr,
      lineWidth,
      lineLeftOffset,
      lineHeightImpl,
      fullLineHeight,
    };
  });

  const placements = computeTextLinePlacements({
    srcWidth: src.width || 0,
    srcHeight: src.height || 0,
    direction: src.direction || 'ltr',
    textAlign: src.textAlign || 'left',
    lines: lineMetrics,
  });

  const nonBlankPlacements = placements.filter((p) => !p.isBlank);
  if (nonBlankPlacements.length === 0) return null;

  const srcMatrix = src.calcTransformMatrix();
  const prevIdx = Math.max(0, canvas.getObjects().indexOf(src));
  const createdLines: fabric.IText[] = [];

  for (const placement of nonBlankPlacements) {
    const lineStyles = extractLineStyles(src, placement.index, placement.text.length);
    const lineObj = new fabric.IText(placement.text, {
      fontFamily: src.fontFamily,
      fontSize: src.fontSize,
      fontWeight: src.fontWeight,
      fontStyle: src.fontStyle,
      underline: src.underline,
      linethrough: src.linethrough,
      overline: src.overline,
      fill: src.fill,
      stroke: src.stroke,
      strokeWidth: src.strokeWidth,
      strokeUniform: src.strokeUniform,
      strokeDashArray: src.strokeDashArray ? [...src.strokeDashArray] : undefined,
      textAlign: src.textAlign,
      lineHeight: src.lineHeight,
      charSpacing: src.charSpacing,
      direction: src.direction,
      textBackgroundColor: src.textBackgroundColor,
      scaleX: src.scaleX,
      scaleY: src.scaleY,
      angle: src.angle,
      skewX: src.skewX,
      skewY: src.skewY,
      flipX: src.flipX,
      flipY: src.flipY,
      opacity: src.opacity,
      shadow: src.shadow,
      originX: src.originX,
      originY: src.originY,
      ...(lineStyles ? { styles: lineStyles as any } : {}),
    });

    disableObjectCaching(lineObj);
    lineObj.initDimensions();

    const worldAnchor = fabric.util.transformPoint(
      new fabric.Point(placement.localAnchorX, placement.localCenterY),
      srcMatrix
    );
    lineObj.setPositionByOrigin(worldAnchor, placement.anchorOriginX, 'center');
    lineObj.setCoords();

    ensureObjectId(lineObj, `Line ${createdLines.length + 1}`);
    if (options?.isPowerClipContent || (src as any).isPowerClipContent) {
      (lineObj as any).isPowerClipContent = true;
    }
    if ((src as any).isSymmetryPrimary) {
      (lineObj as any).isSymmetryPrimary = true;
    }
    createdLines.push(lineObj);
  }

  canvas.discardActiveObject();
  canvas.remove(src);
  canvas.insertAt(Math.min(prevIdx, canvas.getObjects().length), ...createdLines);

  if (createdLines.length === 1) {
    canvas.setActiveObject(createdLines[0]);
  } else {
    const sel = new fabric.ActiveSelection(createdLines, { canvas });
    canvas.setActiveObject(sel);
  }
  canvas.requestRenderAll();

  return createdLines;
}
