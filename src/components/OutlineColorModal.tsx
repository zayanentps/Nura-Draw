import React, { useEffect, useState } from 'react';
import * as fabric from 'fabric';
import { X, PenTool, Check } from 'lucide-react';
import { ThemeMode } from '../types';

interface OutlineColorModalProps {
  isOpen: boolean;
  onClose: () => void;
  canvas: fabric.Canvas | null;
  selectedObject: fabric.FabricObject | null;
  currentStroke: string;
  theme?: ThemeMode;
  onApplied?: (nextColor: string, nextWidth: number) => void;
  onToast?: (msg: string) => void;
}

const OUTLINE_SWATCHES = [
  '#000000',
  '#374151',
  '#6b7280',
  '#ffffff',
  '#ef4444',
  '#f97316',
  '#eab308',
  '#22c55e',
  '#00a651',
  '#06b6d4',
  '#00aeef',
  '#2563eb',
  '#7c3aed',
  '#ec4899',
];

export const OutlineColorModal: React.FC<OutlineColorModalProps> = ({
  isOpen,
  onClose,
  canvas,
  selectedObject,
  currentStroke,
  theme = 'light',
  onApplied,
  onToast,
}) => {
  const isDark = theme === 'dark';
  const [color, setColor] = useState<string>('#000000');
  const [width, setWidth] = useState<number>(1);
  const [dashMode, setDashMode] = useState<'solid' | 'dashed' | 'dotted'>('solid');

  useEffect(() => {
    if (!isOpen) return;
    const target =
      selectedObject?.type === 'activeselection'
        ? (selectedObject as fabric.ActiveSelection).getObjects()[0]
        : selectedObject;
    const rawStroke = target?.stroke;
    const resolvedColor =
      typeof rawStroke === 'string' && rawStroke.trim()
        ? rawStroke
        : currentStroke || '#000000';
    setColor(resolvedColor === 'none' ? 'transparent' : resolvedColor);
    const rawW = target?.strokeWidth ?? 1;
    setWidth(Number.isFinite(rawW) ? Math.max(0, Number(rawW)) : 1);
    const dash = target?.strokeDashArray;
    if (Array.isArray(dash) && dash.length >= 2) {
      setDashMode(dash[0] <= 3 ? 'dotted' : 'dashed');
    } else {
      setDashMode('solid');
    }
  }, [isOpen, selectedObject, currentStroke]);

  if (!isOpen) return null;

  const isTransparent = color === 'transparent' || color === 'none';

  const handleApply = () => {
    const finalStroke = isTransparent ? 'transparent' : color;
    const finalWidth = isTransparent ? 0 : Math.max(0.25, width);
    const finalDash =
      dashMode === 'dashed' ? [8, 5] : dashMode === 'dotted' ? [2, 4] : undefined;

    if (canvas) {
      const active = canvas.getActiveObject() || selectedObject;
      if (active) {
        const applyOne = (o: fabric.FabricObject) => {
          o.set({
            stroke: finalStroke,
            strokeWidth: finalWidth,
            strokeDashArray: finalDash ? [...finalDash] : undefined,
            strokeUniform: true,
          });
          o.setCoords();
        };
        if (active.type === 'activeselection') {
          (active as fabric.ActiveSelection).forEachObject(applyOne);
          active.setCoords();
        } else {
          applyOne(active);
        }
        canvas.requestRenderAll();
      }
    }

    onApplied?.(finalStroke, finalWidth);
    onToast?.(
      isTransparent
        ? 'Removed outline color'
        : `Outline set to ${finalStroke.toUpperCase()} (${finalWidth}px)`
    );
    onClose();
  };

  const panelCls = isDark
    ? 'bg-[#3b3e45] border-[#595d66] text-zinc-100'
    : 'bg-[#f4f5f7] border-[#9a9ea4] text-zinc-900';

  const inputCls = isDark
    ? 'bg-[#2b2d32] border-[#575b64] text-zinc-100'
    : 'bg-white border-[#b4b8c0] text-zinc-900';

  return (
    <div className="fixed inset-0 bg-black/25 flex items-center justify-center z-[115] select-none font-sans p-4">
      <div className={`w-[360px] rounded shadow-2xl border overflow-hidden ${panelCls}`}>
        {/* Header */}
        <div
          className={`px-3.5 py-2 border-b flex items-center justify-between ${
            isDark ? 'bg-[#31343a] border-[#52565f]' : 'bg-[#e6e8ec] border-[#c5c9d0]'
          }`}
        >
          <div className="flex items-center gap-2 text-xs font-semibold">
            <PenTool className="w-3.5 h-3.5 text-[#0078d7]" />
            <span>Outline Color &amp; Pen (F12)</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded hover:bg-black/10 dark:hover:bg-white/10 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-4 space-y-4 text-xs">
          {/* Color Picker */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-[11px] uppercase tracking-wider opacity-75">
                Outline Color
              </span>
              <button
                type="button"
                onClick={() => setColor('transparent')}
                className={`px-2 py-0.5 rounded border text-[11px] cursor-pointer ${
                  isTransparent
                    ? 'bg-[#0078d7] text-white border-[#005a9e]'
                    : isDark
                    ? 'bg-[#4b4f58] border-[#646870] hover:bg-[#575c66]'
                    : 'bg-white border-zinc-300 hover:bg-zinc-100'
                }`}
              >
                No Outline
              </button>
            </div>

            <div className="flex items-center gap-2.5">
              <input
                type="color"
                value={isTransparent ? '#000000' : color.startsWith('#') ? color.slice(0, 7) : '#000000'}
                onChange={(e) => {
                  setColor(e.target.value);
                  if (width === 0) setWidth(1);
                }}
                className="w-10 h-8 rounded border border-zinc-400 cursor-pointer bg-transparent p-0"
              />
              <input
                type="text"
                value={color}
                onChange={(e) => setColor(e.target.value)}
                placeholder="#000000 or transparent"
                className={`flex-1 px-2.5 py-1.5 rounded border font-mono text-xs outline-none focus:border-[#0078d7] ${inputCls}`}
              />
            </div>

            <div className="grid grid-cols-7 gap-1.5 pt-1">
              {OUTLINE_SWATCHES.map((sw) => (
                <button
                  key={sw}
                  type="button"
                  onClick={() => {
                    setColor(sw);
                    if (width === 0) setWidth(1);
                  }}
                  title={sw}
                  className={`h-5 rounded-xs border cursor-pointer ${
                    color.toLowerCase() === sw
                      ? 'ring-2 ring-[#0078d7] border-white'
                      : 'border-zinc-400/70'
                  }`}
                  style={{ backgroundColor: sw }}
                />
              ))}
            </div>
          </div>

          {/* Width & Dash */}
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="block text-[11px] font-medium opacity-80">Width (px / pt)</label>
              <input
                type="number"
                min={0}
                max={64}
                step={0.25}
                value={width}
                disabled={isTransparent}
                onChange={(e) => setWidth(Math.max(0, Number(e.target.value) || 0))}
                className={`w-full px-2.5 py-1.5 rounded border font-mono text-xs outline-none focus:border-[#0078d7] disabled:opacity-50 ${inputCls}`}
              />
            </div>

            <div className="space-y-1">
              <label className="block text-[11px] font-medium opacity-80">Line Style</label>
              <select
                value={dashMode}
                disabled={isTransparent}
                onChange={(e) => setDashMode(e.target.value as 'solid' | 'dashed' | 'dotted')}
                className={`w-full px-2 py-1.5 rounded border text-xs outline-none focus:border-[#0078d7] disabled:opacity-50 ${inputCls}`}
              >
                <option value="solid">Solid</option>
                <option value="dashed">Dashed</option>
                <option value="dotted">Dotted</option>
              </select>
            </div>
          </div>

          {/* Preview Bar */}
          <div
            className={`p-3 rounded border flex items-center justify-center ${
              isDark ? 'bg-[#2c2e33] border-[#52565f]' : 'bg-white border-zinc-300'
            }`}
          >
            {isTransparent || width <= 0 ? (
              <span className="text-[11px] opacity-60 italic">No Outline</span>
            ) : (
              <div
                className="w-full"
                style={{
                  borderTopWidth: `${Math.min(14, Math.max(1, width))}px`,
                  borderTopStyle: dashMode,
                  borderTopColor: color,
                }}
              />
            )}
          </div>
        </div>

        {/* Footer */}
        <div
          className={`px-4 py-2.5 border-t flex items-center justify-end gap-2 ${
            isDark ? 'bg-[#31343a] border-[#52565f]' : 'bg-[#eaecf0] border-[#c5c9d0]'
          }`}
        >
          <button
            type="button"
            onClick={onClose}
            className={`px-3.5 py-1.5 rounded border text-xs font-medium cursor-pointer ${
              isDark
                ? 'bg-[#4b4f58] border-[#646870] hover:bg-[#575c66]'
                : 'bg-white border-zinc-300 hover:bg-zinc-100'
            }`}
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleApply}
            className="px-4 py-1.5 rounded bg-[#0078d7] hover:bg-[#0063b1] text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <Check className="w-3.5 h-3.5" />
            <span>OK</span>
          </button>
        </div>
      </div>
    </div>
  );
};
