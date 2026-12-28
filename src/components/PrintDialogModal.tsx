import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { jsPDF } from 'jspdf';
import {
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Info,
  Lock,
  Settings,
  Unlock,
  X,
} from 'lucide-react';
import { PageConfig, ThemeMode } from '../types';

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
      const a = Math.max(1, Math.min(maxPage, parseInt(dashMatch[1], 10)));
      const b = Math.max(1, Math.min(maxPage, parseInt(dashMatch[2], 10)));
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

export interface PrintDialogModalProps {
  isOpen: boolean;
  onClose: () => void;
  documentName: string;
  pageConfig: PageConfig;
  pages?: PageConfig[];
  activePageIndex?: number;
  pageImages: string[];
  hasSelection?: boolean;
  selectionImage?: string | null;
  theme?: ThemeMode;
  onToast?: (msg: string) => void;
}

type PrintTabId = 'general' | 'color' | 'composite' | 'layout' | 'prepress' | 'issues';
type OrientationChoice = 'default' | 'portrait' | 'landscape';
type PrintRangeChoice = 'document' | 'current_page' | 'pages' | 'documents' | 'selection';
type ParityChoice = 'both' | 'even' | 'odd';
type PrintToFileMode = 'single' | 'separate' | 'pdf';
type ColorModeChoice = 'composite' | 'separations';
type ColorSettingsChoice = 'document' | 'proof';
type OutputColorChoice = 'native' | 'grayscale' | 'rgb' | 'cmyk';
type ImagePosMode = 'as_in_doc' | 'fit' | 'reposition';
type RepositionAnchor =
  | 'center'
  | 'top_left'
  | 'top_center'
  | 'top_right'
  | 'center_left'
  | 'center_right'
  | 'bottom_left'
  | 'bottom_center'
  | 'bottom_right';
type ImpositionPreset = 'full' | '2up' | '4up' | '8up' | '10up';
type RegMarkStyle = 'crosshair' | 'dual' | 'bullseye';
type PaperSizePreset = 'document' | 'a4' | 'letter' | 'legal' | 'a3' | 'a5' | 'custom';
type PrinterPropTabId = 'main' | 'more' | 'maintenance';
type MultiPageChoice = 'off' | '2up' | '4up' | '2x1' | '2x2';
type PrinterQualityPreset = 'draft' | 'standard' | 'high' | 'best';

interface PrinterPresetItem {
  id: string;
  name: string;
  icon: 'fast' | 'standard' | 'high' | '2up' | 'custom';
  builtin?: boolean;
  paperType: string;
  quality: PrinterQualityPreset;
  qualityDpi: 150 | 300 | 600 | 1200;
  multiPage: MultiPageChoice;
  twoSided: boolean;
  grayscale?: boolean;
}

const DEFAULT_PRINTER_PRESETS: PrinterPresetItem[] = [
  {
    id: 'doc-fast',
    name: 'Document - Fast',
    icon: 'fast',
    builtin: true,
    paperType: 'plain papers',
    quality: 'draft',
    qualityDpi: 150,
    multiPage: 'off',
    twoSided: false,
  },
  {
    id: 'doc-standard',
    name: 'Document - Standard Quality',
    icon: 'standard',
    builtin: true,
    paperType: 'plain papers',
    quality: 'standard',
    qualityDpi: 300,
    multiPage: 'off',
    twoSided: false,
  },
  {
    id: 'doc-high',
    name: 'Document - High Quality',
    icon: 'high',
    builtin: true,
    paperType: 'plain papers',
    quality: 'high',
    qualityDpi: 600,
    multiPage: 'off',
    twoSided: false,
  },
  {
    id: 'doc-2up',
    name: 'Document - 2-Up',
    icon: '2up',
    builtin: true,
    paperType: 'plain papers',
    quality: 'standard',
    qualityDpi: 300,
    multiPage: '2up',
    twoSided: false,
  },
];

interface PrinterPropertiesState {
  paperSize: PaperSizePreset;
  customWmm: number;
  customHmm: number;
  paperSource: string;
  mediaType: string;
  quality: PrinterQualityPreset;
  qualityDpi: 150 | 300 | 600 | 1200;
  duplex: 'none' | 'long' | 'short';
  twoSided: boolean;
  pageOrder: 'front_to_back' | 'back_to_front';
  pagesPerSheet: 1 | 2 | 4 | 6 | 9 | 16;
  multiPage: MultiPageChoice;
  multiPageOrder: 'left_right_top_bottom' | 'right_left_top_bottom' | 'top_bottom_left_right' | 'top_bottom_right_left';
  reverseOrder: boolean;
  printPreview: boolean;
  jobArrangerLite: boolean;
  borderless: boolean;
  brightness: number;
  contrast: number;
  highSpeed: boolean;
  quietMode: boolean;
  reduceEnlarge: boolean;
  outputScaleMode: 'fit' | 'zoom';
  zoomPct: number;
  rotate180: boolean;
  mirrorImage: boolean;
  edgeSmoothing: boolean;
  colorCorrection: 'auto' | 'custom';
  watermarkEnabled: boolean;
  watermarkText: string;
  selectedPresetId: string | null;
}

const DEFAULT_PRINTER_PROPS: PrinterPropertiesState = {
  paperSize: 'document',
  customWmm: 210,
  customHmm: 297,
  paperSource: 'Automatically Select',
  mediaType: 'plain papers',
  quality: 'high',
  qualityDpi: 600,
  duplex: 'none',
  twoSided: false,
  pageOrder: 'front_to_back',
  pagesPerSheet: 1,
  multiPage: 'off',
  multiPageOrder: 'left_right_top_bottom',
  reverseOrder: true,
  printPreview: false,
  jobArrangerLite: false,
  borderless: false,
  brightness: 0,
  contrast: 0,
  highSpeed: true,
  quietMode: false,
  reduceEnlarge: false,
  outputScaleMode: 'fit',
  zoomPct: 100,
  rotate180: false,
  mirrorImage: false,
  edgeSmoothing: true,
  colorCorrection: 'auto',
  watermarkEnabled: false,
  watermarkText: 'CONFIDENTIAL',
  selectedPresetId: null,
};

const PAPER_SIZE_DIMS_MM: Record<Exclude<PaperSizePreset, 'document' | 'custom'>, { label: string; w: number; h: number }> = {
  a5: { label: 'A5 148 x 210 mm', w: 148, h: 210 },
  a4: { label: 'A4 210 x 297 mm', w: 210, h: 297 },
  letter: { label: 'Letter 215.9 x 279.4 mm', w: 215.9, h: 279.4 },
  legal: { label: 'Legal 215.9 x 355.6 mm', w: 215.9, h: 355.6 },
  a3: { label: 'A3 297 x 420 mm', w: 297, h: 420 },
};

interface PrintSettings {
  // General
  printerName: string;
  orientation: OrientationChoice;
  usePpd: boolean;
  printToFile: boolean;
  printToFileMode: PrintToFileMode;
  rangeMode: PrintRangeChoice;
  pagesText: string;
  parity: ParityChoice;
  copies: number;
  collate: boolean;
  printAsBitmap: boolean;
  bitmapDpi: number;
  // Color
  colorMode: ColorModeChoice;
  colorSettings: ColorSettingsChoice;
  colorConversions: string;
  outputColors: OutputColorChoice;
  convertSpotToGray: boolean;
  colorProfile: string;
  preserveGrayNumbers: boolean;
  preservePureBlack: boolean;
  renderingIntent: string;
  // Composite
  overprints: 'Ignore' | 'Simulate' | 'Preserve';
  screenFreq: string;
  trappingMode: 'None' | 'Normal' | 'Always overprint';
  trappingWidthPt: number;
  textAbovePt: number;
  printTextInBlack: boolean;
  alwaysOverprintBlack: boolean;
  includedInks: Record<'Cyan' | 'Magenta' | 'Yellow' | 'Black', boolean>;
  // Layout
  posMode: ImagePosMode;
  fitIncludeMarks: boolean;
  repositionAnchor: RepositionAnchor;
  posXMm: number;
  posYMm: number;
  scaleX: number;
  scaleY: number;
  lockAspect: boolean;
  tiledPages: boolean;
  tileOverlapMm: number;
  tileOverlapPct: number;
  includeTilingMarks: boolean;
  tilesX: number;
  tilesY: number;
  bleedEnabled: boolean;
  bleedLimitMm: number;
  imposition: ImpositionPreset;
  // Prepress
  invert: boolean;
  mirror: boolean;
  printFileInfo: boolean;
  fileInfoText: string;
  printPageNumbers: boolean;
  pageNumWithinPage: boolean;
  cropMarks: boolean;
  cropExteriorOnly: boolean;
  marksToObjects: boolean;
  registrationMarks: boolean;
  regMarkStyle: RegMarkStyle;
  colorCalibrationBar: boolean;
  densitometerScales: boolean;
  densities: number[];
  downsampleColor: boolean;
  downsampleColorDpi: number;
  downsampleMono: boolean;
  downsampleMonoDpi: number;
  // Preflight
  preflightProfile: string;
}

interface PrinterInfo {
  name: string;
  status: string;
  location: string;
  comment: string;
  isPostScript: boolean;
  defaultOrientation: 'Portrait' | 'Landscape';
}

interface PreflightIssue {
  id: string;
  severity: 'info' | 'warning';
  title: string;
  details: string;
  suggestion: string;
}

const PRINTER_LIST: PrinterInfo[] = [
  {
    name: 'Default System Printer',
    status: 'Default printer; Ready',
    location: 'System Print Dialog',
    comment: '',
    isPostScript: false,
    defaultOrientation: 'Portrait',
  },
  {
    name: 'Save as PDF',
    status: 'Ready',
    location: 'Local File (.pdf)',
    comment: 'Exports print-ready vector/raster PDF',
    isPostScript: true,
    defaultOrientation: 'Portrait',
  },
  {
    name: 'EPSON M205 Series',
    status: 'Ready',
    location: 'USB001',
    comment: 'Monochrome Laser/InkTank',
    isPostScript: false,
    defaultOrientation: 'Portrait',
  },
  {
    name: 'Microsoft Print to PDF',
    status: 'Ready',
    location: 'PORTPROMPT:',
    comment: '',
    isPostScript: false,
    defaultOrientation: 'Portrait',
  },
  {
    name: 'HP LaserJet Pro PostScript',
    status: 'Ready',
    location: 'Network WSD',
    comment: 'PostScript Level 3',
    isPostScript: true,
    defaultOrientation: 'Portrait',
  },
];

const BUILTIN_STYLES: Record<string, Partial<PrintSettings>> = {
  'NuraDRAW Defaults': {
    outputColors: 'native',
    colorMode: 'composite',
    posMode: 'as_in_doc',
    cropMarks: false,
    registrationMarks: false,
    colorCalibrationBar: false,
    densitometerScales: false,
    bleedEnabled: false,
    invert: false,
    mirror: false,
  },
  'Draft Grayscale': {
    outputColors: 'grayscale',
    colorMode: 'composite',
    printAsBitmap: true,
    bitmapDpi: 150,
    posMode: 'fit',
    cropMarks: false,
  },
  'High Quality Photo': {
    outputColors: 'rgb',
    colorMode: 'composite',
    colorProfile: 'sRGB IEC61966-2.1',
    renderingIntent: 'Perceptual',
    printAsBitmap: false,
    bitmapDpi: 300,
    posMode: 'fit',
  },
  'Press Ready (CMYK + Marks)': {
    outputColors: 'cmyk',
    colorMode: 'composite',
    colorProfile: 'U.S. Web Coated (SWOP) v2',
    bleedEnabled: true,
    bleedLimitMm: 4.0,
    cropMarks: true,
    registrationMarks: true,
    colorCalibrationBar: true,
    densitometerScales: true,
    printFileInfo: true,
  },
};

const ALL_DENSITIES = [0, 5, 25, 50, 75, 95, 100];
const PX_PER_MM = 96 / 25.4;
const STYLES_STORAGE_KEY = 'nuradraw_print_styles';
const IGNORED_ISSUES_KEY = 'nuradraw_print_ignored_issues';

function makeDefaultSettings(documentName: string): PrintSettings {
  return {
    printerName: 'Default System Printer',
    orientation: 'default',
    usePpd: false,
    printToFile: false,
    printToFileMode: 'single',
    rangeMode: 'document',
    pagesText: '1',
    parity: 'both',
    copies: 1,
    collate: false,
    printAsBitmap: false,
    bitmapDpi: 300,

    colorMode: 'composite',
    colorSettings: 'document',
    colorConversions: 'NuraDRAW',
    outputColors: 'grayscale',
    convertSpotToGray: false,
    colorProfile: '(Document) Dot Gain 20%',
    preserveGrayNumbers: false,
    preservePureBlack: true,
    renderingIntent: 'Relative colorimetric',

    overprints: 'Ignore',
    screenFreq: 'Default',
    trappingMode: 'None',
    trappingWidthPt: 0.5,
    textAbovePt: 18.0,
    printTextInBlack: false,
    alwaysOverprintBlack: false,
    includedInks: { Cyan: true, Magenta: true, Yellow: true, Black: true },

    posMode: 'as_in_doc',
    fitIncludeMarks: false,
    repositionAnchor: 'center',
    posXMm: 0,
    posYMm: 0,
    scaleX: 100,
    scaleY: 100,
    lockAspect: true,
    tiledPages: false,
    tileOverlapMm: 0.0,
    tileOverlapPct: 0,
    includeTilingMarks: false,
    tilesX: 1,
    tilesY: 1,
    bleedEnabled: false,
    bleedLimitMm: 4.0,
    imposition: 'full',

    invert: false,
    mirror: false,
    printFileInfo: false,
    fileInfoText: documentName || 'Untitled-1',
    printPageNumbers: false,
    pageNumWithinPage: false,
    cropMarks: false,
    cropExteriorOnly: false,
    marksToObjects: false,
    registrationMarks: false,
    regMarkStyle: 'crosshair',
    colorCalibrationBar: false,
    densitometerScales: false,
    densities: [...ALL_DENSITIES],
    downsampleColor: false,
    downsampleColorDpi: 300,
    downsampleMono: false,
    downsampleMonoDpi: 1200,

    preflightProfile: 'Default Settings',
  };
}

function getImpositionGrid(preset: ImpositionPreset): { cols: number; rows: number } {
  switch (preset) {
    case '2up':
      return { cols: 2, rows: 1 };
    case '4up':
      return { cols: 2, rows: 2 };
    case '8up':
      return { cols: 2, rows: 4 };
    case '10up':
      return { cols: 2, rows: 5 };
    case 'full':
    default:
      return { cols: 1, rows: 1 };
  }
}

export const PrintDialogModal: React.FC<PrintDialogModalProps> = ({
  isOpen,
  onClose,
  documentName,
  pageConfig,
  pages,
  activePageIndex = 0,
  pageImages,
  hasSelection = false,
  selectionImage = null,
  theme = 'light',
  onToast,
}) => {
  const isDark = theme === 'dark';
  const [activeTab, setActiveTab] = useState<PrintTabId>('general');
  const [settings, setSettings] = useState<PrintSettings>(() => makeDefaultSettings(documentName));
  const [appliedSnapshot, setAppliedSnapshot] = useState<string>('');
  const [previewPageIdx, setPreviewPageIdx] = useState<number>(0);
  const [selectedStyleName, setSelectedStyleName] = useState<string>('NuraDRAW Defaults');
  const [customStyles, setCustomStyles] = useState<Record<string, PrintSettings>>(() => {
    try {
      const raw = localStorage.getItem(STYLES_STORAGE_KEY);
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  });
  const [showSaveStyleBox, setShowSaveStyleBox] = useState<boolean>(false);
  const [newStyleName, setNewStyleName] = useState<string>('');
  const [showHelpTip, setShowHelpTip] = useState<boolean>(false);
  const [ignoredIssueIds, setIgnoredIssueIds] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(IGNORED_ISSUES_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });
  const [selectedIssueId, setSelectedIssueId] = useState<string | null>(null);
  const [isPrinting, setIsPrinting] = useState<boolean>(false);
  const [printSheetsDataUrls, setPrintSheetsDataUrls] = useState<string[]>([]);
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const savedTitleRef = useRef<string | null>(null);
  const loadedPreviewImgRef = useRef<{ src: string; img: HTMLImageElement } | null>(null);
  const [previewImgTick, setPreviewImgTick] = useState<number>(0);

  // Printer Properties nested dialog state
  const [showPrinterProps, setShowPrinterProps] = useState<boolean>(false);
  const [printerPropsTab, setPrinterPropsTab] = useState<PrinterPropTabId>('main');
  const [printerProps, setPrinterProps] = useState<PrinterPropertiesState>({ ...DEFAULT_PRINTER_PROPS });
  const [draftPrinterProps, setDraftPrinterProps] = useState<PrinterPropertiesState>({ ...DEFAULT_PRINTER_PROPS });
  const [draftPropOrientation, setDraftPropOrientation] = useState<OrientationChoice>('portrait');
  const [draftPropOutputColor, setDraftPropOutputColor] = useState<OutputColorChoice>('grayscale');
  const [draftPropCopies, setDraftPropCopies] = useState<number>(1);
  const [draftPropCollate, setDraftPropCollate] = useState<boolean>(false);
  const [printerPresets, setPrinterPresets] = useState<PrinterPresetItem[]>(() => {
    try {
      const saved = localStorage.getItem('nuradraw_printer_presets');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {
      // ignore
    }
    return DEFAULT_PRINTER_PRESETS;
  });
  const [propsSubModal, setPropsSubModal] = useState<
    null | 'presets' | 'ink' | 'duplex' | 'pageorder' | 'show_settings' | 'help'
  >(null);
  const [newPresetName, setNewPresetName] = useState<string>('');
  const [maintenanceStatus, setMaintenanceStatus] = useState<string | null>(null);

  const openPrinterProperties = () => {
    setDraftPrinterProps({ ...printerProps });
    setDraftPropOrientation(settings.orientation === 'default' ? (sheetWMm > sheetHMm ? 'landscape' : 'portrait') : settings.orientation);
    setDraftPropOutputColor(settings.outputColors);
    setDraftPropCopies(settings.copies);
    setDraftPropCollate(settings.collate);
    setPropsSubModal(null);
    setMaintenanceStatus(null);
    setPrinterPropsTab('main');
    setShowPrinterProps(true);
  };

  const applyPrinterPreset = (preset: PrinterPresetItem) => {
    setDraftPrinterProps((p) => ({
      ...p,
      selectedPresetId: preset.id,
      mediaType: preset.paperType,
      quality: preset.quality,
      qualityDpi: preset.qualityDpi,
      multiPage: preset.multiPage,
      pagesPerSheet: preset.multiPage === '2up' ? 2 : preset.multiPage === '4up' ? 4 : 1,
      twoSided: preset.twoSided,
      duplex: preset.twoSided ? (p.duplex === 'none' ? 'long' : p.duplex) : 'none',
    }));
    if (preset.grayscale !== undefined) {
      setDraftPropOutputColor(preset.grayscale ? 'grayscale' : 'cmyk');
    }
  };

  const saveCustomPrinterPreset = () => {
    const trimmed = newPresetName.trim();
    if (!trimmed) return;
    const item: PrinterPresetItem = {
      id: `custom-${Date.now()}`,
      name: trimmed,
      icon: 'custom',
      paperType: draftPrinterProps.mediaType,
      quality: draftPrinterProps.quality,
      qualityDpi: draftPrinterProps.qualityDpi,
      multiPage: draftPrinterProps.multiPage,
      twoSided: draftPrinterProps.twoSided,
      grayscale: draftPropOutputColor === 'grayscale',
    };
    const next = [...printerPresets, item];
    setPrinterPresets(next);
    setDraftPrinterProps((p) => ({ ...p, selectedPresetId: item.id }));
    setNewPresetName('');
    try {
      localStorage.setItem('nuradraw_printer_presets', JSON.stringify(next));
    } catch {
      // ignore
    }
  };

  const deletePrinterPreset = (id: string) => {
    const next = printerPresets.filter((p) => p.id !== id);
    setPrinterPresets(next);
    if (draftPrinterProps.selectedPresetId === id) {
      setDraftPrinterProps((p) => ({ ...p, selectedPresetId: null }));
    }
    try {
      localStorage.setItem('nuradraw_printer_presets', JSON.stringify(next));
    } catch {
      // ignore
    }
  };

  const resetPrinterPropertiesDefaults = () => {
    setDraftPrinterProps({ ...DEFAULT_PRINTER_PROPS });
    setDraftPropOrientation('portrait');
    setDraftPropOutputColor('grayscale');
    setDraftPropCopies(1);
    setDraftPropCollate(false);
  };

  const applyPrinterProperties = () => {
    setPrinterProps({ ...draftPrinterProps });
    const nextImposition: ImpositionPreset =
      draftPrinterProps.multiPage === '2up'
        ? '2up'
        : draftPrinterProps.multiPage === '4up'
        ? '4up'
        : 'full';
    setSettings((prev) => ({
      ...prev,
      orientation: draftPropOrientation,
      outputColors: draftPropOutputColor,
      bitmapDpi: draftPrinterProps.qualityDpi,
      copies: Math.max(1, Math.min(999, draftPropCopies)),
      collate: draftPropCollate,
      mirror: draftPrinterProps.mirrorImage,
      imposition: nextImposition,
      posMode: draftPrinterProps.reduceEnlarge && draftPrinterProps.outputScaleMode === 'fit' ? 'fit' : prev.posMode,
    }));
    setShowPrinterProps(false);
    setPropsSubModal(null);
    const szLabel =
      draftPrinterProps.paperSize === 'document'
        ? 'Document Size'
        : draftPrinterProps.paperSize === 'custom'
        ? `${draftPrinterProps.customWmm}×${draftPrinterProps.customHmm} mm`
        : PAPER_SIZE_DIMS_MM[draftPrinterProps.paperSize].label;
    onToast?.(`${selectedPrinter.name} updated (${szLabel}, ${draftPrinterProps.quality})`);
  };

  const update = <K extends keyof PrintSettings>(key: K, value: PrintSettings[K]) => {
    setSettings((prev) => ({ ...prev, [key]: value }));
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

  const settingsRef = useRef<PrintSettings>(settings);
  settingsRef.current = settings;

  useEffect(() => {
    if (!isOpen) return;
    setActiveTab('general');
    setShowSaveStyleBox(false);
    setShowHelpTip(false);
    const nextIdx = Math.max(0, Math.min(Math.max(0, pageImages.length - 1), activePageIndex));
    setPreviewPageIdx(nextIdx);
    const prev = settingsRef.current;
    const next: PrintSettings = {
      ...prev,
      fileInfoText: documentName || 'Untitled-1',
      pagesText: String(nextIdx + 1),
      rangeMode: prev.rangeMode === 'selection' && !hasSelection ? 'document' : prev.rangeMode,
    };
    setSettings(next);
    setAppliedSnapshot(JSON.stringify(next));
  }, [isOpen, documentName, pageImages.length, activePageIndex, hasSelection]);

  const isDirty = useMemo(
    () => appliedSnapshot !== '' && JSON.stringify(settings) !== appliedSnapshot,
    [settings, appliedSnapshot]
  );

  const selectedPrinter = useMemo(
    () => PRINTER_LIST.find((p) => p.name === settings.printerName) || PRINTER_LIST[0],
    [settings.printerName]
  );

  const allPreflightIssues = useMemo<PreflightIssue[]>(() => {
    const list: PreflightIssue[] = [];
    if (!selectedPrinter.isPostScript && settings.colorConversions === 'NuraDRAW') {
      list.push({
        id: 'non_ps_color_correction',
        severity: 'info',
        title: 'Color correction has been enabled for non-PostScript output',
        details:
          'Color output to this device will be calibrated using the currently selected composite color profile. If the driver for this device is also set to do color correction, it may happen twice which will cause inconsistent results.',
        suggestion:
          'If you wish to use the printer driver color correction, set it to perform color corrections in the Color tab. If you wish to use NuraDRAW color correction, turn off color correction in the printer driver by choosing "Properties" under the General tab.',
      });
    }
    if (settings.printAsBitmap && settings.bitmapDpi < 150) {
      list.push({
        id: 'low_bitmap_dpi',
        severity: 'warning',
        title: `Low bitmap output resolution (${settings.bitmapDpi} dpi)`,
        details:
          'Rasterizing pages below 150 dpi can cause visible pixelation on text, curves, and fine vector line art.',
        suggestion: 'Increase Print as bitmap resolution to 300 dpi or uncheck Print as bitmap.',
      });
    }
    if (settings.cropMarks && !settings.bleedEnabled) {
      list.push({
        id: 'crop_without_bleed',
        severity: 'warning',
        title: 'Crop/fold marks enabled without a bleed limit',
        details:
          'When trimming printed sheets along crop marks, slight blade shifts can leave thin white edges without bleed.',
        suggestion: 'Enable Bleed limit (3.0–4.0 mm) on the Layout tab for clean full-bleed trimming.',
      });
    }
    if (settings.tiledPages && !settings.includeTilingMarks) {
      list.push({
        id: 'tiled_without_marks',
        severity: 'info',
        title: 'Tiled pages enabled without tiling marks',
        details:
          'Aligning multi-sheet poster tiles by hand is difficult when alignment ticks are disabled.',
        suggestion: 'Enable "Include tiling marks" on the Layout tab for easier assembly.',
      });
    }
    if (settings.colorMode === 'separations' && settings.outputColors === 'grayscale') {
      list.push({
        id: 'sep_grayscale_mismatch',
        severity: 'warning',
        title: 'Separations selected with Grayscale output profile',
        details:
          'Color separations output individual CMYK/spot plates, whereas Grayscale flattens the document to one channel.',
        suggestion: 'Switch Output colors to CMYK on the Color tab for accurate separation plates.',
      });
    }
    return list;
  }, [selectedPrinter.isPostScript, settings]);

  const activeIssues = useMemo(
    () => allPreflightIssues.filter((i) => !ignoredIssueIds.includes(i.id)),
    [allPreflightIssues, ignoredIssueIds]
  );

  const currentIssue = useMemo(() => {
    if (activeIssues.length === 0) return null;
    return activeIssues.find((i) => i.id === selectedIssueId) || activeIssues[0];
  }, [activeIssues, selectedIssueId]);

  const docPageCfg = pages?.[previewPageIdx] || pageConfig;
  const baseDocWMm = Math.max(5, (docPageCfg?.width || 793.7) / PX_PER_MM);
  const baseDocHMm = Math.max(5, (docPageCfg?.height || 1122.5) / PX_PER_MM);

  const refSheetBaseW =
    printerProps.paperSize === 'document'
      ? baseDocWMm
      : printerProps.paperSize === 'custom'
      ? Math.max(20, printerProps.customWmm)
      : PAPER_SIZE_DIMS_MM[printerProps.paperSize].w;
  const refSheetBaseH =
    printerProps.paperSize === 'document'
      ? baseDocHMm
      : printerProps.paperSize === 'custom'
      ? Math.max(20, printerProps.customHmm)
      : PAPER_SIZE_DIMS_MM[printerProps.paperSize].h;

  const isLandscapeSheet =
    settings.orientation === 'landscape'
      ? true
      : settings.orientation === 'portrait'
      ? false
      : refSheetBaseW > refSheetBaseH;

  const sheetWMm = isLandscapeSheet
    ? Math.max(refSheetBaseW, refSheetBaseH)
    : Math.min(refSheetBaseW, refSheetBaseH);
  const sheetHMm = isLandscapeSheet
    ? Math.min(refSheetBaseW, refSheetBaseH)
    : Math.max(refSheetBaseW, refSheetBaseH);

  const artPreviewSrc =
    settings.rangeMode === 'selection' && hasSelection && selectionImage
      ? selectionImage
      : pageImages[previewPageIdx] || pageImages[0] || '';

  // Compute artwork rect (mm) on the sheet
  const computedArtRect = useMemo(() => {
    const margin = settings.fitIncludeMarks || settings.cropMarks || settings.registrationMarks ? 10 : 5;
    const availW = Math.max(5, sheetWMm - margin * 2);
    const availH = Math.max(5, sheetHMm - margin * 2);

    if (settings.posMode === 'fit') {
      const ratio = Math.min(availW / baseDocWMm, availH / baseDocHMm);
      const w = baseDocWMm * ratio;
      const h = baseDocHMm * ratio;
      return {
        x: (sheetWMm - w) / 2,
        y: (sheetHMm - h) / 2,
        w,
        h,
      };
    }

    if (settings.posMode === 'reposition') {
      const w = baseDocWMm * (settings.scaleX / 100);
      const h = baseDocHMm * (settings.scaleY / 100);
      let x = (sheetWMm - w) / 2;
      let y = (sheetHMm - h) / 2;
      switch (settings.repositionAnchor) {
        case 'top_left':
          x = margin;
          y = margin;
          break;
        case 'top_center':
          x = (sheetWMm - w) / 2;
          y = margin;
          break;
        case 'top_right':
          x = sheetWMm - margin - w;
          y = margin;
          break;
        case 'center_left':
          x = margin;
          y = (sheetHMm - h) / 2;
          break;
        case 'center_right':
          x = sheetWMm - margin - w;
          y = (sheetHMm - h) / 2;
          break;
        case 'bottom_left':
          x = margin;
          y = sheetHMm - margin - h;
          break;
        case 'bottom_center':
          x = (sheetWMm - w) / 2;
          y = sheetHMm - margin - h;
          break;
        case 'bottom_right':
          x = sheetWMm - margin - w;
          y = sheetHMm - margin - h;
          break;
        case 'center':
        default:
          break;
      }
      return { x, y, w, h };
    }

    // as_in_doc
    const w = baseDocWMm * (settings.scaleX / 100);
    const h = baseDocHMm * (settings.scaleY / 100);
    return {
      x: (sheetWMm - w) / 2 + settings.posXMm,
      y: (sheetHMm - h) / 2 + settings.posYMm,
      w,
      h,
    };
  }, [settings, sheetWMm, sheetHMm, baseDocWMm, baseDocHMm]);

  // Preload active preview image
  useEffect(() => {
    if (!isOpen || !artPreviewSrc) return;
    if (loadedPreviewImgRef.current?.src === artPreviewSrc) return;
    const img = new Image();
    img.onload = () => {
      loadedPreviewImgRef.current = { src: artPreviewSrc, img };
      setPreviewImgTick((t) => t + 1);
    };
    img.src = artPreviewSrc;
  }, [isOpen, artPreviewSrc]);

  // Draw crisp live sheet preview onto canvas
  useEffect(() => {
    if (!isOpen) return;
    const canvas = previewCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const maxW = 280;
    const maxH = 385;
    const fitScale = Math.min(maxW / sheetWMm, maxH / sheetHMm);
    const cssW = Math.max(80, Math.round(sheetWMm * fitScale));
    const cssH = Math.max(80, Math.round(sheetHMm * fitScale));

    canvas.width = Math.round(cssW * dpr);
    canvas.height = Math.round(cssH * dpr);
    canvas.style.width = `${cssW}px`;
    canvas.style.height = `${cssH}px`;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, cssW, cssH);

    const mmToPx = fitScale;
    const marginPx = 4 * mmToPx;

    // Draw printable margin dashed rectangle
    ctx.save();
    ctx.strokeStyle = '#1f2937';
    ctx.lineWidth = 1;
    ctx.setLineDash([2.5, 2]);
    ctx.strokeRect(marginPx, marginPx, cssW - marginPx * 2, cssH - marginPx * 2);
    ctx.restore();

    const drawArtworkIntoRect = (
      xMm: number,
      yMm: number,
      wMm: number,
      hMm: number
    ) => {
      const rx = xMm * mmToPx;
      const ry = yMm * mmToPx;
      const rw = wMm * mmToPx;
      const rh = hMm * mmToPx;

      // Bleed limit visual hint
      if (settings.bleedEnabled && settings.bleedLimitMm > 0) {
        const b = settings.bleedLimitMm * mmToPx;
        ctx.save();
        ctx.strokeStyle = '#ef4444';
        ctx.lineWidth = 0.75;
        ctx.setLineDash([2, 2]);
        ctx.strokeRect(rx - b, ry - b, rw + b * 2, rh + b * 2);
        ctx.restore();
      }

      const loaded = loadedPreviewImgRef.current;
      ctx.save();
      // Apply visual transforms (Mirror / Invert / Grayscale / Separations)
      const filters: string[] = [];
      if (settings.outputColors === 'grayscale' && settings.colorMode === 'composite') {
        filters.push('grayscale(100%)');
      } else if (settings.colorMode === 'separations') {
        filters.push('grayscale(100%) contrast(1.12)');
      }
      if (settings.invert) {
        filters.push('invert(100%)');
      }
      if (filters.length > 0 && 'filter' in ctx) {
        ctx.filter = filters.join(' ');
      }

      if (settings.mirror) {
        ctx.translate(rx + rw, ry);
        ctx.scale(-1, 1);
        if (loaded && loaded.src === artPreviewSrc) {
          ctx.drawImage(loaded.img, 0, 0, rw, rh);
        }
      } else if (loaded && loaded.src === artPreviewSrc) {
        ctx.drawImage(loaded.img, rx, ry, rw, rh);
      } else {
        ctx.strokeStyle = '#64748b';
        ctx.lineWidth = 1;
        ctx.strokeRect(rx, ry, rw, rh);
      }
      ctx.restore();

      // Crop / fold marks
      if (settings.cropMarks) {
        ctx.save();
        ctx.strokeStyle = '#111827';
        ctx.lineWidth = 0.75;
        const mLen = 3.5 * mmToPx;
        const gap = 1 * mmToPx;
        const corners = [
          [rx, ry, -1, -1],
          [rx + rw, ry, 1, -1],
          [rx, ry + rh, -1, 1],
          [rx + rw, ry + rh, 1, 1],
        ];
        ctx.beginPath();
        corners.forEach(([cx, cy, dx, dy]) => {
          ctx.moveTo(cx + dx * gap, cy);
          ctx.lineTo(cx + dx * (gap + mLen), cy);
          ctx.moveTo(cx, cy + dy * gap);
          ctx.lineTo(cx, cy + dy * (gap + mLen));
        });
        ctx.stroke();
        ctx.restore();
      }
    };

    const impGrid = getImpositionGrid(settings.imposition);
    if (impGrid.cols > 1 || impGrid.rows > 1) {
      const m = 6;
      const g = 3;
      const cellW = (sheetWMm - m * 2 - g * (impGrid.cols - 1)) / impGrid.cols;
      const cellH = (sheetHMm - m * 2 - g * (impGrid.rows - 1)) / impGrid.rows;
      for (let r = 0; r < impGrid.rows; r++) {
        for (let c = 0; c < impGrid.cols; c++) {
          drawArtworkIntoRect(m + c * (cellW + g), m + r * (cellH + g), cellW, cellH);
        }
      }
    } else {
      drawArtworkIntoRect(
        computedArtRect.x,
        computedArtRect.y,
        computedArtRect.w,
        computedArtRect.h
      );
    }

    // Tiling overlay
    if (settings.tiledPages && (settings.tilesX > 1 || settings.tilesY > 1)) {
      ctx.save();
      ctx.strokeStyle = '#0078d7';
      ctx.lineWidth = 0.85;
      ctx.setLineDash([4, 3]);
      for (let tx = 1; tx < settings.tilesX; tx++) {
        const px = (cssW / settings.tilesX) * tx;
        ctx.beginPath();
        ctx.moveTo(px, marginPx);
        ctx.lineTo(px, cssH - marginPx);
        ctx.stroke();
      }
      for (let ty = 1; ty < settings.tilesY; ty++) {
        const py = (cssH / settings.tilesY) * ty;
        ctx.beginPath();
        ctx.moveTo(marginPx, py);
        ctx.lineTo(cssW - marginPx, py);
        ctx.stroke();
      }
      ctx.restore();
    }

    // Registration marks
    if (settings.registrationMarks) {
      const pts = [
        [cssW / 2, marginPx + 5],
        [cssW / 2, cssH - marginPx - 5],
        [marginPx + 5, cssH / 2],
        [cssW - marginPx - 5, cssH / 2],
      ];
      ctx.save();
      ctx.strokeStyle = '#111827';
      ctx.lineWidth = 0.8;
      pts.forEach(([px, py]) => {
        ctx.beginPath();
        ctx.arc(px, py, 3.2, 0, Math.PI * 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(px - 5.5, py);
        ctx.lineTo(px + 5.5, py);
        ctx.moveTo(px, py - 5.5);
        ctx.lineTo(px, py + 5.5);
        ctx.stroke();
      });
      ctx.restore();
    }

    // Color calibration bar (top)
    if (settings.colorCalibrationBar) {
      const swatches = ['#00aeef', '#ec008c', '#fff200', '#111827', '#ef4444', '#22c55e', '#2563eb'];
      const sw = 9;
      const sh = 6;
      const startX = (cssW - swatches.length * sw) / 2;
      swatches.forEach((col, i) => {
        ctx.fillStyle = col;
        ctx.fillRect(startX + i * sw, marginPx + 2, sw - 0.5, sh);
        ctx.strokeStyle = '#111827';
        ctx.lineWidth = 0.4;
        ctx.strokeRect(startX + i * sw, marginPx + 2, sw - 0.5, sh);
      });
    }

    // Densitometer scale (bottom)
    if (settings.densitometerScales && settings.densities.length > 0) {
      const sorted = [...settings.densities].sort((a, b) => a - b);
      const sw = 9;
      const sh = 5.5;
      const startX = (cssW - sorted.length * sw) / 2;
      const y = cssH - marginPx - sh - 2;
      sorted.forEach((pct, i) => {
        const v = Math.round(255 * (1 - pct / 100));
        ctx.fillStyle = `rgb(${v},${v},${v})`;
        ctx.fillRect(startX + i * sw, y, sw - 0.5, sh);
        ctx.strokeStyle = '#374151';
        ctx.lineWidth = 0.4;
        ctx.strokeRect(startX + i * sw, y, sw - 0.5, sh);
      });
    }

    // File information label
    if (settings.printFileInfo) {
      ctx.save();
      ctx.fillStyle = '#111827';
      ctx.font = '7px Segoe UI, sans-serif';
      const label = `${settings.fileInfoText || documentName}  ${new Date().toLocaleDateString()}`;
      ctx.fillText(label, marginPx + 3, cssH - marginPx - 3);
      ctx.restore();
    }

    // Page number label
    if (settings.printPageNumbers) {
      ctx.save();
      ctx.fillStyle = '#111827';
      ctx.font = 'bold 7.5px Segoe UI, sans-serif';
      const txt = `Page ${previewPageIdx + 1}`;
      const y = settings.pageNumWithinPage ? marginPx + 14 : marginPx + 8;
      ctx.fillText(txt, cssW - marginPx - 28, y);
      ctx.restore();
    }
  }, [isOpen, settings, sheetWMm, sheetHMm, computedArtRect, artPreviewSrc, previewImgTick, documentName, previewPageIdx]);

  if (!isOpen) return null;

  const getSelectedPageIndices = (): number[] => {
    const count = Math.max(1, pageImages.length);
    if (settings.rangeMode === 'selection' && hasSelection && selectionImage) {
      return [0];
    }
    if (settings.rangeMode === 'current_page') {
      return [Math.max(0, Math.min(count - 1, activePageIndex))];
    }
    if (settings.rangeMode === 'pages') {
      let indices = parsePrintPageRange(settings.pagesText, count);
      if (indices.length === 0) indices = [Math.max(0, Math.min(count - 1, activePageIndex))];
      if (settings.parity === 'even') indices = indices.filter((i) => (i + 1) % 2 === 0);
      if (settings.parity === 'odd') indices = indices.filter((i) => (i + 1) % 2 === 1);
      return indices.length > 0 ? indices : [Math.max(0, Math.min(count - 1, activePageIndex))];
    }
    return Array.from({ length: count }, (_, i) => i);
  };

  const renderFinalSheets = async (): Promise<string[]> => {
    const isSelMode = settings.rangeMode === 'selection' && hasSelection && selectionImage;
    const indices = getSelectedPageIndices();
    const sourceUrls = isSelMode ? [selectionImage!] : indices.map((i) => pageImages[i] || pageImages[0]);

    const loadedImgs = await Promise.all(
      sourceUrls.map(
        (src) =>
          new Promise<HTMLImageElement>((resolve) => {
            const img = new Image();
            img.onload = () => resolve(img);
            img.onerror = () => resolve(img);
            img.src = src;
          })
      )
    );

    const dpi = settings.printAsBitmap ? Math.max(72, Math.min(300, settings.bitmapDpi)) : 200;
    const pxPerMm = dpi / 25.4;
    const maxSheetMm = Math.max(sheetWMm, sheetHMm);
    const scale = maxSheetMm * pxPerMm > 4200 ? 4200 / maxSheetMm : pxPerMm;
    const pxW = Math.max(1, Math.round(sheetWMm * scale));
    const pxH = Math.max(1, Math.round(sheetHMm * scale));

    const impGrid = getImpositionGrid(settings.imposition);
    const perSheet = impGrid.cols * impGrid.rows;
    const baseSheetUrls: string[] = [];

    for (let s = 0; s < loadedImgs.length; s += perSheet) {
      const c = document.createElement('canvas');
      c.width = pxW;
      c.height = pxH;
      const ctx = c.getContext('2d');
      if (!ctx) continue;

      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, pxW, pxH);

      const drawOne = (img: HTMLImageElement, xMm: number, yMm: number, wMm: number, hMm: number) => {
        const rx = xMm * scale;
        const ry = yMm * scale;
        const rw = wMm * scale;
        const rh = hMm * scale;

        ctx.save();
        const filters: string[] = [];
        if (settings.outputColors === 'grayscale' || settings.colorMode === 'separations') {
          filters.push('grayscale(100%)');
        }
        if (settings.invert) filters.push('invert(100%)');
        if (filters.length > 0 && 'filter' in ctx) ctx.filter = filters.join(' ');
        if (settings.mirror) {
          ctx.translate(rx + rw, ry);
          ctx.scale(-1, 1);
          ctx.drawImage(img, 0, 0, rw, rh);
        } else {
          ctx.drawImage(img, rx, ry, rw, rh);
        }
        ctx.restore();

        if (settings.cropMarks) {
          ctx.strokeStyle = '#111827';
          ctx.lineWidth = Math.max(1, scale * 0.25);
          const mLen = 4 * scale;
          const gap = 1 * scale;
          ctx.beginPath();
          [
            [rx, ry, -1, -1],
            [rx + rw, ry, 1, -1],
            [rx, ry + rh, -1, 1],
            [rx + rw, ry + rh, 1, 1],
          ].forEach(([cx, cy, dx, dy]) => {
            ctx.moveTo(cx + dx * gap, cy);
            ctx.lineTo(cx + dx * (gap + mLen), cy);
            ctx.moveTo(cx, cy + dy * gap);
            ctx.lineTo(cx, cy + dy * (gap + mLen));
          });
          ctx.stroke();
        }
      };

      if (perSheet > 1) {
        const m = 6;
        const g = 3;
        const cellW = (sheetWMm - m * 2 - g * (impGrid.cols - 1)) / impGrid.cols;
        const cellH = (sheetHMm - m * 2 - g * (impGrid.rows - 1)) / impGrid.rows;
        for (let i = 0; i < perSheet; i++) {
          const img = loadedImgs[s + i];
          if (!img) break;
          const r = Math.floor(i / impGrid.cols);
          const col = i % impGrid.cols;
          drawOne(img, m + col * (cellW + g), m + r * (cellH + g), cellW, cellH);
        }
      } else {
        drawOne(
          loadedImgs[s],
          computedArtRect.x,
          computedArtRect.y,
          computedArtRect.w,
          computedArtRect.h
        );
      }

      if (settings.registrationMarks) {
        ctx.strokeStyle = '#111827';
        ctx.lineWidth = Math.max(1, scale * 0.22);
        const rad = 2.2 * scale;
        const arm = 4.2 * scale;
        [
          [pxW / 2, 5 * scale],
          [pxW / 2, pxH - 5 * scale],
          [5 * scale, pxH / 2],
          [pxW - 5 * scale, pxH / 2],
        ].forEach(([px, py]) => {
          ctx.beginPath();
          ctx.arc(px, py, rad, 0, Math.PI * 2);
          ctx.stroke();
          ctx.beginPath();
          ctx.moveTo(px - arm, py);
          ctx.lineTo(px + arm, py);
          ctx.moveTo(px, py - arm);
          ctx.lineTo(px, py + arm);
          ctx.stroke();
        });
      }

      if (settings.colorCalibrationBar) {
        const swatches = ['#00aeef', '#ec008c', '#fff200', '#111827', '#ef4444', '#22c55e', '#2563eb'];
        const sw = 6 * scale;
        const sh = 3.5 * scale;
        const sx = (pxW - swatches.length * sw) / 2;
        swatches.forEach((col, i) => {
          ctx.fillStyle = col;
          ctx.fillRect(sx + i * sw, 2.5 * scale, sw, sh);
        });
      }

      if (settings.densitometerScales && settings.densities.length > 0) {
        const sorted = [...settings.densities].sort((a, b) => a - b);
        const sw = 6 * scale;
        const sh = 3.5 * scale;
        const sx = (pxW - sorted.length * sw) / 2;
        const y = pxH - 6 * scale;
        sorted.forEach((pct, i) => {
          const v = Math.round(255 * (1 - pct / 100));
          ctx.fillStyle = `rgb(${v},${v},${v})`;
          ctx.fillRect(sx + i * sw, y, sw, sh);
        });
      }

      if (settings.printFileInfo) {
        ctx.fillStyle = '#111827';
        ctx.font = `${Math.max(10, Math.round(2.5 * scale))}px Segoe UI, sans-serif`;
        ctx.fillText(
          `${settings.fileInfoText || documentName}  ${new Date().toLocaleDateString()}`,
          6 * scale,
          pxH - 3.5 * scale
        );
      }

      if (settings.printPageNumbers) {
        ctx.fillStyle = '#111827';
        ctx.font = `bold ${Math.max(10, Math.round(2.7 * scale))}px Segoe UI, sans-serif`;
        ctx.fillText(`Page ${Math.floor(s / perSheet) + 1}`, pxW - 22 * scale, 6 * scale);
      }

      baseSheetUrls.push(c.toDataURL('image/png'));
    }

    // Expand for copies / collate
    const finalUrls: string[] = [];
    const copyCount = Math.max(1, Math.min(99, settings.copies));
    if (settings.collate) {
      for (let cp = 0; cp < copyCount; cp++) finalUrls.push(...baseSheetUrls);
    } else {
      baseSheetUrls.forEach((u) => {
        for (let cp = 0; cp < copyCount; cp++) finalUrls.push(u);
      });
    }
    return finalUrls;
  };

  const handlePrintNow = async () => {
    if (isPrinting) return;
    setIsPrinting(true);
    try {
      const sheets = await renderFinalSheets();
      if (settings.printToFile || settings.printerName === 'Save as PDF') {
        const swPt = (sheetWMm / 25.4) * 72;
        const shPt = (sheetHMm / 25.4) * 72;
        const orientation = swPt > shPt ? 'landscape' : 'portrait';
        const pdf = new jsPDF({ orientation, unit: 'pt', format: [swPt, shPt] });
        sheets.forEach((url, idx) => {
          if (idx > 0) pdf.addPage([swPt, shPt], orientation);
          pdf.addImage(url, 'PNG', 0, 0, swPt, shPt);
        });
        const base = (documentName || 'design').replace(/\.[^/.]+$/, '');
        pdf.save(`${base}-print.pdf`);
        onToast?.(`Saved print file: ${base}-print.pdf`);
        setAppliedSnapshot(JSON.stringify(settings));
        return;
      }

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
      if (savedTitleRef.current === null) savedTitleRef.current = document.title;
      document.title = '\u200B';
      setPrintSheetsDataUrls(sheets);
      setAppliedSnapshot(JSON.stringify(settings));

      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          window.print();
        });
      });
    } finally {
      setIsPrinting(false);
    }
  };

  const handleApplyStyle = (styleName: string) => {
    setSelectedStyleName(styleName);
    if (customStyles[styleName]) {
      setSettings({ ...customStyles[styleName], fileInfoText: documentName || 'Untitled-1' });
      return;
    }
    const patch = BUILTIN_STYLES[styleName];
    if (patch) {
      setSettings((prev) => ({ ...prev, ...patch }));
    }
  };

  const handleSaveCustomStyle = () => {
    const clean = newStyleName.trim();
    if (!clean) return;
    const nextStyles = { ...customStyles, [clean]: { ...settings } };
    setCustomStyles(nextStyles);
    setSelectedStyleName(clean);
    setShowSaveStyleBox(false);
    setNewStyleName('');
    try {
      localStorage.setItem(STYLES_STORAGE_KEY, JSON.stringify(nextStyles));
    } catch {
      // ignore quota error
    }
    onToast?.(`Saved print style "${clean}"`);
  };

  const toggleIgnoreIssue = (issueId: string, ignore: boolean) => {
    const next = ignore
      ? Array.from(new Set([...ignoredIssueIds, issueId]))
      : ignoredIssueIds.filter((id) => id !== issueId);
    setIgnoredIssueIds(next);
    try {
      localStorage.setItem(IGNORED_ISSUES_KEY, JSON.stringify(next));
    } catch {
      // ignore quota error
    }
  };

  const sheetWidthCss = `${sheetWMm.toFixed(2)}mm`;
  const sheetHeightCss = `${sheetHMm.toFixed(2)}mm`;

  // Classic desktop dialog palette (light matches screenshots; dark harmonizes with dark mode)
  const shellBg = isDark
    ? 'bg-[#2f3238] border-[#525660] text-zinc-100'
    : 'bg-[#f0f0f0] border-[#a0a0a0] text-[#111111]';
  const paneBg = isDark ? 'bg-[#363a42] border-[#525660]' : 'bg-white border-[#c8c8c8]';
  const previewBg = isDark ? 'bg-[#23262c]' : 'bg-[#e6e6e6]';
  const fieldsetBorder = isDark ? 'border-[#5a5f6b]' : 'border-[#d4d4d4]';
  const inputCls = isDark
    ? 'bg-[#262930] border-[#595f6b] text-zinc-100 disabled:opacity-45'
    : 'bg-white border-[#bcbcbc] text-[#111111] disabled:bg-[#f5f5f5] disabled:text-[#8c8c8c]';
  const btnCls = isDark
    ? 'bg-[#3e424c] hover:bg-[#494e5a] border-[#616775] text-zinc-100 disabled:opacity-40'
    : 'bg-[#e1e1e1] hover:bg-[#d5e4f3] border-[#adadad] text-[#111111] disabled:bg-[#efefef] disabled:text-[#9a9a9a] disabled:border-[#d5d5d5]';

  const tabClass = (id: PrintTabId) => {
    const active = activeTab === id;
    return `px-3 h-[24px] text-[11.5px] border border-b-0 rounded-t-[1px] transition cursor-pointer whitespace-nowrap ${
      active
        ? isDark
          ? 'bg-[#363a42] border-[#525660] text-white font-medium relative z-10 -mb-[1px] h-[25px]'
          : 'bg-white border-[#c8c8c8] text-[#000000] font-normal relative z-10 -mb-[1px] h-[25px]'
        : isDark
        ? 'bg-[#2a2d33] border-[#484c56] text-zinc-300 hover:bg-[#343840]'
        : 'bg-[#f0f0f0] border-[#d0d0d0] text-[#222222] hover:bg-[#e5f1fb]'
    }`;
  };

  const issueLabel =
    activeIssues.length === 1 ? '1 Issue' : `${activeIssues.length} Issues`;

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
                  style={{ width: '100%', height: '100%', objectFit: 'contain', display: 'block' }}
                />
              </div>
            ))}
          </div>,
          document.body
        )
      : null;

  const styleNames = [...Object.keys(BUILTIN_STYLES), ...Object.keys(customStyles)];
  const totalPages = Math.max(1, pageImages.length);

  return (
    <>
      <style>{`
        @page {
          size: ${sheetWidthCss} ${sheetHeightCss};
          margin: 0 !important;
        }
      `}</style>

      <div className="fixed inset-0 bg-black/30 flex items-center justify-center z-[76] select-none p-3 print:hidden" style={{ fontFamily: 'Segoe UI, Tahoma, sans-serif' }}>
        <div className={`w-[860px] max-w-[97vw] border shadow-2xl flex flex-col ${shellBg}`}>
          {/* Title Bar */}
          <div
            className={`h-[30px] px-3 flex items-center justify-between text-[12px] ${
              isDark ? 'bg-[#26282e] border-b border-[#434752]' : 'bg-white'
            }`}
          >
            <span className="font-normal">Print</span>
            <button
              type="button"
              onClick={onClose}
              title="Close"
              className={`w-7 h-7 flex items-center justify-center cursor-pointer transition ${
                isDark ? 'hover:bg-red-600 hover:text-white text-zinc-200' : 'hover:bg-[#e81123] hover:text-white text-black'
              }`}
            >
              <X className="w-4 h-4 stroke-[1.6]" />
            </button>
          </div>

          {/* Main Body: Left Tabs + Right Live Sheet Preview */}
          <div className="flex flex-col md:flex-row gap-3 px-3 pt-2.5 pb-2 min-h-[415px]">
            {/* Left Tabbed Area */}
            <div className="flex-1 min-w-0 flex flex-col">
              {/* Tab Strip */}
              <div className="flex items-end gap-[2px] pl-[1px]">
                <button type="button" onClick={() => setActiveTab('general')} className={tabClass('general')}>
                  General
                </button>
                <button type="button" onClick={() => setActiveTab('color')} className={tabClass('color')}>
                  Color
                </button>
                <button type="button" onClick={() => setActiveTab('composite')} className={tabClass('composite')}>
                  Composite
                </button>
                <button type="button" onClick={() => setActiveTab('layout')} className={tabClass('layout')}>
                  Layout
                </button>
                <button type="button" onClick={() => setActiveTab('prepress')} className={tabClass('prepress')}>
                  Prepress
                </button>
                <button type="button" onClick={() => setActiveTab('issues')} className={tabClass('issues')}>
                  {issueLabel}
                </button>
              </div>

              {/* Active Tab Panel Content */}
              <div className={`flex-1 border p-3 text-[11.5px] ${paneBg}`}>
                {/* ======================== GENERAL TAB ======================== */}
                {activeTab === 'general' && (
                  <div className="space-y-2.5">
                    <fieldset className={`border px-3 pt-1.5 pb-2.5 space-y-1.5 ${fieldsetBorder}`}>
                      <legend className="px-1 text-[11px]">Destination</legend>
                      <div className="grid grid-cols-[78px_1fr_auto] items-center gap-2">
                        <span>Printer:</span>
                        <select
                          value={settings.printerName}
                          onChange={(e) => update('printerName', e.target.value)}
                          className={`h-[22px] px-1.5 border text-[11.5px] outline-none ${inputCls}`}
                        >
                          {PRINTER_LIST.map((p) => (
                            <option key={p.name} value={p.name}>
                              {p.name}
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          onClick={openPrinterProperties}
                          title="Printer Properties"
                          aria-label="Printer Properties"
                          className={`w-6 h-6 flex items-center justify-center rounded-xs cursor-pointer ${
                            isDark ? 'hover:bg-zinc-600' : 'hover:bg-zinc-200'
                          }`}
                        >
                          <Settings className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      <div className="grid grid-cols-[78px_1fr_auto] items-center gap-2">
                        <span>Orientation:</span>
                        <select
                          value={settings.orientation}
                          onChange={(e) => update('orientation', e.target.value as OrientationChoice)}
                          className={`h-[22px] px-1.5 border text-[11.5px] outline-none ${inputCls}`}
                        >
                          <option value="default">
                            Use printer default ({selectedPrinter.defaultOrientation})
                          </option>
                          <option value="portrait">Portrait</option>
                          <option value="landscape">Landscape</option>
                        </select>
                        <label className={`flex items-center gap-1.5 text-[11px] pr-1 ${!selectedPrinter.isPostScript ? 'opacity-45' : ''}`}>
                          <input
                            type="checkbox"
                            disabled={!selectedPrinter.isPostScript}
                            checked={settings.usePpd}
                            onChange={(e) => update('usePpd', e.target.checked)}
                          />
                          <span>Use PPD</span>
                        </label>
                      </div>

                      <div className="grid grid-cols-[78px_1fr_170px] items-center gap-2 pt-0.5 text-[11px]">
                        <span>Status:</span>
                        <span>{selectedPrinter.status}</span>
                        <div />
                      </div>

                      <div className="grid grid-cols-[78px_1fr_170px] items-center gap-2 text-[11px]">
                        <span>Location:</span>
                        <span>{selectedPrinter.location}</span>
                        <label className="flex items-center gap-1.5 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={settings.printToFile}
                            onChange={(e) => update('printToFile', e.target.checked)}
                          />
                          <span>Print to file</span>
                        </label>
                      </div>

                      <div className="grid grid-cols-[78px_1fr_170px] items-center gap-2 text-[11px]">
                        <span>Comment:</span>
                        <span className="truncate opacity-80">{selectedPrinter.comment}</span>
                        <select
                          disabled={!settings.printToFile}
                          value={settings.printToFileMode}
                          onChange={(e) => update('printToFileMode', e.target.value as PrintToFileMode)}
                          className={`h-[21px] px-1.5 border text-[11px] outline-none ${inputCls}`}
                        >
                          <option value="single">Single File</option>
                          <option value="separate">Separate Files</option>
                          <option value="pdf">PDF Document</option>
                        </select>
                      </div>
                    </fieldset>

                    <div className="grid grid-cols-[1fr_1.15fr] gap-2.5">
                      {/* Print range */}
                      <fieldset className={`border px-3 pt-1.5 pb-2.5 space-y-1.5 ${fieldsetBorder}`}>
                        <legend className="px-1 text-[11px]">Print range</legend>
                        <div className="grid grid-cols-2 gap-y-1.5 text-[11px]">
                          <label className="flex items-center gap-1.5 cursor-pointer">
                            <input
                              type="radio"
                              name="printRange"
                              checked={settings.rangeMode === 'document'}
                              onChange={() => update('rangeMode', 'document')}
                            />
                            <span>Current document</span>
                          </label>
                          <label className="flex items-center gap-1.5 cursor-pointer">
                            <input
                              type="radio"
                              name="printRange"
                              checked={settings.rangeMode === 'documents'}
                              onChange={() => update('rangeMode', 'documents')}
                            />
                            <span>Documents</span>
                          </label>
                          <label className="flex items-center gap-1.5 cursor-pointer">
                            <input
                              type="radio"
                              name="printRange"
                              checked={settings.rangeMode === 'current_page'}
                              onChange={() => update('rangeMode', 'current_page')}
                            />
                            <span>Current page</span>
                          </label>
                          <label
                            className={`flex items-center gap-1.5 ${
                              hasSelection ? 'cursor-pointer' : 'opacity-45 cursor-not-allowed'
                            }`}
                          >
                            <input
                              type="radio"
                              name="printRange"
                              disabled={!hasSelection}
                              checked={settings.rangeMode === 'selection'}
                              onChange={() => update('rangeMode', 'selection')}
                            />
                            <span>Selection</span>
                          </label>
                        </div>

                        <div className="grid grid-cols-[auto_1fr] items-center gap-2 pt-0.5 text-[11px]">
                          <label className="flex items-center gap-1.5 cursor-pointer">
                            <input
                              type="radio"
                              name="printRange"
                              checked={settings.rangeMode === 'pages'}
                              onChange={() => update('rangeMode', 'pages')}
                            />
                            <span>Pages:</span>
                          </label>
                          <input
                            type="text"
                            disabled={settings.rangeMode !== 'pages'}
                            value={settings.pagesText}
                            onChange={(e) => update('pagesText', e.target.value)}
                            placeholder="1, 3-5"
                            className={`h-[21px] px-1.5 border text-[11px] outline-none ${inputCls}`}
                          />
                        </div>

                        <div className="pl-[68px]">
                          <select
                            disabled={settings.rangeMode !== 'pages'}
                            value={settings.parity}
                            onChange={(e) => update('parity', e.target.value as ParityChoice)}
                            className={`w-full h-[21px] px-1.5 border text-[11px] outline-none ${inputCls}`}
                          >
                            <option value="both">Even &amp; Odd</option>
                            <option value="even">Even only</option>
                            <option value="odd">Odd only</option>
                          </select>
                        </div>
                      </fieldset>

                      {/* Copies */}
                      <fieldset className={`border px-3 pt-1.5 pb-2.5 flex flex-col justify-between ${fieldsetBorder}`}>
                        <legend className="px-1 text-[11px]">Copies</legend>
                        <div className="flex items-center justify-between gap-2 text-[11px]">
                          <span>Number of copies:</span>
                          <input
                            type="number"
                            min={1}
                            max={999}
                            value={settings.copies}
                            onChange={(e) =>
                              update('copies', Math.max(1, Math.min(999, parseInt(e.target.value, 10) || 1)))
                            }
                            className={`w-[72px] h-[22px] px-1.5 border text-[11px] outline-none ${inputCls}`}
                          />
                        </div>
                        <div className="flex items-center justify-between gap-3 pt-2">
                          {/* Classic Collate / Uncollate visual diagram */}
                          <svg width="96" height="38" viewBox="0 0 96 38" className="shrink-0">
                            {settings.collate ? (
                              <>
                                {[0, 36].map((ox) => (
                                  <g key={ox} transform={`translate(${ox},0)`}>
                                    <rect x="2" y="10" width="14" height="18" fill="#fff" stroke="#333" />
                                    <text x="9" y="23" fontSize="9" textAnchor="middle" fill="#111">1</text>
                                    <rect x="10" y="6" width="14" height="18" fill="#fff" stroke="#333" />
                                    <text x="17" y="19" fontSize="9" textAnchor="middle" fill="#111">2</text>
                                    <rect x="18" y="2" width="14" height="18" fill="#fff" stroke="#333" />
                                    <text x="25" y="15" fontSize="9" textAnchor="middle" fill="#111">3</text>
                                  </g>
                                ))}
                              </>
                            ) : (
                              <>
                                {[
                                  { ox: 2, num: '1' },
                                  { ox: 32, num: '2' },
                                  { ox: 62, num: '3' },
                                ].map(({ ox, num }) => (
                                  <g key={num} transform={`translate(${ox},0)`}>
                                    <rect x="0" y="12" width="14" height="18" fill="#fff" stroke="#333" />
                                    <text x="7" y="25" fontSize="9" textAnchor="middle" fill="#111">{num}</text>
                                    <rect x="11" y="9" width="14" height="18" fill="#fff" stroke="#333" />
                                    <text x="18" y="22" fontSize="9" textAnchor="middle" fill="#111">{num}</text>
                                  </g>
                                ))}
                              </>
                            )}
                          </svg>
                          <label
                            className={`flex items-center gap-1.5 text-[11px] pr-6 ${
                              settings.copies > 1 ? 'cursor-pointer' : 'opacity-45'
                            }`}
                          >
                            <input
                              type="checkbox"
                              disabled={settings.copies <= 1}
                              checked={settings.collate}
                              onChange={(e) => update('collate', e.target.checked)}
                            />
                            <span>Collate</span>
                          </label>
                        </div>
                      </fieldset>
                    </div>

                    {/* Print as bitmap */}
                    <div className="flex items-center justify-center gap-2 pt-1 text-[11px]">
                      <label className="flex items-center gap-1.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={settings.printAsBitmap}
                          onChange={(e) => update('printAsBitmap', e.target.checked)}
                        />
                        <span>Print as bitmap:</span>
                      </label>
                      <input
                        type="number"
                        min={72}
                        max={1200}
                        step={50}
                        disabled={!settings.printAsBitmap}
                        value={settings.bitmapDpi}
                        onChange={(e) =>
                          update('bitmapDpi', Math.max(72, Math.min(1200, parseInt(e.target.value, 10) || 300)))
                        }
                        className={`w-[68px] h-[22px] px-1.5 border text-[11px] outline-none ${inputCls}`}
                      />
                      <span>dpi</span>
                    </div>

                    {/* Print style bar */}
                    <div className="flex items-center gap-2 pt-4">
                      <span className="w-[74px] text-[11px]">Print style:</span>
                      <select
                        value={selectedStyleName}
                        onChange={(e) => handleApplyStyle(e.target.value)}
                        className={`flex-1 h-[22px] px-1.5 border text-[11.5px] outline-none ${inputCls}`}
                      >
                        {styleNames.map((name) => (
                          <option key={name} value={name}>
                            {name}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        onClick={() => {
                          setNewStyleName('');
                          setShowSaveStyleBox(true);
                        }}
                        className={`h-[22px] px-4 border text-[11.5px] cursor-pointer ${btnCls}`}
                      >
                        Save As...
                      </button>
                    </div>

                    {showSaveStyleBox && (
                      <div className={`flex items-center gap-2 p-2 border text-[11px] ${fieldsetBorder}`}>
                        <span>Style name:</span>
                        <input
                          autoFocus
                          value={newStyleName}
                          onChange={(e) => setNewStyleName(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') handleSaveCustomStyle();
                            if (e.key === 'Escape') setShowSaveStyleBox(false);
                          }}
                          placeholder="e.g. Flyers A4 Gloss"
                          className={`flex-1 h-[22px] px-1.5 border outline-none ${inputCls}`}
                        />
                        <button
                          type="button"
                          onClick={handleSaveCustomStyle}
                          className={`h-[22px] px-3 border cursor-pointer ${btnCls}`}
                        >
                          Save
                        </button>
                        <button
                          type="button"
                          onClick={() => setShowSaveStyleBox(false)}
                          className={`h-[22px] px-2 border cursor-pointer ${btnCls}`}
                        >
                          Cancel
                        </button>
                      </div>
                    )}
                  </div>
                )}

                {/* ======================== COLOR TAB ======================== */}
                {activeTab === 'color' && (
                  <div className="space-y-2 text-[11.5px]">
                    <div className="grid grid-cols-[138px_1fr] gap-y-2 items-start pb-2 border-b border-current/15">
                      <span>Color:</span>
                      <div className="space-y-1">
                        <label className="flex items-center gap-1.5 cursor-pointer">
                          <input
                            type="radio"
                            name="colorMode"
                            checked={settings.colorMode === 'composite'}
                            onChange={() => update('colorMode', 'composite')}
                          />
                          <span>Composite</span>
                        </label>
                        <label className="flex items-center gap-1.5 cursor-pointer">
                          <input
                            type="radio"
                            name="colorMode"
                            checked={settings.colorMode === 'separations'}
                            onChange={() => update('colorMode', 'separations')}
                          />
                          <span>Separations</span>
                        </label>
                      </div>
                    </div>

                    <div className="grid grid-cols-[138px_1fr] gap-y-1.5 items-start pt-1">
                      <span>Settings:</span>
                      <div className="space-y-1">
                        <label className="flex items-center gap-1.5 cursor-pointer">
                          <input
                            type="radio"
                            name="colorSettings"
                            checked={settings.colorSettings === 'document'}
                            onChange={() => update('colorSettings', 'document')}
                          />
                          <span>Document color</span>
                        </label>
                        <label className="flex items-center gap-1.5 cursor-pointer">
                          <input
                            type="radio"
                            name="colorSettings"
                            checked={settings.colorSettings === 'proof'}
                            onChange={() => update('colorSettings', 'proof')}
                          />
                          <span>Color proof</span>
                        </label>
                      </div>
                    </div>

                    <div className="grid grid-cols-[138px_1fr] items-center gap-2 pt-1">
                      <span>Color conversions:</span>
                      <select
                        value={settings.colorConversions}
                        onChange={(e) => update('colorConversions', e.target.value)}
                        className={`h-[22px] px-1.5 border text-[11.5px] outline-none ${inputCls}`}
                      >
                        <option value="NuraDRAW">NuraDRAW</option>
                        <option value="Printer Driver">Printer Driver</option>
                        <option value="System CMS">System Color Management</option>
                      </select>
                    </div>

                    <div className="grid grid-cols-[138px_auto] items-center gap-2 justify-start">
                      <span>Output colors:</span>
                      <select
                        value={settings.outputColors}
                        onChange={(e) => update('outputColors', e.target.value as OutputColorChoice)}
                        className={`h-[22px] px-1.5 border text-[11.5px] outline-none ${inputCls}`}
                      >
                        <option value="native">Native</option>
                        <option value="grayscale">Grayscale</option>
                        <option value="rgb">RGB</option>
                        <option value="cmyk">CMYK</option>
                      </select>
                    </div>

                    <div className="pl-[146px]">
                      <label className={`flex items-center gap-1.5 text-[11px] ${settings.outputColors !== 'grayscale' ? 'opacity-45' : 'cursor-pointer'}`}>
                        <input
                          type="checkbox"
                          disabled={settings.outputColors !== 'grayscale'}
                          checked={settings.convertSpotToGray}
                          onChange={(e) => update('convertSpotToGray', e.target.checked)}
                        />
                        <span>Convert spot colors to Grayscale</span>
                      </label>
                    </div>

                    <div className="grid grid-cols-[138px_1fr] items-center gap-2 pt-0.5">
                      <span>Color profile:</span>
                      <select
                        value={settings.colorProfile}
                        onChange={(e) => update('colorProfile', e.target.value)}
                        className={`h-[22px] px-1.5 border text-[11.5px] outline-none ${inputCls}`}
                      >
                        <option value="(Document) Dot Gain 20%">(Document) Dot Gain 20%</option>
                        <option value="sRGB IEC61966-2.1">sRGB IEC61966-2.1</option>
                        <option value="U.S. Web Coated (SWOP) v2">U.S. Web Coated (SWOP) v2</option>
                        <option value="Coated FOGRA39">Coated FOGRA39</option>
                        <option value="Adobe RGB (1998)">Adobe RGB (1998)</option>
                      </select>
                    </div>

                    <div className="pl-[146px] space-y-1 text-[11px]">
                      <label className={`flex items-center gap-1.5 ${settings.outputColors !== 'grayscale' ? 'opacity-45' : 'cursor-pointer'}`}>
                        <input
                          type="checkbox"
                          disabled={settings.outputColors !== 'grayscale'}
                          checked={settings.preserveGrayNumbers}
                          onChange={(e) => update('preserveGrayNumbers', e.target.checked)}
                        />
                        <span>Preserve Grayscale numbers</span>
                      </label>
                      <label className="flex items-center gap-1.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={settings.preservePureBlack}
                          onChange={(e) => update('preservePureBlack', e.target.checked)}
                        />
                        <span>Preserve pure black</span>
                      </label>
                    </div>

                    <div className="grid grid-cols-[138px_1fr] items-center gap-2 pt-0.5">
                      <span>Rendering intent:</span>
                      <select
                        value={settings.renderingIntent}
                        onChange={(e) => update('renderingIntent', e.target.value)}
                        className={`h-[22px] px-1.5 border text-[11.5px] outline-none ${inputCls}`}
                      >
                        <option value="Relative colorimetric">Relative colorimetric</option>
                        <option value="Perceptual">Perceptual</option>
                        <option value="Saturation">Saturation</option>
                        <option value="Absolute colorimetric">Absolute colorimetric</option>
                      </select>
                    </div>

                    <div className="flex items-start gap-2.5 pt-3 text-[11px] leading-snug">
                      <span className="w-5 h-5 rounded-full bg-[#0078d7] text-white flex items-center justify-center shrink-0 mt-0.5">
                        <Info className="w-3.5 h-3.5" />
                      </span>
                      <p className="opacity-90">
                        The color settings and preview available in this dialog box are set for the
                        printer device that you selected on the General tab.
                      </p>
                    </div>
                  </div>
                )}

                {/* ======================== COMPOSITE TAB ======================== */}
                {activeTab === 'composite' && (
                  <div className="space-y-3 text-[11.5px]">
                    <div className="grid grid-cols-[1fr_1.1fr] gap-4">
                      <div className="space-y-1">
                        <div className="text-[11px]">Document overprints:</div>
                        <select
                          value={settings.overprints}
                          onChange={(e) => update('overprints', e.target.value as PrintSettings['overprints'])}
                          className={`w-[120px] h-[22px] px-1.5 border outline-none ${inputCls}`}
                        >
                          <option value="Ignore">Ignore</option>
                          <option value="Simulate">Simulate</option>
                          <option value="Preserve">Preserve</option>
                        </select>
                      </div>
                      <div className="space-y-1">
                        <div className="text-[11px]">Screen frequency:</div>
                        <div className="flex items-center gap-1.5">
                          <select
                            value={settings.screenFreq}
                            onChange={(e) => update('screenFreq', e.target.value)}
                            className={`w-[120px] h-[22px] px-1.5 border outline-none ${inputCls}`}
                          >
                            <option value="Default">Default</option>
                            <option value="60">60</option>
                            <option value="85">85</option>
                            <option value="100">100</option>
                            <option value="133">133</option>
                            <option value="150">150</option>
                            <option value="175">175</option>
                          </select>
                          <span className="text-[11px]">lpi</span>
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-[1.08fr_1fr] gap-3">
                      <fieldset className={`border px-2.5 pt-1.5 pb-2.5 space-y-2 ${fieldsetBorder}`}>
                        <legend className="px-1 text-[11px]">Trapping</legend>
                        <div className="text-[11px] opacity-65">Automatic trapping:</div>
                        <div className="flex items-center gap-2">
                          <select
                            value={settings.trappingMode}
                            onChange={(e) => update('trappingMode', e.target.value as PrintSettings['trappingMode'])}
                            className={`flex-1 h-[22px] px-1.5 border outline-none ${inputCls}`}
                          >
                            <option value="None">None</option>
                            <option value="Normal">Normal</option>
                            <option value="Always overprint">Always overprint</option>
                          </select>
                          <input
                            type="number"
                            step={0.1}
                            min={0}
                            max={10}
                            disabled={settings.trappingMode === 'None'}
                            value={settings.trappingWidthPt}
                            onChange={(e) => update('trappingWidthPt', parseFloat(e.target.value) || 0.5)}
                            className={`w-[66px] h-[22px] px-1.5 border outline-none ${inputCls}`}
                          />
                        </div>
                        <div className="flex items-center justify-end gap-2">
                          <span className="text-[11px] opacity-65">Text above:</span>
                          <input
                            type="number"
                            step={1}
                            min={4}
                            max={144}
                            disabled={settings.trappingMode === 'None'}
                            value={settings.textAbovePt}
                            onChange={(e) => update('textAbovePt', parseFloat(e.target.value) || 18)}
                            className={`w-[66px] h-[22px] px-1.5 border outline-none ${inputCls}`}
                          />
                        </div>
                      </fieldset>

                      <fieldset className={`border px-2.5 pt-1.5 pb-2.5 space-y-1.5 ${fieldsetBorder}`}>
                        <legend className="px-1 text-[11px]">Options</legend>
                        <label className="flex items-center gap-1.5 cursor-pointer text-[11px]">
                          <input
                            type="checkbox"
                            checked={settings.printTextInBlack}
                            onChange={(e) => update('printTextInBlack', e.target.checked)}
                          />
                          <span>Print text in black</span>
                        </label>
                        <label className="flex items-center gap-1.5 cursor-pointer text-[11px]">
                          <input
                            type="checkbox"
                            checked={settings.alwaysOverprintBlack}
                            onChange={(e) => update('alwaysOverprintBlack', e.target.checked)}
                          />
                          <span>Always overprint black</span>
                        </label>
                      </fieldset>
                    </div>

                    {/* Inks Include Table */}
                    <div className={`border h-[148px] overflow-auto ${fieldsetBorder}`}>
                      <table className="w-full text-[11px] border-collapse">
                        <thead className={isDark ? 'bg-[#2a2d34]' : 'bg-[#ededed]'}>
                          <tr>
                            <th className={`border-b border-r px-2 py-1 text-center font-normal w-[92px] ${fieldsetBorder}`}>
                              Include
                            </th>
                            <th className={`border-b px-2 py-1 text-center font-normal ${fieldsetBorder}`}>
                              Color
                            </th>
                          </tr>
                        </thead>
                        <tbody>
                          {(
                            settings.outputColors === 'grayscale'
                              ? ([{ name: 'Black', hex: '#262626' }] as const)
                              : ([
                                  { name: 'Cyan', hex: '#00aeef' },
                                  { name: 'Magenta', hex: '#ec008c' },
                                  { name: 'Yellow', hex: '#fff200' },
                                  { name: 'Black', hex: '#262626' },
                                ] as const)
                          ).map((ink) => (
                            <tr key={ink.name} className={isDark ? 'hover:bg-[#3f444e]' : 'hover:bg-[#f2f6fb]'}>
                              <td className="px-2 py-1">
                                <div className="flex items-center gap-2">
                                  <input
                                    type="checkbox"
                                    checked={settings.includedInks[ink.name]}
                                    onChange={(e) =>
                                      update('includedInks', {
                                        ...settings.includedInks,
                                        [ink.name]: e.target.checked,
                                      })
                                    }
                                  />
                                  <span
                                    className="inline-block w-14 h-3 border border-black/25"
                                    style={{ backgroundColor: ink.hex }}
                                  />
                                </div>
                              </td>
                              <td className="px-2 py-1">{ink.name}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}

                {/* ======================== LAYOUT TAB ======================== */}
                {activeTab === 'layout' && (
                  <div className="space-y-3 text-[11px]">
                    <fieldset className={`border px-3 pt-1.5 pb-2.5 space-y-2 ${fieldsetBorder}`}>
                      <legend className="px-1">Image position and size</legend>
                      <div className="flex items-start justify-between gap-3">
                        <div className="space-y-1.5 flex-1">
                          <label className="flex items-center gap-1.5 cursor-pointer">
                            <input
                              type="radio"
                              name="posMode"
                              checked={settings.posMode === 'as_in_doc'}
                              onChange={() => update('posMode', 'as_in_doc')}
                            />
                            <span>As in document</span>
                          </label>
                          <div>
                            <label className="flex items-center gap-1.5 cursor-pointer">
                              <input
                                type="radio"
                                name="posMode"
                                checked={settings.posMode === 'fit'}
                                onChange={() => update('posMode', 'fit')}
                              />
                              <span>Fit to page</span>
                            </label>
                            <label className={`flex items-center gap-1.5 pl-5 pt-0.5 ${settings.posMode !== 'fit' ? 'opacity-45' : 'cursor-pointer'}`}>
                              <input
                                type="checkbox"
                                disabled={settings.posMode !== 'fit'}
                                checked={settings.fitIncludeMarks}
                                onChange={(e) => update('fitIncludeMarks', e.target.checked)}
                              />
                              <span>Include printers&apos; marks</span>
                            </label>
                          </div>
                          <div className="flex items-center gap-2 flex-wrap">
                            <label className="flex items-center gap-1.5 cursor-pointer">
                              <input
                                type="radio"
                                name="posMode"
                                checked={settings.posMode === 'reposition'}
                                onChange={() => update('posMode', 'reposition')}
                              />
                              <span>Reposition artwork to</span>
                            </label>
                            <select
                              disabled={settings.posMode !== 'reposition'}
                              value={settings.repositionAnchor}
                              onChange={(e) => update('repositionAnchor', e.target.value as RepositionAnchor)}
                              className={`h-[21px] px-1.5 border outline-none ${inputCls}`}
                            >
                              <option value="center">Center of page</option>
                              <option value="top_left">Top left</option>
                              <option value="top_center">Top center</option>
                              <option value="top_right">Top right</option>
                              <option value="center_left">Center left</option>
                              <option value="center_right">Center right</option>
                              <option value="bottom_left">Bottom left</option>
                              <option value="bottom_center">Bottom center</option>
                              <option value="bottom_right">Bottom right</option>
                            </select>
                          </div>
                        </div>

                        {/* Miniature folded-corner page lock diagram */}
                        <svg width="46" height="58" viewBox="0 0 46 58" className="shrink-0 mr-2 mt-1">
                          <polygon points="2,2 34,2 44,12 44,56 2,56" fill="#fff" stroke="#333" strokeWidth="1" />
                          <polyline points="34,2 34,12 44,12" fill="#e5e7eb" stroke="#333" strokeWidth="1" />
                          <rect x="6" y="14" width="34" height="36" fill="none" stroke="#666" strokeDasharray="2,1.5" />
                          <circle cx="23" cy="31" r="11" fill="#d1d5db" />
                          <rect x="13" y="21" width="18" height="17" fill="#fff" stroke="#333" />
                        </svg>
                      </div>

                      <div className="flex items-center gap-2 pt-1">
                        <span>Settings for:</span>
                        <select
                          value={previewPageIdx}
                          onChange={(e) => setPreviewPageIdx(parseInt(e.target.value, 10) || 0)}
                          className={`h-[21px] px-1.5 border outline-none ${inputCls}`}
                        >
                          {Array.from({ length: totalPages }, (_, i) => (
                            <option key={i} value={i}>
                              Page {i + 1}
                            </option>
                          ))}
                        </select>
                      </div>

                      {/* Position / Size / Scale / Tiles Grid */}
                      <div className="grid grid-cols-[1fr_1fr_0.9fr_0.8fr_auto] gap-x-2 gap-y-1 items-end pt-1">
                        <div className="space-y-1">
                          <div className="text-center opacity-70">Position:</div>
                          <label className="flex items-center gap-1">
                            <span>x:</span>
                            <input
                              type="number"
                              step={1}
                              disabled={settings.posMode === 'fit'}
                              value={Number(computedArtRect.x.toFixed(1))}
                              onChange={(e) => {
                                const val = parseFloat(e.target.value) || 0;
                                update('posXMm', val - (sheetWMm - computedArtRect.w) / 2);
                              }}
                              className={`w-full h-[21px] px-1 border outline-none ${inputCls}`}
                            />
                          </label>
                          <label className="flex items-center gap-1">
                            <span>y:</span>
                            <input
                              type="number"
                              step={1}
                              disabled={settings.posMode === 'fit'}
                              value={Number(computedArtRect.y.toFixed(1))}
                              onChange={(e) => {
                                const val = parseFloat(e.target.value) || 0;
                                update('posYMm', val - (sheetHMm - computedArtRect.h) / 2);
                              }}
                              className={`w-full h-[21px] px-1 border outline-none ${inputCls}`}
                            />
                          </label>
                        </div>

                        <div className="space-y-1">
                          <div className="text-center opacity-70">Size:</div>
                          <input
                            type="number"
                            step={1}
                            disabled={settings.posMode === 'as_in_doc'}
                            value={Number(computedArtRect.w.toFixed(1))}
                            onChange={(e) => {
                              const w = Math.max(5, parseFloat(e.target.value) || baseDocWMm);
                              const pct = Math.max(10, Math.min(400, (w / baseDocWMm) * 100));
                              setSettings((prev) => ({
                                ...prev,
                                scaleX: Math.round(pct),
                                scaleY: prev.lockAspect ? Math.round(pct) : prev.scaleY,
                              }));
                            }}
                            className={`w-full h-[21px] px-1 border outline-none ${inputCls}`}
                          />
                          <input
                            type="number"
                            step={1}
                            disabled={settings.posMode === 'as_in_doc'}
                            value={Number(computedArtRect.h.toFixed(1))}
                            onChange={(e) => {
                              const h = Math.max(5, parseFloat(e.target.value) || baseDocHMm);
                              const pct = Math.max(10, Math.min(400, (h / baseDocHMm) * 100));
                              setSettings((prev) => ({
                                ...prev,
                                scaleY: Math.round(pct),
                                scaleX: prev.lockAspect ? Math.round(pct) : prev.scaleX,
                              }));
                            }}
                            className={`w-full h-[21px] px-1 border outline-none ${inputCls}`}
                          />
                        </div>

                        <div className="space-y-1">
                          <div className="text-center opacity-70">Scale factor:</div>
                          <div className="flex items-center gap-0.5">
                            <input
                              type="number"
                              min={10}
                              max={400}
                              disabled={settings.posMode === 'as_in_doc'}
                              value={settings.scaleX}
                              onChange={(e) => {
                                const v = Math.max(10, Math.min(400, parseInt(e.target.value, 10) || 100));
                                setSettings((prev) => ({
                                  ...prev,
                                  scaleX: v,
                                  scaleY: prev.lockAspect ? v : prev.scaleY,
                                }));
                              }}
                              className={`w-full h-[21px] px-1 border outline-none ${inputCls}`}
                            />
                            <span className="opacity-70">%</span>
                          </div>
                          <div className="flex items-center gap-0.5">
                            <input
                              type="number"
                              min={10}
                              max={400}
                              disabled={settings.posMode === 'as_in_doc'}
                              value={settings.scaleY}
                              onChange={(e) => {
                                const v = Math.max(10, Math.min(400, parseInt(e.target.value, 10) || 100));
                                setSettings((prev) => ({
                                  ...prev,
                                  scaleY: v,
                                  scaleX: prev.lockAspect ? v : prev.scaleX,
                                }));
                              }}
                              className={`w-full h-[21px] px-1 border outline-none ${inputCls}`}
                            />
                            <span className="opacity-70">%</span>
                          </div>
                        </div>

                        <div className="space-y-1">
                          <div className="text-center opacity-70"># of tiles:</div>
                          <input
                            type="number"
                            min={1}
                            max={6}
                            disabled={!settings.tiledPages}
                            value={settings.tilesX}
                            onChange={(e) => update('tilesX', Math.max(1, Math.min(6, parseInt(e.target.value, 10) || 1)))}
                            className={`w-full h-[21px] px-1 border outline-none ${inputCls}`}
                          />
                          <input
                            type="number"
                            min={1}
                            max={6}
                            disabled={!settings.tiledPages}
                            value={settings.tilesY}
                            onChange={(e) => update('tilesY', Math.max(1, Math.min(6, parseInt(e.target.value, 10) || 1)))}
                            className={`w-full h-[21px] px-1 border outline-none ${inputCls}`}
                          />
                        </div>

                        <button
                          type="button"
                          onClick={() => update('lockAspect', !settings.lockAspect)}
                          title={settings.lockAspect ? 'Aspect ratio locked' : 'Aspect ratio unlocked'}
                          className={`mb-2.5 p-1 rounded-xs cursor-pointer ${
                            isDark ? 'hover:bg-zinc-600' : 'hover:bg-zinc-200'
                          }`}
                        >
                          {settings.lockAspect ? (
                            <Lock className="w-3.5 h-3.5" />
                          ) : (
                            <Unlock className="w-3.5 h-3.5 opacity-60" />
                          )}
                        </button>
                      </div>

                      {/* Tiled pages */}
                      <div className="flex items-center gap-6 pt-1">
                        <label className="flex items-center gap-1.5 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={settings.tiledPages}
                            onChange={(e) =>
                              setSettings((prev) => ({
                                ...prev,
                                tiledPages: e.target.checked,
                                tilesX: e.target.checked && prev.tilesX < 2 ? 2 : prev.tilesX,
                                tilesY: e.target.checked && prev.tilesY < 2 ? 2 : prev.tilesY,
                              }))
                            }
                          />
                          <span>Tiled pages</span>
                        </label>
                        <label className={`flex items-center gap-1.5 ${!settings.tiledPages ? 'opacity-45' : 'cursor-pointer'}`}>
                          <input
                            type="checkbox"
                            disabled={!settings.tiledPages}
                            checked={settings.includeTilingMarks}
                            onChange={(e) => update('includeTilingMarks', e.target.checked)}
                          />
                          <span>Include tiling marks</span>
                        </label>
                      </div>
                      <div className="flex items-center gap-2 pl-3">
                        <span className={!settings.tiledPages ? 'opacity-45' : ''}>Tile overlap:</span>
                        <input
                          type="number"
                          step={0.5}
                          min={0}
                          max={50}
                          disabled={!settings.tiledPages}
                          value={settings.tileOverlapMm}
                          onChange={(e) => update('tileOverlapMm', parseFloat(e.target.value) || 0)}
                          className={`w-[68px] h-[21px] px-1.5 border outline-none ${inputCls}`}
                        />
                        <input
                          type="number"
                          min={0}
                          max={50}
                          disabled={!settings.tiledPages}
                          value={settings.tileOverlapPct}
                          onChange={(e) => update('tileOverlapPct', parseInt(e.target.value, 10) || 0)}
                          className={`w-[58px] h-[21px] px-1.5 border outline-none ${inputCls}`}
                        />
                        <span className={!settings.tiledPages ? 'opacity-45' : ''}>% of page width</span>
                      </div>
                    </fieldset>

                    <div className="flex items-center gap-2 pl-2">
                      <label className="flex items-center gap-1.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={settings.bleedEnabled}
                          onChange={(e) => update('bleedEnabled', e.target.checked)}
                        />
                        <span>Bleed limit:</span>
                      </label>
                      <input
                        type="number"
                        step={0.5}
                        min={0}
                        max={25}
                        disabled={!settings.bleedEnabled}
                        value={settings.bleedLimitMm}
                        onChange={(e) => update('bleedLimitMm', parseFloat(e.target.value) || 0)}
                        className={`w-[68px] h-[22px] px-1.5 border outline-none ${inputCls}`}
                      />
                      <span className="opacity-70">mm</span>
                    </div>

                    <div className="flex items-center gap-2 pt-2">
                      <span className="whitespace-nowrap">Imposition layout:</span>
                      <select
                        value={settings.imposition}
                        onChange={(e) => update('imposition', e.target.value as ImpositionPreset)}
                        className={`flex-1 h-[22px] px-1.5 border outline-none ${inputCls}`}
                      >
                        <option value="full">As in document (Full Page)</option>
                        <option value="2up">2-Up Side by Side</option>
                        <option value="4up">4-Up Grid (2×2)</option>
                        <option value="8up">8-Up Cards (2×4)</option>
                        <option value="10up">10-Up Business Cards (2×5)</option>
                      </select>
                    </div>
                  </div>
                )}

                {/* ======================== PREPRESS TAB ======================== */}
                {activeTab === 'prepress' && (
                  <div className="grid grid-cols-2 gap-3 text-[11px]">
                    <div className="space-y-2.5">
                      <fieldset className={`border px-3 pt-1.5 pb-2.5 flex items-center justify-between ${fieldsetBorder}`}>
                        <legend className="px-1">Paper/film settings</legend>
                        <div className="space-y-1.5">
                          <label className="flex items-center gap-1.5 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={settings.invert}
                              onChange={(e) => update('invert', e.target.checked)}
                            />
                            <span>Invert</span>
                          </label>
                          <label className="flex items-center gap-1.5 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={settings.mirror}
                              onChange={(e) => update('mirror', e.target.checked)}
                            />
                            <span>Mirror</span>
                          </label>
                        </div>
                        {/* Miniature E indicator that reacts live to Invert & Mirror */}
                        <svg width="26" height="32" viewBox="0 0 26 32" className="mr-2">
                          <polygon
                            points="2,2 18,2 24,8 24,30 2,30"
                            fill={settings.invert ? '#111827' : '#ffffff'}
                            stroke="#333"
                            strokeWidth="1.2"
                          />
                          <polyline points="18,2 18,8 24,8" fill={settings.invert ? '#374151' : '#e5e7eb'} stroke="#333" strokeWidth="1" />
                          <g transform={settings.mirror ? 'translate(26,0) scale(-1,1)' : ''}>
                            <text
                              x="13"
                              y="23"
                              fontSize="16"
                              fontWeight="bold"
                              textAnchor="middle"
                              fill={settings.invert ? '#ffffff' : '#111827'}
                            >
                              E
                            </text>
                          </g>
                        </svg>
                      </fieldset>

                      <fieldset className={`border px-3 pt-1.5 pb-2.5 space-y-1.5 ${fieldsetBorder}`}>
                        <legend className="px-1">File information</legend>
                        <label className="flex items-center gap-1.5 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={settings.printFileInfo}
                            onChange={(e) => update('printFileInfo', e.target.checked)}
                          />
                          <span>Print file information</span>
                        </label>
                        <input
                          type="text"
                          value={settings.fileInfoText}
                          onChange={(e) => update('fileInfoText', e.target.value)}
                          className={`w-full h-[22px] px-1.5 border outline-none ${inputCls}`}
                        />
                        <label className="flex items-center gap-1.5 cursor-pointer pt-0.5">
                          <input
                            type="checkbox"
                            checked={settings.printPageNumbers}
                            onChange={(e) => update('printPageNumbers', e.target.checked)}
                          />
                          <span>Print page numbers</span>
                        </label>
                        <label className={`flex items-center gap-1.5 pl-4 ${!settings.printPageNumbers ? 'opacity-45' : 'cursor-pointer'}`}>
                          <input
                            type="checkbox"
                            disabled={!settings.printPageNumbers}
                            checked={settings.pageNumWithinPage}
                            onChange={(e) => update('pageNumWithinPage', e.target.checked)}
                          />
                          <span>Position within page</span>
                        </label>
                      </fieldset>

                      <fieldset className={`border px-3 pt-1.5 pb-2.5 space-y-1.5 ${fieldsetBorder}`}>
                        <legend className="px-1">Finishing</legend>
                        <label className="flex items-center gap-1.5 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={settings.cropMarks}
                            onChange={(e) => update('cropMarks', e.target.checked)}
                          />
                          <span>Crop/fold marks</span>
                        </label>
                        <label className={`flex items-center gap-1.5 pl-4 ${!settings.cropMarks ? 'opacity-45' : 'cursor-pointer'}`}>
                          <input
                            type="checkbox"
                            disabled={!settings.cropMarks}
                            checked={settings.cropExteriorOnly}
                            onChange={(e) => update('cropExteriorOnly', e.target.checked)}
                          />
                          <span>Exterior only</span>
                        </label>
                      </fieldset>

                      <label className={`flex items-center gap-1.5 pl-1 ${!settings.cropMarks && !settings.registrationMarks ? 'opacity-45' : 'cursor-pointer'}`}>
                        <input
                          type="checkbox"
                          disabled={!settings.cropMarks && !settings.registrationMarks}
                          checked={settings.marksToObjects}
                          onChange={(e) => update('marksToObjects', e.target.checked)}
                        />
                        <span>Marks to objects</span>
                      </label>
                    </div>

                    <div className="space-y-2.5">
                      <fieldset className={`border px-3 pt-1.5 pb-2.5 space-y-1.5 ${fieldsetBorder}`}>
                        <legend className="px-1">Registration marks</legend>
                        <label className="flex items-center gap-1.5 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={settings.registrationMarks}
                            onChange={(e) => update('registrationMarks', e.target.checked)}
                          />
                          <span>Print registration marks</span>
                        </label>
                        <div className="flex items-center gap-2">
                          <span className={!settings.registrationMarks ? 'opacity-45' : ''}>Style:</span>
                          <select
                            disabled={!settings.registrationMarks}
                            value={settings.regMarkStyle}
                            onChange={(e) => update('regMarkStyle', e.target.value as RegMarkStyle)}
                            className={`flex-1 h-[22px] px-1.5 border outline-none ${inputCls}`}
                          >
                            <option value="crosshair">⊕ Classic Crosshair</option>
                            <option value="dual">⌖ Dual Target</option>
                            <option value="bullseye">◎ Corner Bulls-eye</option>
                          </select>
                        </div>
                      </fieldset>

                      <fieldset className={`border px-3 pt-1.5 pb-2.5 space-y-1.5 ${fieldsetBorder}`}>
                        <legend className="px-1">Calibration bars</legend>
                        <label className="flex items-center gap-1.5 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={settings.colorCalibrationBar}
                            onChange={(e) => update('colorCalibrationBar', e.target.checked)}
                          />
                          <span>Color calibration bar</span>
                        </label>
                        <label className="flex items-center gap-1.5 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={settings.densitometerScales}
                            onChange={(e) => update('densitometerScales', e.target.checked)}
                          />
                          <span>Densitometer scales</span>
                        </label>
                        <div className="flex items-start gap-2 pt-0.5">
                          <span className={!settings.densitometerScales ? 'opacity-45' : ''}>Densities:</span>
                          <div className={`border h-[86px] w-[96px] overflow-y-auto px-1.5 py-0.5 space-y-0.5 ${fieldsetBorder} ${!settings.densitometerScales ? 'opacity-45' : ''}`}>
                            {ALL_DENSITIES.map((d) => {
                              const checked = settings.densities.includes(d);
                              return (
                                <label key={d} className="flex items-center justify-between cursor-pointer text-[11px]">
                                  <span>{d}</span>
                                  {settings.densitometerScales && (
                                    <input
                                      type="checkbox"
                                      checked={checked}
                                      onChange={(e) => {
                                        const next = e.target.checked
                                          ? Array.from(new Set([...settings.densities, d]))
                                          : settings.densities.filter((x) => x !== d);
                                        update('densities', next);
                                      }}
                                    />
                                  )}
                                </label>
                              );
                            })}
                          </div>
                        </div>
                      </fieldset>

                      <fieldset className={`border px-3 pt-1.5 pb-2.5 space-y-1.5 ${fieldsetBorder}`}>
                        <legend className="px-1">Bitmap downsampling</legend>
                        <div className="flex items-center justify-between gap-2">
                          <label className="flex items-center gap-1.5 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={settings.downsampleColor}
                              onChange={(e) => update('downsampleColor', e.target.checked)}
                            />
                            <span>Color and Grayscale</span>
                          </label>
                          <div className="flex items-center gap-1">
                            <input
                              type="number"
                              min={72}
                              max={1200}
                              disabled={!settings.downsampleColor}
                              value={settings.downsampleColorDpi}
                              onChange={(e) => update('downsampleColorDpi', parseInt(e.target.value, 10) || 300)}
                              className={`w-[58px] h-[21px] px-1 border outline-none ${inputCls}`}
                            />
                            <span>dpi</span>
                          </div>
                        </div>
                        <div className="flex items-center justify-between gap-2">
                          <label className="flex items-center gap-1.5 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={settings.downsampleMono}
                              onChange={(e) => update('downsampleMono', e.target.checked)}
                            />
                            <span>Monochrome</span>
                          </label>
                          <div className="flex items-center gap-1">
                            <input
                              type="number"
                              min={150}
                              max={2400}
                              disabled={!settings.downsampleMono}
                              value={settings.downsampleMonoDpi}
                              onChange={(e) => update('downsampleMonoDpi', parseInt(e.target.value, 10) || 1200)}
                              className={`w-[58px] h-[21px] px-1 border outline-none ${inputCls}`}
                            />
                            <span>dpi</span>
                          </div>
                        </div>
                      </fieldset>
                    </div>
                  </div>
                )}

                {/* ======================== ISSUES (PREFLIGHT) TAB ======================== */}
                {activeTab === 'issues' && (
                  <div className="space-y-3 text-[11.5px]">
                    <div className="flex items-center gap-2">
                      <span className="whitespace-nowrap">Preflight for:</span>
                      <select
                        value={settings.preflightProfile}
                        onChange={(e) => update('preflightProfile', e.target.value)}
                        className={`flex-1 h-[22px] px-1.5 border outline-none ${inputCls}`}
                      >
                        <option value="Default Settings">Default Settings</option>
                        <option value="Commercial Offset Press">Commercial Offset Press</option>
                        <option value="Desktop Inkjet / Laser">Desktop Inkjet / Laser</option>
                        <option value="Web / Digital PDF">Web / Digital PDF</option>
                      </select>
                      <button
                        type="button"
                        onClick={() => {
                          setIgnoredIssueIds([]);
                          try {
                            localStorage.removeItem(IGNORED_ISSUES_KEY);
                          } catch {
                            // ignore
                          }
                          onToast?.('Reset ignored preflight warnings');
                        }}
                        title="Reset ignored preflight checks"
                        className={`w-6 h-6 flex items-center justify-center rounded-xs cursor-pointer ${
                          isDark ? 'hover:bg-zinc-600' : 'hover:bg-zinc-200'
                        }`}
                      >
                        <Settings className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <div className={`border h-[116px] overflow-y-auto p-1 ${fieldsetBorder}`}>
                      {activeIssues.length === 0 ? (
                        <div className="h-full flex items-center justify-center text-emerald-600 font-medium text-[11.5px]">
                          No preflight issues detected for current print settings.
                        </div>
                      ) : (
                        activeIssues.map((issue) => {
                          const active = currentIssue?.id === issue.id;
                          return (
                            <button
                              key={issue.id}
                              type="button"
                              onClick={() => setSelectedIssueId(issue.id)}
                              className={`w-full px-2 py-1 flex items-center gap-2 text-left text-[11px] cursor-pointer ${
                                active
                                  ? 'bg-[#cce8ff] text-black'
                                  : isDark
                                  ? 'hover:bg-[#3f444e]'
                                  : 'hover:bg-[#f2f6fb]'
                              }`}
                            >
                              <span className="w-3.5 h-3.5 rounded-xs border border-slate-500 bg-white text-[#0078d7] font-bold text-[10px] flex items-center justify-center shrink-0">
                                i
                              </span>
                              <span className="truncate">{issue.title}</span>
                            </button>
                          );
                        })
                      )}
                    </div>

                    {currentIssue && (
                      <div className="space-y-2.5 text-[11px] leading-snug pt-0.5">
                        <div>
                          <div className="font-bold mb-0.5">Details:</div>
                          <p className="opacity-90">{currentIssue.details}</p>
                        </div>
                        <div>
                          <div className="font-bold mb-0.5">Suggestions:</div>
                          <p className="opacity-90">{currentIssue.suggestion}</p>
                        </div>
                        <label className="flex items-center gap-1.5 cursor-pointer pt-2">
                          <input
                            type="checkbox"
                            checked={ignoredIssueIds.includes(currentIssue.id)}
                            onChange={(e) => toggleIgnoreIssue(currentIssue.id, e.target.checked)}
                          />
                          <span>Don&apos;t check for this issue in the future</span>
                        </label>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* Right Persistent Live Print Preview Column */}
            <div className="w-full md:w-[298px] shrink-0 flex flex-col gap-2">
              <div
                className={`flex-1 min-h-[360px] flex items-center justify-center p-4 ${previewBg}`}
              >
                <div className="shadow-[2px_3px_6px_rgba(0,0,0,0.35)] border border-black/25 bg-white">
                  <canvas ref={previewCanvasRef} className="block" />
                </div>
              </div>

              {/* Preview Page Navigator */}
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={previewPageIdx <= 0}
                  onClick={() => setPreviewPageIdx(0)}
                  className={`p-1 rounded-xs cursor-pointer disabled:opacity-30 ${isDark ? 'hover:bg-zinc-700' : 'hover:bg-zinc-200'}`}
                >
                  <ChevronsLeft className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  disabled={previewPageIdx <= 0}
                  onClick={() => setPreviewPageIdx((i) => Math.max(0, i - 1))}
                  className={`p-1 rounded-xs cursor-pointer disabled:opacity-30 ${isDark ? 'hover:bg-zinc-700' : 'hover:bg-zinc-200'}`}
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                </button>
                <select
                  value={previewPageIdx}
                  onChange={(e) => setPreviewPageIdx(parseInt(e.target.value, 10) || 0)}
                  className={`flex-1 h-[22px] px-1.5 border text-[11px] outline-none ${inputCls}`}
                >
                  {Array.from({ length: totalPages }, (_, i) => (
                    <option key={i} value={i}>
                      Page {i + 1}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  disabled={previewPageIdx >= totalPages - 1}
                  onClick={() => setPreviewPageIdx((i) => Math.min(totalPages - 1, i + 1))}
                  className={`p-1 rounded-xs cursor-pointer disabled:opacity-30 ${isDark ? 'hover:bg-zinc-700' : 'hover:bg-zinc-200'}`}
                >
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  disabled={previewPageIdx >= totalPages - 1}
                  onClick={() => setPreviewPageIdx(totalPages - 1)}
                  className={`p-1 rounded-xs cursor-pointer disabled:opacity-30 ${isDark ? 'hover:bg-zinc-700' : 'hover:bg-zinc-200'}`}
                >
                  <ChevronsRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>

          {showHelpTip && (
            <div className={`mx-3 mb-1 px-2.5 py-1.5 border text-[11px] flex items-center justify-between ${fieldsetBorder} ${paneBg}`}>
              <span>
                Tip: Switch tabs to configure color output, imposition layout, crop/registration marks, or run preflight checks.
              </span>
              <button type="button" onClick={() => setShowHelpTip(false)} className="ml-2 cursor-pointer opacity-70 hover:opacity-100">
                ×
              </button>
            </div>
          )}

          {/* Bottom Footer Action Bar */}
          <div className="px-3 py-2.5 flex items-center justify-between gap-3">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setShowHelpTip((v) => !v)}
                title="Help"
                className={`w-[24px] h-[23px] border text-[11.5px] cursor-pointer ${btnCls}`}
              >
                ?
              </button>
            </div>

            <div className="flex items-center gap-2 mr-0 md:mr-[296px]">
              <button
                type="button"
                onClick={handlePrintNow}
                disabled={isPrinting}
                className={`min-w-[74px] h-[23px] px-4 border text-[11.5px] cursor-pointer ${
                  isDark
                    ? 'bg-[#3e424c] hover:bg-[#4b5160] border-[#38bdf8] text-white'
                    : 'bg-[#e1e1e1] hover:bg-[#d5e4f3] border-[#0078d7] text-black'
                }`}
              >
                {isPrinting ? 'Printing...' : 'Print'}
              </button>
              <button
                type="button"
                onClick={onClose}
                className={`min-w-[74px] h-[23px] px-4 border text-[11.5px] cursor-pointer ${btnCls}`}
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!isDirty}
                onClick={() => {
                  setAppliedSnapshot(JSON.stringify(settings));
                  onToast?.('Print settings applied');
                }}
                className={`min-w-[74px] h-[23px] px-4 border text-[11.5px] cursor-pointer ${btnCls}`}
              >
                Apply
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Printer Properties Sub-Dialog (Classic 3-tab Main / More Options / Maintenance) */}
      {showPrinterProps && (
        <div
          className="fixed inset-0 bg-black/35 flex items-center justify-center z-[80] select-none p-2 print:hidden"
          style={{ fontFamily: 'Segoe UI, Tahoma, sans-serif' }}
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) {
              setPropsSubModal(null);
              setShowPrinterProps(false);
            }
          }}
        >
          <div className={`w-[586px] max-w-[96vw] border shadow-2xl flex flex-col relative ${shellBg}`}>
            {/* Title Bar */}
            <div
              className={`h-[30px] pl-2.5 pr-1 flex items-center justify-between text-[12px] ${
                isDark ? 'bg-[#26282e] border-b border-[#434752]' : 'bg-white border-b border-[#dfdfdf]'
              }`}
            >
              <div className="flex items-center gap-2 min-w-0">
                {/* Tiny classic printer icon */}
                <svg width="16" height="16" viewBox="0 0 16 16" className="shrink-0">
                  <rect x="4" y="1" width="8" height="4" fill="#ffffff" stroke="#555" strokeWidth="1" />
                  <rect x="2" y="5" width="12" height="6" rx="1" fill="#d9dfe6" stroke="#4b5563" strokeWidth="1" />
                  <rect x="4" y="9" width="8" height="6" fill="#ffffff" stroke="#555" strokeWidth="1" />
                  <line x1="5.5" y1="11" x2="10.5" y2="11" stroke="#666" strokeWidth="0.8" />
                  <line x1="5.5" y1="12.8" x2="9.5" y2="12.8" stroke="#666" strokeWidth="0.8" />
                  <circle cx="11.5" cy="7" r="0.8" fill="#16a34a" />
                </svg>
                <span className="font-normal truncate">{selectedPrinter.name} Properties</span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setPropsSubModal(null);
                  setShowPrinterProps(false);
                }}
                title="Close"
                className={`w-7 h-7 flex items-center justify-center cursor-pointer transition ${
                  isDark
                    ? 'hover:bg-red-600 hover:text-white text-zinc-200'
                    : 'hover:bg-[#e81123] hover:text-white text-black'
                }`}
              >
                <X className="w-4 h-4 stroke-[1.6]" />
              </button>
            </div>

            {/* Body with Tabs */}
            <div className="px-2.5 pt-2.5 pb-2 flex flex-col">
              <div className="flex items-end gap-[2px] pl-[1px]">
                {(
                  [
                    { id: 'main', label: 'Main' },
                    { id: 'more', label: 'More Options' },
                    { id: 'maintenance', label: 'Maintenance' },
                  ] as const
                ).map((t) => {
                  const active = printerPropsTab === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => {
                        setPrinterPropsTab(t.id);
                        setPropsSubModal(null);
                      }}
                      className={`px-3 h-[22px] text-[11.5px] border border-b-0 rounded-t-[1px] transition cursor-pointer whitespace-nowrap ${
                        active
                          ? isDark
                            ? 'bg-[#363a42] border-[#525660] text-white font-medium relative z-10 -mb-[1px] h-[24px]'
                            : 'bg-white border-[#c8c8c8] text-[#000000] relative z-10 -mb-[1px] h-[24px]'
                          : isDark
                          ? 'bg-[#2a2d33] border-[#484c56] text-zinc-300 hover:bg-[#343840]'
                          : 'bg-[#f0f0f0] border-[#d0d0d0] text-[#222222] hover:bg-[#e5f1fb]'
                      }`}
                    >
                      {t.label}
                    </button>
                  );
                })}
              </div>

              {/* Tab Content Surface */}
              <div className={`border p-3 text-[11.5px] min-h-[404px] ${paneBg}`}>
                {/* ================= MAIN TAB ================= */}
                {printerPropsTab === 'main' && (
                  <div className="grid grid-cols-[216px_1fr] gap-4 h-full">
                    {/* LEFT COLUMN: Printing Presets + Live Graphic + Bottom Buttons */}
                    <div className="flex flex-col">
                      <div className="text-[11.5px] font-bold mb-2">Printing Presets</div>
                      <button
                        type="button"
                        onClick={() => setPropsSubModal('presets')}
                        className={`h-[23px] w-full border text-[11.5px] mb-1.5 cursor-pointer ${btnCls}`}
                      >
                        Add/Remove Presets...
                      </button>

                      {/* Preset List Box */}
                      <div
                        className={`border h-[212px] overflow-y-auto p-0.5 ${
                          isDark ? 'bg-[#252830] border-[#555a66]' : 'bg-white border-[#828790]'
                        }`}
                      >
                        {printerPresets.map((preset) => {
                          const isSelected = draftPrinterProps.selectedPresetId === preset.id;
                          return (
                            <button
                              key={preset.id}
                              type="button"
                              onClick={() => applyPrinterPreset(preset)}
                              className={`w-full px-1.5 py-[3px] flex items-center gap-1.5 text-left text-[11.5px] cursor-pointer leading-tight ${
                                isSelected
                                  ? 'bg-[#0078d7] text-white'
                                  : isDark
                                  ? 'hover:bg-[#353a46] text-zinc-100'
                                  : 'hover:bg-[#e5f3ff] text-black'
                              }`}
                            >
                              {preset.icon === '2up' ? (
                                <svg width="16" height="14" viewBox="0 0 16 14" className="shrink-0">
                                  <rect x="0.5" y="1" width="7" height="12" fill="#fff" stroke="#555" />
                                  <rect x="8.5" y="1" width="7" height="12" fill="#fff" stroke="#555" />
                                  <text x="4" y="10" fontSize="7" fontWeight="bold" textAnchor="middle" fill="#222">1</text>
                                  <text x="12" y="10" fontSize="7" fontWeight="bold" textAnchor="middle" fill="#222">2</text>
                                </svg>
                              ) : (
                                <svg width="16" height="14" viewBox="0 0 16 14" className="shrink-0">
                                  <polygon points="3,1 11,1 13,3 13,13 3,13" fill="#fff" stroke="#666" strokeWidth="0.9" />
                                  <rect x="4.5" y="2.8" width="4" height="3.2" fill={preset.icon === 'high' ? '#e11d48' : preset.icon === 'standard' ? '#2563eb' : '#9ca3af'} />
                                  <line x1="9.2" y1="3.5" x2="11.8" y2="3.5" stroke="#555" strokeWidth="0.8" />
                                  <line x1="9.2" y1="5.2" x2="11.8" y2="5.2" stroke="#555" strokeWidth="0.8" />
                                  <line x1="4.5" y1="7.8" x2="11.8" y2="7.8" stroke="#666" strokeWidth="0.8" />
                                  <line x1="4.5" y1="9.6" x2="11.8" y2="9.6" stroke="#666" strokeWidth="0.8" />
                                  <line x1="4.5" y1="11.4" x2="9.8" y2="11.4" stroke="#666" strokeWidth="0.8" />
                                </svg>
                              )}
                              <span className="truncate">{preset.name}</span>
                            </button>
                          );
                        })}
                      </div>

                      {/* Visual Preview Box (Document + Isometric Printer) */}
                      <div
                        className={`border border-t-0 h-[108px] flex items-center justify-around px-3 ${
                          isDark ? 'bg-[#2a2d36] border-[#555a66]' : 'bg-white border-[#828790]'
                        }`}
                      >
                        {/* Live Document Preview Icon */}
                        <div className="relative flex items-center justify-center w-[84px] h-[90px]">
                          {draftPropOrientation === 'landscape' ? (
                            <div className="relative w-[78px] h-[58px] bg-white border border-[#222] shadow-[2px_2px_0_rgba(0,0,0,0.35)] p-1.5 flex flex-col justify-between overflow-hidden">
                              {draftPrinterProps.twoSided && (
                                <div className="absolute -right-[4px] -bottom-[4px] w-[78px] h-[58px] bg-[#efefef] border border-[#666] -z-10" />
                              )}
                              {draftPrinterProps.multiPage === '2up' ? (
                                <div className="grid grid-cols-2 gap-1 h-full items-center">
                                  {[1, 2].map((n) => (
                                    <div key={n} className="border border-dashed border-[#888] h-[42px] flex items-center justify-center text-[12px] font-bold text-[#333]">
                                      {n}
                                    </div>
                                  ))}
                                </div>
                              ) : draftPrinterProps.multiPage === '4up' ? (
                                <div className="grid grid-cols-2 grid-rows-2 gap-0.5 h-full">
                                  {[1, 2, 3, 4].map((n) => (
                                    <div key={n} className="border border-dashed border-[#888] flex items-center justify-center text-[9px] font-bold text-[#333]">
                                      {n}
                                    </div>
                                  ))}
                                </div>
                              ) : (
                                <div
                                  className="h-full flex flex-col gap-1"
                                  style={{
                                    transform: draftPrinterProps.rotate180 ? 'rotate(180deg)' : draftPrinterProps.mirrorImage ? 'scaleX(-1)' : undefined,
                                  }}
                                >
                                  <div className="flex items-start gap-1.5">
                                    <div
                                      className="w-4 h-4 shrink-0 border border-[#666]"
                                      style={{
                                        background:
                                          draftPropOutputColor === 'grayscale'
                                            ? 'linear-gradient(135deg,#999,#444)'
                                            : 'linear-gradient(135deg,#ef4444,#3b82f6)',
                                      }}
                                    />
                                    <div className="flex-1 space-y-[3px] pt-0.5">
                                      <div className="h-[1.5px] bg-[#444]" />
                                      <div className="h-[1.5px] bg-[#666]" />
                                      <div className="h-[1.5px] bg-[#555] w-4/5" />
                                    </div>
                                  </div>
                                  <div className="space-y-[3px]">
                                    <div className="h-[1.5px] bg-[#444]" />
                                    <div className="h-[1.5px] bg-[#666]" />
                                    <div className="h-[1.5px] bg-[#444] w-3/4" />
                                  </div>
                                </div>
                              )}
                            </div>
                          ) : (
                            <div className="relative w-[60px] h-[78px] bg-white border border-[#222] shadow-[2px_2px_0_rgba(0,0,0,0.35)] p-1.5 flex flex-col justify-between overflow-hidden">
                              {draftPrinterProps.multiPage === '2up' ? (
                                <div className="grid grid-rows-2 gap-1 h-full">
                                  {[1, 2].map((n) => (
                                    <div key={n} className="border border-dashed border-[#888] flex items-center justify-center text-[12px] font-bold text-[#333]">
                                      {n}
                                    </div>
                                  ))}
                                </div>
                              ) : draftPrinterProps.multiPage === '4up' ? (
                                <div className="grid grid-cols-2 grid-rows-2 gap-0.5 h-full">
                                  {[1, 2, 3, 4].map((n) => (
                                    <div key={n} className="border border-dashed border-[#888] flex items-center justify-center text-[10px] font-bold text-[#333]">
                                      {n}
                                    </div>
                                  ))}
                                </div>
                              ) : (
                                <div
                                  className="h-full flex flex-col justify-between"
                                  style={{
                                    transform: draftPrinterProps.rotate180 ? 'rotate(180deg)' : draftPrinterProps.mirrorImage ? 'scaleX(-1)' : undefined,
                                  }}
                                >
                                  <div className="space-y-[3.5px]">
                                    <div className="flex items-start gap-1.5 mb-1">
                                      <div
                                        className="w-[15px] h-[15px] shrink-0 border border-[#666]"
                                        style={{
                                          background:
                                            draftPropOutputColor === 'grayscale'
                                              ? 'linear-gradient(135deg,#a3a3a3,#404040)'
                                              : 'linear-gradient(135deg,#f59e0b,#2563eb)',
                                        }}
                                      />
                                      <div className="flex-1 space-y-[3px] pt-0.5">
                                        <div className="h-[1.5px] bg-[#444]" />
                                        <div className="h-[1.5px] bg-[#666]" />
                                        <div className="h-[1.5px] bg-[#555]" />
                                      </div>
                                    </div>
                                    {[1, 2, 3, 4, 5, 6, 7, 8].map((row) => (
                                      <div
                                        key={row}
                                        className="h-[1.5px] bg-[#555]"
                                        style={{ width: row === 8 ? '62%' : '100%' }}
                                      />
                                    ))}
                                  </div>
                                  {draftPrinterProps.twoSided && (
                                    <div className="text-[7px] font-bold text-[#0078d7] text-right leading-none">
                                      1↔2
                                    </div>
                                  )}
                                </div>
                              )}
                            </div>
                          )}
                        </div>

                        {/* Isometric Classic Printer Icon with Green Feed Arrow */}
                        <svg width="68" height="72" viewBox="0 0 68 72" className="shrink-0">
                          {/* Back paper entering top */}
                          <polygon points="10,18 30,8 41,22 21,32" fill="#ffffff" stroke="#222" strokeWidth="1.2" />
                          {/* Green feed arrow */}
                          <path
                            d="M15,12 L25,7 L30,17 L34,15 L29,28 L15,25 L19,23 Z"
                            fill="#4ade80"
                            stroke="#14532d"
                            strokeWidth="1.2"
                          />
                          {/* Printer body top */}
                          <polygon points="8,36 38,21 60,33 30,48" fill="#e5e7eb" stroke="#1f2937" strokeWidth="1.2" />
                          {/* Printer body side */}
                          <polygon points="8,36 30,48 30,60 8,48" fill="#d1d5db" stroke="#1f2937" strokeWidth="1.2" />
                          {/* Printer body front */}
                          <polygon points="30,48 60,33 60,45 30,60" fill="#f3f4f6" stroke="#1f2937" strokeWidth="1.2" />
                          {/* Output slot */}
                          <polygon points="34,47 55,36.5 55,40 34,50.5" fill="#4b5563" />
                          {/* Output paper with rotated 'A' */}
                          <polygon points="36,48 53,39.5 64,53 47,62" fill="#ffffff" stroke="#1f2937" strokeWidth="1.1" />
                          <text
                            x="50"
                            y="55"
                            fontSize="13"
                            fontWeight="bold"
                            fill="#222"
                            transform="rotate(-24 50 55)"
                            textAnchor="middle"
                          >
                            A
                          </text>
                          {/* Control buttons */}
                          <ellipse cx="22" cy="40" rx="2.5" ry="1.5" fill="#9ca3af" stroke="#374151" strokeWidth="0.7" />
                          <circle cx="52" cy="31" r="1.5" fill="#22c55e" stroke="#14532d" strokeWidth="0.6" />
                        </svg>
                      </div>

                      {/* Bottom Left Buttons: Reset Defaults & Ink Level */}
                      <div className="grid grid-cols-2 gap-2 mt-2.5">
                        <button
                          type="button"
                          onClick={resetPrinterPropertiesDefaults}
                          className={`h-[24px] px-1 border text-[11px] cursor-pointer whitespace-nowrap ${btnCls}`}
                        >
                          Reset Defaults
                        </button>
                        <button
                          type="button"
                          onClick={() => setPropsSubModal('ink')}
                          className={`h-[24px] px-1 border text-[11px] cursor-pointer whitespace-nowrap ${btnCls}`}
                        >
                          Ink Level
                        </button>
                      </div>
                    </div>

                    {/* RIGHT COLUMN: Document Size, Orientation, Paper Type, Quality, 2-Sided, Multi-Page, Copies, Options */}
                    <div className="flex flex-col text-[11.5px]">
                      {/* Document Size */}
                      <div className="grid grid-cols-[100px_1fr] items-center gap-2 mb-2.5">
                        <span>Document Size</span>
                        <select
                          value={draftPrinterProps.paperSize}
                          onChange={(e) =>
                            setDraftPrinterProps((p) => ({
                              ...p,
                              paperSize: e.target.value as PaperSizePreset,
                            }))
                          }
                          className={`h-[23px] px-1.5 border outline-none ${inputCls}`}
                        >
                          <option value="a5">A5 148 x 210 mm</option>
                          <option value="a4">A4 210 x 297 mm</option>
                          <option value="letter">Letter 215.9 x 279.4 mm</option>
                          <option value="legal">Legal 215.9 x 355.6 mm</option>
                          <option value="a3">A3 297 x 420 mm</option>
                          <option value="document">Match Document Size</option>
                          <option value="custom">User-Defined...</option>
                        </select>
                      </div>

                      {draftPrinterProps.paperSize === 'custom' && (
                        <div className="grid grid-cols-[100px_1fr] items-center gap-2 mb-2">
                          <span className="text-[11px] opacity-80">Custom (mm)</span>
                          <div className="flex items-center gap-1.5">
                            <input
                              type="number"
                              min={20}
                              max={1200}
                              value={draftPrinterProps.customWmm}
                              onChange={(e) =>
                                setDraftPrinterProps((p) => ({
                                  ...p,
                                  customWmm: Math.max(20, parseFloat(e.target.value) || 210),
                                }))
                              }
                              className={`w-16 h-[21px] px-1.5 border outline-none ${inputCls}`}
                            />
                            <span>×</span>
                            <input
                              type="number"
                              min={20}
                              max={1200}
                              value={draftPrinterProps.customHmm}
                              onChange={(e) =>
                                setDraftPrinterProps((p) => ({
                                  ...p,
                                  customHmm: Math.max(20, parseFloat(e.target.value) || 297),
                                }))
                              }
                              className={`w-16 h-[21px] px-1.5 border outline-none ${inputCls}`}
                            />
                            <span className="text-[10.5px] opacity-75">mm</span>
                          </div>
                        </div>
                      )}

                      {/* Orientation */}
                      <div className="grid grid-cols-[100px_1fr] items-center gap-2 mb-2.5">
                        <span>Orientation</span>
                        <div className="flex items-center gap-9">
                          <label className="flex items-center gap-1.5 cursor-pointer">
                            <input
                              type="radio"
                              name="epsonPropOrient"
                              checked={draftPropOrientation !== 'landscape'}
                              onChange={() => setDraftPropOrientation('portrait')}
                              className="accent-[#111]"
                            />
                            <span>Portrait</span>
                          </label>
                          <label className="flex items-center gap-1.5 cursor-pointer">
                            <input
                              type="radio"
                              name="epsonPropOrient"
                              checked={draftPropOrientation === 'landscape'}
                              onChange={() => setDraftPropOrientation('landscape')}
                              className="accent-[#111]"
                            />
                            <span>Landscape</span>
                          </label>
                        </div>
                      </div>

                      {/* Paper Type */}
                      <div className="grid grid-cols-[100px_1fr] items-center gap-2 mb-2">
                        <span>Paper Type</span>
                        <select
                          value={draftPrinterProps.mediaType}
                          onChange={(e) =>
                            setDraftPrinterProps((p) => ({ ...p, mediaType: e.target.value }))
                          }
                          className={`h-[23px] px-1.5 border outline-none ${inputCls}`}
                        >
                          <option value="plain papers">plain papers</option>
                          <option value="Epson Matte">Epson Matte</option>
                          <option value="Epson Photo Quality Ink Jet">Epson Photo Quality Ink Jet</option>
                          <option value="Photo Paper Glossy">Photo Paper Glossy</option>
                          <option value="Heavy Cardstock">Heavy Cardstock</option>
                          <option value="Envelope">Envelope</option>
                        </select>
                      </div>

                      {/* Quality */}
                      <div className="grid grid-cols-[100px_1fr] items-center gap-2 mb-4">
                        <span>Quality</span>
                        <select
                          value={draftPrinterProps.quality}
                          onChange={(e) => {
                            const q = e.target.value as PrinterQualityPreset;
                            const dpiMap: Record<PrinterQualityPreset, 150 | 300 | 600 | 1200> = {
                              draft: 150,
                              standard: 300,
                              high: 600,
                              best: 1200,
                            };
                            setDraftPrinterProps((p) => ({
                              ...p,
                              quality: q,
                              qualityDpi: dpiMap[q],
                            }));
                          }}
                          className={`h-[23px] px-1.5 border outline-none ${inputCls}`}
                        >
                          <option value="draft">Draft</option>
                          <option value="standard">Standard</option>
                          <option value="high">High</option>
                          <option value="best">More Settings... (Best 1200 dpi)</option>
                        </select>
                      </div>

                      {/* Divider */}
                      <div className={`border-t my-2 ${fieldsetBorder}`} />

                      {/* 2-Sided Printing */}
                      <div className="flex items-center justify-between py-2">
                        <label className="flex items-center gap-1.5 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={draftPrinterProps.twoSided}
                            onChange={(e) =>
                              setDraftPrinterProps((p) => ({
                                ...p,
                                twoSided: e.target.checked,
                                duplex: e.target.checked ? (p.duplex === 'none' ? 'long' : p.duplex) : 'none',
                              }))
                            }
                          />
                          <span>2-Sided Printing</span>
                        </label>
                        <button
                          type="button"
                          disabled={!draftPrinterProps.twoSided}
                          onClick={() => setPropsSubModal('duplex')}
                          className={`w-[122px] h-[23px] border text-[11px] cursor-pointer disabled:cursor-not-allowed ${btnCls}`}
                        >
                          Settings...
                        </button>
                      </div>

                      {/* Divider */}
                      <div className={`border-t mt-6 mb-3 ${fieldsetBorder}`} />

                      {/* Multi-Page */}
                      <div className="flex items-center justify-between gap-2 pb-3">
                        <div className="flex items-center gap-2 flex-1">
                          <span className="w-[92px] shrink-0">Multi-Page</span>
                          <select
                            value={draftPrinterProps.multiPage}
                            onChange={(e) => {
                              const mp = e.target.value as MultiPageChoice;
                              setDraftPrinterProps((p) => ({
                                ...p,
                                multiPage: mp,
                                pagesPerSheet: mp === '2up' ? 2 : mp === '4up' ? 4 : 1,
                              }));
                            }}
                            className={`h-[23px] px-1.5 border outline-none flex-1 ${inputCls}`}
                          >
                            <option value="off">Off</option>
                            <option value="2up">2-Up</option>
                            <option value="4up">4-Up</option>
                            <option value="2x1">2x1 Poster</option>
                            <option value="2x2">2x2 Poster</option>
                          </select>
                        </div>
                        <button
                          type="button"
                          disabled={draftPrinterProps.multiPage === 'off'}
                          onClick={() => setPropsSubModal('pageorder')}
                          className={`w-[122px] h-[23px] border text-[11px] shrink-0 cursor-pointer disabled:cursor-not-allowed ${btnCls}`}
                        >
                          Page Order...
                        </button>
                      </div>

                      {/* Divider */}
                      <div className={`border-t mb-2.5 ${fieldsetBorder}`} />

                      {/* Copies + Visual Icon */}
                      <div className="flex items-center justify-between mb-1.5">
                        <div className="flex items-center gap-2">
                          <span className="w-[56px]">Copies</span>
                          <input
                            type="number"
                            min={1}
                            max={999}
                            value={draftPropCopies}
                            onChange={(e) =>
                              setDraftPropCopies(Math.max(1, Math.min(999, parseInt(e.target.value, 10) || 1)))
                            }
                            className={`w-[60px] h-[23px] px-1.5 border outline-none tabular-nums ${inputCls}`}
                          />
                        </div>

                        {/* Stacked Copies Icon (3-3 2-2 1-1 or 1-2-3 1-2-3) */}
                        <svg width="112" height="30" viewBox="0 0 112 30" className="mr-4 shrink-0">
                          {draftPropCollate ? (
                            <>
                              {[
                                { x: 4, n: '3' },
                                { x: 15, n: '2' },
                                { x: 26, n: '1' },
                                { x: 54, n: '3' },
                                { x: 65, n: '2' },
                                { x: 76, n: '1' },
                              ].map((pg, idx) => (
                                <g key={idx} transform={`translate(${pg.x}, ${idx % 3 === 0 ? 4 : idx % 3 === 1 ? 8 : 11})`}>
                                  <rect x="0" y="0" width="14" height="17" fill="#fff" stroke="#222" strokeWidth="1" />
                                  <text x="10" y="13" fontSize="9" textAnchor="middle" fill="#111">{pg.n}</text>
                                </g>
                              ))}
                            </>
                          ) : (
                            <>
                              {[
                                { x: 14, y: 3, n: '3' },
                                { x: 20, y: 7, n: '3' },
                                { x: 46, y: 3, n: '2' },
                                { x: 52, y: 7, n: '2' },
                                { x: 78, y: 3, n: '1' },
                                { x: 84, y: 7, n: '1' },
                              ].map((pg, idx) => (
                                <g key={idx} transform={`translate(${pg.x}, ${pg.y})`}>
                                  <rect x="0" y="0" width="15" height="18" fill="#fff" stroke="#222" strokeWidth="1" />
                                  <text x="10.5" y="13.5" fontSize="9.5" textAnchor="middle" fill="#111">{pg.n}</text>
                                </g>
                              ))}
                            </>
                          )}
                        </svg>
                      </div>

                      {/* Collate + Reverse Order */}
                      <div className="flex items-center justify-end gap-10 pr-6 mb-1.5 text-[11.5px]">
                        <label className="flex items-center gap-1.5 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={draftPropCollate}
                            onChange={(e) => setDraftPropCollate(e.target.checked)}
                          />
                          <span>Collate</span>
                        </label>
                        <label className="flex items-center gap-1.5 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={draftPrinterProps.reverseOrder}
                            onChange={(e) =>
                              setDraftPrinterProps((p) => ({
                                ...p,
                                reverseOrder: e.target.checked,
                                pageOrder: e.target.checked ? 'back_to_front' : 'front_to_back',
                              }))
                            }
                          />
                          <span>Reverse Order</span>
                        </label>
                      </div>

                      {/* Divider */}
                      <div className={`border-t my-1.5 ${fieldsetBorder}`} />

                      {/* Bottom checkboxes + Show Settings */}
                      <div className="grid grid-cols-[1fr_114px] gap-2 items-end pt-1">
                        <div className="grid grid-cols-2 gap-x-2 gap-y-1 text-[11.5px]">
                          <label className="flex items-center gap-1.5 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={draftPrinterProps.printPreview}
                              onChange={(e) =>
                                setDraftPrinterProps((p) => ({ ...p, printPreview: e.target.checked }))
                              }
                            />
                            <span>Print Preview</span>
                          </label>
                          <label className="flex items-center gap-1.5 cursor-pointer opacity-60">
                            <input
                              type="checkbox"
                              checked={draftPrinterProps.quietMode}
                              onChange={(e) =>
                                setDraftPrinterProps((p) => ({ ...p, quietMode: e.target.checked }))
                              }
                            />
                            <span>Quiet Mode</span>
                          </label>
                          <label className="flex items-center gap-1.5 cursor-pointer col-span-2">
                            <input
                              type="checkbox"
                              checked={draftPrinterProps.jobArrangerLite}
                              onChange={(e) =>
                                setDraftPrinterProps((p) => ({ ...p, jobArrangerLite: e.target.checked }))
                              }
                            />
                            <span>Job Arranger Lite</span>
                          </label>
                        </div>

                        <button
                          type="button"
                          onClick={() => setPropsSubModal('show_settings')}
                          className={`h-[24px] px-2 border text-[11px] cursor-pointer whitespace-nowrap ${btnCls}`}
                        >
                          Show Settings
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                {/* ================= MORE OPTIONS TAB ================= */}
                {printerPropsTab === 'more' && (
                  <div className="space-y-3 text-[11.5px]">
                    <fieldset className={`border px-3 pt-1.5 pb-2.5 space-y-2 ${fieldsetBorder}`}>
                      <legend className="px-1 font-medium">Document Size &amp; Scaling</legend>
                      <div className="grid grid-cols-[120px_1fr] items-center gap-2">
                        <span>Output Paper:</span>
                        <select
                          value={draftPrinterProps.paperSize}
                          onChange={(e) =>
                            setDraftPrinterProps((p) => ({ ...p, paperSize: e.target.value as PaperSizePreset }))
                          }
                          className={`h-[23px] px-1.5 border outline-none ${inputCls}`}
                        >
                          <option value="document">Same as Document Size</option>
                          <option value="a5">A5 148 x 210 mm</option>
                          <option value="a4">A4 210 x 297 mm</option>
                          <option value="letter">Letter 215.9 x 279.4 mm</option>
                          <option value="legal">Legal 215.9 x 355.6 mm</option>
                          <option value="a3">A3 297 x 420 mm</option>
                          <option value="custom">User-Defined...</option>
                        </select>
                      </div>
                      <label className="flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={draftPrinterProps.reduceEnlarge}
                          onChange={(e) =>
                            setDraftPrinterProps((p) => ({ ...p, reduceEnlarge: e.target.checked }))
                          }
                        />
                        <span>Reduce/Enlarge Document</span>
                      </label>
                      <div className={`pl-5 flex items-center gap-6 ${!draftPrinterProps.reduceEnlarge ? 'opacity-50 pointer-events-none' : ''}`}>
                        <label className="flex items-center gap-1.5 cursor-pointer">
                          <input
                            type="radio"
                            name="epsonScaleMode"
                            checked={draftPrinterProps.outputScaleMode === 'fit'}
                            onChange={() => setDraftPrinterProps((p) => ({ ...p, outputScaleMode: 'fit' }))}
                          />
                          <span>Fit to Page</span>
                        </label>
                        <label className="flex items-center gap-1.5 cursor-pointer">
                          <input
                            type="radio"
                            name="epsonScaleMode"
                            checked={draftPrinterProps.outputScaleMode === 'zoom'}
                            onChange={() => setDraftPrinterProps((p) => ({ ...p, outputScaleMode: 'zoom' }))}
                          />
                          <span>Zoom to:</span>
                          <input
                            type="number"
                            min={10}
                            max={400}
                            value={draftPrinterProps.zoomPct}
                            onChange={(e) =>
                              setDraftPrinterProps((p) => ({
                                ...p,
                                zoomPct: Math.max(10, Math.min(400, parseInt(e.target.value, 10) || 100)),
                              }))
                            }
                            className={`w-14 h-[21px] px-1 border outline-none ${inputCls}`}
                          />
                          <span>%</span>
                        </label>
                      </div>
                    </fieldset>

                    <fieldset className={`border px-3 pt-1.5 pb-2.5 space-y-2 ${fieldsetBorder}`}>
                      <legend className="px-1 font-medium">Color Correction &amp; Paper Source</legend>
                      <div className="flex items-center gap-6">
                        <label className="flex items-center gap-1.5 cursor-pointer">
                          <input
                            type="radio"
                            name="epsonColorMode"
                            checked={draftPropOutputColor !== 'grayscale'}
                            onChange={() => setDraftPropOutputColor('cmyk')}
                          />
                          <span>Color</span>
                        </label>
                        <label className="flex items-center gap-1.5 cursor-pointer">
                          <input
                            type="radio"
                            name="epsonColorMode"
                            checked={draftPropOutputColor === 'grayscale'}
                            onChange={() => setDraftPropOutputColor('grayscale')}
                          />
                          <span>Grayscale</span>
                        </label>
                        <select
                          value={draftPrinterProps.paperSource}
                          onChange={(e) =>
                            setDraftPrinterProps((p) => ({ ...p, paperSource: e.target.value }))
                          }
                          className={`h-[22px] px-1.5 border outline-none ml-auto ${inputCls}`}
                        >
                          <option>Automatically Select</option>
                          <option>Rear Paper Feed</option>
                          <option>Cassette 1</option>
                        </select>
                      </div>
                      <div className="grid grid-cols-2 gap-4 pt-1">
                        <label className="flex items-center gap-2">
                          <span className="w-16">Brightness</span>
                          <input
                            type="range"
                            min={-50}
                            max={50}
                            value={draftPrinterProps.brightness}
                            onChange={(e) =>
                              setDraftPrinterProps((p) => ({ ...p, brightness: parseInt(e.target.value, 10) || 0 }))
                            }
                            className="flex-1 accent-[#0078d7]"
                          />
                          <span className="w-7 text-right tabular-nums">{draftPrinterProps.brightness}</span>
                        </label>
                        <label className="flex items-center gap-2">
                          <span className="w-14">Contrast</span>
                          <input
                            type="range"
                            min={-50}
                            max={50}
                            value={draftPrinterProps.contrast}
                            onChange={(e) =>
                              setDraftPrinterProps((p) => ({ ...p, contrast: parseInt(e.target.value, 10) || 0 }))
                            }
                            className="flex-1 accent-[#0078d7]"
                          />
                          <span className="w-7 text-right tabular-nums">{draftPrinterProps.contrast}</span>
                        </label>
                      </div>
                    </fieldset>

                    <fieldset className={`border px-3 pt-1.5 pb-2.5 space-y-1.5 ${fieldsetBorder}`}>
                      <legend className="px-1 font-medium">Additional Settings</legend>
                      <div className="grid grid-cols-2 gap-x-4 gap-y-1.5">
                        <label className="flex items-center gap-2 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={draftPrinterProps.rotate180}
                            onChange={(e) =>
                              setDraftPrinterProps((p) => ({ ...p, rotate180: e.target.checked }))
                            }
                          />
                          <span>Rotate 180°</span>
                        </label>
                        <label className="flex items-center gap-2 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={draftPrinterProps.highSpeed}
                            onChange={(e) =>
                              setDraftPrinterProps((p) => ({ ...p, highSpeed: e.target.checked }))
                            }
                          />
                          <span>High Speed</span>
                        </label>
                        <label className="flex items-center gap-2 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={draftPrinterProps.mirrorImage}
                            onChange={(e) =>
                              setDraftPrinterProps((p) => ({ ...p, mirrorImage: e.target.checked }))
                            }
                          />
                          <span>Mirror Image</span>
                        </label>
                        <label className="flex items-center gap-2 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={draftPrinterProps.edgeSmoothing}
                            onChange={(e) =>
                              setDraftPrinterProps((p) => ({ ...p, edgeSmoothing: e.target.checked }))
                            }
                          />
                          <span>Edge Smoothing</span>
                        </label>
                        <label className="flex items-center gap-2 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={draftPrinterProps.borderless}
                            onChange={(e) =>
                              setDraftPrinterProps((p) => ({ ...p, borderless: e.target.checked }))
                            }
                          />
                          <span>Borderless Printing</span>
                        </label>
                        <label className="flex items-center gap-2 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={draftPrinterProps.watermarkEnabled}
                            onChange={(e) =>
                              setDraftPrinterProps((p) => ({ ...p, watermarkEnabled: e.target.checked }))
                            }
                          />
                          <span>Watermark:</span>
                          <input
                            type="text"
                            disabled={!draftPrinterProps.watermarkEnabled}
                            value={draftPrinterProps.watermarkText}
                            onChange={(e) =>
                              setDraftPrinterProps((p) => ({ ...p, watermarkText: e.target.value }))
                            }
                            className={`flex-1 min-w-0 h-[20px] px-1 border text-[11px] outline-none ${inputCls} ${
                              !draftPrinterProps.watermarkEnabled ? 'opacity-50' : ''
                            }`}
                          />
                        </label>
                      </div>
                    </fieldset>
                  </div>
                )}

                {/* ================= MAINTENANCE TAB ================= */}
                {printerPropsTab === 'maintenance' && (
                  <div className="space-y-3 text-[11.5px]">
                    <div className="grid grid-cols-2 gap-2.5">
                      {[
                        {
                          label: 'Nozzle Check',
                          desc: 'Prints a nozzle test pattern to check for clogged ink nozzles.',
                          msg: 'Nozzle Check test pattern queued for simulation.',
                        },
                        {
                          label: 'Head Cleaning',
                          desc: 'Cleans the print head to fix faint or missing lines.',
                          msg: 'Head Cleaning cycle simulated (estimated 2 min on hardware).',
                        },
                        {
                          label: 'Print Head Alignment',
                          desc: 'Adjusts print head alignment to correct misaligned vertical lines.',
                          msg: 'Print Head Alignment utility ready.',
                        },
                        {
                          label: 'Ink Flushing',
                          desc: 'Deep cleans ink tubes if cleaning does not improve quality.',
                          msg: 'Ink Flushing requires running directly on the physical printer utility.',
                        },
                      ].map((tool) => (
                        <button
                          key={tool.label}
                          type="button"
                          onClick={() => setMaintenanceStatus(tool.msg)}
                          className={`border p-2.5 text-left flex flex-col gap-1 cursor-pointer ${btnCls}`}
                        >
                          <span className="font-semibold text-[11.5px]">{tool.label}</span>
                          <span className="text-[10.5px] opacity-80 leading-snug">{tool.desc}</span>
                        </button>
                      ))}
                    </div>

                    <div className={`border-t pt-3 flex items-center justify-between gap-2 ${fieldsetBorder}`}>
                      <button
                        type="button"
                        onClick={() => setPropsSubModal('ink')}
                        className={`h-[26px] px-4 border text-[11.5px] cursor-pointer ${btnCls}`}
                      >
                        Ink Level / Status Monitor
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setMaintenanceStatus(
                            `Device: ${selectedPrinter.name} | Port: ${selectedPrinter.location} | Driver Status: ${selectedPrinter.status}`
                          )
                        }
                        className={`h-[26px] px-4 border text-[11.5px] cursor-pointer ${btnCls}`}
                      >
                        Printer &amp; Option Info
                      </button>
                    </div>

                    <div
                      className={`border p-2.5 min-h-[58px] text-[11px] flex items-center gap-2 ${
                        isDark ? 'bg-[#252830] border-[#4b505c] text-zinc-200' : 'bg-[#f8f9fa] border-[#cfd4dc] text-[#222]'
                      }`}
                    >
                      <Info className="w-4 h-4 text-[#0078d7] shrink-0" />
                      <span>
                        {maintenanceStatus ||
                          `Ready — ${selectedPrinter.name} (${selectedPrinter.location}). Hardware maintenance commands execute on the OS printer driver.`}
                      </span>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Bottom Action Bar: OK | Cancel | Help */}
            <div className="px-2.5 pb-2.5 pt-1 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={applyPrinterProperties}
                className={`min-w-[74px] h-[24px] px-4 border text-[11.5px] cursor-pointer ${
                  isDark
                    ? 'bg-[#3e424c] hover:bg-[#4b5160] border-[#38bdf8] text-white'
                    : 'bg-[#e1e1e1] hover:bg-[#d5e4f3] border-[#0078d7] text-black'
                }`}
              >
                OK
              </button>
              <button
                type="button"
                onClick={() => {
                  setPropsSubModal(null);
                  setShowPrinterProps(false);
                }}
                className={`min-w-[74px] h-[24px] px-4 border text-[11.5px] cursor-pointer ${btnCls}`}
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => setPropsSubModal('help')}
                className={`min-w-[74px] h-[24px] px-4 border text-[11.5px] cursor-pointer ${btnCls}`}
              >
                Help
              </button>
            </div>

            {/* Inline Sub-Overlays inside Printer Properties */}
            {propsSubModal && (
              <div
                className="absolute inset-0 bg-black/25 flex items-center justify-center p-4 z-20"
                onMouseDown={(e) => {
                  if (e.target === e.currentTarget) setPropsSubModal(null);
                }}
              >
                <div className={`w-[360px] max-w-full border shadow-xl flex flex-col ${shellBg}`}>
                  <div
                    className={`h-[26px] px-2.5 flex items-center justify-between text-[11.5px] font-medium border-b ${
                      isDark ? 'bg-[#26282e] border-[#434752]' : 'bg-white border-[#dfdfdf]'
                    }`}
                  >
                    <span>
                      {propsSubModal === 'presets' && 'Add/Remove Presets'}
                      {propsSubModal === 'ink' && `${selectedPrinter.name} — Ink Level`}
                      {propsSubModal === 'duplex' && '2-Sided Printing Settings'}
                      {propsSubModal === 'pageorder' && 'Multi-Page Order'}
                      {propsSubModal === 'show_settings' && 'Current Settings Summary'}
                      {propsSubModal === 'help' && 'Printer Properties Help'}
                    </span>
                    <button
                      type="button"
                      onClick={() => setPropsSubModal(null)}
                      className="cursor-pointer opacity-75 hover:opacity-100"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="p-3 text-[11.5px] space-y-2.5">
                    {propsSubModal === 'presets' && (
                      <>
                        <div className="flex gap-1.5">
                          <input
                            type="text"
                            placeholder="New preset name..."
                            value={newPresetName}
                            onChange={(e) => setNewPresetName(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') saveCustomPrinterPreset();
                            }}
                            className={`flex-1 h-[22px] px-1.5 border outline-none ${inputCls}`}
                          />
                          <button
                            type="button"
                            onClick={saveCustomPrinterPreset}
                            className={`h-[22px] px-3 border text-[11px] cursor-pointer ${btnCls}`}
                          >
                            Save
                          </button>
                        </div>
                        <div
                          className={`border max-h-[140px] overflow-y-auto divide-y ${
                            isDark ? 'border-[#4b505c] divide-[#3b3f4a]' : 'border-[#b9bcc2] divide-[#eee]'
                          }`}
                        >
                          {printerPresets.map((pr) => (
                            <div key={pr.id} className="px-2 py-1 flex items-center justify-between gap-2 text-[11px]">
                              <span className="truncate">{pr.name}</span>
                              {!pr.builtin ? (
                                <button
                                  type="button"
                                  onClick={() => deletePrinterPreset(pr.id)}
                                  className="text-red-500 hover:underline cursor-pointer shrink-0"
                                >
                                  Delete
                                </button>
                              ) : (
                                <span className="text-[10px] opacity-55 shrink-0">Default</span>
                              )}
                            </div>
                          ))}
                        </div>
                      </>
                    )}

                    {propsSubModal === 'ink' && (
                      <div className="space-y-2">
                        <div className="text-[11px] opacity-80">
                          Estimated ink indicator (live hardware telemetry requires the OS printer utility).
                        </div>
                        {(selectedPrinter.name.toLowerCase().includes('m205')
                          ? [{ name: 'Black (BK)', pct: 72, color: '#1f2937' }]
                          : [
                              { name: 'Black (BK)', pct: 78, color: '#1f2937' },
                              { name: 'Cyan (C)', pct: 64, color: '#06b6d4' },
                              { name: 'Magenta (M)', pct: 52, color: '#ec4899' },
                              { name: 'Yellow (Y)', pct: 81, color: '#eab308' },
                            ]
                        ).map((tank) => (
                          <div key={tank.name} className="space-y-0.5">
                            <div className="flex justify-between text-[11px]">
                              <span>{tank.name}</span>
                              <span className="tabular-nums">{tank.pct}%</span>
                            </div>
                            <div className={`h-3.5 border ${isDark ? 'bg-[#1f2228] border-[#525866]' : 'bg-[#f1f3f5] border-[#a0a5ad]'}`}>
                              <div className="h-full" style={{ width: `${tank.pct}%`, backgroundColor: tank.color }} />
                            </div>
                          </div>
                        ))}
                      </div>
                    )}

                    {propsSubModal === 'duplex' && (
                      <div className="space-y-2">
                        <div className="font-medium text-[11px]">Binding Edge</div>
                        <label className="flex items-center gap-2 cursor-pointer">
                          <input
                            type="radio"
                            name="duplexEdge"
                            checked={draftPrinterProps.duplex !== 'short'}
                            onChange={() => setDraftPrinterProps((p) => ({ ...p, duplex: 'long' }))}
                          />
                          <span>Flip on Long Edge (Booklet / Standard)</span>
                        </label>
                        <label className="flex items-center gap-2 cursor-pointer">
                          <input
                            type="radio"
                            name="duplexEdge"
                            checked={draftPrinterProps.duplex === 'short'}
                            onChange={() => setDraftPrinterProps((p) => ({ ...p, duplex: 'short' }))}
                          />
                          <span>Flip on Short Edge (Top-bound / Notepad)</span>
                        </label>
                      </div>
                    )}

                    {propsSubModal === 'pageorder' && (
                      <div className="space-y-1.5">
                        {(
                          [
                            ['left_right_top_bottom', 'Left to right, top to bottom'],
                            ['right_left_top_bottom', 'Right to left, top to bottom'],
                            ['top_bottom_left_right', 'Top to bottom, left to right'],
                            ['top_bottom_right_left', 'Top to bottom, right to left'],
                          ] as const
                        ).map(([val, label]) => (
                          <label key={val} className="flex items-center gap-2 cursor-pointer">
                            <input
                              type="radio"
                              name="mpOrder"
                              checked={draftPrinterProps.multiPageOrder === val}
                              onChange={() => setDraftPrinterProps((p) => ({ ...p, multiPageOrder: val }))}
                            />
                            <span>{label}</span>
                          </label>
                        ))}
                      </div>
                    )}

                    {propsSubModal === 'show_settings' && (
                      <div className={`border p-2 space-y-1 text-[11px] font-mono ${paneBg}`}>
                        <div>Printer: {selectedPrinter.name}</div>
                        <div>
                          Document Size:{' '}
                          {draftPrinterProps.paperSize === 'document'
                            ? 'Match Document'
                            : draftPrinterProps.paperSize === 'custom'
                            ? `${draftPrinterProps.customWmm} x ${draftPrinterProps.customHmm} mm`
                            : PAPER_SIZE_DIMS_MM[draftPrinterProps.paperSize].label}
                        </div>
                        <div>Orientation: {draftPropOrientation === 'landscape' ? 'Landscape' : 'Portrait'}</div>
                        <div>Paper Type: {draftPrinterProps.mediaType}</div>
                        <div>
                          Quality: {draftPrinterProps.quality} ({draftPrinterProps.qualityDpi} dpi)
                        </div>
                        <div>2-Sided: {draftPrinterProps.twoSided ? `On (${draftPrinterProps.duplex})` : 'Off'}</div>
                        <div>Multi-Page: {draftPrinterProps.multiPage}</div>
                        <div>
                          Copies: {draftPropCopies} (Collate: {draftPropCollate ? 'On' : 'Off'}, Reverse:{' '}
                          {draftPrinterProps.reverseOrder ? 'On' : 'Off'})
                        </div>
                        <div>Color: {draftPropOutputColor === 'grayscale' ? 'Grayscale' : 'Color'}</div>
                      </div>
                    )}

                    {propsSubModal === 'help' && (
                      <p className="text-[11px] leading-relaxed">
                        Configure Document Size, Orientation, Paper Type, Quality, 2-Sided, Multi-Page, and Copies here.
                        Clicking <strong>OK</strong> applies your selections directly to the NuraDRAW Print dialog and
                        live preview. Because web browsers cannot open native Windows printer driver popups directly,
                        click <strong>Print</strong> afterwards to access any extra hardware driver options.
                      </p>
                    )}

                    <div className="flex justify-end pt-1">
                      <button
                        type="button"
                        onClick={() => setPropsSubModal(null)}
                        className={`min-w-[64px] h-[23px] px-3 border text-[11px] cursor-pointer ${btnCls}`}
                      >
                        Close
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {printPortalNode}
    </>
  );
};
