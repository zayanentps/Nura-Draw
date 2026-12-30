import React, { useMemo, useRef, useState } from 'react';
import * as fabric from 'fabric';
import {
  Calendar,
  CheckCircle2,
  Code2,
  Download,
  FileOutput,
  Grid3x3,
  Hash,
  Palette,
  Play,
  Plus,
  Search,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { PageConfig, ThemeMode } from '../types';
import {
  CalendarLayoutMode,
  CalendarWizardConfig,
  ConverterQueueItem,
  ConverterTargetFormat,
  FileConverterSettings,
  GuideGridConfig,
  MONTH_NAMES,
  MacroDialogId,
  NumberingConfig,
  SavedCustomMacro,
  buildMonthMatrix,
  convertSingleQueueItem,
  downloadConvertedFiles,
  executeCustomMacroScript,
  generateCalendarOnCanvas,
  generateColorSwatchSheetOnCanvas,
  generateGuideGridOnCanvas,
  generateNumberingGridOnCanvas,
  loadCustomMacros,
  runCleanupMacro,
  saveCustomMacros,
} from '../utils/macroEngine';

interface MacrosModalProps {
  dialog: MacroDialogId;
  canvas: fabric.Canvas | null;
  pageConfig: PageConfig;
  theme?: ThemeMode;
  onClose: () => void;
  onSwitchDialog: (next: MacroDialogId) => void;
  onCommitted: (historyLabel: string, toastMsg: string) => void;
  onToast: (msg: string) => void;
}

const FONT_OPTIONS = ['Arial', 'Montserrat', 'Georgia', 'Times New Roman', 'Verdana', 'Courier New'];

function formatBytes(bytes: number): string {
  if (!bytes || bytes < 1024) return `${bytes || 0} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export const MacrosModal: React.FC<MacrosModalProps> = ({
  dialog,
  canvas,
  pageConfig,
  theme = 'light',
  onClose,
  onSwitchDialog,
  onCommitted,
  onToast,
}) => {
  const isDark = theme === 'dark';

  // Macro Manager state
  const [searchQuery, setSearchQuery] = useState('');

  // Calendar Wizard state
  const [calCfg, setCalCfg] = useState<CalendarWizardConfig>({
    year: new Date().getFullYear(),
    month: new Date().getMonth(),
    layout: 'month',
    weekStart: 0,
    fontFamily: 'Arial',
    headerColor: '#0078d7',
    accentColor: '#00aeef',
    weekendColor: '#dc2626',
    textColor: '#1e293b',
    borderColor: '#cbd5e1',
    showBorders: true,
    showMiniMonths: true,
    showNotes: true,
    showYearTitle: true,
  });

  // File Converter state
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [queue, setQueue] = useState<ConverterQueueItem[]>([]);
  const [convSettings, setConvSettings] = useState<FileConverterSettings>({
    targetFormat: 'png',
    quality: 0.92,
    scalePercent: 100,
    maxWidth: 0,
    bgColor: '#ffffff',
    prefix: '',
    suffix: '_converted',
    packAsZip: true,
  });
  const [isConverting, setIsConverting] = useState(false);
  const [convProgress, setConvProgress] = useState(0);

  // Numbering Generator state
  const [numCfg, setNumCfg] = useState<NumberingConfig>({
    titleText: 'EVENT TICKET',
    prefix: 'TK-',
    suffix: '',
    startNumber: 1,
    step: 1,
    count: 12,
    digits: 4,
    columns: 3,
    cardWidth: 190,
    cardHeight: 96,
    gap: 14,
    accentColor: '#0078d7',
    showBorder: true,
  });

  // Guides Generator state
  const [guideCfg, setGuideCfg] = useState<GuideGridConfig>({
    cols: 4,
    rows: 4,
    marginPx: 36,
    ruleOfThirds: false,
    centerCross: true,
    color: '#00aeef',
  });

  // Custom Script Editor state
  const [customMacros, setCustomMacros] = useState<SavedCustomMacro[]>(() => loadCustomMacros());
  const [selectedMacroId, setSelectedMacroId] = useState<string>(
    () => loadCustomMacros()[0]?.id || ''
  );
  const [draftName, setDraftName] = useState<string>(
    () => loadCustomMacros()[0]?.name || 'New Macro'
  );
  const [draftCode, setDraftCode] = useState<string>(
    () => loadCustomMacros()[0]?.code || "addText('Hello Macro', page.width/2, page.height/2);"
  );
  const [scriptError, setScriptError] = useState<string | null>(null);

  const previewWeeks = useMemo(
    () => buildMonthMatrix(calCfg.year, calCfg.month, calCfg.weekStart),
    [calCfg.year, calCfg.month, calCfg.weekStart]
  );

  if (!dialog) return null;

  const panelCls = isDark
    ? 'bg-[#4d5056] border-[#6a6e77] text-zinc-100'
    : 'bg-[#f4f5f7] border-[#9a9ea4] text-[#1e1e1e]';
  const cardCls = isDark
    ? 'bg-[#45484e] border-[#646870]'
    : 'bg-white border-[#c8ccd4]';
  const inputCls = isDark
    ? 'bg-[#3b3e44] border-[#686c75] text-zinc-100'
    : 'bg-white border-[#adadad] text-zinc-900';
  const btnCls = isDark
    ? 'bg-[#3b3e44] hover:bg-[#575b63] border-[#686c75] text-zinc-100'
    : 'bg-white hover:bg-[#e5f1fb] border-[#adadad] hover:border-[#0078d7] text-zinc-900';
  const primaryBtnCls =
    'bg-[#0078d7] hover:bg-[#0063b1] text-white border border-[#0063b1] font-medium';
  const mutedTextCls = isDark ? 'text-zinc-300' : 'text-zinc-600';

  const titles: Record<Exclude<MacroDialogId, null>, string> = {
    manager: 'Macro Manager — Built-in Automation Scripts',
    calendar: 'Calendar Wizard',
    converter: 'File Converter (Batch Automation)',
    numbering: 'Ticket / Numbering Generator',
    guides: 'Grid & Guide Generator',
    script_editor: 'Macro Script Editor (JS Sandbox)',
  };

  const builtinScripts = [
    {
      id: 'calendar',
      category: 'Generators',
      name: 'Calendar Wizard',
      desc: 'Create editable monthly, 4×3 full-year, notes, or compact card calendars.',
      icon: Calendar,
      run: () => onSwitchDialog('calendar'),
    },
    {
      id: 'converter',
      category: 'Files & Export',
      name: 'File Converter',
      desc: 'Batch convert PNG, JPG, WebP, SVG, PDF, NDR files or current canvas (ZIP export).',
      icon: FileOutput,
      run: () => onSwitchDialog('converter'),
    },
    {
      id: 'numbering',
      category: 'Generators',
      name: 'Ticket / Numbering Generator',
      desc: 'Generate sequential numbered tickets, badges, or labels in a clean print grid.',
      icon: Hash,
      run: () => onSwitchDialog('numbering'),
    },
    {
      id: 'swatches',
      category: 'Color & Prepress',
      name: 'Color Palette Swatch Sheet',
      desc: 'Scan all canvas colors and build a printable swatch card with HEX labels.',
      icon: Palette,
      run: () => {
        if (!canvas) return;
        generateColorSwatchSheetOnCanvas(canvas, pageConfig);
        onCommitted('Color Swatch Sheet', 'Generated Color Swatch Sheet on canvas');
        onClose();
      },
    },
    {
      id: 'guides',
      category: 'Layout',
      name: 'Grid & Guide Generator',
      desc: 'Add rule-of-thirds, margin bleed frames, center crosshairs, or column grids.',
      icon: Grid3x3,
      run: () => onSwitchDialog('guides'),
    },
    {
      id: 'convert_all_text',
      category: 'Cleanup',
      name: 'Convert All Text to Curves',
      desc: 'Convert every text object on the active page into real editable vector outlines.',
      icon: Sparkles,
      run: () => {
        if (!canvas) return;
        const res = runCleanupMacro(canvas, pageConfig, 'convert_all_text');
        if (res.count > 0) onCommitted('Convert All Text to Curves', res.message);
        else onToast(res.message);
      },
    },
    {
      id: 'remove_hidden',
      category: 'Cleanup',
      name: 'Remove Hidden / Empty Objects',
      desc: 'Clean invisible, zero-opacity, or empty text boxes from the active page.',
      icon: Trash2,
      run: () => {
        if (!canvas) return;
        const res = runCleanupMacro(canvas, pageConfig, 'remove_hidden');
        if (res.count > 0) onCommitted('Remove Hidden Objects', res.message);
        else onToast(res.message);
      },
    },
    {
      id: 'script_editor',
      category: 'Developer',
      name: 'Custom Macro Script Editor',
      desc: 'Write, save, and execute reusable JavaScript canvas automation macros.',
      icon: Code2,
      run: () => onSwitchDialog('script_editor'),
    },
  ];

  const filteredBuiltins = builtinScripts.filter((s) => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      s.name.toLowerCase().includes(q) ||
      s.desc.toLowerCase().includes(q) ||
      s.category.toLowerCase().includes(q)
    );
  });

  const handleAddFiles = (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const added: ConverterQueueItem[] = Array.from(files).map((f, idx) => ({
      id: `${Date.now()}_${idx}_${f.name}`,
      file: f,
      name: f.name,
      size: f.size,
      sourceType: 'file',
      status: 'queued',
    }));
    setQueue((prev) => [...prev, ...added]);
  };

  const handleAddActiveCanvas = () => {
    const name = `${(pageConfig.name || 'Page_1').replace(/\s+/g, '_')}.canvas`;
    setQueue((prev) => [
      ...prev,
      {
        id: `${Date.now()}_canvas`,
        name,
        size: 0,
        sourceType: 'current_canvas',
        status: 'queued',
      },
    ]);
  };

  const handleRunBatchConvert = async () => {
    if (queue.length === 0 || isConverting) return;
    setIsConverting(true);
    setConvProgress(0);
    const outputs: Array<{ blob: Blob; filename: string }> = [];

    for (let i = 0; i < queue.length; i++) {
      const item = queue[i];
      setQueue((prev) =>
        prev.map((q) => (q.id === item.id ? { ...q, status: 'converting', error: undefined } : q))
      );
      try {
        const res = await convertSingleQueueItem(item, canvas, pageConfig, convSettings);
        outputs.push(res);
        setQueue((prev) =>
          prev.map((q) =>
            q.id === item.id
              ? { ...q, status: 'done', outputBlob: res.blob, outputName: res.filename, size: res.blob.size }
              : q
          )
        );
      } catch (err: any) {
        setQueue((prev) =>
          prev.map((q) =>
            q.id === item.id
              ? { ...q, status: 'error', error: err?.message || 'Conversion failed' }
              : q
          )
        );
      }
      setConvProgress(Math.round(((i + 1) / queue.length) * 100));
    }

    if (outputs.length > 0) {
      await downloadConvertedFiles(outputs, convSettings.packAsZip);
      onToast(
        outputs.length === 1
          ? `Converted & downloaded ${outputs[0].filename}`
          : `Converted ${outputs.length} files (${convSettings.packAsZip ? 'ZIP archive' : 'individual downloads'})`
      );
    }
    setIsConverting(false);
  };

  const handleSaveCustomMacro = () => {
    const cleanName = draftName.trim() || 'Untitled Macro';
    const next = customMacros.some((m) => m.id === selectedMacroId)
      ? customMacros.map((m) =>
          m.id === selectedMacroId
            ? { ...m, name: cleanName, code: draftCode, updatedAt: Date.now() }
            : m
        )
      : [
          ...customMacros,
          {
            id: `macro_${Date.now()}`,
            name: cleanName,
            description: 'Custom user script',
            code: draftCode,
            updatedAt: Date.now(),
          },
        ];
    setCustomMacros(next);
    saveCustomMacros(next);
    if (!next.some((m) => m.id === selectedMacroId)) {
      setSelectedMacroId(next[next.length - 1].id);
    }
    onToast(`Saved macro "${cleanName}"`);
  };

  const handleNewCustomMacro = () => {
    const id = `macro_${Date.now()}`;
    const entry: SavedCustomMacro = {
      id,
      name: `Custom Macro ${customMacros.length + 1}`,
      description: 'User automation script',
      code: `// Available: canvas, page, objects, addRect, addCircle, addText, toast\naddCircle(page.width / 2, page.height / 2, 80, { fill: '#00aeef' });\naddText('AUTO', page.width / 2, page.height / 2, { fill: '#ffffff', fontWeight: 'bold' });\ntoast('Custom macro executed');`,
      updatedAt: Date.now(),
    };
    const next = [...customMacros, entry];
    setCustomMacros(next);
    saveCustomMacros(next);
    setSelectedMacroId(id);
    setDraftName(entry.name);
    setDraftCode(entry.code);
    setScriptError(null);
  };

  const handleDeleteCustomMacro = (id: string) => {
    const next = customMacros.filter((m) => m.id !== id);
    setCustomMacros(next);
    saveCustomMacros(next);
    if (next.length > 0) {
      setSelectedMacroId(next[0].id);
      setDraftName(next[0].name);
      setDraftCode(next[0].code);
    } else {
      setSelectedMacroId('');
    }
  };

  const modalWidth =
    dialog === 'calendar' || dialog === 'converter' || dialog === 'script_editor'
      ? 'w-[760px] max-w-[96vw]'
      : dialog === 'manager'
      ? 'w-[680px] max-w-[96vw]'
      : 'w-[460px] max-w-[95vw]';

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-black/40 select-none font-sans"
      onMouseDown={(e) => e.stopPropagation()}
    >
      <div className={`${modalWidth} max-h-[90vh] flex flex-col border shadow-2xl text-[12px] ${panelCls}`}>
        {/* Title Bar */}
        <div
          className={`h-[34px] px-3 flex items-center justify-between border-b shrink-0 ${
            isDark ? 'bg-[#3e4147] border-[#646870]' : 'bg-white border-[#d4d6da]'
          }`}
        >
          <span className="font-semibold flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-[#0078d7]" />
            <span>{titles[dialog]}</span>
          </span>
          <div className="flex items-center gap-1">
            {dialog !== 'manager' && (
              <button
                type="button"
                onClick={() => onSwitchDialog('manager')}
                className={`px-2 py-0.5 text-[11px] border rounded-xs cursor-pointer ${btnCls}`}
              >
                All Macros
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="w-7 h-7 -mr-1.5 flex items-center justify-center hover:bg-[#e81123] hover:text-white transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="p-4 overflow-y-auto flex-1">
          {/* 1. MACRO MANAGER */}
          {dialog === 'manager' && (
            <div className="space-y-3">
              <div className="relative">
                <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 opacity-50" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search built-in macros & automation scripts..."
                  className={`w-full pl-8 pr-3 py-1.5 border rounded-xs outline-none focus:border-[#0078d7] ${inputCls}`}
                  autoFocus
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {filteredBuiltins.map((s) => {
                  const Icon = s.icon;
                  return (
                    <button
                      key={s.id}
                      type="button"
                      onClick={s.run}
                      className={`text-left p-3 border rounded-xs transition hover:border-[#0078d7] cursor-pointer flex items-start gap-2.5 ${cardCls}`}
                    >
                      <div className="w-8 h-8 rounded-xs bg-[#0078d7]/10 text-[#0078d7] flex items-center justify-center shrink-0">
                        <Icon className="w-4 h-4" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold truncate">{s.name}</span>
                          <span className={`text-[10px] opacity-65 shrink-0`}>{s.category}</span>
                        </div>
                        <p className={`text-[11px] mt-0.5 leading-snug ${mutedTextCls}`}>{s.desc}</p>
                      </div>
                    </button>
                  );
                })}
              </div>

              {customMacros.length > 0 && (
                <div className="pt-2 border-t border-black/10 dark:border-white/10">
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="text-[11px] font-semibold uppercase opacity-70">
                      Saved Custom Macros ({customMacros.length})
                    </span>
                    <button
                      type="button"
                      onClick={() => onSwitchDialog('script_editor')}
                      className="text-[11px] text-[#0078d7] hover:underline cursor-pointer"
                    >
                      Open Script Editor
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {customMacros.map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => {
                          if (!canvas) return;
                          const res = executeCustomMacroScript(m.code, canvas, pageConfig, onToast);
                          if (res.ok) {
                            onCommitted(`Macro: ${m.name}`, `Ran macro "${m.name}"`);
                            onClose();
                          } else {
                            onToast(`Macro error: ${res.error}`);
                          }
                        }}
                        className={`px-2.5 py-1 border rounded-xs flex items-center gap-1.5 cursor-pointer ${btnCls}`}
                      >
                        <Play className="w-3 h-3 text-[#0078d7]" />
                        <span>{m.name}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* 2. CALENDAR WIZARD */}
          {dialog === 'calendar' && (
            <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
              {/* Left Settings */}
              <div className="md:col-span-6 space-y-3">
                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="block text-[11px] font-medium mb-1">Year</label>
                    <input
                      type="number"
                      min={1970}
                      max={2100}
                      value={calCfg.year}
                      onChange={(e) =>
                        setCalCfg((p) => ({ ...p, year: Number(e.target.value) || new Date().getFullYear() }))
                      }
                      className={`w-full px-2 py-1 border rounded-xs ${inputCls}`}
                    />
                  </div>
                  <div className="col-span-2">
                    <label className="block text-[11px] font-medium mb-1">Month</label>
                    <select
                      disabled={calCfg.layout === 'year_4x3'}
                      value={calCfg.month}
                      onChange={(e) => setCalCfg((p) => ({ ...p, month: Number(e.target.value) }))}
                      className={`w-full px-2 py-1 border rounded-xs disabled:opacity-45 ${inputCls}`}
                    >
                      {MONTH_NAMES.map((m, i) => (
                        <option key={m} value={i}>
                          {m}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[11px] font-medium mb-1">Layout Template</label>
                    <select
                      value={calCfg.layout}
                      onChange={(e) =>
                        setCalCfg((p) => ({ ...p, layout: e.target.value as CalendarLayoutMode }))
                      }
                      className={`w-full px-2 py-1 border rounded-xs ${inputCls}`}
                    >
                      <option value="month">Large Month Grid</option>
                      <option value="year_4x3">Full Year (4×3 Poster)</option>
                      <option value="month_notes">Month + Notes Sidebar</option>
                      <option value="compact_card">Compact / Desk Card</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium mb-1">Week Starts On</label>
                    <select
                      value={calCfg.weekStart}
                      onChange={(e) =>
                        setCalCfg((p) => ({ ...p, weekStart: Number(e.target.value) as 0 | 1 }))
                      }
                      className={`w-full px-2 py-1 border rounded-xs ${inputCls}`}
                    >
                      <option value={0}>Sunday</option>
                      <option value={1}>Monday</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-medium mb-1">Font Family</label>
                  <select
                    value={calCfg.fontFamily}
                    onChange={(e) => setCalCfg((p) => ({ ...p, fontFamily: e.target.value }))}
                    className={`w-full px-2 py-1 border rounded-xs ${inputCls}`}
                  >
                    {FONT_OPTIONS.map((f) => (
                      <option key={f} value={f}>
                        {f}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-4 gap-2 pt-1">
                  <label className="flex flex-col items-center gap-1 text-[10px]">
                    <input
                      type="color"
                      value={calCfg.headerColor}
                      onChange={(e) => setCalCfg((p) => ({ ...p, headerColor: e.target.value }))}
                      className="w-full h-6 border border-[#adadad] cursor-pointer p-0"
                    />
                    <span>Header</span>
                  </label>
                  <label className="flex flex-col items-center gap-1 text-[10px]">
                    <input
                      type="color"
                      value={calCfg.weekendColor}
                      onChange={(e) => setCalCfg((p) => ({ ...p, weekendColor: e.target.value }))}
                      className="w-full h-6 border border-[#adadad] cursor-pointer p-0"
                    />
                    <span>Weekend</span>
                  </label>
                  <label className="flex flex-col items-center gap-1 text-[10px]">
                    <input
                      type="color"
                      value={calCfg.textColor}
                      onChange={(e) => setCalCfg((p) => ({ ...p, textColor: e.target.value }))}
                      className="w-full h-6 border border-[#adadad] cursor-pointer p-0"
                    />
                    <span>Text</span>
                  </label>
                  <label className="flex flex-col items-center gap-1 text-[10px]">
                    <input
                      type="color"
                      value={calCfg.borderColor}
                      onChange={(e) => setCalCfg((p) => ({ ...p, borderColor: e.target.value }))}
                      className="w-full h-6 border border-[#adadad] cursor-pointer p-0"
                    />
                    <span>Borders</span>
                  </label>
                </div>

                <div className="grid grid-cols-2 gap-y-1.5 pt-1 text-[11px]">
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={calCfg.showYearTitle}
                      onChange={(e) => setCalCfg((p) => ({ ...p, showYearTitle: e.target.checked }))}
                      className="accent-[#0078d7]"
                    />
                    <span>Show Year in Header</span>
                  </label>
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={calCfg.showBorders}
                      onChange={(e) => setCalCfg((p) => ({ ...p, showBorders: e.target.checked }))}
                      className="accent-[#0078d7]"
                    />
                    <span>Show Grid Borders</span>
                  </label>
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={calCfg.showMiniMonths}
                      onChange={(e) => setCalCfg((p) => ({ ...p, showMiniMonths: e.target.checked }))}
                      className="accent-[#0078d7]"
                    />
                    <span>Mini Prev/Next Months</span>
                  </label>
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={calCfg.showNotes}
                      onChange={(e) => setCalCfg((p) => ({ ...p, showNotes: e.target.checked }))}
                      className="accent-[#0078d7]"
                    />
                    <span>Include Notes Label</span>
                  </label>
                </div>
              </div>

              {/* Right Live Preview */}
              <div className="md:col-span-6 flex flex-col">
                <div className="text-[11px] font-medium mb-1">Live Preview</div>
                <div className="flex-1 min-h-[260px] bg-white border border-[#9a9ea4] rounded-xs shadow-inner overflow-hidden flex flex-col text-zinc-900">
                  {calCfg.layout === 'year_4x3' ? (
                    <div className="flex flex-col h-full">
                      <div
                        className="py-2 text-center text-white font-bold text-sm"
                        style={{ backgroundColor: calCfg.headerColor, fontFamily: calCfg.fontFamily }}
                      >
                        {calCfg.year} CALENDAR
                      </div>
                      <div className="grid grid-cols-4 gap-1.5 p-2 flex-1">
                        {MONTH_NAMES.map((mName, idx) => (
                          <div
                            key={mName}
                            className="border border-zinc-200 rounded-xs overflow-hidden flex flex-col"
                          >
                            <div
                              className="text-[8px] font-bold text-white text-center py-0.5"
                              style={{ backgroundColor: calCfg.headerColor }}
                            >
                              {mName.slice(0, 3).toUpperCase()}
                            </div>
                            <div className="grid grid-cols-7 gap-px p-0.5 text-[6px] text-center">
                              {buildMonthMatrix(calCfg.year, idx, calCfg.weekStart)
                                .flat()
                                .slice(0, 35)
                                .map((d, di) => (
                                  <span
                                    key={di}
                                    style={{
                                      color:
                                        (calCfg.weekStart === 0 ? di % 7 === 0 : di % 7 === 6)
                                          ? calCfg.weekendColor
                                          : calCfg.textColor,
                                    }}
                                  >
                                    {d || ''}
                                  </span>
                                ))}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  ) : (
                    <div className="flex flex-col h-full">
                      <div
                        className="px-3 py-2.5 text-white font-bold text-base flex items-center justify-center"
                        style={{ backgroundColor: calCfg.headerColor, fontFamily: calCfg.fontFamily }}
                      >
                        {calCfg.showYearTitle
                          ? `${MONTH_NAMES[calCfg.month]} ${calCfg.year}`
                          : MONTH_NAMES[calCfg.month]}
                      </div>
                      <div className="flex flex-1">
                        <div className="flex-1 flex flex-col">
                          <div className="grid grid-cols-7 bg-[#00aeef]/15 text-[9px] font-bold text-center py-1">
                            {(calCfg.weekStart === 0
                              ? ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT']
                              : ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN']
                            ).map((d, i) => (
                              <span
                                key={d}
                                style={{
                                  color:
                                    (calCfg.weekStart === 0 ? i === 0 : i === 6)
                                      ? calCfg.weekendColor
                                      : calCfg.textColor,
                                }}
                              >
                                {d}
                              </span>
                            ))}
                          </div>
                          <div className="grid grid-cols-7 grid-rows-6 flex-1">
                            {previewWeeks.flat().map((d, idx) => {
                              const isWknd = calCfg.weekStart === 0 ? idx % 7 === 0 : idx % 7 === 6;
                              return (
                                <div
                                  key={idx}
                                  className="p-1 text-[10px] font-bold"
                                  style={{
                                    border: calCfg.showBorders ? `1px solid ${calCfg.borderColor}` : 'none',
                                    backgroundColor: isWknd ? '#fff5f5' : 'transparent',
                                    color: isWknd ? calCfg.weekendColor : calCfg.textColor,
                                    fontFamily: calCfg.fontFamily,
                                  }}
                                >
                                  {d > 0 ? d : ''}
                                </div>
                              );
                            })}
                          </div>
                        </div>
                        {calCfg.layout === 'month_notes' && (
                          <div
                            className="w-24 bg-slate-50 p-2 text-[9px] font-bold border-l"
                            style={{ borderColor: calCfg.borderColor, color: calCfg.headerColor }}
                          >
                            NOTES
                            <div className="mt-2 space-y-3">
                              {Array.from({ length: 6 }).map((_, i) => (
                                <div key={i} className="border-b border-slate-300" />
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* 3. BATCH FILE CONVERTER */}
          {dialog === 'converter' && (
            <div className="space-y-3">
              <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
                {/* Left Queue */}
                <div className="md:col-span-7 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-[11px]">Input Files ({queue.length})</span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className={`px-2 py-1 border rounded-xs flex items-center gap-1 text-[11px] cursor-pointer ${btnCls}`}
                      >
                        <Upload className="w-3 h-3" />
                        <span>Add Files...</span>
                      </button>
                      <button
                        type="button"
                        onClick={handleAddActiveCanvas}
                        className={`px-2 py-1 border rounded-xs flex items-center gap-1 text-[11px] cursor-pointer ${btnCls}`}
                      >
                        <Plus className="w-3 h-3" />
                        <span>Current Page</span>
                      </button>
                      <input
                        ref={fileInputRef}
                        type="file"
                        multiple
                        accept="image/*,.svg"
                        onChange={(e) => {
                          handleAddFiles(e.target.files);
                          e.currentTarget.value = '';
                        }}
                        className="hidden"
                      />
                    </div>
                  </div>

                  <div
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={(e) => {
                      e.preventDefault();
                      handleAddFiles(e.dataTransfer.files);
                    }}
                    className={`border rounded-xs min-h-[210px] max-h-[280px] overflow-y-auto ${cardCls}`}
                  >
                    {queue.length === 0 ? (
                      <div className={`h-[210px] flex flex-col items-center justify-center text-center p-4 ${mutedTextCls}`}>
                        <Upload className="w-6 h-6 mb-1.5 opacity-60" />
                        <div className="font-medium">Drop PNG, JPG, WebP, or SVG files here</div>
                        <div className="text-[11px] opacity-75 mt-0.5">
                          Or click &quot;Add Files...&quot; / &quot;Current Page&quot; above
                        </div>
                      </div>
                    ) : (
                      <div className="divide-y divide-black/10 dark:divide-white/10">
                        {queue.map((item) => (
                          <div key={item.id} className="px-2.5 py-1.5 flex items-center justify-between gap-2">
                            <div className="min-w-0 flex-1">
                              <div className="truncate font-medium text-[11px]">
                                {item.outputName || item.name}
                              </div>
                              <div className={`text-[10px] ${mutedTextCls}`}>
                                {item.sourceType === 'current_canvas' ? 'Active Canvas' : formatBytes(item.size)}
                                {item.error && <span className="text-red-500 ml-2">{item.error}</span>}
                              </div>
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                              {item.status === 'done' && (
                                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
                              )}
                              {item.status === 'converting' && (
                                <span className="text-[10px] text-[#0078d7]">Working...</span>
                              )}
                              <button
                                type="button"
                                onClick={() => setQueue((prev) => prev.filter((q) => q.id !== item.id))}
                                className="opacity-60 hover:opacity-100 hover:text-red-500 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {isConverting && (
                    <div className="space-y-1">
                      <div className="h-1.5 w-full bg-black/15 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-[#0078d7] transition-all"
                          style={{ width: `${convProgress}%` }}
                        />
                      </div>
                      <div className="text-[10px] text-right opacity-75">{convProgress}%</div>
                    </div>
                  )}
                </div>

                {/* Right Output Settings */}
                <div className={`md:col-span-5 p-3 border rounded-xs space-y-2.5 ${cardCls}`}>
                  <div className="font-semibold text-[11px]">Output Settings</div>
                  <div>
                    <label className="block text-[10.5px] opacity-75 mb-0.5">Convert To Format</label>
                    <select
                      value={convSettings.targetFormat}
                      onChange={(e) =>
                        setConvSettings((p) => ({
                          ...p,
                          targetFormat: e.target.value as ConverterTargetFormat,
                        }))
                      }
                      className={`w-full px-2 py-1 border rounded-xs ${inputCls}`}
                    >
                      <option value="png">PNG (Lossless Raster)</option>
                      <option value="jpg">JPG (Compressed Photo)</option>
                      <option value="webp">WebP (Modern Web Image)</option>
                      <option value="svg">SVG (Scalable Vector)</option>
                      <option value="pdf">PDF (Document)</option>
                      <option value="ndr">NDR (NuraDraw Native)</option>
                    </select>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[10.5px] opacity-75 mb-0.5">Scale (%)</label>
                      <input
                        type="number"
                        min={25}
                        max={400}
                        value={convSettings.scalePercent}
                        onChange={(e) =>
                          setConvSettings((p) => ({
                            ...p,
                            scalePercent: Math.max(25, Math.min(400, Number(e.target.value) || 100)),
                          }))
                        }
                        className={`w-full px-2 py-1 border rounded-xs ${inputCls}`}
                      />
                    </div>
                    <div>
                      <label className="block text-[10.5px] opacity-75 mb-0.5">Max Width (px)</label>
                      <input
                        type="number"
                        min={0}
                        max={8000}
                        value={convSettings.maxWidth}
                        onChange={(e) =>
                          setConvSettings((p) => ({
                            ...p,
                            maxWidth: Math.max(0, Number(e.target.value) || 0),
                          }))
                        }
                        placeholder="0 = keep"
                        className={`w-full px-2 py-1 border rounded-xs ${inputCls}`}
                      />
                    </div>
                  </div>

                  {(convSettings.targetFormat === 'jpg' ||
                    convSettings.targetFormat === 'webp' ||
                    convSettings.targetFormat === 'pdf') && (
                    <div>
                      <div className="flex justify-between text-[10.5px] opacity-75 mb-0.5">
                        <span>Quality</span>
                        <span className="font-mono">{Math.round(convSettings.quality * 100)}%</span>
                      </div>
                      <input
                        type="range"
                        min={50}
                        max={100}
                        value={Math.round(convSettings.quality * 100)}
                        onChange={(e) =>
                          setConvSettings((p) => ({ ...p, quality: Number(e.target.value) / 100 }))
                        }
                        className="w-full accent-[#0078d7]"
                      />
                    </div>
                  )}

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[10.5px] opacity-75 mb-0.5">Filename Prefix</label>
                      <input
                        type="text"
                        value={convSettings.prefix}
                        onChange={(e) => setConvSettings((p) => ({ ...p, prefix: e.target.value }))}
                        className={`w-full px-2 py-1 border rounded-xs ${inputCls}`}
                      />
                    </div>
                    <div>
                      <label className="block text-[10.5px] opacity-75 mb-0.5">Filename Suffix</label>
                      <input
                        type="text"
                        value={convSettings.suffix}
                        onChange={(e) => setConvSettings((p) => ({ ...p, suffix: e.target.value }))}
                        className={`w-full px-2 py-1 border rounded-xs ${inputCls}`}
                      />
                    </div>
                  </div>

                  <label className="flex items-center gap-1.5 cursor-pointer text-[11px] pt-1">
                    <input
                      type="checkbox"
                      checked={convSettings.packAsZip}
                      onChange={(e) =>
                        setConvSettings((p) => ({ ...p, packAsZip: e.target.checked }))
                      }
                      className="accent-[#0078d7]"
                    />
                    <span>Bundle multiple files into one ZIP archive</span>
                  </label>
                </div>
              </div>
            </div>
          )}

          {/* 4. TICKET / NUMBERING GENERATOR */}
          {dialog === 'numbering' && (
            <div className="space-y-3">
              <div>
                <label className="block text-[11px] font-medium mb-1">Header Title</label>
                <input
                  type="text"
                  value={numCfg.titleText}
                  onChange={(e) => setNumCfg((p) => ({ ...p, titleText: e.target.value }))}
                  className={`w-full px-2 py-1 border rounded-xs ${inputCls}`}
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] font-medium mb-1">Prefix</label>
                  <input
                    type="text"
                    value={numCfg.prefix}
                    onChange={(e) => setNumCfg((p) => ({ ...p, prefix: e.target.value }))}
                    className={`w-full px-2 py-1 border rounded-xs ${inputCls}`}
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium mb-1">Suffix</label>
                  <input
                    type="text"
                    value={numCfg.suffix}
                    onChange={(e) => setNumCfg((p) => ({ ...p, suffix: e.target.value }))}
                    className={`w-full px-2 py-1 border rounded-xs ${inputCls}`}
                  />
                </div>
              </div>
              <div className="grid grid-cols-4 gap-2">
                <div>
                  <label className="block text-[11px] font-medium mb-1">Start #</label>
                  <input
                    type="number"
                    value={numCfg.startNumber}
                    onChange={(e) => setNumCfg((p) => ({ ...p, startNumber: Number(e.target.value) || 0 }))}
                    className={`w-full px-2 py-1 border rounded-xs ${inputCls}`}
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium mb-1">Count</label>
                  <input
                    type="number"
                    min={1}
                    max={100}
                    value={numCfg.count}
                    onChange={(e) => setNumCfg((p) => ({ ...p, count: Number(e.target.value) || 1 }))}
                    className={`w-full px-2 py-1 border rounded-xs ${inputCls}`}
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium mb-1">Digits</label>
                  <input
                    type="number"
                    min={1}
                    max={8}
                    value={numCfg.digits}
                    onChange={(e) => setNumCfg((p) => ({ ...p, digits: Number(e.target.value) || 4 }))}
                    className={`w-full px-2 py-1 border rounded-xs ${inputCls}`}
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium mb-1">Cols</label>
                  <input
                    type="number"
                    min={1}
                    max={10}
                    value={numCfg.columns}
                    onChange={(e) => setNumCfg((p) => ({ ...p, columns: Number(e.target.value) || 3 }))}
                    className={`w-full px-2 py-1 border rounded-xs ${inputCls}`}
                  />
                </div>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block text-[11px] font-medium mb-1">Card Width</label>
                  <input
                    type="number"
                    value={numCfg.cardWidth}
                    onChange={(e) => setNumCfg((p) => ({ ...p, cardWidth: Number(e.target.value) || 160 }))}
                    className={`w-full px-2 py-1 border rounded-xs ${inputCls}`}
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium mb-1">Card Height</label>
                  <input
                    type="number"
                    value={numCfg.cardHeight}
                    onChange={(e) => setNumCfg((p) => ({ ...p, cardHeight: Number(e.target.value) || 88 }))}
                    className={`w-full px-2 py-1 border rounded-xs ${inputCls}`}
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium mb-1">Accent Color</label>
                  <input
                    type="color"
                    value={numCfg.accentColor}
                    onChange={(e) => setNumCfg((p) => ({ ...p, accentColor: e.target.value }))}
                    className="w-full h-[26px] border border-[#adadad] cursor-pointer p-0"
                  />
                </div>
              </div>
              <div className={`p-2 rounded-xs border text-[11px] font-mono ${cardCls}`}>
                Sample: {numCfg.prefix}
                {String(Math.max(0, numCfg.startNumber)).padStart(Math.max(1, numCfg.digits), '0')}
                {numCfg.suffix} → {numCfg.prefix}
                {String(
                  Math.max(0, numCfg.startNumber + Math.max(0, numCfg.count - 1) * numCfg.step)
                ).padStart(Math.max(1, numCfg.digits), '0')}
                {numCfg.suffix}
              </div>
            </div>
          )}

          {/* 5. GUIDE GRID GENERATOR */}
          {dialog === 'guides' && (
            <div className="space-y-3">
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block text-[11px] font-medium mb-1">Columns</label>
                  <input
                    type="number"
                    min={0}
                    max={24}
                    disabled={guideCfg.ruleOfThirds}
                    value={guideCfg.cols}
                    onChange={(e) => setGuideCfg((p) => ({ ...p, cols: Number(e.target.value) || 0 }))}
                    className={`w-full px-2 py-1 border rounded-xs disabled:opacity-45 ${inputCls}`}
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium mb-1">Rows</label>
                  <input
                    type="number"
                    min={0}
                    max={24}
                    disabled={guideCfg.ruleOfThirds}
                    value={guideCfg.rows}
                    onChange={(e) => setGuideCfg((p) => ({ ...p, rows: Number(e.target.value) || 0 }))}
                    className={`w-full px-2 py-1 border rounded-xs disabled:opacity-45 ${inputCls}`}
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium mb-1">Margin (px)</label>
                  <input
                    type="number"
                    min={0}
                    max={300}
                    value={guideCfg.marginPx}
                    onChange={(e) => setGuideCfg((p) => ({ ...p, marginPx: Number(e.target.value) || 0 }))}
                    className={`w-full px-2 py-1 border rounded-xs ${inputCls}`}
                  />
                </div>
              </div>
              <div className="flex items-center gap-4 text-[11px]">
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={guideCfg.ruleOfThirds}
                    onChange={(e) => setGuideCfg((p) => ({ ...p, ruleOfThirds: e.target.checked }))}
                    className="accent-[#0078d7]"
                  />
                  <span>Rule of Thirds (3×3)</span>
                </label>
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={guideCfg.centerCross}
                    onChange={(e) => setGuideCfg((p) => ({ ...p, centerCross: e.target.checked }))}
                    className="accent-[#0078d7]"
                  />
                  <span>Center Crosshair</span>
                </label>
              </div>
              <div className="flex items-center gap-2 text-[11px]">
                <span>Guide Color:</span>
                <input
                  type="color"
                  value={guideCfg.color}
                  onChange={(e) => setGuideCfg((p) => ({ ...p, color: e.target.value }))}
                  className="w-8 h-6 border border-[#adadad] cursor-pointer p-0"
                />
              </div>
            </div>
          )}

          {/* 6. CUSTOM SCRIPT EDITOR */}
          {dialog === 'script_editor' && (
            <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
              <div className={`md:col-span-4 border rounded-xs p-2 space-y-1.5 ${cardCls}`}>
                <div className="flex items-center justify-between mb-1">
                  <span className="font-semibold text-[11px]">Saved Scripts</span>
                  <button
                    type="button"
                    onClick={handleNewCustomMacro}
                    className={`px-1.5 py-0.5 border rounded-xs text-[10.5px] cursor-pointer flex items-center gap-0.5 ${btnCls}`}
                  >
                    <Plus className="w-3 h-3" />
                    New
                  </button>
                </div>
                <div className="space-y-1 max-h-[260px] overflow-y-auto">
                  {customMacros.map((m) => (
                    <div
                      key={m.id}
                      onClick={() => {
                        setSelectedMacroId(m.id);
                        setDraftName(m.name);
                        setDraftCode(m.code);
                        setScriptError(null);
                      }}
                      className={`px-2 py-1.5 rounded-xs border cursor-pointer flex items-center justify-between gap-1 ${
                        selectedMacroId === m.id
                          ? 'bg-[#0078d7] text-white border-[#0078d7]'
                          : isDark
                          ? 'border-transparent hover:bg-zinc-600/50'
                          : 'border-transparent hover:bg-[#e5f1fb]'
                      }`}
                    >
                      <span className="truncate text-[11px]">{m.name}</span>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleDeleteCustomMacro(m.id);
                        }}
                        className="opacity-70 hover:opacity-100 cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              <div className="md:col-span-8 space-y-2">
                <input
                  type="text"
                  value={draftName}
                  onChange={(e) => setDraftName(e.target.value)}
                  placeholder="Macro Name"
                  className={`w-full px-2 py-1 border rounded-xs font-medium ${inputCls}`}
                />
                <textarea
                  value={draftCode}
                  onChange={(e) => {
                    setDraftCode(e.target.value);
                    setScriptError(null);
                  }}
                  spellCheck={false}
                  rows={11}
                  className={`w-full p-2.5 border rounded-xs font-mono text-[11px] outline-none focus:border-[#0078d7] ${inputCls}`}
                />
                <div className={`text-[10.5px] ${mutedTextCls}`}>
                  Helpers: <code>page</code> (width, height), <code>objects</code>,{' '}
                  <code>addRect(cx, cy, w, h, opts)</code>, <code>addCircle(cx, cy, r, opts)</code>,{' '}
                  <code>addText(text, cx, cy, opts)</code>, <code>toast(msg)</code>
                </div>
                {scriptError && (
                  <div className="p-2 rounded-xs bg-red-500/15 border border-red-500/40 text-red-500 text-[11px] font-mono">
                    {scriptError}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div
          className={`px-4 py-2.5 border-t flex items-center justify-end gap-2 shrink-0 ${
            isDark ? 'bg-[#44474d] border-[#646870]' : 'bg-[#ebecee] border-[#d4d6da]'
          }`}
        >
          {dialog === 'calendar' && (
            <button
              type="button"
              onClick={() => {
                if (!canvas) return;
                generateCalendarOnCanvas(canvas, pageConfig, calCfg);
                onCommitted(
                  `Calendar ${calCfg.year}`,
                  `Generated ${
                    calCfg.layout === 'year_4x3'
                      ? `${calCfg.year} Full-Year`
                      : `${MONTH_NAMES[calCfg.month]} ${calCfg.year}`
                  } Calendar`
                );
                onClose();
              }}
              className={`px-4 py-1 rounded-xs cursor-pointer ${primaryBtnCls}`}
            >
              Generate Calendar
            </button>
          )}

          {dialog === 'converter' && (
            <button
              type="button"
              disabled={queue.length === 0 || isConverting}
              onClick={handleRunBatchConvert}
              className={`px-4 py-1 rounded-xs flex items-center gap-1.5 disabled:opacity-45 cursor-pointer ${primaryBtnCls}`}
            >
              <Download className="w-3.5 h-3.5" />
              <span>{isConverting ? 'Converting...' : `Convert & Download (${queue.length})`}</span>
            </button>
          )}

          {dialog === 'numbering' && (
            <button
              type="button"
              onClick={() => {
                if (!canvas) return;
                generateNumberingGridOnCanvas(canvas, pageConfig, numCfg);
                onCommitted('Ticket Numbering', `Generated ${numCfg.count} numbered items`);
                onClose();
              }}
              className={`px-4 py-1 rounded-xs cursor-pointer ${primaryBtnCls}`}
            >
              Generate Grid
            </button>
          )}

          {dialog === 'guides' && (
            <button
              type="button"
              onClick={() => {
                if (!canvas) return;
                generateGuideGridOnCanvas(canvas, pageConfig, guideCfg);
                onCommitted('Guide Grid', 'Added layout guide grid to page');
                onClose();
              }}
              className={`px-4 py-1 rounded-xs cursor-pointer ${primaryBtnCls}`}
            >
              Generate Guides
            </button>
          )}

          {dialog === 'script_editor' && (
            <>
              <button
                type="button"
                onClick={handleSaveCustomMacro}
                className={`px-3 py-1 border rounded-xs cursor-pointer ${btnCls}`}
              >
                Save Script
              </button>
              <button
                type="button"
                onClick={() => {
                  if (!canvas) return;
                  const res = executeCustomMacroScript(draftCode, canvas, pageConfig, onToast);
                  if (res.ok) {
                    setScriptError(null);
                    onCommitted(`Macro: ${draftName}`, `Ran script "${draftName}"`);
                  } else {
                    setScriptError(res.error || 'Execution error');
                  }
                }}
                className={`px-4 py-1 rounded-xs flex items-center gap-1 cursor-pointer ${primaryBtnCls}`}
              >
                <Play className="w-3.5 h-3.5" />
                <span>Run Script</span>
              </button>
            </>
          )}

          <button
            type="button"
            onClick={onClose}
            className={`px-3.5 py-1 border rounded-xs cursor-pointer ${btnCls}`}
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
