import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Box,
  Check,
  ChevronDown,
  ChevronRight,
  Circle,
  Copy,
  Cylinder,
  Download,
  Eye,
  FolderOpen,
  Grid,
  Image as ImageIcon,
  Layers,
  List,
  Lock,
  Maximize2,
  Minimize2,
  Minus,
  Pipette,
  RefreshCw,
  Save,
  Sparkles,
  Sun,
  Trash2,
  Unlink,
  Unlock,
  Upload,
  X,
} from 'lucide-react';
import { ThemeMode } from '../types';
import {
  Custom3DTrayItem,
  Material3DConfig,
  MaterialPresetId,
  SelectionLevel,
  TexturePatternId,
} from '../types/three3d';
import {
  DEFAULT_MATERIAL_CONFIG,
  MATERIAL_PRESETS,
  MATERIAL_PRESET_ORDER,
} from '../utils/threeMaterials';

type ShaderModel = 'Blinn' | 'Phong' | 'Metal' | 'Anisotropic' | 'Translucent';
type SampleShape = 'sphere' | 'cube' | 'cylinder';
type GridMode = '6x4' | '3x2' | '2x2';
type SamplerMode = 'Adaptive Halton' | 'Adaptive Uniform' | 'Hammersley' | 'Max 2.5 Star';

interface MaterialSlot {
  id: number;
  name: string;
  shader: ShaderModel;
  ambientColor: string;
  specularColor: string;
  soften: number;
  channel: number;
  faceMap: boolean;
  selfIllumUseColor: boolean;
  supersampleEnabled: boolean;
  sampler: SamplerMode;
  config: Material3DConfig;
}

const SLOTS_STORAGE_KEY = 'nuradraw_3d_mat_editor_slots_v1';
const LIB_STORAGE_KEY = 'nuradraw_3d_mat_editor_lib_v1';

const PATTERN_OPTIONS: { id: TexturePatternId; label: string }[] = [
  { id: 'none', label: 'None' },
  { id: 'brushed_metal', label: 'Brushed Metal' },
  { id: 'carbon_weave', label: 'Carbon Weave' },
  { id: 'checker', label: 'Checker' },
  { id: 'wood_grain', label: 'Wood Grain' },
  { id: 'marble', label: 'Marble' },
];

function createDefaultSlots(): MaterialSlot[] {
  const slots: MaterialSlot[] = [];
  for (let i = 0; i < 24; i++) {
    const num = String(i + 1).padStart(2, '0');
    const presetId = i === 0 ? null : MATERIAL_PRESET_ORDER[i - 1] || null;
    if (presetId && MATERIAL_PRESETS[presetId]) {
      const p = MATERIAL_PRESETS[presetId];
      slots.push({
        id: i,
        name: `${num} - ${p.label}`,
        shader:
          p.config.transmission > 0.25
            ? 'Translucent'
            : p.config.metalness > 0.6
            ? 'Metal'
            : 'Blinn',
        ambientColor: p.config.color,
        specularColor: p.config.emissiveIntensity > 0.1 ? p.config.emissive : '#ffffff',
        soften: p.config.clearcoatRoughness ?? 0.1,
        channel: 0,
        faceMap: false,
        selfIllumUseColor: p.config.emissiveIntensity > 0.2,
        supersampleEnabled: false,
        sampler: 'Adaptive Halton',
        config: { ...DEFAULT_MATERIAL_CONFIG, ...p.config, presetId, editorSlotId: i },
      });
    } else {
      slots.push({
        id: i,
        name: `${num} - Default`,
        shader: 'Blinn',
        ambientColor: '#9aa0a6',
        specularColor: '#ffffff',
        soften: 0.1,
        channel: 0,
        faceMap: false,
        selfIllumUseColor: false,
        supersampleEnabled: false,
        sampler: 'Adaptive Halton',
        config: {
          ...DEFAULT_MATERIAL_CONFIG,
          color: '#b0b5bc',
          metalness: 0.05,
          roughness: 0.72,
          clearcoat: 0.0,
          clearcoatRoughness: 0.1,
          editorSlotId: i,
        },
      });
    }
  }
  return slots;
}

function sanitizeColorHex(value: unknown, fallback = '#b0b5bc'): string {
  if (typeof value !== 'string') return fallback;
  return normalizeHexColor(value) || fallback;
}

function sanitizeFiniteNumber(value: unknown, fallback: number, min: number, max: number): number {
  const n = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

function loadSavedSlots(): MaterialSlot[] {
  const defaults = createDefaultSlots();
  try {
    const raw = localStorage.getItem(SLOTS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length === 24) {
        return parsed.map((s: Partial<MaterialSlot>, i: number) => {
          const def = defaults[i];
          const rawCfg = (s?.config || {}) as Partial<Material3DConfig>;
          const color = sanitizeColorHex(rawCfg.color, def.config.color);
          return {
            ...def,
            ...s,
            id: i,
            ambientColor: sanitizeColorHex(s?.ambientColor, color),
            specularColor: sanitizeColorHex(s?.specularColor, def.specularColor),
            soften: sanitizeFiniteNumber(s?.soften, def.soften, 0, 1),
            config: {
              ...def.config,
              ...rawCfg,
              color,
              metalness: sanitizeFiniteNumber(rawCfg.metalness, def.config.metalness, 0, 1),
              roughness: sanitizeFiniteNumber(rawCfg.roughness, def.config.roughness, 0.02, 1),
              opacity: sanitizeFiniteNumber(rawCfg.opacity, def.config.opacity, 0.05, 1),
              transmission: sanitizeFiniteNumber(rawCfg.transmission, def.config.transmission, 0, 1),
              emissiveIntensity: sanitizeFiniteNumber(rawCfg.emissiveIntensity, def.config.emissiveIntensity, 0, 10),
              clearcoat: sanitizeFiniteNumber(rawCfg.clearcoat, def.config.clearcoat ?? 0, 0, 1),
              clearcoatRoughness: sanitizeFiniteNumber(rawCfg.clearcoatRoughness, def.config.clearcoatRoughness ?? 0.1, 0, 1),
              ior: sanitizeFiniteNumber(rawCfg.ior, def.config.ior, 1, 2.5),
              editorSlotId: i,
            },
          };
        });
      }
    }
  } catch {
    // ignore storage errors
  }
  return defaults;
}

function buildAssignableConfig(slot: MaterialSlot): Material3DConfig {
  return {
    ...DEFAULT_MATERIAL_CONFIG,
    ...slot.config,
    editorSlotId: slot.id,
    customTrayId: slot.config.customTrayId ?? null,
    customTextureUrl: slot.config.customTextureUrl ?? null,
    customTextureName: slot.config.customTextureName ?? null,
    normalMapUrl: slot.config.normalMapUrl ?? null,
    normalMapName: slot.config.normalMapName ?? null,
    roughnessMapUrl: slot.config.roughnessMapUrl ?? null,
    roughnessMapName: slot.config.roughnessMapName ?? null,
  };
}

function buildMaterialSyncKey(
  selectedObjectName: string | null,
  selectedFaceLabel: string | null | undefined,
  cfg: Material3DConfig
): string {
  const texSig =
    typeof cfg.customTextureUrl === 'string' && cfg.customTextureUrl
      ? `${cfg.customTextureUrl.length}:${cfg.customTextureUrl.slice(-16)}`
      : '';
  const fmt = (v: unknown, fallback: number) => {
    const n = typeof v === 'number' ? v : Number(v);
    return (Number.isFinite(n) ? n : fallback).toFixed(2);
  };
  return [
    selectedObjectName || '',
    selectedFaceLabel || '',
    cfg.editorSlotId ?? '',
    cfg.presetId || '',
    (typeof cfg.color === 'string' ? cfg.color : '').toLowerCase(),
    cfg.customTrayId || '',
    texSig,
    fmt(cfg.roughness, 0.5),
    fmt(cfg.metalness, 0),
    fmt(cfg.opacity, 1),
    cfg.pattern || 'none',
  ].join('|');
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean.padEnd(6, '8').slice(0, 6);
  const n = parseInt(full, 16);
  if (!Number.isFinite(n)) return [160, 160, 160];
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function rgbToHex(r: number, g: number, b: number): string {
  const toHex = (v: number) =>
    Math.max(0, Math.min(255, Math.round(v)))
      .toString(16)
      .padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

function normalizeHexColor(input: string): string | null {
  const trimmed = input.trim().replace(/^#/, '');
  if (/^[0-9a-fA-F]{3}$/.test(trimmed)) {
    return `#${trimmed
      .split('')
      .map((c) => c + c)
      .join('')
      .toLowerCase()}`;
  }
  if (/^[0-9a-fA-F]{6}$/.test(trimmed)) {
    return `#${trimmed.toLowerCase()}`;
  }
  return null;
}

function rgbToCmyk(r: number, g: number, b: number): [number, number, number, number] {
  const rn = Math.max(0, Math.min(255, r)) / 255;
  const gn = Math.max(0, Math.min(255, g)) / 255;
  const bn = Math.max(0, Math.min(255, b)) / 255;
  const k = 1 - Math.max(rn, gn, bn);
  if (k >= 0.9999) return [0, 0, 0, 100];
  const c = (1 - rn - k) / (1 - k);
  const m = (1 - gn - k) / (1 - k);
  const y = (1 - bn - k) / (1 - k);
  return [
    Math.round(c * 100),
    Math.round(m * 100),
    Math.round(y * 100),
    Math.round(k * 100),
  ];
}

function cmykToRgb(c: number, m: number, y: number, k: number): [number, number, number] {
  const cn = Math.max(0, Math.min(100, c)) / 100;
  const mn = Math.max(0, Math.min(100, m)) / 100;
  const yn = Math.max(0, Math.min(100, y)) / 100;
  const kn = Math.max(0, Math.min(100, k)) / 100;
  return [
    Math.round(255 * (1 - cn) * (1 - kn)),
    Math.round(255 * (1 - mn) * (1 - kn)),
    Math.round(255 * (1 - yn) * (1 - kn)),
  ];
}

function tintHex(hex: string, factor: number): string {
  const [r, g, b] = hexToRgb(hex);
  const cl = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  return `rgb(${cl(r * factor)}, ${cl(g * factor)}, ${cl(b * factor)})`;
}

function buildPatternCss(pattern: TexturePatternId, color: string): string | null {
  switch (pattern) {
    case 'checker':
      return `repeating-conic-gradient(${tintHex(color, 0.55)} 0% 25%, ${tintHex(color, 1.15)} 0% 50%) 0 0 / 10px 10px`;
    case 'brushed_metal':
      return `repeating-linear-gradient(0deg, ${tintHex(color, 0.9)} 0px, ${tintHex(color, 1.1)} 1px, ${tintHex(color, 0.85)} 2px)`;
    case 'carbon_weave':
      return `repeating-linear-gradient(45deg, ${tintHex(color, 0.5)} 0px, ${tintHex(color, 0.5)} 3px, ${tintHex(color, 0.85)} 3px, ${tintHex(color, 0.85)} 6px)`;
    case 'wood_grain':
      return `repeating-linear-gradient(90deg, ${tintHex(color, 0.72)} 0px, ${tintHex(color, 1.05)} 4px, ${tintHex(color, 0.8)} 7px)`;
    case 'marble':
      return `linear-gradient(125deg, ${tintHex(color, 1.1)} 0%, ${tintHex(color, 0.7)} 45%, ${tintHex(color, 1.15)} 52%, ${tintHex(color, 0.85)} 100%)`;
    default:
      return null;
  }
}

export interface MaterialEditorWindowProps {
  open: boolean;
  theme: ThemeMode;
  onClose: () => void;
  selectedObjectName: string | null;
  hasSelection: boolean;
  activeMaterialConfig: Material3DConfig;
  selectionLevel?: SelectionLevel;
  selectedFaceLabel?: string | null;
  selectedFaceCount?: number;
  wireOverlay?: boolean;
  customMaterials?: Custom3DTrayItem[];
  onUpdateMaterialConfig: (patch: Partial<Material3DConfig>) => void;
  onApplyMaterialPreset: (presetId: MaterialPresetId) => void;
  onApplyCustomMaterial?: (item: Custom3DTrayItem) => void;
  onOpen3DTrayDocker?: () => void;
  onSetSelectionLevel?: (level: SelectionLevel) => void;
  onClearFaceSelection?: () => void;
  onToggleWireOverlay?: () => void;
}

export const MaterialEditorWindow: React.FC<MaterialEditorWindowProps> = ({
  open,
  theme,
  onClose,
  selectedObjectName,
  hasSelection,
  activeMaterialConfig,
  selectionLevel = 'object',
  selectedFaceLabel,
  selectedFaceCount = 0,
  wireOverlay = false,
  customMaterials = [],
  onUpdateMaterialConfig,
  onApplyMaterialPreset,
  onApplyCustomMaterial,
  onOpen3DTrayDocker,
  onSetSelectionLevel,
  onClearFaceSelection,
  onToggleWireOverlay,
}) => {
  const isDark = theme === 'dark';

  const [slots, setSlots] = useState<MaterialSlot[]>(() => loadSavedSlots());
  const [activeSlotIdx, setActiveSlotIdx] = useState<number>(0);
  const [gridMode, setGridMode] = useState<GridMode>('6x4');
  const [sampleShape, setSampleShape] = useState<SampleShape>('sphere');
  const [backlight, setBacklight] = useState<boolean>(false);
  const [showCheckerBg, setShowCheckerBg] = useState<boolean>(false);
  const [sampleTiling, setSampleTiling] = useState<number>(1);
  const [videoColorCheck, setVideoColorCheck] = useState<boolean>(false);
  const [showInViewport, setShowInViewport] = useState<boolean>(true);
  const [showNavigator, setShowNavigator] = useState<boolean>(false);
  const [lockAmbDiff, setLockAmbDiff] = useState<boolean>(true);
  const [lockDiffSpec, setLockDiffSpec] = useState<boolean>(false);
  const [minimized, setMinimized] = useState<boolean>(false);
  const [wideMode, setWideMode] = useState<boolean>(false);
  const [openMenu, setOpenMenu] = useState<'Modes' | 'Material' | 'Navigation' | 'Options' | 'Utilities' | null>(null);
  const [showPresetMenu, setShowPresetMenu] = useState<boolean>(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [previewPulse, setPreviewPulse] = useState<number>(0);
  const [diffusePickerOpen, setDiffusePickerOpen] = useState<boolean>(false);
  const [diffuseColorTab, setDiffuseColorTab] = useState<'rgb' | 'cmyk'>('rgb');
  const [hexDraft, setHexDraft] = useState<string>('');
  const [cmykDraft, setCmykDraft] = useState<[number, number, number, number]>([0, 0, 0, 0]);
  const lastHexSyncedRef = useRef<string>('');

  // Collapsible rollouts matching 3ds Max Material Editor
  const [rollouts, setRollouts] = useState({
    shader: true,
    basic: true,
    extended: false,
    supersampling: false,
    maps: false,
  });

  // Draggable window position
  const [pos, setPos] = useState<{ x: number; y: number }>(() => {
    const startX = typeof window !== 'undefined' ? Math.max(24, window.innerWidth - 420) : 160;
    return { x: startX, y: 120 };
  });
  const dragRef = useRef<{ ox: number; oy: number; sx: number; sy: number } | null>(null);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const albedoRef = useRef<HTMLInputElement | null>(null);
  const normalRef = useRef<HTMLInputElement | null>(null);
  const roughRef = useRef<HTMLInputElement | null>(null);

  const activeSlot = slots[activeSlotIdx] || slots[0];
  const activeDiffuseHex = (activeSlot.config.color || '#b0b5bc').toLowerCase();
  const activeDiffuseRgb = useMemo(() => hexToRgb(activeDiffuseHex), [activeDiffuseHex]);

  useEffect(() => {
    if (lastHexSyncedRef.current !== activeDiffuseHex) {
      lastHexSyncedRef.current = activeDiffuseHex;
      const upper = activeDiffuseHex.toUpperCase();
      setHexDraft((prev) => (prev === upper ? prev : upper));
      const [r, g, b] = hexToRgb(activeDiffuseHex);
      const nextCmyk = rgbToCmyk(r, g, b);
      setCmykDraft((prev) =>
        prev[0] === nextCmyk[0] &&
        prev[1] === nextCmyk[1] &&
        prev[2] === nextCmyk[2] &&
        prev[3] === nextCmyk[3]
          ? prev
          : nextCmyk
      );
    }
  }, [activeDiffuseHex]);

  const applyDiffuseColorHex = (hex: string, nextCmyk?: [number, number, number, number]) => {
    const clean = hex.toLowerCase();
    lastHexSyncedRef.current = clean;
    setHexDraft(clean.toUpperCase());
    if (nextCmyk) {
      setCmykDraft(nextCmyk);
    } else {
      const [r, g, b] = hexToRgb(clean);
      setCmykDraft(rgbToCmyk(r, g, b));
    }
    patchActiveConfig({ color: clean });
  };

  const isFaceMode = selectionLevel === 'face';
  const hasFaceSelection = Boolean(selectedFaceLabel && selectedFaceCount > 0);

  // Determine which sample slot matches the currently active 3D object/face material
  const matchesSceneMaterial = (slot: MaterialSlot): boolean => {
    if (!hasSelection) return false;
    const a = slot.config;
    const b = activeMaterialConfig;
    if (a.customTrayId || b.customTrayId) {
      return Boolean(a.customTrayId && a.customTrayId === b.customTrayId);
    }
    if (a.customTextureUrl || b.customTextureUrl) {
      return Boolean(a.customTextureUrl && a.customTextureUrl === b.customTextureUrl);
    }
    const colorMatch = (a.color || '').toLowerCase() === (b.color || '').toLowerCase();
    const roughMatch = Math.abs((a.roughness ?? 0.5) - (b.roughness ?? 0.5)) < 0.08;
    const metalMatch = Math.abs((a.metalness ?? 0) - (b.metalness ?? 0)) < 0.08;
    const transMatch = Math.abs((a.transmission ?? 0) - (b.transmission ?? 0)) < 0.1;
    const emissiveMatch = Math.abs((a.emissiveIntensity ?? 0) - (b.emissiveIntensity ?? 0)) < 0.2;
    const patternMatch = (a.pattern || 'none') === (b.pattern || 'none');
    const opacityMatch = Math.abs((a.opacity ?? 1) - (b.opacity ?? 1)) < 0.08;
    return colorMatch && roughMatch && metalMatch && transMatch && emissiveMatch && patternMatch && opacityMatch;
  };

  const activeSceneSlotIdx = useMemo(() => {
    if (!hasSelection) return -1;
    const b = activeMaterialConfig;

    // 1. Direct editorSlotId match (works for ALL 24 slots including Default/duplicate/custom slots)
    if (typeof b.editorSlotId === 'number' && b.editorSlotId >= 0 && b.editorSlotId < slots.length) {
      const direct = slots[b.editorSlotId];
      if (direct) {
        const a = direct.config;
        const sameTray = (a.customTrayId || null) === (b.customTrayId || null);
        const sameTex = (a.customTextureUrl || null) === (b.customTextureUrl || null);
        const sameColor = (a.color || '').toLowerCase() === (b.color || '').toLowerCase();
        if (sameTray && sameTex && sameColor) {
          return b.editorSlotId;
        }
      }
    }

    // 2. Exact 3D Tray custom material match
    if (b.customTrayId) {
      const trayIdx = slots.findIndex((s) => s.config.customTrayId === b.customTrayId);
      if (trayIdx !== -1) return trayIdx;
    }

    // 3. Exact uploaded diffuse texture match
    if (b.customTextureUrl) {
      const texIdx = slots.findIndex((s) => s.config.customTextureUrl === b.customTextureUrl);
      if (texIdx !== -1) return texIdx;
    }

    // 4. Exact PBR + color match preferring matching presetId
    const exactPresetIdx = slots.findIndex(
      (s) => matchesSceneMaterial(s) && s.config.presetId === b.presetId
    );
    if (exactPresetIdx !== -1) return exactPresetIdx;

    const exactIdx = slots.findIndex((s) => matchesSceneMaterial(s));
    if (exactIdx !== -1) return exactIdx;

    // 5. Fallback: same presetId and same base color (handles starter object slight roughness/metalness diffs)
    if (b.presetId && !b.customTextureUrl && !b.customTrayId) {
      const presetColorIdx = slots.findIndex(
        (s) =>
          !s.config.customTextureUrl &&
          !s.config.customTrayId &&
          s.config.presetId === b.presetId &&
          (s.config.color || '').toLowerCase() === (b.color || '').toLowerCase()
      );
      if (presetColorIdx !== -1) return presetColorIdx;
    }

    return -1;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hasSelection, slots, activeMaterialConfig]);

  const materialSyncKey = useMemo(
    () => buildMaterialSyncKey(selectedObjectName, selectedFaceLabel, activeMaterialConfig),
    [selectedObjectName, selectedFaceLabel, activeMaterialConfig]
  );

  // Auto-focus & highlight the matching slot when opening or switching selected object/face/material
  const prevSyncKeyRef = useRef<string>('');
  useEffect(() => {
    if (!open) {
      prevSyncKeyRef.current = '';
      return;
    }
    if (!hasSelection) return;
    if (materialSyncKey === prevSyncKeyRef.current) return;
    prevSyncKeyRef.current = materialSyncKey;
    if (activeSceneSlotIdx !== -1) {
      setActiveSlotIdx((prev) => (prev === activeSceneSlotIdx ? prev : activeSceneSlotIdx));
    }
  }, [open, hasSelection, materialSyncKey, activeSceneSlotIdx]);

  // Save slots to localStorage whenever edited
  useEffect(() => {
    try {
      localStorage.setItem(SLOTS_STORAGE_KEY, JSON.stringify(slots));
    } catch {
      // ignore quota error when storing large base64 maps
    }
  }, [slots]);

  // Brief inline toast inside editor footer
  const flashStatus = (msg: string) => {
    setStatusMsg(msg);
  };
  useEffect(() => {
    if (!statusMsg) return;
    const t = window.setTimeout(() => setStatusMsg(null), 2200);
    return () => window.clearTimeout(t);
  }, [statusMsg]);

  // Close menus on outside click
  useEffect(() => {
    if (!openMenu && !showPresetMenu) return;
    const onDown = (e: MouseEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) {
        setOpenMenu(null);
        setShowPresetMenu(false);
      }
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [openMenu, showPresetMenu]);

  // Window drag listeners
  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      if (!dragRef.current) return;
      const nx = Math.max(4, Math.min(window.innerWidth - 200, dragRef.current.sx + (e.clientX - dragRef.current.ox)));
      const ny = Math.max(4, Math.min(window.innerHeight - 40, dragRef.current.sy + (e.clientY - dragRef.current.oy)));
      setPos({ x: nx, y: ny });
    };
    const onUp = () => {
      dragRef.current = null;
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
  }, []);

  const updateSlot = (idx: number, updater: (s: MaterialSlot) => MaterialSlot, syncLive = true) => {
    const current = slots[idx];
    if (!current) return;
    const updatedRaw = updater(current);
    const updated: MaterialSlot = {
      ...updatedRaw,
      id: idx,
      config: { ...updatedRaw.config, editorSlotId: idx },
    };
    setSlots((prev) => {
      const next = [...prev];
      next[idx] = updated;
      return next;
    });
    if (syncLive && idx === activeSlotIdx && showInViewport && hasSelection) {
      const assignable = buildAssignableConfig(updated);
      prevSyncKeyRef.current = buildMaterialSyncKey(selectedObjectName, selectedFaceLabel, assignable);
      onUpdateMaterialConfig(assignable);
    }
  };

  const handleSelectSlot = (slotId: number) => {
    setActiveSlotIdx(slotId);
    const slot = slots[slotId];
    if (slot && showInViewport && hasSelection) {
      const assignable = buildAssignableConfig(slot);
      prevSyncKeyRef.current = buildMaterialSyncKey(selectedObjectName, selectedFaceLabel, assignable);
      onUpdateMaterialConfig(assignable);
    }
  };

  const patchActiveConfig = (patch: Partial<Material3DConfig>, slotPatch?: Partial<MaterialSlot>) => {
    updateSlot(
      activeSlotIdx,
      (s) => ({
        ...s,
        ...slotPatch,
        ambientColor:
          lockAmbDiff && patch.color
            ? patch.color
            : slotPatch?.ambientColor ?? s.ambientColor,
        specularColor:
          lockDiffSpec && patch.color
            ? patch.color
            : slotPatch?.specularColor ?? s.specularColor,
        config: { ...s.config, ...patch },
      }),
      true
    );
  };

  const handleAssignToSelection = (idx = activeSlotIdx) => {
    const slot = slots[idx];
    if (!hasSelection) {
      flashStatus('Select a 3D object first');
      return;
    }
    const assignable = buildAssignableConfig(slot);
    prevSyncKeyRef.current = buildMaterialSyncKey(selectedObjectName, selectedFaceLabel, assignable);
    setActiveSlotIdx(idx);
    onUpdateMaterialConfig(assignable);
    flashStatus(`Assigned "${slot.name}"`);
  };

  const handlePickFromSelection = () => {
    if (!hasSelection) {
      flashStatus('No 3D object selected');
      return;
    }
    const presetLabel = MATERIAL_PRESETS[activeMaterialConfig.presetId]?.label || 'Scene Mtl';
    const nextCfg: Material3DConfig = {
      ...DEFAULT_MATERIAL_CONFIG,
      ...activeMaterialConfig,
      editorSlotId: activeSlotIdx,
    };
    updateSlot(
      activeSlotIdx,
      (s) => ({
        ...s,
        name: `${String(activeSlotIdx + 1).padStart(2, '0')} - ${selectedObjectName || presetLabel}`,
        ambientColor: activeMaterialConfig.color,
        specularColor:
          activeMaterialConfig.emissiveIntensity > 0.1 ? activeMaterialConfig.emissive : '#ffffff',
        soften: activeMaterialConfig.clearcoatRoughness ?? 0.1,
        config: nextCfg,
      }),
      false
    );
    prevSyncKeyRef.current = buildMaterialSyncKey(selectedObjectName, selectedFaceLabel, nextCfg);
    if (activeMaterialConfig.editorSlotId !== activeSlotIdx) {
      onUpdateMaterialConfig({ editorSlotId: activeSlotIdx });
    }
    flashStatus('Picked material from selection');
  };

  const handleResetSlot = () => {
    const num = String(activeSlotIdx + 1).padStart(2, '0');
    updateSlot(
      activeSlotIdx,
      (s) => ({
        ...s,
        name: `${num} - Default`,
        shader: 'Blinn',
        ambientColor: '#9aa0a6',
        specularColor: '#ffffff',
        soften: 0.1,
        faceMap: false,
        selfIllumUseColor: false,
        supersampleEnabled: false,
        config: {
          ...DEFAULT_MATERIAL_CONFIG,
          color: '#b0b5bc',
          metalness: 0.05,
          roughness: 0.72,
          clearcoat: 0,
          clearcoatRoughness: 0.1,
          editorSlotId: activeSlotIdx,
          customTrayId: null,
          customTextureUrl: null,
          customTextureName: null,
          normalMapUrl: null,
          normalMapName: null,
          roughnessMapUrl: null,
          roughnessMapName: null,
        },
      }),
      false
    );
    flashStatus(`Reset slot ${num}`);
  };

  const handleCopySlot = () => {
    const targetIdx = (activeSlotIdx + 1) % 24;
    const src = slots[activeSlotIdx];
    setSlots((prev) => {
      const next = [...prev];
      next[targetIdx] = {
        ...src,
        id: targetIdx,
        name: `${String(targetIdx + 1).padStart(2, '0')} - ${src.name.replace(/^\d+\s*-\s*/, '')} Copy`,
        config: { ...src.config, editorSlotId: targetIdx },
      };
      return next;
    });
    setActiveSlotIdx(targetIdx);
    flashStatus(`Copied to slot ${String(targetIdx + 1).padStart(2, '0')}`);
  };

  const handleSaveToLibrary = () => {
    try {
      const raw = localStorage.getItem(LIB_STORAGE_KEY);
      const lib: MaterialSlot[] = raw ? JSON.parse(raw) : [];
      lib.unshift({ ...activeSlot, config: { ...activeSlot.config } });
      localStorage.setItem(LIB_STORAGE_KEY, JSON.stringify(lib.slice(0, 32)));
      flashStatus(`Saved "${activeSlot.name}" to library`);
    } catch {
      flashStatus('Could not save to library');
    }
  };

  const handleShaderChange = (shader: ShaderModel) => {
    if (shader === 'Metal') {
      patchActiveConfig({ metalness: Math.max(activeSlot.config.metalness, 0.85), roughness: Math.min(activeSlot.config.roughness, 0.3) }, { shader });
    } else if (shader === 'Translucent') {
      patchActiveConfig({ transmission: Math.max(activeSlot.config.transmission, 0.65), opacity: Math.min(activeSlot.config.opacity, 0.85), ior: 1.48 }, { shader });
    } else if (shader === 'Phong') {
      patchActiveConfig({ clearcoat: Math.max(activeSlot.config.clearcoat, 0.55), roughness: Math.min(activeSlot.config.roughness, 0.35) }, { shader });
    } else if (shader === 'Anisotropic') {
      patchActiveConfig({ metalness: 0.75, clearcoat: 0.45, roughness: 0.28 }, { shader });
    } else {
      patchActiveConfig({ transmission: 0, opacity: 1 }, { shader });
    }
  };

  const readImageFile = (file: File | undefined, cb: (url: string, name: string) => void) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') cb(reader.result, file.name);
    };
    reader.readAsDataURL(file);
  };

  // Live Specular Highlight SVG Curve matching 3ds Max graph
  const specLevel = Math.round((activeSlot.config.clearcoat ?? 0) * 100);
  const glossiness = Math.round((1 - activeSlot.config.roughness) * 100);
  const soften = Number((activeSlot.soften ?? 0.1).toFixed(2));
  const selfIllumVal = Math.round((activeSlot.config.emissiveIntensity / 3) * 100);
  const opacityVal = Math.round(activeSlot.config.opacity * 100);
  const transparencyVal = Math.max(0, Math.min(95, 100 - opacityVal));

  const specCurvePath = useMemo(() => {
    const w = 104;
    const h = 58;
    const peakH = Math.max(4, Math.min(h - 6, (specLevel / 100) * (h - 8) + 6));
    const power = Math.max(1.2, (glossiness / 100) * 18 + 1.2 - soften * 0.9);
    const pts: string[] = [];
    const steps = 40;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const dist = Math.abs(t - 0.5) * 2;
      const yVal = Math.pow(Math.max(0, 1 - dist), power);
      const x = t * w;
      const y = h - 4 - yVal * peakH;
      pts.push(`${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`);
    }
    return pts.join(' ');
  }, [specLevel, glossiness, soften]);

  if (!open) return null;

  // Theme tokens matched to NuraDRAW Light/Dark themes
  const winBg = isDark
    ? 'bg-[#252932] border-[#4b5363] text-zinc-100'
    : 'bg-[#e6e9ef] border-[#a9b2c1] text-zinc-900';
  const titleBg = isDark
    ? 'bg-[#1c2028] border-[#3d4454] text-zinc-100'
    : 'bg-[#f4f6fa] border-[#c4cbd6] text-zinc-900';
  const menuBarBg = isDark
    ? 'bg-[#2a2f3a] border-[#3e4656] text-zinc-200'
    : 'bg-[#f0f2f5] border-[#c9d0dc] text-zinc-800';
  const toolbarBg = isDark
    ? 'bg-[#2c313d] border-[#3e4656]'
    : 'bg-[#dde1e8] border-[#c2c9d6]';
  const rolloutBg = isDark
    ? 'bg-[#2b303a] border-[#434b5c]'
    : 'bg-[#dfe3ea] border-[#bcc4d2]';
  const rolloutHeaderBg = isDark
    ? 'bg-[#343a47] hover:bg-[#3c4352] text-zinc-100'
    : 'bg-[#cfd5e0] hover:bg-[#c5ccd9] text-zinc-900';
  const inputBg = isDark
    ? 'bg-[#1b1f27] border-[#464f61] text-zinc-100'
    : 'bg-white border-[#a8b2c2] text-zinc-900';
  const btnIcon = (active = false) =>
    `w-[22px] h-[22px] rounded-2xs flex items-center justify-center transition cursor-pointer shrink-0 ${
      active
        ? 'bg-[#0078d7] text-white ring-1 ring-sky-300/70'
        : isDark
        ? 'text-zinc-200 hover:bg-[#3f4656]'
        : 'text-slate-700 hover:bg-[#cbd2de]'
    }`;
  const dropdownBg = isDark
    ? 'bg-[#222630] border-[#4d5669] text-zinc-100'
    : 'bg-white border-[#b5becd] text-zinc-900';

  const visibleSlotCount = gridMode === '6x4' ? 24 : gridMode === '3x2' ? 6 : 4;
  const pageStart =
    gridMode === '6x4' ? 0 : Math.floor(activeSlotIdx / visibleSlotCount) * visibleSlotCount;
  const visibleSlots = slots.slice(pageStart, pageStart + visibleSlotCount);
  const gridColsClass =
    gridMode === '6x4' ? 'grid-cols-6' : gridMode === '3x2' ? 'grid-cols-3' : 'grid-cols-2';
  const slotHeightClass =
    gridMode === '6x4' ? 'h-[42px]' : gridMode === '3x2' ? 'h-[84px]' : 'h-[88px]';
  const shapeSizeClass =
    gridMode === '6x4' ? 'w-[34px] h-[34px]' : gridMode === '3x2' ? 'w-[66px] h-[66px]' : 'w-[70px] h-[70px]';

  const renderSamplePreview = (slot: MaterialSlot) => {
    const cfg = slot.config;
    const base = cfg.color || '#9aa0a6';
    const [r, g, b] = hexToRgb(base);
    const bright = `rgb(${Math.min(255, r + 65)}, ${Math.min(255, g + 65)}, ${Math.min(255, b + 65)})`;
    const dark = `rgb(${Math.max(0, r - 85)}, ${Math.max(0, g - 85)}, ${Math.max(0, b - 85)})`;
    const specAlpha = Math.max(0.12, Math.min(0.95, 0.25 + (cfg.clearcoat ?? 0) * 0.65 + cfg.metalness * 0.4));
    const specStop = Math.round(Math.max(6, Math.min(48, cfg.roughness * 46)));
    const patternCss = buildPatternCss(cfg.pattern, base);
    const isOverbright =
      videoColorCheck &&
      (cfg.emissiveIntensity > 1.5 || (r > 240 && g > 240 && b > 240));

    const shapeRadius =
      sampleShape === 'sphere'
        ? '9999px'
        : sampleShape === 'cylinder'
        ? '14px / 6px'
        : '4px';

    const checkerBg = showCheckerBg
      ? `repeating-conic-gradient(${isDark ? '#404552' : '#d2d6dc'} 0% 25%, ${
          isDark ? '#272b34' : '#f4f6f8'
        } 0% 50%) 0 0 / 10px 10px`
      : isDark
      ? '#4b505a'
      : '#6e7278';

    const lightingOverlay =
      sampleShape === 'cube'
        ? `linear-gradient(140deg, rgba(255,255,255,${(specAlpha * 0.5).toFixed(2)}) 0%, rgba(255,255,255,0.06) 45%, rgba(0,0,0,0.48) 100%)`
        : `radial-gradient(circle at 30% 26%, rgba(255,255,255,${specAlpha.toFixed(2)}) 0%, rgba(255,255,255,0.08) ${specStop}%, rgba(0,0,0,0.52) 92%)`;

    const backRim = backlight
      ? `inset -3px -3px 8px rgba(255,244,210,0.55)`
      : `inset -2px -3px 6px rgba(0,0,0,0.35)`;

    const glowShadow =
      cfg.emissiveIntensity > 0.2
        ? `, 0 0 ${Math.round(cfg.emissiveIntensity * 5)}px ${cfg.emissive}`
        : '';

    return (
      <div
        className="w-full h-full flex items-center justify-center relative overflow-hidden"
        style={{ background: checkerBg }}
      >
        <div
          key={previewPulse}
          className={`${shapeSizeClass} relative overflow-hidden transition-transform`}
          style={{
            borderRadius: shapeRadius,
            opacity: Math.max(0.22, cfg.opacity * (1 - cfg.transmission * 0.45)),
            background: cfg.customTextureUrl
              ? `${lightingOverlay}, center / ${Math.round(100 / sampleTiling)}% repeat url("${cfg.customTextureUrl}")`
              : patternCss
              ? `${lightingOverlay}, ${patternCss}`
              : `radial-gradient(circle at 32% 28%, ${bright} 0%, ${base} 48%, ${dark} 100%)`,
            boxShadow: `${backRim}${glowShadow}`,
            outline: isOverbright ? '2px dashed #ef4444' : undefined,
          }}
        >
          {cfg.customTextureUrl && (
            <div
              className="absolute inset-0 pointer-events-none"
              style={{ background: lightingOverlay }}
            />
          )}
        </div>
      </div>
    );
  };

  const widthClass = wideMode ? 'w-[490px]' : 'w-[372px]';

  return (
    <div
      ref={rootRef}
      style={{
        left: pos.x,
        top: pos.y,
        fontFamily: 'Segoe UI, Tahoma, sans-serif',
      }}
      onPointerDown={(e) => e.stopPropagation()}
      onMouseDown={(e) => e.stopPropagation()}
      className={`fixed z-[990] ${widthClass} max-w-[96vw] max-h-[86vh] flex flex-col rounded-sm border shadow-2xl select-none text-[11px] ${winBg}`}
    >
      {/* Hidden Map File Inputs */}
      <input
        ref={albedoRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          readImageFile(f, (url, name) =>
            patchActiveConfig({ customTextureUrl: url, customTextureName: name, customTrayId: null })
          );
          e.target.value = '';
        }}
      />
      <input
        ref={normalRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          readImageFile(f, (url, name) =>
            patchActiveConfig({ normalMapUrl: url, normalMapName: name })
          );
          e.target.value = '';
        }}
      />
      <input
        ref={roughRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          readImageFile(f, (url, name) =>
            patchActiveConfig({ roughnessMapUrl: url, roughnessMapName: name })
          );
          e.target.value = '';
        }}
      />

      {/* 1. TITLE BAR (Draggable) */}
      <div
        onPointerDown={(e) => {
          if ((e.target as HTMLElement).closest('button')) return;
          dragRef.current = { ox: e.clientX, oy: e.clientY, sx: pos.x, sy: pos.y };
        }}
        className={`h-[26px] px-2 flex items-center justify-between border-b cursor-move shrink-0 ${titleBg}`}
      >
        <div className="flex items-center gap-1.5 min-w-0">
          <Sparkles className="w-3.5 h-3.5 text-sky-400 shrink-0" />
          <span className="font-semibold text-[11.5px] truncate">
            Material Editor - {activeSlot.name}
          </span>
        </div>
        <div className="flex items-center gap-0.5 shrink-0">
          <button
            type="button"
            onClick={() => setMinimized((m) => !m)}
            title={minimized ? 'Restore' : 'Minimize'}
            className={`w-6 h-5 flex items-center justify-center rounded-2xs cursor-pointer ${
              isDark ? 'hover:bg-white/10' : 'hover:bg-black/10'
            }`}
          >
            <Minus className="w-3 h-3" />
          </button>
          <button
            type="button"
            onClick={() => setWideMode((w) => !w)}
            title={wideMode ? 'Compact Width' : 'Expand Width'}
            className={`w-6 h-5 flex items-center justify-center rounded-2xs cursor-pointer ${
              isDark ? 'hover:bg-white/10' : 'hover:bg-black/10'
            }`}
          >
            {wideMode ? <Minimize2 className="w-3 h-3" /> : <Maximize2 className="w-3 h-3" />}
          </button>
          <button
            type="button"
            onClick={onClose}
            title="Close Material Editor"
            className="w-6 h-5 flex items-center justify-center rounded-2xs hover:bg-red-600 hover:text-white cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {!minimized && (
        <>
          {/* 2. MENU BAR */}
          <div className={`relative h-[22px] px-1 flex items-center gap-0.5 border-b shrink-0 ${menuBarBg}`}>
            {(['Modes', 'Material', 'Navigation', 'Options', 'Utilities'] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setOpenMenu((prev) => (prev === m ? null : m))}
                className={`px-2 h-[18px] rounded-2xs text-[10.5px] cursor-pointer ${
                  openMenu === m
                    ? 'bg-[#0078d7] text-white'
                    : isDark
                    ? 'hover:bg-white/10'
                    : 'hover:bg-black/10'
                }`}
              >
                {m}
              </button>
            ))}

            {/* Dropdown Menus */}
            {openMenu && (
              <div
                className={`absolute top-[22px] left-1 z-50 min-w-[185px] rounded-xs border shadow-xl p-1 text-[11px] ${dropdownBg}`}
              >
                {openMenu === 'Modes' && (
                  <>
                    {(
                      [
                        { id: '6x4', label: 'Compact 6 × 4 (24 Slots)' },
                        { id: '3x2', label: 'Medium 3 × 2 (6 Slots)' },
                        { id: '2x2', label: 'Large 2 × 2 (4 Slots)' },
                      ] as { id: GridMode; label: string }[]
                    ).map((g) => (
                      <button
                        key={g.id}
                        type="button"
                        onClick={() => {
                          setGridMode(g.id);
                          setOpenMenu(null);
                        }}
                        className="w-full px-2 py-1 rounded-2xs hover:bg-[#0078d7] hover:text-white flex items-center justify-between cursor-pointer text-left"
                      >
                        <span>{g.label}</span>
                        {gridMode === g.id && <Check className="w-3 h-3" />}
                      </button>
                    ))}
                  </>
                )}
                {openMenu === 'Material' && (
                  <>
                    <button type="button" onClick={() => { handlePickFromSelection(); setOpenMenu(null); }} className="w-full px-2 py-1 rounded-2xs hover:bg-[#0078d7] hover:text-white text-left cursor-pointer">Get from Selection</button>
                    <button type="button" onClick={() => { handleAssignToSelection(); setOpenMenu(null); }} className="w-full px-2 py-1 rounded-2xs hover:bg-[#0078d7] hover:text-white text-left cursor-pointer">Assign to Selection</button>
                    <button type="button" onClick={() => { handleCopySlot(); setOpenMenu(null); }} className="w-full px-2 py-1 rounded-2xs hover:bg-[#0078d7] hover:text-white text-left cursor-pointer">Make Copy in Next Slot</button>
                    <button type="button" onClick={() => { handleSaveToLibrary(); setOpenMenu(null); }} className="w-full px-2 py-1 rounded-2xs hover:bg-[#0078d7] hover:text-white text-left cursor-pointer">Save to Material Library</button>
                    <button type="button" onClick={() => { handleResetSlot(); setOpenMenu(null); }} className="w-full px-2 py-1 rounded-2xs hover:bg-red-600 hover:text-white text-left cursor-pointer">Reset Active Slot</button>
                  </>
                )}
                {openMenu === 'Navigation' && (
                  <>
                    <button type="button" onClick={() => { setActiveSlotIdx(0); setOpenMenu(null); }} className="w-full px-2 py-1 rounded-2xs hover:bg-[#0078d7] hover:text-white text-left cursor-pointer">First Slot (01)</button>
                    <button type="button" onClick={() => { setActiveSlotIdx((i) => (i + 23) % 24); setOpenMenu(null); }} className="w-full px-2 py-1 rounded-2xs hover:bg-[#0078d7] hover:text-white text-left cursor-pointer">Previous Slot</button>
                    <button type="button" onClick={() => { setActiveSlotIdx((i) => (i + 1) % 24); setOpenMenu(null); }} className="w-full px-2 py-1 rounded-2xs hover:bg-[#0078d7] hover:text-white text-left cursor-pointer">Next Slot</button>
                    <button type="button" onClick={() => { setActiveSlotIdx(23); setOpenMenu(null); }} className="w-full px-2 py-1 rounded-2xs hover:bg-[#0078d7] hover:text-white text-left cursor-pointer">Last Slot (24)</button>
                  </>
                )}
                {openMenu === 'Options' && (
                  <>
                    <button type="button" onClick={() => { setBacklight((v) => !v); setOpenMenu(null); }} className="w-full px-2 py-1 rounded-2xs hover:bg-[#0078d7] hover:text-white flex items-center justify-between cursor-pointer">
                      <span>Backlight</span>{backlight && <Check className="w-3 h-3" />}
                    </button>
                    <button type="button" onClick={() => { setShowCheckerBg((v) => !v); setOpenMenu(null); }} className="w-full px-2 py-1 rounded-2xs hover:bg-[#0078d7] hover:text-white flex items-center justify-between cursor-pointer">
                      <span>Checker Background</span>{showCheckerBg && <Check className="w-3 h-3" />}
                    </button>
                    <button type="button" onClick={() => { setSampleShape((s) => s === 'sphere' ? 'cube' : s === 'cube' ? 'cylinder' : 'sphere'); setOpenMenu(null); }} className="w-full px-2 py-1 rounded-2xs hover:bg-[#0078d7] hover:text-white flex items-center justify-between cursor-pointer">
                      <span>Sample Shape</span><span className="opacity-70 capitalize">{sampleShape}</span>
                    </button>
                    <button type="button" onClick={() => { setSlots(createDefaultSlots()); setActiveSlotIdx(0); setOpenMenu(null); flashStatus('Reset all 24 slots'); }} className="w-full px-2 py-1 rounded-2xs hover:bg-red-600 hover:text-white text-left cursor-pointer">Reset All 24 Slots</button>
                  </>
                )}
                {openMenu === 'Utilities' && (
                  <>
                    <button type="button" onClick={() => { setSlots((prev) => prev.map((s, i) => ({ ...activeSlot, id: i, name: `${String(i + 1).padStart(2, '0')} - ${activeSlot.name.replace(/^\d+\s*-\s*/, '')}`, config: { ...activeSlot.config } }))); setOpenMenu(null); flashStatus('Copied active to all slots'); }} className="w-full px-2 py-1 rounded-2xs hover:bg-[#0078d7] hover:text-white text-left cursor-pointer">Copy Active to All Slots</button>
                    <button type="button" onClick={() => { patchActiveConfig({ customTextureUrl: null, customTextureName: null, normalMapUrl: null, normalMapName: null, roughnessMapUrl: null, roughnessMapName: null }); setOpenMenu(null); flashStatus('Cleared maps'); }} className="w-full px-2 py-1 rounded-2xs hover:bg-[#0078d7] hover:text-white text-left cursor-pointer">Clear All Texture Maps</button>
                    {onOpen3DTrayDocker && (
                      <button type="button" onClick={() => { onOpen3DTrayDocker(); setOpenMenu(null); }} className="w-full px-2 py-1 rounded-2xs hover:bg-[#0078d7] hover:text-white text-left cursor-pointer">Open 3D Tray Docker</button>
                    )}
                  </>
                )}
              </div>
            )}
          </div>

          {/* 3. SCROLLABLE BODY */}
          <div className="flex-1 overflow-y-auto p-1.5 space-y-1.5">
            {/* Sample Slots Grid + Right Vertical Icon Toolbar */}
            <div className="flex gap-1">
              <div className="flex-1 flex flex-col gap-0.5">
                <div className={`grid ${gridColsClass} gap-[2px] p-[2px] border rounded-2xs ${isDark ? 'bg-[#12151b] border-[#3d4454]' : 'bg-[#1e2228] border-[#7b8494]'}`}>
                  {visibleSlots.map((slot) => {
                    const selected = slot.id === activeSlotIdx;
                    const isActiveInScene = slot.id === activeSceneSlotIdx;
                    return (
                      <button
                        key={slot.id}
                        type="button"
                        onClick={() => handleSelectSlot(slot.id)}
                        onDoubleClick={() => handleAssignToSelection(slot.id)}
                        title={`${slot.name} — Click to select, double-click to assign`}
                        className={`${slotHeightClass} relative overflow-hidden cursor-pointer transition-shadow ${
                          selected
                            ? 'ring-2 ring-inset ring-sky-400 shadow-[inset_0_0_0_3px_#ffffff] z-10'
                            : isActiveInScene
                            ? 'ring-2 ring-inset ring-emerald-400 z-[5]'
                            : 'hover:ring-1 hover:ring-inset hover:ring-sky-400/70'
                        }`}
                      >
                        {renderSamplePreview(slot)}

                        {/* 3ds Max-style 4 Corner Triangles (no text) for active scene material */}
                        {isActiveInScene && (
                          <>
                            <span
                              className="pointer-events-none absolute top-0 left-0 w-0 h-0 border-t-[8px] border-r-[8px] border-t-white border-r-transparent drop-shadow"
                              aria-hidden
                            />
                            <span
                              className="pointer-events-none absolute top-0 right-0 w-0 h-0 border-t-[8px] border-l-[8px] border-t-white border-l-transparent drop-shadow"
                              aria-hidden
                            />
                            <span
                              className="pointer-events-none absolute bottom-0 left-0 w-0 h-0 border-b-[8px] border-r-[8px] border-b-white border-r-transparent drop-shadow"
                              aria-hidden
                            />
                            <span
                              className="pointer-events-none absolute bottom-0 right-0 w-0 h-0 border-b-[8px] border-l-[8px] border-b-white border-l-transparent drop-shadow"
                              aria-hidden
                            />
                          </>
                        )}

                        {slot.config.customTextureUrl && (
                          <span className="pointer-events-none absolute top-0.5 right-0.5 w-1.5 h-1.5 rounded-full bg-amber-400 shadow" />
                        )}
                      </button>
                    );
                  })}
                </div>
                {gridMode !== '6x4' && (
                  <div className="flex items-center justify-between text-[10px] opacity-75 px-0.5">
                    <button type="button" onClick={() => setActiveSlotIdx((i) => (i - visibleSlotCount + 24) % 24)} className="hover:text-sky-400 cursor-pointer">◀ Prev</button>
                    <span>Slots {pageStart + 1}–{Math.min(24, pageStart + visibleSlotCount)} of 24</span>
                    <button type="button" onClick={() => setActiveSlotIdx((i) => (i + visibleSlotCount) % 24)} className="hover:text-sky-400 cursor-pointer">Next ▶</button>
                  </div>
                )}
              </div>

              {/* Right Vertical Toolbar (matching 3ds Max icon strip) */}
              <div className={`w-[26px] flex flex-col items-center justify-between py-0.5 border rounded-2xs shrink-0 ${toolbarBg}`}>
                <div className="flex flex-col items-center gap-0.5">
                  <button
                    type="button"
                    onClick={() => setActiveSlotIdx((i) => (i + 23) % 24)}
                    title="Previous Sample Slot"
                    className={btnIcon(false)}
                  >
                    <ArrowUp className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setSampleShape((s) => (s === 'sphere' ? 'cube' : s === 'cube' ? 'cylinder' : 'sphere'))}
                    title={`Sample Type: ${sampleShape} (click to cycle)`}
                    className={btnIcon(false)}
                  >
                    {sampleShape === 'sphere' ? <Circle className="w-3.5 h-3.5 text-sky-400" /> : sampleShape === 'cube' ? <Box className="w-3.5 h-3.5 text-sky-400" /> : <Cylinder className="w-3.5 h-3.5 text-sky-400" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => setBacklight((v) => !v)}
                    title="Backlight Toggle"
                    className={btnIcon(backlight)}
                  >
                    <Sun className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowCheckerBg((v) => !v)}
                    title="Background Checkerboard"
                    className={btnIcon(showCheckerBg)}
                  >
                    <Grid className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setSampleTiling((t) => (t === 3 ? 1 : t + 1))}
                    title={`Sample UV Tiling: ${sampleTiling}×${sampleTiling}`}
                    className={btnIcon(sampleTiling > 1)}
                  >
                    <span className="text-[9.5px] font-bold">{sampleTiling}×</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setVideoColorCheck((v) => !v)}
                    title="Video Color Check (Overbright Warning)"
                    className={btnIcon(videoColorCheck)}
                  >
                    <Eye className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => { setPreviewPulse((p) => p + 1); flashStatus('Preview refreshed'); }}
                    title="Make Preview"
                    className={btnIcon(false)}
                  >
                    <RefreshCw className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowNavigator((v) => !v)}
                    title="Material/Map Navigator"
                    className={btnIcon(showNavigator)}
                  >
                    <List className="w-3.5 h-3.5" />
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveSlotIdx((i) => (i + 1) % 24)}
                  title="Next Sample Slot"
                  className={btnIcon(false)}
                >
                  <ArrowDown className="w-3 h-3" />
                </button>
              </div>
            </div>

            {/* Optional Slot Navigator List */}
            {showNavigator && (
              <div className={`max-h-[96px] overflow-y-auto border rounded-2xs p-1 space-y-0.5 text-[10.5px] ${inputBg}`}>
                {slots.map((s) => {
                  const isActiveInScene = s.id === activeSceneSlotIdx;
                  return (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => handleSelectSlot(s.id)}
                      className={`w-full px-1.5 py-0.5 rounded-2xs flex items-center gap-1.5 text-left cursor-pointer ${
                        s.id === activeSlotIdx
                          ? 'bg-[#0078d7] text-white font-semibold'
                          : isActiveInScene
                          ? isDark
                            ? 'bg-emerald-500/15 ring-1 ring-inset ring-emerald-500/60'
                            : 'bg-emerald-50 ring-1 ring-inset ring-emerald-500/60'
                          : isDark
                          ? 'hover:bg-white/10'
                          : 'hover:bg-black/5'
                      }`}
                    >
                      <span
                        className="w-2.5 h-2.5 rounded-full border border-black/30 shrink-0"
                        style={{ background: s.config.color }}
                      />
                      <span className="truncate flex-1">{s.name}</span>
                      <span className="opacity-65 text-[9.5px] shrink-0">{s.shader}</span>
                    </button>
                  );
                })}
              </div>
            )}

            {/* 4. HORIZONTAL ACTION TOOLBAR */}
            <div className={`px-1 py-0.5 border rounded-2xs flex items-center justify-between gap-0.5 ${toolbarBg}`}>
              <div className="flex items-center gap-0.5">
                <button type="button" onClick={handlePickFromSelection} title="Get Material from Selected Object" className={btnIcon(false)}>
                  <Download className="w-3.5 h-3.5 text-sky-400" />
                </button>
                <button type="button" onClick={() => handleAssignToSelection()} disabled={!hasSelection} title="Assign Material to Selection" className={`${btnIcon(false)} disabled:opacity-35`}>
                  <Upload className="w-3.5 h-3.5 text-emerald-400" />
                </button>
                <button type="button" onClick={handleResetSlot} title="Reset Map/Mtl to Default Settings" className={btnIcon(false)}>
                  <Trash2 className="w-3.5 h-3.5 text-rose-400" />
                </button>
                <button type="button" onClick={handleCopySlot} title="Make Material Copy (Next Slot)" className={btnIcon(false)}>
                  <Copy className="w-3.5 h-3.5" />
                </button>
                <button type="button" onClick={() => { patchActiveConfig({ customTrayId: null }); flashStatus('Made material unique'); }} title="Make Unique" className={btnIcon(false)}>
                  <Unlink className="w-3.5 h-3.5" />
                </button>
                <button type="button" onClick={handleSaveToLibrary} title="Put to Material Library" className={btnIcon(false)}>
                  <Save className="w-3.5 h-3.5 text-amber-400" />
                </button>
                <button
                  type="button"
                  onClick={() => updateSlot(activeSlotIdx, (s) => ({ ...s, channel: (s.channel + 1) % 10 }), false)}
                  title="Material ID Effects Channel (0–9)"
                  className={`${btnIcon(false)} border ${isDark ? 'border-white/20' : 'border-black/20'} font-bold text-[10px]`}
                >
                  {activeSlot.channel}
                </button>
                <button
                  type="button"
                  onClick={() => setShowInViewport((v) => !v)}
                  title="Show Shaded Material in Viewport (Live Sync)"
                  className={btnIcon(showInViewport)}
                >
                  <Sparkles className="w-3.5 h-3.5" />
                </button>
                {onOpen3DTrayDocker && (
                  <button
                    type="button"
                    onClick={onOpen3DTrayDocker}
                    title="Open 3D Tray (Custom Materials)"
                    className={btnIcon(false)}
                  >
                    <FolderOpen className="w-3.5 h-3.5 text-amber-400" />
                  </button>
                )}
              </div>
              {onSetSelectionLevel && (
                <div className="flex items-center gap-0.5 text-[9.5px]">
                  <button
                    type="button"
                    onClick={() => onSetSelectionLevel('object')}
                    title="Apply to Whole Object"
                    className={`px-1.5 h-[19px] rounded-2xs cursor-pointer ${!isFaceMode ? 'bg-[#0078d7] text-white font-semibold' : isDark ? 'hover:bg-white/10' : 'hover:bg-black/10'}`}
                  >
                    Obj
                  </button>
                  <button
                    type="button"
                    onClick={() => onSetSelectionLevel('face')}
                    title="Apply to Single Face (Tab)"
                    className={`px-1.5 h-[19px] rounded-2xs cursor-pointer ${isFaceMode ? 'bg-sky-500 text-white font-semibold' : isDark ? 'hover:bg-white/10' : 'hover:bg-black/10'}`}
                  >
                    Face
                  </button>
                </div>
              )}
            </div>

            {/* Pick Eyedropper + Material Name + Material Type Button */}
            <div className="relative flex items-center gap-1">
              <button
                type="button"
                onClick={handlePickFromSelection}
                title="Pick Material from Selected Object"
                className={btnIcon(false)}
              >
                <Pipette className="w-3.5 h-3.5" />
              </button>
              <input
                type="text"
                value={activeSlot.name}
                onChange={(e) => updateSlot(activeSlotIdx, (s) => ({ ...s, name: e.target.value }), false)}
                className={`flex-1 h-[22px] px-1.5 rounded-2xs border text-[11px] outline-none min-w-0 ${inputBg}`}
              />
              <button
                type="button"
                onClick={() => setShowPresetMenu((v) => !v)}
                className={`h-[22px] px-2 rounded-2xs border text-[10.5px] font-medium whitespace-nowrap cursor-pointer ${
                  isDark ? 'bg-[#363c49] border-[#4e586d] hover:bg-[#414959]' : 'bg-[#d5dae3] border-[#adb6c5] hover:bg-[#c8cfd9]'
                }`}
                title="Change Material Type / Apply Preset"
              >
                Standard (PBR)
              </button>
              {showPresetMenu && (
                <div className={`absolute right-0 top-[24px] z-50 w-[195px] max-h-[240px] overflow-y-auto rounded-xs border shadow-xl p-1 ${dropdownBg}`}>
                  <div className="px-1.5 py-0.5 text-[9.5px] uppercase tracking-wider opacity-65 font-semibold">Apply PBR Preset</div>
                  {MATERIAL_PRESET_ORDER.map((pid) => {
                    const p = MATERIAL_PRESETS[pid];
                    return (
                      <button
                        key={pid}
                        type="button"
                        onClick={() => {
                          const nextCfg: Material3DConfig = {
                            ...DEFAULT_MATERIAL_CONFIG,
                            ...p.config,
                            presetId: pid,
                            editorSlotId: activeSlotIdx,
                            customTrayId: null,
                            customTextureUrl: null,
                            customTextureName: null,
                            normalMapUrl: null,
                            normalMapName: null,
                            roughnessMapUrl: null,
                            roughnessMapName: null,
                          };
                          updateSlot(
                            activeSlotIdx,
                            (s) => ({
                              ...s,
                              name: `${String(activeSlotIdx + 1).padStart(2, '0')} - ${p.label}`,
                              ambientColor: p.config.color,
                              config: nextCfg,
                            }),
                            false
                          );
                          if (hasSelection) {
                            prevSyncKeyRef.current = buildMaterialSyncKey(
                              selectedObjectName,
                              selectedFaceLabel,
                              nextCfg
                            );
                            onUpdateMaterialConfig(nextCfg);
                          } else {
                            onApplyMaterialPreset(pid);
                          }
                          setShowPresetMenu(false);
                          flashStatus(`Loaded ${p.label}`);
                        }}
                        className="w-full px-1.5 py-1 rounded-2xs hover:bg-[#0078d7] hover:text-white flex items-center gap-2 text-left cursor-pointer text-[11px]"
                      >
                        <span className="w-3 h-3 rounded-full border border-black/30 shrink-0" style={{ background: p.swatchCss }} />
                        <span className="truncate">{p.label}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {hasFaceSelection && onClearFaceSelection && (
              <div className="flex items-center justify-between px-1.5 py-0.5 rounded-2xs bg-sky-500/15 border border-sky-500/35 text-[10px]">
                <span className="truncate">Target: {selectedFaceLabel}</span>
                <button type="button" onClick={onClearFaceSelection} className="text-sky-400 hover:underline cursor-pointer shrink-0">Clear ×</button>
              </div>
            )}

            {/* 5. ROLLOUT: SHADER BASIC PARAMETERS */}
            <div className={`border rounded-2xs overflow-hidden ${rolloutBg}`}>
              <button
                type="button"
                onClick={() => setRollouts((r) => ({ ...r, shader: !r.shader }))}
                className={`w-full h-[21px] px-1.5 flex items-center gap-1 font-semibold text-[11px] cursor-pointer ${rolloutHeaderBg}`}
              >
                {rollouts.shader ? <ChevronDown className="w-3 h-3" /> : <ChevronRight className="w-3 h-3" />}
                <span>Shader Basic Parameters</span>
              </button>
              {rollouts.shader && (
                <div className="p-2 flex items-center justify-between gap-2">
                  <select
                    value={activeSlot.shader}
                    onChange={(e) => handleShaderChange(e.target.value as ShaderModel)}
                    className={`h-[22px] w-[124px] px-1.5 rounded-2xs border text-[11px] outline-none ${inputBg}`}
                  >
                    {(['Blinn', 'Phong', 'Metal', 'Anisotropic', 'Translucent'] as ShaderModel[]).map((sm) => (
                      <option key={sm} value={sm}>{sm}</option>
                    ))}
                  </select>
                  <div className="grid grid-cols-2 gap-x-3 gap-y-1 text-[10.5px]">
                    <label className="flex items-center gap-1 cursor-pointer">
                      <input type="checkbox" checked={wireOverlay} onChange={() => onToggleWireOverlay?.()} className="accent-[#0078d7]" />
                      <span>Wire</span>
                    </label>
                    <label className="flex items-center gap-1 cursor-pointer">
                      <input type="checkbox" checked={activeSlot.config.doubleSided} onChange={(e) => patchActiveConfig({ doubleSided: e.target.checked })} className="accent-[#0078d7]" />
                      <span>2-Sided</span>
                    </label>
                    <label className="flex items-center gap-1 cursor-pointer">
                      <input type="checkbox" checked={activeSlot.faceMap} onChange={(e) => patchActiveConfig(e.target.checked ? { uvRepeatX: 1, uvRepeatY: 1, patternScale: 1 } : {}, { faceMap: e.target.checked })} className="accent-[#0078d7]" />
                      <span>Face Map</span>
                    </label>
                    <label className="flex items-center gap-1 cursor-pointer">
                      <input type="checkbox" checked={activeSlot.config.flatShading} onChange={(e) => patchActiveConfig({ flatShading: e.target.checked })} className="accent-[#0078d7]" />
                      <span>Faceted</span>
                    </label>
                  </div>
                </div>
              )}
            </div>

            {/* 6. ROLLOUT: BLINN / SHADER BASIC PARAMETERS */}
            <div className={`border rounded-2xs overflow-hidden ${rolloutBg}`}>
              <button
                type="button"
                onClick={() => setRollouts((r) => ({ ...r, basic: !r.basic }))}
                className={`w-full h-[21px] px-1.5 flex items-center gap-1 font-semibold text-[11px] cursor-pointer ${rolloutHeaderBg}`}
              >
                {rollouts.basic ? <ChevronDown className="w-3 h-3" /> : <ChevronRight className="w-3 h-3" />}
                <span>{activeSlot.shader} Basic Parameters</span>
              </button>
              {rollouts.basic && (
                <div className="p-2 space-y-2">
                  {/* Colors + Self-Illum & Opacity */}
                  <div className="grid grid-cols-[1fr_132px] gap-2">
                    <div className="space-y-1">
                      {/* Ambient */}
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setLockAmbDiff((v) => !v)}
                          title={lockAmbDiff ? 'Unlock Ambient/Diffuse' : 'Lock Ambient to Diffuse'}
                          className={`w-4 h-4 flex items-center justify-center rounded-2xs cursor-pointer ${lockAmbDiff ? 'text-sky-400' : 'opacity-50'}`}
                        >
                          {lockAmbDiff ? <Lock className="w-3 h-3" /> : <Unlock className="w-3 h-3" />}
                        </button>
                        <span className="w-[50px] text-right text-[10.5px] opacity-85">Ambient:</span>
                        <input
                          type="color"
                          value={lockAmbDiff ? activeSlot.config.color : activeSlot.ambientColor}
                          onChange={(e) => {
                            if (lockAmbDiff) patchActiveConfig({ color: e.target.value });
                            else updateSlot(activeSlotIdx, (s) => ({ ...s, ambientColor: e.target.value }), false);
                          }}
                          className={`flex-1 h-[20px] rounded-2xs border cursor-pointer p-0 ${inputBg}`}
                        />
                      </div>
                      {/* Diffuse */}
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setLockDiffSpec((v) => !v)}
                          title={lockDiffSpec ? 'Unlock Diffuse/Specular' : 'Lock Diffuse to Specular'}
                          className={`w-4 h-4 flex items-center justify-center rounded-2xs cursor-pointer ${lockDiffSpec ? 'text-sky-400' : 'opacity-50'}`}
                        >
                          {lockDiffSpec ? <Lock className="w-3 h-3" /> : <Unlock className="w-3 h-3" />}
                        </button>
                        <span className="w-[50px] text-right text-[10.5px] opacity-85">Diffuse:</span>
                        <button
                          type="button"
                          onClick={() => setDiffusePickerOpen((v) => !v)}
                          title={`Diffuse Color ${activeDiffuseHex.toUpperCase()} — Click for RGB / CMYK / Hex picker`}
                          className={`flex-1 h-[20px] rounded-2xs border cursor-pointer relative overflow-hidden flex items-center justify-center transition ${
                            diffusePickerOpen
                              ? 'border-[#0078d7] ring-1 ring-sky-400'
                              : isDark
                              ? 'border-[#464f61] hover:border-sky-400'
                              : 'border-[#a8b2c2] hover:border-sky-500'
                          }`}
                          style={{ backgroundColor: activeDiffuseHex }}
                        >
                          <span
                            className="text-[8.5px] font-mono font-semibold px-1 rounded-2xs leading-none"
                            style={{
                              color:
                                activeDiffuseRgb[0] * 0.299 +
                                  activeDiffuseRgb[1] * 0.587 +
                                  activeDiffuseRgb[2] * 0.114 >
                                145
                                  ? '#111827'
                                  : '#f9fafb',
                            }}
                          >
                            {activeDiffuseHex.toUpperCase()}
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => albedoRef.current?.click()}
                          onContextMenu={(e) => {
                            if (activeSlot.config.customTextureUrl) {
                              e.preventDefault();
                              patchActiveConfig({
                                customTextureUrl: null,
                                customTextureName: null,
                                customTrayId: null,
                              });
                              flashStatus('Removed diffuse image');
                            }
                          }}
                          title={
                            activeSlot.config.customTextureUrl
                              ? `Image: ${activeSlot.config.customTextureName || 'Texture'} — Click to replace, right-click to remove`
                              : 'Upload Diffuse Image from Local Drive'
                          }
                          className={`w-[20px] h-[20px] rounded-2xs border flex items-center justify-center overflow-hidden cursor-pointer shrink-0 transition ${
                            activeSlot.config.customTextureUrl
                              ? 'border-[#0078d7] ring-1 ring-sky-400/60 bg-white'
                              : `${inputBg} hover:border-sky-400`
                          }`}
                        >
                          {activeSlot.config.customTextureUrl ? (
                            <img
                              src={activeSlot.config.customTextureUrl}
                              alt={activeSlot.config.customTextureName || 'Diffuse map'}
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <ImageIcon className="w-3 h-3 opacity-70" />
                          )}
                        </button>
                        {activeSlot.config.customTextureUrl && (
                          <button
                            type="button"
                            onClick={() => {
                              patchActiveConfig({
                                customTextureUrl: null,
                                customTextureName: null,
                                customTrayId: null,
                              });
                              flashStatus('Removed diffuse image');
                            }}
                            title="Remove Diffuse Image"
                            className="w-[14px] h-[18px] rounded-2xs flex items-center justify-center text-rose-400 hover:bg-rose-500/15 cursor-pointer shrink-0"
                          >
                            <X className="w-2.5 h-2.5" />
                          </button>
                        )}
                      </div>
                      {/* Specular */}
                      <div className="flex items-center gap-1">
                        <span className="w-4 h-4" />
                        <span className="w-[50px] text-right text-[10.5px] opacity-85">Specular:</span>
                        <input
                          type="color"
                          value={activeSlot.specularColor}
                          onChange={(e) =>
                            patchActiveConfig(
                              activeSlot.selfIllumUseColor ? { emissive: e.target.value } : {},
                              { specularColor: e.target.value }
                            )
                          }
                          className={`flex-1 h-[20px] rounded-2xs border cursor-pointer p-0 ${inputBg}`}
                        />
                        <button
                          type="button"
                          onClick={() => setRollouts((r) => ({ ...r, maps: true }))}
                          title="Assign Roughness / Specular Map"
                          className={`w-[18px] h-[18px] rounded-2xs border text-[9px] font-bold cursor-pointer ${
                            activeSlot.config.roughnessMapUrl ? 'bg-[#0078d7] border-[#0078d7] text-white' : inputBg
                          }`}
                        >
                          {activeSlot.config.roughnessMapUrl ? 'M' : ''}
                        </button>
                      </div>
                    </div>

                    {/* Self-Illumination & Opacity */}
                    <div className="space-y-1.5 pl-1.5 border-l border-current/15">
                      <div className="text-[10px] font-semibold opacity-80">Self-Illumination</div>
                      <div className="flex items-center gap-1">
                        <label className="flex items-center gap-1 cursor-pointer text-[10px]">
                          <input
                            type="checkbox"
                            checked={activeSlot.selfIllumUseColor}
                            onChange={(e) => updateSlot(activeSlotIdx, (s) => ({ ...s, selfIllumUseColor: e.target.checked }), false)}
                            className="accent-[#0078d7]"
                          />
                          <span>Color</span>
                        </label>
                        {activeSlot.selfIllumUseColor ? (
                          <input
                            type="color"
                            value={activeSlot.config.emissive}
                            onChange={(e) =>
                              patchActiveConfig({
                                emissive: e.target.value,
                                emissiveIntensity: Math.max(activeSlot.config.emissiveIntensity, 0.8),
                              })
                            }
                            className={`flex-1 h-[20px] rounded-2xs border cursor-pointer ${inputBg}`}
                          />
                        ) : (
                          <input
                            type="number"
                            min={0}
                            max={100}
                            step={5}
                            value={selfIllumVal}
                            onChange={(e) => {
                              const v = Math.max(0, Math.min(100, Number(e.target.value) || 0));
                              patchActiveConfig({
                                emissive: v > 0 && activeSlot.config.emissive === '#000000' ? activeSlot.config.color : activeSlot.config.emissive,
                                emissiveIntensity: Number(((v / 100) * 3).toFixed(2)),
                              });
                            }}
                            className={`w-[48px] h-[20px] px-1 rounded-2xs border text-[10.5px] outline-none ${inputBg}`}
                          />
                        )}
                      </div>

                      <div className="flex items-center justify-between gap-1 pt-0.5">
                        <span className="text-[10px] opacity-85">Opacity:</span>
                        <input
                          type="number"
                          min={5}
                          max={100}
                          step={5}
                          value={opacityVal}
                          onChange={(e) => {
                            const raw = Number(e.target.value);
                            const v = Number.isFinite(raw) ? Math.max(5, Math.min(100, raw)) : 100;
                            patchActiveConfig({ opacity: Number((v / 100).toFixed(2)) });
                          }}
                          className={`w-[46px] h-[19px] px-1 rounded-2xs border text-[10px] outline-none text-right tabular-nums ${inputBg}`}
                        />
                      </div>

                      <div className="space-y-0.5">
                        <div className="flex items-center justify-between gap-1">
                          <span className="text-[10px] opacity-85">Transparency:</span>
                          <div className="flex items-center">
                            <input
                              type="number"
                              min={0}
                              max={95}
                              step={5}
                              value={transparencyVal}
                              onChange={(e) => {
                                const raw = Number(e.target.value);
                                const t = Number.isFinite(raw) ? Math.max(0, Math.min(95, raw)) : 0;
                                patchActiveConfig({ opacity: Number(((100 - t) / 100).toFixed(2)) });
                              }}
                              className={`w-[38px] h-[19px] px-1 rounded-2xs border text-[10px] outline-none text-right tabular-nums ${inputBg}`}
                            />
                            <span className="text-[9px] opacity-65 ml-0.5">%</span>
                          </div>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={95}
                          step={1}
                          value={transparencyVal}
                          onChange={(e) => {
                            const t = Math.max(0, Math.min(95, Number(e.target.value)));
                            patchActiveConfig({ opacity: Number(((100 - t) / 100).toFixed(2)) });
                          }}
                          title={`Transparency: ${transparencyVal}%`}
                          className="w-full h-1.5 accent-[#0078d7] cursor-pointer block"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Custom Diffuse Color Selector (RGB / CMYK / Hex Code / Spectrum) */}
                  {diffusePickerOpen && (
                    <div
                      className={`p-2 rounded-2xs border space-y-2 ${
                        isDark ? 'bg-[#20242d] border-[#454f63]' : 'bg-[#eceff4] border-[#aeb8c8]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1.5">
                        <div className="flex items-center gap-1 min-w-0">
                          <span
                            className="w-5 h-5 rounded-2xs border border-black/30 shrink-0"
                            style={{ backgroundColor: activeDiffuseHex }}
                          />
                          <div className="flex rounded-2xs overflow-hidden border border-current/20 text-[9.5px] font-semibold">
                            <button
                              type="button"
                              onClick={() => setDiffuseColorTab('rgb')}
                              className={`px-2 h-[19px] cursor-pointer transition ${
                                diffuseColorTab === 'rgb'
                                  ? 'bg-[#0078d7] text-white'
                                  : isDark
                                  ? 'bg-[#2a303c] text-zinc-200 hover:bg-[#353d4d]'
                                  : 'bg-white text-zinc-700 hover:bg-slate-100'
                              }`}
                            >
                              RGB
                            </button>
                            <button
                              type="button"
                              onClick={() => setDiffuseColorTab('cmyk')}
                              className={`px-2 h-[19px] cursor-pointer transition ${
                                diffuseColorTab === 'cmyk'
                                  ? 'bg-[#0078d7] text-white'
                                  : isDark
                                  ? 'bg-[#2a303c] text-zinc-200 hover:bg-[#353d4d]'
                                  : 'bg-white text-zinc-700 hover:bg-slate-100'
                              }`}
                            >
                              CMYK
                            </button>
                          </div>
                        </div>

                        <div className="flex items-center gap-1 shrink-0">
                          <input
                            type="color"
                            value={activeDiffuseHex}
                            onChange={(e) => applyDiffuseColorHex(e.target.value)}
                            title="Open Visual Color Wheel"
                            className={`w-[22px] h-[20px] rounded-2xs border cursor-pointer p-0 ${inputBg}`}
                          />
                          <button
                            type="button"
                            onClick={() => setDiffusePickerOpen(false)}
                            title="Close Diffuse Color Selector"
                            className={`w-[20px] h-[20px] rounded-2xs flex items-center justify-center cursor-pointer ${
                              isDark ? 'hover:bg-white/10' : 'hover:bg-black/10'
                            }`}
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </div>
                      </div>

                      {/* Color Code (Hex) Row */}
                      <div className="flex items-center gap-1.5">
                        <span className="w-[40px] text-[10px] font-semibold opacity-80">Code:</span>
                        <input
                          type="text"
                          value={hexDraft}
                          maxLength={7}
                          placeholder="#RRGGBB"
                          onChange={(e) => {
                            const val = e.target.value;
                            setHexDraft(val);
                            const normalized = normalizeHexColor(val);
                            if (normalized) {
                              applyDiffuseColorHex(normalized);
                            }
                          }}
                          onBlur={() => {
                            const normalized = normalizeHexColor(hexDraft);
                            if (normalized) applyDiffuseColorHex(normalized);
                            else setHexDraft(activeDiffuseHex.toUpperCase());
                          }}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              const normalized = normalizeHexColor(hexDraft);
                              if (normalized) applyDiffuseColorHex(normalized);
                              else setHexDraft(activeDiffuseHex.toUpperCase());
                            }
                          }}
                          className={`flex-1 h-[21px] px-1.5 rounded-2xs border font-mono text-[10.5px] uppercase outline-none ${inputBg}`}
                        />
                        <button
                          type="button"
                          onClick={() => {
                            navigator.clipboard?.writeText(activeDiffuseHex.toUpperCase());
                            flashStatus(`Copied ${activeDiffuseHex.toUpperCase()}`);
                          }}
                          title="Copy Color Code"
                          className={`h-[21px] px-1.5 rounded-2xs border flex items-center gap-1 text-[9.5px] cursor-pointer ${inputBg} hover:border-sky-400`}
                        >
                          <Copy className="w-2.5 h-2.5" />
                          <span>Copy</span>
                        </button>
                      </div>

                      {/* RGB Sliders & Inputs */}
                      {diffuseColorTab === 'rgb' ? (
                        <div className="space-y-1">
                          {(
                            [
                              { label: 'R', idx: 0, accent: '#ef4444' },
                              { label: 'G', idx: 1, accent: '#22c55e' },
                              { label: 'B', idx: 2, accent: '#3b82f6' },
                            ] as const
                          ).map((ch) => {
                            const val = activeDiffuseRgb[ch.idx];
                            const setChannel = (nextVal: number) => {
                              const clamped = Math.max(0, Math.min(255, Math.round(nextVal) || 0));
                              const rgb: [number, number, number] = [...activeDiffuseRgb];
                              rgb[ch.idx] = clamped;
                              applyDiffuseColorHex(rgbToHex(rgb[0], rgb[1], rgb[2]));
                            };
                            return (
                              <div key={ch.label} className="flex items-center gap-1.5">
                                <span className="w-4 text-[10px] font-bold" style={{ color: ch.accent }}>
                                  {ch.label}
                                </span>
                                <input
                                  type="range"
                                  min={0}
                                  max={255}
                                  value={val}
                                  onChange={(e) => setChannel(Number(e.target.value))}
                                  className="flex-1 h-1.5 cursor-pointer"
                                  style={{ accentColor: ch.accent }}
                                />
                                <input
                                  type="number"
                                  min={0}
                                  max={255}
                                  value={val}
                                  onChange={(e) => setChannel(Number(e.target.value))}
                                  className={`w-[42px] h-[19px] px-1 rounded-2xs border text-[10px] text-right tabular-nums outline-none ${inputBg}`}
                                />
                              </div>
                            );
                          })}
                          <div className="text-[9.5px] opacity-65 font-mono pt-0.5 flex justify-between">
                            <span>rgb({activeDiffuseRgb[0]}, {activeDiffuseRgb[1]}, {activeDiffuseRgb[2]})</span>
                            <span>
                              cmyk({cmykDraft[0]}%, {cmykDraft[1]}%, {cmykDraft[2]}%, {cmykDraft[3]}%)
                            </span>
                          </div>
                        </div>
                      ) : (
                        /* CMYK Sliders & Inputs */
                        <div className="space-y-1">
                          {(
                            [
                              { label: 'C', idx: 0, accent: '#06b6d4' },
                              { label: 'M', idx: 1, accent: '#ec4899' },
                              { label: 'Y', idx: 2, accent: '#eab308' },
                              { label: 'K', idx: 3, accent: isDark ? '#94a3b8' : '#334155' },
                            ] as const
                          ).map((ch) => {
                            const val = cmykDraft[ch.idx];
                            const setChannel = (nextVal: number) => {
                              const clamped = Math.max(0, Math.min(100, Math.round(nextVal) || 0));
                              const nextCmyk: [number, number, number, number] = [...cmykDraft];
                              nextCmyk[ch.idx] = clamped;
                              const [r, g, b] = cmykToRgb(nextCmyk[0], nextCmyk[1], nextCmyk[2], nextCmyk[3]);
                              applyDiffuseColorHex(rgbToHex(r, g, b), nextCmyk);
                            };
                            return (
                              <div key={ch.label} className="flex items-center gap-1.5">
                                <span className="w-4 text-[10px] font-bold" style={{ color: ch.accent }}>
                                  {ch.label}
                                </span>
                                <input
                                  type="range"
                                  min={0}
                                  max={100}
                                  value={val}
                                  onChange={(e) => setChannel(Number(e.target.value))}
                                  className="flex-1 h-1.5 cursor-pointer"
                                  style={{ accentColor: ch.accent }}
                                />
                                <div className="flex items-center">
                                  <input
                                    type="number"
                                    min={0}
                                    max={100}
                                    value={val}
                                    onChange={(e) => setChannel(Number(e.target.value))}
                                    className={`w-[38px] h-[19px] px-1 rounded-2xs border text-[10px] text-right tabular-nums outline-none ${inputBg}`}
                                  />
                                  <span className="text-[9px] opacity-65 ml-0.5">%</span>
                                </div>
                              </div>
                            );
                          })}
                          <div className="text-[9.5px] opacity-65 font-mono pt-0.5 flex justify-between">
                            <span>
                              cmyk({cmykDraft[0]}%, {cmykDraft[1]}%, {cmykDraft[2]}%, {cmykDraft[3]}%)
                            </span>
                            <span>rgb({activeDiffuseRgb[0]}, {activeDiffuseRgb[1]}, {activeDiffuseRgb[2]})</span>
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Specular Highlights + Live Curve Box */}
                  <div className="pt-1.5 border-t border-current/15">
                    <div className="text-[10px] font-semibold opacity-80 mb-1">Specular Highlights</div>
                    <div className="flex items-center gap-2">
                      <div className="flex-1 space-y-1">
                        <div className="flex items-center gap-1">
                          <span className="w-[82px] text-right text-[10.5px] opacity-85">Specular Level:</span>
                          <input
                            type="number"
                            min={0}
                            max={100}
                            step={5}
                            value={specLevel}
                            onChange={(e) => {
                              const v = Math.max(0, Math.min(100, Number(e.target.value) || 0));
                              patchActiveConfig({ clearcoat: Number((v / 100).toFixed(2)) });
                            }}
                            className={`w-[50px] h-[20px] px-1 rounded-2xs border text-[10.5px] outline-none ${inputBg}`}
                          />
                          <input
                            type="range"
                            min={0}
                            max={100}
                            value={specLevel}
                            onChange={(e) => patchActiveConfig({ clearcoat: Number((Number(e.target.value) / 100).toFixed(2)) })}
                            className="flex-1 min-w-[44px] accent-[#0078d7]"
                          />
                        </div>
                        <div className="flex items-center gap-1">
                          <span className="w-[82px] text-right text-[10.5px] opacity-85">Glossiness:</span>
                          <input
                            type="number"
                            min={0}
                            max={100}
                            step={5}
                            value={glossiness}
                            onChange={(e) => {
                              const v = Math.max(0, Math.min(98, Number(e.target.value) || 0));
                              patchActiveConfig({ roughness: Number(Math.max(0.02, 1 - v / 100).toFixed(2)) });
                            }}
                            className={`w-[50px] h-[20px] px-1 rounded-2xs border text-[10.5px] outline-none ${inputBg}`}
                          />
                          <input
                            type="range"
                            min={0}
                            max={98}
                            value={glossiness}
                            onChange={(e) => patchActiveConfig({ roughness: Number(Math.max(0.02, 1 - Number(e.target.value) / 100).toFixed(2)) })}
                            className="flex-1 min-w-[44px] accent-[#0078d7]"
                          />
                        </div>
                        <div className="flex items-center gap-1">
                          <span className="w-[82px] text-right text-[10.5px] opacity-85">Soften:</span>
                          <input
                            type="number"
                            min={0}
                            max={1}
                            step={0.05}
                            value={soften}
                            onChange={(e) => {
                              const v = Math.max(0, Math.min(1, Number(e.target.value) || 0));
                              patchActiveConfig({ clearcoatRoughness: v }, { soften: v });
                            }}
                            className={`w-[50px] h-[20px] px-1 rounded-2xs border text-[10.5px] outline-none ${inputBg}`}
                          />
                          <input
                            type="range"
                            min={0}
                            max={1}
                            step={0.05}
                            value={soften}
                            onChange={(e) => {
                              const v = Number(e.target.value);
                              patchActiveConfig({ clearcoatRoughness: v }, { soften: v });
                            }}
                            className="flex-1 min-w-[44px] accent-[#0078d7]"
                          />
                        </div>
                      </div>

                      {/* Live Specular Highlight Curve Box */}
                      <div
                        className={`w-[106px] h-[60px] rounded-2xs border shrink-0 overflow-hidden ${
                          isDark ? 'bg-[#1a1e26] border-[#454d5f]' : 'bg-[#686d75] border-[#3d4147]'
                        }`}
                        title="Live Specular Highlight Curve"
                      >
                        <svg viewBox="0 0 104 58" className="w-full h-full">
                          <line x1="0" y1="54" x2="104" y2="54" stroke="rgba(255,255,255,0.22)" strokeWidth="1" />
                          <path
                            d={`${specCurvePath} L104,54 L0,54 Z`}
                            fill="rgba(56,189,248,0.18)"
                          />
                          <path
                            d={specCurvePath}
                            fill="none"
                            stroke="#ffffff"
                            strokeWidth="1.6"
                          />
                        </svg>
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* 7. ROLLOUT: EXTENDED PARAMETERS */}
            <div className={`border rounded-2xs overflow-hidden ${rolloutBg}`}>
              <button
                type="button"
                onClick={() => setRollouts((r) => ({ ...r, extended: !r.extended }))}
                className={`w-full h-[21px] px-1.5 flex items-center gap-1 font-semibold text-[11px] cursor-pointer ${rolloutHeaderBg}`}
              >
                {rollouts.extended ? <ChevronDown className="w-3 h-3" /> : <ChevronRight className="w-3 h-3" />}
                <span>Extended Parameters</span>
              </button>
              {rollouts.extended && (
                <div className="p-2 space-y-1.5 text-[10.5px]">
                  <label className="flex items-center gap-2">
                    <span className="w-[74px] opacity-85">Metalness</span>
                    <input type="range" min={0} max={1} step={0.02} value={activeSlot.config.metalness} onChange={(e) => patchActiveConfig({ metalness: Number(e.target.value) })} className="flex-1 accent-[#0078d7]" />
                    <span className="w-8 text-right tabular-nums">{activeSlot.config.metalness.toFixed(2)}</span>
                  </label>
                  <label className="flex items-center gap-2">
                    <span className="w-[74px] opacity-85">Transmission</span>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.05}
                      value={activeSlot.config.transmission}
                      onChange={(e) => {
                        const t = Number(e.target.value);
                        patchActiveConfig({
                          transmission: t,
                          opacity: t > 0.1 ? Math.min(activeSlot.config.opacity, 0.85) : activeSlot.config.opacity,
                        });
                      }}
                      className="flex-1 accent-[#0078d7]"
                    />
                    <span className="w-8 text-right tabular-nums">{activeSlot.config.transmission.toFixed(2)}</span>
                  </label>
                  <label className="flex items-center gap-2">
                    <span className="w-[74px] opacity-85">Index of Ref.</span>
                    <input
                      type="number"
                      min={1}
                      max={2.5}
                      step={0.05}
                      value={activeSlot.config.ior}
                      onChange={(e) => patchActiveConfig({ ior: Math.max(1, Math.min(2.5, Number(e.target.value) || 1.45)) })}
                      className={`w-[58px] h-[20px] px-1 rounded-2xs border outline-none ${inputBg}`}
                    />
                  </label>
                </div>
              )}
            </div>

            {/* 8. ROLLOUT: SUPERSAMPLING */}
            <div className={`border rounded-2xs overflow-hidden ${rolloutBg}`}>
              <button
                type="button"
                onClick={() => setRollouts((r) => ({ ...r, supersampling: !r.supersampling }))}
                className={`w-full h-[21px] px-1.5 flex items-center gap-1 font-semibold text-[11px] cursor-pointer ${rolloutHeaderBg}`}
              >
                {rollouts.supersampling ? <ChevronDown className="w-3 h-3" /> : <ChevronRight className="w-3 h-3" />}
                <span>SuperSampling</span>
              </button>
              {rollouts.supersampling && (
                <div className="p-2 space-y-1.5 text-[10.5px]">
                  <div className="flex items-center justify-between gap-2">
                    <label className="flex items-center gap-1 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={activeSlot.supersampleEnabled}
                        onChange={(e) => updateSlot(activeSlotIdx, (s) => ({ ...s, supersampleEnabled: e.target.checked }), false)}
                        className="accent-[#0078d7]"
                      />
                      <span>Enable Local Sampler</span>
                    </label>
                    <select
                      value={activeSlot.sampler}
                      onChange={(e) => updateSlot(activeSlotIdx, (s) => ({ ...s, sampler: e.target.value as SamplerMode }), false)}
                      className={`h-[20px] px-1 rounded-2xs border outline-none ${inputBg}`}
                    >
                      <option value="Adaptive Halton">Adaptive Halton</option>
                      <option value="Adaptive Uniform">Adaptive Uniform</option>
                      <option value="Hammersley">Hammersley</option>
                      <option value="Max 2.5 Star">Max 2.5 Star</option>
                    </select>
                  </div>
                  <div className="flex items-center gap-2 pt-1 border-t border-current/15">
                    <span className="w-[54px] opacity-85">Pattern</span>
                    <select
                      value={activeSlot.config.pattern}
                      onChange={(e) => patchActiveConfig({ pattern: e.target.value as TexturePatternId })}
                      className={`flex-1 h-[20px] px-1 rounded-2xs border outline-none ${inputBg}`}
                    >
                      {PATTERN_OPTIONS.map((p) => (
                        <option key={p.id} value={p.id}>{p.label}</option>
                      ))}
                    </select>
                    <span className="opacity-75">Scale</span>
                    <input
                      type="number"
                      min={0.2}
                      max={8}
                      step={0.2}
                      value={activeSlot.config.patternScale}
                      onChange={(e) => patchActiveConfig({ patternScale: Math.max(0.2, Math.min(8, Number(e.target.value) || 1)) })}
                      className={`w-[46px] h-[20px] px-1 rounded-2xs border outline-none ${inputBg}`}
                    />
                  </div>
                </div>
              )}
            </div>

            {/* 9. ROLLOUT: MAPS & 3D TRAY */}
            <div className={`border rounded-2xs overflow-hidden ${rolloutBg}`}>
              <button
                type="button"
                onClick={() => setRollouts((r) => ({ ...r, maps: !r.maps }))}
                className={`w-full h-[21px] px-1.5 flex items-center gap-1 font-semibold text-[11px] cursor-pointer ${rolloutHeaderBg}`}
              >
                {rollouts.maps ? <ChevronDown className="w-3 h-3" /> : <ChevronRight className="w-3 h-3" />}
                <span>Maps</span>
                {(activeSlot.config.customTextureUrl || activeSlot.config.normalMapUrl || activeSlot.config.roughnessMapUrl) && (
                  <span className="ml-auto text-[9.5px] text-sky-400 font-normal">Active</span>
                )}
              </button>
              {rollouts.maps && (
                <div className="p-2 space-y-2 text-[10.5px]">
                  {[
                    {
                      label: 'Diffuse Color',
                      url: activeSlot.config.customTextureUrl,
                      name: activeSlot.config.customTextureName,
                      onPick: () => albedoRef.current?.click(),
                      onClear: () => patchActiveConfig({ customTextureUrl: null, customTextureName: null, customTrayId: null }),
                    },
                    {
                      label: 'Normal / Bump',
                      url: activeSlot.config.normalMapUrl,
                      name: activeSlot.config.normalMapName,
                      onPick: () => normalRef.current?.click(),
                      onClear: () => patchActiveConfig({ normalMapUrl: null, normalMapName: null }),
                    },
                    {
                      label: 'Roughness',
                      url: activeSlot.config.roughnessMapUrl,
                      name: activeSlot.config.roughnessMapName,
                      onPick: () => roughRef.current?.click(),
                      onClear: () => patchActiveConfig({ roughnessMapUrl: null, roughnessMapName: null }),
                    },
                  ].map((m) => (
                    <div key={m.label} className="flex items-center gap-1.5">
                      <span className="w-[74px] opacity-85 shrink-0">{m.label}:</span>
                      <button
                        type="button"
                        onClick={m.onPick}
                        className={`flex-1 h-[22px] px-1.5 rounded-2xs border flex items-center gap-1.5 truncate cursor-pointer ${inputBg}`}
                      >
                        <ImageIcon className="w-3 h-3 text-sky-400 shrink-0" />
                        <span className="truncate">{m.name || 'None (Click to load)'}</span>
                      </button>
                      {m.url && (
                        <button type="button" onClick={m.onClear} title="Clear Map" className="text-rose-400 hover:bg-rose-500/15 p-0.5 rounded cursor-pointer">
                          <X className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  ))}

                  {activeSlot.config.normalMapUrl && (
                    <label className="flex items-center gap-2">
                      <span className="w-[74px] opacity-85">Bump Str.</span>
                      <input
                        type="range"
                        min={0}
                        max={2}
                        step={0.05}
                        value={activeSlot.config.normalScale ?? 1}
                        onChange={(e) => patchActiveConfig({ normalScale: Number(e.target.value) })}
                        className="flex-1 accent-[#0078d7]"
                      />
                      <span className="w-8 text-right">{(activeSlot.config.normalScale ?? 1).toFixed(2)}</span>
                    </label>
                  )}

                  {/* UV Controls */}
                  <div className="grid grid-cols-5 gap-1 pt-1 border-t border-current/15 text-[10px]">
                    {[
                      { label: 'Tile X', key: 'uvRepeatX' as const, def: 1, step: 0.25 },
                      { label: 'Tile Y', key: 'uvRepeatY' as const, def: 1, step: 0.25 },
                      { label: 'Off X', key: 'uvOffsetX' as const, def: 0, step: 0.05 },
                      { label: 'Off Y', key: 'uvOffsetY' as const, def: 0, step: 0.05 },
                      { label: 'Rot °', key: 'uvRotationDeg' as const, def: 0, step: 15 },
                    ].map((uv) => (
                      <label key={uv.key} className="flex flex-col gap-0.5">
                        <span className="opacity-70 text-[9.5px]">{uv.label}</span>
                        <input
                          type="number"
                          step={uv.step}
                          value={activeSlot.config[uv.key] ?? uv.def}
                          onChange={(e) => patchActiveConfig({ [uv.key]: Number(e.target.value) || 0 })}
                          className={`w-full h-[20px] px-1 rounded-2xs border outline-none ${inputBg}`}
                        />
                      </label>
                    ))}
                  </div>

                  {/* Custom Materials from 3D Tray */}
                  {customMaterials.length > 0 && (
                    <div className="pt-1 border-t border-current/15 space-y-1">
                      <div className="flex items-center justify-between text-[10px]">
                        <span className="font-semibold opacity-80 flex items-center gap-1">
                          <Layers className="w-3 h-3 text-amber-400" />
                          <span>3D Tray Custom Maps</span>
                        </span>
                      </div>
                      <div className="grid grid-cols-4 gap-1">
                        {customMaterials.map((item) => (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => {
                              onApplyCustomMaterial?.(item);
                              patchActiveConfig({
                                customTrayId: item.id,
                                customTextureUrl: item.dataUrl,
                                customTextureName: item.name,
                              });
                              flashStatus(`Applied "${item.name}"`);
                            }}
                            title={`Apply "${item.name}"`}
                            className={`p-0.5 rounded-2xs border flex flex-col items-center gap-0.5 cursor-pointer ${
                              activeSlot.config.customTrayId === item.id ? 'border-[#0078d7] ring-1 ring-[#0078d7]' : inputBg
                            }`}
                          >
                            <img src={item.dataUrl} alt={item.name} className="w-full h-7 object-contain bg-white rounded-2xs" />
                            <span className="text-[9px] truncate w-full text-center">{item.name}</span>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* FOOTER STATUS BAR */}
          <div className={`h-[22px] px-2 border-t flex items-center justify-between gap-2 text-[10px] shrink-0 ${menuBarBg}`}>
            <span className="truncate flex items-center gap-1.5 min-w-0">
              {hasSelection && (
                <span
                  className="w-2.5 h-2.5 rounded-full border border-black/35 shrink-0"
                  style={{
                    background: activeMaterialConfig.customTextureUrl
                      ? `center / cover no-repeat url("${activeMaterialConfig.customTextureUrl}")`
                      : activeMaterialConfig.color,
                  }}
                  title="Active material color on selection"
                />
              )}
              <span className="truncate opacity-85">
                {statusMsg ||
                  (selectedObjectName
                    ? `Active: ${selectedObjectName}${hasFaceSelection ? ` · ${selectedFaceLabel}` : ''}${
                        activeSceneSlotIdx !== -1
                          ? ` (${slots[activeSceneSlotIdx]?.name})`
                          : ' (Custom)'
                      }`
                    : 'No 3D object selected')}
              </span>
            </span>
            <span className="shrink-0 font-semibold text-sky-400">
              Slot {String(activeSlotIdx + 1).padStart(2, '0')}/24
            </span>
          </div>
        </>
      )}
    </div>
  );
};
