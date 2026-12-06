import * as fabric from 'fabric';
import {
  DimAnchorRef,
  DimConstraintKind,
  DimensionalConstraint,
  GeometricConstraint,
  GeometricConstraintType,
  ParametricState,
  ParametricVariable,
  UnitType,
} from '../types';
import { ensureObjectId, getObjectLabel } from './canvasHelpers';
import { pxToUnit, unitToPx, UNITS_DATA, parseUnitToken } from './units';

export const EMPTY_PARAMETRIC_STATE: ParametricState = {
  variables: [],
  dimConstraints: [],
  geomConstraints: [],
  showConstraints: true,
};

// ============================================================================
// 1. SAFE MATHEMATICAL FORMULA PARSER (Recursive Descent, zero eval/Function)
// ============================================================================

type Token =
  | { type: 'num'; value: number }
  | { type: 'id'; value: string }
  | { type: 'op'; value: string }
  | { type: 'paren'; value: '(' | ')' }
  | { type: 'comma' };

function tokenizeFormula(expr: string, targetUnit?: UnitType): Token[] {
  const tokens: Token[] = [];
  let i = 0;
  const s = expr
    .replace(/[“”″]/g, '"')
    .replace(/[‘’′]/g, "'")
    .replace(/−/g, '-')
    .trim();
  while (i < s.length) {
    const ch = s[i];
    if (/\s/.test(ch)) {
      i++;
      continue;
    }
    if ((ch >= '0' && ch <= '9') || (ch === '.' && i + 1 < s.length && s[i + 1] >= '0' && s[i + 1] <= '9')) {
      let end = i;
      let dotCount = 0;
      while (end < s.length && ((s[end] >= '0' && s[end] <= '9') || (s[end] === '.' && dotCount === 0))) {
        if (s[end] === '.') dotCount++;
        end++;
      }
      // Scientific notation e.g. 1e-3
      if (end < s.length && (s[end] === 'e' || s[end] === 'E')) {
        let expEnd = end + 1;
        if (expEnd < s.length && (s[expEnd] === '+' || s[expEnd] === '-')) expEnd++;
        if (expEnd < s.length && s[expEnd] >= '0' && s[expEnd] <= '9') {
          while (expEnd < s.length && s[expEnd] >= '0' && s[expEnd] <= '9') expEnd++;
          end = expEnd;
        }
      }
      let num = parseFloat(s.slice(i, end));
      if (!Number.isFinite(num)) throw new Error(`Invalid number near "${s.slice(i, end)}"`);
      i = end;

      if (targetUnit) {
        let j = i;
        while (j < s.length && (s[j] === ' ' || s[j] === '\t')) j++;
        let litUnit: UnitType | null = null;
        if (j < s.length && (s[j] === '"' || s[j] === "'")) {
          litUnit = s[j] === '"' ? 'in' : 'ft';
          i = j + 1;
        } else if (j < s.length && ((s[j] >= 'a' && s[j] <= 'z') || (s[j] >= 'A' && s[j] <= 'Z'))) {
          let wordEnd = j;
          while (
            wordEnd < s.length &&
            ((s[wordEnd] >= 'a' && s[wordEnd] <= 'z') ||
              (s[wordEnd] >= 'A' && s[wordEnd] <= 'Z') ||
              (s[wordEnd] >= '0' && s[wordEnd] <= '9') ||
              s[wordEnd] === '_')
          ) {
            wordEnd++;
          }
          const candidate = s.slice(j, wordEnd);
          const nextNonSpace = s[wordEnd];
          const parsedUnit = nextNonSpace !== '(' ? parseUnitToken(candidate) : null;
          if (parsedUnit) {
            litUnit = parsedUnit;
            i = wordEnd;
          }
        }
        if (litUnit) {
          const targetPxPerUnit = (UNITS_DATA[targetUnit] || UNITS_DATA.px).pxPerUnit;
          num = unitToPx(num, litUnit) / targetPxPerUnit;
        }
      }

      tokens.push({ type: 'num', value: num });
      continue;
    }
    if ((ch >= 'a' && ch <= 'z') || (ch >= 'A' && ch <= 'Z') || ch === '_') {
      let end = i + 1;
      while (
        end < s.length &&
        ((s[end] >= 'a' && s[end] <= 'z') ||
          (s[end] >= 'A' && s[end] <= 'Z') ||
          (s[end] >= '0' && s[end] <= '9') ||
          s[end] === '_')
      ) {
        end++;
      }
      tokens.push({ type: 'id', value: s.slice(i, end) });
      i = end;
      continue;
    }
    if (ch === '+' || ch === '-' || ch === '*' || ch === '/' || ch === '%' || ch === '^') {
      tokens.push({ type: 'op', value: ch });
      i++;
      continue;
    }
    if (ch === '(' || ch === ')') {
      tokens.push({ type: 'paren', value: ch });
      i++;
      continue;
    }
    if (ch === ',') {
      tokens.push({ type: 'comma' });
      i++;
      continue;
    }
    throw new Error(`Unexpected character "${ch}"`);
  }
  return tokens;
}

const MATH_FUNCS: Record<string, (...args: number[]) => number> = {
  sqrt: (x) => Math.sqrt(x),
  abs: (x) => Math.abs(x),
  sin: (deg) => Math.sin((deg * Math.PI) / 180),
  cos: (deg) => Math.cos((deg * Math.PI) / 180),
  tan: (deg) => Math.tan((deg * Math.PI) / 180),
  asin: (x) => (Math.asin(x) * 180) / Math.PI,
  acos: (x) => (Math.acos(x) * 180) / Math.PI,
  atan: (x) => (Math.atan(x) * 180) / Math.PI,
  atan2: (y, x) => (Math.atan2(y, x) * 180) / Math.PI,
  sinr: (rad) => Math.sin(rad),
  cosr: (rad) => Math.cos(rad),
  tanr: (rad) => Math.tan(rad),
  min: (...args) => Math.min(...args),
  max: (...args) => Math.max(...args),
  round: (x, d = 0) => {
    const f = Math.pow(10, d);
    return Math.round(x * f) / f;
  },
  floor: (x) => Math.floor(x),
  ceil: (x) => Math.ceil(x),
  pow: (a, b) => Math.pow(a, b),
  log: (x) => Math.log(x),
  log10: (x) => Math.log10(x),
};

export function evaluateFormula(
  expression: string,
  env: Record<string, number>,
  targetUnit?: UnitType
): { value: number; error?: string; deps: string[] } {
  const trimmed = (expression || '').trim();
  if (!trimmed) return { value: NaN, error: 'Empty expression', deps: [] };

  try {
    const tokens = tokenizeFormula(trimmed, targetUnit);
    if (tokens.length === 0) return { value: NaN, error: 'Empty expression', deps: [] };

    let pos = 0;
    const deps = new Set<string>();
    const lowerEnv: Record<string, number> = {};
    for (const [k, v] of Object.entries(env)) {
      lowerEnv[k.toLowerCase()] = v;
    }

    const peek = (): Token | undefined => tokens[pos];
    const consume = (): Token => tokens[pos++];

    const parseExpr = (): number => parseAddSub();

    const parseAddSub = (): number => {
      let left = parseMulDiv();
      while (true) {
        const tok = peek();
        if (!tok || tok.type !== 'op' || (tok.value !== '+' && tok.value !== '-')) break;
        consume();
        const right = parseMulDiv();
        left = tok.value === '+' ? left + right : left - right;
      }
      return left;
    };

    const parseMulDiv = (): number => {
      let left = parsePower();
      while (true) {
        const tok = peek();
        if (!tok || tok.type !== 'op' || (tok.value !== '*' && tok.value !== '/' && tok.value !== '%')) break;
        consume();
        const right = parsePower();
        if (tok.value === '*') left *= right;
        else if (tok.value === '/') {
          if (Math.abs(right) < 1e-12) throw new Error('Division by zero');
          left /= right;
        } else {
          left %= right;
        }
      }
      return left;
    };

    const parsePower = (): number => {
      const base = parseUnary();
      const tok = peek();
      if (tok && tok.type === 'op' && tok.value === '^') {
        consume();
        const exp = parsePower();
        return Math.pow(base, exp);
      }
      return base;
    };

    const parseUnary = (): number => {
      const tok = peek();
      if (tok && tok.type === 'op' && (tok.value === '-' || tok.value === '+')) {
        consume();
        const val = parseUnary();
        return tok.value === '-' ? -val : val;
      }
      return parsePrimary();
    };

    const parsePrimary = (): number => {
      const tok = peek();
      if (!tok) throw new Error('Unexpected end of expression');
      if (tok.type === 'num') {
        consume();
        return tok.value;
      }
      if (tok.type === 'paren' && tok.value === '(') {
        consume();
        const val = parseExpr();
        const close = peek();
        if (!close || close.type !== 'paren' || close.value !== ')') {
          throw new Error('Missing closing parenthesis ")"');
        }
        consume();
        return val;
      }
      if (tok.type === 'id') {
        consume();
        const name = tok.value;
        const lower = name.toLowerCase();

        // Function call
        const nextTok = peek();
        if (nextTok && nextTok.type === 'paren' && nextTok.value === '(') {
          consume();
          const args: number[] = [];
          const argCheck = peek();
          if (!(argCheck && argCheck.type === 'paren' && argCheck.value === ')')) {
            args.push(parseExpr());
            while (peek()?.type === 'comma') {
              consume();
              args.push(parseExpr());
            }
          }
          const close = peek();
          if (!close || close.type !== 'paren' || close.value !== ')') {
            throw new Error(`Missing ")" in ${name}(...)`);
          }
          consume();
          const fn = MATH_FUNCS[lower];
          if (!fn) throw new Error(`Unknown function "${name}"`);
          const res = fn(...args);
          if (!Number.isFinite(res)) throw new Error(`Math error in ${name}(...)`);
          return res;
        }

        if (lower === 'pi') return Math.PI;
        if (lower === 'e') return Math.E;

        deps.add(name);
        if (name in env && Number.isFinite(env[name])) return env[name];
        if (lower in lowerEnv && Number.isFinite(lowerEnv[lower])) return lowerEnv[lower];
        throw new Error(`Unknown variable "${name}"`);
      }
      throw new Error('Invalid syntax');
    };

    const result = parseExpr();
    if (pos < tokens.length) {
      throw new Error('Unexpected trailing tokens');
    }
    if (!Number.isFinite(result)) {
      throw new Error('Result is not a finite number');
    }
    return { value: result, deps: Array.from(deps) };
  } catch (err: any) {
    return { value: NaN, error: err?.message || 'Formula error', deps: [] };
  }
}

export function evaluateParametricExpressions(
  state: ParametricState,
  docUnit?: UnitType
): ParametricState {
  const vars = state.variables.map((v) => ({ ...v }));
  const dims = state.dimConstraints.map((d) => ({ ...d }));

  const env: Record<string, number> = {};
  const maxPasses = vars.length + dims.length + 3;

  // Evaluate from scratch without pre-seeding stale/error values
  const varLastRes = new Map<string, { value: number; error?: string }>();
  const dimLastRes = new Map<string, { value: number; error?: string }>();

  for (let pass = 0; pass < maxPasses; pass++) {
    let changed = false;
    for (const v of vars) {
      const varTargetUnit: UnitType | undefined =
        v.unit && v.unit in UNITS_DATA ? (v.unit as UnitType) : v.unit === 'deg' || v.unit === 'scalar' ? undefined : docUnit;
      const res = evaluateFormula(v.expression, env, varTargetUnit);
      varLastRes.set(v.id, res);
      if (!res.error && Number.isFinite(res.value)) {
        if (env[v.name] !== res.value) changed = true;
        env[v.name] = res.value;
      } else {
        if (v.name in env) {
          delete env[v.name];
          changed = true;
        }
      }
    }
    for (const d of dims) {
      const dimTargetUnit: UnitType | undefined = d.kind === 'angular' ? undefined : docUnit;
      const res = evaluateFormula(d.expression, env, dimTargetUnit);
      dimLastRes.set(d.id, res);
      if (!res.error && Number.isFinite(res.value)) {
        if (env[d.name] !== res.value) changed = true;
        env[d.name] = res.value;
      } else {
        if (d.name in env) {
          delete env[d.name];
          changed = true;
        }
      }
    }
    if (!changed) break;
  }

  let stateChanged = false;
  for (let i = 0; i < vars.length; i++) {
    const v = vars[i];
    const orig = state.variables[i];
    const res = varLastRes.get(v.id);
    if (res && !res.error && Number.isFinite(res.value)) {
      v.value = res.value;
      v.error = undefined;
    } else {
      v.error = res?.error || 'Formula error';
    }
    if (v.value !== orig.value || v.error !== orig.error) stateChanged = true;
  }
  for (let i = 0; i < dims.length; i++) {
    const d = dims[i];
    const orig = state.dimConstraints[i];
    const res = dimLastRes.get(d.id);
    if (res && !res.error && Number.isFinite(res.value)) {
      d.value = res.value;
      d.error = undefined;
    } else {
      d.error = res?.error || 'Formula error';
    }
    if (d.value !== orig.value || d.error !== orig.error) stateChanged = true;
  }

  if (!stateChanged) return state;

  return {
    ...state,
    variables: vars,
    dimConstraints: dims,
  };
}

// ============================================================================
// 2. CANVAS OBJECT GEOMETRY HELPERS
// ============================================================================

export function findObjectById(canvas: fabric.Canvas, id: string): fabric.FabricObject | null {
  for (const obj of canvas.getObjects()) {
    if ((obj as any).id === id) return obj;
    if (obj.type === 'activeselection' && typeof (obj as fabric.ActiveSelection).getObjects === 'function') {
      for (const child of (obj as fabric.ActiveSelection).getObjects()) {
        if ((child as any).id === id) return child;
      }
    }
  }
  return null;
}

export function withUnwrappedActiveSelection<T>(
  canvas: fabric.Canvas,
  fn: () => T
): T {
  const active = canvas.getActiveObject();
  if (!active || active.type !== 'activeselection') {
    return fn();
  }
  const sel = active as fabric.ActiveSelection;
  const selectedObjs = [...sel.getObjects()];
  canvas.discardActiveObject();
  try {
    return fn();
  } finally {
    const alive = selectedObjs.filter((o) => canvas.getObjects().includes(o));
    if (alive.length > 1) {
      const newSel = new fabric.ActiveSelection(alive, { canvas });
      canvas.setActiveObject(newSel);
      newSel.setCoords();
    } else if (alive.length === 1) {
      canvas.setActiveObject(alive[0]);
      alive[0].setCoords();
    }
    canvas.requestRenderAll();
  }
}

export function getLineEndpointsScene(line: fabric.Line): {
  p1: { x: number; y: number };
  p2: { x: number; y: number };
} {
  line.setCoords();
  const matrix = line.calcTransformMatrix();
  const lp = line.calcLinePoints();
  const pt1 = fabric.util.transformPoint(new fabric.Point(lp.x1, lp.y1), matrix);
  const pt2 = fabric.util.transformPoint(new fabric.Point(lp.x2, lp.y2), matrix);
  return { p1: { x: pt1.x, y: pt1.y }, p2: { x: pt2.x, y: pt2.y } };
}

export function setLineEndpointsScene(
  line: fabric.Line,
  p1: { x: number; y: number },
  p2: { x: number; y: number }
) {
  let lp1 = new fabric.Point(p1.x, p1.y);
  let lp2 = new fabric.Point(p2.x, p2.y);
  if (line.group) {
    const inv = fabric.util.invertTransform(line.group.calcTransformMatrix());
    lp1 = fabric.util.transformPoint(lp1, inv);
    lp2 = fabric.util.transformPoint(lp2, inv);
  }
  line.set({
    angle: 0,
    scaleX: 1,
    scaleY: 1,
    flipX: false,
    flipY: false,
    skewX: 0,
    skewY: 0,
    x1: lp1.x,
    y1: lp1.y,
    x2: lp2.x,
    y2: lp2.y,
  });
  line.setCoords();
}

export interface ObjectMetrics {
  id: string;
  label: string;
  type: string;
  center: { x: number; y: number };
  width: number;
  height: number;
  radius: number;
  length: number;
  angle: number;
  p1?: { x: number; y: number };
  p2?: { x: number; y: number };
}

export function getObjectMetrics(obj: fabric.FabricObject): ObjectMetrics {
  const id = ensureObjectId(obj);
  if (typeof obj.setCoords === 'function') obj.setCoords();
  const center = obj.getCenterPoint ? obj.getCenterPoint() : new fabric.Point(obj.left || 0, obj.top || 0);

  if (obj.type === 'line') {
    const { p1, p2 } = getLineEndpointsScene(obj as fabric.Line);
    const dx = p2.x - p1.x;
    const dy = p2.y - p1.y;
    const len = Math.hypot(dx, dy);
    let ang = (Math.atan2(dy, dx) * 180) / Math.PI;
    if (ang < 0) ang += 360;
    return {
      id,
      label: getObjectLabel(obj),
      type: obj.type || 'line',
      center: { x: (p1.x + p2.x) / 2, y: (p1.y + p2.y) / 2 },
      width: Math.abs(dx),
      height: Math.abs(dy),
      radius: len / 2,
      length: len,
      angle: ang,
      p1,
      p2,
    };
  }

  const scaling = typeof obj.getObjectScaling === 'function'
    ? obj.getObjectScaling()
    : { x: obj.scaleX || 1, y: obj.scaleY || 1 };
  const w = Math.max(1, (obj.width || 0) * Math.abs(scaling.x || 1));
  const h = Math.max(1, (obj.height || 0) * Math.abs(scaling.y || 1));
  const r = obj.type === 'circle'
    ? ((obj as fabric.Circle).radius || w / 2) * Math.abs(scaling.x || 1)
    : Math.max(w, h) / 2;
  const totalAng = typeof obj.getTotalAngle === 'function' ? obj.getTotalAngle() : (obj.angle || 0);

  return {
    id,
    label: getObjectLabel(obj),
    type: obj.type || 'object',
    center: { x: center.x, y: center.y },
    width: w,
    height: h,
    radius: r,
    length: Math.hypot(w, h),
    angle: ((totalAng % 360) + 360) % 360,
  };
}

export function setObjectCenter(obj: fabric.FabricObject, cx: number, cy: number) {
  let targetPt = new fabric.Point(cx, cy);
  if (obj.group) {
    const inv = fabric.util.invertTransform(obj.group.calcTransformMatrix());
    targetPt = fabric.util.transformPoint(targetPt, inv);
  }
  obj.setPositionByOrigin(targetPt, 'center', 'center');
  obj.setCoords();
}

export function setObjectDimensionsPx(
  obj: fabric.FabricObject,
  targetW: number | null,
  targetH: number | null,
  keepCenter = true
) {
  const prevCenterScene = obj.getCenterPoint();
  if (obj.type === 'line') {
    const { p1, p2 } = getLineEndpointsScene(obj as fabric.Line);
    const cx = (p1.x + p2.x) / 2;
    const cy = (p1.y + p2.y) / 2;
    const dx = p2.x - p1.x;
    const dy = p2.y - p1.y;
    const curLen = Math.hypot(dx, dy) || 1;
    let nx = dx;
    let ny = dy;
    if (targetW !== null && targetH !== null) {
      // Scale to target length = targetW
      const ux = dx / curLen;
      const uy = dy / curLen;
      nx = ux * targetW;
      ny = uy * targetW;
    } else if (targetW !== null) {
      const sign = dx >= 0 ? 1 : -1;
      nx = sign * Math.max(0, targetW);
    } else if (targetH !== null) {
      const sign = dy >= 0 ? 1 : -1;
      ny = sign * Math.max(0, targetH);
    }
    if (Math.hypot(nx, ny) < 1) {
      if (targetW !== null && targetW > 0) nx = targetW;
      else if (targetH !== null && targetH > 0) ny = targetH;
      else nx = 2;
    }
    if (keepCenter) {
      setLineEndpointsScene(
        obj as fabric.Line,
        { x: cx - nx / 2, y: cy - ny / 2 },
        { x: cx + nx / 2, y: cy + ny / 2 }
      );
    } else {
      setLineEndpointsScene(obj as fabric.Line, p1, { x: p1.x + nx, y: p1.y + ny });
    }
    return;
  }

  const groupScaleX = obj.group ? Math.abs(obj.group.getObjectScaling().x || 1) : 1;
  const groupScaleY = obj.group ? Math.abs(obj.group.getObjectScaling().y || 1) : 1;
  const adjW = targetW !== null ? targetW / groupScaleX : null;
  const adjH = targetH !== null ? targetH / groupScaleY : null;

  if (obj.type === 'circle') {
    const circ = obj as fabric.Circle;
    const size = Math.max(2, adjW ?? adjH ?? ((circ.radius || 20) * 2 * (obj.scaleX || 1)));
    circ.set({ radius: size / 2, scaleX: 1, scaleY: 1 });
  } else if (obj.type === 'ellipse') {
    const ell = obj as fabric.Ellipse;
    const curW = (ell.rx || 20) * 2 * (obj.scaleX || 1);
    const curH = (ell.ry || 20) * 2 * (obj.scaleY || 1);
    const nextW = Math.max(2, adjW ?? curW);
    const nextH = Math.max(2, adjH ?? curH);
    ell.set({ rx: nextW / 2, ry: nextH / 2, scaleX: 1, scaleY: 1 });
  } else if (obj.type === 'rect') {
    const curW = (obj.width || 10) * (obj.scaleX || 1);
    const curH = (obj.height || 10) * (obj.scaleY || 1);
    obj.set({
      width: Math.max(2, adjW ?? curW),
      height: Math.max(2, adjH ?? curH),
      scaleX: 1,
      scaleY: 1,
    });
  } else {
    const baseW = Math.max(1, obj.width || 1);
    const baseH = Math.max(1, obj.height || 1);
    if (adjW !== null) obj.set('scaleX', Math.max(0.02, adjW / baseW));
    if (adjH !== null) obj.set('scaleY', Math.max(0.02, adjH / baseH));
  }

  if (keepCenter) {
    setObjectCenter(obj, prevCenterScene.x, prevCenterScene.y);
  } else {
    obj.setCoords();
  }
}

export function setObjectAngleDeg(obj: fabric.FabricObject, angleDeg: number) {
  if (obj.type === 'line') {
    const { p1, p2 } = getLineEndpointsScene(obj as fabric.Line);
    const len = Math.hypot(p2.x - p1.x, p2.y - p1.y) || 1;
    const cx = (p1.x + p2.x) / 2;
    const cy = (p1.y + p2.y) / 2;
    const rad = (angleDeg * Math.PI) / 180;
    const hx = (Math.cos(rad) * len) / 2;
    const hy = (Math.sin(rad) * len) / 2;
    setLineEndpointsScene(
      obj as fabric.Line,
      { x: cx - hx, y: cy - hy },
      { x: cx + hx, y: cy + hy }
    );
    return;
  }
  const prevCenterScene = obj.getCenterPoint();
  const groupAng = obj.group ? obj.group.getTotalAngle() : 0;
  obj.set('angle', angleDeg - groupAng);
  setObjectCenter(obj, prevCenterScene.x, prevCenterScene.y);
}

function snapNormalizedCoord(n: number): number {
  if (Math.abs(n) < 1e-4) return 0;
  if (Math.abs(n - 0.5) < 1e-4) return 0.5;
  if (Math.abs(n + 0.5) < 1e-4) return -0.5;
  return n;
}

export function encodeDimAnchorRef(
  obj: fabric.FabricObject | null,
  pt: { x: number; y: number },
  snapLabel?: string
): DimAnchorRef {
  if (!obj) {
    return { worldX: pt.x, worldY: pt.y, snapLabel };
  }
  const objectId = ensureObjectId(obj);
  if (obj.type === 'line') {
    const { p1, p2 } = getLineEndpointsScene(obj as fabric.Line);
    const vx = p2.x - p1.x;
    const vy = p2.y - p1.y;
    const lenSq = vx * vx + vy * vy;
    const t = lenSq > 1e-6 ? ((pt.x - p1.x) * vx + (pt.y - p1.y) * vy) / lenSq : 0.5;
    return {
      objectId,
      nx: snapNormalizedCoord(t - 0.5),
      ny: 0,
      worldX: pt.x,
      worldY: pt.y,
      snapLabel,
    };
  }
  const m = getObjectMetrics(obj);
  const rad = (-m.angle * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const dx = pt.x - m.center.x;
  const dy = pt.y - m.center.y;
  const lx = dx * cos - dy * sin;
  const ly = dx * sin + dy * cos;
  return {
    objectId,
    nx: snapNormalizedCoord(m.width > 1e-4 ? lx / m.width : 0),
    ny: snapNormalizedCoord(m.height > 1e-4 ? ly / m.height : 0),
    worldX: pt.x,
    worldY: pt.y,
    snapLabel,
  };
}

export function resolveDimAnchorScene(
  canvas: fabric.Canvas,
  anchor: DimAnchorRef
): { x: number; y: number } {
  if (!anchor.objectId) {
    return { x: anchor.worldX, y: anchor.worldY };
  }
  const obj = findObjectById(canvas, anchor.objectId);
  if (!obj) {
    return { x: anchor.worldX, y: anchor.worldY };
  }
  const m = getObjectMetrics(obj);
  if (obj.type === 'line' && m.p1 && m.p2) {
    const t = (anchor.nx ?? 0) + 0.5;
    return {
      x: m.p1.x + (m.p2.x - m.p1.x) * t,
      y: m.p1.y + (m.p2.y - m.p1.y) * t,
    };
  }
  const lx = (anchor.nx ?? 0) * m.width;
  const ly = (anchor.ny ?? 0) * m.height;
  const rad = (m.angle * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  return {
    x: m.center.x + lx * cos - ly * sin,
    y: m.center.y + lx * sin + ly * cos,
  };
}

function getAnchorPoints(obj: fabric.FabricObject): { x: number; y: number }[] {
  const m = getObjectMetrics(obj);
  if (obj.type === 'line' && m.p1 && m.p2) {
    return [m.p1, m.p2, m.center];
  }
  const hw = m.width / 2;
  const hh = m.height / 2;
  const rad = (m.angle * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const rot = (dx: number, dy: number) => ({
    x: m.center.x + dx * cos - dy * sin,
    y: m.center.y + dx * sin + dy * cos,
  });
  if (obj.type === 'circle' || obj.type === 'ellipse') {
    return [m.center, rot(hw, 0), rot(-hw, 0), rot(0, hh), rot(0, -hh)];
  }
  return [
    m.center,
    rot(-hw, -hh),
    rot(hw, -hh),
    rot(hw, hh),
    rot(-hw, hh),
    rot(0, -hh),
    rot(hw, 0),
    rot(0, hh),
    rot(-hw, 0),
  ];
}

function getDirectionalSupportRadius(
  obj: fabric.FabricObject,
  m: ObjectMetrics,
  ux: number,
  uy: number
): number {
  if (obj.type === 'circle') return m.radius;
  const rad = (m.angle * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const lx = ux * cos + uy * sin;
  const ly = -ux * sin + uy * cos;
  const rx = m.width / 2;
  const ry = m.height / 2;
  if (obj.type === 'ellipse') {
    return Math.hypot(rx * lx, ry * ly);
  }
  return Math.abs(lx) * rx + Math.abs(ly) * ry;
}

function normalizeAngleDiff(target: number, ref: number): number {
  let d = target - ref;
  while (d > 180) d -= 360;
  while (d < -180) d += 360;
  return d;
}

function nearestParallelAngle(angleToMatch: number, currentAngle: number): number {
  const a1 = angleToMatch;
  const a2 = (angleToMatch + 180) % 360;
  return Math.abs(normalizeAngleDiff(a1, currentAngle)) <= Math.abs(normalizeAngleDiff(a2, currentAngle))
    ? a1
    : a2;
}

function nearestPerpAngle(angleToMatch: number, currentAngle: number): number {
  const a1 = (angleToMatch + 90) % 360;
  const a2 = (angleToMatch + 270) % 360;
  return Math.abs(normalizeAngleDiff(a1, currentAngle)) <= Math.abs(normalizeAngleDiff(a2, currentAngle))
    ? a1
    : a2;
}

// ============================================================================
// 3. CONSTRAINT & FORMULA SOLVER
// ============================================================================

export function pruneOrphanedConstraints(canvas: fabric.Canvas, state: ParametricState): ParametricState {
  const existingIds = new Set<string>();
  for (const o of canvas.getObjects()) {
    if ((o as any).id) existingIds.add((o as any).id);
    if (o.type === 'activeselection' && typeof (o as fabric.ActiveSelection).getObjects === 'function') {
      for (const child of (o as fabric.ActiveSelection).getObjects()) {
        if ((child as any).id) existingIds.add((child as any).id);
      }
    }
  }
  const dimConstraints = state.dimConstraints.filter((d) =>
    d.objectIds.length > 0 && d.objectIds.every((id) => existingIds.has(id))
  );
  const geomConstraints = state.geomConstraints.filter((g) => {
    const minReq = g.type === 'horizontal' || g.type === 'vertical' || g.type === 'fix' ? 1 : 2;
    return g.objectIds.length >= minReq && g.objectIds.every((id) => existingIds.has(id));
  });
  if (
    dimConstraints.length === state.dimConstraints.length &&
    geomConstraints.length === state.geomConstraints.length
  ) {
    return state;
  }
  return { ...state, dimConstraints, geomConstraints };
}

interface OrientedFrame {
  ux: number;
  uy: number;
  vx: number;
  vy: number;
}

interface ProjectedBounds {
  uMin: number;
  uMax: number;
  vMin: number;
  vMax: number;
}

interface FlushSeam {
  idA: string;
  idB: string;
  axis: 'u' | 'v';
  dir: 1 | -1; // +1 => B is on +axis side of A (A.max ≈ B.min)
  frameDeg: number;
}

function getCanonicalFrameDeg(angleDeg: number): number {
  let a = ((angleDeg % 90) + 90) % 90;
  if (a > 45) a -= 90;
  return Math.abs(a) < 0.5 ? 0 : a;
}

function getFrameFromDeg(frameDeg: number): OrientedFrame {
  const rad = (frameDeg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  return { ux: cos, uy: sin, vx: -sin, vy: cos };
}

function getObjectCornersScene(obj: fabric.FabricObject): { x: number; y: number }[] {
  const m = getObjectMetrics(obj);
  if (obj.type === 'line' && m.p1 && m.p2) {
    return [m.p1, m.p2];
  }
  const hw = m.width / 2;
  const hh = m.height / 2;
  const rad = (m.angle * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const rot = (dx: number, dy: number) => ({
    x: m.center.x + dx * cos - dy * sin,
    y: m.center.y + dx * sin + dy * cos,
  });
  return [rot(-hw, -hh), rot(hw, -hh), rot(hw, hh), rot(-hw, hh)];
}

function projectObjectBounds(obj: fabric.FabricObject, frame: OrientedFrame): ProjectedBounds {
  const pts = getObjectCornersScene(obj);
  let uMin = Infinity;
  let uMax = -Infinity;
  let vMin = Infinity;
  let vMax = -Infinity;
  for (const p of pts) {
    const u = p.x * frame.ux + p.y * frame.uy;
    const v = p.x * frame.vx + p.y * frame.vy;
    if (u < uMin) uMin = u;
    if (u > uMax) uMax = u;
    if (v < vMin) vMin = v;
    if (v > vMax) vMax = v;
  }
  return { uMin, uMax, vMin, vMax };
}

function detectCoincidentSpec(
  objA: fabric.FabricObject,
  objB: fabric.FabricObject,
  idA: string,
  idB: string,
  tolPx: number,
  allowOverlapRatio = 0
): {
  coincidentSeam?: GeometricConstraint['coincidentSeam'];
  coincidentAnchors?: GeometricConstraint['coincidentAnchors'];
} {
  const mA = getObjectMetrics(objA);
  const mB = getObjectMetrics(objB);

  if (objA.type !== 'line' && objB.type !== 'line') {
    const frameA = getCanonicalFrameDeg(mA.angle);
    const frameB = getCanonicalFrameDeg(mB.angle);
    if (Math.abs(normalizeAngleDiff(frameA, frameB)) <= 3 && Math.abs(frameA) <= 2) {
      const frame = getFrameFromDeg(0);
      const bA = projectObjectBounds(objA, frame);
      const bB = projectObjectBounds(objB, frame);
      const uOverlap = Math.min(bA.uMax, bB.uMax) - Math.max(bA.uMin, bB.uMin);
      const vOverlap = Math.min(bA.vMax, bB.vMax) - Math.max(bA.vMin, bB.vMin);
      const maxUOverlap = Math.max(tolPx, Math.min(bA.uMax - bA.uMin, bB.uMax - bB.uMin) * allowOverlapRatio);
      const maxVOverlap = Math.max(tolPx, Math.min(bA.vMax - bA.vMin, bB.vMax - bB.vMin) * allowOverlapRatio);

      const dRightLeft = Math.abs(bA.uMax - bB.uMin);
      const dLeftRight = Math.abs(bB.uMax - bA.uMin);
      const dBottomTop = Math.abs(bA.vMax - bB.vMin);
      const dTopBottom = Math.abs(bB.vMax - bA.vMin);

      const xCand =
        vOverlap > 2 && uOverlap <= maxUOverlap
          ? Math.min(dRightLeft, dLeftRight)
          : Infinity;
      const yCand =
        uOverlap > 2 && vOverlap <= maxVOverlap
          ? Math.min(dBottomTop, dTopBottom)
          : Infinity;

      if (xCand <= tolPx && xCand <= yCand) {
        const dir: 1 | -1 = dRightLeft <= dLeftRight ? 1 : -1;
        const alignOrth: 'min' | 'center' | 'max' | 'none' =
          Math.abs(bA.vMin - bB.vMin) <= 4
            ? 'min'
            : Math.abs(bA.vMax - bB.vMax) <= 4
            ? 'max'
            : Math.abs((bA.vMin + bA.vMax) / 2 - (bB.vMin + bB.vMax) / 2) <= 4
            ? 'center'
            : 'none';
        return { coincidentSeam: { idA, idB, axis: 'x', dir, alignOrth } };
      }
      if (yCand <= tolPx) {
        const dir: 1 | -1 = dBottomTop <= dTopBottom ? 1 : -1;
        const alignOrth: 'min' | 'center' | 'max' | 'none' =
          Math.abs(bA.uMin - bB.uMin) <= 4
            ? 'min'
            : Math.abs(bA.uMax - bB.uMax) <= 4
            ? 'max'
            : Math.abs((bA.uMin + bA.uMax) / 2 - (bB.uMin + bB.uMax) / 2) <= 4
            ? 'center'
            : 'none';
        return { coincidentSeam: { idA, idB, axis: 'y', dir, alignOrth } };
      }
    }
  }

  const ptsA = getAnchorPoints(objA);
  const ptsB = getAnchorPoints(objB);
  let bestDist = Infinity;
  let idxA = 0;
  let idxB = 0;
  for (let i = 0; i < ptsA.length; i++) {
    for (let j = 0; j < ptsB.length; j++) {
      const d = Math.hypot(ptsA[i].x - ptsB[j].x, ptsA[i].y - ptsB[j].y);
      if (d < bestDist) {
        bestDist = d;
        idxA = i;
        idxB = j;
      }
    }
  }
  return { coincidentAnchors: { idA, idxA, idB, idxB } };
}

function collectCanvasParametricObjects(canvas: fabric.Canvas): fabric.FabricObject[] {
  const result: fabric.FabricObject[] = [];
  for (const o of canvas.getObjects()) {
    if (o.type === 'activeselection' && typeof (o as fabric.ActiveSelection).getObjects === 'function') {
      for (const child of (o as fabric.ActiveSelection).getObjects()) {
        if (child.visible !== false && !(child as any).excludeFromExport && !(child as any).isDimension) {
          result.push(child);
        }
      }
    } else if (o.visible !== false && !(o as any).excludeFromExport && !(o as any).isDimension) {
      result.push(o);
    }
  }
  return result;
}

function detectFlushSeams(canvas: fabric.Canvas, state: ParametricState): FlushSeam[] {
  const objs = collectCanvasParametricObjects(canvas);
  const seams: FlushSeam[] = [];
  const seenKey = new Set<string>();

  const pairKey = (a: string, b: string) => (a < b ? `${a}|${b}` : `${b}|${a}`);

  const concentricPairs = new Set<string>();
  const twoObjDistPairs = new Set<string>();
  for (const gc of state.geomConstraints) {
    if (!gc.enabled) continue;
    if (gc.type === 'concentric') {
      for (let i = 0; i < gc.objectIds.length; i++) {
        for (let j = i + 1; j < gc.objectIds.length; j++) {
          concentricPairs.add(pairKey(gc.objectIds[i], gc.objectIds[j]));
        }
      }
    }
  }
  for (const dim of state.dimConstraints) {
    if (dim.objectIds.length >= 2 && dim.kind !== 'angular') {
      twoObjDistPairs.add(pairKey(dim.objectIds[0], dim.objectIds[1]));
    }
  }

  // Merge explicit coincidentSeam constraints first
  for (const gc of state.geomConstraints) {
    if (!gc.enabled || gc.type !== 'coincident' || !gc.coincidentSeam) continue;
    const cs = gc.coincidentSeam;
    const objA = findObjectById(canvas, cs.idA);
    if (!objA) continue;
    const frameDeg = getCanonicalFrameDeg(getObjectMetrics(objA).angle);
    const axis: 'u' | 'v' = cs.axis === 'x' ? 'u' : 'v';
    const seam: FlushSeam =
      cs.dir === 1
        ? { idA: cs.idA, idB: cs.idB, axis, dir: 1, frameDeg }
        : { idA: cs.idB, idB: cs.idA, axis, dir: 1, frameDeg };
    const k = `${seam.idA}->${seam.idB}:${seam.axis}`;
    if (!seenKey.has(k)) {
      seenKey.add(k);
      seams.push(seam);
    }
  }

  const metricsCache = objs.map((o) => ({
    obj: o,
    id: ensureObjectId(o),
    m: getObjectMetrics(o),
    stroke: Number((o as any).strokeWidth) || 0,
  }));

  for (let i = 0; i < metricsCache.length; i++) {
    for (let j = i + 1; j < metricsCache.length; j++) {
      const A = metricsCache[i];
      const B = metricsCache[j];
      if (A.id === B.id) continue;
      const pk = pairKey(A.id, B.id);
      if (concentricPairs.has(pk) || twoObjDistPairs.has(pk)) continue;
      if (Math.hypot(A.m.center.x - B.m.center.x, A.m.center.y - B.m.center.y) <= 2) continue;
      if (A.obj.type === 'line' && B.obj.type === 'line') continue;

      const frameA = getCanonicalFrameDeg(A.m.angle);
      const frameB = getCanonicalFrameDeg(B.m.angle);
      if (Math.abs(normalizeAngleDiff(frameA, frameB)) > 2.5) continue;

      const frame = getFrameFromDeg(frameA);
      const bA = projectObjectBounds(A.obj, frame);
      const bB = projectObjectBounds(B.obj, frame);
      const tol = Math.min(6, Math.max(2.5, (A.stroke + B.stroke) * 0.6 + 1.5));

      const uOverlap = Math.min(bA.uMax, bB.uMax) - Math.max(bA.uMin, bB.uMin);
      const vOverlap = Math.min(bA.vMax, bB.vMax) - Math.max(bA.vMin, bB.vMin);

      if (vOverlap > 2 && uOverlap <= tol) {
        if (Math.abs(bA.uMax - bB.uMin) <= tol) {
          const k = `${A.id}->${B.id}:u`;
          if (!seenKey.has(k)) {
            seenKey.add(k);
            seams.push({ idA: A.id, idB: B.id, axis: 'u', dir: 1, frameDeg: frameA });
          }
        } else if (Math.abs(bB.uMax - bA.uMin) <= tol) {
          const k = `${B.id}->${A.id}:u`;
          if (!seenKey.has(k)) {
            seenKey.add(k);
            seams.push({ idA: B.id, idB: A.id, axis: 'u', dir: 1, frameDeg: frameA });
          }
        }
      }

      if (uOverlap > 2 && vOverlap <= tol) {
        if (Math.abs(bA.vMax - bB.vMin) <= tol) {
          const k = `${A.id}->${B.id}:v`;
          if (!seenKey.has(k)) {
            seenKey.add(k);
            seams.push({ idA: A.id, idB: B.id, axis: 'v', dir: 1, frameDeg: frameA });
          }
        } else if (Math.abs(bB.vMax - bA.vMin) <= tol) {
          const k = `${B.id}->${A.id}:v`;
          if (!seenKey.has(k)) {
            seenKey.add(k);
            seams.push({ idA: B.id, idB: A.id, axis: 'v', dir: 1, frameDeg: frameA });
          }
        }
      }
    }
  }

  return seams;
}

function getDirectedSeamNeighbors(
  seams: FlushSeam[],
  fromId: string,
  axis: 'u' | 'v',
  dir: 1 | -1,
  frameDeg: number
): string[] {
  const out: string[] = [];
  for (const s of seams) {
    if (s.axis !== axis) continue;
    if (Math.abs(normalizeAngleDiff(s.frameDeg, frameDeg)) > 2.5) continue;
    if (s.idA === fromId && s.dir === dir) out.push(s.idB);
    else if (s.idB === fromId && s.dir === -dir) out.push(s.idA);
  }
  return out;
}

function isSeamChainFixed(
  seams: FlushSeam[],
  startId: string,
  axis: 'u' | 'v',
  dir: 1 | -1,
  frameDeg: number,
  fixedIds: Set<string>
): boolean {
  const visited = new Set<string>([startId]);
  const queue: string[] = getDirectedSeamNeighbors(seams, startId, axis, dir, frameDeg);
  while (queue.length > 0) {
    const cur = queue.shift()!;
    if (visited.has(cur)) continue;
    visited.add(cur);
    if (fixedIds.has(cur)) return true;
    for (const nxt of getDirectedSeamNeighbors(seams, cur, axis, dir, frameDeg)) {
      if (!visited.has(nxt)) queue.push(nxt);
    }
  }
  return false;
}

function shiftSeamChainAlongAxis(
  canvas: fabric.Canvas,
  seams: FlushSeam[],
  startId: string,
  axis: 'u' | 'v',
  dir: 1 | -1,
  deltaScalar: number,
  frameDeg: number,
  fixedIds: Set<string>,
  symmetricPairs: Set<string>,
  excludeIds?: Set<string>
): boolean {
  if (Math.abs(deltaScalar) < 1e-4) return false;
  const frame = getFrameFromDeg(frameDeg);
  const dx = deltaScalar * (axis === 'u' ? frame.ux : frame.vx);
  const dy = deltaScalar * (axis === 'u' ? frame.uy : frame.vy);

  const visited = new Set<string>([startId]);
  if (excludeIds) {
    for (const ex of excludeIds) visited.add(ex);
  }
  const queue: string[] = getDirectedSeamNeighbors(seams, startId, axis, dir, frameDeg);
  let shiftedAny = false;

  while (queue.length > 0) {
    const curId = queue.shift()!;
    if (visited.has(curId)) continue;
    visited.add(curId);
    if (fixedIds.has(curId)) continue;
    const pairKey = startId < curId ? `${startId}|${curId}` : `${curId}|${startId}`;
    if (symmetricPairs.has(pairKey)) continue;

    const target = findObjectById(canvas, curId);
    if (!target) continue;
    const c = target.getCenterPoint();
    setObjectCenter(target, c.x + dx, c.y + dy);
    shiftedAny = true;

    for (const nxt of getDirectedSeamNeighbors(seams, curId, axis, dir, frameDeg)) {
      if (!visited.has(nxt)) queue.push(nxt);
    }
  }

  return shiftedAny;
}

function resizeObjectPreservingSeams(
  canvas: fabric.Canvas,
  obj: fabric.FabricObject,
  targetW: number | null,
  targetH: number | null,
  seams: FlushSeam[],
  fixedIds: Set<string>,
  symmetricPairs: Set<string>,
  symmetricAxisPartners: { id: string; axisMode?: 'vertical' | 'horizontal' | 'object'; axisPos?: number; otherId: string }[]
) {
  if (obj.type === 'line') {
    setObjectDimensionsPx(obj, targetW, targetH, true);
    return;
  }

  const objId = ensureObjectId(obj);
  const m0 = getObjectMetrics(obj);
  const frameDeg = getCanonicalFrameDeg(m0.angle);
  const frame = getFrameFromDeg(frameDeg);
  const before = projectObjectBounds(obj, frame);

  setObjectDimensionsPx(obj, targetW, targetH, true);
  const after = projectObjectBounds(obj, frame);

  const hasNegU = getDirectedSeamNeighbors(seams, objId, 'u', -1, frameDeg).length > 0;
  const hasPosU = getDirectedSeamNeighbors(seams, objId, 'u', 1, frameDeg).length > 0;
  const hasNegV = getDirectedSeamNeighbors(seams, objId, 'v', -1, frameDeg).length > 0;
  const hasPosV = getDirectedSeamNeighbors(seams, objId, 'v', 1, frameDeg).length > 0;

  const isObjFixed = fixedIds.has(objId);
  let shiftU = 0;
  let shiftV = 0;

  if (!isObjFixed) {
    if (Math.abs((after.uMax - after.uMin) - (before.uMax - before.uMin)) > 1e-4 && (hasNegU || hasPosU)) {
      const negBlocked = isSeamChainFixed(seams, objId, 'u', -1, frameDeg, fixedIds);
      const posBlocked = isSeamChainFixed(seams, objId, 'u', 1, frameDeg, fixedIds);

      // Check if obj touches a symmetric mirror axis at uMin or uMax
      let symAnchorPosU = false;
      let symAnchorNegU = false;
      for (const sp of symmetricAxisPartners) {
        if (sp.axisMode === 'vertical' && sp.axisPos !== undefined && Math.abs(frameDeg) < 2) {
          if (Math.abs(before.uMax - sp.axisPos) <= 4) symAnchorPosU = true;
          else if (Math.abs(before.uMin - sp.axisPos) <= 4) symAnchorNegU = true;
        }
      }

      if (symAnchorPosU && !posBlocked) {
        shiftU = before.uMax - after.uMax;
      } else if (symAnchorNegU && !negBlocked) {
        shiftU = before.uMin - after.uMin;
      } else if (posBlocked && !negBlocked) {
        shiftU = before.uMax - after.uMax;
      } else {
        shiftU = before.uMin - after.uMin;
      }
    }

    if (Math.abs((after.vMax - after.vMin) - (before.vMax - before.vMin)) > 1e-4 && (hasNegV || hasPosV)) {
      const negBlocked = isSeamChainFixed(seams, objId, 'v', -1, frameDeg, fixedIds);
      const posBlocked = isSeamChainFixed(seams, objId, 'v', 1, frameDeg, fixedIds);

      let symAnchorPosV = false;
      let symAnchorNegV = false;
      for (const sp of symmetricAxisPartners) {
        if (sp.axisMode === 'horizontal' && sp.axisPos !== undefined && Math.abs(frameDeg) < 2) {
          if (Math.abs(before.vMax - sp.axisPos) <= 4) symAnchorPosV = true;
          else if (Math.abs(before.vMin - sp.axisPos) <= 4) symAnchorNegV = true;
        }
      }

      if (symAnchorPosV && !posBlocked) {
        shiftV = before.vMax - after.vMax;
      } else if (symAnchorNegV && !negBlocked) {
        shiftV = before.vMin - after.vMin;
      } else if (posBlocked && !negBlocked) {
        shiftV = before.vMax - after.vMax;
      } else {
        shiftV = before.vMin - after.vMin;
      }
    }
  }

  if (Math.abs(shiftU) > 1e-4 || Math.abs(shiftV) > 1e-4) {
    const c = obj.getCenterPoint();
    const dx = shiftU * frame.ux + shiftV * frame.vx;
    const dy = shiftU * frame.uy + shiftV * frame.vy;
    setObjectCenter(obj, c.x + dx, c.y + dy);
  }

  const finalBounds = projectObjectBounds(obj, frame);
  const deltaNegU = finalBounds.uMin - before.uMin;
  const deltaPosU = finalBounds.uMax - before.uMax;
  const deltaNegV = finalBounds.vMin - before.vMin;
  const deltaPosV = finalBounds.vMax - before.vMax;

  if (hasNegU && Math.abs(deltaNegU) > 1e-4) {
    shiftSeamChainAlongAxis(canvas, seams, objId, 'u', -1, deltaNegU, frameDeg, fixedIds, symmetricPairs);
  }
  if (hasPosU && Math.abs(deltaPosU) > 1e-4) {
    shiftSeamChainAlongAxis(canvas, seams, objId, 'u', 1, deltaPosU, frameDeg, fixedIds, symmetricPairs);
  }
  if (hasNegV && Math.abs(deltaNegV) > 1e-4) {
    shiftSeamChainAlongAxis(canvas, seams, objId, 'v', -1, deltaNegV, frameDeg, fixedIds, symmetricPairs);
  }
  if (hasPosV && Math.abs(deltaPosV) > 1e-4) {
    shiftSeamChainAlongAxis(canvas, seams, objId, 'v', 1, deltaPosV, frameDeg, fixedIds, symmetricPairs);
  }
}

function runParametricSolverCore(
  canvas: fabric.Canvas,
  nextState: ParametricState,
  unit: UnitType,
  options?: { movedObjectId?: string; movedObjectIds?: string[]; iterations?: number }
): boolean {
  const movedSet = new Set<string>(options?.movedObjectIds || []);
  if (options?.movedObjectId) movedSet.add(options.movedObjectId);
  const iterations = options?.iterations ?? 10;
  let mutated = false;

  const fixedIds = new Set<string>();
  const symmetricPairs = new Set<string>();
  const symByObj = new Map<
    string,
    { id: string; axisMode?: 'vertical' | 'horizontal' | 'object'; axisPos?: number; otherId: string }[]
  >();
  for (const gc of nextState.geomConstraints) {
    if (!gc.enabled) continue;
    if (gc.type === 'fix') {
      for (const id of gc.objectIds) fixedIds.add(id);
    } else if (gc.type === 'symmetric' && gc.objectIds.length >= 2) {
      const a = gc.objectIds[0];
      const b = gc.objectIds[1];
      symmetricPairs.add(a < b ? `${a}|${b}` : `${b}|${a}`);
      if (!symByObj.has(a)) symByObj.set(a, []);
      if (!symByObj.has(b)) symByObj.set(b, []);
      symByObj.get(a)!.push({ id: gc.id, axisMode: gc.axisMode, axisPos: gc.axisPos, otherId: b });
      symByObj.get(b)!.push({ id: gc.id, axisMode: gc.axisMode, axisPos: gc.axisPos, otherId: a });
    }
  }

  const singleDconObjIds = new Set<string>();
  for (const dim of nextState.dimConstraints) {
    if (!dim.error && Number.isFinite(dim.value) && dim.objectIds.length === 1) {
      singleDconObjIds.add(dim.objectIds[0]);
    }
  }

  // Snapshot pre-solve touching/parallel seams so expanding shapes push adjacent panels cleanly
  const seams = detectFlushSeams(canvas, nextState);

  for (let iter = 0; iter < iterations; iter++) {
    let iterChanged = false;

    // A. Enforce Dimensional Constraints (DCON)
    for (const dim of nextState.dimConstraints) {
      if (dim.error || !Number.isFinite(dim.value)) continue;

      if (dim.anchors && dim.anchors.length === 2) {
        const [a1, a2] = dim.anchors;
        const rawTargetPx = unitToPx(Math.abs(dim.value), unit);

        // Case 1: Both anchors belong to the same object (resize span between picked points)
        if (a1.objectId && a1.objectId === a2.objectId) {
          const obj = findObjectById(canvas, a1.objectId);
          if (!obj) continue;
          const m = getObjectMetrics(obj);
          const symPartners = symByObj.get(m.id) || [];

          if (obj.type === 'line') {
            const dn = Math.abs((a2.nx ?? 0) - (a1.nx ?? 0));
            if (dn < 1e-4) continue;
            if (dim.kind === 'aligned') {
              const targetLen = Math.max(2, rawTargetPx / dn);
              if (Math.abs(m.length - targetLen) > 0.25) {
                setObjectDimensionsPx(obj, targetLen, targetLen, true);
                iterChanged = true;
              }
            } else if (dim.kind === 'horizontal') {
              const targetW = Math.max(0, rawTargetPx / dn);
              if (Math.abs(m.width - targetW) > 0.25) {
                setObjectDimensionsPx(obj, targetW, null, true);
                iterChanged = true;
              }
            } else if (dim.kind === 'vertical') {
              const targetH = Math.max(0, rawTargetPx / dn);
              if (Math.abs(m.height - targetH) > 0.25) {
                setObjectDimensionsPx(obj, null, targetH, true);
                iterChanged = true;
              }
            }
            continue;
          }

          const rad = (m.angle * Math.PI) / 180;
          const cos = Math.cos(rad);
          const sin = Math.sin(rad);
          const dnxRaw = (a2.nx ?? 0) - (a1.nx ?? 0);
          const dnyRaw = (a2.ny ?? 0) - (a1.ny ?? 0);
          const dnx = Math.abs(dnxRaw);
          const dny = Math.abs(dnyRaw);
          const p1 = resolveDimAnchorScene(canvas, a1);
          const p2 = resolveDimAnchorScene(canvas, a2);
          const dxScene = p2.x - p1.x;
          const dyScene = p2.y - p1.y;
          const distScene = Math.hypot(dxScene, dyScene);

          if (obj.type === 'circle') {
            const curDist =
              dim.kind === 'horizontal'
                ? Math.abs(dxScene)
                : dim.kind === 'vertical'
                ? Math.abs(dyScene)
                : distScene;
            if (curDist > 1e-4) {
              const nextD = Math.max(2, m.width * (rawTargetPx / curDist));
              if (Math.abs(nextD - m.width) > 0.25) {
                resizeObjectPreservingSeams(canvas, obj, nextD, nextD, seams, fixedIds, symmetricPairs, symPartners);
                iterChanged = true;
              }
            }
            continue;
          }

          if (dim.kind === 'horizontal') {
            const cW = Math.abs(dnxRaw * cos);
            const cH = Math.abs(dnyRaw * sin);
            if (cW > 1e-4 && cH <= 1e-3) {
              const targetW = Math.max(2, rawTargetPx / cW);
              if (Math.abs(m.width - targetW) > 0.25) {
                resizeObjectPreservingSeams(canvas, obj, targetW, null, seams, fixedIds, symmetricPairs, symPartners);
                iterChanged = true;
              }
            } else if (cH > 1e-4 && cW <= 1e-3) {
              const targetH = Math.max(2, rawTargetPx / cH);
              if (Math.abs(m.height - targetH) > 0.25) {
                resizeObjectPreservingSeams(canvas, obj, null, targetH, seams, fixedIds, symmetricPairs, symPartners);
                iterChanged = true;
              }
            } else if (Math.abs(dxScene) > 1e-4 && Math.abs(Math.abs(dxScene) - rawTargetPx) > 0.25) {
              const scale = rawTargetPx / Math.abs(dxScene);
              resizeObjectPreservingSeams(
                canvas,
                obj,
                Math.max(2, m.width * scale),
                Math.max(2, m.height * scale),
                seams,
                fixedIds,
                symmetricPairs,
                symPartners
              );
              iterChanged = true;
            }
          } else if (dim.kind === 'vertical') {
            const cH = Math.abs(dnyRaw * cos);
            const cW = Math.abs(dnxRaw * sin);
            if (cH > 1e-4 && cW <= 1e-3) {
              const targetH = Math.max(2, rawTargetPx / cH);
              if (Math.abs(m.height - targetH) > 0.25) {
                resizeObjectPreservingSeams(canvas, obj, null, targetH, seams, fixedIds, symmetricPairs, symPartners);
                iterChanged = true;
              }
            } else if (cW > 1e-4 && cH <= 1e-3) {
              const targetW = Math.max(2, rawTargetPx / cW);
              if (Math.abs(m.width - targetW) > 0.25) {
                resizeObjectPreservingSeams(canvas, obj, targetW, null, seams, fixedIds, symmetricPairs, symPartners);
                iterChanged = true;
              }
            } else if (Math.abs(dyScene) > 1e-4 && Math.abs(Math.abs(dyScene) - rawTargetPx) > 0.25) {
              const scale = rawTargetPx / Math.abs(dyScene);
              resizeObjectPreservingSeams(
                canvas,
                obj,
                Math.max(2, m.width * scale),
                Math.max(2, m.height * scale),
                seams,
                fixedIds,
                symmetricPairs,
                symPartners
              );
              iterChanged = true;
            }
          } else if (dim.kind === 'aligned') {
            if (dnx > 1e-4 && dny <= 1e-3) {
              const targetW = Math.max(2, rawTargetPx / dnx);
              if (Math.abs(m.width - targetW) > 0.25) {
                resizeObjectPreservingSeams(canvas, obj, targetW, null, seams, fixedIds, symmetricPairs, symPartners);
                iterChanged = true;
              }
            } else if (dny > 1e-4 && dnx <= 1e-3) {
              const targetH = Math.max(2, rawTargetPx / dny);
              if (Math.abs(m.height - targetH) > 0.25) {
                resizeObjectPreservingSeams(canvas, obj, null, targetH, seams, fixedIds, symmetricPairs, symPartners);
                iterChanged = true;
              }
            } else if (distScene > 1e-4 && Math.abs(distScene - rawTargetPx) > 0.25) {
              const scale = rawTargetPx / distScene;
              resizeObjectPreservingSeams(
                canvas,
                obj,
                Math.max(2, m.width * scale),
                Math.max(2, m.height * scale),
                seams,
                fixedIds,
                symmetricPairs,
                symPartners
              );
              iterChanged = true;
            }
          }
          continue;
        }

        // Case 2: Anchors between 2 different objects, or 1 object and a fixed world/page point
        let refAnchor: DimAnchorRef = a1;
        let movAnchor: DimAnchorRef = a2;
        if (a1.objectId && a2.objectId && a1.objectId !== a2.objectId) {
          if (fixedIds.has(a2.objectId) && !fixedIds.has(a1.objectId)) {
            [refAnchor, movAnchor] = [a2, a1];
          } else if (movedSet.has(a2.objectId) && !movedSet.has(a1.objectId) && !fixedIds.has(a1.objectId)) {
            [refAnchor, movAnchor] = [a2, a1];
          }
        } else if (a1.objectId && !a2.objectId) {
          [refAnchor, movAnchor] = [a2, a1];
        }

        if (!movAnchor.objectId) continue;
        const movObj = findObjectById(canvas, movAnchor.objectId);
        if (!movObj) continue;
        const refObj = refAnchor.objectId ? findObjectById(canvas, refAnchor.objectId) : null;
        if (refAnchor.objectId && !refObj) continue;

        const pRef = resolveDimAnchorScene(canvas, refAnchor);
        const pMov = resolveDimAnchorScene(canvas, movAnchor);
        const mMov = getObjectMetrics(movObj);
        const mRef = refObj ? getObjectMetrics(refObj) : null;

        let shiftX = 0;
        let shiftY = 0;

        if (dim.kind === 'horizontal') {
          const fallbackSign = mRef && mMov.center.x < mRef.center.x ? -1 : 1;
          const sign = Math.abs(pMov.x - pRef.x) > 0.5 ? (pMov.x >= pRef.x ? 1 : -1) : fallbackSign;
          const desiredX = pRef.x + sign * rawTargetPx;
          shiftX = desiredX - pMov.x;
        } else if (dim.kind === 'vertical') {
          const fallbackSign = mRef && mMov.center.y < mRef.center.y ? -1 : 1;
          const sign = Math.abs(pMov.y - pRef.y) > 0.5 ? (pMov.y >= pRef.y ? 1 : -1) : fallbackSign;
          const desiredY = pRef.y + sign * rawTargetPx;
          shiftY = desiredY - pMov.y;
        } else if (dim.kind === 'aligned') {
          const curDx = pMov.x - pRef.x;
          const curDy = pMov.y - pRef.y;
          const curDist = Math.hypot(curDx, curDy);
          let ux = 1;
          let uy = 0;
          if (curDist > 1e-4) {
            ux = curDx / curDist;
            uy = curDy / curDist;
          } else if (mRef) {
            const cdx = mMov.center.x - mRef.center.x;
            const cdy = mMov.center.y - mRef.center.y;
            const cLen = Math.hypot(cdx, cdy);
            if (cLen > 1e-4) {
              ux = cdx / cLen;
              uy = cdy / cLen;
            }
          }
          shiftX = pRef.x + ux * rawTargetPx - pMov.x;
          shiftY = pRef.y + uy * rawTargetPx - pMov.y;
        }

        if (Math.hypot(shiftX, shiftY) > 0.25) {
          setObjectCenter(movObj, mMov.center.x + shiftX, mMov.center.y + shiftY);
          const frameDeg = getCanonicalFrameDeg(mMov.angle);
          if (Math.abs(frameDeg) <= 2) {
            const excl = refAnchor.objectId ? new Set<string>([refAnchor.objectId]) : undefined;
            if (Math.abs(shiftX) > 0.25) {
              shiftSeamChainAlongAxis(
                canvas,
                seams,
                movAnchor.objectId,
                'u',
                shiftX > 0 ? 1 : -1,
                shiftX,
                frameDeg,
                fixedIds,
                symmetricPairs,
                excl
              );
            }
            if (Math.abs(shiftY) > 0.25) {
              shiftSeamChainAlongAxis(
                canvas,
                seams,
                movAnchor.objectId,
                'v',
                shiftY > 0 ? 1 : -1,
                shiftY,
                frameDeg,
                fixedIds,
                symmetricPairs,
                excl
              );
            }
          }
          iterChanged = true;
        }
        continue;
      }

      if (dim.objectIds.length === 1) {
        const obj = findObjectById(canvas, dim.objectIds[0]);
        if (!obj) continue;
        const m = getObjectMetrics(obj);
        const symPartners = symByObj.get(m.id) || [];

        if (dim.kind === 'angular') {
          if (Math.abs(normalizeAngleDiff(dim.value, m.angle)) > 0.05) {
            setObjectAngleDeg(obj, dim.value);
            iterChanged = true;
          }
          continue;
        }

        const rawTargetPx = unitToPx(Math.abs(dim.value), unit);
        const targetPx = obj.type === 'line' ? Math.max(0, rawTargetPx) : Math.max(2, rawTargetPx);
        if (dim.kind === 'horizontal') {
          if (Math.abs(m.width - targetPx) > 0.25) {
            resizeObjectPreservingSeams(canvas, obj, targetPx, null, seams, fixedIds, symmetricPairs, symPartners);
            iterChanged = true;
          }
        } else if (dim.kind === 'vertical') {
          if (Math.abs(m.height - targetPx) > 0.25) {
            resizeObjectPreservingSeams(canvas, obj, null, targetPx, seams, fixedIds, symmetricPairs, symPartners);
            iterChanged = true;
          }
        } else if (dim.kind === 'aligned') {
          if (obj.type === 'line') {
            const lineLen = Math.max(2, rawTargetPx);
            if (Math.abs(m.length - lineLen) > 0.25) {
              setObjectDimensionsPx(obj, lineLen, lineLen, true);
              iterChanged = true;
            }
          } else if (Math.abs(m.width - targetPx) > 0.25) {
            resizeObjectPreservingSeams(canvas, obj, targetPx, null, seams, fixedIds, symmetricPairs, symPartners);
            iterChanged = true;
          }
        } else if (dim.kind === 'radius') {
          const diamPx = Math.max(2, rawTargetPx * 2);
          if (Math.abs(m.width - diamPx) > 0.25 || Math.abs(m.height - diamPx) > 0.25) {
            resizeObjectPreservingSeams(canvas, obj, diamPx, diamPx, seams, fixedIds, symmetricPairs, symPartners);
            iterChanged = true;
          }
        } else if (dim.kind === 'diameter') {
          const diamPx = Math.max(2, rawTargetPx);
          if (Math.abs(m.width - diamPx) > 0.25 || Math.abs(m.height - diamPx) > 0.25) {
            resizeObjectPreservingSeams(canvas, obj, diamPx, diamPx, seams, fixedIds, symmetricPairs, symPartners);
            iterChanged = true;
          }
        }
      } else if (dim.objectIds.length >= 2) {
        let objA = findObjectById(canvas, dim.objectIds[0]);
        let objB = findObjectById(canvas, dim.objectIds[1]);
        if (!objA || !objB) continue;
        const aId = (objA as any).id;
        const bId = (objB as any).id;
        // Respect Fix constraints first, otherwise let moved object drive
        if (fixedIds.has(bId) && !fixedIds.has(aId)) {
          [objA, objB] = [objB, objA];
        } else if (movedSet.has(bId) && !movedSet.has(aId) && !fixedIds.has(aId)) {
          [objA, objB] = [objB, objA];
        }
        const mA = getObjectMetrics(objA);
        const mB = getObjectMetrics(objB);

        if (dim.kind === 'angular') {
          const desiredAngle = (mA.angle + dim.value) % 360;
          if (Math.abs(normalizeAngleDiff(desiredAngle, mB.angle)) > 0.05) {
            setObjectAngleDeg(objB, desiredAngle);
            iterChanged = true;
          }
          continue;
        }

        const targetPx = unitToPx(dim.value, unit);
        if (dim.kind === 'horizontal') {
          const sign = mB.center.x >= mA.center.x ? 1 : -1;
          const desiredX = mA.center.x + sign * Math.abs(targetPx);
          if (Math.abs(mB.center.x - desiredX) > 0.25) {
            setObjectCenter(objB, desiredX, mB.center.y);
            iterChanged = true;
          }
        } else if (dim.kind === 'vertical') {
          const sign = mB.center.y >= mA.center.y ? 1 : -1;
          const desiredY = mA.center.y + sign * Math.abs(targetPx);
          if (Math.abs(mB.center.y - desiredY) > 0.25) {
            setObjectCenter(objB, mB.center.x, desiredY);
            iterChanged = true;
          }
        } else if (dim.kind === 'aligned') {
          const dx = mB.center.x - mA.center.x;
          const dy = mB.center.y - mA.center.y;
          const curDist = Math.hypot(dx, dy);
          const ux = curDist > 1e-4 ? dx / curDist : 1;
          const uy = curDist > 1e-4 ? dy / curDist : 0;
          const desiredX = mA.center.x + ux * Math.abs(targetPx);
          const desiredY = mA.center.y + uy * Math.abs(targetPx);
          if (Math.hypot(mB.center.x - desiredX, mB.center.y - desiredY) > 0.25) {
            setObjectCenter(objB, desiredX, desiredY);
            iterChanged = true;
          }
        }
      }
    }

    // B. Enforce Geometric Constraints (GCON)
    for (const gc of nextState.geomConstraints) {
      if (!gc.enabled || gc.objectIds.length === 0) continue;

      if (gc.type === 'fix') {
        const obj = findObjectById(canvas, gc.objectIds[0]);
        if (!obj) continue;
        if (gc.fixedCenterX !== undefined && gc.fixedCenterY !== undefined) {
          const curCenter = obj.getCenterPoint();
          if (Math.hypot(curCenter.x - gc.fixedCenterX, curCenter.y - gc.fixedCenterY) > 0.2) {
            setObjectCenter(obj, gc.fixedCenterX, gc.fixedCenterY);
            iterChanged = true;
          }
        } else if (gc.fixedLeft !== undefined && gc.fixedTop !== undefined) {
          if (Math.abs((obj.left || 0) - gc.fixedLeft) > 0.2 || Math.abs((obj.top || 0) - gc.fixedTop) > 0.2) {
            obj.set({ left: gc.fixedLeft, top: gc.fixedTop });
            obj.setCoords();
            iterChanged = true;
          }
        }
        continue;
      }

      if (gc.type === 'horizontal') {
        for (const id of gc.objectIds) {
          const obj = findObjectById(canvas, id);
          if (!obj) continue;
          const m = getObjectMetrics(obj);
          const targetAng = nearestParallelAngle(0, m.angle);
          if (Math.abs(normalizeAngleDiff(targetAng, m.angle)) > 0.05) {
            setObjectAngleDeg(obj, targetAng);
            iterChanged = true;
          }
        }
        continue;
      }

      if (gc.type === 'vertical') {
        for (const id of gc.objectIds) {
          const obj = findObjectById(canvas, id);
          if (!obj) continue;
          const m = getObjectMetrics(obj);
          const targetAng = nearestParallelAngle(90, m.angle);
          if (Math.abs(normalizeAngleDiff(targetAng, m.angle)) > 0.05) {
            setObjectAngleDeg(obj, targetAng);
            iterChanged = true;
          }
        }
        continue;
      }

      if (gc.objectIds.length < 2) continue;

      if (gc.type === 'symmetric') {
        let objA = findObjectById(canvas, gc.objectIds[0]);
        let objB = findObjectById(canvas, gc.objectIds[1]);
        if (!objA || !objB) continue;
        const aId = (objA as any).id;
        const bId = (objB as any).id;
        if (fixedIds.has(bId) && !fixedIds.has(aId)) {
          [objA, objB] = [objB, objA];
        } else if (movedSet.has(bId) && !movedSet.has(aId) && !fixedIds.has(aId)) {
          [objA, objB] = [objB, objA];
        } else if (singleDconObjIds.has(bId) && !singleDconObjIds.has(aId) && !fixedIds.has(aId)) {
          [objA, objB] = [objB, objA];
        }
        const mA = getObjectMetrics(objA);
        const mB = getObjectMetrics(objB);

        const axisObj = gc.objectIds[2] ? findObjectById(canvas, gc.objectIds[2]) : null;
        if (axisObj && axisObj.type === 'line') {
          const { p1, p2 } = getLineEndpointsScene(axisObj as fabric.Line);
          const vx = p2.x - p1.x;
          const vy = p2.y - p1.y;
          const lenSq = vx * vx + vy * vy || 1;
          const t = ((mA.center.x - p1.x) * vx + (mA.center.y - p1.y) * vy) / lenSq;
          const footX = p1.x + t * vx;
          const footY = p1.y + t * vy;
          const mirX = 2 * footX - mA.center.x;
          const mirY = 2 * footY - mA.center.y;
          const axisAng = (Math.atan2(vy, vx) * 180) / Math.PI;
          const targetAng = 2 * axisAng - mA.angle;
          const sizeDiff =
            objA.type === 'line' && objB.type === 'line'
              ? Math.abs(mB.length - mA.length) > 0.3
              : Math.abs(mB.width - mA.width) > 0.3 || Math.abs(mB.height - mA.height) > 0.3;
          if (
            Math.hypot(mB.center.x - mirX, mB.center.y - mirY) > 0.25 ||
            Math.abs(normalizeAngleDiff(targetAng, mB.angle)) > 0.1 ||
            sizeDiff
          ) {
            if (objA.type === 'line' && objB.type === 'line') {
              setObjectDimensionsPx(objB, mA.length, mA.length, true);
            } else {
              setObjectDimensionsPx(objB, mA.width, mA.height, true);
            }
            setObjectAngleDeg(objB, targetAng);
            setObjectCenter(objB, mirX, mirY);
            iterChanged = true;
          }
        } else {
          const axisPos = gc.axisPos ?? (mA.center.x + mB.center.x) / 2;
          const isHorizMirror = gc.axisMode === 'horizontal';
          const mirX = isHorizMirror ? mA.center.x : 2 * axisPos - mA.center.x;
          const mirY = isHorizMirror ? 2 * axisPos - mA.center.y : mA.center.y;
          const rawMirAng = isHorizMirror ? -mA.angle : 180 - mA.angle;
          const targetAng =
            objA.type === 'rect' || objA.type === 'circle' || objA.type === 'ellipse'
              ? -mA.angle
              : rawMirAng;
          const sizeDiff =
            objA.type === 'line' && objB.type === 'line'
              ? Math.abs(mB.length - mA.length) > 0.3
              : Math.abs(mB.width - mA.width) > 0.3 || Math.abs(mB.height - mA.height) > 0.3;
          if (
            Math.hypot(mB.center.x - mirX, mB.center.y - mirY) > 0.25 ||
            Math.abs(normalizeAngleDiff(targetAng, mB.angle)) > 0.1 ||
            sizeDiff
          ) {
            if (objA.type === 'line' && objB.type === 'line') {
              setObjectDimensionsPx(objB, mA.length, mA.length, true);
            } else {
              setObjectDimensionsPx(objB, mA.width, mA.height, true);
            }
            setObjectAngleDeg(objB, targetAng);
            setObjectCenter(objB, mirX, mirY);
            iterChanged = true;
          }
        }
        continue;
      }

      // Multi-object constraints: prioritize fixed object, then moved/edited object, then DCON-driven object
      let refId = gc.objectIds[0];
      const fixedInGroup = gc.objectIds.find((id) => fixedIds.has(id));
      const movedInGroup = gc.objectIds.find((id) => movedSet.has(id));
      const dconInGroup =
        gc.type === 'equal' || gc.type === 'parallel' || gc.type === 'perpendicular'
          ? gc.objectIds.find((id) => singleDconObjIds.has(id))
          : undefined;
      if (fixedInGroup) {
        refId = fixedInGroup;
      } else if (movedInGroup) {
        refId = movedInGroup;
      } else if (dconInGroup) {
        refId = dconInGroup;
      }
      const refObj = findObjectById(canvas, refId);
      if (!refObj) continue;
      const mRef = getObjectMetrics(refObj);

      for (const otherId of gc.objectIds) {
        if (otherId === refId) continue;
        if (fixedIds.has(otherId) && !fixedIds.has(refId)) continue;
        const otherObj = findObjectById(canvas, otherId);
        if (!otherObj) continue;
        const mOther = getObjectMetrics(otherObj);
        const otherSymPartners = symByObj.get(otherId) || [];

        if (gc.type === 'concentric') {
          if (Math.hypot(mOther.center.x - mRef.center.x, mOther.center.y - mRef.center.y) > 0.2) {
            setObjectCenter(otherObj, mRef.center.x, mRef.center.y);
            iterChanged = true;
          }
        } else if (gc.type === 'parallel') {
          const targetAng = nearestParallelAngle(mRef.angle, mOther.angle);
          if (Math.abs(normalizeAngleDiff(targetAng, mOther.angle)) > 0.05) {
            setObjectAngleDeg(otherObj, targetAng);
            iterChanged = true;
          }
        } else if (gc.type === 'perpendicular') {
          const targetAng = nearestPerpAngle(mRef.angle, mOther.angle);
          if (Math.abs(normalizeAngleDiff(targetAng, mOther.angle)) > 0.05) {
            setObjectAngleDeg(otherObj, targetAng);
            iterChanged = true;
          }
        } else if (gc.type === 'equal') {
          if (refObj.type === 'line' && otherObj.type === 'line') {
            if (Math.abs(mOther.length - mRef.length) > 0.25) {
              setObjectDimensionsPx(otherObj, mRef.length, mRef.length, true);
              iterChanged = true;
            }
          } else if (refObj.type === 'circle' || otherObj.type === 'circle') {
            const targetD = mRef.radius * 2;
            if (Math.abs(mOther.width - targetD) > 0.25 || Math.abs(mOther.height - targetD) > 0.25) {
              resizeObjectPreservingSeams(
                canvas,
                otherObj,
                targetD,
                targetD,
                seams,
                fixedIds,
                symmetricPairs,
                otherSymPartners
              );
              iterChanged = true;
            }
          } else {
            if (Math.abs(mOther.width - mRef.width) > 0.25 || Math.abs(mOther.height - mRef.height) > 0.25) {
              resizeObjectPreservingSeams(
                canvas,
                otherObj,
                mRef.width,
                mRef.height,
                seams,
                fixedIds,
                symmetricPairs,
                otherSymPartners
              );
              iterChanged = true;
            }
          }
        } else if (gc.type === 'tangent') {
          // Circle/Ellipse/Rect <-> Line tangency OR Circle/Ellipse <-> Circle/Ellipse tangency
          if (refObj.type === 'line' && otherObj.type !== 'line' && mRef.p1 && mRef.p2) {
            const vx = mRef.p2.x - mRef.p1.x;
            const vy = mRef.p2.y - mRef.p1.y;
            const len = Math.hypot(vx, vy) || 1;
            const nx = -vy / len;
            const ny = vx / len;
            const signedDist = (mOther.center.x - mRef.p1.x) * nx + (mOther.center.y - mRef.p1.y) * ny;
            const sign = signedDist >= 0 ? 1 : -1;
            const supportR = getDirectionalSupportRadius(otherObj, mOther, nx, ny);
            const diff = signedDist - sign * supportR;
            if (Math.abs(diff) > 0.25) {
              setObjectCenter(otherObj, mOther.center.x - nx * diff, mOther.center.y - ny * diff);
              iterChanged = true;
            }
          } else if (otherObj.type === 'line' && refObj.type !== 'line' && mOther.p1 && mOther.p2) {
            const vx = mOther.p2.x - mOther.p1.x;
            const vy = mOther.p2.y - mOther.p1.y;
            const len = Math.hypot(vx, vy) || 1;
            const nx = -vy / len;
            const ny = vx / len;
            const signedDist = (mRef.center.x - mOther.p1.x) * nx + (mRef.center.y - mOther.p1.y) * ny;
            const sign = signedDist >= 0 ? 1 : -1;
            const supportR = getDirectionalSupportRadius(refObj, mRef, nx, ny);
            const diff = signedDist - sign * supportR;
            if (Math.abs(diff) > 0.25) {
              setLineEndpointsScene(
                otherObj as fabric.Line,
                { x: mOther.p1.x + nx * diff, y: mOther.p1.y + ny * diff },
                { x: mOther.p2.x + nx * diff, y: mOther.p2.y + ny * diff }
              );
              iterChanged = true;
            }
          } else {
            const dx = mOther.center.x - mRef.center.x;
            const dy = mOther.center.y - mRef.center.y;
            const curDist = Math.hypot(dx, dy);
            const ux = curDist > 1e-4 ? dx / curDist : 1;
            const uy = curDist > 1e-4 ? dy / curDist : 0;
            const rA = getDirectionalSupportRadius(refObj, mRef, ux, uy);
            const rB = getDirectionalSupportRadius(otherObj, mOther, ux, uy);
            const targetDist = rA + rB;
            if (Math.abs(curDist - targetDist) > 0.25) {
              setObjectCenter(
                otherObj,
                mRef.center.x + ux * targetDist,
                mRef.center.y + uy * targetDist
              );
              iterChanged = true;
            }
          }
        } else if (gc.type === 'coincident') {
          const cs = gc.coincidentSeam;
          const ca = gc.coincidentAnchors;
          if (
            cs &&
            ((cs.idA === refId && cs.idB === otherId) || (cs.idB === refId && cs.idA === otherId))
          ) {
            const effDir: 1 | -1 = cs.idA === refId ? cs.dir : ((-cs.dir) as 1 | -1);
            const frameDeg = getCanonicalFrameDeg(mRef.angle);
            const frame = getFrameFromDeg(frameDeg);
            const bRef = projectObjectBounds(refObj, frame);
            const bOther = projectObjectBounds(otherObj, frame);
            let shiftU = 0;
            let shiftV = 0;
            if (cs.axis === 'x') {
              const targetEdge = effDir === 1 ? bRef.uMax : bRef.uMin;
              const curEdge = effDir === 1 ? bOther.uMin : bOther.uMax;
              shiftU = targetEdge - curEdge;
              if (cs.alignOrth === 'min') shiftV = bRef.vMin - bOther.vMin;
              else if (cs.alignOrth === 'max') shiftV = bRef.vMax - bOther.vMax;
              else if (cs.alignOrth === 'center') {
                shiftV = (bRef.vMin + bRef.vMax) / 2 - (bOther.vMin + bOther.vMax) / 2;
              }
            } else {
              const targetEdge = effDir === 1 ? bRef.vMax : bRef.vMin;
              const curEdge = effDir === 1 ? bOther.vMin : bOther.vMax;
              shiftV = targetEdge - curEdge;
              if (cs.alignOrth === 'min') shiftU = bRef.uMin - bOther.uMin;
              else if (cs.alignOrth === 'max') shiftU = bRef.uMax - bOther.uMax;
              else if (cs.alignOrth === 'center') {
                shiftU = (bRef.uMin + bRef.uMax) / 2 - (bOther.uMin + bOther.uMax) / 2;
              }
            }
            const dx = shiftU * frame.ux + shiftV * frame.vx;
            const dy = shiftU * frame.uy + shiftV * frame.vy;
            if (Math.hypot(dx, dy) > 0.25) {
              setObjectCenter(otherObj, mOther.center.x + dx, mOther.center.y + dy);
              const excl = new Set<string>([refId]);
              if (Math.abs(shiftU) > 0.25) {
                shiftSeamChainAlongAxis(
                  canvas,
                  seams,
                  otherId,
                  'u',
                  shiftU > 0 ? 1 : -1,
                  shiftU,
                  frameDeg,
                  fixedIds,
                  symmetricPairs,
                  excl
                );
              }
              if (Math.abs(shiftV) > 0.25) {
                shiftSeamChainAlongAxis(
                  canvas,
                  seams,
                  otherId,
                  'v',
                  shiftV > 0 ? 1 : -1,
                  shiftV,
                  frameDeg,
                  fixedIds,
                  symmetricPairs,
                  excl
                );
              }
              iterChanged = true;
            }
          } else if (
            ca &&
            ((ca.idA === refId && ca.idB === otherId) || (ca.idB === refId && ca.idA === otherId))
          ) {
            const ptsA = getAnchorPoints(refObj);
            const ptsB = getAnchorPoints(otherObj);
            const idxRef = ca.idA === refId ? ca.idxA : ca.idxB;
            const idxOther = ca.idA === refId ? ca.idxB : ca.idxA;
            const pa = ptsA[idxRef] ?? ptsA[0];
            const pb = ptsB[idxOther] ?? ptsB[0];
            if (pa && pb) {
              const dx = pa.x - pb.x;
              const dy = pa.y - pb.y;
              if (Math.hypot(dx, dy) > 0.25) {
                setObjectCenter(otherObj, mOther.center.x + dx, mOther.center.y + dy);
                iterChanged = true;
              }
            }
          } else {
            const ptsA = getAnchorPoints(refObj);
            const ptsB = getAnchorPoints(otherObj);
            let bestDist = Infinity;
            let bestShift = { dx: 0, dy: 0 };
            for (const pa of ptsA) {
              for (const pb of ptsB) {
                const d = Math.hypot(pa.x - pb.x, pa.y - pb.y);
                if (d < bestDist) {
                  bestDist = d;
                  bestShift = { dx: pa.x - pb.x, dy: pa.y - pb.y };
                }
              }
            }
            if (bestDist > 0.25) {
              setObjectCenter(otherObj, mOther.center.x + bestShift.dx, mOther.center.y + bestShift.dy);
              iterChanged = true;
            }
          }
        }
      }
    }

    if (iterChanged) mutated = true;
    else break;
  }

  return mutated;
}

export function solveParametricSystem(
  canvas: fabric.Canvas,
  rawState: ParametricState,
  unit: UnitType,
  options?: {
    movedObjectId?: string;
    movedObjectIds?: string[];
    iterations?: number;
    preserveActiveSelectionDuringDrag?: boolean;
  }
): { nextState: ParametricState; mutated: boolean } {
  const pruned = pruneOrphanedConstraints(canvas, rawState);
  const nextState = evaluateParametricExpressions(pruned, unit);

  const run = () => runParametricSolverCore(canvas, nextState, unit, options);
  const mutated = options?.preserveActiveSelectionDuringDrag
    ? run()
    : withUnwrappedActiveSelection(canvas, run);

  if (mutated) {
    canvas.requestRenderAll();
  }
  return { nextState, mutated };
}

// ============================================================================
// 4. CONSTRAINT CREATORS & AUTOCONSTRAIN
// ============================================================================

export function generateNextDimName(state: ParametricState, kind: DimConstraintKind): string {
  const prefix =
    kind === 'angular'
      ? 'ang'
      : kind === 'radius'
      ? 'rad'
      : kind === 'diameter'
      ? 'dia'
      : 'd';
  const used = new Set([
    ...state.dimConstraints.map((d) => d.name.toLowerCase()),
    ...state.variables.map((v) => v.name.toLowerCase()),
  ]);
  let idx = 1;
  while (used.has(`${prefix}${idx}`)) idx++;
  return `${prefix}${idx}`;
}

export function createDimConstraint(
  canvas: fabric.Canvas,
  state: ParametricState,
  kind: DimConstraintKind,
  objects: fabric.FabricObject[],
  unit: UnitType,
  customExpression?: string
): { state: ParametricState; created?: DimensionalConstraint; error?: string } {
  if (objects.length === 0) {
    return { state, error: 'Select 1 object (for size/angle) or 2 objects (for distance/angle).' };
  }

  return withUnwrappedActiveSelection(canvas, () => {
    const targetObjs = objects.slice(0, 2);
    const objectIds = targetObjs.map((o) => ensureObjectId(o));

    // Prevent duplicate conflicting DCON of same kind on exact same object(s)
    const duplicate = state.dimConstraints.find(
      (d) =>
        !d.anchors &&
        d.kind === kind &&
        d.objectIds.length === objectIds.length &&
        d.objectIds.every((id) => objectIds.includes(id))
    );
    if (duplicate) {
      return {
        state,
        created: duplicate,
        error: `${duplicate.name} (${kind}) is already applied — click its badge or open Parameters Manager to edit.`,
      };
    }

    const decimals = UNITS_DATA[unit]?.decimals ?? 2;

    let measuredVal = 0;
    if (targetObjs.length === 1) {
      const m = getObjectMetrics(targetObjs[0]);
      if (kind === 'angular') {
        measuredVal = Number(m.angle.toFixed(1));
      } else if (kind === 'horizontal') {
        measuredVal = pxToUnit(m.width, unit, decimals);
      } else if (kind === 'vertical') {
        measuredVal = pxToUnit(m.height, unit, decimals);
      } else if (kind === 'radius') {
        measuredVal = pxToUnit(m.radius, unit, decimals);
      } else if (kind === 'diameter') {
        measuredVal = pxToUnit(m.radius * 2, unit, decimals);
      } else {
        measuredVal = pxToUnit(targetObjs[0].type === 'line' ? m.length : m.width, unit, decimals);
      }
    } else {
      const mA = getObjectMetrics(targetObjs[0]);
      const mB = getObjectMetrics(targetObjs[1]);
      if (kind === 'angular') {
        measuredVal = Number((((mB.angle - mA.angle) % 360 + 360) % 360).toFixed(1));
      } else if (kind === 'horizontal') {
        measuredVal = pxToUnit(Math.abs(mB.center.x - mA.center.x), unit, decimals);
      } else if (kind === 'vertical') {
        measuredVal = pxToUnit(Math.abs(mB.center.y - mA.center.y), unit, decimals);
      } else {
        measuredVal = pxToUnit(Math.hypot(mB.center.x - mA.center.x, mB.center.y - mA.center.y), unit, decimals);
      }
    }

    const name = generateNextDimName(state, kind);
    const expression = customExpression?.trim() || String(measuredVal);

    const created: DimensionalConstraint = {
      id: `dcon-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name,
      kind,
      objectIds,
      expression,
      value: measuredVal,
      offset: 22 + (state.dimConstraints.length % 3) * 14,
    };

    const nextState: ParametricState = {
      ...state,
      showConstraints: true,
      dimConstraints: [...state.dimConstraints, created],
    };

    const solved = solveParametricSystem(canvas, nextState, unit, { movedObjectIds: objectIds });
    return { state: solved.nextState, created };
  });
}

function sameDimAnchor(a: DimAnchorRef, b: DimAnchorRef): boolean {
  if ((a.objectId || '') !== (b.objectId || '')) return false;
  if (a.objectId) {
    return Math.abs((a.nx ?? 0) - (b.nx ?? 0)) < 1e-3 && Math.abs((a.ny ?? 0) - (b.ny ?? 0)) < 1e-3;
  }
  return Math.hypot(a.worldX - b.worldX, a.worldY - b.worldY) < 1;
}

export function createDimConstraintFromPoints(
  canvas: fabric.Canvas,
  state: ParametricState,
  kind: 'horizontal' | 'vertical' | 'aligned',
  a1: DimAnchorRef,
  a2: DimAnchorRef,
  placePt: { x: number; y: number },
  unit: UnitType,
  customExpression?: string
): { state: ParametricState; created?: DimensionalConstraint; error?: string } {
  return withUnwrappedActiveSelection(canvas, () => {
    const objectIds = Array.from(
      new Set([a1.objectId, a2.objectId].filter((id): id is string => Boolean(id)))
    );
    if (objectIds.length === 0) {
      return {
        state,
        error: 'Pick at least one point attached to an object (endpoint, midpoint, corner, or center).',
      };
    }

    const p1 = resolveDimAnchorScene(canvas, a1);
    const p2 = resolveDimAnchorScene(canvas, a2);
    const dx = p2.x - p1.x;
    const dy = p2.y - p1.y;
    const distPx = kind === 'horizontal' ? Math.abs(dx) : kind === 'vertical' ? Math.abs(dy) : Math.hypot(dx, dy);

    const sameObj = Boolean(a1.objectId && a1.objectId === a2.objectId);
    if (sameDimAnchor(a1, a2) || (sameObj && distPx < 0.5)) {
      return {
        state,
        error: 'Picked points have zero distance along this direction. Pick two distinct points or switch mode.',
      };
    }

    const duplicate = state.dimConstraints.find(
      (d) =>
        d.anchors &&
        d.kind === kind &&
        ((sameDimAnchor(d.anchors[0], a1) && sameDimAnchor(d.anchors[1], a2)) ||
          (sameDimAnchor(d.anchors[0], a2) && sameDimAnchor(d.anchors[1], a1)))
    );
    if (duplicate) {
      return {
        state,
        created: duplicate,
        error: `${duplicate.name} (${kind}) already constrains these points — click its badge to edit.`,
      };
    }

    let signedOffset = 0;
    if (kind === 'horizontal') {
      signedOffset = placePt.y - (p1.y + p2.y) / 2;
    } else if (kind === 'vertical') {
      signedOffset = placePt.x - (p1.x + p2.x) / 2;
    } else {
      const angle = Math.atan2(dy, dx);
      const nx = Math.sin(angle);
      const ny = -Math.cos(angle);
      signedOffset = (placePt.x - p1.x) * nx + (placePt.y - p1.y) * ny;
    }

    const decimals = UNITS_DATA[unit]?.decimals ?? 2;
    const measuredVal = pxToUnit(distPx, unit, decimals);
    const name = generateNextDimName(state, kind);
    const expression = customExpression?.trim() || String(measuredVal);

    const created: DimensionalConstraint = {
      id: `dcon-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name,
      kind,
      objectIds,
      expression,
      value: measuredVal,
      offset: Math.max(12, Math.abs(signedOffset)),
      signedOffset,
      anchors: [a1, a2],
    };

    const nextState: ParametricState = {
      ...state,
      showConstraints: true,
      dimConstraints: [...state.dimConstraints, created],
    };

    const solved = solveParametricSystem(canvas, nextState, unit, { movedObjectIds: objectIds });
    const finalCreated = solved.nextState.dimConstraints.find((d) => d.id === created.id) || created;
    return { state: solved.nextState, created: finalCreated };
  });
}

export function createGeomConstraint(
  canvas: fabric.Canvas,
  state: ParametricState,
  type: GeometricConstraintType,
  objects: fabric.FabricObject[],
  unit: UnitType
): { state: ParametricState; created?: GeometricConstraint; error?: string } {
  const minCount = type === 'horizontal' || type === 'vertical' || type === 'fix' ? 1 : 2;
  if (objects.length < minCount) {
    return {
      state,
      error:
        minCount === 1
          ? `Select at least 1 object to apply ${type.toUpperCase()} constraint.`
          : `Select 2${type === 'symmetric' ? ' (or 3 with axis line)' : '+'} objects to apply ${type.toUpperCase()} constraint.`,
    };
  }

  return withUnwrappedActiveSelection(canvas, () => {
    const selected = type === 'symmetric' ? objects.slice(0, 3) : objects;
    const objectIds = selected.map((o) => ensureObjectId(o));

    // Avoid exact duplicate constraint on same object set
    const existing = state.geomConstraints.find(
      (g) =>
        g.type === type &&
        g.objectIds.length === objectIds.length &&
        g.objectIds.every((id) => objectIds.includes(id))
    );
    if (existing) {
      const solved = solveParametricSystem(canvas, state, unit);
      return { state: solved.nextState, created: existing };
    }

    let axisMode: 'vertical' | 'horizontal' | 'object' | undefined;
    let axisPos: number | undefined;
    let fixedLeft: number | undefined;
    let fixedTop: number | undefined;
    let fixedCenterX: number | undefined;
    let fixedCenterY: number | undefined;
    let coincidentSeam: GeometricConstraint['coincidentSeam'];
    let coincidentAnchors: GeometricConstraint['coincidentAnchors'];

    if (type === 'fix') {
      const targetFix = selected[0];
      const center = targetFix.getCenterPoint();
      fixedLeft = targetFix.left || 0;
      fixedTop = targetFix.top || 0;
      fixedCenterX = center.x;
      fixedCenterY = center.y;
    } else if (type === 'symmetric') {
      if (selected.length >= 3 && selected[2].type === 'line') {
        axisMode = 'object';
      } else {
        const mA = getObjectMetrics(selected[0]);
        const mB = getObjectMetrics(selected[1]);
        const dx = Math.abs(mB.center.x - mA.center.x);
        const dy = Math.abs(mB.center.y - mA.center.y);
        if (dx >= dy) {
          axisMode = 'vertical';
          axisPos = (mA.center.x + mB.center.x) / 2;
        } else {
          axisMode = 'horizontal';
          axisPos = (mA.center.y + mB.center.y) / 2;
        }
      }
    } else if (type === 'coincident' && selected.length >= 2) {
      const spec = detectCoincidentSpec(selected[0], selected[1], objectIds[0], objectIds[1], 1e6, 0.45);
      coincidentSeam = spec.coincidentSeam;
      coincidentAnchors = spec.coincidentAnchors;
    }

    const created: GeometricConstraint = {
      id: `gcon-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      type,
      objectIds: type === 'fix' ? [objectIds[0]] : objectIds,
      axisMode,
      axisPos,
      fixedLeft,
      fixedTop,
      fixedCenterX,
      fixedCenterY,
      coincidentSeam,
      coincidentAnchors,
      enabled: true,
    };

    const nextState: ParametricState = {
      ...state,
      showConstraints: true,
      geomConstraints: [...state.geomConstraints, created],
    };

    const solved = solveParametricSystem(canvas, nextState, unit);
    return { state: solved.nextState, created };
  });
}

export function autoConstrainObjects(
  canvas: fabric.Canvas,
  state: ParametricState,
  targetObjects: fabric.FabricObject[],
  unit: UnitType
): { state: ParametricState; addedCount: number } {
  const objs = targetObjects.filter(
    (o) => o.visible !== false && !(o as any).excludeFromExport && !(o as any).isDimension
  );
  if (objs.length === 0) return { state, addedCount: 0 };

  return withUnwrappedActiveSelection(canvas, () => {
    let curState = { ...state, showConstraints: true, geomConstraints: [...state.geomConstraints] };
    let addedCount = 0;

    const hasConstraint = (type: GeometricConstraintType, ids: string[]) =>
      curState.geomConstraints.some(
        (g) => g.type === type && g.objectIds.length === ids.length && ids.every((id) => g.objectIds.includes(id))
      );

    const pushConstraint = (gc: GeometricConstraint) => {
      curState.geomConstraints.push(gc);
      addedCount++;
    };

    const metrics = objs.map((o) => ({ obj: o, m: getObjectMetrics(o) }));

    // 1. Horizontal / Vertical lines or rotated shapes near 0° or 90°
    for (const { obj, m } of metrics) {
      if (obj.type === 'circle') continue;
      const mod180 = ((m.angle % 180) + 180) % 180;
      if (mod180 <= 3 || mod180 >= 177) {
        if (!hasConstraint('horizontal', [m.id])) {
          pushConstraint({
            id: `gcon-auto-${Date.now()}-${addedCount}`,
            type: 'horizontal',
            objectIds: [m.id],
            enabled: true,
          });
        }
      } else if (Math.abs(mod180 - 90) <= 3) {
        if (!hasConstraint('vertical', [m.id])) {
          pushConstraint({
            id: `gcon-auto-${Date.now()}-${addedCount}`,
            type: 'vertical',
            objectIds: [m.id],
            enabled: true,
          });
        }
      }
    }

    // 2. Pairwise Geometric Relationships
    for (let i = 0; i < metrics.length; i++) {
      for (let j = i + 1; j < metrics.length; j++) {
        const A = metrics[i];
        const B = metrics[j];
        const pairIds = [A.m.id, B.m.id];

        const centerDist = Math.hypot(B.m.center.x - A.m.center.x, B.m.center.y - A.m.center.y);

        // Concentric (centers within 12px)
        if (centerDist <= 12 && !hasConstraint('concentric', pairIds)) {
          pushConstraint({
            id: `gcon-auto-${Date.now()}-${addedCount}`,
            type: 'concentric',
            objectIds: pairIds,
            enabled: true,
          });
        }

        // Tangent (circle-circle or line-circle touching within 10px)
        if (
          (A.obj.type === 'circle' || A.obj.type === 'ellipse') &&
          (B.obj.type === 'circle' || B.obj.type === 'ellipse')
        ) {
          if (Math.abs(centerDist - (A.m.radius + B.m.radius)) <= 10 && !hasConstraint('tangent', pairIds)) {
            pushConstraint({
              id: `gcon-auto-${Date.now()}-${addedCount}`,
              type: 'tangent',
              objectIds: pairIds,
              enabled: true,
            });
          }
        }

        // Coincident edges/endpoints/corners within 10px (when not concentric)
        if (centerDist > 12 && !hasConstraint('coincident', pairIds)) {
          const spec = detectCoincidentSpec(A.obj, B.obj, A.m.id, B.m.id, 10, 0.2);
          let touches = Boolean(spec.coincidentSeam);
          if (!touches) {
            const ptsA = getAnchorPoints(A.obj);
            const ptsB = getAnchorPoints(B.obj);
            for (const pa of ptsA) {
              for (const pb of ptsB) {
                if (Math.hypot(pa.x - pb.x, pa.y - pb.y) <= 10) {
                  touches = true;
                  break;
                }
              }
              if (touches) break;
            }
          }
          if (touches) {
            pushConstraint({
              id: `gcon-auto-${Date.now()}-${addedCount}`,
              type: 'coincident',
              objectIds: pairIds,
              coincidentSeam: spec.coincidentSeam,
              coincidentAnchors: spec.coincidentSeam ? undefined : spec.coincidentAnchors,
              enabled: true,
            });
          }
        }

        // Parallel or Perpendicular lines/shapes
        const modDiff180 = Math.abs(normalizeAngleDiff(nearestParallelAngle(A.m.angle, B.m.angle), B.m.angle));
        const modPerp = Math.abs(normalizeAngleDiff(nearestPerpAngle(A.m.angle, B.m.angle), B.m.angle));
        if ((A.obj.type === 'line' || B.obj.type === 'line') && modDiff180 <= 3.5 && !hasConstraint('parallel', pairIds)) {
          pushConstraint({
            id: `gcon-auto-${Date.now()}-${addedCount}`,
            type: 'parallel',
            objectIds: pairIds,
            enabled: true,
          });
        } else if ((A.obj.type === 'line' || B.obj.type === 'line') && modPerp <= 3.5 && !hasConstraint('perpendicular', pairIds)) {
          pushConstraint({
            id: `gcon-auto-${Date.now()}-${addedCount}`,
            type: 'perpendicular',
            objectIds: pairIds,
            enabled: true,
          });
        }

        // Equal size/radius/length (within 4%)
        const isEqual =
          A.obj.type === 'line' && B.obj.type === 'line'
            ? Math.abs(A.m.length - B.m.length) / Math.max(1, A.m.length) <= 0.04
            : (A.obj.type === 'circle' || B.obj.type === 'circle')
            ? Math.abs(A.m.radius - B.m.radius) / Math.max(1, A.m.radius) <= 0.04
            : Math.abs(A.m.width - B.m.width) / Math.max(1, A.m.width) <= 0.04 &&
              Math.abs(A.m.height - B.m.height) / Math.max(1, A.m.height) <= 0.04;
        if (isEqual && !hasConstraint('equal', pairIds)) {
          pushConstraint({
            id: `gcon-auto-${Date.now()}-${addedCount}`,
            type: 'equal',
            objectIds: pairIds,
            enabled: true,
          });
        }

        // Symmetric pair (aligned horizontally or vertically with matching size)
        if (
          centerDist > 20 &&
          isEqual &&
          (Math.abs(A.m.center.y - B.m.center.y) <= 8 || Math.abs(A.m.center.x - B.m.center.x) <= 8) &&
          !hasConstraint('symmetric', pairIds)
        ) {
          const horizAligned = Math.abs(A.m.center.y - B.m.center.y) <= 8;
          pushConstraint({
            id: `gcon-auto-${Date.now()}-${addedCount}`,
            type: 'symmetric',
            objectIds: pairIds,
            axisMode: horizAligned ? 'vertical' : 'horizontal',
            axisPos: horizAligned ? (A.m.center.x + B.m.center.x) / 2 : (A.m.center.y + B.m.center.y) / 2,
            enabled: true,
          });
        }
      }
    }

    const solved = solveParametricSystem(canvas, curState, unit);
    return { state: solved.nextState, addedCount };
  });
}

// ============================================================================
// 5. VISUAL OVERLAY DATA (DCON CALLOUTS + GCON BADGES)
// ============================================================================

export interface DimCalloutOverlay {
  id: string;
  name: string;
  expression: string;
  value: number;
  kind: DimConstraintKind;
  label: string;
  error?: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  extX1: number;
  extY1: number;
  extX2: number;
  extY2: number;
  midX: number;
  midY: number;
}

export interface GeomBadgeOverlay {
  id: string;
  type: GeometricConstraintType;
  glyph: string;
  label: string;
  x: number;
  y: number;
  linkFrom?: { x: number; y: number };
  linkTo?: { x: number; y: number };
  axisLine?: { x1: number; y1: number; x2: number; y2: number };
}

const GCON_GLYPHS: Record<GeometricConstraintType, { glyph: string; label: string }> = {
  parallel: { glyph: '//', label: 'Parallel' },
  perpendicular: { glyph: '⊥', label: 'Perpendicular' },
  tangent: { glyph: '⌖', label: 'Tangent' },
  concentric: { glyph: '◎', label: 'Concentric' },
  coincident: { glyph: '⊡', label: 'Coincident' },
  equal: { glyph: '=', label: 'Equal' },
  symmetric: { glyph: '◫', label: 'Symmetric' },
  horizontal: { glyph: '—', label: 'Horizontal' },
  vertical: { glyph: '|', label: 'Vertical' },
  fix: { glyph: '🔒', label: 'Fixed' },
};

export function computeParametricOverlays(
  canvas: fabric.Canvas | null,
  state: ParametricState | undefined,
  unit: UnitType
): { dimCallouts: DimCalloutOverlay[]; geomBadges: GeomBadgeOverlay[] } {
  if (!canvas || !state || !state.showConstraints) {
    return { dimCallouts: [], geomBadges: [] };
  }

  const unitSym = UNITS_DATA[unit]?.symbol || unit;
  const decimals = UNITS_DATA[unit]?.decimals ?? 2;
  const dimCallouts: DimCalloutOverlay[] = [];
  const geomBadges: GeomBadgeOverlay[] = [];

  for (const d of state.dimConstraints) {
    const offset = d.offset ?? 24;
    const valStr = Number.isFinite(d.value) ? Number(d.value.toFixed(d.kind === 'angular' ? 1 : decimals)) : '?';
    const hasFormula = d.expression.trim() !== String(d.value) && /[a-zA-Z+\-*/^()]/.test(d.expression);
    const unitTag = d.kind === 'angular' ? '°' : ` ${unitSym}`;
    const prefix = d.kind === 'diameter' ? 'Ø ' : d.kind === 'radius' ? 'R ' : d.kind === 'angular' ? '∠ ' : '';
    const label = hasFormula ? `${d.name} = ${d.expression} (${prefix}${valStr}${unitTag})` : `${d.name} = ${prefix}${valStr}${unitTag}`;

    if (d.anchors && d.anchors.length === 2) {
      const p1 = resolveDimAnchorScene(canvas, d.anchors[0]);
      const p2 = resolveDimAnchorScene(canvas, d.anchors[1]);
      if (d.kind === 'horizontal') {
        const y = (p1.y + p2.y) / 2 + (d.signedOffset ?? -offset);
        dimCallouts.push({
          id: d.id,
          name: d.name,
          expression: d.expression,
          value: d.value,
          kind: d.kind,
          label,
          error: d.error,
          x1: p1.x,
          y1: y,
          x2: p2.x,
          y2: y,
          extX1: p1.x,
          extY1: p1.y,
          extX2: p2.x,
          extY2: p2.y,
          midX: (p1.x + p2.x) / 2,
          midY: y,
        });
      } else if (d.kind === 'vertical') {
        const x = (p1.x + p2.x) / 2 + (d.signedOffset ?? offset);
        dimCallouts.push({
          id: d.id,
          name: d.name,
          expression: d.expression,
          value: d.value,
          kind: d.kind,
          label,
          error: d.error,
          x1: x,
          y1: p1.y,
          x2: x,
          y2: p2.y,
          extX1: p1.x,
          extY1: p1.y,
          extX2: p2.x,
          extY2: p2.y,
          midX: x,
          midY: (p1.y + p2.y) / 2,
        });
      } else {
        const dx = p2.x - p1.x;
        const dy = p2.y - p1.y;
        const len = Math.hypot(dx, dy) || 1;
        const nx = dy / len;
        const ny = -dx / len;
        const sOff = d.signedOffset ?? offset;
        const sx1 = p1.x + nx * sOff;
        const sy1 = p1.y + ny * sOff;
        const sx2 = p2.x + nx * sOff;
        const sy2 = p2.y + ny * sOff;
        dimCallouts.push({
          id: d.id,
          name: d.name,
          expression: d.expression,
          value: d.value,
          kind: d.kind,
          label,
          error: d.error,
          x1: sx1,
          y1: sy1,
          x2: sx2,
          y2: sy2,
          extX1: p1.x,
          extY1: p1.y,
          extX2: p2.x,
          extY2: p2.y,
          midX: (sx1 + sx2) / 2,
          midY: (sy1 + sy2) / 2,
        });
      }
    } else if (d.objectIds.length === 1) {
      const obj = findObjectById(canvas, d.objectIds[0]);
      if (!obj) continue;
      const m = getObjectMetrics(obj);
      const halfW = m.width / 2;
      const halfH = m.height / 2;

      if (d.kind === 'aligned' && obj.type === 'line' && m.p1 && m.p2) {
        const dx = m.p2.x - m.p1.x;
        const dy = m.p2.y - m.p1.y;
        const len = Math.hypot(dx, dy) || 1;
        const nx = dy / len;
        const ny = -dx / len;
        const sx1 = m.p1.x + nx * offset;
        const sy1 = m.p1.y + ny * offset;
        const sx2 = m.p2.x + nx * offset;
        const sy2 = m.p2.y + ny * offset;
        dimCallouts.push({
          id: d.id,
          name: d.name,
          expression: d.expression,
          value: d.value,
          kind: d.kind,
          label,
          error: d.error,
          x1: sx1,
          y1: sy1,
          x2: sx2,
          y2: sy2,
          extX1: m.p1.x,
          extY1: m.p1.y,
          extX2: m.p2.x,
          extY2: m.p2.y,
          midX: (sx1 + sx2) / 2,
          midY: (sy1 + sy2) / 2,
        });
      } else if (d.kind === 'horizontal' || d.kind === 'aligned' || d.kind === 'diameter') {
        const y = m.center.y - halfH - offset;
        const x1 = m.center.x - halfW;
        const x2 = m.center.x + halfW;
        dimCallouts.push({
          id: d.id,
          name: d.name,
          expression: d.expression,
          value: d.value,
          kind: d.kind,
          label,
          error: d.error,
          x1,
          y1: y,
          x2,
          y2: y,
          extX1: x1,
          extY1: m.center.y - halfH,
          extX2: x2,
          extY2: m.center.y - halfH,
          midX: (x1 + x2) / 2,
          midY: y,
        });
      } else if (d.kind === 'vertical') {
        const x = m.center.x + halfW + offset;
        const y1 = m.center.y - halfH;
        const y2 = m.center.y + halfH;
        dimCallouts.push({
          id: d.id,
          name: d.name,
          expression: d.expression,
          value: d.value,
          kind: d.kind,
          label,
          error: d.error,
          x1: x,
          y1,
          x2: x,
          y2,
          extX1: m.center.x + halfW,
          extY1: y1,
          extX2: m.center.x + halfW,
          extY2: y2,
          midX: x,
          midY: (y1 + y2) / 2,
        });
      } else if (d.kind === 'radius') {
        const x1 = m.center.x;
        const y1 = m.center.y;
        const x2 = m.center.x + m.radius;
        const y2 = m.center.y - m.radius * 0.35;
        dimCallouts.push({
          id: d.id,
          name: d.name,
          expression: d.expression,
          value: d.value,
          kind: d.kind,
          label,
          error: d.error,
          x1,
          y1,
          x2,
          y2,
          extX1: x1,
          extY1: y1,
          extX2: x2,
          extY2: y2,
          midX: (x1 + x2) / 2,
          midY: (y1 + y2) / 2 - 10,
        });
      } else if (d.kind === 'angular') {
        const x1 = m.center.x;
        const y1 = m.center.y;
        const rad = (m.angle * Math.PI) / 180;
        const x2 = x1 + Math.cos(rad) * Math.max(36, halfW * 0.7);
        const y2 = y1 + Math.sin(rad) * Math.max(36, halfW * 0.7);
        dimCallouts.push({
          id: d.id,
          name: d.name,
          expression: d.expression,
          value: d.value,
          kind: d.kind,
          label,
          error: d.error,
          x1,
          y1,
          x2,
          y2,
          extX1: x1,
          extY1: y1,
          extX2: x1 + 40,
          extY2: y1,
          midX: x2 + 12,
          midY: y2 - 8,
        });
      }
    } else if (d.objectIds.length >= 2) {
      const objA = findObjectById(canvas, d.objectIds[0]);
      const objB = findObjectById(canvas, d.objectIds[1]);
      if (!objA || !objB) continue;
      const mA = getObjectMetrics(objA);
      const mB = getObjectMetrics(objB);

      if (d.kind === 'horizontal') {
        const y = Math.min(mA.center.y - mA.height / 2, mB.center.y - mB.height / 2) - offset;
        dimCallouts.push({
          id: d.id,
          name: d.name,
          expression: d.expression,
          value: d.value,
          kind: d.kind,
          label,
          error: d.error,
          x1: mA.center.x,
          y1: y,
          x2: mB.center.x,
          y2: y,
          extX1: mA.center.x,
          extY1: mA.center.y,
          extX2: mB.center.x,
          extY2: mB.center.y,
          midX: (mA.center.x + mB.center.x) / 2,
          midY: y,
        });
      } else if (d.kind === 'vertical') {
        const x = Math.max(mA.center.x + mA.width / 2, mB.center.x + mB.width / 2) + offset;
        dimCallouts.push({
          id: d.id,
          name: d.name,
          expression: d.expression,
          value: d.value,
          kind: d.kind,
          label,
          error: d.error,
          x1: x,
          y1: mA.center.y,
          x2: x,
          y2: mB.center.y,
          extX1: mA.center.x,
          extY1: mA.center.y,
          extX2: mB.center.x,
          extY2: mB.center.y,
          midX: x,
          midY: (mA.center.y + mB.center.y) / 2,
        });
      } else {
        dimCallouts.push({
          id: d.id,
          name: d.name,
          expression: d.expression,
          value: d.value,
          kind: d.kind,
          label,
          error: d.error,
          x1: mA.center.x,
          y1: mA.center.y,
          x2: mB.center.x,
          y2: mB.center.y,
          extX1: mA.center.x,
          extY1: mA.center.y,
          extX2: mB.center.x,
          extY2: mB.center.y,
          midX: (mA.center.x + mB.center.x) / 2,
          midY: (mA.center.y + mB.center.y) / 2 - 12,
        });
      }
    }
  }

  // Track per-object badge stacking so overlapping GCON icons spread horizontally
  const objBadgeCount = new Map<string, number>();

  for (const gc of state.geomConstraints) {
    if (!gc.enabled) continue;
    const meta = GCON_GLYPHS[gc.type];
    if (gc.objectIds.length === 1) {
      const obj = findObjectById(canvas, gc.objectIds[0]);
      if (!obj) continue;
      const m = getObjectMetrics(obj);
      const slot = objBadgeCount.get(m.id) || 0;
      objBadgeCount.set(m.id, slot + 1);
      geomBadges.push({
        id: gc.id,
        type: gc.type,
        glyph: meta.glyph,
        label: meta.label,
        x: m.center.x - m.width / 2 + 10 + slot * 22,
        y: m.center.y - m.height / 2 - 10,
      });
    } else if (gc.objectIds.length >= 2) {
      const objA = findObjectById(canvas, gc.objectIds[0]);
      const objB = findObjectById(canvas, gc.objectIds[1]);
      if (!objA || !objB) continue;
      const mA = getObjectMetrics(objA);
      const mB = getObjectMetrics(objB);

      let bx = (mA.center.x + mB.center.x) / 2;
      let by = (mA.center.y + mB.center.y) / 2;
      if (gc.type === 'concentric') {
        bx = mA.center.x + 14;
        by = mA.center.y - 14;
      }

      let axisLine: { x1: number; y1: number; x2: number; y2: number } | undefined;
      if (gc.type === 'symmetric' && gc.axisPos !== undefined && gc.axisMode !== 'object') {
        if (gc.axisMode === 'horizontal') {
          const minX = Math.min(mA.center.x, mB.center.x) - 40;
          const maxX = Math.max(mA.center.x, mB.center.x) + 40;
          axisLine = { x1: minX, y1: gc.axisPos, x2: maxX, y2: gc.axisPos };
        } else {
          const minY = Math.min(mA.center.y, mB.center.y) - 40;
          const maxY = Math.max(mA.center.y, mB.center.y) + 40;
          axisLine = { x1: gc.axisPos, y1: minY, x2: gc.axisPos, y2: maxY };
        }
      }

      geomBadges.push({
        id: gc.id,
        type: gc.type,
        glyph: meta.glyph,
        label: meta.label,
        x: bx,
        y: by,
        linkFrom: mA.center,
        linkTo: mB.center,
        axisLine,
      });
    }
  }

  return { dimCallouts, geomBadges };
}
