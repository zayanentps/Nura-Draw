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

export type ViewportShadingMode =
  | 'shaded'
  | 'solid'
  | 'material'
  | 'rendered'
  | 'wireframe'
  | 'xray';

export type ViewportLayoutId =
  | 'single'
  | 'split_v'
  | 'split_h'
  | 'split_3_left'
  | 'quad';

export type ViewportVisualStyle =
  | 'solid'
  | 'wireframe'
  | 'sketch'
  | 'conceptual'
  | 'realistic';

export type ViewportPaneView =
  | 'persp'
  | 'top'
  | 'bottom'
  | 'front'
  | 'back'
  | 'left'
  | 'right';

export interface ViewportPaneConfig {
  id: number;
  view: ViewportPaneView;
  style: ViewportVisualStyle;
  position: [number, number, number];
  target: [number, number, number];
  zoom: number;
  orthoHalfH: number;
}

export type SnapMode = 'off' | 'grid' | 'vertex' | 'face';

export type AxisLock = 'x' | 'y' | 'z' | null;

export type PivotTarget = 'center' | 'cursor' | 'bottom';

export type ShadowMode = 'off' | 'soft' | 'hard';

export type EnvironmentPresetId =
  | 'studio'
  | 'sunset'
  | 'cool_sky'
  | 'dark_stage'
  | 'custom_hdri';

export type Light3DKind = 'point' | 'spot' | 'directional' | 'area';

export interface SceneLightSummary {
  id: string;
  name: string;
  kind: Light3DKind;
  color: string;
  intensity: number;
  position: [number, number, number];
  visible: boolean;
  locked: boolean;
  castShadow: boolean;
}

export interface CameraSettings3D {
  fovDeg: number;
  dofEnabled: boolean;
  dofFocusDist: number;
  dofAperture: number;
}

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

export type ConvertibleShapeKind =
  | 'line'
  | 'rectangle'
  | 'circle'
  | 'ellipse'
  | 'polygon'
  | 'star'
  | 'ring'
  | 'arc'
  | 'arrow'
  | 'text';

export type ConvertMode3D = 'extrude' | 'revolve';
export type ShapeOrientation = 'ground' | 'upright';
export type ShapeFontFamily = 'sans-serif' | 'serif' | 'monospace' | 'Georgia' | 'Impact';

export interface ConvertibleShapeData {
  kind: ConvertibleShapeKind;
  isConverted: boolean;
  convertMode: ConvertMode3D;
  orientation: ShapeOrientation;
  // 2D shape geometry parameters (editable before and after conversion)
  width: number;
  height: number;
  cornerRadius: number;
  radius: number;
  innerRadius: number;
  sides: number;
  points: number;
  arcAngleDeg: number;
  lineLength: number;
  lineThickness: number;
  lineCurve: number;
  arrowHeadLength: number;
  arrowHeadWidth: number;
  hollow: boolean;
  wallThickness: number;
  text: string;
  fontFamily: ShapeFontFamily;
  fontSize: number;
  fontBold: boolean;
  letterSpacing: number;
  curveSegments: number;
  // 3D conversion parameters
  extrudeDepth: number;
  bevelEnabled: boolean;
  bevelThickness: number;
  bevelSize: number;
  bevelSegments: number;
  revolveAngleDeg: number;
  revolveOffset: number;
}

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
  | 'wireframe'
  | 'boolean'
  | 'edit_poly';

export type BooleanOperation = 'union' | 'difference' | 'intersect';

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
  // Boolean CSG
  booleanOp?: BooleanOperation;
  booleanTargetId?: string;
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
  editorSlotId?: number | null;
  customTrayId?: string | null;
  customTextureUrl?: string | null;
  customTextureName?: string | null;
  // Phase 5 PBR maps & UV transforms
  normalMapUrl?: string | null;
  normalMapName?: string | null;
  roughnessMapUrl?: string | null;
  roughnessMapName?: string | null;
  normalScale?: number;
  uvRepeatX?: number;
  uvRepeatY?: number;
  uvOffsetX?: number;
  uvOffsetY?: number;
  uvRotationDeg?: number;
}

export interface SceneObjectSummary {
  id: string;
  name: string;
  kind: string;
  isGroup: boolean;
  visible: boolean;
  locked?: boolean;
  parentId?: string | null;
  instanceGroupId?: string | null;
  position: [number, number, number];
  rotationDeg: [number, number, number];
  scale: [number, number, number];
  dimensions: [number, number, number];
  boxRadius?: number;
  segmentsH?: number;
  segmentsV?: number;
  modifiers: ModifierItem[];
  materialConfig: Material3DConfig;
  convertibleShape?: ConvertibleShapeData | null;
  isEditablePoly?: boolean;
  vertexCount: number;
  triangleCount: number;
}

export type SceneUnitId = 'mm' | 'cm' | 'm' | 'in' | 'ft';

export type Ribbon3DPopoverId =
  | 'primitives'
  | 'convertible'
  | 'edit_poly'
  | 'modeling'
  | 'extrude'
  | 'modifiers'
  | 'gizmo'
  | 'coords'
  | 'materials'
  | 'viewport'
  | 'settings'
  | 'rendering'
  | null;

export type SelectionLevel = 'object' | 'vertex' | 'edge' | 'border' | 'face' | 'element';

export type OutlinerTabId = 'outliner' | 'edit' | 'lighting' | 'render';

export type MeshEditCommand =
  | 'extrude'
  | 'inset'
  | 'loop_cut'
  | 'bevel'
  | 'merge_weld'
  | 'bridge_fill'
  | 'chamfer'
  | 'connect'
  | 'break'
  | 'cap_border'
  | 'flip_normals'
  | 'delete_face'
  | 'ring_select'
  | 'loop_select'
  | 'create_shape_from_edges'
  | 'detach_element';

export type InsetMode = 'boundary' | 'individual';
export type WeldMode = 'distance' | 'center';

export interface MeshEditOptions {
  amount?: number;
  depth?: number;
  insetMode?: InsetMode;
  axis?: 'x' | 'y' | 'z';
  ratio?: number;
  segments?: number;
  weldMode?: WeldMode;
  weldThreshold?: number;
  twist?: number;
}

export interface Studio3DRibbonState {
  sceneObjects: SceneObjectSummary[];
  selectedObjectId: string | null;
  gizmoMode: TransformGizmoMode;
  transformSpace: 'world' | 'local';
  snapEnabled: boolean;
  snapMode?: SnapMode;
  wireOverlay: boolean;
  edgedFaces?: boolean;
  showOutline?: boolean;
  activeView?: Camera3DPreset | 'custom';
  projection?: ProjectionMode;
  shadingMode?: ViewportShadingMode;
  showGrid?: boolean;
  showAxes?: boolean;
  unit?: SceneUnitId;
  axisLock?: AxisLock;
  webglError: string | null;
  selectionLevel?: SelectionLevel;
  selectedFaceLabel?: string | null;
  selectedFaceCount?: number;
  selectedVertexCount?: number;
  selectedEdgeCount?: number;
  selectedFaceMaterialConfig?: Material3DConfig | null;
  cursorPos?: [number, number, number];
  lights?: SceneLightSummary[];
  selectedLightId?: string | null;
  envPreset?: EnvironmentPresetId;
  envShowBackground?: boolean;
  envBlur?: number;
  hdriName?: string | null;
  shadowMode?: ShadowMode;
  cameraSettings?: CameraSettings3D;
  canUndo?: boolean;
  canRedo?: boolean;
  outlinerOpen?: boolean;
  outlinerTab?: OutlinerTabId;
  activeDrawShape?: ConvertibleShapeKind | null;
}
