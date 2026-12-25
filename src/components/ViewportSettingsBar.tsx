import React, { useEffect, useRef, useState } from 'react';
import {
  Box,
  Check,
  ChevronDown,
  Eye,
  Focus,
  Globe,
  Grid,
  Home,
  Magnet,
  Minus,
  MousePointer,
  Move,
  RotateCw,
  Scale,
  SlidersHorizontal,
  Square,
} from 'lucide-react';
import {
  Camera3DPreset,
  ProjectionMode,
  SelectionLevel,
  TransformGizmoMode,
  ViewportShadingMode,
} from '../types/three3d';

export type ActiveViewLabel =
  | Camera3DPreset
  | 'custom';

interface ViewportSettingsBarProps {
  isDark: boolean;
  activeView: ActiveViewLabel;
  projection: ProjectionMode;
  shadingMode: ViewportShadingMode;
  showGrid: boolean;
  showAxes: boolean;
  hasSelection: boolean;
  gizmoMode: TransformGizmoMode;
  transformSpace: 'world' | 'local';
  snapEnabled: boolean;
  selectionLevel?: SelectionLevel;
  onSelectView: (preset: Camera3DPreset) => void;
  onChangeProjection: (mode: ProjectionMode) => void;
  onChangeShadingMode: (mode: ViewportShadingMode) => void;
  onToggleGrid: () => void;
  onToggleAxes: () => void;
  onChangeGizmoMode: (mode: TransformGizmoMode) => void;
  onChangeSelectionLevel?: (level: SelectionLevel) => void;
  onToggleTransformSpace: () => void;
  onToggleSnap: () => void;
}

type OpenMenuId = 'settings' | 'view' | 'shading' | null;

const VIEW_LABELS: Record<ActiveViewLabel, string> = {
  persp: 'Perspective',
  front: 'Front',
  back: 'Back',
  left: 'Left',
  right: 'Right',
  top: 'Top',
  bottom: 'Bottom',
  se_iso: 'SE Isometric',
  sw_iso: 'SW Isometric',
  ne_iso: 'NE Isometric',
  nw_iso: 'NW Isometric',
  iso: 'SE Isometric',
  focus: 'Focused',
  custom: 'Custom',
};

const ORTHO_VIEWS: { id: Camera3DPreset; label: string; hint: string }[] = [
  { id: 'top', label: 'Top', hint: 'Num 7' },
  { id: 'bottom', label: 'Bottom', hint: 'Ctrl+7' },
  { id: 'left', label: 'Left', hint: 'Ctrl+3' },
  { id: 'right', label: 'Right', hint: 'Num 3' },
  { id: 'front', label: 'Front', hint: 'Num 1' },
  { id: 'back', label: 'Back', hint: 'Ctrl+1' },
];

const ISO_VIEWS: { id: Camera3DPreset; label: string; hint?: string }[] = [
  { id: 'sw_iso', label: 'SW Isometric' },
  { id: 'se_iso', label: 'SE Isometric', hint: 'H' },
  { id: 'ne_iso', label: 'NE Isometric' },
  { id: 'nw_iso', label: 'NW Isometric' },
  { id: 'persp', label: 'Perspective (3/4)' },
];

const SHADING_LABELS: Record<ViewportShadingMode, string> = {
  shaded: 'Shaded',
  wireframe: 'Wireframe',
  xray: 'X-Ray',
};

export const ViewportSettingsBar: React.FC<ViewportSettingsBarProps> = ({
  isDark,
  activeView,
  projection,
  shadingMode,
  showGrid,
  showAxes,
  hasSelection,
  onSelectView,
  onChangeProjection,
  onChangeShadingMode,
  onToggleGrid,
  onToggleAxes,
  gizmoMode,
  transformSpace,
  snapEnabled,
  selectionLevel = 'object',
  onChangeGizmoMode,
  onChangeSelectionLevel,
  onToggleTransformSpace,
  onToggleSnap,
}) => {
  const [openMenu, setOpenMenu] = useState<OpenMenuId>(null);
  const rootRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!openMenu) return;
    const onMouseDown = (e: MouseEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) {
        setOpenMenu(null);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpenMenu(null);
      }
    };
    document.addEventListener('mousedown', onMouseDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [openMenu]);

  const barBg = isDark
    ? 'bg-[#222731]/95 border-[#414a5b] text-zinc-100'
    : 'bg-[#f4f6fa]/95 border-[#bac5d6] text-slate-900';

  const menuBg = isDark
    ? 'bg-[#242933] border-[#444d5e] text-zinc-100'
    : 'bg-white border-[#c3cedd] text-slate-900';

  const dividerColor = isDark ? 'bg-[#3d4555]' : 'bg-[#cbd4e1]';

  const btnBase = (active = false) =>
    `h-[24px] px-2 flex items-center gap-1 text-[11px] font-medium transition cursor-pointer whitespace-nowrap select-none ${
      active
        ? isDark
          ? 'bg-[#0078d7] text-white'
          : 'bg-[#0078d7] text-white'
        : isDark
        ? 'hover:bg-[#323947] text-zinc-100'
        : 'hover:bg-[#e1e7f0] text-slate-800'
    }`;

  const menuItemClass = (active = false) =>
    `w-full px-2.5 py-1.5 flex items-center justify-between gap-3 text-[11px] rounded-xs transition cursor-pointer text-left ${
      active
        ? isDark
          ? 'bg-[#0078d7]/30 text-sky-200 font-semibold'
          : 'bg-[#0078d7]/12 text-[#005a9e] font-semibold'
        : isDark
        ? 'hover:bg-[#323947] text-zinc-100'
        : 'hover:bg-[#eaf0f8] text-slate-800'
    }`;

  const sectionLabel = isDark
    ? 'text-[9.5px] font-semibold uppercase tracking-wider text-zinc-400 px-2.5 pt-1.5 pb-0.5'
    : 'text-[9.5px] font-semibold uppercase tracking-wider text-slate-500 px-2.5 pt-1.5 pb-0.5';

  const toggleMenu = (id: Exclude<OpenMenuId, null>) => {
    setOpenMenu((prev) => (prev === id ? null : id));
  };

  return (
    <div
      ref={rootRef}
      className="absolute top-2.5 left-2.5 z-30 flex items-center pointer-events-auto"
      style={{ fontFamily: 'Segoe UI, Tahoma, sans-serif' }}
      onPointerDown={(e) => e.stopPropagation()}
      onPointerUp={(e) => e.stopPropagation()}
    >
      {/* Compact CAD-style Top-Left Viewport Control Bar */}
      <div
        className={`flex items-center rounded-sm border shadow-md overflow-hidden ${barBg}`}
      >
        {/* [ - ] Viewport Settings Menu */}
        <div className="relative">
          <button
            type="button"
            onClick={() => toggleMenu('settings')}
            title="Viewport Settings"
            className={btnBase(openMenu === 'settings')}
          >
            {openMenu === 'settings' ? (
              <Minus className="w-3 h-3" />
            ) : (
              <SlidersHorizontal className="w-3 h-3" />
            )}
          </button>
        </div>

        <div className={`w-px h-4 ${dividerColor}`} />

        {/* [ View Preset ▾ ] */}
        <button
          type="button"
          onClick={() => toggleMenu('view')}
          title="Change Viewport Camera Angle"
          className={btnBase(openMenu === 'view')}
        >
          <Box className="w-3 h-3 text-sky-400 shrink-0" />
          <span>{VIEW_LABELS[activeView]}</span>
          <ChevronDown className="w-3 h-3 opacity-75 shrink-0" />
        </button>

        <div className={`w-px h-4 ${dividerColor}`} />

        {/* [ Perspective / Orthographic ] Direct Toggle */}
        <button
          type="button"
          onClick={() =>
            onChangeProjection(
              projection === 'perspective' ? 'orthographic' : 'perspective'
            )
          }
          title="Toggle Perspective / Orthographic Projection (Num 5)"
          className={btnBase(projection === 'orthographic')}
        >
          <span>{projection === 'perspective' ? 'Persp' : 'Ortho'}</span>
        </button>

        <div className={`w-px h-4 ${dividerColor}`} />

        {/* [ Shaded / Wireframe / X-Ray ▾ ] */}
        <button
          type="button"
          onClick={() => toggleMenu('shading')}
          title="Viewport Visual Style"
          className={btnBase(openMenu === 'shading')}
        >
          <Eye className="w-3 h-3 opacity-80 shrink-0" />
          <span>{SHADING_LABELS[shadingMode]}</span>
          <ChevronDown className="w-3 h-3 opacity-75 shrink-0" />
        </button>

        <div className={`w-px h-4 ${dividerColor}`} />

        {/* Quick Fit Selected */}
        <button
          type="button"
          onClick={() => onSelectView('focus')}
          disabled={!hasSelection}
          title="Fit Selected Object (F)"
          className={`${btnBase(false)} px-1.5 disabled:opacity-40`}
        >
          <Focus className="w-3 h-3" />
        </button>
      </div>

      {/* Dropdown 1: Viewport Settings */}
      {openMenu === 'settings' && (
        <div
          className={`absolute top-[30px] left-0 min-w-[196px] rounded-sm border shadow-xl p-1 z-40 ${menuBg}`}
        >
          <div className={sectionLabel}>Display Helpers</div>
          <button
            type="button"
            onClick={() => onToggleGrid()}
            className={menuItemClass(showGrid)}
          >
            <span className="flex items-center gap-2">
              <Grid className="w-3.5 h-3.5 opacity-80" />
              <span>Show Ground Grid</span>
            </span>
            {showGrid && <Check className="w-3.5 h-3.5 shrink-0" />}
          </button>
          <button
            type="button"
            onClick={() => onToggleAxes()}
            className={menuItemClass(showAxes)}
          >
            <span className="flex items-center gap-2">
              <span className="w-3.5 h-3.5 flex items-center justify-center font-bold text-[10px]">
                <span className="text-red-500">X</span>
                <span className="text-emerald-500">Y</span>
              </span>
              <span>Show World Axes</span>
            </span>
            {showAxes && <Check className="w-3.5 h-3.5 shrink-0" />}
          </button>

          <div className={`h-px my-1 ${dividerColor}`} />
          <div className={sectionLabel}>Projection</div>
          <button
            type="button"
            onClick={() => {
              onChangeProjection('perspective');
              setOpenMenu(null);
            }}
            className={menuItemClass(projection === 'perspective')}
          >
            <span>Perspective</span>
            {projection === 'perspective' && <Check className="w-3.5 h-3.5 shrink-0" />}
          </button>
          <button
            type="button"
            onClick={() => {
              onChangeProjection('orthographic');
              setOpenMenu(null);
            }}
            className={menuItemClass(projection === 'orthographic')}
          >
            <span>Orthographic (Parallel)</span>
            {projection === 'orthographic' && <Check className="w-3.5 h-3.5 shrink-0" />}
          </button>

          <div className={`h-px my-1 ${dividerColor}`} />
          <div className={sectionLabel}>Gizmo Mode</div>
          {(
            [
              { id: 'select', label: 'Select (No Gizmo)', hint: 'Q' },
              { id: 'translate', label: 'Move Gizmo', hint: 'G' },
              { id: 'rotate', label: 'Rotate Gizmo', hint: 'R' },
              { id: 'scale', label: 'Scale Gizmo', hint: 'S' },
            ] as const
          ).map((g) => (
            <button
              key={g.id}
              type="button"
              onClick={() => {
                onChangeGizmoMode(g.id);
                setOpenMenu(null);
              }}
              className={menuItemClass(gizmoMode === g.id)}
            >
              <span>{g.label}</span>
              <span className="flex items-center gap-1.5">
                <span className="text-[10px] opacity-55">{g.hint}</span>
                {gizmoMode === g.id && <Check className="w-3.5 h-3.5 shrink-0" />}
              </span>
            </button>
          ))}

          <div className={`h-px my-1 ${dividerColor}`} />
          <button
            type="button"
            onClick={() => {
              onSelectView('se_iso');
              setOpenMenu(null);
            }}
            className={menuItemClass(false)}
          >
            <span className="flex items-center gap-2">
              <Home className="w-3.5 h-3.5 opacity-80" />
              <span>Reset View (SE Iso)</span>
            </span>
            <span className="text-[10px] opacity-55">H</span>
          </button>
        </div>
      )}

      {/* Dropdown 2: Camera View Presets (6 Standard + 5 Isometric / Perspective + Fit) */}
      {openMenu === 'view' && (
        <div
          className={`absolute top-[30px] left-[28px] min-w-[205px] rounded-sm border shadow-xl p-1 z-40 ${menuBg}`}
        >
          <div className={sectionLabel}>Standard Views</div>
          {ORTHO_VIEWS.map((v) => {
            const isActive = activeView === v.id;
            return (
              <button
                key={v.id}
                type="button"
                onClick={() => {
                  onSelectView(v.id);
                  setOpenMenu(null);
                }}
                className={menuItemClass(isActive)}
              >
                <span className="flex items-center gap-2">
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${
                      isActive ? 'bg-sky-400' : 'bg-current opacity-30'
                    }`}
                  />
                  <span>{v.label}</span>
                </span>
                <span className="text-[10px] opacity-55">{v.hint}</span>
              </button>
            );
          })}

          <div className={`h-px my-1 ${dividerColor}`} />
          <div className={sectionLabel}>Isometric &amp; Perspective</div>
          {ISO_VIEWS.map((v) => {
            const isActive =
              activeView === v.id || (v.id === 'se_iso' && activeView === 'iso');
            return (
              <button
                key={v.id}
                type="button"
                onClick={() => {
                  onSelectView(v.id);
                  setOpenMenu(null);
                }}
                className={menuItemClass(isActive)}
              >
                <span className="flex items-center gap-2">
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${
                      isActive ? 'bg-sky-400' : 'bg-current opacity-30'
                    }`}
                  />
                  <span>{v.label}</span>
                </span>
                {v.hint && <span className="text-[10px] opacity-55">{v.hint}</span>}
              </button>
            );
          })}

          <div className={`h-px my-1 ${dividerColor}`} />
          <button
            type="button"
            disabled={!hasSelection}
            onClick={() => {
              onSelectView('focus');
              setOpenMenu(null);
            }}
            className={`${menuItemClass(false)} disabled:opacity-40`}
          >
            <span className="flex items-center gap-2">
              <Focus className="w-3.5 h-3.5 opacity-80" />
              <span>Fit Selected Object</span>
            </span>
            <span className="text-[10px] opacity-55">F</span>
          </button>
        </div>
      )}

      {/* Dropdown 3: Visual Style */}
      {openMenu === 'shading' && (
        <div
          className={`absolute top-[30px] left-[120px] min-w-[168px] rounded-sm border shadow-xl p-1 z-40 ${menuBg}`}
        >
          <div className={sectionLabel}>Visual Style</div>
          {(
            [
              { id: 'shaded', label: 'Shaded (PBR)' },
              { id: 'wireframe', label: 'Wireframe' },
              { id: 'xray', label: 'X-Ray (Ghost)' },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                onChangeShadingMode(item.id);
                setOpenMenu(null);
              }}
              className={menuItemClass(shadingMode === item.id)}
            >
              <span>{item.label}</span>
              {shadingMode === item.id && <Check className="w-3.5 h-3.5 shrink-0" />}
            </button>
          ))}
        </div>
      )}
      {/* Compact Docked Left-Edge Gizmo Options Panel (Select / Move / Rotate / Scale + Space / Snap) */}
      <div
        className={`absolute top-[34px] left-0 flex flex-col items-center gap-0.5 p-1 rounded-sm border shadow-md ${barBg}`}
        onPointerDown={(e) => e.stopPropagation()}
        onPointerUp={(e) => e.stopPropagation()}
      >
        {/* Object vs Face Selection Mode */}
        {onChangeSelectionLevel && (
          <>
            <button
              type="button"
              onClick={() => onChangeSelectionLevel('object')}
              title="Object Mode (Tab)"
              aria-label="Object Selection Mode"
              className={`w-[28px] h-[26px] rounded-xs flex items-center justify-center transition cursor-pointer ${
                selectionLevel === 'object'
                  ? 'bg-[#0078d7] text-white shadow-inner'
                  : isDark
                  ? 'text-zinc-200 hover:bg-[#323947]'
                  : 'text-slate-700 hover:bg-[#e1e7f0]'
              }`}
            >
              <Box className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onChangeSelectionLevel('face')}
              title="Face Mode — Pick any single face to apply material (Tab)"
              aria-label="Face Selection Mode"
              className={`w-[28px] h-[26px] rounded-xs flex items-center justify-center transition cursor-pointer ${
                selectionLevel === 'face'
                  ? 'bg-sky-500 text-white shadow-inner'
                  : isDark
                  ? 'text-zinc-200 hover:bg-[#323947]'
                  : 'text-slate-700 hover:bg-[#e1e7f0]'
              }`}
            >
              <Square className="w-3.5 h-3.5 fill-current/25" />
            </button>
            <div className={`w-5 h-px my-0.5 ${dividerColor}`} />
          </>
        )}

        {(
          [
            { id: 'select', label: 'Select (Q)', Icon: MousePointer },
            { id: 'translate', label: 'Move Gizmo (G)', Icon: Move },
            { id: 'rotate', label: 'Rotate Gizmo (R)', Icon: RotateCw },
            { id: 'scale', label: 'Scale Gizmo (S)', Icon: Scale },
          ] as const
        ).map(({ id, label, Icon }) => {
          const active = selectionLevel === 'object' && gizmoMode === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => {
                if (selectionLevel === 'face' && onChangeSelectionLevel) {
                  onChangeSelectionLevel('object');
                }
                onChangeGizmoMode(id);
              }}
              title={label}
              aria-label={label}
              className={`w-[28px] h-[28px] rounded-xs flex items-center justify-center transition cursor-pointer ${
                active
                  ? 'bg-[#0078d7] text-white shadow-inner'
                  : isDark
                  ? 'text-zinc-200 hover:bg-[#323947]'
                  : 'text-slate-700 hover:bg-[#e1e7f0]'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
            </button>
          );
        })}

        <div className={`w-5 h-px my-0.5 ${dividerColor}`} />

        <button
          type="button"
          onClick={onToggleTransformSpace}
          title={`Transform Space: ${transformSpace === 'world' ? 'World' : 'Local'} (click to toggle)`}
          aria-label="Toggle World / Local Space"
          className={`w-[28px] h-[24px] rounded-xs flex items-center justify-center transition cursor-pointer ${
            transformSpace === 'local'
              ? 'bg-sky-600/85 text-white'
              : isDark
              ? 'text-zinc-300 hover:bg-[#323947]'
              : 'text-slate-700 hover:bg-[#e1e7f0]'
          }`}
        >
          <Globe className="w-3.5 h-3.5" />
        </button>

        <button
          type="button"
          onClick={onToggleSnap}
          title={`Grid Snap: ${snapEnabled ? 'On' : 'Off'} (0.25u / 15°)`}
          aria-label="Toggle Grid Snap"
          className={`w-[28px] h-[24px] rounded-xs flex items-center justify-center transition cursor-pointer ${
            snapEnabled
              ? 'bg-[#0078d7] text-white'
              : isDark
              ? 'text-zinc-300 hover:bg-[#323947]'
              : 'text-slate-700 hover:bg-[#e1e7f0]'
          }`}
        >
          <Magnet className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
};
