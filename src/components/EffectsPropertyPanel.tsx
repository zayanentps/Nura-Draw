import React, { useEffect, useRef, useState } from 'react';
import {
  EffectParamField,
  EffectParamValues,
  EffectSchema,
  USER_DEFINED_KERNELS,
  getDefaultEffectValues,
} from '../utils/effectsCatalog';
import { CANVAS_TEXTURES, getCanvasTextureThumbUrl } from '../utils/canvasTexturePatterns';

interface EffectsPropertyPanelProps {
  schema: EffectSchema;
  values: EffectParamValues;
  onChange: (next: EffectParamValues) => void;
  isDark: boolean;
  pickCenterActive: boolean;
  onTogglePickCenter: () => void;
  eyedropperKey?: string | null;
  onToggleEyedropper?: (key: string) => void;
}

const MiniAngleDial: React.FC<{
  angle: number;
  onChange: (deg: number) => void;
  isDark: boolean;
}> = ({ angle, onChange, isDark }) => {
  const ref = useRef<SVGSVGElement | null>(null);
  const dragging = useRef(false);

  const update = (cx: number, cy: number) => {
    if (!ref.current) return;
    const r = ref.current.getBoundingClientRect();
    const deg = (Math.atan2(cy - (r.top + r.height * 0.5), cx - (r.left + r.width * 0.5)) * 180) / Math.PI;
    onChange(Math.round((deg + 360) % 360));
  };

  useEffect(() => {
    const onMove = (e: MouseEvent) => {
      if (dragging.current) update(e.clientX, e.clientY);
    };
    const onUp = () => {
      dragging.current = false;
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    return () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
  });

  const rad = (angle * Math.PI) / 180;
  return (
    <svg
      ref={ref}
      width={32}
      height={32}
      viewBox="0 0 32 32"
      className="cursor-pointer select-none shrink-0"
      onMouseDown={(e) => {
        dragging.current = true;
        update(e.clientX, e.clientY);
      }}
      aria-label="Drag to adjust angle"
    >
      <title>Drag to adjust angle</title>
      <circle
        cx="16"
        cy="16"
        r="12"
        fill={isDark ? '#1A2742' : '#E2E8F0'}
        stroke={isDark ? '#475569' : '#94A3B8'}
        strokeWidth="1.2"
      />
      <line
        x1="16"
        y1="16"
        x2={16 + Math.cos(rad) * 12}
        y2={16 + Math.sin(rad) * 12}
        stroke={isDark ? '#94A3B8' : '#475569'}
        strokeWidth="1.1"
      />
      <circle
        cx={16 + Math.cos(rad) * 7.5}
        cy={16 + Math.sin(rad) * 7.5}
        r="2.8"
        fill={isDark ? '#F1F5F9' : '#0F172A'}
      />
    </svg>
  );
};

export const EffectsPropertyPanel: React.FC<EffectsPropertyPanelProps> = ({
  schema,
  values,
  onChange,
  isDark,
  pickCenterActive,
  onTogglePickCenter,
  eyedropperKey = null,
  onToggleEyedropper,
}) => {
  const [focusedField, setFocusedField] = useState<string | null>(null);
  const [draftVal, setDraftVal] = useState('');

  const enabled = values.enabled !== false;
  const labelCls = isDark ? 'text-[#F1F5F9]' : 'text-[#0F172A]';
  const mutedCls = isDark ? 'text-[#94A3B8]' : 'text-[#475569]';
  const inputCls = isDark
    ? 'bg-[#1A2742] border-[#2B3B59] text-[#F1F5F9] focus:border-[#3B6EF5]'
    : 'bg-white border-[#CBD5E1] text-[#0F172A] focus:border-[#2563EB]';

  const setField = (key: string, val: any) => {
    // Auto-populate 3x3 kernel when switching User Defined preset
    if (schema.id === 'user_defined' && key === 'preset' && USER_DEFINED_KERNELS[val]) {
      const k = USER_DEFINED_KERNELS[val];
      onChange({
        ...values,
        preset: val,
        matrix: [...k.matrix],
        divisor: k.divisor,
        offset: k.offset,
      });
      return;
    }
    // Maintain proportional Brick Width / Brick Height when locked in Brick Wall
    if (schema.id === 'brick_wall' && values.maintainAspect) {
      if (key === 'brickWidth') {
        const prevW = Math.max(1, Number(values.brickWidth ?? 71));
        const prevH = Math.max(1, Number(values.brickHeight ?? 33));
        const nextW = Math.max(10, Math.min(400, Number(val)));
        const nextH = Math.max(10, Math.min(400, Math.round((nextW * prevH) / prevW)));
        onChange({ ...values, brickWidth: nextW, brickHeight: nextH });
        return;
      }
      if (key === 'brickHeight') {
        const prevW = Math.max(1, Number(values.brickWidth ?? 71));
        const prevH = Math.max(1, Number(values.brickHeight ?? 33));
        const nextH = Math.max(10, Math.min(400, Number(val)));
        const nextW = Math.max(10, Math.min(400, Math.round((nextH * prevW) / prevH)));
        onChange({ ...values, brickWidth: nextW, brickHeight: nextH });
        return;
      }
    }
    onChange({ ...values, [key]: val });
  };

  const renderField = (field: EffectParamField) => {
    const val = values[field.key];

    if (field.type === 'slider') {
      const min = field.min ?? 0;
      const max = field.max ?? 100;
      const step = field.step ?? 1;
      const num = typeof val === 'number' ? val : Number(field.defaultValue);
      const isFocused = focusedField === field.key;
      const displayStr = isFocused
        ? draftVal
        : `${step < 1 ? num.toFixed(1) : Math.round(num)}${field.suffix || ''}`;

      return (
        <div key={field.key} className="space-y-1">
          <div className={`text-[11px] font-medium ${labelCls}`}>{field.label}</div>
          <div className="flex items-center gap-2">
            <div className="relative flex-1 flex items-center h-4">
              {field.gradientBg && (
                <div
                  className={`absolute inset-x-0 h-1.5 rounded-full pointer-events-none border ${
                    isDark ? 'border-[#2B3B59]' : 'border-[#CBD5E1]'
                  }`}
                  style={{ background: field.gradientBg }}
                />
              )}
              <input
                type="range"
                min={min}
                max={max}
                step={step}
                value={num}
                onChange={(e) => setField(field.key, Number(e.target.value))}
                className={`relative w-full cursor-pointer ${
                  field.gradientBg
                    ? 'appearance-none bg-transparent h-3 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:w-2.5 [&::-webkit-slider-thumb]:h-4 [&::-webkit-slider-thumb]:rounded-[2px] [&::-webkit-slider-thumb]:bg-white [&::-webkit-slider-thumb]:border [&::-webkit-slider-thumb]:border-[#475569]'
                    : 'accent-[#2563EB] h-1.5'
                }`}
              />
            </div>
            <input
              type="text"
              value={displayStr}
              onFocus={() => {
                setFocusedField(field.key);
                setDraftVal(step < 1 ? num.toFixed(1) : String(Math.round(num)));
              }}
              onChange={(e) => setDraftVal(e.target.value)}
              onBlur={() => {
                const parsed = parseFloat(draftVal.replace(/[^\d.-]/g, ''));
                if (Number.isFinite(parsed)) {
                  setField(field.key, Math.max(min, Math.min(max, parsed)));
                }
                setFocusedField(null);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
              }}
              className={`w-14 px-1.5 py-0.5 text-[11px] font-mono text-right rounded border outline-none ${inputCls}`}
            />
          </div>
        </div>
      );
    }

    if (field.type === 'number') {
      const min = field.min ?? 0;
      const max = field.max ?? 400;
      const step = field.step ?? 1;
      const num = typeof val === 'number' ? val : Number(field.defaultValue);
      return (
        <div key={field.key} className="space-y-1">
          <div className={`text-[11px] font-medium ${labelCls}`}>{field.label}</div>
          <input
            type="number"
            min={min}
            max={max}
            step={step}
            value={step < 1 ? Number(num.toFixed(1)) : Math.round(num)}
            onChange={(e) => {
              const parsed = parseFloat(e.target.value);
              if (Number.isFinite(parsed)) {
                setField(field.key, Math.max(min, Math.min(max, parsed)));
              }
            }}
            className={`w-20 px-1.5 py-0.5 text-[11px] font-mono rounded border outline-none ${inputCls}`}
          />
        </div>
      );
    }

    if (field.type === 'seed') {
      const min = field.min ?? 1;
      const max = field.max ?? 999;
      const num = typeof val === 'number' ? val : Number(field.defaultValue);
      return (
        <div key={field.key} className="flex items-center gap-1.5 pt-0.5">
          <button
            type="button"
            onClick={() => {
              let next = Math.floor(Math.random() * (max - min + 1)) + min;
              if (next === Math.round(num) && max > min) {
                next = num >= max ? min : num + 1;
              }
              setField(field.key, next);
            }}
            className={`px-3 h-6 text-[11px] font-medium rounded border cursor-pointer shrink-0 transition-colors ${
              isDark
                ? 'bg-[#1A2742] hover:bg-[#243559] border-[#2B3B59] text-[#F1F5F9]'
                : 'bg-[#E2E8F0] hover:bg-[#CBD5E1] border-[#94A3B8] text-[#0F172A]'
            }`}
          >
            {field.label}
          </button>
          <input
            type="number"
            min={min}
            max={max}
            step={1}
            value={Math.round(num)}
            onChange={(e) => {
              const parsed = parseInt(e.target.value, 10);
              if (Number.isFinite(parsed)) {
                setField(field.key, Math.max(min, Math.min(max, parsed)));
              }
            }}
            className={`w-16 h-6 px-1.5 text-[11px] font-mono rounded border outline-none ${inputCls}`}
          />
        </div>
      );
    }

    if (field.type === 'checkbox') {
      return (
        <label
          key={field.key}
          className={`flex items-center gap-2 cursor-pointer select-none ${labelCls}`}
        >
          <input
            type="checkbox"
            checked={Boolean(val)}
            onChange={(e) => setField(field.key, e.target.checked)}
            className="w-3.5 h-3.5 accent-[#2563EB] cursor-pointer"
          />
          <span>{field.label}</span>
        </label>
      );
    }

    if (field.type === 'radio') {
      const selected = String(val ?? field.defaultValue);
      return (
        <div key={field.key} className="space-y-1.5">
          <div className={`text-[11px] font-medium ${labelCls}`}>{field.label}</div>
          <div className="space-y-1 pl-0.5">
            {(field.options || []).map((opt) => (
              <label
                key={opt.value}
                className={`flex items-center gap-2 cursor-pointer select-none text-[11px] ${labelCls}`}
              >
                <input
                  type="radio"
                  name={`${schema.id}_${field.key}`}
                  value={opt.value}
                  checked={selected === opt.value}
                  onChange={() => setField(field.key, opt.value)}
                  className="w-3.5 h-3.5 accent-[#2563EB] cursor-pointer"
                />
                <span>{opt.label}</span>
              </label>
            ))}
          </div>
        </div>
      );
    }

    if (field.type === 'texture_gallery') {
      const selectedId = String(val ?? field.defaultValue);
      return (
        <div key={field.key} className="space-y-1">
          <div className={`text-[11px] font-medium ${labelCls}`}>{field.label}</div>
          <div
            className={`max-h-[146px] overflow-y-auto p-1.5 border rounded grid grid-cols-2 gap-1.5 ${
              isDark ? 'bg-[#1A2742] border-[#2B3B59]' : 'bg-white border-[#CBD5E1]'
            }`}
          >
            {CANVAS_TEXTURES.map((tex) => {
              const isSelected = selectedId === tex.id;
              const thumb = getCanvasTextureThumbUrl(tex.id);
              return (
                <button
                  key={tex.id}
                  type="button"
                  title={tex.label}
                  onClick={() => setField(field.key, tex.id)}
                  className={`group flex flex-col overflow-hidden rounded border cursor-pointer transition-colors ${
                    isSelected
                      ? 'border-[#2563EB] ring-1 ring-[#2563EB]'
                      : isDark
                      ? 'border-[#2B3B59] hover:border-[#64748B]'
                      : 'border-[#CBD5E1] hover:border-[#64748B]'
                  }`}
                >
                  <div className="w-full aspect-[4/3] overflow-hidden bg-zinc-300">
                    {thumb && (
                      <img
                        src={thumb}
                        alt={tex.label}
                        className="w-full h-full object-cover block"
                        draggable={false}
                      />
                    )}
                  </div>
                  <span
                    className={`w-full px-1 py-0.5 text-[9.5px] truncate text-center ${
                      isSelected
                        ? 'bg-[#2563EB] text-white font-medium'
                        : isDark
                        ? 'bg-[#0F172A]/60 text-[#CBD5E1]'
                        : 'bg-[#F1F5F9] text-[#334155]'
                    }`}
                  >
                    {tex.label}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      );
    }

    if (field.type === 'select') {
      return (
        <div key={field.key} className="space-y-1">
          <div className={`text-[11px] font-medium ${labelCls}`}>{field.label}</div>
          <select
            value={String(val ?? field.defaultValue)}
            onChange={(e) => setField(field.key, e.target.value)}
            className={`w-full px-2 py-1 text-[11px] rounded border outline-none ${inputCls}`}
          >
            {(field.options || []).map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>
      );
    }

    if (field.type === 'color') {
      const hex = String(val ?? field.defaultValue);
      const isDropping = eyedropperKey === field.key;
      return (
        <div key={field.key} className="space-y-1">
          <div className={`text-[11px] font-medium ${labelCls}`}>{field.label}</div>
          <div className="flex items-center gap-1.5">
            <label
              className={`flex items-center h-6 border rounded overflow-hidden cursor-pointer ${inputCls}`}
            >
              <span className="w-8 h-full block border-r border-black/10" style={{ backgroundColor: hex }} />
              <span className={`px-1 text-[9px] ${mutedCls}`}>▾</span>
              <input
                type="color"
                value={hex}
                onChange={(e) => setField(field.key, e.target.value)}
                className="sr-only"
              />
            </label>
            {field.withEyedropper && onToggleEyedropper && (
              <button
                type="button"
                title={isDropping ? 'Click preview to sample color' : 'Sample color from preview'}
                onClick={() => onToggleEyedropper(field.key)}
                className={`w-6 h-6 flex items-center justify-center rounded border cursor-pointer transition-colors ${
                  isDropping
                    ? 'bg-[#2563EB] border-[#2563EB] text-white'
                    : isDark
                    ? 'bg-[#1A2742] hover:bg-[#243559] border-[#2B3B59] text-[#CBD5E1]'
                    : 'bg-white hover:bg-[#E2E8F0] border-[#CBD5E1] text-[#334155]'
                }`}
              >
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="m2 22 1-1h3l9-9" />
                  <path d="M3 21v-3l9-9" />
                  <path d="m15 6 3.4-3.4a2.1 2.1 0 1 1 3 3L18 9l.4.4a2.1 2.1 0 1 1-3 3l-3.8-3.8a2.1 2.1 0 1 1 3-3l.4.4Z" />
                </svg>
              </button>
            )}
          </div>
        </div>
      );
    }

    if (field.type === 'angle') {
      const deg = typeof val === 'number' ? val : Number(field.defaultValue);
      return (
        <div key={field.key} className="space-y-1">
          <div className={`text-[11px] font-medium ${labelCls}`}>{field.label}</div>
          <div className="flex items-center gap-2">
            <MiniAngleDial angle={deg} onChange={(d) => setField(field.key, d)} isDark={isDark} />
            <input
              type="number"
              min={0}
              max={360}
              value={Math.round(deg)}
              onChange={(e) => setField(field.key, Math.max(0, Math.min(360, Number(e.target.value) || 0)))}
              className={`w-16 px-1.5 py-0.5 text-[11px] font-mono text-right rounded border outline-none ${inputCls}`}
            />
            <span className={`text-[11px] ${mutedCls}`}>°</span>
          </div>
        </div>
      );
    }

    if (field.type === 'center') {
      const pt = Array.isArray(val) && val.length >= 2 ? val : [0.5, 0.5];
      return (
        <div key={field.key} className="flex items-center justify-between gap-2 pt-0.5">
          <span className={`text-[11px] ${mutedCls}`}>
            {field.label}:{' '}
            <span className={`font-mono ${labelCls}`}>
              {Math.round(pt[0] * 100)}%, {Math.round(pt[1] * 100)}%
            </span>
          </span>
          <button
            type="button"
            onClick={onTogglePickCenter}
            className={`px-2 py-0.5 text-[11px] rounded border cursor-pointer ${
              pickCenterActive
                ? 'bg-[#2563EB] text-white border-[#2563EB]'
                : inputCls
            }`}
          >
            {pickCenterActive ? 'Click Preview' : 'Pick Center'}
          </button>
        </div>
      );
    }

    if (field.type === 'matrix3x3') {
      const mat = Array.isArray(val) && val.length === 9 ? val : [0, -1, 0, -1, 5, -1, 0, -1, 0];
      return (
        <div key={field.key} className="space-y-1">
          <div className={`text-[11px] font-medium ${labelCls}`}>{field.label}</div>
          <div className="grid grid-cols-3 gap-1">
            {mat.map((cell, idx) => (
              <input
                key={idx}
                type="number"
                value={cell}
                onChange={(e) => {
                  const next = [...mat];
                  next[idx] = Number(e.target.value) || 0;
                  setField(field.key, next);
                }}
                className={`w-full px-1 py-0.5 text-[11px] font-mono text-center rounded border outline-none ${inputCls}`}
              />
            ))}
          </div>
        </div>
      );
    }

    return null;
  };

  return (
    <div className="space-y-2.5 text-[11px]">
      <div
        className={`flex items-center justify-between pb-1.5 border-b ${
          isDark ? 'border-[#2B3B59]' : 'border-[#CBD5E1]'
        }`}
      >
        <div className="flex items-center gap-1.5 min-w-0">
          <span className={`font-semibold text-[12px] truncate ${labelCls}`}>{schema.label}</span>
          <span className={`text-[9.5px] px-1 py-0.2 rounded border shrink-0 ${
            isDark ? 'border-[#2B3B59] text-[#94A3B8]' : 'border-[#CBD5E1] text-[#475569]'
          }`}>
            {schema.category}
          </span>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => onChange(getDefaultEffectValues(schema))}
            title="Reset effect parameters"
            className={`p-0.5 rounded hover:bg-black/10 ${mutedCls}`}
          >
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
              <path d="M3 3v5h5" />
            </svg>
          </button>
          <input
            type="checkbox"
            checked={enabled}
            onChange={(e) => onChange({ ...values, enabled: e.target.checked })}
            title="Enable / disable effect"
            className="w-3.5 h-3.5 accent-[#2563EB] cursor-pointer"
          />
        </div>
      </div>

      <div className={`space-y-2.5 ${enabled ? '' : 'opacity-50 pointer-events-none'}`}>
        {schema.fields.map((field) => {
          const isOffsetDisabled =
            schema.id === 'canvas_tex' &&
            field.key === 'offset' &&
            values.tileOffset === 'stretch';
          if (isOffsetDisabled) {
            return (
              <div key={field.key} className="opacity-45 pointer-events-none">
                {renderField(field)}
              </div>
            );
          }
          return renderField(field);
        })}
      </div>
    </div>
  );
};
