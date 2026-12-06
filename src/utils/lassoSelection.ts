import * as fabric from 'fabric';

export interface LassoPoint {
  x: number;
  y: number;
}

export function pointInPolygon(pt: LassoPoint, poly: LassoPoint[]): boolean {
  if (poly.length < 3) return false;
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i].x;
    const yi = poly[i].y;
    const xj = poly[j].x;
    const yj = poly[j].y;

    const intersect =
      yi > pt.y !== yj > pt.y &&
      pt.x < ((xj - xi) * (pt.y - yi)) / (yj - yi || 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

function orientation(p: LassoPoint, q: LassoPoint, r: LassoPoint): number {
  const val = (q.y - p.y) * (r.x - q.x) - (q.x - p.x) * (r.y - q.y);
  if (Math.abs(val) < 1e-9) return 0;
  return val > 0 ? 1 : 2;
}

function onSegment(p: LassoPoint, q: LassoPoint, r: LassoPoint): boolean {
  return (
    q.x <= Math.max(p.x, r.x) + 1e-6 &&
    q.x >= Math.min(p.x, r.x) - 1e-6 &&
    q.y <= Math.max(p.y, r.y) + 1e-6 &&
    q.y >= Math.min(p.y, r.y) - 1e-6
  );
}

export function segmentsIntersect(
  p1: LassoPoint,
  q1: LassoPoint,
  p2: LassoPoint,
  q2: LassoPoint
): boolean {
  const o1 = orientation(p1, q1, p2);
  const o2 = orientation(p1, q1, q2);
  const o3 = orientation(p2, q2, p1);
  const o4 = orientation(p2, q2, q1);

  if (o1 !== o2 && o3 !== o4) return true;
  if (o1 === 0 && onSegment(p1, p2, q1)) return true;
  if (o2 === 0 && onSegment(p1, q2, q1)) return true;
  if (o3 === 0 && onSegment(p2, p1, q2)) return true;
  if (o4 === 0 && onSegment(p2, q1, q2)) return true;
  return false;
}

function transformLocalPoint(
  lx: number,
  ly: number,
  pathOffset: { x: number; y: number } | undefined,
  matrix: fabric.TMat2D
): LassoPoint {
  const ox = pathOffset ? lx - pathOffset.x : lx;
  const oy = pathOffset ? ly - pathOffset.y : ly;
  const tp = fabric.util.transformPoint(new fabric.Point(ox, oy), matrix);
  return { x: tp.x, y: tp.y };
}

function flattenFabricPathToLoops(pathObj: fabric.Path): LassoPoint[][] {
  const cmds = ((pathObj as any).path || []) as any[][];
  const matrix = pathObj.calcTransformMatrix();
  const pathOffset = (pathObj as any).pathOffset as { x: number; y: number } | undefined;

  const loops: LassoPoint[][] = [];
  let curLoop: LassoPoint[] = [];
  let curX = 0;
  let curY = 0;
  let startX = 0;
  let startY = 0;

  const pushScene = (lx: number, ly: number) => {
    curLoop.push(transformLocalPoint(lx, ly, pathOffset, matrix));
  };

  for (const cmd of cmds) {
    const type = String(cmd[0] || '').toUpperCase();
    if (type === 'M') {
      if (curLoop.length > 0) loops.push(curLoop);
      curLoop = [];
      curX = Number(cmd[1]) || 0;
      curY = Number(cmd[2]) || 0;
      startX = curX;
      startY = curY;
      pushScene(curX, curY);
    } else if (type === 'L') {
      curX = Number(cmd[1]) || 0;
      curY = Number(cmd[2]) || 0;
      pushScene(curX, curY);
    } else if (type === 'H') {
      curX = Number(cmd[1]) || 0;
      pushScene(curX, curY);
    } else if (type === 'V') {
      curY = Number(cmd[1]) || 0;
      pushScene(curX, curY);
    } else if (type === 'Q') {
      const cx = Number(cmd[1]) || 0;
      const cy = Number(cmd[2]) || 0;
      const ex = Number(cmd[3]) || 0;
      const ey = Number(cmd[4]) || 0;
      const steps = 6;
      for (let s = 1; s <= steps; s++) {
        const t = s / steps;
        const mt = 1 - t;
        pushScene(
          mt * mt * curX + 2 * mt * t * cx + t * t * ex,
          mt * mt * curY + 2 * mt * t * cy + t * t * ey
        );
      }
      curX = ex;
      curY = ey;
    } else if (type === 'C') {
      const c1x = Number(cmd[1]) || 0;
      const c1y = Number(cmd[2]) || 0;
      const c2x = Number(cmd[3]) || 0;
      const c2y = Number(cmd[4]) || 0;
      const ex = Number(cmd[5]) || 0;
      const ey = Number(cmd[6]) || 0;
      const steps = 8;
      for (let s = 1; s <= steps; s++) {
        const t = s / steps;
        const mt = 1 - t;
        pushScene(
          mt * mt * mt * curX +
            3 * mt * mt * t * c1x +
            3 * mt * t * t * c2x +
            t * t * t * ex,
          mt * mt * mt * curY +
            3 * mt * mt * t * c1y +
            3 * mt * t * t * c2y +
            t * t * t * ey
        );
      }
      curX = ex;
      curY = ey;
    } else if (type === 'Z') {
      if (curLoop.length > 0) {
        pushScene(startX, startY);
      }
      curX = startX;
      curY = startY;
    }
  }
  if (curLoop.length > 0) loops.push(curLoop);
  return loops;
}

function extractObjectGeometry(obj: fabric.FabricObject): {
  points: LassoPoint[];
  segments: [LassoPoint, LassoPoint][];
} {
  obj.setCoords();
  const points: LassoPoint[] = [];
  const segments: [LassoPoint, LassoPoint][] = [];

  if (obj.type === 'line') {
    const line = obj as fabric.Line;
    const matrix = line.calcTransformMatrix();
    const lp = line.calcLinePoints();
    const p1 = transformLocalPoint(lp.x1, lp.y1, undefined, matrix);
    const p2 = transformLocalPoint(lp.x2, lp.y2, undefined, matrix);
    const mid = { x: (p1.x + p2.x) / 2, y: (p1.y + p2.y) / 2 };
    points.push(p1, mid, p2);
    segments.push([p1, p2]);
    return { points, segments };
  }

  if (obj.type === 'polygon' || obj.type === 'polyline') {
    const polyObj = obj as fabric.Polygon | fabric.Polyline;
    const rawPts = polyObj.points || [];
    const matrix = polyObj.calcTransformMatrix();
    const pathOffset = (polyObj as any).pathOffset as { x: number; y: number } | undefined;
    const scenePts = rawPts.map((p) => transformLocalPoint(p.x, p.y, pathOffset, matrix));
    if (scenePts.length > 0) {
      for (let i = 0; i < scenePts.length; i++) {
        const a = scenePts[i];
        points.push(a);
        const nextIdx = i + 1;
        if (nextIdx < scenePts.length) {
          const b = scenePts[nextIdx];
          points.push({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
          segments.push([a, b]);
        } else if (obj.type === 'polygon' && scenePts.length > 2) {
          const b = scenePts[0];
          points.push({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
          segments.push([a, b]);
        }
      }
      return { points, segments };
    }
  }

  if (obj.type === 'path') {
    const loops = flattenFabricPathToLoops(obj as fabric.Path);
    if (loops.length > 0) {
      for (const loop of loops) {
        for (let i = 0; i < loop.length; i++) {
          points.push(loop[i]);
          if (i + 1 < loop.length) {
            segments.push([loop[i], loop[i + 1]]);
          }
        }
      }
      return { points, segments };
    }
  }

  if (obj.type === 'circle' || obj.type === 'ellipse') {
    const rx =
      obj.type === 'circle'
        ? ((obj as fabric.Circle).radius || 0)
        : ((obj as fabric.Ellipse).rx || 0);
    const ry =
      obj.type === 'circle'
        ? ((obj as fabric.Circle).radius || 0)
        : ((obj as fabric.Ellipse).ry || 0);
    if (rx > 0 && ry > 0) {
      const matrix = obj.calcTransformMatrix();
      const count = 24;
      const ring: LassoPoint[] = [];
      for (let i = 0; i < count; i++) {
        const theta = (2 * Math.PI * i) / count;
        const tp = fabric.util.transformPoint(
          new fabric.Point(Math.cos(theta) * rx, Math.sin(theta) * ry),
          matrix
        );
        ring.push({ x: tp.x, y: tp.y });
      }
      const center = fabric.util.transformPoint(new fabric.Point(0, 0), matrix);
      points.push({ x: center.x, y: center.y }, ...ring);
      for (let i = 0; i < ring.length; i++) {
        segments.push([ring[i], ring[(i + 1) % ring.length]]);
      }
      return { points, segments };
    }
  }

  // Fallback for Rect, IText, Textbox, Image, Group, etc.: oriented corners + midpoints + center
  const coords = obj.getCoords();
  if (coords && coords.length >= 4) {
    const corners = coords.map((c) => ({ x: c.x, y: c.y }));
    let cx = 0;
    let cy = 0;
    for (let i = 0; i < corners.length; i++) {
      const a = corners[i];
      const b = corners[(i + 1) % corners.length];
      cx += a.x;
      cy += a.y;
      points.push(a, { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
      segments.push([a, b]);
    }
    points.push({ x: cx / corners.length, y: cy / corners.length });
  }
  return { points, segments };
}

export function doesObjectMatchPolygon(
  obj: fabric.FabricObject,
  poly: LassoPoint[]
): boolean {
  if (poly.length < 2) return false;

  let pMinX = Infinity;
  let pMinY = Infinity;
  let pMaxX = -Infinity;
  let pMaxY = -Infinity;
  for (const p of poly) {
    if (p.x < pMinX) pMinX = p.x;
    if (p.y < pMinY) pMinY = p.y;
    if (p.x > pMaxX) pMaxX = p.x;
    if (p.y > pMaxY) pMaxY = p.y;
  }

  obj.setCoords();
  const br = obj.getBoundingRect();
  if (
    br.left + br.width < pMinX ||
    br.left > pMaxX ||
    br.top + br.height < pMinY ||
    br.top > pMaxY
  ) {
    return false;
  }

  const { points: objPts, segments: objSegs } = extractObjectGeometry(obj);

  // Check if any point on the object is inside the closed polygon (when >= 3 vertices)
  if (poly.length >= 3) {
    for (const pt of objPts) {
      if (pointInPolygon(pt, poly)) {
        return true;
      }
    }
  }

  // Build polygon edges (closed loop if >= 3 points, single segment if 2 points)
  const polyEdges: [LassoPoint, LassoPoint][] = [];
  for (let i = 0; i < poly.length - 1; i++) {
    polyEdges.push([poly[i], poly[i + 1]]);
  }
  if (poly.length >= 3) {
    polyEdges.push([poly[poly.length - 1], poly[0]]);
  }

  for (const [ea, eb] of polyEdges) {
    for (const [oa, ob] of objSegs) {
      if (segmentsIntersect(ea, eb, oa, ob)) {
        return true;
      }
    }
  }

  // Check if any polygon vertex lies inside the object itself (e.g., tiny lasso drawn inside a big rectangle)
  for (const vp of poly) {
    if (obj.containsPoint(new fabric.Point(vp.x, vp.y))) {
      return true;
    }
  }

  return false;
}

export function collectObjectsInLassoPolygon(
  canvas: fabric.Canvas,
  poly: LassoPoint[]
): fabric.FabricObject[] {
  if (poly.length < 2) return [];
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const p of poly) {
    if (p.x < minX) minX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.x > maxX) maxX = p.x;
    if (p.y > maxY) maxY = p.y;
  }
  if (maxX - minX < 2 && maxY - minY < 2) return [];

  const matched: fabric.FabricObject[] = [];
  const objs = canvas.getObjects();
  for (let i = 0; i < objs.length; i++) {
    const obj = objs[i];
    if (!obj.selectable || obj.visible === false || (obj as any).excludeFromExport) {
      continue;
    }
    if (doesObjectMatchPolygon(obj, poly)) {
      matched.push(obj);
    }
  }
  return matched;
}
