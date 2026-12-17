import * as fabric from 'fabric';
import { PageConfig, SnapConfig, SnapGuideline, SnapMarker } from '../types';
import {
  collectCandidateOsnapPoints,
  findAxisAlignedOsnapTarget,
  findNearestOsnapPoint,
  isOrthoActive,
  PolarGuide,
  projectPointWithOrthoAndOsnap,
} from './snappingEngine';

export interface EndpointControlCallbacks {
  getSnapConfig?: () => SnapConfig | null | undefined;
  getPageConfig?: () => PageConfig;
  getZoomLevel?: () => number;
  getShiftKey?: () => boolean;
  onEndpointDrag?: (info: {
    target: fabric.FabricObject;
    point: { x: number; y: number };
    anchor: { x: number; y: number };
    polarGuide: PolarGuide | null;
    snapMarkers: SnapMarker[];
    snapLines?: SnapGuideline[];
    hudText: string;
  }) => void;
  onEndpointDragEnd?: (target: fabric.FabricObject) => void;
}

let fallbackCallbacks: EndpointControlCallbacks | undefined;

const ENDPOINT_ATTACHED_FLAG = '__hasLineEndpointControls';
const DEFAULT_CONTROLS_BACKUP = '__origControlsBeforeLineGrips';
const ORIG_HAS_BORDERS_BACKUP = '__origHasBordersBeforeGrips';
const ROTATION_ARC_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none"><path d="M16.5 6.2A7 7 0 0 0 6.2 16.5" stroke="#ffffff" stroke-width="3.6" stroke-linecap="round"/><path d="M16.5 6.2A7 7 0 0 0 6.2 16.5" stroke="#0f172a" stroke-width="1.8" stroke-linecap="round"/><polygon points="18.5,8.2 17.8,3.2 13.8,6.5" fill="#0f172a" stroke="#ffffff" stroke-width="1"/><polygon points="8.2,18.5 3.2,17.8 6.5,13.8" fill="#0f172a" stroke="#ffffff" stroke-width="1"/></svg>`;
const ROTATION_ARC_CURSOR = `url("data:image/svg+xml;utf8,${encodeURIComponent(ROTATION_ARC_SVG)}") 12 12, grab`;

const rotateWithShiftSnap: fabric.TransformActionHandler<any> = (eventData, transform, x, y) => {
  const target = transform?.target as any;
  const shiftHeld = Boolean((eventData as MouseEvent | undefined)?.shiftKey);
  const prevSnapAngle = target ? target.snapAngle : undefined;
  const prevSnapThreshold = target ? target.snapThreshold : undefined;
  if (target) {
    if (shiftHeld) {
      target.snapAngle = 15;
      target.snapThreshold = 7.5;
    } else if (!prevSnapAngle) {
      target.snapAngle = 0;
    }
  }
  const res = fabric.controlsUtils.rotationWithSnapping(eventData, transform, x, y);
  if (target && shiftHeld) {
    target.snapAngle = prevSnapAngle;
    target.snapThreshold = prevSnapThreshold;
  }
  return res;
};

function rotationArcCursorStyleHandler(
  eventData: any,
  control: fabric.Control,
  fabricObject: any
): string {
  if (fabricObject?.lockRotation) {
    return 'not-allowed';
  }
  return ROTATION_ARC_CURSOR;
}

function drawRotationArcIcon(
  ctx: CanvasRenderingContext2D,
  left: number,
  top: number,
  fabricObject: any,
  fallbackCornerDeg = -45
) {
  let radialAngle = (fallbackCornerDeg * Math.PI) / 180;
  try {
    const center = fabricObject.getCenterPoint();
    const vpt = fabricObject.getViewportTransform();
    const centerScreen = fabric.util.transformPoint(center, vpt);
    const dx = left - centerScreen.x;
    const dy = top - centerScreen.y;
    if (Math.hypot(dx, dy) > 1.5) {
      radialAngle = Math.atan2(dy, dx);
    } else if (typeof fabricObject.getTotalAngle === 'function') {
      radialAngle = ((fallbackCornerDeg + fabricObject.getTotalAngle()) * Math.PI) / 180;
    }
  } catch {
    // keep fallback
  }

  ctx.save();
  ctx.translate(left, top);
  ctx.rotate(radialAngle);

  const cx = -8.5;
  const cy = 0;
  const r = 10.5;
  const startA = -0.82;
  const endA = 0.82;

  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 3.8;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(cx, cy, r, startA, endA);
  ctx.stroke();

  ctx.strokeStyle = '#0078d7';
  ctx.lineWidth = 1.9;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(cx, cy, r, startA, endA);
  ctx.stroke();

  const drawArrowHead = (theta: number, dir: 1 | -1) => {
    const tipX = cx + r * Math.cos(theta);
    const tipY = cy + r * Math.sin(theta);
    const tangentAngle = Math.atan2(dir * Math.cos(theta), dir * -Math.sin(theta));
    ctx.save();
    ctx.translate(tipX, tipY);
    ctx.rotate(tangentAngle);
    ctx.beginPath();
    ctx.moveTo(4.2, 0);
    ctx.lineTo(-2.6, -3.1);
    ctx.lineTo(-1.4, 0);
    ctx.lineTo(-2.6, 3.1);
    ctx.closePath();
    ctx.fillStyle = '#0078d7';
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.4;
    ctx.lineJoin = 'round';
    ctx.stroke();
    ctx.fill();
    ctx.restore();
  };

  drawArrowHead(startA, -1);
  drawArrowHead(endA, 1);
  ctx.restore();
}

function drawSkewArrowIcon(
  ctx: CanvasRenderingContext2D,
  left: number,
  top: number,
  fabricObject: any,
  axis: 'x' | 'y'
) {
  const objDeg = typeof fabricObject.getTotalAngle === 'function' ? fabricObject.getTotalAngle() : fabricObject.angle || 0;
  const angleRad = ((objDeg + (axis === 'y' ? 90 : 0)) * Math.PI) / 180;
  ctx.save();
  ctx.translate(left, top);
  ctx.rotate(angleRad);

  const drawDoubleArrow = () => {
    ctx.beginPath();
    ctx.moveTo(-7.5, 0);
    ctx.lineTo(-3.5, -3.2);
    ctx.lineTo(-3.5, -1.2);
    ctx.lineTo(3.5, -1.2);
    ctx.lineTo(3.5, -3.2);
    ctx.lineTo(7.5, 0);
    ctx.lineTo(3.5, 3.2);
    ctx.lineTo(3.5, 1.2);
    ctx.lineTo(-3.5, 1.2);
    ctx.lineTo(-3.5, 3.2);
    ctx.closePath();
  };

  drawDoubleArrow();
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 2.6;
  ctx.lineJoin = 'round';
  ctx.stroke();
  ctx.fillStyle = '#0078d7';
  ctx.fill();
  ctx.restore();
}

function drawPivotIndicator(ctx: CanvasRenderingContext2D, left: number, top: number) {
  ctx.save();
  ctx.translate(left, top);

  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 3.2;
  ctx.beginPath();
  ctx.arc(0, 0, 5.2, 0, Math.PI * 2);
  ctx.moveTo(-8, 0);
  ctx.lineTo(8, 0);
  ctx.moveTo(0, -8);
  ctx.lineTo(0, 8);
  ctx.stroke();

  ctx.strokeStyle = '#0078d7';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(0, 0, 5.2, 0, Math.PI * 2);
  ctx.moveTo(-8, 0);
  ctx.lineTo(8, 0);
  ctx.moveTo(0, -8);
  ctx.lineTo(0, 8);
  ctx.stroke();

  ctx.fillStyle = '#0078d7';
  ctx.beginPath();
  ctx.arc(0, 0, 1.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function createPivotIndicatorControl(): fabric.Control {
  return new fabric.Control({
    x: 0,
    y: 0,
    sizeX: 0,
    sizeY: 0,
    touchSizeX: 0,
    touchSizeY: 0,
    cursorStyle: 'move',
    shouldActivate: () => false,
    render: (ctx, left, top) => drawPivotIndicator(ctx, left, top),
  });
}

function createCornerRotationArcControl(
  x: number,
  y: number,
  fallbackDeg: number
): fabric.Control {
  return new fabric.Control({
    x,
    y,
    sizeX: 18,
    sizeY: 18,
    touchSizeX: 24,
    touchSizeY: 24,
    actionName: 'rotate',
    cursorStyle: ROTATION_ARC_CURSOR,
    cursorStyleHandler: rotationArcCursorStyleHandler,
    actionHandler: rotateWithShiftSnap,
    render: (ctx, left, top, _styleOverride, fabricObject) =>
      drawRotationArcIcon(ctx, left, top, fabricObject, fallbackDeg),
  });
}

function createSkewControl(x: number, y: number, axis: 'x' | 'y'): fabric.Control {
  return new fabric.Control({
    x,
    y,
    sizeX: 14,
    sizeY: 14,
    touchSizeX: 20,
    touchSizeY: 20,
    actionName: axis === 'x' ? 'skewX' : 'skewY',
    cursorStyleHandler: fabric.controlsUtils.skewCursorStyleHandler,
    actionHandler:
      axis === 'x'
        ? fabric.controlsUtils.skewHandlerX
        : fabric.controlsUtils.skewHandlerY,
    render: (ctx, left, top, _styleOverride, fabricObject) =>
      drawSkewArrowIcon(ctx, left, top, fabricObject, axis),
  });
}

function createStandardRotationModeControls(): Record<string, fabric.Control> {
  return {
    tl: createCornerRotationArcControl(-0.5, -0.5, -135),
    tr: createCornerRotationArcControl(0.5, -0.5, -45),
    bl: createCornerRotationArcControl(-0.5, 0.5, 135),
    br: createCornerRotationArcControl(0.5, 0.5, 45),
    mt: createSkewControl(0, -0.5, 'x'),
    mb: createSkewControl(0, 0.5, 'x'),
    ml: createSkewControl(-0.5, 0, 'y'),
    mr: createSkewControl(0.5, 0, 'y'),
    pivot: createPivotIndicatorControl(),
  };
}

const GRIP_HIT_SIZE = 16;
const GRIP_TOUCH_SIZE = 24;

interface AnalyzedPathNode {
  cmdIndex: number;
  pairedCmdIndex?: number;
  isEndpoint: boolean;
}

interface AnalyzedPathData {
  nodes: AnalyzedPathNode[];
  isClosed: boolean;
}

function getPathCmdEndpoint(cmd: any[]): { x: number; y: number } | null {
  if (!Array.isArray(cmd) || cmd.length === 0) return null;
  const op = String(cmd[0] || '').toUpperCase();
  if ((op === 'M' || op === 'L') && cmd.length >= 3) {
    return { x: Number(cmd[1]), y: Number(cmd[2]) };
  }
  if (op === 'Q' && cmd.length >= 5) {
    return { x: Number(cmd[3]), y: Number(cmd[4]) };
  }
  if (op === 'C' && cmd.length >= 7) {
    return { x: Number(cmd[5]), y: Number(cmd[6]) };
  }
  return null;
}

function translatePathCmdEndpointAndInHandle(cmd: any[], newX: number, newY: number) {
  const cur = getPathCmdEndpoint(cmd);
  if (!cur) return;
  const dx = newX - cur.x;
  const dy = newY - cur.y;
  const op = String(cmd[0] || '').toUpperCase();
  if (op === 'M' || op === 'L') {
    cmd[1] = newX;
    cmd[2] = newY;
  } else if (op === 'Q') {
    cmd[1] = Number(cmd[1]) + dx * 0.5;
    cmd[2] = Number(cmd[2]) + dy * 0.5;
    cmd[3] = newX;
    cmd[4] = newY;
  } else if (op === 'C') {
    cmd[3] = Number(cmd[3]) + dx;
    cmd[4] = Number(cmd[4]) + dy;
    cmd[5] = newX;
    cmd[6] = newY;
  }
}

function translatePathCmdOutHandle(cmd: any[], dx: number, dy: number) {
  if (!Array.isArray(cmd) || cmd.length === 0) return;
  const op = String(cmd[0] || '').toUpperCase();
  if (op === 'C' && cmd.length >= 7) {
    cmd[1] = Number(cmd[1]) + dx;
    cmd[2] = Number(cmd[2]) + dy;
  } else if (op === 'Q' && cmd.length >= 5) {
    cmd[1] = Number(cmd[1]) + dx * 0.5;
    cmd[2] = Number(cmd[2]) + dy * 0.5;
  }
}

function ensureExplicitPathCommands(pathObj: fabric.Path) {
  const cmds = pathObj.path as any[][] | undefined;
  if (!Array.isArray(cmds) || cmds.length === 0) return;

  let needsFix = false;
  for (const c of cmds) {
    const rawOp = String(c?.[0] || '');
    const upperOp = rawOp.toUpperCase();
    if (upperOp === 'H' || upperOp === 'V' || rawOp !== upperOp) {
      needsFix = true;
      break;
    }
  }
  if (!needsFix) return;

  let curX = 0;
  let curY = 0;
  let startX = 0;
  let startY = 0;
  const out: any[][] = [];

  for (const cmd of cmds) {
    const rawOp = String(cmd[0] || '');
    const op = rawOp.toUpperCase();
    const isRel = rawOp !== op;

    if (op === 'M') {
      curX = (isRel ? curX : 0) + Number(cmd[1] || 0);
      curY = (isRel ? curY : 0) + Number(cmd[2] || 0);
      startX = curX;
      startY = curY;
      out.push(['M', curX, curY]);
    } else if (op === 'L') {
      curX = (isRel ? curX : 0) + Number(cmd[1] || 0);
      curY = (isRel ? curY : 0) + Number(cmd[2] || 0);
      out.push(['L', curX, curY]);
    } else if (op === 'H') {
      curX = (isRel ? curX : 0) + Number(cmd[1] || 0);
      out.push(['L', curX, curY]);
    } else if (op === 'V') {
      curY = (isRel ? curY : 0) + Number(cmd[1] || 0);
      out.push(['L', curX, curY]);
    } else if (op === 'Q') {
      const qx = (isRel ? curX : 0) + Number(cmd[1] || 0);
      const qy = (isRel ? curY : 0) + Number(cmd[2] || 0);
      const x = (isRel ? curX : 0) + Number(cmd[3] || 0);
      const y = (isRel ? curY : 0) + Number(cmd[4] || 0);
      curX = x;
      curY = y;
      out.push(['Q', qx, qy, x, y]);
    } else if (op === 'C') {
      const c1x = (isRel ? curX : 0) + Number(cmd[1] || 0);
      const c1y = (isRel ? curY : 0) + Number(cmd[2] || 0);
      const c2x = (isRel ? curX : 0) + Number(cmd[3] || 0);
      const c2y = (isRel ? curY : 0) + Number(cmd[4] || 0);
      const x = (isRel ? curX : 0) + Number(cmd[5] || 0);
      const y = (isRel ? curY : 0) + Number(cmd[6] || 0);
      curX = x;
      curY = y;
      out.push(['C', c1x, c1y, c2x, c2y, x, y]);
    } else if (op === 'Z') {
      curX = startX;
      curY = startY;
      out.push(['Z']);
    } else {
      out.push([...cmd]);
    }
  }

  pathObj.path = out as any;
}

function analyzePathForVertexControls(pathObj: fabric.Path): AnalyzedPathData | null {
  ensureExplicitPathCommands(pathObj);
  const cmds = pathObj.path as any[][] | undefined;
  if (!Array.isArray(cmds) || cmds.length < 2) return null;

  let mCount = 0;
  let hasZ = false;
  const rawIndices: number[] = [];

  for (let i = 0; i < cmds.length; i++) {
    const op = String(cmds[i]?.[0] || '').toUpperCase();
    if (op === 'M') {
      mCount++;
      rawIndices.push(i);
    } else if (op === 'L' || op === 'C' || op === 'Q') {
      rawIndices.push(i);
    } else if (op === 'Z') {
      hasZ = true;
    } else {
      return null;
    }
  }

  if (mCount !== 1 || rawIndices.length < 2) return null;

  const firstPt = getPathCmdEndpoint(cmds[rawIndices[0]]);
  const lastIdx = rawIndices[rawIndices.length - 1];
  const lastPt = getPathCmdEndpoint(cmds[lastIdx]);
  if (!firstPt || !lastPt) return null;

  const endsMatch =
    rawIndices.length >= 3 && Math.hypot(lastPt.x - firstPt.x, lastPt.y - firstPt.y) < 0.75;
  const isClosed = hasZ || endsMatch;

  const nodes: AnalyzedPathNode[] = [];
  for (let k = 0; k < rawIndices.length; k++) {
    if (endsMatch && k === rawIndices.length - 1) continue;
    const cmdIndex = rawIndices[k];
    const pairedCmdIndex = endsMatch && k === 0 ? lastIdx : undefined;
    const isEndpoint = !isClosed && (k === 0 || k === rawIndices.length - 1);
    nodes.push({ cmdIndex, pairedCmdIndex, isEndpoint });
  }

  if (nodes.length < 2 || nodes.length > 64) return null;
  return { nodes, isClosed };
}

function safeInvertOwnMatrix(obj: fabric.FabricObject): fabric.TMat2D | null {
  let own = obj.calcOwnMatrix();
  let det = own[0] * own[3] - own[1] * own[2];
  if (!Number.isFinite(det) || Math.abs(det) < 1e-8) {
    const sx = Math.abs(obj.scaleX || 0) < 1e-4 ? ((obj.scaleX || 1) < 0 ? -1 : 1) : obj.scaleX || 1;
    const sy = Math.abs(obj.scaleY || 0) < 1e-4 ? ((obj.scaleY || 1) < 0 ? -1 : 1) : obj.scaleY || 1;
    obj.set({ scaleX: sx, scaleY: sy });
    own = obj.calcOwnMatrix();
    det = own[0] * own[3] - own[1] * own[2];
    if (!Number.isFinite(det) || Math.abs(det) < 1e-8) return null;
  }
  return fabric.util.invertTransform(own);
}

export function isTwoPointStraightPath(obj: fabric.FabricObject | null | undefined): obj is fabric.Path {
  if (!obj || obj.type !== 'path') return false;
  if (
    (obj as any).isDimension ||
    (obj as any).isGuideline ||
    (obj as any).excludeFromExport ||
    (obj as any).isTextOnPath
  ) {
    return false;
  }
  const cmds = (obj as fabric.Path).path as any[][] | undefined;
  if (!Array.isArray(cmds) || cmds.length !== 2) return false;
  const op0 = String(cmds[0]?.[0] || '').toUpperCase();
  const op1 = String(cmds[1]?.[0] || '').toUpperCase();
  return op0 === 'M' && op1 === 'L';
}

export function isConnectorGroup(obj: fabric.FabricObject | null | undefined): obj is fabric.Group {
  if (!obj || obj.type !== 'group') return false;
  if ((obj as any).isDimension || (obj as any).isGuideline || (obj as any).excludeFromExport) return false;
  return Boolean((obj as any).isConnector);
}

export function isEditableEndpointLine(obj: fabric.FabricObject | null | undefined): boolean {
  if (!obj) return false;
  if (
    (obj as any).isDimension ||
    (obj as any).isGuideline ||
    (obj as any).excludeFromExport ||
    (obj as any).isTextOnPath
  ) {
    return false;
  }
  if (obj.type === 'line') return true;
  if (isConnectorGroup(obj)) return true;
  if (obj.type === 'polyline' || obj.type === 'polygon') return true;
  if (obj.type === 'path') {
    return analyzePathForVertexControls(obj as fabric.Path) !== null;
  }
  return false;
}

function renderEndpointGrip(
  ctx: CanvasRenderingContext2D,
  left: number,
  top: number,
  _styleOverride: any,
  fabricObject: any,
  isPrimary = true
) {
  const size = isPrimary ? 9 : 8;
  const half = size / 2;
  ctx.save();
  ctx.translate(left, top);
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = (fabricObject as any).borderColor || '#0078d7';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.rect(-half, -half, size, size);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#0078d7';
  ctx.beginPath();
  ctx.arc(0, 0, isPrimary ? 1.8 : 1.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function resolveDraggedPointWithSnap(
  anchor: { x: number; y: number },
  rawPt: { x: number; y: number },
  target: fabric.FabricObject,
  eventData: any,
  callbacks?: EndpointControlCallbacks
): {
  point: { x: number; y: number };
  polarGuide: PolarGuide | null;
  snapMarkers: SnapMarker[];
  snapLines: SnapGuideline[];
} {
  const effectiveCallbacks = callbacks ?? fallbackCallbacks;
  const snapCfg = effectiveCallbacks?.getSnapConfig?.();
  const canvas = target.canvas;
  const zoom = effectiveCallbacks?.getZoomLevel?.() || 1;
  const pageCfg = effectiveCallbacks?.getPageConfig?.();
  const shiftKey = Boolean(eventData?.shiftKey || effectiveCallbacks?.getShiftKey?.());
  const orthoActive = isOrthoActive(snapCfg, shiftKey);

  let osnapPt: { x: number; y: number } | null = null;
  const markers: SnapMarker[] = [];
  const snapLines: SnapGuideline[] = [];

  if (snapCfg?.enabled && canvas && pageCfg) {
    const osnap = findNearestOsnapPoint(
      rawPt.x,
      rawPt.y,
      canvas.getObjects(),
      target,
      pageCfg,
      snapCfg,
      zoom,
      anchor
    );
    if (osnap) {
      osnapPt = { x: osnap.x, y: osnap.y };
      markers.push({
        id: `line-ep-osnap-${osnap.type}-${Math.round(osnap.x)}-${Math.round(osnap.y)}`,
        x: osnap.x,
        y: osnap.y,
        type: osnap.type,
        label: osnap.label,
      });
      snapLines.push(
        {
          id: `line-ep-v-${Math.round(osnap.x)}`,
          type: 'vertical',
          pos: osnap.x,
          label: osnap.label,
          source: osnap.source,
        },
        {
          id: `line-ep-h-${Math.round(osnap.y)}`,
          type: 'horizontal',
          pos: osnap.y,
          label: osnap.label,
          source: osnap.source,
        }
      );
    }
  }

  // Only enforce strict 90° when Ortho (F8) or Shift is active; otherwise allow full 360° free stretching
  if (orthoActive) {
    const res = projectPointWithOrthoAndOsnap(anchor, rawPt, osnapPt, true, false, zoom);
    if (!osnapPt && res.polarGuide && snapCfg?.enabled && canvas && pageCfg) {
      const isHoriz = Math.abs(res.polarGuide.angleDeg) === 0 || Math.abs(res.polarGuide.angleDeg) === 180;
      const threshold = Math.min(120, Math.max(2.5, (snapCfg.snapThreshold || 14) / zoom));
      const candidates = collectCandidateOsnapPoints(canvas.getObjects(), target, pageCfg, snapCfg);
      const axisMatch = findAxisAlignedOsnapTarget(
        isHoriz ? res.point.x : res.point.y,
        isHoriz ? 'x' : 'y',
        candidates,
        threshold,
        zoom
      );
      if (axisMatch) {
        const snappedPt = isHoriz
          ? { x: axisMatch.x, y: anchor.y }
          : { x: anchor.x, y: axisMatch.y };
        markers.push({
          id: `line-ep-axis-${axisMatch.type}-${Math.round(axisMatch.x)}-${Math.round(axisMatch.y)}`,
          x: axisMatch.x,
          y: axisMatch.y,
          type: axisMatch.type,
          label: axisMatch.label,
        });
        snapLines.push({
          id: `line-ep-axis-line-${isHoriz ? 'v' : 'h'}-${Math.round(isHoriz ? axisMatch.x : axisMatch.y)}`,
          type: isHoriz ? 'vertical' : 'horizontal',
          pos: isHoriz ? axisMatch.x : axisMatch.y,
          label: axisMatch.label,
          source: axisMatch.source,
        });
        return {
          point: snappedPt,
          polarGuide: { ...res.polarGuide, point: snappedPt },
          snapMarkers: markers,
          snapLines,
        };
      }
    }
    return {
      point: res.point,
      polarGuide: res.polarGuide,
      snapMarkers: markers,
      snapLines,
    };
  }

  if (osnapPt) {
    return {
      point: osnapPt,
      polarGuide: null,
      snapMarkers: markers,
      snapLines,
    };
  }

  return {
    point: rawPt,
    polarGuide: null,
    snapMarkers: markers,
    snapLines,
  };
}

function formatLineHud(anchor: { x: number; y: number }, pt: { x: number; y: number }, isOrtho: boolean): string {
  const len = Math.round(Math.hypot(pt.x - anchor.x, pt.y - anchor.y) * 10) / 10;
  let deg = Math.round(((Math.atan2(pt.y - anchor.y, pt.x - anchor.x) * 180) / Math.PI) * 10) / 10;
  if (deg < 0) deg += 360;
  return `L: ${len} px  ∠ ${deg}°${isOrtho ? '  ORTHO' : ''}`;
}

function createLineEndpointControl(
  endpoint: 'p1' | 'p2',
  callbacks?: EndpointControlCallbacks
): fabric.Control {
  return new fabric.Control({
    x: 0,
    y: 0,
    sizeX: GRIP_HIT_SIZE,
    sizeY: GRIP_HIT_SIZE,
    touchSizeX: GRIP_TOUCH_SIZE,
    touchSizeY: GRIP_TOUCH_SIZE,
    cursorStyle: 'crosshair',
    actionName: 'modifyLineEndpoint',
    positionHandler: (_dim, _finalMatrix, fabricObject) => {
      const line = fabricObject as fabric.Line;
      const pts = line.calcLinePoints();
      const lx = endpoint === 'p1' ? pts.x1 : pts.x2;
      const ly = endpoint === 'p1' ? pts.y1 : pts.y2;
      const mat = fabric.util.multiplyTransformMatrices(
        line.getViewportTransform(),
        line.calcTransformMatrix()
      );
      return fabric.util.transformPoint(new fabric.Point(lx, ly), mat);
    },
    actionHandler: (eventData, transform, x, y) => {
      const line = transform.target as fabric.Line;
      const tAny = transform as any;
      if (!tAny.__lineAnchorPt) {
        const pts = line.calcLinePoints();
        const otherX = endpoint === 'p1' ? pts.x2 : pts.x1;
        const otherY = endpoint === 'p1' ? pts.y2 : pts.y1;
        const worldOther = fabric.util.transformPoint(
          new fabric.Point(otherX, otherY),
          line.calcTransformMatrix()
        );
        tAny.__lineAnchorPt = { x: worldOther.x, y: worldOther.y };
      }

      const anchor = tAny.__lineAnchorPt as { x: number; y: number };
      const resolved = resolveDraggedPointWithSnap(anchor, { x, y }, line, eventData, callbacks);
      const nextP1 = endpoint === 'p1' ? resolved.point : anchor;
      const nextP2 = endpoint === 'p2' ? resolved.point : anchor;

      line.set({
        scaleX: 1,
        scaleY: 1,
        angle: 0,
        skewX: 0,
        skewY: 0,
        flipX: false,
        flipY: false,
      });
      line.set({
        x1: nextP1.x,
        y1: nextP1.y,
        x2: nextP2.x,
        y2: nextP2.y,
      });
      line.setCoords();

      const effectiveCb = callbacks ?? fallbackCallbacks;
      effectiveCb?.onEndpointDrag?.({
        target: line,
        point: resolved.point,
        anchor,
        polarGuide: resolved.polarGuide,
        snapMarkers: resolved.snapMarkers,
        snapLines: resolved.snapLines,
        hudText: formatLineHud(anchor, resolved.point, Boolean(resolved.polarGuide?.isOrtho)),
      });
      return true;
    },
    mouseUpHandler: (_eventData, transform) => {
      delete (transform as any).__lineAnchorPt;
      const effectiveCb = callbacks ?? fallbackCallbacks;
      if (transform?.target) {
        effectiveCb?.onEndpointDragEnd?.(transform.target);
      }
      return true;
    },
    render: (ctx, left, top, styleOverride, fabricObject) =>
      renderEndpointGrip(ctx, left, top, styleOverride, fabricObject, true),
  });
}

function getConnectorEndpointScene(grp: fabric.Group, endpoint: 'p1' | 'p2'): fabric.Point {
  const children = typeof grp.getObjects === 'function' ? grp.getObjects() : [];
  const l = children.find((c) => c.type === 'line') as fabric.Line | undefined;
  if (!l) return grp.getCenterPoint();
  const lp = l.calcLinePoints();
  const lx = endpoint === 'p1' ? lp.x1 : lp.x2;
  const ly = endpoint === 'p1' ? lp.y1 : lp.y2;
  const mat = fabric.util.multiplyTransformMatrices(grp.calcTransformMatrix(), l.calcOwnMatrix());
  return fabric.util.transformPoint(new fabric.Point(lx, ly), mat);
}

function createConnectorEndpointControl(
  endpoint: 'p1' | 'p2',
  callbacks?: EndpointControlCallbacks
): fabric.Control {
  return new fabric.Control({
    x: 0,
    y: 0,
    sizeX: GRIP_HIT_SIZE,
    sizeY: GRIP_HIT_SIZE,
    touchSizeX: GRIP_TOUCH_SIZE,
    touchSizeY: GRIP_TOUCH_SIZE,
    cursorStyle: 'crosshair',
    actionName: 'modifyConnectorEndpoint',
    positionHandler: (_dim, _finalMatrix, fabricObject) => {
      const grp = fabricObject as fabric.Group;
      const worldPt = getConnectorEndpointScene(grp, endpoint);
      return fabric.util.transformPoint(worldPt, grp.getViewportTransform());
    },
    actionHandler: (eventData, transform, x, y) => {
      const grp = transform.target as fabric.Group;
      const tAny = transform as any;
      if (!tAny.__connAnchorPt) {
        const otherPt = getConnectorEndpointScene(grp, endpoint === 'p1' ? 'p2' : 'p1');
        tAny.__connAnchorPt = { x: otherPt.x, y: otherPt.y };
      }

      const anchor = tAny.__connAnchorPt as { x: number; y: number };
      const resolved = resolveDraggedPointWithSnap(anchor, { x, y }, grp, eventData, callbacks);
      const np1 = endpoint === 'p1' ? resolved.point : anchor;
      const np2 = endpoint === 'p2' ? resolved.point : anchor;

      const children = typeof grp.getObjects === 'function' ? grp.getObjects() : [];
      const l = children.find((c) => c.type === 'line') as fabric.Line | undefined;
      const rects = children.filter((c) => c.type === 'rect') as fabric.Rect[];
      const sNode = rects[0];
      const eNode = rects[1];

      const midX = (np1.x + np2.x) / 2;
      const midY = (np1.y + np2.y) / 2;

      grp.set({
        scaleX: 1,
        scaleY: 1,
        angle: 0,
        skewX: 0,
        skewY: 0,
        flipX: false,
        flipY: false,
      });

      if (l) {
        l.set({ scaleX: 1, scaleY: 1, angle: 0, skewX: 0, skewY: 0, flipX: false, flipY: false });
        l.set({
          x1: np1.x - midX,
          y1: np1.y - midY,
          x2: np2.x - midX,
          y2: np2.y - midY,
        });
        l.setCoords();
      }
      if (sNode) {
        sNode.set({
          originX: 'center',
          originY: 'center',
          left: np1.x - midX,
          top: np1.y - midY,
          scaleX: 1,
          scaleY: 1,
          angle: 0,
        });
        sNode.setCoords();
      }
      if (eNode) {
        eNode.set({
          originX: 'center',
          originY: 'center',
          left: np2.x - midX,
          top: np2.y - midY,
          scaleX: 1,
          scaleY: 1,
          angle: 0,
        });
        eNode.setCoords();
      }

      if (typeof (grp as any).triggerLayout === 'function') {
        (grp as any).triggerLayout({ strategy: new fabric.FitContentLayout() });
      }
      grp.setPositionByOrigin(new fabric.Point(midX, midY), 'center', 'center');
      grp.setCoords();

      const effectiveCb = callbacks ?? fallbackCallbacks;
      effectiveCb?.onEndpointDrag?.({
        target: grp,
        point: resolved.point,
        anchor,
        polarGuide: resolved.polarGuide,
        snapMarkers: resolved.snapMarkers,
        snapLines: resolved.snapLines,
        hudText: formatLineHud(anchor, resolved.point, Boolean(resolved.polarGuide?.isOrtho)),
      });
      return true;
    },
    mouseUpHandler: (_eventData, transform) => {
      delete (transform as any).__connAnchorPt;
      const effectiveCb = callbacks ?? fallbackCallbacks;
      if (transform?.target) {
        effectiveCb?.onEndpointDragEnd?.(transform.target);
      }
      return true;
    },
    render: (ctx, left, top, styleOverride, fabricObject) =>
      renderEndpointGrip(ctx, left, top, styleOverride, fabricObject, true),
  });
}

function createPathNodeControl(
  nodes: AnalyzedPathNode[],
  nodeIdx: number,
  isClosed: boolean,
  callbacks?: EndpointControlCallbacks
): fabric.Control {
  const node = nodes[nodeIdx];
  const anchorNode = nodes[nodeIdx > 0 ? nodeIdx - 1 : 1];

  return new fabric.Control({
    x: 0,
    y: 0,
    sizeX: GRIP_HIT_SIZE,
    sizeY: GRIP_HIT_SIZE,
    touchSizeX: GRIP_TOUCH_SIZE,
    touchSizeY: GRIP_TOUCH_SIZE,
    cursorStyle: 'crosshair',
    actionName: !isClosed && nodes.length === 2 ? 'modifyLineEndpoint' : 'modifyPathPoint',
    positionHandler: (_dim, _finalMatrix, fabricObject) => {
      const pathObj = fabricObject as fabric.Path;
      const cmd = pathObj.path?.[node.cmdIndex] as any[];
      const ep = getPathCmdEndpoint(cmd);
      if (!ep) return new fabric.Point(0, 0);
      const off = pathObj.pathOffset || { x: 0, y: 0 };
      const mat = fabric.util.multiplyTransformMatrices(
        pathObj.getViewportTransform(),
        pathObj.calcTransformMatrix()
      );
      return fabric.util.transformPoint(new fabric.Point(ep.x - off.x, ep.y - off.y), mat);
    },
    actionHandler: (eventData, transform, x, y) => {
      const pathObj = transform.target as fabric.Path;
      const cmds = pathObj.path as any[][];
      if (!Array.isArray(cmds) || cmds.length < 2 || !anchorNode) return false;
      const curEp = getPathCmdEndpoint(cmds[node.cmdIndex]);
      const anchorRawInit = getPathCmdEndpoint(cmds[anchorNode.cmdIndex]);
      if (!curEp || !anchorRawInit) return false;

      const tAny = transform as any;
      if (!tAny.__pathAnchorPt) {
        const off = pathObj.pathOffset || { x: 0, y: 0 };
        const worldOther = fabric.util.transformPoint(
          new fabric.Point(anchorRawInit.x - off.x, anchorRawInit.y - off.y),
          pathObj.calcTransformMatrix()
        );
        tAny.__pathAnchorPt = { x: worldOther.x, y: worldOther.y };
      }

      const anchor = tAny.__pathAnchorPt as { x: number; y: number };
      const resolved = resolveDraggedPointWithSnap(anchor, { x, y }, pathObj, eventData, callbacks);

      const invOwn = safeInvertOwnMatrix(pathObj);
      if (!invOwn) return false;

      const oldOff = pathObj.pathOffset || new fabric.Point(0, 0);
      const anchorLocal = new fabric.Point(anchorRawInit.x, anchorRawInit.y);
      const anchorInParent = anchorLocal.subtract(oldOff).transform(pathObj.calcOwnMatrix());
      const mouseLocal = fabric.util.transformPoint(
        new fabric.Point(resolved.point.x, resolved.point.y),
        invOwn
      );

      const newRawX = mouseLocal.x + oldOff.x;
      const newRawY = mouseLocal.y + oldOff.y;
      const dx = newRawX - curEp.x;
      const dy = newRawY - curEp.y;

      translatePathCmdEndpointAndInHandle(cmds[node.cmdIndex], newRawX, newRawY);
      if (node.pairedCmdIndex !== undefined && cmds[node.pairedCmdIndex]) {
        translatePathCmdEndpointAndInHandle(cmds[node.pairedCmdIndex], newRawX, newRawY);
      }

      // Move attached outgoing Bezier/Quadratic control handle along with this vertex
      const nextCmd = cmds[node.cmdIndex + 1];
      if (nextCmd) {
        const nextOp = String(nextCmd[0] || '').toUpperCase();
        if (nextOp === 'C' || nextOp === 'Q') {
          translatePathCmdOutHandle(nextCmd, dx, dy);
        }
      }

      pathObj.set('dirty', true);
      pathObj.setDimensions();

      const diff = anchorLocal
        .subtract(pathObj.pathOffset || new fabric.Point(0, 0))
        .transform(pathObj.calcOwnMatrix())
        .subtract(anchorInParent);
      pathObj.set({
        left: (pathObj.left || 0) - diff.x,
        top: (pathObj.top || 0) - diff.y,
      });
      pathObj.setCoords();

      const effectiveCb = callbacks ?? fallbackCallbacks;
      effectiveCb?.onEndpointDrag?.({
        target: pathObj,
        point: resolved.point,
        anchor,
        polarGuide: resolved.polarGuide,
        snapMarkers: resolved.snapMarkers,
        snapLines: resolved.snapLines,
        hudText: formatLineHud(anchor, resolved.point, Boolean(resolved.polarGuide?.isOrtho)),
      });
      return true;
    },
    mouseUpHandler: (_eventData, transform) => {
      delete (transform as any).__pathAnchorPt;
      const effectiveCb = callbacks ?? fallbackCallbacks;
      if (transform?.target) {
        effectiveCb?.onEndpointDragEnd?.(transform.target);
      }
      return true;
    },
    render: (ctx, left, top, styleOverride, fabricObject) =>
      renderEndpointGrip(ctx, left, top, styleOverride, fabricObject, node.isEndpoint || nodeIdx === 0),
  });
}

function createPolygonOrPolylineVertexControl(
  pointIndex: number,
  callbacks?: EndpointControlCallbacks
): fabric.Control {
  return new fabric.Control({
    x: 0,
    y: 0,
    sizeX: GRIP_HIT_SIZE,
    sizeY: GRIP_HIT_SIZE,
    touchSizeX: GRIP_TOUCH_SIZE,
    touchSizeY: GRIP_TOUCH_SIZE,
    cursorStyle: 'crosshair',
    actionName: 'modifyPolyPoint',
    positionHandler: (_dim, _finalMatrix, fabricObject) => {
      const poly = fabricObject as fabric.Polyline;
      const pt = poly.points?.[pointIndex];
      if (!pt) return new fabric.Point(0, 0);
      const off = poly.pathOffset || { x: 0, y: 0 };
      const mat = fabric.util.multiplyTransformMatrices(
        poly.getViewportTransform(),
        poly.calcTransformMatrix()
      );
      return fabric.util.transformPoint(new fabric.Point(pt.x - off.x, pt.y - off.y), mat);
    },
    actionHandler: (eventData, transform, x, y) => {
      const poly = transform.target as fabric.Polyline;
      const pts = poly.points;
      if (!Array.isArray(pts) || pts.length < 2 || !pts[pointIndex]) return false;

      const anchorIdx = pointIndex > 0 ? pointIndex - 1 : 1;
      const tAny = transform as any;
      if (!tAny.__polyAnchorPt) {
        const off = poly.pathOffset || { x: 0, y: 0 };
        const ap = pts[anchorIdx];
        const worldAnchor = fabric.util.transformPoint(
          new fabric.Point(ap.x - off.x, ap.y - off.y),
          poly.calcTransformMatrix()
        );
        tAny.__polyAnchorPt = { x: worldAnchor.x, y: worldAnchor.y };
      }

      const anchor = tAny.__polyAnchorPt as { x: number; y: number };
      const resolved = resolveDraggedPointWithSnap(anchor, { x, y }, poly, eventData, callbacks);

      const invOwn = safeInvertOwnMatrix(poly);
      if (!invOwn) return false;

      const oldOff = poly.pathOffset || new fabric.Point(0, 0);
      const anchorLocal = new fabric.Point(pts[anchorIdx].x, pts[anchorIdx].y);
      const anchorInParent = anchorLocal.subtract(oldOff).transform(poly.calcOwnMatrix());
      const mouseLocal = fabric.util.transformPoint(
        new fabric.Point(resolved.point.x, resolved.point.y),
        invOwn
      );

      pts[pointIndex].x = mouseLocal.x + oldOff.x;
      pts[pointIndex].y = mouseLocal.y + oldOff.y;
      poly.set('dirty', true);
      poly.setDimensions();

      const diff = anchorLocal
        .subtract(poly.pathOffset || new fabric.Point(0, 0))
        .transform(poly.calcOwnMatrix())
        .subtract(anchorInParent);
      poly.set({
        left: (poly.left || 0) - diff.x,
        top: (poly.top || 0) - diff.y,
      });
      poly.setCoords();

      const effectiveCb = callbacks ?? fallbackCallbacks;
      effectiveCb?.onEndpointDrag?.({
        target: poly,
        point: resolved.point,
        anchor,
        polarGuide: resolved.polarGuide,
        snapMarkers: resolved.snapMarkers,
        snapLines: resolved.snapLines,
        hudText: formatLineHud(anchor, resolved.point, Boolean(resolved.polarGuide?.isOrtho)),
      });
      return true;
    },
    mouseUpHandler: (_eventData, transform) => {
      delete (transform as any).__polyAnchorPt;
      const effectiveCb = callbacks ?? fallbackCallbacks;
      if (transform?.target) {
        effectiveCb?.onEndpointDragEnd?.(transform.target);
      }
      return true;
    },
    render: (ctx, left, top, styleOverride, fabricObject) => {
      const poly = fabricObject as fabric.Polyline;
      const isPrimary =
        poly.type === 'polygon' ||
        pointIndex === 0 ||
        pointIndex === (poly.points?.length || 1) - 1;
      renderEndpointGrip(ctx, left, top, styleOverride, fabricObject, isPrimary);
    },
  });
}

export function clearObjectRotationMode(
  obj: fabric.FabricObject | null | undefined,
  callbacks?: EndpointControlCallbacks
) {
  if (!obj) return;
  if ((obj as any).__rotationMode) {
    (obj as any).__rotationMode = false;
    syncObjectEndpointControls(obj, callbacks ?? fallbackCallbacks);
  }
}

export function syncObjectEndpointControls(
  obj: fabric.FabricObject | null | undefined,
  callbacks?: EndpointControlCallbacks
) {
  if (callbacks) {
    fallbackCallbacks = callbacks;
  }
  const effectiveCallbacks = callbacks ?? fallbackCallbacks;
  if (!obj) return;
  const anyObj = obj as any;

  if (
    anyObj.isDimension ||
    anyObj.isGuideline ||
    anyObj.excludeFromExport ||
    anyObj.isLocked ||
    anyObj.isTextOnPath
  ) {
    return;
  }

  if (!anyObj[DEFAULT_CONTROLS_BACKUP]) {
    anyObj[DEFAULT_CONTROLS_BACKUP] = obj.controls;
  }
  if (anyObj[ORIG_HAS_BORDERS_BACKUP] === undefined) {
    anyObj[ORIG_HAS_BORDERS_BACKUP] = obj.hasBorders;
  }

  const isRotMode = Boolean(anyObj.__rotationMode);
  const baseMtr = anyObj[DEFAULT_CONTROLS_BACKUP]?.mtr;

  if (obj.type === 'line') {
    if (isRotMode) {
      const makeEndpointRotControl = (endpoint: 'p1' | 'p2') =>
        new fabric.Control({
          x: 0,
          y: 0,
          sizeX: 18,
          sizeY: 18,
          touchSizeX: 24,
          touchSizeY: 24,
          actionName: 'rotate',
          cursorStyle: ROTATION_ARC_CURSOR,
          cursorStyleHandler: rotationArcCursorStyleHandler,
          positionHandler: (_dim, _finalMatrix, fabricObject) => {
            const line = fabricObject as fabric.Line;
            const pts = line.calcLinePoints();
            const lx = endpoint === 'p1' ? pts.x1 : pts.x2;
            const ly = endpoint === 'p1' ? pts.y1 : pts.y2;
            const mat = fabric.util.multiplyTransformMatrices(
              line.getViewportTransform(),
              line.calcTransformMatrix()
            );
            return fabric.util.transformPoint(new fabric.Point(lx, ly), mat);
          },
          actionHandler: rotateWithShiftSnap,
          render: (ctx, left, top, _styleOverride, fabricObject) =>
            drawRotationArcIcon(ctx, left, top, fabricObject, endpoint === 'p1' ? -180 : 0),
        });
      obj.controls = {
        p1: makeEndpointRotControl('p1'),
        p2: makeEndpointRotControl('p2'),
        pivot: createPivotIndicatorControl(),
      };
      obj.set({
        hasBorders: false,
        padding: Math.max(4, obj.padding || 0),
      });
      anyObj[ENDPOINT_ATTACHED_FLAG] = 'rotation';
      obj.setCoords();
      return;
    }

    obj.controls = {
      p1: createLineEndpointControl('p1', effectiveCallbacks),
      p2: createLineEndpointControl('p2', effectiveCallbacks),
      ...(baseMtr ? { mtr: baseMtr } : {}),
    };
    obj.set({
      hasBorders: false,
      padding: Math.max(4, obj.padding || 0),
    });
    anyObj[ENDPOINT_ATTACHED_FLAG] = 'line';
    obj.setCoords();
    return;
  }

  if (isConnectorGroup(obj)) {
    if (isRotMode) {
      const makeConnRotControl = (endpoint: 'p1' | 'p2') =>
        new fabric.Control({
          x: 0,
          y: 0,
          sizeX: 18,
          sizeY: 18,
          touchSizeX: 24,
          touchSizeY: 24,
          actionName: 'rotate',
          cursorStyle: ROTATION_ARC_CURSOR,
          cursorStyleHandler: rotationArcCursorStyleHandler,
          positionHandler: (_dim, _finalMatrix, fabricObject) => {
            const grp = fabricObject as fabric.Group;
            const worldPt = getConnectorEndpointScene(grp, endpoint);
            return fabric.util.transformPoint(worldPt, grp.getViewportTransform());
          },
          actionHandler: rotateWithShiftSnap,
          render: (ctx, left, top, _styleOverride, fabricObject) =>
            drawRotationArcIcon(ctx, left, top, fabricObject, endpoint === 'p1' ? -180 : 0),
        });
      obj.controls = {
        p1: makeConnRotControl('p1'),
        p2: makeConnRotControl('p2'),
        pivot: createPivotIndicatorControl(),
      };
      obj.set({
        hasBorders: false,
        padding: Math.max(4, obj.padding || 0),
      });
      anyObj[ENDPOINT_ATTACHED_FLAG] = 'rotation';
      obj.setCoords();
      return;
    }

    obj.controls = {
      p1: createConnectorEndpointControl('p1', effectiveCallbacks),
      p2: createConnectorEndpointControl('p2', effectiveCallbacks),
      ...(baseMtr ? { mtr: baseMtr } : {}),
    };
    obj.set({
      hasBorders: false,
      padding: Math.max(4, obj.padding || 0),
    });
    anyObj[ENDPOINT_ATTACHED_FLAG] = 'connector';
    obj.setCoords();
    return;
  }

  if (obj.type === 'path') {
    const pathObj = obj as fabric.Path;
    const analyzed = analyzePathForVertexControls(pathObj);
    if (analyzed) {
      const { nodes, isClosed } = analyzed;
      if (isRotMode) {
        if (!isClosed && nodes.length <= 24) {
          const nextControls: Record<string, fabric.Control> = {};
          nodes.forEach((n, idx) => {
            const key = nodes.length === 2 ? (idx === 0 ? 'p1' : 'p2') : `pt_${idx}`;
            nextControls[key] = new fabric.Control({
              x: 0,
              y: 0,
              sizeX: 18,
              sizeY: 18,
              touchSizeX: 24,
              touchSizeY: 24,
              actionName: 'rotate',
              cursorStyle: ROTATION_ARC_CURSOR,
              cursorStyleHandler: rotationArcCursorStyleHandler,
              positionHandler: (_dim, _finalMatrix, fabricObject) => {
                const p = fabricObject as fabric.Path;
                const cmd = p.path?.[n.cmdIndex] as any[];
                const ep = getPathCmdEndpoint(cmd);
                if (!ep) return new fabric.Point(0, 0);
                const off = p.pathOffset || { x: 0, y: 0 };
                const mat = fabric.util.multiplyTransformMatrices(
                  p.getViewportTransform(),
                  p.calcTransformMatrix()
                );
                return fabric.util.transformPoint(new fabric.Point(ep.x - off.x, ep.y - off.y), mat);
              },
              actionHandler: rotateWithShiftSnap,
              render: (ctx, left, top, _styleOverride, fabricObject) =>
                drawRotationArcIcon(ctx, left, top, fabricObject, idx === 0 ? -180 : 0),
            });
          });
          nextControls.pivot = createPivotIndicatorControl();
          obj.controls = nextControls;
          obj.set({
            hasBorders: false,
            padding: Math.max(4, obj.padding || 0),
          });
        } else {
          obj.controls = createStandardRotationModeControls();
          obj.set({ hasBorders: true });
        }
        anyObj[ENDPOINT_ATTACHED_FLAG] = 'rotation';
        obj.setCoords();
        return;
      }

      const nextControls: Record<string, fabric.Control> = {};
      const isTwoEndOpen = !isClosed && nodes.length === 2;
      nodes.forEach((_, idx) => {
        const key = isTwoEndOpen ? (idx === 0 ? 'p1' : 'p2') : `pt_${idx}`;
        nextControls[key] = createPathNodeControl(nodes, idx, isClosed, effectiveCallbacks);
      });
      if (baseMtr) {
        nextControls.mtr = baseMtr;
      }
      obj.controls = nextControls;
      obj.set({
        hasBorders: false,
        padding: Math.max(4, obj.padding || 0),
      });
      anyObj[ENDPOINT_ATTACHED_FLAG] = isTwoEndOpen ? 'path2' : 'path_poly';
      obj.setCoords();
      return;
    }
  }

  if (obj.type === 'polyline' || obj.type === 'polygon') {
    const poly = obj as fabric.Polyline;
    const minPts = obj.type === 'polygon' ? 3 : 2;
    if (isRotMode) {
      if (
        obj.type === 'polyline' &&
        Array.isArray(poly.points) &&
        poly.points.length >= minPts &&
        poly.points.length <= 24
      ) {
        const nextControls: Record<string, fabric.Control> = {};
        poly.points.forEach((_, idx) => {
          nextControls[`pt_${idx}`] = new fabric.Control({
            x: 0,
            y: 0,
            sizeX: 18,
            sizeY: 18,
            touchSizeX: 24,
            touchSizeY: 24,
            actionName: 'rotate',
            cursorStyle: ROTATION_ARC_CURSOR,
            cursorStyleHandler: rotationArcCursorStyleHandler,
            positionHandler: (_dim, _finalMatrix, fabricObject) => {
              const p = fabricObject as fabric.Polyline;
              const pt = p.points?.[idx];
              if (!pt) return new fabric.Point(0, 0);
              const off = p.pathOffset || { x: 0, y: 0 };
              const mat = fabric.util.multiplyTransformMatrices(
                p.getViewportTransform(),
                p.calcTransformMatrix()
              );
              return fabric.util.transformPoint(new fabric.Point(pt.x - off.x, pt.y - off.y), mat);
            },
            actionHandler: rotateWithShiftSnap,
            render: (ctx, left, top, _styleOverride, fabricObject) =>
              drawRotationArcIcon(ctx, left, top, fabricObject, idx === 0 ? -180 : 0),
          });
        });
        nextControls.pivot = createPivotIndicatorControl();
        obj.controls = nextControls;
        obj.set({ hasBorders: false });
      } else {
        obj.controls = createStandardRotationModeControls();
        obj.set({ hasBorders: true });
      }
      anyObj[ENDPOINT_ATTACHED_FLAG] = 'rotation';
      obj.setCoords();
      return;
    }

    if (Array.isArray(poly.points) && poly.points.length >= minPts && poly.points.length <= 64) {
      const nextControls: Record<string, fabric.Control> = {};
      poly.points.forEach((_, idx) => {
        nextControls[`pt_${idx}`] = createPolygonOrPolylineVertexControl(idx, effectiveCallbacks);
      });
      if (baseMtr) {
        nextControls.mtr = baseMtr;
      }
      obj.controls = nextControls;
      obj.set({ hasBorders: false });
      anyObj[ENDPOINT_ATTACHED_FLAG] = obj.type === 'polygon' ? 'polygon' : 'polyline';
      obj.setCoords();
      return;
    }
  }

  // All standard objects (Images, Rectangles, Ellipses, Text, Multi-subpath Paths, Groups, ActiveSelection)
  if (isRotMode) {
    obj.controls = createStandardRotationModeControls();
    obj.set({ hasBorders: true });
    anyObj[ENDPOINT_ATTACHED_FLAG] = 'rotation';
    obj.setCoords();
    return;
  }

  // Restore default bounding box controls if returning from rotation mode or previous vertex/endpoint grips
  if (anyObj[ENDPOINT_ATTACHED_FLAG] && anyObj[DEFAULT_CONTROLS_BACKUP]) {
    obj.controls = anyObj[DEFAULT_CONTROLS_BACKUP];
    delete anyObj[ENDPOINT_ATTACHED_FLAG];
    obj.set({ hasBorders: anyObj[ORIG_HAS_BORDERS_BACKUP] ?? true });
    obj.setCoords();
  }
}
