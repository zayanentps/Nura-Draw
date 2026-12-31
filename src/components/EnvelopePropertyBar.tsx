import React, { useMemo, useState } from 'react';
import {
  DEFAULT_ENVELOPE_MODE,
  ENVELOPE_PRESETS,
  EnvelopeCage,
  EnvelopeMode,
} from '../utils/envelopeHelpers';
import { ThemeMode } from '../types';

export type EnvelopeMappingMode = 'putty' | 'original' | 'horizontal' | 'vertical';
export type EnvelopeSelectionMode = 'freehand' | 'rectangular';

export interface CustomEnvelopePreset {
  id: string;
  label: string;
  mode: EnvelopeMode;
  /** Normalized cage offsets relative to [0..1, 0..1] */
  normCage: {
    tl: [number, number];
    tm: [number, number];
    tr: [number, number];
    rm: [number, number];
    br: [number, number];
    bm: [number, number];
    bl: [number, number];
    lm: [number, number];
  };
}

export interface EnvelopeActionPatch {
  presetId?: string;
  customPreset?: CustomEnvelopePreset;
  mode?: EnvelopeMode;
  mirrorOpposite?: boolean;
  keepLines?: boolean;
  mappingMode?: EnvelopeMappingMode;
  selectionMode?: EnvelopeSelectionMode;
  addNew?: boolean;
  copy?: boolean;
  paste?: boolean;
  reset?: boolean;
  remove?: boolean;
  convertToCurves?: boolean;
  infoAction?: 'add_node' | 'delete_node' | 'to_line' | 'to_curve' | 'cusp' | 'smooth' | 'symmetrical' | 'create_from';
}

interface EnvelopePropertyBarProps {
  selectedObject: any | null;
  envelopeMode: EnvelopeMode;
  mirrorOpposite: boolean;
  hasCopiedEnvelope?: boolean;
  theme?: ThemeMode;
  onUpdateEnvelope: (patch: EnvelopeActionPatch, commit?: boolean) => void;
}

const CUSTOM_ENV_PRESETS_KEY = 'nuradraw_envelope_presets_v1';

function loadCustomPresets(): CustomEnvelopePreset[] {
  try {
    const raw = localStorage.getItem(CUSTOM_ENV_PRESETS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) return parsed;
  } catch {}
  return [];
}

function saveCustomPresets(list: CustomEnvelopePreset[]): void {
  try {
    localStorage.setItem(CUSTOM_ENV_PRESETS_KEY, JSON.stringify(list));
  } catch {}
}

function normalizeCage(cage: EnvelopeCage): CustomEnvelopePreset['normCage'] {
  const xs = [cage.tl.x, cage.tr.x, cage.br.x, cage.bl.x, cage.tm.x, cage.bm.x, cage.lm.x, cage.rm.x];
  const ys = [cage.tl.y, cage.tr.y, cage.br.y, cage.bl.y, cage.tm.y, cage.bm.y, cage.lm.y, cage.rm.y];
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  const w = Math.max(1, maxX - minX);
  const h = Math.max(1, maxY - minY);
  const norm = (p: { x: number; y: number }): [number, number] => [
    Number(((p.x - minX) / w).toFixed(4)),
    Number(((p.y - minY) / h).toFixed(4)),
  ];
  return {
    tl: norm(cage.tl),
    tm: norm(cage.tm),
    tr: norm(cage.tr),
    rm: norm(cage.rm),
    br: norm(cage.br),
    bm: norm(cage.bm),
    bl: norm(cage.bl),
    lm: norm(cage.lm),
  };
}

export const EnvelopePropertyBar: React.FC<EnvelopePropertyBarProps> = ({
  selectedObject,
  envelopeMode,
  mirrorOpposite,
  hasCopiedEnvelope = false,
  theme = 'light',
  onUpdateEnvelope,
}) => {
  const isDark = theme === 'dark';
  const [customPresets, setCustomPresets] = useState<CustomEnvelopePreset[]>(() => loadCustomPresets());
  const [selectedPresetVal, setSelectedPresetVal] = useState<string>('');
  const [selectionMode, setSelectionMode] = useState<EnvelopeSelectionMode>('freehand');
  const [mappingMode, setMappingMode] = useState<EnvelopeMappingMode>('putty');
  const [showSavePopover, setShowSavePopover] = useState(false);
  const [presetDraft, setPresetDraft] = useState('');

  const envCfg = selectedObject?.envelopeConfig as
    | { mode?: EnvelopeMode; cage?: EnvelopeCage; keepLines?: boolean }
    | undefined;
  const hasEnvelope = Boolean(envCfg);
  const activeMode: EnvelopeMode = envCfg?.mode ?? envelopeMode ?? DEFAULT_ENVELOPE_MODE;
  const keepLines = Boolean(envCfg?.keepLines);

  const selectedCustomPreset = useMemo(
    () => customPresets.find((p) => p.id === selectedPresetVal) || null,
    [customPresets, selectedPresetVal]
  );

  const btnCls = (active?: boolean, disabled?: boolean) =>
    `w-6 h-6 flex items-center justify-center rounded-[2px] border transition shrink-0 ${
      disabled
        ? 'opacity-35 cursor-not-allowed border-transparent'
        : active
        ? isDark
          ? 'bg-[#5c6068] border-sky-400 text-white cursor-pointer'
          : 'bg-white border-[#7da2ce] text-zinc-900 shadow-inner cursor-pointer'
        : isDark
        ? 'border-transparent text-zinc-200 hover:bg-[#575a62] hover:border-[#6a6e77] cursor-pointer'
        : 'border-transparent text-zinc-800 hover:bg-[#e5f1fb] hover:border-[#9eb9d8] cursor-pointer'
    }`;

  const dividerCls = `h-5 w-px shrink-0 ${isDark ? 'bg-[#646870]' : 'bg-[#c2c5cb]'}`;

  const selectCls = `h-6 px-1.5 rounded-[2px] border text-[11px] outline-none cursor-pointer shrink-0 ${
    isDark
      ? 'bg-[#3b3e44] border-[#646870] text-zinc-100'
      : 'bg-[#f4f5f7] border-[#abadb3] text-zinc-900'
  }`;

  const handleSaveCustomPreset = () => {
    const label = presetDraft.trim();
    if (!label || !envCfg?.cage) return;
    const item: CustomEnvelopePreset = {
      id: `custom_env_${Date.now()}`,
      label,
      mode: activeMode,
      normCage: normalizeCage(envCfg.cage),
    };
    const next = [...customPresets, item];
    setCustomPresets(next);
    saveCustomPresets(next);
    setSelectedPresetVal(item.id);
    setPresetDraft('');
    setShowSavePopover(false);
  };

  const handleDeleteCustomPreset = () => {
    if (!selectedCustomPreset) return;
    const next = customPresets.filter((p) => p.id !== selectedCustomPreset.id);
    setCustomPresets(next);
    saveCustomPresets(next);
    setSelectedPresetVal('');
  };

  return (
    <div className="flex items-center gap-1 shrink-0 relative">
      {/* Presets... Dropdown + Add (+) / Delete (−) */}
      <select
        value={selectedPresetVal}
        onChange={(e) => {
          const val = e.target.value;
          setSelectedPresetVal(val);
          if (!val) return;
          const custom = customPresets.find((p) => p.id === val);
          if (custom) {
            onUpdateEnvelope({ customPreset: custom }, true);
          } else {
            onUpdateEnvelope({ presetId: val }, true);
          }
        }}
        title="Envelope Presets"
        className={`${selectCls} w-28`}
      >
        <option value="">Presets...</option>
        <optgroup label="Built-in Presets">
          {ENVELOPE_PRESETS.map((pr) => (
            <option key={pr.id} value={pr.id}>
              {pr.label}
            </option>
          ))}
        </optgroup>
        {customPresets.length > 0 && (
          <optgroup label="Custom Presets">
            {customPresets.map((pr) => (
              <option key={pr.id} value={pr.id}>
                {pr.label}
              </option>
            ))}
          </optgroup>
        )}
      </select>

      <div className="relative">
        <button
          type="button"
          disabled={!hasEnvelope}
          onClick={() => {
            setPresetDraft(`Envelope ${customPresets.length + 1}`);
            setShowSavePopover((v) => !v);
          }}
          className={btnCls(showSavePopover, !hasEnvelope)}
          title="Save current envelope as preset"
        >
          <svg viewBox="0 0 16 16" className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="1.6">
            <path d="M8 2.5V13.5M2.5 8H13.5" strokeLinecap="round" />
          </svg>
        </button>

        {showSavePopover && (
          <div
            className={`absolute left-0 top-full mt-1 z-50 p-2 rounded border shadow-lg w-48 flex flex-col gap-1.5 ${
              isDark ? 'bg-[#3d4046] border-[#6a6e77] text-zinc-100' : 'bg-white border-zinc-300 text-zinc-900'
            }`}
          >
            <div className="text-[10.5px] font-semibold">Save Envelope Preset</div>
            <input
              type="text"
              autoFocus
              value={presetDraft}
              onChange={(e) => setPresetDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleSaveCustomPreset();
                if (e.key === 'Escape') setShowSavePopover(false);
              }}
              placeholder="Preset name..."
              className={`px-2 py-1 text-[11px] rounded border outline-none ${
                isDark ? 'bg-[#2c2f34] border-[#646870] text-zinc-100' : 'bg-white border-zinc-300 text-zinc-900'
              }`}
            />
            <div className="flex justify-end gap-1">
              <button
                type="button"
                onClick={() => setShowSavePopover(false)}
                className="px-2 py-0.5 text-[10.5px] rounded border border-zinc-400/50 hover:bg-zinc-500/20 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSaveCustomPreset}
                className="px-2 py-0.5 text-[10.5px] rounded bg-[#0078d7] hover:bg-[#0069bd] text-white cursor-pointer"
              >
                Save
              </button>
            </div>
          </div>
        )}
      </div>

      <button
        type="button"
        disabled={!selectedCustomPreset}
        onClick={handleDeleteCustomPreset}
        className={btnCls(false, !selectedCustomPreset)}
        title="Delete selected custom preset"
      >
        <svg viewBox="0 0 16 16" className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="1.6">
          <path d="M2.5 8H13.5" strokeLinecap="round" />
        </svg>
      </button>

      <div className={dividerCls} />

      {/* Freehand / Rectangular Selection Mode Dropdown */}
      <select
        value={selectionMode}
        onChange={(e) => {
          const next = e.target.value as EnvelopeSelectionMode;
          setSelectionMode(next);
          onUpdateEnvelope({ selectionMode: next }, false);
        }}
        title="Node Selection Mode"
        className={`${selectCls} w-24`}
      >
        <option value="freehand">Freehand</option>
        <option value="rectangular">Rectangular</option>
      </select>

      <div className={dividerCls} />

      {/* Add Nodes / Delete Nodes */}
      <button
        type="button"
        disabled={!hasEnvelope}
        onClick={() => onUpdateEnvelope({ infoAction: 'add_node' }, false)}
        className={btnCls(false, !hasEnvelope)}
        title="Add Nodes"
      >
        <svg viewBox="0 0 18 18" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="1.15">
          <path d="M2.5 13H15.5" />
          <rect x="2" y="11.5" width="2.5" height="2.8" fill={isDark ? '#3b3e44' : '#fff'} />
          <rect x="7.8" y="11.5" width="2.5" height="2.8" fill={isDark ? '#3b3e44' : '#fff'} />
          <rect x="13.5" y="11.5" width="2.5" height="2.8" fill={isDark ? '#3b3e44' : '#fff'} />
          <path d="M9 3.2V8.2M6.5 5.7H11.5" strokeWidth="1.5" strokeLinecap="round" />
        </svg>
      </button>
      <button
        type="button"
        disabled={!hasEnvelope}
        onClick={() => onUpdateEnvelope({ infoAction: 'delete_node' }, false)}
        className={btnCls(false, !hasEnvelope)}
        title="Delete Nodes"
      >
        <svg viewBox="0 0 18 18" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="1.15">
          <path d="M2.5 13H15.5" />
          <rect x="2" y="11.5" width="2.5" height="2.8" fill={isDark ? '#3b3e44' : '#fff'} />
          <rect x="7.8" y="11.5" width="2.5" height="2.8" fill={isDark ? '#3b3e44' : '#fff'} />
          <rect x="13.5" y="11.5" width="2.5" height="2.8" fill={isDark ? '#3b3e44' : '#fff'} />
          <circle cx="9" cy="5.7" r="2.7" strokeWidth="1.2" />
          <path d="M7.5 5.7H10.5" strokeWidth="1.3" strokeLinecap="round" />
        </svg>
      </button>

      <div className={dividerCls} />

      {/* Convert to Line / Convert to Curve */}
      <button
        type="button"
        disabled={!selectedObject}
        onClick={() => onUpdateEnvelope({ mode: 'straight', infoAction: 'to_line' }, true)}
        className={btnCls(activeMode === 'straight', !selectedObject)}
        title="Convert segment to Line (Straight Mode)"
      >
        <svg viewBox="0 0 18 18" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="1.25">
          <path d="M4 14L14 4" />
          <rect x="2.5" y="12.5" width="3" height="3" fill={isDark ? '#3b3e44' : '#fff'} />
          <rect x="12.5" y="2.5" width="3" height="3" fill={isDark ? '#3b3e44' : '#fff'} />
        </svg>
      </button>
      <button
        type="button"
        disabled={!selectedObject}
        onClick={() => onUpdateEnvelope({ mode: 'single_arc', infoAction: 'to_curve' }, true)}
        className={btnCls(activeMode === 'single_arc', !selectedObject)}
        title="Convert segment to Curve (Single-Arc Mode)"
      >
        <svg viewBox="0 0 18 18" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="1.25">
          <path d="M4 4C4 10.5 7.5 14 14 14" />
          <rect x="2.5" y="2.5" width="3" height="3" fill={isDark ? '#3b3e44' : '#fff'} />
          <rect x="12.5" y="12.5" width="3" height="3" fill={isDark ? '#3b3e44' : '#fff'} />
          <path d="M9.5 4.2L11.5 9.8M11.5 9.8L14 10.5" strokeWidth="1" />
        </svg>
      </button>

      <div className={dividerCls} />

      {/* Node Types: Cusp / Smooth / Symmetrical */}
      <button
        type="button"
        disabled={!selectedObject}
        onClick={() => onUpdateEnvelope({ mode: 'unconstrained', infoAction: 'cusp' }, true)}
        className={btnCls(false, !selectedObject)}
        title="Cusp Node"
      >
        <svg viewBox="0 0 18 18" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="1.2">
          <path d="M3.5 14.5C3.5 9.5 6 5.5 7.5 4.5" />
          <path d="M13 14.5C12.5 9 10 5.5 7.5 4.5" />
          <path d="M7.5 4.5H13.5" strokeWidth="1.05" />
          <rect x="6" y="3" width="3" height="3" fill={isDark ? '#3b3e44' : '#fff'} />
        </svg>
      </button>
      <button
        type="button"
        disabled={!selectedObject}
        onClick={() => onUpdateEnvelope({ mode: 'single_arc', infoAction: 'smooth' }, true)}
        className={btnCls(false, !selectedObject)}
        title="Smooth Node"
      >
        <svg viewBox="0 0 18 18" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="1.2">
          <path d="M3.5 14C4.5 7.5 9 5.5 14.5 11.5" />
          <path d="M3.5 6.8L14.5 9.2" strokeWidth="1.05" />
          <rect x="7.5" y="6.3" width="3" height="3" fill={isDark ? '#3b3e44' : '#fff'} />
        </svg>
      </button>
      <button
        type="button"
        disabled={!selectedObject}
        onClick={() => onUpdateEnvelope({ mirrorOpposite: !mirrorOpposite, infoAction: 'symmetrical' }, false)}
        className={btnCls(mirrorOpposite, !selectedObject)}
        title="Symmetrical Node / Mirror Opposite"
      >
        <svg viewBox="0 0 18 18" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="1.2">
          <path d="M3.5 14.5C3.5 8 6.5 6 9 6C11.5 6 14.5 8 14.5 14.5" />
          <path d="M3.5 6H14.5" strokeWidth="1.05" />
          <rect x="7.5" y="4.5" width="3" height="3" fill={isDark ? '#3b3e44' : '#fff'} />
        </svg>
      </button>

      <div className={dividerCls} />

      {/* 4 Envelope Modes: Unconstrained / Straight / Single-Arc / Double-Arc */}
      <button
        type="button"
        onClick={() => onUpdateEnvelope({ mode: 'unconstrained' }, true)}
        className={btnCls(activeMode === 'unconstrained')}
        title="Unconstrained Mode"
      >
        <svg viewBox="0 0 18 18" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="1.2">
          <path d="M3 13.5C6.5 12 11 7 15 5" />
          <path d="M5.5 6.5L12.5 13.5" strokeWidth="1.05" />
          <circle cx="9" cy="10" r="2" fill={isDark ? '#3b3e44' : '#fff'} />
        </svg>
      </button>
      <button
        type="button"
        onClick={() => onUpdateEnvelope({ mode: 'straight' }, true)}
        className={btnCls(activeMode === 'straight')}
        title="Straight Line Mode"
      >
        <svg viewBox="0 0 18 18" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="1.2">
          <path d="M3 14.5V7.5L15 3.5V14.5H3Z" strokeLinejoin="round" />
        </svg>
      </button>
      <button
        type="button"
        onClick={() => onUpdateEnvelope({ mode: 'single_arc' }, true)}
        className={btnCls(activeMode === 'single_arc')}
        title="Single-Arc Mode"
      >
        <svg viewBox="0 0 18 18" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="1.2">
          <path d="M3 14.5V8.5C8 8.5 12 6.8 15 3.5V14.5H3Z" strokeLinejoin="round" />
        </svg>
      </button>
      <button
        type="button"
        onClick={() => onUpdateEnvelope({ mode: 'double_arc' }, true)}
        className={btnCls(activeMode === 'double_arc')}
        title="Double-Arc Mode"
      >
        <svg viewBox="0 0 18 18" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="1.2">
          <path d="M3 14.5V9.5C7 9.5 9 4.5 15 3.5V14.5H3Z" strokeLinejoin="round" />
        </svg>
      </button>

      <div className={dividerCls} />

      {/* Mapping Mode Dropdown (Putty) */}
      <select
        value={mappingMode}
        onChange={(e) => {
          const next = e.target.value as EnvelopeMappingMode;
          setMappingMode(next);
          onUpdateEnvelope({ mappingMode: next }, false);
        }}
        title="Mapping Mode"
        className={`${selectCls} w-20`}
      >
        <option value="putty">Putty</option>
        <option value="original">Original</option>
        <option value="horizontal">Horizontal</option>
        <option value="vertical">Vertical</option>
      </select>

      {/* Keep Lines Toggle */}
      <button
        type="button"
        onClick={() => onUpdateEnvelope({ keepLines: !keepLines }, true)}
        className={btnCls(keepLines)}
        title="Keep lines"
      >
        <svg viewBox="0 0 18 18" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="1.15">
          <path d="M3.5 3.5C7.5 6 10.5 6 14.5 3.5C12.5 7.5 12.5 10.5 14.5 14.5C10.5 12 7.5 12 3.5 14.5C5.5 10.5 5.5 7.5 3.5 3.5Z" />
          <rect x="2.2" y="2.2" width="13.6" height="13.6" strokeDasharray="1.8 1.8" strokeWidth="0.95" />
        </svg>
      </button>

      <div className={dividerCls} />

      {/* Add New Envelope (Green + box) */}
      <button
        type="button"
        disabled={!selectedObject}
        onClick={() => onUpdateEnvelope({ addNew: true }, true)}
        className={btnCls(false, !selectedObject)}
        title="Add new envelope"
      >
        <svg viewBox="0 0 18 18" className="w-4 h-4" fill="none">
          <path d="M3 5.5H12.5V14.5H3V5.5Z" stroke="currentColor" strokeWidth="1.15" />
          <rect x="2" y="4.5" width="2" height="2" fill="currentColor" />
          <rect x="11.5" y="13.5" width="2" height="2" fill="currentColor" />
          <rect x="2" y="13.5" width="2" height="2" fill="currentColor" />
          <path d="M13 2V7.2M10.4 4.6H15.6" stroke="#16a34a" strokeWidth="2.1" strokeLinecap="square" />
        </svg>
      </button>

      {/* Create Envelope From */}
      <button
        type="button"
        disabled={!selectedObject}
        onClick={() => onUpdateEnvelope({ infoAction: 'create_from' }, false)}
        className={btnCls(false, !selectedObject)}
        title="Create envelope from preset / shape"
      >
        <svg viewBox="0 0 18 18" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="1.15">
          <rect x="2.5" y="2.5" width="6.5" height="6.5" />
          <path d="M7.5 11.5H15V15.5H7.5V11.5Z" />
          <path d="M12.5 3.5V8M11 6.5L12.5 8L14 6.5" strokeWidth="1.15" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>

      <div className={dividerCls} />

      {/* Copy / Paste Envelope Properties */}
      <button
        type="button"
        disabled={!selectedObject && !hasCopiedEnvelope}
        onClick={() => onUpdateEnvelope(hasEnvelope ? { copy: true } : { paste: true }, true)}
        className={btnCls(hasCopiedEnvelope && !hasEnvelope, !selectedObject && !hasCopiedEnvelope)}
        title={hasCopiedEnvelope && !hasEnvelope ? 'Paste copied envelope properties' : 'Copy envelope properties'}
      >
        <svg viewBox="0 0 18 18" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="1.15">
          <rect x="2.5" y="3" width="6.5" height="8" rx="0.6" />
          <rect x="8.5" y="6.8" width="6.5" height="8" rx="0.6" fill={isDark ? '#4d5056' : '#ebecee'} />
          <path d="M4.3 6H7.2M4.3 8.2H6.5M10.3 9.8H13.2M10.3 12H12.5" strokeWidth="1" />
        </svg>
      </button>

      {/* Clear Envelope */}
      <button
        type="button"
        disabled={!hasEnvelope}
        onClick={() => onUpdateEnvelope({ remove: true }, true)}
        className={`h-6 px-2 rounded-[2px] border text-[11px] font-medium transition shrink-0 ${
          !hasEnvelope
            ? 'opacity-45 cursor-not-allowed border-transparent'
            : isDark
            ? 'border-transparent text-zinc-100 hover:bg-[#5f3a3e] hover:border-red-400 cursor-pointer'
            : 'border-transparent text-zinc-900 hover:bg-[#fee2e2] hover:border-[#dc2626] cursor-pointer'
        }`}
        title="Clear Envelope (restore original shape)"
      >
        Clear Envelope
      </button>

      <div className={dividerCls} />

      {/* Convert to Curves */}
      <button
        type="button"
        disabled={!selectedObject}
        onClick={() => onUpdateEnvelope({ convertToCurves: true }, true)}
        className={btnCls(false, !selectedObject)}
        title="Convert to Curves (Ctrl+Q)"
      >
        <svg viewBox="0 0 18 18" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="1.2">
          <circle cx="9" cy="9.5" r="4.8" />
          <circle cx="4.2" cy="9.5" r="1.3" fill={isDark ? '#3b3e44' : '#fff'} />
          <circle cx="13.8" cy="9.5" r="1.3" fill={isDark ? '#3b3e44' : '#fff'} />
          <circle cx="9" cy="14.3" r="1.3" fill={isDark ? '#3b3e44' : '#fff'} />
          <path d="M9.5 3.4H14.5M12.5 1.8L14.5 3.4L12.5 5" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>

      {/* Quick Reset Envelope */}
      <button
        type="button"
        disabled={!hasEnvelope}
        onClick={() => onUpdateEnvelope({ reset: true }, true)}
        className={btnCls(false, !hasEnvelope)}
        title="Reset envelope cage to rectangular shape"
      >
        <svg viewBox="0 0 16 16" className="w-3.5 h-3.5 opacity-60" fill="none" stroke="currentColor" strokeWidth="1.5">
          <path d="M8 2.5V13.5M2.5 8H13.5" strokeLinecap="round" />
        </svg>
      </button>
    </div>
  );
};
