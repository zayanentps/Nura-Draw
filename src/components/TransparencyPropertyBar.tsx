import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  BUILT_IN_TRANSPARENCY_PRESETS,
  DEFAULT_TRANSPARENCY_PARAMS,
  MERGE_MODE_LIST,
  buildPreviewCssForParams,
  extractTransparencyParams,
  loadCustomTransparencyPresets,
  saveCustomTransparencyPresets,
  type TransparencyFountainShape,
  type TransparencyMergeMode,
  type TransparencyParams,
  type TransparencyPreset,
  type TransparencyPresetCategory,
  type TransparencyScope,
  type TransparencyType,
} from '../utils/transparencyEngine';
import { ThemeMode } from '../types';

export interface TransparencyActionPatch {
  params?: Partial<TransparencyParams>;
  preset?: TransparencyPreset;
  copy?: boolean;
  paste?: boolean;
  clear?: boolean;
  toggleEdit?: boolean;
  addQuick?: boolean;
}

interface TransparencyPropertyBarProps {
  selectedObject: any | null;
  transparencyParams: TransparencyParams;
  hasCopiedTransparency?: boolean;
  theme?: ThemeMode;
  onUpdateTransparency: (patch: TransparencyActionPatch, commit?: boolean) => void;
}

const CHECKER_BG_STYLE: React.CSSProperties = {
  backgroundImage:
    'linear-gradient(45deg, #c7c7c7 25%, transparent 25%), linear-gradient(-45deg, #c7c7c7 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #c7c7c7 75%), linear-gradient(-45deg, transparent 75%, #c7c7c7 75%)',
  backgroundSize: '8px 8px',
  backgroundPosition: '0 0, 0 4px, 4px -4px, -4px 0px',
  backgroundColor: '#f5f5f5',
};

const CATEGORIES: TransparencyPresetCategory[] = [
  'All categories',
  'Linear',
  'Elliptical',
  'Conical',
  'Rectangular',
  'Patterns',
];

type OpenPopover = 'merge' | 'picker' | 'startSlider' | 'endSlider' | null;

export const TransparencyPropertyBar: React.FC<TransparencyPropertyBarProps> = ({
  selectedObject,
  transparencyParams,
  hasCopiedTransparency = false,
  theme = 'light',
  onUpdateTransparency,
}) => {
  const isDark = theme === 'dark';
  const activeParams = useMemo(
    () => extractTransparencyParams(selectedObject, transparencyParams || DEFAULT_TRANSPARENCY_PARAMS),
    [selectedObject, transparencyParams]
  );

  const [openPopover, setOpenPopover] = useState<OpenPopover>(null);
  const [popoverPos, setPopoverPos] = useState<{ top: number; left: number }>({ top: 88, left: 16 });
  const [customPresets, setCustomPresets] = useState<TransparencyPreset[]>(() =>
    loadCustomTransparencyPresets()
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [contentFilter, setContentFilter] = useState<'all' | 'builtin' | 'custom'>('all');
  const [categoryFilter, setCategoryFilter] = useState<TransparencyPresetCategory>('All categories');
  const [thumbSize, setThumbSize] = useState<number>(64);
  const [showAddPresetInput, setShowAddPresetInput] = useState(false);
  const [newPresetName, setNewPresetName] = useState('');
  const [angleDraft, setAngleDraft] = useState<string>('');
  const [isEditingAngle, setIsEditingAngle] = useState(false);

  const mergeBtnRef = useRef<HTMLButtonElement | null>(null);
  const pickerBtnRef = useRef<HTMLButtonElement | null>(null);
  const startSliderBtnRef = useRef<HTMLButtonElement | null>(null);
  const endSliderBtnRef = useRef<HTMLButtonElement | null>(null);
  const popoverElRef = useRef<HTMLDivElement | null>(null);

  const isFountain = activeParams.type === 'fountain';
  const isPatternOrFountain =
    activeParams.type === 'fountain' ||
    activeParams.type === 'vector_pattern' ||
    activeParams.type === 'bitmap_pattern' ||
    activeParams.type === 'two_color_pattern' ||
    activeParams.type === 'texture';
  const isNone = activeParams.type === 'none';

  const openAnchoredPopover = (
    name: OpenPopover,
    ref: React.RefObject<HTMLButtonElement | null>,
    estimatedWidth: number
  ) => {
    if (openPopover === name) {
      setOpenPopover(null);
      return;
    }
    const rect = ref.current?.getBoundingClientRect();
    if (rect) {
      const clampedLeft = Math.max(8, Math.min(rect.left, window.innerWidth - estimatedWidth - 8));
      setPopoverPos({ top: rect.bottom + 2, left: clampedLeft });
    }
    setOpenPopover(name);
    if (name !== 'picker') {
      setShowAddPresetInput(false);
    }
  };

  useEffect(() => {
    if (!openPopover) return;
    const handlePointerDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (popoverElRef.current?.contains(target)) return;
      if (mergeBtnRef.current?.contains(target)) return;
      if (pickerBtnRef.current?.contains(target)) return;
      if (startSliderBtnRef.current?.contains(target)) return;
      if (endSliderBtnRef.current?.contains(target)) return;
      setOpenPopover(null);
      setShowAddPresetInput(false);
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpenPopover(null);
        setShowAddPresetInput(false);
      }
    };
    window.addEventListener('mousedown', handlePointerDown);
    window.addEventListener('keydown', handleKey);
    return () => {
      window.removeEventListener('mousedown', handlePointerDown);
      window.removeEventListener('keydown', handleKey);
    };
  }, [openPopover]);

  const allPresets = useMemo(
    () => [...BUILT_IN_TRANSPARENCY_PRESETS, ...customPresets],
    [customPresets]
  );

  const filteredPresets = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allPresets.filter((p) => {
      if (contentFilter === 'builtin' && !p.builtIn) return false;
      if (contentFilter === 'custom' && p.builtIn) return false;
      if (categoryFilter !== 'All categories' && p.category !== categoryFilter) return false;
      if (q && !p.name.toLowerCase().includes(q) && !p.category.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [allPresets, contentFilter, categoryFilter, searchQuery]);

  const currentPreviewCss = useMemo(() => {
    if (activeParams.presetId) {
      const found = allPresets.find((p) => p.id === activeParams.presetId);
      if (found) return found.previewCss;
    }
    return buildPreviewCssForParams(activeParams);
  }, [activeParams, allPresets]);

  const handleSaveCustomPreset = () => {
    const name = newPresetName.trim();
    if (!name) return;
    const cat: Exclude<TransparencyPresetCategory, 'All categories'> =
      activeParams.type === 'fountain'
        ? activeParams.fountainShape === 'elliptical'
          ? 'Elliptical'
          : activeParams.fountainShape === 'conical'
          ? 'Conical'
          : activeParams.fountainShape === 'rectangular'
          ? 'Rectangular'
          : 'Linear'
        : activeParams.type === 'uniform'
        ? 'Linear'
        : 'Patterns';
    const preset: TransparencyPreset = {
      id: `custom_tr_${Date.now()}`,
      name,
      category: cat,
      builtIn: false,
      previewCss: buildPreviewCssForParams(activeParams),
      params: { ...activeParams },
    };
    const next = [...customPresets, preset];
    setCustomPresets(next);
    saveCustomTransparencyPresets(next);
    onUpdateTransparency({ params: { presetId: preset.id } }, false);
    setNewPresetName('');
    setShowAddPresetInput(false);
  };

  const handleDeleteCustomPreset = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    const next = customPresets.filter((p) => p.id !== id);
    setCustomPresets(next);
    saveCustomTransparencyPresets(next);
    if (activeParams.presetId === id) {
      onUpdateTransparency({ params: { presetId: undefined } }, false);
    }
  };

  const dividerCls = `h-5 w-px shrink-0 ${isDark ? 'bg-[#646870]' : 'bg-[#c2c5cb]'}`;

  const iconBtnCls = (active?: boolean, disabled?: boolean) =>
    `w-[24px] h-[24px] flex items-center justify-center rounded-[2px] border transition shrink-0 ${
      disabled
        ? 'opacity-35 cursor-not-allowed border-transparent'
        : active
        ? isDark
          ? 'bg-[#5c6068] border-[#38bdf8] text-white cursor-pointer'
          : 'bg-white border-[#a8adb5] text-zinc-900 shadow-[inset_0_1px_2px_rgba(0,0,0,0.08)] cursor-pointer'
        : isDark
        ? 'border-transparent text-zinc-200 hover:bg-[#575a62] hover:border-[#6a6e77] cursor-pointer'
        : 'border-transparent text-zinc-800 hover:bg-[#e5f1fb] hover:border-[#9eb9d8] cursor-pointer'
    }`;

  const inputShellCls = (disabled?: boolean) =>
    `flex items-center h-[24px] border rounded-[2px] overflow-hidden shrink-0 ${
      disabled ? 'opacity-45' : ''
    } ${
      isDark
        ? 'bg-[#3b3e44] border-[#646870] text-zinc-100'
        : 'bg-white border-[#abadb3] text-zinc-900'
    }`;

  const setType = (type: TransparencyType) => {
    if (type === 'none') {
      onUpdateTransparency({ clear: true }, true);
      return;
    }
    const patch: Partial<TransparencyParams> = { type, presetId: undefined };
    if (type === 'uniform' && activeParams.startTransparency === 0) {
      patch.startTransparency = 35;
    }
    if (type === 'fountain' && activeParams.startTransparency === 0 && activeParams.endTransparency === 0) {
      patch.startTransparency = 0;
      patch.endTransparency = 100;
    }
    if (
      (type === 'vector_pattern' ||
        type === 'bitmap_pattern' ||
        type === 'two_color_pattern' ||
        type === 'texture') &&
      activeParams.endTransparency === 0
    ) {
      patch.startTransparency = 15;
      patch.endTransparency = 85;
    }
    onUpdateTransparency({ params: patch }, true);
  };

  const setFountainShape = (fountainShape: TransparencyFountainShape) => {
    onUpdateTransparency({ params: { type: 'fountain', fountainShape, presetId: undefined } }, true);
  };

  const setScope = (scope: TransparencyScope) => {
    onUpdateTransparency({ params: { scope } }, true);
  };

  const commitAngleValue = (raw: string) => {
    const cleaned = raw.replace(/[°\s]/g, '');
    const parsed = parseFloat(cleaned);
    if (Number.isFinite(parsed)) {
      const clamped = Math.max(-360, Math.min(360, Math.round(parsed * 10) / 10));
      onUpdateTransparency({ params: { angle: clamped } }, true);
    }
    setIsEditingAngle(false);
  };

  const formattedAngle = `${Number((activeParams.angle || 0).toFixed(1))} °`;

  // Mini SVG icons matching CorelDRAW screenshot
  const renderCheckerBadgeIcon = (mode: TransparencyType) => {
    const darkFill = isDark ? '#e4e4e7' : '#33363b';
    const lightFill = isDark ? '#5a5e66' : '#d4d6da';
    if (mode === 'none') {
      return (
        <svg viewBox="0 0 20 20" className="w-[18px] h-[18px]">
          <rect x="2" y="4" width="13" height="13" fill="#fff" stroke={darkFill} strokeWidth="0.9" />
          <path
            d="M2 4h3.25v3.25H2zM8.5 4h3.25v3.25H8.5zM5.25 7.25H8.5v3.25H5.25zM11.75 7.25H15v3.25h-3.25zM2 10.5h3.25v3.25H2zM8.5 10.5h3.25v3.25H8.5zM5.25 13.75H8.5V17H5.25zM11.75 13.75H15V17h-3.25z"
            fill={darkFill}
          />
          <circle cx="14.5" cy="5.5" r="4" fill="#ef4444" />
          <rect x="12.2" y="4.8" width="4.6" height="1.4" rx="0.4" fill="#fff" />
        </svg>
      );
    }
    const cornerChecker = (
      <g>
        <rect x="10" y="2" width="8" height="8" fill="#fff" stroke={darkFill} strokeWidth="0.9" />
        <rect x="10" y="2" width="4" height="4" fill={darkFill} />
        <rect x="14" y="6" width="4" height="4" fill={darkFill} />
      </g>
    );
    if (mode === 'uniform') {
      return (
        <svg viewBox="0 0 20 20" className="w-[18px] h-[18px]">
          <rect x="2" y="4" width="13" height="13" fill={darkFill} />
          {cornerChecker}
        </svg>
      );
    }
    if (mode === 'fountain') {
      return (
        <svg viewBox="0 0 20 20" className="w-[18px] h-[18px]">
          <defs>
            <linearGradient id="tr-fountain-grad" x1="0" y1="1" x2="1" y2="0">
              <stop offset="0%" stopColor={darkFill} />
              <stop offset="65%" stopColor={lightFill} />
              <stop offset="100%" stopColor="#ffffff" />
            </linearGradient>
          </defs>
          <rect x="2" y="4" width="13" height="13" fill="url(#tr-fountain-grad)" stroke={darkFill} strokeWidth="0.7" />
          {cornerChecker}
        </svg>
      );
    }
    if (mode === 'vector_pattern') {
      return (
        <svg viewBox="0 0 20 20" className="w-[18px] h-[18px]">
          <rect x="2" y="4" width="13" height="13" fill="#fff" stroke={darkFill} strokeWidth="0.8" />
          <path d="M5 4l2.2 3.2L5 10.4 2.8 7.2zM10.5 4l2.2 3.2-2.2 3.2-2.2-3.2zM5 10.5l2.2 3.2L5 17l-2.2-3.3zM10.5 10.5l2.2 3.2-2.2 3.3-2.2-3.3z" fill={darkFill} />
          {cornerChecker}
        </svg>
      );
    }
    if (mode === 'bitmap_pattern') {
      return (
        <svg viewBox="0 0 20 20" className="w-[18px] h-[18px]">
          <rect x="2" y="4" width="13" height="13" fill="#fff" stroke={darkFill} strokeWidth="0.8" />
          <circle cx="8" cy="11" r="2.2" fill="none" stroke={darkFill} strokeWidth="1" />
          <circle cx="8" cy="11" r="4.6" fill="none" stroke={darkFill} strokeWidth="1" />
          <circle cx="8" cy="11" r="6.8" fill="none" stroke={darkFill} strokeWidth="0.9" />
          {cornerChecker}
        </svg>
      );
    }
    if (mode === 'two_color_pattern') {
      return (
        <svg viewBox="0 0 20 20" className="w-[18px] h-[18px]">
          <rect x="2" y="4" width="13" height="13" fill="#fff" stroke={darkFill} strokeWidth="0.8" />
          <rect x="2" y="4" width="6.5" height="13" fill={darkFill} />
          {cornerChecker}
        </svg>
      );
    }
    // texture
    return (
      <svg viewBox="0 0 20 20" className="w-[18px] h-[18px]">
        <rect x="2" y="4" width="13" height="13" fill="#fff" stroke={darkFill} strokeWidth="0.8" />
        <path
          d="M3 6h5v2H5v2h4v3H3M9 6h4v4h-2V8M6 15h7v-2h-3v-1"
          fill="none"
          stroke={darkFill}
          strokeWidth="1.1"
        />
        {cornerChecker}
      </svg>
    );
  };

  const renderFountainShapeIcon = (shape: TransparencyFountainShape) => {
    const dark = isDark ? '#e4e4e7' : '#2f3237';
    if (shape === 'linear') {
      return (
        <svg viewBox="0 0 18 18" className="w-[15px] h-[15px]">
          <rect x="1.5" y="1.5" width="15" height="15" fill="#fff" stroke={dark} strokeWidth="0.9" />
          <path d="M2 2h3v3H2zM8 2h3v3H8zM5 5h3v3H5zM11 5h3v3h-3zM2 8h3v3H2zM8 8h3v3H8zM5 11h3v3H5zM11 11h3v3h-3zM2 14h3v2H2zM8 14h3v2H8z" fill={dark} opacity="0.85" />
          <rect x="1.5" y="8" width="15" height="8.5" fill={dark} opacity="0.3" />
        </svg>
      );
    }
    if (shape === 'elliptical') {
      return (
        <svg viewBox="0 0 18 18" className="w-[15px] h-[15px]">
          <rect x="1.5" y="1.5" width="15" height="15" fill={dark} stroke={dark} strokeWidth="0.8" />
          <circle cx="9" cy="9" r="5.4" fill="#fff" />
          <path d="M6.5 6.5h2.5V9H6.5zM9 9h2.5v2.5H9zM9 4h2v2H9zM4 9h2v2H4zM12 9h2v2h-2zM7 12h2v2H7z" fill={dark} opacity="0.75" />
        </svg>
      );
    }
    if (shape === 'conical') {
      return (
        <svg viewBox="0 0 18 18" className="w-[15px] h-[15px]">
          <rect x="1.5" y="1.5" width="15" height="15" fill={dark} opacity="0.22" stroke={dark} strokeWidth="0.9" />
          <path d="M1.5 1.5L16.5 1.5L9 9Z" fill={dark} opacity="0.7" />
          <path d="M16.5 1.5L16.5 16.5L9 9Z" fill="#fff" opacity="0.85" />
          <path d="M16.5 16.5L1.5 16.5L9 9Z" fill={dark} opacity="0.85" />
          <path d="M2 10h2v2H2zM4 12h2v2H4zM12 12h2v2h-2z" fill="#fff" opacity="0.6" />
        </svg>
      );
    }
    return (
      <svg viewBox="0 0 18 18" className="w-[15px] h-[15px]">
        <rect x="1.5" y="1.5" width="15" height="15" fill={dark} stroke={dark} strokeWidth="0.8" />
        <rect x="4" y="4" width="10" height="10" fill="#fff" />
        <path d="M6.2 6.2h2.8V9H6.2zM9 9h2.8v2.8H9z" fill={dark} opacity="0.8" />
      </svg>
    );
  };

  const renderScopeIcon = (scope: TransparencyScope) => {
    const dark = isDark ? '#e4e4e7' : '#2f3237';
    if (scope === 'all') {
      return (
        <svg viewBox="0 0 18 18" className="w-[16px] h-[16px]">
          <rect x="2" y="2" width="14" height="14" fill="#d1d5db" stroke={dark} strokeWidth="1" />
          <rect x="2" y="2" width="7" height="7" fill={dark} />
          <rect x="9" y="9" width="7" height="7" fill={dark} />
          <rect x="2" y="11" width="5" height="5" fill="#fff" stroke={dark} strokeWidth="0.7" />
          <rect x="2" y="11" width="2.5" height="2.5" fill={dark} />
          <rect x="4.5" y="13.5" width="2.5" height="2.5" fill={dark} />
        </svg>
      );
    }
    if (scope === 'fill') {
      return (
        <svg viewBox="0 0 18 18" className="w-[16px] h-[16px]">
          <rect x="2" y="2" width="14" height="14" fill={dark} />
          <rect x="2" y="10" width="6" height="6" fill="#fff" stroke={dark} strokeWidth="0.8" />
          <rect x="2" y="10" width="3" height="3" fill={dark} />
          <rect x="5" y="13" width="3" height="3" fill={dark} />
        </svg>
      );
    }
    return (
      <svg viewBox="0 0 18 18" className="w-[16px] h-[16px]">
        <path d="M2 2h14v14h-4V6H6v6H2z" fill={dark} opacity="0.6" stroke={dark} strokeWidth="0.8" />
        <rect x="2" y="10" width="6" height="6" fill="#fff" stroke={dark} strokeWidth="0.8" />
        <rect x="2" y="10" width="3" height="3" fill={dark} />
        <rect x="5" y="13" width="3" height="3" fill={dark} />
      </svg>
    );
  };

  const renderSliderPopover = (
    label: string,
    value: number,
    onChange: (v: number, commit: boolean) => void
  ) => (
    <div
      ref={popoverElRef}
      style={{ top: popoverPos.top, left: popoverPos.left }}
      className={`fixed z-[9999] w-[42px] py-2 px-1 flex flex-col items-center gap-1.5 border rounded-[2px] shadow-lg select-none ${
        isDark
          ? 'bg-[#2f3238] border-[#646870] text-zinc-100'
          : 'bg-[#f4f5f7] border-[#a0a4ab] text-zinc-900'
      }`}
    >
      <span className="text-[10px] font-mono tabular-nums">{Math.round(value)}%</span>
      <input
        type="range"
        min={0}
        max={100}
        value={Math.round(value)}
        onChange={(e) => onChange(Number(e.target.value), false)}
        onMouseUp={(e) => onChange(Number((e.target as HTMLInputElement).value), true)}
        onTouchEnd={(e) => onChange(Number((e.target as HTMLInputElement).value), true)}
        title={label}
        className="w-24 h-4 cursor-pointer accent-[#0078d7]"
        style={{
          transform: 'rotate(-90deg)',
          margin: '42px 0',
        }}
      />
      <span className="text-[9px] opacity-70">{label === 'Ending Transparency' ? 'End' : 'Start'}</span>
    </div>
  );

  return (
    <div className="flex items-center gap-1 w-full shrink-0 select-none">
      {/* 1. Seven Transparency Type Buttons */}
      <div className="flex items-center gap-[2px] shrink-0">
        {(
          [
            { id: 'none', title: 'No transparency' },
            { id: 'uniform', title: 'Uniform transparency' },
            { id: 'fountain', title: 'Fountain transparency' },
            { id: 'vector_pattern', title: 'Vector pattern transparency' },
            { id: 'bitmap_pattern', title: 'Bitmap pattern transparency' },
            { id: 'two_color_pattern', title: 'Two-color pattern transparency' },
            { id: 'texture', title: 'Texture transparency' },
          ] as { id: TransparencyType; title: string }[]
        ).map((item) => (
          <button
            key={item.id}
            type="button"
            title={item.title}
            onClick={() => setType(item.id)}
            className={iconBtnCls(activeParams.type === item.id)}
          >
            {renderCheckerBadgeIcon(item.id)}
          </button>
        ))}
      </div>

      <div className={dividerCls} />

      {/* 2. Merge Mode Dropdown (All 28 CorelDRAW modes) */}
      <button
        ref={mergeBtnRef}
        type="button"
        title="Merge mode — Choose how transparency blends with underlying objects"
        onClick={() => openAnchoredPopover('merge', mergeBtnRef, 165)}
        className={`h-[24px] w-[112px] px-2 flex items-center justify-between border rounded-[2px] text-[11px] shrink-0 cursor-pointer ${
          openPopover === 'merge'
            ? isDark
              ? 'bg-[#3b3e44] border-sky-400 text-zinc-100'
              : 'bg-white border-[#0078d7] text-zinc-900'
            : isDark
            ? 'bg-[#3b3e44] border-[#646870] text-zinc-100 hover:border-sky-400'
            : 'bg-[#f4f5f7] border-[#abadb3] text-zinc-900 hover:border-[#0078d7]'
        }`}
      >
        <span className="truncate">{activeParams.mergeMode || 'Normal'}</span>
        <svg viewBox="0 0 8 5" className="w-2 h-1.5 ml-1 fill-current opacity-70 shrink-0">
          <path d="M0 0h8L4 5z" />
        </svg>
      </button>

      <div className={dividerCls} />

      {/* 3. Transparency Picker Thumbnail Dropdown */}
      <button
        ref={pickerBtnRef}
        type="button"
        title="Transparency picker — Choose and manage local transparency presets"
        onClick={() => openAnchoredPopover('picker', pickerBtnRef, 250)}
        className={`h-[24px] flex items-center border rounded-[2px] overflow-hidden shrink-0 cursor-pointer ${
          openPopover === 'picker'
            ? 'border-[#0078d7]'
            : isDark
            ? 'border-[#646870] hover:border-sky-400'
            : 'border-[#abadb3] hover:border-[#0078d7]'
        }`}
      >
        <span className="relative block w-[30px] h-[22px] overflow-hidden" style={CHECKER_BG_STYLE}>
          <span className="absolute inset-0" style={{ background: currentPreviewCss }} />
        </span>
        <span
          className={`w-[15px] h-full flex items-center justify-center border-l ${
            isDark
              ? 'bg-[#45484f] border-[#646870] text-zinc-200'
              : 'bg-[#e8eaee] border-[#c2c5cb] text-zinc-700'
          }`}
        >
          <svg viewBox="0 0 8 5" className="w-2 h-1.5 fill-current">
            <path d="M0 0h8L4 5z" />
          </svg>
        </span>
      </button>

      {/* 4. Fountain Transparency Shape Buttons */}
      <div className="flex items-center gap-[2px] shrink-0">
        {(
          [
            { id: 'linear', title: 'Linear fountain transparency' },
            { id: 'elliptical', title: 'Elliptical fountain transparency' },
            { id: 'conical', title: 'Conical fountain transparency' },
            { id: 'rectangular', title: 'Rectangular fountain transparency' },
          ] as { id: TransparencyFountainShape; title: string }[]
        ).map((s) => (
          <button
            key={s.id}
            type="button"
            title={s.title}
            onClick={() => setFountainShape(s.id)}
            className={iconBtnCls(isFountain && activeParams.fountainShape === s.id)}
          >
            {renderFountainShapeIcon(s.id)}
          </button>
        ))}
      </div>

      <div className={dividerCls} />

      {/* 5. Starting / Uniform Transparency (%) */}
      <div className="flex items-center gap-1 shrink-0" title="Starting / Uniform transparency (%)">
        <span className="w-[14px] h-[14px] block rounded-[1px] border border-zinc-500/60 shrink-0" style={CHECKER_BG_STYLE} />
        <div className={inputShellCls(isNone)}>
          <input
            type="number"
            min={0}
            max={100}
            value={Math.round(activeParams.startTransparency)}
            onChange={(e) => {
              const v = Math.max(0, Math.min(100, Number(e.target.value) || 0));
              onUpdateTransparency(
                {
                  params: {
                    type: isNone ? 'uniform' : activeParams.type,
                    startTransparency: v,
                  },
                },
                true
              );
            }}
            className="w-[30px] h-full px-1 text-[11px] font-medium bg-transparent outline-none tabular-nums [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
          />
          <button
            ref={startSliderBtnRef}
            type="button"
            title="Adjust starting transparency slider"
            onClick={() => openAnchoredPopover('startSlider', startSliderBtnRef, 46)}
            className={`w-[16px] h-full flex items-center justify-center border-l cursor-pointer ${
              isDark
                ? 'border-[#5a5e66] bg-[#45484f] hover:bg-[#0078d7] text-zinc-200'
                : 'border-[#d0d3d8] bg-[#f4f5f7] hover:bg-[#e5f1fb] text-zinc-800'
            }`}
          >
            <svg viewBox="0 0 12 14" className="w-2.5 h-3 stroke-current fill-none" strokeWidth="1.2">
              <line x1="6" y1="1" x2="6" y2="13" />
              <line x1="2" y1="7.5" x2="10" y2="7.5" />
            </svg>
          </button>
        </div>
        <span className="text-[11px] opacity-80">%</span>
      </div>

      {/* 6. Ending / Midpoint Transparency (%) */}
      <div className="flex items-center gap-1 shrink-0" title="Ending transparency (%)">
        <svg viewBox="0 0 16 14" className={`w-3.5 h-3.5 ${!isPatternOrFountain ? 'opacity-35' : 'opacity-75'}`}>
          <line x1="1" y1="9" x2="15" y2="9" stroke="currentColor" strokeWidth="1.2" />
          <rect x="6" y="7" width="4" height="4" fill={isDark ? '#2f3238' : '#fff'} stroke="currentColor" strokeWidth="1.1" />
          <path d="M8 5L6 2h4z" fill="currentColor" />
        </svg>
        <div className={inputShellCls(!isPatternOrFountain)}>
          <input
            type="number"
            min={0}
            max={100}
            disabled={!isPatternOrFountain}
            value={Math.round(activeParams.endTransparency)}
            onChange={(e) => {
              const v = Math.max(0, Math.min(100, Number(e.target.value) || 0));
              onUpdateTransparency({ params: { endTransparency: v } }, true);
            }}
            className="w-[30px] h-full px-1 text-[11px] font-medium bg-transparent outline-none tabular-nums disabled:cursor-not-allowed [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
          />
          <button
            ref={endSliderBtnRef}
            type="button"
            disabled={!isPatternOrFountain}
            title="Adjust ending transparency slider"
            onClick={() => openAnchoredPopover('endSlider', endSliderBtnRef, 46)}
            className={`w-[16px] h-full flex items-center justify-center border-l ${
              !isPatternOrFountain
                ? 'cursor-not-allowed'
                : isDark
                ? 'border-[#5a5e66] bg-[#45484f] hover:bg-[#0078d7] text-zinc-200 cursor-pointer'
                : 'border-[#d0d3d8] bg-[#f4f5f7] hover:bg-[#e5f1fb] text-zinc-800 cursor-pointer'
            }`}
          >
            <svg viewBox="0 0 12 14" className="w-2.5 h-3 stroke-current fill-none" strokeWidth="1.2">
              <line x1="6" y1="1" x2="6" y2="13" />
              <line x1="2" y1="9" x2="10" y2="9" />
            </svg>
          </button>
        </div>
        <span className={`text-[11px] ${!isPatternOrFountain ? 'opacity-35' : 'opacity-80'}`}>%</span>
      </div>

      <div className={dividerCls} />

      {/* 7. Angle Spinner (e.g. 11.9 °) */}
      <div className={inputShellCls(false)} title="Transparency angle (-360° to 360°)">
        <input
          type="text"
          value={isEditingAngle ? angleDraft : formattedAngle}
          onFocus={() => {
            setIsEditingAngle(true);
            setAngleDraft(String(Number((activeParams.angle || 0).toFixed(1))));
          }}
          onChange={(e) => setAngleDraft(e.target.value)}
          onBlur={() => commitAngleValue(angleDraft)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') commitAngleValue(angleDraft);
            if (e.key === 'Escape') setIsEditingAngle(false);
          }}
          className="w-[46px] h-full px-1.5 text-[11px] font-medium bg-transparent outline-none tabular-nums"
        />
        <div
          className={`flex flex-col h-full w-3.5 border-l ${
            isDark ? 'border-[#5a5e66] bg-[#45484f]' : 'border-[#d0d3d8] bg-[#f0f1f3]'
          }`}
        >
          <button
            type="button"
            onClick={() => {
              const next = Math.min(360, Math.round(((activeParams.angle || 0) + 1) * 10) / 10);
              onUpdateTransparency({ params: { angle: next } }, true);
            }}
            className="flex-1 flex items-center justify-center hover:bg-[#0078d7] hover:text-white cursor-pointer"
            title="Increase angle"
          >
            <svg viewBox="0 0 8 5" className="w-1.5 h-1 fill-current">
              <path d="M4 0L8 5H0z" />
            </svg>
          </button>
          <button
            type="button"
            onClick={() => {
              const next = Math.max(-360, Math.round(((activeParams.angle || 0) - 1) * 10) / 10);
              onUpdateTransparency({ params: { angle: next } }, true);
            }}
            className={`flex-1 flex items-center justify-center border-t hover:bg-[#0078d7] hover:text-white cursor-pointer ${
              isDark ? 'border-[#5a5e66]' : 'border-[#d0d3d8]'
            }`}
            title="Decrease angle"
          >
            <svg viewBox="0 0 8 5" className="w-1.5 h-1 fill-current">
              <path d="M0 0h8L4 5z" />
            </svg>
          </button>
        </div>
      </div>

      <div className={dividerCls} />

      {/* 8. Target Scope Icons (All / Fill / Outline) */}
      <div className="flex items-center gap-[2px] shrink-0">
        {(
          [
            { id: 'all', title: 'All (Fill and Outline)' },
            { id: 'fill', title: 'Fill only' },
            { id: 'outline', title: 'Outline only' },
          ] as { id: TransparencyScope; title: string }[]
        ).map((sc) => (
          <button
            key={sc.id}
            type="button"
            title={sc.title}
            onClick={() => setScope(sc.id)}
            className={iconBtnCls(activeParams.scope === sc.id)}
          >
            {renderScopeIcon(sc.id)}
          </button>
        ))}
      </div>

      <div className={dividerCls} />

      {/* 9. Freeze Transparency */}
      <button
        type="button"
        title="Freeze transparency"
        onClick={() => onUpdateTransparency({ params: { freeze: !activeParams.freeze } }, true)}
        className={iconBtnCls(activeParams.freeze)}
      >
        <svg viewBox="0 0 18 18" className="w-[15px] h-[15px]">
          <rect
            x="2.5"
            y="2.5"
            width="13"
            height="13"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.1"
            strokeDasharray="2 1.5"
          />
          <path d="M5 10V6M4 7l1-1 1 1M9 6h4M12 5l1 1-1 1" stroke="currentColor" strokeWidth="1" fill="none" />
          <path d="M11 10l5 3-2.2.4L13 15.6z" fill="currentColor" />
        </svg>
      </button>

      {/* 10. Edge Pad / Repeat Transparency */}
      <button
        type="button"
        title="Edge pad / Repeat transparency"
        onClick={() => onUpdateTransparency({ params: { edgePad: !activeParams.edgePad } }, true)}
        className={iconBtnCls(activeParams.edgePad)}
      >
        <svg viewBox="0 0 18 18" className="w-[16px] h-[16px]">
          <g stroke="currentColor" strokeWidth="1.2" strokeLinecap="round">
            <line x1="9" y1="1.5" x2="9" y2="16.5" />
            <line x1="1.5" y1="9" x2="16.5" y2="9" />
            <line x1="3.7" y1="3.7" x2="14.3" y2="14.3" />
            <line x1="14.3" y1="3.7" x2="3.7" y2="14.3" />
            <line x1="6.1" y1="2.1" x2="11.9" y2="15.9" />
            <line x1="11.9" y1="2.1" x2="6.1" y2="15.9" />
            <line x1="2.1" y1="6.1" x2="15.9" y2="11.9" />
            <line x1="15.9" y1="6.1" x2="2.1" y2="11.9" />
          </g>
        </svg>
      </button>

      {/* 11. Copy / Paste Transparency Properties */}
      <button
        type="button"
        title={
          hasCopiedTransparency
            ? 'Paste copied transparency properties (Right-click or Clear to copy again)'
            : 'Copy transparency properties'
        }
        onClick={() =>
          onUpdateTransparency(hasCopiedTransparency ? { paste: true } : { copy: true }, true)
        }
        onContextMenu={(e) => {
          e.preventDefault();
          onUpdateTransparency({ copy: true }, false);
        }}
        className={iconBtnCls(hasCopiedTransparency)}
      >
        <svg viewBox="0 0 18 18" className="w-[16px] h-[16px]">
          <rect x="2" y="2" width="8.5" height="10" fill={isDark ? '#3b3e44' : '#fff'} stroke="currentColor" strokeWidth="1" />
          <path d="M4 5h4.5M4 7.5h3M4 10h4" stroke="currentColor" strokeWidth="0.9" strokeDasharray="1.5 1" />
          <rect x="7.5" y="6" width="8.5" height="10" fill={isDark ? '#3b3e44' : '#fff'} stroke="currentColor" strokeWidth="1" />
          <path d="M9.5 9H14M9.5 11.5h3M9.5 14h4" stroke="currentColor" strokeWidth="0.9" strokeDasharray="1.5 1" />
        </svg>
      </button>

      <div className={dividerCls} />

      {/* 12. Edit Transparency */}
      <button
        type="button"
        title="Edit transparency"
        onClick={() => onUpdateTransparency({ toggleEdit: true }, false)}
        className={iconBtnCls(activeParams.editing)}
      >
        <svg viewBox="0 0 18 18" className="w-[16px] h-[16px]">
          <rect x="2" y="4" width="11" height="11" fill="#fff" stroke="currentColor" strokeWidth="0.9" />
          <path d="M2 4h3v3H2zM8 4h3v3H8zM5 7h3v3H5zM2 10h3v3H2zM8 10h3v3H8zM5 13h3v2H5z" fill="currentColor" />
          <path d="M10.5 10.5l5.5-5.5 1.5 1.5-5.5 5.5-2 .5z" fill="currentColor" stroke="#fff" strokeWidth="0.5" />
        </svg>
      </button>

      <div className={dividerCls} />

      {/* 13. Quick Apply / Add Button (+) */}
      <button
        type="button"
        title="Apply uniform transparency quick step / reset"
        onClick={() => onUpdateTransparency({ addQuick: true }, true)}
        className={`w-6 h-6 flex items-center justify-center rounded-[2px] border border-transparent text-[16px] font-light cursor-pointer shrink-0 ${
          isDark
            ? 'text-zinc-300 hover:bg-[#575a62] hover:text-white'
            : 'text-zinc-500 hover:bg-[#e5f1fb] hover:text-zinc-900'
        }`}
      >
        +
      </button>

      {/* PORTALED POPOVERS (never clipped by ribbon scroll container) */}
      {openPopover === 'merge' &&
        createPortal(
          <div
            ref={popoverElRef}
            style={{ top: popoverPos.top, left: popoverPos.left }}
            className={`fixed z-[9999] w-[158px] max-h-[72vh] overflow-y-auto py-0.5 border shadow-xl text-[11.5px] select-none ${
              isDark
                ? 'bg-[#2b2e33] border-[#646870] text-zinc-100'
                : 'bg-white border-[#a6a9b0] text-zinc-900'
            }`}
          >
            {MERGE_MODE_LIST.map((mode: TransparencyMergeMode) => {
              const isSelected = activeParams.mergeMode === mode;
              return (
                <button
                  key={mode}
                  type="button"
                  onClick={() => {
                    onUpdateTransparency(
                      {
                        params: {
                          type: isNone ? 'uniform' : activeParams.type,
                          mergeMode: mode,
                        },
                      },
                      true
                    );
                    setOpenPopover(null);
                  }}
                  className={`w-full text-left px-3 py-[3px] leading-[17px] cursor-pointer block transition-colors ${
                    isSelected
                      ? isDark
                        ? 'bg-[#0078d7] text-white font-medium'
                        : 'bg-[#cce8ff] text-zinc-900 font-medium'
                      : isDark
                      ? 'hover:bg-[#3f444d]'
                      : 'hover:bg-[#e5f1fb]'
                  }`}
                >
                  {mode}
                </button>
              );
            })}
          </div>,
          document.body
        )}

      {openPopover === 'picker' &&
        createPortal(
          <div
            ref={popoverElRef}
            style={{ top: popoverPos.top, left: popoverPos.left }}
            className={`fixed z-[9999] w-[246px] p-2 border shadow-xl select-none flex flex-col gap-1.5 ${
              isDark
                ? 'bg-[#2b2e33] border-[#646870] text-zinc-100'
                : 'bg-[#f4f5f7] border-[#a6a9b0] text-zinc-900'
            }`}
          >
            {/* Search row */}
            <div
              className={`flex items-center h-[24px] px-1.5 border rounded-[2px] ${
                isDark ? 'bg-[#3b3e44] border-[#646870]' : 'bg-white border-[#abadb3]'
              }`}
            >
              <input
                type="text"
                placeholder="Search transparencies..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="flex-1 bg-transparent outline-none text-[11px] placeholder:opacity-60"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="text-[11px] px-1 opacity-60 hover:opacity-100 cursor-pointer"
                >
                  ×
                </button>
              )}
            </div>

            {/* Content scope dropdown */}
            <select
              value={contentFilter}
              onChange={(e) => setContentFilter(e.target.value as 'all' | 'builtin' | 'custom')}
              className={`h-[24px] px-1.5 border rounded-[2px] text-[11px] outline-none cursor-pointer ${
                isDark
                  ? 'bg-[#3b3e44] border-[#646870] text-zinc-100'
                  : 'bg-[#eceef1] border-[#abadb3] text-zinc-900'
              }`}
            >
              <option value="all">All content</option>
              <option value="builtin">Built-in presets</option>
              <option value="custom">Custom presets</option>
            </select>

            {/* Category dropdown */}
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value as TransparencyPresetCategory)}
              className={`h-[24px] px-1.5 border rounded-[2px] text-[11px] outline-none cursor-pointer ${
                isDark
                  ? 'bg-[#3b3e44] border-[#646870] text-zinc-100'
                  : 'bg-[#eceef1] border-[#abadb3] text-zinc-900'
              }`}
            >
              {CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>

            {/* Preset thumbnail grid */}
            <div
              className={`h-[224px] overflow-y-auto p-1.5 border ${
                isDark ? 'bg-[#1f2125] border-[#52565e]' : 'bg-white border-[#c8cbd0]'
              }`}
            >
              {filteredPresets.length === 0 ? (
                <div className="h-full flex items-center justify-center text-[11px] opacity-60">
                  No matching presets
                </div>
              ) : (
                <div className="flex flex-wrap gap-1.5 content-start">
                  {filteredPresets.map((preset) => {
                    const isActive = activeParams.presetId === preset.id;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        title={`${preset.name} (${preset.category})`}
                        onClick={() => {
                          onUpdateTransparency(
                            {
                              preset,
                              params: {
                                ...preset.params,
                                presetId: preset.id,
                              },
                            },
                            true
                          );
                          setOpenPopover(null);
                        }}
                        style={{
                          ...CHECKER_BG_STYLE,
                          width: thumbSize,
                          height: thumbSize,
                        }}
                        className={`relative group overflow-hidden cursor-pointer border-2 transition ${
                          isActive
                            ? 'border-[#0099ff] shadow-[0_0_0_1px_#0099ff]'
                            : 'border-transparent hover:border-[#7ec8ff]'
                        }`}
                      >
                        <span
                          className="absolute inset-0"
                          style={{ background: preset.previewCss }}
                        />
                        {!preset.builtIn && (
                          <span
                            onClick={(e) => handleDeleteCustomPreset(preset.id, e)}
                            title="Delete custom preset"
                            className="absolute top-0.5 right-0.5 w-4 h-4 hidden group-hover:flex items-center justify-center bg-black/75 text-white text-[10px] leading-none rounded-[2px] hover:bg-red-600"
                          >
                            ×
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Inline save new custom preset input */}
            {showAddPresetInput && (
              <div className="flex items-center gap-1 pt-0.5">
                <input
                  type="text"
                  autoFocus
                  placeholder="Preset name..."
                  value={newPresetName}
                  onChange={(e) => setNewPresetName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleSaveCustomPreset();
                    if (e.key === 'Escape') setShowAddPresetInput(false);
                  }}
                  className={`flex-1 h-[22px] px-1.5 text-[11px] border rounded-[2px] outline-none ${
                    isDark
                      ? 'bg-[#3b3e44] border-[#646870] text-zinc-100'
                      : 'bg-white border-[#0078d7] text-zinc-900'
                  }`}
                />
                <button
                  type="button"
                  onClick={handleSaveCustomPreset}
                  className="h-[22px] px-2 bg-[#0078d7] text-white text-[10.5px] font-medium rounded-[2px] cursor-pointer hover:bg-[#0063b1]"
                >
                  Save
                </button>
              </div>
            )}

            {/* Footer bar: + button & thumbnail size slider */}
            <div className="flex items-center justify-between pt-0.5">
              <button
                type="button"
                title="Save current transparency as custom preset"
                onClick={() => setShowAddPresetInput((prev) => !prev)}
                className={`w-6 h-6 flex items-center justify-center text-[18px] leading-none rounded-[2px] cursor-pointer ${
                  isDark ? 'hover:bg-[#3f444d] text-zinc-100' : 'hover:bg-[#e5f1fb] text-zinc-800'
                }`}
              >
                +
              </button>
              <input
                type="range"
                min={42}
                max={96}
                value={thumbSize}
                onChange={(e) => setThumbSize(Number(e.target.value))}
                title="Thumbnail size"
                className="w-[82px] h-1.5 cursor-pointer accent-[#0078d7]"
              />
            </div>
          </div>,
          document.body
        )}

      {openPopover === 'startSlider' &&
        createPortal(
          renderSliderPopover('Starting Transparency', activeParams.startTransparency, (v, commit) =>
            onUpdateTransparency(
              {
                params: {
                  type: isNone ? 'uniform' : activeParams.type,
                  startTransparency: v,
                },
              },
              commit
            )
          ),
          document.body
        )}

      {openPopover === 'endSlider' &&
        createPortal(
          renderSliderPopover('Ending Transparency', activeParams.endTransparency, (v, commit) =>
            onUpdateTransparency({ params: { endTransparency: v } }, commit)
          ),
          document.body
        )}
    </div>
  );
};
