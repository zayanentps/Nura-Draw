import React, {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { TransformControls } from 'three/examples/jsm/controls/TransformControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { RectAreaLightUniformsLib } from 'three/examples/jsm/lights/RectAreaLightUniformsLib.js';
import { OBJExporter } from 'three/examples/jsm/exporters/OBJExporter.js';
import { STLExporter } from 'three/examples/jsm/exporters/STLExporter.js';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import { OBJLoader } from 'three/examples/jsm/loaders/OBJLoader.js';
import { STLLoader } from 'three/examples/jsm/loaders/STLLoader.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { RGBELoader } from 'three/examples/jsm/loaders/RGBELoader.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { BokehPass } from 'three/examples/jsm/postprocessing/BokehPass.js';
import {
  Box,
  Check,
  ChevronDown,
  ChevronUp,
  ClipboardPaste,
  Copy,
  Hand,
  Maximize2,
  Minimize2,
  Plus,
  Redo2,
  Trash2,
  Undo2,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { ThemeMode } from '../types';
import {
  AxisLock,
  Camera3DPreset,
  CameraSettings3D,
  ConvertibleShapeData,
  ConvertibleShapeKind,
  Custom3DTrayItem,
  EnvironmentPresetId,
  InsetMode,
  Light3DKind,
  Material3DConfig,
  MaterialPresetId,
  MeshEditCommand,
  MeshEditOptions,
  ModifierItem,
  ModifierType,
  OutlinerTabId,
  PivotTarget,
  Primitive3DKind,
  ProjectionMode,
  SceneLightSummary,
  SceneObjectSummary,
  SceneUnitId,
  SelectionLevel,
  ShadowMode,
  SnapMode,
  Studio3DRibbonState,
  Studio3DSection,
  TransformGizmoMode,
  ViewportLayoutId,
  ViewportPaneConfig,
  ViewportPaneView,
  ViewportShadingMode,
  ViewportVisualStyle,
} from '../types/three3d';
import { Studio3DOutlinerPanel } from './Studio3DOutlinerPanel';
import { Studio3DPropertyDocker } from './Studio3DPropertyDocker';
import { renderConvertibleShapeIcon } from './Cad3DIcons';
import {
  CONVERTIBLE_SHAPE_CATALOG,
  buildConvertibleShapeGeometry,
  createDefaultConvertibleShape,
} from '../utils/threeConvertibleShapes';

type ActiveViewLabel = Camera3DPreset | 'custom';

interface PaneRectNorm {
  id: number;
  x: number;
  y: number;
  w: number;
  h: number;
}

const VIEWPORT_LAYOUT_OPTIONS: Array<{
  id: ViewportLayoutId;
  label: string;
  count: number;
}> = [
  { id: 'single', label: 'Single Viewport', count: 1 },
  { id: 'split_v', label: '2 Viewports (Vertical)', count: 2 },
  { id: 'split_h', label: '2 Viewports (Horizontal)', count: 2 },
  { id: 'split_3_left', label: '3 Viewports (1 Left + 2 Right)', count: 3 },
  { id: 'quad', label: '4 Viewports (Quad)', count: 4 },
];

const VIEWPORT_VIEW_OPTIONS: Array<{
  id: ViewportPaneView;
  label: string;
  shortLabel: string;
}> = [
  { id: 'persp', label: 'Perspective', shortLabel: 'Perspective' },
  { id: 'top', label: 'Top', shortLabel: 'Top' },
  { id: 'bottom', label: 'Bottom', shortLabel: 'Bottom' },
  { id: 'front', label: 'Front', shortLabel: 'Front' },
  { id: 'back', label: 'Back', shortLabel: 'Back' },
  { id: 'left', label: 'Left', shortLabel: 'Left' },
  { id: 'right', label: 'Right', shortLabel: 'Right' },
];

const VIEWPORT_STYLE_OPTIONS: Array<{
  id: ViewportVisualStyle;
  label: string;
  hint: string;
}> = [
  { id: 'solid', label: 'Solid', hint: 'Smooth shaded solid view' },
  { id: 'wireframe', label: 'Wireframe', hint: 'Mesh edge wireframe' },
  { id: 'sketch', label: 'Sketch', hint: 'Clean clay & ink line art' },
  { id: 'conceptual', label: 'Conceptual', hint: 'Stylized CAD shaded + edges' },
  { id: 'realistic', label: 'Realistic', hint: 'Full PBR materials & lighting' },
];

function getPaneRects(layout: ViewportLayoutId, activePaneId: number): PaneRectNorm[] {
  switch (layout) {
    case 'split_v':
      return [
        { id: 0, x: 0, y: 0, w: 0.5, h: 1 },
        { id: 1, x: 0.5, y: 0, w: 0.5, h: 1 },
      ];
    case 'split_h':
      return [
        { id: 0, x: 0, y: 0, w: 1, h: 0.5 },
        { id: 1, x: 0, y: 0.5, w: 1, h: 0.5 },
      ];
    case 'split_3_left':
      return [
        { id: 0, x: 0, y: 0, w: 0.5, h: 1 },
        { id: 1, x: 0.5, y: 0, w: 0.5, h: 0.5 },
        { id: 2, x: 0.5, y: 0.5, w: 0.5, h: 0.5 },
      ];
    case 'quad':
      return [
        { id: 0, x: 0, y: 0, w: 0.5, h: 0.5 },
        { id: 1, x: 0.5, y: 0, w: 0.5, h: 0.5 },
        { id: 2, x: 0, y: 0.5, w: 0.5, h: 0.5 },
        { id: 3, x: 0.5, y: 0.5, w: 0.5, h: 0.5 },
      ];
    case 'single':
    default:
      return [{ id: activePaneId, x: 0, y: 0, w: 1, h: 1 }];
  }
}

function getDefaultPoseForView(
  view: ViewportPaneView,
  targetY = 0.7,
  dist = 5.8
): { position: [number, number, number]; target: [number, number, number]; orthoHalfH: number } {
  switch (view) {
    case 'front':
      return { position: [0, targetY, dist], target: [0, targetY, 0], orthoHalfH: 2.3 };
    case 'back':
      return { position: [0, targetY, -dist], target: [0, targetY, 0], orthoHalfH: 2.3 };
    case 'left':
      return { position: [-dist, targetY, 0], target: [0, targetY, 0], orthoHalfH: 2.3 };
    case 'right':
      return { position: [dist, targetY, 0], target: [0, targetY, 0], orthoHalfH: 2.3 };
    case 'top':
      return { position: [0, targetY + dist * 1.15, 0.02], target: [0, 0, 0], orthoHalfH: 2.6 };
    case 'bottom':
      return { position: [0, targetY - dist * 1.15, -0.02], target: [0, 0, 0], orthoHalfH: 2.6 };
    case 'persp':
    default:
      return { position: [3.8, 2.8, 4.4], target: [0, targetY, 0], orthoHalfH: 2.3 };
  }
}

function createInitialViewportPanes(): ViewportPaneConfig[] {
  const views: Array<{ view: ViewportPaneView; style: ViewportVisualStyle }> = [
    { view: 'persp', style: 'realistic' },
    { view: 'top', style: 'wireframe' },
    { view: 'front', style: 'conceptual' },
    { view: 'left', style: 'sketch' },
  ];
  return views.map((v, id) => {
    const pose = getDefaultPoseForView(v.view);
    return {
      id,
      view: v.view,
      style: v.style,
      position: pose.position,
      target: pose.target,
      zoom: 1,
      orthoHalfH: pose.orthoHalfH,
    };
  });
}

function getPaneViewLabel(view: ViewportPaneView): string {
  return VIEWPORT_VIEW_OPTIONS.find((o) => o.id === view)?.shortLabel || 'Perspective';
}

function getPaneStyleLabel(style: ViewportVisualStyle): string {
  return VIEWPORT_STYLE_OPTIONS.find((o) => o.id === style)?.label || 'Realistic';
}
import {
  MODIFIER_CATALOG,
  PRIMITIVE_CATALOG,
  applyModifierStackToGeometry,
  buildCompositeAssemblyGroup,
  createBaseGeometryForPrimitive,
  createBoxGeometryWithRadius,
  createDefaultModifier,
  createExtrudedGeometryFromFabricObject,
  getPrimitiveSegmentSpec,
  placeObjectOnGround,
} from '../utils/threeModifiers';
import {
  DEFAULT_MATERIAL_CONFIG,
  MATERIAL_PRESETS,
  buildPhysicalMaterialFromConfig,
  disposeCachedProceduralTextures,
} from '../utils/threeMaterials';
import {
  SelectedFaceTarget,
  applyMaterialToMeshFaces,
  buildFaceBoundarySegments,
  buildFaceHighlightGeometry,
  clearMeshFaceMaterials,
  detectLogicalFace,
  getGeometryTriangleCount,
  getMeshFaceMaterialConfig,
} from '../utils/threeFaceGroups';
import {
  bevelEditGeometryDetailed,
  breakVerticesGeometry,
  bridgeFillGeometryDetailed,
  capBorderGeometry,
  connectEdgesGeometry,
  deleteFacesGeometry,
  detachElementGeometry,
  extractBorderEdges,
  extractConnectedElements,
  extractUniqueEdges,
  extractUniqueVertices,
  extrudeEdgesGeometry,
  extrudeGeometryFacesDetailed,
  extrudeVerticesGeometry,
  flipNormalsGeometry,
  insetGeometryFacesDetailed,
  loopCutGeometry,
  mergeWeldGeometryDetailed,
  shiftGeometryOrigin,
} from '../utils/threeMeshEdit';

export interface Studio3DWorkspaceHandle {
  setSection: (section: Studio3DSection) => void;
  addPrimitive: (kind: Primitive3DKind) => void;
  addModifier: (type: ModifierType) => void;
  updateModifier: (modifierId: string, patch: Partial<ModifierItem>) => void;
  moveModifier: (modifierId: string, dir: -1 | 1) => void;
  removeModifier: (modifierId: string) => void;
  applySingleModifier: (modifierId: string) => void;
  applyAllModifiers: () => void;
  applyMaterialPreset: (presetId: MaterialPresetId) => void;
  applyCustomMaterial: (item: Custom3DTrayItem) => void;
  updateMaterialConfig: (patch: Partial<Material3DConfig>) => void;
  extrudeFrom2D: () => void;
  setCameraPreset: (preset: Camera3DPreset) => void;
  setGizmoMode: (mode: TransformGizmoMode) => void;
  toggleTransformSpace: () => void;
  toggleSnap: () => void;
  setSnapMode: (mode: SnapMode) => void;
  toggleWireOverlay: () => void;
  toggleOutliner: (tab?: OutlinerTabId) => void;
  selectObjectById: (id: string) => void;
  setSelectionLevel: (level: SelectionLevel) => void;
  clearFaceSelection: () => void;
  runMeshEdit: (cmd: MeshEditCommand, opts?: MeshEditOptions) => void;
  setPivot: (target: PivotTarget) => void;
  undo: () => void;
  redo: () => void;
  dropToFloor: () => void;
  duplicateSelected: (instanced?: boolean) => void;
  deleteSelected: () => void;
  updateTransformNumeric: (kind: 'pos' | 'rot' | 'scale', axisIdx: 0 | 1 | 2, val: number) => void;
  resetTransform: () => void;
  snapshotTo2D: () => void;
  exportModel: (fmt: 'obj' | 'stl' | 'glb' | 'gltf' | 'png') => void;
  importModelFile: (file: File) => void;
  setProjection: (mode: ProjectionMode) => void;
  setShadingMode: (mode: ViewportShadingMode) => void;
  toggleGrid: () => void;
  toggleAxes: () => void;
  toggleOutline: () => void;
  setAxisLock: (axis: AxisLock) => void;
  groupSelected: () => void;
  setShadowMode: (mode: ShadowMode) => void;
  setEnvPreset: (preset: EnvironmentPresetId) => void;
  uploadHdri: (file: File) => void;
  toggleEnvBackground: (show: boolean) => void;
  setEnvBlur: (blur: number) => void;
  updateCameraSettings: (patch: Partial<CameraSettings3D>) => void;
  addLight: (kind: Light3DKind) => void;
  renderPng: (width: number, height: number, transparent: boolean) => void;
  setUnit: (unit: SceneUnitId) => void;
  addConvertibleShape: (kind: ConvertibleShapeKind) => void;
  updateConvertibleShape: (id: string, patch: Partial<ConvertibleShapeData>) => void;
  setConvertibleShapeMode: (id: string | undefined, convertTo3D: boolean) => void;
  togglePropertyDocker: () => void;
  toggleEdgedFaces: () => void;
  convertToEditablePoly: (id?: string) => void;
}

interface Studio3DWorkspaceProps {
  visible: boolean;
  theme?: ThemeMode;
  active2DObject?: any | null;
  onRenderSnapshotTo2D?: (dataUrl: string) => void;
  onToast?: (msg: string) => void;
  onStateChange?: (state: Studio3DRibbonState) => void;
  onOpenMaterialEditor?: () => void;
  onOpenModifiersPopover?: () => void;
}

// Reusable module-scoped math helpers (zero GC inside animation/damp/selection loops)
const _camTargetGoal = new THREE.Vector3();
const _camPosGoal = new THREE.Vector3();
const _box3 = new THREE.Box3();
const _centerVec = new THREE.Vector3();
const _sizeVec = new THREE.Vector3();
const _projCorner = new THREE.Vector3();
const _dragPrevPos = new THREE.Vector3();
const _dragDeltaPos = new THREE.Vector3();

function detectSoftwareWebGL(): boolean {
  try {
    const c = document.createElement('canvas');
    const gl = c.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function createContactShadowTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const grad = ctx.createRadialGradient(size / 2, size / 2, 8, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(0, 0, 0, 0.42)');
  grad.addColorStop(0.55, 'rgba(0, 0, 0, 0.14)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function disposeObjectResources(obj: THREE.Object3D): void {
  obj.traverse((child) => {
    const mesh = child as THREE.Mesh;
    if (mesh.geometry) {
      mesh.geometry.dispose();
    }
    if (mesh.userData?.baseGeometry && mesh.userData.baseGeometry !== mesh.geometry) {
      (mesh.userData.baseGeometry as THREE.BufferGeometry).dispose();
    }
    if (mesh.material) {
      if (Array.isArray(mesh.material)) {
        mesh.material.forEach((m) => m.dispose());
      } else {
        mesh.material.dispose();
      }
    }
  });
}

function countObjectStats(obj: THREE.Object3D): { vertices: number; triangles: number } {
  let vertices = 0;
  let triangles = 0;
  obj.traverse((child) => {
    const mesh = child as THREE.Mesh;
    if (mesh.isMesh && mesh.geometry) {
      const pos = mesh.geometry.getAttribute('position');
      if (pos) vertices += pos.count;
      const idx = mesh.geometry.getIndex();
      if (idx) triangles += Math.floor(idx.count / 3);
      else if (pos) triangles += Math.floor(pos.count / 3);
    }
  });
  return { vertices, triangles };
}

function computeLocalBaseSize(obj: THREE.Object3D): THREE.Vector3 {
  obj.updateMatrixWorld(true);
  const invRoot = new THREE.Matrix4().copy(obj.matrixWorld).invert();
  const localBox = new THREE.Box3();
  const tempBox = new THREE.Box3();
  const tempMat = new THREE.Matrix4();

  obj.traverse((child) => {
    const mesh = child as THREE.Mesh;
    if (!mesh.isMesh || !mesh.geometry) return;
    if (mesh.userData?.isHelper || mesh.userData?.isOverlay) return;
    if (!mesh.geometry.boundingBox) {
      mesh.geometry.computeBoundingBox();
    }
    const bb = mesh.geometry.boundingBox;
    if (!bb || bb.isEmpty()) return;
    tempBox.copy(bb);
    if (child !== obj) {
      tempMat.multiplyMatrices(invRoot, child.matrixWorld);
      tempBox.applyMatrix4(tempMat);
    }
    localBox.union(tempBox);
  });

  if (localBox.isEmpty()) {
    return new THREE.Vector3(0, 0, 0);
  }
  return localBox.getSize(new THREE.Vector3());
}

function getFirstEditableMesh(obj: THREE.Object3D | null): THREE.Mesh | null {
  if (!obj) return null;
  if ((obj as THREE.Mesh).isMesh) return obj as THREE.Mesh;
  let found: THREE.Mesh | null = null;
  obj.traverse((child) => {
    if (!found && (child as THREE.Mesh).isMesh) {
      found = child as THREE.Mesh;
    }
  });
  return found;
}

function getAllSceneStudioObjects(userRoot: THREE.Group): THREE.Object3D[] {
  const list: THREE.Object3D[] = [];
  const walk = (parent: THREE.Object3D) => {
    for (const c of parent.children) {
      if (c.userData?.studioId) {
        list.push(c);
        walk(c);
      }
    }
  };
  walk(userRoot);
  return list;
}

function findStudioObjectById(userRoot: THREE.Group, id: string): THREE.Object3D | null {
  let match: THREE.Object3D | null = null;
  userRoot.traverse((c) => {
    if (!match && (c.userData?.studioId || c.uuid) === id) {
      match = c;
    }
  });
  return match;
}

function getTopStudioAncestor(obj: THREE.Object3D | null, userRoot: THREE.Group): THREE.Object3D | null {
  let cur: THREE.Object3D | null = obj;
  while (cur && cur.parent && cur.parent !== userRoot) {
    if (cur.userData?.studioId && !cur.userData?.__isSubPart) {
      return cur;
    }
    cur = cur.parent;
  }
  return cur && cur.parent === userRoot ? cur : null;
}

function createProceduralEnvEquirect(preset: Exclude<EnvironmentPresetId, 'custom_hdri'>): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const w = 512;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const grad = ctx.createLinearGradient(0, 0, 0, h);
  if (preset === 'sunset') {
    grad.addColorStop(0, '#1e293b');
    grad.addColorStop(0.35, '#9a3412');
    grad.addColorStop(0.55, '#fb923c');
    grad.addColorStop(0.75, '#431407');
    grad.addColorStop(1, '#1c1917');
  } else if (preset === 'cool_sky') {
    grad.addColorStop(0, '#0c4a6e');
    grad.addColorStop(0.45, '#38bdf8');
    grad.addColorStop(0.6, '#e0f2fe');
    grad.addColorStop(1, '#334155');
  } else if (preset === 'dark_stage') {
    grad.addColorStop(0, '#09090b');
    grad.addColorStop(0.5, '#18181b');
    grad.addColorStop(1, '#09090b');
  } else {
    grad.addColorStop(0, '#f1f5f9');
    grad.addColorStop(0.5, '#cbd5e1');
    grad.addColorStop(1, '#334155');
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Add bright softbox highlights for crisp metallic reflections
  if (preset === 'dark_stage') {
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.fillRect(80, 48, 90, 42);
    ctx.fillStyle = 'rgba(56,189,248,0.75)';
    ctx.fillRect(340, 62, 85, 36);
  } else if (preset === 'sunset') {
    const sun = ctx.createRadialGradient(360, 118, 4, 360, 118, 65);
    sun.addColorStop(0, 'rgba(255,250,220,1)');
    sun.addColorStop(0.35, 'rgba(251,146,60,0.7)');
    sun.addColorStop(1, 'rgba(251,146,60,0)');
    ctx.fillStyle = sun;
    ctx.fillRect(280, 40, 160, 160);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.mapping = THREE.EquirectangularReflectionMapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

interface HistorySnapshotEntry {
  objects: {
    id: string;
    name: string;
    visible: boolean;
    locked: boolean;
    position: [number, number, number];
    rotation: [number, number, number];
    scale: [number, number, number];
    materialConfig: Material3DConfig;
    modifiers: ModifierItem[];
    convertibleShape?: ConvertibleShapeData | null;
    boxRadius?: number;
    boxBaseSize?: [number, number, number];
    segmentsH?: number;
    segmentsV?: number;
  }[];
}

interface DynamicLightRecord {
  id: string;
  name: string;
  kind: Light3DKind;
  color: string;
  intensity: number;
  position: [number, number, number];
  visible: boolean;
  locked: boolean;
  castShadow: boolean;
  light: THREE.Light;
  helper: THREE.Object3D | null;
}

const MAX_UNDO_STEPS = 30;

export const Studio3DWorkspace = forwardRef<Studio3DWorkspaceHandle, Studio3DWorkspaceProps>(
  (
    {
      visible,
      theme = 'dark',
      active2DObject,
      onRenderSnapshotTo2D,
      onToast,
      onStateChange,
      onOpenMaterialEditor,
      onOpenModifiersPopover,
    },
    ref
  ) => {
    const isDark = theme === 'dark';

    const mountRef = useRef<HTMLDivElement | null>(null);
    const visibleRef = useRef(visible);
    visibleRef.current = visible;
    const isDarkRef = useRef(isDark);
    isDarkRef.current = isDark;
    const onToastRef = useRef(onToast);
    onToastRef.current = onToast;
    const onStateChangeRef = useRef(onStateChange);
    onStateChangeRef.current = onStateChange;

    const [gizmoMode, setGizmoMode] = useState<TransformGizmoMode>('translate');
    const [transformSpace, setTransformSpace] = useState<'world' | 'local'>('world');
    const [snapEnabled, setSnapEnabled] = useState<boolean>(false);
    const [snapMode, setSnapMode] = useState<SnapMode>('off');
    const snapModeRef = useRef<SnapMode>('off');
    snapModeRef.current = snapMode;
    const [axisLock, setAxisLock] = useState<AxisLock>(null);
    const axisLockRef = useRef<AxisLock>(null);
    axisLockRef.current = axisLock;
    const [wireOverlay, setWireOverlay] = useState<boolean>(false);
    const [edgedFaces, setEdgedFaces] = useState<boolean>(false);
    const edgedFacesRef = useRef<boolean>(false);
    edgedFacesRef.current = edgedFaces;
    const [showOutline, setShowOutline] = useState<boolean>(true);
    const showOutlineRef = useRef<boolean>(true);
    showOutlineRef.current = showOutline;
    const [webglError, setWebglError] = useState<string | null>(null);

    // Viewport navigation & display state (top-left ViewportSettingsBar)
    const [activeView, setActiveView] = useState<ActiveViewLabel>('persp');
    const activeViewRef = useRef<ActiveViewLabel>('persp');
    const setActiveViewSynced = useCallback((next: ActiveViewLabel) => {
      if (activeViewRef.current !== next) {
        activeViewRef.current = next;
        setActiveView(next);
      }
    }, []);
    const [projection, setProjection] = useState<ProjectionMode>('perspective');
    const [shadingMode, setShadingMode] = useState<ViewportShadingMode>('material');
    // Multi-viewport layout (max 4 independent panes), camera angle & visual style HUD
    const [viewportLayout, setViewportLayout] = useState<ViewportLayoutId>('single');
    const viewportLayoutRef = useRef<ViewportLayoutId>('single');
    viewportLayoutRef.current = viewportLayout;
    const [prevMultiLayout, setPrevMultiLayout] = useState<ViewportLayoutId>('quad');
    const [activePaneId, setActivePaneId] = useState<number>(0);
    const activePaneIdRef = useRef<number>(0);
    activePaneIdRef.current = activePaneId;
    const [viewportPanes, setViewportPanes] = useState<ViewportPaneConfig[]>(() =>
      createInitialViewportPanes()
    );
    const viewportPanesRef = useRef<ViewportPaneConfig[]>(viewportPanes);
    const [openViewportMenu, setOpenViewportMenu] = useState<{
      paneId: number;
      menu: 'layout' | 'view' | 'style';
    } | null>(null);
    const switchActivePaneRef = useRef<((paneId: number) => void) | null>(null);
    const [panMode, setPanMode] = useState<boolean>(false);
    const panModeRef = useRef<boolean>(false);
    panModeRef.current = panMode;
    const [hasClipboard, setHasClipboard] = useState<boolean>(false);
    const copiedObjectsRef = useRef<THREE.Object3D[]>([]);
    const pasteOffsetStepRef = useRef<number>(0);
    const [showGrid, setShowGrid] = useState<boolean>(true);
    const [showAxes, setShowAxes] = useState<boolean>(true);
    const [sceneUnit, setSceneUnit] = useState<SceneUnitId>(() => {
      try {
        const saved = localStorage.getItem('nuradraw_3d_unit');
        if (saved === 'mm' || saved === 'cm' || saved === 'm' || saved === 'in' || saved === 'ft') {
          return saved;
        }
      } catch {}
      return 'm';
    });
    const sceneUnitRef = useRef<SceneUnitId>(sceneUnit);
    sceneUnitRef.current = sceneUnit;

    // Collapsible Inspector / Outliner Drawer & Fixed Right-Side Properties Docker
    const [outlinerOpen, setOutlinerOpen] = useState<boolean>(false);
    const [outlinerTab, setOutlinerTab] = useState<OutlinerTabId>('outliner');
    const [propertyDockerOpen, setPropertyDockerOpen] = useState<boolean>(true);

    // Scene state, Edit Mode sub-selections & 3D Cursor
    const [sceneObjects, setSceneObjects] = useState<SceneObjectSummary[]>([]);
    const [selectedObjectId, setSelectedObjectId] = useState<string | null>(null);
    const [selectionLevel, setSelectionLevel] = useState<SelectionLevel>('object');
    const selectionLevelRef = useRef<SelectionLevel>('object');
    selectionLevelRef.current = selectionLevel;
    const shadingModeRef = useRef<ViewportShadingMode>('material');
    shadingModeRef.current = shadingMode;
    const [selectedFaceLabel, setSelectedFaceLabel] = useState<string | null>(null);
    const [selectedFaceCount, setSelectedFaceCount] = useState<number>(0);
    const [selectedVertexCount, setSelectedVertexCount] = useState<number>(0);
    const [selectedEdgeCount, setSelectedEdgeCount] = useState<number>(0);
    const [selectedFaceMaterialConfig, setSelectedFaceMaterialConfig] =
      useState<Material3DConfig | null>(null);
    const selectedFaceRef = useRef<SelectedFaceTarget | null>(null);
    const hoverFaceRef = useRef<{ mesh: THREE.Mesh; triIndices: number[] } | null>(null);
    const selectedVertexIndicesRef = useRef<number[]>([]);
    const selectedEdgeIndicesRef = useRef<number[]>([]);
    const cachedEditVertsRef = useRef<{ mesh: THREE.Mesh; positions: Float32Array } | null>(null);
    const cachedEditEdgesRef = useRef<{
      mesh: THREE.Mesh;
      edges: { a: number; b: number; pA: THREE.Vector3; pB: THREE.Vector3; mid: THREE.Vector3 }[];
    } | null>(null);
    const cursorPosRef = useRef<THREE.Vector3>(new THREE.Vector3(0, 0, 0));
    const [cursorPos, setCursorPos] = useState<[number, number, number]>([0, 0, 0]);
    const lastInsetOptsRef = useRef<MeshEditOptions>({
      amount: 0.16,
      depth: 0,
      insetMode: 'boundary',
    });
    const lastExtrudeDistRef = useRef<number>(0.35);
    const runMeshEditRef = useRef<((cmd: MeshEditCommand, opts?: MeshEditOptions) => void) | null>(null);
    const [activeInset, setActiveInset] = useState<{
      amount: number;
      mode: InsetMode;
      depth: number;
      faceCount: number;
      objectName: string;
    } | null>(null);
    const insetSessionRef = useRef<{
      active: boolean;
      amount: number;
      mode: InsetMode;
      depth: number;
      mesh: THREE.Mesh | null;
      rootObj: THREE.Object3D | null;
      triIndices: number[];
    }>({
      active: false,
      amount: 0.16,
      mode: 'boundary',
      depth: 0,
      mesh: null,
      rootObj: null,
      triIndices: [],
    });
    const insetHudRef = useRef<HTMLDivElement | null>(null);
    const insetDragRef = useRef<{
      active: boolean;
      startX: number;
      startY: number;
      startAmount: number;
      faceCenterScreenX: number;
      faceCenterScreenY: number;
      startDistToCenter: number;
      hasCenter: boolean;
    }>({
      active: false,
      startX: 0,
      startY: 0,
      startAmount: 0.16,
      faceCenterScreenX: 0,
      faceCenterScreenY: 0,
      startDistToCenter: 0,
      hasCenter: false,
    });
    const applyActiveInsetRef = useRef<(() => void) | null>(null);
    const cancelActiveInsetRef = useRef<(() => void) | null>(null);
    const startInsetModeRef = useRef<((opts?: MeshEditOptions) => void) | null>(null);

    const [activeExtrude, setActiveExtrude] = useState<{
      amount: number;
      faceCount: number;
      objectName: string;
    } | null>(null);
    const extrudeSessionRef = useRef<{
      active: boolean;
      amount: number;
      mesh: THREE.Mesh | null;
      rootObj: THREE.Object3D | null;
      triIndices: number[];
    }>({
      active: false,
      amount: 0.35,
      mesh: null,
      rootObj: null,
      triIndices: [],
    });
    const extrudeHudRef = useRef<HTMLDivElement | null>(null);
    const extrudeDragRef = useRef<{
      active: boolean;
      dragged: boolean;
      startX: number;
      startY: number;
      startAmount: number;
      dirX: number;
      dirY: number;
      metersPerPx: number;
    }>({
      active: false,
      dragged: false,
      startX: 0,
      startY: 0,
      startAmount: 0.35,
      dirX: 0,
      dirY: -1,
      metersPerPx: 0.006,
    });
    const applyActiveExtrudeRef = useRef<(() => void) | null>(null);
    const cancelActiveExtrudeRef = useRef<(() => void) | null>(null);
    const startExtrudeModeRef = useRef<((opts?: MeshEditOptions) => void) | null>(null);

    // Phase 6: Dynamic Lights, Environment, HDRI, Shadows & Camera DOF
    const [lightsSummary, setLightsSummary] = useState<SceneLightSummary[]>([]);
    const [selectedLightId, setSelectedLightId] = useState<string | null>(null);
    const [envPreset, setEnvPreset] = useState<EnvironmentPresetId>('studio');
    const [envShowBackground, setEnvShowBackground] = useState<boolean>(false);
    const [envBlur, setEnvBlur] = useState<number>(0.25);
    const [hdriName, setHdriName] = useState<string | null>(null);
    const [shadowMode, setShadowMode] = useState<ShadowMode>('soft');
    const [cameraSettings, setCameraSettings] = useState<CameraSettings3D>({
      fovDeg: 42,
      dofEnabled: false,
      dofFocusDist: 5.5,
      dofAperture: 0.25,
    });
    const cameraSettingsRef = useRef<CameraSettings3D>(cameraSettings);
    cameraSettingsRef.current = cameraSettings;

    // Phase 4: 30-step Undo / Redo History
    const undoStackRef = useRef<HistorySnapshotEntry[]>([]);
    const redoStackRef = useRef<HistorySnapshotEntry[]>([]);
    const [canUndo, setCanUndo] = useState<boolean>(false);
    const [canRedo, setCanRedo] = useState<boolean>(false);
    const [activeDrawShape, setActiveDrawShape] = useState<ConvertibleShapeKind | null>(null);
    const activeDrawShapeRef = useRef<ConvertibleShapeKind | null>(null);
    activeDrawShapeRef.current = activeDrawShape;
    const drawPreviewRef = useRef<{
      active: boolean;
      kind: ConvertibleShapeKind;
      startPt: THREE.Vector3;
      mesh: THREE.Mesh;
      lastRebuildMs: number;
      dragged: boolean;
    } | null>(null);
    const createDrawMeshRef = useRef<
      ((kind: ConvertibleShapeKind, startPt: THREE.Vector3) => THREE.Mesh | null) | null
    >(null);
    const updateDrawMeshRef = useRef<
      ((mesh: THREE.Mesh, kind: ConvertibleShapeKind, startPt: THREE.Vector3, curPt: THREE.Vector3, useDefaultSize?: boolean) => void) | null
    >(null);
    const selectSceneObjectRef = useRef<((obj: THREE.Object3D | null) => void) | null>(null);
    const syncSceneSummaryRef = useRef<(() => void) | null>(null);
    const pushUndoRef = useRef<(() => void) | null>(null);
    const drawCursorBadgeRef = useRef<HTMLDivElement | null>(null);
    const drawCursorTextRef = useRef<HTMLSpanElement | null>(null);

    const marqueeRef = useRef<HTMLDivElement | null>(null);

    useEffect(() => {
      onStateChangeRef.current?.({
        sceneObjects,
        selectedObjectId,
        gizmoMode,
        transformSpace,
        snapEnabled: snapMode !== 'off',
        snapMode,
        wireOverlay,
        edgedFaces,
        showOutline,
        activeView,
        projection,
        shadingMode,
        showGrid,
        showAxes,
        unit: sceneUnit,
        axisLock,
        webglError,
        selectionLevel,
        selectedFaceLabel,
        selectedFaceCount,
        selectedVertexCount,
        selectedEdgeCount,
        selectedFaceMaterialConfig,
        cursorPos,
        lights: lightsSummary,
        selectedLightId,
        envPreset,
        envShowBackground,
        envBlur,
        hdriName,
        shadowMode,
        cameraSettings,
        canUndo,
        canRedo,
        outlinerOpen,
        outlinerTab,
        activeDrawShape,
      });
    }, [
      sceneObjects,
      selectedObjectId,
      gizmoMode,
      transformSpace,
      snapMode,
      wireOverlay,
      edgedFaces,
      showOutline,
      activeView,
      projection,
      shadingMode,
      showGrid,
      showAxes,
      sceneUnit,
      axisLock,
      webglError,
      selectionLevel,
      selectedFaceLabel,
      selectedFaceCount,
      selectedVertexCount,
      selectedEdgeCount,
      selectedFaceMaterialConfig,
      cursorPos,
      lightsSummary,
      selectedLightId,
      envPreset,
      envShowBackground,
      envBlur,
      hdriName,
      shadowMode,
      cameraSettings,
      canUndo,
      canRedo,
      outlinerOpen,
      outlinerTab,
      activeDrawShape,
    ]);

    // Mutable Three.js engine state inside refs so React state updates never rebuild the WebGL context
    const engineRef = useRef<{
      scene: THREE.Scene;
      camera: THREE.Camera;
      perspCamera: THREE.PerspectiveCamera;
      orthoCamera: THREE.OrthographicCamera;
      renderer: THREE.WebGLRenderer;
      orbit: OrbitControls;
      transform: TransformControls;
      userRoot: THREE.Group;
      selectionHelpers: THREE.Group;
      faceHighlightGroup: THREE.Group;
      editOverlayGroup: THREE.Group;
      cursor3DGroup: THREE.Group;
      lightsGroup: THREE.Group;
      dynamicLights: DynamicLightRecord[];
      keyLight: THREE.DirectionalLight;
      rimLight: THREE.DirectionalLight;
      hemiLight: THREE.HemisphereLight;
      shadowFloor: THREE.Mesh;
      shadowFloorMat: THREE.ShadowMaterial;
      grid: THREE.GridHelper;
      axes: THREE.AxesHelper;
      contactShadowMat: THREE.MeshBasicMaterial | null;
      contactPlane: THREE.Mesh;
      currentEnvTex: THREE.Texture | null;
      currentRawEnvTex: THREE.Texture | null;
      composer: EffectComposer | null;
      bokehPass: BokehPass | null;
      isSoftwareGl: boolean;
      maxAnisotropy: number;
      requestRender: () => void;
      animateCameraTo: (pos: THREE.Vector3, target: THREE.Vector3) => void;
      selectedObj: THREE.Object3D | null;
      selectedObjs: THREE.Object3D[];
      syncSelectionHelpers: () => void;
      syncFaceHighlights: () => void;
      syncEditOverlays: () => void;
      syncInsetPreview: () => void;
      updateInsetHudPos: () => void;
      syncExtrudePreview: () => void;
      updateExtrudeHudPos: () => void;
      objectCounter: number;
    } | null>(null);

    const pushUndoSnapshot = useCallback(() => {
      const eng = engineRef.current;
      if (!eng) return;
      const all = getAllSceneStudioObjects(eng.userRoot);
      const entry: HistorySnapshotEntry = {
        objects: all.map((child) => {
          const mesh = getFirstEditableMesh(child);
          const modifiers: ModifierItem[] = Array.isArray(child.userData.modifiers)
            ? child.userData.modifiers.map((m: ModifierItem) => ({ ...m }))
            : [];
          const matCfg: Material3DConfig =
            child.userData.materialConfig ||
            mesh?.userData?.materialConfig || { ...DEFAULT_MATERIAL_CONFIG };
          return {
            id: child.userData.studioId || child.uuid,
            name: child.name || 'Object 3D',
            visible: child.visible,
            locked: Boolean(child.userData.locked),
            position: [child.position.x, child.position.y, child.position.z],
            rotation: [child.rotation.x, child.rotation.y, child.rotation.z],
            scale: [child.scale.x, child.scale.y, child.scale.z],
            materialConfig: { ...matCfg },
            modifiers,
            convertibleShape: child.userData.convertibleShape
              ? { ...child.userData.convertibleShape }
              : null,
            boxRadius:
              child.userData.kind === 'cube' && typeof child.userData.boxRadius === 'number'
                ? child.userData.boxRadius
                : 0,
            segmentsH: typeof child.userData.segmentsH === 'number' ? child.userData.segmentsH : undefined,
            segmentsV: typeof child.userData.segmentsV === 'number' ? child.userData.segmentsV : undefined,
          };
        }),
      };
      undoStackRef.current.push(entry);
      if (undoStackRef.current.length > MAX_UNDO_STEPS) {
        undoStackRef.current.shift();
      }
      redoStackRef.current = [];
      setCanUndo(undoStackRef.current.length > 0);
      setCanRedo(false);
    }, []);

    const syncLightsSummary = useCallback(() => {
      const eng = engineRef.current;
      if (!eng) return;
      setLightsSummary(
        eng.dynamicLights.map((r) => ({
          id: r.id,
          name: r.name,
          kind: r.kind,
          color: r.color,
          intensity: r.intensity,
          position: [...r.position] as [number, number, number],
          visible: r.visible,
          locked: r.locked,
          castShadow: r.castShadow,
        }))
      );
    }, []);

    const syncSceneSummary = useCallback(() => {
      const eng = engineRef.current;
      if (!eng) return;
      const allObjs = getAllSceneStudioObjects(eng.userRoot);
      const list: SceneObjectSummary[] = [];
      for (const child of allObjs) {
        const mesh = getFirstEditableMesh(child);
        const stats = countObjectStats(child);
        const modifiers: ModifierItem[] = Array.isArray(child.userData.modifiers)
          ? child.userData.modifiers
          : [];
        const materialConfig: Material3DConfig =
          child.userData.materialConfig ||
          mesh?.userData?.materialConfig || { ...DEFAULT_MATERIAL_CONFIG };
        const parentObj = child.parent && child.parent !== eng.userRoot ? child.parent : null;

        const baseSize = computeLocalBaseSize(child);
        const dimX = baseSize.x * Math.abs(child.scale.x);
        const dimY = baseSize.y * Math.abs(child.scale.y);
        const dimZ = baseSize.z * Math.abs(child.scale.z);

        list.push({
          id: child.userData.studioId || child.uuid,
          name: child.name || 'Object 3D',
          kind: child.userData.kind || (child instanceof THREE.Group ? 'assembly' : 'mesh'),
          isGroup: child instanceof THREE.Group,
          visible: child.visible,
          locked: Boolean(child.userData.locked),
          parentId: parentObj ? parentObj.userData?.studioId || parentObj.uuid : null,
          instanceGroupId: child.userData.instanceGroupId || null,
          position: [
            Number(child.position.x.toFixed(4)),
            Number(child.position.y.toFixed(4)),
            Number(child.position.z.toFixed(4)),
          ],
          rotationDeg: [
            Number(THREE.MathUtils.radToDeg(child.rotation.x).toFixed(1)),
            Number(THREE.MathUtils.radToDeg(child.rotation.y).toFixed(1)),
            Number(THREE.MathUtils.radToDeg(child.rotation.z).toFixed(1)),
          ],
          scale: [
            Number(child.scale.x.toFixed(2)),
            Number(child.scale.y.toFixed(2)),
            Number(child.scale.z.toFixed(2)),
          ],
          dimensions: [
            Number(dimX.toFixed(4)),
            Number(dimY.toFixed(4)),
            Number(dimZ.toFixed(4)),
          ],
          boxRadius:
            child.userData.kind === 'cube' && typeof child.userData.boxRadius === 'number'
              ? Number(child.userData.boxRadius.toFixed(4))
              : 0,
          segmentsH: (() => {
            const spec = getPrimitiveSegmentSpec(child.userData.kind);
            if (!spec) return undefined;
            return typeof child.userData.segmentsH === 'number'
              ? child.userData.segmentsH
              : spec.defaultH;
          })(),
          segmentsV: (() => {
            const spec = getPrimitiveSegmentSpec(child.userData.kind);
            if (!spec) return undefined;
            return typeof child.userData.segmentsV === 'number'
              ? child.userData.segmentsV
              : spec.defaultV;
          })(),
          modifiers: modifiers.map((m) => ({ ...m })),
          materialConfig: { ...materialConfig },
          convertibleShape: child.userData.convertibleShape
            ? { ...child.userData.convertibleShape }
            : null,
          isEditablePoly: Boolean(child.userData.isEditablePoly),
          vertexCount: stats.vertices,
          triangleCount: stats.triangles,
        });
      }
      setSceneObjects(list);
      setSelectedObjectId(eng.selectedObj ? eng.selectedObj.userData.studioId || eng.selectedObj.uuid : null);
    }, []);

    const clearFaceSelectionInternal = useCallback(() => {
      selectedFaceRef.current = null;
      hoverFaceRef.current = null;
      selectedVertexIndicesRef.current = [];
      selectedEdgeIndicesRef.current = [];
      setSelectedFaceLabel(null);
      setSelectedFaceCount(0);
      setSelectedVertexCount(0);
      setSelectedEdgeCount(0);
      setSelectedFaceMaterialConfig(null);
      const eng = engineRef.current;
      if (eng) {
        eng.syncFaceHighlights();
        eng.syncEditOverlays();
        eng.requestRender();
      }
    }, []);

    const selectSceneObject = useCallback(
      (obj: THREE.Object3D | null) => {
        const eng = engineRef.current;
        if (!eng) return;
        if (obj && obj.userData?.locked) {
          onToastRef.current?.(`"${obj.name}" is locked in Outliner`);
          return;
        }
        eng.selectedObj = obj;
        eng.selectedObjs = obj ? [obj] : [];
        if (selectedFaceRef.current && selectedFaceRef.current.rootObj !== obj) {
          selectedFaceRef.current = null;
          setSelectedFaceLabel(null);
          setSelectedFaceCount(0);
          setSelectedFaceMaterialConfig(null);
        }
        selectedVertexIndicesRef.current = [];
        selectedEdgeIndicesRef.current = [];
        setSelectedVertexCount(0);
        setSelectedEdgeCount(0);
        if (obj && gizmoMode !== 'select' && selectionLevelRef.current === 'object') {
          eng.transform.attach(obj);
        } else {
          eng.transform.detach();
        }
        eng.syncSelectionHelpers();
        eng.syncFaceHighlights();
        eng.syncEditOverlays();
        syncSceneSummary();
        eng.requestRender();
      },
      [gizmoMode, syncSceneSummary]
    );

    const resolveBooleanTargetFor = useCallback(
      (sourceObj: THREE.Object3D) => (targetId: string) => {
        const eng = engineRef.current;
        if (!eng) return null;
        const targetObj = findStudioObjectById(eng.userRoot, targetId);
        if (!targetObj || targetObj === sourceObj) return null;
        const targetMesh = getFirstEditableMesh(targetObj);
        if (!targetMesh || !targetMesh.geometry) return null;
        sourceObj.updateMatrixWorld(true);
        targetMesh.updateMatrixWorld(true);
        const invSource = new THREE.Matrix4().copy(sourceObj.matrixWorld).invert();
        const relativeMatrix = invSource.multiply(targetMesh.matrixWorld);
        return { geometry: targetMesh.geometry, relativeMatrix };
      },
      []
    );

    const rebuildObjectWithModifiers = useCallback(
      (obj: THREE.Object3D, nextModifiers: ModifierItem[]) => {
        const eng = engineRef.current;
        if (!eng) return;
        obj.userData.modifiers = nextModifiers.map((m) => ({ ...m }));
        const resolver = resolveBooleanTargetFor(obj);

        const resetMeshPerFaceIfChanged = (mesh: THREE.Mesh, nextGeo: THREE.BufferGeometry) => {
          const prevTris = getGeometryTriangleCount(mesh.geometry);
          const nextTris = getGeometryTriangleCount(nextGeo);
          if (mesh.geometry && mesh.geometry !== mesh.userData.baseGeometry) {
            mesh.geometry.dispose();
          }
          mesh.geometry = nextGeo;
          if (prevTris !== nextTris && Array.isArray(mesh.userData.faceMaterialSlots)) {
            const baseCfg: Material3DConfig =
              mesh.userData.materialConfig || obj.userData.materialConfig || { ...DEFAULT_MATERIAL_CONFIG };
            clearMeshFaceMaterials(mesh, baseCfg, (cfg) => {
              const m = buildPhysicalMaterialFromConfig(cfg, eng.isSoftwareGl, eng.maxAnisotropy, () =>
                eng.requestRender()
              );
              m.wireframe = wireOverlay;
              return m;
            });
            if (selectedFaceRef.current?.mesh === mesh) {
              clearFaceSelectionInternal();
            }
          }
        };

        if (obj instanceof THREE.Mesh && obj.userData.baseGeometry) {
          const base = obj.userData.baseGeometry as THREE.BufferGeometry;
          const nextGeo = applyModifierStackToGeometry(base, nextModifiers, resolver);
          resetMeshPerFaceIfChanged(obj, nextGeo);
        } else if (obj instanceof THREE.Group) {
          obj.traverse((child) => {
            if (child instanceof THREE.Mesh && child.userData.baseGeometry) {
              const base = child.userData.baseGeometry as THREE.BufferGeometry;
              const nextGeo = applyModifierStackToGeometry(base, nextModifiers, resolver);
              resetMeshPerFaceIfChanged(child, nextGeo);
            }
          });
        }
        eng.syncFaceHighlights();
        eng.syncEditOverlays();
        syncSceneSummary();
        eng.requestRender();
      },
      [syncSceneSummary, wireOverlay, clearFaceSelectionInternal, resolveBooleanTargetFor]
    );

    const buildShadedMaterial = useCallback(
      (cfg: Material3DConfig, wireOverride?: boolean) => {
        const eng = engineRef.current;
        if (!eng) return null;
        const m = buildPhysicalMaterialFromConfig(
          cfg,
          eng.isSoftwareGl,
          eng.maxAnisotropy,
          () => eng.requestRender()
        );
        const mode = wireOverride !== undefined ? (wireOverride ? 'wireframe' : 'shaded') : shadingModeRef.current;
        if (mode === 'wireframe') {
          m.wireframe = true;
          m.opacity = 1;
          m.transparent = false;
          m.depthWrite = true;
        } else if (mode === 'xray') {
          m.wireframe = false;
          m.opacity = Math.min(cfg.opacity, 0.34);
          m.transparent = true;
          m.depthWrite = false;
        } else {
          m.wireframe = wireOverride !== undefined ? wireOverride : wireOverlay;
        }
        return m;
      },
      [wireOverlay]
    );

    const applyMaterialConfigToObject = useCallback(
      (obj: THREE.Object3D, nextCfg: Material3DConfig, wireOverride?: boolean) => {
        const eng = engineRef.current;
        if (!eng) return;
        obj.userData.materialConfig = { ...nextCfg };

        obj.traverse((child) => {
          if (child instanceof THREE.Mesh) {
            clearMeshFaceMaterials(child, nextCfg, (cfg) => {
              return (
                buildShadedMaterial(cfg, wireOverride) ||
                buildPhysicalMaterialFromConfig(cfg, eng.isSoftwareGl, eng.maxAnisotropy, () =>
                  eng.requestRender()
                )
              );
            });
          }
        });
        syncSceneSummary();
        eng.requestRender();
      },
      [syncSceneSummary, buildShadedMaterial]
    );

    const applyMaterialConfigToSelectedFace = useCallback(
      (nextCfg: Material3DConfig) => {
        const eng = engineRef.current;
        const face = selectedFaceRef.current;
        if (!eng || !face || face.triIndices.length === 0) return false;
        if (!face.mesh.parent) return false;

        const nextTriIndices = applyMaterialToMeshFaces(
          face.mesh,
          face.triIndices,
          nextCfg,
          (cfg) =>
            buildShadedMaterial(cfg) ||
            buildPhysicalMaterialFromConfig(cfg, eng.isSoftwareGl, eng.maxAnisotropy, () =>
              eng.requestRender()
            )
        );

        selectedFaceRef.current = {
          ...face,
          triIndices: nextTriIndices,
        };
        setSelectedFaceMaterialConfig({ ...nextCfg });
        eng.syncFaceHighlights();
        syncSceneSummary();
        eng.requestRender();
        return true;
      },
      [buildShadedMaterial, syncSceneSummary]
    );

    const spawnPrimitive = useCallback(
      (kind: Primitive3DKind, customMatCfg?: Material3DConfig) => {
        const eng = engineRef.current;
        if (!eng) return;
        eng.objectCounter += 1;
        const catalogEntry = PRIMITIVE_CATALOG.find((p) => p.kind === kind);
        const label = `${catalogEntry?.label || 'Mesh'} ${eng.objectCounter}`;
        const studioId = `obj3d_${Date.now().toString(36)}_${eng.objectCounter}`;

        let created: THREE.Object3D;
        const defaultMatCfg: Material3DConfig =
          customMatCfg || {
            ...MATERIAL_PRESETS.satin_plastic.config,
          };

        if (kind === 'arch_column' || kind === 'studio_lamp' || kind === 'gear_assembly') {
          const grp = buildCompositeAssemblyGroup(kind, (role) => {
            const roleCfg: Material3DConfig =
              role === 'primary'
                ? kind === 'gear_assembly'
                  ? { ...MATERIAL_PRESETS.gold_24k.config }
                  : kind === 'arch_column'
                  ? { ...MATERIAL_PRESETS.ceramic_glaze.config, pattern: 'marble', patternScale: 2 }
                  : { ...MATERIAL_PRESETS.car_paint.config, color: '#0ea5e9' }
                : role === 'secondary'
                ? { ...MATERIAL_PRESETS.matte_clay.config, color: '#334155' }
                : role === 'emissive'
                ? { ...MATERIAL_PRESETS.neon_emissive.config, color: '#fef08a', emissive: '#fde047', emissiveIntensity: 2.0 }
                : { ...MATERIAL_PRESETS.brushed_aluminum.config };
            return buildPhysicalMaterialFromConfig(roleCfg, eng.isSoftwareGl, eng.maxAnisotropy);
          });
          grp.traverse((child) => {
            if (child instanceof THREE.Mesh && child.geometry) {
              child.userData.baseGeometry = child.geometry.clone();
            }
          });
          grp.userData.materialConfig = { ...defaultMatCfg };
          created = grp;
        } else {
          const baseGeo = createBaseGeometryForPrimitive(kind);
          const mat = buildPhysicalMaterialFromConfig(
            defaultMatCfg,
            eng.isSoftwareGl,
            eng.maxAnisotropy
          );
          mat.wireframe = wireOverlay;
          const mesh = new THREE.Mesh(baseGeo.clone(), mat);
          mesh.castShadow = true;
          mesh.receiveShadow = true;
          mesh.userData.baseGeometry = baseGeo;
          mesh.userData.materialConfig = { ...defaultMatCfg };
          created = mesh;
        }

        created.name = label;
        created.userData.studioId = studioId;
        created.userData.kind = kind;
        created.userData.modifiers = [];

        // Offset slightly if scene already has items so newly added objects don't overlap identically
        const count = eng.userRoot.children.length;
        if (count > 0) {
          const angle = ((count - 1) % 8) * (Math.PI / 4);
          const rad = 1.65;
          created.position.set(
            Number((Math.cos(angle) * rad).toFixed(2)),
            0,
            Number((Math.sin(angle) * rad).toFixed(2))
          );
        }
        placeObjectOnGround(created);
        eng.userRoot.add(created);
        selectSceneObject(created);
        onToastRef.current?.(`Added ${label}`);
      },
      [selectSceneObject, wireOverlay]
    );

    const syncSketchOutlineOnMesh = useCallback(
      (mesh: THREE.Mesh, outlineGeo: THREE.BufferGeometry | null, show: boolean) => {
        const existing = mesh.children.find(
          (c) => c.userData?.__isSketchOutline
        ) as THREE.LineSegments | undefined;
        if (existing) {
          existing.geometry.dispose();
          if (Array.isArray(existing.material)) existing.material.forEach((m) => m.dispose());
          else existing.material.dispose();
          mesh.remove(existing);
        }
        if (show && outlineGeo) {
          const lineMat = new THREE.LineBasicMaterial({
            color: isDarkRef.current ? 0x38bdf8 : 0x2563eb,
            transparent: true,
            opacity: 0.95,
          });
          const line = new THREE.LineSegments(outlineGeo, lineMat);
          line.userData.__isSketchOutline = true;
          line.raycast = () => {};
          line.renderOrder = 3;
          mesh.add(line);
        } else if (outlineGeo) {
          outlineGeo.dispose();
        }
      },
      []
    );

    const applyConvertibleShapeDataToObject = useCallback(
      (obj: THREE.Object3D, nextData: ConvertibleShapeData) => {
        const eng = engineRef.current;
        if (!eng || !(obj instanceof THREE.Mesh)) return;
        obj.userData.convertibleShape = { ...nextData };
        const { geometry: newBaseGeo, outlineGeometry } = buildConvertibleShapeGeometry(nextData);

        const prevBase = obj.userData.baseGeometry as THREE.BufferGeometry | undefined;
        if (prevBase && prevBase !== obj.geometry) {
          prevBase.dispose();
        }
        obj.userData.baseGeometry = newBaseGeo;

        const modifiers: ModifierItem[] = Array.isArray(obj.userData.modifiers)
          ? obj.userData.modifiers
          : [];
        const resolver = resolveBooleanTargetFor(obj);
        const finalGeo =
          modifiers.length > 0
            ? applyModifierStackToGeometry(newBaseGeo, modifiers, resolver)
            : newBaseGeo.clone();

        if (obj.geometry && obj.geometry !== prevBase) {
          obj.geometry.dispose();
        }
        obj.geometry = finalGeo;

        obj.castShadow = nextData.isConverted;
        obj.receiveShadow = true;

        // Ensure flat 2D shapes are visible from both sides
        const matCfg: Material3DConfig =
          obj.userData.materialConfig || { ...DEFAULT_MATERIAL_CONFIG };
        if (!nextData.isConverted && !matCfg.doubleSided) {
          obj.traverse((ch) => {
            if (ch instanceof THREE.Mesh && ch.material) {
              const mats = Array.isArray(ch.material) ? ch.material : [ch.material];
              mats.forEach((m) => {
                m.side = THREE.DoubleSide;
                m.needsUpdate = true;
              });
            }
          });
        } else if (nextData.isConverted && !matCfg.doubleSided) {
          obj.traverse((ch) => {
            if (ch instanceof THREE.Mesh && ch.material) {
              const mats = Array.isArray(ch.material) ? ch.material : [ch.material];
              mats.forEach((m) => {
                m.side = THREE.FrontSide;
                m.needsUpdate = true;
              });
            }
          });
        }

        syncSketchOutlineOnMesh(obj, outlineGeometry, !nextData.isConverted);
        eng.syncSelectionHelpers();
        eng.syncFaceHighlights();
        eng.syncEditOverlays();
        syncSceneSummary();
        eng.requestRender();
      },
      [resolveBooleanTargetFor, syncSketchOutlineOnMesh, syncSceneSummary]
    );

    const createConvertibleShapeMeshAt = useCallback(
      (kind: ConvertibleShapeKind, startPt: THREE.Vector3): THREE.Mesh | null => {
        const eng = engineRef.current;
        if (!eng) return null;
        eng.objectCounter += 1;
        const entry = CONVERTIBLE_SHAPE_CATALOG.find((c) => c.kind === kind);
        const label = `${entry?.label || 'Shape'} ${eng.objectCounter}`;
        const studioId = `shape3d_${Date.now().toString(36)}_${eng.objectCounter}`;
        const baseDefault = createDefaultConvertibleShape(kind);
        const shapeData: ConvertibleShapeData =
          kind === 'text'
            ? baseDefault
            : {
                ...baseDefault,
                width: 0.12,
                height: 0.12,
                radius: 0.08,
                innerRadius: 0.04,
                lineLength: 0.12,
                cornerRadius: 0,
                arrowHeadLength: 0.08,
                arrowHeadWidth: 0.14,
              };
        const { geometry: baseGeo, outlineGeometry } = buildConvertibleShapeGeometry(shapeData);

        const defaultMatCfg: Material3DConfig = {
          ...MATERIAL_PRESETS.satin_plastic.config,
          color: '#3b82f6',
          opacity: 0.72,
          roughness: 0.35,
          metalness: 0.08,
          doubleSided: true,
        };
        const mat = buildPhysicalMaterialFromConfig(
          defaultMatCfg,
          eng.isSoftwareGl,
          eng.maxAnisotropy
        );
        mat.side = THREE.DoubleSide;
        mat.transparent = true;
        mat.opacity = 0.72;
        mat.wireframe = wireOverlay;

        const mesh = new THREE.Mesh(baseGeo.clone(), mat);
        mesh.name = label;
        mesh.castShadow = false;
        mesh.receiveShadow = true;
        mesh.userData.studioId = studioId;
        mesh.userData.kind = `shape_${kind}`;
        mesh.userData.baseGeometry = baseGeo;
        mesh.userData.modifiers = [];
        mesh.userData.materialConfig = defaultMatCfg;
        mesh.userData.convertibleShape = shapeData;
        mesh.position.set(startPt.x, 0, startPt.z);

        syncSketchOutlineOnMesh(mesh, outlineGeometry, true);
        eng.userRoot.add(mesh);
        eng.requestRender();
        return mesh;
      },
      [syncSketchOutlineOnMesh, wireOverlay]
    );

    const updateDrawnConvertibleShapeMesh = useCallback(
      (
        mesh: THREE.Mesh,
        kind: ConvertibleShapeKind,
        startPt: THREE.Vector3,
        curPt: THREE.Vector3,
        useDefaultSize = false
      ) => {
        const eng = engineRef.current;
        if (!eng) return;
        const baseDefault = createDefaultConvertibleShape(kind);
        let nextData: ConvertibleShapeData = { ...baseDefault };

        if (useDefaultSize) {
          mesh.position.set(startPt.x, 0, startPt.z);
          mesh.rotation.set(0, 0, 0);
        } else {
          const dx = curPt.x - startPt.x;
          const dz = curPt.z - startPt.z;
          const dist = Math.hypot(dx, dz);
          const midX = (startPt.x + curPt.x) * 0.5;
          const midZ = (startPt.z + curPt.z) * 0.5;

          if (kind === 'rectangle' || kind === 'ellipse') {
            const w = Math.max(0.08, Math.abs(dx));
            const h = Math.max(0.08, Math.abs(dz));
            nextData = {
              ...baseDefault,
              width: Number(w.toFixed(3)),
              height: Number(h.toFixed(3)),
              cornerRadius:
                kind === 'rectangle'
                  ? Number(Math.min(baseDefault.cornerRadius, Math.min(w, h) * 0.35).toFixed(3))
                  : 0,
            };
            mesh.position.set(midX, 0, midZ);
            mesh.rotation.set(0, 0, 0);
          } else if (kind === 'line') {
            nextData = {
              ...baseDefault,
              lineLength: Number(Math.max(0.1, dist).toFixed(3)),
            };
            mesh.position.set(midX, 0, midZ);
            mesh.rotation.set(0, -Math.atan2(dz, dx), 0);
          } else if (kind === 'arrow') {
            const totalL = Math.max(0.25, dist);
            const shaftW = Math.max(0.08, Math.min(0.9, totalL * 0.22));
            nextData = {
              ...baseDefault,
              width: Number(totalL.toFixed(3)),
              height: Number(shaftW.toFixed(3)),
              arrowHeadLength: Number(Math.max(0.12, Math.min(totalL * 0.6, totalL * 0.3)).toFixed(3)),
              arrowHeadWidth: Number(Math.max(0.18, shaftW * 2.1).toFixed(3)),
            };
            mesh.position.set(midX, 0, midZ);
            mesh.rotation.set(0, -Math.atan2(dz, dx), 0);
          } else if (kind === 'text') {
            nextData = {
              ...baseDefault,
              fontSize: Number(Math.max(0.25, dist * 0.65).toFixed(3)),
            };
            mesh.position.set(startPt.x, 0, startPt.z);
            mesh.rotation.set(0, 0, 0);
          } else {
            // circle, polygon, star, ring, arc
            const r = Math.max(0.08, dist);
            const innerRatio = kind === 'star' ? 0.45 : 0.6;
            nextData = {
              ...baseDefault,
              radius: Number(r.toFixed(3)),
              innerRadius: Number(Math.max(0.03, r * innerRatio).toFixed(3)),
            };
            mesh.position.set(startPt.x, 0, startPt.z);
            mesh.rotation.set(0, 0, 0);
          }
        }

        const { geometry: newBaseGeo, outlineGeometry } = buildConvertibleShapeGeometry(nextData);
        const prevBase = mesh.userData.baseGeometry as THREE.BufferGeometry | undefined;
        if (prevBase && prevBase !== newBaseGeo) prevBase.dispose();
        if (mesh.geometry && mesh.geometry !== prevBase) mesh.geometry.dispose();
        mesh.userData.baseGeometry = newBaseGeo;
        mesh.geometry = newBaseGeo.clone();
        mesh.userData.convertibleShape = nextData;
        mesh.updateMatrixWorld(true);
        syncSketchOutlineOnMesh(mesh, outlineGeometry, true);
        eng.requestRender();
      },
      [syncSketchOutlineOnMesh]
    );

    const startDrawConvertibleShape = useCallback(
      (kind: ConvertibleShapeKind) => {
        // Toggle off if clicking the already active shape draw tool
        if (activeDrawShapeRef.current === kind) {
          setActiveDrawShape(null);
          onToastRef.current?.('Draw mode cancelled');
          return;
        }
        // Exit sub-object edit mode & detach gizmo for clean drawing
        if (selectionLevelRef.current !== 'object') {
          setSelectionLevel('object');
        }
        engineRef.current?.transform.detach();
        setActiveDrawShape(kind);
        const entry = CONVERTIBLE_SHAPE_CATALOG.find((c) => c.kind === kind);
        onToastRef.current?.(
          kind === 'text'
            ? `Place 2D Text: click on the viewport grid (Esc to cancel)`
            : `Draw 2D ${entry?.shortLabel || kind}: click & drag on the viewport grid (Esc to cancel)`
        );
      },
      []
    );

    createDrawMeshRef.current = createConvertibleShapeMeshAt;
    updateDrawMeshRef.current = updateDrawnConvertibleShapeMesh;
    selectSceneObjectRef.current = selectSceneObject;
    syncSceneSummaryRef.current = syncSceneSummary;
    pushUndoRef.current = pushUndoSnapshot;

    const handleUpdateConvertibleShape = useCallback(
      (id: string, patch: Partial<ConvertibleShapeData>) => {
        const eng = engineRef.current;
        if (!eng) return;
        const obj = findStudioObjectById(eng.userRoot, id);
        if (!obj || !obj.userData.convertibleShape) return;
        const next: ConvertibleShapeData = {
          ...obj.userData.convertibleShape,
          ...patch,
        };
        applyConvertibleShapeDataToObject(obj, next);
      },
      [applyConvertibleShapeDataToObject]
    );

    const applyBoxRadiusToObject = useCallback(
      (
        obj: THREE.Object3D,
        radiusMeters: number,
        skipSync = false,
        overrideBaseSize?: [number, number, number]
      ) => {
        const eng = engineRef.current;
        if (!eng || !(obj instanceof THREE.Mesh) || obj.userData.kind !== 'cube') return;

        let w: number;
        let h: number;
        let d: number;
        const signX = obj.scale.x < 0 ? -1 : 1;
        const signY = obj.scale.y < 0 ? -1 : 1;
        const signZ = obj.scale.z < 0 ? -1 : 1;

        if (overrideBaseSize) {
          w = Math.max(0.001, overrideBaseSize[0]);
          h = Math.max(0.001, overrideBaseSize[1]);
          d = Math.max(0.001, overrideBaseSize[2]);
        } else {
          // Measure unmodified baseGeometry so active modifiers (Array/Mirror/etc.) never distort box dimensions
          const prevBaseGeo =
            (obj.userData.baseGeometry as THREE.BufferGeometry | undefined) || obj.geometry;
          if (!prevBaseGeo.boundingBox) prevBaseGeo.computeBoundingBox();
          const curBase = new THREE.Vector3(1.4, 1.4, 1.4);
          if (prevBaseGeo.boundingBox) {
            prevBaseGeo.boundingBox.getSize(curBase);
          }
          const sx = Math.max(0.005, Math.abs(obj.scale.x));
          const sy = Math.max(0.005, Math.abs(obj.scale.y));
          const sz = Math.max(0.005, Math.abs(obj.scale.z));
          w = Math.max(0.001, curBase.x * sx);
          h = Math.max(0.001, curBase.y * sy);
          d = Math.max(0.001, curBase.z * sz);
          obj.scale.set(signX, signY, signZ);
        }

        const maxR = Math.min(w, h, d) * 0.49;
        const clampedR = Math.max(0, Math.min(Number.isFinite(radiusMeters) ? radiusMeters : 0, maxR));
        obj.userData.boxRadius = clampedR;

        const cubeSpec = getPrimitiveSegmentSpec('cube');
        const cubeSegH =
          typeof obj.userData.segmentsH === 'number' ? obj.userData.segmentsH : cubeSpec?.defaultH ?? 8;
        const cubeSegV =
          typeof obj.userData.segmentsV === 'number' ? obj.userData.segmentsV : cubeSpec?.defaultV ?? 8;
        const newBaseGeo = createBoxGeometryWithRadius(w, h, d, clampedR, cubeSegH, cubeSegV);
        const prevBase = obj.userData.baseGeometry as THREE.BufferGeometry | undefined;
        const modifiers: ModifierItem[] = Array.isArray(obj.userData.modifiers)
          ? obj.userData.modifiers
          : [];
        const resolver = resolveBooleanTargetFor(obj);
        const nextGeo =
          modifiers.length > 0
            ? applyModifierStackToGeometry(newBaseGeo, modifiers, resolver)
            : newBaseGeo.clone();

        const oldGeo = obj.geometry;
        obj.userData.baseGeometry = newBaseGeo;
        obj.geometry = nextGeo;
        obj.updateMatrixWorld(true);

        // Keep linked instances synchronized
        const igid = obj.userData.instanceGroupId as string | undefined;
        if (igid) {
          for (const other of getAllSceneStudioObjects(eng.userRoot)) {
            if (other !== obj && other instanceof THREE.Mesh && other.userData.instanceGroupId === igid) {
              other.userData.boxRadius = clampedR;
              other.userData.baseGeometry = newBaseGeo;
              other.geometry = nextGeo;
              other.scale.set(signX, signY, signZ);
            }
          }
        }

        if (prevBase && prevBase !== newBaseGeo) {
          prevBase.dispose();
        }
        if (oldGeo && oldGeo !== prevBase && oldGeo !== nextGeo) {
          oldGeo.dispose();
        }

        if (!skipSync) {
          eng.syncSelectionHelpers();
          eng.syncFaceHighlights();
          eng.syncEditOverlays();
          syncSceneSummary();
          eng.requestRender();
        }
      },
      [resolveBooleanTargetFor, syncSceneSummary]
    );

    const handleUpdateBoxRadius = useCallback(
      (id: string, radiusMeters: number) => {
        const eng = engineRef.current;
        if (!eng) return;
        const obj = findStudioObjectById(eng.userRoot, id);
        if (!obj || obj.userData.kind !== 'cube') return;
        applyBoxRadiusToObject(obj, radiusMeters);
      },
      [applyBoxRadiusToObject]
    );

    const applyObjectSegmentsToObject = useCallback(
      (obj: THREE.Object3D, nextH: number, nextV: number, skipSync = false) => {
        const eng = engineRef.current;
        if (!eng || !(obj instanceof THREE.Mesh)) return;
        const kind = obj.userData.kind as string | undefined;
        const spec = getPrimitiveSegmentSpec(kind);
        if (!spec || !kind) return;

        const clampedH = Math.max(spec.minH, Math.min(spec.maxH, Math.round(nextH)));
        const clampedV = Math.max(spec.minV, Math.min(spec.maxV, Math.round(nextV)));
        obj.userData.segmentsH = clampedH;
        obj.userData.segmentsV = clampedV;

        if (kind === 'cube') {
          const curR = typeof obj.userData.boxRadius === 'number' ? obj.userData.boxRadius : 0;
          applyBoxRadiusToObject(obj, curR, skipSync);
          return;
        }

        const newBaseGeo = createBaseGeometryForPrimitive(
          kind as Exclude<Primitive3DKind, 'arch_column' | 'studio_lamp' | 'gear_assembly'>,
          { segmentsH: clampedH, segmentsV: clampedV }
        );
        const prevBase = obj.userData.baseGeometry as THREE.BufferGeometry | undefined;
        const modifiers: ModifierItem[] = Array.isArray(obj.userData.modifiers)
          ? obj.userData.modifiers
          : [];
        const resolver = resolveBooleanTargetFor(obj);
        const nextGeo =
          modifiers.length > 0
            ? applyModifierStackToGeometry(newBaseGeo, modifiers, resolver)
            : newBaseGeo.clone();

        const oldGeo = obj.geometry;
        obj.userData.baseGeometry = newBaseGeo;
        obj.geometry = nextGeo;
        obj.updateMatrixWorld(true);

        // Keep linked instances synchronized
        const igid = obj.userData.instanceGroupId as string | undefined;
        if (igid) {
          for (const other of getAllSceneStudioObjects(eng.userRoot)) {
            if (other !== obj && other instanceof THREE.Mesh && other.userData.instanceGroupId === igid) {
              other.userData.segmentsH = clampedH;
              other.userData.segmentsV = clampedV;
              other.userData.baseGeometry = newBaseGeo;
              other.geometry = nextGeo;
            }
          }
        }

        if (prevBase && prevBase !== newBaseGeo) {
          prevBase.dispose();
        }
        if (oldGeo && oldGeo !== prevBase && oldGeo !== nextGeo) {
          oldGeo.dispose();
        }

        if (!skipSync) {
          eng.syncSelectionHelpers();
          eng.syncFaceHighlights();
          eng.syncEditOverlays();
          syncSceneSummary();
          eng.requestRender();
        }
      },
      [applyBoxRadiusToObject, resolveBooleanTargetFor, syncSceneSummary]
    );

    const handleUpdateObjectSegments = useCallback(
      (id: string, segmentsH: number, segmentsV: number) => {
        const eng = engineRef.current;
        if (!eng) return;
        const obj = findStudioObjectById(eng.userRoot, id);
        if (!obj) return;
        pushUndoSnapshot();
        applyObjectSegmentsToObject(obj, segmentsH, segmentsV);
      },
      [applyObjectSegmentsToObject, pushUndoSnapshot]
    );

    const handleSetConvertibleShapeMode = useCallback(
      (id: string | undefined, convertTo3D: boolean) => {
        const eng = engineRef.current;
        if (!eng) return;
        const obj = id ? findStudioObjectById(eng.userRoot, id) : eng.selectedObj;
        if (!obj || !obj.userData.convertibleShape) {
          onToastRef.current?.('Select a Convertible Shape first');
          return;
        }
        pushUndoSnapshot();
        const prev = obj.userData.convertibleShape as ConvertibleShapeData;
        const next: ConvertibleShapeData = { ...prev, isConverted: convertTo3D };
        const curMat: Material3DConfig = obj.userData.materialConfig || { ...DEFAULT_MATERIAL_CONFIG };
        // Give converted 3D solids crisp full opacity automatically if still using default 0.72 preview opacity
        if (convertTo3D && curMat.opacity <= 0.75) {
          applyMaterialConfigToObject(obj, { ...curMat, opacity: 1.0, doubleSided: false });
        } else if (!convertTo3D && curMat.opacity >= 0.99) {
          applyMaterialConfigToObject(obj, { ...curMat, opacity: 0.72, doubleSided: true });
        }
        applyConvertibleShapeDataToObject(obj, next);
        onToastRef.current?.(
          convertTo3D
            ? `Converted "${obj.name}" to 3D — properties stay live editable`
            : `Reverted "${obj.name}" to 2D editable shape`
        );
      },
      [applyConvertibleShapeDataToObject, applyMaterialConfigToObject, pushUndoSnapshot]
    );

    const extrudeFrom2D = useCallback(() => {
      const eng = engineRef.current;
      if (!eng) return;
      if (!active2DObject) {
        onToastRef.current?.('Select a 2D shape or curve in your drawing tab first');
        return;
      }
      const extracted = createExtrudedGeometryFromFabricObject(active2DObject, 0.5, 0.05);
      if (!extracted) {
        onToastRef.current?.('Could not convert the selected 2D object to 3D');
        return;
      }
      eng.objectCounter += 1;
      const matCfg: Material3DConfig = {
        ...MATERIAL_PRESETS.satin_plastic.config,
        color: extracted.color,
      };
      const mat = buildPhysicalMaterialFromConfig(matCfg, eng.isSoftwareGl, eng.maxAnisotropy);
      mat.wireframe = wireOverlay;
      const mesh = new THREE.Mesh(extracted.geometry.clone(), mat);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.name = `${extracted.name} 3D`;
      mesh.userData.studioId = `obj3d_extrude_${Date.now().toString(36)}`;
      mesh.userData.kind = '2d_extrude';
      mesh.userData.baseGeometry = extracted.geometry;
      mesh.userData.modifiers = [];
      mesh.userData.materialConfig = matCfg;

      placeObjectOnGround(mesh);
      eng.userRoot.add(mesh);
      selectSceneObject(mesh);
      onToastRef.current?.(`Extruded 2D object "${extracted.name}" to 3D`);
    }, [active2DObject, selectSceneObject, wireOverlay]);

    const saveActivePanePose = useCallback(() => {
      const eng = engineRef.current;
      if (!eng) return;
      const pane = viewportPanesRef.current[activePaneIdRef.current];
      if (!pane) return;
      const cam = eng.camera;
      pane.position = [cam.position.x, cam.position.y, cam.position.z];
      pane.target = [eng.orbit.target.x, eng.orbit.target.y, eng.orbit.target.z];
      if (cam === eng.orthoCamera) {
        pane.zoom = eng.orthoCamera.zoom;
        pane.orthoHalfH = Math.max(0.25, (eng.orthoCamera.top - eng.orthoCamera.bottom) / 2);
      }
    }, []);

    const applyPaneToActiveCamera = useCallback((pane: ViewportPaneConfig) => {
      const eng = engineRef.current;
      if (!eng) return;
      const rects = getPaneRects(viewportLayoutRef.current, pane.id);
      const r = rects.find((x) => x.id === pane.id) || rects[0];
      const container = mountRef.current;
      const cw = Math.max(1, container?.clientWidth || 1);
      const ch = Math.max(1, container?.clientHeight || 1);
      const paneAspect = Math.max(0.1, (r.w * cw) / Math.max(1, r.h * ch));
      const { perspCamera, orthoCamera, orbit, transform } = eng;
      const pos = new THREE.Vector3(...pane.position);
      const tgt = new THREE.Vector3(...pane.target);

      if (pane.view === 'persp') {
        perspCamera.aspect = paneAspect;
        perspCamera.position.copy(pos);
        perspCamera.up.set(0, 1, 0);
        perspCamera.lookAt(tgt);
        perspCamera.updateProjectionMatrix();
        eng.camera = perspCamera;
        orbit.object = perspCamera;
        transform.camera = perspCamera;
        setProjection('perspective');
      } else {
        const halfH = Math.max(0.25, pane.orthoHalfH || 2.3);
        orthoCamera.left = -halfH * paneAspect;
        orthoCamera.right = halfH * paneAspect;
        orthoCamera.top = halfH;
        orthoCamera.bottom = -halfH;
        orthoCamera.zoom = Math.max(0.05, pane.zoom || 1);
        orthoCamera.position.copy(pos);
        orthoCamera.up.set(0, 1, 0);
        orthoCamera.lookAt(tgt);
        orthoCamera.updateProjectionMatrix();
        eng.camera = orthoCamera;
        orbit.object = orthoCamera;
        transform.camera = orthoCamera;
        setProjection('orthographic');
      }
      orbit.target.copy(tgt);
      orbit.update();
      setActiveViewSynced(pane.view);
    }, [setActiveViewSynced]);

    const handleSwitchActivePane = useCallback(
      (nextPaneId: number) => {
        if (nextPaneId === activePaneIdRef.current) return;
        const pane = viewportPanesRef.current[nextPaneId];
        if (!pane) return;
        saveActivePanePose();
        activePaneIdRef.current = nextPaneId;
        setActivePaneId(nextPaneId);
        applyPaneToActiveCamera(pane);
        engineRef.current?.requestRender();
      },
      [saveActivePanePose, applyPaneToActiveCamera]
    );
    switchActivePaneRef.current = handleSwitchActivePane;

    const handleSetViewportLayout = useCallback(
      (nextLayout: ViewportLayoutId) => {
        saveActivePanePose();
        const prevLayout = viewportLayoutRef.current;
        if (prevLayout !== 'single' && nextLayout === 'single') {
          setPrevMultiLayout(prevLayout);
        }
        viewportLayoutRef.current = nextLayout;
        setViewportLayout(nextLayout);
        const rects = getPaneRects(nextLayout, activePaneIdRef.current);
        let targetPaneId = activePaneIdRef.current;
        if (!rects.some((r) => r.id === targetPaneId)) {
          targetPaneId = rects[0].id;
          activePaneIdRef.current = targetPaneId;
          setActivePaneId(targetPaneId);
        }
        const pane = viewportPanesRef.current[targetPaneId];
        if (pane) applyPaneToActiveCamera(pane);
        setOpenViewportMenu(null);
        engineRef.current?.requestRender();
      },
      [saveActivePanePose, applyPaneToActiveCamera]
    );

    const handleToggleMaximizePane = useCallback(
      (paneId: number) => {
        saveActivePanePose();
        if (viewportLayoutRef.current !== 'single') {
          setPrevMultiLayout(viewportLayoutRef.current);
          activePaneIdRef.current = paneId;
          setActivePaneId(paneId);
          viewportLayoutRef.current = 'single';
          setViewportLayout('single');
          const pane = viewportPanesRef.current[paneId];
          if (pane) applyPaneToActiveCamera(pane);
        } else {
          const restore = prevMultiLayout === 'single' ? 'quad' : prevMultiLayout;
          viewportLayoutRef.current = restore;
          setViewportLayout(restore);
          const pane = viewportPanesRef.current[activePaneIdRef.current];
          if (pane) applyPaneToActiveCamera(pane);
        }
        setOpenViewportMenu(null);
        engineRef.current?.requestRender();
      },
      [saveActivePanePose, applyPaneToActiveCamera, prevMultiLayout]
    );

    const handleSetPaneView = useCallback(
      (paneId: number, view: ViewportPaneView) => {
        saveActivePanePose();
        const pose = getDefaultPoseForView(view);
        const nextList = viewportPanesRef.current.map((p) =>
          p.id === paneId
            ? {
                ...p,
                view,
                position: pose.position,
                target: pose.target,
                zoom: 1,
                orthoHalfH: pose.orthoHalfH,
              }
            : p
        );
        viewportPanesRef.current = nextList;
        setViewportPanes(nextList);
        activePaneIdRef.current = paneId;
        setActivePaneId(paneId);
        const updated = nextList[paneId];
        if (updated) applyPaneToActiveCamera(updated);
        setOpenViewportMenu(null);
        engineRef.current?.requestRender();
      },
      [saveActivePanePose, applyPaneToActiveCamera]
    );

    const handleSetPaneStyle = useCallback(
      (paneId: number, style: ViewportVisualStyle) => {
        saveActivePanePose();
        const nextList = viewportPanesRef.current.map((p) =>
          p.id === paneId ? { ...p, style } : p
        );
        viewportPanesRef.current = nextList;
        setViewportPanes(nextList);
        if (paneId !== activePaneIdRef.current) {
          activePaneIdRef.current = paneId;
          setActivePaneId(paneId);
          const targetPane = nextList[paneId];
          if (targetPane) applyPaneToActiveCamera(targetPane);
        }
        setOpenViewportMenu(null);
        engineRef.current?.requestRender();
      },
      [saveActivePanePose, applyPaneToActiveCamera]
    );

    // Close open viewport HUD dropdown on Escape or outside click
    useEffect(() => {
      if (!openViewportMenu) return;
      const onKey = (e: KeyboardEvent) => {
        if (e.key === 'Escape') setOpenViewportMenu(null);
      };
      const onPtr = () => setOpenViewportMenu(null);
      window.addEventListener('keydown', onKey);
      window.addEventListener('pointerdown', onPtr);
      return () => {
        window.removeEventListener('keydown', onKey);
        window.removeEventListener('pointerdown', onPtr);
      };
    }, [openViewportMenu]);

    const setCameraPreset = useCallback(
      (preset: Camera3DPreset | 'focus') => {
        const eng = engineRef.current;
        if (!eng) return;

        const target = new THREE.Vector3(0, 0.7, 0);
        let dist = 5.8;

        if (preset === 'focus' && eng.selectedObj) {
          _box3.setFromObject(eng.selectedObj);
          if (!_box3.isEmpty()) {
            _box3.getCenter(_centerVec);
            _box3.getSize(_sizeVec);
            target.copy(_centerVec);
            dist = Math.max(2.6, Math.max(_sizeVec.x, _sizeVec.y, _sizeVec.z) * 2.4);
          }
          // Preserve current viewing direction while smoothly framing the selected object
          const dir = eng.camera.position.clone().sub(eng.orbit.target);
          if (dir.lengthSq() < 1e-4) dir.set(0.65, 0.45, 0.72);
          dir.normalize();
          eng.animateCameraTo(target.clone().addScaledVector(dir, dist), target);
          setActiveViewSynced('focus');
          return;
        }

        const iso = dist * 0.68;
        const isoY = dist * 0.56;
        const normalized: ActiveViewLabel = preset === 'iso' ? 'se_iso' : preset;
        const paneViewMatch: ViewportPaneView | null =
          normalized === 'persp' ||
          normalized === 'front' ||
          normalized === 'back' ||
          normalized === 'left' ||
          normalized === 'right' ||
          normalized === 'top' ||
          normalized === 'bottom'
            ? normalized
            : null;

        if (paneViewMatch) {
          const pose = getDefaultPoseForView(paneViewMatch, target.y, dist);
          const nextList = viewportPanesRef.current.map((p) =>
            p.id === activePaneIdRef.current
              ? {
                  ...p,
                  view: paneViewMatch,
                  position: pose.position,
                  target: pose.target,
                  zoom: 1,
                  orthoHalfH: pose.orthoHalfH,
                }
              : p
          );
          viewportPanesRef.current = nextList;
          setViewportPanes(nextList);
          eng.animateCameraTo(new THREE.Vector3(...pose.position), new THREE.Vector3(...pose.target));
          setActiveViewSynced(normalized);
          return;
        }

        switch (normalized) {
          case 'se_iso':
            eng.animateCameraTo(new THREE.Vector3(iso, target.y + isoY, iso), target);
            break;
          case 'sw_iso':
            eng.animateCameraTo(new THREE.Vector3(-iso, target.y + isoY, iso), target);
            break;
          case 'ne_iso':
            eng.animateCameraTo(new THREE.Vector3(iso, target.y + isoY, -iso), target);
            break;
          case 'nw_iso':
            eng.animateCameraTo(new THREE.Vector3(-iso, target.y + isoY, -iso), target);
            break;
          default:
            eng.animateCameraTo(new THREE.Vector3(3.8, 2.8, 4.4), target);
            break;
        }
        setActiveViewSynced(normalized);
      },
      [setActiveViewSynced]
    );

    // Initialize WebGL Scene once
    useEffect(() => {
      const container = mountRef.current;
      if (!container) return;

      const isSoftwareGl = detectSoftwareWebGL();
      let renderer: THREE.WebGLRenderer;
      try {
        renderer = new THREE.WebGLRenderer({
          antialias: !isSoftwareGl,
          powerPreference: 'high-performance',
          alpha: true,
          preserveDrawingBuffer: false,
        });
      } catch (err: any) {
        setWebglError(err?.message || 'WebGL2 is unavailable in this browser context.');
        return;
      }

      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.1;
      renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
      renderer.shadowMap.enabled = !isSoftwareGl;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;

      const initW = Math.max(container.clientWidth, 640);
      const initH = Math.max(container.clientHeight, 420);
      renderer.setSize(initW, initH);
      renderer.domElement.style.display = 'block';
      renderer.domElement.style.width = '100%';
      renderer.domElement.style.height = '100%';
      container.innerHTML = '';
      container.appendChild(renderer.domElement);

      const scene = new THREE.Scene();
      const bgHex = isDarkRef.current ? 0x1e222b : 0xe5e9f0;
      scene.background = new THREE.Color(bgHex);
      scene.fog = new THREE.Fog(bgHex, 16, 44);

      const pmrem = new THREE.PMREMGenerator(renderer);
      const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
      scene.environment = envTex;
      pmrem.dispose();

      const aspect = initW / initH;
      const perspCamera = new THREE.PerspectiveCamera(42, aspect, 0.08, 120);
      perspCamera.position.set(3.8, 2.8, 4.4);

      const orthoFrustumH = 4.6;
      const orthoCamera = new THREE.OrthographicCamera(
        (-orthoFrustumH * aspect) / 2,
        (orthoFrustumH * aspect) / 2,
        orthoFrustumH / 2,
        -orthoFrustumH / 2,
        -80,
        120
      );
      orthoCamera.position.copy(perspCamera.position);

      const orbit = new OrbitControls(perspCamera, renderer.domElement);
      orbit.target.set(0, 0.7, 0);
      orbit.enableDamping = !isSoftwareGl;
      orbit.dampingFactor = 0.08;
      orbit.minDistance = 1.2;
      orbit.maxDistance = 40;
      // CAD / Blender Mouse Controls:
      // Scroll-wheel click (Middle) drag = Rotate/Orbit viewport (Shift+Middle = Pan)
      // Right-click drag = Pan viewport
      // Mouse wheel scroll = Zoom in/out
      // Left-drag on empty space = Window / Crossing Box Selection (Alt+Left-drag = Rotate fallback)
      orbit.mouseButtons = {
        LEFT: null as unknown as THREE.MOUSE,
        MIDDLE: THREE.MOUSE.ROTATE,
        RIGHT: THREE.MOUSE.PAN,
      };
      // Full polar range allows crisp Top & Bottom CAD views without getting stuck at horizon
      orbit.minPolarAngle = 0.002;
      orbit.maxPolarAngle = Math.PI - 0.002;
      orbit.update();

      const transform = new TransformControls(perspCamera, renderer.domElement);
      transform.setMode('translate');
      transform.setSize(0.85);
      const transformHelper = transform.getHelper();
      scene.add(transformHelper);

      // 3-Point Studio Lighting + Warm/Cool Contrast
      const hemiLight = new THREE.HemisphereLight(0xdbeafe, 0x334155, 0.8);
      scene.add(hemiLight);

      const keyLight = new THREE.DirectionalLight(0xfff4e6, 2.4);
      keyLight.position.set(5.5, 8.5, 5.0);
      keyLight.castShadow = !isSoftwareGl;
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.camera.near = 1;
      keyLight.shadow.camera.far = 26;
      keyLight.shadow.camera.left = -6;
      keyLight.shadow.camera.right = 6;
      keyLight.shadow.camera.top = 6;
      keyLight.shadow.camera.bottom = -6;
      keyLight.shadow.bias = -0.0005;
      keyLight.shadow.normalBias = 0.02;
      scene.add(keyLight);

      const rimLight = new THREE.DirectionalLight(0x93c5fd, 1.15);
      rimLight.position.set(-5.5, 4.5, -6.0);
      scene.add(rimLight);

      let rectLight: THREE.RectAreaLight | null = null;
      if (!isSoftwareGl) {
        RectAreaLightUniformsLib.init();
        rectLight = new THREE.RectAreaLight(0xffffff, 2.2, 5, 3);
        rectLight.position.set(-3.5, 5.2, 3.2);
        rectLight.lookAt(0, 0.8, 0);
        scene.add(rectLight);
      }

      // Ground Grid + World Axes + Shadow Receiver + Contact Shadow Plane
      const grid = new THREE.GridHelper(16, 16, 0x64748b, 0x3f4756);
      (grid.material as THREE.Material).polygonOffset = true;
      (grid.material as THREE.Material).polygonOffsetFactor = -1;
      (grid.material as THREE.Material).polygonOffsetUnits = -1;
      scene.add(grid);

      const axes = new THREE.AxesHelper(2.4);
      axes.position.y = 0.004;
      scene.add(axes);

      const shadowFloorGeo = new THREE.PlaneGeometry(18, 18);
      shadowFloorGeo.rotateX(-Math.PI / 2);
      const shadowFloorMat = new THREE.ShadowMaterial({ opacity: 0.28 });
      const shadowFloor = new THREE.Mesh(shadowFloorGeo, shadowFloorMat);
      shadowFloor.position.y = 0.001;
      shadowFloor.receiveShadow = true;
      scene.add(shadowFloor);

      const contactTex = createContactShadowTexture();
      const contactShadowGeo = new THREE.PlaneGeometry(5.6, 5.6);
      contactShadowGeo.rotateX(-Math.PI / 2);
      const contactShadowMat = new THREE.MeshBasicMaterial({
        map: contactTex,
        transparent: true,
        depthWrite: false,
        opacity: 0.45,
      });
      const contactPlane = new THREE.Mesh(contactShadowGeo, contactShadowMat);
      contactPlane.position.y = 0.002;
      scene.add(contactPlane);

      const userRoot = new THREE.Group();
      userRoot.name = 'SceneObjects';
      scene.add(userRoot);

      const selectionHelpers = new THREE.Group();
      selectionHelpers.name = 'SelectionHelpers';
      scene.add(selectionHelpers);

      const faceHighlightGroup = new THREE.Group();
      faceHighlightGroup.name = 'FaceHighlightGroup';
      scene.add(faceHighlightGroup);

      const editOverlayGroup = new THREE.Group();
      editOverlayGroup.name = 'EditOverlayGroup';
      scene.add(editOverlayGroup);

      // Visible 3D Cursor crosshair (red/white ring + axes)
      const cursor3DGroup = new THREE.Group();
      cursor3DGroup.name = 'Cursor3D';
      const cursorRing = new THREE.Mesh(
        new THREE.TorusGeometry(0.14, 0.015, 8, 24),
        new THREE.MeshBasicMaterial({ color: 0xf43f5e, depthTest: false })
      );
      cursorRing.rotation.x = Math.PI / 2;
      cursorRing.renderOrder = 20;
      const cursorAxes = new THREE.AxesHelper(0.24);
      cursorAxes.renderOrder = 20;
      cursor3DGroup.add(cursorRing, cursorAxes);
      cursor3DGroup.visible = false;
      scene.add(cursor3DGroup);

      const lightsGroup = new THREE.Group();
      lightsGroup.name = 'DynamicLights';
      scene.add(lightsGroup);

      // Optional Bokeh DOF Post-Processing (strictly guarded on hardware WebGL)
      let composer: EffectComposer | null = null;
      let bokehPass: BokehPass | null = null;
      if (!isSoftwareGl) {
        try {
          composer = new EffectComposer(renderer);
          const renderPass = new RenderPass(scene, perspCamera);
          composer.addPass(renderPass);
          bokehPass = new BokehPass(scene, perspCamera, {
            focus: 5.5,
            aperture: 0.00025,
            maxblur: 0.008,
          });
          bokehPass.enabled = false;
          composer.addPass(bokehPass);
        } catch {
          composer = null;
          bokehPass = null;
        }
      }

      const selectedFaceFillMat = new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        opacity: 0.2,
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      });
      const selectedFaceWireMat = new THREE.LineBasicMaterial({
        color: 0xbae6fd,
        transparent: true,
        opacity: 0.95,
        depthTest: false,
      });
      const hoverFaceFillMat = new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        opacity: 0.14,
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      });

      const selectedFaceMesh = new THREE.Mesh(new THREE.BufferGeometry(), selectedFaceFillMat);
      selectedFaceMesh.raycast = () => {};
      selectedFaceMesh.renderOrder = 10;
      const selectedFaceWireMesh = new THREE.LineSegments(
        new THREE.BufferGeometry(),
        selectedFaceWireMat
      );
      selectedFaceWireMesh.raycast = () => {};
      selectedFaceWireMesh.renderOrder = 11;
      const hoverFaceMesh = new THREE.Mesh(new THREE.BufferGeometry(), hoverFaceFillMat);
      hoverFaceMesh.raycast = () => {};
      hoverFaceMesh.renderOrder = 9;
      faceHighlightGroup.add(hoverFaceMesh, selectedFaceMesh, selectedFaceWireMesh);

      // Live Interactive Inset Outline & Ghost Preview (supports inside > 0 and outside < 0!)
      const insetPreviewOutlineMat = new THREE.LineBasicMaterial({
        color: 0x06b6d4,
        transparent: true,
        opacity: 0.98,
        depthTest: false,
      });
      const insetPreviewLine = new THREE.LineSegments(
        new THREE.BufferGeometry(),
        insetPreviewOutlineMat
      );
      insetPreviewLine.raycast = () => {};
      insetPreviewLine.renderOrder = 32;
      insetPreviewLine.visible = false;

      const insetPreviewFillMat = new THREE.MeshBasicMaterial({
        color: 0x06b6d4,
        transparent: true,
        opacity: 0.22,
        side: THREE.DoubleSide,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
      });
      const insetPreviewFill = new THREE.Mesh(
        new THREE.BufferGeometry(),
        insetPreviewFillMat
      );
      insetPreviewFill.raycast = () => {};
      insetPreviewFill.renderOrder = 31;
      insetPreviewFill.visible = false;
      faceHighlightGroup.add(insetPreviewFill, insetPreviewLine);

      const getActivePaneRectCss = () => {
        const canvasRect = renderer.domElement.getBoundingClientRect();
        const rects = getPaneRects(viewportLayoutRef.current, activePaneIdRef.current);
        const r = rects.find((x) => x.id === activePaneIdRef.current) || rects[0];
        return {
          canvasRect,
          left: canvasRect.left + r.x * canvasRect.width,
          top: canvasRect.top + r.y * canvasRect.height,
          width: Math.max(1, r.w * canvasRect.width),
          height: Math.max(1, r.h * canvasRect.height),
        };
      };

      const updateInsetHudPos = () => {
        const hud = insetHudRef.current;
        const sess = insetSessionRef.current;
        if (!hud) return;
        if (!sess.active || !sess.rootObj || !sess.rootObj.parent) {
          hud.style.display = 'none';
          return;
        }
        const eng = engineRef.current;
        if (!eng) return;
        const pr = getActivePaneRectCss();
        const ox = pr.left - pr.canvasRect.left;
        const oy = pr.top - pr.canvasRect.top;
        const box = new THREE.Box3().setFromObject(sess.rootObj);
        if (box.isEmpty()) {
          hud.style.display = 'none';
          return;
        }
        const corners = [
          new THREE.Vector3(box.min.x, box.min.y, box.min.z),
          new THREE.Vector3(box.min.x, box.min.y, box.max.z),
          new THREE.Vector3(box.min.x, box.max.y, box.min.z),
          new THREE.Vector3(box.min.x, box.max.y, box.max.z),
          new THREE.Vector3(box.max.x, box.min.y, box.min.z),
          new THREE.Vector3(box.max.x, box.min.y, box.max.z),
          new THREE.Vector3(box.max.x, box.max.y, box.min.z),
          new THREE.Vector3(box.max.x, box.max.y, box.max.z),
        ];
        let maxX = -Infinity;
        let minY = Infinity;
        let maxY = -Infinity;
        let anyVisible = false;
        for (const c of corners) {
          c.project(eng.camera);
          if (c.z >= -1 && c.z <= 1) {
            anyVisible = true;
            const sx = ox + (c.x * 0.5 + 0.5) * pr.width;
            const sy = oy + (-c.y * 0.5 + 0.5) * pr.height;
            if (sx > maxX) maxX = sx;
            if (sy < minY) minY = sy;
            if (sy > maxY) maxY = sy;
          }
        }
        if (!anyVisible) {
          hud.style.display = 'none';
          return;
        }
        const midY = (minY + maxY) * 0.5;
        const hudWidth = 228;
        const hudHeight = 116;
        const left = Math.max(ox + 12, Math.min(ox + pr.width - hudWidth - 12, maxX + 18));
        const top = Math.max(oy + 34, Math.min(oy + pr.height - hudHeight - 12, midY - hudHeight * 0.5));
        hud.style.display = 'flex';
        hud.style.transform = `translate3d(${Math.round(left)}px, ${Math.round(top)}px, 0)`;
      };

      const syncInsetPreview = () => {
        const sess = insetSessionRef.current;
        insetPreviewLine.geometry?.dispose();
        insetPreviewFill.geometry?.dispose();
        if (!sess.active || !sess.mesh || !sess.mesh.parent || sess.triIndices.length === 0) {
          insetPreviewLine.geometry = new THREE.BufferGeometry();
          insetPreviewFill.geometry = new THREE.BufferGeometry();
          insetPreviewLine.visible = false;
          insetPreviewFill.visible = false;
          updateInsetHudPos();
          return;
        }
        const srcGeo: THREE.BufferGeometry =
          (sess.mesh.userData.baseGeometry as THREE.BufferGeometry | undefined) || sess.mesh.geometry;
        if (Math.abs(sess.amount) < 0.0005) {
          insetPreviewLine.geometry = new THREE.BufferGeometry();
          insetPreviewFill.geometry = new THREE.BufferGeometry();
          insetPreviewLine.visible = false;
          insetPreviewFill.visible = false;
          updateInsetHudPos();
          return;
        }
        const res = insetGeometryFacesDetailed(srcGeo, sess.triIndices, sess.amount, {
          mode: sess.mode,
          depth: sess.depth,
        });
        const isOut = sess.amount < 0;
        const colorHex = isOut ? 0xf59e0b : 0x06b6d4;
        insetPreviewOutlineMat.color.setHex(colorHex);
        insetPreviewFillMat.color.setHex(colorHex);

        const lineGeo = new THREE.BufferGeometry();
        if (res.outlineSegments.length >= 6) {
          lineGeo.setAttribute(
            'position',
            new THREE.Float32BufferAttribute(res.outlineSegments, 3)
          );
          insetPreviewLine.visible = true;
        } else {
          insetPreviewLine.visible = false;
        }
        insetPreviewLine.geometry = lineGeo;
        sess.mesh.updateWorldMatrix(true, false);
        insetPreviewLine.matrixAutoUpdate = false;
        insetPreviewLine.matrix.copy(sess.mesh.matrixWorld);
        insetPreviewLine.matrixWorldNeedsUpdate = true;

        res.geometry.dispose();
        insetPreviewFill.geometry = res.previewGeometry;
        insetPreviewFill.matrixAutoUpdate = false;
        insetPreviewFill.matrix.copy(sess.mesh.matrixWorld);
        insetPreviewFill.matrixWorldNeedsUpdate = true;
        insetPreviewFill.visible = true;
        updateInsetHudPos();
      };

      // Live Interactive Face Extrude Outline & Ghost Preview (+ outward emerald / - inward rose)
      const extrudePreviewOutlineMat = new THREE.LineBasicMaterial({
        color: 0x10b981,
        transparent: true,
        opacity: 0.98,
        depthTest: false,
      });
      const extrudePreviewLine = new THREE.LineSegments(
        new THREE.BufferGeometry(),
        extrudePreviewOutlineMat
      );
      extrudePreviewLine.raycast = () => {};
      extrudePreviewLine.renderOrder = 32;
      extrudePreviewLine.visible = false;

      const extrudePreviewFillMat = new THREE.MeshBasicMaterial({
        color: 0x10b981,
        transparent: true,
        opacity: 0.24,
        side: THREE.DoubleSide,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
      });
      const extrudePreviewFill = new THREE.Mesh(
        new THREE.BufferGeometry(),
        extrudePreviewFillMat
      );
      extrudePreviewFill.raycast = () => {};
      extrudePreviewFill.renderOrder = 31;
      extrudePreviewFill.visible = false;
      faceHighlightGroup.add(extrudePreviewFill, extrudePreviewLine);

      const updateExtrudeHudPos = () => {
        const hud = extrudeHudRef.current;
        const sess = extrudeSessionRef.current;
        if (!hud) return;
        if (!sess.active || !sess.rootObj || !sess.rootObj.parent) {
          hud.style.display = 'none';
          return;
        }
        const eng = engineRef.current;
        if (!eng) return;
        const pr = getActivePaneRectCss();
        const ox = pr.left - pr.canvasRect.left;
        const oy = pr.top - pr.canvasRect.top;
        const box = new THREE.Box3().setFromObject(sess.rootObj);
        if (box.isEmpty()) {
          hud.style.display = 'none';
          return;
        }
        const corners = [
          new THREE.Vector3(box.min.x, box.min.y, box.min.z),
          new THREE.Vector3(box.min.x, box.min.y, box.max.z),
          new THREE.Vector3(box.min.x, box.max.y, box.min.z),
          new THREE.Vector3(box.min.x, box.max.y, box.max.z),
          new THREE.Vector3(box.max.x, box.min.y, box.min.z),
          new THREE.Vector3(box.max.x, box.min.y, box.max.z),
          new THREE.Vector3(box.max.x, box.max.y, box.min.z),
          new THREE.Vector3(box.max.x, box.max.y, box.max.z),
        ];
        let maxX = -Infinity;
        let minY = Infinity;
        let maxY = -Infinity;
        let anyVisible = false;
        for (const c of corners) {
          c.project(eng.camera);
          if (c.z >= -1 && c.z <= 1) {
            anyVisible = true;
            const sx = ox + (c.x * 0.5 + 0.5) * pr.width;
            const sy = oy + (-c.y * 0.5 + 0.5) * pr.height;
            if (sx > maxX) maxX = sx;
            if (sy < minY) minY = sy;
            if (sy > maxY) maxY = sy;
          }
        }
        if (!anyVisible) {
          hud.style.display = 'none';
          return;
        }
        const midY = (minY + maxY) * 0.5;
        const hudWidth = 228;
        const hudHeight = 112;
        const left = Math.max(ox + 12, Math.min(ox + pr.width - hudWidth - 12, maxX + 18));
        const top = Math.max(oy + 34, Math.min(oy + pr.height - hudHeight - 12, midY - hudHeight * 0.5));
        hud.style.display = 'flex';
        hud.style.transform = `translate3d(${Math.round(left)}px, ${Math.round(top)}px, 0)`;
      };

      const syncExtrudePreview = () => {
        const sess = extrudeSessionRef.current;
        extrudePreviewLine.geometry?.dispose();
        extrudePreviewFill.geometry?.dispose();
        if (!sess.active || !sess.mesh || !sess.mesh.parent || sess.triIndices.length === 0) {
          extrudePreviewLine.geometry = new THREE.BufferGeometry();
          extrudePreviewFill.geometry = new THREE.BufferGeometry();
          extrudePreviewLine.visible = false;
          extrudePreviewFill.visible = false;
          updateExtrudeHudPos();
          return;
        }
        const srcGeo: THREE.BufferGeometry =
          (sess.mesh.userData.baseGeometry as THREE.BufferGeometry | undefined) || sess.mesh.geometry;
        if (Math.abs(sess.amount) < 0.0005) {
          extrudePreviewLine.geometry = new THREE.BufferGeometry();
          extrudePreviewFill.geometry = new THREE.BufferGeometry();
          extrudePreviewLine.visible = false;
          extrudePreviewFill.visible = false;
          updateExtrudeHudPos();
          return;
        }
        const res = extrudeGeometryFacesDetailed(srcGeo, sess.triIndices, sess.amount, {
          previewOnly: true,
        });
        res.geometry.dispose();
        const isIn = sess.amount < 0;
        const colorHex = isIn ? 0xf43f5e : 0x10b981;
        extrudePreviewOutlineMat.color.setHex(colorHex);
        extrudePreviewFillMat.color.setHex(colorHex);

        const lineGeo = new THREE.BufferGeometry();
        if (res.outlineSegments.length >= 6) {
          lineGeo.setAttribute(
            'position',
            new THREE.Float32BufferAttribute(res.outlineSegments, 3)
          );
          extrudePreviewLine.visible = true;
        } else {
          extrudePreviewLine.visible = false;
        }
        extrudePreviewLine.geometry = lineGeo;
        sess.mesh.updateWorldMatrix(true, false);
        extrudePreviewLine.matrixAutoUpdate = false;
        extrudePreviewLine.matrix.copy(sess.mesh.matrixWorld);
        extrudePreviewLine.matrixWorldNeedsUpdate = true;

        extrudePreviewFill.geometry = res.previewGeometry;
        extrudePreviewFill.matrixAutoUpdate = false;
        extrudePreviewFill.matrix.copy(sess.mesh.matrixWorld);
        extrudePreviewFill.matrixWorldNeedsUpdate = true;
        extrudePreviewFill.visible = true;
        updateExtrudeHudPos();
      };

      const syncFaceHighlights = () => {
        const sel = selectedFaceRef.current;
        selectedFaceMesh.geometry?.dispose();
        selectedFaceWireMesh.geometry?.dispose();
        if (sel && sel.mesh.parent && sel.triIndices.length > 0) {
          const geo = buildFaceHighlightGeometry(sel.mesh, sel.triIndices);
          const bGeo = buildFaceBoundarySegments(sel.mesh, sel.triIndices);
          if (geo) {
            selectedFaceMesh.geometry = geo;
            selectedFaceMesh.visible = true;
          } else {
            selectedFaceMesh.geometry = new THREE.BufferGeometry();
            selectedFaceMesh.visible = false;
          }
          if (bGeo) {
            selectedFaceWireMesh.geometry = bGeo;
            selectedFaceWireMesh.visible = true;
          } else {
            selectedFaceWireMesh.geometry = new THREE.BufferGeometry();
            selectedFaceWireMesh.visible = false;
          }
        } else {
          selectedFaceMesh.geometry = new THREE.BufferGeometry();
          selectedFaceWireMesh.geometry = new THREE.BufferGeometry();
          selectedFaceMesh.visible = false;
          selectedFaceWireMesh.visible = false;
        }

        const hov = hoverFaceRef.current;
        hoverFaceMesh.geometry?.dispose();
        if (hov && hov.mesh.parent && hov.triIndices.length > 0) {
          const hgeo = buildFaceHighlightGeometry(hov.mesh, hov.triIndices);
          if (hgeo) {
            hoverFaceMesh.geometry = hgeo;
            hoverFaceMesh.visible = true;
          } else {
            hoverFaceMesh.geometry = new THREE.BufferGeometry();
            hoverFaceMesh.visible = false;
          }
        } else {
          hoverFaceMesh.geometry = new THREE.BufferGeometry();
          hoverFaceMesh.visible = false;
        }
      };

      const clearSelectionHelpers = () => {
        while (selectionHelpers.children.length > 0) {
          const helper = selectionHelpers.children[0] as THREE.BoxHelper;
          selectionHelpers.remove(helper);
          helper.geometry?.dispose();
          if (Array.isArray(helper.material)) helper.material.forEach((m) => m.dispose());
          else helper.material?.dispose();
        }
      };

      const syncSelectionHelpers = () => {
        clearSelectionHelpers();
        const eng = engineRef.current;
        if (!eng || !showOutlineRef.current) return;
        const targets = eng.selectedObjs.length > 0 ? eng.selectedObjs : eng.selectedObj ? [eng.selectedObj] : [];
        for (const obj of targets) {
          const box = new THREE.BoxHelper(obj, targets.length > 1 ? 0x38bdf8 : 0x0ea5e9);
          box.raycast = () => {};
          selectionHelpers.add(box);
        }
      };

      const editPointsMat = new THREE.PointsMaterial({
        color: 0xf59e0b,
        size: 0.075,
        sizeAttenuation: true,
        depthTest: false,
      });
      const editSelPointsMat = new THREE.PointsMaterial({
        color: 0xffffff,
        size: 0.115,
        sizeAttenuation: true,
        depthTest: false,
      });
      const editEdgesMat = new THREE.LineBasicMaterial({
        color: 0x34d399,
        transparent: true,
        opacity: 0.65,
        depthTest: false,
      });
      const editSelEdgesMat = new THREE.LineBasicMaterial({
        color: 0xfacc15,
        depthTest: false,
      });

      const edgedFacesMat = new THREE.LineBasicMaterial({
        color: 0x0f172a,
        transparent: true,
        opacity: 0.48,
      });
      const editBorderEdgesMat = new THREE.LineBasicMaterial({
        color: 0xf43f5e,
        depthTest: false,
      });

      const syncEditOverlays = () => {
        while (editOverlayGroup.children.length > 0) {
          const c = editOverlayGroup.children[0] as THREE.Mesh | THREE.Points | THREE.LineSegments;
          editOverlayGroup.remove(c);
          c.geometry?.dispose();
        }
        const eng = engineRef.current;
        if (!eng) return;

        // F4 Edged Faces overlay on solid shaded meshes (3ds Max style)
        if (edgedFacesRef.current) {
          edgedFacesMat.color.setHex(isDarkRef.current ? 0x94a3b8 : 0x0f172a);
          edgedFacesMat.opacity = isDarkRef.current ? 0.55 : 0.42;
          userRoot.traverse((child) => {
            if (child instanceof THREE.Mesh && child.visible && child.geometry) {
              child.updateMatrixWorld(true);
              const eGeo = new THREE.EdgesGeometry(child.geometry, 1);
              const eLines = new THREE.LineSegments(eGeo, edgedFacesMat);
              eLines.applyMatrix4(child.matrixWorld);
              eLines.raycast = () => {};
              eLines.renderOrder = 6;
              editOverlayGroup.add(eLines);

              const polyEdges = child.geometry.userData?.polyEdges as Float32Array | undefined;
              if (polyEdges && polyEdges.length >= 6) {
                const pGeo = new THREE.BufferGeometry();
                pGeo.setAttribute('position', new THREE.BufferAttribute(polyEdges.slice(), 3));
                const pLines = new THREE.LineSegments(pGeo, edgedFacesMat);
                pLines.applyMatrix4(child.matrixWorld);
                pLines.raycast = () => {};
                pLines.renderOrder = 7;
                editOverlayGroup.add(pLines);
              }
            }
          });
        }

        const lvl = selectionLevelRef.current;
        if (lvl !== 'vertex' && lvl !== 'edge' && lvl !== 'border') return;
        const mesh = getFirstEditableMesh(eng.selectedObj);
        if (!mesh || !mesh.geometry) return;
        mesh.updateMatrixWorld(true);

        if (lvl === 'border') {
          const borderEdges = extractBorderEdges(mesh.geometry);
          const bCoords: number[] = [];
          for (const e of borderEdges.slice(0, 2000)) {
            bCoords.push(e.pA.x, e.pA.y, e.pA.z, e.pB.x, e.pB.y, e.pB.z);
          }
          if (bCoords.length > 0) {
            const bGeo = new THREE.BufferGeometry();
            bGeo.setAttribute('position', new THREE.Float32BufferAttribute(bCoords, 3));
            const bLines = new THREE.LineSegments(bGeo, editBorderEdgesMat);
            bLines.applyMatrix4(mesh.matrixWorld);
            bLines.raycast = () => {};
            bLines.renderOrder = 16;
            editOverlayGroup.add(bLines);
          }
          return;
        }

        if (lvl === 'vertex') {
          const verts = extractUniqueVertices(mesh.geometry);
          cachedEditVertsRef.current = { mesh, positions: verts.positions };
          const allGeo = new THREE.BufferGeometry();
          allGeo.setAttribute('position', new THREE.BufferAttribute(verts.positions.slice(0, 6000), 3));
          const pts = new THREE.Points(allGeo, editPointsMat);
          pts.applyMatrix4(mesh.matrixWorld);
          pts.raycast = () => {};
          pts.renderOrder = 15;
          editOverlayGroup.add(pts);

          if (selectedVertexIndicesRef.current.length > 0) {
            const selCoords: number[] = [];
            for (const vi of selectedVertexIndicesRef.current) {
              if (vi * 3 + 2 < verts.positions.length) {
                selCoords.push(verts.positions[vi * 3], verts.positions[vi * 3 + 1], verts.positions[vi * 3 + 2]);
              }
            }
            if (selCoords.length > 0) {
              const sGeo = new THREE.BufferGeometry();
              sGeo.setAttribute('position', new THREE.Float32BufferAttribute(selCoords, 3));
              const sPts = new THREE.Points(sGeo, editSelPointsMat);
              sPts.applyMatrix4(mesh.matrixWorld);
              sPts.raycast = () => {};
              sPts.renderOrder = 16;
              editOverlayGroup.add(sPts);
            }
          }
        } else if (lvl === 'edge') {
          const edges = extractUniqueEdges(mesh.geometry, 8);
          cachedEditEdgesRef.current = { mesh, edges };
          const segCoords: number[] = [];
          const capped = edges.slice(0, 1200);
          for (const e of capped) {
            segCoords.push(e.pA.x, e.pA.y, e.pA.z, e.pB.x, e.pB.y, e.pB.z);
          }
          if (segCoords.length > 0) {
            const eGeo = new THREE.BufferGeometry();
            eGeo.setAttribute('position', new THREE.Float32BufferAttribute(segCoords, 3));
            const lines = new THREE.LineSegments(eGeo, editEdgesMat);
            lines.applyMatrix4(mesh.matrixWorld);
            lines.raycast = () => {};
            lines.renderOrder = 14;
            editOverlayGroup.add(lines);
          }
          if (selectedEdgeIndicesRef.current.length > 0) {
            const sCoords: number[] = [];
            for (const ei of selectedEdgeIndicesRef.current) {
              const e = edges[ei];
              if (e) sCoords.push(e.pA.x, e.pA.y, e.pA.z, e.pB.x, e.pB.y, e.pB.z);
            }
            if (sCoords.length > 0) {
              const seGeo = new THREE.BufferGeometry();
              seGeo.setAttribute('position', new THREE.Float32BufferAttribute(sCoords, 3));
              const sLines = new THREE.LineSegments(seGeo, editSelEdgesMat);
              sLines.applyMatrix4(mesh.matrixWorld);
              sLines.raycast = () => {};
              sLines.renderOrder = 15;
              editOverlayGroup.add(sLines);
            }
          }
        }
      };

      // Coalesced On-Demand Renderer with Software WebGL pacing
      let frameId = 0;
      let renderBusy = false;
      let renderDirty = false;
      let cameraAnimating = false;
      let lastAnimTime = performance.now();

      const afterDraw = (cb: () => void) => {
        const gl = renderer.getContext() as WebGL2RenderingContext;
        if (!gl || typeof gl.fenceSync !== 'function') {
          frameId = window.setTimeout(cb, 80);
          return;
        }
        const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl.flush();
        const poll = () => {
          const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
          if (state === gl.UNSIGNALED) {
            frameId = window.setTimeout(poll, 5);
          } else {
            if (sync) gl.deleteSync(sync);
            frameId = window.setTimeout(cb, 80);
          }
        };
        frameId = window.setTimeout(poll, 5);
      };

      // Pre-allocated secondary cameras & visual-style override materials for multi-viewport scissor pass
      const secondaryPerspCam = new THREE.PerspectiveCamera(42, 1, 0.08, 120);
      const secondaryOrthoCam = new THREE.OrthographicCamera(-2.3, 2.3, 2.3, -2.3, -80, 120);
      const styleEdgeGroup = new THREE.Group();
      scene.add(styleEdgeGroup);
      const edgeGeoCache = new WeakMap<
        THREE.BufferGeometry,
        { edges: THREE.BufferGeometry; polyLen: number; polyGeo: THREE.BufferGeometry | null }
      >();
      const solidMatCache = new Map<string, THREE.MeshLambertMaterial>();
      const conceptualMatCache = new Map<string, THREE.MeshStandardMaterial>();
      const wireMatDark = new THREE.MeshBasicMaterial({ color: 0x7dd3fc, wireframe: true });
      const wireMatLight = new THREE.MeshBasicMaterial({ color: 0x1e3a5f, wireframe: true });
      const sketchMatLight = new THREE.MeshLambertMaterial({
        color: 0xf8fafc,
        polygonOffset: true,
        polygonOffsetFactor: 1,
        polygonOffsetUnits: 1,
      });
      const sketchMatDark = new THREE.MeshLambertMaterial({
        color: 0x202736,
        polygonOffset: true,
        polygonOffsetFactor: 1,
        polygonOffsetUnits: 1,
      });
      const sketchEdgeMatDark = new THREE.LineBasicMaterial({
        color: 0x0f172a,
        transparent: true,
        opacity: 0.88,
      });
      const sketchEdgeMatLight = new THREE.LineBasicMaterial({
        color: 0xe2e8f0,
        transparent: true,
        opacity: 0.85,
      });
      const conceptualEdgeMatDark = new THREE.LineBasicMaterial({
        color: 0x0f172a,
        transparent: true,
        opacity: 0.36,
      });
      const conceptualEdgeMatLight = new THREE.LineBasicMaterial({
        color: 0x94a3b8,
        transparent: true,
        opacity: 0.42,
      });
      const savedMeshMats: Array<[THREE.Mesh, THREE.Material | THREE.Material[]]> = [];

      const getMeshTintHex = (mesh: THREE.Mesh): string => {
        const raw = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
        const col = (raw as { color?: THREE.Color } | undefined)?.color;
        if (col && typeof col.getHexString === 'function') {
          return col.getHexString();
        }
        return 'cbd5e1';
      };

      const getCachedEdgesForGeo = (geo: THREE.BufferGeometry) => {
        const polyEdges = geo.userData?.polyEdges as Float32Array | undefined;
        const polyLen = polyEdges ? polyEdges.length : 0;
        let entry = edgeGeoCache.get(geo);
        if (!entry) {
          entry = {
            edges: new THREE.EdgesGeometry(geo, 22),
            polyLen,
            polyGeo: null,
          };
          if (polyEdges && polyLen >= 6) {
            const pGeo = new THREE.BufferGeometry();
            pGeo.setAttribute('position', new THREE.BufferAttribute(polyEdges.slice(), 3));
            entry.polyGeo = pGeo;
          }
          edgeGeoCache.set(geo, entry);
        } else if (entry.polyLen !== polyLen) {
          entry.polyGeo?.dispose();
          entry.polyLen = polyLen;
          if (polyEdges && polyLen >= 6) {
            const pGeo = new THREE.BufferGeometry();
            pGeo.setAttribute('position', new THREE.BufferAttribute(polyEdges.slice(), 3));
            entry.polyGeo = pGeo;
          } else {
            entry.polyGeo = null;
          }
        }
        return entry;
      };

      const applyPaneVisualStyle = (style: ViewportVisualStyle): (() => void) => {
        if (style === 'realistic') {
          return () => {};
        }
        const dark = isDarkRef.current;
        const prevBg = scene.background;
        const prevFog = scene.fog;
        const prevShadowVis = shadowFloor.visible;
        const prevContactVis = contactPlane.visible;
        savedMeshMats.length = 0;

        if (style === 'sketch') {
          scene.background = new THREE.Color(dark ? 0x161c26 : 0xf8fafc);
          scene.fog = null;
          shadowFloor.visible = false;
          contactPlane.visible = false;
        } else if (style === 'wireframe') {
          shadowFloor.visible = false;
          contactPlane.visible = false;
        } else if (style === 'conceptual') {
          shadowFloor.visible = true;
          contactPlane.visible = true;
        }

        const edgeMat =
          style === 'sketch'
            ? dark
              ? sketchEdgeMatLight
              : sketchEdgeMatDark
            : dark
              ? conceptualEdgeMatLight
              : conceptualEdgeMatDark;

        userRoot.traverse((child) => {
          if (!(child instanceof THREE.Mesh) || !child.visible || !child.geometry) return;
          savedMeshMats.push([child, child.material]);

          if (style === 'wireframe') {
            child.material = dark ? wireMatDark : wireMatLight;
          } else if (style === 'sketch') {
            child.material = dark ? sketchMatDark : sketchMatLight;
          } else if (style === 'solid') {
            const hex = getMeshTintHex(child);
            let mat = solidMatCache.get(hex);
            if (!mat) {
              mat = new THREE.MeshLambertMaterial({ color: `#${hex}` });
              solidMatCache.set(hex, mat);
            }
            child.material = mat;
          } else if (style === 'conceptual') {
            const hex = getMeshTintHex(child);
            let mat = conceptualMatCache.get(hex);
            if (!mat) {
              mat = new THREE.MeshStandardMaterial({
                color: `#${hex}`,
                roughness: 0.62,
                metalness: 0.08,
                polygonOffset: true,
                polygonOffsetFactor: 1,
                polygonOffsetUnits: 1,
              });
              conceptualMatCache.set(hex, mat);
            }
            child.material = mat;
          }

          if (style === 'sketch' || style === 'conceptual') {
            child.updateMatrixWorld(true);
            const cached = getCachedEdgesForGeo(child.geometry);
            const lines = new THREE.LineSegments(cached.edges, edgeMat);
            lines.matrixAutoUpdate = false;
            lines.matrix.copy(child.matrixWorld);
            lines.matrixWorldNeedsUpdate = true;
            lines.raycast = () => {};
            styleEdgeGroup.add(lines);
            if (cached.polyGeo) {
              const pLines = new THREE.LineSegments(cached.polyGeo, edgeMat);
              pLines.matrixAutoUpdate = false;
              pLines.matrix.copy(child.matrixWorld);
              pLines.matrixWorldNeedsUpdate = true;
              pLines.raycast = () => {};
              styleEdgeGroup.add(pLines);
            }
          }
        });

        return () => {
          for (let i = 0; i < savedMeshMats.length; i++) {
            const [m, orig] = savedMeshMats[i];
            m.material = orig;
          }
          savedMeshMats.length = 0;
          while (styleEdgeGroup.children.length > 0) {
            styleEdgeGroup.remove(styleEdgeGroup.children[0]);
          }
          scene.background = prevBg;
          scene.fog = prevFog;
          shadowFloor.visible = prevShadowVis;
          contactPlane.visible = prevContactVis;
        };
      };

      const requestRender = () => {
        if (renderBusy) {
          renderDirty = true;
          return;
        }
        renderBusy = true;
        frameId = requestAnimationFrame(() => {
          renderDirty = false;
          const now = performance.now();
          const dt = Math.min(0.05, (now - lastAnimTime) / 1000);
          lastAnimTime = now;

          const activeCam = engineRef.current ? engineRef.current.camera : perspCamera;
          if (cameraAnimating) {
            activeCam.position.x = THREE.MathUtils.damp(activeCam.position.x, _camPosGoal.x, 8, dt);
            activeCam.position.y = THREE.MathUtils.damp(activeCam.position.y, _camPosGoal.y, 8, dt);
            activeCam.position.z = THREE.MathUtils.damp(activeCam.position.z, _camPosGoal.z, 8, dt);
            orbit.target.x = THREE.MathUtils.damp(orbit.target.x, _camTargetGoal.x, 8, dt);
            orbit.target.y = THREE.MathUtils.damp(orbit.target.y, _camTargetGoal.y, 8, dt);
            orbit.target.z = THREE.MathUtils.damp(orbit.target.z, _camTargetGoal.z, 8, dt);

            const posDist = activeCam.position.distanceTo(_camPosGoal);
            const tgtDist = orbit.target.distanceTo(_camTargetGoal);
            if (posDist < 0.01 && tgtDist < 0.01) {
              activeCam.position.copy(_camPosGoal);
              orbit.target.copy(_camTargetGoal);
              cameraAnimating = false;
            } else {
              renderDirty = true;
            }
          }

          orbit.update();

          const layout = viewportLayoutRef.current;
          const activeId = activePaneIdRef.current;
          const rects = getPaneRects(layout, activeId);
          const activePaneCfg =
            viewportPanesRef.current[activeId] || viewportPanesRef.current[0];

          const useDof =
            layout === 'single' &&
            activePaneCfg.style === 'realistic' &&
            !isSoftwareGl &&
            cameraSettingsRef.current.dofEnabled &&
            activeCam === perspCamera &&
            composer &&
            bokehPass;

          const cw = Math.max(1, container.clientWidth || renderer.domElement.clientWidth || 1);
          const ch = Math.max(1, container.clientHeight || renderer.domElement.clientHeight || 1);

          if (useDof && composer && bokehPass) {
            renderer.setScissorTest(false);
            renderer.setViewport(0, 0, cw, ch);
            bokehPass.enabled = true;
            composer.render();
          } else {
            if (bokehPass) bokehPass.enabled = false;
            const prevHelperVis = transformHelper.visible;
            renderer.setScissorTest(true);

            for (const r of rects) {
              const vx = Math.floor(r.x * cw);
              const vw = Math.max(1, Math.ceil((r.x + r.w) * cw) - vx);
              const topPx = Math.floor(r.y * ch);
              const vh = Math.max(1, Math.ceil((r.y + r.h) * ch) - topPx);
              const vy = ch - topPx - vh;
              const paneAspect = vw / vh;
              const paneCfg = viewportPanesRef.current[r.id] || activePaneCfg;

              renderer.setViewport(vx, vy, vw, vh);
              renderer.setScissor(vx, vy, vw, vh);

              if (r.id === activeId) {
                if (activeCam === perspCamera) {
                  if (Math.abs(perspCamera.aspect - paneAspect) > 1e-4) {
                    perspCamera.aspect = paneAspect;
                    perspCamera.updateProjectionMatrix();
                  }
                } else {
                  const halfH = Math.max(0.25, (orthoCamera.top - orthoCamera.bottom) / 2);
                  const expectedW = halfH * paneAspect;
                  if (Math.abs(orthoCamera.right - expectedW) > 1e-4) {
                    orthoCamera.left = -expectedW;
                    orthoCamera.right = expectedW;
                    orthoCamera.updateProjectionMatrix();
                  }
                }
                transformHelper.visible = prevHelperVis;
                const restore = applyPaneVisualStyle(paneCfg.style);
                renderer.render(scene, activeCam);
                restore();
              } else {
                const isPerspPane = paneCfg.view === 'persp';
                let secCam: THREE.Camera;
                if (isPerspPane) {
                  secondaryPerspCam.fov = perspCamera.fov;
                  secondaryPerspCam.aspect = paneAspect;
                  secondaryPerspCam.position.set(...paneCfg.position);
                  secondaryPerspCam.up.set(0, 1, 0);
                  secondaryPerspCam.lookAt(...paneCfg.target);
                  secondaryPerspCam.updateProjectionMatrix();
                  secCam = secondaryPerspCam;
                } else {
                  const halfH = Math.max(0.25, paneCfg.orthoHalfH || 2.3);
                  secondaryOrthoCam.left = -halfH * paneAspect;
                  secondaryOrthoCam.right = halfH * paneAspect;
                  secondaryOrthoCam.top = halfH;
                  secondaryOrthoCam.bottom = -halfH;
                  secondaryOrthoCam.zoom = Math.max(0.05, paneCfg.zoom || 1);
                  secondaryOrthoCam.position.set(...paneCfg.position);
                  secondaryOrthoCam.up.set(0, 1, 0);
                  secondaryOrthoCam.lookAt(...paneCfg.target);
                  secondaryOrthoCam.updateProjectionMatrix();
                  secCam = secondaryOrthoCam;
                }
                transformHelper.visible = false;
                const restore = applyPaneVisualStyle(paneCfg.style);
                renderer.render(scene, secCam);
                restore();
              }
            }

            transformHelper.visible = prevHelperVis;
            renderer.setScissorTest(false);
            renderer.setViewport(0, 0, cw, ch);
          }

          const done = () => {
            renderBusy = false;
            if (renderDirty) requestRender();
          };
          if (isSoftwareGl) afterDraw(done);
          else done();
        });
      };

      const animateCameraTo = (pos: THREE.Vector3, target: THREE.Vector3) => {
        const activeCam = engineRef.current ? engineRef.current.camera : perspCamera;
        _camPosGoal.copy(pos);
        _camTargetGoal.copy(target);
        if (isSoftwareGl) {
          activeCam.position.copy(pos);
          orbit.target.copy(target);
          cameraAnimating = false;
        } else {
          lastAnimTime = performance.now();
          cameraAnimating = true;
        }
        requestRender();
      };

      const maxAnisotropy = renderer.capabilities.getMaxAnisotropy();
      engineRef.current = {
        scene,
        camera: perspCamera,
        perspCamera,
        orthoCamera,
        renderer,
        orbit,
        transform,
        userRoot,
        selectionHelpers,
        faceHighlightGroup,
        editOverlayGroup,
        cursor3DGroup,
        lightsGroup,
        dynamicLights: [],
        keyLight,
        rimLight,
        hemiLight,
        shadowFloor,
        shadowFloorMat,
        grid,
        axes,
        contactShadowMat,
        contactPlane,
        currentEnvTex: envTex,
        currentRawEnvTex: null,
        composer,
        bokehPass,
        isSoftwareGl,
        maxAnisotropy,
        requestRender,
        animateCameraTo,
        selectedObj: null,
        selectedObjs: [],
        syncSelectionHelpers,
        syncFaceHighlights,
        syncEditOverlays,
        syncInsetPreview,
        updateInsetHudPos,
        syncExtrudePreview,
        updateExtrudeHudPos,
        objectCounter: 0,
      };

      // Pre-warm shaders when hardware GPU is active
      if (!isSoftwareGl) {
        renderer.compile(scene, perspCamera);
      }

      // Starter 3D scene: Precision Cube + Sculpted Gear Assembly showcase
      const starterCubeGeo = createBaseGeometryForPrimitive('cube');
      const starterCubeMatCfg = { ...MATERIAL_PRESETS.satin_plastic.config };
      const starterCube = new THREE.Mesh(
        starterCubeGeo.clone(),
        buildPhysicalMaterialFromConfig(starterCubeMatCfg, isSoftwareGl, maxAnisotropy)
      );
      starterCube.castShadow = true;
      starterCube.receiveShadow = true;
      starterCube.name = 'Cube 1';
      starterCube.userData.studioId = 'obj3d_starter_cube';
      starterCube.userData.kind = 'cube';
      starterCube.userData.baseGeometry = starterCubeGeo;
      starterCube.userData.modifiers = [];
      starterCube.userData.materialConfig = starterCubeMatCfg;
      starterCube.position.set(-1.1, 0, 0);
      placeObjectOnGround(starterCube);

      const starterGear = buildCompositeAssemblyGroup('gear_assembly', (role) => {
        const cfg =
          role === 'primary'
            ? { ...MATERIAL_PRESETS.gold_24k.config }
            : role === 'secondary'
            ? { ...MATERIAL_PRESETS.matte_clay.config, color: '#334155' }
            : { ...MATERIAL_PRESETS.brushed_aluminum.config };
        return buildPhysicalMaterialFromConfig(cfg, isSoftwareGl, maxAnisotropy);
      });
      starterGear.traverse((child) => {
        if (child instanceof THREE.Mesh && child.geometry) {
          child.userData.baseGeometry = child.geometry.clone();
        }
      });
      starterGear.name = 'Gear Assembly 1';
      starterGear.userData.studioId = 'obj3d_starter_gear';
      starterGear.userData.kind = 'gear_assembly';
      starterGear.userData.modifiers = [];
      starterGear.userData.materialConfig = { ...MATERIAL_PRESETS.gold_24k.config };
      starterGear.position.set(1.15, 0, 0);
      placeObjectOnGround(starterGear);

      userRoot.add(starterCube, starterGear);
      engineRef.current.objectCounter = 2;
      engineRef.current.selectedObj = starterCube;
      engineRef.current.selectedObjs = [starterCube];
      transform.attach(starterCube);
      syncSelectionHelpers();
      syncSceneSummary();

      // Orbit & Transform events
      const handleOrbitChange = () => {
        const curPane = viewportPanesRef.current[activePaneIdRef.current];
        const eng = engineRef.current;
        if (curPane && eng) {
          const cam = eng.camera;
          curPane.position = [cam.position.x, cam.position.y, cam.position.z];
          curPane.target = [orbit.target.x, orbit.target.y, orbit.target.z];
          if (cam === orthoCamera) {
            curPane.zoom = orthoCamera.zoom;
            curPane.orthoHalfH = Math.max(0.25, (orthoCamera.top - orthoCamera.bottom) / 2);
          }
        }
        updateInsetHudPos();
        updateExtrudeHudPos();
        requestRender();
      };
      const handleOrbitStart = () => {
        cameraAnimating = false;
        setActiveViewSynced('custom');
      };
      orbit.addEventListener('change', handleOrbitChange);
      orbit.addEventListener('start', handleOrbitStart);

      let isDraggingGizmo = false;
      const handleDraggingChanged = (event: any) => {
        isDraggingGizmo = Boolean(event.value);
        orbit.enabled = !isDraggingGizmo;
        const eng = engineRef.current;
        if (isDraggingGizmo && eng?.selectedObj) {
          _dragPrevPos.copy(eng.selectedObj.position);
        }
      };
      const handleTransformChange = () => {
        const eng = engineRef.current;
        if (eng && eng.selectedObjs.length > 1) {
          for (const h of selectionHelpers.children) {
            (h as THREE.BoxHelper).update();
          }
        }
        if (selectedFaceRef.current) {
          syncFaceHighlights();
        }
        requestRender();
      };
      const handleObjectChange = () => {
        const eng = engineRef.current;
        if (isDraggingGizmo && eng?.selectedObj && eng.selectedObjs.length > 1 && transform.getMode() === 'translate') {
          _dragDeltaPos.copy(eng.selectedObj.position).sub(_dragPrevPos);
          if (_dragDeltaPos.lengthSq() > 0) {
            for (const other of eng.selectedObjs) {
              if (other !== eng.selectedObj) {
                other.position.add(_dragDeltaPos);
              }
            }
            _dragPrevPos.copy(eng.selectedObj.position);
            for (const h of selectionHelpers.children) {
              (h as THREE.BoxHelper).update();
            }
          }
        }
        syncSceneSummary();
      };
      transform.addEventListener('dragging-changed', handleDraggingChanged);
      transform.addEventListener('change', handleTransformChange);
      transform.addEventListener('objectChange', handleObjectChange);

      // Capture-phase mouse routing so:
      //  - Middle-click (scroll button) drag = Orbit Rotate (Shift+Middle = Pan)
      //  - Alt + Left-click drag = Orbit Rotate fallback (laptop/trackpad friendly)
      //  - Left-click / drag = Single Select or Window (blue solid) / Crossing (green dashed) Box Select
      const raycaster = new THREE.Raycaster();
      const pointerNdc = new THREE.Vector2();
      let boxCandidate = false;
      let boxActive = false;
      let boxStartX = 0;
      let boxStartY = 0;
      let boxCurX = 0;
      let boxCurY = 0;
      let boxShift = false;
      let altOrbitActive = false;

      const updateMarqueeVisual = (show: boolean, x0 = 0, y0 = 0, x1 = 0, y1 = 0) => {
        const el = marqueeRef.current;
        if (!el) return;
        if (!show) {
          el.style.display = 'none';
          return;
        }
        const rect = renderer.domElement.getBoundingClientRect();
        const left = Math.min(x0, x1) - rect.left;
        const top = Math.min(y0, y1) - rect.top;
        const width = Math.abs(x1 - x0);
        const height = Math.abs(y1 - y0);
        const isCrossing = x1 < x0;
        el.style.display = 'block';
        el.style.left = `${left}px`;
        el.style.top = `${top}px`;
        el.style.width = `${width}px`;
        el.style.height = `${height}px`;
        el.style.borderStyle = isCrossing ? 'dashed' : 'solid';
        el.style.borderColor = isCrossing ? '#22c55e' : '#38bdf8';
        el.style.backgroundColor = isCrossing
          ? 'rgba(34, 197, 94, 0.16)'
          : 'rgba(14, 165, 233, 0.16)';
      };

      const onPointerDownCapture = (e: PointerEvent) => {
        if (viewportLayoutRef.current !== 'single') {
          const cRect = renderer.domElement.getBoundingClientRect();
          const nx = (e.clientX - cRect.left) / Math.max(1, cRect.width);
          const ny = (e.clientY - cRect.top) / Math.max(1, cRect.height);
          const rects = getPaneRects(viewportLayoutRef.current, activePaneIdRef.current);
          const hit = rects.find((r) => nx >= r.x && nx < r.x + r.w && ny >= r.y && ny < r.y + r.h);
          if (hit && hit.id !== activePaneIdRef.current) {
            switchActivePaneRef.current?.(hit.id);
          }
        }
        if (e.button === 1) {
          // Scroll-wheel button: Middle-drag = Rotate, Shift+Middle-drag = Pan
          e.preventDefault();
          orbit.mouseButtons.MIDDLE = e.shiftKey ? THREE.MOUSE.PAN : THREE.MOUSE.ROTATE;
          orbit.mouseButtons.LEFT = null as unknown as THREE.MOUSE;
          altOrbitActive = false;
          boxCandidate = false;
          return;
        }
        if (e.button === 2 && e.shiftKey) {
          // Shift+Right-click places the 3D Cursor at raycasted surface or ground plane
          const pr = getActivePaneRectCss();
          pointerNdc.x = ((e.clientX - pr.left) / pr.width) * 2 - 1;
          pointerNdc.y = -((e.clientY - pr.top) / pr.height) * 2 + 1;
          const eng = engineRef.current;
          if (eng) {
            raycaster.setFromCamera(pointerNdc, eng.camera);
            const hits = raycaster.intersectObjects(userRoot.children, true);
            if (hits.length > 0) {
              cursorPosRef.current.copy(hits[0].point);
            } else {
              const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
              const hitPt = new THREE.Vector3();
              if (raycaster.ray.intersectPlane(plane, hitPt)) {
                cursorPosRef.current.copy(hitPt);
              }
            }
            eng.cursor3DGroup.position.copy(cursorPosRef.current);
            eng.cursor3DGroup.visible = true;
            setCursorPos([
              Number(cursorPosRef.current.x.toFixed(2)),
              Number(cursorPosRef.current.y.toFixed(2)),
              Number(cursorPosRef.current.z.toFixed(2)),
            ]);
            requestRender();
            onToastRef.current?.('Moved 3D Cursor');
          }
          return;
        }
        if (e.button === 2 && !e.shiftKey && activeDrawShapeRef.current) {
          e.preventDefault();
          const prev = drawPreviewRef.current;
          if (prev) {
            prev.mesh.parent?.remove(prev.mesh);
            prev.mesh.geometry?.dispose();
            const bg = prev.mesh.userData.baseGeometry as THREE.BufferGeometry | undefined;
            if (bg && bg !== prev.mesh.geometry) bg.dispose();
            drawPreviewRef.current = null;
          }
          setActiveDrawShape(null);
          onToastRef.current?.('Draw mode cancelled');
          return;
        }
        if (e.button === 0 && panModeRef.current) {
          orbit.mouseButtons.LEFT = THREE.MOUSE.PAN;
          altOrbitActive = true;
          boxCandidate = false;
          return;
        }
        if (e.button === 0 && e.altKey) {
          orbit.mouseButtons.LEFT = THREE.MOUSE.ROTATE;
          altOrbitActive = true;
          boxCandidate = false;
          return;
        }
        orbit.mouseButtons.LEFT = null as unknown as THREE.MOUSE;
        altOrbitActive = false;
      };

      const groundDrawPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
      const raycastGroundPt = (clientX: number, clientY: number): THREE.Vector3 | null => {
        const eng = engineRef.current;
        if (!eng) return null;
        const pr = getActivePaneRectCss();
        pointerNdc.x = ((clientX - pr.left) / pr.width) * 2 - 1;
        pointerNdc.y = -((clientY - pr.top) / pr.height) * 2 + 1;
        raycaster.setFromCamera(pointerNdc, eng.camera);
        const hitPt = new THREE.Vector3();
        return raycaster.ray.intersectPlane(groundDrawPlane, hitPt) ? hitPt : null;
      };

      const onPointerDown = (e: PointerEvent) => {
        if (e.button !== 0 || e.altKey || panModeRef.current) return;
        const drawKind = activeDrawShapeRef.current;
        if (drawKind) {
          const hitPt = raycastGroundPt(e.clientX, e.clientY);
          if (!hitPt) return;
          pushUndoRef.current?.();
          const mesh = createDrawMeshRef.current?.(drawKind, hitPt);
          if (!mesh) return;
          drawPreviewRef.current = {
            active: true,
            kind: drawKind,
            startPt: hitPt.clone(),
            mesh,
            lastRebuildMs: performance.now(),
            dragged: false,
          };
          boxCandidate = false;
          boxActive = false;
          return;
        }
        if (insetSessionRef.current.active && !e.shiftKey) {
          const sess = insetSessionRef.current;
          if (sess.mesh && sess.rootObj && sess.triIndices.length > 0) {
            // Check if clicking on the mesh/face or empty viewport — drag smoothly adjusts inside/outside offset!
            const eng = engineRef.current;
            let fcX = 0;
            let fcY = 0;
            let hasCenter = false;
            let startDist = 0;
            if (eng) {
              const pr = getActivePaneRectCss();
              const g = buildFaceHighlightGeometry(sess.mesh, sess.triIndices);
              if (g) {
                g.computeBoundingBox();
                if (g.boundingBox) {
                  const ctr = new THREE.Vector3();
                  g.boundingBox.getCenter(ctr);
                  ctr.project(eng.camera);
                  fcX = pr.left + (ctr.x * 0.5 + 0.5) * pr.width;
                  fcY = pr.top + (-ctr.y * 0.5 + 0.5) * pr.height;
                  hasCenter = true;
                  startDist = Math.hypot(e.clientX - fcX, e.clientY - fcY);
                }
                g.dispose();
              }
            }
            insetDragRef.current = {
              active: true,
              startX: e.clientX,
              startY: e.clientY,
              startAmount: sess.amount,
              faceCenterScreenX: fcX,
              faceCenterScreenY: fcY,
              startDistToCenter: startDist,
              hasCenter,
            };
            orbit.enabled = false;
            boxCandidate = false;
            boxActive = false;
            return;
          }
        }
        if (extrudeSessionRef.current.active && !e.shiftKey) {
          const sess = extrudeSessionRef.current;
          if (sess.mesh && sess.rootObj && sess.triIndices.length > 0) {
            const eng = engineRef.current;
            let dirX = 0;
            let dirY = -1;
            let metersPerPx = 0.006;
            if (eng) {
              const srcGeo: THREE.BufferGeometry =
                (sess.mesh.userData.baseGeometry as THREE.BufferGeometry | undefined) || sess.mesh.geometry;
              const info = extrudeGeometryFacesDetailed(srcGeo, sess.triIndices, 0, {
                previewOnly: true,
              });
              info.geometry.dispose();
              info.previewGeometry.dispose();
              sess.mesh.updateWorldMatrix(true, false);
              const p0 = info.faceCenter.clone().applyMatrix4(sess.mesh.matrixWorld);
              const p1 = info.faceCenter
                .clone()
                .add(info.avgNormal)
                .applyMatrix4(sess.mesh.matrixWorld);
              const pr = getActivePaneRectCss();
              p0.project(eng.camera);
              p1.project(eng.camera);
              const s0x = (p0.x * 0.5 + 0.5) * pr.width;
              const s0y = (-p0.y * 0.5 + 0.5) * pr.height;
              const s1x = (p1.x * 0.5 + 0.5) * pr.width;
              const s1y = (-p1.y * 0.5 + 0.5) * pr.height;
              const vx = s1x - s0x;
              const vy = s1y - s0y;
              const vlen = Math.hypot(vx, vy);
              if (vlen > 6) {
                dirX = vx / vlen;
                dirY = vy / vlen;
                metersPerPx = Math.max(0.001, Math.min(0.04, 1 / vlen));
              }
            }
            extrudeDragRef.current = {
              active: true,
              dragged: false,
              startX: e.clientX,
              startY: e.clientY,
              startAmount: sess.amount,
              dirX,
              dirY,
              metersPerPx,
            };
            orbit.enabled = false;
            boxCandidate = false;
            boxActive = false;
            return;
          }
        }
        if (isDraggingGizmo || (transform as any).axis !== null) return;
        boxCandidate = true;
        boxActive = false;
        boxStartX = e.clientX;
        boxStartY = e.clientY;
        boxCurX = e.clientX;
        boxCurY = e.clientY;
        boxShift = e.shiftKey;
      };

      let lastHoverRaycast = 0;

      const unitFactorMap: Record<SceneUnitId, { factor: number; label: string; dec: number }> = {
        mm: { factor: 1000, label: 'mm', dec: 0 },
        cm: { factor: 100, label: 'cm', dec: 1 },
        m: { factor: 1, label: 'm', dec: 2 },
        in: { factor: 39.37, label: 'in', dec: 1 },
        ft: { factor: 3.281, label: 'ft', dec: 2 },
      };

      const updateDrawCursorBadge = (
        clientX: number,
        clientY: number,
        kind: ConvertibleShapeKind | null,
        sizeText?: string
      ) => {
        const badge = drawCursorBadgeRef.current;
        if (!badge) return;
        if (!kind) {
          badge.style.display = 'none';
          return;
        }
        const rect = renderer.domElement.getBoundingClientRect();
        const inside =
          clientX >= rect.left &&
          clientX <= rect.right &&
          clientY >= rect.top &&
          clientY <= rect.bottom;
        if (!inside) {
          badge.style.display = 'none';
          return;
        }
        const lx = Math.min(rect.width - 140, Math.max(8, clientX - rect.left + 16));
        const ly = Math.min(rect.height - 28, Math.max(8, clientY - rect.top + 16));
        badge.style.display = 'flex';
        badge.style.transform = `translate3d(${lx}px, ${ly}px, 0)`;
        if (drawCursorTextRef.current) {
          if (sizeText) {
            drawCursorTextRef.current.textContent = sizeText;
          } else {
            const entry = CONVERTIBLE_SHAPE_CATALOG.find((c) => c.kind === kind);
            drawCursorTextRef.current.textContent =
              kind === 'text'
                ? 'Click to place Text'
                : `Draw ${entry?.shortLabel || kind}`;
          }
        }
      };

      const onPointerMoveWindow = (e: PointerEvent) => {
        // Live interactive Inset offset dragging (closer to center = +inside, farther outward = -outside!)
        if (insetDragRef.current.active && insetSessionRef.current.active) {
          const d = insetDragRef.current;
          let deltaMeters = 0;
          if (d.hasCenter) {
            const curDist = Math.hypot(e.clientX - d.faceCenterScreenX, e.clientY - d.faceCenterScreenY);
            // Moving inward toward face center increases positive inset; outward creates negative offset
            deltaMeters = (d.startDistToCenter - curDist) * 0.0045;
          } else {
            deltaMeters = (e.clientX - d.startX) * 0.0045;
          }
          const nextAmt = Math.max(-2.5, Math.min(2.5, Number((d.startAmount + deltaMeters).toFixed(3))));
          insetSessionRef.current.amount = nextAmt;
          lastInsetOptsRef.current = {
            ...lastInsetOptsRef.current,
            amount: nextAmt,
          };
          syncInsetPreview();
          setActiveInset((prev) => (prev ? { ...prev, amount: nextAmt } : null));
          requestRender();
          return;
        }
        // Live interactive Face Extrude dragging along projected world-space face normal
        if (extrudeDragRef.current.active && extrudeSessionRef.current.active) {
          const d = extrudeDragRef.current;
          const dx = e.clientX - d.startX;
          const dy = e.clientY - d.startY;
          if (!d.dragged && Math.hypot(dx, dy) < 4) {
            return;
          }
          d.dragged = true;
          const projPx = dx * d.dirX + dy * d.dirY;
          const nextAmt = Math.max(
            -3.0,
            Math.min(3.0, Number((d.startAmount + projPx * d.metersPerPx).toFixed(3)))
          );
          extrudeSessionRef.current.amount = nextAmt;
          lastExtrudeDistRef.current = nextAmt;
          syncExtrudePreview();
          setActiveExtrude((prev) => (prev ? { ...prev, amount: nextAmt } : null));
          requestRender();
          return;
        }
        // Live interactive 2D shape drawing on the viewport ground plane
        const drawPreview = drawPreviewRef.current;
        if (drawPreview && drawPreview.active) {
          const hitPt = raycastGroundPt(e.clientX, e.clientY);
          if (hitPt) {
            const dx = hitPt.x - drawPreview.startPt.x;
            const dz = hitPt.z - drawPreview.startPt.z;
            const dist = Math.hypot(dx, dz);
            if (dist > 0.08) {
              drawPreview.dragged = true;
            }
            const u = unitFactorMap[sceneUnitRef.current] || unitFactorMap.m;
            let readout = '';
            if (drawPreview.kind === 'rectangle' || drawPreview.kind === 'ellipse') {
              readout = `${(Math.abs(dx) * u.factor).toFixed(u.dec)} × ${(Math.abs(dz) * u.factor).toFixed(u.dec)} ${u.label}`;
            } else if (drawPreview.kind === 'line' || drawPreview.kind === 'arrow') {
              readout = `L: ${(dist * u.factor).toFixed(u.dec)} ${u.label}`;
            } else if (drawPreview.kind === 'text') {
              readout = `Size: ${(Math.max(0.25, dist * 0.65) * u.factor).toFixed(u.dec)} ${u.label}`;
            } else {
              readout = `R: ${(dist * u.factor).toFixed(u.dec)} ${u.label}`;
            }
            updateDrawCursorBadge(e.clientX, e.clientY, drawPreview.kind, readout);
            const now = performance.now();
            if (now - drawPreview.lastRebuildMs >= 16) {
              drawPreview.lastRebuildMs = now;
              updateDrawMeshRef.current?.(
                drawPreview.mesh,
                drawPreview.kind,
                drawPreview.startPt,
                hitPt,
                false
              );
            }
          }
          return;
        }

        // Update floating cursor badge whenever a 2D draw command is armed
        if (activeDrawShapeRef.current) {
          updateDrawCursorBadge(e.clientX, e.clientY, activeDrawShapeRef.current);
        } else if (drawCursorBadgeRef.current && drawCursorBadgeRef.current.style.display !== 'none') {
          drawCursorBadgeRef.current.style.display = 'none';
        }

        // Subtle face hover highlight when in Face Mode and not dragging marquee/orbit
        if (
          selectionLevelRef.current === 'face' &&
          !boxActive &&
          !isDraggingGizmo &&
          !altOrbitActive &&
          e.buttons === 0
        ) {
          const now = performance.now();
          if (now - lastHoverRaycast > 32) {
            lastHoverRaycast = now;
            const eng = engineRef.current;
            const pr = getActivePaneRectCss();
            const inside =
              e.clientX >= pr.left &&
              e.clientX <= pr.left + pr.width &&
              e.clientY >= pr.top &&
              e.clientY <= pr.top + pr.height;
            if (eng && inside) {
              pointerNdc.x = ((e.clientX - pr.left) / pr.width) * 2 - 1;
              pointerNdc.y = -((e.clientY - pr.top) / pr.height) * 2 + 1;
              raycaster.setFromCamera(pointerNdc, eng.camera);
              const hits = raycaster.intersectObjects(userRoot.children, true);
              const hit = hits.find((h) => h.object instanceof THREE.Mesh && typeof h.faceIndex === 'number');
              if (hit && hit.object instanceof THREE.Mesh && typeof hit.faceIndex === 'number') {
                const detected = detectLogicalFace(hit.object, hit.faceIndex);
                if (detected) {
                  hoverFaceRef.current = { mesh: hit.object, triIndices: detected.triIndices };
                } else {
                  hoverFaceRef.current = null;
                }
              } else {
                hoverFaceRef.current = null;
              }
              syncFaceHighlights();
              requestRender();
            } else if (hoverFaceRef.current) {
              hoverFaceRef.current = null;
              syncFaceHighlights();
              requestRender();
            }
          }
        }

        if (!boxCandidate) return;
        if (isDraggingGizmo || (transform as any).axis !== null) {
          boxCandidate = false;
          boxActive = false;
          updateMarqueeVisual(false);
          return;
        }
        if (selectionLevelRef.current !== 'object') {
          return;
        }
        boxCurX = e.clientX;
        boxCurY = e.clientY;
        if (!boxActive && Math.hypot(boxCurX - boxStartX, boxCurY - boxStartY) > 5) {
          boxActive = true;
        }
        if (boxActive) {
          updateMarqueeVisual(true, boxStartX, boxStartY, boxCurX, boxCurY);
        }
      };

      const onPointerUpWindow = (e: PointerEvent) => {
        if (insetDragRef.current.active && e.button === 0) {
          insetDragRef.current.active = false;
          orbit.enabled = true;
          return;
        }
        if (extrudeDragRef.current.active && e.button === 0) {
          const wasDragged = extrudeDragRef.current.dragged;
          extrudeDragRef.current.active = false;
          extrudeDragRef.current.dragged = false;
          orbit.enabled = true;
          if (wasDragged) return;
          // Simple click without drag -> fall through to pick/switch face!
          boxCandidate = true;
          boxActive = false;
          boxStartX = e.clientX;
          boxStartY = e.clientY;
          boxCurX = e.clientX;
          boxCurY = e.clientY;
          boxShift = e.shiftKey;
        }
        if (drawPreviewRef.current && drawPreviewRef.current.active && e.button === 0) {
          const preview = drawPreviewRef.current;
          drawPreviewRef.current = null;
          const endPt = raycastGroundPt(e.clientX, e.clientY) || preview.startPt;
          const draggedDist = endPt.distanceTo(preview.startPt);
          updateDrawMeshRef.current?.(
            preview.mesh,
            preview.kind,
            preview.startPt,
            endPt,
            !preview.dragged && draggedDist <= 0.08
          );
          setActiveDrawShape(null);
          setPropertyDockerOpen(true);
          selectSceneObjectRef.current?.(preview.mesh);
          syncSceneSummaryRef.current?.();
          const entry = CONVERTIBLE_SHAPE_CATALOG.find((c) => c.kind === preview.kind);
          onToastRef.current?.(
            `Drew 2D ${entry?.shortLabel || preview.kind} — edit in Properties or click Convert to 3D`
          );
          return;
        }
        if (altOrbitActive && e.button === 0) {
          orbit.mouseButtons.LEFT = null as unknown as THREE.MOUSE;
          altOrbitActive = false;
        }
        if (!boxCandidate) return;
        const wasBox = boxActive;
        const sx = boxStartX;
        const sy = boxStartY;
        const ex = e.clientX;
        const ey = e.clientY;
        const addMode = boxShift || e.shiftKey;
        boxCandidate = false;
        boxActive = false;
        updateMarqueeVisual(false);

        const eng = engineRef.current;
        if (!eng || isDraggingGizmo) return;

        const rect = getActivePaneRectCss();
        const activeCam = eng.camera;

        if (wasBox) {
          // Window Selection (left→right): all 8 Box3 corners must be strictly inside rectangle
          // Crossing Selection (right→left): projected Box3 bounds must touch/overlap rectangle
          const minX = Math.min(sx, ex);
          const maxX = Math.max(sx, ex);
          const minY = Math.min(sy, ey);
          const maxY = Math.max(sy, ey);
          const isCrossing = ex < sx;

          const matched: THREE.Object3D[] = [];
          activeCam.updateMatrixWorld();

          for (const obj of userRoot.children) {
            if (!obj.visible) continue;
            _box3.setFromObject(obj);
            if (_box3.isEmpty()) continue;

            const corners = [
              [_box3.min.x, _box3.min.y, _box3.min.z],
              [_box3.min.x, _box3.min.y, _box3.max.z],
              [_box3.min.x, _box3.max.y, _box3.min.z],
              [_box3.min.x, _box3.max.y, _box3.max.z],
              [_box3.max.x, _box3.min.y, _box3.min.z],
              [_box3.max.x, _box3.min.y, _box3.max.z],
              [_box3.max.x, _box3.max.y, _box3.min.z],
              [_box3.max.x, _box3.max.y, _box3.max.z],
            ];

            let allInside = true;
            let anyInFront = false;
            let pMinX = Infinity;
            let pMaxX = -Infinity;
            let pMinY = Infinity;
            let pMaxY = -Infinity;

            for (let i = 0; i < 8; i++) {
              _projCorner.set(corners[i][0], corners[i][1], corners[i][2]).project(activeCam);
              const inDepth = _projCorner.z >= -1 && _projCorner.z <= 1;
              if (!inDepth) {
                allInside = false;
                continue;
              }
              anyInFront = true;
              const px = rect.left + (_projCorner.x * 0.5 + 0.5) * rect.width;
              const py = rect.top + (-_projCorner.y * 0.5 + 0.5) * rect.height;
              if (px < pMinX) pMinX = px;
              if (px > pMaxX) pMaxX = px;
              if (py < pMinY) pMinY = py;
              if (py > pMaxY) pMaxY = py;
              if (px < minX || px > maxX || py < minY || py > maxY) {
                allInside = false;
              }
            }

            if (!anyInFront) continue;
            const overlaps = pMaxX >= minX && pMinX <= maxX && pMaxY >= minY && pMinY <= maxY;
            if (isCrossing ? overlaps : allInside) {
              matched.push(obj);
            }
          }

          let nextList: THREE.Object3D[];
          if (addMode) {
            const set = new Set<THREE.Object3D>(eng.selectedObjs);
            matched.forEach((m) => set.add(m));
            nextList = Array.from(set);
          } else {
            nextList = matched;
          }

          eng.selectedObjs = nextList;
          eng.selectedObj = nextList.length > 0 ? nextList[nextList.length - 1] : null;
          if (eng.selectedObj && transform.enabled) {
            transform.attach(eng.selectedObj);
          } else {
            transform.detach();
          }
          syncSelectionHelpers();
          syncSceneSummary();
          requestRender();
          if (nextList.length > 1) {
            onToastRef.current?.(
              `${isCrossing ? 'Crossing' : 'Window'} selected ${nextList.length} objects`
            );
          }
          return;
        }

        // Single Left-click Raycast Selection (Face Mode or Object Mode)
        pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
        raycaster.setFromCamera(pointerNdc, activeCam);
        const hits = raycaster.intersectObjects(userRoot.children, true);

        if (selectionLevelRef.current === 'face' || selectionLevelRef.current === 'element') {
          const hit = hits.find((h) => h.object instanceof THREE.Mesh && typeof h.faceIndex === 'number');
          if (hit && hit.object instanceof THREE.Mesh && typeof hit.faceIndex === 'number') {
            const hitMesh = hit.object;
            let rootObj: THREE.Object3D | null = hitMesh;
            while (rootObj && rootObj.parent && rootObj.parent !== userRoot) {
              rootObj = rootObj.parent;
            }
            if (rootObj && rootObj.parent === userRoot) {
              let nextTris: number[] = [];
              let nextLabel = '';

              if (selectionLevelRef.current === 'element') {
                const elements = extractConnectedElements(hitMesh.geometry);
                const foundShell = elements.find((sh) => sh.includes(hit.faceIndex!));
                if (foundShell && foundShell.length > 0) {
                  nextTris = foundShell;
                  nextLabel = `Element (${foundShell.length} tris)`;
                }
              } else {
                const detected = detectLogicalFace(hitMesh, hit.faceIndex);
                if (detected) {
                  nextTris = detected.triIndices;
                  nextLabel = detected.label;
                  if (addMode && selectedFaceRef.current && selectedFaceRef.current.mesh === hitMesh) {
                    const prevSet = new Set(selectedFaceRef.current.triIndices);
                    const allAlreadyIn = detected.triIndices.every((t) => prevSet.has(t));
                    if (allAlreadyIn) {
                      detected.triIndices.forEach((t) => prevSet.delete(t));
                    } else {
                      detected.triIndices.forEach((t) => prevSet.add(t));
                    }
                    nextTris = Array.from(prevSet).sort((a, b) => a - b);
                    nextLabel =
                      nextTris.length === detected.triIndices.length
                        ? detected.label
                        : `${nextTris.length} tris selected`;
                  }
                }
              }

              if (nextLabel) {

                if (nextTris.length === 0) {
                  selectedFaceRef.current = null;
                  setSelectedFaceLabel(null);
                  setSelectedFaceCount(0);
                  setSelectedFaceMaterialConfig(null);
                } else {
                  selectedFaceRef.current = {
                    mesh: hitMesh,
                    rootObj,
                    triIndices: nextTris,
                    label: nextLabel,
                  };
                  setSelectedFaceLabel(nextLabel);
                  setSelectedFaceCount(nextTris.length);
                  setSelectedFaceMaterialConfig(getMeshFaceMaterialConfig(hitMesh, nextTris));
                }

                eng.selectedObjs = [rootObj];
                eng.selectedObj = rootObj;
                transform.detach();
                syncSelectionHelpers();
                syncFaceHighlights();
                if (insetSessionRef.current.active) {
                  insetSessionRef.current.mesh = hitMesh;
                  insetSessionRef.current.rootObj = rootObj;
                  insetSessionRef.current.triIndices = nextTris;
                  syncInsetPreview();
                  setActiveInset({
                    amount: insetSessionRef.current.amount,
                    mode: insetSessionRef.current.mode,
                    depth: insetSessionRef.current.depth,
                    faceCount: nextTris.length,
                    objectName: rootObj.name || 'Object',
                  });
                }
                if (extrudeSessionRef.current.active) {
                  extrudeSessionRef.current.mesh = hitMesh;
                  extrudeSessionRef.current.rootObj = rootObj;
                  extrudeSessionRef.current.triIndices = nextTris;
                  syncExtrudePreview();
                  setActiveExtrude({
                    amount: extrudeSessionRef.current.amount,
                    faceCount: nextTris.length,
                    objectName: rootObj.name || 'Object',
                  });
                }
                syncSceneSummary();
                requestRender();
              }
            }
          } else if (!addMode) {
            selectedFaceRef.current = null;
            setSelectedFaceLabel(null);
            setSelectedFaceCount(0);
            setSelectedFaceMaterialConfig(null);
            if (insetSessionRef.current.active) {
              insetSessionRef.current.triIndices = [];
              syncInsetPreview();
              setActiveInset((prev) => (prev ? { ...prev, faceCount: 0 } : null));
            }
            if (extrudeSessionRef.current.active) {
              extrudeSessionRef.current.triIndices = [];
              syncExtrudePreview();
              setActiveExtrude((prev) => (prev ? { ...prev, faceCount: 0 } : null));
            }
            syncFaceHighlights();
            requestRender();
          }
          return;
        }

        // Vertex or Edge selection inside Edit Mode
        if (selectionLevelRef.current === 'vertex' || selectionLevelRef.current === 'edge') {
          const hitMesh = getFirstEditableMesh(eng.selectedObj);
          if (hitMesh && hitMesh.geometry) {
            hitMesh.updateMatrixWorld(true);
            const clickX = e.clientX;
            const clickY = e.clientY;
            const proj = new THREE.Vector3();
            let bestIdx = -1;
            let bestDist = 18; // px pick threshold

            if (selectionLevelRef.current === 'vertex') {
              const cache = cachedEditVertsRef.current;
              const verts = cache && cache.mesh === hitMesh ? cache.positions : extractUniqueVertices(hitMesh.geometry).positions;
              const total = Math.min(verts.length / 3, 2000);
              for (let i = 0; i < total; i++) {
                proj.set(verts[i * 3], verts[i * 3 + 1], verts[i * 3 + 2]).applyMatrix4(hitMesh.matrixWorld).project(activeCam);
                if (proj.z < -1 || proj.z > 1) continue;
                const sx = rect.left + (proj.x * 0.5 + 0.5) * rect.width;
                const sy = rect.top + (-proj.y * 0.5 + 0.5) * rect.height;
                const d = Math.hypot(sx - clickX, sy - clickY);
                if (d < bestDist) {
                  bestDist = d;
                  bestIdx = i;
                }
              }
              if (bestIdx >= 0) {
                if (addMode) {
                  const s = new Set(selectedVertexIndicesRef.current);
                  if (s.has(bestIdx)) s.delete(bestIdx);
                  else s.add(bestIdx);
                  selectedVertexIndicesRef.current = Array.from(s);
                } else {
                  selectedVertexIndicesRef.current = [bestIdx];
                }
                setSelectedVertexCount(selectedVertexIndicesRef.current.length);
                eng.syncEditOverlays();
                requestRender();
                return;
              }
            } else {
              const cache = cachedEditEdgesRef.current;
              const edges = cache && cache.mesh === hitMesh ? cache.edges : extractUniqueEdges(hitMesh.geometry, 8);
              const total = Math.min(edges.length, 1200);
              for (let i = 0; i < total; i++) {
                proj.copy(edges[i].mid).applyMatrix4(hitMesh.matrixWorld).project(activeCam);
                if (proj.z < -1 || proj.z > 1) continue;
                const sx = rect.left + (proj.x * 0.5 + 0.5) * rect.width;
                const sy = rect.top + (-proj.y * 0.5 + 0.5) * rect.height;
                const d = Math.hypot(sx - clickX, sy - clickY);
                if (d < bestDist) {
                  bestDist = d;
                  bestIdx = i;
                }
              }
              if (bestIdx >= 0) {
                if (addMode) {
                  const s = new Set(selectedEdgeIndicesRef.current);
                  if (s.has(bestIdx)) s.delete(bestIdx);
                  else s.add(bestIdx);
                  selectedEdgeIndicesRef.current = Array.from(s);
                } else {
                  selectedEdgeIndicesRef.current = [bestIdx];
                }
                setSelectedEdgeCount(selectedEdgeIndicesRef.current.length);
                eng.syncEditOverlays();
                requestRender();
                return;
              }
            }
          }
          if (!addMode) {
            selectedVertexIndicesRef.current = [];
            selectedEdgeIndicesRef.current = [];
            setSelectedVertexCount(0);
            setSelectedEdgeCount(0);
            eng.syncEditOverlays();
            requestRender();
          }
          return;
        }

        if (hits.length > 0) {
          const target = getTopStudioAncestor(hits[0].object, userRoot);
          if (target) {
            if (target.userData?.locked) {
              onToastRef.current?.(`"${target.name}" is locked in Outliner`);
              return;
            }
            if (addMode) {
              const idx = eng.selectedObjs.indexOf(target);
              if (idx >= 0) {
                eng.selectedObjs = eng.selectedObjs.filter((o) => o !== target);
              } else {
                eng.selectedObjs = [...eng.selectedObjs, target];
              }
              eng.selectedObj =
                eng.selectedObjs.length > 0 ? eng.selectedObjs[eng.selectedObjs.length - 1] : null;
            } else {
              eng.selectedObjs = [target];
              eng.selectedObj = target;
            }
            if (eng.selectedObj && transform.enabled && selectionLevelRef.current === 'object') {
              transform.attach(eng.selectedObj);
            } else {
              transform.detach();
            }
            syncSelectionHelpers();
            eng.syncEditOverlays();
            syncSceneSummary();
            requestRender();
          }
        } else if (!addMode) {
          eng.selectedObj = null;
          eng.selectedObjs = [];
          selectedFaceRef.current = null;
          selectedVertexIndicesRef.current = [];
          selectedEdgeIndicesRef.current = [];
          setSelectedFaceLabel(null);
          setSelectedFaceCount(0);
          setSelectedVertexCount(0);
          setSelectedEdgeCount(0);
          setSelectedFaceMaterialConfig(null);
          transform.detach();
          syncSelectionHelpers();
          syncFaceHighlights();
          eng.syncEditOverlays();
          syncSceneSummary();
          requestRender();
        }
      };

      const onAuxClick = (e: MouseEvent) => {
        if (e.button === 1) e.preventDefault();
      };

      renderer.domElement.addEventListener('pointerdown', onPointerDownCapture, { capture: true });
      renderer.domElement.addEventListener('pointerdown', onPointerDown);
      renderer.domElement.addEventListener('auxclick', onAuxClick);
      window.addEventListener('pointermove', onPointerMoveWindow);
      window.addEventListener('pointerup', onPointerUpWindow);

      const onContextLost = (e: Event) => {
        e.preventDefault();
        setWebglError('WebGL rendering context was interrupted.');
      };
      const onContextRestored = () => {
        setWebglError(null);
        requestRender();
      };
      renderer.domElement.addEventListener('webglcontextlost', onContextLost);
      renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);

      // Resize observer keeps both Perspective & Orthographic cameras synced whenever layout changes
      const ro = new ResizeObserver(() => {
        const w = container.clientWidth;
        const h = container.clientHeight;
        if (w <= 0 || h <= 0) return;
        const rects = getPaneRects(viewportLayoutRef.current, activePaneIdRef.current);
        const r = rects.find((x) => x.id === activePaneIdRef.current) || rects[0];
        const nextAspect = Math.max(0.1, (r.w * w) / Math.max(1, r.h * h));
        perspCamera.aspect = nextAspect;
        perspCamera.updateProjectionMatrix();

        const halfH = (orthoCamera.top - orthoCamera.bottom) / 2;
        orthoCamera.left = -halfH * nextAspect;
        orthoCamera.right = halfH * nextAspect;
        orthoCamera.updateProjectionMatrix();

        renderer.setSize(w, h);
        engineRef.current?.composer?.setSize(w, h);
        requestRender();
      });
      ro.observe(container);

      requestRender();

      return () => {
        cancelAnimationFrame(frameId);
        clearTimeout(frameId);
        ro.disconnect();
        orbit.removeEventListener('change', handleOrbitChange);
        orbit.removeEventListener('start', handleOrbitStart);
        orbit.dispose();
        transform.removeEventListener('dragging-changed', handleDraggingChanged);
        transform.removeEventListener('change', handleTransformChange);
        transform.removeEventListener('objectChange', handleObjectChange);
        transform.dispose();
        renderer.domElement.removeEventListener('pointerdown', onPointerDownCapture, { capture: true } as EventListenerOptions);
        renderer.domElement.removeEventListener('pointerdown', onPointerDown);
        renderer.domElement.removeEventListener('auxclick', onAuxClick);
        window.removeEventListener('pointermove', onPointerMoveWindow);
        window.removeEventListener('pointerup', onPointerUpWindow);
        renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
        renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);

        clearSelectionHelpers();
        selectedFaceMesh.geometry?.dispose();
        selectedFaceWireMesh.geometry?.dispose();
        hoverFaceMesh.geometry?.dispose();
        selectedFaceFillMat.dispose();
        selectedFaceWireMat.dispose();
        hoverFaceFillMat.dispose();
        disposeObjectResources(userRoot);
        shadowFloorGeo.dispose();
        shadowFloorMat.dispose();
        contactShadowGeo.dispose();
        contactShadowMat.dispose();
        contactTex?.dispose();
        envTex.dispose();
        disposeCachedProceduralTextures();
        solidMatCache.forEach((m) => m.dispose());
        solidMatCache.clear();
        conceptualMatCache.forEach((m) => m.dispose());
        conceptualMatCache.clear();
        wireMatDark.dispose();
        wireMatLight.dispose();
        sketchMatLight.dispose();
        sketchMatDark.dispose();
        sketchEdgeMatDark.dispose();
        sketchEdgeMatLight.dispose();
        conceptualEdgeMatDark.dispose();
        conceptualEdgeMatLight.dispose();
        axes.geometry.dispose();
        (axes.material as THREE.Material).dispose();
        renderer.dispose();
        engineRef.current = null;
      };
    }, [syncSceneSummary, setActiveViewSynced]);

    // Sync scene theme background when Light/Dark theme toggles
    useEffect(() => {
      const eng = engineRef.current;
      if (!eng) return;
      const bgHex = isDark ? 0x1e222b : 0xe5e9f0;
      eng.scene.background = new THREE.Color(bgHex);
      eng.scene.fog = new THREE.Fog(bgHex, 16, 44);
      eng.requestRender();
    }, [isDark]);

    // Sync resize + initial render when 3D Modeling tab becomes visible
    useEffect(() => {
      if (!visible) return;
      const eng = engineRef.current;
      const container = mountRef.current;
      if (!eng || !container) return;
      const w = container.clientWidth;
      const h = container.clientHeight;
      if (w > 0 && h > 0) {
        const nextAspect = w / h;
        eng.perspCamera.aspect = nextAspect;
        eng.perspCamera.updateProjectionMatrix();

        const halfH = (eng.orthoCamera.top - eng.orthoCamera.bottom) / 2;
        eng.orthoCamera.left = -halfH * nextAspect;
        eng.orthoCamera.right = halfH * nextAspect;
        eng.orthoCamera.updateProjectionMatrix();

        eng.renderer.setSize(w, h);
      }
      eng.requestRender();
    }, [visible]);

    // Sync TransformControls mode / space / snap / axisLock / selectionLevel
    useEffect(() => {
      const eng = engineRef.current;
      if (!eng) return;
      if (selectionLevel !== 'object') {
        eng.transform.enabled = false;
        eng.transform.detach();
      } else if (gizmoMode === 'select') {
        eng.transform.enabled = false;
        eng.transform.detach();
        hoverFaceRef.current = null;
      } else {
        eng.transform.enabled = true;
        eng.transform.setMode(gizmoMode);
        hoverFaceRef.current = null;
        if (eng.selectedObj && !eng.selectedObj.userData?.locked) {
          eng.transform.attach(eng.selectedObj);
        }
      }
      eng.transform.showX = axisLock === null || axisLock === 'x';
      eng.transform.showY = axisLock === null || axisLock === 'y';
      eng.transform.showZ = axisLock === null || axisLock === 'z';
      eng.transform.setSpace(transformSpace);
      const gridSnap = snapMode === 'grid';
      eng.transform.setTranslationSnap(gridSnap ? 0.25 : null);
      eng.transform.setRotationSnap(gridSnap ? THREE.MathUtils.degToRad(15) : null);
      eng.transform.setScaleSnap(gridSnap ? 0.1 : null);
      eng.syncFaceHighlights();
      eng.syncEditOverlays();
      eng.requestRender();
    }, [gizmoMode, transformSpace, snapMode, axisLock, selectionLevel]);

    // Sync Edged Faces (F4) & Selection Outline / Bounding Box toggle
    useEffect(() => {
      const eng = engineRef.current;
      if (!eng) return;
      eng.syncEditOverlays();
      eng.requestRender();
    }, [edgedFaces]);

    useEffect(() => {
      const eng = engineRef.current;
      if (!eng) return;
      eng.syncSelectionHelpers();
      eng.requestRender();
    }, [showOutline]);

    // Sync global wireframe overlay toggle with visual shading mode
    useEffect(() => {
      setShadingMode((prev) => {
        if (wireOverlay) return 'wireframe';
        return prev === 'wireframe' ? 'material' : prev;
      });
    }, [wireOverlay]);

    // Sync Shading Mode (Wireframe / Solid Clay / Material Preview / Rendered / X-Ray)
    useEffect(() => {
      const eng = engineRef.current;
      if (!eng) return;
      if (!eng.isSoftwareGl) {
        if (shadingMode === 'rendered') {
          eng.renderer.shadowMap.enabled = shadowMode !== 'off';
          eng.keyLight.castShadow = shadowMode !== 'off';
          eng.shadowFloor.visible = shadowMode !== 'off';
          eng.renderer.toneMappingExposure = 1.18;
        } else if (shadingMode === 'solid') {
          eng.renderer.toneMappingExposure = 1.05;
        } else {
          eng.renderer.toneMappingExposure = 1.1;
        }
      }
      eng.userRoot.traverse((child) => {
        if (child instanceof THREE.Mesh && child.material) {
          const mats = Array.isArray(child.material) ? child.material : [child.material];
          const cfg: Material3DConfig | undefined = child.userData?.materialConfig;
          mats.forEach((m: any) => {
            if (!m.userData) m.userData = {};
            if (!m.userData.__origStyle) {
              m.userData.__origStyle = {
                opacity: typeof m.opacity === 'number' ? m.opacity : 1,
                transparent: Boolean(m.transparent),
                depthWrite: m.depthWrite !== undefined ? Boolean(m.depthWrite) : true,
                color: m.color ? m.color.clone() : null,
                metalness: typeof m.metalness === 'number' ? m.metalness : 0,
                roughness: typeof m.roughness === 'number' ? m.roughness : 0.4,
                map: m.map || null,
              };
            }
            const orig = m.userData.__origStyle;
            const baseOpacity = cfg ? cfg.opacity : orig.opacity;
            const baseTransparent = cfg ? cfg.opacity < 0.99 || cfg.transmission > 0 : orig.transparent;
            const baseDepthWrite = cfg ? cfg.opacity >= 0.99 && cfg.transmission <= 0 : orig.depthWrite;

            if (shadingMode === 'wireframe') {
              if ('wireframe' in m) m.wireframe = true;
              m.opacity = 1;
              m.transparent = false;
              m.depthWrite = true;
              if (orig.color && m.color) m.color.copy(orig.color);
              if (orig.map !== undefined) m.map = orig.map;
            } else if (shadingMode === 'solid') {
              if ('wireframe' in m) m.wireframe = false;
              m.opacity = 1;
              m.transparent = false;
              m.depthWrite = true;
              if (m.color) m.color.set(0xb8c1cc);
              if ('metalness' in m) m.metalness = 0.05;
              if ('roughness' in m) m.roughness = 0.78;
              m.map = null;
            } else if (shadingMode === 'xray') {
              if ('wireframe' in m) m.wireframe = false;
              m.opacity = Math.min(baseOpacity, 0.34);
              m.transparent = true;
              m.depthWrite = false;
              if (orig.color && m.color) m.color.copy(orig.color);
              if (orig.map !== undefined) m.map = orig.map;
            } else {
              if ('wireframe' in m) m.wireframe = false;
              m.opacity = baseOpacity;
              m.transparent = baseTransparent;
              m.depthWrite = baseDepthWrite;
              if (orig.color && m.color) m.color.copy(orig.color);
              if ('metalness' in m) m.metalness = cfg ? cfg.metalness : orig.metalness;
              if ('roughness' in m) m.roughness = cfg ? cfg.roughness : orig.roughness;
              if (orig.map !== undefined) m.map = orig.map;
            }
            m.needsUpdate = true;
          });
        }
      });
      eng.requestRender();
    }, [shadingMode, shadowMode]);

    // Sync Shadow Mode (Off / Soft / Hard)
    useEffect(() => {
      const eng = engineRef.current;
      if (!eng) return;
      const enable = !eng.isSoftwareGl && shadowMode !== 'off';
      eng.renderer.shadowMap.enabled = enable;
      eng.renderer.shadowMap.type =
        shadowMode === 'hard' ? THREE.BasicShadowMap : THREE.PCFSoftShadowMap;
      eng.keyLight.castShadow = enable;
      eng.shadowFloor.visible = enable;
      eng.contactPlane.visible = shadowMode !== 'off';
      eng.renderer.shadowMap.needsUpdate = true;
      eng.requestRender();
    }, [shadowMode]);

    // Sync Camera FOV & Bokeh Depth of Field
    useEffect(() => {
      const eng = engineRef.current;
      if (!eng) return;
      eng.perspCamera.fov = THREE.MathUtils.clamp(cameraSettings.fovDeg, 18, 95);
      eng.perspCamera.updateProjectionMatrix();
      if (eng.bokehPass && !eng.isSoftwareGl) {
        const uniforms = (eng.bokehPass as any).uniforms;
        if (uniforms) {
          if (uniforms.focus) uniforms.focus.value = cameraSettings.dofFocusDist;
          if (uniforms.aperture) uniforms.aperture.value = cameraSettings.dofAperture * 0.0012;
          if (uniforms.maxblur) uniforms.maxblur.value = cameraSettings.dofAperture * 0.02;
        }
      }
      eng.requestRender();
    }, [cameraSettings]);

    // Sync Environment Background Visibility & Blur
    useEffect(() => {
      const eng = engineRef.current;
      if (!eng) return;
      if (envShowBackground && eng.currentEnvTex) {
        eng.scene.background = eng.currentEnvTex;
        eng.scene.backgroundBlurriness = envBlur;
        eng.scene.fog = null;
      } else {
        const bgHex = isDark ? 0x1e222b : 0xe5e9f0;
        eng.scene.background = new THREE.Color(bgHex);
        eng.scene.backgroundBlurriness = 0;
        eng.scene.fog = new THREE.Fog(bgHex, 16, 44);
      }
      eng.requestRender();
    }, [envShowBackground, envBlur, isDark]);

    // Sync Perspective <-> Orthographic projection seamlessly preserving screen framing
    const handleChangeProjection = useCallback((nextMode: ProjectionMode) => {
      const eng = engineRef.current;
      if (!eng) {
        setProjection(nextMode);
        return;
      }
      const container = mountRef.current;
      const w = container?.clientWidth || 1;
      const h = container?.clientHeight || 1;
      const rects = getPaneRects(viewportLayoutRef.current, activePaneIdRef.current);
      const r = rects.find((x) => x.id === activePaneIdRef.current) || rects[0];
      const aspect = Math.max(0.1, (r.w * w) / Math.max(1, r.h * h));
      const { perspCamera, orthoCamera, orbit, transform } = eng;
      const target = orbit.target.clone();
      const fovRad = THREE.MathUtils.degToRad(perspCamera.fov * 0.5);

      if (nextMode === 'orthographic' && eng.camera === perspCamera) {
        const dist = Math.max(0.5, perspCamera.position.distanceTo(target));
        const frustumH = 2 * dist * Math.tan(fovRad);
        const frustumW = frustumH * aspect;
        orthoCamera.left = -frustumW / 2;
        orthoCamera.right = frustumW / 2;
        orthoCamera.top = frustumH / 2;
        orthoCamera.bottom = -frustumH / 2;
        orthoCamera.zoom = 1;
        orthoCamera.position.copy(perspCamera.position);
        orthoCamera.up.copy(perspCamera.up);
        orthoCamera.lookAt(target);
        orthoCamera.updateProjectionMatrix();

        eng.camera = orthoCamera;
        orbit.object = orthoCamera;
        transform.camera = orthoCamera;
        orbit.update();
      } else if (nextMode === 'perspective' && eng.camera === orthoCamera) {
        const frustumH = (orthoCamera.top - orthoCamera.bottom) / Math.max(0.05, orthoCamera.zoom);
        const dist = THREE.MathUtils.clamp(frustumH / (2 * Math.tan(fovRad)), 1.2, 40);
        const dir = orthoCamera.position.clone().sub(target);
        if (dir.lengthSq() < 1e-4) dir.set(0.65, 0.45, 0.72);
        dir.normalize();
        perspCamera.aspect = aspect;
        perspCamera.position.copy(target).addScaledVector(dir, dist);
        perspCamera.up.copy(orthoCamera.up);
        perspCamera.lookAt(target);
        perspCamera.updateProjectionMatrix();

        eng.camera = perspCamera;
        orbit.object = perspCamera;
        transform.camera = perspCamera;
        orbit.update();
      }

      setProjection(nextMode);
      eng.requestRender();
    }, []);

    // Sync ground grid & world axes visibility
    useEffect(() => {
      const eng = engineRef.current;
      if (!eng) return;
      eng.grid.visible = showGrid;
      eng.axes.visible = showAxes;
      eng.requestRender();
    }, [showGrid, showAxes]);

    // Apply a HistorySnapshotEntry to scene objects (used by Undo & Redo)
    const applyHistorySnapshot = useCallback(
      (entry: HistorySnapshotEntry) => {
        const eng = engineRef.current;
        if (!eng) return;
        for (const item of entry.objects) {
          const obj = findStudioObjectById(eng.userRoot, item.id);
          if (!obj) continue;
          obj.name = item.name;
          obj.visible = item.visible;
          obj.userData.locked = item.locked;
          obj.position.set(item.position[0], item.position[1], item.position[2]);
          obj.rotation.set(item.rotation[0], item.rotation[1], item.rotation[2]);
          obj.scale.set(item.scale[0], item.scale[1], item.scale[2]);
          obj.updateMatrixWorld(true);
          applyMaterialConfigToObject(obj, { ...item.materialConfig });
          if (item.convertibleShape && obj instanceof THREE.Mesh) {
            const prevCs = obj.userData.convertibleShape;
            if (JSON.stringify(prevCs) !== JSON.stringify(item.convertibleShape)) {
              applyConvertibleShapeDataToObject(obj, { ...item.convertibleShape });
            }
          }
          if (obj instanceof THREE.Mesh) {
            const segSpec = getPrimitiveSegmentSpec(obj.userData.kind);
            if (segSpec) {
              const prevH = typeof obj.userData.segmentsH === 'number' ? obj.userData.segmentsH : segSpec.defaultH;
              const prevV = typeof obj.userData.segmentsV === 'number' ? obj.userData.segmentsV : segSpec.defaultV;
              const nextH = typeof item.segmentsH === 'number' ? item.segmentsH : segSpec.defaultH;
              const nextV = typeof item.segmentsV === 'number' ? item.segmentsV : segSpec.defaultV;
              if (obj.userData.kind === 'cube') {
                const prevR = typeof obj.userData.boxRadius === 'number' ? obj.userData.boxRadius : 0;
                const nextR = typeof item.boxRadius === 'number' ? item.boxRadius : 0;
                if (Math.abs(prevR - nextR) > 1e-4 || item.boxBaseSize || prevH !== nextH || prevV !== nextV) {
                  obj.userData.segmentsH = nextH;
                  obj.userData.segmentsV = nextV;
                  applyBoxRadiusToObject(obj, nextR, true, item.boxBaseSize);
                }
              } else if (prevH !== nextH || prevV !== nextV) {
                applyObjectSegmentsToObject(obj, nextH, nextV, true);
              }
            }
          }
          const curMods: ModifierItem[] = Array.isArray(obj.userData.modifiers)
            ? obj.userData.modifiers
            : [];
          if (JSON.stringify(curMods) !== JSON.stringify(item.modifiers)) {
            rebuildObjectWithModifiers(obj, item.modifiers);
          }
        }
        eng.syncSelectionHelpers();
        eng.syncEditOverlays();
        syncSceneSummary();
        eng.requestRender();
      },
      [
        applyBoxRadiusToObject,
        applyConvertibleShapeDataToObject,
        applyMaterialConfigToObject,
        applyObjectSegmentsToObject,
        rebuildObjectWithModifiers,
        syncSceneSummary,
      ]
    );

    const captureCurrentSnapshot = useCallback((): HistorySnapshotEntry | null => {
      const eng = engineRef.current;
      if (!eng) return null;
      const all = getAllSceneStudioObjects(eng.userRoot);
      return {
        objects: all.map((child) => {
          const mesh = getFirstEditableMesh(child);
          const modifiers: ModifierItem[] = Array.isArray(child.userData.modifiers)
            ? child.userData.modifiers.map((m: ModifierItem) => ({ ...m }))
            : [];
          const matCfg: Material3DConfig =
            child.userData.materialConfig ||
            mesh?.userData?.materialConfig || { ...DEFAULT_MATERIAL_CONFIG };
          return {
            id: child.userData.studioId || child.uuid,
            name: child.name || 'Object 3D',
            visible: child.visible,
            locked: Boolean(child.userData.locked),
            position: [child.position.x, child.position.y, child.position.z],
            rotation: [child.rotation.x, child.rotation.y, child.rotation.z],
            scale: [child.scale.x, child.scale.y, child.scale.z],
            materialConfig: { ...matCfg },
            modifiers,
            convertibleShape: child.userData.convertibleShape
              ? { ...child.userData.convertibleShape }
              : null,
            boxRadius:
              child.userData.kind === 'cube' && typeof child.userData.boxRadius === 'number'
                ? child.userData.boxRadius
                : 0,
            boxBaseSize:
              child.userData.kind === 'cube' &&
              child instanceof THREE.Mesh &&
              child.userData.baseGeometry
                ? (() => {
                    const bg = child.userData.baseGeometry as THREE.BufferGeometry;
                    if (!bg.boundingBox) bg.computeBoundingBox();
                    const sz = new THREE.Vector3(1.4, 1.4, 1.4);
                    if (bg.boundingBox) bg.boundingBox.getSize(sz);
                    return [sz.x, sz.y, sz.z] as [number, number, number];
                  })()
                : undefined,
            segmentsH: typeof child.userData.segmentsH === 'number' ? child.userData.segmentsH : undefined,
            segmentsV: typeof child.userData.segmentsV === 'number' ? child.userData.segmentsV : undefined,
          };
        }),
      };
    }, []);

    const handleUndo = useCallback(() => {
      if (undoStackRef.current.length === 0) {
        onToastRef.current?.('Nothing to undo');
        return;
      }
      const current = captureCurrentSnapshot();
      const prev = undoStackRef.current.pop()!;
      if (current) {
        redoStackRef.current.push(current);
        if (redoStackRef.current.length > MAX_UNDO_STEPS) redoStackRef.current.shift();
      }
      applyHistorySnapshot(prev);
      setCanUndo(undoStackRef.current.length > 0);
      setCanRedo(redoStackRef.current.length > 0);
      onToastRef.current?.('Undid last 3D action');
    }, [captureCurrentSnapshot, applyHistorySnapshot]);

    const handleRedo = useCallback(() => {
      if (redoStackRef.current.length === 0) {
        onToastRef.current?.('Nothing to redo');
        return;
      }
      const current = captureCurrentSnapshot();
      const next = redoStackRef.current.pop()!;
      if (current) {
        undoStackRef.current.push(current);
        if (undoStackRef.current.length > MAX_UNDO_STEPS) undoStackRef.current.shift();
      }
      applyHistorySnapshot(next);
      setCanUndo(undoStackRef.current.length > 0);
      setCanRedo(redoStackRef.current.length > 0);
      onToastRef.current?.('Redid 3D action');
    }, [captureCurrentSnapshot, applyHistorySnapshot]);

    const handleDuplicateSelected = useCallback(
      (instanced = false, explicitId?: string) => {
        const eng = engineRef.current;
        if (!eng) return;
        let sources: THREE.Object3D[] = [];
        if (explicitId) {
          const found = findStudioObjectById(eng.userRoot, explicitId);
          if (found) sources = [found];
        } else {
          sources = eng.selectedObjs.length ? [...eng.selectedObjs] : eng.selectedObj ? [eng.selectedObj] : [];
        }
        if (sources.length === 0) return;

        pushUndoSnapshot();
        const clones: THREE.Object3D[] = [];
        for (const src of sources) {
          eng.objectCounter += 1;
          const clone = src.clone(true);
          clone.name = instanced ? `${src.name} (Instance)` : `${src.name} Copy`;
          clone.userData = {
            ...src.userData,
            studioId: `obj3d_${instanced ? 'inst' : 'copy'}_${Date.now().toString(36)}_${eng.objectCounter}`,
            modifiers: Array.isArray(src.userData.modifiers)
              ? src.userData.modifiers.map((m: ModifierItem) => ({ ...m }))
              : [],
            materialConfig: src.userData.materialConfig
              ? { ...src.userData.materialConfig }
              : { ...DEFAULT_MATERIAL_CONFIG },
            convertibleShape: src.userData.convertibleShape
              ? { ...src.userData.convertibleShape }
              : null,
          };
          clone.traverse((ch) => {
            if (ch.userData?.__isSketchOutline) {
              ch.raycast = () => {};
            }
          });

          if (instanced) {
            const instGroupId =
              src.userData.instanceGroupId || `instgrp_${Date.now().toString(36)}_${eng.objectCounter}`;
            src.userData.instanceGroupId = instGroupId;
            clone.userData.instanceGroupId = instGroupId;

            // Share geometry & baseGeometry with source so edits propagate across all linked instances
            const srcMeshes: THREE.Mesh[] = [];
            src.traverse((ch) => {
              if (ch instanceof THREE.Mesh) srcMeshes.push(ch);
            });
            let idx = 0;
            clone.traverse((child) => {
              if (child instanceof THREE.Mesh) {
                const origMesh = srcMeshes[idx++];
                if (origMesh) {
                  child.geometry = origMesh.geometry;
                  if (origMesh.userData.baseGeometry) {
                    child.userData.baseGeometry = origMesh.userData.baseGeometry;
                  }
                  child.material = Array.isArray(origMesh.material)
                    ? origMesh.material.map((m) => m.clone())
                    : origMesh.material.clone();
                }
              }
            });
          } else {
            clone.traverse((child) => {
              if (child instanceof THREE.Mesh) {
                if (child.geometry) child.geometry = child.geometry.clone();
                if (child.material) {
                  child.material = Array.isArray(child.material)
                    ? child.material.map((m) => m.clone())
                    : child.material.clone();
                }
                if (child.userData.baseGeometry) {
                  child.userData.baseGeometry = (child.userData.baseGeometry as THREE.BufferGeometry).clone();
                }
                if (Array.isArray(child.userData.faceMaterialSlots)) {
                  child.userData.faceMaterialSlots = child.userData.faceMaterialSlots.map(
                    (c: Material3DConfig) => ({ ...c })
                  );
                }
                if (child.userData.triangleSlots instanceof Uint16Array) {
                  child.userData.triangleSlots = new Uint16Array(child.userData.triangleSlots);
                }
              }
            });
            if (src instanceof THREE.Mesh && src.userData.baseGeometry) {
              clone.userData.baseGeometry = (src.userData.baseGeometry as THREE.BufferGeometry).clone();
            }
          }

          clone.position.x += 1.5;
          const parentTarget = src.parent && src.parent !== eng.scene ? src.parent : eng.userRoot;
          parentTarget.add(clone);
          clones.push(clone);
        }

        eng.selectedObjs = clones;
        eng.selectedObj = clones[clones.length - 1] || null;
        if (eng.selectedObj && gizmoMode !== 'select' && selectionLevelRef.current === 'object') {
          eng.transform.attach(eng.selectedObj);
        } else {
          eng.transform.detach();
        }
        eng.syncSelectionHelpers();
        syncSceneSummary();
        eng.requestRender();
        onToastRef.current?.(
          instanced
            ? `Created linked instance of ${sources[0].name}`
            : clones.length > 1
            ? `Duplicated ${clones.length} objects`
            : `Duplicated ${sources[0].name}`
        );
      },
      [gizmoMode, pushUndoSnapshot, syncSceneSummary]
    );

    const handleDeleteObjects = useCallback(
      (targets: THREE.Object3D[]) => {
        const eng = engineRef.current;
        if (!eng || targets.length === 0) return;
        pushUndoSnapshot();
        const removedLabel = targets.length > 1 ? `${targets.length} objects` : targets[0].name;
        eng.transform.detach();
        for (const target of targets) {
          if (target.parent) target.parent.remove(target);
          disposeObjectResources(target);
        }
        const remaining = getAllSceneStudioObjects(eng.userRoot);
        const fallback = remaining[0] || null;
        eng.selectedObj = fallback;
        eng.selectedObjs = fallback ? [fallback] : [];
        if (fallback && gizmoMode !== 'select' && selectionLevelRef.current === 'object' && !fallback.userData?.locked) {
          eng.transform.attach(fallback);
        }
        eng.syncSelectionHelpers();
        eng.syncEditOverlays();
        syncSceneSummary();
        eng.requestRender();
        onToastRef.current?.(`Deleted ${removedLabel}`);
      },
      [gizmoMode, pushUndoSnapshot, syncSceneSummary]
    );

    // Helper: deep-clone a Three.js Studio object (preserving geometry, baseGeometry, materials, face slots, modifiers)
    const deepCloneStudioObject = useCallback((src: THREE.Object3D): THREE.Object3D => {
      const clone = src.clone(true);
      clone.userData = {
        ...src.userData,
        modifiers: Array.isArray(src.userData.modifiers)
          ? src.userData.modifiers.map((m: ModifierItem) => ({ ...m }))
          : [],
        materialConfig: src.userData.materialConfig
          ? { ...src.userData.materialConfig }
          : { ...DEFAULT_MATERIAL_CONFIG },
        convertibleShape: src.userData.convertibleShape
          ? { ...src.userData.convertibleShape }
          : null,
      };
      clone.traverse((child) => {
        if (child.userData?.__isSketchOutline) {
          child.raycast = () => {};
        }
        if (child instanceof THREE.Mesh) {
          if (child.geometry) child.geometry = child.geometry.clone();
          if (child.material) {
            child.material = Array.isArray(child.material)
              ? child.material.map((m) => m.clone())
              : child.material.clone();
          }
          if (child.userData.baseGeometry) {
            child.userData.baseGeometry = (child.userData.baseGeometry as THREE.BufferGeometry).clone();
          }
          if (Array.isArray(child.userData.faceMaterialSlots)) {
            child.userData.faceMaterialSlots = child.userData.faceMaterialSlots.map(
              (c: Material3DConfig) => ({ ...c })
            );
          }
          if (child.userData.triangleSlots instanceof Uint16Array) {
            child.userData.triangleSlots = new Uint16Array(child.userData.triangleSlots);
          }
        }
      });
      if (src instanceof THREE.Mesh && src.userData.baseGeometry) {
        clone.userData.baseGeometry = (src.userData.baseGeometry as THREE.BufferGeometry).clone();
      }
      return clone;
    }, []);

    const handleZoomViewport = useCallback(
      (direction: 'in' | 'out') => {
        const eng = engineRef.current;
        if (!eng) return;
        const cam = eng.camera;
        const target = eng.orbit.target;
        if (cam === eng.orthoCamera) {
          const factor = direction === 'in' ? 1.25 : 0.8;
          eng.orthoCamera.zoom = THREE.MathUtils.clamp(eng.orthoCamera.zoom * factor, 0.08, 20);
          eng.orthoCamera.updateProjectionMatrix();
        } else {
          const offset = cam.position.clone().sub(target);
          const dist = Math.max(0.01, offset.length());
          const factor = direction === 'in' ? 0.8 : 1.25;
          const nextDist = THREE.MathUtils.clamp(
            dist * factor,
            eng.orbit.minDistance,
            eng.orbit.maxDistance
          );
          offset.setLength(nextDist);
          cam.position.copy(target).add(offset);
        }
        eng.orbit.update();
        saveActivePanePose();
        eng.requestRender();
      },
      [saveActivePanePose]
    );

    const handleCopySelected = useCallback(() => {
      const eng = engineRef.current;
      if (!eng) return;
      const sources = eng.selectedObjs.length
        ? [...eng.selectedObjs]
        : eng.selectedObj
          ? [eng.selectedObj]
          : [];
      if (sources.length === 0) {
        onToastRef.current?.('Select an object to copy');
        return;
      }
      for (const old of copiedObjectsRef.current) {
        disposeObjectResources(old);
      }
      copiedObjectsRef.current = sources.map((src) => deepCloneStudioObject(src));
      pasteOffsetStepRef.current = 0;
      setHasClipboard(true);
      onToastRef.current?.(
        sources.length > 1 ? `Copied ${sources.length} objects` : `Copied ${sources[0].name}`
      );
    }, [deepCloneStudioObject]);

    const handlePasteCopied = useCallback(() => {
      const eng = engineRef.current;
      if (!eng) return;
      if (copiedObjectsRef.current.length === 0) {
        onToastRef.current?.('Clipboard is empty — copy an object first');
        return;
      }
      pushUndoSnapshot();
      pasteOffsetStepRef.current += 1;
      const shift = 0.8 * pasteOffsetStepRef.current;
      const pasted: THREE.Object3D[] = [];
      for (const src of copiedObjectsRef.current) {
        eng.objectCounter += 1;
        const clone = deepCloneStudioObject(src);
        clone.name = `${src.name} Copy`;
        clone.userData = {
          ...clone.userData,
          studioId: `obj3d_paste_${Date.now().toString(36)}_${eng.objectCounter}`,
        };
        clone.position.x += shift;
        clone.position.z += shift * 0.5;
        eng.userRoot.add(clone);
        pasted.push(clone);
      }
      eng.selectedObjs = pasted;
      eng.selectedObj = pasted[pasted.length - 1] || null;
      if (eng.selectedObj && gizmoMode !== 'select' && selectionLevelRef.current === 'object') {
        eng.transform.attach(eng.selectedObj);
      } else {
        eng.transform.detach();
      }
      eng.syncSelectionHelpers();
      syncSceneSummary();
      eng.requestRender();
      onToastRef.current?.(
        pasted.length > 1 ? `Pasted ${pasted.length} objects` : `Pasted ${pasted[0].name}`
      );
    }, [deepCloneStudioObject, gizmoMode, pushUndoSnapshot, syncSceneSummary]);

    // Exit Pan Mode on Escape
    useEffect(() => {
      if (!panMode) return;
      const onKey = (e: KeyboardEvent) => {
        if (e.key === 'Escape') {
          setPanMode(false);
          onToastRef.current?.('Exited Pan Mode');
        }
      };
      window.addEventListener('keydown', onKey);
      return () => window.removeEventListener('keydown', onKey);
    }, [panMode]);

    // Keyboard shortcuts inside 3D Modeling tab (Q/G/R/S gizmos, X/Y/Z axis lock, 1/2/3 edit modes, Ctrl+Z/Y, Ctrl+D, Alt+D, Del, F Fit, H Home, Numpad views)
    useEffect(() => {
      if (!visible) return;
      const onKeyDown = (e: KeyboardEvent) => {
        const tag = (e.target as HTMLElement)?.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
        const k = e.key.toLowerCase();

        // Undo / Redo
        if ((e.ctrlKey || e.metaKey) && k === 'z') {
          e.preventDefault();
          if (e.shiftKey) handleRedo();
          else handleUndo();
          return;
        }
        if ((e.ctrlKey || e.metaKey) && k === 'y') {
          e.preventDefault();
          handleRedo();
          return;
        }
        // Duplicate (Ctrl+D) & Instanced Clone (Alt+D)
        if ((e.ctrlKey || e.metaKey) && k === 'd') {
          e.preventDefault();
          handleDuplicateSelected(false);
          return;
        }
        if (e.altKey && k === 'd') {
          e.preventDefault();
          handleDuplicateSelected(true);
          return;
        }

        if (k === 'g') {
          setGizmoMode('translate');
        } else if (k === 'r') {
          setGizmoMode('rotate');
        } else if (k === 's' && !e.ctrlKey && !e.metaKey) {
          setGizmoMode('scale');
        } else if (k === 'q') {
          setGizmoMode('select');
          setAxisLock(null);
        } else if (k === 'i' && !e.ctrlKey && !e.metaKey && !e.altKey) {
          if (engineRef.current?.selectedObj) {
            e.preventDefault();
            startInsetModeRef.current?.(lastInsetOptsRef.current);
          }
        } else if (e.key === 'Enter' && insetSessionRef.current.active) {
          e.preventDefault();
          applyActiveInsetRef.current?.();
          return;
        } else if (e.key === 'Enter' && extrudeSessionRef.current.active) {
          e.preventDefault();
          applyActiveExtrudeRef.current?.();
          return;
        } else if (k === 'e' && !e.ctrlKey && !e.metaKey && !e.altKey) {
          if (engineRef.current?.selectedObj) {
            e.preventDefault();
            if (
              (selectionLevelRef.current === 'vertex' && selectedVertexIndicesRef.current.length > 0) ||
              (selectionLevelRef.current === 'edge' && selectedEdgeIndicesRef.current.length > 0)
            ) {
              runMeshEditRef.current?.('extrude', { amount: lastExtrudeDistRef.current });
            } else {
              startExtrudeModeRef.current?.({ amount: lastExtrudeDistRef.current });
            }
          }
        } else if ((k === 'x' || k === 'y' || k === 'z') && !e.ctrlKey && !e.metaKey && gizmoMode !== 'select') {
          const ax = k as 'x' | 'y' | 'z';
          const next = axisLockRef.current === ax ? null : ax;
          axisLockRef.current = next;
          setAxisLock(next);
          onToastRef.current?.(next ? `Axis lock: ${next.toUpperCase()}` : 'Axis lock cleared');
        } else if (e.key === 'F4') {
          e.preventDefault();
          const next = !edgedFacesRef.current;
          edgedFacesRef.current = next;
          setEdgedFaces(next);
          onToastRef.current?.(next ? 'Edged Faces ON (F4)' : 'Edged Faces OFF');
        } else if (k === '0' && !e.ctrlKey && !e.metaKey && e.code !== 'Numpad0') {
          setSelectionLevel('object');
          clearFaceSelectionInternal();
          onToastRef.current?.('Object Mode (0)');
        } else if (k === '1' && !e.ctrlKey && !e.metaKey && e.code !== 'Numpad1') {
          setSelectionLevel('vertex');
          onToastRef.current?.('1 – Vertex Sub-Object Mode');
        } else if (k === '2' && !e.ctrlKey && !e.metaKey && e.code !== 'Numpad2') {
          setSelectionLevel('edge');
          onToastRef.current?.('2 – Edge Sub-Object Mode');
        } else if (k === '3' && !e.ctrlKey && !e.metaKey && e.code !== 'Numpad3') {
          setSelectionLevel('border');
          onToastRef.current?.('3 – Border Mode (Open Edge Loops)');
        } else if (k === '4' && !e.ctrlKey && !e.metaKey && e.code !== 'Numpad4') {
          setSelectionLevel('face');
          onToastRef.current?.('4 – Polygon Mode: click any face to select/edit');
        } else if (k === '5' && !e.ctrlKey && !e.metaKey && e.code !== 'Numpad5') {
          setSelectionLevel('element');
          onToastRef.current?.('5 – Element Mode: click any connected shell');
        } else if (k === 'f' && !e.ctrlKey && !e.metaKey) {
          setCameraPreset('focus');
        } else if (k === 'h' && !e.ctrlKey && !e.metaKey) {
          setCameraPreset('se_iso');
        } else if (e.code === 'Numpad7') {
          e.preventDefault();
          setCameraPreset(e.ctrlKey ? 'bottom' : 'top');
        } else if (e.code === 'Numpad1') {
          e.preventDefault();
          setCameraPreset(e.ctrlKey ? 'back' : 'front');
        } else if (e.code === 'Numpad3') {
          e.preventDefault();
          setCameraPreset(e.ctrlKey ? 'left' : 'right');
        } else if (e.code === 'Numpad5') {
          e.preventDefault();
          handleChangeProjection(projection === 'perspective' ? 'orthographic' : 'perspective');
        } else if (e.key === 'Tab') {
          e.preventDefault();
          const next: SelectionLevel = selectionLevelRef.current === 'object' ? 'face' : 'object';
          selectionLevelRef.current = next;
          setSelectionLevel(next);
          onToastRef.current?.(
            next === 'face' ? 'Face Mode: click any face to apply material' : 'Object Mode'
          );
        } else if (e.key === 'Escape') {
          if (insetSessionRef.current.active) {
            cancelActiveInsetRef.current?.();
            return;
          }
          if (extrudeSessionRef.current.active) {
            cancelActiveExtrudeRef.current?.();
            return;
          }
          if (activeDrawShapeRef.current || drawPreviewRef.current) {
            const prev = drawPreviewRef.current;
            if (prev) {
              prev.mesh.parent?.remove(prev.mesh);
              prev.mesh.geometry?.dispose();
              const bg = prev.mesh.userData.baseGeometry as THREE.BufferGeometry | undefined;
              if (bg && bg !== prev.mesh.geometry) bg.dispose();
              drawPreviewRef.current = null;
            }
            setActiveDrawShape(null);
            onToastRef.current?.('Draw mode cancelled');
          } else if (axisLockRef.current) {
            setAxisLock(null);
            onToastRef.current?.('Axis lock cleared');
          } else if (selectionLevelRef.current !== 'object') {
            if (
              selectedFaceRef.current ||
              selectedVertexIndicesRef.current.length > 0 ||
              selectedEdgeIndicesRef.current.length > 0
            ) {
              clearFaceSelectionInternal();
            } else {
              setSelectionLevel('object');
            }
          }
        } else if (e.key === 'Delete' || e.key === 'Backspace') {
          const eng = engineRef.current;
          const targets = eng?.selectedObjs.length ? [...eng.selectedObjs] : eng?.selectedObj ? [eng.selectedObj] : [];
          if (targets.length > 0) {
            handleDeleteObjects(targets);
          }
        }
      };
      window.addEventListener('keydown', onKeyDown);
      return () => window.removeEventListener('keydown', onKeyDown);
    }, [
      visible,
      gizmoMode,
      projection,
      setCameraPreset,
      handleChangeProjection,
      handleUndo,
      handleRedo,
      handleDuplicateSelected,
      handleDeleteObjects,
      clearFaceSelectionInternal,
    ]);

    const addModifierToSelected = useCallback(
      (type: ModifierType) => {
        const eng = engineRef.current;
        if (!eng?.selectedObj) {
          onToastRef.current?.('Select a 3D object first to add a modifier');
          return;
        }
        const cur: ModifierItem[] = Array.isArray(eng.selectedObj.userData.modifiers)
          ? eng.selectedObj.userData.modifiers
          : [];
        const nextMod = createDefaultModifier(type);
        rebuildObjectWithModifiers(eng.selectedObj, [...cur, nextMod]);
        onToastRef.current?.(`Added ${MODIFIER_CATALOG.find((m) => m.type === type)?.label || type} modifier`);
      },
      [rebuildObjectWithModifiers]
    );

    const applyPresetToSelected = useCallback(
      (presetId: MaterialPresetId) => {
        const eng = engineRef.current;
        const preset = MATERIAL_PRESETS[presetId];
        if (!preset) return;

        const cleanPresetCfg: Material3DConfig = {
          ...preset.config,
          editorSlotId: null,
          customTrayId: null,
          customTextureUrl: null,
          customTextureName: null,
          normalMapUrl: null,
          normalMapName: null,
          roughnessMapUrl: null,
          roughnessMapName: null,
        };

        if (selectedFaceRef.current) {
          const faceLabel = selectedFaceRef.current.label;
          if (applyMaterialConfigToSelectedFace(cleanPresetCfg)) {
            onToastRef.current?.(`Applied ${preset.label} to ${faceLabel}`);
            return;
          }
        }

        if (!eng?.selectedObj) {
          onToastRef.current?.('Select a 3D object or face first to apply a material');
          return;
        }
        applyMaterialConfigToObject(eng.selectedObj, cleanPresetCfg);
        onToastRef.current?.(`Applied ${preset.label} material`);
      },
      [applyMaterialConfigToObject, applyMaterialConfigToSelectedFace]
    );



    const handleDeleteSelected = useCallback(() => {
      const eng = engineRef.current;
      const targets = eng?.selectedObjs.length ? [...eng.selectedObjs] : eng?.selectedObj ? [eng.selectedObj] : [];
      handleDeleteObjects(targets);
    }, [handleDeleteObjects]);

    const handleUpdateTransformNumeric = (
      kind: 'pos' | 'rot' | 'scale',
      axisIdx: 0 | 1 | 2,
      val: number
    ) => {
      const eng = engineRef.current;
      if (!eng?.selectedObj || !Number.isFinite(val)) return;
      const obj = eng.selectedObj;
      if (kind === 'pos') {
        const next = [obj.position.x, obj.position.y, obj.position.z];
        next[axisIdx] = val;
        obj.position.set(next[0], next[1], next[2]);
      } else if (kind === 'rot') {
        const next = [obj.rotation.x, obj.rotation.y, obj.rotation.z];
        next[axisIdx] = THREE.MathUtils.degToRad(val);
        obj.rotation.set(next[0], next[1], next[2]);
      } else {
        const clamped = Math.max(0.05, val);
        const next = [obj.scale.x, obj.scale.y, obj.scale.z];
        next[axisIdx] = clamped;
        obj.scale.set(next[0], next[1], next[2]);
      }
      obj.updateMatrixWorld(true);
      eng.syncSelectionHelpers();
      syncSceneSummary();
      eng.requestRender();
    };

    const handleUpdateDimensionNumeric = (
      axisIdx: 0 | 1 | 2 | 'xz' | 'xyz',
      targetDim: number,
      uniform = false
    ) => {
      const eng = engineRef.current;
      if (!eng?.selectedObj || !Number.isFinite(targetDim) || targetDim <= 0) return;
      const obj = eng.selectedObj;
      const baseSize = computeLocalBaseSize(obj);

      if (axisIdx === 'xyz') {
        const refRaw = Math.max(baseSize.x, baseSize.y, baseSize.z);
        if (refRaw <= 1e-5) return;
        const refAxis =
          baseSize.x >= baseSize.y && baseSize.x >= baseSize.z
            ? 'x'
            : baseSize.y >= baseSize.z
            ? 'y'
            : 'z';
        const prevAbs = Math.max(1e-5, Math.abs(obj.scale[refAxis] || 1));
        const nextAbs = Math.max(0.005, targetDim / refRaw);
        const ratio = nextAbs / prevAbs;
        obj.scale.set(
          Math.max(0.005, Math.abs(obj.scale.x) * ratio) * (obj.scale.x < 0 ? -1 : 1),
          Math.max(0.005, Math.abs(obj.scale.y) * ratio) * (obj.scale.y < 0 ? -1 : 1),
          Math.max(0.005, Math.abs(obj.scale.z) * ratio) * (obj.scale.z < 0 ? -1 : 1)
        );
      } else if (axisIdx === 'xz') {
        const rawX = baseSize.x;
        const rawZ = baseSize.z;
        if (rawX <= 1e-5 && rawZ <= 1e-5) return;
        const signX = obj.scale.x < 0 ? -1 : 1;
        const signZ = obj.scale.z < 0 ? -1 : 1;
        if (uniform) {
          const refRaw = Math.max(rawX, rawZ);
          const refScale = rawX >= rawZ ? obj.scale.x : obj.scale.z;
          const prevAbs = Math.max(1e-5, Math.abs(refScale || 1));
          const ratio = Math.max(0.005, targetDim / refRaw) / prevAbs;
          obj.scale.set(
            Math.max(0.005, Math.abs(obj.scale.x) * ratio) * signX,
            Math.max(0.005, Math.abs(obj.scale.y) * ratio) * (obj.scale.y < 0 ? -1 : 1),
            Math.max(0.005, Math.abs(obj.scale.z) * ratio) * signZ
          );
        } else {
          const nextX = rawX > 1e-5 ? Math.max(0.005, targetDim / rawX) * signX : obj.scale.x;
          const nextZ = rawZ > 1e-5 ? Math.max(0.005, targetDim / rawZ) * signZ : obj.scale.z;
          obj.scale.set(nextX, obj.scale.y, nextZ);
        }
      } else {
        const axisKey = axisIdx === 0 ? 'x' : axisIdx === 1 ? 'y' : 'z';
        const raw = baseSize[axisKey];
        if (raw <= 1e-5) return;

        const prevScaleAxis = obj.scale[axisKey] || 1;
        const prevAbs = Math.max(1e-5, Math.abs(prevScaleAxis));
        const sign = prevScaleAxis < 0 ? -1 : 1;
        const nextAbs = Math.max(0.005, targetDim / raw);

        if (uniform) {
          const ratio = nextAbs / prevAbs;
          obj.scale.set(
            Math.max(0.005, Math.abs(obj.scale.x) * ratio) * (obj.scale.x < 0 ? -1 : 1),
            Math.max(0.005, Math.abs(obj.scale.y) * ratio) * (obj.scale.y < 0 ? -1 : 1),
            Math.max(0.005, Math.abs(obj.scale.z) * ratio) * (obj.scale.z < 0 ? -1 : 1)
          );
        } else {
          const next: [number, number, number] = [obj.scale.x, obj.scale.y, obj.scale.z];
          next[axisIdx] = nextAbs * sign;
          obj.scale.set(next[0], next[1], next[2]);
        }
      }

      if (
        obj instanceof THREE.Mesh &&
        obj.userData.kind === 'cube' &&
        typeof obj.userData.boxRadius === 'number' &&
        obj.userData.boxRadius > 0.0005
      ) {
        applyBoxRadiusToObject(obj, obj.userData.boxRadius, true);
      }

      obj.updateMatrixWorld(true);
      eng.syncSelectionHelpers();
      syncSceneSummary();
      eng.requestRender();
    };

    const handleApplyModifierStack = useCallback(() => {
      const eng = engineRef.current;
      if (!eng?.selectedObj) return;
      pushUndoSnapshot();
      const obj = eng.selectedObj;
      if (obj instanceof THREE.Mesh && obj.userData.baseGeometry) {
        (obj.userData.baseGeometry as THREE.BufferGeometry).dispose();
        obj.userData.baseGeometry = obj.geometry.clone();
      } else if (obj instanceof THREE.Group) {
        obj.traverse((child) => {
          if (child instanceof THREE.Mesh && child.userData.baseGeometry) {
            (child.userData.baseGeometry as THREE.BufferGeometry).dispose();
            child.userData.baseGeometry = child.geometry.clone();
          }
        });
      }
      obj.userData.modifiers = [];
      eng.syncEditOverlays();
      syncSceneSummary();
      eng.requestRender();
      onToastRef.current?.(`Baked modifiers onto ${obj.name}`);
    }, [pushUndoSnapshot, syncSceneSummary]);

    const handleApplySingleModifier = useCallback(
      (modifierId: string) => {
        const eng = engineRef.current;
        if (!eng?.selectedObj) return;
        const obj = eng.selectedObj;
        const cur: ModifierItem[] = Array.isArray(obj.userData.modifiers)
          ? obj.userData.modifiers
          : [];
        const mod = cur.find((m) => m.id === modifierId);
        if (!mod) return;
        pushUndoSnapshot();
        const resolver = resolveBooleanTargetFor(obj);
        if (obj instanceof THREE.Mesh && obj.userData.baseGeometry) {
          const base = obj.userData.baseGeometry as THREE.BufferGeometry;
          const baked = applyModifierStackToGeometry(base, [mod], resolver);
          base.dispose();
          obj.userData.baseGeometry = baked;
        } else if (obj instanceof THREE.Group) {
          obj.traverse((child) => {
            if (child instanceof THREE.Mesh && child.userData.baseGeometry) {
              const base = child.userData.baseGeometry as THREE.BufferGeometry;
              const baked = applyModifierStackToGeometry(base, [mod], resolver);
              base.dispose();
              child.userData.baseGeometry = baked;
            }
          });
        }
        rebuildObjectWithModifiers(
          obj,
          cur.filter((m) => m.id !== modifierId)
        );
        onToastRef.current?.(`Baked ${MODIFIER_CATALOG.find((m) => m.type === mod.type)?.label || mod.type}`);
      },
      [pushUndoSnapshot, resolveBooleanTargetFor, rebuildObjectWithModifiers]
    );

    const handleRunMeshEdit = useCallback(
      (cmd: MeshEditCommand, opts?: MeshEditOptions) => {
        const eng = engineRef.current;
        const obj = eng?.selectedObj;
        if (!eng || !obj) {
          onToastRef.current?.('Select a 3D object first');
          return;
        }
        const mesh = getFirstEditableMesh(obj);
        if (!mesh || !mesh.geometry) {
          onToastRef.current?.('Selected object has no editable mesh geometry');
          return;
        }
        const sourceGeo: THREE.BufferGeometry =
          (mesh.userData.baseGeometry as THREE.BufferGeometry | undefined) || mesh.geometry;
        const faceTris =
          selectedFaceRef.current?.mesh === mesh ? selectedFaceRef.current.triIndices : undefined;
        const amount = opts?.amount ?? 0.22;
        const axis = opts?.axis ?? 'y';
        const ratio = opts?.ratio ?? 0.5;

        // Special non-destructive / object-spawning Edit Poly commands
        if (cmd === 'ring_select' || cmd === 'loop_select') {
          const allEdges = extractUniqueEdges(sourceGeo, 6);
          if (allEdges.length === 0) {
            onToastRef.current?.('No selectable edges found');
            return;
          }
          const picked: number[] = [];
          for (let i = 0; i < allEdges.length; i++) {
            const e = allEdges[i];
            const dir = new THREE.Vector3().subVectors(e.pB, e.pA).normalize();
            if (cmd === 'ring_select' && Math.abs(dir.y) > 0.6) picked.push(i);
            else if (cmd === 'loop_select' && Math.abs(dir.y) < 0.35) picked.push(i);
          }
          selectedEdgeIndicesRef.current = picked.length > 0 ? picked : allEdges.map((_, i) => i).slice(0, 60);
          setSelectedEdgeCount(selectedEdgeIndicesRef.current.length);
          selectionLevelRef.current = 'edge';
          setSelectionLevel('edge');
          eng.syncEditOverlays();
          eng.requestRender();
          onToastRef.current?.(
            `${cmd === 'ring_select' ? 'Ring' : 'Loop'} selected ${selectedEdgeIndicesRef.current.length} edges`
          );
          return;
        }

        if (cmd === 'create_shape_from_edges') {
          const edges = extractUniqueEdges(sourceGeo, 14);
          if (edges.length === 0) {
            onToastRef.current?.('No sharp edges found to extract');
            return;
          }
          pushUndoSnapshot();
          const lineCoords: number[] = [];
          for (const e of edges.slice(0, 2000)) {
            lineCoords.push(e.pA.x, e.pA.y, e.pA.z, e.pB.x, e.pB.y, e.pB.z);
          }
          const lineGeo = new THREE.BufferGeometry();
          lineGeo.setAttribute('position', new THREE.Float32BufferAttribute(lineCoords, 3));
          const lineMat = new THREE.LineBasicMaterial({ color: 0x3b82f6 });
          const shapeLine = new THREE.LineSegments(lineGeo, lineMat);
          eng.objectCounter += 1;
          shapeLine.name = `${obj.name} Edge Shape`;
          shapeLine.position.copy(obj.position);
          shapeLine.position.x += 1.8;
          shapeLine.rotation.copy(obj.rotation);
          shapeLine.scale.copy(obj.scale);
          shapeLine.userData.studioId = `edgeshape_${Date.now().toString(36)}_${eng.objectCounter}`;
          shapeLine.userData.kind = 'edge_shape';
          eng.userRoot.add(shapeLine);
          selectSceneObject(shapeLine);
          onToastRef.current?.(`Created shape from ${edges.length} edges`);
          return;
        }

        if (cmd === 'detach_element') {
          const tris = faceTris && faceTris.length > 0 ? faceTris : extractConnectedElements(sourceGeo)[0];
          if (!tris || tris.length === 0) {
            onToastRef.current?.('Select a polygon or element first');
            return;
          }
          const split = detachElementGeometry(sourceGeo, tris);
          if (!split) {
            onToastRef.current?.('Cannot detach the entire mesh (select fewer polygons/one element)');
            return;
          }
          pushUndoSnapshot();
          const oldBase = mesh.userData.baseGeometry as THREE.BufferGeometry | undefined;
          if (oldBase && oldBase !== mesh.geometry) oldBase.dispose();
          mesh.userData.baseGeometry = split.kept;
          if (mesh.geometry && mesh.geometry !== oldBase) mesh.geometry.dispose();
          mesh.geometry = split.kept.clone();

          eng.objectCounter += 1;
          const detMatCfg: Material3DConfig = obj.userData.materialConfig
            ? { ...obj.userData.materialConfig }
            : { ...DEFAULT_MATERIAL_CONFIG };
          const detMat = buildPhysicalMaterialFromConfig(detMatCfg, eng.isSoftwareGl, eng.maxAnisotropy);
          const detMesh = new THREE.Mesh(split.detached.clone(), detMat);
          detMesh.name = `${obj.name} Detached`;
          detMesh.castShadow = true;
          detMesh.receiveShadow = true;
          detMesh.position.copy(obj.position);
          detMesh.position.x += 0.9;
          detMesh.rotation.copy(obj.rotation);
          detMesh.scale.copy(obj.scale);
          detMesh.userData.studioId = `detached_${Date.now().toString(36)}_${eng.objectCounter}`;
          detMesh.userData.kind = 'editable_poly';
          detMesh.userData.isEditablePoly = true;
          detMesh.userData.baseGeometry = split.detached;
          detMesh.userData.modifiers = [];
          detMesh.userData.materialConfig = detMatCfg;
          eng.userRoot.add(detMesh);
          clearFaceSelectionInternal();
          selectSceneObject(detMesh);
          onToastRef.current?.(`Detached element into "${detMesh.name}"`);
          return;
        }

        // Gather live vertex & edge selections matching the active mesh
        const selVertPositions: THREE.Vector3[] = [];
        if (
          cachedEditVertsRef.current?.mesh === mesh &&
          selectedVertexIndicesRef.current.length > 0
        ) {
          const vp = cachedEditVertsRef.current.positions;
          for (const vi of selectedVertexIndicesRef.current) {
            if (vi * 3 + 2 < vp.length) {
              selVertPositions.push(new THREE.Vector3(vp[vi * 3], vp[vi * 3 + 1], vp[vi * 3 + 2]));
            }
          }
        }
        const selEdgeItems: { pA: THREE.Vector3; pB: THREE.Vector3 }[] = [];
        if (
          cachedEditEdgesRef.current?.mesh === mesh &&
          selectedEdgeIndicesRef.current.length > 0
        ) {
          const edList = cachedEditEdgesRef.current.edges;
          for (const ei of selectedEdgeIndicesRef.current) {
            const e = edList[ei];
            if (e) selEdgeItems.push({ pA: e.pA.clone(), pB: e.pB.clone() });
          }
        }
        const beforeFaceCount = getGeometryTriangleCount(sourceGeo);

        let edited: THREE.BufferGeometry;
        let nextInnerFaceSelection: { triIndices: number[]; label: string } | null = null;
        let customToast: string | null = null;
        switch (cmd) {
          case 'extrude': {
            lastExtrudeDistRef.current = amount;
            pushUndoSnapshot();
            if (selectionLevelRef.current === 'vertex' && selVertPositions.length > 0) {
              edited = extrudeVerticesGeometry(sourceGeo, selVertPositions, amount);
              customToast = `Extruded ${selVertPositions.length} vertex(es) (${amount >= 0 ? '+' : ''}${amount.toFixed(2)})`;
            } else if (selectionLevelRef.current === 'edge' && selEdgeItems.length > 0) {
              edited = extrudeEdgesGeometry(sourceGeo, selEdgeItems, amount);
              customToast = `Extruded ${selEdgeItems.length} edge(s) (${amount >= 0 ? '+' : ''}${amount.toFixed(2)})`;
            } else {
              const res = extrudeGeometryFacesDetailed(sourceGeo, faceTris ?? null, amount);
              res.previewGeometry.dispose();
              edited = res.geometry;
              if (res.capFaceIndices.length > 0) {
                nextInnerFaceSelection = {
                  triIndices: res.capFaceIndices,
                  label: `${res.capFaceIndices.length} extruded tris`,
                };
              }
              const dirLabel =
                amount < 0
                  ? res.capFaceIndices.length === 0
                    ? 'solid through-cut'
                    : 'solid cut'
                  : 'outward';
              customToast = `Extrude ${dirLabel} (${amount >= 0 ? '+' : ''}${amount.toFixed(2)}) on ${obj.name}`;
            }
            break;
          }
          case 'inset': {
            pushUndoSnapshot();
            const insetMode = opts?.insetMode ?? lastInsetOptsRef.current.insetMode ?? 'boundary';
            const rawInsetAmt = opts?.amount ?? lastInsetOptsRef.current.amount ?? 0.16;
            const insetAmount = Math.max(-2.5, Math.min(2.5, rawInsetAmt));
            const insetDepth = Number.isFinite(opts?.depth)
              ? (opts!.depth as number)
              : lastInsetOptsRef.current.depth ?? 0;
            lastInsetOptsRef.current = { amount: insetAmount, depth: insetDepth, insetMode };
            const res = insetGeometryFacesDetailed(sourceGeo, faceTris ?? null, insetAmount, {
              mode: insetMode,
              depth: insetDepth,
            });
            res.previewGeometry.dispose();
            edited = res.geometry;
            if (res.innerFaceIndices.length > 0) {
              nextInnerFaceSelection = {
                triIndices: res.innerFaceIndices,
                label:
                  insetAmount < 0
                    ? 'Inset Center Face'
                    : insetMode === 'individual'
                      ? 'Inset Inner Faces'
                      : 'Inset Inner Face',
              };
            }
            const dirLabel = insetAmount < 0 ? 'Outside' : 'Inside';
            const modeLabel = insetMode === 'individual' ? 'Individual' : 'Outer Boundary';
            const depthSuffix = Math.abs(insetDepth) > 0.0005 ? `, depth ${insetDepth.toFixed(2)}` : ', flat';
            customToast = nextInnerFaceSelection
              ? `Inset ${dirLabel} (${modeLabel}${depthSuffix}) — face selected! Press E or Extrude (−/+) for depth`
              : `Inset ${dirLabel} (${modeLabel}${depthSuffix}) on ${obj.name}`;
            break;
          }
          case 'loop_cut': {
            pushUndoSnapshot();
            edited = loopCutGeometry(sourceGeo, axis, ratio);
            const afterFaceCount = getGeometryTriangleCount(edited);
            customToast = `Cut (${axis.toUpperCase()} @ ${Math.round(ratio * 100)}%): ${beforeFaceCount} → ${afterFaceCount} faces`;
            break;
          }
          case 'connect':
            pushUndoSnapshot();
            edited = connectEdgesGeometry(sourceGeo);
            break;
          case 'chamfer':
          case 'bevel': {
            const bevWidth = Math.min(0.4, Math.max(0.01, opts?.amount ?? 0.08));
            const bevSegs = Math.max(1, Math.min(6, Math.round(opts?.segments ?? (cmd === 'chamfer' ? 1 : 2))));
            const res = bevelEditGeometryDetailed(sourceGeo, bevWidth, {
              segments: bevSegs,
              selectedEdges: selEdgeItems.length > 0 ? selEdgeItems : undefined,
            });
            if (res.beveledEdges === 0) {
              res.geometry.dispose();
              onToastRef.current?.(
                selEdgeItems.length > 0
                  ? 'Selected edges are not sharp corners — select sharp edges or switch to Object mode'
                  : 'No sharp edges found to bevel on this mesh'
              );
              return;
            }
            pushUndoSnapshot();
            edited = res.geometry;
            customToast = `Bevel (${res.beveledEdges} edges, w=${bevWidth.toFixed(2)}, ${bevSegs === 1 ? 'chamfer' : `${bevSegs} segs`}) on ${obj.name}`;
            break;
          }
          case 'merge_weld': {
            const weldMode = opts?.weldMode ?? 'distance';
            const weldThr = Math.max(0.002, opts?.weldThreshold ?? (opts?.amount ?? 0.08));
            if (weldMode === 'center' && selVertPositions.length < 2) {
              onToastRef.current?.('Select 2 or more vertices in Vertex mode to Weld At Center');
              return;
            }
            const res = mergeWeldGeometryDetailed(sourceGeo, weldThr, {
              mode: weldMode,
              selectedVertexPositions: selVertPositions.length >= 2 ? selVertPositions : undefined,
            });
            if (res.merged === 0) {
              res.geometry.dispose();
              onToastRef.current?.(
                `No vertices within ${weldThr.toFixed(3)} threshold (${res.beforeCount} verts)`
              );
              return;
            }
            pushUndoSnapshot();
            edited = res.geometry;
            const modeLbl = weldMode === 'center' ? 'At Center' : `By Dist ${weldThr.toFixed(2)}`;
            customToast = `Weld (${modeLbl}): ${res.beforeCount} → ${res.afterCount} verts (−${res.merged})`;
            break;
          }
          case 'break':
            pushUndoSnapshot();
            edited = breakVerticesGeometry(sourceGeo, 0.12);
            break;
          case 'flip_normals':
            pushUndoSnapshot();
            edited = flipNormalsGeometry(sourceGeo, faceTris ?? null);
            break;
          case 'delete_face': {
            if (!faceTris || faceTris.length === 0) {
              onToastRef.current?.('Select polygons in 4 – Polygon mode first');
              return;
            }
            pushUndoSnapshot();
            edited = deleteFacesGeometry(sourceGeo, faceTris);
            selectionLevelRef.current = 'border';
            setSelectionLevel('border');
            break;
          }
          case 'cap_border': {
            const capped = capBorderGeometry(sourceGeo);
            if (capped.cappedEdges === 0) {
              capped.geometry.dispose();
              onToastRef.current?.('No open border holes detected on this mesh');
              return;
            }
            pushUndoSnapshot();
            edited = capped.geometry;
            break;
          }
          case 'bridge_fill':
          default: {
            const bSegs = Math.max(1, Math.min(8, Math.round(opts?.segments ?? 1)));
            const bTwist = Math.round(opts?.twist ?? 0);
            const res = bridgeFillGeometryDetailed(sourceGeo, {
              selectedEdges: selEdgeItems.length >= 2 ? selEdgeItems : undefined,
              selectedFaceTris: faceTris && faceTris.length >= 2 ? faceTris : undefined,
              segments: bSegs,
              twist: bTwist,
            });
            if (!res.bridged) {
              res.geometry.dispose();
              onToastRef.current?.(
                'Select 2 separate faces, 2 edge loops, or delete 2 faces to Bridge'
              );
              return;
            }
            pushUndoSnapshot();
            edited = res.geometry;
            const kindLabel =
              res.mode === 'faces'
                ? 'Opposite Faces'
                : res.mode === 'edges'
                  ? 'Edge Loops'
                  : res.mode === 'holes'
                    ? 'Open Holes'
                    : 'Hole Cap';
            customToast = `Bridge (${kindLabel}${res.mode !== 'cap' ? `, ${bSegs} segs${bTwist ? `, twist ${bTwist}` : ''}` : ''}) on ${obj.name}`;
            break;
          }
        }

        const oldBase = mesh.userData.baseGeometry as THREE.BufferGeometry | undefined;
        if (oldBase && oldBase !== mesh.geometry) {
          oldBase.dispose();
        }
        const instGroupId = obj.userData.instanceGroupId;
        mesh.userData.baseGeometry = edited;
        if (mesh.geometry && mesh.geometry !== oldBase) {
          mesh.geometry.dispose();
        }
        mesh.geometry = edited.clone();
        if (edited.userData?.polyEdges) {
          mesh.geometry.userData.polyEdges = edited.userData.polyEdges;
        }
        if (edited.userData?.insetRegions) {
          mesh.geometry.userData.insetRegions = edited.userData.insetRegions;
        }

        const mods: ModifierItem[] = Array.isArray(obj.userData.modifiers) ? obj.userData.modifiers : [];
        if (mods.length > 0) {
          rebuildObjectWithModifiers(obj, mods);
        }

        // Propagate mesh edits to all linked instanced clones
        if (instGroupId) {
          const all = getAllSceneStudioObjects(eng.userRoot);
          for (const other of all) {
            if (other !== obj && other.userData.instanceGroupId === instGroupId) {
              const otherMesh = getFirstEditableMesh(other);
              if (otherMesh) {
                otherMesh.userData.baseGeometry = edited;
                otherMesh.geometry = mesh.geometry;
              }
            }
          }
        }

        if (nextInnerFaceSelection && mods.length === 0) {
          // Keep the newly created inner face(s) highlighted in Face mode so Extrude (-/+) works in one click!
          selectionLevelRef.current = 'face';
          setSelectionLevel('face');
          selectedFaceRef.current = {
            mesh,
            rootObj: obj,
            triIndices: nextInnerFaceSelection.triIndices,
            label: nextInnerFaceSelection.label,
          };
          setSelectedFaceLabel(nextInnerFaceSelection.label);
          setSelectedFaceCount(nextInnerFaceSelection.triIndices.length);
          setSelectedFaceMaterialConfig(null);
          eng.syncFaceHighlights();
        } else {
          clearFaceSelectionInternal();
        }
        selectedVertexIndicesRef.current = [];
        selectedEdgeIndicesRef.current = [];
        setSelectedVertexCount(0);
        setSelectedEdgeCount(0);
        cachedEditVertsRef.current = null;
        cachedEditEdgesRef.current = null;
        eng.syncEditOverlays();
        eng.syncSelectionHelpers();
        syncSceneSummary();
        eng.requestRender();
        onToastRef.current?.(customToast ?? `Applied ${cmd.replace('_', ' ')} on ${obj.name}`);
      },
      [pushUndoSnapshot, rebuildObjectWithModifiers, clearFaceSelectionInternal, syncSceneSummary, selectSceneObject]
    );

    const cancelActiveInset = useCallback(() => {
      insetDragRef.current.active = false;
      insetSessionRef.current.active = false;
      insetSessionRef.current.triIndices = [];
      setActiveInset(null);
      const eng = engineRef.current;
      if (eng) {
        eng.syncInsetPreview();
        eng.requestRender();
      }
      onToastRef.current?.('Inset cancelled');
    }, []);

    const updateActiveInset = useCallback((patch: { amount?: number; mode?: InsetMode; depth?: number }) => {
      const sess = insetSessionRef.current;
      if (!sess.active) return;
      if (typeof patch.amount === 'number' && Number.isFinite(patch.amount)) {
        sess.amount = Math.max(-2.5, Math.min(2.5, patch.amount));
      }
      if (patch.mode) sess.mode = patch.mode;
      if (typeof patch.depth === 'number' && Number.isFinite(patch.depth)) {
        sess.depth = Math.max(-1.0, Math.min(1.0, patch.depth));
      }
      lastInsetOptsRef.current = {
        amount: sess.amount,
        insetMode: sess.mode,
        depth: sess.depth,
      };
      setActiveInset((prev) =>
        prev
          ? {
              ...prev,
              amount: sess.amount,
              mode: sess.mode,
              depth: sess.depth,
            }
          : null
      );
      const eng = engineRef.current;
      if (eng) {
        eng.syncInsetPreview();
        eng.requestRender();
      }
    }, []);

    const applyActiveInset = useCallback(() => {
      const sess = insetSessionRef.current;
      if (!sess.active || !sess.mesh || !sess.rootObj || sess.triIndices.length === 0) {
        onToastRef.current?.('Select one or more faces first, then apply Inset');
        return;
      }
      const amt = sess.amount;
      const mode = sess.mode;
      const depth = sess.depth;
      const targetRoot = sess.rootObj;
      const targetMesh = sess.mesh;
      const targetTris = [...sess.triIndices];
      insetDragRef.current.active = false;
      insetSessionRef.current.active = false;
      setActiveInset(null);
      const eng = engineRef.current;
      if (eng) {
        eng.selectedObj = targetRoot;
        eng.selectedObjs = [targetRoot];
        selectedFaceRef.current = {
          mesh: targetMesh,
          rootObj: targetRoot,
          triIndices: targetTris,
          label: `${targetTris.length} tris selected`,
        };
        eng.syncInsetPreview();
      }
      if (Math.abs(amt) >= 0.0005 || Math.abs(depth) >= 0.0005) {
        handleRunMeshEdit('inset', { amount: amt, depth, insetMode: mode });
      } else {
        onToastRef.current?.('Inset offset is 0 — no geometry changed');
      }
    }, [handleRunMeshEdit]);

    const cancelActiveExtrude = useCallback(() => {
      extrudeDragRef.current.active = false;
      extrudeDragRef.current.dragged = false;
      extrudeSessionRef.current.active = false;
      extrudeSessionRef.current.triIndices = [];
      setActiveExtrude(null);
      const eng = engineRef.current;
      if (eng) {
        eng.syncExtrudePreview();
        eng.requestRender();
      }
      onToastRef.current?.('Face Extrude cancelled');
    }, []);

    const updateActiveExtrude = useCallback((patch: { amount?: number }) => {
      const sess = extrudeSessionRef.current;
      if (!sess.active) return;
      if (typeof patch.amount === 'number' && Number.isFinite(patch.amount)) {
        sess.amount = Math.max(-3.0, Math.min(3.0, patch.amount));
      }
      lastExtrudeDistRef.current = sess.amount;
      setActiveExtrude((prev) => (prev ? { ...prev, amount: sess.amount } : null));
      const eng = engineRef.current;
      if (eng) {
        eng.syncExtrudePreview();
        eng.requestRender();
      }
    }, []);

    const applyActiveExtrude = useCallback(() => {
      const sess = extrudeSessionRef.current;
      if (!sess.active || !sess.mesh || !sess.rootObj || sess.triIndices.length === 0) {
        onToastRef.current?.('Select one or more faces first, then apply Face Extrude');
        return;
      }
      const amt = sess.amount;
      const targetRoot = sess.rootObj;
      const targetMesh = sess.mesh;
      const targetTris = [...sess.triIndices];
      extrudeDragRef.current.active = false;
      extrudeDragRef.current.dragged = false;
      extrudeSessionRef.current.active = false;
      setActiveExtrude(null);
      const eng = engineRef.current;
      if (eng) {
        eng.selectedObj = targetRoot;
        eng.selectedObjs = [targetRoot];
        selectedFaceRef.current = {
          mesh: targetMesh,
          rootObj: targetRoot,
          triIndices: targetTris,
          label: `${targetTris.length} tris selected`,
        };
        eng.syncExtrudePreview();
      }
      if (Math.abs(amt) >= 0.0005) {
        handleRunMeshEdit('extrude', { amount: amt });
      } else {
        onToastRef.current?.('Extrude distance is 0 — no geometry changed');
      }
    }, [handleRunMeshEdit]);

    const startExtrudeMode = useCallback((opts?: MeshEditOptions) => {
      const eng = engineRef.current;
      const obj = eng?.selectedObj;
      if (!eng || !obj) {
        onToastRef.current?.('Select a 3D object first to use Face Extrude');
        return;
      }
      const mesh = getFirstEditableMesh(obj);
      if (!mesh || !mesh.geometry) {
        onToastRef.current?.('Selected object has no editable mesh geometry');
        return;
      }
      // Cancel Inset if active so only one interactive face tool runs at a time
      if (insetSessionRef.current.active) {
        insetDragRef.current.active = false;
        insetSessionRef.current.active = false;
        insetSessionRef.current.triIndices = [];
        setActiveInset(null);
        eng.syncInsetPreview();
      }
      const nextAmount = Number.isFinite(opts?.amount)
        ? (opts!.amount as number)
        : lastExtrudeDistRef.current ?? 0.35;

      // Switch straight to Face mode so user can click 1+ faces immediately
      selectionLevelRef.current = 'face';
      setSelectionLevel('face');

      const existingFace = selectedFaceRef.current?.mesh === mesh ? selectedFaceRef.current.triIndices : [];
      extrudeSessionRef.current = {
        active: true,
        amount: nextAmount,
        mesh,
        rootObj: obj,
        triIndices: existingFace,
      };
      setActiveExtrude({
        amount: nextAmount,
        faceCount: existingFace.length,
        objectName: obj.name || 'Object',
      });
      eng.syncExtrudePreview();
      eng.syncFaceHighlights();
      eng.requestRender();
      onToastRef.current?.(
        existingFace.length > 0
          ? 'Face Extrude active — drag on viewport or adjust value on right (Enter = Apply, Esc = Cancel)'
          : 'Face Extrude active — click a face to select, then drag to extrude (Shift+Click for multi-face)'
      );
    }, []);

    const startInsetMode = useCallback((opts?: MeshEditOptions) => {
      const eng = engineRef.current;
      const obj = eng?.selectedObj;
      if (!eng || !obj) {
        onToastRef.current?.('Select a 3D object first to use Inset');
        return;
      }
      const mesh = getFirstEditableMesh(obj);
      if (!mesh || !mesh.geometry) {
        onToastRef.current?.('Selected object has no editable mesh geometry');
        return;
      }
      // Cancel Face Extrude if active so only one interactive face tool runs at a time
      if (extrudeSessionRef.current.active) {
        extrudeDragRef.current.active = false;
        extrudeDragRef.current.dragged = false;
        extrudeSessionRef.current.active = false;
        extrudeSessionRef.current.triIndices = [];
        setActiveExtrude(null);
        eng.syncExtrudePreview();
      }
      const nextMode: InsetMode = opts?.insetMode ?? lastInsetOptsRef.current.insetMode ?? 'boundary';
      const nextAmount = Number.isFinite(opts?.amount)
        ? (opts!.amount as number)
        : lastInsetOptsRef.current.amount ?? 0.16;
      const nextDepth = Number.isFinite(opts?.depth)
        ? (opts!.depth as number)
        : lastInsetOptsRef.current.depth ?? 0;

      // Switch straight to Face mode so user can click 1+ faces immediately
      selectionLevelRef.current = 'face';
      setSelectionLevel('face');

      const existingFace = selectedFaceRef.current?.mesh === mesh ? selectedFaceRef.current.triIndices : [];
      insetSessionRef.current = {
        active: true,
        amount: nextAmount,
        mode: nextMode,
        depth: nextDepth,
        mesh,
        rootObj: obj,
        triIndices: existingFace,
      };
      setActiveInset({
        amount: nextAmount,
        mode: nextMode,
        depth: nextDepth,
        faceCount: existingFace.length,
        objectName: obj.name || 'Object',
      });
      eng.syncInsetPreview();
      eng.syncFaceHighlights();
      eng.requestRender();
      onToastRef.current?.(
        existingFace.length > 0
          ? 'Inset active — drag on viewport or adjust value on right (Enter = Apply, Esc = Cancel)'
          : 'Inset active — click one or more faces (Shift+Click for multi-face)'
      );
    }, []);

    useEffect(() => {
      runMeshEditRef.current = (cmd, opts) => {
        if (cmd === 'inset') {
          startInsetMode(opts);
        } else if (
          cmd === 'extrude' &&
          !(
            (selectionLevelRef.current === 'vertex' && selectedVertexIndicesRef.current.length > 0) ||
            (selectionLevelRef.current === 'edge' && selectedEdgeIndicesRef.current.length > 0)
          )
        ) {
          startExtrudeMode(opts);
        } else {
          handleRunMeshEdit(cmd, opts);
        }
      };
      applyActiveInsetRef.current = applyActiveInset;
      cancelActiveInsetRef.current = cancelActiveInset;
      startInsetModeRef.current = startInsetMode;
      applyActiveExtrudeRef.current = applyActiveExtrude;
      cancelActiveExtrudeRef.current = cancelActiveExtrude;
      startExtrudeModeRef.current = startExtrudeMode;
    }, [
      handleRunMeshEdit,
      applyActiveInset,
      cancelActiveInset,
      startInsetMode,
      applyActiveExtrude,
      cancelActiveExtrude,
      startExtrudeMode,
    ]);

    const handleSetPivot = useCallback(
      (target: PivotTarget) => {
        const eng = engineRef.current;
        const obj = eng?.selectedObj;
        if (!eng || !obj) {
          onToastRef.current?.('Select a 3D object first');
          return;
        }
        const mesh = getFirstEditableMesh(obj);
        if (!mesh || !mesh.geometry) return;
        pushUndoSnapshot();
        const baseGeo = (mesh.userData.baseGeometry as THREE.BufferGeometry) || mesh.geometry;
        baseGeo.computeBoundingBox();
        const bb = baseGeo.boundingBox;
        const pivotLocal = new THREE.Vector3();
        if (target === 'cursor') {
          pivotLocal.copy(obj.worldToLocal(cursorPosRef.current.clone()));
        } else if (bb) {
          bb.getCenter(pivotLocal);
          if (target === 'bottom') {
            pivotLocal.y = bb.min.y;
          }
        }
        const shiftLocal = pivotLocal.clone().negate();
        const shiftedBase = shiftGeometryOrigin(baseGeo, shiftLocal);
        if (mesh.userData.baseGeometry && mesh.userData.baseGeometry !== mesh.geometry) {
          (mesh.userData.baseGeometry as THREE.BufferGeometry).dispose();
        }
        mesh.userData.baseGeometry = shiftedBase;
        mesh.geometry.dispose();
        mesh.geometry = shiftedBase.clone();
        const worldDelta = pivotLocal.clone().multiply(obj.scale).applyQuaternion(obj.quaternion);
        obj.position.add(worldDelta);
        const mods: ModifierItem[] = Array.isArray(obj.userData.modifiers) ? obj.userData.modifiers : [];
        if (mods.length > 0) rebuildObjectWithModifiers(obj, mods);
        obj.updateMatrixWorld(true);
        eng.syncSelectionHelpers();
        eng.syncEditOverlays();
        syncSceneSummary();
        eng.requestRender();
        onToastRef.current?.(`Set origin to ${target === 'bottom' ? 'Bottom-Center' : target === 'cursor' ? '3D Cursor' : 'Center'}`);
      },
      [pushUndoSnapshot, rebuildObjectWithModifiers, syncSceneSummary]
    );

    const handleSetParent = useCallback(
      (childId: string, parentId: string | null) => {
        const eng = engineRef.current;
        if (!eng) return;
        const child = findStudioObjectById(eng.userRoot, childId);
        if (!child) return;
        const nextParent = parentId ? findStudioObjectById(eng.userRoot, parentId) : eng.userRoot;
        if (!nextParent || nextParent === child) return;
        // Prevent cyclic parenting
        let walk: THREE.Object3D | null = nextParent;
        while (walk) {
          if (walk === child) {
            onToastRef.current?.('Cannot parent an object to its own descendant');
            return;
          }
          walk = walk.parent;
        }
        nextParent.attach(child);
        syncSceneSummary();
        eng.syncSelectionHelpers();
        eng.requestRender();
        onToastRef.current?.(
          parentId ? `Parented "${child.name}" to "${nextParent.name}"` : `Unparented "${child.name}"`
        );
      },
      [syncSceneSummary]
    );

    const handleGroupSelected = useCallback(() => {
      const eng = engineRef.current;
      if (!eng) return;
      const targets = eng.selectedObjs.length ? [...eng.selectedObjs] : eng.selectedObj ? [eng.selectedObj] : [];
      if (targets.length === 0) {
        onToastRef.current?.('Select one or more objects to group');
        return;
      }
      eng.objectCounter += 1;
      const grp = new THREE.Group();
      grp.name = `Group ${eng.objectCounter}`;
      grp.userData.studioId = `obj3d_grp_${Date.now().toString(36)}_${eng.objectCounter}`;
      grp.userData.kind = 'group';
      grp.userData.modifiers = [];
      grp.userData.materialConfig = { ...DEFAULT_MATERIAL_CONFIG };
      _box3.makeEmpty();
      for (const t of targets) {
        _box3.expandByObject(t);
      }
      if (!_box3.isEmpty()) {
        _box3.getCenter(_centerVec);
        grp.position.copy(_centerVec);
      }
      eng.userRoot.add(grp);
      grp.updateMatrixWorld(true);
      for (const t of targets) {
        grp.attach(t);
      }
      selectSceneObject(grp);
      onToastRef.current?.(`Grouped ${targets.length} object(s) into ${grp.name}`);
    }, [selectSceneObject]);

    const handleToggleVisibility = useCallback(
      (id: string) => {
        const eng = engineRef.current;
        if (!eng) return;
        const obj = findStudioObjectById(eng.userRoot, id);
        if (!obj) return;
        obj.visible = !obj.visible;
        if (!obj.visible && eng.selectedObj === obj) {
          eng.transform.detach();
        }
        syncSceneSummary();
        eng.syncSelectionHelpers();
        eng.requestRender();
      },
      [syncSceneSummary]
    );

    const handleToggleLock = useCallback(
      (id: string) => {
        const eng = engineRef.current;
        if (!eng) return;
        const obj = findStudioObjectById(eng.userRoot, id);
        if (!obj) return;
        obj.userData.locked = !obj.userData.locked;
        if (obj.userData.locked && eng.selectedObj === obj) {
          eng.transform.detach();
        } else if (!obj.userData.locked && eng.selectedObj === obj && gizmoMode !== 'select') {
          eng.transform.attach(obj);
        }
        syncSceneSummary();
        eng.requestRender();
      },
      [gizmoMode, syncSceneSummary]
    );

    const handleRenameObject = useCallback(
      (id: string, name: string) => {
        const eng = engineRef.current;
        if (!eng) return;
        const obj = findStudioObjectById(eng.userRoot, id);
        if (!obj || !name.trim()) return;
        obj.name = name.trim();
        syncSceneSummary();
      },
      [syncSceneSummary]
    );

    // Phase 6: Dynamic Lights
    const handleAddLight = useCallback(
      (kind: Light3DKind) => {
        const eng = engineRef.current;
        if (!eng) return;
        const id = `light_${Date.now().toString(36)}_${eng.dynamicLights.length + 1}`;
        const label =
          kind === 'point'
            ? 'Point Light'
            : kind === 'spot'
            ? 'Spot Light'
            : kind === 'directional'
            ? 'Sun Light'
            : 'Area Light';
        const color = kind === 'spot' ? '#fff7ed' : kind === 'directional' ? '#fffbeb' : '#ffffff';
        const intensity = kind === 'area' ? 2.8 : kind === 'point' ? 12 : kind === 'spot' ? 18 : 2.2;
        const pos: [number, number, number] =
          kind === 'directional' ? [4, 7, 4] : kind === 'spot' ? [3, 5, 3] : [2.5, 3.8, 2.5];

        let light: THREE.Light;
        let helper: THREE.Object3D | null = null;
        if (kind === 'point') {
          const pl = new THREE.PointLight(color, intensity, 25, 2);
          pl.position.set(pos[0], pos[1], pos[2]);
          light = pl;
          helper = new THREE.PointLightHelper(pl, 0.25);
        } else if (kind === 'spot') {
          const sl = new THREE.SpotLight(color, intensity, 30, Math.PI / 5, 0.4, 2);
          sl.position.set(pos[0], pos[1], pos[2]);
          sl.target.position.set(0, 0.6, 0);
          eng.lightsGroup.add(sl.target);
          light = sl;
          helper = new THREE.SpotLightHelper(sl);
        } else if (kind === 'area' && !eng.isSoftwareGl) {
          const al = new THREE.RectAreaLight(color, intensity, 3.2, 2.2);
          al.position.set(pos[0], pos[1], pos[2]);
          al.lookAt(0, 0.6, 0);
          light = al;
        } else {
          const dl = new THREE.DirectionalLight(color, kind === 'area' ? 1.5 : intensity);
          dl.position.set(pos[0], pos[1], pos[2]);
          light = dl;
          helper = new THREE.DirectionalLightHelper(dl, 0.45);
        }

        eng.lightsGroup.add(light);
        if (helper) eng.lightsGroup.add(helper);
        const rec: DynamicLightRecord = {
          id,
          name: `${label} ${eng.dynamicLights.length + 1}`,
          kind,
          color,
          intensity,
          position: pos,
          visible: true,
          locked: false,
          castShadow: false,
          light,
          helper,
        };
        eng.dynamicLights.push(rec);
        setSelectedLightId(id);
        syncLightsSummary();
        eng.requestRender();
        onToastRef.current?.(`Added ${rec.name}`);
      },
      [syncLightsSummary]
    );

    const handleUpdateLight = useCallback(
      (id: string, patch: Partial<SceneLightSummary>) => {
        const eng = engineRef.current;
        if (!eng) return;
        const rec = eng.dynamicLights.find((l) => l.id === id);
        if (!rec) return;
        if (patch.name !== undefined) rec.name = patch.name;
        if (patch.color !== undefined) {
          rec.color = patch.color;
          rec.light.color.set(patch.color);
        }
        if (patch.intensity !== undefined) {
          rec.intensity = patch.intensity;
          rec.light.intensity = patch.intensity;
        }
        if (patch.position !== undefined) {
          rec.position = [...patch.position] as [number, number, number];
          rec.light.position.set(patch.position[0], patch.position[1], patch.position[2]);
          if (rec.light instanceof THREE.RectAreaLight) {
            rec.light.lookAt(0, 0.6, 0);
          }
          if (rec.helper && typeof (rec.helper as any).update === 'function') {
            (rec.helper as any).update();
          }
        }
        if (patch.visible !== undefined) {
          rec.visible = patch.visible;
          rec.light.visible = patch.visible;
          if (rec.helper) rec.helper.visible = patch.visible;
        }
        if (patch.locked !== undefined) rec.locked = patch.locked;
        if (patch.castShadow !== undefined && !eng.isSoftwareGl) {
          rec.castShadow = patch.castShadow;
          rec.light.castShadow = patch.castShadow;
        }
        syncLightsSummary();
        eng.requestRender();
      },
      [syncLightsSummary]
    );

    const handleDeleteLight = useCallback(
      (id: string) => {
        const eng = engineRef.current;
        if (!eng) return;
        const idx = eng.dynamicLights.findIndex((l) => l.id === id);
        if (idx < 0) return;
        const rec = eng.dynamicLights[idx];
        if (rec.light instanceof THREE.SpotLight) {
          eng.lightsGroup.remove(rec.light.target);
        }
        eng.lightsGroup.remove(rec.light);
        if (rec.helper) {
          eng.lightsGroup.remove(rec.helper);
          if (typeof (rec.helper as any).dispose === 'function') (rec.helper as any).dispose();
        }
        eng.dynamicLights.splice(idx, 1);
        if (selectedLightId === id) setSelectedLightId(null);
        syncLightsSummary();
        eng.requestRender();
        onToastRef.current?.(`Removed ${rec.name}`);
      },
      [selectedLightId, syncLightsSummary]
    );

    // Phase 6: Environment Presets & HDRI Upload
    const handleChangeEnvPreset = useCallback(
      (preset: EnvironmentPresetId) => {
        const eng = engineRef.current;
        if (!eng || preset === 'custom_hdri') return;
        setEnvPreset(preset);
        setHdriName(null);
        const raw = createProceduralEnvEquirect(preset);
        if (!raw) return;
        const pmrem = new THREE.PMREMGenerator(eng.renderer);
        pmrem.compileEquirectangularShader();
        const envRT = pmrem.fromEquirectangular(raw);
        pmrem.dispose();
        if (eng.currentRawEnvTex) eng.currentRawEnvTex.dispose();
        if (eng.currentEnvTex) eng.currentEnvTex.dispose();
        eng.currentRawEnvTex = raw;
        eng.currentEnvTex = envRT.texture;
        eng.scene.environment = envRT.texture;
        if (envShowBackground) {
          eng.scene.background = envRT.texture;
          eng.scene.backgroundBlurriness = envBlur;
          eng.scene.fog = null;
        }
        eng.requestRender();
        onToastRef.current?.(`Environment: ${preset.replace('_', ' ')}`);
      },
      [envShowBackground, envBlur]
    );

    const handleUploadHdri = useCallback(
      (file: File) => {
        const eng = engineRef.current;
        if (!eng) return;
        const url = URL.createObjectURL(file);
        const loader = new RGBELoader();
        loader.load(
          url,
          (hdrTex) => {
            hdrTex.mapping = THREE.EquirectangularReflectionMapping;
            const pmrem = new THREE.PMREMGenerator(eng.renderer);
            pmrem.compileEquirectangularShader();
            const envRT = pmrem.fromEquirectangular(hdrTex);
            pmrem.dispose();
            URL.revokeObjectURL(url);
            if (eng.currentRawEnvTex) eng.currentRawEnvTex.dispose();
            if (eng.currentEnvTex) eng.currentEnvTex.dispose();
            eng.currentRawEnvTex = hdrTex;
            eng.currentEnvTex = envRT.texture;
            eng.scene.environment = envRT.texture;
            setEnvPreset('custom_hdri');
            setHdriName(file.name);
            setEnvShowBackground(true);
            eng.scene.background = envRT.texture;
            eng.scene.backgroundBlurriness = envBlur;
            eng.scene.fog = null;
            eng.requestRender();
            onToastRef.current?.(`Loaded HDRI: ${file.name}`);
          },
          undefined,
          () => {
            URL.revokeObjectURL(url);
            onToastRef.current?.('Failed to parse .HDR file');
          }
        );
      },
      [envBlur]
    );

    const handleRenderPng = useCallback(
      (width: number, height: number, transparent: boolean) => {
        const eng = engineRef.current;
        if (!eng) return;
        const container = mountRef.current;
        const prevW = container?.clientWidth || eng.renderer.domElement.width;
        const prevH = container?.clientHeight || eng.renderer.domElement.height;
        const prevPR = eng.renderer.getPixelRatio();
        const prevBg = eng.scene.background;
        const prevFog = eng.scene.fog;
        const prevAlpha = eng.renderer.getClearAlpha();
        const prevHelperVisible = eng.transform.getHelper().visible;
        const prevGridVisible = eng.grid.visible;
        const prevAxesVisible = eng.axes.visible;
        const prevSelHelpersVisible = eng.selectionHelpers.visible;
        const prevFaceHighlightVisible = eng.faceHighlightGroup.visible;
        const prevEditVisible = eng.editOverlayGroup.visible;
        const prevCursorVisible = eng.cursor3DGroup.visible;

        eng.transform.getHelper().visible = false;
        eng.grid.visible = false;
        eng.axes.visible = false;
        eng.selectionHelpers.visible = false;
        eng.faceHighlightGroup.visible = false;
        eng.editOverlayGroup.visible = false;
        eng.cursor3DGroup.visible = false;

        if (transparent) {
          eng.scene.background = null;
          eng.scene.fog = null;
          eng.renderer.setClearAlpha(0);
        }

        eng.renderer.setScissorTest(false);
        eng.renderer.setPixelRatio(1);
        eng.renderer.setSize(width, height, false);
        eng.renderer.setViewport(0, 0, width, height);
        const prevAspect = eng.perspCamera.aspect;
        eng.perspCamera.aspect = width / Math.max(1, height);
        eng.perspCamera.updateProjectionMatrix();
        if (eng.composer && cameraSettingsRef.current.dofEnabled && !eng.isSoftwareGl) {
          eng.composer.setSize(width, height);
          eng.composer.render();
        } else {
          eng.renderer.render(eng.scene, eng.camera);
        }
        const url = eng.renderer.domElement.toDataURL('image/png');

        // Restore viewport
        eng.perspCamera.aspect = prevAspect;
        eng.perspCamera.updateProjectionMatrix();
        eng.renderer.setPixelRatio(prevPR);
        eng.renderer.setSize(Math.max(1, prevW), Math.max(1, prevH), true);
        if (eng.composer && !eng.isSoftwareGl) eng.composer.setSize(Math.max(1, prevW), Math.max(1, prevH));
        eng.scene.background = prevBg;
        eng.scene.fog = prevFog;
        eng.renderer.setClearAlpha(prevAlpha);
        eng.transform.getHelper().visible = prevHelperVisible;
        eng.grid.visible = prevGridVisible;
        eng.axes.visible = prevAxesVisible;
        eng.selectionHelpers.visible = prevSelHelpersVisible;
        eng.faceHighlightGroup.visible = prevFaceHighlightVisible;
        eng.editOverlayGroup.visible = prevEditVisible;
        eng.cursor3DGroup.visible = prevCursorVisible;
        eng.requestRender();

        const a = document.createElement('a');
        a.href = url;
        a.download = `nuradraw-3d-render-${width}x${height}${transparent ? '-transparent' : ''}.png`;
        a.click();
        onToastRef.current?.(`Rendered ${width}×${height}${transparent ? ' transparent' : ''} PNG`);
      },
      []
    );

    const handleSnapshotTo2D = () => {
      const eng = engineRef.current;
      if (!eng) return;
      const prevHelperVisible = eng.transform.getHelper().visible;
      const prevGridVisible = eng.grid.visible;
      const prevAxesVisible = eng.axes.visible;
      const prevSelHelpersVisible = eng.selectionHelpers.visible;
      const prevFaceHighlightVisible = eng.faceHighlightGroup.visible;
      const prevEditVisible = eng.editOverlayGroup.visible;
      const prevCursorVisible = eng.cursor3DGroup.visible;
      eng.transform.getHelper().visible = false;
      eng.grid.visible = false;
      eng.axes.visible = false;
      eng.selectionHelpers.visible = false;
      eng.faceHighlightGroup.visible = false;
      eng.editOverlayGroup.visible = false;
      eng.cursor3DGroup.visible = false;
      eng.renderer.setScissorTest(false);
      const sw = Math.max(1, eng.renderer.domElement.clientWidth || 1);
      const sh = Math.max(1, eng.renderer.domElement.clientHeight || 1);
      eng.renderer.setViewport(0, 0, sw, sh);
      eng.renderer.render(eng.scene, eng.camera);
      const dataUrl = eng.renderer.domElement.toDataURL('image/png');
      eng.transform.getHelper().visible = prevHelperVisible;
      eng.grid.visible = prevGridVisible;
      eng.axes.visible = prevAxesVisible;
      eng.selectionHelpers.visible = prevSelHelpersVisible;
      eng.faceHighlightGroup.visible = prevFaceHighlightVisible;
      eng.editOverlayGroup.visible = prevEditVisible;
      eng.cursor3DGroup.visible = prevCursorVisible;
      eng.requestRender();
      onRenderSnapshotTo2D?.(dataUrl);
    };

    const handleExportModel = useCallback(
      (fmt: 'obj' | 'stl' | 'glb' | 'gltf' | 'png') => {
        const eng = engineRef.current;
        if (!eng) return;
        if (fmt === 'png') {
          handleRenderPng(1920, 1080, false);
          return;
        }
        const target = eng.selectedObj || eng.userRoot;
        const baseName = (target.name || 'model').replace(/\s+/g, '_');

        if (fmt === 'obj') {
          const exporter = new OBJExporter();
          const text = exporter.parse(target);
          const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = `${baseName}.obj`;
          a.click();
          URL.revokeObjectURL(url);
          onToastRef.current?.('Exported Wavefront .OBJ mesh');
        } else if (fmt === 'stl') {
          const exporter = new STLExporter();
          const stl = exporter.parse(target, { binary: false });
          const blob = new Blob([stl], { type: 'model/stl' });
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = `${baseName}.stl`;
          a.click();
          URL.revokeObjectURL(url);
          onToastRef.current?.('Exported .STL 3D print mesh');
        } else {
          const exporter = new GLTFExporter();
          const binary = fmt === 'glb';
          exporter.parse(
            target,
            (result) => {
              const blob = binary
                ? new Blob([result as ArrayBuffer], { type: 'model/gltf-binary' })
                : new Blob([JSON.stringify(result, null, 2)], { type: 'model/gltf+json' });
              const url = URL.createObjectURL(blob);
              const a = document.createElement('a');
              a.href = url;
              a.download = `${baseName}.${fmt}`;
              a.click();
              URL.revokeObjectURL(url);
              onToastRef.current?.(`Exported .${fmt.toUpperCase()} scene`);
            },
            () => {
              onToastRef.current?.(`Failed to export .${fmt.toUpperCase()}`);
            },
            { binary }
          );
        }
      },
      [handleRenderPng]
    );

    const handleImport3DFile = useCallback(
      (file: File) => {
        const eng = engineRef.current;
        if (!eng) return;
        const ext = file.name.split('.').pop()?.toLowerCase() || '';
        const url = URL.createObjectURL(file);

        const attachImported = (rootObj: THREE.Object3D) => {
          eng.objectCounter += 1;
          rootObj.name = file.name.replace(/\.[^.]+$/, '') || `Imported ${eng.objectCounter}`;
          rootObj.userData.studioId = `obj3d_imp_${Date.now().toString(36)}_${eng.objectCounter}`;
          rootObj.userData.kind = 'imported';
          rootObj.userData.modifiers = [];
          rootObj.userData.materialConfig = { ...MATERIAL_PRESETS.satin_plastic.config };

          rootObj.traverse((child) => {
            if (child instanceof THREE.Mesh) {
              child.castShadow = true;
              child.receiveShadow = true;
              if (child.geometry) {
                if (!child.geometry.getAttribute('normal')) child.geometry.computeVertexNormals();
                child.userData.baseGeometry = child.geometry.clone();
              }
              if (!child.material) {
                child.material = buildPhysicalMaterialFromConfig(
                  MATERIAL_PRESETS.satin_plastic.config,
                  eng.isSoftwareGl,
                  eng.maxAnisotropy
                );
              }
            }
          });

          // Normalize imported model scale so huge CAD exports fit comfortably in viewport
          _box3.setFromObject(rootObj);
          if (!_box3.isEmpty()) {
            _box3.getSize(_sizeVec);
            const maxDim = Math.max(_sizeVec.x, _sizeVec.y, _sizeVec.z);
            if (maxDim > 6 || maxDim < 0.2) {
              const s = 2.2 / Math.max(0.001, maxDim);
              rootObj.scale.multiplyScalar(s);
            }
          }
          placeObjectOnGround(rootObj);
          eng.userRoot.add(rootObj);
          selectSceneObject(rootObj);
          onToastRef.current?.(`Imported "${file.name}"`);
        };

        if (ext === 'obj') {
          new OBJLoader().load(
            url,
            (obj) => {
              URL.revokeObjectURL(url);
              attachImported(obj);
            },
            undefined,
            () => {
              URL.revokeObjectURL(url);
              onToastRef.current?.('Failed to import .OBJ file');
            }
          );
        } else if (ext === 'stl') {
          new STLLoader().load(
            url,
            (geo) => {
              URL.revokeObjectURL(url);
              const mat = buildPhysicalMaterialFromConfig(
                MATERIAL_PRESETS.satin_plastic.config,
                eng.isSoftwareGl,
                eng.maxAnisotropy
              );
              const mesh = new THREE.Mesh(geo, mat);
              attachImported(mesh);
            },
            undefined,
            () => {
              URL.revokeObjectURL(url);
              onToastRef.current?.('Failed to import .STL file');
            }
          );
        } else if (ext === 'glb' || ext === 'gltf') {
          new GLTFLoader().load(
            url,
            (gltf) => {
              URL.revokeObjectURL(url);
              attachImported(gltf.scene);
            },
            undefined,
            () => {
              URL.revokeObjectURL(url);
              onToastRef.current?.(`Failed to import .${ext.toUpperCase()} file`);
            }
          );
        } else {
          URL.revokeObjectURL(url);
          onToastRef.current?.('Unsupported format. Use .OBJ, .STL, .GLB, or .GLTF');
        }
      },
      [selectSceneObject]
    );

    useImperativeHandle(
      ref,
      () => ({
        setSection: () => {},
        addPrimitive: (kind) => spawnPrimitive(kind),
        addModifier: (type) => addModifierToSelected(type),
        updateModifier: (modifierId, patch) => {
          const eng = engineRef.current;
          if (!eng?.selectedObj) return;
          const cur: ModifierItem[] = Array.isArray(eng.selectedObj.userData.modifiers)
            ? eng.selectedObj.userData.modifiers
            : [];
          const next = cur.map((m) => (m.id === modifierId ? { ...m, ...patch } : m));
          rebuildObjectWithModifiers(eng.selectedObj, next);
        },
        moveModifier: (modifierId, dir) => {
          const eng = engineRef.current;
          if (!eng?.selectedObj) return;
          const cur: ModifierItem[] = Array.isArray(eng.selectedObj.userData.modifiers)
            ? [...eng.selectedObj.userData.modifiers]
            : [];
          const idx = cur.findIndex((m) => m.id === modifierId);
          const targetIdx = idx + dir;
          if (idx < 0 || targetIdx < 0 || targetIdx >= cur.length) return;
          const [moved] = cur.splice(idx, 1);
          cur.splice(targetIdx, 0, moved);
          rebuildObjectWithModifiers(eng.selectedObj, cur);
        },
        removeModifier: (modifierId) => {
          const eng = engineRef.current;
          if (!eng?.selectedObj) return;
          const cur: ModifierItem[] = Array.isArray(eng.selectedObj.userData.modifiers)
            ? eng.selectedObj.userData.modifiers
            : [];
          rebuildObjectWithModifiers(
            eng.selectedObj,
            cur.filter((m) => m.id !== modifierId)
          );
        },
        applySingleModifier: (modifierId) => handleApplySingleModifier(modifierId),
        applyAllModifiers: () => handleApplyModifierStack(),
        applyMaterialPreset: (presetId) => applyPresetToSelected(presetId),
        applyCustomMaterial: (item) => {
          const eng = engineRef.current;
          if (!eng) return;

          if (selectedFaceRef.current) {
            const face = selectedFaceRef.current;
            const curFaceCfg = getMeshFaceMaterialConfig(face.mesh, face.triIndices);
            if (
              applyMaterialConfigToSelectedFace({
                ...curFaceCfg,
                editorSlotId: null,
                color: '#ffffff',
                pattern: 'none',
                patternScale: 1,
                customTrayId: item.id,
                customTextureUrl: item.dataUrl,
                customTextureName: item.name,
              })
            ) {
              onToastRef.current?.(`Applied "${item.name}" to ${face.label}`);
              return;
            }
          }

          const targets = eng.selectedObjs.length
            ? eng.selectedObjs
            : eng.selectedObj
            ? [eng.selectedObj]
            : [];
          if (targets.length === 0) {
            onToastRef.current?.('Select a 3D object or face first to apply this custom material');
            return;
          }
          for (const obj of targets) {
            const cur: Material3DConfig =
              obj.userData.materialConfig || { ...DEFAULT_MATERIAL_CONFIG };
            applyMaterialConfigToObject(obj, {
              ...cur,
              editorSlotId: null,
              color: '#ffffff',
              pattern: 'none',
              patternScale: 1,
              customTrayId: item.id,
              customTextureUrl: item.dataUrl,
              customTextureName: item.name,
            });
          }
          onToastRef.current?.(
            targets.length > 1
              ? `Applied "${item.name}" to ${targets.length} objects`
              : `Applied "${item.name}" material`
          );
        },
        updateMaterialConfig: (patch) => {
          const eng = engineRef.current;
          if (!eng) return;

          if (selectedFaceRef.current) {
            const face = selectedFaceRef.current;
            const curFaceCfg = getMeshFaceMaterialConfig(face.mesh, face.triIndices);
            if (applyMaterialConfigToSelectedFace({ ...curFaceCfg, ...patch })) {
              return;
            }
          }

          const targets = eng.selectedObjs.length
            ? eng.selectedObjs
            : eng.selectedObj
            ? [eng.selectedObj]
            : [];
          if (targets.length === 0) return;
          for (const obj of targets) {
            const cur: Material3DConfig =
              obj.userData.materialConfig || { ...DEFAULT_MATERIAL_CONFIG };
            applyMaterialConfigToObject(obj, { ...cur, ...patch });
          }
        },
        extrudeFrom2D: () => extrudeFrom2D(),
        setCameraPreset: (preset) => setCameraPreset(preset),
        setGizmoMode: (mode) => setGizmoMode(mode),
        setSelectionLevel: (lvl) => {
          setSelectionLevel(lvl);
          if (lvl === 'object') {
            clearFaceSelectionInternal();
          } else {
            onToastRef.current?.(`${lvl[0].toUpperCase()}${lvl.slice(1)} Mode active`);
          }
        },
        clearFaceSelection: () => clearFaceSelectionInternal(),
        toggleTransformSpace: () => setTransformSpace((s) => (s === 'world' ? 'local' : 'world')),
        toggleSnap: () => {
          const next: SnapMode = snapModeRef.current === 'off' ? 'grid' : 'off';
          snapModeRef.current = next;
          setSnapMode(next);
          setSnapEnabled(next !== 'off');
        },
        setSnapMode: (mode) => {
          setSnapMode(mode);
          setSnapEnabled(mode !== 'off');
        },
        toggleWireOverlay: () => setWireOverlay((w) => !w),
        toggleOutliner: (tab) => {
          if (tab) {
            setOutlinerTab(tab);
            setOutlinerOpen(true);
          } else {
            setOutlinerOpen((prev) => !prev);
          }
        },
        runMeshEdit: (cmd, opts) => {
          if (cmd === 'inset') startInsetMode(opts);
          else if (
            cmd === 'extrude' &&
            !(
              (selectionLevelRef.current === 'vertex' && selectedVertexIndicesRef.current.length > 0) ||
              (selectionLevelRef.current === 'edge' && selectedEdgeIndicesRef.current.length > 0)
            )
          ) {
            startExtrudeMode(opts);
          } else {
            handleRunMeshEdit(cmd, opts);
          }
        },
        setPivot: (target) => handleSetPivot(target),
        undo: () => handleUndo(),
        redo: () => handleRedo(),
        selectObjectById: (id) => {
          const eng = engineRef.current;
          if (!eng) return;
          const match = findStudioObjectById(eng.userRoot, id);
          selectSceneObject(match || null);
        },
        dropToFloor: () => {
          const eng = engineRef.current;
          const targets = eng?.selectedObjs.length ? eng.selectedObjs : eng?.selectedObj ? [eng.selectedObj] : [];
          if (!eng || targets.length === 0) return;
          pushUndoSnapshot();
          for (const t of targets) {
            placeObjectOnGround(t);
          }
          eng.syncSelectionHelpers();
          syncSceneSummary();
          eng.requestRender();
        },
        duplicateSelected: (instanced) => handleDuplicateSelected(Boolean(instanced)),
        deleteSelected: () => handleDeleteSelected(),
        updateTransformNumeric: (kind, axisIdx, val) =>
          handleUpdateTransformNumeric(kind, axisIdx, val),
        resetTransform: () => {
          const eng = engineRef.current;
          if (!eng?.selectedObj) return;
          pushUndoSnapshot();
          eng.selectedObj.position.set(0, 0, 0);
          eng.selectedObj.rotation.set(0, 0, 0);
          eng.selectedObj.scale.set(1, 1, 1);
          placeObjectOnGround(eng.selectedObj);
          eng.syncSelectionHelpers();
          syncSceneSummary();
          eng.requestRender();
        },
        snapshotTo2D: () => handleSnapshotTo2D(),
        exportModel: (fmt) => handleExportModel(fmt),
        importModelFile: (file) => handleImport3DFile(file),
        setProjection: (mode) => handleChangeProjection(mode),
        setShadingMode: (mode) => {
          setShadingMode(mode);
          setWireOverlay(mode === 'wireframe');
        },
        toggleGrid: () => setShowGrid((g) => !g),
        toggleAxes: () => setShowAxes((a) => !a),
        toggleOutline: () => setShowOutline((o) => !o),
        setAxisLock: (axis) => setAxisLock(axis),
        groupSelected: () => handleGroupSelected(),
        setShadowMode: (mode) => setShadowMode(mode),
        setEnvPreset: (preset) => handleChangeEnvPreset(preset),
        uploadHdri: (file) => handleUploadHdri(file),
        toggleEnvBackground: (show) => setEnvShowBackground(show),
        setEnvBlur: (blur) => setEnvBlur(blur),
        updateCameraSettings: (patch) => setCameraSettings((prev) => ({ ...prev, ...patch })),
        addLight: (kind) => handleAddLight(kind),
        renderPng: (w, h, transparent) => handleRenderPng(w, h, transparent),
        setUnit: (u) => {
          setSceneUnit(u);
          try {
            localStorage.setItem('nuradraw_3d_unit', u);
          } catch {}
          onToastRef.current?.(`Scene units set to ${u.toUpperCase()}`);
        },
        addConvertibleShape: (kind) => startDrawConvertibleShape(kind),
        updateConvertibleShape: (id, patch) => handleUpdateConvertibleShape(id, patch),
        setConvertibleShapeMode: (id, convertTo3D) => handleSetConvertibleShapeMode(id, convertTo3D),
        togglePropertyDocker: () => setPropertyDockerOpen((prev) => !prev),
        toggleEdgedFaces: () => {
          const next = !edgedFacesRef.current;
          edgedFacesRef.current = next;
          setEdgedFaces(next);
          onToastRef.current?.(next ? 'Edged Faces ON (F4)' : 'Edged Faces OFF');
        },
        convertToEditablePoly: (id) => {
          const eng = engineRef.current;
          if (!eng) return;
          const obj = id ? findStudioObjectById(eng.userRoot, id) : eng.selectedObj;
          if (!obj) {
            onToastRef.current?.('Select a 3D object first');
            return;
          }
          const mesh = getFirstEditableMesh(obj);
          if (!mesh || !mesh.geometry) {
            onToastRef.current?.('Object has no mesh geometry to convert');
            return;
          }
          pushUndoSnapshot();
          const baked = mesh.geometry.clone();
          const oldBase = mesh.userData.baseGeometry as THREE.BufferGeometry | undefined;
          if (oldBase && oldBase !== mesh.geometry) oldBase.dispose();
          mesh.userData.baseGeometry = baked;
          obj.userData.modifiers = [];
          obj.userData.convertibleShape = null;
          obj.userData.isEditablePoly = true;
          obj.userData.kind = 'editable_poly';
          // Hide 2D sketch outline if converted from a 2D shape
          const outline = mesh.children.find((c) => c.userData?.__isSketchOutline);
          if (outline) mesh.remove(outline);
          setSelectionLevel('face');
          eng.syncEditOverlays();
          syncSceneSummary();
          eng.requestRender();
          onToastRef.current?.(`Converted "${obj.name}" to Editable Poly (keys 1–5 for sub-objects, F4 for Edged Faces)`);
        },
      }),
      [
        spawnPrimitive,
        startDrawConvertibleShape,
        handleUpdateConvertibleShape,
        handleSetConvertibleShapeMode,
        addModifierToSelected,
        rebuildObjectWithModifiers,
        handleApplySingleModifier,
        handleApplyModifierStack,
        applyPresetToSelected,
        applyMaterialConfigToObject,
        applyMaterialConfigToSelectedFace,
        clearFaceSelectionInternal,
        extrudeFrom2D,
        setCameraPreset,
        selectSceneObject,
        syncSceneSummary,
        handleRunMeshEdit,
        handleSetPivot,
        handleUndo,
        handleRedo,
        handleDuplicateSelected,
        handleDeleteSelected,
        handleExportModel,
        handleImport3DFile,
        pushUndoSnapshot,
        handleChangeProjection,
        handleGroupSelected,
        handleChangeEnvPreset,
        handleUploadHdri,
        handleAddLight,
        handleRenderPng,
      ]
    );

    const panelBg = isDark
      ? 'bg-[#21252e] border-[#3b4252] text-zinc-100'
      : 'bg-[#f8fafc] border-[#cbd5e1] text-slate-900';

    return (
      <div
        className={`absolute inset-0 z-40 flex overflow-hidden select-none ${
          visible ? 'flex' : 'hidden'
        } ${isDark ? 'bg-[#1e222b]' : 'bg-[#e5e9f0]'}`}
        onContextMenu={(e) => e.preventDefault()}
      >
        {/* Main 3D Viewport Area (flex-1 so right-side Inspector sits cleanly beside canvas) */}
        <div
          className={`relative flex-1 min-w-0 h-full overflow-hidden ${
            activeDrawShape ? 'cursor-crosshair' : panMode ? 'cursor-grab active:cursor-grabbing' : ''
          }`}
        >
          <div ref={mountRef} className="w-full h-full" />

          {/* Fixed Left-Side Vertical Icon-Only Floating Toolbar (Undo, Redo, Zoom In/Out, Pan, Copy, Paste, Delete) */}
          <div
            onPointerDown={(e) => e.stopPropagation()}
            className={`absolute left-2.5 top-1/2 -translate-y-1/2 z-30 flex flex-col items-center gap-0.5 p-1 rounded-md border shadow-lg ${
              isDark
                ? 'bg-[#1a1f28]/95 border-[#3f4756] text-zinc-200'
                : 'bg-white/95 border-slate-300 text-slate-800'
            }`}
          >
            <button
              type="button"
              title="Undo (Ctrl+Z)"
              disabled={!canUndo}
              onClick={handleUndo}
              className={`w-7 h-7 rounded flex items-center justify-center transition-colors ${
                !canUndo
                  ? 'opacity-35 cursor-not-allowed'
                  : isDark
                    ? 'hover:bg-white/10 text-zinc-100 cursor-pointer'
                    : 'hover:bg-slate-200/80 text-slate-800 cursor-pointer'
              }`}
            >
              <Undo2 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              title="Redo (Ctrl+Y)"
              disabled={!canRedo}
              onClick={handleRedo}
              className={`w-7 h-7 rounded flex items-center justify-center transition-colors ${
                !canRedo
                  ? 'opacity-35 cursor-not-allowed'
                  : isDark
                    ? 'hover:bg-white/10 text-zinc-100 cursor-pointer'
                    : 'hover:bg-slate-200/80 text-slate-800 cursor-pointer'
              }`}
            >
              <Redo2 className="w-3.5 h-3.5" />
            </button>

            <div className={`w-5 h-px my-0.5 ${isDark ? 'bg-[#363e4d]' : 'bg-slate-200'}`} />

            <button
              type="button"
              title="Zoom In"
              onClick={() => handleZoomViewport('in')}
              className={`w-7 h-7 rounded flex items-center justify-center cursor-pointer transition-colors ${
                isDark ? 'hover:bg-white/10 text-zinc-100' : 'hover:bg-slate-200/80 text-slate-800'
              }`}
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              title="Zoom Out"
              onClick={() => handleZoomViewport('out')}
              className={`w-7 h-7 rounded flex items-center justify-center cursor-pointer transition-colors ${
                isDark ? 'hover:bg-white/10 text-zinc-100' : 'hover:bg-slate-200/80 text-slate-800'
              }`}
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              title={panMode ? 'Pan Mode Active (Esc or click to exit)' : 'Pan Viewport'}
              onClick={() =>
                setPanMode((prev) => {
                  const next = !prev;
                  onToastRef.current?.(
                    next ? 'Pan Mode active — drag viewport to pan' : 'Pan Mode off'
                  );
                  return next;
                })
              }
              className={`w-7 h-7 rounded flex items-center justify-center cursor-pointer transition-colors ${
                panMode
                  ? isDark
                    ? 'bg-sky-500/30 text-sky-300 ring-1 ring-sky-400/60'
                    : 'bg-[#0078d7]/15 text-[#005a9e] ring-1 ring-[#0078d7]/60'
                  : isDark
                    ? 'hover:bg-white/10 text-zinc-100'
                    : 'hover:bg-slate-200/80 text-slate-800'
              }`}
            >
              <Hand className="w-3.5 h-3.5" />
            </button>

            <div className={`w-5 h-px my-0.5 ${isDark ? 'bg-[#363e4d]' : 'bg-slate-200'}`} />

            <button
              type="button"
              title="Copy Selected"
              disabled={!selectedObjectId}
              onClick={handleCopySelected}
              className={`w-7 h-7 rounded flex items-center justify-center transition-colors ${
                !selectedObjectId
                  ? 'opacity-35 cursor-not-allowed'
                  : isDark
                    ? 'hover:bg-white/10 text-zinc-100 cursor-pointer'
                    : 'hover:bg-slate-200/80 text-slate-800 cursor-pointer'
              }`}
            >
              <Copy className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              title="Paste"
              disabled={!hasClipboard}
              onClick={handlePasteCopied}
              className={`w-7 h-7 rounded flex items-center justify-center transition-colors ${
                !hasClipboard
                  ? 'opacity-35 cursor-not-allowed'
                  : isDark
                    ? 'hover:bg-white/10 text-zinc-100 cursor-pointer'
                    : 'hover:bg-slate-200/80 text-slate-800 cursor-pointer'
              }`}
            >
              <ClipboardPaste className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              title="Delete Selected (Del)"
              disabled={!selectedObjectId}
              onClick={() => {
                const eng = engineRef.current;
                if (!eng) return;
                const targets = eng.selectedObjs.length
                  ? [...eng.selectedObjs]
                  : eng.selectedObj
                    ? [eng.selectedObj]
                    : [];
                if (targets.length === 0) {
                  onToastRef.current?.('Select an object to delete');
                  return;
                }
                handleDeleteObjects(targets);
              }}
              className={`w-7 h-7 rounded flex items-center justify-center transition-colors ${
                !selectedObjectId
                  ? 'opacity-35 cursor-not-allowed'
                  : isDark
                    ? 'hover:bg-rose-500/25 hover:text-rose-300 text-zinc-100 cursor-pointer'
                    : 'hover:bg-rose-100 hover:text-rose-600 text-slate-800 cursor-pointer'
              }`}
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Multi-Viewport Borders & Top-Left Floating + [Perspective] [Conceptual] Control Bars */}
          <div className="pointer-events-none absolute inset-0 z-25">
            {getPaneRects(viewportLayout, activePaneId).map((r) => {
              const pane = viewportPanes[r.id] || viewportPanes[0];
              const isActivePane = r.id === activePaneId;
              const isMenuHere = openViewportMenu?.paneId === r.id;
              const viewLabel = getPaneViewLabel(pane.view);
              const styleLabel = getPaneStyleLabel(pane.style);
              const isMulti = viewportLayout !== 'single';
              return (
                <React.Fragment key={r.id}>
                  {/* Pane border / divider when split into 2-4 viewports */}
                  {isMulti && (
                    <div
                      style={{
                        left: `${r.x * 100}%`,
                        top: `${r.y * 100}%`,
                        width: `${r.w * 100}%`,
                        height: `${r.h * 100}%`,
                      }}
                      className={`pointer-events-none absolute box-border border ${
                        isActivePane
                          ? isDark
                            ? 'border-sky-400/90 shadow-[inset_0_0_0_1px_rgba(56,189,248,0.45)]'
                            : 'border-[#0078d7] shadow-[inset_0_0_0_1px_rgba(0,120,215,0.35)]'
                          : isDark
                            ? 'border-[#3a4252]'
                            : 'border-slate-400/80'
                      }`}
                    />
                  )}

                  {/* Top-Left Floating Bar: +  [Perspective]  [Conceptual] */}
                  <div
                    style={{
                      left: `calc(${r.x * 100}% + 8px)`,
                      top: `calc(${r.y * 100}% + 8px)`,
                    }}
                    className={`pointer-events-auto absolute ${isMenuHere ? 'z-40' : ''}`}
                    onPointerDown={(e) => e.stopPropagation()}
                  >
                    <div
                      className={`inline-flex items-center gap-0.5 text-[11px] leading-none font-medium ${
                        pane.style === 'sketch'
                          ? isDark
                            ? 'text-zinc-200'
                            : 'text-black/80'
                          : isDark
                            ? isActivePane
                              ? 'text-zinc-100'
                              : 'text-zinc-400'
                            : isActivePane
                              ? 'text-black/80'
                              : 'text-black/60'
                      }`}
                    >
                      {/* + Viewport Layout Button (max 4 viewports) */}
                      <button
                        type="button"
                        title="Viewport Layout (up to 4 viewports)"
                        onClick={() =>
                          setOpenViewportMenu((prev) =>
                            prev?.paneId === r.id && prev.menu === 'layout'
                              ? null
                              : { paneId: r.id, menu: 'layout' }
                          )
                        }
                        className={`px-1 py-1 flex items-center justify-center cursor-pointer transition-colors ${
                          isMenuHere && openViewportMenu?.menu === 'layout'
                            ? isDark
                              ? 'text-sky-300'
                              : 'text-[#0078d7]'
                            : isDark
                              ? 'hover:text-sky-300'
                              : 'hover:text-[#0078d7]'
                        }`}
                      >
                        <Plus className="w-3 h-3 stroke-[2.2]" />
                      </button>

                      {/* [Perspective] View Angle Button */}
                      <button
                        type="button"
                        title="Select View Angle (Perspective, Top, Bottom, Front, Back, Left, Right)"
                        onClick={() =>
                          setOpenViewportMenu((prev) =>
                            prev?.paneId === r.id && prev.menu === 'view'
                              ? null
                              : { paneId: r.id, menu: 'view' }
                          )
                        }
                        className={`px-1 py-1 cursor-pointer transition-colors whitespace-nowrap ${
                          isMenuHere && openViewportMenu?.menu === 'view'
                            ? isDark
                              ? 'text-sky-300'
                              : 'text-[#0078d7]'
                            : isDark
                              ? 'hover:text-sky-300'
                              : 'hover:text-[#0078d7]'
                        }`}
                      >
                        [{viewLabel}]
                      </button>

                      {/* [Conceptual] Visual Style / Object Visibility Button */}
                      <button
                        type="button"
                        title="Select Object Visibility Style (Solid, Wireframe, Sketch, Conceptual, Realistic)"
                        onClick={() =>
                          setOpenViewportMenu((prev) =>
                            prev?.paneId === r.id && prev.menu === 'style'
                              ? null
                              : { paneId: r.id, menu: 'style' }
                          )
                        }
                        className={`px-1 py-1 cursor-pointer transition-colors whitespace-nowrap ${
                          isMenuHere && openViewportMenu?.menu === 'style'
                            ? isDark
                              ? 'text-sky-300'
                              : 'text-[#0078d7]'
                            : isDark
                              ? 'hover:text-sky-300'
                              : 'hover:text-[#0078d7]'
                        }`}
                      >
                        [{styleLabel}]
                      </button>
                    </div>

                    {/* + Dropdown: Viewport Layout (1-4 Viewports) */}
                    {isMenuHere && openViewportMenu?.menu === 'layout' && (
                      <div
                        className={`mt-1 min-w-[208px] rounded-[3px] border shadow-xl py-1 text-[11px] ${
                          isDark
                            ? 'bg-[#1c212b] border-[#465063] text-zinc-100'
                            : 'bg-white border-slate-400 text-slate-900'
                        }`}
                      >
                        <div
                          className={`px-2.5 py-1 text-[9.5px] font-semibold uppercase tracking-wider ${
                            isDark ? 'text-zinc-400' : 'text-slate-500'
                          }`}
                        >
                          Viewport Layout (Max 4)
                        </div>
                        {VIEWPORT_LAYOUT_OPTIONS.map((opt) => {
                          const selected = viewportLayout === opt.id;
                          return (
                            <button
                              key={opt.id}
                              type="button"
                              onClick={() => handleSetViewportLayout(opt.id)}
                              className={`w-full px-2.5 py-1.5 flex items-center gap-2 text-left cursor-pointer ${
                                selected
                                  ? isDark
                                    ? 'bg-sky-500/25 text-sky-200'
                                    : 'bg-[#0078d7]/12 text-[#005a9e] font-medium'
                                  : isDark
                                    ? 'hover:bg-white/10'
                                    : 'hover:bg-slate-100'
                              }`}
                            >
                              <svg
                                viewBox="0 0 18 14"
                                className="w-4 h-3.5 shrink-0"
                                fill="none"
                                stroke="currentColor"
                                strokeWidth="1.2"
                              >
                                <rect x="1" y="1" width="16" height="12" rx="1" />
                                {opt.id === 'split_v' && <line x1="9" y1="1" x2="9" y2="13" />}
                                {opt.id === 'split_h' && <line x1="1" y1="7" x2="17" y2="7" />}
                                {opt.id === 'split_3_left' && (
                                  <>
                                    <line x1="9" y1="1" x2="9" y2="13" />
                                    <line x1="9" y1="7" x2="17" y2="7" />
                                  </>
                                )}
                                {opt.id === 'quad' && (
                                  <>
                                    <line x1="9" y1="1" x2="9" y2="13" />
                                    <line x1="1" y1="7" x2="17" y2="7" />
                                  </>
                                )}
                              </svg>
                              <span className="flex-1 truncate">{opt.label}</span>
                              {selected && <Check className="w-3 h-3 shrink-0" />}
                            </button>
                          );
                        })}
                        <div
                          className={`my-1 border-t ${
                            isDark ? 'border-[#333b4a]' : 'border-slate-200'
                          }`}
                        />
                        <button
                          type="button"
                          onClick={() => handleToggleMaximizePane(r.id)}
                          className={`w-full px-2.5 py-1.5 flex items-center gap-2 text-left cursor-pointer ${
                            isDark ? 'hover:bg-white/10' : 'hover:bg-slate-100'
                          }`}
                        >
                          {isMulti ? (
                            <>
                              <Maximize2 className="w-3 h-3 shrink-0 opacity-80" />
                              <span className="flex-1">Maximize This Viewport</span>
                            </>
                          ) : (
                            <>
                              <Minimize2 className="w-3 h-3 shrink-0 opacity-80" />
                              <span className="flex-1">Restore Multi-Viewport</span>
                            </>
                          )}
                        </button>
                      </div>
                    )}

                    {/* [Perspective] Dropdown: View Angles */}
                    {isMenuHere && openViewportMenu?.menu === 'view' && (
                      <div
                        className={`mt-1 ml-[26px] min-w-[148px] rounded-[3px] border shadow-xl py-1 text-[11px] ${
                          isDark
                            ? 'bg-[#1c212b] border-[#465063] text-zinc-100'
                            : 'bg-white border-slate-400 text-slate-900'
                        }`}
                      >
                        <div
                          className={`px-2.5 py-1 text-[9.5px] font-semibold uppercase tracking-wider ${
                            isDark ? 'text-zinc-400' : 'text-slate-500'
                          }`}
                        >
                          Camera View
                        </div>
                        {VIEWPORT_VIEW_OPTIONS.map((opt) => {
                          const selected = pane.view === opt.id;
                          return (
                            <button
                              key={opt.id}
                              type="button"
                              onClick={() => handleSetPaneView(r.id, opt.id)}
                              className={`w-full px-2.5 py-1.5 flex items-center justify-between gap-2 text-left cursor-pointer ${
                                selected
                                  ? isDark
                                    ? 'bg-sky-500/25 text-sky-200'
                                    : 'bg-[#0078d7]/12 text-[#005a9e] font-medium'
                                  : isDark
                                    ? 'hover:bg-white/10'
                                    : 'hover:bg-slate-100'
                              }`}
                            >
                              <span>{opt.label}</span>
                              {selected && <Check className="w-3 h-3 shrink-0" />}
                            </button>
                          );
                        })}
                      </div>
                    )}

                    {/* [Conceptual] Dropdown: Object Visibility / Visual Styles */}
                    {isMenuHere && openViewportMenu?.menu === 'style' && (
                      <div
                        className={`mt-1 ml-[92px] min-w-[186px] rounded-[3px] border shadow-xl py-1 text-[11px] ${
                          isDark
                            ? 'bg-[#1c212b] border-[#465063] text-zinc-100'
                            : 'bg-white border-slate-400 text-slate-900'
                        }`}
                      >
                        <div
                          className={`px-2.5 py-1 text-[9.5px] font-semibold uppercase tracking-wider ${
                            isDark ? 'text-zinc-400' : 'text-slate-500'
                          }`}
                        >
                          Visual Style
                        </div>
                        {VIEWPORT_STYLE_OPTIONS.map((opt) => {
                          const selected = pane.style === opt.id;
                          return (
                            <button
                              key={opt.id}
                              type="button"
                              onClick={() => handleSetPaneStyle(r.id, opt.id)}
                              className={`w-full px-2.5 py-1.5 flex items-center justify-between gap-2 text-left cursor-pointer ${
                                selected
                                  ? isDark
                                    ? 'bg-sky-500/25 text-sky-200'
                                    : 'bg-[#0078d7]/12 text-[#005a9e] font-medium'
                                  : isDark
                                    ? 'hover:bg-white/10'
                                    : 'hover:bg-slate-100'
                              }`}
                            >
                              <span className="flex flex-col">
                                <span className="leading-tight">{opt.label}</span>
                                <span
                                  className={`text-[9.5px] leading-tight mt-0.5 ${
                                    isDark ? 'text-zinc-400' : 'text-slate-500'
                                  }`}
                                >
                                  {opt.hint}
                                </span>
                              </span>
                              {selected && <Check className="w-3 h-3 shrink-0" />}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </React.Fragment>
              );
            })}
          </div>

          {/* Active 2D Shape Draw Mode Indicator (Top Bar) */}
          {activeDrawShape && (
            <div
              className={`absolute top-2.5 left-1/2 -translate-x-1/2 z-30 px-3 py-1 rounded border shadow-lg text-[11px] flex items-center gap-2 ${
                isDark
                  ? 'bg-[#1e2430]/95 border-sky-500/70 text-zinc-100'
                  : 'bg-white/95 border-[#0078d7] text-slate-900'
              }`}
            >
              <span className="w-2 h-2 rounded-full bg-sky-400 animate-pulse shrink-0" />
              {renderConvertibleShapeIcon(activeDrawShape, 'w-3.5 h-3.5 shrink-0')}
              <span className="font-semibold text-sky-500">
                Draw 2D {CONVERTIBLE_SHAPE_CATALOG.find((c) => c.kind === activeDrawShape)?.shortLabel || activeDrawShape}
              </span>
              <span className="opacity-75">
                {activeDrawShape === 'text'
                  ? 'Click on grid to place (Esc to cancel)'
                  : 'Click & drag on grid (Esc to cancel)'}
              </span>
              <button
                type="button"
                onClick={() => setActiveDrawShape(null)}
                className="px-1.5 py-0.5 rounded bg-sky-500/20 hover:bg-sky-500/35 text-sky-400 font-semibold text-[10px] cursor-pointer"
              >
                Cancel
              </button>
            </div>
          )}

          {/* Live Cursor-Following Active Command Badge (Zero-GC DOM Ref) */}
          {activeDrawShape && (
            <div
              ref={drawCursorBadgeRef}
              style={{ display: 'none', left: 0, top: 0 }}
              className={`pointer-events-none absolute z-30 px-2 py-0.5 rounded border shadow-md text-[10px] font-medium flex items-center gap-1.5 whitespace-nowrap ${
                isDark
                  ? 'bg-[#12161f]/90 border-sky-400/80 text-sky-100'
                  : 'bg-white/95 border-[#0078d7] text-slate-900'
              }`}
            >
              <span className="w-1.5 h-1.5 rounded-full bg-sky-400 animate-pulse shrink-0" />
              {renderConvertibleShapeIcon(activeDrawShape, 'w-3 h-3 shrink-0')}
              <span ref={drawCursorTextRef} className="tabular-nums" />
            </div>
          )}

          {/* Floating Right-Side On-Screen Inset Property HUD (anchored to selected object!) */}
          <div
            ref={insetHudRef}
            style={{ display: 'none', left: 0, top: 0 }}
            className={`absolute z-30 w-[228px] rounded-md border shadow-2xl p-2 flex-col gap-1.5 backdrop-blur-md ${
              isDark
                ? 'bg-[#181c24]/95 border-cyan-500/70 text-zinc-100'
                : 'bg-white/95 border-[#0078d7] text-slate-900'
            }`}
            onPointerDown={(e) => e.stopPropagation()}
          >
            {activeInset && (() => {
              const unitMap: Record<SceneUnitId, { label: string; factor: number; step: number; dec: number }> = {
                mm: { label: 'mm', factor: 1000, step: 10, dec: 0 },
                cm: { label: 'cm', factor: 100, step: 1, dec: 1 },
                m: { label: 'm', factor: 1, step: 0.02, dec: 3 },
                in: { label: 'in', factor: 39.37, step: 0.25, dec: 2 },
                ft: { label: 'ft', factor: 3.281, step: 0.05, dec: 2 },
              };
              const u = unitMap[sceneUnit] || unitMap.m;
              const dispVal = Number((activeInset.amount * u.factor).toFixed(u.dec));
              const dirLabel =
                Math.abs(activeInset.amount) < 0.0005
                  ? 'Zero'
                  : activeInset.amount < 0
                    ? 'Outside'
                    : 'Inside';
              return (
                <>
                  <div className="flex items-center justify-between text-[10px]">
                    <span className="font-bold uppercase tracking-wider text-cyan-400 flex items-center gap-1">
                      <span
                        className={`w-1.5 h-1.5 rounded-full ${
                          activeInset.amount < 0 ? 'bg-amber-400' : 'bg-cyan-400'
                        }`}
                      />
                      Inset ({dirLabel})
                    </span>
                    <span className="opacity-65 tabular-nums">
                      {activeInset.faceCount > 0 ? `${activeInset.faceCount} tris` : 'Pick face'}
                    </span>
                  </div>

                  {/* Value Input Box + Up / Down Arrow Buttons */}
                  <div className="flex items-stretch gap-1">
                    <div
                      className={`flex-1 flex items-center rounded border px-1.5 ${
                        isDark
                          ? 'bg-[#0f1319] border-[#3a4252] focus-within:border-cyan-400'
                          : 'bg-white border-slate-300 focus-within:border-[#0078d7]'
                      }`}
                    >
                      <input
                        type="number"
                        step={u.step}
                        value={dispVal}
                        onChange={(e) => {
                          const parsed = parseFloat(e.target.value);
                          if (Number.isFinite(parsed)) {
                            updateActiveInset({ amount: parsed / u.factor });
                          }
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            applyActiveInset();
                          } else if (e.key === 'Escape') {
                            e.preventDefault();
                            cancelActiveInset();
                          }
                        }}
                        className="w-full min-w-0 bg-transparent text-[12px] font-semibold tabular-nums outline-none py-1 text-right"
                      />
                      <span className="ml-1 text-[10px] opacity-60 shrink-0">{u.label}</span>
                    </div>
                    <div className="flex flex-col gap-[2px] shrink-0">
                      <button
                        type="button"
                        title="Increase Inset Offset (Inside)"
                        onClick={() =>
                          updateActiveInset({
                            amount: (Math.round((activeInset.amount + u.step / u.factor) * 1000) / 1000),
                          })
                        }
                        className={`w-6 h-[15px] flex items-center justify-center rounded border cursor-pointer ${
                          isDark
                            ? 'bg-[#252b36] border-[#3a4252] hover:bg-cyan-500/25 hover:border-cyan-400'
                            : 'bg-slate-100 border-slate-300 hover:bg-sky-100 hover:border-[#0078d7]'
                        }`}
                      >
                        <ChevronUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        title="Decrease Inset Offset (Outside)"
                        onClick={() =>
                          updateActiveInset({
                            amount: (Math.round((activeInset.amount - u.step / u.factor) * 1000) / 1000),
                          })
                        }
                        className={`w-6 h-[15px] flex items-center justify-center rounded border cursor-pointer ${
                          isDark
                            ? 'bg-[#252b36] border-[#3a4252] hover:bg-amber-500/25 hover:border-amber-400'
                            : 'bg-slate-100 border-slate-300 hover:bg-amber-100 hover:border-amber-500'
                        }`}
                      >
                        <ChevronDown className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Mode Toggle + Apply / Cancel */}
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => updateActiveInset({ mode: 'boundary' })}
                      className={`flex-1 py-0.5 rounded border text-[9.5px] font-medium cursor-pointer ${
                        activeInset.mode === 'boundary'
                          ? 'bg-[#0078d7]/20 border-[#0078d7] text-sky-400'
                          : isDark
                            ? 'border-[#3a4252] opacity-75 hover:opacity-100'
                            : 'border-slate-300 opacity-75 hover:opacity-100'
                      }`}
                    >
                      Outer
                    </button>
                    <button
                      type="button"
                      onClick={() => updateActiveInset({ mode: 'individual' })}
                      className={`flex-1 py-0.5 rounded border text-[9.5px] font-medium cursor-pointer ${
                        activeInset.mode === 'individual'
                          ? 'bg-[#0078d7]/20 border-[#0078d7] text-sky-400'
                          : isDark
                            ? 'border-[#3a4252] opacity-75 hover:opacity-100'
                            : 'border-slate-300 opacity-75 hover:opacity-100'
                      }`}
                    >
                      Indiv
                    </button>
                    <button
                      type="button"
                      disabled={activeInset.faceCount === 0}
                      onClick={applyActiveInset}
                      title="Apply Inset (Enter)"
                      className="px-2 py-0.5 rounded bg-[#0078d7] hover:bg-[#0063b1] text-white text-[10px] font-semibold flex items-center gap-0.5 disabled:opacity-40 cursor-pointer"
                    >
                      <Check className="w-3 h-3" />
                      <span>OK</span>
                    </button>
                    <button
                      type="button"
                      onClick={cancelActiveInset}
                      title="Cancel Inset (Esc)"
                      className={`p-0.5 rounded border cursor-pointer ${
                        isDark
                          ? 'border-[#3a4252] hover:bg-red-500/20 hover:border-red-400'
                          : 'border-slate-300 hover:bg-red-100 hover:border-red-400'
                      }`}
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </>
              );
            })()}
          </div>

          {/* Floating Right-Side On-Screen Face Extrude Property HUD (anchored to selected object!) */}
          <div
            ref={extrudeHudRef}
            style={{ display: 'none', left: 0, top: 0 }}
            className={`absolute z-30 w-[228px] rounded-md border shadow-2xl p-2 flex-col gap-1.5 backdrop-blur-md ${
              isDark
                ? 'bg-[#181c24]/95 border-emerald-500/70 text-zinc-100'
                : 'bg-white/95 border-emerald-600 text-slate-900'
            }`}
            onPointerDown={(e) => e.stopPropagation()}
          >
            {activeExtrude && (() => {
              const unitMap: Record<SceneUnitId, { label: string; factor: number; step: number; dec: number }> = {
                mm: { label: 'mm', factor: 1000, step: 10, dec: 0 },
                cm: { label: 'cm', factor: 100, step: 1, dec: 1 },
                m: { label: 'm', factor: 1, step: 0.05, dec: 3 },
                in: { label: 'in', factor: 39.37, step: 0.25, dec: 2 },
                ft: { label: 'ft', factor: 3.281, step: 0.05, dec: 2 },
              };
              const u = unitMap[sceneUnit] || unitMap.m;
              const dispVal = Number((activeExtrude.amount * u.factor).toFixed(u.dec));
              const dirLabel =
                Math.abs(activeExtrude.amount) < 0.0005
                  ? 'Zero'
                  : activeExtrude.amount < 0
                    ? 'Inward'
                    : 'Outward';
              return (
                <>
                  <div className="flex items-center justify-between text-[10px]">
                    <span className="font-bold uppercase tracking-wider text-emerald-400 flex items-center gap-1">
                      <span
                        className={`w-1.5 h-1.5 rounded-full ${
                          activeExtrude.amount < 0 ? 'bg-rose-400' : 'bg-emerald-400'
                        }`}
                      />
                      Extrude ({dirLabel})
                    </span>
                    <span className="opacity-65 tabular-nums">
                      {activeExtrude.faceCount > 0 ? `${activeExtrude.faceCount} tris` : 'Pick face'}
                    </span>
                  </div>

                  {/* Value Input Box + Up / Down Arrow Buttons */}
                  <div className="flex items-stretch gap-1">
                    <div
                      className={`flex-1 flex items-center rounded border px-1.5 ${
                        isDark
                          ? 'bg-[#0f1319] border-[#3a4252] focus-within:border-emerald-400'
                          : 'bg-white border-slate-300 focus-within:border-emerald-600'
                      }`}
                    >
                      <input
                        type="number"
                        step={u.step}
                        value={dispVal}
                        onChange={(e) => {
                          const parsed = parseFloat(e.target.value);
                          if (Number.isFinite(parsed)) {
                            updateActiveExtrude({ amount: parsed / u.factor });
                          }
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            applyActiveExtrude();
                          } else if (e.key === 'Escape') {
                            e.preventDefault();
                            cancelActiveExtrude();
                          }
                        }}
                        className="w-full min-w-0 bg-transparent text-[12px] font-semibold tabular-nums outline-none py-1 text-right"
                      />
                      <span className="ml-1 text-[10px] opacity-60 shrink-0">{u.label}</span>
                    </div>
                    <div className="flex flex-col gap-[2px] shrink-0">
                      <button
                        type="button"
                        title="Increase Extrude (Outward)"
                        onClick={() =>
                          updateActiveExtrude({
                            amount: Math.round((activeExtrude.amount + u.step / u.factor) * 1000) / 1000,
                          })
                        }
                        className={`w-6 h-[15px] flex items-center justify-center rounded border cursor-pointer ${
                          isDark
                            ? 'bg-[#252b36] border-[#3a4252] hover:bg-emerald-500/25 hover:border-emerald-400'
                            : 'bg-slate-100 border-slate-300 hover:bg-emerald-100 hover:border-emerald-600'
                        }`}
                      >
                        <ChevronUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        title="Decrease Extrude (Inward Recess)"
                        onClick={() =>
                          updateActiveExtrude({
                            amount: Math.round((activeExtrude.amount - u.step / u.factor) * 1000) / 1000,
                          })
                        }
                        className={`w-6 h-[15px] flex items-center justify-center rounded border cursor-pointer ${
                          isDark
                            ? 'bg-[#252b36] border-[#3a4252] hover:bg-rose-500/25 hover:border-rose-400'
                            : 'bg-slate-100 border-slate-300 hover:bg-rose-100 hover:border-rose-500'
                        }`}
                      >
                        <ChevronDown className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Helper + Apply / Cancel */}
                  <div className="flex items-center gap-1">
                    <span className="flex-1 text-[9px] opacity-65 truncate">
                      {activeExtrude.faceCount > 0 ? 'Drag face to pull/push' : 'Click face first'}
                    </span>
                    <button
                      type="button"
                      disabled={activeExtrude.faceCount === 0}
                      onClick={applyActiveExtrude}
                      title="Apply Face Extrude (Enter)"
                      className="px-2 py-0.5 rounded bg-emerald-600 hover:bg-emerald-500 text-white text-[10px] font-semibold flex items-center gap-0.5 disabled:opacity-40 cursor-pointer"
                    >
                      <Check className="w-3 h-3" />
                      <span>OK</span>
                    </button>
                    <button
                      type="button"
                      onClick={cancelActiveExtrude}
                      title="Cancel Face Extrude (Esc)"
                      className={`p-0.5 rounded border cursor-pointer ${
                        isDark
                          ? 'border-[#3a4252] hover:bg-red-500/20 hover:border-red-400'
                          : 'border-slate-300 hover:bg-red-100 hover:border-red-400'
                      }`}
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </>
              );
            })()}
          </div>

          {/* Zero-GC Window (blue solid) / Crossing (green dashed) Selection Box Overlay */}
          <div
            ref={marqueeRef}
            className="pointer-events-none absolute z-20 border"
            style={{ display: 'none' }}
          />

          {/* Graceful Fallback if WebGL Unavailable */}
          {webglError && (
            <div className="absolute inset-0 z-20 flex items-center justify-center p-6">
              <div className={`max-w-md rounded-lg border p-6 shadow-xl ${panelBg}`}>
                <div className="flex items-center gap-2.5 text-base font-semibold">
                  <Box className="w-5 h-5 text-sky-500" />
                  <span>3D Viewport Notice</span>
                </div>
                <p className="mt-2 text-xs leading-relaxed opacity-85">{webglError}</p>
              </div>
            </div>
          )}
        </div>

        {/* Collapsible Right-Side Outliner / Edit / Lights / Render Inspector Drawer */}
        <Studio3DOutlinerPanel
          isDark={isDark}
          open={outlinerOpen}
          activeTab={outlinerTab}
          onChangeTab={setOutlinerTab}
          onClose={() => setOutlinerOpen(false)}
          objects={sceneObjects}
          selectedObjectId={selectedObjectId}
          selectionLevel={selectionLevel}
          selectedFaceCount={selectedFaceCount}
          selectedVertexCount={selectedVertexCount}
          selectedEdgeCount={selectedEdgeCount}
          snapMode={snapMode}
          cursorPos={cursorPos}
          lights={lightsSummary}
          selectedLightId={selectedLightId}
          envPreset={envPreset}
          envShowBackground={envShowBackground}
          envBlur={envBlur}
          hdriName={hdriName}
          shadowMode={shadowMode}
          cameraSettings={cameraSettings}
          onSelectObject={(id) => {
            const eng = engineRef.current;
            if (!eng) return;
            const match = findStudioObjectById(eng.userRoot, id);
            selectSceneObject(match || null);
          }}
          onToggleVisibility={handleToggleVisibility}
          onToggleLock={handleToggleLock}
          onRenameObject={handleRenameObject}
          onDeleteObject={(id) => {
            const eng = engineRef.current;
            if (!eng) return;
            const match = findStudioObjectById(eng.userRoot, id);
            if (match) handleDeleteObjects([match]);
          }}
          onSetParent={handleSetParent}
          onDuplicateObject={(id, instanced) => handleDuplicateSelected(instanced, id)}
          onGroupSelected={handleGroupSelected}
          onChangeSelectionLevel={(lvl) => {
            setSelectionLevel(lvl);
            if (lvl === 'object') clearFaceSelectionInternal();
          }}
          onChangeSnapMode={(mode) => {
            setSnapMode(mode);
            setSnapEnabled(mode !== 'off');
          }}
          onRunMeshEdit={handleRunMeshEdit}
          onSetPivot={handleSetPivot}
          onResetCursor={() => {
            cursorPosRef.current.set(0, 0, 0);
            setCursorPos([0, 0, 0]);
            const eng = engineRef.current;
            if (eng) {
              eng.cursor3DGroup.position.set(0, 0, 0);
              eng.requestRender();
            }
          }}
          onAddLight={handleAddLight}
          onSelectLight={setSelectedLightId}
          onUpdateLight={handleUpdateLight}
          onDeleteLight={handleDeleteLight}
          onChangeEnvPreset={handleChangeEnvPreset}
          onUploadHdri={handleUploadHdri}
          onToggleEnvBackground={setEnvShowBackground}
          onChangeEnvBlur={setEnvBlur}
          onChangeShadowMode={setShadowMode}
          onUpdateCameraSettings={(patch) =>
            setCameraSettings((prev) => ({ ...prev, ...patch }))
          }
          onRenderPng={handleRenderPng}
          onImport3DFile={handleImport3DFile}
          onExportFormat={(fmt) => handleExportModel(fmt)}
        />

        {/* Fixed Right-Side Object Properties Docker (Live Convertible Shape 2D↔3D + Transform + Material) */}
        <Studio3DPropertyDocker
          isDark={isDark}
          open={propertyDockerOpen}
          onToggleOpen={() => setPropertyDockerOpen((prev) => !prev)}
          selectedObject={sceneObjects.find((o) => o.id === selectedObjectId) || null}
          sceneUnit={sceneUnit}
          objectCount={sceneObjects.length}
          onUpdateConvertibleShape={handleUpdateConvertibleShape}
          onConvertShapeMode={handleSetConvertibleShapeMode}
          onRenameObject={handleRenameObject}
          onToggleVisibility={handleToggleVisibility}
          onToggleLock={handleToggleLock}
          onDuplicateObject={(id) => handleDuplicateSelected(false, id)}
          onDeleteObject={(id) => {
            const eng = engineRef.current;
            if (!eng) return;
            const match = findStudioObjectById(eng.userRoot, id);
            if (match) handleDeleteObjects([match]);
          }}
          onUpdateTransformNumeric={handleUpdateTransformNumeric}
          onUpdateDimensionNumeric={handleUpdateDimensionNumeric}
          onUpdateBoxRadius={handleUpdateBoxRadius}
          onUpdateObjectSegments={handleUpdateObjectSegments}
          onResetTransform={() => {
            const eng = engineRef.current;
            if (!eng?.selectedObj) return;
            pushUndoSnapshot();
            eng.selectedObj.position.set(0, 0, 0);
            eng.selectedObj.rotation.set(0, 0, 0);
            eng.selectedObj.scale.set(1, 1, 1);
            placeObjectOnGround(eng.selectedObj);
            eng.syncSelectionHelpers();
            syncSceneSummary();
            eng.requestRender();
          }}
          onDropToFloor={() => {
            const eng = engineRef.current;
            const targets = eng?.selectedObjs.length
              ? eng.selectedObjs
              : eng?.selectedObj
              ? [eng.selectedObj]
              : [];
            if (!eng || targets.length === 0) return;
            pushUndoSnapshot();
            for (const t of targets) {
              placeObjectOnGround(t);
            }
            eng.syncSelectionHelpers();
            syncSceneSummary();
            eng.requestRender();
          }}
          onApplyMaterialPreset={(presetId) => applyPresetToSelected(presetId)}
          onUpdateMaterialConfig={(patch) => {
            const eng = engineRef.current;
            if (!eng) return;
            const targets = eng.selectedObjs.length
              ? eng.selectedObjs
              : eng.selectedObj
              ? [eng.selectedObj]
              : [];
            for (const obj of targets) {
              const cur: Material3DConfig =
                obj.userData.materialConfig || { ...DEFAULT_MATERIAL_CONFIG };
              applyMaterialConfigToObject(obj, { ...cur, ...patch });
            }
          }}
          onOpenOutliner={(tab) => {
            if (tab) {
              setOutlinerTab(tab);
              setOutlinerOpen((prev) => (outlinerTab === tab ? !prev : true));
            } else {
              setOutlinerOpen((prev) => !prev);
            }
          }}
          onOpenMaterialEditor={onOpenMaterialEditor}
          onOpenModifiersPopover={onOpenModifiersPopover}
          activeInset={activeInset}
          onChangeInset={updateActiveInset}
          onApplyInset={applyActiveInset}
          onCancelInset={cancelActiveInset}
          activeExtrude={activeExtrude}
          onChangeExtrude={updateActiveExtrude}
          onApplyExtrude={applyActiveExtrude}
          onCancelExtrude={cancelActiveExtrude}
        />
      </div>
    );
  }
);

Studio3DWorkspace.displayName = 'Studio3DWorkspace';
