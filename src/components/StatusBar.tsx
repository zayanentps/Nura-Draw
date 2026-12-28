import React, { useEffect, useState } from 'react';
import { Plus, ZoomIn, ZoomOut, Layers } from 'lucide-react';
import { PageConfig, ThemeMode, ZoomPresetMode } from '../types';
import { SceneUnitId } from '../types/three3d';

const UNIT_FACTORS: Record<SceneUnitId, { label: string; factor: number; step: number }> = {
  mm: { label: 'mm', factor: 1000, step: 10 },
  cm: { label: 'cm', factor: 100, step: 1 },
  m: { label: 'm', factor: 1, step: 0.1 },
  in: { label: 'in', factor: 39.37, step: 0.5 },
  ft: { label: 'ft', factor: 3.281, step: 0.25 },
};

const CoordInput: React.FC<{
  axis: 'X' | 'Y' | 'Z';
  colorClass: string;
  value: number | null;
  step: number;
  unitLabel: string;
  isDark: boolean;
  onCommit: (nextMeters: number) => void;
  factor: number;
}> = ({ axis, colorClass, value, step, unitLabel, isDark, onCommit, factor }) => {
  const decimals = step >= 1 ? 1 : 2;
  const disabled = value === null;
  const formatted = value !== null && Number.isFinite(value)
    ? String(Number((value * factor).toFixed(decimals)))
    : '';
  const [focused, setFocused] = useState(false);
  const [draft, setDraft] = useState(formatted);

  useEffect(() => {
    if (!focused) {
      setDraft(formatted);
    }
  }, [formatted, focused]);

  const commitDraft = (raw: string) => {
    const parsed = parseFloat(raw);
    if (Number.isFinite(parsed)) {
      onCommit(parsed / factor);
    } else {
      setDraft(formatted);
    }
  };

  return (
    <label
      title={
        disabled
          ? `Select a 3D object to edit ${axis} coordinate`
          : `Move selected 3D object along ${axis} axis (${unitLabel})`
      }
      className={`flex items-center h-[18px] rounded-xs border overflow-hidden ${
        isDark
          ? 'bg-[#2b2e35] border-[#646870] text-zinc-100'
          : 'bg-white border-[#c3c7cf] text-zinc-900'
      } ${disabled ? 'opacity-50' : ''}`}
    >
      <span className={`px-1 text-[9.5px] font-bold font-mono leading-none ${colorClass}`}>
        {axis}
      </span>
      <input
        type="number"
        step={step}
        disabled={disabled}
        placeholder="—"
        value={focused ? draft : formatted}
        onFocus={() => {
          setFocused(true);
          setDraft(formatted);
        }}
        onChange={(e) => {
          const raw = e.target.value;
          setDraft(raw);
          const parsed = parseFloat(raw);
          if (Number.isFinite(parsed)) {
            onCommit(parsed / factor);
          }
        }}
        onBlur={() => {
          setFocused(false);
          if (draft.trim() !== '') commitDraft(draft);
          else setDraft(formatted);
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            commitDraft(draft);
            e.currentTarget.blur();
          } else if (e.key === 'Escape') {
            setDraft(formatted);
            setFocused(false);
            e.currentTarget.blur();
          }
        }}
        className="w-[56px] px-1 text-[10px] font-mono bg-transparent outline-none tabular-nums text-right disabled:cursor-not-allowed"
      />
    </label>
  );
};

interface StatusBarProps {
  cursorPos: { x: number; y: number };
  selectionLabel: string;
  zoomLevel: number;
  onZoomChange: (zoom: number) => void;
  onZoomMode?: (mode: ZoomPresetMode) => void;
  pages: PageConfig[];
  activePageIndex: number;
  onSelectPage: (index: number) => void;
  onAddPage: () => void;
  theme?: ThemeMode;
  currentFill?: string;
  currentStroke?: string;
  orthoMode?: boolean;
  onToggleOrtho?: () => void;
  is3DMode?: boolean;
  selected3DObjectName?: string | null;
  selected3DPosition?: [number, number, number] | null;
  scene3DUnit?: SceneUnitId;
  onUpdate3DPosition?: (axisIdx: 0 | 1 | 2, val: number) => void;
}

export const StatusBar: React.FC<StatusBarProps> = ({
  cursorPos,
  selectionLabel,
  zoomLevel,
  onZoomChange,
  onZoomMode,
  pages,
  activePageIndex,
  onSelectPage,
  onAddPage,
  theme = 'light',
  currentFill = 'transparent',
  currentStroke = '#000000',
  orthoMode = false,
  onToggleOrtho,
  is3DMode = false,
  selected3DObjectName = null,
  selected3DPosition = null,
  scene3DUnit = 'm',
  onUpdate3DPosition,
}) => {
  const isDark = theme === 'dark';
  const unitInfo = UNIT_FACTORS[scene3DUnit] || UNIT_FACTORS.m;

  return (
    <footer
      className={`h-6 border-t px-3 flex items-center justify-between text-[11px] select-none font-sans transition-colors print:hidden ${
        isDark
          ? 'bg-[#494c52] border-[#646870] text-zinc-200'
          : 'bg-[#ebecee] border-[#cfd1d6] text-zinc-700'
      }`}
    >
      {/* Page Tabs */}
      <div className={`flex items-center gap-1 border-r pr-3 ${isDark ? 'border-[#646870]' : 'border-[#cfd1d6]'}`}>
        <div className="flex items-center gap-0.5">
          {pages.map((p, idx) => (
            <button
              key={idx}
              onClick={() => onSelectPage(idx)}
              className={`px-2 py-0.5 rounded-t text-[11px] border-b-2 font-medium transition ${
                activePageIndex === idx
                  ? isDark
                    ? 'bg-[#5c6068] text-emerald-300 border-emerald-400'
                    : 'bg-white text-blue-600 border-blue-600 shadow-xs'
                  : isDark
                    ? 'text-zinc-300 hover:text-white border-transparent'
                    : 'text-zinc-600 hover:text-zinc-900 border-transparent'
              }`}
            >
              {p.name || `Page ${idx + 1}`}
            </button>
          ))}
          <button
            onClick={onAddPage}
            title="Add Page"
            className={`p-1 rounded transition-colors ${
              isDark
                ? 'text-zinc-300 hover:text-white hover:bg-[#5c6068]'
                : 'text-zinc-600 hover:text-black hover:bg-zinc-200'
            }`}
          >
            <Plus className="w-3 h-3" />
          </button>
        </div>
      </div>

      {/* Selected Object / Context description */}
      <div className={`flex-1 px-4 truncate flex items-center gap-2 ${isDark ? 'text-zinc-200' : 'text-zinc-800'}`}>
        <Layers className={`w-3 h-3 shrink-0 ${isDark ? 'text-zinc-300' : 'text-zinc-400'}`} />
        <span className="truncate">
          {is3DMode
            ? selected3DObjectName
              ? `3D: ${selected3DObjectName}`
              : '3D Mode — Select an object to move via X / Y / Z coordinates'
            : selectionLabel || 'No object selected — Click or drag tool to create vector shapes'}
        </span>
      </div>

      {/* Coordinates and Zoom Controls */}
      <div className="flex items-center gap-3">
        {/* Coordinates: Editable X / Y / Z in 3D mode, cursor X / Y in 2D mode */}
        {is3DMode ? (
          <div className="flex items-center gap-1">
            {(
              [
                { axis: 'X', color: 'text-rose-500' },
                { axis: 'Y', color: 'text-emerald-500' },
                { axis: 'Z', color: 'text-sky-500' },
              ] as const
            ).map((item, idx) => (
              <CoordInput
                key={item.axis}
                axis={item.axis}
                colorClass={item.color}
                value={selected3DPosition ? selected3DPosition[idx] : null}
                step={unitInfo.step}
                factor={unitInfo.factor}
                unitLabel={unitInfo.label}
                isDark={isDark}
                onCommit={(nextMeters) => onUpdate3DPosition?.(idx as 0 | 1 | 2, nextMeters)}
              />
            ))}
            <span className={`font-mono text-[9.5px] opacity-75 pl-0.5`}>
              {unitInfo.label}
            </span>
          </div>
        ) : (
          <div className={`font-mono flex items-center gap-2 text-[10px] ${isDark ? 'text-zinc-300' : 'text-zinc-600'}`}>
            <span>
              X: <strong className={isDark ? 'text-white' : 'text-zinc-900'}>{Math.round(cursorPos.x)}</strong> px
            </span>
            <span>
              Y: <strong className={isDark ? 'text-white' : 'text-zinc-900'}>{Math.round(cursorPos.y)}</strong> px
            </span>
          </div>
        )}

        {/* AutoCAD-style ORTHO Mode Toggle */}
        {onToggleOrtho && (
          <button
            type="button"
            onClick={onToggleOrtho}
            aria-pressed={orthoMode}
            title="Ortho Mode (Shift+F8) — Restrict cursor & moves to 0° / 90° like AutoCAD (Hold Shift to temporarily override)"
            className={`flex items-center gap-1 px-1.5 py-0.5 rounded-xs border text-[10px] font-mono font-semibold transition-colors cursor-pointer ${
              orthoMode
                ? isDark
                  ? 'bg-cyan-500/25 border-cyan-400 text-cyan-200 shadow-xs'
                  : 'bg-[#0078d7] border-[#005a9e] text-white shadow-xs'
                : isDark
                ? 'border-[#646870] text-zinc-400 hover:text-zinc-200 hover:bg-[#5c6068]'
                : 'border-[#cfd1d6] text-zinc-600 hover:text-zinc-900 hover:bg-zinc-200'
            }`}
          >
            <svg className="w-3 h-3 shrink-0" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="square" strokeLinejoin="miter">
              <path d="M3 2.5V13H13.5" />
              <path d="M3 8.5H7.5V13" strokeWidth="1.2" opacity="0.85" />
            </svg>
            <span>ORTHO</span>
          </button>
        )}

        {/* Zoom Controls (Logarithmic range 1% to 409,600% max) */}
        <div className={`flex items-center gap-1.5 border-l pl-3 ${isDark ? 'border-[#646870]' : 'border-[#cfd1d6]'}`}>
          <button
            onClick={() => onZoomChange(Math.max(0.01, Number((zoomLevel * 0.8).toFixed(4))))}
            title="Zoom Out"
            className={`p-0.5 ${isDark ? 'hover:text-white' : 'hover:text-black'}`}
          >
            <ZoomOut className="w-3 h-3" />
          </button>
          <input
            type="range"
            min="0"
            max="1000"
            step="1"
            value={Math.round(
              ((Math.log(Math.min(4096, Math.max(0.01, zoomLevel))) - Math.log(0.01)) /
                (Math.log(4096) - Math.log(0.01))) *
                1000
            )}
            onChange={(e) => {
              const t = Number(e.target.value) / 1000;
              const next = Math.exp(Math.log(0.01) + t * (Math.log(4096) - Math.log(0.01)));
              onZoomChange(Math.min(4096, Math.max(0.01, Number(next.toFixed(4)))));
            }}
            onMouseUp={(e) => e.currentTarget.blur()}
            onPointerUp={(e) => e.currentTarget.blur()}
            className="w-20 accent-blue-600 cursor-pointer h-1"
          />
          <button
            onClick={() => onZoomChange(Math.min(4096, Number((zoomLevel * 1.25).toFixed(4))))}
            title="Zoom In"
            className={`p-0.5 ${isDark ? 'hover:text-white' : 'hover:text-black'}`}
          >
            <ZoomIn className="w-3 h-3" />
          </button>
          <select
            value={Math.max(1, Math.round(zoomLevel * 100))}
            onChange={(e) => {
              const val = e.target.value;
              if (val === 'to_page' || val === 'to_width' || val === 'to_height' || val === 'to_fit') {
                onZoomMode?.(val);
              } else {
                onZoomChange(Math.min(4096, Math.max(0.01, Number(val) / 100)));
              }
            }}
            title="Zoom Levels (To Page / Percentage)"
            className={`font-mono text-[10px] bg-transparent outline-none cursor-pointer px-1 py-0.5 rounded-xs border ${
              isDark
                ? 'border-[#646870] text-zinc-200 bg-[#3e4147]'
                : 'border-[#cfd1d6] text-zinc-800 bg-white font-semibold'
            }`}
          >
            <optgroup label="Fit Options">
              <option value="to_page">To Page (Shift+F4)</option>
              <option value="to_width">To Width</option>
              <option value="to_height">To Height</option>
              <option value="to_fit">To Fit (F4)</option>
            </optgroup>
            <optgroup label="Zoom Levels">
              {(() => {
                const curPct = Math.max(1, Math.round(zoomLevel * 100));
                const presets = [10, 25, 50, 75, 100, 150, 200, 400, 800, 1600, 3200];
                const list = presets.includes(curPct)
                  ? presets
                  : [...presets, curPct].sort((a, b) => a - b);
                return list.map((pct) => (
                  <option key={pct} value={pct}>
                    {pct.toLocaleString()}%
                  </option>
                ));
              })()}
            </optgroup>
          </select>
        </div>

        {/* NuraDraw Status Bar Fill & Outline Indicator */}
        <div
          className={`flex items-center gap-2 border-l pl-3 text-[10px] ${isDark ? 'border-zinc-800' : 'border-[#cfd1d6]'}`}
          title="Active Fill & Outline (Left-click right palette = Fill, Right-click = Outline)"
        >
          <span className="flex items-center gap-1">
            <span
              className="w-3 h-3 border border-zinc-400 inline-block"
              style={{
                background:
                  currentFill === 'transparent'
                    ? 'linear-gradient(to top right, #fff 44%, #dc2626 48%, #dc2626 52%, #fff 56%)'
                    : currentFill,
              }}
            />
            <span className="font-mono opacity-80">{currentFill === 'transparent' ? 'None' : currentFill}</span>
          </span>
          <span className="flex items-center gap-1">
            <span
              className="w-3 h-3 border-2 inline-block bg-transparent"
              style={{
                borderColor: currentStroke === 'transparent' ? '#a1a1aa' : currentStroke,
              }}
            />
            <span className="font-mono opacity-80">{currentStroke === 'transparent' ? 'None' : currentStroke}</span>
          </span>
        </div>
      </div>
    </footer>
  );
};
