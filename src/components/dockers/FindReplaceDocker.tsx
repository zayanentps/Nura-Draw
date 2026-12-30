import React, { useMemo } from 'react';
import * as fabric from 'fabric';
import { Pipette, Replace, Search } from 'lucide-react';
import { ThemeMode } from '../../types';

export interface FindReplaceDockerProps {
  theme?: ThemeMode;
  canvas: fabric.Canvas | null;
  selectedObject: fabric.FabricObject | null;
  tab: 'text' | 'color';
  onChangeTab: (tab: 'text' | 'color') => void;
  findQuery: string;
  onChangeFindQuery: (val: string) => void;
  replaceQuery: string;
  onChangeReplaceQuery: (val: string) => void;
  caseSensitive: boolean;
  onChangeCaseSensitive: (val: boolean) => void;
  findColorHex: string;
  onChangeFindColorHex: (val: string) => void;
  replaceColorHex: string;
  onChangeReplaceColorHex: (val: string) => void;
  colorScope: 'fill' | 'stroke' | 'both';
  onChangeColorScope: (val: 'fill' | 'stroke' | 'both') => void;
  onFindNext: () => void;
  onReplaceCurrent: () => void;
  onReplaceAll: () => void;
  onToast?: (msg: string) => void;
}

export const FindReplaceDocker: React.FC<FindReplaceDockerProps> = ({
  theme = 'light',
  canvas,
  selectedObject,
  tab,
  onChangeTab,
  findQuery,
  onChangeFindQuery,
  replaceQuery,
  onChangeReplaceQuery,
  caseSensitive,
  onChangeCaseSensitive,
  findColorHex,
  onChangeFindColorHex,
  replaceColorHex,
  onChangeReplaceColorHex,
  colorScope,
  onChangeColorScope,
  onFindNext,
  onReplaceCurrent,
  onReplaceAll,
  onToast,
}) => {
  const isDark = theme === 'dark';

  const cardCls = isDark
    ? 'bg-[#45484e] border-[#646870] text-zinc-100'
    : 'bg-white border-[#c8ccd4] text-zinc-900';
  const labelCls = isDark ? 'text-zinc-200' : 'text-zinc-700';
  const mutedCls = isDark ? 'text-zinc-400' : 'text-zinc-500';
  const inputCls = isDark
    ? 'bg-[#3b3e44] border-[#686c75] text-zinc-100 placeholder:text-zinc-400 focus:border-[#0078d7]'
    : 'bg-white border-[#b9bec7] text-zinc-900 placeholder:text-zinc-400 focus:border-[#0078d7]';
  const secBtnCls = isDark
    ? 'bg-[#585c64] hover:bg-[#646972] border border-[#6e737d] text-zinc-100'
    : 'bg-white hover:bg-[#eef2f7] border border-[#c0c5ce] text-zinc-800';
  const tabBarCls = isDark
    ? 'bg-[#3e4147] border border-[#60646e]'
    : 'bg-[#e6e8ec] border border-[#c8ccd4]';

  const matchCount = useMemo(() => {
    if (!canvas) return 0;
    const objs = canvas.getObjects();
    if (tab === 'text') {
      if (!findQuery.trim()) return 0;
      const needle = caseSensitive ? findQuery : findQuery.toLowerCase();
      return objs.filter((o) => {
        const txt = (o as any).text;
        if (typeof txt !== 'string') return false;
        const hay = caseSensitive ? txt : txt.toLowerCase();
        return hay.includes(needle);
      }).length;
    }
    const targetColor = findColorHex.trim().toLowerCase();
    if (!targetColor) return 0;
    return objs.filter((o) => {
      const fillMatch =
        (colorScope === 'fill' || colorScope === 'both') &&
        typeof o.fill === 'string' &&
        o.fill.toLowerCase() === targetColor;
      const strokeMatch =
        (colorScope === 'stroke' || colorScope === 'both') &&
        typeof o.stroke === 'string' &&
        o.stroke.toLowerCase() === targetColor;
      return fillMatch || strokeMatch;
    }).length;
  }, [canvas, selectedObject, tab, findQuery, caseSensitive, findColorHex, colorScope]);

  const handlePickColorFromSelection = () => {
    if (!selectedObject) {
      onToast?.('Select an object first to pick its color');
      return;
    }
    const candidate =
      colorScope === 'stroke'
        ? selectedObject.stroke
        : typeof selectedObject.fill === 'string' && selectedObject.fill !== 'transparent'
          ? selectedObject.fill
          : selectedObject.stroke;
    if (typeof candidate === 'string' && /^#[0-9a-f]{3,8}$/i.test(candidate)) {
      const normalized =
        candidate.length === 4
          ? `#${candidate[1]}${candidate[1]}${candidate[2]}${candidate[2]}${candidate[3]}${candidate[3]}`
          : candidate.slice(0, 7);
      onChangeFindColorHex(normalized.toLowerCase());
    } else {
      onToast?.('Selected object has no solid hex color');
    }
  };

  return (
    <div className="p-2.5 space-y-3 text-xs select-none">
      {/* Mode Switch Tabs */}
      <div className={`flex gap-1 p-0.5 rounded-xs ${tabBarCls}`}>
        <button
          type="button"
          onClick={() => onChangeTab('text')}
          className={`flex-1 py-1 rounded-[2px] text-[11px] font-medium transition cursor-pointer ${
            tab === 'text'
              ? 'bg-[#0078d7] text-white shadow-xs'
              : isDark
                ? 'text-zinc-300 hover:text-white hover:bg-[#494c54]'
                : 'text-zinc-700 hover:text-zinc-950 hover:bg-white/70'
          }`}
        >
          Replace Text
        </button>
        <button
          type="button"
          onClick={() => onChangeTab('color')}
          className={`flex-1 py-1 rounded-[2px] text-[11px] font-medium transition cursor-pointer ${
            tab === 'color'
              ? 'bg-[#0078d7] text-white shadow-xs'
              : isDark
                ? 'text-zinc-300 hover:text-white hover:bg-[#494c54]'
                : 'text-zinc-700 hover:text-zinc-950 hover:bg-white/70'
          }`}
        >
          Replace Color
        </button>
      </div>

      {/* Main Fields Card */}
      <div className={`p-2.5 rounded-xs border space-y-2.5 ${cardCls}`}>
        {tab === 'text' ? (
          <>
            <div>
              <label className={`block mb-1 text-[11px] font-medium ${labelCls}`}>
                Find Text
              </label>
              <div className={`flex items-center gap-1.5 border rounded-xs px-2 py-1 ${inputCls}`}>
                <Search className={`w-3.5 h-3.5 shrink-0 ${mutedCls}`} />
                <input
                  type="text"
                  autoFocus
                  value={findQuery}
                  onChange={(e) => onChangeFindQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') onFindNext();
                  }}
                  placeholder="Text to find..."
                  className="w-full min-w-0 bg-transparent text-[11.5px] outline-none"
                />
              </div>
            </div>

            <div>
              <label className={`block mb-1 text-[11px] font-medium ${labelCls}`}>
                Replace With
              </label>
              <div className={`flex items-center gap-1.5 border rounded-xs px-2 py-1 ${inputCls}`}>
                <Replace className={`w-3.5 h-3.5 shrink-0 ${mutedCls}`} />
                <input
                  type="text"
                  value={replaceQuery}
                  onChange={(e) => onChangeReplaceQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') onFindNext();
                  }}
                  placeholder="Replacement text..."
                  className="w-full min-w-0 bg-transparent text-[11.5px] outline-none"
                />
              </div>
            </div>

            <div className="flex items-center justify-between pt-0.5">
              <label className="flex items-center gap-1.5 cursor-pointer text-[11px]">
                <input
                  type="checkbox"
                  className="accent-[#0078d7]"
                  checked={caseSensitive}
                  onChange={(e) => onChangeCaseSensitive(e.target.checked)}
                />
                <span>Match case</span>
              </label>
              <span className={`text-[10.5px] tabular-nums ${mutedCls}`}>
                {findQuery.trim() ? `${matchCount} match${matchCount === 1 ? '' : 'es'}` : ''}
              </span>
            </div>
          </>
        ) : (
          <>
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className={`text-[11px] font-medium ${labelCls}`}>Find Color</label>
                <button
                  type="button"
                  onClick={handlePickColorFromSelection}
                  title="Pick color from selected object"
                  className={`flex items-center gap-1 text-[10px] px-1.5 py-0.5 rounded-xs cursor-pointer ${
                    isDark
                      ? 'text-sky-300 hover:bg-white/10'
                      : 'text-[#0078d7] hover:bg-[#e5f1fb]'
                  }`}
                >
                  <Pipette className="w-3 h-3" />
                  Pick
                </button>
              </div>
              <div className={`flex items-center gap-2 border rounded-xs px-1.5 py-1 ${inputCls}`}>
                <input
                  type="color"
                  value={/^#[0-9a-f]{6}$/i.test(findColorHex) ? findColorHex : '#00a651'}
                  onChange={(e) => onChangeFindColorHex(e.target.value)}
                  className="w-5 h-5 bg-transparent border-0 cursor-pointer shrink-0 p-0"
                />
                <input
                  type="text"
                  value={findColorHex}
                  onChange={(e) => onChangeFindColorHex(e.target.value)}
                  className="w-full min-w-0 bg-transparent outline-none font-mono text-[11px]"
                />
              </div>
            </div>

            <div>
              <label className={`block mb-1 text-[11px] font-medium ${labelCls}`}>
                Replace Color
              </label>
              <div className={`flex items-center gap-2 border rounded-xs px-1.5 py-1 ${inputCls}`}>
                <input
                  type="color"
                  value={/^#[0-9a-f]{6}$/i.test(replaceColorHex) ? replaceColorHex : '#0078d7'}
                  onChange={(e) => onChangeReplaceColorHex(e.target.value)}
                  className="w-5 h-5 bg-transparent border-0 cursor-pointer shrink-0 p-0"
                />
                <input
                  type="text"
                  value={replaceColorHex}
                  onChange={(e) => onChangeReplaceColorHex(e.target.value)}
                  className="w-full min-w-0 bg-transparent outline-none font-mono text-[11px]"
                />
              </div>
            </div>

            <div>
              <label className={`block mb-1 text-[11px] font-medium ${labelCls}`}>
                Apply To
              </label>
              <select
                value={colorScope}
                onChange={(e) => onChangeColorScope(e.target.value as 'fill' | 'stroke' | 'both')}
                className={`w-full border rounded-xs px-2 py-1 text-[11px] outline-none ${inputCls}`}
              >
                <option value="fill">Fills Only</option>
                <option value="stroke">Outlines Only</option>
                <option value="both">Fills &amp; Outlines</option>
              </select>
            </div>

            <div className={`text-[10.5px] text-right tabular-nums ${mutedCls}`}>
              {matchCount} object{matchCount === 1 ? '' : 's'} using {findColorHex}
            </div>
          </>
        )}
      </div>

      {/* Actions */}
      <div className="space-y-1.5">
        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={onFindNext}
            className={`py-1.5 px-2 rounded-xs text-[11px] font-medium cursor-pointer transition ${secBtnCls}`}
          >
            Find Next
          </button>
          <button
            type="button"
            onClick={onReplaceCurrent}
            className={`py-1.5 px-2 rounded-xs text-[11px] font-medium cursor-pointer transition ${secBtnCls}`}
          >
            Replace
          </button>
        </div>
        <button
          type="button"
          onClick={onReplaceAll}
          className="w-full py-1.5 px-3 bg-[#0078d7] hover:bg-[#0063b1] text-white rounded-xs text-[11.5px] font-semibold cursor-pointer transition shadow-xs"
        >
          Replace All
        </button>
      </div>
    </div>
  );
};
