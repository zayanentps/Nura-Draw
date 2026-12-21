import React, { useEffect, useRef, useState } from 'react';
import * as fabric from 'fabric';
import { ChevronDown, ChevronUp, RotateCcw } from 'lucide-react';
import {
  DEFAULT_ROTATE3D_PARAMS,
  Rotate3DParams,
  applyRotate3DParamsToTarget,
  clampRotate3DAngle,
  extractTargetRotate3DForUi,
  project3DPoint,
  removeRotate3DFromTarget,
  rotate3DPoint,
  sanitizeRotate3DParams,
} from '../utils/rotate3dHelpers';
import { ThemeMode } from '../types';

interface Rotate3DCubeWidgetProps {
  vertical: number;
  horizontal: number;
  onChange: (vertical: number, horizontal: number) => void;
  isDark: boolean;
  disabled?: boolean;
}

const CUBE_HALF = 44;
const CUBE_CAM_DIST = 225;
const CUBE_VERTICES: [number, number, number][] = [
  [-CUBE_HALF, -CUBE_HALF, CUBE_HALF], // 0: front-top-left
  [CUBE_HALF, -CUBE_HALF, CUBE_HALF], // 1: front-top-right
  [CUBE_HALF, CUBE_HALF, CUBE_HALF], // 2: front-bottom-right
  [-CUBE_HALF, CUBE_HALF, CUBE_HALF], // 3: front-bottom-left
  [-CUBE_HALF, -CUBE_HALF, -CUBE_HALF], // 4: back-top-left
  [CUBE_HALF, -CUBE_HALF, -CUBE_HALF], // 5: back-top-right
  [CUBE_HALF, CUBE_HALF, -CUBE_HALF], // 6: back-bottom-right
  [-CUBE_HALF, CUBE_HALF, -CUBE_HALF], // 7: back-bottom-left
];

const CUBE_FACES: { indices: [number, number, number, number]; isFront: boolean }[] = [
  { indices: [4, 5, 6, 7], isFront: false }, // Back
  { indices: [0, 3, 7, 4], isFront: false }, // Left
  { indices: [1, 2, 6, 5], isFront: false }, // Right
  { indices: [0, 1, 5, 4], isFront: false }, // Top
  { indices: [3, 2, 6, 7], isFront: false }, // Bottom
  { indices: [0, 1, 2, 3], isFront: true }, // Front
];

const CUBE_EDGES: [number, number][] = [
  [0, 1], [1, 2], [2, 3], [3, 0], // front
  [4, 5], [5, 6], [6, 7], [7, 4], // back
  [0, 4], [1, 5], [2, 6], [3, 7], // connectors
];

const Rotate3DCubeWidget: React.FC<Rotate3DCubeWidgetProps> = ({
  vertical,
  horizontal,
  onChange,
  isDark,
  disabled = false,
}) => {
  const dragRef = useRef<{
    startX: number;
    startY: number;
    startV: number;
    startH: number;
  } | null>(null);
  const [dragging, setDragging] = useState(false);

  const handlePointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (disabled) return;
    e.preventDefault();
    e.stopPropagation();
    dragRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      startV: vertical,
      startH: horizontal,
    };
    setDragging(true);

    const onMove = (ev: PointerEvent) => {
      const start = dragRef.current;
      if (!start) return;
      const dx = ev.clientX - start.startX;
      const dy = ev.clientY - start.startY;
      // Intuitive drag: horizontal mouse motion turns cube left/right, vertical tilts top/bottom
      const nextH = clampRotate3DAngle(start.startH - dx * 0.9);
      const nextV = clampRotate3DAngle(start.startV + dy * 0.9);
      onChange(nextV, nextH);
    };

    const onUp = () => {
      dragRef.current = null;
      setDragging(false);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const viewSize = 180;
  const center = viewSize / 2;

  const rotated = CUBE_VERTICES.map(([vx, vy, vz]) =>
    rotate3DPoint(vx, vy, vz, vertical, horizontal)
  );
  const projected = rotated.map((p) => {
    const pt = project3DPoint(p, CUBE_CAM_DIST);
    return { x: center + pt.x, y: center + pt.y, z: p.z };
  });

  // Sort faces back-to-front by average rotated Z
  const sortedFaces = CUBE_FACES.map((face) => {
    const avgZ =
      face.indices.reduce((sum, idx) => sum + rotated[idx].z, 0) / face.indices.length;
    return { ...face, avgZ };
  }).sort((a, b) => a.avgZ - b.avgZ);

  const edgeColor = isDark ? '#d4d4d8' : '#18181b';
  const baseFill = isDark ? 'rgba(130, 140, 210, 0.24)' : 'rgba(218, 222, 245, 0.56)';
  const frontFill = isDark ? 'rgba(155, 165, 232, 0.34)' : 'rgba(229, 231, 248, 0.62)';

  return (
    <div className="flex items-center justify-center py-2">
      <svg
        width={viewSize}
        height={viewSize}
        viewBox={`0 0 ${viewSize} ${viewSize}`}
        onPointerDown={handlePointerDown}
        role="slider"
        aria-label="3D Rotate cube"
        tabIndex={disabled ? -1 : 0}
        onKeyDown={(e) => {
          if (disabled) return;
          const step = e.shiftKey ? 10 : 1;
          if (e.key === 'ArrowUp') {
            e.preventDefault();
            onChange(clampRotate3DAngle(vertical - step), horizontal);
          } else if (e.key === 'ArrowDown') {
            e.preventDefault();
            onChange(clampRotate3DAngle(vertical + step), horizontal);
          } else if (e.key === 'ArrowLeft') {
            e.preventDefault();
            onChange(vertical, clampRotate3DAngle(horizontal + step));
          } else if (e.key === 'ArrowRight') {
            e.preventDefault();
            onChange(vertical, clampRotate3DAngle(horizontal - step));
          }
        }}
        className={`select-none touch-none outline-none ${
          disabled ? 'cursor-default' : dragging ? 'cursor-grabbing' : 'cursor-grab'
        }`}
      >
        <title>Drag cube to rotate (Vertical: {vertical}°, Horizontal: {horizontal}°)</title>
        {sortedFaces.map((face, i) => {
          const pts = face.indices
            .map((idx) => `${projected[idx].x.toFixed(1)},${projected[idx].y.toFixed(1)}`)
            .join(' ');
          return (
            <polygon
              key={i}
              points={pts}
              fill={face.isFront ? frontFill : baseFill}
              stroke="none"
            />
          );
        })}
        {CUBE_EDGES.map(([a, b], i) => (
          <line
            key={i}
            x1={projected[a].x}
            y1={projected[a].y}
            x2={projected[b].x}
            y2={projected[b].y}
            stroke={edgeColor}
            strokeWidth={1.1}
            strokeLinejoin="round"
            strokeLinecap="round"
          />
        ))}
      </svg>
    </div>
  );
};

interface AngleSpinnerProps {
  label: string;
  value: number;
  onChange: (next: number) => void;
  isDark: boolean;
  disabled?: boolean;
}

const AngleSpinner: React.FC<AngleSpinnerProps> = ({
  label,
  value,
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

  const commit = (raw: number) => {
    onChange(Math.max(-180, Math.min(180, Math.round(raw))));
  };

  return (
    <div>
      <div className={`text-[11px] mb-1 ${isDark ? 'text-zinc-300' : 'text-zinc-800'}`}>
        {label}:
      </div>
      <div className="inline-flex items-stretch h-[24px]">
        <input
          type="number"
          min={-180}
          max={180}
          step={1}
          disabled={disabled}
          value={value}
          onChange={(e) => {
            const parsed = Number(e.target.value);
            if (e.target.value === '' || e.target.value === '-') return;
            if (Number.isFinite(parsed)) commit(parsed);
          }}
          className={`w-[72px] h-full px-1.5 border text-[12px] outline-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none ${inputCls}`}
        />
        <div className="flex flex-col w-[16px] h-full">
          <button
            type="button"
            disabled={disabled}
            aria-label={`Increase ${label}`}
            onClick={() => commit(value + 1)}
            className={`flex-1 flex items-center justify-center border-t border-r cursor-pointer ${stepBtnCls}`}
          >
            <ChevronUp className="w-2.5 h-2.5" />
          </button>
          <button
            type="button"
            disabled={disabled}
            aria-label={`Decrease ${label}`}
            onClick={() => commit(value - 1)}
            className={`flex-1 flex items-center justify-center border-t border-r border-b cursor-pointer ${stepBtnCls}`}
          >
            <ChevronDown className="w-2.5 h-2.5" />
          </button>
        </div>
      </div>
    </div>
  );
};

interface Rotate3DControlsPanelProps {
  params: Rotate3DParams;
  onChange: (next: Rotate3DParams) => void;
  onReset?: () => void;
  theme?: ThemeMode;
  collapsible?: boolean;
  defaultExpanded?: boolean;
  disabled?: boolean;
  onRemoveRotate3D?: () => void;
  hasActiveRotate3D?: boolean;
}

export const Rotate3DControlsPanel: React.FC<Rotate3DControlsPanelProps> = ({
  params,
  onChange,
  onReset,
  theme = 'light',
  collapsible = true,
  defaultExpanded = true,
  disabled = false,
  onRemoveRotate3D,
  hasActiveRotate3D = false,
}) => {
  const isDark = theme === 'dark';
  const [expanded, setExpanded] = useState(defaultExpanded);
  const safe = sanitizeRotate3DParams(params);

  const update = (patch: Partial<Rotate3DParams>) => {
    onChange(sanitizeRotate3DParams({ ...safe, ...patch }));
  };

  const mutedTextCls = isDark ? 'text-zinc-300' : 'text-zinc-700';

  return (
    <div className={`text-[12px] select-none ${disabled ? 'opacity-60 pointer-events-none' : ''}`}>
      {/* Header row matching ▲ 3D Rotate   ↻  ☑ */}
      <div className="flex items-center justify-between mb-1.5">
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
          <span>3D Rotate</span>
        </button>

        <div className="flex items-center gap-2">
          <button
            type="button"
            title="Reset 3D Rotate parameters"
            onClick={() => {
              if (onReset) onReset();
              else onChange({ ...DEFAULT_ROTATE3D_PARAMS });
            }}
            className={`p-0.5 rounded hover:bg-black/10 dark:hover:bg-white/10 transition-colors cursor-pointer ${mutedTextCls}`}
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
          <input
            type="checkbox"
            title="Enable / Preview 3D Rotate"
            checked={safe.enabled}
            onChange={(e) => update({ enabled: e.target.checked })}
            className="w-3.5 h-3.5 accent-[#0078d7] cursor-pointer"
          />
        </div>
      </div>

      {(!collapsible || expanded) && (
        <div className="space-y-3 pl-0.5">
          <Rotate3DCubeWidget
            vertical={safe.vertical}
            horizontal={safe.horizontal}
            onChange={(v, h) => update({ vertical: v, horizontal: h })}
            isDark={isDark}
            disabled={disabled}
          />

          <div className="space-y-2.5">
            <AngleSpinner
              label="Vertical"
              value={safe.vertical}
              onChange={(v) => update({ vertical: v })}
              isDark={isDark}
              disabled={disabled}
            />

            <AngleSpinner
              label="Horizontal"
              value={safe.horizontal}
              onChange={(h) => update({ horizontal: h })}
              isDark={isDark}
              disabled={disabled}
            />

            <label className="inline-flex items-center gap-2 pt-0.5 cursor-pointer text-[12px]">
              <input
                type="checkbox"
                checked={safe.bestFit}
                onChange={(e) => update({ bestFit: e.target.checked })}
                className="w-3.5 h-3.5 accent-[#0078d7] cursor-pointer"
              />
              <span>
                <span className="underline">B</span>est fit
              </span>
            </label>
          </div>

          {onRemoveRotate3D && hasActiveRotate3D && (
            <button
              type="button"
              onClick={onRemoveRotate3D}
              className={`w-full py-1 rounded text-[10px] border cursor-pointer ${
                isDark
                  ? 'bg-[#565a62] hover:bg-zinc-700 text-zinc-300 border-zinc-700'
                  : 'bg-white hover:bg-zinc-100 text-zinc-700 border-zinc-300'
              }`}
            >
              Remove 3D Rotate
            </button>
          )}
        </div>
      )}
    </div>
  );
};

interface LiveRotate3DSectionProps {
  canvas: fabric.Canvas | null;
  selectedObject: fabric.FabricObject | null;
  theme?: ThemeMode;
  defaultExpanded?: boolean;
  onRefresh?: () => void;
}

export const LiveRotate3DSection: React.FC<LiveRotate3DSectionProps> = ({
  canvas,
  selectedObject,
  theme = 'light',
  defaultExpanded,
  onRefresh,
}) => {
  const initial = extractTargetRotate3DForUi(selectedObject);
  const [params, setParams] = useState<Rotate3DParams>(() =>
    initial.hasRotate3D ? initial.params : { ...DEFAULT_ROTATE3D_PARAMS, enabled: false }
  );
  const [hasRotate3D, setHasRotate3D] = useState<boolean>(initial.hasRotate3D);

  useEffect(() => {
    const next = extractTargetRotate3DForUi(selectedObject);
    setParams(next.hasRotate3D ? next.params : { ...DEFAULT_ROTATE3D_PARAMS, enabled: false });
    setHasRotate3D(next.hasRotate3D);
  }, [selectedObject]);

  const commitParams = async (next: Rotate3DParams) => {
    setParams(next);
    setHasRotate3D(true);
    if (!canvas || !selectedObject) return;
    const activeTarget = canvas.getActiveObject() || selectedObject;
    await applyRotate3DParamsToTarget(canvas, activeTarget, next);
    onRefresh?.();
  };

  return (
    <Rotate3DControlsPanel
      params={params}
      disabled={!selectedObject}
      hasActiveRotate3D={hasRotate3D}
      onChange={(next) => {
        const toggledCheckboxOnly = next.enabled !== params.enabled;
        const resolved = toggledCheckboxOnly ? next : { ...next, enabled: true };
        void commitParams(resolved);
      }}
      onReset={() => void commitParams({ ...DEFAULT_ROTATE3D_PARAMS })}
      onRemoveRotate3D={async () => {
        if (!canvas || !selectedObject) return;
        const activeTarget = canvas.getActiveObject() || selectedObject;
        await removeRotate3DFromTarget(canvas, activeTarget);
        setParams({ ...DEFAULT_ROTATE3D_PARAMS });
        setHasRotate3D(false);
        onRefresh?.();
      }}
      theme={theme}
      collapsible={true}
      defaultExpanded={defaultExpanded ?? initial.hasRotate3D}
    />
  );
};
