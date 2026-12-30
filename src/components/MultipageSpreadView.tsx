import React, { useState } from 'react';
import { PageConfig, ThemeMode } from '../types';
import { Plus, Minus, X, Maximize2 } from 'lucide-react';

interface MultipageSpreadViewProps {
  pages: PageConfig[];
  activePageIndex: number;
  pageThumbnails: Record<number, string>;
  theme?: ThemeMode;
  onSelectPage: (idx: number) => void;
  onEditPage: (idx: number) => void;
  onAddPage: () => void;
  onClose: () => void;
}

export const MultipageSpreadView: React.FC<MultipageSpreadViewProps> = ({
  pages,
  activePageIndex,
  pageThumbnails,
  theme = 'light',
  onSelectPage,
  onEditPage,
  onAddPage,
  onClose,
}) => {
  const isDark = theme === 'dark';
  const [spreadScale, setSpreadScale] = useState<number>(1);

  const baseMaxHeight = Math.round(320 * spreadScale);
  const baseMaxWidth = Math.round(250 * spreadScale);

  const computePageDisplaySize = (pg: PageConfig) => {
    const pw = Math.max(100, pg.width || 794);
    const ph = Math.max(100, pg.height || 1123);
    const ratio = pw / ph;
    let w = baseMaxWidth;
    let h = w / ratio;
    if (h > baseMaxHeight) {
      h = baseMaxHeight;
      w = h * ratio;
    }
    return { w: Math.round(w), h: Math.round(h) };
  };

  return (
    <div
      className={`absolute inset-0 z-20 overflow-auto select-none print:hidden ${
        isDark ? 'bg-[#2b2e33]' : 'bg-white'
      }`}
    >
      {/* Subtle Top-Right Spread Controls (Zoom, Add Page, Exit) */}
      <div
        className={`sticky top-3 z-30 flex justify-end px-4 pointer-events-none`}
      >
        <div
          className={`pointer-events-auto inline-flex items-center gap-1 px-1.5 py-1 rounded border shadow-sm text-[11px] ${
            isDark
              ? 'bg-[#3b3e44]/95 border-[#5a5f69] text-zinc-100'
              : 'bg-white/95 border-zinc-300 text-zinc-800'
          }`}
        >
          <button
            type="button"
            title="Zoom Out Spread"
            onClick={() => setSpreadScale((s) => Math.max(0.45, Number((s - 0.15).toFixed(2))))}
            className={`w-6 h-6 rounded flex items-center justify-center cursor-pointer ${
              isDark ? 'hover:bg-white/10' : 'hover:bg-zinc-100'
            }`}
          >
            <Minus className="w-3 h-3" />
          </button>
          <span className="min-w-[38px] text-center tabular-nums font-medium">
            {Math.round(spreadScale * 100)}%
          </span>
          <button
            type="button"
            title="Zoom In Spread"
            onClick={() => setSpreadScale((s) => Math.min(2.0, Number((s + 0.15).toFixed(2))))}
            className={`w-6 h-6 rounded flex items-center justify-center cursor-pointer ${
              isDark ? 'hover:bg-white/10' : 'hover:bg-zinc-100'
            }`}
          >
            <Plus className="w-3 h-3" />
          </button>
          <div className={`w-px h-4 mx-0.5 ${isDark ? 'bg-[#5a5f69]' : 'bg-zinc-300'}`} />
          <button
            type="button"
            title="Add New Page"
            onClick={onAddPage}
            className={`px-2 py-1 rounded flex items-center gap-1 font-medium cursor-pointer ${
              isDark ? 'hover:bg-white/10' : 'hover:bg-zinc-100'
            }`}
          >
            <Plus className="w-3 h-3" />
            <span>Page</span>
          </button>
          <button
            type="button"
            title="Edit Active Page (Single Page View)"
            onClick={() => onEditPage(activePageIndex)}
            className={`px-2 py-1 rounded flex items-center gap-1 font-medium cursor-pointer ${
              isDark ? 'hover:bg-white/10 text-sky-300' : 'hover:bg-[#e5f1fb] text-[#0078d7]'
            }`}
          >
            <Maximize2 className="w-3 h-3" />
            <span>Edit</span>
          </button>
          <button
            type="button"
            title="Exit Multipage View"
            onClick={onClose}
            className={`w-6 h-6 rounded flex items-center justify-center cursor-pointer ${
              isDark ? 'hover:bg-red-500/25 hover:text-red-300' : 'hover:bg-red-50 hover:text-red-600'
            }`}
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Centered Side-by-Side Pages Spread (Matches CorelDRAW Multipage View) */}
      <div className="min-h-[calc(100%-56px)] w-full flex flex-wrap items-start justify-center gap-x-10 gap-y-12 px-10 pt-8 pb-16">
        {pages.map((pg, idx) => {
          const isActive = idx === activePageIndex;
          const { w, h } = computePageDisplaySize(pg);
          const thumb = pageThumbnails[idx];
          const label = pg.name || `Page ${idx + 1}`;
          return (
            <div
              key={`${label}-${idx}`}
              className="flex flex-col items-start shrink-0 cursor-pointer group"
              onClick={() => onSelectPage(idx)}
              onDoubleClick={() => onEditPage(idx)}
              title={`${label} — Click to select, double-click to edit`}
            >
              {/* Page Name Label Above Top-Left Corner */}
              <div
                className={`text-[12px] leading-tight mb-1 font-normal transition-colors ${
                  isActive
                    ? 'text-[#00a8ff]'
                    : isDark
                      ? 'text-zinc-400 group-hover:text-zinc-200'
                      : 'text-[#9a9ea4] group-hover:text-zinc-700'
                }`}
              >
                {label}
              </div>

              {/* Page Rectangle with Subtle Drop Shadow & Bright Cyan Active Border */}
              <div
                style={{
                  width: `${w}px`,
                  height: `${h}px`,
                  boxShadow: isDark
                    ? '4px 4px 0px rgba(0, 0, 0, 0.45)'
                    : '4px 4px 0px rgba(0, 0, 0, 0.22)',
                }}
                className={`relative bg-white overflow-hidden box-border border transition-colors ${
                  isActive
                    ? 'border-[#00a8ff] ring-1 ring-[#00a8ff]/40'
                    : isDark
                      ? 'border-[#6b7280] group-hover:border-[#00a8ff]/70'
                      : 'border-[#b3b7be] group-hover:border-[#00a8ff]/70'
                }`}
              >
                {thumb ? (
                  <img
                    src={thumb}
                    alt={label}
                    draggable={false}
                    className="w-full h-full object-contain pointer-events-none select-none bg-white"
                  />
                ) : null}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
