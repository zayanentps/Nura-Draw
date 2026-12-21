import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import * as fabric from 'fabric';
import { ChevronDown, ChevronUp, RotateCcw } from 'lucide-react';
import {
  DEFAULT_ZIG_ZAG_PARAMS,
  ZigZagOptimize,
  ZigZagParams,
  ZigZagType,
  applyZigZagParamsToTarget,
  applyZigZagToCanvas,
  extractTargetZigZagForUi,
  removeZigZagFromTarget,
  sanitizeZigZagParams,
} from '../utils/zigZagHelpers';
import { ThemeMode } from '../types';

const PREVIEW_SIZE = 108;

function createWireframeGridSource(size: number, cells = 9): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, size, size);
  ctx.strokeStyle = '#737373';
  ctx.lineWidth = 1.2;
  const step = (size - 2) / cells;
  ctx.beginPath();
  for (let i = 0; i <= cells; i++) {
    const pos = Math.round(1 + i * step) + 0.5;
    ctx.moveTo(pos, 0);
    ctx.lineTo(pos, size);
    ctx.moveTo(0, pos);
    ctx.lineTo(size, pos);
  }
  ctx.stroke();
  return c;
}

const CenterPickerIcon: React.FC<{ isDark: boolean }> = ({ isDark }) => {
  const stroke = isDark ? '#e4e4e7' : '#27272a';
  const fill = isDark ? '#e4e4e7' : '#27272a';
  return (
    <svg width="20" height="20" viewBox="0 0 20 20" className="block pointer-events-none">
      <line x1="8" y1="2" x2="8" y2="12" stroke={stroke} strokeWidth="1.2" />
      <line x1="3" y1="7" x2="13" y2="7" stroke={stroke} strokeWidth="1.2" />
      <polygon
        points="9.5,9 9.5,17 11.7,14.8 13.5,18.2 14.9,17.5 13.1,14.1 16,14.1"
        fill={fill}
        stroke={isDark ? '#18181b' : '#ffffff'}
        strokeWidth="0.6"
        strokeLinejoin="round"
      />
    </svg>
  );
};

interface SliderSpinnerProps {
  label: string;
  value: number;
  min: number;
  max: number;
  onChange: (next: number) => void;
  isDark: boolean;
  disabled?: boolean;
}

const SliderSpinner: React.FC<SliderSpinnerProps> = ({
  label,
  value,
  min,
  max,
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
              if (e.target.value === '' || e.target.value === '-') return;
              const v = Number(e.target.value);
              if (Number.isFinite(v)) onChange(v);
            }}
            className={`w-[48px] h-full px-1.5 border text-[12px] outline-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none ${inputCls}`}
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

interface ZigZagControlsPanelProps {
  params: ZigZagParams;
  onChange: (next: ZigZagParams) => void;
  onReset?: () => void;
  theme?: ThemeMode;
  collapsible?: boolean;
  defaultExpanded?: boolean;
  disabled?: boolean;
  centerPickActive?: boolean;
  onToggleCenterPick?: () => void;
  onRemoveZigZag?: () => void;
  hasActiveZigZag?: boolean;
}

export const ZigZagControlsPanel: React.FC<ZigZagControlsPanelProps> = ({
  params,
  onChange,
  onReset,
  theme = 'light',
  collapsible = true,
  defaultExpanded = true,
  disabled = false,
  centerPickActive = false,
  onToggleCenterPick,
  onRemoveZigZag,
  hasActiveZigZag = false,
}) => {
  const isDark = theme === 'dark';
  const [expanded, setExpanded] = useState(defaultExpanded);
  const [localPickMode, setLocalPickMode] = useState(false);
  const groupId = useId();
  const gridPreviewRef = useRef<HTMLCanvasElement | null>(null);
  const gridSource = useMemo(() => createWireframeGridSource(PREVIEW_SIZE, 9), []);

  const isPicking = onToggleCenterPick ? centerPickActive : localPickMode;
  const safe = sanitizeZigZagParams(params);

  const update = (patch: Partial<ZigZagParams>) => {
    onChange(sanitizeZigZagParams({ ...safe, ...patch }));
  };

  useEffect(() => {
    const outEl = gridPreviewRef.current;
    if (!outEl) return;
    const warped = applyZigZagToCanvas(gridSource, safe);
    const ctx = outEl.getContext('2d');
    if (!ctx) return;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, PREVIEW_SIZE, PREVIEW_SIZE);
    ctx.drawImage(warped, 0, 0);

    const movedCenter =
      Math.abs(safe.centerX - 0.5) > 0.01 || Math.abs(safe.centerY - 0.5) > 0.01;
    if (isPicking || movedCenter) {
      const px = safe.centerX * PREVIEW_SIZE;
      const py = safe.centerY * PREVIEW_SIZE;
      ctx.save();
      ctx.strokeStyle = '#0078d7';
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      ctx.moveTo(px - 6, py);
      ctx.lineTo(px + 6, py);
      ctx.moveTo(px, py - 6);
      ctx.lineTo(px, py + 6);
      ctx.stroke();
      ctx.restore();
    }
  }, [
    gridSource,
    safe.enabled,
    safe.type,
    safe.optimize,
    safe.waves,
    safe.strength,
    safe.centerX,
    safe.centerY,
    isPicking,
  ]);

  const handleGridPointer = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (disabled) return;
    const el = gridPreviewRef.current;
    if (!el) return;
    const updateFromClient = (clientX: number, clientY: number) => {
      const rect = el.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const nx = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
      const ny = Math.max(0, Math.min(1, (clientY - rect.top) / rect.height));
      update({ centerX: nx, centerY: ny });
    };
    updateFromClient(e.clientX, e.clientY);

    const onMove = (ev: PointerEvent) => updateFromClient(ev.clientX, ev.clientY);
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      if (!onToggleCenterPick) setLocalPickMode(false);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const mutedTextCls = isDark ? 'text-zinc-300' : 'text-zinc-700';

  return (
    <div className={`text-[12px] select-none ${disabled ? 'opacity-60 pointer-events-none' : ''}`}>
      {/* Header matching ▲ Zig Zag   ↻  ☑ */}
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
          <span>Zig Zag</span>
        </button>

        <div className="flex items-center gap-2">
          <button
            type="button"
            title="Reset Zig Zag parameters"
            onClick={() => {
              if (onReset) onReset();
              else onChange({ ...DEFAULT_ZIG_ZAG_PARAMS });
            }}
            className={`p-0.5 rounded hover:bg-black/10 dark:hover:bg-white/10 transition-colors cursor-pointer ${mutedTextCls}`}
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
          <input
            type="checkbox"
            title="Enable / Preview Zig Zag"
            checked={safe.enabled}
            onChange={(e) => update({ enabled: e.target.checked })}
            className="w-3.5 h-3.5 accent-[#0078d7] cursor-pointer"
          />
        </div>
      </div>

      {(!collapsible || expanded) && (
        <div className="space-y-3 pl-0.5">
          {/* Live wireframe grid preview + center picker */}
          <div className="flex flex-col items-center gap-1.5 pt-0.5">
            <canvas
              ref={gridPreviewRef}
              width={PREVIEW_SIZE}
              height={PREVIEW_SIZE}
              onPointerDown={handleGridPointer}
              title="Click or drag to reposition Zig Zag center"
              className={`border cursor-crosshair ${
                isPicking
                  ? 'border-[#0078d7]'
                  : isDark
                  ? 'border-[#646870] bg-white'
                  : 'border-[#d4d4d4] bg-white'
              }`}
            />
            <button
              type="button"
              title="Pick Zig Zag center point"
              onClick={() => {
                if (onToggleCenterPick) onToggleCenterPick();
                else setLocalPickMode((prev) => !prev);
              }}
              className={`w-7 h-7 flex items-center justify-center rounded border cursor-pointer transition-colors ${
                isPicking
                  ? 'bg-[#0078d7]/15 border-[#0078d7]'
                  : isDark
                  ? 'border-transparent hover:bg-white/10'
                  : 'border-transparent hover:bg-black/5'
              }`}
            >
              <CenterPickerIcon isDark={isDark} />
            </button>
          </div>

          {/* Type */}
          <div>
            <div className={`text-[11px] mb-1.5 ${isDark ? 'text-zinc-300' : 'text-zinc-800'}`}>
              Type
            </div>
            <div className="space-y-1">
              {(
                [
                  { id: 'pond_ripples', first: 'P', rest: 'ond Ripples' },
                  { id: 'out_from_center', first: 'O', rest: 'ut from center' },
                  { id: 'around_center', first: 'A', rest: 'round center' },
                ] as { id: ZigZagType; first: string; rest: string }[]
              ).map((opt) => (
                <label
                  key={opt.id}
                  className="flex items-center gap-2 cursor-pointer text-[12px]"
                >
                  <input
                    type="radio"
                    name={`zigzag-type-${groupId}`}
                    checked={safe.type === opt.id}
                    onChange={() => update({ type: opt.id })}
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

          {/* Optimize */}
          <div>
            <div className={`text-[11px] mb-1.5 ${isDark ? 'text-zinc-300' : 'text-zinc-800'}`}>
              Optimize
            </div>
            <div className="space-y-1">
              {(
                [
                  { id: 'speed', first: 'S', rest: 'peed' },
                  { id: 'quality', first: 'Q', rest: 'uality' },
                ] as { id: ZigZagOptimize; first: string; rest: string }[]
              ).map((opt) => (
                <label
                  key={opt.id}
                  className="flex items-center gap-2 cursor-pointer text-[12px]"
                >
                  <input
                    type="radio"
                    name={`zigzag-opt-${groupId}`}
                    checked={safe.optimize === opt.id}
                    onChange={() => update({ optimize: opt.id })}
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

          {/* Waves */}
          <SliderSpinner
            label="Waves"
            value={safe.waves}
            min={0}
            max={100}
            onChange={(v) => update({ waves: v })}
            isDark={isDark}
            disabled={disabled}
          />

          {/* Strength */}
          <SliderSpinner
            label="Strength"
            value={safe.strength}
            min={-100}
            max={100}
            onChange={(v) => update({ strength: v })}
            isDark={isDark}
            disabled={disabled}
          />

          {onRemoveZigZag && hasActiveZigZag && (
            <button
              type="button"
              onClick={onRemoveZigZag}
              className={`w-full py-1 rounded text-[10px] border cursor-pointer ${
                isDark
                  ? 'bg-[#565a62] hover:bg-zinc-700 text-zinc-300 border-zinc-700'
                  : 'bg-white hover:bg-zinc-100 text-zinc-700 border-zinc-300'
              }`}
            >
              Remove Zig Zag
            </button>
          )}
        </div>
      )}
    </div>
  );
};

interface LiveZigZagSectionProps {
  canvas: fabric.Canvas | null;
  selectedObject: fabric.FabricObject | null;
  theme?: ThemeMode;
  defaultExpanded?: boolean;
  onRefresh?: () => void;
}

export const LiveZigZagSection: React.FC<LiveZigZagSectionProps> = ({
  canvas,
  selectedObject,
  theme = 'light',
  defaultExpanded,
  onRefresh,
}) => {
  const initial = extractTargetZigZagForUi(selectedObject);
  const [params, setParams] = useState<ZigZagParams>(() =>
    initial.hasZigZag ? initial.params : { ...DEFAULT_ZIG_ZAG_PARAMS, enabled: false }
  );
  const [hasZigZag, setHasZigZag] = useState<boolean>(initial.hasZigZag);
  const [pickingCenter, setPickingCenter] = useState(false);

  useEffect(() => {
    const next = extractTargetZigZagForUi(selectedObject);
    setParams(next.hasZigZag ? next.params : { ...DEFAULT_ZIG_ZAG_PARAMS, enabled: false });
    setHasZigZag(next.hasZigZag);
    setPickingCenter(false);
  }, [selectedObject]);

  useEffect(() => {
    if (!pickingCenter || !canvas || !selectedObject) return;
    const upperEl = canvas.upperCanvasEl;
    if (!upperEl) return;
    const prevCursor = upperEl.style.cursor;
    upperEl.style.cursor = 'crosshair';

    const onCanvasClick = (ev: MouseEvent) => {
      ev.preventDefault();
      ev.stopPropagation();
      const target = canvas.getActiveObject() || selectedObject;
      if (target) {
        const pt = canvas.getScenePoint(ev);
        const bound = target.getBoundingRect();
        if (bound.width > 0 && bound.height > 0) {
          const nx = Math.max(0, Math.min(1, (pt.x - bound.left) / bound.width));
          const ny = Math.max(0, Math.min(1, (pt.y - bound.top) / bound.height));
          const nextParams: ZigZagParams = {
            ...params,
            enabled: true,
            centerX: nx,
            centerY: ny,
          };
          setParams(nextParams);
          setHasZigZag(true);
          void applyZigZagParamsToTarget(canvas, target, nextParams).then(() => onRefresh?.());
        }
      }
      setPickingCenter(false);
    };

    upperEl.addEventListener('mousedown', onCanvasClick, true);
    return () => {
      upperEl.style.cursor = prevCursor;
      upperEl.removeEventListener('mousedown', onCanvasClick, true);
    };
  }, [pickingCenter, canvas, selectedObject, params, onRefresh]);

  const commitParams = async (next: ZigZagParams) => {
    setParams(next);
    setHasZigZag(true);
    if (!canvas || !selectedObject) return;
    const activeTarget = canvas.getActiveObject() || selectedObject;
    await applyZigZagParamsToTarget(canvas, activeTarget, next);
    onRefresh?.();
  };

  return (
    <ZigZagControlsPanel
      params={params}
      disabled={!selectedObject}
      hasActiveZigZag={hasZigZag}
      centerPickActive={pickingCenter}
      onToggleCenterPick={() => setPickingCenter((prev) => !prev)}
      onChange={(next) => {
        const toggledCheckboxOnly = next.enabled !== params.enabled;
        const resolved = toggledCheckboxOnly ? next : { ...next, enabled: true };
        void commitParams(resolved);
      }}
      onReset={() => void commitParams({ ...DEFAULT_ZIG_ZAG_PARAMS })}
      onRemoveZigZag={async () => {
        if (!canvas || !selectedObject) return;
        const activeTarget = canvas.getActiveObject() || selectedObject;
        await removeZigZagFromTarget(canvas, activeTarget);
        setParams({ ...DEFAULT_ZIG_ZAG_PARAMS });
        setHasZigZag(false);
        onRefresh?.();
      }}
      theme={theme}
      collapsible={true}
      defaultExpanded={defaultExpanded ?? initial.hasZigZag}
    />
  );
};
