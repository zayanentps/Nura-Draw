import * as fabric from 'fabric';

export type TextScriptMode = 'normal' | 'numerator' | 'denominator';

export type TextScriptAction =
  | 'original'
  | 'numerator'
  | 'denominator'
  | 'remove_numerator'
  | 'remove_denominator'
  | 'remove_all';

export interface TextSelectionAnchor {
  /** Viewport X coordinate (fixed) of the bottom-center of the selected text range */
  x: number;
  /** Viewport Y coordinate (fixed) of the bottom edge of the selected text range */
  y: number;
  /** Approximate viewport width of the selected range */
  width: number;
}

/**
 * Resolves whether the given character range in a Fabric IText/Textbox
 * is currently formatted as a Numerator (superscript), Denominator (subscript), or Normal.
 */
export function getSelectionScriptMode(
  textObj: fabric.IText | fabric.Textbox,
  start: number,
  end: number
): TextScriptMode {
  const baseFontSize = Number(textObj.fontSize || 24);
  if (!Number.isFinite(baseFontSize) || baseFontSize <= 0) return 'normal';
  const safeStart = Math.max(0, Math.min(start, (textObj.text || '').length));
  const safeEnd = Math.max(safeStart, Math.min(end, (textObj.text || '').length));
  if (safeEnd <= safeStart) return 'normal';

  const styles = textObj.getSelectionStyles(safeStart, safeEnd) || [];
  let hasNum = false;
  let hasDen = false;
  for (const st of styles) {
    const dy = Number((st as any)?.deltaY || 0);
    if (dy < -baseFontSize * 0.08) hasNum = true;
    else if (dy > baseFontSize * 0.05) hasDen = true;
  }
  if (hasNum && !hasDen) return 'numerator';
  if (hasDen && !hasNum) return 'denominator';
  if (hasNum) return 'numerator';
  if (hasDen) return 'denominator';
  return 'normal';
}

/**
 * Checks whether the selected character range has any inline character style overrides.
 */
export function hasCharacterStyleOverrides(
  textObj: fabric.IText | fabric.Textbox,
  start: number,
  end: number
): boolean {
  const safeStart = Math.max(0, Math.min(start, (textObj.text || '').length));
  const safeEnd = Math.max(safeStart, Math.min(end, (textObj.text || '').length));
  if (safeEnd <= safeStart) return false;
  const styles = textObj.getSelectionStyles(safeStart, safeEnd) || [];
  const keys = ['deltaY', 'fontSize', 'fontWeight', 'fontStyle', 'underline', 'linethrough', 'overline'];
  return styles.some((st: any) => st && keys.some((k) => st[k] !== undefined));
}

function clearStyleKeysOnRange(
  textObj: fabric.IText | fabric.Textbox,
  start: number,
  end: number,
  keysToDelete: string[]
): void {
  if (!textObj.styles) return;
  for (let i = start; i < end; i++) {
    const loc = textObj.get2DCursorLocation(i, true);
    const lineStyles = (textObj.styles as any)[loc.lineIndex];
    if (!lineStyles) continue;
    const charStyle = lineStyles[loc.charIndex];
    if (!charStyle) continue;
    for (const k of keysToDelete) {
      delete charStyle[k];
    }
    if (Object.keys(charStyle).length === 0) {
      delete lineStyles[loc.charIndex];
    }
    if (Object.keys(lineStyles).length === 0) {
      delete (textObj.styles as any)[loc.lineIndex];
    }
  }
}

/**
 * Applies Numerator (superscript), Denominator (subscript), or Remove formatting cleanly
 * relative to the object's base fontSize (never compounds on repeated clicks).
 */
export function applyTextScriptAction(
  textObj: fabric.IText | fabric.Textbox,
  action: TextScriptAction,
  start?: number,
  end?: number
): boolean {
  if (action === 'original') return false;
  const fullLen = (textObj.text || '').length;
  if (fullLen === 0) return false;

  const hasExplicitRange =
    typeof start === 'number' && typeof end === 'number' && end > start;
  const s = hasExplicitRange ? Math.max(0, Math.min(start!, fullLen)) : 0;
  const e = hasExplicitRange ? Math.max(s, Math.min(end!, fullLen)) : fullLen;
  if (e <= s) return false;

  const baseFontSize = Number(textObj.fontSize || 24);
  const subFontSize = Math.round(baseFontSize * 0.6 * 100) / 100;

  if (action === 'numerator') {
    const dy = Math.round(-baseFontSize * 0.35 * 100) / 100;
    textObj.setSelectionStyles({ fontSize: subFontSize, deltaY: dy }, s, e);
  } else if (action === 'denominator') {
    const dy = Math.round(baseFontSize * 0.14 * 100) / 100;
    textObj.setSelectionStyles({ fontSize: subFontSize, deltaY: dy }, s, e);
  } else if (action === 'remove_numerator' || action === 'remove_denominator') {
    clearStyleKeysOnRange(textObj, s, e, ['deltaY', 'fontSize']);
  } else if (action === 'remove_all') {
    clearStyleKeysOnRange(textObj, s, e, [
      'deltaY',
      'fontSize',
      'fontWeight',
      'fontStyle',
      'underline',
      'linethrough',
      'overline',
    ]);
  }

  (textObj as any).dirty = true;
  (textObj as any).initDimensions?.();
  textObj.setCoords();

  if ((textObj as any).isEditing && hasExplicitRange) {
    textObj.selectionStart = s;
    textObj.selectionEnd = e;
    (textObj as any)._updateTextarea?.();
  }

  textObj.canvas?.requestRenderAll();
  return true;
}

/**
 * Computes the screen viewport coordinates (fixed) directly under the selected character range
 * so the blue OpenType formatting indicator arrow sits directly beneath the highlighted text.
 */
export function computeTextSelectionAnchor(
  canvas: fabric.Canvas,
  textObj: fabric.IText | fabric.Textbox,
  start: number,
  end: number
): TextSelectionAnchor | null {
  try {
    const upperEl = canvas.upperCanvasEl;
    if (!upperEl) return null;
    const rect = upperEl.getBoundingClientRect();
    const len = (textObj.text || '').length;
    if (len === 0) return null;

    const s = Math.max(0, Math.min(start, len));
    const e = Math.max(s, Math.min(end, len));
    if (e <= s) return null;

    const startLoc = textObj.get2DCursorLocation(s, true);
    const endLoc = textObj.get2DCursorLocation(Math.max(s, e - 1), true);
    const sameLine = startLoc.lineIndex === endLoc.lineIndex;

    const startB = (textObj as any)._getCursorBoundaries(s);
    const endB = (textObj as any)._getCursorBoundaries(sameLine ? e : s + 1);
    const lineHeight = Number((textObj as any).getHeightOfLine?.(startLoc.lineIndex) || textObj.fontSize || 24);

    // Account for flipX / flipY if set
    const flipX = textObj.flipX ? -1 : 1;
    const flipY = textObj.flipY ? -1 : 1;

    const leftX = (startB.left + startB.leftOffset) * flipX;
    const rightX = (endB.left + endB.leftOffset) * flipX;
    const midX = (leftX + rightX) / 2;
    const bottomY = (startB.top + startB.topOffset + lineHeight) * flipY;

    const vpt = canvas.viewportTransform || [1, 0, 0, 1, 0, 0];
    const objMat = textObj.calcTransformMatrix();
    const combinedMat = fabric.util.multiplyTransformMatrices(vpt as any, objMat);
    const screenPt = fabric.util.transformPoint(new fabric.Point(midX, bottomY), combinedMat);
    const screenLeft = fabric.util.transformPoint(new fabric.Point(leftX, bottomY), combinedMat);
    const screenRight = fabric.util.transformPoint(new fabric.Point(rightX, bottomY), combinedMat);

    return {
      x: rect.left + screenPt.x,
      y: rect.top + screenPt.y,
      width: Math.max(12, Math.abs(screenRight.x - screenLeft.x)),
    };
  } catch {
    return null;
  }
}
