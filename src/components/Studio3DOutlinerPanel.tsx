import React, { useRef, useState } from 'react';
import {
  Box,
  Camera,
  Copy,
  Crosshair,
  Download,
  Eye,
  EyeOff,
  FolderTree,
  Lightbulb,
  Link2,
  Lock,
  Plus,
  Scissors,
  Sparkles,
  Sun,
  Trash2,
  Unlock,
  Upload,
  Wrench,
  X,
} from 'lucide-react';
import {
  CameraSettings3D,
  EnvironmentPresetId,
  Light3DKind,
  MeshEditCommand,
  OutlinerTabId,
  PivotTarget,
  SceneLightSummary,
  SceneObjectSummary,
  SelectionLevel,
  ShadowMode,
  SnapMode,
} from '../types/three3d';

interface Studio3DOutlinerPanelProps {
  isDark: boolean;
  open: boolean;
  activeTab: OutlinerTabId;
  onChangeTab: (tab: OutlinerTabId) => void;
  onClose: () => void;
  objects: SceneObjectSummary[];
  selectedObjectId: string | null;
  selectionLevel: SelectionLevel;
  selectedFaceCount: number;
  selectedVertexCount: number;
  selectedEdgeCount: number;
  snapMode: SnapMode;
  cursorPos: [number, number, number];
  lights: SceneLightSummary[];
  selectedLightId: string | null;
  envPreset: EnvironmentPresetId;
  envShowBackground: boolean;
  envBlur: number;
  hdriName: string | null;
  shadowMode: ShadowMode;
  cameraSettings: CameraSettings3D;
  onSelectObject: (id: string) => void;
  onToggleVisibility: (id: string) => void;
  onToggleLock: (id: string) => void;
  onRenameObject: (id: string, name: string) => void;
  onDeleteObject: (id: string) => void;
  onSetParent: (childId: string, parentId: string | null) => void;
  onDuplicateObject: (id: string, instanced: boolean) => void;
  onGroupSelected: () => void;
  onChangeSelectionLevel: (level: SelectionLevel) => void;
  onChangeSnapMode: (mode: SnapMode) => void;
  onRunMeshEdit: (cmd: MeshEditCommand, opts?: { amount?: number; axis?: 'x' | 'y' | 'z'; ratio?: number }) => void;
  onSetPivot: (target: PivotTarget) => void;
  onResetCursor: () => void;
  onAddLight: (kind: Light3DKind) => void;
  onSelectLight: (id: string | null) => void;
  onUpdateLight: (id: string, patch: Partial<SceneLightSummary>) => void;
  onDeleteLight: (id: string) => void;
  onChangeEnvPreset: (preset: EnvironmentPresetId) => void;
  onUploadHdri: (file: File) => void;
  onToggleEnvBackground: (show: boolean) => void;
  onChangeEnvBlur: (blur: number) => void;
  onChangeShadowMode: (mode: ShadowMode) => void;
  onUpdateCameraSettings: (patch: Partial<CameraSettings3D>) => void;
  onRenderPng: (width: number, height: number, transparent: boolean) => void;
  onImport3DFile: (file: File) => void;
  onExportFormat: (fmt: 'obj' | 'stl' | 'glb' | 'gltf') => void;
}

const RENDER_RES_PRESETS = [
  { label: 'HD 1280×720', w: 1280, h: 720 },
  { label: 'FHD 1920×1080', w: 1920, h: 1080 },
  { label: '2K 2560×1440', w: 2560, h: 1440 },
  { label: '4K 3840×2160', w: 3840, h: 2160 },
];

export const Studio3DOutlinerPanel: React.FC<Studio3DOutlinerPanelProps> = ({
  isDark,
  open,
  activeTab,
  onChangeTab,
  onClose,
  objects,
  selectedObjectId,
  selectionLevel,
  selectedFaceCount,
  selectedVertexCount,
  selectedEdgeCount,
  snapMode,
  cursorPos,
  lights,
  selectedLightId,
  envPreset,
  envShowBackground,
  envBlur,
  hdriName,
  shadowMode,
  cameraSettings,
  onSelectObject,
  onToggleVisibility,
  onToggleLock,
  onRenameObject,
  onDeleteObject,
  onSetParent,
  onDuplicateObject,
  onGroupSelected,
  onChangeSelectionLevel,
  onChangeSnapMode,
  onRunMeshEdit,
  onSetPivot,
  onResetCursor,
  onAddLight,
  onSelectLight,
  onUpdateLight,
  onDeleteLight,
  onChangeEnvPreset,
  onUploadHdri,
  onToggleEnvBackground,
  onChangeEnvBlur,
  onChangeShadowMode,
  onUpdateCameraSettings,
  onRenderPng,
  onImport3DFile,
  onExportFormat,
}) => {
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [extrudeDist, setExtrudeDist] = useState(0.42);
  const [insetAmt, setInsetAmt] = useState(0.24);
  const [loopAxis, setLoopAxis] = useState<'x' | 'y' | 'z'>('y');
  const [loopRatio, setLoopRatio] = useState(0.5);
  const [bevelAmt, setBevelAmt] = useState(0.08);
  const [weldTol, setWeldTol] = useState(0.08);
  const [resIdx, setResIdx] = useState(1);
  const [transparentBg, setTransparentBg] = useState(true);
  const hdriInputRef = useRef<HTMLInputElement | null>(null);
  const importInputRef = useRef<HTMLInputElement | null>(null);

  if (!open) return null;

  const panelBg = isDark
    ? 'bg-[#1f242d] border-[#394150] text-zinc-100'
    : 'bg-[#f4f6fa] border-[#bec8d8] text-slate-900';
  const cardBg = isDark
    ? 'bg-[#282f3b] border-[#3b4454]'
    : 'bg-white border-[#cdd6e3]';
  const inputCls = isDark
    ? 'bg-[#181c24] border-[#424c5e] text-zinc-100 rounded-xs px-1.5 py-1 text-[11px] outline-none focus:border-sky-500'
    : 'bg-white border-[#b9c4d4] text-slate-900 rounded-xs px-1.5 py-1 text-[11px] outline-none focus:border-sky-500';
  const btnCls = isDark
    ? 'bg-[#313947] hover:bg-[#3d4758] border-[#465164] text-zinc-100 rounded-xs border px-2 py-1 text-[11px] cursor-pointer transition'
    : 'bg-white hover:bg-[#e7edf6] border-[#c0cbdc] text-slate-800 rounded-xs border px-2 py-1 text-[11px] cursor-pointer transition';
  const primaryBtnCls =
    'bg-[#0078d7] hover:bg-[#0069bd] border-[#0062b0] text-white rounded-xs border px-2.5 py-1.5 text-[11px] font-medium cursor-pointer transition';
  const labelMuted = isDark ? 'text-zinc-400' : 'text-slate-500';

  const selectedObj = objects.find((o) => o.id === selectedObjectId) || null;
  const selectedLight = lights.find((l) => l.id === selectedLightId) || null;

  // Build flat depth-sorted hierarchy order
  const orderedObjects: { obj: SceneObjectSummary; depth: number }[] = [];
  const visited = new Set<string>();
  const appendTree = (parentId: string | null, depth: number) => {
    for (const o of objects) {
      const p = o.parentId || null;
      if (p === parentId && !visited.has(o.id)) {
        visited.add(o.id);
        orderedObjects.push({ obj: o, depth });
        appendTree(o.id, Math.min(4, depth + 1));
      }
    }
  };
  appendTree(null, 0);
  for (const o of objects) {
    if (!visited.has(o.id)) orderedObjects.push({ obj: o, depth: 0 });
  }

  return (
    <div
      className={`w-[262px] shrink-0 h-full border-l flex flex-col select-none z-20 ${panelBg}`}
      style={{ fontFamily: 'Segoe UI, Tahoma, sans-serif' }}
      onPointerDown={(e) => e.stopPropagation()}
      onKeyDown={(e) => e.stopPropagation()}
    >
      {/* Header & Tabs */}
      <div
        className={`flex items-center justify-between px-2 py-1.5 border-b ${
          isDark ? 'border-[#353d4b] bg-[#252b36]' : 'border-[#c5cfde] bg-[#e8edf5]'
        }`}
      >
        <span className="text-[11px] font-semibold tracking-wide uppercase">
          3D Studio Inspector
        </span>
        <button
          type="button"
          onClick={onClose}
          title="Close Inspector"
          className="p-0.5 rounded-xs hover:bg-black/15 cursor-pointer"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      <div
        className={`grid grid-cols-4 border-b text-[10px] font-medium ${
          isDark ? 'border-[#353d4b]' : 'border-[#c5cfde]'
        }`}
      >
        {(
          [
            { id: 'outliner', label: 'Outliner', Icon: FolderTree },
            { id: 'edit', label: 'Edit', Icon: Wrench },
            { id: 'lighting', label: 'Lights', Icon: Sun },
            { id: 'render', label: 'Render', Icon: Camera },
          ] as const
        ).map(({ id, label, Icon }) => (
          <button
            key={id}
            type="button"
            onClick={() => onChangeTab(id)}
            className={`py-1.5 flex flex-col items-center gap-0.5 border-b-2 transition cursor-pointer ${
              activeTab === id
                ? 'border-[#0078d7] text-[#3b9eff] bg-[#0078d7]/10'
                : 'border-transparent opacity-70 hover:opacity-100'
            }`}
          >
            <Icon className="w-3.5 h-3.5" />
            <span>{label}</span>
          </button>
        ))}
      </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto p-2 space-y-2.5 text-[11px]">
        {/* ================= OUTLINER TAB ================= */}
        {activeTab === 'outliner' && (
          <>
            <div className="flex items-center justify-between gap-1">
              <span className={`text-[10px] font-semibold uppercase ${labelMuted}`}>
                Scene Objects ({objects.length})
              </span>
              <button
                type="button"
                onClick={onGroupSelected}
                disabled={!selectedObj}
                className={`${btnCls} py-0.5 px-1.5 text-[10px] disabled:opacity-40`}
                title="Wrap selected object into a parent Group"
              >
                + Group
              </button>
            </div>

            <div className={`rounded-sm border divide-y ${cardBg} ${isDark ? 'divide-[#343c4b]' : 'divide-[#e2e8f0]'}`}>
              {orderedObjects.length === 0 && (
                <div className={`p-3 text-center text-[10.5px] ${labelMuted}`}>
                  No objects in scene
                </div>
              )}
              {orderedObjects.map(({ obj, depth }) => {
                const isSel = obj.id === selectedObjectId;
                return (
                  <div
                    key={obj.id}
                    onClick={() => onSelectObject(obj.id)}
                    style={{ paddingLeft: `${8 + depth * 12}px` }}
                    className={`pr-1.5 py-1 flex items-center gap-1 cursor-pointer transition ${
                      isSel
                        ? isDark
                          ? 'bg-[#0078d7]/30 text-white'
                          : 'bg-[#0078d7]/15 text-[#004e8c]'
                        : isDark
                        ? 'hover:bg-[#323a48]'
                        : 'hover:bg-[#edf2f9]'
                    }`}
                  >
                    <Box className="w-3 h-3 shrink-0 opacity-75" />
                    {obj.instanceGroupId && (
                      <span title="Instanced Copy" className="shrink-0 flex items-center">
                        <Link2 className="w-2.5 h-2.5 text-amber-400" />
                      </span>
                    )}
                    {renamingId === obj.id ? (
                      <input
                        autoFocus
                        value={renameDraft}
                        onChange={(e) => setRenameDraft(e.target.value)}
                        onBlur={() => {
                          if (renameDraft.trim()) onRenameObject(obj.id, renameDraft.trim());
                          setRenamingId(null);
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            if (renameDraft.trim()) onRenameObject(obj.id, renameDraft.trim());
                            setRenamingId(null);
                          } else if (e.key === 'Escape') {
                            setRenamingId(null);
                          }
                        }}
                        onClick={(e) => e.stopPropagation()}
                        className={`${inputCls} flex-1 min-w-0 py-0 text-[10.5px]`}
                      />
                    ) : (
                      <span
                        onDoubleClick={(e) => {
                          e.stopPropagation();
                          setRenamingId(obj.id);
                          setRenameDraft(obj.name);
                        }}
                        className={`flex-1 min-w-0 truncate ${!obj.visible ? 'opacity-45 line-through' : ''}`}
                        title="Double-click to rename"
                      >
                        {obj.name}
                      </span>
                    )}

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onToggleVisibility(obj.id);
                      }}
                      title={obj.visible ? 'Hide' : 'Show'}
                      className="p-0.5 opacity-75 hover:opacity-100 cursor-pointer"
                    >
                      {obj.visible ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3 text-amber-400" />}
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onToggleLock(obj.id);
                      }}
                      title={obj.locked ? 'Unlock' : 'Lock'}
                      className="p-0.5 opacity-75 hover:opacity-100 cursor-pointer"
                    >
                      {obj.locked ? <Lock className="w-3 h-3 text-rose-400" /> : <Unlock className="w-3 h-3 opacity-55" />}
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onDeleteObject(obj.id);
                      }}
                      title="Delete Object"
                      className="p-0.5 opacity-60 hover:text-rose-400 hover:opacity-100 cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                );
              })}
            </div>

            {selectedObj && (
              <div className={`rounded-sm border p-2 space-y-2 ${cardBg}`}>
                <div className="font-semibold text-[10.5px] truncate">
                  {selectedObj.name}
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => onDuplicateObject(selectedObj.id, false)}
                    className={`${btnCls} flex-1 flex items-center justify-center gap-1`}
                    title="Normal Duplicate (Ctrl+D)"
                  >
                    <Copy className="w-3 h-3" />
                    <span>Duplicate</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onDuplicateObject(selectedObj.id, true)}
                    className={`${btnCls} flex-1 flex items-center justify-center gap-1`}
                    title="Instanced Linked Clone (Alt+D)"
                  >
                    <Link2 className="w-3 h-3 text-amber-400" />
                    <span>Instance</span>
                  </button>
                </div>
                <div>
                  <label className={`block text-[10px] mb-0.5 ${labelMuted}`}>
                    Parent Object
                  </label>
                  <select
                    value={selectedObj.parentId || ''}
                    onChange={(e) =>
                      onSetParent(selectedObj.id, e.target.value || null)
                    }
                    className={`${inputCls} w-full`}
                  >
                    <option value="">None (Scene Root)</option>
                    {objects
                      .filter((o) => o.id !== selectedObj.id)
                      .map((o) => (
                        <option key={o.id} value={o.id}>
                          {o.name}
                        </option>
                      ))}
                  </select>
                </div>
                <div className={`text-[10px] flex justify-between ${labelMuted}`}>
                  <span>Verts: {selectedObj.vertexCount.toLocaleString()}</span>
                  <span>Tris: {selectedObj.triangleCount.toLocaleString()}</span>
                </div>
              </div>
            )}

            {/* Lights & Camera summary */}
            <div className={`text-[10px] font-semibold uppercase pt-1 ${labelMuted}`}>
              Lights ({lights.length}) &amp; Camera
            </div>
            <div className={`rounded-sm border divide-y ${cardBg} ${isDark ? 'divide-[#343c4b]' : 'divide-[#e2e8f0]'}`}>
              {lights.map((l) => (
                <div
                  key={l.id}
                  onClick={() => {
                    onSelectLight(l.id);
                    onChangeTab('lighting');
                  }}
                  className={`px-2 py-1 flex items-center gap-1.5 cursor-pointer ${
                    l.id === selectedLightId
                      ? 'bg-[#0078d7]/25'
                      : isDark
                      ? 'hover:bg-[#323a48]'
                      : 'hover:bg-[#edf2f9]'
                  }`}
                >
                  <Lightbulb className="w-3 h-3 shrink-0" style={{ color: l.color }} />
                  <span className="flex-1 truncate">{l.name}</span>
                  <span className={`text-[9.5px] ${labelMuted}`}>{l.kind}</span>
                </div>
              ))}
              <div className="px-2 py-1 flex items-center gap-1.5 opacity-80">
                <Camera className="w-3 h-3 shrink-0 text-sky-400" />
                <span className="flex-1 truncate">Main Camera</span>
                <span className={`text-[9.5px] ${labelMuted}`}>{Math.round(cameraSettings.fovDeg)}°</span>
              </div>
            </div>
          </>
        )}

        {/* ================= EDIT & MODELING TAB ================= */}
        {activeTab === 'edit' && (
          <>
            <div className={`rounded-sm border p-2 space-y-1.5 ${cardBg}`}>
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-semibold uppercase">Selection Mode</span>
                <span className={`text-[10px] ${labelMuted}`}>
                  {selectionLevel === 'vertex'
                    ? `1 · ${selectedVertexCount} V`
                    : selectionLevel === 'edge'
                    ? `2 · ${selectedEdgeCount} E`
                    : selectionLevel === 'border'
                    ? `3 · Border`
                    : selectionLevel === 'face'
                    ? `4 · ${selectedFaceCount} P`
                    : selectionLevel === 'element'
                    ? `5 · Element`
                    : 'Object'}
                </span>
              </div>
              <div className="grid grid-cols-3 gap-1">
                {(
                  [
                    { id: 'object', label: '0 · Object' },
                    { id: 'vertex', label: '1 · Vertex' },
                    { id: 'edge', label: '2 · Edge' },
                    { id: 'border', label: '3 · Border' },
                    { id: 'face', label: '4 · Poly' },
                    { id: 'element', label: '5 · Element' },
                  ] as { id: SelectionLevel; label: string }[]
                ).map((lvl) => (
                  <button
                    key={lvl.id}
                    type="button"
                    onClick={() => onChangeSelectionLevel(lvl.id)}
                    className={`py-1 rounded-xs border text-[9.5px] cursor-pointer ${
                      selectionLevel === lvl.id
                        ? 'bg-[#0078d7] border-[#0062b0] text-white'
                        : isDark
                        ? 'bg-[#1e232c] border-[#3f4859] text-zinc-200'
                        : 'bg-[#f4f6fa] border-[#c5cfde] text-slate-800'
                    }`}
                  >
                    {lvl.label}
                  </button>
                ))}
              </div>
            </div>

            <div className={`rounded-sm border p-2 space-y-1.5 ${cardBg}`}>
              <span className="block text-[10px] font-semibold uppercase">Snapping</span>
              <div className="grid grid-cols-4 gap-1">
                {(['off', 'grid', 'vertex', 'face'] as SnapMode[]).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => onChangeSnapMode(m)}
                    className={`py-1 rounded-xs border text-[10px] capitalize cursor-pointer ${
                      snapMode === m
                        ? 'bg-[#0078d7] border-[#0062b0] text-white'
                        : isDark
                        ? 'bg-[#1e232c] border-[#3f4859] text-zinc-200'
                        : 'bg-[#f4f6fa] border-[#c5cfde] text-slate-800'
                    }`}
                  >
                    {m}
                  </button>
                ))}
              </div>
            </div>

            <div className={`rounded-sm border p-2 space-y-2 ${cardBg}`}>
              <span className="block text-[10px] font-semibold uppercase">Core Mesh Commands</span>
              {!selectedObj && (
                <div className={`text-[10px] ${labelMuted}`}>Select an object to edit its mesh.</div>
              )}

              {/* Extrude */}
              <div className="flex items-center gap-1.5">
                <input
                  type="number"
                  step={0.05}
                  value={extrudeDist}
                  onChange={(e) => setExtrudeDist(Number(e.target.value) || 0.2)}
                  className={`${inputCls} w-14`}
                  title="Extrude distance"
                />
                <button
                  type="button"
                  disabled={!selectedObj}
                  onClick={() => onRunMeshEdit('extrude', { amount: extrudeDist })}
                  className={`${btnCls} flex-1 disabled:opacity-40`}
                >
                  Extrude
                </button>
              </div>

              {/* Inset */}
              <div className="flex items-center gap-1.5">
                <input
                  type="number"
                  step={0.04}
                  min={0.05}
                  max={0.7}
                  value={insetAmt}
                  onChange={(e) => setInsetAmt(Number(e.target.value) || 0.2)}
                  className={`${inputCls} w-14`}
                  title="Inset factor"
                />
                <button
                  type="button"
                  disabled={!selectedObj}
                  onClick={() => onRunMeshEdit('inset', { amount: insetAmt })}
                  className={`${btnCls} flex-1 disabled:opacity-40`}
                >
                  Inset Face
                </button>
              </div>

              {/* Loop Cut / Knife */}
              <div className="space-y-1">
                <div className="flex items-center gap-1">
                  <select
                    value={loopAxis}
                    onChange={(e) => setLoopAxis(e.target.value as 'x' | 'y' | 'z')}
                    className={`${inputCls} w-11`}
                  >
                    <option value="x">X</option>
                    <option value="y">Y</option>
                    <option value="z">Z</option>
                  </select>
                  <input
                    type="range"
                    min={0.1}
                    max={0.9}
                    step={0.05}
                    value={loopRatio}
                    onChange={(e) => setLoopRatio(Number(e.target.value))}
                    className="flex-1"
                  />
                  <span className="text-[10px] w-7 text-right">{Math.round(loopRatio * 100)}%</span>
                </div>
                <button
                  type="button"
                  disabled={!selectedObj}
                  onClick={() =>
                    onRunMeshEdit('loop_cut', { axis: loopAxis, ratio: loopRatio })
                  }
                  className={`${btnCls} w-full flex items-center justify-center gap-1 disabled:opacity-40`}
                >
                  <Scissors className="w-3 h-3" />
                  <span>Loop Cut / Knife</span>
                </button>
              </div>

              {/* Bevel */}
              <div className="flex items-center gap-1.5">
                <input
                  type="number"
                  step={0.02}
                  min={0.01}
                  max={0.3}
                  value={bevelAmt}
                  onChange={(e) => setBevelAmt(Number(e.target.value) || 0.08)}
                  className={`${inputCls} w-14`}
                />
                <button
                  type="button"
                  disabled={!selectedObj}
                  onClick={() => onRunMeshEdit('bevel', { amount: bevelAmt })}
                  className={`${btnCls} flex-1 disabled:opacity-40`}
                >
                  Bevel / Chamfer
                </button>
              </div>

              {/* Merge / Weld & Bridge / Fill */}
              <div className="flex items-center gap-1.5">
                <input
                  type="number"
                  step={0.02}
                  min={0.01}
                  max={0.5}
                  value={weldTol}
                  onChange={(e) => setWeldTol(Number(e.target.value) || 0.08)}
                  className={`${inputCls} w-14`}
                />
                <button
                  type="button"
                  disabled={!selectedObj}
                  onClick={() => onRunMeshEdit('merge_weld', { amount: weldTol })}
                  className={`${btnCls} flex-1 disabled:opacity-40`}
                >
                  Merge / Weld
                </button>
              </div>
              <button
                type="button"
                disabled={!selectedObj}
                onClick={() => onRunMeshEdit('bridge_fill')}
                className={`${btnCls} w-full disabled:opacity-40`}
              >
                Bridge / Fill Gap
              </button>
            </div>

            {/* Pivot & 3D Cursor */}
            <div className={`rounded-sm border p-2 space-y-1.5 ${cardBg}`}>
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-semibold uppercase flex items-center gap-1">
                  <Crosshair className="w-3 h-3 text-rose-400" />
                  Pivot &amp; Origin
                </span>
                <button
                  type="button"
                  onClick={onResetCursor}
                  className={`text-[9.5px] underline cursor-pointer ${labelMuted}`}
                >
                  Reset Cursor
                </button>
              </div>
              <div className={`text-[10px] ${labelMuted}`}>
                3D Cursor: ({cursorPos[0].toFixed(2)}, {cursorPos[1].toFixed(2)}, {cursorPos[2].toFixed(2)})
              </div>
              <div className="grid grid-cols-3 gap-1">
                <button
                  type="button"
                  disabled={!selectedObj}
                  onClick={() => onSetPivot('center')}
                  className={`${btnCls} text-[10px] px-1 disabled:opacity-40`}
                >
                  Center
                </button>
                <button
                  type="button"
                  disabled={!selectedObj}
                  onClick={() => onSetPivot('bottom')}
                  className={`${btnCls} text-[10px] px-1 disabled:opacity-40`}
                >
                  Bottom
                </button>
                <button
                  type="button"
                  disabled={!selectedObj}
                  onClick={() => onSetPivot('cursor')}
                  className={`${btnCls} text-[10px] px-1 disabled:opacity-40`}
                >
                  3D Cursor
                </button>
              </div>
            </div>
          </>
        )}

        {/* ================= LIGHTING & ENVIRONMENT TAB ================= */}
        {activeTab === 'lighting' && (
          <>
            <div className={`rounded-sm border p-2 space-y-2 ${cardBg}`}>
              <span className="block text-[10px] font-semibold uppercase">Add Light</span>
              <div className="grid grid-cols-2 gap-1">
                {(
                  [
                    { kind: 'point', label: 'Point Light' },
                    { kind: 'spot', label: 'Spot Light' },
                    { kind: 'directional', label: 'Sun (Dir)' },
                    { kind: 'area', label: 'Area Light' },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.kind}
                    type="button"
                    onClick={() => onAddLight(item.kind)}
                    className={`${btnCls} flex items-center gap-1 justify-center`}
                  >
                    <Plus className="w-3 h-3" />
                    <span>{item.label}</span>
                  </button>
                ))}
              </div>
            </div>

            {selectedLight && (
              <div className={`rounded-sm border p-2 space-y-2 ${cardBg}`}>
                <div className="flex items-center justify-between">
                  <span className="font-semibold truncate">{selectedLight.name}</span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateLight(selectedLight.id, { visible: !selectedLight.visible })
                      }
                      className="p-0.5 cursor-pointer"
                    >
                      {selectedLight.visible ? (
                        <Eye className="w-3.5 h-3.5" />
                      ) : (
                        <EyeOff className="w-3.5 h-3.5 text-amber-400" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteLight(selectedLight.id)}
                      className="p-0.5 text-rose-400 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <label className={`text-[10px] w-14 ${labelMuted}`}>Color</label>
                  <input
                    type="color"
                    value={selectedLight.color}
                    onChange={(e) => onUpdateLight(selectedLight.id, { color: e.target.value })}
                    className="h-6 w-10 cursor-pointer rounded-xs border"
                  />
                  <span className="text-[10px] font-mono">{selectedLight.color}</span>
                </div>
                <div className="space-y-0.5">
                  <div className="flex justify-between text-[10px]">
                    <span className={labelMuted}>Intensity</span>
                    <span>{selectedLight.intensity.toFixed(1)}</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={8}
                    step={0.1}
                    value={selectedLight.intensity}
                    onChange={(e) =>
                      onUpdateLight(selectedLight.id, { intensity: Number(e.target.value) })
                    }
                    className="w-full"
                  />
                </div>
                <div className="grid grid-cols-3 gap-1">
                  {(['X', 'Y', 'Z'] as const).map((axis, idx) => (
                    <label key={axis} className="text-[9.5px] space-y-0.5">
                      <span className={labelMuted}>{axis}</span>
                      <input
                        type="number"
                        step={0.5}
                        value={Number(selectedLight.position[idx].toFixed(1))}
                        onChange={(e) => {
                          const pos: [number, number, number] = [...selectedLight.position];
                          pos[idx] = Number(e.target.value) || 0;
                          onUpdateLight(selectedLight.id, { position: pos });
                        }}
                        className={`${inputCls} w-full`}
                      />
                    </label>
                  ))}
                </div>
              </div>
            )}

            {/* Environment & HDRI */}
            <div className={`rounded-sm border p-2 space-y-2 ${cardBg}`}>
              <span className="block text-[10px] font-semibold uppercase">Environment &amp; HDRI</span>
              <div className="grid grid-cols-2 gap-1">
                {(
                  [
                    { id: 'studio', label: 'Studio' },
                    { id: 'sunset', label: 'Sunset' },
                    { id: 'cool_sky', label: 'Cool Sky' },
                    { id: 'dark_stage', label: 'Dark Stage' },
                  ] as const
                ).map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => onChangeEnvPreset(p.id)}
                    className={`py-1 rounded-xs border text-[10px] cursor-pointer ${
                      envPreset === p.id
                        ? 'bg-[#0078d7] border-[#0062b0] text-white'
                        : isDark
                        ? 'bg-[#1e232c] border-[#3f4859] text-zinc-200'
                        : 'bg-[#f4f6fa] border-[#c5cfde] text-slate-800'
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
              <input
                ref={hdriInputRef}
                type="file"
                accept=".hdr"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) onUploadHdri(f);
                  e.target.value = '';
                }}
              />
              <button
                type="button"
                onClick={() => hdriInputRef.current?.click()}
                className={`${btnCls} w-full flex items-center justify-center gap-1`}
              >
                <Upload className="w-3 h-3" />
                <span>{hdriName ? `HDRI: ${hdriName}` : 'Upload HDRI (.hdr)'}</span>
              </button>
              <label className="flex items-center justify-between text-[10.5px] cursor-pointer">
                <span>Show Env Background</span>
                <input
                  type="checkbox"
                  checked={envShowBackground}
                  onChange={(e) => onToggleEnvBackground(e.target.checked)}
                />
              </label>
              <div className="space-y-0.5">
                <div className="flex justify-between text-[10px]">
                  <span className={labelMuted}>Background Blur</span>
                  <span>{Math.round(envBlur * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={envBlur}
                  onChange={(e) => onChangeEnvBlur(Number(e.target.value))}
                  className="w-full"
                />
              </div>
            </div>

            {/* Shadows */}
            <div className={`rounded-sm border p-2 space-y-1.5 ${cardBg}`}>
              <span className="block text-[10px] font-semibold uppercase">Shadows</span>
              <div className="grid grid-cols-3 gap-1">
                {(['off', 'soft', 'hard'] as ShadowMode[]).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => onChangeShadowMode(m)}
                    className={`py-1 rounded-xs border text-[10px] capitalize cursor-pointer ${
                      shadowMode === m
                        ? 'bg-[#0078d7] border-[#0062b0] text-white'
                        : isDark
                        ? 'bg-[#1e232c] border-[#3f4859] text-zinc-200'
                        : 'bg-[#f4f6fa] border-[#c5cfde] text-slate-800'
                    }`}
                  >
                    {m}
                  </button>
                ))}
              </div>
            </div>

            {/* Camera FOV & Depth of Field */}
            <div className={`rounded-sm border p-2 space-y-2 ${cardBg}`}>
              <span className="block text-[10px] font-semibold uppercase">Camera &amp; Lens</span>
              <div className="space-y-0.5">
                <div className="flex justify-between text-[10px]">
                  <span className={labelMuted}>FOV (Focal Length)</span>
                  <span>{Math.round(cameraSettings.fovDeg)}°</span>
                </div>
                <input
                  type="range"
                  min={18}
                  max={95}
                  step={1}
                  value={cameraSettings.fovDeg}
                  onChange={(e) =>
                    onUpdateCameraSettings({ fovDeg: Number(e.target.value) })
                  }
                  className="w-full"
                />
              </div>
              <label className="flex items-center justify-between text-[10.5px] cursor-pointer">
                <span>Depth of Field (Blur)</span>
                <input
                  type="checkbox"
                  checked={cameraSettings.dofEnabled}
                  onChange={(e) =>
                    onUpdateCameraSettings({ dofEnabled: e.target.checked })
                  }
                />
              </label>
              {cameraSettings.dofEnabled && (
                <>
                  <div className="space-y-0.5">
                    <div className="flex justify-between text-[10px]">
                      <span className={labelMuted}>Focus Distance</span>
                      <span>{cameraSettings.dofFocusDist.toFixed(1)}m</span>
                    </div>
                    <input
                      type="range"
                      min={1}
                      max={25}
                      step={0.5}
                      value={cameraSettings.dofFocusDist}
                      onChange={(e) =>
                        onUpdateCameraSettings({ dofFocusDist: Number(e.target.value) })
                      }
                      className="w-full"
                    />
                  </div>
                  <div className="space-y-0.5">
                    <div className="flex justify-between text-[10px]">
                      <span className={labelMuted}>Blur Aperture</span>
                      <span>{Math.round(cameraSettings.dofAperture * 100)}%</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.05}
                      value={cameraSettings.dofAperture}
                      onChange={(e) =>
                        onUpdateCameraSettings({ dofAperture: Number(e.target.value) })
                      }
                      className="w-full"
                    />
                  </div>
                </>
              )}
            </div>
          </>
        )}

        {/* ================= RENDER & EXPORT/IMPORT TAB ================= */}
        {activeTab === 'render' && (
          <>
            <div className={`rounded-sm border p-2.5 space-y-2 ${cardBg}`}>
              <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase">
                <Sparkles className="w-3.5 h-3.5 text-sky-400" />
                <span>High-Res PNG Render</span>
              </div>
              <select
                value={resIdx}
                onChange={(e) => setResIdx(Number(e.target.value))}
                className={`${inputCls} w-full`}
              >
                {RENDER_RES_PRESETS.map((r, i) => (
                  <option key={r.label} value={i}>
                    {r.label}
                  </option>
                ))}
              </select>
              <label className="flex items-center justify-between text-[10.5px] cursor-pointer">
                <span>Transparent Background</span>
                <input
                  type="checkbox"
                  checked={transparentBg}
                  onChange={(e) => setTransparentBg(e.target.checked)}
                />
              </label>
              <button
                type="button"
                onClick={() => {
                  const preset = RENDER_RES_PRESETS[resIdx] || RENDER_RES_PRESETS[1];
                  onRenderPng(preset.w, preset.h, transparentBg);
                }}
                className={`${primaryBtnCls} w-full flex items-center justify-center gap-1.5`}
              >
                <Camera className="w-3.5 h-3.5" />
                <span>Render &amp; Download PNG</span>
              </button>
            </div>

            <div className={`rounded-sm border p-2.5 space-y-2 ${cardBg}`}>
              <div className="text-[10px] font-semibold uppercase">Import 3D Model</div>
              <input
                ref={importInputRef}
                type="file"
                accept=".obj,.stl,.gltf,.glb"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) onImport3DFile(f);
                  e.target.value = '';
                }}
              />
              <button
                type="button"
                onClick={() => importInputRef.current?.click()}
                className={`${btnCls} w-full flex items-center justify-center gap-1.5 py-1.5`}
              >
                <Upload className="w-3.5 h-3.5" />
                <span>Import .OBJ / .STL / .GLTF / .GLB</span>
              </button>
            </div>

            <div className={`rounded-sm border p-2.5 space-y-2 ${cardBg}`}>
              <div className="text-[10px] font-semibold uppercase">Export 3D Scene</div>
              <div className="grid grid-cols-2 gap-1.5">
                {(
                  [
                    { fmt: 'glb', label: 'Export .GLB' },
                    { fmt: 'gltf', label: 'Export .GLTF' },
                    { fmt: 'obj', label: 'Export .OBJ' },
                    { fmt: 'stl', label: 'Export .STL' },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.fmt}
                    type="button"
                    onClick={() => onExportFormat(item.fmt)}
                    className={`${btnCls} flex items-center justify-center gap-1 py-1.5`}
                  >
                    <Download className="w-3 h-3" />
                    <span>{item.label}</span>
                  </button>
                ))}
              </div>
              <div className={`text-[9.5px] leading-snug ${labelMuted}`}>
                .GLB/.GLTF for web &amp; AR, .STL for 3D printing, .OBJ for universal CAD exchange.
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
