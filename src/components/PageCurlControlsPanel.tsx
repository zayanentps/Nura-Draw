import React, { useEffect, useId, useState } from 'react';
import * as fabric from 'fabric';
import { ChevronDown, ChevronUp, Pipette, RotateCcw } from 'lucide-react';
import {
  DEFAULT_PAGE_CURL_PARAMS,
  PageCurlCorner,
  PageCurlDirection,
  PageCurlPaper,
  PageCurlParams,
  applyPageCurlParamsToTarget,
  extractTargetPageCurlForUi,
  removePageCurlFromTarget,
  sanitizePageCurlParams,
} from '../utils/pageCurlHelpers';
import { rgbToHex } from '../utils/colorConversion';
import { ThemeMode } from '../types';

const CORNER_OPTIONS: { id: PageCurlCorner; label: string }[] = [
  { id: 'top-left', label: 'Top-Left' },
  { id: 'top-right', label: 'Top-Right' },
  { id: 'bottom-left', label: 'Bottom-Left' },
  { id: 'bottom-right', label: 'Bottom-Right' },
];

const CornerMiniIcon: React.FC<{ corner: PageCurlCorner; isDark: boolean }> = ({
  corner,
  isDark,
}) => {
  const stroke = isDark ? '#d4d4d8' : '#27272a';
  const fill = isDark ? '#3e4147' : '#ffffff';
  const foldFill = isDark ? '#71717a' : '#d4d4d8';

  const flipX = corner === 'top-left' || corner === 'bottom-left';
  const flipY = corner === 'bottom-left' || corner === 'bottom-right';
  const transform = `translate(${flipX ? 20 : 0}, ${flipY ? 22 : 0}) scale(${
    flipX ? -1 : 1
  }, ${flipY ? -1 : 1})`;

  return (
    <svg width="20" height="22" viewBox="0 0 20 22" className="block pointer-events-none">
      <g transform={transform}>
        <polygon
          points="2,2 13,2 18,7 18,20 2,20"
          fill={fill}
          stroke={stroke}
          strokeWidth="1.2"
          strokeLinejoin="round"
        />
        <polygon
          points="13,2 13,7 18,7"
          fill={foldFill}
          stroke={stroke}
          strokeWidth="1.1"
          strokeLinejoin="round"
        />
      </g>
    </svg>
  );
};

interface SliderSpinnerProps {
  label: string;
  value: number;
  min?: number;
  max?: number;
  onChange: (next: number) => void;
  isDark: boolean;
  disabled?: boolean;
}

const SliderSpinner: React.FC<SliderSpinnerProps> = ({
  label,
  value,
  min = 1,
  max = 100,
  onChange,
  isDark,
  disabled = false,
}) => {
  const inputCls = isDark
    ? 'bg-[#3e4147] border-[#686c75] text-zinc-100'
    : 'bg-white border-[#adadad] text-[#111]';
  const stepBtnCls = isDark
    ? 'bg-[#4f535b] hover:bg-[#5e636d] border-[#686c75] text-zinc-200'
    : 'bg-[#e6e6e6] hover:bg-[#d8d8d8] border-[#adadad] text-zinc-700';

  return (
    <div>
      <div className={`text-[11px] mb-1 ${isDark ? 'text-zinc-300' : 'text-zinc-800'}`}>
        {label}
      </div>
      <div className="flex items-center gap-2">
        <input
          type="range"
          min={min}
          max={max}
          step={1}
          disabled={disabled}
          value={value}
          onChange={(e) => onChange(Number(e.target.value))}
          className="flex-1 accent-[#0078d7] cursor-pointer"
        />
        <div className="inline-flex items-stretch h-[24px] shrink-0">
          <input
            type="number"
            min={min}
            max={max}
            step={1}
            disabled={disabled}
            value={value}
            onChange={(e) => {
              if (e.target.value === '') return;
              const v = Number(e.target.value);
              if (Number.isFinite(v)) onChange(v);
            }}
            className={`w-[44px] h-full px-1.5 border text-[12px] outline-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none ${inputCls}`}
          />
          <div className="flex flex-col w-[16px] h-full">
            <button
              type="button"
              disabled={disabled}
              aria-label={`Increase ${label}`}
              onClick={() => onChange(value + 1)}
              className={`flex-1 flex items-center justify-center border-t border-r cursor-pointer ${stepBtnCls}`}
            >
              <ChevronUp className="w-2.5 h-2.5" />
            </button>
            <button
              type="button"
              disabled={disabled}
              aria-label={`Decrease ${label}`}
              onClick={() => onChange(value - 1)}
              className={`flex-1 flex items-center justify-center border-t border-r border-b cursor-pointer ${stepBtnCls}`}
            >
              <ChevronDown className="w-2.5 h-2.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

interface PageCurlControlsPanelProps {
  params: PageCurlParams;
  onChange: (next: PageCurlParams) => void;
  onReset?: () => void;
  theme?: ThemeMode;
  collapsible?: boolean;
  defaultExpanded?: boolean;
  disabled?: boolean;
  activeEyedropperTarget?: 'curlColor' | 'backgroundColor' | null;
  onTriggerEyedropper?: (field: 'curlColor' | 'backgroundColor') => void;
  onRemovePageCurl?: () => void;
  hasActivePageCurl?: boolean;
}

export const PageCurlControlsPanel: React.FC<PageCurlControlsPanelProps> = ({
  params,
  onChange,
  onReset,
  theme = 'light',
  collapsible = true,
  defaultExpanded = true,
  disabled = false,
  activeEyedropperTarget = null,
  onTriggerEyedropper,
  onRemovePageCurl,
  hasActivePageCurl = false,
}) => {
  const isDark = theme === 'dark';
  const [expanded, setExpanded] = useState(defaultExpanded);
  const groupId = useId();
  const safe = sanitizePageCurlParams(params);

  const update = (patch: Partial<PageCurlParams>) => {
    onChange(sanitizePageCurlParams({ ...safe, ...patch }));
  };

  const handleEyedropper = async (field: 'curlColor' | 'backgroundColor') => {
    if (disabled) return;
    if (onTriggerEyedropper) {
      onTriggerEyedropper(field);
      return;
    }
    const EyeDropperCtor = (window as any).EyeDropper;
    if (typeof EyeDropperCtor === 'function') {
      try {
        const res = await new EyeDropperCtor().open();
        if (res?.sRGBHex) {
          update({ [field]: res.sRGBHex } as Partial<PageCurlParams>);
        }
      } catch {
        // canceled
      }
    }
  };

  const inputCls = isDark
    ? 'bg-[#3e4147] border-[#686c75] text-zinc-100'
    : 'bg-white border-[#adadad] text-[#111]';
  const mutedTextCls = isDark ? 'text-zinc-300' : 'text-zinc-700';

  return (
    <div className={`text-[12px] select-none ${disabled ? 'opacity-60 pointer-events-none' : ''}`}>
      {/* Header matching ▲ Page Curl   ↻  ☑ */}
      <div className="flex items-center justify-between mb-2">
        <button
          type="button"
          onClick={() => collapsible && setExpanded((prev) => !prev)}
          className={`flex items-center gap-1.5 font-semibold ${
            isDark ? 'text-zinc-100' : 'text-zinc-900'
          } ${collapsible ? 'cursor-pointer' : 'cursor-default'}`}
        >
          {collapsible &&
            (expanded ? (
              <ChevronUp className="w-3.5 h-3.5 opacity-80" />
            ) : (
              <ChevronDown className="w-3.5 h-3.5 opacity-80" />
            ))}
          <span>Page Curl</span>
        </button>

        <div className="flex items-center gap-2">
          <button
            type="button"
            title="Reset Page Curl parameters"
            onClick={() => {
              if (onReset) onReset();
              else onChange({ ...DEFAULT_PAGE_CURL_PARAMS });
            }}
            className={`p-0.5 rounded hover:bg-black/10 dark:hover:bg-white/10 transition-colors cursor-pointer ${mutedTextCls}`}
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
          <input
            type="checkbox"
            title="Enable / Preview Page Curl"
            checked={safe.enabled}
            onChange={(e) => update({ enabled: e.target.checked })}
            className="w-3.5 h-3.5 accent-[#0078d7] cursor-pointer"
          />
        </div>
      </div>

      {(!collapsible || expanded) && (
        <div className="space-y-3 pl-0.5">
          {/* 2x2 Corner Selector Icons */}
          <div className="flex justify-center py-1">
            <div className="grid grid-cols-2 gap-1.5">
              {CORNER_OPTIONS.map((opt) => {
                const selected = safe.corner === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    title={`Curl ${opt.label} corner`}
                    onClick={() => update({ corner: opt.id })}
                    className={`w-8 h-8 flex items-center justify-center border cursor-pointer transition-colors ${
                      selected
                        ? isDark
                          ? 'border-[#0078d7] bg-[#0078d7]/20'
                          : 'border-[#a0a0a0] bg-white shadow-inner'
                        : isDark
                        ? 'border-transparent hover:bg-white/10'
                        : 'border-transparent hover:bg-black/5'
                    }`}
                  >
                    <CornerMiniIcon corner={opt.id} isDark={isDark} />
                  </button>
                );
              })}
            </div>
          </div>

          {/* Direction */}
          <div>
            <div className={`text-[11px] mb-1.5 ${isDark ? 'text-zinc-300' : 'text-zinc-800'}`}>
              Direction
            </div>
            <div className="space-y-1">
              {(
                [
                  { id: 'vertical', first: 'V', rest: 'ertical' },
                  { id: 'horizontal', first: 'H', rest: 'orizontal' },
                ] as { id: PageCurlDirection; first: string; rest: string }[]
              ).map((opt) => (
                <label
                  key={opt.id}
                  className="flex items-center gap-2 cursor-pointer text-[12px]"
                >
                  <input
                    type="radio"
                    name={`pagecurl-dir-${groupId}`}
                    checked={safe.direction === opt.id}
                    onChange={() => update({ direction: opt.id })}
                    className="accent-[#0078d7] cursor-pointer"
                  />
                  <span>
                    <span className="underline">{opt.first}</span>
                    {opt.rest}
                  </span>
                </label>
              ))}
            </div>
          </div>

          {/* Paper */}
          <div>
            <div className={`text-[11px] mb-1.5 ${isDark ? 'text-zinc-300' : 'text-zinc-800'}`}>
              Paper
            </div>
            <div className="space-y-1">
              {(
                [
                  { id: 'opaque', first: 'O', rest: 'paque' },
                  { id: 'transparent', first: 'T', rest: 'ransparent' },
                ] as { id: PageCurlPaper; first: string; rest: string }[]
              ).map((opt) => (
                <label
                  key={opt.id}
                  className="flex items-center gap-2 cursor-pointer text-[12px]"
                >
                  <input
                    type="radio"
                    name={`pagecurl-paper-${groupId}`}
                    checked={safe.paper === opt.id}
                    onChange={() => update({ paper: opt.id })}
                    className="accent-[#0078d7] cursor-pointer"
                  />
                  <span>
                    <span className="underline">{opt.first}</span>
                    {opt.rest}
                  </span>
                </label>
              ))}
            </div>
          </div>

          {/* Curl Color */}
          <div>
            <div className={`text-[11px] mb-1 ${isDark ? 'text-zinc-300' : 'text-zinc-800'}`}>
              Curl Color
            </div>
            <div className="flex items-center gap-2">
              <label
                title="Pick Curl Color"
                className={`flex items-center h-[24px] border px-1 gap-1 cursor-pointer ${inputCls}`}
              >
                <span
                  className="w-9 h-4 border border-black/25 inline-block"
                  style={{ backgroundColor: safe.curlColor }}
                />
                <input
                  type="color"
                  value={safe.curlColor}
                  onChange={(e) => update({ curlColor: e.target.value })}
                  className="sr-only"
                />
                <ChevronDown className="w-3 h-3 opacity-70" />
              </label>
              <button
                type="button"
                onClick={() => void handleEyedropper('curlColor')}
                title="Sample Curl Color"
                className={`w-6 h-6 flex items-center justify-center rounded border cursor-pointer transition-colors ${
                  activeEyedropperTarget === 'curlColor'
                    ? 'bg-[#0078d7] text-white border-[#0078d7]'
                    : isDark
                    ? 'bg-[#4d5056] hover:bg-[#5c6068] border-[#6a6e77] text-zinc-200'
                    : 'bg-white hover:bg-[#e5f1fb] border-[#adadad] text-zinc-700'
                }`}
              >
                <Pipette className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Background Color */}
          <div>
            <div className={`text-[11px] mb-1 ${isDark ? 'text-zinc-300' : 'text-zinc-800'}`}>
              Background Color
            </div>
            <div className="flex items-center gap-2">
              <label
                title="Pick Background Color"
                className={`flex items-center h-[24px] border px-1 gap-1 cursor-pointer ${inputCls}`}
              >
                <span
                  className="w-9 h-4 border border-black/25 inline-block"
                  style={{ backgroundColor: safe.backgroundColor }}
                />
                <input
                  type="color"
                  value={safe.backgroundColor}
                  onChange={(e) => update({ backgroundColor: e.target.value })}
                  className="sr-only"
                />
                <ChevronDown className="w-3 h-3 opacity-70" />
              </label>
              <button
                type="button"
                onClick={() => void handleEyedropper('backgroundColor')}
                title="Sample Background Color"
                className={`w-6 h-6 flex items-center justify-center rounded border cursor-pointer transition-colors ${
                  activeEyedropperTarget === 'backgroundColor'
                    ? 'bg-[#0078d7] text-white border-[#0078d7]'
                    : isDark
                    ? 'bg-[#4d5056] hover:bg-[#5c6068] border-[#6a6e77] text-zinc-200'
                    : 'bg-white hover:bg-[#e5f1fb] border-[#adadad] text-zinc-700'
                }`}
              >
                <Pipette className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Width */}
          <SliderSpinner
            label="Width"
            value={safe.width}
            min={1}
            max={100}
            onChange={(v) => update({ width: v })}
            isDark={isDark}
            disabled={disabled}
          />

          {/* Height */}
          <SliderSpinner
            label="Height"
            value={safe.height}
            min={1}
            max={100}
            onChange={(v) => update({ height: v })}
            isDark={isDark}
            disabled={disabled}
          />

          {onRemovePageCurl && hasActivePageCurl && (
            <button
              type="button"
              onClick={onRemovePageCurl}
              className={`w-full py-1 rounded text-[10px] border cursor-pointer ${
                isDark
                  ? 'bg-[#565a62] hover:bg-zinc-700 text-zinc-300 border-zinc-700'
                  : 'bg-white hover:bg-zinc-100 text-zinc-700 border-zinc-300'
              }`}
            >
              Remove Page Curl
            </button>
          )}
        </div>
      )}
    </div>
  );
};

interface LivePageCurlSectionProps {
  canvas: fabric.Canvas | null;
  selectedObject: fabric.FabricObject | null;
  theme?: ThemeMode;
  defaultExpanded?: boolean;
  onRefresh?: () => void;
}

export const LivePageCurlSection: React.FC<LivePageCurlSectionProps> = ({
  canvas,
  selectedObject,
  theme = 'light',
  defaultExpanded,
  onRefresh,
}) => {
  const initial = extractTargetPageCurlForUi(selectedObject);
  const [params, setParams] = useState<PageCurlParams>(() =>
    initial.hasPageCurl ? initial.params : { ...DEFAULT_PAGE_CURL_PARAMS, enabled: false }
  );
  const [hasPageCurl, setHasPageCurl] = useState<boolean>(initial.hasPageCurl);
  const [eyedropperField, setEyedropperField] = useState<'curlColor' | 'backgroundColor' | null>(
    null
  );

  useEffect(() => {
    const next = extractTargetPageCurlForUi(selectedObject);
    setParams(next.hasPageCurl ? next.params : { ...DEFAULT_PAGE_CURL_PARAMS, enabled: false });
    setHasPageCurl(next.hasPageCurl);
    setEyedropperField(null);
  }, [selectedObject]);

  useEffect(() => {
    if (!eyedropperField || !canvas) return;
    const upperEl = canvas.upperCanvasEl;
    const lowerEl = canvas.lowerCanvasEl;
    if (!upperEl || !lowerEl) return;
    const prevCursor = upperEl.style.cursor;
    upperEl.style.cursor = 'crosshair';

    const onCanvasPick = (ev: MouseEvent) => {
      ev.preventDefault();
      ev.stopPropagation();
      const rect = lowerEl.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        const px = Math.max(
          0,
          Math.min(lowerEl.width - 1, Math.floor(((ev.clientX - rect.left) / rect.width) * lowerEl.width))
        );
        const py = Math.max(
          0,
          Math.min(lowerEl.height - 1, Math.floor(((ev.clientY - rect.top) / rect.height) * lowerEl.height))
        );
        const ctx = lowerEl.getContext('2d');
        if (ctx) {
          const d = ctx.getImageData(px, py, 1, 1).data;
          const sampledHex = rgbToHex(d[0], d[1], d[2]);
          const nextParams: PageCurlParams = {
            ...params,
            enabled: true,
            [eyedropperField]: sampledHex,
          };
          setParams(nextParams);
          setHasPageCurl(true);
          const target = canvas.getActiveObject() || selectedObject;
          if (target) {
            void applyPageCurlParamsToTarget(canvas, target, nextParams).then(() => onRefresh?.());
          }
        }
      }
      setEyedropperField(null);
    };

    upperEl.addEventListener('mousedown', onCanvasPick, true);
    return () => {
      upperEl.style.cursor = prevCursor;
      upperEl.removeEventListener('mousedown', onCanvasPick, true);
    };
  }, [eyedropperField, canvas, selectedObject, params, onRefresh]);

  const commitParams = async (next: PageCurlParams) => {
    setParams(next);
    setHasPageCurl(true);
    if (!canvas || !selectedObject) return;
    const activeTarget = canvas.getActiveObject() || selectedObject;
    await applyPageCurlParamsToTarget(canvas, activeTarget, next);
    onRefresh?.();
  };

  return (
    <PageCurlControlsPanel
      params={params}
      disabled={!selectedObject}
      hasActivePageCurl={hasPageCurl}
      onChange={(next) => {
        const toggledCheckboxOnly = next.enabled !== params.enabled;
        const resolved = toggledCheckboxOnly ? next : { ...next, enabled: true };
        void commitParams(resolved);
      }}
      onReset={() => void commitParams({ ...DEFAULT_PAGE_CURL_PARAMS })}
      onRemovePageCurl={async () => {
        if (!canvas || !selectedObject) return;
        const activeTarget = canvas.getActiveObject() || selectedObject;
        await removePageCurlFromTarget(canvas, activeTarget);
        setParams({ ...DEFAULT_PAGE_CURL_PARAMS });
        setHasPageCurl(false);
        onRefresh?.();
      }}
      activeEyedropperTarget={eyedropperField}
      onTriggerEyedropper={async (field) => {
        if (eyedropperField === field) {
          setEyedropperField(null);
          return;
        }
        const EyeDropperCtor = (window as any).EyeDropper;
        if (typeof EyeDropperCtor === 'function') {
          try {
            const res = await new EyeDropperCtor().open();
            if (res?.sRGBHex) {
              void commitParams({ ...params, [field]: res.sRGBHex } as PageCurlParams);
              return;
            }
          } catch {
            // Fall back to canvas sampler
          }
        }
        setEyedropperField(field);
      }}
      theme={theme}
      collapsible={true}
      defaultExpanded={defaultExpanded ?? initial.hasPageCurl}
    />
  );
};
