import React, { useEffect, useMemo, useState } from 'react';
import { jsPDF } from 'jspdf';
import { Grid2X2, LayoutTemplate, Printer, FileDown, ChevronLeft, ChevronRight, X, Scissors } from 'lucide-react';
import { PageConfig, ThemeMode } from '../types';

export interface PrintPreviewModalProps {
  isOpen: boolean;
  onClose: () => void;
  documentName: string;
  pageConfig: PageConfig;
  pageImages: string[];
  defaultImposition?: boolean;
  theme?: ThemeMode;
}

type SheetPresetId = 'a4_portrait' | 'a4_landscape' | 'letter_portrait' | 'a3_portrait' | 'doc_size';

const SHEET_PRESETS_MM: Record<Exclude<SheetPresetId, 'doc_size'>, { label: string; wMm: number; hMm: number }> = {
  a4_portrait: { label: 'A4 Portrait (210 × 297 mm)', wMm: 210, hMm: 297 },
  a4_landscape: { label: 'A4 Landscape (297 × 210 mm)', wMm: 297, hMm: 210 },
  letter_portrait: { label: 'Letter (215.9 × 279.4 mm)', wMm: 215.9, hMm: 279.4 },
  a3_portrait: { label: 'A3 Portrait (297 × 420 mm)', wMm: 297, hMm: 420 },
};

const PX_PER_MM = 96 / 25.4;

export const PrintPreviewModal: React.FC<PrintPreviewModalProps> = ({
  isOpen,
  onClose,
  documentName,
  pageConfig,
  pageImages,
  defaultImposition = false,
  theme = 'light',
}) => {
  const isDark = theme === 'dark';
  const [impositionEnabled, setImpositionEnabled] = useState<boolean>(defaultImposition);
  const [sheetPreset, setSheetPreset] = useState<SheetPresetId>('a4_portrait');
  const [cols, setCols] = useState<number>(2);
  const [rows, setRows] = useState<number>(5);
  const [marginMm, setMarginMm] = useState<number>(8);
  const [gutterXMm, setGutterXMm] = useState<number>(4);
  const [gutterYMm, setGutterYMm] = useState<number>(4);
  const [cropMarks, setCropMarks] = useState<boolean>(true);
  const [scaleToFit, setScaleToFit] = useState<boolean>(true);
  const [activeSheetIdx, setActiveSheetIdx] = useState<number>(0);
  const [isExporting, setIsExporting] = useState<boolean>(false);
  const [printSheetsDataUrls, setPrintSheetsDataUrls] = useState<string[]>([]);

  useEffect(() => {
    if (!isOpen) return;
    setImpositionEnabled(defaultImposition);
    setActiveSheetIdx(0);
    setPrintSheetsDataUrls([]);
  }, [isOpen, defaultImposition, pageImages.length]);

  const sheetDimsMm = useMemo(() => {
    if (!impositionEnabled || sheetPreset === 'doc_size') {
      return {
        wMm: Math.max(20, pageConfig.width / PX_PER_MM),
        hMm: Math.max(20, pageConfig.height / PX_PER_MM),
      };
    }
    return SHEET_PRESETS_MM[sheetPreset];
  }, [impositionEnabled, sheetPreset, pageConfig.width, pageConfig.height]);

  const effectiveCols = impositionEnabled ? Math.max(1, Math.min(10, cols)) : 1;
  const effectiveRows = impositionEnabled ? Math.max(1, Math.min(10, rows)) : 1;
  const slotsPerSheet = effectiveCols * effectiveRows;
  const totalPages = Math.max(1, pageImages.length);
  const totalSheets = Math.max(1, Math.ceil(totalPages / slotsPerSheet));

  useEffect(() => {
    if (activeSheetIdx >= totalSheets) {
      setActiveSheetIdx(Math.max(0, totalSheets - 1));
    }
  }, [activeSheetIdx, totalSheets]);

  const layoutGeometry = useMemo(() => {
    const sw = sheetDimsMm.wMm;
    const sh = sheetDimsMm.hMm;
    const m = impositionEnabled ? Math.max(0, marginMm) : 0;
    const gx = impositionEnabled ? Math.max(0, gutterXMm) : 0;
    const gy = impositionEnabled ? Math.max(0, gutterYMm) : 0;

    const availW = Math.max(10, sw - m * 2 - gx * (effectiveCols - 1));
    const availH = Math.max(10, sh - m * 2 - gy * (effectiveRows - 1));
    const cellW = availW / effectiveCols;
    const cellH = availH / effectiveRows;

    const docWMm = Math.max(5, pageConfig.width / PX_PER_MM);
    const docHMm = Math.max(5, pageConfig.height / PX_PER_MM);
    const ratio = scaleToFit
      ? Math.min(cellW / docWMm, cellH / docHMm)
      : Math.min(1, Math.min(cellW / docWMm, cellH / docHMm));

    const itemW = impositionEnabled ? docWMm * ratio : sw;
    const itemH = impositionEnabled ? docHMm * ratio : sh;

    const slots: Array<{
      slotIdx: number;
      xMm: number;
      yMm: number;
      wMm: number;
      hMm: number;
    }> = [];

    for (let r = 0; r < effectiveRows; r++) {
      for (let c = 0; c < effectiveCols; c++) {
        const cx = impositionEnabled ? m + c * (cellW + gx) + (cellW - itemW) * 0.5 : 0;
        const cy = impositionEnabled ? m + r * (cellH + gy) + (cellH - itemH) * 0.5 : 0;
        slots.push({
          slotIdx: r * effectiveCols + c,
          xMm: cx,
          yMm: cy,
          wMm: itemW,
          hMm: itemH,
        });
      }
    }

    return { sw, sh, slots };
  }, [
    sheetDimsMm,
    impositionEnabled,
    marginMm,
    gutterXMm,
    gutterYMm,
    effectiveCols,
    effectiveRows,
    pageConfig.width,
    pageConfig.height,
    scaleToFit,
  ]);

  if (!isOpen) return null;

  const currentSheetStart = activeSheetIdx * slotsPerSheet;
  const currentSheetImages = pageImages.slice(currentSheetStart, currentSheetStart + slotsPerSheet);

  const applyAutoFitColsRows = () => {
    const preset = sheetPreset === 'doc_size' ? 'a4_portrait' : sheetPreset;
    if (sheetPreset === 'doc_size') setSheetPreset('a4_portrait');
    const target = SHEET_PRESETS_MM[preset];
    const docW = Math.max(10, pageConfig.width / PX_PER_MM);
    const docH = Math.max(10, pageConfig.height / PX_PER_MM);
    const fitC = Math.max(1, Math.min(10, Math.floor((target.wMm - marginMm * 2 + gutterXMm) / (docW + gutterXMm))));
    const fitR = Math.max(1, Math.min(10, Math.floor((target.hMm - marginMm * 2 + gutterYMm) / (docH + gutterYMm))));
    setCols(fitC);
    setRows(fitR);
    setImpositionEnabled(true);
  };

  const renderAllImposedSheets = async (): Promise<string[]> => {
    const loadedImgs = await Promise.all(
      pageImages.map(
        (src) =>
          new Promise<HTMLImageElement>((resolve, reject) => {
            const img = new Image();
            img.onload = () => resolve(img);
            img.onerror = reject;
            img.src = src;
          })
      )
    );

    const dpiScale = 150 / 25.4; // crisp 150 DPI sheet canvas
    const pxW = Math.round(layoutGeometry.sw * dpiScale);
    const pxH = Math.round(layoutGeometry.sh * dpiScale);
    const sheetUrls: string[] = [];

    for (let s = 0; s < totalSheets; s++) {
      const c = document.createElement('canvas');
      c.width = pxW;
      c.height = pxH;
      const ctx = c.getContext('2d');
      if (!ctx) continue;

      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, pxW, pxH);

      const start = s * slotsPerSheet;
      for (let i = 0; i < slotsPerSheet; i++) {
        const img = loadedImgs[start + i];
        if (!img) break;
        const slot = layoutGeometry.slots[i];
        const x = slot.xMm * dpiScale;
        const y = slot.yMm * dpiScale;
        const w = slot.wMm * dpiScale;
        const h = slot.hMm * dpiScale;
        ctx.drawImage(img, x, y, w, h);

        if (impositionEnabled && cropMarks) {
          ctx.strokeStyle = '#334155';
          ctx.lineWidth = Math.max(1, dpiScale * 0.25);
          const mLen = 3.2 * dpiScale;
          const gap = 0.8 * dpiScale;
          const corners = [
            [x, y, -1, -1],
            [x + w, y, 1, -1],
            [x, y + h, -1, 1],
            [x + w, y + h, 1, 1],
          ];
          ctx.beginPath();
          corners.forEach(([cx, cy, sxDir, syDir]) => {
            ctx.moveTo(cx + sxDir * gap, cy);
            ctx.lineTo(cx + sxDir * (gap + mLen), cy);
            ctx.moveTo(cx, cy + syDir * gap);
            ctx.lineTo(cx, cy + syDir * (gap + mLen));
          });
          ctx.stroke();
        }
      }

      sheetUrls.push(c.toDataURL('image/png'));
    }

    return sheetUrls;
  };

  const handlePublishImposedPdf = async () => {
    if (isExporting) return;
    setIsExporting(true);
    try {
      const sheets = await renderAllImposedSheets();
      const swPt = (layoutGeometry.sw / 25.4) * 72;
      const shPt = (layoutGeometry.sh / 25.4) * 72;
      const orientation = swPt > shPt ? 'landscape' : 'portrait';
      const pdf = new jsPDF({
        orientation,
        unit: 'pt',
        format: [swPt, shPt],
      });

      sheets.forEach((dataUrl, idx) => {
        if (idx > 0) pdf.addPage([swPt, shPt], orientation);
        pdf.addImage(dataUrl, 'PNG', 0, 0, swPt, shPt);
      });

      const base = (documentName || 'design').replace(/\.[^/.]+$/, '');
      pdf.save(impositionEnabled ? `${base}-imposed.pdf` : `${base}.pdf`);
    } finally {
      setIsExporting(false);
    }
  };

  const handleBrowserPrint = async () => {
    if (isExporting) return;
    setIsExporting(true);
    try {
      const sheets = await renderAllImposedSheets();
      setPrintSheetsDataUrls(sheets);
      setTimeout(() => {
        window.print();
      }, 120);
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <>
      <div className="fixed inset-0 bg-black/25 flex items-center justify-center z-[75] select-none font-sans p-4 print:hidden">
        <div
          className={`rounded-lg border w-[980px] max-w-[96vw] h-[88vh] shadow-2xl flex flex-col overflow-hidden ${
            isDark ? 'bg-[#3c3f45] border-[#5b6068] text-zinc-100' : 'bg-[#f4f5f7] border-[#9ea4ae] text-zinc-900'
          }`}
        >
          {/* Header */}
          <div
            className={`px-4 py-2.5 flex items-center justify-between border-b shrink-0 ${
              isDark ? 'bg-[#31343a] border-[#52565e]' : 'bg-[#e5e7eb] border-[#c4c8d0]'
            }`}
          >
            <div className="flex items-center gap-2 text-xs font-bold">
              <Printer className="w-4 h-4 text-[#0078d7]" />
              <span>
                Print Preview &amp; Imposition Layout — {documentName} ({totalPages} {totalPages === 1 ? 'Page' : 'Pages'})
              </span>
            </div>
            <button
              onClick={onClose}
              className={`p-1 rounded cursor-pointer ${
                isDark ? 'hover:bg-zinc-700 text-zinc-300' : 'hover:bg-zinc-300 text-zinc-700'
              }`}
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Body: Left Imposition Controls + Right Live Sheet Preview */}
          <div className="flex-1 flex min-h-0 overflow-hidden">
            {/* Left Sidebar */}
            <aside
              className={`w-72 border-r p-3.5 overflow-y-auto space-y-4 text-xs shrink-0 ${
                isDark ? 'bg-[#35383e] border-[#52565e]' : 'bg-white border-zinc-300'
              }`}
            >
              {/* Mode Toggle */}
              <div className="space-y-1.5">
                <div className="text-[11px] font-bold uppercase tracking-wider opacity-75">Print Layout Mode</div>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => setImpositionEnabled(false)}
                    className={`px-2 py-2 rounded border text-[11px] font-medium flex flex-col items-center gap-1 cursor-pointer ${
                      !impositionEnabled
                        ? 'bg-[#0078d7] text-white border-[#0078d7]'
                        : isDark
                        ? 'bg-[#2a2d33] border-zinc-600 text-zinc-200'
                        : 'bg-zinc-50 border-zinc-300 text-zinc-800'
                    }`}
                  >
                    <LayoutTemplate className="w-4 h-4" />
                    <span>Single Page</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setImpositionEnabled(true)}
                    className={`px-2 py-2 rounded border text-[11px] font-medium flex flex-col items-center gap-1 cursor-pointer ${
                      impositionEnabled
                        ? 'bg-[#0078d7] text-white border-[#0078d7]'
                        : isDark
                        ? 'bg-[#2a2d33] border-zinc-600 text-zinc-200'
                        : 'bg-zinc-50 border-zinc-300 text-zinc-800'
                    }`}
                  >
                    <Grid2X2 className="w-4 h-4" />
                    <span>Imposition Tool</span>
                  </button>
                </div>
              </div>

              {impositionEnabled && (
                <div className="space-y-3 pt-2 border-t border-zinc-500/25">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold uppercase tracking-wider opacity-75">
                      Imposition Layout
                    </span>
                    <span className="px-1.5 py-0.5 rounded bg-[#0078d7]/15 text-[#0078d7] text-[10px] font-semibold">
                      {effectiveCols * effectiveRows} / sheet
                    </span>
                  </div>

                  {/* Sheet Size */}
                  <div className="space-y-1">
                    <label className="block text-[11px] opacity-80">Printer Sheet Size</label>
                    <select
                      value={sheetPreset}
                      onChange={(e) => setSheetPreset(e.target.value as SheetPresetId)}
                      className={`w-full h-7 px-2 text-[11px] rounded border outline-none ${
                        isDark ? 'bg-[#25282e] border-zinc-600 text-zinc-100' : 'bg-white border-zinc-300 text-zinc-900'
                      }`}
                    >
                      <option value="a4_portrait">A4 Portrait (210 × 297 mm)</option>
                      <option value="a4_landscape">A4 Landscape (297 × 210 mm)</option>
                      <option value="letter_portrait">Letter (8.5 × 11 in)</option>
                      <option value="a3_portrait">A3 Portrait (297 × 420 mm)</option>
                      <option value="doc_size">Current Page Size</option>
                    </select>
                  </div>

                  {/* Quick Card Presets */}
                  <div className="space-y-1">
                    <label className="block text-[11px] opacity-80">Quick Presets</label>
                    <div className="grid grid-cols-2 gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          setSheetPreset('a4_portrait');
                          setCols(2);
                          setRows(5);
                        }}
                        className={`px-2 py-1 rounded text-[10.5px] border cursor-pointer ${
                          isDark ? 'bg-[#2a2d33] border-zinc-600 hover:bg-zinc-700' : 'bg-zinc-50 border-zinc-300 hover:bg-zinc-100'
                        }`}
                      >
                        10 Cards (2×5 A4)
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setSheetPreset('a4_portrait');
                          setCols(2);
                          setRows(4);
                        }}
                        className={`px-2 py-1 rounded text-[10.5px] border cursor-pointer ${
                          isDark ? 'bg-[#2a2d33] border-zinc-600 hover:bg-zinc-700' : 'bg-zinc-50 border-zinc-300 hover:bg-zinc-100'
                        }`}
                      >
                        8 Cards (2×4 A4)
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setCols(2);
                          setRows(2);
                        }}
                        className={`px-2 py-1 rounded text-[10.5px] border cursor-pointer ${
                          isDark ? 'bg-[#2a2d33] border-zinc-600 hover:bg-zinc-700' : 'bg-zinc-50 border-zinc-300 hover:bg-zinc-100'
                        }`}
                      >
                        4-Up (2×2)
                      </button>
                      <button
                        type="button"
                        onClick={applyAutoFitColsRows}
                        className={`px-2 py-1 rounded text-[10.5px] border cursor-pointer ${
                          isDark ? 'bg-[#2a2d33] border-zinc-600 hover:bg-zinc-700' : 'bg-zinc-50 border-zinc-300 hover:bg-zinc-100'
                        }`}
                      >
                        Auto-Fit Sheet
                      </button>
                    </div>
                  </div>

                  {/* Columns & Rows */}
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[11px] opacity-80 mb-0.5">Columns Across</label>
                      <input
                        type="number"
                        min={1}
                        max={10}
                        value={cols}
                        onChange={(e) => setCols(Math.max(1, Math.min(10, Number(e.target.value) || 1)))}
                        className={`w-full h-7 px-2 text-xs rounded border outline-none ${
                          isDark ? 'bg-[#25282e] border-zinc-600 text-zinc-100' : 'bg-white border-zinc-300 text-zinc-900'
                        }`}
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] opacity-80 mb-0.5">Rows Down</label>
                      <input
                        type="number"
                        min={1}
                        max={10}
                        value={rows}
                        onChange={(e) => setRows(Math.max(1, Math.min(10, Number(e.target.value) || 1)))}
                        className={`w-full h-7 px-2 text-xs rounded border outline-none ${
                          isDark ? 'bg-[#25282e] border-zinc-600 text-zinc-100' : 'bg-white border-zinc-300 text-zinc-900'
                        }`}
                      />
                    </div>
                  </div>

                  {/* Gutters & Margins */}
                  <div className="grid grid-cols-3 gap-1.5">
                    <div>
                      <label className="block text-[10.5px] opacity-80 mb-0.5">Margin mm</label>
                      <input
                        type="number"
                        min={0}
                        max={40}
                        value={marginMm}
                        onChange={(e) => setMarginMm(Math.max(0, Number(e.target.value) || 0))}
                        className={`w-full h-7 px-1.5 text-xs rounded border outline-none ${
                          isDark ? 'bg-[#25282e] border-zinc-600 text-zinc-100' : 'bg-white border-zinc-300 text-zinc-900'
                        }`}
                      />
                    </div>
                    <div>
                      <label className="block text-[10.5px] opacity-80 mb-0.5">Gap X mm</label>
                      <input
                        type="number"
                        min={0}
                        max={30}
                        value={gutterXMm}
                        onChange={(e) => setGutterXMm(Math.max(0, Number(e.target.value) || 0))}
                        className={`w-full h-7 px-1.5 text-xs rounded border outline-none ${
                          isDark ? 'bg-[#25282e] border-zinc-600 text-zinc-100' : 'bg-white border-zinc-300 text-zinc-900'
                        }`}
                      />
                    </div>
                    <div>
                      <label className="block text-[10.5px] opacity-80 mb-0.5">Gap Y mm</label>
                      <input
                        type="number"
                        min={0}
                        max={30}
                        value={gutterYMm}
                        onChange={(e) => setGutterYMm(Math.max(0, Number(e.target.value) || 0))}
                        className={`w-full h-7 px-1.5 text-xs rounded border outline-none ${
                          isDark ? 'bg-[#25282e] border-zinc-600 text-zinc-100' : 'bg-white border-zinc-300 text-zinc-900'
                        }`}
                      />
                    </div>
                  </div>

                  {/* Checkboxes */}
                  <div className="space-y-1.5 pt-1">
                    <label className="flex items-center gap-2 cursor-pointer text-[11px]">
                      <input
                        type="checkbox"
                        checked={cropMarks}
                        onChange={(e) => setCropMarks(e.target.checked)}
                        className="accent-[#0078d7]"
                      />
                      <Scissors className="w-3.5 h-3.5 opacity-75" />
                      <span>Show Crop / Cut Marks</span>
                    </label>
                    <label className="flex items-center gap-2 cursor-pointer text-[11px]">
                      <input
                        type="checkbox"
                        checked={scaleToFit}
                        onChange={(e) => setScaleToFit(e.target.checked)}
                        className="accent-[#0078d7]"
                      />
                      <span>Scale cards to fit grid cell</span>
                    </label>
                  </div>
                </div>
              )}

              {/* Sheet Summary */}
              <div
                className={`p-2.5 rounded border text-[11px] space-y-1 ${
                  isDark ? 'bg-[#2b2e34] border-zinc-600 text-zinc-300' : 'bg-zinc-50 border-zinc-200 text-zinc-700'
                }`}
              >
                <div className="font-semibold">Print Summary</div>
                <div>Document Pages: {totalPages}</div>
                <div>Total Print Sheets: {totalSheets}</div>
                <div>
                  Sheet Size: {Math.round(layoutGeometry.sw)} × {Math.round(layoutGeometry.sh)} mm
                </div>
              </div>
            </aside>

            {/* Center Sheet Preview */}
            <div className="flex-1 flex flex-col bg-[#222429] min-w-0 overflow-hidden">
              {/* Pagination Bar */}
              <div className="px-4 py-2 bg-[#2a2d33] border-b border-zinc-700 flex items-center justify-between text-xs text-zinc-200 shrink-0">
                <span>
                  Sheet {activeSheetIdx + 1} of {totalSheets} (Showing Pages {currentSheetStart + 1}–
                  {Math.min(totalPages, currentSheetStart + currentSheetImages.length)} of {totalPages})
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={activeSheetIdx === 0}
                    onClick={() => setActiveSheetIdx((i) => Math.max(0, i - 1))}
                    className="p-1 rounded bg-zinc-700 hover:bg-zinc-600 disabled:opacity-40 cursor-pointer"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={activeSheetIdx >= totalSheets - 1}
                    onClick={() => setActiveSheetIdx((i) => Math.min(totalSheets - 1, i + 1))}
                    className="p-1 rounded bg-zinc-700 hover:bg-zinc-600 disabled:opacity-40 cursor-pointer"
                  >
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {/* Sheet SVG Preview */}
              <div className="flex-1 overflow-auto p-6 flex items-center justify-center">
                <div
                  className="bg-white shadow-2xl border border-zinc-400 relative"
                  style={{
                    aspectRatio: `${layoutGeometry.sw} / ${layoutGeometry.sh}`,
                    height: layoutGeometry.sh >= layoutGeometry.sw ? 'min(62vh, 540px)' : 'auto',
                    width: layoutGeometry.sw > layoutGeometry.sh ? 'min(64vw, 600px)' : 'auto',
                    maxWidth: '100%',
                    maxHeight: '100%',
                  }}
                >
                  <svg
                    viewBox={`0 0 ${layoutGeometry.sw} ${layoutGeometry.sh}`}
                    className="w-full h-full block"
                  >
                    <rect x={0} y={0} width={layoutGeometry.sw} height={layoutGeometry.sh} fill="#ffffff" />
                    {currentSheetImages.map((dataUrl, idx) => {
                      const slot = layoutGeometry.slots[idx];
                      if (!slot) return null;
                      return (
                        <g key={idx}>
                          <image
                            href={dataUrl}
                            x={slot.xMm}
                            y={slot.yMm}
                            width={slot.wMm}
                            height={slot.hMm}
                            preserveAspectRatio="none"
                          />
                          {impositionEnabled && (
                            <rect
                              x={slot.xMm}
                              y={slot.yMm}
                              width={slot.wMm}
                              height={slot.hMm}
                              fill="none"
                              stroke="rgba(148,163,184,0.35)"
                              strokeWidth={0.25}
                            />
                          )}
                          {impositionEnabled && cropMarks && (
                            <g stroke="#334155" strokeWidth={0.3}>
                              {/* Top-left */}
                              <line x1={slot.xMm - 4} y1={slot.yMm} x2={slot.xMm - 0.8} y2={slot.yMm} />
                              <line x1={slot.xMm} y1={slot.yMm - 4} x2={slot.xMm} y2={slot.yMm - 0.8} />
                              {/* Top-right */}
                              <line x1={slot.xMm + slot.wMm + 0.8} y1={slot.yMm} x2={slot.xMm + slot.wMm + 4} y2={slot.yMm} />
                              <line x1={slot.xMm + slot.wMm} y1={slot.yMm - 4} x2={slot.xMm + slot.wMm} y2={slot.yMm - 0.8} />
                              {/* Bottom-left */}
                              <line x1={slot.xMm - 4} y1={slot.yMm + slot.hMm} x2={slot.xMm - 0.8} y2={slot.yMm + slot.hMm} />
                              <line x1={slot.xMm} y1={slot.yMm + slot.hMm + 0.8} x2={slot.xMm} y2={slot.yMm + slot.hMm + 4} />
                              {/* Bottom-right */}
                              <line
                                x1={slot.xMm + slot.wMm + 0.8}
                                y1={slot.yMm + slot.hMm}
                                x2={slot.xMm + slot.wMm + 4}
                                y2={slot.yMm + slot.hMm}
                              />
                              <line
                                x1={slot.xMm + slot.wMm}
                                y1={slot.yMm + slot.hMm + 0.8}
                                x2={slot.xMm + slot.wMm}
                                y2={slot.yMm + slot.hMm + 4}
                              />
                            </g>
                          )}
                        </g>
                      );
                    })}
                  </svg>
                </div>
              </div>
            </div>
          </div>

          {/* Footer */}
          <div
            className={`px-4 py-2.5 border-t flex items-center justify-end gap-2 shrink-0 ${
              isDark ? 'bg-[#31343a] border-[#52565e]' : 'bg-[#e5e7eb] border-[#c4c8d0]'
            }`}
          >
            <button
              type="button"
              disabled={isExporting}
              onClick={handlePublishImposedPdf}
              className="px-3.5 py-1.5 bg-red-600 hover:bg-red-500 disabled:opacity-50 text-white rounded text-xs font-medium flex items-center gap-1.5 cursor-pointer"
            >
              <FileDown className="w-3.5 h-3.5" />
              <span>{impositionEnabled ? 'Publish Imposed PDF' : 'Publish to PDF'}</span>
            </button>
            <button
              type="button"
              disabled={isExporting}
              onClick={handleBrowserPrint}
              className="px-4 py-1.5 bg-[#0078d7] hover:bg-[#0063b1] disabled:opacity-50 text-white rounded text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>{isExporting ? 'Preparing...' : 'Print...'}</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className={`px-3 py-1.5 rounded text-xs border cursor-pointer ${
                isDark ? 'bg-[#3d4047] border-zinc-600 hover:bg-zinc-700 text-zinc-200' : 'bg-white border-zinc-300 hover:bg-zinc-100 text-zinc-800'
              }`}
            >
              Close
            </button>
          </div>
        </div>
      </div>

      {/* Dedicated @media print container (no window.open needed) */}
      {printSheetsDataUrls.length > 0 && (
        <div className="hidden print:block fixed inset-0 bg-white z-[9999]">
          {printSheetsDataUrls.map((url, idx) => (
            <div
              key={idx}
              className="w-full h-screen flex items-center justify-center break-after-page"
              style={{ pageBreakAfter: idx < printSheetsDataUrls.length - 1 ? 'always' : 'auto' }}
            >
              <img src={url} alt={`Sheet ${idx + 1}`} className="max-w-full max-h-full object-contain" />
            </div>
          ))}
        </div>
      )}
    </>
  );
};
