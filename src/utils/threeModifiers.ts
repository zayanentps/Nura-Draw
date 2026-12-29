import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { ModifierItem, ModifierType, Primitive3DKind } from '../types/three3d';
import { computeBooleanCSG } from './threeMeshEdit';

const MAX_SAFE_VERTICES = 140000;

export const PRIMITIVE_CATALOG: {
  kind: Primitive3DKind;
  label: string;
  group: 'basic' | 'profile' | 'assembly';
}[] = [
  { kind: 'cube', label: 'Cube', group: 'basic' },
  { kind: 'sphere', label: 'Sphere', group: 'basic' },
  { kind: 'cylinder', label: 'Cylinder', group: 'basic' },
  { kind: 'cone', label: 'Cone', group: 'basic' },
  { kind: 'torus', label: 'Torus', group: 'basic' },
  { kind: 'torus_knot', label: 'Torus Knot', group: 'basic' },
  { kind: 'capsule', label: 'Capsule', group: 'basic' },
  { kind: 'plane', label: 'Plane', group: 'basic' },
  { kind: 'icosahedron', label: 'Geodesic', group: 'basic' },
  { kind: 'prism', label: 'Hex Prism', group: 'profile' },
  { kind: 'star_extrude', label: 'Extruded Star', group: 'profile' },
  { kind: 'lathe_vase', label: 'Lathe Vase', group: 'profile' },
  { kind: 'arch_column', label: 'Column Assembly', group: 'assembly' },
  { kind: 'studio_lamp', label: 'Studio Lamp', group: 'assembly' },
  { kind: 'gear_assembly', label: 'Gear Assembly', group: 'assembly' },
];

export const MODIFIER_CATALOG: {
  type: ModifierType;
  label: string;
  summary: string;
}[] = [
  { type: 'subdivision', label: 'Subdivision', summary: 'Subdivide & smooth surface faces' },
  { type: 'bevel', label: 'Bevel', summary: 'Expand & chamfer hard corners' },
  { type: 'solidify', label: 'Solidify', summary: 'Add shell wall thickness' },
  { type: 'mirror', label: 'Mirror', summary: 'Reflect geometry across X / Y / Z' },
  { type: 'array', label: 'Array', summary: 'Repeat in linear or radial pattern' },
  { type: 'twist', label: 'Twist', summary: 'Helical torsion along axis' },
  { type: 'bend', label: 'Bend', summary: 'Curved arc deformation' },
  { type: 'taper', label: 'Taper', summary: 'Flare or narrow cross-section' },
  { type: 'displace', label: 'Displace', summary: 'Harmonic surface relief waves' },
  { type: 'wireframe', label: 'Wireframe Cage', summary: 'Convert edges into 3D lattice struts' },
  { type: 'boolean', label: 'Boolean (CSG)', summary: 'Union, Difference, or Intersect another mesh' },
  { type: 'edit_poly', label: 'Edit Poly', summary: 'Non-destructive sub-object polygon editing layer' },
];

export function createDefaultModifier(type: ModifierType): ModifierItem {
  const id = `mod_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  switch (type) {
    case 'subdivision':
      return { id, type, enabled: true, levels: 1, smoothness: 0.75 };
    case 'bevel':
      return { id, type, enabled: true, bevelAmount: 0.08 };
    case 'solidify':
      return { id, type, enabled: true, thickness: 0.14 };
    case 'mirror':
      return { id, type, enabled: true, axis: 'x', mirrorOffset: 0.9, mergeOriginal: true };
    case 'array':
      return { id, type, enabled: true, arrayMode: 'linear', count: 3, spacing: 1.8 };
    case 'twist':
      return { id, type, enabled: true, axis: 'y', angleDeg: 90 };
    case 'bend':
      return { id, type, enabled: true, axis: 'x', angleDeg: 55 };
    case 'taper':
      return { id, type, enabled: true, taperFactor: 0.45 };
    case 'displace':
      return { id, type, enabled: true, amplitude: 0.12, frequency: 4 };
    case 'wireframe':
      return { id, type, enabled: true, strutRadius: 0.024, edgeThreshold: 12 };
    case 'boolean':
      return { id, type, enabled: true, booleanOp: 'difference', booleanTargetId: '' };
    case 'edit_poly':
      return { id, type, enabled: true };
  }
}

export interface PrimitiveSegmentSpec {
  defaultH: number;
  defaultV: number;
  minH: number;
  maxH: number;
  minV: number;
  maxV: number;
  labelH: string;
  labelV: string;
  supportsV: boolean;
}

export const PRIMITIVE_SEGMENT_SPECS: Partial<Record<Primitive3DKind, PrimitiveSegmentSpec>> = {
  cube: { defaultH: 1, defaultV: 1, minH: 1, maxH: 48, minV: 1, maxV: 48, labelH: 'Horizontal', labelV: 'Vertical', supportsV: true },
  sphere: { defaultH: 36, defaultV: 24, minH: 6, maxH: 96, minV: 4, maxV: 64, labelH: 'Horizontal', labelV: 'Vertical', supportsV: true },
  cylinder: { defaultH: 32, defaultV: 10, minH: 6, maxH: 96, minV: 1, maxV: 48, labelH: 'Horizontal', labelV: 'Vertical', supportsV: true },
  cone: { defaultH: 32, defaultV: 10, minH: 6, maxH: 96, minV: 1, maxV: 48, labelH: 'Horizontal', labelV: 'Vertical', supportsV: true },
  torus: { defaultH: 64, defaultV: 24, minH: 8, maxH: 128, minV: 6, maxV: 64, labelH: 'Horizontal', labelV: 'Vertical', supportsV: true },
  torus_knot: { defaultH: 128, defaultV: 24, minH: 16, maxH: 256, minV: 6, maxV: 64, labelH: 'Horizontal', labelV: 'Vertical', supportsV: true },
  capsule: { defaultH: 24, defaultV: 12, minH: 6, maxH: 64, minV: 2, maxV: 32, labelH: 'Horizontal', labelV: 'Vertical', supportsV: true },
  plane: { defaultH: 18, defaultV: 18, minH: 1, maxH: 64, minV: 1, maxV: 64, labelH: 'Horizontal', labelV: 'Vertical', supportsV: true },
  prism: { defaultH: 6, defaultV: 8, minH: 3, maxH: 64, minV: 1, maxV: 48, labelH: 'Horizontal', labelV: 'Vertical', supportsV: true },
  icosahedron: { defaultH: 1, defaultV: 1, minH: 0, maxH: 5, minV: 0, maxV: 5, labelH: 'Horizontal (Subdiv)', labelV: 'Vertical', supportsV: false },
  star_extrude: { defaultH: 12, defaultV: 2, minH: 4, maxH: 32, minV: 1, maxV: 24, labelH: 'Horizontal (Bevel)', labelV: 'Vertical (Steps)', supportsV: true },
  lathe_vase: { defaultH: 40, defaultV: 1, minH: 6, maxH: 96, minV: 1, maxV: 1, labelH: 'Horizontal (Radial)', labelV: 'Vertical', supportsV: false },
};

export function getPrimitiveSegmentSpec(kind: string | undefined): PrimitiveSegmentSpec | null {
  if (!kind) return null;
  return PRIMITIVE_SEGMENT_SPECS[kind as Primitive3DKind] || null;
}

export function createBoxGeometryWithRadius(
  width: number,
  height: number,
  depth: number,
  radius: number,
  segmentsH = 1,
  segmentsV = 1
): THREE.BufferGeometry {
  const safeW = Math.max(0.001, width);
  const safeH = Math.max(0.001, height);
  const safeD = Math.max(0.001, depth);
  const segH = Math.max(1, Math.min(48, Math.round(segmentsH)));
  const segV = Math.max(1, Math.min(48, Math.round(segmentsV)));
  const maxR = Math.min(safeW, safeH, safeD) * 0.49;
  const clampedR = Math.max(0, Math.min(radius, maxR));
  if (clampedR <= 0.0005) {
    return new THREE.BoxGeometry(safeW, safeH, safeD, segH, segV, segH);
  }
  const roundSegs = Math.max(1, Math.min(16, Math.round((segH + segV) / 2)));
  return new RoundedBoxGeometry(safeW, safeH, safeD, roundSegs, clampedR);
}

export function createBaseGeometryForPrimitive(
  kind: Exclude<Primitive3DKind, 'arch_column' | 'studio_lamp' | 'gear_assembly'>,
  opts?: {
    segmentsH?: number;
    segmentsV?: number;
    boxRadius?: number;
    boxSize?: [number, number, number];
  }
): THREE.BufferGeometry {
  const spec = PRIMITIVE_SEGMENT_SPECS[kind];
  const clamp = (v: number | undefined, min: number, max: number, fallback: number) =>
    Math.max(min, Math.min(max, Math.round(Number.isFinite(v) ? (v as number) : fallback)));
  const segH = spec ? clamp(opts?.segmentsH, spec.minH, spec.maxH, spec.defaultH) : 16;
  const segV = spec ? clamp(opts?.segmentsV, spec.minV, spec.maxV, spec.defaultV) : 8;

  let geo: THREE.BufferGeometry;
  switch (kind) {
    case 'cube': {
      const [bw, bh, bd] = opts?.boxSize ?? [1.4, 1.4, 1.4];
      const br = opts?.boxRadius ?? 0;
      geo = createBoxGeometryWithRadius(bw, bh, bd, br, segH, segV);
      break;
    }
    case 'sphere':
      geo = new THREE.SphereGeometry(0.85, segH, segV);
      break;
    case 'cylinder':
      geo = new THREE.CylinderGeometry(0.7, 0.7, 1.6, segH, segV);
      break;
    case 'cone':
      geo = new THREE.ConeGeometry(0.85, 1.65, segH, segV);
      break;
    case 'torus':
      geo = new THREE.TorusGeometry(0.78, 0.28, segV, segH);
      break;
    case 'torus_knot':
      geo = new THREE.TorusKnotGeometry(0.65, 0.2, segH, segV, 2, 3);
      break;
    case 'capsule':
      geo = new THREE.CapsuleGeometry(0.52, 0.85, segV, segH);
      break;
    case 'plane':
      geo = new THREE.PlaneGeometry(2.2, 2.2, segH, segV);
      geo.rotateX(-Math.PI / 2);
      break;
    case 'icosahedron':
      geo = new THREE.IcosahedronGeometry(0.9, segH);
      break;
    case 'prism':
      geo = new THREE.CylinderGeometry(0.82, 0.82, 1.5, segH, segV);
      break;
    case 'star_extrude': {
      const shape = new THREE.Shape();
      const spikes = 5;
      const outer = 0.95;
      const inner = 0.44;
      for (let i = 0; i < spikes * 2; i++) {
        const r = i % 2 === 0 ? outer : inner;
        const a = (i / (spikes * 2)) * Math.PI * 2 - Math.PI / 2;
        const px = Math.cos(a) * r;
        const py = Math.sin(a) * r;
        if (i === 0) shape.moveTo(px, py);
        else shape.lineTo(px, py);
      }
      shape.closePath();
      geo = new THREE.ExtrudeGeometry(shape, {
        depth: 0.45,
        steps: segV,
        bevelEnabled: true,
        bevelThickness: 0.08,
        bevelSize: 0.06,
        bevelSegments: Math.max(1, Math.min(8, Math.round(segH / 4))),
      });
      geo.center();
      break;
    }
    case 'lathe_vase': {
      const pts: THREE.Vector2[] = [
        new THREE.Vector2(0.0, 0.0),
        new THREE.Vector2(0.52, 0.0),
        new THREE.Vector2(0.58, 0.14),
        new THREE.Vector2(0.78, 0.55),
        new THREE.Vector2(0.68, 1.05),
        new THREE.Vector2(0.36, 1.42),
        new THREE.Vector2(0.46, 1.72),
        new THREE.Vector2(0.39, 1.75),
        new THREE.Vector2(0.3, 1.42),
        new THREE.Vector2(0.56, 1.02),
        new THREE.Vector2(0.64, 0.55),
        new THREE.Vector2(0.0, 0.15),
      ];
      geo = new THREE.LatheGeometry(pts, segH);
      geo.center();
      break;
    }
  }
  geo.computeVertexNormals();
  return geo;
}

export function buildCompositeAssemblyGroup(
  kind: 'arch_column' | 'studio_lamp' | 'gear_assembly',
  createPartMaterial: (
    role: 'primary' | 'secondary' | 'accent' | 'emissive'
  ) => THREE.MeshPhysicalMaterial
): THREE.Group {
  const group = new THREE.Group();

  if (kind === 'arch_column') {
    const baseMat = createPartMaterial('secondary');
    const shaftMat = createPartMaterial('primary');
    const trimMat = createPartMaterial('accent');

    const plinth = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.24, 1.5, 4, 2, 4), baseMat);
    plinth.position.y = 0.12;
    plinth.name = 'Plinth Base';

    const torusBase = new THREE.Mesh(new THREE.TorusGeometry(0.52, 0.1, 16, 36), trimMat);
    torusBase.rotation.x = Math.PI / 2;
    torusBase.position.y = 0.3;
    torusBase.name = 'Lower Molding';

    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.48, 2.0, 24, 8), shaftMat);
    shaft.position.y = 1.32;
    shaft.name = 'Fluted Shaft';

    const neck = new THREE.Mesh(new THREE.TorusGeometry(0.45, 0.075, 14, 32), trimMat);
    neck.rotation.x = Math.PI / 2;
    neck.position.y = 2.34;
    neck.name = 'Capital Collar';

    const capital = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.43, 0.28, 24, 4), baseMat);
    capital.position.y = 2.52;
    capital.name = 'Echinus Capital';

    const abacus = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.2, 1.48, 4, 2, 4), baseMat);
    abacus.position.y = 2.74;
    abacus.name = 'Abacus Cap';

    group.add(plinth, torusBase, shaft, neck, capital, abacus);
  } else if (kind === 'studio_lamp') {
    const baseMat = createPartMaterial('secondary');
    const armMat = createPartMaterial('accent');
    const shadeMat = createPartMaterial('primary');
    const bulbMat = createPartMaterial('emissive');

    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.72, 0.14, 32, 2), baseMat);
    base.position.y = 0.07;
    base.name = 'Weighted Base';

    const lowerStem = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 1.3, 16, 4), armMat);
    lowerStem.position.set(0, 0.74, -0.18);
    lowerStem.rotation.x = -0.22;
    lowerStem.name = 'Lower Arm';

    const joint = new THREE.Mesh(new THREE.SphereGeometry(0.11, 20, 16), armMat);
    joint.position.set(0, 1.38, -0.32);
    joint.name = 'Articulated Joint';

    const upperArm = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.055, 1.05, 16, 4), armMat);
    upperArm.position.set(0, 1.72, 0.08);
    upperArm.rotation.x = 0.72;
    upperArm.name = 'Upper Boom';

    const shade = new THREE.Mesh(new THREE.ConeGeometry(0.55, 0.65, 32, 4, true), shadeMat);
    shade.position.set(0, 1.92, 0.5);
    shade.rotation.x = -0.45;
    shade.material.side = THREE.DoubleSide;
    shade.name = 'Spun Shade';

    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.19, 20, 16), bulbMat);
    bulb.position.set(0, 1.8, 0.55);
    bulb.name = 'Diffuser Bulb';

    group.add(base, lowerStem, joint, upperArm, shade, bulb);
  } else {
    // Gear Assembly (composite multi-part bevelled gear + shaft + flange + bolts)
    const gearMat = createPartMaterial('primary');
    const shaftMat = createPartMaterial('accent');
    const flangeMat = createPartMaterial('secondary');

    const teeth = 14;
    const outerR = 0.95;
    const rootR = 0.74;
    const gearShape = new THREE.Shape();
    for (let i = 0; i < teeth; i++) {
      const a0 = (i / teeth) * Math.PI * 2;
      const step = (Math.PI * 2) / teeth;
      const p0 = [Math.cos(a0) * rootR, Math.sin(a0) * rootR];
      const p1 = [Math.cos(a0 + step * 0.16) * rootR, Math.sin(a0 + step * 0.16) * rootR];
      const p2 = [Math.cos(a0 + step * 0.28) * outerR, Math.sin(a0 + step * 0.28) * outerR];
      const p3 = [Math.cos(a0 + step * 0.54) * outerR, Math.sin(a0 + step * 0.54) * outerR];
      const p4 = [Math.cos(a0 + step * 0.66) * rootR, Math.sin(a0 + step * 0.66) * rootR];
      if (i === 0) gearShape.moveTo(p0[0], p0[1]);
      else gearShape.lineTo(p0[0], p0[1]);
      gearShape.lineTo(p1[0], p1[1]);
      gearShape.lineTo(p2[0], p2[1]);
      gearShape.lineTo(p3[0], p3[1]);
      gearShape.lineTo(p4[0], p4[1]);
    }
    gearShape.closePath();

    const hole = new THREE.Path();
    hole.absarc(0, 0, 0.22, 0, Math.PI * 2, true);
    gearShape.holes.push(hole);

    const gearGeo = new THREE.ExtrudeGeometry(gearShape, {
      depth: 0.28,
      bevelEnabled: true,
      bevelThickness: 0.035,
      bevelSize: 0.03,
      bevelSegments: 2,
    });
    gearGeo.center();
    gearGeo.rotateX(Math.PI / 2);

    const gearMesh = new THREE.Mesh(gearGeo, gearMat);
    gearMesh.position.y = 0.36;
    gearMesh.name = 'Spur Gear';

    const flange = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.58, 0.14, 28, 2), flangeMat);
    flange.position.y = 0.14;
    flange.name = 'Bearing Flange';

    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.95, 24, 2), shaftMat);
    shaft.position.y = 0.48;
    shaft.name = 'Drive Shaft';

    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.34, 0.1, 24, 2), shaftMat);
    cap.position.y = 0.54;
    cap.name = 'Retainer Collar';

    group.add(flange, gearMesh, shaft, cap);

    for (let b = 0; b < 4; b++) {
      const ang = (b / 4) * Math.PI * 2 + Math.PI / 4;
      const bolt = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.16, 6, 1), shaftMat);
      bolt.position.set(Math.cos(ang) * 0.42, 0.46, Math.sin(ang) * 0.42);
      bolt.name = `Hex Bolt ${b + 1}`;
      group.add(bolt);
    }
  }

  group.traverse((child) => {
    if ((child as THREE.Mesh).isMesh) {
      const m = child as THREE.Mesh;
      m.castShadow = true;
      m.receiveShadow = true;
      if (m.geometry) {
        m.geometry.computeVertexNormals();
      }
    }
  });

  return group;
}

export function placeObjectOnGround(obj: THREE.Object3D): void {
  obj.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(obj);
  if (!box.isEmpty() && Number.isFinite(box.min.y)) {
    obj.position.y -= box.min.y;
    obj.updateMatrixWorld(true);
  }
}

/**
 * Converts a Fabric.js 2D canvas object (rect, circle, ellipse, polygon, path, or bounding outline)
 * into an extruded beveled 3D mesh for seamless 2D -> 3D design workflows.
 */
export function createExtrudedGeometryFromFabricObject(
  fabricObj: any,
  depth = 0.45,
  bevelSize = 0.05
): { geometry: THREE.BufferGeometry; color: string; name: string } | null {
  if (!fabricObj) return null;
  const type = String(fabricObj.type || '').toLowerCase();
  const fill =
    typeof fabricObj.fill === 'string' && fabricObj.fill !== 'transparent'
      ? fabricObj.fill
      : '#2563eb';
  const shape = new THREE.Shape();

  if (type === 'circle') {
    const r = Math.max(0.2, Math.min(1.5, ((Number(fabricObj.radius) || 50) / 80)));
    shape.absarc(0, 0, r, 0, Math.PI * 2, false);
  } else if (type === 'ellipse') {
    const rx = Math.max(0.2, Math.min(1.8, (Number(fabricObj.rx) || 60) / 80));
    const ry = Math.max(0.2, Math.min(1.8, (Number(fabricObj.ry) || 40) / 80));
    shape.absellipse(0, 0, rx, ry, 0, Math.PI * 2, false, 0);
  } else if (
    (type === 'polygon' || type === 'polyline') &&
    Array.isArray(fabricObj.points) &&
    fabricObj.points.length >= 3
  ) {
    const pts = fabricObj.points as { x: number; y: number }[];
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    pts.forEach((p) => {
      minX = Math.min(minX, p.x);
      maxX = Math.max(maxX, p.x);
      minY = Math.min(minY, p.y);
      maxY = Math.max(maxY, p.y);
    });
    const span = Math.max(maxX - minX, maxY - minY, 1);
    const scale = 1.8 / span;
    const cx = (minX + maxX) / 2;
    const cy = (minY + maxY) / 2;
    pts.forEach((p, idx) => {
      const sx = (p.x - cx) * scale;
      const sy = -(p.y - cy) * scale;
      if (idx === 0) shape.moveTo(sx, sy);
      else shape.lineTo(sx, sy);
    });
    shape.closePath();
  } else if (type === 'path' && Array.isArray(fabricObj.path) && fabricObj.path.length >= 2) {
    const cmds = fabricObj.path as any[][];
    const pts: { x: number; y: number }[] = [];
    for (const c of cmds) {
      if (c[0] === 'M' || c[0] === 'L') pts.push({ x: Number(c[1]), y: Number(c[2]) });
      else if (c[0] === 'Q') pts.push({ x: Number(c[3]), y: Number(c[4]) });
      else if (c[0] === 'C') pts.push({ x: Number(c[5]), y: Number(c[6]) });
    }
    if (pts.length >= 3) {
      let minX = Infinity;
      let maxX = -Infinity;
      let minY = Infinity;
      let maxY = -Infinity;
      pts.forEach((p) => {
        minX = Math.min(minX, p.x);
        maxX = Math.max(maxX, p.x);
        minY = Math.min(minY, p.y);
        maxY = Math.max(maxY, p.y);
      });
      const span = Math.max(maxX - minX, maxY - minY, 1);
      const scale = 1.9 / span;
      const cx = (minX + maxX) / 2;
      const cy = (minY + maxY) / 2;
      for (const c of cmds) {
        const op = c[0];
        if (op === 'M') shape.moveTo((c[1] - cx) * scale, -(c[2] - cy) * scale);
        else if (op === 'L') shape.lineTo((c[1] - cx) * scale, -(c[2] - cy) * scale);
        else if (op === 'Q') {
          shape.quadraticCurveTo(
            (c[1] - cx) * scale,
            -(c[2] - cy) * scale,
            (c[3] - cx) * scale,
            -(c[4] - cy) * scale
          );
        } else if (op === 'C') {
          shape.bezierCurveTo(
            (c[1] - cx) * scale,
            -(c[2] - cy) * scale,
            (c[3] - cx) * scale,
            -(c[4] - cy) * scale,
            (c[5] - cx) * scale,
            -(c[6] - cy) * scale
          );
        } else if (op === 'Z' || op === 'z') {
          shape.closePath();
        }
      }
    } else {
      shape.moveTo(-0.8, -0.5);
      shape.lineTo(0.8, -0.5);
      shape.lineTo(0.8, 0.5);
      shape.lineTo(-0.8, 0.5);
      shape.closePath();
    }
  } else {
    const w = Math.max(40, Number(fabricObj.width || 120) * Math.abs(Number(fabricObj.scaleX || 1)));
    const h = Math.max(40, Number(fabricObj.height || 90) * Math.abs(Number(fabricObj.scaleY || 1)));
    const span = Math.max(w, h, 1);
    const sw = (w / span) * 1.7;
    const sh = (h / span) * 1.7;
    const rx = Math.min(sw * 0.45, ((Number(fabricObj.rx) || 0) / span) * 1.7);
    if (rx > 0.01) {
      const hw = sw / 2;
      const hh = sh / 2;
      shape.moveTo(-hw + rx, -hh);
      shape.lineTo(hw - rx, -hh);
      shape.quadraticCurveTo(hw, -hh, hw, -hh + rx);
      shape.lineTo(hw, hh - rx);
      shape.quadraticCurveTo(hw, hh, hw - rx, hh);
      shape.lineTo(-hw + rx, hh);
      shape.quadraticCurveTo(-hw, hh, -hw, hh - rx);
      shape.lineTo(-hw, -hh + rx);
      shape.quadraticCurveTo(-hw, -hh, -hw + rx, -hh);
    } else {
      shape.moveTo(-sw / 2, -sh / 2);
      shape.lineTo(sw / 2, -sh / 2);
      shape.lineTo(sw / 2, sh / 2);
      shape.lineTo(-sw / 2, sh / 2);
      shape.closePath();
    }
  }

  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(0.1, depth),
    steps: 2,
    bevelEnabled: bevelSize > 0.005,
    bevelThickness: bevelSize,
    bevelSize,
    bevelSegments: 3,
  });
  geometry.center();
  geometry.computeVertexNormals();

  return {
    geometry,
    color: /^#[0-9a-f]{3,8}$/i.test(fill) ? fill : '#2563eb',
    name: fabricObj.name || `2D Extrude (${type || 'Shape'})`,
  };
}

function ensureNonIndexedTriangles(geo: THREE.BufferGeometry): THREE.BufferGeometry {
  const work = geo.index ? geo.toNonIndexed() : geo.clone();
  if (!work.getAttribute('normal')) {
    work.computeVertexNormals();
  }
  return work;
}

function applySubdivisionOnce(
  geo: THREE.BufferGeometry,
  smoothness: number
): THREE.BufferGeometry {
  const triGeo = ensureNonIndexedTriangles(geo);
  const posAttr = triGeo.getAttribute('position');
  if (!posAttr || posAttr.count * 4 > MAX_SAFE_VERTICES) {
    return triGeo;
  }

  // Smooth vertex displacement table across shared vertex coordinates
  const vertNormals = new Map<string, THREE.Vector3>();
  if (smoothness > 0.01) {
    const merged = mergeVertices(triGeo.clone(), 1e-4);
    merged.computeVertexNormals();
    const mp = merged.getAttribute('position');
    const mn = merged.getAttribute('normal');
    for (let i = 0; i < mp.count; i++) {
      const k = `${mp.getX(i).toFixed(4)}_${mp.getY(i).toFixed(4)}_${mp.getZ(i).toFixed(4)}`;
      vertNormals.set(k, new THREE.Vector3(mn.getX(i), mn.getY(i), mn.getZ(i)));
    }
    merged.dispose();
  }

  const outPositions: number[] = [];
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  const ab = new THREE.Vector3();
  const bc = new THREE.Vector3();
  const ca = new THREE.Vector3();

  const pushTri = (p1: THREE.Vector3, p2: THREE.Vector3, p3: THREE.Vector3) => {
    outPositions.push(p1.x, p1.y, p1.z, p2.x, p2.y, p2.z, p3.x, p3.y, p3.z);
  };

  const getVertNormal = (v: THREE.Vector3): THREE.Vector3 | undefined => {
    const k = `${v.x.toFixed(4)}_${v.y.toFixed(4)}_${v.z.toFixed(4)}`;
    return vertNormals.get(k);
  };

  const smoothMidpoint = (p1: THREE.Vector3, p2: THREE.Vector3, out: THREE.Vector3) => {
    out.copy(p1).add(p2).multiplyScalar(0.5);
    if (smoothness > 0.01) {
      const n1 = getVertNormal(p1);
      const n2 = getVertNormal(p2);
      if (n1 && n2) {
        const avgN = n1.clone().add(n2).normalize();
        const edgeLen = p1.distanceTo(p2);
        out.addScaledVector(avgN, edgeLen * 0.095 * smoothness);
      }
    }
  };

  for (let i = 0; i < posAttr.count; i += 3) {
    a.fromBufferAttribute(posAttr, i);
    b.fromBufferAttribute(posAttr, i + 1);
    c.fromBufferAttribute(posAttr, i + 2);
    smoothMidpoint(a, b, ab);
    smoothMidpoint(b, c, bc);
    smoothMidpoint(c, a, ca);
    pushTri(a, ab, ca);
    pushTri(ab, b, bc);
    pushTri(ca, bc, c);
    pushTri(ab, bc, ca);
  }

  const result = new THREE.BufferGeometry();
  result.setAttribute('position', new THREE.Float32BufferAttribute(outPositions, 3));
  triGeo.dispose();

  const indexed = mergeVertices(result, 1e-4);
  result.dispose();
  indexed.computeVertexNormals();
  return indexed;
}

function applyBevelModifier(geo: THREE.BufferGeometry, amount: number): THREE.BufferGeometry {
  if (amount <= 0.002) return geo.clone();
  // Smooth shared normals first and expand rounded corner transition cleanly
  const work = mergeVertices(ensureNonIndexedTriangles(geo), 1e-4);
  work.computeVertexNormals();
  const pos = work.getAttribute('position');
  const norm = work.getAttribute('normal');
  work.computeBoundingBox();
  const center = new THREE.Vector3();
  work.boundingBox?.getCenter(center);

  const v = new THREE.Vector3();
  const n = new THREE.Vector3();
  const dir = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    n.fromBufferAttribute(norm, i);
    dir.copy(v).sub(center);
    const len = dir.length();
    if (len > 1e-5) {
      dir.normalize();
      // Gently round sharp corners toward smooth spherized chamfer profile
      v.addScaledVector(n, amount * 0.45);
      v.lerp(center.clone().addScaledVector(dir, len + amount * 0.25), Math.min(0.45, amount * 1.4));
      pos.setXYZ(i, v.x, v.y, v.z);
    }
  }
  pos.needsUpdate = true;
  work.computeVertexNormals();
  return work;
}

function applySolidifyModifier(geo: THREE.BufferGeometry, thickness: number): THREE.BufferGeometry {
  if (Math.abs(thickness) < 0.005) return geo.clone();
  const outer = ensureNonIndexedTriangles(geo);
  outer.computeVertexNormals();

  const inner = outer.clone();
  const ip = inner.getAttribute('position');
  const inorm = inner.getAttribute('normal');
  const v = new THREE.Vector3();
  const n = new THREE.Vector3();
  for (let i = 0; i < ip.count; i++) {
    v.fromBufferAttribute(ip, i);
    n.fromBufferAttribute(inorm, i);
    v.addScaledVector(n, -thickness);
    ip.setXYZ(i, v.x, v.y, v.z);
  }
  // Reverse triangle winding on inner wall so normals face inward correctly
  for (let i = 0; i < ip.count; i += 3) {
    const x1 = ip.getX(i + 1);
    const y1 = ip.getY(i + 1);
    const z1 = ip.getZ(i + 1);
    ip.setXYZ(i + 1, ip.getX(i + 2), ip.getY(i + 2), ip.getZ(i + 2));
    ip.setXYZ(i + 2, x1, y1, z1);
  }
  ip.needsUpdate = true;
  inner.computeVertexNormals();

  // Strip optional mismatching attributes before merge
  for (const attr of Object.keys(outer.attributes)) {
    if (attr !== 'position' && attr !== 'normal') outer.deleteAttribute(attr);
  }
  for (const attr of Object.keys(inner.attributes)) {
    if (attr !== 'position' && attr !== 'normal') inner.deleteAttribute(attr);
  }

  const merged = mergeGeometries([outer, inner], false);
  outer.dispose();
  inner.dispose();
  if (!merged) return geo.clone();
  merged.computeVertexNormals();
  return merged;
}

function flipGeometryAxis(
  geo: THREE.BufferGeometry,
  axis: 'x' | 'y' | 'z',
  offset: number
): THREE.BufferGeometry {
  const clone = ensureNonIndexedTriangles(geo);
  const pos = clone.getAttribute('position');
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);
    if (axis === 'x') x = -x + offset;
    else if (axis === 'y') y = -y + offset;
    else z = -z + offset;
    pos.setXYZ(i, x, y, z);
  }
  // Flip triangle winding after mirror reflection
  for (let i = 0; i < pos.count; i += 3) {
    const x1 = pos.getX(i + 1);
    const y1 = pos.getY(i + 1);
    const z1 = pos.getZ(i + 1);
    pos.setXYZ(i + 1, pos.getX(i + 2), pos.getY(i + 2), pos.getZ(i + 2));
    pos.setXYZ(i + 2, x1, y1, z1);
  }
  pos.needsUpdate = true;
  clone.computeVertexNormals();
  return clone;
}

function applyMirrorModifier(
  geo: THREE.BufferGeometry,
  axis: 'x' | 'y' | 'z',
  offset: number,
  mergeOriginal: boolean
): THREE.BufferGeometry {
  const mirrored = flipGeometryAxis(geo, axis, offset);
  if (!mergeOriginal) return mirrored;

  const orig = ensureNonIndexedTriangles(geo);
  for (const attr of Object.keys(orig.attributes)) {
    if (attr !== 'position' && attr !== 'normal') orig.deleteAttribute(attr);
  }
  for (const attr of Object.keys(mirrored.attributes)) {
    if (attr !== 'position' && attr !== 'normal') mirrored.deleteAttribute(attr);
  }
  const merged = mergeGeometries([orig, mirrored], false);
  orig.dispose();
  mirrored.dispose();
  if (!merged) return geo.clone();
  merged.computeVertexNormals();
  return merged;
}

function applyArrayModifier(
  geo: THREE.BufferGeometry,
  mode: 'linear' | 'radial',
  count: number,
  spacing: number
): THREE.BufferGeometry {
  const safeCount = Math.max(1, Math.min(10, Math.round(count)));
  if (safeCount <= 1) return geo.clone();
  const base = ensureNonIndexedTriangles(geo);
  for (const attr of Object.keys(base.attributes)) {
    if (attr !== 'position' && attr !== 'normal') base.deleteAttribute(attr);
  }

  const pieces: THREE.BufferGeometry[] = [];
  let totalVerts = 0;
  for (let i = 0; i < safeCount; i++) {
    if (totalVerts + base.getAttribute('position').count > MAX_SAFE_VERTICES) break;
    const part = base.clone();
    if (mode === 'radial') {
      const angle = (i / safeCount) * Math.PI * 2;
      part.translate(spacing, 0, 0);
      part.rotateY(angle);
    } else {
      part.translate(i * spacing, 0, 0);
    }
    totalVerts += part.getAttribute('position').count;
    pieces.push(part);
  }
  base.dispose();
  if (pieces.length === 0) return geo.clone();
  const merged = mergeGeometries(pieces, false);
  pieces.forEach((p) => p.dispose());
  if (!merged) return geo.clone();
  merged.computeVertexNormals();
  return merged;
}

function applyTwistModifier(
  geo: THREE.BufferGeometry,
  axis: 'x' | 'y' | 'z',
  angleDeg: number
): THREE.BufferGeometry {
  const work = geo.clone();
  work.computeBoundingBox();
  const bb = work.boundingBox!;
  const pos = work.getAttribute('position');
  const maxRad = THREE.MathUtils.degToRad(angleDeg);

  const minVal = axis === 'x' ? bb.min.x : axis === 'y' ? bb.min.y : bb.min.z;
  const maxVal = axis === 'x' ? bb.max.x : axis === 'y' ? bb.max.y : bb.max.z;
  const span = Math.max(maxVal - minVal, 1e-4);

  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);
    const coord = axis === 'x' ? x : axis === 'y' ? y : z;
    const t = (coord - minVal) / span - 0.5;
    const a = t * maxRad;
    const c = Math.cos(a);
    const s = Math.sin(a);
    if (axis === 'y') {
      const nx = x * c - z * s;
      const nz = x * s + z * c;
      x = nx;
      z = nz;
    } else if (axis === 'x') {
      const ny = y * c - z * s;
      const nz = y * s + z * c;
      y = ny;
      z = nz;
    } else {
      const nx = x * c - y * s;
      const ny = x * s + y * c;
      x = nx;
      y = ny;
    }
    pos.setXYZ(i, x, y, z);
  }
  pos.needsUpdate = true;
  work.computeVertexNormals();
  return work;
}

function applyBendModifier(
  geo: THREE.BufferGeometry,
  axis: 'x' | 'y' | 'z',
  angleDeg: number
): THREE.BufferGeometry {
  if (Math.abs(angleDeg) < 0.5) return geo.clone();
  const work = geo.clone();
  work.computeBoundingBox();
  const bb = work.boundingBox!;
  const pos = work.getAttribute('position');
  const spanY = Math.max(bb.max.y - bb.min.y, 1e-4);
  const totalTheta = THREE.MathUtils.degToRad(angleDeg);
  const radius = spanY / totalTheta;
  const midY = (bb.min.y + bb.max.y) / 2;

  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);

    const dy = y - midY;
    const theta = dy / radius;
    if (axis === 'z') {
      const r = radius - z;
      const nz = radius - r * Math.cos(theta);
      const ny = midY + r * Math.sin(theta);
      y = ny;
      z = nz;
    } else {
      const r = radius - x;
      const nx = radius - r * Math.cos(theta);
      const ny = midY + r * Math.sin(theta);
      x = nx;
      y = ny;
    }
    pos.setXYZ(i, x, y, z);
  }
  pos.needsUpdate = true;
  work.computeVertexNormals();
  return work;
}

function applyTaperModifier(geo: THREE.BufferGeometry, factor: number): THREE.BufferGeometry {
  const work = geo.clone();
  work.computeBoundingBox();
  const bb = work.boundingBox!;
  const spanY = Math.max(bb.max.y - bb.min.y, 1e-4);
  const pos = work.getAttribute('position');

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const t = (y - bb.min.y) / spanY; // 0 bottom -> 1 top
    const s = Math.max(0.12, 1 + (t - 0.5) * factor);
    pos.setXYZ(i, x * s, y, z * s);
  }
  pos.needsUpdate = true;
  work.computeVertexNormals();
  return work;
}

function applyDisplaceModifier(
  geo: THREE.BufferGeometry,
  amplitude: number,
  frequency: number
): THREE.BufferGeometry {
  if (Math.abs(amplitude) < 0.002) return geo.clone();
  const work = mergeVertices(ensureNonIndexedTriangles(geo), 1e-4);
  work.computeVertexNormals();
  const pos = work.getAttribute('position');
  const norm = work.getAttribute('normal');
  const v = new THREE.Vector3();
  const n = new THREE.Vector3();

  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    n.fromBufferAttribute(norm, i);
    const wave =
      Math.sin(v.x * frequency + v.y * frequency * 0.7) *
      Math.cos(v.z * frequency - v.y * frequency * 0.5);
    v.addScaledVector(n, wave * amplitude);
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  pos.needsUpdate = true;
  work.computeVertexNormals();
  return work;
}

function applyWireframeCageModifier(
  geo: THREE.BufferGeometry,
  strutRadius: number,
  edgeThreshold: number
): THREE.BufferGeometry {
  const edges = new THREE.EdgesGeometry(geo, Math.max(1, edgeThreshold));
  const edgePos = edges.getAttribute('position');
  const segCount = Math.min(480, Math.floor(edgePos.count / 2));
  if (segCount === 0) {
    edges.dispose();
    return geo.clone();
  }

  const struts: THREE.BufferGeometry[] = [];
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const mid = new THREE.Vector3();
  const dir = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);
  const quat = new THREE.Quaternion();
  const radius = Math.max(0.008, Math.min(0.08, strutRadius));

  for (let i = 0; i < segCount; i++) {
    a.fromBufferAttribute(edgePos, i * 2);
    b.fromBufferAttribute(edgePos, i * 2 + 1);
    const len = a.distanceTo(b);
    if (len < 1e-4) continue;

    mid.copy(a).add(b).multiplyScalar(0.5);
    dir.copy(b).sub(a).normalize();
    quat.setFromUnitVectors(up, dir);

    const cyl = new THREE.CylinderGeometry(radius, radius, len + radius * 0.6, 6, 1);
    cyl.applyQuaternion(quat);
    cyl.translate(mid.x, mid.y, mid.z);
    for (const attr of Object.keys(cyl.attributes)) {
      if (attr !== 'position' && attr !== 'normal') cyl.deleteAttribute(attr);
    }
    struts.push(cyl);
  }
  edges.dispose();

  if (struts.length === 0) return geo.clone();
  const merged = mergeGeometries(struts, false);
  struts.forEach((s) => s.dispose());
  if (!merged) return geo.clone();
  merged.computeVertexNormals();
  return merged;
}

export function applyModifierStackToGeometry(
  baseGeometry: THREE.BufferGeometry,
  modifiers: ModifierItem[],
  resolveBooleanTarget?: (
    targetId: string
  ) => { geometry: THREE.BufferGeometry; relativeMatrix: THREE.Matrix4 } | null
): THREE.BufferGeometry {
  let current = baseGeometry.clone();

  for (const mod of modifiers) {
    if (!mod.enabled) continue;
    let next: THREE.BufferGeometry | null = null;

    switch (mod.type) {
      case 'subdivision': {
        const levels = Math.max(1, Math.min(2, Math.round(mod.levels ?? 1)));
        const smoothness = mod.smoothness ?? 0.75;
        let sub = current.clone();
        for (let lv = 0; lv < levels; lv++) {
          const step = applySubdivisionOnce(sub, smoothness);
          sub.dispose();
          sub = step;
        }
        next = sub;
        break;
      }
      case 'bevel':
        next = applyBevelModifier(current, mod.bevelAmount ?? 0.08);
        break;
      case 'solidify':
        next = applySolidifyModifier(current, mod.thickness ?? 0.14);
        break;
      case 'mirror':
        next = applyMirrorModifier(
          current,
          mod.axis ?? 'x',
          mod.mirrorOffset ?? 0.9,
          mod.mergeOriginal ?? true
        );
        break;
      case 'array':
        next = applyArrayModifier(
          current,
          mod.arrayMode ?? 'linear',
          mod.count ?? 3,
          mod.spacing ?? 1.8
        );
        break;
      case 'twist':
        next = applyTwistModifier(current, mod.axis ?? 'y', mod.angleDeg ?? 90);
        break;
      case 'bend':
        next = applyBendModifier(current, mod.axis ?? 'x', mod.angleDeg ?? 55);
        break;
      case 'taper':
        next = applyTaperModifier(current, mod.taperFactor ?? 0.45);
        break;
      case 'displace':
        next = applyDisplaceModifier(current, mod.amplitude ?? 0.12, mod.frequency ?? 4);
        break;
      case 'wireframe':
        next = applyWireframeCageModifier(
          current,
          mod.strutRadius ?? 0.024,
          mod.edgeThreshold ?? 12
        );
        break;
      case 'boolean': {
        if (mod.booleanTargetId && resolveBooleanTarget) {
          const target = resolveBooleanTarget(mod.booleanTargetId);
          if (target) {
            next = computeBooleanCSG(
              current,
              target.geometry,
              target.relativeMatrix,
              mod.booleanOp ?? 'difference'
            );
          }
        }
        break;
      }
      case 'edit_poly':
        // Marks stack with non-destructive Edit Poly context; sub-object edits apply to base mesh
        break;
    }

    if (next) {
      current.dispose();
      current = next;
    }
  }

  current.computeBoundingBox();
  current.computeBoundingSphere();
  return current;
}
