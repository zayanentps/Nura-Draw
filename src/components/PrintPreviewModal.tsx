import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { jsPDF } from 'jspdf';
import { Grid2X2, LayoutTemplate, Printer, FileDown, ChevronLeft, ChevronRight, X, Scissors, AlertTriangle } from 'lucide-react';
import { PageConfig, ThemeMode } from '../types';

export interface PrintPreviewModalProps {
  isOpen: boolean;
  onClose: () => void;
  documentName: string;
  pageConfig: PageConfig;
  pages?: PageConfig[];
  activePageIndex?: number;
  pageImages: string[];
  defaultImposition?: boolean;
  theme?: ThemeMode;
}

type SheetPresetId = 'a4_portrait' | 'a4_landscape' | 'letter_portrait' | 'a3_portrait' | 'doc_size';
type PrintScaleMode = 'actual' | 'fit' | 'custom';
type PrintRangeMode = 'all' | 'current' | 'custom';

const SHEET_PRESETS_MM: Record<Exclude<SheetPresetId, 'doc_size'>, { label: string; wMm: number; hMm: number }> = {
  a4_portrait: { label: 'A4 Portrait (210 × 297 mm)', wMm: 210, hMm: 297 },
  a4_landscape: { label: 'A4 Landscape (297 × 210 mm)', wMm: 297, hMm: 210 },
  letter_portrait: { label: 'Letter (215.9 × 279.4 mm)', wMm: 215.9, hMm: 279.4 },
  a3_portrait: { label: 'A3 Portrait (297 × 420 mm)', wMm: 297, hMm: 420 },
};

const PX_PER_MM = 96 / 25.4;

/**
 * Parses a human page range like "2", "2-4", "1, 3-5" into valid 0-based indices.
 * Preserves user-specified order while deduplicating repeated pages.
 */
export function parsePrintPageRange(rangeText: string, totalPages: number): number[] {
  const maxPage = Math.max(1, totalPages);
  const seen = new Set<number>();
  const out: number[] = [];

  const tokens = (rangeText || '')
    .split(',')
    .map((t) => t.trim())
    .filter(Boolean);

  for (const token of tokens) {
    const dashMatch = token.match(/^(\d+)\s*-\s*(\d+)$/);
    if (dashMatch) {
      let a = Math.max(1, Math.min(maxPage, parseInt(dashMatch[1], 10)));
      let b = Math.max(1, Math.min(maxPage, parseInt(dashMatch[2], 10)));
      const step = a <= b ? 1 : -1;
      for (let p = a; step > 0 ? p <= b : p >= b; p += step) {
        const idx = p - 1;
        if (!seen.has(idx)) {
          seen.add(idx);
          out.push(idx);
        }
      }
      continue;
    }

    const singleMatch = token.match(/^(\d+)$/);
    if (singleMatch) {
      const p = Math.max(1, Math.min(maxPage, parseInt(singleMatch[1], 10)));
      const idx = p - 1;
      if (!seen.has(idx)) {
        seen.add(idx);
        out.push(idx);
      }
    }
  }

  return out;
}

export const PrintPreviewModal: React.FC<PrintPreviewModalProps> = ({
  isOpen,
  onClose,
  documentName,
  pageConfig,
  pages,
  activePageIndex = 0,
  pageImages,
  defaultImposition = false,
  theme = 'light',
}) => {
  const isDark = theme === 'dark';
  const [impositionEnabled, setImpositionEnabled] = useState<boolean>(defaultImposition);
  const [singleSheetPreset, setSingleSheetPreset] = useState<SheetPresetId>('doc_size');
  const [impositionSheetPreset, setImpositionSheetPreset] = useState<SheetPresetId>('a4_portrait');
  const [printScaleMode, setPrintScaleMode] = useState<PrintScaleMode>('actual');
  const [customScalePct, setCustomScalePct] = useState<number>(100);
  const [printRangeMode, setPrintRangeMode] = useState<PrintRangeMode>('all');
  const [customRangeText, setCustomRangeText] = useState<string>('1');
  const [cols, setCols] = useState<number>(2);
  const [rows, setRows] = useState<number>(5);
  const [marginMm, setMarginMm] = useState<number>(8);
  const [gutterXMm, setGutterXMm] = useState<number>(4);
  const [gutterYMm, setGutterYMm] = useState<number>(4);
  const [cropMarks, setCropMarks] = useState<boolean>(true);
  const [activeSheetIdx, setActiveSheetIdx] = useState<number>(0);
  const [isExporting, setIsExporting] = useState<boolean>(false);
  const [printSheetsDataUrls, setPrintSheetsDataUrls] = useState<string[]>([]);
  const savedTitleRef = useRef<string | null>(null);

  const safeActivePageIdx = Math.max(0, Math.min(Math.max(0, pageImages.length - 1), activePageIndex));

  const sheetPreset = impositionEnabled ? impositionSheetPreset : singleSheetPreset;
  const setSheetPreset = (next: SheetPresetId) => {
    if (impositionEnabled) {
      setImpositionSheetPreset(next);
    } else {
      setSingleSheetPreset(next);
    }
  };

  useEffect(() => {
    const restoreAfterPrint = () => {
      document.body.classList.remove('nura-printing-active');
      if (savedTitleRef.current !== null) {
        document.title = savedTitleRef.current;
        savedTitleRef.current = null;
      }
    };
    window.addEventListener('afterprint', restoreAfterPrint);
    return () => {
      window.removeEventListener('afterprint', restoreAfterPrint);
      restoreAfterPrint();
    };
  }, []);

  useEffect(() => {
    if (!isOpen) {
      document.body.classList.remove('nura-printing-active');
      if (savedTitleRef.current !== null) {
        document.title = savedTitleRef.current;
        savedTitleRef.current = null;
      }
      setPrintSheetsDataUrls((prev) => (prev.length === 0 ? prev : []));
      return;
    }

    const total = pageImages.length;
    const clampedActive = Math.max(0, Math.min(Math.max(0, total - 1), activePageIndex));
    setImpositionEnabled(defaultImposition);
    setSingleSheetPreset('doc_size');
    setPrintScaleMode('actual');
    setCustomScalePct(100);
    setPrintSheetsDataUrls((prev) => (prev.length === 0 ? prev : []));

    if (total > 1 && !defaultImposition && clampedActive > 0) {
      setPrintRangeMode('current');
      setCustomRangeText(String(clampedActive + 1));
      setActiveSheetIdx(0);
    } else {
      setPrintRangeMode('all');
      setCustomRangeText(total > 1 ? `1-${total}` : '1');
      setActiveSheetIdx(0);
    }
  }, [isOpen, defaultImposition, pageImages.length, activePageIndex]);

  const selectedPageEntries = useMemo(() => {
    const count = pageImages.length;
    if (count === 0) return [];
    let indices: number[];
    if (count === 1 || printRangeMode === 'all') {
      indices = Array.from({ length: count }, (_, i) => i);
    } else if (printRangeMode === 'current') {
      indices = [safeActivePageIdx];
    } else {
      const parsed = parsePrintPageRange(customRangeText, count);
      indices = parsed.length > 0 ? parsed : [safeActivePageIdx];
    }

    return indices.map((idx) => ({
      pageIndex: idx,
      pageNumber: idx + 1,
      src: pageImages[idx],
      config: pages?.[idx] || pageConfig,
    }));
  }, [pageImages, printRangeMode, safeActivePageIdx, customRangeText, pages, pageConfig]);

  const activeReferenceConfig = useMemo(() => {
    const previewEntry =
      selectedPageEntries[Math.min(selectedPageEntries.length - 1, Math.max(0, activeSheetIdx))] ||
      selectedPageEntries[0];
    return previewEntry?.config || pageConfig;
  }, [selectedPageEntries, activeSheetIdx, pageConfig]);

  const docWMm = Math.max(5, activeReferenceConfig.width / PX_PER_MM);
  const docHMm = Math.max(5, activeReferenceConfig.height / PX_PER_MM);

  const sheetDimsMm = useMemo(() => {
    if (sheetPreset === 'doc_size') {
      return {
        wMm: docWMm,
        hMm: docHMm,
      };
    }
    return SHEET_PRESETS_MM[sheetPreset];
  }, [sheetPreset, docWMm, docHMm]);

  const effectiveCols = impositionEnabled ? Math.max(1, Math.min(10, cols)) : 1;
  const effectiveRows = impositionEnabled ? Math.max(1, Math.min(10, rows)) : 1;
  const slotsPerSheet = effectiveCols * effectiveRows;
  const totalSelectedPages = Math.max(1, selectedPageEntries.length);
  const totalSheets = Math.max(1, Math.ceil(totalSelectedPages / slotsPerSheet));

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

    const availW = Math.max(5, sw - m * 2 - gx * (effectiveCols - 1));
    const availH = Math.max(5, sh - m * 2 - gy * (effectiveRows - 1));
    const cellW = availW / effectiveCols;
    const cellH = availH / effectiveRows;

    let ratio = 1;
    if (printScaleMode === 'fit') {
      ratio = Math.min(cellW / docWMm, cellH / docHMm);
    } else if (printScaleMode === 'custom') {
      ratio = Math.max(0.05, Math.min(10, (Number(customScalePct) || 100) / 100));
    } else {
      ratio = 1;
    }

    const itemW = docWMm * ratio;
    const itemH = docHMm * ratio;
    const overflowsCell = itemW > cellW + 0.15 || itemH > cellH + 0.15;

    const slots: Array<{
      slotIdx: number;
      xMm: number;
      yMm: number;
      wMm: number;
      hMm: number;
    }> = [];

    for (let r = 0; r < effectiveRows; r++) {
      for (let c = 0; c < effectiveCols; c++) {
        const cx = m + c * (cellW + gx) + (cellW - itemW) * 0.5;
        const cy = m + r * (cellH + gy) + (cellH - itemH) * 0.5;
        slots.push({
          slotIdx: r * effectiveCols + c,
          xMm: cx,
          yMm: cy,
          wMm: itemW,
          hMm: itemH,
        });
      }
    }

    return { sw, sh, cellW, cellH, itemW, itemH, ratio, overflowsCell, slots };
  }, [
    sheetDimsMm,
    impositionEnabled,
    marginMm,
    gutterXMm,
    gutterYMm,
    effectiveCols,
    effectiveRows,
    docWMm,
    docHMm,
    printScaleMode,
    customScalePct,
  ]);

  useEffect(() => {
    if (!isOpen) return;
    setPrintSheetsDataUrls((prev) => (prev.length === 0 ? prev : []));
  }, [isOpen, layoutGeometry, impositionEnabled, cropMarks, selectedPageEntries]);

  if (!isOpen) return null;

  const customParsedCount = parsePrintPageRange(customRangeText, pageImages.length).length;
  const currentSheetStart = activeSheetIdx * slotsPerSheet;
  const currentSheetEntries = selectedPageEntries.slice(currentSheetStart, currentSheetStart + slotsPerSheet);

  const applyAutoFitColsRows = () => {
    const preset = impositionSheetPreset === 'doc_size' ? 'a4_portrait' : impositionSheetPreset;
    if (impositionSheetPreset === 'doc_size') setImpositionSheetPreset('a4_portrait');
    const target = SHEET_PRESETS_MM[preset];
    const fitC = Math.max(1, Math.min(10, Math.floor((target.wMm - marginMm * 2 + gutterXMm) / (docWMm + gutterXMm))));
    const fitR = Math.max(1, Math.min(10, Math.floor((target.hMm - marginMm * 2 + gutterYMm) / (docHMm + gutterYMm))));
    setCols(fitC);
    setRows(fitR);
    setImpositionEnabled(true);
  };

  const renderSelectedSheets = async (onlySheetIdx?: number): Promise<string[]> => {
    const loadedEntries = await Promise.all(
      selectedPageEntries.map(
        (entry) =>
          new Promise<{ img: HTMLImageElement; entry: typeof entry }>((resolve, reject) => {
            const img = new Image();
            img.onload = () => resolve({ img, entry });
            img.onerror = reject;
            img.src = entry.src;
          })
      )
    );

    const rawDpiScale = 200 / 25.4;
    const maxSheetMm = Math.max(layoutGeometry.sw, layoutGeometry.sh);
    const dpiScale = maxSheetMm * rawDpiScale > 6000 ? 6000 / maxSheetMm : rawDpiScale;
    const pxW = Math.max(1, Math.round(layoutGeometry.sw * dpiScale));
    const pxH = Math.max(1, Math.round(layoutGeometry.sh * dpiScale));
    const sheetUrls: string[] = [];

    const sheetIndices =
      typeof onlySheetIdx === 'number' && onlySheetIdx >= 0 && onlySheetIdx < totalSheets
        ? [onlySheetIdx]
        : Array.from({ length: totalSheets }, (_, i) => i);

    for (const s of sheetIndices) {
      const c = document.createElement('canvas');
      c.width = pxW;
      c.height = pxH;
      const ctx = c.getContext('2d');
      if (!ctx) continue;

      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, pxW, pxH);

      const start = s * slotsPerSheet;
      for (let i = 0; i < slotsPerSheet; i++) {
        const loaded = loadedEntries[start + i];
        if (!loaded) break;
        const slot = layoutGeometry.slots[i];

        let x = slot.xMm * dpiScale;
        let y = slot.yMm * dpiScale;
        let w = slot.wMm * dpiScale;
        let h = slot.hMm * dpiScale;

        // If pages in a single-page job have mixed sizes, fit/scale each entry proportionally to its own config
        if (!impositionEnabled && pages && pages.length > 1) {
          const entryWMm = Math.max(5, loaded.entry.config.width / PX_PER_MM);
          const entryHMm = Math.max(5, loaded.entry.config.height / PX_PER_MM);
          let entryRatio = layoutGeometry.ratio;
          if (printScaleMode === 'fit') {
            entryRatio = Math.min(layoutGeometry.sw / entryWMm, layoutGeometry.sh / entryHMm);
          }
          const ewMm = entryWMm * entryRatio;
          const ehMm = entryHMm * entryRatio;
          x = ((layoutGeometry.sw - ewMm) * 0.5) * dpiScale;
          y = ((layoutGeometry.sh - ehMm) * 0.5) * dpiScale;
          w = ewMm * dpiScale;
          h = ehMm * dpiScale;
        }

        ctx.drawImage(loaded.img, x, y, w, h);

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
    if (isExporting || selectedPageEntries.length === 0) return;
    setIsExporting(true);
    try {
      const sheets = await renderSelectedSheets();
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

  const handleBrowserPrint = async (onlySheetIdx?: number) => {
    if (isExporting || selectedPageEntries.length === 0) return;
    setIsExporting(true);
    try {
      const sheets = await renderSelectedSheets(onlySheetIdx);
      await Promise.all(
        sheets.map(
          (src) =>
            new Promise<void>((resolve) => {
              const img = new Image();
              img.onload = () => resolve();
              img.onerror = () => resolve();
              img.src = src;
            })
        )
      );

      document.body.classList.add('nura-printing-active');
      if (savedTitleRef.current === null) {
        savedTitleRef.current = document.title;
      }
      document.title = '\u200B';
      setPrintSheetsDataUrls(sheets);

      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          window.print();
        });
      });
    } finally {
      setIsExporting(false);
    }
  };

  const sheetWidthCss = `${layoutGeometry.sw.toFixed(2)}mm`;
  const sheetHeightCss = `${layoutGeometry.sh.toFixed(2)}mm`;

  const printButtonLabel =
    isExporting
      ? 'Preparing...'
      : printRangeMode === 'current' && pageImages.length > 1
      ? `Print Page ${safeActivePageIdx + 1}...`
      : totalSheets > 1
      ? `Print All (${totalSheets})...`
      : 'Print...';

  const printPortalNode =
    printSheetsDataUrls.length > 0 && typeof document !== 'undefined'
      ? createPortal(
          <div id="nura-print-root" className="hidden print:block m-0 p-0 bg-white">
            {printSheetsDataUrls.map((url, idx) => (
              <div
                key={idx}
                className={`nura-print-sheet bg-white overflow-hidden ${
                  idx < printSheetsDataUrls.length - 1 ? 'nura-print-sheet--break' : ''
                }`}
                style={{
                  width: sheetWidthCss,
                  height: `calc(${sheetHeightCss} - 0.15mm)`,
                  margin: 0,
                  padding: 0,
                }}
              >
                <img
                  src={url}
                  alt=""
                  style={{
                    width: '100%',
                    height: '100%',
                    objectFit: 'contain',
                    display: 'block',
                  }}
                />
              </div>
            ))}
          </div>,
          document.body
        )
      : null;

  return (
    <>
      <style>{`
        @page {
          size: ${sheetWidthCss} ${sheetHeightCss};
          margin: 0 !important;
          @top-left { content: none !important; margin: 0 !important; padding: 0 !important; }
          @top-center { content: none !important; margin: 0 !important; padding: 0 !important; }
          @top-right { content: none !important; margin: 0 !important; padding: 0 !important; }
          @bottom-left { content: none !important; margin: 0 !important; padding: 0 !important; }
          @bottom-center { content: none !important; margin: 0 !important; padding: 0 !important; }
          @bottom-right { content: none !important; margin: 0 !important; padding: 0 !important; }
        }
      `}</style>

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
                Print Preview &amp; Imposition Layout — {documentName} ({pageImages.length}{' '}
                {pageImages.length === 1 ? 'Page' : 'Pages'})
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

          {/* Body: Left Print & Imposition Controls + Right Live Sheet Preview */}
          <div className="flex-1 flex min-h-0 overflow-hidden">
            {/* Left Sidebar */}
            <aside
              className={`w-72 border-r p-3.5 overflow-y-auto space-y-4 text-xs shrink-0 ${
                isDark ? 'bg-[#35383e] border-[#52565e]' : 'bg-white border-zinc-300'
              }`}
            >
              {/* Print Range (shown cleanly whenever document has multiple pages) */}
              {pageImages.length > 1 && (
                <div className="space-y-1.5">
                  <div className="text-[11px] font-bold uppercase tracking-wider opacity-75">Print Range</div>
                  <div className="space-y-1 text-[11.5px]">
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="radio"
                        name="nuraPrintRange"
                        checked={printRangeMode === 'all'}
                        onChange={() => {
                          setPrintRangeMode('all');
                          setActiveSheetIdx(0);
                        }}
                        className="accent-[#0078d7]"
                      />
                      <span>All Pages (1–{pageImages.length})</span>
                    </label>
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="radio"
                        name="nuraPrintRange"
                        checked={printRangeMode === 'current'}
                        onChange={() => {
                          setPrintRangeMode('current');
                          setActiveSheetIdx(0);
                        }}
                        className="accent-[#0078d7]"
                      />
                      <span>Current Page (Page {safeActivePageIdx + 1})</span>
                    </label>
                    <div className="flex items-center gap-2">
                      <label className="flex items-center gap-2 cursor-pointer shrink-0">
                        <input
                          type="radio"
                          name="nuraPrintRange"
                          checked={printRangeMode === 'custom'}
                          onChange={() => {
                            setPrintRangeMode('custom');
                            setActiveSheetIdx(0);
                          }}
                          className="accent-[#0078d7]"
                        />
                        <span>Pages:</span>
                      </label>
                      <input
                        type="text"
                        value={customRangeText}
                        onFocus={() => setPrintRangeMode('custom')}
                        onChange={(e) => {
                          setPrintRangeMode('custom');
                          setCustomRangeText(e.target.value);
                          setActiveSheetIdx(0);
                        }}
                        placeholder="e.g. 2 or 1-3"
                        className={`flex-1 min-w-0 h-6 px-2 text-[11px] rounded border outline-none ${
                          isDark ? 'bg-[#25282e] border-zinc-600 text-zinc-100' : 'bg-white border-zinc-300 text-zinc-900'
                        }`}
                      />
                    </div>
                    {printRangeMode === 'custom' && customParsedCount === 0 && (
                      <div className="text-[10px] text-amber-500">
                        Enter page numbers between 1 and {pageImages.length} (e.g. 2 or 1-3).
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Mode Toggle */}
              <div className={`space-y-1.5 ${pageImages.length > 1 ? 'pt-2 border-t border-zinc-500/25' : ''}`}>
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

              {/* Paper & Print Scale (Applies to both Single Page & Imposition) */}
              <div className="space-y-2.5 pt-2 border-t border-zinc-500/25">
                <div className="text-[11px] font-bold uppercase tracking-wider opacity-75">Paper &amp; Scale</div>

                <div className="space-y-1">
                  <label className="block text-[11px] opacity-80">Printer Paper Size</label>
                  <select
                    value={sheetPreset}
                    onChange={(e) => setSheetPreset(e.target.value as SheetPresetId)}
                    className={`w-full h-7 px-2 text-[11px] rounded border outline-none ${
                      isDark ? 'bg-[#25282e] border-zinc-600 text-zinc-100' : 'bg-white border-zinc-300 text-zinc-900'
                    }`}
                  >
                    <option value="doc_size">
                      Match Document Size (1:1 — {Math.round(docWMm)} × {Math.round(docHMm)} mm)
                    </option>
                    <option value="a4_portrait">A4 Portrait (210 × 297 mm)</option>
                    <option value="a4_landscape">A4 Landscape (297 × 210 mm)</option>
                    <option value="letter_portrait">Letter (8.5 × 11 in)</option>
                    <option value="a3_portrait">A3 Portrait (297 × 420 mm)</option>
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="block text-[11px] opacity-80">Print Scale</label>
                  <select
                    value={printScaleMode}
                    onChange={(e) => setPrintScaleMode(e.target.value as PrintScaleMode)}
                    className={`w-full h-7 px-2 text-[11px] rounded border outline-none ${
                      isDark ? 'bg-[#25282e] border-zinc-600 text-zinc-100' : 'bg-white border-zinc-300 text-zinc-900'
                    }`}
                  >
                    <option value="actual">Actual Size (1:1 — 100%)</option>
                    <option value="fit">{impositionEnabled ? 'Fit to Grid Cell' : 'Fit to Paper'}</option>
                    <option value="custom">Custom Scale (%)</option>
                  </select>
                </div>

                {printScaleMode === 'custom' && (
                  <div className="space-y-1">
                    <label className="block text-[11px] opacity-80">Scale Percentage (%)</label>
                    <input
                      type="number"
                      min={5}
                      max={1000}
                      step={1}
                      value={customScalePct}
                      onChange={(e) => setCustomScalePct(Math.max(5, Math.min(1000, Number(e.target.value) || 100)))}
                      className={`w-full h-7 px-2 text-xs rounded border outline-none ${
                        isDark ? 'bg-[#25282e] border-zinc-600 text-zinc-100' : 'bg-white border-zinc-300 text-zinc-900'
                      }`}
                    />
                  </div>
                )}

                {layoutGeometry.overflowsCell && (
                  <div
                    className={`p-2 rounded border text-[10.5px] flex items-start gap-1.5 ${
                      isDark
                        ? 'bg-amber-950/40 border-amber-600/50 text-amber-200'
                        : 'bg-amber-50 border-amber-300 text-amber-900'
                    }`}
                  >
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5 text-amber-500" />
                    <div className="space-y-1">
                      <div>
                        Drawing exceeds {impositionEnabled ? 'grid cell' : 'selected paper'} at{' '}
                        {Math.round(layoutGeometry.ratio * 100)}% scale and will clip at edges.
                      </div>
                      <button
                        type="button"
                        onClick={() => setPrintScaleMode('fit')}
                        className="underline font-semibold cursor-pointer"
                      >
                        Switch to {impositionEnabled ? 'Fit to Grid Cell' : 'Fit to Paper'}
                      </button>
                    </div>
                  </div>
                )}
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

                  {/* Quick Card Presets */}
                  <div className="space-y-1">
                    <label className="block text-[11px] opacity-80">Quick Presets</label>
                    <div className="grid grid-cols-2 gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          setImpositionSheetPreset('a4_portrait');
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
                          setImpositionSheetPreset('a4_portrait');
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
                <div>
                  Drawing Size: {docWMm.toFixed(1)} × {docHMm.toFixed(1)} mm
                </div>
                <div>
                  Output Size: {layoutGeometry.itemW.toFixed(1)} × {layoutGeometry.itemH.toFixed(1)} mm (
                  {Math.round(layoutGeometry.ratio * 100)}%)
                </div>
                <div>
                  Sheet Size: {layoutGeometry.sw.toFixed(1)} × {layoutGeometry.sh.toFixed(1)} mm
                </div>
                <div>
                  Selected: {selectedPageEntries.map((e) => `P${e.pageNumber}`).join(', ') || 'None'} • Sheets: {totalSheets}
                </div>
                <div className="pt-1 text-[10px] opacity-75 border-t border-zinc-500/20">
                  Headers &amp; footers are disabled automatically. Keep Scale at 100% (Actual Size) for exact 1:1 output.
                </div>
              </div>
            </aside>

            {/* Center Sheet Preview */}
            <div className="flex-1 flex flex-col bg-[#222429] min-w-0 overflow-hidden">
              {/* Pagination Bar */}
              <div className="px-4 py-2 bg-[#2a2d33] border-b border-zinc-700 flex items-center justify-between text-xs text-zinc-200 shrink-0">
                <span>
                  Sheet {activeSheetIdx + 1} of {totalSheets} (Showing{' '}
                  {currentSheetEntries.length === 1
                    ? `Page ${currentSheetEntries[0].pageNumber}`
                    : currentSheetEntries.length > 1
                    ? `Pages ${currentSheetEntries.map((e) => e.pageNumber).join(', ')}`
                    : 'No pages'}
                  )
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
                  className="bg-white shadow-2xl border border-zinc-400 relative overflow-hidden"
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
                    {currentSheetEntries.map((entry, idx) => {
                      const slot = layoutGeometry.slots[idx];
                      if (!slot) return null;
                      return (
                        <g key={`${entry.pageIndex}-${idx}`}>
                          <image
                            href={entry.src}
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
            {totalSheets > 1 && (
              <button
                type="button"
                disabled={isExporting}
                onClick={() => void handleBrowserPrint(activeSheetIdx)}
                className={`px-3.5 py-1.5 rounded text-xs font-medium border flex items-center gap-1.5 cursor-pointer disabled:opacity-50 ${
                  isDark
                    ? 'bg-[#3d4047] border-zinc-500 hover:bg-zinc-700 text-zinc-100'
                    : 'bg-white border-zinc-400 hover:bg-zinc-100 text-zinc-900'
                }`}
              >
                <Printer className="w-3.5 h-3.5" />
                <span>
                  Print {currentSheetEntries.length === 1 ? `Page ${currentSheetEntries[0].pageNumber}` : `Sheet ${activeSheetIdx + 1}`} Only
                </span>
              </button>
            )}
            <button
              type="button"
              disabled={isExporting}
              onClick={() => void handleBrowserPrint()}
              className="px-4 py-1.5 bg-[#0078d7] hover:bg-[#0063b1] disabled:opacity-50 text-white rounded text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>{printButtonLabel}</span>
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

      {/* Dedicated portal print root directly on document.body (outside #root viewport clipping) */}
      {printPortalNode}
    </>
  );
};
