import React, { useMemo, useState } from 'react';
import {
  BUILT_IN_DISTORT_PRESETS,
  DEFAULT_DISTORT_PARAMS,
  DistortMode,
  DistortParams,
  DistortPreset,
  loadCustomDistortPresets,
  saveCustomDistortPresets,
} from '../utils/distortEngine';
import { ThemeMode } from '../types';

export interface DistortActionPatch {
  params?: Partial<DistortParams>;
  preset?: DistortPreset;
  center?: boolean;
  addNew?: boolean;
  copy?: boolean;
  paste?: boolean;
  clear?: boolean;
  convertToCurves?: boolean;
}

interface DistortPropertyBarProps {
  selectedObject: any | null;
  distortParams: DistortParams;
  hasCopiedDistort?: boolean;
  theme?: ThemeMode;
  onUpdateDistort: (patch: DistortActionPatch, commit?: boolean) => void;
}

export const DistortPropertyBar: React.FC<DistortPropertyBarProps> = ({
  selectedObject,
  distortParams,
  hasCopiedDistort = false,
  theme = 'light',
  onUpdateDistort,
}) => {
  const isDark = theme === 'dark';
  const [customPresets, setCustomPresets] = useState<DistortPreset[]>(() => loadCustomDistortPresets());
  const [showSavePreset, setShowSavePreset] = useState(false);
  const [presetNameDraft, setPresetNameDraft] = useState('');

  const objCfg = selectedObject?.distortConfig?.params as DistortParams | undefined;
  const activeParams: DistortParams = objCfg || distortParams || DEFAULT_DISTORT_PARAMS;
  const hasDistortion = Boolean(objCfg);
  const mode: DistortMode = activeParams.mode || 'twister';

  const allPresets = useMemo(
    () => [...BUILT_IN_DISTORT_PRESETS, ...customPresets],
    [customPresets]
  );

  const selectedCustomPreset = customPresets.find((p) => p.id === activeParams.presetId);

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

  const spinnerShellCls = `flex items-center h-6 border rounded-[2px] overflow-hidden shrink-0 ${
    isDark
      ? 'bg-[#3b3e44] border-[#646870] text-zinc-100'
      : 'bg-white border-[#abadb3] text-zinc-900'
  }`;

  const handleSavePreset = () => {
    const trimmed = presetNameDraft.trim();
    if (!trimmed) return;
    const newPreset: DistortPreset = {
      id: `custom_${Date.now()}`,
      name: trimmed,
      builtIn: false,
      params: { ...activeParams },
    };
    const next = [...customPresets, newPreset];
    setCustomPresets(next);
    saveCustomDistortPresets(next);
    onUpdateDistort({ params: { presetId: newPreset.id } }, false);
    setPresetNameDraft('');
    setShowSavePreset(false);
  };

  const handleDeletePreset = () => {
    if (!selectedCustomPreset) return;
    const next = customPresets.filter((p) => p.id !== selectedCustomPreset.id);
    setCustomPresets(next);
    saveCustomDistortPresets(next);
    onUpdateDistort({ params: { presetId: '' } }, false);
  };

  const renderNumberSpinner = (
    value: number,
    min: number,
    max: number,
    step: number,
    title: string,
    onChange: (val: number) => void,
    widthCls = 'w-9'
  ) => {
    const clamp = (n: number) => Math.max(min, Math.min(max, Math.round(n)));
    return (
      <div className={spinnerShellCls} title={title}>
        <input
          type="number"
          value={value}
          min={min}
          max={max}
          step={step}
          onChange={(e) => {
            const parsed = Number(e.target.value);
            if (Number.isFinite(parsed)) onChange(clamp(parsed));
          }}
          className={`${widthCls} h-full px-1 text-[11px] font-medium bg-transparent outline-none tabular-nums [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none`}
        />
        <div
          className={`flex flex-col h-full w-3.5 border-l ${
            isDark ? 'border-[#5a5e66] bg-[#45484f]' : 'border-[#d0d3d8] bg-[#f0f1f3]'
          }`}
        >
          <button
            type="button"
            onClick={() => onChange(clamp(value + step))}
            className="flex-1 flex items-center justify-center hover:bg-[#0078d7] hover:text-white cursor-pointer leading-none"
            title={`Increase ${title}`}
          >
            <svg viewBox="0 0 8 5" className="w-1.5 h-1 fill-current">
              <path d="M4 0L8 5H0L4 0Z" />
            </svg>
          </button>
          <button
            type="button"
            onClick={() => onChange(clamp(value - step))}
            className={`flex-1 flex items-center justify-center hover:bg-[#0078d7] hover:text-white cursor-pointer leading-none border-t ${
              isDark ? 'border-[#5a5e66]' : 'border-[#d0d3d8]'
            }`}
            title={`Decrease ${title}`}
          >
            <svg viewBox="0 0 8 5" className="w-1.5 h-1 fill-current">
              <path d="M0 0L8 0L4 5L0 0Z" />
            </svg>
          </button>
        </div>
      </div>
    );
  };

  return (
    <div className="flex items-center gap-1 shrink-0 relative">
      {/* Presets... Dropdown + Add (+) / Delete (−) */}
      <select
        value={activeParams.presetId || ''}
        onChange={(e) => {
          const id = e.target.value;
          const found = allPresets.find((p) => p.id === id);
          if (found) {
            onUpdateDistort({ preset: found, params: { ...found.params, presetId: found.id } }, true);
          }
        }}
        title="Distortion Presets"
        className={`h-6 w-28 px-1.5 rounded-[2px] border text-[11px] outline-none cursor-pointer ${
          isDark
            ? 'bg-[#3b3e44] border-[#646870] text-zinc-100'
            : 'bg-[#f4f5f7] border-[#abadb3] text-zinc-900'
        }`}
      >
        <option value="">Presets...</option>
        <optgroup label="Built-in Presets">
          {BUILT_IN_DISTORT_PRESETS.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </optgroup>
        {customPresets.length > 0 && (
          <optgroup label="Custom Presets">
            {customPresets.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </optgroup>
        )}
      </select>

      <div className="relative">
        <button
          type="button"
          onClick={() => {
            setPresetNameDraft(`Distort ${customPresets.length + 1}`);
            setShowSavePreset((v) => !v);
          }}
          className={btnCls(showSavePreset)}
          title="Add preset"
        >
          <svg viewBox="0 0 16 16" className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="1.6">
            <path d="M8 2.5V13.5M2.5 8H13.5" strokeLinecap="round" />
          </svg>
        </button>

        {showSavePreset && (
          <div
            className={`absolute left-0 top-full mt-1 z-50 p-2 rounded border shadow-lg w-48 flex flex-col gap-1.5 ${
              isDark ? 'bg-[#3d4046] border-[#6a6e77] text-zinc-100' : 'bg-white border-zinc-300 text-zinc-900'
            }`}
          >
            <div className="text-[10.5px] font-semibold">Save Distortion Preset</div>
            <input
              type="text"
              autoFocus
              value={presetNameDraft}
              onChange={(e) => setPresetNameDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleSavePreset();
                if (e.key === 'Escape') setShowSavePreset(false);
              }}
              placeholder="Preset name..."
              className={`px-2 py-1 text-[11px] rounded border outline-none ${
                isDark ? 'bg-[#2c2f34] border-[#646870] text-zinc-100' : 'bg-white border-zinc-300 text-zinc-900'
              }`}
            />
            <div className="flex justify-end gap-1">
              <button
                type="button"
                onClick={() => setShowSavePreset(false)}
                className="px-2 py-0.5 text-[10.5px] rounded border border-zinc-400/50 hover:bg-zinc-500/20 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSavePreset}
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
        onClick={handleDeletePreset}
        className={btnCls(false, !selectedCustomPreset)}
        title="Delete selected custom preset"
      >
        <svg viewBox="0 0 16 16" className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="1.6">
          <path d="M2.5 8H13.5" strokeLinecap="round" />
        </svg>
      </button>

      <div className={dividerCls} />

      {/* Mode 1: Push and Pull */}
      <button
        type="button"
        onClick={() => onUpdateDistort({ params: { mode: 'push_pull' } }, true)}
        className={btnCls(mode === 'push_pull')}
        title="Push and Pull distortion"
      >
        <svg viewBox="0 0 18 18" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="1.3">
          <path d="M9 2.5C10.8 2.5 11.4 4.4 10.6 5.6C11.8 4.8 14 5.2 14.3 7.1C14.6 8.8 12.7 9.4 11.8 9C12.7 8.6 14.6 9.2 14.3 10.9C14 12.8 11.8 13.2 10.6 12.4C11.4 13.6 10.8 15.5 9 15.5C7.2 15.5 6.6 13.6 7.4 12.4C6.2 13.2 4 12.8 3.7 10.9C3.4 9.2 5.3 8.6 6.2 9C5.3 9.4 3.4 8.8 3.7 7.1C4 5.2 6.2 4.8 7.4 5.6C6.6 4.4 7.2 2.5 9 2.5Z" />
        </svg>
      </button>

      {/* Mode 2: Zipper */}
      <button
        type="button"
        onClick={() => onUpdateDistort({ params: { mode: 'zipper' } }, true)}
        className={btnCls(mode === 'zipper')}
        title="Zipper distortion"
      >
        <svg viewBox="0 0 18 18" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="1.25">
          <path d="M9 1.8L10.8 5L14.4 3.8L13.2 7.4L16.5 9L13.2 10.6L14.4 14.2L10.8 13L9 16.2L7.2 13L3.6 14.2L4.8 10.6L1.5 9L4.8 7.4L3.6 3.8L7.2 5L9 1.8Z" strokeLinejoin="round" />
        </svg>
      </button>

      {/* Mode 3: Twister */}
      <button
        type="button"
        onClick={() => onUpdateDistort({ params: { mode: 'twister' } }, true)}
        className={btnCls(mode === 'twister')}
        title="Twister distortion"
      >
        <svg viewBox="0 0 18 18" className="w-4 h-4" fill="currentColor">
          <path d="M9 9C9 5.5 11.5 2.5 14 2.5C13 5 11.5 6.8 10.3 8.2C13.6 8.2 16 10.8 15.5 13.5C13.2 12.6 11.2 11.2 9.8 10.1C9.8 13.4 7.2 15.8 4.4 15.5C5.2 13 6.8 11.2 7.9 9.8C4.6 9.8 2 7.4 2.5 4.6C4.8 5.4 6.8 6.8 8.2 7.9C8.2 7.9 9 8.6 9 9Z" />
        </svg>
      </button>

      <div className={dividerCls} />

      {/* Center Distortion */}
      <button
        type="button"
        onClick={() => onUpdateDistort({ center: true, params: { originOffsetX: 0, originOffsetY: 0 } }, true)}
        className={btnCls(false, !selectedObject)}
        title="Center distortion"
      >
        <svg viewBox="0 0 18 18" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="1.2">
          <path d="M9 2.5C10.8 2.5 11.3 4.3 10.5 5.6C11.8 4.8 14 5.2 14.3 7.1C14.6 8.8 12.7 9.4 11.8 9C12.7 8.6 14.6 9.2 14.3 10.9C14 12.8 11.8 13.2 10.6 12.4C11.4 13.6 10.8 15.5 9 15.5C7.2 15.5 6.6 13.6 7.4 12.4C6.2 13.2 4 12.8 3.7 10.9C3.4 9.2 5.3 8.6 6.2 9C5.3 9.4 3.4 8.8 3.7 7.1C4 5.2 6.2 4.8 7.4 5.6C6.6 4.4 7.2 2.5 9 2.5Z" />
          <path d="M9 6.2V11.8M6.2 9H11.8" strokeWidth="1.3" />
        </svg>
      </button>

      <div className={dividerCls} />

      {/* Mode-Specific Controls */}
      {mode === 'twister' && (
        <>
          {/* Clockwise */}
          <button
            type="button"
            onClick={() => onUpdateDistort({ params: { twisterClockwise: true } }, true)}
            className={btnCls(activeParams.twisterClockwise)}
            title="Clockwise rotation"
          >
            <svg viewBox="0 0 18 18" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="1.35">
              <path d="M13.8 9A4.8 4.8 0 1 1 9 4.2" strokeLinecap="round" />
              <path d="M11.6 3.2L14.2 4.4L12.4 6.6" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>

          {/* Counterclockwise */}
          <button
            type="button"
            onClick={() => onUpdateDistort({ params: { twisterClockwise: false } }, true)}
            className={btnCls(!activeParams.twisterClockwise)}
            title="Counterclockwise rotation"
          >
            <svg viewBox="0 0 18 18" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="1.35">
              <path d="M4.2 9A4.8 4.8 0 1 0 9 4.2" strokeLinecap="round" />
              <path d="M6.4 3.2L3.8 4.4L5.6 6.6" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>

          <div className={dividerCls} />

          {/* Complete Rotations Icon + Spinner */}
          <span className="flex items-center pl-0.5 text-zinc-600 dark:text-zinc-300" title="Complete rotations">
            <svg viewBox="0 0 16 16" className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="1.4">
              <circle cx="8" cy="8" r="5" />
              <path d="M3 6.2L1.5 8.2L4.2 8.4" fill="currentColor" stroke="none" />
            </svg>
          </span>
          {renderNumberSpinner(
            activeParams.twisterRotations ?? 0,
            0,
            10,
            1,
            'Complete rotations',
            (v) => onUpdateDistort({ params: { twisterRotations: v } }, true),
            'w-7'
          )}

          {/* Additional Degrees Icon + Spinner */}
          <span className="flex items-center pl-1 text-zinc-600 dark:text-zinc-300" title="Additional degrees">
            <svg viewBox="0 0 16 16" className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="1.3">
              <path d="M5 3.6A5 5 0 1 1 3.6 10.5" strokeLinecap="round" />
              <circle cx="9.8" cy="2.6" r="1.2" />
              <path d="M3.8 2.4L5.4 3.8L3.4 4.8" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </span>
          {renderNumberSpinner(
            activeParams.twisterDegrees ?? 90,
            0,
            359,
            5,
            'Additional degrees',
            (v) => onUpdateDistort({ params: { twisterDegrees: v } }, true),
            'w-9'
          )}
        </>
      )}

      {mode === 'push_pull' && (
        <>
          <span className={`text-[10.5px] pl-1 ${isDark ? 'text-zinc-300' : 'text-zinc-600'}`}>Amp</span>
          {renderNumberSpinner(
            activeParams.pushPullAmplitude ?? 45,
            -200,
            200,
            5,
            'Push and pull amplitude',
            (v) => onUpdateDistort({ params: { pushPullAmplitude: v } }, true),
            'w-10'
          )}
        </>
      )}

      {mode === 'zipper' && (
        <>
          <span className={`text-[10.5px] pl-1 ${isDark ? 'text-zinc-300' : 'text-zinc-600'}`}>Amp</span>
          {renderNumberSpinner(
            activeParams.zipperAmplitude ?? 32,
            0,
            100,
            2,
            'Zipper amplitude',
            (v) => onUpdateDistort({ params: { zipperAmplitude: v } }, true),
            'w-8'
          )}
          <span className={`text-[10.5px] pl-1 ${isDark ? 'text-zinc-300' : 'text-zinc-600'}`}>Freq</span>
          {renderNumberSpinner(
            activeParams.zipperFrequency ?? 8,
            1,
            50,
            1,
            'Zipper frequency',
            (v) => onUpdateDistort({ params: { zipperFrequency: v } }, true),
            'w-8'
          )}
          <button
            type="button"
            onClick={() => onUpdateDistort({ params: { zipperRandom: !activeParams.zipperRandom } }, true)}
            className={`px-1.5 h-6 text-[10px] font-medium rounded-[2px] border cursor-pointer transition ${
              activeParams.zipperRandom
                ? 'bg-[#0078d7] border-[#0069bd] text-white'
                : isDark
                ? 'border-[#646870] text-zinc-200 hover:bg-[#575a62]'
                : 'border-[#abadb3] bg-white text-zinc-700 hover:bg-[#e5f1fb]'
            }`}
            title="Random distortion"
          >
            Rnd
          </button>
          <button
            type="button"
            onClick={() => onUpdateDistort({ params: { zipperSmooth: !activeParams.zipperSmooth } }, true)}
            className={`px-1.5 h-6 text-[10px] font-medium rounded-[2px] border cursor-pointer transition ${
              activeParams.zipperSmooth
                ? 'bg-[#0078d7] border-[#0069bd] text-white'
                : isDark
                ? 'border-[#646870] text-zinc-200 hover:bg-[#575a62]'
                : 'border-[#abadb3] bg-white text-zinc-700 hover:bg-[#e5f1fb]'
            }`}
            title="Smooth distortion"
          >
            Smooth
          </button>
          <button
            type="button"
            onClick={() => onUpdateDistort({ params: { zipperLocal: !activeParams.zipperLocal } }, true)}
            className={`px-1.5 h-6 text-[10px] font-medium rounded-[2px] border cursor-pointer transition ${
              activeParams.zipperLocal
                ? 'bg-[#0078d7] border-[#0069bd] text-white'
                : isDark
                ? 'border-[#646870] text-zinc-200 hover:bg-[#575a62]'
                : 'border-[#abadb3] bg-white text-zinc-700 hover:bg-[#e5f1fb]'
            }`}
            title="Local distortion"
          >
            Local
          </button>
        </>
      )}

      <div className={dividerCls} />

      {/* Add New Distortion (Green + Shape Icon) */}
      <button
        type="button"
        disabled={!selectedObject}
        onClick={() => onUpdateDistort({ addNew: true }, true)}
        className={btnCls(false, !selectedObject)}
        title="Add new distortion (stack another distortion on top)"
      >
        <svg viewBox="0 0 18 18" className="w-4 h-4" fill="none">
          <path d="M3 10.5L5.2 6.5L8.2 7.4L9.2 4.6L12 6.5L13.5 11.2L10.5 12.6L8.2 15.2L5.6 13L3 10.5Z" stroke="currentColor" strokeWidth="1.2" strokeLinejoin="round" />
          <path d="M12.8 1.8V7.2M10.1 4.5H15.5" stroke="#16a34a" strokeWidth="2.1" strokeLinecap="square" />
        </svg>
      </button>

      {/* Copy Distortion Properties */}
      <button
        type="button"
        disabled={!selectedObject && !hasCopiedDistort}
        onClick={() => onUpdateDistort(hasDistortion ? { copy: true } : { paste: true }, true)}
        className={btnCls(hasCopiedDistort && !hasDistortion, !selectedObject && !hasCopiedDistort)}
        title={hasCopiedDistort && !hasDistortion ? 'Paste copied distortion properties' : 'Copy distortion properties'}
      >
        <svg viewBox="0 0 18 18" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="1.15">
          <rect x="2.5" y="3" width="6.5" height="8" rx="0.6" />
          <rect x="8.5" y="6.8" width="6.5" height="8" rx="0.6" fill={isDark ? '#4d5056' : '#ebecee'} />
          <path d="M4.3 6H7.2M4.3 8.2H6.5M10.3 9.8H13.2M10.3 12H12.5" strokeWidth="1" />
        </svg>
      </button>

      {/* Clear Distortion */}
      <button
        type="button"
        disabled={!hasDistortion}
        onClick={() => onUpdateDistort({ clear: true }, true)}
        className={`h-6 px-2 rounded-[2px] border text-[11px] font-medium transition shrink-0 ${
          !hasDistortion
            ? 'opacity-45 cursor-not-allowed border-transparent'
            : isDark
            ? 'border-transparent text-zinc-100 hover:bg-[#5f3a3e] hover:border-red-400 cursor-pointer'
            : 'border-transparent text-zinc-900 hover:bg-[#fee2e2] hover:border-[#dc2626] cursor-pointer'
        }`}
        title="Clear Distortion (restore original shape)"
      >
        Clear Distortion
      </button>

      <div className={dividerCls} />

      {/* Convert to Curves */}
      <button
        type="button"
        disabled={!selectedObject}
        onClick={() => onUpdateDistort({ convertToCurves: true }, true)}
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

      {/* Quick Apply / Add Pass */}
      <button
        type="button"
        disabled={!selectedObject}
        onClick={() => onUpdateDistort({ params: activeParams }, true)}
        className={btnCls(false, !selectedObject)}
        title="Apply distortion to selected object"
      >
        <svg viewBox="0 0 16 16" className="w-3.5 h-3.5 opacity-60" fill="none" stroke="currentColor" strokeWidth="1.5">
          <path d="M8 2.5V13.5M2.5 8H13.5" strokeLinecap="round" />
        </svg>
      </button>
    </div>
  );
};
