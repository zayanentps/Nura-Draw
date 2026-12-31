import React, { useState, useEffect, useRef, useCallback } from 'react';
import * as fabric from 'fabric';
import {
  ToolType,
  PageConfig,
  PropertyState,
  CollaboratorUser,
  ThemeMode,
  SnapConfig,
  CurveActionType,
  CurveEditState,
  ViewQualityMode,
  DocumentPaletteSwatch,
  DimensionConfig,
  DimensionData,
  CropToolsConfig,
  CropActionType,
  ZoomPresetMode,
  SymmetryConfig,
  ParametricState,
  GeometricConstraintType,
  DimConstraintKind,
  DimAnchorRef,
  DimensionalConstraint,
  ParamPickMode,
  SmartFillConfig,
  PendingImportItem,
  ImportPlacementSpec,
} from './types';
import { socketService } from './services/socketService';
import { NuraTopPanel } from './components/NuraTopPanel';
import { Toolbox } from './components/Toolbox';
import { NuraCanvas } from './components/NuraCanvas';
import { MultipageSpreadView } from './components/MultipageSpreadView';
import { ColorPalette } from './components/ColorPalette';
import { DocumentPaletteBar } from './components/DocumentPaletteBar';
import { PaletteEditorModal } from './components/PaletteEditorModal';
import { StatusBar } from './components/StatusBar';
import {
  DockersSidebar,
  DockerId,
  DEFAULT_OPEN_DOCKERS,
  isValidDockerId,
} from './components/dockers/DockersSidebar';
import { ExportModal } from './components/ExportModal';
import { SettingsModal, type SettingsTabId } from './components/SettingsModal';
import { NuraUserGuideModal, type GuideSectionId } from './components/NuraUserGuideModal';
import { TextOpenTypePopup, type ActiveTextSelectionInfo } from './components/TextOpenTypePopup';
import {
  applyTextScriptAction,
  computeTextSelectionAnchor,
  getSelectionScriptMode,
  hasCharacterStyleOverrides,
  type TextScriptAction,
} from './utils/textScriptFormat';
import { PageSetupModal } from './components/PageSetupModal';
import {
  DEFAULT_DISTORT_PARAMS,
  applyLiveDistortion,
  bakeDistortionForStack,
  clearDistortionFromObject,
  type DistortParams,
} from './utils/distortEngine';
import type { DistortActionPatch } from './components/DistortPropertyBar';
import type { EnvelopeActionPatch } from './components/EnvelopePropertyBar';
import type { TransparencyActionPatch } from './components/TransparencyPropertyBar';
import {
  DEFAULT_TRANSPARENCY_PARAMS,
  applyTransparencyToObject,
  clearTransparencyFromObject,
  extractTransparencyParams,
  type TransparencyParams,
} from './utils/transparencyEngine';
import {
  DEFAULT_INTERACTIVE_FILL_CONFIG,
  applyInteractiveFillToTarget,
  type InteractiveFillConfig,
} from './utils/interactiveFillEngine';
import { importFromJSON, extractImportObjectFromFile, exportAsSVG, exportAsPNG, exportAsPDF, exportAsNDR, exportAsDWG } from './utils/exportUtils';
import {
  writeSelectionToSystemClipboard,
  readExternalClipboardFromDataTransfer,
  readExternalClipboardViaAsyncApi,
  placeParsedClipboardContentOnCanvas,
  type ParsedClipboardContent,
} from './utils/clipboardBridge';
import { syncObjectEndpointControls } from './utils/lineEndpointControls';
import { PdfImportModal } from './components/PdfImportModal';
import {
  extractPdfImportPlacementObject,
  inspectPdfFile,
  isPdfFile,
  type PdfDocumentInspectResult,
  type PdfImportMode,
} from './utils/pdfImportEngine';
import {
  isDesktopApp,
  registerDesktopFileOpenHandler,
  syncDesktopDirtyState,
  syncDesktopWindowTitle,
} from './utils/desktopBridge';
import { pxToUnit, UNITS_DATA, parseMeasurementToPx } from './utils/units';
import { separateObjectToCmykPlates } from './utils/cmykSeparation';
import {
  disableObjectCaching,
  ensureObjectId,
  getObjectLabel,
  alignObjects,
  distributeObjects,
  AlignMode,
  AlignTarget,
  DistributeMode,
  updateDimensionGroup,
  getObjectAnchorCoords,
  setObjectAnchorPosition,
  resizeObjectWithOrigin,
  rotateObjectWithOrigin,
  flipObjectWithOrigin,
} from './utils/canvasHelpers';
import {
  breakApartTextObject,
  computeSmartDuplicateOffset,
  getTargetObjectIds,
  updateSmartDuplicateFromTransform,
  type SmartDuplicateSession,
} from './utils/textBreakApart';
import { convertObjectToCurves } from './utils/curveEngine';
import { convertToEditableText } from './utils/textToCurves';
import {
  executeShapeOperation,
  breakApartCombinedPath,
  canShapeSelection,
  ShapeOperation,
} from './utils/shapingEngine';
import {
  getSymmetryTransforms,
  cloneAndTransformSymmetryObject,
  transformSymmetryConfigByGroup,
} from './utils/symmetryEngine';
import { formatCmykComponents, normalizeHex, resolveColorName } from './utils/colorConversion';
import { IconFitTextToPath, IconPowerClip, IconSymmetryCreate } from './components/NuraTopPanelIcons';
import { TextToolsModals, TextDialogKind } from './components/TextToolsModals';
import { FitTextToPathModal } from './components/FitTextToPathModal';
import { MacrosModal } from './components/MacrosModal';
import {
  MacroDialogId,
  generateColorSwatchSheetOnCanvas,
  runCleanupMacro,
} from './utils/macroEngine';
import type { EffectDialogState } from './components/EffectToolsModal';
import { runInstantAdjustEffect } from './components/AdjustEffectModal';
import {
  CustomShortcutMap,
  DEFAULT_SHORTCUTS,
  getEffectiveShortcut,
  isShortcutCustomized,
  loadCustomShortcuts,
  matchesShortcutCombo,
} from './utils/shortcutsEngine';
import type { AdjustEffectId } from './utils/adjustEngine';
import {
  HISTORY_MAX_BYTES,
  HISTORY_MAX_STEPS,
  HISTORY_MIN_STEPS,
  estimateStringBytes,
} from './utils/canvasLimits';
import { BitmapToolsModal, BitmapToolModalState } from './components/BitmapToolsModal';
import {
  removeJpegArtifactsOnObject,
  convertObjectBitmapMode,
  inflateObjectBitmap,
  cropBitmapToOpaqueBounds,
  traceObjectAndPlaceOnCanvas,
  type BitmapColorModeId,
} from './utils/bitmapEngine';
import { QrCodeModal } from './components/QrCodeModal';
import { RandomFillerModal } from './components/RandomFillerModal';
import { NotchToolModal } from './components/NotchToolModal';
import { FountainFillModal } from './components/FountainFillModal';
import { OutlineColorModal } from './components/OutlineColorModal';
import { MetallicTextModal } from './components/MetallicTextModal';
import {
  METALLIC_PRESETS,
  applyMetallicEffectToSelection,
  getPresetDefaultConfig,
  removeMetallicEffectFromSelection,
} from './utils/metallicEffect';
import { Studio3DWorkspace, Studio3DWorkspaceHandle } from './components/Studio3DWorkspace';
import type {
  Camera3DPreset,
  Custom3DTrayItem,
  Material3DConfig,
  MaterialPresetId,
  ModifierItem,
  ModifierType,
  Primitive3DKind,
  Ribbon3DPopoverId,
  Studio3DRibbonState,
  TransformGizmoMode,
} from './types/three3d';
import { ParametersManagerModal } from './components/ParametersManagerModal';
import {
  EMPTY_PARAMETRIC_STATE,
  solveParametricSystem,
  createDimConstraint,
  createDimConstraintFromPoints,
  createGeomConstraint,
  autoConstrainObjects,
  pruneOrphanedConstraints,
  evaluateParametricExpressions,
} from './utils/parametricEngine';
import {
  ProjectTimerWindow,
  ProjectTimerState,
  formatDurationHMS,
} from './components/ProjectTimerWindow';
import {
  buildTextOnPathGroup,
  isPathTargetObject,
  isTextObject,
  isTextOnPathObject,
  reflowTextOnPathGroup,
  straightenTextOnPathToIText,
} from './utils/fitTextToPath';
import {
  applyShadowToTarget,
  extractTargetShadowForUi,
  formatShadowRgba,
  getShadowMetrics,
  polarToOffset,
} from './utils/shadowHelpers';
import {
  ContourDirection,
  DEFAULT_CONTOUR_PARAMS,
  applyContourParamsToTarget,
  extractTargetContourForUi,
  removeContourFromTarget,
  resolveContourParent,
} from './utils/contourHelpers';
import {
  BlendColorMode,
  DEFAULT_BLEND_PARAMS,
  applyBlendBetweenObjects,
  removeBlendByObject,
  resolveBlendGroup,
} from './utils/blendHelpers';
import {
  ExtrudeColorMode,
  ExtrudeType,
  DEFAULT_EXTRUDE_PARAMS,
  applyExtrudeParamsToTarget,
  extractTargetExtrudeForUi,
  removeExtrudeFromTarget,
  resolveExtrudeParent,
} from './utils/extrudeHelpers';
import {
  EnvelopeMode,
  DEFAULT_ENVELOPE_MODE,
  applyEnvelopeCageToTarget,
  applyEnvelopePresetToTarget,
  clearEnvelopeFromTarget,
  extractOrInitEnvelopeConfig,
  resetEnvelopeOnTarget,
} from './utils/envelopeHelpers';
import {
  BlockShadowParams,
  DEFAULT_BLOCK_SHADOW_PARAMS,
  applyBlockShadowParamsToTarget,
  extractTargetBlockShadowForUi,
  removeBlockShadowFromTarget,
  resolveBlockShadowParent,
} from './utils/blockShadowHelpers';
import { extractColorsFromImageElement } from './utils/imageColorExtractor';
import { PrintMergeWizardModal } from './components/PrintMergeWizardModal';
import { PrintMergeToolbar } from './components/PrintMergeToolbar';
import { PrintDialogModal } from './components/PrintDialogModal';
import {
  PrintMergeDataset,
  PrintMergeFieldType,
  generateMergedPagesJson,
  renderPageJsonsToDataUrls,
  renderLiveCanvasToPageDataUrl,
  countPrintMergeFieldsOnCanvas,
  getActiveMergeRecords,
} from './utils/printMergeEngine';
import { DEFAULT_QR_CONFIG, buildQrFabricGroup } from './utils/qrCodeBuilder';

interface DocTabSnapshot {
  documentName: string;
  pages: PageConfig[];
  activePageIndex: number;
  pageCanvases: Record<number, string>;
  parametricState: ParametricState;
  activePageJson: string;
}

const EMPTY_DOCUMENT_PALETTE: DocumentPaletteSwatch[] = [];

export default function App() {
  // Document metadata & pages (Exact match with TraceDraw image_2b0a935b.png)
  const [documentName, setDocumentName] = useState<string>('Untitled-1');
  const [docTabs, setDocTabs] = useState<string[]>(['Untitled-1']);
  const [activeDocTab, setActiveDocTab] = useState<string>('Untitled-1');
  const [showWelcomeScreen, setShowWelcomeScreen] = useState<boolean>(true);
  const [is3DTabOpen, setIs3DTabOpen] = useState<boolean>(true);
  const [show3DModelingTab, setShow3DModelingTab] = useState<boolean>(false);
  const [hasOpened3DTab, setHasOpened3DTab] = useState<boolean>(false);
  const [active3DRibbonPopover, setActive3DRibbonPopover] = useState<Ribbon3DPopoverId>(null);
  const [openMaterialEditorSignal, setOpenMaterialEditorSignal] = useState<number>(0);
  const [studio3DState, setStudio3DState] = useState<Studio3DRibbonState>({
    sceneObjects: [],
    selectedObjectId: null,
    gizmoMode: 'translate',
    transformSpace: 'world',
    snapEnabled: false,
    wireOverlay: false,
    webglError: null,
  });
  const studio3DRef = useRef<Studio3DWorkspaceHandle | null>(null);
  const pending3DActionRef = useRef<{
    action: 'open' | 'section' | 'primitive' | 'modifier' | 'material' | 'extrude_2d';
    payload?: string;
  } | null>(null);

  const [pages, setPages] = useState<PageConfig[]>([
    {
      name: 'Page 1',
      width: 794,
      height: 1123,
      preset: 'A4',
      orientation: 'portrait',
      units: 'mm',
      backgroundColor: '#ffffff',
      bleed: 0,
      showBleed: false,
      showPageBorder: true,
      dpi: 96,
      nudgeDistance: (96 / 25.4) * 0.1, // 0.1 mm default
      autofitMargin: 0, // 0.0 mm default
    },
  ]);
  const [activePageIndex, setActivePageIndex] = useState<number>(0);
  const pageConfig = pages[activePageIndex] || pages[0];

  // Canvas and active tool
  const [canvas, setCanvas] = useState<fabric.Canvas | null>(null);
  const [activeTool, setActiveTool] = useState<ToolType>('pick');
  const handleSelectTool = useCallback(
    (nextTool: ToolType) => {
      if (canvas) {
        const activeObj = canvas.getActiveObject() as any;
        if (activeObj && activeObj.isEditing && nextTool !== 'text') {
          if (typeof activeObj.exitEditing === 'function') {
            activeObj.exitEditing();
          }
          const isLocked = !!activeObj.isLocked;
          activeObj.set({
            selectable: true,
            evented: true,
            hasControls: !isLocked,
            hasBorders: true,
          });
          activeObj.setCoords();
          canvas.setActiveObject(activeObj);
          setSelectedObject(activeObj);
          canvas.requestRenderAll();
        }
      }
      setActiveTool(nextTool);
    },
    [canvas]
  );
  const [dimensionConfig, setDimensionConfig] = useState<DimensionConfig>({
    precision: 2,
    unit: 'auto',
    showUnit: true,
    style: 'arrows',
    textPosition: 'above',
    fontSize: 13,
    fontFamily: 'Montserrat',
    fontWeight: 'bold',
    fontStyle: 'normal',
    textColor: '#000000',
  });

  // Colors & Per-Document Palette
  const [currentFill, setCurrentFill] = useState<string>('transparent');
  const [currentStroke, setCurrentStroke] = useState<string>('#000000');
  const [docPalettes, setDocPalettes] = useState<Record<string, DocumentPaletteSwatch[]>>({});
  const [showPaletteEditor, setShowPaletteEditor] = useState<boolean>(false);
  const [paletteEditorSelectedIndex, setPaletteEditorSelectedIndex] = useState<number>(0);

  const currentDocumentPalette = docPalettes[activeDocTab] || EMPTY_DOCUMENT_PALETTE;

  const recordDocumentColor = useCallback(
    (rawColor: string) => {
      const hex = normalizeHex(rawColor);
      if (!hex) return;
      setDocPalettes((prev) => {
        const list = prev[activeDocTab] || [];
        if (list.some((sw) => sw.hex.toLowerCase() === hex)) {
          return prev;
        }
        const nextSwatch: DocumentPaletteSwatch = {
          id: `doc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          name: resolveColorName(hex),
          hex,
          treatAs: 'Process',
          cmyk: formatCmykComponents(hex),
        };
        return {
          ...prev,
          [activeDocTab]: [...list, nextSwatch],
        };
      });
    },
    [activeDocTab]
  );

  const handleOpenPaletteEditor = useCallback((selectedIndex = 0) => {
    setPaletteEditorSelectedIndex(selectedIndex);
    setShowPaletteEditor(true);
  }, []);

  const handleSaveDocumentPalette = useCallback(
    (updatedSwatches: DocumentPaletteSwatch[]) => {
      setDocPalettes((prev) => ({
        ...prev,
        [activeDocTab]: updatedSwatches,
      }));
    },
    [activeDocTab]
  );

  // Selected object and properties
  const [selectedObject, setSelectedObject] = useState<fabric.FabricObject | null>(null);
  const [objectOrigin, setObjectOrigin] = useState<number>(4);
  const objectOriginRef = useRef<number>(4);
  objectOriginRef.current = objectOrigin;

  const [properties, setProperties] = useState<PropertyState>({
    x: 0,
    y: 0,
    width: 0,
    height: 0,
    angle: 0,
    fill: 'transparent',
    stroke: '#000000',
    strokeWidth: 0.25,
    strokeDashArray: [],
    opacity: 1,
    rx: 0,
    ry: 0,
    fontFamily: 'Montserrat',
    fontSize: 24,
    fontWeight: 'normal',
    fontStyle: 'normal',
    underline: false,
    textAlign: 'left',
    shadowColor: 'rgba(0,0,0,0.4)',
    shadowBlur: 10,
    shadowOffsetX: 5,
    shadowOffsetY: 5,
  });

  // View state
  const [zoomLevel, setZoomLevel] = useState<number>(0.85);
  const [showGrid, setShowGrid] = useState<boolean>(false);
  const [showRulers, setShowRulers] = useState<boolean>(true);
  const [cursorPos, setCursorPos] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [viewQualityMode, setViewQualityMode] = useState<ViewQualityMode>('enhanced');
  const [fullScreenPreviewUrl, setFullScreenPreviewUrl] = useState<string | null>(null);
  const [fullScreenPreviewLabel, setFullScreenPreviewLabel] = useState<string>('');
  const [multipageView, setMultipageView] = useState<boolean>(false);
  const [pageThumbnails, setPageThumbnails] = useState<Record<number, string>>({});
  const [hasCanvasObjects, setHasCanvasObjects] = useState<boolean>(false);
  const [proofColors, setProofColors] = useState<boolean>(false);
  const [simulateOverprints, setSimulateOverprints] = useState<boolean>(false);
  const [rasterizeComplexEffects, setRasterizeComplexEffects] = useState<boolean>(false);
  const [showPrintableArea, setShowPrintableArea] = useState<boolean>(false);
  const [showBaselineGrid, setShowBaselineGrid] = useState<boolean>(false);
  const [showGuidelines, setShowGuidelines] = useState<boolean>(true);
  const [showAlignmentGuides, setShowAlignmentGuides] = useState<boolean>(true);
  const [showDynamicGuides, setShowDynamicGuides] = useState<boolean>(true);
  const [showDocNavigator, setShowDocNavigator] = useState<boolean>(true);
  const [showScrollbars, setShowScrollbars] = useState<boolean>(true);

  // NuraDraw Snapping state (Page, Objects, Document Grid, AutoCAD Ortho)
  const [snapConfig, setSnapConfig] = useState<SnapConfig>({
    enabled: true,
    snapToGrid: false,
    snapToBaselineGrid: false,
    snapToGuidelines: true,
    snapToObjects: true,
    snapToPage: true,
    orthoMode: false,
    gridSize: 20,
    snapThreshold: 14,
  });

  const handleUpdateSnapConfig = (partial: Partial<SnapConfig>) => {
    setSnapConfig((prev) => ({ ...prev, ...partial }));
  };

  // Theme & Appearance state
  const [theme, setTheme] = useState<ThemeMode>(() => {
    return (localStorage.getItem('nuradraw_theme') as ThemeMode) || 'light';
  });
  const [workspaceBg, setWorkspaceBg] = useState<string>(() => {
    const saved = localStorage.getItem('nuradraw_workspace_bg');
    const savedTheme = (localStorage.getItem('nuradraw_theme') as ThemeMode) || 'light';
    if (savedTheme === 'dark' && (!saved || saved === '#1f2226' || saved === '#3f4248' || saved === '#ede7dc' || saved === '#e9eaed' || saved === '#060A13' || saved === '#E2E8F0')) {
      return '#060A12';
    }
    if (savedTheme === 'light' && (!saved || saved === '#e9eaed' || saved === '#ede7dc' || saved === '#060A13' || saved === '#060A12')) {
      return '#E2E8F0';
    }
    return saved || (savedTheme === 'dark' ? '#060A12' : '#E2E8F0');
  });
  const [showSettingsModal, setShowSettingsModal] = useState<boolean>(false);
  const [settingsInitialTab, setSettingsInitialTab] = useState<SettingsTabId>('appearance');
  const [showUserGuideModal, setShowUserGuideModal] = useState<boolean>(false);
  const [userGuideSection, setUserGuideSection] = useState<GuideSectionId>('getting_started');
  const openUserGuide = useCallback((section: GuideSectionId = 'getting_started') => {
    setUserGuideSection(section);
    setShowUserGuideModal(true);
  }, []);
  const [textOpenTypeInfo, setTextOpenTypeInfo] = useState<ActiveTextSelectionInfo | null>(null);
  const [showTextOpenTypeMenu, setShowTextOpenTypeMenu] = useState<boolean>(false);
  const textOpenTypeTargetRef = useRef<fabric.IText | fabric.Textbox | null>(null);
  const [distortParams, setDistortParams] = useState<DistortParams>(DEFAULT_DISTORT_PARAMS);
  const [hasCopiedDistort, setHasCopiedDistort] = useState<boolean>(false);
  const copiedDistortRef = useRef<DistortParams | null>(null);
  const [hasCopiedEnvelope, setHasCopiedEnvelope] = useState<boolean>(false);
  const copiedEnvelopeRef = useRef<{ mode: EnvelopeMode; normCage: any } | null>(null);
  const [transparencyParams, setTransparencyParams] = useState<TransparencyParams>(DEFAULT_TRANSPARENCY_PARAMS);
  const [hasCopiedTransparency, setHasCopiedTransparency] = useState<boolean>(false);
  const copiedTransparencyRef = useRef<TransparencyParams | null>(null);
  const [interactiveFillConfig, setInteractiveFillConfig] = useState<InteractiveFillConfig>(
    DEFAULT_INTERACTIVE_FILL_CONFIG
  );
  const [customShortcuts, setCustomShortcuts] = useState<CustomShortcutMap>(() => loadCustomShortcuts());
  const customShortcutsRef = useRef<CustomShortcutMap>(customShortcuts);
  customShortcutsRef.current = customShortcuts;
  const openSettings = useCallback((tab: SettingsTabId = 'appearance') => {
    setSettingsInitialTab(tab);
    setShowSettingsModal(true);
  }, []);
  const [showPageSetupModal, setShowPageSetupModal] = useState<boolean>(false);
  const [pageSetupTab, setPageSetupTab] = useState<'size' | 'orientation' | 'units' | 'bleed' | 'background'>('size');
  const openPageSetup = useCallback((tab: 'size' | 'orientation' | 'units' | 'bleed' | 'background' = 'size') => {
    setPageSetupTab(tab);
    setShowPageSetupModal(true);
  }, []);

  const handleThemeChange = (newTheme: ThemeMode) => {
    setTheme(newTheme);
    localStorage.setItem('nuradraw_theme', newTheme);
    if (newTheme === 'dark' && (workspaceBg === '#e9eaed' || workspaceBg === '#ede7dc' || workspaceBg === '#E2E8F0' || workspaceBg === '#3f4248' || workspaceBg === '#1f2226' || workspaceBg === '#060A13')) {
      setWorkspaceBg('#060A12');
      localStorage.setItem('nuradraw_workspace_bg', '#060A12');
    } else if (newTheme === 'light' && (workspaceBg === '#3f4248' || workspaceBg === '#060A13' || workspaceBg === '#060A12' || workspaceBg === '#1f2226' || workspaceBg === '#e9eaed' || workspaceBg === '#ede7dc')) {
      setWorkspaceBg('#E2E8F0');
      localStorage.setItem('nuradraw_workspace_bg', '#E2E8F0');
    }
  };

  const handleWorkspaceBgChange = (color: string) => {
    setWorkspaceBg(color);
    localStorage.setItem('nuradraw_workspace_bg', color);
  };

  // Dockers state - persisted list of pinned tabs in sidebar + currently expanded docker
  const [openDockers, setOpenDockers] = useState<DockerId[]>(() => {
    try {
      const raw = localStorage.getItem('nuradraw_open_dockers');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          const valid = parsed.filter((id): id is DockerId => typeof id === 'string' && isValidDockerId(id));
          if (valid.length > 0) return Array.from(new Set(valid));
        }
      }
    } catch {
      // Ignore malformed storage
    }
    return DEFAULT_OPEN_DOCKERS;
  });

  const [activeDocker, setActiveDocker] = useState<DockerId | null>(() => {
    try {
      const raw = localStorage.getItem('nuradraw_active_docker');
      if (raw === '__collapsed__') return null;
      if (raw && isValidDockerId(raw)) return raw;
    } catch {
      // Ignore storage error
    }
    return 'objects';
  });

  useEffect(() => {
    try {
      localStorage.setItem('nuradraw_open_dockers', JSON.stringify(openDockers));
    } catch {
      // Ignore quota errors
    }
  }, [openDockers]);

  useEffect(() => {
    try {
      localStorage.setItem('nuradraw_active_docker', activeDocker === null ? '__collapsed__' : activeDocker);
    } catch {
      // Ignore quota errors
    }
  }, [activeDocker]);

  // Keep activeDocker in openDockers if somehow opened outside the add helper
  useEffect(() => {
    if (activeDocker && !openDockers.includes(activeDocker)) {
      setOpenDockers((prev) => (prev.includes(activeDocker) ? prev : [...prev, activeDocker]));
    }
  }, [activeDocker, openDockers]);

  const openOrFocusDocker = useCallback((id: DockerId) => {
    setOpenDockers((prev) => (prev.includes(id) ? prev : [...prev, id]));
    setActiveDocker(id);
  }, []);

  const toggleDockerById = useCallback((id: DockerId) => {
    setOpenDockers((prev) => (prev.includes(id) ? prev : [...prev, id]));
    setActiveDocker((prev) => (prev === id ? null : id));
  }, []);

  const openDockersRef = useRef<DockerId[]>(openDockers);
  openDockersRef.current = openDockers;

  const closeDockerById = useCallback((id: DockerId) => {
    const prev = openDockersRef.current;
    const idx = prev.indexOf(id);
    if (idx === -1) return;
    const next = prev.filter((d) => d !== id);
    openDockersRef.current = next;
    setOpenDockers(next);
    setActiveDocker((cur) => {
      if (cur !== id) return cur;
      if (next.length === 0) return null;
      return next[Math.min(idx, next.length - 1)];
    });
  }, []);

  const resetDockers = useCallback(() => {
    setOpenDockers(DEFAULT_OPEN_DOCKERS);
    setActiveDocker('objects');
  }, []);

  const activeDockers = openDockers;

  // 3D Tray (persistent bridge from 2D designs -> 3D Custom Materials)
  const [tray3DItems, setTray3DItems] = useState<Custom3DTrayItem[]>(() => {
    try {
      const raw = localStorage.getItem('nuradraw_3d_tray');
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });
  const pendingCustomTrayItemRef = useRef<Custom3DTrayItem | null>(null);
  const trayStorageWarnedRef = useRef<boolean>(false);

  useEffect(() => {
    try {
      localStorage.setItem('nuradraw_3d_tray', JSON.stringify(tray3DItems));
      trayStorageWarnedRef.current = false;
    } catch {
      if (!trayStorageWarnedRef.current) {
        trayStorageWarnedRef.current = true;
        console.warn('3D Tray storage quota reached; newest items remain in memory for this session.');
      }
    }
  }, [tray3DItems]);

  // Export Modal
  const [showExportModal, setShowExportModal] = useState<boolean>(false);
  const [exportDefaultFormat, setExportDefaultFormat] = useState<'ndr' | 'dwg' | 'svg' | 'pdf' | 'png' | 'json'>('ndr');
  const [exportDialogMode, setExportDialogMode] = useState<'save' | 'export'>('save');
  const [showRandomFillerModal, setShowRandomFillerModal] = useState<boolean>(false);
  const [parametricState, setParametricState] = useState<ParametricState>(EMPTY_PARAMETRIC_STATE);
  const parametricStateRef = useRef<ParametricState>(parametricState);
  parametricStateRef.current = parametricState;
  const isSolvingParametricRef = useRef<boolean>(false);
  const [showParametersManager, setShowParametersManager] = useState<boolean>(false);
  const [paramPickMode, setParamPickMode] = useState<ParamPickMode>('auto');

  // Text Menu State & Dialogs
  const [activeTextDialog, setActiveTextDialog] = useState<TextDialogKind>(null);
  const [showMetallicModal, setShowMetallicModal] = useState<boolean>(false);
  const [metallicInitialPreset, setMetallicInitialPreset] = useState<
    import('./types').MetallicPresetId | null
  >(null);
  const [showNonPrintingChars, setShowNonPrintingChars] = useState<boolean>(false);
  const [useHyphenation, setUseHyphenation] = useState<boolean>(false);
  const [showTextFrames, setShowTextFrames] = useState<boolean>(false);

  // Effects & Bitmap Menu Dialog State
  const [activeEffectDialog, setActiveEffectDialog] = useState<EffectDialogState>(null);
  const [activeAdjustEffect, setActiveAdjustEffect] = useState<AdjustEffectId | null>(null);
  const [activeBitmapDialog, setActiveBitmapDialog] = useState<BitmapToolModalState>(null);

  // File Menu Modals & Persistence State (Templates, Cloud, Print Preview, Print Merge, Recent Files, Save/Revert)
  const [showTemplateModal, setShowTemplateModal] = useState<boolean>(false);
  const [showCloudModal, setShowCloudModal] = useState<boolean>(false);
  const [showPrintDialogModal, setShowPrintDialogModal] = useState<boolean>(false);
  const [printPreviewImages, setPrintPreviewImages] = useState<string[]>([]);
  const [printSelectionImage, setPrintSelectionImage] = useState<string | null>(null);
  const handleOpenPrintPreviewRef = useRef<() => void>(() => {});
  const handleOpenPrintDialogRef = useRef<() => void>(() => {});
  const handleSaveDocumentRef = useRef<() => void>(() => {});
  const handleSaveAsRef = useRef<() => void>(() => {});
  const handleCloseDocumentRef = useRef<() => void>(() => {});
  const [printMergeDataset, setPrintMergeDataset] = useState<PrintMergeDataset | null>(null);
  const [showPrintMergeWizard, setShowPrintMergeWizard] = useState<boolean>(false);
  const [showPrintMergeToolbar, setShowPrintMergeToolbar] = useState<boolean>(false);
  const [isPrintMerging, setIsPrintMerging] = useState<boolean>(false);
  const docTabStatesRef = useRef<Record<string, DocTabSnapshot>>({});
  const [fileToast, setFileToast] = useState<string | null>(null);
  const [recentFiles, setRecentFiles] = useState<{ name: string; savedAt: string; data?: string }[]>(() => {
    try {
      const raw = localStorage.getItem('nuradraw_recent_files');
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed.slice(0, 10) : [];
    } catch {
      return [];
    }
  });
  const [cloudDocs, setCloudDocs] = useState<{ id: string; name: string; savedAt: string; pageConfig: PageConfig; canvasData: any }[]>(() => {
    try {
      const raw = localStorage.getItem('nuradraw_cloud_docs');
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });
  const [customTemplates, setCustomTemplates] = useState<{ id: string; name: string; pageConfig: PageConfig; canvasData: any }[]>(() => {
    try {
      const raw = localStorage.getItem('nuradraw_custom_templates');
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });
  const lastSavedSnapshotRef = useRef<string | null>(null);
  const [isDirty, setIsDirty] = useState<boolean>(false);

  useEffect(() => {
    const fileName = documentName || activeDocTab || 'Untitled-1';
    syncDesktopWindowTitle(fileName, isDirty);
    syncDesktopDirtyState(isDirty);
  }, [documentName, activeDocTab, isDirty]);

  useEffect(() => {
    if (!isDesktopApp()) return;
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (isDirty) {
        e.preventDefault();
        e.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [isDirty]);

  useEffect(() => {
    if (!canvas) return;
    const splashEl = document.getElementById('app-splash');
    if (!splashEl) return;
    const startTs = (window as any).__nuraSplashStart || Date.now();
    const elapsed = Date.now() - startTs;
    const waitMs = Math.max(0, 1200 - elapsed);
    let removeTimer: number | null = null;
    const hideTimer = window.setTimeout(() => {
      splashEl.classList.add('splash-hidden');
      removeTimer = window.setTimeout(() => {
        if (splashEl.parentNode) splashEl.parentNode.removeChild(splashEl);
      }, 380);
    }, waitMs);
    return () => {
      window.clearTimeout(hideTimer);
      if (removeTimer !== null) window.clearTimeout(removeTimer);
    };
  }, [canvas]);
  const importInputRef = useRef<HTMLInputElement | null>(null);
  const [pdfImportPrompt, setPdfImportPrompt] = useState<{
    file: File;
    inspect: PdfDocumentInspectResult;
  } | null>(null);
  const [isImportingPdf, setIsImportingPdf] = useState<boolean>(false);

  const showToast = useCallback((msg: string) => {
    setFileToast(msg);
    setTimeout(() => {
      setFileToast((prev) => (prev === msg ? null : prev));
    }, 2800);
  }, []);

  const [paletteImageDragHover, setPaletteImageDragHover] = useState<boolean>(false);
  const draggedCanvasImageRef = useRef<{
    img: fabric.FabricObject;
    startLeft: number;
    startTop: number;
  } | null>(null);

  const handleAddExtractedImageColors = useCallback(
    (rawHexes: string[]) => {
      const uniqueNormalized: string[] = [];
      const batchSeen = new Set<string>();
      for (const raw of rawHexes) {
        const hex = normalizeHex(raw);
        if (hex && !batchSeen.has(hex)) {
          batchSeen.add(hex);
          uniqueNormalized.push(hex);
        }
      }

      if (uniqueNormalized.length === 0) {
        showToast('Could not extract colors from dropped image');
        return;
      }

      const existingSet = new Set(
        (docPalettes[activeDocTab] || []).map((sw) => sw.hex.toLowerCase())
      );
      const newHexes = uniqueNormalized.filter((hex) => !existingSet.has(hex.toLowerCase()));

      if (newHexes.length === 0) {
        showToast(`All ${uniqueNormalized.length} image colors are already in Document Palette`);
        return;
      }

      const now = Date.now();
      const addedSwatches: DocumentPaletteSwatch[] = newHexes.map((hex, idx) => ({
        id: `doc-img-${now}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
        name: resolveColorName(hex),
        hex,
        treatAs: 'Process',
        cmyk: formatCmykComponents(hex),
      }));

      setDocPalettes((prev) => {
        const list = prev[activeDocTab] || [];
        const prevSet = new Set(list.map((sw) => sw.hex.toLowerCase()));
        const filtered = addedSwatches.filter((sw) => !prevSet.has(sw.hex.toLowerCase()));
        if (filtered.length === 0) return prev;
        return {
          ...prev,
          [activeDocTab]: [...list, ...filtered],
        };
      });

      showToast(
        `Added ${newHexes.length} color${newHexes.length === 1 ? '' : 's'} from image to Document Palette`
      );
    },
    [activeDocTab, docPalettes, showToast]
  );

  // Allow dragging an existing image from the canvas onto the bottom Document Palette bar
  useEffect(() => {
    if (!canvas) return;

    const isOverPaletteBar = (clientX: number, clientY: number) => {
      const el = document.querySelector('[data-document-palette-bar="true"]');
      if (!el) return false;
      const r = el.getBoundingClientRect();
      return clientX >= r.left && clientX <= r.right && clientY >= r.top && clientY <= r.bottom;
    };

    const onMouseDown = (opt: any) => {
      if (activeTool !== 'pick' && activeTool !== 'freehand_pick') return;
      const target = opt?.target as fabric.FabricObject | undefined;
      if (target && (target.type === 'image' || typeof (target as any).getElement === 'function')) {
        draggedCanvasImageRef.current = {
          img: target,
          startLeft: target.left || 0,
          startTop: target.top || 0,
        };
      } else {
        draggedCanvasImageRef.current = null;
      }
    };

    const onWindowMouseMove = (e: MouseEvent) => {
      if (!draggedCanvasImageRef.current) return;
      if (e.buttons === 0) {
        draggedCanvasImageRef.current = null;
        setPaletteImageDragHover(false);
        return;
      }
      setPaletteImageDragHover(isOverPaletteBar(e.clientX, e.clientY));
    };

    const onWindowMouseUp = (e: MouseEvent) => {
      const dragInfo = draggedCanvasImageRef.current;
      draggedCanvasImageRef.current = null;
      setPaletteImageDragHover(false);
      if (!dragInfo) return;

      if (isOverPaletteBar(e.clientX, e.clientY)) {
        const { img, startLeft, startTop } = dragInfo;
        (canvas as any)._currentTransform = null;
        img.set({ left: startLeft, top: startTop });
        img.setCoords();
        canvas.requestRenderAll();
        requestAnimationFrame(() => {
          img.set({ left: startLeft, top: startTop });
          img.setCoords();
          canvas.requestRenderAll();
        });

        const imgEl = typeof (img as any).getElement === 'function' ? (img as any).getElement() : null;
        if (imgEl) {
          const extracted = extractColorsFromImageElement(imgEl, {
            maxColors: 48,
            minDistance: 24,
          });
          handleAddExtractedImageColors(extracted);
        }
      }
    };

    canvas.on('mouse:down', onMouseDown);
    window.addEventListener('mousemove', onWindowMouseMove);
    window.addEventListener('mouseup', onWindowMouseUp, true);
    return () => {
      canvas.off('mouse:down', onMouseDown);
      window.removeEventListener('mousemove', onWindowMouseMove);
      window.removeEventListener('mouseup', onWindowMouseUp, true);
    };
  }, [canvas, activeTool, handleAddExtractedImageColors]);

  // Real-time collaboration state
  const [roomId, setRoomId] = useState<string>(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('room') || 'studio-nura-1';
  });
  const [currentUser, setCurrentUser] = useState<CollaboratorUser>(() =>
    socketService.getCurrentUser()
  );
  const [collaborators, setCollaborators] = useState<CollaboratorUser[]>([
    socketService.getCurrentUser(),
  ]);
  const [isConnected, setIsConnected] = useState<boolean>(false);

  // History stack for Undo / Redo + Edit Menu state
  const canvasRef = useRef<fabric.Canvas | null>(null);
  const historyRef = useRef<string[]>([]);
  const historyBytesRef = useRef<number[]>([]);
  const parametricHistoryRef = useRef<string[]>([]);
  const undoLabelsRef = useRef<string[]>(['']);
  const historyIndexRef = useRef<number>(-1);
  const isRestoringHistoryRef = useRef<boolean>(false);
  const pendingHistoryTimerRef = useRef<number | null>(null);
  const pendingHistoryLabelRef = useRef<string>('Modify');
  const [canUndo, setCanUndo] = useState<boolean>(false);
  const [canRedo, setCanRedo] = useState<boolean>(false);
  const [undoLabel, setUndoLabel] = useState<string>('');
  const [canRepeat, setCanRepeat] = useState<boolean>(false);
  const [repeatLabel, setRepeatLabel] = useState<string>('Repeat');
  const lastRepeatableRef = useRef<{
    type:
      | 'duplicate'
      | 'clone'
      | 'align'
      | 'step_repeat'
      | 'transform'
      | 'rotate'
      | 'flip_h'
      | 'flip_v'
      | 'group'
      | 'ungroup'
      | 'convert_curves'
      | 'break_apart'
      | 'shape'
      | 'paste'
      | 'delete';
    payload?: any;
  } | null>(null);
  const smartDuplicateRef = useRef<SmartDuplicateSession | null>(null);
  const transformStartRef = useRef<{
    ids: string[];
    center: { x: number; y: number };
    angle: number;
    scaleX: number;
    scaleY: number;
  } | null>(null);
  const recordRepeatable = useCallback(
    (
      cmd: {
        type:
          | 'duplicate'
          | 'clone'
          | 'align'
          | 'step_repeat'
          | 'transform'
          | 'rotate'
          | 'flip_h'
          | 'flip_v'
          | 'group'
          | 'ungroup'
          | 'convert_curves'
          | 'break_apart'
          | 'shape'
          | 'paste'
          | 'delete';
        payload?: any;
      },
      label: string
    ) => {
      lastRepeatableRef.current = cmd;
      setCanRepeat(true);
      setRepeatLabel(label);
    },
    []
  );
  const syncSmartDuplicatePosition = useCallback((obj: fabric.FabricObject | null | undefined) => {
    if (!obj || !smartDuplicateRef.current) return;
    const ids = getTargetObjectIds(obj);
    const center = obj.getCenterPoint();
    smartDuplicateRef.current = updateSmartDuplicateFromTransform(
      smartDuplicateRef.current,
      ids,
      { x: center.x, y: center.y },
      obj.angle || 0
    );
  }, []);
  const [isFocusMode, setIsFocusMode] = useState<boolean>(false);
  const preFocusViewRef = useRef<{ zoom: number; vpt: number[] } | null>(null);
  const clipboardRef = useRef<fabric.FabricObject | null>(null);
  const lastCopiedClipIdRef = useRef<string | null>(null);
  const lastNativePasteTimeRef = useRef<number>(0);
  const lastNativeCopyTimeRef = useRef<number>(0);
  const prepareImportFileRef = useRef<(file: File) => Promise<void>>(async () => {});
  const [canPaste, setCanPaste] = useState<boolean>(true);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Edit Menu Modals state
  const [showCopyPropsModal, setShowCopyPropsModal] = useState<boolean>(false);
  const [copyPropsSourceId, setCopyPropsSourceId] = useState<string>('');
  const [copyPropsFill, setCopyPropsFill] = useState<boolean>(true);
  const [copyPropsStrokeColor, setCopyPropsStrokeColor] = useState<boolean>(true);
  const [copyPropsStrokeWidth, setCopyPropsStrokeWidth] = useState<boolean>(true);

  const [showPasteSpecialModal, setShowPasteSpecialModal] = useState<boolean>(false);
  const [pasteSpecialFormat, setPasteSpecialFormat] = useState<'vector' | 'outline' | 'text'>('vector');

  const [findReplaceTab, setFindReplaceTab] = useState<'text' | 'color'>('text');
  const [findQuery, setFindQuery] = useState<string>('');
  const [replaceQuery, setReplaceQuery] = useState<string>('');
  const [findCaseSensitive, setFindCaseSensitive] = useState<boolean>(false);
  const [findColorHex, setFindColorHex] = useState<string>('#00a651');
  const [replaceColorHex, setReplaceColorHex] = useState<string>('#0078d7');
  const [findColorScope, setFindColorScope] = useState<'fill' | 'stroke' | 'both'>('fill');

  const [showStepRepeatModal, setShowStepRepeatModal] = useState<boolean>(false);
  const [stepCols, setStepCols] = useState<number>(3);
  const [stepRows, setStepRows] = useState<number>(1);
  const [stepOffsetX, setStepOffsetX] = useState<number>(40);
  const [stepOffsetY, setStepOffsetY] = useState<number>(0);
  const [modalUnitDraft, setModalUnitDraft] = useState<{
    key: 'stepOffsetX' | 'stepOffsetY' | 'bgMarginPx' | 'bgGrommetDiameter';
    value: string;
  } | null>(null);
  const modalSkipBlurCommitRef = useRef(false);

  // Layout Menu State & Modals
  const pageCanvasesRef = useRef<Record<number, string>>({});
  const [showInsertPageModal, setShowInsertPageModal] = useState<boolean>(false);
  const [insertPageCount, setInsertPageCount] = useState<number>(1);
  const [insertPagePlacement, setInsertPagePlacement] = useState<'before' | 'after'>('after');
  const [insertPageTarget, setInsertPageTarget] = useState<number>(1);

  const [showDuplicatePageModal, setShowDuplicatePageModal] = useState<boolean>(false);
  const [dupPagePlacement, setDupPagePlacement] = useState<'before' | 'after'>('after');
  const [dupCopyContents, setDupCopyContents] = useState<boolean>(true);

  const [showRenamePageModal, setShowRenamePageModal] = useState<boolean>(false);
  const [renamePageValue, setRenamePageValue] = useState<string>('Page 1');

  const [showDeletePageModal, setShowDeletePageModal] = useState<boolean>(false);
  const [deletePageTarget, setDeletePageTarget] = useState<number>(1);

  const [showGoToPageModal, setShowGoToPageModal] = useState<boolean>(false);
  const [goToPageValue, setGoToPageValue] = useState<number>(1);

  const [showPageNumSettingsModal, setShowPageNumSettingsModal] = useState<boolean>(false);
  const [pageNumStartAt, setPageNumStartAt] = useState<number>(1);
  const [pageNumStyle, setPageNumStyle] = useState<'arabic' | 'roman_lower' | 'roman_upper' | 'alpha_lower' | 'alpha_upper'>('arabic');
  const [pageNumPrefix, setPageNumPrefix] = useState<string>('');
  const [pageNumPosition, setPageNumPosition] = useState<'bottom-center' | 'bottom-right' | 'bottom-left' | 'top-center' | 'top-right' | 'top-left'>('bottom-center');
  const [pageNumFontSize, setPageNumFontSize] = useState<number>(14);

  const [showBorderGrommetModal, setShowBorderGrommetModal] = useState<boolean>(false);
  const [bgMarginPx, setBgMarginPx] = useState<number>(18);
  const [bgStrokeColor, setBgStrokeColor] = useState<string>('#111827');
  const [bgStrokeWidth, setBgStrokeWidth] = useState<number>(2);
  const [bgHorizGrommets, setBgHorizGrommets] = useState<number>(4);
  const [bgVertGrommets, setBgVertGrommets] = useState<number>(3);
  const [bgGrommetDiameter, setBgGrommetDiameter] = useState<number>(14);
  const [bgGrommetColor, setBgGrommetColor] = useState<string>('#94a3b8');

  // Bitmap Menu State & Modals
  const [showConvertBitmapModal, setShowConvertBitmapModal] = useState<boolean>(false);
  const [bitmapDpi, setBitmapDpi] = useState<number>(300);
  const [bitmapColorMode, setBitmapColorMode] = useState<'rgb' | 'cmyk' | 'grayscale' | 'bw'>('rgb');
  const [bitmapTransparentBg, setBitmapTransparentBg] = useState<boolean>(true);
  const [bitmapAntiAlias, setBitmapAntiAlias] = useState<boolean>(true);

  const [showStraightenModal, setShowStraightenModal] = useState<boolean>(false);
  const [straightenAngle, setStraightenAngle] = useState<number>(0);
  const [straightenAutoCrop, setStraightenAutoCrop] = useState<boolean>(true);
  const [straightenShowGrid, setStraightenShowGrid] = useState<boolean>(true);
  const [straightenPreviewUrl, setStraightenPreviewUrl] = useState<string>('');

  const [showAdjLabModal, setShowAdjLabModal] = useState<boolean>(false);
  const [adjPreviewUrl, setAdjPreviewUrl] = useState<string>('');
  const [adjShowOriginal, setAdjShowOriginal] = useState<boolean>(false);
  const [adjTemperature, setAdjTemperature] = useState<number>(0);
  const [adjTint, setAdjTint] = useState<number>(0);
  const [adjSaturation, setAdjSaturation] = useState<number>(0);
  const [adjBrightness, setAdjBrightness] = useState<number>(0);
  const [adjContrast, setAdjContrast] = useState<number>(0);
  const [adjVibrance, setAdjVibrance] = useState<number>(0);
  const [adjGamma, setAdjGamma] = useState<number>(1.0);

  // PowerClip state
  const [powerClipPicking, setPowerClipPicking] = useState<boolean>(false);
  const powerClipSourceRef = useRef<fabric.FabricObject | null>(null);
  const [powerClipEditingObj, setPowerClipEditingObj] = useState<fabric.FabricObject | null>(null);

  // Interactive Import Placement state (drag window to size, or double-click for original size)
  const [pendingImport, setPendingImport] = useState<PendingImportItem | null>(null);
  const pendingImportRef = useRef<PendingImportItem | null>(null);
  pendingImportRef.current = pendingImport;
  const handlePlacePendingImportRef = useRef<(spec: ImportPlacementSpec) => void>(() => {});

  // Fit Text to Path state
  const [fitTextPicking, setFitTextPicking] = useState<boolean>(false);
  const fitTextSourceRef = useRef<fabric.FabricObject | null>(null);
  const [showFitTextModal, setShowFitTextModal] = useState<boolean>(false);
  const [fitTextPathTarget, setFitTextPathTarget] = useState<fabric.FabricObject | null>(null);
  const [fitTextGroupTarget, setFitTextGroupTarget] = useState<fabric.Group | null>(null);
  const [fitTextTextSource, setFitTextTextSource] = useState<fabric.FabricObject | null>(null);
  const [showQrCodeModal, setShowQrCodeModal] = useState<boolean>(false);
  const [activeMacroDialog, setActiveMacroDialog] = useState<MacroDialogId>(null);
  const [isRecordingMacro, setIsRecordingMacro] = useState<boolean>(false);
  const [showNotchModal, setShowNotchModal] = useState<boolean>(false);
  const [showFountainFillModal, setShowFountainFillModal] = useState<boolean>(false);
  const [showOutlineColorModal, setShowOutlineColorModal] = useState<boolean>(false);

  // Live Symmetry Editing state
  const [symmetryEditingConfig, setSymmetryEditingConfig] = useState<SymmetryConfig | null>(null);
  const symmetryEditingConfigRef = useRef<SymmetryConfig | null>(null);
  symmetryEditingConfigRef.current = symmetryEditingConfig;
  const isSyncingSymmetryRef = useRef<boolean>(false);
  const symmetrySyncSeqRef = useRef<number>(0);

  // Nested Group Editing (Isolation Mode) stack
  interface GroupEditLevel {
    id: string;
    groupName: string;
    insertIndex: number;
    groupMeta: Record<string, any>;
    outerObjectStates: Array<{
      obj: fabric.FabricObject;
      opacity: number;
      selectable: boolean;
      evented: boolean;
    }>;
  }
  const groupEditStackRef = useRef<GroupEditLevel[]>([]);
  const [groupEditStack, setGroupEditStack] = useState<GroupEditLevel[]>([]);

  // Project Timer State (persisted per project/document tab)
  const EMPTY_TIMER: ProjectTimerState = {
    totalSeconds: 0,
    sessionSeconds: 0,
    status: 'stopped',
    sessions: [],
  };
  const [showProjectTimer, setShowProjectTimer] = useState<boolean>(false);
  const [autoTrackTimer, setAutoTrackTimer] = useState<boolean>(true);
  const [projectTimers, setProjectTimers] = useState<Record<string, ProjectTimerState>>(() => {
    try {
      const raw = localStorage.getItem('tracedraw_project_timers_v1');
      if (raw) {
        const parsed = JSON.parse(raw) as Record<string, ProjectTimerState>;
        // Restore saved durations but start paused/stopped unless running was persisted
        const normalized: Record<string, ProjectTimerState> = {};
        for (const [k, v] of Object.entries(parsed)) {
          normalized[k] = {
            totalSeconds: Number(v.totalSeconds) || 0,
            sessionSeconds: Number(v.sessionSeconds) || 0,
            status: v.status === 'running' ? 'paused' : v.status || 'stopped',
            sessions: Array.isArray(v.sessions) ? v.sessions : [],
          };
        }
        return normalized;
      }
    } catch {
      // ignore storage read errors
    }
    return {};
  });

  const currentTimerState: ProjectTimerState = projectTimers[activeDocTab] || EMPTY_TIMER;
  const autoTrackTimerRef = useRef(autoTrackTimer);
  autoTrackTimerRef.current = autoTrackTimer;
  const activeDocTabRef = useRef(activeDocTab);
  activeDocTabRef.current = activeDocTab;
  const docTabsRef = useRef<string[]>(docTabs);
  docTabsRef.current = docTabs;

  const renameActiveDocTab = useCallback((rawName: string) => {
    const trimmed = rawName.trim();
    if (!trimmed) return;
    const currentTab = activeDocTabRef.current;
    const currentTabs = docTabsRef.current;
    const currentIdx = currentTabs.indexOf(currentTab);

    let nextTabName = trimmed;
    const dotIdx = trimmed.lastIndexOf('.');
    const base = dotIdx > 0 ? trimmed.slice(0, dotIdx) : trimmed;
    const ext = dotIdx > 0 ? trimmed.slice(dotIdx) : '';
    let counter = 2;
    while (currentTabs.some((t, i) => i !== currentIdx && t === nextTabName)) {
      nextTabName = `${base} (${counter})${ext}`;
      counter++;
    }

    if (nextTabName !== currentTab) {
      if (docTabStatesRef.current[currentTab]) {
        docTabStatesRef.current[nextTabName] = {
          ...docTabStatesRef.current[currentTab],
          documentName: trimmed,
        };
        delete docTabStatesRef.current[currentTab];
      }
      setProjectTimers((prev) => {
        if (!prev[currentTab]) return prev;
        const { [currentTab]: movedTimer, ...rest } = prev;
        return { ...rest, [nextTabName]: movedTimer };
      });
    }

    const updatedTabs =
      currentTabs.length === 0 || !currentTab || !currentTabs.includes(currentTab)
        ? [...currentTabs, nextTabName]
        : currentTabs.map((t) => (t === currentTab ? nextTabName : t));
    docTabsRef.current = updatedTabs;
    activeDocTabRef.current = nextTabName;
    setDocTabs(updatedTabs);
    setActiveDocTab(nextTabName);
    setDocumentName(trimmed);
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem('tracedraw_project_timers_v1', JSON.stringify(projectTimers));
    } catch {
      // ignore quota errors
    }
  }, [projectTimers]);

  const hasAnyRunningTimer = Object.values(projectTimers).some((t) => t.status === 'running');
  useEffect(() => {
    if (!hasAnyRunningTimer) return;
    const interval = window.setInterval(() => {
      setProjectTimers((prev) => {
        let changed = false;
        const next: Record<string, ProjectTimerState> = { ...prev };
        for (const [key, t] of Object.entries(prev)) {
          if (t.status === 'running') {
            changed = true;
            next[key] = {
              ...t,
              totalSeconds: t.totalSeconds + 1,
              sessionSeconds: t.sessionSeconds + 1,
            };
          }
        }
        return changed ? next : prev;
      });
    }, 1000);
    return () => window.clearInterval(interval);
  }, [hasAnyRunningTimer]);

  const handleTimerPlay = useCallback(() => {
    const key = activeDocTabRef.current;
    setProjectTimers((prev) => {
      const cur = prev[key] || { totalSeconds: 0, sessionSeconds: 0, status: 'stopped', sessions: [] };
      return { ...prev, [key]: { ...cur, status: 'running' } };
    });
  }, []);

  const handleTimerPause = useCallback(() => {
    const key = activeDocTabRef.current;
    setProjectTimers((prev) => {
      const cur = prev[key];
      if (!cur || cur.status !== 'running') return prev;
      return { ...prev, [key]: { ...cur, status: 'paused' } };
    });
  }, []);

  const handleTimerStop = useCallback(() => {
    const key = activeDocTabRef.current;
    setProjectTimers((prev) => {
      const cur = prev[key] || { totalSeconds: 0, sessionSeconds: 0, status: 'stopped', sessions: [] };
      const nowLabel = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      const nextSessions =
        cur.sessionSeconds > 0
          ? [
              { id: `sess-${Date.now()}`, endedAt: nowLabel, durationSec: cur.sessionSeconds },
              ...cur.sessions,
            ].slice(0, 30)
          : cur.sessions;
      return {
        ...prev,
        [key]: {
          ...cur,
          sessionSeconds: 0,
          status: 'stopped',
          sessions: nextSessions,
        },
      };
    });
  }, []);

  const handleTimerReset = useCallback(() => {
    const key = activeDocTabRef.current;
    setProjectTimers((prev) => ({
      ...prev,
      [key]: { totalSeconds: 0, sessionSeconds: 0, status: 'stopped', sessions: [] },
    }));
  }, []);

  // Curve Editing State (Shape Tool F10)
  const [curveEditState, setCurveEditState] = useState<CurveEditState>({
    isCurveObject: false,
    selectedNodeCount: 0,
    hasActiveSegment: false,
    activeSegmentType: null,
    activeNodeType: null,
    isClosed: false,
    nodeCount: 0,
    addNodeMode: false,
  });
  const curveActionHandlerRef = useRef<((action: CurveActionType) => void) | null>(null);
  const handleRegisterCurveActionHandler = useCallback((handler: (action: CurveActionType) => void) => {
    curveActionHandlerRef.current = handler;
  }, []);
  const handleCurveAction = useCallback((action: CurveActionType) => {
    curveActionHandlerRef.current?.(action);
  }, []);
  const curveNudgeHandlerRef = useRef<((dx: number, dy: number) => boolean) | null>(null);
  const handleRegisterCurveNudgeHandler = useCallback((handler: (dx: number, dy: number) => boolean) => {
    curveNudgeHandlerRef.current = handler;
  }, []);

  // Crop Tools Configuration & Action Handler (Crop / Knife / Virtual Segment Delete / Eraser)
  const [cropToolsConfig, setCropToolsConfig] = useState<CropToolsConfig>({
    eraserSize: 18,
    eraserNib: 'round',
    knifeAutoGap: false,
    cropRegion: null,
  });
  const handleUpdateCropToolsConfig = useCallback((patch: Partial<CropToolsConfig>) => {
    setCropToolsConfig((prev) => ({ ...prev, ...patch }));
  }, []);
  const cropActionHandlerRef = useRef<((action: CropActionType) => void) | null>(null);
  const handleRegisterCropActionHandler = useCallback((handler: (action: CropActionType) => void) => {
    cropActionHandlerRef.current = handler;
  }, []);
  const handleCropAction = useCallback((action: CropActionType) => {
    cropActionHandlerRef.current?.(action);
  }, []);

  // Smart Fill Tool Configuration
  const [smartFillConfig, setSmartFillConfig] = useState<SmartFillConfig>({
    useFillColor: true,
    fillColor: '#00a651',
    outlineMode: 'none',
    outlineWidth: 0,
    outlineColor: '#000000',
  });
  const handleUpdateSmartFillConfig = useCallback((patch: Partial<SmartFillConfig>) => {
    setSmartFillConfig((prev) => ({ ...prev, ...patch }));
  }, []);

  const zoomModeHandlerRef = useRef<((mode: ZoomPresetMode) => void) | null>(null);
  const handleRegisterZoomModeHandler = useCallback((handler: (mode: ZoomPresetMode) => void) => {
    zoomModeHandlerRef.current = handler;
  }, []);
  const handleZoomMode = useCallback(
    (mode: ZoomPresetMode) => {
      if (zoomModeHandlerRef.current) {
        zoomModeHandlerRef.current(mode);
      } else if (mode === 'to_fit') {
        handleZoomToFitObjects();
      } else {
        setZoomLevel(0.85);
      }
    },
    []
  );

  // Initialize socket and listeners
  useEffect(() => {
    socketService.connect(roomId);

    const unsubConn = socketService.on('connection:change', ({ connected }) => {
      setIsConnected(connected);
    });

    const unsubInit = socketService.on('room:init', (payload) => {
      if (payload.users) {
        setCollaborators(payload.users);
      }
    });

    const unsubJoined = socketService.on('user:joined', (payload) => {
      setCollaborators((prev) => {
        if (prev.some((u) => u.id === payload.user.id)) return prev;
        return [...prev, payload.user];
      });
    });

    const unsubLeft = socketService.on('user:left', (payload) => {
      setCollaborators((prev) => prev.filter((u) => u.id !== payload.userId));
    });

    const unsubCursor = socketService.on('cursor:updated', (payload) => {
      setCollaborators((prev) =>
        prev.map((u) => (u.id === payload.userId ? { ...u, cursor: payload.cursor } : u))
      );
    });

    return () => {
      unsubConn();
      unsubInit();
      unsubJoined();
      unsubLeft();
      unsubCursor();
      socketService.disconnect();
    };
  }, [roomId]);

  // Serialization custom attributes to preserve during Undo/Redo and real-time syncing
  const SERIALIZE_PROPERTIES = [
    'id',
    'name',
    'isPowerClip',
    'customType',
    'isCombinedContentGroup',
    'powerClipData',
    'isLocked',
    'isCurve',
    'isCombinedCurve',
    'cornersOriginalPath',
    'cornersBaseMatrix',
    'cornersConfig',
    'fillRule',
    'nodeTypes',
    'isSymbol',
    'isClone',
    'cloneSourceId',
    'webLink',
    'wrapText',
    'wrapConnector',
    'overprintOutline',
    'objectHinting',
    'isPageNumber',
    'isBorderAndGrommet',
    'isTextOnPath',
    'textOnPathData',
    'originalTextData',
    'qrConfig',
    'isDimension',
    'dimensionKind',
    'dimensionData',
    'perPixelTargetFind',
    'globalCompositeOperation',
    'isSymmetryGroup',
    'symmetryConfig',
    'symmetryLocalAxis',
    'isSymmetryPrimary',
    'isSymmetryMirror',
    'symmetryCopyIndex',
    'metallicEffectConfig',
    'preMetallicBackup',
    'isGuideline',
    'guideOrientation',
    'excludeFromExport',
    'contourConfig',
    'isContourStep',
    'contourParentId',
    'contourStepIndex',
    'blendConfig',
    'isBlendStep',
    'blendId',
    'blendSourceId',
    'blendTargetId',
    'blendStepIndex',
    'extrudeConfig',
    'isExtrudeBody',
    'extrudeId',
    'extrudeParentId',
    'envelopeConfig',
    'distortConfig',
    'transparencyConfig',
    'interactiveFillConfig',
    'vectorWarpBaseline',
    'blockShadowConfig',
    'isBlockShadow',
    'blockShadowId',
    'blockShadowParentId',
    'embossConfig',
    'embossSourceId',
    'embossSourceDataUrl',
    'preEmbossObjectJson',
    'rotate3dConfig',
    'rotate3dSourceId',
    'rotate3dSourceDataUrl',
    'preRotate3DObjectJson',
    'cylinderConfig',
    'cylinderSourceId',
    'cylinderSourceDataUrl',
    'preCylinderObjectJson',
    'pageCurlConfig',
    'pageCurlSourceId',
    'pageCurlSourceDataUrl',
    'prePageCurlObjectJson',
    'pinchPunchConfig',
    'pinchPunchSourceId',
    'pinchPunchSourceDataUrl',
    'prePinchPunchObjectJson',
    'sphereConfig',
    'sphereSourceId',
    'sphereSourceDataUrl',
    'preSphereObjectJson',
    'zigZagConfig',
    'zigZagSourceId',
    'zigZagSourceDataUrl',
    'preZigZagObjectJson',
    'printMergeField',
    'printMergeType',
    'isNotchedObject',
    'isNotchedGroup',
    'notchConfig',
    'notchSource',
    'subTargetCheck',
    'cdrLayerName',
    'cdrLayerIndex',
  ];

  // Push history state helper
  const pushHistory = useCallback((actionLabel = 'Modify') => {
    if (pendingHistoryTimerRef.current !== null) {
      window.clearTimeout(pendingHistoryTimerRef.current);
      pendingHistoryTimerRef.current = null;
    }
    const activeCanvas = canvasRef.current || canvas;
    if (!activeCanvas || isRestoringHistoryRef.current) return;
    try {
      const label = typeof actionLabel === 'string' ? actionLabel : 'Modify';
      const json = JSON.stringify(activeCanvas.toObject(SERIALIZE_PROPERTIES as any));
      const paramJson = JSON.stringify(parametricStateRef.current);
      if (
        historyIndexRef.current >= 0 &&
        historyRef.current[historyIndexRef.current] === json &&
        parametricHistoryRef.current[historyIndexRef.current] === paramJson
      ) {
        return;
      }
      const newHistory = historyRef.current.slice(0, historyIndexRef.current + 1);
      const newBytes = historyBytesRef.current.slice(0, historyIndexRef.current + 1);
      const newParamHistory = parametricHistoryRef.current.slice(0, historyIndexRef.current + 1);
      const newLabels = undoLabelsRef.current.slice(0, historyIndexRef.current + 1);
      newHistory.push(json);
      newBytes.push(estimateStringBytes(json) + estimateStringBytes(paramJson));
      newParamHistory.push(paramJson);
      newLabels.push(label);
      let totalBytes = newBytes.reduce((sum, b) => sum + b, 0);
      while (
        newHistory.length > HISTORY_MAX_STEPS ||
        (totalBytes > HISTORY_MAX_BYTES && newHistory.length > HISTORY_MIN_STEPS)
      ) {
        totalBytes -= newBytes.shift() || 0;
        newHistory.shift();
        newParamHistory.shift();
        newLabels.shift();
      }
      historyRef.current = newHistory;
      historyBytesRef.current = newBytes;
      parametricHistoryRef.current = newParamHistory;
      undoLabelsRef.current = newLabels;
      historyIndexRef.current = newHistory.length - 1;
      setCanUndo(historyIndexRef.current > 0);
      setCanRedo(false);
      setUndoLabel(historyIndexRef.current > 0 ? newLabels[historyIndexRef.current] || '' : '');
      setIsDirty(lastSavedSnapshotRef.current ? json !== lastSavedSnapshotRef.current : historyIndexRef.current > 0);
      if (autoTrackTimerRef.current) {
        const key = activeDocTabRef.current;
        setProjectTimers((prev) => {
          const cur = prev[key];
          if (cur && cur.status !== 'stopped') return prev;
          return {
            ...prev,
            [key]: {
              totalSeconds: cur?.totalSeconds || 0,
              sessionSeconds: cur?.sessionSeconds || 0,
              status: 'running',
              sessions: cur?.sessions || [],
            },
          };
        });
      }
    } catch (e) {
      console.warn('Failed to snapshot history', e);
    }
  }, [canvas]);

  const flushPendingHistory = useCallback(() => {
    if (pendingHistoryTimerRef.current !== null) {
      window.clearTimeout(pendingHistoryTimerRef.current);
      pendingHistoryTimerRef.current = null;
      pushHistory(pendingHistoryLabelRef.current);
    }
  }, [pushHistory]);

  const scheduleDebouncedHistory = useCallback(
    (actionLabel = 'Edit Properties', delayMs = 260) => {
      pendingHistoryLabelRef.current = actionLabel;
      if (pendingHistoryTimerRef.current !== null) {
        window.clearTimeout(pendingHistoryTimerRef.current);
      }
      pendingHistoryTimerRef.current = window.setTimeout(() => {
        pendingHistoryTimerRef.current = null;
        pushHistory(pendingHistoryLabelRef.current);
      }, delayMs);
    },
    [pushHistory]
  );

  const handleRegisterCanvas = useCallback((canvasInstance: fabric.Canvas) => {
    canvasRef.current = canvasInstance;
    setCanvas(canvasInstance);
    // Push first state
    setTimeout(() => {
      try {
        const json = JSON.stringify(canvasInstance.toObject(SERIALIZE_PROPERTIES as any));
        const paramJson = JSON.stringify(parametricStateRef.current);
        historyRef.current = [json];
        historyBytesRef.current = [estimateStringBytes(json) + estimateStringBytes(paramJson)];
        parametricHistoryRef.current = [paramJson];
        undoLabelsRef.current = [''];
        historyIndexRef.current = 0;
        lastSavedSnapshotRef.current = json;
        setCanUndo(false);
        setCanRedo(false);
        setUndoLabel('');
        setIsDirty(false);
      } catch (e) {}
    }, 200);
  }, []);

  // Copy object to internal + OS system clipboard (Ctrl+C)
  const handleCopy = useCallback(async () => {
    if (!canvas) return;
    const activeObj = canvas.getActiveObject();
    if (!activeObj || (activeObj as any).isEditing) return;

    try {
      const cloned = await activeObj.clone();
      clipboardRef.current = cloned;
      setCanPaste(true);

      const clipId = `nd-clip-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      lastCopiedClipIdRef.current = clipId;

      const sysRes = await writeSelectionToSystemClipboard(
        canvas,
        activeObj,
        pageConfig,
        clipId,
        SERIALIZE_PROPERTIES
      );
      showToast(sysRes.ok ? 'Copied to clipboard' : 'Copied object internally');
    } catch (err) {
      console.error('Failed to copy object', err);
    }
  }, [canvas, pageConfig, showToast]);

  // Cut object to internal + OS system clipboard (Ctrl+X)
  const handleCut = useCallback(async () => {
    if (!canvas) return;
    const activeObj = canvas.getActiveObject();
    if (!activeObj || (activeObj as any).isEditing) return;

    try {
      const cloned = await activeObj.clone();
      clipboardRef.current = cloned;
      setCanPaste(true);

      const clipId = `nd-clip-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      lastCopiedClipIdRef.current = clipId;
      await writeSelectionToSystemClipboard(
        canvas,
        activeObj,
        pageConfig,
        clipId,
        SERIALIZE_PROPERTIES
      );

      if (activeObj.type === 'activeselection') {
        const sel = activeObj as fabric.ActiveSelection;
        sel.forEachObject((obj) => {
          canvas.remove(obj);
        });
        canvas.discardActiveObject();
      } else {
        canvas.remove(activeObj);
        canvas.discardActiveObject();
      }
      canvas.requestRenderAll();
      setSelectedObject(null);
      socketService.sendCanvasUpdate(canvas.toObject(SERIALIZE_PROPERTIES as any), 'remove');
      pushHistory('Cut');
      showToast('Cut to clipboard');
    } catch (err) {
      console.error('Failed to cut object', err);
    }
  }, [canvas, pageConfig, pushHistory, showToast]);

  const pasteInternalClipboard = useCallback(
    async (centerInView: boolean) => {
      if (!canvas || !clipboardRef.current) return false;
      try {
        const cloned = await clipboardRef.current.clone();
        canvas.discardActiveObject();

        if (centerInView) {
          const vpt = canvas.viewportTransform || [1, 0, 0, 1, 0, 0];
          const viewCenterX = ((canvas.getWidth() || 800) / 2 - vpt[4]) / (vpt[0] || 1);
          const viewCenterY = ((canvas.getHeight() || 600) / 2 - vpt[5]) / (vpt[3] || 1);
          cloned.setCoords();
          const br = cloned.getBoundingRect();
          const curCx = br.left + br.width / 2;
          const curCy = br.top + br.height / 2;
          cloned.set({
            left: (cloned.left || 0) + (viewCenterX - curCx),
            top: (cloned.top || 0) + (viewCenterY - curCy),
            evented: true,
          });
        } else {
          cloned.set({
            left: (cloned.left || 0) + 20,
            top: (cloned.top || 0) + 20,
            evented: true,
          });
        }

        if (cloned.type === 'activeselection') {
          const sel = cloned as fabric.ActiveSelection;
          sel.canvas = canvas;
          sel.forEachObject((obj) => {
            ensureObjectId(obj);
            if (powerClipEditingObj) {
              (obj as any).isPowerClipContent = true;
            }
            syncObjectEndpointControls(obj);
            canvas.add(obj);
          });
          sel.setCoords();
        } else {
          ensureObjectId(cloned);
          if (powerClipEditingObj) {
            (cloned as any).isPowerClipContent = true;
          }
          syncObjectEndpointControls(cloned);
          canvas.add(cloned);
        }

        if (!centerInView && clipboardRef.current) {
          clipboardRef.current.top = (clipboardRef.current.top || 0) + 20;
          clipboardRef.current.left = (clipboardRef.current.left || 0) + 20;
        }

        canvas.setActiveObject(cloned);
        canvas.requestRenderAll();
        setSelectedObject(cloned);
        if (!centerInView) {
          recordRepeatable({ type: 'paste' }, 'Repeat Paste');
        }
        socketService.sendCanvasUpdate(canvas.toObject(SERIALIZE_PROPERTIES as any), 'add');
        pushHistory(centerInView ? 'Paste in View' : 'Paste');
        if (centerInView) {
          showToast('Pasted object centered in current view');
        }
        return true;
      } catch (err) {
        console.error('Failed to paste internal clipboard object', err);
        return false;
      }
    },
    [canvas, pushHistory, powerClipEditingObj, recordRepeatable, showToast]
  );

  const applyParsedClipboardContent = useCallback(
    async (parsed: ParsedClipboardContent, centerInView: boolean): Promise<boolean> => {
      if (!canvas) return false;
      if (parsed.kind === 'nuradraw-internal' && clipboardRef.current) {
        return pasteInternalClipboard(centerInView);
      }

      const effectiveParsed: ParsedClipboardContent =
        parsed.kind === 'nuradraw-internal'
          ? { kind: 'text', text: '' }
          : parsed;

      const res = await placeParsedClipboardContentOnCanvas(canvas, effectiveParsed, {
        powerClipEditing: Boolean(powerClipEditingObj),
        onImportFile: (file) => prepareImportFileRef.current(file),
      });
      if (!res.placed) return false;

      if (effectiveParsed.kind !== 'import-file') {
        const active = canvas.getActiveObject() || null;
        setSelectedObject(active);
        if (!centerInView) {
          recordRepeatable({ type: 'paste' }, 'Repeat Paste');
        }
        socketService.sendCanvasUpdate(canvas.toObject(SERIALIZE_PROPERTIES as any), 'add');
        pushHistory(centerInView ? 'Paste in View' : 'Paste');
      }
      if (res.label) {
        showToast(res.label);
      }
      return true;
    },
    [canvas, pasteInternalClipboard, powerClipEditingObj, pushHistory, recordRepeatable, showToast]
  );

  // Paste object from OS clipboard or internal clipboard (Ctrl+V / Menu / Toolbar)
  const handlePaste = useCallback(async () => {
    if (!canvas) return;
    try {
      const { content, permissionBlocked } = await readExternalClipboardViaAsyncApi(
        lastCopiedClipIdRef.current
      );
      if (content) {
        const ok = await applyParsedClipboardContent(content, false);
        if (ok) return;
      }
      if (clipboardRef.current) {
        await pasteInternalClipboard(false);
        return;
      }
      if (permissionBlocked) {
        showToast('Browser blocked clipboard read — press Ctrl+V to paste external items');
      } else {
        showToast('Clipboard is empty');
      }
    } catch (err) {
      console.error('Failed to paste object', err);
      if (clipboardRef.current) {
        await pasteInternalClipboard(false);
      }
    }
  }, [canvas, applyParsedClipboardContent, pasteInternalClipboard, showToast]);

  // Duplicate object in place with Smart Offset (Ctrl+D)
  const handleDuplicate = useCallback(async () => {
    if (!canvas) return;
    const activeObj = canvas.getActiveObject();
    if (!activeObj || (activeObj as any).isEditing) return;

    try {
      const activeIds = getTargetObjectIds(activeObj);
      const baseCenter = activeObj.getCenterPoint();
      const baseAngle = activeObj.angle || 0;
      const { dx, dy, dAngle } = computeSmartDuplicateOffset(
        smartDuplicateRef.current,
        activeIds,
        pageConfig.duplicateDistanceX ?? 20,
        pageConfig.duplicateDistanceY ?? 20
      );

      let resultObj: fabric.FabricObject;

      if (activeObj.type === 'activeselection') {
        const origChildren = [...(activeObj as fabric.ActiveSelection).getObjects()];
        canvas.discardActiveObject();
        const clonedChildren: fabric.FabricObject[] = [];
        for (const child of origChildren) {
          const cl = await child.clone();
          delete (cl as any).id;
          ensureObjectId(cl, getObjectLabel(child) + ' (Copy)');
          disableObjectCaching(cl);
          if (powerClipEditingObj) {
            (cl as any).isPowerClipContent = true;
          }
          canvas.add(cl);
          clonedChildren.push(cl);
        }
        const sel = new fabric.ActiveSelection(clonedChildren, { canvas });
        if (dAngle !== 0) {
          sel.set('angle', baseAngle + dAngle);
        }
        sel.setPositionByOrigin(
          new fabric.Point(baseCenter.x + dx, baseCenter.y + dy),
          'center',
          'center'
        );
        sel.setCoords();
        resultObj = sel;
      } else {
        const cloned = await activeObj.clone();
        canvas.discardActiveObject();
        delete (cloned as any).id;
        ensureObjectId(cloned, getObjectLabel(activeObj) + ' (Copy)');
        disableObjectCaching(cloned);
        if (powerClipEditingObj) {
          (cloned as any).isPowerClipContent = true;
        }
        cloned.set({ evented: true });
        if (dAngle !== 0) {
          cloned.set('angle', baseAngle + dAngle);
        }
        cloned.setPositionByOrigin(
          new fabric.Point(baseCenter.x + dx, baseCenter.y + dy),
          'center',
          'center'
        );
        canvas.add(cloned);
        cloned.setCoords();
        resultObj = cloned;
      }

      canvas.setActiveObject(resultObj);
      canvas.requestRenderAll();
      setSelectedObject(resultObj);

      smartDuplicateRef.current = {
        cloneIds: getTargetObjectIds(resultObj),
        baseCenter: { x: baseCenter.x, y: baseCenter.y },
        baseAngle,
        dx,
        dy,
        dAngle,
      };

      recordRepeatable({ type: 'duplicate' }, 'Repeat Duplicate');
      socketService.sendCanvasUpdate(canvas.toJSON(), 'add');
      pushHistory('Duplicate');
    } catch (err) {
      console.error('Failed to duplicate object', err);
    }
  }, [canvas, pushHistory, powerClipEditingObj, recordRepeatable, pageConfig.duplicateDistanceX, pageConfig.duplicateDistanceY]);

  // Delete selected object(s) (Delete / Backspace)
  const handleDelete = useCallback(() => {
    if (!canvas) return;
    const activeObj = canvas.getActiveObject();
    if (!activeObj || (activeObj as any).isEditing) return;

    if (activeObj.type === 'activeselection') {
      const sel = activeObj as fabric.ActiveSelection;
      const objs = [...sel.getObjects()];
      canvas.discardActiveObject();
      objs.forEach((obj) => {
        canvas.remove(obj);
      });
    } else {
      canvas.remove(activeObj);
      canvas.discardActiveObject();
    }
    canvas.requestRenderAll();
    setSelectedObject(null);
    recordRepeatable({ type: 'delete' }, 'Repeat Delete');
    socketService.sendCanvasUpdate(canvas.toJSON(), 'remove');
    pushHistory('Delete');
  }, [canvas, pushHistory, recordRepeatable]);

  // Undo (Ctrl+Z) / Redo (Ctrl+Shift+Z / Ctrl+Y) NuraDraw implementation
  const handleUndo = useCallback(async () => {
    flushPendingHistory();
    const activeCanvas = canvasRef.current || canvas;
    if (!activeCanvas || isRestoringHistoryRef.current || historyIndexRef.current <= 0) return;
    isRestoringHistoryRef.current = true;
    try {
      groupEditStackRef.current = [];
      setGroupEditStack([]);
      historyIndexRef.current -= 1;
      const jsonStr = historyRef.current[historyIndexRef.current];
      const paramStr = parametricHistoryRef.current[historyIndexRef.current];
      if (jsonStr) {
        const parsed = typeof jsonStr === 'string' ? JSON.parse(jsonStr) : jsonStr;
        await activeCanvas.loadFromJSON(parsed);
        activeCanvas.forEachObject((obj) => disableObjectCaching(obj));
        if (paramStr) {
          try {
            const parsedParam = JSON.parse(paramStr) as ParametricState;
            parametricStateRef.current = parsedParam;
            setParametricState(parsedParam);
          } catch {}
        }
        activeCanvas.discardActiveObject();
        (activeCanvas as any).fire('history:restored');
        (activeCanvas as any).fire('parametric:updated');
        activeCanvas.requestRenderAll();
        setSelectedObject(null);
        setCanUndo(historyIndexRef.current > 0);
        setCanRedo(historyIndexRef.current < historyRef.current.length - 1);
        setUndoLabel(historyIndexRef.current > 0 ? undoLabelsRef.current[historyIndexRef.current] || '' : '');
        setIsDirty(
          lastSavedSnapshotRef.current
            ? jsonStr !== lastSavedSnapshotRef.current
            : historyIndexRef.current > 0
        );
        socketService.sendCanvasUpdate(activeCanvas.toObject(SERIALIZE_PROPERTIES as any), 'sync');
      }
    } catch (e) {
      console.error('Failed to undo canvas state', e);
    } finally {
      isRestoringHistoryRef.current = false;
    }
  }, [canvas, flushPendingHistory]);

  const handleRedo = useCallback(async () => {
    flushPendingHistory();
    const activeCanvas = canvasRef.current || canvas;
    if (
      !activeCanvas ||
      isRestoringHistoryRef.current ||
      historyIndexRef.current >= historyRef.current.length - 1
    ) {
      return;
    }
    isRestoringHistoryRef.current = true;
    try {
      groupEditStackRef.current = [];
      setGroupEditStack([]);
      historyIndexRef.current += 1;
      const jsonStr = historyRef.current[historyIndexRef.current];
      const paramStr = parametricHistoryRef.current[historyIndexRef.current];
      if (jsonStr) {
        const parsed = typeof jsonStr === 'string' ? JSON.parse(jsonStr) : jsonStr;
        await activeCanvas.loadFromJSON(parsed);
        activeCanvas.forEachObject((obj) => disableObjectCaching(obj));
        if (paramStr) {
          try {
            const parsedParam = JSON.parse(paramStr) as ParametricState;
            parametricStateRef.current = parsedParam;
            setParametricState(parsedParam);
          } catch {}
        }
        activeCanvas.discardActiveObject();
        (activeCanvas as any).fire('history:restored');
        (activeCanvas as any).fire('parametric:updated');
        activeCanvas.requestRenderAll();
        setSelectedObject(null);
        setCanUndo(historyIndexRef.current > 0);
        setCanRedo(historyIndexRef.current < historyRef.current.length - 1);
        setUndoLabel(undoLabelsRef.current[historyIndexRef.current] || '');
        setIsDirty(
          lastSavedSnapshotRef.current
            ? jsonStr !== lastSavedSnapshotRef.current
            : historyIndexRef.current > 0
        );
        socketService.sendCanvasUpdate(activeCanvas.toObject(SERIALIZE_PROPERTIES as any), 'sync');
      }
    } catch (e) {
      console.error('Failed to redo canvas state', e);
    } finally {
      isRestoringHistoryRef.current = false;
    }
  }, [canvas, flushPendingHistory]);

  const handleBringForward = useCallback(() => {
    if (!selectedObject || !canvas) return;
    canvas.bringObjectForward(selectedObject);
    canvas.renderAll();
    socketService.sendCanvasUpdate(canvas.toJSON(), 'modify');
    pushHistory('Bring Forward');
  }, [canvas, selectedObject, pushHistory]);

  const handleSendBackward = useCallback(() => {
    if (!selectedObject || !canvas) return;
    canvas.sendObjectBackwards(selectedObject);
    canvas.renderAll();
    socketService.sendCanvasUpdate(canvas.toJSON(), 'modify');
    pushHistory('Send Backward');
  }, [canvas, selectedObject, pushHistory]);

  const handleBringToFront = useCallback(() => {
    if (!selectedObject || !canvas) return;
    canvas.bringObjectToFront(selectedObject);
    canvas.renderAll();
    socketService.sendCanvasUpdate(canvas.toJSON(), 'modify');
    pushHistory('Bring to Front');
  }, [canvas, selectedObject, pushHistory]);

  const handleSendToBack = useCallback(() => {
    if (!selectedObject || !canvas) return;
    canvas.sendObjectToBack(selectedObject);
    canvas.renderAll();
    socketService.sendCanvasUpdate(canvas.toJSON(), 'modify');
    pushHistory('Send to Back');
  }, [canvas, selectedObject, pushHistory]);

  const handleConvertToCurves = useCallback(() => {
    if (!canvas) return;
    const activeObj = canvas.getActiveObject();
    if (!activeObj || activeObj.type === 'activeselection') return;

    try {
      const pathObj = convertObjectToCurves(activeObj);
      if (!pathObj) return;

      const wasTextLike =
        activeObj.type === 'i-text' ||
        activeObj.type === 'text' ||
        activeObj.type === 'textbox' ||
        Boolean((activeObj as any).isTextOnPath || (activeObj as any).customType === 'text_on_path');

      if (pathObj !== activeObj) {
        const objects = canvas.getObjects();
        const prevIndex = objects.indexOf(activeObj);
        canvas.remove(activeObj);
        canvas.add(pathObj);
        if (prevIndex >= 0 && typeof canvas.moveObjectTo === 'function') {
          canvas.moveObjectTo(pathObj, prevIndex);
        }
      }

      canvas.setActiveObject(pathObj);
      canvas.requestRenderAll();
      setSelectedObject(pathObj);
      recordRepeatable({ type: 'convert_curves' }, 'Repeat Convert to Curves');
      socketService.sendCanvasUpdate(canvas.toObject(SERIALIZE_PROPERTIES as any), 'modify');
      pushHistory('Convert to Curves');
      if (wasTextLike) {
        handleSelectTool('shape');
        showToast('Converted text to editable curve nodes — drag any node with Shape Tool (F10)');
      } else {
        showToast('Converted to editable curves — use Shape Tool (F10) to edit nodes');
      }
    } catch (err) {
      console.error('Failed to convert to curves', err);
    }
  }, [canvas, pushHistory, recordRepeatable, handleSelectTool, showToast]);

  const handleBringIntoFocus = useCallback(() => {
    if (!canvas || !selectedObject) return;
    if (!isFocusMode) {
      preFocusViewRef.current = {
        zoom: zoomLevel,
        vpt: [...(canvas.viewportTransform || [1, 0, 0, 1, 0, 0])],
      };
    }
    const bound = selectedObject.getBoundingRect();
    const cw = canvas.getWidth() || 800;
    const ch = canvas.getHeight() || 600;
    const targetZoom = Math.max(
      0.01,
      Math.min(4096, Math.min((cw * 0.65) / Math.max(bound.width, 40), (ch * 0.65) / Math.max(bound.height, 40)))
    );
    const center = selectedObject.getCenterPoint();
    const tx = cw / 2 - center.x * targetZoom;
    const ty = ch / 2 - center.y * targetZoom;
    canvas.setViewportTransform([targetZoom, 0, 0, targetZoom, tx, ty]);
    setZoomLevel(Number(targetZoom.toFixed(4)));
    setIsFocusMode(true);
    canvas.requestRenderAll();
  }, [canvas, selectedObject, isFocusMode, zoomLevel]);

  const handleExitFocusMode = useCallback(() => {
    if (!canvas) return;
    if (preFocusViewRef.current) {
      const { zoom, vpt } = preFocusViewRef.current;
      canvas.setViewportTransform(vpt as any);
      setZoomLevel(zoom);
      preFocusViewRef.current = null;
    } else {
      canvas.setViewportTransform([1, 0, 0, 1, 0, 0]);
      setZoomLevel(0.85);
    }
    setIsFocusMode(false);
    canvas.requestRenderAll();
  }, [canvas]);

  const handleGroup = useCallback(() => {
    if (!canvas) return;
    const activeObj = canvas.getActiveObject();
    if (!activeObj || activeObj.type !== 'activeselection') {
      showToast('Select multiple objects first to Group (Ctrl+G)');
      return;
    }
    const sel = activeObj as fabric.ActiveSelection;
    const allObjs = canvas.getObjects();
    const objects = [...sel.getObjects()].sort(
      (a, b) => allObjs.indexOf(a) - allObjs.indexOf(b)
    );
    const indices = objects.map((o) => allObjs.indexOf(o)).filter((i) => i >= 0);
    const minIndex = indices.length > 0 ? Math.min(...indices) : allObjs.length;

    canvas.discardActiveObject();
    objects.forEach((o) => canvas.remove(o));
    const group = new fabric.Group(objects, { subTargetCheck: true });
    ensureObjectId(group, 'Group');
    canvas.insertAt(Math.min(minIndex, canvas.getObjects().length), group);
    canvas.setActiveObject(group);
    canvas.requestRenderAll();
    setSelectedObject(group);
    recordRepeatable({ type: 'group' }, 'Repeat Group');
    socketService.sendCanvasUpdate(canvas.toObject(SERIALIZE_PROPERTIES as any), 'modify');
    pushHistory('Group Objects');
    showToast(`Grouped ${objects.length} objects`);
  }, [canvas, pushHistory, showToast, recordRepeatable]);

  const handleUngroup = useCallback(() => {
    if (!canvas) return;
    const activeObj = canvas.getActiveObject();
    if (!activeObj || activeObj.type !== 'group') {
      showToast('Select a Group first to Ungroup (Ctrl+U)');
      return;
    }
    const group = activeObj as fabric.Group;
    const insertIndex = Math.max(0, canvas.getObjects().indexOf(group));
    const children = group.removeAll();
    canvas.discardActiveObject();
    canvas.remove(group);
    children.forEach((o) => {
      o.set({ selectable: true, evented: true });
      o.setCoords();
    });
    if (children.length > 0) {
      canvas.insertAt(Math.min(insertIndex, canvas.getObjects().length), ...children);
    }
    if (children.length === 1) {
      canvas.setActiveObject(children[0]);
      setSelectedObject(children[0]);
    } else if (children.length > 1) {
      const sel = new fabric.ActiveSelection(children, { canvas });
      canvas.setActiveObject(sel);
      setSelectedObject(sel);
    } else {
      setSelectedObject(null);
    }
    canvas.requestRenderAll();
    recordRepeatable({ type: 'ungroup' }, 'Repeat Ungroup');
    socketService.sendCanvasUpdate(canvas.toObject(SERIALIZE_PROPERTIES as any), 'modify');
    pushHistory('Ungroup Objects');
    showToast(`Ungrouped ${children.length} objects`);
  }, [canvas, pushHistory, showToast, recordRepeatable]);

  const handleUngroupAll = useCallback(() => {
    if (!canvas) return;
    const activeObj = canvas.getActiveObject();
    if (!activeObj || activeObj.type !== 'group') {
      showToast('Select a Group first to Ungroup All');
      return;
    }
    const group = activeObj as fabric.Group;
    const insertIndex = Math.max(0, canvas.getObjects().indexOf(group));

    const unpackRecursive = (g: fabric.Group): fabric.FabricObject[] => {
      const items = g.removeAll();
      const result: fabric.FabricObject[] = [];
      for (const item of items) {
        if (
          item.type === 'group' &&
          !(item as any).isTextOnPath &&
          (item as any).customType !== 'qrcode'
        ) {
          result.push(...unpackRecursive(item as fabric.Group));
        } else {
          item.set({ selectable: true, evented: true });
          item.setCoords();
          result.push(item);
        }
      }
      return result;
    };

    const allChildren = unpackRecursive(group);
    canvas.discardActiveObject();
    canvas.remove(group);
    if (allChildren.length > 0) {
      canvas.insertAt(Math.min(insertIndex, canvas.getObjects().length), ...allChildren);
    }
    if (allChildren.length === 1) {
      canvas.setActiveObject(allChildren[0]);
      setSelectedObject(allChildren[0]);
    } else if (allChildren.length > 1) {
      const sel = new fabric.ActiveSelection(allChildren, { canvas });
      canvas.setActiveObject(sel);
      setSelectedObject(sel);
    } else {
      setSelectedObject(null);
    }
    canvas.requestRenderAll();
    socketService.sendCanvasUpdate(canvas.toObject(SERIALIZE_PROPERTIES as any), 'modify');
    pushHistory('Ungroup All');
    showToast(`Ungrouped all into ${allChildren.length} objects`);
  }, [canvas, pushHistory, showToast]);

  const handleEnterGroupEdit = useCallback(
    (targetArg?: fabric.FabricObject, subTargetArg?: fabric.FabricObject | null) => {
      if (!canvas) return;
      const target = targetArg || selectedObject || canvas.getActiveObject();
      if (!target || target.type !== 'group') {
        showToast('Select a Group to edit its contents');
        return;
      }
      if (
        (target as any).isSymmetryGroup ||
        (target as any).isPowerClip ||
        (target as any).customType === 'powerclip' ||
        (target as any).isTextOnPath ||
        (target as any).customType === 'qrcode'
      ) {
        return;
      }

      const group = target as fabric.Group;
      const insertIndex = Math.max(0, canvas.getObjects().indexOf(group));
      const groupName = (group as any).name || 'Group';
      const groupMeta = {
        id: (group as any).id,
        name: groupName,
        opacity: group.opacity ?? 1,
        shadow: group.shadow,
        visible: group.visible !== false,
        isDimension: (group as any).isDimension,
        dimensionKind: (group as any).dimensionKind,
        dimensionData: (group as any).dimensionData,
      };

      const outerObjectStates = canvas
        .getObjects()
        .filter((o) => o !== group)
        .map((o) => ({
          obj: o,
          opacity: o.opacity ?? 1,
          selectable: o.selectable !== false,
          evented: o.evented !== false,
        }));

      outerObjectStates.forEach(({ obj }) => {
        obj.set({
          opacity: Math.min(obj.opacity ?? 1, 0.28),
          selectable: false,
          evented: false,
        });
      });

      const children = group.removeAll();
      canvas.discardActiveObject();
      canvas.remove(group);

      children.forEach((child) => {
        child.set({ selectable: true, evented: true });
        child.setCoords();
      });
      if (children.length > 0) {
        canvas.insertAt(Math.min(insertIndex, canvas.getObjects().length), ...children);
      }

      const level: GroupEditLevel = {
        id: groupMeta.id || `grp-${Date.now()}`,
        groupName,
        insertIndex,
        groupMeta,
        outerObjectStates,
      };
      groupEditStackRef.current = [...groupEditStackRef.current, level];
      setGroupEditStack([...groupEditStackRef.current]);
      setActiveTool('pick');

      if (subTargetArg && children.includes(subTargetArg)) {
        canvas.setActiveObject(subTargetArg);
        setSelectedObject(subTargetArg);
      } else {
        setSelectedObject(null);
      }
      canvas.requestRenderAll();
      showToast(`Editing "${groupName}" — Double-click empty area or press Esc to finish`);
    },
    [canvas, selectedObject, showToast]
  );

  const handleExitGroupEdit = useCallback(
    (exitAll: boolean = false) => {
      if (!canvas || groupEditStackRef.current.length === 0) return;

      const exitOneLevel = (): fabric.FabricObject | null => {
        const stack = [...groupEditStackRef.current];
        const level = stack.pop();
        if (!level) return null;

        const lockedOuterSet = new Set<fabric.FabricObject>();
        stack.forEach((ancestor) => {
          ancestor.outerObjectStates.forEach((s) => lockedOuterSet.add(s.obj));
        });
        level.outerObjectStates.forEach((s) => lockedOuterSet.add(s.obj));

        const groupChildren = canvas.getObjects().filter((o) => !lockedOuterSet.has(o));
        canvas.discardActiveObject();
        groupChildren.forEach((c) => canvas.remove(c));

        let rebuiltGroup: fabric.Group | null = null;
        if (groupChildren.length > 0) {
          rebuiltGroup = new fabric.Group(groupChildren, {
            subTargetCheck: true,
            opacity: level.groupMeta.opacity ?? 1,
            shadow: level.groupMeta.shadow,
            visible: level.groupMeta.visible !== false,
          });
          (rebuiltGroup as any).id = level.groupMeta.id;
          (rebuiltGroup as any).name = level.groupMeta.name;
          if (level.groupMeta.isDimension) {
            (rebuiltGroup as any).isDimension = true;
            (rebuiltGroup as any).dimensionKind = level.groupMeta.dimensionKind;
            const prevDimData = level.groupMeta.dimensionData as DimensionData | undefined;
            const textChild = groupChildren.find((c: any) => c.type === 'i-text' || c.type === 'text') as any;
            if (prevDimData && textChild) {
              const c = rebuiltGroup.getCenterPoint();
              (rebuiltGroup as any).dimensionData = {
                ...prevDimData,
                fontSize: textChild.fontSize || prevDimData.fontSize,
                fontFamily: textChild.fontFamily || prevDimData.fontFamily,
                fontWeight: String(textChild.fontWeight || prevDimData.fontWeight),
                fontStyle: String(textChild.fontStyle || prevDimData.fontStyle),
                underline: !!textChild.underline,
                textColor: typeof textChild.fill === 'string' ? textChild.fill : prevDimData.textColor,
                textBackgroundColor:
                  typeof textChild.backgroundColor === 'string'
                    ? textChild.backgroundColor
                    : prevDimData.textBackgroundColor,
                labelText: typeof textChild.text === 'string' ? textChild.text : prevDimData.labelText,
                origCenterX: c.x,
                origCenterY: c.y,
              };
            } else if (prevDimData) {
              (rebuiltGroup as any).dimensionData = prevDimData;
            }
          }
          ensureObjectId(rebuiltGroup, level.groupName);
          canvas.insertAt(Math.min(level.insertIndex, canvas.getObjects().length), rebuiltGroup);
        }

        level.outerObjectStates.forEach((s) => {
          s.obj.set({
            opacity: s.opacity,
            selectable: s.selectable,
            evented: s.evented,
          });
          s.obj.setCoords();
        });

        groupEditStackRef.current = stack;
        return rebuiltGroup;
      };

      let lastGroup = exitOneLevel();
      if (exitAll) {
        while (groupEditStackRef.current.length > 0) {
          lastGroup = exitOneLevel();
        }
      }

      setGroupEditStack([...groupEditStackRef.current]);
      if (lastGroup) {
        canvas.setActiveObject(lastGroup);
        setSelectedObject(lastGroup);
      } else {
        setSelectedObject(null);
      }
      canvas.requestRenderAll();

      if (groupEditStackRef.current.length === 0) {
        socketService.sendCanvasUpdate(canvas.toObject(SERIALIZE_PROPERTIES as any), 'modify');
        pushHistory('Edit Group');
        showToast('Finished editing group');
      } else {
        const parentName = groupEditStackRef.current[groupEditStackRef.current.length - 1].groupName;
        showToast(`Returned to "${parentName}"`);
      }
    },
    [canvas, pushHistory, showToast]
  );

  const handleShapeOperation = useCallback(
    (op: ShapeOperation) => {
      if (!canvas) return;
      const res = executeShapeOperation(canvas, op);
      if (!res.ok) {
        showToast(res.message);
        return;
      }
      setSelectedObject(canvas.getActiveObject() || null);
      setHasCanvasObjects(canvas.getObjects().length > 0);
      recordRepeatable({ type: 'shape', payload: { op } }, `Repeat ${res.label || 'Shape'}`);
      socketService.sendCanvasUpdate(canvas.toObject(SERIALIZE_PROPERTIES as any), 'modify');
      pushHistory(res.label || 'Shaping');
      showToast(res.message);
    },
    [canvas, pushHistory, showToast, recordRepeatable]
  );

  const handleBreakApart = useCallback(() => {
    if (!canvas) return;
    const targetObj = canvas.getActiveObject() || selectedObject;
    if (!targetObj) return;

    if (targetObj.type === 'group') {
      handleUngroup();
    } else if (targetObj.type === 'path') {
      const pieces = breakApartCombinedPath(targetObj as fabric.Path);
      if (pieces && pieces.length > 1) {
        const allObjs = canvas.getObjects();
        const prevIdx = Math.max(0, allObjs.indexOf(targetObj));
        canvas.discardActiveObject();
        canvas.remove(targetObj);
        canvas.insertAt(Math.min(prevIdx, canvas.getObjects().length), ...pieces);
        const sel = new fabric.ActiveSelection(pieces, { canvas });
        canvas.setActiveObject(sel);
        setSelectedObject(sel);
        canvas.requestRenderAll();
        recordRepeatable({ type: 'break_apart' }, 'Repeat Break Apart');
        socketService.sendCanvasUpdate(canvas.toObject(SERIALIZE_PROPERTIES as any), 'modify');
        pushHistory('Break Apart Curve');
        showToast(`Broke apart into ${pieces.length} curve objects`);
      }
    } else if (
      targetObj.type === 'i-text' ||
      targetObj.type === 'text' ||
      targetObj.type === 'textbox'
    ) {
      const lines = breakApartTextObject(canvas, targetObj, {
        isPowerClipContent: Boolean(powerClipEditingObj),
      });
      if (lines && lines.length > 0) {
        const activeAfter = canvas.getActiveObject() || null;
        setSelectedObject(activeAfter);
        setHasCanvasObjects(canvas.getObjects().length > 0);
        recordRepeatable({ type: 'break_apart' }, 'Repeat Break Apart');
        socketService.sendCanvasUpdate(canvas.toObject(SERIALIZE_PROPERTIES as any), 'modify');
        pushHistory('Break Apart Text');
        showToast(`Broke apart into ${lines.length} text line${lines.length === 1 ? '' : 's'}`);
      }
    }
  }, [canvas, selectedObject, handleUngroup, powerClipEditingObj, pushHistory, showToast, recordRepeatable]);

  const handleToggleHide = useCallback(() => {
    if (!canvas || !selectedObject) return;
    selectedObject.set('visible', !selectedObject.visible);
    if (!selectedObject.visible) {
      canvas.discardActiveObject();
      setSelectedObject(null);
    }
    canvas.renderAll();
    socketService.sendCanvasUpdate(canvas.toJSON(), 'modify');
  }, [canvas, selectedObject]);

  const handleToggleLock = useCallback(() => {
    if (!canvas || !selectedObject) return;
    const isLocked = !(selectedObject as any).isLocked;
    (selectedObject as any).isLocked = isLocked;
    selectedObject.set({
      lockMovementX: isLocked,
      lockMovementY: isLocked,
      lockRotation: isLocked,
      lockScalingX: isLocked,
      lockScalingY: isLocked,
      hasControls: !isLocked,
    });
    canvas.renderAll();
    socketService.sendCanvasUpdate(canvas.toJSON(), 'modify');
  }, [canvas, selectedObject]);

  const handleAlignToPixelGrid = useCallback(() => {
    if (!canvas || !selectedObject) return;
    selectedObject.set({
      left: Math.round(selectedObject.left || 0),
      top: Math.round(selectedObject.top || 0),
    });
    selectedObject.setCoords();
    canvas.renderAll();
    socketService.sendCanvasUpdate(canvas.toJSON(), 'modify');
    pushHistory('Align to Pixel Grid');
  }, [canvas, selectedObject, pushHistory]);

  const handleAlign = useCallback(
    (alignment: AlignMode, target: AlignTarget = 'objects') => {
      if (!canvas) return;
      alignObjects(canvas, alignment, pageConfig.width, pageConfig.height, target);
      const activeAfter = canvas.getActiveObject() || null;
      setSelectedObject(activeAfter);
      syncSmartDuplicatePosition(activeAfter);
      recordRepeatable({ type: 'align', payload: { alignment, target } }, 'Repeat Align');
      pushHistory('Align');
    },
    [canvas, pageConfig.width, pageConfig.height, pushHistory, recordRepeatable, syncSmartDuplicatePosition]
  );

  const handleDistribute = useCallback(
    (mode: DistributeMode) => {
      if (!canvas) return;
      const didDistribute = distributeObjects(canvas, mode);
      if (!didDistribute) {
        showToast('Select 3 or more objects to distribute');
        return;
      }
      const activeAfter = canvas.getActiveObject() || null;
      setSelectedObject(activeAfter);
      syncSmartDuplicatePosition(activeAfter);
      socketService.sendCanvasUpdate(canvas.toObject(SERIALIZE_PROPERTIES as any), 'modify');
      pushHistory(`Distribute (${mode})`);
      const modeLabels: Record<DistributeMode, string> = {
        horizontal: 'Equal Horizontal Spacing',
        vertical: 'Equal Vertical Spacing',
        left: 'Distribute Left',
        center: 'Distribute Center Vertically',
        right: 'Distribute Right',
        top: 'Distribute Top',
        middle: 'Distribute Center Horizontally',
        bottom: 'Distribute Bottom',
      };
      showToast(modeLabels[mode]);
    },
    [canvas, pushHistory, showToast, syncSmartDuplicatePosition]
  );

  const syncSymmetryMirrors = useCallback(
    async (cfgOverride?: SymmetryConfig) => {
      if (!canvas) return;
      const cfg = cfgOverride || symmetryEditingConfigRef.current;
      if (!cfg) return;

      const seq = ++symmetrySyncSeqRef.current;
      const primaries = canvas
        .getObjects()
        .filter((o) => (o as any).isSymmetryPrimary && !(o as any).isSymmetryMirror);
      const transforms = getSymmetryTransforms(cfg);

      const cloneJobs: Promise<fabric.FabricObject>[] = [];
      for (const p of primaries) {
        for (let idx = 0; idx < transforms.length; idx++) {
          cloneJobs.push(cloneAndTransformSymmetryObject(p, transforms[idx], idx));
        }
      }

      const newMirrors = await Promise.all(cloneJobs);
      if (seq !== symmetrySyncSeqRef.current || !symmetryEditingConfigRef.current) {
        return;
      }

      isSyncingSymmetryRef.current = true;
      try {
        const oldMirrors = canvas.getObjects().filter((o) => (o as any).isSymmetryMirror);
        oldMirrors.forEach((m) => canvas.remove(m));

        if (newMirrors.length > 0) {
          const allObjs = canvas.getObjects();
          const firstPrimaryIdx = allObjs.findIndex((o) => (o as any).isSymmetryPrimary);
          const insertIdx = firstPrimaryIdx >= 0 ? firstPrimaryIdx : allObjs.length;
          canvas.insertAt(insertIdx, ...newMirrors);
        }
        canvas.requestRenderAll();
      } finally {
        isSyncingSymmetryRef.current = false;
      }
    },
    [canvas]
  );

  const handleEditSymmetry = useCallback(
    async (targetArg?: any) => {
      if (!canvas) return;
      if (symmetryEditingConfigRef.current) {
        showToast('Already editing Symmetry');
        return;
      }
      const target = targetArg || selectedObject || canvas.getActiveObject();
      if (!target || !(target as any).isSymmetryGroup || target.type !== 'group') {
        showToast('Select a Symmetry group to edit');
        return;
      }

      try {
        const group = target as fabric.Group;
        const insertIndex = Math.max(0, canvas.getObjects().indexOf(group));
        const storedCfg: SymmetryConfig = (group as any).symmetryConfig || {
          centerX: group.getCenterPoint().x,
          centerY: group.getCenterPoint().y,
          angleDeg: 0,
          mirrorLines: 1,
        };
        const localAxis = (group as any).symmetryLocalAxis as { x: number; y: number } | undefined;
        const groupMatrix = group.calcTransformMatrix();
        const sceneCenterPt = localAxis
          ? new fabric.Point(localAxis.x, localAxis.y).transform(groupMatrix)
          : group.getCenterPoint();
        const transformedCfg = transformSymmetryConfigByGroup(storedCfg, group);
        const nextCfg: SymmetryConfig = {
          centerX: sceneCenterPt.x,
          centerY: sceneCenterPt.y,
          angleDeg: transformedCfg.angleDeg,
          mirrorLines: Math.max(1, Math.min(12, Math.round(storedCfg.mirrorLines || 1))),
        };

        const children = group.removeAll();
        let primaries = children.filter((c) => !(c as any).isSymmetryMirror);
        if (primaries.length === 0 && children.length > 0) {
          primaries = [children[0]];
        }

        isSyncingSymmetryRef.current = true;
        try {
          canvas.discardActiveObject();
          canvas.remove(group);
          primaries.forEach((p) => {
            (p as any).isSymmetryPrimary = true;
            delete (p as any).isSymmetryMirror;
            p.set({ selectable: true, evented: true });
            p.setCoords();
          });
          if (primaries.length > 0) {
            canvas.insertAt(Math.min(insertIndex, canvas.getObjects().length), ...primaries);
          }
        } finally {
          isSyncingSymmetryRef.current = false;
        }

        symmetryEditingConfigRef.current = nextCfg;
        setSymmetryEditingConfig(nextCfg);
        setActiveTool('pick');

        if (primaries.length === 1) {
          canvas.setActiveObject(primaries[0]);
          setSelectedObject(primaries[0]);
        } else if (primaries.length > 1) {
          const sel = new fabric.ActiveSelection(primaries, { canvas });
          canvas.setActiveObject(sel);
          setSelectedObject(sel);
        } else {
          setSelectedObject(null);
        }

        await syncSymmetryMirrors(nextCfg);
        showToast('Editing Symmetry — drag axis or edit primary objects');
      } catch (e) {
        console.error('Failed to edit symmetry', e);
      }
    },
    [canvas, selectedObject, syncSymmetryMirrors, showToast]
  );

  const handleCreateSymmetry = useCallback(async () => {
    if (!canvas) return;
    if (symmetryEditingConfigRef.current) {
      showToast('Already editing Symmetry — finish editing first');
      return;
    }

    const active = selectedObject || canvas.getActiveObject();
    if (active && (active as any).isSymmetryGroup) {
      await handleEditSymmetry(active);
      return;
    }

    try {
      let primaries: fabric.FabricObject[] = [];
      let cfg: SymmetryConfig;

      if (active) {
        if (active.type === 'activeselection') {
          const sel = active as fabric.ActiveSelection;
          primaries = [...sel.getObjects()];
          canvas.discardActiveObject();
        } else {
          primaries = [active];
        }

        let minX = Infinity;
        let maxX = -Infinity;
        let minY = Infinity;
        let maxY = -Infinity;
        primaries.forEach((p) => {
          (p as any).isSymmetryPrimary = true;
          delete (p as any).isSymmetryMirror;
          p.setCoords();
          const b = p.getBoundingRect();
          minX = Math.min(minX, b.left);
          maxX = Math.max(maxX, b.left + b.width);
          minY = Math.min(minY, b.top);
          maxY = Math.max(maxY, b.top + b.height);
        });

        cfg = {
          centerX: Number.isFinite(maxX) ? maxX + 16 : pageConfig.width / 2,
          centerY: Number.isFinite(minY) && Number.isFinite(maxY) ? (minY + maxY) / 2 : pageConfig.height / 2,
          angleDeg: 0,
          mirrorLines: 1,
        };
      } else {
        cfg = {
          centerX: pageConfig.width / 2,
          centerY: pageConfig.height / 2,
          angleDeg: 0,
          mirrorLines: 1,
        };
      }

      symmetryEditingConfigRef.current = cfg;
      setSymmetryEditingConfig(cfg);
      setActiveTool('pick');

      if (primaries.length === 1) {
        canvas.setActiveObject(primaries[0]);
        setSelectedObject(primaries[0]);
      } else if (primaries.length > 1) {
        const sel = new fabric.ActiveSelection(primaries, { canvas });
        canvas.setActiveObject(sel);
        setSelectedObject(sel);
      }

      await syncSymmetryMirrors(cfg);
      pushHistory('Create Symmetry');
      showToast('Symmetry editing started — adjust mirror lines or edit primary object');
    } catch (e) {
      console.error('Failed to create symmetry', e);
    }
  }, [canvas, selectedObject, pageConfig.width, pageConfig.height, handleEditSymmetry, syncSymmetryMirrors, pushHistory, showToast]);

  const handleFinishSymmetry = useCallback(async () => {
    if (!canvas || !symmetryEditingConfigRef.current) return;
    const cfg = { ...symmetryEditingConfigRef.current };

    try {
      await syncSymmetryMirrors(cfg);

      const allObjs = canvas.getObjects();
      const primaries = allObjs.filter((o) => (o as any).isSymmetryPrimary && !(o as any).isSymmetryMirror);
      const mirrors = allObjs.filter((o) => (o as any).isSymmetryMirror);

      symmetrySyncSeqRef.current++;
      symmetryEditingConfigRef.current = null;
      setSymmetryEditingConfig(null);

      if (primaries.length === 0) {
        isSyncingSymmetryRef.current = true;
        try {
          mirrors.forEach((m) => canvas.remove(m));
          canvas.requestRenderAll();
        } finally {
          isSyncingSymmetryRef.current = false;
        }
        showToast('Exited Symmetry editing');
        return;
      }

      const memberIndices = [...primaries, ...mirrors]
        .map((o) => allObjs.indexOf(o))
        .filter((i) => i >= 0);
      const insertIndex = memberIndices.length > 0 ? Math.min(...memberIndices) : allObjs.length;

      isSyncingSymmetryRef.current = true;
      let symGroup: fabric.Group;
      try {
        canvas.discardActiveObject();
        [...primaries, ...mirrors].forEach((o) => canvas.remove(o));

        symGroup = new fabric.Group([...primaries, ...mirrors], {
          subTargetCheck: true,
        });
        const invMatrix = fabric.util.invertTransform(symGroup.calcTransformMatrix());
        const localAxisPt = new fabric.Point(cfg.centerX, cfg.centerY).transform(invMatrix);
        (symGroup as any).isSymmetryGroup = true;
        (symGroup as any).symmetryConfig = cfg;
        (symGroup as any).symmetryLocalAxis = { x: localAxisPt.x, y: localAxisPt.y };
        ensureObjectId(symGroup, 'Symmetry Group');

        canvas.insertAt(Math.min(insertIndex, canvas.getObjects().length), symGroup);
        canvas.setActiveObject(symGroup);
        setSelectedObject(symGroup);
        canvas.requestRenderAll();
      } finally {
        isSyncingSymmetryRef.current = false;
      }

      socketService.sendCanvasUpdate(canvas.toObject(SERIALIZE_PROPERTIES as any), 'modify');
      pushHistory('Finish Editing Symmetry');
      showToast('Finished editing Symmetry');
    } catch (e) {
      console.error('Failed to finish symmetry editing', e);
    }
  }, [canvas, syncSymmetryMirrors, pushHistory, showToast]);

  const handleRemoveSymmetry = useCallback(() => {
    if (!canvas) return;

    if (symmetryEditingConfigRef.current) {
      symmetrySyncSeqRef.current++;
      symmetryEditingConfigRef.current = null;
      setSymmetryEditingConfig(null);

      isSyncingSymmetryRef.current = true;
      try {
        canvas.discardActiveObject();
        const allObjs = canvas.getObjects();
        const mirrors = allObjs.filter((o) => (o as any).isSymmetryMirror);
        const primaries = allObjs.filter((o) => (o as any).isSymmetryPrimary && !(o as any).isSymmetryMirror);
        mirrors.forEach((m) => canvas.remove(m));
        primaries.forEach((p) => {
          delete (p as any).isSymmetryPrimary;
          p.set({ selectable: true, evented: true });
          p.setCoords();
        });
        if (primaries.length === 1) {
          canvas.setActiveObject(primaries[0]);
          setSelectedObject(primaries[0]);
        } else if (primaries.length > 1) {
          const sel = new fabric.ActiveSelection(primaries, { canvas });
          canvas.setActiveObject(sel);
          setSelectedObject(sel);
        } else {
          setSelectedObject(null);
        }
        canvas.requestRenderAll();
      } finally {
        isSyncingSymmetryRef.current = false;
      }

      socketService.sendCanvasUpdate(canvas.toObject(SERIALIZE_PROPERTIES as any), 'modify');
      pushHistory('Remove Symmetry');
      showToast('Removed Symmetry');
      return;
    }

    const target = selectedObject || canvas.getActiveObject();
    if (!target || !(target as any).isSymmetryGroup || target.type !== 'group') {
      showToast('Select a Symmetry group to remove symmetry');
      return;
    }

    const group = target as fabric.Group;
    const insertIndex = Math.max(0, canvas.getObjects().indexOf(group));
    const children = group.removeAll();
    let primaries = children.filter((c) => !(c as any).isSymmetryMirror);
    if (primaries.length === 0 && children.length > 0) {
      primaries = [children[0]];
    }

    canvas.discardActiveObject();
    canvas.remove(group);
    primaries.forEach((p) => {
      delete (p as any).isSymmetryPrimary;
      delete (p as any).isSymmetryMirror;
      delete (p as any).symmetryCopyIndex;
      p.set({ selectable: true, evented: true });
      p.setCoords();
    });
    if (primaries.length > 0) {
      canvas.insertAt(Math.min(insertIndex, canvas.getObjects().length), ...primaries);
    }
    if (primaries.length === 1) {
      canvas.setActiveObject(primaries[0]);
      setSelectedObject(primaries[0]);
    } else if (primaries.length > 1) {
      const sel = new fabric.ActiveSelection(primaries, { canvas });
      canvas.setActiveObject(sel);
      setSelectedObject(sel);
    } else {
      setSelectedObject(null);
    }
    canvas.requestRenderAll();
    socketService.sendCanvasUpdate(canvas.toObject(SERIALIZE_PROPERTIES as any), 'modify');
    pushHistory('Remove Symmetry');
    showToast('Removed Symmetry');
  }, [canvas, selectedObject, pushHistory, showToast]);

  const handleBreakSymmetryLink = useCallback(() => {
    if (!canvas) return;

    if (symmetryEditingConfigRef.current) {
      symmetrySyncSeqRef.current++;
      symmetryEditingConfigRef.current = null;
      setSymmetryEditingConfig(null);

      const allObjs = canvas.getObjects();
      const symMembers = allObjs.filter(
        (o) => (o as any).isSymmetryPrimary || (o as any).isSymmetryMirror
      );
      symMembers.forEach((o) => {
        delete (o as any).isSymmetryPrimary;
        delete (o as any).isSymmetryMirror;
        delete (o as any).symmetryCopyIndex;
        o.set({ selectable: true, evented: true });
        o.setCoords();
      });
      canvas.discardActiveObject();
      if (symMembers.length === 1) {
        canvas.setActiveObject(symMembers[0]);
        setSelectedObject(symMembers[0]);
      } else if (symMembers.length > 1) {
        const sel = new fabric.ActiveSelection(symMembers, { canvas });
        canvas.setActiveObject(sel);
        setSelectedObject(sel);
      } else {
        setSelectedObject(null);
      }
      canvas.requestRenderAll();
      socketService.sendCanvasUpdate(canvas.toObject(SERIALIZE_PROPERTIES as any), 'modify');
      pushHistory('Break Symmetry Link');
      showToast('Broke Symmetry link — all objects are now independent');
      return;
    }

    const target = selectedObject || canvas.getActiveObject();
    if (!target || !(target as any).isSymmetryGroup || target.type !== 'group') {
      showToast('Select a Symmetry group to break symmetry link');
      return;
    }

    const group = target as fabric.Group;
    const insertIndex = Math.max(0, canvas.getObjects().indexOf(group));
    const children = group.removeAll();
    canvas.discardActiveObject();
    canvas.remove(group);
    children.forEach((c) => {
      delete (c as any).isSymmetryPrimary;
      delete (c as any).isSymmetryMirror;
      delete (c as any).symmetryCopyIndex;
      c.set({ selectable: true, evented: true });
      c.setCoords();
    });
    if (children.length > 0) {
      canvas.insertAt(Math.min(insertIndex, canvas.getObjects().length), ...children);
    }
    if (children.length === 1) {
      canvas.setActiveObject(children[0]);
      setSelectedObject(children[0]);
    } else if (children.length > 1) {
      const sel = new fabric.ActiveSelection(children, { canvas });
      canvas.setActiveObject(sel);
      setSelectedObject(sel);
    } else {
      setSelectedObject(null);
    }
    canvas.requestRenderAll();
    socketService.sendCanvasUpdate(canvas.toObject(SERIALIZE_PROPERTIES as any), 'modify');
    pushHistory('Break Symmetry Link');
    showToast('Broke Symmetry link — all copies are now independent objects');
  }, [canvas, selectedObject, pushHistory, showToast]);

  const handleUpdateSymmetryConfig = useCallback(
    (patch: Partial<SymmetryConfig>) => {
      const cur = symmetryEditingConfigRef.current;
      if (!cur) return;
      const next: SymmetryConfig = {
        ...cur,
        ...patch,
        mirrorLines: Math.max(1, Math.min(12, Math.round((patch.mirrorLines ?? cur.mirrorLines) || 1))),
      };
      symmetryEditingConfigRef.current = next;
      setSymmetryEditingConfig(next);
      void syncSymmetryMirrors(next);
    },
    [syncSymmetryMirrors]
  );

  // Live Symmetry canvas sync listener while editing Symmetry
  useEffect(() => {
    if (!canvas || !symmetryEditingConfig) return;

    const handleLiveTransform = (opt: any) => {
      if (isSyncingSymmetryRef.current) return;
      const target = opt?.target;
      if (target && (target as any).isSymmetryMirror) return;
      void syncSymmetryMirrors();
    };

    const handleObjectAdded = (opt: any) => {
      if (isSyncingSymmetryRef.current) return;
      const target = opt?.target;
      if (
        !target ||
        (target as any).isSymmetryMirror ||
        (target as any).excludeFromExport ||
        (target as any).isDimension
      ) {
        return;
      }
      (target as any).isSymmetryPrimary = true;
      void syncSymmetryMirrors();
    };

    const handleObjectRemoved = (opt: any) => {
      if (isSyncingSymmetryRef.current) return;
      const target = opt?.target;
      if (target && (target as any).isSymmetryPrimary) {
        void syncSymmetryMirrors();
      }
    };

    canvas.on('object:moving', handleLiveTransform);
    canvas.on('object:scaling', handleLiveTransform);
    canvas.on('object:rotating', handleLiveTransform);
    canvas.on('object:skewing', handleLiveTransform);
    canvas.on('object:modified', handleLiveTransform);
    canvas.on('text:changed', handleLiveTransform);
    canvas.on('object:added', handleObjectAdded);
    canvas.on('object:removed', handleObjectRemoved);

    return () => {
      canvas.off('object:moving', handleLiveTransform);
      canvas.off('object:scaling', handleLiveTransform);
      canvas.off('object:rotating', handleLiveTransform);
      canvas.off('object:skewing', handleLiveTransform);
      canvas.off('object:modified', handleLiveTransform);
      canvas.off('text:changed', handleLiveTransform);
      canvas.off('object:added', handleObjectAdded);
      canvas.off('object:removed', handleObjectRemoved);
    };
  }, [canvas, !!symmetryEditingConfig, syncSymmetryMirrors]);

  const syncSelectedObjectProperties = useCallback(
    (targetObj?: fabric.FabricObject | null) => {
      const activeCanvas = canvasRef.current || canvas;
      const obj = targetObj !== undefined ? targetObj : activeCanvas?.getActiveObject() || null;
      if (!obj) return;
      const anchorPt = getObjectAnchorCoords(obj, objectOriginRef.current);
      const isMulti = obj.type === 'activeselection';
      const w = (obj.width || 0) * (obj.scaleX || 1);
      const h = (obj.height || 0) * (obj.scaleY || 1);
      const ang = obj.angle || 0;
      setProperties((prev) => ({
        ...prev,
        x: isMulti ? Math.round(anchorPt.x) : anchorPt.x,
        y: isMulti ? Math.round(anchorPt.y) : anchorPt.y,
        width: isMulti ? Math.round(w) : w,
        height: isMulti ? Math.round(h) : h,
        angle: isMulti ? Math.round(ang) : ang,
      }));
    },
    [canvas]
  );

  // Live Parametric & Constraints Solver (keeps GCON & DCON enforced during moves/edits)
  useEffect(() => {
    if (!canvas) return;

    const runLiveSolve = (opt: any, isFinal: boolean) => {
      if (isSolvingParametricRef.current || isRestoringHistoryRef.current) return;
      const st = parametricStateRef.current;
      if (st.dimConstraints.length === 0 && st.geomConstraints.length === 0) return;

      const target = opt?.target;
      if (!target || (target as any).excludeFromExport || (target as any).isDimension) return;

      const isMultiSel = target.type === 'activeselection';
      // Never mutate ActiveSelection children mid-drag (getCenterPoint returns scene coords while children live in group-local coords)
      if (isMultiSel && !isFinal) return;

      const movedIds = isMultiSel
        ? (target as fabric.ActiveSelection)
            .getObjects()
            .map((o) => (o as any).id as string | undefined)
            .filter((id): id is string => Boolean(id))
        : undefined;
      const movedId = !isMultiSel ? ((target as any).id as string | undefined) : undefined;

      isSolvingParametricRef.current = true;
      try {
        const res = solveParametricSystem(canvas, st, pageConfig.units, {
          movedObjectId: movedId,
          movedObjectIds: movedIds,
          iterations: isFinal ? 10 : 5,
          preserveActiveSelectionDuringDrag: !isFinal,
        });
        if (res.nextState !== st) {
          parametricStateRef.current = res.nextState;
          setParametricState(res.nextState);
        }
        if (res.mutated) {
          (canvas as any).fire('parametric:updated');
          if (isFinal) {
            const activeAfter = canvas.getActiveObject() || null;
            setSelectedObject(activeAfter);
            syncSelectedObjectProperties(activeAfter);
          }
        }
      } finally {
        isSolvingParametricRef.current = false;
      }
    };

    const onLive = (opt: any) => runLiveSolve(opt, false);
    const onFinal = (opt: any) => runLiveSolve(opt, true);
    const onRemoved = () => {
      if (isRestoringHistoryRef.current || isSolvingParametricRef.current) return;
      const st = parametricStateRef.current;
      if (st.dimConstraints.length === 0 && st.geomConstraints.length === 0) return;
      const pruned = pruneOrphanedConstraints(canvas, st);
      if (pruned !== st) {
        parametricStateRef.current = pruned;
        setParametricState(pruned);
        (canvas as any).fire('parametric:updated');
      }
    };

    canvas.on('object:moving', onLive);
    canvas.on('object:scaling', onLive);
    canvas.on('object:rotating', onLive);
    canvas.on('object:modified', onFinal);
    canvas.on('object:removed', onRemoved);

    return () => {
      canvas.off('object:moving', onLive);
      canvas.off('object:scaling', onLive);
      canvas.off('object:rotating', onLive);
      canvas.off('object:modified', onFinal);
      canvas.off('object:removed', onRemoved);
    };
  }, [canvas, pageConfig.units, syncSelectedObjectProperties]);

  // Smart Duplicate Offset & Last Transform Tracking for Ctrl+D and Ctrl+R
  useEffect(() => {
    if (!canvas) return;

    const handleBeforeTransform = (opt: any) => {
      const t = opt?.transform?.target || canvas.getActiveObject();
      if (!t || (t as any).excludeFromExport || (t as any).isDimension) {
        transformStartRef.current = null;
        return;
      }
      const c = t.getCenterPoint();
      transformStartRef.current = {
        ids: getTargetObjectIds(t),
        center: { x: c.x, y: c.y },
        angle: t.angle || 0,
        scaleX: t.scaleX || 1,
        scaleY: t.scaleY || 1,
      };
    };

    const handleObjectModifiedForRepeatAndDuplicate = (opt: any) => {
      if (isRestoringHistoryRef.current) return;
      const target = opt?.target;
      if (!target || (target as any).excludeFromExport || (target as any).isDimension) return;

      const modIds = getTargetObjectIds(target);
      const newCenter = target.getCenterPoint();
      const newAngle = target.angle || 0;

      // 1. Update Smart Duplicate step distance if the active duplicate was repositioned/rotated
      if (smartDuplicateRef.current) {
        smartDuplicateRef.current = updateSmartDuplicateFromTransform(
          smartDuplicateRef.current,
          modIds,
          { x: newCenter.x, y: newCenter.y },
          newAngle
        );
      }

      // 2. Record relative interactive transform (Move / Scale / Rotate) for Repeat (Ctrl+R)
      const start = transformStartRef.current;
      transformStartRef.current = null;
      if (start && modIds.length > 0 && start.ids.join(',') === modIds.join(',')) {
        const dx = newCenter.x - start.center.x;
        const dy = newCenter.y - start.center.y;
        const dAngle = newAngle - start.angle;
        const scaleRatioX = start.scaleX !== 0 ? (target.scaleX || 1) / start.scaleX : 1;
        const scaleRatioY = start.scaleY !== 0 ? (target.scaleY || 1) / start.scaleY : 1;

        const moved = Math.abs(dx) > 0.05 || Math.abs(dy) > 0.05;
        const rotated = Math.abs(dAngle) > 0.05;
        const scaled = Math.abs(scaleRatioX - 1) > 0.001 || Math.abs(scaleRatioY - 1) > 0.001;

        if (moved || rotated || scaled) {
          const actionLabel = rotated
            ? 'Repeat Rotate'
            : scaled
              ? 'Repeat Scale'
              : 'Repeat Move';
          recordRepeatable(
            {
              type: 'transform',
              payload: { dx, dy, scaleRatioX, scaleRatioY, dAngle },
            },
            actionLabel
          );
        }
      }
    };

    canvas.on('before:transform', handleBeforeTransform);
    canvas.on('object:modified', handleObjectModifiedForRepeatAndDuplicate);

    return () => {
      canvas.off('before:transform', handleBeforeTransform);
      canvas.off('object:modified', handleObjectModifiedForRepeatAndDuplicate);
    };
  }, [canvas, recordRepeatable]);

  const handleUpdateParametricState = useCallback(
    (next: ParametricState, solve = false, explicitDrivenIds?: string[]) => {
      if (!canvas || !solve) {
        parametricStateRef.current = next;
        setParametricState(next);
        if (canvas) (canvas as any).fire('parametric:updated');
        return;
      }
      const prev = parametricStateRef.current;
      const evalNext = evaluateParametricExpressions(next, pageConfig.units);
      const drivenIds = new Set<string>(explicitDrivenIds || []);
      const prevDimMap = new Map(prev.dimConstraints.map((d) => [d.id, d]));
      for (const d of evalNext.dimConstraints) {
        const old = prevDimMap.get(d.id);
        if (
          !old ||
          old.expression !== d.expression ||
          Math.abs((old.value ?? NaN) - (d.value ?? NaN)) > 1e-6
        ) {
          for (const id of d.objectIds) drivenIds.add(id);
        }
      }
      isSolvingParametricRef.current = true;
      try {
        const res = solveParametricSystem(canvas, next, pageConfig.units, {
          movedObjectIds: drivenIds.size > 0 ? Array.from(drivenIds) : undefined,
          iterations: 12,
        });
        parametricStateRef.current = res.nextState;
        setParametricState(res.nextState);
        const activeAfter = canvas.getActiveObject() || null;
        setSelectedObject(activeAfter);
        syncSelectedObjectProperties(activeAfter);
        (canvas as any).fire('parametric:updated');
        if (res.mutated) {
          canvas.requestRenderAll();
          setHasCanvasObjects(canvas.getObjects().length > 0);
          socketService.sendCanvasUpdate(canvas.toObject(SERIALIZE_PROPERTIES as any), 'modify');
        }
        pushHistory('Solve Parametric');
      } finally {
        isSolvingParametricRef.current = false;
      }
    },
    [canvas, pageConfig.units, pushHistory, syncSelectedObjectProperties]
  );

  const getSelectedTargetObjects = useCallback((): fabric.FabricObject[] => {
    if (!canvas) return [];
    const active = canvas.getActiveObject();
    if (!active) return [];
    if (active.type === 'activeselection') {
      return [...(active as fabric.ActiveSelection).getObjects()];
    }
    return [active];
  }, [canvas]);

  const handleAddDimConstraint = useCallback(
    (kind: DimConstraintKind) => {
      if (!canvas) return;
      const objs = getSelectedTargetObjects();
      if (objs.length === 0) {
        showToast('Select 1 object (for size/angle) or 2 objects (for distance) first.');
        return;
      }
      isSolvingParametricRef.current = true;
      try {
        const res = createDimConstraint(canvas, parametricStateRef.current, kind, objs, pageConfig.units);
        if (res.error) {
          showToast(res.error);
          return;
        }
        parametricStateRef.current = res.state;
        setParametricState(res.state);
        const activeAfter = canvas.getActiveObject() || null;
        setSelectedObject(activeAfter);
        syncSelectedObjectProperties(activeAfter);
        canvas.requestRenderAll();
        (canvas as any).fire('parametric:updated');
        pushHistory(`DCON ${kind}`);
        socketService.sendCanvasUpdate(canvas.toObject(SERIALIZE_PROPERTIES as any), 'modify');
        showToast(`Applied ${kind} constraint (${res.created?.name} = ${res.created?.expression})`);
      } finally {
        isSolvingParametricRef.current = false;
      }
    },
    [canvas, getSelectedTargetObjects, pageConfig.units, pushHistory, showToast, syncSelectedObjectProperties]
  );

  const handleStartParamPick = useCallback(
    (mode: ParamPickMode = 'auto') => {
      setParamPickMode(mode);
      setActiveTool('param_pick');
      showToast('Pick Parameter Points: Click 1st endpoint / midpoint / center → Click 2nd point → Click to place');
    },
    [showToast]
  );

  const handleCreateDimConstraintFromPoints = useCallback(
    (
      kind: 'horizontal' | 'vertical' | 'aligned',
      a1: DimAnchorRef,
      a2: DimAnchorRef,
      placePt: { x: number; y: number }
    ): DimensionalConstraint | null => {
      if (!canvas) return null;
      isSolvingParametricRef.current = true;
      try {
        const res = createDimConstraintFromPoints(
          canvas,
          parametricStateRef.current,
          kind,
          a1,
          a2,
          placePt,
          pageConfig.units
        );
        if (res.error) {
          showToast(res.error);
          return null;
        }
        parametricStateRef.current = res.state;
        setParametricState(res.state);
        const activeAfter = canvas.getActiveObject() || null;
        setSelectedObject(activeAfter);
        syncSelectedObjectProperties(activeAfter);
        canvas.requestRenderAll();
        (canvas as any).fire('parametric:updated');
        pushHistory(`DCON ${kind} (Pick)`);
        socketService.sendCanvasUpdate(canvas.toObject(SERIALIZE_PROPERTIES as any), 'modify');
        if (res.created) {
          showToast(`Placed ${res.created.name} = ${res.created.expression}`);
        }
        return res.created || null;
      } finally {
        isSolvingParametricRef.current = false;
      }
    },
    [canvas, pageConfig.units, pushHistory, showToast, syncSelectedObjectProperties]
  );

  const handleEditDimConstraint = useCallback(
    (dimId: string, newExpression: string) => {
      const targetDim = parametricStateRef.current.dimConstraints.find((d) => d.id === dimId);
      const next: ParametricState = {
        ...parametricStateRef.current,
        dimConstraints: parametricStateRef.current.dimConstraints.map((d) =>
          d.id === dimId ? { ...d, expression: newExpression } : d
        ),
      };
      handleUpdateParametricState(next, true, targetDim?.objectIds);
    },
    [handleUpdateParametricState]
  );

  const handleDeleteDimConstraint = useCallback(
    (dimId: string) => {
      const prev = parametricStateRef.current;
      const next: ParametricState = {
        ...prev,
        dimConstraints: prev.dimConstraints.filter((d) => d.id !== dimId),
      };
      parametricStateRef.current = next;
      setParametricState(next);
      if (canvas) (canvas as any).fire('parametric:updated');
      pushHistory('Remove DCON');
      showToast('Removed dimensional constraint');
    },
    [canvas, pushHistory, showToast]
  );

  const handleAddGeomConstraint = useCallback(
    (type: GeometricConstraintType) => {
      if (!canvas) return;
      const objs = getSelectedTargetObjects();
      isSolvingParametricRef.current = true;
      try {
        const res = createGeomConstraint(canvas, parametricStateRef.current, type, objs, pageConfig.units);
        if (res.error) {
          showToast(res.error);
          return;
        }
        parametricStateRef.current = res.state;
        setParametricState(res.state);
        const activeAfter = canvas.getActiveObject() || null;
        setSelectedObject(activeAfter);
        syncSelectedObjectProperties(activeAfter);
        canvas.requestRenderAll();
        (canvas as any).fire('parametric:updated');
        pushHistory(`GCON ${type}`);
        socketService.sendCanvasUpdate(canvas.toObject(SERIALIZE_PROPERTIES as any), 'modify');
        showToast(`Applied ${type.toUpperCase()} geometric constraint`);
      } finally {
        isSolvingParametricRef.current = false;
      }
    },
    [canvas, getSelectedTargetObjects, pageConfig.units, pushHistory, showToast, syncSelectedObjectProperties]
  );

  const handleDeleteGeomConstraint = useCallback(
    (geomId: string) => {
      const prev = parametricStateRef.current;
      const next: ParametricState = {
        ...prev,
        geomConstraints: prev.geomConstraints.filter((g) => g.id !== geomId),
      };
      parametricStateRef.current = next;
      setParametricState(next);
      if (canvas) (canvas as any).fire('parametric:updated');
      pushHistory('Remove GCON');
      showToast('Removed geometric constraint');
    },
    [canvas, pushHistory, showToast]
  );

  const handleAutoConstrain = useCallback(() => {
    if (!canvas) return;
    const sel = getSelectedTargetObjects();
    const targets = sel.length > 0 ? sel : canvas.getObjects();
    if (targets.length === 0) {
      showToast('Draw or select objects first to run AutoConstrain.');
      return;
    }
    isSolvingParametricRef.current = true;
    try {
      const res = autoConstrainObjects(canvas, parametricStateRef.current, targets, pageConfig.units);
      parametricStateRef.current = res.state;
      setParametricState(res.state);
      const activeAfter = canvas.getActiveObject() || null;
      setSelectedObject(activeAfter);
      syncSelectedObjectProperties(activeAfter);
      canvas.requestRenderAll();
      (canvas as any).fire('parametric:updated');
      if (res.addedCount > 0) {
        pushHistory('AutoConstrain');
        socketService.sendCanvasUpdate(canvas.toObject(SERIALIZE_PROPERTIES as any), 'modify');
        showToast(`AutoConstrain applied ${res.addedCount} geometric constraint(s)`);
      } else {
        showToast('No new matching geometric constraints detected');
      }
    } finally {
      isSolvingParametricRef.current = false;
    }
  }, [canvas, getSelectedTargetObjects, pageConfig.units, pushHistory, showToast, syncSelectedObjectProperties]);

  const handleClearSelectedConstraints = useCallback(() => {
    const selIds = new Set(getSelectedTargetObjects().map((o) => (o as any).id).filter(Boolean));
    if (selIds.size === 0) {
      showToast('Select object(s) to remove their constraints.');
      return;
    }
    const prev = parametricStateRef.current;
    const next: ParametricState = {
      ...prev,
      dimConstraints: prev.dimConstraints.filter((d) => !d.objectIds.some((id) => selIds.has(id))),
      geomConstraints: prev.geomConstraints.filter((g) => !g.objectIds.some((id) => selIds.has(id))),
    };
    parametricStateRef.current = next;
    setParametricState(next);
    if (canvas) (canvas as any).fire('parametric:updated');
    pushHistory('Clear Constraints');
    showToast('Cleared constraints on selected object(s)');
  }, [canvas, getSelectedTargetObjects, pushHistory, showToast]);

  const handleClearAllConstraints = useCallback(() => {
    const prev = parametricStateRef.current;
    const next: ParametricState = {
      ...prev,
      dimConstraints: [],
      geomConstraints: [],
    };
    parametricStateRef.current = next;
    setParametricState(next);
    if (canvas) (canvas as any).fire('parametric:updated');
    pushHistory('Clear All Constraints');
    showToast('Cleared all geometric & dimensional constraints');
  }, [canvas, pushHistory, showToast]);

  const handleCreateSymbol = useCallback(() => {
    if (!selectedObject) return;
    (selectedObject as any).isSymbol = true;
    ensureObjectId(selectedObject, `${getObjectLabel(selectedObject)} (Symbol)`);
  }, [selectedObject]);

  const handleOpenProperties = useCallback(() => {
    openOrFocusDocker('properties');
  }, [openOrFocusDocker]);

  // Paste in View (Ctrl+Shift+V) — pastes OS or internal clipboard centered in current viewport
  const handlePasteInView = useCallback(async () => {
    if (!canvas) return;
    try {
      const { content, permissionBlocked } = await readExternalClipboardViaAsyncApi(
        lastCopiedClipIdRef.current
      );
      if (content) {
        const ok = await applyParsedClipboardContent(content, true);
        if (ok) return;
      }
      if (clipboardRef.current) {
        await pasteInternalClipboard(true);
        return;
      }
      if (permissionBlocked) {
        showToast('Browser blocked clipboard read — press Ctrl+V to paste external items');
      } else {
        showToast('Clipboard is empty');
      }
    } catch (err) {
      console.error('Failed to paste in view', err);
      if (clipboardRef.current) {
        await pasteInternalClipboard(true);
      }
    }
  }, [canvas, applyParsedClipboardContent, pasteInternalClipboard, showToast]);

  // Apply Paste Special
  const handleApplyPasteSpecial = useCallback(async () => {
    if (!canvas || !clipboardRef.current) return;
    try {
      const src = clipboardRef.current;
      if (pasteSpecialFormat === 'text') {
        const rawText = typeof (src as any).text === 'string' ? (src as any).text : getObjectLabel(src);
        const textObj = new fabric.IText(rawText, {
          left: (src.left || 80) + 24,
          top: (src.top || 80) + 24,
          fontFamily: (src as any).fontFamily || 'Montserrat',
          fontSize: (src as any).fontSize || 24,
          fill: '#111827',
        });
        ensureObjectId(textObj, 'Pasted Text');
        canvas.add(textObj);
        canvas.setActiveObject(textObj);
        setSelectedObject(textObj);
      } else {
        const cloned = await src.clone();
        cloned.set({
          left: (cloned.left || 0) + 24,
          top: (cloned.top || 0) + 24,
          evented: true,
        });
        if (pasteSpecialFormat === 'outline') {
          const applyOutlineOnly = (o: fabric.FabricObject) => {
            o.set({
              fill: 'transparent',
              stroke: o.stroke && o.stroke !== 'transparent' ? o.stroke : '#000000',
              strokeWidth: Math.max(1, o.strokeWidth || 1),
            });
          };
          if (cloned.type === 'activeselection') {
            (cloned as fabric.ActiveSelection).forEachObject(applyOutlineOnly);
          } else {
            applyOutlineOnly(cloned);
          }
        }
        if (cloned.type === 'activeselection') {
          const sel = cloned as fabric.ActiveSelection;
          sel.canvas = canvas;
          sel.forEachObject((obj) => {
            ensureObjectId(obj);
            canvas.add(obj);
          });
          sel.setCoords();
        } else {
          ensureObjectId(cloned);
          canvas.add(cloned);
        }
        canvas.setActiveObject(cloned);
        setSelectedObject(cloned);
      }
      canvas.requestRenderAll();
      setShowPasteSpecialModal(false);
      socketService.sendCanvasUpdate(canvas.toJSON(), 'add');
      pushHistory('Paste Special');
    } catch (err) {
      console.error('Paste special failed', err);
    }
  }, [canvas, pasteSpecialFormat, pushHistory]);

  // Clone object (linked clone marker)
  const handleClone = useCallback(async () => {
    if (!canvas) return;
    const activeObj = canvas.getActiveObject();
    if (!activeObj || (activeObj as any).isEditing) return;

    try {
      const cloned = await activeObj.clone();
      canvas.discardActiveObject();
      cloned.set({
        left: (activeObj.left || 0) + 24,
        top: (activeObj.top || 0) + 24,
        evented: true,
      });
      if (cloned.type === 'activeselection') {
        const sel = cloned as fabric.ActiveSelection;
        sel.canvas = canvas;
        sel.forEachObject((obj) => {
          (obj as any).isClone = true;
          ensureObjectId(obj, getObjectLabel(obj) + ' (Clone)');
          canvas.add(obj);
        });
        sel.setCoords();
      } else {
        (cloned as any).isClone = true;
        (cloned as any).cloneSourceId = (activeObj as any).id || '';
        ensureObjectId(cloned, getObjectLabel(activeObj) + ' (Clone)');
        canvas.add(cloned);
      }
      canvas.setActiveObject(cloned);
      canvas.requestRenderAll();
      setSelectedObject(cloned);
      recordRepeatable({ type: 'clone' }, 'Repeat Clone');
      socketService.sendCanvasUpdate(canvas.toJSON(), 'add');
      pushHistory('Clone');
      showToast('Created linked clone');
    } catch (err) {
      console.error('Failed to clone object', err);
    }
  }, [canvas, pushHistory, showToast, recordRepeatable]);

  // Select All (Objects / Text / Curves / Nodes)
  const handleSelectAll = useCallback(
    (mode: 'objects' | 'text' | 'curves' | 'nodes' = 'objects') => {
      if (!canvas) return;
      if (mode === 'nodes') {
        setActiveTool('shape');
        setTimeout(() => handleCurveAction('select_all_nodes'), 50);
        return;
      }

      const allObjs = canvas
        .getObjects()
        .filter((o) => o.selectable !== false && o.visible !== false && !(o as any).isGuideline);
      let matched = allObjs;
      if (mode === 'text') {
        matched = allObjs.filter((o) => o.type === 'i-text' || o.type === 'text' || o.type === 'textbox');
      } else if (mode === 'curves') {
        matched = allObjs.filter((o) => o.type === 'path' || (o as any).isCurve);
      }

      canvas.discardActiveObject();
      if (matched.length === 0) {
        setSelectedObject(null);
        canvas.requestRenderAll();
        showToast(`No ${mode} found on page`);
        return;
      }
      if (matched.length === 1) {
        canvas.setActiveObject(matched[0]);
        setSelectedObject(matched[0]);
      } else {
        const sel = new fabric.ActiveSelection(matched, { canvas });
        canvas.setActiveObject(sel);
        setSelectedObject(sel);
      }
      canvas.requestRenderAll();
      showToast(`Selected ${matched.length} ${mode}`);
    },
    [canvas, handleCurveAction, showToast]
  );

  // Copy Properties From...
  const handleOpenCopyProperties = useCallback(() => {
    if (!canvas || !selectedObject) return;
    const allObjs = canvas.getObjects();
    const others = allObjs.filter((o) => o !== selectedObject && o.selectable !== false);
    if (others.length === 0) {
      showToast('Add another object on the canvas to copy properties from');
      return;
    }
    const first = others[0];
    setCopyPropsSourceId((first as any).id || String(allObjs.indexOf(first)));
    setShowCopyPropsModal(true);
  }, [canvas, selectedObject, showToast]);

  const handleApplyCopyProperties = useCallback(() => {
    if (!canvas || !selectedObject) return;
    const objs = canvas.getObjects();
    const sourceObj = objs.find((o, idx) => ((o as any).id || String(idx)) === copyPropsSourceId);
    if (!sourceObj) {
      setShowCopyPropsModal(false);
      return;
    }

    const applyToTarget = (target: fabric.FabricObject) => {
      if (copyPropsFill && sourceObj.fill !== undefined) target.set('fill', sourceObj.fill);
      if (copyPropsStrokeColor && sourceObj.stroke !== undefined) target.set('stroke', sourceObj.stroke);
      if (copyPropsStrokeWidth && sourceObj.strokeWidth !== undefined) target.set('strokeWidth', sourceObj.strokeWidth);
      target.setCoords();
    };

    if (selectedObject.type === 'activeselection') {
      (selectedObject as fabric.ActiveSelection).forEachObject(applyToTarget);
    } else {
      applyToTarget(selectedObject);
    }

    canvas.requestRenderAll();
    setShowCopyPropsModal(false);
    socketService.sendCanvasUpdate(canvas.toJSON(), 'modify');
    pushHistory('Copy Properties');
    showToast(`Copied properties from ${getObjectLabel(sourceObj)}`);
  }, [canvas, selectedObject, copyPropsSourceId, copyPropsFill, copyPropsStrokeColor, copyPropsStrokeWidth, pushHistory, showToast]);

  // Step and Repeat (Ctrl+Shift+D)
  const handleApplyStepAndRepeat = useCallback(
    async (colsArg?: number, rowsArg?: number, oxArg?: number, oyArg?: number) => {
      if (!canvas) return;
      const activeObj = canvas.getActiveObject();
      if (!activeObj) {
        showToast('Select an object first to Step and Repeat');
        return;
      }
      const cols = Math.max(1, Math.min(20, colsArg ?? stepCols));
      const rows = Math.max(1, Math.min(20, rowsArg ?? stepRows));
      let effStepOffsetX = stepOffsetX;
      let effStepOffsetY = stepOffsetY;
      if (modalUnitDraft?.key === 'stepOffsetX') {
        const px = parseMeasurementToPx(modalUnitDraft.value, 'px');
        if (px !== null) {
          effStepOffsetX = px;
          setStepOffsetX(px);
        }
        setModalUnitDraft(null);
      } else if (modalUnitDraft?.key === 'stepOffsetY') {
        const px = parseMeasurementToPx(modalUnitDraft.value, 'px');
        if (px !== null) {
          effStepOffsetY = px;
          setStepOffsetY(px);
        }
        setModalUnitDraft(null);
      }
      const ox = oxArg ?? effStepOffsetX;
      const oy = oyArg ?? effStepOffsetY;

      const created: fabric.FabricObject[] = [];
      const baseLeft = activeObj.left || 0;
      const baseTop = activeObj.top || 0;

      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          if (r === 0 && c === 0) continue;
          const cloned = await activeObj.clone();
          cloned.set({
            left: baseLeft + c * ox,
            top: baseTop + r * oy,
            evented: true,
          });
          if (cloned.type === 'activeselection') {
            const sel = cloned as fabric.ActiveSelection;
            sel.canvas = canvas;
            sel.forEachObject((o) => {
              ensureObjectId(o, getObjectLabel(o) + ' (Step)');
              canvas.add(o);
              created.push(o);
            });
          } else {
            ensureObjectId(cloned, getObjectLabel(activeObj) + ` (${r + 1}×${c + 1})`);
            canvas.add(cloned);
            created.push(cloned);
          }
        }
      }

      if (created.length > 0) {
        recordRepeatable(
          {
            type: 'step_repeat',
            payload: { cols, rows, ox, oy },
          },
          'Repeat Step and Repeat'
        );
        canvas.requestRenderAll();
        socketService.sendCanvasUpdate(canvas.toJSON(), 'add');
        pushHistory('Step and Repeat');
        showToast(`Created ${created.length} Step and Repeat copies`);
      }
      setShowStepRepeatModal(false);
    },
    [canvas, stepCols, stepRows, stepOffsetX, stepOffsetY, modalUnitDraft, pushHistory, showToast, recordRepeatable]
  );

  // Repeat last action (Ctrl+R)
  const handleRepeat = useCallback(() => {
    const last = lastRepeatableRef.current;
    if (!last) return;
    if (last.type === 'duplicate') {
      void handleDuplicate();
    } else if (last.type === 'clone') {
      void handleClone();
    } else if (last.type === 'paste') {
      void handlePaste();
    } else if (last.type === 'delete') {
      handleDelete();
    } else if (last.type === 'group') {
      handleGroup();
    } else if (last.type === 'ungroup') {
      handleUngroup();
    } else if (last.type === 'convert_curves') {
      handleConvertToCurves();
    } else if (last.type === 'break_apart') {
      handleBreakApart();
    } else if (last.type === 'shape' && last.payload?.op) {
      handleShapeOperation(last.payload.op);
    } else if (last.type === 'align' && last.payload) {
      handleAlign(last.payload.alignment, last.payload.target);
    } else if (last.type === 'step_repeat' && last.payload) {
      void handleApplyStepAndRepeat(
        last.payload.cols,
        last.payload.rows,
        last.payload.ox,
        last.payload.oy
      );
    } else if (last.type === 'rotate' && last.payload) {
      if (!canvas) return;
      const activeObj = canvas.getActiveObject();
      if (!activeObj) return;
      const curAngle = activeObj.angle || 0;
      const nextAngle = ((curAngle + last.payload.deltaAngle) % 360 + 360) % 360;
      rotateObjectWithOrigin(activeObj, objectOriginRef.current, nextAngle);
      syncSmartDuplicatePosition(activeObj);
      syncSelectedObjectProperties(activeObj);
      canvas.requestRenderAll();
      socketService.sendCanvasUpdate(canvas.toJSON(), 'modify');
      pushHistory('Repeat Rotate');
    } else if (last.type === 'flip_h') {
      if (!canvas) return;
      const activeObj = canvas.getActiveObject();
      if (!activeObj) return;
      flipObjectWithOrigin(activeObj, objectOriginRef.current, 'x');
      syncSelectedObjectProperties(activeObj);
      canvas.requestRenderAll();
      socketService.sendCanvasUpdate(canvas.toJSON(), 'modify');
      pushHistory('Repeat Flip Horizontal');
    } else if (last.type === 'flip_v') {
      if (!canvas) return;
      const activeObj = canvas.getActiveObject();
      if (!activeObj) return;
      flipObjectWithOrigin(activeObj, objectOriginRef.current, 'y');
      syncSelectedObjectProperties(activeObj);
      canvas.requestRenderAll();
      socketService.sendCanvasUpdate(canvas.toJSON(), 'modify');
      pushHistory('Repeat Flip Vertical');
    } else if (last.type === 'transform' && last.payload) {
      if (!canvas) return;
      const activeObj = canvas.getActiveObject();
      if (!activeObj || (activeObj as any).isEditing) return;
      const { dx = 0, dy = 0, scaleRatioX = 1, scaleRatioY = 1, dAngle = 0 } = last.payload;
      const center = activeObj.getCenterPoint();
      if (Math.abs(scaleRatioX - 1) > 0.001 || Math.abs(scaleRatioY - 1) > 0.001) {
        activeObj.set({
          scaleX: (activeObj.scaleX || 1) * scaleRatioX,
          scaleY: (activeObj.scaleY || 1) * scaleRatioY,
        });
      }
      if (Math.abs(dAngle) > 0.001) {
        activeObj.set('angle', (activeObj.angle || 0) + dAngle);
      }
      activeObj.setPositionByOrigin(
        new fabric.Point(center.x + dx, center.y + dy),
        'center',
        'center'
      );
      activeObj.setCoords();
      syncSmartDuplicatePosition(activeObj);
      syncSelectedObjectProperties(activeObj);
      canvas.requestRenderAll();
      socketService.sendCanvasUpdate(canvas.toJSON(), 'modify');
      pushHistory('Repeat Transform');
    }
  }, [
    canvas,
    handleDuplicate,
    handleClone,
    handlePaste,
    handleDelete,
    handleGroup,
    handleUngroup,
    handleConvertToCurves,
    handleBreakApart,
    handleShapeOperation,
    handleAlign,
    handleApplyStepAndRepeat,
    syncSmartDuplicatePosition,
    syncSelectedObjectProperties,
    pushHistory,
  ]);

  // Find and Replace (Ctrl+F)
  const handleFindNextMatch = useCallback(() => {
    if (!canvas) return;
    const objs = canvas.getObjects();
    if (findReplaceTab === 'text') {
      if (!findQuery.trim()) return;
      const needle = findCaseSensitive ? findQuery : findQuery.toLowerCase();
      const matches = objs.filter((o) => {
        const txt = (o as any).text;
        if (typeof txt !== 'string') return false;
        const hay = findCaseSensitive ? txt : txt.toLowerCase();
        return hay.includes(needle);
      });
      if (matches.length === 0) {
        showToast(`No text matching "${findQuery}"`);
        return;
      }
      const curIdx = selectedObject ? matches.indexOf(selectedObject) : -1;
      const nextObj = matches[(curIdx + 1) % matches.length];
      canvas.setActiveObject(nextObj);
      setSelectedObject(nextObj);
      canvas.requestRenderAll();
    } else {
      const targetColor = findColorHex.toLowerCase();
      const matches = objs.filter((o) => {
        const fillMatch =
          (findColorScope === 'fill' || findColorScope === 'both') &&
          typeof o.fill === 'string' &&
          o.fill.toLowerCase() === targetColor;
        const strokeMatch =
          (findColorScope === 'stroke' || findColorScope === 'both') &&
          typeof o.stroke === 'string' &&
          o.stroke.toLowerCase() === targetColor;
        return fillMatch || strokeMatch;
      });
      if (matches.length === 0) {
        showToast(`No objects using color ${findColorHex}`);
        return;
      }
      const curIdx = selectedObject ? matches.indexOf(selectedObject) : -1;
      const nextObj = matches[(curIdx + 1) % matches.length];
      canvas.setActiveObject(nextObj);
      setSelectedObject(nextObj);
      canvas.requestRenderAll();
    }
  }, [canvas, findReplaceTab, findQuery, findCaseSensitive, findColorHex, findColorScope, selectedObject, showToast]);

  const handleReplaceAllMatches = useCallback(() => {
    if (!canvas) return;
    let count = 0;
    const objs = canvas.getObjects();
    if (findReplaceTab === 'text') {
      if (!findQuery) return;
      const escaped = findQuery.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const regex = new RegExp(escaped, findCaseSensitive ? 'g' : 'gi');
      objs.forEach((o) => {
        if (typeof (o as any).text === 'string') {
          const nextTxt = (o as any).text.replace(regex, replaceQuery);
          if (nextTxt !== (o as any).text) {
            (o as any).set('text', nextTxt);
            count++;
          }
        }
      });
    } else {
      const targetColor = findColorHex.toLowerCase();
      objs.forEach((o) => {
        let changed = false;
        if (
          (findColorScope === 'fill' || findColorScope === 'both') &&
          typeof o.fill === 'string' &&
          o.fill.toLowerCase() === targetColor
        ) {
          o.set('fill', replaceColorHex);
          changed = true;
        }
        if (
          (findColorScope === 'stroke' || findColorScope === 'both') &&
          typeof o.stroke === 'string' &&
          o.stroke.toLowerCase() === targetColor
        ) {
          o.set('stroke', replaceColorHex);
          changed = true;
        }
        if (changed) count++;
      });
    }

    if (count > 0) {
      canvas.requestRenderAll();
      socketService.sendCanvasUpdate(canvas.toJSON(), 'modify');
      pushHistory('Find and Replace');
      showToast(`Replaced ${count} object(s)`);
    } else {
      showToast('No matching items to replace');
    }
  }, [canvas, findReplaceTab, findQuery, replaceQuery, findCaseSensitive, findColorHex, replaceColorHex, findColorScope, pushHistory, showToast]);

  const handleReplaceCurrentMatch = useCallback(() => {
    if (!canvas) return;
    const target = selectedObject || canvas.getActiveObject();
    if (!target) {
      handleFindNextMatch();
      return;
    }
    let changed = false;
    if (findReplaceTab === 'text') {
      if (!findQuery) return;
      if (typeof (target as any).text === 'string') {
        const escaped = findQuery.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const regex = new RegExp(escaped, findCaseSensitive ? 'g' : 'gi');
        const nextTxt = (target as any).text.replace(regex, replaceQuery);
        if (nextTxt !== (target as any).text) {
          (target as any).set('text', nextTxt);
          changed = true;
        }
      }
    } else {
      const targetColor = findColorHex.toLowerCase();
      if (
        (findColorScope === 'fill' || findColorScope === 'both') &&
        typeof target.fill === 'string' &&
        target.fill.toLowerCase() === targetColor
      ) {
        target.set('fill', replaceColorHex);
        changed = true;
      }
      if (
        (findColorScope === 'stroke' || findColorScope === 'both') &&
        typeof target.stroke === 'string' &&
        target.stroke.toLowerCase() === targetColor
      ) {
        target.set('stroke', replaceColorHex);
        changed = true;
      }
    }
    if (changed) {
      canvas.requestRenderAll();
      socketService.sendCanvasUpdate(canvas.toJSON(), 'modify');
      pushHistory('Find and Replace');
      showToast('Replaced selected object');
      handleFindNextMatch();
    } else {
      handleFindNextMatch();
    }
  }, [
    canvas,
    selectedObject,
    findReplaceTab,
    findQuery,
    replaceQuery,
    findCaseSensitive,
    findColorHex,
    replaceColorHex,
    findColorScope,
    pushHistory,
    showToast,
    handleFindNextMatch,
  ]);

  // Full-screen Preview (F9) & Preview Selected Only
  const handleFullScreenPreview = useCallback(() => {
    if (fullScreenPreviewUrl) {
      setFullScreenPreviewUrl(null);
      return;
    }
    if (!canvas) return;
    try {
      const prevVpt = canvas.viewportTransform ? [...canvas.viewportTransform] : [1, 0, 0, 1, 0, 0];
      canvas.setViewportTransform([1, 0, 0, 1, 0, 0]);
      canvas.discardActiveObject();
      canvas.requestRenderAll();
      const url = canvas.toDataURL({
        format: 'png',
        multiplier: 2,
        left: 0,
        top: 0,
        width: pageConfig.width,
        height: pageConfig.height,
      });
      canvas.setViewportTransform(prevVpt as any);
      canvas.requestRenderAll();
      setFullScreenPreviewUrl(url);
      setFullScreenPreviewLabel(`${documentName} — Full-Screen Preview (Press F9 or Esc to exit)`);
    } catch (err) {
      console.error('Full-screen preview failed', err);
    }
  }, [canvas, fullScreenPreviewUrl, pageConfig, documentName]);

  const handlePreviewSelectedOnly = useCallback(() => {
    if (!canvas || !selectedObject) return;
    const all = canvas.getObjects();
    const activeSet = new Set<fabric.FabricObject>(
      selectedObject.type === 'activeselection'
        ? (selectedObject as fabric.ActiveSelection).getObjects()
        : [selectedObject]
    );
    const prevVisibility = all.map((o) => o.visible);
    try {
      all.forEach((o) => {
        if (!activeSet.has(o)) o.visible = false;
      });
      const prevVpt = canvas.viewportTransform ? [...canvas.viewportTransform] : [1, 0, 0, 1, 0, 0];
      canvas.setViewportTransform([1, 0, 0, 1, 0, 0]);
      canvas.discardActiveObject();
      canvas.requestRenderAll();
      const url = canvas.toDataURL({
        format: 'png',
        multiplier: 2,
        left: 0,
        top: 0,
        width: pageConfig.width,
        height: pageConfig.height,
      });
      all.forEach((o, idx) => {
        o.visible = prevVisibility[idx];
      });
      canvas.setViewportTransform(prevVpt as any);
      canvas.requestRenderAll();
      setFullScreenPreviewUrl(url);
      setFullScreenPreviewLabel('Preview Selected Only (Press F9 or Esc to exit)');
    } catch (err) {
      all.forEach((o, idx) => {
        o.visible = prevVisibility[idx];
      });
      console.error('Preview selected only failed', err);
    }
  }, [canvas, selectedObject, pageConfig]);

  // Zoom To Fit All Objects (F4)
  const handleZoomToFitObjects = useCallback(() => {
    if (!canvas) return;
    const objs = canvas
      .getObjects()
      .filter((o) => o.visible !== false && !(o as any).isGuideline);
    if (objs.length === 0) {
      setZoomLevel(0.85);
      return;
    }
    let minX = Infinity,
      minY = Infinity,
      maxX = -Infinity,
      maxY = -Infinity;
    objs.forEach((o) => {
      const b = o.getBoundingRect();
      minX = Math.min(minX, b.left);
      minY = Math.min(minY, b.top);
      maxX = Math.max(maxX, b.left + b.width);
      maxY = Math.max(maxY, b.top + b.height);
    });
    const contentW = Math.max(40, (maxX - minX) / (canvas.getZoom() || 1));
    const contentH = Math.max(40, (maxY - minY) / (canvas.getZoom() || 1));
    const cw = canvas.getWidth() || 800;
    const ch = canvas.getHeight() || 600;
    const targetZoom = Math.max(0.01, Math.min(4096, Math.min((cw * 0.78) / contentW, (ch * 0.78) / contentH)));
    setZoomLevel(Number(targetZoom.toFixed(4)));
  }, [canvas]);

  const refreshTextOpenTypeInfo = useCallback(
    (explicitTarget?: fabric.FabricObject | null) => {
      if (!canvas) {
        textOpenTypeTargetRef.current = null;
        setTextOpenTypeInfo(null);
        setShowTextOpenTypeMenu(false);
        return;
      }
      const obj = (explicitTarget ?? canvas.getActiveObject()) as any;
      if (
        !obj ||
        (obj.type !== 'i-text' && obj.type !== 'textbox') ||
        !obj.isEditing ||
        typeof obj.selectionStart !== 'number' ||
        typeof obj.selectionEnd !== 'number' ||
        obj.selectionEnd <= obj.selectionStart
      ) {
        textOpenTypeTargetRef.current = null;
        setTextOpenTypeInfo(null);
        setShowTextOpenTypeMenu(false);
        return;
      }

      const tObj = obj as fabric.IText | fabric.Textbox;
      const s = tObj.selectionStart;
      const e = tObj.selectionEnd;
      const anchor = computeTextSelectionAnchor(canvas, tObj, s, e);
      if (!anchor) {
        textOpenTypeTargetRef.current = null;
        setTextOpenTypeInfo(null);
        setShowTextOpenTypeMenu(false);
        return;
      }
      const selectedText = (tObj.text || '').slice(s, e);
      const mode = getSelectionScriptMode(tObj, s, e);
      const hasOverrides = hasCharacterStyleOverrides(tObj, s, e);
      textOpenTypeTargetRef.current = tObj;
      setTextOpenTypeInfo({
        selectedText,
        fontFamily: String(tObj.fontFamily || 'Arial'),
        mode,
        hasOverrides,
        anchor,
        start: s,
        end: e,
      });
    },
    [canvas]
  );

  // Track active IText character selection to show the blue OpenType / Numerator-Denominator chevron
  useEffect(() => {
    if (!canvas) return;
    const onSelChanged = (ev: any) => {
      window.requestAnimationFrame(() => refreshTextOpenTypeInfo(ev?.target));
    };
    const onEditEntered = (ev: any) => {
      window.requestAnimationFrame(() => refreshTextOpenTypeInfo(ev?.target));
    };
    const onEditExited = () => {
      textOpenTypeTargetRef.current = null;
      setTextOpenTypeInfo(null);
      setShowTextOpenTypeMenu(false);
    };
    const onTextChanged = (ev: any) => {
      window.requestAnimationFrame(() => refreshTextOpenTypeInfo(ev?.target));
    };
    const onViewportChange = () => {
      if (textOpenTypeTargetRef.current && (textOpenTypeTargetRef.current as any).isEditing) {
        refreshTextOpenTypeInfo(textOpenTypeTargetRef.current);
      }
    };
    const onSelCleared = () => {
      textOpenTypeTargetRef.current = null;
      setTextOpenTypeInfo(null);
      setShowTextOpenTypeMenu(false);
    };

    canvas.on('text:selection:changed', onSelChanged);
    canvas.on('text:editing:entered', onEditEntered);
    canvas.on('text:editing:exited', onEditExited);
    canvas.on('text:changed', onTextChanged);
    canvas.on('selection:cleared', onSelCleared);
    canvas.on('mouse:wheel', onViewportChange);
    canvas.on('mouse:up', onSelChanged);
    window.addEventListener('resize', onViewportChange);
    window.addEventListener('scroll', onViewportChange, true);

    return () => {
      canvas.off('text:selection:changed', onSelChanged);
      canvas.off('text:editing:entered', onEditEntered);
      canvas.off('text:editing:exited', onEditExited);
      canvas.off('text:changed', onTextChanged);
      canvas.off('selection:cleared', onSelCleared);
      canvas.off('mouse:wheel', onViewportChange);
      canvas.off('mouse:up', onSelChanged);
      window.removeEventListener('resize', onViewportChange);
      window.removeEventListener('scroll', onViewportChange, true);
    };
  }, [canvas, refreshTextOpenTypeInfo]);

  useEffect(() => {
    if (textOpenTypeTargetRef.current && (textOpenTypeTargetRef.current as any).isEditing) {
      refreshTextOpenTypeInfo(textOpenTypeTargetRef.current);
    }
  }, [zoomLevel, refreshTextOpenTypeInfo]);

  const handleApplyTextScriptAction = useCallback(
    (action: TextScriptAction) => {
      if (!canvas) return;
      if (action === 'original') {
        setShowTextOpenTypeMenu(false);
        return;
      }
      const activeObj = (textOpenTypeTargetRef.current || canvas.getActiveObject()) as any;
      if (!activeObj || (activeObj.type !== 'i-text' && activeObj.type !== 'textbox' && activeObj.type !== 'text')) {
        return;
      }
      const tObj = activeObj as fabric.IText | fabric.Textbox;
      const isEditing = Boolean((tObj as any).isEditing);
      const hasRange =
        isEditing &&
        typeof tObj.selectionStart === 'number' &&
        typeof tObj.selectionEnd === 'number' &&
        tObj.selectionEnd > tObj.selectionStart;

      const s = hasRange ? tObj.selectionStart : undefined;
      const e = hasRange ? tObj.selectionEnd : undefined;
      const changed = applyTextScriptAction(tObj, action, s, e);
      if (changed) {
        socketService.sendCanvasUpdate(canvas.toJSON(), 'modify');
        const labelMap: Record<TextScriptAction, string> = {
          original: 'Original',
          numerator: 'Numerator (Superscript)',
          denominator: 'Denominator (Subscript)',
          remove_numerator: 'Remove Numerator',
          remove_denominator: 'Remove Denominator',
          remove_all: 'Remove Formatting',
        };
        pushHistory(labelMap[action]);
        showToast(`Applied: ${labelMap[action]}`);
      }
      setShowTextOpenTypeMenu(false);
      if (hasRange) {
        window.requestAnimationFrame(() => refreshTextOpenTypeInfo(tObj));
      }
    },
    [canvas, pushHistory, showToast, refreshTextOpenTypeInfo]
  );

  const handleToggleTextStyle = useCallback(
    (styleKind: 'bold' | 'italic' | 'underline' | 'linethrough') => {
      if (!canvas) return;
      const activeObj = canvas.getActiveObject();
      if (!activeObj) return;

      const labelMap = {
        bold: 'Bold',
        italic: 'Italic',
        underline: 'Underline',
        linethrough: 'Strikethrough',
      };

      const togglePropOnObj = (obj: fabric.FabricObject): boolean => {
        if (styleKind === 'bold') {
          const cur = String((obj as any).fontWeight || 'normal');
          const next = cur === 'bold' || cur === '700' ? 'normal' : 'bold';
          (obj as any).set('fontWeight', next);
          setProperties((prev) => ({ ...prev, fontWeight: next }));
          return next === 'bold';
        }
        if (styleKind === 'italic') {
          const cur = String((obj as any).fontStyle || 'normal');
          const next = cur === 'italic' ? 'normal' : 'italic';
          (obj as any).set('fontStyle', next);
          setProperties((prev) => ({ ...prev, fontStyle: next }));
          return next === 'italic';
        }
        if (styleKind === 'underline') {
          const next = !Boolean((obj as any).underline);
          (obj as any).set('underline', next);
          setProperties((prev) => ({ ...prev, underline: next }));
          return next;
        }
        const next = !Boolean((obj as any).linethrough);
        (obj as any).set('linethrough', next);
        setProperties((prev) => ({ ...prev, linethrough: next }));
        return next;
      };

      if (activeObj.type === 'i-text' || activeObj.type === 'text' || activeObj.type === 'textbox') {
        const tObj = activeObj as fabric.IText;
        const isEditing = !!(tObj as any).isEditing;
        const hasRange =
          isEditing &&
          typeof tObj.selectionStart === 'number' &&
          typeof tObj.selectionEnd === 'number' &&
          tObj.selectionStart !== tObj.selectionEnd;

        if (hasRange) {
          const styles = tObj.getSelectionStyles(tObj.selectionStart, tObj.selectionEnd);
          let nextVal: any;
          let stylePatch: Record<string, any> = {};
          if (styleKind === 'bold') {
            const all = styles.length > 0 && styles.every((s: any) => s?.fontWeight === 'bold' || s?.fontWeight === '700');
            nextVal = all ? 'normal' : 'bold';
            stylePatch = { fontWeight: nextVal };
            setProperties((prev) => ({ ...prev, fontWeight: nextVal }));
          } else if (styleKind === 'italic') {
            const all = styles.length > 0 && styles.every((s: any) => s?.fontStyle === 'italic');
            nextVal = all ? 'normal' : 'italic';
            stylePatch = { fontStyle: nextVal };
            setProperties((prev) => ({ ...prev, fontStyle: nextVal }));
          } else if (styleKind === 'underline') {
            const all = styles.length > 0 && styles.every((s: any) => Boolean(s?.underline));
            nextVal = !all;
            stylePatch = { underline: nextVal };
            setProperties((prev) => ({ ...prev, underline: nextVal }));
          } else {
            const all = styles.length > 0 && styles.every((s: any) => Boolean(s?.linethrough));
            nextVal = !all;
            stylePatch = { linethrough: nextVal };
            setProperties((prev) => ({ ...prev, linethrough: nextVal }));
          }
          tObj.setSelectionStyles(stylePatch, tObj.selectionStart, tObj.selectionEnd);
          canvas.requestRenderAll();
          socketService.sendCanvasUpdate(canvas.toJSON(), 'modify');
          pushHistory(`${labelMap[styleKind]} Selection`);
          return;
        }

        const turnedOn = togglePropOnObj(tObj);
        if (isEditing && typeof (tObj as any).setSelectionStyles === 'function') {
          const patch =
            styleKind === 'bold'
              ? { fontWeight: turnedOn ? 'bold' : 'normal' }
              : styleKind === 'italic'
              ? { fontStyle: turnedOn ? 'italic' : 'normal' }
              : styleKind === 'underline'
              ? { underline: turnedOn }
              : { linethrough: turnedOn };
          (tObj as any).setSelectionStyles(patch, 0, (tObj.text || '').length);
        }
        tObj.setCoords();
        canvas.requestRenderAll();
        socketService.sendCanvasUpdate(canvas.toJSON(), 'modify');
        pushHistory(`Toggle ${labelMap[styleKind]}`);
        showToast(`${labelMap[styleKind]} ${turnedOn ? 'On' : 'Off'}`);
        return;
      }

      if (isTextOnPathObject(activeObj)) {
        const meta = (activeObj as any).textOnPathData || {};
        let patch: Record<string, any> = {};
        let turnedOn = false;
        if (styleKind === 'bold') {
          const cur = String(meta.fontWeight || properties.fontWeight || 'normal');
          const next = cur === 'bold' || cur === '700' ? 'normal' : 'bold';
          turnedOn = next === 'bold';
          patch = { fontWeight: next };
          setProperties((prev) => ({ ...prev, fontWeight: next }));
        } else if (styleKind === 'italic') {
          const cur = String(meta.fontStyle || properties.fontStyle || 'normal');
          const next = cur === 'italic' ? 'normal' : 'italic';
          turnedOn = next === 'italic';
          patch = { fontStyle: next };
          setProperties((prev) => ({ ...prev, fontStyle: next }));
        } else if (styleKind === 'underline') {
          turnedOn = !Boolean(meta.underline ?? properties.underline);
          patch = { underline: turnedOn };
          setProperties((prev) => ({ ...prev, underline: turnedOn }));
        } else {
          turnedOn = !Boolean(meta.linethrough ?? properties.linethrough);
          patch = { linethrough: turnedOn };
          setProperties((prev) => ({ ...prev, linethrough: turnedOn }));
        }
        const rebuilt = reflowTextOnPathGroup(canvas, activeObj as fabric.Group, patch);
        if (rebuilt) {
          setSelectedObject(rebuilt);
          socketService.sendCanvasUpdate(canvas.toJSON(), 'modify');
          pushHistory(`Toggle ${labelMap[styleKind]}`);
          showToast(`${labelMap[styleKind]} ${turnedOn ? 'On' : 'Off'}`);
        }
        return;
      }

      if (activeObj.type === 'activeselection') {
        const sel = activeObj as fabric.ActiveSelection;
        const textObjs = sel
          .getObjects()
          .filter((o) => o.type === 'i-text' || o.type === 'text' || o.type === 'textbox');
        if (textObjs.length > 0) {
          let lastState = false;
          textObjs.forEach((o) => {
            lastState = togglePropOnObj(o);
          });
          sel.setCoords();
          canvas.requestRenderAll();
          socketService.sendCanvasUpdate(canvas.toJSON(), 'modify');
          pushHistory(`Toggle ${labelMap[styleKind]}`);
          showToast(`${labelMap[styleKind]} ${lastState ? 'On' : 'Off'}`);
        }
      }
    },
    [canvas, properties.fontWeight, properties.fontStyle, properties.underline, properties.linethrough, pushHistory, showToast]
  );

  const handleStepFontSize = useCallback(
    (delta: number) => {
      if (!canvas) return;
      const activeObj = canvas.getActiveObject();
      if (!activeObj) return;

      const clampSize = (v: number) => Math.max(6, Math.min(400, Math.round(v)));

      if (activeObj.type === 'i-text' || activeObj.type === 'text' || activeObj.type === 'textbox') {
        const tObj = activeObj as fabric.IText;
        const isEditing = !!(tObj as any).isEditing;
        const hasRange =
          isEditing &&
          typeof tObj.selectionStart === 'number' &&
          typeof tObj.selectionEnd === 'number' &&
          tObj.selectionStart !== tObj.selectionEnd;

        if (hasRange) {
          const styles = tObj.getSelectionStyles(tObj.selectionStart, tObj.selectionEnd);
          const base = Number((styles[0] as any)?.fontSize || (tObj as any).fontSize || 24);
          const next = clampSize(base + delta);
          tObj.setSelectionStyles({ fontSize: next }, tObj.selectionStart, tObj.selectionEnd);
          setProperties((prev) => ({ ...prev, fontSize: next }));
          canvas.requestRenderAll();
          socketService.sendCanvasUpdate(canvas.toJSON(), 'modify');
          pushHistory('Font Size');
          showToast(`Font Size: ${next}pt`);
          return;
        }

        const next = clampSize(Number((tObj as any).fontSize || 24) + delta);
        (tObj as any).set('fontSize', next);
        tObj.setCoords();
        setProperties((prev) => ({ ...prev, fontSize: next }));
        canvas.requestRenderAll();
        socketService.sendCanvasUpdate(canvas.toJSON(), 'modify');
        pushHistory('Font Size');
        showToast(`Font Size: ${next}pt`);
        return;
      }

      if (isTextOnPathObject(activeObj)) {
        const curSize = Number((activeObj as any).textOnPathData?.fontSize || properties.fontSize || 24);
        const next = clampSize(curSize + delta);
        const rebuilt = reflowTextOnPathGroup(canvas, activeObj as fabric.Group, { fontSize: next });
        if (rebuilt) {
          setSelectedObject(rebuilt);
          setProperties((prev) => ({ ...prev, fontSize: next }));
          socketService.sendCanvasUpdate(canvas.toJSON(), 'modify');
          pushHistory('Font Size');
          showToast(`Font Size: ${next}pt`);
        }
        return;
      }

      if (activeObj.type === 'activeselection') {
        const sel = activeObj as fabric.ActiveSelection;
        const textObjs = sel
          .getObjects()
          .filter((o) => o.type === 'i-text' || o.type === 'text' || o.type === 'textbox');
        if (textObjs.length > 0) {
          let lastNext = 24;
          textObjs.forEach((o) => {
            lastNext = clampSize(Number((o as any).fontSize || 24) + delta);
            (o as any).set('fontSize', lastNext);
          });
          sel.setCoords();
          setProperties((prev) => ({ ...prev, fontSize: lastNext }));
          canvas.requestRenderAll();
          socketService.sendCanvasUpdate(canvas.toJSON(), 'modify');
          pushHistory('Font Size');
          showToast(`Font Size: ${lastNext}pt`);
        }
      }
    },
    [canvas, properties.fontSize, pushHistory, showToast]
  );

  const handleSwitchFillOutline = useCallback(() => {
    const normalizeSwatch = (val: unknown, fallback: string) => {
      if (typeof val === 'string' && val.trim()) {
        return val === 'none' ? 'transparent' : val;
      }
      return fallback;
    };

    const nextFill = currentStroke;
    const nextStroke = currentFill;
    setCurrentFill(nextFill);
    setCurrentStroke(nextStroke);

    if (!canvas) {
      showToast('Switched Fill & Outline colors');
      return;
    }

    const activeObj = canvas.getActiveObject();
    if (!activeObj) {
      setProperties((prev) => ({ ...prev, fill: nextFill, stroke: nextStroke }));
      showToast('Switched active Fill & Outline colors');
      return;
    }

    const swapObj = (o: fabric.FabricObject) => {
      const f = typeof o.fill === 'string' ? normalizeSwatch(o.fill, 'transparent') : '#00a651';
      const s = normalizeSwatch(o.stroke, 'transparent');
      const nextObjFill = s;
      const nextObjStroke = f;
      const curSw = Number(o.strokeWidth || 0);
      const nextSw =
        nextObjStroke !== 'transparent' ? Math.max(1, curSw || 1) : 0;
      o.set({
        fill: nextObjFill,
        stroke: nextObjStroke,
        strokeWidth: nextSw,
        strokeUniform: true,
      });
      o.setCoords();
      return { nextObjFill, nextObjStroke, nextSw };
    };

    if (activeObj.type === 'activeselection') {
      let last = { nextObjFill: nextFill, nextObjStroke: nextStroke, nextSw: 1 };
      (activeObj as fabric.ActiveSelection).forEachObject((o) => {
        last = swapObj(o);
      });
      activeObj.setCoords();
      setCurrentFill(last.nextObjFill);
      setCurrentStroke(last.nextObjStroke);
      setProperties((prev) => ({
        ...prev,
        fill: last.nextObjFill,
        stroke: last.nextObjStroke,
        strokeWidth: last.nextSw,
      }));
    } else {
      const res = swapObj(activeObj);
      setCurrentFill(res.nextObjFill);
      setCurrentStroke(res.nextObjStroke);
      setProperties((prev) => ({
        ...prev,
        fill: res.nextObjFill,
        stroke: res.nextObjStroke,
        strokeWidth: res.nextSw,
      }));
    }

    canvas.requestRenderAll();
    socketService.sendCanvasUpdate(canvas.toObject(SERIALIZE_PROPERTIES as any), 'modify');
    pushHistory('Switch Fill/Outline Colors');
    showToast('Switched Fill & Outline colors');
  }, [canvas, currentFill, currentStroke, pushHistory, showToast]);

  // Global Keyboard Shortcuts (All NuraDraw standard shortcuts + F1-F12)
  useEffect(() => {
    const handleGlobalKeyDown = (e: KeyboardEvent) => {
      // If typing inside an input element, select, or textarea, do not intercept
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable ||
          (target.tagName === 'INPUT' &&
            !['checkbox', 'radio', 'button', 'submit', 'reset', 'color', 'file'].includes(
              ((target as HTMLInputElement).type || 'text').toLowerCase()
            )))
      ) {
        return;
      }

      if (showSettingsModal || showUserGuideModal) {
        return;
      }

      const isCtrlOrCmd = e.ctrlKey || e.metaKey;
      const keyUpper = e.key.toUpperCase();
      const isTextSelectionObj = (obj: fabric.FabricObject | null | undefined): boolean => {
        if (!obj) return false;
        if (
          (obj as any).isEditing ||
          obj.type === 'i-text' ||
          obj.type === 'text' ||
          obj.type === 'textbox' ||
          isTextOnPathObject(obj)
        ) {
          return true;
        }
        if (obj.type === 'activeselection') {
          const members = (obj as fabric.ActiveSelection).getObjects();
          return members.length > 0 && members.every((m) => m.type === 'i-text' || m.type === 'text' || m.type === 'textbox');
        }
        return false;
      };

      // Ctrl+B = Bold when text is selected/editing, otherwise Effects -> Adjust -> Light...
      if (isCtrlOrCmd && !e.altKey && !e.shiftKey && keyUpper === 'B') {
        const curObj = canvas?.getActiveObject();
        e.preventDefault();
        e.stopPropagation();
        if (isTextSelectionObj(curObj)) {
          handleToggleTextStyle('bold');
        } else if (curObj) {
          setActiveEffectDialog(null);
          setActiveAdjustEffect('light');
          openOrFocusDocker('properties');
        } else {
          showToast('Select text for Bold or an object for Brightness/Contrast');
        }
        return;
      }

      // If actively editing text in a Fabric IText on canvas, handle text-editing shortcuts and let typing proceed
      if (canvas) {
        const activeObj = canvas.getActiveObject();
        if (activeObj && (activeObj as any).isEditing) {
          if (isCtrlOrCmd && !e.altKey && !e.shiftKey && keyUpper === 'I') {
            e.preventDefault();
            e.stopPropagation();
            handleToggleTextStyle('italic');
            return;
          }
          if (isCtrlOrCmd && !e.altKey && !e.shiftKey && keyUpper === 'U') {
            e.preventDefault();
            e.stopPropagation();
            handleToggleTextStyle('underline');
            return;
          }
          if (isCtrlOrCmd && !e.altKey && e.shiftKey && keyUpper === 'K') {
            e.preventDefault();
            e.stopPropagation();
            handleToggleTextStyle('linethrough');
            return;
          }
          if (isCtrlOrCmd && !e.altKey && (e.key === '>' || (e.shiftKey && (e.code === 'Period' || e.key === '.')))) {
            e.preventDefault();
            e.stopPropagation();
            handleStepFontSize(2);
            return;
          }
          if (isCtrlOrCmd && !e.altKey && (e.key === '<' || (e.shiftKey && (e.code === 'Comma' || e.key === ',')))) {
            e.preventDefault();
            e.stopPropagation();
            handleStepFontSize(-2);
            return;
          }
          if (isCtrlOrCmd && !e.shiftKey && !e.altKey && keyUpper === 'R') {
            e.preventDefault();
          }
          if (isCtrlOrCmd && !e.shiftKey && !e.altKey && keyUpper === 'P') {
            e.preventDefault();
            e.stopPropagation();
            if (typeof (activeObj as any).exitEditing === 'function') {
              (activeObj as any).exitEditing();
              canvas.requestRenderAll();
            }
            handleOpenPrintDialogRef.current();
            return;
          }
          if (isCtrlOrCmd && !e.shiftKey && !e.altKey && keyUpper === 'L') {
            e.preventDefault();
            e.stopPropagation();
            (activeObj as any).set('textAlign', 'left');
            setProperties((prev) => ({ ...prev, textAlign: 'left' }));
            canvas.requestRenderAll();
          }
          return;
        }
      }

      // Dispatch user-customized shortcuts first (and suppress old default keys for rebound/cleared actions)
      const customMap = customShortcutsRef.current;
      const runShortcutAction = (id: string): boolean => {
        switch (id) {
          case 'file_new':
            handleNewDocument();
            return true;
          case 'file_open':
            fileInputRef.current?.click();
            return true;
          case 'file_save':
            handleSaveDocumentRef.current();
            return true;
          case 'file_save_as':
            handleSaveAsRef.current();
            return true;
          case 'file_close':
            handleCloseDocumentRef.current();
            return true;
          case 'file_import':
            importInputRef.current?.click();
            return true;
          case 'file_export':
            if (groupEditStackRef.current.length > 0) handleExitGroupEdit(true);
            setExportDialogMode('export');
            setShowExportModal(true);
            return true;
          case 'file_export_web':
            if (groupEditStackRef.current.length > 0) handleExitGroupEdit(true);
            setExportDialogMode('export');
            setExportDefaultFormat('png');
            setShowExportModal(true);
            showToast('Export for Web (PNG)...');
            return true;
          case 'file_print':
            handleOpenPrintDialogRef.current();
            return true;
          case 'file_page_setup':
            openPageSetup('size');
            return true;
          case 'file_settings':
            openSettings('appearance');
            return true;
          case 'edit_undo':
            if (!e.repeat) void handleUndo();
            return true;
          case 'edit_redo':
            if (!e.repeat) void handleRedo();
            return true;
          case 'edit_copy':
            lastNativeCopyTimeRef.current = Date.now();
            void handleCopy();
            return true;
          case 'edit_cut':
            lastNativeCopyTimeRef.current = Date.now();
            void handleCut();
            return true;
          case 'edit_paste':
            void handlePaste();
            return true;
          case 'edit_paste_in_view':
            void handlePasteInView();
            return true;
          case 'edit_duplicate':
            handleDuplicate();
            return true;
          case 'edit_step_repeat':
            setShowStepRepeatModal(true);
            return true;
          case 'edit_repeat':
            handleRepeat();
            return true;
          case 'edit_delete': {
            if (activeTool === 'shape' && curveEditState.selectedNodeCount > 0) return false;
            const activeObj = canvas?.getActiveObject();
            if (activeObj && !(activeObj as any).isEditing) {
              handleDelete();
              return true;
            }
            return false;
          }
          case 'edit_select_all':
            handleSelectAll('objects');
            return true;
          case 'edit_find_replace':
            if (activeDocker === 'find_replace') setActiveDocker(null);
            else openOrFocusDocker('find_replace');
            return true;
          case 'obj_group':
            handleGroup();
            return true;
          case 'obj_ungroup':
            handleUngroup();
            return true;
          case 'obj_combine': {
            const activeObj = canvas?.getActiveObject();
            if (canShapeSelection(activeObj)) {
              handleShapeOperation('combine');
            } else {
              showToast('Select two or more objects (or a Group) to Combine');
            }
            return true;
          }
          case 'obj_break_apart':
            handleBreakApart();
            return true;
          case 'obj_convert_curves':
            handleConvertToCurves();
            return true;
          case 'obj_switch_colors':
            handleSwitchFillOutline();
            return true;
          case 'obj_fountain_fill':
            setShowFountainFillModal((prev) => !prev);
            return true;
          case 'obj_outline_color':
            if (canvas?.getActiveObject()) {
              setShowOutlineColorModal((prev) => !prev);
            } else {
              handleSaveAsRef.current();
            }
            return true;
          case 'obj_properties':
            handleOpenProperties();
            return true;
          case 'tool_pick':
            setActiveTool('pick');
            showToast('Pick Tool');
            return true;
          case 'tool_shape':
            setActiveTool((prev) => (prev === 'shape' ? 'pick' : 'shape'));
            return true;
          case 'tool_zoom':
            setActiveTool('zoom');
            showToast('Zoom Tool');
            return true;
          case 'tool_freehand':
            setActiveTool('freehand');
            showToast('Freehand Tool');
            return true;
          case 'tool_bezier':
            setActiveTool('bezier');
            showToast('Bézier Tool');
            return true;
          case 'tool_rectangle':
            setActiveTool('rectangle');
            showToast('Rectangle Tool');
            return true;
          case 'tool_ellipse':
            setActiveTool('ellipse');
            showToast('Ellipse Tool');
            return true;
          case 'tool_text':
            setActiveTool('text');
            showToast('Text Tool');
            return true;
          case 'tool_eyedropper':
            setActiveTool('eyedropper');
            showToast('Color Eyedropper');
            return true;
          case 'tool_eraser':
            setActiveTool('eraser');
            showToast('Eraser Tool');
            return true;
          case 'align_left':
          case 'align_right':
          case 'align_top':
          case 'align_bottom':
          case 'align_center':
          case 'align_middle': {
            const activeObj = canvas?.getActiveObject();
            if (activeObj && !(activeObj as any).isEditing) {
              handleAlign(id.replace('align_', '') as AlignMode);
              return true;
            }
            return false;
          }
          case 'dist_left':
          case 'dist_right':
          case 'dist_top':
          case 'dist_bottom':
          case 'dist_center':
          case 'dist_middle':
          case 'dist_horizontal':
          case 'dist_vertical':
            handleDistribute(id.replace('dist_', '') as DistributeMode);
            return true;
          case 'view_zoom_in':
            setZoomLevel((z) => Math.min(4096, Number((z * 1.25).toFixed(4))));
            return true;
          case 'view_zoom_out':
          case 'view_reduce_size':
            setZoomLevel((z) => Math.max(0.01, Number((z * 0.8).toFixed(4))));
            return true;
          case 'view_actual_size':
            setZoomLevel(1);
            showToast('Actual Size (100%)');
            return true;
          case 'view_zoom_fit':
            handleZoomMode('to_fit');
            return true;
          case 'view_fit_page':
            handleZoomMode('to_page');
            return true;
          case 'view_fullscreen':
            handleFullScreenPreview();
            return true;
          case 'view_rulers':
            setShowRulers((r) => !r);
            return true;
          case 'view_align_guides':
            setShowAlignmentGuides((a) => !a);
            return true;
          case 'view_dynamic_guides':
            setShowDynamicGuides((d) => !d);
            return true;
          case 'snap_toggle':
            setSnapConfig((prev) => ({ ...prev, enabled: !prev.enabled }));
            return true;
          case 'snap_objects':
            setSnapConfig((prev) => ({ ...prev, snapToObjects: !prev.snapToObjects }));
            return true;
          case 'snap_grid':
            setSnapConfig((prev) => ({ ...prev, snapToGrid: !prev.snapToGrid }));
            return true;
          case 'snap_ortho':
            setSnapConfig((prev) => {
              const next = !prev.orthoMode;
              showToast(next ? 'Ortho Mode: ON (0° / 90°)' : 'Ortho Mode: OFF');
              return { ...prev, orthoMode: next };
            });
            return true;
          case 'text_edit':
            setActiveTextDialog('edit_text');
            return true;
          case 'text_convert_para':
            handleTextActionRef.current('convert_paragraph');
            return true;
          case 'text_align_baseline':
            handleTextActionRef.current('align_baseline');
            return true;
          case 'fx_contour':
            setActiveAdjustEffect(null);
            setActiveEffectDialog({ kind: 'contour' });
            openOrFocusDocker('properties');
            return true;
          case 'fx_envelope':
            setActiveAdjustEffect(null);
            setActiveEffectDialog({ kind: 'envelope' });
            openOrFocusDocker('properties');
            return true;
          case 'fx_lens':
            setActiveAdjustEffect(null);
            setActiveEffectDialog({ kind: 'lens' });
            openOrFocusDocker('properties');
            return true;
          case 'fx_symmetry':
            handleCreateSymmetry();
            return true;
          case 'win_hints':
            toggleDockerById('hints');
            return true;
          case 'win_transform':
            toggleDockerById('transform');
            return true;
          case 'win_align_docker':
            toggleDockerById('align');
            return true;
          case 'win_text_docker':
            toggleDockerById('text');
            return true;
          case 'win_symbols_docker':
            toggleDockerById('symbols');
            return true;
          case 'win_styles_docker':
            toggleDockerById('object_styles');
            return true;
          case 'win_color_styles':
            toggleDockerById('color_styles');
            return true;
          case 'win_glyphs_docker':
            toggleDockerById('glyphs');
            return true;
          default:
            return false;
        }
      };

      if (Object.keys(customMap).length > 0) {
        // 1. Check customized keybindings first
        for (const def of DEFAULT_SHORTCUTS) {
          if (!isShortcutCustomized(def.id, customMap)) continue;
          const eff = getEffectiveShortcut(def.id, customMap);
          if (eff && matchesShortcutCombo(e, eff)) {
            const handled = runShortcutAction(def.id);
            if (handled) {
              e.preventDefault();
              e.stopPropagation();
              return;
            }
          }
        }
        // 2. Suppress old default keys for actions the user rebound or cleared
        for (const def of DEFAULT_SHORTCUTS) {
          if (!isShortcutCustomized(def.id, customMap)) continue;
          const matchesDefault =
            matchesShortcutCombo(e, def.defaultCombo) ||
            (def.id === 'edit_delete' && e.key === 'Backspace' && !isCtrlOrCmd && !e.altKey) ||
            (def.id === 'view_zoom_in' &&
              isCtrlOrCmd &&
              !e.altKey &&
              (e.key === '+' || e.key === '=' || e.code === 'Equal' || e.code === 'NumpadAdd'));
          if (!matchesDefault) continue;
          // Preserve context-sensitive Ctrl+I (Italic) and Ctrl+U (Underline) on text
          if (
            (def.id === 'file_import' || def.id === 'obj_ungroup') &&
            isTextSelectionObj(canvas?.getActiveObject())
          ) {
            continue;
          }
          // Preserve Backspace/Delete inside Shape tool node deletion
          if (def.id === 'edit_delete' && activeTool === 'shape' && curveEditState.selectedNodeCount > 0) {
            continue;
          }
          e.preventDefault();
          return;
        }
      }

      // Ctrl+Shift+B = Brightness/Contrast (Adjust -> Light...)
      if (isCtrlOrCmd && e.shiftKey && !e.altKey && keyUpper === 'B') {
        e.preventDefault();
        e.stopPropagation();
        if (canvas?.getActiveObject()) {
          setActiveEffectDialog(null);
          setActiveAdjustEffect('light');
          openOrFocusDocker('properties');
        } else {
          showToast('Select an object or image first');
        }
        return;
      }

      // Ctrl+Shift+U = Effects -> Adjust -> Hue/Saturation/Lightness...
      if (isCtrlOrCmd && e.shiftKey && !e.altKey && keyUpper === 'U') {
        e.preventDefault();
        e.stopPropagation();
        if (canvas?.getActiveObject()) {
          setActiveEffectDialog(null);
          setActiveAdjustEffect('hsl');
          openOrFocusDocker('properties');
        } else {
          showToast('Select an object or image first');
        }
        return;
      }

      // Ctrl+Shift+K = Strikethrough when text selected, otherwise Adjust Color Balance
      if (isCtrlOrCmd && e.shiftKey && !e.altKey && keyUpper === 'K') {
        e.preventDefault();
        e.stopPropagation();
        const curObj = canvas?.getActiveObject();
        if (isTextSelectionObj(curObj)) {
          handleToggleTextStyle('linethrough');
        } else if (curObj) {
          setActiveEffectDialog(null);
          setActiveAdjustEffect('color_balance');
          openOrFocusDocker('properties');
        } else {
          showToast('Select text for Strikethrough or an object for Color Balance');
        }
        return;
      }

      // Ctrl+Shift+> / Ctrl+Shift+< = Increase / Decrease Font Size
      if (isCtrlOrCmd && !e.altKey && (e.key === '>' || (e.shiftKey && (e.code === 'Period' || e.key === '.')))) {
        e.preventDefault();
        e.stopPropagation();
        handleStepFontSize(2);
        return;
      }
      if (isCtrlOrCmd && !e.altKey && (e.key === '<' || (e.shiftKey && (e.code === 'Comma' || e.key === ',')))) {
        e.preventDefault();
        e.stopPropagation();
        handleStepFontSize(-2);
        return;
      }

      // Ctrl+Z / Cmd+Z = Undo (NuraDraw shortcut)
      if (isCtrlOrCmd && !e.altKey && !e.shiftKey && keyUpper === 'Z') {
        e.preventDefault();
        e.stopPropagation();
        if (!e.repeat) {
          void handleUndo();
        }
        return;
      }

      // Ctrl+Y / Cmd+Y = Redo (NuraDraw shortcut)
      // Also support Ctrl+Shift+Z / Cmd+Shift+Z = Redo
      if (
        (isCtrlOrCmd && !e.altKey && !e.shiftKey && keyUpper === 'Y') ||
        (isCtrlOrCmd && !e.altKey && e.shiftKey && keyUpper === 'Z')
      ) {
        e.preventDefault();
        e.stopPropagation();
        if (!e.repeat) {
          void handleRedo();
        }
        return;
      }

      // Ctrl+J / Cmd+J = Options & Settings
      if (isCtrlOrCmd && !e.shiftKey && !e.altKey && keyUpper === 'J') {
        e.preventDefault();
        openSettings('appearance');
        return;
      }

      // Ctrl+Shift+P / Cmd+Shift+P = Page Setup
      if (isCtrlOrCmd && e.shiftKey && !e.altKey && keyUpper === 'P') {
        e.preventDefault();
        openPageSetup('size');
        return;
      }

      // Ctrl+N = New Document
      if (isCtrlOrCmd && !e.shiftKey && !e.altKey && keyUpper === 'N') {
        e.preventDefault();
        handleNewDocument();
        return;
      }

      // Ctrl+O = Open Document
      if (isCtrlOrCmd && !e.shiftKey && !e.altKey && keyUpper === 'O') {
        e.preventDefault();
        fileInputRef.current?.click();
        return;
      }

      // Ctrl+Alt+Shift+S = Export for Web (PNG)
      if (isCtrlOrCmd && e.altKey && e.shiftKey && keyUpper === 'S') {
        e.preventDefault();
        e.stopPropagation();
        if (groupEditStackRef.current.length > 0) handleExitGroupEdit(true);
        setExportDialogMode('export');
        setExportDefaultFormat('png');
        setShowExportModal(true);
        showToast('Export for Web (PNG)...');
        return;
      }

      // Ctrl+S = Save / Ctrl+Shift+S = Save As
      if (isCtrlOrCmd && !e.altKey && keyUpper === 'S') {
        e.preventDefault();
        if (e.shiftKey) {
          handleSaveAsRef.current();
        } else {
          handleSaveDocumentRef.current();
        }
        return;
      }

      // Ctrl+W = Close Document
      if (isCtrlOrCmd && !e.shiftKey && !e.altKey && keyUpper === 'W') {
        e.preventDefault();
        e.stopPropagation();
        handleCloseDocumentRef.current();
        return;
      }

      // Ctrl+I = Italic (when text selected) OR Import File
      if (isCtrlOrCmd && !e.shiftKey && !e.altKey && keyUpper === 'I') {
        e.preventDefault();
        e.stopPropagation();
        const curObj = canvas?.getActiveObject();
        if (isTextSelectionObj(curObj)) {
          handleToggleTextStyle('italic');
        } else {
          importInputRef.current?.click();
        }
        return;
      }

      // Ctrl+Shift+E = Fit to Page
      if (isCtrlOrCmd && e.shiftKey && !e.altKey && keyUpper === 'E') {
        e.preventDefault();
        e.stopPropagation();
        handleZoomMode('to_page');
        showToast('Fit to Page');
        return;
      }

      // Ctrl+E = Export File
      if (isCtrlOrCmd && !e.shiftKey && !e.altKey && keyUpper === 'E') {
        e.preventDefault();
        if (groupEditStackRef.current.length > 0) handleExitGroupEdit(true);
        setExportDialogMode('export');
        setShowExportModal(true);
        return;
      }

      // Ctrl+P = Classic 6-tab Print Dialog
      if (isCtrlOrCmd && !e.shiftKey && !e.altKey && keyUpper === 'P') {
        e.preventDefault();
        handleOpenPrintDialogRef.current();
        return;
      }

      // Ctrl+C / Cmd+C = Copy (internal + OS clipboard)
      if (isCtrlOrCmd && !e.shiftKey && !e.altKey && keyUpper === 'C') {
        e.preventDefault();
        lastNativeCopyTimeRef.current = Date.now();
        void handleCopy();
        return;
      }

      // Ctrl+X / Cmd+X = Cut (internal + OS clipboard)
      if (isCtrlOrCmd && !e.shiftKey && !e.altKey && keyUpper === 'X') {
        e.preventDefault();
        lastNativeCopyTimeRef.current = Date.now();
        void handleCut();
        return;
      }

      // Ctrl+V = Paste / Ctrl+Shift+V = Paste in View
      if (isCtrlOrCmd && !e.altKey && keyUpper === 'V') {
        if (e.shiftKey) {
          e.preventDefault();
          void handlePasteInView();
        } else {
          // Do not preventDefault on Ctrl+V so the browser fires a native `paste` ClipboardEvent
          // with full synchronous DataTransfer (screenshots, images, files, SVG, HTML, text) without prompts.
          const prevTs = lastNativePasteTimeRef.current;
          window.setTimeout(() => {
            if (lastNativePasteTimeRef.current === prevTs) {
              void handlePaste();
            }
          }, 60);
        }
        return;
      }

      // Ctrl+D = Duplicate / Ctrl+Shift+D = Step and Repeat
      if (isCtrlOrCmd && !e.altKey && keyUpper === 'D') {
        e.preventDefault();
        if (e.shiftKey) {
          setShowStepRepeatModal(true);
        } else {
          handleDuplicate();
        }
        return;
      }

      // Ctrl+R = Repeat last action
      if (isCtrlOrCmd && !e.shiftKey && !e.altKey && keyUpper === 'R') {
        e.preventDefault();
        handleRepeat();
        return;
      }

      // Ctrl+A = Select All Objects
      if (isCtrlOrCmd && !e.shiftKey && !e.altKey && keyUpper === 'A') {
        e.preventDefault();
        handleSelectAll('objects');
        return;
      }

      // Ctrl+G = Group Objects
      if (isCtrlOrCmd && !e.shiftKey && !e.altKey && keyUpper === 'G') {
        e.preventDefault();
        handleGroup();
        return;
      }

      // Ctrl+U = Underline (when text selected) OR Ungroup Objects
      if (isCtrlOrCmd && !e.shiftKey && !e.altKey && keyUpper === 'U') {
        e.preventDefault();
        e.stopPropagation();
        const curObj = canvas?.getActiveObject();
        if (isTextSelectionObj(curObj)) {
          handleToggleTextStyle('underline');
        } else {
          handleUngroup();
        }
        return;
      }

      // Ctrl+F = Find and Replace Docker
      if (isCtrlOrCmd && !e.shiftKey && !e.altKey && keyUpper === 'F') {
        e.preventDefault();
        if (activeDocker === 'find_replace') {
          setActiveDocker(null);
        } else {
          openOrFocusDocker('find_replace');
        }
        return;
      }

      // Ctrl+Alt+0 = Actual Size (100%)
      if (isCtrlOrCmd && e.altKey && !e.shiftKey && (e.key === '0' || e.code === 'Digit0' || e.code === 'Numpad0')) {
        e.preventDefault();
        e.stopPropagation();
        setZoomLevel(1);
        showToast('Actual Size (100%)');
        return;
      }

      // Shift+Esc = Exit Focus Mode
      if (e.shiftKey && e.key === 'Escape') {
        e.preventDefault();
        handleExitFocusMode();
        return;
      }

      // Delete / Backspace = Delete selected object(s) (skip when Shape tool is deleting nodes)
      if (e.key === 'Delete' || e.key === 'Backspace') {
        if (activeTool === 'shape' && curveEditState.selectedNodeCount > 0) {
          return;
        }
        const activeObj = canvas?.getActiveObject();
        if (activeObj && !(activeObj as any).isEditing) {
          e.preventDefault();
          handleDelete();
          return;
        }
      }

      // Alt + Distribute Shortcuts (Alt+L, Alt+E, Alt+R, Alt+T, Alt+C, Alt+B, Alt+H, Alt+V)
      if (e.altKey && !isCtrlOrCmd && !e.shiftKey) {
        if (keyUpper === 'L') {
          e.preventDefault();
          handleDistribute('left');
          return;
        }
        if (keyUpper === 'E') {
          e.preventDefault();
          handleDistribute('middle');
          return;
        }
        if (keyUpper === 'R') {
          e.preventDefault();
          handleDistribute('right');
          return;
        }
        if (keyUpper === 'T') {
          e.preventDefault();
          handleDistribute('top');
          return;
        }
        if (keyUpper === 'C') {
          e.preventDefault();
          handleDistribute('center');
          return;
        }
        if (keyUpper === 'B') {
          e.preventDefault();
          handleDistribute('bottom');
          return;
        }
        if (keyUpper === 'H') {
          e.preventDefault();
          handleDistribute('horizontal');
          return;
        }
        if (keyUpper === 'V') {
          e.preventDefault();
          handleDistribute('vertical');
          return;
        }
      }

      // Single-Key Alignment Shortcuts (L, E, R, T, C, B) when object(s) selected
      if (!isCtrlOrCmd && !e.altKey && !e.shiftKey && canvas?.getActiveObject()) {
        const activeObj = canvas.getActiveObject();
        if (activeObj && !(activeObj as any).isEditing) {
          if (keyUpper === 'L') {
            e.preventDefault();
            handleAlign('left');
            return;
          }
          if (keyUpper === 'R') {
            e.preventDefault();
            handleAlign('right');
            return;
          }
          if (keyUpper === 'T') {
            e.preventDefault();
            handleAlign('top');
            return;
          }
          if (keyUpper === 'B') {
            e.preventDefault();
            handleAlign('bottom');
            return;
          }
          if (keyUpper === 'C') {
            e.preventDefault();
            handleAlign('center');
            return;
          }
          if (keyUpper === 'E') {
            e.preventDefault();
            handleAlign('middle');
            return;
          }
        }
      }

      // P = Pick Tool
      if (!isCtrlOrCmd && !e.altKey && !e.shiftKey && keyUpper === 'P') {
        e.preventDefault();
        setActiveTool('pick');
        showToast('Pick Tool (P)');
        return;
      }

      // X = Switch Fill/Outline Colors (Shift+X = Eraser Tool)
      if (!isCtrlOrCmd && !e.altKey && !e.shiftKey && keyUpper === 'X') {
        e.preventDefault();
        handleSwitchFillOutline();
        return;
      }
      if (!isCtrlOrCmd && !e.altKey && e.shiftKey && keyUpper === 'X') {
        e.preventDefault();
        setActiveTool('eraser');
        showToast('Eraser Tool');
        return;
      }

      // I = Color Eyedropper Tool
      if (!isCtrlOrCmd && !e.altKey && !e.shiftKey && keyUpper === 'I') {
        e.preventDefault();
        setActiveTool('eyedropper');
        showToast('Color Eyedropper (I)');
        return;
      }

      // Alt+Z = Toggle Snap to Objects (NuraDraw shortcut)
      if (e.altKey && !isCtrlOrCmd && keyUpper === 'Z') {
        e.preventDefault();
        setSnapConfig((prev) => ({ ...prev, snapToObjects: !prev.snapToObjects }));
        return;
      }

      // Alt+Y = Toggle Snap to Document Grid (NuraDraw shortcut)
      if (e.altKey && !isCtrlOrCmd && keyUpper === 'Y') {
        e.preventDefault();
        setSnapConfig((prev) => ({ ...prev, snapToGrid: !prev.snapToGrid }));
        return;
      }

      // Alt+F7 = Toggle Transform Docker (NuraDraw shortcut)
      if (e.altKey && !isCtrlOrCmd && (e.key === 'F7' || e.code === 'F7')) {
        e.preventDefault();
        toggleDockerById('transform');
        return;
      }

      // Escape = Close Modal/Preview, Cancel PowerClip/FitText Picking, or Exit Group Editing
      if (e.key === 'Escape') {
        if (showOutlineColorModal) {
          e.preventDefault();
          setShowOutlineColorModal(false);
          return;
        }
        if (showFountainFillModal) {
          e.preventDefault();
          setShowFountainFillModal(false);
          return;
        }
        if (fullScreenPreviewUrl) {
          e.preventDefault();
          setFullScreenPreviewUrl(null);
          return;
        }
        if (pendingImportRef.current) {
          e.preventDefault();
          setPendingImport(null);
          showToast('Import cancelled');
          return;
        }
        if (powerClipPicking) {
          e.preventDefault();
          setPowerClipPicking(false);
          powerClipSourceRef.current = null;
          return;
        }
        if (fitTextPicking) {
          e.preventDefault();
          setFitTextPicking(false);
          fitTextSourceRef.current = null;
          return;
        }
        if (groupEditStackRef.current.length > 0) {
          e.preventDefault();
          handleExitGroupEdit(false);
          return;
        }
        if (symmetryEditingConfigRef.current) {
          e.preventDefault();
          void handleFinishSymmetry();
          return;
        }
        if (activeTool === 'smart_fill') {
          e.preventDefault();
          setActiveTool('pick');
          return;
        }
      }

      // Enter / Space while an imported object is awaiting placement -> place at original size centered on page
      if (pendingImportRef.current && !isCtrlOrCmd && !e.altKey && (e.key === 'Enter' || e.key === ' ')) {
        e.preventDefault();
        const item = pendingImportRef.current;
        const cx = Math.max(0, (pageConfig.width - item.origWidth) / 2);
        const cy = Math.max(0, (pageConfig.height - item.origHeight) / 2);
        handlePlacePendingImportRef.current({ mode: 'original', x: cx, y: cy });
        return;
      }

      // '+' key (numpad plus or shift+'=') = Duplicate (NuraDraw shortcut)
      if (!isCtrlOrCmd && !e.altKey && (e.key === '+' || e.code === 'NumpadAdd')) {
        const activeObj = canvas?.getActiveObject();
        if (activeObj && !(activeObj as any).isEditing) {
          e.preventDefault();
          handleDuplicate();
          return;
        }
      }

      // Ctrl+Q / Cmd+Q = Convert to Curves (NuraDraw shortcut)
      if (isCtrlOrCmd && !e.shiftKey && (e.key === 'q' || e.key === 'Q')) {
        e.preventDefault();
        handleConvertToCurves();
        return;
      }

      // Ctrl+K / Cmd+K = Break Apart (NuraDraw shortcut)
      if (isCtrlOrCmd && !e.shiftKey && (e.key === 'k' || e.key === 'K')) {
        e.preventDefault();
        handleBreakApart();
        return;
      }

      // Ctrl+L / Cmd+L = Combine Selected Objects (NuraDraw shortcut: merges curves or punches holes/cutouts)
      if (isCtrlOrCmd && !e.shiftKey && !e.altKey && (e.key === 'l' || e.key === 'L')) {
        e.preventDefault();
        e.stopPropagation();
        const activeObj = canvas?.getActiveObject();
        if (canShapeSelection(activeObj)) {
          handleShapeOperation('combine');
        } else {
          showToast('Select two or more objects (or a Group) to Combine (Ctrl+L)');
        }
        return;
      }

      // Alt+S = Create New Symmetry (NuraDraw shortcut)
      if (e.altKey && !isCtrlOrCmd && (e.key === 's' || e.key === 'S')) {
        e.preventDefault();
        handleCreateSymmetry();
        return;
      }

      // Alt+Enter = Properties Docker (NuraDraw shortcut)
      if (e.altKey && !isCtrlOrCmd && e.key === 'Enter') {
        e.preventDefault();
        handleOpenProperties();
        return;
      }

      // Window Dockers Shortcuts (Ctrl+Shift+A, Ctrl+T, Ctrl+F3, Ctrl+F5, Ctrl+F6, Ctrl+F11)
      if (isCtrlOrCmd && e.shiftKey && !e.altKey && (e.key === 'a' || e.key === 'A')) {
        e.preventDefault();
        toggleDockerById('align');
        return;
      }
      if (isCtrlOrCmd && !e.shiftKey && !e.altKey && (e.key === 't' || e.key === 'T')) {
        e.preventDefault();
        toggleDockerById('text');
        return;
      }
      if (isCtrlOrCmd && !e.shiftKey && !e.altKey && (e.key === 'F5' || e.code === 'F5')) {
        e.preventDefault();
        toggleDockerById('object_styles');
        return;
      }
      if (isCtrlOrCmd && !e.shiftKey && !e.altKey && (e.key === 'F3' || e.code === 'F3')) {
        e.preventDefault();
        toggleDockerById('symbols');
        return;
      }
      if (isCtrlOrCmd && !e.shiftKey && !e.altKey && (e.key === 'F11' || e.code === 'F11')) {
        e.preventDefault();
        toggleDockerById('glyphs');
        return;
      }
      if (isCtrlOrCmd && !e.shiftKey && !e.altKey && (e.key === 'F6' || e.code === 'F6')) {
        e.preventDefault();
        toggleDockerById('color_styles');
        return;
      }

      // Ctrl+Shift+T = Edit Text...
      if (isCtrlOrCmd && e.shiftKey && !e.altKey && (e.key === 't' || e.key === 'T')) {
        e.preventDefault();
        setActiveTextDialog('edit_text');
        return;
      }

      // Ctrl+F8 = Convert To Paragraph / Artistic Text
      if (isCtrlOrCmd && !e.shiftKey && !e.altKey && (e.key === 'F8' || e.code === 'F8')) {
        e.preventDefault();
        handleTextActionRef.current('convert_paragraph');
        return;
      }

      // Alt+F12 = Align to Baseline
      if (e.altKey && !isCtrlOrCmd && (e.key === 'F12' || e.code === 'F12')) {
        e.preventDefault();
        handleTextActionRef.current('align_baseline');
        return;
      }

      // Ctrl+F9 = Contour Effect
      if (isCtrlOrCmd && !e.shiftKey && !e.altKey && (e.key === 'F9' || e.code === 'F9')) {
        e.preventDefault();
        setActiveAdjustEffect(null);
        setActiveEffectDialog({ kind: 'contour' });
        openOrFocusDocker('properties');
        return;
      }

      // Ctrl+F7 = Envelope Effect
      if (isCtrlOrCmd && !e.shiftKey && !e.altKey && (e.key === 'F7' || e.code === 'F7')) {
        e.preventDefault();
        setActiveAdjustEffect(null);
        setActiveEffectDialog({ kind: 'envelope' });
        openOrFocusDocker('properties');
        return;
      }

      // Alt+F3 = Lens Effect
      if (e.altKey && !isCtrlOrCmd && (e.key === 'F3' || e.code === 'F3')) {
        e.preventDefault();
        setActiveAdjustEffect(null);
        setActiveEffectDialog({ kind: 'lens' });
        openOrFocusDocker('properties');
        return;
      }

      // F1 = NuraDraw Help (Hints & Shortcuts Docker)
      if (!isCtrlOrCmd && !e.altKey && !e.shiftKey && (e.key === 'F1' || e.code === 'F1')) {
        e.preventDefault();
        e.stopPropagation();
        toggleDockerById('hints');
        return;
      }

      // F2 = Zoom Tool
      if (!isCtrlOrCmd && !e.altKey && !e.shiftKey && (e.key === 'F2' || e.code === 'F2')) {
        e.preventDefault();
        e.stopPropagation();
        setActiveTool('zoom');
        showToast('Zoom Tool (F2)');
        return;
      }

      // F3 = To Reduce Size (Zoom Out)
      if (!isCtrlOrCmd && !e.altKey && !e.shiftKey && (e.key === 'F3' || e.code === 'F3')) {
        e.preventDefault();
        e.stopPropagation();
        setZoomLevel((z) => {
          const next = Math.max(0.01, Number((z * 0.8).toFixed(4)));
          return next;
        });
        return;
      }

      // Shift+F5 = Bézier Tool
      if (!isCtrlOrCmd && !e.altKey && e.shiftKey && (e.key === 'F5' || e.code === 'F5')) {
        e.preventDefault();
        e.stopPropagation();
        setActiveTool('bezier');
        showToast('Bézier Tool (Shift+F5)');
        return;
      }

      // F5 = Freehand Tool
      if (!isCtrlOrCmd && !e.altKey && !e.shiftKey && (e.key === 'F5' || e.code === 'F5')) {
        e.preventDefault();
        e.stopPropagation();
        setActiveTool('freehand');
        showToast('Freehand Tool (F5)');
        return;
      }

      // F6 = Rectangle Tool
      if (!isCtrlOrCmd && !e.altKey && !e.shiftKey && (e.key === 'F6' || e.code === 'F6')) {
        e.preventDefault();
        e.stopPropagation();
        setActiveTool('rectangle');
        showToast('Rectangle Tool (F6)');
        return;
      }

      // F7 = Ellipse Tool (Circle)
      if (!isCtrlOrCmd && !e.altKey && !e.shiftKey && (e.key === 'F7' || e.code === 'F7')) {
        e.preventDefault();
        e.stopPropagation();
        setActiveTool('ellipse');
        showToast('Ellipse Tool (F7)');
        return;
      }

      // Shift+F8 or Alt+F8 = Toggle AutoCAD Ortho Mode (keeps F8 for NuraDraw Text Tool)
      if (!isCtrlOrCmd && (e.shiftKey || e.altKey) && (e.key === 'F8' || e.code === 'F8')) {
        e.preventDefault();
        e.stopPropagation();
        setSnapConfig((prev) => {
          const next = !prev.orthoMode;
          showToast(next ? 'Ortho Mode: ON (0° / 90°)' : 'Ortho Mode: OFF');
          return { ...prev, orthoMode: next };
        });
        return;
      }

      // F8 = Text Tool (NuraDraw standard shortcut)
      if (!isCtrlOrCmd && !e.altKey && !e.shiftKey && (e.key === 'F8' || e.code === 'F8')) {
        e.preventDefault();
        setActiveTool('text');
        showToast('Text Tool (F8)');
        return;
      }

      // F9 = Full-screen Preview
      if (!isCtrlOrCmd && !e.altKey && !e.shiftKey && (e.key === 'F9' || e.code === 'F9')) {
        e.preventDefault();
        handleFullScreenPreview();
        return;
      }

      // F4 = Zoom To Fit / Shift+F4 = Fit Page
      if (!isCtrlOrCmd && !e.altKey && (e.key === 'F4' || e.code === 'F4')) {
        e.preventDefault();
        if (e.shiftKey) {
          handleZoomMode('to_page');
        } else {
          handleZoomMode('to_fit');
        }
        return;
      }

      // Ctrl++ / Ctrl+= = Zoom In, Ctrl+- = Zoom Out
      if (
        isCtrlOrCmd &&
        !e.altKey &&
        (e.key === '+' || e.key === '=' || e.code === 'Equal' || e.code === 'NumpadAdd')
      ) {
        e.preventDefault();
        setZoomLevel((z) => Math.min(4096, Number((z * 1.25).toFixed(4))));
        return;
      }
      if (
        isCtrlOrCmd &&
        !e.altKey &&
        (e.key === '-' || e.key === '_' || e.code === 'Minus' || e.code === 'NumpadSubtract')
      ) {
        e.preventDefault();
        setZoomLevel((z) => Math.max(0.01, Number((z * 0.8).toFixed(4))));
        return;
      }

      // Alt+Shift+R = Toggle Rulers
      if (e.altKey && e.shiftKey && !isCtrlOrCmd && (e.key === 'r' || e.key === 'R')) {
        e.preventDefault();
        setShowRulers((r) => !r);
        return;
      }

      // Alt+Shift+A = Toggle Alignment Guides
      if (e.altKey && e.shiftKey && !isCtrlOrCmd && (e.key === 'a' || e.key === 'A')) {
        e.preventDefault();
        setShowAlignmentGuides((a) => !a);
        return;
      }

      // Alt+Shift+D = Toggle Dynamic Guides
      if (e.altKey && e.shiftKey && !isCtrlOrCmd && (e.key === 'd' || e.key === 'D')) {
        e.preventDefault();
        setShowDynamicGuides((d) => !d);
        return;
      }

      // Alt+Q = Toggle Snap Off / On
      if (e.altKey && !e.shiftKey && !isCtrlOrCmd && (e.key === 'q' || e.key === 'Q')) {
        e.preventDefault();
        setSnapConfig((prev) => ({ ...prev, enabled: !prev.enabled }));
        return;
      }

      // F10 = Shape Tool / Curve Node Editing (NuraDraw standard shortcut)
      if (!isCtrlOrCmd && !e.altKey && !e.shiftKey && (e.key === 'F10' || e.code === 'F10')) {
        e.preventDefault();
        setActiveTool((prev) => (prev === 'shape' ? 'pick' : 'shape'));
        return;
      }

      // F11 = Fill Color / Fountain Fill Dialog (NuraDraw standard shortcut)
      if (!isCtrlOrCmd && !e.altKey && !e.shiftKey && (e.key === 'F11' || e.code === 'F11')) {
        e.preventDefault();
        e.stopPropagation();
        setShowFountainFillModal((prev) => !prev);
        return;
      }

      // F12 = Outline Color (when object selected) OR Save As (when no object selected)
      if (!isCtrlOrCmd && !e.altKey && !e.shiftKey && (e.key === 'F12' || e.code === 'F12')) {
        e.preventDefault();
        e.stopPropagation();
        if (canvas?.getActiveObject()) {
          setShowOutlineColorModal((prev) => !prev);
        } else {
          handleSaveAsRef.current();
        }
        return;
      }

      // Arrow keys = Nudge selected curve points (Shape Tool) or selected object(s) by configured Nudge Distance
      if (
        !e.altKey &&
        (e.key === 'ArrowUp' || e.key === 'ArrowDown' || e.key === 'ArrowLeft' || e.key === 'ArrowRight')
      ) {
        if (!canvas) return;
        const activeObj = canvas.getActiveObject();
        if (activeObj && (activeObj as any).isEditing) return;

        const baseNudge = pageConfig.nudgeDistance ?? (96 / 25.4) * 0.1;
        const multiplier = e.shiftKey ? 2 : isCtrlOrCmd ? 0.5 : 1;
        const step = baseNudge * multiplier;

        let dx = 0;
        let dy = 0;
        if (e.key === 'ArrowLeft') dx = -step;
        else if (e.key === 'ArrowRight') dx = step;
        else if (e.key === 'ArrowUp') dy = -step;
        else if (e.key === 'ArrowDown') dy = step;

        if (activeTool === 'shape' && curveNudgeHandlerRef.current) {
          const handledCurve = curveNudgeHandlerRef.current(dx, dy);
          if (handledCurve) {
            e.preventDefault();
            e.stopPropagation();
            return;
          }
        }

        if (!activeObj || (activeObj as any).isLocked) return;

        e.preventDefault();
        e.stopPropagation();

        const nextLeft = (activeObj.left ?? 0) + dx;
        const nextTop = (activeObj.top ?? 0) + dy;
        activeObj.set({ left: nextLeft, top: nextTop });
        activeObj.setCoords();
        syncSmartDuplicatePosition(activeObj);
        recordRepeatable(
          {
            type: 'transform',
            payload: { dx, dy, scaleRatioX: 1, scaleRatioY: 1, dAngle: 0 },
          },
          'Repeat Move'
        );
        syncSelectedObjectProperties(activeObj);
        (canvas as any).fire('object:modified', { target: activeObj });
        canvas.requestRenderAll();
        return;
      }
    };

    window.addEventListener('keydown', handleGlobalKeyDown, { capture: true });
    return () => window.removeEventListener('keydown', handleGlobalKeyDown, { capture: true });
  }, [
    canvas,
    activeTool,
    documentName,
    docTabs,
    curveEditState.selectedNodeCount,
    fullScreenPreviewUrl,
    showSettingsModal,
    showUserGuideModal,
    showFountainFillModal,
    showOutlineColorModal,
    powerClipPicking,
    fitTextPicking,
    handleCopy,
    handleCut,
    handlePaste,
    handlePasteInView,
    handleDuplicate,
    handleRepeat,
    handleSelectAll,
    handleGroup,
    handleUngroup,
    handleUngroupAll,
    handleEnterGroupEdit,
    handleExitGroupEdit,
    handleToggleTextStyle,
    handleStepFontSize,
    handleSwitchFillOutline,
    handleAlign,
    handleDistribute,
    handleZoomMode,
    handleExitFocusMode,
    handleDelete,
    handleUndo,
    handleRedo,
    pageConfig,
    handleConvertToCurves,
    handleBreakApart,
    handleShapeOperation,
    handleCreateSymmetry,
    handleFinishSymmetry,
    handleOpenProperties,
    handleFullScreenPreview,
    handleZoomToFitObjects,
    syncSmartDuplicatePosition,
    syncSelectedObjectProperties,
    recordRepeatable,
    pushHistory,
    showToast,
  ]);

  // Native OS ClipboardEvent handlers (`paste`, `copy`, `cut`) for seamless cross-app Exchange
  useEffect(() => {
    const isEditableDomTarget = (target: EventTarget | null): boolean => {
      const el = (target as HTMLElement | null) || (document.activeElement as HTMLElement | null);
      if (!el) return false;
      if (el.isContentEditable) return true;
      if (el.tagName === 'TEXTAREA' || el.tagName === 'SELECT') return true;
      if (el.tagName === 'INPUT') {
        const inputType = ((el as HTMLInputElement).type || 'text').toLowerCase();
        return !['checkbox', 'radio', 'button', 'submit', 'reset', 'color', 'file'].includes(inputType);
      }
      return false;
    };

    const handleNativePaste = async (e: ClipboardEvent) => {
      if (showWelcomeScreen || show3DModelingTab) return;
      if (!canvas || !e.clipboardData) return;
      if (isEditableDomTarget(e.target)) return;
      const activeObj = canvas.getActiveObject() as any;
      if (activeObj && activeObj.isEditing) return;

      lastNativePasteTimeRef.current = Date.now();
      e.preventDefault();

      try {
        const parsed = await readExternalClipboardFromDataTransfer(
          e.clipboardData,
          lastCopiedClipIdRef.current
        );
        if (parsed) {
          const ok = await applyParsedClipboardContent(parsed, false);
          if (ok) return;
        }
        if (clipboardRef.current) {
          await pasteInternalClipboard(false);
          return;
        }
        showToast('Clipboard has no supported drawing, image, or text');
      } catch (err) {
        console.error('Native paste error', err);
        if (clipboardRef.current) {
          await pasteInternalClipboard(false);
        }
      }
    };

    const handleNativeCopy = (e: ClipboardEvent) => {
      if (showWelcomeScreen || show3DModelingTab) return;
      if (!canvas) return;
      if (isEditableDomTarget(e.target)) return;
      const activeObj = canvas.getActiveObject() as any;
      if (!activeObj || activeObj.isEditing) return;
      if (Date.now() - lastNativeCopyTimeRef.current < 300) return;
      e.preventDefault();
      void handleCopy();
    };

    const handleNativeCut = (e: ClipboardEvent) => {
      if (showWelcomeScreen || show3DModelingTab) return;
      if (!canvas) return;
      if (isEditableDomTarget(e.target)) return;
      const activeObj = canvas.getActiveObject() as any;
      if (!activeObj || activeObj.isEditing) return;
      if (Date.now() - lastNativeCopyTimeRef.current < 300) return;
      e.preventDefault();
      void handleCut();
    };

    window.addEventListener('paste', handleNativePaste);
    window.addEventListener('copy', handleNativeCopy);
    window.addEventListener('cut', handleNativeCut);
    return () => {
      window.removeEventListener('paste', handleNativePaste);
      window.removeEventListener('copy', handleNativeCopy);
      window.removeEventListener('cut', handleNativeCut);
    };
  }, [
    canvas,
    showWelcomeScreen,
    show3DModelingTab,
    applyParsedClipboardContent,
    pasteInternalClipboard,
    handleCopy,
    handleCut,
    showToast,
  ]);

  const handleChangeObjectOrigin = useCallback(
    (origin: number) => {
      const next = Number.isFinite(origin) ? Math.max(0, Math.min(8, Math.round(origin))) : 4;
      objectOriginRef.current = next;
      setObjectOrigin(next);
      const activeObj = canvasRef.current?.getActiveObject() || selectedObject;
      if (activeObj) {
        const pt = getObjectAnchorCoords(activeObj, next);
        const isMulti = activeObj.type === 'activeselection';
        setProperties((prev) => ({
          ...prev,
          x: isMulti ? Math.round(pt.x) : pt.x,
          y: isMulti ? Math.round(pt.y) : pt.y,
        }));
      }
    },
    [selectedObject]
  );

  // Sync property UI state from canvas selection/modification without mutating Fabric objects or pushing history
  const handleSyncPropertiesFromCanvas = useCallback(
    (newProps: Partial<PropertyState>) => {
      setProperties((prev) => {
        let changed = false;
        for (const key of Object.keys(newProps) as (keyof PropertyState)[]) {
          if (prev[key] !== newProps[key]) {
            changed = true;
            break;
          }
        }
        return changed ? { ...prev, ...newProps } : prev;
      });
      if (newProps.fill !== undefined) {
        setCurrentFill((prev) => (prev === newProps.fill ? prev : newProps.fill!));
      }
      if (newProps.stroke !== undefined) {
        setCurrentStroke((prev) => (prev === newProps.stroke ? prev : newProps.stroke!));
      }
    },
    []
  );

  // Update object properties in Fabric
  const handleUpdateProperties = useCallback(
    (newProps: Partial<PropertyState>) => {
      setProperties((prev) => ({ ...prev, ...newProps }));

      if (newProps.fill !== undefined) {
        setCurrentFill(newProps.fill);
        recordDocumentColor(newProps.fill);
      }
      if (newProps.stroke !== undefined) {
        setCurrentStroke(newProps.stroke);
        recordDocumentColor(newProps.stroke);
      }

      if (!selectedObject || !canvas) return;

      const curOrigin = objectOriginRef.current;

      // Handle multi-selection batch property updates
      if (selectedObject.type === 'activeselection') {
        const sel = selectedObject as fabric.ActiveSelection;
        if (newProps.x !== undefined || newProps.y !== undefined) {
          setObjectAnchorPosition(sel, curOrigin, newProps.x, newProps.y);
        }
        if (newProps.width !== undefined || newProps.height !== undefined) {
          resizeObjectWithOrigin(sel, curOrigin, newProps.width, newProps.height);
        }
        if (newProps.angle !== undefined) {
          rotateObjectWithOrigin(sel, curOrigin, newProps.angle);
        }
        if (
          newProps.x !== undefined ||
          newProps.y !== undefined ||
          newProps.width !== undefined ||
          newProps.height !== undefined ||
          newProps.angle !== undefined
        ) {
          const anchorAfter = getObjectAnchorCoords(sel, curOrigin);
          setProperties((prev) => ({
            ...prev,
            x: Math.round(anchorAfter.x),
            y: Math.round(anchorAfter.y),
          }));
        }
        if (newProps.fill !== undefined) {
          sel.forEachObject((obj) => obj.set('fill', newProps.fill));
          setCurrentFill(newProps.fill);
        }
        if (newProps.stroke !== undefined) {
          sel.forEachObject((obj) => obj.set('stroke', newProps.stroke));
          setCurrentStroke(newProps.stroke);
        }
        if (newProps.strokeWidth !== undefined) {
          sel.forEachObject((obj) => {
            if ((obj as any).isConnector && obj.type === 'group') {
              obj.set('strokeWidth', newProps.strokeWidth);
              const firstLine = (obj as fabric.Group).getObjects().find((c) => c.type === 'line');
              if (firstLine) firstLine.set({ strokeWidth: newProps.strokeWidth, strokeUniform: true });
            } else {
              obj.set({ strokeWidth: newProps.strokeWidth, strokeUniform: true });
            }
          });
        }
        if (newProps.opacity !== undefined) sel.forEachObject((obj) => obj.set('opacity', newProps.opacity));
        sel.setCoords();

        const geomChanged =
          newProps.x !== undefined ||
          newProps.y !== undefined ||
          newProps.width !== undefined ||
          newProps.height !== undefined ||
          newProps.angle !== undefined;
        const pSt = parametricStateRef.current;
        if (geomChanged && (pSt.dimConstraints.length > 0 || pSt.geomConstraints.length > 0)) {
          const movedIds = sel
            .getObjects()
            .map((o) => (o as any).id as string | undefined)
            .filter((id): id is string => Boolean(id));
          isSolvingParametricRef.current = true;
          try {
            const solved = solveParametricSystem(canvas, pSt, pageConfig.units, {
              movedObjectIds: movedIds,
              iterations: 10,
            });
            if (solved.nextState !== pSt) {
              parametricStateRef.current = solved.nextState;
              setParametricState(solved.nextState);
            }
            const activeAfter = canvas.getActiveObject() || null;
            setSelectedObject(activeAfter);
            syncSelectedObjectProperties(activeAfter);
            (canvas as any).fire('parametric:updated');
          } finally {
            isSolvingParametricRef.current = false;
          }
        }

        canvas.renderAll();
        if (geomChanged) syncSmartDuplicatePosition(sel);
        if (symmetryEditingConfigRef.current) void syncSymmetryMirrors();
        scheduleDebouncedHistory('Edit Properties');
        socketService.sendCanvasUpdate(canvas.toJSON(), 'modify');
        return;
      }

      let activeTargetObj = selectedObject;
      if (isTextOnPathObject(selectedObject)) {
        const patch: Record<string, any> = {};
        if (newProps.fill !== undefined) patch.fill = newProps.fill;
        if (newProps.stroke !== undefined) patch.stroke = newProps.stroke;
        if (newProps.strokeWidth !== undefined) patch.strokeWidth = newProps.strokeWidth;
        if (newProps.fontFamily !== undefined) patch.fontFamily = newProps.fontFamily;
        if (newProps.fontSize !== undefined) patch.fontSize = newProps.fontSize;
        if (newProps.fontWeight !== undefined) patch.fontWeight = newProps.fontWeight;
        if (newProps.fontStyle !== undefined) patch.fontStyle = newProps.fontStyle;
        if (newProps.charSpacing !== undefined) patch.charSpacing = newProps.charSpacing;
        if (Object.keys(patch).length > 0) {
          const rebuilt = reflowTextOnPathGroup(canvas, selectedObject as fabric.Group, patch);
          if (rebuilt) {
            activeTargetObj = rebuilt;
            setSelectedObject(rebuilt);
            const hasGeomUpdates =
              newProps.x !== undefined ||
              newProps.y !== undefined ||
              newProps.width !== undefined ||
              newProps.height !== undefined ||
              newProps.angle !== undefined;
            if (!hasGeomUpdates) {
              scheduleDebouncedHistory('Edit Text on Path');
              socketService.sendCanvasUpdate(canvas.toJSON(), 'modify');
              return;
            }
          }
        }
      }

      if ((selectedObject as any).isDimension && selectedObject.type === 'group') {
        const dimPatch: Partial<DimensionData> = {};
        if (newProps.fill !== undefined) dimPatch.textColor = newProps.fill;
        if (newProps.stroke !== undefined) dimPatch.strokeColor = newProps.stroke;
        if (newProps.fontFamily !== undefined) dimPatch.fontFamily = newProps.fontFamily;
        if (newProps.fontSize !== undefined) dimPatch.fontSize = newProps.fontSize;
        if (newProps.fontWeight !== undefined) dimPatch.fontWeight = newProps.fontWeight;
        if (newProps.fontStyle !== undefined) dimPatch.fontStyle = newProps.fontStyle;
        if (newProps.underline !== undefined) dimPatch.underline = newProps.underline;
        if (newProps.textBackgroundColor !== undefined) {
          dimPatch.textBackgroundColor = newProps.textBackgroundColor;
        }
        if (Object.keys(dimPatch).length > 0) {
          const rebuilt = updateDimensionGroup(
            canvas,
            selectedObject as fabric.Group,
            dimPatch,
            pageConfig.units
          );
          if (rebuilt) {
            setSelectedObject(rebuilt);
            scheduleDebouncedHistory('Edit Dimension');
            socketService.sendCanvasUpdate(canvas.toObject(SERIALIZE_PROPERTIES as any), 'modify');
            return;
          }
        }
      }

      if (newProps.x !== undefined || newProps.y !== undefined) {
        setObjectAnchorPosition(activeTargetObj, curOrigin, newProps.x, newProps.y);
      }
      if (newProps.width !== undefined || newProps.height !== undefined) {
        resizeObjectWithOrigin(activeTargetObj, curOrigin, newProps.width, newProps.height);
      }
      if (newProps.angle !== undefined) {
        rotateObjectWithOrigin(activeTargetObj, curOrigin, newProps.angle);
      }
      if (
        newProps.width !== undefined ||
        newProps.height !== undefined ||
        newProps.angle !== undefined
      ) {
        const anchorAfter = getObjectAnchorCoords(activeTargetObj, curOrigin);
        setProperties((prev) => ({
          ...prev,
          x: anchorAfter.x,
          y: anchorAfter.y,
        }));
      }
      if (newProps.fill !== undefined) {
        activeTargetObj.set('fill', newProps.fill);
        setCurrentFill(newProps.fill);
      }
      if (newProps.stroke !== undefined) {
        activeTargetObj.set('stroke', newProps.stroke);
        setCurrentStroke(newProps.stroke);
      }
      if (newProps.strokeWidth !== undefined) {
        if ((activeTargetObj as any).isConnector && activeTargetObj.type === 'group') {
          activeTargetObj.set('strokeWidth', newProps.strokeWidth);
          const firstLine = (activeTargetObj as fabric.Group).getObjects().find((c) => c.type === 'line');
          if (firstLine) firstLine.set({ strokeWidth: newProps.strokeWidth, strokeUniform: true });
        } else {
          activeTargetObj.set({ strokeWidth: newProps.strokeWidth, strokeUniform: true });
          const isText =
            activeTargetObj.type === 'i-text' ||
            activeTargetObj.type === 'text' ||
            activeTargetObj.type === 'textbox';
          if (isText && newProps.strokeWidth > 0 && !activeTargetObj.stroke) {
            activeTargetObj.set('stroke', properties.stroke || '#000000');
          }
        }
      }
      if (newProps.strokeDashArray !== undefined) activeTargetObj.set('strokeDashArray', newProps.strokeDashArray);
      if (newProps.opacity !== undefined) activeTargetObj.set('opacity', newProps.opacity);

      if (newProps.rx !== undefined) (activeTargetObj as any).set({ rx: newProps.rx, ry: newProps.ry });
      if (newProps.fontFamily !== undefined) (activeTargetObj as any).set('fontFamily', newProps.fontFamily);
      if (newProps.fontSize !== undefined) (activeTargetObj as any).set('fontSize', newProps.fontSize);
      if (newProps.fontWeight !== undefined) (activeTargetObj as any).set('fontWeight', newProps.fontWeight);
      if (newProps.fontStyle !== undefined) (activeTargetObj as any).set('fontStyle', newProps.fontStyle);
      if (newProps.underline !== undefined) (activeTargetObj as any).set('underline', newProps.underline);
      if (newProps.linethrough !== undefined) (activeTargetObj as any).set('linethrough', newProps.linethrough);
      if (newProps.textAlign !== undefined) (activeTargetObj as any).set('textAlign', newProps.textAlign);
      if (newProps.charSpacing !== undefined) (activeTargetObj as any).set('charSpacing', newProps.charSpacing);
      if (newProps.lineHeight !== undefined) (activeTargetObj as any).set('lineHeight', newProps.lineHeight);
      if (newProps.textBackgroundColor !== undefined) (activeTargetObj as any).set('textBackgroundColor', newProps.textBackgroundColor);

      activeTargetObj.setCoords();

      const geomChanged =
        newProps.x !== undefined ||
        newProps.y !== undefined ||
        newProps.width !== undefined ||
        newProps.height !== undefined ||
        newProps.angle !== undefined;
      const pSt = parametricStateRef.current;
      if (geomChanged && (pSt.dimConstraints.length > 0 || pSt.geomConstraints.length > 0)) {
        isSolvingParametricRef.current = true;
        try {
          const solved = solveParametricSystem(canvas, pSt, pageConfig.units, {
            movedObjectId: (activeTargetObj as any).id,
            iterations: 10,
          });
          if (solved.nextState !== pSt) {
            parametricStateRef.current = solved.nextState;
            setParametricState(solved.nextState);
          }
          const activeAfter = canvas.getActiveObject() || null;
          setSelectedObject(activeAfter);
          syncSelectedObjectProperties(activeAfter);
          (canvas as any).fire('parametric:updated');
        } finally {
          isSolvingParametricRef.current = false;
        }
      }

      canvas.renderAll();
      if (geomChanged) syncSmartDuplicatePosition(activeTargetObj);
      if (symmetryEditingConfigRef.current) void syncSymmetryMirrors();
      scheduleDebouncedHistory('Edit Properties');
      socketService.sendCanvasUpdate(canvas.toJSON(), 'modify');
    },
    [selectedObject, canvas, pageConfig.units, recordDocumentColor, syncSymmetryMirrors, scheduleDebouncedHistory, syncSelectedObjectProperties, syncSmartDuplicatePosition]
  );

  const handleUpdateShadow = useCallback(
    (
      patch: {
        offsetX?: number;
        offsetY?: number;
        distance?: number;
        angle?: number;
        blur?: number;
        transparency?: number;
        colorHex?: string;
        remove?: boolean;
      },
      commit: boolean = true
    ) => {
      if (patch.remove) {
        if (selectedObject && canvas) {
          applyShadowToTarget(selectedObject, null);
          canvas.requestRenderAll();
          if (symmetryEditingConfigRef.current) void syncSymmetryMirrors();
          if (commit) {
            pushHistory('Remove Drop Shadow');
            socketService.sendCanvasUpdate(canvas.toObject(SERIALIZE_PROPERTIES as any), 'modify');
          }
        }
        return;
      }

      const activeShadow = extractTargetShadowForUi(selectedObject);
      const base = getShadowMetrics(activeShadow, {
        color: properties.shadowColor,
        blur: properties.shadowBlur,
        offsetX: properties.shadowOffsetX,
        offsetY: properties.shadowOffsetY,
      });

      const nextBlur = patch.blur !== undefined ? Math.max(0, patch.blur) : base.blur;
      const nextTransparency =
        patch.transparency !== undefined
          ? Math.max(0, Math.min(100, Math.round(patch.transparency)))
          : base.transparency;
      const nextColorHex = patch.colorHex !== undefined ? patch.colorHex : base.colorHex;

      let nextOffsetX = base.offsetX;
      let nextOffsetY = base.offsetY;
      if (patch.offsetX !== undefined || patch.offsetY !== undefined) {
        nextOffsetX = patch.offsetX ?? base.offsetX;
        nextOffsetY = patch.offsetY ?? base.offsetY;
      } else if (patch.distance !== undefined || patch.angle !== undefined) {
        const polar = polarToOffset(
          patch.distance !== undefined ? Math.max(0, patch.distance) : base.distance,
          patch.angle !== undefined ? patch.angle : base.angle
        );
        nextOffsetX = polar.offsetX;
        nextOffsetY = polar.offsetY;
      }

      const nextRgba = formatShadowRgba(nextColorHex, Math.max(0, Math.min(1, 1 - nextTransparency / 100)));
      setProperties((prev) => ({
        ...prev,
        shadowColor: nextRgba,
        shadowBlur: nextBlur,
        shadowOffsetX: nextOffsetX,
        shadowOffsetY: nextOffsetY,
      }));

      if (selectedObject && canvas && !(selectedObject as any).isGuideline && !(selectedObject as any).isDimension) {
        applyShadowToTarget(selectedObject, {
          offsetX: nextOffsetX,
          offsetY: nextOffsetY,
          blur: nextBlur,
          transparency: nextTransparency,
          colorHex: nextColorHex,
        });
        canvas.requestRenderAll();
        if (symmetryEditingConfigRef.current) void syncSymmetryMirrors();
        if (commit) {
          pushHistory('Drop Shadow');
          socketService.sendCanvasUpdate(canvas.toObject(SERIALIZE_PROPERTIES as any), 'modify');
        }
      }
    },
    [selectedObject, canvas, properties, pushHistory, syncSymmetryMirrors]
  );

  const handleUpdateContour = useCallback(
    async (
      patch: {
        direction?: ContourDirection;
        steps?: number;
        offsetPx?: number;
        outlineColor?: string;
        fillColor?: string;
        remove?: boolean;
      },
      commit: boolean = true
    ) => {
      if (!canvas || !selectedObject) return;
      const target = resolveContourParent(canvas, selectedObject) || selectedObject;
      if ((target as any).isGuideline || (target as any).isDimension) return;

      if (patch.remove) {
        const removed = removeContourFromTarget(canvas, target);
        canvas.setActiveObject(target);
        setSelectedObject(target);
        canvas.requestRenderAll();
        setProperties((prev) => ({
          ...prev,
          contourDirection: DEFAULT_CONTOUR_PARAMS.direction,
          contourSteps: DEFAULT_CONTOUR_PARAMS.steps,
          contourOffset: DEFAULT_CONTOUR_PARAMS.offsetPx,
          contourOutlineColor: DEFAULT_CONTOUR_PARAMS.outlineColor,
          contourFillColor: DEFAULT_CONTOUR_PARAMS.fillColor,
        }));
        if (removed > 0 && commit) {
          pushHistory('Remove Contour');
          socketService.sendCanvasUpdate(canvas.toObject(SERIALIZE_PROPERTIES as any), 'modify');
        }
        return;
      }

      const cur = extractTargetContourForUi(canvas, target).params;
      const nextParams = {
        direction: patch.direction ?? (properties.contourDirection || cur.direction),
        steps:
          patch.steps !== undefined
            ? Math.max(1, Math.min(50, Math.round(patch.steps)))
            : (properties.contourSteps ?? cur.steps),
        offsetPx:
          patch.offsetPx !== undefined
            ? Math.max(1, Math.min(250, Math.round(patch.offsetPx * 10) / 10))
            : (properties.contourOffset ?? cur.offsetPx),
        outlineColor: patch.outlineColor ?? (properties.contourOutlineColor || cur.outlineColor),
        fillColor: patch.fillColor ?? (properties.contourFillColor || cur.fillColor),
      };

      setProperties((prev) => ({
        ...prev,
        contourDirection: nextParams.direction,
        contourSteps: nextParams.steps,
        contourOffset: nextParams.offsetPx,
        contourOutlineColor: nextParams.outlineColor,
        contourFillColor: nextParams.fillColor,
      }));

      await applyContourParamsToTarget(canvas, target, nextParams, {
        lockForContourTool: activeTool === 'contour',
      });
      if (symmetryEditingConfigRef.current) void syncSymmetryMirrors();
      if (commit) {
        pushHistory('Contour');
        socketService.sendCanvasUpdate(canvas.toObject(SERIALIZE_PROPERTIES as any), 'modify');
      }
    },
    [selectedObject, canvas, activeTool, properties, pushHistory, syncSymmetryMirrors]
  );

  const handleUpdateBlend = useCallback(
    async (
      patch: {
        steps?: number;
        colorMode?: BlendColorMode;
        accelObject?: number;
        accelColor?: number;
        remove?: boolean;
      },
      commit: boolean = true
    ) => {
      if (!canvas || !selectedObject) return;

      if (patch.remove) {
        const res = removeBlendByObject(canvas, selectedObject);
        const focusObj = res.source || res.target || selectedObject;
        if (focusObj && focusObj.type !== 'activeselection') {
          canvas.setActiveObject(focusObj);
          setSelectedObject(focusObj);
        }
        canvas.requestRenderAll();
        setProperties((prev) => ({
          ...prev,
          blendSteps: DEFAULT_BLEND_PARAMS.steps,
          blendColorMode: DEFAULT_BLEND_PARAMS.colorMode,
          blendAccelObject: DEFAULT_BLEND_PARAMS.accelObject,
          blendAccelColor: DEFAULT_BLEND_PARAMS.accelColor,
        }));
        if (res.removed > 0 && commit) {
          pushHistory('Clear Blend');
          socketService.sendCanvasUpdate(canvas.toObject(SERIALIZE_PROPERTIES as any), 'modify');
        }
        return;
      }

      const nextSteps =
        patch.steps !== undefined
          ? Math.max(1, Math.min(50, Math.round(patch.steps)))
          : (properties.blendSteps ?? DEFAULT_BLEND_PARAMS.steps);
      const nextColorMode: BlendColorMode =
        patch.colorMode ?? properties.blendColorMode ?? DEFAULT_BLEND_PARAMS.colorMode;
      const nextAccelObj =
        patch.accelObject !== undefined
          ? Math.max(-100, Math.min(100, Math.round(patch.accelObject)))
          : (properties.blendAccelObject ?? DEFAULT_BLEND_PARAMS.accelObject);
      const nextAccelCol =
        patch.accelColor !== undefined
          ? Math.max(-100, Math.min(100, Math.round(patch.accelColor)))
          : (properties.blendAccelColor ?? DEFAULT_BLEND_PARAMS.accelColor);

      const resolved = resolveBlendGroup(canvas, selectedObject);
      let sourceObj: fabric.FabricObject | null = resolved?.source || null;
      let targetObj: fabric.FabricObject | null = resolved?.target || null;

      if ((!sourceObj || !targetObj) && selectedObject.type === 'activeselection') {
        const items = (selectedObject as fabric.ActiveSelection).getObjects();
        if (items.length >= 2) {
          sourceObj = items[0];
          targetObj = items[items.length - 1];
          canvas.discardActiveObject();
        }
      }

      setProperties((prev) => ({
        ...prev,
        blendSteps: nextSteps,
        blendColorMode: nextColorMode,
        blendAccelObject: nextAccelObj,
        blendAccelColor: nextAccelCol,
      }));

      if (sourceObj && targetObj && sourceObj !== targetObj) {
        const res = await applyBlendBetweenObjects(
          canvas,
          sourceObj,
          targetObj,
          {
            steps: nextSteps,
            colorMode: nextColorMode,
            accelObject: nextAccelObj,
            accelColor: nextAccelCol,
          },
          { lockForBlendTool: activeTool === 'blend', blendId: resolved?.blendId }
        );
        if (res) {
          canvas.setActiveObject(res.source);
          setSelectedObject(res.source);
          if (symmetryEditingConfigRef.current) void syncSymmetryMirrors();
          if (commit) {
            pushHistory('Blend');
            socketService.sendCanvasUpdate(canvas.toObject(SERIALIZE_PROPERTIES as any), 'modify');
          }
        }
      }
    },
    [selectedObject, canvas, activeTool, properties, pushHistory, syncSymmetryMirrors]
  );

  const handleUpdateExtrude = useCallback(
    async (
      patch: {
        extrudeType?: ExtrudeType;
        offsetX?: number;
        offsetY?: number;
        depth?: number;
        colorMode?: ExtrudeColorMode;
        solidColor?: string;
        shadeColor?: string;
        lightIntensity?: number;
        showOutline?: boolean;
        remove?: boolean;
      },
      commit: boolean = true
    ) => {
      if (!canvas || !selectedObject) return;
      const target = resolveExtrudeParent(canvas, selectedObject) || selectedObject;
      if ((target as any).isGuideline || (target as any).isDimension) return;

      if (patch.remove) {
        const res = removeExtrudeFromTarget(canvas, target);
        canvas.setActiveObject(res.parent);
        setSelectedObject(res.parent);
        canvas.requestRenderAll();
        setProperties((prev) => ({
          ...prev,
          extrudeType: DEFAULT_EXTRUDE_PARAMS.extrudeType,
          extrudeOffsetX: DEFAULT_EXTRUDE_PARAMS.offsetX,
          extrudeOffsetY: DEFAULT_EXTRUDE_PARAMS.offsetY,
          extrudeDepth: DEFAULT_EXTRUDE_PARAMS.depth,
          extrudeColorMode: DEFAULT_EXTRUDE_PARAMS.colorMode,
          extrudeColor: DEFAULT_EXTRUDE_PARAMS.solidColor,
          extrudeShadeColor: DEFAULT_EXTRUDE_PARAMS.shadeColor,
          extrudeLight: DEFAULT_EXTRUDE_PARAMS.lightIntensity,
          extrudeOutline: DEFAULT_EXTRUDE_PARAMS.showOutline,
        }));
        if (res.removed > 0 && commit) {
          pushHistory('Clear Extrude');
          socketService.sendCanvasUpdate(canvas.toObject(SERIALIZE_PROPERTIES as any), 'modify');
        }
        return;
      }

      const cur = extractTargetExtrudeForUi(canvas, target);
      const base = cur.hasExtrude ? cur.params : DEFAULT_EXTRUDE_PARAMS;
      const nextParams = {
        extrudeType: patch.extrudeType ?? properties.extrudeType ?? base.extrudeType,
        offsetX: patch.offsetX ?? properties.extrudeOffsetX ?? base.offsetX,
        offsetY: patch.offsetY ?? properties.extrudeOffsetY ?? base.offsetY,
        depth:
          patch.depth !== undefined
            ? Math.max(1, Math.min(95, Math.round(patch.depth)))
            : (properties.extrudeDepth ?? base.depth),
        colorMode: patch.colorMode ?? properties.extrudeColorMode ?? base.colorMode,
        solidColor: patch.solidColor ?? properties.extrudeColor ?? base.solidColor,
        shadeColor: patch.shadeColor ?? properties.extrudeShadeColor ?? base.shadeColor,
        lightIntensity:
          patch.lightIntensity !== undefined
            ? Math.max(0, Math.min(100, Math.round(patch.lightIntensity)))
            : (properties.extrudeLight ?? base.lightIntensity),
        showOutline: patch.showOutline ?? properties.extrudeOutline ?? base.showOutline,
      };

      setProperties((prev) => ({
        ...prev,
        extrudeType: nextParams.extrudeType,
        extrudeOffsetX: nextParams.offsetX,
        extrudeOffsetY: nextParams.offsetY,
        extrudeDepth: nextParams.depth,
        extrudeColorMode: nextParams.colorMode,
        extrudeColor: nextParams.solidColor,
        extrudeShadeColor: nextParams.shadeColor,
        extrudeLight: nextParams.lightIntensity,
        extrudeOutline: nextParams.showOutline,
      }));

      await applyExtrudeParamsToTarget(canvas, target, nextParams, {
        lockForExtrudeTool: activeTool === 'extrude',
      });
      if (symmetryEditingConfigRef.current) void syncSymmetryMirrors();
      if (commit) {
        pushHistory('Extrude 3D');
        socketService.sendCanvasUpdate(canvas.toObject(SERIALIZE_PROPERTIES as any), 'modify');
      }
    },
    [selectedObject, canvas, activeTool, properties, pushHistory, syncSymmetryMirrors]
  );

  const handleUpdateEnvelope = useCallback(
    (patch: EnvelopeActionPatch, commit: boolean = true) => {
      if (patch.copy) {
        const cfg = (selectedObject as any)?.envelopeConfig;
        if (!cfg?.cage) {
          showToast('Select an enveloped object to copy');
          return;
        }
        const cage = cfg.cage;
        const xs = [cage.tl.x, cage.tr.x, cage.br.x, cage.bl.x, cage.tm.x, cage.bm.x, cage.lm.x, cage.rm.x];
        const ys = [cage.tl.y, cage.tr.y, cage.br.y, cage.bl.y, cage.tm.y, cage.bm.y, cage.lm.y, cage.rm.y];
        const minX = Math.min(...xs);
        const minY = Math.min(...ys);
        const w = Math.max(1, Math.max(...xs) - minX);
        const h = Math.max(1, Math.max(...ys) - minY);
        const norm = (p: { x: number; y: number }): [number, number] => [(p.x - minX) / w, (p.y - minY) / h];
        copiedEnvelopeRef.current = {
          mode: cfg.mode || DEFAULT_ENVELOPE_MODE,
          normCage: {
            tl: norm(cage.tl), tm: norm(cage.tm), tr: norm(cage.tr), rm: norm(cage.rm),
            br: norm(cage.br), bm: norm(cage.bm), bl: norm(cage.bl), lm: norm(cage.lm),
          },
        };
        setHasCopiedEnvelope(true);
        showToast('Copied envelope properties');
        return;
      }

      if (patch.convertToCurves) {
        if (selectedObject) handleConvertToCurves();
        return;
      }

      if (patch.selectionMode) {
        showToast(`Envelope selection: ${patch.selectionMode === 'freehand' ? 'Freehand' : 'Rectangular'}`);
        return;
      }

      if (patch.mappingMode) {
        showToast(`Envelope mapping: ${patch.mappingMode.charAt(0).toUpperCase() + patch.mappingMode.slice(1)}`);
        return;
      }

      if (patch.infoAction && !patch.mode && !patch.mirrorOpposite) {
        const msgMap: Record<string, string> = {
          add_node: 'Drag any of the 8 cage handles to shape the envelope',
          delete_node: 'Use Clear Envelope or Reset to remove deformations',
          create_from: 'Select a preset from Presets... or Copy/Paste from another object',
        };
        if (msgMap[patch.infoAction]) showToast(msgMap[patch.infoAction]);
        return;
      }

      if (
        patch.mirrorOpposite !== undefined &&
        !patch.presetId &&
        !patch.customPreset &&
        !patch.mode &&
        !patch.reset &&
        !patch.remove &&
        !patch.addNew &&
        !patch.paste &&
        patch.keepLines === undefined
      ) {
        setProperties((prev) => ({ ...prev, envelopeMirror: patch.mirrorOpposite }));
        return;
      }

      if (patch.mode !== undefined) {
        setProperties((prev) => ({ ...prev, envelopeMode: patch.mode }));
      }
      if (patch.mirrorOpposite !== undefined) {
        setProperties((prev) => ({ ...prev, envelopeMirror: patch.mirrorOpposite }));
      }

      if (!canvas || !selectedObject) return;
      const target = selectedObject;
      if ((target as any).isGuideline || (target as any).isDimension || target.type === 'activeselection') return;

      let result: fabric.FabricObject = target;
      if (patch.remove) {
        result = clearEnvelopeFromTarget(canvas, target);
        if (activeTool === 'envelope') {
          result.set({
            selectable: false,
            hasControls: false,
            hasBorders: false,
            lockMovementX: true,
            lockMovementY: true,
          });
        }
        canvas.setActiveObject(result);
        setSelectedObject(result);
        setProperties((prev) => ({
          ...prev,
          envelopeMode: DEFAULT_ENVELOPE_MODE,
        }));
        (canvas as any).fire('envelope:updated', { target: result });
        canvas.requestRenderAll();
        if (commit) {
          pushHistory('Clear Envelope');
          socketService.sendCanvasUpdate(canvas.toObject(SERIALIZE_PROPERTIES as any), 'modify');
        }
        showToast('Cleared envelope');
        return;
      }

      if (patch.reset || patch.addNew) {
        result = resetEnvelopeOnTarget(canvas, target, {
          lockForEnvelopeTool: activeTool === 'envelope',
        });
        setSelectedObject(result);
        (canvas as any).fire('envelope:updated', { target: result });
        if (commit) {
          pushHistory(patch.addNew ? 'Add New Envelope' : 'Reset Envelope');
          socketService.sendCanvasUpdate(canvas.toObject(SERIALIZE_PROPERTIES as any), 'modify');
        }
        if (patch.addNew) showToast('New envelope added');
        return;
      }

      const applyNormCage = (mode: EnvelopeMode, normCage: any, label: string) => {
        const cur = extractOrInitEnvelopeConfig(target);
        const { minX, minY, width, height } = cur.base;
        const denorm = (pair: [number, number]) => ({
          x: minX + pair[0] * width,
          y: minY + pair[1] * height,
        });
        const nextCage = {
          tl: denorm(normCage.tl), tm: denorm(normCage.tm), tr: denorm(normCage.tr), rm: denorm(normCage.rm),
          br: denorm(normCage.br), bm: denorm(normCage.bm), bl: denorm(normCage.bl), lm: denorm(normCage.lm),
        };
        result = applyEnvelopeCageToTarget(canvas, target, nextCage, mode, {
          activeNode: cur.activeNode,
          lockForEnvelopeTool: activeTool === 'envelope',
        });
        setProperties((prev) => ({ ...prev, envelopeMode: mode }));
        setSelectedObject(result);
        (canvas as any).fire('envelope:updated', { target: result });
        if (symmetryEditingConfigRef.current) void syncSymmetryMirrors();
        if (commit) {
          pushHistory(label);
          socketService.sendCanvasUpdate(canvas.toObject(SERIALIZE_PROPERTIES as any), 'modify');
        }
      };

      if (patch.paste && copiedEnvelopeRef.current) {
        applyNormCage(copiedEnvelopeRef.current.mode, copiedEnvelopeRef.current.normCage, 'Paste Envelope');
        showToast('Applied copied envelope');
        return;
      }

      if (patch.customPreset) {
        applyNormCage(patch.customPreset.mode, patch.customPreset.normCage, `Envelope: ${patch.customPreset.label}`);
        return;
      }

      if (patch.keepLines !== undefined) {
        const cur = extractOrInitEnvelopeConfig(target);
        if ((target as any).envelopeConfig) {
          (target as any).envelopeConfig.keepLines = patch.keepLines;
        }
        result = applyEnvelopeCageToTarget(canvas, target, cur.cage, cur.mode, {
          activeNode: cur.activeNode,
          lockForEnvelopeTool: activeTool === 'envelope',
        });
        if ((result as any).envelopeConfig) {
          (result as any).envelopeConfig.keepLines = patch.keepLines;
        }
        setSelectedObject(result);
        (canvas as any).fire('envelope:updated', { target: result });
        if (commit) {
          pushHistory('Envelope Keep Lines');
          socketService.sendCanvasUpdate(canvas.toObject(SERIALIZE_PROPERTIES as any), 'modify');
        }
        showToast(patch.keepLines ? 'Keep lines: ON' : 'Keep lines: OFF');
        return;
      }

      if (patch.presetId) {
        result = applyEnvelopePresetToTarget(canvas, target, patch.presetId, 0.35, {
          lockForEnvelopeTool: activeTool === 'envelope',
        });
        const nextCfg = extractOrInitEnvelopeConfig(result);
        setProperties((prev) => ({
          ...prev,
          envelopeMode: nextCfg.mode,
        }));
        setSelectedObject(result);
        (canvas as any).fire('envelope:updated', { target: result });
        if (symmetryEditingConfigRef.current) void syncSymmetryMirrors();
        if (commit) {
          pushHistory('Envelope Preset');
          socketService.sendCanvasUpdate(canvas.toObject(SERIALIZE_PROPERTIES as any), 'modify');
        }
        return;
      }

      if (patch.mode) {
        const cur = extractOrInitEnvelopeConfig(target);
        result = applyEnvelopeCageToTarget(canvas, target, cur.cage, patch.mode, {
          activeNode: cur.activeNode,
          lockForEnvelopeTool: activeTool === 'envelope',
        });
        setSelectedObject(result);
        (canvas as any).fire('envelope:updated', { target: result });
        if (symmetryEditingConfigRef.current) void syncSymmetryMirrors();
        if (commit) {
          pushHistory('Envelope Mode');
          socketService.sendCanvasUpdate(canvas.toObject(SERIALIZE_PROPERTIES as any), 'modify');
        }
      }
    },
    [selectedObject, canvas, activeTool, pushHistory, syncSymmetryMirrors, handleConvertToCurves, showToast]
  );

  const handleUpdateDistort = useCallback(
    async (patch: DistortActionPatch, commit: boolean = true) => {
      if (patch.copy) {
        const cur = (selectedObject as any)?.distortConfig?.params || distortParams;
        copiedDistortRef.current = { ...cur };
        setHasCopiedDistort(true);
        showToast('Copied distortion properties');
        return;
      }

      if (patch.convertToCurves) {
        if (selectedObject) {
          handleConvertToCurves();
        }
        return;
      }

      if (patch.clear) {
        if (!canvas || !selectedObject) return;
        const restored = await clearDistortionFromObject(canvas, selectedObject);
        if (restored) {
          setSelectedObject(restored);
          syncSelectedObjectProperties(restored);
          if (commit) {
            pushHistory('Clear Distortion');
            socketService.sendCanvasUpdate(canvas.toObject(SERIALIZE_PROPERTIES as any), 'modify');
          }
          showToast('Cleared distortion');
        }
        return;
      }

      if (patch.addNew) {
        if (!canvas || !selectedObject) return;
        bakeDistortionForStack(selectedObject);
        const nextBase = { ...distortParams };
        const stacked = applyLiveDistortion(canvas, selectedObject, nextBase);
        setSelectedObject(stacked);
        syncSelectedObjectProperties(stacked);
        if (commit) {
          pushHistory('Add New Distortion');
          socketService.sendCanvasUpdate(canvas.toObject(SERIALIZE_PROPERTIES as any), 'modify');
        }
        showToast('Stacked new distortion layer');
        return;
      }

      const targetParamsBase =
        patch.paste && copiedDistortRef.current
          ? { ...copiedDistortRef.current }
          : (selectedObject as any)?.distortConfig?.params || distortParams;

      const mergedParams: DistortParams = {
        ...targetParamsBase,
        ...(patch.params || {}),
        ...(patch.center ? { originOffsetX: 0, originOffsetY: 0 } : {}),
      };
      setDistortParams(mergedParams);

      if (!canvas || !selectedObject) return;
      if ((selectedObject as any).isGuideline || (selectedObject as any).isDimension || selectedObject.type === 'activeselection') {
        return;
      }

      const updated = applyLiveDistortion(canvas, selectedObject, mergedParams);
      setSelectedObject(updated);
      syncSelectedObjectProperties(updated);
      if (commit) {
        pushHistory(`Distort (${mergedParams.mode})`);
        socketService.sendCanvasUpdate(canvas.toObject(SERIALIZE_PROPERTIES as any), 'modify');
      }
      if (patch.paste) showToast('Applied copied distortion');
      if (patch.center) showToast('Centered distortion');
    },
    [canvas, selectedObject, distortParams, pushHistory, syncSelectedObjectProperties, handleConvertToCurves, showToast]
  );

  const handleUpdateTransparency = useCallback(
    (patch: TransparencyActionPatch, commit: boolean = true) => {
      const target =
        selectedObject && !(selectedObject as any).isGuideline && !(selectedObject as any).isDimension
          ? selectedObject
          : null;
      const curParams = extractTransparencyParams(target, transparencyParams);

      if (patch.copy) {
        copiedTransparencyRef.current = { ...curParams };
        setHasCopiedTransparency(true);
        showToast('Copied transparency properties');
        return;
      }

      if (patch.clear) {
        const cleared: TransparencyParams = {
          ...curParams,
          type: 'none',
          startTransparency: 0,
          endTransparency: 0,
          presetId: undefined,
          editing: false,
        };
        setTransparencyParams(cleared);
        if (target && canvas) {
          clearTransparencyFromObject(canvas, target);
          syncSelectedObjectProperties(target);
          if (commit) {
            pushHistory('Clear Transparency');
            socketService.sendCanvasUpdate(canvas.toObject(SERIALIZE_PROPERTIES as any), 'modify');
          }
        }
        showToast('Cleared transparency');
        return;
      }

      if (patch.toggleEdit) {
        const nextEditing = !curParams.editing;
        const nextParams: TransparencyParams = { ...curParams, editing: nextEditing };
        setTransparencyParams(nextParams);
        if (target && (target as any).transparencyConfig) {
          (target as any).transparencyConfig.params = { ...nextParams };
        }
        showToast(nextEditing ? 'Transparency edit mode active' : 'Exited transparency edit mode');
        return;
      }

      if (patch.addQuick) {
        const nextPct = curParams.type === 'none' ? 35 : Math.min(100, Math.round(curParams.startTransparency + 15) % 105);
        const nextParams: TransparencyParams = {
          ...curParams,
          type: nextPct === 0 ? 'none' : curParams.type === 'none' ? 'uniform' : curParams.type,
          startTransparency: nextPct,
        };
        setTransparencyParams(nextParams);
        if (target && canvas) {
          applyTransparencyToObject(canvas, target, nextParams);
          syncSelectedObjectProperties(target);
          if (commit) {
            pushHistory('Transparency Step');
            socketService.sendCanvasUpdate(canvas.toObject(SERIALIZE_PROPERTIES as any), 'modify');
          }
        }
        return;
      }

      const base =
        patch.paste && copiedTransparencyRef.current
          ? { ...copiedTransparencyRef.current }
          : { ...curParams };

      const merged: TransparencyParams = {
        ...base,
        ...(patch.params || {}),
      };

      // If user selects a preset or changes mergeMode while type was 'none', activate it automatically
      if (merged.type === 'none' && (patch.preset || (patch.params?.mergeMode && patch.params.mergeMode !== 'Normal'))) {
        merged.type = patch.preset?.params?.type || 'uniform';
        if (merged.startTransparency === 0 && merged.type === 'uniform') {
          merged.startTransparency = 35;
        }
      }

      setTransparencyParams(merged);
      if (!target || !canvas) return;

      applyTransparencyToObject(canvas, target, merged);
      syncSelectedObjectProperties(target);
      if (commit) {
        pushHistory(`Transparency (${merged.type})`);
        socketService.sendCanvasUpdate(canvas.toObject(SERIALIZE_PROPERTIES as any), 'modify');
      }
      if (patch.paste) showToast('Applied copied transparency');
      if (patch.preset) showToast(`Applied ${patch.preset.name}`);
    },
    [canvas, selectedObject, transparencyParams, pushHistory, syncSelectedObjectProperties, showToast]
  );

  const handleUpdateInteractiveFill = useCallback(
    (nextCfg: InteractiveFillConfig, commit: boolean = true) => {
      setInteractiveFillConfig(nextCfg);
      const target =
        selectedObject && !(selectedObject as any).isGuideline && !(selectedObject as any).isDimension
          ? selectedObject
          : null;
      if (!target || !canvas) return;
      applyInteractiveFillToTarget(canvas, target, nextCfg);
      syncSelectedObjectProperties(target);
      if (commit) {
        pushHistory(`Interactive Fill (${nextCfg.mode})`);
        socketService.sendCanvasUpdate(canvas.toObject(SERIALIZE_PROPERTIES as any), 'modify');
      }
    },
    [canvas, selectedObject, pushHistory, syncSelectedObjectProperties]
  );

  const handleUpdateBlockShadow = useCallback(
    async (
      patch: Partial<BlockShadowParams> & { remove?: boolean },
      commit: boolean = true
    ) => {
      if (!canvas || !selectedObject) return;
      const target = resolveBlockShadowParent(canvas, selectedObject) || selectedObject;
      if ((target as any).isGuideline || (target as any).isDimension || target.type === 'activeselection') return;

      if (patch.remove) {
        const res = removeBlockShadowFromTarget(canvas, target);
        if (activeTool === 'block_shadow') {
          res.parent.set({
            selectable: false,
            hasControls: false,
            hasBorders: true,
            lockMovementX: true,
            lockMovementY: true,
          });
        }
        canvas.setActiveObject(res.parent);
        setSelectedObject(res.parent);
        setProperties((prev) => ({
          ...prev,
          blockShadowOffsetX: DEFAULT_BLOCK_SHADOW_PARAMS.offsetX,
          blockShadowOffsetY: DEFAULT_BLOCK_SHADOW_PARAMS.offsetY,
          blockShadowColor: DEFAULT_BLOCK_SHADOW_PARAMS.color,
          blockShadowSimplify: DEFAULT_BLOCK_SHADOW_PARAMS.simplify,
          blockShadowRemoveHoles: DEFAULT_BLOCK_SHADOW_PARAMS.removeHoles,
          blockShadowFromOutline: DEFAULT_BLOCK_SHADOW_PARAMS.fromOutline,
          blockShadowExpandEnabled: DEFAULT_BLOCK_SHADOW_PARAMS.expandEnabled,
          blockShadowExpandPx: DEFAULT_BLOCK_SHADOW_PARAMS.expandPx,
          blockShadowOverprint: DEFAULT_BLOCK_SHADOW_PARAMS.overprint,
        }));
        (canvas as any).fire('block_shadow:updated', { target: res.parent });
        canvas.requestRenderAll();
        if (res.removed > 0 && commit) {
          pushHistory('Clear Block Shadow');
          socketService.sendCanvasUpdate(canvas.toObject(SERIALIZE_PROPERTIES as any), 'modify');
        }
        return;
      }

      const cur = extractTargetBlockShadowForUi(canvas, target);
      const base = cur.hasBlockShadow ? cur.params : DEFAULT_BLOCK_SHADOW_PARAMS;
      const nextParams: BlockShadowParams = {
        offsetX: patch.offsetX ?? properties.blockShadowOffsetX ?? base.offsetX,
        offsetY: patch.offsetY ?? properties.blockShadowOffsetY ?? base.offsetY,
        color: patch.color ?? properties.blockShadowColor ?? base.color,
        simplify: patch.simplify ?? properties.blockShadowSimplify ?? base.simplify,
        removeHoles: patch.removeHoles ?? properties.blockShadowRemoveHoles ?? base.removeHoles,
        fromOutline: patch.fromOutline ?? properties.blockShadowFromOutline ?? base.fromOutline,
        expandEnabled: patch.expandEnabled ?? properties.blockShadowExpandEnabled ?? base.expandEnabled,
        expandPx:
          patch.expandPx !== undefined
            ? Math.max(0, Math.min(200, patch.expandPx))
            : (properties.blockShadowExpandPx ?? base.expandPx),
        overprint: patch.overprint ?? properties.blockShadowOverprint ?? base.overprint,
      };

      setProperties((prev) => ({
        ...prev,
        blockShadowOffsetX: nextParams.offsetX,
        blockShadowOffsetY: nextParams.offsetY,
        blockShadowColor: nextParams.color,
        blockShadowSimplify: nextParams.simplify,
        blockShadowRemoveHoles: nextParams.removeHoles,
        blockShadowFromOutline: nextParams.fromOutline,
        blockShadowExpandEnabled: nextParams.expandEnabled,
        blockShadowExpandPx: nextParams.expandPx,
        blockShadowOverprint: nextParams.overprint,
      }));

      await applyBlockShadowParamsToTarget(canvas, target, nextParams, {
        lockForBlockShadowTool: activeTool === 'block_shadow',
      });
      (canvas as any).fire('block_shadow:updated', { target });
      if (symmetryEditingConfigRef.current) void syncSymmetryMirrors();
      if (commit) {
        pushHistory('Block Shadow');
        socketService.sendCanvasUpdate(canvas.toObject(SERIALIZE_PROPERTIES as any), 'modify');
      }
    },
    [selectedObject, canvas, activeTool, properties, pushHistory, syncSymmetryMirrors]
  );

  const handleUpdateDimensionConfig = useCallback(
    (cfg: Partial<DimensionConfig>) => {
      setDimensionConfig((prev) => ({ ...prev, ...cfg }));
      if (canvas && selectedObject && (selectedObject as any).isDimension && selectedObject.type === 'group') {
        const rebuilt = updateDimensionGroup(
          canvas,
          selectedObject as fabric.Group,
          cfg as Partial<DimensionData>,
          pageConfig.units
        );
        if (rebuilt) {
          setSelectedObject(rebuilt);
          socketService.sendCanvasUpdate(canvas.toObject(SERIALIZE_PROPERTIES as any), 'modify');
          pushHistory('Update Dimension');
        }
      }
    },
    [canvas, selectedObject, pageConfig.units, pushHistory]
  );

  // Sample fill and stroke colors from canvas object without mutating any previously selected object
  const handleSampleColors = useCallback(
    (fill: string, stroke: string) => {
      setCurrentFill(fill);
      setCurrentStroke(stroke);
      setProperties((prev) => ({ ...prev, fill, stroke }));
      if (fill && fill !== 'transparent') {
        recordDocumentColor(fill);
      }
      if (stroke && stroke !== 'transparent') {
        recordDocumentColor(stroke);
      }
      const fillLabel = fill === 'transparent' ? 'None' : fill.toUpperCase();
      const strokeLabel = stroke === 'transparent' ? 'None' : stroke.toUpperCase();
      showToast(`Sampled Fill: ${fillLabel} | Stroke: ${strokeLabel}`);
    },
    [recordDocumentColor, showToast]
  );

  // Fill / Stroke selection from Color Palette & Bottom Document Palette
  const handleSelectFill = (color: string) => {
    setCurrentFill(color);
    recordDocumentColor(color);
    if (activeTool === 'smart_fill') {
      setSmartFillConfig((prev) => ({
        ...prev,
        useFillColor: color !== 'transparent',
        fillColor: color !== 'transparent' ? color : prev.fillColor,
      }));
    }
    if (selectedObject && canvas) {
      if (isTextOnPathObject(selectedObject)) {
        const rebuilt = reflowTextOnPathGroup(canvas, selectedObject as fabric.Group, { fill: color });
        if (rebuilt) setSelectedObject(rebuilt);
      } else if (selectedObject.type === 'activeselection') {
        (selectedObject as fabric.ActiveSelection).forEachObject((obj) => {
          if (isTextOnPathObject(obj)) {
            reflowTextOnPathGroup(canvas, obj as fabric.Group, { fill: color });
          } else {
            obj.set('fill', color);
          }
        });
      } else {
        selectedObject.set('fill', color);
      }
      setProperties((prev) => ({ ...prev, fill: color }));
      canvas.renderAll();
      if (symmetryEditingConfigRef.current) void syncSymmetryMirrors();
      socketService.sendCanvasUpdate(canvas.toObject(SERIALIZE_PROPERTIES as any), 'modify');
      pushHistory();
    }
  };

  const handleSelectStroke = (color: string) => {
    setCurrentStroke(color);
    recordDocumentColor(color);
    if (activeTool === 'smart_fill') {
      setSmartFillConfig((prev) => ({
        ...prev,
        outlineColor: color !== 'transparent' ? color : prev.outlineColor,
      }));
    }
    if (selectedObject && canvas) {
      if (isTextOnPathObject(selectedObject)) {
        const curSw = ((selectedObject as any).textOnPathData?.strokeWidth || 0) > 0
          ? (selectedObject as any).textOnPathData.strokeWidth
          : color === 'transparent' ? 0 : 1;
        const rebuilt = reflowTextOnPathGroup(canvas, selectedObject as fabric.Group, {
          stroke: color,
          strokeWidth: color === 'transparent' ? 0 : curSw,
        });
        if (rebuilt) setSelectedObject(rebuilt);
      } else if (selectedObject.type === 'activeselection') {
        (selectedObject as fabric.ActiveSelection).forEachObject((obj) => {
          if (isTextOnPathObject(obj)) {
            reflowTextOnPathGroup(canvas, obj as fabric.Group, { stroke: color });
          } else {
            obj.set('stroke', color);
          }
        });
      } else {
        selectedObject.set('stroke', color);
      }
      setProperties((prev) => ({ ...prev, stroke: color }));
      canvas.renderAll();
      if (symmetryEditingConfigRef.current) void syncSymmetryMirrors();
      socketService.sendCanvasUpdate(canvas.toObject(SERIALIZE_PROPERTIES as any), 'modify');
      pushHistory();
    }
  };

  // Object transform shortcuts
  const runTransformParametricSync = (target: fabric.FabricObject) => {
    if (!canvas) return;
    const pSt = parametricStateRef.current;
    if (pSt.dimConstraints.length === 0 && pSt.geomConstraints.length === 0) return;
    isSolvingParametricRef.current = true;
    try {
      const isMulti = target.type === 'activeselection';
      const movedIds = isMulti
        ? (target as fabric.ActiveSelection)
            .getObjects()
            .map((o) => (o as any).id as string | undefined)
            .filter((id): id is string => Boolean(id))
        : undefined;
      const solved = solveParametricSystem(canvas, pSt, pageConfig.units, {
        movedObjectId: isMulti ? undefined : (target as any).id,
        movedObjectIds: movedIds,
        iterations: 10,
      });
      if (solved.nextState !== pSt) {
        parametricStateRef.current = solved.nextState;
        setParametricState(solved.nextState);
      }
      const activeAfter = canvas.getActiveObject() || null;
      setSelectedObject(activeAfter);
      syncSelectedObjectProperties(activeAfter);
      (canvas as any).fire('parametric:updated');
    } finally {
      isSolvingParametricRef.current = false;
    }
  };

  const handleRotate = (deltaAngle: number) => {
    if (!selectedObject || !canvas) return;
    const currentAngle = selectedObject.angle || 0;
    const newAngle = ((currentAngle + deltaAngle) % 360 + 360) % 360;
    const res = rotateObjectWithOrigin(selectedObject, objectOriginRef.current, newAngle);
    const isMulti = selectedObject.type === 'activeselection';
    setProperties((prev) => ({
      ...prev,
      x: isMulti ? Math.round(res.x) : res.x,
      y: isMulti ? Math.round(res.y) : res.y,
      angle: isMulti ? Math.round(res.angle) : res.angle,
    }));
    runTransformParametricSync(selectedObject);
    syncSmartDuplicatePosition(selectedObject);
    recordRepeatable({ type: 'rotate', payload: { deltaAngle } }, 'Repeat Rotate');
    canvas.renderAll();
    if (symmetryEditingConfigRef.current) void syncSymmetryMirrors();
    socketService.sendCanvasUpdate(canvas.toObject(SERIALIZE_PROPERTIES as any), 'modify');
    pushHistory('Rotate');
  };

  const handleFlipH = () => {
    if (!selectedObject || !canvas) return;
    const res = flipObjectWithOrigin(selectedObject, objectOriginRef.current, 'x');
    const isMulti = selectedObject.type === 'activeselection';
    setProperties((prev) => ({
      ...prev,
      x: isMulti ? Math.round(res.x) : res.x,
      y: isMulti ? Math.round(res.y) : res.y,
      angle: isMulti ? Math.round(res.angle) : res.angle,
    }));
    runTransformParametricSync(selectedObject);
    recordRepeatable({ type: 'flip_h' }, 'Repeat Flip Horizontal');
    canvas.renderAll();
    if (symmetryEditingConfigRef.current) void syncSymmetryMirrors();
    socketService.sendCanvasUpdate(canvas.toObject(SERIALIZE_PROPERTIES as any), 'modify');
    pushHistory('Flip Horizontal');
  };

  const handleFlipV = () => {
    if (!selectedObject || !canvas) return;
    const res = flipObjectWithOrigin(selectedObject, objectOriginRef.current, 'y');
    const isMulti = selectedObject.type === 'activeselection';
    setProperties((prev) => ({
      ...prev,
      x: isMulti ? Math.round(res.x) : res.x,
      y: isMulti ? Math.round(res.y) : res.y,
      angle: isMulti ? Math.round(res.angle) : res.angle,
    }));
    runTransformParametricSync(selectedObject);
    recordRepeatable({ type: 'flip_v' }, 'Repeat Flip Vertical');
    canvas.renderAll();
    if (symmetryEditingConfigRef.current) void syncSymmetryMirrors();
    socketService.sendCanvasUpdate(canvas.toObject(SERIALIZE_PROPERTIES as any), 'modify');
    pushHistory('Flip Vertical');
  };



  // PowerClip Implementation (Exact NuraDraw Sub-pixel Geometry & Frame Clipping)
  const createPowerClip = useCallback(
    async (content: fabric.FabricObject, container: fabric.FabricObject, isFromEditMode = false) => {
      if (!canvas) return;
      try {
        ensureObjectId(content, 'Content');
        ensureObjectId(container, 'PowerClip Frame');

        // Clone both objects to maintain independent state
        const [containerClone, contentClone] = await Promise.all([
          container.clone(),
          content.clone(),
        ]);

        // Auto-center content inside the container frame whenever new PowerClip is created
        if (!isFromEditMode) {
          const containerCenter = container.getCenterPoint();
          contentClone.setPositionByOrigin(containerCenter, 'center', 'center');
          contentClone.setCoords();
        }

        // Clip contentClone using container's geometry sent to contentClone plane
        const clipMask = await container.clone();
        clipMask.set({
          stroke: 'transparent',
          fill: 'black',
        });
        fabric.util.sendObjectToPlane(clipMask, undefined, contentClone.calcTransformMatrix());
        contentClone.clipPath = clipMask;

        // Create the group from the clones
        const powerClipGroup = new fabric.Group([containerClone, contentClone], {
          subTargetCheck: true,
        });

        (powerClipGroup as any).isPowerClip = true;
        (powerClipGroup as any).customType = 'powerclip';
        ensureObjectId(powerClipGroup, `PowerClip (${getObjectLabel(container)})`);

        canvas.remove(content);
        canvas.remove(container);
        canvas.add(powerClipGroup);
        canvas.setActiveObject(powerClipGroup);
        canvas.renderAll();
        setSelectedObject(powerClipGroup);
        pushHistory();
        socketService.sendCanvasUpdate(canvas.toJSON(), 'modify');
      } catch (err) {
        console.error('Failed to create PowerClip', err);
      }
    },
    [canvas, pushHistory]
  );

  const handlePowerClipPlace = useCallback(() => {
    if (!canvas) return;
    const activeObj = canvas.getActiveObject();
    if (!activeObj) {
      showToast('Please select an object first to place inside a PowerClip frame.');
      return;
    }

    if (activeObj.type === 'activeselection') {
      const sel = activeObj as fabric.ActiveSelection;
      const objects = sel.getObjects();
      if (objects.length >= 2) {
        const container = objects[0];
        const content = objects[1];
        canvas.discardActiveObject();
        createPowerClip(content, container);
        return;
      }
    }

    powerClipSourceRef.current = activeObj;
    setPowerClipPicking(true);
  }, [canvas, createPowerClip]);

  const handlePickPowerClipContainer = useCallback(
    (target: fabric.FabricObject) => {
      if (!powerClipSourceRef.current || !canvas) return;
      if (target === powerClipSourceRef.current) return;
      const source = powerClipSourceRef.current;
      setPowerClipPicking(false);
      powerClipSourceRef.current = null;
      createPowerClip(source, target);
    },
    [canvas, createPowerClip]
  );

  const handlePowerClipExtract = useCallback(async () => {
    if (!canvas || !selectedObject) return;
    let target = selectedObject as any;
    if (target.group && (target.group.isPowerClip || target.group.customType === 'powerclip')) {
      target = target.group;
    }
    const isPC = target.isPowerClip || target.customType === 'powerclip';
    if (!isPC || target.type !== 'group') {
      showToast('Please select a PowerClip object to extract its contents.');
      return;
    }

    try {
      const group = target as fabric.Group;
      const objects = group.getObjects();
      if (objects.length < 2) return;

      const containerObj = objects[0];
      const contentObj = objects[1];

      const cMatrix = containerObj.calcTransformMatrix();
      const cDecomp = fabric.util.qrDecompose(cMatrix);
      const restoredContainer = await containerObj.clone();
      restoredContainer.set({
        left: cDecomp.translateX,
        top: cDecomp.translateY,
        originX: 'center',
        originY: 'center',
        scaleX: cDecomp.scaleX,
        scaleY: cDecomp.scaleY,
        angle: cDecomp.angle,
        selectable: true,
        evented: true,
      });

      canvas.remove(group);
      ensureObjectId(restoredContainer, 'Frame');
      canvas.add(restoredContainer);

      let lastRestoredContent: fabric.FabricObject | null = null;

      if ((contentObj as any).isCombinedContentGroup && contentObj.type === 'group') {
        const subObjs = (contentObj as fabric.Group).getObjects();
        for (let i = 0; i < subObjs.length; i++) {
          const sub = subObjs[i];
          const subMatrix = sub.calcTransformMatrix();
          const subDecomp = fabric.util.qrDecompose(subMatrix);
          const restoredSub = await sub.clone();
          restoredSub.set({
            left: subDecomp.translateX + 20,
            top: subDecomp.translateY + 20,
            originX: 'center',
            originY: 'center',
            scaleX: subDecomp.scaleX,
            scaleY: subDecomp.scaleY,
            angle: subDecomp.angle,
            clipPath: undefined,
            selectable: true,
            evented: true,
          });
          ensureObjectId(restoredSub, `Extracted Content ${i + 1}`);
          canvas.add(restoredSub);
          lastRestoredContent = restoredSub;
        }
      } else {
        const contentMatrix = contentObj.calcTransformMatrix();
        const contentDecomp = fabric.util.qrDecompose(contentMatrix);
        const restoredContent = await contentObj.clone();
        restoredContent.set({
          left: contentDecomp.translateX + 20,
          top: contentDecomp.translateY + 20,
          originX: 'center',
          originY: 'center',
          scaleX: contentDecomp.scaleX,
          scaleY: contentDecomp.scaleY,
          angle: contentDecomp.angle,
          clipPath: undefined,
          selectable: true,
          evented: true,
        });
        ensureObjectId(restoredContent, 'Extracted Content');
        canvas.add(restoredContent);
        lastRestoredContent = restoredContent;
      }

      if (lastRestoredContent) {
        canvas.setActiveObject(lastRestoredContent);
        setSelectedObject(lastRestoredContent);
      }
      canvas.renderAll();
      pushHistory();
      socketService.sendCanvasUpdate(canvas.toJSON(), 'modify');
    } catch (err) {
      console.error('Failed to extract PowerClip', err);
    }
  }, [canvas, selectedObject, pushHistory]);

  const handlePowerClipEdit = useCallback(async (targetGroup?: fabric.FabricObject) => {
    if (!canvas) return;
    let group = (targetGroup || selectedObject || canvas.getActiveObject()) as fabric.Group | null;
    if (group && (group as any).group && (((group as any).group.isPowerClip) || ((group as any).group.customType === 'powerclip'))) {
      group = (group as any).group as fabric.Group;
    }
    if (!group) return;
    const isPC = (group as any).isPowerClip || (group as any).customType === 'powerclip';
    if (!isPC || group.type !== 'group') {
      showToast('Please select a PowerClip object to edit.');
      return;
    }

    try {
      const objects = group.getObjects();
      if (objects.length < 2) return;

      const containerObj = objects[0];
      const contentObj = objects[1];

      // Unpack at world coordinates with qrDecompose
      const cMatrix = containerObj.calcTransformMatrix();
      const cDecomp = fabric.util.qrDecompose(cMatrix);
      const restoredContainer = await containerObj.clone();
      restoredContainer.set({
        left: cDecomp.translateX,
        top: cDecomp.translateY,
        originX: 'center',
        originY: 'center',
        scaleX: cDecomp.scaleX,
        scaleY: cDecomp.scaleY,
        angle: cDecomp.angle,
        selectable: false,
        evented: false,
      });
      (restoredContainer as any).isPowerClipFrame = true;
      (restoredContainer as any).originalStrokeDashArray = restoredContainer.strokeDashArray || [];
      restoredContainer.set('strokeDashArray', [4, 4]);

      canvas.remove(group);
      ensureObjectId(restoredContainer, 'Frame (Editing)');
      canvas.add(restoredContainer);

      const restoredContentList: fabric.FabricObject[] = [];

      // If content was a combined group of multiple items (e.g. copied or added shapes)
      if ((contentObj as any).isCombinedContentGroup && contentObj.type === 'group') {
        const subObjs = (contentObj as fabric.Group).getObjects();
        for (let i = 0; i < subObjs.length; i++) {
          const sub = subObjs[i];
          const subMatrix = sub.calcTransformMatrix();
          const subDecomp = fabric.util.qrDecompose(subMatrix);
          const restoredSub = await sub.clone();
          restoredSub.set({
            left: subDecomp.translateX,
            top: subDecomp.translateY,
            originX: 'center',
            originY: 'center',
            scaleX: subDecomp.scaleX,
            scaleY: subDecomp.scaleY,
            angle: subDecomp.angle,
            clipPath: undefined,
            selectable: true,
            evented: true,
          });
          (restoredSub as any).isPowerClipContent = true;
          ensureObjectId(restoredSub, `Content ${i + 1} (Editing)`);
          canvas.add(restoredSub);
          restoredContentList.push(restoredSub);
        }
      } else {
        const contentMatrix = contentObj.calcTransformMatrix();
        const contentDecomp = fabric.util.qrDecompose(contentMatrix);
        const restoredContent = await contentObj.clone();
        restoredContent.set({
          left: contentDecomp.translateX,
          top: contentDecomp.translateY,
          originX: 'center',
          originY: 'center',
          scaleX: contentDecomp.scaleX,
          scaleY: contentDecomp.scaleY,
          angle: contentDecomp.angle,
          clipPath: undefined,
          selectable: true,
          evented: true,
        });
        (restoredContent as any).isPowerClipContent = true;
        ensureObjectId(restoredContent, 'Content (Editing)');
        canvas.add(restoredContent);
        restoredContentList.push(restoredContent);
      }

      if (restoredContentList.length === 1) {
        canvas.setActiveObject(restoredContentList[0]);
        setSelectedObject(restoredContentList[0]);
      } else if (restoredContentList.length > 1) {
        const sel = new fabric.ActiveSelection(restoredContentList, { canvas });
        canvas.setActiveObject(sel);
        setSelectedObject(sel);
      }

      canvas.renderAll();
      setPowerClipEditingObj(restoredContainer);
      socketService.sendCanvasUpdate(canvas.toJSON(), 'modify');
    } catch (err) {
      console.error('Failed to enter PowerClip edit mode', err);
    }
  }, [canvas, selectedObject]);

  const handlePowerClipFinish = useCallback(() => {
    if (!canvas || !powerClipEditingObj) return;
    const container = powerClipEditingObj;
    const allObjs = canvas.getObjects();

    // Collect all content objects belonging to this PowerClip editing session
    let contentObjects = allObjs.filter(
      (o) => o !== container && (o as any).isPowerClipContent
    );

    if (contentObjects.length === 0) {
      const active = canvas.getActiveObject();
      if (active && active !== container) {
        contentObjects = [active];
      } else {
        const others = allObjs.filter((o) => o !== container);
        if (others.length > 0) {
          contentObjects = others;
        }
      }
    }

    if (contentObjects.length === 0) {
      if ((container as any).originalStrokeDashArray) {
        container.set('strokeDashArray', (container as any).originalStrokeDashArray);
      } else {
        container.set('strokeDashArray', []);
      }
      container.set({ selectable: true, evented: true });
      delete (container as any).isPowerClipFrame;
      setPowerClipEditingObj(null);
      return;
    }

    if ((container as any).originalStrokeDashArray) {
      container.set('strokeDashArray', (container as any).originalStrokeDashArray);
    } else {
      container.set('strokeDashArray', []);
    }
    container.set({ selectable: true, evented: true });
    delete (container as any).isPowerClipFrame;

    let finalContent: fabric.FabricObject;
    if (contentObjects.length === 1) {
      finalContent = contentObjects[0];
      delete (finalContent as any).isPowerClipContent;
    } else {
      canvas.discardActiveObject();
      contentObjects.forEach((o) => {
        delete (o as any).isPowerClipContent;
        canvas.remove(o);
      });
      const combinedGroup = new fabric.Group(contentObjects, {
        subTargetCheck: true,
      });
      (combinedGroup as any).isCombinedContentGroup = true;
      ensureObjectId(combinedGroup, 'PowerClip Contents');
      canvas.add(combinedGroup);
      finalContent = combinedGroup;
    }

    setPowerClipEditingObj(null);
    createPowerClip(finalContent, container, true);
  }, [canvas, powerClipEditingObj, createPowerClip]);

  // Page config update & Multi-page Layout Management
  const handleUpdatePageConfig = (partial: Partial<PageConfig>, applyToAll: boolean = false) => {
    setPages((prev) => {
      if (applyToAll) {
        return prev.map((p) => ({ ...p, ...partial }));
      }
      const docWideUpdates: Partial<PageConfig> = {};
      if ('nudgeDistance' in partial) docWideUpdates.nudgeDistance = partial.nudgeDistance;
      if ('autofitMargin' in partial) docWideUpdates.autofitMargin = partial.autofitMargin;
      if ('duplicateDistanceX' in partial) docWideUpdates.duplicateDistanceX = partial.duplicateDistanceX;
      if ('duplicateDistanceY' in partial) docWideUpdates.duplicateDistanceY = partial.duplicateDistanceY;
      const hasDocWide = Object.keys(docWideUpdates).length > 0;
      return prev.map((p, idx) => {
        if (idx === activePageIndex) return { ...p, ...partial };
        return hasDocWide ? { ...p, ...docWideUpdates } : p;
      });
    });
  };

  const handleAutofitPage = useCallback(
    (marginPxOverride?: number) => {
      if (!canvas) return;
      if (groupEditStackRef.current.length > 0) {
        handleExitGroupEdit(true);
      }
      const marginPx = Math.max(
        0,
        marginPxOverride !== undefined ? marginPxOverride : pageConfig.autofitMargin ?? 0
      );
      const objs = canvas
        .getObjects()
        .filter((o) => o.visible !== false && !(o as any).excludeFromExport);
      if (objs.length === 0) {
        showToast('No objects on page to autofit');
        return;
      }

      const prevActive = canvas.getActiveObject();
      if (prevActive && prevActive.type === 'activeselection') {
        canvas.discardActiveObject();
      }

      let minX = Infinity;
      let minY = Infinity;
      let maxX = -Infinity;
      let maxY = -Infinity;

      objs.forEach((o) => {
        o.setCoords();
        const b = o.getBoundingRect();
        minX = Math.min(minX, b.left);
        minY = Math.min(minY, b.top);
        maxX = Math.max(maxX, b.left + b.width);
        maxY = Math.max(maxY, b.top + b.height);
      });

      if (!isFinite(minX) || !isFinite(minY) || !isFinite(maxX) || !isFinite(maxY)) {
        return;
      }

      const contentW = Math.max(1, maxX - minX);
      const contentH = Math.max(1, maxY - minY);
      const newWidth = Math.max(10, Number((contentW + marginPx * 2).toFixed(2)));
      const newHeight = Math.max(10, Number((contentH + marginPx * 2).toFixed(2)));

      const dx = marginPx - minX;
      const dy = marginPx - minY;

      if (Math.abs(dx) > 0.001 || Math.abs(dy) > 0.001) {
        objs.forEach((o) => {
          o.set({
            left: (o.left ?? 0) + dx,
            top: (o.top ?? 0) + dy,
          });
          o.setCoords();
        });
      }

      handleUpdatePageConfig({
        width: newWidth,
        height: newHeight,
        preset: 'Custom',
        orientation: newWidth >= newHeight ? 'landscape' : 'portrait',
        autofitMargin: marginPx,
      });

      canvas.requestRenderAll();
      socketService.sendCanvasUpdate(canvas.toJSON(), 'modify');
      pushHistory('Autofit Page');

      setTimeout(() => {
        handleZoomMode('to_page');
      }, 30);

      const wDisp = pxToUnit(newWidth, pageConfig.units);
      const hDisp = pxToUnit(newHeight, pageConfig.units);
      const unitSym = UNITS_DATA[pageConfig.units]?.symbol || 'px';
      showToast(`Page fitted to ${wDisp} × ${hDisp} ${unitSym}`);
    },
    [
      canvas,
      pageConfig.autofitMargin,
      pageConfig.units,
      handleExitGroupEdit,
      pushHistory,
      showToast,
      handleZoomMode,
    ]
  );

  const handleSelectPage = useCallback(async (targetIndex: number) => {
    if (targetIndex < 0 || targetIndex >= pages.length || targetIndex === activePageIndex) return;
    if (canvas) {
      pageCanvasesRef.current[activePageIndex] = JSON.stringify(
        canvas.toObject(SERIALIZE_PROPERTIES as any)
      );
      const targetJson = pageCanvasesRef.current[targetIndex];
      canvas.discardActiveObject();
      if (targetJson) {
        try {
          await canvas.loadFromJSON(JSON.parse(targetJson));
          canvas.forEachObject((obj) => disableObjectCaching(obj));
        } catch {
          canvas.clear();
        }
      } else {
        canvas.clear();
      }
      canvas.requestRenderAll();
      setSelectedObject(null);
      setHasCanvasObjects(canvas.getObjects().length > 0);
    }
    setActivePageIndex(targetIndex);
  }, [canvas, pages.length, activePageIndex]);

  const handleAddPage = useCallback(async () => {
    if (canvas) {
      pageCanvasesRef.current[activePageIndex] = JSON.stringify(
        canvas.toObject(SERIALIZE_PROPERTIES as any)
      );
      canvas.discardActiveObject();
      canvas.clear();
      canvas.requestRenderAll();
      setSelectedObject(null);
      setHasCanvasObjects(false);
    }
    const newPageNum = pages.length + 1;
    const newPage: PageConfig = {
      ...pageConfig,
      name: `Page ${newPageNum}`,
    };
    const nextIdx = pages.length;
    setPages((prev) => [...prev, newPage]);
    setActivePageIndex(nextIdx);
  }, [canvas, activePageIndex, pages.length, pageConfig]);

  const handleOpenInsertPageModal = () => {
    setInsertPageCount(1);
    setInsertPagePlacement('after');
    setInsertPageTarget(activePageIndex + 1);
    setShowInsertPageModal(true);
  };

  const handleApplyInsertPages = async () => {
    const count = Math.max(1, Math.min(50, Math.round(insertPageCount || 1)));
    const targetZero = Math.max(0, Math.min(pages.length - 1, Math.round((insertPageTarget || 1) - 1)));
    const insertIdx = insertPagePlacement === 'before' ? targetZero : targetZero + 1;

    if (canvas) {
      pageCanvasesRef.current[activePageIndex] = JSON.stringify(
        canvas.toObject(SERIALIZE_PROPERTIES as any)
      );
    }

    // Shift stored page canvases >= insertIdx
    const updatedCanvases: Record<number, string> = {};
    Object.entries(pageCanvasesRef.current).forEach(([k, v]) => {
      const idx = Number(k);
      updatedCanvases[idx >= insertIdx ? idx + count : idx] = v;
    });
    pageCanvasesRef.current = updatedCanvases;

    const newPages: PageConfig[] = Array.from({ length: count }, (_, i) => ({
      ...pageConfig,
      name: `Page ${pages.length + i + 1}`,
    }));

    setPages((prev) => {
      const next = [...prev];
      next.splice(insertIdx, 0, ...newPages);
      return next;
    });

    if (canvas) {
      canvas.discardActiveObject();
      canvas.clear();
      canvas.requestRenderAll();
      setSelectedObject(null);
      setHasCanvasObjects(false);
    }
    setActivePageIndex(insertIdx);
    setShowInsertPageModal(false);
    showToast(`Inserted ${count} ${count === 1 ? 'page' : 'pages'}`);
  };

  const handleOpenDuplicatePageModal = () => {
    setDupPagePlacement('after');
    setDupCopyContents(true);
    setShowDuplicatePageModal(true);
  };

  const handleApplyDuplicatePage = async () => {
    const insertIdx = dupPagePlacement === 'before' ? activePageIndex : activePageIndex + 1;
    let currentJson = '';
    if (canvas) {
      currentJson = JSON.stringify(canvas.toObject(SERIALIZE_PROPERTIES as any));
      pageCanvasesRef.current[activePageIndex] = currentJson;
    }

    const updatedCanvases: Record<number, string> = {};
    Object.entries(pageCanvasesRef.current).forEach(([k, v]) => {
      const idx = Number(k);
      updatedCanvases[idx >= insertIdx ? idx + 1 : idx] = v;
    });
    if (dupCopyContents && currentJson) {
      updatedCanvases[insertIdx] = currentJson;
    } else {
      delete updatedCanvases[insertIdx];
    }
    pageCanvasesRef.current = updatedCanvases;

    const duplicatedPage: PageConfig = {
      ...pageConfig,
      name: `${pageConfig.name} (Copy)`,
    };
    setPages((prev) => {
      const next = [...prev];
      next.splice(insertIdx, 0, duplicatedPage);
      return next;
    });

    if (canvas && !dupCopyContents) {
      canvas.discardActiveObject();
      canvas.clear();
      canvas.requestRenderAll();
      setSelectedObject(null);
      setHasCanvasObjects(false);
    }
    setActivePageIndex(insertIdx);
    setShowDuplicatePageModal(false);
    showToast(`Duplicated "${pageConfig.name}"`);
  };

  const handleOpenRenamePageModal = () => {
    setRenamePageValue(pageConfig.name || `Page ${activePageIndex + 1}`);
    setShowRenamePageModal(true);
  };

  const handleApplyRenamePage = () => {
    const trimmed = renamePageValue.trim();
    if (!trimmed) return;
    handleUpdatePageConfig({ name: trimmed });
    setShowRenamePageModal(false);
    showToast(`Renamed page to "${trimmed}"`);
  };

  const handleOpenDeletePageModal = () => {
    if (pages.length <= 1) return;
    setDeletePageTarget(activePageIndex + 1);
    setShowDeletePageModal(true);
  };

  const handleApplyDeletePage = async () => {
    if (pages.length <= 1) return;
    const delIdx = Math.max(0, Math.min(pages.length - 1, Math.round((deletePageTarget || 1) - 1)));

    if (canvas) {
      pageCanvasesRef.current[activePageIndex] = JSON.stringify(
        canvas.toObject(SERIALIZE_PROPERTIES as any)
      );
    }

    const updatedCanvases: Record<number, string> = {};
    Object.entries(pageCanvasesRef.current).forEach(([k, v]) => {
      const idx = Number(k);
      if (idx < delIdx) updatedCanvases[idx] = v;
      else if (idx > delIdx) updatedCanvases[idx - 1] = v;
    });
    pageCanvasesRef.current = updatedCanvases;

    const remainingCount = pages.length - 1;
    const nextActive =
      delIdx < activePageIndex
        ? activePageIndex - 1
        : Math.min(activePageIndex, remainingCount - 1);

    setPages((prev) => prev.filter((_, i) => i !== delIdx));

    if (canvas && delIdx === activePageIndex) {
      const nextJson = updatedCanvases[nextActive];
      canvas.discardActiveObject();
      if (nextJson) {
        try {
          await canvas.loadFromJSON(JSON.parse(nextJson));
        } catch {
          canvas.clear();
        }
      } else {
        canvas.clear();
      }
      canvas.requestRenderAll();
      setSelectedObject(null);
      setHasCanvasObjects(canvas.getObjects().length > 0);
    }

    setActivePageIndex(nextActive);
    setShowDeletePageModal(false);
    showToast(`Deleted Page ${delIdx + 1}`);
  };

  const handleRenamePageDirect = useCallback(
    (pageIdx: number, newName: string) => {
      const trimmed = newName.trim();
      if (!trimmed || pageIdx < 0 || pageIdx >= pages.length) return;
      setPages((prev) =>
        prev.map((p, i) => (i === pageIdx ? { ...p, name: trimmed } : p))
      );
      showToast(`Renamed page to "${trimmed}"`);
    },
    [pages.length, showToast]
  );

  // Live full-page thumbnail renderer for Pages Docker & on-canvas Multipage Spread View
  const rebuildPageThumbnails = useCallback(async () => {
    const activeJson = canvas
      ? JSON.stringify(canvas.toObject(SERIALIZE_PROPERTIES as any))
      : pageCanvasesRef.current[activePageIndex] || '';
    if (canvas) {
      pageCanvasesRef.current[activePageIndex] = activeJson;
    }

    const nextThumbs: Record<number, string> = {};
    for (let i = 0; i < pages.length; i++) {
      const pg = pages[i];
      const rawJson = i === activePageIndex ? activeJson : pageCanvasesRef.current[i];
      if (!rawJson) {
        nextThumbs[i] = '';
        continue;
      }
      let parsed: any = null;
      try {
        parsed = JSON.parse(rawJson);
      } catch {
        nextThumbs[i] = '';
        continue;
      }
      if (!parsed || !Array.isArray(parsed.objects) || parsed.objects.length === 0) {
        nextThumbs[i] = '';
        continue;
      }
      try {
        const pw = Math.max(100, pg.width || 794);
        const ph = Math.max(100, pg.height || 1123);
        const scale = Math.min(1, 280 / Math.max(pw, ph));
        const offEl = document.createElement('canvas');
        offEl.width = Math.max(1, Math.round(pw * scale));
        offEl.height = Math.max(1, Math.round(ph * scale));
        const staticCv = new fabric.StaticCanvas(offEl, {
          width: pw,
          height: ph,
          backgroundColor: pg.backgroundColor || '#ffffff',
          renderOnAddRemove: false,
        });
        await staticCv.loadFromJSON(parsed);
        staticCv.setViewportTransform([1, 0, 0, 1, 0, 0]);
        staticCv.renderAll();
        nextThumbs[i] = staticCv.toDataURL({
          format: 'png',
          multiplier: scale,
        });
        staticCv.dispose();
      } catch {
        nextThumbs[i] = '';
      }
    }
    setPageThumbnails(nextThumbs);
  }, [canvas, pages, activePageIndex]);

  useEffect(() => {
    if (!multipageView && activeDocker !== 'pages') return;
    const t = window.setTimeout(() => {
      void rebuildPageThumbnails();
    }, 60);
    return () => window.clearTimeout(t);
  }, [multipageView, activeDocker, pages.length, activePageIndex, rebuildPageThumbnails]);

  useEffect(() => {
    if (!canvas) return;
    if (!multipageView && activeDocker !== 'pages') return;
    let timer: number | null = null;
    const schedule = () => {
      if (timer !== null) window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        void rebuildPageThumbnails();
      }, 180);
    };
    canvas.on('object:added', schedule);
    canvas.on('object:modified', schedule);
    canvas.on('object:removed', schedule);
    return () => {
      if (timer !== null) window.clearTimeout(timer);
      canvas.off('object:added', schedule);
      canvas.off('object:modified', schedule);
      canvas.off('object:removed', schedule);
    };
  }, [canvas, multipageView, activeDocker, rebuildPageThumbnails]);

  const handleOpenGoToPageModal = () => {
    setGoToPageValue(activePageIndex + 1);
    setShowGoToPageModal(true);
  };

  const handleApplyGoToPage = () => {
    const idx = Math.max(0, Math.min(pages.length - 1, Math.round((goToPageValue || 1) - 1)));
    handleSelectPage(idx);
    setShowGoToPageModal(false);
  };

  const formatPageNumberText = useCallback(
    (oneBasedPage: number) => {
      const num = Math.max(1, pageNumStartAt + oneBasedPage - 1);
      const toRoman = (n: number): string => {
        const vals = [1000, 900, 500, 400, 100, 90, 50, 40, 10, 9, 5, 4, 1];
        const syms = ['M', 'CM', 'D', 'CD', 'C', 'XC', 'L', 'XL', 'X', 'IX', 'V', 'IV', 'I'];
        let rem = n;
        let out = '';
        for (let i = 0; i < vals.length; i++) {
          while (rem >= vals[i]) {
            out += syms[i];
            rem -= vals[i];
          }
        }
        return out;
      };
      const toAlpha = (n: number): string => {
        let rem = n;
        let out = '';
        while (rem > 0) {
          rem -= 1;
          out = String.fromCharCode(65 + (rem % 26)) + out;
          rem = Math.floor(rem / 26);
        }
        return out;
      };
      let core = String(num);
      if (pageNumStyle === 'roman_upper') core = toRoman(num);
      else if (pageNumStyle === 'roman_lower') core = toRoman(num).toLowerCase();
      else if (pageNumStyle === 'alpha_upper') core = toAlpha(num);
      else if (pageNumStyle === 'alpha_lower') core = toAlpha(num).toLowerCase();
      return `${pageNumPrefix}${core}`;
    },
    [pageNumStartAt, pageNumStyle, pageNumPrefix]
  );

  const createPageNumberFabricObj = useCallback(
    (pg: PageConfig, oneBasedIndex: number) => {
      const textStr = formatPageNumberText(oneBasedIndex);
      const margin = 28;
      let left = pg.width / 2;
      let originX: 'left' | 'center' | 'right' = 'center';
      if (pageNumPosition.endsWith('left')) {
        left = margin;
        originX = 'left';
      } else if (pageNumPosition.endsWith('right')) {
        left = pg.width - margin;
        originX = 'right';
      }
      const isTop = pageNumPosition.startsWith('top');
      const top = isTop ? margin : pg.height - margin - pageNumFontSize;
      const tb = new fabric.IText(textStr, {
        left,
        top,
        originX,
        fontFamily: 'Montserrat',
        fontSize: pageNumFontSize,
        fill: '#1f2937',
        fontWeight: 'normal',
      });
      (tb as any).isPageNumber = true;
      ensureObjectId(tb, `Page Number (${textStr})`);
      return tb;
    },
    [formatPageNumberText, pageNumPosition, pageNumFontSize]
  );

  const handleInsertPageNumber = useCallback(
    (mode: 'active' | 'all' | 'odd' | 'even') => {
      if (!canvas) return;
      if (mode === 'even' && pages.length < 2) {
        showToast('No even pages in document yet — add Page 2 or more first');
        return;
      }

      const matchesMode = (idx: number) => {
        if (mode === 'active') return idx === activePageIndex;
        if (mode === 'all') return true;
        if (mode === 'odd') return (idx + 1) % 2 === 1;
        return (idx + 1) % 2 === 0;
      };

      let count = 0;
      pages.forEach((pg, idx) => {
        if (!matchesMode(idx)) return;
        count += 1;
        const numObj = createPageNumberFabricObj(pg, idx + 1);
        if (idx === activePageIndex) {
          canvas
            .getObjects()
            .filter((o: any) => o.isPageNumber)
            .forEach((o) => canvas.remove(o));
          canvas.add(numObj);
          canvas.setActiveObject(numObj);
        } else {
          const existingRaw = pageCanvasesRef.current[idx];
          let parsed: any = { version: '6.0.0', objects: [] };
          if (existingRaw) {
            try {
              parsed = JSON.parse(existingRaw);
            } catch {}
          }
          const filtered = Array.isArray(parsed.objects)
            ? parsed.objects.filter((o: any) => !o.isPageNumber)
            : [];
          filtered.push(numObj.toObject(SERIALIZE_PROPERTIES as any));
          parsed.objects = filtered;
          pageCanvasesRef.current[idx] = JSON.stringify(parsed);
        }
      });

      canvas.requestRenderAll();
      setHasCanvasObjects(canvas.getObjects().length > 0);
      pushHistory('Insert Page Number');
      socketService.sendCanvasUpdate(canvas.toObject(SERIALIZE_PROPERTIES as any), 'modify');
      const labelMap = {
        active: 'active layer',
        all: `all ${count} page(s)`,
        odd: `${count} odd page(s)`,
        even: `${count} even page(s)`,
      };
      showToast(`Inserted page number on ${labelMap[mode]}`);
    },
    [canvas, pages, activePageIndex, createPageNumberFabricObj, pushHistory, showToast]
  );

  const handleApplyBorderAndGrommet = useCallback(() => {
    if (!canvas) return;
    let effMarginPx = bgMarginPx;
    let effDiameterPx = bgGrommetDiameter;
    if (modalUnitDraft?.key === 'bgMarginPx') {
      const px = parseMeasurementToPx(modalUnitDraft.value, 'px');
      if (px !== null) {
        effMarginPx = Math.max(0, Math.min(500, px));
        setBgMarginPx(effMarginPx);
      }
      setModalUnitDraft(null);
    } else if (modalUnitDraft?.key === 'bgGrommetDiameter') {
      const px = parseMeasurementToPx(modalUnitDraft.value, 'px');
      if (px !== null) {
        effDiameterPx = Math.max(4, Math.min(200, px));
        setBgGrommetDiameter(effDiameterPx);
      }
      setModalUnitDraft(null);
    }
    const margin = Math.max(0, effMarginPx);
    const w = Math.max(20, pageConfig.width - margin * 2);
    const h = Math.max(20, pageConfig.height - margin * 2);

    // Remove previous Border and Grommet group if present
    canvas
      .getObjects()
      .filter((o: any) => o.isBorderAndGrommet)
      .forEach((o) => canvas.remove(o));

    const parts: fabric.FabricObject[] = [];
    const borderRect = new fabric.Rect({
      left: margin,
      top: margin,
      width: w,
      height: h,
      fill: 'transparent',
      stroke: bgStrokeColor,
      strokeWidth: Math.max(0.5, bgStrokeWidth),
    });
    parts.push(borderRect);

    const radius = Math.max(2, effDiameterPx / 2);
    const grommetInset = margin + Math.max(radius + 4, 10);
    const leftX = grommetInset;
    const rightX = pageConfig.width - grommetInset;
    const topY = grommetInset;
    const bottomY = pageConfig.height - grommetInset;

    const addGrommet = (cx: number, cy: number) => {
      const outer = new fabric.Circle({
        left: cx - radius,
        top: cy - radius,
        radius,
        fill: '#ffffff',
        stroke: bgGrommetColor,
        strokeWidth: Math.max(1.5, radius * 0.35),
      });
      parts.push(outer);
    };

    const hCount = Math.max(0, Math.min(20, Math.round(bgHorizGrommets)));
    const vCount = Math.max(0, Math.min(20, Math.round(bgVertGrommets)));

    if (hCount === 1) {
      addGrommet(pageConfig.width / 2, topY);
      addGrommet(pageConfig.width / 2, bottomY);
    } else if (hCount >= 2) {
      for (let i = 0; i < hCount; i++) {
        const x = leftX + ((rightX - leftX) * i) / (hCount - 1);
        addGrommet(x, topY);
        addGrommet(x, bottomY);
      }
    }

    if (vCount > 2) {
      for (let j = 1; j < vCount - 1; j++) {
        const y = topY + ((bottomY - topY) * j) / (vCount - 1);
        addGrommet(leftX, y);
        addGrommet(rightX, y);
      }
    }

    const group = new fabric.Group(parts, {});
    (group as any).isBorderAndGrommet = true;
    ensureObjectId(group, 'Border and Grommet');
    canvas.add(group);
    canvas.setActiveObject(group);
    canvas.requestRenderAll();
    setSelectedObject(group);
    setHasCanvasObjects(canvas.getObjects().length > 0);
    pushHistory('Border and Grommet');
    socketService.sendCanvasUpdate(canvas.toObject(SERIALIZE_PROPERTIES as any), 'add');
    setShowBorderGrommetModal(false);
    showToast('Added Border and Grommet to page');
  }, [
    canvas,
    bgMarginPx,
    pageConfig.width,
    pageConfig.height,
    bgStrokeColor,
    bgStrokeWidth,
    bgGrommetDiameter,
    bgGrommetColor,
    bgHorizGrommets,
    bgVertGrommets,
    modalUnitDraft,
    pushHistory,
    showToast,
  ]);

  // Bitmap Menu Handlers (Convert to Bitmap, Straighten Image, Image Adjustment Lab, Quick Color)
  const rasterizeObjectToDataUrl = useCallback(
    async (
      target: fabric.FabricObject,
      dpiVal: number,
      colorMode: 'rgb' | 'cmyk' | 'grayscale' | 'bw',
      transparentBg: boolean
    ): Promise<{ dataUrl: string; bounds: { left: number; top: number; width: number; height: number } }> => {
      const bounds = target.getBoundingRect();
      const multiplier = Math.min(4, Math.max(1, dpiVal / 96));
      const rawUrl = target.toDataURL({ multiplier, format: 'png' });

      const imgEl = await new Promise<HTMLImageElement>((resolve, reject) => {
        const im = new Image();
        im.onload = () => resolve(im);
        im.onerror = reject;
        im.src = rawUrl;
      });

      const off = document.createElement('canvas');
      off.width = Math.max(1, imgEl.naturalWidth || Math.round(bounds.width * multiplier));
      off.height = Math.max(1, imgEl.naturalHeight || Math.round(bounds.height * multiplier));
      const ctx = off.getContext('2d');
      if (ctx) {
        ctx.imageSmoothingEnabled = bitmapAntiAlias;
        if (!transparentBg) {
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, off.width, off.height);
        }
        ctx.drawImage(imgEl, 0, 0, off.width, off.height);

        if (colorMode === 'grayscale' || colorMode === 'bw') {
          const imgData = ctx.getImageData(0, 0, off.width, off.height);
          const data = imgData.data;
          for (let i = 0; i < data.length; i += 4) {
            const lum = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
            const val = colorMode === 'bw' ? (lum >= 128 ? 255 : 0) : lum;
            data[i] = val;
            data[i + 1] = val;
            data[i + 2] = val;
          }
          ctx.putImageData(imgData, 0, 0);
        }
      }

      return { dataUrl: off.toDataURL('image/png'), bounds };
    },
    [bitmapAntiAlias]
  );

  const handleApplyConvertToBitmap = useCallback(async () => {
    if (!canvas) return;
    const activeObj = canvas.getActiveObject();
    if (!activeObj) return;

    try {
      const { dataUrl, bounds } = await rasterizeObjectToDataUrl(
        activeObj,
        bitmapDpi,
        bitmapColorMode,
        bitmapTransparentBg
      );
      const bmp = await fabric.FabricImage.fromURL(dataUrl);
      const scaleX = bounds.width / Math.max(1, bmp.width || 1);
      const scaleY = bounds.height / Math.max(1, bmp.height || 1);
      bmp.set({
        left: bounds.left,
        top: bounds.top,
        scaleX,
        scaleY,
      });
      ensureObjectId(bmp, `Bitmap (${bitmapDpi} DPI)`);

      if (activeObj.type === 'activeselection') {
        const sel = activeObj as fabric.ActiveSelection;
        sel.forEachObject((o) => canvas.remove(o));
      } else {
        canvas.remove(activeObj);
      }
      canvas.discardActiveObject();
      canvas.add(bmp);
      canvas.setActiveObject(bmp);
      canvas.requestRenderAll();
      setSelectedObject(bmp);
      setHasCanvasObjects(canvas.getObjects().length > 0);
      pushHistory('Convert to Bitmap');
      socketService.sendCanvasUpdate(canvas.toObject(SERIALIZE_PROPERTIES as any), 'modify');
      setShowConvertBitmapModal(false);
      showToast(`Converted selection to ${bitmapDpi} DPI ${bitmapColorMode.toUpperCase()} Bitmap`);
    } catch (err) {
      console.error('Convert to Bitmap failed', err);
      showToast('Failed to convert selection to bitmap');
    }
  }, [canvas, rasterizeObjectToDataUrl, bitmapDpi, bitmapColorMode, bitmapTransparentBg, pushHistory, showToast]);

  const handleOpenStraightenModal = useCallback(() => {
    if (!canvas) return;
    const activeObj = canvas.getActiveObject();
    if (!activeObj) return;
    try {
      setStraightenPreviewUrl(activeObj.toDataURL({ format: 'png' }));
    } catch {
      setStraightenPreviewUrl('');
    }
    setStraightenAngle(0);
    setStraightenAutoCrop(true);
    setStraightenShowGrid(true);
    setShowStraightenModal(true);
  }, [canvas]);

  const handleApplyStraightenImage = useCallback(async () => {
    if (!canvas) return;
    const activeObj = canvas.getActiveObject();
    if (!activeObj) return;

    const delta = straightenAngle || 0;
    const center = activeObj.getCenterPoint();
    const nextAngle = ((activeObj.angle || 0) + delta) % 360;
    activeObj.set('angle', nextAngle);
    activeObj.setPositionByOrigin(center, 'center', 'center');
    activeObj.setCoords();

    if (straightenAutoCrop && Math.abs(delta) > 0.05 && activeObj.type === 'image') {
      const rad = (Math.abs(delta) * Math.PI) / 180;
      const zoomFactor = 1 + Math.sin(rad) * 0.45;
      activeObj.set({
        scaleX: (activeObj.scaleX || 1) * zoomFactor,
        scaleY: (activeObj.scaleY || 1) * zoomFactor,
      });
      activeObj.setPositionByOrigin(center, 'center', 'center');
      activeObj.setCoords();
    }

    canvas.requestRenderAll();
    setProperties((prev) => ({ ...prev, angle: nextAngle }));
    pushHistory('Straighten Image');
    socketService.sendCanvasUpdate(canvas.toObject(SERIALIZE_PROPERTIES as any), 'modify');
    setShowStraightenModal(false);
    showToast(`Straightened image by ${delta >= 0 ? '+' : ''}${delta.toFixed(1)}°`);
  }, [canvas, straightenAngle, straightenAutoCrop, pushHistory, showToast]);

  const handleOpenImageAdjustmentLab = useCallback(() => {
    if (!canvas) return;
    const activeObj = canvas.getActiveObject();
    if (!activeObj) {
      showToast('Select an object or image first');
      return;
    }
    try {
      setAdjPreviewUrl(activeObj.toDataURL({ format: 'png' }));
    } catch {
      setAdjPreviewUrl('');
    }
    setAdjShowOriginal(false);
    setAdjTemperature(0);
    setAdjTint(0);
    setAdjSaturation(0);
    setAdjBrightness(0);
    setAdjContrast(0);
    setAdjVibrance(0);
    setAdjGamma(1.0);
    setShowAdjLabModal(true);
  }, [canvas]);

  const handleApplyImageAdjustmentLab = useCallback(async () => {
    if (!canvas) return;
    const activeObj = canvas.getActiveObject();
    if (!activeObj) return;

    const buildFilters = () => {
      const list: any[] = [];
      if (adjBrightness !== 0) {
        list.push(new fabric.filters.Brightness({ brightness: adjBrightness / 100 }));
      }
      if (adjContrast !== 0) {
        list.push(new fabric.filters.Contrast({ contrast: adjContrast / 100 }));
      }
      if (adjSaturation !== 0) {
        list.push(new fabric.filters.Saturation({ saturation: adjSaturation / 100 }));
      }
      if (adjVibrance !== 0) {
        list.push(new fabric.filters.Vibrance({ vibrance: adjVibrance / 100 }));
      }
      if (Math.abs(adjGamma - 1.0) > 0.02) {
        const g = Math.max(0.2, Math.min(2.2, adjGamma));
        list.push(new fabric.filters.Gamma({ gamma: [g, g, g] }));
      }
      if (adjTemperature !== 0 || adjTint !== 0) {
        const t = adjTemperature / 250;
        const gShift = adjTint / 250;
        list.push(
          new fabric.filters.ColorMatrix({
            matrix: [
              1 + t, 0, 0, 0, 0,
              0, 1 + gShift, 0, 0, 0,
              0, 0, 1 - t, 0, 0,
              0, 0, 0, 1, 0,
            ],
            colorsOnly: true,
          })
        );
      }
      return list;
    };

    try {
      let targetImg: fabric.FabricImage;
      if (activeObj.type === 'image') {
        targetImg = activeObj as fabric.FabricImage;
      } else {
        const { dataUrl, bounds } = await rasterizeObjectToDataUrl(activeObj, 150, 'rgb', true);
        targetImg = await fabric.FabricImage.fromURL(dataUrl);
        targetImg.set({
          left: bounds.left,
          top: bounds.top,
          scaleX: bounds.width / Math.max(1, targetImg.width || 1),
          scaleY: bounds.height / Math.max(1, targetImg.height || 1),
        });
        ensureObjectId(targetImg, 'Adjusted Bitmap');
        if (activeObj.type === 'activeselection') {
          (activeObj as fabric.ActiveSelection).forEachObject((o) => canvas.remove(o));
        } else {
          canvas.remove(activeObj);
        }
        canvas.discardActiveObject();
        canvas.add(targetImg);
        canvas.setActiveObject(targetImg);
        setSelectedObject(targetImg);
      }

      targetImg.filters = buildFilters();
      targetImg.applyFilters();
      canvas.requestRenderAll();
      setHasCanvasObjects(canvas.getObjects().length > 0);
      pushHistory('Image Adjustment Lab');
      socketService.sendCanvasUpdate(canvas.toObject(SERIALIZE_PROPERTIES as any), 'modify');
      setShowAdjLabModal(false);
      showToast('Applied Image Adjustment Lab settings');
    } catch (err) {
      console.error('Image Adjustment Lab failed', err);
      showToast('Failed to apply image adjustments');
    }
  }, [
    canvas,
    adjBrightness,
    adjContrast,
    adjSaturation,
    adjVibrance,
    adjGamma,
    adjTemperature,
    adjTint,
    rasterizeObjectToDataUrl,
    pushHistory,
    showToast,
  ]);

  const handleBitmapGrayscale = useCallback(() => {
    if (!canvas) return;
    const activeObj = canvas.getActiveObject();
    if (!activeObj) return;
    if (activeObj.type === 'image') {
      const img = activeObj as fabric.FabricImage;
      img.filters = [...(img.filters || []), new fabric.filters.Grayscale()];
      img.applyFilters();
      canvas.requestRenderAll();
      pushHistory('Grayscale');
      showToast('Applied Grayscale filter');
    } else {
      activeObj.set('fill', '#475569');
      canvas.requestRenderAll();
      pushHistory('Grayscale');
      showToast('Applied Grayscale tone');
    }
  }, [canvas, pushHistory, showToast]);

  const handleBitmapInvert = useCallback(() => {
    if (!canvas) return;
    const activeObj = canvas.getActiveObject();
    if (!activeObj) return;
    if (activeObj.type === 'image') {
      const img = activeObj as fabric.FabricImage;
      img.filters = [...(img.filters || []), new fabric.filters.Invert()];
      img.applyFilters();
      canvas.requestRenderAll();
      pushHistory('Invert Colors');
      showToast('Inverted bitmap colors');
    } else {
      const cur = typeof activeObj.fill === 'string' ? activeObj.fill : '#000000';
      const inv = cur.toLowerCase() === '#000000' ? '#ffffff' : '#000000';
      activeObj.set('fill', inv);
      canvas.requestRenderAll();
      pushHistory('Invert Colors');
      showToast('Inverted object color');
    }
  }, [canvas, pushHistory, showToast]);

  const handleBitmapCmykSeparation = useCallback(async () => {
    if (!canvas) return;
    const activeObj = canvas.getActiveObject();
    if (!activeObj) {
      showToast('Select a bitmap image first for CMYK separation');
      return;
    }

    try {
      const sourceLabel = getObjectLabel(activeObj) || 'Bitmap';
      const result = await separateObjectToCmykPlates(activeObj);

      const [cImg, mImg, yImg, kImg] = await Promise.all([
        fabric.FabricImage.fromURL(result.cyanDataUrl),
        fabric.FabricImage.fromURL(result.magentaDataUrl),
        fabric.FabricImage.fromURL(result.yellowDataUrl),
        fabric.FabricImage.fromURL(result.blackDataUrl),
      ]);

      // Preserve the existing page completely untouched before switching to the new page
      pageCanvasesRef.current[activePageIndex] = JSON.stringify(
        canvas.toObject(SERIALIZE_PROPERTIES as any)
      );

      const nextIdx = pages.length;
      const cleanName = sourceLabel.replace(/\s+/g, ' ').trim().slice(0, 18) || 'Bitmap';
      const newPage: PageConfig = {
        ...pageConfig,
        name: `CMYK - ${cleanName}`,
      };

      canvas.discardActiveObject();
      canvas.clear();

      const pageW = Math.max(200, pageConfig.width || 794);
      const pageH = Math.max(200, pageConfig.height || 1123);
      const margin = Math.max(24, Math.min(pageW, pageH) * 0.055);
      const headerHeight = 32;
      const gapX = 24;
      const gapY = 34;
      const labelBand = 22;

      const cellW = Math.max(40, (pageW - margin * 2 - gapX) / 2);
      const cellH = Math.max(40, (pageH - margin * 2 - headerHeight - gapY) / 2 - labelBand);

      const headerTitle = new fabric.IText(`CMYK SEPARATION — ${sourceLabel.toUpperCase()}`, {
        left: margin,
        top: margin * 0.65,
        fontSize: 13,
        fontWeight: 'bold',
        fontFamily: 'Inter, Arial, sans-serif',
        fill: '#1e293b',
      });
      ensureObjectId(headerTitle, 'CMYK Sheet Header');
      canvas.add(headerTitle);

      const plates: {
        img: fabric.FabricImage;
        title: string;
        swatchColor: string;
        textColor: string;
        objName: string;
        col: number;
        row: number;
      }[] = [
        {
          img: cImg,
          title: `C — Cyan (${result.coverage.c}%)`,
          swatchColor: '#00aeef',
          textColor: '#0284c7',
          objName: 'Cyan Plate (C)',
          col: 0,
          row: 0,
        },
        {
          img: mImg,
          title: `M — Magenta (${result.coverage.m}%)`,
          swatchColor: '#ec008c',
          textColor: '#be185d',
          objName: 'Magenta Plate (M)',
          col: 1,
          row: 0,
        },
        {
          img: yImg,
          title: `Y — Yellow (${result.coverage.y}%)`,
          swatchColor: '#fff200',
          textColor: '#a16207',
          objName: 'Yellow Plate (Y)',
          col: 0,
          row: 1,
        },
        {
          img: kImg,
          title: `K — Black (${result.coverage.k}%)`,
          swatchColor: '#111827',
          textColor: '#111827',
          objName: 'Black Plate (K)',
          col: 1,
          row: 1,
        },
      ];

      for (const p of plates) {
        const cellX = margin + p.col * (cellW + gapX);
        const cellY = margin + headerHeight + p.row * (cellH + labelBand + gapY);

        const natW = Math.max(1, p.img.width || result.width);
        const natH = Math.max(1, p.img.height || result.height);
        const scale = Math.min(cellW / natW, cellH / natH);
        const drawW = natW * scale;
        const drawH = natH * scale;
        const imgLeft = cellX + (cellW - drawW) / 2;
        const imgTop = cellY + labelBand + (cellH - drawH) / 2;

        const swatch = new fabric.Rect({
          left: cellX,
          top: cellY + 3,
          width: 11,
          height: 11,
          rx: 2,
          ry: 2,
          fill: p.swatchColor,
          stroke: '#64748b',
          strokeWidth: 0.6,
        });
        ensureObjectId(swatch, `${p.objName} Swatch`);

        const label = new fabric.IText(p.title, {
          left: cellX + 16,
          top: cellY + 2,
          fontSize: 11,
          fontWeight: 'bold',
          fontFamily: 'Inter, Arial, sans-serif',
          fill: p.textColor,
        });
        ensureObjectId(label, `${p.objName} Label`);

        p.img.set({
          left: imgLeft,
          top: imgTop,
          scaleX: scale,
          scaleY: scale,
          globalCompositeOperation: 'multiply',
        });
        ensureObjectId(p.img, p.objName);

        canvas.add(swatch, label, p.img);
      }

      canvas.requestRenderAll();
      pageCanvasesRef.current[nextIdx] = JSON.stringify(
        canvas.toObject(SERIALIZE_PROPERTIES as any)
      );

      setPages((prev) => [...prev, newPage]);
      setActivePageIndex(nextIdx);
      setSelectedObject(null);
      setHasCanvasObjects(true);
      pushHistory('CMYK Separation (New Page)');
      showToast('CMYK separated (Cyan, Magenta, Yellow, Black) on new page');
    } catch (err) {
      console.error('CMYK separation failed', err);
      showToast('Failed to separate CMYK channels from selected object');
    }
  }, [canvas, activePageIndex, pages.length, pageConfig, pushHistory, showToast]);

  const recordRecentFile = useCallback((name: string, serializedCanvas?: string) => {
    const entry = {
      name,
      savedAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      data: serializedCanvas,
    };
    setRecentFiles((prev) => {
      const next = [entry, ...prev.filter((r) => r.name !== name)].slice(0, 10);
      // Persist cleanly up to 10 entries; if quota exceeded, strip heavy canvas JSON from oldest entries first
      let toStore = next;
      for (let trimFrom = next.length - 1; trimFrom >= 0; trimFrom--) {
        try {
          localStorage.setItem('nuradraw_recent_files', JSON.stringify(toStore));
          break;
        } catch {
          toStore = toStore.map((item, i) => (i >= trimFrom ? { name: item.name, savedAt: item.savedAt } : item));
        }
      }
      return next;
    });
  }, []);

  const handleClearRecentFiles = useCallback(() => {
    setRecentFiles([]);
    try {
      localStorage.removeItem('nuradraw_recent_files');
    } catch {}
    showToast('Cleared recent saved files list');
  }, [showToast]);

  const openProjectFileObject = useCallback(
    async (file: File) => {
      if (!canvas) return;
      const success = await importFromJSON(file, canvas, (loadedConfig, fullMeta) => {
        if (fullMeta?.pages && fullMeta.pages.length > 0) {
          pageCanvasesRef.current = fullMeta.pageCanvases || {};
          setPages(fullMeta.pages);
          setActivePageIndex(fullMeta.activePageIndex ?? 0);
        } else {
          pageCanvasesRef.current = {};
          setPages([loadedConfig]);
          setActivePageIndex(0);
        }
        const loadedParam = fullMeta?.parametricState || EMPTY_PARAMETRIC_STATE;
        parametricStateRef.current = loadedParam;
        setParametricState(loadedParam);
      });
      if (success) {
        delete (canvas as any).__lastCdrSourceKind;
        delete (canvas as any).__lastCdrError;
        renameActiveDocTab(file.name);
        const json = JSON.stringify(canvas.toObject(SERIALIZE_PROPERTIES as any));
        lastSavedSnapshotRef.current = json;
        setIsDirty(false);
        setHasCanvasObjects(canvas.getObjects().length > 0);
        recordRecentFile(file.name, json);
        pushHistory();
        socketService.sendCanvasUpdate(canvas.toJSON(), 'sync');
        setShowWelcomeScreen(false);
        setShow3DModelingTab(false);
        showToast(`Opened "${file.name}"`);
      } else {
        const cdrErr = (canvas as any).__lastCdrError as string | undefined;
        delete (canvas as any).__lastCdrError;
        showToast(cdrErr || `Could not open "${file.name}" — unsupported or corrupted format`);
      }
    },
    [canvas, renameActiveDocTab, recordRecentFile, pushHistory, showToast]
  );

  useEffect(() => {
    if (!canvas) return;
    return registerDesktopFileOpenHandler((file) => {
      void openProjectFileObject(file);
    });
  }, [canvas, openProjectFileObject]);

  // Open project file (.ndr / .nuradraw / .json / .svg / .cdr / .cmx)
  const handleOpenJSONFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !canvas) return;
    await openProjectFileObject(file);
    e.target.value = '';
  };

  const queuePendingImportObject = useCallback(
    (obj: fabric.FabricObject, fileName: string, kind: 'image' | 'svg' | 'vector') => {
      obj.set({ originX: 'left', originY: 'top', left: 0, top: 0 });
      obj.setCoords();
      disableObjectCaching(obj);
      const br = obj.getBoundingRect();
      const origWidth = Math.max(1, br.width || (obj.width || 100) * Math.abs(obj.scaleX || 1));
      const origHeight = Math.max(1, br.height || (obj.height || 100) * Math.abs(obj.scaleY || 1));
      const item: PendingImportItem = {
        id: `imp-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        fileName,
        kind,
        origWidth,
        origHeight,
        baseScaleX: obj.scaleX || 1,
        baseScaleY: obj.scaleY || 1,
        object: obj,
      };
      setPendingImport(item);
      showToast(
        `Ready to import "${fileName}" (${Math.round(origWidth)}×${Math.round(origHeight)}): Drag a window to size, or double-click for original size`
      );
    },
    [showToast]
  );

  const handlePlacePendingImport = useCallback(
    (spec: ImportPlacementSpec) => {
      const current = pendingImportRef.current;
      if (!current || !canvas) return;
      const obj = current.object as fabric.FabricObject;

      let scaleX = current.baseScaleX;
      let scaleY = current.baseScaleY;
      if (spec.mode === 'window' && spec.width && spec.height) {
        scaleX = current.baseScaleX * (spec.width / Math.max(1, current.origWidth));
        scaleY = current.baseScaleY * (spec.height / Math.max(1, current.origHeight));
      }

      obj.set({
        originX: 'left',
        originY: 'top',
        scaleX,
        scaleY,
        left: spec.x,
        top: spec.y,
        selectable: true,
        evented: true,
      });
      obj.setCoords();
      const br = obj.getBoundingRect();
      if (Number.isFinite(br.left) && Number.isFinite(br.top)) {
        const dx = spec.x - br.left;
        const dy = spec.y - br.top;
        if (Math.abs(dx) > 0.01 || Math.abs(dy) > 0.01) {
          obj.set({
            left: (obj.left ?? spec.x) + dx,
            top: (obj.top ?? spec.y) + dy,
          });
          obj.setCoords();
        }
      }

      const finalBr = obj.getBoundingRect();
      if ((obj as any).__cdrImportWrapper && obj.type === 'group') {
        const grp = obj as fabric.Group;
        const children = grp.removeAll();
        children.forEach((child) => {
          disableObjectCaching(child);
          ensureObjectId(child, current.fileName);
          canvas.add(child);
        });
        if (children.length > 1) {
          const sel = new fabric.ActiveSelection(children, { canvas });
          canvas.setActiveObject(sel);
          setSelectedObject(sel);
        } else if (children[0]) {
          canvas.setActiveObject(children[0]);
          setSelectedObject(children[0]);
        }
      } else {
        disableObjectCaching(obj);
        ensureObjectId(obj, current.fileName);
        canvas.add(obj);
        canvas.setActiveObject(obj);
        setSelectedObject(obj);
      }
      setPendingImport(null);
      if (activeTool !== 'pick') {
        setActiveTool('pick');
      }
      canvas.requestRenderAll();
      pushHistory(`Import ${current.fileName}`);
      socketService.sendCanvasUpdate(canvas.toObject(SERIALIZE_PROPERTIES as any), 'add');
      showToast(`Imported "${current.fileName}" (${Math.round(finalBr.width)}×${Math.round(finalBr.height)} px)`);
    },
    [canvas, activeTool, pushHistory, showToast]
  );
  handlePlacePendingImportRef.current = handlePlacePendingImport;

  const handleCancelPendingImport = useCallback(() => {
    if (!pendingImportRef.current) return;
    setPendingImport(null);
    showToast('Import cancelled');
  }, [showToast]);

  const prepareImportFile = useCallback(
    async (file: File) => {
      if (!canvas) return;
      const lower = file.name.toLowerCase();

      try {
        if (await isPdfFile(file)) {
          const inspect = await inspectPdfFile(file, 1);
          if (inspect.errorMessage || inspect.numPages === 0) {
            showToast(inspect.errorMessage || `Could not read PDF "${file.name}"`);
            return;
          }
          setPdfImportPrompt({ file, inspect });
          return;
        }
        if (lower.endsWith('.svg')) {
          const svgText = await file.text();
          const result = await fabric.loadSVGFromString(svgText);
          const objs = (result.objects || []).filter(Boolean) as fabric.FabricObject[];
          if (objs.length > 0) {
            const group = objs.length === 1 ? objs[0] : fabric.util.groupSVGElements(objs, result.options);
            queuePendingImportObject(group, file.name, 'svg');
          } else {
            showToast(`No vector objects found in "${file.name}"`);
          }
        } else if (
          lower.endsWith('.cdr') ||
          lower.endsWith('.cmx') ||
          lower.endsWith('.ndr') ||
          lower.endsWith('.nuradraw') ||
          lower.endsWith('.json') ||
          lower.endsWith('.dwg') ||
          lower.endsWith('.dxf')
        ) {
          const extracted = await extractImportObjectFromFile(file, pageConfig.height);
          if (extracted) {
            queuePendingImportObject(extracted, file.name, 'vector');
          } else {
            const cdrErr = (file as any).__cdrError as string | undefined;
            if (cdrErr || lower.endsWith('.cdr') || lower.endsWith('.cmx')) {
              showToast(
                cdrErr || `Could not parse "${file.name}" into raw editable vector paths.`
              );
              return;
            }
            const ok = await importFromJSON(file, canvas, (loadedConfig, fullMeta) => {
              if (fullMeta?.pages && fullMeta.pages.length > 0) {
                pageCanvasesRef.current = fullMeta.pageCanvases || {};
                setPages(fullMeta.pages);
                setActivePageIndex(fullMeta.activePageIndex ?? 0);
              } else {
                pageCanvasesRef.current = {};
                setPages([loadedConfig]);
                setActivePageIndex(0);
              }
              if (fullMeta?.parametricState) {
                parametricStateRef.current = fullMeta.parametricState;
                setParametricState(fullMeta.parametricState);
              }
            });
            if (ok) {
              renameActiveDocTab(file.name);
              pushHistory();
              showToast(`Imported project "${file.name}"`);
            } else {
              showToast(`No importable objects found in "${file.name}"`);
            }
          }
        } else if (file.type.startsWith('image/') || /\.(png|jpe?g|gif|webp|bmp|ico|avif)$/i.test(lower)) {
          const dataUrl = await new Promise<string>((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => {
              if (typeof reader.result === 'string') resolve(reader.result);
              else reject(new Error('Failed to read image data'));
            };
            reader.onerror = () => reject(reader.error || new Error('File read error'));
            reader.readAsDataURL(file);
          });
          const img = await fabric.FabricImage.fromURL(dataUrl);
          queuePendingImportObject(img, file.name, 'image');
        } else {
          showToast(`Unsupported import file format: "${file.name}"`);
        }
      } catch (err) {
        console.error('Import failed', err);
        showToast('Failed to import selected file');
      }
    },
    [canvas, pageConfig.height, queuePendingImportObject, recordRecentFile, renameActiveDocTab, pushHistory, showToast]
  );

  const handleConfirmPdfImport = useCallback(
    async (opts: { mode: PdfImportMode; pageNumbers: number[]; dpi: number }) => {
      if (!pdfImportPrompt) return;
      setIsImportingPdf(true);
      try {
        const res = await extractPdfImportPlacementObject(pdfImportPrompt.file, opts);
        if (!res.object) {
          showToast(res.errorMessage || `Could not import "${pdfImportPrompt.file.name}"`);
          return;
        }
        const fileName = pdfImportPrompt.file.name;
        setPdfImportPrompt(null);
        setShowWelcomeScreen(false);
        setShow3DModelingTab(false);
        queuePendingImportObject(res.object, fileName, 'vector');
        if (res.usedFallbackBitmap && opts.mode === 'vector') {
          showToast(`Imported "${fileName}" as high-resolution page render (scanned/complex PDF)`);
        }
      } catch (err) {
        console.error('PDF import failed', err);
        showToast('Failed to import PDF file');
      } finally {
        setIsImportingPdf(false);
      }
    },
    [pdfImportPrompt, queuePendingImportObject, showToast]
  );

  prepareImportFileRef.current = prepareImportFile;

  // Import Image / SVG / NDR / Vector file into Interactive Import Placement mode
  const handleImportMediaFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    await prepareImportFile(file);
  };

  const handleSaveDocument = useCallback(() => {
    if (!canvas) return;
    if (groupEditStackRef.current.length > 0) handleExitGroupEdit(true);
    setExportDialogMode('save');
    setExportDefaultFormat('ndr');
    setShowExportModal(true);
  }, [canvas, handleExitGroupEdit]);

  const handleSaveAs = useCallback(() => {
    if (!canvas) return;
    if (groupEditStackRef.current.length > 0) handleExitGroupEdit(true);
    setExportDialogMode('save');
    setExportDefaultFormat('ndr');
    setShowExportModal(true);
  }, [canvas, handleExitGroupEdit]);

  handleSaveDocumentRef.current = handleSaveDocument;
  handleSaveAsRef.current = handleSaveAs;

  const handleSaveToCloud = useCallback(() => {
    if (!canvas) return;
    if (groupEditStackRef.current.length > 0) handleExitGroupEdit(true);
    const canvasData = canvas.toObject(SERIALIZE_PROPERTIES as any);
    const snapshot = JSON.stringify(canvasData);
    lastSavedSnapshotRef.current = snapshot;
    setIsDirty(false);
    const entry = {
      id: `cloud-${Date.now()}`,
      name: documentName || 'Untitled-1',
      savedAt: new Date().toLocaleString(),
      pageConfig,
      canvasData,
    };
    setCloudDocs((prev) => {
      const next = [entry, ...prev.filter((d) => d.name !== entry.name)].slice(0, 20);
      try {
        localStorage.setItem('nuradraw_cloud_docs', JSON.stringify(next));
      } catch {}
      return next;
    });
    recordRecentFile(entry.name, snapshot);
    socketService.sendCanvasUpdate(canvasData, 'sync');
    showToast(`Saved "${entry.name}" to Cloud Workspace`);
  }, [canvas, documentName, pageConfig, recordRecentFile, showToast, handleExitGroupEdit]);

  const handleSaveAsTemplate = useCallback(() => {
    if (!canvas) return;
    const tmpl = {
      id: `tmpl-${Date.now()}`,
      name: `${documentName || 'Custom'} Template`,
      pageConfig,
      canvasData: canvas.toObject(SERIALIZE_PROPERTIES as any),
    };
    setCustomTemplates((prev) => {
      const next = [tmpl, ...prev].slice(0, 12);
      try {
        localStorage.setItem('nuradraw_custom_templates', JSON.stringify(next));
      } catch {}
      return next;
    });
    showToast(`Saved "${tmpl.name}" to Templates`);
  }, [canvas, documentName, pageConfig, showToast]);

  const handleRevertDocument = useCallback(async () => {
    if (!canvas || !lastSavedSnapshotRef.current) return;
    try {
      const parsed = JSON.parse(lastSavedSnapshotRef.current);
      await canvas.loadFromJSON(parsed);
      canvas.discardActiveObject();
      canvas.requestRenderAll();
      setSelectedObject(null);
      setIsDirty(false);
      pushHistory();
      socketService.sendCanvasUpdate(parsed, 'sync');
      showToast('Reverted document to last saved state');
    } catch (e) {
      console.error('Revert failed', e);
    }
  }, [canvas, pushHistory, showToast]);

  const handleOpenRecent = useCallback(
    async (name: string) => {
      if (!canvas) return;
      const found = recentFiles.find((r) => r.name === name);
      if (found?.data) {
        try {
          const parsed = JSON.parse(found.data);
          await canvas.loadFromJSON(parsed);
          canvas.discardActiveObject();
          canvas.requestRenderAll();
          renameActiveDocTab(name);
          lastSavedSnapshotRef.current = found.data;
          setIsDirty(false);
          setHasCanvasObjects(canvas.getObjects().length > 0);
          setShowWelcomeScreen(false);
          setShow3DModelingTab(false);
          pushHistory();
          showToast(`Opened recent file "${name}"`);
        } catch {}
      } else {
        fileInputRef.current?.click();
      }
    },
    [canvas, recentFiles, pushHistory, renameActiveDocTab, showToast]
  );

  const handleAcquireImage = useCallback(
    async (source: 'file' | 'clipboard') => {
      if (source === 'file') {
        importInputRef.current?.click();
        return;
      }
      if (!canvas || !navigator.clipboard?.read) {
        showToast('Use Ctrl+V or Import... to place clipboard/local images');
        return;
      }
      try {
        const items = await navigator.clipboard.read();
        for (const item of items) {
          const imgType = item.types.find((t) => t.startsWith('image/'));
          if (imgType) {
            const blob = await item.getType(imgType);
            const url = URL.createObjectURL(blob);
            const img = await fabric.FabricImage.fromURL(url);
            queuePendingImportObject(img, 'Acquired Image', 'image');
            return;
          }
        }
        showToast('No image found in clipboard');
      } catch {
        showToast('Clipboard read blocked — use Ctrl+V or Import...');
      }
    },
    [canvas, queuePendingImportObject, showToast]
  );

  const handleQuickExport = useCallback(
    (format: 'ndr' | 'dwg' | 'svg' | 'pdf' | 'png' | 'json', scale = 2) => {
      if (!canvas) return;
      if (groupEditStackRef.current.length > 0) handleExitGroupEdit(true);
      const base = (documentName || 'design').replace(/\.[^/.]+$/, '');
      if (format === 'svg') exportAsSVG(canvas, pageConfig, `${base}.svg`);
      else if (format === 'pdf') exportAsPDF(canvas, pageConfig, `${base}.pdf`);
      else if (format === 'png') exportAsPNG(canvas, pageConfig, scale, `${base}.png`);
      else if (format === 'dwg') exportAsDWG(canvas, pageConfig, `${base}.dwg`);
      else {
        const json = JSON.stringify(canvas.toObject(SERIALIZE_PROPERTIES as any));
        exportAsNDR(canvas, pageConfig, `${base}.ndr`, {
          pages,
          activePageIndex,
          pageCanvases: { ...pageCanvasesRef.current, [activePageIndex]: json },
          serializeProps: SERIALIZE_PROPERTIES,
        });
      }
      showToast(`Exported ${base}.${format === 'json' || format === 'ndr' ? 'ndr' : format}`);
    },
    [canvas, documentName, pageConfig, pages, activePageIndex, showToast, handleExitGroupEdit]
  );

  const handleSendTo = useCallback(
    (target: 'desktop' | 'mail' | 'cloud') => {
      if (target === 'desktop') {
        handleQuickExport('json');
      } else if (target === 'mail') {
        navigator.clipboard?.writeText(window.location.href).catch(() => {});
        showToast('Collaboration link copied to clipboard for sharing');
      } else {
        handleSaveToCloud();
      }
    },
    [handleQuickExport, handleSaveToCloud, showToast]
  );

  const saveCurrentTabSnapshot = useCallback(
    (tabKey: string) => {
      if (!canvas) return;
      const activeJson = JSON.stringify(canvas.toObject(SERIALIZE_PROPERTIES as any));
      const updatedPageCanvases = {
        ...pageCanvasesRef.current,
        [activePageIndex]: activeJson,
      };
      pageCanvasesRef.current = updatedPageCanvases;
      docTabStatesRef.current[tabKey] = {
        documentName,
        pages: pages.map((p) => ({ ...p })),
        activePageIndex,
        pageCanvases: updatedPageCanvases,
        parametricState: parametricStateRef.current,
        activePageJson: activeJson,
      };
    },
    [canvas, activePageIndex, documentName, pages]
  );

  const restoreTabSnapshot = useCallback(
    async (tabKey: string) => {
      if (!canvas) return;
      const snap = docTabStatesRef.current[tabKey];
      canvas.discardActiveObject();
      if (!snap) {
        pageCanvasesRef.current = {};
        canvas.clear();
        canvas.requestRenderAll();
        setDocumentName(tabKey);
        setPages((prev) => [{ ...(prev[0] || pageConfig), name: 'Page 1' }]);
        setActivePageIndex(0);
        parametricStateRef.current = EMPTY_PARAMETRIC_STATE;
        setParametricState(EMPTY_PARAMETRIC_STATE);
        setSelectedObject(null);
        setHasCanvasObjects(false);
        return;
      }

      pageCanvasesRef.current = { ...snap.pageCanvases };
      const targetJson = snap.pageCanvases[snap.activePageIndex] || snap.activePageJson;
      if (targetJson) {
        try {
          await canvas.loadFromJSON(JSON.parse(targetJson));
          canvas.forEachObject((o) => disableObjectCaching(o));
        } catch {
          canvas.clear();
        }
      } else {
        canvas.clear();
      }
      canvas.requestRenderAll();
      setDocumentName(snap.documentName || tabKey);
      setPages(snap.pages.length > 0 ? snap.pages : [{ ...pageConfig, name: 'Page 1' }]);
      setActivePageIndex(snap.activePageIndex || 0);
      parametricStateRef.current = snap.parametricState || EMPTY_PARAMETRIC_STATE;
      setParametricState(snap.parametricState || EMPTY_PARAMETRIC_STATE);
      setSelectedObject(null);
      setHasCanvasObjects(canvas.getObjects().length > 0);
    },
    [canvas, pageConfig]
  );

  const buildImagePlaceholderGroup = (fieldName: string, w = 140, h = 140) => {
    const box = new fabric.Rect({
      left: 0,
      top: 0,
      width: w,
      height: h,
      fill: '#f1f5f9',
      stroke: '#0078d7',
      strokeWidth: 1.5,
      strokeDashArray: [6, 4],
      originX: 'center',
      originY: 'center',
    });
    const label = new fabric.FabricText(`<Image: ${fieldName}>`, {
      left: 0,
      top: 0,
      fontFamily: 'Montserrat',
      fontSize: 13,
      fill: '#0078d7',
      originX: 'center',
      originY: 'center',
    });
    const grp = new fabric.Group([box, label], {
      originX: 'center',
      originY: 'center',
    });
    (grp as any).printMergeField = fieldName;
    (grp as any).printMergeType = 'image';
    ensureObjectId(grp, `Image <${fieldName}>`);
    disableObjectCaching(grp);
    return grp;
  };

  const buildQrPlaceholderGroup = (fieldName: string, sizePx = 130) => {
    const built = buildQrFabricGroup({
      ...DEFAULT_QR_CONFIG,
      dataType: 'text',
      text: `<${fieldName}>`,
      sizePx,
    });
    if (!built) return null;
    const { group } = built;
    (group as any).printMergeField = fieldName;
    (group as any).printMergeType = 'qr';
    ensureObjectId(group, `QR <${fieldName}>`);
    disableObjectCaching(group);
    return group;
  };

  const handleInsertPrintMergeField = useCallback(
    (fieldName: string, fieldType: PrintMergeFieldType = 'text') => {
      if (!canvas || !fieldName.trim()) return;
      const cleanField = fieldName.trim();
      const token = `<${cleanField}>`;
      const activeObj = canvas.getActiveObject() as any;

      if (fieldType === 'text' && activeObj && activeObj.isEditing && typeof activeObj.insertChars === 'function') {
        const start = typeof activeObj.selectionStart === 'number' ? activeObj.selectionStart : (activeObj.text || '').length;
        const end = typeof activeObj.selectionEnd === 'number' ? activeObj.selectionEnd : start;
        activeObj.insertChars(token, undefined, start, end);
        canvas.requestRenderAll();
        pushHistory(`Insert ${token}`);
        showToast(`Inserted ${token} at cursor`);
        return;
      }

      const existingCount = canvas
        .getObjects()
        .filter((o) => Boolean((o as any).printMergeField) || (typeof (o as any).text === 'string' && /<[^<>]+>/.test((o as any).text))).length;

      if (fieldType === 'image') {
        const grp = buildImagePlaceholderGroup(cleanField, 150, 150);
        grp.set({
          left: Math.round(pageConfig.width * 0.5) + (existingCount % 3) * 20,
          top: Math.round(pageConfig.height * 0.45) + (existingCount % 3) * 20,
        });
        grp.setCoords();
        canvas.add(grp);
        canvas.setActiveObject(grp);
        canvas.requestRenderAll();
        setSelectedObject(grp);
        setHasCanvasObjects(true);
        pushHistory(`Insert Image <${cleanField}>`);
        showToast(`Inserted Image merge frame <${cleanField}>`);
        return;
      }

      if (fieldType === 'qr') {
        const qrGrp = buildQrPlaceholderGroup(cleanField, 130);
        if (qrGrp) {
          qrGrp.set({
            left: Math.round(pageConfig.width * 0.5) + (existingCount % 3) * 20,
            top: Math.round(pageConfig.height * 0.45) + (existingCount % 3) * 20,
          });
          qrGrp.setCoords();
          canvas.add(qrGrp);
          canvas.setActiveObject(qrGrp);
          canvas.requestRenderAll();
          setSelectedObject(qrGrp);
          setHasCanvasObjects(true);
          pushHistory(`Insert QR <${cleanField}>`);
          showToast(`Inserted QR merge code <${cleanField}>`);
        }
        return;
      }

      const fieldText = new fabric.IText(token, {
        left: Math.round(pageConfig.width * 0.25) + (existingCount % 4) * 18,
        top: Math.round(pageConfig.height * 0.25) + existingCount * 34,
        fontFamily: properties.fontFamily || 'Montserrat',
        fontSize: properties.fontSize || 24,
        fill: currentFill && currentFill !== 'transparent' ? currentFill : '#000000',
        textAlign: properties.textAlign || 'left',
      });
      (fieldText as any).printMergeField = cleanField;
      (fieldText as any).printMergeType = 'text';
      ensureObjectId(fieldText, `Field ${token}`);
      disableObjectCaching(fieldText);
      canvas.add(fieldText);
      canvas.setActiveObject(fieldText);
      canvas.requestRenderAll();
      setSelectedObject(fieldText);
      setHasCanvasObjects(true);
      pushHistory(`Insert ${token}`);
      showToast(`Inserted ${token} placeholder onto canvas`);
    },
    [canvas, pageConfig.width, pageConfig.height, properties.fontFamily, properties.fontSize, properties.textAlign, currentFill, pushHistory, showToast]
  );

  const handleUpdatePrintMergeField = useCallback(
    (fieldName: string, fieldType: PrintMergeFieldType = 'text') => {
      if (!canvas || !fieldName.trim()) return;
      const cleanField = fieldName.trim();
      const activeObj = canvas.getActiveObject() as any;
      if (!activeObj) {
        showToast('Select a text or merge field object on the canvas first');
        return;
      }

      const isText =
        activeObj.type === 'i-text' || activeObj.type === 'text' || activeObj.type === 'textbox';

      if (fieldType === 'text' && isText) {
        if (activeObj.isEditing && typeof activeObj.exitEditing === 'function') {
          activeObj.exitEditing();
        }
        activeObj.setCoords();
        const beforeBr = activeObj.getBoundingRect();
        const beforeCenterX = beforeBr.left + beforeBr.width * 0.5;
        const beforeRightX = beforeBr.left + beforeBr.width;
        const beforeLeftX = beforeBr.left;
        const textAlign: string = activeObj.textAlign || 'left';

        activeObj.set({
          text: `<${cleanField}>`,
          printMergeField: cleanField,
          printMergeType: 'text',
        });
        if (typeof activeObj.initDimensions === 'function') {
          activeObj.initDimensions();
        }
        activeObj.setCoords();

        if (activeObj.type !== 'textbox') {
          const afterBr = activeObj.getBoundingRect();
          let dx = 0;
          if (textAlign === 'center') dx = beforeCenterX - (afterBr.left + afterBr.width * 0.5);
          else if (textAlign === 'right') dx = beforeRightX - (afterBr.left + afterBr.width);
          else dx = beforeLeftX - afterBr.left;
          if (Math.abs(dx) > 0.01) {
            activeObj.set('left', (activeObj.left || 0) + dx);
            activeObj.setCoords();
          }
        }
        canvas.requestRenderAll();
        setSelectedObject(activeObj);
        pushHistory(`Update Field <${cleanField}>`);
        showToast(`Replaced selected text with <${cleanField}>`);
        return;
      }

      // Replace selected object with Image or QR placeholder at the same center & size
      activeObj.setCoords();
      const br = activeObj.getBoundingRect();
      const cx = br.left + br.width * 0.5;
      const cy = br.top + br.height * 0.5;
      const objIdx = canvas.getObjects().indexOf(activeObj);

      if (fieldType === 'image') {
        const grp = buildImagePlaceholderGroup(cleanField, Math.max(48, Math.round(br.width)), Math.max(48, Math.round(br.height)));
        grp.set({ left: cx, top: cy, angle: activeObj.angle || 0 });
        grp.setCoords();
        canvas.discardActiveObject();
        canvas.remove(activeObj);
        if (objIdx >= 0) canvas.insertAt(objIdx, grp);
        else canvas.add(grp);
        canvas.setActiveObject(grp);
        canvas.requestRenderAll();
        setSelectedObject(grp);
        pushHistory(`Update Image Field <${cleanField}>`);
        showToast(`Updated object to Image merge field <${cleanField}>`);
        return;
      }

      if (fieldType === 'qr') {
        const qrGrp = buildQrPlaceholderGroup(cleanField, Math.max(60, Math.round(Math.min(br.width, br.height))));
        if (qrGrp) {
          qrGrp.set({ left: cx, top: cy, angle: activeObj.angle || 0 });
          qrGrp.setCoords();
          canvas.discardActiveObject();
          canvas.remove(activeObj);
          if (objIdx >= 0) canvas.insertAt(objIdx, qrGrp);
          else canvas.add(qrGrp);
          canvas.setActiveObject(qrGrp);
          canvas.requestRenderAll();
          setSelectedObject(qrGrp);
          pushHistory(`Update QR Field <${cleanField}>`);
          showToast(`Updated object to QR merge field <${cleanField}>`);
        }
      }
    },
    [canvas, pushHistory, showToast]
  );

  const handleMergeToNewDocument = useCallback(async () => {
    if (!canvas) return;
    if (!printMergeDataset || printMergeDataset.fields.length === 0) {
      setShowPrintMergeToolbar(true);
      setShowPrintMergeWizard(true);
      showToast('Load a CSV data source first using the Print Merge Wizard');
      return;
    }
    const activeRecords = getActiveMergeRecords(printMergeDataset);
    if (activeRecords.length === 0) {
      showToast('Select at least one record in the Print Merge Wizard');
      setShowPrintMergeWizard(true);
      return;
    }

    const placedCount = countPrintMergeFieldsOnCanvas(canvas.getObjects(), printMergeDataset.fields);
    if (placedCount === 0) {
      setShowPrintMergeToolbar(true);
      showToast('Place at least one field first (Insert Field or select text & Update Field)');
      return;
    }

    if (groupEditStackRef.current.length > 0) handleExitGroupEdit(true);
    setIsPrintMerging(true);
    try {
      const mergedJsons = await generateMergedPagesJson(
        canvas,
        printMergeDataset,
        SERIALIZE_PROPERTIES,
        pageConfig
      );
      if (mergedJsons.length === 0) {
        showToast('No merged pages generated');
        return;
      }

      saveCurrentTabSnapshot(activeDocTab);

      let suffix = 1;
      let newTabName = `PrintMerge-${suffix}`;
      while (docTabs.includes(newTabName)) {
        suffix++;
        newTabName = `PrintMerge-${suffix}`;
      }

      const mergedPages: PageConfig[] = mergedJsons.map((_, idx) => ({
        ...pageConfig,
        name: `Page ${idx + 1}`,
      }));

      const nextPageCanvases: Record<number, string> = {};
      mergedJsons.forEach((jsonStr, idx) => {
        nextPageCanvases[idx] = jsonStr;
      });
      pageCanvasesRef.current = nextPageCanvases;

      canvas.discardActiveObject();
      await canvas.loadFromJSON(JSON.parse(mergedJsons[0]));
      canvas.set('backgroundColor', 'transparent');
      canvas.forEachObject((o) => {
        disableObjectCaching(o);
        o.setCoords();
      });
      canvas.requestRenderAll();

      docTabStatesRef.current[newTabName] = {
        documentName: newTabName,
        pages: mergedPages,
        activePageIndex: 0,
        pageCanvases: nextPageCanvases,
        parametricState: EMPTY_PARAMETRIC_STATE,
        activePageJson: mergedJsons[0],
      };

      setDocTabs((prev) => [...prev, newTabName]);
      setActiveDocTab(newTabName);
      setDocumentName(newTabName);
      setPages(mergedPages);
      setActivePageIndex(0);
      parametricStateRef.current = EMPTY_PARAMETRIC_STATE;
      setParametricState(EMPTY_PARAMETRIC_STATE);
      setSelectedObject(null);
      setHasCanvasObjects(canvas.getObjects().length > 0);
      setShowWelcomeScreen(false);
      setShow3DModelingTab(false);
      setIsDirty(true);
      showToast(`Merged ${mergedJsons.length} records into "${newTabName}" (${mergedJsons.length} pages)`);
    } catch {
      showToast('Could not complete Merge to New Document');
    } finally {
      setIsPrintMerging(false);
    }
  }, [
    canvas,
    printMergeDataset,
    pageConfig,
    activeDocTab,
    docTabs,
    saveCurrentTabSnapshot,
    handleExitGroupEdit,
    showToast,
  ]);

  const handlePerformPrintMerge = useCallback(async () => {
    if (!canvas) return;
    if (!printMergeDataset || printMergeDataset.fields.length === 0) {
      setShowPrintMergeToolbar(true);
      setShowPrintMergeWizard(true);
      showToast('Load a CSV data source first using the Print Merge Wizard');
      return;
    }
    const activeRecords = getActiveMergeRecords(printMergeDataset);
    if (activeRecords.length === 0) {
      showToast('Select at least one record in the Print Merge Wizard');
      setShowPrintMergeWizard(true);
      return;
    }

    const placedCount = countPrintMergeFieldsOnCanvas(canvas.getObjects(), printMergeDataset.fields);
    if (placedCount === 0) {
      setShowPrintMergeToolbar(true);
      showToast('Place at least one field first (Insert Field or select text & Update Field)');
      return;
    }

    if (groupEditStackRef.current.length > 0) handleExitGroupEdit(true);
    setIsPrintMerging(true);
    try {
      const mergedJsons = await generateMergedPagesJson(
        canvas,
        printMergeDataset,
        SERIALIZE_PROPERTIES,
        pageConfig
      );
      const maxDim = Math.max(pageConfig.width, pageConfig.height);
      const printMult = maxDim > 4000 ? 1 : maxDim > 2200 ? 1.5 : 2.5;
      const urls = await renderPageJsonsToDataUrls(mergedJsons, pageConfig, printMult);
      if (urls.length === 0) return;
      setPrintPreviewImages(urls);
      setShowPrintDialogModal(true);
      showToast(`Prepared ${urls.length} merged pages for Print`);
    } catch {
      showToast('Failed to prepare merged print pages');
    } finally {
      setIsPrintMerging(false);
    }
  }, [canvas, printMergeDataset, pageConfig, handleExitGroupEdit, showToast]);

  const handlePrintMerge = useCallback(
    (action: 'create_load' | 'edit' | 'merge_new_doc' | 'perform' | 'insert_field' | 'toggle_toolbar') => {
      if (action === 'create_load' || action === 'edit') {
        setShowPrintMergeWizard(true);
        return;
      }
      if (action === 'toggle_toolbar') {
        setShowPrintMergeToolbar((prev) => !prev);
        return;
      }
      if (action === 'insert_field') {
        setShowPrintMergeToolbar(true);
        if (!printMergeDataset || printMergeDataset.fields.length === 0) {
          setShowPrintMergeWizard(true);
          showToast('Create or load a Print Merge CSV file first');
          return;
        }
        handleInsertPrintMergeField(printMergeDataset.fields[0], 'text');
        return;
      }
      if (action === 'merge_new_doc') {
        void handleMergeToNewDocument();
        return;
      }
      if (action === 'perform') {
        void handlePerformPrintMerge();
      }
    },
    [printMergeDataset, handleInsertPrintMergeField, handleMergeToNewDocument, handlePerformPrintMerge, showToast]
  );

  const handleOpenPrintPreview = useCallback(async () => {
    if (!canvas) return;
    if (groupEditStackRef.current.length > 0) handleExitGroupEdit(true);

    const activeObj = canvas.getActiveObject() as any;
    if (activeObj && activeObj.isEditing && typeof activeObj.exitEditing === 'function') {
      activeObj.exitEditing();
      canvas.requestRenderAll();
    }

    const activeJson = JSON.stringify(canvas.toObject(SERIALIZE_PROPERTIES as any));
    pageCanvasesRef.current[activePageIndex] = activeJson;

    const maxDim = Math.max(pageConfig.width, pageConfig.height);
    const printMult = maxDim > 4000 ? 1 : maxDim > 2200 ? 1.5 : 2.5;

    if (pages.length <= 1) {
      const url = renderLiveCanvasToPageDataUrl(canvas, pageConfig, printMult);
      setPrintPreviewImages([url]);
      setShowPrintDialogModal(true);
      return;
    }

    const emptyPageJson = JSON.stringify({ version: '7.0.0', objects: [] });
    const allJsons = pages.map((_, idx) => pageCanvasesRef.current[idx] || emptyPageJson);
    const urls = await renderPageJsonsToDataUrls(allJsons, pages, printMult);
    urls[activePageIndex] = renderLiveCanvasToPageDataUrl(
      canvas,
      pages[activePageIndex] || pageConfig,
      printMult
    );
    setPrintPreviewImages(urls);
    setShowPrintDialogModal(true);
  }, [canvas, activePageIndex, pages, pageConfig, handleExitGroupEdit]);

  handleOpenPrintPreviewRef.current = () => {
    void handleOpenPrintPreview();
  };

  const handleOpenPrintDialog = useCallback(async () => {
    if (!canvas) return;
    if (groupEditStackRef.current.length > 0) handleExitGroupEdit(true);

    const activeObj = canvas.getActiveObject() as any;
    if (activeObj && activeObj.isEditing && typeof activeObj.exitEditing === 'function') {
      activeObj.exitEditing();
      canvas.requestRenderAll();
    }

    // Capture selected object standalone image for "Selection" print range option
    if (activeObj && typeof activeObj.toCanvasElement === 'function') {
      try {
        const rect = activeObj.getBoundingRect();
        const maxDim = Math.max(rect.width || 1, rect.height || 1, 1);
        const mult = Math.min(3, Math.max(0.5, 1200 / maxDim));
        const selCanvas = activeObj.toCanvasElement({ multiplier: mult });
        setPrintSelectionImage(selCanvas.toDataURL('image/png'));
      } catch {
        setPrintSelectionImage(null);
      }
    } else {
      setPrintSelectionImage(null);
    }

    const activeJson = JSON.stringify(canvas.toObject(SERIALIZE_PROPERTIES as any));
    pageCanvasesRef.current[activePageIndex] = activeJson;

    const maxDim = Math.max(pageConfig.width, pageConfig.height);
    const printMult = maxDim > 4000 ? 1 : maxDim > 2200 ? 1.5 : 2.5;

    if (pages.length <= 1) {
      const url = renderLiveCanvasToPageDataUrl(canvas, pageConfig, printMult);
      setPrintPreviewImages([url]);
      setShowPrintDialogModal(true);
      return;
    }

    const emptyPageJson = JSON.stringify({ version: '7.0.0', objects: [] });
    const allJsons = pages.map((_, idx) => pageCanvasesRef.current[idx] || emptyPageJson);
    const urls = await renderPageJsonsToDataUrls(allJsons, pages, printMult);
    urls[activePageIndex] = renderLiveCanvasToPageDataUrl(
      canvas,
      pages[activePageIndex] || pageConfig,
      printMult
    );
    setPrintPreviewImages(urls);
    setShowPrintDialogModal(true);
  }, [canvas, activePageIndex, pages, pageConfig, handleExitGroupEdit]);

  handleOpenPrintDialogRef.current = () => {
    void handleOpenPrintDialog();
  };

  const handleCloseDocument = useCallback(() => {
    groupEditStackRef.current = [];
    setGroupEditStack([]);
    if (docTabs.length > 1) {
      const remaining = docTabs.filter((t) => t !== activeDocTab);
      delete docTabStatesRef.current[activeDocTab];
      docTabsRef.current = remaining;
      activeDocTabRef.current = remaining[0];
      setDocTabs(remaining);
      setActiveDocTab(remaining[0]);
      void restoreTabSnapshot(remaining[0]);
    } else {
      delete docTabStatesRef.current[activeDocTab];
      pageCanvasesRef.current = {};
      if (canvas) {
        canvas.discardActiveObject();
        canvas.clear();
        canvas.renderAll();
      }
      setSelectedObject(null);
      setHasCanvasObjects(false);
      setIsDirty(false);
      parametricStateRef.current = EMPTY_PARAMETRIC_STATE;
      setParametricState(EMPTY_PARAMETRIC_STATE);
      docTabsRef.current = [];
      activeDocTabRef.current = '';
      setDocTabs([]);
      setActiveDocTab('');
      setDocumentName('');
      setShow3DModelingTab(false);
      setShowWelcomeScreen(true);
    }
  }, [docTabs, activeDocTab, canvas, restoreTabSnapshot]);

  handleCloseDocumentRef.current = handleCloseDocument;

  const handleCloseAllDocuments = useCallback(() => {
    groupEditStackRef.current = [];
    setGroupEditStack([]);
    docTabStatesRef.current = {};
    pageCanvasesRef.current = {};
    if (canvas) {
      canvas.discardActiveObject();
      canvas.clear();
      canvas.renderAll();
      setSelectedObject(null);
      setHasCanvasObjects(false);
    }
    setIsDirty(false);
    parametricStateRef.current = EMPTY_PARAMETRIC_STATE;
    setParametricState(EMPTY_PARAMETRIC_STATE);
    setPages((prev) => [{ ...(prev[0] || pageConfig), name: 'Page 1' }]);
    setActivePageIndex(0);
    docTabsRef.current = [];
    activeDocTabRef.current = '';
    setDocTabs([]);
    setActiveDocTab('');
    setDocumentName('');
    setShow3DModelingTab(false);
    setShowWelcomeScreen(true);
  }, [canvas, pageConfig]);

  const handleNewDocument = () => {
    if (!canvas) return;
    if (activeDocTab) {
      saveCurrentTabSnapshot(activeDocTab);
    }
    const existingTabs = docTabsRef.current;
    let newIdx = existingTabs.length + 1;
    let newName = `Untitled-${newIdx}`;
    while (existingTabs.includes(newName)) {
      newIdx++;
      newName = `Untitled-${newIdx}`;
    }
    pageCanvasesRef.current = {};
    canvas.discardActiveObject();
    canvas.clear();
    canvas.requestRenderAll();
    const freshPages = [{ ...pageConfig, name: 'Page 1' }];
    setPages(freshPages);
    setActivePageIndex(0);
    setSelectedObject(null);
    setHasCanvasObjects(false);
    setIsDirty(false);
    parametricStateRef.current = EMPTY_PARAMETRIC_STATE;
    setParametricState(EMPTY_PARAMETRIC_STATE);
    const nextTabs = [...docTabsRef.current, newName];
    docTabsRef.current = nextTabs;
    activeDocTabRef.current = newName;
    setDocTabs(nextTabs);
    setActiveDocTab(newName);
    setDocumentName(newName);
    setShowWelcomeScreen(false);
    setShow3DModelingTab(false);
  };

  const handleSelectDocTab = (tab: string) => {
    setShowWelcomeScreen(false);
    setShow3DModelingTab(false);
    if (tab === activeDocTab) return;
    if (activeDocTab) {
      saveCurrentTabSnapshot(activeDocTab);
    }
    activeDocTabRef.current = tab;
    setActiveDocTab(tab);
    void restoreTabSnapshot(tab);
  };

  const handleCloseDocTab = (tab: string) => {
    delete docTabStatesRef.current[tab];
    if (docTabs.length > 1) {
      const remaining = docTabs.filter((t) => t !== tab);
      docTabsRef.current = remaining;
      setDocTabs(remaining);
      if (activeDocTab === tab) {
        activeDocTabRef.current = remaining[0];
        setActiveDocTab(remaining[0]);
        void restoreTabSnapshot(remaining[0]);
      }
    } else {
      pageCanvasesRef.current = {};
      if (canvas) {
        canvas.discardActiveObject();
        canvas.clear();
        canvas.renderAll();
      }
      setSelectedObject(null);
      setHasCanvasObjects(false);
      setIsDirty(false);
      parametricStateRef.current = EMPTY_PARAMETRIC_STATE;
      setParametricState(EMPTY_PARAMETRIC_STATE);
      docTabsRef.current = [];
      activeDocTabRef.current = '';
      setDocTabs([]);
      setActiveDocTab('');
      setDocumentName('');
      setShow3DModelingTab(false);
      setShowWelcomeScreen(true);
    }
  };

  const handleNewDocTab = () => {
    handleNewDocument();
  };

  const dispatch3DActionToStudio = useCallback(
    (
      action: 'open' | 'section' | 'primitive' | 'modifier' | 'material' | 'extrude_2d',
      payload?: string
    ) => {
      const handle = studio3DRef.current;
      if (!handle) return false;
      switch (action) {
        case 'section':
          if (payload === 'modeling') {
            setActive3DRibbonPopover('primitives');
          } else if (payload === 'modifiers') {
            setActive3DRibbonPopover('modifiers');
          } else if (payload === 'materials') {
            setActive3DRibbonPopover('materials');
          }
          break;
        case 'primitive':
          if (payload) handle.addPrimitive(payload as Primitive3DKind);
          setActive3DRibbonPopover(null);
          break;
        case 'modifier':
          if (payload) handle.addModifier(payload as ModifierType);
          setActive3DRibbonPopover('modifiers');
          break;
        case 'material':
          if (payload) handle.applyMaterialPreset(payload as MaterialPresetId);
          setActive3DRibbonPopover('materials');
          break;
        case 'extrude_2d':
          handle.extrudeFrom2D();
          setActive3DRibbonPopover(null);
          break;
        case 'open':
        default:
          setActive3DRibbonPopover(null);
          break;
      }
      return true;
    },
    []
  );

  useEffect(() => {
    if (!hasOpened3DTab || !pending3DActionRef.current) return;
    const queued = pending3DActionRef.current;
    const id = window.requestAnimationFrame(() => {
      if (dispatch3DActionToStudio(queued.action, queued.payload)) {
        pending3DActionRef.current = null;
      }
    });
    return () => window.cancelAnimationFrame(id);
  }, [hasOpened3DTab, show3DModelingTab, dispatch3DActionToStudio]);

  const handleOpen3DModeling = useCallback(() => {
    setIs3DTabOpen(true);
    setShowWelcomeScreen(false);
    setHasOpened3DTab(true);
    setShow3DModelingTab(true);
  }, []);

  const handleClose3DModeling = useCallback(() => {
    setIs3DTabOpen(false);
    setShow3DModelingTab(false);
    setActive3DRibbonPopover(null);
    if (docTabsRef.current.length === 0) {
      setShowWelcomeScreen(true);
    }
  }, []);

  const addItemTo3DTray = useCallback((item: Custom3DTrayItem) => {
    setTray3DItems((prev) => [item, ...prev].slice(0, 40));
    openOrFocusDocker('three_d_tray');
    showToast(`Added "${item.name}" to 3D Tray`);
  }, [openOrFocusDocker, showToast]);

  const handleAddSelectedTo3DTray = useCallback(() => {
    if (!canvas) {
      showToast('Select a 2D object first');
      return;
    }
    const active = canvas.getActiveObject();
    if (!active) {
      showToast('Select a 2D object to add to 3D Tray');
      return;
    }

    try {
      const rect = active.getBoundingRect();
      const maxDim = Math.max(rect.width || 1, rect.height || 1, 1);
      const maxSide = 768;
      const multiplier = Math.min(3, Math.max(0.25, maxSide / maxDim));
      const captured = active.toCanvasElement({ multiplier });

      let outCanvas = captured;
      if (captured.width > maxSide || captured.height > maxSide) {
        const scale = Math.min(maxSide / captured.width, maxSide / captured.height);
        const scaled = document.createElement('canvas');
        scaled.width = Math.max(1, Math.round(captured.width * scale));
        scaled.height = Math.max(1, Math.round(captured.height * scale));
        const sctx = scaled.getContext('2d');
        if (sctx) {
          sctx.drawImage(captured, 0, 0, scaled.width, scaled.height);
          outCanvas = scaled;
        }
      }

      const dataUrl = outCanvas.toDataURL('image/png');
      const rawName = String((active as any).name || (active as any).label || '').trim();
      const textSnippet =
        typeof (active as any).text === 'string'
          ? String((active as any).text).trim().replace(/\s+/g, ' ').slice(0, 20)
          : '';
      const defaultLabel =
        rawName ||
        textSnippet ||
        `${String(active.type || 'Design').replace(/^\w/, (c) => c.toUpperCase())} ${tray3DItems.length + 1}`;

      addItemTo3DTray({
        id: `tray3d_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        name: defaultLabel,
        dataUrl,
        width: outCanvas.width,
        height: outCanvas.height,
        createdAt: Date.now(),
      });
    } catch (err) {
      console.error('Failed to capture object for 3D Tray:', err);
      showToast('Could not add selected object to 3D Tray');
    }
  }, [canvas, tray3DItems.length, addItemTo3DTray, showToast]);

  const handleAddImageFileTo3DTray = useCallback(
    (file: File) => {
      if (!file || !file.type.startsWith('image/')) {
        showToast('Please drop an image file');
        return;
      }
      const reader = new FileReader();
      reader.onload = () => {
        const src = String(reader.result || '');
        if (!src) return;
        const img = new Image();
        img.onload = () => {
          const maxSide = 768;
          let w = img.naturalWidth || img.width || 256;
          let h = img.naturalHeight || img.height || 256;
          if (w > maxSide || h > maxSide) {
            const scale = Math.min(maxSide / w, maxSide / h);
            w = Math.max(1, Math.round(w * scale));
            h = Math.max(1, Math.round(h * scale));
          }
          const off = document.createElement('canvas');
          off.width = w;
          off.height = h;
          const ctx = off.getContext('2d');
          if (!ctx) return;
          ctx.drawImage(img, 0, 0, w, h);
          const cleanName = file.name.replace(/\.[^.]+$/, '').trim() || 'Image';
          addItemTo3DTray({
            id: `tray3d_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
            name: cleanName,
            dataUrl: off.toDataURL('image/png'),
            width: w,
            height: h,
            createdAt: Date.now(),
          });
        };
        img.src = src;
      };
      reader.readAsDataURL(file);
    },
    [addItemTo3DTray, showToast]
  );

  const handleApply3DTrayItem = useCallback(
    (item: Custom3DTrayItem) => {
      const handle = studio3DRef.current;
      if (show3DModelingTab && handle) {
        handle.applyCustomMaterial(item);
        showToast(`Applied "${item.name}" to 3D object`);
        return;
      }
      pendingCustomTrayItemRef.current = item;
      setIs3DTabOpen(true);
      setShowWelcomeScreen(false);
      setHasOpened3DTab(true);
      setShow3DModelingTab(true);
      showToast(`Applied "${item.name}" to 3D object`);
    },
    [show3DModelingTab, showToast]
  );

  useEffect(() => {
    if (!hasOpened3DTab || !show3DModelingTab || !pendingCustomTrayItemRef.current) return;
    const queued = pendingCustomTrayItemRef.current;
    const id = window.requestAnimationFrame(() => {
      if (studio3DRef.current) {
        studio3DRef.current.applyCustomMaterial(queued);
        pendingCustomTrayItemRef.current = null;
      }
    });
    return () => window.cancelAnimationFrame(id);
  }, [hasOpened3DTab, show3DModelingTab]);

  const handleRename3DTrayItem = useCallback((id: string, name: string) => {
    const trimmed = name.trim();
    if (!trimmed) return;
    setTray3DItems((prev) => prev.map((it) => (it.id === id ? { ...it, name: trimmed } : it)));
  }, []);

  const handleDelete3DTrayItem = useCallback((id: string) => {
    setTray3DItems((prev) => prev.filter((it) => it.id !== id));
  }, []);

  const handleClear3DTray = useCallback(() => {
    setTray3DItems([]);
    showToast('3D Tray cleared');
  }, [showToast]);

  // Allow dragging a selected 2D object from canvas and releasing over the 3D Tray docker
  useEffect(() => {
    if (!canvas) return;
    let dragOrigin: { obj: fabric.FabricObject; left: number; top: number; moved: boolean } | null = null;

    const onMouseDown = (opt: any) => {
      const target = opt?.target as fabric.FabricObject | undefined;
      if (target) {
        dragOrigin = {
          obj: target,
          left: target.left ?? 0,
          top: target.top ?? 0,
          moved: false,
        };
      } else {
        dragOrigin = null;
      }
    };

    const onPointerMove = () => {
      const t = (canvas as any)._currentTransform;
      if (t && t.action === 'drag' && t.target) {
        if (!dragOrigin || dragOrigin.obj !== t.target) {
          dragOrigin = {
            obj: t.target,
            left: t.original?.left ?? t.target.left ?? 0,
            top: t.original?.top ?? t.target.top ?? 0,
            moved: true,
          };
        } else {
          dragOrigin.moved = true;
        }
      }
    };

    const onPointerUp = (e: PointerEvent) => {
      if (!dragOrigin) return;
      const snap = dragOrigin;
      dragOrigin = null;
      if (!snap.moved) return;

      const els = document.elementsFromPoint(e.clientX, e.clientY);
      const overTray = els.some((el) => el instanceof HTMLElement && el.dataset.threeTrayDropzone === 'true');
      if (!overTray) return;

      window.requestAnimationFrame(() => {
        snap.obj.set({ left: snap.left, top: snap.top });
        snap.obj.setCoords();
        canvas.setActiveObject(snap.obj);
        canvas.requestRenderAll();
        handleAddSelectedTo3DTray();
      });
    };

    canvas.on('mouse:down', onMouseDown);
    window.addEventListener('pointermove', onPointerMove, true);
    window.addEventListener('pointerup', onPointerUp, true);
    return () => {
      canvas.off('mouse:down', onMouseDown);
      window.removeEventListener('pointermove', onPointerMove, true);
      window.removeEventListener('pointerup', onPointerUp, true);
    };
  }, [canvas, handleAddSelectedTo3DTray]);

  const handle3DAction = useCallback(
    (
      action: 'open' | 'section' | 'primitive' | 'modifier' | 'material' | 'extrude_2d',
      payload?: string
    ) => {
      setIs3DTabOpen(true);
      setShowWelcomeScreen(false);
      setHasOpened3DTab(true);
      setShow3DModelingTab(true);

      if (!dispatch3DActionToStudio(action, payload)) {
        pending3DActionRef.current = { action, payload };
      }
    },
    [dispatch3DActionToStudio]
  );

  const handleRender3DSnapshotTo2D = useCallback(
    async (dataUrl: string) => {
      if (!canvas) return;
      try {
        const img = await fabric.FabricImage.fromURL(dataUrl);
        const maxW = Math.min(pageConfig.width * 0.72, 520);
        const scale = img.width && img.width > maxW ? maxW / img.width : 0.65;
        img.set({
          left: Math.max(40, pageConfig.width / 2 - ((img.width || 400) * scale) / 2),
          top: Math.max(40, pageConfig.height / 2 - ((img.height || 300) * scale) / 2),
          scaleX: scale,
          scaleY: scale,
        });
        ensureObjectId(img, '3D Studio Render');
        canvas.add(img);
        canvas.setActiveObject(img);
        setSelectedObject(img);
        canvas.requestRenderAll();
        pushHistory('Insert 3D Studio Render');
        setShow3DModelingTab(false);
        setShowWelcomeScreen(false);
        showToast('Sent 3D render to active 2D document');
      } catch {
        showToast('Could not insert 3D snapshot onto 2D canvas');
      }
    },
    [canvas, pageConfig.width, pageConfig.height, pushHistory, showToast]
  );

  // Docker toggle helper (adds tab if missing, brings to front if inactive, or collapses without removing tab)
  const handleToggleDocker = (dockerName: string) => {
    const id = dockerName.toLowerCase();
    if (!isValidDockerId(id)) return;
    toggleDockerById(id);
  };

  // Complete NuraDraw Text Menu Actions
  const handleTextAction = useCallback(
    (action: string, payload?: any) => {
      if (!canvas) return;
      const active = canvas.getActiveObject();
      const isTextObj =
        !!active &&
        (active.type === 'i-text' || active.type === 'text' || active.type === 'textbox');

      switch (action) {
        case 'tabs':
        case 'columns':
        case 'bullets':
        case 'drop_cap':
        case 'statistics':
        case 'edit_text':
        case 'change_case':
        case 'encode':
          setActiveTextDialog(action as TextDialogKind);
          break;

        case 'insert_code': {
          const code = typeof payload === 'string' ? payload : '—';
          if (isTextObj && active) {
            const cur = String((active as any).text || '');
            (active as any).set('text', `${cur}${code}`);
            active.setCoords();
          } else {
            const t = new fabric.IText(code, {
              left: 180,
              top: 180,
              fontFamily: 'Montserrat',
              fontSize: 28,
              fill: '#000000',
            });
            ensureObjectId(t, 'Artistic Text');
            canvas.add(t);
            canvas.setActiveObject(t);
          }
          canvas.requestRenderAll();
          pushHistory();
          showToast('Inserted formatting character');
          break;
        }

        case 'convert_paragraph': {
          if (!isTextObj || !active) {
            showToast('Select a text object first');
            return;
          }
          const jsonProps = {
            left: active.left,
            top: active.top,
            fontFamily: (active as any).fontFamily || 'Montserrat',
            fontSize: (active as any).fontSize || 24,
            fontWeight: (active as any).fontWeight || 'normal',
            fontStyle: (active as any).fontStyle || 'normal',
            fill: active.fill || '#000000',
            angle: active.angle || 0,
            textAlign: (active as any).textAlign || 'left',
          };
          const textVal = String((active as any).text || '');
          const isParagraph = active.type === 'textbox';
          const replacement = isParagraph
            ? new fabric.IText(textVal, jsonProps)
            : new fabric.Textbox(textVal, {
                ...jsonProps,
                width: Math.max(220, Math.round(active.getScaledWidth())),
              });
          ensureObjectId(replacement, isParagraph ? 'Artistic Text' : 'Paragraph Text');
          canvas.remove(active);
          canvas.add(replacement);
          canvas.setActiveObject(replacement);
          canvas.requestRenderAll();
          setSelectedObject(replacement);
          pushHistory();
          showToast(isParagraph ? 'Converted to Artistic Text' : 'Converted to Paragraph Text');
          break;
        }

        case 'toggle_non_printing': {
          setShowNonPrintingChars((prev) => {
            const next = !prev;
            showToast(next ? 'Non-printing characters indicator enabled' : 'Non-printing characters hidden');
            return next;
          });
          break;
        }

        case 'toggle_text_frames': {
          setShowTextFrames((prev) => {
            const next = !prev;
            canvas.getObjects().forEach((o) => {
              if (o.type === 'textbox') {
                o.set('stroke', next ? '#38bdf8' : 'transparent');
                o.set('strokeWidth', next ? 0.5 : 0);
              }
            });
            canvas.requestRenderAll();
            showToast(next ? 'Paragraph Text Frames visible' : 'Paragraph Text Frames hidden');
            return next;
          });
          break;
        }

        case 'fit_text_to_frame': {
          if (!isTextObj || !active) return;
          const targetW = Math.max(120, active.getScaledWidth());
          const len = Math.max(1, String((active as any).text || '').length);
          const fittedSize = Math.max(10, Math.min(72, Math.round((targetW * 1.6) / Math.sqrt(len))));
          (active as any).set('fontSize', fittedSize);
          active.setCoords();
          canvas.requestRenderAll();
          pushHistory();
          showToast(`Fitted text to frame (${fittedSize} pt)`);
          break;
        }

        case 'fit_to_path': {
          const applyFitPair = (txtObj: fabric.FabricObject, pObj: fabric.FabricObject) => {
            ensureObjectId(pObj);
            const rawText = String((txtObj as any).text || 'The Union Territory of INDIA');
            const curvedGroup = buildTextOnPathGroup(pObj, {
              text: rawText,
              fontFamily: (txtObj as any).fontFamily || 'Arial',
              fontSize: Number((txtObj as any).fontSize) || 28,
              fontWeight: String((txtObj as any).fontWeight || 'normal'),
              fontStyle: String((txtObj as any).fontStyle || 'normal'),
              fill: typeof txtObj.fill === 'string' && txtObj.fill !== 'transparent' ? txtObj.fill : '#111827',
              stroke: typeof txtObj.stroke === 'string' ? txtObj.stroke : 'transparent',
              strokeWidth: Number(txtObj.strokeWidth) || 0,
              charSpacing: Number((txtObj as any).charSpacing) || 0,
              distance: 6,
              offsetRatio: 0.5,
              placement: 'outside',
              orientation: 'follow',
              flipSide: false,
              pathObjectId: (pObj as any).id,
            });
            if (!curvedGroup) {
              showToast('Could not extract path geometry from selected shape');
              return;
            }
            canvas.discardActiveObject();
            canvas.remove(txtObj);
            canvas.add(curvedGroup);
            canvas.setActiveObject(curvedGroup);
            setSelectedObject(curvedGroup);
            canvas.requestRenderAll();
            pushHistory('Fit Text to Path');
            socketService.sendCanvasUpdate(canvas.toObject(SERIALIZE_PROPERTIES as any), 'modify');
            showToast('Fitted text to path — click Text → Fit Text to Path again to adjust distance/offset');
          };

          if (active && active.type === 'activeselection') {
            const items = (active as fabric.ActiveSelection).getObjects();
            const txtObj = items.find((o) => isTextObject(o));
            const pObj = items.find((o) => isPathTargetObject(o));
            if (txtObj && pObj) {
              applyFitPair(txtObj, pObj);
              break;
            }
          }

          if (isTextOnPathObject(active)) {
            const pathId = (active as any).textOnPathData?.pathObjectId;
            const linkedPath = pathId ? canvas.getObjects().find((o) => (o as any).id === pathId) || null : null;
            setFitTextTextSource(null);
            setFitTextGroupTarget(active as fabric.Group);
            setFitTextPathTarget(linkedPath);
            setShowFitTextModal(true);
            break;
          }

          if (isTextObject(active) && active) {
            fitTextSourceRef.current = active;
            setFitTextPicking(true);
            showToast('Click any shape, ellipse, circle, or path to fit text onto it');
            break;
          }

          if (isPathTargetObject(active) && active) {
            ensureObjectId(active);
            setFitTextTextSource(null);
            setFitTextGroupTarget(null);
            setFitTextPathTarget(active);
            setShowFitTextModal(true);
            break;
          }

          showToast('Select a Text object or Shape/Path first');
          break;
        }

        case 'curve_to_text': {
          if (active && active.type === 'activeselection') {
            const items = (active as fabric.ActiveSelection).getObjects();
            const txtObj = items.find((o) => isTextObject(o));
            const pObj = items.find((o) => isPathTargetObject(o));
            if (txtObj && pObj) {
              ensureObjectId(pObj);
              const rawText = String((txtObj as any).text || 'The Union Territory of INDIA');
              const curvedGroup = buildTextOnPathGroup(pObj, {
                text: rawText,
                fontFamily: (txtObj as any).fontFamily || 'Arial',
                fontSize: Number((txtObj as any).fontSize) || 28,
                fontWeight: String((txtObj as any).fontWeight || 'normal'),
                fontStyle: String((txtObj as any).fontStyle || 'normal'),
                fill: typeof txtObj.fill === 'string' && txtObj.fill !== 'transparent' ? txtObj.fill : '#111827',
                stroke: typeof txtObj.stroke === 'string' ? txtObj.stroke : 'transparent',
                strokeWidth: Number(txtObj.strokeWidth) || 0,
                charSpacing: Number((txtObj as any).charSpacing) || 0,
                distance: 6,
                offsetRatio: 0.5,
                placement: 'outside',
                orientation: 'follow',
                flipSide: false,
                pathObjectId: (pObj as any).id,
              });
              if (curvedGroup) {
                canvas.discardActiveObject();
                canvas.remove(txtObj);
                canvas.add(curvedGroup);
                canvas.setActiveObject(curvedGroup);
                setSelectedObject(curvedGroup);
                canvas.requestRenderAll();
                pushHistory('Curve to Text');
                socketService.sendCanvasUpdate(canvas.toObject(SERIALIZE_PROPERTIES as any), 'modify');
                showToast('Curved text onto path');
                break;
              }
            }
          }

          if (isTextOnPathObject(active)) {
            const pathId = (active as any).textOnPathData?.pathObjectId;
            const linkedPath = pathId ? canvas.getObjects().find((o) => (o as any).id === pathId) || null : null;
            setFitTextTextSource(null);
            setFitTextGroupTarget(active as fabric.Group);
            setFitTextPathTarget(linkedPath);
            setShowFitTextModal(true);
            break;
          }

          if (isPathTargetObject(active) && active) {
            ensureObjectId(active);
            setFitTextTextSource(null);
            setFitTextGroupTarget(null);
            setFitTextPathTarget(active);
            setShowFitTextModal(true);
            break;
          }

          if (isTextObject(active) && active) {
            setFitTextPathTarget(null);
            setFitTextGroupTarget(null);
            setFitTextTextSource(active);
            setShowFitTextModal(true);
            break;
          }

          showToast('Select a Text object or Curve/Shape first');
          break;
        }

        case 'convert_to_curves': {
          handleConvertToCurves();
          break;
        }

        case 'make_text_editable': {
          if (!active) {
            showToast('Select a static text, curved text, or text-curve object first');
            break;
          }
          const editable = convertToEditableText(active);
          if (editable) {
            const objects = canvas.getObjects();
            const prevIdx = objects.indexOf(active);
            canvas.remove(active);
            canvas.add(editable);
            if (prevIdx >= 0 && typeof canvas.moveObjectTo === 'function') {
              canvas.moveObjectTo(editable, prevIdx);
            }
            disableObjectCaching(editable);
            canvas.setActiveObject(editable);
            setSelectedObject(editable);
            canvas.requestRenderAll();
            pushHistory('Make Text Editable');
            socketService.sendCanvasUpdate(canvas.toObject(SERIALIZE_PROPERTIES as any), 'modify');
            setTimeout(() => {
              if (typeof editable.enterEditing === 'function') {
                editable.enterEditing();
                editable.selectAll();
                canvas.requestRenderAll();
              }
            }, 30);
            showToast('Converted to editable text — type to edit');
            break;
          }
          if (active.type === 'i-text' && typeof (active as fabric.IText).enterEditing === 'function') {
            (active as fabric.IText).enterEditing();
            canvas.requestRenderAll();
            break;
          }
          showToast('No recoverable text data found on this object');
          break;
        }

        case 'straighten': {
          if (isTextOnPathObject(active) && active) {
            const straightened = straightenTextOnPathToIText(canvas, active as fabric.Group);
            setSelectedObject(straightened);
            pushHistory('Straighten Text');
            socketService.sendCanvasUpdate(canvas.toObject(SERIALIZE_PROPERTIES as any), 'modify');
            showToast('Straightened text back to horizontal baseline');
            break;
          }
          if (!isTextObj || !active) return;
          active.set({ angle: 0, skewX: 0, skewY: 0 });
          active.setCoords();
          canvas.requestRenderAll();
          pushHistory();
          showToast('Straightened text to horizontal baseline');
          break;
        }

        case 'align_baseline': {
          const objs = canvas.getActiveObjects().filter(
            (o) => o.type === 'i-text' || o.type === 'text' || o.type === 'textbox'
          );
          if (objs.length > 1) {
            const refBottom = Math.max(...objs.map((o) => (o.top || 0) + o.getScaledHeight()));
            objs.forEach((o) => {
              o.set('top', refBottom - o.getScaledHeight());
              o.setCoords();
            });
            canvas.requestRenderAll();
            pushHistory();
            showToast('Aligned selected text objects to common baseline');
          } else if (isTextObj && active) {
            active.set({ angle: 0 });
            active.setCoords();
            canvas.requestRenderAll();
            pushHistory();
            showToast('Aligned text to baseline');
          }
          break;
        }

        case 'align_baseline_grid': {
          if (!isTextObj || !active) return;
          const gridStep = 18;
          const snappedTop = Math.round((active.top || 0) / gridStep) * gridStep;
          active.set('top', snappedTop);
          active.setCoords();
          canvas.requestRenderAll();
          pushHistory();
          showToast('Snapped text to baseline grid');
          break;
        }

        case 'toggle_hyphenation': {
          setUseHyphenation((prev) => {
            const next = !prev;
            if (isTextObj && active && active.type === 'textbox') {
              (active as any).set('splitByGrapheme', next);
              canvas.requestRenderAll();
            }
            showToast(next ? 'Automatic hyphenation enabled' : 'Hyphenation disabled');
            return next;
          });
          break;
        }

        case 'spell_check': {
          const textObjs = isTextObj && active ? [active] : canvas.getObjects().filter((o) => o.type === 'i-text' || o.type === 'text' || o.type === 'textbox');
          const allWords = textObjs
            .map((o) => String((o as any).text || ''))
            .join(' ')
            .trim();
          const repeats = allWords.match(/\b(\w+)\s+\1\b/gi);
          if (repeats && repeats.length > 0) {
            showToast(`Spell Check found ${repeats.length} repeated word(s): "${repeats[0]}"`);
          } else {
            showToast(`Spell Check complete — ${allWords ? allWords.split(/\s+/).length : 0} word(s) verified`);
          }
          break;
        }

        case 'quick_correct': {
          if (isTextObj && active) {
            const raw = String((active as any).text || '');
            const fixed = raw
              .replace(/--/g, '—')
              .replace(/\(c\)/gi, '©')
              .replace(/\(tm\)/gi, '™')
              .replace(/ {2,}/g, ' ');
            (active as any).set('text', fixed);
            active.setCoords();
            canvas.requestRenderAll();
            pushHistory();
            showToast('QuickCorrect applied');
          } else {
            showToast('Select text to apply QuickCorrect');
          }
          break;
        }

        case 'web_compatible': {
          if (!isTextObj || !active) return;
          (active as any).set('fontFamily', 'Arial');
          active.setCoords();
          canvas.requestRenderAll();
          pushHistory();
          showToast('Converted text font to Web-compatible Arial');
          break;
        }

        case 'metallic_preset': {
          const presetId = (payload || 'gold') as import('./types').MetallicPresetId;
          const activeObjs = canvas.getActiveObjects();
          setMetallicInitialPreset(presetId);
          setShowMetallicModal(true);
          if (activeObjs.length === 0) {
            showToast('Select any Text or Object first to apply Effect');
            return;
          }
          const existing = (activeObjs[0] as any)?.metallicEffectConfig;
          const nextCfg =
            existing && existing.preset === presetId
              ? { ...getPresetDefaultConfig(presetId), ...existing }
              : getPresetDefaultConfig(presetId);
          applyMetallicEffectToSelection(canvas, nextCfg);
          setSelectedObject(canvas.getActiveObject() || null);
          const label = METALLIC_PRESETS[presetId]?.label || presetId;
          pushHistory(`${label} Effect`);
          socketService.sendCanvasUpdate(canvas.toObject(SERIALIZE_PROPERTIES as any), 'modify');
          showToast(`Applied ${label} effect`);
          break;
        }

        case 'metallic_adjust': {
          setMetallicInitialPreset(null);
          setShowMetallicModal(true);
          break;
        }

        case 'metallic_remove': {
          const removed = removeMetallicEffectFromSelection(canvas);
          if (removed === 0) {
            showToast('Select an object with Metallic Effect first');
            return;
          }
          setSelectedObject(canvas.getActiveObject() || null);
          pushHistory('Remove Metallic Effect');
          socketService.sendCanvasUpdate(canvas.toObject(SERIALIZE_PROPERTIES as any), 'modify');
          showToast('Removed metallic effect');
          break;
        }
      }
    },
    [canvas, pushHistory, showToast, handleConvertToCurves]
  );

  const handleTextActionRef = useRef(handleTextAction);
  handleTextActionRef.current = handleTextAction;

  const handleMacroAction = useCallback(
    (action: string) => {
      if (action === 'open_manager') {
        setActiveMacroDialog('manager');
        return;
      }
      if (action === 'open_calendar') {
        setActiveMacroDialog('calendar');
        return;
      }
      if (action === 'open_converter') {
        setActiveMacroDialog('converter');
        return;
      }
      if (action === 'open_numbering') {
        setActiveMacroDialog('numbering');
        return;
      }
      if (action === 'open_guides') {
        setActiveMacroDialog('guides');
        return;
      }
      if (action === 'open_script_editor') {
        setActiveMacroDialog('script_editor');
        return;
      }
      if (action === 'toggle_record') {
        setIsRecordingMacro((prev) => {
          const next = !prev;
          showToast(
            next
              ? 'Macro recording started — perform actions then stop to review in Script Editor'
              : 'Macro recording stopped'
          );
          if (!next) {
            setActiveMacroDialog('script_editor');
          }
          return next;
        });
        return;
      }
      if (!canvas) return;
      if (action === 'generate_swatches') {
        generateColorSwatchSheetOnCanvas(canvas, pageConfig);
        pushHistory('Color Swatch Sheet');
        socketService.sendCanvasUpdate(canvas.toObject(SERIALIZE_PROPERTIES as any), 'modify');
        showToast('Generated Color Swatch Sheet on canvas');
        return;
      }
      if (action.startsWith('cleanup_')) {
        const mode = action.replace('cleanup_', '') as
          | 'remove_hidden'
          | 'convert_all_text'
          | 'center_all'
          | 'select_same_fill'
          | 'randomize_fills';
        const res = runCleanupMacro(canvas, pageConfig, mode);
        if (res.count > 0 && mode !== 'select_same_fill') {
          pushHistory(`Macro: ${mode.replace(/_/g, ' ')}`);
          socketService.sendCanvasUpdate(canvas.toObject(SERIALIZE_PROPERTIES as any), 'modify');
        }
        showToast(res.message);
      }
    },
    [canvas, pageConfig, pushHistory, showToast]
  );

  const handleFlattenEffectsToRaster = useCallback(async () => {
    if (!canvas) return;
    const active = canvas.getActiveObject();
    if (!active) {
      showToast('Select an object with effects to flatten');
      return;
    }
    try {
      const bound = active.getBoundingRect();
      const dataUrl = active.toDataURL({
        format: 'png',
        multiplier: 2,
        withoutShadow: false,
        enableRetinaScaling: false,
      });
      const img = await fabric.FabricImage.fromURL(dataUrl);
      img.set({
        left: bound.left,
        top: bound.top,
        scaleX: bound.width / Math.max(1, img.width || 1),
        scaleY: bound.height / Math.max(1, img.height || 1),
        originX: 'left',
        originY: 'top',
        objectCaching: false,
      });
      ensureObjectId(img, 'Flattened Effect');
      if (active.type === 'activeselection') {
        const items = [...(active as fabric.ActiveSelection).getObjects()];
        canvas.discardActiveObject();
        items.forEach((o) => canvas.remove(o));
      } else {
        canvas.discardActiveObject();
        canvas.remove(active);
      }
      canvas.add(img);
      canvas.setActiveObject(img);
      setSelectedObject(img);
      canvas.requestRenderAll();
      pushHistory('Flatten Effects');
      socketService.sendCanvasUpdate(canvas.toObject(SERIALIZE_PROPERTIES as any), 'modify');
      showToast('Flattened effects into crisp raster object');
    } catch (err) {
      console.error('Failed to flatten effects', err);
    }
  }, [canvas, pushHistory, showToast]);

  // NuraDraw Effects Menu Handler
  const handleEffectAction = useCallback(
    async (action: string, payload?: any) => {
      if (!canvas) return;
      const active = canvas.getActiveObject();

      if (action === 'artistic_media') {
        setActiveTool('artistic_media');
        showToast('Artistic Media brush active — draw freehand strokes on canvas');
        return;
      }

      if (action === 'flatten_effects') {
        if (!active) {
          showToast('Select an object first');
          return;
        }
        setActiveAdjustEffect(null);
        setActiveEffectDialog({ kind: 'flatten_effects' });
        openOrFocusDocker('properties');
        return;
      }

      if (action === 'adjust' && payload?.adjustId) {
        const adjustId = payload.adjustId as AdjustEffectId;
        if (!active) {
          showToast('Select an object or image first');
          return;
        }
        if (adjustId === 'auto_adjust' || adjustId === 'desaturate') {
          try {
            const label = adjustId === 'auto_adjust' ? 'Auto Adjust' : 'Desaturate';
            const nextObj = await runInstantAdjustEffect(canvas, active, adjustId);
            setSelectedObject(nextObj);
            pushHistory(label);
            socketService.sendCanvasUpdate(canvas.toObject(SERIALIZE_PROPERTIES as any), 'modify');
            showToast(`Applied ${label}`);
          } catch (err) {
            console.error('Adjust failed', err);
            showToast('Failed to apply adjustment');
          }
          return;
        }
        setActiveEffectDialog(null);
        setActiveAdjustEffect(adjustId);
        openOrFocusDocker('properties');
        return;
      }

      if (action === 'filter' && payload?.effectName) {
        if (payload.effectName === 'Image Adjustment Lab...') {
          handleOpenImageAdjustmentLab();
          return;
        }
        setActiveAdjustEffect(null);
        setActiveEffectDialog({
          kind: 'filter',
          category: payload.category || 'Effects',
          effectName: payload.effectName,
        });
        openOrFocusDocker('properties');
        return;
      }

      if (
        action === 'bevel' ||
        action === 'blend' ||
        action === 'contour' ||
        action === 'envelope' ||
        action === 'extrude' ||
        action === 'lens' ||
        action === 'photococktail' ||
        action === 'pointillizer'
      ) {
        setActiveAdjustEffect(null);
        setActiveEffectDialog({ kind: action });
        openOrFocusDocker('properties');
      }
    },
    [canvas, pushHistory, showToast, handleOpenImageAdjustmentLab, openOrFocusDocker]
  );

  // NuraDraw Bitmaps Menu Handler
  const handleBitmapAction = useCallback(
    async (action: string, payload?: any) => {
      if (!canvas) return;
      const active = canvas.getActiveObject();
      if (!active) {
        showToast('Select an object or bitmap image first');
        return;
      }

      if (action === 'edit_bitmap' || action === 'resample' || action === 'bitmap_mask') {
        if (action === 'edit_bitmap' && active.type !== 'image') {
          showToast('Convert selection to a bitmap first to use Edit Bitmap');
          return;
        }
        setActiveBitmapDialog({ kind: action });
        return;
      }

      if (action === 'inflate_manual') {
        setActiveBitmapDialog({ kind: 'inflate' });
        return;
      }

      if (action === 'centerline_trace' || action === 'outline_trace') {
        const mode = action === 'centerline_trace' ? 'centerline' : 'outline';
        const preset = payload?.preset || (mode === 'centerline' ? 'Technical Illustration' : 'Logo');
        setActiveBitmapDialog({ kind: 'trace', mode, preset });
        return;
      }

      try {
        if (action === 'remove_jpeg_artifacts') {
          const nextObj = await removeJpegArtifactsOnObject(canvas, active);
          setSelectedObject(nextObj);
          pushHistory('Remove JPEG Artifacts');
          socketService.sendCanvasUpdate(canvas.toObject(SERIALIZE_PROPERTIES as any), 'modify');
          showToast('Removed JPEG compression artifacts');
          return;
        }

        if (action === 'crop_bitmap') {
          if (active.type !== 'image') {
            showToast('Select a bitmap image to crop');
            return;
          }
          const { img: nextObj, trimmed } = await cropBitmapToOpaqueBounds(canvas, active);
          setSelectedObject(nextObj);
          pushHistory('Crop Bitmap');
          socketService.sendCanvasUpdate(canvas.toObject(SERIALIZE_PROPERTIES as any), 'modify');
          showToast(trimmed ? 'Cropped bitmap to active pixel bounds' : 'Bitmap bounds already clean');
          return;
        }

        if (action === 'mode' && payload?.modeId) {
          const modeId = payload.modeId as BitmapColorModeId;
          const nextObj = await convertObjectBitmapMode(canvas, active, modeId);
          setSelectedObject(nextObj);
          pushHistory(`Bitmap Mode: ${modeId.toUpperCase()}`);
          socketService.sendCanvasUpdate(canvas.toObject(SERIALIZE_PROPERTIES as any), 'modify');
          showToast(`Converted bitmap color mode to ${modeId.toUpperCase()}`);
          return;
        }

        if (action === 'inflate_auto') {
          const nextObj = await inflateObjectBitmap(canvas, active, 24);
          setSelectedObject(nextObj);
          pushHistory('Auto Inflate Bitmap');
          socketService.sendCanvasUpdate(canvas.toObject(SERIALIZE_PROPERTIES as any), 'modify');
          showToast('Auto-inflated bitmap boundary (+24px)');
          return;
        }

        if (action === 'break_link') {
          const anyObj = active as any;
          if (!anyObj.linkedSrc) {
            showToast('Selected bitmap has no external link');
            return;
          }
          delete anyObj.linkedSrc;
          pushHistory('Break Bitmap Link');
          socketService.sendCanvasUpdate(canvas.toObject(SERIALIZE_PROPERTIES as any), 'modify');
          showToast('External bitmap link broken; image is now embedded');
          return;
        }

        if (action === 'update_link') {
          const anyObj = active as any;
          if (!anyObj.linkedSrc) {
            showToast('Selected bitmap has no external link to update');
            return;
          }
          const prevLeft = active.left ?? 0;
          const prevTop = active.top ?? 0;
          const prevW = active.getScaledWidth();
          const prevH = active.getScaledHeight();
          const reloaded = await fabric.FabricImage.fromURL(anyObj.linkedSrc, { crossOrigin: 'anonymous' });
          reloaded.set({
            left: prevLeft,
            top: prevTop,
            scaleX: prevW / Math.max(1, reloaded.width || 1),
            scaleY: prevH / Math.max(1, reloaded.height || 1),
          });
          (reloaded as any).id = anyObj.id;
          (reloaded as any).name = anyObj.name;
          (reloaded as any).linkedSrc = anyObj.linkedSrc;
          canvas.discardActiveObject();
          canvas.remove(active);
          canvas.add(reloaded);
          canvas.setActiveObject(reloaded);
          reloaded.setCoords();
          canvas.requestRenderAll();
          setSelectedObject(reloaded);
          pushHistory('Update Bitmap from Link');
          socketService.sendCanvasUpdate(canvas.toObject(SERIALIZE_PROPERTIES as any), 'modify');
          showToast('Updated bitmap from external link');
          return;
        }

        if (action === 'quick_trace') {
          const group = await traceObjectAndPlaceOnCanvas(canvas, active, {
            mode: 'quick',
            preset: 'Quick Trace',
            detail: 88,
            smoothing: 22,
            colorCount: 24,
            removeBg: true,
            deleteOriginal: false,
          });
          setSelectedObject(group);
          pushHistory('Quick Trace Bitmap');
          socketService.sendCanvasUpdate(canvas.toObject(SERIALIZE_PROPERTIES as any), 'modify');
          showToast('Quick-traced bitmap into editable vector curves');
        }
      } catch (err) {
        console.error('Bitmap action failed', err);
        showToast('Unable to process bitmap operation');
      }
    },
    [canvas, pushHistory, showToast]
  );

  // Switch Room
  const handleSwitchRoom = (newRoom: string) => {
    setRoomId(newRoom);
    socketService.switchRoom(newRoom);
    const url = new URL(window.location.href);
    url.searchParams.set('room', newRoom);
    window.history.pushState({}, '', url.toString());
  };

  // Update user name
  const handleUpdateUserName = (newName: string) => {
    socketService.updateUserName(newName);
    setCurrentUser((prev) => ({ ...prev, name: newName }));
  };

  // Throttled cursor broadcast
  const lastCursorEmitRef = useRef<number>(0);
  const handleCursorMove = useCallback((pos: { x: number; y: number }) => {
    setCursorPos((prev) => (prev.x === pos.x && prev.y === pos.y ? prev : pos));
    const now = Date.now();
    if (now - lastCursorEmitRef.current > 40) {
      lastCursorEmitRef.current = now;
      socketService.sendCursor(pos.x, pos.y);
    }
  }, []);

  // Selection string for status bar
  const selectionLabel = selectedObject
    ? `${getObjectLabel(selectedObject)} — X: ${Math.round(selectedObject.left || 0)}px, Y: ${Math.round(
        selectedObject.top || 0
      )}px, W: ${Math.round((selectedObject.width || 0) * (selectedObject.scaleX || 1))}px, H: ${Math.round(
        (selectedObject.height || 0) * (selectedObject.scaleY || 1)
      )}px`
    : '';

  const isDarkTheme = theme === 'dark';
  const toolWinShellCls = isDarkTheme
    ? 'bg-[#4d5056] border-[#6a6e77] text-zinc-100'
    : 'bg-[#f4f5f7] border-[#969aa1] text-zinc-900';
  const toolWinHeaderCls = isDarkTheme
    ? 'bg-[#44474d] border-[#646870] text-zinc-100'
    : 'bg-[#e5e7eb] border-[#c4c8d0] text-zinc-900';
  const toolWinFooterCls = isDarkTheme
    ? 'bg-[#44474d] border-[#646870]'
    : 'bg-[#e5e7eb] border-[#c4c8d0]';
  const toolWinCloseBtnCls = isDarkTheme
    ? 'p-1 rounded text-zinc-300 hover:text-white hover:bg-zinc-700 transition cursor-pointer'
    : 'p-1 rounded text-zinc-600 hover:text-zinc-900 hover:bg-zinc-300 transition cursor-pointer';
  const toolWinLabelCls = isDarkTheme ? 'text-zinc-300' : 'text-zinc-700';
  const toolWinMutedCls = isDarkTheme ? 'text-zinc-400' : 'text-zinc-500';
  const toolWinInputCls = isDarkTheme
    ? 'bg-[#3e4147] border-[#686c75] text-zinc-100 placeholder:text-zinc-400 focus:border-[#0078d7]'
    : 'bg-white border-[#adadad] text-zinc-900 placeholder:text-zinc-400 focus:border-[#0078d7]';
  const toolWinCardCls = isDarkTheme
    ? 'bg-[#41444a] border-[#646870] text-zinc-100'
    : 'bg-white border-[#cfd3da] text-zinc-900';
  const toolWinTabBarCls = isDarkTheme
    ? 'bg-[#383b41] border border-[#5d616a]'
    : 'bg-[#dfe2e6] border border-[#c4c8d0]';
  const toolWinSecBtnCls = isDarkTheme
    ? 'bg-[#5a5e66] border border-[#6e737d] hover:bg-[#666a73] text-zinc-100 cursor-pointer transition'
    : 'bg-[#e1e1e1] border border-[#adadad] hover:bg-[#e5f1fb] hover:border-[#0078d7] text-zinc-900 cursor-pointer transition';

  return (
    <div className={`flex flex-col h-screen w-screen overflow-hidden font-sans ${showPrintDialogModal ? 'print:bg-white print:h-auto print:w-auto print:overflow-visible print:block' : ''} ${theme === 'dark' ? 'nura-dark-navy bg-[#0A101D] text-[#F1F5F9]' : 'nura-light-frost bg-[#EEF2F7] text-[#0F172A]'}`}>
      {/* Hidden file input for opening projects */}
      <input
        ref={fileInputRef}
        type="file"
        accept=".cdr,.cmx,.pdf,application/pdf,.ndr,.nuradraw,.json,.svg,.dwg,.dxf"
        onChange={handleOpenJSONFile}
        className="hidden"
      />
      {/* Hidden file input for Importing Images / PDF / SVG / CDR / NDR / DWG / Files */}
      <input
        ref={importInputRef}
        type="file"
        accept="image/*,.pdf,application/pdf,.cdr,.cmx,.svg,.ndr,.nuradraw,.json,.dwg,.dxf"
        onChange={handleImportMediaFile}
        className="hidden"
      />

      {/* Non-blocking File Action Toast */}
      {fileToast && (
        <div className="fixed bottom-10 right-5 z-[80] bg-zinc-900/95 text-white text-xs px-3.5 py-2 rounded shadow-xl border border-sky-500/60 flex items-center gap-2 pointer-events-none print:hidden">
          <span className="w-2 h-2 rounded-full bg-emerald-400" />
          <span>{fileToast}</span>
        </div>
      )}

      {/* Complete NuraDraw Top Panel (Menu Bar, Standard Command Bar, Contextual Property Bar) */}
      <NuraTopPanel
        documentName={documentName}
        onDocumentNameChange={renameActiveDocTab}
        canUndo={canUndo}
        canRedo={canRedo}
        onCopy={handleCopy}
        onCut={handleCut}
        onPaste={handlePaste}
        onDuplicate={handleDuplicate}
        onDelete={handleDelete}
        canPaste={canPaste}
        theme={theme}
        activeTool={activeTool}
        onOpenSettings={() => openSettings('appearance')}
        onOpenUserGuide={openUserGuide}
        onOpenShortcutSettings={() => openSettings('shortcuts')}
        onTextScriptAction={handleApplyTextScriptAction}
        activeTextScriptMode={textOpenTypeInfo?.mode || 'normal'}
        onToggleTheme={() => handleThemeChange(theme === 'dark' ? 'light' : 'dark')}
        onUndo={handleUndo}
        onRedo={handleRedo}
        onZoomIn={() => setZoomLevel((z) => Math.min(4096, Number((z * 1.25).toFixed(4))))}
        onZoomOut={() => setZoomLevel((z) => Math.max(0.01, Number((z * 0.8).toFixed(4))))}
        onZoomFit={() => setZoomLevel(0.85)}
        onZoomSet={(z) => setZoomLevel(Math.min(4096, Math.max(0.01, z)))}
        onZoomMode={handleZoomMode}
        zoomLevel={zoomLevel}
        showGrid={showGrid}
        onToggleGrid={() => setShowGrid((g) => !g)}
        showRulers={showRulers}
        onToggleRulers={() => setShowRulers((r) => !r)}
        onExport={(fmt) => {
          setExportDialogMode(fmt === 'ndr' ? 'save' : 'export');
          setExportDefaultFormat(fmt || 'pdf');
          setShowExportModal(true);
        }}
        onOpenJSON={() => fileInputRef.current?.click()}
        onNewDocument={handleNewDocument}
        collaborators={collaborators}
        currentUser={currentUser}
        roomId={roomId}
        onSwitchRoom={handleSwitchRoom}
        onUpdateUserName={handleUpdateUserName}
        isConnected={isConnected}
        onToggleDocker={handleToggleDocker}
        activeDockers={activeDockers}
        selectedObject={selectedObject}
        properties={properties}
        onUpdateProperties={handleUpdateProperties}
        objectOrigin={objectOrigin}
        onChangeObjectOrigin={handleChangeObjectOrigin}
        pageConfig={pageConfig}
        onUpdatePageConfig={handleUpdatePageConfig}
        onOpenPageSetup={() => openPageSetup('size')}
        onAddPage={handleAddPage}
        onRotate={handleRotate}
        onFlipH={handleFlipH}
        onFlipV={handleFlipV}
        onBringForward={handleBringForward}
        onSendBackward={handleSendBackward}
        onGroup={handleGroup}
        onUngroup={handleUngroup}
        onUngroupAll={handleUngroupAll}
        onEnterGroupEdit={() => handleEnterGroupEdit()}
        onExitGroupEdit={() => handleExitGroupEdit(false)}
        groupEditDepth={groupEditStack.length}
        snapConfig={snapConfig}
        onUpdateSnapConfig={handleUpdateSnapConfig}
        onPowerClipPlace={handlePowerClipPlace}
        onPowerClipExtract={handlePowerClipExtract}
        onPowerClipEdit={handlePowerClipEdit}
        onPowerClipFinish={handlePowerClipFinish}
        isPowerClipEditing={!!powerClipEditingObj}
        symmetryEditingConfig={symmetryEditingConfig}
        onUpdateSymmetryConfig={handleUpdateSymmetryConfig}
        onCreateSymmetry={handleCreateSymmetry}
        onEditSymmetry={handleEditSymmetry}
        onFinishSymmetry={handleFinishSymmetry}
        onRemoveSymmetry={handleRemoveSymmetry}
        onBreakSymmetryLink={handleBreakSymmetryLink}
        onAlign={handleAlign}
        onConvertToCurves={handleConvertToCurves}
        curveEditState={curveEditState}
        onCurveAction={handleCurveAction}
        docTabs={docTabs}
        activeDocTab={activeDocTab}
        onSelectDocTab={handleSelectDocTab}
        onCloseDocTab={handleCloseDocTab}
        onNewDocTab={handleNewDocTab}
        onOpenWelcome={() => {
          setShow3DModelingTab(false);
          setShowWelcomeScreen(true);
        }}
        showWelcomeScreen={showWelcomeScreen}
        is3DTabOpen={is3DTabOpen}
        show3DModelingTab={show3DModelingTab}
        onOpen3DModeling={handleOpen3DModeling}
        onClose3DModeling={handleClose3DModeling}
        on3DAction={handle3DAction}
        ribbon3DProps={{
          state: studio3DState,
          hasActive2DObject: Boolean(selectedObject),
          activePopover: active3DRibbonPopover,
          onChangePopover: setActive3DRibbonPopover,
          onAddPrimitive: (kind: Primitive3DKind) => studio3DRef.current?.addPrimitive(kind),
          onExtrudeFrom2D: () => studio3DRef.current?.extrudeFrom2D(),
          onAddModifier: (type: ModifierType) => studio3DRef.current?.addModifier(type),
          onUpdateModifier: (modifierId: string, patch: Partial<ModifierItem>) =>
            studio3DRef.current?.updateModifier(modifierId, patch),
          onMoveModifier: (modifierId: string, dir: -1 | 1) =>
            studio3DRef.current?.moveModifier(modifierId, dir),
          onRemoveModifier: (modifierId: string) =>
            studio3DRef.current?.removeModifier(modifierId),
          onApplySingleModifier: (modifierId: string) =>
            studio3DRef.current?.applySingleModifier(modifierId),
          onApplyAllModifiers: () => studio3DRef.current?.applyAllModifiers(),
          onApplyMaterialPreset: (presetId: MaterialPresetId) =>
            studio3DRef.current?.applyMaterialPreset(presetId),
          onUpdateMaterialConfig: (patch: Partial<Material3DConfig>) =>
            studio3DRef.current?.updateMaterialConfig(patch),
          customMaterials: tray3DItems,
          onApplyCustomMaterial: handleApply3DTrayItem,
          onOpen3DTrayDocker: () => openOrFocusDocker('three_d_tray'),
          onSetGizmoMode: (mode: TransformGizmoMode) => studio3DRef.current?.setGizmoMode(mode),
          onSetSelectionLevel: (level: import('./types/three3d').SelectionLevel) =>
            studio3DRef.current?.setSelectionLevel(level),
          onClearFaceSelection: () => studio3DRef.current?.clearFaceSelection(),
          onToggleTransformSpace: () => studio3DRef.current?.toggleTransformSpace(),
          onToggleSnap: () => studio3DRef.current?.toggleSnap(),
          onSetSnapMode: (mode: import('./types/three3d').SnapMode) =>
            studio3DRef.current?.setSnapMode(mode),
          onToggleWireOverlay: () => studio3DRef.current?.toggleWireOverlay(),
          onToggleOutliner: (tab?: import('./types/three3d').OutlinerTabId) =>
            studio3DRef.current?.toggleOutliner(tab),
          onUndo: () => studio3DRef.current?.undo(),
          onRedo: () => studio3DRef.current?.redo(),
          onSetCameraPreset: (preset: Camera3DPreset) =>
            studio3DRef.current?.setCameraPreset(preset),
          onSelectObjectById: (id: string) => studio3DRef.current?.selectObjectById(id),
          onDropToFloor: () => studio3DRef.current?.dropToFloor(),
          onDuplicateSelected: (instanced?: boolean) =>
            studio3DRef.current?.duplicateSelected(instanced),
          onDeleteSelected: () => studio3DRef.current?.deleteSelected(),
          onUpdateTransformNumeric: (kind: 'pos' | 'rot' | 'scale', axisIdx: 0 | 1 | 2, val: number) =>
            studio3DRef.current?.updateTransformNumeric(kind, axisIdx, val),
          onResetTransform: () => studio3DRef.current?.resetTransform(),
          onSnapshotTo2D: () => studio3DRef.current?.snapshotTo2D(),
          onImport3DFile: (file: File) => studio3DRef.current?.importModelFile(file),
          onExportModel: (fmt: 'obj' | 'stl' | 'glb' | 'gltf' | 'png') =>
            studio3DRef.current?.exportModel(fmt),
          onRunMeshEdit: (cmd: import('./types/three3d').MeshEditCommand, opts?: import('./types/three3d').MeshEditOptions) =>
            studio3DRef.current?.runMeshEdit(cmd, opts),
          onSetPivot: (target: import('./types/three3d').PivotTarget) =>
            studio3DRef.current?.setPivot(target),
          onSetAxisLock: (axis: import('./types/three3d').AxisLock) =>
            studio3DRef.current?.setAxisLock(axis),
          onGroupSelected: () => studio3DRef.current?.groupSelected(),
          onSetProjection: (mode: import('./types/three3d').ProjectionMode) =>
            studio3DRef.current?.setProjection(mode),
          onSetShadingMode: (mode: import('./types/three3d').ViewportShadingMode) =>
            studio3DRef.current?.setShadingMode(mode),
          onToggleGrid: () => studio3DRef.current?.toggleGrid(),
          onToggleAxes: () => studio3DRef.current?.toggleAxes(),
          onToggleOutline: () => studio3DRef.current?.toggleOutline(),
          onSetShadowMode: (mode: import('./types/three3d').ShadowMode) =>
            studio3DRef.current?.setShadowMode(mode),
          onSetEnvPreset: (preset: import('./types/three3d').EnvironmentPresetId) =>
            studio3DRef.current?.setEnvPreset(preset),
          onUploadHdri: (file: File) => studio3DRef.current?.uploadHdri(file),
          onToggleEnvBackground: (show: boolean) => studio3DRef.current?.toggleEnvBackground(show),
          onSetEnvBlur: (blur: number) => studio3DRef.current?.setEnvBlur(blur),
          onUpdateCameraSettings: (patch: Partial<import('./types/three3d').CameraSettings3D>) =>
            studio3DRef.current?.updateCameraSettings(patch),
          onAddLight: (kind: import('./types/three3d').Light3DKind) =>
            studio3DRef.current?.addLight(kind),
          onRenderPng: (w: number, h: number, transparent: boolean) =>
            studio3DRef.current?.renderPng(w, h, transparent),
          onSetUnit: (unit: import('./types/three3d').SceneUnitId) =>
            studio3DRef.current?.setUnit(unit),
          onAddConvertibleShape: (kind: import('./types/three3d').ConvertibleShapeKind) =>
            studio3DRef.current?.addConvertibleShape(kind),
          onConvertShapeMode: (id: string | undefined, convertTo3D: boolean) =>
            studio3DRef.current?.setConvertibleShapeMode(id, convertTo3D),
          onTogglePropertyDocker: () => studio3DRef.current?.togglePropertyDocker(),
          openMaterialEditorSignal,
          onToggleEdgedFaces: () => studio3DRef.current?.toggleEdgedFaces(),
          onConvertToEditablePoly: (id?: string) => studio3DRef.current?.convertToEditablePoly(id),
        }}
        onNewFromTemplate={() => setShowTemplateModal(true)}
        onOpenFromCloud={() => setShowCloudModal(true)}
        recentFiles={recentFiles}
        onOpenRecent={handleOpenRecent}
        onClearRecentFiles={handleClearRecentFiles}
        onCloseDocument={handleCloseDocument}
        onCloseAllDocuments={handleCloseAllDocuments}
        onSave={handleSaveDocument}
        onSaveAs={handleSaveAs}
        onSaveToCloud={handleSaveToCloud}
        onSaveAsTemplate={handleSaveAsTemplate}
        onRevert={handleRevertDocument}
        canSave={isDirty || canUndo}
        isDirty={isDirty}
        canRevert={isDirty && !!lastSavedSnapshotRef.current}
        onAcquireImage={handleAcquireImage}
        onImport={() => importInputRef.current?.click()}
        onQuickExport={handleQuickExport}
        onSendTo={handleSendTo}
        onPrintMerge={handlePrintMerge}
        hasPrintMergeData={Boolean(printMergeDataset && printMergeDataset.fields.length > 0)}
        onPrint={handleOpenPrintDialog}
        onPrintPreview={handleOpenPrintPreview}
        onExit={() => setShowWelcomeScreen(true)}
        undoLabel={undoLabel}
        canRepeat={canRepeat}
        repeatLabel={repeatLabel}
        onRepeat={handleRepeat}
        isFocusMode={isFocusMode}
        onBringIntoFocus={handleBringIntoFocus}
        onExitFocusMode={() => {
          if (powerClipEditingObj) handlePowerClipFinish();
          handleExitFocusMode();
        }}
        onCopyPropertiesFrom={handleOpenCopyProperties}
        onPasteInView={handlePasteInView}
        onPasteSpecial={() => setShowPasteSpecialModal(true)}
        onClone={handleClone}
        onSelectAll={handleSelectAll}
        findReplaceOpen={activeDocker === 'find_replace'}
        onOpenFindReplace={() => {
          if (activeDocker === 'find_replace') {
            setActiveDocker(null);
          } else {
            openOrFocusDocker('find_replace');
          }
        }}
        onOpenStepAndRepeat={() => setShowStepRepeatModal(true)}
        viewQualityMode={viewQualityMode}
        onChangeViewQualityMode={setViewQualityMode}
        onFullScreenPreview={handleFullScreenPreview}
        onPreviewSelectedOnly={handlePreviewSelectedOnly}
        multipageView={multipageView}
        onToggleMultipageView={() => setMultipageView((m) => !m)}
        hasCanvasObjects={hasCanvasObjects}
        onZoomToFitObjects={handleZoomToFitObjects}
        proofColors={proofColors}
        onToggleProofColors={() => setProofColors((p) => !p)}
        simulateOverprints={simulateOverprints}
        onToggleSimulateOverprints={() => setSimulateOverprints((s) => !s)}
        rasterizeComplexEffects={rasterizeComplexEffects}
        onToggleRasterizeComplexEffects={() => setRasterizeComplexEffects((r) => !r)}
        showPrintableArea={showPrintableArea}
        onTogglePrintableArea={() => setShowPrintableArea((p) => !p)}
        showBaselineGrid={showBaselineGrid}
        onToggleBaselineGrid={() => setShowBaselineGrid((b) => !b)}
        showGuidelines={showGuidelines}
        onToggleGuidelines={() => setShowGuidelines((g) => !g)}
        showAlignmentGuides={showAlignmentGuides}
        onToggleAlignmentGuides={() => setShowAlignmentGuides((a) => !a)}
        showDynamicGuides={showDynamicGuides}
        onToggleDynamicGuides={() => setShowDynamicGuides((d) => !d)}
        showDocNavigator={showDocNavigator}
        onToggleDocNavigator={() => setShowDocNavigator((n) => !n)}
        showScrollbars={showScrollbars}
        onToggleScrollbars={() => setShowScrollbars((s) => !s)}
        pagesCount={pages.length}
        onInsertPage={handleOpenInsertPageModal}
        onDuplicatePage={handleOpenDuplicatePageModal}
        onRenamePage={handleOpenRenamePageModal}
        onDeletePage={handleOpenDeletePageModal}
        onGoToPage={handleOpenGoToPageModal}
        onInsertPageNumber={handleInsertPageNumber}
        onPageNumberSettings={() => setShowPageNumSettingsModal(true)}
        onOpenPageSetupTab={openPageSetup}
        onBorderAndGrommet={() => setShowBorderGrommetModal(true)}
        onConvertToBitmap={() => setShowConvertBitmapModal(true)}
        onStraightenImage={handleOpenStraightenModal}
        onImageAdjustmentLab={handleOpenImageAdjustmentLab}
        onBitmapGrayscale={handleBitmapGrayscale}
        onBitmapInvert={handleBitmapInvert}
        onBitmapCmykSeparation={handleBitmapCmykSeparation}
        onBitmapAction={handleBitmapAction}
        onSelectTool={handleSelectTool}
        showNonPrintingChars={showNonPrintingChars}
        useHyphenation={useHyphenation}
        showTextFrames={showTextFrames}
        onTextAction={handleTextAction}
        onEffectAction={handleEffectAction}
        onOpenQrCode={() => setShowQrCodeModal(true)}
        onOpenRandomFiller={() => setShowRandomFillerModal(true)}
        onMacroAction={handleMacroAction}
        isRecordingMacro={isRecordingMacro}
        showNotchTool={showNotchModal}
        onOpenNotchTool={() => setShowNotchModal(true)}
        showProjectTimer={showProjectTimer}
        onToggleProjectTimer={() => setShowProjectTimer((prev) => !prev)}
        projectTimerSeconds={currentTimerState.totalSeconds}
        projectTimerStatus={currentTimerState.status}
        dimensionConfig={dimensionConfig}
        onUpdateDimensionConfig={handleUpdateDimensionConfig}
        cropToolsConfig={cropToolsConfig}
        onUpdateCropToolsConfig={handleUpdateCropToolsConfig}
        onCropAction={handleCropAction}
        smartFillConfig={smartFillConfig}
        onUpdateSmartFillConfig={handleUpdateSmartFillConfig}
        onAutofitPage={handleAutofitPage}
        currentFill={currentFill}
        currentStroke={currentStroke}
        parametricState={parametricState}
        onOpenParametersManager={() => setShowParametersManager(true)}
        onAddDimConstraint={handleAddDimConstraint}
        onAddGeomConstraint={handleAddGeomConstraint}
        paramPickMode={paramPickMode}
        onChangeParamPickMode={setParamPickMode}
        onStartParamPick={handleStartParamPick}
        onAutoConstrain={handleAutoConstrain}
        onToggleShowConstraints={() =>
          setParametricState((prev) => ({ ...prev, showConstraints: !prev.showConstraints }))
        }
        onSolveConstraints={() => {
          handleUpdateParametricState(parametricStateRef.current, true);
          showToast('Re-evaluated all parametric formulas & constraints');
        }}
        onClearSelectedConstraints={handleClearSelectedConstraints}
        onClearAllConstraints={handleClearAllConstraints}
        onShapeOperation={handleShapeOperation}
        onUpdateShadow={handleUpdateShadow}
        onUpdateContour={handleUpdateContour}
        onUpdateBlend={handleUpdateBlend}
        onUpdateExtrude={handleUpdateExtrude}
        hasCopiedEnvelope={hasCopiedEnvelope}
        onUpdateEnvelope={handleUpdateEnvelope}
        onUpdateBlockShadow={handleUpdateBlockShadow}
        distortParams={distortParams}
        hasCopiedDistort={hasCopiedDistort}
        onUpdateDistort={handleUpdateDistort}
        transparencyParams={transparencyParams}
        hasCopiedTransparency={hasCopiedTransparency}
        onUpdateTransparency={handleUpdateTransparency}
        interactiveFillConfig={interactiveFillConfig}
        onUpdateInteractiveFill={handleUpdateInteractiveFill}
      />

      {/* Floating Print Merge Dialog (Matches Reference Tool Window, Zero Blur) */}
      <PrintMergeToolbar
        dataset={printMergeDataset}
        visible={showPrintMergeToolbar}
        selectedObject={selectedObject}
        placedFieldsCount={
          showPrintMergeToolbar && canvas && printMergeDataset
            ? countPrintMergeFieldsOnCanvas(canvas.getObjects(), printMergeDataset.fields)
            : 0
        }
        onCreateDataSource={() => setShowPrintMergeWizard(true)}
        onEditDataSource={() => setShowPrintMergeWizard(true)}
        onInsertField={handleInsertPrintMergeField}
        onUpdateField={handleUpdatePrintMergeField}
        onMergeToNewDocument={handleMergeToNewDocument}
        onPerformPrintMerge={handlePerformPrintMerge}
        onCloseToolbar={() => setShowPrintMergeToolbar(false)}
        isMerging={isPrintMerging}
        theme={theme}
      />

      {/* Main Workspace (Left Toolbox + Center Canvas + Right Dockers) */}
      <div className={`flex-1 flex overflow-hidden relative ${showPrintDialogModal ? 'print:hidden' : ''}`}>
        {/* Left Toolbox */}
        <Toolbox
          activeTool={activeTool}
          onSelectTool={handleSelectTool}
          theme={theme}
          onOpenSettings={() => openSettings('appearance')}
          onOpenQrCode={() => setShowQrCodeModal(true)}
        />

        {/* Center Canvas Area with Rulers, Collaborator Cursors & On-Canvas Multipage Spread View */}
        <div className="flex-1 flex relative min-w-0 h-full overflow-hidden">
        <NuraCanvas
          activeTool={activeTool}
          onSelectTool={handleSelectTool}
          pageConfig={pageConfig}
          properties={properties}
          onUpdateProperties={handleSyncPropertiesFromCanvas}
          objectOrigin={objectOrigin}
          onSampleColors={handleSampleColors}
          onSelectionChange={setSelectedObject}
          interactiveFillConfig={interactiveFillConfig}
          onInteractiveFillChange={setInteractiveFillConfig}
          zoomLevel={zoomLevel}
          onZoomChange={setZoomLevel}
          showGrid={showGrid}
          showRulers={showRulers}
          onRegisterCanvas={handleRegisterCanvas}
          collaborators={collaborators}
          currentUser={currentUser}
          onCursorMove={handleCursorMove}
          currentFill={currentFill}
          currentStroke={currentStroke}
          workspaceBg={workspaceBg}
          onOpenPageSetup={() => openPageSetup('size')}
          theme={theme}
          snapConfig={snapConfig}
          dimensionConfig={dimensionConfig}
          powerClipPicking={powerClipPicking}
          onPickPowerClipContainer={handlePickPowerClipContainer}
          fitTextPicking={fitTextPicking}
          onPickFitTextPath={(targetPath) => {
            const srcText = fitTextSourceRef.current;
            setFitTextPicking(false);
            fitTextSourceRef.current = null;
            if (!canvas || !srcText || !isPathTargetObject(targetPath)) {
              showToast('Please click a valid shape, ellipse, circle, or curve path');
              return;
            }
            ensureObjectId(targetPath);
            const curvedGroup = buildTextOnPathGroup(targetPath, {
              text: String((srcText as any).text || 'The Union Territory of INDIA'),
              fontFamily: (srcText as any).fontFamily || 'Arial',
              fontSize: Number((srcText as any).fontSize) || 28,
              fontWeight: String((srcText as any).fontWeight || 'normal'),
              fontStyle: String((srcText as any).fontStyle || 'normal'),
              fill: typeof srcText.fill === 'string' && srcText.fill !== 'transparent' ? srcText.fill : '#111827',
              stroke: typeof srcText.stroke === 'string' ? srcText.stroke : 'transparent',
              strokeWidth: Number(srcText.strokeWidth) || 0,
              charSpacing: Number((srcText as any).charSpacing) || 0,
              distance: 6,
              offsetRatio: 0.5,
              placement: 'outside',
              orientation: 'follow',
              flipSide: false,
              pathObjectId: (targetPath as any).id,
            });
            if (!curvedGroup) {
              showToast('Could not extract path geometry from selected shape');
              return;
            }
            canvas.discardActiveObject();
            canvas.remove(srcText);
            canvas.add(curvedGroup);
            canvas.setActiveObject(curvedGroup);
            setSelectedObject(curvedGroup);
            canvas.requestRenderAll();
            pushHistory('Fit Text to Path');
            socketService.sendCanvasUpdate(canvas.toObject(SERIALIZE_PROPERTIES as any), 'modify');
            showToast('Fitted text to path');
          }}
          onPowerClipEdit={handlePowerClipEdit}
          onPowerClipFinish={handlePowerClipFinish}
          isPowerClipEditing={!!powerClipEditingObj}
          isGroupEditing={groupEditStack.length > 0}
          onGroupEditEnter={handleEnterGroupEdit}
          onGroupEditFinish={() => handleExitGroupEdit(false)}
          onGroup={handleGroup}
          onUngroup={handleUngroup}
          onUngroupAll={handleUngroupAll}
          onCut={handleCut}
          onCopy={handleCopy}
          onPaste={handlePaste}
          onDelete={handleDelete}
          onDuplicate={handleDuplicate}
          onUndo={handleUndo}
          onRedo={handleRedo}
          onRepeat={handleRepeat}
          canUndo={canUndo}
          canRedo={canRedo}
          canRepeat={canRepeat}
          repeatLabel={repeatLabel}
          canPaste={canPaste}
          onCanvasModified={pushHistory}
          onBringForward={handleBringForward}
          onSendBackward={handleSendBackward}
          onBringToFront={handleBringToFront}
          onSendToBack={handleSendToBack}
          onPowerClipPlace={handlePowerClipPlace}
          onPowerClipExtract={handlePowerClipExtract}
          onConvertToCurves={handleConvertToCurves}
          onBringIntoFocus={handleBringIntoFocus}
          onBreakApart={handleBreakApart}
          onShapeOperation={handleShapeOperation}
          onToggleHide={handleToggleHide}
          onToggleLock={handleToggleLock}
          onOpenProperties={handleOpenProperties}
          onAlignToPixelGrid={handleAlignToPixelGrid}
          onCreateSymmetry={handleCreateSymmetry}
          onEditSymmetry={handleEditSymmetry}
          onFinishSymmetry={handleFinishSymmetry}
          onRemoveSymmetry={handleRemoveSymmetry}
          onBreakSymmetryLink={handleBreakSymmetryLink}
          symmetryEditingConfig={symmetryEditingConfig}
          onUpdateSymmetryConfig={handleUpdateSymmetryConfig}
          onCreateSymbol={handleCreateSymbol}
          onAddTo3DTray={handleAddSelectedTo3DTray}
          onCurveStateChange={setCurveEditState}
          onRegisterCurveActionHandler={handleRegisterCurveActionHandler}
          onRegisterCurveNudgeHandler={handleRegisterCurveNudgeHandler}
          cropToolsConfig={cropToolsConfig}
          onUpdateCropToolsConfig={handleUpdateCropToolsConfig}
          onRegisterCropActionHandler={handleRegisterCropActionHandler}
          onRegisterZoomModeHandler={handleRegisterZoomModeHandler}
          smartFillConfig={smartFillConfig}
          onNotifyToast={showToast}
          viewQualityMode={viewQualityMode}
          proofColors={proofColors}
          simulateOverprints={simulateOverprints}
          rasterizeComplexEffects={rasterizeComplexEffects}
          showBaselineGrid={showBaselineGrid}
          showPrintableArea={showPrintableArea}
          showGuidelines={showGuidelines}
          showAlignmentGuides={showAlignmentGuides}
          showDynamicGuides={showDynamicGuides}
          showDocNavigator={showDocNavigator}
          showScrollbars={showScrollbars}
          onObjectsCountChange={(cnt) => setHasCanvasObjects(cnt > 0)}
          parametricState={parametricState}
          paramPickMode={paramPickMode}
          onChangeParamPickMode={setParamPickMode}
          onCreateDimConstraintFromPoints={handleCreateDimConstraintFromPoints}
          onEditDimConstraint={handleEditDimConstraint}
          onDeleteDimConstraint={handleDeleteDimConstraint}
          onDeleteGeomConstraint={handleDeleteGeomConstraint}
          onOpenParametersManager={() => setShowParametersManager(true)}
          pendingImport={pendingImport}
          onPlacePendingImport={handlePlacePendingImport}
          onCancelPendingImport={handleCancelPendingImport}
          onImportDroppedFile={prepareImportFile}
        />
        {multipageView && !showWelcomeScreen && !show3DModelingTab && (
          <MultipageSpreadView
            pages={pages}
            activePageIndex={activePageIndex}
            pageThumbnails={pageThumbnails}
            theme={theme}
            onSelectPage={(idx) => {
              void handleSelectPage(idx);
            }}
            onEditPage={(idx) => {
              void handleSelectPage(idx).then(() => {
                setMultipageView(false);
              });
            }}
            onAddPage={() => {
              void handleAddPage();
            }}
            onClose={() => setMultipageView(false)}
          />
        )}
        </div>

        {/* PowerClip Target Picking Indicator Banner */}
        {powerClipPicking && (
          <div className="absolute top-4 left-1/2 -translate-x-1/2 z-50 bg-[#0078d7] text-white px-4 py-2.5 rounded-md shadow-2xl flex items-center gap-3 border border-blue-300 animate-pulse">
            <IconPowerClip className="w-5 h-5 text-white shrink-0" />
            <div className="flex flex-col">
              <span className="text-xs font-bold">PowerClip: Select Container Frame</span>
              <span className="text-[11px] text-blue-100">Click on any shape or container on the canvas to place object inside</span>
            </div>
            <button
              onClick={() => {
                setPowerClipPicking(false);
                powerClipSourceRef.current = null;
              }}
              className="ml-2 px-2.5 py-1 bg-white/20 hover:bg-white/30 rounded text-xs font-medium border border-white/30 cursor-pointer"
            >
              Cancel (Esc)
            </button>
          </div>
        )}

        {/* Fit Text to Path Picking Indicator Banner */}
        {fitTextPicking && (
          <div className="absolute top-4 left-1/2 -translate-x-1/2 z-50 bg-[#0078d7] text-white px-4 py-2.5 rounded-md shadow-2xl flex items-center gap-3 border border-blue-300">
            <IconFitTextToPath className="w-5 h-5 text-white shrink-0" />
            <div className="flex flex-col">
              <span className="text-xs font-bold">Fit Text to Path: Select Target Shape or Curve</span>
              <span className="text-[11px] text-blue-100">Click any Ellipse, Circle, Rectangle, Curve, or Line on canvas to curve the text onto it</span>
            </div>
            <button
              onClick={() => {
                setFitTextPicking(false);
                fitTextSourceRef.current = null;
              }}
              className="ml-2 px-2.5 py-1 bg-white/20 hover:bg-white/30 rounded text-xs font-medium border border-white/30 cursor-pointer"
            >
              Cancel (Esc)
            </button>
          </div>
        )}

        {/* PowerClip Edit Mode Indicator Banner */}
        {powerClipEditingObj && (
          <div className="absolute top-4 left-1/2 -translate-x-1/2 z-50 bg-emerald-700 text-white px-4 py-2.5 rounded-md shadow-2xl flex items-center gap-3 border border-emerald-400">
            <span className="text-base">✏️</span>
            <div className="flex flex-col">
              <span className="text-xs font-bold">Editing PowerClip Contents</span>
              <span className="text-[11px] text-emerald-100">Move, rotate, copy (Ctrl+D), or resize contents. Click Finish or double-click canvas when done.</span>
            </div>
            <button
              onClick={handlePowerClipFinish}
              className="ml-2 px-3 py-1 bg-white text-emerald-800 hover:bg-zinc-100 rounded text-xs font-bold shadow-xs cursor-pointer"
            >
              Finish Editing
            </button>
          </div>
        )}

        {/* Group Editing Isolation Mode Breadcrumb Banner */}
        {groupEditStack.length > 0 && (
          <div className="absolute top-4 left-1/2 -translate-x-1/2 z-50 bg-[#0078d7] text-white px-4 py-2 rounded-md shadow-2xl flex items-center gap-3 border border-sky-300">
            <span className="text-sm font-bold">✎</span>
            <div className="flex flex-col">
              <span className="text-xs font-bold flex items-center gap-1 flex-wrap">
                <span className="opacity-75">Page</span>
                {groupEditStack.map((lvl, idx) => (
                  <React.Fragment key={lvl.id + '_' + idx}>
                    <span className="opacity-60">›</span>
                    <span className={idx === groupEditStack.length - 1 ? 'underline' : 'opacity-85'}>
                      {lvl.groupName}
                    </span>
                  </React.Fragment>
                ))}
              </span>
              <span className="text-[10.5px] text-sky-100">
                Edit, move, recolor, add, or delete objects inside this group. Double-click empty area or press Esc to finish.
              </span>
            </div>
            <div className="flex items-center gap-1.5 ml-2 shrink-0">
              {groupEditStack.length > 1 && (
                <button
                  onClick={() => handleExitGroupEdit(false)}
                  className="px-2.5 py-1 bg-white/20 hover:bg-white/30 text-white rounded text-xs font-semibold cursor-pointer border border-white/30"
                >
                  Back 1 Level
                </button>
              )}
              <button
                onClick={() => handleExitGroupEdit(true)}
                className="px-3 py-1 bg-white text-[#005a9e] hover:bg-sky-50 rounded text-xs font-bold shadow-xs cursor-pointer"
              >
                Finish Editing
              </button>
            </div>
          </div>
        )}

        {/* Live Symmetry Editing Banner */}
        {symmetryEditingConfig && (
          <div className="absolute top-4 left-1/2 -translate-x-1/2 z-50 bg-[#0078d7] text-white px-4 py-2 rounded-md shadow-2xl flex items-center gap-3 border border-sky-300">
            <IconSymmetryCreate className="w-5 h-5 text-white shrink-0" />
            <div className="flex flex-col">
              <span className="text-xs font-bold">
                Editing Symmetry ({symmetryEditingConfig.mirrorLines}{' '}
                {symmetryEditingConfig.mirrorLines === 1 ? 'Mirror Line' : 'Mirror Lines'} •{' '}
                {Math.round(symmetryEditingConfig.angleDeg)}°)
              </span>
              <span className="text-[10.5px] text-sky-100">
                Edit objects or drag the blue mirror axis/handle. Press Esc or Finish when done.
              </span>
            </div>
            <div className="flex items-center gap-1.5 ml-2 shrink-0">
              <button
                onClick={handleBreakSymmetryLink}
                className="px-2.5 py-1 bg-white/15 hover:bg-white/25 text-white rounded text-xs font-semibold cursor-pointer border border-white/30"
              >
                Break Link
              </button>
              <button
                onClick={handleRemoveSymmetry}
                className="px-2.5 py-1 bg-red-500/85 hover:bg-red-600 text-white rounded text-xs font-semibold cursor-pointer border border-red-300/40"
              >
                Remove
              </button>
              <button
                onClick={() => void handleFinishSymmetry()}
                className="px-3 py-1 bg-white text-[#005a9e] hover:bg-sky-50 rounded text-xs font-bold shadow-xs cursor-pointer"
              >
                Finish Editing Symmetry
              </button>
            </div>
          </div>
        )}

        {/* Default Homepage Screen Overlay with Page-Icon Shortcuts */}
        {showWelcomeScreen && (
          <div
            className={`absolute inset-0 z-40 flex flex-col items-center justify-start px-6 py-8 sm:px-10 sm:py-10 overflow-y-auto ${
              theme === 'dark' ? 'bg-[#3d4046] text-zinc-100' : 'bg-[#f3f4f6] text-zinc-900'
            }`}
          >
            <div className="max-w-5xl w-full space-y-8 my-auto">
              {/* Primary Page-Icon Shortcuts: New File · Open File · Recent File */}
              <section aria-label="Quick Start Shortcuts">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
                  {/* Shortcut 1: New File (Folded Page Icon) */}
                  <button
                    onClick={() => {
                      const isFreshInitial =
                        docTabs.length === 1 &&
                        activeDocTab === 'Untitled-1' &&
                        !hasCanvasObjects &&
                        !isDirty;
                      if (isFreshInitial) {
                        setShow3DModelingTab(false);
                        setShowWelcomeScreen(false);
                      } else {
                        handleNewDocument();
                      }
                    }}
                    className={`group flex flex-col items-center text-center px-6 py-7 rounded-lg border transition-all duration-150 cursor-pointer ${
                      theme === 'dark'
                        ? 'bg-[#494d55] border-[#5f646e] hover:border-[#38bdf8] hover:bg-[#50545d]'
                        : 'bg-white border-zinc-300 hover:border-[#0078d7] hover:shadow-sm'
                    }`}
                  >
                    <div className="relative mb-4 transition-transform duration-150 group-hover:-translate-y-0.5">
                      <svg
                        width="68"
                        height="84"
                        viewBox="0 0 68 84"
                        fill="none"
                        xmlns="http://www.w3.org/2000/svg"
                        aria-hidden="true"
                      >
                        <path
                          d="M6 4C6 2.34315 7.34315 1 9 1H47L63 17V80C63 81.6569 61.6569 83 60 83H9C7.34315 83 6 81.6569 6 80V4Z"
                          fill={theme === 'dark' ? '#33363c' : '#ffffff'}
                          stroke={theme === 'dark' ? '#7a808c' : '#cbd5e1'}
                          strokeWidth="1.5"
                        />
                        <path
                          d="M47 1V14C47 15.6569 48.3431 17 50 17H63L47 1Z"
                          fill={theme === 'dark' ? '#525761' : '#e2e8f0'}
                          stroke={theme === 'dark' ? '#7a808c' : '#cbd5e1'}
                          strokeWidth="1.25"
                          strokeLinejoin="round"
                        />
                        <rect
                          x="14"
                          y="14"
                          width="24"
                          height="2.5"
                          rx="1.25"
                          fill={theme === 'dark' ? '#565b66' : '#e2e8f0'}
                        />
                        <circle
                          cx="34.5"
                          cy="49"
                          r="13.5"
                          fill={theme === 'dark' ? '#0c4a6e' : '#e0f2fe'}
                          stroke="#0078d7"
                          strokeWidth="1.5"
                        />
                        <path
                          d="M34.5 43V55M28.5 49H40.5"
                          stroke={theme === 'dark' ? '#7dd3fc' : '#0078d7'}
                          strokeWidth="2.2"
                          strokeLinecap="round"
                        />
                      </svg>
                    </div>
                    <div className="text-sm font-semibold tracking-tight">New File</div>
                    <div
                      className={`text-xs mt-1 ${
                        theme === 'dark' ? 'text-zinc-300' : 'text-zinc-500'
                      }`}
                    >
                      Blank {pageConfig.preset} · {pageConfig.units} canvas
                    </div>
                  </button>

                  {/* Shortcut 2: Open File (Folded Page Icon with Open Arrow) */}
                  <button
                    onClick={() => {
                      fileInputRef.current?.click();
                    }}
                    className={`group flex flex-col items-center text-center px-6 py-7 rounded-lg border transition-all duration-150 cursor-pointer ${
                      theme === 'dark'
                        ? 'bg-[#494d55] border-[#5f646e] hover:border-emerald-400 hover:bg-[#50545d]'
                        : 'bg-white border-zinc-300 hover:border-emerald-600 hover:shadow-sm'
                    }`}
                  >
                    <div className="relative mb-4 transition-transform duration-150 group-hover:-translate-y-0.5">
                      <svg
                        width="68"
                        height="84"
                        viewBox="0 0 68 84"
                        fill="none"
                        xmlns="http://www.w3.org/2000/svg"
                        aria-hidden="true"
                      >
                        <path
                          d="M6 4C6 2.34315 7.34315 1 9 1H47L63 17V80C63 81.6569 61.6569 83 60 83H9C7.34315 83 6 81.6569 6 80V4Z"
                          fill={theme === 'dark' ? '#33363c' : '#ffffff'}
                          stroke={theme === 'dark' ? '#7a808c' : '#cbd5e1'}
                          strokeWidth="1.5"
                        />
                        <path
                          d="M47 1V14C47 15.6569 48.3431 17 50 17H63L47 1Z"
                          fill={theme === 'dark' ? '#525761' : '#e2e8f0'}
                          stroke={theme === 'dark' ? '#7a808c' : '#cbd5e1'}
                          strokeWidth="1.25"
                          strokeLinejoin="round"
                        />
                        <path
                          d="M21 41C21 39.8954 21.8954 39 23 39H30L32.5 42H46C47.1046 42 48 42.8954 48 44V58C48 59.1046 47.1046 60 46 60H23C21.8954 60 21 59.1046 21 58V41Z"
                          fill={theme === 'dark' ? '#064e3b' : '#d1fae5'}
                          stroke={theme === 'dark' ? '#34d399' : '#059669'}
                          strokeWidth="1.6"
                          strokeLinejoin="round"
                        />
                        <path
                          d="M34.5 55V46M34.5 46L30.5 50M34.5 46L38.5 50"
                          stroke={theme === 'dark' ? '#6ee7b7' : '#047857'}
                          strokeWidth="1.8"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                        <text
                          x="15"
                          y="73"
                          fill={theme === 'dark' ? '#9ca3af' : '#64748b'}
                          fontSize="8.5"
                          fontWeight="700"
                          fontFamily="monospace"
                        >
                          CDR · NDR
                        </text>
                      </svg>
                    </div>
                    <div className="text-sm font-semibold tracking-tight">Open File</div>
                    <div
                      className={`text-xs mt-1 ${
                        theme === 'dark' ? 'text-zinc-300' : 'text-zinc-500'
                      }`}
                    >
                      Browse .cdr, .pdf, .ndr, .svg, or .json
                    </div>
                  </button>

                  {/* Shortcut 3: Recent File (Stacked Folded Pages Icon) */}
                  <button
                    onClick={() => {
                      if (recentFiles.length > 0) {
                        handleOpenRecent(recentFiles[0].name);
                      } else {
                        const el = document.getElementById('nuradraw-recent-files-section');
                        el?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
                        showToast('No saved recent files yet — save or open a drawing first');
                      }
                    }}
                    className={`group flex flex-col items-center text-center px-6 py-7 rounded-lg border transition-all duration-150 cursor-pointer ${
                      theme === 'dark'
                        ? 'bg-[#494d55] border-[#5f646e] hover:border-amber-400 hover:bg-[#50545d]'
                        : 'bg-white border-zinc-300 hover:border-amber-600 hover:shadow-sm'
                    }`}
                  >
                    <div className="relative mb-4 transition-transform duration-150 group-hover:-translate-y-0.5">
                      <svg
                        width="68"
                        height="84"
                        viewBox="0 0 68 84"
                        fill="none"
                        xmlns="http://www.w3.org/2000/svg"
                        aria-hidden="true"
                      >
                        <path
                          d="M12 6C12 4.34315 13.3431 3 15 3H51L64 16V74C64 75.6569 62.6569 77 61 77H15C13.3431 77 12 75.6569 12 74V6Z"
                          fill={theme === 'dark' ? '#2c2f35' : '#f1f5f9'}
                          stroke={theme === 'dark' ? '#676d78' : '#cbd5e1'}
                          strokeWidth="1.25"
                        />
                        <path
                          d="M5 10C5 8.34315 6.34315 7 8 7H43L58 22V80C58 81.6569 56.6569 83 55 83H8C6.34315 83 5 81.6569 5 80V10Z"
                          fill={theme === 'dark' ? '#33363c' : '#ffffff'}
                          stroke={theme === 'dark' ? '#7a808c' : '#cbd5e1'}
                          strokeWidth="1.5"
                        />
                        <path
                          d="M43 7V19C43 20.6569 44.3431 22 46 22H58L43 7Z"
                          fill={theme === 'dark' ? '#525761' : '#e2e8f0'}
                          stroke={theme === 'dark' ? '#7a808c' : '#cbd5e1'}
                          strokeWidth="1.25"
                          strokeLinejoin="round"
                        />
                        <circle
                          cx="31.5"
                          cy="49"
                          r="12.5"
                          fill={theme === 'dark' ? '#451a03' : '#fef3c7'}
                          stroke={theme === 'dark' ? '#fbbf24' : '#d97706'}
                          strokeWidth="1.5"
                        />
                        <path
                          d="M31.5 42.5V49.5L36 52"
                          stroke={theme === 'dark' ? '#fcd34d' : '#b45309'}
                          strokeWidth="1.8"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      </svg>
                    </div>
                    <div className="text-sm font-semibold tracking-tight">Recent File</div>
                    <div
                      className={`text-xs mt-1 max-w-[200px] truncate tabular-nums ${
                        theme === 'dark' ? 'text-zinc-300' : 'text-zinc-500'
                      }`}
                    >
                      {recentFiles.length > 0
                        ? `${recentFiles[0].name} · ${recentFiles[0].savedAt}`
                        : 'No recent files yet'}
                    </div>
                  </button>
                </div>
              </section>

              {/* Recent Files Page-Icon Shelf */}
              <section id="nuradraw-recent-files-section" className="space-y-3">
                <div className="flex items-center justify-between gap-4">
                  <div className="flex items-center gap-2 text-xs font-semibold">
                    <span>Recent Files</span>
                    <span
                      className={`tabular-nums font-normal ${
                        theme === 'dark' ? 'text-zinc-400' : 'text-zinc-500'
                      }`}
                    >
                      · {recentFiles.length} saved
                    </span>
                  </div>
                  <div className="flex items-center gap-3">
                    <button
                      onClick={() => {
                        setShow3DModelingTab(false);
                        setShowWelcomeScreen(false);
                        openOrFocusDocker('ai_generate');
                      }}
                      className={`text-xs font-medium hover:underline cursor-pointer ${
                        theme === 'dark' ? 'text-sky-300' : 'text-[#0078d7]'
                      }`}
                    >
                      AI Vector Generate
                    </button>
                    {recentFiles.length > 0 && (
                      <button
                        onClick={handleClearRecentFiles}
                        className={`text-xs font-medium hover:underline cursor-pointer ${
                          theme === 'dark' ? 'text-zinc-400 hover:text-zinc-200' : 'text-zinc-500 hover:text-zinc-800'
                        }`}
                      >
                        Clear list
                      </button>
                    )}
                  </div>
                </div>

                {recentFiles.length > 0 ? (
                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-3.5">
                    {recentFiles.slice(0, 10).map((rf) => {
                      const ext = rf.name.includes('.')
                        ? rf.name.split('.').pop()?.toUpperCase() || 'NDR'
                        : 'NDR';
                      return (
                        <button
                          key={rf.name}
                          onClick={() => {
                            handleOpenRecent(rf.name);
                          }}
                          title={`Open ${rf.name}`}
                          className={`group flex flex-col items-center text-center p-3.5 rounded-lg border transition-all duration-150 cursor-pointer ${
                            theme === 'dark'
                              ? 'bg-[#494d55] border-[#5f646e] hover:border-sky-400 hover:bg-[#50545d]'
                              : 'bg-white border-zinc-300 hover:border-[#0078d7] hover:shadow-sm'
                          }`}
                        >
                          <div className="relative mb-2.5 transition-transform duration-150 group-hover:-translate-y-0.5">
                            <svg
                              width="52"
                              height="64"
                              viewBox="0 0 52 64"
                              fill="none"
                              xmlns="http://www.w3.org/2000/svg"
                              aria-hidden="true"
                            >
                              <path
                                d="M4 3C4 1.89543 4.89543 1 6 1H35L48 14V61C48 62.1046 47.1046 63 46 63H6C4.89543 63 4 62.1046 4 61V3Z"
                                fill={theme === 'dark' ? '#33363c' : '#ffffff'}
                                stroke={theme === 'dark' ? '#7a808c' : '#cbd5e1'}
                                strokeWidth="1.35"
                              />
                              <path
                                d="M35 1V11C35 12.6569 36.3431 14 38 14H48L35 1Z"
                                fill={theme === 'dark' ? '#525761' : '#e2e8f0'}
                                stroke={theme === 'dark' ? '#7a808c' : '#cbd5e1'}
                                strokeWidth="1.2"
                                strokeLinejoin="round"
                              />
                              <text
                                x="10"
                                y="55"
                                fill={theme === 'dark' ? '#9ca3af' : '#64748b'}
                                fontSize="7.5"
                                fontWeight="700"
                                fontFamily="monospace"
                              >
                                {ext.slice(0, 4)}
                              </text>
                            </svg>
                            <img
                              src="./assets/aistudio/file_icon_4603f4b9.png"
                              alt=""
                              className="w-5 h-5 object-contain absolute left-1/2 top-[44%] -translate-x-1/2 -translate-y-1/2 pointer-events-none"
                              draggable={false}
                            />
                          </div>
                          <span className="text-xs font-semibold truncate w-full">
                            {rf.name}
                          </span>
                          <span
                            className={`text-[11px] mt-0.5 tabular-nums ${
                              theme === 'dark' ? 'text-zinc-400' : 'text-zinc-500'
                            }`}
                          >
                            {rf.savedAt}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <div
                    className={`flex flex-col sm:flex-row items-center justify-between gap-4 px-5 py-4 rounded-lg border border-dashed ${
                      theme === 'dark'
                        ? 'bg-[#444850]/60 border-[#5f646e] text-zinc-300'
                        : 'bg-white/70 border-zinc-300 text-zinc-600'
                    }`}
                  >
                    <div className="flex items-center gap-3.5">
                      <svg
                        width="36"
                        height="44"
                        viewBox="0 0 52 64"
                        fill="none"
                        xmlns="http://www.w3.org/2000/svg"
                        className="shrink-0 opacity-75"
                        aria-hidden="true"
                      >
                        <path
                          d="M4 3C4 1.89543 4.89543 1 6 1H35L48 14V61C48 62.1046 47.1046 63 46 63H6C4.89543 63 4 62.1046 4 61V3Z"
                          fill={theme === 'dark' ? '#33363c' : '#ffffff'}
                          stroke={theme === 'dark' ? '#7a808c' : '#cbd5e1'}
                          strokeWidth="1.5"
                          strokeDasharray="3 2"
                        />
                        <path
                          d="M35 1V11C35 12.6569 36.3431 14 38 14H48L35 1Z"
                          fill={theme === 'dark' ? '#525761' : '#e2e8f0'}
                        />
                      </svg>
                      <div>
                        <div className="text-xs font-semibold">No recent files saved yet</div>
                        <div
                          className={`text-xs mt-0.5 ${
                            theme === 'dark' ? 'text-zinc-400' : 'text-zinc-500'
                          }`}
                        >
                          Saved or opened .ndr drawings appear here as quick page-icon shortcuts (up to 10).
                        </div>
                      </div>
                    </div>
                    <button
                      onClick={() => fileInputRef.current?.click()}
                      className={`px-3 py-1.5 text-xs font-medium rounded border transition cursor-pointer whitespace-nowrap shrink-0 ${
                        theme === 'dark'
                          ? 'bg-[#4f535b] border-[#666a72] text-zinc-200 hover:border-sky-400'
                          : 'bg-white border-zinc-300 text-zinc-700 hover:border-[#0078d7]'
                      }`}
                    >
                      Browse Computer
                    </button>
                  </div>
                )}
              </section>

              {/* Open Workspace Documents */}
              {docTabs.length > 0 && (
                <section className="space-y-2.5 pt-1">
                  <div className="text-xs font-semibold">
                    Open Documents
                    <span
                      className={`ml-2 font-normal tabular-nums ${
                        theme === 'dark' ? 'text-zinc-400' : 'text-zinc-500'
                      }`}
                    >
                      · {docTabs.length} active
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-2.5">
                    {docTabs.map((tab) => (
                      <button
                        key={tab}
                        onClick={() => handleSelectDocTab(tab)}
                        className={`px-3.5 py-2 rounded-md border text-xs font-medium cursor-pointer transition flex items-center gap-2.5 ${
                          theme === 'dark'
                            ? 'bg-[#494d55] border-[#5f646e] hover:border-sky-400'
                            : 'bg-white border-zinc-300 hover:border-[#0078d7]'
                        }`}
                      >
                        <img
                          src="./assets/aistudio/file_icon_4603f4b9.png"
                          alt=""
                          className="w-4 h-4 object-contain shrink-0"
                          draggable={false}
                        />
                        <span>{tab}</span>
                        <span
                          className={`text-[11px] tabular-nums ${
                            theme === 'dark' ? 'text-zinc-400' : 'text-zinc-500'
                          }`}
                        >
                          · {pageConfig.preset} ({pageConfig.units})
                        </span>
                      </button>
                    ))}
                  </div>
                </section>
              )}
            </div>
          </div>
        )}

        {/* Dedicated 3D Modeling Studio Tab (1. Modeling, 2. Modifiers, 3. Materials in Top Ribbon) */}
        {hasOpened3DTab && (
          <Studio3DWorkspace
            ref={studio3DRef}
            visible={show3DModelingTab && !showWelcomeScreen}
            theme={theme}
            active2DObject={selectedObject}
            onRenderSnapshotTo2D={handleRender3DSnapshotTo2D}
            onToast={showToast}
            onStateChange={setStudio3DState}
            onOpenMaterialEditor={() => setOpenMaterialEditorSignal((n) => n + 1)}
            onOpenModifiersPopover={() => setActive3DRibbonPopover('modifiers')}
          />
        )}

        {/* Collapsible Right Dockers System with Vertical Tab Strip (Matches image_e6758737.png) */}
        <DockersSidebar
          canvas={canvas}
          selectedObject={selectedObject}
          properties={properties}
          onUpdateProperties={handleUpdateProperties}
          pageConfig={pageConfig}
          pages={pages}
          activePageIndex={activePageIndex}
          onSelectPage={handleSelectPage}
          onAddPage={handleAddPage}
          multipageView={multipageView}
          onToggleMultipageView={() => setMultipageView((m) => !m)}
          onOpenInsertPageModal={handleOpenInsertPageModal}
          onOpenDuplicatePageModal={handleOpenDuplicatePageModal}
          onOpenRenamePageModal={handleOpenRenamePageModal}
          onOpenDeletePageModal={handleOpenDeletePageModal}
          onRenamePageDirect={handleRenamePageDirect}
          onOpenPageSetup={() => openPageSetup('size')}
          pageThumbnails={pageThumbnails}
          onSelectTool={handleSelectTool}
          onConvertToCurves={handleConvertToCurves}
          onTextAction={handleTextAction}
          onShapeOperation={handleShapeOperation}
          onGroup={handleGroup}
          onUngroup={handleUngroup}
          onEnterGroupEdit={(target) => handleEnterGroupEdit(target)}
          onExitGroupEdit={() => handleExitGroupEdit(false)}
          isGroupEditing={groupEditStack.length > 0}
          theme={theme}
          openDockers={openDockers}
          activeDockerId={activeDocker}
          onSelectDocker={(id) => setActiveDocker(id)}
          onAddDocker={openOrFocusDocker}
          onCloseDocker={closeDockerById}
          onResetDockers={resetDockers}
          onOpenAiSettings={() => openSettings('ai')}
          onOpenUserGuide={() => openUserGuide('getting_started')}
          findReplaceState={{
            tab: findReplaceTab,
            onChangeTab: setFindReplaceTab,
            findQuery,
            onChangeFindQuery: setFindQuery,
            replaceQuery,
            onChangeReplaceQuery: setReplaceQuery,
            caseSensitive: findCaseSensitive,
            onChangeCaseSensitive: setFindCaseSensitive,
            findColorHex,
            onChangeFindColorHex: setFindColorHex,
            replaceColorHex,
            onChangeReplaceColorHex: setReplaceColorHex,
            colorScope: findColorScope,
            onChangeColorScope: setFindColorScope,
            onFindNext: handleFindNextMatch,
            onReplaceCurrent: handleReplaceCurrentMatch,
            onReplaceAll: handleReplaceAllMatches,
          }}
          activeTool={activeTool}
          activeEffectDialog={activeEffectDialog}
          onCloseEffectDialog={() => setActiveEffectDialog(null)}
          activeAdjustEffect={activeAdjustEffect}
          onCloseAdjustEffect={() => setActiveAdjustEffect(null)}
          documentUnit={pageConfig.units}
          onFlattenToRaster={handleFlattenEffectsToRaster}
          onEffectUpdated={(label, replacement) => {
            pushHistory(label);
            const activeAfter = replacement || canvas?.getActiveObject() || null;
            setSelectedObject(activeAfter);
            syncSelectedObjectProperties(activeAfter);
            if (canvas) {
              socketService.sendCanvasUpdate(canvas.toObject(SERIALIZE_PROPERTIES as any), 'modify');
            }
          }}
          onToast={showToast}
          tray3DItems={tray3DItems}
          onAddSelectedTo3DTray={handleAddSelectedTo3DTray}
          onAddImageFileTo3DTray={handleAddImageFileTo3DTray}
          onApply3DTrayItem={handleApply3DTrayItem}
          onRename3DTrayItem={handleRename3DTrayItem}
          onDelete3DTrayItem={handleDelete3DTrayItem}
          onClear3DTray={handleClear3DTray}
          onOpen3DModeling={handleOpen3DModeling}
          onRefresh={() => {
            if (canvas) {
              const pSt = parametricStateRef.current;
              if (pSt.dimConstraints.length > 0 || pSt.geomConstraints.length > 0) {
                const active = canvas.getActiveObject();
                isSolvingParametricRef.current = true;
                try {
                  const isMulti = active?.type === 'activeselection';
                  const movedIds = isMulti
                    ? (active as fabric.ActiveSelection)
                        .getObjects()
                        .map((o) => (o as any).id as string | undefined)
                        .filter((id): id is string => Boolean(id))
                    : undefined;
                  const solved = solveParametricSystem(canvas, pSt, pageConfig.units, {
                    movedObjectId: active && !isMulti ? (active as any).id : undefined,
                    movedObjectIds: movedIds,
                    iterations: 10,
                  });
                  if (solved.nextState !== pSt) {
                    parametricStateRef.current = solved.nextState;
                    setParametricState(solved.nextState);
                  }
                  (canvas as any).fire('parametric:updated');
                } finally {
                  isSolvingParametricRef.current = false;
                }
              }
              canvas.renderAll();
              const activeAfter = canvas.getActiveObject() || null;
              setSelectedObject(activeAfter);
              syncSelectedObjectProperties(activeAfter);
            }
            scheduleDebouncedHistory('Docker Edit');
          }}
        />

        {/* Right-Side Vertical NuraDraw Color Palette (L-Click Fill, R-Click Outline) */}
        <ColorPalette
          currentFill={currentFill}
          currentStroke={currentStroke}
          onSelectFill={handleSelectFill}
          onSelectStroke={handleSelectStroke}
          theme={theme}
          activeTool={activeTool}
          onSelectTool={handleSelectTool}
          documentSwatches={currentDocumentPalette}
          onOpenPaletteEditor={handleOpenPaletteEditor}
        />
      </div>

      {/* Bottom Document Palette Strip (Auto-records selected colors for current document; Double-click -> Palette Editor) */}
      <DocumentPaletteBar
        swatches={currentDocumentPalette}
        currentFill={currentFill}
        currentStroke={currentStroke}
        onSelectFill={handleSelectFill}
        onSelectStroke={handleSelectStroke}
        onOpenPaletteEditor={handleOpenPaletteEditor}
        onAddExtractedColors={handleAddExtractedImageColors}
        externalDragHover={paletteImageDragHover}
        theme={theme}
      />

      {/* Bottom Status Bar */}
      <StatusBar
        cursorPos={cursorPos}
        selectionLabel={selectionLabel}
        zoomLevel={zoomLevel}
        onZoomChange={setZoomLevel}
        onZoomMode={handleZoomMode}
        pages={pages}
        activePageIndex={activePageIndex}
        onSelectPage={handleSelectPage}
        onAddPage={handleAddPage}
        theme={theme}
        currentFill={currentFill}
        currentStroke={currentStroke}
        orthoMode={!!snapConfig.orthoMode}
        onToggleOrtho={() =>
          setSnapConfig((prev) => {
            const next = !prev.orthoMode;
            showToast(next ? 'Ortho Mode: ON (0° / 90°)' : 'Ortho Mode: OFF');
            return { ...prev, orthoMode: next };
          })
        }
        is3DMode={show3DModelingTab}
        selected3DObjectName={
          studio3DState.sceneObjects.find((o) => o.id === studio3DState.selectedObjectId)?.name || null
        }
        selected3DPosition={
          studio3DState.sceneObjects.find((o) => o.id === studio3DState.selectedObjectId)?.position || null
        }
        scene3DUnit={studio3DState.unit || 'm'}
        onUpdate3DPosition={(axisIdx, val) =>
          studio3DRef.current?.updateTransformNumeric('pos', axisIdx, val)
        }
      />

      {/* Document Palette Editor & Nested Select Color Dialog */}
      <PaletteEditorModal
        isOpen={showPaletteEditor}
        swatches={currentDocumentPalette}
        initialSelectedIndex={paletteEditorSelectedIndex}
        documentName={documentName}
        onSave={handleSaveDocumentPalette}
        onClose={() => setShowPaletteEditor(false)}
      />

      {/* Save Drawing / Export Location & Rename Dialog */}
      <ExportModal
        canvas={canvas}
        pageConfig={pageConfig}
        documentName={documentName}
        isOpen={showExportModal}
        onClose={() => setShowExportModal(false)}
        defaultFormatExt={exportDefaultFormat}
        dialogMode={exportDialogMode}
        extraNdrData={
          canvas
            ? {
                pages,
                activePageIndex,
                pageCanvases: {
                  ...pageCanvasesRef.current,
                  [activePageIndex]: JSON.stringify(canvas.toObject(SERIALIZE_PROPERTIES as any)),
                },
                serializeProps: SERIALIZE_PROPERTIES,
                parametricState,
              }
            : undefined
        }
        pagesCount={pages.length}
        activePageIndex={activePageIndex}
        theme={theme}
        onExportSuccess={showToast}
        onSaveCompleted={(savedFilename) => {
          if (!canvas) return;
          const json = JSON.stringify(canvas.toObject(SERIALIZE_PROPERTIES as any));
          lastSavedSnapshotRef.current = json;
          setIsDirty(false);
          if (exportDialogMode === 'save' || /\.(ndr|nuradraw|json)$/i.test(savedFilename)) {
            renameActiveDocTab(savedFilename);
          }
          recordRecentFile(savedFilename, json);
        }}
      />

      {/* Parameters Manager Modal (PARAMETERS / PAR) */}
      <ParametersManagerModal
        isOpen={showParametersManager}
        onClose={() => setShowParametersManager(false)}
        canvas={canvas}
        parametricState={parametricState}
        onUpdateState={handleUpdateParametricState}
        onAutoConstrain={handleAutoConstrain}
        onAddDimConstraint={handleAddDimConstraint}
        onAddGeomConstraint={handleAddGeomConstraint}
        onStartParamPick={handleStartParamPick}
        unit={pageConfig.units}
        theme={theme}
      />

      {/* Random Filler Floating Tool Window (Tools -> Random Filler...) */}
      <RandomFillerModal
        canvas={canvas}
        pageConfig={pageConfig}
        isOpen={showRandomFillerModal}
        onClose={() => setShowRandomFillerModal(false)}
        theme={theme}
        onFillCommitted={(label, count) => {
          if (!canvas) return;
          setHasCanvasObjects(canvas.getObjects().length > 0);
          pushHistory(label);
          socketService.sendCanvasUpdate(canvas.toObject(SERIALIZE_PROPERTIES as any), 'modify');
          showToast(`Random Filler: placed ${count} object(s) inside target`);
        }}
        onToast={showToast}
      />

      {/* Metallic Text & Object Effect Floating Window (Text -> Metallic Text & Effect) */}
      <MetallicTextModal
        canvas={canvas}
        isOpen={showMetallicModal}
        initialPreset={metallicInitialPreset}
        onClose={() => {
          setShowMetallicModal(false);
          setMetallicInitialPreset(null);
        }}
        theme={theme}
        onCommitted={(label) => {
          if (!canvas) return;
          setSelectedObject(canvas.getActiveObject() || null);
          pushHistory(label);
          socketService.sendCanvasUpdate(canvas.toObject(SERIALIZE_PROPERTIES as any), 'modify');
        }}
        onToast={showToast}
      />

      {/* Text Menu Dialogs (Edit Text, Statistics, Change Case, Tabs, Columns, Bullets, Drop Cap, Encode) */}
      <TextToolsModals
        activeDialog={activeTextDialog}
        onClose={() => setActiveTextDialog(null)}
        canvas={canvas}
        selectedObject={selectedObject}
        theme={theme}
        onCanvasUpdated={() => {
          pushHistory();
          setSelectedObject(canvas?.getActiveObject() || null);
        }}
        onToast={showToast}
      />

      {/* Fit Text to Path / Curve to Text Options & Live Adjustment Modal */}
      <FitTextToPathModal
        isOpen={showFitTextModal}
        onClose={() => {
          setShowFitTextModal(false);
          setFitTextPathTarget(null);
          setFitTextGroupTarget(null);
          setFitTextTextSource(null);
        }}
        canvas={canvas}
        targetPathObj={fitTextPathTarget}
        targetGroupObj={fitTextGroupTarget}
        sourceTextObj={fitTextTextSource}
        onPickPathFromCanvas={(srcText) => {
          if (srcText) {
            fitTextSourceRef.current = srcText;
            setFitTextPicking(true);
            showToast('Click any shape, ellipse, circle, or path to fit text onto it');
          }
        }}
        defaultFontFamily={properties.fontFamily || 'Arial'}
        defaultFontSize={properties.fontSize || 28}
        defaultFill={currentFill === 'transparent' ? '#111827' : currentFill}
        theme={theme}
        onApplied={(newGrp) => {
          setSelectedObject(newGrp);
          pushHistory('Curve to Text');
          if (canvas) {
            socketService.sendCanvasUpdate(canvas.toObject(SERIALIZE_PROPERTIES as any), 'modify');
          }
          showToast('Applied Curve to Text');
        }}
      />

      {/* Macros & Built-in Automation Scripts Modal */}
      <MacrosModal
        dialog={activeMacroDialog}
        canvas={canvas}
        pageConfig={pageConfig}
        theme={theme}
        onClose={() => setActiveMacroDialog(null)}
        onSwitchDialog={(next) => setActiveMacroDialog(next)}
        onCommitted={(historyLabel, toastMsg) => {
          setSelectedObject(canvas?.getActiveObject() || null);
          pushHistory(historyLabel);
          if (canvas) {
            socketService.sendCanvasUpdate(canvas.toObject(SERIALIZE_PROPERTIES as any), 'modify');
          }
          showToast(toastMsg);
        }}
        onToast={showToast}
      />

      {/* Bitmaps Menu Dialogs (Edit Bitmap, Resample, Manually Inflate, Centerline/Outline Trace, Bitmap Mask) */}
      <BitmapToolsModal
        dialog={activeBitmapDialog}
        canvas={canvas}
        selectedObject={selectedObject}
        theme={theme}
        onClose={() => setActiveBitmapDialog(null)}
        onCompleted={(nextObj, historyLabel, toastMsg) => {
          setSelectedObject(nextObj);
          pushHistory(historyLabel);
          if (canvas) {
            socketService.sendCanvasUpdate(canvas.toObject(SERIALIZE_PROPERTIES as any), 'modify');
          }
          showToast(toastMsg);
        }}
      />

      {/* Vector QR Code Generator Modal */}
      <QrCodeModal
        isOpen={showQrCodeModal}
        onClose={() => setShowQrCodeModal(false)}
        canvas={canvas}
        selectedObject={selectedObject}
        pageConfig={pageConfig}
        theme={theme}
        onCanvasUpdated={(label) => {
          pushHistory(label);
          setSelectedObject(canvas?.getActiveObject() || null);
          if (canvas) {
            socketService.sendCanvasUpdate(canvas.toObject(SERIALIZE_PROPERTIES as any), 'modify');
          }
        }}
        onToast={showToast}
      />

      {/* Dieline Notch Tool Window */}
      <NotchToolModal
        isOpen={showNotchModal}
        onClose={() => setShowNotchModal(false)}
        canvas={canvas}
        selectedObject={selectedObject}
        documentUnit={pageConfig.units}
        theme={theme}
        onSelectionSync={(nextObj) => {
          setSelectedObject(nextObj);
        }}
        onCommitHistory={(label) => {
          pushHistory(label);
          if (canvas) {
            socketService.sendCanvasUpdate(canvas.toObject(SERIALIZE_PROPERTIES as any), 'modify');
          }
        }}
        onToast={showToast}
      />

      {/* NuraDraw Fountain Fill Modal (F11) */}
      <FountainFillModal
        isOpen={showFountainFillModal}
        onClose={() => setShowFountainFillModal(false)}
        canvas={canvas}
        selectedObject={selectedObject}
        currentFill={currentFill}
        theme={theme}
        onApplied={(label) => {
          pushHistory(label || 'Fountain Fill');
          setSelectedObject(canvas?.getActiveObject() || null);
          if (canvas) {
            socketService.sendCanvasUpdate(canvas.toObject(SERIALIZE_PROPERTIES as any), 'modify');
          }
        }}
        onToast={showToast}
      />

      {/* Outline Color & Pen Modal (F12) */}
      <OutlineColorModal
        isOpen={showOutlineColorModal}
        onClose={() => setShowOutlineColorModal(false)}
        canvas={canvas}
        selectedObject={selectedObject}
        currentStroke={currentStroke}
        theme={theme}
        onApplied={(nextColor, nextWidth) => {
          setCurrentStroke(nextColor);
          setProperties((prev) => ({ ...prev, stroke: nextColor, strokeWidth: nextWidth }));
          pushHistory('Outline Color');
          if (canvas) {
            socketService.sendCanvasUpdate(canvas.toObject(SERIALIZE_PROPERTIES as any), 'modify');
          }
        }}
        onToast={showToast}
      />

      {/* Floating Draggable Project Timer Window */}
      <ProjectTimerWindow
        isOpen={showProjectTimer}
        onClose={() => setShowProjectTimer(false)}
        projectName={documentName || activeDocTab}
        timerState={currentTimerState}
        onPlay={handleTimerPlay}
        onPause={handleTimerPause}
        onStop={() => {
          const hadSec = currentTimerState.sessionSeconds;
          handleTimerStop();
          if (hadSec > 0) {
            showToast(`Session logged (${formatDurationHMS(hadSec)})`);
          }
        }}
        onReset={() => {
          handleTimerReset();
          showToast('Project timer reset to 00:00:00');
        }}
        autoTrackEnabled={autoTrackTimer}
        onToggleAutoTrack={() => setAutoTrackTimer((v) => !v)}
        theme={theme}
      />

      {/* NuraDraw Settings / Options Modal */}
      <SettingsModal
        isOpen={showSettingsModal}
        onClose={() => setShowSettingsModal(false)}
        initialTab={settingsInitialTab}
        theme={theme}
        onThemeChange={handleThemeChange}
        pageConfig={pageConfig}
        onUpdatePageConfig={handleUpdatePageConfig}
        workspaceBg={workspaceBg}
        onWorkspaceBgChange={handleWorkspaceBgChange}
        currentUser={currentUser}
        onUpdateUserName={handleUpdateUserName}
        customShortcuts={customShortcuts}
        onShortcutsChange={setCustomShortcuts}
      />

      {/* NuraDraw Complete User Guide Modal */}
      <NuraUserGuideModal
        isOpen={showUserGuideModal}
        onClose={() => setShowUserGuideModal(false)}
        initialSection={userGuideSection}
        theme={theme}
        customShortcuts={customShortcuts}
        onOpenShortcutSettings={() => openSettings('shortcuts')}
      />

      {/* Interactive Text Character Feature Popup (Numerator / Denominator / Remove) */}
      <TextOpenTypePopup
        info={textOpenTypeInfo}
        isOpen={showTextOpenTypeMenu}
        onToggleOpen={() => setShowTextOpenTypeMenu((v) => !v)}
        onClose={() => setShowTextOpenTypeMenu(false)}
        onApplyAction={handleApplyTextScriptAction}
        theme={theme}
      />

      {/* NuraDraw Page Setup Modal */}
      <PageSetupModal
        isOpen={showPageSetupModal}
        onClose={() => setShowPageSetupModal(false)}
        pageConfig={pageConfig}
        onUpdatePageConfig={handleUpdatePageConfig}
        totalPagesCount={pages.length}
        activePageIndex={activePageIndex}
        theme={theme}
        initialTab={pageSetupTab}
      />

      {/* New from Template Modal */}
      {showTemplateModal && (
        <div className="fixed inset-0 bg-black/25 flex items-center justify-center z-50 select-none font-sans print:hidden">
          <div className={`border rounded-md w-[520px] max-w-[95vw] shadow-2xl overflow-hidden ${toolWinShellCls}`}>
            <div className={`px-4 py-2.5 flex items-center justify-between border-b ${toolWinHeaderCls}`}>
              <h3 className="font-semibold text-xs">New from Template</h3>
              <button onClick={() => setShowTemplateModal(false)} className={toolWinCloseBtnCls} title="Close">✕</button>
            </div>
            <div className="p-4 grid grid-cols-2 gap-2.5 max-h-72 overflow-y-auto">
              {[
                { name: 'A4 Poster Portrait', preset: 'A4', w: 794, h: 1123, units: 'mm' as const },
                { name: 'Business Card (85×55mm)', preset: 'Custom', w: 321, h: 208, units: 'mm' as const },
                { name: 'Social Square (1080×1080)', preset: 'Custom', w: 1080, h: 1080, units: 'px' as const },
                { name: 'A3 Blueprint Landscape', preset: 'A3', w: 1587, h: 1123, units: 'mm' as const },
              ].map((t) => (
                <button
                  key={t.name}
                  onClick={() => {
                    handleNewDocument();
                    handleUpdatePageConfig({ preset: t.preset, width: t.w, height: t.h, units: t.units });
                    setShowTemplateModal(false);
                    showToast(`Created from template "${t.name}"`);
                  }}
                  className={`p-3 rounded border hover:border-[#0078d7] text-left transition cursor-pointer ${toolWinCardCls}`}
                >
                  <div className="font-semibold text-xs">{t.name}</div>
                  <div className={`text-[11px] mt-0.5 ${toolWinMutedCls}`}>{t.w} × {t.h} px ({t.units})</div>
                </button>
              ))}
              {customTemplates.map((ct) => (
                <button
                  key={ct.id}
                  onClick={async () => {
                    if (!canvas) return;
                    handleNewDocument();
                    handleUpdatePageConfig(ct.pageConfig);
                    await canvas.loadFromJSON(ct.canvasData);
                    canvas.requestRenderAll();
                    setShowTemplateModal(false);
                    showToast(`Loaded custom template "${ct.name}"`);
                  }}
                  className={`p-3 rounded border text-left transition cursor-pointer ${
                    isDarkTheme
                      ? 'border-emerald-700/60 bg-emerald-950/30 hover:border-emerald-400 text-emerald-200'
                      : 'border-emerald-300 bg-emerald-50 hover:border-emerald-500 text-emerald-900'
                  }`}
                >
                  <div className="font-semibold text-xs">{ct.name}</div>
                  <div className={`text-[11px] mt-0.5 ${toolWinMutedCls}`}>Saved User Template</div>
                </button>
              ))}
            </div>
            <div className={`px-4 py-2.5 border-t flex justify-end ${toolWinFooterCls}`}>
              <button onClick={() => setShowTemplateModal(false)} className={`px-3 py-1 rounded text-xs ${toolWinSecBtnCls}`}>Close</button>
            </div>
          </div>
        </div>
      )}

      {/* Open from Cloud Workspace Modal */}
      {showCloudModal && (
        <div className="fixed inset-0 bg-black/25 flex items-center justify-center z-50 select-none font-sans print:hidden">
          <div className={`border rounded-md w-[460px] max-w-[95vw] shadow-2xl overflow-hidden ${toolWinShellCls}`}>
            <div className={`px-4 py-2.5 flex items-center justify-between border-b ${toolWinHeaderCls}`}>
              <h3 className="font-semibold text-xs">Open from Cloud Workspace</h3>
              <button onClick={() => setShowCloudModal(false)} className={toolWinCloseBtnCls} title="Close">✕</button>
            </div>
            <div className="p-4 space-y-2 max-h-64 overflow-y-auto">
              {cloudDocs.length === 0 ? (
                <div className={`text-xs italic py-6 text-center ${toolWinMutedCls}`}>
                  No cloud documents saved yet. Use File → Save to Cloud... first.
                </div>
              ) : (
                cloudDocs.map((doc) => (
                  <button
                    key={doc.id}
                    onClick={async () => {
                      if (!canvas) return;
                      handleUpdatePageConfig(doc.pageConfig);
                      await canvas.loadFromJSON(doc.canvasData);
                      canvas.requestRenderAll();
                      renameActiveDocTab(doc.name);
                      lastSavedSnapshotRef.current = JSON.stringify(doc.canvasData);
                      setIsDirty(false);
                      setHasCanvasObjects(canvas.getObjects().length > 0);
                      setShow3DModelingTab(false);
                      setShowWelcomeScreen(false);
                      setShowCloudModal(false);
                      showToast(`Loaded "${doc.name}" from Cloud`);
                    }}
                    className={`w-full p-2.5 rounded border hover:border-[#0078d7] flex items-center justify-between text-left transition cursor-pointer ${toolWinCardCls}`}
                  >
                    <span className="font-semibold text-xs">{doc.name}</span>
                    <span className={`text-[10px] ${toolWinMutedCls}`}>{doc.savedAt}</span>
                  </button>
                ))
              )}
            </div>
            <div className={`px-4 py-2.5 border-t flex justify-end gap-2 ${toolWinFooterCls}`}>
              <button
                onClick={() => {
                  handleSaveToCloud();
                }}
                className="px-3.5 py-1 bg-[#0078d7] hover:bg-[#0063b1] rounded text-xs text-white font-semibold cursor-pointer"
              >
                Save Current to Cloud
              </button>
              <button onClick={() => setShowCloudModal(false)} className={`px-3 py-1 rounded text-xs ${toolWinSecBtnCls}`}>Close</button>
            </div>
          </div>
        </div>
      )}

      {/* Print Merge Wizard Modal (File > Print Merge > Create/Load Print Merge...) */}
      <PrintMergeWizardModal
        isOpen={showPrintMergeWizard}
        onClose={() => setShowPrintMergeWizard(false)}
        initialDataset={printMergeDataset}
        theme={theme}
        onFinish={(dataset) => {
          setPrintMergeDataset(dataset);
          setShowPrintMergeWizard(false);
          setShowPrintMergeToolbar(true);
          showToast(`Print Merge ready: ${dataset.fields.length} fields, ${getActiveMergeRecords(dataset).length} records`);
        }}
      />

      {/* Classic 6-Tab Print Dialog (Ctrl+P / File > Print...) */}
      <PrintDialogModal
        isOpen={showPrintDialogModal}
        onClose={() => setShowPrintDialogModal(false)}
        documentName={documentName}
        pageConfig={pageConfig}
        pages={pages}
        activePageIndex={activePageIndex}
        pageImages={printPreviewImages}
        hasSelection={Boolean(selectedObject)}
        selectionImage={printSelectionImage}
        theme={theme}
        onToast={showToast}
      />

      {/* Copy Properties From Modal */}
      {showCopyPropsModal && (
        <div className="fixed inset-0 bg-black/25 flex items-center justify-center z-50 select-none font-sans print:hidden">
          <div className={`border rounded-md w-[380px] max-w-[95vw] shadow-2xl overflow-hidden ${toolWinShellCls}`}>
            <div className={`px-4 py-2.5 flex items-center justify-between border-b ${toolWinHeaderCls}`}>
              <h3 className="font-semibold text-xs">Copy Properties From...</h3>
              <button onClick={() => setShowCopyPropsModal(false)} className={toolWinCloseBtnCls} title="Close">✕</button>
            </div>
            <div className="p-4 space-y-3 text-xs">
              <div>
                <label className={`block mb-1 font-medium ${toolWinLabelCls}`}>Source Object on Canvas</label>
                <select
                  value={copyPropsSourceId}
                  onChange={(e) => setCopyPropsSourceId(e.target.value)}
                  className={`w-full border rounded px-2.5 py-1.5 outline-none ${toolWinInputCls}`}
                >
                  {(canvas?.getObjects() || []).map((o, idx) => {
                    if (o === selectedObject || o.selectable === false) return null;
                    const val = (o as any).id || String(idx);
                    return (
                      <option key={val} value={val}>
                        {getObjectLabel(o)}
                      </option>
                    );
                  })}
                </select>
              </div>
              <div className="space-y-2 pt-1">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input type="checkbox" className="accent-[#0078d7]" checked={copyPropsStrokeWidth} onChange={(e) => setCopyPropsStrokeWidth(e.target.checked)} />
                  <span>Outline Pen (Width)</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input type="checkbox" className="accent-[#0078d7]" checked={copyPropsStrokeColor} onChange={(e) => setCopyPropsStrokeColor(e.target.checked)} />
                  <span>Outline Color</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input type="checkbox" className="accent-[#0078d7]" checked={copyPropsFill} onChange={(e) => setCopyPropsFill(e.target.checked)} />
                  <span>Fill</span>
                </label>
              </div>
            </div>
            <div className={`px-4 py-2.5 border-t flex justify-end gap-2 ${toolWinFooterCls}`}>
              <button onClick={() => setShowCopyPropsModal(false)} className={`px-3 py-1 rounded text-xs ${toolWinSecBtnCls}`}>Cancel</button>
              <button onClick={handleApplyCopyProperties} className="px-4 py-1 bg-[#0078d7] hover:bg-[#0063b1] text-white rounded text-xs font-semibold cursor-pointer">OK</button>
            </div>
          </div>
        </div>
      )}

      {/* Paste Special Modal */}
      {showPasteSpecialModal && (
        <div className="fixed inset-0 bg-black/25 flex items-center justify-center z-50 select-none font-sans print:hidden">
          <div className={`border rounded-md w-[360px] max-w-[95vw] shadow-2xl overflow-hidden ${toolWinShellCls}`}>
            <div className={`px-4 py-2.5 flex items-center justify-between border-b ${toolWinHeaderCls}`}>
              <h3 className="font-semibold text-xs">Paste Special</h3>
              <button onClick={() => setShowPasteSpecialModal(false)} className={toolWinCloseBtnCls} title="Close">✕</button>
            </div>
            <div className="p-4 space-y-2.5 text-xs">
              <label className={`flex items-center gap-2.5 p-2.5 rounded border cursor-pointer ${toolWinCardCls}`}>
                <input
                  type="radio"
                  name="pasteSpecial"
                  className="accent-[#0078d7]"
                  checked={pasteSpecialFormat === 'vector'}
                  onChange={() => setPasteSpecialFormat('vector')}
                />
                <div>
                  <div className="font-semibold">NuraDraw Vector Object</div>
                  <div className={`text-[11px] ${toolWinMutedCls}`}>Paste full fill, outline, curves &amp; attributes</div>
                </div>
              </label>
              <label className={`flex items-center gap-2.5 p-2.5 rounded border cursor-pointer ${toolWinCardCls}`}>
                <input
                  type="radio"
                  name="pasteSpecial"
                  className="accent-[#0078d7]"
                  checked={pasteSpecialFormat === 'outline'}
                  onChange={() => setPasteSpecialFormat('outline')}
                />
                <div>
                  <div className="font-semibold">Outline / Wireframe Only</div>
                  <div className={`text-[11px] ${toolWinMutedCls}`}>Strip fill and preserve vector stroke path</div>
                </div>
              </label>
              <label className={`flex items-center gap-2.5 p-2.5 rounded border cursor-pointer ${toolWinCardCls}`}>
                <input
                  type="radio"
                  name="pasteSpecial"
                  className="accent-[#0078d7]"
                  checked={pasteSpecialFormat === 'text'}
                  onChange={() => setPasteSpecialFormat('text')}
                />
                <div>
                  <div className="font-semibold">Unformatted Text</div>
                  <div className={`text-[11px] ${toolWinMutedCls}`}>Paste as editable plain Artistic Text</div>
                </div>
              </label>
            </div>
            <div className={`px-4 py-2.5 border-t flex justify-end gap-2 ${toolWinFooterCls}`}>
              <button onClick={() => setShowPasteSpecialModal(false)} className={`px-3 py-1 rounded text-xs ${toolWinSecBtnCls}`}>Cancel</button>
              <button onClick={handleApplyPasteSpecial} className="px-4 py-1 bg-[#0078d7] hover:bg-[#0063b1] text-white rounded text-xs font-semibold cursor-pointer">Paste</button>
            </div>
          </div>
        </div>
      )}

      {/* Find and Replace is now hosted as a theme-matched Docker tab inside DockersSidebar */}

      {/* Step and Repeat Modal (Ctrl+Shift+D) */}
      {showStepRepeatModal && (
        <div className="fixed inset-0 bg-black/25 flex items-center justify-center z-50 select-none font-sans print:hidden">
          <div className={`border rounded-md w-[380px] max-w-[95vw] shadow-2xl overflow-hidden ${toolWinShellCls}`}>
            <div className={`px-4 py-2.5 flex items-center justify-between border-b ${toolWinHeaderCls}`}>
              <h3 className="font-semibold text-xs">Step and Repeat (Ctrl+Shift+D)</h3>
              <button onClick={() => setShowStepRepeatModal(false)} className={toolWinCloseBtnCls} title="Close">✕</button>
            </div>
            <div className="p-4 grid grid-cols-2 gap-3 text-xs">
              <div>
                <label className={`block mb-1 font-medium ${toolWinLabelCls}`}>Horizontal Copies</label>
                <input
                  type="number"
                  min={1}
                  max={20}
                  value={stepCols}
                  onChange={(e) => setStepCols(Number(e.target.value) || 1)}
                  className={`w-full border rounded px-2.5 py-1.5 outline-none ${toolWinInputCls}`}
                />
              </div>
              <div>
                <label className={`block mb-1 font-medium ${toolWinLabelCls}`}>Vertical Copies</label>
                <input
                  type="number"
                  min={1}
                  max={20}
                  value={stepRows}
                  onChange={(e) => setStepRows(Number(e.target.value) || 1)}
                  className={`w-full border rounded px-2.5 py-1.5 outline-none ${toolWinInputCls}`}
                />
              </div>
              <div>
                <label className={`block mb-1 font-medium ${toolWinLabelCls}`}>Horizontal Offset (px or unit)</label>
                <input
                  type="text"
                  value={modalUnitDraft?.key === 'stepOffsetX' ? modalUnitDraft.value : String(stepOffsetX)}
                  onFocus={(e) => {
                    setModalUnitDraft({ key: 'stepOffsetX', value: String(stepOffsetX) });
                    e.currentTarget.select();
                  }}
                  onChange={(e) => setModalUnitDraft({ key: 'stepOffsetX', value: e.target.value })}
                  onBlur={() => {
                    if (modalSkipBlurCommitRef.current) {
                      modalSkipBlurCommitRef.current = false;
                      setModalUnitDraft(null);
                      return;
                    }
                    if (modalUnitDraft?.key === 'stepOffsetX') {
                      const px = parseMeasurementToPx(modalUnitDraft.value, 'px');
                      if (px !== null) setStepOffsetX(px);
                      setModalUnitDraft(null);
                    }
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      if (modalUnitDraft?.key === 'stepOffsetX') {
                        const px = parseMeasurementToPx(modalUnitDraft.value, 'px');
                        if (px !== null) setStepOffsetX(px);
                        setModalUnitDraft(null);
                      }
                      e.currentTarget.blur();
                    } else if (e.key === 'Escape') {
                      e.preventDefault();
                      modalSkipBlurCommitRef.current = true;
                      setModalUnitDraft(null);
                      e.currentTarget.blur();
                    }
                  }}
                  title="Supports multi-unit input (e.g. 40, 1&quot;, 25.4mm)"
                  className={`w-full border rounded px-2.5 py-1.5 outline-none font-mono ${toolWinInputCls}`}
                />
              </div>
              <div>
                <label className={`block mb-1 font-medium ${toolWinLabelCls}`}>Vertical Offset (px or unit)</label>
                <input
                  type="text"
                  value={modalUnitDraft?.key === 'stepOffsetY' ? modalUnitDraft.value : String(stepOffsetY)}
                  onFocus={(e) => {
                    setModalUnitDraft({ key: 'stepOffsetY', value: String(stepOffsetY) });
                    e.currentTarget.select();
                  }}
                  onChange={(e) => setModalUnitDraft({ key: 'stepOffsetY', value: e.target.value })}
                  onBlur={() => {
                    if (modalSkipBlurCommitRef.current) {
                      modalSkipBlurCommitRef.current = false;
                      setModalUnitDraft(null);
                      return;
                    }
                    if (modalUnitDraft?.key === 'stepOffsetY') {
                      const px = parseMeasurementToPx(modalUnitDraft.value, 'px');
                      if (px !== null) setStepOffsetY(px);
                      setModalUnitDraft(null);
                    }
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      if (modalUnitDraft?.key === 'stepOffsetY') {
                        const px = parseMeasurementToPx(modalUnitDraft.value, 'px');
                        if (px !== null) setStepOffsetY(px);
                        setModalUnitDraft(null);
                      }
                      e.currentTarget.blur();
                    } else if (e.key === 'Escape') {
                      e.preventDefault();
                      modalSkipBlurCommitRef.current = true;
                      setModalUnitDraft(null);
                      e.currentTarget.blur();
                    }
                  }}
                  title="Supports multi-unit input (e.g. 0, 1&quot;, 25.4mm)"
                  className={`w-full border rounded px-2.5 py-1.5 outline-none font-mono ${toolWinInputCls}`}
                />
              </div>
            </div>
            <div className={`px-4 py-2.5 border-t flex justify-end gap-2 ${toolWinFooterCls}`}>
              <button onClick={() => setShowStepRepeatModal(false)} className={`px-3 py-1 rounded text-xs ${toolWinSecBtnCls}`}>Cancel</button>
              <button
                onClick={() => handleApplyStepAndRepeat()}
                disabled={!selectedObject}
                className="px-4 py-1 bg-[#0078d7] hover:bg-[#0063b1] disabled:opacity-40 text-white rounded text-xs font-semibold cursor-pointer"
              >
                Apply
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Multipage View is now rendered directly inside the center canvas workspace via MultipageSpreadView */}

      {/* Insert Page Modal */}
      {showInsertPageModal && (
        <div className="fixed inset-0 bg-black/25 flex items-center justify-center z-50 select-none font-sans print:hidden">
          <div className={`border rounded-md w-[380px] max-w-[95vw] shadow-2xl overflow-hidden ${toolWinShellCls}`}>
            <div className={`px-4 py-2.5 flex items-center justify-between border-b ${toolWinHeaderCls}`}>
              <h3 className="font-semibold text-xs">Insert Page</h3>
              <button onClick={() => setShowInsertPageModal(false)} className={toolWinCloseBtnCls} title="Close">✕</button>
            </div>
            <div className="p-4 space-y-3 text-xs">
              <div>
                <label className={`block mb-1 font-medium ${toolWinLabelCls}`}>Number of Pages</label>
                <input
                  type="number"
                  min={1}
                  max={50}
                  value={insertPageCount}
                  onChange={(e) => setInsertPageCount(Number(e.target.value) || 1)}
                  className={`w-full border rounded px-2.5 py-1.5 outline-none ${toolWinInputCls}`}
                />
              </div>
              <div className="flex items-center gap-4">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="radio"
                    className="accent-[#0078d7]"
                    checked={insertPagePlacement === 'before'}
                    onChange={() => setInsertPagePlacement('before')}
                  />
                  <span>Before</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="radio"
                    className="accent-[#0078d7]"
                    checked={insertPagePlacement === 'after'}
                    onChange={() => setInsertPagePlacement('after')}
                  />
                  <span>After</span>
                </label>
              </div>
              <div>
                <label className={`block mb-1 font-medium ${toolWinLabelCls}`}>Existing Page (1–{pages.length})</label>
                <input
                  type="number"
                  min={1}
                  max={pages.length}
                  value={insertPageTarget}
                  onChange={(e) => setInsertPageTarget(Number(e.target.value) || 1)}
                  className={`w-full border rounded px-2.5 py-1.5 outline-none ${toolWinInputCls}`}
                />
              </div>
            </div>
            <div className={`px-4 py-2.5 border-t flex justify-end gap-2 ${toolWinFooterCls}`}>
              <button onClick={() => setShowInsertPageModal(false)} className={`px-3 py-1 rounded text-xs ${toolWinSecBtnCls}`}>Cancel</button>
              <button onClick={handleApplyInsertPages} className="px-4 py-1 bg-[#0078d7] hover:bg-[#0063b1] text-white rounded text-xs font-semibold cursor-pointer">OK</button>
            </div>
          </div>
        </div>
      )}

      {/* Duplicate Page Modal */}
      {showDuplicatePageModal && (
        <div className="fixed inset-0 bg-black/25 flex items-center justify-center z-50 select-none font-sans print:hidden">
          <div className={`border rounded-md w-[380px] max-w-[95vw] shadow-2xl overflow-hidden ${toolWinShellCls}`}>
            <div className={`px-4 py-2.5 flex items-center justify-between border-b ${toolWinHeaderCls}`}>
              <h3 className="font-semibold text-xs">Duplicate Page ({pageConfig.name})</h3>
              <button onClick={() => setShowDuplicatePageModal(false)} className={toolWinCloseBtnCls} title="Close">✕</button>
            </div>
            <div className="p-4 space-y-3 text-xs">
              <div className={toolWinLabelCls}>Insert Duplicate Page:</div>
              <div className="flex items-center gap-4">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="radio"
                    className="accent-[#0078d7]"
                    checked={dupPagePlacement === 'before'}
                    onChange={() => setDupPagePlacement('before')}
                  />
                  <span>Before selected page</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="radio"
                    className="accent-[#0078d7]"
                    checked={dupPagePlacement === 'after'}
                    onChange={() => setDupPagePlacement('after')}
                  />
                  <span>After selected page</span>
                </label>
              </div>
              <label className="flex items-center gap-2 cursor-pointer pt-1">
                <input
                  type="checkbox"
                  className="accent-[#0078d7]"
                  checked={dupCopyContents}
                  onChange={(e) => setDupCopyContents(e.target.checked)}
                />
                <span>Copy layers and their contents</span>
              </label>
            </div>
            <div className={`px-4 py-2.5 border-t flex justify-end gap-2 ${toolWinFooterCls}`}>
              <button onClick={() => setShowDuplicatePageModal(false)} className={`px-3 py-1 rounded text-xs ${toolWinSecBtnCls}`}>Cancel</button>
              <button onClick={handleApplyDuplicatePage} className="px-4 py-1 bg-[#0078d7] hover:bg-[#0063b1] text-white rounded text-xs font-semibold cursor-pointer">OK</button>
            </div>
          </div>
        </div>
      )}

      {/* Rename Page Modal */}
      {showRenamePageModal && (
        <div className="fixed inset-0 bg-black/25 flex items-center justify-center z-50 select-none font-sans print:hidden">
          <div className={`border rounded-md w-[360px] max-w-[95vw] shadow-2xl overflow-hidden ${toolWinShellCls}`}>
            <div className={`px-4 py-2.5 flex items-center justify-between border-b ${toolWinHeaderCls}`}>
              <h3 className="font-semibold text-xs">Rename Page</h3>
              <button onClick={() => setShowRenamePageModal(false)} className={toolWinCloseBtnCls} title="Close">✕</button>
            </div>
            <div className="p-4 text-xs">
              <label className={`block mb-1 font-medium ${toolWinLabelCls}`}>Page Name</label>
              <input
                type="text"
                autoFocus
                value={renamePageValue}
                onChange={(e) => setRenamePageValue(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleApplyRenamePage();
                }}
                className={`w-full border rounded px-2.5 py-1.5 outline-none ${toolWinInputCls}`}
              />
            </div>
            <div className={`px-4 py-2.5 border-t flex justify-end gap-2 ${toolWinFooterCls}`}>
              <button onClick={() => setShowRenamePageModal(false)} className={`px-3 py-1 rounded text-xs ${toolWinSecBtnCls}`}>Cancel</button>
              <button onClick={handleApplyRenamePage} className="px-4 py-1 bg-[#0078d7] hover:bg-[#0063b1] text-white rounded text-xs font-semibold cursor-pointer">OK</button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Page Modal */}
      {showDeletePageModal && (
        <div className="fixed inset-0 bg-black/25 flex items-center justify-center z-50 select-none font-sans print:hidden">
          <div className={`border rounded-md w-[360px] max-w-[95vw] shadow-2xl overflow-hidden ${toolWinShellCls}`}>
            <div className={`px-4 py-2.5 flex items-center justify-between border-b ${toolWinHeaderCls}`}>
              <h3 className="font-semibold text-xs">Delete Page</h3>
              <button onClick={() => setShowDeletePageModal(false)} className={toolWinCloseBtnCls} title="Close">✕</button>
            </div>
            <div className="p-4 space-y-3 text-xs">
              <div>
                <label className={`block mb-1 font-medium ${toolWinLabelCls}`}>Delete Page Number (1–{pages.length})</label>
                <input
                  type="number"
                  min={1}
                  max={pages.length}
                  value={deletePageTarget}
                  onChange={(e) => setDeletePageTarget(Number(e.target.value) || 1)}
                  className={`w-full border rounded px-2.5 py-1.5 outline-none ${toolWinInputCls}`}
                />
              </div>
              <p className={`text-[11px] ${toolWinMutedCls}`}>
                Selected page: <span className="font-semibold">{pages[Math.max(0, Math.min(pages.length - 1, deletePageTarget - 1))]?.name}</span>
              </p>
            </div>
            <div className={`px-4 py-2.5 border-t flex justify-end gap-2 ${toolWinFooterCls}`}>
              <button onClick={() => setShowDeletePageModal(false)} className={`px-3 py-1 rounded text-xs ${toolWinSecBtnCls}`}>Cancel</button>
              <button onClick={handleApplyDeletePage} className="px-4 py-1 bg-red-600 hover:bg-red-500 text-white rounded text-xs font-semibold cursor-pointer">Delete</button>
            </div>
          </div>
        </div>
      )}

      {/* Go to Page Modal */}
      {showGoToPageModal && (
        <div className="fixed inset-0 bg-black/25 flex items-center justify-center z-50 select-none font-sans print:hidden">
          <div className={`border rounded-md w-[340px] max-w-[95vw] shadow-2xl overflow-hidden ${toolWinShellCls}`}>
            <div className={`px-4 py-2.5 flex items-center justify-between border-b ${toolWinHeaderCls}`}>
              <h3 className="font-semibold text-xs">Go to Page</h3>
              <button onClick={() => setShowGoToPageModal(false)} className={toolWinCloseBtnCls} title="Close">✕</button>
            </div>
            <div className="p-4 text-xs space-y-2">
              <label className={`block font-medium ${toolWinLabelCls}`}>Page Number (1 to {pages.length})</label>
              <input
                type="number"
                autoFocus
                min={1}
                max={pages.length}
                value={goToPageValue}
                onChange={(e) => setGoToPageValue(Number(e.target.value) || 1)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleApplyGoToPage();
                }}
                className={`w-full border rounded px-2.5 py-1.5 outline-none ${toolWinInputCls}`}
              />
            </div>
            <div className={`px-4 py-2.5 border-t flex justify-end gap-2 ${toolWinFooterCls}`}>
              <button onClick={() => setShowGoToPageModal(false)} className={`px-3 py-1 rounded text-xs ${toolWinSecBtnCls}`}>Cancel</button>
              <button onClick={handleApplyGoToPage} className="px-4 py-1 bg-[#0078d7] hover:bg-[#0063b1] text-white rounded text-xs font-semibold cursor-pointer">OK</button>
            </div>
          </div>
        </div>
      )}

      {/* Page Number Settings Modal */}
      {showPageNumSettingsModal && (
        <div className="fixed inset-0 bg-black/25 flex items-center justify-center z-50 select-none font-sans print:hidden">
          <div className={`border rounded-md w-[400px] max-w-[95vw] shadow-2xl overflow-hidden ${toolWinShellCls}`}>
            <div className={`px-4 py-2.5 flex items-center justify-between border-b ${toolWinHeaderCls}`}>
              <h3 className="font-semibold text-xs">Page Number Settings</h3>
              <button onClick={() => setShowPageNumSettingsModal(false)} className={toolWinCloseBtnCls} title="Close">✕</button>
            </div>
            <div className="p-4 space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className={`block mb-1 font-medium ${toolWinLabelCls}`}>Start at Number</label>
                  <input
                    type="number"
                    min={1}
                    value={pageNumStartAt}
                    onChange={(e) => setPageNumStartAt(Number(e.target.value) || 1)}
                    className={`w-full border rounded px-2.5 py-1.5 outline-none ${toolWinInputCls}`}
                  />
                </div>
                <div>
                  <label className={`block mb-1 font-medium ${toolWinLabelCls}`}>Font Size (px)</label>
                  <input
                    type="number"
                    min={8}
                    max={96}
                    value={pageNumFontSize}
                    onChange={(e) => setPageNumFontSize(Number(e.target.value) || 14)}
                    className={`w-full border rounded px-2.5 py-1.5 outline-none ${toolWinInputCls}`}
                  />
                </div>
              </div>
              <div>
                <label className={`block mb-1 font-medium ${toolWinLabelCls}`}>Style</label>
                <select
                  value={pageNumStyle}
                  onChange={(e) => setPageNumStyle(e.target.value as any)}
                  className={`w-full border rounded px-2.5 py-1.5 outline-none ${toolWinInputCls}`}
                >
                  <option value="arabic">1, 2, 3, ...</option>
                  <option value="roman_lower">i, ii, iii, ...</option>
                  <option value="roman_upper">I, II, III, ...</option>
                  <option value="alpha_lower">a, b, c, ...</option>
                  <option value="alpha_upper">A, B, C, ...</option>
                </select>
              </div>
              <div>
                <label className={`block mb-1 font-medium ${toolWinLabelCls}`}>Prefix (optional, e.g. &quot;Page &quot;)</label>
                <input
                  type="text"
                  value={pageNumPrefix}
                  onChange={(e) => setPageNumPrefix(e.target.value)}
                  placeholder="Page "
                  className={`w-full border rounded px-2.5 py-1.5 outline-none ${toolWinInputCls}`}
                />
              </div>
              <div>
                <label className={`block mb-1 font-medium ${toolWinLabelCls}`}>Placement</label>
                <select
                  value={pageNumPosition}
                  onChange={(e) => setPageNumPosition(e.target.value as any)}
                  className={`w-full border rounded px-2.5 py-1.5 outline-none ${toolWinInputCls}`}
                >
                  <option value="bottom-center">Bottom Center</option>
                  <option value="bottom-right">Bottom Right</option>
                  <option value="bottom-left">Bottom Left</option>
                  <option value="top-center">Top Center</option>
                  <option value="top-right">Top Right</option>
                  <option value="top-left">Top Left</option>
                </select>
              </div>
              <div className={`border rounded px-3 py-2 flex items-center justify-between ${toolWinCardCls}`}>
                <span className={toolWinMutedCls}>Preview:</span>
                <span className="font-mono font-semibold">{formatPageNumberText(activePageIndex + 1)}</span>
              </div>
            </div>
            <div className={`px-4 py-2.5 border-t flex justify-end gap-2 ${toolWinFooterCls}`}>
              <button onClick={() => setShowPageNumSettingsModal(false)} className={`px-3 py-1 rounded text-xs ${toolWinSecBtnCls}`}>Close</button>
              <button
                onClick={() => {
                  setShowPageNumSettingsModal(false);
                  handleInsertPageNumber('all');
                }}
                className="px-4 py-1 bg-[#0078d7] hover:bg-[#0063b1] text-white rounded text-xs font-semibold cursor-pointer"
              >
                Apply &amp; Insert
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Border and Grommet Modal */}
      {showBorderGrommetModal && (
        <div className="fixed inset-0 bg-black/25 flex items-center justify-center z-50 select-none font-sans print:hidden">
          <div className={`border rounded-md w-[420px] max-w-[95vw] shadow-2xl overflow-hidden ${toolWinShellCls}`}>
            <div className={`px-4 py-2.5 flex items-center justify-between border-b ${toolWinHeaderCls}`}>
              <h3 className="font-semibold text-xs">Border and Grommet</h3>
              <button onClick={() => setShowBorderGrommetModal(false)} className={toolWinCloseBtnCls} title="Close">✕</button>
            </div>
            <div className="p-4 space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className={`block mb-1 font-medium ${toolWinLabelCls}`}>Border Margin (px or unit)</label>
                  <input
                    type="text"
                    value={modalUnitDraft?.key === 'bgMarginPx' ? modalUnitDraft.value : String(bgMarginPx)}
                    onFocus={(e) => {
                      setModalUnitDraft({ key: 'bgMarginPx', value: String(bgMarginPx) });
                      e.currentTarget.select();
                    }}
                    onChange={(e) => setModalUnitDraft({ key: 'bgMarginPx', value: e.target.value })}
                    onBlur={() => {
                      if (modalSkipBlurCommitRef.current) {
                        modalSkipBlurCommitRef.current = false;
                        setModalUnitDraft(null);
                        return;
                      }
                      if (modalUnitDraft?.key === 'bgMarginPx') {
                        const px = parseMeasurementToPx(modalUnitDraft.value, 'px');
                        if (px !== null) setBgMarginPx(Math.max(0, Math.min(500, px)));
                        setModalUnitDraft(null);
                      }
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        if (modalUnitDraft?.key === 'bgMarginPx') {
                          const px = parseMeasurementToPx(modalUnitDraft.value, 'px');
                          if (px !== null) setBgMarginPx(Math.max(0, Math.min(500, px)));
                          setModalUnitDraft(null);
                        }
                        e.currentTarget.blur();
                      } else if (e.key === 'Escape') {
                        e.preventDefault();
                        modalSkipBlurCommitRef.current = true;
                        setModalUnitDraft(null);
                        e.currentTarget.blur();
                      }
                    }}
                    title="Supports multi-unit input (e.g. 18, 0.25&quot;, 6mm)"
                    className={`w-full border rounded px-2.5 py-1.5 outline-none font-mono ${toolWinInputCls}`}
                  />
                </div>
                <div>
                  <label className={`block mb-1 font-medium ${toolWinLabelCls}`}>Border Width (px)</label>
                  <input
                    type="number"
                    min={0.5}
                    max={24}
                    step={0.5}
                    value={bgStrokeWidth}
                    onChange={(e) => setBgStrokeWidth(Number(e.target.value) || 1)}
                    className={`w-full border rounded px-2.5 py-1.5 outline-none ${toolWinInputCls}`}
                  />
                </div>
                <div>
                  <label className={`block mb-1 font-medium ${toolWinLabelCls}`}>Horizontal Grommets</label>
                  <input
                    type="number"
                    min={0}
                    max={20}
                    value={bgHorizGrommets}
                    onChange={(e) => setBgHorizGrommets(Number(e.target.value) || 0)}
                    className={`w-full border rounded px-2.5 py-1.5 outline-none ${toolWinInputCls}`}
                  />
                </div>
                <div>
                  <label className={`block mb-1 font-medium ${toolWinLabelCls}`}>Vertical Grommets</label>
                  <input
                    type="number"
                    min={0}
                    max={20}
                    value={bgVertGrommets}
                    onChange={(e) => setBgVertGrommets(Number(e.target.value) || 0)}
                    className={`w-full border rounded px-2.5 py-1.5 outline-none ${toolWinInputCls}`}
                  />
                </div>
                <div>
                  <label className={`block mb-1 font-medium ${toolWinLabelCls}`}>Grommet Diameter (px or unit)</label>
                  <input
                    type="text"
                    value={modalUnitDraft?.key === 'bgGrommetDiameter' ? modalUnitDraft.value : String(bgGrommetDiameter)}
                    onFocus={(e) => {
                      setModalUnitDraft({ key: 'bgGrommetDiameter', value: String(bgGrommetDiameter) });
                      e.currentTarget.select();
                    }}
                    onChange={(e) => setModalUnitDraft({ key: 'bgGrommetDiameter', value: e.target.value })}
                    onBlur={() => {
                      if (modalSkipBlurCommitRef.current) {
                        modalSkipBlurCommitRef.current = false;
                        setModalUnitDraft(null);
                        return;
                      }
                      if (modalUnitDraft?.key === 'bgGrommetDiameter') {
                        const px = parseMeasurementToPx(modalUnitDraft.value, 'px');
                        if (px !== null) setBgGrommetDiameter(Math.max(4, Math.min(200, px)));
                        setModalUnitDraft(null);
                      }
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        if (modalUnitDraft?.key === 'bgGrommetDiameter') {
                          const px = parseMeasurementToPx(modalUnitDraft.value, 'px');
                          if (px !== null) setBgGrommetDiameter(Math.max(4, Math.min(200, px)));
                          setModalUnitDraft(null);
                        }
                        e.currentTarget.blur();
                      } else if (e.key === 'Escape') {
                        e.preventDefault();
                        modalSkipBlurCommitRef.current = true;
                        setModalUnitDraft(null);
                        e.currentTarget.blur();
                      }
                    }}
                    title="Supports multi-unit input (e.g. 14, 0.25&quot;, 6mm)"
                    className={`w-full border rounded px-2.5 py-1.5 outline-none font-mono ${toolWinInputCls}`}
                  />
                </div>
                <div>
                  <label className={`block mb-1 font-medium ${toolWinLabelCls}`}>Grommet Ring Color</label>
                  <div className={`flex items-center gap-2 border rounded px-2 py-1 ${toolWinInputCls}`}>
                    <input type="color" value={bgGrommetColor} onChange={(e) => setBgGrommetColor(e.target.value)} className="w-5 h-5 bg-transparent border-0 cursor-pointer" />
                    <input type="text" value={bgGrommetColor} onChange={(e) => setBgGrommetColor(e.target.value)} className="w-full bg-transparent outline-none font-mono" />
                  </div>
                </div>
              </div>
              <div>
                <label className={`block mb-1 font-medium ${toolWinLabelCls}`}>Border Stroke Color</label>
                <div className={`flex items-center gap-2 border rounded px-2 py-1 ${toolWinInputCls}`}>
                  <input type="color" value={bgStrokeColor} onChange={(e) => setBgStrokeColor(e.target.value)} className="w-5 h-5 bg-transparent border-0 cursor-pointer" />
                  <input type="text" value={bgStrokeColor} onChange={(e) => setBgStrokeColor(e.target.value)} className="w-full bg-transparent outline-none font-mono" />
                </div>
              </div>
            </div>
            <div className={`px-4 py-2.5 border-t flex justify-end gap-2 ${toolWinFooterCls}`}>
              <button onClick={() => setShowBorderGrommetModal(false)} className={`px-3 py-1 rounded text-xs ${toolWinSecBtnCls}`}>Cancel</button>
              <button onClick={handleApplyBorderAndGrommet} className="px-4 py-1 bg-[#0078d7] hover:bg-[#0063b1] text-white rounded text-xs font-semibold cursor-pointer">Apply</button>
            </div>
          </div>
        </div>
      )}

      {/* Convert to Bitmap Modal */}
      {showConvertBitmapModal && (
        <div className="fixed inset-0 bg-black/25 flex items-center justify-center z-50 select-none font-sans print:hidden">
          <div className={`border rounded-md w-[390px] max-w-[95vw] shadow-2xl overflow-hidden ${toolWinShellCls}`}>
            <div className={`px-4 py-2.5 flex items-center justify-between border-b ${toolWinHeaderCls}`}>
              <h3 className="font-semibold text-xs">Convert to Bitmap</h3>
              <button onClick={() => setShowConvertBitmapModal(false)} className={toolWinCloseBtnCls} title="Close">✕</button>
            </div>
            <div className="p-4 space-y-3 text-xs">
              <div>
                <label className={`block mb-1 font-medium ${toolWinLabelCls}`}>Resolution (DPI)</label>
                <select
                  value={bitmapDpi}
                  onChange={(e) => setBitmapDpi(Number(e.target.value) || 300)}
                  className={`w-full border rounded px-2.5 py-1.5 outline-none ${toolWinInputCls}`}
                >
                  <option value={72}>72 dpi (Web / Screen)</option>
                  <option value={96}>96 dpi (Standard)</option>
                  <option value={150}>150 dpi (Draft Print)</option>
                  <option value={200}>200 dpi (Medium Print)</option>
                  <option value={300}>300 dpi (High-Quality Print)</option>
                  <option value={600}>600 dpi (Press Quality)</option>
                </select>
              </div>
              <div>
                <label className={`block mb-1 font-medium ${toolWinLabelCls}`}>Color Mode</label>
                <select
                  value={bitmapColorMode}
                  onChange={(e) => setBitmapColorMode(e.target.value as any)}
                  className={`w-full border rounded px-2.5 py-1.5 outline-none ${toolWinInputCls}`}
                >
                  <option value="rgb">RGB Color (24-bit)</option>
                  <option value="cmyk">CMYK Color (32-bit)</option>
                  <option value="grayscale">Grayscale (8-bit)</option>
                  <option value="bw">Black and White (1-bit)</option>
                </select>
              </div>
              <div className="space-y-2 pt-1">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    className="accent-[#0078d7]"
                    checked={bitmapAntiAlias}
                    onChange={(e) => setBitmapAntiAlias(e.target.checked)}
                  />
                  <span>Anti-aliasing</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    className="accent-[#0078d7]"
                    checked={bitmapTransparentBg}
                    onChange={(e) => setBitmapTransparentBg(e.target.checked)}
                  />
                  <span>Transparent background</span>
                </label>
              </div>
            </div>
            <div className={`px-4 py-2.5 border-t flex justify-end gap-2 ${toolWinFooterCls}`}>
              <button onClick={() => setShowConvertBitmapModal(false)} className={`px-3 py-1 rounded text-xs ${toolWinSecBtnCls}`}>Cancel</button>
              <button onClick={handleApplyConvertToBitmap} className="px-4 py-1 bg-[#0078d7] hover:bg-[#0063b1] text-white rounded text-xs font-semibold cursor-pointer">OK</button>
            </div>
          </div>
        </div>
      )}

      {/* Straighten Image Modal */}
      {showStraightenModal && (
        <div className="fixed inset-0 bg-black/25 flex items-center justify-center z-50 select-none font-sans print:hidden">
          <div className={`border rounded-md w-[520px] max-w-[95vw] shadow-2xl overflow-hidden ${toolWinShellCls}`}>
            <div className={`px-4 py-2.5 flex items-center justify-between border-b ${toolWinHeaderCls}`}>
              <h3 className="font-semibold text-xs">Straighten Image</h3>
              <button onClick={() => setShowStraightenModal(false)} className={toolWinCloseBtnCls} title="Close">✕</button>
            </div>
            <div className="p-4 space-y-4 text-xs">
              {/* Interactive Horizon Preview */}
              <div className={`relative h-56 border rounded overflow-hidden flex items-center justify-center ${
                isDarkTheme ? 'bg-zinc-900 border-zinc-700' : 'bg-[#dfe2e6] border-[#c4c8d0]'
              }`}>
                {straightenPreviewUrl ? (
                  <img
                    src={straightenPreviewUrl}
                    alt="Straighten preview"
                    className="max-h-44 max-w-[85%] object-contain transition-transform duration-75"
                    style={{
                      transform: `rotate(${straightenAngle}deg) scale(${straightenAutoCrop ? 1 + Math.sin((Math.abs(straightenAngle) * Math.PI) / 180) * 0.45 : 1})`,
                    }}
                  />
                ) : (
                  <span className={toolWinMutedCls}>No preview available</span>
                )}
                {straightenShowGrid && (
                  <div
                    className="absolute inset-0 pointer-events-none opacity-45"
                    style={{
                      backgroundImage:
                        'linear-gradient(to right, rgba(56,189,248,0.5) 1px, transparent 1px), linear-gradient(to bottom, rgba(56,189,248,0.5) 1px, transparent 1px)',
                      backgroundSize: '28px 28px',
                    }}
                  />
                )}
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className={toolWinLabelCls}>Rotate Angle (-45° to +45°)</label>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="number"
                      min={-45}
                      max={45}
                      step={0.1}
                      value={straightenAngle}
                      onChange={(e) => setStraightenAngle(Math.max(-45, Math.min(45, Number(e.target.value) || 0)))}
                      className={`w-20 border rounded px-2 py-1 text-right font-mono outline-none ${toolWinInputCls}`}
                    />
                    <span className={toolWinMutedCls}>°</span>
                  </div>
                </div>
                <input
                  type="range"
                  min={-45}
                  max={45}
                  step={0.1}
                  value={straightenAngle}
                  onChange={(e) => setStraightenAngle(Number(e.target.value))}
                  className="w-full accent-[#0078d7]"
                />
                <div className="flex items-center justify-between pt-1">
                  <div className="flex items-center gap-4">
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        className="accent-[#0078d7]"
                        checked={straightenAutoCrop}
                        onChange={(e) => setStraightenAutoCrop(e.target.checked)}
                      />
                      <span>Crop Image</span>
                    </label>
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        className="accent-[#0078d7]"
                        checked={straightenShowGrid}
                        onChange={(e) => setStraightenShowGrid(e.target.checked)}
                      />
                      <span>Show Grid</span>
                    </label>
                  </div>
                  <button
                    onClick={() => setStraightenAngle(0)}
                    className={`px-2.5 py-1 rounded text-[11px] ${toolWinSecBtnCls}`}
                  >
                    Reset 0°
                  </button>
                </div>
              </div>
            </div>
            <div className={`px-4 py-2.5 border-t flex justify-end gap-2 ${toolWinFooterCls}`}>
              <button onClick={() => setShowStraightenModal(false)} className={`px-3 py-1 rounded text-xs ${toolWinSecBtnCls}`}>Cancel</button>
              <button onClick={handleApplyStraightenImage} className="px-4 py-1 bg-[#0078d7] hover:bg-[#0063b1] text-white rounded text-xs font-semibold cursor-pointer">OK</button>
            </div>
          </div>
        </div>
      )}

      {/* Image Adjustment Lab Modal */}
      {showAdjLabModal && (
        <div className="fixed inset-0 bg-black/25 flex items-center justify-center z-50 select-none font-sans print:hidden">
          <div className={`border rounded-md w-[680px] max-w-[95vw] shadow-2xl overflow-hidden ${toolWinShellCls}`}>
            <div className={`px-4 py-2.5 flex items-center justify-between border-b ${toolWinHeaderCls}`}>
              <h3 className="font-semibold text-xs">Image Adjustment Lab</h3>
              <button onClick={() => setShowAdjLabModal(false)} className={toolWinCloseBtnCls} title="Close">✕</button>
            </div>

            <div className="p-4 grid grid-cols-12 gap-4 text-xs">
              {/* Preview Pane */}
              <div className="col-span-6 flex flex-col gap-2">
                <div className={`h-64 border rounded flex items-center justify-center overflow-hidden p-2 relative ${
                  isDarkTheme ? 'bg-zinc-900 border-zinc-700' : 'bg-[#dfe2e6] border-[#c4c8d0]'
                }`}>
                  {adjPreviewUrl ? (
                    <img
                      src={adjPreviewUrl}
                      alt="Adjustment preview"
                      className="max-h-full max-w-full object-contain"
                      style={
                        adjShowOriginal
                          ? undefined
                          : {
                              filter: `brightness(${Math.max(0.1, (1 + adjBrightness / 100) * (1 / Math.max(0.4, adjGamma)))}) contrast(${Math.max(0.1, 1 + adjContrast / 100)}) saturate(${Math.max(0, 1 + (adjSaturation + adjVibrance * 0.5) / 100)}) sepia(${Math.max(0, adjTemperature / 220)}) hue-rotate(${adjTint * 0.45 - Math.min(0, adjTemperature) * 0.25}deg)`,
                            }
                      }
                    />
                  ) : (
                    <span className={toolWinMutedCls}>No preview available</span>
                  )}
                  <span className="absolute top-2 left-2 px-1.5 py-0.5 rounded bg-black/70 text-[10px] text-white">
                    {adjShowOriginal ? 'Original' : 'Adjusted'}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onMouseDown={() => setAdjShowOriginal(true)}
                    onMouseUp={() => setAdjShowOriginal(false)}
                    onMouseLeave={() => setAdjShowOriginal(false)}
                    onClick={() => setAdjShowOriginal((p) => !p)}
                    className={`flex-1 py-1.5 rounded font-medium ${toolWinSecBtnCls}`}
                  >
                    {adjShowOriginal ? 'Showing Original (Click to Toggle)' : 'Before / After'}
                  </button>
                  <button
                    onClick={() => {
                      setAdjBrightness(8);
                      setAdjContrast(16);
                      setAdjSaturation(12);
                      setAdjVibrance(18);
                      setAdjTemperature(4);
                      setAdjTint(0);
                      setAdjGamma(1.0);
                    }}
                    className="px-3 py-1.5 bg-emerald-700/90 hover:bg-emerald-600 text-white rounded font-medium cursor-pointer"
                  >
                    Auto Adjust
                  </button>
                </div>
              </div>

              {/* Controls Pane */}
              <div className="col-span-6 space-y-2.5 pr-1">
                {[
                  { label: 'Temperature', val: adjTemperature, set: setAdjTemperature, min: -100, max: 100, step: 1 },
                  { label: 'Tint', val: adjTint, set: setAdjTint, min: -100, max: 100, step: 1 },
                  { label: 'Saturation', val: adjSaturation, set: setAdjSaturation, min: -100, max: 100, step: 1 },
                  { label: 'Vibrance', val: adjVibrance, set: setAdjVibrance, min: -100, max: 100, step: 1 },
                  { label: 'Brightness', val: adjBrightness, set: setAdjBrightness, min: -100, max: 100, step: 1 },
                  { label: 'Contrast', val: adjContrast, set: setAdjContrast, min: -100, max: 100, step: 1 },
                  { label: 'Highlights / Gamma', val: adjGamma, set: setAdjGamma, min: 0.2, max: 2.2, step: 0.05 },
                ].map((ctrl) => (
                  <div key={ctrl.label}>
                    <div className="flex items-center justify-between text-[11px] mb-0.5">
                      <span className={toolWinLabelCls}>{ctrl.label}</span>
                      <span className={`font-mono ${toolWinMutedCls}`}>
                        {ctrl.step < 1 ? ctrl.val.toFixed(2) : ctrl.val}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={ctrl.min}
                      max={ctrl.max}
                      step={ctrl.step}
                      value={ctrl.val}
                      onChange={(e) => ctrl.set(Number(e.target.value))}
                      className="w-full accent-[#0078d7]"
                    />
                  </div>
                ))}
              </div>
            </div>

            <div className={`px-4 py-2.5 border-t flex items-center justify-between ${toolWinFooterCls}`}>
              <button
                onClick={() => {
                  setAdjTemperature(0);
                  setAdjTint(0);
                  setAdjSaturation(0);
                  setAdjBrightness(0);
                  setAdjContrast(0);
                  setAdjVibrance(0);
                  setAdjGamma(1.0);
                  setAdjShowOriginal(false);
                }}
                className={`px-3 py-1 rounded text-xs ${toolWinSecBtnCls}`}
              >
                Reset to Original
              </button>
              <div className="flex gap-2">
                <button onClick={() => setShowAdjLabModal(false)} className={`px-3 py-1 rounded text-xs ${toolWinSecBtnCls}`}>Cancel</button>
                <button onClick={handleApplyImageAdjustmentLab} className="px-4 py-1 bg-[#0078d7] hover:bg-[#0063b1] text-white rounded text-xs font-semibold cursor-pointer">OK</button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Import PDF Options Dialog */}
      <PdfImportModal
        open={Boolean(pdfImportPrompt)}
        theme={theme}
        file={pdfImportPrompt?.file || null}
        inspect={pdfImportPrompt?.inspect || null}
        isImporting={isImportingPdf}
        onCancel={() => {
          if (!isImportingPdf) setPdfImportPrompt(null);
        }}
        onConfirm={handleConfirmPdfImport}
      />

      {/* Full-Screen Preview Overlay (F9 / Preview Selected Only) */}
      {fullScreenPreviewUrl && (
        <div
          onClick={() => setFullScreenPreviewUrl(null)}
          className="fixed inset-0 bg-black z-[100] flex flex-col items-center justify-center p-6 cursor-pointer select-none"
        >
          <div className="absolute top-3 right-4 flex items-center gap-3 bg-zinc-900/80 border border-zinc-700 px-3 py-1 rounded text-xs text-zinc-300">
            <span>{fullScreenPreviewLabel}</span>
            <button
              onClick={(e) => {
                e.stopPropagation();
                setFullScreenPreviewUrl(null);
              }}
              className="px-2 py-0.5 bg-zinc-700 hover:bg-zinc-600 rounded text-white"
            >
              Exit (Esc)
            </button>
          </div>
          <img
            src={fullScreenPreviewUrl}
            alt="Full-Screen Preview"
            className="max-w-[95vw] max-h-[92vh] object-contain shadow-2xl border border-zinc-700 bg-white"
          />
        </div>
      )}
    </div>
  );
}
