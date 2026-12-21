import React, { useEffect, useRef, useState } from 'react';
import {
  BUILTIN_LENS_FLARE_PRESETS,
  BUILTIN_LIGHTING_PRESETS,
  CameraEffectId,
  CameraEffectsState,
  CameraPreset,
  DEFAULT_COLORIZE_PARAMS,
  DEFAULT_DIFFUSE_PARAMS,
  DEFAULT_LENS_FLARE_PARAMS,
  DEFAULT_LIGHTING_EFFECTS_PARAMS,
  DEFAULT_PHOTO_FILTER_PARAMS,
  DEFAULT_SEPIA_TONING_PARAMS,
  DEFAULT_SPOT_FILTER_PARAMS,
  DEFAULT_TIME_MACHINE_PARAMS,
  LensFlareCategory,
  LensFlareParams,
  LightSource,
  SpotFilterMode,
  TIME_MACHINE_ERAS,
  TimeMachineEra,
  createLightSource,
} from '../utils/cameraEffectsEngine';

const LENS_FLARE_PRESETS_KEY = 'nuradraw_lens_flare_presets_v1';
const LIGHTING_PRESETS_KEY = 'nuradraw_lighting_presets_v1';

interface CameraControlsPanelProps {
  effectId: CameraEffectId;
  state: CameraEffectsState;
  onChange: (next: CameraEffectsState) => void;
  isDark: boolean;
  pickCenterActive: boolean;
  onTogglePickCenter: () => void;
  eyedropperActive: boolean;
  onToggleEyedropper: () => void;
  onNativeEyedropper?: () => Promise<string | null>;
}

const CAMERA_LABELS: Record<CameraEffectId, string> = {
  colorize: 'Colorize',
  diffuse: 'Diffuse',
  photo_filter: 'Photo Filter',
  lens_flare: 'Lens Flare',
  lighting_effects: 'Lighting Effects',
  sepia_toning: 'Sepia Toning',
  spot_filter: 'Spot Filter',
  time_machine: 'Time Machine',
};

function loadPresets<T>(key: string): CameraPreset<T>[] {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function savePresets<T>(key: string, presets: CameraPreset<T>[]): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(presets));
  } catch {
    // ignore storage errors
  }
}

interface NumberInputProps {
  value: number;
  min: number;
  max: number;
  step?: number;
  suffix?: string;
  onChange: (val: number) => void;
  isDark: boolean;
  className?: string;
}

const NumberBox: React.FC<NumberInputProps> = ({
  value,
  min,
  max,
  step = 1,
  suffix = '',
  onChange,
  isDark,
  className = 'w-14',
}) => {
  const [draft, setDraft] = useState(String(value));
  const [focused, setFocused] = useState(false);

  useEffect(() => {
    if (!focused) setDraft(step < 1 ? Number(value.toFixed(3)).toString() : String(Math.round(value)));
  }, [value, focused, step]);

  const commit = (raw: string) => {
    const parsed = parseFloat(raw.replace(/[^\d.-]/g, ''));
    if (Number.isFinite(parsed)) {
      const clamped = Math.max(min, Math.min(max, parsed));
      onChange(step < 1 ? Math.round(clamped * 1000) / 1000 : Math.round(clamped));
    } else {
      setDraft(step < 1 ? Number(value.toFixed(3)).toString() : String(Math.round(value)));
    }
  };

  return (
    <div className={`relative flex items-center ${className}`}>
      <input
        type="text"
        value={focused ? draft : suffix ? `${draft}${suffix}` : draft}
        onFocus={() => {
          setFocused(true);
          setDraft(step < 1 ? Number(value.toFixed(3)).toString() : String(Math.round(value)));
        }}
        onBlur={() => {
          setFocused(false);
          commit(draft);
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            commit(draft);
            (e.target as HTMLInputElement).blur();
          } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            onChange(Math.max(min, Math.min(max, +(value + step).toFixed(3))));
          } else if (e.key === 'ArrowDown') {
            e.preventDefault();
            onChange(Math.max(min, Math.min(max, +(value - step).toFixed(3))));
          }
        }}
        onChange={(e) => setDraft(e.target.value)}
        className={`w-full pr-4 pl-1.5 py-0.5 text-[11px] font-mono rounded border outline-none ${
          isDark
            ? 'bg-[#1A2742] border-[#2B3B59] text-[#F1F5F9] focus:border-[#3B6EF5]'
            : 'bg-white border-[#CBD5E1] text-[#0F172A] focus:border-[#2563EB]'
        }`}
      />
      <div
        className={`absolute right-0.5 inset-y-0.5 flex flex-col justify-center w-3 ${
          isDark ? 'text-[#94A3B8]' : 'text-[#475569]'
        }`}
      >
        <button
          type="button"
          tabIndex={-1}
          onClick={() => onChange(Math.max(min, Math.min(max, +(value + step).toFixed(3))))}
          className="h-1/2 flex items-center justify-center hover:text-[#2563EB] text-[7px] leading-none"
          aria-label="Increase"
        >
          ▲
        </button>
        <button
          type="button"
          tabIndex={-1}
          onClick={() => onChange(Math.max(min, Math.min(max, +(value - step).toFixed(3))))}
          className="h-1/2 flex items-center justify-center hover:text-[#2563EB] text-[7px] leading-none"
          aria-label="Decrease"
        >
          ▼
        </button>
      </div>
    </div>
  );
};

interface SliderRowProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  suffix?: string;
  gradientBg?: string;
  onChange: (val: number) => void;
  isDark: boolean;
}

const SliderRow: React.FC<SliderRowProps> = ({
  label,
  value,
  min,
  max,
  step = 1,
  suffix = '',
  gradientBg,
  onChange,
  isDark,
}) => {
  return (
    <div className="space-y-1">
      <div className={`text-[11px] font-medium ${isDark ? 'text-[#F1F5F9]' : 'text-[#0F172A]'}`}>
        {label}
      </div>
      <div className="flex items-center gap-2">
        <div className="relative flex-1 flex items-center h-4">
          {gradientBg && (
            <div
              className={`absolute inset-x-0 h-1.5 rounded-full pointer-events-none border ${
                isDark ? 'border-[#2B3B59]' : 'border-[#CBD5E1]'
              }`}
              style={{ background: gradientBg }}
            />
          )}
          <input
            type="range"
            min={min}
            max={max}
            step={step}
            value={value}
            onChange={(e) => onChange(Number(e.target.value))}
            className={`relative w-full cursor-pointer ${
              gradientBg
                ? 'appearance-none bg-transparent h-3 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:w-2.5 [&::-webkit-slider-thumb]:h-4 [&::-webkit-slider-thumb]:rounded-[2px] [&::-webkit-slider-thumb]:bg-white [&::-webkit-slider-thumb]:border [&::-webkit-slider-thumb]:border-[#475569] [&::-webkit-slider-thumb]:shadow-sm'
                : 'accent-[#2563EB] h-1.5'
            }`}
          />
        </div>
        <NumberBox
          value={value}
          min={min}
          max={max}
          step={step}
          suffix={suffix}
          onChange={onChange}
          isDark={isDark}
        />
      </div>
    </div>
  );
};

interface AngleDialProps {
  angle: number;
  onChange: (angle: number) => void;
  isDark: boolean;
}

const AngleDial: React.FC<AngleDialProps> = ({ angle, onChange, isDark }) => {
  const ref = useRef<SVGSVGElement | null>(null);
  const dragging = useRef(false);

  const updateFromClient = (clientX: number, clientY: number) => {
    if (!ref.current) return;
    const rect = ref.current.getBoundingClientRect();
    const cx = rect.left + rect.width * 0.5;
    const cy = rect.top + rect.height * 0.5;
    const deg = (Math.atan2(clientY - cy, clientX - cx) * 180) / Math.PI;
    onChange(Math.round((deg + 360) % 360));
  };

  useEffect(() => {
    const onMove = (e: MouseEvent) => {
      if (!dragging.current) return;
      updateFromClient(e.clientX, e.clientY);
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
  const cx = 18;
  const cy = 18;
  const r = 13;
  const dotX = cx + Math.cos(rad) * 8.5;
  const dotY = cy + Math.sin(rad) * 8.5;

  return (
    <svg
      ref={ref}
      width={36}
      height={36}
      viewBox="0 0 36 36"
      className="cursor-pointer select-none shrink-0"
      onMouseDown={(e) => {
        dragging.current = true;
        updateFromClient(e.clientX, e.clientY);
      }}
      aria-label="Drag to adjust light angle"
    >
      <title>Drag to adjust light angle</title>
      <circle
        cx={cx}
        cy={cy}
        r={r}
        fill={isDark ? '#1A2742' : '#E2E8F0'}
        stroke={isDark ? '#475569' : '#94A3B8'}
        strokeWidth="1.2"
      />
      <line
        x1={cx}
        y1={cy}
        x2={cx + Math.cos(rad) * r}
        y2={cy + Math.sin(rad) * r}
        stroke={isDark ? '#94A3B8' : '#475569'}
        strokeWidth="1"
      />
      <circle
        cx={dotX}
        cy={dotY}
        r="3.2"
        fill={isDark ? '#F1F5F9' : '#0F172A'}
      />
    </svg>
  );
};

const ColorPickerRow: React.FC<{
  label?: string;
  color: string;
  onChange: (hex: string) => void;
  isDark: boolean;
  showEyedropper?: boolean;
  eyedropperActive?: boolean;
  onEyedropper?: () => void;
}> = ({
  label = 'Color',
  color,
  onChange,
  isDark,
  showEyedropper,
  eyedropperActive,
  onEyedropper,
}) => {
  return (
    <div className="space-y-1">
      <div className={`text-[11px] font-medium ${isDark ? 'text-[#F1F5F9]' : 'text-[#0F172A]'}`}>
        {label}
      </div>
      <div className="flex items-center gap-1.5">
        <label
          className={`flex items-center h-6 border rounded overflow-hidden cursor-pointer ${
            isDark ? 'border-[#2B3B59] bg-[#1A2742]' : 'border-[#CBD5E1] bg-white'
          }`}
          title="Choose color"
        >
          <span
            className="w-8 h-full block border-r border-black/10"
            style={{ backgroundColor: color }}
          />
          <span className={`px-1 text-[9px] ${isDark ? 'text-[#94A3B8]' : 'text-[#475569]'}`}>▾</span>
          <input
            type="color"
            value={color}
            onChange={(e) => onChange(e.target.value)}
            className="sr-only"
          />
        </label>
        {showEyedropper && (
          <button
            type="button"
            onClick={onEyedropper}
            title="Pick color from image"
            className={`h-6 w-6 flex items-center justify-center rounded border text-[11px] ${
              eyedropperActive
                ? 'bg-[#2563EB] text-white border-[#2563EB]'
                : isDark
                ? 'bg-[#1A2742] border-[#2B3B59] text-[#F1F5F9] hover:border-[#3B6EF5]'
                : 'bg-white border-[#CBD5E1] text-[#0F172A] hover:border-[#2563EB]'
            }`}
          >
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M14.5 5.5l4 4L7 21H3v-4L14.5 5.5z" />
              <path d="M13 7l4 4" />
            </svg>
          </button>
        )}
      </div>
    </div>
  );
};

export const CameraControlsPanel: React.FC<CameraControlsPanelProps> = ({
  effectId,
  state,
  onChange,
  isDark,
  pickCenterActive,
  onTogglePickCenter,
  eyedropperActive,
  onToggleEyedropper,
  onNativeEyedropper,
}) => {
  const [flarePresetName, setFlarePresetName] = useState('Default');
  const [customFlarePresets, setCustomFlarePresets] = useState<
    CameraPreset<Omit<LensFlareParams, 'enabled'>>[]
  >(() => loadPresets(LENS_FLARE_PRESETS_KEY));

  const [lightPresetName, setLightPresetName] = useState('Default');
  const [customLightPresets, setCustomLightPresets] = useState<
    CameraPreset<{ lights: Omit<LightSource, 'id'>[] }>[]
  >(() => loadPresets(LIGHTING_PRESETS_KEY));

  const [savingPreset, setSavingPreset] = useState<'flare' | 'light' | null>(null);
  const [newPresetTitle, setNewPresetTitle] = useState('');

  const section = state[effectId];
  const isEnabled = section.enabled;

  const toggleEnabled = () => {
    onChange({
      ...state,
      [effectId]: { ...section, enabled: !isEnabled },
    });
  };

  const resetEffect = () => {
    if (effectId === 'colorize') onChange({ ...state, colorize: { ...DEFAULT_COLORIZE_PARAMS } });
    else if (effectId === 'diffuse') onChange({ ...state, diffuse: { ...DEFAULT_DIFFUSE_PARAMS } });
    else if (effectId === 'photo_filter')
      onChange({ ...state, photo_filter: { ...DEFAULT_PHOTO_FILTER_PARAMS } });
    else if (effectId === 'lens_flare') {
      setFlarePresetName('Default');
      onChange({ ...state, lens_flare: { ...DEFAULT_LENS_FLARE_PARAMS } });
    } else if (effectId === 'lighting_effects') {
      setLightPresetName('Default');
      onChange({
        ...state,
        lighting_effects: {
          enabled: DEFAULT_LIGHTING_EFFECTS_PARAMS.enabled,
          lights: [createLightSource({ id: 'light_1' })],
          activeLightId: 'light_1',
        },
      });
    } else if (effectId === 'sepia_toning')
      onChange({ ...state, sepia_toning: { ...DEFAULT_SEPIA_TONING_PARAMS } });
    else if (effectId === 'spot_filter')
      onChange({ ...state, spot_filter: { ...DEFAULT_SPOT_FILTER_PARAMS } });
    else if (effectId === 'time_machine')
      onChange({ ...state, time_machine: { ...DEFAULT_TIME_MACHINE_PARAMS } });
  };

  const handleEyedropperClick = async () => {
    if (onNativeEyedropper) {
      const hex = await onNativeEyedropper();
      if (hex) {
        onChange({
          ...state,
          lens_flare: { ...state.lens_flare, color: hex },
        });
        return;
      }
    }
    onToggleEyedropper();
  };

  const allFlarePresets = [...BUILTIN_LENS_FLARE_PRESETS, ...customFlarePresets];
  const allLightPresets = [...BUILTIN_LIGHTING_PRESETS, ...customLightPresets];

  const activeLight: LightSource =
    state.lighting_effects.lights.find((l) => l.id === state.lighting_effects.activeLightId) ||
    state.lighting_effects.lights[0] ||
    createLightSource({ id: 'light_1' });

  const updateActiveLight = (patch: Partial<LightSource>) => {
    const nextLights = state.lighting_effects.lights.map((l) =>
      l.id === activeLight.id ? { ...l, ...patch } : l
    );
    onChange({
      ...state,
      lighting_effects: {
        ...state.lighting_effects,
        lights: nextLights,
      },
    });
  };

  const addLight = () => {
    const newLight = createLightSource({
      x: Math.min(0.9, activeLight.x + 0.25),
      y: Math.max(-0.2, activeLight.y + 0.12),
      angle: (activeLight.angle + 35) % 360,
      color: '#ffd9b3',
      brightness: 75,
    });
    onChange({
      ...state,
      lighting_effects: {
        ...state.lighting_effects,
        lights: [...state.lighting_effects.lights, newLight],
        activeLightId: newLight.id,
      },
    });
  };

  const removeActiveLight = () => {
    if (state.lighting_effects.lights.length <= 1) return;
    const remaining = state.lighting_effects.lights.filter((l) => l.id !== activeLight.id);
    onChange({
      ...state,
      lighting_effects: {
        ...state.lighting_effects,
        lights: remaining,
        activeLightId: remaining[0].id,
      },
    });
  };

  const btnBase = isDark
    ? 'bg-[#1A2742] border-[#2B3B59] text-[#F1F5F9] hover:border-[#3B6EF5]'
    : 'bg-white border-[#CBD5E1] text-[#0F172A] hover:border-[#2563EB]';
  const btnActive = isDark
    ? 'bg-[#3B6EF5]/25 border-[#3B6EF5] text-[#F1F5F9]'
    : 'bg-[#2563EB]/15 border-[#2563EB] text-[#0F172A]';

  const commitNewPreset = () => {
    const title = newPresetTitle.trim();
    if (!title) {
      setSavingPreset(null);
      return;
    }
    if (savingPreset === 'flare') {
      const { enabled: _ignored, ...vals } = state.lens_flare;
      const next = [...customFlarePresets.filter((p) => p.name !== title), { name: title, values: vals }];
      setCustomFlarePresets(next);
      savePresets(LENS_FLARE_PRESETS_KEY, next);
      setFlarePresetName(title);
    } else if (savingPreset === 'light') {
      const lights = state.lighting_effects.lights.map(({ id: _id, ...rest }) => rest);
      const next = [...customLightPresets.filter((p) => p.name !== title), { name: title, values: { lights } }];
      setCustomLightPresets(next);
      savePresets(LIGHTING_PRESETS_KEY, next);
      setLightPresetName(title);
    }
    setNewPresetTitle('');
    setSavingPreset(null);
  };

  return (
    <div className="space-y-3 text-[11px]">
      {/* Effect Header: Title, Reset & Enable toggle */}
      <div
        className={`flex items-center justify-between pb-1.5 border-b ${
          isDark ? 'border-[#2B3B59]' : 'border-[#CBD5E1]'
        }`}
      >
        <span className={`font-semibold text-[12px] ${isDark ? 'text-[#F1F5F9]' : 'text-[#0F172A]'}`}>
          {CAMERA_LABELS[effectId]}
        </span>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={resetEffect}
            title="Reset effect parameters"
            className={`p-0.5 rounded hover:bg-black/10 ${
              isDark ? 'text-[#94A3B8] hover:text-[#F1F5F9]' : 'text-[#475569] hover:text-[#0F172A]'
            }`}
          >
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
              <path d="M3 3v5h5" />
            </svg>
          </button>
          <input
            type="checkbox"
            checked={isEnabled}
            onChange={toggleEnabled}
            title="Enable / disable effect"
            className="w-3.5 h-3.5 accent-[#2563EB] cursor-pointer"
          />
        </div>
      </div>

      {/* 1. COLORIZE */}
      {effectId === 'colorize' && (
        <div className={`space-y-3 ${isEnabled ? '' : 'opacity-50 pointer-events-none'}`}>
          <SliderRow
            label="Hue"
            value={state.colorize.hue}
            min={0}
            max={360}
            gradientBg="linear-gradient(to right, #ff0000 0%, #ffff00 17%, #00ff00 33%, #00ffff 50%, #0000ff 67%, #ff00ff 83%, #ff0000 100%)"
            onChange={(hue) => onChange({ ...state, colorize: { ...state.colorize, hue } })}
            isDark={isDark}
          />
          <SliderRow
            label="Saturation"
            value={state.colorize.saturation}
            min={0}
            max={100}
            gradientBg={`linear-gradient(to right, #ffffff 0%, hsl(${state.colorize.hue}, 100%, 50%) 100%)`}
            onChange={(saturation) =>
              onChange({ ...state, colorize: { ...state.colorize, saturation } })
            }
            isDark={isDark}
          />
        </div>
      )}

      {/* 2. DIFFUSE */}
      {effectId === 'diffuse' && (
        <div className={`space-y-3 ${isEnabled ? '' : 'opacity-50 pointer-events-none'}`}>
          <SliderRow
            label="Level"
            value={state.diffuse.level}
            min={0}
            max={100}
            onChange={(level) => onChange({ ...state, diffuse: { ...state.diffuse, level } })}
            isDark={isDark}
          />
        </div>
      )}

      {/* 3. PHOTO FILTER */}
      {effectId === 'photo_filter' && (
        <div className={`space-y-3 ${isEnabled ? '' : 'opacity-50 pointer-events-none'}`}>
          <ColorPickerRow
            label="Color"
            color={state.photo_filter.color}
            onChange={(color) =>
              onChange({ ...state, photo_filter: { ...state.photo_filter, color } })
            }
            isDark={isDark}
          />
          <SliderRow
            label="Density"
            value={state.photo_filter.density}
            min={0}
            max={100}
            gradientBg="linear-gradient(to right, #ffffff 0%, #0f172a 100%)"
            onChange={(density) =>
              onChange({ ...state, photo_filter: { ...state.photo_filter, density } })
            }
            isDark={isDark}
          />
          <label
            className={`flex items-center gap-2 cursor-pointer select-none ${
              isDark ? 'text-[#F1F5F9]' : 'text-[#0F172A]'
            }`}
          >
            <input
              type="checkbox"
              checked={state.photo_filter.preserveLuminosity}
              onChange={(e) =>
                onChange({
                  ...state,
                  photo_filter: {
                    ...state.photo_filter,
                    preserveLuminosity: e.target.checked,
                  },
                })
              }
              className="w-3.5 h-3.5 accent-[#2563EB]"
            />
            <span>Preserve Luminosity</span>
          </label>
        </div>
      )}

      {/* 4. LENS FLARE */}
      {effectId === 'lens_flare' && (
        <div className={`space-y-2.5 ${isEnabled ? '' : 'opacity-50 pointer-events-none'}`}>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onTogglePickCenter}
              title="Click preview to place flare center"
              className={`h-7 px-2 flex items-center gap-1.5 rounded border text-[11px] ${
                pickCenterActive ? btnActive : btnBase
              }`}
            >
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M12 3v6M3 12h6M12 15v6M15 12h6" />
                <path d="M14 14l5 5" />
              </svg>
              <span>{pickCenterActive ? 'Click Preview' : 'Center'}</span>
            </button>
            <span className={`text-[10px] font-mono ${isDark ? 'text-[#94A3B8]' : 'text-[#475569]'}`}>
              {Math.round(state.lens_flare.centerX * 100)}%, {Math.round(state.lens_flare.centerY * 100)}%
            </span>
          </div>

          <div className="space-y-1">
            <div className={`text-[11px] font-medium ${isDark ? 'text-[#F1F5F9]' : 'text-[#0F172A]'}`}>
              Aspect Ratio
            </div>
            <NumberBox
              value={state.lens_flare.aspectRatio}
              min={20}
              max={200}
              className="w-20"
              onChange={(aspectRatio) =>
                onChange({ ...state, lens_flare: { ...state.lens_flare, aspectRatio } })
              }
              isDark={isDark}
            />
          </div>

          {/* Star / Sunburst toggle icons */}
          <div className="flex items-center gap-1.5 pt-0.5">
            <button
              type="button"
              onClick={() =>
                onChange({ ...state, lens_flare: { ...state.lens_flare, style: 'star' } })
              }
              title="Star Flare"
              className={`w-8 h-7 flex items-center justify-center rounded border ${
                state.lens_flare.style === 'star' ? btnActive : btnBase
              }`}
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="#f97316" stroke="#0f172a" strokeWidth="1.2">
                <path d="M12 2l2.6 7.4L22 12l-7.4 2.6L12 22l-2.6-7.4L2 12l7.4-2.6L12 2z" />
              </svg>
            </button>
            <button
              type="button"
              onClick={() =>
                onChange({ ...state, lens_flare: { ...state.lens_flare, style: 'sun' } })
              }
              title="Sunburst Flare"
              className={`w-8 h-7 flex items-center justify-center rounded border ${
                state.lens_flare.style === 'sun' ? btnActive : btnBase
              }`}
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#f97316" strokeWidth="1.8">
                <circle cx="17" cy="7" r="3.5" fill="#f97316" stroke="none" />
                <path d="M12 9L4 17M13 12l-6 8M16 12l-3 9M9 8L3 11" strokeLinecap="round" />
              </svg>
            </button>
          </div>

          <select
            value={state.lens_flare.category}
            onChange={(e) =>
              onChange({
                ...state,
                lens_flare: {
                  ...state.lens_flare,
                  category: e.target.value as LensFlareCategory,
                },
              })
            }
            className={`w-full px-2 py-1 text-[11px] rounded border outline-none ${
              isDark
                ? 'bg-[#1A2742] border-[#2B3B59] text-[#F1F5F9]'
                : 'bg-white border-[#CBD5E1] text-[#0F172A]'
            }`}
          >
            <option value="General">General</option>
            <option value="Cinema">Cinema</option>
            <option value="Anamorphic">Anamorphic</option>
            <option value="Golden">Golden</option>
          </select>

          <SliderRow
            label="Size"
            value={state.lens_flare.size}
            min={1}
            max={100}
            onChange={(size) => onChange({ ...state, lens_flare: { ...state.lens_flare, size } })}
            isDark={isDark}
          />
          <SliderRow
            label="Brightness"
            value={state.lens_flare.brightness}
            min={0}
            max={100}
            onChange={(brightness) =>
              onChange({ ...state, lens_flare: { ...state.lens_flare, brightness } })
            }
            isDark={isDark}
          />
          <SliderRow
            label="Falloff"
            value={state.lens_flare.falloff}
            min={0}
            max={100}
            onChange={(falloff) =>
              onChange({ ...state, lens_flare: { ...state.lens_flare, falloff } })
            }
            isDark={isDark}
          />

          <ColorPickerRow
            label="Color"
            color={state.lens_flare.color}
            onChange={(color) =>
              onChange({ ...state, lens_flare: { ...state.lens_flare, color } })
            }
            isDark={isDark}
            showEyedropper
            eyedropperActive={eyedropperActive}
            onEyedropper={handleEyedropperClick}
          />

          {/* Presets */}
          <div className="space-y-1 pt-0.5">
            <div className={`text-[11px] font-medium ${isDark ? 'text-[#F1F5F9]' : 'text-[#0F172A]'}`}>
              Presets
            </div>
            {savingPreset === 'flare' ? (
              <div className="flex items-center gap-1">
                <input
                  type="text"
                  autoFocus
                  placeholder="Preset name..."
                  value={newPresetTitle}
                  onChange={(e) => setNewPresetTitle(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') commitNewPreset();
                    if (e.key === 'Escape') setSavingPreset(null);
                  }}
                  className={`flex-1 px-2 py-1 text-[11px] rounded border outline-none ${
                    isDark
                      ? 'bg-[#1A2742] border-[#3B6EF5] text-[#F1F5F9]'
                      : 'bg-white border-[#2563EB] text-[#0F172A]'
                  }`}
                />
                <button
                  type="button"
                  onClick={commitNewPreset}
                  className="px-2 py-1 rounded text-[11px] bg-[#2563EB] text-white"
                >
                  Save
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-1">
                <select
                  value={flarePresetName}
                  onChange={(e) => {
                    const name = e.target.value;
                    setFlarePresetName(name);
                    const found = allFlarePresets.find((p) => p.name === name);
                    if (found) {
                      onChange({
                        ...state,
                        lens_flare: { ...found.values, enabled: state.lens_flare.enabled },
                      });
                    }
                  }}
                  className={`flex-1 px-2 py-1 text-[11px] rounded border outline-none ${
                    isDark
                      ? 'bg-[#1A2742] border-[#2B3B59] text-[#F1F5F9]'
                      : 'bg-white border-[#CBD5E1] text-[#0F172A]'
                  }`}
                >
                  {allFlarePresets.map((p) => (
                    <option key={p.name} value={p.name}>
                      {p.name}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => {
                    setSavingPreset('flare');
                    setNewPresetTitle('');
                  }}
                  title="Save current settings as preset"
                  className={`w-6 h-6 rounded border font-bold text-[13px] leading-none flex items-center justify-center ${btnBase}`}
                >
                  +
                </button>
                <button
                  type="button"
                  disabled={BUILTIN_LENS_FLARE_PRESETS.some((p) => p.name === flarePresetName)}
                  onClick={() => {
                    const next = customFlarePresets.filter((p) => p.name !== flarePresetName);
                    setCustomFlarePresets(next);
                    savePresets(LENS_FLARE_PRESETS_KEY, next);
                    setFlarePresetName('Default');
                  }}
                  title="Delete custom preset"
                  className={`w-6 h-6 rounded border font-bold text-[13px] leading-none flex items-center justify-center disabled:opacity-40 ${btnBase}`}
                >
                  −
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* 5. LIGHTING EFFECTS */}
      {effectId === 'lighting_effects' && (
        <div className={`space-y-2.5 ${isEnabled ? '' : 'opacity-50 pointer-events-none'}`}>
          {/* Top light toolbar + X / Y */}
          <div className="flex items-center justify-between gap-1.5 flex-wrap">
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={addLight}
                title="Add light source"
                className={`w-6 h-6 flex items-center justify-center rounded border ${btnBase}`}
              >
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                  <path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3 11.2V16h6v-1.8A6 6 0 0 0 12 3z" />
                  <path d="M18 5v4M16 7h4" strokeWidth="2" />
                </svg>
              </button>
              <button
                type="button"
                onClick={removeActiveLight}
                disabled={state.lighting_effects.lights.length <= 1}
                title="Remove selected light"
                className={`w-6 h-6 flex items-center justify-center rounded border disabled:opacity-40 ${btnBase}`}
              >
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                  <path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3 11.2V16h6v-1.8A6 6 0 0 0 12 3z" />
                  <path d="M16 7h4" strokeWidth="2" />
                </svg>
              </button>
              <button
                type="button"
                onClick={() => updateActiveLight({ enabled: !activeLight.enabled })}
                title="Toggle selected light on/off"
                className={`w-6 h-6 flex items-center justify-center rounded border ${
                  activeLight.enabled ? btnActive : btnBase
                }`}
              >
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                  <path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3 11.2V16h6v-1.8A6 6 0 0 0 12 3z" />
                </svg>
              </button>
            </div>
            <div className="flex items-center gap-1.5">
              <label className="flex items-center gap-1">
                <span className={isDark ? 'text-[#94A3B8]' : 'text-[#475569]'}>X:</span>
                <NumberBox
                  value={activeLight.x}
                  min={-1}
                  max={2}
                  step={0.01}
                  className="w-14"
                  onChange={(x) => updateActiveLight({ x })}
                  isDark={isDark}
                />
              </label>
              <label className="flex items-center gap-1">
                <span className={isDark ? 'text-[#94A3B8]' : 'text-[#475569]'}>Y:</span>
                <NumberBox
                  value={activeLight.y}
                  min={-1}
                  max={2}
                  step={0.01}
                  className="w-14"
                  onChange={(y) => updateActiveLight({ y })}
                  isDark={isDark}
                />
              </label>
            </div>
          </div>

          {/* Light source switcher / type icon tabs */}
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => updateActiveLight({ type: 'spotlight' })}
              title="Spotlight"
              className={`w-8 h-7 flex items-center justify-center rounded border ${
                activeLight.type === 'spotlight' ? btnActive : btnBase
              }`}
            >
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                <path d="M4 4l6 6M9 4l-5 5M11 11l9 9M14 10l6 3M10 14l3 6" strokeLinecap="round" />
                <circle cx="9" cy="9" r="2.2" fill="#f97316" stroke="none" />
              </svg>
            </button>
            <button
              type="button"
              onClick={() => updateActiveLight({ type: 'directional' })}
              title="Directional"
              className={`w-8 h-7 flex items-center justify-center rounded border ${
                activeLight.type === 'directional' ? btnActive : btnBase
              }`}
            >
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                <path d="M4 6h16M4 12h16M4 18h16" strokeDasharray="2 2" />
                <path d="M17 12l-3-3M17 12l-3 3" stroke="#f97316" strokeWidth="2" />
              </svg>
            </button>
            {state.lighting_effects.lights.length > 1 && (
              <div className="flex items-center gap-1 ml-auto">
                {state.lighting_effects.lights.map((l, idx) => (
                  <button
                    key={l.id}
                    type="button"
                    onClick={() =>
                      onChange({
                        ...state,
                        lighting_effects: { ...state.lighting_effects, activeLightId: l.id },
                      })
                    }
                    className={`w-5 h-5 rounded text-[10px] font-semibold border ${
                      l.id === activeLight.id ? btnActive : btnBase
                    }`}
                    title={`Light ${idx + 1}`}
                  >
                    {idx + 1}
                  </button>
                ))}
              </div>
            )}
          </div>

          <label className={`flex items-center gap-2 cursor-pointer ${isDark ? 'text-[#F1F5F9]' : 'text-[#0F172A]'}`}>
            <input
              type="checkbox"
              checked={activeLight.enabled}
              onChange={(e) => updateActiveLight({ enabled: e.target.checked })}
              className="w-3.5 h-3.5 accent-[#2563EB]"
            />
            <span>Enable light source</span>
          </label>

          <div className="space-y-1">
            <div className={`text-[11px] font-medium ${isDark ? 'text-[#F1F5F9]' : 'text-[#0F172A]'}`}>
              Type
            </div>
            <label className={`flex items-center gap-2 cursor-pointer ${isDark ? 'text-[#F1F5F9]' : 'text-[#0F172A]'}`}>
              <input
                type="radio"
                name="lighting-type"
                checked={activeLight.type === 'spotlight'}
                onChange={() => updateActiveLight({ type: 'spotlight' })}
                className="accent-[#2563EB]"
              />
              <span>Spotlight</span>
            </label>
            <label className={`flex items-center gap-2 cursor-pointer ${isDark ? 'text-[#F1F5F9]' : 'text-[#0F172A]'}`}>
              <input
                type="radio"
                name="lighting-type"
                checked={activeLight.type === 'directional'}
                onChange={() => updateActiveLight({ type: 'directional' })}
                className="accent-[#2563EB]"
              />
              <span>Directional</span>
            </label>
          </div>

          <SliderRow
            label="Brightness"
            value={activeLight.brightness}
            min={0}
            max={100}
            onChange={(brightness) => updateActiveLight({ brightness })}
            isDark={isDark}
          />
          <SliderRow
            label="Cone size"
            value={activeLight.coneSize}
            min={10}
            max={180}
            suffix="°"
            onChange={(coneSize) => updateActiveLight({ coneSize })}
            isDark={isDark}
          />
          <SliderRow
            label="Opacity"
            value={activeLight.opacity}
            min={0}
            max={100}
            onChange={(opacity) => updateActiveLight({ opacity })}
            isDark={isDark}
          />
          <SliderRow
            label="Edge"
            value={activeLight.edge}
            min={0}
            max={100}
            onChange={(edge) => updateActiveLight({ edge })}
            isDark={isDark}
          />

          <div className="space-y-1">
            <div className={`text-[11px] font-medium ${isDark ? 'text-[#F1F5F9]' : 'text-[#0F172A]'}`}>
              Angle
            </div>
            <div className="flex items-center gap-2">
              <AngleDial
                angle={activeLight.angle}
                onChange={(angle) => updateActiveLight({ angle })}
                isDark={isDark}
              />
              <NumberBox
                value={activeLight.angle}
                min={0}
                max={360}
                suffix="°"
                className="w-16"
                onChange={(angle) => updateActiveLight({ angle })}
                isDark={isDark}
              />
            </div>
          </div>

          <ColorPickerRow
            label="Color"
            color={activeLight.color}
            onChange={(color) => updateActiveLight({ color })}
            isDark={isDark}
          />

          {/* Presets */}
          <div className="space-y-1 pt-0.5">
            <div className={`text-[11px] font-medium ${isDark ? 'text-[#F1F5F9]' : 'text-[#0F172A]'}`}>
              Presets
            </div>
            {savingPreset === 'light' ? (
              <div className="flex items-center gap-1">
                <input
                  type="text"
                  autoFocus
                  placeholder="Preset name..."
                  value={newPresetTitle}
                  onChange={(e) => setNewPresetTitle(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') commitNewPreset();
                    if (e.key === 'Escape') setSavingPreset(null);
                  }}
                  className={`flex-1 px-2 py-1 text-[11px] rounded border outline-none ${
                    isDark
                      ? 'bg-[#1A2742] border-[#3B6EF5] text-[#F1F5F9]'
                      : 'bg-white border-[#2563EB] text-[#0F172A]'
                  }`}
                />
                <button
                  type="button"
                  onClick={commitNewPreset}
                  className="px-2 py-1 rounded text-[11px] bg-[#2563EB] text-white"
                >
                  Save
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-1">
                <select
                  value={lightPresetName}
                  onChange={(e) => {
                    const name = e.target.value;
                    setLightPresetName(name);
                    const found = allLightPresets.find((p) => p.name === name);
                    if (found) {
                      const nextLights = found.values.lights.map((l, idx) =>
                        createLightSource({ ...l, id: `light_${Date.now()}_${idx}` })
                      );
                      onChange({
                        ...state,
                        lighting_effects: {
                          enabled: state.lighting_effects.enabled,
                          lights: nextLights,
                          activeLightId: nextLights[0].id,
                        },
                      });
                    }
                  }}
                  className={`flex-1 px-2 py-1 text-[11px] rounded border outline-none ${
                    isDark
                      ? 'bg-[#1A2742] border-[#2B3B59] text-[#F1F5F9]'
                      : 'bg-white border-[#CBD5E1] text-[#0F172A]'
                  }`}
                >
                  {allLightPresets.map((p) => (
                    <option key={p.name} value={p.name}>
                      {p.name}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => {
                    setSavingPreset('light');
                    setNewPresetTitle('');
                  }}
                  title="Save current lighting setup"
                  className={`w-6 h-6 rounded border font-bold text-[13px] leading-none flex items-center justify-center ${btnBase}`}
                >
                  +
                </button>
                <button
                  type="button"
                  disabled={BUILTIN_LIGHTING_PRESETS.some((p) => p.name === lightPresetName)}
                  onClick={() => {
                    const next = customLightPresets.filter((p) => p.name !== lightPresetName);
                    setCustomLightPresets(next);
                    savePresets(LIGHTING_PRESETS_KEY, next);
                    setLightPresetName('Default');
                  }}
                  title="Delete custom preset"
                  className={`w-6 h-6 rounded border font-bold text-[13px] leading-none flex items-center justify-center disabled:opacity-40 ${btnBase}`}
                >
                  −
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* 6. SEPIA TONING */}
      {effectId === 'sepia_toning' && (
        <div className={`space-y-3 ${isEnabled ? '' : 'opacity-50 pointer-events-none'}`}>
          <SliderRow
            label="Amount"
            value={state.sepia_toning.amount}
            min={0}
            max={100}
            onChange={(amount) =>
              onChange({ ...state, sepia_toning: { ...state.sepia_toning, amount } })
            }
            isDark={isDark}
          />
          <SliderRow
            label="Warmth"
            value={state.sepia_toning.warmth}
            min={-50}
            max={50}
            onChange={(warmth) =>
              onChange({ ...state, sepia_toning: { ...state.sepia_toning, warmth } })
            }
            isDark={isDark}
          />
          <SliderRow
            label="Fade"
            value={state.sepia_toning.fade}
            min={0}
            max={100}
            onChange={(fade) =>
              onChange({ ...state, sepia_toning: { ...state.sepia_toning, fade } })
            }
            isDark={isDark}
          />
        </div>
      )}

      {/* 7. SPOT FILTER */}
      {effectId === 'spot_filter' && (
        <div className={`space-y-2.5 ${isEnabled ? '' : 'opacity-50 pointer-events-none'}`}>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onTogglePickCenter}
              className={`h-7 px-2 flex items-center gap-1.5 rounded border text-[11px] ${
                pickCenterActive ? btnActive : btnBase
              }`}
            >
              <span>{pickCenterActive ? 'Click Preview' : 'Pick Center'}</span>
            </button>
            <span className={`text-[10px] font-mono ${isDark ? 'text-[#94A3B8]' : 'text-[#475569]'}`}>
              {Math.round(state.spot_filter.centerX * 100)}%, {Math.round(state.spot_filter.centerY * 100)}%
            </span>
          </div>
          <div className="space-y-1">
            <div className={`text-[11px] font-medium ${isDark ? 'text-[#F1F5F9]' : 'text-[#0F172A]'}`}>
              Mode
            </div>
            <select
              value={state.spot_filter.mode}
              onChange={(e) =>
                onChange({
                  ...state,
                  spot_filter: { ...state.spot_filter, mode: e.target.value as SpotFilterMode },
                })
              }
              className={`w-full px-2 py-1 text-[11px] rounded border outline-none ${
                isDark
                  ? 'bg-[#1A2742] border-[#2B3B59] text-[#F1F5F9]'
                  : 'bg-white border-[#CBD5E1] text-[#0F172A]'
              }`}
            >
              <option value="spotlight">Spotlight</option>
              <option value="vignette">Vignette</option>
              <option value="desaturate">Desaturate Outside</option>
              <option value="blur">Soft Blur Outside</option>
            </select>
          </div>
          <SliderRow
            label="Radius"
            value={state.spot_filter.radius}
            min={5}
            max={100}
            onChange={(radius) =>
              onChange({ ...state, spot_filter: { ...state.spot_filter, radius } })
            }
            isDark={isDark}
          />
          <SliderRow
            label="Softness"
            value={state.spot_filter.softness}
            min={0}
            max={100}
            onChange={(softness) =>
              onChange({ ...state, spot_filter: { ...state.spot_filter, softness } })
            }
            isDark={isDark}
          />
          <SliderRow
            label="Strength"
            value={state.spot_filter.strength}
            min={0}
            max={100}
            onChange={(strength) =>
              onChange({ ...state, spot_filter: { ...state.spot_filter, strength } })
            }
            isDark={isDark}
          />
        </div>
      )}

      {/* 8. TIME MACHINE */}
      {effectId === 'time_machine' && (
        <div className={`space-y-2.5 ${isEnabled ? '' : 'opacity-50 pointer-events-none'}`}>
          <div className="space-y-1">
            <div className={`text-[11px] font-medium ${isDark ? 'text-[#F1F5F9]' : 'text-[#0F172A]'}`}>
              Style / Era
            </div>
            <select
              value={state.time_machine.era}
              onChange={(e) =>
                onChange({
                  ...state,
                  time_machine: { ...state.time_machine, era: e.target.value as TimeMachineEra },
                })
              }
              className={`w-full px-2 py-1 text-[11px] rounded border outline-none ${
                isDark
                  ? 'bg-[#1A2742] border-[#2B3B59] text-[#F1F5F9]'
                  : 'bg-white border-[#CBD5E1] text-[#0F172A]'
              }`}
            >
              {TIME_MACHINE_ERAS.map((era) => (
                <option key={era.id} value={era.id}>
                  {era.label}
                </option>
              ))}
            </select>
          </div>
          <SliderRow
            label="Intensity"
            value={state.time_machine.intensity}
            min={0}
            max={100}
            onChange={(intensity) =>
              onChange({ ...state, time_machine: { ...state.time_machine, intensity } })
            }
            isDark={isDark}
          />
          <SliderRow
            label="Film Grain"
            value={state.time_machine.grain}
            min={0}
            max={100}
            onChange={(grain) =>
              onChange({ ...state, time_machine: { ...state.time_machine, grain } })
            }
            isDark={isDark}
          />
          <SliderRow
            label="Vignette"
            value={state.time_machine.vignette}
            min={0}
            max={100}
            onChange={(vignette) =>
              onChange({ ...state, time_machine: { ...state.time_machine, vignette } })
            }
            isDark={isDark}
          />
        </div>
      )}
    </div>
  );
};

/**
 * Interactive SVG overlay drawn over the Lighting Effects preview so the user
 * can drag the light origin & direction handles just like a pro studio panel.
 */
export const LightingPreviewOverlay: React.FC<{
  lights: LightSource[];
  activeLightId: string;
  onSelectLight: (id: string) => void;
  onUpdateLight: (id: string, patch: Partial<LightSource>) => void;
}> = ({ lights, activeLightId, onSelectLight, onUpdateLight }) => {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const dragRef = useRef<{ id: string; mode: 'origin' | 'target' } | null>(null);

  useEffect(() => {
    const onMove = (e: MouseEvent) => {
      if (!dragRef.current || !svgRef.current) return;
      const rect = svgRef.current.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const nx = (e.clientX - rect.left) / rect.width;
      const ny = (e.clientY - rect.top) / rect.height;
      const { id, mode } = dragRef.current;
      const target = lights.find((l) => l.id === id);
      if (!target) return;
      if (mode === 'origin') {
        onUpdateLight(id, {
          x: Math.max(-0.5, Math.min(1.5, Math.round(nx * 1000) / 1000)),
          y: Math.max(-0.5, Math.min(1.5, Math.round(ny * 1000) / 1000)),
        });
      } else {
        const dx = nx - target.x;
        const dy = ny - target.y;
        if (Math.hypot(dx, dy) > 0.01) {
          const deg = ((Math.atan2(dy, dx) * 180) / Math.PI + 360) % 360;
          onUpdateLight(id, { angle: Math.round(deg) });
        }
      }
    };
    const onUp = () => {
      dragRef.current = null;
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    return () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
  }, [lights, onUpdateLight]);

  return (
    <svg
      ref={svgRef}
      viewBox="0 0 100 100"
      preserveAspectRatio="none"
      className="absolute inset-0 w-full h-full overflow-visible pointer-events-none"
    >
      {lights.map((light) => {
        const isActive = light.id === activeLightId;
        const ox = light.x * 100;
        const oy = light.y * 100;
        const rad = (light.angle * Math.PI) / 180;
        const handleDist = 20;
        const tx = ox + Math.cos(rad) * handleDist;
        const ty = oy + Math.sin(rad) * handleDist;
        const halfRad = (light.coneSize * 0.5 * Math.PI) / 180;
        const rayLen = 115;
        const x1 = ox + Math.cos(rad - halfRad) * rayLen;
        const y1 = oy + Math.sin(rad - halfRad) * rayLen;
        const x2 = ox + Math.cos(rad + halfRad) * rayLen;
        const y2 = oy + Math.sin(rad + halfRad) * rayLen;

        return (
          <g key={light.id} opacity={light.enabled ? 1 : 0.35}>
            {isActive && light.type === 'spotlight' && (
              <path
                d={`M ${ox} ${oy} L ${x1} ${y1} M ${ox} ${oy} L ${x2} ${y2}`}
                stroke="rgba(255,255,255,0.85)"
                strokeWidth="0.6"
                strokeDasharray="2 1.5"
              />
            )}
            <line
              x1={ox}
              y1={oy}
              x2={tx}
              y2={ty}
              stroke={isActive ? '#3B6EF5' : 'rgba(255,255,255,0.65)'}
              strokeWidth="0.9"
            />
            <circle
              cx={ox}
              cy={oy}
              r={isActive ? 3.2 : 2.3}
              fill="#ffffff"
              stroke="#0f172a"
              strokeWidth="0.7"
              className="pointer-events-auto cursor-move"
              onMouseDown={(e) => {
                e.stopPropagation();
                onSelectLight(light.id);
                dragRef.current = { id: light.id, mode: 'origin' };
              }}
            />
            <circle
              cx={tx}
              cy={ty}
              r={isActive ? 2.6 : 1.9}
              fill={light.color}
              stroke="#0f172a"
              strokeWidth="0.7"
              className="pointer-events-auto cursor-crosshair"
              onMouseDown={(e) => {
                e.stopPropagation();
                onSelectLight(light.id);
                dragRef.current = { id: light.id, mode: 'target' };
              }}
            />
          </g>
        );
      })}
    </svg>
  );
};
