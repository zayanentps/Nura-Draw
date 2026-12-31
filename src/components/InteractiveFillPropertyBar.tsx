import React from 'react';
import {
  DEFAULT_INTERACTIVE_FILL_CONFIG,
  computeInteractiveFillAngleDeg,
  extractInteractiveFillConfig,
  rotateInteractiveFillByAngle,
  type InteractiveFillConfig,
  type InteractiveFillMode,
} from '../utils/interactiveFillEngine';
import { ThemeMode } from '../types';

interface InteractiveFillPropertyBarProps {
  selectedObject: any | null;
  config: InteractiveFillConfig;
  theme?: ThemeMode;
  onUpdateConfig: (next: InteractiveFillConfig, commit?: boolean) => void;
  onDone: () => void;
}

export const InteractiveFillPropertyBar: React.FC<InteractiveFillPropertyBarProps> = ({
  selectedObject,
  config,
  theme = 'light',
  onUpdateConfig,
  onDone,
}) => {
  const isDark = theme === 'dark';
  const activeCfg: InteractiveFillConfig = selectedObject
    ? extractInteractiveFillConfig(selectedObject, config?.startColor || '#00a651')
    : config || DEFAULT_INTERACTIVE_FILL_CONFIG;

  const isFountain =
    activeCfg.mode === 'linear' ||
    activeCfg.mode === 'elliptical' ||
    activeCfg.mode === 'conical' ||
    activeCfg.mode === 'rectangular';

  const angleDeg = computeInteractiveFillAngleDeg(activeCfg);

  const btnCls = (active?: boolean) =>
    `w-[24px] h-[24px] flex items-center justify-center rounded-[2px] border transition shrink-0 cursor-pointer ${
      active
        ? isDark
          ? 'bg-[#5c6068] border-sky-400 text-white'
          : 'bg-white border-[#0078d7] text-zinc-900 shadow-inner'
        : isDark
        ? 'border-transparent text-zinc-200 hover:bg-[#575a62] hover:border-[#6a6e77]'
        : 'border-transparent text-zinc-800 hover:bg-[#e5f1fb] hover:border-[#9eb9d8]'
    }`;

  const dividerCls = `h-5 w-px shrink-0 ${isDark ? 'bg-[#646870]' : 'bg-[#c2c5cb]'}`;

  const inputShellCls = `flex items-center h-[24px] border rounded-[2px] overflow-hidden shrink-0 ${
    isDark ? 'bg-[#3b3e44] border-[#646870] text-zinc-100' : 'bg-white border-[#abadb3] text-zinc-900'
  }`;

  const setMode = (mode: InteractiveFillMode) => {
    onUpdateConfig({ ...activeCfg, mode }, true);
  };

  const swapColors = () => {
    onUpdateConfig(
      {
        ...activeCfg,
        startColor: activeCfg.endColor,
        endColor: activeCfg.startColor,
      },
      true
    );
  };

  return (
    <div className="flex items-center gap-1.5 w-full shrink-0 select-none">
      {/* Fill Mode Buttons */}
      <div className="flex items-center gap-[2px] shrink-0">
        {(
          [
            {
              id: 'none',
              title: 'No Fill',
              icon: (
                <svg viewBox="0 0 18 18" className="w-4 h-4">
                  <rect x="2" y="2" width="14" height="14" fill="#fff" stroke="#555" strokeWidth="1" />
                  <line x1="2.5" y1="15.5" x2="15.5" y2="2.5" stroke="#ef4444" strokeWidth="1.6" />
                </svg>
              ),
            },
            {
              id: 'uniform',
              title: 'Uniform Fill',
              icon: (
                <svg viewBox="0 0 18 18" className="w-4 h-4">
                  <rect x="2" y="2" width="14" height="14" fill={activeCfg.startColor} stroke="#555" strokeWidth="1" />
                </svg>
              ),
            },
            {
              id: 'linear',
              title: 'Linear Fountain Fill',
              icon: (
                <svg viewBox="0 0 18 18" className="w-4 h-4">
                  <defs>
                    <linearGradient id="if-lin" x1="0" y1="0" x2="1" y2="1">
                      <stop offset="0%" stopColor={activeCfg.startColor} />
                      <stop offset="100%" stopColor={activeCfg.endColor} />
                    </linearGradient>
                  </defs>
                  <rect x="2" y="2" width="14" height="14" fill="url(#if-lin)" stroke="#555" strokeWidth="1" />
                </svg>
              ),
            },
            {
              id: 'elliptical',
              title: 'Elliptical Fountain Fill',
              icon: (
                <svg viewBox="0 0 18 18" className="w-4 h-4">
                  <defs>
                    <radialGradient id="if-rad" cx="50%" cy="50%" r="55%">
                      <stop offset="0%" stopColor={activeCfg.startColor} />
                      <stop offset="100%" stopColor={activeCfg.endColor} />
                    </radialGradient>
                  </defs>
                  <rect x="2" y="2" width="14" height="14" fill="url(#if-rad)" stroke="#555" strokeWidth="1" />
                </svg>
              ),
            },
            {
              id: 'conical',
              title: 'Conical Fountain Fill',
              icon: (
                <svg viewBox="0 0 18 18" className="w-4 h-4">
                  <rect x="2" y="2" width="14" height="14" fill={activeCfg.endColor} stroke="#555" strokeWidth="1" />
                  <path d="M9 9L2 2h14z" fill={activeCfg.startColor} opacity="0.9" />
                  <path d="M9 9l7 7H2z" fill={activeCfg.startColor} opacity="0.55" />
                </svg>
              ),
            },
            {
              id: 'rectangular',
              title: 'Rectangular Fountain Fill',
              icon: (
                <svg viewBox="0 0 18 18" className="w-4 h-4">
                  <rect x="2" y="2" width="14" height="14" fill={activeCfg.endColor} stroke="#555" strokeWidth="1" />
                  <rect x="4.5" y="4.5" width="9" height="9" fill={activeCfg.startColor} opacity="0.6" />
                  <rect x="6.5" y="6.5" width="5" height="5" fill={activeCfg.startColor} />
                </svg>
              ),
            },
          ] as { id: InteractiveFillMode; title: string; icon: React.ReactNode }[]
        ).map((item) => (
          <button
            key={item.id}
            type="button"
            title={item.title}
            onClick={() => setMode(item.id)}
            className={btnCls(activeCfg.mode === item.id)}
          >
            {item.icon}
          </button>
        ))}
      </div>

      <div className={dividerCls} />

      {/* Start Color + Swap + End Color */}
      <div className="flex items-center gap-1 shrink-0">
        <span className="text-[10.5px] opacity-75">Start:</span>
        <input
          type="color"
          value={/^#[0-9a-f]{6}$/i.test(activeCfg.startColor) ? activeCfg.startColor : '#00a651'}
          onChange={(e) =>
            onUpdateConfig(
              {
                ...activeCfg,
                mode: activeCfg.mode === 'none' ? 'uniform' : activeCfg.mode,
                startColor: e.target.value,
              },
              true
            )
          }
          className="w-6 h-6 p-0.5 bg-white border border-[#abadb3] rounded-[2px] cursor-pointer"
          title="Start / Uniform Fill Color"
        />
        {isFountain && (
          <>
            <button
              type="button"
              onClick={swapColors}
              title="Swap / Reverse Fill Colors"
              className={btnCls(false)}
            >
              <svg viewBox="0 0 16 16" className="w-3.5 h-3.5 stroke-current fill-none" strokeWidth="1.4">
                <path d="M2 5h11M10 2l3 3-3 3M14 11H3M6 8l-3 3 3 3" />
              </svg>
            </button>
            <span className="text-[10.5px] opacity-75">End:</span>
            <input
              type="color"
              value={/^#[0-9a-f]{6}$/i.test(activeCfg.endColor) ? activeCfg.endColor : '#ffffff'}
              onChange={(e) => onUpdateConfig({ ...activeCfg, endColor: e.target.value }, true)}
              className="w-6 h-6 p-0.5 bg-white border border-[#abadb3] rounded-[2px] cursor-pointer"
              title="End Fill Color"
            />
          </>
        )}
      </div>

      {isFountain && (
        <>
          <div className={dividerCls} />

          {/* Midpoint slider */}
          <div className="flex items-center gap-1.5 shrink-0" title="Gradient midpoint balance (5% – 95%)">
            <span className="text-[10.5px] opacity-75">Mid:</span>
            <input
              type="range"
              min={5}
              max={95}
              value={Math.round(activeCfg.midpoint)}
              onChange={(e) =>
                onUpdateConfig({ ...activeCfg, midpoint: Number(e.target.value) }, false)
              }
              onMouseUp={(e) =>
                onUpdateConfig(
                  { ...activeCfg, midpoint: Number((e.target as HTMLInputElement).value) },
                  true
                )
              }
              className="w-20 h-1.5 cursor-pointer accent-[#0078d7]"
            />
            <span className="text-[10.5px] font-mono tabular-nums w-7 text-right">
              {Math.round(activeCfg.midpoint)}%
            </span>
          </div>

          <div className={dividerCls} />

          {/* Angle input */}
          <div className="flex items-center gap-1 shrink-0" title="Fill Angle (degrees)">
            <span className="text-[10.5px] opacity-75">Angle:</span>
            <div className={inputShellCls}>
              <input
                type="number"
                min={0}
                max={360}
                step={5}
                value={Math.round(angleDeg)}
                onChange={(e) => {
                  const deg = Number(e.target.value);
                  if (Number.isFinite(deg)) {
                    onUpdateConfig(rotateInteractiveFillByAngle(activeCfg, deg), true);
                  }
                }}
                className="w-10 h-full px-1 text-[11px] font-medium bg-transparent outline-none tabular-nums [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
              />
              <span className="px-1 text-[10px] opacity-65">°</span>
            </div>
          </div>
        </>
      )}

      <div className={dividerCls} />

      <button
        type="button"
        onClick={onDone}
        className={`h-[24px] px-2.5 border rounded-[2px] text-[11px] font-medium cursor-pointer shrink-0 ${
          isDark
            ? 'bg-[#3b3e44] border-[#646870] text-zinc-100 hover:border-sky-400'
            : 'bg-white border-[#abadb3] text-zinc-900 hover:bg-[#e5f1fb] hover:border-[#0078d7]'
        }`}
        title="Finish Interactive Fill and switch to Pick Tool (Esc)"
      >
        Done (Pick)
      </button>

      <span className="ml-auto text-[10.5px] opacity-75 shrink-0 hidden xl:inline">
        Drag across any object to draw a fill · Drag ■ handles or ◆ midpoint to adjust live
      </span>
    </div>
  );
};
