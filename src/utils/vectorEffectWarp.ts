import * as fabric from 'fabric';
import { disableObjectCaching, ensureObjectId } from './canvasHelpers';

export interface VectorPoint {
  x: number;
  y: number;
}

export interface VectorWarpBaseline {
  contours: VectorPoint[][];
  bounds: { left: number; top: number; width: number; height: number };
  origFill: any;
  origStroke: any;
  origStrokeWidth: number;
  origOpacity: number;
  origShadow: any;
  origJson: any;
}

const VECTOR_TYPES = new Set(['rect', 'circle', 'ellipse', 'polygon', 'polyline', 'path']);

export function isPureVectorWarpTarget(target: fabric.FabricObject | null | undefined): boolean {
  if (!target) return false;
  if ((target as any).vectorWarpBaseline) return true;
  if (target.type === 'image' || target.type === 'activeselection') return false;
  return VECTOR_TYPES.has(String(target.type || '').toLowerCase());
}

function subdivideRing(verts: VectorPoint[], targetPts = 140): VectorPoint[] {
  if (verts.length < 2) return verts;
  const lens: number[] = [];
  let total = 0;
  for (let i = 0; i < verts.length; i++) {
    const a = verts[i];
    const b = verts[(i + 1) % verts.length];
    const l = Math.hypot(b.x - a.x, b.y - a.y);
    lens.push(l);
    total += l;
  }
  if (total < 1) return verts;
  const out: VectorPoint[] = [];
  for (let i = 0; i < verts.length; i++) {
    const a = verts[i];
    const b = verts[(i + 1) % verts.length];
    const segs = Math.max(2, Math.round((lens[i] / total) * targetPts));
    for (let s = 0; s < segs; s++) {
      const t = s / segs;
      out.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
    }
  }
  return out;
}

function extractContoursScene(target: fabric.FabricObject): VectorPoint[][] {
  const mat = target.calcTransformMatrix();
  const toScene = (lx: number, ly: number): VectorPoint => {
    const p = fabric.util.transformPoint(new fabric.Point(lx, ly), mat);
    return { x: p.x, y: p.y };
  };

  if (target.type === 'rect') {
    const w = Number((target as any).width || 100);
    const h = Number((target as any).height || 100);
    const rx = Math.min(w / 2, Math.max(0, Number((target as any).rx || 0)));
    const ry = Math.min(h / 2, Math.max(0, Number((target as any).ry || 0)));
    const hw = w / 2;
    const hh = h / 2;
    if (rx < 1 && ry < 1) {
      return [subdivideRing([toScene(-hw, -hh), toScene(hw, -hh), toScene(hw, hh), toScene(-hw, hh)], 160)];
    }
    const pts: VectorPoint[] = [];
    const corners: [number, number, number, number][] = [
      [hw - rx, -hh + ry, -Math.PI / 2, 0],
      [hw - rx, hh - ry, 0, Math.PI / 2],
      [-hw + rx, hh - ry, Math.PI / 2, Math.PI],
      [-hw + rx, -hh + ry, Math.PI, Math.PI * 1.5],
    ];
    for (const [cx, cy, a0, a1] of corners) {
      for (let s = 0; s <= 10; s++) {
        const a = a0 + ((a1 - a0) * s) / 10;
        pts.push(toScene(cx + Math.cos(a) * rx, cy + Math.sin(a) * ry));
      }
    }
    return [subdivideRing(pts, 180)];
  }

  if (target.type === 'circle' || target.type === 'ellipse') {
    const rx = target.type === 'circle' ? Number((target as any).radius || 50) : Number((target as any).rx || 50);
    const ry = target.type === 'circle' ? Number((target as any).radius || 50) : Number((target as any).ry || 50);
    const pts: VectorPoint[] = [];
    const steps = 144;
    for (let i = 0; i < steps; i++) {
      const a = (i / steps) * Math.PI * 2;
      pts.push(toScene(Math.cos(a) * rx, Math.sin(a) * ry));
    }
    return [pts];
  }

  if ((target.type === 'polygon' || target.type === 'polyline') && Array.isArray((target as any).points)) {
    const off = (target as any).pathOffset || { x: 0, y: 0 };
    const pts = ((target as any).points as VectorPoint[]).map((p) => toScene(p.x - off.x, p.y - off.y));
    return [subdivideRing(pts, 180)];
  }

  if (target.type === 'path' && Array.isArray((target as any).path)) {
    const cmds = (target as any).path as any[];
    const off = (target as any).pathOffset || { x: 0, y: 0 };
    const contours: VectorPoint[][] = [];
    let current: VectorPoint[] = [];
    let cx = 0;
    let cy = 0;

    const flush = () => {
      if (current.length >= 3) contours.push(current);
      current = [];
    };

    for (const c of cmds) {
      const code = c[0];
      if (code === 'M') {
        flush();
        cx = Number(c[1]);
        cy = Number(c[2]);
        current.push(toScene(cx - off.x, cy - off.y));
      } else if (code === 'L') {
        const nx = Number(c[1]);
        const ny = Number(c[2]);
        const steps = Math.max(2, Math.min(20, Math.round(Math.hypot(nx - cx, ny - cy) / 10)));
        for (let s = 1; s <= steps; s++) {
          const t = s / steps;
          current.push(toScene(cx + (nx - cx) * t - off.x, cy + (ny - cy) * t - off.y));
        }
        cx = nx;
        cy = ny;
      } else if (code === 'Q') {
        const x1 = Number(c[1]);
        const y1 = Number(c[2]);
        const x2 = Number(c[3]);
        const y2 = Number(c[4]);
        for (let s = 1; s <= 10; s++) {
          const t = s / 10;
          const u = 1 - t;
          current.push(
            toScene(
              u * u * cx + 2 * u * t * x1 + t * t * x2 - off.x,
              u * u * cy + 2 * u * t * y1 + t * t * y2 - off.y
            )
          );
        }
        cx = x2;
        cy = y2;
      } else if (code === 'C') {
        const x1 = Number(c[1]);
        const y1 = Number(c[2]);
        const x2 = Number(c[3]);
        const y2 = Number(c[4]);
        const x3 = Number(c[5]);
        const y3 = Number(c[6]);
        for (let s = 1; s <= 12; s++) {
          const t = s / 12;
          const u = 1 - t;
          current.push(
            toScene(
              u * u * u * cx + 3 * u * u * t * x1 + 3 * u * t * t * x2 + t * t * t * x3 - off.x,
              u * u * u * cy + 3 * u * u * t * y1 + 3 * u * t * t * y2 + t * t * t * y3 - off.y
            )
          );
        }
        cx = x3;
        cy = y3;
      } else if (code === 'Z' || code === 'z') {
        flush();
      }
    }
    flush();
    if (contours.length > 0) return contours;
  }

  const b = target.getBoundingRect();
  return [
    subdivideRing(
      [
        { x: b.left, y: b.top },
        { x: b.left + b.width, y: b.top },
        { x: b.left + b.width, y: b.top + b.height },
        { x: b.left, y: b.top + b.height },
      ],
      160
    ),
  ];
}

export function getOrCaptureVectorBaseline(target: fabric.FabricObject): VectorWarpBaseline {
  const existing = (target as any).vectorWarpBaseline as VectorWarpBaseline | undefined;
  if (existing && Array.isArray(existing.contours) && existing.contours.length > 0) {
    return existing;
  }
  const contours = extractContoursScene(target);
  const b = target.getBoundingRect();
  let origJson: any = null;
  try {
    origJson = target.toObject(['id', 'name', 'customType', 'isCurve', 'nodeTypes']);
  } catch {
    origJson = null;
  }
  return {
    contours,
    bounds: {
      left: b.left,
      top: b.top,
      width: Math.max(1, b.width),
      height: Math.max(1, b.height),
    },
    origFill: target.fill ?? '#000000',
    origStroke: target.stroke ?? null,
    origStrokeWidth: typeof target.strokeWidth === 'number' ? target.strokeWidth : 0,
    origOpacity: typeof target.opacity === 'number' ? target.opacity : 1,
    origShadow: target.shadow || null,
    origJson,
  };
}

function contoursToSmoothSvgPath(contours: VectorPoint[][], smooth = true): string {
  const parts: string[] = [];
  for (const pts of contours) {
    if (pts.length < 3) continue;
    if (!smooth) {
      parts.push(
        pts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ') + ' Z'
      );
      continue;
    }
    const m0x = (pts[pts.length - 1].x + pts[0].x) * 0.5;
    const m0y = (pts[pts.length - 1].y + pts[0].y) * 0.5;
    let d = `M ${m0x.toFixed(1)} ${m0y.toFixed(1)}`;
    for (let i = 0; i < pts.length; i++) {
      const p1 = pts[i];
      const p2 = pts[(i + 1) % pts.length];
      d += ` Q ${p1.x.toFixed(1)} ${p1.y.toFixed(1)} ${((p1.x + p2.x) * 0.5).toFixed(1)} ${((p1.y + p2.y) * 0.5).toFixed(1)}`;
    }
    parts.push(d + ' Z');
  }
  return parts.join(' ');
}

export function applyVectorWarpEffect(
  canvas: fabric.Canvas,
  target: fabric.FabricObject,
  effectLabel: string,
  configProp: string,
  configValue: any,
  warpPoint: (
    pt: VectorPoint,
    bounds: { left: number; top: number; width: number; height: number }
  ) => VectorPoint,
  options?: { smooth?: boolean; backupProp?: string }
): fabric.FabricObject {
  const baseline = getOrCaptureVectorBaseline(target);
  const warpedContours = baseline.contours.map((ring) =>
    ring.map((pt) => warpPoint(pt, baseline.bounds))
  );
  const pathD = contoursToSmoothSvgPath(warpedContours, options?.smooth !== false);
  if (!pathD) return target;

  const idx = canvas.getObjects().indexOf(target);
  const pathObj = new fabric.Path(pathD, {
    fill: baseline.origFill,
    stroke: baseline.origStroke,
    strokeWidth: baseline.origStrokeWidth,
    strokeUniform: true,
    opacity: baseline.origOpacity,
    shadow: baseline.origShadow,
    objectCaching: false,
    noScaleCache: true,
  });

  const anyNew = pathObj as any;
  const anyOld = target as any;
  anyNew.isCurve = true;
  anyNew.hasEffects = Boolean(configValue?.enabled ?? true);
  anyNew.vectorWarpBaseline = baseline;
  anyNew[configProp] = { ...configValue };
  if (options?.backupProp) {
    anyNew[options.backupProp] = anyOld[options.backupProp] ?? baseline.origJson;
  }
  if (anyOld.id) anyNew.id = anyOld.id;
  const origName = typeof anyOld.name === 'string' && anyOld.name ? anyOld.name : effectLabel;
  anyNew.name = origName.includes(effectLabel) ? origName : `${origName} (${effectLabel})`;
  ensureObjectId(pathObj, anyNew.name);
  disableObjectCaching(pathObj);

  canvas.remove(target);
  if (idx >= 0) canvas.insertAt(idx, pathObj);
  else canvas.add(pathObj);
  canvas.setActiveObject(pathObj);
  canvas.requestRenderAll();
  return pathObj;
}

export function applyVectorPinchPunch(
  canvas: fabric.Canvas,
  target: fabric.FabricObject,
  params: { enabled: boolean; amount: number; centerX: number; centerY: number }
): fabric.FabricObject {
  const amt = params.amount / 100; // + pinch inward, - punch outward
  return applyVectorWarpEffect(
    canvas,
    target,
    'Pinch/Punch',
    'pinchPunchConfig',
    params,
    (pt, b) => {
      const cx = b.left + b.width * params.centerX;
      const cy = b.top + b.height * params.centerY;
      const maxR = Math.max(1, Math.hypot(b.width, b.height) * 0.52);
      const dx = pt.x - cx;
      const dy = pt.y - cy;
      const dist = Math.hypot(dx, dy);
      if (dist < 1e-3) return pt;
      const norm = Math.min(1.4, dist / maxR);
      const falloff = Math.max(0, 1 - Math.min(1, norm * 0.88));
      const scale = amt >= 0 ? 1 - amt * 0.55 * falloff : 1 + Math.abs(amt) * 0.52 * falloff;
      return { x: cx + dx * scale, y: cy + dy * scale };
    },
    { smooth: true, backupProp: 'prePinchPunchObjectJson' }
  );
}

export function applyVectorCylinder(
  canvas: fabric.Canvas,
  target: fabric.FabricObject,
  params: { enabled: boolean; mode: 'horizontal' | 'vertical'; percentage: number }
): fabric.FabricObject {
  const k = params.percentage / 100;
  return applyVectorWarpEffect(
    canvas,
    target,
    'Cylinder',
    'cylinderConfig',
    params,
    (pt, b) => {
      const cx = b.left + b.width * 0.5;
      const cy = b.top + b.height * 0.5;
      const nx = (pt.x - cx) / Math.max(1, b.width * 0.5);
      const ny = (pt.y - cy) / Math.max(1, b.height * 0.5);
      if (params.mode === 'horizontal') {
        const bulge = Math.cos(Math.max(-1, Math.min(1, nx)) * Math.PI * 0.5);
        const yOut = ny * (1 + k * 0.42 * bulge);
        const xOut = nx * (1 - Math.abs(k) * 0.08 * (1 - bulge));
        return { x: cx + xOut * b.width * 0.5, y: cy + yOut * b.height * 0.5 };
      }
      const bulge = Math.cos(Math.max(-1, Math.min(1, ny)) * Math.PI * 0.5);
      const xOut = nx * (1 + k * 0.42 * bulge);
      const yOut = ny * (1 - Math.abs(k) * 0.08 * (1 - bulge));
      return { x: cx + xOut * b.width * 0.5, y: cy + yOut * b.height * 0.5 };
    },
    { smooth: true, backupProp: 'preCylinderObjectJson' }
  );
}

export function applyVectorSphere(
  canvas: fabric.Canvas,
  target: fabric.FabricObject,
  params: { enabled: boolean; percentage: number; centerX: number; centerY: number; optimize?: string }
): fabric.FabricObject {
  const k = params.percentage / 100;
  return applyVectorWarpEffect(
    canvas,
    target,
    'Sphere',
    'sphereConfig',
    params,
    (pt, b) => {
      const cx = b.left + b.width * params.centerX;
      const cy = b.top + b.height * params.centerY;
      const rx = Math.max(1, b.width * 0.5);
      const ry = Math.max(1, b.height * 0.5);
      const nx = (pt.x - cx) / rx;
      const ny = (pt.y - cy) / ry;
      const r = Math.hypot(nx, ny);
      if (r < 1e-3) return pt;
      const factor = k >= 0 ? 1 + k * 0.48 * Math.sin(Math.min(1, r) * Math.PI * 0.5) : 1 + k * 0.42 * Math.max(0, 1 - r * 0.45);
      return { x: cx + nx * rx * factor, y: cy + ny * ry * factor };
    },
    { smooth: true, backupProp: 'preSphereObjectJson' }
  );
}

export function applyVectorZigZag(
  canvas: fabric.Canvas,
  target: fabric.FabricObject,
  params: {
    enabled: boolean;
    type: 'pond_ripples' | 'out_from_center' | 'around_center';
    waves: number;
    strength: number;
    centerX: number;
    centerY: number;
    optimize?: string;
  }
): fabric.FabricObject {
  const waves = Math.max(1, Math.min(40, Math.round((params.waves || 10) * 0.6)));
  const amp = (params.strength || 0) / 100;
  return applyVectorWarpEffect(
    canvas,
    target,
    'Zig Zag',
    'zigZagConfig',
    params,
    (pt, b) => {
      const cx = b.left + b.width * params.centerX;
      const cy = b.top + b.height * params.centerY;
      const maxR = Math.max(1, Math.max(b.width, b.height) * 0.5);
      const dx = pt.x - cx;
      const dy = pt.y - cy;
      const dist = Math.hypot(dx, dy);
      const ang = Math.atan2(dy, dx);
      if (params.type === 'around_center') {
        const w = Math.sin(ang * waves) * amp * maxR * 0.22;
        return { x: pt.x + Math.cos(ang) * w, y: pt.y + Math.sin(ang) * w };
      }
      if (params.type === 'pond_ripples') {
        const w = Math.sin((dist / maxR) * Math.PI * waves) * amp * maxR * 0.16;
        return { x: pt.x + Math.cos(ang) * w, y: pt.y + Math.sin(ang) * w };
      }
      // out_from_center
      const radial = Math.sin((dist / maxR) * Math.PI * waves + ang * 2) * amp * maxR * 0.18;
      return { x: pt.x + Math.cos(ang) * radial, y: pt.y + Math.sin(ang) * radial };
    },
    { smooth: true, backupProp: 'preZigZagObjectJson' }
  );
}

export function applyVectorRotate3D(
  canvas: fabric.Canvas,
  target: fabric.FabricObject,
  params: { enabled: boolean; vertical: number; horizontal: number; bestFit: boolean }
): fabric.FabricObject {
  const rx = ((params.vertical || 0) * Math.PI) / 180;
  const ry = ((params.horizontal || 0) * Math.PI) / 180;
  const cosX = Math.cos(rx);
  const sinX = Math.sin(rx);
  const cosY = Math.cos(ry);
  const sinY = Math.sin(ry);

  return applyVectorWarpEffect(
    canvas,
    target,
    '3D Rotate',
    'rotate3dConfig',
    params,
    (pt, b) => {
      const cx = b.left + b.width * 0.5;
      const cy = b.top + b.height * 0.5;
      const x = pt.x - cx;
      const y = pt.y - cy;
      // Rotate around X axis (vertical tilt) then Y axis (horizontal yaw)
      const y1 = y * cosX;
      const z1 = y * sinX;
      const x2 = x * cosY + z1 * sinY;
      const z2 = -x * sinY + z1 * cosY;
      const fov = Math.max(240, Math.max(b.width, b.height) * 2.4);
      const persp = fov / Math.max(80, fov + z2);
      return { x: cx + x2 * persp, y: cy + y1 * persp };
    },
    { smooth: true, backupProp: 'preRotate3DObjectJson' }
  );
}

export function applyVectorEmboss(
  canvas: fabric.Canvas,
  target: fabric.FabricObject,
  params: {
    enabled: boolean;
    depth: number;
    level: number;
    direction: number;
    colorMode: 'original' | 'gray' | 'black' | 'other';
    otherColor: string;
  }
): fabric.FabricObject {
  const anyObj = target as any;
  if (anyObj._preEmbossVectorFill === undefined) {
    anyObj._preEmbossVectorFill = target.fill;
    anyObj._preEmbossVectorShadow = target.shadow || null;
  }
  if (!params.enabled) {
    target.set({
      fill: anyObj._preEmbossVectorFill,
      shadow: anyObj._preEmbossVectorShadow,
      objectCaching: false,
      noScaleCache: true,
    });
    delete anyObj.embossConfig;
    anyObj.hasEffects = false;
    target.setCoords();
    canvas.requestRenderAll();
    return target;
  }

  const rad = ((params.direction || 45) * Math.PI) / 180;
  const d = Math.max(1, Math.min(20, params.depth || 2));
  const alpha = Math.max(0.18, Math.min(0.85, (params.level || 100) / 180));
  const ox = Math.cos(rad) * d * 0.9;
  const oy = Math.sin(rad) * d * 0.9;

  const fillOverride =
    params.colorMode === 'gray'
      ? '#b8bcc4'
      : params.colorMode === 'black'
      ? '#1f2329'
      : params.colorMode === 'other'
      ? params.otherColor || '#ffffff'
      : anyObj._preEmbossVectorFill;

  target.set({
    fill: fillOverride,
    shadow: new fabric.Shadow({
      color: `rgba(0,0,0,${alpha.toFixed(2)})`,
      blur: Math.max(1, d * 1.15),
      offsetX: ox,
      offsetY: oy,
    }),
    objectCaching: false,
    noScaleCache: true,
  });
  anyObj.embossConfig = { ...params };
  anyObj.hasEffects = true;
  disableObjectCaching(target);
  target.setCoords();
  canvas.requestRenderAll();
  return target;
}

export function applyVectorPageCurl(
  canvas: fabric.Canvas,
  target: fabric.FabricObject,
  params: {
    enabled: boolean;
    corner: 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right';
    direction: 'vertical' | 'horizontal';
    paper: 'opaque' | 'transparent';
    curlColor: string;
    backgroundColor: string;
    width: number;
    height: number;
  }
): fabric.FabricObject {
  const baseline = getOrCaptureVectorBaseline(target);
  const b = baseline.bounds;
  const cw = Math.max(12, b.width * (Math.max(5, Math.min(85, params.width)) / 100) * 0.6);
  const ch = Math.max(12, b.height * (Math.max(5, Math.min(85, params.height)) / 100) * 0.6);
  const x0 = b.left;
  const y0 = b.top;
  const x1 = b.left + b.width;
  const y1 = b.top + b.height;

  let bodyPts: VectorPoint[];
  let flapPts: VectorPoint[];

  if (params.corner === 'top-right') {
    bodyPts = [
      { x: x0, y: y0 },
      { x: x1 - cw, y: y0 },
      { x: x1, y: y0 + ch },
      { x: x1, y: y1 },
      { x: x0, y: y1 },
    ];
    flapPts = [
      { x: x1 - cw, y: y0 },
      { x: x1 - cw * 0.92, y: y0 + ch * 0.92 },
      { x: x1, y: y0 + ch },
    ];
  } else if (params.corner === 'top-left') {
    bodyPts = [
      { x: x0 + cw, y: y0 },
      { x: x1, y: y0 },
      { x: x1, y: y1 },
      { x: x0, y: y1 },
      { x: x0, y: y0 + ch },
    ];
    flapPts = [
      { x: x0 + cw, y: y0 },
      { x: x0 + cw * 0.92, y: y0 + ch * 0.92 },
      { x: x0, y: y0 + ch },
    ];
  } else if (params.corner === 'bottom-left') {
    bodyPts = [
      { x: x0, y: y0 },
      { x: x1, y: y0 },
      { x: x1, y: y1 },
      { x: x0 + cw, y: y1 },
      { x: x0, y: y1 - ch },
    ];
    flapPts = [
      { x: x0, y: y1 - ch },
      { x: x0 + cw * 0.92, y: y1 - ch * 0.92 },
      { x: x0 + cw, y: y1 },
    ];
  } else {
    bodyPts = [
      { x: x0, y: y0 },
      { x: x1, y: y0 },
      { x: x1, y: y1 - ch },
      { x: x1 - cw, y: y1 },
      { x: x0, y: y1 },
    ];
    flapPts = [
      { x: x1, y: y1 - ch },
      { x: x1 - cw * 0.92, y: y1 - ch * 0.92 },
      { x: x1 - cw, y: y1 },
    ];
  }

  const bodyD = bodyPts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ') + ' Z';
  const flapD = flapPts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ') + ' Z';

  const bodyPath = new fabric.Path(bodyD, {
    fill: baseline.origFill,
    stroke: baseline.origStroke,
    strokeWidth: baseline.origStrokeWidth,
    strokeUniform: true,
    objectCaching: false,
    noScaleCache: true,
  });

  const flapPath = new fabric.Path(flapD, {
    fill: params.curlColor || '#9ca3af',
    stroke: 'rgba(0,0,0,0.35)',
    strokeWidth: 1,
    strokeUniform: true,
    shadow: new fabric.Shadow({ color: 'rgba(0,0,0,0.35)', blur: 8, offsetX: -2, offsetY: 2 }),
    objectCaching: false,
    noScaleCache: true,
  });

  const grp = new fabric.Group([bodyPath, flapPath], {
    objectCaching: false,
    noScaleCache: true,
  });
  const anyNew = grp as any;
  const anyOld = target as any;
  anyNew.pageCurlConfig = { ...params };
  anyNew.prePageCurlObjectJson = anyOld.prePageCurlObjectJson ?? baseline.origJson;
  anyNew.vectorWarpBaseline = baseline;
  anyNew.hasEffects = true;
  if (anyOld.id) anyNew.id = anyOld.id;
  anyNew.name = 'Page Curl (Vector)';
  ensureObjectId(grp, anyNew.name);
  disableObjectCaching(grp);

  const idx = canvas.getObjects().indexOf(target);
  canvas.remove(target);
  if (idx >= 0) canvas.insertAt(idx, grp);
  else canvas.add(grp);
  canvas.setActiveObject(grp);
  canvas.requestRenderAll();
  return grp;
}
