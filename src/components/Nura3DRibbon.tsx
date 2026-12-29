import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowDownToLine,
  ArrowUp,
  ArrowUpFromLine,
  Box,
  Camera,
  Check,
  ChevronDown,
  Circle,
  CircleDot,
  Cog,
  Combine,
  Cone,
  Copy,
  CornerUpRight,
  Crosshair,
  Cylinder,
  Download,
  Eye,
  EyeOff,
  FlipHorizontal2,
  Focus,
  FolderTree,
  Gem,
  GitCommitHorizontal,
  GitMerge,
  Globe,
  Grid,
  Hexagon,
  Home,
  Infinity as InfinityIcon,
  Lamp,
  Landmark,
  Layers,
  LayoutGrid,
  Lightbulb,
  Link2,
  LocateFixed,
  Magnet,
  Merge,
  MousePointer,
  Move,
  PanelRight,
  Pill,
  Plus,
  Redo2,
  RefreshCw,
  RotateCcw,
  RotateCw,
  Ruler,
  Scale,
  Scissors,
  Settings,
  Shrink,
  Sliders,
  Sparkles,
  Spline,
  Square,
  SquareDashed,
  Star,
  Sun,
  Torus,
  Trash2,
  Undo2,
  Upload,
  Waves,
} from 'lucide-react';
import { ThemeMode } from '../types';
import {
  AxisLock,
  BooleanOperation,
  Camera3DPreset,
  CameraSettings3D,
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
  Ribbon3DPopoverId,
  SceneUnitId,
  SelectionLevel,
  ShadowMode,
  SnapMode,
  Studio3DRibbonState,
  TexturePatternId,
  TransformGizmoMode,
  ViewportShadingMode,
  WeldMode,
} from '../types/three3d';
import { MODIFIER_CATALOG, PRIMITIVE_CATALOG } from '../utils/threeModifiers';
import { CONVERTIBLE_SHAPE_CATALOG } from '../utils/threeConvertibleShapes';
import {
  DEFAULT_MATERIAL_CONFIG,
  MATERIAL_PRESETS,
  MATERIAL_PRESET_ORDER,
} from '../utils/threeMaterials';
import { MaterialEditorWindow } from './MaterialEditorWindow';
import {
  CadBackTo2DIcon,
  CadBakeIcon,
  CadBBoxIcon,
  CadBevelIcon,
  CadBorderIcon,
  CadBreakIcon,
  CadBridgeIcon,
  CadCameraIcon,
  CadCapBorderIcon,
  CadCloneIcon,
  CadConvertTo3DIcon,
  CadCursor3DIcon,
  CadDeleteIcon,
  CadDetachIcon,
  CadEdgeIcon,
  CadEdgedFacesIcon,
  CadEditPolyIcon,
  CadElementIcon,
  CadExportIcon,
  CadExtrudeIcon,
  CadEyeIcon,
  CadFaceIcon,
  CadFlipNormalsIcon,
  CadFloorIcon,
  CadFocusIcon,
  CadGrid2x2Icon,
  CadGridIcon,
  CadGroupIcon,
  CadHomeIcon,
  CadImportIcon,
  CadInsetIcon,
  CadInspectorIcon,
  CadInstanceIcon,
  CadLightIcon,
  CadLoopCutIcon,
  CadMaterialIcon,
  CadMoveIcon,
  CadObjectIcon,
  CadOutlinerIcon,
  CadPivotBottomIcon,
  CadPivotIcon,
  CadPropertiesIcon,
  CadRedoIcon,
  CadRotateIcon,
  CadRulerIcon,
  CadScaleIcon,
  CadSelectIcon,
  CadSettingsIcon,
  CadShapeFromEdgeIcon,
  CadSnapIcon,
  CadSpaceIcon,
  CadStackIcon,
  CadUndoIcon,
  CadVertexIcon,
  CadWeldIcon,
  renderConvertibleShapeIcon,
  renderModifierIcon,
  renderPrimitiveIcon,
} from './Cad3DIcons';

export interface Nura3DRibbonProps {
  theme: ThemeMode;
  state: Studio3DRibbonState;
  hasActive2DObject: boolean;
  activePopover: Ribbon3DPopoverId;
  onChangePopover: (id: Ribbon3DPopoverId) => void;
  onAddPrimitive: (kind: Primitive3DKind) => void;
  onExtrudeFrom2D: () => void;
  onAddModifier: (type: ModifierType) => void;
  onUpdateModifier: (modifierId: string, patch: Partial<ModifierItem>) => void;
  onMoveModifier: (modifierId: string, dir: -1 | 1) => void;
  onRemoveModifier: (modifierId: string) => void;
  onApplySingleModifier?: (modifierId: string) => void;
  onApplyAllModifiers: () => void;
  onApplyMaterialPreset: (presetId: MaterialPresetId) => void;
  onUpdateMaterialConfig: (patch: Partial<Material3DConfig>) => void;
  customMaterials?: Custom3DTrayItem[];
  onApplyCustomMaterial?: (item: Custom3DTrayItem) => void;
  onOpen3DTrayDocker?: () => void;
  onSetGizmoMode: (mode: TransformGizmoMode) => void;
  onSetSelectionLevel?: (level: SelectionLevel) => void;
  onClearFaceSelection?: () => void;
  onToggleTransformSpace: () => void;
  onToggleSnap: () => void;
  onSetSnapMode?: (mode: SnapMode) => void;
  onToggleWireOverlay: () => void;
  onToggleOutliner?: (tab?: OutlinerTabId) => void;
  onUndo?: () => void;
  onRedo?: () => void;
  onSetCameraPreset: (preset: Camera3DPreset) => void;
  onSelectObjectById: (id: string) => void;
  onDropToFloor: () => void;
  onDuplicateSelected: (instanced?: boolean) => void;
  onDeleteSelected: () => void;
  onUpdateTransformNumeric: (kind: 'pos' | 'rot' | 'scale', axisIdx: 0 | 1 | 2, val: number) => void;
  onResetTransform: () => void;
  onSnapshotTo2D: () => void;
  onImport3DFile?: (file: File) => void;
  onExportModel: (fmt: 'obj' | 'stl' | 'glb' | 'gltf' | 'png') => void;
  onRunMeshEdit?: (cmd: MeshEditCommand, opts?: MeshEditOptions) => void;
  onSetPivot?: (target: PivotTarget) => void;
  onSetAxisLock?: (axis: AxisLock) => void;
  onGroupSelected?: () => void;
  onSetProjection?: (mode: ProjectionMode) => void;
  onSetShadingMode?: (mode: ViewportShadingMode) => void;
  onToggleGrid?: () => void;
  onToggleAxes?: () => void;
  onToggleOutline?: () => void;
  onSetShadowMode?: (mode: ShadowMode) => void;
  onSetEnvPreset?: (preset: EnvironmentPresetId) => void;
  onUploadHdri?: (file: File) => void;
  onToggleEnvBackground?: (show: boolean) => void;
  onSetEnvBlur?: (blur: number) => void;
  onUpdateCameraSettings?: (patch: Partial<CameraSettings3D>) => void;
  onAddLight?: (kind: Light3DKind) => void;
  onRenderPng?: (width: number, height: number, transparent: boolean) => void;
  onSetUnit?: (unit: SceneUnitId) => void;
  onAddConvertibleShape?: (kind: ConvertibleShapeKind) => void;
  onConvertShapeMode?: (id: string | undefined, convertTo3D: boolean) => void;
  onTogglePropertyDocker?: () => void;
  openMaterialEditorSignal?: number;
  onToggleEdgedFaces?: () => void;
  onConvertToEditablePoly?: (id?: string) => void;
}

const UNIT_FACTORS: Record<SceneUnitId, { label: string; factor: number; step: number }> = {
  mm: { label: 'mm', factor: 1000, step: 10 },
  cm: { label: 'cm', factor: 100, step: 1 },
  m: { label: 'm', factor: 1, step: 0.1 },
  in: { label: 'in', factor: 39.3701, step: 0.5 },
  ft: { label: 'ft', factor: 3.28084, step: 0.1 },
};

const RENDER_RES_PRESETS = [
  { label: 'HD 1280×720', w: 1280, h: 720 },
  { label: 'FHD 1920×1080', w: 1920, h: 1080 },
  { label: '2K 2560×1440', w: 2560, h: 1440 },
  { label: '4K 3840×2160', w: 3840, h: 2160 },
];

export const Nura3DRibbon: React.FC<Nura3DRibbonProps> = ({
  theme,
  state,
  hasActive2DObject,
  activePopover,
  onChangePopover,
  onAddPrimitive,
  onExtrudeFrom2D,
  onAddModifier,
  onUpdateModifier,
  onMoveModifier,
  onRemoveModifier,
  onApplySingleModifier,
  onApplyAllModifiers,
  onApplyMaterialPreset,
  onUpdateMaterialConfig,
  customMaterials = [],
  onApplyCustomMaterial,
  onOpen3DTrayDocker,
  onSetGizmoMode,
  onSetSelectionLevel,
  onClearFaceSelection,
  onToggleTransformSpace,
  onToggleSnap,
  onSetSnapMode,
  onToggleWireOverlay,
  onToggleOutliner,
  onUndo,
  onRedo,
  onSetCameraPreset,
  onSelectObjectById,
  onDropToFloor,
  onDuplicateSelected,
  onDeleteSelected,
  onUpdateTransformNumeric,
  onResetTransform,
  onSnapshotTo2D,
  onImport3DFile,
  onExportModel,
  onRunMeshEdit,
  onSetPivot,
  onSetAxisLock,
  onGroupSelected,
  onSetProjection,
  onSetShadingMode,
  onToggleGrid,
  onToggleAxes,
  onToggleOutline,
  onSetShadowMode,
  onSetEnvPreset,
  onUploadHdri,
  onToggleEnvBackground,
  onSetEnvBlur,
  onUpdateCameraSettings,
  onAddLight,
  onRenderPng,
  onSetUnit,
  onAddConvertibleShape,
  onConvertShapeMode,
  onTogglePropertyDocker,
  openMaterialEditorSignal,
  onToggleEdgedFaces,
  onConvertToEditablePoly,
}) => {
  const isDark = theme === 'dark';
  const ribbonRef = useRef<HTMLDivElement | null>(null);
  const popoverRef = useRef<HTMLDivElement | null>(null);
  const import3DInputRef = useRef<HTMLInputElement | null>(null);
  const hdriInputRef = useRef<HTMLInputElement | null>(null);
  const albedoInputRef = useRef<HTMLInputElement | null>(null);
  const normalInputRef = useRef<HTMLInputElement | null>(null);
  const roughInputRef = useRef<HTMLInputElement | null>(null);

  const [popoverPos, setPopoverPos] = useState<{ top: number; left: number }>({ top: 112, left: 16 });
  const [pendingModifierType, setPendingModifierType] = useState<ModifierType>('subdivision');
  const [renderResIdx, setRenderResIdx] = useState<number>(1);
  const [renderTransparent, setRenderTransparent] = useState<boolean>(false);
  const [matEditorOpen, setMatEditorOpen] = useState<boolean>(false);
  const [insetMode, setInsetMode] = useState<InsetMode>('boundary');
  const [insetAmount, setInsetAmount] = useState<number>(0.16);
  const [insetDepth, setInsetDepth] = useState<number>(0);
  const [activeMeshTool, setActiveMeshTool] = useState<
    'extrude' | 'inset' | 'loop_cut' | 'bevel' | 'merge_weld' | 'bridge_fill'
  >('extrude');
  const [extrudeDist, setExtrudeDist] = useState<number>(0.35);
  const [cutAxis, setCutAxis] = useState<'x' | 'y' | 'z'>('y');
  const [cutRatio, setCutRatio] = useState<number>(0.5);
  const [bevelWidth, setBevelWidth] = useState<number>(0.08);
  const [bevelSegments, setBevelSegments] = useState<number>(2);
  const [weldMode, setWeldMode] = useState<WeldMode>('distance');
  const [weldThreshold, setWeldThreshold] = useState<number>(0.08);
  const [bridgeSegments, setBridgeSegments] = useState<number>(1);
  const [bridgeTwist, setBridgeTwist] = useState<number>(0);

  const getMeshToolOpts = (
    cmd: 'extrude' | 'inset' | 'loop_cut' | 'bevel' | 'merge_weld' | 'bridge_fill'
  ): MeshEditOptions => {
    switch (cmd) {
      case 'extrude':
        return { amount: extrudeDist };
      case 'inset':
        return { amount: insetAmount, depth: insetDepth, insetMode };
      case 'loop_cut':
        return { axis: cutAxis, ratio: cutRatio };
      case 'bevel':
        return { amount: bevelWidth, segments: bevelSegments };
      case 'merge_weld':
        return { weldMode, weldThreshold };
      case 'bridge_fill':
        return { segments: bridgeSegments, twist: bridgeTwist };
    }
  };

  const runMeshTool = (
    cmd: 'extrude' | 'inset' | 'loop_cut' | 'bevel' | 'merge_weld' | 'bridge_fill'
  ) => {
    onRunMeshEdit?.(cmd, getMeshToolOpts(cmd));
  };

  useEffect(() => {
    if (openMaterialEditorSignal && openMaterialEditorSignal > 0) {
      setMatEditorOpen(true);
    }
  }, [openMaterialEditorSignal]);

  const readImageAsDataUrl = (file: File | undefined, cb: (url: string, name: string) => void) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') cb(reader.result, file.name);
    };
    reader.readAsDataURL(file);
  };

  const selectedSummary =
    state.sceneObjects.find((obj) => obj.id === state.selectedObjectId) || null;
  const isFaceMode = state.selectionLevel === 'face';
  const hasFaceSelection = Boolean(
    state.selectedFaceLabel && state.selectedFaceCount && state.selectedFaceCount > 0
  );
  const activeMatCfg =
    (hasFaceSelection && state.selectedFaceMaterialConfig) ||
    selectedSummary?.materialConfig ||
    DEFAULT_MATERIAL_CONFIG;

  const camSettings: CameraSettings3D = state.cameraSettings || {
    fovDeg: 42,
    dofEnabled: false,
    dofFocusDist: 5.5,
    dofAperture: 0.25,
  };
  const currentProjection = state.projection || 'perspective';
  const currentShading = state.shadingMode || (state.wireOverlay ? 'wireframe' : 'material');
  const currentSnapMode = state.snapMode || (state.snapEnabled ? 'grid' : 'off');
  const currentShadow = state.shadowMode || 'soft';
  const currentEnv = state.envPreset || 'studio';
  const showGrid = state.showGrid !== false;
  const showAxes = state.showAxes !== false;
  const showOutline = state.showOutline !== false;
  const currentUnit: SceneUnitId = state.unit || 'm';
  const unitInfo = UNIT_FACTORS[currentUnit];

  const togglePopover = (
    id: Exclude<Ribbon3DPopoverId, null>,
    anchorEl?: HTMLElement | null
  ) => {
    if (activePopover === id) {
      onChangePopover(null);
      return;
    }
    const maxWidth =
      id === 'modifiers'
        ? 520
        : id === 'materials'
        ? 430
        : id === 'rendering' || id === 'settings' || id === 'modeling' || id === 'viewport'
        ? 380
        : id === 'primitives'
        ? 360
        : 320;
    if (anchorEl) {
      const rect = anchorEl.getBoundingClientRect();
      setPopoverPos({
        top: rect.bottom + 5,
        left: Math.max(8, Math.min(rect.left, window.innerWidth - maxWidth - 12)),
      });
    } else if (ribbonRef.current) {
      const rect = ribbonRef.current.getBoundingClientRect();
      setPopoverPos({ top: rect.bottom + 5, left: 24 });
    }
    onChangePopover(id);
  };

  useEffect(() => {
    if (!activePopover) return;
    const handleOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (popoverRef.current?.contains(target) || ribbonRef.current?.contains(target)) {
        return;
      }
      onChangePopover(null);
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onChangePopover(null);
    };
    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleKey);
    };
  }, [activePopover, onChangePopover]);

  const ribbonBg = isDark
    ? 'bg-[#2c3038] border-[#484e5a] text-zinc-100'
    : 'bg-[#dde2e9] border-[#bfc6d1] text-zinc-900';

  const panelCardClass = (active = false) =>
    `shrink-0 flex flex-col justify-between rounded-sm border px-[5px] pt-[2px] pb-[2px] transition ${
      active
        ? isDark
          ? 'bg-[#363d4b] border-sky-500/80 shadow-inner'
          : 'bg-white border-[#0078d7] shadow-xs'
        : isDark
        ? 'bg-[#373b44] border-[#4e5462]'
        : 'bg-[#f4f6f9] border-[#c4cbd6]'
    }`;

  const panelHeaderClass = (active = false) =>
    `mt-[2px] pt-[2px] border-t text-[9px] leading-none font-semibold tracking-tight flex items-center justify-center gap-0.5 cursor-pointer transition whitespace-nowrap ${
      active
        ? isDark
          ? 'border-sky-500/40 text-sky-300'
          : 'border-[#0078d7]/30 text-[#0078d7]'
        : isDark
        ? 'border-white/10 text-zinc-300 hover:text-white'
        : 'border-black/10 text-slate-600 hover:text-slate-900'
    }`;

  const miniBtnClass = (active = false) =>
    `px-1 h-[18px] rounded-xs text-[9.5px] flex items-center justify-center gap-0.5 transition cursor-pointer whitespace-nowrap shrink-0 ${
      active
        ? 'bg-[#0078d7] text-white font-semibold'
        : isDark
        ? 'text-zinc-100 hover:bg-[#4f5563]'
        : 'text-slate-800 hover:bg-[#d8dee8]'
    }`;

  const iconBtnClass = (active = false) =>
    `w-[19px] h-[18px] rounded-xs flex items-center justify-center transition cursor-pointer shrink-0 ${
      active
        ? 'bg-[#0078d7] text-white font-semibold'
        : isDark
        ? 'text-zinc-100 hover:bg-[#4f5563]'
        : 'text-slate-800 hover:bg-[#d8dee8]'
    }`;

  const labeledBtnClass = (active = false) =>
    `h-[18px] px-[3px] rounded-xs text-[8.5px] leading-none flex items-center justify-start gap-[2.5px] transition cursor-pointer whitespace-nowrap shrink-0 ${
      active
        ? 'bg-[#0078d7] text-white font-semibold'
        : isDark
        ? 'text-zinc-100 hover:bg-[#4f5563]'
        : 'text-slate-800 hover:bg-[#d8dee8]'
    }`;

  const largeBtnClass = (active = false) =>
    `px-0.5 py-0.5 rounded-xs flex flex-col items-center justify-center gap-0.5 transition cursor-pointer shrink-0 ${
      active
        ? 'bg-[#0078d7]/25 ring-1 ring-[#38bdf8]'
        : isDark
        ? 'hover:bg-[#4f5563]'
        : 'hover:bg-[#d8dee8]'
    }`;

  const popoverSurface = isDark
    ? 'bg-[#262a33] border-[#4b515e] text-zinc-100'
    : 'bg-white border-zinc-300 text-zinc-900';

  const inputSurface = isDark
    ? 'bg-[#1d2028] border-[#454b57] text-zinc-100'
    : 'bg-white border-zinc-300 text-zinc-900';

  const quickPresetGrid: MaterialPresetId[] = [
    'matte_clay',
    'satin_plastic',
    'car_paint',
    'brushed_aluminum',
    'gold_24k',
    'copper_burnished',
    'obsidian_chrome',
    'crystal_glass',
    'neon_emissive',
  ];

  const basicPrimitives = PRIMITIVE_CATALOG.filter(
    (p) => !['arch_column', 'studio_lamp', 'gear_assembly'].includes(p.kind)
  );
  const assemblyPrimitives = PRIMITIVE_CATALOG.filter((p) =>
    ['arch_column', 'studio_lamp', 'gear_assembly'].includes(p.kind)
  );

  return (
    <div
      ref={ribbonRef}
      className={`relative px-1.5 py-[3px] flex items-stretch justify-start gap-1 overflow-x-auto border-t select-none ${ribbonBg}`}
      style={{ fontFamily: 'Segoe UI, Tahoma, sans-serif' }}
    >
      {/* Hidden shared file inputs for 3D Import & HDRI */}
      <input
        ref={import3DInputRef}
        type="file"
        accept=".obj,.stl,.glb,.gltf"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f && onImport3DFile) onImport3DFile(f);
          e.target.value = '';
        }}
      />
      <input
        ref={hdriInputRef}
        type="file"
        accept=".hdr"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f && onUploadHdri) onUploadHdri(f);
          e.target.value = '';
        }}
      />

      {/* =====================================================================
          PANEL 1: CREATE PRIMITIVE
         ===================================================================== */}
      <div className={panelCardClass(activePopover === 'primitives')}>
        <div className="flex items-center justify-center gap-[2px] h-[56px]">
          <button
            type="button"
            onClick={() => onAddPrimitive('cube')}
            title="Create 3D Box / Cube"
            className={`${largeBtnClass(false)} w-[30px] h-[54px]`}
          >
            {renderPrimitiveIcon('cube', 'w-5 h-5')}
            <span className="text-[8.5px] leading-none">Box</span>
          </button>

          <div className="grid grid-cols-3 gap-x-[2px] gap-y-[1px] content-center">
            <button type="button" onClick={() => onAddPrimitive('sphere')} className={labeledBtnClass()} title="Add Sphere">
              {renderPrimitiveIcon('sphere', 'w-3 h-3 shrink-0')}
              <span>Sphere</span>
            </button>
            <button type="button" onClick={() => onAddPrimitive('cylinder')} className={labeledBtnClass()} title="Add Cylinder">
              {renderPrimitiveIcon('cylinder', 'w-3 h-3 shrink-0')}
              <span>Cylinder</span>
            </button>
            <button type="button" onClick={() => onAddPrimitive('cone')} className={labeledBtnClass()} title="Add Cone">
              {renderPrimitiveIcon('cone', 'w-3 h-3 shrink-0')}
              <span>Cone</span>
            </button>

            <button type="button" onClick={() => onAddPrimitive('torus')} className={labeledBtnClass()} title="Add Torus">
              {renderPrimitiveIcon('torus', 'w-3 h-3 shrink-0')}
              <span>Torus</span>
            </button>
            <button type="button" onClick={() => onAddPrimitive('plane')} className={labeledBtnClass()} title="Add Plane">
              {renderPrimitiveIcon('plane', 'w-3 h-3 shrink-0')}
              <span>Plane</span>
            </button>
            <button type="button" onClick={() => onAddPrimitive('capsule')} className={labeledBtnClass()} title="Add Capsule">
              {renderPrimitiveIcon('capsule', 'w-3 h-3 shrink-0')}
              <span>Capsule</span>
            </button>

            <button type="button" onClick={() => onAddPrimitive('torus_knot')} className={labeledBtnClass()} title="Add Torus Knot">
              {renderPrimitiveIcon('torus_knot', 'w-3 h-3 shrink-0')}
              <span>Knot</span>
            </button>
            <button type="button" onClick={() => onAddPrimitive('icosahedron')} className={labeledBtnClass()} title="Add Geodesic">
              {renderPrimitiveIcon('icosahedron', 'w-3 h-3 shrink-0')}
              <span>Geo</span>
            </button>
            <button
              type="button"
              onClick={(e) => togglePopover('primitives', e.currentTarget)}
              className={labeledBtnClass(activePopover === 'primitives')}
              title="Open All Primitives & Assemblies Panel"
            >
              <CadGrid2x2Icon className="w-3 h-3 shrink-0" />
              <span>More</span>
            </button>
          </div>
        </div>
        <button
          type="button"
          onClick={(e) => togglePopover('primitives', e.currentTarget)}
          title="Create Primitive"
          className={panelHeaderClass(activePopover === 'primitives')}
        >
          {renderPrimitiveIcon('cube', 'w-2.5 h-2.5 shrink-0')}
          <span>Primitives</span>
          <ChevronDown className="w-2 h-2 shrink-0" />
        </button>
      </div>

      {/* =====================================================================
          PANEL 1B: CONVERTIBLE SHAPES (2D Parametric Shapes ↔ 3D)
         ===================================================================== */}
      <div className={panelCardClass(activePopover === 'convertible' || Boolean(state.activeDrawShape))}>
        <div className="flex items-center justify-center h-[56px]">
          <div className="grid grid-cols-3 gap-x-[2px] gap-y-[1px]">
            {(
              [
                { kind: 'line', label: 'Line' },
                { kind: 'rectangle', label: 'Rect' },
                { kind: 'circle', label: 'Circle' },
                { kind: 'ellipse', label: 'Ellipse' },
                { kind: 'polygon', label: 'Poly' },
                { kind: 'star', label: 'Star' },
                { kind: 'text', label: 'Text' },
                { kind: 'arrow', label: 'Arrow' },
              ] as { kind: ConvertibleShapeKind; label: string }[]
            ).map((s) => (
              <button
                key={s.kind}
                type="button"
                onClick={() => onAddConvertibleShape?.(s.kind)}
                className={labeledBtnClass(state.activeDrawShape === s.kind)}
                title={`Draw 2D ${s.label} in viewport (${s.kind === 'text' ? 'click to place' : 'click & drag to draw'})`}
              >
                {renderConvertibleShapeIcon(s.kind, 'w-3 h-3 shrink-0')}
                <span>{s.label}</span>
              </button>
            ))}
            <button
              type="button"
              onClick={(e) => togglePopover('convertible', e.currentTarget)}
              className={labeledBtnClass(activePopover === 'convertible')}
              title="Open All Convertible Shapes Panel"
            >
              <CadGrid2x2Icon className="w-3 h-3 shrink-0" />
              <span>More</span>
            </button>
          </div>
        </div>
        <button
          type="button"
          onClick={(e) => togglePopover('convertible', e.currentTarget)}
          title="Convertible Shapes"
          className={panelHeaderClass(activePopover === 'convertible' || Boolean(state.activeDrawShape))}
        >
          <CadConvertTo3DIcon className="w-2.5 h-2.5 shrink-0" />
          <span>Shapes</span>
          <ChevronDown className="w-2 h-2 shrink-0" />
        </button>
      </div>

      {/* =====================================================================
          PANEL 2: MODELING (Extrude 2D, Mesh Edit Commands, Edit Level)
         ===================================================================== */}
      <div className={panelCardClass(activePopover === 'modeling' || activePopover === 'extrude')}>
        <div className="flex items-center justify-center gap-[2px] h-[56px]">
          <button
            type="button"
            onClick={onExtrudeFrom2D}
            title={
              hasActive2DObject
                ? 'Extrude Selected 2D Object → 3D'
                : 'Select a 2D shape first or open Modeling panel for profiled solids'
            }
            className={`${largeBtnClass(hasActive2DObject)} w-[36px] h-[54px]`}
          >
            <CadExtrudeIcon className="w-5 h-5" />
            <span className="text-[8px] leading-tight">Extrude</span>
            <span className="text-[7px] leading-none opacity-75">2D→3D</span>
          </button>

          <div className="grid grid-cols-3 gap-x-[2px] gap-y-[1px] content-center">
            <button
              type="button"
              onClick={() => runMeshTool('extrude')}
              className={labeledBtnClass()}
              title={`Face Extrude (E) — click face & drag to extrude (${extrudeDist >= 0 ? '+' : ''}${extrudeDist.toFixed(2)})`}
            >
              <CadExtrudeIcon className="w-3 h-3 shrink-0" />
              <span>Face Extrude</span>
            </button>
            <button
              type="button"
              onClick={() => runMeshTool('inset')}
              className={labeledBtnClass()}
              title={`Inset Faces (${insetMode === 'boundary' ? 'Outer Boundary' : 'Individual Faces'} · border ${insetAmount.toFixed(2)})`}
            >
              <CadInsetIcon className="w-3 h-3 shrink-0" />
              <span>Inset</span>
            </button>
            <button
              type="button"
              onClick={() => runMeshTool('loop_cut')}
              className={labeledBtnClass()}
              title={`Loop Cut (${cutAxis.toUpperCase()} @ ${Math.round(cutRatio * 100)}%)`}
            >
              <CadLoopCutIcon className="w-3 h-3 shrink-0" />
              <span>Loop Cut</span>
            </button>

            <button
              type="button"
              onClick={() => runMeshTool('bevel')}
              className={labeledBtnClass()}
              title={`Bevel (${bevelWidth.toFixed(2)} · ${bevelSegments === 1 ? 'Chamfer' : `${bevelSegments} segs`})`}
            >
              <CadBevelIcon className="w-3 h-3 shrink-0" />
              <span>Bevel</span>
            </button>
            <button
              type="button"
              onClick={() => runMeshTool('merge_weld')}
              className={labeledBtnClass()}
              title={`Weld (${weldMode === 'center' ? 'At Center' : `By Dist ${weldThreshold.toFixed(2)}`})`}
            >
              <CadWeldIcon className="w-3 h-3 shrink-0" />
              <span>Weld</span>
            </button>
            <button
              type="button"
              onClick={() => runMeshTool('bridge_fill')}
              className={labeledBtnClass()}
              title={`Bridge (${bridgeSegments} segs${bridgeTwist ? ` · twist ${bridgeTwist}` : ''})`}
            >
              <CadBridgeIcon className="w-3 h-3 shrink-0" />
              <span>Bridge</span>
            </button>

            <button
              type="button"
              onClick={() => onSetSelectionLevel?.('object')}
              className={labeledBtnClass(state.selectionLevel === 'object' || !state.selectionLevel)}
              title="Object Mode"
            >
              <CadObjectIcon className="w-3 h-3 shrink-0" />
              <span>Object</span>
            </button>
            <button
              type="button"
              onClick={() => onSetSelectionLevel?.('face')}
              className={labeledBtnClass(state.selectionLevel === 'face')}
              title="Face Selection Mode (Tab / 3)"
            >
              <CadFaceIcon className="w-3 h-3 shrink-0" />
              <span>Face</span>
            </button>
            <button
              type="button"
              onClick={(e) => togglePopover('modeling', e.currentTarget)}
              className={labeledBtnClass(activePopover === 'modeling')}
              title="Open Full Modeling Panel"
            >
              <CadGrid2x2Icon className="w-3 h-3 shrink-0" />
              <span>More</span>
            </button>
          </div>
        </div>
        <button
          type="button"
          onClick={(e) => togglePopover('modeling', e.currentTarget)}
          title="Modeling"
          className={panelHeaderClass(activePopover === 'modeling' || activePopover === 'extrude')}
        >
          <CadExtrudeIcon className="w-2.5 h-2.5 shrink-0" />
          <span>Modeling</span>
          <ChevronDown className="w-2 h-2 shrink-0" />
        </button>
      </div>

      {/* =====================================================================
          PANEL 3: MODIFIERS (Non-Destructive Stack & Bake)
         ===================================================================== */}
      <div className={panelCardClass(activePopover === 'modifiers')}>
        <div className="flex items-center justify-center h-[56px]">
          <div className="grid grid-cols-5 gap-x-[2px] gap-y-[1px] content-center">
            <button type="button" onClick={() => onAddModifier('boolean')} className={labeledBtnClass()} title="Boolean Union / Difference / Intersect">
              {renderModifierIcon('boolean', 'w-3 h-3 shrink-0')}
              <span>Boolean</span>
            </button>
            <button type="button" onClick={() => onAddModifier('subdivision')} className={labeledBtnClass()} title="Subdivision Surface">
              {renderModifierIcon('subdivision', 'w-3 h-3 shrink-0')}
              <span>Subdiv</span>
            </button>
            <button type="button" onClick={() => onAddModifier('mirror')} className={labeledBtnClass()} title="Mirror Across Axis">
              {renderModifierIcon('mirror', 'w-3 h-3 shrink-0')}
              <span>Mirror</span>
            </button>
            <button type="button" onClick={() => onAddModifier('solidify')} className={labeledBtnClass()} title="Add Thickness (Solidify)">
              {renderModifierIcon('solidify', 'w-3 h-3 shrink-0')}
              <span>Solidify</span>
            </button>
            <button
              type="button"
              onClick={() => onDuplicateSelected(false)}
              disabled={!selectedSummary}
              title="Clone Selected Object (Ctrl+D)"
              className={`${labeledBtnClass(false)} disabled:opacity-40`}
            >
              <CadCloneIcon className="w-3 h-3 shrink-0" />
              <span>Clone</span>
            </button>

            <button type="button" onClick={() => onAddModifier('array')} className={labeledBtnClass()} title="Linear / Radial Array">
              {renderModifierIcon('array', 'w-3 h-3 shrink-0')}
              <span>Array</span>
            </button>
            <button type="button" onClick={() => onAddModifier('bevel')} className={labeledBtnClass()} title="Bevel / Chamfer">
              {renderModifierIcon('bevel', 'w-3 h-3 shrink-0')}
              <span>Bevel</span>
            </button>
            <button type="button" onClick={() => onAddModifier('bend')} className={labeledBtnClass()} title="Bend Deformation">
              {renderModifierIcon('bend', 'w-3 h-3 shrink-0')}
              <span>Bend</span>
            </button>
            <button type="button" onClick={() => onAddModifier('twist')} className={labeledBtnClass()} title="Helical Twist">
              {renderModifierIcon('twist', 'w-3 h-3 shrink-0')}
              <span>Twist</span>
            </button>
            <button
              type="button"
              onClick={() => onDuplicateSelected(true)}
              disabled={!selectedSummary}
              title="Instanced Clone (Linked Copy, Alt+D)"
              className={`${labeledBtnClass(false)} disabled:opacity-40`}
            >
              <CadInstanceIcon className="w-3 h-3 shrink-0" />
              <span>Instance</span>
            </button>

            <button type="button" onClick={() => onAddModifier('taper')} className={labeledBtnClass()} title="Taper Deformation">
              {renderModifierIcon('taper', 'w-3 h-3 shrink-0')}
              <span>Taper</span>
            </button>
            <button type="button" onClick={() => onAddModifier('displace')} className={labeledBtnClass()} title="Surface Displace">
              {renderModifierIcon('displace', 'w-3 h-3 shrink-0')}
              <span>Displace</span>
            </button>
            <button
              type="button"
              onClick={onApplyAllModifiers}
              disabled={!selectedSummary || selectedSummary.modifiers.length === 0}
              title={`Apply / Bake All Modifiers (${selectedSummary?.modifiers.length || 0})`}
              className={`${labeledBtnClass(false)} relative disabled:opacity-40`}
            >
              <CadBakeIcon className="w-3 h-3 shrink-0" />
              <span>Bake</span>
              {selectedSummary && selectedSummary.modifiers.length > 0 && (
                <span className="absolute -top-[1px] -right-[1px] min-w-[10px] h-[10px] px-[2px] rounded-full bg-[#0078d7] text-white text-[6.5px] font-bold flex items-center justify-center leading-none">
                  {selectedSummary.modifiers.length}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={(e) => togglePopover('modifiers', e.currentTarget)}
              className={`${labeledBtnClass(activePopover === 'modifiers')} col-span-2 w-full justify-center`}
              title="Open Modifier Stack Panel"
            >
              <CadStackIcon className="w-3 h-3 shrink-0" />
              <span>Stack</span>
            </button>
          </div>
        </div>
        <button
          type="button"
          onClick={(e) => togglePopover('modifiers', e.currentTarget)}
          title="Modifiers"
          className={panelHeaderClass(activePopover === 'modifiers')}
        >
          <CadStackIcon className="w-2.5 h-2.5 shrink-0" />
          <span>Modifiers{selectedSummary?.modifiers.length ? `(${selectedSummary.modifiers.length})` : ''}</span>
          <ChevronDown className="w-2 h-2 shrink-0" />
        </button>
      </div>

      {/* =====================================================================
          GIZMO PANEL (Compact Dropdown Menu)
         ===================================================================== */}
      <div className={panelCardClass(activePopover === 'gizmo')}>
        <div className="flex items-center justify-center h-[56px] px-0.5">
          <button
            type="button"
            onClick={(e) => togglePopover('gizmo', e.currentTarget)}
            title="Open Gizmo, Selection Mode, Space, Snap & Axis Lock Menu"
            className={`${largeBtnClass(activePopover === 'gizmo')} w-[46px] h-[54px] gap-1`}
          >
            {state.selectionLevel === 'vertex' ? (
              <CadVertexIcon className="w-6 h-6 shrink-0" />
            ) : state.selectionLevel === 'edge' ? (
              <CadEdgeIcon className="w-6 h-6 shrink-0" />
            ) : state.selectionLevel === 'face' ? (
              <CadFaceIcon className="w-6 h-6 shrink-0" />
            ) : state.gizmoMode === 'rotate' ? (
              <CadRotateIcon className="w-6 h-6 shrink-0" />
            ) : state.gizmoMode === 'scale' ? (
              <CadScaleIcon className="w-6 h-6 shrink-0" />
            ) : state.gizmoMode === 'select' ? (
              <CadSelectIcon className="w-6 h-6 shrink-0" />
            ) : (
              <CadMoveIcon className="w-6 h-6 shrink-0" />
            )}
            <span className="text-[8.5px] font-medium leading-none flex items-center gap-0.5">
              <span>
                {state.selectionLevel === 'vertex'
                  ? 'Vert'
                  : state.selectionLevel === 'edge'
                  ? 'Edge'
                  : state.selectionLevel === 'face'
                  ? 'Face'
                  : state.gizmoMode === 'rotate'
                  ? 'Rot'
                  : state.gizmoMode === 'scale'
                  ? 'Scale'
                  : state.gizmoMode === 'select'
                  ? 'Sel'
                  : 'Move'}
              </span>
              <ChevronDown className="w-2.5 h-2.5 shrink-0 opacity-75" />
            </span>
          </button>
        </div>
        <button
          type="button"
          onClick={(e) => togglePopover('gizmo', e.currentTarget)}
          title="Gizmo"
          className={panelHeaderClass(activePopover === 'gizmo')}
        >
          <CadMoveIcon className="w-2.5 h-2.5 shrink-0" />
          <span>Gizmo</span>
          <ChevronDown className="w-2 h-2 shrink-0" />
        </button>
      </div>

      {/* =====================================================================
          PANEL 4: TRANSFORMERS (Compact Dropdown Menu)
         ===================================================================== */}
      <div className={panelCardClass(activePopover === 'coords')}>
        <div className="flex items-center justify-center h-[56px] px-0.5">
          <button
            type="button"
            onClick={(e) => togglePopover('coords', e.currentTarget)}
            title="Open Transform, Clone, Floor, Group, Delete, Snap, Axis Lock & Exact XYZ Menu"
            className={`${largeBtnClass(activePopover === 'coords')} w-[46px] h-[54px] gap-1`}
          >
            <CadPivotIcon className="w-6 h-6 shrink-0" />
            <span className="text-[8.5px] font-medium leading-none flex items-center gap-0.5">
              <span>Actions</span>
              <ChevronDown className="w-2.5 h-2.5 shrink-0 opacity-75" />
            </span>
          </button>
        </div>
        <button
          type="button"
          onClick={(e) => togglePopover('coords', e.currentTarget)}
          title="Transformers"
          className={panelHeaderClass(activePopover === 'coords')}
        >
          <CadMoveIcon className="w-2.5 h-2.5 shrink-0" />
          <span>Transform</span>
          <ChevronDown className="w-2 h-2 shrink-0" />
        </button>
      </div>

      {/* =====================================================================
          PANEL 5: MATERIAL EDITOR (Single Editor Trigger → Floating Window)
         ===================================================================== */}
      <div className={panelCardClass(matEditorOpen)}>
        <div className="flex items-center justify-center h-[56px] px-1">
          <button
            type="button"
            onClick={() => {
              onChangePopover(null);
              setMatEditorOpen((o) => !o);
            }}
            title="Open Material Editor Window"
            className={`${largeBtnClass(matEditorOpen)} w-[46px] h-[54px] gap-1`}
          >
            <span
              className="w-7 h-7 rounded-full border border-black/30 shadow-inner shrink-0"
              style={{
                background: activeMatCfg.customTextureUrl
                  ? `center / cover no-repeat url("${activeMatCfg.customTextureUrl}")`
                  : MATERIAL_PRESETS[activeMatCfg.presetId]?.swatchCss || activeMatCfg.color,
              }}
            />
            <span className="text-[9px] font-medium leading-none">Editor</span>
          </button>
        </div>
        <button
          type="button"
          onClick={() => {
            onChangePopover(null);
            setMatEditorOpen((o) => !o);
          }}
          title="Open Material Editor Window"
          className={panelHeaderClass(matEditorOpen)}
        >
          <CadMaterialIcon className="w-2.5 h-2.5 shrink-0" />
          <span>Materials</span>
        </button>
      </div>

      {/* =====================================================================
          VIEWPORT PANEL (Moved from Floating ViewportSettingsBar into Ribbon)
         ===================================================================== */}
      <div className={panelCardClass(activePopover === 'viewport')}>
        <div className="flex flex-col justify-center gap-[2px] h-[56px]">
          <div className="flex items-center justify-center gap-[2px]">
            <select
              value={
                state.activeView === 'custom'
                  ? 'custom'
                  : state.activeView === 'iso'
                  ? 'se_iso'
                  : state.activeView || 'persp'
              }
              onChange={(e) => {
                const v = e.target.value;
                if (v !== 'custom') onSetCameraPreset(v as Camera3DPreset);
              }}
              title="Camera Angle Presets"
              className={`h-[18px] px-0.5 rounded-xs border text-[9px] w-[70px] outline-none cursor-pointer ${inputSurface}`}
            >
              {state.activeView === 'custom' && <option value="custom">Custom</option>}
              <option value="persp">Persp</option>
              <option value="top">Top (7)</option>
              <option value="bottom">Bottom</option>
              <option value="front">Front (1)</option>
              <option value="back">Back</option>
              <option value="left">Left</option>
              <option value="right">Right (3)</option>
              <option value="se_iso">SE Iso (H)</option>
              <option value="sw_iso">SW Iso</option>
              <option value="ne_iso">NE Iso</option>
              <option value="nw_iso">NW Iso</option>
              {state.activeView === 'focus' && <option value="focus">Focus</option>}
            </select>
            <button
              type="button"
              onClick={() =>
                onSetProjection?.(currentProjection === 'perspective' ? 'orthographic' : 'perspective')
              }
              title={`Toggle Perspective / Orthographic (Num 5) — Current: ${currentProjection}`}
              className={`${iconBtnClass(currentProjection === 'orthographic')} text-[8.5px] font-bold`}
            >
              {currentProjection === 'perspective' ? 'P' : 'O'}
            </button>
          </div>

          <div className="flex items-center justify-center gap-[2px]">
            <select
              value={currentShading === 'shaded' ? 'material' : currentShading}
              onChange={(e) => onSetShadingMode?.(e.target.value as ViewportShadingMode)}
              title="Shading / Visual Style"
              className={`h-[18px] px-0.5 rounded-xs border text-[9px] w-[70px] outline-none cursor-pointer ${inputSurface}`}
            >
              <option value="wireframe">Wire</option>
              <option value="solid">Solid</option>
              <option value="material">Material</option>
              <option value="rendered">Render</option>
              <option value="xray">X-Ray</option>
            </select>
            {onToggleOutliner ? (
              <button
                type="button"
                onClick={() => onToggleOutliner()}
                title="Toggle Scene Inspector Panel"
                className={iconBtnClass(Boolean(state.outlinerOpen))}
              >
                <CadInspectorIcon className="w-3.5 h-3.5 shrink-0" />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onSetCameraPreset('se_iso')}
                title="Reset View — SE Iso (H)"
                className={iconBtnClass()}
              >
                <CadHomeIcon className="w-3.5 h-3.5 shrink-0" />
              </button>
            )}
          </div>

          <div className="flex items-center justify-center gap-[2px]">
            <button type="button" onClick={onToggleGrid} className={iconBtnClass(showGrid)} title="Toggle Ground Grid">
              <CadGridIcon className="w-3 h-3 shrink-0" />
            </button>
            <button type="button" onClick={onToggleAxes} className={iconBtnClass(showAxes)} title="Toggle Axis Lines (X, Y, Z)">
              <span className="font-bold text-[8px] leading-none">
                <span className="text-red-400">X</span>
                <span className="text-emerald-400">Y</span>
              </span>
            </button>
            <button type="button" onClick={onToggleOutline} className={iconBtnClass(showOutline)} title="Toggle Selection Outline / BBox">
              <CadBBoxIcon className="w-3 h-3 shrink-0" />
            </button>
            <button
              type="button"
              onClick={() => onSetCameraPreset('focus')}
              disabled={!selectedSummary}
              title="Fit Selected Object (F)"
              className={`${iconBtnClass()} disabled:opacity-40`}
            >
              <CadFocusIcon className="w-3 h-3 shrink-0" />
            </button>
            <button
              type="button"
              onClick={() => onSetCameraPreset('se_iso')}
              title="Reset View — SE Iso (H)"
              className={iconBtnClass()}
            >
              <CadHomeIcon className="w-3 h-3 shrink-0" />
            </button>
            {state.axisLock && (
              <button
                type="button"
                onClick={() => onSetAxisLock?.(null)}
                title="Click to unlock axis"
                className={`px-0.5 h-[16px] rounded-xs text-[8px] font-bold uppercase text-white cursor-pointer shrink-0 ${
                  state.axisLock === 'x'
                    ? 'bg-red-600'
                    : state.axisLock === 'y'
                    ? 'bg-emerald-600'
                    : 'bg-blue-600'
                }`}
              >
                {state.axisLock}×
              </button>
            )}
          </div>
        </div>
        <button
          type="button"
          onClick={(e) => togglePopover('viewport', e.currentTarget)}
          title="Viewport"
          className={panelHeaderClass(activePopover === 'viewport')}
        >
          <CadEyeIcon className="w-2.5 h-2.5 shrink-0" />
          <span>Viewport</span>
          <ChevronDown className="w-2 h-2 shrink-0" />
        </button>
      </div>

      {/* =====================================================================
          PANEL 6: SETTINGS (Scene Object, Unit Setup, Undo/Redo, Outliner)
         ===================================================================== */}
      <div className={panelCardClass(activePopover === 'settings')}>
        <div className="flex flex-col justify-center gap-[2px] h-[56px]">
          <div className="flex items-center justify-center gap-[2px]">
            <select
              value={state.selectedObjectId || ''}
              onChange={(e) => onSelectObjectById(e.target.value)}
              title="Active Scene Object"
              className={`h-[18px] px-0.5 rounded-xs border text-[9px] w-[90px] outline-none ${inputSurface}`}
            >
              <option value="">Scene ({state.sceneObjects.length})</option>
              {state.sceneObjects.map((obj) => (
                <option key={obj.id} value={obj.id}>
                  {obj.name}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center justify-center gap-[2px]">
            <CadRulerIcon className="w-3 h-3 shrink-0" />
            <select
              value={currentUnit}
              onChange={(e) => onSetUnit?.(e.target.value as SceneUnitId)}
              title="Scene Unit Setup (mm / cm / m / in / ft)"
              className={`h-[18px] px-0.5 rounded-xs border text-[9px] font-semibold outline-none cursor-pointer ${inputSurface}`}
            >
              <option value="mm">mm</option>
              <option value="cm">cm</option>
              <option value="m">m</option>
              <option value="in">in</option>
              <option value="ft">ft</option>
            </select>
            <span className="text-[8px] opacity-70 truncate max-w-[40px]" title={`1 grid = ${unitInfo.factor}${unitInfo.label}`}>
              {unitInfo.factor}{unitInfo.label}
            </span>
          </div>

          <div className="flex items-center justify-center gap-[2px]">
            {onUndo && (
              <button type="button" onClick={onUndo} disabled={!state.canUndo} className={`${iconBtnClass()} disabled:opacity-35`} title="Undo (Ctrl+Z)">
                <CadUndoIcon className="w-3.5 h-3.5 shrink-0" />
              </button>
            )}
            {onRedo && (
              <button type="button" onClick={onRedo} disabled={!state.canRedo} className={`${iconBtnClass()} disabled:opacity-35`} title="Redo (Ctrl+Y)">
                <CadRedoIcon className="w-3.5 h-3.5 shrink-0" />
              </button>
            )}
            {onToggleOutliner && (
              <button
                type="button"
                onClick={() => onToggleOutliner('outliner')}
                className={iconBtnClass(Boolean(state.outlinerOpen && state.outlinerTab === 'outliner'))}
                title="Open Outliner / Scene Tree"
              >
                <CadOutlinerIcon className="w-3.5 h-3.5 shrink-0" />
              </button>
            )}
            <button
              type="button"
              onClick={(e) => togglePopover('settings', e.currentTarget)}
              className={iconBtnClass(activePopover === 'settings')}
              title="Open All Scene & Unit Settings"
            >
              <CadSettingsIcon className="w-3 h-3 shrink-0" />
            </button>
          </div>
        </div>
        <button
          type="button"
          onClick={(e) => togglePopover('settings', e.currentTarget)}
          title="Settings"
          className={panelHeaderClass(activePopover === 'settings')}
        >
          <CadSettingsIcon className="w-2.5 h-2.5 shrink-0" />
          <span>Settings</span>
          <ChevronDown className="w-2 h-2 shrink-0" />
        </button>
      </div>

      {/* =====================================================================
          PANEL 7: RENDERING (Compact Dropdown Menu)
         ===================================================================== */}
      <div className={panelCardClass(activePopover === 'rendering')}>
        <div className="flex items-center justify-center h-[56px] px-0.5">
          <button
            type="button"
            onClick={(e) => togglePopover('rendering', e.currentTarget)}
            title="Open Rendering, Send to 2D, Lights, HDRI & Import/Export Menu"
            className={`${largeBtnClass(activePopover === 'rendering')} w-[46px] h-[54px] gap-1`}
          >
            <CadCameraIcon className="w-6 h-6 shrink-0" />
            <span className="text-[8.5px] font-medium leading-none flex items-center gap-0.5">
              <span>Output</span>
              <ChevronDown className="w-2.5 h-2.5 shrink-0 opacity-75" />
            </span>
          </button>
        </div>
        <button
          type="button"
          onClick={(e) => togglePopover('rendering', e.currentTarget)}
          title="Rendering"
          className={panelHeaderClass(activePopover === 'rendering')}
        >
          <CadCameraIcon className="w-2.5 h-2.5 shrink-0" />
          <span>Render</span>
          <ChevronDown className="w-2 h-2 shrink-0" />
        </button>
      </div>

      {/* =====================================================================
          SEPARATE ANCHORED COMMAND PANELS (One Dedicated Popover Per Ribbon Group)
         ===================================================================== */}
      {activePopover && (
        <div
          ref={popoverRef}
          style={{ top: popoverPos.top, left: popoverPos.left }}
          className={`fixed z-[999] rounded-sm border shadow-2xl p-3 text-xs ${popoverSurface}`}
        >
          {/* 1. CREATE PRIMITIVE PANEL */}
          {activePopover === 'primitives' && (
            <div className="w-[340px] space-y-2.5">
              <div className="flex items-center justify-between border-b border-current/15 pb-1.5">
                <span className="font-semibold flex items-center gap-1.5">
                  <CadObjectIcon className="w-4 h-4 shrink-0" />
                  <span>Create Primitive Panel</span>
                </span>
                <span className="text-[10px] opacity-65">{PRIMITIVE_CATALOG.length} shapes</span>
              </div>

              <div className="space-y-1">
                <div className="text-[10px] uppercase tracking-wider opacity-60 font-semibold">Basic Solids & Profiles</div>
                <div className="grid grid-cols-3 gap-1.5">
                  {basicPrimitives.map((item) => (
                    <button
                      key={item.kind}
                      type="button"
                      onClick={() => {
                        onAddPrimitive(item.kind);
                        onChangePopover(null);
                      }}
                      className={`px-2 py-1.5 rounded border text-[11px] text-left flex items-center gap-1.5 cursor-pointer transition ${inputSurface} ${
                        isDark ? 'hover:border-sky-400' : 'hover:border-[#0078d7]'
                      }`}
                    >
                      {renderPrimitiveIcon(item.kind, 'w-3.5 h-3.5 shrink-0')}
                      <span className="truncate">{item.label}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1 pt-1 border-t border-current/15">
                <div className="text-[10px] uppercase tracking-wider opacity-60 font-semibold">Composite Assemblies</div>
                <div className="grid grid-cols-3 gap-1.5">
                  {assemblyPrimitives.map((item) => (
                    <button
                      key={item.kind}
                      type="button"
                      onClick={() => {
                        onAddPrimitive(item.kind);
                        onChangePopover(null);
                      }}
                      className={`px-2 py-1.5 rounded border text-[11px] text-left flex items-center gap-1.5 cursor-pointer transition ${inputSurface} ${
                        isDark ? 'hover:border-sky-400' : 'hover:border-[#0078d7]'
                      }`}
                    >
                      {renderPrimitiveIcon(item.kind, 'w-3.5 h-3.5 shrink-0')}
                      <span className="truncate">{item.label}</span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* 1B. CONVERTIBLE SHAPES PANEL */}
          {activePopover === 'convertible' && (
            <div className="w-[360px] space-y-2.5">
              <div className="flex items-center justify-between border-b border-current/15 pb-1.5">
                <span className="font-semibold flex items-center gap-1.5">
                  <CadConvertTo3DIcon className="w-4 h-4 shrink-0" />
                  <span>Convertible Shapes (2D ↔ 3D)</span>
                </span>
                <span className="text-[10px] opacity-65">Live parametric</span>
              </div>

              <div className="grid grid-cols-2 gap-1.5">
                {CONVERTIBLE_SHAPE_CATALOG.map((item) => (
                  <button
                    key={item.kind}
                    type="button"
                    onClick={() => {
                      onAddConvertibleShape?.(item.kind);
                      onChangePopover(null);
                    }}
                    className={`px-2 py-1.5 rounded border text-[11px] text-left flex items-center gap-2 cursor-pointer transition ${
                      state.activeDrawShape === item.kind
                        ? 'bg-[#0078d7] border-[#0078d7] text-white font-semibold'
                        : `${inputSurface} ${isDark ? 'hover:border-sky-400' : 'hover:border-[#0078d7]'}`
                    }`}
                    title={`${item.description} (${item.kind === 'text' ? 'Click in viewport to place' : 'Click & drag in viewport to draw'})`}
                  >
                    {renderConvertibleShapeIcon(item.kind, 'w-4 h-4 shrink-0')}
                    <span className="truncate">{item.label}</span>
                  </button>
                ))}
              </div>

              <div className="pt-1.5 border-t border-current/15 space-y-1.5">
                <div className="text-[10px] opacity-65 leading-relaxed">
                  Edit dimensions, text, corners, sides, or holes before <b>or</b> after converting to 3D in the right-side Properties docker.
                </div>
                <div className="flex items-center gap-1.5">
                  {selectedSummary?.convertibleShape ? (
                    selectedSummary.convertibleShape.isConverted ? (
                      <button
                        type="button"
                        onClick={() => {
                          onConvertShapeMode?.(selectedSummary.id, false);
                          onChangePopover(null);
                        }}
                        className={`flex-1 py-1.5 px-2 rounded border text-[11px] font-semibold flex items-center justify-center gap-1.5 cursor-pointer ${inputSurface}`}
                      >
                        <CadBackTo2DIcon className="w-3.5 h-3.5 shrink-0" />
                        <span>Revert to 2D</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          onConvertShapeMode?.(selectedSummary.id, true);
                          onChangePopover(null);
                        }}
                        className="flex-1 py-1.5 px-2 rounded bg-[#2f72e0] hover:bg-[#2563eb] text-white text-[11px] font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <CadConvertTo3DIcon className="w-3.5 h-3.5 shrink-0" />
                        <span>Convert Selected to 3D</span>
                      </button>
                    )
                  ) : null}
                  {onTogglePropertyDocker && (
                    <button
                      type="button"
                      onClick={() => {
                        onTogglePropertyDocker();
                        onChangePopover(null);
                      }}
                      className={`py-1.5 px-2.5 rounded border text-[11px] flex items-center gap-1 cursor-pointer ${inputSurface}`}
                    >
                      <CadPropertiesIcon className="w-3.5 h-3.5 shrink-0" />
                      <span>Properties</span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* 1C. EDIT POLY PANEL */}
          {activePopover === 'edit_poly' && (
            <div className="w-[420px] max-w-[92vw] space-y-2.5">
              <div className="flex items-center justify-between border-b border-current/15 pb-1.5">
                <span className="font-semibold flex items-center gap-1.5">
                  <CadEditPolyIcon className="w-4 h-4 shrink-0" />
                  <span>Edit Poly Panel</span>
                </span>
                <span className="text-[10px] opacity-65">Keys 1–5 · F4 Edged Faces</span>
              </div>

              {/* Quick Setup Row */}
              <div className="grid grid-cols-3 gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    onAddModifier('edit_poly');
                    onChangePopover(null);
                  }}
                  className={`px-2 py-1.5 rounded border text-[10.5px] font-semibold flex items-center justify-center gap-1 cursor-pointer ${inputSurface}`}
                  title="Add non-destructive Edit Poly modifier to the Modifier stack"
                >
                  <CadStackIcon className="w-3.5 h-3.5 shrink-0" />
                  <span>Add Modifier</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onConvertToEditablePoly?.();
                    onChangePopover(null);
                  }}
                  className="px-2 py-1.5 rounded bg-[#2f72e0] hover:bg-[#2563eb] text-white text-[10.5px] font-semibold flex items-center justify-center gap-1 cursor-pointer"
                  title="Bake modifiers into a clean Editable Poly base mesh"
                >
                  <CadEditPolyIcon className="w-3.5 h-3.5 shrink-0" />
                  <span>Editable Poly</span>
                </button>
                <button
                  type="button"
                  onClick={() => onToggleEdgedFaces?.()}
                  className={`px-2 py-1.5 rounded border text-[10.5px] font-semibold flex items-center justify-center gap-1 cursor-pointer ${
                    state.edgedFaces ? 'bg-[#0078d7]/20 border-[#0078d7]' : inputSurface
                  }`}
                  title="Toggle Edged Faces wireframe overlay (F4)"
                >
                  <CadEdgedFacesIcon className="w-3.5 h-3.5 shrink-0" />
                  <span>Edged Faces</span>
                </button>
              </div>

              {/* Sub-Object Levels (0, 1–5) */}
              <div className="space-y-1">
                <div className="text-[10px] uppercase tracking-wider opacity-60 font-semibold">
                  Sub-Object Level (Shortcuts 1–5)
                </div>
                <div className="grid grid-cols-6 gap-1">
                  {(
                    [
                      { id: 'object', label: '0 Obj', icon: <CadObjectIcon className="w-3.5 h-3.5" /> },
                      { id: 'vertex', label: '1 Vtx', icon: <CadVertexIcon className="w-3.5 h-3.5" /> },
                      { id: 'edge', label: '2 Edge', icon: <CadEdgeIcon className="w-3.5 h-3.5" /> },
                      { id: 'border', label: '3 Brdr', icon: <CadBorderIcon className="w-3.5 h-3.5" /> },
                      { id: 'face', label: '4 Poly', icon: <CadFaceIcon className="w-3.5 h-3.5" /> },
                      { id: 'element', label: '5 Elem', icon: <CadElementIcon className="w-3.5 h-3.5" /> },
                    ] as { id: SelectionLevel; label: string; icon: React.ReactNode }[]
                  ).map((l) => (
                    <button
                      key={l.id}
                      type="button"
                      onClick={() => onSetSelectionLevel?.(l.id)}
                      className={`py-1.5 px-1 rounded border text-[9.5px] flex flex-col items-center gap-0.5 cursor-pointer ${
                        state.selectionLevel === l.id ? 'bg-[#0078d7]/20 border-[#0078d7] font-semibold' : inputSurface
                      }`}
                    >
                      {l.icon}
                      <span>{l.label}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Grouped Edit Poly Commands */}
              <div className="space-y-1.5 pt-1 border-t border-current/15 text-[10.5px]">
                <div>
                  <div className="text-[9.5px] uppercase opacity-60 font-semibold mb-1">1 · Vertex</div>
                  <div className="grid grid-cols-4 gap-1">
                    <button type="button" onClick={() => onRunMeshEdit?.('merge_weld')} className={`px-1.5 py-1 rounded border flex items-center gap-1 cursor-pointer ${inputSurface}`}><CadWeldIcon className="w-3.5 h-3.5" /><span>Weld</span></button>
                    <button type="button" onClick={() => onRunMeshEdit?.('chamfer')} className={`px-1.5 py-1 rounded border flex items-center gap-1 cursor-pointer ${inputSurface}`}><CadBevelIcon className="w-3.5 h-3.5" /><span>Chamfer</span></button>
                    <button type="button" onClick={() => onRunMeshEdit?.('connect')} className={`px-1.5 py-1 rounded border flex items-center gap-1 cursor-pointer ${inputSurface}`}><CadLoopCutIcon className="w-3.5 h-3.5" /><span>Connect</span></button>
                    <button type="button" onClick={() => onRunMeshEdit?.('break')} className={`px-1.5 py-1 rounded border flex items-center gap-1 cursor-pointer ${inputSurface}`}><CadBreakIcon className="w-3.5 h-3.5" /><span>Break</span></button>
                  </div>
                </div>

                <div>
                  <div className="text-[9.5px] uppercase opacity-60 font-semibold mb-1">2 · Edge &amp; 3 · Border</div>
                  <div className="grid grid-cols-4 gap-1">
                    <button type="button" onClick={() => onRunMeshEdit?.('ring_select')} className={`px-1.5 py-1 rounded border flex items-center gap-1 cursor-pointer ${inputSurface}`}><CadEdgeIcon className="w-3.5 h-3.5" /><span>Ring</span></button>
                    <button type="button" onClick={() => onRunMeshEdit?.('loop_select')} className={`px-1.5 py-1 rounded border flex items-center gap-1 cursor-pointer ${inputSurface}`}><CadEdgeIcon className="w-3.5 h-3.5" /><span>Loop</span></button>
                    <button type="button" onClick={() => onRunMeshEdit?.('create_shape_from_edges')} className={`px-1.5 py-1 rounded border flex items-center gap-1 cursor-pointer ${inputSurface}`} title="Create a standalone Shape object from sharp edges"><CadShapeFromEdgeIcon className="w-3.5 h-3.5" /><span>Shape</span></button>
                    <button type="button" onClick={() => onRunMeshEdit?.('cap_border')} className={`px-1.5 py-1 rounded border flex items-center gap-1 cursor-pointer ${inputSurface}`} title="Cap open holes along Border loops"><CadCapBorderIcon className="w-3.5 h-3.5" /><span>Cap Hole</span></button>
                  </div>
                </div>

                <div>
                  <div className="text-[9.5px] uppercase opacity-60 font-semibold mb-1">4 · Polygon &amp; 5 · Element</div>
                  <div className="grid grid-cols-3 gap-1">
                    <button type="button" onClick={() => runMeshTool('extrude')} className={`px-1.5 py-1 rounded border flex items-center gap-1 cursor-pointer ${inputSurface}`} title="Face Extrude — click face & drag manually"><CadExtrudeIcon className="w-3.5 h-3.5" /><span>Face Extrude</span></button>
                    <button type="button" onClick={() => runMeshTool('bevel')} className={`px-1.5 py-1 rounded border flex items-center gap-1 cursor-pointer ${inputSurface}`}><CadBevelIcon className="w-3.5 h-3.5" /><span>Bevel</span></button>
                    <button type="button" onClick={() => runMeshTool('inset')} className={`px-1.5 py-1 rounded border flex items-center gap-1 cursor-pointer ${inputSurface}`} title={`Inset (${insetMode === 'boundary' ? 'Outer Boundary' : 'Individual Faces'})`}><CadInsetIcon className="w-3.5 h-3.5" /><span>Inset</span></button>
                    <button type="button" onClick={() => runMeshTool('bridge_fill')} className={`px-1.5 py-1 rounded border flex items-center gap-1 cursor-pointer ${inputSurface}`}><CadBridgeIcon className="w-3.5 h-3.5" /><span>Bridge</span></button>
                    <button type="button" onClick={() => onRunMeshEdit?.('flip_normals')} className={`px-1.5 py-1 rounded border flex items-center gap-1 cursor-pointer ${inputSurface}`}><CadFlipNormalsIcon className="w-3.5 h-3.5" /><span>Flip Face</span></button>
                    <button type="button" onClick={() => onRunMeshEdit?.('delete_face')} className={`px-1.5 py-1 rounded border flex items-center gap-1 cursor-pointer hover:border-red-500 ${inputSurface}`} title="Delete selected faces (creates open Border loop)"><CadDeleteIcon className="w-3.5 h-3.5" /><span>Del Face</span></button>
                  </div>
                  <div className="mt-1">
                    <button type="button" onClick={() => onRunMeshEdit?.('detach_element')} className={`w-full px-2 py-1 rounded border flex items-center justify-center gap-1.5 cursor-pointer ${inputSurface}`} title="Split selected polygon/element into a separate object">
                      <CadDetachIcon className="w-3.5 h-3.5" />
                      <span>Detach Polygon / Element to New Object</span>
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* 2. MODELING PANEL */}
          {(activePopover === 'modeling' || activePopover === 'extrude') && (
            <div className="w-[360px] space-y-2.5">
              <div className="flex items-center justify-between border-b border-current/15 pb-1.5">
                <span className="font-semibold flex items-center gap-1.5">
                  <CadExtrudeIcon className="w-4 h-4 shrink-0" />
                  <span>Modeling &amp; Mesh Edit Panel</span>
                </span>
                {selectedSummary && (
                  <span className="text-[10px] opacity-70 truncate max-w-[140px]">
                    {selectedSummary.name}
                  </span>
                )}
              </div>

              <div className="flex gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    onExtrudeFrom2D();
                    onChangePopover(null);
                  }}
                  className="flex-1 px-2.5 py-1.5 rounded bg-[#0078d7] hover:bg-[#0063b1] text-white font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <ArrowUpFromLine className="w-3.5 h-3.5 shrink-0" />
                  <span>Extrude 2D → 3D</span>
                </button>
                <button
                  type="button"
                  onClick={() => onAddPrimitive('lathe_vase')}
                  className={`px-2 py-1.5 rounded border text-[11px] flex items-center gap-1 cursor-pointer ${inputSurface}`}
                >
                  {renderPrimitiveIcon('lathe_vase', 'w-3.5 h-3.5 shrink-0')}
                  <span>Lathe</span>
                </button>
                <button
                  type="button"
                  onClick={() => onAddPrimitive('star_extrude')}
                  className={`px-2 py-1.5 rounded border text-[11px] flex items-center gap-1 cursor-pointer ${inputSurface}`}
                >
                  {renderPrimitiveIcon('star_extrude', 'w-3.5 h-3.5 shrink-0')}
                  <span>Star</span>
                </button>
              </div>

              {/* Selection Level */}
              <div className="space-y-1 pt-1 border-t border-current/15">
                <div className="text-[10px] uppercase tracking-wider opacity-60 font-semibold">
                  Selection Mode (Tab / 1-3)
                </div>
                <div className="grid grid-cols-4 gap-1">
                  {(
                    [
                      { id: 'object', label: 'Object', Icon: CadObjectIcon },
                      { id: 'vertex', label: 'Vertex', Icon: CadVertexIcon },
                      { id: 'edge', label: 'Edge', Icon: CadEdgeIcon },
                      { id: 'face', label: 'Face', Icon: CadFaceIcon },
                    ] as const
                  ).map(({ id: lvl, label, Icon }) => (
                    <button
                      key={lvl}
                      type="button"
                      onClick={() => onSetSelectionLevel?.(lvl)}
                      className={`px-2 py-1 rounded border text-[11px] flex items-center justify-center gap-1 cursor-pointer ${
                        (state.selectionLevel || 'object') === lvl
                          ? 'bg-[#0078d7]/20 border-[#0078d7] font-semibold'
                          : inputSurface
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5 shrink-0" />
                      <span>{label}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Core Mesh Edit Commands (click to configure & apply) */}
              <div className="space-y-1 pt-1 border-t border-current/15">
                <div className="flex items-center justify-between">
                  <div className="text-[10px] uppercase tracking-wider opacity-60 font-semibold">
                    Core Mesh Commands
                  </div>
                  <span className="text-[9.5px] opacity-60 tabular-nums">
                    V:{state.selectedVertexCount ?? 0} · E:{state.selectedEdgeCount ?? 0} · F:{state.selectedFaceCount ?? 0}
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {(
                    [
                      { id: 'extrude', label: 'Face Extrude', Icon: CadExtrudeIcon },
                      { id: 'inset', label: 'Inset Face', Icon: CadInsetIcon },
                      { id: 'loop_cut', label: 'Cut / Loop', Icon: CadLoopCutIcon },
                      { id: 'bevel', label: 'Bevel', Icon: CadBevelIcon },
                      { id: 'merge_weld', label: 'Weld', Icon: CadWeldIcon },
                      { id: 'bridge_fill', label: 'Bridge', Icon: CadBridgeIcon },
                    ] as const
                  ).map(({ id, label, Icon }) => {
                    const isActive = activeMeshTool === id;
                    return (
                      <button
                        key={id}
                        type="button"
                        onClick={() => setActiveMeshTool(id)}
                        className={`px-2 py-1.5 rounded border text-[11px] flex items-center gap-1.5 cursor-pointer ${
                          isActive
                            ? 'bg-[#0078d7]/20 border-[#0078d7] font-semibold'
                            : `${inputSurface} ${isDark ? 'hover:border-sky-400' : 'hover:border-[#0078d7]'}`
                        }`}
                      >
                        <Icon className="w-4 h-4 shrink-0" />
                        <span className="truncate">{label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Active Mesh Tool Parameters */}
              <div className="space-y-1.5 pt-1.5 border-t border-current/15">
                {activeMeshTool === 'extrude' && (
                  <>
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] uppercase tracking-wider opacity-60 font-semibold">
                        Extrude Options
                      </span>
                      <span className="text-[9.5px] opacity-60">
                        {extrudeDist < 0 ? 'Inward Recess' : 'Outward Volume'}
                      </span>
                    </div>
                    <div className="grid grid-cols-2 gap-1">
                      <button
                        type="button"
                        onClick={() => setExtrudeDist(Math.abs(extrudeDist || 0.35))}
                        className={`px-2 py-1 rounded border text-[10.5px] cursor-pointer ${
                          extrudeDist >= 0 ? 'bg-[#0078d7]/20 border-[#0078d7] font-semibold' : inputSurface
                        }`}
                      >
                        Outward (+)
                      </button>
                      <button
                        type="button"
                        onClick={() => setExtrudeDist(-Math.abs(extrudeDist || 0.35))}
                        className={`px-2 py-1 rounded border text-[10.5px] cursor-pointer ${
                          extrudeDist < 0 ? 'bg-[#0078d7]/20 border-[#0078d7] font-semibold' : inputSurface
                        }`}
                      >
                        Inward Recess (−)
                      </button>
                    </div>
                    <div className="space-y-0.5">
                      <label className="flex items-center justify-between text-[10.5px]">
                        <span className="opacity-75">Distance / Offset</span>
                        <span className="tabular-nums font-medium">
                          {extrudeDist >= 0 ? `+${extrudeDist.toFixed(2)}` : extrudeDist.toFixed(2)}
                        </span>
                      </label>
                      <input
                        type="range"
                        min={-1.0}
                        max={1.0}
                        step={0.05}
                        value={extrudeDist}
                        onChange={(e) => setExtrudeDist(parseFloat(e.target.value))}
                        className="w-full h-1.5 accent-[#0078d7] cursor-pointer"
                      />
                    </div>
                    <button
                      type="button"
                      disabled={!selectedSummary}
                      onClick={() => runMeshTool('extrude')}
                      className="w-full px-2 py-1 rounded bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-semibold flex items-center justify-center gap-1.5 disabled:opacity-40 cursor-pointer"
                    >
                      <CadExtrudeIcon className="w-3.5 h-3.5 shrink-0" />
                      <span>Start Face Extrude ({extrudeDist >= 0 ? `+${extrudeDist.toFixed(2)}` : extrudeDist.toFixed(2)})</span>
                    </button>
                  </>
                )}

                {activeMeshTool === 'inset' && (
                  <>
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] uppercase tracking-wider opacity-60 font-semibold">
                        Inset Options
                      </span>
                      <span className="text-[9.5px] opacity-60">
                        {Math.abs(insetDepth) < 0.0005 ? 'Flat / Coplanar' : `Depth ${insetDepth.toFixed(2)}`}
                      </span>
                    </div>
                    <div className="grid grid-cols-2 gap-1">
                      <button
                        type="button"
                        onClick={() => setInsetMode('boundary')}
                        className={`px-2 py-1 rounded border text-[10.5px] cursor-pointer ${
                          insetMode === 'boundary'
                            ? 'bg-[#0078d7]/20 border-[#0078d7] font-semibold'
                            : inputSurface
                        }`}
                      >
                        Boundary (Outer)
                      </button>
                      <button
                        type="button"
                        onClick={() => setInsetMode('individual')}
                        className={`px-2 py-1 rounded border text-[10.5px] cursor-pointer ${
                          insetMode === 'individual'
                            ? 'bg-[#0078d7]/20 border-[#0078d7] font-semibold'
                            : inputSurface
                        }`}
                      >
                        Individual Faces
                      </button>
                    </div>
                    <div className="space-y-0.5">
                      <label className="flex items-center justify-between text-[10.5px]">
                        <span className="opacity-75">
                          Border Width ({insetAmount < -1e-4 ? 'Outside' : insetAmount > 1e-4 ? 'Inside' : 'None'})
                        </span>
                        <span className="tabular-nums font-medium">{insetAmount > 0 ? '+' : ''}{insetAmount.toFixed(2)}</span>
                      </label>
                      <input
                        type="range"
                        min={-0.45}
                        max={0.45}
                        step={0.01}
                        value={insetAmount}
                        onChange={(e) => setInsetAmount(parseFloat(e.target.value))}
                        className="w-full h-1.5 accent-[#0078d7] cursor-pointer"
                      />
                    </div>
                    <div className="space-y-0.5">
                      <div className="flex items-center justify-between text-[10.5px]">
                        <span className="opacity-75">Depth Offset</span>
                        <div className="flex items-center gap-1.5">
                          {Math.abs(insetDepth) >= 0.0005 && (
                            <button
                              type="button"
                              onClick={() => setInsetDepth(0)}
                              className="text-[9.5px] text-[#0078d7] hover:underline cursor-pointer"
                            >
                              Reset 0
                            </button>
                          )}
                          <span className="tabular-nums font-medium">{insetDepth.toFixed(2)}</span>
                        </div>
                      </div>
                      <input
                        type="range"
                        min={-0.4}
                        max={0.4}
                        step={0.01}
                        value={insetDepth}
                        onChange={(e) => setInsetDepth(parseFloat(e.target.value))}
                        className="w-full h-1.5 accent-[#0078d7] cursor-pointer"
                      />
                    </div>
                    <button
                      type="button"
                      disabled={!selectedSummary}
                      onClick={() => runMeshTool('inset')}
                      className="w-full px-2 py-1 rounded bg-[#0078d7] hover:bg-[#0063b1] text-white text-[11px] font-semibold flex items-center justify-center gap-1.5 disabled:opacity-40 cursor-pointer"
                    >
                      <CadInsetIcon className="w-3.5 h-3.5 shrink-0" />
                      <span>
                        Apply Inset ({insetMode === 'boundary' ? 'Outer Boundary' : 'Individual'})
                      </span>
                    </button>
                  </>
                )}

                {activeMeshTool === 'loop_cut' && (
                  <>
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] uppercase tracking-wider opacity-60 font-semibold">
                        Cut / Loop Cut Options
                      </span>
                      <span className="text-[9.5px] opacity-60">
                        {cutAxis.toUpperCase()} @ {Math.round(cutRatio * 100)}%
                      </span>
                    </div>
                    <div className="grid grid-cols-3 gap-1">
                      {(['x', 'y', 'z'] as const).map((ax) => (
                        <button
                          key={ax}
                          type="button"
                          onClick={() => setCutAxis(ax)}
                          className={`px-2 py-1 rounded border text-[10.5px] font-semibold uppercase cursor-pointer ${
                            cutAxis === ax
                              ? 'bg-[#0078d7]/20 border-[#0078d7]'
                              : inputSurface
                          }`}
                        >
                          {ax} Plane
                        </button>
                      ))}
                    </div>
                    <div className="space-y-0.5">
                      <label className="flex items-center justify-between text-[10.5px]">
                        <span className="opacity-75">Cut Position</span>
                        <span className="tabular-nums font-medium">{Math.round(cutRatio * 100)}%</span>
                      </label>
                      <input
                        type="range"
                        min={0.1}
                        max={0.9}
                        step={0.05}
                        value={cutRatio}
                        onChange={(e) => setCutRatio(parseFloat(e.target.value))}
                        className="w-full h-1.5 accent-[#0078d7] cursor-pointer"
                      />
                    </div>
                    <button
                      type="button"
                      disabled={!selectedSummary}
                      onClick={() => runMeshTool('loop_cut')}
                      className="w-full px-2 py-1 rounded bg-[#0078d7] hover:bg-[#0063b1] text-white text-[11px] font-semibold flex items-center justify-center gap-1.5 disabled:opacity-40 cursor-pointer"
                    >
                      <CadLoopCutIcon className="w-3.5 h-3.5 shrink-0" />
                      <span>Apply Cut ({cutAxis.toUpperCase()} @ {Math.round(cutRatio * 100)}%)</span>
                    </button>
                  </>
                )}

                {activeMeshTool === 'bevel' && (
                  <>
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] uppercase tracking-wider opacity-60 font-semibold">
                        Bevel / Chamfer Options
                      </span>
                      <span className="text-[9.5px] opacity-60">
                        {bevelSegments === 1 ? 'Flat Chamfer' : `Rounded (${bevelSegments} segs)`}
                      </span>
                    </div>
                    <div className="space-y-0.5">
                      <label className="flex items-center justify-between text-[10.5px]">
                        <span className="opacity-75">Width / Amount</span>
                        <span className="tabular-nums font-medium">{bevelWidth.toFixed(2)}</span>
                      </label>
                      <input
                        type="range"
                        min={0.01}
                        max={0.35}
                        step={0.01}
                        value={bevelWidth}
                        onChange={(e) => setBevelWidth(parseFloat(e.target.value))}
                        className="w-full h-1.5 accent-[#0078d7] cursor-pointer"
                      />
                    </div>
                    <div className="space-y-0.5">
                      <label className="flex items-center justify-between text-[10.5px]">
                        <span className="opacity-75">Segments (1 = Chamfer, 2+ = Curve)</span>
                        <span className="tabular-nums font-medium">{bevelSegments}</span>
                      </label>
                      <input
                        type="range"
                        min={1}
                        max={6}
                        step={1}
                        value={bevelSegments}
                        onChange={(e) => setBevelSegments(parseInt(e.target.value, 10))}
                        className="w-full h-1.5 accent-[#0078d7] cursor-pointer"
                      />
                    </div>
                    <button
                      type="button"
                      disabled={!selectedSummary}
                      onClick={() => runMeshTool('bevel')}
                      className="w-full px-2 py-1 rounded bg-[#0078d7] hover:bg-[#0063b1] text-white text-[11px] font-semibold flex items-center justify-center gap-1.5 disabled:opacity-40 cursor-pointer"
                    >
                      <CadBevelIcon className="w-3.5 h-3.5 shrink-0" />
                      <span>
                        Apply Bevel ({bevelSegments === 1 ? 'Chamfer' : `${bevelSegments} segs`})
                      </span>
                    </button>
                  </>
                )}

                {activeMeshTool === 'merge_weld' && (
                  <>
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] uppercase tracking-wider opacity-60 font-semibold">
                        Weld / Merge Options
                      </span>
                      <span className="text-[9.5px] opacity-60">
                        {weldMode === 'center' ? 'Midpoint' : `Dist ≤ ${weldThreshold.toFixed(2)}`}
                      </span>
                    </div>
                    <div className="grid grid-cols-2 gap-1">
                      <button
                        type="button"
                        onClick={() => setWeldMode('distance')}
                        className={`px-2 py-1 rounded border text-[10.5px] cursor-pointer ${
                          weldMode === 'distance'
                            ? 'bg-[#0078d7]/20 border-[#0078d7] font-semibold'
                            : inputSurface
                        }`}
                      >
                        By Distance
                      </button>
                      <button
                        type="button"
                        onClick={() => setWeldMode('center')}
                        className={`px-2 py-1 rounded border text-[10.5px] cursor-pointer ${
                          weldMode === 'center'
                            ? 'bg-[#0078d7]/20 border-[#0078d7] font-semibold'
                            : inputSurface
                        }`}
                      >
                        At Center
                      </button>
                    </div>
                    {weldMode === 'distance' && (
                      <div className="space-y-0.5">
                        <label className="flex items-center justify-between text-[10.5px]">
                          <span className="opacity-75">Merge Threshold</span>
                          <span className="tabular-nums font-medium">{weldThreshold.toFixed(3)}</span>
                        </label>
                        <input
                          type="range"
                          min={0.005}
                          max={0.35}
                          step={0.005}
                          value={weldThreshold}
                          onChange={(e) => setWeldThreshold(parseFloat(e.target.value))}
                          className="w-full h-1.5 accent-[#0078d7] cursor-pointer"
                        />
                      </div>
                    )}
                    <button
                      type="button"
                      disabled={!selectedSummary}
                      onClick={() => runMeshTool('merge_weld')}
                      className="w-full px-2 py-1 rounded bg-[#0078d7] hover:bg-[#0063b1] text-white text-[11px] font-semibold flex items-center justify-center gap-1.5 disabled:opacity-40 cursor-pointer"
                    >
                      <CadWeldIcon className="w-3.5 h-3.5 shrink-0" />
                      <span>
                        Apply Weld ({weldMode === 'center' ? 'At Center' : `≤ ${weldThreshold.toFixed(2)}`})
                      </span>
                    </button>
                  </>
                )}

                {activeMeshTool === 'bridge_fill' && (
                  <>
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] uppercase tracking-wider opacity-60 font-semibold">
                        Bridge Options
                      </span>
                      <span className="text-[9.5px] opacity-60">
                        {bridgeSegments} segs · Twist {bridgeTwist}
                      </span>
                    </div>
                    <div className="space-y-0.5">
                      <label className="flex items-center justify-between text-[10.5px]">
                        <span className="opacity-75">Segments (Cuts)</span>
                        <span className="tabular-nums font-medium">{bridgeSegments}</span>
                      </label>
                      <input
                        type="range"
                        min={1}
                        max={8}
                        step={1}
                        value={bridgeSegments}
                        onChange={(e) => setBridgeSegments(parseInt(e.target.value, 10))}
                        className="w-full h-1.5 accent-[#0078d7] cursor-pointer"
                      />
                    </div>
                    <div className="space-y-0.5">
                      <label className="flex items-center justify-between text-[10.5px]">
                        <span className="opacity-75">Twist Offset</span>
                        <span className="tabular-nums font-medium">{bridgeTwist}</span>
                      </label>
                      <input
                        type="range"
                        min={-4}
                        max={4}
                        step={1}
                        value={bridgeTwist}
                        onChange={(e) => setBridgeTwist(parseInt(e.target.value, 10))}
                        className="w-full h-1.5 accent-[#0078d7] cursor-pointer"
                      />
                    </div>
                    <button
                      type="button"
                      disabled={!selectedSummary}
                      onClick={() => runMeshTool('bridge_fill')}
                      className="w-full px-2 py-1 rounded bg-[#0078d7] hover:bg-[#0063b1] text-white text-[11px] font-semibold flex items-center justify-center gap-1.5 disabled:opacity-40 cursor-pointer"
                    >
                      <CadBridgeIcon className="w-3.5 h-3.5 shrink-0" />
                      <span>Apply Bridge ({bridgeSegments} segs)</span>
                    </button>
                  </>
                )}
              </div>

              {/* Pivot & Origin */}
              <div className="space-y-1 pt-1 border-t border-current/15">
                <div className="text-[10px] uppercase tracking-wider opacity-60 font-semibold flex items-center gap-1">
                  <CadPivotIcon className="w-3.5 h-3.5 shrink-0" />
                  <span>Pivot &amp; Origin</span>
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {(
                    [
                      { id: 'center', label: 'Center', Icon: CadPivotIcon },
                      { id: 'bottom', label: 'Bottom', Icon: CadPivotBottomIcon },
                      { id: 'cursor', label: '3D Cursor', Icon: CadCursor3DIcon },
                    ] as const
                  ).map(({ id, label, Icon }) => (
                    <button
                      key={id}
                      type="button"
                      disabled={!selectedSummary}
                      onClick={() => onSetPivot?.(id)}
                      className={`px-2 py-1 rounded border text-[11px] flex items-center justify-center gap-1 disabled:opacity-40 cursor-pointer ${inputSurface}`}
                    >
                      <Icon className="w-3.5 h-3.5 shrink-0" />
                      <span>{label}</span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* 3. MODIFIERS PANEL */}
          {activePopover === 'modifiers' && (
            <div className="w-[510px] max-w-[92vw] space-y-2.5">
              <div className="flex items-center justify-between gap-2 border-b border-current/15 pb-2">
                <div className="flex items-center gap-1.5 font-semibold">
                  <CadStackIcon className="w-4 h-4 shrink-0" />
                  <span>Modifiers Panel (Non-Destructive Stack)</span>
                  {selectedSummary && (
                    <span className="opacity-70 font-normal">· {selectedSummary.name}</span>
                  )}
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={!selectedSummary}
                    onClick={() => onDuplicateSelected(false)}
                    title="Clone Selected Object (Ctrl+D)"
                    className={`px-2 py-1 rounded border text-[11px] font-medium flex items-center gap-1 disabled:opacity-40 cursor-pointer ${inputSurface} ${
                      isDark ? 'hover:border-sky-400' : 'hover:border-[#0078d7]'
                    }`}
                  >
                    <CadCloneIcon className="w-3 h-3 shrink-0" />
                    <span>Clone</span>
                  </button>
                  <button
                    type="button"
                    disabled={!selectedSummary}
                    onClick={() => onDuplicateSelected(true)}
                    title="Instanced Clone (Linked Copy, Alt+D)"
                    className={`px-2 py-1 rounded border text-[11px] font-medium flex items-center gap-1 disabled:opacity-40 cursor-pointer ${inputSurface} ${
                      isDark ? 'hover:border-sky-400' : 'hover:border-[#0078d7]'
                    }`}
                  >
                    <CadInstanceIcon className="w-3 h-3 shrink-0" />
                    <span>Instance</span>
                  </button>
                  {selectedSummary && selectedSummary.modifiers.length > 0 && (
                    <button
                      type="button"
                      onClick={onApplyAllModifiers}
                      className="px-2 py-1 rounded bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
                    >
                      <Check className="w-3 h-3" />
                      <span>Apply All ({selectedSummary.modifiers.length})</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Icon-rich Quick Modifier Picker Grid */}
              <div className="grid grid-cols-4 gap-1">
                {MODIFIER_CATALOG.map((m) => (
                  <button
                    key={m.type}
                    type="button"
                    disabled={!selectedSummary}
                    onClick={() => onAddModifier(m.type)}
                    title={m.summary}
                    className={`px-2 py-1 rounded border text-[10.5px] flex items-center gap-1.5 disabled:opacity-40 cursor-pointer ${inputSurface} ${
                      isDark ? 'hover:border-sky-400' : 'hover:border-[#0078d7]'
                    }`}
                  >
                    {renderModifierIcon(m.type, 'w-3 h-3 shrink-0')}
                    <span className="truncate">{m.label}</span>
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-1.5 pt-1 border-t border-current/15">
                <select
                  value={pendingModifierType}
                  onChange={(e) => setPendingModifierType(e.target.value as ModifierType)}
                  className={`flex-1 px-2 py-1 rounded border text-xs outline-none ${inputSurface}`}
                >
                  {MODIFIER_CATALOG.map((m) => (
                    <option key={m.type} value={m.type}>
                      {m.label} — {m.summary}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  disabled={!selectedSummary}
                  onClick={() => onAddModifier(pendingModifierType)}
                  className="px-2.5 py-1 rounded bg-[#0078d7] hover:bg-[#0063b1] disabled:opacity-40 text-white font-semibold flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3 h-3" />
                  <span>Add</span>
                </button>
              </div>

              {!selectedSummary ? (
                <div className="text-[11px] opacity-70 py-3 text-center">
                  Select any 3D object in the viewport to inspect or add modifiers.
                </div>
              ) : selectedSummary.modifiers.length === 0 ? (
                <div className="text-[11px] opacity-70 py-3 text-center">
                  No modifiers attached yet. Click any modifier icon above.
                </div>
              ) : (
                <div className="space-y-1.5 max-h-[240px] overflow-y-auto pr-0.5 tabular-nums">
                  {selectedSummary.modifiers.map((mod, idx) => {
                    const meta = MODIFIER_CATALOG.find((c) => c.type === mod.type);
                    return (
                      <div
                        key={mod.id}
                        className={`rounded border px-2.5 py-2 flex flex-wrap items-center justify-between gap-2 ${inputSurface}`}
                      >
                        <div className="flex items-center gap-1.5 min-w-[115px]">
                          <button
                            type="button"
                            onClick={() => onUpdateModifier(mod.id, { enabled: !mod.enabled })}
                            className="p-0.5 opacity-85 hover:opacity-100 cursor-pointer"
                            title={mod.enabled ? 'Disable Modifier' : 'Enable Modifier'}
                          >
                            {mod.enabled ? (
                              <Eye className="w-3.5 h-3.5 text-sky-400" />
                            ) : (
                              <EyeOff className="w-3.5 h-3.5 text-zinc-400" />
                            )}
                          </button>
                          {renderModifierIcon(mod.type, 'w-3.5 h-3.5 shrink-0')}
                          <span className="font-semibold text-[11px]">{meta?.label || mod.type}</span>
                        </div>

                        <div className="flex flex-wrap items-center gap-2.5 flex-1 text-[11px]">
                          {mod.type === 'subdivision' && (
                            <>
                              <label className="flex items-center gap-1">
                                <span className="opacity-70">Lv</span>
                                <select
                                  value={mod.levels ?? 1}
                                  onChange={(e) => onUpdateModifier(mod.id, { levels: Number(e.target.value) })}
                                  className={`px-1 py-0.5 rounded border ${inputSurface}`}
                                >
                                  <option value={1}>1</option>
                                  <option value={2}>2</option>
                                </select>
                              </label>
                              <label className="flex items-center gap-1">
                                <span className="opacity-70">Smooth</span>
                                <input
                                  type="range"
                                  min={0}
                                  max={1}
                                  step={0.05}
                                  value={mod.smoothness ?? 0.75}
                                  onChange={(e) => onUpdateModifier(mod.id, { smoothness: Number(e.target.value) })}
                                  className="w-20 accent-[#0078d7]"
                                />
                                <span>{Math.round((mod.smoothness ?? 0.75) * 100)}%</span>
                              </label>
                            </>
                          )}
                          {mod.type === 'bevel' && (
                            <label className="flex items-center gap-1.5">
                              <span className="opacity-70">Amount</span>
                              <input
                                type="range"
                                min={0.01}
                                max={0.25}
                                step={0.01}
                                value={mod.bevelAmount ?? 0.08}
                                onChange={(e) => onUpdateModifier(mod.id, { bevelAmount: Number(e.target.value) })}
                                className="w-24 accent-[#0078d7]"
                              />
                              <span>{(mod.bevelAmount ?? 0.08).toFixed(2)}</span>
                            </label>
                          )}
                          {mod.type === 'solidify' && (
                            <label className="flex items-center gap-1.5">
                              <span className="opacity-70">Thickness</span>
                              <input
                                type="range"
                                min={0.02}
                                max={0.35}
                                step={0.01}
                                value={mod.thickness ?? 0.14}
                                onChange={(e) => onUpdateModifier(mod.id, { thickness: Number(e.target.value) })}
                                className="w-24 accent-[#0078d7]"
                              />
                              <span>{(mod.thickness ?? 0.14).toFixed(2)}</span>
                            </label>
                          )}
                          {mod.type === 'mirror' && (
                            <>
                              <select
                                value={mod.axis ?? 'x'}
                                onChange={(e) =>
                                  onUpdateModifier(mod.id, { axis: e.target.value as 'x' | 'y' | 'z' })
                                }
                                className={`px-1 py-0.5 rounded border uppercase ${inputSurface}`}
                              >
                                <option value="x">X</option>
                                <option value="y">Y</option>
                                <option value="z">Z</option>
                              </select>
                              <input
                                type="range"
                                min={-2}
                                max={2}
                                step={0.05}
                                value={mod.mirrorOffset ?? 0.9}
                                onChange={(e) => onUpdateModifier(mod.id, { mirrorOffset: Number(e.target.value) })}
                                className="w-24 accent-[#0078d7]"
                              />
                              <span>{(mod.mirrorOffset ?? 0.9).toFixed(2)}</span>
                            </>
                          )}
                          {mod.type === 'array' && (
                            <>
                              <select
                                value={mod.arrayMode ?? 'linear'}
                                onChange={(e) =>
                                  onUpdateModifier(mod.id, { arrayMode: e.target.value as 'linear' | 'radial' })
                                }
                                className={`px-1 py-0.5 rounded border ${inputSurface}`}
                              >
                                <option value="linear">Linear</option>
                                <option value="radial">Radial</option>
                              </select>
                              <input
                                type="range"
                                min={2}
                                max={10}
                                step={1}
                                value={mod.count ?? 3}
                                onChange={(e) => onUpdateModifier(mod.id, { count: Number(e.target.value) })}
                                className="w-16 accent-[#0078d7]"
                              />
                              <span>×{mod.count ?? 3}</span>
                              <input
                                type="range"
                                min={0.4}
                                max={3.2}
                                step={0.1}
                                value={mod.spacing ?? 1.8}
                                onChange={(e) => onUpdateModifier(mod.id, { spacing: Number(e.target.value) })}
                                className="w-16 accent-[#0078d7]"
                              />
                              <span>{(mod.spacing ?? 1.8).toFixed(1)}</span>
                            </>
                          )}
                          {(mod.type === 'twist' || mod.type === 'bend') && (
                            <>
                              <select
                                value={mod.axis ?? (mod.type === 'twist' ? 'y' : 'x')}
                                onChange={(e) =>
                                  onUpdateModifier(mod.id, { axis: e.target.value as 'x' | 'y' | 'z' })
                                }
                                className={`px-1 py-0.5 rounded border uppercase ${inputSurface}`}
                              >
                                <option value="x">X</option>
                                {mod.type === 'twist' && <option value="y">Y</option>}
                                <option value="z">Z</option>
                              </select>
                              <input
                                type="range"
                                min={mod.type === 'twist' ? -360 : -150}
                                max={mod.type === 'twist' ? 360 : 150}
                                step={5}
                                value={mod.angleDeg ?? (mod.type === 'twist' ? 90 : 55)}
                                onChange={(e) => onUpdateModifier(mod.id, { angleDeg: Number(e.target.value) })}
                                className="w-24 accent-[#0078d7]"
                              />
                              <span>{mod.angleDeg ?? (mod.type === 'twist' ? 90 : 55)}°</span>
                            </>
                          )}
                          {mod.type === 'taper' && (
                            <>
                              <input
                                type="range"
                                min={-0.75}
                                max={1.4}
                                step={0.05}
                                value={mod.taperFactor ?? 0.45}
                                onChange={(e) => onUpdateModifier(mod.id, { taperFactor: Number(e.target.value) })}
                                className="w-28 accent-[#0078d7]"
                              />
                              <span>{(mod.taperFactor ?? 0.45).toFixed(2)}</span>
                            </>
                          )}
                          {mod.type === 'displace' && (
                            <>
                              <input
                                type="range"
                                min={0.01}
                                max={0.4}
                                step={0.01}
                                value={mod.amplitude ?? 0.12}
                                onChange={(e) => onUpdateModifier(mod.id, { amplitude: Number(e.target.value) })}
                                className="w-20 accent-[#0078d7]"
                              />
                              <span>{(mod.amplitude ?? 0.12).toFixed(2)}</span>
                              <input
                                type="range"
                                min={1}
                                max={12}
                                step={0.5}
                                value={mod.frequency ?? 4}
                                onChange={(e) => onUpdateModifier(mod.id, { frequency: Number(e.target.value) })}
                                className="w-16 accent-[#0078d7]"
                              />
                              <span>f:{mod.frequency ?? 4}</span>
                            </>
                          )}
                          {mod.type === 'boolean' && (
                            <>
                              <select
                                value={mod.booleanOp ?? 'difference'}
                                onChange={(e) =>
                                  onUpdateModifier(mod.id, {
                                    booleanOp: e.target.value as BooleanOperation,
                                  })
                                }
                                className={`px-1.5 py-0.5 rounded border ${inputSurface}`}
                              >
                                <option value="union">Union</option>
                                <option value="difference">Difference</option>
                                <option value="intersect">Intersect</option>
                              </select>
                              <select
                                value={mod.booleanTargetId || ''}
                                onChange={(e) =>
                                  onUpdateModifier(mod.id, {
                                    booleanTargetId: e.target.value || undefined,
                                  })
                                }
                                className={`px-1.5 py-0.5 rounded border max-w-[140px] ${inputSurface}`}
                              >
                                <option value="">Target object...</option>
                                {state.sceneObjects
                                  .filter((o) => o.id !== selectedSummary.id)
                                  .map((o) => (
                                    <option key={o.id} value={o.id}>
                                      {o.name}
                                    </option>
                                  ))}
                              </select>
                            </>
                          )}
                          {mod.type === 'wireframe' && (
                            <>
                              <input
                                type="range"
                                min={0.01}
                                max={0.06}
                                step={0.002}
                                value={mod.strutRadius ?? 0.024}
                                onChange={(e) => onUpdateModifier(mod.id, { strutRadius: Number(e.target.value) })}
                                className="w-24 accent-[#0078d7]"
                              />
                              <span>{(mod.strutRadius ?? 0.024).toFixed(3)}</span>
                            </>
                          )}
                        </div>

                        <div className="flex items-center gap-0.5">
                          {onApplySingleModifier && (
                            <button
                              type="button"
                              onClick={() => onApplySingleModifier(mod.id)}
                              className="p-1 rounded text-emerald-400 hover:bg-emerald-500/15 cursor-pointer"
                              title="Bake / Apply This Modifier"
                            >
                              <Check className="w-3 h-3" />
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => onMoveModifier(mod.id, -1)}
                            className="p-1 rounded hover:bg-black/10 dark:hover:bg-white/10 disabled:opacity-30 cursor-pointer"
                            title="Move Up"
                          >
                            <ArrowUp className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === selectedSummary.modifiers.length - 1}
                            onClick={() => onMoveModifier(mod.id, 1)}
                            className="p-1 rounded hover:bg-black/10 dark:hover:bg-white/10 disabled:opacity-30 cursor-pointer"
                            title="Move Down"
                          >
                            <ArrowDown className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onRemoveModifier(mod.id)}
                            className="p-1 rounded text-red-400 hover:bg-red-500/15 cursor-pointer"
                            title="Remove Modifier"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* GIZMO OPTIONS PANEL */}
          {activePopover === 'gizmo' && (
            <div className="w-[300px] space-y-2.5">
              <div className="flex items-center justify-between border-b border-current/15 pb-1.5">
                <span className="font-semibold flex items-center gap-1.5">
                  <CadMoveIcon className="w-4 h-4 shrink-0" />
                  <span>Gizmo &amp; Mode Panel</span>
                </span>
              </div>

              <div className="space-y-1">
                <div className="text-[10px] uppercase tracking-wider opacity-60 font-semibold">Selection Level</div>
                <div className="grid grid-cols-4 gap-1">
                  {(
                    [
                      { id: 'object', label: 'Obj', Icon: CadObjectIcon },
                      { id: 'vertex', label: 'Vert', Icon: CadVertexIcon },
                      { id: 'edge', label: 'Edge', Icon: CadEdgeIcon },
                      { id: 'face', label: 'Face', Icon: CadFaceIcon },
                    ] as const
                  ).map(({ id, label, Icon }) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => onSetSelectionLevel?.(id)}
                      className={`px-1.5 py-1 rounded border text-[10.5px] flex items-center justify-center gap-1 cursor-pointer ${
                        (state.selectionLevel || 'object') === id
                          ? 'bg-[#0078d7]/20 border-[#0078d7] font-semibold'
                          : inputSurface
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5 shrink-0" />
                      <span>{label}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1">
                <div className="text-[10px] uppercase tracking-wider opacity-60 font-semibold">Gizmo Tool</div>
                <div className="grid grid-cols-4 gap-1">
                  {(
                    [
                      { id: 'select', label: 'Sel', hint: 'Q', Icon: CadSelectIcon },
                      { id: 'translate', label: 'Move', hint: 'G', Icon: CadMoveIcon },
                      { id: 'rotate', label: 'Rot', hint: 'R', Icon: CadRotateIcon },
                      { id: 'scale', label: 'Scl', hint: 'S', Icon: CadScaleIcon },
                    ] as const
                  ).map(({ id, label, hint, Icon }) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => {
                        onSetSelectionLevel?.('object');
                        onSetGizmoMode(id);
                      }}
                      title={`${label} (${hint})`}
                      className={`px-1.5 py-1.5 rounded border text-[10.5px] flex flex-col items-center gap-0.5 cursor-pointer ${
                        state.gizmoMode === id && (state.selectionLevel || 'object') === 'object'
                          ? 'bg-[#0078d7]/20 border-[#0078d7] font-semibold'
                          : inputSurface
                      }`}
                    >
                      <Icon className="w-4 h-4 shrink-0" />
                      <span>{label}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 pt-1 border-t border-current/15">
                <div className="space-y-1">
                  <div className="text-[10px] uppercase tracking-wider opacity-60 font-semibold">Space</div>
                  <button
                    type="button"
                    onClick={onToggleTransformSpace}
                    className={`w-full px-2 py-1 rounded border text-[11px] flex items-center justify-center gap-1.5 cursor-pointer ${inputSurface}`}
                  >
                    <CadSpaceIcon className="w-3.5 h-3.5 shrink-0" />
                    <span>{state.transformSpace === 'world' ? 'World' : 'Local'}</span>
                  </button>
                </div>
                <div className="space-y-1">
                  <div className="text-[10px] uppercase tracking-wider opacity-60 font-semibold">Snap</div>
                  <select
                    value={currentSnapMode}
                    onChange={(e) =>
                      onSetSnapMode ? onSetSnapMode(e.target.value as SnapMode) : onToggleSnap()
                    }
                    className={`w-full px-1.5 py-1 rounded border text-[11px] outline-none ${inputSurface}`}
                  >
                    <option value="off">Off</option>
                    <option value="grid">Grid</option>
                    <option value="vertex">Vertex</option>
                    <option value="face">Face</option>
                  </select>
                </div>
              </div>

              <div className="space-y-1">
                <div className="text-[10px] uppercase tracking-wider opacity-60 font-semibold">Axis Lock</div>
                <div className="grid grid-cols-4 gap-1">
                  {(
                    [
                      { id: null, label: 'Free' },
                      { id: 'x', label: 'X' },
                      { id: 'y', label: 'Y' },
                      { id: 'z', label: 'Z' },
                    ] as { id: AxisLock; label: string }[]
                  ).map((ax) => (
                    <button
                      key={ax.label}
                      type="button"
                      onClick={() => onSetAxisLock?.(ax.id)}
                      className={`px-2 py-1 rounded border text-[11px] font-semibold cursor-pointer ${
                        (state.axisLock ?? null) === ax.id
                          ? 'bg-[#0078d7] border-[#0078d7] text-white'
                          : inputSurface
                      }`}
                    >
                      {ax.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* 4. TRANSFORMERS PANEL */}
          {activePopover === 'coords' && (
            <div className="w-[335px] space-y-2.5 tabular-nums">
              <div className="flex items-center justify-between border-b border-current/15 pb-1.5">
                <span className="font-semibold flex items-center gap-1.5">
                  <CadMoveIcon className="w-4 h-4 shrink-0" />
                  <span>Transformers Panel ({unitInfo.label})</span>
                </span>
                {selectedSummary && (
                  <button
                    type="button"
                    onClick={onResetTransform}
                    className="text-[11px] text-sky-400 hover:underline flex items-center gap-1 cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>Reset</span>
                  </button>
                )}
              </div>

              {/* Transform Tool Row */}
              <div className="space-y-1">
                <div className="text-[10px] uppercase tracking-wider opacity-60 font-semibold">Tool</div>
                <div className="grid grid-cols-4 gap-1">
                  {(
                    [
                      { id: 'select', label: 'Select', hint: 'Q', Icon: CadSelectIcon },
                      { id: 'translate', label: 'Move', hint: 'G', Icon: CadMoveIcon },
                      { id: 'rotate', label: 'Rotate', hint: 'R', Icon: CadRotateIcon },
                      { id: 'scale', label: 'Scale', hint: 'S', Icon: CadScaleIcon },
                    ] as const
                  ).map(({ id, label, hint, Icon }) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => onSetGizmoMode(id)}
                      title={`${label} (${hint})`}
                      className={`px-1.5 py-1 rounded border text-[10.5px] flex items-center justify-center gap-1 cursor-pointer ${
                        state.gizmoMode === id
                          ? 'bg-[#0078d7] border-[#0078d7] text-white font-semibold'
                          : inputSurface
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5 shrink-0" />
                      <span>{label}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Object Actions */}
              <div className="space-y-1">
                <div className="text-[10px] uppercase tracking-wider opacity-60 font-semibold">Object Actions</div>
                <div className="grid grid-cols-3 gap-1">
                  <button
                    type="button"
                    onClick={onToggleTransformSpace}
                    className={`px-1.5 py-1 rounded border text-[10.5px] flex items-center justify-center gap-1 cursor-pointer ${
                      state.transformSpace === 'local'
                        ? 'bg-[#0078d7]/20 border-[#0078d7] font-semibold'
                        : inputSurface
                    }`}
                    title={`Toggle World / Local Space (Current: ${state.transformSpace === 'world' ? 'World' : 'Local'})`}
                  >
                    <CadSpaceIcon className="w-3.5 h-3.5 shrink-0" />
                    <span>{state.transformSpace === 'world' ? 'World' : 'Local'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={onDropToFloor}
                    disabled={!selectedSummary}
                    className={`px-1.5 py-1 rounded border text-[10.5px] flex items-center justify-center gap-1 disabled:opacity-40 cursor-pointer ${inputSurface}`}
                    title="Drop Bottom to Floor"
                  >
                    <CadFloorIcon className="w-3.5 h-3.5 shrink-0" />
                    <span>Floor</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onDuplicateSelected(false)}
                    disabled={!selectedSummary}
                    className={`px-1.5 py-1 rounded border text-[10.5px] flex items-center justify-center gap-1 disabled:opacity-40 cursor-pointer ${inputSurface}`}
                    title="Duplicate / Clone (Ctrl+D)"
                  >
                    <CadCloneIcon className="w-3.5 h-3.5 shrink-0" />
                    <span>Clone</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onDuplicateSelected(true)}
                    disabled={!selectedSummary}
                    className={`px-1.5 py-1 rounded border text-[10.5px] flex items-center justify-center gap-1 disabled:opacity-40 cursor-pointer ${inputSurface}`}
                    title="Instanced Copy (Alt+D)"
                  >
                    <CadInstanceIcon className="w-3.5 h-3.5 shrink-0" />
                    <span>Instance</span>
                  </button>
                  <button
                    type="button"
                    onClick={onGroupSelected}
                    disabled={!selectedSummary}
                    className={`px-1.5 py-1 rounded border text-[10.5px] flex items-center justify-center gap-1 disabled:opacity-40 cursor-pointer ${inputSurface}`}
                    title="Group Selected Objects"
                  >
                    <CadGroupIcon className="w-3.5 h-3.5 shrink-0" />
                    <span>Group</span>
                  </button>
                  <button
                    type="button"
                    onClick={onDeleteSelected}
                    disabled={!selectedSummary}
                    className={`px-1.5 py-1 rounded border text-[10.5px] flex items-center justify-center gap-1 disabled:opacity-40 hover:border-red-500 cursor-pointer ${inputSurface}`}
                    title="Delete (Del)"
                  >
                    <CadDeleteIcon className="w-3.5 h-3.5 shrink-0" />
                    <span>Delete</span>
                  </button>
                </div>
              </div>

              {/* Axis Lock */}
              <div className="space-y-1 pt-1 border-t border-current/15">
                <div className="text-[10px] uppercase tracking-wider opacity-60 font-semibold">Axis Lock</div>
                <div className="grid grid-cols-4 gap-1">
                  {(
                    [
                      { id: null, label: 'Free' },
                      { id: 'x', label: 'X' },
                      { id: 'y', label: 'Y' },
                      { id: 'z', label: 'Z' },
                    ] as { id: AxisLock; label: string }[]
                  ).map((ax) => (
                    <button
                      key={ax.label}
                      type="button"
                      onClick={() => onSetAxisLock?.(ax.id)}
                      className={`px-2 py-1 rounded border text-[11px] font-semibold cursor-pointer ${
                        (state.axisLock ?? null) === ax.id
                          ? 'bg-[#0078d7] border-[#0078d7] text-white'
                          : inputSurface
                      }`}
                    >
                      {ax.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Snapping Mode */}
              <div className="space-y-1">
                <div className="text-[10px] uppercase tracking-wider opacity-60 font-semibold">Snapping</div>
                <div className="grid grid-cols-4 gap-1">
                  {(['off', 'grid', 'vertex', 'face'] as SnapMode[]).map((sm) => (
                    <button
                      key={sm}
                      type="button"
                      onClick={() => (onSetSnapMode ? onSetSnapMode(sm) : onToggleSnap())}
                      className={`px-2 py-1 rounded border text-[11px] capitalize cursor-pointer ${
                        currentSnapMode === sm
                          ? 'bg-[#0078d7] border-[#0078d7] text-white font-semibold'
                          : inputSurface
                      }`}
                    >
                      {sm}
                    </button>
                  ))}
                </div>
              </div>

              {/* Numeric Coordinates (Position converted with active Scene Unit) */}
              {selectedSummary ? (
                <div className="space-y-2 text-[11px] pt-1 border-t border-current/15">
                  <div className="grid grid-cols-[62px_1fr_1fr_1fr] items-center gap-1.5">
                    <span className="opacity-75">Pos ({unitInfo.label})</span>
                    {(['X', 'Y', 'Z'] as const).map((axis, idx) => (
                      <label key={axis} className="flex items-center gap-1">
                        <span
                          className={`text-[10px] font-bold ${
                            idx === 0 ? 'text-red-400' : idx === 1 ? 'text-emerald-400' : 'text-sky-400'
                          }`}
                        >
                          {axis}
                        </span>
                        <input
                          type="number"
                          step={unitInfo.step}
                          value={Number((selectedSummary.position[idx] * unitInfo.factor).toFixed(2))}
                          onChange={(e) => {
                            const raw = parseFloat(e.target.value);
                            if (Number.isFinite(raw)) {
                              onUpdateTransformNumeric('pos', idx as 0 | 1 | 2, raw / unitInfo.factor);
                            }
                          }}
                          className={`w-full px-1.5 py-0.5 rounded border text-[11px] outline-none ${inputSurface}`}
                        />
                      </label>
                    ))}
                  </div>
                  {(
                    [
                      { label: 'Rotate °', kind: 'rot', vals: selectedSummary.rotationDeg, step: 5 },
                      { label: 'Scale', kind: 'scale', vals: selectedSummary.scale, step: 0.1 },
                    ] as const
                  ).map((row) => (
                    <div
                      key={row.kind}
                      className="grid grid-cols-[62px_1fr_1fr_1fr] items-center gap-1.5"
                    >
                      <span className="opacity-75">{row.label}</span>
                      {(['X', 'Y', 'Z'] as const).map((axis, idx) => (
                        <label key={axis} className="flex items-center gap-1">
                          <span
                            className={`text-[10px] font-bold ${
                              idx === 0 ? 'text-red-400' : idx === 1 ? 'text-emerald-400' : 'text-sky-400'
                            }`}
                          >
                            {axis}
                          </span>
                          <input
                            type="number"
                            step={row.step}
                            value={row.vals[idx]}
                            onChange={(e) =>
                              onUpdateTransformNumeric(
                                row.kind,
                                idx as 0 | 1 | 2,
                                parseFloat(e.target.value)
                              )
                            }
                            className={`w-full px-1.5 py-0.5 rounded border text-[11px] outline-none ${inputSurface}`}
                          />
                        </label>
                      ))}
                    </div>
                  ))}
                </div>
              ) : (
                <div className="text-[11px] opacity-70 py-2 text-center">
                  Select any 3D object to edit numeric coordinates.
                </div>
              )}
            </div>
          )}

          {/* 5. MATERIAL EDITOR PANEL */}
          {activePopover === 'materials' && (
            <div className="w-[415px] max-w-[92vw] space-y-2.5 tabular-nums">
              <div className="flex items-center justify-between border-b border-current/15 pb-1.5">
                <span className="font-semibold flex items-center gap-1.5">
                  <CadMaterialIcon className="w-4 h-4 shrink-0" />
                  <span>Material Editor Panel (PBR)</span>
                </span>
                {selectedSummary && (
                  <span className="text-[11px] opacity-70 truncate max-w-[160px]">
                    {selectedSummary.name}
                    {hasFaceSelection ? ` · ${state.selectedFaceLabel}` : ''}
                  </span>
                )}
              </div>

              {onSetSelectionLevel && (
                <div className="flex items-center justify-between gap-2 text-[10.5px]">
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => onSetSelectionLevel('object')}
                      className={`px-2 py-0.5 rounded-xs border cursor-pointer transition ${
                        !isFaceMode
                          ? 'bg-[#0078d7] border-[#0078d7] text-white font-semibold'
                          : `${inputSurface} hover:bg-[#0078d7]/15`
                      }`}
                    >
                      Whole Object
                    </button>
                    <button
                      type="button"
                      onClick={() => onSetSelectionLevel('face')}
                      className={`px-2 py-0.5 rounded-xs border cursor-pointer transition ${
                        isFaceMode
                          ? 'bg-sky-500 border-sky-500 text-white font-semibold'
                          : `${inputSurface} hover:bg-sky-500/15`
                      }`}
                    >
                      Single Face (Tab)
                    </button>
                  </div>
                  {hasFaceSelection && onClearFaceSelection ? (
                    <button
                      type="button"
                      onClick={onClearFaceSelection}
                      className="text-[10px] text-sky-400 hover:underline cursor-pointer shrink-0"
                    >
                      {state.selectedFaceLabel} ×
                    </button>
                  ) : isFaceMode ? (
                    <span className="text-[10px] opacity-70 shrink-0">Click a face</span>
                  ) : null}
                </div>
              )}

              <div className="grid grid-cols-4 gap-1.5">
                {MATERIAL_PRESET_ORDER.map((pid) => {
                  const p = MATERIAL_PRESETS[pid];
                  const active = activeMatCfg.presetId === pid;
                  return (
                    <button
                      key={pid}
                      type="button"
                      onClick={() => onApplyMaterialPreset(pid)}
                      className={`p-1 rounded border text-[10px] flex flex-col items-center gap-0.5 cursor-pointer ${
                        active
                          ? 'border-[#0078d7] ring-1 ring-[#0078d7] bg-[#0078d7]/15 font-semibold'
                          : inputSurface
                      }`}
                    >
                      <span
                        className="w-full h-3 rounded-2xs border border-black/20"
                        style={{ background: p.swatchCss }}
                      />
                      <span className="truncate w-full text-center">{p.label}</span>
                    </button>
                  );
                })}
              </div>

              {/* Custom Materials (3D Tray) */}
              <div className="pt-1.5 border-t border-current/15 space-y-1.5">
                <div className="flex items-center justify-between text-[10.5px]">
                  <span className="font-semibold opacity-90">
                    Custom Materials (3D Tray{customMaterials.length > 0 ? ` · ${customMaterials.length}` : ''})
                  </span>
                  <div className="flex items-center gap-1.5">
                    {activeMatCfg.customTextureUrl && (
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateMaterialConfig({
                            customTrayId: null,
                            customTextureUrl: null,
                            customTextureName: null,
                          })
                        }
                        className="text-[10px] text-red-400 hover:underline cursor-pointer"
                      >
                        Remove
                      </button>
                    )}
                    {onOpen3DTrayDocker && (
                      <button
                        type="button"
                        onClick={() => {
                          onOpen3DTrayDocker();
                          onChangePopover(null);
                        }}
                        className="text-[10px] text-sky-400 hover:underline cursor-pointer"
                      >
                        Open Tray
                      </button>
                    )}
                  </div>
                </div>
                {customMaterials.length === 0 ? (
                  <div className="text-[10px] opacity-65 py-1.5 px-2 rounded border border-dashed border-current/20 text-center">
                    Right-click any 2D design → <span className="font-semibold">Add to 3D Tray</span> to use it here.
                  </div>
                ) : (
                  <div className="grid grid-cols-4 gap-1.5 max-h-[108px] overflow-y-auto pr-0.5">
                    {customMaterials.map((item) => {
                      const active = activeMatCfg.customTrayId === item.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => onApplyCustomMaterial?.(item)}
                          title={`Apply "${item.name}"`}
                          className={`p-1 rounded border text-[9.5px] flex flex-col items-center gap-0.5 cursor-pointer transition ${
                            active
                              ? 'border-[#0078d7] ring-1 ring-[#0078d7] bg-[#0078d7]/15 font-semibold'
                              : inputSurface
                          }`}
                        >
                          <span className="w-full h-8 rounded-2xs border border-black/15 flex items-center justify-center overflow-hidden bg-white">
                            <img src={item.dataUrl} alt={item.name} className="max-w-full max-h-full object-contain" />
                          </span>
                          <span className="truncate w-full text-center">{item.name}</span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {selectedSummary ? (
                <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 pt-1 border-t border-current/15 text-[11px]">
                  <label className="flex items-center justify-between gap-2">
                    <span className="opacity-80">Albedo Color</span>
                    <input
                      type="color"
                      value={activeMatCfg.color}
                      onChange={(e) => onUpdateMaterialConfig({ color: e.target.value })}
                      className="w-8 h-5 rounded cursor-pointer border-0 bg-transparent"
                    />
                  </label>
                  <label className="flex items-center justify-between gap-2">
                    <span className="opacity-80">Emissive</span>
                    <input
                      type="color"
                      value={activeMatCfg.emissive}
                      onChange={(e) => onUpdateMaterialConfig({ emissive: e.target.value })}
                      className="w-8 h-5 rounded cursor-pointer border-0 bg-transparent"
                    />
                  </label>

                  <label className="flex items-center justify-between gap-2">
                    <span className="opacity-80 w-16">Metalness</span>
                    <input type="range" min={0} max={1} step={0.02} value={activeMatCfg.metalness} onChange={(e) => onUpdateMaterialConfig({ metalness: Number(e.target.value) })} className="flex-1 accent-[#0078d7]" />
                    <span className="w-8 text-right">{activeMatCfg.metalness.toFixed(2)}</span>
                  </label>
                  <label className="flex items-center justify-between gap-2">
                    <span className="opacity-80 w-16">Roughness</span>
                    <input type="range" min={0.02} max={1} step={0.02} value={activeMatCfg.roughness} onChange={(e) => onUpdateMaterialConfig({ roughness: Number(e.target.value) })} className="flex-1 accent-[#0078d7]" />
                    <span className="w-8 text-right">{activeMatCfg.roughness.toFixed(2)}</span>
                  </label>
                  <label className="flex items-center justify-between gap-2">
                    <span className="opacity-80 w-16">Clearcoat</span>
                    <input type="range" min={0} max={1} step={0.05} value={activeMatCfg.clearcoat} onChange={(e) => onUpdateMaterialConfig({ clearcoat: Number(e.target.value) })} className="flex-1 accent-[#0078d7]" />
                    <span className="w-8 text-right">{activeMatCfg.clearcoat.toFixed(2)}</span>
                  </label>
                  <label className="flex items-center justify-between gap-2">
                    <span className="opacity-80 w-16">Glass</span>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.05}
                      value={activeMatCfg.transmission}
                      onChange={(e) =>
                        onUpdateMaterialConfig({
                          transmission: Number(e.target.value),
                          opacity:
                            Number(e.target.value) > 0.1 ? Math.min(activeMatCfg.opacity, 0.85) : 1,
                        })
                      }
                      className="flex-1 accent-[#0078d7]"
                    />
                    <span className="w-8 text-right">{activeMatCfg.transmission.toFixed(2)}</span>
                  </label>
                  <label className="flex items-center justify-between gap-2">
                    <span className="opacity-80 w-16">Glow</span>
                    <input type="range" min={0} max={3} step={0.1} value={activeMatCfg.emissiveIntensity} onChange={(e) => onUpdateMaterialConfig({ emissiveIntensity: Number(e.target.value) })} className="flex-1 accent-[#0078d7]" />
                    <span className="w-8 text-right">{activeMatCfg.emissiveIntensity.toFixed(1)}</span>
                  </label>
                  <label className="flex items-center justify-between gap-2">
                    <span className="opacity-80 w-16">Opacity</span>
                    <input type="range" min={0.05} max={1} step={0.05} value={activeMatCfg.opacity} onChange={(e) => onUpdateMaterialConfig({ opacity: Number(e.target.value) })} className="flex-1 accent-[#0078d7]" />
                    <span className="w-8 text-right">{activeMatCfg.opacity.toFixed(2)}</span>
                  </label>
                  <label className="flex items-center justify-between gap-2">
                    <span className="opacity-80 w-16">IOR</span>
                    <input type="range" min={1} max={2.4} step={0.05} value={activeMatCfg.ior ?? 1.5} onChange={(e) => onUpdateMaterialConfig({ ior: Number(e.target.value) })} className="flex-1 accent-[#0078d7]" />
                    <span className="w-8 text-right">{(activeMatCfg.ior ?? 1.5).toFixed(2)}</span>
                  </label>
                  <label className="flex items-center justify-between gap-2">
                    <span className="opacity-80 w-16">Normal Str</span>
                    <input type="range" min={0} max={3} step={0.05} value={activeMatCfg.normalScale ?? 1} onChange={(e) => onUpdateMaterialConfig({ normalScale: Number(e.target.value) })} className="flex-1 accent-[#0078d7]" />
                    <span className="w-8 text-right">{(activeMatCfg.normalScale ?? 1).toFixed(2)}</span>
                  </label>
                  <label className="col-span-2 flex items-center justify-between gap-2">
                    <span className="opacity-80 w-16">Pattern</span>
                    <select
                      value={activeMatCfg.pattern}
                      onChange={(e) => onUpdateMaterialConfig({ pattern: e.target.value as TexturePatternId })}
                      className={`flex-1 px-1.5 py-0.5 rounded border text-[11px] outline-none ${inputSurface}`}
                    >
                      <option value="none">Solid Surface</option>
                      <option value="brushed_metal">Brushed Metal</option>
                      <option value="carbon_weave">Carbon Weave</option>
                      <option value="checker">Checker Grid</option>
                      <option value="wood_grain">Wood Grain</option>
                      <option value="marble">Marble Vein</option>
                    </select>
                  </label>

                  {/* PBR Texture Uploads */}
                  <div className="col-span-2 pt-1.5 border-t border-current/15 grid grid-cols-3 gap-1">
                    <input ref={albedoInputRef} type="file" accept="image/*" className="hidden" onChange={(e) => { readImageAsDataUrl(e.target.files?.[0], (url, name) => onUpdateMaterialConfig({ customTextureUrl: url, customTextureName: name, pattern: 'none' })); e.target.value = ''; }} />
                    <input ref={normalInputRef} type="file" accept="image/*" className="hidden" onChange={(e) => { readImageAsDataUrl(e.target.files?.[0], (url, name) => onUpdateMaterialConfig({ normalMapUrl: url, normalMapName: name })); e.target.value = ''; }} />
                    <input ref={roughInputRef} type="file" accept="image/*" className="hidden" onChange={(e) => { readImageAsDataUrl(e.target.files?.[0], (url, name) => onUpdateMaterialConfig({ roughnessMapUrl: url, roughnessMapName: name })); e.target.value = ''; }} />
                    <button type="button" onClick={() => albedoInputRef.current?.click()} className={`px-1.5 py-1 rounded border text-[10px] truncate cursor-pointer ${inputSurface}`}>
                      {activeMatCfg.customTextureUrl ? 'Albedo ✓' : '+ Albedo'}
                    </button>
                    <button type="button" onClick={() => normalInputRef.current?.click()} className={`px-1.5 py-1 rounded border text-[10px] truncate cursor-pointer ${inputSurface}`}>
                      {activeMatCfg.normalMapUrl ? 'Normal ✓' : '+ Normal'}
                    </button>
                    <button type="button" onClick={() => roughInputRef.current?.click()} className={`px-1.5 py-1 rounded border text-[10px] truncate cursor-pointer ${inputSurface}`}>
                      {activeMatCfg.roughnessMapUrl ? 'Rough ✓' : '+ Rough'}
                    </button>
                  </div>

                  {/* UV Controls */}
                  <div className="col-span-2 pt-1.5 border-t border-current/15 grid grid-cols-2 gap-x-3 gap-y-1 text-[10.5px]">
                    <label className="flex items-center gap-1.5">
                      <span className="w-12 opacity-75">Scale X</span>
                      <input type="number" min={0.1} max={20} step={0.25} value={activeMatCfg.uvRepeatX ?? activeMatCfg.patternScale ?? 1} onChange={(e) => onUpdateMaterialConfig({ uvRepeatX: Math.max(0.1, Number(e.target.value) || 1) })} className={`w-full px-1 py-0.5 rounded border text-[10.5px] ${inputSurface}`} />
                    </label>
                    <label className="flex items-center gap-1.5">
                      <span className="w-12 opacity-75">Scale Y</span>
                      <input type="number" min={0.1} max={20} step={0.25} value={activeMatCfg.uvRepeatY ?? activeMatCfg.patternScale ?? 1} onChange={(e) => onUpdateMaterialConfig({ uvRepeatY: Math.max(0.1, Number(e.target.value) || 1) })} className={`w-full px-1 py-0.5 rounded border text-[10.5px] ${inputSurface}`} />
                    </label>
                    <label className="flex items-center gap-1.5">
                      <span className="w-12 opacity-75">Off X</span>
                      <input type="number" step={0.05} value={activeMatCfg.uvOffsetX ?? 0} onChange={(e) => onUpdateMaterialConfig({ uvOffsetX: Number(e.target.value) || 0 })} className={`w-full px-1 py-0.5 rounded border text-[10.5px] ${inputSurface}`} />
                    </label>
                    <label className="flex items-center gap-1.5">
                      <span className="w-12 opacity-75">Off Y</span>
                      <input type="number" step={0.05} value={activeMatCfg.uvOffsetY ?? 0} onChange={(e) => onUpdateMaterialConfig({ uvOffsetY: Number(e.target.value) || 0 })} className={`w-full px-1 py-0.5 rounded border text-[10.5px] ${inputSurface}`} />
                    </label>
                    <label className="col-span-2 flex items-center gap-2">
                      <span className="w-12 opacity-75">Rot °</span>
                      <input type="range" min={-180} max={180} step={5} value={activeMatCfg.uvRotationDeg ?? 0} onChange={(e) => onUpdateMaterialConfig({ uvRotationDeg: Number(e.target.value) })} className="flex-1 accent-[#0078d7]" />
                      <span className="w-9 text-right">{activeMatCfg.uvRotationDeg ?? 0}°</span>
                    </label>
                  </div>

                  <div className="col-span-2 flex items-center gap-3 pt-0.5">
                    <label className="flex items-center gap-1 cursor-pointer">
                      <input type="checkbox" checked={activeMatCfg.flatShading} onChange={(e) => onUpdateMaterialConfig({ flatShading: e.target.checked })} className="accent-[#0078d7]" />
                      <span>Flat Facets</span>
                    </label>
                    <label className="flex items-center gap-1 cursor-pointer">
                      <input type="checkbox" checked={activeMatCfg.doubleSided} onChange={(e) => onUpdateMaterialConfig({ doubleSided: e.target.checked })} className="accent-[#0078d7]" />
                      <span>Double-Sided</span>
                    </label>
                  </div>
                </div>
              ) : (
                <div className="text-[11px] opacity-70 py-2 text-center">
                  Select any 3D object to customize its PBR surface properties.
                </div>
              )}
            </div>
          )}

          {/* VIEWPORT SETTINGS POPOVER PANEL */}
          {activePopover === 'viewport' && (
            <div className="w-[360px] space-y-2.5">
              <div className="flex items-center justify-between border-b border-current/15 pb-1.5">
                <span className="font-semibold flex items-center gap-1.5">
                  <CadEyeIcon className="w-4 h-4 shrink-0" />
                  <span>Viewport Settings Panel</span>
                </span>
                <button
                  type="button"
                  onClick={() => {
                    onSetCameraPreset('se_iso');
                    onChangePopover(null);
                  }}
                  className="text-[10.5px] text-sky-400 hover:underline flex items-center gap-1 cursor-pointer"
                >
                  <CadHomeIcon className="w-3.5 h-3.5 shrink-0" />
                  <span>Reset View (H)</span>
                </button>
              </div>

              <div className="space-y-1">
                <div className="text-[10px] uppercase tracking-wider opacity-60 font-semibold">Overlays</div>
                <div className="grid grid-cols-3 gap-1.5">
                  <button
                    type="button"
                    onClick={() => onToggleGrid?.()}
                    className={`px-2 py-1 rounded border text-[11px] flex items-center justify-center gap-1 cursor-pointer ${
                      showGrid ? 'bg-[#0078d7]/20 border-[#0078d7] font-semibold' : inputSurface
                    }`}
                  >
                    <CadGridIcon className="w-3.5 h-3.5 shrink-0" />
                    <span>Grid</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onToggleAxes?.()}
                    className={`px-2 py-1 rounded border text-[11px] flex items-center justify-center gap-1 cursor-pointer ${
                      showAxes ? 'bg-[#0078d7]/20 border-[#0078d7] font-semibold' : inputSurface
                    }`}
                  >
                    <span className="font-bold text-[10px]">XY</span>
                    <span>Axes</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onToggleOutline?.()}
                    className={`px-2 py-1 rounded border text-[11px] flex items-center justify-center gap-1 cursor-pointer ${
                      showOutline ? 'bg-[#0078d7]/20 border-[#0078d7] font-semibold' : inputSurface
                    }`}
                  >
                    <CadBBoxIcon className="w-3.5 h-3.5 shrink-0" />
                    <span>BBox</span>
                  </button>
                </div>
              </div>

              <div className="space-y-1 pt-1 border-t border-current/15">
                <div className="text-[10px] uppercase tracking-wider opacity-60 font-semibold">Projection</div>
                <div className="grid grid-cols-2 gap-1.5">
                  {(['perspective', 'orthographic'] as ProjectionMode[]).map((p) => (
                    <button
                      key={p}
                      type="button"
                      onClick={() => onSetProjection?.(p)}
                      className={`px-2 py-1 rounded border text-[11px] capitalize cursor-pointer ${
                        currentProjection === p
                          ? 'bg-[#0078d7] border-[#0078d7] text-white font-semibold'
                          : inputSurface
                      }`}
                    >
                      {p}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1 pt-1 border-t border-current/15">
                <div className="text-[10px] uppercase tracking-wider opacity-60 font-semibold">Shading / Visual Style</div>
                <div className="grid grid-cols-3 gap-1">
                  {(
                    [
                      { id: 'wireframe', label: 'Wireframe' },
                      { id: 'solid', label: 'Solid (Clay)' },
                      { id: 'material', label: 'Material' },
                      { id: 'rendered', label: 'Rendered' },
                      { id: 'xray', label: 'X-Ray' },
                    ] as { id: ViewportShadingMode; label: string }[]
                  ).map((sh) => (
                    <button
                      key={sh.id}
                      type="button"
                      onClick={() => onSetShadingMode?.(sh.id)}
                      className={`px-2 py-1 rounded border text-[10.5px] cursor-pointer ${
                        (currentShading === 'shaded' ? 'material' : currentShading) === sh.id
                          ? 'bg-[#0078d7] border-[#0078d7] text-white font-semibold'
                          : inputSurface
                      }`}
                    >
                      {sh.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1 pt-1 border-t border-current/15">
                <div className="text-[10px] uppercase tracking-wider opacity-60 font-semibold">Standard &amp; Isometric Views</div>
                <div className="grid grid-cols-4 gap-1">
                  {(
                    [
                      { id: 'top', label: 'Top' },
                      { id: 'bottom', label: 'Bottom' },
                      { id: 'front', label: 'Front' },
                      { id: 'back', label: 'Back' },
                      { id: 'left', label: 'Left' },
                      { id: 'right', label: 'Right' },
                      { id: 'se_iso', label: 'SE Iso' },
                      { id: 'sw_iso', label: 'SW Iso' },
                      { id: 'ne_iso', label: 'NE Iso' },
                      { id: 'nw_iso', label: 'NW Iso' },
                      { id: 'persp', label: 'Persp' },
                      { id: 'focus', label: 'Fit (F)' },
                    ] as { id: Camera3DPreset; label: string }[]
                  ).map((v) => {
                    const isActive =
                      state.activeView === v.id || (v.id === 'se_iso' && state.activeView === 'iso');
                    return (
                      <button
                        key={v.id}
                        type="button"
                        disabled={v.id === 'focus' && !selectedSummary}
                        onClick={() => {
                          onSetCameraPreset(v.id);
                          onChangePopover(null);
                        }}
                        className={`px-1.5 py-1 rounded border text-[10.5px] disabled:opacity-40 cursor-pointer ${
                          isActive
                            ? 'bg-[#0078d7] border-[#0078d7] text-white font-semibold'
                            : inputSurface
                        }`}
                      >
                        {v.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* 6. SETTINGS PANEL */}
          {activePopover === 'settings' && (
            <div className="w-[360px] space-y-2.5">
              <div className="flex items-center justify-between border-b border-current/15 pb-1.5">
                <span className="font-semibold flex items-center gap-1.5">
                  <CadSettingsIcon className="w-4 h-4 shrink-0" />
                  <span>Viewport &amp; Scene Settings Panel</span>
                </span>
              </div>

              <div className="space-y-1">
                <div className="text-[10px] uppercase tracking-wider opacity-60 font-semibold flex items-center justify-between">
                  <span className="flex items-center gap-1">
                    <CadRulerIcon className="w-3.5 h-3.5 shrink-0" />
                    <span>Unit Setup</span>
                  </span>
                  <span className="normal-case opacity-75">
                    1 grid = {unitInfo.factor} {unitInfo.label}
                  </span>
                </div>
                <div className="grid grid-cols-5 gap-1">
                  {(['mm', 'cm', 'm', 'in', 'ft'] as SceneUnitId[]).map((u) => (
                    <button
                      key={u}
                      type="button"
                      onClick={() => onSetUnit?.(u)}
                      className={`px-1.5 py-1 rounded border text-[11px] font-semibold cursor-pointer ${
                        currentUnit === u
                          ? 'bg-[#0078d7] border-[#0078d7] text-white'
                          : inputSurface
                      }`}
                    >
                      {u}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1 pt-1 border-t border-current/15">
                <div className="text-[10px] uppercase tracking-wider opacity-60 font-semibold">Projection</div>
                <div className="grid grid-cols-2 gap-1.5">
                  {(['perspective', 'orthographic'] as ProjectionMode[]).map((p) => (
                    <button
                      key={p}
                      type="button"
                      onClick={() => onSetProjection?.(p)}
                      className={`px-2 py-1 rounded border text-[11px] capitalize cursor-pointer ${
                        currentProjection === p
                          ? 'bg-[#0078d7] border-[#0078d7] text-white font-semibold'
                          : inputSurface
                      }`}
                    >
                      {p}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1">
                <div className="text-[10px] uppercase tracking-wider opacity-60 font-semibold">Shading Mode</div>
                <div className="grid grid-cols-3 gap-1">
                  {(
                    [
                      { id: 'wireframe', label: 'Wireframe' },
                      { id: 'solid', label: 'Solid Clay' },
                      { id: 'material', label: 'Material' },
                      { id: 'rendered', label: 'Rendered' },
                      { id: 'xray', label: 'X-Ray' },
                    ] as { id: ViewportShadingMode; label: string }[]
                  ).map((sh) => (
                    <button
                      key={sh.id}
                      type="button"
                      onClick={() => onSetShadingMode?.(sh.id)}
                      className={`px-2 py-1 rounded border text-[10.5px] cursor-pointer ${
                        currentShading === sh.id
                          ? 'bg-[#0078d7] border-[#0078d7] text-white font-semibold'
                          : inputSurface
                      }`}
                    >
                      {sh.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1 pt-1 border-t border-current/15">
                <div className="text-[10px] uppercase tracking-wider opacity-60 font-semibold">Camera Presets</div>
                <div className="grid grid-cols-4 gap-1">
                  {(
                    [
                      { id: 'top', label: 'Top' },
                      { id: 'bottom', label: 'Bottom' },
                      { id: 'front', label: 'Front' },
                      { id: 'back', label: 'Back' },
                      { id: 'left', label: 'Left' },
                      { id: 'right', label: 'Right' },
                      { id: 'se_iso', label: 'SE Iso' },
                      { id: 'sw_iso', label: 'SW Iso' },
                      { id: 'ne_iso', label: 'NE Iso' },
                      { id: 'nw_iso', label: 'NW Iso' },
                      { id: 'persp', label: 'Persp' },
                      { id: 'focus', label: 'Fit' },
                    ] as { id: Camera3DPreset; label: string }[]
                  ).map((v) => (
                    <button
                      key={v.id}
                      type="button"
                      onClick={() => onSetCameraPreset(v.id)}
                      className={`px-1.5 py-1 rounded border text-[10.5px] cursor-pointer ${inputSurface}`}
                    >
                      {v.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap gap-3 pt-1 border-t border-current/15 text-[11px]">
                <label className="flex items-center gap-1 cursor-pointer">
                  <input type="checkbox" checked={showGrid} onChange={() => onToggleGrid?.()} className="accent-[#0078d7]" />
                  <span>Grid</span>
                </label>
                <label className="flex items-center gap-1 cursor-pointer">
                  <input type="checkbox" checked={showAxes} onChange={() => onToggleAxes?.()} className="accent-[#0078d7]" />
                  <span>Axis Lines</span>
                </label>
                <label className="flex items-center gap-1 cursor-pointer">
                  <input type="checkbox" checked={showOutline} onChange={() => onToggleOutline?.()} className="accent-[#0078d7]" />
                  <span>Selection Outline</span>
                </label>
              </div>
            </div>
          )}

          {/* 7. RENDERING PANEL */}
          {activePopover === 'rendering' && (
            <div className="w-[370px] space-y-2.5 tabular-nums">
              <div className="flex items-center justify-between border-b border-current/15 pb-1.5">
                <span className="font-semibold flex items-center gap-1.5">
                  <CadCameraIcon className="w-4 h-4 shrink-0" />
                  <span>Rendering, Lighting &amp; I/O Panel</span>
                </span>
              </div>

              {/* Quick Actions (Send to 2D & Inspector Tabs) */}
              <div className="grid grid-cols-3 gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    onSnapshotTo2D();
                    onChangePopover(null);
                  }}
                  className="px-2 py-1.5 rounded bg-[#0078d7] hover:bg-[#0063b1] text-white text-[10.5px] font-semibold flex items-center justify-center gap-1 cursor-pointer"
                  title="Render 3D Viewport as an Image on Your Active 2D Page"
                >
                  <Camera className="w-3.5 h-3.5 shrink-0" />
                  <span>Send to 2D</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onToggleOutliner?.('lighting');
                    onChangePopover(null);
                  }}
                  className={`px-2 py-1.5 rounded border text-[10.5px] flex items-center justify-center gap-1 cursor-pointer ${
                    state.outlinerOpen && state.outlinerTab === 'lighting'
                      ? 'bg-[#0078d7]/20 border-[#0078d7] font-semibold'
                      : inputSurface
                  }`}
                  title="Open Lights & HDRI Inspector"
                >
                  <CadLightIcon className="w-3.5 h-3.5 shrink-0" />
                  <span>Lights</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onToggleOutliner?.('render');
                    onChangePopover(null);
                  }}
                  className={`px-2 py-1.5 rounded border text-[10.5px] flex items-center justify-center gap-1 cursor-pointer ${
                    state.outlinerOpen && state.outlinerTab === 'render'
                      ? 'bg-[#0078d7]/20 border-[#0078d7] font-semibold'
                      : inputSurface
                  }`}
                  title="Open Render Tab in Inspector"
                >
                  <CadInspectorIcon className="w-3.5 h-3.5 shrink-0" />
                  <span>Inspector</span>
                </button>
              </div>

              {/* Add Lights */}
              <div className="space-y-1 pt-1 border-t border-current/15">
                <div className="text-[10px] uppercase tracking-wider opacity-60 font-semibold flex items-center gap-1">
                  <CadLightIcon className="w-3.5 h-3.5 shrink-0" />
                  <span>Add Scene Light</span>
                </div>
                <div className="grid grid-cols-4 gap-1">
                  {(
                    [
                      { id: 'point', label: 'Point' },
                      { id: 'spot', label: 'Spot' },
                      { id: 'directional', label: 'Sun' },
                      { id: 'area', label: 'Area' },
                    ] as { id: Light3DKind; label: string }[]
                  ).map((lt) => (
                    <button
                      key={lt.id}
                      type="button"
                      onClick={() => onAddLight?.(lt.id)}
                      className={`px-1.5 py-1 rounded border text-[10.5px] cursor-pointer ${inputSurface}`}
                    >
                      + {lt.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Environment & Shadows */}
              <div className="grid grid-cols-2 gap-2 pt-1 border-t border-current/15">
                <div className="space-y-1">
                  <div className="text-[10px] uppercase tracking-wider opacity-60 font-semibold">Shadows</div>
                  <div className="grid grid-cols-3 gap-0.5">
                    {(['off', 'soft', 'hard'] as ShadowMode[]).map((sm) => (
                      <button
                        key={sm}
                        type="button"
                        onClick={() => onSetShadowMode?.(sm)}
                        className={`px-1 py-1 rounded border text-[10px] capitalize cursor-pointer ${
                          currentShadow === sm
                            ? 'bg-[#0078d7] border-[#0078d7] text-white font-semibold'
                            : inputSurface
                        }`}
                      >
                        {sm}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="space-y-1">
                  <div className="text-[10px] uppercase tracking-wider opacity-60 font-semibold">Environment</div>
                  <select
                    value={currentEnv}
                    onChange={(e) => onSetEnvPreset?.(e.target.value as EnvironmentPresetId)}
                    className={`w-full px-1.5 py-1 rounded border text-[10.5px] ${inputSurface}`}
                  >
                    <option value="studio">Studio</option>
                    <option value="sunset">Sunset</option>
                    <option value="cool_sky">Cool Sky</option>
                    <option value="dark_stage">Dark Stage</option>
                    {state.hdriName && <option value="custom_hdri">HDRI: {state.hdriName}</option>}
                  </select>
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 text-[10.5px]">
                <button
                  type="button"
                  onClick={() => hdriInputRef.current?.click()}
                  className={`px-2 py-1 rounded border flex items-center gap-1 cursor-pointer ${inputSurface}`}
                >
                  <CadImportIcon className="w-3.5 h-3.5 shrink-0" />
                  <span>Upload .HDR</span>
                </button>
                <label className="flex items-center gap-1 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(state.envShowBackground)}
                    onChange={(e) => onToggleEnvBackground?.(e.target.checked)}
                    className="accent-[#0078d7]"
                  />
                  <span>Show BG</span>
                </label>
                <label className="flex items-center gap-1">
                  <span className="opacity-70">Blur</span>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={state.envBlur ?? 0.25}
                    onChange={(e) => onSetEnvBlur?.(Number(e.target.value))}
                    className="w-16 accent-[#0078d7]"
                  />
                </label>
              </div>

              {/* Camera FOV & DOF */}
              <div className="grid grid-cols-2 gap-2 pt-1 border-t border-current/15 text-[10.5px]">
                <label className="flex items-center gap-1.5">
                  <span className="opacity-75 w-8">FOV</span>
                  <input
                    type="range"
                    min={20}
                    max={90}
                    step={1}
                    value={camSettings.fovDeg}
                    onChange={(e) => onUpdateCameraSettings?.({ fovDeg: Number(e.target.value) })}
                    className="flex-1 accent-[#0078d7]"
                  />
                  <span className="w-7 text-right">{camSettings.fovDeg}°</span>
                </label>
                <label className="flex items-center justify-end gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={camSettings.dofEnabled}
                    onChange={(e) => onUpdateCameraSettings?.({ dofEnabled: e.target.checked })}
                    className="accent-[#0078d7]"
                  />
                  <span>Depth of Field</span>
                </label>
              </div>

              {/* High-Res PNG Render */}
              <div className="space-y-1.5 pt-1 border-t border-current/15">
                <div className="flex items-center justify-between gap-2">
                  <select
                    value={renderResIdx}
                    onChange={(e) => setRenderResIdx(Number(e.target.value))}
                    className={`flex-1 px-1.5 py-1 rounded border text-[11px] ${inputSurface}`}
                  >
                    {RENDER_RES_PRESETS.map((r, i) => (
                      <option key={r.label} value={i}>
                        {r.label}
                      </option>
                    ))}
                  </select>
                  <label className="flex items-center gap-1 text-[10.5px] cursor-pointer whitespace-nowrap">
                    <input
                      type="checkbox"
                      checked={renderTransparent}
                      onChange={(e) => setRenderTransparent(e.target.checked)}
                      className="accent-[#0078d7]"
                    />
                    <span>Transparent</span>
                  </label>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const p = RENDER_RES_PRESETS[renderResIdx];
                    if (onRenderPng) onRenderPng(p.w, p.h, renderTransparent);
                    else onExportModel('png');
                    onChangePopover(null);
                  }}
                  className="w-full px-3 py-1.5 rounded bg-[#0078d7] hover:bg-[#0063b1] text-white font-semibold cursor-pointer"
                >
                  Render High-Res PNG
                </button>
              </div>

              {/* 3D Import / Export */}
              <div className="grid grid-cols-5 gap-1 pt-1 border-t border-current/15 text-[10.5px]">
                <button type="button" onClick={() => import3DInputRef.current?.click()} className={`px-1 py-1 rounded border cursor-pointer ${inputSurface}`}>
                  Import
                </button>
                <button type="button" onClick={() => onExportModel('obj')} className={`px-1 py-1 rounded border cursor-pointer ${inputSurface}`}>
                  .OBJ
                </button>
                <button type="button" onClick={() => onExportModel('stl')} className={`px-1 py-1 rounded border cursor-pointer ${inputSurface}`}>
                  .STL
                </button>
                <button type="button" onClick={() => onExportModel('glb')} className={`px-1 py-1 rounded border cursor-pointer ${inputSurface}`}>
                  .GLB
                </button>
                <button type="button" onClick={() => onExportModel('gltf')} className={`px-1 py-1 rounded border cursor-pointer ${inputSurface}`}>
                  .GLTF
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Draggable Floating Material Editor Window (3ds Max Compact Style) */}
      <MaterialEditorWindow
        open={matEditorOpen}
        theme={theme}
        onClose={() => setMatEditorOpen(false)}
        selectedObjectName={selectedSummary?.name || null}
        hasSelection={Boolean(selectedSummary)}
        activeMaterialConfig={activeMatCfg}
        selectionLevel={state.selectionLevel}
        selectedFaceLabel={state.selectedFaceLabel}
        selectedFaceCount={state.selectedFaceCount}
        wireOverlay={state.wireOverlay}
        customMaterials={customMaterials}
        onUpdateMaterialConfig={onUpdateMaterialConfig}
        onApplyMaterialPreset={onApplyMaterialPreset}
        onApplyCustomMaterial={onApplyCustomMaterial}
        onOpen3DTrayDocker={onOpen3DTrayDocker}
        onSetSelectionLevel={onSetSelectionLevel}
        onClearFaceSelection={onClearFaceSelection}
        onToggleWireOverlay={onToggleWireOverlay}
      />
    </div>
  );
};
