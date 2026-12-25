import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Camera,
  Check,
  ChevronDown,
  Copy,
  Download,
  Eye,
  EyeOff,
  Focus,
  Layers,
  Magnet,
  MousePointer,
  Move,
  Plus,
  RotateCcw,
  RotateCw,
  Scale,
  Sliders,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { ThemeMode } from '../types';
import {
  Camera3DPreset,
  Custom3DTrayItem,
  Material3DConfig,
  MaterialPresetId,
  ModifierItem,
  ModifierType,
  Primitive3DKind,
  Ribbon3DPopoverId,
  SelectionLevel,
  Studio3DRibbonState,
  TexturePatternId,
  TransformGizmoMode,
} from '../types/three3d';
import { MODIFIER_CATALOG, PRIMITIVE_CATALOG } from '../utils/threeModifiers';
import {
  DEFAULT_MATERIAL_CONFIG,
  MATERIAL_PRESETS,
  MATERIAL_PRESET_ORDER,
} from '../utils/threeMaterials';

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
  onToggleWireOverlay: () => void;
  onSetCameraPreset: (preset: Camera3DPreset) => void;
  onSelectObjectById: (id: string) => void;
  onDropToFloor: () => void;
  onDuplicateSelected: () => void;
  onDeleteSelected: () => void;
  onUpdateTransformNumeric: (kind: 'pos' | 'rot' | 'scale', axisIdx: 0 | 1 | 2, val: number) => void;
  onResetTransform: () => void;
  onSnapshotTo2D: () => void;
  onExportModel: (fmt: 'obj' | 'stl' | 'png') => void;
}

const Icon3DBoxRibbon: React.FC<{ className?: string }> = ({ className = 'w-7 h-7' }) => (
  <svg viewBox="0 0 32 32" className={className} fill="none">
    <polygon points="16,4 27,10 16,16 5,10" fill="#e2e8f0" stroke="#475569" strokeWidth="1.2" />
    <polygon points="5,10 16,16 16,28 5,22" fill="#cbd5e1" stroke="#475569" strokeWidth="1.2" />
    <polygon points="27,10 16,16 16,28 27,22" fill="#94a3b8" stroke="#475569" strokeWidth="1.2" />
  </svg>
);

const Icon3DExtrudeRibbon: React.FC<{ className?: string }> = ({ className = 'w-7 h-7' }) => (
  <svg viewBox="0 0 32 32" className={className} fill="none">
    <polygon points="8,13 24,13 27,19 5,19" fill="#93c5fd" stroke="#1d4ed8" strokeWidth="1.1" />
    <polygon points="5,19 27,19 27,27 5,27" fill="#60a5fa" stroke="#1e40af" strokeWidth="1.1" />
    <path d="M16 15V5M16 5L12.5 8.5M16 5L19.5 8.5" stroke="#0284c7" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

const Icon3DSmoothMeshRibbon: React.FC<{ className?: string }> = ({ className = 'w-7 h-7' }) => (
  <svg viewBox="0 0 32 32" className={className} fill="none">
    <circle cx="16" cy="16" r="11" fill="#e2e8f0" stroke="#475569" strokeWidth="1.2" />
    <ellipse cx="16" cy="16" rx="5.5" ry="11" stroke="#64748b" strokeWidth="1" />
    <ellipse cx="16" cy="16" rx="11" ry="4.5" stroke="#64748b" strokeWidth="1" />
    <line x1="16" y1="5" x2="16" y2="27" stroke="#64748b" strokeWidth="0.9" />
  </svg>
);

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
  onToggleWireOverlay,
  onSetCameraPreset,
  onSelectObjectById,
  onDropToFloor,
  onDuplicateSelected,
  onDeleteSelected,
  onUpdateTransformNumeric,
  onResetTransform,
  onSnapshotTo2D,
  onExportModel,
}) => {
  const isDark = theme === 'dark';
  const ribbonRef = useRef<HTMLDivElement | null>(null);
  const popoverRef = useRef<HTMLDivElement | null>(null);
  const [popoverPos, setPopoverPos] = useState<{ top: number; left: number }>({ top: 112, left: 16 });
  const [pendingModifierType, setPendingModifierType] = useState<ModifierType>('subdivision');

  const selectedSummary =
    state.sceneObjects.find((obj) => obj.id === state.selectedObjectId) || null;
  const isFaceMode = state.selectionLevel === 'face';
  const hasFaceSelection = Boolean(state.selectedFaceLabel && state.selectedFaceCount && state.selectedFaceCount > 0);
  const activeMatCfg =
    (hasFaceSelection && state.selectedFaceMaterialConfig) ||
    selectedSummary?.materialConfig ||
    DEFAULT_MATERIAL_CONFIG;

  const togglePopover = (
    id: Exclude<Ribbon3DPopoverId, null>,
    anchorEl?: HTMLElement | null
  ) => {
    if (activePopover === id) {
      onChangePopover(null);
      return;
    }
    if (anchorEl) {
      const rect = anchorEl.getBoundingClientRect();
      const maxWidth = id === 'modifiers' ? 520 : id === 'materials' ? 420 : 320;
      setPopoverPos({
        top: rect.bottom + 4,
        left: Math.max(8, Math.min(rect.left, window.innerWidth - maxWidth - 12)),
      });
    } else if (ribbonRef.current) {
      const rect = ribbonRef.current.getBoundingClientRect();
      setPopoverPos({ top: rect.bottom + 4, left: 24 });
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
    ? 'bg-[#3d4149] border-[#565b66] text-zinc-100'
    : 'bg-[#eaecf0] border-[#c4c8d0] text-zinc-900';

  const groupDivider = isDark ? 'bg-[#575c67]' : 'bg-[#c5c9d1]';
  const groupFooterText = isDark ? 'text-zinc-300' : 'text-zinc-600';

  const miniBtnClass = (active = false) =>
    `px-1.5 h-[20px] rounded-xs text-[10.5px] flex items-center gap-1 transition cursor-pointer whitespace-nowrap shrink-0 ${
      active
        ? 'bg-[#0078d7] text-white font-semibold'
        : isDark
        ? 'text-zinc-100 hover:bg-[#525763]'
        : 'text-zinc-800 hover:bg-[#d7dce4]'
    }`;

  const largeBtnClass = (active = false) =>
    `px-2 py-1 rounded-xs flex flex-col items-center justify-center gap-0.5 transition cursor-pointer shrink-0 ${
      active
        ? 'bg-[#0078d7]/25 ring-1 ring-[#38bdf8]'
        : isDark
        ? 'hover:bg-[#505561]'
        : 'hover:bg-[#d8dde6]'
    }`;

  const popoverSurface = isDark
    ? 'bg-[#2a2e36] border-[#4b515e] text-zinc-100'
    : 'bg-white border-zinc-300 text-zinc-900';

  const inputSurface = isDark
    ? 'bg-[#1f232a] border-[#454b57] text-zinc-100'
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

  return (
    <div
      ref={ribbonRef}
      className={`relative px-2 py-1 flex items-stretch gap-2 overflow-x-auto border-t select-none ${ribbonBg}`}
      style={{ fontFamily: 'Segoe UI, Tahoma, sans-serif' }}
    >
      {/* =====================================================================
          GROUP 1: MODELING (Box, Extrude, Quick Primitives)
         ===================================================================== */}
      <div className="flex flex-col justify-between shrink-0">
        <div className="flex items-center gap-1 h-[62px]">
          {/* Large Split Button: Box + Primitives Dropdown */}
          <div className="flex flex-col items-center">
            <button
              type="button"
              onClick={() => onAddPrimitive('cube')}
              title="Add 3D Cube / Box"
              className={`${largeBtnClass(false)} min-w-[44px] h-[44px]`}
            >
              <Icon3DBoxRibbon className="w-7 h-7" />
            </button>
            <button
              type="button"
              onClick={(e) => togglePopover('primitives', e.currentTarget)}
              title="All 15 Primitives & Composite Assemblies"
              className={`px-1.5 h-[16px] rounded-xs text-[10.5px] flex items-center gap-0.5 cursor-pointer ${
                activePopover === 'primitives'
                  ? 'bg-[#0078d7] text-white'
                  : isDark
                  ? 'hover:bg-[#505561]'
                  : 'hover:bg-[#d8dde6]'
              }`}
            >
              <span>Box</span>
              <ChevronDown className="w-2.5 h-2.5" />
            </button>
          </div>

          {/* Large Split Button: Extrude 2D -> 3D */}
          <div className="flex flex-col items-center">
            <button
              type="button"
              onClick={onExtrudeFrom2D}
              title={
                hasActive2DObject
                  ? 'Extrude Selected 2D Object to 3D'
                  : 'Select a 2D shape in your drawing tab first, or click Extrude dropdown for 3D profiles'
              }
              className={`${largeBtnClass(hasActive2DObject)} min-w-[46px] h-[44px]`}
            >
              <Icon3DExtrudeRibbon className="w-7 h-7" />
            </button>
            <button
              type="button"
              onClick={(e) => togglePopover('extrude', e.currentTarget)}
              title="Extrude 2D Selection or Add Profiled Solids"
              className={`px-1.5 h-[16px] rounded-xs text-[10.5px] flex items-center gap-0.5 cursor-pointer ${
                activePopover === 'extrude'
                  ? 'bg-[#0078d7] text-white'
                  : isDark
                  ? 'hover:bg-[#505561]'
                  : 'hover:bg-[#d8dde6]'
              }`}
            >
              <span>Extrude</span>
              <ChevronDown className="w-2.5 h-2.5" />
            </button>
          </div>

          {/* 2 Stacked Mini Buttons Right of Extrude */}
          <div className="flex flex-col justify-center gap-1 pl-0.5">
            <button
              type="button"
              onClick={() => onAddPrimitive('sphere')}
              title="Add 3D Sphere"
              className={miniBtnClass()}
            >
              <span className="w-2.5 h-2.5 rounded-full bg-gradient-to-br from-sky-300 to-blue-700 inline-block shrink-0" />
              <span>Sphere</span>
            </button>
            <button
              type="button"
              onClick={() => onAddPrimitive('cylinder')}
              title="Add 3D Cylinder"
              className={miniBtnClass()}
            >
              <span className="w-2.5 h-2.5 rounded-xs bg-gradient-to-r from-slate-200 to-slate-500 inline-block shrink-0" />
              <span>Cylinder</span>
            </button>
          </div>
        </div>

        <button
          type="button"
          onClick={(e) => togglePopover('primitives', e.currentTarget)}
          className={`text-[10px] leading-none text-center hover:underline cursor-pointer ${groupFooterText}`}
        >
          Modeling ▾
        </button>
      </div>

      <div className={`w-px my-1 shrink-0 ${groupDivider}`} />

      {/* =====================================================================
          GROUP 2: MESH (Smooth Object + Mesh Modifiers)
         ===================================================================== */}
      <div className="flex flex-col justify-between shrink-0">
        <div className="flex items-center gap-1 h-[62px]">
          <button
            type="button"
            onClick={() => onAddModifier('subdivision')}
            title="Smooth Object (Add Subdivision Modifier)"
            className={`${largeBtnClass(false)} w-[52px] h-[60px]`}
          >
            <Icon3DSmoothMeshRibbon className="w-7 h-7" />
            <span className="text-[10px] leading-tight text-center">Smooth</span>
          </button>

          <div className="flex flex-col justify-between h-[60px]">
            <button
              type="button"
              onClick={() => onAddModifier('wireframe')}
              title="Add Wireframe Lattice Cage Modifier"
              className={miniBtnClass()}
            >
              <span className="w-2.5 h-2.5 border border-sky-400 inline-block shrink-0" />
              <span>Wire Cage</span>
            </button>
            <button
              type="button"
              onClick={() => onAddModifier('displace')}
              title="Add Surface Displace Modifier"
              className={miniBtnClass()}
            >
              <span className="w-2.5 h-2.5 rounded-full border border-emerald-400 inline-block shrink-0" />
              <span>Displace</span>
            </button>
            <button
              type="button"
              onClick={onToggleWireOverlay}
              title="Toggle Viewport Wireframe Shading"
              className={miniBtnClass(state.wireOverlay)}
            >
              <span className="w-2.5 h-2.5 border border-dashed border-current inline-block shrink-0" />
              <span>Wire View</span>
            </button>
          </div>
        </div>
        <div className={`text-[10px] leading-none text-center ${groupFooterText}`}>Mesh</div>
      </div>

      <div className={`w-px my-1 shrink-0 ${groupDivider}`} />

      {/* =====================================================================
          GROUP 3: MODIFIERS (AutoCAD Solid Editing 3x3 Grid + Stack Popover)
         ===================================================================== */}
      <div className="flex flex-col justify-between shrink-0">
        <div className="grid grid-cols-3 gap-x-1 gap-y-0.5 h-[62px] content-center">
          <button type="button" onClick={() => onAddModifier('subdivision')} className={miniBtnClass()} title="Subdivide & Smooth">
            <Plus className="w-3 h-3 text-sky-400" />
            <span>Subdiv</span>
          </button>
          <button type="button" onClick={() => onAddModifier('mirror')} className={miniBtnClass()} title="Mirror Across Axis">
            <Plus className="w-3 h-3 text-sky-400" />
            <span>Mirror</span>
          </button>
          <button type="button" onClick={() => onAddModifier('bend')} className={miniBtnClass()} title="Bend Deformation">
            <Plus className="w-3 h-3 text-sky-400" />
            <span>Bend</span>
          </button>

          <button type="button" onClick={() => onAddModifier('bevel')} className={miniBtnClass()} title="Bevel / Chamfer Edges">
            <Plus className="w-3 h-3 text-amber-400" />
            <span>Bevel</span>
          </button>
          <button type="button" onClick={() => onAddModifier('array')} className={miniBtnClass()} title="Linear / Radial Array">
            <Plus className="w-3 h-3 text-amber-400" />
            <span>Array</span>
          </button>
          <button type="button" onClick={() => onAddModifier('taper')} className={miniBtnClass()} title="Taper Cross-Section">
            <Plus className="w-3 h-3 text-amber-400" />
            <span>Taper</span>
          </button>

          <button type="button" onClick={() => onAddModifier('solidify')} className={miniBtnClass()} title="Add Shell Thickness">
            <Plus className="w-3 h-3 text-emerald-400" />
            <span>Solidify</span>
          </button>
          <button type="button" onClick={() => onAddModifier('twist')} className={miniBtnClass()} title="Helical Twist">
            <Plus className="w-3 h-3 text-emerald-400" />
            <span>Twist</span>
          </button>
          <button
            type="button"
            onClick={onApplyAllModifiers}
            disabled={!selectedSummary || selectedSummary.modifiers.length === 0}
            title="Bake Active Modifiers Into Base Mesh"
            className={`${miniBtnClass(false)} disabled:opacity-40`}
          >
            <Check className="w-3 h-3 text-emerald-400" />
            <span>Bake ({selectedSummary?.modifiers.length || 0})</span>
          </button>
        </div>

        <button
          type="button"
          onClick={(e) => togglePopover('modifiers', e.currentTarget)}
          title="Open Selected Object Modifier Stack & Sliders"
          className={`text-[10px] leading-none text-center hover:underline cursor-pointer ${
            activePopover === 'modifiers' ? 'text-sky-400 font-semibold' : groupFooterText
          }`}
        >
          Modifiers {selectedSummary?.modifiers.length ? `(${selectedSummary.modifiers.length})` : ''} ▾
        </button>
      </div>

      <div className={`w-px my-1 shrink-0 ${groupDivider}`} />

      {/* =====================================================================
          GROUP 4: DRAW 3D (AutoCAD Draw 3x3 Shapes & Assemblies Grid)
         ===================================================================== */}
      <div className="flex flex-col justify-between shrink-0">
        <div className="grid grid-cols-3 gap-x-1 gap-y-0.5 h-[62px] content-center">
          <button type="button" onClick={() => onAddPrimitive('cone')} className={miniBtnClass()} title="Add Cone">
            <span>Cone</span>
          </button>
          <button type="button" onClick={() => onAddPrimitive('capsule')} className={miniBtnClass()} title="Add Capsule">
            <span>Capsule</span>
          </button>
          <button type="button" onClick={() => onAddPrimitive('arch_column')} className={miniBtnClass()} title="Add Architectural Column Assembly">
            <span>Column</span>
          </button>

          <button type="button" onClick={() => onAddPrimitive('torus')} className={miniBtnClass()} title="Add Torus">
            <span>Torus</span>
          </button>
          <button type="button" onClick={() => onAddPrimitive('plane')} className={miniBtnClass()} title="Add Plane">
            <span>Plane</span>
          </button>
          <button type="button" onClick={() => onAddPrimitive('studio_lamp')} className={miniBtnClass()} title="Add Studio Lamp Assembly">
            <span>Lamp</span>
          </button>

          <button type="button" onClick={() => onAddPrimitive('torus_knot')} className={miniBtnClass()} title="Add Torus Knot">
            <span>Knot</span>
          </button>
          <button type="button" onClick={() => onAddPrimitive('icosahedron')} className={miniBtnClass()} title="Add Geodesic">
            <span>Geodesic</span>
          </button>
          <button type="button" onClick={() => onAddPrimitive('gear_assembly')} className={miniBtnClass()} title="Add Gear Assembly">
            <span>Gear</span>
          </button>
        </div>

        <button
          type="button"
          onClick={(e) => togglePopover('primitives', e.currentTarget)}
          className={`text-[10px] leading-none text-center hover:underline cursor-pointer ${groupFooterText}`}
        >
          Draw 3D ▾
        </button>
      </div>

      <div className={`w-px my-1 shrink-0 ${groupDivider}`} />

      {/* =====================================================================
          GROUP 5: MODIFY (3D Gizmos, Snap, Floor, Duplicate, Delete, XYZ)
         ===================================================================== */}
      <div className="flex flex-col justify-between shrink-0">
        <div className="grid grid-cols-5 gap-1 h-[62px] content-center">
          <button
            type="button"
            onClick={() => onSetGizmoMode('select')}
            title="Select Tool (Q)"
            className={miniBtnClass(state.gizmoMode === 'select')}
          >
            <MousePointer className="w-3 h-3" />
            <span>Select</span>
          </button>
          <button
            type="button"
            onClick={() => onSetGizmoMode('translate')}
            title="3D Move Gizmo (G)"
            className={miniBtnClass(state.gizmoMode === 'translate')}
          >
            <Move className="w-3 h-3" />
            <span>Move</span>
          </button>
          <button
            type="button"
            onClick={() => onSetGizmoMode('rotate')}
            title="3D Rotate Gizmo (R)"
            className={miniBtnClass(state.gizmoMode === 'rotate')}
          >
            <RotateCw className="w-3 h-3" />
            <span>Rotate</span>
          </button>
          <button
            type="button"
            onClick={() => onSetGizmoMode('scale')}
            title="3D Scale Gizmo (S)"
            className={miniBtnClass(state.gizmoMode === 'scale')}
          >
            <Scale className="w-3 h-3" />
            <span>Scale</span>
          </button>
          <button
            type="button"
            onClick={onDropToFloor}
            disabled={!selectedSummary}
            title="Snap Object Bottom Flush to Floor"
            className={`${miniBtnClass()} disabled:opacity-40`}
          >
            <span>Floor</span>
          </button>

          <button
            type="button"
            onClick={onToggleTransformSpace}
            title="Toggle World / Local Space"
            className={miniBtnClass()}
          >
            <span>{state.transformSpace === 'world' ? 'World' : 'Local'}</span>
          </button>
          <button
            type="button"
            onClick={onToggleSnap}
            title="Toggle Grid Snap (0.25u / 15°)"
            className={miniBtnClass(state.snapEnabled)}
          >
            <Magnet className="w-3 h-3" />
            <span>Snap</span>
          </button>
          <button
            type="button"
            onClick={onDuplicateSelected}
            disabled={!selectedSummary}
            title="Duplicate Selected Object"
            className={`${miniBtnClass()} disabled:opacity-40`}
          >
            <Copy className="w-3 h-3" />
            <span>Clone</span>
          </button>
          <button
            type="button"
            onClick={onDeleteSelected}
            disabled={!selectedSummary}
            title="Delete Selected Object (Del)"
            className={`${miniBtnClass()} text-red-400 disabled:opacity-40`}
          >
            <Trash2 className="w-3 h-3" />
            <span>Del</span>
          </button>
          <button
            type="button"
            onClick={(e) => togglePopover('coords', e.currentTarget)}
            title="Exact X / Y / Z Position, Rotation & Scale"
            className={miniBtnClass(activePopover === 'coords')}
          >
            <span>XYZ ▾</span>
          </button>
        </div>

        <button
          type="button"
          onClick={(e) => togglePopover('coords', e.currentTarget)}
          className={`text-[10px] leading-none text-center hover:underline cursor-pointer ${groupFooterText}`}
        >
          Modify ▾
        </button>
      </div>

      <div className={`w-px my-1 shrink-0 ${groupDivider}`} />

      {/* =====================================================================
          GROUP 6: MATERIALS (Active Swatch + 3x3 Presets + Full PBR Popover)
         ===================================================================== */}
      <div className="flex flex-col justify-between shrink-0">
        <div className="flex items-center gap-1.5 h-[62px]">
          <button
            type="button"
            onClick={(e) => togglePopover('materials', e.currentTarget)}
            title="Open Full PBR Material & Texture Editor"
            className={`${largeBtnClass(activePopover === 'materials')} min-w-[50px] h-[60px]`}
          >
            <span
              className="w-6 h-6 rounded-full border border-black/30 shadow-inner shrink-0"
              style={{
                background: activeMatCfg.customTextureUrl
                  ? `center / cover no-repeat url("${activeMatCfg.customTextureUrl}")`
                  : MATERIAL_PRESETS[activeMatCfg.presetId]?.swatchCss || activeMatCfg.color,
              }}
            />
            <span className="text-[10px] leading-tight">Editor ▾</span>
          </button>

          <div className="grid grid-cols-3 gap-1 content-center">
            {quickPresetGrid.map((pid) => {
              const preset = MATERIAL_PRESETS[pid];
              const isActive = selectedSummary?.materialConfig.presetId === pid;
              return (
                <button
                  key={pid}
                  type="button"
                  onClick={() => onApplyMaterialPreset(pid)}
                  title={`Apply ${preset.label}`}
                  className={miniBtnClass(isActive)}
                >
                  <span
                    className="w-2.5 h-2.5 rounded-full border border-black/25 shrink-0"
                    style={{ background: preset.swatchCss }}
                  />
                  <span className="max-w-[54px] truncate">{preset.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        <button
          type="button"
          onClick={(e) => togglePopover('materials', e.currentTarget)}
          className={`text-[10px] leading-none text-center hover:underline cursor-pointer ${groupFooterText}`}
        >
          Materials ▾
        </button>
      </div>

      <div className={`w-px my-1 shrink-0 ${groupDivider}`} />

      {/* =====================================================================
          GROUP 7: SCENE, CAMERA & EXPORT
         ===================================================================== */}
      <div className="flex flex-col justify-between shrink-0">
        <div className="flex flex-col justify-center gap-1 h-[62px]">
          {/* Row A: Scene Object Selector + Camera Views */}
          <div className="flex items-center gap-1">
            <Layers className="w-3.5 h-3.5 text-sky-400 shrink-0" />
            <select
              value={state.selectedObjectId || ''}
              onChange={(e) => onSelectObjectById(e.target.value)}
              title="Active 3D Scene Object"
              className={`h-[22px] px-1.5 rounded-xs border text-[11px] max-w-[125px] outline-none ${inputSurface}`}
            >
              <option value="">None ({state.sceneObjects.length})</option>
              {state.sceneObjects.map((obj) => (
                <option key={obj.id} value={obj.id}>
                  {obj.name}
                </option>
              ))}
            </select>

            {(
              [
                { id: 'persp', label: 'Persp' },
                { id: 'front', label: 'Front' },
                { id: 'top', label: 'Top' },
                { id: 'right', label: 'Side' },
              ] as const
            ).map((cam) => (
              <button
                key={cam.id}
                type="button"
                onClick={() => onSetCameraPreset(cam.id)}
                className={miniBtnClass()}
                title={`Switch Camera to ${cam.label} View`}
              >
                <span>{cam.label}</span>
              </button>
            ))}

            <button
              type="button"
              onClick={() => onSetCameraPreset('focus')}
              className={miniBtnClass()}
              title="Fit Camera to Selected Object"
            >
              <Focus className="w-3 h-3" />
              <span>Fit</span>
            </button>
          </div>

          {/* Row B: Triangle Count + Send to 2D + Exports */}
          <div className="flex items-center gap-1">
            <span className="text-[10px] opacity-75 tabular-nums min-w-[66px]">
              {selectedSummary ? `${selectedSummary.triangleCount.toLocaleString()} tris` : '0 tris'}
            </span>

            <button
              type="button"
              onClick={onSnapshotTo2D}
              title="Render 3D Viewport as an Image on Your Active 2D Page"
              className="px-2 h-[22px] rounded-xs bg-[#0078d7] hover:bg-[#0063b1] text-white text-[11px] font-semibold flex items-center gap-1 cursor-pointer whitespace-nowrap"
            >
              <Camera className="w-3 h-3" />
              <span>Send to 2D</span>
            </button>

            <button
              type="button"
              onClick={() => onExportModel('obj')}
              title="Export Wavefront .OBJ"
              className={miniBtnClass()}
            >
              <Download className="w-3 h-3" />
              <span>.OBJ</span>
            </button>

            <button
              type="button"
              onClick={() => onExportModel('stl')}
              title="Export 3D Print .STL"
              className={miniBtnClass()}
            >
              <span>.STL</span>
            </button>

            <button
              type="button"
              onClick={() => onExportModel('png')}
              title="Download High-Res Render PNG"
              className={miniBtnClass()}
            >
              <span>.PNG</span>
            </button>
          </div>
        </div>

        <div className={`text-[10px] leading-none text-center ${groupFooterText}`}>
          View &amp; Export
        </div>
      </div>

      {/* =====================================================================
          ANCHORED RIBBON POPOVERS (Open from Top Panel; Zero Viewport Floating)
         ===================================================================== */}
      {activePopover && (
        <div
          ref={popoverRef}
          style={{ top: popoverPos.top, left: popoverPos.left }}
          className={`fixed z-[999] rounded border shadow-2xl p-3 text-xs ${popoverSurface}`}
        >
          {/* 1. Primitives & Composite Assemblies Popover */}
          {activePopover === 'primitives' && (
            <div className="w-[320px] space-y-2.5">
              <div className="flex items-center justify-between border-b border-current/15 pb-1.5">
                <span className="font-semibold flex items-center gap-1.5">
                  <Plus className="w-3.5 h-3.5 text-sky-400" />
                  <span>3D Primitives &amp; Assemblies</span>
                </span>
                <button
                  type="button"
                  onClick={() => {
                    onExtrudeFrom2D();
                    onChangePopover(null);
                  }}
                  className="px-2 py-0.5 rounded bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-medium cursor-pointer"
                >
                  Extrude 2D
                </button>
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {PRIMITIVE_CATALOG.map((item) => (
                  <button
                    key={item.kind}
                    type="button"
                    onClick={() => {
                      onAddPrimitive(item.kind);
                      onChangePopover(null);
                    }}
                    className={`px-2 py-1.5 rounded border text-[11px] text-left truncate cursor-pointer transition ${inputSurface} ${
                      isDark ? 'hover:border-sky-400' : 'hover:border-[#0078d7]'
                    }`}
                  >
                    + {item.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* 2. Extrude & Profiled Solids Popover */}
          {activePopover === 'extrude' && (
            <div className="w-[240px] space-y-1.5">
              <button
                type="button"
                onClick={() => {
                  onExtrudeFrom2D();
                  onChangePopover(null);
                }}
                className="w-full px-2.5 py-2 rounded bg-[#0078d7] hover:bg-[#0063b1] text-white font-semibold text-left cursor-pointer"
              >
                Extrude Selected 2D Shape → 3D
              </button>
              <div className="h-px bg-current/15 my-1" />
              {(
                [
                  { kind: 'star_extrude', label: 'Add Extruded Star' },
                  { kind: 'lathe_vase', label: 'Add Lathe Vase (Revolve)' },
                  { kind: 'prism', label: 'Add Hexagonal Prism' },
                ] as const
              ).map((p) => (
                <button
                  key={p.kind}
                  type="button"
                  onClick={() => {
                    onAddPrimitive(p.kind);
                    onChangePopover(null);
                  }}
                  className={`w-full px-2.5 py-1.5 rounded border text-left cursor-pointer ${inputSurface} ${
                    isDark ? 'hover:border-sky-400' : 'hover:border-[#0078d7]'
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>
          )}

          {/* 3. Modifiers Stack Popover */}
          {activePopover === 'modifiers' && (
            <div className="w-[510px] max-w-[92vw] space-y-2.5">
              <div className="flex items-center justify-between gap-2 border-b border-current/15 pb-2">
                <div className="flex items-center gap-1.5 font-semibold">
                  <Sliders className="w-3.5 h-3.5 text-sky-400" />
                  <span>Modifier Stack</span>
                  {selectedSummary && (
                    <span className="opacity-70 font-normal">· {selectedSummary.name}</span>
                  )}
                </div>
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

              <div className="flex items-center gap-1.5">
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
                  className="px-2.5 py-1 rounded bg-[#0078d7] hover:bg-[#0063b1] disabled:opacity-40 text-white font-semibold cursor-pointer"
                >
                  + Add
                </button>
              </div>

              {!selectedSummary ? (
                <div className="text-[11px] opacity-70 py-3 text-center">
                  Select any 3D object in the viewport to inspect or add modifiers.
                </div>
              ) : selectedSummary.modifiers.length === 0 ? (
                <div className="text-[11px] opacity-70 py-3 text-center">
                  No modifiers attached yet. Click + Add above or pick a modifier button on the ribbon.
                </div>
              ) : (
                <div className="space-y-1.5 max-h-[260px] overflow-y-auto pr-0.5 tabular-nums">
                  {selectedSummary.modifiers.map((mod, idx) => {
                    const meta = MODIFIER_CATALOG.find((c) => c.type === mod.type);
                    return (
                      <div
                        key={mod.id}
                        className={`rounded border px-2.5 py-2 flex flex-wrap items-center justify-between gap-2 ${inputSurface}`}
                      >
                        <div className="flex items-center gap-2 min-w-[110px]">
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
                                onChange={(e) => onUpdateModifier(mod.id, { axis: e.target.value as 'x' | 'y' | 'z' })}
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
                                onChange={(e) => onUpdateModifier(mod.id, { arrayMode: e.target.value as 'linear' | 'radial' })}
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
                                onChange={(e) => onUpdateModifier(mod.id, { axis: e.target.value as 'x' | 'y' | 'z' })}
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

          {/* 4. Exact Transform Coordinates (X / Y / Z) Popover */}
          {activePopover === 'coords' && (
            <div className="w-[300px] space-y-2.5 tabular-nums">
              <div className="flex items-center justify-between border-b border-current/15 pb-1.5">
                <span className="font-semibold">Transform Coordinates</span>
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
              {selectedSummary ? (
                <div className="space-y-2 text-[11px]">
                  {(
                    [
                      { label: 'Position', kind: 'pos', vals: selectedSummary.position, step: 0.1 },
                      { label: 'Rotate °', kind: 'rot', vals: selectedSummary.rotationDeg, step: 5 },
                      { label: 'Scale', kind: 'scale', vals: selectedSummary.scale, step: 0.1 },
                    ] as const
                  ).map((row) => (
                    <div
                      key={row.kind}
                      className="grid grid-cols-[54px_1fr_1fr_1fr] items-center gap-1.5"
                    >
                      <span className="opacity-75">{row.label}</span>
                      {(['X', 'Y', 'Z'] as const).map((axis, idx) => (
                        <label key={axis} className="flex items-center gap-1">
                          <span
                            className={`text-[10px] font-bold ${
                              idx === 0
                                ? 'text-red-400'
                                : idx === 1
                                ? 'text-emerald-400'
                                : 'text-sky-400'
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

          {/* 5. Full PBR Material & Procedural Texture Editor Popover */}
          {activePopover === 'materials' && (
            <div className="w-[410px] max-w-[92vw] space-y-2.5 tabular-nums">
              <div className="flex items-center justify-between border-b border-current/15 pb-1.5">
                <span className="font-semibold flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                  <span>PBR Material &amp; Surface Editor</span>
                </span>
                {selectedSummary && (
                  <span className="text-[11px] opacity-70 truncate max-w-[160px]">
                    {selectedSummary.name}
                    {hasFaceSelection ? ` · ${state.selectedFaceLabel}` : ''}
                  </span>
                )}
              </div>

              {/* Target Scope Toggle: Whole Object vs Single Face */}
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

              {/* Custom Materials (from 3D Tray docker) */}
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
                  <div className="grid grid-cols-4 gap-1.5 max-h-[116px] overflow-y-auto pr-0.5">
                    {customMaterials.map((item) => {
                      const active = activeMatCfg.customTrayId === item.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => onApplyCustomMaterial?.(item)}
                          title={`Apply "${item.name}" to selected 3D object`}
                          className={`p-1 rounded border text-[9.5px] flex flex-col items-center gap-0.5 cursor-pointer transition ${
                            active
                              ? 'border-[#0078d7] ring-1 ring-[#0078d7] bg-[#0078d7]/15 font-semibold'
                              : inputSurface
                          }`}
                        >
                          <span
                            className="w-full h-8 rounded-2xs border border-black/15 flex items-center justify-center overflow-hidden bg-white"
                          >
                            <img
                              src={item.dataUrl}
                              alt={item.name}
                              className="max-w-full max-h-full object-contain"
                            />
                          </span>
                          <span className="truncate w-full text-center">{item.name}</span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {selectedSummary ? (
                <div className="grid grid-cols-2 gap-x-4 gap-y-2 pt-1 border-t border-current/15 text-[11px]">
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
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.02}
                      value={activeMatCfg.metalness}
                      onChange={(e) => onUpdateMaterialConfig({ metalness: Number(e.target.value) })}
                      className="flex-1 accent-[#0078d7]"
                    />
                    <span className="w-8 text-right">{activeMatCfg.metalness.toFixed(2)}</span>
                  </label>

                  <label className="flex items-center justify-between gap-2">
                    <span className="opacity-80 w-16">Roughness</span>
                    <input
                      type="range"
                      min={0.02}
                      max={1}
                      step={0.02}
                      value={activeMatCfg.roughness}
                      onChange={(e) => onUpdateMaterialConfig({ roughness: Number(e.target.value) })}
                      className="flex-1 accent-[#0078d7]"
                    />
                    <span className="w-8 text-right">{activeMatCfg.roughness.toFixed(2)}</span>
                  </label>

                  <label className="flex items-center justify-between gap-2">
                    <span className="opacity-80 w-16">Clearcoat</span>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.05}
                      value={activeMatCfg.clearcoat}
                      onChange={(e) => onUpdateMaterialConfig({ clearcoat: Number(e.target.value) })}
                      className="flex-1 accent-[#0078d7]"
                    />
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
                            Number(e.target.value) > 0.1
                              ? Math.min(activeMatCfg.opacity, 0.85)
                              : 1,
                        })
                      }
                      className="flex-1 accent-[#0078d7]"
                    />
                    <span className="w-8 text-right">{activeMatCfg.transmission.toFixed(2)}</span>
                  </label>

                  <label className="flex items-center justify-between gap-2">
                    <span className="opacity-80 w-16">Glow</span>
                    <input
                      type="range"
                      min={0}
                      max={3}
                      step={0.1}
                      value={activeMatCfg.emissiveIntensity}
                      onChange={(e) =>
                        onUpdateMaterialConfig({ emissiveIntensity: Number(e.target.value) })
                      }
                      className="flex-1 accent-[#0078d7]"
                    />
                    <span className="w-8 text-right">{activeMatCfg.emissiveIntensity.toFixed(1)}</span>
                  </label>

                  <label className="flex items-center justify-between gap-2">
                    <span className="opacity-80 w-16">Texture</span>
                    <select
                      value={activeMatCfg.pattern}
                      onChange={(e) =>
                        onUpdateMaterialConfig({ pattern: e.target.value as TexturePatternId })
                      }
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

                  <div className="col-span-2 flex items-center justify-between pt-0.5">
                    <div className="flex items-center gap-3">
                      <label className="flex items-center gap-1 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={activeMatCfg.flatShading}
                          onChange={(e) => onUpdateMaterialConfig({ flatShading: e.target.checked })}
                          className="accent-[#0078d7]"
                        />
                        <span>Flat Facets</span>
                      </label>
                      <label className="flex items-center gap-1 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={activeMatCfg.doubleSided}
                          onChange={(e) => onUpdateMaterialConfig({ doubleSided: e.target.checked })}
                          className="accent-[#0078d7]"
                        />
                        <span>Double-Sided</span>
                      </label>
                    </div>
                    {(activeMatCfg.pattern !== 'none' || Boolean(activeMatCfg.customTextureUrl)) && (
                      <label className="flex items-center gap-1.5">
                        <span className="opacity-75">Tile</span>
                        <input
                          type="range"
                          min={1}
                          max={8}
                          step={1}
                          value={activeMatCfg.patternScale}
                          onChange={(e) =>
                            onUpdateMaterialConfig({ patternScale: Number(e.target.value) })
                          }
                          className="w-16 accent-[#0078d7]"
                        />
                        <span>{activeMatCfg.patternScale}x</span>
                      </label>
                    )}
                  </div>
                </div>
              ) : (
                <div className="text-[11px] opacity-70 py-2 text-center">
                  Select any 3D object to customize its PBR surface properties.
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
