import React, { useEffect, useState } from 'react';
import { ChevronDown, ChevronUp, Lock, Unlock } from 'lucide-react';
import { ThemeMode } from '../types';
import {
  CornerMode,
  CornersConfig,
  DEFAULT_CORNERS_CONFIG,
} from '../utils/cornersEngine';
import {
  UNITS_DATA,
  UnitType,
  parseMeasurementToPx,
  pxToUnit,
} from '../utils/units';

interface CornersPropertiesPanelProps {
  config: CornersConfig;
  onChange: (next: CornersConfig) => void;
  documentUnit: UnitType;
  theme?: ThemeMode;
  canApply: boolean;
  onApply: () => void;
  hasRasterEffects?: boolean;
  onFlattenToRaster?: () => void;
}

function formatMeasure(px: number, unit: UnitType): string {
  const info = UNITS_DATA[unit] || UNITS_DATA.in;
  const val = pxToUnit(Math.max(0, px), unit, info.decimals);
  return `${val} ${info.symbol}`;
}

const CornerDiagram: React.FC<{ mode: CornerMode; isDark: boolean }> = ({ mode, isDark }) => {
  const strokeMain = isDark ? '#e5e7eb' : '#111111';
  const strokeDotted = isDark ? '#9ca3af' : '#333333';
  const boxCls = isDark
    ? 'bg-[#36393f] border-[#646870]'
    : 'bg-white border-[#a8acb3]';

  return (
    <div
      className={`w-[78px] h-[78px] border shrink-0 flex items-center justify-center ${boxCls}`}
      aria-hidden="true"
    >
      <svg viewBox="0 0 74 74" className="w-[68px] h-[68px]">
        {/* Dotted original sharp corner */}
        <path
          d="M 16 42 L 16 16 L 42 16"
          fill="none"
          stroke={strokeDotted}
          strokeWidth="2.2"
          strokeDasharray="2.5 2.5"
        />
        {/* Solid straight edges continuing outward */}
        <line x1="16" y1="42" x2="16" y2="62" stroke={strokeMain} strokeWidth="2.5" />
        <line x1="42" y1="16" x2="62" y2="16" stroke={strokeMain} strokeWidth="2.5" />

        {mode === 'fillet' && (
          <>
            <path
              d="M 16 42 A 26 26 0 0 1 42 16"
              fill="none"
              stroke="#ef1b1b"
              strokeWidth="2.8"
              strokeLinecap="round"
            />
            <circle cx="16" cy="42" r="1.9" fill="#ef1b1b" />
            <circle cx="42" cy="16" r="1.9" fill="#ef1b1b" />
            {/* Blue radius arrow r */}
            <line x1="42" y1="42" x2="25" y2="25" stroke="#0ea5e9" strokeWidth="1.9" />
            <path
              d="M 25 25 L 25.5 31.5 M 25 25 L 31.5 25.5"
              fill="none"
              stroke="#0ea5e9"
              strokeWidth="1.9"
              strokeLinecap="round"
            />
            <text
              x="44"
              y="34"
              fill="#0ea5e9"
              fontSize="14"
              fontWeight="500"
              fontFamily="Segoe UI, Arial, sans-serif"
            >
              r
            </text>
          </>
        )}

        {mode === 'scallop' && (
          <>
            <path
              d="M 16 42 A 26 26 0 0 0 42 16"
              fill="none"
              stroke="#ef1b1b"
              strokeWidth="2.8"
              strokeLinecap="round"
            />
            <circle cx="16" cy="42" r="1.9" fill="#ef1b1b" />
            <circle cx="42" cy="16" r="1.9" fill="#ef1b1b" />
            {/* Blue radius arrow r from corner vertex */}
            <line x1="16" y1="16" x2="33" y2="33" stroke="#0ea5e9" strokeWidth="1.9" />
            <path
              d="M 33 33 L 26.5 32.5 M 33 33 L 32.5 26.5"
              fill="none"
              stroke="#0ea5e9"
              strokeWidth="1.9"
              strokeLinecap="round"
            />
            <text
              x="31"
              y="26"
              fill="#0ea5e9"
              fontSize="13"
              fontWeight="500"
              fontFamily="Segoe UI, Arial, sans-serif"
            >
              r
            </text>
          </>
        )}

        {mode === 'chamfer' && (
          <>
            <line
              x1="16"
              y1="42"
              x2="42"
              y2="16"
              stroke="#ef1b1b"
              strokeWidth="2.8"
              strokeLinecap="round"
            />
            <circle cx="16" cy="42" r="1.9" fill="#ef1b1b" />
            <circle cx="42" cy="16" r="1.9" fill="#ef1b1b" />
            {/* Blue A & B distance indicators */}
            <line x1="16" y1="9" x2="42" y2="9" stroke="#0ea5e9" strokeWidth="1.4" />
            <line x1="9" y1="16" x2="9" y2="42" stroke="#0ea5e9" strokeWidth="1.4" />
            <text
              x="25.5"
              y="7"
              fill="#0ea5e9"
              fontSize="10"
              fontWeight="600"
              fontFamily="Segoe UI, Arial, sans-serif"
            >
              A
            </text>
            <text
              x="1"
              y="33"
              fill="#0ea5e9"
              fontSize="10"
              fontWeight="600"
              fontFamily="Segoe UI, Arial, sans-serif"
            >
              B
            </text>
          </>
        )}
      </svg>
    </div>
  );
};

interface MeasureSpinnerInputProps {
  label: string;
  valuePx: number;
  unit: UnitType;
  disabled: boolean;
  isDark: boolean;
  onCommitPx: (nextPx: number) => void;
}

const MeasureSpinnerInput: React.FC<MeasureSpinnerInputProps> = ({
  label,
  valuePx,
  unit,
  disabled,
  isDark,
  onCommitPx,
}) => {
  const info = UNITS_DATA[unit] || UNITS_DATA.in;
  const [draft, setDraft] = useState<string>(() => formatMeasure(valuePx, unit));
  const [focused, setFocused] = useState(false);

  useEffect(() => {
    if (!focused) {
      setDraft(formatMeasure(valuePx, unit));
    }
  }, [valuePx, unit, focused]);

  const commitText = (raw: string) => {
    const parsed = parseMeasurementToPx(raw, unit);
    if (parsed !== null && Number.isFinite(parsed) && parsed >= 0) {
      onCommitPx(parsed);
      setDraft(formatMeasure(parsed, unit));
    } else {
      setDraft(formatMeasure(valuePx, unit));
    }
  };

  const stepPx = info.step * info.pxPerUnit;

  const wrapperCls = disabled
    ? isDark
      ? 'border-[#5a5e66] bg-[#45484f] text-zinc-500'
      : 'border-[#c8cbd0] bg-[#ececef] text-[#9b9ea5]'
    : isDark
    ? 'border-[#686c75] bg-[#36393f] text-zinc-100 focus-within:border-[#38bdf8]'
    : 'border-[#a5a9b0] bg-white text-[#111111] focus-within:border-[#0078d7]';

  const spinnerBtnCls = disabled
    ? isDark
      ? 'bg-[#4b4e55] text-zinc-600 border-[#5a5e66] cursor-not-allowed'
      : 'bg-[#e8e8eb] text-[#b4b7bd] border-[#c8cbd0] cursor-not-allowed'
    : isDark
    ? 'bg-[#52555d] hover:bg-[#61656f] text-zinc-200 border-[#686c75] cursor-pointer'
    : 'bg-[#e6e6e8] hover:bg-[#d7e8f7] text-[#333333] border-[#a5a9b0] cursor-pointer';

  const labelCls = disabled
    ? isDark
      ? 'text-zinc-500'
      : 'text-[#9b9ea5]'
    : isDark
    ? 'text-zinc-200'
    : 'text-[#1e1e1e]';

  return (
    <div className="flex items-center gap-2">
      <label className={`w-[48px] text-right text-[12px] shrink-0 ${labelCls}`}>
        {label}
      </label>
      <div className={`flex items-stretch h-[28px] w-[140px] border rounded-[1px] overflow-hidden ${wrapperCls}`}>
        <input
          type="text"
          value={draft}
          disabled={disabled}
          onFocus={() => setFocused(true)}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={() => {
            setFocused(false);
            commitText(draft);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              commitText(draft);
            } else if (e.key === 'ArrowUp' && !disabled) {
              e.preventDefault();
              onCommitPx(Math.max(0, valuePx + stepPx));
            } else if (e.key === 'ArrowDown' && !disabled) {
              e.preventDefault();
              onCommitPx(Math.max(0, valuePx - stepPx));
            }
          }}
          className="flex-1 min-w-0 px-2 text-[12px] bg-transparent outline-none disabled:cursor-not-allowed"
        />
        <div className="flex flex-col w-[22px] border-l border-inherit shrink-0">
          <button
            type="button"
            disabled={disabled}
            onClick={() => onCommitPx(Math.max(0, valuePx + stepPx))}
            className={`flex-1 flex items-center justify-center border-b border-inherit ${spinnerBtnCls}`}
            aria-label={`Increase ${label}`}
          >
            <ChevronUp className="w-3 h-3 stroke-[2.2]" />
          </button>
          <button
            type="button"
            disabled={disabled}
            onClick={() => onCommitPx(Math.max(0, valuePx - stepPx))}
            className={`flex-1 flex items-center justify-center ${spinnerBtnCls}`}
            aria-label={`Decrease ${label}`}
          >
            <ChevronDown className="w-3 h-3 stroke-[2.2]" />
          </button>
        </div>
      </div>
    </div>
  );
};

export const CornersPropertiesPanel: React.FC<CornersPropertiesPanelProps> = ({
  config,
  onChange,
  documentUnit,
  theme = 'light',
  canApply,
  onApply,
  hasRasterEffects = false,
  onFlattenToRaster,
}) => {
  const isDark = theme === 'dark';
  const isChamfer = config.mode === 'chamfer';
  const dividerCls = isDark ? 'border-[#646870]' : 'border-[#d2d4d9]';
  const bracketCls = isDark ? 'border-[#7a7f8a]' : 'border-[#9a9ea6]';
  const radioLabelCls = isDark ? 'text-zinc-100' : 'text-[#111111]';

  const setMode = (mode: CornerMode) => {
    onChange({ ...config, mode });
  };

  const setRadiusPx = (radiusPx: number) => {
    onChange({ ...config, radiusPx: Math.max(0, radiusPx) });
  };

  const setChamferA = (chamferAPx: number) => {
    const val = Math.max(0, chamferAPx);
    if (config.chamferLocked) {
      onChange({ ...config, chamferAPx: val, chamferBPx: val });
    } else {
      onChange({ ...config, chamferAPx: val });
    }
  };

  const setChamferB = (chamferBPx: number) => {
    const val = Math.max(0, chamferBPx);
    if (config.chamferLocked) {
      onChange({ ...config, chamferAPx: val, chamferBPx: val });
    } else {
      onChange({ ...config, chamferBPx: val });
    }
  };

  const toggleChamferLock = () => {
    const nextLocked = !config.chamferLocked;
    onChange({
      ...config,
      chamferLocked: nextLocked,
      ...(nextLocked ? { chamferBPx: config.chamferAPx } : {}),
    });
  };

  const isApplyDisabled =
    !canApply ||
    (isChamfer
      ? config.chamferAPx <= 0.05 && config.chamferBPx <= 0.05
      : config.radiusPx <= 0.05);

  const safeApplyBtnCls = isDark
    ? 'bg-[#3b82f6] hover:bg-[#2563eb] border-[#60a5fa] text-white disabled:bg-[#494c53] disabled:border-[#5e626a] disabled:text-zinc-500'
    : 'bg-[#f4f4f6] hover:bg-[#e5f1fb] border-[#9a9ea6] hover:border-[#0078d7] text-[#111111] disabled:bg-[#f4f4f6] disabled:border-[#cfd2d7] disabled:text-[#b4b7bd]';

  const rasterBtnCls = isDark
    ? 'bg-[#44474e] hover:bg-[#52565f] border-[#686c75] text-zinc-200'
    : 'bg-[#ececef] hover:bg-[#e0e3e8] border-[#b4b8bf] text-[#222222]';

  return (
    <div className="space-y-3 select-none">
      {/* Top Row: Radio mode choices + live corner preview diagram */}
      <div className="flex items-start justify-between gap-4">
        <div className="flex flex-col gap-2.5 pt-0.5 text-[12px]">
          <label className={`flex items-center gap-2 cursor-pointer ${radioLabelCls}`}>
            <input
              type="radio"
              name="flatten-corner-mode"
              checked={config.mode === 'fillet'}
              onChange={() => setMode('fillet')}
              className="accent-[#0078d7] w-3.5 h-3.5 cursor-pointer"
            />
            <span>
              <span className="underline">F</span>illet
            </span>
          </label>
          <label className={`flex items-center gap-2 cursor-pointer ${radioLabelCls}`}>
            <input
              type="radio"
              name="flatten-corner-mode"
              checked={config.mode === 'scallop'}
              onChange={() => setMode('scallop')}
              className="accent-[#0078d7] w-3.5 h-3.5 cursor-pointer"
            />
            <span>
              <span className="underline">S</span>callop
            </span>
          </label>
          <label className={`flex items-center gap-2 cursor-pointer ${radioLabelCls}`}>
            <input
              type="radio"
              name="flatten-corner-mode"
              checked={config.mode === 'chamfer'}
              onChange={() => setMode('chamfer')}
              className="accent-[#0078d7] w-3.5 h-3.5 cursor-pointer"
            />
            <span>
              Cha<span className="underline">m</span>fer
            </span>
          </label>
        </div>

        <CornerDiagram mode={config.mode} isDark={isDark} />
      </div>

      {/* Divider */}
      <div className={`border-t ${dividerCls}`} />

      {/* Radius row (active for Fillet & Scallop) */}
      <div className="flex items-center">
        <MeasureSpinnerInput
          label="Radius:"
          valuePx={config.radiusPx}
          unit={documentUnit}
          disabled={isChamfer}
          isDark={isDark}
          onCommitPx={setRadiusPx}
        />
      </div>

      {/* Chamfer Distance Section */}
      <div className="space-y-2 pt-0.5">
        <div className="flex items-center gap-2">
          <span
            className={`text-[12px] whitespace-nowrap ${
              isDark ? 'text-zinc-200' : 'text-[#1e1e1e]'
            }`}
          >
            Chamfer Distance
          </span>
          <div className={`flex-1 border-t ${dividerCls}`} />
        </div>

        <div className="flex items-center gap-1.5">
          <div className="flex flex-col gap-1.5">
            <MeasureSpinnerInput
              label="A:"
              valuePx={config.chamferAPx}
              unit={documentUnit}
              disabled={!isChamfer}
              isDark={isDark}
              onCommitPx={setChamferA}
            />
            <MeasureSpinnerInput
              label="B:"
              valuePx={config.chamferBPx}
              unit={documentUnit}
              disabled={!isChamfer}
              isDark={isDark}
              onCommitPx={setChamferB}
            />
          </div>

          {/* Right bracket + Lock/Unlock toggle linking A & B */}
          <div className="flex flex-col items-center justify-center h-[62px] pl-1">
            <div className={`w-2.5 h-3 border-t border-r ${bracketCls}`} />
            <button
              type="button"
              disabled={!isChamfer}
              onClick={toggleChamferLock}
              title={
                config.chamferLocked
                  ? 'A & B Chamfer Distances Locked (click to unlock)'
                  : 'A & B Chamfer Distances Unlocked (click to lock)'
              }
              className={`my-0.5 p-0.5 rounded transition-colors ${
                !isChamfer
                  ? isDark
                    ? 'text-zinc-600 cursor-not-allowed'
                    : 'text-[#b4b7bd] cursor-not-allowed'
                  : isDark
                  ? 'text-zinc-200 hover:bg-[#5c6069] cursor-pointer'
                  : 'text-[#444444] hover:bg-[#e1e4ea] cursor-pointer'
              }`}
            >
              {config.chamferLocked ? (
                <Lock className="w-3.5 h-3.5" />
              ) : (
                <Unlock className="w-3.5 h-3.5" />
              )}
            </button>
            <div className={`w-2.5 h-3 border-b border-r ${bracketCls}`} />
          </div>
        </div>
      </div>

      {/* Footer Divider & Apply button */}
      <div className={`border-t pt-2.5 flex items-center justify-between gap-2 ${dividerCls}`}>
        {hasRasterEffects && onFlattenToRaster ? (
          <button
            type="button"
            onClick={onFlattenToRaster}
            className={`px-2.5 h-[26px] border text-[11px] transition-colors cursor-pointer ${rasterBtnCls}`}
            title="Flatten visual effects (shadows, gradients, opacity) into a crisp raster object"
          >
            Flatten to Raster
          </button>
        ) : (
          <span className={`text-[10.5px] ${isDark ? 'text-zinc-400' : 'text-zinc-500'}`}>
            Works on straight &amp; curved paths
          </span>
        )}

        <button
          type="button"
          disabled={isApplyDisabled}
          onClick={onApply}
          className={`min-w-[82px] px-4 h-[26px] border text-[12px] transition-colors disabled:cursor-not-allowed cursor-pointer ${safeApplyBtnCls}`}
        >
          Apply
        </button>
      </div>
    </div>
  );
};

export { DEFAULT_CORNERS_CONFIG };
