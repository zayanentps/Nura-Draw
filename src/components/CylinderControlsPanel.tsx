import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import * as fabric from 'fabric';
import { ChevronDown, ChevronUp, RotateCcw } from 'lucide-react';
import {
  CylinderMode,
  CylinderParams,
  DEFAULT_CYLINDER_PARAMS,
  applyCylinderParamsToTarget,
  applyCylinderToCanvas,
  extractTargetCylinderForUi,
  removeCylinderFromTarget,
  sanitizeCylinderParams,
} from '../utils/cylinderHelpers';
import { ThemeMode } from '../types';

const PREVIEW_SIZE = 108;

function createCheckerboardSource(size: number, cells = 9): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const cell = size / cells;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, size, size);
  ctx.fillStyle = '#000000';
  for (let r = 0; r < cells; r++) {
    for (let col = 0; col < cells; col++) {
      if ((r + col) % 2 === 1) {
        ctx.fillRect(col * cell, r * cell, cell, cell);
      }
    }
  }
  return c;
}

interface CylinderControlsPanelProps {
  params: CylinderParams;
  onChange: (next: CylinderParams) => void;
  onReset?: () => void;
  theme?: ThemeMode;
  collapsible?: boolean;
  defaultExpanded?: boolean;
  disabled?: boolean;
  onRemoveCylinder?: () => void;
  hasActiveCylinder?: boolean;
}

export const CylinderControlsPanel: React.FC<CylinderControlsPanelProps> = ({
  params,
  onChange,
  onReset,
  theme = 'light',
  collapsible = true,
  defaultExpanded = true,
  disabled = false,
  onRemoveCylinder,
  hasActiveCylinder = false,
}) => {
  const isDark = theme === 'dark';
  const [expanded, setExpanded] = useState(defaultExpanded);
  const radioGroupName = useId();
  const checkerPreviewRef = useRef<HTMLCanvasElement | null>(null);
  const checkerSource = useMemo(() => createCheckerboardSource(PREVIEW_SIZE, 9), []);

  const safe = sanitizeCylinderParams(params);

  const update = (patch: Partial<CylinderParams>) => {
    onChange(sanitizeCylinderParams({ ...safe, ...patch }));
  };

  useEffect(() => {
    const outEl = checkerPreviewRef.current;
    if (!outEl) return;
    const warped = applyCylinderToCanvas(checkerSource, safe, { applyShading: false });
    const ctx = outEl.getContext('2d');
    if (!ctx) return;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, PREVIEW_SIZE, PREVIEW_SIZE);
    ctx.drawImage(warped, 0, 0);
  }, [checkerSource, safe.enabled, safe.mode, safe.percentage]);

  const inputCls = isDark
    ? 'bg-[#3e4147] border-[#686c75] text-zinc-100'
    : 'bg-white border-[#adadad] text-[#111]';
  const stepBtnCls = isDark
    ? 'bg-[#4f535b] hover:bg-[#5e636d] border-[#686c75] text-zinc-200'
    : 'bg-[#e6e6e6] hover:bg-[#d8d8d8] border-[#adadad] text-zinc-700';
  const mutedTextCls = isDark ? 'text-zinc-300' : 'text-zinc-700';

  return (
    <div className={`text-[12px] select-none ${disabled ? 'opacity-60 pointer-events-none' : ''}`}>
      {/* Header matching ▲ Cylinder   ↻  ☑ */}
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
          <span>Cylinder</span>
        </button>

        <div className="flex items-center gap-2">
          <button
            type="button"
            title="Reset Cylinder parameters"
            onClick={() => {
              if (onReset) onReset();
              else onChange({ ...DEFAULT_CYLINDER_PARAMS });
            }}
            className={`p-0.5 rounded hover:bg-black/10 dark:hover:bg-white/10 transition-colors cursor-pointer ${mutedTextCls}`}
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
          <input
            type="checkbox"
            title="Enable / Preview Cylinder"
            checked={safe.enabled}
            onChange={(e) => update({ enabled: e.target.checked })}
            className="w-3.5 h-3.5 accent-[#0078d7] cursor-pointer"
          />
        </div>
      </div>

      {(!collapsible || expanded) && (
        <div className="space-y-3 pl-0.5">
          {/* Live checkerboard cylinder preview */}
          <div className="flex items-center justify-center py-1">
            <canvas
              ref={checkerPreviewRef}
              width={PREVIEW_SIZE}
              height={PREVIEW_SIZE}
              className={`border ${isDark ? 'border-[#646870] bg-white' : 'border-[#d4d4d4] bg-white'}`}
            />
          </div>

          {/* Cylinder Modes */}
          <div>
            <div className={`text-[11px] mb-1.5 ${isDark ? 'text-zinc-300' : 'text-zinc-800'}`}>
              Cylinder Modes
            </div>
            <div className="space-y-1">
              {(
                [
                  { id: 'horizontal', first: 'H', rest: 'orizontal' },
                  { id: 'vertical', first: 'V', rest: 'ertical' },
                ] as { id: CylinderMode; first: string; rest: string }[]
              ).map((opt) => (
                <label
                  key={opt.id}
                  className="flex items-center gap-2 cursor-pointer text-[12px]"
                >
                  <input
                    type="radio"
                    name={`cylinder-mode-${radioGroupName}`}
                    checked={safe.mode === opt.id}
                    onChange={() => update({ mode: opt.id })}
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

          {/* Percentage */}
          <div>
            <div className={`text-[11px] mb-1 ${isDark ? 'text-zinc-300' : 'text-zinc-800'}`}>
              Percentage
            </div>
            <div className="flex items-center gap-2">
              <input
                type="range"
                min={-100}
                max={100}
                step={1}
                value={safe.percentage}
                onChange={(e) => update({ percentage: Number(e.target.value) })}
                className="flex-1 accent-[#0078d7] cursor-pointer"
              />
              <div className="inline-flex items-stretch h-[24px] shrink-0">
                <input
                  type="number"
                  min={-100}
                  max={100}
                  step={1}
                  value={safe.percentage}
                  onChange={(e) => {
                    if (e.target.value === '' || e.target.value === '-') return;
                    const v = Number(e.target.value);
                    if (Number.isFinite(v)) update({ percentage: v });
                  }}
                  className={`w-[48px] h-full px-1.5 border text-[12px] outline-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none ${inputCls}`}
                />
                <div className="flex flex-col w-[16px] h-full">
                  <button
                    type="button"
                    aria-label="Increase Percentage"
                    onClick={() => update({ percentage: safe.percentage + 1 })}
                    className={`flex-1 flex items-center justify-center border-t border-r cursor-pointer ${stepBtnCls}`}
                  >
                    <ChevronUp className="w-2.5 h-2.5" />
                  </button>
                  <button
                    type="button"
                    aria-label="Decrease Percentage"
                    onClick={() => update({ percentage: safe.percentage - 1 })}
                    className={`flex-1 flex items-center justify-center border-t border-r border-b cursor-pointer ${stepBtnCls}`}
                  >
                    <ChevronDown className="w-2.5 h-2.5" />
                  </button>
                </div>
              </div>
            </div>
          </div>

          {onRemoveCylinder && hasActiveCylinder && (
            <button
              type="button"
              onClick={onRemoveCylinder}
              className={`w-full py-1 rounded text-[10px] border cursor-pointer ${
                isDark
                  ? 'bg-[#565a62] hover:bg-zinc-700 text-zinc-300 border-zinc-700'
                  : 'bg-white hover:bg-zinc-100 text-zinc-700 border-zinc-300'
              }`}
            >
              Remove Cylinder
            </button>
          )}
        </div>
      )}
    </div>
  );
};

interface LiveCylinderSectionProps {
  canvas: fabric.Canvas | null;
  selectedObject: fabric.FabricObject | null;
  theme?: ThemeMode;
  defaultExpanded?: boolean;
  onRefresh?: () => void;
}

export const LiveCylinderSection: React.FC<LiveCylinderSectionProps> = ({
  canvas,
  selectedObject,
  theme = 'light',
  defaultExpanded,
  onRefresh,
}) => {
  const initial = extractTargetCylinderForUi(selectedObject);
  const [params, setParams] = useState<CylinderParams>(() =>
    initial.hasCylinder ? initial.params : { ...DEFAULT_CYLINDER_PARAMS, enabled: false }
  );
  const [hasCylinder, setHasCylinder] = useState<boolean>(initial.hasCylinder);

  useEffect(() => {
    const next = extractTargetCylinderForUi(selectedObject);
    setParams(next.hasCylinder ? next.params : { ...DEFAULT_CYLINDER_PARAMS, enabled: false });
    setHasCylinder(next.hasCylinder);
  }, [selectedObject]);

  const commitParams = async (next: CylinderParams) => {
    setParams(next);
    setHasCylinder(true);
    if (!canvas || !selectedObject) return;
    const activeTarget = canvas.getActiveObject() || selectedObject;
    await applyCylinderParamsToTarget(canvas, activeTarget, next);
    onRefresh?.();
  };

  return (
    <CylinderControlsPanel
      params={params}
      disabled={!selectedObject}
      hasActiveCylinder={hasCylinder}
      onChange={(next) => {
        const toggledCheckboxOnly = next.enabled !== params.enabled;
        const resolved = toggledCheckboxOnly ? next : { ...next, enabled: true };
        void commitParams(resolved);
      }}
      onReset={() => void commitParams({ ...DEFAULT_CYLINDER_PARAMS })}
      onRemoveCylinder={async () => {
        if (!canvas || !selectedObject) return;
        const activeTarget = canvas.getActiveObject() || selectedObject;
        await removeCylinderFromTarget(canvas, activeTarget);
        setParams({ ...DEFAULT_CYLINDER_PARAMS });
        setHasCylinder(false);
        onRefresh?.();
      }}
      theme={theme}
      collapsible={true}
      defaultExpanded={defaultExpanded ?? initial.hasCylinder}
    />
  );
};
