import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as fabric from 'fabric';
import {
  X,
  Minus,
  Maximize2,
  GripHorizontal,
  Plus,
  RotateCcw,
  Check,
  Scissors,
  Layers,
} from 'lucide-react';
import { ThemeMode } from '../types';
import { UnitType, UNITS_DATA, pxToUnit, unitToPx, parseMeasurementToPx } from '../utils/units';
import {
  DEFAULT_NOTCH_CONFIG,
  NotchCapStyle,
  NotchConfig,
  NotchEdgeFilter,
  NotchPlacementMode,
  NotchTargetScope,
  applyNotchToSelection,
  buildNotchPreviewSvg,
  countNotchedInSelection,
  extractExistingNotchConfig,
  isNotchSupportedObject,
  restoreNotchOnSelection,
} from '../utils/notchEngine';

interface NotchToolModalProps {
  isOpen: boolean;
  onClose: () => void;
  canvas: fabric.Canvas | null;
  selectedObject: fabric.FabricObject | null;
  documentUnit: UnitType;
  theme?: ThemeMode;
  onSelectionSync: (nextObj: fabric.FabricObject | null) => void;
  onCommitHistory: (label: string) => void;
  onToast?: (msg: string) => void;
}

const DISPLAY_UNITS: UnitType[] = ['mm', 'px', 'in', 'cm', 'pt'];

export const NotchToolModal: React.FC<NotchToolModalProps> = ({
  isOpen,
  onClose,
  canvas,
  selectedObject,
  documentUnit,
  theme = 'light',
  onSelectionSync,
  onCommitHistory,
  onToast,
}) => {
  const isDark = theme === 'dark';
  const [minimized, setMinimized] = useState(false);
  const [position, setPosition] = useState<{ x: number; y: number }>(() => ({
    x: typeof window !== 'undefined' ? Math.max(24, window.innerWidth - 405) : 680,
    y: 112,
  }));

  const [displayUnit, setDisplayUnit] = useState<UnitType>(() =>
    DISPLAY_UNITS.includes(documentUnit) ? documentUnit : 'mm'
  );
  const [config, setConfig] = useState<NotchConfig>(DEFAULT_NOTCH_CONFIG);
  const [liveAdjust, setLiveAdjust] = useState(true);
  const [numDraft, setNumDraft] = useState<{
    key: 'gap' | 'interval' | 'margin';
    value: string;
  } | null>(null);
  const skipNextBlurCommitRef = useRef(false);

  const dragRef = useRef<{
    dragging: boolean;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
  }>({ dragging: false, startX: 0, startY: 0, origX: 0, origY: 0 });

  // Track the exact Fabric object reference we just produced from Notch live updates
  // so updating React selectedObject doesn't loop-reset the user's sliders
  const internalReplacedObjRef = useRef<fabric.FabricObject | null>(null);
  const liveTargetRef = useRef<fabric.FabricObject | null>(null);
  const historyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    const handleMove = (e: MouseEvent) => {
      if (!dragRef.current.dragging) return;
      const dx = e.clientX - dragRef.current.startX;
      const dy = e.clientY - dragRef.current.startY;
      const maxX = Math.max(20, window.innerWidth - 360);
      const maxY = Math.max(20, window.innerHeight - 100);
      setPosition({
        x: Math.min(maxX, Math.max(8, dragRef.current.origX + dx)),
        y: Math.min(maxY, Math.max(8, dragRef.current.origY + dy)),
      });
    };
    const handleUp = () => {
      dragRef.current.dragging = false;
    };
    window.addEventListener('mousemove', handleMove);
    window.addEventListener('mouseup', handleUp);
    return () => {
      window.removeEventListener('mousemove', handleMove);
      window.removeEventListener('mouseup', handleUp);
    };
  }, []);

  useEffect(() => {
    return () => {
      if (historyTimerRef.current) window.clearTimeout(historyTimerRef.current);
    };
  }, []);

  // Sync display unit when document unit changes while modal opens
  useEffect(() => {
    if (isOpen && DISPLAY_UNITS.includes(documentUnit)) {
      setDisplayUnit(documentUnit);
      setNumDraft(null);
    }
  }, [isOpen, documentUnit]);

  // Load saved notch configuration when user selects a different object (or reopens on a notched object)
  useEffect(() => {
    if (!isOpen) return;
    liveTargetRef.current = selectedObject;

    if (selectedObject && internalReplacedObjRef.current === selectedObject) {
      return;
    }
    setNumDraft(null);
    const existingCfg = extractExistingNotchConfig(selectedObject);
    if (existingCfg) {
      setConfig(existingCfg);
    }
  }, [isOpen, selectedObject]);

  const supported = useMemo(() => isNotchSupportedObject(selectedObject), [selectedObject]);
  const existingNotchedCount = useMemo(
    () => countNotchedInSelection(selectedObject),
    [selectedObject]
  );

  const preview = useMemo(() => {
    if (!isOpen || !supported || !selectedObject) return null;
    return buildNotchPreviewSvg(selectedObject, config);
  }, [isOpen, supported, selectedObject, config]);

  if (!isOpen) return null;

  const startDrag = (e: React.MouseEvent) => {
    if ((e.target as HTMLElement).closest('button, input, select')) return;
    dragRef.current = {
      dragging: true,
      startX: e.clientX,
      startY: e.clientY,
      origX: position.x,
      origY: position.y,
    };
  };

  const scheduleHistoryCommit = (label: string) => {
    if (historyTimerRef.current) window.clearTimeout(historyTimerRef.current);
    historyTimerRef.current = window.setTimeout(() => {
      onCommitHistory(label);
    }, 380);
  };

  const applyConfigToCanvas = (nextCfg: NotchConfig, immediateHistoryLabel?: string) => {
    const target = liveTargetRef.current || selectedObject;
    if (!canvas || !target || !isNotchSupportedObject(target)) return;

    const res = applyNotchToSelection(canvas, target, nextCfg);
    if (res.updatedCount > 0) {
      internalReplacedObjRef.current = res.nextSelected;
      liveTargetRef.current = res.nextSelected;
      onSelectionSync(res.nextSelected);
      if (immediateHistoryLabel) {
        if (historyTimerRef.current) window.clearTimeout(historyTimerRef.current);
        onCommitHistory(immediateHistoryLabel);
      } else {
        scheduleHistoryCommit('Adjust Notch');
      }
    }
  };

  const updateConfig = (patch: Partial<NotchConfig>) => {
    setConfig((prev) => {
      const next = { ...prev, ...patch };
      // If editing an already-notched object (and Live Adjust is ON), reflect gap changes immediately on canvas
      if (liveAdjust && existingNotchedCount > 0 && canvas && liveTargetRef.current) {
        queueMicrotask(() => applyConfigToCanvas(next));
      }
      return next;
    });
  };

  const resolveDraftConfig = (draftSnapshot: { key: 'gap' | 'interval' | 'margin'; value: string } | null): NotchConfig => {
    if (!draftSnapshot) return config;
    const px = parseMeasurementToPx(draftSnapshot.value, displayUnit);
    if (px === null) return config;
    if (draftSnapshot.key === 'gap') {
      return { ...config, gapWidthPx: Math.max(1, px) };
    }
    if (draftSnapshot.key === 'interval') {
      return { ...config, intervalSpacingPx: Math.max(4, px) };
    }
    return { ...config, cornerMarginPx: Math.max(0, px) };
  };

  const commitNumDraft = (key: 'gap' | 'interval' | 'margin', raw: string) => {
    const px = parseMeasurementToPx(raw, displayUnit);
    if (px === null) return;
    if (key === 'gap') {
      updateConfig({ gapWidthPx: Math.max(1, px) });
    } else if (key === 'interval') {
      updateConfig({ intervalSpacingPx: Math.max(4, px) });
    } else {
      updateConfig({ cornerMarginPx: Math.max(0, px) });
    }
  };

  const handleApplyClick = () => {
    const effectiveConfig = resolveDraftConfig(numDraft);
    if (numDraft) {
      setConfig(effectiveConfig);
      setNumDraft(null);
    }
    const target = liveTargetRef.current || selectedObject;
    if (!canvas || !target || !isNotchSupportedObject(target)) {
      onToast?.('Select any line, curve, or vector shape first');
      return;
    }
    const res = applyNotchToSelection(canvas, target, effectiveConfig);
    if (res.updatedCount > 0) {
      internalReplacedObjRef.current = res.nextSelected;
      liveTargetRef.current = res.nextSelected;
      onSelectionSync(res.nextSelected);
      if (historyTimerRef.current) window.clearTimeout(historyTimerRef.current);
      onCommitHistory('Apply Notch');
      onToast?.(
        res.totalNotches > 0
          ? `Applied ${res.totalNotches} notch gap${res.totalNotches === 1 ? '' : 's'} across ${res.updatedCount} object${res.updatedCount === 1 ? '' : 's'}`
          : 'Updated notched object (increase span length or adjust edge filter)'
      );
    }
  };

  const handleRestoreClick = () => {
    const target = liveTargetRef.current || selectedObject;
    if (!canvas || !target) return;
    const res = restoreNotchOnSelection(canvas, target);
    if (res.restoredCount > 0) {
      internalReplacedObjRef.current = res.nextSelected;
      liveTargetRef.current = res.nextSelected;
      onSelectionSync(res.nextSelected);
      if (historyTimerRef.current) window.clearTimeout(historyTimerRef.current);
      onCommitHistory('Restore Original Line');
      onToast?.(`Restored ${res.restoredCount} object${res.restoredCount === 1 ? '' : 's'} without notches`);
    }
  };

  const unitMeta = UNITS_DATA[displayUnit] || UNITS_DATA.mm;
  const gapDisplayVal = pxToUnit(config.gapWidthPx, displayUnit, displayUnit === 'px' ? 1 : 2);
  const intervalDisplayVal = pxToUnit(config.intervalSpacingPx, displayUnit, displayUnit === 'px' ? 0 : 1);
  const marginDisplayVal = pxToUnit(config.cornerMarginPx, displayUnit, displayUnit === 'px' ? 0 : 1);

  const maxSliderPx = 120; // ~31.7mm
  const quickPresetsMm = [1, 2, 3, 5, 8];

  const selectionSummary = (() => {
    if (!selectedObject) return 'No object selected';
    if (!supported) return 'Select line(s), curve(s), or shapes';
    if (selectedObject.type === 'activeselection') {
      const count = preview?.eligibleCount || (selectedObject as fabric.ActiveSelection).getObjects().length;
      return existingNotchedCount > 0
        ? `${count} Objects Selected (${existingNotchedCount} notched)`
        : `${count} Objects Selected`;
    }
    const name = (selectedObject as any).name || selectedObject.type || 'Object';
    return existingNotchedCount > 0 ? `${name} • Editing Notches` : `${name} • Ready`;
  })();

  const winBg = isDark
    ? 'bg-[#363940] border-[#595e68] text-zinc-100'
    : 'bg-[#f4f4f6] border-[#9a9ea4] text-zinc-900';
  const cardBg = isDark ? 'bg-[#2c2f35] border-[#4c515a]' : 'bg-white border-zinc-300';
  const inputCls = isDark
    ? 'bg-[#23262b] border-[#535862] text-zinc-100'
    : 'bg-white border-zinc-300 text-zinc-900';
  const chipInactive = isDark
    ? 'bg-[#2a2d33] border-[#4e535c] text-zinc-300 hover:bg-[#3f444d]'
    : 'bg-zinc-100 border-zinc-300 text-zinc-700 hover:bg-zinc-200';

  return (
    <div
      style={{ left: position.x, top: position.y }}
      className={`fixed z-[85] w-[374px] max-w-[95vw] rounded shadow-2xl border select-none flex flex-col ${winBg}`}
    >
      {/* Draggable Header */}
      <div
        onMouseDown={startDrag}
        className={`flex items-center justify-between px-3 py-2 border-b cursor-move text-xs font-semibold ${
          isDark ? 'bg-[#2c2f35] border-[#4d525b]' : 'bg-[#e6e8ec] border-[#c4c8cf]'
        }`}
      >
        <div className="flex items-center gap-2 min-w-0">
          <GripHorizontal className="w-3.5 h-3.5 opacity-55 shrink-0" />
          <Scissors className="w-3.5 h-3.5 text-[#0078d7] shrink-0" />
          <span className="truncate">Notch Tool (Dieline Gap)</span>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <button
            onClick={() => setMinimized((v) => !v)}
            title={minimized ? 'Expand Notch Window' : 'Minimize Notch Window'}
            className="p-1 rounded hover:bg-black/10 dark:hover:bg-white/10"
          >
            {minimized ? <Maximize2 className="w-3 h-3" /> : <Minus className="w-3 h-3" />}
          </button>
          <button
            onClick={onClose}
            title="Close Notch Tool"
            className="p-1 rounded hover:bg-red-500 hover:text-white"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {!minimized && (
        <div className="p-3 text-xs space-y-2.5 max-h-[80vh] overflow-y-auto">
          {/* Selection Banner + Live Preview */}
          <div className={`p-2 rounded border space-y-1.5 ${cardBg}`}>
            <div className="flex items-center justify-between gap-2 text-[11px]">
              <div className="flex items-center gap-1.5 min-w-0 font-medium">
                <Layers className="w-3.5 h-3.5 text-[#0078d7] shrink-0" />
                <span className="truncate">{selectionSummary}</span>
              </div>
              {preview && (
                <span className="px-1.5 py-0.5 rounded bg-[#0078d7]/12 text-[#0078d7] dark:text-sky-300 font-semibold text-[10px] shrink-0">
                  {preview.totalNotches} gap{preview.totalNotches === 1 ? '' : 's'}
                </span>
              )}
            </div>

            <div
              className={`h-[96px] rounded border flex items-center justify-center overflow-hidden p-2 ${
                isDark ? 'bg-[#1e2024] border-[#42464f]' : 'bg-[#fafafa] border-zinc-200'
              }`}
            >
              {preview && preview.paths.length > 0 ? (
                <svg
                  viewBox={preview.viewBox}
                  className="max-h-full max-w-full"
                  shapeRendering="geometricPrecision"
                >
                  {preview.paths.map((p, i) => (
                    <path
                      key={i}
                      d={p.d}
                      fill={p.fill}
                      stroke={p.stroke === '#111827' && isDark ? '#e5e7eb' : p.stroke}
                      strokeWidth={p.strokeWidth}
                      strokeLinecap={p.cap}
                      strokeLinejoin="round"
                      vectorEffect="non-scaling-stroke"
                    />
                  ))}
                </svg>
              ) : (
                <div className="text-[11px] opacity-60 text-center px-3">
                  Select one or multiple lines, curves, rectangles, circles, or dielines on canvas
                </div>
              )}
            </div>
          </div>

          {/* Gap Width Control */}
          <div className={`p-2.5 rounded border space-y-2 ${cardBg}`}>
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold text-[11px]">Gap Width (Nick Size)</span>
              <div className="flex items-center gap-1">
                <input
                  type="text"
                  value={numDraft?.key === 'gap' ? numDraft.value : String(gapDisplayVal)}
                  onFocus={(e) => {
                    setNumDraft({ key: 'gap', value: String(gapDisplayVal) });
                    e.currentTarget.select();
                  }}
                  onChange={(e) => setNumDraft({ key: 'gap', value: e.target.value })}
                  onBlur={() => {
                    if (skipNextBlurCommitRef.current) {
                      skipNextBlurCommitRef.current = false;
                      setNumDraft(null);
                      return;
                    }
                    if (numDraft?.key === 'gap') {
                      commitNumDraft('gap', numDraft.value);
                      setNumDraft(null);
                    }
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      if (numDraft?.key === 'gap') {
                        commitNumDraft('gap', numDraft.value);
                        setNumDraft(null);
                      }
                      e.currentTarget.blur();
                    } else if (e.key === 'Escape') {
                      e.preventDefault();
                      skipNextBlurCommitRef.current = true;
                      setNumDraft(null);
                      e.currentTarget.blur();
                    }
                  }}
                  title="Gap Width — supports multi-unit input (e.g. 2mm, 0.125&quot;, 8px)"
                  className={`w-16 px-1.5 py-0.5 rounded border text-right font-mono text-[11px] ${inputCls}`}
                />
                <select
                  value={displayUnit}
                  onChange={(e) => setDisplayUnit(e.target.value as UnitType)}
                  className={`px-1 py-0.5 rounded border text-[11px] ${inputCls}`}
                >
                  {DISPLAY_UNITS.map((u) => (
                    <option key={u} value={u}>
                      {UNITS_DATA[u].symbol}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <input
              type="range"
              min={1}
              max={maxSliderPx}
              step={0.5}
              value={Math.min(maxSliderPx, config.gapWidthPx)}
              onChange={(e) => updateConfig({ gapWidthPx: Number(e.target.value) })}
              className="w-full accent-[#0078d7]"
            />

            <div className="flex items-center gap-1 flex-wrap">
              <span className="text-[10px] opacity-65 mr-0.5">Quick:</span>
              {quickPresetsMm.map((mm) => {
                const pxVal = unitToPx(mm, 'mm');
                const active = Math.abs(config.gapWidthPx - pxVal) < 0.6;
                const label =
                  displayUnit === 'px'
                    ? `${Math.round(pxVal)}px`
                    : `${pxToUnit(pxVal, displayUnit, displayUnit === 'in' ? 2 : 1)}${unitMeta.symbol}`;
                return (
                  <button
                    key={mm}
                    onClick={() => updateConfig({ gapWidthPx: pxVal })}
                    className={`px-1.5 py-0.5 rounded border text-[10px] font-medium transition ${
                      active ? 'bg-[#0078d7] border-[#0078d7] text-white' : chipInactive
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Notch Count Control */}
          <div className={`p-2.5 rounded border space-y-2 ${cardBg}`}>
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold text-[11px]">
                Notches per {config.targetScope === 'per_edge' ? 'Edge' : 'Object'}
              </span>
              <div className="flex items-center gap-1">
                <button
                  onClick={() => updateConfig({ count: Math.max(1, config.count - 1) })}
                  disabled={config.placementMode === 'fixed_interval' || config.count <= 1}
                  className={`w-6 h-6 rounded border flex items-center justify-center disabled:opacity-40 ${chipInactive}`}
                  title="Decrease Notch Count"
                >
                  <Minus className="w-3 h-3" />
                </button>
                <input
                  type="number"
                  min={1}
                  max={24}
                  disabled={config.placementMode === 'fixed_interval'}
                  value={config.count}
                  onChange={(e) =>
                    updateConfig({
                      count: Math.max(1, Math.min(24, Math.round(Number(e.target.value) || 1))),
                    })
                  }
                  className={`w-12 px-1 py-0.5 rounded border text-center font-mono text-[11px] disabled:opacity-40 ${inputCls}`}
                />
                <button
                  onClick={() => updateConfig({ count: Math.min(24, config.count + 1) })}
                  disabled={config.placementMode === 'fixed_interval' || config.count >= 24}
                  className={`w-6 h-6 rounded border flex items-center justify-center disabled:opacity-40 ${chipInactive}`}
                  title="Increase Notch Count"
                >
                  <Plus className="w-3 h-3" />
                </button>
              </div>
            </div>

            {config.placementMode !== 'fixed_interval' && (
              <div className="flex items-center gap-1">
                {[1, 2, 3, 4, 6].map((cnt) => (
                  <button
                    key={cnt}
                    onClick={() => updateConfig({ count: cnt })}
                    className={`flex-1 py-0.5 rounded border text-[10px] font-medium transition ${
                      config.count === cnt
                        ? 'bg-[#0078d7] border-[#0078d7] text-white'
                        : chipInactive
                    }`}
                  >
                    {cnt}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Placement & Target Edge Options */}
          <div className={`p-2.5 rounded border space-y-2 ${cardBg}`}>
            <div className="grid grid-cols-2 gap-2">
              <label className="flex flex-col gap-1">
                <span className="text-[11px] font-semibold">Apply Scope</span>
                <select
                  value={config.targetScope}
                  onChange={(e) => updateConfig({ targetScope: e.target.value as NotchTargetScope })}
                  className={`px-1.5 py-1 rounded border text-[11px] ${inputCls}`}
                >
                  <option value="per_edge">Per Edge / Segment</option>
                  <option value="whole_path">Whole Object Path</option>
                </select>
              </label>

              <label className="flex flex-col gap-1">
                <span className="text-[11px] font-semibold">Target Edges</span>
                <select
                  value={config.edgeFilter}
                  onChange={(e) => updateConfig({ edgeFilter: e.target.value as NotchEdgeFilter })}
                  className={`px-1.5 py-1 rounded border text-[11px] ${inputCls}`}
                >
                  <option value="all">All Edges / Lines</option>
                  <option value="horizontal">Top &amp; Bottom (Horizontal)</option>
                  <option value="vertical">Left &amp; Right (Vertical)</option>
                  <option value="top_edge">Top Edge Only</option>
                  <option value="bottom_edge">Bottom Edge Only</option>
                  <option value="left_edge">Left Edge Only</option>
                  <option value="right_edge">Right Edge Only</option>
                  <option value="longest_edge">Longest Edge Only</option>
                </select>
              </label>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <label className="flex flex-col gap-1">
                <span className="text-[11px] font-semibold">Spacing Mode</span>
                <select
                  value={config.placementMode}
                  onChange={(e) =>
                    updateConfig({ placementMode: e.target.value as NotchPlacementMode })
                  }
                  className={`px-1.5 py-1 rounded border text-[11px] ${inputCls}`}
                >
                  <option value="center_even">Centered / Even</option>
                  <option value="balanced">Balanced Quarters</option>
                  <option value="fixed_interval">Fixed Interval</option>
                </select>
              </label>

              <label className="flex flex-col gap-1">
                <span className="text-[11px] font-semibold">Gap End Cap</span>
                <select
                  value={config.capStyle}
                  onChange={(e) => updateConfig({ capStyle: e.target.value as NotchCapStyle })}
                  className={`px-1.5 py-1 rounded border text-[11px] ${inputCls}`}
                >
                  <option value="butt">Flat Cut (Butt)</option>
                  <option value="round">Round Cut</option>
                </select>
              </label>
            </div>

            {config.placementMode === 'fixed_interval' && (
              <div className="flex items-center justify-between gap-2 pt-0.5">
                <span className="text-[11px]">Repeat Every ({unitMeta.symbol})</span>
                <input
                  type="text"
                  value={numDraft?.key === 'interval' ? numDraft.value : String(intervalDisplayVal)}
                  onFocus={(e) => {
                    setNumDraft({ key: 'interval', value: String(intervalDisplayVal) });
                    e.currentTarget.select();
                  }}
                  onChange={(e) => setNumDraft({ key: 'interval', value: e.target.value })}
                  onBlur={() => {
                    if (skipNextBlurCommitRef.current) {
                      skipNextBlurCommitRef.current = false;
                      setNumDraft(null);
                      return;
                    }
                    if (numDraft?.key === 'interval') {
                      commitNumDraft('interval', numDraft.value);
                      setNumDraft(null);
                    }
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      if (numDraft?.key === 'interval') {
                        commitNumDraft('interval', numDraft.value);
                        setNumDraft(null);
                      }
                      e.currentTarget.blur();
                    } else if (e.key === 'Escape') {
                      e.preventDefault();
                      skipNextBlurCommitRef.current = true;
                      setNumDraft(null);
                      e.currentTarget.blur();
                    }
                  }}
                  title="Repeat Interval — supports multi-unit input (e.g. 1&quot;, 25.4mm)"
                  className={`w-20 px-1.5 py-0.5 rounded border text-right font-mono text-[11px] ${inputCls}`}
                />
              </div>
            )}

            {/* Position Offset */}
            <div className="space-y-1 pt-0.5">
              <div className="flex items-center justify-between text-[11px]">
                <span>Position Offset</span>
                <div className="flex items-center gap-1.5">
                  <span className="font-mono">{config.offsetPct > 0 ? `+${config.offsetPct}` : config.offsetPct}%</span>
                  {config.offsetPct !== 0 && (
                    <button
                      onClick={() => updateConfig({ offsetPct: 0 })}
                      className="text-[10px] text-[#0078d7] hover:underline"
                    >
                      Reset
                    </button>
                  )}
                </div>
              </div>
              <input
                type="range"
                min={-45}
                max={45}
                step={1}
                value={config.offsetPct}
                onChange={(e) => updateConfig({ offsetPct: Number(e.target.value) })}
                className="w-full accent-[#0078d7]"
              />
            </div>

            {/* Corner Clearance + Toggles */}
            <div className="flex items-center justify-between gap-2 text-[11px] pt-0.5">
              <span>Corner Safety Margin</span>
              <div className="flex items-center gap-1">
                <input
                  type="text"
                  value={numDraft?.key === 'margin' ? numDraft.value : String(marginDisplayVal)}
                  onFocus={(e) => {
                    setNumDraft({ key: 'margin', value: String(marginDisplayVal) });
                    e.currentTarget.select();
                  }}
                  onChange={(e) => setNumDraft({ key: 'margin', value: e.target.value })}
                  onBlur={() => {
                    if (skipNextBlurCommitRef.current) {
                      skipNextBlurCommitRef.current = false;
                      setNumDraft(null);
                      return;
                    }
                    if (numDraft?.key === 'margin') {
                      commitNumDraft('margin', numDraft.value);
                      setNumDraft(null);
                    }
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      if (numDraft?.key === 'margin') {
                        commitNumDraft('margin', numDraft.value);
                        setNumDraft(null);
                      }
                      e.currentTarget.blur();
                    } else if (e.key === 'Escape') {
                      e.preventDefault();
                      skipNextBlurCommitRef.current = true;
                      setNumDraft(null);
                      e.currentTarget.blur();
                    }
                  }}
                  title="Corner Margin — supports multi-unit input (e.g. 5mm, 0.25&quot;)"
                  className={`w-16 px-1.5 py-0.5 rounded border text-right font-mono text-[11px] ${inputCls}`}
                />
                <span className="opacity-70 w-5">{unitMeta.symbol}</span>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-zinc-400/25 text-[11px]">
              <label className="flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={config.doubleNick}
                  onChange={(e) => updateConfig({ doubleNick: e.target.checked })}
                />
                <span>Double Nick Pair</span>
              </label>

              <label className="flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={config.preserveFill}
                  onChange={(e) => updateConfig({ preserveFill: e.target.checked })}
                />
                <span>Preserve Fill</span>
              </label>
            </div>
          </div>

          {/* Live Edit Toggle + Action Buttons */}
          <div className="flex items-center justify-between gap-2 text-[11px] px-0.5">
            <label className="flex items-center gap-1.5 cursor-pointer opacity-90">
              <input
                type="checkbox"
                checked={liveAdjust}
                onChange={(e) => setLiveAdjust(e.target.checked)}
              />
              <span>Live update notched objects</span>
            </label>

            {existingNotchedCount > 0 && (
              <button
                onClick={handleRestoreClick}
                className="flex items-center gap-1 text-amber-600 dark:text-amber-400 hover:underline font-medium"
                title="Remove all notches and restore continuous line"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Restore Line</span>
              </button>
            )}
          </div>

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              onClick={onClose}
              className={`px-3 py-1 rounded border text-xs ${chipInactive}`}
            >
              Close
            </button>
            <button
              disabled={!supported}
              onClick={handleApplyClick}
              className="px-3.5 py-1 rounded bg-[#0078d7] hover:bg-[#0066b8] text-white text-xs font-medium flex items-center gap-1.5 disabled:opacity-45"
            >
              <Check className="w-3.5 h-3.5" />
              <span>{existingNotchedCount > 0 ? 'Update Notch' : 'Apply Notch'}</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
