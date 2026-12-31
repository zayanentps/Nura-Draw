import React, { useEffect, useRef, useState, useCallback } from 'react';
import * as fabric from 'fabric';
import {
  ToolType,
  PageConfig,
  PropertyState,
  CollaboratorUser,
  ThemeMode,
  SnapConfig,
  SnapGuideline,
  SnapMarker,
  CurveActionType,
  CurveEditState,
  ViewQualityMode,
  DimensionConfig,
  DimensionData,
  CropToolsConfig,
  CropActionType,
  CropRegion,
  ZoomPresetMode,
  SymmetryConfig,
  ParametricState,
  DimAnchorRef,
  DimensionalConstraint,
  ParamPickMode,
  SmartFillConfig,
  PendingImportItem,
  ImportPlacementSpec,
} from '../types';
import { getSymmetryAxisLines } from '../utils/symmetryEngine';
import {
  computeParametricOverlays,
  encodeDimAnchorRef,
  findObjectById,
  getObjectMetrics,
} from '../utils/parametricEngine';
import { smartFillAtPoint } from '../utils/smartFillEngine';
import {
  ensureObjectId,
  disableObjectCaching,
  getObjectLabel,
  createPolygonPoints,
  createStarPoints,
  createSpiralPath,
  createDimensionObject,
  createHVDimensionObject,
  createAngularDimensionObject,
  createCalloutObject,
  computeParallelDimensionGeometry,
  computeHVDimensionGeometry,
  findNearestObjectSegment,
  formatDimensionValue,
  createConnectorObject,
  getObjectAnchorCoords,
  resolveOriginAxes,
} from '../utils/canvasHelpers';
import { applyLiveDistortion, DEFAULT_DISTORT_PARAMS, type DistortParams } from '../utils/distortEngine';
import {
  DEFAULT_INTERACTIVE_FILL_CONFIG,
  applyInteractiveFillToTarget,
  computeInteractiveFillAngleDeg,
  extractInteractiveFillConfig,
  getInteractiveFillHandlesScene,
  sceneToInteractiveFillNorm,
  type InteractiveFillConfig,
} from '../utils/interactiveFillEngine';
import { reflowLinkedTextsForPath } from '../utils/fitTextToPath';
import { sliceObjectByLineSegment, cropObjectToRectTight } from '../utils/vectorSplit';
import { collectObjectsInLassoPolygon, LassoPoint } from '../utils/lassoSelection';
import {
  calculateObjectSnapping,
  collectCandidateOsnapPoints,
  extractObjectFeaturePoints,
  findAxisAlignedOsnapTarget,
  getObjectCenterlineCorners,
  findNearestOsnapPoint,
  applyPolarOrOrthoConstraint,
  isOrthoActive,
  projectPointWithOrthoAndOsnap,
  resolveDrawingPointWithOtrack,
  GrabbedPointInfo,
  PolarGuide,
  CalculatedSnapPoint,
} from '../utils/snappingEngine';
import {
  EditableCurveData,
  CurveNodeType,
  extractEditableCurveData,
  findClosestSegmentHit,
  moveCurveNodes,
  moveCurveHandle,
  dragCurveSegment,
  addNodeOnPath,
  deleteNodesFromPath,
  setSegmentsType,
  setNodesType,
  breakCurveAtNodes,
  joinCurveNodes,
  toggleCloseCurve,
  reverseCurveDirection,
  smoothPathCorners,
  extendOpenCurveToPoint,
  convertObjectToCurves,
  deleteSegmentFromPath,
  finalizePathMutation,
  sceneToPathCoord,
} from '../utils/curveEngine';
import {
  clearObjectRotationMode,
  EndpointControlCallbacks,
  syncObjectEndpointControls,
} from '../utils/lineEndpointControls';
import { socketService } from '../services/socketService';
import { TopRuler, LeftRuler } from './Rulers';
import { NuraContextMenu } from './NuraContextMenu';
import type { ShapeOperation } from '../utils/shapingEngine';
import {
  applyShadowToTarget,
  extractTargetShadowForUi,
  formatShadowRgba,
  getShadowMetrics,
  normalizeAngleDeg,
} from '../utils/shadowHelpers';
import {
  ContourDirection,
  DEFAULT_CONTOUR_PARAMS,
  applyContourParamsToTarget,
  extractTargetContourForUi,
  normalizeContourHex,
  resolveContourParent,
} from '../utils/contourHelpers';
import {
  BlendColorMode,
  DEFAULT_BLEND_PARAMS,
  applyBlendBetweenObjects,
  refreshBlendIfLinked,
  resolveBlendGroup,
} from '../utils/blendHelpers';
import {
  ExtrudeColorMode,
  ExtrudeType,
  DEFAULT_EXTRUDE_PARAMS,
  applyExtrudeParamsToTarget,
  computeExtrudeProjection,
  extractTargetExtrudeForUi,
  refreshExtrudeIfLinked,
  resolveExtrudeParent,
} from '../utils/extrudeHelpers';
import {
  EnvelopeCage,
  EnvelopeMode,
  EnvelopeNodeId,
  DEFAULT_ENVELOPE_MODE,
  applyEnvelopeCageToTarget,
  cloneEnvelopeCage,
  computeEnvelopeCageSvgPath,
  extractOrInitEnvelopeConfig,
  moveEnvelopeCageNode,
  refreshEnvelopeIfMoved,
} from '../utils/envelopeHelpers';
import {
  BlockShadowParams,
  DEFAULT_BLOCK_SHADOW_PARAMS,
  applyBlockShadowParamsToTarget,
  extractTargetBlockShadowForUi,
  refreshBlockShadowIfLinked,
  resolveBlockShadowParent,
} from '../utils/blockShadowHelpers';

const EYEDROPPER_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none"><path d="M19.5 4.5a2.12 2.12 0 0 1 0 3l-2.1 2.1 1.1 1.1-1.4 1.4-1.5-1.5-7.4 7.4c-.4.4-.9.7-1.4.8l-3 .7.7-3c.1-.5.4-1 .8-1.4l7.4-7.4-1.5-1.5 1.4-1.4 1.1 1.1 2.1-2.1a2.12 2.12 0 0 1 3 0Z" fill="#ffffff" stroke="#0f172a" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/><path d="M13.5 7.5 16.5 10.5" stroke="#0284c7" stroke-width="1.8" stroke-linecap="round"/></svg>`;
const EYEDROPPER_CURSOR = `url("data:image/svg+xml;utf8,${encodeURIComponent(EYEDROPPER_SVG)}") 2 21, crosshair`;

const HAIRLINE_THRESHOLD_PT = 0.25;
const HAIRLINE_SCREEN_PX = 1.0;

function clampHairlineCtxLineWidth(instance: any, ctx: CanvasRenderingContext2D, rawSw: any) {
  const sw = Number(rawSw);
  if (!Number.isFinite(sw) || sw <= 0) return;
  const dpr =
    typeof instance?.getCanvasRetinaScaling === 'function'
      ? Math.max(1, instance.getCanvasRetinaScaling())
      : 1;
  const m = ctx.getTransform();
  const sx = Math.hypot(m.a, m.b) / dpr;
  const sy = Math.hypot(m.c, m.d) / dpr;
  const screenScale = Math.max(0.0001, (sx + sy) / 2);
  const targetScreenPx = dpr >= 2 ? 0.9 : HAIRLINE_SCREEN_PX;

  if (sw <= HAIRLINE_THRESHOLD_PT) {
    // True vector hairline: constant ~1 screen px whether zoomed in (1600%) or zoomed out (5%)
    ctx.lineWidth = targetScreenPx / screenScale;
  } else if (sw * screenScale < 0.75) {
    // Prevent non-hairline thin outlines from disappearing on heavy zoom-out
    ctx.lineWidth = 0.75 / screenScale;
  }
}

function installHairlineRenderPatch() {
  const objProto = fabric.FabricObject.prototype as any;
  if (!objProto.__hairlineStrokePatched) {
    const origSetStrokeStyles = objProto._setStrokeStyles;
    if (typeof origSetStrokeStyles === 'function') {
      objProto._setStrokeStyles = function (ctx: CanvasRenderingContext2D, decl: any) {
        origSetStrokeStyles.call(this, ctx, decl);
        clampHairlineCtxLineWidth(this, ctx, decl?.strokeWidth);
      };
      objProto.__hairlineStrokePatched = true;
    }
  }
  const textProto = fabric.FabricText.prototype as any;
  if (!textProto.__hairlineStrokePatched) {
    const origTextSetStrokeStyles = textProto._setStrokeStyles;
    if (typeof origTextSetStrokeStyles === 'function') {
      textProto._setStrokeStyles = function (ctx: CanvasRenderingContext2D, decl: any) {
        const res = origTextSetStrokeStyles.call(this, ctx, decl);
        clampHairlineCtxLineWidth(this, ctx, decl?.strokeWidth);
        return res;
      };
      textProto.__hairlineStrokePatched = true;
    }
  }
  const brushProto = fabric.BaseBrush.prototype as any;
  if (!brushProto.__hairlineBrushPatched) {
    const origSetBrushStyles = brushProto._setBrushStyles;
    if (typeof origSetBrushStyles === 'function') {
      brushProto._setBrushStyles = function (ctx: CanvasRenderingContext2D) {
        origSetBrushStyles.call(this, ctx);
        const bw = Number(this.width);
        if (Number.isFinite(bw) && bw > 0 && bw <= HAIRLINE_THRESHOLD_PT) {
          const zoom = Math.max(0.01, this.canvas?.getZoom?.() || 1);
          const dpr =
            typeof this.canvas?.getRetinaScaling === 'function'
              ? Math.max(1, this.canvas.getRetinaScaling())
              : 1;
          const targetScreenPx = dpr >= 2 ? 0.9 : HAIRLINE_SCREEN_PX;
          ctx.lineWidth = targetScreenPx / zoom;
        }
      };
      brushProto.__hairlineBrushPatched = true;
    }
  }
}

function normalizeColorToHex(color: any): string | null {
  if (color === null || color === undefined || color === '' || color === 'none') {
    return null;
  }
  if (color === 'transparent') return 'transparent';
  if (typeof color === 'object' && Array.isArray((color as any).colorStops)) {
    const firstStop = (color as any).colorStops[0];
    return firstStop?.color ? normalizeColorToHex(firstStop.color) : null;
  }
  if (typeof color !== 'string') return null;
  const trimmed = color.trim();
  if (!trimmed || trimmed.toLowerCase() === 'none') return null;
  if (trimmed.toLowerCase() === 'transparent') return 'transparent';
  if (/^#[0-9a-f]{3}$/i.test(trimmed)) {
    const r = trimmed[1];
    const g = trimmed[2];
    const b = trimmed[3];
    return `#${r}${r}${g}${g}${b}${b}`.toLowerCase();
  }
  if (/^#[0-9a-f]{6}$/i.test(trimmed)) {
    return trimmed.toLowerCase();
  }
  if (/^#[0-9a-f]{8}$/i.test(trimmed)) {
    const alpha = parseInt(trimmed.slice(7, 9), 16);
    if (alpha === 0) return 'transparent';
    return trimmed.slice(0, 7).toLowerCase();
  }
  const rgbaMatch = trimmed.match(/^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)(?:\s*,\s*([\d.]+))?\s*\)$/i);
  if (rgbaMatch) {
    const a = rgbaMatch[4] !== undefined ? parseFloat(rgbaMatch[4]) : 1;
    if (a <= 0) return 'transparent';
    const toHex = (n: string) => Math.max(0, Math.min(255, parseInt(n, 10))).toString(16).padStart(2, '0');
    return `#${toHex(rgbaMatch[1])}${toHex(rgbaMatch[2])}${toHex(rgbaMatch[3])}`;
  }
  try {
    const ctx = document.createElement('canvas').getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#010203';
      ctx.fillStyle = trimmed;
      const computed = ctx.fillStyle;
      if (typeof computed === 'string' && /^#[0-9a-f]{6}$/i.test(computed)) {
        return computed.toLowerCase();
      }
    }
  } catch {
    // ignore invalid css color string
  }
  return trimmed.toLowerCase();
}

function sampleCanvasPixelHex(canvas: fabric.Canvas, evt?: MouseEvent): string | null {
  if (!evt) return null;
  try {
    const el = canvas.getElement();
    const ctx = el.getContext('2d', { willReadFrequently: true });
    if (!ctx) return null;
    const rect = el.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;
    const px = Math.floor(((evt.clientX - rect.left) * el.width) / rect.width);
    const py = Math.floor(((evt.clientY - rect.top) * el.height) / rect.height);
    if (px < 0 || py < 0 || px >= el.width || py >= el.height) return null;
    const data = ctx.getImageData(px, py, 1, 1).data;
    if (data[3] === 0) return null;
    const toHex = (v: number) => v.toString(16).padStart(2, '0');
    return `#${toHex(data[0])}${toHex(data[1])}${toHex(data[2])}`;
  } catch {
    return null;
  }
}

function resolveHitLeafObject(
  obj: fabric.FabricObject,
  scenePt: fabric.Point | null,
  subTarget?: fabric.FabricObject | null
): fabric.FabricObject {
  if (subTarget && subTarget !== obj) {
    return resolveHitLeafObject(subTarget, scenePt, null);
  }
  const anyObj = obj as any;
  if (anyObj.type === 'group' && typeof anyObj.getObjects === 'function') {
    const children: fabric.FabricObject[] = anyObj.getObjects();
    if (scenePt) {
      for (let i = children.length - 1; i >= 0; i--) {
        const child = children[i];
        if (child.visible === false) continue;
        if (typeof child.containsPoint === 'function' && child.containsPoint(scenePt)) {
          return resolveHitLeafObject(child, scenePt, null);
        }
        const br = typeof child.getBoundingRect === 'function' ? child.getBoundingRect() : null;
        if (
          br &&
          scenePt.x >= br.left &&
          scenePt.x <= br.left + br.width &&
          scenePt.y >= br.top &&
          scenePt.y <= br.top + br.height
        ) {
          return resolveHitLeafObject(child, scenePt, null);
        }
      }
    }
    for (let i = children.length - 1; i >= 0; i--) {
      const child = children[i];
      if (child.visible === false) continue;
      if (child.fill || child.stroke || child.type === 'group') {
        return resolveHitLeafObject(child, scenePt, null);
      }
    }
  }
  return obj;
}

function extractObjectColors(
  target: fabric.FabricObject,
  canvas: fabric.Canvas,
  evt?: MouseEvent,
  subTarget?: fabric.FabricObject | null
): { fill: string; stroke: string } {
  const scenePt = evt ? canvas.getScenePoint(evt) : null;
  const resolved = resolveHitLeafObject(target, scenePt, subTarget);
  let fill = normalizeColorToHex((resolved as any).fill);
  let stroke = normalizeColorToHex((resolved as any).stroke);

  if (resolved.type === 'image') {
    const pixel = sampleCanvasPixelHex(canvas, evt);
    if (pixel) {
      fill = pixel;
    }
  }

  if (!fill && target !== resolved) {
    fill = normalizeColorToHex((target as any).fill);
  }
  if (!stroke && target !== resolved) {
    stroke = normalizeColorToHex((target as any).stroke);
  }

  if (!fill) {
    const pixel = sampleCanvasPixelHex(canvas, evt);
    if (pixel && (!stroke || stroke === 'transparent')) {
      fill = pixel;
    }
  }

  return {
    fill: fill || 'transparent',
    stroke: stroke || 'transparent',
  };
}

function resolveEventTarget(
  canvas: fabric.Canvas,
  evt: Event | undefined,
  opt?: any
): fabric.FabricObject | null {
  if (opt?.target && typeof (opt.target as any).onSelect === 'function') {
    return opt.target as fabric.FabricObject;
  }
  if (!evt) return null;
  const found: any = canvas.findTarget(evt as any);
  if (found) {
    if (typeof found.onSelect === 'function') return found as fabric.FabricObject;
    if (found.target && typeof found.target.onSelect === 'function') {
      return found.target as fabric.FabricObject;
    }
  }
  if ('clientX' in evt && 'clientY' in evt) {
    const scenePt = canvas.getScenePoint(evt as MouseEvent);
    const viewportPt = scenePt.transform(canvas.viewportTransform);
    const objs = canvas.getObjects();
    for (let i = objs.length - 1; i >= 0; i--) {
      const obj = objs[i];
      if (obj.visible === false || (obj as any).excludeFromExport) continue;
      if ((obj as any).perPixelTargetFind && typeof (canvas as any).isTargetTransparent === 'function') {
        if (!canvas.isTargetTransparent(obj, viewportPt.x, viewportPt.y)) {
          return obj;
        }
        continue;
      }
      if (typeof obj.containsPoint === 'function' && obj.containsPoint(scenePt)) {
        return obj;
      }
      const br = typeof obj.getBoundingRect === 'function' ? obj.getBoundingRect() : null;
      if (
        br &&
        scenePt.x >= br.left &&
        scenePt.x <= br.left + br.width &&
        scenePt.y >= br.top &&
        scenePt.y <= br.top + br.height
      ) {
        return obj;
      }
    }
  }
  return null;
}

function findTopmostParametricObjectAtPoint(
  canvas: fabric.Canvas,
  pt: { x: number; y: number },
  tolScene: number
): fabric.FabricObject | null {
  const objs = canvas.getObjects();
  const fPt = new fabric.Point(pt.x, pt.y);
  for (let i = objs.length - 1; i >= 0; i--) {
    const obj = objs[i];
    if (
      obj.visible === false ||
      (obj as any).isGuideline ||
      (obj as any).isDimension ||
      (obj as any).excludeFromExport
    ) {
      continue;
    }
    if (obj.type === 'line') {
      const m = getObjectMetrics(obj);
      if (m.p1 && m.p2) {
        const vx = m.p2.x - m.p1.x;
        const vy = m.p2.y - m.p1.y;
        const lenSq = vx * vx + vy * vy;
        const t =
          lenSq > 1e-6
            ? Math.max(0, Math.min(1, ((pt.x - m.p1.x) * vx + (pt.y - m.p1.y) * vy) / lenSq))
            : 0;
        const projX = m.p1.x + t * vx;
        const projY = m.p1.y + t * vy;
        if (Math.hypot(pt.x - projX, pt.y - projY) <= tolScene) return obj;
      }
      continue;
    }
    if (typeof obj.containsPoint === 'function' && obj.containsPoint(fPt)) {
      return obj;
    }
    const br = typeof obj.getBoundingRect === 'function' ? obj.getBoundingRect() : null;
    if (
      br &&
      pt.x >= br.left - tolScene &&
      pt.x <= br.left + br.width + tolScene &&
      pt.y >= br.top - tolScene &&
      pt.y <= br.top + br.height + tolScene
    ) {
      return obj;
    }
  }
  return null;
}

function doesSegmentIntersectRect(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  rect: { left: number; top: number; width: number; height: number }
): boolean {
  const minX = rect.left;
  const maxX = rect.left + rect.width;
  const minY = rect.top;
  const maxY = rect.top + rect.height;

  const inside = (x: number, y: number) => x >= minX && x <= maxX && y >= minY && y <= maxY;
  if (inside(x1, y1) || inside(x2, y2)) return true;

  const segMinX = Math.min(x1, x2);
  const segMaxX = Math.max(x1, x2);
  const segMinY = Math.min(y1, y2);
  const segMaxY = Math.max(y1, y2);
  if (segMaxX < minX || segMinX > maxX || segMaxY < minY || segMinY > maxY) return false;

  const ccw = (ax: number, ay: number, bx: number, by: number, cx: number, cy: number) =>
    (cy - ay) * (bx - ax) > (by - ay) * (cx - ax);
  const segsHit = (ax: number, ay: number, bx: number, by: number, cx: number, cy: number, dx: number, dy: number) =>
    ccw(ax, ay, cx, cy, dx, dy) !== ccw(bx, by, cx, cy, dx, dy) &&
    ccw(ax, ay, bx, by, cx, cy) !== ccw(ax, ay, bx, by, dx, dy);

  return (
    segsHit(x1, y1, x2, y2, minX, minY, maxX, minY) ||
    segsHit(x1, y1, x2, y2, maxX, minY, maxX, maxY) ||
    segsHit(x1, y1, x2, y2, maxX, maxY, minX, maxY) ||
    segsHit(x1, y1, x2, y2, minX, maxY, minX, minY)
  );
}

// Real vector/raster half-plane splitting lives in ../utils/vectorSplit.ts

function buildSceneEraserShapes(
  pts: { x: number; y: number }[],
  halfWidth: number,
  nib: 'round' | 'square'
): fabric.FabricObject[] {
  const shapes: fabric.FabricObject[] = [];
  const r = Math.max(1, halfWidth);
  const addCap = (p: { x: number; y: number }) => {
    if (nib === 'square') {
      shapes.push(
        new fabric.Rect({
          left: p.x - r,
          top: p.y - r,
          width: r * 2,
          height: r * 2,
          originX: 'left',
          originY: 'top',
          fill: '#000000',
          strokeWidth: 0,
        })
      );
    } else {
      shapes.push(
        new fabric.Circle({
          left: p.x - r,
          top: p.y - r,
          radius: r,
          originX: 'left',
          originY: 'top',
          fill: '#000000',
          strokeWidth: 0,
        })
      );
    }
  };

  if (pts.length === 0) return shapes;
  addCap(pts[0]);

  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1];
    const b = pts[i];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const dist = Math.hypot(dx, dy);
    if (dist > 0.5) {
      const angDeg = (Math.atan2(dy, dx) * 180) / Math.PI;
      shapes.push(
        new fabric.Rect({
          left: (a.x + b.x) / 2,
          top: (a.y + b.y) / 2,
          width: dist,
          height: r * 2,
          angle: angDeg,
          originX: 'center',
          originY: 'center',
          fill: '#000000',
          strokeWidth: 0,
        })
      );
    }
    addCap(b);
  }
  return shapes;
}

async function applyEraserStrokeToObjects(
  canvas: fabric.Canvas,
  rawPts: { x: number; y: number }[],
  eraserSize: number,
  nib: 'round' | 'square'
): Promise<boolean> {
  if (rawPts.length === 0) return false;
  const pts: { x: number; y: number }[] = [rawPts[0]];
  for (let i = 1; i < rawPts.length; i++) {
    const prev = pts[pts.length - 1];
    if (Math.hypot(rawPts[i].x - prev.x, rawPts[i].y - prev.y) >= 2.5) {
      pts.push(rawPts[i]);
    }
  }
  const halfW = Math.max(1, eraserSize / 2);

  let sMinX = Infinity, sMinY = Infinity, sMaxX = -Infinity, sMaxY = -Infinity;
  for (const p of pts) {
    if (p.x - halfW < sMinX) sMinX = p.x - halfW;
    if (p.y - halfW < sMinY) sMinY = p.y - halfW;
    if (p.x + halfW > sMaxX) sMaxX = p.x + halfW;
    if (p.y + halfW > sMaxY) sMaxY = p.y + halfW;
  }

  const objects = [...canvas.getObjects()];
  let anyModified = false;

  for (const obj of objects) {
    if (obj.visible === false || (obj as any).excludeFromExport || (obj as any).isDimension) continue;
    const br = obj.getBoundingRect();
    const overlapsBBox =
      br.left <= sMaxX &&
      br.left + br.width >= sMinX &&
      br.top <= sMaxY &&
      br.top + br.height >= sMinY;
    if (!overlapsBBox) continue;

    // Verify at least one stroke point is within halfW of object bounding rect
    let touches = false;
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i];
      const b = i + 1 < pts.length ? pts[i + 1] : a;
      if (
        doesSegmentIntersectRect(a.x, a.y, b.x, b.y, {
          left: br.left - halfW,
          top: br.top - halfW,
          width: br.width + halfW * 2,
          height: br.height + halfW * 2,
        })
      ) {
        touches = true;
        break;
      }
    }
    if (!touches) continue;

    // If object is completely contained inside a single nib circle/square, remove it cleanly
    const objContainedInSinglePt =
      pts.length === 1 &&
      br.left >= pts[0].x - halfW &&
      br.left + br.width <= pts[0].x + halfW &&
      br.top >= pts[0].y - halfW &&
      br.top + br.height <= pts[0].y + halfW;

    if (objContainedInSinglePt) {
      canvas.remove(obj);
      anyModified = true;
      continue;
    }

    const maskShapes = buildSceneEraserShapes(pts, halfW, nib);
    if (maskShapes.length === 0) continue;
    const maskGroup = new fabric.Group(maskShapes, {
      inverted: true,
      fill: '#000000',
      strokeWidth: 0,
    });
    (maskGroup as any).isEraserMask = true;

    let targetObj = obj;
    if (obj.clipPath) {
      const stackIdx = canvas.getObjects().indexOf(obj);
      const objLabel = getObjectLabel(obj);
      canvas.remove(obj);
      const wrapper = new fabric.Group([obj], { subTargetCheck: true });
      disableObjectCaching(wrapper);
      ensureObjectId(wrapper, objLabel);
      if (stackIdx >= 0) canvas.insertAt(stackIdx, wrapper);
      else canvas.add(wrapper);
      targetObj = wrapper;
    }

    targetObj.setCoords();
    fabric.util.sendObjectToPlane(maskGroup, undefined, targetObj.calcTransformMatrix());
    maskGroup.inverted = true;
    targetObj.set('clipPath', maskGroup);
    targetObj.set({ dirty: true, perPixelTargetFind: true });
    anyModified = true;
  }

  return anyModified;
}

function buildPolylineOrBezierPathD(
  nodes: { x: number; y: number; inX?: number; inY?: number; outX?: number; outY?: number }[],
  closed: boolean
): string {
  if (nodes.length === 0) return '';
  let d = `M ${nodes[0].x} ${nodes[0].y}`;
  for (let i = 1; i < nodes.length; i++) {
    const p = nodes[i - 1];
    const q = nodes[i];
    if (p.outX !== undefined || q.inX !== undefined) {
      d += ` C ${p.outX ?? p.x} ${p.outY ?? p.y} ${q.inX ?? q.x} ${q.inY ?? q.y} ${q.x} ${q.y}`;
    } else {
      d += ` L ${q.x} ${q.y}`;
    }
  }
  if (closed && nodes.length >= 2) {
    const lastN = nodes[nodes.length - 1];
    const firstN = nodes[0];
    if (lastN.outX !== undefined || firstN.inX !== undefined) {
      d += ` C ${lastN.outX ?? lastN.x} ${lastN.outY ?? lastN.y} ${firstN.inX ?? firstN.x} ${firstN.inY ?? firstN.y} ${firstN.x} ${firstN.y}`;
    }
    d += ' Z';
  }
  return d;
}

function buildBSplinePathD(
  nodes: { x: number; y: number }[],
  closed: boolean
): string {
  if (nodes.length === 0) return '';
  if (nodes.length === 1) return `M ${nodes[0].x} ${nodes[0].y}`;
  if (nodes.length === 2) return `M ${nodes[0].x} ${nodes[0].y} L ${nodes[1].x} ${nodes[1].y}`;
  const mid = (a: { x: number; y: number }, b: { x: number; y: number }) => ({
    x: (a.x + b.x) / 2,
    y: (a.y + b.y) / 2,
  });
  if (closed) {
    const m0 = mid(nodes[nodes.length - 1], nodes[0]);
    let d = `M ${m0.x} ${m0.y}`;
    for (let i = 0; i < nodes.length; i++) {
      const p = nodes[i];
      const next = nodes[(i + 1) % nodes.length];
      const m = mid(p, next);
      d += ` Q ${p.x} ${p.y} ${m.x} ${m.y}`;
    }
    return d + ' Z';
  }
  const mFirst = mid(nodes[0], nodes[1]);
  let d = `M ${nodes[0].x} ${nodes[0].y} L ${mFirst.x} ${mFirst.y}`;
  for (let i = 1; i < nodes.length - 1; i++) {
    const mNext = mid(nodes[i], nodes[i + 1]);
    d += ` Q ${nodes[i].x} ${nodes[i].y} ${mNext.x} ${mNext.y}`;
  }
  const last = nodes[nodes.length - 1];
  d += ` L ${last.x} ${last.y}`;
  return d;
}

interface OpenPathEndpointSnap {
  x: number;
  y: number;
  pathObj: fabric.Path | null;
  lineObj?: fabric.Line | null;
  endRole: 'start' | 'end';
  otherEnd: { x: number; y: number } | null;
  label: string;
}

function getPathSubpathEndpoints(pathObj: fabric.Path): {
  start: { x: number; y: number };
  end: { x: number; y: number };
  isClosed: boolean;
} | null {
  const cmds = pathObj.path as any[][];
  if (!Array.isArray(cmds) || cmds.length < 2) return null;
  const offset = pathObj.pathOffset || { x: 0, y: 0 };
  const matrix = pathObj.calcTransformMatrix();
  const toWorld = (px: number, py: number) =>
    fabric.util.transformPoint(new fabric.Point(px - offset.x, py - offset.y), matrix);

  let startLocal: { x: number; y: number } | null = null;
  let endLocal: { x: number; y: number } | null = null;
  let hasZ = false;

  for (const cmd of cmds) {
    const op = String(cmd[0]).toUpperCase();
    if (op === 'M' && cmd.length >= 3) {
      startLocal = { x: Number(cmd[1]), y: Number(cmd[2]) };
      endLocal = { ...startLocal };
      hasZ = false;
    } else if (op === 'L' && cmd.length >= 3) {
      endLocal = { x: Number(cmd[1]), y: Number(cmd[2]) };
    } else if (op === 'Q' && cmd.length >= 5) {
      endLocal = { x: Number(cmd[3]), y: Number(cmd[4]) };
    } else if (op === 'C' && cmd.length >= 7) {
      endLocal = { x: Number(cmd[5]), y: Number(cmd[6]) };
    } else if (op === 'Z') {
      hasZ = true;
    }
  }

  if (!startLocal || !endLocal) return null;
  const wStart = toWorld(startLocal.x, startLocal.y);
  const wEnd = toWorld(endLocal.x, endLocal.y);
  const isClosed = hasZ || Math.hypot(wStart.x - wEnd.x, wStart.y - wEnd.y) < 0.75;
  return {
    start: { x: wStart.x, y: wStart.y },
    end: { x: wEnd.x, y: wEnd.y },
    isClosed,
  };
}

function findNearestFreehandEndpoint(
  x: number,
  y: number,
  objects: fabric.FabricObject[],
  tol: number
): OpenPathEndpointSnap | null {
  let best: { snap: OpenPathEndpointSnap; dist: number } | null = null;

  for (const obj of objects) {
    if (!obj || obj.visible === false || (obj as any).isGuideline || (obj as any).isDimension) continue;

    if (obj.type === 'path') {
      const pObj = obj as fabric.Path;
      const ends = getPathSubpathEndpoints(pObj);
      if (!ends || ends.isClosed) continue;
      const dStart = Math.hypot(ends.start.x - x, ends.start.y - y);
      if (dStart <= tol && (!best || dStart < best.dist)) {
        best = {
          dist: dStart,
          snap: {
            x: ends.start.x,
            y: ends.start.y,
            pathObj: pObj,
            endRole: 'start',
            otherEnd: ends.end,
            label: 'Endpoint',
          },
        };
      }
      const dEnd = Math.hypot(ends.end.x - x, ends.end.y - y);
      if (dEnd <= tol && (!best || dEnd < best.dist)) {
        best = {
          dist: dEnd,
          snap: {
            x: ends.end.x,
            y: ends.end.y,
            pathObj: pObj,
            endRole: 'end',
            otherEnd: ends.start,
            label: 'Endpoint',
          },
        };
      }
    } else if (obj.type === 'line') {
      const lp = (obj as fabric.Line).calcLinePoints();
      const matrix = obj.calcTransformMatrix();
      const p1 = fabric.util.transformPoint(new fabric.Point(lp.x1, lp.y1), matrix);
      const p2 = fabric.util.transformPoint(new fabric.Point(lp.x2, lp.y2), matrix);
      const d1 = Math.hypot(p1.x - x, p1.y - y);
      if (d1 <= tol && (!best || d1 < best.dist)) {
        best = {
          dist: d1,
          snap: {
            x: p1.x,
            y: p1.y,
            pathObj: null,
            lineObj: obj as fabric.Line,
            endRole: 'start',
            otherEnd: { x: p2.x, y: p2.y },
            label: 'Endpoint',
          },
        };
      }
      const d2 = Math.hypot(p2.x - x, p2.y - y);
      if (d2 <= tol && (!best || d2 < best.dist)) {
        best = {
          dist: d2,
          snap: {
            x: p2.x,
            y: p2.y,
            pathObj: null,
            lineObj: obj as fabric.Line,
            endRole: 'end',
            otherEnd: { x: p1.x, y: p1.y },
            label: 'Endpoint',
          },
        };
      }
    }
  }

  return best ? best.snap : null;
}

function perpDistanceToSegment(
  p: { x: number; y: number },
  a: { x: number; y: number },
  b: { x: number; y: number }
): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lenSq = dx * dx + dy * dy;
  if (lenSq < 1e-9) return Math.hypot(p.x - a.x, p.y - a.y);
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / lenSq));
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}

function simplifyPointsRDP(
  pts: { x: number; y: number }[],
  epsilon: number
): { x: number; y: number }[] {
  if (pts.length <= 2) return pts.map((p) => ({ ...p }));
  let maxDist = 0;
  let splitIdx = 0;
  const first = pts[0];
  const last = pts[pts.length - 1];
  for (let i = 1; i < pts.length - 1; i++) {
    const d = perpDistanceToSegment(pts[i], first, last);
    if (d > maxDist) {
      maxDist = d;
      splitIdx = i;
    }
  }
  if (maxDist > epsilon) {
    const left = simplifyPointsRDP(pts.slice(0, splitIdx + 1), epsilon);
    const right = simplifyPointsRDP(pts.slice(splitIdx), epsilon);
    return [...left.slice(0, -1), ...right];
  }
  return [{ ...first }, { ...last }];
}

function clampHandleVector(
  hx: number,
  hy: number,
  segLen: number
): { x: number; y: number } {
  const hLen = Math.hypot(hx, hy);
  const maxLen = segLen * 0.42;
  if (hLen > maxLen && hLen > 1e-6) {
    const scale = maxLen / hLen;
    return { x: hx * scale, y: hy * scale };
  }
  return { x: hx, y: hy };
}

function buildFreehandCubicCommands(
  pts: { x: number; y: number }[],
  closed: boolean
): any[][] {
  const n = pts.length;
  if (n === 0) return [];
  if (n === 1) return [['M', pts[0].x, pts[0].y]];
  if (n === 2) {
    const cmds: any[][] = [
      ['M', pts[0].x, pts[0].y],
      ['L', pts[1].x, pts[1].y],
    ];
    if (closed) cmds.push(['Z']);
    return cmds;
  }

  const cmds: any[][] = [['M', pts[0].x, pts[0].y]];
  const segCount = closed ? n : n - 1;

  for (let i = 0; i < segCount; i++) {
    const p0 = closed ? pts[(i - 1 + n) % n] : pts[Math.max(0, i - 1)];
    const p1 = pts[i];
    const p2 = closed ? pts[(i + 1) % n] : pts[i + 1];
    const p3 = closed ? pts[(i + 2) % n] : pts[Math.min(n - 1, i + 2)];

    const segLen = Math.hypot(p2.x - p1.x, p2.y - p1.y);
    const h1 = clampHandleVector((p2.x - p0.x) / 6, (p2.y - p0.y) / 6, segLen);
    const h2 = clampHandleVector((p3.x - p1.x) / 6, (p3.y - p1.y) / 6, segLen);

    cmds.push([
      'C',
      Number((p1.x + h1.x).toFixed(2)),
      Number((p1.y + h1.y).toFixed(2)),
      Number((p2.x - h2.x).toFixed(2)),
      Number((p2.y - h2.y).toFixed(2)),
      Number(p2.x.toFixed(2)),
      Number(p2.y.toFixed(2)),
    ]);
  }

  if (closed) {
    cmds.push(['Z']);
  }
  return cmds;
}

function commandsToSvgD(cmds: any[][]): string {
  return cmds.map((c) => c.join(' ')).join(' ');
}

function renderGuidelineRotateControl(
  ctx: CanvasRenderingContext2D,
  left: number,
  top: number,
  _styleOverride: any,
  fabricObject: fabric.FabricObject
) {
  const angleRad = (((fabricObject.angle || 0) * Math.PI) / 180);
  const offsetDist = 26;
  const pivotX = left - offsetDist * Math.sin(angleRad);
  const pivotY = top + offsetDist * Math.cos(angleRad);

  ctx.save();
  // Stem connecting pivot dot on guideline to rotation handle
  ctx.strokeStyle = '#e81123';
  ctx.lineWidth = 1.25;
  ctx.setLineDash([]);
  ctx.beginPath();
  ctx.moveTo(pivotX, pivotY);
  ctx.lineTo(left, top);
  ctx.stroke();

  // Center pivot ring on guideline
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = '#e81123';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(pivotX, pivotY, 3.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Rotation knob circle at handle tip
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = '#e81123';
  ctx.lineWidth = 1.75;
  ctx.beginPath();
  ctx.arc(left, top, 5.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Inner curved arrow dot
  ctx.beginPath();
  ctx.arc(left, top, 2.3, -Math.PI * 0.8, Math.PI * 0.55);
  ctx.strokeStyle = '#e81123';
  ctx.lineWidth = 1.3;
  ctx.stroke();
  ctx.restore();
}

function configureGuidelineObject(obj: fabric.FabricObject, isSelected: boolean) {
  const isLocked = !!(obj as any).isLocked;
  (obj as any).isGuideline = true;
  (obj as any).excludeFromExport = true;
  obj.set({
    fill: 'transparent',
    stroke: isSelected ? '#e81123' : '#0078d7',
    strokeUniform: true,
    hasBorders: false,
    hasControls: !isLocked,
    lockMovementX: isLocked,
    lockMovementY: isLocked,
    lockScalingX: true,
    lockScalingY: true,
    padding: 6,
    perPixelTargetFind: false,
    objectCaching: false,
    noScaleCache: true,
  });
  obj.controls = {
    mtr: new fabric.Control({
      x: 0,
      y: -0.5,
      offsetY: -26,
      actionHandler: fabric.controlsUtils.rotationWithSnapping,
      cursorStyleHandler: fabric.controlsUtils.rotationStyleHandler,
      actionName: 'rotate',
      withConnection: false,
      sizeX: 16,
      sizeY: 16,
      touchSizeX: 22,
      touchSizeY: 22,
      render: renderGuidelineRotateControl,
    }),
  };
}

function syncGuidelineSelectionColors(canvas: fabric.Canvas) {
  const active = canvas.getActiveObject();
  const selectedSet = new Set<fabric.FabricObject>();
  if (active) {
    if (active.type === 'activeselection' && typeof (active as any).getObjects === 'function') {
      for (const child of (active as any).getObjects()) {
        selectedSet.add(child);
      }
    } else {
      selectedSet.add(active);
    }
  }
  let changed = false;
  for (const obj of canvas.getObjects()) {
    if ((obj as any).isGuideline) {
      const isSelected = selectedSet.has(obj);
      const targetColor = isSelected ? '#e81123' : '#0078d7';
      if (obj.stroke !== targetColor || !obj.controls?.mtr) {
        configureGuidelineObject(obj, isSelected);
        obj.dirty = true;
        changed = true;
      }
    }
  }
  if (changed) {
    canvas.requestRenderAll();
  }
}

function keepGuidelinesOnTop(canvas: fabric.Canvas) {
  const objs = canvas.getObjects();
  let seenGuideline = false;
  let needsReorder = false;
  for (const o of objs) {
    if ((o as any).isGuideline) {
      seenGuideline = true;
    } else if (seenGuideline) {
      needsReorder = true;
      break;
    }
  }
  if (!needsReorder) return;
  const guides = objs.filter((o) => (o as any).isGuideline);
  for (const g of guides) {
    canvas.bringObjectToFront(g);
  }
}

const DEFAULT_SNAP_CONFIG: SnapConfig = {
  enabled: true,
  snapToGrid: false,
  snapToObjects: true,
  snapToPage: true,
  gridSize: 20,
  snapThreshold: 14,
};

const DEFAULT_CROP_TOOLS_CONFIG: CropToolsConfig = {
  eraserSize: 18,
  eraserNib: 'round',
  knifeAutoGap: false,
  cropRegion: null,
};

const EMPTY_SNAP_LINES: SnapGuideline[] = [];
const EMPTY_SNAP_MARKERS: SnapMarker[] = [];

function areSnapLinesEqual(a: SnapGuideline[], b: SnapGuideline[]): boolean {
  if (a === b) return true;
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (a[i].id !== b[i].id || a[i].type !== b[i].type || a[i].pos !== b[i].pos || a[i].label !== b[i].label) {
      return false;
    }
  }
  return true;
}

function areSnapMarkersEqual(a: SnapMarker[], b: SnapMarker[]): boolean {
  if (a === b) return true;
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (a[i].id !== b[i].id || a[i].x !== b[i].x || a[i].y !== b[i].y || a[i].type !== b[i].type) {
      return false;
    }
  }
  return true;
}

interface NuraCanvasProps {
  activeTool: ToolType;
  onSelectTool: (tool: ToolType) => void;
  pageConfig: PageConfig;
  properties: PropertyState;
  onUpdateProperties: (props: Partial<PropertyState>) => void;
  onSampleColors?: (fill: string, stroke: string) => void;
  onSelectionChange: (obj: fabric.FabricObject | null) => void;
  zoomLevel: number;
  onZoomChange: (zoom: number) => void;
  showGrid: boolean;
  showRulers: boolean;
  onRegisterCanvas: (canvas: fabric.Canvas) => void;
  collaborators: CollaboratorUser[];
  currentUser: CollaboratorUser;
  onCursorMove: (pos: { x: number; y: number }) => void;
  currentFill: string;
  currentStroke: string;
  workspaceBg?: string;
  onOpenPageSetup?: () => void;
  theme?: ThemeMode;
  snapConfig?: SnapConfig;
  powerClipPicking?: boolean;
  onPickPowerClipContainer?: (container: fabric.FabricObject) => void;
  fitTextPicking?: boolean;
  onPickFitTextPath?: (pathTarget: fabric.FabricObject) => void;
  onPowerClipEdit?: (target: fabric.FabricObject) => void;
  onPowerClipFinish?: () => void;
  isPowerClipEditing?: boolean;
  isGroupEditing?: boolean;
  onGroupEditEnter?: (target: fabric.FabricObject, subTarget?: fabric.FabricObject | null) => void;
  onGroupEditFinish?: () => void;
  onGroup?: () => void;
  onUngroup?: () => void;
  onUngroupAll?: () => void;
  // History & Clipboard actions
  onUndo?: () => void;
  onRedo?: () => void;
  onRepeat?: () => void;
  canUndo?: boolean;
  canRedo?: boolean;
  canRepeat?: boolean;
  repeatLabel?: string;
  canPaste?: boolean;
  onCanvasModified?: () => void;
  // Context Menu Action callbacks
  onCut?: () => void;
  onCopy?: () => void;
  onPaste?: () => void;
  onDelete?: () => void;
  onDuplicate?: () => void;
  onBringForward?: () => void;
  onSendBackward?: () => void;
  onBringToFront?: () => void;
  onSendToBack?: () => void;
  onPowerClipPlace?: () => void;
  onPowerClipExtract?: () => void;
  onConvertToCurves?: () => void;
  onBringIntoFocus?: () => void;
  onBreakApart?: () => void;
  onShapeOperation?: (op: ShapeOperation) => void;
  onToggleHide?: () => void;
  onToggleLock?: () => void;
  onOpenProperties?: () => void;
  onAlignToPixelGrid?: () => void;
  onCreateSymmetry?: () => void;
  onEditSymmetry?: (target?: any) => void;
  onFinishSymmetry?: () => void;
  onRemoveSymmetry?: () => void;
  onBreakSymmetryLink?: () => void;
  symmetryEditingConfig?: SymmetryConfig | null;
  onUpdateSymmetryConfig?: (cfg: Partial<SymmetryConfig>) => void;
  onCreateSymbol?: () => void;
  onAddTo3DTray?: () => void;
  // Curve editing state & action registration
  onCurveStateChange?: (state: CurveEditState) => void;
  onRegisterCurveActionHandler?: (handler: (action: CurveActionType) => void) => void;
  onRegisterCurveNudgeHandler?: (handler: (dx: number, dy: number) => boolean) => void;
  // Crop / Knife / Virtual Segment Delete / Eraser state & actions
  cropToolsConfig?: CropToolsConfig;
  onUpdateCropToolsConfig?: (cfg: Partial<CropToolsConfig>) => void;
  onRegisterCropActionHandler?: (handler: (action: CropActionType) => void) => void;
  onRegisterZoomModeHandler?: (handler: (mode: ZoomPresetMode) => void) => void;
  // View menu display states
  viewQualityMode?: ViewQualityMode;
  proofColors?: boolean;
  simulateOverprints?: boolean;
  rasterizeComplexEffects?: boolean;
  showBaselineGrid?: boolean;
  showPrintableArea?: boolean;
  showGuidelines?: boolean;
  showAlignmentGuides?: boolean;
  showDynamicGuides?: boolean;
  showDocNavigator?: boolean;
  showScrollbars?: boolean;
  onObjectsCountChange?: (count: number) => void;
  dimensionConfig?: DimensionConfig;
  parametricState?: ParametricState;
  paramPickMode?: ParamPickMode;
  onChangeParamPickMode?: (mode: ParamPickMode) => void;
  onCreateDimConstraintFromPoints?: (
    kind: 'horizontal' | 'vertical' | 'aligned',
    a1: DimAnchorRef,
    a2: DimAnchorRef,
    placePt: { x: number; y: number }
  ) => DimensionalConstraint | null;
  onEditDimConstraint?: (dimId: string, newExpression: string) => void;
  onDeleteDimConstraint?: (dimId: string) => void;
  onDeleteGeomConstraint?: (geomId: string) => void;
  onOpenParametersManager?: () => void;
  smartFillConfig?: SmartFillConfig;
  onNotifyToast?: (msg: string) => void;
  objectOrigin?: number;
  pendingImport?: PendingImportItem | null;
  onPlacePendingImport?: (spec: ImportPlacementSpec) => void;
  onCancelPendingImport?: () => void;
  onImportDroppedFile?: (file: File) => void;
  interactiveFillConfig?: InteractiveFillConfig;
  onInteractiveFillChange?: (cfg: InteractiveFillConfig) => void;
}

export const NuraCanvas: React.FC<NuraCanvasProps> = ({
  activeTool,
  onSelectTool,
  pageConfig,
  properties,
  onUpdateProperties,
  onSampleColors,
  onSelectionChange,
  zoomLevel,
  onZoomChange,
  showGrid,
  showRulers,
  onRegisterCanvas,
  collaborators,
  currentUser,
  onCursorMove,
  currentFill,
  currentStroke,
  workspaceBg = '#060A12',
  onOpenPageSetup,
  theme = 'light',
  snapConfig = DEFAULT_SNAP_CONFIG,
  powerClipPicking = false,
  onPickPowerClipContainer,
  fitTextPicking = false,
  onPickFitTextPath,
  onPowerClipEdit,
  onPowerClipFinish,
  isPowerClipEditing = false,
  isGroupEditing = false,
  onGroupEditEnter,
  onGroupEditFinish,
  onGroup,
  onUngroup,
  onUngroupAll,
  onUndo,
  onRedo,
  onRepeat,
  canUndo = false,
  canRedo = false,
  canRepeat = false,
  repeatLabel = 'Repeat',
  canPaste = false,
  onCanvasModified,
  onCut,
  onCopy,
  onPaste,
  onDelete,
  onDuplicate,
  onBringForward,
  onSendBackward,
  onBringToFront,
  onSendToBack,
  onPowerClipPlace,
  onPowerClipExtract,
  onConvertToCurves,
  onBringIntoFocus,
  onBreakApart,
  onShapeOperation,
  onToggleHide,
  onToggleLock,
  onOpenProperties,
  onAlignToPixelGrid,
  onCreateSymmetry,
  onEditSymmetry,
  onFinishSymmetry,
  onRemoveSymmetry,
  onBreakSymmetryLink,
  symmetryEditingConfig = null,
  onUpdateSymmetryConfig,
  onCreateSymbol,
  onAddTo3DTray,
  onCurveStateChange,
  onRegisterCurveActionHandler,
  onRegisterCurveNudgeHandler,
  cropToolsConfig = DEFAULT_CROP_TOOLS_CONFIG,
  onUpdateCropToolsConfig,
  onRegisterCropActionHandler,
  onRegisterZoomModeHandler,
  viewQualityMode = 'enhanced',
  proofColors = false,
  simulateOverprints = false,
  rasterizeComplexEffects = false,
  showBaselineGrid = false,
  showPrintableArea = false,
  showGuidelines = true,
  showAlignmentGuides = true,
  showDynamicGuides = true,
  showDocNavigator = true,
  showScrollbars = true,
  onObjectsCountChange,
  dimensionConfig,
  parametricState,
  paramPickMode = 'auto',
  onChangeParamPickMode,
  onCreateDimConstraintFromPoints,
  onEditDimConstraint,
  onDeleteDimConstraint,
  onDeleteGeomConstraint,
  onOpenParametersManager,
  smartFillConfig,
  onNotifyToast,
  objectOrigin = 4,
  pendingImport = null,
  onPlacePendingImport,
  onCancelPendingImport,
  onImportDroppedFile,
  interactiveFillConfig,
  onInteractiveFillChange,
}) => {
  const paramPickModeRef = useRef<ParamPickMode>(paramPickMode);
  paramPickModeRef.current = paramPickMode;
  const onCreateDimConstraintFromPointsRef = useRef(onCreateDimConstraintFromPoints);
  onCreateDimConstraintFromPointsRef.current = onCreateDimConstraintFromPoints;
  const objectOriginRef = useRef<number>(objectOrigin);
  objectOriginRef.current = objectOrigin;
  const pendingImportRef = useRef<PendingImportItem | null>(pendingImport);
  pendingImportRef.current = pendingImport;
  const onPlacePendingImportRef = useRef(onPlacePendingImport);
  onPlacePendingImportRef.current = onPlacePendingImport;
  const onCancelPendingImportRef = useRef(onCancelPendingImport);
  onCancelPendingImportRef.current = onCancelPendingImport;
  const onImportDroppedFileRef = useRef(onImportDroppedFile);
  onImportDroppedFileRef.current = onImportDroppedFile;
  const containerRef = useRef<HTMLDivElement | null>(null);
  const deskRef = useRef<HTMLDivElement | null>(null);
  const canvasElementRef = useRef<HTMLCanvasElement | null>(null);
  const fabricRef = useRef<fabric.Canvas | null>(null);

  // Right-click context menu state
  const [contextMenuPos, setContextMenuPos] = useState<{ x: number; y: number } | null>(null);

  // Pan & Viewport state
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 60, y: 40 });
  const [docNavOpen, setDocNavOpen] = useState<boolean>(false);
  const [docNavPreviewUrl, setDocNavPreviewUrl] = useState<string>('');
  const [cursorPos, setCursorPos] = useState<{ x: number; y: number }>({ x: 0, y: 0 });

  // Active magnetic snapping guidelines, AutoCAD OSNAP markers, Polar guide & CAD HUD
  const [activeSnapLines, setActiveSnapLines] = useState<SnapGuideline[]>([]);
  const [activeSnapMarkers, setActiveSnapMarkers] = useState<SnapMarker[]>([]);
  const [hoverSnapMarker, setHoverSnapMarker] = useState<SnapMarker | null>(null);
  const [activePolarGuide, setActivePolarGuide] = useState<PolarGuide | null>(null);
  const [selectionTrackingVector, setSelectionTrackingVector] = useState<{
    origin: { x: number; y: number };
    target: { x: number; y: number };
    hideAngle?: boolean;
  } | null>(null);
  const [cadHud, setCadHud] = useState<{ x: number; y: number; text: string; swatches?: [string, string] } | null>(null);
  const updateActiveSnapLines = useCallback((next: SnapGuideline[]) => {
    const normalized = next.length === 0 ? EMPTY_SNAP_LINES : next;
    setActiveSnapLines((prev) => (areSnapLinesEqual(prev, normalized) ? prev : normalized));
  }, []);
  const updateActiveSnapMarkers = useCallback((next: SnapMarker[]) => {
    const normalized = next.length === 0 ? EMPTY_SNAP_MARKERS : next;
    setActiveSnapMarkers((prev) => (areSnapMarkersEqual(prev, normalized) ? prev : normalized));
  }, []);
  const updateSelectionTrackingVector = useCallback(
    (next: { origin: { x: number; y: number }; target: { x: number; y: number }; hideAngle?: boolean } | null) => {
      setSelectionTrackingVector((prev) => {
        if (!next) return prev ? null : prev;
        if (
          prev &&
          prev.origin.x === next.origin.x &&
          prev.origin.y === next.origin.y &&
          prev.target.x === next.target.x &&
          prev.target.y === next.target.y &&
          Boolean(prev.hideAngle) === Boolean(next.hideAngle)
        ) {
          return prev;
        }
        return next;
      });
    },
    []
  );
  const updateCadHud = useCallback(
    (next: { x: number; y: number; text: string; swatches?: [string, string] } | null) => {
      setCadHud((prev) => {
        if (!next) return prev ? null : prev;
        if (
          prev &&
          prev.x === next.x &&
          prev.y === next.y &&
          prev.text === next.text &&
          prev.swatches?.[0] === next.swatches?.[0] &&
          prev.swatches?.[1] === next.swatches?.[1]
        ) {
          return prev;
        }
        return next;
      });
    },
    []
  );
  const [guideDragPreview, setGuideDragPreview] = useState<{
    orientation: 'horizontal' | 'vertical';
    sceneX: number;
    sceneY: number;
    isInsideDesk: boolean;
  } | null>(null);
  const [bezierRubberBand, setBezierRubberBand] = useState<{ x1: number; y1: number; x2: number; y2: number } | null>(null);
  const line2pStartRef = useRef<{ x: number; y: number } | null>(null);
  const line2pChainRef = useRef<{
    points: { x: number; y: number }[];
    previewObj: fabric.FabricObject | null;
    downClient: { x: number; y: number } | null;
    dragMoved: boolean;
    lastClickSameSpot: boolean;
  } | null>(null);
  const prevToolModeRef = useRef<{
    tool: ToolType;
    powerClipPicking: boolean;
    fitTextPicking: boolean;
    hasPendingImport: boolean;
  } | null>(null);
  const [line2pPreview, setLine2pPreview] = useState<{ x1: number; y1: number; x2: number; y2: number } | null>(null);
  const [paramOverlayTick, setParamOverlayTick] = useState(0);
  const [editingDim, setEditingDim] = useState<{ id: string; name: string; expr: string; x: number; y: number } | null>(null);
  const parametricStateRef = useRef<ParametricState | undefined>(parametricState);
  parametricStateRef.current = parametricState;
  const showGuidelinesRef = useRef<boolean>(showGuidelines);
  showGuidelinesRef.current = showGuidelines;

  const viewQualityModeRef = useRef<ViewQualityMode>(viewQualityMode);
  viewQualityModeRef.current = viewQualityMode;
  const simulateOverprintsRef = useRef<boolean>(simulateOverprints);
  simulateOverprintsRef.current = simulateOverprints;
  const rasterizeEffectsRef = useRef<boolean>(rasterizeComplexEffects);
  rasterizeEffectsRef.current = rasterizeComplexEffects;
  const snapConfigRef = useRef<SnapConfig>(snapConfig);
  snapConfigRef.current = snapConfig;
  const pageConfigRef = useRef<PageConfig>(pageConfig);
  pageConfigRef.current = pageConfig;
  const dimensionConfigRef = useRef<DimensionConfig | undefined>(dimensionConfig);
  dimensionConfigRef.current = dimensionConfig;
  const zoomLevelRef = useRef<number>(zoomLevel);
  zoomLevelRef.current = zoomLevel;
  const panRef = useRef<{ x: number; y: number }>(pan);
  panRef.current = pan;
  const onZoomChangeRef = useRef(onZoomChange);
  onZoomChangeRef.current = onZoomChange;
  const activeToolRef = useRef<ToolType>(activeTool);
  activeToolRef.current = activeTool;
  const smartFillConfigRef = useRef<SmartFillConfig | undefined>(smartFillConfig);
  smartFillConfigRef.current = smartFillConfig;
  const onNotifyToastRef = useRef(onNotifyToast);
  onNotifyToastRef.current = onNotifyToast;
  const onUpdatePropertiesRef = useRef(onUpdateProperties);
  onUpdatePropertiesRef.current = onUpdateProperties;
  const onCursorMoveRef = useRef(onCursorMove);
  onCursorMoveRef.current = onCursorMove;
  const currentFillRef = useRef<string>(currentFill);
  currentFillRef.current = currentFill;
  const currentStrokeRef = useRef<string>(currentStroke);
  currentStrokeRef.current = currentStroke;
  const propertiesRef = useRef<PropertyState>(properties);
  propertiesRef.current = properties;
  const themeRef = useRef<ThemeMode>(theme);
  themeRef.current = theme;
  const shiftKeyRef = useRef<boolean>(false);

  const endpointCallbacksRef = useRef<EndpointControlCallbacks>({
    getSnapConfig: () => snapConfigRef.current,
    getPageConfig: () => pageConfigRef.current,
    getZoomLevel: () => zoomLevelRef.current,
    getShiftKey: () => shiftKeyRef.current,
    onEndpointDrag: ({ target, anchor, point, polarGuide, snapMarkers, snapLines, hudText }) => {
      setActivePolarGuide(polarGuide);
      updateSelectionTrackingVector({ origin: anchor, target: point });
      updateActiveSnapMarkers(snapMarkers);
      updateActiveSnapLines(snapLines || EMPTY_SNAP_LINES);
      updateCadHud({ x: point.x, y: point.y, text: hudText });
      const anchorPt = getObjectAnchorCoords(target, objectOriginRef.current);
      onUpdatePropertiesRef.current?.({
        x: anchorPt.x,
        y: anchorPt.y,
        width: (target.width || 0) * (target.scaleX || 1),
        height: (target.height || 0) * (target.scaleY || 1),
        angle: target.angle || 0,
      });
    },
    onEndpointDragEnd: (target) => {
      setActivePolarGuide((prev) => (prev ? null : prev));
      updateSelectionTrackingVector(null);
      updateActiveSnapMarkers(EMPTY_SNAP_MARKERS);
      updateActiveSnapLines(EMPTY_SNAP_LINES);
      updateCadHud(null);
      syncObjectEndpointControls(target, endpointCallbacksRef.current);
    },
  });

  // Real-time loop prevention flag
  const isRemoteUpdateRef = useRef<boolean>(false);

  // Drawing in progress state
  const isDrawingShapeRef = useRef<boolean>(false);
  const shapeStartRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const lastDrawnPointRef = useRef<{ x: number; y: number } | null>(null);
  const activeTempShapeRef = useRef<fabric.FabricObject | null>(null);

  // Multi-step Dimension tools (Parallel, H/V, Segment, Angular Dimension & 3-Point Callout) + Point-Picked Parameter + Live SVG Preview
  const dimStepRef = useRef<{
    tool: 'dimension' | 'hv_dimension' | 'segment_dimension';
    p1: { x: number; y: number };
    p2?: { x: number; y: number };
    phase: 'p2' | 'place';
    isDraggingP1P2?: boolean;
  } | null>(null);
  const paramPickStepRef = useRef<{
    a1: DimAnchorRef;
    p1: { x: number; y: number };
    a2?: DimAnchorRef;
    p2?: { x: number; y: number };
    phase: 'p2' | 'place';
    isDraggingP1P2?: boolean;
  } | null>(null);
  const angularStepRef = useRef<{ vertex: { x: number; y: number }; p1?: { x: number; y: number } } | null>(null);
  const calloutStepRef = useRef<{ p1: { x: number; y: number }; p2?: { x: number; y: number } } | null>(null);
  const [dimOverlay, setDimOverlay] = useState<
    | {
        kind: 'linear_preview';
        tool: 'dimension' | 'hv_dimension' | 'segment_dimension' | 'param_pick';
        phase: 'p2' | 'place';
        p1: { x: number; y: number };
        p2: { x: number; y: number };
        cursor: { x: number; y: number };
        pickMode?: ParamPickMode;
      }
    | { kind: 'angular'; vx: number; vy: number; p1?: { x: number; y: number }; cursor: { x: number; y: number } }
    | { kind: 'segment'; x1: number; y1: number; x2: number; y2: number; label: string }
    | { kind: 'callout'; p1: { x: number; y: number }; p2?: { x: number; y: number }; cursor: { x: number; y: number } }
    | null
  >(null);

  // Bezier, Pen, B-Spline & Polyline multi-node drawing state
  const bezierNodesRef = useRef<{ x: number; y: number; inX?: number; inY?: number; outX?: number; outY?: number }[]>([]);
  const isDraggingBezierHandleRef = useRef<boolean>(false);
  const bezierPreviewRef = useRef<fabric.FabricObject | null>(null);
  const bezierLastClickSameSpotRef = useRef<boolean>(false);
  const [bezierPenPreview, setBezierPenPreview] = useState<{
    nodes: { x: number; y: number; inX?: number; inY?: number; outX?: number; outY?: number }[];
    cursorPt: { x: number; y: number } | null;
    closeHighlight: boolean;
  } | null>(null);

  // Freehand interactive vector stroke with endpoint snapping & loop closing
  const freehandDrawRef = useRef<{
    points: { x: number; y: number }[];
    totalLen: number;
    closeToStart: boolean;
    closeExistingPath: boolean;
    snappedEndPt: { x: number; y: number } | null;
    startSnap: OpenPathEndpointSnap | null;
    endSnap: OpenPathEndpointSnap | null;
  } | null>(null);
  const [freehandPreview, setFreehandPreview] = useState<{
    points: { x: number; y: number }[];
    closeToStart: boolean;
    closeExistingPath: boolean;
    snapTarget: { x: number; y: number; label: string } | null;
  } | null>(null);

  // 3-Point Curve state & live SVG overlay
  const curve3pStepRef = useRef<{ p1: { x: number; y: number }; p2?: { x: number; y: number }; phase: 'chord' | 'apex' } | null>(null);
  const [curve3pOverlay, setCurve3pOverlay] = useState<{
    p1: { x: number; y: number };
    p2: { x: number; y: number };
    apex: { x: number; y: number } | null;
  } | null>(null);

  // Crop / Knife / Eraser interactive state & live SVG overlays
  const cropToolsConfigRef = useRef<CropToolsConfig>(cropToolsConfig);
  cropToolsConfigRef.current = cropToolsConfig;
  const cropDragRef = useRef<
    | { mode: 'create'; startX: number; startY: number; rawStartX: number; rawStartY: number; hadRegionBefore: boolean }
    | { mode: 'move'; startX: number; startY: number; orig: CropRegion }
    | { mode: 'handle'; handle: string; startX: number; startY: number; orig: CropRegion }
    | null
  >(null);
  const [cropDraftRect, setCropDraftRect] = useState<CropRegion | null>(null);
  const cropSelectedTargetsRef = useRef<fabric.FabricObject[]>([]);
  const knifeStartRef = useRef<{ x: number; y: number } | null>(null);
  const [knifePreviewLine, setKnifePreviewLine] = useState<{ x1: number; y1: number; x2: number; y2: number } | null>(null);
  const eraserTrailRef = useRef<{ x: number; y: number }[] | null>(null);
  const [eraserTrailPreview, setEraserTrailPreview] = useState<{ x: number; y: number }[] | null>(null);
  const [eraserCursorPt, setEraserCursorPt] = useState<{ x: number; y: number } | null>(null);

  // Interactive Transparency Tool temporary floating percentage box below target object
  interface TransparencyPopupState {
    target: fabric.FabricObject;
    label: string;
    initialOpacity: number;
    transparencyPct: number;
  }
  const [transparencyPopup, setTransparencyPopup] = useState<TransparencyPopupState | null>(null);
  const transparencyPopupRef = useRef<TransparencyPopupState | null>(null);
  transparencyPopupRef.current = transparencyPopup;

  const setTargetOpacityLive = useCallback(
    (target: fabric.FabricObject, opacityVal: number) => {
      const clampedOp = Math.max(0, Math.min(1, Number(opacityVal.toFixed(3))));
      if (target.type === 'activeselection') {
        (target as fabric.ActiveSelection).forEachObject((child) => {
          child.set('opacity', clampedOp);
        });
      }
      target.set('opacity', clampedOp);
      onUpdateProperties({ opacity: clampedOp });
      fabricRef.current?.requestRenderAll();
    },
    [onUpdateProperties]
  );

  const openTransparencyPopupForTarget = useCallback(
    (target: fabric.FabricObject) => {
      const canvas = fabricRef.current;
      if (!canvas) return;
      const curOp = Math.max(0, Math.min(1, target.opacity ?? 1));
      const pct = Math.round((1 - curOp) * 100);
      const label = target.type === 'activeselection' ? 'Multiple Objects' : getObjectLabel(target);
      target.set({
        selectable: false,
        hasControls: false,
        hasBorders: true,
      });
      canvas.setActiveObject(target);
      onSelectionChange(target);
      onUpdateProperties({ opacity: curOp });
      canvas.requestRenderAll();
      setTransparencyPopup({
        target,
        label,
        initialOpacity: curOp,
        transparencyPct: pct,
      });
    },
    [onSelectionChange, onUpdateProperties]
  );

  const applyTransparencyPercentage = useCallback(
    (pct: number) => {
      const cur = transparencyPopupRef.current;
      if (!cur) return;
      const clampedPct = Math.max(0, Math.min(100, Math.round(pct)));
      const newOp = Number((1 - clampedPct / 100).toFixed(3));
      setTargetOpacityLive(cur.target, newOp);
      setTransparencyPopup((prev) =>
        prev ? { ...prev, transparencyPct: clampedPct } : null
      );
    },
    [setTargetOpacityLive]
  );

  const commitAndCloseTransparencyPopup = useCallback(
    (switchToPick: boolean = false) => {
      const cur = transparencyPopupRef.current;
      if (!cur) return;
      const canvas = fabricRef.current;
      const finalOp = Math.max(0, Math.min(1, cur.target.opacity ?? 1));
      if (canvas && Math.abs(finalOp - cur.initialOpacity) > 0.001) {
        onCanvasModified?.();
        socketService.sendCanvasUpdate(canvas.toJSON(), 'modify');
      }
      setTransparencyPopup(null);
      if (switchToPick) {
        onSelectTool('pick');
      }
    },
    [onCanvasModified, onSelectTool]
  );

  const cancelTransparencyPopup = useCallback(() => {
    const cur = transparencyPopupRef.current;
    if (!cur) return;
    setTargetOpacityLive(cur.target, cur.initialOpacity);
    setTransparencyPopup(null);
  }, [setTargetOpacityLive]);

  // Interactive Drop Shadow Tool state & drag vector handle
  interface ShadowOverlayState {
    target: fabric.FabricObject;
    cx: number;
    cy: number;
    offsetX: number;
    offsetY: number;
    blur: number;
    transparency: number;
    colorHex: string;
    hasShadow: boolean;
  }
  const [shadowOverlay, setShadowOverlay] = useState<ShadowOverlayState | null>(null);
  const shadowOverlayRef = useRef<ShadowOverlayState | null>(null);
  shadowOverlayRef.current = shadowOverlay;
  const shadowDragRef = useRef<{
    mode: 'from_object' | 'tip' | 'opacity';
    target: fabric.FabricObject;
    cx: number;
    cy: number;
    startPt: { x: number; y: number };
    blur: number;
    transparency: number;
    colorHex: string;
    didDrag: boolean;
  } | null>(null);

  const syncShadowOverlay = useCallback((target: fabric.FabricObject | null) => {
    if (!target || (target as any).isGuideline || (target as any).isDimension) {
      setShadowOverlay(null);
      return;
    }
    const c = target.getCenterPoint ? target.getCenterPoint() : { x: target.left || 0, y: target.top || 0 };
    const m = getShadowMetrics(extractTargetShadowForUi(target), {
      color: propertiesRef.current.shadowColor,
      blur: propertiesRef.current.shadowBlur,
      offsetX: propertiesRef.current.shadowOffsetX,
      offsetY: propertiesRef.current.shadowOffsetY,
    });
    setShadowOverlay({
      target,
      cx: c.x,
      cy: c.y,
      offsetX: m.offsetX,
      offsetY: m.offsetY,
      blur: m.blur,
      transparency: m.transparency,
      colorHex: m.colorHex,
      hasShadow: m.hasShadow,
    });
  }, []);

  useEffect(() => {
    if (activeTool !== 'shadow') return;
    const target = shadowOverlayRef.current?.target || fabricRef.current?.getActiveObject() || null;
    if (target && !(target as any).isGuideline && !(target as any).isDimension) {
      syncShadowOverlay(target);
    }
  }, [
    activeTool,
    properties.shadowColor,
    properties.shadowBlur,
    properties.shadowOffsetX,
    properties.shadowOffsetY,
    syncShadowOverlay,
  ]);

  // Interactive Contour live overlay & drag state
  interface ContourOverlayState {
    target: fabric.FabricObject;
    anchorX: number;
    anchorY: number;
    tipX: number;
    tipY: number;
    direction: ContourDirection;
    steps: number;
    offsetPx: number;
    outlineColor: string;
    fillColor: string;
    hasContour: boolean;
  }
  const [contourOverlay, setContourOverlay] = useState<ContourOverlayState | null>(null);
  const contourOverlayRef = useRef<ContourOverlayState | null>(null);
  contourOverlayRef.current = contourOverlay;
  const contourDragRef = useRef<{
    mode: 'from_object' | 'tip' | 'steps';
    target: fabric.FabricObject;
    cx: number;
    cy: number;
    halfW: number;
    halfH: number;
    anchorX: number;
    anchorY: number;
    startPt: { x: number; y: number };
    direction: ContourDirection;
    steps: number;
    offsetPx: number;
    outlineColor: string;
    fillColor: string;
    didDrag: boolean;
  } | null>(null);

  const syncContourOverlay = useCallback((target: fabric.FabricObject | null) => {
    const canvas = fabricRef.current;
    if (!target || !canvas || (target as any).isGuideline || (target as any).isDimension) {
      setContourOverlay(null);
      return;
    }
    const actual = resolveContourParent(canvas, target) || target;
    const c = actual.getCenterPoint ? actual.getCenterPoint() : { x: actual.left || 0, y: actual.top || 0 };
    const halfW = Math.max(8, (actual.getScaledWidth ? actual.getScaledWidth() : 40) / 2);
    const { hasContour, params } = extractTargetContourForUi(canvas, actual);
    const anchorX = c.x + halfW;
    const anchorY = c.y;
    let tipX = anchorX;
    if (hasContour) {
      if (params.direction === 'outside') {
        tipX = anchorX + params.steps * params.offsetPx;
      } else if (params.direction === 'center') {
        tipX = anchorX - Math.max(4, halfW - 4);
      } else {
        tipX = anchorX - Math.min(Math.max(4, halfW - 4), params.steps * params.offsetPx);
      }
    }
    setContourOverlay({
      target: actual,
      anchorX,
      anchorY,
      tipX,
      tipY: anchorY,
      direction: params.direction,
      steps: params.steps,
      offsetPx: params.offsetPx,
      outlineColor: params.outlineColor,
      fillColor: params.fillColor,
      hasContour,
    });
  }, []);

  useEffect(() => {
    if (activeTool !== 'contour') return;
    const canvas = fabricRef.current;
    const target = contourOverlayRef.current?.target || canvas?.getActiveObject() || null;
    if (target && !(target as any).isGuideline && !(target as any).isDimension) {
      syncContourOverlay(target);
    }
  }, [
    activeTool,
    properties.contourDirection,
    properties.contourSteps,
    properties.contourOffset,
    properties.contourOutlineColor,
    properties.contourFillColor,
    syncContourOverlay,
  ]);

  // Interactive Blend live overlay & drag state
  type BlendOverlayState =
    | {
        mode: 'picking';
        source: fabric.FabricObject;
        hoverTarget: fabric.FabricObject | null;
        startX: number;
        startY: number;
        endX: number;
        endY: number;
      }
    | {
        mode: 'linked';
        blendId: string;
        source: fabric.FabricObject;
        target: fabric.FabricObject;
        startX: number;
        startY: number;
        endX: number;
        endY: number;
        steps: number;
        colorMode: BlendColorMode;
        accelObject: number;
        accelColor: number;
      };
  const [blendOverlay, setBlendOverlay] = useState<BlendOverlayState | null>(null);
  const blendOverlayRef = useRef<BlendOverlayState | null>(null);
  blendOverlayRef.current = blendOverlay;
  const blendDragRef = useRef<{
    mode: 'pick_end' | 'steps';
    source: fabric.FabricObject;
    target?: fabric.FabricObject;
    blendId?: string;
    startPt: { x: number; y: number };
    hoverTarget: fabric.FabricObject | null;
    startX: number;
    startY: number;
    endX: number;
    endY: number;
    steps: number;
    colorMode: BlendColorMode;
    accelObject: number;
    accelColor: number;
    didDrag: boolean;
  } | null>(null);

  const syncBlendOverlay = useCallback((obj: fabric.FabricObject | null) => {
    const canvas = fabricRef.current;
    if (!canvas || !obj) {
      setBlendOverlay(null);
      return;
    }
    const resolved = resolveBlendGroup(canvas, obj);
    if (!resolved) {
      setBlendOverlay(null);
      return;
    }
    const cA = resolved.source.getCenterPoint();
    const cB = resolved.target.getCenterPoint();
    setBlendOverlay({
      mode: 'linked',
      blendId: resolved.blendId,
      source: resolved.source,
      target: resolved.target,
      startX: cA.x,
      startY: cA.y,
      endX: cB.x,
      endY: cB.y,
      steps: resolved.params.steps,
      colorMode: resolved.params.colorMode,
      accelObject: resolved.params.accelObject,
      accelColor: resolved.params.accelColor,
    });
  }, []);

  useEffect(() => {
    if (activeTool !== 'blend') return;
    const canvas = fabricRef.current;
    const cur =
      (blendOverlayRef.current?.mode === 'linked' ? blendOverlayRef.current.source : null) ||
      canvas?.getActiveObject() ||
      null;
    if (cur && !(cur as any).isGuideline && !(cur as any).isDimension) {
      syncBlendOverlay(cur);
    }
  }, [
    activeTool,
    properties.blendSteps,
    properties.blendColorMode,
    properties.blendAccelObject,
    properties.blendAccelColor,
    syncBlendOverlay,
  ]);

  // Interactive Extrude 3D live overlay & drag state
  interface ExtrudeOverlayState {
    target: fabric.FabricObject;
    cx: number;
    cy: number;
    vpX: number;
    vpY: number;
    extrudeType: ExtrudeType;
    offsetX: number;
    offsetY: number;
    depth: number;
    colorMode: ExtrudeColorMode;
    solidColor: string;
    shadeColor: string;
    lightIntensity: number;
    showOutline: boolean;
    hasExtrude: boolean;
  }
  const [extrudeOverlay, setExtrudeOverlay] = useState<ExtrudeOverlayState | null>(null);
  const extrudeOverlayRef = useRef<ExtrudeOverlayState | null>(null);
  extrudeOverlayRef.current = extrudeOverlay;
  const extrudeDragRef = useRef<{
    mode: 'from_object' | 'vp' | 'depth';
    target: fabric.FabricObject;
    cx: number;
    cy: number;
    startPt: { x: number; y: number };
    extrudeType: ExtrudeType;
    offsetX: number;
    offsetY: number;
    depth: number;
    colorMode: ExtrudeColorMode;
    solidColor: string;
    shadeColor: string;
    lightIntensity: number;
    showOutline: boolean;
    didDrag: boolean;
  } | null>(null);

  const syncExtrudeOverlay = useCallback((obj: fabric.FabricObject | null) => {
    const canvas = fabricRef.current;
    if (!canvas || !obj || (obj as any).isGuideline || (obj as any).isDimension) {
      setExtrudeOverlay(null);
      return;
    }
    const actual = resolveExtrudeParent(canvas, obj) || obj;
    const c = actual.getCenterPoint ? actual.getCenterPoint() : { x: actual.left || 0, y: actual.top || 0 };
    const { hasExtrude, params } = extractTargetExtrudeForUi(canvas, actual);
    const proj = computeExtrudeProjection(c, params);
    setExtrudeOverlay({
      target: actual,
      cx: c.x,
      cy: c.y,
      vpX: hasExtrude ? proj.handleTip.x : c.x,
      vpY: hasExtrude ? proj.handleTip.y : c.y,
      extrudeType: params.extrudeType,
      offsetX: params.offsetX,
      offsetY: params.offsetY,
      depth: params.depth,
      colorMode: params.colorMode,
      solidColor: params.solidColor,
      shadeColor: params.shadeColor,
      lightIntensity: params.lightIntensity,
      showOutline: params.showOutline,
      hasExtrude,
    });
  }, []);

  useEffect(() => {
    if (activeTool !== 'extrude') return;
    const canvas = fabricRef.current;
    const cur = extrudeOverlayRef.current?.target || canvas?.getActiveObject() || null;
    if (cur && !(cur as any).isGuideline && !(cur as any).isDimension) {
      syncExtrudeOverlay(cur);
    }
  }, [
    activeTool,
    properties.extrudeType,
    properties.extrudeDepth,
    properties.extrudeOffsetX,
    properties.extrudeOffsetY,
    properties.extrudeColorMode,
    properties.extrudeColor,
    properties.extrudeShadeColor,
    properties.extrudeLight,
    syncExtrudeOverlay,
  ]);

  interface EnvelopeOverlayState {
    target: fabric.FabricObject;
    cage: EnvelopeCage;
    mode: EnvelopeMode;
    activeNode: EnvelopeNodeId;
    hasEnvelope: boolean;
  }
  const [envelopeOverlay, setEnvelopeOverlay] = useState<EnvelopeOverlayState | null>(null);
  const envelopeOverlayRef = useRef<EnvelopeOverlayState | null>(null);
  envelopeOverlayRef.current = envelopeOverlay;
  const envelopeDragRef = useRef<{
    nodeId: EnvelopeNodeId;
    target: fabric.FabricObject;
    baseCage: EnvelopeCage;
    cage: EnvelopeCage;
    mode: EnvelopeMode;
    startPt: { x: number; y: number };
    didDrag: boolean;
  } | null>(null);
  const swirlDragRef = useRef<{
    target: fabric.FabricObject;
    center: { x: number; y: number };
    lastAngle: number;
    accumulatedRad: number;
    baseParams: DistortParams;
    startPt: { x: number; y: number };
    didOrbit: boolean;
    lastAppliedDeg: number;
    sourceTool: 'envelope' | 'distort';
  } | null>(null);
  const [swirlOverlay, setSwirlOverlay] = useState<{
    center: { x: number; y: number };
    cursor: { x: number; y: number };
    radius: number;
    rounds: number;
    clockwise: boolean;
  } | null>(null);

  const [interactiveFillOverlay, setInteractiveFillOverlay] = useState<{
    target: fabric.FabricObject;
    config: InteractiveFillConfig;
    activeHandle: 'start' | 'end' | 'mid' | null;
  } | null>(null);
  const interactiveFillOverlayRef = useRef(interactiveFillOverlay);
  interactiveFillOverlayRef.current = interactiveFillOverlay;
  const interactiveFillDragRef = useRef<{
    target: fabric.FabricObject;
    handle: 'start' | 'end' | 'mid' | 'draw';
    config: InteractiveFillConfig;
    startPt: { x: number; y: number };
    didDrag: boolean;
  } | null>(null);

  useEffect(() => {
    if (activeTool !== 'gradient') {
      interactiveFillDragRef.current = null;
      setInteractiveFillOverlay(null);
      return;
    }
    const canvas = fabricRef.current;
    const obj = interactiveFillOverlayRef.current?.target || canvas?.getActiveObject() || null;
    if (obj && !(obj as any).isGuideline && !(obj as any).isDimension && obj.type !== 'activeselection') {
      const cfg = extractInteractiveFillConfig(obj, interactiveFillConfig?.startColor || currentFill || '#00a651');
      setInteractiveFillOverlay({
        target: obj,
        config: cfg,
        activeHandle: null,
      });
    }
  }, [activeTool, interactiveFillConfig, currentFill]);

  const syncEnvelopeOverlay = useCallback((obj: fabric.FabricObject | null) => {
    const canvas = fabricRef.current;
    if (!canvas || !obj || (obj as any).isGuideline || (obj as any).isDimension || obj.type === 'activeselection') {
      setEnvelopeOverlay(null);
      return;
    }
    const cfg = extractOrInitEnvelopeConfig(obj);
    setEnvelopeOverlay({
      target: obj,
      cage: cfg.cage,
      mode: cfg.mode,
      activeNode: cfg.activeNode || 'bl',
      hasEnvelope: !!(obj as any).envelopeConfig,
    });
  }, []);

  useEffect(() => {
    if (activeTool !== 'envelope') return;
    const canvas = fabricRef.current;
    const cur = envelopeOverlayRef.current?.target || canvas?.getActiveObject() || null;
    if (cur && !(cur as any).isGuideline && !(cur as any).isDimension && cur.type !== 'activeselection') {
      syncEnvelopeOverlay(cur);
    }
  }, [activeTool, properties.envelopeMode, syncEnvelopeOverlay]);

  interface BlockShadowOverlayState {
    target: fabric.FabricObject;
    cx: number;
    cy: number;
    offsetX: number;
    offsetY: number;
    color: string;
    simplify: boolean;
    removeHoles: boolean;
    fromOutline: boolean;
    expandEnabled: boolean;
    expandPx: number;
    overprint: boolean;
    hasBlockShadow: boolean;
  }
  const [blockShadowOverlay, setBlockShadowOverlay] = useState<BlockShadowOverlayState | null>(null);
  const blockShadowOverlayRef = useRef<BlockShadowOverlayState | null>(null);
  blockShadowOverlayRef.current = blockShadowOverlay;
  const blockShadowDragRef = useRef<{
    mode: 'from_object' | 'tip';
    target: fabric.FabricObject;
    cx: number;
    cy: number;
    startPt: { x: number; y: number };
    params: BlockShadowParams;
    didDrag: boolean;
  } | null>(null);

  const syncBlockShadowOverlay = useCallback((obj: fabric.FabricObject | null) => {
    const canvas = fabricRef.current;
    if (!canvas || !obj || (obj as any).isGuideline || (obj as any).isDimension || obj.type === 'activeselection') {
      setBlockShadowOverlay(null);
      return;
    }
    const actual = resolveBlockShadowParent(canvas, obj) || obj;
    const c = actual.getCenterPoint ? actual.getCenterPoint() : { x: actual.left || 0, y: actual.top || 0 };
    const { hasBlockShadow, params } = extractTargetBlockShadowForUi(canvas, actual);
    setBlockShadowOverlay({
      target: actual,
      cx: c.x,
      cy: c.y,
      offsetX: hasBlockShadow ? params.offsetX : 0,
      offsetY: hasBlockShadow ? params.offsetY : 0,
      color: params.color,
      simplify: params.simplify,
      removeHoles: params.removeHoles,
      fromOutline: params.fromOutline,
      expandEnabled: params.expandEnabled,
      expandPx: params.expandPx,
      overprint: params.overprint,
      hasBlockShadow,
    });
  }, []);

  useEffect(() => {
    if (activeTool !== 'block_shadow') return;
    const canvas = fabricRef.current;
    const cur = blockShadowOverlayRef.current?.target || canvas?.getActiveObject() || null;
    if (cur && !(cur as any).isGuideline && !(cur as any).isDimension && cur.type !== 'activeselection') {
      syncBlockShadowOverlay(cur);
    }
  }, [
    activeTool,
    properties.blockShadowOffsetX,
    properties.blockShadowOffsetY,
    properties.blockShadowColor,
    properties.blockShadowSimplify,
    properties.blockShadowRemoveHoles,
    properties.blockShadowFromOutline,
    properties.blockShadowExpandEnabled,
    properties.blockShadowExpandPx,
    properties.blockShadowOverprint,
    syncBlockShadowOverlay,
  ]);

  // Panning with hand or middle mouse
  const isPanningRef = useRef<boolean>(false);
  const lastPanPosRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });

  // Grabbed point & drag origin for AutoCAD base-point move + Polar/Ortho tracking
  const grabbedPointRef = useRef<GrabbedPointInfo | null>(null);
  const dragOriginRef = useRef<{ left: number; top: number; baseX: number; baseY: number } | null>(null);

  // NuraDraw Shape Tool (F10) Curve Node / Handle / Segment Editing Refs & Overlay State
  const activeCurvePathRef = useRef<fabric.Path | null>(null);
  const curveDataRef = useRef<EditableCurveData | null>(null);
  const selectedNodeIndicesRef = useRef<number[]>([]);
  const activeSegmentRef = useRef<{ cmdIndex: number; t: number } | null>(null);
  const addNodeModeRef = useRef<boolean>(false);
  const curveDragRef = useRef<
    | null
    | {
        mode: 'node';
        lastX: number;
        lastY: number;
        startX: number;
        startY: number;
        origNodeX: number;
        origNodeY: number;
        primaryCmdIndex: number;
        didMutate: boolean;
      }
    | { mode: 'handle'; nodeCmdIndex: number; which: 'cp1' | 'cp2'; didMutate: boolean }
    | { mode: 'segment'; cmdIndex: number; t: number; didMutate: boolean }
    | { mode: 'marquee'; startX: number; startY: number; clickedTarget: fabric.FabricObject | null }
  >(null);

  const [curveOverlay, setCurveOverlay] = useState<{
    data: EditableCurveData;
    selectedNodes: number[];
    activeSegCmd: number | null;
    hoverNodeCmd: number | null;
    hoverHandleKey: string | null;
  } | null>(null);
  const [curveMarquee, setCurveMarquee] = useState<{ x1: number; y1: number; x2: number; y2: number } | null>(null);
  const [importMarquee, setImportMarquee] = useState<{
    dragX1: number;
    dragY1: number;
    dragX2: number;
    dragY2: number;
    fitX: number;
    fitY: number;
    fitW: number;
    fitH: number;
    freeStretch: boolean;
  } | null>(null);
  const importDragRef = useRef<{
    startX: number;
    startY: number;
    currX: number;
    currY: number;
    didDrag: boolean;
    freeStretch: boolean;
  } | null>(null);
  const [zoomMarquee, setZoomMarquee] = useState<{ x1: number; y1: number; x2: number; y2: number } | null>(null);
  const zoomDragRef = useRef<{
    startClientX: number;
    startClientY: number;
    startScreenX: number;
    startScreenY: number;
    isDragging: boolean;
  } | null>(null);
  const [addNodeHoverPreview, setAddNodeHoverPreview] = useState<{
    point: { x: number; y: number };
    extendFrom?: { x: number; y: number };
  } | null>(null);

  const lassoSelectionRef = useRef<{
    points: LassoPoint[];
    mode: 'poly' | 'freehand';
    cursor: LassoPoint;
    startScreen: { x: number; y: number };
    startScene: LassoPoint;
    isHolding: boolean;
    didFreehandDrag: boolean;
    additive: boolean;
  } | null>(null);
  const pickDownMetaRef = useRef<{
    hadActiveBefore: boolean;
    activeBefore: fabric.FabricObject | null;
    downScreen: { x: number; y: number };
    downScene: LassoPoint;
    hadTarget: boolean;
    targetBefore: fabric.FabricObject | null;
    hadTransformCorner: boolean;
  } | null>(null);
  const lastRotationToggleRef = useRef<{
    target: fabric.FabricObject;
    time: number;
  } | null>(null);
  const [lassoOverlay, setLassoOverlay] = useState<{
    points: LassoPoint[];
    cursor: LassoPoint;
    closeSnap: boolean;
    mode: 'poly' | 'freehand';
  } | null>(null);

  const cancelLassoSelection = useCallback(() => {
    const canvas = fabricRef.current;
    lassoSelectionRef.current = null;
    pickDownMetaRef.current = null;
    setLassoOverlay(null);
    if (canvas) {
      canvas.skipTargetFind = false;
      (canvas as any)._groupSelector = null;
      canvas.selection = activeToolRef.current === 'pick';
      canvas.defaultCursor = 'default';
      canvas.requestRenderAll();
    }
  }, []);

  const finishLassoSelection = useCallback(
    (polyPoints: LassoPoint[], additive: boolean) => {
      const canvas = fabricRef.current;
      lassoSelectionRef.current = null;
      pickDownMetaRef.current = null;
      setLassoOverlay(null);
      if (!canvas) return;

      canvas.skipTargetFind = false;
      (canvas as any)._groupSelector = null;
      canvas.selection = activeToolRef.current === 'pick';
      canvas.defaultCursor = 'default';

      const matched = collectObjectsInLassoPolygon(canvas, polyPoints);
      const existing = additive ? canvas.getActiveObjects() : [];
      const mergedSet = new Set<fabric.FabricObject>([...existing, ...matched]);
      const finalSelected = Array.from(mergedSet).filter(
        (obj) => obj.selectable && obj.visible !== false && !(obj as any).excludeFromExport
      );

      canvas.discardActiveObject();
      if (finalSelected.length === 1) {
        canvas.setActiveObject(finalSelected[0]);
        onSelectionChange(finalSelected[0]);
      } else if (finalSelected.length > 1) {
        const activeSel = new fabric.ActiveSelection(finalSelected, { canvas });
        canvas.setActiveObject(activeSel);
        onSelectionChange(activeSel);
      } else {
        onSelectionChange(null);
      }
      canvas.requestRenderAll();
    },
    [onSelectionChange]
  );

  const onCurveStateChangeRef = useRef(onCurveStateChange);
  onCurveStateChangeRef.current = onCurveStateChange;
  const onCanvasModifiedRef = useRef(onCanvasModified);
  onCanvasModifiedRef.current = onCanvasModified;

  const lockObjForShapeTool = useCallback((obj: fabric.FabricObject | null | undefined) => {
    if (!obj) return;
    if ((obj as any).isGuideline) {
      obj.selectable = false;
      obj.evented = false;
      return;
    }
    obj.selectable = false;
    obj.evented = true;
    obj.set({
      hasControls: false,
      hasBorders: obj.type !== 'path',
      lockMovementX: true,
      lockMovementY: true,
    });
    obj.setCoords();
  }, []);

  const isEditableShapeTarget = useCallback((obj: fabric.FabricObject | null | undefined): boolean => {
    if (!obj) return false;
    if (
      (obj as any).isDimension ||
      (obj as any).isGuideline ||
      (obj as any).excludeFromExport ||
      (obj as any).isTextOnPath
    ) {
      return false;
    }
    return ['path', 'line', 'polyline', 'polygon', 'rect', 'circle', 'ellipse'].includes(obj.type || '');
  }, []);

  const convertToEditableCurveInPlace = useCallback(
    (canvas: fabric.Canvas, target: fabric.FabricObject): fabric.Path | null => {
      if (!isEditableShapeTarget(target)) return null;
      if (target.type === 'path') {
        lockObjForShapeTool(target);
        return target as fabric.Path;
      }
      const converted = convertObjectToCurves(target);
      if (!converted) return null;

      if ((target as any).id) (converted as any).id = (target as any).id;
      if ((target as any).layerId) (converted as any).layerId = (target as any).layerId;
      if ((target as any).isPowerClipContent) (converted as any).isPowerClipContent = true;

      const objs = canvas.getObjects();
      const prevIndex = objs.indexOf(target);
      canvas.remove(target);
      canvas.add(converted);
      if (prevIndex >= 0 && typeof canvas.moveObjectTo === 'function') {
        canvas.moveObjectTo(converted, prevIndex);
      }
      lockObjForShapeTool(converted);
      canvas.setActiveObject(converted);
      onSelectionChange(converted);
      onCanvasModifiedRef.current?.();
      socketService.sendCanvasUpdate(canvas.toJSON(), 'modify');
      return converted;
    },
    [isEditableShapeTarget, lockObjForShapeTool, onSelectionChange]
  );

  const finalizeLine2pChain = useCallback(
    (closeLoop = false): fabric.FabricObject | null => {
      const canvas = fabricRef.current;
      const chain = line2pChainRef.current;
      line2pChainRef.current = null;
      line2pStartRef.current = null;
      setLine2pPreview(null);
      setActivePolarGuide(null);
      updateActiveSnapLines(EMPTY_SNAP_LINES);
      updateActiveSnapMarkers(EMPTY_SNAP_MARKERS);
      setHoverSnapMarker(null);
      updateCadHud(null);

      if (!canvas || !chain) return null;

      if (chain.points.length < 2) {
        if (chain.previewObj) {
          canvas.remove(chain.previewObj);
          canvas.requestRenderAll();
        }
        return null;
      }

      const curStroke =
        currentStrokeRef.current && currentStrokeRef.current !== 'transparent'
          ? currentStrokeRef.current
          : '#000000';
      const sw =
        propertiesRef.current.strokeWidth && propertiesRef.current.strokeWidth > 0
          ? propertiesRef.current.strokeWidth
          : 0.25;

      let finalObj: fabric.FabricObject | null = null;

      if (closeLoop && chain.points.length >= 3) {
        if (chain.previewObj) {
          canvas.remove(chain.previewObj);
        }
        const pathObj = new fabric.Path(buildPolylineOrBezierPathD(chain.points, true), {
          fill: currentFillRef.current,
          stroke: curStroke,
          strokeWidth: sw,
          strokeUniform: true,
          objectCaching: false,
          selectable: false,
          evented: false,
          hasControls: false,
        });
        (pathObj as any).isCurve = true;
        ensureObjectId(pathObj, 'Polyline');
        canvas.add(pathObj);
        finalObj = pathObj;
      } else if (chain.points.length === 2) {
        if (chain.previewObj && chain.previewObj.type === 'line') {
          finalObj = chain.previewObj;
        } else {
          if (chain.previewObj) {
            canvas.remove(chain.previewObj);
          }
          const [p1, p2] = chain.points;
          const lineObj = new fabric.Line([p1.x, p1.y, p2.x, p2.y], {
            stroke: curStroke,
            strokeWidth: sw,
            strokeUniform: true,
            objectCaching: false,
            originX: 'left',
            originY: 'top',
            selectable: false,
            evented: false,
            hasControls: false,
          });
          canvas.add(lineObj);
          finalObj = lineObj;
        }
        ensureObjectId(finalObj, '2-Point Line');
      } else {
        if (chain.previewObj && chain.previewObj.type === 'path') {
          finalObj = chain.previewObj;
        } else {
          if (chain.previewObj) {
            canvas.remove(chain.previewObj);
          }
          const pathObj = new fabric.Path(buildPolylineOrBezierPathD(chain.points, false), {
            fill: 'transparent',
            stroke: curStroke,
            strokeWidth: sw,
            strokeUniform: true,
            objectCaching: false,
            selectable: false,
            evented: false,
            hasControls: false,
          });
          canvas.add(pathObj);
          finalObj = pathObj;
        }
        (finalObj as any).isCurve = true;
        ensureObjectId(finalObj, 'Polyline');
      }

      if (isPowerClipEditing) {
        (finalObj as any).isPowerClipContent = true;
      }
      disableObjectCaching(finalObj);
      finalObj.set({ selectable: false, evented: false, hasControls: false });
      syncObjectEndpointControls(finalObj, endpointCallbacksRef.current);
      finalObj.setCoords();
      canvas.discardActiveObject();
      canvas.requestRenderAll();
      onCanvasModifiedRef.current?.();
      socketService.sendCanvasUpdate(canvas.toJSON(), 'add', (finalObj as any).id, finalObj.toJSON());
      return finalObj;
    },
    [isPowerClipEditing]
  );

  const finalizeActiveBezierOrPolyline = useCallback((): fabric.FabricObject | null => {
    const canvas = fabricRef.current;
    const tool = activeToolRef.current;
    const nodes = [...bezierNodesRef.current];
    const preview = bezierPreviewRef.current;

    bezierNodesRef.current = [];
    isDraggingBezierHandleRef.current = false;
    bezierPreviewRef.current = null;
    bezierLastClickSameSpotRef.current = false;
    setBezierPenPreview(null);
    setBezierRubberBand(null);
    setActivePolarGuide(null);
    updateActiveSnapLines(EMPTY_SNAP_LINES);
    updateActiveSnapMarkers(EMPTY_SNAP_MARKERS);
    setHoverSnapMarker(null);
    updateCadHud(null);

    if (!canvas) return null;

    if (nodes.length < 2) {
      if (preview) {
        canvas.remove(preview);
        canvas.requestRenderAll();
      }
      return null;
    }

    let obj = preview;
    const curStroke =
      currentStrokeRef.current && currentStrokeRef.current !== 'transparent'
        ? currentStrokeRef.current
        : '#000000';
    const sw =
      propertiesRef.current.strokeWidth && propertiesRef.current.strokeWidth > 0
        ? propertiesRef.current.strokeWidth
        : 0.25;

    if (!obj) {
      const pathStr =
        tool === 'b_spline'
          ? buildBSplinePathD(nodes, false)
          : buildPolylineOrBezierPathD(nodes, false);
      obj = new fabric.Path(pathStr, {
        fill: 'transparent',
        stroke: curStroke,
        strokeWidth: sw,
        strokeUniform: true,
        selectable: false,
        evented: false,
        hasControls: false,
      });
      const label =
        tool === 'b_spline' ? 'B-Spline' : tool === 'polyline' ? 'Polyline' : `Curve ${nodes.length}`;
      ensureObjectId(obj, label);
      canvas.add(obj);
    }

    if (currentFillRef.current && currentFillRef.current !== 'transparent') {
      obj.set('fill', currentFillRef.current);
    }
    const ntMap: Record<number, CurveNodeType> = {};
    nodes.forEach((n, idx) => {
      if (tool === 'b_spline' || n.outX !== undefined || n.inX !== undefined) ntMap[idx] = 'symmetrical';
    });
    (obj as any).nodeTypes = ntMap;
    (obj as any).isCurve = true;
    if (isPowerClipEditing) {
      (obj as any).isPowerClipContent = true;
    }
    disableObjectCaching(obj);
    obj.set({ selectable: false, evented: false, hasControls: false });
    syncObjectEndpointControls(obj, endpointCallbacksRef.current);
    obj.setCoords();
    canvas.discardActiveObject();
    canvas.requestRenderAll();
    onCanvasModifiedRef.current?.();
    socketService.sendCanvasUpdate(canvas.toJSON(), 'add', (obj as any).id, obj.toJSON());
    return obj;
  }, [isPowerClipEditing]);

  const finalizeLine2pChainRef = useRef(finalizeLine2pChain);
  finalizeLine2pChainRef.current = finalizeLine2pChain;
  const finalizeActiveBezierOrPolylineRef = useRef(finalizeActiveBezierOrPolyline);
  finalizeActiveBezierOrPolylineRef.current = finalizeActiveBezierOrPolyline;

  const hitTestCurveTargets = useCallback(
    (data: EditableCurveData, px: number, py: number, curZoom: number, selectedNodes: number[]) => {
      const hitTol = 14 / curZoom;
      const handleSepTol = 4 / curZoom;

      let bestNode: { node: EditableCurveData['nodes'][number]; dist: number } | null = null;
      for (const node of data.nodes) {
        const d = Math.hypot(node.x - px, node.y - py);
        if (d <= hitTol && (!bestNode || d < bestNode.dist)) {
          bestNode = { node, dist: d };
        }
      }

      let bestHandle: {
        node: EditableCurveData['nodes'][number];
        which: 'cp1' | 'cp2';
        dist: number;
      } | null = null;
      const showAllHandles = data.nodes.length <= 24;
      for (const node of data.nodes) {
        if (!showAllHandles && !selectedNodes.includes(node.cmdIndex)) continue;
        const candidates: { h: typeof node.inHandle; which: 'cp1' | 'cp2' }[] = [
          { h: node.outHandle, which: 'cp1' },
          { h: node.inHandle, which: 'cp2' },
        ];
        for (const c of candidates) {
          if (!c.h) continue;
          // Skip collapsed handles that sit right on top of their own node
          if (Math.hypot(c.h.x - node.x, c.h.y - node.y) <= handleSepTol) continue;
          const d = Math.hypot(c.h.x - px, c.h.y - py);
          if (d <= hitTol && (!bestHandle || d < bestHandle.dist)) {
            bestHandle = { node, which: c.which, dist: d };
          }
        }
      }

      if (bestNode && bestHandle) {
        if (bestHandle.dist + 1.5 / curZoom < bestNode.dist) {
          return { kind: 'handle' as const, node: bestHandle.node, which: bestHandle.which };
        }
        return { kind: 'node' as const, node: bestNode.node };
      }
      if (bestNode) return { kind: 'node' as const, node: bestNode.node };
      if (bestHandle) return { kind: 'handle' as const, node: bestHandle.node, which: bestHandle.which };

      const segHit = findClosestSegmentHit(data, px, py, hitTol);
      if (segHit) return { kind: 'segment' as const, segHit };
      return null;
    },
    []
  );

  const syncCurveOverlay = useCallback(
    (
      pathObj: fabric.Path | null,
      hoverNodeCmd: number | null = null,
      hoverHandleKey: string | null = null
    ) => {
      activeCurvePathRef.current = pathObj;
      if (!pathObj) {
        curveDataRef.current = null;
        selectedNodeIndicesRef.current = [];
        activeSegmentRef.current = null;
        addNodeModeRef.current = false;
        setAddNodeHoverPreview(null);
        setCurveOverlay(null);
        onCurveStateChangeRef.current?.({
          isCurveObject: false,
          selectedNodeCount: 0,
          hasActiveSegment: false,
          activeSegmentType: null,
          activeNodeType: null,
          isClosed: false,
          nodeCount: 0,
          addNodeMode: false,
        });
        return;
      }

      const data = extractEditableCurveData(pathObj);
      curveDataRef.current = data;

      const validCmdSet = new Set(data.nodes.map((n) => n.cmdIndex));
      selectedNodeIndicesRef.current = selectedNodeIndicesRef.current.filter((idx) =>
        validCmdSet.has(idx)
      );

      let activeSegObj = activeSegmentRef.current
        ? data.segments.find((s) => s.cmdIndex === activeSegmentRef.current!.cmdIndex) || null
        : null;
      if (!activeSegObj) {
        activeSegmentRef.current = null;
      }

      let activeNodeType: CurveNodeType | null = null;
      if (selectedNodeIndicesRef.current.length > 0) {
        const firstSel = data.nodes.find((n) => n.cmdIndex === selectedNodeIndicesRef.current[0]);
        activeNodeType = firstSel?.nodeType || null;
      }

      setCurveOverlay({
        data,
        selectedNodes: [...selectedNodeIndicesRef.current],
        activeSegCmd: activeSegObj ? activeSegObj.cmdIndex : null,
        hoverNodeCmd,
        hoverHandleKey,
      });

      onCurveStateChangeRef.current?.({
        isCurveObject: true,
        selectedNodeCount: selectedNodeIndicesRef.current.length,
        hasActiveSegment: !!activeSegObj,
        activeSegmentType: activeSegObj ? activeSegObj.type : null,
        activeNodeType,
        isClosed: data.isClosed,
        nodeCount: data.nodes.length,
        addNodeMode: addNodeModeRef.current,
      });
    },
    []
  );

  // Initialize Fabric canvas once
  useEffect(() => {
    if (!canvasElementRef.current) return;

    installHairlineRenderPatch();

    // Tune Fabric.js engine for heavy documents & razor-sharp high-DPI rendering
    fabric.config.configure({
      devicePixelRatio: Math.min(window.devicePixelRatio || 1, 3),
      perfLimitSizeTotal: 256 * 1024 * 1024,
      maxCacheSideLimit: 8192,
      textureSize: 4096,
    });

    const initialWidth = deskRef.current?.clientWidth || Math.max(pageConfig.width + 400, 1600);
    const initialHeight = deskRef.current?.clientHeight || Math.max(pageConfig.height + 400, 1200);

    const canvas = new fabric.Canvas(canvasElementRef.current, {
      width: initialWidth,
      height: initialHeight,
      backgroundColor: 'transparent',
      enableRetinaScaling: true,
      skipOffscreen: true,
      selection: true,
      uniformScaling: false,
      selectionColor: 'rgba(0, 120, 215, 0.14)',
      selectionBorderColor: theme === 'dark' ? '#60a5fa' : '#0078d7',
      selectionLineWidth: 1.25,
      selectionDashArray: [6, 4],
      selectionFullyContained: true,
      preserveObjectStacking: true,
      targetFindTolerance: 6,
    });

    // CAD-style directional marquee selection:
    // - Left-to-right (e.g. top-left -> bottom-right, deltaX >= 0): Transparent blue dashed Window selection (only completely enclosed objects)
    // - Right-to-left (e.g. top-right -> bottom-left, deltaX < 0): Transparent green dashed Crossing selection (any intersecting/touching object)
    const originalDrawSelection = (canvas as any)._drawSelection.bind(canvas);
    (canvas as any)._drawSelection = (ctx: CanvasRenderingContext2D) => {
      const gs = (canvas as any)._groupSelector;
      if (gs) {
        const isDarkTheme = themeRef.current === 'dark';
        const isCrossing = gs.deltaX < 0;
        if (isCrossing) {
          canvas.selectionColor = isDarkTheme ? 'rgba(34, 197, 94, 0.18)' : 'rgba(34, 197, 94, 0.15)';
          canvas.selectionBorderColor = isDarkTheme ? '#4ade80' : '#16a34a';
        } else {
          canvas.selectionColor = isDarkTheme ? 'rgba(59, 130, 246, 0.18)' : 'rgba(0, 120, 215, 0.15)';
          canvas.selectionBorderColor = isDarkTheme ? '#60a5fa' : '#0078d7';
        }
        canvas.selectionLineWidth = 1.25;
        canvas.selectionDashArray = [6, 4];
      }
      return originalDrawSelection(ctx);
    };

    const originalHandleSelection = (canvas as any).handleSelection.bind(canvas);
    (canvas as any).handleSelection = (e: any) => {
      const gs = (canvas as any)._groupSelector;
      if (gs) {
        const curZoom = zoomLevelRef.current || 1;
        if (Math.hypot(gs.deltaX * curZoom, gs.deltaY * curZoom) < 4) {
          (canvas as any)._groupSelector = null;
          return;
        }
        canvas.selectionFullyContained = gs.deltaX >= 0;
        canvas.forEachObject((obj) => obj.setCoords());
      }
      return originalHandleSelection(e);
    };

    const originalTransformObject = (canvas as any)._transformObject.bind(canvas);
    (canvas as any)._transformObject = (e: any) => {
      const t = (canvas as any)._currentTransform;
      const init = t?.__nuraScaleInit as
        | {
            corner: string;
            center: { x: number; y: number };
            scaleX: number;
            scaleY: number;
            halfW: number;
            halfH: number;
            ux: number;
            uy: number;
            vx: number;
            vy: number;
            defaultOriginX: any;
            defaultOriginY: any;
          }
        | undefined;
      const target = t?.target as fabric.FabricObject | undefined;
      const isShift = Boolean(e?.shiftKey || shiftKeyRef.current);

      if (t && init && target && !target.group && !target.lockScalingX && !target.lockScalingY) {
        if (isShift) {
          t.originX = 'center';
          t.originY = 'center';
          t.shiftKey = true;
          t.altKey = true;
          // Ensure side handles don't switch to skew when Shift is held
          const scenePoint = canvas.getScenePoint(e);
          const dx = scenePoint.x - init.center.x;
          const dy = scenePoint.y - init.center.y;
          const projU = Math.abs(dx * init.ux + dy * init.uy);
          const projV = Math.abs(dx * init.vx + dy * init.vy);

          let ratio = 1;
          if (init.corner === 'ml' || init.corner === 'mr') {
            ratio = init.halfW > 0.25 ? projU / init.halfW : 1;
          } else if (init.corner === 'mt' || init.corner === 'mb') {
            ratio = init.halfH > 0.25 ? projV / init.halfH : 1;
          } else {
            const diagLenSq = init.halfW * init.halfW + init.halfH * init.halfH;
            ratio = diagLenSq > 0.25 ? (projU * init.halfW + projV * init.halfH) / diagLenSq : 1;
          }

          const safeR = Math.max(0.01, Math.min(500, Number.isFinite(ratio) ? ratio : 1));
          target.set({
            scaleX: init.scaleX * safeR,
            scaleY: init.scaleY * safeR,
          });
          target.setPositionByOrigin(
            new fabric.Point(init.center.x, init.center.y),
            'center',
            'center'
          );
          target.setCoords();
          t.actionPerformed = true;
          canvas.fire('object:scaling', { e, transform: t, target, pointer: scenePoint } as any);
          canvas.requestRenderAll();
          return;
        } else {
          // Restore default opposite-edge origin when Shift is released mid-drag
          if (t.originX === 'center' && t.originY === 'center' && !e?.altKey) {
            t.originX = init.defaultOriginX;
            t.originY = init.defaultOriginY;
          }
        }
      }

      return originalTransformObject(e);
    };

    fabricRef.current = canvas;
    onRegisterCanvas(canvas);

    const resizeObserver = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const { width, height } = entry.contentRect;
        if (width > 0 && height > 0) {
          fabric.config.configure({ devicePixelRatio: window.devicePixelRatio || 1 });
          canvas.setDimensions({ width, height });
          canvas.requestRenderAll();
        }
      }
    });
    if (deskRef.current) {
      resizeObserver.observe(deskRef.current);
    }

    canvas.renderAll();

    // Event listeners for selection
    const handleSelection = () => {
      const active = canvas.getActiveObject();
      onSelectionChange(active || null);
      if (activeToolRef.current === 'shape') {
        if (active) {
          if (active.type === 'activeselection' && typeof (active as any).getObjects === 'function') {
            (active as any).getObjects().forEach((sub: fabric.FabricObject) => lockObjForShapeTool(sub));
          } else {
            lockObjForShapeTool(active);
          }
        }
        if (
          active &&
          active.type === 'path' &&
          !(active as any).isDimension &&
          !(active as any).isGuideline
        ) {
          syncCurveOverlay(active as fabric.Path);
        } else {
          syncCurveOverlay(null);
        }
      }
      if (active) {
        const anchorPt = getObjectAnchorCoords(active, objectOriginRef.current);
        if (active.type === 'activeselection') {
          // Multi-selection: show collective bounding dimensions anchored to Object Origin
          onUpdateProperties({
            x: Math.round(anchorPt.x),
            y: Math.round(anchorPt.y),
            width: Math.round((active.width || 0) * (active.scaleX || 1)),
            height: Math.round((active.height || 0) * (active.scaleY || 1)),
            angle: Math.round(active.angle || 0),
          });
        } else if ((active as any).isDimension) {
          const dimData = (active as any).dimensionData as DimensionData | undefined;
          const children = typeof (active as any).getObjects === 'function' ? (active as any).getObjects() : [];
          const textChild = children.find((c: any) => c.type === 'i-text' || c.type === 'text');
          const lineChild = children.find((c: any) => c.type === 'line' || c.type === 'path');
          onUpdateProperties({
            x: anchorPt.x,
            y: anchorPt.y,
            width: (active.width || 0) * (active.scaleX || 1),
            height: (active.height || 0) * (active.scaleY || 1),
            angle: active.angle || 0,
            fill:
              dimData?.textColor ||
              (textChild && typeof textChild.fill === 'string' ? textChild.fill : '#000000'),
            stroke:
              dimData?.strokeColor ||
              (lineChild && typeof lineChild.stroke === 'string' ? lineChild.stroke : '#000000'),
            strokeWidth: lineChild?.strokeWidth || 1.6,
            opacity: active.opacity !== undefined ? active.opacity : 1,
            rx: 0,
            ry: 0,
            fontFamily: dimData?.fontFamily || textChild?.fontFamily || 'Montserrat',
            fontSize: dimData?.fontSize || textChild?.fontSize || 13,
            fontWeight: String(dimData?.fontWeight || textChild?.fontWeight || 'bold'),
            fontStyle: String(dimData?.fontStyle || textChild?.fontStyle || 'normal'),
            underline: !!(dimData?.underline ?? textChild?.underline),
            linethrough: false,
            textAlign: 'center',
            charSpacing: 0,
            lineHeight: 1.16,
            textBackgroundColor:
              dimData?.textBackgroundColor ||
              (typeof textChild?.backgroundColor === 'string'
                ? textChild.backgroundColor
                : 'rgba(255,255,255,0.9)'),
          });
        } else {
          const isTextObj =
            active.type === 'i-text' || active.type === 'text' || active.type === 'textbox';
          const resolvedSw =
            active.strokeWidth !== undefined
              ? active.strokeWidth
              : isTextObj
              ? 0
              : 0.25;
          const activeShadow = extractTargetShadowForUi(active);
          const shadowPatch = activeShadow
            ? (() => {
                const m = getShadowMetrics(activeShadow);
                return {
                  shadowColor: m.rgba,
                  shadowBlur: m.blur,
                  shadowOffsetX: m.offsetX,
                  shadowOffsetY: m.offsetY,
                };
              })()
            : {};
          const contourUi = extractTargetContourForUi(canvas, active);
          const contourPatch = contourUi.hasContour
            ? {
                contourDirection: contourUi.params.direction,
                contourSteps: contourUi.params.steps,
                contourOffset: contourUi.params.offsetPx,
                contourOutlineColor: contourUi.params.outlineColor,
                contourFillColor: contourUi.params.fillColor,
              }
            : {};
          const blendResolved = resolveBlendGroup(canvas, active);
          const blendPatch = blendResolved
            ? {
                blendSteps: blendResolved.params.steps,
                blendColorMode: blendResolved.params.colorMode,
                blendAccelObject: blendResolved.params.accelObject,
                blendAccelColor: blendResolved.params.accelColor,
              }
            : {};
          const extrudeUi = extractTargetExtrudeForUi(canvas, active);
          const extrudePatch = extrudeUi.hasExtrude
            ? {
                extrudeType: extrudeUi.params.extrudeType,
                extrudeOffsetX: extrudeUi.params.offsetX,
                extrudeOffsetY: extrudeUi.params.offsetY,
                extrudeDepth: extrudeUi.params.depth,
                extrudeColorMode: extrudeUi.params.colorMode,
                extrudeColor: extrudeUi.params.solidColor,
                extrudeShadeColor: extrudeUi.params.shadeColor,
                extrudeLight: extrudeUi.params.lightIntensity,
                extrudeOutline: extrudeUi.params.showOutline,
              }
            : {};
          onUpdateProperties({
            x: anchorPt.x,
            y: anchorPt.y,
            width: (active.width || 0) * (active.scaleX || 1),
            height: (active.height || 0) * (active.scaleY || 1),
            angle: active.angle || 0,
            fill: typeof active.fill === 'string' ? active.fill : isTextObj ? '#000000' : 'transparent',
            stroke: typeof active.stroke === 'string' ? active.stroke : '#000000',
            ...(isTextObj && !resolvedSw ? {} : { strokeWidth: resolvedSw }),
            opacity: active.opacity !== undefined ? active.opacity : 1,
            rx: (active as any).rx || 0,
            ry: (active as any).ry || 0,
            fontFamily: (active as any).fontFamily || 'Montserrat',
            fontSize: (active as any).fontSize || 24,
            fontWeight: (active as any).fontWeight || 'normal',
            fontStyle: (active as any).fontStyle || 'normal',
            underline: !!(active as any).underline,
            linethrough: !!(active as any).linethrough,
            textAlign: (active as any).textAlign || 'left',
            charSpacing: (active as any).charSpacing || 0,
            lineHeight: (active as any).lineHeight || 1.16,
            textBackgroundColor: (active as any).textBackgroundColor || 'transparent',
            ...shadowPatch,
            ...contourPatch,
            ...blendPatch,
            ...extrudePatch,
          });
        }
      }
    };

    const handleSelectionWithGuides = () => {
      syncGuidelineSelectionColors(canvas);
      const curActive = canvas.getActiveObject();
      const activeMembers =
        curActive && curActive.type === 'activeselection' && typeof (curActive as fabric.ActiveSelection).getObjects === 'function'
          ? (curActive as fabric.ActiveSelection).getObjects()
          : curActive
          ? [curActive]
          : [];
      canvas.forEachObject((obj) => {
        if (obj !== curActive && !activeMembers.includes(obj)) {
          clearObjectRotationMode(obj, endpointCallbacksRef.current);
        }
      });
      if (curActive && activeToolRef.current !== 'shape') {
        syncObjectEndpointControls(curActive, endpointCallbacksRef.current);
      }
      handleSelection();
    };

    canvas.on('selection:created', handleSelectionWithGuides);
    canvas.on('selection:updated', handleSelectionWithGuides);
    canvas.on('selection:cleared', () => {
      syncGuidelineSelectionColors(canvas);
      canvas.forEachObject((obj) => clearObjectRotationMode(obj, endpointCallbacksRef.current));
      setActiveSnapLines([]);
      setActiveSnapMarkers([]);
      setSelectionTrackingVector(null);
      if (activeToolRef.current !== 'shape') {
        syncCurveOverlay(null);
      }
      onSelectionChange(null);
    });
    canvas.on('text:editing:entered', (e: any) => {
      clearObjectRotationMode(e?.target, endpointCallbacksRef.current);
      canvas.requestRenderAll();
    });

    // Handle modification and sync to real-time peers
    const handleModified = (e: any) => {
      setActiveSnapLines([]);
      setActiveSnapMarkers([]);
      setSelectionTrackingVector(null);
      setCadHud(null);
      if (isRemoteUpdateRef.current) return;
      const target = e.target;
      if (target) {
        ensureObjectId(target);
        reflowLinkedTextsForPath(canvas, target);
        void refreshBlendIfLinked(canvas, target);
        void refreshExtrudeIfLinked(canvas, target);
        void refreshBlockShadowIfLinked(canvas, target);
        refreshEnvelopeIfMoved(target);
        if (activeToolRef.current !== 'shape') {
          syncObjectEndpointControls(target, endpointCallbacksRef.current);
        }
        handleSelection();
        if (
          activeToolRef.current === 'shape' &&
          target === activeCurvePathRef.current &&
          target.type === 'path'
        ) {
          lockObjForShapeTool(target);
          syncCurveOverlay(target as fabric.Path);
        }
        // Broadcast to WebSocket peers
        socketService.sendCanvasUpdate(canvas.toJSON(), 'modify', (target as any).id, target.toJSON());
      }
      onCanvasModifiedRef.current?.();
      if (
        parametricStateRef.current?.showConstraints &&
        (parametricStateRef.current.dimConstraints.length > 0 ||
          parametricStateRef.current.geomConstraints.length > 0)
      ) {
        setParamOverlayTick((t) => (t + 1) % 10000);
      }
    };

    canvas.on('object:modified', handleModified);
    (canvas as any).on('parametric:updated', () => {
      setParamOverlayTick((t) => (t + 1) % 10000);
    });
    (canvas as any).on('history:restored', () => {
      setShadowOverlay(null);
      setContourOverlay(null);
      setBlendOverlay(null);
      setExtrudeOverlay(null);
      setEnvelopeOverlay(null);
      setBlockShadowOverlay(null);
      setDimOverlay(null);
      setCadHud(null);
      setEditingDim(null);
      setParamOverlayTick((t) => (t + 1) % 10000);
      if (activeToolRef.current === 'shape') {
        canvas.selection = false;
        canvas.forEachObject((obj) => lockObjForShapeTool(obj));
        const restoredActive = canvas.getActiveObject();
        if (
          restoredActive &&
          restoredActive.type === 'path' &&
          !(restoredActive as any).isDimension &&
          !(restoredActive as any).isGuideline
        ) {
          selectedNodeIndicesRef.current = [];
          activeSegmentRef.current = null;
          syncCurveOverlay(restoredActive as fabric.Path);
        } else {
          syncCurveOverlay(null);
        }
      } else {
        canvas.forEachObject((obj) => syncObjectEndpointControls(obj, endpointCallbacksRef.current));
        syncCurveOverlay(null);
      }
    });
    (canvas as any).on('envelope:updated', (ev: any) => {
      if (activeToolRef.current === 'envelope') {
        const nextTarget = ev?.target || canvas.getActiveObject() || null;
        if (nextTarget) {
          syncEnvelopeOverlay(nextTarget);
        }
      }
    });
    (canvas as any).on('block_shadow:updated', (ev: any) => {
      if (activeToolRef.current === 'block_shadow') {
        const nextTarget = ev?.target || canvas.getActiveObject() || null;
        if (nextTarget) {
          syncBlockShadowOverlay(nextTarget);
        }
      }
    });
    canvas.on('object:added', (e: any) => {
      if ((e?.target as any)?.isLiveEffectPreview) return;
      const isBatch = Boolean((canvas as any).__batchAdding);
      if (!isBatch) {
        onObjectsCountChange?.(canvas.getObjects().length);
      }
      if (e.target) {
        disableObjectCaching(e.target);
        if ((e.target as any).isGuideline) {
          const isSel = canvas.getActiveObject() === e.target;
          configureGuidelineObject(e.target, isSel);
          e.target.set({
            visible: showGuidelinesRef.current,
            selectable: activeToolRef.current === 'pick' || activeToolRef.current === 'freehand_pick',
            evented: activeToolRef.current === 'pick' || activeToolRef.current === 'freehand_pick',
          });
        } else if (activeToolRef.current === 'shape') {
          lockObjForShapeTool(e.target);
        } else {
          syncObjectEndpointControls(e.target, endpointCallbacksRef.current);
        }
        if (!isBatch) {
          keepGuidelinesOnTop(canvas);
        }
        if (!isRemoteUpdateRef.current) {
          ensureObjectId(e.target);
        }
      }
    });
    (canvas as any).on('canvas:batch-added', () => {
      onObjectsCountChange?.(canvas.getObjects().length);
      keepGuidelinesOnTop(canvas);
    });
    canvas.on('object:removed', (e: any) => {
      if ((e?.target as any)?.isLiveEffectPreview) return;
      onObjectsCountChange?.(canvas.getObjects().length);
      setParamOverlayTick((t) => (t + 1) % 10000);
    });
    canvas.on('path:created', (e: any) => {
      if (e?.path) {
        e.path.set({ strokeUniform: true });
        disableObjectCaching(e.path);
        ensureObjectId(e.path, 'Artistic Brush');
        e.path.setCoords();
        canvas.setActiveObject(e.path);
        onSelectionChange(e.path);
        canvas.requestRenderAll();
      }
    });
    canvas.on('text:editing:exited', (e: any) => {
      const target = e?.target;
      if (!target) return;
      const textVal = typeof target.text === 'string' ? target.text : '';
      if (textVal.length === 0) {
        if (target.canvas) {
          canvas.remove(target);
        }
        if (canvas.getActiveObject() === target) {
          canvas.discardActiveObject();
        }
        onSelectionChange(null);
        canvas.requestRenderAll();
        return;
      }
      target.setCoords();
      canvas.setActiveObject(target);
      onSelectionChange(target);
      canvas.requestRenderAll();
      onCanvasModifiedRef.current?.();
      socketService.sendCanvasUpdate(canvas.toJSON(), 'modify');
    });

    // Non-destructive View Quality / Overprint / Rasterize render hooks + Zoom-invariant Guidelines
    const renderBackup = new WeakMap<
      fabric.FabricObject,
      { fill: any; stroke: any; strokeWidth: any; strokeDashArray: any; shadow: any; gco: any }
    >();
    const collectLeafObjects = (objs: fabric.FabricObject[], out: fabric.FabricObject[] = []) => {
      for (const o of objs) {
        out.push(o);
        if (typeof (o as any).getObjects === 'function') {
          collectLeafObjects((o as any).getObjects(), out);
        }
      }
      return out;
    };
    const handleBeforeRender = () => {
      const mode = viewQualityModeRef.current;
      const overprint = simulateOverprintsRef.current;
      const rasterizeFx = rasterizeEffectsRef.current;
      const curZoom = Math.max(0.01, zoomLevelRef.current || 1);
      const ctx = canvas.getContext();
      if (ctx) {
        ctx.imageSmoothingEnabled = mode !== 'normal' && mode !== 'pixels';
      }
      const all = collectLeafObjects(canvas.getObjects());
      for (const o of all) {
        if ((o as any).objectCaching || (o as any).noScaleCache) {
          disableObjectCaching(o);
        }
      }
      const needsModeBackup = mode === 'wireframe' || overprint || rasterizeFx;
      for (const o of all) {
        if ((o as any).isGuideline) {
          renderBackup.set(o, {
            fill: o.fill,
            stroke: o.stroke,
            strokeWidth: o.strokeWidth,
            strokeDashArray: (o as any).strokeDashArray,
            shadow: o.shadow,
            gco: o.globalCompositeOperation,
          });
          o.fill = 'transparent';
          o.strokeWidth = 1.25 / curZoom;
          (o as any).strokeDashArray = [6 / curZoom, 4 / curZoom];
          o.shadow = null;
          continue;
        }
        if (!needsModeBackup) continue;
        renderBackup.set(o, {
          fill: o.fill,
          stroke: o.stroke,
          strokeWidth: o.strokeWidth,
          strokeDashArray: (o as any).strokeDashArray,
          shadow: o.shadow,
          gco: o.globalCompositeOperation,
        });
        if (mode === 'wireframe') {
          o.fill = 'transparent';
          o.stroke = '#000000';
          o.strokeWidth = 1 / curZoom;
          o.shadow = null;
        } else {
          if (overprint) {
            o.globalCompositeOperation = 'multiply';
          }
          if (rasterizeFx && o.shadow) {
            o.shadow = new fabric.Shadow({
              color: (o.shadow as any).color || 'rgba(0,0,0,0.4)',
              blur: Math.max(2, Math.round(((o.shadow as any).blur || 8) * 0.6)),
              offsetX: (o.shadow as any).offsetX || 4,
              offsetY: (o.shadow as any).offsetY || 4,
            });
          }
        }
      }
    };
    const handleAfterRender = () => {
      const all = collectLeafObjects(canvas.getObjects());
      for (const o of all) {
        const b = renderBackup.get(o);
        if (b) {
          o.fill = b.fill;
          o.stroke = b.stroke;
          o.strokeWidth = b.strokeWidth;
          (o as any).strokeDashArray = b.strokeDashArray;
          o.shadow = b.shadow;
          o.globalCompositeOperation = b.gco;
          renderBackup.delete(o);
        }
      }
    };
    canvas.on('before:render', handleBeforeRender);
    canvas.on('after:render', handleAfterRender);

    // Cleanup on unmount
    return () => {
      canvas.off('before:render', handleBeforeRender);
      canvas.off('after:render', handleAfterRender);
      resizeObserver.disconnect();
      canvas.dispose();
      fabricRef.current = null;
    };
  }, []);

  // Re-render canvas whenever View Quality / Overprints / Rasterize toggle changes
  useEffect(() => {
    fabricRef.current?.requestRenderAll();
  }, [viewQualityMode, simulateOverprints, rasterizeComplexEffects]);

  // Sync View -> Guidelines visibility to all canvas guideline objects
  useEffect(() => {
    const canvas = fabricRef.current;
    if (!canvas) return;
    let changed = false;
    const active = canvas.getActiveObject();
    canvas.forEachObject((obj) => {
      if ((obj as any).isGuideline && obj.visible !== showGuidelines) {
        obj.set('visible', showGuidelines);
        changed = true;
      }
    });
    if (!showGuidelines && active && (active as any).isGuideline) {
      canvas.discardActiveObject();
      onSelectionChange(null);
    }
    if (changed) {
      canvas.requestRenderAll();
    }
  }, [showGuidelines, onSelectionChange]);

  // Sync zoom and pan to fabric viewport transform
  useEffect(() => {
    const canvas = fabricRef.current;
    if (!canvas) return;
    canvas.setZoom(zoomLevel);
    canvas.setViewportTransform([zoomLevel, 0, 0, zoomLevel, pan.x, pan.y]);
    // Synchronize object coordinates for marquee selection at all zoom/pan positions
    canvas.forEachObject((obj) => obj.setCoords());
    canvas.requestRenderAll();
  }, [zoomLevel, pan]);

  // Sync default window selection style on theme change
  useEffect(() => {
    const canvas = fabricRef.current;
    if (!canvas) return;
    canvas.selectionColor = theme === 'dark' ? 'rgba(59, 130, 246, 0.18)' : 'rgba(0, 120, 215, 0.15)';
    canvas.selectionBorderColor = theme === 'dark' ? '#60a5fa' : '#0078d7';
    canvas.selectionLineWidth = 1.25;
    canvas.selectionDashArray = [6, 4];
    canvas.requestRenderAll();
  }, [theme]);

  // Mouse cursor-centered Zoom In & Zoom Out on wheel scroll (NuraDraw behavior)
  useEffect(() => {
    const desk = deskRef.current;
    if (!desk) return;

    const handleWheel = (e: WheelEvent) => {
      e.preventDefault();
      e.stopPropagation();

      const rect = desk.getBoundingClientRect();
      const screenX = e.clientX - rect.left;
      const screenY = e.clientY - rect.top;

      // Exact scene coordinates under the mouse cursor before zooming
      const sceneX = (screenX - pan.x) / zoomLevel;
      const sceneY = (screenY - pan.y) / zoomLevel;

      // Mouse wheel delta: deltaY < 0 = scroll up (Zoom In), deltaY > 0 = scroll down (Zoom Out)
      const zoomDelta = -e.deltaY * 0.002;
      const factor = Math.exp(zoomDelta);
      const newZoom = Math.min(4096, Math.max(0.01, Number((zoomLevel * factor).toFixed(4))));
      if (newZoom === zoomLevel) return;

      // Position the new pan so the exact scene coordinates stay anchored under the cursor
      const newPanX = screenX - sceneX * newZoom;
      const newPanY = screenY - sceneY * newZoom;

      setPan({ x: Math.round(newPanX), y: Math.round(newPanY) });
      onZoomChange(newZoom);
    };

    desk.addEventListener('wheel', handleWheel, { passive: false });
    return () => desk.removeEventListener('wheel', handleWheel);
  }, [pan, zoomLevel, onZoomChange]);

  // Handle incoming remote updates from WebSocket without infinite loops
  useEffect(() => {
    const unsubscribeCanvas = socketService.on('canvas:updated', async (payload: any) => {
      const canvas = fabricRef.current;
      if (!canvas) return;
      if (payload.senderId === currentUser.id) return; // Ignore own messages

      isRemoteUpdateRef.current = true;
      try {
        if (payload.canvasData) {
          await canvas.loadFromJSON(payload.canvasData);
          canvas.forEachObject((obj) => {
            disableObjectCaching(obj);
            syncObjectEndpointControls(obj, endpointCallbacksRef.current);
          });
          canvas.requestRenderAll();
        }
      } catch (e) {
        console.error('Failed to apply remote canvas update', e);
      } finally {
        isRemoteUpdateRef.current = false;
      }
    });

    const unsubscribeInit = socketService.on('room:init', async (payload: any) => {
      const canvas = fabricRef.current;
      if (!canvas || !payload.canvasData) return;

      isRemoteUpdateRef.current = true;
      try {
        await canvas.loadFromJSON(payload.canvasData);
        canvas.forEachObject((obj) => {
          disableObjectCaching(obj);
          syncObjectEndpointControls(obj, endpointCallbacksRef.current);
        });
        canvas.requestRenderAll();
      } catch (e) {
        console.error('Failed to load initial room state', e);
      } finally {
        isRemoteUpdateRef.current = false;
      }
    });

    return () => {
      unsubscribeCanvas();
      unsubscribeInit();
    };
  }, [currentUser.id]);

  // Update canvas tool state & drawing modes
  useEffect(() => {
    const canvas = fabricRef.current;
    if (!canvas) return;

    const nextMode = {
      tool: activeTool,
      powerClipPicking: Boolean(powerClipPicking),
      fitTextPicking: Boolean(fitTextPicking),
      hasPendingImport: Boolean(pendingImport),
    };
    const prevMode = prevToolModeRef.current;
    const modeChanged =
      !prevMode ||
      prevMode.tool !== nextMode.tool ||
      prevMode.powerClipPicking !== nextMode.powerClipPicking ||
      prevMode.fitTextPicking !== nextMode.fitTextPicking ||
      prevMode.hasPendingImport !== nextMode.hasPendingImport;

    if (!modeChanged) {
      if (activeTool === 'artistic_media' && canvas.freeDrawingBrush) {
        canvas.freeDrawingBrush.color =
          currentStroke && currentStroke !== 'transparent' ? currentStroke : '#000000';
        canvas.freeDrawingBrush.width = Math.max(
          6,
          (properties.strokeWidth && properties.strokeWidth > 0 ? properties.strokeWidth : 0.25) * 4
        );
      }
      return;
    }
    prevToolModeRef.current = nextMode;

    if (!['bezier', 'pen', 'b_spline', 'polyline'].includes(activeTool)) {
      const unfinishedCurve = bezierPreviewRef.current;
      const hadEnoughNodes = bezierNodesRef.current.length >= 2;
      bezierNodesRef.current = [];
      isDraggingBezierHandleRef.current = false;
      bezierPreviewRef.current = null;
      bezierLastClickSameSpotRef.current = false;
      setBezierPenPreview(null);
      setBezierRubberBand(null);
      if (unfinishedCurve && !hadEnoughNodes) {
        canvas.remove(unfinishedCurve);
      } else if (unfinishedCurve && (activeTool === 'pick' || activeTool === 'freehand_pick' || activeTool === 'shape')) {
        (unfinishedCurve as any).isCurve = true;
        unfinishedCurve.set({ selectable: true, evented: true });
        unfinishedCurve.setCoords();
        canvas.setActiveObject(unfinishedCurve);
        onSelectionChange(unfinishedCurve);
        onCanvasModifiedRef.current?.();
      }
    }
    if (activeTool !== 'curve_3p') {
      curve3pStepRef.current = null;
      setCurve3pOverlay(null);
    }
    if (activeTool !== 'line2p') {
      const finishedChain = line2pChainRef.current ? finalizeLine2pChainRef.current(false) : null;
      line2pStartRef.current = null;
      setLine2pPreview(null);
      if (finishedChain && (activeTool === 'pick' || activeTool === 'freehand_pick' || activeTool === 'shape')) {
        canvas.setActiveObject(finishedChain);
        onSelectionChange(finishedChain);
      }
    }
    if (activeTool !== 'freehand') {
      freehandDrawRef.current = null;
      setFreehandPreview(null);
    }
    cancelLassoSelection();

    if (!['dimension', 'hv_dimension', 'segment_dimension'].includes(activeTool)) {
      dimStepRef.current = null;
    }
    if (activeTool !== 'param_pick') {
      paramPickStepRef.current = null;
    }
    if (activeTool !== 'angular_dimension') {
      angularStepRef.current = null;
    }
    if (activeTool !== 'callout') {
      calloutStepRef.current = null;
    }
    if (!['dimension', 'hv_dimension', 'angular_dimension', 'segment_dimension', 'callout', 'virtual_segment_delete', 'param_pick'].includes(activeTool)) {
      setDimOverlay(null);
    }
    if (activeTool !== 'crop') {
      cropDragRef.current = null;
      cropSelectedTargetsRef.current = [];
      setCropDraftRect(null);
      if (cropToolsConfigRef.current?.cropRegion) {
        onUpdateCropToolsConfig?.({ cropRegion: null });
      }
    }
    if (activeTool !== 'knife') {
      knifeStartRef.current = null;
      setKnifePreviewLine(null);
    }
    if (activeTool !== 'eraser') {
      eraserTrailRef.current = null;
      setEraserTrailPreview(null);
      setEraserCursorPt(null);
    }
    setCadHud(null);
    if (activeTool !== 'transparency' && transparencyPopupRef.current) {
      commitAndCloseTransparencyPopup(false);
    }
    if (activeTool !== 'shadow') {
      shadowDragRef.current = null;
      setShadowOverlay(null);
    }
    if (activeTool !== 'contour') {
      contourDragRef.current = null;
      setContourOverlay(null);
    }
    if (activeTool !== 'blend') {
      blendDragRef.current = null;
      setBlendOverlay(null);
    }
    if (activeTool !== 'envelope') {
      envelopeDragRef.current = null;
      setEnvelopeOverlay(null);
    }
    if (activeTool !== 'envelope' && activeTool !== 'distort') {
      swirlDragRef.current = null;
      setSwirlOverlay(null);
    }
    if (activeTool !== 'block_shadow') {
      blockShadowDragRef.current = null;
      setBlockShadowOverlay(null);
    }

    canvas.isDrawingMode = activeTool === 'artistic_media';

    if (activeTool === 'artistic_media') {
      canvas.freeDrawingBrush = new fabric.PencilBrush(canvas);
      canvas.freeDrawingBrush.color =
        currentStroke && currentStroke !== 'transparent' ? currentStroke : '#000000';
      canvas.freeDrawingBrush.width = Math.max(
        6,
        (properties.strokeWidth && properties.strokeWidth > 0 ? properties.strokeWidth : 0.25) * 4
      );
    }

    if (!pendingImport) {
      importDragRef.current = null;
      setImportMarquee(null);
    }

    if (powerClipPicking || fitTextPicking || pendingImport) {
      canvas.selection = false;
      canvas.defaultCursor = 'crosshair';
      canvas.hoverCursor = 'crosshair';
      if (pendingImport) {
        canvas.isDrawingMode = false;
      }
      canvas.forEachObject((obj) => {
        obj.selectable = false;
        obj.evented = !pendingImport; // block selecting existing objects while placing import
      });
      canvas.requestRenderAll();
      return;
    }

    const restoreLockState = (obj: fabric.FabricObject) => {
      const isLocked = !!(obj as any).isLocked;
      if ((obj as any).isGuideline) {
        obj.set({
          hasControls: !isLocked,
          hasBorders: false,
          lockMovementX: isLocked,
          lockMovementY: isLocked,
        });
        return;
      }
      obj.set({
        hasControls: !isLocked,
        hasBorders: true,
        lockMovementX: isLocked,
        lockMovementY: isLocked,
      });
      if (!isLocked) {
        syncObjectEndpointControls(obj, endpointCallbacksRef.current);
      }
    };

    zoomDragRef.current = null;
    setZoomMarquee(null);

    canvas.hoverCursor =
      activeTool === 'eyedropper'
        ? EYEDROPPER_CURSOR
        : activeTool === 'zoom'
        ? 'zoom-in'
        : activeTool === 'pan'
        ? 'grab'
        : activeTool === 'pick' || activeTool === 'freehand_pick'
        ? 'move'
        : 'crosshair';

    if (activeTool !== 'text') {
      const editingObj = canvas.getActiveObject() as any;
      if (editingObj && editingObj.isEditing && typeof editingObj.exitEditing === 'function') {
        editingObj.exitEditing();
      }
    }

    if (activeTool === 'pick' || activeTool === 'freehand_pick') {
      syncCurveOverlay(null);
      setCurveMarquee(null);
      canvas.selection = activeTool === 'pick';
      canvas.skipTargetFind = false;
      canvas.defaultCursor = 'default';
      canvas.forEachObject((obj) => {
        obj.selectable = true;
        obj.evented = true;
        restoreLockState(obj);
        obj.setCoords();
      });
      const curSelected = canvas.getActiveObject() as any;
      if (curSelected) {
        if (curSelected.isEditing && typeof curSelected.exitEditing === 'function') {
          curSelected.exitEditing();
        }
        curSelected.set({ selectable: true, evented: true });
        restoreLockState(curSelected);
        if (curSelected.type === 'activeselection' && typeof curSelected.getObjects === 'function') {
          curSelected.getObjects().forEach((subObj: fabric.FabricObject) => {
            subObj.set({ selectable: true, evented: true });
            restoreLockState(subObj);
            subObj.setCoords();
          });
        }
        curSelected.setCoords();
        canvas.setActiveObject(curSelected);
        onSelectionChange(curSelected);
      }
      canvas.requestRenderAll();
    } else if (activeTool === 'shape') {
      canvas.forEachObject((obj) => {
        if ((obj as any).__rotationMode) {
          (obj as any).__rotationMode = false;
        }
      });
      canvas.selection = false;
      canvas.defaultCursor = 'default';
      addNodeModeRef.current = false;
      setAddNodeHoverPreview(null);
      const curActive = canvas.getActiveObject();
      canvas.forEachObject((obj) => {
        lockObjForShapeTool(obj);
      });
      if (curActive && isEditableShapeTarget(curActive)) {
        const editablePath =
          curActive.type === 'path'
            ? (curActive as fabric.Path)
            : convertToEditableCurveInPlace(canvas, curActive);
        selectedNodeIndicesRef.current = [];
        activeSegmentRef.current = null;
        syncCurveOverlay(editablePath);
      } else {
        syncCurveOverlay(null);
      }
      canvas.requestRenderAll();
    } else if (activeTool === 'pan') {
      syncCurveOverlay(null);
      canvas.selection = false;
      canvas.defaultCursor = 'grab';
      canvas.discardActiveObject();
      canvas.forEachObject((obj) => {
        obj.selectable = false;
        obj.evented = false;
      });
      canvas.requestRenderAll();
    } else if (activeTool === 'zoom') {
      syncCurveOverlay(null);
      canvas.selection = false;
      canvas.defaultCursor = 'zoom-in';
      canvas.discardActiveObject();
      canvas.forEachObject((obj) => {
        obj.selectable = false;
        obj.evented = false;
      });
      canvas.requestRenderAll();
    } else if (activeTool === 'eyedropper') {
      syncCurveOverlay(null);
      canvas.selection = false;
      canvas.defaultCursor = EYEDROPPER_CURSOR;
      canvas.hoverCursor = EYEDROPPER_CURSOR;
      canvas.discardActiveObject();
      canvas.forEachObject((obj) => {
        obj.selectable = false;
        obj.evented = !(obj as any).isGuideline; // eyedropper samples colors from non-guideline objects
      });
      canvas.requestRenderAll();
    } else if (
      ['smooth', 'smart_fill', 'transparency', 'shadow', 'contour', 'blend', 'distort', 'envelope', 'extrude', 'block_shadow', 'knife', 'virtual_segment_delete', 'eraser', 'gradient'].includes(
        activeTool
      )
    ) {
      syncCurveOverlay(null);
      canvas.selection = false;
      canvas.defaultCursor = 'crosshair';
      const preSelected =
        activeTool === 'transparency' ||
        activeTool === 'shadow' ||
        activeTool === 'contour' ||
        activeTool === 'blend' ||
        activeTool === 'extrude' ||
        activeTool === 'envelope' ||
        activeTool === 'block_shadow'
          ? canvas.getActiveObject()
          : null;
      canvas.forEachObject((obj) => {
        obj.set({
          selectable: false,
          evented: !(obj as any).isGuideline, // object-modifying tools click existing objects
          hasControls: false,
          lockMovementX: true,
          lockMovementY: true,
        });
      });
      if (activeTool === 'transparency' && preSelected && !(preSelected as any).isDimension && !(preSelected as any).isGuideline) {
        preSelected.set({
          selectable: false,
          hasControls: false,
          lockMovementX: true,
          lockMovementY: true,
        });
        openTransparencyPopupForTarget(preSelected);
      } else if (activeTool === 'shadow' && preSelected && !(preSelected as any).isDimension && !(preSelected as any).isGuideline) {
        preSelected.set({
          selectable: false,
          hasControls: false,
          hasBorders: true,
          lockMovementX: true,
          lockMovementY: true,
        });
        if (preSelected.type === 'activeselection' && typeof (preSelected as any).getObjects === 'function') {
          (preSelected as any).getObjects().forEach((subObj: fabric.FabricObject) => {
            subObj.set({
              selectable: false,
              hasControls: false,
              lockMovementX: true,
              lockMovementY: true,
            });
          });
        }
        canvas.setActiveObject(preSelected);
        syncShadowOverlay(preSelected);
        canvas.requestRenderAll();
      } else if (activeTool === 'contour' && preSelected && !(preSelected as any).isDimension && !(preSelected as any).isGuideline) {
        const resolved = resolveContourParent(canvas, preSelected) || preSelected;
        resolved.set({
          selectable: false,
          hasControls: false,
          hasBorders: true,
          lockMovementX: true,
          lockMovementY: true,
        });
        if (resolved.type === 'activeselection' && typeof (resolved as any).getObjects === 'function') {
          (resolved as any).getObjects().forEach((subObj: fabric.FabricObject) => {
            subObj.set({
              selectable: false,
              hasControls: false,
              lockMovementX: true,
              lockMovementY: true,
            });
          });
        }
        canvas.setActiveObject(resolved);
        syncContourOverlay(resolved);
        canvas.requestRenderAll();
      } else if (activeTool === 'blend' && preSelected && !(preSelected as any).isDimension && !(preSelected as any).isGuideline) {
        preSelected.set({
          selectable: false,
          hasControls: false,
          hasBorders: true,
          lockMovementX: true,
          lockMovementY: true,
        });
        if (preSelected.type === 'activeselection' && typeof (preSelected as any).getObjects === 'function') {
          (preSelected as any).getObjects().forEach((subObj: fabric.FabricObject) => {
            subObj.set({
              selectable: false,
              hasControls: false,
              lockMovementX: true,
              lockMovementY: true,
            });
          });
        }
        canvas.setActiveObject(preSelected);
        syncBlendOverlay(preSelected);
        canvas.requestRenderAll();
      } else if (activeTool === 'extrude' && preSelected && !(preSelected as any).isDimension && !(preSelected as any).isGuideline) {
        const resolved = resolveExtrudeParent(canvas, preSelected) || preSelected;
        resolved.set({
          selectable: false,
          hasControls: false,
          hasBorders: true,
          lockMovementX: true,
          lockMovementY: true,
        });
        if (resolved.type === 'activeselection' && typeof (resolved as any).getObjects === 'function') {
          (resolved as any).getObjects().forEach((subObj: fabric.FabricObject) => {
            subObj.set({
              selectable: false,
              hasControls: false,
              lockMovementX: true,
              lockMovementY: true,
            });
          });
        }
        canvas.setActiveObject(resolved);
        syncExtrudeOverlay(resolved);
        canvas.requestRenderAll();
      } else if (
        activeTool === 'envelope' &&
        preSelected &&
        !(preSelected as any).isDimension &&
        !(preSelected as any).isGuideline &&
        preSelected.type !== 'activeselection'
      ) {
        preSelected.set({
          selectable: false,
          hasControls: false,
          hasBorders: false,
          lockMovementX: true,
          lockMovementY: true,
        });
        canvas.setActiveObject(preSelected);
        syncEnvelopeOverlay(preSelected);
        canvas.requestRenderAll();
      } else if (
        activeTool === 'block_shadow' &&
        preSelected &&
        !(preSelected as any).isDimension &&
        !(preSelected as any).isGuideline &&
        preSelected.type !== 'activeselection'
      ) {
        const resolved = resolveBlockShadowParent(canvas, preSelected) || preSelected;
        resolved.set({
          selectable: false,
          hasControls: false,
          hasBorders: true,
          lockMovementX: true,
          lockMovementY: true,
        });
        canvas.setActiveObject(resolved);
        syncBlockShadowOverlay(resolved);
        canvas.requestRenderAll();
      } else {
        canvas.discardActiveObject();
        if (activeTool === 'transparency') {
          setTransparencyPopup(null);
        }
        if (activeTool === 'shadow') {
          setShadowOverlay(null);
        }
        if (activeTool === 'contour') {
          setContourOverlay(null);
        }
        if (activeTool === 'blend') {
          setBlendOverlay(null);
        }
        if (activeTool === 'extrude') {
          setExtrudeOverlay(null);
        }
        if (activeTool === 'envelope') {
          setEnvelopeOverlay(null);
        }
        if (activeTool === 'block_shadow') {
          setBlockShadowOverlay(null);
        }
        canvas.requestRenderAll();
      }
    } else if (activeTool === 'text') {
      syncCurveOverlay(null);
      canvas.selection = false;
      canvas.defaultCursor = 'text';
      canvas.forEachObject((obj) => {
        const isTextObj = obj.type === 'i-text' || obj.type === 'text' || obj.type === 'textbox';
        obj.selectable = isTextObj;
        obj.evented = isTextObj;
        restoreLockState(obj);
      });
      canvas.requestRenderAll();
    } else if (activeTool === 'crop') {
      syncCurveOverlay(null);
      canvas.selection = false;
      canvas.defaultCursor = 'crosshair';
      const curSelected = canvas.getActiveObject();
      const isValidSelection =
        Boolean(curSelected) &&
        !(curSelected as any).isDimension &&
        !(curSelected as any).isGuideline;

      canvas.forEachObject((obj) => {
        obj.set({
          selectable: false,
          evented: false,
          hasControls: false,
          lockMovementX: true,
          lockMovementY: true,
        });
      });

      if (isValidSelection && curSelected) {
        const rawMembers: fabric.FabricObject[] =
          curSelected.type === 'activeselection' && typeof (curSelected as any).getObjects === 'function'
            ? [...((curSelected as any).getObjects() as fabric.FabricObject[])]
            : [curSelected];
        cropSelectedTargetsRef.current = rawMembers.filter(
          (o) =>
            o &&
            o.visible !== false &&
            !(o as any).excludeFromExport &&
            !(o as any).isDimension &&
            !(o as any).isGuideline
        );
        curSelected.set({
          selectable: false,
          evented: false,
          hasControls: false,
          hasBorders: true,
          lockMovementX: true,
          lockMovementY: true,
        });
        if (curSelected.type === 'activeselection' && typeof (curSelected as any).getObjects === 'function') {
          (curSelected as any).getObjects().forEach((subObj: fabric.FabricObject) => {
            subObj.set({
              selectable: false,
              evented: false,
              hasControls: false,
              lockMovementX: true,
              lockMovementY: true,
            });
          });
        }
        canvas.setActiveObject(curSelected);
      } else {
        cropSelectedTargetsRef.current = [];
        canvas.discardActiveObject();
      }
      canvas.requestRenderAll();
    } else {
      syncCurveOverlay(null);
      canvas.selection = false;
      canvas.defaultCursor = 'crosshair';
      canvas.discardActiveObject();
      canvas.forEachObject((obj) => {
        obj.selectable = false;
        obj.evented = false;
      });
      canvas.requestRenderAll();
    }
  }, [activeTool, currentStroke, properties.strokeWidth, powerClipPicking, fitTextPicking, pendingImport, syncCurveOverlay, commitAndCloseTransparencyPopup, openTransparencyPopupForTarget, isEditableShapeTarget, convertToEditableCurveInPlace]);

  // Register NuraDraw Shape Tool Property Bar action handler
  useEffect(() => {
    if (!onRegisterCurveActionHandler) return;
    onRegisterCurveActionHandler((action: CurveActionType) => {
      const canvas = fabricRef.current;
      const curPath = activeCurvePathRef.current;
      const curData = curveDataRef.current;
      if (!canvas || !curPath || !curData) return;

      let didChange = false;

      if (action === 'add_node') {
        let segIdx: number | null = activeSegmentRef.current?.cmdIndex ?? null;
        let tVal = activeSegmentRef.current?.t ?? 0.5;
        if (segIdx === null && selectedNodeIndicesRef.current.length > 0) {
          const selSet = new Set(selectedNodeIndicesRef.current);
          const matchSeg = curData.segments.find(
            (s) => selSet.has(s.cmdIndex) || selSet.has(s.prevCmdIndex)
          );
          if (matchSeg) {
            segIdx = matchSeg.cmdIndex;
            tVal = 0.5;
          }
        }
        if (segIdx === null && curData.segments.length > 0) {
          segIdx = curData.segments[0].cmdIndex;
          tVal = 0.5;
        }
        if (segIdx !== null) {
          const inserted = addNodeOnPath(curPath, segIdx, tVal);
          if (inserted !== null) {
            selectedNodeIndicesRef.current = [inserted];
            activeSegmentRef.current = null;
            didChange = true;
          }
        }
      } else if (action === 'delete_node') {
        if (selectedNodeIndicesRef.current.length > 0) {
          didChange = deleteNodesFromPath(curPath, selectedNodeIndicesRef.current);
          if (didChange) {
            selectedNodeIndicesRef.current = [];
            activeSegmentRef.current = null;
          }
        }
      } else if (action === 'join_nodes') {
        if (selectedNodeIndicesRef.current.length >= 2) {
          joinCurveNodes(curPath, selectedNodeIndicesRef.current);
          didChange = true;
        }
      } else if (action === 'break_curve') {
        if (selectedNodeIndicesRef.current.length > 0) {
          breakCurveAtNodes(curPath, selectedNodeIndicesRef.current);
          selectedNodeIndicesRef.current = [];
          didChange = true;
        }
      } else if (action === 'toggle_add_node_mode') {
        addNodeModeRef.current = !addNodeModeRef.current;
        if (!addNodeModeRef.current) setAddNodeHoverPreview(null);
        canvas.defaultCursor = addNodeModeRef.current ? 'crosshair' : 'default';
        syncCurveOverlay(curPath);
        return;
      } else if (action === 'all_to_curve') {
        const allSegIndices = curData.segments.map((s) => s.cmdIndex);
        if (allSegIndices.length > 0) {
          setSegmentsType(curPath, allSegIndices, 'curve');
          didChange = true;
        }
      } else if (action === 'to_line' || action === 'to_curve') {
        const targetType = action === 'to_line' ? 'line' : 'curve';
        let segIndices: number[] = [];
        if (activeSegmentRef.current) {
          segIndices = [activeSegmentRef.current.cmdIndex];
        } else if (selectedNodeIndicesRef.current.length > 0) {
          const selSet = new Set(selectedNodeIndicesRef.current);
          segIndices = curData.segments
            .filter((s) => selSet.has(s.cmdIndex) || selSet.has(s.prevCmdIndex))
            .map((s) => s.cmdIndex);
        } else {
          segIndices = curData.segments.map((s) => s.cmdIndex);
        }
        if (segIndices.length > 0) {
          setSegmentsType(curPath, segIndices, targetType);
          didChange = true;
        }
      } else if (action === 'node_cusp' || action === 'node_smooth' || action === 'node_symmetrical') {
        const nType: CurveNodeType =
          action === 'node_cusp' ? 'cusp' : action === 'node_smooth' ? 'smooth' : 'symmetrical';
        const targetNodes =
          selectedNodeIndicesRef.current.length > 0
            ? selectedNodeIndicesRef.current
            : curData.nodes.map((n) => n.cmdIndex);
        if (targetNodes.length > 0) {
          setNodesType(curPath, targetNodes, nType);
          didChange = true;
        }
      } else if (action === 'reverse_curve') {
        reverseCurveDirection(curPath);
        didChange = true;
      } else if (action === 'close_curve') {
        toggleCloseCurve(curPath);
        didChange = true;
      } else if (action === 'select_all_nodes') {
        selectedNodeIndicesRef.current = curData.nodes.map((n) => n.cmdIndex);
        activeSegmentRef.current = null;
        syncCurveOverlay(curPath);
        return;
      }

      if (didChange) {
        syncCurveOverlay(curPath);
        canvas.requestRenderAll();
        onCanvasModifiedRef.current?.();
        socketService.sendCanvasUpdate(canvas.toJSON(), 'modify');
      }
    });
  }, [onRegisterCurveActionHandler, syncCurveOverlay]);

  // Register keyboard arrow-key nudge handler for Shape Tool curve nodes & segments
  useEffect(() => {
    if (!onRegisterCurveNudgeHandler) return;
    onRegisterCurveNudgeHandler((dx: number, dy: number): boolean => {
      const canvas = fabricRef.current;
      const curPath = activeCurvePathRef.current;
      const curData = curveDataRef.current;
      if (!canvas || activeToolRef.current !== 'shape' || !curPath || !curData) {
        return false;
      }
      if ((curPath as any).isLocked) {
        return true;
      }

      let targetNodeIndices: number[] = [];
      if (selectedNodeIndicesRef.current.length > 0) {
        targetNodeIndices = [...selectedNodeIndicesRef.current];
      } else if (activeSegmentRef.current) {
        const seg = curData.segments.find((s) => s.cmdIndex === activeSegmentRef.current!.cmdIndex);
        if (seg) {
          const validIds = new Set(curData.nodes.map((n) => n.cmdIndex));
          const candidates = new Set<number>();
          if (validIds.has(seg.prevCmdIndex)) candidates.add(seg.prevCmdIndex);
          if (validIds.has(seg.cmdIndex)) candidates.add(seg.cmdIndex);
          for (const n of curData.nodes) {
            if (
              n.pairedCmdIndex !== undefined &&
              (n.pairedCmdIndex === seg.prevCmdIndex || n.pairedCmdIndex === seg.cmdIndex)
            ) {
              candidates.add(n.cmdIndex);
            }
          }
          if (seg.isClosingZ) {
            let startNode: typeof curData.nodes[number] | null = null;
            for (const n of curData.nodes) {
              if (n.isSubpathStart && n.cmdIndex <= seg.prevCmdIndex) {
                startNode = n;
              }
            }
            if (startNode) candidates.add(startNode.cmdIndex);
          }
          targetNodeIndices = Array.from(candidates);
        }
      }

      if (targetNodeIndices.length === 0) {
        return false;
      }

      moveCurveNodes(curPath, targetNodeIndices, dx, dy);
      lockObjForShapeTool(curPath);
      syncCurveOverlay(curPath);
      canvas.requestRenderAll();
      (canvas as any).fire('object:modified', { target: curPath });
      return true;
    });
  }, [onRegisterCurveNudgeHandler, lockObjForShapeTool, syncCurveOverlay]);

  const applyCropRegionToCanvas = useCallback(
    async (region: CropRegion | null) => {
      const canvas = fabricRef.current;
      if (!canvas || !region || region.width < 10 || region.height < 10) return;
      const { x: left, y: top, width, height } = region;
      const rect = { left, top, width, height };

      // CorelDRAW behavior: if specific object(s) are selected, crop ONLY those object(s)
      // and leave every other unselected object on the canvas completely untouched.
      // Fabric.js discards activeObject during mousedown when objects have selectable: false,
      // so we fall back to cropSelectedTargetsRef which preserves the user's crop scope.
      const activeObj = canvas.getActiveObject();
      const canvasObjectsSet = new Set(canvas.getObjects());
      const rawSelectedList: fabric.FabricObject[] = activeObj
        ? activeObj.type === 'activeselection' && typeof (activeObj as any).getObjects === 'function'
          ? [...((activeObj as any).getObjects() as fabric.FabricObject[])]
          : [activeObj]
        : cropSelectedTargetsRef.current;
      const selectedTargets = rawSelectedList.filter(
        (o) =>
          o &&
          canvasObjectsSet.has(o) &&
          o.visible !== false &&
          !(o as any).excludeFromExport &&
          !(o as any).isDimension &&
          !(o as any).isGuideline
      );
      const hasSelectedScope = selectedTargets.length > 0;

      // Disband ActiveSelection first so member objects hold true canvas-scene transforms
      if (activeObj && activeObj.type === 'activeselection') {
        canvas.discardActiveObject();
      }

      const objectsToCrop = hasSelectedScope ? selectedTargets : [...canvas.getObjects()];
      const resultingSelection: fabric.FabricObject[] = [];

      for (const obj of objectsToCrop) {
        if (
          obj.visible === false ||
          (obj as any).excludeFromExport ||
          (obj as any).isDimension ||
          (obj as any).isGuideline
        ) {
          continue;
        }
        const r = obj.getBoundingRect();
        const intersects =
          r.left < left + width &&
          r.left + r.width > left &&
          r.top < top + height &&
          r.top + r.height > top;
        if (!intersects) {
          canvas.remove(obj);
          continue;
        }
        const cropped = await cropObjectToRectTight(obj, rect);
        if (!cropped) {
          canvas.remove(obj);
        } else if (cropped !== obj) {
          const stackIdx = canvas.getObjects().indexOf(obj);
          canvas.remove(obj);
          if (stackIdx >= 0) canvas.insertAt(stackIdx, cropped);
          else canvas.add(cropped);
          if (hasSelectedScope) resultingSelection.push(cropped);
        } else {
          if (hasSelectedScope) resultingSelection.push(obj);
        }
      }

      cropDragRef.current = null;
      cropSelectedTargetsRef.current = [];
      setCropDraftRect(null);
      onUpdateCropToolsConfig?.({ cropRegion: null });

      if (hasSelectedScope && resultingSelection.length === 1) {
        const nextObj = resultingSelection[0];
        nextObj.set({ selectable: true, evented: true });
        nextObj.setCoords();
        canvas.setActiveObject(nextObj);
        onSelectionChange(nextObj);
      } else if (hasSelectedScope && resultingSelection.length > 1) {
        resultingSelection.forEach((o) => {
          o.set({ selectable: true, evented: true });
          o.setCoords();
        });
        const nextSel = new fabric.ActiveSelection(resultingSelection, { canvas });
        canvas.setActiveObject(nextSel);
        onSelectionChange(nextSel);
      } else {
        canvas.discardActiveObject();
        onSelectionChange(null);
      }

      canvas.requestRenderAll();
      onCanvasModified?.();
      socketService.sendCanvasUpdate(canvas.toJSON(), 'modify');
      onSelectTool('pick');
    },
    [onUpdateCropToolsConfig, onCanvasModified, onSelectTool, onSelectionChange]
  );

  // Register Crop Property Bar action handler (Apply / Clear Crop)
  useEffect(() => {
    if (!onRegisterCropActionHandler) return;
    onRegisterCropActionHandler((action: CropActionType) => {
      if (action === 'apply_crop') {
        applyCropRegionToCanvas(cropToolsConfigRef.current?.cropRegion || null);
      } else if (action === 'clear_crop') {
        cropDragRef.current = null;
        setCropDraftRect(null);
        onUpdateCropToolsConfig?.({ cropRegion: null });
        setCadHud(null);
      }
    });
  }, [onRegisterCropActionHandler, applyCropRegionToCanvas, onUpdateCropToolsConfig]);

  // Register Zoom Preset Mode handler (To Page, To Width, To Height, To Fit)
  useEffect(() => {
    if (!onRegisterZoomModeHandler) return;
    onRegisterZoomModeHandler((mode: ZoomPresetMode) => {
      const canvas = fabricRef.current;
      const deskW = deskRef.current?.clientWidth || canvas?.getWidth() || 800;
      const deskH = deskRef.current?.clientHeight || canvas?.getHeight() || 600;
      const cfg = pageConfigRef.current;
      const pageW = Math.max(40, cfg.width || 794);
      const pageH = Math.max(40, cfg.height || 1123);

      if (mode === 'to_fit' && canvas) {
        const objs = canvas.getObjects().filter((o) => o.visible !== false && !(o as any).isGuideline);
        if (objs.length > 0) {
          const curZoom = canvas.getZoom() || 1;
          const vpt = canvas.viewportTransform || [1, 0, 0, 1, 0, 0];
          let minX = Infinity;
          let minY = Infinity;
          let maxX = -Infinity;
          let maxY = -Infinity;
          objs.forEach((o) => {
            const b = o.getBoundingRect();
            const sx1 = (b.left - vpt[4]) / curZoom;
            const sy1 = (b.top - vpt[5]) / curZoom;
            const sx2 = (b.left + b.width - vpt[4]) / curZoom;
            const sy2 = (b.top + b.height - vpt[5]) / curZoom;
            minX = Math.min(minX, sx1);
            minY = Math.min(minY, sy1);
            maxX = Math.max(maxX, sx2);
            maxY = Math.max(maxY, sy2);
          });
          const cw = Math.max(20, maxX - minX);
          const ch = Math.max(20, maxY - minY);
          const nextZoom = Math.max(
            0.05,
            Math.min(4096, Number(Math.min((deskW * 0.82) / cw, (deskH * 0.82) / ch).toFixed(4)))
          );
          const centerX = (minX + maxX) / 2;
          const centerY = (minY + maxY) / 2;
          setPan({
            x: Math.round(deskW / 2 - centerX * nextZoom),
            y: Math.round(deskH / 2 - centerY * nextZoom),
          });
          onZoomChange(nextZoom);
          return;
        }
      }

      if (mode === 'to_width') {
        const nextZoom = Math.max(
          0.05,
          Math.min(4096, Number(((deskW * 0.92) / pageW).toFixed(4)))
        );
        setPan({
          x: Math.round((deskW - pageW * nextZoom) / 2),
          y: Math.round(
            pageH * nextZoom < deskH ? (deskH - pageH * nextZoom) / 2 : 24
          ),
        });
        onZoomChange(nextZoom);
        return;
      }

      if (mode === 'to_height') {
        const nextZoom = Math.max(
          0.05,
          Math.min(4096, Number(((deskH * 0.92) / pageH).toFixed(4)))
        );
        setPan({
          x: Math.round((deskW - pageW * nextZoom) / 2),
          y: Math.round((deskH - pageH * nextZoom) / 2),
        });
        onZoomChange(nextZoom);
        return;
      }

      // Default / 'to_page' (and empty-canvas 'to_fit')
      const nextZoom = Math.max(
        0.05,
        Math.min(4096, Number(Math.min((deskW * 0.9) / pageW, (deskH * 0.9) / pageH).toFixed(4)))
      );
      setPan({
        x: Math.round((deskW - pageW * nextZoom) / 2),
        y: Math.round((deskH - pageH * nextZoom) / 2),
      });
      onZoomChange(nextZoom);
    });
  }, [onRegisterZoomModeHandler, onZoomChange]);

  // Mouse handlers for drawing vector shapes and panning
  const handleMouseDown = useCallback(
    (opt: any) => {
      const canvas = fabricRef.current;
      if (!canvas) return;

      const evt = opt.e as MouseEvent;
      const pointer = canvas.getScenePoint(evt);

      // PowerClip container selection mode
      if (powerClipPicking) {
        const target = opt.target;
        if (target && onPickPowerClipContainer) {
          onPickPowerClipContainer(target);
        }
        return;
      }

      // Fit Text to Path target selection mode
      if (fitTextPicking) {
        const target = opt.target;
        if (target && onPickFitTextPath) {
          onPickFitTextPath(target);
        }
        return;
      }

      // Interactive Import Placement mode: start drag-to-window tracking (or wait for double-click original size)
      if (pendingImportRef.current) {
        if (evt.button !== 0) return;
        const curSnap = snapConfigRef.current;
        const curZoom = zoomLevelRef.current || 1;
        let sx = pointer.x;
        let sy = pointer.y;
        if (curSnap?.enabled) {
          const osnap = findNearestOsnapPoint(
            pointer.x,
            pointer.y,
            canvas.getObjects(),
            null,
            pageConfigRef.current,
            curSnap,
            curZoom,
            null
          );
          if (osnap) {
            sx = osnap.x;
            sy = osnap.y;
          }
        }
        importDragRef.current = {
          startX: sx,
          startY: sy,
          currX: sx,
          currY: sy,
          didDrag: false,
          freeStretch: evt.shiftKey,
        };
        return;
      }

      // Pan with middle mouse button or Pan tool
      if (evt.button === 1 || activeTool === 'pan') {
        isPanningRef.current = true;
        lastPanPosRef.current = { x: evt.clientX, y: evt.clientY };
        canvas.defaultCursor = 'grabbing';
        (canvas as any)._currentTransform = null;
        canvas.requestRenderAll();
        return;
      }

      // Zoom tool interactions (left click, right click zoom back, drag window) are handled cleanly in capture-phase / window handlers
      if (activeTool === 'zoom') {
        return;
      }

      setHoverSnapMarker(null);
      const currentSnap = snapConfigRef.current;
      const curZoom = zoomLevelRef.current || 1;

      const resolveSnappedPoint = (
        rawPt: { x: number; y: number },
        perpOrigin?: { x: number; y: number } | null
      ) => {
        if (!currentSnap?.enabled) return { x: rawPt.x, y: rawPt.y };
        const osnap = findNearestOsnapPoint(
          rawPt.x,
          rawPt.y,
          canvas.getObjects(),
          activeTempShapeRef.current,
          pageConfigRef.current,
          currentSnap,
          curZoom,
          perpOrigin
        );
        return osnap ? { x: osnap.x, y: osnap.y } : { x: rawPt.x, y: rawPt.y };
      };

      // Shape Tool (F10): Manual Add Node Anywhere + Bezier Handle + Node + Segment + Multi-Path Direct Edit + Window Selection
      if (activeTool === 'shape') {
        (canvas as any)._currentTransform = null;
        canvas.selection = false;
        const curPath = activeCurvePathRef.current;
        const curData = curveDataRef.current;
        const hitTol = 14 / curZoom;

        if (curPath) lockObjForShapeTool(curPath);

        const startDragFromHit = (
          targetPath: fabric.Path,
          hit: NonNullable<ReturnType<typeof hitTestCurveTargets>>,
          preserveMultiSelect: boolean
        ) => {
          lockObjForShapeTool(targetPath);
          if (targetPath !== curPath) {
            canvas.setActiveObject(targetPath);
            onSelectionChange(targetPath);
            selectedNodeIndicesRef.current = [];
          }
          if (hit.kind === 'handle') {
            selectedNodeIndicesRef.current = [hit.node.cmdIndex];
            activeSegmentRef.current = null;
            curveDragRef.current = {
              mode: 'handle',
              nodeCmdIndex: hit.node.cmdIndex,
              which: hit.which,
              didMutate: false,
            };
            syncCurveOverlay(targetPath);
            return;
          }
          if (hit.kind === 'node') {
            if (preserveMultiSelect && evt.shiftKey) {
              const exists = selectedNodeIndicesRef.current.includes(hit.node.cmdIndex);
              selectedNodeIndicesRef.current = exists
                ? selectedNodeIndicesRef.current.filter((id) => id !== hit.node.cmdIndex)
                : [...selectedNodeIndicesRef.current, hit.node.cmdIndex];
            } else if (!preserveMultiSelect || !selectedNodeIndicesRef.current.includes(hit.node.cmdIndex)) {
              selectedNodeIndicesRef.current = [hit.node.cmdIndex];
            }
            activeSegmentRef.current = null;
            curveDragRef.current = {
              mode: 'node',
              lastX: pointer.x,
              lastY: pointer.y,
              startX: pointer.x,
              startY: pointer.y,
              origNodeX: hit.node.x,
              origNodeY: hit.node.y,
              primaryCmdIndex: hit.node.cmdIndex,
              didMutate: false,
            };
            syncCurveOverlay(targetPath);
            return;
          }
          selectedNodeIndicesRef.current = [];
          activeSegmentRef.current = { cmdIndex: hit.segHit.seg.cmdIndex, t: hit.segHit.t };
          curveDragRef.current = {
            mode: 'segment',
            cmdIndex: hit.segHit.seg.cmdIndex,
            t: hit.segHit.t,
            didMutate: false,
          };
          syncCurveOverlay(targetPath);
        };

        if (curPath && curData) {
          const hitCur = hitTestCurveTargets(curData, pointer.x, pointer.y, curZoom, selectedNodeIndicesRef.current);

          // 0. Manual Add-Node Mode (or Alt+Click on segment): add point on segment immediately
          if (
            (addNodeModeRef.current || evt.altKey) &&
            (!hitCur || hitCur.kind === 'segment')
          ) {
            const segHit =
              hitCur?.kind === 'segment'
                ? hitCur.segHit
                : findClosestSegmentHit(curData, pointer.x, pointer.y, 16 / curZoom);
            if (segHit) {
              const inserted = addNodeOnPath(curPath, segHit.seg.cmdIndex, segHit.t);
              if (inserted !== null) {
                selectedNodeIndicesRef.current = [inserted];
                activeSegmentRef.current = null;
                setAddNodeHoverPreview(null);
                syncCurveOverlay(curPath);
                canvas.requestRenderAll();
                onCanvasModified?.();
                socketService.sendCanvasUpdate(canvas.toJSON(), 'modify');
              }
              return;
            }
          }

          // 1. Hit-test Nodes, Visible Handles, and Segments on currently active curve
          if (hitCur) {
            startDragFromHit(curPath, hitCur, true);
            return;
          }
        }

        // 2. Direct Multi-Path Node / Handle / Segment Picking across any visible editable curve or vector shape
        const candidates = [...canvas.getObjects()]
          .reverse()
          .filter((o) => o !== curPath && o.visible !== false && isEditableShapeTarget(o));
        for (const candidate of candidates) {
          const br = typeof candidate.getBoundingRect === 'function' ? candidate.getBoundingRect() : null;
          if (
            br &&
            (pointer.x < br.left - hitTol ||
              pointer.x > br.left + br.width + hitTol ||
              pointer.y < br.top - hitTol ||
              pointer.y > br.top + br.height + hitTol)
          ) {
            continue;
          }
          if (candidate.type === 'path') {
            const cData = extractEditableCurveData(candidate as fabric.Path);
            const cHit = hitTestCurveTargets(cData, pointer.x, pointer.y, curZoom, []);
            if (cHit) {
              startDragFromHit(candidate as fabric.Path, cHit, false);
              canvas.requestRenderAll();
              return;
            }
          } else {
            const previewCurve = convertObjectToCurves(candidate);
            if (previewCurve) {
              const cData = extractEditableCurveData(previewCurve);
              const cHit = hitTestCurveTargets(cData, pointer.x, pointer.y, curZoom, []);
              if (cHit) {
                const committed = convertToEditableCurveInPlace(canvas, candidate);
                if (committed) {
                  const committedData = extractEditableCurveData(committed);
                  const committedHit = hitTestCurveTargets(committedData, pointer.x, pointer.y, curZoom, []) || cHit;
                  startDragFromHit(committed, committedHit, false);
                  canvas.requestRenderAll();
                  return;
                }
              }
            }
          }
        }

        // 3. Start Window Selection (marquee box) unconditionally on drag;
        // if user only clicks (< 4px drag) on another object or open-curve extension, handle it on mouse:up!
        const target = resolveEventTarget(canvas, evt, opt);
        if (target) lockObjForShapeTool(target);
        curveDragRef.current = {
          mode: 'marquee',
          startX: pointer.x,
          startY: pointer.y,
          clickedTarget: target,
        };
        setCurveMarquee({ x1: pointer.x, y1: pointer.y, x2: pointer.x, y2: pointer.y });
        return;
      }

      if (evt.button === 0 && (activeTool === 'pick' || activeTool === 'freehand_pick')) {
        if (lassoSelectionRef.current && !lassoSelectionRef.current.isHolding) {
          cancelLassoSelection();
        }
        if (activeTool === 'freehand_pick' && !opt.target) {
          const startPt = { x: pointer.x, y: pointer.y };
          lassoSelectionRef.current = {
            points: [startPt],
            mode: 'freehand',
            cursor: startPt,
            startScreen: { x: evt.clientX, y: evt.clientY },
            startScene: startPt,
            isHolding: true,
            didFreehandDrag: false,
            additive: evt.shiftKey,
          };
          canvas.skipTargetFind = true;
          canvas.selection = false;
          (canvas as any)._groupSelector = null;
          return;
        }
        if (opt.target && pickDownMetaRef.current) {
          pickDownMetaRef.current.hadTarget = true;
          pickDownMetaRef.current.targetBefore = opt.target;
          if (opt.transform?.corner || (canvas as any)._currentTransform?.corner) {
            pickDownMetaRef.current.hadTransformCorner = true;
          }
        }
      }

      // Point-Grab Tracking: Detect if user grabbed a specific node/midpoint/center/quadrant of the target
      // (Skip if clicking a resize/rotation handle transform corner; recenter guideline pivot on initial selection click)
      if ((activeTool === 'pick' || activeTool === 'freehand_pick') && opt.target && !opt.transform?.corner) {
        const target = opt.target;
        if ((target as any).isGuideline) {
          if (canvas.getActiveObject() !== target) {
            const rad = ((target.angle || 0) * Math.PI) / 180;
            const ux = Math.cos(rad);
            const uy = Math.sin(rad);
            const cx = target.left || 0;
            const cy = target.top || 0;
            const proj = (pointer.x - cx) * ux + (pointer.y - cy) * uy;
            target.set({
              left: cx + proj * ux,
              top: cy + proj * uy,
            });
            target.setCoords();
          }
          grabbedPointRef.current = null;
          dragOriginRef.current = {
            left: target.left || 0,
            top: target.top || 0,
            baseX: target.left || 0,
            baseY: target.top || 0,
          };
        } else {
          if (typeof target.setCoords === 'function') target.setCoords();
          const fPoints = extractObjectFeaturePoints(target);
          let closest: { pt: any; dist: number } | null = null;
          const grabRadius = Math.min(28, Math.max(8, 18 / curZoom));
          for (const pt of fPoints) {
            const d = Math.hypot(pt.x - pointer.x, pt.y - pointer.y);
            if (d <= grabRadius && (!closest || d < closest.dist)) {
              closest = { pt, dist: d };
            }
          }
          if (closest) {
            grabbedPointRef.current = {
              type: closest.pt.type,
              label: closest.pt.label,
              offsetFromOrigin: {
                dx: closest.pt.x - (target.left || 0),
                dy: closest.pt.y - (target.top || 0),
              },
            };
            dragOriginRef.current = {
              left: target.left || 0,
              top: target.top || 0,
              baseX: closest.pt.x,
              baseY: closest.pt.y,
            };
          } else {
            grabbedPointRef.current = null;
            const c = target.getCenterPoint ? target.getCenterPoint() : { x: pointer.x, y: pointer.y };
            dragOriginRef.current = {
              left: target.left || 0,
              top: target.top || 0,
              baseX: c.x,
              baseY: c.y,
            };
          }
        }
      } else {
        grabbedPointRef.current = null;
        dragOriginRef.current = null;
      }

      // Eyedropper tool click
      if (activeTool === 'eyedropper') {
        const subTarget = opt?.subTargets && opt.subTargets.length > 0 ? opt.subTargets[0] : null;
        const target = resolveEventTarget(canvas, evt, opt);
        if (target) {
          const { fill, stroke } = extractObjectColors(target, canvas, evt, subTarget);
          if (onSampleColors) {
            onSampleColors(fill, stroke);
          } else {
            onUpdateProperties({ fill, stroke });
          }
          setCadHud(null);
          if (!evt.shiftKey) {
            onSelectTool('pick');
          }
        }
        return;
      }

      // Interactive Fill Tool (G): Drag across any object to draw fountain fill, or drag ■ start / ■ end / ◆ midpoint handles live
      if (activeTool === 'gradient') {
        (canvas as any)._currentTransform = null;
        (canvas as any)._groupSelector = null;

        const curOv = interactiveFillOverlayRef.current;
        const hitTol = Math.max(10, 14 / curZoom);
        if (curOv && curOv.config.mode !== 'none' && curOv.config.mode !== 'uniform') {
          const hs = getInteractiveFillHandlesScene(curOv.target, curOv.config);
          const checkList: { id: 'start' | 'end' | 'mid'; pt: { x: number; y: number } }[] = [
            { id: 'start', pt: hs.start },
            { id: 'end', pt: hs.end },
            { id: 'mid', pt: hs.mid },
          ];
          for (const hItem of checkList) {
            if (Math.hypot(pointer.x - hItem.pt.x, pointer.y - hItem.pt.y) <= hitTol) {
              interactiveFillDragRef.current = {
                target: curOv.target,
                handle: hItem.id,
                config: { ...curOv.config },
                startPt: { x: pointer.x, y: pointer.y },
                didDrag: false,
              };
              setInteractiveFillOverlay({
                ...curOv,
                activeHandle: hItem.id,
              });
              return;
            }
          }
        }

        const target = resolveEventTarget(canvas, evt, opt);
        if (
          target &&
          !(target as any).isGuideline &&
          !(target as any).isDimension &&
          target.type !== 'activeselection'
        ) {
          target.set({
            selectable: false,
            hasControls: false,
            hasBorders: false,
            lockMovementX: true,
            lockMovementY: true,
          });
          canvas.setActiveObject(target);
          onSelectionChange(target);
          const baseCfg = extractInteractiveFillConfig(
            target,
            currentFill && currentFill !== 'transparent' ? currentFill : '#00a651'
          );
          const startNorm = sceneToInteractiveFillNorm(target, pointer.x, pointer.y);
          interactiveFillDragRef.current = {
            target,
            handle: 'draw',
            config: {
              ...baseCfg,
              mode:
                baseCfg.mode === 'none' || baseCfg.mode === 'uniform'
                  ? 'linear'
                  : baseCfg.mode,
              startX: startNorm.nx,
              startY: startNorm.ny,
              endX: baseCfg.endX,
              endY: baseCfg.endY,
            },
            startPt: { x: pointer.x, y: pointer.y },
            didDrag: false,
          };
          setInteractiveFillOverlay({
            target,
            config: baseCfg,
            activeHandle: null,
          });
          onInteractiveFillChange?.(baseCfg);
          canvas.requestRenderAll();
        } else {
          interactiveFillDragRef.current = null;
          setInteractiveFillOverlay(null);
          canvas.discardActiveObject();
          onSelectionChange(null);
          canvas.requestRenderAll();
        }
        return;
      }

      // Artistic Text Tool click (click anywhere for clean cursor, click existing text to edit, Esc or outside click finishes)
      if (activeTool === 'text') {
        const curActive = canvas.getActiveObject() as any;
        const hitTarget = resolveEventTarget(canvas, evt, opt);

        if (curActive && curActive.isEditing) {
          if (hitTarget === curActive) {
            return;
          }
          if (typeof curActive.exitEditing === 'function') {
            curActive.exitEditing();
          }
          if (hitTarget && (hitTarget.type === 'i-text' || hitTarget.type === 'text' || hitTarget.type === 'textbox')) {
            canvas.setActiveObject(hitTarget);
            if (typeof (hitTarget as any).enterEditing === 'function') {
              (hitTarget as any).enterEditing();
            }
            onSelectionChange(hitTarget);
            canvas.requestRenderAll();
            return;
          }
          if (curActive.canvas && typeof curActive.text === 'string' && curActive.text.length > 0) {
            curActive.setCoords();
            canvas.setActiveObject(curActive);
            onSelectionChange(curActive);
            canvas.requestRenderAll();
            return;
          }
        }

        if (hitTarget && (hitTarget.type === 'i-text' || hitTarget.type === 'text' || hitTarget.type === 'textbox')) {
          canvas.setActiveObject(hitTarget);
          if (typeof (hitTarget as any).enterEditing === 'function') {
            (hitTarget as any).enterEditing();
          }
          onSelectionChange(hitTarget);
          canvas.requestRenderAll();
          return;
        }

        const startPt = resolveSnappedPoint(pointer);
        const iText = new fabric.IText('', {
          left: startPt.x,
          top: startPt.y,
          originX: 'left',
          originY: 'top',
          fontFamily: properties.fontFamily || 'Montserrat',
          fontSize: properties.fontSize || 24,
          fontWeight: (properties.fontWeight as any) || 'normal',
          fontStyle: (properties.fontStyle as any) || 'normal',
          underline: !!properties.underline,
          linethrough: !!properties.linethrough,
          textAlign: (properties.textAlign as any) || 'left',
          charSpacing: properties.charSpacing || 0,
          lineHeight: properties.lineHeight || 1.16,
          textBackgroundColor: properties.textBackgroundColor || 'transparent',
          fill: '#000000',
          cursorColor: '#000000',
          cursorWidth: 1.5,
          stroke: undefined,
          strokeWidth: 0,
        });
        ensureObjectId(iText, 'Artistic Text');
        if (isPowerClipEditing) {
          (iText as any).isPowerClipContent = true;
        }
        canvas.add(iText);
        canvas.setActiveObject(iText);
        iText.enterEditing();
        onSelectionChange(iText);
        canvas.renderAll();
        return;
      }

      // 3-Point Curve Tool (Drag P1->P2 or Click P1->Click P2, then Move & Click P3 apex)
      if (activeTool === 'curve_3p') {
        if (evt.button !== 0) return;
        const st = curve3pStepRef.current;
        if (!st) {
          const p1 = resolveSnappedPoint(pointer);
          curve3pStepRef.current = { p1, p2: p1, phase: 'chord' };
          setCurve3pOverlay({ p1, p2: p1, apex: null });
          setCadHud({ x: p1.x, y: p1.y, text: 'Drag or click end point P2' });
          return;
        }
        if (st.phase === 'chord') {
          const orthoActive = isOrthoActive(currentSnap, evt.shiftKey);
          const otrack = resolveDrawingPointWithOtrack(
            st.p1,
            pointer,
            canvas.getObjects(),
            activeTempShapeRef.current,
            pageConfigRef.current,
            currentSnap,
            curZoom,
            orthoActive,
            undefined,
            'c3p'
          );
          const p2 = otrack.point;
          curve3pStepRef.current = { p1: st.p1, p2, phase: 'apex' };
          setCurve3pOverlay({ p1: st.p1, p2, apex: p2 });
          setActivePolarGuide(null);
          setActiveSnapLines([]);
          setActiveSnapMarkers([]);
          setCadHud({ x: p2.x, y: p2.y, text: 'Move to bow arc & click P3' });
          return;
        }
        if (st.phase === 'apex' && st.p2) {
          const apex = resolveSnappedPoint(pointer);
          const p1 = st.p1;
          const p2 = st.p2;
          const cx = 2 * apex.x - 0.5 * (p1.x + p2.x);
          const cy = 2 * apex.y - 0.5 * (p1.y + p2.y);
          const d = `M ${p1.x} ${p1.y} Q ${cx.toFixed(2)} ${cy.toFixed(2)} ${p2.x} ${p2.y}`;
          const pathObj = new fabric.Path(d, {
            fill: 'transparent',
            stroke: currentStroke && currentStroke !== 'transparent' ? currentStroke : '#000000',
            strokeWidth: properties.strokeWidth && properties.strokeWidth > 0 ? properties.strokeWidth : 0.25,
            strokeUniform: true,
            selectable: false,
            evented: false,
            hasControls: false,
          });
          (pathObj as any).isCurve = true;
          ensureObjectId(pathObj, '3-Point Curve');
          if (isPowerClipEditing) {
            (pathObj as any).isPowerClipContent = true;
          }
          disableObjectCaching(pathObj);
          canvas.add(pathObj);
          pathObj.setCoords();
          canvas.discardActiveObject();
          curve3pStepRef.current = null;
          setCurve3pOverlay(null);
          setActivePolarGuide(null);
          setCadHud(null);
          canvas.requestRenderAll();
          onCanvasModifiedRef.current?.();
          socketService.sendCanvasUpdate(canvas.toJSON(), 'add', (pathObj as any).id, pathObj.toJSON());
          return;
        }
      }

      // Freehand Drawing Tool (F5): Snaps start & end points to endpoints and closes loops into filled vector paths
      if (activeTool === 'freehand') {
        if (evt.button !== 0) return;
        canvas.discardActiveObject();
        onSelectionChange(null);

        const endpointTol = Math.min(22, Math.max(5, 13 / curZoom));
        const openEndSnap = findNearestFreehandEndpoint(
          pointer.x,
          pointer.y,
          canvas.getObjects(),
          endpointTol
        );
        const osnap =
          !openEndSnap && currentSnap?.enabled
            ? findNearestOsnapPoint(
                pointer.x,
                pointer.y,
                canvas.getObjects(),
                null,
                pageConfigRef.current,
                currentSnap,
                curZoom
              )
            : null;

        const startPt = openEndSnap
          ? { x: openEndSnap.x, y: openEndSnap.y }
          : osnap
          ? { x: osnap.x, y: osnap.y }
          : { x: pointer.x, y: pointer.y };

        freehandDrawRef.current = {
          points: [startPt],
          totalLen: 0,
          closeToStart: false,
          closeExistingPath: false,
          snappedEndPt: null,
          startSnap: openEndSnap,
          endSnap: null,
        };
        setFreehandPreview({
          points: [startPt],
          closeToStart: false,
          closeExistingPath: false,
          snapTarget: openEndSnap
            ? { x: startPt.x, y: startPt.y, label: openEndSnap.label }
            : osnap
            ? { x: startPt.x, y: startPt.y, label: osnap.label }
            : null,
        });
        if (openEndSnap || osnap) {
          setActiveSnapMarkers([
            {
              id: `fh-start-snap-${Math.round(startPt.x)}-${Math.round(startPt.y)}`,
              x: startPt.x,
              y: startPt.y,
              type: openEndSnap ? 'node' : osnap!.type,
              label: openEndSnap ? openEndSnap.label : osnap!.label,
            },
          ]);
        } else {
          setActiveSnapMarkers([]);
        }
        return;
      }

      // Interactive Bezier, Pen, B-Spline & Polyline Tools
      if (['bezier', 'pen', 'b_spline', 'polyline'].includes(activeTool)) {
        if (evt.button !== 0) return;
        const prevNodes = bezierNodesRef.current;
        const prevNode = prevNodes.length > 0 ? prevNodes[prevNodes.length - 1] : null;
        const firstNode = prevNodes.length > 0 ? prevNodes[0] : null;
        const minCloseCount = activeTool === 'b_spline' ? 3 : 2;

        // Click on start node closes & finishes the curve automatically while keeping tool active
        if (firstNode && prevNodes.length >= minCloseCount && Math.hypot(pointer.x - firstNode.x, pointer.y - firstNode.y) <= 10 / curZoom) {
          if (bezierPreviewRef.current) {
            canvas.remove(bezierPreviewRef.current);
            bezierPreviewRef.current = null;
          }
          const finalD =
            activeTool === 'b_spline'
              ? buildBSplinePathD(prevNodes, true)
              : buildPolylineOrBezierPathD(prevNodes, true);
          const closedPath = new fabric.Path(finalD, {
            fill: currentFill,
            stroke: currentStroke || '#000000',
            strokeWidth: properties.strokeWidth ?? 0.25,
            strokeUniform: true,
            selectable: false,
            evented: false,
            hasControls: false,
          });
          (closedPath as any).isCurve = true;
          const ntMap: Record<number, CurveNodeType> = {};
          prevNodes.forEach((n, idx) => {
            if (activeTool === 'b_spline' || n.outX !== undefined || n.inX !== undefined) ntMap[idx] = 'symmetrical';
          });
          (closedPath as any).nodeTypes = ntMap;
          const label =
            activeTool === 'b_spline' ? 'B-Spline' : activeTool === 'polyline' ? 'Polyline' : 'Bezier Curve';
          ensureObjectId(closedPath, label);
          if (isPowerClipEditing) {
            (closedPath as any).isPowerClipContent = true;
          }
          disableObjectCaching(closedPath);
          canvas.add(closedPath);
          closedPath.setCoords();
          canvas.discardActiveObject();
          bezierNodesRef.current = [];
          isDraggingBezierHandleRef.current = false;
          bezierLastClickSameSpotRef.current = false;
          setBezierPenPreview(null);
          setBezierRubberBand(null);
          setActivePolarGuide(null);
          setHoverSnapMarker(null);
          setCadHud(null);
          canvas.requestRenderAll();
          onCanvasModifiedRef.current?.();
          socketService.sendCanvasUpdate(canvas.toJSON(), 'add', (closedPath as any).id, closedPath.toJSON());
          return;
        }

        // Ignore duplicate clicks at the same vertex so fast double-clicking finishes cleanly without adding a zero-length spike
        if (prevNode && Math.hypot(pointer.x - prevNode.x, pointer.y - prevNode.y) <= 6 / curZoom) {
          bezierLastClickSameSpotRef.current = true;
          return;
        }
        bezierLastClickSameSpotRef.current = false;

        const orthoActive = isOrthoActive(currentSnap, evt.shiftKey);
        let nextPt = { x: pointer.x, y: pointer.y };
        if (prevNode) {
          const otrack = resolveDrawingPointWithOtrack(
            prevNode,
            pointer,
            canvas.getObjects(),
            bezierPreviewRef.current,
            pageConfigRef.current,
            currentSnap,
            curZoom,
            orthoActive,
            prevNodes.map((n, idx) => ({
              x: n.x,
              y: n.y,
              label: idx === 0 ? 'Start Point' : 'Node',
              type: 'node',
            })),
            'bezier'
          );
          nextPt = otrack.point;
        } else if (currentSnap?.enabled) {
          const osnap = findNearestOsnapPoint(
            pointer.x,
            pointer.y,
            canvas.getObjects(),
            bezierPreviewRef.current,
            pageConfigRef.current,
            currentSnap,
            curZoom
          );
          if (osnap) nextPt = { x: osnap.x, y: osnap.y };
        }
        setActiveSnapLines([]);
        setActiveSnapMarkers([]);

        if (prevNode && Math.hypot(nextPt.x - prevNode.x, nextPt.y - prevNode.y) < 1 / curZoom) {
          bezierLastClickSameSpotRef.current = true;
          return;
        }

        bezierNodesRef.current.push({ x: nextPt.x, y: nextPt.y });
        isDraggingBezierHandleRef.current = activeTool === 'bezier' || activeTool === 'pen';
        setBezierPenPreview({
          nodes: [...bezierNodesRef.current],
          cursorPt: nextPt,
          closeHighlight: false,
        });

        const nodes = bezierNodesRef.current;
        if (nodes.length > 1) {
          const pathStr =
            activeTool === 'b_spline'
              ? buildBSplinePathD(nodes, false)
              : buildPolylineOrBezierPathD(nodes, false);
          if (bezierPreviewRef.current) canvas.remove(bezierPreviewRef.current);
          const pathObj = new fabric.Path(pathStr, {
            fill: 'transparent',
            stroke: currentStroke && currentStroke !== 'transparent' ? currentStroke : '#000000',
            strokeWidth: properties.strokeWidth && properties.strokeWidth > 0 ? properties.strokeWidth : 0.25,
            strokeUniform: true,
            selectable: false,
            evented: false,
            hasControls: false,
          });
          (pathObj as any).isCurve = true;
          const label =
            activeTool === 'b_spline' ? 'B-Spline' : activeTool === 'polyline' ? 'Polyline' : `Curve ${nodes.length}`;
          ensureObjectId(pathObj, label);
          bezierPreviewRef.current = pathObj;
          canvas.add(pathObj);
          canvas.requestRenderAll();
        }
        return;
      }

      // Interactive Crop Tool (Create marquee, Drag to Move, or Drag 8 Handles to Resize)
      if (activeTool === 'crop') {
        const curActiveObj = canvas.getActiveObject();
        if (curActiveObj) {
          const members: fabric.FabricObject[] =
            curActiveObj.type === 'activeselection' && typeof (curActiveObj as any).getObjects === 'function'
              ? [...((curActiveObj as any).getObjects() as fabric.FabricObject[])]
              : [curActiveObj];
          const validMembers = members.filter(
            (o) =>
              o &&
              o.visible !== false &&
              !(o as any).excludeFromExport &&
              !(o as any).isDimension &&
              !(o as any).isGuideline
          );
          if (validMembers.length > 0) {
            cropSelectedTargetsRef.current = validMembers;
          }
        }
        const curRegion = cropToolsConfigRef.current?.cropRegion;
        const tol = 10 / curZoom;
        if (curRegion) {
          const { x, y, width: w, height: h } = curRegion;
          const handles: { id: string; hx: number; hy: number }[] = [
            { id: 'nw', hx: x, hy: y },
            { id: 'n', hx: x + w / 2, hy: y },
            { id: 'ne', hx: x + w, hy: y },
            { id: 'e', hx: x + w, hy: y + h / 2 },
            { id: 'se', hx: x + w, hy: y + h },
            { id: 's', hx: x + w / 2, hy: y + h },
            { id: 'sw', hx: x, hy: y + h },
            { id: 'w', hx: x, hy: y + h / 2 },
          ];
          const hitHandle = handles.find((hd) => Math.hypot(pointer.x - hd.hx, pointer.y - hd.hy) <= tol);
          if (hitHandle) {
            cropDragRef.current = {
              mode: 'handle',
              handle: hitHandle.id,
              startX: pointer.x,
              startY: pointer.y,
              orig: { ...curRegion },
            };
            return;
          }
          if (pointer.x >= x && pointer.x <= x + w && pointer.y >= y && pointer.y <= y + h) {
            cropDragRef.current = {
              mode: 'move',
              startX: pointer.x,
              startY: pointer.y,
              orig: { ...curRegion },
            };
            return;
          }
        }
        const startPt = resolveSnappedPoint(pointer);
        cropDragRef.current = {
          mode: 'create',
          startX: startPt.x,
          startY: startPt.y,
          rawStartX: pointer.x,
          rawStartY: pointer.y,
          hadRegionBefore: Boolean(curRegion),
        };
        setCropDraftRect({ x: startPt.x, y: startPt.y, width: 1, height: 1 });
        return;
      }

      // Knife Tool (Start cut line)
      if (activeTool === 'knife') {
        const startPt = resolveSnappedPoint(pointer);
        knifeStartRef.current = startPt;
        setKnifePreviewLine({ x1: startPt.x, y1: startPt.y, x2: startPt.x, y2: startPt.y });
        return;
      }

      // Eraser Tool (Start interactive nib stroke)
      if (activeTool === 'eraser') {
        eraserTrailRef.current = [{ x: pointer.x, y: pointer.y }];
        setEraserTrailPreview([{ x: pointer.x, y: pointer.y }]);
        return;
      }

      // Shape drawing tools (Rectangle, Ellipse, Polygon, Star, 3-Point Ellipse) with OSNAP start point
      if (['rectangle', 'ellipse', 'polygon', 'star', 'ellipse3p'].includes(activeTool)) {
        const startPt = resolveSnappedPoint(pointer);
        isDrawingShapeRef.current = true;
        shapeStartRef.current = startPt;
        lastDrawnPointRef.current = startPt;

        let newShape: fabric.FabricObject;
        const sw = properties.strokeWidth ?? 0.25;

        if (activeTool === 'rectangle') {
          newShape = new fabric.Rect({
            left: startPt.x - sw / 2,
            top: startPt.y - sw / 2,
            originX: 'left',
            originY: 'top',
            width: 1,
            height: 1,
            fill: currentFill,
            stroke: currentStroke || '#000000',
            strokeWidth: sw,
            strokeUniform: true,
            rx: properties.rx || 0,
            ry: properties.ry || 0,
          });
          ensureObjectId(newShape, 'Rectangle');
        } else if (activeTool === 'ellipse' || activeTool === 'ellipse3p') {
          newShape = new fabric.Ellipse({
            left: startPt.x - sw / 2,
            top: startPt.y - sw / 2,
            originX: 'left',
            originY: 'top',
            rx: 1,
            ry: 1,
            fill: currentFill,
            stroke: currentStroke || '#000000',
            strokeWidth: sw,
            strokeUniform: true,
          });
          ensureObjectId(newShape, 'Ellipse');
        } else if (activeTool === 'star') {
          const starPts = createStarPoints(5, 40, 20);
          newShape = new fabric.Polygon(starPts, {
            left: startPt.x - sw / 2,
            top: startPt.y - sw / 2,
            originX: 'left',
            originY: 'top',
            fill: currentFill,
            stroke: currentStroke || '#000000',
            strokeWidth: sw,
            strokeUniform: true,
          });
          ensureObjectId(newShape, 'Star');
        } else {
          const polyPts = createPolygonPoints(6, 40);
          newShape = new fabric.Polygon(polyPts, {
            left: startPt.x - sw / 2,
            top: startPt.y - sw / 2,
            originX: 'left',
            originY: 'top',
            fill: currentFill,
            stroke: currentStroke || '#000000',
            strokeWidth: sw,
            strokeUniform: true,
          });
          ensureObjectId(newShape, 'Polygon');
        }

        activeTempShapeRef.current = newShape;
        canvas.add(newShape);
        canvas.renderAll();
        return;
      }

      // Angular Dimension Tool (3-click: Vertex -> Ray 1 -> Ray 2)
      if (activeTool === 'angular_dimension') {
        const curStep = angularStepRef.current;
        const osnap = currentSnap?.enabled
          ? findNearestOsnapPoint(pointer.x, pointer.y, canvas.getObjects(), null, pageConfigRef.current, currentSnap, curZoom, curStep?.vertex || null)
          : null;
        const orthoActive = isOrthoActive(currentSnap, evt.shiftKey);
        const pt = curStep?.vertex
          ? projectPointWithOrthoAndOsnap(curStep.vertex, pointer, osnap ? { x: osnap.x, y: osnap.y } : null, orthoActive, !!currentSnap?.enabled, curZoom).point
          : osnap
          ? { x: osnap.x, y: osnap.y }
          : { x: pointer.x, y: pointer.y };
        if (!curStep) {
          angularStepRef.current = { vertex: pt };
          setDimOverlay({ kind: 'angular', vx: pt.x, vy: pt.y, cursor: pt });
          return;
        }
        if (!curStep.p1) {
          if (Math.hypot(pt.x - curStep.vertex.x, pt.y - curStep.vertex.y) < 4) return;
          curStep.p1 = pt;
          setDimOverlay({
            kind: 'angular',
            vx: curStep.vertex.x,
            vy: curStep.vertex.y,
            p1: pt,
            cursor: pt,
          });
          return;
        }
        if (Math.hypot(pt.x - curStep.vertex.x, pt.y - curStep.vertex.y) < 4) return;
        const angObj = createAngularDimensionObject(
          curStep.vertex.x,
          curStep.vertex.y,
          curStep.p1.x,
          curStep.p1.y,
          pt.x,
          pt.y,
          {
            config: dimensionConfigRef.current,
            strokeColor: currentStroke && currentStroke !== 'transparent' ? currentStroke : '#000000',
          }
        );
        if (isPowerClipEditing) {
          (angObj as any).isPowerClipContent = true;
        }
        canvas.add(angObj);
        canvas.setActiveObject(angObj);
        angularStepRef.current = null;
        setDimOverlay(null);
        setCadHud(null);
        canvas.requestRenderAll();
        onSelectTool('pick');
        socketService.sendCanvasUpdate(canvas.toJSON(), 'add', (angObj as any).id, angObj.toJSON());
        onCanvasModified?.();
        return;
      }

      // 3-Point Callout Tool (Click Target -> Click Elbow -> Click Horizontal Shoulder)
      if (activeTool === 'callout') {
        const curStep = calloutStepRef.current;
        const refOrigin = curStep?.p2 || curStep?.p1 || null;
        const osnap = currentSnap?.enabled
          ? findNearestOsnapPoint(pointer.x, pointer.y, canvas.getObjects(), null, pageConfigRef.current, currentSnap, curZoom, refOrigin)
          : null;
        const orthoActive = isOrthoActive(currentSnap, evt.shiftKey);
        const pt = refOrigin
          ? projectPointWithOrthoAndOsnap(refOrigin, pointer, osnap ? { x: osnap.x, y: osnap.y } : null, orthoActive, !!currentSnap?.enabled, curZoom).point
          : osnap
          ? { x: osnap.x, y: osnap.y }
          : { x: pointer.x, y: pointer.y };
        if (!curStep) {
          calloutStepRef.current = { p1: pt };
          setDimOverlay({ kind: 'callout', p1: pt, cursor: pt });
          return;
        }
        if (!curStep.p2) {
          if (Math.hypot(pt.x - curStep.p1.x, pt.y - curStep.p1.y) < 4) return;
          curStep.p2 = pt;
          setDimOverlay({ kind: 'callout', p1: curStep.p1, p2: pt, cursor: pt });
          return;
        }
        const calloutObj = createCalloutObject(
          curStep.p1.x,
          curStep.p1.y,
          curStep.p2.x,
          curStep.p2.y,
          pt.x,
          'Callout',
          currentStroke && currentStroke !== 'transparent' ? currentStroke : '#000000'
        );
        if (isPowerClipEditing) {
          (calloutObj as any).isPowerClipContent = true;
        }
        canvas.add(calloutObj);
        canvas.setActiveObject(calloutObj);
        calloutStepRef.current = null;
        setDimOverlay(null);
        setCadHud(null);
        canvas.requestRenderAll();
        onSelectTool('pick');
        socketService.sendCanvasUpdate(canvas.toJSON(), 'add', (calloutObj as any).id, calloutObj.toJSON());
        onCanvasModified?.();
        return;
      }

      // Segment Dimension Tool: Click any shape/line edge -> move anywhere to place -> click to place (or 3-click manual)
      if (activeTool === 'segment_dimension' && !dimStepRef.current) {
        const segHit = findNearestObjectSegment(
          canvas.getObjects(),
          pointer.x,
          pointer.y,
          pageConfigRef.current,
          16 / curZoom
        );
        if (segHit) {
          const p1 = { x: segHit.x1, y: segHit.y1 };
          const p2 = { x: segHit.x2, y: segHit.y2 };
          dimStepRef.current = {
            tool: 'segment_dimension',
            p1,
            p2,
            phase: 'place',
            isDraggingP1P2: false,
          };
          setDimOverlay({
            kind: 'linear_preview',
            tool: 'segment_dimension',
            phase: 'place',
            p1,
            p2,
            cursor: pointer,
          });
          setCadHud({
            x: pointer.x,
            y: pointer.y,
            text: 'Move anywhere to place segment dimension & click',
          });
          return;
        }
      }

      // 2-Point Line (supports continuous Click-Click chaining & Drag-Release segments without exiting tool)
      if (activeTool === 'line2p') {
        if (evt.button !== 0) return;
        const chain = line2pChainRef.current;
        if (!chain) {
          const startPt = resolveSnappedPoint(pointer);
          line2pChainRef.current = {
            points: [startPt],
            previewObj: null,
            downClient: { x: evt.clientX, y: evt.clientY },
            dragMoved: false,
            lastClickSameSpot: false,
          };
          line2pStartRef.current = startPt;
          setLine2pPreview({ x1: startPt.x, y1: startPt.y, x2: startPt.x, y2: startPt.y });
          setHoverSnapMarker(null);
          setCadHud({
            x: startPt.x,
            y: startPt.y,
            text: 'Drag P2 or click points (Right-click / Enter to finish)',
          });
          return;
        }

        const firstPt = chain.points[0];
        if (
          chain.points.length >= 3 &&
          Math.hypot(pointer.x - firstPt.x, pointer.y - firstPt.y) <= 10 / curZoom
        ) {
          finalizeLine2pChain(true);
          return;
        }

        const startPt = chain.points[chain.points.length - 1];
        if (Math.hypot(pointer.x - startPt.x, pointer.y - startPt.y) <= 6 / curZoom) {
          chain.lastClickSameSpot = true;
          return;
        }
        chain.lastClickSameSpot = false;

        const orthoActive = isOrthoActive(currentSnap, evt.shiftKey);
        const otrack = resolveDrawingPointWithOtrack(
          startPt,
          pointer,
          canvas.getObjects(),
          chain.previewObj,
          pageConfigRef.current,
          currentSnap,
          curZoom,
          orthoActive,
          chain.points.map((p, idx) => ({
            x: p.x,
            y: p.y,
            label: idx === 0 ? 'Start Point' : 'Endpoint',
            type: 'node',
          })),
          'line2p'
        );
        const endPt = otrack.point;

        if (Math.hypot(endPt.x - startPt.x, endPt.y - startPt.y) < 1 / curZoom) {
          chain.lastClickSameSpot = true;
          return;
        }

        chain.points.push(endPt);
        chain.downClient = null;
        chain.dragMoved = false;

        const strokeCol = currentStroke && currentStroke !== 'transparent' ? currentStroke : '#000000';
        const sw = properties.strokeWidth && properties.strokeWidth > 0 ? properties.strokeWidth : 0.25;

        if (chain.previewObj) {
          canvas.remove(chain.previewObj);
          chain.previewObj = null;
        }

        if (chain.points.length === 2) {
          const [p1, p2] = chain.points;
          const lineObj = new fabric.Line([p1.x, p1.y, p2.x, p2.y], {
            stroke: strokeCol,
            strokeWidth: sw,
            strokeUniform: true,
            objectCaching: false,
            originX: 'left',
            originY: 'top',
            selectable: false,
            evented: false,
            hasControls: false,
          });
          ensureObjectId(lineObj, '2-Point Line');
          chain.previewObj = lineObj;
          canvas.add(lineObj);
        } else {
          const pathObj = new fabric.Path(buildPolylineOrBezierPathD(chain.points, false), {
            fill: 'transparent',
            stroke: strokeCol,
            strokeWidth: sw,
            strokeUniform: true,
            objectCaching: false,
            selectable: false,
            evented: false,
            hasControls: false,
          });
          (pathObj as any).isCurve = true;
          ensureObjectId(pathObj, 'Polyline');
          chain.previewObj = pathObj;
          canvas.add(pathObj);
        }

        line2pStartRef.current = endPt;
        setLine2pPreview({ x1: endPt.x, y1: endPt.y, x2: endPt.x, y2: endPt.y });
        setActivePolarGuide(null);
        setActiveSnapLines([]);
        setActiveSnapMarkers([]);
        setHoverSnapMarker(null);
        setCadHud({
          x: endPt.x,
          y: endPt.y,
          text: 'Click next point (Right-click / Dbl-click / Enter to finish)',
        });
        canvas.requestRenderAll();
        return;
      }

      // Interactive Parametric Point Picker (Pick Point 1 -> Pick Point 2 -> Click to Place & Edit)
      if (activeTool === 'param_pick') {
        const curStep = paramPickStepRef.current;
        const forcedSnapCfg: SnapConfig = {
          ...(currentSnap || {}),
          enabled: true,
          snapToGrid: Boolean(currentSnap?.snapToGrid),
          snapToObjects: true,
          snapToPage: true,
          snapToGuidelines: currentSnap?.snapToGuidelines ?? true,
          gridSize: currentSnap?.gridSize || 20,
          snapThreshold: Math.max(16, currentSnap?.snapThreshold || 14),
        };

        const pickAnchorAt = (
          rawPt: { x: number; y: number },
          perpOrigin?: { x: number; y: number } | null,
          allowOrtho = false
        ): { pt: { x: number; y: number }; anchor: DimAnchorRef; label: string } => {
          const osnap = findNearestOsnapPoint(
            rawPt.x,
            rawPt.y,
            canvas.getObjects(),
            null,
            pageConfigRef.current,
            forcedSnapCfg,
            curZoom,
            perpOrigin
          );
          const orthoActive = allowOrtho && isOrthoActive(currentSnap, evt.shiftKey);
          const pt =
            perpOrigin && orthoActive
              ? projectPointWithOrthoAndOsnap(
                  perpOrigin,
                  rawPt,
                  osnap ? { x: osnap.x, y: osnap.y } : null,
                  orthoActive,
                  true,
                  curZoom
                ).point
              : osnap
              ? { x: osnap.x, y: osnap.y }
              : { x: rawPt.x, y: rawPt.y };

          let ownerObj: fabric.FabricObject | null = null;
          if (!osnap || (osnap.source !== 'page' && osnap.source !== 'grid')) {
            if (osnap?.objectId) {
              ownerObj = findObjectById(canvas, osnap.objectId);
            }
            if (!ownerObj) {
              ownerObj = findTopmostParametricObjectAtPoint(canvas, pt, 6 / curZoom);
            }
          }
          const label = osnap?.label || (ownerObj ? 'Point' : 'Canvas Point');
          const anchor = encodeDimAnchorRef(ownerObj, pt, label);
          return { pt, anchor, label };
        };

        if (!curStep) {
          const picked = pickAnchorAt(pointer);
          paramPickStepRef.current = {
            a1: picked.anchor,
            p1: picked.pt,
            p2: picked.pt,
            phase: 'p2',
            isDraggingP1P2: true,
          };
          setDimOverlay({
            kind: 'linear_preview',
            tool: 'param_pick',
            phase: 'p2',
            p1: picked.pt,
            p2: picked.pt,
            cursor: picked.pt,
            pickMode: paramPickModeRef.current,
          });
          setCadHud({
            x: picked.pt.x,
            y: picked.pt.y,
            text: `P1 (${picked.label}) — Click 2nd point (Esc to cancel)`,
          });
          return;
        }

        if (curStep.phase === 'p2') {
          const picked = pickAnchorAt(pointer, curStep.p1, true);
          if (Math.hypot(picked.pt.x - curStep.p1.x, picked.pt.y - curStep.p1.y) < 3) {
            return;
          }
          paramPickStepRef.current = {
            a1: curStep.a1,
            p1: curStep.p1,
            a2: picked.anchor,
            p2: picked.pt,
            phase: 'place',
            isDraggingP1P2: false,
          };
          setActivePolarGuide(null);
          setDimOverlay({
            kind: 'linear_preview',
            tool: 'param_pick',
            phase: 'place',
            p1: curStep.p1,
            p2: picked.pt,
            cursor: picked.pt,
            pickMode: paramPickModeRef.current,
          });
          setCadHud({
            x: picked.pt.x,
            y: picked.pt.y,
            text: `P2 (${picked.label}) — Move & click where to place parameter`,
          });
          return;
        }

        if (curStep.phase === 'place' && curStep.p2 && curStep.a2) {
          const osnapPlace = findNearestOsnapPoint(
            pointer.x,
            pointer.y,
            canvas.getObjects(),
            null,
            pageConfigRef.current,
            forcedSnapCfg,
            curZoom
          );
          const placePt = osnapPlace ? { x: osnapPlace.x, y: osnapPlace.y } : { x: pointer.x, y: pointer.y };
          const mode = paramPickModeRef.current;
          const resolvedKind: 'horizontal' | 'vertical' | 'aligned' =
            mode === 'horizontal' || mode === 'vertical' || mode === 'aligned'
              ? mode
              : computeHVDimensionGeometry(curStep.p1.x, curStep.p1.y, curStep.p2.x, curStep.p2.y, placePt).orientation;

          const created = onCreateDimConstraintFromPointsRef.current?.(
            resolvedKind,
            curStep.a1,
            curStep.a2,
            placePt
          );

          paramPickStepRef.current = null;
          setDimOverlay(null);
          setActivePolarGuide(null);
          setActiveSnapMarkers([]);
          setHoverSnapMarker(null);
          setCadHud(null);

          if (created) {
            let midX = (curStep.p1.x + curStep.p2.x) / 2;
            let midY = (curStep.p1.y + curStep.p2.y) / 2;
            if (resolvedKind === 'horizontal') {
              midY = placePt.y;
            } else if (resolvedKind === 'vertical') {
              midX = placePt.x;
            } else {
              const ang = Math.atan2(curStep.p2.y - curStep.p1.y, curStep.p2.x - curStep.p1.x);
              const nx = Math.sin(ang);
              const ny = -Math.cos(ang);
              const sOff = created.signedOffset ?? 0;
              midX += nx * sOff;
              midY += ny * sOff;
            }
            const sx = panRef.current.x + midX * curZoom;
            const sy = panRef.current.y + midY * curZoom;
            setEditingDim({
              id: created.id,
              name: created.name,
              expr: created.expression,
              x: sx,
              y: sy,
            });
            onSelectTool('pick');
          }
          return;
        }
      }

      // 3-Step Dimension Placement (Click P1 -> Click P2 (or Drag P1->P2) -> Move anywhere & Click P3 to place)
      if (activeTool === 'dimension' || activeTool === 'hv_dimension' || activeTool === 'segment_dimension') {
        const curStep = dimStepRef.current;
        const dimCfg = dimensionConfigRef.current;
        const strokeClr =
          dimCfg?.strokeColor || (currentStroke && currentStroke !== 'transparent' ? currentStroke : '#000000');
        const textClr = dimCfg?.textColor || '#000000';
        const fontSz = dimCfg?.fontSize || 13;
        const fontFam = dimCfg?.fontFamily || 'Montserrat';

        // Step 1: Click 1 sets origin P1
        if (!curStep) {
          const p1 = resolveSnappedPoint(pointer);
          dimStepRef.current = {
            tool: activeTool,
            p1,
            p2: p1,
            phase: 'p2',
            isDraggingP1P2: true,
          };
          setDimOverlay({
            kind: 'linear_preview',
            tool: activeTool,
            phase: 'p2',
            p1,
            p2: p1,
            cursor: p1,
          });
          setCadHud({
            x: p1.x,
            y: p1.y,
            text: 'Click 2nd point P2 (Esc to cancel)',
          });
          return;
        }

        // Step 2: Click 2 locks end point P2 and enters flexible placement phase P3
        if (curStep.phase === 'p2') {
          const osnap = currentSnap?.enabled
            ? findNearestOsnapPoint(
                pointer.x,
                pointer.y,
                canvas.getObjects(),
                null,
                pageConfigRef.current,
                currentSnap,
                curZoom,
                curStep.p1
              )
            : null;
          const orthoActive = isOrthoActive(currentSnap, evt.shiftKey);
          const p2 = projectPointWithOrthoAndOsnap(
            curStep.p1,
            pointer,
            osnap ? { x: osnap.x, y: osnap.y } : null,
            orthoActive,
            !!currentSnap?.enabled,
            curZoom
          ).point;
          if (Math.hypot(p2.x - curStep.p1.x, p2.y - curStep.p1.y) < 3) {
            return;
          }
          dimStepRef.current = {
            tool: curStep.tool,
            p1: curStep.p1,
            p2,
            phase: 'place',
            isDraggingP1P2: false,
          };
          setActivePolarGuide(null);
          setDimOverlay({
            kind: 'linear_preview',
            tool: curStep.tool,
            phase: 'place',
            p1: curStep.p1,
            p2,
            cursor: p2,
          });
          setCadHud({
            x: p2.x,
            y: p2.y,
            text: 'Move anywhere to position dimension & click to place',
          });
          return;
        }

        // Step 3: Click 3 places dimension with full extension lines, main line, arrows & value+unit text
        if (curStep.phase === 'place' && curStep.p2) {
          const placePt = resolveSnappedPoint(pointer);
          const p1 = curStep.p1;
          const p2 = curStep.p2;
          let dimObj: fabric.Group;

          if (curStep.tool === 'hv_dimension') {
            dimObj = createHVDimensionObject(p1.x, p1.y, p2.x, p2.y, {
              pageUnit: pageConfigRef.current.units,
              config: dimCfg,
              strokeColor: strokeClr,
              textColor: textClr,
              fontSize: fontSz,
              fontFamily: fontFam,
              fontWeight: dimCfg?.fontWeight || 'bold',
              fontStyle: dimCfg?.fontStyle || 'normal',
              placePt,
            });
          } else {
            const angle = Math.atan2(p2.y - p1.y, p2.x - p1.x);
            const nx = Math.sin(angle);
            const ny = -Math.cos(angle);
            const offset = (placePt.x - p1.x) * nx + (placePt.y - p1.y) * ny;
            dimObj = createDimensionObject(p1.x, p1.y, p2.x, p2.y, {
              pageUnit: pageConfigRef.current.units,
              config: dimCfg,
              offset,
              kind: curStep.tool === 'segment_dimension' ? 'segment' : 'parallel',
              strokeColor: strokeClr,
              textColor: textClr,
              fontSize: fontSz,
              fontFamily: fontFam,
              fontWeight: dimCfg?.fontWeight || 'bold',
              fontStyle: dimCfg?.fontStyle || 'normal',
            });
          }

          if (isPowerClipEditing) {
            (dimObj as any).isPowerClipContent = true;
          }
          canvas.add(dimObj);
          canvas.setActiveObject(dimObj);
          onSelectionChange(dimObj);
          dimStepRef.current = null;
          setDimOverlay(null);
          setActivePolarGuide(null);
          setActiveSnapMarkers([]);
          setHoverSnapMarker(null);
          setCadHud(null);
          canvas.requestRenderAll();
          onSelectTool('pick');
          socketService.sendCanvasUpdate(canvas.toJSON(), 'add', (dimObj as any).id, dimObj.toJSON());
          onCanvasModified?.();
          return;
        }
      }

      // Connector tool with OSNAP start point
      if (activeTool === 'connector') {
        if (evt.button !== 0) return;
        const startPt = resolveSnappedPoint(pointer);
        isDrawingShapeRef.current = true;
        shapeStartRef.current = startPt;
        lastDrawnPointRef.current = startPt;

        const tempLine = new fabric.Line([startPt.x, startPt.y, startPt.x, startPt.y], {
          stroke: currentStroke && currentStroke !== 'transparent' ? currentStroke : '#000000',
          strokeWidth: properties.strokeWidth && properties.strokeWidth > 0 ? properties.strokeWidth : 0.25,
          strokeUniform: true,
          selectable: false,
          evented: false,
        });
        activeTempShapeRef.current = tempLine;
        canvas.add(tempLine);
        canvas.renderAll();
        return;
      }

      // Archimedean Spiral Tool
      if (activeTool === 'spiral') {
        if (evt.button !== 0) return;
        const startPt = resolveSnappedPoint(pointer);
        const spiralPath = createSpiralPath(3, 50);
        const spiralObj = new fabric.Path(spiralPath, {
          left: startPt.x,
          top: startPt.y,
          fill: 'transparent',
          stroke: currentStroke && currentStroke !== 'transparent' ? currentStroke : '#000000',
          strokeWidth: properties.strokeWidth && properties.strokeWidth > 0 ? properties.strokeWidth : 0.25,
          strokeUniform: true,
          selectable: false,
          evented: false,
          hasControls: false,
        });
        ensureObjectId(spiralObj, 'Archimedean Spiral');
        if (isPowerClipEditing) {
          (spiralObj as any).isPowerClipContent = true;
        }
        disableObjectCaching(spiralObj);
        canvas.add(spiralObj);
        spiralObj.setCoords();
        canvas.discardActiveObject();
        canvas.renderAll();
        onCanvasModifiedRef.current?.();
        socketService.sendCanvasUpdate(canvas.toJSON(), 'add', (spiralObj as any).id, spiralObj.toJSON());
        return;
      }

      // Smart Fill Tool: detects the intersected / enclosed planar region at click point & creates a new vector object
      if (activeTool === 'smart_fill') {
        const cfg = smartFillConfigRef.current;
        const resolvedFill = cfg
          ? cfg.useFillColor
            ? cfg.fillColor || (currentFill === 'transparent' ? '#00a651' : currentFill)
            : 'transparent'
          : currentFill === 'transparent'
          ? '#00a651'
          : currentFill;
        const resolvedStrokeWidth = cfg?.outlineMode === 'specify' ? Math.max(0.5, cfg.outlineWidth || 1) : 0;
        const resolvedStrokeColor =
          cfg?.outlineMode === 'specify'
            ? cfg.outlineColor || (currentStroke === 'transparent' ? '#000000' : currentStroke)
            : 'transparent';

        if (resolvedFill === 'transparent' && resolvedStrokeWidth <= 0) {
          onNotifyToastRef.current?.('Enable Fill Color or Outline in the Smart Fill bar first');
          return;
        }

        const result = smartFillAtPoint(
          canvas,
          { x: pointer.x, y: pointer.y },
          {
            fillColor: resolvedFill,
            strokeColor: resolvedStrokeColor,
            strokeWidth: resolvedStrokeWidth,
          }
        );

        if (result) {
          result.path.set({
            selectable: false,
            evented: true,
            hasControls: false,
            hasBorders: true,
          });
          if (isPowerClipEditing) {
            (result.path as any).isPowerClipContent = true;
          }
          canvas.add(result.path);
          canvas.setActiveObject(result.path);
          onSelectionChange(result.path);
          canvas.requestRenderAll();
          onCanvasModified?.();
          socketService.sendCanvasUpdate(
            canvas.toJSON(),
            'add',
            (result.path as any).id,
            result.path.toJSON()
          );
          onNotifyToastRef.current?.(
            'Smart Fill created new object — click another region or press Esc / Done (Pick)'
          );
        } else {
          onNotifyToastRef.current?.(
            'No intersected or enclosed area found at click point'
          );
        }
        return;
      }

      // Transparency Tool: opens temporary floating transparency % slider box right below clicked object
      if (activeTool === 'transparency') {
        const target = resolveEventTarget(canvas, evt, opt);
        if (target && !(target as any).isDimension) {
          if (transparencyPopupRef.current && transparencyPopupRef.current.target !== target) {
            commitAndCloseTransparencyPopup(false);
          }
          openTransparencyPopupForTarget(target);
        } else if (transparencyPopupRef.current) {
          commitAndCloseTransparencyPopup(false);
        }
        return;
      }

      // Interactive Drop Shadow Tool: Drag from any object OR drag vector end/opacity handles
      if (activeTool === 'shadow') {
        (canvas as any)._currentTransform = null;
        (canvas as any)._groupSelector = null;

        const curOverlay = shadowOverlayRef.current;
        const hitTol = Math.max(8, 12 / curZoom);

        if (curOverlay) {
          const tipX = curOverlay.cx + curOverlay.offsetX;
          const tipY = curOverlay.cy + curOverlay.offsetY;
          if (Math.hypot(pointer.x - tipX, pointer.y - tipY) <= hitTol) {
            curOverlay.target.set({
              selectable: false,
              hasControls: false,
              hasBorders: true,
              lockMovementX: true,
              lockMovementY: true,
            });
            shadowDragRef.current = {
              mode: 'tip',
              target: curOverlay.target,
              cx: curOverlay.cx,
              cy: curOverlay.cy,
              startPt: pointer,
              blur: curOverlay.blur,
              transparency: curOverlay.transparency,
              colorHex: curOverlay.colorHex,
              didDrag: true,
            };
            return;
          }

          const vecLen = Math.hypot(curOverlay.offsetX, curOverlay.offsetY);
          if (curOverlay.hasShadow && vecLen * curZoom >= 42) {
            const tFrac = Math.max(0.12, Math.min(0.88, 1 - curOverlay.transparency / 100));
            const opX = curOverlay.cx + curOverlay.offsetX * tFrac;
            const opY = curOverlay.cy + curOverlay.offsetY * tFrac;
            if (Math.hypot(pointer.x - opX, pointer.y - opY) <= hitTol) {
              curOverlay.target.set({
                selectable: false,
                hasControls: false,
                hasBorders: true,
                lockMovementX: true,
                lockMovementY: true,
              });
              shadowDragRef.current = {
                mode: 'opacity',
                target: curOverlay.target,
                cx: curOverlay.cx,
                cy: curOverlay.cy,
                startPt: pointer,
                blur: curOverlay.blur,
                transparency: curOverlay.transparency,
                colorHex: curOverlay.colorHex,
                didDrag: true,
              };
              return;
            }
          }
        }

        const target = resolveEventTarget(canvas, evt, opt);
        if (target && !(target as any).isGuideline && !(target as any).isDimension) {
          target.set({
            selectable: false,
            hasControls: false,
            hasBorders: true,
            lockMovementX: true,
            lockMovementY: true,
          });
          canvas.setActiveObject(target);
          onSelectionChange(target);

          const m = getShadowMetrics(extractTargetShadowForUi(target), {
            color: propertiesRef.current.shadowColor,
            blur: propertiesRef.current.shadowBlur,
            offsetX: propertiesRef.current.shadowOffsetX,
            offsetY: propertiesRef.current.shadowOffsetY,
          });
          const c = target.getCenterPoint ? target.getCenterPoint() : { x: pointer.x, y: pointer.y };

          shadowDragRef.current = {
            mode: 'from_object',
            target,
            cx: c.x,
            cy: c.y,
            startPt: pointer,
            blur: m.blur,
            transparency: m.transparency,
            colorHex: m.colorHex,
            didDrag: false,
          };

          setShadowOverlay({
            target,
            cx: c.x,
            cy: c.y,
            offsetX: m.offsetX,
            offsetY: m.offsetY,
            blur: m.blur,
            transparency: m.transparency,
            colorHex: m.colorHex,
            hasShadow: m.hasShadow,
          });
          onUpdateProperties({
            shadowColor: m.rgba,
            shadowBlur: m.blur,
            shadowOffsetX: m.offsetX,
            shadowOffsetY: m.offsetY,
          });
          canvas.requestRenderAll();
        } else {
          shadowDragRef.current = null;
          setShadowOverlay(null);
          canvas.discardActiveObject();
          onSelectionChange(null);
          canvas.requestRenderAll();
        }
        return;
      }

      // Interactive Contour Tool: Drag inward/outward from any object OR drag tip/steps handles
      if (activeTool === 'contour') {
        (canvas as any)._currentTransform = null;
        (canvas as any)._groupSelector = null;

        const curOverlay = contourOverlayRef.current;
        const hitTol = Math.max(8, 12 / curZoom);

        if (curOverlay) {
          if (Math.hypot(pointer.x - curOverlay.tipX, pointer.y - curOverlay.tipY) <= hitTol) {
            const actual = resolveContourParent(canvas, curOverlay.target) || curOverlay.target;
            actual.set({
              selectable: false,
              hasControls: false,
              hasBorders: true,
              lockMovementX: true,
              lockMovementY: true,
            });
            const c = actual.getCenterPoint ? actual.getCenterPoint() : { x: actual.left || 0, y: actual.top || 0 };
            const halfW = Math.max(8, (actual.getScaledWidth ? actual.getScaledWidth() : 40) / 2);
            const halfH = Math.max(8, (actual.getScaledHeight ? actual.getScaledHeight() : 40) / 2);
            contourDragRef.current = {
              mode: 'tip',
              target: actual,
              cx: c.x,
              cy: c.y,
              halfW,
              halfH,
              anchorX: curOverlay.anchorX,
              anchorY: curOverlay.anchorY,
              startPt: pointer,
              direction: curOverlay.direction,
              steps: curOverlay.steps,
              offsetPx: curOverlay.offsetPx,
              outlineColor: curOverlay.outlineColor,
              fillColor: curOverlay.fillColor,
              didDrag: true,
            };
            return;
          }

          const vecLen = Math.hypot(curOverlay.tipX - curOverlay.anchorX, curOverlay.tipY - curOverlay.anchorY);
          if (curOverlay.hasContour && vecLen * curZoom >= 42) {
            const sFrac = Math.max(0.12, Math.min(0.88, curOverlay.steps / 20));
            const midX = curOverlay.anchorX + (curOverlay.tipX - curOverlay.anchorX) * sFrac;
            const midY = curOverlay.anchorY + (curOverlay.tipY - curOverlay.anchorY) * sFrac;
            if (Math.hypot(pointer.x - midX, pointer.y - midY) <= hitTol) {
              const actual = resolveContourParent(canvas, curOverlay.target) || curOverlay.target;
              actual.set({
                selectable: false,
                hasControls: false,
                hasBorders: true,
                lockMovementX: true,
                lockMovementY: true,
              });
              const c = actual.getCenterPoint ? actual.getCenterPoint() : { x: actual.left || 0, y: actual.top || 0 };
              const halfW = Math.max(8, (actual.getScaledWidth ? actual.getScaledWidth() : 40) / 2);
              const halfH = Math.max(8, (actual.getScaledHeight ? actual.getScaledHeight() : 40) / 2);
              contourDragRef.current = {
                mode: 'steps',
                target: actual,
                cx: c.x,
                cy: c.y,
                halfW,
                halfH,
                anchorX: curOverlay.anchorX,
                anchorY: curOverlay.anchorY,
                startPt: pointer,
                direction: curOverlay.direction,
                steps: curOverlay.steps,
                offsetPx: curOverlay.offsetPx,
                outlineColor: curOverlay.outlineColor,
                fillColor: curOverlay.fillColor,
                didDrag: true,
              };
              return;
            }
          }
        }

        const rawTarget = resolveEventTarget(canvas, evt, opt);
        if (rawTarget && !(rawTarget as any).isGuideline && !(rawTarget as any).isDimension) {
          const target = resolveContourParent(canvas, rawTarget) || rawTarget;
          target.set({
            selectable: false,
            hasControls: false,
            hasBorders: true,
            lockMovementX: true,
            lockMovementY: true,
          });
          canvas.setActiveObject(target);
          onSelectionChange(target);

          const ui = extractTargetContourForUi(canvas, target);
          const c = target.getCenterPoint ? target.getCenterPoint() : { x: pointer.x, y: pointer.y };
          const halfW = Math.max(8, (target.getScaledWidth ? target.getScaledWidth() : 40) / 2);
          const halfH = Math.max(8, (target.getScaledHeight ? target.getScaledHeight() : 40) / 2);
          const outlineColor = normalizeContourHex(
            ui.hasContour ? ui.params.outlineColor : propertiesRef.current.contourOutlineColor || currentStroke,
            DEFAULT_CONTOUR_PARAMS.outlineColor
          );
          const fillColor = normalizeContourHex(
            ui.hasContour ? ui.params.fillColor : propertiesRef.current.contourFillColor,
            DEFAULT_CONTOUR_PARAMS.fillColor
          );
          const direction = ui.hasContour
            ? ui.params.direction
            : (propertiesRef.current.contourDirection || DEFAULT_CONTOUR_PARAMS.direction);
          const steps = ui.hasContour
            ? ui.params.steps
            : (propertiesRef.current.contourSteps ?? DEFAULT_CONTOUR_PARAMS.steps);
          const offsetPx = ui.hasContour
            ? ui.params.offsetPx
            : (propertiesRef.current.contourOffset ?? DEFAULT_CONTOUR_PARAMS.offsetPx);

          contourDragRef.current = {
            mode: 'from_object',
            target,
            cx: c.x,
            cy: c.y,
            halfW,
            halfH,
            anchorX: c.x + halfW,
            anchorY: c.y,
            startPt: pointer,
            direction,
            steps,
            offsetPx,
            outlineColor,
            fillColor,
            didDrag: false,
          };

          syncContourOverlay(target);
          onUpdateProperties({
            contourDirection: direction,
            contourSteps: steps,
            contourOffset: offsetPx,
            contourOutlineColor: outlineColor,
            contourFillColor: fillColor,
          });
          canvas.requestRenderAll();
        } else {
          contourDragRef.current = null;
          setContourOverlay(null);
          canvas.discardActiveObject();
          onSelectionChange(null);
          canvas.requestRenderAll();
        }
        return;
      }

      // Interactive Blend Tool: Drag from Object A to Object B (or drag mid-line Steps slider)
      if (activeTool === 'blend') {
        (canvas as any)._currentTransform = null;
        (canvas as any)._groupSelector = null;

        const curOverlay = blendOverlayRef.current;
        const hitTol = Math.max(8, 12 / curZoom);

        if (curOverlay && curOverlay.mode === 'linked') {
          const vecLen = Math.hypot(curOverlay.endX - curOverlay.startX, curOverlay.endY - curOverlay.startY);
          if (vecLen * curZoom >= 42) {
            const sFrac = Math.max(0.12, Math.min(0.88, curOverlay.steps / 40));
            const midX = curOverlay.startX + (curOverlay.endX - curOverlay.startX) * sFrac;
            const midY = curOverlay.startY + (curOverlay.endY - curOverlay.startY) * sFrac;
            if (Math.hypot(pointer.x - midX, pointer.y - midY) <= hitTol) {
              curOverlay.source.set({
                selectable: false,
                hasControls: false,
                hasBorders: true,
                lockMovementX: true,
                lockMovementY: true,
              });
              blendDragRef.current = {
                mode: 'steps',
                source: curOverlay.source,
                target: curOverlay.target,
                blendId: curOverlay.blendId,
                startPt: pointer,
                hoverTarget: null,
                startX: curOverlay.startX,
                startY: curOverlay.startY,
                endX: curOverlay.endX,
                endY: curOverlay.endY,
                steps: curOverlay.steps,
                colorMode: curOverlay.colorMode,
                accelObject: curOverlay.accelObject,
                accelColor: curOverlay.accelColor,
                didDrag: true,
              };
              return;
            }
          }
        }

        const rawTarget = resolveEventTarget(canvas, evt, opt);
        if (rawTarget && !(rawTarget as any).isGuideline && !(rawTarget as any).isDimension) {
          const existing = resolveBlendGroup(canvas, rawTarget);
          if ((rawTarget as any).isBlendStep && existing) {
            existing.source.set({
              selectable: false,
              hasControls: false,
              hasBorders: true,
              lockMovementX: true,
              lockMovementY: true,
            });
            canvas.setActiveObject(existing.source);
            onSelectionChange(existing.source);
            syncBlendOverlay(existing.source);
            onUpdateProperties({
              blendSteps: existing.params.steps,
              blendColorMode: existing.params.colorMode,
              blendAccelObject: existing.params.accelObject,
              blendAccelColor: existing.params.accelColor,
            });
            canvas.requestRenderAll();
            return;
          }

          rawTarget.set({
            selectable: false,
            hasControls: false,
            hasBorders: true,
            lockMovementX: true,
            lockMovementY: true,
          });
          canvas.setActiveObject(rawTarget);
          onSelectionChange(rawTarget);

          const cA = rawTarget.getCenterPoint();
          const steps = existing?.params.steps ?? propertiesRef.current.blendSteps ?? DEFAULT_BLEND_PARAMS.steps;
          const colorMode = existing?.params.colorMode ?? propertiesRef.current.blendColorMode ?? DEFAULT_BLEND_PARAMS.colorMode;
          const accelObject = existing?.params.accelObject ?? propertiesRef.current.blendAccelObject ?? DEFAULT_BLEND_PARAMS.accelObject;
          const accelColor = existing?.params.accelColor ?? propertiesRef.current.blendAccelColor ?? DEFAULT_BLEND_PARAMS.accelColor;

          blendDragRef.current = {
            mode: 'pick_end',
            source: rawTarget,
            startPt: pointer,
            hoverTarget: null,
            startX: cA.x,
            startY: cA.y,
            endX: pointer.x,
            endY: pointer.y,
            steps,
            colorMode,
            accelObject,
            accelColor,
            didDrag: false,
          };

          if (existing) {
            syncBlendOverlay(existing.source);
          } else {
            setBlendOverlay(null);
          }
          onUpdateProperties({
            blendSteps: steps,
            blendColorMode: colorMode,
            blendAccelObject: accelObject,
            blendAccelColor: accelColor,
          });
          canvas.requestRenderAll();
        } else {
          blendDragRef.current = null;
          setBlendOverlay(null);
          canvas.discardActiveObject();
          onSelectionChange(null);
          canvas.requestRenderAll();
        }
        return;
      }

      // Distort Tool: click or drag circularly around object center to wind Twister vortex live
      if (activeTool === 'distort') {
        (canvas as any)._currentTransform = null;
        (canvas as any)._groupSelector = null;
        const target = resolveEventTarget(canvas, evt, opt);
        if (
          target &&
          !(target as any).isGuideline &&
          !(target as any).isDimension &&
          target.type !== 'activeselection'
        ) {
          const existingCfg = (target as any).distortConfig;
          const baseParams: DistortParams = existingCfg?.params
            ? { ...existingCfg.params }
            : { ...DEFAULT_DISTORT_PARAMS, mode: 'twister', twisterRotations: 0, twisterDegrees: 90 };
          const center = existingCfg?.origCenter || {
            x: target.getCenterPoint().x,
            y: target.getCenterPoint().y,
          };
          const sign = baseParams.twisterClockwise ? 1 : -1;
          const baseRad = existingCfg?.params
            ? (((Math.max(0, baseParams.twisterRotations) * 360 + baseParams.twisterDegrees) * Math.PI) / 180) * sign
            : 0;
          const startAng = Math.atan2(pointer.y - center.y, pointer.x - center.x);
          swirlDragRef.current = {
            target,
            center,
            lastAngle: startAng,
            accumulatedRad: baseRad,
            baseParams: { ...baseParams, mode: 'twister' },
            startPt: { x: pointer.x, y: pointer.y },
            didOrbit: false,
            lastAppliedDeg: Math.round((baseRad * 180) / Math.PI),
            sourceTool: 'distort',
          };
          canvas.setActiveObject(target);
          onSelectionChange(target);
        }
        return;
      }

      // Interactive 8-Node Envelope Tool: Drag corner □ / edge ○ handles to warp cage, OR drag circularly inside object body to swirl!
      if (activeTool === 'envelope') {
        (canvas as any)._currentTransform = null;
        (canvas as any)._groupSelector = null;

        const curOverlay = envelopeOverlayRef.current;
        const hitTol = Math.max(8, 12 / curZoom);
        const nodeOrder: EnvelopeNodeId[] = ['tl', 'tm', 'tr', 'rm', 'br', 'bm', 'bl', 'lm'];

        if (curOverlay) {
          let hitNode: EnvelopeNodeId | null = null;
          let bestDist = Infinity;
          for (const nid of nodeOrder) {
            const pt = curOverlay.cage[nid];
            const d = Math.hypot(pointer.x - pt.x, pointer.y - pt.y);
            if (d <= hitTol && d < bestDist) {
              bestDist = d;
              hitNode = nid;
            }
          }
          if (hitNode) {
            curOverlay.target.set({
              selectable: false,
              hasControls: false,
              hasBorders: false,
              lockMovementX: true,
              lockMovementY: true,
            });
            envelopeDragRef.current = {
              nodeId: hitNode,
              target: curOverlay.target,
              baseCage: cloneEnvelopeCage(curOverlay.cage),
              cage: cloneEnvelopeCage(curOverlay.cage),
              mode: curOverlay.mode,
              startPt: pointer,
              didDrag: false,
            };
            setEnvelopeOverlay({
              ...curOverlay,
              activeNode: hitNode,
            });
            return;
          }
        }

        const rawTarget = resolveEventTarget(canvas, evt, opt);
        if (
          rawTarget &&
          !(rawTarget as any).isGuideline &&
          !(rawTarget as any).isDimension &&
          rawTarget.type !== 'activeselection'
        ) {
          rawTarget.set({
            selectable: false,
            hasControls: false,
            hasBorders: false,
            lockMovementX: true,
            lockMovementY: true,
          });
          canvas.setActiveObject(rawTarget);
          onSelectionChange(rawTarget);
          const cfg = extractOrInitEnvelopeConfig(rawTarget);
          onUpdateProperties({
            envelopeMode: cfg.mode || DEFAULT_ENVELOPE_MODE,
          });
          syncEnvelopeOverlay(rawTarget);

          // Arm circular swirl drag on object body (triggers only once user drags past threshold)
          const existingDist = (rawTarget as any).distortConfig;
          const baseParams: DistortParams = existingDist?.params
            ? { ...existingDist.params, mode: 'twister' }
            : { ...DEFAULT_DISTORT_PARAMS, mode: 'twister', twisterRotations: 0, twisterDegrees: 0 };
          const center = existingDist?.origCenter || {
            x: rawTarget.getCenterPoint().x,
            y: rawTarget.getCenterPoint().y,
          };
          const sign = baseParams.twisterClockwise ? 1 : -1;
          const baseRad = existingDist?.params
            ? (((Math.max(0, baseParams.twisterRotations) * 360 + baseParams.twisterDegrees) * Math.PI) / 180) * sign
            : 0;
          swirlDragRef.current = {
            target: rawTarget,
            center,
            lastAngle: Math.atan2(pointer.y - center.y, pointer.x - center.x),
            accumulatedRad: baseRad,
            baseParams,
            startPt: { x: pointer.x, y: pointer.y },
            didOrbit: false,
            lastAppliedDeg: Math.round((baseRad * 180) / Math.PI),
            sourceTool: 'envelope',
          };
          canvas.requestRenderAll();
        } else {
          envelopeDragRef.current = null;
          swirlDragRef.current = null;
          setSwirlOverlay(null);
          setEnvelopeOverlay(null);
          canvas.discardActiveObject();
          onSelectionChange(null);
          canvas.requestRenderAll();
        }
        return;
      }

      // Interactive Extrude 3D Tool: Drag directly from object or drag VP handle (×) / Depth slider (|)
      if (activeTool === 'extrude') {
        (canvas as any)._currentTransform = null;
        (canvas as any)._groupSelector = null;

        const curOverlay = extrudeOverlayRef.current;
        const hitTol = Math.max(8, 12 / curZoom);

        if (curOverlay) {
          if (curOverlay.hasExtrude && Math.hypot(pointer.x - curOverlay.vpX, pointer.y - curOverlay.vpY) <= hitTol) {
            const actual = resolveExtrudeParent(canvas, curOverlay.target) || curOverlay.target;
            actual.set({
              selectable: false,
              hasControls: false,
              hasBorders: true,
              lockMovementX: true,
              lockMovementY: true,
            });
            extrudeDragRef.current = {
              mode: 'vp',
              target: actual,
              cx: curOverlay.cx,
              cy: curOverlay.cy,
              startPt: pointer,
              extrudeType: curOverlay.extrudeType,
              offsetX: curOverlay.offsetX,
              offsetY: curOverlay.offsetY,
              depth: curOverlay.depth,
              colorMode: curOverlay.colorMode,
              solidColor: curOverlay.solidColor,
              shadeColor: curOverlay.shadeColor,
              lightIntensity: curOverlay.lightIntensity,
              showOutline: curOverlay.showOutline,
              didDrag: true,
            };
            return;
          }

          const vecLen = Math.hypot(curOverlay.vpX - curOverlay.cx, curOverlay.vpY - curOverlay.cy);
          if (curOverlay.hasExtrude && vecLen * curZoom >= 42) {
            const dFrac = Math.max(0.12, Math.min(0.88, curOverlay.depth / 100));
            const midX = curOverlay.cx + (curOverlay.vpX - curOverlay.cx) * dFrac;
            const midY = curOverlay.cy + (curOverlay.vpY - curOverlay.cy) * dFrac;
            if (Math.hypot(pointer.x - midX, pointer.y - midY) <= hitTol) {
              const actual = resolveExtrudeParent(canvas, curOverlay.target) || curOverlay.target;
              actual.set({
                selectable: false,
                hasControls: false,
                hasBorders: true,
                lockMovementX: true,
                lockMovementY: true,
              });
              extrudeDragRef.current = {
                mode: 'depth',
                target: actual,
                cx: curOverlay.cx,
                cy: curOverlay.cy,
                startPt: pointer,
                extrudeType: curOverlay.extrudeType,
                offsetX: curOverlay.offsetX,
                offsetY: curOverlay.offsetY,
                depth: curOverlay.depth,
                colorMode: curOverlay.colorMode,
                solidColor: curOverlay.solidColor,
                shadeColor: curOverlay.shadeColor,
                lightIntensity: curOverlay.lightIntensity,
                showOutline: curOverlay.showOutline,
                didDrag: true,
              };
              return;
            }
          }
        }

        const rawTarget = resolveEventTarget(canvas, evt, opt);
        if (rawTarget && !(rawTarget as any).isGuideline && !(rawTarget as any).isDimension) {
          const target = resolveExtrudeParent(canvas, rawTarget) || rawTarget;
          target.set({
            selectable: false,
            hasControls: false,
            hasBorders: true,
            lockMovementX: true,
            lockMovementY: true,
          });
          canvas.setActiveObject(target);
          onSelectionChange(target);

          const ui = extractTargetExtrudeForUi(canvas, target);
          const c = target.getCenterPoint ? target.getCenterPoint() : { x: pointer.x, y: pointer.y };
          const extrudeType = ui.hasExtrude
            ? ui.params.extrudeType
            : (propertiesRef.current.extrudeType || DEFAULT_EXTRUDE_PARAMS.extrudeType);
          const offsetX = ui.hasExtrude
            ? ui.params.offsetX
            : (propertiesRef.current.extrudeOffsetX ?? DEFAULT_EXTRUDE_PARAMS.offsetX);
          const offsetY = ui.hasExtrude
            ? ui.params.offsetY
            : (propertiesRef.current.extrudeOffsetY ?? DEFAULT_EXTRUDE_PARAMS.offsetY);
          const depth = ui.hasExtrude
            ? ui.params.depth
            : (propertiesRef.current.extrudeDepth ?? DEFAULT_EXTRUDE_PARAMS.depth);
          const colorMode = ui.hasExtrude
            ? ui.params.colorMode
            : (propertiesRef.current.extrudeColorMode || DEFAULT_EXTRUDE_PARAMS.colorMode);
          const solidColor = ui.hasExtrude
            ? ui.params.solidColor
            : (propertiesRef.current.extrudeColor || DEFAULT_EXTRUDE_PARAMS.solidColor);
          const shadeColor = ui.hasExtrude
            ? ui.params.shadeColor
            : (propertiesRef.current.extrudeShadeColor || DEFAULT_EXTRUDE_PARAMS.shadeColor);
          const lightIntensity = ui.hasExtrude
            ? ui.params.lightIntensity
            : (propertiesRef.current.extrudeLight ?? DEFAULT_EXTRUDE_PARAMS.lightIntensity);
          const showOutline = ui.hasExtrude
            ? ui.params.showOutline
            : (propertiesRef.current.extrudeOutline ?? DEFAULT_EXTRUDE_PARAMS.showOutline);

          extrudeDragRef.current = {
            mode: 'from_object',
            target,
            cx: c.x,
            cy: c.y,
            startPt: pointer,
            extrudeType,
            offsetX,
            offsetY,
            depth,
            colorMode,
            solidColor,
            shadeColor,
            lightIntensity,
            showOutline,
            didDrag: false,
          };

          syncExtrudeOverlay(target);
          onUpdateProperties({
            extrudeType,
            extrudeOffsetX: offsetX,
            extrudeOffsetY: offsetY,
            extrudeDepth: depth,
            extrudeColorMode: colorMode,
            extrudeColor: solidColor,
            extrudeShadeColor: shadeColor,
            extrudeLight: lightIntensity,
            extrudeOutline: showOutline,
          });
          canvas.requestRenderAll();
        } else {
          extrudeDragRef.current = null;
          setExtrudeOverlay(null);
          canvas.discardActiveObject();
          onSelectionChange(null);
          canvas.requestRenderAll();
        }
        return;
      }

      // Interactive Block Shadow Tool: Drag directly from object or drag end handle (■)
      if (activeTool === 'block_shadow') {
        (canvas as any)._currentTransform = null;
        (canvas as any)._groupSelector = null;

        const curOverlay = blockShadowOverlayRef.current;
        const hitTol = Math.max(8, 12 / curZoom);

        if (curOverlay && curOverlay.hasBlockShadow) {
          const tipX = curOverlay.cx + curOverlay.offsetX;
          const tipY = curOverlay.cy + curOverlay.offsetY;
          if (Math.hypot(pointer.x - tipX, pointer.y - tipY) <= hitTol) {
            const actual = resolveBlockShadowParent(canvas, curOverlay.target) || curOverlay.target;
            actual.set({
              selectable: false,
              hasControls: false,
              hasBorders: true,
              lockMovementX: true,
              lockMovementY: true,
            });
            blockShadowDragRef.current = {
              mode: 'tip',
              target: actual,
              cx: curOverlay.cx,
              cy: curOverlay.cy,
              startPt: pointer,
              params: {
                offsetX: curOverlay.offsetX,
                offsetY: curOverlay.offsetY,
                color: curOverlay.color,
                simplify: curOverlay.simplify,
                removeHoles: curOverlay.removeHoles,
                fromOutline: curOverlay.fromOutline,
                expandEnabled: curOverlay.expandEnabled,
                expandPx: curOverlay.expandPx,
                overprint: curOverlay.overprint,
              },
              didDrag: true,
            };
            return;
          }
        }

        const rawTarget = resolveEventTarget(canvas, evt, opt);
        if (
          rawTarget &&
          !(rawTarget as any).isGuideline &&
          !(rawTarget as any).isDimension &&
          rawTarget.type !== 'activeselection'
        ) {
          const target = resolveBlockShadowParent(canvas, rawTarget) || rawTarget;
          target.set({
            selectable: false,
            hasControls: false,
            hasBorders: true,
            lockMovementX: true,
            lockMovementY: true,
          });
          canvas.setActiveObject(target);
          onSelectionChange(target);

          const ui = extractTargetBlockShadowForUi(canvas, target);
          const c = target.getCenterPoint ? target.getCenterPoint() : { x: pointer.x, y: pointer.y };
          const params: BlockShadowParams = {
            offsetX: ui.hasBlockShadow ? ui.params.offsetX : DEFAULT_BLOCK_SHADOW_PARAMS.offsetX,
            offsetY: ui.hasBlockShadow ? ui.params.offsetY : DEFAULT_BLOCK_SHADOW_PARAMS.offsetY,
            color: ui.hasBlockShadow
              ? ui.params.color
              : (propertiesRef.current.blockShadowColor || DEFAULT_BLOCK_SHADOW_PARAMS.color),
            simplify: ui.hasBlockShadow
              ? ui.params.simplify
              : (propertiesRef.current.blockShadowSimplify ?? DEFAULT_BLOCK_SHADOW_PARAMS.simplify),
            removeHoles: ui.hasBlockShadow
              ? ui.params.removeHoles
              : (propertiesRef.current.blockShadowRemoveHoles ?? DEFAULT_BLOCK_SHADOW_PARAMS.removeHoles),
            fromOutline: ui.hasBlockShadow
              ? ui.params.fromOutline
              : (propertiesRef.current.blockShadowFromOutline ?? DEFAULT_BLOCK_SHADOW_PARAMS.fromOutline),
            expandEnabled: ui.hasBlockShadow
              ? ui.params.expandEnabled
              : (propertiesRef.current.blockShadowExpandEnabled ?? DEFAULT_BLOCK_SHADOW_PARAMS.expandEnabled),
            expandPx: ui.hasBlockShadow
              ? ui.params.expandPx
              : (propertiesRef.current.blockShadowExpandPx ?? DEFAULT_BLOCK_SHADOW_PARAMS.expandPx),
            overprint: ui.hasBlockShadow
              ? ui.params.overprint
              : (propertiesRef.current.blockShadowOverprint ?? DEFAULT_BLOCK_SHADOW_PARAMS.overprint),
          };

          blockShadowDragRef.current = {
            mode: 'from_object',
            target,
            cx: c.x,
            cy: c.y,
            startPt: pointer,
            params,
            didDrag: false,
          };

          syncBlockShadowOverlay(target);
          onUpdateProperties({
            blockShadowOffsetX: params.offsetX,
            blockShadowOffsetY: params.offsetY,
            blockShadowColor: params.color,
            blockShadowSimplify: params.simplify,
            blockShadowRemoveHoles: params.removeHoles,
            blockShadowFromOutline: params.fromOutline,
            blockShadowExpandEnabled: params.expandEnabled,
            blockShadowExpandPx: params.expandPx,
            blockShadowOverprint: params.overprint,
          });
          canvas.requestRenderAll();
        } else {
          blockShadowDragRef.current = null;
          setBlockShadowOverlay(null);
          canvas.discardActiveObject();
          onSelectionChange(null);
          canvas.requestRenderAll();
        }
        return;
      }

      // Virtual Segment Delete Tool (Deletes only the clicked segment from a curve or shape edge)
      if (activeTool === 'virtual_segment_delete') {
        const target = resolveEventTarget(canvas, evt, opt);
        if (target && !(target as any).isDimension) {
          if (target.type === 'line') {
            canvas.remove(target);
            canvas.discardActiveObject();
            setDimOverlay(null);
            canvas.requestRenderAll();
            onCanvasModified?.();
            socketService.sendCanvasUpdate(canvas.toJSON(), 'remove');
            return;
          }

          if (target.type === 'path') {
            const workingPath = target as fabric.Path;
            const curveData = extractEditableCurveData(workingPath);
            const segHit = findClosestSegmentHit(curveData, pointer.x, pointer.y, 26 / curZoom);
            if (segHit) {
              const res = deleteSegmentFromPath(workingPath, segHit.seg.cmdIndex);
              if (res === 'delete_object') {
                canvas.remove(workingPath);
                canvas.discardActiveObject();
              } else if (res === 'modified') {
                workingPath.set({ fill: 'transparent' });
                workingPath.setCoords();
              }
              setDimOverlay(null);
              canvas.requestRenderAll();
              onCanvasModified?.();
              socketService.sendCanvasUpdate(canvas.toJSON(), 'modify');
            }
            return;
          }

          if (['rect', 'circle', 'ellipse', 'polygon'].includes(target.type || '')) {
            const converted = convertObjectToCurves(target);
            if (converted) {
              const curveData = extractEditableCurveData(converted);
              const segHit = findClosestSegmentHit(curveData, pointer.x, pointer.y, 26 / curZoom);
              if (segHit) {
                const idx = canvas.getObjects().indexOf(target);
                canvas.remove(target);
                if (idx >= 0) canvas.insertAt(idx, converted);
                else canvas.add(converted);
                const res = deleteSegmentFromPath(converted, segHit.seg.cmdIndex);
                if (res === 'delete_object') {
                  canvas.remove(converted);
                  canvas.discardActiveObject();
                } else {
                  converted.set({ fill: 'transparent' });
                  converted.setCoords();
                }
                setDimOverlay(null);
                canvas.requestRenderAll();
                onCanvasModified?.();
                socketService.sendCanvasUpdate(canvas.toJSON(), 'modify');
              }
            }
            return;
          }
        }
        return;
      }

      // Smooth Tool
      if (activeTool === 'smooth') {
        const target = resolveEventTarget(canvas, evt, opt);
        if (target && target.type === 'rect') {
          (target as any).set({ rx: 20, ry: 20 });
          canvas.requestRenderAll();
          onCanvasModified?.();
          socketService.sendCanvasUpdate(canvas.toJSON(), 'modify');
        } else if (target && target.type === 'path') {
          smoothPathCorners(target as fabric.Path);
          canvas.requestRenderAll();
          onCanvasModified?.();
          socketService.sendCanvasUpdate(canvas.toJSON(), 'modify');
        }
        return;
      }
    },
    [activeTool, currentFill, currentStroke, properties, zoomLevel, pan, onZoomChange, onSelectTool, onUpdateProperties, onSampleColors, powerClipPicking, onPickPowerClipContainer, fitTextPicking, onPickFitTextPath, isPowerClipEditing, onSelectionChange, onCanvasModified, syncCurveOverlay, commitAndCloseTransparencyPopup, openTransparencyPopupForTarget, lockObjForShapeTool, isEditableShapeTarget, convertToEditableCurveInPlace, hitTestCurveTargets, finishLassoSelection, finalizeLine2pChain]
  );

  const handleMouseMove = useCallback(
    (opt: any) => {
      const canvas = fabricRef.current;
      if (!canvas) return;

      const evt = opt.e as MouseEvent;
      const pointer = canvas.getScenePoint(evt);

      // Track cursor position for rulers and status bar
      setCursorPos((prev) =>
        prev.x === pointer.x && prev.y === pointer.y ? prev : { x: pointer.x, y: pointer.y }
      );
      onCursorMoveRef.current({ x: pointer.x, y: pointer.y });

      // Panning is handled globally via window mousemove so panning stays smooth outside canvas bounds
      if (isPanningRef.current) {
        return;
      }

      const currentSnap = snapConfigRef.current;
      const curZoom = zoomLevelRef.current || 1;

      // Interactive Import Placement hover & drag window preview
      if (pendingImportRef.current) {
        const item = pendingImportRef.current;
        const drag = importDragRef.current;
        if (drag && (evt.buttons & 1) === 1) {
          let tx = pointer.x;
          let ty = pointer.y;
          if (currentSnap?.enabled) {
            const osnap = findNearestOsnapPoint(
              pointer.x,
              pointer.y,
              canvas.getObjects(),
              null,
              pageConfigRef.current,
              currentSnap,
              curZoom,
              null
            );
            if (osnap) {
              tx = osnap.x;
              ty = osnap.y;
            }
          }
          drag.currX = tx;
          drag.currY = ty;
          drag.freeStretch = evt.shiftKey;
          const dist = Math.hypot(tx - drag.startX, ty - drag.startY);
          if (dist >= 6 / curZoom) {
            drag.didDrag = true;
          }
          if (drag.didDrag) {
            const rawW = Math.max(1, Math.abs(tx - drag.startX));
            const rawH = Math.max(1, Math.abs(ty - drag.startY));
            let fitW = rawW;
            let fitH = rawH;
            if (!evt.shiftKey && item.origWidth > 0 && item.origHeight > 0) {
              const s = Math.min(rawW / item.origWidth, rawH / item.origHeight);
              fitW = Math.max(1, item.origWidth * s);
              fitH = Math.max(1, item.origHeight * s);
            }
            const fitX = tx >= drag.startX ? drag.startX : drag.startX - fitW;
            const fitY = ty >= drag.startY ? drag.startY : drag.startY - fitH;
            setImportMarquee({
              dragX1: Math.min(drag.startX, tx),
              dragY1: Math.min(drag.startY, ty),
              dragX2: Math.max(drag.startX, tx),
              dragY2: Math.max(drag.startY, ty),
              fitX,
              fitY,
              fitW,
              fitH,
              freeStretch: evt.shiftKey,
            });
            setCadHud({
              x: tx,
              y: ty,
              text: `${Math.round(fitW)} × ${Math.round(fitH)} px${evt.shiftKey ? ' (Free)' : ''}`,
            });
          }
        } else {
          setCadHud({
            x: pointer.x,
            y: pointer.y,
            text: `Drag window to size • Double-click for ${Math.round(item.origWidth)}×${Math.round(item.origHeight)}`,
          });
        }
        return;
      }

      // Freehand Lasso Selection live preview (activates only after dragging while holding left mouse button)
      if ((activeTool === 'pick' || activeTool === 'freehand_pick') && lassoSelectionRef.current) {
        const lasso = lassoSelectionRef.current;
        lasso.cursor = { x: pointer.x, y: pointer.y };
        if (lasso.isHolding && (evt.buttons & 1) === 1) {
          const dragScreenDist = Math.hypot(evt.clientX - lasso.startScreen.x, evt.clientY - lasso.startScreen.y);
          if (!lasso.didFreehandDrag && dragScreenDist >= 4) {
            lasso.mode = 'freehand';
            lasso.didFreehandDrag = true;
          }
          if (lasso.didFreehandDrag) {
            const prev = lasso.points[lasso.points.length - 1];
            const stepThreshold = Math.max(2, 4 / curZoom);
            if (!prev || Math.hypot(pointer.x - prev.x, pointer.y - prev.y) >= stepThreshold) {
              lasso.points.push({ x: pointer.x, y: pointer.y });
            }
            setHoverSnapMarker(null);
            setLassoOverlay({
              points: [...lasso.points],
              cursor: lasso.cursor,
              closeSnap: false,
              mode: 'freehand',
            });
          }
        }
        return;
      }

      // Pick tool marquee selection: live temporary dashed blue tracking line (distance only, no angle)
      if (
        activeTool === 'pick' &&
        (evt.buttons & 1) === 1 &&
        pickDownMetaRef.current &&
        !pickDownMetaRef.current.hadTarget &&
        !pickDownMetaRef.current.hadTransformCorner &&
        !(canvas as any)._currentTransform
      ) {
        const downScene = pickDownMetaRef.current.downScene;
        const dx = pointer.x - downScene.x;
        const dy = pointer.y - downScene.y;
        const screenDist = Math.hypot(
          evt.clientX - pickDownMetaRef.current.downScreen.x,
          evt.clientY - pickDownMetaRef.current.downScreen.y
        );
        if (screenDist >= 4) {
          const dist = Math.round(Math.hypot(dx, dy) * 10) / 10;
          updateSelectionTrackingVector(null);
          updateCadHud({
            x: pointer.x,
            y: pointer.y,
            text: `${Math.round(Math.abs(dx))} × ${Math.round(Math.abs(dy))} px  ·  ${dist} px`,
          });
        }
      }

      // Shape Tool (F10): Node / Handle / Direct Segment Dragging + Marquee + Hover Detection
      if (activeTool === 'shape') {
        const curPath = activeCurvePathRef.current;
        const curData = curveDataRef.current;
        const drag = curveDragRef.current;

        if (drag?.mode === 'marquee') {
          setCurveMarquee({
            x1: Math.min(drag.startX, pointer.x),
            y1: Math.min(drag.startY, pointer.y),
            x2: Math.max(drag.startX, pointer.x),
            y2: Math.max(drag.startY, pointer.y),
          });
          return;
        }

        if (drag && curPath && curData) {
          if (drag.mode === 'node') {
            const pNode = curData.nodes.find((n) => n.cmdIndex === drag.primaryCmdIndex);
            const orthoActive = isOrthoActive(currentSnap, evt.shiftKey);
            const rawTarget = pNode
              ? {
                  x: drag.origNodeX + (pointer.x - drag.startX),
                  y: drag.origNodeY + (pointer.y - drag.startY),
                }
              : { x: pointer.x, y: pointer.y };

            let osnapPt: { x: number; y: number } | null = null;
            let nodeMarkers: SnapMarker[] = [];
            let nodeSnapLines: SnapGuideline[] = [];
            if (pNode && currentSnap?.enabled) {
              const osnap = findNearestOsnapPoint(
                rawTarget.x,
                rawTarget.y,
                canvas.getObjects(),
                curPath,
                pageConfigRef.current,
                currentSnap,
                curZoom,
                { x: drag.origNodeX, y: drag.origNodeY }
              );
              if (osnap) {
                osnapPt = { x: osnap.x, y: osnap.y };
                nodeMarkers = [
                  {
                    id: `node-osnap-${osnap.type}-${Math.round(osnap.x)}-${Math.round(osnap.y)}`,
                    x: osnap.x,
                    y: osnap.y,
                    type: osnap.type,
                    label: osnap.label,
                  },
                ];
                nodeSnapLines = [
                  {
                    id: `node-v-${Math.round(osnap.x)}`,
                    type: 'vertical',
                    pos: osnap.x,
                    label: osnap.label,
                    source: osnap.source,
                  },
                  {
                    id: `node-h-${Math.round(osnap.y)}`,
                    type: 'horizontal',
                    pos: osnap.y,
                    label: osnap.label,
                    source: osnap.source,
                  },
                ];
              }
            }

            let dx = pointer.x - drag.lastX;
            let dy = pointer.y - drag.lastY;
            let activeGuide: PolarGuide | null = null;

            if (pNode) {
              const res = projectPointWithOrthoAndOsnap(
                { x: drag.origNodeX, y: drag.origNodeY },
                rawTarget,
                osnapPt,
                orthoActive,
                false,
                curZoom
              );
              let resolvedPt = res.point;
              activeGuide = res.polarGuide;
              if (orthoActive && !osnapPt && activeGuide && currentSnap?.enabled) {
                const isHoriz = Math.abs(activeGuide.angleDeg) === 0 || Math.abs(activeGuide.angleDeg) === 180;
                const threshold = Math.min(120, Math.max(2.5, (currentSnap.snapThreshold || 14) / curZoom));
                const candidates = collectCandidateOsnapPoints(
                  canvas.getObjects(),
                  curPath,
                  pageConfigRef.current,
                  currentSnap
                );
                const axisMatch = findAxisAlignedOsnapTarget(
                  isHoriz ? resolvedPt.x : resolvedPt.y,
                  isHoriz ? 'x' : 'y',
                  candidates,
                  threshold,
                  curZoom
                );
                if (axisMatch) {
                  resolvedPt = isHoriz
                    ? { x: axisMatch.x, y: drag.origNodeY }
                    : { x: drag.origNodeX, y: axisMatch.y };
                  activeGuide = { ...activeGuide, point: resolvedPt };
                  nodeMarkers = [
                    {
                      id: `node-axis-${axisMatch.type}-${Math.round(axisMatch.x)}-${Math.round(axisMatch.y)}`,
                      x: axisMatch.x,
                      y: axisMatch.y,
                      type: axisMatch.type,
                      label: axisMatch.label,
                    },
                  ];
                  nodeSnapLines = [
                    {
                      id: `node-axis-line-${isHoriz ? 'v' : 'h'}-${Math.round(isHoriz ? axisMatch.x : axisMatch.y)}`,
                      type: isHoriz ? 'vertical' : 'horizontal',
                      pos: isHoriz ? axisMatch.x : axisMatch.y,
                      label: axisMatch.label,
                      source: axisMatch.source,
                    },
                  ];
                }
              }
              dx = resolvedPt.x - pNode.x;
              dy = resolvedPt.y - pNode.y;
            }
            updateActiveSnapMarkers(nodeMarkers);
            updateActiveSnapLines(nodeSnapLines);
            setActivePolarGuide(activeGuide);

            if (Math.abs(dx) > 1e-4 || Math.abs(dy) > 1e-4) {
              moveCurveNodes(curPath, selectedNodeIndicesRef.current, dx, dy);
              drag.lastX += dx;
              drag.lastY += dy;
              drag.didMutate = true;
              if (pNode) {
                const nextX = pNode.x + dx;
                const nextY = pNode.y + dy;
                const ndx = nextX - drag.origNodeX;
                const ndy = nextY - drag.origNodeY;
                const nDist = Math.round(Math.hypot(ndx, ndy) * 10) / 10;
                let nDeg = Math.round(((Math.atan2(ndy, ndx) * 180) / Math.PI) * 10) / 10;
                if (nDeg < 0) nDeg += 360;
                updateSelectionTrackingVector({
                  origin: { x: drag.origNodeX, y: drag.origNodeY },
                  target: { x: nextX, y: nextY },
                });
                updateCadHud({
                  x: nextX,
                  y: nextY,
                  text: `Δ ${nDist} px  ∠ ${nDeg}°${activeGuide?.isOrtho ? ' · ORTHO' : ''}`,
                });
              }
              syncCurveOverlay(curPath);
              canvas.requestRenderAll();
            }
            return;
          }

          if (drag.mode === 'handle') {
            let hx = pointer.x;
            let hy = pointer.y;
            const orthoActive = isOrthoActive(currentSnap, evt.shiftKey);
            const pNode = curData.nodes.find((n) => n.cmdIndex === drag.nodeCmdIndex);
            const osnap = currentSnap?.enabled
              ? findNearestOsnapPoint(
                  pointer.x,
                  pointer.y,
                  canvas.getObjects(),
                  curPath,
                  pageConfigRef.current,
                  currentSnap,
                  curZoom,
                  pNode ? { x: pNode.x, y: pNode.y } : null
                )
              : null;
            if (orthoActive && pNode) {
              const res = projectPointWithOrthoAndOsnap(
                { x: pNode.x, y: pNode.y },
                pointer,
                osnap ? { x: osnap.x, y: osnap.y } : null,
                true,
                false,
                curZoom
              );
              hx = res.point.x;
              hy = res.point.y;
              setActivePolarGuide(res.polarGuide);
              setActiveSnapMarkers([]);
            } else if (osnap) {
              hx = osnap.x;
              hy = osnap.y;
              setActivePolarGuide(null);
              setActiveSnapMarkers([
                {
                  id: `handle-osnap-${osnap.type}-${Math.round(osnap.x)}-${Math.round(osnap.y)}`,
                  x: osnap.x,
                  y: osnap.y,
                  type: osnap.type,
                  label: osnap.label,
                },
              ]);
            } else {
              setActivePolarGuide(null);
              setActiveSnapMarkers([]);
            }
            moveCurveHandle(curPath, drag.nodeCmdIndex, drag.which, hx, hy);
            drag.didMutate = true;
            if (pNode) {
              const hdx = hx - pNode.x;
              const hdy = hy - pNode.y;
              const hDist = Math.round(Math.hypot(hdx, hdy) * 10) / 10;
              let hDeg = Math.round(((Math.atan2(hdy, hdx) * 180) / Math.PI) * 10) / 10;
              if (hDeg < 0) hDeg += 360;
              updateSelectionTrackingVector({
                origin: { x: pNode.x, y: pNode.y },
                target: { x: hx, y: hy },
              });
              updateCadHud({
                x: hx,
                y: hy,
                text: `H: ${hDist} px  ∠ ${hDeg}°${orthoActive ? ' · ORTHO' : ''}`,
              });
            }
            syncCurveOverlay(curPath);
            canvas.requestRenderAll();
            return;
          }

          if (drag.mode === 'segment') {
            const updatedIdx = dragCurveSegment(curPath, drag.cmdIndex, pointer.x, pointer.y, drag.t);
            drag.cmdIndex = updatedIdx;
            activeSegmentRef.current = { cmdIndex: updatedIdx, t: drag.t };
            drag.didMutate = true;
            syncCurveOverlay(curPath);
            canvas.requestRenderAll();
            return;
          }
        } else if (curPath && curData && evt.buttons === 0) {
          // Manual Add-Node Mode (or Alt hover) shows exact live preview dot on segment or open extension
          if (addNodeModeRef.current || evt.altKey) {
            const segHit = findClosestSegmentHit(curData, pointer.x, pointer.y, 16 / curZoom);
            if (segHit) {
              setAddNodeHoverPreview({ point: segHit.point });
              canvas.defaultCursor = 'crosshair';
            } else if (addNodeModeRef.current && !curData.isClosed && curData.nodes.length > 0) {
              const lastNode = curData.nodes[curData.nodes.length - 1];
              setAddNodeHoverPreview({
                point: { x: pointer.x, y: pointer.y },
                extendFrom: { x: lastNode.x, y: lastNode.y },
              });
              canvas.defaultCursor = 'crosshair';
            } else {
              setAddNodeHoverPreview(null);
              canvas.defaultCursor = 'default';
            }
            return;
          }

          setAddNodeHoverPreview((prev) => (prev ? null : prev));
          const hoverHit = hitTestCurveTargets(
            curData,
            pointer.x,
            pointer.y,
            curZoom,
            selectedNodeIndicesRef.current
          );
          const hoverHandleKey =
            hoverHit?.kind === 'handle' ? `${hoverHit.node.cmdIndex}-${hoverHit.which}` : null;
          const hoverNodeCmd = hoverHit?.kind === 'node' ? hoverHit.node.cmdIndex : null;
          canvas.defaultCursor =
            hoverHit?.kind === 'handle' || hoverHit?.kind === 'node'
              ? 'pointer'
              : hoverHit?.kind === 'segment'
              ? 'move'
              : 'default';
          setCurveOverlay((prev) => {
            if (!prev) return prev;
            if (prev.hoverNodeCmd === hoverNodeCmd && prev.hoverHandleKey === hoverHandleKey) return prev;
            return { ...prev, hoverNodeCmd, hoverHandleKey };
          });
        }
        return;
      }

      // Freehand live vector stroke + magnetic start-loop & endpoint snap
      if (activeTool === 'freehand' && freehandDrawRef.current && evt.buttons === 1) {
        const st = freehandDrawRef.current;
        const pts = st.points;
        const startPt = pts[0];
        const prevPt = pts[pts.length - 1];
        const minSampleDist = Math.max(0.75, 2 / curZoom);
        const stepDist = Math.hypot(pointer.x - prevPt.x, pointer.y - prevPt.y);

        if (stepDist >= minSampleDist) {
          pts.push({ x: pointer.x, y: pointer.y });
          st.totalLen += stepDist;
        }

        const closeTol = Math.min(26, Math.max(8, 15 / curZoom));
        const minCloseStrokeLen = Math.max(12, 22 / curZoom);
        const distToStart = Math.hypot(pointer.x - startPt.x, pointer.y - startPt.y);

        setHoverSnapMarker(null);

        if (st.totalLen >= minCloseStrokeLen && pts.length >= 5 && distToStart <= closeTol) {
          st.closeToStart = true;
          st.closeExistingPath = false;
          st.snappedEndPt = { x: startPt.x, y: startPt.y };
          st.endSnap = null;
          setActiveSnapMarkers([
            {
              id: `fh-close-loop-${Math.round(startPt.x)}-${Math.round(startPt.y)}`,
              x: startPt.x,
              y: startPt.y,
              type: 'node',
              label: 'Close Path',
            },
          ]);
          setFreehandPreview({
            points: [...pts, { x: startPt.x, y: startPt.y }],
            closeToStart: true,
            closeExistingPath: false,
            snapTarget: { x: startPt.x, y: startPt.y, label: 'Close Path' },
          });
          setCadHud({
            x: startPt.x,
            y: startPt.y,
            text: 'Close Path — Release to close object',
          });
          return;
        }

        st.closeToStart = false;

        // Check closing onto opposite open endpoint of the same path where stroke started
        const openSnapTol = Math.min(24, Math.max(6, 14 / curZoom));
        if (
          st.startSnap?.pathObj &&
          st.startSnap.otherEnd &&
          st.totalLen >= 10 / curZoom &&
          Math.hypot(pointer.x - st.startSnap.otherEnd.x, pointer.y - st.startSnap.otherEnd.y) <= openSnapTol
        ) {
          const targetPt = st.startSnap.otherEnd;
          st.closeExistingPath = true;
          st.snappedEndPt = { x: targetPt.x, y: targetPt.y };
          st.endSnap = {
            x: targetPt.x,
            y: targetPt.y,
            pathObj: st.startSnap.pathObj,
            endRole: st.startSnap.endRole === 'start' ? 'end' : 'start',
            otherEnd: startPt,
            label: 'Close Path',
          };
          setActiveSnapMarkers([
            {
              id: `fh-close-existing-${Math.round(targetPt.x)}-${Math.round(targetPt.y)}`,
              x: targetPt.x,
              y: targetPt.y,
              type: 'node',
              label: 'Close Path',
            },
          ]);
          setFreehandPreview({
            points: [...pts, targetPt],
            closeToStart: false,
            closeExistingPath: true,
            snapTarget: { x: targetPt.x, y: targetPt.y, label: 'Close Path' },
          });
          setCadHud({
            x: targetPt.x,
            y: targetPt.y,
            text: 'Close Curve — Release to close path',
          });
          return;
        }

        st.closeExistingPath = false;

        // Check snapping end of freehand stroke to any existing endpoint / OSNAP point
        const endEndpoint =
          st.totalLen >= 8 / curZoom
            ? findNearestFreehandEndpoint(pointer.x, pointer.y, canvas.getObjects(), openSnapTol)
            : null;
        const endOsnap =
          !endEndpoint && st.totalLen >= 8 / curZoom && currentSnap?.enabled
            ? findNearestOsnapPoint(
                pointer.x,
                pointer.y,
                canvas.getObjects(),
                null,
                pageConfigRef.current,
                currentSnap,
                curZoom
              )
            : null;

        if (endEndpoint) {
          const pt = { x: endEndpoint.x, y: endEndpoint.y };
          st.snappedEndPt = pt;
          st.endSnap = endEndpoint;
          setActiveSnapMarkers([
            {
              id: `fh-end-ep-${Math.round(pt.x)}-${Math.round(pt.y)}`,
              x: pt.x,
              y: pt.y,
              type: 'node',
              label: endEndpoint.label,
            },
          ]);
          setFreehandPreview({
            points: [...pts, pt],
            closeToStart: false,
            closeExistingPath: false,
            snapTarget: { x: pt.x, y: pt.y, label: endEndpoint.label },
          });
          setCadHud({
            x: pt.x,
            y: pt.y,
            text: `Snap: ${endEndpoint.label}`,
          });
        } else if (endOsnap) {
          const pt = { x: endOsnap.x, y: endOsnap.y };
          st.snappedEndPt = pt;
          st.endSnap = null;
          setActiveSnapMarkers([
            {
              id: `fh-end-osnap-${endOsnap.type}-${Math.round(pt.x)}-${Math.round(pt.y)}`,
              x: pt.x,
              y: pt.y,
              type: endOsnap.type,
              label: endOsnap.label,
            },
          ]);
          setFreehandPreview({
            points: [...pts, pt],
            closeToStart: false,
            closeExistingPath: false,
            snapTarget: { x: pt.x, y: pt.y, label: endOsnap.label },
          });
          setCadHud({
            x: pt.x,
            y: pt.y,
            text: `Snap: ${endOsnap.label}`,
          });
        } else {
          st.snappedEndPt = null;
          st.endSnap = null;
          setActiveSnapMarkers([]);
          setFreehandPreview({
            points: [...pts, { x: pointer.x, y: pointer.y }],
            closeToStart: false,
            closeExistingPath: false,
            snapTarget: null,
          });
          setCadHud({
            x: pointer.x,
            y: pointer.y,
            text: `Freehand: ${Math.round(st.totalLen)} px`,
          });
        }
        return;
      }

      // 2-Point Line Live Rubber-Band Preview (supports both drag P1->P2 and click-click chaining)
      if (activeTool === 'line2p' && line2pStartRef.current) {
        const start = line2pStartRef.current;
        const chain = line2pChainRef.current;
        if (evt.buttons === 1 && chain?.downClient && !chain.dragMoved) {
          if (Math.hypot(evt.clientX - chain.downClient.x, evt.clientY - chain.downClient.y) >= 6) {
            chain.dragMoved = true;
          }
        }

        const orthoActive = isOrthoActive(currentSnap, evt.shiftKey);
        const otrack = resolveDrawingPointWithOtrack(
          start,
          pointer,
          canvas.getObjects(),
          chain?.previewObj || null,
          pageConfigRef.current,
          currentSnap,
          curZoom,
          orthoActive,
          (chain?.points || []).map((p, idx) => ({
            x: p.x,
            y: p.y,
            label: idx === 0 ? 'Start Point' : 'Endpoint',
            type: 'node',
          })),
          'line2p'
        );
        let endPt = otrack.point;

        const firstPt = chain && chain.points.length >= 3 ? chain.points[0] : null;
        const closeToStart =
          !!firstPt && Math.hypot(endPt.x - firstPt.x, endPt.y - firstPt.y) <= 10 / curZoom;
        if (closeToStart && firstPt) {
          endPt = { x: firstPt.x, y: firstPt.y };
        }

        setHoverSnapMarker(null);
        if (closeToStart && firstPt) {
          setActiveSnapLines([]);
          setActiveSnapMarkers([
            {
              id: `line2p-close-${Math.round(firstPt.x)}-${Math.round(firstPt.y)}`,
              x: firstPt.x,
              y: firstPt.y,
              type: 'node',
              label: 'Close Path',
            },
          ]);
        } else {
          setActiveSnapLines(otrack.snapLines);
          setActiveSnapMarkers(otrack.snapMarkers);
        }
        setActivePolarGuide(otrack.polarGuide);
        setLine2pPreview({ x1: start.x, y1: start.y, x2: endPt.x, y2: endPt.y });

        const len = Math.round(Math.hypot(endPt.x - start.x, endPt.y - start.y));
        let deg = Math.round(((Math.atan2(endPt.y - start.y, endPt.x - start.x) * 180) / Math.PI) * 10) / 10;
        if (deg < 0) deg += 360;
        setCadHud({
          x: endPt.x,
          y: endPt.y,
          text: closeToStart
            ? `Close Path (${len} px)`
            : `${len} px  ∠ ${deg}°${otrack.polarGuide?.isOrtho ? '  ORTHO' : ''}`,
        });
        return;
      }

      // Interactive Drop Shadow drag (drag outward from object, drag tip handle, or drag opacity handle)
      if (activeTool === 'shadow' && shadowDragRef.current) {
        (canvas as any)._currentTransform = null;
        const st = shadowDragRef.current;
        if (st.mode === 'from_object' || st.mode === 'tip') {
          let rawDx = st.mode === 'from_object' ? pointer.x - st.startPt.x : pointer.x - st.cx;
          let rawDy = st.mode === 'from_object' ? pointer.y - st.startPt.y : pointer.y - st.cy;
          if (!st.didDrag && Math.hypot(rawDx, rawDy) < 4 / curZoom) {
            return;
          }
          st.didDrag = true;

          if (evt.shiftKey) {
            const d = Math.hypot(rawDx, rawDy);
            const snapRad = (Math.round(((Math.atan2(rawDy, rawDx) * 180) / Math.PI) / 15) * 15 * Math.PI) / 180;
            rawDx = Math.cos(snapRad) * d;
            rawDy = Math.sin(snapRad) * d;
          }

          const offsetX = Math.round(rawDx * 10) / 10;
          const offsetY = Math.round(rawDy * 10) / 10;

          applyShadowToTarget(st.target, {
            offsetX,
            offsetY,
            blur: st.blur,
            transparency: st.transparency,
            colorHex: st.colorHex,
          });
          canvas.requestRenderAll();

          const rgba = formatShadowRgba(st.colorHex, Math.max(0, Math.min(1, 1 - st.transparency / 100)));
          setShadowOverlay({
            target: st.target,
            cx: st.cx,
            cy: st.cy,
            offsetX,
            offsetY,
            blur: st.blur,
            transparency: st.transparency,
            colorHex: st.colorHex,
            hasShadow: true,
          });
          onUpdateProperties({
            shadowColor: rgba,
            shadowBlur: st.blur,
            shadowOffsetX: offsetX,
            shadowOffsetY: offsetY,
          });

          const dist = Math.round(Math.hypot(offsetX, offsetY));
          const deg = dist > 0 ? normalizeAngleDeg((Math.atan2(offsetY, offsetX) * 180) / Math.PI) : 0;
          setCadHud({
            x: st.cx + offsetX,
            y: st.cy + offsetY,
            text: `Dist: ${dist} px · ∠ ${deg}° · Transp: ${st.transparency}%`,
          });
          return;
        }

        if (st.mode === 'opacity') {
          const curM = getShadowMetrics(extractTargetShadowForUi(st.target), {
            color: propertiesRef.current.shadowColor,
            blur: st.blur,
            offsetX: propertiesRef.current.shadowOffsetX,
            offsetY: propertiesRef.current.shadowOffsetY,
          });
          const vx = curM.offsetX;
          const vy = curM.offsetY;
          const lenSq = vx * vx + vy * vy;
          const t =
            lenSq > 1
              ? Math.max(0, Math.min(1, ((pointer.x - st.cx) * vx + (pointer.y - st.cy) * vy) / lenSq))
              : 0.5;
          const nextTransp = Math.max(0, Math.min(100, Math.round((1 - t) * 100)));
          st.transparency = nextTransp;

          applyShadowToTarget(st.target, {
            offsetX: vx,
            offsetY: vy,
            blur: st.blur,
            transparency: nextTransp,
            colorHex: st.colorHex,
          });
          canvas.requestRenderAll();

          const rgba = formatShadowRgba(st.colorHex, Math.max(0, Math.min(1, 1 - nextTransp / 100)));
          setShadowOverlay({
            target: st.target,
            cx: st.cx,
            cy: st.cy,
            offsetX: vx,
            offsetY: vy,
            blur: st.blur,
            transparency: nextTransp,
            colorHex: st.colorHex,
            hasShadow: true,
          });
          onUpdateProperties({
            shadowColor: rgba,
            shadowBlur: st.blur,
            shadowOffsetX: vx,
            shadowOffsetY: vy,
          });
          setCadHud({
            x: pointer.x,
            y: pointer.y,
            text: `Transparency: ${nextTransp}% (Opacity ${100 - nextTransp}%)`,
          });
          return;
        }
      }

      // Interactive Contour drag (inward/outward from object, drag tip handle, or drag steps slider)
      if (activeTool === 'contour' && contourDragRef.current) {
        (canvas as any)._currentTransform = null;
        const st = contourDragRef.current;

        if (st.mode === 'from_object' || st.mode === 'tip') {
          let nextDir: ContourDirection = st.direction;
          let rawOffset = st.offsetPx;
          let tipX = st.anchorX;

          if (st.mode === 'from_object') {
            const dragDist = Math.hypot(pointer.x - st.startPt.x, pointer.y - st.startPt.y);
            if (!st.didDrag && dragDist < 4 / curZoom) {
              return;
            }
            st.didDrag = true;

            const startDist = Math.hypot(st.startPt.x - st.cx, st.startPt.y - st.cy);
            const curDist = Math.hypot(pointer.x - st.cx, pointer.y - st.cy);
            const radialDelta = curDist - startDist;

            if (radialDelta >= 0) {
              nextDir = 'outside';
              rawOffset = Math.max(1, radialDelta) / Math.max(1, st.steps);
            } else {
              nextDir = st.direction === 'center' ? 'center' : 'inside';
              rawOffset = Math.max(1, Math.min(Math.min(st.halfW, st.halfH) - 2, -radialDelta)) / Math.max(1, st.steps);
            }
          } else {
            const signedReach = pointer.x - st.anchorX;
            if (signedReach >= 0) {
              nextDir = 'outside';
              rawOffset = Math.max(1, signedReach) / Math.max(1, st.steps);
            } else {
              nextDir = st.direction === 'center' ? 'center' : 'inside';
              rawOffset = Math.max(1, Math.min(Math.min(st.halfW, st.halfH) - 2, -signedReach)) / Math.max(1, st.steps);
            }
          }

          if (evt.shiftKey) {
            rawOffset = Math.max(2, Math.round(rawOffset / 2) * 2);
          }
          const offsetPx = Math.max(1, Math.min(200, Math.round(rawOffset * 10) / 10));
          st.direction = nextDir;
          st.offsetPx = offsetPx;

          if (nextDir === 'outside') {
            tipX = st.anchorX + st.steps * offsetPx;
          } else if (nextDir === 'center') {
            tipX = st.anchorX - Math.max(4, st.halfW - 4);
          } else {
            tipX = st.anchorX - Math.min(Math.max(4, st.halfW - 4), st.steps * offsetPx);
          }

          setContourOverlay({
            target: st.target,
            anchorX: st.anchorX,
            anchorY: st.anchorY,
            tipX,
            tipY: st.anchorY,
            direction: nextDir,
            steps: st.steps,
            offsetPx,
            outlineColor: st.outlineColor,
            fillColor: st.fillColor,
            hasContour: true,
          });
          onUpdateProperties({
            contourDirection: nextDir,
            contourSteps: st.steps,
            contourOffset: offsetPx,
            contourOutlineColor: st.outlineColor,
            contourFillColor: st.fillColor,
          });
          const dirLabel = nextDir === 'outside' ? 'Outside' : nextDir === 'center' ? 'Center' : 'Inside';
          setCadHud({
            x: tipX,
            y: st.anchorY,
            text: `${dirLabel} · ${st.steps} steps · ${offsetPx} px offset`,
          });

          void applyContourParamsToTarget(
            canvas,
            st.target,
            {
              direction: nextDir,
              steps: st.steps,
              offsetPx,
              outlineColor: st.outlineColor,
              fillColor: st.fillColor,
            },
            { lockForContourTool: true }
          );
          return;
        }

        if (st.mode === 'steps') {
          const curOverlay = contourOverlayRef.current;
          const tipX = curOverlay?.tipX ?? st.anchorX + st.steps * st.offsetPx;
          const spanX = tipX - st.anchorX;
          const t =
            Math.abs(spanX) > 2
              ? Math.max(0.05, Math.min(1, (pointer.x - st.anchorX) / spanX))
              : 0.25;
          const nextSteps = Math.max(1, Math.min(25, Math.round(t * 20)));
          st.steps = nextSteps;

          const nextTipX =
            st.direction === 'outside'
              ? st.anchorX + nextSteps * st.offsetPx
              : st.direction === 'center'
              ? st.anchorX - Math.max(4, st.halfW - 4)
              : st.anchorX - Math.min(Math.max(4, st.halfW - 4), nextSteps * st.offsetPx);

          setContourOverlay({
            target: st.target,
            anchorX: st.anchorX,
            anchorY: st.anchorY,
            tipX: nextTipX,
            tipY: st.anchorY,
            direction: st.direction,
            steps: nextSteps,
            offsetPx: st.offsetPx,
            outlineColor: st.outlineColor,
            fillColor: st.fillColor,
            hasContour: true,
          });
          onUpdateProperties({
            contourDirection: st.direction,
            contourSteps: nextSteps,
            contourOffset: st.offsetPx,
            contourOutlineColor: st.outlineColor,
            contourFillColor: st.fillColor,
          });
          setCadHud({
            x: pointer.x,
            y: pointer.y,
            text: `Contour Steps: ${nextSteps} · Offset: ${st.offsetPx} px`,
          });

          void applyContourParamsToTarget(
            canvas,
            st.target,
            {
              direction: st.direction,
              steps: nextSteps,
              offsetPx: st.offsetPx,
              outlineColor: st.outlineColor,
              fillColor: st.fillColor,
            },
            { lockForContourTool: true }
          );
          return;
        }
      }

      // Interactive Blend drag (drag from Object A to Object B, or drag mid-line Steps slider)
      if (activeTool === 'blend' && blendDragRef.current) {
        (canvas as any)._currentTransform = null;
        const st = blendDragRef.current;

        if (st.mode === 'pick_end') {
          const dragDist = Math.hypot(pointer.x - st.startPt.x, pointer.y - st.startPt.y);
          if (!st.didDrag && dragDist < 6 / curZoom) {
            return;
          }
          st.didDrag = true;

          // Find second target object under cursor (exclude start object, steps, guidelines, dimensions)
          const objs = canvas.getObjects();
          let hoverObj: fabric.FabricObject | null = null;
          const scenePt = new fabric.Point(pointer.x, pointer.y);
          for (let i = objs.length - 1; i >= 0; i--) {
            const cand = objs[i];
            if (
              cand === st.source ||
              !cand.visible ||
              (cand as any).isGuideline ||
              (cand as any).isDimension ||
              (cand as any).isBlendStep
            ) {
              continue;
            }
            cand.setCoords();
            if (cand.containsPoint(scenePt)) {
              hoverObj = cand;
              break;
            }
          }

          st.hoverTarget = hoverObj;
          const endCenter = hoverObj ? hoverObj.getCenterPoint() : pointer;
          st.endX = endCenter.x;
          st.endY = endCenter.y;

          setBlendOverlay({
            mode: 'picking',
            source: st.source,
            hoverTarget: hoverObj,
            startX: st.startX,
            startY: st.startY,
            endX: endCenter.x,
            endY: endCenter.y,
          });
          setCadHud({
            x: pointer.x,
            y: pointer.y,
            text: hoverObj
              ? `Release to Blend (${st.steps} steps)`
              : 'Drag onto second object to Blend',
          });
          return;
        }

        if (st.mode === 'steps' && st.target) {
          const vx = st.endX - st.startX;
          const vy = st.endY - st.startY;
          const lenSq = vx * vx + vy * vy;
          const t =
            lenSq > 1
              ? Math.max(0.03, Math.min(1, ((pointer.x - st.startX) * vx + (pointer.y - st.startY) * vy) / lenSq))
              : 0.5;
          const nextSteps = Math.max(1, Math.min(40, Math.round(t * 40)));
          st.steps = nextSteps;

          setBlendOverlay({
            mode: 'linked',
            blendId: st.blendId || '',
            source: st.source,
            target: st.target,
            startX: st.startX,
            startY: st.startY,
            endX: st.endX,
            endY: st.endY,
            steps: nextSteps,
            colorMode: st.colorMode,
            accelObject: st.accelObject,
            accelColor: st.accelColor,
          });
          onUpdateProperties({
            blendSteps: nextSteps,
            blendColorMode: st.colorMode,
            blendAccelObject: st.accelObject,
            blendAccelColor: st.accelColor,
          });
          setCadHud({
            x: pointer.x,
            y: pointer.y,
            text: `Blend Steps: ${nextSteps}`,
          });

          void applyBlendBetweenObjects(
            canvas,
            st.source,
            st.target,
            {
              steps: nextSteps,
              colorMode: st.colorMode,
              accelObject: st.accelObject,
              accelColor: st.accelColor,
            },
            { lockForBlendTool: true, blendId: st.blendId }
          );
          return;
        }
      }

      // Interactive Extrude 3D drag (from object -> VP, VP handle ×, or mid-line Depth slider |)
      if (activeTool === 'extrude' && extrudeDragRef.current) {
        (canvas as any)._currentTransform = null;
        const st = extrudeDragRef.current;

        if (st.mode === 'from_object' || st.mode === 'vp') {
          const dragDist = Math.hypot(pointer.x - st.startPt.x, pointer.y - st.startPt.y);
          if (st.mode === 'from_object' && !st.didDrag && dragDist < 4 / curZoom) {
            return;
          }
          st.didDrag = true;

          let ox = pointer.x - st.cx;
          let oy = pointer.y - st.cy;
          if (evt.shiftKey) {
            const dist = Math.hypot(ox, oy);
            const rawDeg = (Math.atan2(oy, ox) * 180) / Math.PI;
            const snappedDeg = Math.round(rawDeg / 15) * 15;
            const rad = (snappedDeg * Math.PI) / 180;
            ox = dist * Math.cos(rad);
            oy = dist * Math.sin(rad);
          }
          ox = Math.round(ox * 10) / 10;
          oy = Math.round(oy * 10) / 10;
          st.offsetX = ox;
          st.offsetY = oy;

          const vpX = st.cx + ox;
          const vpY = st.cy + oy;
          setExtrudeOverlay({
            target: st.target,
            cx: st.cx,
            cy: st.cy,
            vpX,
            vpY,
            extrudeType: st.extrudeType,
            offsetX: ox,
            offsetY: oy,
            depth: st.depth,
            colorMode: st.colorMode,
            solidColor: st.solidColor,
            shadeColor: st.shadeColor,
            lightIntensity: st.lightIntensity,
            showOutline: st.showOutline,
            hasExtrude: true,
          });
          onUpdateProperties({
            extrudeType: st.extrudeType,
            extrudeOffsetX: ox,
            extrudeOffsetY: oy,
            extrudeDepth: st.depth,
            extrudeColorMode: st.colorMode,
            extrudeColor: st.solidColor,
            extrudeShadeColor: st.shadeColor,
            extrudeLight: st.lightIntensity,
            extrudeOutline: st.showOutline,
          });
          const len = Math.round(Math.hypot(ox, oy));
          const deg = Math.round(normalizeAngleDeg((Math.atan2(oy, ox) * 180) / Math.PI));
          setCadHud({
            x: vpX,
            y: vpY,
            text: `3D Extrude · VP ${len} px  ∠ ${deg}° · Depth ${st.depth}%`,
          });

          void applyExtrudeParamsToTarget(
            canvas,
            st.target,
            {
              extrudeType: st.extrudeType,
              offsetX: ox,
              offsetY: oy,
              depth: st.depth,
              colorMode: st.colorMode,
              solidColor: st.solidColor,
              shadeColor: st.shadeColor,
              lightIntensity: st.lightIntensity,
              showOutline: st.showOutline,
            },
            { lockForExtrudeTool: true }
          );
          return;
        }

        if (st.mode === 'depth') {
          const vx = st.offsetX;
          const vy = st.offsetY;
          const lenSq = vx * vx + vy * vy;
          const t =
            lenSq > 1
              ? Math.max(0.05, Math.min(0.95, ((pointer.x - st.cx) * vx + (pointer.y - st.cy) * vy) / lenSq))
              : 0.5;
          const nextDepth = Math.max(5, Math.min(95, Math.round(t * 100)));
          st.depth = nextDepth;

          setExtrudeOverlay({
            target: st.target,
            cx: st.cx,
            cy: st.cy,
            vpX: st.cx + st.offsetX,
            vpY: st.cy + st.offsetY,
            extrudeType: st.extrudeType,
            offsetX: st.offsetX,
            offsetY: st.offsetY,
            depth: nextDepth,
            colorMode: st.colorMode,
            solidColor: st.solidColor,
            shadeColor: st.shadeColor,
            lightIntensity: st.lightIntensity,
            showOutline: st.showOutline,
            hasExtrude: true,
          });
          onUpdateProperties({
            extrudeDepth: nextDepth,
          });
          setCadHud({
            x: pointer.x,
            y: pointer.y,
            text: `Extrude Depth: ${nextDepth}%`,
          });

          void applyExtrudeParamsToTarget(
            canvas,
            st.target,
            {
              extrudeType: st.extrudeType,
              offsetX: st.offsetX,
              offsetY: st.offsetY,
              depth: nextDepth,
              colorMode: st.colorMode,
              solidColor: st.solidColor,
              shadeColor: st.shadeColor,
              lightIntensity: st.lightIntensity,
              showOutline: st.showOutline,
            },
            { lockForExtrudeTool: true }
          );
          return;
        }
      }

      // Interactive Envelope 8-Node Cage Drag
      if (activeTool === 'envelope' && envelopeDragRef.current) {
        (canvas as any)._currentTransform = null;
        const st = envelopeDragRef.current;
        const dragDist = Math.hypot(pointer.x - st.startPt.x, pointer.y - st.startPt.y);
        if (!st.didDrag && dragDist < 2 / curZoom) {
          return;
        }
        st.didDrag = true;

        const mirrorOpposite = evt.shiftKey || !!propertiesRef.current.envelopeMirror;
        const parallelOpposite = evt.ctrlKey || evt.metaKey;
        const nextCage = moveEnvelopeCageNode(st.baseCage, st.nodeId, pointer, st.mode, {
          mirrorOpposite,
          parallelOpposite,
        });
        st.cage = nextCage;

        const updatedTarget = applyEnvelopeCageToTarget(canvas, st.target, nextCage, st.mode, {
          activeNode: st.nodeId,
          lockForEnvelopeTool: true,
        });
        st.target = updatedTarget;

        setEnvelopeOverlay({
          target: updatedTarget,
          cage: nextCage,
          mode: st.mode,
          activeNode: st.nodeId,
          hasEnvelope: true,
        });

        const dx = Math.round(pointer.x - st.startPt.x);
        const dy = Math.round(pointer.y - st.startPt.y);
        const modeLabel =
          st.mode === 'single_arc'
            ? 'Single Arc'
            : st.mode === 'double_arc'
            ? 'Double Arc'
            : st.mode === 'unconstrained'
            ? 'Unconstrained'
            : 'Straight';
        setCadHud({
          x: pointer.x,
          y: pointer.y,
          text: `Envelope (${modeLabel}) · Δ ${dx}, ${dy} px${mirrorOpposite ? ' · Mirror' : ''}`,
        });
        return;
      }

      // Interactive Fill Live Handle / Draw Drag
      if (activeTool === 'gradient' && interactiveFillDragRef.current) {
        (canvas as any)._currentTransform = null;
        const st = interactiveFillDragRef.current;
        const dist = Math.hypot(pointer.x - st.startPt.x, pointer.y - st.startPt.y);
        if (!st.didDrag && dist < 3 / curZoom) {
          return;
        }
        st.didDrag = true;

        let nextCfg: InteractiveFillConfig = { ...st.config };
        if (st.handle === 'start') {
          const n = sceneToInteractiveFillNorm(st.target, pointer.x, pointer.y);
          nextCfg.startX = n.nx;
          nextCfg.startY = n.ny;
        } else if (st.handle === 'end' || st.handle === 'draw') {
          const n = sceneToInteractiveFillNorm(st.target, pointer.x, pointer.y);
          nextCfg.endX = n.nx;
          nextCfg.endY = n.ny;
        } else if (st.handle === 'mid') {
          const hs = getInteractiveFillHandlesScene(st.target, nextCfg);
          const vx = hs.end.x - hs.start.x;
          const vy = hs.end.y - hs.start.y;
          const lenSq = vx * vx + vy * vy;
          if (lenSq > 1) {
            const proj = ((pointer.x - hs.start.x) * vx + (pointer.y - hs.start.y) * vy) / lenSq;
            nextCfg.midpoint = Math.round(Math.max(5, Math.min(95, proj * 100)));
          }
        }
        st.config = nextCfg;
        applyInteractiveFillToTarget(canvas, st.target, nextCfg);
        setInteractiveFillOverlay({
          target: st.target,
          config: nextCfg,
          activeHandle: st.handle === 'draw' ? 'end' : st.handle,
        });
        onInteractiveFillChange?.(nextCfg);
        const angle = computeInteractiveFillAngleDeg(nextCfg);
        setCadHud({
          x: pointer.x,
          y: pointer.y,
          text: `Fill (${nextCfg.mode}) · ${angle}° · Mid ${Math.round(nextCfg.midpoint)}%`,
        });
        return;
      }

      // Cumulative Circular Swirl Drag (in both Distort and Envelope body drag)
      if ((activeTool === 'distort' || activeTool === 'envelope') && swirlDragRef.current) {
        (canvas as any)._currentTransform = null;
        const st = swirlDragRef.current;
        const dragDist = Math.hypot(pointer.x - st.startPt.x, pointer.y - st.startPt.y);
        if (!st.didOrbit && dragDist < 6 / curZoom) {
          return;
        }
        st.didOrbit = true;

        const radFromCenter = Math.hypot(pointer.x - st.center.x, pointer.y - st.center.y);
        const curAngle = Math.atan2(pointer.y - st.center.y, pointer.x - st.center.x);
        if (radFromCenter > 4 / curZoom) {
          let delta = curAngle - st.lastAngle;
          if (delta > Math.PI) delta -= Math.PI * 2;
          if (delta < -Math.PI) delta += Math.PI * 2;
          // Clamp total to +/- 10 full turns so geometry stays crisp & fast
          const maxRad = Math.PI * 2 * 10;
          st.accumulatedRad = Math.max(-maxRad, Math.min(maxRad, st.accumulatedRad + delta));
          st.lastAngle = curAngle;
        }

        const totalDegSigned = (st.accumulatedRad * 180) / Math.PI;
        const absDeg = Math.abs(totalDegSigned);
        const clockwise = totalDegSigned >= 0;
        const rotations = Math.min(10, Math.floor(absDeg / 360));
        const degrees = Math.round(absDeg % 360) % 360;
        const roundsDisplay = (absDeg / 360).toFixed(2);

        setSwirlOverlay({
          center: st.center,
          cursor: { x: pointer.x, y: pointer.y },
          radius: Math.max(18, radFromCenter),
          rounds: absDeg / 360,
          clockwise,
        });

        setCadHud({
          x: pointer.x,
          y: pointer.y,
          text: `Swirl · ${clockwise ? 'CW' : 'CCW'} · ${roundsDisplay} rounds (${Math.round(absDeg)}°)`,
        });

        // Rebuild path smoothly when angle changes by >= 2°
        if (Math.abs(Math.round(totalDegSigned) - st.lastAppliedDeg) >= 2 && absDeg >= 4) {
          st.lastAppliedDeg = Math.round(totalDegSigned);
          const nextParams: DistortParams = {
            ...st.baseParams,
            mode: 'twister',
            twisterClockwise: clockwise,
            twisterRotations: rotations,
            twisterDegrees: degrees,
          };
          const distorted = applyLiveDistortion(canvas, st.target, nextParams);
          if (st.sourceTool === 'envelope') {
            distorted.set({
              selectable: false,
              hasControls: false,
              hasBorders: false,
              lockMovementX: true,
              lockMovementY: true,
            });
            setEnvelopeOverlay(null);
          }
          st.target = distorted;
        }
        return;
      }

      // Interactive Block Shadow drag (from object or tip handle ■)
      if (activeTool === 'block_shadow' && blockShadowDragRef.current) {
        (canvas as any)._currentTransform = null;
        const st = blockShadowDragRef.current;
        const dragDist = Math.hypot(pointer.x - st.startPt.x, pointer.y - st.startPt.y);
        if (st.mode === 'from_object' && !st.didDrag && dragDist < 4 / curZoom) {
          return;
        }
        st.didDrag = true;

        let ox = st.mode === 'tip' ? pointer.x - st.cx : pointer.x - st.startPt.x;
        let oy = st.mode === 'tip' ? pointer.y - st.cy : pointer.y - st.startPt.y;
        if (evt.shiftKey) {
          const dist = Math.hypot(ox, oy);
          const rawDeg = (Math.atan2(oy, ox) * 180) / Math.PI;
          const snappedDeg = Math.round(rawDeg / 15) * 15;
          const rad = (snappedDeg * Math.PI) / 180;
          ox = dist * Math.cos(rad);
          oy = dist * Math.sin(rad);
        }
        ox = Math.round(ox * 10) / 10;
        oy = Math.round(oy * 10) / 10;
        st.params.offsetX = ox;
        st.params.offsetY = oy;

        setBlockShadowOverlay({
          target: st.target,
          cx: st.cx,
          cy: st.cy,
          offsetX: ox,
          offsetY: oy,
          color: st.params.color,
          simplify: st.params.simplify,
          removeHoles: st.params.removeHoles,
          fromOutline: st.params.fromOutline,
          expandEnabled: st.params.expandEnabled,
          expandPx: st.params.expandPx,
          overprint: st.params.overprint,
          hasBlockShadow: true,
        });
        onUpdateProperties({
          blockShadowOffsetX: ox,
          blockShadowOffsetY: oy,
        });

        const len = Math.round(Math.hypot(ox, oy));
        const deg = Math.round(normalizeAngleDeg((Math.atan2(oy, ox) * 180) / Math.PI));
        setCadHud({
          x: st.cx + ox,
          y: st.cy + oy,
          text: `Block Shadow · ${len} px  ∠ ${deg}°`,
        });

        void applyBlockShadowParamsToTarget(
          canvas,
          st.target,
          st.params,
          { lockForBlockShadowTool: true }
        );
        return;
      }

      // Active Shape / Connector Drawing with AutoCAD OSNAP + Polar/Ortho + Dynamic Input HUD
      if (isDrawingShapeRef.current && activeTempShapeRef.current) {
        const start = shapeStartRef.current;
        const shape = activeTempShapeRef.current;
        const isLinearTool = activeTool === 'connector';

        let endPt = { x: pointer.x, y: pointer.y };
        let currentGuide: PolarGuide | null = null;
        let osnap: CalculatedSnapPoint | null = null;
        const orthoActive = isOrthoActive(currentSnap, evt.shiftKey);

        if (isLinearTool) {
          const otrack = resolveDrawingPointWithOtrack(
            start,
            pointer,
            canvas.getObjects(),
            shape,
            pageConfigRef.current,
            currentSnap,
            curZoom,
            orthoActive,
            undefined,
            'conn'
          );
          endPt = otrack.point;
          currentGuide = otrack.polarGuide;
          osnap = otrack.directOsnap;
          setActivePolarGuide(otrack.polarGuide);
          setActiveSnapLines(otrack.snapLines);
          setActiveSnapMarkers(otrack.snapMarkers);
        } else {
          osnap = currentSnap?.enabled
            ? findNearestOsnapPoint(
                pointer.x,
                pointer.y,
                canvas.getObjects(),
                shape,
                pageConfigRef.current,
                currentSnap,
                curZoom,
                null
              )
            : null;
          setActiveSnapLines([]);
          if (osnap) {
            endPt = { x: osnap.x, y: osnap.y };
            setActiveSnapMarkers([
              {
                id: `draw-osnap-${osnap.type}-${Math.round(osnap.x)}-${Math.round(osnap.y)}`,
                x: osnap.x,
                y: osnap.y,
                type: osnap.type,
                label: osnap.label,
              },
            ]);
          } else {
            setActiveSnapMarkers([]);
          }
          setActivePolarGuide(null);
        }

        lastDrawnPointRef.current = endPt;

        if (shape.type === 'line') {
          (shape as fabric.Line).set({
            x2: endPt.x,
            y2: endPt.y,
          });
          const len = Math.round(Math.hypot(endPt.x - start.x, endPt.y - start.y));
          let deg = Math.round(((Math.atan2(endPt.y - start.y, endPt.x - start.x) * 180) / Math.PI) * 10) / 10;
          if (deg < 0) deg += 360;
          setCadHud({
            x: endPt.x,
            y: endPt.y,
            text: `${len} px  ∠ ${deg}°${currentGuide?.isOrtho ? '  ORTHO' : ''}`,
          });
          canvas.requestRenderAll();
          return;
        }

        const rawW = Math.abs(endPt.x - start.x);
        const rawH = Math.abs(endPt.y - start.y);
        const isSquare = evt.shiftKey && !osnap;
        const w = isSquare ? Math.max(rawW, rawH) : rawW;
        const h = isSquare ? Math.max(rawW, rawH) : rawH;
        const left = endPt.x < start.x ? start.x - w : start.x;
        const top = endPt.y < start.y ? start.y - h : start.y;
        const sw = shape.strokeWidth || 0;

        if (shape.type === 'rect') {
          shape.set({
            left: left - sw / 2,
            top: top - sw / 2,
            width: Math.max(2, w),
            height: Math.max(2, h),
            originX: 'left',
            originY: 'top',
          });
        } else if (shape.type === 'ellipse') {
          shape.set({
            left: left - sw / 2,
            top: top - sw / 2,
            rx: Math.max(1, w / 2),
            ry: Math.max(1, h / 2),
            originX: 'left',
            originY: 'top',
          });
        } else if (shape.type === 'polygon') {
          const baseW = shape.width || 80;
          const baseH = shape.height || 80;
          const scaleX = Math.max(0.05, w / baseW);
          const scaleY = Math.max(0.05, h / baseH);
          const finalScale = evt.shiftKey ? Math.max(scaleX, scaleY) : Math.min(scaleX, scaleY);
          shape.set({
            left: left - sw / 2,
            top: top - sw / 2,
            scaleX: finalScale,
            scaleY: finalScale,
            originX: 'left',
            originY: 'top',
          });
        }

        setCadHud({
          x: endPt.x,
          y: endPt.y,
          text: `${Math.round(w)} × ${Math.round(h)} px`,
        });
        canvas.requestRenderAll();
        return;
      }

      // 3-Point Curve live preview (chord drag or apex bow)
      if (activeTool === 'curve_3p' && curve3pStepRef.current) {
        const st = curve3pStepRef.current;
        const orthoActive = isOrthoActive(currentSnap, evt.shiftKey);
        let curPt = { x: pointer.x, y: pointer.y };
        let currentGuide: PolarGuide | null = null;
        if (st.phase === 'chord') {
          const otrack = resolveDrawingPointWithOtrack(
            st.p1,
            pointer,
            canvas.getObjects(),
            null,
            pageConfigRef.current,
            currentSnap,
            curZoom,
            orthoActive,
            undefined,
            'c3p'
          );
          curPt = otrack.point;
          currentGuide = otrack.polarGuide;
          setActivePolarGuide(otrack.polarGuide);
          setActiveSnapLines(otrack.snapLines);
          setActiveSnapMarkers(otrack.snapMarkers);
        } else {
          const osnap = currentSnap?.enabled
            ? findNearestOsnapPoint(pointer.x, pointer.y, canvas.getObjects(), null, pageConfigRef.current, currentSnap, curZoom, st.p1)
            : null;
          if (osnap) {
            curPt = { x: osnap.x, y: osnap.y };
            setActiveSnapMarkers([
              {
                id: `c3p-apex-${osnap.type}-${Math.round(osnap.x)}-${Math.round(osnap.y)}`,
                x: osnap.x,
                y: osnap.y,
                type: osnap.type,
                label: osnap.label,
              },
            ]);
          } else {
            setActiveSnapMarkers([]);
          }
          setActiveSnapLines([]);
          setActivePolarGuide(null);
        }

        if (st.phase === 'chord') {
          st.p2 = curPt;
          setCurve3pOverlay({ p1: st.p1, p2: curPt, apex: null });
          const len = Math.round(Math.hypot(curPt.x - st.p1.x, curPt.y - st.p1.y));
          setCadHud({
            x: curPt.x,
            y: curPt.y,
            text: `Chord: ${len} px${currentGuide?.isOrtho ? ' · ORTHO' : ''} (Release or click P2)`,
          });
        } else if (st.phase === 'apex' && st.p2) {
          setCurve3pOverlay({ p1: st.p1, p2: st.p2, apex: curPt });
          setCadHud({ x: curPt.x, y: curPt.y, text: `Click P3 to set curve arc` });
        }
        return;
      }

      // Bezier / Pen / B-Spline / Polyline Handle Dragging + Multi-Point Rubber-Band Preview
      if (['bezier', 'pen', 'b_spline', 'polyline'].includes(activeTool) && bezierNodesRef.current.length > 0) {
        const nodes = bezierNodesRef.current;
        const lastNode = nodes[nodes.length - 1];

        if ((activeTool === 'bezier' || activeTool === 'pen') && isDraggingBezierHandleRef.current && evt.buttons === 1) {
          const dist = Math.hypot(pointer.x - lastNode.x, pointer.y - lastNode.y);
          if (dist > 3 / curZoom) {
            lastNode.outX = pointer.x;
            lastNode.outY = pointer.y;
            lastNode.inX = 2 * lastNode.x - pointer.x;
            lastNode.inY = 2 * lastNode.y - pointer.y;

            if (nodes.length > 1) {
              const pathStr = buildPolylineOrBezierPathD(nodes, false);
              if (bezierPreviewRef.current) canvas.remove(bezierPreviewRef.current);
              const pathObj = new fabric.Path(pathStr, {
                fill: 'transparent',
                stroke: currentStroke && currentStroke !== 'transparent' ? currentStroke : '#000000',
                strokeWidth: properties.strokeWidth && properties.strokeWidth > 0 ? properties.strokeWidth : 0.25,
                strokeUniform: true,
                selectable: false,
                evented: false,
                hasControls: false,
              });
              (pathObj as any).isCurve = true;
              ensureObjectId(pathObj, `Curve ${nodes.length}`);
              bezierPreviewRef.current = pathObj;
              canvas.add(pathObj);
              canvas.requestRenderAll();
            }
          }
          setBezierPenPreview({
            nodes: nodes.map((n) => ({ ...n })),
            cursorPt: null,
            closeHighlight: false,
          });
          setCadHud({
            x: pointer.x,
            y: pointer.y,
            text: `Bezier Handle (${Math.round(dist)} px)`,
          });
          return;
        }

        if (evt.buttons === 0 || activeTool === 'b_spline' || activeTool === 'polyline') {
          const orthoActive = isOrthoActive(currentSnap, evt.shiftKey);
          const otrack = resolveDrawingPointWithOtrack(
            lastNode,
            pointer,
            canvas.getObjects(),
            bezierPreviewRef.current,
            pageConfigRef.current,
            currentSnap,
            curZoom,
            orthoActive,
            nodes.map((n, idx) => ({
              x: n.x,
              y: n.y,
              label: idx === 0 ? 'Start Point' : 'Node',
              type: 'node',
            })),
            'bezier'
          );
          let endPt = otrack.point;

          const firstNode = nodes[0];
          const minCloseCount = activeTool === 'b_spline' ? 3 : 2;
          const closeHighlight =
            nodes.length >= minCloseCount && Math.hypot(endPt.x - firstNode.x, endPt.y - firstNode.y) <= 10 / curZoom;
          if (closeHighlight) {
            endPt = { x: firstNode.x, y: firstNode.y };
          }

          setHoverSnapMarker(null);
          if (closeHighlight) {
            setActiveSnapLines([]);
            setActiveSnapMarkers([
              {
                id: `bezier-close-${Math.round(firstNode.x)}-${Math.round(firstNode.y)}`,
                x: firstNode.x,
                y: firstNode.y,
                type: 'node',
                label: 'Close Path',
              },
            ]);
          } else {
            setActiveSnapLines(otrack.snapLines);
            setActiveSnapMarkers(otrack.snapMarkers);
          }
          setActivePolarGuide(otrack.polarGuide);

          setBezierPenPreview({
            nodes: nodes.map((n) => ({ ...n })),
            cursorPt: endPt,
            closeHighlight,
          });
          setBezierRubberBand({ x1: lastNode.x, y1: lastNode.y, x2: endPt.x, y2: endPt.y });
          const len = Math.round(Math.hypot(endPt.x - lastNode.x, endPt.y - lastNode.y));
          let deg = Math.round(((Math.atan2(endPt.y - lastNode.y, endPt.x - lastNode.x) * 180) / Math.PI) * 10) / 10;
          if (deg < 0) deg += 360;
          setCadHud({
            x: endPt.x,
            y: endPt.y,
            text: `${len} px  ∠ ${deg}°${otrack.polarGuide?.isOrtho ? '  ORTHO' : ''}`,
          });
          return;
        }
      } else {
        setBezierRubberBand((prev) => (prev ? null : prev));
        setBezierPenPreview((prev) => (prev ? null : prev));
      }

      // Multi-step Linear / HV / Segment Dimension & Point-Picked Parameter Live Preview (P1 -> P2 -> Place anywhere P3)
      if (
        (['dimension', 'hv_dimension', 'segment_dimension'].includes(activeTool) && dimStepRef.current) ||
        (activeTool === 'param_pick' && paramPickStepRef.current)
      ) {
        const isParamPick = activeTool === 'param_pick';
        const st = isParamPick ? paramPickStepRef.current! : dimStepRef.current!;
        const snapForPick: SnapConfig | undefined = isParamPick
          ? {
              ...(currentSnap || {}),
              enabled: true,
              snapToGrid: Boolean(currentSnap?.snapToGrid),
              snapToObjects: true,
              snapToPage: true,
              snapToGuidelines: currentSnap?.snapToGuidelines ?? true,
              gridSize: currentSnap?.gridSize || 20,
              snapThreshold: Math.max(16, currentSnap?.snapThreshold || 14),
            }
          : currentSnap;
        const orthoActive = isOrthoActive(currentSnap, evt.shiftKey);
        const osnap = snapForPick?.enabled
          ? findNearestOsnapPoint(
              pointer.x,
              pointer.y,
              canvas.getObjects(),
              null,
              pageConfigRef.current,
              snapForPick,
              curZoom,
              st.phase === 'p2' ? st.p1 : null
            )
          : null;

        if (osnap) {
          setActiveSnapMarkers([
            {
              id: `dim-osnap-${osnap.type}-${Math.round(osnap.x)}-${Math.round(osnap.y)}`,
              x: osnap.x,
              y: osnap.y,
              type: osnap.type,
              label: osnap.label,
            },
          ]);
        } else {
          setActiveSnapMarkers([]);
        }

        if (st.phase === 'p2') {
          const polar = projectPointWithOrthoAndOsnap(
            st.p1,
            pointer,
            osnap ? { x: osnap.x, y: osnap.y } : null,
            orthoActive,
            !!snapForPick?.enabled,
            curZoom
          );
          const curPt = polar.point;
          st.p2 = curPt;
          setActivePolarGuide(polar.polarGuide);
          setDimOverlay({
            kind: 'linear_preview',
            tool: isParamPick ? 'param_pick' : (st as any).tool,
            phase: 'p2',
            p1: st.p1,
            p2: curPt,
            cursor: curPt,
            ...(isParamPick ? { pickMode: paramPickModeRef.current } : {}),
          });
          const len = Math.hypot(curPt.x - st.p1.x, curPt.y - st.p1.y);
          const formatted = formatDimensionValue(
            len,
            pageConfigRef.current.units,
            dimensionConfigRef.current
          );
          let deg = Math.round(((Math.atan2(curPt.y - st.p1.y, curPt.x - st.p1.x) * 180) / Math.PI) * 10) / 10;
          if (deg < 0) deg += 360;
          setCadHud({
            x: curPt.x,
            y: curPt.y,
            text: `${formatted}${osnap ? ` · ${osnap.label}` : ''}  ∠ ${deg}°${polar.polarGuide?.isOrtho ? '  ORTHO' : ''} — Click P2`,
          });
          return;
        }

        if (st.phase === 'place' && st.p2) {
          const curPt = osnap ? { x: osnap.x, y: osnap.y } : { x: pointer.x, y: pointer.y };
          setActivePolarGuide(null);
          setDimOverlay({
            kind: 'linear_preview',
            tool: isParamPick ? 'param_pick' : (st as any).tool,
            phase: 'place',
            p1: st.p1,
            p2: st.p2,
            cursor: curPt,
            ...(isParamPick ? { pickMode: paramPickModeRef.current } : {}),
          });
          let measuredPx = Math.hypot(st.p2.x - st.p1.x, st.p2.y - st.p1.y);
          if (isParamPick) {
            const pm = paramPickModeRef.current;
            if (pm === 'horizontal') measuredPx = Math.abs(st.p2.x - st.p1.x);
            else if (pm === 'vertical') measuredPx = Math.abs(st.p2.y - st.p1.y);
            else if (pm === 'auto') {
              measuredPx = computeHVDimensionGeometry(st.p1.x, st.p1.y, st.p2.x, st.p2.y, curPt).pxLen;
            }
          } else if ((st as any).tool === 'hv_dimension') {
            measuredPx = computeHVDimensionGeometry(st.p1.x, st.p1.y, st.p2.x, st.p2.y, curPt).pxLen;
          }
          const formatted = formatDimensionValue(
            measuredPx,
            pageConfigRef.current.units,
            dimensionConfigRef.current
          );
          setCadHud({
            x: curPt.x,
            y: curPt.y,
            text: isParamPick
              ? `Parameter: ${formatted} — Click to place`
              : `${formatted} — Click anywhere to place`,
          });
          return;
        }
      }

      // Multi-step Angular Dimension live preview
      if (activeTool === 'angular_dimension' && angularStepRef.current) {
        const st = angularStepRef.current;
        const orthoActive = isOrthoActive(currentSnap, evt.shiftKey);
        const osnap = currentSnap?.enabled
          ? findNearestOsnapPoint(pointer.x, pointer.y, canvas.getObjects(), null, pageConfigRef.current, currentSnap, curZoom, st.vertex)
          : null;
        const polar = projectPointWithOrthoAndOsnap(
          st.vertex,
          pointer,
          osnap ? { x: osnap.x, y: osnap.y } : null,
          orthoActive,
          !!currentSnap?.enabled,
          curZoom
        );
        const curPt = polar.point;
        setActivePolarGuide(polar.polarGuide);
        setDimOverlay({
          kind: 'angular',
          vx: st.vertex.x,
          vy: st.vertex.y,
          p1: st.p1,
          cursor: curPt,
        });
        if (st.p1) {
          const a1 = Math.atan2(st.p1.y - st.vertex.y, st.p1.x - st.vertex.x);
          const a2 = Math.atan2(curPt.y - st.vertex.y, curPt.x - st.vertex.x);
          let delta = a2 - a1;
          while (delta > Math.PI) delta -= Math.PI * 2;
          while (delta < -Math.PI) delta += Math.PI * 2;
          const deg = (Math.abs(delta) * 180) / Math.PI;
          setCadHud({
            x: curPt.x,
            y: curPt.y,
            text: `Angle: ${deg.toFixed(1)}°${polar.polarGuide?.isOrtho ? '  ORTHO' : ''}`,
          });
        } else {
          const r = Math.round(Math.hypot(curPt.x - st.vertex.x, curPt.y - st.vertex.y));
          setCadHud({
            x: curPt.x,
            y: curPt.y,
            text: `Ray 1 (${r} px)${polar.polarGuide?.isOrtho ? '  ORTHO' : ''}`,
          });
        }
        return;
      }

      // Multi-step 3-Point Callout live preview
      if (activeTool === 'callout' && calloutStepRef.current) {
        const st = calloutStepRef.current;
        const refOrigin = st.p2 || st.p1;
        const orthoActive = isOrthoActive(currentSnap, evt.shiftKey);
        const osnap = currentSnap?.enabled
          ? findNearestOsnapPoint(pointer.x, pointer.y, canvas.getObjects(), null, pageConfigRef.current, currentSnap, curZoom, refOrigin)
          : null;
        const polar = projectPointWithOrthoAndOsnap(
          refOrigin,
          pointer,
          osnap ? { x: osnap.x, y: osnap.y } : null,
          orthoActive,
          !!currentSnap?.enabled,
          curZoom
        );
        const curPt = polar.point;
        setActivePolarGuide(polar.polarGuide);
        setDimOverlay({
          kind: 'callout',
          p1: st.p1,
          p2: st.p2,
          cursor: curPt,
        });
        setCadHud({
          x: curPt.x,
          y: curPt.y,
          text: `${st.p2 ? 'Click to place callout label' : 'Click elbow point'}${polar.polarGuide?.isOrtho ? ' · ORTHO' : ''}`,
        });
        return;
      }

      // Crop Tool interactive drag/move/resize
      if (activeTool === 'crop' && cropDragRef.current) {
        const drag = cropDragRef.current;
        if (drag.mode === 'create') {
          const x = Math.min(drag.startX, pointer.x);
          const y = Math.min(drag.startY, pointer.y);
          const w = Math.max(2, Math.abs(pointer.x - drag.startX));
          const h = Math.max(2, Math.abs(pointer.y - drag.startY));
          setCropDraftRect({ x, y, width: w, height: h });
          setCadHud({ x: pointer.x, y: pointer.y, text: `Crop: ${Math.round(w)} × ${Math.round(h)} px` });
        } else if (drag.mode === 'move') {
          const nextRegion: CropRegion = {
            x: drag.orig.x + (pointer.x - drag.startX),
            y: drag.orig.y + (pointer.y - drag.startY),
            width: drag.orig.width,
            height: drag.orig.height,
          };
          onUpdateCropToolsConfig?.({ cropRegion: nextRegion });
          setCadHud({ x: pointer.x, y: pointer.y, text: `X: ${Math.round(nextRegion.x)}, Y: ${Math.round(nextRegion.y)}` });
        } else if (drag.mode === 'handle') {
          const dx = pointer.x - drag.startX;
          const dy = pointer.y - drag.startY;
          let { x, y, width, height } = drag.orig;
          if (drag.handle.includes('w')) {
            const newX = Math.min(x + width - 10, x + dx);
            width = x + width - newX;
            x = newX;
          }
          if (drag.handle.includes('e')) {
            width = Math.max(10, width + dx);
          }
          if (drag.handle.includes('n')) {
            const newY = Math.min(y + height - 10, y + dy);
            height = y + height - newY;
            y = newY;
          }
          if (drag.handle.includes('s')) {
            height = Math.max(10, height + dy);
          }
          const nextRegion: CropRegion = { x, y, width, height };
          onUpdateCropToolsConfig?.({ cropRegion: nextRegion });
          setCadHud({ x: pointer.x, y: pointer.y, text: `${Math.round(width)} × ${Math.round(height)} px` });
        }
        return;
      }

      // Knife Tool live cut line preview
      if (activeTool === 'knife' && knifeStartRef.current) {
        const start = knifeStartRef.current;
        const orthoActive = isOrthoActive(currentSnap, evt.shiftKey);
        const polar = applyPolarOrOrthoConstraint(start, pointer, orthoActive, !!currentSnap?.enabled, curZoom);
        const endPt = polar.point;
        setKnifePreviewLine({ x1: start.x, y1: start.y, x2: endPt.x, y2: endPt.y });
        setActivePolarGuide(polar.polarGuide);
        const len = Math.round(Math.hypot(endPt.x - start.x, endPt.y - start.y));
        let deg = Math.round(((Math.atan2(endPt.y - start.y, endPt.x - start.x) * 180) / Math.PI) * 10) / 10;
        if (deg < 0) deg += 360;
        setCadHud({
          x: endPt.x,
          y: endPt.y,
          text: `Cut: ${len} px  ∠ ${deg}°${polar.polarGuide?.isOrtho ? '  ORTHO' : ''}`,
        });
        return;
      }

      // Eraser Tool live nib tracking & stroke preview
      if (activeTool === 'eraser') {
        setEraserCursorPt({ x: pointer.x, y: pointer.y });
        if (eraserTrailRef.current && evt.buttons === 1) {
          const prev = eraserTrailRef.current[eraserTrailRef.current.length - 1];
          if (!prev || Math.hypot(pointer.x - prev.x, pointer.y - prev.y) >= 2.5) {
            eraserTrailRef.current.push({ x: pointer.x, y: pointer.y });
            setEraserTrailPreview([...eraserTrailRef.current]);
          }
          return;
        }
      }

      // Segment Dimension & Virtual Segment Delete live segment hover highlight
      if ((activeTool === 'segment_dimension' && !dimStepRef.current || activeTool === 'virtual_segment_delete') && evt.buttons === 0) {
        const segHit = findNearestObjectSegment(
          canvas.getObjects(),
          pointer.x,
          pointer.y,
          pageConfigRef.current,
          20 / curZoom
        );
        if (segHit) {
          const label = formatDimensionValue(
            segHit.lengthPx,
            pageConfigRef.current.units,
            dimensionConfigRef.current
          );
          setDimOverlay({
            kind: 'segment',
            x1: segHit.x1,
            y1: segHit.y1,
            x2: segHit.x2,
            y2: segHit.y2,
            label,
          });
          setCadHud({
            x: pointer.x,
            y: pointer.y,
            text: activeTool === 'virtual_segment_delete' ? `Delete Segment (${label})` : `Segment: ${label} (Click edge)`,
          });
        } else {
          setDimOverlay((prev) => (prev?.kind === 'segment' ? null : prev));
          setCadHud((prev) => (prev ? null : prev));
        }
      }

      // Hover AutoCAD OSNAP Marker in Pick Mode AND Drawing Tools (before click)
      const hoverSnapTools: ToolType[] = [
        'pick',
        'freehand_pick',
        'freehand',
        'line2p',
        'rectangle',
        'ellipse',
        'ellipse3p',
        'polygon',
        'star',
        'bezier',
        'pen',
        'b_spline',
        'polyline',
        'curve_3p',
        'dimension',
        'hv_dimension',
        'angular_dimension',
        'segment_dimension',
        'callout',
        'connector',
        'text',
        'spiral',
        'param_pick',
      ];

      if (
        hoverSnapTools.includes(activeTool) &&
        !grabbedPointRef.current &&
        evt.buttons === 0
      ) {
        const endpointTol = Math.min(22, Math.max(5, 13 / curZoom));
        const fhEndpoint =
          activeTool === 'freehand'
            ? findNearestFreehandEndpoint(pointer.x, pointer.y, canvas.getObjects(), endpointTol)
            : null;
        const hoverSnapCfg: SnapConfig | undefined =
          activeTool === 'param_pick'
            ? {
                enabled: true,
                snapToGrid: Boolean(currentSnap?.snapToGrid),
                snapToObjects: true,
                snapToPage: true,
                snapToGuidelines: currentSnap?.snapToGuidelines ?? true,
                gridSize: currentSnap?.gridSize || 20,
                snapThreshold: Math.max(16, currentSnap?.snapThreshold || 14),
              }
            : currentSnap;
        const osnap =
          !fhEndpoint && hoverSnapCfg?.enabled
            ? findNearestOsnapPoint(
                pointer.x,
                pointer.y,
                canvas.getObjects(),
                null,
                pageConfigRef.current,
                hoverSnapCfg,
                curZoom
              )
            : null;

        if (fhEndpoint) {
          setHoverSnapMarker({
            id: `hover-fh-ep-${Math.round(fhEndpoint.x)}-${Math.round(fhEndpoint.y)}`,
            x: fhEndpoint.x,
            y: fhEndpoint.y,
            type: 'node',
            label: fhEndpoint.label,
          });
        } else if (osnap) {
          setHoverSnapMarker({
            id: `hover-${osnap.type}-${Math.round(osnap.x)}-${Math.round(osnap.y)}`,
            x: osnap.x,
            y: osnap.y,
            type: osnap.type,
            label: osnap.label,
          });
        } else {
          setHoverSnapMarker((prev) => (prev ? null : prev));
        }
      } else {
        setHoverSnapMarker((prev) => (prev ? null : prev));
      }

      // Eyedropper live hover preview of Fill & Stroke colors
      if (activeTool === 'eyedropper' && evt.buttons === 0) {
        const subTarget = opt?.subTargets && opt.subTargets.length > 0 ? opt.subTargets[0] : null;
        const target = resolveEventTarget(canvas, evt, opt);
        if (target) {
          const { fill, stroke } = extractObjectColors(target, canvas, evt, subTarget);
          const fillLabel = fill === 'transparent' ? 'None' : fill.toUpperCase();
          const strokeLabel = stroke === 'transparent' ? 'None' : stroke.toUpperCase();
          setCadHud({
            x: pointer.x,
            y: pointer.y,
            text: `F: ${fillLabel}  S: ${strokeLabel}`,
            swatches: [fill, stroke],
          });
        } else {
          setCadHud((prev) => (prev ? null : prev));
        }
        setActivePolarGuide((prev) => (prev ? null : prev));
        return;
      }

      const isMidChainHover =
        activeTool === 'segment_dimension' ||
        activeTool === 'virtual_segment_delete' ||
        (activeTool === 'line2p' && !!line2pStartRef.current) ||
        (['bezier', 'pen', 'b_spline', 'polyline'].includes(activeTool) && bezierNodesRef.current.length > 0) ||
        (activeTool === 'curve_3p' && !!curve3pStepRef.current);

      if (evt.buttons === 0 && !isMidChainHover) {
        updateCadHud(null);
        setActivePolarGuide((prev) => (prev ? null : prev));
        updateSelectionTrackingVector(null);
      }
    },
    [activeTool, hitTestCurveTargets, updateActiveSnapLines, updateActiveSnapMarkers, updateSelectionTrackingVector, updateCadHud]
  );

  const handleMouseUp = useCallback(
    (opt: any) => {
      const canvas = fabricRef.current;
      if (!canvas) return;

      grabbedPointRef.current = null;
      dragOriginRef.current = null;
      isDraggingBezierHandleRef.current = false;

      const isMidChainDrawing =
        (activeTool === 'line2p' && !!line2pStartRef.current) ||
        (['bezier', 'pen', 'b_spline', 'polyline'].includes(activeTool) && bezierNodesRef.current.length > 0) ||
        (activeTool === 'curve_3p' && !!curve3pStepRef.current) ||
        (['dimension', 'hv_dimension', 'segment_dimension'].includes(activeTool) && !!dimStepRef.current) ||
        (activeTool === 'param_pick' && !!paramPickStepRef.current) ||
        (activeTool === 'angular_dimension' && !!angularStepRef.current) ||
        (activeTool === 'callout' && !!calloutStepRef.current);

      setActiveSnapLines([]);
      setActiveSnapMarkers([]);
      setSelectionTrackingVector(null);
      if (!isMidChainDrawing) {
        setActivePolarGuide(null);
        setCadHud(null);
      }

      // 2-Point Line drag-and-release support (single dragged segment keeps line2p active)
      if (activeTool === 'line2p' && line2pChainRef.current) {
        const chain = line2pChainRef.current;
        const wasSingleDrag = chain.dragMoved && chain.points.length === 1;
        chain.downClient = null;
        if (wasSingleDrag && opt?.e) {
          const evt = opt.e as MouseEvent;
          const pointer = canvas.getScenePoint(evt);
          const startPt = chain.points[0];
          const curSnap = snapConfigRef.current;
          const curZoom = zoomLevelRef.current || 1;
          const orthoActive = isOrthoActive(curSnap, evt.shiftKey);
          const otrack = resolveDrawingPointWithOtrack(
            startPt,
            pointer,
            canvas.getObjects(),
            chain.previewObj,
            pageConfigRef.current,
            curSnap,
            curZoom,
            orthoActive,
            chain.points.map((p, idx) => ({
              x: p.x,
              y: p.y,
              label: idx === 0 ? 'Start Point' : 'Endpoint',
              type: 'node',
            })),
            'line2p'
          );
          const endPt = otrack.point;
          if (Math.hypot(endPt.x - startPt.x, endPt.y - startPt.y) >= 1) {
            chain.points.push(endPt);
            finalizeLine2pChain(false);
            return;
          }
          chain.dragMoved = false;
        }
        return;
      }

      // Finalize Interactive Import Placement drag window (single click waits cleanly for double-click or next drag)
      if (pendingImportRef.current) {
        const d = importDragRef.current;
        const item = pendingImportRef.current;
        importDragRef.current = null;
        setImportMarquee(null);
        if (d && d.didDrag) {
          const rawW = Math.abs(d.currX - d.startX);
          const rawH = Math.abs(d.currY - d.startY);
          const curZoom = zoomLevelRef.current || 1;
          if (Math.max(rawW, rawH) >= 8 / curZoom) {
            let fitW = Math.max(1, rawW);
            let fitH = Math.max(1, rawH);
            if (!d.freeStretch && item.origWidth > 0 && item.origHeight > 0) {
              const s = Math.min(rawW / item.origWidth, rawH / item.origHeight);
              fitW = Math.max(1, item.origWidth * s);
              fitH = Math.max(1, item.origHeight * s);
            }
            const fitX = d.currX >= d.startX ? d.startX : d.startX - fitW;
            const fitY = d.currY >= d.startY ? d.startY : d.startY - fitH;
            onPlacePendingImportRef.current?.({
              mode: 'window',
              x: fitX,
              y: fitY,
              width: fitW,
              height: fitH,
            });
          }
        }
        return;
      }

      // Finalize Freehand drag lasso; cancel cleanly if user only single-clicked without drawing freehand
      if ((activeTool === 'pick' || activeTool === 'freehand_pick') && lassoSelectionRef.current) {
        const lasso = lassoSelectionRef.current;
        const evt = opt?.e as MouseEvent | undefined;
        lasso.isHolding = false;
        if (lasso.didFreehandDrag && lasso.points.length >= 3) {
          let minX = Infinity;
          let minY = Infinity;
          let maxX = -Infinity;
          let maxY = -Infinity;
          for (const p of lasso.points) {
            if (p.x < minX) minX = p.x;
            if (p.y < minY) minY = p.y;
            if (p.x > maxX) maxX = p.x;
            if (p.y > maxY) maxY = p.y;
          }
          const curZoom = zoomLevelRef.current || 1;
          if (Math.max(maxX - minX, maxY - minY) * curZoom >= 6) {
            finishLassoSelection(lasso.points, lasso.additive || Boolean(evt?.shiftKey));
            return;
          }
        }
        const shouldDeselect = !lasso.additive && !evt?.shiftKey && !!canvas.getActiveObject();
        cancelLassoSelection();
        if (shouldDeselect) {
          canvas.discardActiveObject();
          onSelectionChange(null);
          canvas.requestRenderAll();
        }
        return;
      }
      const pickMeta = pickDownMetaRef.current;
      pickDownMetaRef.current = null;

      // CorelDRAW-style 2nd click on any already-selected image or object toggles Rotation / Skew arc handles
      if (
        (activeTool === 'pick' || activeTool === 'freehand_pick') &&
        pickMeta &&
        !lassoSelectionRef.current &&
        !pickMeta.hadTransformCorner &&
        pickMeta.hadTarget
      ) {
        const evt = opt?.e as MouseEvent | undefined;
        const curActive = canvas.getActiveObject();
        if (
          evt &&
          evt.button === 0 &&
          !evt.shiftKey &&
          !evt.ctrlKey &&
          !evt.metaKey &&
          !evt.altKey &&
          curActive &&
          pickMeta.activeBefore === curActive &&
          !(curActive as any).isLocked &&
          !(curActive as any).isGuideline &&
          !(curActive as any).isEditing
        ) {
          const clickedSelectedObj =
            pickMeta.targetBefore === curActive ||
            (curActive.type === 'activeselection' &&
              !!pickMeta.targetBefore &&
              typeof (curActive as fabric.ActiveSelection).getObjects === 'function' &&
              (curActive as fabric.ActiveSelection).getObjects().includes(pickMeta.targetBefore));
          const screenDist = Math.hypot(
            evt.clientX - pickMeta.downScreen.x,
            evt.clientY - pickMeta.downScreen.y
          );
          const now = Date.now();
          const isFastSecondHalfOfDblClick =
            evt.detail >= 2 &&
            lastRotationToggleRef.current?.target === curActive &&
            now - lastRotationToggleRef.current.time < 420;
          if (clickedSelectedObj && screenDist < 5 && !isFastSecondHalfOfDblClick) {
            (curActive as any).__rotationMode = !(curActive as any).__rotationMode;
            lastRotationToggleRef.current = { target: curActive, time: now };
            syncObjectEndpointControls(curActive, endpointCallbacksRef.current);
            curActive.setCoords();
            canvas.requestRenderAll();
          }
        }
      }

      // Finalize Interactive Drop Shadow drag (or apply default shadow on click if target had none)
      if (activeTool === 'shadow' && shadowDragRef.current) {
        const st = shadowDragRef.current;
        shadowDragRef.current = null;
        let mutated = st.didDrag;
        if (!st.didDrag && st.mode === 'from_object' && !extractTargetShadowForUi(st.target)) {
          const defOx = 10;
          const defOy = 10;
          applyShadowToTarget(st.target, {
            offsetX: defOx,
            offsetY: defOy,
            blur: st.blur,
            transparency: st.transparency,
            colorHex: st.colorHex,
          });
          const rgba = formatShadowRgba(st.colorHex, Math.max(0, Math.min(1, 1 - st.transparency / 100)));
          onUpdateProperties({
            shadowColor: rgba,
            shadowBlur: st.blur,
            shadowOffsetX: defOx,
            shadowOffsetY: defOy,
          });
          mutated = true;
        }
        canvas.requestRenderAll();
        syncShadowOverlay(st.target);
        if (mutated) {
          onCanvasModified?.();
          socketService.sendCanvasUpdate(canvas.toJSON(), 'modify');
        }
        return;
      }

      // Finalize Interactive Contour drag (or apply default 3-step contour on click if target had none)
      if (activeTool === 'contour' && contourDragRef.current) {
        const st = contourDragRef.current;
        contourDragRef.current = null;
        const alreadyHas = extractTargetContourForUi(canvas, st.target).hasContour;
        if (!st.didDrag && st.mode === 'from_object' && !alreadyHas) {
          const defSteps = st.steps || DEFAULT_CONTOUR_PARAMS.steps;
          const defOffset = st.offsetPx || DEFAULT_CONTOUR_PARAMS.offsetPx;
          void applyContourParamsToTarget(
            canvas,
            st.target,
            {
              direction: st.direction || 'outside',
              steps: defSteps,
              offsetPx: defOffset,
              outlineColor: st.outlineColor,
              fillColor: st.fillColor,
            },
            { lockForContourTool: true }
          ).then((actual) => {
            onUpdateProperties({
              contourDirection: st.direction || 'outside',
              contourSteps: defSteps,
              contourOffset: defOffset,
              contourOutlineColor: st.outlineColor,
              contourFillColor: st.fillColor,
            });
            syncContourOverlay(actual);
            onCanvasModified?.();
            socketService.sendCanvasUpdate(canvas.toJSON(), 'modify');
          });
        } else if (st.didDrag) {
          void applyContourParamsToTarget(
            canvas,
            st.target,
            {
              direction: st.direction,
              steps: st.steps,
              offsetPx: st.offsetPx,
              outlineColor: st.outlineColor,
              fillColor: st.fillColor,
            },
            { lockForContourTool: true }
          ).then((actual) => {
            syncContourOverlay(actual);
            onCanvasModified?.();
            socketService.sendCanvasUpdate(canvas.toJSON(), 'modify');
          });
        } else {
          syncContourOverlay(st.target);
        }
        return;
      }

      // Finalize Interactive Blend drag (between Object A -> Object B, or Steps slider)
      if (activeTool === 'blend' && blendDragRef.current) {
        const st = blendDragRef.current;
        blendDragRef.current = null;
        if (st.mode === 'pick_end' && st.didDrag && st.hoverTarget && st.hoverTarget !== st.source) {
          const targetObj = st.hoverTarget;
          void applyBlendBetweenObjects(
            canvas,
            st.source,
            targetObj,
            {
              steps: st.steps,
              colorMode: st.colorMode,
              accelObject: st.accelObject,
              accelColor: st.accelColor,
            },
            { lockForBlendTool: true }
          ).then((res) => {
            if (res) {
              canvas.setActiveObject(res.source);
              onSelectionChange(res.source);
              onUpdateProperties({
                blendSteps: res.params.steps,
                blendColorMode: res.params.colorMode,
                blendAccelObject: res.params.accelObject,
                blendAccelColor: res.params.accelColor,
              });
              syncBlendOverlay(res.source);
              onCanvasModified?.();
              socketService.sendCanvasUpdate(canvas.toJSON(), 'modify');
            }
          });
        } else if (st.mode === 'steps' && st.target) {
          void applyBlendBetweenObjects(
            canvas,
            st.source,
            st.target,
            {
              steps: st.steps,
              colorMode: st.colorMode,
              accelObject: st.accelObject,
              accelColor: st.accelColor,
            },
            { lockForBlendTool: true, blendId: st.blendId }
          ).then((res) => {
            if (res) {
              syncBlendOverlay(res.source);
              onCanvasModified?.();
              socketService.sendCanvasUpdate(canvas.toJSON(), 'modify');
            }
          });
        } else {
          syncBlendOverlay(st.source);
        }
        return;
      }

      // Finalize Interactive Extrude 3D drag (or apply default 3D extrusion on single click if none)
      if (activeTool === 'extrude' && extrudeDragRef.current) {
        const st = extrudeDragRef.current;
        extrudeDragRef.current = null;
        const alreadyHas = extractTargetExtrudeForUi(canvas, st.target).hasExtrude;
        if (!st.didDrag && st.mode === 'from_object' && !alreadyHas) {
          void applyExtrudeParamsToTarget(
            canvas,
            st.target,
            {
              extrudeType: st.extrudeType,
              offsetX: st.offsetX,
              offsetY: st.offsetY,
              depth: st.depth,
              colorMode: st.colorMode,
              solidColor: st.solidColor,
              shadeColor: st.shadeColor,
              lightIntensity: st.lightIntensity,
              showOutline: st.showOutline,
            },
            { lockForExtrudeTool: true }
          ).then((actual) => {
            onUpdateProperties({
              extrudeType: st.extrudeType,
              extrudeOffsetX: st.offsetX,
              extrudeOffsetY: st.offsetY,
              extrudeDepth: st.depth,
              extrudeColorMode: st.colorMode,
              extrudeColor: st.solidColor,
              extrudeShadeColor: st.shadeColor,
              extrudeLight: st.lightIntensity,
              extrudeOutline: st.showOutline,
            });
            syncExtrudeOverlay(actual);
            onCanvasModified?.();
            socketService.sendCanvasUpdate(canvas.toJSON(), 'modify');
          });
        } else {
          syncExtrudeOverlay(st.target);
          if (st.didDrag) {
            onCanvasModified?.();
            socketService.sendCanvasUpdate(canvas.toJSON(), 'modify');
          }
        }
        return;
      }

      // Finalize Interactive Envelope 8-node drag
      if (activeTool === 'envelope' && envelopeDragRef.current) {
        const st = envelopeDragRef.current;
        envelopeDragRef.current = null;
        setCadHud(null);
        if (st.didDrag) {
          canvas.setActiveObject(st.target);
          onSelectionChange(st.target);
          syncEnvelopeOverlay(st.target);
          onCanvasModified?.();
          socketService.sendCanvasUpdate(canvas.toJSON(), 'modify');
        }
        return;
      }

      // Finalize Interactive Fill Live Drag
      if (activeTool === 'gradient' && interactiveFillDragRef.current) {
        const st = interactiveFillDragRef.current;
        interactiveFillDragRef.current = null;
        setCadHud(null);
        if (st.didDrag) {
          applyInteractiveFillToTarget(canvas, st.target, st.config);
          setInteractiveFillOverlay({
            target: st.target,
            config: st.config,
            activeHandle: null,
          });
          onInteractiveFillChange?.(st.config);
          onSelectionChange(st.target);
          onCanvasModified?.();
          socketService.sendCanvasUpdate(canvas.toJSON(), 'modify');
        }
        return;
      }

      // Finalize Circular Swirl Drag (in Distort or Envelope tool)
      if ((activeTool === 'distort' || activeTool === 'envelope') && swirlDragRef.current) {
        const st = swirlDragRef.current;
        swirlDragRef.current = null;
        setSwirlOverlay(null);
        setCadHud(null);
        if (st.didOrbit) {
          const totalDegSigned = (st.accumulatedRad * 180) / Math.PI;
          const absDeg = Math.abs(totalDegSigned);
          if (absDeg >= 4) {
            const finalParams: DistortParams = {
              ...st.baseParams,
              mode: 'twister',
              twisterClockwise: totalDegSigned >= 0,
              twisterRotations: Math.min(10, Math.floor(absDeg / 360)),
              twisterDegrees: Math.round(absDeg % 360) % 360,
            };
            const finalObj = applyLiveDistortion(canvas, st.target, finalParams);
            canvas.setActiveObject(finalObj);
            onSelectionChange(finalObj);
            if (st.sourceTool === 'envelope') {
              syncEnvelopeOverlay(finalObj);
            }
            onCanvasModified?.();
            socketService.sendCanvasUpdate(canvas.toJSON(), 'modify');
          }
        } else if (st.sourceTool === 'distort') {
          // Single click with Distort tool applies the current/default distortion
          const existingCfg = (st.target as any).distortConfig?.params;
          const nextParams = existingCfg || { ...DEFAULT_DISTORT_PARAMS };
          const distorted = applyLiveDistortion(canvas, st.target, nextParams);
          onSelectionChange(distorted);
          onCanvasModified?.();
          socketService.sendCanvasUpdate(canvas.toJSON(), 'modify');
        }
        return;
      }

      // Finalize Interactive Block Shadow drag (or apply default on single click if none)
      if (activeTool === 'block_shadow' && blockShadowDragRef.current) {
        const st = blockShadowDragRef.current;
        blockShadowDragRef.current = null;
        setCadHud(null);
        const alreadyHas = extractTargetBlockShadowForUi(canvas, st.target).hasBlockShadow;
        if (!st.didDrag && st.mode === 'from_object' && !alreadyHas) {
          void applyBlockShadowParamsToTarget(
            canvas,
            st.target,
            st.params,
            { lockForBlockShadowTool: true }
          ).then((actual) => {
            onUpdateProperties({
              blockShadowOffsetX: st.params.offsetX,
              blockShadowOffsetY: st.params.offsetY,
              blockShadowColor: st.params.color,
              blockShadowSimplify: st.params.simplify,
              blockShadowRemoveHoles: st.params.removeHoles,
              blockShadowFromOutline: st.params.fromOutline,
              blockShadowExpandEnabled: st.params.expandEnabled,
              blockShadowExpandPx: st.params.expandPx,
              blockShadowOverprint: st.params.overprint,
            });
            syncBlockShadowOverlay(actual);
            onCanvasModified?.();
            socketService.sendCanvasUpdate(canvas.toJSON(), 'modify');
          });
        } else {
          syncBlockShadowOverlay(st.target);
          if (st.didDrag) {
            onCanvasModified?.();
            socketService.sendCanvasUpdate(canvas.toJSON(), 'modify');
          }
        }
        return;
      }

      // Finalize Freehand vector stroke (with closed-loop & endpoint-to-endpoint closing)
      if (activeTool === 'freehand' && freehandDrawRef.current) {
        const st = freehandDrawRef.current;
        freehandDrawRef.current = null;
        setFreehandPreview(null);

        const curZoom = zoomLevelRef.current || 1;
        const curFill = currentFillRef.current;
        const curStroke =
          currentStrokeRef.current && currentStrokeRef.current !== 'transparent'
            ? currentStrokeRef.current
            : '#000000';
        const curProps = propertiesRef.current;
        const sw = curProps.strokeWidth && curProps.strokeWidth > 0 ? curProps.strokeWidth : 0.25;

        const pts = [...st.points];
        if (pts.length < 2 || st.totalLen < 2.5 / curZoom) {
          return;
        }

        const rdpEps = Math.max(0.7, 1.35 / curZoom);

        if (st.closeToStart) {
          const trimmed = [...pts];
          const trimRadius = Math.max(1.5, 3 / curZoom);
          while (
            trimmed.length > 3 &&
            Math.hypot(
              trimmed[trimmed.length - 1].x - trimmed[0].x,
              trimmed[trimmed.length - 1].y - trimmed[0].y
            ) <= trimRadius
          ) {
            trimmed.pop();
          }
          const simplified = simplifyPointsRDP(trimmed, rdpEps);
          if (simplified.length >= 3) {
            const cmds = buildFreehandCubicCommands(simplified, true);
            const pathObj = new fabric.Path(commandsToSvgD(cmds), {
              fill: curFill,
              stroke: curStroke,
              strokeWidth: sw,
              strokeUniform: true,
              strokeLineCap: 'round',
              strokeLineJoin: 'round',
              selectable: false,
              evented: false,
            });
            (pathObj as any).isCurve = true;
            ensureObjectId(pathObj, 'Closed Curve');
            if (isPowerClipEditing) {
              (pathObj as any).isPowerClipContent = true;
            }
            disableObjectCaching(pathObj);
            canvas.add(pathObj);
            pathObj.setCoords();
            canvas.discardActiveObject();
            canvas.requestRenderAll();
            onCanvasModified?.();
            socketService.sendCanvasUpdate(canvas.toJSON(), 'add', (pathObj as any).id, pathObj.toJSON());
            onNotifyToastRef.current?.('Freehand shape closed');
            return;
          }
        }

        if (st.closeExistingPath && st.startSnap?.pathObj && st.snappedEndPt) {
          const targetPath = st.startSnap.pathObj;
          const fullPts = [...pts, { ...st.snappedEndPt }];
          const simplified = simplifyPointsRDP(fullPts, rdpEps);
          const orderedPts = st.startSnap.endRole === 'end' ? simplified : [...simplified].reverse();
          const sceneCmds = buildFreehandCubicCommands(orderedPts, false);
          const localSegs: any[][] = [];
          for (let i = 1; i < sceneCmds.length; i++) {
            const cmd = sceneCmds[i];
            if (cmd[0] === 'C') {
              const c1 = sceneToPathCoord(targetPath, cmd[1], cmd[2]);
              const c2 = sceneToPathCoord(targetPath, cmd[3], cmd[4]);
              const p = sceneToPathCoord(targetPath, cmd[5], cmd[6]);
              localSegs.push(['C', c1.x, c1.y, c2.x, c2.y, p.x, p.y]);
            } else if (cmd[0] === 'L') {
              const p = sceneToPathCoord(targetPath, cmd[1], cmd[2]);
              localSegs.push(['L', p.x, p.y]);
            }
          }
          if (localSegs.length > 0 && Array.isArray(targetPath.path)) {
            targetPath.path = [...(targetPath.path as any[][]), ...localSegs, ['Z']] as any;
            targetPath.set({ fill: curFill, strokeUniform: true, selectable: false, evented: false, hasControls: false });
            finalizePathMutation(targetPath);
            disableObjectCaching(targetPath);
            canvas.discardActiveObject();
            canvas.requestRenderAll();
            onCanvasModified?.();
            socketService.sendCanvasUpdate(canvas.toJSON(), 'modify');
            onNotifyToastRef.current?.('Path closed');
            return;
          }
        }

        // Continuing outward from an open endpoint of an existing Path extends that same Path seamlessly
        if (st.startSnap?.pathObj && !st.closeExistingPath) {
          const targetPath = st.startSnap.pathObj;
          const finalPts = st.snappedEndPt ? [...pts, { ...st.snappedEndPt }] : pts;
          const simplified = simplifyPointsRDP(finalPts, rdpEps);
          if (simplified.length >= 2 && Array.isArray(targetPath.path)) {
            if (st.startSnap.endRole === 'start') {
              reverseCurveDirection(targetPath);
            }
            const sceneCmds = buildFreehandCubicCommands(simplified, false);
            const localSegs: any[][] = [];
            for (let i = 1; i < sceneCmds.length; i++) {
              const cmd = sceneCmds[i];
              if (cmd[0] === 'C') {
                const c1 = sceneToPathCoord(targetPath, cmd[1], cmd[2]);
                const c2 = sceneToPathCoord(targetPath, cmd[3], cmd[4]);
                const p = sceneToPathCoord(targetPath, cmd[5], cmd[6]);
                localSegs.push(['C', c1.x, c1.y, c2.x, c2.y, p.x, p.y]);
              } else if (cmd[0] === 'L') {
                const p = sceneToPathCoord(targetPath, cmd[1], cmd[2]);
                localSegs.push(['L', p.x, p.y]);
              }
            }
            if (localSegs.length > 0) {
              targetPath.path = [...(targetPath.path as any[][]), ...localSegs] as any;
              targetPath.set({ strokeUniform: true, selectable: false, evented: false, hasControls: false });
              finalizePathMutation(targetPath);
              disableObjectCaching(targetPath);
              syncObjectEndpointControls(targetPath, endpointCallbacksRef.current);
              canvas.discardActiveObject();
              canvas.requestRenderAll();
              onCanvasModified?.();
              socketService.sendCanvasUpdate(canvas.toJSON(), 'modify');
              return;
            }
          }
        }

        // Continuing outward from an endpoint of an existing Line merges it into one unified Path
        if (st.startSnap?.lineObj && st.startSnap.otherEnd && !st.closeExistingPath) {
          const targetLine = st.startSnap.lineObj;
          const finalPts = st.snappedEndPt ? [...pts, { ...st.snappedEndPt }] : pts;
          const simplified = simplifyPointsRDP(finalPts, rdpEps);
          if (simplified.length >= 2) {
            const lineLeadCmds: any[][] = [
              ['M', Number(st.startSnap.otherEnd.x.toFixed(2)), Number(st.startSnap.otherEnd.y.toFixed(2))],
              ['L', Number(st.startSnap.x.toFixed(2)), Number(st.startSnap.y.toFixed(2))],
            ];
            const freehandCmds = buildFreehandCubicCommands(simplified, false);
            const mergedCmds = [...lineLeadCmds, ...freehandCmds.slice(1)];
            const idx = canvas.getObjects().indexOf(targetLine);
            const mergedPath = new fabric.Path(commandsToSvgD(mergedCmds), {
              fill: 'transparent',
              stroke: (targetLine.stroke as string) || curStroke,
              strokeWidth: targetLine.strokeWidth || sw,
              strokeUniform: true,
              strokeLineCap: 'round',
              strokeLineJoin: 'round',
              selectable: false,
              evented: false,
              hasControls: false,
            });
            (mergedPath as any).isCurve = true;
            if ((targetLine as any).id) (mergedPath as any).id = (targetLine as any).id;
            if ((targetLine as any).layerId) (mergedPath as any).layerId = (targetLine as any).layerId;
            if ((targetLine as any).isPowerClipContent || isPowerClipEditing) {
              (mergedPath as any).isPowerClipContent = true;
            }
            ensureObjectId(mergedPath, 'Freehand Curve');
            disableObjectCaching(mergedPath);
            canvas.remove(targetLine);
            canvas.add(mergedPath);
            if (idx >= 0 && typeof canvas.moveObjectTo === 'function') {
              canvas.moveObjectTo(mergedPath, idx);
            }
            mergedPath.setCoords();
            canvas.discardActiveObject();
            canvas.requestRenderAll();
            onCanvasModified?.();
            socketService.sendCanvasUpdate(canvas.toJSON(), 'modify');
            return;
          }
        }

        const finalPts = st.snappedEndPt ? [...pts, { ...st.snappedEndPt }] : pts;
        const simplified = simplifyPointsRDP(finalPts, rdpEps);
        const cmds = buildFreehandCubicCommands(simplified, false);
        const pathObj = new fabric.Path(commandsToSvgD(cmds), {
          fill: 'transparent',
          stroke: curStroke,
          strokeWidth: sw,
          strokeUniform: true,
          strokeLineCap: 'round',
          strokeLineJoin: 'round',
          selectable: false,
          evented: false,
          hasControls: false,
        });
        (pathObj as any).isCurve = true;
        ensureObjectId(pathObj, 'Freehand Curve');
        if (isPowerClipEditing) {
          (pathObj as any).isPowerClipContent = true;
        }
        disableObjectCaching(pathObj);
        canvas.add(pathObj);
        pathObj.setCoords();
        canvas.discardActiveObject();
        canvas.requestRenderAll();
        onCanvasModified?.();
        socketService.sendCanvasUpdate(canvas.toJSON(), 'add', (pathObj as any).id, pathObj.toJSON());
        return;
      }

      // Finalize Shape Tool node/handle/segment/marquee operation
      if (activeTool === 'shape' && curveDragRef.current) {
        const drag = curveDragRef.current;
        const curPath = activeCurvePathRef.current;
        const curData = curveDataRef.current;
        curveDragRef.current = null;

        if (drag.mode === 'marquee') {
          const evt = opt.e as MouseEvent;
          const endPt = canvas.getScenePoint(evt);
          const minX = Math.min(drag.startX, endPt.x);
          const maxX = Math.max(drag.startX, endPt.x);
          const minY = Math.min(drag.startY, endPt.y);
          const maxY = Math.max(drag.startY, endPt.y);
          const isDragBox = maxX - minX > 4 || maxY - minY > 4;

          if (isDragBox) {
            let targetPath = curPath;
            let inside = curData
              ? curData.nodes
                  .filter((n) => n.x >= minX && n.x <= maxX && n.y >= minY && n.y <= maxY)
                  .map((n) => n.cmdIndex)
              : [];

            // If no active curve or no nodes of active curve inside box, auto-find curve/shape under window box
            if (inside.length === 0) {
              const allEditable = [...canvas.getObjects()]
                .reverse()
                .filter((o) => o.visible !== false && isEditableShapeTarget(o));
              for (const candidateObj of allEditable) {
                if (candidateObj.type === 'path') {
                  const cData = extractEditableCurveData(candidateObj as fabric.Path);
                  const cInside = cData.nodes
                    .filter((n) => n.x >= minX && n.x <= maxX && n.y >= minY && n.y <= maxY)
                    .map((n) => n.cmdIndex);
                  if (cInside.length > 0) {
                    targetPath = candidateObj as fabric.Path;
                    inside = cInside;
                    lockObjForShapeTool(candidateObj);
                    canvas.setActiveObject(candidateObj);
                    onSelectionChange(candidateObj);
                    break;
                  }
                } else {
                  const previewCurve = convertObjectToCurves(candidateObj);
                  if (previewCurve) {
                    const pData = extractEditableCurveData(previewCurve);
                    const pInside = pData.nodes
                      .filter((n) => n.x >= minX && n.x <= maxX && n.y >= minY && n.y <= maxY)
                      .map((n) => n.cmdIndex);
                    if (pInside.length > 0) {
                      const committed = convertToEditableCurveInPlace(canvas, candidateObj);
                      if (committed) {
                        targetPath = committed;
                        inside = pInside;
                        break;
                      }
                    }
                  }
                }
              }
            }

            if (targetPath) {
              activeSegmentRef.current = null;
              if (evt.shiftKey && targetPath === curPath) {
                const merged = new Set([...selectedNodeIndicesRef.current, ...inside]);
                selectedNodeIndicesRef.current = Array.from(merged);
              } else {
                selectedNodeIndicesRef.current = inside;
              }
              syncCurveOverlay(targetPath);
            }
          } else {
            // Simple click without drag: switch clicked object, extend open curve in Add Point mode, or clear node selection
            const clicked = drag.clickedTarget;
            if (clicked && clicked !== curPath) {
              if (isEditableShapeTarget(clicked)) {
                const editablePath =
                  clicked.type === 'path'
                    ? (clicked as fabric.Path)
                    : convertToEditableCurveInPlace(canvas, clicked);
                if (editablePath) {
                  lockObjForShapeTool(editablePath);
                  canvas.setActiveObject(editablePath);
                  onSelectionChange(editablePath);
                  selectedNodeIndicesRef.current = [];
                  activeSegmentRef.current = null;
                  syncCurveOverlay(editablePath);
                } else {
                  syncCurveOverlay(null);
                }
              } else {
                lockObjForShapeTool(clicked);
                canvas.setActiveObject(clicked);
                onSelectionChange(clicked);
                syncCurveOverlay(null);
              }
              canvas.requestRenderAll();
            } else if (addNodeModeRef.current && curPath && curData && !curData.isClosed) {
              const currentSnap = snapConfigRef.current;
              const curZoom = zoomLevelRef.current || 1;
              const osnap = currentSnap?.enabled
                ? findNearestOsnapPoint(
                    endPt.x,
                    endPt.y,
                    canvas.getObjects(),
                    null,
                    pageConfigRef.current,
                    currentSnap,
                    curZoom
                  )
                : null;
              const pt = osnap ? { x: osnap.x, y: osnap.y } : { x: endPt.x, y: endPt.y };
              const addedIdx = extendOpenCurveToPoint(curPath, pt.x, pt.y, true);
              if (addedIdx !== null) {
                selectedNodeIndicesRef.current = [addedIdx];
                activeSegmentRef.current = null;
                setAddNodeHoverPreview(null);
                syncCurveOverlay(curPath);
                canvas.requestRenderAll();
                onCanvasModified?.();
                socketService.sendCanvasUpdate(canvas.toJSON(), 'modify');
              }
            } else if (!evt.shiftKey && curPath) {
              selectedNodeIndicesRef.current = [];
              activeSegmentRef.current = null;
              syncCurveOverlay(curPath);
            }
          }

          setCurveMarquee(null);
          return;
        }

        setActiveSnapMarkers([]);
        setActivePolarGuide(null);
        setCadHud(null);
        if (drag.didMutate && curPath) {
          lockObjForShapeTool(curPath);
          syncCurveOverlay(curPath);
          reflowLinkedTextsForPath(canvas, curPath);
          const anchorPt = getObjectAnchorCoords(curPath, objectOriginRef.current);
          onUpdateProperties({
            x: anchorPt.x,
            y: anchorPt.y,
            width: (curPath.width || 0) * (curPath.scaleX || 1),
            height: (curPath.height || 0) * (curPath.scaleY || 1),
            angle: curPath.angle || 0,
          });
          canvas.requestRenderAll();
          onCanvasModified?.();
          socketService.sendCanvasUpdate(canvas.toJSON(), 'modify');
        }
        return;
      }

      // Finalize interactive Crop Region drag/move/resize (or click-to-select target object)
      if (activeTool === 'crop' && cropDragRef.current) {
        const drag = cropDragRef.current;
        cropDragRef.current = null;
        const evt = opt.e as MouseEvent;
        const endPt = canvas.getScenePoint(evt);
        const restoreCropSelectionVisual = () => {
          if (canvas.getActiveObject()) return;
          const allSet = new Set(canvas.getObjects());
          const saved = cropSelectedTargetsRef.current.filter(
            (o) =>
              o &&
              allSet.has(o) &&
              o.visible !== false &&
              !(o as any).excludeFromExport &&
              !(o as any).isDimension &&
              !(o as any).isGuideline
          );
          if (saved.length === 1) {
            saved[0].set({ hasControls: false, hasBorders: true, lockMovementX: true, lockMovementY: true });
            canvas.setActiveObject(saved[0]);
            onSelectionChange(saved[0]);
          } else if (saved.length > 1) {
            saved.forEach((o) =>
              o.set({ hasControls: false, lockMovementX: true, lockMovementY: true })
            );
            const multi = new fabric.ActiveSelection(saved, { canvas });
            multi.set({ hasControls: false, hasBorders: true, lockMovementX: true, lockMovementY: true });
            canvas.setActiveObject(multi);
            onSelectionChange(multi);
          }
        };
        if (drag.mode === 'create') {
          const left = Math.min(drag.startX, endPt.x);
          const top = Math.min(drag.startY, endPt.y);
          const width = Math.abs(endPt.x - drag.startX);
          const height = Math.abs(endPt.y - drag.startY);
          const dragDist = Math.hypot(endPt.x - drag.rawStartX, endPt.y - drag.rawStartY);
          setCropDraftRect(null);
          if (width >= 10 && height >= 10 && dragDist >= 6) {
            onUpdateCropToolsConfig?.({ cropRegion: { x: left, y: top, width, height } });
            restoreCropSelectionVisual();
          } else {
            onUpdateCropToolsConfig?.({ cropRegion: null });
            // Simple click (not drag) when no crop marquee was active -> select/toggle target object
            if (!drag.hadRegionBefore && dragDist < 6) {
              const hit = resolveEventTarget(canvas, evt);
              const validHit =
                hit &&
                hit.visible !== false &&
                !(hit as any).excludeFromExport &&
                !(hit as any).isDimension &&
                !(hit as any).isGuideline
                  ? hit
                  : null;

              if (validHit) {
                if (evt.shiftKey) {
                  const baseObjs =
                    canvas.getActiveObjects().length > 0
                      ? canvas.getActiveObjects()
                      : cropSelectedTargetsRef.current;
                  const prevObjs = baseObjs.filter(
                    (o) => !(o as any).isDimension && !(o as any).isGuideline
                  );
                  const exists = prevObjs.includes(validHit);
                  const nextObjs = exists
                    ? prevObjs.filter((o) => o !== validHit)
                    : [...prevObjs, validHit];
                  cropSelectedTargetsRef.current = nextObjs;
                  canvas.discardActiveObject();
                  if (nextObjs.length === 1) {
                    nextObjs[0].set({ hasControls: false, hasBorders: true, lockMovementX: true, lockMovementY: true });
                    canvas.setActiveObject(nextObjs[0]);
                    onSelectionChange(nextObjs[0]);
                  } else if (nextObjs.length > 1) {
                    nextObjs.forEach((o) =>
                      o.set({ hasControls: false, lockMovementX: true, lockMovementY: true })
                    );
                    const multi = new fabric.ActiveSelection(nextObjs, { canvas });
                    multi.set({ hasControls: false, hasBorders: true, lockMovementX: true, lockMovementY: true });
                    canvas.setActiveObject(multi);
                    onSelectionChange(multi);
                  } else {
                    onSelectionChange(null);
                  }
                } else {
                  cropSelectedTargetsRef.current = [validHit];
                  validHit.set({ hasControls: false, hasBorders: true, lockMovementX: true, lockMovementY: true });
                  canvas.setActiveObject(validHit);
                  onSelectionChange(validHit);
                }
              } else {
                cropSelectedTargetsRef.current = [];
                canvas.discardActiveObject();
                onSelectionChange(null);
              }
              canvas.requestRenderAll();
            } else {
              restoreCropSelectionVisual();
              canvas.requestRenderAll();
            }
          }
        } else {
          restoreCropSelectionVisual();
          canvas.requestRenderAll();
        }
        return;
      }

      // Finalize Knife Tool slice across all intersected objects
      if (activeTool === 'knife' && knifeStartRef.current) {
        const start = knifeStartRef.current;
        knifeStartRef.current = null;
        const evt = opt.e as MouseEvent;
        const pointer = canvas.getScenePoint(evt);
        const curZoom = zoomLevelRef.current || 1;
        const orthoActive = isOrthoActive(snapConfigRef.current, evt.shiftKey);
        const polar = applyPolarOrOrthoConstraint(start, pointer, orthoActive, !!snapConfigRef.current?.enabled, curZoom);
        const endPt = polar.point;
        setKnifePreviewLine(null);
        setActivePolarGuide(null);
        if (Math.hypot(endPt.x - start.x, endPt.y - start.y) >= 8) {
          const targets = [...canvas.getObjects()].filter(
            (o) => o.visible !== false && !(o as any).excludeFromExport && !(o as any).isDimension
          );
          const autoGap = cropToolsConfigRef.current?.knifeAutoGap ?? false;
          Promise.all(
            targets.map((obj) => sliceObjectByLineSegment(canvas, obj, start.x, start.y, endPt.x, endPt.y, autoGap))
          ).then(
            (results) => {
              const slicedPieces = results.filter((r): r is fabric.FabricObject[] => Array.isArray(r) && r.length > 0);
              if (slicedPieces.length > 0) {
                canvas.setActiveObject(slicedPieces[0][0]);
                onSelectionChange(slicedPieces[0][0]);
                canvas.requestRenderAll();
                onCanvasModified?.();
                socketService.sendCanvasUpdate(canvas.toJSON(), 'modify');
              }
            }
          );
        }
        return;
      }

      // Finalize Eraser Tool stroke
      if (activeTool === 'eraser' && eraserTrailRef.current) {
        const pts = [...eraserTrailRef.current];
        eraserTrailRef.current = null;
        setEraserTrailPreview(null);
        const cfg = cropToolsConfigRef.current || { eraserSize: 18, eraserNib: 'round', knifeAutoGap: false, cropRegion: null };
        applyEraserStrokeToObjects(canvas, pts, cfg.eraserSize, cfg.eraserNib).then((changed) => {
          if (changed) {
            canvas.discardActiveObject();
            canvas.requestRenderAll();
            onCanvasModified?.();
            socketService.sendCanvasUpdate(canvas.toJSON(), 'modify');
          }
        });
        return;
      }

      // 3-Point Curve mouse:up after dragging chord P1 -> P2
      if (activeTool === 'curve_3p' && curve3pStepRef.current && curve3pStepRef.current.phase === 'chord') {
        const st = curve3pStepRef.current;
        const p2 = st.p2 || st.p1;
        if (Math.hypot(p2.x - st.p1.x, p2.y - st.p1.y) >= 6) {
          curve3pStepRef.current = { p1: st.p1, p2, phase: 'apex' };
          setCurve3pOverlay({ p1: st.p1, p2, apex: p2 });
          setCadHud({ x: p2.x, y: p2.y, text: 'Move to bow arc & click P3' });
        }
        return;
      }

      // Parametric Point Picker P1 -> P2 Drag release support
      if (
        activeTool === 'param_pick' &&
        paramPickStepRef.current &&
        paramPickStepRef.current.phase === 'p2' &&
        paramPickStepRef.current.isDraggingP1P2
      ) {
        const st = paramPickStepRef.current;
        st.isDraggingP1P2 = false;
        const p2 = st.p2 || st.p1;
        if (Math.hypot(p2.x - st.p1.x, p2.y - st.p1.y) >= 6) {
          const curZoom = zoomLevelRef.current || 1;
          const forcedSnapCfg: SnapConfig = {
            enabled: true,
            snapToGrid: Boolean(snapConfigRef.current?.snapToGrid),
            snapToObjects: true,
            snapToPage: true,
            snapToGuidelines: snapConfigRef.current?.snapToGuidelines ?? true,
            gridSize: snapConfigRef.current?.gridSize || 20,
            snapThreshold: Math.max(16, snapConfigRef.current?.snapThreshold || 14),
          };
          const osnap = findNearestOsnapPoint(
            p2.x,
            p2.y,
            canvas.getObjects(),
            null,
            pageConfigRef.current,
            forcedSnapCfg,
            curZoom,
            st.p1
          );
          const finalP2 = osnap ? { x: osnap.x, y: osnap.y } : p2;
          let ownerObj: fabric.FabricObject | null = null;
          if (!osnap || (osnap.source !== 'page' && osnap.source !== 'grid')) {
            if (osnap?.objectId) ownerObj = findObjectById(canvas, osnap.objectId);
            if (!ownerObj) ownerObj = findTopmostParametricObjectAtPoint(canvas, finalP2, 6 / curZoom);
          }
          const label = osnap?.label || (ownerObj ? 'Point' : 'Canvas Point');
          const a2 = encodeDimAnchorRef(ownerObj, finalP2, label);
          paramPickStepRef.current = {
            a1: st.a1,
            p1: st.p1,
            a2,
            p2: finalP2,
            phase: 'place',
            isDraggingP1P2: false,
          };
          setActivePolarGuide(null);
          setDimOverlay({
            kind: 'linear_preview',
            tool: 'param_pick',
            phase: 'place',
            p1: st.p1,
            p2: finalP2,
            cursor: finalP2,
            pickMode: paramPickModeRef.current,
          });
          setCadHud({
            x: finalP2.x,
            y: finalP2.y,
            text: `P2 (${label}) — Move & click where to place parameter`,
          });
        }
        return;
      }

      // Dimension P1 -> P2 Drag release support (if dragged >= 6px, automatically advance to P3 placement!)
      if (
        ['dimension', 'hv_dimension', 'segment_dimension'].includes(activeTool) &&
        dimStepRef.current &&
        dimStepRef.current.phase === 'p2' &&
        dimStepRef.current.isDraggingP1P2
      ) {
        const st = dimStepRef.current;
        st.isDraggingP1P2 = false;
        const p2 = st.p2 || st.p1;
        if (Math.hypot(p2.x - st.p1.x, p2.y - st.p1.y) >= 6) {
          dimStepRef.current = { tool: st.tool, p1: st.p1, p2, phase: 'place', isDraggingP1P2: false };
          setActivePolarGuide(null);
          setDimOverlay({
            kind: 'linear_preview',
            tool: st.tool,
            phase: 'place',
            p1: st.p1,
            p2,
            cursor: p2,
          });
          setCadHud({
            x: p2.x,
            y: p2.y,
            text: 'Move anywhere to position dimension & click to place',
          });
        }
        return;
      }

      if (isDrawingShapeRef.current && activeTempShapeRef.current) {
        isDrawingShapeRef.current = false;
        const tempObj = activeTempShapeRef.current;
        const start = shapeStartRef.current;
        const evt = opt.e as MouseEvent;
        const rawPointer = canvas.getScenePoint(evt);
        const endPt = lastDrawnPointRef.current || rawPointer;
        lastDrawnPointRef.current = null;

        if (activeTool === 'connector') {
          canvas.remove(tempObj);
          const connObj = createConnectorObject(
            start.x,
            start.y,
            endPt.x,
            endPt.y,
            properties.strokeWidth && properties.strokeWidth > 0 ? properties.strokeWidth : 0.25,
            currentStroke && currentStroke !== 'transparent' ? currentStroke : '#000000'
          );
          if (isPowerClipEditing) {
            (connObj as any).isPowerClipContent = true;
          }
          connObj.set({ selectable: false, evented: false, hasControls: false });
          canvas.add(connObj);
          connObj.setCoords();
          canvas.discardActiveObject();
          activeTempShapeRef.current = null;
          canvas.renderAll();
          socketService.sendCanvasUpdate(canvas.toJSON(), 'add', (connObj as any).id, connObj.toJSON());
          onCanvasModifiedRef.current?.();
          return;
        }

        const dragDist = Math.hypot(endPt.x - start.x, endPt.y - start.y);
        const sw = tempObj.strokeWidth || 0;
        if (dragDist < 6) {
          if (tempObj.type === 'rect') {
            tempObj.set({
              left: start.x - sw / 2,
              top: start.y - sw / 2,
              width: 160,
              height: 100,
              originX: 'left',
              originY: 'top',
            });
          } else if (tempObj.type === 'ellipse') {
            tempObj.set({
              left: start.x - sw / 2,
              top: start.y - sw / 2,
              rx: 60,
              ry: 40,
              originX: 'left',
              originY: 'top',
            });
          } else if (tempObj.type === 'polygon') {
            tempObj.set({
              left: start.x - sw / 2,
              top: start.y - sw / 2,
              originX: 'left',
              originY: 'top',
            });
          }
        } else {
          tempObj.set({
            originX: 'left',
            originY: 'top',
          });
        }

        tempObj.setCoords();
        if (isPowerClipEditing) {
          (tempObj as any).isPowerClipContent = true;
        }
        canvas.setActiveObject(tempObj);
        activeTempShapeRef.current = null;
        canvas.renderAll();

        // Switch back to pick tool for seamless drafting workflow
        onSelectTool('pick');

        socketService.sendCanvasUpdate(canvas.toJSON(), 'add', (tempObj as any).id, tempObj.toJSON());
        onCanvasModified?.();
      }
    },
    [activeTool, onSelectTool, isPowerClipEditing, onCanvasModified, onSelectionChange, onUpdateProperties, lockObjForShapeTool, isEditableShapeTarget, convertToEditableCurveInPlace, finishLassoSelection, finalizeLine2pChain]
  );

  // Double-click handler: Import Original Size, PowerClip Edit mode, Bezier finish, or Page Setup
  const handleDoubleClick = useCallback(
    (opt?: any) => {
      const canvas = fabricRef.current;

      // Double-clicking anywhere during Import Placement places object at 100% original size
      if (pendingImportRef.current && canvas) {
        const pointer = opt?.e
          ? canvas.getScenePoint(opt.e as MouseEvent)
          : { x: (pageConfigRef.current?.width || 612) / 2, y: (pageConfigRef.current?.height || 792) / 2 };
        importDragRef.current = null;
        setImportMarquee(null);
        setCadHud(null);
        onPlacePendingImportRef.current?.({
          mode: 'original',
          x: pointer.x,
          y: pointer.y,
        });
        return;
      }

      // Manual / Freehand Lasso double-click completion (or cancel single-point click so Page Setup still opens)
      if ((activeTool === 'pick' || activeTool === 'freehand_pick') && lassoSelectionRef.current) {
        const lasso = lassoSelectionRef.current;
        if (lasso.points.length >= 2) {
          finishLassoSelection(lasso.points, lasso.additive || Boolean(opt?.e?.shiftKey));
          return;
        }
        cancelLassoSelection();
      }

      // Shape Tool Double-Click:
      // - Double-click node -> Delete node
      // - Double-click segment -> Add node
      // - Double-click non-curve shape -> Convert to Curves
      if (activeTool === 'shape' && canvas && opt?.e) {
        const pointer = canvas.getScenePoint(opt.e as MouseEvent);
        const curZoom = zoomLevelRef.current || 1;
        const hitTol = 10 / curZoom;
        const curPath = activeCurvePathRef.current;
        const curData = curveDataRef.current;

        if (curPath && curData) {
          const hitNode = curData.nodes.find((n) => Math.hypot(n.x - pointer.x, n.y - pointer.y) <= hitTol);
          if (hitNode) {
            const removed = deleteNodesFromPath(curPath, [hitNode.cmdIndex]);
            if (removed) {
              selectedNodeIndicesRef.current = [];
              activeSegmentRef.current = null;
              syncCurveOverlay(curPath);
              canvas.requestRenderAll();
              onCanvasModified?.();
              socketService.sendCanvasUpdate(canvas.toJSON(), 'modify');
            }
            return;
          }

          const hitSeg = findClosestSegmentHit(curData, pointer.x, pointer.y, hitTol);
          if (hitSeg) {
            const inserted = addNodeOnPath(curPath, hitSeg.seg.cmdIndex, hitSeg.t);
            if (inserted !== null) {
              selectedNodeIndicesRef.current = [inserted];
              activeSegmentRef.current = null;
              syncCurveOverlay(curPath);
              canvas.requestRenderAll();
              onCanvasModified?.();
              socketService.sendCanvasUpdate(canvas.toJSON(), 'modify');
            }
            return;
          }
        }

        const hitTarget = resolveEventTarget(canvas, opt.e, opt);
        if (
          hitTarget &&
          hitTarget.type !== 'path' &&
          !(hitTarget as any).isDimension &&
          !(hitTarget as any).isGuideline &&
          onConvertToCurves
        ) {
          canvas.setActiveObject(hitTarget);
          onSelectionChange(hitTarget);
          onConvertToCurves();
          return;
        }
        if (
          hitTarget &&
          hitTarget !== curPath &&
          hitTarget.type === 'path' &&
          !(hitTarget as any).isDimension &&
          !(hitTarget as any).isGuideline
        ) {
          lockObjForShapeTool(hitTarget);
          canvas.setActiveObject(hitTarget);
          onSelectionChange(hitTarget);
          selectedNodeIndicesRef.current = [];
          activeSegmentRef.current = null;
          syncCurveOverlay(hitTarget as fabric.Path);
          canvas.requestRenderAll();
          return;
        }
      }

      // Look for PowerClip target: opt.target, opt.subTargets, or current activeObject
      let target: any = opt?.target || canvas?.getActiveObject();
      if (target?.group && (target.group.isPowerClip || target.group.customType === 'powerclip')) {
        target = target.group;
      }
      if (opt?.subTargets && opt.subTargets.length > 0) {
        for (const st of opt.subTargets) {
          if (st?.group && (st.group.isPowerClip || st.group.customType === 'powerclip')) {
            target = st.group;
            break;
          }
        }
      }

      const isPC = target && (target.isPowerClip || target.customType === 'powerclip');
      if (isPC && onPowerClipEdit) {
        onPowerClipEdit(target);
        return;
      }

      // Double-clicking on empty canvas while editing finishes PowerClip edit mode
      if (isPowerClipEditing && (!opt || !opt.target) && onPowerClipFinish) {
        onPowerClipFinish();
        return;
      }

      // Double-clicking on empty canvas while editing a Group finishes current Group Edit level
      if (isGroupEditing && (!opt || !opt.target) && onGroupEditFinish) {
        onGroupEditFinish();
        return;
      }

      const isSymGroup = target && (target as any).isSymmetryGroup;
      if (isSymGroup && onEditSymmetry) {
        onEditSymmetry(target);
        return;
      }

      if (symmetryEditingConfig && (!opt || !opt.target) && onFinishSymmetry) {
        onFinishSymmetry();
        return;
      }

      // Double-clicking a regular Group or Dimension with Pick tool enters Group Editing mode
      // For Dimensions, focus/select the dimension text sub-object so user can directly resize/style or edit it while lines & arrows remain!
      if (
        (activeTool === 'pick' || activeTool === 'freehand_pick') &&
        target &&
        target.type === 'group' &&
        !isPC &&
        !isSymGroup &&
        !(target as any).isConnector &&
        !(target as any).isTextOnPath &&
        (target as any).customType !== 'qrcode' &&
        onGroupEditEnter
      ) {
        let subTarget = opt?.subTargets && opt.subTargets.length > 0 ? opt.subTargets[0] : null;
        if ((target as any).isDimension && (!subTarget || (subTarget.type !== 'i-text' && subTarget.type !== 'text'))) {
          const groupChildren = typeof target.getObjects === 'function' ? target.getObjects() : [];
          subTarget = groupChildren.find((c: any) => c.type === 'i-text' || c.type === 'text') || subTarget;
        }
        onGroupEditEnter(target, subTarget);
        return;
      }

      // Double-clicking a Curve or Vector Shape with Pick tool enters Shape Tool node editing immediately
      if (
        (activeTool === 'pick' || activeTool === 'freehand_pick') &&
        target &&
        !isPC &&
        !isSymGroup &&
        isEditableShapeTarget(target)
      ) {
        canvas?.setActiveObject(target);
        onSelectionChange(target);
        onSelectTool('shape');
        return;
      }

      if (activeTool === 'line2p' && line2pChainRef.current) {
        if (!opt?.e || line2pChainRef.current.lastClickSameSpot) {
          finalizeLine2pChain(false);
        }
        return;
      }

      if (['bezier', 'pen', 'b_spline', 'polyline'].includes(activeTool) && bezierNodesRef.current.length > 0) {
        if (opt?.e && !bezierLastClickSameSpotRef.current) {
          return;
        }
        finalizeActiveBezierOrPolyline();
        return;
      }

      // Double-clicking inside an active Crop Region applies the crop immediately (NuraDraw standard!)
      if (activeTool === 'crop' && cropToolsConfigRef.current?.cropRegion && canvas && opt?.e) {
        const pt = canvas.getScenePoint(opt.e as MouseEvent);
        const r = cropToolsConfigRef.current.cropRegion;
        if (pt.x >= r.x && pt.x <= r.x + r.width && pt.y >= r.y && pt.y <= r.y + r.height) {
          applyCropRegionToCanvas(r);
          return;
        }
      }

      // In NuraDraw: double-clicking empty page or desk in pick mode opens Page Setup!
      if ((activeTool === 'pick' || activeTool === 'pan') && (!opt || !opt.target) && onOpenPageSetup) {
        onOpenPageSetup();
      }
    },
    [
      onPowerClipEdit,
      isPowerClipEditing,
      onPowerClipFinish,
      onEditSymmetry,
      symmetryEditingConfig,
      onFinishSymmetry,
      isGroupEditing,
      onGroupEditEnter,
      onGroupEditFinish,
      activeTool,
      onSelectTool,
      onOpenPageSetup,
      onCanvasModified,
      onConvertToCurves,
      onSelectionChange,
      syncCurveOverlay,
      applyCropRegionToCanvas,
      lockObjForShapeTool,
      isEditableShapeTarget,
      finishLassoSelection,
      cancelLassoSelection,
      finalizeLine2pChain,
      finalizeActiveBezierOrPolyline,
    ]
  );

  // Keyboard shortcut listener + Shift (Ortho F8) tracking
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      shiftKeyRef.current = e.shiftKey;
      const canvas = fabricRef.current;
      const activeForTextCheck = canvas?.getActiveObject() as any;
      if (e.key === 'Escape' && canvas && activeForTextCheck && activeForTextCheck.isEditing) {
        e.preventDefault();
        if (typeof activeForTextCheck.exitEditing === 'function') {
          activeForTextCheck.exitEditing();
        }
        return;
      }
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      if (!canvas) return;
      if (activeForTextCheck && activeForTextCheck.isEditing) {
        return;
      }

      if (e.key === 'Escape') {
        if (['bezier', 'pen', 'b_spline', 'polyline'].includes(activeTool)) {
          if (bezierNodesRef.current.length > 0) {
            finalizeActiveBezierOrPolyline();
          } else {
            onSelectTool('pick');
          }
        } else if (activeTool === 'line2p') {
          if (line2pChainRef.current || line2pStartRef.current) {
            finalizeLine2pChain(false);
          } else {
            onSelectTool('pick');
          }
        } else if (activeTool === 'curve_3p') {
          if (curve3pStepRef.current) {
            curve3pStepRef.current = null;
            setCurve3pOverlay(null);
            setActivePolarGuide(null);
            setCadHud(null);
          } else {
            onSelectTool('pick');
          }
        } else if (['dimension', 'hv_dimension', 'segment_dimension'].includes(activeTool) && dimStepRef.current) {
          dimStepRef.current = null;
          setDimOverlay(null);
          setActivePolarGuide(null);
          setActiveSnapMarkers([]);
          setCadHud(null);
          onSelectTool('pick');
        } else if (activeTool === 'param_pick') {
          paramPickStepRef.current = null;
          setDimOverlay(null);
          setActivePolarGuide(null);
          setActiveSnapMarkers([]);
          setHoverSnapMarker(null);
          setCadHud(null);
          onSelectTool('pick');
        } else if (activeTool === 'angular_dimension' && angularStepRef.current) {
          angularStepRef.current = null;
          setDimOverlay(null);
          setCadHud(null);
          onSelectTool('pick');
        } else if (activeTool === 'callout' && calloutStepRef.current) {
          calloutStepRef.current = null;
          setDimOverlay(null);
          setCadHud(null);
          onSelectTool('pick');
        } else if (activeTool === 'shape' && addNodeModeRef.current) {
          addNodeModeRef.current = false;
          setAddNodeHoverPreview(null);
          canvas.defaultCursor = 'default';
          syncCurveOverlay(activeCurvePathRef.current);
        } else if (activeTool === 'crop' && (cropToolsConfigRef.current?.cropRegion || cropDraftRect)) {
          cropDragRef.current = null;
          setCropDraftRect(null);
          onUpdateCropToolsConfig?.({ cropRegion: null });
          setCadHud(null);
        } else if (activeTool === 'freehand') {
          if (freehandDrawRef.current) {
            freehandDrawRef.current = null;
            setFreehandPreview(null);
            setActiveSnapMarkers([]);
            setCadHud(null);
          } else {
            onSelectTool('pick');
          }
        } else if (activeTool === 'connector') {
          if (isDrawingShapeRef.current && activeTempShapeRef.current) {
            canvas.remove(activeTempShapeRef.current);
            activeTempShapeRef.current = null;
            isDrawingShapeRef.current = false;
            lastDrawnPointRef.current = null;
            setActivePolarGuide(null);
            setActiveSnapMarkers([]);
            setCadHud(null);
            canvas.requestRenderAll();
          } else {
            onSelectTool('pick');
          }
        } else if (activeTool === 'spiral') {
          onSelectTool('pick');
        } else if (activeTool === 'text') {
          onSelectTool('pick');
        } else if (activeTool === 'transparency') {
          if (transparencyPopupRef.current) {
            cancelTransparencyPopup();
          } else {
            onSelectTool('pick');
          }
        } else if (activeTool === 'shadow') {
          shadowDragRef.current = null;
          setShadowOverlay(null);
          onSelectTool('pick');
        } else if (activeTool === 'contour') {
          contourDragRef.current = null;
          setContourOverlay(null);
          onSelectTool('pick');
        } else if (activeTool === 'blend') {
          blendDragRef.current = null;
          setBlendOverlay(null);
          onSelectTool('pick');
        } else if (activeTool === 'extrude') {
          extrudeDragRef.current = null;
          setExtrudeOverlay(null);
          onSelectTool('pick');
        } else if (activeTool === 'envelope') {
          envelopeDragRef.current = null;
          swirlDragRef.current = null;
          setSwirlOverlay(null);
          setEnvelopeOverlay(null);
          onSelectTool('pick');
        } else if (activeTool === 'distort') {
          swirlDragRef.current = null;
          setSwirlOverlay(null);
          onSelectTool('pick');
        } else if (activeTool === 'gradient') {
          interactiveFillDragRef.current = null;
          setInteractiveFillOverlay(null);
          onSelectTool('pick');
        } else if (activeTool === 'block_shadow') {
          blockShadowDragRef.current = null;
          setBlockShadowOverlay(null);
          onSelectTool('pick');
        } else if ((activeTool === 'pick' || activeTool === 'freehand_pick') && lassoSelectionRef.current) {
          cancelLassoSelection();
        }
        setSelectionTrackingVector(null);
      } else if (e.key === 'Enter' && (activeTool === 'pick' || activeTool === 'freehand_pick') && lassoSelectionRef.current) {
        e.preventDefault();
        const lasso = lassoSelectionRef.current;
        if (lasso.points.length >= 2) {
          finishLassoSelection(lasso.points, lasso.additive || e.shiftKey);
        } else {
          cancelLassoSelection();
        }
      } else if (e.key === 'Enter' && activeTool === 'transparency' && transparencyPopupRef.current) {
        e.preventDefault();
        commitAndCloseTransparencyPopup(true);
      } else if (e.key === 'Enter' && activeTool === 'crop' && cropToolsConfigRef.current?.cropRegion) {
        e.preventDefault();
        applyCropRegionToCanvas(cropToolsConfigRef.current.cropRegion);
      } else if (e.key === 'Enter' && activeTool === 'line2p' && line2pChainRef.current) {
        e.preventDefault();
        finalizeLine2pChain(false);
      } else if (e.key === 'Enter' && ['bezier', 'pen', 'b_spline', 'polyline'].includes(activeTool)) {
        e.preventDefault();
        finalizeActiveBezierOrPolyline();
      } else if (e.key === 'Delete' || e.key === 'Backspace') {
        if (activeTool === 'shape' && activeCurvePathRef.current && selectedNodeIndicesRef.current.length > 0) {
          const curPath = activeCurvePathRef.current;
          const ok = deleteNodesFromPath(curPath, selectedNodeIndicesRef.current);
          if (ok) {
            e.preventDefault();
            selectedNodeIndicesRef.current = [];
            activeSegmentRef.current = null;
            syncCurveOverlay(curPath);
            canvas.requestRenderAll();
            onCanvasModified?.();
            socketService.sendCanvasUpdate(canvas.toJSON(), 'modify');
          }
          return;
        }
        const active = canvas.getActiveObject();
        // Only delete if not currently typing in an IText
        if (active && !(active as any).isEditing) {
          e.preventDefault();
          if (active.type === 'activeselection') {
            const sel = active as fabric.ActiveSelection;
            const objs = [...sel.getObjects()];
            canvas.discardActiveObject();
            objs.forEach((o) => canvas.remove(o));
          } else {
            canvas.remove(active);
            canvas.discardActiveObject();
          }
          canvas.requestRenderAll();
          onSelectionChange(null);
          onCanvasModifiedRef.current?.();
          socketService.sendCanvasUpdate(canvas.toJSON(), 'remove');
        }
      } else if (!e.ctrlKey && !e.metaKey && (e.key === 'v' || e.key === 'V')) {
        onSelectTool('pick');
      } else if (!e.ctrlKey && !e.metaKey && (e.key === 'p' || e.key === 'P')) {
        const active = canvas.getActiveObject();
        if (active && !(active as any).isEditing) {
          const w = (active.width || 0) * (active.scaleX || 1);
          const h = (active.height || 0) * (active.scaleY || 1);
          active.set({
            left: (pageConfig.width - w) / 2,
            top: (pageConfig.height - h) / 2,
            originX: 'left',
            originY: 'top',
          });
          active.setCoords();
          canvas.renderAll();
          onCanvasModifiedRef.current?.();
          socketService.sendCanvasUpdate(canvas.toJSON(), 'modify');
        }
      }
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      shiftKeyRef.current = e.shiftKey;
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
    };
  }, [activeTool, onSelectTool, pageConfig, handleDoubleClick, onSelectionChange, applyCropRegionToCanvas, onUpdateCropToolsConfig, cropDraftRect, cancelTransparencyPopup, commitAndCloseTransparencyPopup, cancelLassoSelection, finishLassoSelection, finalizeLine2pChain, finalizeActiveBezierOrPolyline]);

  // AutoCAD-Grade Real-time Object Snapping Engine (Move + Polar/Ortho + CAD HUD)
  const handleObjectMoving = useCallback((e: any) => {
    if (
      isPanningRef.current ||
      activeToolRef.current === 'pan' ||
      activeToolRef.current === 'shadow' ||
      activeToolRef.current === 'contour' ||
      activeToolRef.current === 'blend' ||
      activeToolRef.current === 'extrude' ||
      activeToolRef.current === 'envelope' ||
      activeToolRef.current === 'block_shadow'
    ) {
      return;
    }

    const currentSnap = snapConfigRef.current;
    const target = e.target;
    const canvas = fabricRef.current;
    if (!target || !canvas) return;

    if (
      parametricStateRef.current?.showConstraints &&
      (parametricStateRef.current.dimConstraints.length > 0 ||
        parametricStateRef.current.geomConstraints.length > 0)
    ) {
      setParamOverlayTick((t) => (t + 1) % 10000);
    }

    const orthoActive = isOrthoActive(currentSnap, shiftKeyRef.current);

    if (!currentSnap || (!currentSnap.enabled && !orthoActive)) {
      setActiveSnapLines((prev) => (prev.length > 0 ? [] : prev));
      setActiveSnapMarkers((prev) => (prev.length > 0 ? [] : prev));
      setActivePolarGuide((prev) => (prev ? null : prev));
      if (dragOriginRef.current) {
        const curLeft = target.left || 0;
        const curTop = target.top || 0;
        const refX = grabbedPointRef.current
          ? curLeft + grabbedPointRef.current.offsetFromOrigin.dx
          : (target.getCenterPoint?.().x ?? curLeft);
        const refY = grabbedPointRef.current
          ? curTop + grabbedPointRef.current.offsetFromOrigin.dy
          : (target.getCenterPoint?.().y ?? curTop);
        const dx = refX - dragOriginRef.current.baseX;
        const dy = refY - dragOriginRef.current.baseY;
        const dist = Math.round(Math.hypot(dx, dy) * 10) / 10;
        let deg = Math.round(((Math.atan2(dy, dx) * 180) / Math.PI) * 10) / 10;
        if (deg < 0) deg += 360;
        updateSelectionTrackingVector({
          origin: { x: dragOriginRef.current.baseX, y: dragOriginRef.current.baseY },
          target: { x: refX, y: refY },
        });
        updateCadHud({
          x: refX,
          y: refY,
          text: `Δ ${dist} px  ∠ ${deg}°`,
        });
      } else {
        updateSelectionTrackingVector(null);
        updateCadHud(null);
      }
      return;
    }

    const currentPage = pageConfigRef.current;
    const allObjects = canvas.getObjects();
    const curZoom = zoomLevelRef.current || 1;

    const { snappedLeft, snappedTop, snapLines, activeMarkers, polarGuide } = calculateObjectSnapping(
      target,
      allObjects,
      currentPage,
      currentSnap,
      curZoom,
      grabbedPointRef.current,
      dragOriginRef.current,
      shiftKeyRef.current
    );

    if (snappedLeft !== (target.left || 0) || snappedTop !== (target.top || 0)) {
      target.set({ left: snappedLeft, top: snappedTop });
      target.setCoords();
      canvas.requestRenderAll();
    }

    if (dragOriginRef.current) {
      const refX = grabbedPointRef.current
        ? snappedLeft + grabbedPointRef.current.offsetFromOrigin.dx
        : (target.getCenterPoint?.().x ?? snappedLeft);
      const refY = grabbedPointRef.current
        ? snappedTop + grabbedPointRef.current.offsetFromOrigin.dy
        : (target.getCenterPoint?.().y ?? snappedTop);
      const dx = refX - dragOriginRef.current.baseX;
      const dy = refY - dragOriginRef.current.baseY;
      const dist = Math.round(Math.hypot(dx, dy) * 10) / 10;
      let deg = Math.round(((Math.atan2(dy, dx) * 180) / Math.PI) * 10) / 10;
      if (deg < 0) deg += 360;
      updateSelectionTrackingVector({
        origin: { x: dragOriginRef.current.baseX, y: dragOriginRef.current.baseY },
        target: { x: refX, y: refY },
      });
      updateCadHud({
        x: refX,
        y: refY,
        text: `Δ ${dist} px  ∠ ${deg}°${polarGuide?.isOrtho ? '  ORTHO' : ''}`,
      });
    }

    setHoverSnapMarker(null);
    updateActiveSnapLines(snapLines);
    updateActiveSnapMarkers(activeMarkers);
    setActivePolarGuide(polarGuide);
  }, [updateActiveSnapLines, updateActiveSnapMarkers, updateSelectionTrackingVector, updateCadHud]);

  // AutoCAD OSNAP when stretching / resizing handles (object:scaling) using exact vector centerline
  const handleObjectScaling = useCallback((e: any) => {
    if (isPanningRef.current) return;
    if (
      parametricStateRef.current?.showConstraints &&
      (parametricStateRef.current.dimConstraints.length > 0 ||
        parametricStateRef.current.geomConstraints.length > 0)
    ) {
      setParamOverlayTick((t) => (t + 1) % 10000);
    }
    const currentSnap = snapConfigRef.current;
    const target = e.target as fabric.FabricObject;
    const corner = e.transform?.corner as string | undefined;
    const canvas = fabricRef.current;
    if (!target || !corner || !canvas) return;

    target.setCoords();
    const [tl, tr, br, bl] = getObjectCenterlineCorners(target);

    const getCornersAnchor = (c: { x: number; y: number }[]) => ({
      tl: c[0],
      tr: c[1],
      br: c[2],
      bl: c[3],
      mt: { x: (c[0].x + c[1].x) / 2, y: (c[0].y + c[1].y) / 2 },
      mb: { x: (c[2].x + c[3].x) / 2, y: (c[2].y + c[3].y) / 2 },
      ml: { x: (c[0].x + c[3].x) / 2, y: (c[0].y + c[3].y) / 2 },
      mr: { x: (c[1].x + c[2].x) / 2, y: (c[1].y + c[2].y) / 2 },
      center: { x: (c[0].x + c[2].x) / 2, y: (c[0].y + c[2].y) / 2 },
    });

    const cornersMap = getCornersAnchor([tl, tr, br, bl]);
    const isShiftHeld = Boolean(e.e?.shiftKey || shiftKeyRef.current);
    const isCentered =
      isShiftHeld || (e.transform?.originX === 'center' && e.transform?.originY === 'center');

    const handleSpecMap: Record<
      string,
      {
        pt: { x: number; y: number };
        defaultAnchorKey: 'tl' | 'tr' | 'br' | 'bl' | 'mt' | 'mb' | 'ml' | 'mr';
        sx: boolean;
        sy: boolean;
      }
    > = {
      tl: { pt: cornersMap.tl, defaultAnchorKey: 'br', sx: true, sy: true },
      tr: { pt: cornersMap.tr, defaultAnchorKey: 'bl', sx: true, sy: true },
      br: { pt: cornersMap.br, defaultAnchorKey: 'tl', sx: true, sy: true },
      bl: { pt: cornersMap.bl, defaultAnchorKey: 'tr', sx: true, sy: true },
      mt: { pt: cornersMap.mt, defaultAnchorKey: 'mb', sx: false, sy: true },
      mb: { pt: cornersMap.mb, defaultAnchorKey: 'mt', sx: false, sy: true },
      ml: { pt: cornersMap.ml, defaultAnchorKey: 'mr', sx: true, sy: false },
      mr: { pt: cornersMap.mr, defaultAnchorKey: 'ml', sx: true, sy: false },
    };

    const spec = handleSpecMap[corner];
    if (!spec) return;

    const anchorKey: keyof typeof cornersMap = isCentered ? 'center' : spec.defaultAnchorKey;
    const anchor = cornersMap[anchorKey];

    const emitScaleTracking = (endPt: { x: number; y: number }) => {
      const sdx = endPt.x - anchor.x;
      const sdy = endPt.y - anchor.y;
      const sDist = Math.round(Math.hypot(sdx, sdy) * 10) / 10;
      let sDeg = Math.round(((Math.atan2(sdy, sdx) * 180) / Math.PI) * 10) / 10;
      if (sDeg < 0) sDeg += 360;
      updateSelectionTrackingVector({ origin: anchor, target: endPt });
      updateCadHud({
        x: endPt.x,
        y: endPt.y,
        text: `L: ${sDist} px  ∠ ${sDeg}°`,
      });
    };

    if (!currentSnap?.enabled) {
      updateActiveSnapMarkers(EMPTY_SNAP_MARKERS);
      updateActiveSnapLines(EMPTY_SNAP_LINES);
      emitScaleTracking(spec.pt);
      return;
    }

    // Local orthonormal axes of the object (supports both 0° and any rotated angle)
    const angleRad = ((target.angle || 0) * Math.PI) / 180;
    const lenU = Math.hypot(tr.x - tl.x, tr.y - tl.y);
    const lenV = Math.hypot(bl.x - tl.x, bl.y - tl.y);
    const ux = lenU > 1e-4 ? (tr.x - tl.x) / lenU : Math.cos(angleRad);
    const uy = lenU > 1e-4 ? (tr.y - tl.y) / lenU : Math.sin(angleRad);
    const vx = lenV > 1e-4 ? (bl.x - tl.x) / lenV : -Math.sin(angleRad);
    const vy = lenV > 1e-4 ? (bl.y - tl.y) / lenV : Math.cos(angleRad);

    const curZoom = zoomLevelRef.current || 1;
    const pointer = e.e ? canvas.getScenePoint(e.e) : null;
    const allObjects = canvas.getObjects();
    const threshold = Math.min(120, Math.max(2.5, (currentSnap.snapThreshold || 14) / curZoom));

    // Priority 1: OSNAP near the mouse cursor (essential for side handles ml/mr/mt/mb and corner target picking)
    let snapTargetX: CalculatedSnapPoint | null = null;
    let snapTargetY: CalculatedSnapPoint | null = null;

    const cursorOsnap = pointer
      ? findNearestOsnapPoint(
          pointer.x,
          pointer.y,
          allObjects,
          target,
          pageConfigRef.current,
          currentSnap,
          curZoom
        )
      : null;

    // Priority 2: OSNAP directly near the handle point itself
    const handleOsnap = !cursorOsnap
      ? findNearestOsnapPoint(
          spec.pt.x,
          spec.pt.y,
          allObjects,
          target,
          pageConfigRef.current,
          currentSnap,
          curZoom
        )
      : null;

    const direct2D = cursorOsnap || handleOsnap;

    if (direct2D) {
      if (spec.sx) snapTargetX = direct2D;
      if (spec.sy) snapTargetY = direct2D;
    } else {
      // Priority 3: 1D edge / axis alignment against all other objects' feature points
      const candidates = collectCandidateOsnapPoints(
        allObjects,
        target,
        pageConfigRef.current,
        currentSnap
      );

      if (Math.abs(target.angle || 0) <= 0.01) {
        if (spec.sx) {
          snapTargetX = findAxisAlignedOsnapTarget(spec.pt.x, 'x', candidates, threshold, curZoom);
        }
        if (spec.sy) {
          snapTargetY = findAxisAlignedOsnapTarget(spec.pt.y, 'y', candidates, threshold, curZoom);
        }
      } else {
        if (spec.sx) {
          let bestDist = threshold + 1;
          for (const c of candidates) {
            const d = Math.abs((c.x - spec.pt.x) * ux + (c.y - spec.pt.y) * uy);
            if (d <= threshold && d < bestDist) {
              bestDist = d;
              snapTargetX = c;
            }
          }
        }
        if (spec.sy) {
          let bestDist = threshold + 1;
          for (const c of candidates) {
            const d = Math.abs((c.x - spec.pt.x) * vx + (c.y - spec.pt.y) * vy);
            if (d <= threshold && d < bestDist) {
              bestDist = d;
              snapTargetY = c;
            }
          }
        }
      }
    }

    if (!snapTargetX && !snapTargetY) {
      setActiveSnapMarkers([]);
      setActiveSnapLines([]);
      emitScaleTracking(spec.pt);
      return;
    }

    const curSpanU = (spec.pt.x - anchor.x) * ux + (spec.pt.y - anchor.y) * uy;
    const curSpanV = (spec.pt.x - anchor.x) * vx + (spec.pt.y - anchor.y) * vy;
    const shiftProportional = isShiftHeld;

    let updated = false;

    if (shiftProportional) {
      const candRatios: { ratio: number; err: number }[] = [];
      if (spec.sx && spec.sy && direct2D) {
        const newSpanU = (direct2D.x - anchor.x) * ux + (direct2D.y - anchor.y) * uy;
        const newSpanV = (direct2D.x - anchor.x) * vx + (direct2D.y - anchor.y) * vy;
        if (Math.abs(curSpanU) > 0.25 && Math.sign(curSpanU) === Math.sign(newSpanU) && Math.abs(newSpanU) > 0.25) {
          const r = newSpanU / curSpanU;
          candRatios.push({ ratio: r, err: Math.abs(curSpanV * r - newSpanV) });
        }
        if (Math.abs(curSpanV) > 0.25 && Math.sign(curSpanV) === Math.sign(newSpanV) && Math.abs(newSpanV) > 0.25) {
          const r = newSpanV / curSpanV;
          candRatios.push({ ratio: r, err: Math.abs(curSpanU * r - newSpanU) });
        }
      } else {
        if (spec.sx && snapTargetX) {
          const newSpanU = (snapTargetX.x - anchor.x) * ux + (snapTargetX.y - anchor.y) * uy;
          if (Math.abs(curSpanU) > 0.25 && Math.sign(curSpanU) === Math.sign(newSpanU) && Math.abs(newSpanU) > 0.25) {
            candRatios.push({ ratio: newSpanU / curSpanU, err: 0 });
          }
        }
        if (spec.sy && snapTargetY) {
          const newSpanV = (snapTargetY.x - anchor.x) * vx + (snapTargetY.y - anchor.y) * vy;
          if (Math.abs(curSpanV) > 0.25 && Math.sign(curSpanV) === Math.sign(newSpanV) && Math.abs(newSpanV) > 0.25) {
            candRatios.push({ ratio: newSpanV / curSpanV, err: 0 });
          }
        }
      }
      candRatios.sort((a, b) => a.err - b.err);
      if (candRatios.length > 0 && Number.isFinite(candRatios[0].ratio) && candRatios[0].ratio > 0.01) {
        const r = candRatios[0].ratio;
        target.set({
          scaleX: (target.scaleX || 1) * r,
          scaleY: (target.scaleY || 1) * r,
        });
        updated = true;
      }
    } else {
      if (spec.sx && snapTargetX) {
        const newSpanU = (snapTargetX.x - anchor.x) * ux + (snapTargetX.y - anchor.y) * uy;
        if (
          Math.abs(curSpanU) > 0.25 &&
          Math.sign(curSpanU) === Math.sign(newSpanU) &&
          Math.abs(newSpanU) > 0.25
        ) {
          target.set('scaleX', (target.scaleX || 1) * (newSpanU / curSpanU));
          updated = true;
        }
      }
      if (spec.sy && snapTargetY) {
        const newSpanV = (snapTargetY.x - anchor.x) * vx + (snapTargetY.y - anchor.y) * vy;
        if (
          Math.abs(curSpanV) > 0.25 &&
          Math.sign(curSpanV) === Math.sign(newSpanV) &&
          Math.abs(newSpanV) > 0.25
        ) {
          target.set('scaleY', (target.scaleY || 1) * (newSpanV / curSpanV));
          updated = true;
        }
      }
    }

    if (updated) {
      const afterCorners = getCornersAnchor(getObjectCenterlineCorners(target));
      const shiftedAnchor = afterCorners[anchorKey];
      target.set({
        left: (target.left || 0) + (anchor.x - shiftedAnchor.x),
        top: (target.top || 0) + (anchor.y - shiftedAnchor.y),
      });
      target.setCoords();
      canvas.requestRenderAll();

      const finalCorners = getCornersAnchor(getObjectCenterlineCorners(target));
      emitScaleTracking(finalCorners[corner as keyof typeof finalCorners] || spec.pt);

      const markers: SnapMarker[] = [];
      const lines: SnapGuideline[] = [];
      const seenPts = new Set<string>();
      const pushMarker = (pt: CalculatedSnapPoint, tag: string) => {
        const key = `${Math.round(pt.x)}:${Math.round(pt.y)}`;
        if (!seenPts.has(key)) {
          seenPts.add(key);
          markers.push({
            id: `scale-osnap-${tag}-${pt.type}-${Math.round(pt.x)}-${Math.round(pt.y)}`,
            x: pt.x,
            y: pt.y,
            type: pt.type,
            label: pt.label,
          });
        }
      };

      if (snapTargetX) {
        pushMarker(snapTargetX, 'x');
        if (Math.abs(target.angle || 0) <= 0.01) {
          lines.push({
            id: `scale-line-v-${Math.round(snapTargetX.x)}`,
            type: 'vertical',
            pos: snapTargetX.x,
            label: snapTargetX.label,
            source: snapTargetX.source,
          });
        }
      }
      if (snapTargetY) {
        pushMarker(snapTargetY, 'y');
        if (Math.abs(target.angle || 0) <= 0.01) {
          lines.push({
            id: `scale-line-h-${Math.round(snapTargetY.y)}`,
            type: 'horizontal',
            pos: snapTargetY.y,
            label: snapTargetY.label,
            source: snapTargetY.source,
          });
        }
      }

      updateActiveSnapMarkers(markers);
      updateActiveSnapLines(lines);
    } else {
      emitScaleTracking(spec.pt);
    }
  }, [updateActiveSnapLines, updateActiveSnapMarkers, updateSelectionTrackingVector, updateCadHud]);

  // Attach fabric and DOM event listeners + Middle-Mouse Pan Capture & Window Dragging
  useEffect(() => {
    const canvas = fabricRef.current;
    if (!canvas) return;

    const handleBeforeTransform = (opt: any) => {
      if (activeToolRef.current === 'shape') {
        (canvas as any)._currentTransform = null;
        if (opt?.transform) {
          opt.transform.action = '';
        }
        return;
      }
      if (pickDownMetaRef.current && opt?.transform?.corner) {
        pickDownMetaRef.current.hadTransformCorner = true;
      }
      const t = opt?.transform;
      if (!t || !t.target || (t.target as any).isGuideline) return;
      const scaleCorners = ['tl', 'tr', 'br', 'bl', 'mt', 'mb', 'ml', 'mr'];
      if (t.corner && scaleCorners.includes(t.corner) && !t.target.group) {
        const target = t.target as fabric.FabricObject;
        const dim = target._getTransformedDimensions();
        const centerPt = target.getCenterPoint();
        const angleRad = ((target.angle || 0) * Math.PI) / 180;
        const defaultOrigin = (canvas as any)._getOriginFromCorner?.(target, t.corner) || {
          x: t.originX,
          y: t.originY,
        };
        t.__nuraScaleInit = {
          corner: t.corner,
          center: { x: centerPt.x, y: centerPt.y },
          scaleX: target.scaleX || 1,
          scaleY: target.scaleY || 1,
          halfW: Math.max(0.25, Math.abs(dim.x) / 2),
          halfH: Math.max(0.25, Math.abs(dim.y) / 2),
          ux: Math.cos(angleRad),
          uy: Math.sin(angleRad),
          vx: -Math.sin(angleRad),
          vy: Math.cos(angleRad),
          defaultOriginX: defaultOrigin.x,
          defaultOriginY: defaultOrigin.y,
        };
        if (opt?.e?.shiftKey || shiftKeyRef.current) {
          t.originX = 'center';
          t.originY = 'center';
        }
        return;
      }
      if (t.action !== 'rotate') return;
      const centeredKey = (canvas as any).centeredKey;
      const altCentered = centeredKey && opt?.e?.[centeredKey];
      if (altCentered) return;
      const { originX, originY } = resolveOriginAxes(objectOriginRef.current);
      t.originX = originX;
      t.originY = originY;
      if (t.original) {
        t.original.originX = originX;
        t.original.originY = originY;
      }
    };

    const handleObjectRotating = (e: any) => {
      const target = e?.target as fabric.FabricObject | undefined;
      if (target) {
        let deg = Math.round(((target.angle || 0) % 360) * 10) / 10;
        if (deg < 0) deg += 360;
        const pointer = e?.e ? canvas.getScenePoint(e.e) : null;
        if ((target as any).isGuideline) {
          updateCadHud({
            x: target.left || 0,
            y: target.top || 0,
            text: `Guide ∠ ${deg}°`,
          });
        } else {
          const pivot = target.getCenterPoint?.() ?? { x: target.left || 0, y: target.top || 0 };
          const anchorPt = getObjectAnchorCoords(target, objectOriginRef.current);
          if (pointer) {
            const rDist = Math.round(Math.hypot(pointer.x - pivot.x, pointer.y - pivot.y) * 10) / 10;
            updateSelectionTrackingVector({ origin: pivot, target: { x: pointer.x, y: pointer.y } });
            updateCadHud({
              x: pointer.x,
              y: pointer.y,
              text: `R: ${rDist} px  ∠ ${deg}°`,
            });
          } else {
            updateCadHud({
              x: anchorPt.x,
              y: anchorPt.y,
              text: `∠ ${deg}°`,
            });
          }
        }
      }
      if (
        parametricStateRef.current?.showConstraints &&
        (parametricStateRef.current.dimConstraints.length > 0 ||
          parametricStateRef.current.geomConstraints.length > 0)
      ) {
        setParamOverlayTick((t) => (t + 1) % 10000);
      }
    };

    const handleMouseDownBefore = (opt: any) => {
      const e = opt?.e as MouseEvent | undefined;
      if (!e || e.button !== 0) {
        pickDownMetaRef.current = null;
        return;
      }
      const curTool = activeToolRef.current;
      if (
        (curTool !== 'pick' && curTool !== 'freehand_pick') ||
        lassoSelectionRef.current ||
        pendingImportRef.current
      ) {
        pickDownMetaRef.current = null;
        return;
      }
      const pt = canvas.getScenePoint(e);
      const curActive = canvas.getActiveObject() || null;
      pickDownMetaRef.current = {
        hadActiveBefore: !!curActive,
        activeBefore: curActive,
        downScreen: { x: e.clientX, y: e.clientY },
        downScene: { x: pt.x, y: pt.y },
        hadTarget: false,
        targetBefore: null,
        hadTransformCorner: false,
      };
    };

    canvas.on('mouse:down:before', handleMouseDownBefore);
    canvas.on('mouse:down', handleMouseDown);
    canvas.on('mouse:move', handleMouseMove);
    canvas.on('mouse:up', handleMouseUp);
    canvas.on('mouse:dblclick', handleDoubleClick);
    canvas.on('before:transform', handleBeforeTransform);
    canvas.on('object:moving', handleObjectMoving);
    canvas.on('object:scaling', handleObjectScaling);
    canvas.on('object:rotating', handleObjectRotating);

    const upperEl = canvas.upperCanvasEl;

    // Capture-phase middle-mouse pan & Zoom Tool (left click/drag window zoom in, right click zoom out)
    const handleCaptureMouseDown = (e: MouseEvent) => {
      if (e.button === 1) {
        e.preventDefault();
        e.stopPropagation();
        isPanningRef.current = true;
        lastPanPosRef.current = { x: e.clientX, y: e.clientY };
        setHoverSnapMarker(null);
        canvas.defaultCursor = 'grabbing';
        (canvas as any)._currentTransform = null;
        return;
      }

      if (!pendingImportRef.current && activeToolRef.current === 'zoom') {
        const desk = deskRef.current;
        const rect = desk ? desk.getBoundingClientRect() : { left: 0, top: 0 };
        const screenX = e.clientX - rect.left;
        const screenY = e.clientY - rect.top;

        if (e.button === 2) {
          // Right-click in Zoom Tool: zoom back (zoom out 50%) centered at cursor
          e.preventDefault();
          e.stopPropagation();
          zoomDragRef.current = null;
          setZoomMarquee(null);
          setContextMenuPos(null);

          const curZoom = zoomLevelRef.current || 1;
          const curPan = panRef.current;
          const sceneX = (screenX - curPan.x) / curZoom;
          const sceneY = (screenY - curPan.y) / curZoom;
          const newZoom = Math.max(0.01, Number((curZoom * 0.5).toFixed(4)));
          const newPanX = Math.round(screenX - sceneX * newZoom);
          const newPanY = Math.round(screenY - sceneY * newZoom);

          setPan({ x: newPanX, y: newPanY });
          canvas.setViewportTransform([newZoom, 0, 0, newZoom, newPanX, newPanY]);
          canvas.requestRenderAll();
          onZoomChangeRef.current(newZoom);
          return;
        }

        if (e.button === 0) {
          // Left-click / drag in Zoom Tool: start marquee window tracking
          e.preventDefault();
          e.stopPropagation();
          setHoverSnapMarker(null);
          zoomDragRef.current = {
            startClientX: e.clientX,
            startClientY: e.clientY,
            startScreenX: screenX,
            startScreenY: screenY,
            isDragging: false,
          };
          return;
        }
      }
    };

    const handleWindowMouseMove = (e: MouseEvent) => {
      if (zoomDragRef.current) {
        const drag = zoomDragRef.current;
        const desk = deskRef.current;
        const rect = desk ? desk.getBoundingClientRect() : { left: 0, top: 0 };
        const curScreenX = e.clientX - rect.left;
        const curScreenY = e.clientY - rect.top;
        if (!drag.isDragging && Math.hypot(e.clientX - drag.startClientX, e.clientY - drag.startClientY) > 5) {
          drag.isDragging = true;
        }
        if (drag.isDragging) {
          setZoomMarquee({
            x1: Math.min(drag.startScreenX, curScreenX),
            y1: Math.min(drag.startScreenY, curScreenY),
            x2: Math.max(drag.startScreenX, curScreenX),
            y2: Math.max(drag.startScreenY, curScreenY),
          });
        }
        return;
      }

      if (!isPanningRef.current) return;
      setHoverSnapMarker(null);
      const deltaX = e.clientX - lastPanPosRef.current.x;
      const deltaY = e.clientY - lastPanPosRef.current.y;
      lastPanPosRef.current = { x: e.clientX, y: e.clientY };
      const curZoom = zoomLevelRef.current || 1;

      setPan((prev) => {
        const newX = prev.x + deltaX;
        const newY = prev.y + deltaY;
        canvas.setViewportTransform([curZoom, 0, 0, curZoom, newX, newY]);
        canvas.requestRenderAll();
        return { x: newX, y: newY };
      });
    };

    const handleWindowMouseUp = (e: MouseEvent) => {
      if (zoomDragRef.current) {
        const drag = zoomDragRef.current;
        zoomDragRef.current = null;
        setZoomMarquee(null);
        if (e.button !== 0) return;

        const desk = deskRef.current;
        const rect = desk ? desk.getBoundingClientRect() : { left: 0, top: 0 };
        const deskW = desk?.clientWidth || 1000;
        const deskH = desk?.clientHeight || 700;
        const endScreenX = e.clientX - rect.left;
        const endScreenY = e.clientY - rect.top;
        const curZoom = zoomLevelRef.current || 1;
        const curPan = panRef.current;

        const boxW = Math.abs(endScreenX - drag.startScreenX);
        const boxH = Math.abs(endScreenY - drag.startScreenY);

        if (drag.isDragging && boxW > 6 && boxH > 6) {
          // Drag-window marquee zoom: fit dragged area inside viewport
          const sx1 = (Math.min(drag.startScreenX, endScreenX) - curPan.x) / curZoom;
          const sy1 = (Math.min(drag.startScreenY, endScreenY) - curPan.y) / curZoom;
          const sx2 = (Math.max(drag.startScreenX, endScreenX) - curPan.x) / curZoom;
          const sy2 = (Math.max(drag.startScreenY, endScreenY) - curPan.y) / curZoom;

          const sceneW = Math.max(0.001, sx2 - sx1);
          const sceneH = Math.max(0.001, sy2 - sy1);
          const rawZoom = Math.min((deskW * 0.96) / sceneW, (deskH * 0.96) / sceneH);
          const newZoom = Math.min(4096, Math.max(0.01, Number(rawZoom.toFixed(4))));

          const centerX = (sx1 + sx2) / 2;
          const centerY = (sy1 + sy2) / 2;
          const newPanX = Math.round(deskW / 2 - centerX * newZoom);
          const newPanY = Math.round(deskH / 2 - centerY * newZoom);

          setPan({ x: newPanX, y: newPanY });
          canvas.setViewportTransform([newZoom, 0, 0, newZoom, newPanX, newPanY]);
          canvas.requestRenderAll();
          onZoomChangeRef.current(newZoom);
        } else {
          // Single left-click: zoom in (or zoom out if Alt held) centered at cursor
          const factor = e.altKey ? 0.5 : 2;
          const sceneX = (endScreenX - curPan.x) / curZoom;
          const sceneY = (endScreenY - curPan.y) / curZoom;
          const newZoom = Math.min(4096, Math.max(0.01, Number((curZoom * factor).toFixed(4))));
          const newPanX = Math.round(endScreenX - sceneX * newZoom);
          const newPanY = Math.round(endScreenY - sceneY * newZoom);

          setPan({ x: newPanX, y: newPanY });
          canvas.setViewportTransform([newZoom, 0, 0, newZoom, newPanX, newPanY]);
          canvas.requestRenderAll();
          onZoomChangeRef.current(newZoom);
        }
        return;
      }

      if (activeToolRef.current === 'shape' && curveDragRef.current?.mode === 'marquee') {
        const drag = curveDragRef.current;
        curveDragRef.current = null;
        const endPt = canvas.getScenePoint(e);
        const minX = Math.min(drag.startX, endPt.x);
        const maxX = Math.max(drag.startX, endPt.x);
        const minY = Math.min(drag.startY, endPt.y);
        const maxY = Math.max(drag.startY, endPt.y);
        if (maxX - minX > 4 || maxY - minY > 4) {
          let targetPath = activeCurvePathRef.current;
          let inside = curveDataRef.current
            ? curveDataRef.current.nodes
                .filter((n) => n.x >= minX && n.x <= maxX && n.y >= minY && n.y <= maxY)
                .map((n) => n.cmdIndex)
            : [];
          if (inside.length === 0) {
            const allPaths = [...canvas.getObjects()]
              .reverse()
              .filter(
                (o): o is fabric.Path =>
                  o.type === 'path' &&
                  o.visible !== false &&
                  !(o as any).isDimension &&
                  !(o as any).isGuideline &&
                  !(o as any).excludeFromExport
              );
            for (const candidatePath of allPaths) {
              const cData = extractEditableCurveData(candidatePath);
              const cInside = cData.nodes
                .filter((n) => n.x >= minX && n.x <= maxX && n.y >= minY && n.y <= maxY)
                .map((n) => n.cmdIndex);
              if (cInside.length > 0) {
                targetPath = candidatePath;
                inside = cInside;
                lockObjForShapeTool(candidatePath);
                canvas.setActiveObject(candidatePath);
                onSelectionChange(candidatePath);
                break;
              }
            }
          }
          if (targetPath) {
            activeSegmentRef.current = null;
            selectedNodeIndicesRef.current = e.shiftKey && targetPath === activeCurvePathRef.current
              ? Array.from(new Set([...selectedNodeIndicesRef.current, ...inside]))
              : inside;
            syncCurveOverlay(targetPath);
          }
        }
        setCurveMarquee(null);
      }

      if (activeToolRef.current === 'freehand' && freehandDrawRef.current) {
        handleMouseUp({ e } as any);
      }

      if ((activeToolRef.current === 'pick' || activeToolRef.current === 'freehand_pick') && lassoSelectionRef.current?.isHolding) {
        handleMouseUp({ e } as any);
      }

      if (!isPanningRef.current) return;
      isPanningRef.current = false;
      canvas.defaultCursor = activeToolRef.current === 'pan' ? 'grab' : activeToolRef.current === 'pick' ? 'default' : 'crosshair';
      canvas.forEachObject((obj) => obj.setCoords());
      canvas.requestRenderAll();
    };

    const handleDomDblClick = () => {
      const active: any = canvas.getActiveObject();
      let t = active;
      if (t?.group && (t.group.isPowerClip || t.group.customType === 'powerclip')) {
        t = t.group;
      }
      if (t && (t.isPowerClip || t.customType === 'powerclip')) {
        if (onPowerClipEdit) onPowerClipEdit(t);
      }
    };

    const handleContextMenu = (e: MouseEvent) => {
      e.preventDefault();
      if (pendingImportRef.current) {
        e.stopPropagation();
        return;
      }
      if (['bezier', 'pen', 'b_spline', 'polyline'].includes(activeToolRef.current) && bezierNodesRef.current.length > 0) {
        e.stopPropagation();
        finalizeActiveBezierOrPolylineRef.current();
        return;
      }
      if (activeToolRef.current === 'line2p' && (line2pChainRef.current || line2pStartRef.current)) {
        e.stopPropagation();
        finalizeLine2pChainRef.current(false);
        return;
      }
      if (activeToolRef.current === 'curve_3p' && curve3pStepRef.current) {
        e.stopPropagation();
        curve3pStepRef.current = null;
        setCurve3pOverlay(null);
        setActivePolarGuide(null);
        setCadHud(null);
        return;
      }
      if ((activeToolRef.current === 'pick' || activeToolRef.current === 'freehand_pick') && lassoSelectionRef.current) {
        e.stopPropagation();
        const lasso = lassoSelectionRef.current;
        if (lasso.points.length >= 2) {
          finishLassoSelection(lasso.points, lasso.additive || e.shiftKey);
        } else {
          cancelLassoSelection();
        }
        return;
      }
      if (activeToolRef.current === 'zoom') {
        e.stopPropagation();
        return;
      }
      const curActive = canvas.getActiveObject();
      const target = resolveEventTarget(canvas, e);

      if (curActive && curActive.type === 'activeselection') {
        const scenePt = canvas.getScenePoint(e);
        const members =
          typeof (curActive as fabric.ActiveSelection).getObjects === 'function'
            ? (curActive as fabric.ActiveSelection).getObjects()
            : [];
        const br =
          typeof curActive.getBoundingRect === 'function' ? curActive.getBoundingRect() : null;
        const inActiveBBox =
          !!br &&
          scenePt.x >= br.left &&
          scenePt.x <= br.left + br.width &&
          scenePt.y >= br.top &&
          scenePt.y <= br.top + br.height;
        const hitsMember =
          !!target &&
          (target === curActive ||
            members.includes(target) ||
            (target as any).group === curActive);
        if (inActiveBBox || hitsMember) {
          setContextMenuPos({ x: e.clientX, y: e.clientY });
          return;
        }
      }

      if (target && typeof canvas.setActiveObject === 'function') {
        if (target !== curActive) {
          canvas.setActiveObject(target);
          canvas.requestRenderAll();
          onSelectionChange(target);
        }
      } else if (curActive) {
        canvas.discardActiveObject();
        canvas.requestRenderAll();
        onSelectionChange(null);
      }
      setContextMenuPos({ x: e.clientX, y: e.clientY });
    };

    const handleOutsideDeskMouseDown = (e: MouseEvent) => {
      if (!lassoSelectionRef.current) return;
      const desk = deskRef.current;
      if (desk && !desk.contains(e.target as Node)) {
        cancelLassoSelection();
      }
    };

    upperEl?.addEventListener('mousedown', handleCaptureMouseDown, { capture: true });
    upperEl?.addEventListener('dblclick', handleDomDblClick);
    upperEl?.addEventListener('contextmenu', handleContextMenu);
    window.addEventListener('mousedown', handleOutsideDeskMouseDown);
    window.addEventListener('mousemove', handleWindowMouseMove);
    window.addEventListener('mouseup', handleWindowMouseUp);

    return () => {
      canvas.off('mouse:down:before', handleMouseDownBefore);
      canvas.off('mouse:down', handleMouseDown);
      canvas.off('mouse:move', handleMouseMove);
      canvas.off('mouse:up', handleMouseUp);
      canvas.off('mouse:dblclick', handleDoubleClick);
      canvas.off('before:transform', handleBeforeTransform);
      canvas.off('object:moving', handleObjectMoving);
      canvas.off('object:scaling', handleObjectScaling);
      canvas.off('object:rotating', handleObjectRotating);
      upperEl?.removeEventListener('mousedown', handleCaptureMouseDown, { capture: true });
      upperEl?.removeEventListener('dblclick', handleDomDblClick);
      upperEl?.removeEventListener('contextmenu', handleContextMenu);
      window.removeEventListener('mousedown', handleOutsideDeskMouseDown);
      window.removeEventListener('mousemove', handleWindowMouseMove);
      window.removeEventListener('mouseup', handleWindowMouseUp);
    };
  }, [handleMouseDown, handleMouseMove, handleMouseUp, handleDoubleClick, handleObjectMoving, handleObjectScaling, onPowerClipEdit, onSelectionChange, finishLassoSelection, cancelLassoSelection]);

  // Drag from Top or Left Ruler onto page/object to create a blue dashed guideline
  const handleStartGuideDrag = useCallback(
    (orientation: 'horizontal' | 'vertical', e: React.MouseEvent<HTMLDivElement>) => {
      e.preventDefault();
      e.stopPropagation();

      const computeGuidePoint = (clientX: number, clientY: number) => {
        const canvas = fabricRef.current;
        const desk = deskRef.current;
        if (!canvas || !desk) {
          return { sceneX: 0, sceneY: 0, isInsideDesk: false, snapMarker: null as SnapMarker | null };
        }
        const rect = desk.getBoundingClientRect();
        const isInsideDesk =
          clientX >= rect.left &&
          clientX <= rect.right &&
          clientY >= rect.top &&
          clientY <= rect.bottom;

        const curZoom = zoomLevelRef.current || 1;
        const curPan = panRef.current;
        const rawX = (clientX - rect.left - curPan.x) / curZoom;
        const rawY = (clientY - rect.top - curPan.y) / curZoom;

        let sceneX = rawX;
        let sceneY = rawY;
        let snapMarker: SnapMarker | null = null;

        const currentSnap = snapConfigRef.current;
        if (isInsideDesk && currentSnap?.enabled) {
          const osnap = findNearestOsnapPoint(
            rawX,
            rawY,
            canvas.getObjects(),
            null,
            pageConfigRef.current,
            currentSnap,
            curZoom
          );
          if (osnap) {
            sceneX = osnap.x;
            sceneY = osnap.y;
            snapMarker = {
              id: `guide-drag-snap-${Math.round(osnap.x)}-${Math.round(osnap.y)}`,
              x: osnap.x,
              y: osnap.y,
              type: osnap.type,
              label: osnap.label,
            };
          }
        }
        return { sceneX, sceneY, isInsideDesk, snapMarker };
      };

      const init = computeGuidePoint(e.clientX, e.clientY);
      setGuideDragPreview({
        orientation,
        sceneX: init.sceneX,
        sceneY: init.sceneY,
        isInsideDesk: init.isInsideDesk,
      });

      const onWindowMove = (me: MouseEvent) => {
        const pt = computeGuidePoint(me.clientX, me.clientY);
        setGuideDragPreview({
          orientation,
          sceneX: pt.sceneX,
          sceneY: pt.sceneY,
          isInsideDesk: pt.isInsideDesk,
        });
        setHoverSnapMarker(pt.snapMarker);
        if (pt.isInsideDesk) {
          setCadHud({
            x: pt.sceneX,
            y: pt.sceneY,
            text:
              orientation === 'horizontal'
                ? `Guide Y: ${Math.round(pt.sceneY)} px`
                : `Guide X: ${Math.round(pt.sceneX)} px`,
          });
        } else {
          setCadHud(null);
        }
      };

      const onWindowUp = (ue: MouseEvent) => {
        window.removeEventListener('mousemove', onWindowMove);
        window.removeEventListener('mouseup', onWindowUp);
        setGuideDragPreview(null);
        setHoverSnapMarker(null);
        setCadHud(null);

        const canvas = fabricRef.current;
        if (!canvas) return;
        const drop = computeGuidePoint(ue.clientX, ue.clientY);
        if (!drop.isInsideDesk) return;

        const curZoom = Math.max(0.01, zoomLevelRef.current || 1);
        const guide = new fabric.Line([-6000, 0, 6000, 0], {
          left: drop.sceneX,
          top: drop.sceneY,
          originX: 'center',
          originY: 'center',
          angle: orientation === 'horizontal' ? 0 : 90,
          fill: 'transparent',
          stroke: '#0078d7',
          strokeWidth: 1.25 / curZoom,
          strokeDashArray: [6 / curZoom, 4 / curZoom],
          strokeUniform: true,
          selectable: activeToolRef.current === 'pick' || activeToolRef.current === 'freehand_pick',
          evented: activeToolRef.current === 'pick' || activeToolRef.current === 'freehand_pick',
        });
        (guide as any).isGuideline = true;
        (guide as any).guideOrientation = orientation;
        (guide as any).excludeFromExport = true;
        ensureObjectId(guide, orientation === 'horizontal' ? 'Horizontal Guide' : 'Vertical Guide');
        configureGuidelineObject(guide, false);
        canvas.add(guide);
        guide.setCoords();
        keepGuidelinesOnTop(canvas);
        canvas.requestRenderAll();
        onCanvasModifiedRef.current?.();
        socketService.sendCanvasUpdate(canvas.toJSON(), 'add', (guide as any).id, guide.toJSON());
      };

      window.addEventListener('mousemove', onWindowMove);
      window.addEventListener('mouseup', onWindowUp);
    },
    []
  );

  return (
    <div
      ref={containerRef}
      className="flex-1 flex flex-col relative overflow-hidden select-none transition-colors duration-200"
      style={{ backgroundColor: workspaceBg }}
    >
      {/* Top Row: Origin Corner Box (20px) + Top Ruler */}
      {showRulers && (
        <div className="flex h-5 w-full flex-shrink-0 select-none">
          {/* Origin Corner Box with active unit symbol */}
          <div
            className={`w-5 h-5 flex-shrink-0 flex items-center justify-center border-r border-b font-mono font-bold text-[8.5px] uppercase cursor-pointer select-none transition-colors ${
              theme === 'dark'
                ? 'bg-[#111A2E] border-[#2B3B59] text-[#14B8A6] hover:bg-[#1A2742]'
                : 'bg-[#F8FAFC] border-[#CBD5E1] text-[#0D9488] hover:bg-[#E2E8F0]'
            }`}
            title={`Current Unit: ${pageConfig.units.toUpperCase()}. Click to open Page Setup.`}
            onClick={onOpenPageSetup}
          >
            {pageConfig.units}
          </div>

          {/* Top Ruler aligned with Canvas Desk */}
          <div className="flex-1 h-5 relative overflow-hidden">
            <TopRuler
              zoom={zoomLevel}
              pan={pan}
              cursorPos={cursorPos}
              units={pageConfig.units}
              theme={theme}
              pageWidth={pageConfig.width}
              onStartGuideDrag={handleStartGuideDrag}
            />
          </div>
        </div>
      )}

      <div className="flex-1 flex relative overflow-hidden">
        {/* Left Ruler */}
        {showRulers && (
          <div className="w-5 h-full flex-shrink-0 relative overflow-hidden">
            <LeftRuler
              zoom={zoomLevel}
              pan={pan}
              cursorPos={cursorPos}
              units={pageConfig.units}
              theme={theme}
              pageHeight={pageConfig.height}
              onStartGuideDrag={handleStartGuideDrag}
            />
          </div>
        )}

        {/* Canvas Desk Area */}
        <div
          ref={deskRef}
          onContextMenu={(e) => {
            if (activeTool === 'zoom' || pendingImport) {
              e.preventDefault();
            }
          }}
          onDragOver={(e) => {
            if (e.dataTransfer?.types?.includes('Files')) {
              e.preventDefault();
              e.dataTransfer.dropEffect = 'copy';
            }
          }}
          onDrop={(e) => {
            const file = e.dataTransfer?.files?.[0];
            if (file && onImportDroppedFileRef.current) {
              e.preventDefault();
              onImportDroppedFileRef.current(file);
            }
          }}
          className="flex-1 relative overflow-hidden flex items-center justify-center"
        >
          {/* Subtle Grid Dots Background */}
          {showGrid && (
            <div
              className="absolute inset-0 pointer-events-none opacity-25"
              style={{
                backgroundImage: 'radial-gradient(#71717a 1px, transparent 1px)',
                backgroundSize: `${(snapConfig.gridSize || 20) * zoomLevel}px ${(snapConfig.gridSize || 20) * zoomLevel}px`,
                backgroundPosition: `${pan.x}px ${pan.y}px`,
              }}
            />
          )}

          {/* NuraDraw Paper Outline / Shadow (Exact match with image_2b0a935b.png) */}
          {pageConfig.showPageBorder !== false && (
            <div
              className={`absolute pointer-events-none ${
                theme === 'dark'
                  ? 'border border-zinc-600 shadow-[4px_4px_0px_rgba(0,0,0,0.45)]'
                  : 'border border-zinc-400 shadow-[4px_4px_0px_rgba(0,0,0,0.22)]'
              }`}
              style={{
                left: `${pan.x}px`,
                top: `${pan.y}px`,
                width: `${pageConfig.width * zoomLevel}px`,
                height: `${pageConfig.height * zoomLevel}px`,
                backgroundColor:
                  viewQualityMode === 'wireframe'
                    ? '#ffffff'
                    : pageConfig.backgroundColor || '#ffffff',
              }}
            />
          )}

          {/* Page Bleed Overlay */}
          {pageConfig.showBleed && (
            <div
              className="absolute pointer-events-none border border-dashed border-red-500/80"
              style={{
                left: `${pan.x - (pageConfig.bleed || 12) * zoomLevel}px`,
                top: `${pan.y - (pageConfig.bleed || 12) * zoomLevel}px`,
                width: `${(pageConfig.width + (pageConfig.bleed || 12) * 2) * zoomLevel}px`,
                height: `${(pageConfig.height + (pageConfig.bleed || 12) * 2) * zoomLevel}px`,
              }}
            />
          )}

          {/* Printable Area Overlay */}
          {showPrintableArea && (
            <div
              className="absolute pointer-events-none border border-dashed border-sky-500/75"
              style={{
                left: `${pan.x + 24 * zoomLevel}px`,
                top: `${pan.y + 24 * zoomLevel}px`,
                width: `${Math.max(0, pageConfig.width - 48) * zoomLevel}px`,
                height: `${Math.max(0, pageConfig.height - 48) * zoomLevel}px`,
              }}
            />
          )}

          {/* Baseline Grid Overlay */}
          {showBaselineGrid && (
            <div
              className="absolute pointer-events-none opacity-35"
              style={{
                left: `${pan.x}px`,
                top: `${pan.y}px`,
                width: `${pageConfig.width * zoomLevel}px`,
                height: `${pageConfig.height * zoomLevel}px`,
                backgroundImage: 'linear-gradient(to bottom, #0284c7 1px, transparent 1px)',
                backgroundSize: `100% ${16 * zoomLevel}px`,
              }}
            />
          )}

          {/* Page Guidelines Overlay */}
          {showGuidelines && (
            <div
              className="absolute pointer-events-none"
              style={{
                left: `${pan.x}px`,
                top: `${pan.y}px`,
                width: `${pageConfig.width * zoomLevel}px`,
                height: `${pageConfig.height * zoomLevel}px`,
              }}
            >
              <div className="absolute left-1/2 top-0 bottom-0 border-l border-dashed border-cyan-500/35" />
              <div className="absolute top-1/2 left-0 right-0 border-t border-dashed border-cyan-500/35" />
            </div>
          )}

          {/* Interactive Fabric Canvas */}
          <div
            className="absolute inset-0"
            style={{
              filter: proofColors ? 'saturate(0.84) contrast(0.95) brightness(1.02)' : undefined,
              imageRendering: viewQualityMode === 'pixels' ? 'pixelated' : undefined,
            }}
          >
            <canvas ref={canvasElementRef} />
          </div>

          {/* NuraDraw Shape Tool (F10) Curve Wireframe, Bezier Handles & Nodes SVG Overlay */}
          {(curveOverlay || curveMarquee) && (
            <svg className="absolute inset-0 w-full h-full pointer-events-none z-20 overflow-visible">
              {/* Subpath blue hairline wireframe */}
              {curveOverlay?.data.outlinePolylines.map((poly, pIdx) => {
                if (poly.length < 2) return null;
                const d = poly
                  .map(
                    (pt, idx) =>
                      `${idx === 0 ? 'M' : 'L'} ${pan.x + pt.x * zoomLevel} ${pan.y + pt.y * zoomLevel}`
                  )
                  .join(' ');
                return (
                  <path
                    key={`wire-${pIdx}`}
                    d={d}
                    fill="none"
                    stroke="#0078d7"
                    strokeWidth="1.2"
                    strokeDasharray="3 2"
                    opacity="0.9"
                  />
                );
              })}

              {/* Highlighted Active Segment */}
              {curveOverlay &&
                curveOverlay.activeSegCmd !== null &&
                (() => {
                  const seg = curveOverlay.data.segments.find(
                    (s) => s.cmdIndex === curveOverlay.activeSegCmd
                  );
                  if (!seg) return null;
                  const sx0 = pan.x + seg.p0.x * zoomLevel;
                  const sy0 = pan.y + seg.p0.y * zoomLevel;
                  const sx1 = pan.x + seg.p1.x * zoomLevel;
                  const sy1 = pan.y + seg.p1.y * zoomLevel;
                  const mx = pan.x + seg.mid.x * zoomLevel;
                  const my = pan.y + seg.mid.y * zoomLevel;
                  const d =
                    seg.type === 'curve' && seg.cp1 && seg.cp2
                      ? `M ${sx0} ${sy0} C ${pan.x + seg.cp1.x * zoomLevel} ${
                          pan.y + seg.cp1.y * zoomLevel
                        } ${pan.x + seg.cp2.x * zoomLevel} ${
                          pan.y + seg.cp2.y * zoomLevel
                        } ${sx1} ${sy1}`
                      : `M ${sx0} ${sy0} L ${sx1} ${sy1}`;
                  return (
                    <g>
                      <path d={d} fill="none" stroke="#f97316" strokeWidth="2.4" opacity="0.9" />
                      <circle cx={mx} cy={my} r={4} fill="#f97316" stroke="#ffffff" strokeWidth="1.2" />
                    </g>
                  );
                })()}

              {/* Bezier Tangent Lines & Control Handles */}
              {curveOverlay?.data.nodes.map((node) => {
                const isSel = curveOverlay.selectedNodes.includes(node.cmdIndex);
                const nx = pan.x + node.x * zoomLevel;
                const ny = pan.y + node.y * zoomLevel;
                const showHandles = isSel || curveOverlay.data.nodes.length <= 24;
                if (!showHandles) return null;

                return (
                  <g key={`handles-${node.cmdIndex}`}>
                    {node.inHandle && (() => {
                      const hx = pan.x + node.inHandle.x * zoomLevel;
                      const hy = pan.y + node.inHandle.y * zoomLevel;
                      const isHov = curveOverlay.hoverHandleKey === `${node.cmdIndex}-cp2`;
                      return (
                        <g>
                          <line
                            x1={nx}
                            y1={ny}
                            x2={hx}
                            y2={hy}
                            stroke="#0284c7"
                            strokeWidth="1.1"
                            strokeDasharray="3 2"
                          />
                          <circle
                            cx={hx}
                            cy={hy}
                            r={isHov ? 3.8 : 2.8}
                            fill={isHov ? '#06b6d4' : '#ffffff'}
                            stroke="#0284c7"
                            strokeWidth="1.3"
                          />
                        </g>
                      );
                    })()}
                    {node.outHandle && (() => {
                      const hx = pan.x + node.outHandle.x * zoomLevel;
                      const hy = pan.y + node.outHandle.y * zoomLevel;
                      const isHov = curveOverlay.hoverHandleKey === `${node.cmdIndex}-cp1`;
                      return (
                        <g>
                          <line
                            x1={nx}
                            y1={ny}
                            x2={hx}
                            y2={hy}
                            stroke="#0284c7"
                            strokeWidth="1"
                            strokeDasharray="3 2"
                          />
                          <circle
                            cx={hx}
                            cy={hy}
                            r={isHov ? 3.8 : 2.8}
                            fill={isHov ? '#06b6d4' : '#ffffff'}
                            stroke="#0284c7"
                            strokeWidth="1.3"
                          />
                        </g>
                      );
                    })()}
                  </g>
                );
              })}

              {/* NuraDraw Node Glyphs: Square (Cusp), Circle (Smooth), Diamond (Symmetrical) */}
              {curveOverlay?.data.nodes.map((node) => {
                const isSel = curveOverlay.selectedNodes.includes(node.cmdIndex);
                const isHov = curveOverlay.hoverNodeCmd === node.cmdIndex;
                const nx = pan.x + node.x * zoomLevel;
                const ny = pan.y + node.y * zoomLevel;
                const r = isSel || isHov ? 4.4 : 3.2;
                const fill = isSel ? '#0078d7' : isHov ? '#bae6fd' : '#ffffff';
                const stroke = isSel ? '#0f172a' : node.isSubpathStart ? '#0284c7' : '#1e293b';

                return (
                  <g key={`node-${node.cmdIndex}`} transform={`translate(${nx}, ${ny})`}>
                    {node.nodeType === 'cusp' && (
                      <rect
                        x={-r}
                        y={-r}
                        width={r * 2}
                        height={r * 2}
                        fill={fill}
                        stroke={stroke}
                        strokeWidth={isSel ? '1.5' : '1.2'}
                      />
                    )}
                    {node.nodeType === 'smooth' && (
                      <circle
                        cx={0}
                        cy={0}
                        r={r}
                        fill={fill}
                        stroke={stroke}
                        strokeWidth={isSel ? '1.5' : '1.2'}
                      />
                    )}
                    {node.nodeType === 'symmetrical' && (
                      <polygon
                        points={`0,${-r - 0.8} ${r + 0.8},0 0,${r + 0.8} ${-r - 0.8},0`}
                        fill={fill}
                        stroke={stroke}
                        strokeWidth={isSel ? '1.5' : '1.2'}
                      />
                    )}
                    {node.isSubpathStart && (
                      <rect
                        x={-r - 2}
                        y={-r - 2}
                        width={(r + 2) * 2}
                        height={(r + 2) * 2}
                        fill="none"
                        stroke="#0284c7"
                        strokeWidth="1"
                        opacity="0.7"
                      />
                    )}
                  </g>
                );
              })}

              {/* Dashed Window Selection Box + Live Enclosed Node Highlight */}
              {curveMarquee && (() => {
                const mx = pan.x + curveMarquee.x1 * zoomLevel;
                const my = pan.y + curveMarquee.y1 * zoomLevel;
                const mw = (curveMarquee.x2 - curveMarquee.x1) * zoomLevel;
                const mh = (curveMarquee.y2 - curveMarquee.y1) * zoomLevel;
                const enclosed = curveOverlay
                  ? curveOverlay.data.nodes.filter(
                      (n) =>
                        n.x >= curveMarquee.x1 &&
                        n.x <= curveMarquee.x2 &&
                        n.y >= curveMarquee.y1 &&
                        n.y <= curveMarquee.y2
                    )
                  : [];
                return (
                  <g>
                    <rect
                      x={mx}
                      y={my}
                      width={mw}
                      height={mh}
                      fill="rgba(0, 120, 215, 0.12)"
                      stroke="#0078d7"
                      strokeWidth="1.2"
                      strokeDasharray="4 3"
                    />
                    {enclosed.map((n) => (
                      <circle
                        key={`win-${n.cmdIndex}`}
                        cx={pan.x + n.x * zoomLevel}
                        cy={pan.y + n.y * zoomLevel}
                        r={7}
                        fill="none"
                        stroke="#f97316"
                        strokeWidth="2"
                      />
                    ))}
                    {(mw > 18 || mh > 18) && (
                      <g transform={`translate(${mx + 4}, ${Math.max(14, my - 6)})`}>
                        <rect
                          x={0}
                          y={-12}
                          width={118}
                          height={15}
                          rx={2.5}
                          fill="#0f172a"
                          fillOpacity="0.88"
                        />
                        <text x={6} y={-1.5} fill="#ffffff" fontSize="9.5" fontFamily="Segoe UI, sans-serif">
                          Window: {enclosed.length} {enclosed.length === 1 ? 'node' : 'nodes'}
                        </text>
                      </g>
                    )}
                  </g>
                );
              })()}

              {/* Live Manual Add-Point Preview Dot & Open Curve Extension Ray */}
              {addNodeHoverPreview && (
                <g>
                  {addNodeHoverPreview.extendFrom && (
                    <line
                      x1={pan.x + addNodeHoverPreview.extendFrom.x * zoomLevel}
                      y1={pan.y + addNodeHoverPreview.extendFrom.y * zoomLevel}
                      x2={pan.x + addNodeHoverPreview.point.x * zoomLevel}
                      y2={pan.y + addNodeHoverPreview.point.y * zoomLevel}
                      stroke="#16a34a"
                      strokeWidth="1.4"
                      strokeDasharray="4 3"
                    />
                  )}
                  <circle
                    cx={pan.x + addNodeHoverPreview.point.x * zoomLevel}
                    cy={pan.y + addNodeHoverPreview.point.y * zoomLevel}
                    r={6}
                    fill="#22c55e"
                    stroke="#ffffff"
                    strokeWidth="1.8"
                  />
                  <line
                    x1={pan.x + addNodeHoverPreview.point.x * zoomLevel - 3}
                    y1={pan.y + addNodeHoverPreview.point.y * zoomLevel}
                    x2={pan.x + addNodeHoverPreview.point.x * zoomLevel + 3}
                    y2={pan.y + addNodeHoverPreview.point.y * zoomLevel}
                    stroke="#ffffff"
                    strokeWidth="1.5"
                  />
                  <line
                    x1={pan.x + addNodeHoverPreview.point.x * zoomLevel}
                    y1={pan.y + addNodeHoverPreview.point.y * zoomLevel - 3}
                    x2={pan.x + addNodeHoverPreview.point.x * zoomLevel}
                    y2={pan.y + addNodeHoverPreview.point.y * zoomLevel + 3}
                    stroke="#ffffff"
                    strokeWidth="1.5"
                  />
                </g>
              )}
            </svg>
          )}

          {/* AutoCAD-Grade OSNAP Glyphs, Polar/Ortho Tracking Rays, Displacement Vector, Dimension Previews & Crop/Knife/Eraser Overlays */}
          {(activeSnapLines.length > 0 ||
            activeSnapMarkers.length > 0 ||
            hoverSnapMarker ||
            guideDragPreview ||
            (activeTool === 'shadow' && shadowOverlay) ||
            (activeTool === 'contour' && contourOverlay) ||
            (activeTool === 'blend' && blendOverlay) ||
            (activeTool === 'extrude' && extrudeOverlay) ||
            (activeTool === 'envelope' && envelopeOverlay) ||
            swirlOverlay ||
            (activeTool === 'gradient' && interactiveFillOverlay) ||
            (activeTool === 'block_shadow' && blockShadowOverlay) ||
            activePolarGuide ||
            selectionTrackingVector ||
            bezierRubberBand ||
            line2pPreview ||
            bezierPenPreview ||
            dimOverlay ||
            cropDraftRect ||
            cropToolsConfig.cropRegion ||
            knifePreviewLine ||
            eraserTrailPreview ||
            eraserCursorPt ||
            cadHud) && (
            <svg className="absolute inset-0 w-full h-full pointer-events-none z-20 overflow-visible">
              {/* Live Dimension Tool SVG Previews (3-Step Linear, H/V, Angular, Segment, 3-Point Callout) */}
              {dimOverlay?.kind === 'linear_preview' && (() => {
                const { tool, phase, p1, p2, cursor } = dimOverlay;
                const dimCfg = dimensionConfigRef.current;
                const style = dimCfg?.style || 'arrows';
                const textPosition = dimCfg?.textPosition || 'above';
                const strokeColor = '#0284c7';
                const toScreen = (x: number, y: number) => ({
                  x: pan.x + x * zoomLevel,
                  y: pan.y + y * zoomLevel,
                });

                const sp1 = toScreen(p1.x, p1.y);
                const sp2 = toScreen(p2.x, p2.y);

                const renderSvgArrow = (x: number, y: number, inwardAngleRad: number, size: number = 10) => {
                  const spread = Math.PI / 6.5;
                  const bx1 = x - Math.cos(inwardAngleRad - spread) * size;
                  const by1 = y - Math.sin(inwardAngleRad - spread) * size;
                  const bx2 = x - Math.cos(inwardAngleRad + spread) * size;
                  const by2 = y - Math.sin(inwardAngleRad + spread) * size;
                  return <polygon points={`${x},${y} ${bx1},${by1} ${bx2},${by2}`} fill={strokeColor} />;
                };

                const renderSvgTick = (cx: number, cy: number, axisAngle: number) => {
                  const ta = axisAngle + Math.PI / 4;
                  const tdx = Math.cos(ta) * 5.5;
                  const tdy = Math.sin(ta) * 5.5;
                  return <line x1={cx - tdx} y1={cy - tdy} x2={cx + tdx} y2={cy + tdy} stroke={strokeColor} strokeWidth="2" />;
                };

                if (phase === 'p2') {
                  const len = Math.hypot(p2.x - p1.x, p2.y - p1.y);
                  const label = formatDimensionValue(len, pageConfig.units, dimCfg);
                  const mid = { x: (sp1.x + sp2.x) / 2, y: (sp1.y + sp2.y) / 2 };
                  return (
                    <g>
                      <line x1={sp1.x} y1={sp1.y} x2={sp2.x} y2={sp2.y} stroke={strokeColor} strokeWidth="1.6" strokeDasharray="5 3" />
                      <circle cx={sp1.x} cy={sp1.y} r={4} fill={strokeColor} stroke="#ffffff" strokeWidth="1.5" />
                      <circle cx={sp2.x} cy={sp2.y} r={4} fill={strokeColor} stroke="#ffffff" strokeWidth="1.5" />
                      {len > 6 && (
                        <g transform={`translate(${mid.x}, ${mid.y - 14})`}>
                          <rect x={-40} y={-10} width={80} height={18} rx={3} fill="rgba(255,255,255,0.92)" stroke="#bae6fd" strokeWidth="1" />
                          <text x={0} y={3} textAnchor="middle" fontSize="11" fontWeight="700" fill="#0f172a">
                            {label}
                          </text>
                        </g>
                      )}
                    </g>
                  );
                }

                const effectiveLinearKind: 'horizontal' | 'vertical' | 'parallel' =
                  tool === 'hv_dimension'
                    ? computeHVDimensionGeometry(p1.x, p1.y, p2.x, p2.y, cursor, textPosition, dimCfg?.fontSize || 13).orientation
                    : tool === 'param_pick'
                    ? dimOverlay.pickMode === 'horizontal'
                      ? 'horizontal'
                      : dimOverlay.pickMode === 'vertical'
                      ? 'vertical'
                      : dimOverlay.pickMode === 'aligned'
                      ? 'parallel'
                      : computeHVDimensionGeometry(p1.x, p1.y, p2.x, p2.y, cursor, textPosition, dimCfg?.fontSize || 13).orientation
                    : 'parallel';

                if (effectiveLinearKind === 'horizontal' || effectiveLinearKind === 'vertical') {
                  const forcedCursor =
                    tool === 'param_pick' && (dimOverlay.pickMode === 'horizontal' || dimOverlay.pickMode === 'vertical')
                      ? dimOverlay.pickMode === 'horizontal'
                        ? { x: (p1.x + p2.x) / 2, y: cursor.y }
                        : { x: cursor.x, y: (p1.y + p2.y) / 2 }
                      : cursor;
                  const geom =
                    tool === 'param_pick' && (dimOverlay.pickMode === 'horizontal' || dimOverlay.pickMode === 'vertical')
                      ? effectiveLinearKind === 'horizontal'
                        ? {
                            pxLen: Math.abs(p2.x - p1.x),
                            ext1: [p1.x, p1.y, p1.x, cursor.y] as [number, number, number, number],
                            ext2: [p2.x, p2.y, p2.x, cursor.y] as [number, number, number, number],
                            dimLine: [p1.x, cursor.y, p2.x, cursor.y] as [number, number, number, number],
                            dirAngle: p2.x >= p1.x ? 0 : Math.PI,
                            textX: (p1.x + p2.x) / 2,
                            textY: cursor.y - 12,
                            textDeg: 0,
                          }
                        : {
                            pxLen: Math.abs(p2.y - p1.y),
                            ext1: [p1.x, p1.y, cursor.x, p1.y] as [number, number, number, number],
                            ext2: [p2.x, p2.y, cursor.x, p2.y] as [number, number, number, number],
                            dimLine: [cursor.x, p1.y, cursor.x, p2.y] as [number, number, number, number],
                            dirAngle: p2.y >= p1.y ? Math.PI / 2 : -Math.PI / 2,
                            textX: cursor.x,
                            textY: (p1.y + p2.y) / 2 - 10,
                            textDeg: 0,
                          }
                      : computeHVDimensionGeometry(p1.x, p1.y, p2.x, p2.y, forcedCursor, textPosition, dimCfg?.fontSize || 13);
                  const e1a = toScreen(geom.ext1[0], geom.ext1[1]);
                  const e1b = toScreen(geom.ext1[2], geom.ext1[3]);
                  const e2a = toScreen(geom.ext2[0], geom.ext2[1]);
                  const e2b = toScreen(geom.ext2[2], geom.ext2[3]);
                  const d1 = toScreen(geom.dimLine[0], geom.dimLine[1]);
                  const d2 = toScreen(geom.dimLine[2], geom.dimLine[3]);
                  const txtPt = toScreen(geom.textX, geom.textY);
                  const label = formatDimensionValue(geom.pxLen, pageConfig.units, dimCfg);
                  return (
                    <g>
                      <circle cx={sp1.x} cy={sp1.y} r={3.2} fill={strokeColor} />
                      <circle cx={sp2.x} cy={sp2.y} r={3.2} fill={strokeColor} />
                      <line x1={e1a.x} y1={e1a.y} x2={e1b.x} y2={e1b.y} stroke={strokeColor} strokeWidth="1.2" strokeDasharray={tool === 'param_pick' ? '2 2' : undefined} />
                      <line x1={e2a.x} y1={e2a.y} x2={e2b.x} y2={e2b.y} stroke={strokeColor} strokeWidth="1.2" strokeDasharray={tool === 'param_pick' ? '2 2' : undefined} />
                      <line x1={d1.x} y1={d1.y} x2={d2.x} y2={d2.y} stroke={strokeColor} strokeWidth="1.8" />
                      {geom.pxLen > 6 && (
                        style === 'ticks' ? (
                          <>
                            {renderSvgTick(d1.x, d1.y, geom.dirAngle)}
                            {renderSvgTick(d2.x, d2.y, geom.dirAngle)}
                          </>
                        ) : (
                          <>
                            {renderSvgArrow(d1.x, d1.y, geom.dirAngle + Math.PI)}
                            {renderSvgArrow(d2.x, d2.y, geom.dirAngle)}
                          </>
                        )
                      )}
                      <g transform={`translate(${txtPt.x}, ${txtPt.y}) rotate(${geom.textDeg})`}>
                        <rect x={-42} y={-10} width={84} height={18} rx={3} fill={tool === 'param_pick' ? '#082f49' : 'rgba(255,255,255,0.94)'} stroke={tool === 'param_pick' ? '#38bdf8' : '#bae6fd'} strokeWidth="1" />
                        <text x={0} y={3} textAnchor="middle" fontSize="11" fontWeight="700" fill={tool === 'param_pick' ? '#e0f2fe' : '#0f172a'}>
                          {tool === 'param_pick' ? `🔒 ${label}` : label}
                        </text>
                      </g>
                    </g>
                  );
                }

                // Parallel, Aligned Param Pick, or Segment live placement preview
                const angle = Math.atan2(p2.y - p1.y, p2.x - p1.x);
                const nx = Math.sin(angle);
                const ny = -Math.cos(angle);
                const offset = (cursor.x - p1.x) * nx + (cursor.y - p1.y) * ny;
                const geom = computeParallelDimensionGeometry(p1.x, p1.y, p2.x, p2.y, offset, textPosition, dimCfg?.fontSize || 13);
                const sd1 = toScreen(geom.dx1, geom.dy1);
                const sd2 = toScreen(geom.dx2, geom.dy2);
                const txtPt = toScreen(geom.textX, geom.textY);
                const label = formatDimensionValue(geom.pxLen, pageConfig.units, dimCfg);
                const e1a = geom.ext1 ? toScreen(geom.ext1[0], geom.ext1[1]) : null;
                const e1b = geom.ext1 ? toScreen(geom.ext1[2], geom.ext1[3]) : null;
                const e2a = geom.ext2 ? toScreen(geom.ext2[0], geom.ext2[1]) : null;
                const e2b = geom.ext2 ? toScreen(geom.ext2[2], geom.ext2[3]) : null;
                const c1a = geom.cap1 ? toScreen(geom.cap1[0], geom.cap1[1]) : null;
                const c1b = geom.cap1 ? toScreen(geom.cap1[2], geom.cap1[3]) : null;
                const c2a = geom.cap2 ? toScreen(geom.cap2[0], geom.cap2[1]) : null;
                const c2b = geom.cap2 ? toScreen(geom.cap2[2], geom.cap2[3]) : null;

                return (
                  <g>
                    <circle cx={sp1.x} cy={sp1.y} r={3.2} fill={strokeColor} />
                    <circle cx={sp2.x} cy={sp2.y} r={3.2} fill={strokeColor} />
                    {e1a && e1b && e2a && e2b && (
                      <>
                        <line x1={e1a.x} y1={e1a.y} x2={e1b.x} y2={e1b.y} stroke={strokeColor} strokeWidth="1.2" />
                        <line x1={e2a.x} y1={e2a.y} x2={e2b.x} y2={e2b.y} stroke={strokeColor} strokeWidth="1.2" />
                      </>
                    )}
                    {c1a && c1b && c2a && c2b && (
                      <>
                        <line x1={c1a.x} y1={c1a.y} x2={c1b.x} y2={c1b.y} stroke={strokeColor} strokeWidth="1.4" />
                        <line x1={c2a.x} y1={c2a.y} x2={c2b.x} y2={c2b.y} stroke={strokeColor} strokeWidth="1.4" />
                      </>
                    )}
                    <line x1={sd1.x} y1={sd1.y} x2={sd2.x} y2={sd2.y} stroke={strokeColor} strokeWidth="1.8" />
                    {geom.pxLen > 6 && (
                      style === 'ticks' ? (
                        <>
                          {renderSvgTick(sd1.x, sd1.y, geom.angle)}
                          {renderSvgTick(sd2.x, sd2.y, geom.angle)}
                        </>
                      ) : (
                        <>
                          {renderSvgArrow(sd1.x, sd1.y, geom.angle + Math.PI)}
                          {renderSvgArrow(sd2.x, sd2.y, geom.angle)}
                        </>
                      )
                    )}
                    <g transform={`translate(${txtPt.x}, ${txtPt.y}) rotate(${geom.textDeg})`}>
                      <rect x={-42} y={-10} width={84} height={18} rx={3} fill="rgba(255,255,255,0.94)" stroke="#bae6fd" strokeWidth="1" />
                      <text x={0} y={3} textAnchor="middle" fontSize="11" fontWeight="700" fill="#0f172a">
                        {label}
                      </text>
                    </g>
                  </g>
                );
              })()}
              {dimOverlay?.kind === 'angular' && (() => {
                const svx = pan.x + dimOverlay.vx * zoomLevel;
                const svy = pan.y + dimOverlay.vy * zoomLevel;
                const scx = pan.x + dimOverlay.cursor.x * zoomLevel;
                const scy = pan.y + dimOverlay.cursor.y * zoomLevel;
                const sp1 = dimOverlay.p1
                  ? { x: pan.x + dimOverlay.p1.x * zoomLevel, y: pan.y + dimOverlay.p1.y * zoomLevel }
                  : null;
                let arcD = '';
                if (sp1) {
                  const r1 = Math.hypot(sp1.x - svx, sp1.y - svy);
                  const r2 = Math.hypot(scx - svx, scy - svy);
                  const a1 = Math.atan2(sp1.y - svy, sp1.x - svx);
                  const a2 = Math.atan2(scy - svy, scx - svx);
                  let delta = a2 - a1;
                  while (delta > Math.PI) delta -= Math.PI * 2;
                  while (delta < -Math.PI) delta += Math.PI * 2;
                  const arcR = Math.max(20, Math.min(140, Math.min(r1 || 50, r2 || 50) * 0.72));
                  const ax1 = svx + Math.cos(a1) * arcR;
                  const ay1 = svy + Math.sin(a1) * arcR;
                  const ax2 = svx + Math.cos(a1 + delta) * arcR;
                  const ay2 = svy + Math.sin(a1 + delta) * arcR;
                  arcD = `M ${ax1} ${ay1} A ${arcR} ${arcR} 0 0 ${delta >= 0 ? 1 : 0} ${ax2} ${ay2}`;
                }
                return (
                  <g>
                    <circle cx={svx} cy={svy} r={4} fill="#f59e0b" stroke="#ffffff" strokeWidth="1.5" />
                    {sp1 ? (
                      <>
                        <line x1={svx} y1={svy} x2={sp1.x} y2={sp1.y} stroke="#f59e0b" strokeWidth="1.4" strokeDasharray="4 3" />
                        <line x1={svx} y1={svy} x2={scx} y2={scy} stroke="#f59e0b" strokeWidth="1.4" strokeDasharray="4 3" />
                        {arcD && <path d={arcD} fill="none" stroke="#0284c7" strokeWidth="2" />}
                      </>
                    ) : (
                      <line x1={svx} y1={svy} x2={scx} y2={scy} stroke="#f59e0b" strokeWidth="1.5" strokeDasharray="4 3" />
                    )}
                  </g>
                );
              })()}
              {dimOverlay?.kind === 'segment' && (
                <g>
                  <line
                    x1={pan.x + dimOverlay.x1 * zoomLevel}
                    y1={pan.y + dimOverlay.y1 * zoomLevel}
                    x2={pan.x + dimOverlay.x2 * zoomLevel}
                    y2={pan.y + dimOverlay.y2 * zoomLevel}
                    stroke="#10b981"
                    strokeWidth="3.5"
                    strokeLinecap="round"
                  />
                  <circle cx={pan.x + dimOverlay.x1 * zoomLevel} cy={pan.y + dimOverlay.y1 * zoomLevel} r={4} fill="#10b981" />
                  <circle cx={pan.x + dimOverlay.x2 * zoomLevel} cy={pan.y + dimOverlay.y2 * zoomLevel} r={4} fill="#10b981" />
                </g>
              )}
              {dimOverlay?.kind === 'callout' && (() => {
                const sp1 = { x: pan.x + dimOverlay.p1.x * zoomLevel, y: pan.y + dimOverlay.p1.y * zoomLevel };
                const sc = { x: pan.x + dimOverlay.cursor.x * zoomLevel, y: pan.y + dimOverlay.cursor.y * zoomLevel };
                const sp2 = dimOverlay.p2
                  ? { x: pan.x + dimOverlay.p2.x * zoomLevel, y: pan.y + dimOverlay.p2.y * zoomLevel }
                  : null;
                return (
                  <g>
                    <circle cx={sp1.x} cy={sp1.y} r={4} fill="#9333ea" stroke="#ffffff" strokeWidth="1.5" />
                    {sp2 ? (
                      <>
                        <line x1={sp1.x} y1={sp1.y} x2={sp2.x} y2={sp2.y} stroke="#9333ea" strokeWidth="1.8" />
                        <line x1={sp2.x} y1={sp2.y} x2={sc.x} y2={sp2.y} stroke="#9333ea" strokeWidth="1.8" strokeDasharray="4 2" />
                      </>
                    ) : (
                      <line x1={sp1.x} y1={sp1.y} x2={sc.x} y2={sc.y} stroke="#9333ea" strokeWidth="1.6" strokeDasharray="4 2" />
                    )}
                  </g>
                );
              })()}
              {/* AutoCAD Polar / Ortho Infinite Tracking Ray */}
              {(showDynamicGuides || activePolarGuide?.isOrtho) && activePolarGuide && (() => {
                const ox = pan.x + activePolarGuide.origin.x * zoomLevel;
                const oy = pan.y + activePolarGuide.origin.y * zoomLevel;
                const rad = (activePolarGuide.angleDeg * Math.PI) / 180;
                const ext = 3000;
                const x1 = ox - Math.cos(rad) * ext;
                const y1 = oy - Math.sin(rad) * ext;
                const x2 = ox + Math.cos(rad) * ext;
                const y2 = oy + Math.sin(rad) * ext;
                return (
                  <line
                    x1={x1}
                    y1={y1}
                    x2={x2}
                    y2={y2}
                    stroke={activePolarGuide.isOrtho ? '#06b6d4' : '#22c55e'}
                    strokeWidth={activePolarGuide.isOrtho ? '1.35' : '1.2'}
                    strokeDasharray={activePolarGuide.isOrtho ? '8 4' : '6 4'}
                    opacity="0.88"
                  />
                );
              })()}

              {/* Interactive Bezier / Pen Nodes, Handles & Live Cubic Preview */}
              {bezierPenPreview && (() => {
                const nodes = bezierPenPreview.nodes;
                const last = nodes[nodes.length - 1];
                const cur = bezierPenPreview.cursorPt;
                return (
                  <g>
                    {nodes.map((n, idx) => {
                      const nx = pan.x + n.x * zoomLevel;
                      const ny = pan.y + n.y * zoomLevel;
                      const isFirst = idx === 0;
                      return (
                        <g key={`bz-${idx}`}>
                          {n.inX !== undefined && n.inY !== undefined && (
                            <>
                              <line
                                x1={nx}
                                y1={ny}
                                x2={pan.x + n.inX * zoomLevel}
                                y2={pan.y + n.inY * zoomLevel}
                                stroke="#0284c7"
                                strokeWidth="1.1"
                                strokeDasharray="3 2"
                              />
                              <circle
                                cx={pan.x + n.inX * zoomLevel}
                                cy={pan.y + n.inY * zoomLevel}
                                r={3.5}
                                fill="#ffffff"
                                stroke="#0284c7"
                                strokeWidth="1.4"
                              />
                            </>
                          )}
                          {n.outX !== undefined && n.outY !== undefined && (
                            <>
                              <line
                                x1={nx}
                                y1={ny}
                                x2={pan.x + n.outX * zoomLevel}
                                y2={pan.y + n.outY * zoomLevel}
                                stroke="#0284c7"
                                strokeWidth="1.1"
                                strokeDasharray="3 2"
                              />
                              <circle
                                cx={pan.x + n.outX * zoomLevel}
                                cy={pan.y + n.outY * zoomLevel}
                                r={3.5}
                                fill="#06b6d4"
                                stroke="#0284c7"
                                strokeWidth="1.4"
                              />
                            </>
                          )}
                          <rect
                            x={nx - (isFirst && bezierPenPreview.closeHighlight ? 6 : 4)}
                            y={ny - (isFirst && bezierPenPreview.closeHighlight ? 6 : 4)}
                            width={(isFirst && bezierPenPreview.closeHighlight ? 6 : 4) * 2}
                            height={(isFirst && bezierPenPreview.closeHighlight ? 6 : 4) * 2}
                            fill={isFirst && bezierPenPreview.closeHighlight ? '#22c55e' : '#ffffff'}
                            stroke="#0078d7"
                            strokeWidth="1.6"
                          />
                        </g>
                      );
                    })}
                    {activeTool === 'b_spline' && nodes.length >= 2 && (
                      <polyline
                        points={nodes
                          .map((n) => `${pan.x + n.x * zoomLevel},${pan.y + n.y * zoomLevel}`)
                          .join(' ')}
                        fill="none"
                        stroke="#0284c7"
                        strokeWidth="1.1"
                        strokeDasharray="3 3"
                        opacity="0.7"
                      />
                    )}
                    {last && cur && (
                      <path
                        d={
                          last.outX !== undefined && last.outY !== undefined
                            ? `M ${pan.x + last.x * zoomLevel} ${pan.y + last.y * zoomLevel} C ${pan.x + last.outX * zoomLevel} ${pan.y + last.outY * zoomLevel} ${pan.x + cur.x * zoomLevel} ${pan.y + cur.y * zoomLevel} ${pan.x + cur.x * zoomLevel} ${pan.y + cur.y * zoomLevel}`
                            : `M ${pan.x + last.x * zoomLevel} ${pan.y + last.y * zoomLevel} L ${pan.x + cur.x * zoomLevel} ${pan.y + cur.y * zoomLevel}`
                        }
                        fill="none"
                        stroke="#06b6d4"
                        strokeWidth="1.6"
                        strokeDasharray="4 3"
                      />
                    )}
                  </g>
                );
              })()}

              {/* 2-Point Line Live Click-Click Rubber-Band Preview */}
              {line2pPreview && (() => {
                const lx1 = pan.x + line2pPreview.x1 * zoomLevel;
                const ly1 = pan.y + line2pPreview.y1 * zoomLevel;
                const lx2 = pan.x + line2pPreview.x2 * zoomLevel;
                const ly2 = pan.y + line2pPreview.y2 * zoomLevel;
                return (
                  <g>
                    <line
                      x1={lx1}
                      y1={ly1}
                      x2={lx2}
                      y2={ly2}
                      stroke={currentStroke || '#000000'}
                      strokeWidth={
                        (properties.strokeWidth ?? 0.25) <= HAIRLINE_THRESHOLD_PT
                          ? 1
                          : Math.max(0.75, (properties.strokeWidth || 0.25) * zoomLevel)
                      }
                      strokeLinecap="round"
                    />
                    <line
                      x1={lx1}
                      y1={ly1}
                      x2={lx2}
                      y2={ly2}
                      stroke="#06b6d4"
                      strokeWidth="1.2"
                      strokeDasharray="4 3"
                    />
                    <circle cx={lx1} cy={ly1} r={4} fill="#0078d7" stroke="#ffffff" strokeWidth="1.5" />
                    <circle cx={lx2} cy={ly2} r={3.5} fill="#06b6d4" stroke="#ffffff" strokeWidth="1.2" />
                  </g>
                );
              })()}

              {/* Freehand Stroke Live Preview + Start Anchor & Close-Loop Snap Indicator */}
              {freehandPreview && freehandPreview.points.length > 0 && (() => {
                const fPts = freehandPreview.points;
                const sPt = { x: pan.x + fPts[0].x * zoomLevel, y: pan.y + fPts[0].y * zoomLevel };
                const polyStr = fPts.map((p) => `${pan.x + p.x * zoomLevel},${pan.y + p.y * zoomLevel}`).join(' ');
                const isClosing = freehandPreview.closeToStart || freehandPreview.closeExistingPath;
                const strokeCol = currentStroke && currentStroke !== 'transparent' ? currentStroke : '#000000';
                const previewWidth =
                  (properties.strokeWidth ?? 0.25) <= HAIRLINE_THRESHOLD_PT
                    ? 1
                    : Math.max(1, (properties.strokeWidth || 0.25) * zoomLevel);
                const snapTarget = freehandPreview.snapTarget
                  ? {
                      x: pan.x + freehandPreview.snapTarget.x * zoomLevel,
                      y: pan.y + freehandPreview.snapTarget.y * zoomLevel,
                    }
                  : null;
                return (
                  <g>
                    {fPts.length >= 2 && (
                      <polyline
                        points={polyStr}
                        fill="none"
                        stroke={strokeCol}
                        strokeWidth={previewWidth}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    )}
                    {fPts.length >= 2 && (
                      <polyline
                        points={polyStr}
                        fill="none"
                        stroke={isClosing ? '#22c55e' : '#06b6d4'}
                        strokeWidth="1.15"
                        strokeDasharray="4 3"
                        opacity="0.85"
                      />
                    )}
                    {isClosing && snapTarget && (
                      <circle
                        cx={snapTarget.x}
                        cy={snapTarget.y}
                        r={10}
                        fill="rgba(34, 197, 94, 0.22)"
                        stroke="#22c55e"
                        strokeWidth="2"
                      />
                    )}
                    <rect
                      x={sPt.x - (freehandPreview.closeToStart ? 5.5 : 4)}
                      y={sPt.y - (freehandPreview.closeToStart ? 5.5 : 4)}
                      width={(freehandPreview.closeToStart ? 5.5 : 4) * 2}
                      height={(freehandPreview.closeToStart ? 5.5 : 4) * 2}
                      fill={freehandPreview.closeToStart ? '#22c55e' : '#ffffff'}
                      stroke={freehandPreview.closeToStart ? '#15803d' : '#0078d7'}
                      strokeWidth="1.6"
                    />
                  </g>
                );
              })()}

              {/* 3-Point Curve Live Chord & Arc Preview */}
              {curve3pOverlay && (() => {
                const p1x = pan.x + curve3pOverlay.p1.x * zoomLevel;
                const p1y = pan.y + curve3pOverlay.p1.y * zoomLevel;
                const p2x = pan.x + curve3pOverlay.p2.x * zoomLevel;
                const p2y = pan.y + curve3pOverlay.p2.y * zoomLevel;
                const apex = curve3pOverlay.apex;
                const apx = apex ? pan.x + apex.x * zoomLevel : null;
                const apy = apex ? pan.y + apex.y * zoomLevel : null;
                const cx = apx !== null ? 2 * apx - 0.5 * (p1x + p2x) : null;
                const cy = apy !== null ? 2 * apy - 0.5 * (p1y + p2y) : null;
                return (
                  <g>
                    <line
                      x1={p1x}
                      y1={p1y}
                      x2={p2x}
                      y2={p2y}
                      stroke="#0284c7"
                      strokeWidth="1.2"
                      strokeDasharray="4 3"
                      opacity="0.75"
                    />
                    {cx !== null && cy !== null && (
                      <path
                        d={`M ${p1x} ${p1y} Q ${cx} ${cy} ${p2x} ${p2y}`}
                        fill="none"
                        stroke="#0078d7"
                        strokeWidth="2"
                      />
                    )}
                    <rect x={p1x - 4} y={p1y - 4} width="8" height="8" fill="#ffffff" stroke="#0078d7" strokeWidth="1.5" />
                    <rect x={p2x - 4} y={p2y - 4} width="8" height="8" fill="#ffffff" stroke="#0078d7" strokeWidth="1.5" />
                    {apx !== null && apy !== null && (
                      <rect x={apx - 4} y={apy - 4} width="8" height="8" fill="#22c55e" stroke="#15803d" strokeWidth="1.5" />
                    )}
                  </g>
                );
              })()}

              {/* Bezier Rubber-Band Preview Segment */}
              {bezierRubberBand && !bezierPenPreview && (
                <line
                  x1={pan.x + bezierRubberBand.x1 * zoomLevel}
                  y1={pan.y + bezierRubberBand.y1 * zoomLevel}
                  x2={pan.x + bezierRubberBand.x2 * zoomLevel}
                  y2={pan.y + bezierRubberBand.y2 * zoomLevel}
                  stroke="#06b6d4"
                  strokeWidth="1.5"
                  strokeDasharray="4 3"
                  opacity="0.9"
                />
              )}

              {/* AutoCAD-Style Temporary Dashed Blue Transparent Tracking Line (Angle + Distance) */}
              {selectionTrackingVector && !isDrawingShapeRef.current && (() => {
                const { origin, target, hideAngle } = selectionTrackingVector;
                const ox = pan.x + origin.x * zoomLevel;
                const oy = pan.y + origin.y * zoomLevel;
                const tx = pan.x + target.x * zoomLevel;
                const ty = pan.y + target.y * zoomLevel;
                const screenDx = tx - ox;
                const screenDy = ty - oy;
                const screenDist = Math.hypot(screenDx, screenDy);
                if (screenDist < 1.5) return null;

                const worldDx = target.x - origin.x;
                const worldDy = target.y - origin.y;
                const worldDist = Math.round(Math.hypot(worldDx, worldDy) * 10) / 10;
                const angleRad = Math.atan2(worldDy, worldDx);
                const rawDeg = (angleRad * 180) / Math.PI;
                const displayDeg = Math.round((rawDeg < 0 ? rawDeg + 360 : rawDeg) * 10) / 10;

                const lineColor = theme === 'dark' ? '#60a5fa' : '#2563eb';
                const arcFill = theme === 'dark' ? 'rgba(96, 165, 250, 0.14)' : 'rgba(37, 99, 235, 0.08)';
                const pillBg = theme === 'dark' ? 'rgba(15, 23, 42, 0.88)' : 'rgba(255, 255, 255, 0.92)';
                const pillText = theme === 'dark' ? '#93c5fd' : '#1d4ed8';

                const showArc = !hideAngle && screenDist >= 22 && Math.abs(rawDeg) > 0.5;
                const arcR = Math.min(Math.max(20, screenDist * 0.34), 46);
                const refLen = Math.min(Math.max(arcR + 12, screenDist * 0.52), 72);
                const arcEndX = ox + Math.cos(angleRad) * arcR;
                const arcEndY = oy + Math.sin(angleRad) * arcR;
                const sweepFlag = rawDeg >= 0 ? 1 : 0;
                const midAngleRad = angleRad / 2;
                const angleLabelX = ox + Math.cos(midAngleRad) * (arcR + 18);
                const angleLabelY = oy + Math.sin(midAngleRad) * (arcR + 18);
                const angleText = `${displayDeg}°`;

                const showDistTag = screenDist >= 64;
                const distText = `${worldDist} px`;
                const midX = (ox + tx) / 2;
                const midY = (oy + ty) / 2;
                const nx = -screenDy / screenDist;
                const ny = screenDx / screenDist;
                const distLabelX = midX + nx * (ny < 0 ? 16 : -16);
                const distLabelY = midY + ny * (ny < 0 ? 16 : -16);

                return (
                  <g className="pointer-events-none">
                    {/* Subtle horizontal 0° reference line */}
                    {showArc && (
                      <>
                        <line
                          x1={ox}
                          y1={oy}
                          x2={ox + refLen}
                          y2={oy}
                          stroke={lineColor}
                          strokeWidth="1"
                          strokeDasharray="3 3"
                          strokeOpacity="0.42"
                        />
                        <path
                          d={`M ${ox} ${oy} L ${ox + arcR} ${oy} A ${arcR} ${arcR} 0 0 ${sweepFlag} ${arcEndX} ${arcEndY} Z`}
                          fill={arcFill}
                          stroke="none"
                        />
                        <path
                          d={`M ${ox + arcR} ${oy} A ${arcR} ${arcR} 0 0 ${sweepFlag} ${arcEndX} ${arcEndY}`}
                          fill="none"
                          stroke={lineColor}
                          strokeWidth="1.2"
                          strokeDasharray="3 2"
                          strokeOpacity="0.65"
                        />
                      </>
                    )}

                    {/* Primary temporary dashed blue transparent tracking line */}
                    <line
                      x1={ox}
                      y1={oy}
                      x2={tx}
                      y2={ty}
                      stroke={lineColor}
                      strokeWidth="1.6"
                      strokeDasharray="6 4"
                      strokeOpacity="0.68"
                      strokeLinecap="round"
                    />

                    {/* Base anchor ring & target tracking dot */}
                    <circle
                      cx={ox}
                      cy={oy}
                      r={3.5}
                      fill={arcFill}
                      stroke={lineColor}
                      strokeWidth="1.35"
                      strokeOpacity="0.8"
                    />
                    <circle
                      cx={tx}
                      cy={ty}
                      r={2.5}
                      fill={lineColor}
                      fillOpacity="0.72"
                    />

                    {/* Inline angle readout beside arc */}
                    {showArc && (
                      <g transform={`translate(${angleLabelX}, ${angleLabelY})`}>
                        <rect
                          x={-(angleText.length * 3.1 + 6)}
                          y={-8}
                          width={angleText.length * 6.2 + 12}
                          height={15}
                          rx={3}
                          fill={pillBg}
                          stroke={lineColor}
                          strokeOpacity="0.45"
                          strokeWidth="0.9"
                        />
                        <text
                          x={0}
                          y={3}
                          textAnchor="middle"
                          fill={pillText}
                          fontSize="9.5"
                          fontFamily="Consolas, Monaco, monospace"
                          fontWeight="600"
                        >
                          {angleText}
                        </text>
                      </g>
                    )}

                    {/* Inline distance readout along line midpoint */}
                    {showDistTag && (
                      <g transform={`translate(${distLabelX}, ${distLabelY})`}>
                        <rect
                          x={-(distText.length * 3.1 + 6)}
                          y={-8}
                          width={distText.length * 6.2 + 12}
                          height={15}
                          rx={3}
                          fill={pillBg}
                          stroke={lineColor}
                          strokeOpacity="0.45"
                          strokeWidth="0.9"
                        />
                        <text
                          x={0}
                          y={3}
                          textAnchor="middle"
                          fill={pillText}
                          fontSize="9.5"
                          fontFamily="Consolas, Monaco, monospace"
                          fontWeight="600"
                        >
                          {distText}
                        </text>
                      </g>
                    )}
                  </g>
                );
              })()}

              {/* Live Ruler-to-Canvas Guideline Drag Preview */}
              {guideDragPreview && guideDragPreview.isInsideDesk && (
                guideDragPreview.orientation === 'horizontal' ? (
                  <line
                    x1={0}
                    y1={pan.y + guideDragPreview.sceneY * zoomLevel}
                    x2="100%"
                    y2={pan.y + guideDragPreview.sceneY * zoomLevel}
                    stroke="#0078d7"
                    strokeWidth="1.25"
                    strokeDasharray="6 4"
                  />
                ) : (
                  <line
                    x1={pan.x + guideDragPreview.sceneX * zoomLevel}
                    y1={0}
                    x2={pan.x + guideDragPreview.sceneX * zoomLevel}
                    y2="100%"
                    stroke="#0078d7"
                    strokeWidth="1.25"
                    strokeDasharray="6 4"
                  />
                )
              )}

              {/* Snap Guidelines (Alignment Guides) */}
              {showAlignmentGuides && activeSnapLines.map((line) => {
                const color =
                  line.source === 'page'
                    ? '#06b6d4'
                    : line.source === 'object'
                    ? '#22c55e'
                    : '#3b82f6';
                if (line.type === 'vertical') {
                  const screenX = pan.x + line.pos * zoomLevel;
                  return (
                    <line
                      key={line.id}
                      x1={screenX}
                      y1={0}
                      x2={screenX}
                      y2="100%"
                      stroke={color}
                      strokeWidth="1"
                      strokeDasharray="4 4"
                      opacity="0.65"
                    />
                  );
                } else {
                  const screenY = pan.y + line.pos * zoomLevel;
                  return (
                    <line
                      key={line.id}
                      x1={0}
                      y1={screenY}
                      x2="100%"
                      y2={screenY}
                      stroke={color}
                      strokeWidth="1"
                      strokeDasharray="4 4"
                      opacity="0.65"
                    />
                  );
                }
              })}

              {/* Hover AutoCAD OSNAP Marker (before click/drag in Pick or Drawing tools) */}
              {hoverSnapMarker &&
                activeSnapMarkers.length === 0 &&
                (() => {
                  const sx = pan.x + hoverSnapMarker.x * zoomLevel;
                  const sy = pan.y + hoverSnapMarker.y * zoomLevel;
                  const strokeCol =
                    hoverSnapMarker.type === 'intersection'
                      ? '#f59e0b'
                      : hoverSnapMarker.type === 'center'
                      ? '#06b6d4'
                      : '#22c55e';
                  return (
                    <g transform={`translate(${sx}, ${sy})`}>
                      {hoverSnapMarker.type === 'node' && (
                        <rect x={-5.5} y={-5.5} width={11} height={11} fill="none" stroke={strokeCol} strokeWidth="2.2" />
                      )}
                      {hoverSnapMarker.type === 'midpoint' && (
                        <polygon points="0,-7 6.5,4.5 -6.5,4.5" fill="none" stroke={strokeCol} strokeWidth="2.2" />
                      )}
                      {hoverSnapMarker.type === 'intersection' && (
                        <g>
                          <line x1={-5.5} y1={-5.5} x2={5.5} y2={5.5} stroke={strokeCol} strokeWidth="2.2" />
                          <line x1={5.5} y1={-5.5} x2={-5.5} y2={5.5} stroke={strokeCol} strokeWidth="2.2" />
                        </g>
                      )}
                      {hoverSnapMarker.type === 'center' && (
                        <g>
                          <circle cx={0} cy={0} r={6} fill="none" stroke={strokeCol} strokeWidth="2" />
                          <circle cx={0} cy={0} r={1.8} fill={strokeCol} />
                        </g>
                      )}
                      {hoverSnapMarker.type === 'quadrant' && (
                        <polygon points="0,-6.5 6.5,0 0,6.5 -6.5,0" fill="none" stroke={strokeCol} strokeWidth="2.2" />
                      )}
                      {hoverSnapMarker.type === 'perpendicular' && (
                        <g>
                          <polyline points="-5,-5 -5,5 5,5" fill="none" stroke={strokeCol} strokeWidth="2" />
                          <polyline points="-5,0 0,0 0,5" fill="none" stroke={strokeCol} strokeWidth="1.5" />
                        </g>
                      )}
                      <g transform="translate(10, -10)">
                        <rect
                          x={0}
                          y={-12}
                          width={hoverSnapMarker.label.length * 6.1 + 12}
                          height={15}
                          rx={2.5}
                          fill="#0f172a"
                          fillOpacity="0.9"
                          stroke={strokeCol}
                          strokeWidth="1"
                        />
                        <text
                          x={6}
                          y={-1.5}
                          fill="#ffffff"
                          fontSize="9.5"
                          fontFamily="Segoe UI, Tahoma, sans-serif"
                          fontWeight="600"
                        >
                          {hoverSnapMarker.label}
                        </text>
                      </g>
                    </g>
                  );
                })()}

              {/* Active Locked AutoCAD OSNAP Markers (during Move, Resize, or Drawing) */}
              {activeSnapMarkers.map((marker) => {
                const sx = pan.x + marker.x * zoomLevel;
                const sy = pan.y + marker.y * zoomLevel;
                const col =
                  marker.type === 'intersection'
                    ? '#f59e0b'
                    : marker.type === 'center'
                    ? '#06b6d4'
                    : marker.type === 'quadrant'
                    ? '#10b981'
                    : '#22c55e';

                return (
                  <g key={marker.id} transform={`translate(${sx}, ${sy})`}>
                    {marker.type === 'node' && (
                      <g>
                        <rect x={-6.5} y={-6.5} width={13} height={13} fill="none" stroke="#0f172a" strokeWidth="3.5" opacity="0.6" />
                        <rect x={-6} y={-6} width={12} height={12} fill="none" stroke={col} strokeWidth="2.2" />
                      </g>
                    )}

                    {marker.type === 'midpoint' && (
                      <g>
                        <polygon points="0,-8 7.5,5 -7.5,5" fill="none" stroke="#0f172a" strokeWidth="3.5" opacity="0.6" />
                        <polygon points="0,-7.5 7,4.5 -7,4.5" fill="none" stroke={col} strokeWidth="2.2" />
                      </g>
                    )}

                    {marker.type === 'intersection' && (
                      <g>
                        <line x1={-6} y1={-6} x2={6} y2={6} stroke="#0f172a" strokeWidth="4" opacity="0.6" />
                        <line x1={6} y1={-6} x2={-6} y2={6} stroke="#0f172a" strokeWidth="4" opacity="0.6" />
                        <line x1={-5.5} y1={-5.5} x2={5.5} y2={5.5} stroke={col} strokeWidth="2.3" strokeLinecap="round" />
                        <line x1={5.5} y1={-5.5} x2={-5.5} y2={5.5} stroke={col} strokeWidth="2.3" strokeLinecap="round" />
                      </g>
                    )}

                    {marker.type === 'center' && (
                      <g>
                        <circle cx={0} cy={0} r={6.5} fill="none" stroke="#0f172a" strokeWidth="3.5" opacity="0.6" />
                        <circle cx={0} cy={0} r={6.5} fill="none" stroke={col} strokeWidth="2.2" />
                        <circle cx={0} cy={0} r={2} fill={col} />
                      </g>
                    )}

                    {marker.type === 'quadrant' && (
                      <g>
                        <polygon points="0,-7 7,0 0,7 -7,0" fill="none" stroke="#0f172a" strokeWidth="3.5" opacity="0.6" />
                        <polygon points="0,-6.5 6.5,0 0,6.5 -6.5,0" fill="none" stroke={col} strokeWidth="2.2" />
                      </g>
                    )}

                    {marker.type === 'perpendicular' && (
                      <g>
                        <polyline points="-5.5,-5.5 -5.5,5.5 5.5,5.5" fill="none" stroke={col} strokeWidth="2.2" />
                        <polyline points="-5.5,0 0,0 0,5.5" fill="none" stroke={col} strokeWidth="1.6" />
                      </g>
                    )}

                    <g transform="translate(11, -11)">
                      <rect
                        x={0}
                        y={-12}
                        width={marker.label.length * 6.3 + 14}
                        height={16}
                        rx={3}
                        fill="#0f172a"
                        fillOpacity="0.92"
                        stroke={col}
                        strokeWidth="1"
                      />
                      <text
                        x={7}
                        y={-0.5}
                        fill="#ffffff"
                        fontSize="9.5"
                        fontFamily="Segoe UI, Tahoma, sans-serif"
                        fontWeight="bold"
                      >
                        {marker.label}
                      </text>
                    </g>
                  </g>
                );
              })}

              {/* Interactive Crop Region Mask & 8 Resize Handles */}
              {(cropDraftRect || cropToolsConfig.cropRegion) && (() => {
                const r = cropDraftRect || cropToolsConfig.cropRegion!;
                const sx = pan.x + r.x * zoomLevel;
                const sy = pan.y + r.y * zoomLevel;
                const sw = r.width * zoomLevel;
                const sh = r.height * zoomLevel;
                const handlePts = [
                  { x: sx, y: sy },
                  { x: sx + sw / 2, y: sy },
                  { x: sx + sw, y: sy },
                  { x: sx + sw, y: sy + sh / 2 },
                  { x: sx + sw, y: sy + sh },
                  { x: sx + sw / 2, y: sy + sh },
                  { x: sx, y: sy + sh },
                  { x: sx, y: sy + sh / 2 },
                ];
                return (
                  <g>
                    <path
                      d={`M -5000 -5000 H 15000 V 15000 H -5000 Z M ${sx} ${sy} V ${sy + sh} H ${sx + sw} V ${sy} Z`}
                      fill="rgba(15, 23, 42, 0.35)"
                      fillRule="evenodd"
                    />
                    <rect
                      x={sx}
                      y={sy}
                      width={sw}
                      height={sh}
                      fill="none"
                      stroke="#ffffff"
                      strokeWidth="1.5"
                    />
                    <rect
                      x={sx}
                      y={sy}
                      width={sw}
                      height={sh}
                      fill="none"
                      stroke="#0078d7"
                      strokeWidth="1.5"
                      strokeDasharray="5 4"
                    />
                    {!cropDraftRect &&
                      handlePts.map((hp, hi) => (
                        <rect
                          key={hi}
                          x={hp.x - 4}
                          y={hp.y - 4}
                          width={8}
                          height={8}
                          fill="#ffffff"
                          stroke="#0078d7"
                          strokeWidth="1.6"
                        />
                      ))}
                  </g>
                );
              })()}

              {/* Knife Tool Live Vector Cut Line */}
              {knifePreviewLine && (() => {
                const kx1 = pan.x + knifePreviewLine.x1 * zoomLevel;
                const ky1 = pan.y + knifePreviewLine.y1 * zoomLevel;
                const kx2 = pan.x + knifePreviewLine.x2 * zoomLevel;
                const ky2 = pan.y + knifePreviewLine.y2 * zoomLevel;
                return (
                  <g>
                    <line
                      x1={kx1}
                      y1={ky1}
                      x2={kx2}
                      y2={ky2}
                      stroke="#ffffff"
                      strokeWidth="3"
                      opacity="0.7"
                    />
                    <line
                      x1={kx1}
                      y1={ky1}
                      x2={kx2}
                      y2={ky2}
                      stroke="#ef4444"
                      strokeWidth="1.8"
                      strokeDasharray="6 4"
                    />
                    <circle cx={kx1} cy={ky1} r={4} fill="#ef4444" stroke="#ffffff" strokeWidth="1.5" />
                    <circle cx={kx2} cy={ky2} r={4} fill="#ef4444" stroke="#ffffff" strokeWidth="1.5" />
                  </g>
                );
              })()}

              {/* Eraser Tool Live Nib & Stroke Preview */}
              {eraserTrailPreview && eraserTrailPreview.length > 0 && (
                <polyline
                  points={eraserTrailPreview
                    .map((p) => `${pan.x + p.x * zoomLevel},${pan.y + p.y * zoomLevel}`)
                    .join(' ')}
                  fill="none"
                  stroke="#ffffff"
                  strokeOpacity="0.82"
                  strokeWidth={Math.max(2, cropToolsConfig.eraserSize * zoomLevel)}
                  strokeLinecap={cropToolsConfig.eraserNib === 'square' ? 'square' : 'round'}
                  strokeLinejoin={cropToolsConfig.eraserNib === 'square' ? 'miter' : 'round'}
                />
              )}
              {activeTool === 'eraser' && eraserCursorPt && (() => {
                const ex = pan.x + eraserCursorPt.x * zoomLevel;
                const ey = pan.y + eraserCursorPt.y * zoomLevel;
                const er = (cropToolsConfig.eraserSize * zoomLevel) / 2;
                return cropToolsConfig.eraserNib === 'square' ? (
                  <rect
                    x={ex - er}
                    y={ey - er}
                    width={er * 2}
                    height={er * 2}
                    fill="rgba(255,255,255,0.22)"
                    stroke="#0f172a"
                    strokeWidth="1.4"
                  />
                ) : (
                  <circle
                    cx={ex}
                    cy={ey}
                    r={er}
                    fill="rgba(255,255,255,0.22)"
                    stroke="#0f172a"
                    strokeWidth="1.4"
                  />
                );
              })()}

              {/* Interactive Drop Shadow Vector Arrow, Tip Handle & Mid-Line Transparency Handle */}
              {activeTool === 'shadow' && shadowOverlay && (() => {
                const sx = pan.x + shadowOverlay.cx * zoomLevel;
                const sy = pan.y + shadowOverlay.cy * zoomLevel;
                const tx = pan.x + (shadowOverlay.cx + shadowOverlay.offsetX) * zoomLevel;
                const ty = pan.y + (shadowOverlay.cy + shadowOverlay.offsetY) * zoomLevel;
                const screenDist = Math.hypot(tx - sx, ty - sy);
                const showOpacitySlider = shadowOverlay.hasShadow && screenDist >= 42;
                const tFrac = Math.max(0.12, Math.min(0.88, 1 - shadowOverlay.transparency / 100));
                const ox = sx + (tx - sx) * tFrac;
                const oy = sy + (ty - sy) * tFrac;
                const ux = screenDist > 0.5 ? (tx - sx) / screenDist : 1;
                const uy = screenDist > 0.5 ? (ty - sy) / screenDist : 0;
                const nx = -uy;
                const ny = ux;

                return (
                  <g>
                    {/* Contrasting white under-stroke + dark dashed vector arrow */}
                    <line
                      x1={sx}
                      y1={sy}
                      x2={tx}
                      y2={ty}
                      stroke="#ffffff"
                      strokeWidth="3"
                      strokeOpacity="0.85"
                    />
                    <line
                      x1={sx}
                      y1={sy}
                      x2={tx}
                      y2={ty}
                      stroke="#0f172a"
                      strokeWidth="1.4"
                      strokeDasharray="4 3"
                    />

                    {/* Mid-line Transparency scrub tick & slider knob */}
                    {showOpacitySlider && (
                      <g>
                        <line
                          x1={ox - nx * 8}
                          y1={oy - ny * 8}
                          x2={ox + nx * 8}
                          y2={oy + ny * 8}
                          stroke="#ffffff"
                          strokeWidth="3.5"
                        />
                        <line
                          x1={ox - nx * 8}
                          y1={oy - ny * 8}
                          x2={ox + nx * 8}
                          y2={oy + ny * 8}
                          stroke="#0078d7"
                          strokeWidth="1.8"
                        />
                        <rect
                          x={ox - 4}
                          y={oy - 4}
                          width={8}
                          height={8}
                          rx={1}
                          fill="#ffffff"
                          stroke="#0078d7"
                          strokeWidth="1.6"
                        />
                      </g>
                    )}

                    {/* Object Anchor Square (Start □) */}
                    <rect
                      x={sx - 4.5}
                      y={sy - 4.5}
                      width={9}
                      height={9}
                      fill="#ffffff"
                      stroke="#0f172a"
                      strokeWidth="1.6"
                    />

                    {/* Shadow Offset End Handle (Tip ■) */}
                    <rect
                      x={tx - 5}
                      y={ty - 5}
                      width={10}
                      height={10}
                      fill={shadowOverlay.hasShadow ? '#0f172a' : '#0078d7'}
                      stroke="#ffffff"
                      strokeWidth="1.6"
                    />
                  </g>
                );
              })()}

              {/* Interactive Contour Vector Arrow, Tip Handle & Mid-Line Steps Slider */}
              {activeTool === 'contour' && contourOverlay && (() => {
                const sx = pan.x + contourOverlay.anchorX * zoomLevel;
                const sy = pan.y + contourOverlay.anchorY * zoomLevel;
                const tx = pan.x + contourOverlay.tipX * zoomLevel;
                const ty = pan.y + contourOverlay.tipY * zoomLevel;
                const screenDist = Math.hypot(tx - sx, ty - sy);
                const showStepsSlider = contourOverlay.hasContour && screenDist >= 42;
                const sFrac = Math.max(0.12, Math.min(0.88, contourOverlay.steps / 20));
                const mx = sx + (tx - sx) * sFrac;
                const my = sy + (ty - sy) * sFrac;
                const ux = screenDist > 0.5 ? (tx - sx) / screenDist : 1;
                const uy = screenDist > 0.5 ? (ty - sy) / screenDist : 0;
                const nx = -uy;
                const ny = ux;

                return (
                  <g>
                    <line
                      x1={sx}
                      y1={sy}
                      x2={tx}
                      y2={ty}
                      stroke="#ffffff"
                      strokeWidth="3"
                      strokeOpacity="0.85"
                    />
                    <line
                      x1={sx}
                      y1={sy}
                      x2={tx}
                      y2={ty}
                      stroke="#0f172a"
                      strokeWidth="1.4"
                      strokeDasharray="4 3"
                    />

                    {showStepsSlider && (
                      <g>
                        <line
                          x1={mx - nx * 8}
                          y1={my - ny * 8}
                          x2={mx + nx * 8}
                          y2={my + ny * 8}
                          stroke="#ffffff"
                          strokeWidth="3.5"
                        />
                        <line
                          x1={mx - nx * 8}
                          y1={my - ny * 8}
                          x2={mx + nx * 8}
                          y2={my + ny * 8}
                          stroke="#0078d7"
                          strokeWidth="1.8"
                        />
                        <rect
                          x={mx - 4}
                          y={my - 4}
                          width={8}
                          height={8}
                          rx={1}
                          fill="#ffffff"
                          stroke="#0078d7"
                          strokeWidth="1.6"
                        />
                      </g>
                    )}

                    {/* Object Anchor Square (Start □) */}
                    <rect
                      x={sx - 4.5}
                      y={sy - 4.5}
                      width={9}
                      height={9}
                      fill="#ffffff"
                      stroke="#0f172a"
                      strokeWidth="1.6"
                    />

                    {/* Contour Offset End Handle (Tip ■) */}
                    <rect
                      x={tx - 5}
                      y={ty - 5}
                      width={10}
                      height={10}
                      fill={contourOverlay.hasContour ? '#0f172a' : '#0078d7'}
                      stroke="#ffffff"
                      strokeWidth="1.6"
                    />
                  </g>
                );
              })()}

              {/* Interactive Blend Vector Line, Hover Highlight & Steps Slider */}
              {activeTool === 'blend' && blendOverlay && (() => {
                const sx = pan.x + blendOverlay.startX * zoomLevel;
                const sy = pan.y + blendOverlay.startY * zoomLevel;
                const tx = pan.x + blendOverlay.endX * zoomLevel;
                const ty = pan.y + blendOverlay.endY * zoomLevel;
                const screenDist = Math.hypot(tx - sx, ty - sy);
                const ux = screenDist > 0.5 ? (tx - sx) / screenDist : 1;
                const uy = screenDist > 0.5 ? (ty - sy) / screenDist : 0;
                const nx = -uy;
                const ny = ux;

                const isLinked = blendOverlay.mode === 'linked';
                const showStepsSlider = isLinked && screenDist >= 42;
                const sFrac = isLinked ? Math.max(0.12, Math.min(0.88, blendOverlay.steps / 40)) : 0.5;
                const mx = sx + (tx - sx) * sFrac;
                const my = sy + (ty - sy) * sFrac;

                const hoverRect =
                  blendOverlay.mode === 'picking' && blendOverlay.hoverTarget
                    ? blendOverlay.hoverTarget.getBoundingRect()
                    : null;

                return (
                  <g>
                    {hoverRect && (
                      <rect
                        x={pan.x + hoverRect.left * zoomLevel}
                        y={pan.y + hoverRect.top * zoomLevel}
                        width={hoverRect.width * zoomLevel}
                        height={hoverRect.height * zoomLevel}
                        fill="rgba(0, 120, 215, 0.08)"
                        stroke="#0078d7"
                        strokeWidth="2"
                        strokeDasharray="4 3"
                      />
                    )}
                    <line
                      x1={sx}
                      y1={sy}
                      x2={tx}
                      y2={ty}
                      stroke="#ffffff"
                      strokeWidth="3"
                      strokeOpacity="0.85"
                    />
                    <line
                      x1={sx}
                      y1={sy}
                      x2={tx}
                      y2={ty}
                      stroke={blendOverlay.mode === 'picking' && blendOverlay.hoverTarget ? '#0078d7' : '#0f172a'}
                      strokeWidth="1.5"
                      strokeDasharray="4 3"
                    />

                    {showStepsSlider && (
                      <g>
                        <line
                          x1={mx - nx * 8}
                          y1={my - ny * 8}
                          x2={mx + nx * 8}
                          y2={my + ny * 8}
                          stroke="#ffffff"
                          strokeWidth="3.5"
                        />
                        <line
                          x1={mx - nx * 8}
                          y1={my - ny * 8}
                          x2={mx + nx * 8}
                          y2={my + ny * 8}
                          stroke="#0078d7"
                          strokeWidth="1.8"
                        />
                        <rect
                          x={mx - 4}
                          y={my - 4}
                          width={8}
                          height={8}
                          rx={1}
                          fill="#ffffff"
                          stroke="#0078d7"
                          strokeWidth="1.6"
                        />
                      </g>
                    )}

                    {/* Start Object Anchor (□) */}
                    <rect
                      x={sx - 4.5}
                      y={sy - 4.5}
                      width={9}
                      height={9}
                      fill="#ffffff"
                      stroke="#0f172a"
                      strokeWidth="1.6"
                    />

                    {/* End Object Anchor (■) */}
                    <rect
                      x={tx - 5}
                      y={ty - 5}
                      width={10}
                      height={10}
                      fill={isLinked || (blendOverlay.mode === 'picking' && blendOverlay.hoverTarget) ? '#0078d7' : '#0f172a'}
                      stroke="#ffffff"
                      strokeWidth="1.6"
                    />
                  </g>
                );
              })()}

              {/* Interactive Extrude 3D Vector Line, Depth Slider (|) & Vanishing Point Handle (×) */}
              {activeTool === 'extrude' && extrudeOverlay && (() => {
                const sx = pan.x + extrudeOverlay.cx * zoomLevel;
                const sy = pan.y + extrudeOverlay.cy * zoomLevel;
                const tx = pan.x + extrudeOverlay.vpX * zoomLevel;
                const ty = pan.y + extrudeOverlay.vpY * zoomLevel;
                const screenDist = Math.hypot(tx - sx, ty - sy);
                const showDepthSlider = extrudeOverlay.hasExtrude && screenDist >= 42;
                const dFrac = Math.max(0.12, Math.min(0.88, extrudeOverlay.depth / 100));
                const mx = sx + (tx - sx) * dFrac;
                const my = sy + (ty - sy) * dFrac;
                const ux = screenDist > 0.5 ? (tx - sx) / screenDist : 1;
                const uy = screenDist > 0.5 ? (ty - sy) / screenDist : 0;
                const nx = -uy;
                const ny = ux;

                return (
                  <g>
                    <line
                      x1={sx}
                      y1={sy}
                      x2={tx}
                      y2={ty}
                      stroke="#ffffff"
                      strokeWidth="3"
                      strokeOpacity="0.85"
                    />
                    <line
                      x1={sx}
                      y1={sy}
                      x2={tx}
                      y2={ty}
                      stroke="#0f172a"
                      strokeWidth="1.5"
                      strokeDasharray="4 3"
                    />

                    {showDepthSlider && (
                      <g>
                        <line
                          x1={mx - nx * 8}
                          y1={my - ny * 8}
                          x2={mx + nx * 8}
                          y2={my + ny * 8}
                          stroke="#ffffff"
                          strokeWidth="3.5"
                        />
                        <line
                          x1={mx - nx * 8}
                          y1={my - ny * 8}
                          x2={mx + nx * 8}
                          y2={my + ny * 8}
                          stroke="#0078d7"
                          strokeWidth="1.8"
                        />
                        <rect
                          x={mx - 4}
                          y={my - 4}
                          width={8}
                          height={8}
                          rx={1}
                          fill="#ffffff"
                          stroke="#0078d7"
                          strokeWidth="1.6"
                        />
                      </g>
                    )}

                    {/* Object Anchor Square (□) */}
                    <rect
                      x={sx - 4.5}
                      y={sy - 4.5}
                      width={9}
                      height={9}
                      fill="#ffffff"
                      stroke="#0f172a"
                      strokeWidth="1.6"
                    />

                    {/* Vanishing Point Handle (×) */}
                    {extrudeOverlay.hasExtrude && (
                      <g transform={`translate(${tx}, ${ty})`}>
                        <circle
                          cx={0}
                          cy={0}
                          r={8}
                          fill="#ffffff"
                          fillOpacity="0.92"
                          stroke="#0078d7"
                          strokeWidth="1.5"
                        />
                        <line x1={-4} y1={-4} x2={4} y2={4} stroke="#0f172a" strokeWidth="1.8" strokeLinecap="round" />
                        <line x1={4} y1={-4} x2={-4} y2={4} stroke="#0f172a" strokeWidth="1.8" strokeLinecap="round" />
                      </g>
                    )}
                  </g>
                );
              })()}

              {/* Interactive Fill (G) On-Canvas Vector Handles (Start ■, End ■, Midpoint ◆, Dashed Line) */}
              {activeTool === 'gradient' &&
                interactiveFillOverlay &&
                interactiveFillOverlay.config.mode !== 'none' &&
                interactiveFillOverlay.config.mode !== 'uniform' && (() => {
                  const hs = getInteractiveFillHandlesScene(
                    interactiveFillOverlay.target,
                    interactiveFillOverlay.config
                  );
                  const sx = pan.x + hs.start.x * zoomLevel;
                  const sy = pan.y + hs.start.y * zoomLevel;
                  const ex = pan.x + hs.end.x * zoomLevel;
                  const ey = pan.y + hs.end.y * zoomLevel;
                  const mx = pan.x + hs.mid.x * zoomLevel;
                  const my = pan.y + hs.mid.y * zoomLevel;
                  return (
                    <g>
                      <line
                        x1={sx}
                        y1={sy}
                        x2={ex}
                        y2={ey}
                        stroke="#ffffff"
                        strokeWidth="3"
                        strokeOpacity="0.8"
                      />
                      <line
                        x1={sx}
                        y1={sy}
                        x2={ex}
                        y2={ey}
                        stroke="#1f2937"
                        strokeWidth="1.4"
                        strokeDasharray="4 3"
                      />
                      {/* Midpoint slider handle */}
                      <rect
                        x={mx - 4.5}
                        y={my - 4.5}
                        width={9}
                        height={9}
                        fill="#ffffff"
                        stroke={interactiveFillOverlay.activeHandle === 'mid' ? '#0078d7' : '#111827'}
                        strokeWidth="1.6"
                        transform={`rotate(45 ${mx} ${my})`}
                      />
                      {/* Start color square */}
                      <rect
                        x={sx - 7}
                        y={sy - 7}
                        width={14}
                        height={14}
                        rx={1}
                        fill={interactiveFillOverlay.config.startColor}
                        stroke="#ffffff"
                        strokeWidth="2.5"
                      />
                      <rect
                        x={sx - 7}
                        y={sy - 7}
                        width={14}
                        height={14}
                        rx={1}
                        fill="none"
                        stroke={interactiveFillOverlay.activeHandle === 'start' ? '#0078d7' : '#111827'}
                        strokeWidth="1.2"
                      />
                      {/* End color square */}
                      <rect
                        x={ex - 7}
                        y={ey - 7}
                        width={14}
                        height={14}
                        rx={1}
                        fill={interactiveFillOverlay.config.endColor}
                        stroke="#ffffff"
                        strokeWidth="2.5"
                      />
                      <rect
                        x={ex - 7}
                        y={ey - 7}
                        width={14}
                        height={14}
                        rx={1}
                        fill="none"
                        stroke={interactiveFillOverlay.activeHandle === 'end' ? '#0078d7' : '#111827'}
                        strokeWidth="1.2"
                      />
                    </g>
                  );
                })()}

              {/* Live Circular Swirl Orbit Ring & Center Crosshair Overlay */}
              {swirlOverlay && (() => {
                const cx = pan.x + swirlOverlay.center.x * zoomLevel;
                const cy = pan.y + swirlOverlay.center.y * zoomLevel;
                const px = pan.x + swirlOverlay.cursor.x * zoomLevel;
                const py = pan.y + swirlOverlay.cursor.y * zoomLevel;
                const r = Math.max(12, swirlOverlay.radius * zoomLevel);
                return (
                  <g>
                    <circle
                      cx={cx}
                      cy={cy}
                      r={r}
                      fill="none"
                      stroke="#00a2ed"
                      strokeWidth="1.25"
                      strokeDasharray="5 4"
                      opacity="0.85"
                    />
                    <line
                      x1={cx}
                      y1={cy}
                      x2={px}
                      y2={py}
                      stroke="#00a2ed"
                      strokeWidth="1.1"
                      strokeDasharray="3 3"
                      opacity="0.7"
                    />
                    <circle cx={cx} cy={cy} r={4} fill="#00a2ed" stroke="#ffffff" strokeWidth="1.5" />
                    <line x1={cx - 8} y1={cy} x2={cx + 8} y2={cy} stroke="#0078d7" strokeWidth="1" />
                    <line x1={cx} y1={cy - 8} x2={cx} y2={cy + 8} stroke="#0078d7" strokeWidth="1" />
                    <circle cx={px} cy={py} r={3.5} fill="#ffffff" stroke="#0078d7" strokeWidth="1.5" />
                  </g>
                );
              })()}

              {/* Interactive Envelope 8-Node Blue Dashed Cage Overlay (matching NuraDraw-style □ corners & ○ midpoints) */}
              {activeTool === 'envelope' && envelopeOverlay && (() => {
                const cageD = computeEnvelopeCageSvgPath(
                  envelopeOverlay.cage,
                  envelopeOverlay.mode,
                  pan,
                  zoomLevel
                );
                const toScr = (p: { x: number; y: number }) => ({
                  x: pan.x + p.x * zoomLevel,
                  y: pan.y + p.y * zoomLevel,
                });
                const corners: { id: EnvelopeNodeId; pt: { x: number; y: number } }[] = [
                  { id: 'tl', pt: toScr(envelopeOverlay.cage.tl) },
                  { id: 'tr', pt: toScr(envelopeOverlay.cage.tr) },
                  { id: 'br', pt: toScr(envelopeOverlay.cage.br) },
                  { id: 'bl', pt: toScr(envelopeOverlay.cage.bl) },
                ];
                const midpoints: { id: EnvelopeNodeId; pt: { x: number; y: number } }[] = [
                  { id: 'tm', pt: toScr(envelopeOverlay.cage.tm) },
                  { id: 'rm', pt: toScr(envelopeOverlay.cage.rm) },
                  { id: 'bm', pt: toScr(envelopeOverlay.cage.bm) },
                  { id: 'lm', pt: toScr(envelopeOverlay.cage.lm) },
                ];

                return (
                  <g>
                    <path
                      d={cageD}
                      fill="none"
                      stroke="#ffffff"
                      strokeWidth="2.6"
                      strokeOpacity="0.65"
                      strokeLinejoin="round"
                    />
                    <path
                      d={cageD}
                      fill="none"
                      stroke="#0078d7"
                      strokeWidth="1.5"
                      strokeDasharray="4 3"
                      strokeLinejoin="round"
                    />

                    {/* 4 Corner Square Handles (□) — Active / BL origin renders hollow blue arrow/triangle ◁ */}
                    {corners.map(({ id, pt }) => {
                      const isActive = envelopeOverlay.activeNode === id;
                      const showOriginArrow =
                        id === 'bl' &&
                        (envelopeOverlay.activeNode === 'bl' ||
                          midpoints.some((m) => m.id === envelopeOverlay.activeNode));
                      if (showOriginArrow || (isActive && id === 'bl')) {
                        return (
                          <polygon
                            key={id}
                            points={`${pt.x - 7},${pt.y} ${pt.x + 3.5},${pt.y - 4.5} ${pt.x + 3.5},${pt.y + 4.5}`}
                            fill="#ffffff"
                            stroke="#0078d7"
                            strokeWidth="1.6"
                            strokeLinejoin="round"
                          />
                        );
                      }
                      const size = isActive ? 8.5 : 7;
                      return (
                        <rect
                          key={id}
                          x={pt.x - size / 2}
                          y={pt.y - size / 2}
                          width={size}
                          height={size}
                          fill={isActive ? '#0078d7' : '#ffffff'}
                          stroke={isActive ? '#ffffff' : '#0078d7'}
                          strokeWidth="1.5"
                        />
                      );
                    })}

                    {/* 4 Edge-Midpoint Circle Handles (○) */}
                    {midpoints.map(({ id, pt }) => {
                      const isActive = envelopeOverlay.activeNode === id;
                      return (
                        <circle
                          key={id}
                          cx={pt.x}
                          cy={pt.y}
                          r={isActive ? 4.8 : 4.2}
                          fill="#ffffff"
                          stroke={isActive ? '#005a9e' : '#0078d7'}
                          strokeWidth={isActive ? '2.1' : '1.6'}
                        />
                      );
                    })}
                  </g>
                );
              })()}

              {/* Interactive Block Shadow Vector Arrow ([×] -> [■]) matching image_daf726b5.png */}
              {activeTool === 'block_shadow' && blockShadowOverlay && (() => {
                const sx = pan.x + blockShadowOverlay.cx * zoomLevel;
                const sy = pan.y + blockShadowOverlay.cy * zoomLevel;
                const tx = pan.x + (blockShadowOverlay.cx + blockShadowOverlay.offsetX) * zoomLevel;
                const ty = pan.y + (blockShadowOverlay.cy + blockShadowOverlay.offsetY) * zoomLevel;
                const dx = tx - sx;
                const dy = ty - sy;
                const len = Math.hypot(dx, dy);
                const ux = len > 0.5 ? dx / len : 1;
                const uy = len > 0.5 ? dy / len : 0;
                const nx = -uy;
                const ny = ux;
                const mx = (sx + tx) * 0.5;
                const my = (sy + ty) * 0.5;
                // Place arrowhead right before the 12x12 tip square
                const arrowTipX = tx - ux * 7;
                const arrowTipY = ty - uy * 7;
                const arrowBaseX = arrowTipX - ux * 9;
                const arrowBaseY = arrowTipY - uy * 9;

                return (
                  <g>
                    {blockShadowOverlay.hasBlockShadow && len > 2 && (
                      <>
                        {/* White halo + dark shaft */}
                        <line
                          x1={sx}
                          y1={sy}
                          x2={tx}
                          y2={ty}
                          stroke="#ffffff"
                          strokeWidth="2.8"
                          strokeOpacity="0.85"
                        />
                        <line
                          x1={sx}
                          y1={sy}
                          x2={tx}
                          y2={ty}
                          stroke="#0f172a"
                          strokeWidth="1.35"
                        />
                        {/* Midpoint small 'x' tick matching image_daf726b5.png */}
                        {len >= 28 && (
                          <g transform={`translate(${mx}, ${my})`}>
                            <line x1={-3} y1={-3} x2={3} y2={3} stroke="#0f172a" strokeWidth="1.4" />
                            <line x1={3} y1={-3} x2={-3} y2={3} stroke="#0f172a" strokeWidth="1.4" />
                          </g>
                        )}
                        {/* Black Arrowhead pointing toward end swatch handle */}
                        {len >= 20 && (
                          <polygon
                            points={`${arrowTipX},${arrowTipY} ${arrowBaseX + nx * 4.5},${arrowBaseY + ny * 4.5} ${arrowBaseX - nx * 4.5},${arrowBaseY - ny * 4.5}`}
                            fill="#0f172a"
                            stroke="#ffffff"
                            strokeWidth="0.7"
                          />
                        )}
                      </>
                    )}

                    {/* Origin Blue-Crossed Square [×] */}
                    <g transform={`translate(${sx}, ${sy})`}>
                      <rect
                        x={-6}
                        y={-6}
                        width={12}
                        height={12}
                        fill="#ffffff"
                        stroke="#0078d7"
                        strokeWidth="1.5"
                      />
                      <line x1={-4.5} y1={-4.5} x2={4.5} y2={4.5} stroke="#0078d7" strokeWidth="1.35" />
                      <line x1={4.5} y1={-4.5} x2={-4.5} y2={4.5} stroke="#0078d7" strokeWidth="1.35" />
                    </g>

                    {/* End Color Handle [■] */}
                    {blockShadowOverlay.hasBlockShadow && (
                      <rect
                        x={tx - 6}
                        y={ty - 6}
                        width={12}
                        height={12}
                        fill={blockShadowOverlay.color}
                        stroke="#ffffff"
                        strokeWidth="1.8"
                        style={{ filter: 'drop-shadow(0 0 1px rgba(15,23,42,0.85))' }}
                      />
                    )}
                  </g>
                );
              })()}

              {/* AutoCAD Dynamic Input Dimension / Polar / Ortho / Eyedropper HUD near Cursor */}
              {cadHud && (
                <g transform={`translate(${pan.x + cadHud.x * zoomLevel + 14}, ${pan.y + cadHud.y * zoomLevel + 18})`}>
                  <rect
                    x={0}
                    y={0}
                    width={cadHud.text.length * 6.4 + (cadHud.swatches ? 42 : 14)}
                    height={20}
                    rx={3}
                    fill="#0f172a"
                    fillOpacity="0.92"
                    stroke={
                      activePolarGuide?.isOrtho
                        ? '#06b6d4'
                        : activePolarGuide
                        ? '#22c55e'
                        : selectionTrackingVector
                        ? '#3b82f6'
                        : '#64748b'
                    }
                    strokeWidth="1"
                  />
                  {cadHud.swatches && (
                    <>
                      <rect
                        x={6}
                        y={4}
                        width={11}
                        height={11}
                        rx={1.5}
                        fill={cadHud.swatches[0] === 'transparent' ? '#334155' : cadHud.swatches[0]}
                        stroke="#e2e8f0"
                        strokeWidth="0.9"
                      />
                      <rect
                        x={20}
                        y={4}
                        width={11}
                        height={11}
                        rx={1.5}
                        fill="none"
                        stroke={cadHud.swatches[1] === 'transparent' ? '#94a3b8' : cadHud.swatches[1]}
                        strokeWidth="2.5"
                      />
                    </>
                  )}
                  <text
                    x={cadHud.swatches ? 37 : 7}
                    y={13.5}
                    fill={
                      activePolarGuide?.isOrtho
                        ? '#67e8f9'
                        : activePolarGuide
                        ? '#86efac'
                        : selectionTrackingVector
                        ? '#93c5fd'
                        : '#e2e8f0'
                    }
                    fontSize="10"
                    fontFamily="Consolas, Monaco, monospace"
                    fontWeight="600"
                  >
                    {cadHud.text}
                  </text>
                </g>
              )}
            </svg>
          )}

          {/* Symmetry Editing Axis Lines & Interactive Pivot/Rotation Handle Overlay */}
          {symmetryEditingConfig && (() => {
            const axisLines = getSymmetryAxisLines(symmetryEditingConfig, 2600);
            const pivotX = pan.x + symmetryEditingConfig.centerX * zoomLevel;
            const pivotY = pan.y + symmetryEditingConfig.centerY * zoomLevel;
            const rad = ((symmetryEditingConfig.angleDeg || 0) * Math.PI) / 180;
            const ux = -Math.sin(rad);
            const uy = Math.cos(rad);
            const rotHandleX = pivotX + ux * 54;
            const rotHandleY = pivotY + uy * 54;

            const startDragPivot = (e: React.MouseEvent) => {
              e.preventDefault();
              e.stopPropagation();
              const startClientX = e.clientX;
              const startClientY = e.clientY;
              const origCenterX = symmetryEditingConfig.centerX;
              const origCenterY = symmetryEditingConfig.centerY;

              const onMove = (me: MouseEvent) => {
                const dx = (me.clientX - startClientX) / (zoomLevel || 1);
                const dy = (me.clientY - startClientY) / (zoomLevel || 1);
                onUpdateSymmetryConfig?.({
                  centerX: Number((origCenterX + dx).toFixed(2)),
                  centerY: Number((origCenterY + dy).toFixed(2)),
                });
              };
              const onUp = () => {
                window.removeEventListener('mousemove', onMove);
                window.removeEventListener('mouseup', onUp);
              };
              window.addEventListener('mousemove', onMove);
              window.addEventListener('mouseup', onUp);
            };

            const startDragRotate = (e: React.MouseEvent) => {
              e.preventDefault();
              e.stopPropagation();
              const deskRect = deskRef.current?.getBoundingClientRect();
              if (!deskRect) return;
              const onMove = (me: MouseEvent) => {
                const sx = me.clientX - deskRect.left;
                const sy = me.clientY - deskRect.top;
                const sceneX = (sx - pan.x) / (zoomLevel || 1);
                const sceneY = (sy - pan.y) / (zoomLevel || 1);
                const vx = sceneX - symmetryEditingConfig.centerX;
                const vy = sceneY - symmetryEditingConfig.centerY;
                if (Math.hypot(vx, vy) > 4) {
                  let deg = (Math.atan2(-vx, vy) * 180) / Math.PI;
                  if (me.shiftKey) {
                    deg = Math.round(deg / 15) * 15;
                  }
                  onUpdateSymmetryConfig?.({ angleDeg: Number(deg.toFixed(1)) });
                }
              };
              const onUp = () => {
                window.removeEventListener('mousemove', onMove);
                window.removeEventListener('mouseup', onUp);
              };
              window.addEventListener('mousemove', onMove);
              window.addEventListener('mouseup', onUp);
            };

            return (
              <svg className="absolute inset-0 w-full h-full pointer-events-none z-20 overflow-visible">
                {axisLines.map((ln, idx) => (
                  <g key={`sym-axis-${idx}`}>
                    <line
                      x1={pan.x + ln.x1 * zoomLevel}
                      y1={pan.y + ln.y1 * zoomLevel}
                      x2={pan.x + ln.x2 * zoomLevel}
                      y2={pan.y + ln.y2 * zoomLevel}
                      stroke="#ffffff"
                      strokeOpacity="0.8"
                      strokeWidth="2.8"
                    />
                    <line
                      x1={pan.x + ln.x1 * zoomLevel}
                      y1={pan.y + ln.y1 * zoomLevel}
                      x2={pan.x + ln.x2 * zoomLevel}
                      y2={pan.y + ln.y2 * zoomLevel}
                      stroke="#0078d7"
                      strokeWidth="1.5"
                      strokeDasharray="6 4"
                    />
                  </g>
                ))}
                {/* Connecting stalk to rotation handle */}
                <line
                  x1={pivotX}
                  y1={pivotY}
                  x2={rotHandleX}
                  y2={rotHandleY}
                  stroke="#0078d7"
                  strokeWidth="1.4"
                />
                {/* Draggable Symmetry Axis Pivot Handle */}
                <g
                  onMouseDown={startDragPivot}
                  className="pointer-events-auto cursor-move"
                >
                  <circle
                    cx={pivotX}
                    cy={pivotY}
                    r={7}
                    fill="#ffffff"
                    stroke="#0078d7"
                    strokeWidth="2"
                  />
                  <circle cx={pivotX} cy={pivotY} r={2.5} fill="#0078d7" />
                  <title>Drag to move Symmetry Mirror Line</title>
                </g>
                {/* Draggable Symmetry Axis Rotation Handle */}
                <g
                  onMouseDown={startDragRotate}
                  className="pointer-events-auto cursor-grab"
                >
                  <circle
                    cx={rotHandleX}
                    cy={rotHandleY}
                    r={5.5}
                    fill="#0078d7"
                    stroke="#ffffff"
                    strokeWidth="1.6"
                  />
                  <title>Drag to rotate Symmetry Mirror Line (Hold Shift for 15° snap)</title>
                </g>
              </svg>
            );
          })()}

          {/* Floating Point-Pick Parameter Banner */}
          {activeTool === 'param_pick' && (
            <div
              onMouseDown={(e) => e.stopPropagation()}
              onClick={(e) => e.stopPropagation()}
              className="absolute top-3 left-1/2 -translate-x-1/2 z-[32] bg-slate-900 text-white px-3 py-1.5 rounded-xs shadow-xl border border-sky-500/80 flex items-center gap-2 text-[11px] pointer-events-auto"
            >
              <span className="font-semibold text-sky-300 whitespace-nowrap">
                {paramPickStepRef.current?.phase === 'place'
                  ? 'Step 3/3: Click to place parameter line'
                  : paramPickStepRef.current?.phase === 'p2'
                  ? 'Step 2/3: Pick 2nd Endpoint / Midpoint / Center'
                  : 'Step 1/3: Pick 1st Endpoint / Midpoint / Center'}
              </span>
              <div className="h-4 w-px bg-slate-700" />
              <div className="flex items-center gap-1">
                {(
                  [
                    { mode: 'auto', label: 'Auto' },
                    { mode: 'horizontal', label: 'Horiz' },
                    { mode: 'vertical', label: 'Vert' },
                    { mode: 'aligned', label: 'Aligned' },
                  ] as { mode: ParamPickMode; label: string }[]
                ).map((pm) => (
                  <button
                    key={pm.mode}
                    type="button"
                    onClick={() => onChangeParamPickMode?.(pm.mode)}
                    className={`px-1.5 py-0.5 rounded-xs border text-[10.5px] cursor-pointer ${
                      paramPickMode === pm.mode
                        ? 'bg-sky-600 border-sky-400 text-white font-semibold'
                        : 'bg-slate-800 border-slate-600 text-slate-300 hover:bg-slate-700'
                    }`}
                  >
                    {pm.label}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => {
                  paramPickStepRef.current = null;
                  setDimOverlay(null);
                  setActivePolarGuide(null);
                  setActiveSnapMarkers([]);
                  setHoverSnapMarker(null);
                  setCadHud(null);
                  onSelectTool('pick');
                }}
                className="ml-1 px-2 py-0.5 rounded-xs bg-slate-800 hover:bg-slate-700 border border-slate-600 text-[10.5px] text-slate-200 cursor-pointer"
              >
                Cancel (Esc)
              </button>
            </div>
          )}

          {/* Parametric & Constraints Overlay (DCON Dynamic Dimensions + GCON Constraint Badges) */}
          {parametricState?.showConstraints &&
            (parametricState.dimConstraints.length > 0 || parametricState.geomConstraints.length > 0) &&
            (() => {
              // Read paramOverlayTick so callouts stay synced during live transforms
              void paramOverlayTick;
              const { dimCallouts, geomBadges } = computeParametricOverlays(
                fabricRef.current,
                parametricState,
                pageConfig.units
              );
              if (dimCallouts.length === 0 && geomBadges.length === 0) return null;

              return (
                <>
                  <svg className="absolute inset-0 w-full h-full pointer-events-none z-20 overflow-visible">
                    {geomBadges.map((gb) => (
                      <g key={`gcon-ln-${gb.id}`}>
                        {gb.axisLine && (
                          <line
                            x1={pan.x + gb.axisLine.x1 * zoomLevel}
                            y1={pan.y + gb.axisLine.y1 * zoomLevel}
                            x2={pan.x + gb.axisLine.x2 * zoomLevel}
                            y2={pan.y + gb.axisLine.y2 * zoomLevel}
                            stroke="#a855f7"
                            strokeWidth="1.2"
                            strokeDasharray="5 3"
                            opacity="0.8"
                          />
                        )}
                        {gb.linkFrom && gb.linkTo && (
                          <line
                            x1={pan.x + gb.linkFrom.x * zoomLevel}
                            y1={pan.y + gb.linkFrom.y * zoomLevel}
                            x2={pan.x + gb.linkTo.x * zoomLevel}
                            y2={pan.y + gb.linkTo.y * zoomLevel}
                            stroke="#10b981"
                            strokeWidth="1"
                            strokeDasharray="3 3"
                            opacity="0.55"
                          />
                        )}
                      </g>
                    ))}
                    {dimCallouts.map((dc) => {
                      const sx1 = pan.x + dc.x1 * zoomLevel;
                      const sy1 = pan.y + dc.y1 * zoomLevel;
                      const sx2 = pan.x + dc.x2 * zoomLevel;
                      const sy2 = pan.y + dc.y2 * zoomLevel;
                      const ex1 = pan.x + dc.extX1 * zoomLevel;
                      const ey1 = pan.y + dc.extY1 * zoomLevel;
                      const ex2 = pan.x + dc.extX2 * zoomLevel;
                      const ey2 = pan.y + dc.extY2 * zoomLevel;
                      const strokeCol = dc.error ? '#ef4444' : '#0284c7';
                      return (
                        <g key={`dcon-svg-${dc.id}`}>
                          <line
                            x1={ex1}
                            y1={ey1}
                            x2={sx1}
                            y2={sy1}
                            stroke={strokeCol}
                            strokeWidth="1"
                            strokeDasharray="2 2"
                            opacity="0.65"
                          />
                          <line
                            x1={ex2}
                            y1={ey2}
                            x2={sx2}
                            y2={sy2}
                            stroke={strokeCol}
                            strokeWidth="1"
                            strokeDasharray="2 2"
                            opacity="0.65"
                          />
                          <line x1={sx1} y1={sy1} x2={sx2} y2={sy2} stroke={strokeCol} strokeWidth="1.4" />
                          <circle cx={sx1} cy={sy1} r={2.5} fill={strokeCol} />
                          <circle cx={sx2} cy={sy2} r={2.5} fill={strokeCol} />
                        </g>
                      );
                    })}
                  </svg>

                  {/* Interactive DCON Pill Badges (Click to edit dimension/formula directly!) */}
                  {dimCallouts.map((dc) => {
                    const mx = pan.x + dc.midX * zoomLevel;
                    const my = pan.y + dc.midY * zoomLevel;
                    return (
                      <div
                        key={`dcon-pill-${dc.id}`}
                        style={{
                          left: `${mx}px`,
                          top: `${my}px`,
                          transform: 'translate(-50%, -50%)',
                        }}
                        onMouseDown={(e) => e.stopPropagation()}
                        className="absolute z-[25] pointer-events-auto flex items-center gap-1"
                      >
                        <button
                          type="button"
                          onMouseDown={(e) => e.stopPropagation()}
                          onClick={(e) => {
                            e.stopPropagation();
                            setEditingDim({
                              id: dc.id,
                              name: dc.name,
                              expr: dc.expression,
                              x: mx,
                              y: my,
                            });
                          }}
                          title={`Click to edit ${dc.name} (supports values & formulas like Length / 2)`}
                          className={`px-1.5 py-0.5 rounded text-[10px] font-mono font-semibold shadow-sm border flex items-center gap-1 cursor-pointer transition ${
                            dc.error
                              ? 'bg-red-600 text-white border-red-400'
                              : 'bg-sky-950/90 hover:bg-sky-800 text-sky-100 border-sky-400/70'
                          }`}
                        >
                          <span className="text-[9px] opacity-80">🔒</span>
                          <span>{dc.label}</span>
                        </button>
                      </div>
                    );
                  })}

                  {/* GCON Constraint Badges */}
                  {geomBadges.map((gb) => {
                    const bx = pan.x + gb.x * zoomLevel;
                    const by = pan.y + gb.y * zoomLevel;
                    return (
                      <div
                        key={`gcon-badge-${gb.id}`}
                        style={{
                          left: `${bx}px`,
                          top: `${by}px`,
                          transform: 'translate(-50%, -50%)',
                        }}
                        onMouseDown={(e) => e.stopPropagation()}
                        className="absolute z-[25] pointer-events-auto"
                      >
                        <button
                          type="button"
                          onMouseDown={(e) => e.stopPropagation()}
                          onClick={(e) => {
                            e.stopPropagation();
                            onOpenParametersManager?.();
                          }}
                          onContextMenu={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            onDeleteGeomConstraint?.(gb.id);
                          }}
                          title={`${gb.label} Constraint (Click to open Parameters Manager, Right-click to remove)`}
                          className="px-1 py-0.5 rounded bg-emerald-950/90 hover:bg-emerald-800 text-emerald-200 border border-emerald-400/70 text-[10px] font-mono font-bold shadow-sm cursor-pointer"
                        >
                          {gb.glyph}
                        </button>
                      </div>
                    );
                  })}

                  {/* Inline Dynamic Dimension Value/Formula Editor */}
                  {editingDim && (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        onEditDimConstraint?.(editingDim.id, editingDim.expr);
                        setEditingDim(null);
                      }}
                      style={{
                        left: `${editingDim.x}px`,
                        top: `${editingDim.y}px`,
                        transform: 'translate(-50%, -50%)',
                      }}
                      onMouseDown={(e) => e.stopPropagation()}
                      onClick={(e) => e.stopPropagation()}
                      className="absolute z-[35] pointer-events-auto flex items-center gap-1 bg-slate-900 border border-cyan-400 rounded px-2 py-1 shadow-xl text-white"
                    >
                      <span className="text-[10px] font-mono text-cyan-300 font-semibold">
                        {editingDim.name} =
                      </span>
                      <input
                        autoFocus
                        type="text"
                        value={editingDim.expr}
                        onChange={(e) => setEditingDim({ ...editingDim, expr: e.target.value })}
                        onKeyDown={(e) => {
                          if (e.key === 'Escape') setEditingDim(null);
                        }}
                        className="w-28 px-1.5 py-0.5 bg-slate-800 border border-slate-600 rounded text-[11px] font-mono text-white outline-none focus:border-cyan-400"
                      />
                      <button
                        type="submit"
                        className="px-1.5 py-0.5 bg-cyan-600 hover:bg-cyan-500 rounded text-[10px] font-semibold"
                      >
                        Apply
                      </button>
                      {onDeleteDimConstraint && (
                        <button
                          type="button"
                          onClick={() => {
                            onDeleteDimConstraint(editingDim.id);
                            setEditingDim(null);
                          }}
                          title="Remove constraint"
                          className="px-1 py-0.5 bg-red-600/80 hover:bg-red-500 rounded text-[10px]"
                        >
                          ✕
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setEditingDim(null)}
                        className="px-1 py-0.5 text-slate-400 hover:text-white text-[10px]"
                      >
                        Esc
                      </button>
                    </form>
                  )}
                </>
              );
            })()}

          {/* Temporary Transparency Percentage Adjustment Box Below Selected/Clicked Object */}
          {activeTool === 'transparency' && transparencyPopup && (() => {
            const br = transparencyPopup.target.getBoundingRect();
            const rawX = pan.x + (br.left + br.width / 2) * zoomLevel;
            const rawY = pan.y + (br.top + br.height) * zoomLevel + 12;
            const deskW = deskRef.current?.clientWidth || 900;
            const deskH = deskRef.current?.clientHeight || 650;
            const boxLeft = Math.max(130, Math.min(deskW - 130, rawX));
            const boxTop = Math.max(16, Math.min(deskH - 126, rawY));
            const pct = transparencyPopup.transparencyPct;
            const isDark = theme === 'dark';

            return (
              <div
                onMouseDown={(e) => e.stopPropagation()}
                onClick={(e) => e.stopPropagation()}
                onWheel={(e) => e.stopPropagation()}
                style={{
                  left: `${boxLeft}px`,
                  top: `${boxTop}px`,
                  transform: 'translateX(-50%)',
                }}
                className={`absolute z-35 w-[244px] rounded-md border shadow-2xl p-2.5 select-none pointer-events-auto ${
                  isDark
                    ? 'bg-[#2c2f36] border-[#525660] text-zinc-100'
                    : 'bg-white border-[#a8adb5] text-zinc-900'
                }`}
              >
                <div className="flex items-center justify-between gap-2 mb-2">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="inline-block w-2.5 h-2.5 rounded-xs border border-zinc-400 bg-gradient-to-br from-[#0078d7] to-transparent shrink-0" />
                    <span className="text-[11px] font-semibold truncate">
                      Transparency ({transparencyPopup.label})
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => commitAndCloseTransparencyPopup(false)}
                    title="Close box (keep transparency)"
                    className={`w-5 h-5 flex items-center justify-center rounded text-xs cursor-pointer ${
                      isDark ? 'hover:bg-zinc-700 text-zinc-300' : 'hover:bg-zinc-200 text-zinc-600'
                    }`}
                  >
                    ✕
                  </button>
                </div>

                <div className="flex items-center gap-2 mb-2">
                  <input
                    type="range"
                    min={0}
                    max={100}
                    step={1}
                    value={pct}
                    onChange={(e) => applyTransparencyPercentage(Number(e.target.value))}
                    className="flex-1 h-1.5 accent-[#0078d7] cursor-pointer"
                    title="Adjust Transparency Percentage (0% = Opaque, 100% = Invisible)"
                  />
                  <div className="flex items-center shrink-0">
                    <input
                      type="number"
                      min={0}
                      max={100}
                      step={1}
                      value={pct}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        if (!Number.isNaN(val)) applyTransparencyPercentage(val);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          commitAndCloseTransparencyPopup(true);
                        } else if (e.key === 'Escape') {
                          e.preventDefault();
                          cancelTransparencyPopup();
                        }
                      }}
                      className={`w-12 h-6 px-1 text-right text-[11px] font-mono border rounded-xs outline-none focus:border-[#0078d7] ${
                        isDark
                          ? 'bg-[#1f2126] border-[#4f545e] text-zinc-100'
                          : 'bg-white border-[#abadb3] text-zinc-900'
                      }`}
                    />
                    <span className="ml-0.5 text-[11px] font-mono opacity-80">%</span>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-1">
                  <div className="flex items-center gap-1">
                    {[0, 25, 50, 75, 90].map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => applyTransparencyPercentage(preset)}
                        className={`px-1.5 py-0.5 rounded-xs text-[10px] font-mono border cursor-pointer ${
                          pct === preset
                            ? 'bg-[#0078d7] text-white border-[#0078d7] font-semibold'
                            : isDark
                            ? 'bg-[#363a42] border-[#525660] text-zinc-200 hover:bg-[#434852]'
                            : 'bg-[#f4f4f6] border-[#c4c8ce] text-zinc-800 hover:bg-[#e5f1fb]'
                        }`}
                      >
                        {preset}%
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() => commitAndCloseTransparencyPopup(true)}
                    className="h-5 px-2 bg-[#0078d7] hover:bg-[#0063b1] text-white rounded-xs text-[10.5px] font-semibold cursor-pointer shrink-0"
                    title="Apply and return to Pick Tool (Enter)"
                  >
                    Done
                  </button>
                </div>
              </div>
            );
          })()}

          {/* Zoom Tool Marquee Selection Window Box */}
          {zoomMarquee && (() => {
            const mw = Math.max(1, zoomMarquee.x2 - zoomMarquee.x1);
            const mh = Math.max(1, zoomMarquee.y2 - zoomMarquee.y1);
            return (
              <svg className="absolute inset-0 w-full h-full pointer-events-none z-30 overflow-visible">
                <rect
                  x={zoomMarquee.x1}
                  y={zoomMarquee.y1}
                  width={mw}
                  height={mh}
                  fill="rgba(0, 120, 215, 0.12)"
                  stroke="#0078d7"
                  strokeWidth="1.25"
                  strokeDasharray="4 3"
                />
              </svg>
            );
          })()}

          {/* Manual / Freehand Lasso Selection Overlay (Transparent Grey with Dashed Outline) */}
          {lassoOverlay && (() => {
            const screenPts = lassoOverlay.points.map((p) => ({
              x: pan.x + p.x * zoomLevel,
              y: pan.y + p.y * zoomLevel,
            }));
            const cursorScreen = {
              x: pan.x + lassoOverlay.cursor.x * zoomLevel,
              y: pan.y + lassoOverlay.cursor.y * zoomLevel,
            };
            const previewPts =
              lassoOverlay.mode === 'poly' ? [...screenPts, cursorScreen] : screenPts;
            const outlineColor = theme === 'dark' ? '#d4d4d8' : '#52525b';
            const pointsAttr = previewPts.map((pt) => `${pt.x},${pt.y}`).join(' ');
            const startPt = screenPts[0];
            return (
              <svg className="absolute inset-0 w-full h-full pointer-events-none z-30 overflow-visible">
                {previewPts.length >= 3 && (
                  <polygon
                    points={pointsAttr}
                    fill="rgba(113, 113, 122, 0.18)"
                    stroke={outlineColor}
                    strokeWidth="1.5"
                    strokeDasharray="6 4"
                    strokeLinejoin="round"
                  />
                )}
                {previewPts.length === 2 && (
                  <line
                    x1={previewPts[0].x}
                    y1={previewPts[0].y}
                    x2={previewPts[1].x}
                    y2={previewPts[1].y}
                    stroke={outlineColor}
                    strokeWidth="1.5"
                    strokeDasharray="6 4"
                  />
                )}
                {lassoOverlay.mode === 'poly' &&
                  screenPts.map((pt, idx) => (
                    <circle
                      key={`lasso-v-${idx}`}
                      cx={pt.x}
                      cy={pt.y}
                      r={idx === 0 && lassoOverlay.closeSnap ? 5.5 : 3}
                      fill={idx === 0 && lassoOverlay.closeSnap ? '#a1a1aa' : '#ffffff'}
                      stroke={outlineColor}
                      strokeWidth="1.5"
                    />
                  ))}
                {lassoOverlay.mode === 'poly' && startPt && lassoOverlay.points.length >= 3 && (
                  <circle
                    cx={startPt.x}
                    cy={startPt.y}
                    r={lassoOverlay.closeSnap ? 8 : 5}
                    fill="none"
                    stroke={outlineColor}
                    strokeWidth="1"
                    strokeDasharray="2 2"
                    opacity={lassoOverlay.closeSnap ? 0.95 : 0.45}
                  />
                )}
              </svg>
            );
          })()}

          {/* Interactive Import Placement Window Preview */}
          {importMarquee && pendingImport && (() => {
            const fx = pan.x + importMarquee.fitX * zoomLevel;
            const fy = pan.y + importMarquee.fitY * zoomLevel;
            const fw = Math.max(1, importMarquee.fitW * zoomLevel);
            const fh = Math.max(1, importMarquee.fitH * zoomLevel);
            return (
              <svg className="absolute inset-0 w-full h-full pointer-events-none z-30 overflow-visible">
                <rect
                  x={fx}
                  y={fy}
                  width={fw}
                  height={fh}
                  fill="rgba(0, 120, 215, 0.14)"
                  stroke="#0078d7"
                  strokeWidth="1.5"
                  strokeDasharray="5 3"
                />
                {/* Crosshair diagonals inside proportional placement window */}
                <line x1={fx} y1={fy} x2={fx + fw} y2={fy + fh} stroke="rgba(0, 120, 215, 0.35)" strokeWidth="1" />
                <line x1={fx + fw} y1={fy} x2={fx} y2={fy + fh} stroke="rgba(0, 120, 215, 0.35)" strokeWidth="1" />
              </svg>
            );
          })()}

          {/* Collaborative Remote Cursors Overlay */}
          {collaborators
            .filter((user) => user.id !== currentUser.id && user.cursor)
            .map((user) => {
              const screenX = pan.x + (user.cursor?.x || 0) * zoomLevel;
              const screenY = pan.y + (user.cursor?.y || 0) * zoomLevel;

              return (
                <div
                  key={user.id}
                  className="absolute pointer-events-none z-30 transition-transform duration-75 ease-out"
                  style={{
                    transform: `translate(${screenX}px, ${screenY}px)`,
                  }}
                >
                  {/* Cursor Arrow */}
                  <svg className="w-5 h-5 -rotate-45 drop-shadow" viewBox="0 0 24 24" fill={user.color}>
                    <path d="M3 3l7 18 3-7 7-3L3 3z" stroke="#000" strokeWidth="1.5" />
                  </svg>
                  {/* Designer Badge */}
                  <div
                    style={{ backgroundColor: user.color }}
                    className="ml-3 -mt-1 px-1.5 py-0.5 rounded text-[10px] font-semibold text-white shadow whitespace-nowrap"
                  >
                    {user.name}
                  </div>
                </div>
              );
            })}

          {/* Workspace Horizontal & Vertical Scrollbars */}
          {showScrollbars && (
            <>
              {/* Vertical Scrollbar */}
              <div
                className={`absolute top-0 right-0 bottom-3.5 w-3.5 z-30 border-l flex flex-col items-center justify-center ${
                  theme === 'dark' ? 'bg-[#46494f] border-[#646870]' : 'bg-[#e4e5e8] border-[#c5c8cf]'
                }`}
              >
                <input
                  type="range"
                  min={-600}
                  max={400}
                  value={pan.y}
                  onChange={(e) => setPan((prev) => ({ ...prev, y: Number(e.target.value) }))}
                  onMouseUp={(e) => e.currentTarget.blur()}
                  onPointerUp={(e) => e.currentTarget.blur()}
                  title="Vertical Workspace Scroll"
                  className="w-28 h-2 accent-zinc-500 cursor-pointer -rotate-90 opacity-75 hover:opacity-100"
                />
              </div>

              {/* Horizontal Scrollbar */}
              <div
                className={`absolute left-0 right-3.5 bottom-0 h-3.5 z-30 border-t flex items-center justify-center px-2 ${
                  theme === 'dark' ? 'bg-[#46494f] border-[#646870]' : 'bg-[#e4e5e8] border-[#c5c8cf]'
                }`}
              >
                <input
                  type="range"
                  min={-800}
                  max={600}
                  value={pan.x}
                  onChange={(e) => setPan((prev) => ({ ...prev, x: Number(e.target.value) }))}
                  onMouseUp={(e) => e.currentTarget.blur()}
                  onPointerUp={(e) => e.currentTarget.blur()}
                  title="Horizontal Workspace Scroll"
                  className="w-full max-w-md h-1.5 accent-zinc-500 cursor-pointer opacity-75 hover:opacity-100"
                />
              </div>
            </>
          )}

          {/* NuraDraw Bottom-Right Document Navigator Corner Button & Minimap Popup */}
          {showDocNavigator && (
            <div className="absolute right-0 bottom-0 z-40">
              {docNavOpen && (
                <div
                  className={`absolute right-4 bottom-4 w-44 rounded border shadow-2xl p-2 ${
                    theme === 'dark'
                      ? 'bg-[#4e5157] border-[#6a6e77] text-zinc-100'
                      : 'bg-[#f4f4f6] border-[#9a9ea4] text-zinc-900'
                  }`}
                >
                  <div className="flex items-center justify-between text-[10px] font-semibold mb-1.5">
                    <span>Document Navigator</span>
                    <button onClick={() => setDocNavOpen(false)} className="px-1 hover:text-red-500">✕</button>
                  </div>
                  <div
                    onClick={(e) => {
                      const rect = e.currentTarget.getBoundingClientRect();
                      const rx = (e.clientX - rect.left) / rect.width;
                      const ry = (e.clientY - rect.top) / rect.height;
                      const deskW = deskRef.current?.clientWidth || 800;
                      const deskH = deskRef.current?.clientHeight || 600;
                      setPan({
                        x: Math.round(deskW / 2 - rx * pageConfig.width * zoomLevel),
                        y: Math.round(deskH / 2 - ry * pageConfig.height * zoomLevel),
                      });
                    }}
                    className="relative w-full h-32 bg-white border border-zinc-400 cursor-crosshair overflow-hidden flex items-center justify-center"
                    title="Click anywhere to pan viewport"
                  >
                    {docNavPreviewUrl ? (
                      <img src={docNavPreviewUrl} alt="Navigator" className="w-full h-full object-contain pointer-events-none" />
                    ) : (
                      <span className="text-[10px] text-zinc-400">{pageConfig.preset}</span>
                    )}
                  </div>
                  <div className="mt-1.5 flex items-center justify-between text-[10px]">
                    <button
                      onClick={() => {
                        setPan({ x: 60, y: 40 });
                        onZoomChange(0.85);
                      }}
                      className="px-2 py-0.5 bg-[#0078d7] text-white rounded hover:bg-[#0063b1]"
                    >
                      Center Page
                    </button>
                    <span className="font-mono">{Math.round(zoomLevel * 100)}%</span>
                  </div>
                </div>
              )}
              <button
                onClick={() => {
                  if (!docNavOpen && fabricRef.current) {
                    try {
                      setDocNavPreviewUrl(
                        fabricRef.current.toDataURL({
                          format: 'png',
                          multiplier: 0.25,
                          left: 0,
                          top: 0,
                          width: pageConfig.width,
                          height: pageConfig.height,
                        })
                      );
                    } catch {}
                  }
                  setDocNavOpen((prev) => !prev);
                }}
                title="Document Navigator"
                className={`w-3.5 h-3.5 flex items-center justify-center border-t border-l text-[9px] font-bold ${
                  theme === 'dark'
                    ? 'bg-[#4d5056] border-[#6a6e77] text-sky-300 hover:bg-[#5c6068]'
                    : 'bg-[#d8dade] border-[#b5b8bd] text-zinc-700 hover:bg-[#c5c8cf]'
                }`}
              >
                ✛
              </button>
            </div>
          )}
        </div>
      </div>

      {/* NuraDraw Authentic Right-Click Context Menu */}
      {contextMenuPos && (
        <NuraContextMenu
          x={contextMenuPos.x}
          y={contextMenuPos.y}
          selectedObject={fabricRef.current?.getActiveObject() || null}
          canvas={fabricRef.current}
          theme={theme}
          onClose={() => setContextMenuPos(null)}
          onUndo={onUndo}
          onRedo={onRedo}
          onRepeat={onRepeat}
          canUndo={canUndo}
          canRedo={canRedo}
          canRepeat={canRepeat}
          repeatLabel={repeatLabel}
          canPaste={canPaste}
          onCut={onCut}
          onCopy={onCopy}
          onPaste={onPaste}
          onDelete={onDelete}
          onDuplicate={onDuplicate}
          onBringForward={onBringForward}
          onSendBackward={onSendBackward}
          onBringToFront={onBringToFront}
          onSendToBack={onSendToBack}
          onPowerClipPlace={onPowerClipPlace}
          onPowerClipEdit={() => {
            const active = fabricRef.current?.getActiveObject();
            if (active && onPowerClipEdit) onPowerClipEdit(active);
          }}
          onPowerClipFinish={onPowerClipFinish}
          onPowerClipExtract={onPowerClipExtract}
          isPowerClipEditing={isPowerClipEditing}
          onGroup={onGroup}
          onUngroup={onUngroup}
          onUngroupAll={onUngroupAll}
          onEnterGroupEdit={(target) => {
            const active = target || fabricRef.current?.getActiveObject();
            if (active && onGroupEditEnter) onGroupEditEnter(active);
          }}
          onExitGroupEdit={onGroupEditFinish}
          isGroupEditing={isGroupEditing}
          onConvertToCurves={onConvertToCurves}
          onBringIntoFocus={onBringIntoFocus}
          onBreakApart={onBreakApart}
          onShapeOperation={onShapeOperation}
          onToggleHide={onToggleHide}
          onToggleLock={onToggleLock}
          onOpenProperties={onOpenProperties}
          onOpenPageSetup={onOpenPageSetup}
          onAlignToPixelGrid={onAlignToPixelGrid}
          onCreateSymmetry={onCreateSymmetry}
          onEditSymmetry={() => {
            const active = fabricRef.current?.getActiveObject();
            if (onEditSymmetry) onEditSymmetry(active);
          }}
          onFinishSymmetry={onFinishSymmetry}
          onRemoveSymmetry={onRemoveSymmetry}
          onBreakSymmetryLink={onBreakSymmetryLink}
          isSymmetryEditing={!!symmetryEditingConfig}
          onCreateSymbol={onCreateSymbol}
          onAddTo3DTray={onAddTo3DTray}
        />
      )}
    </div>
  );
};
