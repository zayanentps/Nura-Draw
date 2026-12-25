export type Studio3DSection = 'modeling' | 'modifiers' | 'materials';

export type TransformGizmoMode = 'select' | 'translate' | 'rotate' | 'scale';

export type Camera3DPreset =
  | 'persp'
  | 'front'
  | 'back'
  | 'left'
  | 'right'
  | 'top'
  | 'bottom'
  | 'se_iso'
  | 'sw_iso'
  | 'ne_iso'
  | 'nw_iso'
  | 'iso'
  | 'focus';

export type ProjectionMode = 'perspective' | 'orthographic';

export type ViewportShadingMode = 'shaded' | 'wireframe' | 'xray';

export type Primitive3DKind =
  | 'cube'
  | 'sphere'
  | 'cylinder'
  | 'cone'
  | 'torus'
  | 'torus_knot'
  | 'capsule'
  | 'plane'
  | 'icosahedron'
  | 'prism'
  | 'star_extrude'
  | 'lathe_vase'
  | 'arch_column'
  | 'studio_lamp'
  | 'gear_assembly';

export type ModifierType =
  | 'subdivision'
  | 'bevel'
  | 'solidify'
  | 'mirror'
  | 'array'
  | 'twist'
  | 'bend'
  | 'taper'
  | 'displace'
  | 'wireframe';

export interface ModifierItem {
  id: string;
  type: ModifierType;
  enabled: boolean;
  // Subdivision
  levels?: number; // 1..2
  smoothness?: number; // 0..1
  // Bevel
  bevelAmount?: number; // 0.02..0.25
  // Solidify
  thickness?: number; // 0.03..0.35
  // Mirror
  axis?: 'x' | 'y' | 'z';
  mirrorOffset?: number; // 0..2
  mergeOriginal?: boolean;
  // Array
  arrayMode?: 'linear' | 'radial';
  count?: number; // 2..10
  spacing?: number; // 0.4..3.5
  // Twist / Bend
  angleDeg?: number; // -360..360
  // Taper
  taperFactor?: number; // -0.75..1.5
  // Displace
  amplitude?: number; // 0..0.45
  frequency?: number; // 1..12
  // Wireframe cage
  strutRadius?: number; // 0.01..0.06
  edgeThreshold?: number; // 1..45
}

export type MaterialPresetId =
  | 'matte_clay'
  | 'satin_plastic'
  | 'car_paint'
  | 'brushed_aluminum'
  | 'gold_24k'
  | 'copper_burnished'
  | 'obsidian_chrome'
  | 'frosted_glass'
  | 'crystal_glass'
  | 'neon_emissive'
  | 'ceramic_glaze'
  | 'carbon_weave';

export type TexturePatternId =
  | 'none'
  | 'brushed_metal'
  | 'carbon_weave'
  | 'checker'
  | 'wood_grain'
  | 'marble';

export interface Custom3DTrayItem {
  id: string;
  name: string;
  dataUrl: string;
  width: number;
  height: number;
  createdAt: number;
}

export interface Material3DConfig {
  presetId: MaterialPresetId;
  color: string;
  metalness: number;
  roughness: number;
  clearcoat: number;
  clearcoatRoughness: number;
  transmission: number;
  ior: number;
  opacity: number;
  emissive: string;
  emissiveIntensity: number;
  pattern: TexturePatternId;
  patternScale: number;
  flatShading: boolean;
  doubleSided: boolean;
  customTrayId?: string | null;
  customTextureUrl?: string | null;
  customTextureName?: string | null;
}

export interface SceneObjectSummary {
  id: string;
  name: string;
  kind: string;
  isGroup: boolean;
  visible: boolean;
  position: [number, number, number];
  rotationDeg: [number, number, number];
  scale: [number, number, number];
  modifiers: ModifierItem[];
  materialConfig: Material3DConfig;
  vertexCount: number;
  triangleCount: number;
}

export type Ribbon3DPopoverId =
  | 'primitives'
  | 'extrude'
  | 'modifiers'
  | 'coords'
  | 'materials'
  | null;

export type SelectionLevel = 'object' | 'face';

export interface Studio3DRibbonState {
  sceneObjects: SceneObjectSummary[];
  selectedObjectId: string | null;
  gizmoMode: TransformGizmoMode;
  transformSpace: 'world' | 'local';
  snapEnabled: boolean;
  wireOverlay: boolean;
  webglError: string | null;
  selectionLevel?: SelectionLevel;
  selectedFaceLabel?: string | null;
  selectedFaceCount?: number;
  selectedFaceMaterialConfig?: Material3DConfig | null;
}
