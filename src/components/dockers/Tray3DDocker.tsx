import React, { useRef, useState } from 'react';
import {
  Box,
  Check,
  Edit3,
  Plus,
  Trash2,
  Upload,
} from 'lucide-react';
import { ThemeMode } from '../../types';
import { Custom3DTrayItem } from '../../types/three3d';

interface Tray3DDockerProps {
  theme?: ThemeMode;
  items: Custom3DTrayItem[];
  hasActive2DObject: boolean;
  onAddSelected2D: () => void;
  onAddImageFile: (file: File) => void;
  onApplyTo3D: (item: Custom3DTrayItem) => void;
  onRenameItem: (id: string, name: string) => void;
  onDeleteItem: (id: string) => void;
  onClearAll: () => void;
  onOpen3DModeling?: () => void;
}

export const Tray3DDocker: React.FC<Tray3DDockerProps> = ({
  theme = 'light',
  items,
  hasActive2DObject,
  onAddSelected2D,
  onAddImageFile,
  onApplyTo3D,
  onRenameItem,
  onDeleteItem,
  onClearAll,
  onOpen3DModeling,
}) => {
  const isDark = theme === 'dark';
  const [isDragOver, setIsDragOver] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftName, setDraftName] = useState('');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const checkerBg = isDark
    ? 'repeating-conic-gradient(#373b42 0% 25%, #2c3037 0% 50%) 50% / 12px 12px'
    : 'repeating-conic-gradient(#e6e8ec 0% 25%, #ffffff 0% 50%) 50% / 12px 12px';

  const cardSurface = isDark
    ? 'bg-[#3d4047] border-[#5d616b] hover:border-[#38bdf8]'
    : 'bg-white border-[#c8cbd1] hover:border-[#0078d7]';

  const commitRename = () => {
    if (editingId && draftName.trim()) {
      onRenameItem(editingId, draftName.trim());
    }
    setEditingId(null);
    setDraftName('');
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragOver(false);

    const files = Array.from(e.dataTransfer.files || []).filter((f) =>
      f.type.startsWith('image/')
    );
    if (files.length > 0) {
      files.forEach((f) => onAddImageFile(f));
      return;
    }

    if (hasActive2DObject) {
      onAddSelected2D();
    }
  };

  return (
    <div
      data-three-tray-dropzone="true"
      onDragOver={(e) => {
        e.preventDefault();
        setIsDragOver(true);
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node)) {
          setIsDragOver(false);
        }
      }}
      onDrop={handleDrop}
      className={`h-full flex flex-col text-xs transition-colors ${
        isDragOver
          ? isDark
            ? 'bg-[#0078d7]/15'
            : 'bg-[#0078d7]/10'
          : ''
      }`}
    >
      {/* Top Action Controls & Dropzone */}
      <div
        className={`p-2.5 border-b space-y-2 shrink-0 ${
          isDark ? 'border-[#61656f]' : 'border-[#d0d3d8]'
        }`}
      >
        <div
          className={`rounded-xs border border-dashed p-2.5 text-center transition-colors ${
            isDragOver
              ? 'border-[#0078d7] bg-[#0078d7]/10 text-sky-400'
              : isDark
              ? 'border-[#6c707a] bg-[#43464c] text-zinc-200'
              : 'border-[#aeb2ba] bg-white text-zinc-700'
          }`}
        >
          <Box className="w-5 h-5 mx-auto mb-1 text-[#0078d7]" />
          <div className="text-[11px] font-medium">
            {isDragOver
              ? 'Drop graphic to add to 3D Tray'
              : 'Drag 2D design or image here'}
          </div>
          <div className={`text-[10px] mt-0.5 ${isDark ? 'text-zinc-400' : 'text-zinc-500'}`}>
            Saved items appear in 3D Custom Materials
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={!hasActive2DObject}
            onClick={onAddSelected2D}
            title="Capture currently selected 2D object into 3D Tray"
            className="flex-1 h-7 px-2 rounded-xs bg-[#0078d7] hover:bg-[#0063b1] disabled:opacity-45 text-white font-semibold text-[11px] flex items-center justify-center gap-1 cursor-pointer transition"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Selected</span>
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            title="Import image file directly into 3D Tray"
            className={`h-7 px-2 rounded-xs border text-[11px] flex items-center gap-1 cursor-pointer transition ${
              isDark
                ? 'bg-[#3e4147] border-[#666a74] hover:bg-[#4b4f57] text-zinc-100'
                : 'bg-white border-[#b6bac2] hover:bg-[#ebedf0] text-zinc-800'
            }`}
          >
            <Upload className="w-3.5 h-3.5" />
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            multiple
            className="hidden"
            onChange={(e) => {
              const files = Array.from(e.target.files || []);
              files.forEach((f) => onAddImageFile(f));
              e.target.value = '';
            }}
          />
        </div>
      </div>

      {/* Saved 2D Designs Grid */}
      <div className="flex-1 overflow-y-auto p-2.5">
        {items.length === 0 ? (
          <div
            className={`h-full min-h-[160px] flex flex-col items-center justify-center text-center px-4 gap-2 ${
              isDark ? 'text-zinc-300' : 'text-zinc-600'
            }`}
          >
            <div className="text-[11.5px] font-semibold">3D Tray is Empty</div>
            <p className="text-[10.5px] opacity-80 leading-relaxed">
              Right-click any 2D object on the canvas and select{' '}
              <span className="font-semibold">Add to 3D Tray</span>, or drag a graphic here.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-2">
            {items.map((item) => (
              <div
                key={item.id}
                className={`group rounded-xs border overflow-hidden transition shadow-xs flex flex-col ${cardSurface}`}
              >
                {/* Checkerboard Artwork Thumbnail */}
                <button
                  type="button"
                  onClick={() => onApplyTo3D(item)}
                  title={`Apply "${item.name}" to selected 3D object`}
                  className="relative h-24 w-full overflow-hidden flex items-center justify-center cursor-pointer"
                  style={{ background: checkerBg }}
                >
                  <img
                    src={item.dataUrl}
                    alt={item.name}
                    draggable={false}
                    className="max-w-[90%] max-h-[90%] object-contain"
                  />
                  <span className="absolute inset-x-0 bottom-0 py-0.5 bg-[#0078d7]/90 text-white text-[9.5px] font-semibold opacity-0 group-hover:opacity-100 transition-opacity">
                    Apply to 3D
                  </span>
                </button>

                {/* Item Title & Controls */}
                <div
                  className={`px-1.5 py-1 flex items-center justify-between gap-1 border-t ${
                    isDark
                      ? 'border-[#555963] bg-[#363940]'
                      : 'border-[#e0e2e6] bg-[#f8f9fb]'
                  }`}
                >
                  {editingId === item.id ? (
                    <div className="flex items-center gap-1 flex-1 min-w-0">
                      <input
                        autoFocus
                        value={draftName}
                        onChange={(e) => setDraftName(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') commitRename();
                          if (e.key === 'Escape') setEditingId(null);
                        }}
                        onBlur={commitRename}
                        className={`flex-1 min-w-0 px-1 py-0.5 text-[10px] rounded-xs border outline-none ${
                          isDark
                            ? 'bg-[#2a2d33] border-[#0078d7] text-white'
                            : 'bg-white border-[#0078d7] text-zinc-900'
                        }`}
                      />
                      <button
                        type="button"
                        onMouseDown={(e) => {
                          e.preventDefault();
                          commitRename();
                        }}
                        className="p-0.5 text-emerald-500 cursor-pointer"
                      >
                        <Check className="w-3 h-3" />
                      </button>
                    </div>
                  ) : (
                    <>
                      <span
                        className="text-[10px] truncate flex-1 font-medium"
                        title={item.name}
                      >
                        {item.name}
                      </span>
                      <div className="flex items-center gap-0.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingId(item.id);
                            setDraftName(item.name);
                          }}
                          title="Rename"
                          className={`p-0.5 rounded-xs cursor-pointer transition ${
                            isDark
                              ? 'hover:bg-[#4e525c] text-zinc-300'
                              : 'hover:bg-[#e1e4e9] text-zinc-600'
                          }`}
                        >
                          <Edit3 className="w-2.5 h-2.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteItem(item.id)}
                          title="Remove from 3D Tray"
                          className="p-0.5 rounded-xs cursor-pointer text-red-400 hover:bg-red-500/15 transition"
                        >
                          <Trash2 className="w-2.5 h-2.5" />
                        </button>
                      </div>
                    </>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Footer Bar */}
      <div
        className={`px-2.5 py-2 border-t flex items-center justify-between gap-2 shrink-0 ${
          isDark
            ? 'border-[#61656f] bg-[#44474e]'
            : 'border-[#d0d3d8] bg-[#e9ebef]'
        }`}
      >
        <span className={`text-[10px] tabular-nums ${isDark ? 'text-zinc-300' : 'text-zinc-600'}`}>
          {items.length} {items.length === 1 ? 'design' : 'designs'}
        </span>
        <div className="flex items-center gap-1.5">
          {items.length > 0 && (
            <button
              type="button"
              onClick={onClearAll}
              className="px-1.5 py-0.5 rounded-xs text-[10px] text-red-400 hover:bg-red-500/15 cursor-pointer transition"
            >
              Clear
            </button>
          )}
          {onOpen3DModeling && (
            <button
              type="button"
              onClick={onOpen3DModeling}
              className={`px-2 py-0.5 rounded-xs text-[10px] font-semibold cursor-pointer transition ${
                isDark
                  ? 'bg-[#2c313a] hover:bg-[#383e4a] text-sky-300 border border-[#565c68]'
                  : 'bg-white hover:bg-[#eef2f6] text-[#0078d7] border border-[#b8bec8]'
              }`}
            >
              Open 3D
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
