import React, { useEffect, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Eye,
  EyeOff,
  Link2,
  Lock,
  RotateCcw,
  Trash2,
  Unlock,
  Unlink2,
  X,
} from 'lucide-react';
import {
  ConvertMode3D,
  ConvertibleShapeData,
  InsetMode,
  Material3DConfig,
  MaterialPresetId,
  OutlinerTabId,
  SceneObjectSummary,
  SceneUnitId,
  ShapeFontFamily,
  ShapeOrientation,
} from '../types/three3d';
import {
  MATERIAL_PRESETS,
  MATERIAL_PRESET_ORDER,
} from '../utils/threeMaterials';
import { getPrimitiveSegmentSpec } from '../utils/threeModifiers';
import {
  CadBackTo2DIcon,
  CadCloneIcon,
  CadConvertTo3DIcon,
  CadFloorIcon,
  CadMaterialIcon,
  CadOutlinerIcon,
  CadPropertiesIcon,
  CadStackIcon,
  renderConvertibleShapeIcon,
} from './Cad3DIcons';

const UNIT_FACTORS: Record<SceneUnitId, { label: string; factor: number; step: number }> = {
  mm: { label: 'mm', factor: 1000, step: 10 },
  cm: { label: 'cm', factor: 100, step: 1 },
  m: { label: 'm', factor: 1, step: 0.1 },
  in: { label: 'in', factor: 39.37, step: 0.5 },
  ft: { label: 'ft', factor: 3.281, step: 0.25 },
};

interface Studio3DPropertyDockerProps {
  isDark: boolean;
  open: boolean;
  onToggleOpen: () => void;
  selectedObject: SceneObjectSummary | null;
  sceneUnit: SceneUnitId;
  objectCount: number;
  onUpdateConvertibleShape: (id: string, patch: Partial<ConvertibleShapeData>) => void;
  onConvertShapeMode: (id: string, convertTo3D: boolean) => void;
  onRenameObject: (id: string, name: string) => void;
  onToggleVisibility: (id: string) => void;
  onToggleLock: (id: string) => void;
  onDuplicateObject: (id: string) => void;
  onDeleteObject: (id: string) => void;
  onUpdateTransformNumeric: (kind: 'pos' | 'rot' | 'scale', axisIdx: 0 | 1 | 2, val: number) => void;
  onUpdateDimensionNumeric: (axisIdx: 0 | 1 | 2 | 'xz' | 'xyz', targetDim: number, uniform?: boolean) => void;
  onUpdateBoxRadius?: (id: string, radiusMeters: number) => void;
  onUpdateObjectSegments?: (id: string, segmentsH: number, segmentsV: number) => void;
  onResetTransform: () => void;
  onDropToFloor: () => void;
  onApplyMaterialPreset: (presetId: MaterialPresetId) => void;
  onUpdateMaterialConfig: (patch: Partial<Material3DConfig>) => void;
  onOpenOutliner: (tab?: OutlinerTabId) => void;
  onOpenMaterialEditor?: () => void;
  onOpenModifiersPopover?: () => void;
  activeInset?: {
    amount: number;
    mode: InsetMode;
    depth: number;
    faceCount: number;
    objectName: string;
  } | null;
  onChangeInset?: (patch: { amount?: number; mode?: InsetMode; depth?: number }) => void;
  onApplyInset?: () => void;
  onCancelInset?: () => void;
  activeExtrude?: {
    amount: number;
    faceCount: number;
    objectName: string;
  } | null;
  onChangeExtrude?: (patch: { amount?: number }) => void;
  onApplyExtrude?: () => void;
  onCancelExtrude?: () => void;
}

interface PropSliderProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  unit?: string;
  allowUnboundedMax?: boolean;
  isDark: boolean;
  onChange: (val: number) => void;
}

const PropSlider: React.FC<PropSliderProps> = ({
  label,
  value,
  min,
  max,
  step,
  unit = '',
  allowUnboundedMax = false,
  isDark,
  onChange,
}) => {
  const numClass = isDark
    ? 'bg-[#1a1d24] border-[#3b4252] text-zinc-100'
    : 'bg-white border-slate-300 text-slate-900';
  const decimals = step >= 1 ? 0 : step >= 0.1 ? 2 : 3;
  const formatted = Number.isFinite(value) ? String(Number(value.toFixed(decimals))) : '0';
  const [focused, setFocused] = useState(false);
  const [draft, setDraft] = useState(formatted);
  const [trackMax, setTrackMax] = useState(() =>
    allowUnboundedMax
      ? Math.max(max, Math.ceil((Number.isFinite(value) ? value : max) * 1.25))
      : max
  );
  const draggingRangeRef = React.useRef(false);

  useEffect(() => {
    if (!focused) setDraft(formatted);
  }, [formatted, focused]);

  useEffect(() => {
    if (!allowUnboundedMax) {
      setTrackMax(max);
      return;
    }
    if (!draggingRangeRef.current && Number.isFinite(value)) {
      if (value > trackMax) {
        setTrackMax(Math.ceil(value * 1.25));
      } else if (trackMax > max && value < max * 0.7) {
        setTrackMax(max);
      }
    }
  }, [allowUnboundedMax, max, value, trackMax]);

  const sliderMax = allowUnboundedMax ? Math.max(max, trackMax) : max;

  return (
    <div className="space-y-0.5">
      <div className="flex items-center justify-between gap-1 text-[10.5px]">
        <span className="opacity-75 truncate">{label}</span>
        <div className="flex items-center gap-0.5">
          <input
            type="number"
            value={focused ? draft : formatted}
            step={step}
            min={min}
            max={allowUnboundedMax ? undefined : max}
            onFocus={() => {
              setFocused(true);
              setDraft(formatted);
            }}
            onChange={(e) => {
              const raw = e.target.value;
              setDraft(raw);
              const parsed = parseFloat(raw);
              if (Number.isFinite(parsed)) {
                const nextVal = allowUnboundedMax
                  ? Math.max(min, parsed)
                  : Math.max(min, Math.min(max, parsed));
                if (allowUnboundedMax && nextVal > trackMax) {
                  setTrackMax(Math.ceil(nextVal * 1.25));
                }
                onChange(nextVal);
              }
            }}
            onBlur={() => {
              setFocused(false);
              const parsed = parseFloat(draft);
              if (Number.isFinite(parsed)) {
                const nextVal = allowUnboundedMax
                  ? Math.max(min, parsed)
                  : Math.max(min, Math.min(max, parsed));
                if (allowUnboundedMax && nextVal > trackMax) {
                  setTrackMax(Math.ceil(nextVal * 1.25));
                }
                onChange(nextVal);
              } else {
                setDraft(formatted);
              }
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.currentTarget.blur();
              } else if (e.key === 'Escape') {
                setDraft(formatted);
                setFocused(false);
                e.currentTarget.blur();
              }
            }}
            className={`w-[64px] px-1 py-0.5 text-[10.5px] rounded border text-right tabular-nums outline-none focus:border-[#2f72e0] ${numClass}`}
          />
          {unit && <span className="text-[9.5px] opacity-55 w-5">{unit}</span>}
        </div>
      </div>
      <input
        type="range"
        min={min}
        max={sliderMax}
        step={step}
        value={Math.max(min, Math.min(sliderMax, Number.isFinite(value) ? value : min))}
        onPointerDown={() => {
          draggingRangeRef.current = true;
        }}
        onPointerUp={() => {
          draggingRangeRef.current = false;
          if (allowUnboundedMax && Number.isFinite(value)) {
            if (value >= trackMax * 0.95) {
              setTrackMax(Math.ceil(value * 1.5));
            } else if (trackMax > max && value < max * 0.7) {
              setTrackMax(max);
            }
          }
        }}
        onBlur={() => {
          draggingRangeRef.current = false;
        }}
        onChange={(e) => onChange(parseFloat(e.target.value))}
        className="w-full h-1.5 accent-[#2f72e0] cursor-pointer"
      />
    </div>
  );
};

const DimensionInput: React.FC<{
  axisLabel: string;
  axisColorClass: string;
  value: number;
  step: number;
  disabled: boolean;
  inputBg: string;
  tooltip: string;
  onCommit: (nextVal: number) => void;
}> = ({ axisLabel, axisColorClass, value, step, disabled, inputBg, tooltip, onCommit }) => {
  const decimals = step >= 1 ? 1 : 2;
  const formatted = Number.isFinite(value) ? String(Number(value.toFixed(decimals))) : '0';
  const [focused, setFocused] = useState(false);
  const [draft, setDraft] = useState(formatted);

  useEffect(() => {
    if (!focused) {
      setDraft(formatted);
    }
  }, [formatted, focused]);

  const commitDraft = (raw: string) => {
    const parsed = parseFloat(raw);
    if (Number.isFinite(parsed) && parsed > 0) {
      onCommit(parsed);
    } else {
      setDraft(formatted);
    }
  };

  return (
    <label
      title={tooltip}
      className={`flex items-center rounded border overflow-hidden ${inputBg} ${
        disabled ? 'opacity-50' : ''
      }`}
    >
      <span className={`px-1 py-0.5 text-[9.5px] font-bold ${axisColorClass}`}>
        {axisLabel}
      </span>
      <input
        type="number"
        min={0.001}
        step={step}
        disabled={disabled}
        value={focused ? draft : formatted}
        onFocus={() => {
          setFocused(true);
          setDraft(formatted);
        }}
        onChange={(e) => {
          const raw = e.target.value;
          setDraft(raw);
          const parsed = parseFloat(raw);
          if (Number.isFinite(parsed) && parsed > 0) {
            onCommit(parsed);
          }
        }}
        onBlur={() => {
          setFocused(false);
          commitDraft(draft);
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
        className="w-full min-w-0 px-1 py-0.5 text-[10px] bg-transparent outline-none tabular-nums text-right disabled:cursor-not-allowed"
      />
    </label>
  );
};

export const Studio3DPropertyDocker: React.FC<Studio3DPropertyDockerProps> = ({
  isDark,
  open,
  onToggleOpen,
  selectedObject,
  sceneUnit,
  objectCount,
  onUpdateConvertibleShape,
  onConvertShapeMode,
  onRenameObject,
  onToggleVisibility,
  onToggleLock,
  onDuplicateObject,
  onDeleteObject,
  onUpdateTransformNumeric,
  onUpdateDimensionNumeric,
  onUpdateBoxRadius,
  onUpdateObjectSegments,
  onResetTransform,
  onDropToFloor,
  onApplyMaterialPreset,
  onUpdateMaterialConfig,
  onOpenOutliner,
  onOpenMaterialEditor,
  onOpenModifiersPopover,
  activeInset,
  onChangeInset,
  onApplyInset,
  onCancelInset,
  activeExtrude,
  onChangeExtrude,
  onApplyExtrude,
  onCancelExtrude,
}) => {
  const [nameDraft, setNameDraft] = useState(selectedObject?.name || '');
  const [lockDimensions, setLockDimensions] = useState(false);

  useEffect(() => {
    setNameDraft(selectedObject?.name || '');
  }, [selectedObject?.id, selectedObject?.name]);

  const unitInfo = UNIT_FACTORS[sceneUnit] || UNIT_FACTORS.m;

  const panelBg = isDark
    ? 'bg-[#21252e] border-[#384050] text-zinc-100'
    : 'bg-[#f4f6f9] border-[#cbd5e1] text-slate-900';
  const headerBg = isDark
    ? 'bg-[#1a1e26] border-[#343b49]'
    : 'bg-[#e6ebf2] border-[#cbd5e1]';
  const cardBg = isDark
    ? 'bg-[#282d38] border-[#3b4354]'
    : 'bg-white border-slate-200';
  const inputBg = isDark
    ? 'bg-[#1a1d24] border-[#3b4252] text-zinc-100'
    : 'bg-white border-slate-300 text-slate-900';
  const btnIdle = isDark
    ? 'bg-[#2a303c] border-[#404859] hover:bg-[#343c4b] text-zinc-200'
    : 'bg-white border-slate-300 hover:bg-slate-100 text-slate-800';
  const btnActive = 'bg-[#2f72e0]/20 border-[#2f72e0] font-semibold';

  // Collapsed slim vertical dock tab fixed on right edge
  if (!open) {
    return (
      <div
        className={`h-full w-8 shrink-0 border-l flex flex-col items-center py-2 gap-3 select-none z-20 ${panelBg}`}
      >
        <button
          type="button"
          onClick={onToggleOpen}
          title="Expand Properties Docker"
          className={`p-1 rounded border cursor-pointer ${btnIdle}`}
        >
          <ChevronLeft className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={onToggleOpen}
          className="flex flex-col items-center gap-2 cursor-pointer opacity-80 hover:opacity-100"
          title="Open Properties Docker"
        >
          <CadPropertiesIcon className="w-4 h-4" />
          <span
            className="text-[10px] font-semibold tracking-wider uppercase"
            style={{ writingMode: 'vertical-rl' }}
          >
            Properties
          </span>
        </button>
      </div>
    );
  }

  const cs = selectedObject?.convertibleShape || null;
  const mat = selectedObject?.materialConfig || null;

  const commitName = () => {
    if (!selectedObject) return;
    const trimmed = nameDraft.trim();
    if (trimmed && trimmed !== selectedObject.name) {
      onRenameObject(selectedObject.id, trimmed);
    } else {
      setNameDraft(selectedObject.name);
    }
  };

  return (
    <aside
      className={`h-full w-[280px] shrink-0 border-l flex flex-col select-none z-20 ${panelBg}`}
      aria-label="3D Object Properties Docker"
    >
      {/* Fixed Header */}
      <div className={`px-2.5 py-2 border-b flex items-center justify-between gap-2 shrink-0 ${headerBg}`}>
        <div className="flex items-center gap-1.5 min-w-0">
          <CadPropertiesIcon className="w-4 h-4 shrink-0" />
          <span className="text-[11.5px] font-bold tracking-tight truncate">
            Object Properties
          </span>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => onOpenOutliner('outliner')}
            title="Toggle Scene Outliner / Lights / Render"
            className={`px-1.5 py-0.5 rounded border text-[10px] flex items-center gap-1 cursor-pointer ${btnIdle}`}
          >
            <CadOutlinerIcon className="w-3.5 h-3.5 shrink-0" />
            <span>Scene</span>
          </button>
          <button
            type="button"
            onClick={onToggleOpen}
            title="Collapse Properties Docker"
            className={`p-0.5 rounded border cursor-pointer ${btnIdle}`}
          >
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Scrollable Body */}
      <div className="flex-1 overflow-y-auto p-2.5 space-y-2.5 text-[11px]">
        {!selectedObject ? (
          <div className={`rounded border p-3.5 text-center space-y-2 ${cardBg}`}>
            <div className="flex justify-center">
              <CadPropertiesIcon className="w-7 h-7 opacity-80" />
            </div>
            <div className="font-semibold text-[11.5px]">No Object Selected</div>
            <p className="text-[10.5px] opacity-70 leading-relaxed">
              Select any object in the viewport to inspect and edit its live properties here. Use the <b>Convertible Shapes</b> panel in the top ribbon to create new 2D→3D shapes.
            </p>
            <div className="text-[10px] opacity-60 pt-1.5 border-t border-current/10">
              {objectCount} {objectCount === 1 ? 'object' : 'objects'} in scene · Unit: {unitInfo.label}
            </div>
          </div>
        ) : (
          <>
            {/* 1. Selected Object Header & Quick Actions */}
            <div className={`rounded border p-2 space-y-2 ${cardBg}`}>
              <div className="flex items-center gap-1.5">
                {cs
                  ? renderConvertibleShapeIcon(cs.kind, 'w-4 h-4 shrink-0')
                  : <CadConvertTo3DIcon className="w-4 h-4 shrink-0" />}
                <input
                  type="text"
                  value={nameDraft}
                  onChange={(e) => setNameDraft(e.target.value)}
                  onBlur={commitName}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.currentTarget.blur();
                    }
                  }}
                  className={`flex-1 min-w-0 px-1.5 py-0.5 rounded border text-[11px] font-semibold outline-none focus:border-[#2f72e0] ${inputBg}`}
                />
              </div>

              <div className="flex items-center justify-between gap-1">
                <span
                  className={`px-1.5 py-0.5 rounded text-[9.5px] font-semibold uppercase tracking-wide ${
                    cs
                      ? cs.isConverted
                        ? 'bg-[#2f72e0]/20 text-sky-400 border border-[#2f72e0]/40'
                        : 'bg-amber-500/15 text-amber-500 border border-amber-500/35'
                      : isDark
                      ? 'bg-zinc-700/60 text-zinc-300'
                      : 'bg-slate-200 text-slate-700'
                  }`}
                >
                  {cs ? (cs.isConverted ? '3D Converted' : '2D Editable') : selectedObject.kind}
                </span>

                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => onDuplicateObject(selectedObject.id)}
                    title="Duplicate Object"
                    className={`p-1 rounded border cursor-pointer ${btnIdle}`}
                  >
                    <CadCloneIcon className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onToggleLock(selectedObject.id)}
                    title={selectedObject.locked ? 'Unlock Object' : 'Lock Object'}
                    className={`p-1 rounded border cursor-pointer ${btnIdle}`}
                  >
                    {selectedObject.locked ? (
                      <Lock className="w-3 h-3 text-amber-500" />
                    ) : (
                      <Unlock className="w-3 h-3 opacity-75" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => onToggleVisibility(selectedObject.id)}
                    title={selectedObject.visible ? 'Hide Object' : 'Show Object'}
                    className={`p-1 rounded border cursor-pointer ${btnIdle}`}
                  >
                    {selectedObject.visible ? (
                      <Eye className="w-3 h-3 text-sky-400" />
                    ) : (
                      <EyeOff className="w-3 h-3 opacity-55" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteObject(selectedObject.id)}
                    title="Delete Object"
                    className={`p-1 rounded border cursor-pointer hover:border-red-500 hover:text-red-500 ${btnIdle}`}
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              </div>
              <div className="text-[9.5px] opacity-55 flex justify-between tabular-nums">
                <span>Verts: {selectedObject.vertexCount}</span>
                <span>Tris: {selectedObject.triangleCount}</span>
              </div>
            </div>

            {/* 1b. LIVE ACTIVE INSET PROPERTIES (synced with floating right-side HUD) */}
            {activeInset && (() => {
              const insetStep =
                sceneUnit === 'mm'
                  ? 10
                  : sceneUnit === 'cm'
                    ? 1
                    : sceneUnit === 'in'
                      ? 0.25
                      : sceneUnit === 'ft'
                        ? 0.05
                        : 0.02;
              const insetDec =
                sceneUnit === 'mm' ? 0 : sceneUnit === 'cm' ? 1 : sceneUnit === 'm' ? 3 : 2;
              const dispVal = Number((activeInset.amount * unitInfo.factor).toFixed(insetDec));
              const dirLabel =
                Math.abs(activeInset.amount) < 0.0005
                  ? 'Zero'
                  : activeInset.amount < 0
                    ? 'Outside'
                    : 'Inside';
              return (
                <div
                  className={`rounded border p-2 space-y-1.5 ${
                    isDark
                      ? 'bg-cyan-500/10 border-cyan-500/50 text-zinc-100'
                      : 'bg-sky-50 border-[#0078d7]/60 text-slate-900'
                  }`}
                >
                  <div className="flex items-center justify-between text-[10px]">
                    <span className="font-bold uppercase tracking-wider text-cyan-500">
                      Active Inset · {dirLabel}
                    </span>
                    <span className="opacity-70 tabular-nums">
                      {activeInset.faceCount > 0 ? `${activeInset.faceCount} tris` : 'Select face'}
                    </span>
                  </div>
                  <div className="flex items-stretch gap-1">
                    <div
                      className={`flex-1 flex items-center rounded border px-1.5 ${inputBg}`}
                    >
                      <input
                        type="number"
                        step={insetStep}
                        value={dispVal}
                        onChange={(e) => {
                          const parsed = parseFloat(e.target.value);
                          if (Number.isFinite(parsed)) {
                            onChangeInset?.({ amount: parsed / unitInfo.factor });
                          }
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            onApplyInset?.();
                          } else if (e.key === 'Escape') {
                            e.preventDefault();
                            onCancelInset?.();
                          }
                        }}
                        className="w-full min-w-0 bg-transparent text-[11px] font-semibold tabular-nums outline-none py-1 text-right"
                      />
                      <span className="ml-1 text-[9.5px] opacity-60 shrink-0">{unitInfo.label}</span>
                    </div>
                    <div className="flex flex-col gap-[2px] shrink-0">
                      <button
                        type="button"
                        title="Step Up (Inside)"
                        onClick={() =>
                          onChangeInset?.({
                            amount: Math.round((activeInset.amount + insetStep / unitInfo.factor) * 1000) / 1000,
                          })
                        }
                        className={`w-6 h-[14px] flex items-center justify-center rounded border cursor-pointer ${btnIdle}`}
                      >
                        <ChevronUp className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        title="Step Down (Outside)"
                        onClick={() =>
                          onChangeInset?.({
                            amount: Math.round((activeInset.amount - insetStep / unitInfo.factor) * 1000) / 1000,
                          })
                        }
                        className={`w-6 h-[14px] flex items-center justify-center rounded border cursor-pointer ${btnIdle}`}
                      >
                        <ChevronDown className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => onChangeInset?.({ mode: 'boundary' })}
                      className={`flex-1 py-0.5 rounded border text-[9.5px] cursor-pointer ${
                        activeInset.mode === 'boundary'
                          ? 'bg-[#0078d7]/20 border-[#0078d7] font-semibold'
                          : btnIdle
                      }`}
                    >
                      Outer Boundary
                    </button>
                    <button
                      type="button"
                      onClick={() => onChangeInset?.({ mode: 'individual' })}
                      className={`flex-1 py-0.5 rounded border text-[9.5px] cursor-pointer ${
                        activeInset.mode === 'individual'
                          ? 'bg-[#0078d7]/20 border-[#0078d7] font-semibold'
                          : btnIdle
                      }`}
                    >
                      Individual
                    </button>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      disabled={activeInset.faceCount === 0}
                      onClick={() => onApplyInset?.()}
                      className="flex-1 py-1 rounded bg-[#0078d7] hover:bg-[#0063b1] text-white text-[10.5px] font-semibold flex items-center justify-center gap-1 disabled:opacity-40 cursor-pointer"
                    >
                      <Check className="w-3 h-3" />
                      <span>Apply Inset</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onCancelInset?.()}
                      className={`px-2 py-1 rounded border text-[10.5px] flex items-center gap-1 cursor-pointer ${btnIdle}`}
                    >
                      <X className="w-3 h-3" />
                      <span>Cancel</span>
                    </button>
                  </div>
                </div>
              );
            })()}

            {/* 1c. LIVE ACTIVE FACE EXTRUDE PROPERTIES (synced with floating right-side HUD) */}
            {activeExtrude && (() => {
              const extStep =
                sceneUnit === 'mm'
                  ? 10
                  : sceneUnit === 'cm'
                    ? 1
                    : sceneUnit === 'in'
                      ? 0.25
                      : sceneUnit === 'ft'
                        ? 0.05
                        : 0.05;
              const extDec =
                sceneUnit === 'mm' ? 0 : sceneUnit === 'cm' ? 1 : sceneUnit === 'm' ? 3 : 2;
              const dispVal = Number((activeExtrude.amount * unitInfo.factor).toFixed(extDec));
              const dirLabel =
                Math.abs(activeExtrude.amount) < 0.0005
                  ? 'Zero'
                  : activeExtrude.amount < 0
                    ? 'Inward'
                    : 'Outward';
              return (
                <div
                  className={`rounded border p-2 space-y-1.5 ${
                    isDark
                      ? 'bg-emerald-500/10 border-emerald-500/50 text-zinc-100'
                      : 'bg-emerald-50 border-emerald-600/60 text-slate-900'
                  }`}
                >
                  <div className="flex items-center justify-between text-[10px]">
                    <span className="font-bold uppercase tracking-wider text-emerald-500">
                      Face Extrude · {dirLabel}
                    </span>
                    <span className="opacity-70 tabular-nums">
                      {activeExtrude.faceCount > 0 ? `${activeExtrude.faceCount} tris` : 'Select face'}
                    </span>
                  </div>
                  <div className="flex items-stretch gap-1">
                    <div
                      className={`flex-1 flex items-center rounded border px-1.5 ${inputBg}`}
                    >
                      <input
                        type="number"
                        step={extStep}
                        value={dispVal}
                        onChange={(e) => {
                          const parsed = parseFloat(e.target.value);
                          if (Number.isFinite(parsed)) {
                            onChangeExtrude?.({ amount: parsed / unitInfo.factor });
                          }
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            onApplyExtrude?.();
                          } else if (e.key === 'Escape') {
                            e.preventDefault();
                            onCancelExtrude?.();
                          }
                        }}
                        className="w-full min-w-0 bg-transparent text-[11px] font-semibold tabular-nums outline-none py-1 text-right"
                      />
                      <span className="ml-1 text-[9.5px] opacity-60 shrink-0">{unitInfo.label}</span>
                    </div>
                    <div className="flex flex-col gap-[2px] shrink-0">
                      <button
                        type="button"
                        title="Step Up (Outward)"
                        onClick={() =>
                          onChangeExtrude?.({
                            amount: Math.round((activeExtrude.amount + extStep / unitInfo.factor) * 1000) / 1000,
                          })
                        }
                        className={`w-6 h-[14px] flex items-center justify-center rounded border cursor-pointer ${btnIdle}`}
                      >
                        <ChevronUp className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        title="Step Down (Inward Recess)"
                        onClick={() =>
                          onChangeExtrude?.({
                            amount: Math.round((activeExtrude.amount - extStep / unitInfo.factor) * 1000) / 1000,
                          })
                        }
                        className={`w-6 h-[14px] flex items-center justify-center rounded border cursor-pointer ${btnIdle}`}
                      >
                        <ChevronDown className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      disabled={activeExtrude.faceCount === 0}
                      onClick={() => onApplyExtrude?.()}
                      className="flex-1 py-1 rounded bg-emerald-600 hover:bg-emerald-500 text-white text-[10.5px] font-semibold flex items-center justify-center gap-1 disabled:opacity-40 cursor-pointer"
                    >
                      <Check className="w-3 h-3" />
                      <span>Apply Extrude</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onCancelExtrude?.()}
                      className={`px-2 py-1 rounded border text-[10.5px] flex items-center gap-1 cursor-pointer ${btnIdle}`}
                    >
                      <X className="w-3 h-3" />
                      <span>Cancel</span>
                    </button>
                  </div>
                </div>
              );
            })()}

            {/* 2. CONVERTIBLE SHAPE CONTROLS (Editable Before & After 3D Conversion) */}
            {cs && (
              <>
                <div className={`rounded border p-2 space-y-2 ${cardBg}`}>
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-bold uppercase tracking-wider opacity-75">
                      Convertible 2D ↔ 3D
                    </span>
                    <span className="text-[9.5px] opacity-60 capitalize">{cs.kind}</span>
                  </div>

                  {/* Primary Convert / Revert Button */}
                  {!cs.isConverted ? (
                    <button
                      type="button"
                      onClick={() => onConvertShapeMode(selectedObject.id, true)}
                      className="w-full py-1.5 px-2.5 rounded bg-[#2f72e0] hover:bg-[#2563eb] text-white font-semibold text-[11px] flex items-center justify-center gap-1.5 cursor-pointer shadow-sm"
                    >
                      <CadConvertTo3DIcon className="w-4 h-4 shrink-0" />
                      <span>Convert to 3D</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onConvertShapeMode(selectedObject.id, false)}
                      className={`w-full py-1.5 px-2.5 rounded border font-semibold text-[11px] flex items-center justify-center gap-1.5 cursor-pointer ${btnIdle}`}
                    >
                      <CadBackTo2DIcon className="w-4 h-4 shrink-0" />
                      <span>Revert to 2D Shape</span>
                    </button>
                  )}

                  {/* Orientation & Conversion Mode */}
                  <div className="grid grid-cols-2 gap-1.5 pt-0.5">
                    <div className="space-y-1">
                      <div className="text-[9.5px] opacity-65">Orientation</div>
                      <div className="grid grid-cols-2 gap-0.5">
                        {(['ground', 'upright'] as ShapeOrientation[]).map((ori) => (
                          <button
                            key={ori}
                            type="button"
                            onClick={() =>
                              onUpdateConvertibleShape(selectedObject.id, { orientation: ori })
                            }
                            className={`px-1 py-1 rounded border text-[9.5px] capitalize cursor-pointer ${
                              cs.orientation === ori ? btnActive : btnIdle
                            }`}
                          >
                            {ori === 'ground' ? 'Flat' : 'Stand'}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="space-y-1">
                      <div className="text-[9.5px] opacity-65">3D Method</div>
                      <div className="grid grid-cols-2 gap-0.5">
                        {(['extrude', 'revolve'] as ConvertMode3D[]).map((mode) => (
                          <button
                            key={mode}
                            type="button"
                            onClick={() =>
                              onUpdateConvertibleShape(selectedObject.id, { convertMode: mode })
                            }
                            className={`px-1 py-1 rounded border text-[9.5px] capitalize cursor-pointer ${
                              cs.convertMode === mode ? btnActive : btnIdle
                            }`}
                          >
                            {mode === 'extrude' ? 'Extrude' : 'Lathe'}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>

                {/* 2D Shape Geometry Parameters (ALWAYS live-editable before & after 3D conversion!) */}
                <div className={`rounded border p-2 space-y-2 ${cardBg}`}>
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-bold uppercase tracking-wider opacity-75">
                      Shape Properties
                    </span>
                    <span className="text-[9.5px] text-sky-400">Live Parametric</span>
                  </div>

                  {cs.kind === 'text' && (
                    <div className="space-y-2">
                      <div className="space-y-0.5">
                        <label className="text-[10px] opacity-70">Text Content</label>
                        <input
                          type="text"
                          value={cs.text}
                          maxLength={24}
                          onChange={(e) =>
                            onUpdateConvertibleShape(selectedObject.id, {
                              text: e.target.value,
                            })
                          }
                          placeholder="Type text..."
                          className={`w-full px-1.5 py-1 rounded border text-[11px] outline-none focus:border-[#2f72e0] ${inputBg}`}
                        />
                      </div>
                      <div className="flex items-center gap-1.5">
                        <select
                          value={cs.fontFamily}
                          onChange={(e) =>
                            onUpdateConvertibleShape(selectedObject.id, {
                              fontFamily: e.target.value as ShapeFontFamily,
                            })
                          }
                          className={`flex-1 px-1.5 py-1 rounded border text-[10.5px] ${inputBg}`}
                        >
                          <option value="sans-serif">Sans Serif</option>
                          <option value="serif">Serif</option>
                          <option value="monospace">Monospace</option>
                          <option value="Georgia">Georgia</option>
                          <option value="Impact">Impact</option>
                        </select>
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateConvertibleShape(selectedObject.id, {
                              fontBold: !cs.fontBold,
                            })
                          }
                          className={`px-2 py-1 rounded border text-[10.5px] font-bold cursor-pointer ${
                            cs.fontBold ? btnActive : btnIdle
                          }`}
                          title="Toggle Bold"
                        >
                          B
                        </button>
                      </div>
                      <PropSlider
                        label="Font Size"
                        value={cs.fontSize}
                        min={0.35}
                        max={3.0}
                        step={0.05}
                        isDark={isDark}
                        onChange={(v) =>
                          onUpdateConvertibleShape(selectedObject.id, { fontSize: v })
                        }
                      />
                      <PropSlider
                        label="Letter Spacing"
                        value={cs.letterSpacing}
                        min={-0.05}
                        max={0.4}
                        step={0.01}
                        isDark={isDark}
                        onChange={(v) =>
                          onUpdateConvertibleShape(selectedObject.id, { letterSpacing: v })
                        }
                      />
                    </div>
                  )}

                  {cs.kind === 'line' && (
                    <>
                      <PropSlider
                        label="Length"
                        value={cs.lineLength}
                        min={0.4}
                        max={8}
                        step={0.05}
                        isDark={isDark}
                        onChange={(v) =>
                          onUpdateConvertibleShape(selectedObject.id, { lineLength: v })
                        }
                      />
                      <PropSlider
                        label="Thickness"
                        value={cs.lineThickness}
                        min={0.05}
                        max={1.0}
                        step={0.01}
                        isDark={isDark}
                        onChange={(v) =>
                          onUpdateConvertibleShape(selectedObject.id, { lineThickness: v })
                        }
                      />
                      <PropSlider
                        label="Curve Bend"
                        value={cs.lineCurve}
                        min={-2.5}
                        max={2.5}
                        step={0.05}
                        isDark={isDark}
                        onChange={(v) =>
                          onUpdateConvertibleShape(selectedObject.id, { lineCurve: v })
                        }
                      />
                    </>
                  )}

                  {(cs.kind === 'rectangle' || cs.kind === 'ellipse' || cs.kind === 'arrow') && (
                    <>
                      <PropSlider
                        label={cs.kind === 'arrow' ? 'Total Length' : 'Width'}
                        value={cs.width}
                        min={0.3}
                        max={8}
                        step={0.05}
                        isDark={isDark}
                        onChange={(v) =>
                          onUpdateConvertibleShape(selectedObject.id, { width: v })
                        }
                      />
                      <PropSlider
                        label={cs.kind === 'arrow' ? 'Shaft Width' : 'Height'}
                        value={cs.height}
                        min={0.2}
                        max={6}
                        step={0.05}
                        isDark={isDark}
                        onChange={(v) =>
                          onUpdateConvertibleShape(selectedObject.id, { height: v })
                        }
                      />
                    </>
                  )}

                  {cs.kind === 'rectangle' && (
                    <PropSlider
                      label="Corner Radius"
                      value={cs.cornerRadius}
                      min={0}
                      max={Math.min(cs.width, cs.height) * 0.48}
                      step={0.02}
                      isDark={isDark}
                      onChange={(v) =>
                        onUpdateConvertibleShape(selectedObject.id, { cornerRadius: v })
                      }
                    />
                  )}

                  {cs.kind === 'arrow' && (
                    <>
                      <PropSlider
                        label="Head Length"
                        value={cs.arrowHeadLength}
                        min={0.2}
                        max={2.5}
                        step={0.05}
                        isDark={isDark}
                        onChange={(v) =>
                          onUpdateConvertibleShape(selectedObject.id, { arrowHeadLength: v })
                        }
                      />
                      <PropSlider
                        label="Head Width"
                        value={cs.arrowHeadWidth}
                        min={0.3}
                        max={3.0}
                        step={0.05}
                        isDark={isDark}
                        onChange={(v) =>
                          onUpdateConvertibleShape(selectedObject.id, { arrowHeadWidth: v })
                        }
                      />
                    </>
                  )}

                  {(cs.kind === 'circle' ||
                    cs.kind === 'polygon' ||
                    cs.kind === 'star' ||
                    cs.kind === 'ring' ||
                    cs.kind === 'arc') && (
                    <PropSlider
                      label={cs.kind === 'star' || cs.kind === 'ring' || cs.kind === 'arc' ? 'Outer Radius' : 'Radius'}
                      value={cs.radius}
                      min={0.2}
                      max={5}
                      step={0.05}
                      isDark={isDark}
                      onChange={(v) =>
                        onUpdateConvertibleShape(selectedObject.id, { radius: v })
                      }
                    />
                  )}

                  {(cs.kind === 'star' || cs.kind === 'ring' || cs.kind === 'arc') && (
                    <PropSlider
                      label="Inner Radius"
                      value={cs.innerRadius}
                      min={0.08}
                      max={Math.max(0.15, cs.radius - 0.05)}
                      step={0.02}
                      isDark={isDark}
                      onChange={(v) =>
                        onUpdateConvertibleShape(selectedObject.id, { innerRadius: v })
                      }
                    />
                  )}

                  {cs.kind === 'polygon' && (
                    <PropSlider
                      label="Sides"
                      value={cs.sides}
                      min={3}
                      max={16}
                      step={1}
                      isDark={isDark}
                      onChange={(v) =>
                        onUpdateConvertibleShape(selectedObject.id, { sides: Math.round(v) })
                      }
                    />
                  )}

                  {cs.kind === 'star' && (
                    <PropSlider
                      label="Star Points"
                      value={cs.points}
                      min={3}
                      max={16}
                      step={1}
                      isDark={isDark}
                      onChange={(v) =>
                        onUpdateConvertibleShape(selectedObject.id, { points: Math.round(v) })
                      }
                    />
                  )}

                  {(cs.kind === 'circle' || cs.kind === 'arc') && (
                    <PropSlider
                      label="Arc Angle"
                      value={cs.arcAngleDeg}
                      min={15}
                      max={cs.kind === 'arc' ? 355 : 360}
                      step={1}
                      unit="°"
                      isDark={isDark}
                      onChange={(v) =>
                        onUpdateConvertibleShape(selectedObject.id, { arcAngleDeg: v })
                      }
                    />
                  )}

                  {(cs.kind === 'rectangle' ||
                    cs.kind === 'circle' ||
                    cs.kind === 'ellipse' ||
                    cs.kind === 'polygon') && (
                    <div className="pt-1 border-t border-current/10 space-y-1.5">
                      <label className="flex items-center justify-between cursor-pointer text-[10.5px]">
                        <span>Hollow / Frame Cutout</span>
                        <input
                          type="checkbox"
                          checked={cs.hollow}
                          onChange={(e) =>
                            onUpdateConvertibleShape(selectedObject.id, {
                              hollow: e.target.checked,
                            })
                          }
                          className="accent-[#2f72e0]"
                        />
                      </label>
                      {cs.hollow && (
                        <PropSlider
                          label="Wall Thickness"
                          value={cs.wallThickness}
                          min={0.05}
                          max={1.2}
                          step={0.02}
                          isDark={isDark}
                          onChange={(v) =>
                            onUpdateConvertibleShape(selectedObject.id, { wallThickness: v })
                          }
                        />
                      )}
                    </div>
                  )}

                  <PropSlider
                    label="Smooth Segments"
                    value={cs.curveSegments}
                    min={6}
                    max={48}
                    step={2}
                    isDark={isDark}
                    onChange={(v) =>
                      onUpdateConvertibleShape(selectedObject.id, {
                        curveSegments: Math.round(v),
                      })
                    }
                  />
                </div>

                {/* 3D Extrude / Lathe Parameters (Adjustable before AND after converting!) */}
                <div className={`rounded border p-2 space-y-2 ${cardBg}`}>
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-bold uppercase tracking-wider opacity-75">
                      {cs.convertMode === 'revolve' ? '3D Lathe / Revolve' : '3D Extrude & Bevel'}
                    </span>
                    <span className="text-[9.5px] opacity-60">
                      {cs.isConverted ? 'Applied' : 'Preset'}
                    </span>
                  </div>

                  {cs.convertMode === 'extrude' ? (
                    <>
                      <PropSlider
                        label="Extrude Depth"
                        value={cs.extrudeDepth * unitInfo.factor}
                        min={Number((0.001 * unitInfo.factor).toFixed(unitInfo.step >= 1 ? 0 : 3)) || 0.001}
                        max={10 * unitInfo.factor}
                        step={unitInfo.factor >= 100 ? 1 : unitInfo.step >= 0.5 ? 0.1 : 0.01}
                        unit={unitInfo.label}
                        allowUnboundedMax={true}
                        isDark={isDark}
                        onChange={(v) =>
                          onUpdateConvertibleShape(selectedObject.id, {
                            extrudeDepth: Math.max(0.001, v / unitInfo.factor),
                          })
                        }
                      />
                      <label className="flex items-center justify-between cursor-pointer text-[10.5px]">
                        <span>Bevel Edges</span>
                        <input
                          type="checkbox"
                          checked={cs.bevelEnabled}
                          onChange={(e) =>
                            onUpdateConvertibleShape(selectedObject.id, {
                              bevelEnabled: e.target.checked,
                            })
                          }
                          className="accent-[#2f72e0]"
                        />
                      </label>
                      {cs.bevelEnabled && (
                        <>
                          <PropSlider
                            label="Bevel Size"
                            value={cs.bevelSize}
                            min={0.01}
                            max={0.22}
                            step={0.005}
                            isDark={isDark}
                            onChange={(v) =>
                              onUpdateConvertibleShape(selectedObject.id, { bevelSize: v })
                            }
                          />
                          <PropSlider
                            label="Bevel Thickness"
                            value={cs.bevelThickness}
                            min={0.01}
                            max={0.25}
                            step={0.005}
                            isDark={isDark}
                            onChange={(v) =>
                              onUpdateConvertibleShape(selectedObject.id, { bevelThickness: v })
                            }
                          />
                          <PropSlider
                            label="Bevel Segments"
                            value={cs.bevelSegments}
                            min={1}
                            max={6}
                            step={1}
                            isDark={isDark}
                            onChange={(v) =>
                              onUpdateConvertibleShape(selectedObject.id, {
                                bevelSegments: Math.round(v),
                              })
                            }
                          />
                        </>
                      )}
                    </>
                  ) : (
                    <>
                      <PropSlider
                        label="Revolve Angle"
                        value={cs.revolveAngleDeg}
                        min={30}
                        max={360}
                        step={5}
                        unit="°"
                        isDark={isDark}
                        onChange={(v) =>
                          onUpdateConvertibleShape(selectedObject.id, { revolveAngleDeg: v })
                        }
                      />
                      <PropSlider
                        label="Axis Offset"
                        value={cs.revolveOffset}
                        min={0}
                        max={2.5}
                        step={0.05}
                        isDark={isDark}
                        onChange={(v) =>
                          onUpdateConvertibleShape(selectedObject.id, { revolveOffset: v })
                        }
                      />
                    </>
                  )}
                </div>
              </>
            )}

            {/* 3. Dimensions & Transform Properties (Position intentionally omitted) */}
            <div className={`rounded border p-2 space-y-2 ${cardBg}`}>
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-bold uppercase tracking-wider opacity-75">
                  Dimensions ({unitInfo.label})
                </span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setLockDimensions((v) => !v)}
                    title={lockDimensions ? 'Proportions Locked (Uniform Resize)' : 'Unlock Proportions (Resize Axes Independently)'}
                    className={`p-0.5 rounded border cursor-pointer ${
                      lockDimensions ? btnActive : btnIdle
                    }`}
                  >
                    {lockDimensions ? (
                      <Link2 className="w-3 h-3 text-sky-400" />
                    ) : (
                      <Unlink2 className="w-3 h-3 opacity-75" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={onDropToFloor}
                    title="Drop to Floor"
                    className={`p-0.5 rounded border cursor-pointer ${btnIdle}`}
                  >
                    <CadFloorIcon className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={onResetTransform}
                    title="Reset Transform"
                    className={`p-0.5 rounded border cursor-pointer ${btnIdle}`}
                  >
                    <RotateCcw className="w-3 h-3" />
                  </button>
                </div>
              </div>

              {(() => {
                const dimX = selectedObject.dimensions?.[0] ?? 0;
                const dimY = selectedObject.dimensions?.[1] ?? 0;
                const dimZ = selectedObject.dimensions?.[2] ?? 0;
                const dec = unitInfo.step >= 1 ? 0 : 2;
                const fmt = (m: number) => Number((m * unitInfo.factor).toFixed(dec));
                const kind = (selectedObject.kind || '').toLowerCase();
                const csKind = cs?.kind || null;

                type DimFieldSpec = {
                  key: string;
                  shortLabel: string;
                  fullLabel: string;
                  axisIdx: 0 | 1 | 2 | 'xz' | 'xyz';
                  color: string;
                  valueMeters: number;
                  toTargetDim: (enteredMeters: number) => number;
                };

                let fields: DimFieldSpec[] = [];
                let subtitle = '';
                let readout = '';

                if (kind === 'sphere' || kind === 'icosahedron') {
                  const rad = Math.max(dimX, dimY, dimZ) * 0.5;
                  subtitle = kind === 'sphere' ? 'Sphere' : 'Geodesic';
                  readout = `Ø ${fmt(rad * 2)} ${unitInfo.label}`;
                  fields = [
                    {
                      key: 'radius',
                      shortLabel: 'R',
                      fullLabel: 'Radius',
                      axisIdx: 'xyz',
                      color: 'text-sky-500',
                      valueMeters: rad,
                      toTargetDim: (r) => r * 2,
                    },
                  ];
                } else if (kind === 'cube') {
                  subtitle = 'Cube (L × W × H)';
                  readout = `${fmt(dimX)} × ${fmt(dimZ)} × ${fmt(dimY)} ${unitInfo.label}`;
                  fields = [
                    { key: 'len', shortLabel: 'L', fullLabel: 'Length (X)', axisIdx: 0, color: 'text-rose-500', valueMeters: dimX, toTargetDim: (v) => v },
                    { key: 'wid', shortLabel: 'W', fullLabel: 'Width (Z)', axisIdx: 2, color: 'text-sky-500', valueMeters: dimZ, toTargetDim: (v) => v },
                    { key: 'hgt', shortLabel: 'H', fullLabel: 'Height (Y)', axisIdx: 1, color: 'text-emerald-500', valueMeters: dimY, toTargetDim: (v) => v },
                  ];
                } else if (kind === 'cone') {
                  const botRad = Math.max(dimX, dimZ) * 0.5;
                  subtitle = 'Cone';
                  readout = `R ${fmt(botRad)} · H ${fmt(dimY)} ${unitInfo.label}`;
                  fields = [
                    { key: 'botR', shortLabel: 'R', fullLabel: 'Bottom Radius', axisIdx: 'xz', color: 'text-rose-500', valueMeters: botRad, toTargetDim: (r) => r * 2 },
                    { key: 'hgt', shortLabel: 'H', fullLabel: 'Height', axisIdx: 1, color: 'text-emerald-500', valueMeters: dimY, toTargetDim: (v) => v },
                  ];
                } else if (kind === 'cylinder' || kind === 'prism' || kind === 'capsule') {
                  const rad = Math.max(dimX, dimZ) * 0.5;
                  subtitle = kind === 'prism' ? 'Hex Prism' : kind === 'capsule' ? 'Capsule' : 'Cylinder';
                  readout = `R ${fmt(rad)} · H ${fmt(dimY)} ${unitInfo.label}`;
                  fields = [
                    { key: 'rad', shortLabel: 'R', fullLabel: 'Radius', axisIdx: 'xz', color: 'text-rose-500', valueMeters: rad, toTargetDim: (r) => r * 2 },
                    { key: 'hgt', shortLabel: 'H', fullLabel: 'Height', axisIdx: 1, color: 'text-emerald-500', valueMeters: dimY, toTargetDim: (v) => v },
                  ];
                } else if (kind === 'torus') {
                  const outerRad = Math.max(dimX, dimZ) * 0.5;
                  subtitle = 'Torus';
                  readout = `R ${fmt(outerRad)} · H ${fmt(dimY)} ${unitInfo.label}`;
                  fields = [
                    { key: 'outerR', shortLabel: 'R', fullLabel: 'Outer Radius', axisIdx: 'xz', color: 'text-rose-500', valueMeters: outerRad, toTargetDim: (r) => r * 2 },
                    { key: 'hgt', shortLabel: 'H', fullLabel: 'Tube Height', axisIdx: 1, color: 'text-emerald-500', valueMeters: dimY, toTargetDim: (v) => v },
                  ];
                } else if (kind === 'plane') {
                  subtitle = 'Plane (L × W)';
                  readout = `${fmt(dimX)} × ${fmt(dimZ)} ${unitInfo.label}`;
                  fields = [
                    { key: 'len', shortLabel: 'L', fullLabel: 'Length (X)', axisIdx: 0, color: 'text-rose-500', valueMeters: dimX, toTargetDim: (v) => v },
                    { key: 'wid', shortLabel: 'W', fullLabel: 'Width (Z)', axisIdx: 2, color: 'text-sky-500', valueMeters: dimZ, toTargetDim: (v) => v },
                  ];
                } else if (
                  csKind === 'circle' ||
                  csKind === 'polygon' ||
                  csKind === 'star' ||
                  csKind === 'ring' ||
                  csKind === 'arc'
                ) {
                  const rad = Math.max(dimX, dimZ) * 0.5;
                  subtitle = `${csKind.charAt(0).toUpperCase()}${csKind.slice(1)}`;
                  readout = cs?.isConverted
                    ? `R ${fmt(rad)} · H ${fmt(dimY)} ${unitInfo.label}`
                    : `R ${fmt(rad)} ${unitInfo.label}`;
                  fields = [
                    { key: 'rad', shortLabel: 'R', fullLabel: 'Outer Radius', axisIdx: 'xz', color: 'text-rose-500', valueMeters: rad, toTargetDim: (r) => r * 2 },
                  ];
                  if (cs?.isConverted) {
                    fields.push({ key: 'hgt', shortLabel: 'H', fullLabel: 'Extrude Height', axisIdx: 1, color: 'text-emerald-500', valueMeters: dimY, toTargetDim: (v) => v });
                  }
                } else if (csKind === 'line' || csKind === 'arrow') {
                  subtitle = csKind === 'line' ? 'Line / Curve' : 'Arrow';
                  readout = cs?.isConverted
                    ? `${fmt(dimX)} × ${fmt(dimZ)} × ${fmt(dimY)} ${unitInfo.label}`
                    : `L ${fmt(dimX)} · W ${fmt(dimZ)} ${unitInfo.label}`;
                  fields = [
                    { key: 'len', shortLabel: 'L', fullLabel: 'Length', axisIdx: 0, color: 'text-rose-500', valueMeters: dimX, toTargetDim: (v) => v },
                    { key: 'wid', shortLabel: 'W', fullLabel: 'Width', axisIdx: 2, color: 'text-sky-500', valueMeters: dimZ, toTargetDim: (v) => v },
                  ];
                  if (cs?.isConverted) {
                    fields.push({ key: 'hgt', shortLabel: 'H', fullLabel: 'Height', axisIdx: 1, color: 'text-emerald-500', valueMeters: dimY, toTargetDim: (v) => v });
                  }
                } else {
                  subtitle = 'Size (L / H / W)';
                  readout = `${fmt(dimX)} × ${fmt(dimY)} × ${fmt(dimZ)} ${unitInfo.label}`;
                  fields = [
                    { key: 'len', shortLabel: 'L', fullLabel: 'Length (X)', axisIdx: 0, color: 'text-rose-500', valueMeters: dimX, toTargetDim: (v) => v },
                    { key: 'hgt', shortLabel: 'H', fullLabel: 'Height (Y)', axisIdx: 1, color: 'text-emerald-500', valueMeters: dimY, toTargetDim: (v) => v },
                    { key: 'wid', shortLabel: 'W', fullLabel: 'Width (Z)', axisIdx: 2, color: 'text-sky-500', valueMeters: dimZ, toTargetDim: (v) => v },
                  ];
                }

                const gridColsClass =
                  fields.length === 1
                    ? 'grid-cols-1'
                    : fields.length === 2
                    ? 'grid-cols-2'
                    : 'grid-cols-3';

                return (
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-[9.5px] opacity-65">
                      <span>{subtitle}</span>
                      <span className="tabular-nums">{readout}</span>
                    </div>
                    <div className={`grid ${gridColsClass} gap-1`}>
                      {fields.map((f) => {
                        const isFlatAxis = f.valueMeters <= 1e-5;
                        return (
                          <div key={f.key} className="space-y-0.5">
                            {fields.length <= 2 && (
                              <div className="text-[9px] opacity-60 truncate">{f.fullLabel}</div>
                            )}
                            <DimensionInput
                              axisLabel={f.shortLabel}
                              axisColorClass={f.color}
                              value={f.valueMeters * unitInfo.factor}
                              step={unitInfo.step}
                              disabled={isFlatAxis}
                              inputBg={inputBg}
                              tooltip={
                                isFlatAxis
                                  ? `${f.fullLabel} has 0 thickness`
                                  : `${f.fullLabel} in ${unitInfo.label}`
                              }
                              onCommit={(valInUnit) =>
                                onUpdateDimensionNumeric(
                                  f.axisIdx,
                                  f.toTargetDim(valInUnit / unitInfo.factor),
                                  lockDimensions
                                )
                              }
                            />
                          </div>
                        );
                      })}
                    </div>
                    {kind === 'cube' && onUpdateBoxRadius && (
                      <div className="pt-1 border-t border-current/10">
                        <PropSlider
                          label="Corner Radius"
                          value={(selectedObject.boxRadius ?? 0) * unitInfo.factor}
                          min={0}
                          max={Math.max(
                            unitInfo.factor >= 100 ? 1 : 0.01,
                            Number((Math.min(dimX, dimY, dimZ) * 0.49 * unitInfo.factor).toFixed(dec))
                          )}
                          step={unitInfo.factor >= 100 ? 1 : unitInfo.step >= 0.5 ? 0.1 : 0.01}
                          unit={unitInfo.label}
                          isDark={isDark}
                          onChange={(v) =>
                            onUpdateBoxRadius(
                              selectedObject.id,
                              Math.max(0, v / unitInfo.factor)
                            )
                          }
                        />
                      </div>
                    )}
                    {(() => {
                      const segSpec = !selectedObject.isGroup ? getPrimitiveSegmentSpec(kind) : null;
                      if (!segSpec || !onUpdateObjectSegments) return null;
                      const curH = selectedObject.segmentsH ?? segSpec.defaultH;
                      const curV = selectedObject.segmentsV ?? segSpec.defaultV;
                      const clampH = (v: number) => Math.max(segSpec.minH, Math.min(segSpec.maxH, Math.round(v)));
                      const clampV = (v: number) => Math.max(segSpec.minV, Math.min(segSpec.maxV, Math.round(v)));
                      return (
                        <div className="pt-1.5 border-t border-current/10 space-y-1.5">
                          <div className="flex items-center justify-between text-[9.5px]">
                            <span className="font-semibold opacity-75">Segments</span>
                            <span className="tabular-nums opacity-60">
                              V:{selectedObject.vertexCount} · T:{selectedObject.triangleCount}
                            </span>
                          </div>
                          <div className="grid grid-cols-2 gap-1.5">
                            {/* Horizontal Segments */}
                            <div className="space-y-0.5">
                              <span className="text-[9px] opacity-65 block truncate" title={segSpec.labelH}>
                                {segSpec.labelH}
                              </span>
                              <div className="flex items-stretch gap-0.5">
                                <input
                                  type="number"
                                  min={segSpec.minH}
                                  max={segSpec.maxH}
                                  step={1}
                                  value={curH}
                                  onChange={(e) => {
                                    const p = parseInt(e.target.value, 10);
                                    if (Number.isFinite(p)) {
                                      onUpdateObjectSegments(selectedObject.id, clampH(p), curV);
                                    }
                                  }}
                                  className={`flex-1 min-w-0 rounded border px-1.5 py-0.5 text-[10.5px] font-semibold tabular-nums text-right outline-none ${inputBg}`}
                                />
                                <div className="flex flex-col gap-[1px] shrink-0">
                                  <button
                                    type="button"
                                    title="Increase Horizontal Segments"
                                    disabled={curH >= segSpec.maxH}
                                    onClick={() => onUpdateObjectSegments(selectedObject.id, clampH(curH + 1), curV)}
                                    className={`w-4.5 h-[11px] flex items-center justify-center rounded border cursor-pointer disabled:opacity-35 ${btnIdle}`}
                                  >
                                    <ChevronUp className="w-2.5 h-2.5" />
                                  </button>
                                  <button
                                    type="button"
                                    title="Decrease Horizontal Segments"
                                    disabled={curH <= segSpec.minH}
                                    onClick={() => onUpdateObjectSegments(selectedObject.id, clampH(curH - 1), curV)}
                                    className={`w-4.5 h-[11px] flex items-center justify-center rounded border cursor-pointer disabled:opacity-35 ${btnIdle}`}
                                  >
                                    <ChevronDown className="w-2.5 h-2.5" />
                                  </button>
                                </div>
                              </div>
                            </div>

                            {/* Vertical Segments */}
                            <div className="space-y-0.5">
                              <span className="text-[9px] opacity-65 block truncate" title={segSpec.labelV}>
                                {segSpec.labelV}
                              </span>
                              {segSpec.supportsV ? (
                                <div className="flex items-stretch gap-0.5">
                                  <input
                                    type="number"
                                    min={segSpec.minV}
                                    max={segSpec.maxV}
                                    step={1}
                                    value={curV}
                                    onChange={(e) => {
                                      const p = parseInt(e.target.value, 10);
                                      if (Number.isFinite(p)) {
                                        onUpdateObjectSegments(selectedObject.id, curH, clampV(p));
                                      }
                                    }}
                                    className={`flex-1 min-w-0 rounded border px-1.5 py-0.5 text-[10.5px] font-semibold tabular-nums text-right outline-none ${inputBg}`}
                                  />
                                  <div className="flex flex-col gap-[1px] shrink-0">
                                    <button
                                      type="button"
                                      title="Increase Vertical Segments"
                                      disabled={curV >= segSpec.maxV}
                                      onClick={() => onUpdateObjectSegments(selectedObject.id, curH, clampV(curV + 1))}
                                      className={`w-4.5 h-[11px] flex items-center justify-center rounded border cursor-pointer disabled:opacity-35 ${btnIdle}`}
                                    >
                                      <ChevronUp className="w-2.5 h-2.5" />
                                    </button>
                                    <button
                                      type="button"
                                      title="Decrease Vertical Segments"
                                      disabled={curV <= segSpec.minV}
                                      onClick={() => onUpdateObjectSegments(selectedObject.id, curH, clampV(curV - 1))}
                                      className={`w-4.5 h-[11px] flex items-center justify-center rounded border cursor-pointer disabled:opacity-35 ${btnIdle}`}
                                    >
                                      <ChevronDown className="w-2.5 h-2.5" />
                                    </button>
                                  </div>
                                </div>
                              ) : (
                                <div className="text-[9.5px] opacity-45 py-1 text-center rounded border border-current/10">
                                  N/A
                                </div>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })()}
                  </div>
                );
              })()}

              {(
                [
                  { key: 'rot', label: 'Rotation °', vals: selectedObject.rotationDeg, mult: 1, step: 1 },
                  { key: 'scale', label: 'Scale', vals: selectedObject.scale, mult: 1, step: 0.05 },
                ] as { key: 'rot' | 'scale'; label: string; vals: [number, number, number]; mult: number; step: number }[]
              ).map((row) => (
                <div key={row.key} className="space-y-1 pt-0.5">
                  <div className="text-[9.5px] opacity-60">{row.label}</div>
                  <div className="grid grid-cols-3 gap-1">
                    {(['X', 'Y', 'Z'] as const).map((axis, idx) => (
                      <label
                        key={axis}
                        className={`flex items-center rounded border overflow-hidden ${inputBg}`}
                      >
                        <span
                          className={`px-1 py-0.5 text-[9.5px] font-bold ${
                            idx === 0
                              ? 'text-rose-500'
                              : idx === 1
                              ? 'text-emerald-500'
                              : 'text-sky-500'
                          }`}
                        >
                          {axis}
                        </span>
                        <input
                          type="number"
                          step={row.step}
                          value={Number((row.vals[idx] * row.mult).toFixed(row.step >= 1 ? 1 : 2))}
                          onChange={(e) => {
                            const parsed = parseFloat(e.target.value);
                            if (Number.isFinite(parsed)) {
                              onUpdateTransformNumeric(row.key, idx as 0 | 1 | 2, parsed / row.mult);
                            }
                          }}
                          className="w-full min-w-0 px-1 py-0.5 text-[10px] bg-transparent outline-none tabular-nums text-right"
                        />
                      </label>
                    ))}
                  </div>
                </div>
              ))}
            </div>

            {/* 4. Material & Color Properties */}
            {mat && (
              <div className={`rounded border p-2 space-y-2 ${cardBg}`}>
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-bold uppercase tracking-wider opacity-75">
                    Material &amp; Color
                  </span>
                  {onOpenMaterialEditor && (
                    <button
                      type="button"
                      onClick={onOpenMaterialEditor}
                      className={`px-1.5 py-0.5 rounded border text-[9.5px] flex items-center gap-1 cursor-pointer ${btnIdle}`}
                    >
                      <CadMaterialIcon className="w-3 h-3" />
                      <span>Editor</span>
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-1.5">
                  <input
                    type="color"
                    value={mat.color || '#3b82f6'}
                    onChange={(e) => onUpdateMaterialConfig({ color: e.target.value })}
                    className="w-7 h-6 rounded border border-current/20 cursor-pointer bg-transparent p-0"
                    title="Object Color"
                  />
                  <select
                    value={mat.presetId}
                    onChange={(e) => onApplyMaterialPreset(e.target.value as MaterialPresetId)}
                    className={`flex-1 min-w-0 px-1.5 py-1 rounded border text-[10.5px] ${inputBg}`}
                  >
                    {MATERIAL_PRESET_ORDER.map((pid) => (
                      <option key={pid} value={pid}>
                        {MATERIAL_PRESETS[pid].label}
                      </option>
                    ))}
                  </select>
                </div>

                <PropSlider
                  label="Metalness"
                  value={mat.metalness}
                  min={0}
                  max={1}
                  step={0.02}
                  isDark={isDark}
                  onChange={(v) => onUpdateMaterialConfig({ metalness: v })}
                />
                <PropSlider
                  label="Roughness"
                  value={mat.roughness}
                  min={0}
                  max={1}
                  step={0.02}
                  isDark={isDark}
                  onChange={(v) => onUpdateMaterialConfig({ roughness: v })}
                />
                <PropSlider
                  label="Opacity"
                  value={mat.opacity}
                  min={0.05}
                  max={1}
                  step={0.02}
                  isDark={isDark}
                  onChange={(v) => onUpdateMaterialConfig({ opacity: v })}
                />
              </div>
            )}

            {/* 5. Modifiers Stack Summary */}
            <div className={`rounded border p-2 space-y-1.5 ${cardBg}`}>
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-bold uppercase tracking-wider opacity-75">
                  Modifiers ({selectedObject.modifiers.length})
                </span>
                {onOpenModifiersPopover && (
                  <button
                    type="button"
                    onClick={onOpenModifiersPopover}
                    className={`px-1.5 py-0.5 rounded border text-[9.5px] flex items-center gap-1 cursor-pointer ${btnIdle}`}
                  >
                    <CadStackIcon className="w-3 h-3" />
                    <span>Edit Stack</span>
                  </button>
                )}
              </div>
              {selectedObject.modifiers.length === 0 ? (
                <div className="text-[10px] opacity-55">No modifiers applied.</div>
              ) : (
                <div className="flex flex-wrap gap-1">
                  {selectedObject.modifiers.map((m) => (
                    <span
                      key={m.id}
                      className={`px-1.5 py-0.5 rounded text-[9.5px] capitalize border ${
                        m.enabled
                          ? 'bg-[#2f72e0]/15 border-[#2f72e0]/40 text-sky-400'
                          : 'opacity-45 border-current/20 line-through'
                      }`}
                    >
                      {m.type}
                    </span>
                  ))}
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </aside>
  );
};
