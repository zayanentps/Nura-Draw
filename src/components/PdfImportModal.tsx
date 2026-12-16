import React, { useEffect, useState } from 'react';
import { FileText, Layers, Image as ImageIcon, X, Loader2 } from 'lucide-react';
import { ThemeMode } from '../types';
import {
  PdfDocumentInspectResult,
  PdfImportMode,
  parsePageRange,
  renderPdfPagePreview,
} from '../utils/pdfImportEngine';

interface PdfImportModalProps {
  open: boolean;
  theme: ThemeMode;
  file: File | null;
  inspect: PdfDocumentInspectResult | null;
  isImporting: boolean;
  onCancel: () => void;
  onConfirm: (opts: {
    mode: PdfImportMode;
    pageNumbers: number[];
    dpi: number;
  }) => void;
}

export const PdfImportModal: React.FC<PdfImportModalProps> = ({
  open,
  theme,
  file,
  inspect,
  isImporting,
  onCancel,
  onConfirm,
}) => {
  const isDark = theme === 'dark';
  const [mode, setMode] = useState<PdfImportMode>('vector');
  const [pageScope, setPageScope] = useState<'single' | 'all' | 'range'>('single');
  const [singlePage, setSinglePage] = useState<number>(1);
  const [rangeText, setRangeText] = useState<string>('1-1');
  const [dpi, setDpi] = useState<number>(200);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [loadingPreview, setLoadingPreview] = useState<boolean>(false);

  useEffect(() => {
    if (!open || !inspect) return;
    setSinglePage(1);
    setPageScope('single');
    setRangeText(inspect.numPages > 1 ? `1-${Math.min(inspect.numPages, 4)}` : '1');
    setPreviewUrl(inspect.previewDataUrl);
  }, [open, inspect]);

  useEffect(() => {
    if (!open || !file || !inspect) return;
    const targetPage =
      pageScope === 'single'
        ? singlePage
        : pageScope === 'range'
        ? parsePageRange(rangeText, inspect.numPages)[0] || 1
        : 1;

    if (targetPage === 1 && inspect.previewDataUrl) {
      setPreviewUrl(inspect.previewDataUrl);
      return;
    }

    let cancelled = false;
    setLoadingPreview(true);
    void renderPdfPagePreview(file, targetPage, 280).then((url) => {
      if (!cancelled) {
        if (url) setPreviewUrl(url);
        setLoadingPreview(false);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [open, file, inspect, pageScope, singlePage, rangeText]);

  if (!open || !file || !inspect) return null;

  const totalPages = Math.max(1, inspect.numPages);
  const activePageIndex =
    pageScope === 'single'
      ? Math.max(0, Math.min(totalPages - 1, singlePage - 1))
      : 0;
  const activePageMeta = inspect.pages[activePageIndex] || inspect.pages[0];
  const widthMm = activePageMeta ? ((activePageMeta.widthPt * 25.4) / 72).toFixed(1) : '—';
  const heightMm = activePageMeta ? ((activePageMeta.heightPt * 25.4) / 72).toFixed(1) : '—';

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isImporting) return;
    let pageNumbers: number[];
    if (pageScope === 'all') {
      pageNumbers = Array.from({ length: totalPages }, (_, i) => i + 1);
    } else if (pageScope === 'range') {
      pageNumbers = parsePageRange(rangeText, totalPages);
    } else {
      pageNumbers = [Math.max(1, Math.min(totalPages, singlePage))];
    }
    onConfirm({ mode, pageNumbers, dpi });
  };

  const panelBg = isDark
    ? 'bg-[#2c3038] border-[#454a54] text-zinc-100'
    : 'bg-white border-zinc-300 text-zinc-900';
  const subPanelBg = isDark
    ? 'bg-[#22252c] border-[#3d424c]'
    : 'bg-zinc-50 border-zinc-200';
  const inputCls = isDark
    ? 'bg-[#1e2127] border-[#4a4f5a] text-zinc-100 focus:border-sky-500'
    : 'bg-white border-zinc-300 text-zinc-900 focus:border-sky-600';

  return (
    <div className="fixed inset-0 z-[95] flex items-center justify-center bg-black/50 p-4">
      <form
        onSubmit={handleSubmit}
        className={`w-full max-w-[540px] rounded-md border shadow-2xl overflow-hidden ${panelBg}`}
      >
        {/* Title bar */}
        <div
          className={`flex items-center justify-between px-4 py-2.5 border-b ${
            isDark ? 'bg-[#23272e] border-[#3d424c]' : 'bg-zinc-100 border-zinc-200'
          }`}
        >
          <div className="flex items-center gap-2">
            <FileText className="w-4 h-4 text-rose-500 shrink-0" />
            <span className="text-xs font-semibold tracking-tight">Import PDF</span>
          </div>
          <button
            type="button"
            onClick={onCancel}
            disabled={isImporting}
            className={`p-1 rounded transition-colors ${
              isDark ? 'hover:bg-white/10 text-zinc-300' : 'hover:bg-zinc-200 text-zinc-600'
            }`}
            title="Cancel"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 grid grid-cols-[170px_1fr] gap-4">
          {/* Live Page Preview */}
          <div className={`rounded border p-2.5 flex flex-col items-center justify-between ${subPanelBg}`}>
            <div className="w-full h-[190px] flex items-center justify-center overflow-hidden rounded bg-white border border-zinc-200 relative">
              {previewUrl ? (
                <img
                  src={previewUrl}
                  alt={`Preview of ${file.name}`}
                  className="max-w-full max-h-full object-contain"
                />
              ) : (
                <FileText className="w-10 h-10 text-zinc-300" />
              )}
              {loadingPreview && (
                <div className="absolute inset-0 bg-white/70 flex items-center justify-center">
                  <Loader2 className="w-5 h-5 animate-spin text-sky-600" />
                </div>
              )}
            </div>
            <div className="w-full mt-2 space-y-0.5 text-[11px] tabular-nums">
              <div className="font-medium truncate" title={file.name}>
                {file.name}
              </div>
              <div className={isDark ? 'text-zinc-400' : 'text-zinc-500'}>
                {totalPages} {totalPages === 1 ? 'page' : 'pages'} · {widthMm} × {heightMm} mm
              </div>
            </div>
          </div>

          {/* Import Settings */}
          <div className="space-y-4">
            {/* Import As Mode */}
            <div>
              <div className="text-[11px] font-semibold uppercase tracking-wider opacity-75 mb-1.5">
                Import Text &amp; Graphics As
              </div>
              <div className="space-y-1.5">
                <label
                  className={`flex items-start gap-2.5 p-2 rounded border cursor-pointer transition-colors ${
                    mode === 'vector'
                      ? isDark
                        ? 'bg-sky-500/15 border-sky-500/70'
                        : 'bg-sky-50 border-sky-500'
                      : `${subPanelBg} hover:border-zinc-400`
                  }`}
                >
                  <input
                    type="radio"
                    name="pdfImportMode"
                    checked={mode === 'vector'}
                    onChange={() => setMode('vector')}
                    className="mt-0.5 accent-sky-600"
                  />
                  <div className="text-xs">
                    <div className="font-semibold flex items-center gap-1.5">
                      <Layers className="w-3.5 h-3.5 text-sky-500" />
                      <span>Editable Vectors &amp; Text</span>
                    </div>
                    <div className={`text-[11px] mt-0.5 ${isDark ? 'text-zinc-400' : 'text-zinc-500'}`}>
                      Converts shapes into editable paths, text into editable text, and preserves embedded images.
                    </div>
                  </div>
                </label>

                <label
                  className={`flex items-start gap-2.5 p-2 rounded border cursor-pointer transition-colors ${
                    mode === 'bitmap'
                      ? isDark
                        ? 'bg-sky-500/15 border-sky-500/70'
                        : 'bg-sky-50 border-sky-500'
                      : `${subPanelBg} hover:border-zinc-400`
                  }`}
                >
                  <input
                    type="radio"
                    name="pdfImportMode"
                    checked={mode === 'bitmap'}
                    onChange={() => setMode('bitmap')}
                    className="mt-0.5 accent-sky-600"
                  />
                  <div className="text-xs flex-1">
                    <div className="font-semibold flex items-center gap-1.5">
                      <ImageIcon className="w-3.5 h-3.5 text-emerald-500" />
                      <span>High-Resolution Page Render</span>
                    </div>
                    <div className={`text-[11px] mt-0.5 ${isDark ? 'text-zinc-400' : 'text-zinc-500'}`}>
                      Preserves complex shading, fonts, and effects as a crisp bitmap.
                    </div>
                    {mode === 'bitmap' && (
                      <div className="mt-2 flex items-center gap-2">
                        <span className="text-[11px] opacity-80">Resolution:</span>
                        <select
                          value={dpi}
                          onChange={(e) => setDpi(Number(e.target.value))}
                          className={`px-2 py-0.5 text-[11px] rounded border outline-none tabular-nums ${inputCls}`}
                        >
                          <option value={150}>150 DPI</option>
                          <option value={200}>200 DPI</option>
                          <option value={300}>300 DPI</option>
                        </select>
                      </div>
                    )}
                  </div>
                </label>
              </div>
            </div>

            {/* Page Selection */}
            <div>
              <div className="text-[11px] font-semibold uppercase tracking-wider opacity-75 mb-1.5">
                Select Pages
              </div>
              <div className="space-y-1.5 text-xs">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="radio"
                    name="pdfPageScope"
                    checked={pageScope === 'single'}
                    onChange={() => setPageScope('single')}
                    className="accent-sky-600"
                  />
                  <span>Page:</span>
                  <input
                    type="number"
                    min={1}
                    max={totalPages}
                    value={singlePage}
                    disabled={pageScope !== 'single'}
                    onChange={(e) => {
                      const val = Math.max(1, Math.min(totalPages, Number(e.target.value) || 1));
                      setSinglePage(val);
                    }}
                    className={`w-16 px-2 py-0.5 rounded border text-xs outline-none tabular-nums disabled:opacity-50 ${inputCls}`}
                  />
                  <span className={`text-[11px] tabular-nums ${isDark ? 'text-zinc-400' : 'text-zinc-500'}`}>
                    of {totalPages}
                  </span>
                </label>

                {totalPages > 1 && (
                  <>
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="radio"
                        name="pdfPageScope"
                        checked={pageScope === 'all'}
                        onChange={() => setPageScope('all')}
                        className="accent-sky-600"
                      />
                      <span>All pages ({totalPages})</span>
                    </label>

                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="radio"
                        name="pdfPageScope"
                        checked={pageScope === 'range'}
                        onChange={() => setPageScope('range')}
                        className="accent-sky-600"
                      />
                      <span>Range:</span>
                      <input
                        type="text"
                        value={rangeText}
                        disabled={pageScope !== 'range'}
                        onChange={(e) => setRangeText(e.target.value)}
                        placeholder="e.g. 1-3, 5"
                        className={`flex-1 px-2 py-0.5 rounded border text-xs outline-none tabular-nums disabled:opacity-50 ${inputCls}`}
                      />
                    </label>
                  </>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Footer actions */}
        <div
          className={`flex items-center justify-end gap-2 px-4 py-2.5 border-t ${
            isDark ? 'bg-[#23272e] border-[#3d424c]' : 'bg-zinc-50 border-zinc-200'
          }`}
        >
          <button
            type="button"
            onClick={onCancel}
            disabled={isImporting}
            className={`px-3.5 py-1.5 rounded text-xs font-medium border transition-colors ${
              isDark
                ? 'border-[#4a4f5a] hover:bg-white/10 text-zinc-200'
                : 'border-zinc-300 bg-white hover:bg-zinc-100 text-zinc-700'
            }`}
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={isImporting}
            className="px-4 py-1.5 rounded text-xs font-semibold bg-[#0078d7] hover:bg-[#106ebe] text-white flex items-center gap-1.5 disabled:opacity-60 transition-colors"
          >
            {isImporting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            <span>{isImporting ? 'Importing PDF...' : 'Import'}</span>
          </button>
        </div>
      </form>
    </div>
  );
};
