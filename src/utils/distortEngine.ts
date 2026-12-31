import * as fabric from 'fabric';
import { ensureObjectId } from './canvasHelpers';

export type DistortMode = 'push_pull' | 'zipper' | 'twister';

export interface DistortParams {
  mode: DistortMode;
  presetId?: string;
  // Push & Pull
  pushPullAmplitude: number; // -200 to 200
  // Zipper
  zipperAmplitude: number; // 0 to 100
  zipperFrequency: number; // 1 to 50
  zipperRandom: boolean;
  zipperSmooth: boolean;
  zipperLocal: boolean;
  // Twister
  twisterClockwise: boolean;
  twisterRotations: number; // 0 to 10
  twisterDegrees: number; // 0 to 359
  // Normalized origin relative to bounding box center (-1..1)
  originOffsetX: number;
  originOffsetY: number;
}

export interface DistortPreset {
  id: string;
  name: string;
  builtIn?: boolean;
  params: Partial<DistortParams> & { mode: DistortMode };
}

export interface DistortObjectConfig {
  params: DistortParams;
  /** Original undistorted contour points in scene coordinates */
  origPoints: { x: number; y: number }[];
  origCenter: { x: number; y: number };
  origRadius: number;
  /** Original object serialized JSON so Clear Distortion restores the exact original shape */
  origJson?: string;
  origBounds?: { left: number; top: number; width: number; height: number };
}

export const DEFAULT_DISTORT_PARAMS: DistortParams = {
  mode: 'twister',
  presetId: '',
  pushPullAmplitude: 45,
  zipperAmplitude: 32,
  zipperFrequency: 8,
  zipperRandom: false,
  zipperSmooth: false,
  zipperLocal: false,
  twisterClockwise: true,
  twisterRotations: 0,
  twisterDegrees: 90,
  originOffsetX: 0,
  originOffsetY: 0,
};

export const BUILT_IN_DISTORT_PRESETS: DistortPreset[] = [
  {
    id: 'pull_corners',
    name: 'Pull Corners',
    builtIn: true,
    params: { mode: 'push_pull', pushPullAmplitude: 75 },
  },
  {
    id: 'push_corners',
    name: 'Push Corners',
    builtIn: true,
    params: { mode: 'push_pull', pushPullAmplitude: -65 },
  },
  {
    id: 'stamp',
    name: 'Stamp',
    builtIn: true,
    params: { mode: 'zipper', zipperAmplitude: 18, zipperFrequency: 18, zipperSmooth: true, zipperRandom: false, zipperLocal: false },
  },
  {
    id: 'zipper_spike',
    name: 'Zipper Spikes',
    builtIn: true,
    params: { mode: 'zipper', zipperAmplitude: 48, zipperFrequency: 10, zipperSmooth: false, zipperRandom: false, zipperLocal: false },
  },
  {
    id: 'zipper_random',
    name: 'Rough Edges',
    builtIn: true,
    params: { mode: 'zipper', zipperAmplitude: 28, zipperFrequency: 16, zipperSmooth: false, zipperRandom: true, zipperLocal: false },
  },
  {
    id: 'twister_gentle',
    name: 'Gentle Swirl',
    builtIn: true,
    params: { mode: 'twister', twisterClockwise: true, twisterRotations: 0, twisterDegrees: 110 },
  },
  {
    id: 'twister_vortex',
    name: 'Twister Vortex',
    builtIn: true,
    params: { mode: 'twister', twisterClockwise: true, twisterRotations: 1, twisterDegrees: 180 },
  },
  {
    id: 'twister_whirlpool',
    name: 'Whirlpool (2+)',
    builtIn: true,
    params: { mode: 'twister', twisterClockwise: true, twisterRotations: 2, twisterDegrees: 314 },
  },
  {
    id: 'twister_reverse',
    name: 'Reverse Spiral',
    builtIn: true,
    params: { mode: 'twister', twisterClockwise: false, twisterRotations: 1, twisterDegrees: 90 },
  },
];

const CUSTOM_PRESETS_KEY = 'nuradraw_distort_presets_v1';

export function loadCustomDistortPresets(): DistortPreset[] {
  try {
    const raw = localStorage.getItem(CUSTOM_PRESETS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) return parsed;
  } catch {}
  return [];
}

export function saveCustomDistortPresets(presets: DistortPreset[]): void {
  try {
    localStorage.setItem(CUSTOM_PRESETS_KEY, JSON.stringify(presets));
  } catch {}
}

/** Deterministic pseudo-random helper for repeatable Zipper Random distortions */
function seededRand(seed: number): number {
  const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

/**
 * Extracts a dense, closed list of scene-space contour points from common Fabric vector shapes
 * so Push & Pull, Zipper, and Twister warp the real object silhouette smoothly.
 */
function sampleObjectContour(target: fabric.FabricObject): {
  points: { x: number; y: number }[];
  center: { x: number; y: number };
  radius: number;
} {
  const mat = target.calcTransformMatrix();
  const toScene = (lx: number, ly: number) => {
    const p = fabric.util.transformPoint(new fabric.Point(lx, ly), mat);
    return { x: p.x, y: p.y };
  };

  const subdividePoly = (verts: { x: number; y: number }[], targetCount = 128) => {
    if (verts.length < 2) return verts;
    const lengths: number[] = [];
    let totalLen = 0;
    for (let i = 0; i < verts.length; i++) {
      const a = verts[i];
      const b = verts[(i + 1) % verts.length];
      const len = Math.hypot(b.x - a.x, b.y - a.y);
      lengths.push(len);
      totalLen += len;
    }
    if (totalLen < 1) return verts;
    const out: { x: number; y: number }[] = [];
    for (let i = 0; i < verts.length; i++) {
      const a = verts[i];
      const b = verts[(i + 1) % verts.length];
      const segs = Math.max(2, Math.round((lengths[i] / totalLen) * targetCount));
      for (let s = 0; s < segs; s++) {
        const t = s / segs;
        out.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
      }
    }
    return out;
  };

  let raw: { x: number; y: number }[] = [];

  if (target.type === 'rect') {
    const w = Number((target as any).width || 100);
    const h = Number((target as any).height || 100);
    const hw = w / 2;
    const hh = h / 2;
    raw = subdividePoly(
      [toScene(-hw, -hh), toScene(hw, -hh), toScene(hw, hh), toScene(-hw, hh)],
      140
    );
  } else if (target.type === 'ellipse' || target.type === 'circle') {
    const rx = target.type === 'circle' ? Number((target as any).radius || 50) : Number((target as any).rx || 50);
    const ry = target.type === 'circle' ? Number((target as any).radius || 50) : Number((target as any).ry || 50);
    const steps = 128;
    for (let i = 0; i < steps; i++) {
      const a = (i / steps) * Math.PI * 2;
      raw.push(toScene(Math.cos(a) * rx, Math.sin(a) * ry));
    }
  } else if ((target.type === 'polygon' || target.type === 'polyline') && Array.isArray((target as any).points)) {
    const pts = (target as any).points as { x: number; y: number }[];
    const off = (target as any).pathOffset || { x: 0, y: 0 };
    raw = subdividePoly(
      pts.map((p) => toScene(p.x - off.x, p.y - off.y)),
      140
    );
  } else if (target.type === 'path' && Array.isArray((target as any).path)) {
    const cmds = (target as any).path as any[];
    const off = (target as any).pathOffset || { x: 0, y: 0 };
    const collected: { x: number; y: number }[] = [];
    let cx = 0;
    let cy = 0;
    for (const c of cmds) {
      const code = c[0];
      if (code === 'M' || code === 'L') {
        cx = Number(c[1]);
        cy = Number(c[2]);
        collected.push(toScene(cx - off.x, cy - off.y));
      } else if (code === 'Q') {
        const x1 = Number(c[1]);
        const y1 = Number(c[2]);
        const x2 = Number(c[3]);
        const y2 = Number(c[4]);
        for (let s = 1; s <= 6; s++) {
          const t = s / 6;
          const u = 1 - t;
          const px = u * u * cx + 2 * u * t * x1 + t * t * x2;
          const py = u * u * cy + 2 * u * t * y1 + t * t * y2;
          collected.push(toScene(px - off.x, py - off.y));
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
        for (let s = 1; s <= 6; s++) {
          const t = s / 6;
          const u = 1 - t;
          const px = u * u * u * cx + 3 * u * u * t * x1 + 3 * u * t * t * x2 + t * t * t * x3;
          const py = u * u * u * cy + 3 * u * u * t * y1 + 3 * u * t * t * y2 + t * t * t * y3;
          collected.push(toScene(px - off.x, py - off.y));
        }
        cx = x3;
        cy = y3;
      }
    }
    raw = collected.length >= 4 ? collected : [];
  }

  if (raw.length < 4) {
    const b = target.getBoundingRect();
    raw = subdividePoly(
      [
        { x: b.left, y: b.top },
        { x: b.left + b.width, y: b.top },
        { x: b.left + b.width, y: b.top + b.height },
        { x: b.left, y: b.top + b.height },
      ],
      128
    );
  }

  const centerPt = target.getCenterPoint();
  let maxR = 12;
  for (const p of raw) {
    const d = Math.hypot(p.x - centerPt.x, p.y - centerPt.y);
    if (d > maxR) maxR = d;
  }

  return {
    points: raw,
    center: { x: centerPt.x, y: centerPt.y },
    radius: maxR,
  };
}

/** Transforms contour points according to Push & Pull, Zipper, or Twister parameters */
function computeDistortedPathD(
  origPoints: { x: number; y: number }[],
  origCenter: { x: number; y: number },
  origRadius: number,
  params: DistortParams
): string {
  const cx = origCenter.x + params.originOffsetX * origRadius * 0.5;
  const cy = origCenter.y + params.originOffsetY * origRadius * 0.5;
  const safeR = Math.max(12, origRadius);

  let outPts: { x: number; y: number }[] = [];

  if (params.mode === 'push_pull') {
    const k = (params.pushPullAmplitude || 0) / 100; // -2 .. +2
    const n = origPoints.length;
    outPts = origPoints.map((p, idx) => {
      const dx = p.x - cx;
      const dy = p.y - cy;
      const angle = Math.atan2(dy, dx);
      // 4-lobe clover modulation matching CorelDRAW Push & Pull
      const wave = Math.cos(4 * angle) * 0.42;
      const t = (idx / Math.max(1, n)) * Math.PI * 2;
      const mult = Math.max(0.18, 1 + (wave + Math.sin(4 * t) * 0.08) * k * 0.72);
      return { x: cx + dx * mult, y: cy + dy * mult };
    });
  } else if (params.mode === 'zipper') {
    const amp = Math.max(0, Math.min(100, params.zipperAmplitude || 0)) / 100;
    const freq = Math.max(1, Math.min(50, Math.round(params.zipperFrequency || 8)));
    const spikes = freq * 2;
    const n = origPoints.length;
    const sampled: { x: number; y: number }[] = [];
    const total = Math.max(n, spikes * 2);
    for (let i = 0; i < total; i++) {
      const frac = i / total;
      const srcIdx = Math.floor(frac * n) % n;
      const nextIdx = (srcIdx + 1) % n;
      const subT = frac * n - Math.floor(frac * n);
      const bx = origPoints[srcIdx].x + (origPoints[nextIdx].x - origPoints[srcIdx].x) * subT;
      const by = origPoints[srcIdx].y + (origPoints[nextIdx].y - origPoints[srcIdx].y) * subT;
      const dx = bx - cx;
      const dy = by - cy;
      const dist = Math.hypot(dx, dy);
      if (dist < 1e-3) {
        sampled.push({ x: bx, y: by });
        continue;
      }
      const nx = dx / dist;
      const ny = dy / dist;
      const phase = frac * spikes;
      let wave = params.zipperSmooth
        ? Math.sin(phase * Math.PI)
        : (Math.floor(phase) % 2 === 0 ? 1 : -1) * (1 - Math.abs((phase % 1) * 2 - 1) * 0.15);
      if (params.zipperRandom) {
        wave *= 0.35 + seededRand(Math.floor(phase) + 1) * 0.95;
      }
      let localScale = 1;
      if (params.zipperLocal) {
        const edgeRatio = dist / safeR;
        localScale = Math.pow(edgeRatio, 1.8);
      }
      const offset = wave * amp * safeR * 0.38 * localScale;
      sampled.push({ x: bx + nx * offset, y: by + ny * offset });
    }
    outPts = sampled;
  } else {
    // Twister: total angle = (rotations * 360 + degrees) * direction
    const sign = params.twisterClockwise ? 1 : -1;
    const totalDeg =
      Math.max(0, Math.min(10, Math.round(params.twisterRotations || 0))) * 360 +
      Math.max(0, Math.min(359, Number(params.twisterDegrees || 0)));
    const totalRad = ((totalDeg * Math.PI) / 180) * sign;
    const turns = totalDeg / 360;

    // Gentle twist (< 0.4 turn): smooth high-resolution swirl of the exact object contour
    if (turns < 0.4) {
      outPts = origPoints.map((p) => {
        const dx = p.x - cx;
        const dy = p.y - cy;
        const dist = Math.hypot(dx, dy);
        const normDist = Math.max(0, Math.min(1, dist / safeR));
        const swirl = (1 - Math.pow(normDist, 0.85) * 0.85) * totalRad;
        const angle = Math.atan2(dy, dx) + swirl;
        return {
          x: cx + Math.cos(angle) * dist,
          y: cy + Math.sin(angle) * dist,
        };
      });
    } else {
      // Multi-turn vortex swirl matching silky layered spiral ribbons + outer wispy filaments
      const subpaths: string[] = [];

      const buildTaperedArc = (
        rStart: number,
        rEnd: number,
        aStart: number,
        aSweep: number,
        wBase: number,
        wTip: number,
        steps: number,
        wProfile: 'crescent' | 'filament' | 'arm'
      ): string => {
        const outer: { x: number; y: number }[] = [];
        const inner: { x: number; y: number }[] = [];
        for (let i = 0; i <= steps; i++) {
          const t = i / steps;
          // Smooth easing along spiral radius & angle
          const r = rStart + (rEnd - rStart) * Math.pow(t, wProfile === 'arm' ? 0.92 : 1.0);
          const a = aStart + aSweep * t;
          let halfW: number;
          if (wProfile === 'crescent') {
            // Thick root curving to razor-sharp tip
            halfW = (wBase * Math.sin(Math.pow(t, 0.72) * Math.PI) * (1 - t * 0.42)) * 0.5;
          } else if (wProfile === 'arm') {
            // Wide sweeping vortex ribbon tapering to a sharp hook at both ends
            const env = Math.pow(1 - t, 0.65) * Math.sin(Math.min(1, t * 4.5) * (Math.PI / 2));
            halfW = ((wBase * env) + wTip * (1 - env)) * 0.5;
          } else {
            // Razor-thin wispy outer filament arc
            halfW = (wBase * Math.sin(t * Math.PI)) * 0.5;
          }
          const cosA = Math.cos(a);
          const sinA = Math.sin(a);
          outer.push({ x: cx + cosA * (r + halfW), y: cy + sinA * (r + halfW) });
          inner.push({ x: cx + cosA * Math.max(0.5, r - halfW), y: cy + sinA * Math.max(0.5, r - halfW) });
        }
        const ring = [...outer, ...inner.reverse()];
        if (ring.length < 3) return '';
        let sd = `M ${ring[0].x.toFixed(1)} ${ring[0].y.toFixed(1)}`;
        for (let i = 1; i < ring.length; i++) {
          sd += ` L ${ring[i].x.toFixed(1)} ${ring[i].y.toFixed(1)}`;
        }
        sd += ' Z';
        return sd;
      };

      // 1. Dense twisted core silhouette
      const coreScale = Math.max(0.28, 0.56 - Math.min(0.2, turns * 0.035));
      const coreSteps = 36;
      const corePts: { x: number; y: number }[] = [];
      for (let i = 0; i < coreSteps; i++) {
        const a = (i / coreSteps) * Math.PI * 2;
        const wobble = 1 + Math.sin(a * 2 + totalRad * 0.6) * 0.07 + Math.cos(a * 3 - totalRad * 0.4) * 0.04;
        const r = safeR * coreScale * wobble;
        corePts.push({ x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r });
      }
      {
        const m0x = (corePts[corePts.length - 1].x + corePts[0].x) / 2;
        const m0y = (corePts[corePts.length - 1].y + corePts[0].y) / 2;
        let cd = `M ${m0x.toFixed(1)} ${m0y.toFixed(1)}`;
        for (let i = 0; i < corePts.length; i++) {
          const p1 = corePts[i];
          const p2 = corePts[(i + 1) % corePts.length];
          cd += ` Q ${p1.x.toFixed(1)} ${p1.y.toFixed(1)} ${((p1.x + p2.x) / 2).toFixed(1)} ${((p1.y + p2.y) / 2).toFixed(1)}`;
        }
        subpaths.push(cd + ' Z');
      }

      // 2. Primary sweeping spiral vortex arms (more wrap & wider sweep for every extra round)
      const armCount = 2 + Math.min(2, Math.floor(turns / 2.2));
      const armWrapRad = sign * Math.min(Math.PI * 4.4, Math.PI * 1.15 + turns * 0.52);
      const outerReach = safeR * Math.min(2.15, 0.92 + Math.min(1.2, turns * 0.19));
      const armSteps = Math.min(96, Math.max(44, Math.round(40 + turns * 12)));

      for (let aIdx = 0; aIdx < armCount; aIdx++) {
        const startAngle = (aIdx / armCount) * Math.PI * 2 + totalRad * 0.35;
        const rStart = safeR * (coreScale * 0.72 + (aIdx % 2) * 0.08);
        const rEnd = outerReach * (0.76 + (aIdx % 2) * 0.12);
        const armWidth = safeR * (0.24 - Math.min(0.08, turns * 0.012));
        subpaths.push(
          buildTaperedArc(rStart, rEnd, startAngle, armWrapRad * (0.86 + (aIdx % 2) * 0.1), armWidth, 0.8, armSteps, 'arm')
        );

        // Secondary crisp inner crescent wrapping inside the arm gap
        const innerSweep = sign * Math.min(Math.PI * 1.9, Math.PI * 0.72 + turns * 0.25);
        subpaths.push(
          buildTaperedArc(
            safeR * (coreScale * 0.88),
            safeR * (coreScale * 1.48),
            startAngle + sign * 0.55,
            innerSweep,
            safeR * 0.11,
            0.3,
            34,
            'crescent'
          )
        );
      }

      // 3. Outer wispy concentric spiral filaments — count & orbit length grow with each full turn!
      const filamentCount = Math.min(20, Math.max(3, Math.round(2 + turns * 2.8)));
      for (let f = 0; f < filamentCount; f++) {
        const frac = f / Math.max(1, filamentCount - 1);
        const seed = seededRand(f * 13.7 + 3.1);
        const baseR = safeR * (0.68 + frac * (0.34 + Math.min(0.92, turns * 0.15)));
        const rDelta = safeR * (0.08 + seed * 0.18) * (0.6 + Math.min(1.0, turns * 0.18));
        const aStart = seed * Math.PI * 2 + totalRad * (0.25 + frac * 0.55);
        const aSweep = sign * (Math.PI * (0.65 + seed * 1.15 + Math.min(1.2, turns * 0.18)));
        const thickness = safeR * (0.008 + (1 - frac) * 0.022 * (0.5 + seed * 0.7));
        subpaths.push(
          buildTaperedArc(baseR, baseR + rDelta, aStart, aSweep, Math.max(0.8, thickness), 0.15, 36, 'filament')
        );
      }

      // 4. Add subtle tight inner ribbon swirl lines proportional to turns
      const innerBands = Math.min(6, Math.max(1, Math.floor(turns * 1.1)));
      for (let b = 0; b < innerBands; b++) {
        const frac = (b + 1) / (innerBands + 1);
        const aStart = b * 2.1 - totalRad * 0.4;
        const aSweep = sign * (Math.PI * (0.95 + Math.min(1.5, turns * 0.25)));
        const rStart = safeR * (coreScale * 0.45 + frac * 0.35);
        const rEnd = rStart + safeR * 0.22;
        subpaths.push(
          buildTaperedArc(rStart, rEnd, aStart, aSweep, Math.max(1.2, safeR * 0.032), 0.2, 32, 'filament')
        );
      }

      return subpaths.filter(Boolean).join(' ');
    }
  }

  if (outPts.length < 3) return '';

  // Emit sharp polyline for non-smooth Zipper, silky quadratic spline otherwise
  if (params.mode === 'zipper' && !params.zipperSmooth) {
    return (
      outPts
        .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
        .join(' ') + ' Z'
    );
  }

  const mid0x = (outPts[outPts.length - 1].x + outPts[0].x) / 2;
  const mid0y = (outPts[outPts.length - 1].y + outPts[0].y) / 2;
  let d = `M ${mid0x.toFixed(1)} ${mid0y.toFixed(1)}`;
  for (let i = 0; i < outPts.length; i++) {
    const p1 = outPts[i];
    const p2 = outPts[(i + 1) % outPts.length];
    const mx = (p1.x + p2.x) / 2;
    const my = (p1.y + p2.y) / 2;
    d += ` Q ${p1.x.toFixed(1)} ${p1.y.toFixed(1)} ${mx.toFixed(1)} ${my.toFixed(1)}`;
  }
  d += ' Z';
  return d;
}

/**
 * Applies or updates a live, non-destructive vector distortion on the target object.
 * Always computes from the stored original contour so tweaking sliders never degrades geometry.
 */
export function applyLiveDistortion(
  canvas: fabric.Canvas,
  target: fabric.FabricObject,
  params: DistortParams
): fabric.FabricObject {
  const existingCfg = (target as any).distortConfig as DistortObjectConfig | undefined;

  // Handle non-vector objects (text/image/groups) via transform fallback
  const isVectorShape =
    ['rect', 'ellipse', 'circle', 'polygon', 'polyline', 'path'].includes(target.type || '') ||
    Boolean(existingCfg);

  if (!isVectorShape) {
    const origSkewX = (target as any)._distortOrigSkewX ?? (target.skewX || 0);
    const origSkewY = (target as any)._distortOrigSkewY ?? (target.skewY || 0);
    (target as any)._distortOrigSkewX = origSkewX;
    (target as any)._distortOrigSkewY = origSkewY;
    const dir = params.twisterClockwise ? 1 : -1;
    if (params.mode === 'twister') {
      const deg = (params.twisterRotations * 360 + params.twisterDegrees) * dir;
      target.set({ skewX: origSkewX + Math.max(-45, Math.min(45, deg * 0.12)) });
    } else if (params.mode === 'push_pull') {
      target.set({ skewY: origSkewY + Math.max(-45, Math.min(45, params.pushPullAmplitude * 0.2)) });
    } else {
      target.set({
        skewX: origSkewX + (params.zipperAmplitude * 0.35),
        skewY: origSkewY - (params.zipperAmplitude * 0.2),
      });
    }
    (target as any).distortConfig = {
      params: { ...params },
      origPoints: [],
      origCenter: { x: target.getCenterPoint().x, y: target.getCenterPoint().y },
      origRadius: 50,
    } satisfies DistortObjectConfig;
    (target as any).hasEffects = true;
    target.setCoords();
    canvas.requestRenderAll();
    return target;
  }

  let cfg: DistortObjectConfig;
  if (existingCfg && Array.isArray(existingCfg.origPoints) && existingCfg.origPoints.length >= 4) {
    cfg = {
      ...existingCfg,
      params: { ...params },
    };
  } else {
    const sampled = sampleObjectContour(target);
    let origJson: string | undefined;
    try {
      origJson = JSON.stringify(target.toObject());
    } catch {}
    cfg = {
      params: { ...params },
      origPoints: sampled.points,
      origCenter: sampled.center,
      origRadius: sampled.radius,
      origJson,
      origBounds: target.getBoundingRect(),
    };
  }

  const d = computeDistortedPathD(cfg.origPoints, cfg.origCenter, cfg.origRadius, cfg.params);
  if (!d) return target;

  const totalDeg =
    Math.max(0, Math.min(10, Math.round(cfg.params.twisterRotations || 0))) * 360 +
    Math.max(0, Math.min(359, Number(cfg.params.twisterDegrees || 0)));
  const isVortexSwirl = cfg.params.mode === 'twister' && totalDeg >= 144;

  // Preserve original solid color or fall back to vibrant cyan/green
  let baseFill = target.fill ?? '#29b6f6';
  let origStroke = target.stroke ?? '#000000';
  let origStrokeWidth = target.strokeWidth ?? 1;
  if (cfg.origJson) {
    try {
      const parsed = JSON.parse(cfg.origJson);
      if (parsed.fill) baseFill = parsed.fill;
      if (parsed.stroke !== undefined) origStroke = parsed.stroke;
      if (parsed.strokeWidth !== undefined) origStrokeWidth = parsed.strokeWidth;
    } catch {}
  }
  const hasVisibleFill = baseFill && baseFill !== 'transparent' && baseFill !== 'none';
  const swirlFill = hasVisibleFill
    ? baseFill
    : typeof origStroke === 'string' && origStroke !== 'transparent' && origStroke !== 'none'
    ? origStroke
    : '#29b6f6';

  const idx = canvas.getObjects().indexOf(target);
  const distorted = new fabric.Path(d, {
    fill: isVortexSwirl ? swirlFill : baseFill,
    // Keep wispy spiral filaments razor-sharp by omitting heavy black outlines on multi-turn vortexes
    stroke: isVortexSwirl ? 'transparent' : origStroke,
    strokeWidth: isVortexSwirl ? 0 : origStrokeWidth,
    strokeUniform: true,
    opacity: target.opacity ?? 1,
    shadow: target.shadow || null,
    objectCaching: false,
    noScaleCache: true,
  });

  (distorted as any).isCurve = true;
  (distorted as any).hasEffects = true;
  (distorted as any).distortConfig = cfg;
  if ((target as any).id) (distorted as any).id = (target as any).id;
  ensureObjectId(distorted, `Distort (${params.mode})`);

  canvas.remove(target);
  if (idx >= 0) canvas.insertAt(idx, distorted);
  else canvas.add(distorted);
  canvas.setActiveObject(distorted);
  canvas.requestRenderAll();
  return distorted;
}

/** Bakes current distortion as the new baseline so user can stack another distortion cleanly */
export function bakeDistortionForStack(target: fabric.FabricObject): void {
  delete (target as any).distortConfig;
}

/** Restores the original undistorted object when clicking Clear Distortion */
export async function clearDistortionFromObject(
  canvas: fabric.Canvas,
  target: fabric.FabricObject
): Promise<fabric.FabricObject | null> {
  const cfg = (target as any).distortConfig as DistortObjectConfig | undefined;
  if (!cfg) return target;

  // Non-vector fallback restore
  if (!cfg.origJson) {
    if ((target as any)._distortOrigSkewX !== undefined) {
      target.set({
        skewX: (target as any)._distortOrigSkewX,
        skewY: (target as any)._distortOrigSkewY ?? 0,
      });
      delete (target as any)._distortOrigSkewX;
      delete (target as any)._distortOrigSkewY;
    }
    delete (target as any).distortConfig;
    (target as any).hasEffects = false;
    target.setCoords();
    canvas.requestRenderAll();
    return target;
  }

  try {
    const parsed = JSON.parse(cfg.origJson);
    const objs = await fabric.util.enlivenObjects([parsed]);
    const restored = objs[0] as fabric.FabricObject | undefined;
    if (!restored) return target;
    delete (restored as any).distortConfig;
    (restored as any).hasEffects = false;
    const idx = canvas.getObjects().indexOf(target);
    canvas.remove(target);
    if (idx >= 0) canvas.insertAt(idx, restored);
    else canvas.add(restored);
    restored.setCoords();
    canvas.setActiveObject(restored);
    canvas.requestRenderAll();
    return restored;
  } catch {
    delete (target as any).distortConfig;
    canvas.requestRenderAll();
    return target;
  }
}
