import React, { useState, useRef } from 'react';
import { ViewportDropdown, ViewportSubmenu } from './ViewportMenu';
import {
  IconDocNew,
  IconFolderOpen,
  IconSaveDisk,
  IconCloudOpen,
  IconCloudSave,
  IconPrinter,
  IconCut,
  IconCopyDoc,
  IconPasteDoc,
  IconImportArrow,
  IconExportArrow,
  IconExportPdf,
  IconFullScreenF9,
  IconRulersEye,
  IconGridEye,
  IconGuidelinesEye,
  IconSnapToggle,
  IconMirrorHorizontal,
  IconMirrorVertical,
  IconCornerRound,
  IconCornerScallop,
  IconCornerChamfer,
  IconPenNib,
  IconPowerClip,
  IconTemplateNew,
  IconCloseDoc,
  IconCloseAllDocs,
  IconSaveAsPlus,
  IconSaveTemplate,
  IconRevertDoc,
  IconPrintPreview,
  IconDocProperties,
  IconPowerExit,
  IconUndoMenu,
  IconRedoMenu,
  IconRepeatMenu,
  IconBringIntoFocus,
  IconExitFocusMode,
  IconCopyProperties,
  IconPasteInView,
  IconPasteSpecial,
  IconTrashDelete,
  IconDuplicatePlus,
  IconCloneDual,
  IconPreviewSelected,
  IconZoomInMenu,
  IconZoomOutMenu,
  IconZoomToFitMenu,
  IconInsertPage,
  IconDuplicatePage,
  IconRenamePage,
  IconDeletePage,
  IconGoToPage,
  IconLayerActive,
  IconAllPages123,
  IconOddPages135,
  IconEvenPages246,
  IconPageNumberSettings,
  IconSwitchOrientation,
  IconDocOptions,
  IconPageSize,
  IconPageLayout,
  IconPageBackground,
  IconBorderGrommet,
  IconConvertToBitmap,
  IconStraightenImage,
  IconImageAdjustmentLab,
  IconCmykSeparation,
  IconTextTabs,
  IconTextColumns,
  IconBulletsNumbering,
  IconDropCap,
  IconTextStatistics,
  IconEditText,
  IconConvertParagraphText,
  IconFitTextToPath,
  IconStraightenText,
  IconAlignToBaseline,
  IconChangeCase,
  IconEncodeText,
  IconNudgeDistance,
  IconAutofitPage,
  IconSymmetryCreate,
  IconSymmetryEdit,
  IconSymmetryFinish,
  IconSymmetryRemove,
  IconSymmetryBreak,
  IconShapeCombine,
  IconShapeWeld,
  IconShapeTrim,
  IconShapeIntersect,
  IconShapeSimplify,
  IconShapeFrontMinusBack,
  IconShapeBackMinusFront,
  IconShapeBoundary,
} from './NuraTopPanelIcons';
import { canShapeSelection, type ShapeOperation } from '../utils/shapingEngine';
import {
  SHADOW_PRESETS,
  extractTargetShadowForUi,
  getShadowMetrics,
} from '../utils/shadowHelpers';
import {
  CONTOUR_PRESETS,
  ContourDirection,
  DEFAULT_CONTOUR_PARAMS,
  normalizeContourHex,
} from '../utils/contourHelpers';
import {
  BlendColorMode,
  DEFAULT_BLEND_PARAMS,
} from '../utils/blendHelpers';
import {
  ExtrudeColorMode,
  ExtrudeType,
  EXTRUDE_PRESETS,
  DEFAULT_EXTRUDE_PARAMS,
  normalizeExtrudeHex,
} from '../utils/extrudeHelpers';
import {
  EnvelopeMode,
  ENVELOPE_PRESETS,
  DEFAULT_ENVELOPE_MODE,
} from '../utils/envelopeHelpers';
import {
  BlockShadowParams,
  DEFAULT_BLOCK_SHADOW_PARAMS,
  normalizeBlockShadowHex,
} from '../utils/blockShadowHelpers';
import {
  Undo2,
  Redo2,
  Settings,
  ExternalLink,
  ChevronDown,
  Lock,
  Unlock,
  RotateCcw,
  Sparkles,
  Layers,
  Users,
  Share2,
  Check,
  Maximize2,
  Sun,
  Moon,
  FileText,
  Bold,
  Italic,
  Underline,
  Strikethrough,
  AlignLeft,
  AlignCenter,
  AlignRight,
  AlignJustify,
  Type,
  Palette,
  X,
  Plus,
  Spline,
  QrCode,
  Timer,
  ZoomIn,
  ZoomOut,
  Sliders,
  Scissors,
  Clock,
  Trash2,
  Crosshair,
  Home,
  Box,
  Play,
  Calendar,
  FileOutput,
  Hash,
  Code2,
  Grid3x3,
  CircleDot,
  RotateCw,
  Wand2,
} from 'lucide-react';
import { PRIMITIVE_CATALOG, MODIFIER_CATALOG } from '../utils/threeModifiers';
import { MATERIAL_PRESETS, MATERIAL_PRESET_ORDER } from '../utils/threeMaterials';
import { Nura3DRibbon, Nura3DRibbonProps } from './Nura3DRibbon';
import { formatDurationHMS, TimerStatus } from './ProjectTimerWindow';
import {
  PageConfig,
  PropertyState,
  CollaboratorUser,
  ThemeMode,
  SnapConfig,
  ToolType,
  CurveActionType,
  CurveEditState,
  ViewQualityMode,
  DimensionConfig,
  DimensionData,
  CropToolsConfig,
  CropActionType,
  ZoomPresetMode,
  SymmetryConfig,
  ParametricState,
  GeometricConstraintType,
  DimConstraintKind,
  ParamPickMode,
  SmartFillConfig,
} from '../types';
import {
  IconDimension,
  IconHVDimension,
  IconAngularDimension,
  IconSegmentDimension,
  IconCallout,
  IconShadow,
  IconContour,
  IconBlend,
  IconDistort,
  IconEnvelope,
  IconExtrude,
  IconBlockShadow,
  IconFreehand,
  IconLine2P,
  IconBezier,
  IconPen,
  IconBSpline,
  IconPolyline,
  IconCurve3P,
  IconCrop,
  IconKnife,
  IconVirtualSegmentDelete,
  IconEraser,
  IconEyedropper,
} from './NuraToolIcons';
import { ALL_UNITS, PAGE_PRESETS, UNITS_DATA, pxToUnit, unitToPx, parseMeasurementToPx } from '../utils/units';
import { POPULAR_FONTS, FONT_SIZES } from '../utils/fonts';
import {
  METALLIC_PRESETS,
  METALLIC_PRESET_ORDER,
  TEXT_EFFECT_PRESET_ORDER,
  getMetallicPreviewCss,
  getPresetDefaultConfig,
} from '../utils/metallicEffect';

interface NuraTopPanelProps {
  documentName: string;
  onDocumentNameChange: (name: string) => void;
  canUndo: boolean;
  canRedo: boolean;
  onCopy?: () => void;
  onCut?: () => void;
  onPaste?: () => void;
  onDuplicate?: () => void;
  onDelete?: () => void;
  canPaste?: boolean;
  theme: ThemeMode;
  onOpenSettings: () => void;
  onOpenPageSetup?: () => void;
  onAddPage?: () => void;
  onToggleTheme: () => void;
  onUndo: () => void;
  onRedo: () => void;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onZoomFit: () => void;
  onZoomSet: (zoom: number) => void;
  onZoomMode?: (mode: ZoomPresetMode) => void;
  zoomLevel: number;
  showGrid: boolean;
  onToggleGrid: () => void;
  showRulers: boolean;
  onToggleRulers: () => void;
  onExport: (format: 'ndr' | 'dwg' | 'svg' | 'pdf' | 'png' | 'json') => void;
  onOpenJSON: () => void;
  onNewDocument: () => void;
  collaborators: CollaboratorUser[];
  currentUser: CollaboratorUser;
  roomId: string;
  onSwitchRoom: (roomId: string) => void;
  onUpdateUserName: (name: string) => void;
  isConnected: boolean;
  onToggleDocker: (dockerName: string) => void;
  activeDockers: string[];
  // Object properties
  selectedObject: any | null;
  properties: PropertyState;
  onUpdateProperties: (props: Partial<PropertyState>) => void;
  objectOrigin?: number;
  onChangeObjectOrigin?: (origin: number) => void;
  pageConfig: PageConfig;
  onUpdatePageConfig: (config: Partial<PageConfig>) => void;
  onRotate: (deltaAngle: number) => void;
  onFlipH: () => void;
  onFlipV: () => void;
  onBringForward: () => void;
  onSendBackward: () => void;
  onGroup: () => void;
  onUngroup: () => void;
  onUngroupAll?: () => void;
  onEnterGroupEdit?: () => void;
  onExitGroupEdit?: () => void;
  groupEditDepth?: number;
  snapConfig?: SnapConfig;
  onUpdateSnapConfig?: (snap: Partial<SnapConfig>) => void;
  activeTool?: ToolType;
  onPowerClipPlace?: () => void;
  onPowerClipExtract?: () => void;
  onPowerClipEdit?: () => void;
  onPowerClipFinish?: () => void;
  isPowerClipEditing?: boolean;
  symmetryEditingConfig?: SymmetryConfig | null;
  onUpdateSymmetryConfig?: (cfg: Partial<SymmetryConfig>) => void;
  onCreateSymmetry?: () => void;
  onEditSymmetry?: () => void;
  onFinishSymmetry?: () => void;
  onRemoveSymmetry?: () => void;
  onBreakSymmetryLink?: () => void;
  onAlign?: (alignment: 'left' | 'center' | 'right' | 'top' | 'middle' | 'bottom' | 'center-page') => void;
  onConvertToCurves?: () => void;
  curveEditState?: CurveEditState;
  onCurveAction?: (action: CurveActionType) => void;
  // Document tabs matching image_2b0a935b.png
  docTabs?: string[];
  activeDocTab?: string;
  onSelectDocTab?: (tab: string) => void;
  onCloseDocTab?: (tab: string) => void;
  onNewDocTab?: () => void;
  onOpenWelcome?: () => void;
  showWelcomeScreen?: boolean;
  // Extended File Menu actions matching file_tab_e99c7ee2.png
  onNewFromTemplate?: () => void;
  onOpenFromCloud?: () => void;
  recentFiles?: { name: string; savedAt: string }[];
  onOpenRecent?: (name: string) => void;
  onClearRecentFiles?: () => void;
  onCloseDocument?: () => void;
  onCloseAllDocuments?: () => void;
  onSave?: () => void;
  onSaveAs?: () => void;
  onSaveToCloud?: () => void;
  onSaveAsTemplate?: () => void;
  onRevert?: () => void;
  canSave?: boolean;
  isDirty?: boolean;
  canRevert?: boolean;
  onAcquireImage?: (source: 'file' | 'clipboard') => void;
  onImport?: () => void;
  onQuickExport?: (format: 'ndr' | 'dwg' | 'svg' | 'pdf' | 'png' | 'json', scale?: number) => void;
  onSendTo?: (target: 'desktop' | 'mail' | 'cloud') => void;
  onPrintMerge?: (
    action: 'create_load' | 'edit' | 'merge_new_doc' | 'perform' | 'insert_field' | 'toggle_toolbar'
  ) => void;
  hasPrintMergeData?: boolean;
  onPrint?: () => void;
  onPrintPreview?: () => void;
  onExit?: () => void;
  // Extended Edit Menu actions matching edit_tab_c6f39bd0.jpg
  undoLabel?: string;
  canRepeat?: boolean;
  repeatLabel?: string;
  onRepeat?: () => void;
  isFocusMode?: boolean;
  onBringIntoFocus?: () => void;
  onExitFocusMode?: () => void;
  onCopyPropertiesFrom?: () => void;
  onPasteInView?: () => void;
  onPasteSpecial?: () => void;
  onClone?: () => void;
  onSelectAll?: (mode: 'objects' | 'text' | 'curves' | 'nodes') => void;
  findReplaceOpen?: boolean;
  onOpenFindReplace?: () => void;
  onOpenStepAndRepeat?: () => void;
  // Extended View Menu actions matching view tab screenshot
  viewQualityMode?: ViewQualityMode;
  onChangeViewQualityMode?: (mode: ViewQualityMode) => void;
  onFullScreenPreview?: () => void;
  onPreviewSelectedOnly?: () => void;
  multipageView?: boolean;
  onToggleMultipageView?: () => void;
  hasCanvasObjects?: boolean;
  onZoomToFitObjects?: () => void;
  proofColors?: boolean;
  onToggleProofColors?: () => void;
  simulateOverprints?: boolean;
  onToggleSimulateOverprints?: () => void;
  rasterizeComplexEffects?: boolean;
  onToggleRasterizeComplexEffects?: () => void;
  showPrintableArea?: boolean;
  onTogglePrintableArea?: () => void;
  showBaselineGrid?: boolean;
  onToggleBaselineGrid?: () => void;
  showGuidelines?: boolean;
  onToggleGuidelines?: () => void;
  showAlignmentGuides?: boolean;
  onToggleAlignmentGuides?: () => void;
  showDynamicGuides?: boolean;
  onToggleDynamicGuides?: () => void;
  showDocNavigator?: boolean;
  onToggleDocNavigator?: () => void;
  showScrollbars?: boolean;
  onToggleScrollbars?: () => void;
  // Extended Layout Menu actions matching layout_tab_457dd0e8.png
  pagesCount?: number;
  onInsertPage?: () => void;
  onDuplicatePage?: () => void;
  onRenamePage?: () => void;
  onDeletePage?: () => void;
  onGoToPage?: () => void;
  onInsertPageNumber?: (mode: 'active' | 'all' | 'odd' | 'even') => void;
  onPageNumberSettings?: () => void;
  onOpenPageSetupTab?: (tab: 'size' | 'orientation' | 'units' | 'bleed' | 'background') => void;
  onBorderAndGrommet?: () => void;
  // Bitmap Menu actions
  onConvertToBitmap?: () => void;
  onStraightenImage?: () => void;
  onImageAdjustmentLab?: () => void;
  onBitmapGrayscale?: () => void;
  onBitmapInvert?: () => void;
  onBitmapCmykSeparation?: () => void;
  onBitmapAction?: (action: string, payload?: any) => void;
  onSelectTool?: (tool: ToolType) => void;
  // Text Menu actions matching text_tab_ea200fa1.jpg
  showNonPrintingChars?: boolean;
  useHyphenation?: boolean;
  showTextFrames?: boolean;
  onTextAction?: (action: string, payload?: any) => void;
  // Effects Menu actions matching effect_tab_19a41bcd.jpg
  onEffectAction?: (action: string, payload?: any) => void;
  // QR Code Generator
  onOpenQrCode?: () => void;
  // Random Filler Macro
  onOpenRandomFiller?: () => void;
  // Macros Tab & Built-in Automation Scripts
  onMacroAction?: (action: string) => void;
  isRecordingMacro?: boolean;
  // Dieline Notch Tool
  showNotchTool?: boolean;
  onOpenNotchTool?: () => void;
  // Project Timer
  showProjectTimer?: boolean;
  onToggleProjectTimer?: () => void;
  projectTimerSeconds?: number;
  projectTimerStatus?: TimerStatus;
  // Dimension Tool Settings
  dimensionConfig?: DimensionConfig;
  onUpdateDimensionConfig?: (cfg: Partial<DimensionConfig>) => void;
  // Crop / Knife / Virtual Segment Delete / Eraser Tool Settings
  cropToolsConfig?: CropToolsConfig;
  onUpdateCropToolsConfig?: (cfg: Partial<CropToolsConfig>) => void;
  onCropAction?: (action: CropActionType) => void;
  onAutofitPage?: (marginPx?: number) => void;
  currentFill?: string;
  currentStroke?: string;
  // Parametric & Constraints Tab
  parametricState?: ParametricState;
  onOpenParametersManager?: () => void;
  onAddDimConstraint?: (kind: DimConstraintKind) => void;
  onAddGeomConstraint?: (type: GeometricConstraintType) => void;
  paramPickMode?: ParamPickMode;
  onChangeParamPickMode?: (mode: ParamPickMode) => void;
  onStartParamPick?: (mode?: ParamPickMode) => void;
  onAutoConstrain?: () => void;
  onToggleShowConstraints?: () => void;
  onSolveConstraints?: () => void;
  onClearSelectedConstraints?: () => void;
  onClearAllConstraints?: () => void;
  // Smart Fill Tool Settings
  smartFillConfig?: SmartFillConfig;
  onUpdateSmartFillConfig?: (cfg: Partial<SmartFillConfig>) => void;
  // Multi-object Shaping & Combine
  onShapeOperation?: (op: ShapeOperation) => void;
  // Interactive Drop Shadow parameter updates
  onUpdateShadow?: (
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
    commit?: boolean
  ) => void;
  // Interactive Contour parameter updates
  onUpdateContour?: (
    patch: {
      direction?: ContourDirection;
      steps?: number;
      offsetPx?: number;
      outlineColor?: string;
      fillColor?: string;
      remove?: boolean;
    },
    commit?: boolean
  ) => void;
  // Interactive Blend parameter updates
  onUpdateBlend?: (
    patch: {
      steps?: number;
      colorMode?: BlendColorMode;
      accelObject?: number;
      accelColor?: number;
      remove?: boolean;
    },
    commit?: boolean
  ) => void;
  // Interactive Extrude parameter updates
  onUpdateExtrude?: (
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
    commit?: boolean
  ) => void;
  // Interactive Envelope parameter updates
  onUpdateEnvelope?: (
    patch: {
      presetId?: string;
      mode?: EnvelopeMode;
      mirrorOpposite?: boolean;
      reset?: boolean;
      remove?: boolean;
    },
    commit?: boolean
  ) => void;
  // Interactive Block Shadow parameter updates
  onUpdateBlockShadow?: (
    patch: Partial<BlockShadowParams> & { remove?: boolean },
    commit?: boolean
  ) => void;
  // 3D Modeling Studio tab, menu & top-ribbon integration
  is3DTabOpen?: boolean;
  show3DModelingTab?: boolean;
  onOpen3DModeling?: () => void;
  onClose3DModeling?: () => void;
  on3DAction?: (
    action: 'open' | 'section' | 'primitive' | 'modifier' | 'material' | 'extrude_2d',
    payload?: string
  ) => void;
  ribbon3DProps?: Omit<Nura3DRibbonProps, 'theme'>;
}

const STROKE_WIDTHS = [
  { label: 'None', value: 0 },
  { label: 'Hairline', value: 0.25 },
  { label: '0.5 pt', value: 0.5 },
  { label: '0.75 pt', value: 0.75 },
  { label: '1.0 pt', value: 1 },
  { label: '1.5 pt', value: 1.5 },
  { label: '2.0 pt', value: 2 },
  { label: '3.0 pt', value: 3 },
  { label: '4.0 pt', value: 4 },
  { label: '6.0 pt', value: 6 },
  { label: '8.0 pt', value: 8 },
  { label: '12.0 pt', value: 12 },
];

export const NuraTopPanel: React.FC<NuraTopPanelProps> = ({
  documentName,
  onDocumentNameChange,
  canUndo,
  canRedo,
  onCopy,
  onCut,
  onPaste,
  onDuplicate,
  onDelete,
  canPaste,
  theme,
  onOpenSettings,
  onOpenPageSetup,
  onAddPage,
  onToggleTheme,
  onUndo,
  onRedo,
  onZoomIn,
  onZoomOut,
  onZoomFit,
  onZoomSet,
  onZoomMode,
  zoomLevel,
  showGrid,
  onToggleGrid,
  showRulers,
  onToggleRulers,
  onExport,
  onOpenJSON,
  onNewDocument,
  collaborators,
  currentUser,
  roomId,
  onSwitchRoom,
  onUpdateUserName,
  isConnected,
  onToggleDocker,
  activeDockers,
  selectedObject,
  properties,
  onUpdateProperties,
  objectOrigin,
  onChangeObjectOrigin,
  pageConfig,
  onUpdatePageConfig,
  onRotate,
  onFlipH,
  onFlipV,
  onBringForward,
  onSendBackward,
  onGroup,
  onUngroup,
  onUngroupAll,
  onEnterGroupEdit,
  onExitGroupEdit,
  groupEditDepth = 0,
  snapConfig = {
    enabled: true,
    snapToGrid: false,
    snapToObjects: true,
    snapToPage: true,
    orthoMode: false,
    gridSize: 20,
    snapThreshold: 14,
  },
  onUpdateSnapConfig = () => {},
  activeTool = 'pick',
  onPowerClipPlace,
  onPowerClipExtract,
  onPowerClipEdit,
  onPowerClipFinish,
  isPowerClipEditing = false,
  symmetryEditingConfig = null,
  onUpdateSymmetryConfig,
  onCreateSymmetry,
  onEditSymmetry,
  onFinishSymmetry,
  onRemoveSymmetry,
  onBreakSymmetryLink,
  onAlign,
  onConvertToCurves,
  curveEditState,
  onCurveAction,
  docTabs = ['Untitled-1'],
  activeDocTab = 'Untitled-1',
  onSelectDocTab,
  onCloseDocTab,
  onNewDocTab,
  onOpenWelcome,
  showWelcomeScreen = false,
  onNewFromTemplate,
  onOpenFromCloud,
  recentFiles = [],
  onOpenRecent,
  onClearRecentFiles,
  onCloseDocument,
  onCloseAllDocuments,
  onSave,
  onSaveAs,
  onSaveToCloud,
  onSaveAsTemplate,
  onRevert,
  canSave = true,
  isDirty = false,
  canRevert = false,
  onAcquireImage,
  onImport,
  onQuickExport,
  onSendTo,
  onPrintMerge,
  hasPrintMergeData = false,
  onPrint,
  onPrintPreview,
  onExit,
  undoLabel = '',
  canRepeat = false,
  repeatLabel = 'Repeat',
  onRepeat,
  isFocusMode = false,
  onBringIntoFocus,
  onExitFocusMode,
  onCopyPropertiesFrom,
  onPasteInView,
  onPasteSpecial,
  onClone,
  onSelectAll,
  findReplaceOpen = false,
  onOpenFindReplace,
  onOpenStepAndRepeat,
  viewQualityMode = 'enhanced',
  onChangeViewQualityMode,
  onFullScreenPreview,
  onPreviewSelectedOnly,
  multipageView = false,
  onToggleMultipageView,
  hasCanvasObjects = false,
  onZoomToFitObjects,
  proofColors = false,
  onToggleProofColors,
  simulateOverprints = false,
  onToggleSimulateOverprints,
  rasterizeComplexEffects = false,
  onToggleRasterizeComplexEffects,
  showPrintableArea = false,
  onTogglePrintableArea,
  showBaselineGrid = false,
  onToggleBaselineGrid,
  showGuidelines = true,
  onToggleGuidelines,
  showAlignmentGuides = true,
  onToggleAlignmentGuides,
  showDynamicGuides = true,
  onToggleDynamicGuides,
  showDocNavigator = true,
  onToggleDocNavigator,
  showScrollbars = true,
  onToggleScrollbars,
  pagesCount = 1,
  onInsertPage,
  onDuplicatePage,
  onRenamePage,
  onDeletePage,
  onGoToPage,
  onInsertPageNumber,
  onPageNumberSettings,
  onOpenPageSetupTab,
  onBorderAndGrommet,
  onConvertToBitmap,
  onStraightenImage,
  onImageAdjustmentLab,
  onBitmapGrayscale,
  onBitmapInvert,
  onBitmapCmykSeparation,
  onBitmapAction,
  onSelectTool,
  showNonPrintingChars = false,
  useHyphenation = false,
  showTextFrames = false,
  onTextAction,
  onEffectAction,
  onOpenQrCode,
  onOpenRandomFiller,
  onMacroAction,
  isRecordingMacro = false,
  showNotchTool = false,
  onOpenNotchTool,
  showProjectTimer = false,
  onToggleProjectTimer,
  projectTimerSeconds = 0,
  projectTimerStatus = 'stopped',
  dimensionConfig = { precision: 2, unit: 'auto', showUnit: true, style: 'arrows', textPosition: 'above' },
  onUpdateDimensionConfig,
  cropToolsConfig = { eraserSize: 18, eraserNib: 'round', knifeAutoGap: false, cropRegion: null },
  onUpdateCropToolsConfig,
  onCropAction,
  onAutofitPage,
  currentFill = 'transparent',
  currentStroke = '#000000',
  parametricState,
  onOpenParametersManager,
  onAddDimConstraint,
  onAddGeomConstraint,
  paramPickMode = 'auto',
  onChangeParamPickMode,
  onStartParamPick,
  onAutoConstrain,
  onToggleShowConstraints,
  onSolveConstraints,
  onClearSelectedConstraints,
  onClearAllConstraints,
  smartFillConfig = {
    useFillColor: true,
    fillColor: '#00a651',
    outlineMode: 'none',
    outlineWidth: 0,
    outlineColor: '#000000',
  },
  onUpdateSmartFillConfig,
  onShapeOperation,
  onUpdateShadow,
  onUpdateContour,
  onUpdateBlend,
  onUpdateExtrude,
  onUpdateEnvelope,
  onUpdateBlockShadow,
  is3DTabOpen = true,
  show3DModelingTab = false,
  onOpen3DModeling,
  onClose3DModeling,
  on3DAction,
  ribbon3DProps,
}) => {
  const [activeMenu, setActiveMenu] = useState<string | null>(null);
  const [activeFileSubmenu, setActiveFileSubmenu] = useState<string | null>(null);
  const [activeEditSubmenu, setActiveEditSubmenu] = useState<string | null>(null);
  const [activeViewSubmenu, setActiveViewSubmenu] = useState<string | null>(null);
  const [activeLayoutSubmenu, setActiveLayoutSubmenu] = useState<string | null>(null);
  const [activeWindowSubmenu, setActiveWindowSubmenu] = useState<string | null>(null);
  const [activeParametricSubmenu, setActiveParametricSubmenu] = useState<string | null>(null);
  const [activeTextSubmenu, setActiveTextSubmenu] = useState<string | null>(null);
  const [activeEffectsSubmenu, setActiveEffectsSubmenu] = useState<string | null>(null);
  const [activeBitmapSubmenu, setActiveBitmapSubmenu] = useState<string | null>(null);
  const [active3DSubmenu, setActive3DSubmenu] = useState<'modeling' | 'modifiers' | 'materials' | null>(null);
  const menuBarRef = useRef<HTMLDivElement | null>(null);
  const [snapMenuOpen, setSnapMenuOpen] = useState<boolean>(false);
  const snapButtonRef = useRef<HTMLButtonElement | null>(null);
  const [snapMenuPos, setSnapMenuPos] = useState<{ top: number; left: number }>({ top: 0, left: 0 });
  const [effectDropdownOpen, setEffectDropdownOpen] = useState<boolean>(false);
  const effectButtonRef = useRef<HTMLButtonElement | null>(null);
  const effectDropdownRef = useRef<HTMLDivElement | null>(null);
  const [effectMenuPos, setEffectMenuPos] = useState<{ top: number; left: number }>({ top: 0, left: 0 });
  const [curveDropdownOpen, setCurveDropdownOpen] = useState<boolean>(false);
  const curveButtonRef = useRef<HTMLButtonElement | null>(null);
  const curveDropdownRef = useRef<HTMLDivElement | null>(null);
  const [curveMenuPos, setCurveMenuPos] = useState<{ top: number; left: number }>({ top: 0, left: 0 });
  const [cropDropdownOpen, setCropDropdownOpen] = useState<boolean>(false);
  const cropButtonRef = useRef<HTMLButtonElement | null>(null);
  const cropDropdownRef = useRef<HTMLDivElement | null>(null);
  const [cropMenuPos, setCropMenuPos] = useState<{ top: number; left: number }>({ top: 0, left: 0 });
  const [autofitDropdownOpen, setAutofitDropdownOpen] = useState<boolean>(false);
  const autofitButtonRef = useRef<HTMLButtonElement | null>(null);
  const autofitDropdownRef = useRef<HTMLDivElement | null>(null);
  const [autofitMenuPos, setAutofitMenuPos] = useState<{ top: number; left: number }>({ top: 0, left: 0 });
  const [nudgeDraft, setNudgeDraft] = useState<string | null>(null);
  const [autofitMarginDraft, setAutofitMarginDraft] = useState<string | null>(null);
  const [nudgeTooltipOpen, setNudgeTooltipOpen] = useState<boolean>(false);
  const nudgeControlRef = useRef<HTMLDivElement | null>(null);
  const [nudgeTooltipPos, setNudgeTooltipPos] = useState<{ top: number; left: number }>({ top: 0, left: 0 });

  React.useEffect(() => {
    if (!autofitDropdownOpen) return;
    const handleOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (autofitDropdownRef.current?.contains(target) || autofitButtonRef.current?.contains(target)) return;
      setAutofitDropdownOpen(false);
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setAutofitDropdownOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleKey);
    };
  }, [autofitDropdownOpen]);

  React.useEffect(() => {
    if (!cropDropdownOpen) return;
    const handleOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (cropDropdownRef.current?.contains(target) || cropButtonRef.current?.contains(target)) return;
      setCropDropdownOpen(false);
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setCropDropdownOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleKey);
    };
  }, [cropDropdownOpen]);

  React.useEffect(() => {
    if (!effectDropdownOpen) return;
    const handleOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (effectDropdownRef.current?.contains(target) || effectButtonRef.current?.contains(target)) return;
      setEffectDropdownOpen(false);
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setEffectDropdownOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleKey);
    };
  }, [effectDropdownOpen]);

  React.useEffect(() => {
    if (!curveDropdownOpen) return;
    const handleOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (curveDropdownRef.current?.contains(target) || curveButtonRef.current?.contains(target)) return;
      setCurveDropdownOpen(false);
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setCurveDropdownOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleKey);
    };
  }, [curveDropdownOpen]);

  React.useEffect(() => {
    if (!activeMenu) {
      setActiveFileSubmenu(null);
      setActiveEditSubmenu(null);
      setActiveViewSubmenu(null);
      setActiveLayoutSubmenu(null);
      setActiveWindowSubmenu(null);
      setActiveParametricSubmenu(null);
      setActiveTextSubmenu(null);
      setActiveEffectsSubmenu(null);
      setActive3DSubmenu(null);
      return;
    }
    const handleOutside = (e: MouseEvent) => {
      if (menuBarRef.current && !menuBarRef.current.contains(e.target as Node)) {
        setActiveMenu(null);
        setActiveFileSubmenu(null);
        setActiveEditSubmenu(null);
        setActiveViewSubmenu(null);
        setActiveLayoutSubmenu(null);
        setActiveWindowSubmenu(null);
        setActiveParametricSubmenu(null);
        setActiveTextSubmenu(null);
        setActiveEffectsSubmenu(null);
        setActive3DSubmenu(null);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [activeMenu]);

  const handleToggleSnapMenu = (e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    if (!snapMenuOpen && snapButtonRef.current) {
      const rect = snapButtonRef.current.getBoundingClientRect();
      setSnapMenuPos({
        top: rect.bottom + 2,
        left: Math.max(10, Math.min(rect.left, window.innerWidth - 260)),
      });
    }
    setSnapMenuOpen((prev) => !prev);
  };
  const [showCollabModal, setShowCollabModal] = useState(false);
  const isDark = theme === 'dark';
  const [selectedAnchor, setSelectedAnchor] = useState<number>(4); // 0-8, 4 is Center
  const activeAnchor = objectOrigin !== undefined ? objectOrigin : selectedAnchor;
  const handleSelectAnchor = (idx: number) => {
    setSelectedAnchor(idx);
    onChangeObjectOrigin?.(idx);
  };
  const ORIGIN_LABELS = [
    'Origin: Top-Left',
    'Origin: Top-Center',
    'Origin: Top-Right',
    'Origin: Middle-Left',
    'Origin: Center',
    'Origin: Middle-Right',
    'Origin: Bottom-Left',
    'Origin: Bottom-Center',
    'Origin: Bottom-Right',
  ];
  const [numDraft, setNumDraft] = useState<{ field: string; value: string } | null>(null);
  const skipNextBlurCommitRef = useRef<boolean>(false);
  const [caseMenuOpen, setCaseMenuOpen] = useState<boolean>(false);
  const [cornerStyle, setCornerStyle] = useState<'round' | 'scallop' | 'chamfer'>('round');
  const [lockRatio, setLockRatio] = useState<boolean>(false);
  const [lockCorners, setLockCorners] = useState<boolean>(true);

  // Unit converter helper using the comprehensive units system
  const activeUnitInfo = UNITS_DATA[pageConfig.units] || UNITS_DATA.px;
  const unitSuffix = ` ${activeUnitInfo.symbol}`;

  const toDisplay = (val: number, decimals?: number) => {
    return pxToUnit(val, pageConfig.units, decimals !== undefined ? decimals : activeUnitInfo.decimals);
  };
  const fromDisplay = (val: number) => {
    return unitToPx(val, pageConfig.units);
  };

  const getFineStepForUnit = (unit: PageConfig['units']) => {
    switch (unit) {
      case 'mm':
        return 0.1;
      case 'cm':
        return 0.05;
      case 'in':
        return 0.01;
      case 'px':
        return 1;
      case 'pt':
        return 0.5;
      case 'pc':
        return 0.1;
      default:
        return 0.01;
    }
  };

  const formatFineUnit = (pxVal: number, unit: PageConfig['units'], minDecimals = 1) => {
    const raw = pxToUnit(pxVal, unit, unit === 'px' ? 1 : 3);
    let numStr: string;
    if (unit === 'px') {
      numStr = Number.isInteger(raw) ? String(raw) : raw.toFixed(1);
    } else {
      const trimmed = String(Number(raw.toFixed(3)));
      const parts = trimmed.split('.');
      if (!parts[1] && minDecimals > 0) {
        numStr = `${trimmed}.${'0'.repeat(minDecimals)}`;
      } else if (parts[1] && parts[1].length < minDecimals) {
        numStr = `${parts[0]}.${parts[1].padEnd(minDecimals, '0')}`;
      } else {
        numStr = trimmed;
      }
    }
    const sym = (UNITS_DATA[unit] || UNITS_DATA.px).symbol;
    return `${numStr} ${sym}`;
  };

  const currentNudgePx = pageConfig.nudgeDistance ?? unitToPx(0.1, 'mm');
  const currentAutofitMarginPx = pageConfig.autofitMargin ?? 0;

  const commitNudgeValue = (rawInput: string) => {
    const parsedPx = parseMeasurementToPx(rawInput, pageConfig.units);
    if (parsedPx !== null && parsedPx > 0) {
      onUpdatePageConfig({ nudgeDistance: Math.max(0.01, parsedPx) });
    }
    setNudgeDraft(null);
  };

  const stepNudgeDistance = (direction: 1 | -1) => {
    const step = getFineStepForUnit(pageConfig.units);
    const currentInUnit = pxToUnit(currentNudgePx, pageConfig.units, 3);
    const minVal = pageConfig.units === 'px' ? 0.5 : step;
    const nextInUnit = Math.max(minVal, Number((currentInUnit + direction * step).toFixed(3)));
    onUpdatePageConfig({ nudgeDistance: fromDisplay(nextInUnit) });
    setNudgeDraft(null);
  };

  const commitAutofitMarginValue = (rawInput: string) => {
    const parsedPx = parseMeasurementToPx(rawInput, pageConfig.units);
    if (parsedPx !== null && parsedPx >= 0) {
      onUpdatePageConfig({ autofitMargin: Math.max(0, parsedPx) });
    }
    setAutofitMarginDraft(null);
  };

  const stepAutofitMargin = (direction: 1 | -1) => {
    const step = getFineStepForUnit(pageConfig.units);
    const currentInUnit = pxToUnit(currentAutofitMarginPx, pageConfig.units, 3);
    const nextInUnit = Math.max(0, Number((currentInUnit + direction * step).toFixed(3)));
    onUpdatePageConfig({ autofitMargin: fromDisplay(nextInUnit) });
    setAutofitMarginDraft(null);
  };

  const isSelected = !!selectedObject;
  const isDimensionSelected = !!(selectedObject && (selectedObject as any).isDimension);
  const isDimensionTool = ['dimension', 'hv_dimension', 'angular_dimension', 'segment_dimension', 'callout'].includes(activeTool);
  const isEffectTool = ['shadow', 'contour', 'blend', 'distort', 'envelope', 'extrude', 'block_shadow'].includes(activeTool);
  const isFreehandCurveTool = ['freehand', 'line2p', 'bezier', 'pen', 'b_spline', 'polyline', 'curve_3p'].includes(activeTool);
  const isCropTool = ['crop', 'knife', 'virtual_segment_delete', 'eraser'].includes(activeTool);
  const isSmartFillTool = activeTool === 'smart_fill';
  const isTransparencyTool = activeTool === 'transparency';
  const isEyedropperTool = activeTool === 'eyedropper';
  const isZoomTool = activeTool === 'zoom' || activeTool === 'pan';
  const canShape = canShapeSelection(selectedObject);
  const isText =
    !canShape &&
    ((selectedObject &&
      (selectedObject.type === 'i-text' ||
        selectedObject.type === 'text' ||
        selectedObject.type === 'textbox' ||
        Boolean((selectedObject as any).isTextOnPath))) ||
      activeTool === 'text');
  const isRect = selectedObject && selectedObject.type === 'rect';

  const handleTransformCase = (mode: 'upper' | 'lower' | 'title') => {
    setCaseMenuOpen(false);
    if (!selectedObject) return;
    const currentText = (selectedObject as any).text;
    if (typeof currentText !== 'string') return;
    let newText = currentText;
    if (mode === 'upper') newText = currentText.toUpperCase();
    else if (mode === 'lower') newText = currentText.toLowerCase();
    else if (mode === 'title') {
      newText = currentText.replace(/\w\S*/g, (txt: string) => txt.charAt(0).toUpperCase() + txt.substring(1).toLowerCase());
    }
    (selectedObject as any).set('text', newText);
    selectedObject.setCoords();
    const c = (selectedObject as any).canvas;
    if (c) {
      c.fire('object:modified', { target: selectedObject });
      c.requestRenderAll();
    }
  };

  const menuItems = [
    { label: 'File', accel: 'F', key: 'file' },
    { label: 'Edit', accel: 'E', key: 'edit' },
    { label: 'View', accel: 'V', key: 'view' },
    { label: 'Layout', accel: 'L', key: 'layout' },
    { label: 'Object', accel: 'O', key: 'object' },
    { label: 'Text', accel: 'T', key: 'text' },
    { label: 'Bitmap', accel: 'B', key: 'bitmap' },
    { label: 'Effects', accel: 'E', key: 'effects' },
    { label: 'Tools', accel: 'o', key: 'tools' },
    { label: 'Window', accel: 'W', key: 'window' },
    { label: 'Macros', accel: 'M', key: 'macros' },
    { label: 'Parametric & Constraints', accel: 'P', key: 'parametric' },
    { label: '3D Modeling', accel: '3', key: 'modeling3d' },
    { label: 'Help', accel: 'H', key: 'help' },
  ];

  return (
    <div
      className={`border-b select-none transition-colors print:hidden ${isDark ? 'bg-[#484b51] border-[#646870] text-zinc-100' : 'bg-[#ebecee] border-[#b5b8bd] text-zinc-900'}`}
      style={{ fontFamily: 'Segoe UI, Tahoma, sans-serif' }}
    >
      {/* =========================================================================
          ROW 0: Application Title Bar (Exact match with image_d50933df.png: Nuradraw - FileName*)
          ========================================================================= */}
      <div
        className={`h-6 border-b px-2.5 flex items-center justify-between text-xs ${
          isDark
            ? 'bg-[#3b3e44] border-[#565a62] text-zinc-100'
            : 'bg-white border-[#dcdee2] text-zinc-900'
        }`}
      >
        <div className="flex items-center gap-2 min-w-0">
          <img
            src="/assets/aistudio/file_icon_4603f4b9.png"
            alt="NuraDRAW"
            className="w-4 h-4 object-contain shrink-0"
            draggable={false}
          />
          <span
            title={`NuraDRAW - ${
              show3DModelingTab && !showWelcomeScreen ? '3D Modeling' : documentName || activeDocTab || 'Home'
            }${isDirty && !show3DModelingTab ? '*' : ''}`}
            className="text-[12px] font-normal tracking-normal truncate"
          >
            NuraDRAW -{' '}
            {show3DModelingTab && !showWelcomeScreen ? '3D Modeling' : documentName || activeDocTab || 'Home'}
            {isDirty && !show3DModelingTab ? '*' : ''}
          </span>
        </div>
      </div>

      {/* =========================================================================
          ROW 1: NuraDraw Classic Menu Bar
          ========================================================================= */}
      <div className={`h-6 border-b px-2 flex items-center justify-between text-xs ${isDark ? 'bg-[#484b51] border-[#60646c]' : 'bg-[#ebecee] border-[#d8dadd]'}`}>
        <div ref={menuBarRef} className="flex items-center space-x-1">
          {menuItems.map((item) => (
            <div key={item.key} className="relative">
              <button
                onClick={() => setActiveMenu(activeMenu === item.key ? null : item.key)}
                className={`px-2 py-0.5 rounded-xs transition-colors ${
                  activeMenu === item.key
                    ? isDark ? 'bg-[#5c6068] text-white font-semibold' : 'bg-[#c9d0d8] text-black font-semibold'
                    : isDark ? 'text-zinc-100 hover:bg-[#575b63]' : 'text-zinc-800 hover:bg-[#dbe0e5]'
                }`}
              >
                {(() => {
                  const idx = item.label.indexOf(item.accel);
                  if (idx === -1) return item.label;
                  return (
                    <>
                      {item.label.slice(0, idx)}
                      <span className="underline font-semibold">{item.accel}</span>
                      {item.label.slice(idx + item.accel.length)}
                    </>
                  );
                })()}
              </button>

              {/* File Dropdown Menu (Exact NuraDraw File Menu Layout) */}
              {activeMenu === 'file' && item.key === 'file' && (
                <ViewportDropdown
                  className={`absolute left-0 top-full mt-0.5 w-64 rounded-xs shadow-2xl py-1 z-50 text-[12px] border ${
                    isDark
                      ? 'bg-[#4e5157] border-[#6a6e77] text-zinc-100'
                      : 'bg-[#f4f4f6] border-[#9a9ea4] text-zinc-900'
                  }`}
                  onMouseLeave={() => setActiveFileSubmenu(null)}
                >
                  {/* 1. New... */}
                  <button
                    onMouseEnter={() => setActiveFileSubmenu(null)}
                    onClick={() => {
                      onNewDocument();
                      setActiveMenu(null);
                    }}
                    className="w-full text-left px-2.5 py-1 hover:bg-[#c9ced4] dark:hover:bg-zinc-700 flex items-center justify-between"
                  >
                    <span className="flex items-center gap-2.5">
                      <IconDocNew className="w-4 h-4 shrink-0" />
                      <span><span className="underline">N</span>ew...</span>
                    </span>
                    <span className="text-zinc-500 dark:text-zinc-400 text-[11px]">Ctrl+N</span>
                  </button>

                  {/* 2. New from Template... */}
                  <button
                    onMouseEnter={() => setActiveFileSubmenu(null)}
                    onClick={() => {
                      (onNewFromTemplate || onOpenWelcome)?.();
                      setActiveMenu(null);
                    }}
                    className="w-full text-left px-2.5 py-1 hover:bg-[#c9ced4] dark:hover:bg-zinc-700 flex items-center justify-between"
                  >
                    <span className="flex items-center gap-2.5">
                      <IconTemplateNew className="w-4 h-4 shrink-0" />
                      <span>New <span className="underline">f</span>rom Template...</span>
                    </span>
                  </button>

                  {/* 3. Open... */}
                  <button
                    onMouseEnter={() => setActiveFileSubmenu(null)}
                    onClick={() => {
                      onOpenJSON();
                      setActiveMenu(null);
                    }}
                    className="w-full text-left px-2.5 py-1 hover:bg-[#c9ced4] dark:hover:bg-zinc-700 flex items-center justify-between"
                  >
                    <span className="flex items-center gap-2.5">
                      <IconFolderOpen className="w-4 h-4 shrink-0" />
                      <span><span className="underline">O</span>pen...</span>
                    </span>
                    <span className="text-zinc-500 dark:text-zinc-400 text-[11px]">Ctrl+O</span>
                  </button>

                  {/* 4. Open from Cloud... */}
                  <button
                    onMouseEnter={() => setActiveFileSubmenu(null)}
                    onClick={() => {
                      onOpenFromCloud?.();
                      setActiveMenu(null);
                    }}
                    className="w-full text-left px-2.5 py-1 hover:bg-[#c9ced4] dark:hover:bg-zinc-700 flex items-center justify-between"
                  >
                    <span className="flex items-center gap-2.5">
                      <IconCloudOpen className="w-4 h-4 shrink-0" />
                      <span>Open from Cloud...</span>
                    </span>
                  </button>

                  {/* 5. Recent Files > (max 10 saved files) */}
                  <div
                    className="relative"
                    onMouseEnter={() => setActiveFileSubmenu('open_recent')}
                  >
                    <button
                      onClick={() => setActiveFileSubmenu(activeFileSubmenu === 'open_recent' ? null : 'open_recent')}
                      className="w-full text-left px-2.5 py-1 hover:bg-[#c9ced4] dark:hover:bg-zinc-700 flex items-center justify-between"
                    >
                      <span className="flex items-center gap-2.5">
                        <Clock className="w-3.5 h-3.5 shrink-0 text-[#0078d7]" />
                        <span><span className="underline">R</span>ecent Files</span>
                      </span>
                      <span className="flex items-center gap-1.5 text-[10px] text-zinc-600 dark:text-zinc-400">
                        <span>{Math.min(10, recentFiles.length)}/10</span>
                        <span>▶</span>
                      </span>
                    </button>
                    {activeFileSubmenu === 'open_recent' && (
                      <ViewportSubmenu className={`absolute left-full top-0 ml-0.5 w-72 rounded-xs shadow-xl py-1 z-50 border ${
                        isDark ? 'bg-[#4e5157] border-[#6a6e77] text-zinc-100' : 'bg-[#f4f4f6] border-[#9a9ea4] text-zinc-900'
                      }`}>
                        <div className={`px-3 py-1 text-[10px] font-semibold uppercase tracking-wider border-b mb-1 flex items-center justify-between ${
                          isDark ? 'border-zinc-600 text-zinc-400' : 'border-zinc-300 text-zinc-500'
                        }`}>
                          <span>Recent Saved Files</span>
                          <span>Max 10</span>
                        </div>
                        {recentFiles.length === 0 ? (
                          <div className="px-3 py-2 text-zinc-400 italic text-[11px]">No saved files yet</div>
                        ) : (
                          <>
                            <div className="max-h-72 overflow-y-auto">
                              {recentFiles.slice(0, 10).map((rf, idx) => (
                                <button
                                  key={`${rf.name}-${idx}`}
                                  onClick={() => {
                                    onOpenRecent?.(rf.name);
                                    setActiveMenu(null);
                                    setActiveFileSubmenu(null);
                                  }}
                                  className="w-full text-left px-2.5 py-1.5 hover:bg-[#0078d7] hover:text-white flex items-center justify-between gap-2 group"
                                >
                                  <span className="flex items-center gap-1.5 min-w-0">
                                    <span className="text-[10px] font-mono opacity-60 w-4 text-right shrink-0">{idx + 1}.</span>
                                    <img
                                      src="/assets/aistudio/file_icon_4603f4b9.png"
                                      alt=""
                                      className="w-3.5 h-3.5 object-contain shrink-0"
                                      draggable={false}
                                    />
                                    <span className="truncate font-medium">{rf.name}</span>
                                  </span>
                                  <span className="text-[10px] opacity-65 shrink-0">{rf.savedAt}</span>
                                </button>
                              ))}
                            </div>
                            {onClearRecentFiles && (
                              <>
                                <div className={`h-px my-1 mx-2 ${isDark ? 'bg-zinc-600' : 'bg-zinc-300'}`} />
                                <button
                                  onClick={() => {
                                    onClearRecentFiles();
                                    setActiveFileSubmenu(null);
                                  }}
                                  className="w-full text-left px-3 py-1 text-[11px] hover:bg-red-500/85 hover:text-white flex items-center gap-2 text-zinc-500 dark:text-zinc-300"
                                >
                                  <Trash2 className="w-3 h-3 shrink-0" />
                                  <span>Clear Recent Files</span>
                                </button>
                              </>
                            )}
                          </>
                        )}
                      </ViewportSubmenu>
                    )}
                  </div>

                  <div className={`h-px my-1 mx-2 ${isDark ? 'bg-zinc-700' : 'bg-zinc-300'}`} />

                  {/* 6. Close */}
                  <button
                    onMouseEnter={() => setActiveFileSubmenu(null)}
                    onClick={() => {
                      onCloseDocument?.();
                      setActiveMenu(null);
                    }}
                    className="w-full text-left px-2.5 py-1 hover:bg-[#c9ced4] dark:hover:bg-zinc-700 flex items-center justify-between"
                  >
                    <span className="flex items-center gap-2.5">
                      <IconCloseDoc className="w-4 h-4 shrink-0" />
                      <span><span className="underline">C</span>lose</span>
                    </span>
                    <span className="text-zinc-500 dark:text-zinc-400 text-[11px]">Ctrl+W</span>
                  </button>

                  {/* 7. Close All */}
                  <button
                    onMouseEnter={() => setActiveFileSubmenu(null)}
                    onClick={() => {
                      onCloseAllDocuments?.();
                      setActiveMenu(null);
                    }}
                    className="w-full text-left px-2.5 py-1 hover:bg-[#c9ced4] dark:hover:bg-zinc-700 flex items-center justify-between"
                  >
                    <span className="flex items-center gap-2.5">
                      <IconCloseAllDocs className="w-4 h-4 shrink-0" />
                      <span>C<span className="underline">l</span>ose All</span>
                    </span>
                  </button>

                  <div className={`h-px my-1 mx-2 ${isDark ? 'bg-zinc-700' : 'bg-zinc-300'}`} />

                  {/* 8. Save... */}
                  <button
                    disabled={!canSave}
                    onMouseEnter={() => setActiveFileSubmenu(null)}
                    onClick={() => {
                      (onSave || (() => onExport('json')))();
                      setActiveMenu(null);
                    }}
                    className="w-full text-left px-2.5 py-1 hover:bg-[#c9ced4] dark:hover:bg-zinc-700 disabled:opacity-45 flex items-center justify-between"
                  >
                    <span className="flex items-center gap-2.5">
                      <IconSaveDisk className="w-4 h-4 shrink-0" />
                      <span><span className="underline">S</span>ave...</span>
                    </span>
                    <span className="text-zinc-500 dark:text-zinc-400 text-[11px]">Ctrl+S</span>
                  </button>

                  {/* 9. Save As... */}
                  <button
                    onMouseEnter={() => setActiveFileSubmenu(null)}
                    onClick={() => {
                      (onSaveAs || (() => onExport('json')))();
                      setActiveMenu(null);
                    }}
                    className="w-full text-left px-2.5 py-1 hover:bg-[#c9ced4] dark:hover:bg-zinc-700 flex items-center justify-between"
                  >
                    <span className="flex items-center gap-2.5">
                      <IconSaveAsPlus className="w-4 h-4 shrink-0" />
                      <span>Save <span className="underline">A</span>s...</span>
                    </span>
                    <span className="text-zinc-500 dark:text-zinc-400 text-[11px]">F12 / Ctrl+Shift+S</span>
                  </button>

                  {/* 10. Save to Cloud... */}
                  <button
                    onMouseEnter={() => setActiveFileSubmenu(null)}
                    onClick={() => {
                      onSaveToCloud?.();
                      setActiveMenu(null);
                    }}
                    className="w-full text-left px-2.5 py-1 hover:bg-[#c9ced4] dark:hover:bg-zinc-700 flex items-center justify-between"
                  >
                    <span className="flex items-center gap-2.5">
                      <IconCloudSave className="w-4 h-4 shrink-0" />
                      <span>Save to Cloud...</span>
                    </span>
                  </button>

                  {/* 11. Save as Template... */}
                  <button
                    onMouseEnter={() => setActiveFileSubmenu(null)}
                    onClick={() => {
                      onSaveAsTemplate?.();
                      setActiveMenu(null);
                    }}
                    className="w-full text-left px-2.5 py-1 hover:bg-[#c9ced4] dark:hover:bg-zinc-700 flex items-center justify-between"
                  >
                    <span className="flex items-center gap-2.5">
                      <IconSaveTemplate className="w-4 h-4 shrink-0" />
                      <span>Save as Te<span className="underline">m</span>plate...</span>
                    </span>
                  </button>

                  {/* 12. Revert */}
                  <button
                    disabled={!canRevert}
                    onMouseEnter={() => setActiveFileSubmenu(null)}
                    onClick={() => {
                      onRevert?.();
                      setActiveMenu(null);
                    }}
                    className="w-full text-left px-2.5 py-1 hover:bg-[#c9ced4] dark:hover:bg-zinc-700 disabled:opacity-45 flex items-center justify-between"
                  >
                    <span className="flex items-center gap-2.5">
                      <IconRevertDoc className="w-4 h-4 shrink-0" />
                      <span><span className="underline">R</span>evert</span>
                    </span>
                  </button>

                  <div className={`h-px my-1 mx-2 ${isDark ? 'bg-zinc-700' : 'bg-zinc-300'}`} />

                  {/* 13. Acquire Image > */}
                  <div
                    className="relative"
                    onMouseEnter={() => setActiveFileSubmenu('acquire_image')}
                  >
                    <button
                      onClick={() => setActiveFileSubmenu(activeFileSubmenu === 'acquire_image' ? null : 'acquire_image')}
                      className="w-full text-left px-2.5 py-1 hover:bg-[#c9ced4] dark:hover:bg-zinc-700 flex items-center justify-between"
                    >
                      <span className="flex items-center gap-2.5">
                        <span className="w-4 h-4 shrink-0" />
                        <span>Ac<span className="underline">q</span>uire Image</span>
                      </span>
                      <span className="text-[10px] text-zinc-600 dark:text-zinc-400">▶</span>
                    </button>
                    {activeFileSubmenu === 'acquire_image' && (
                      <ViewportSubmenu className={`absolute left-full top-0 ml-0.5 w-52 rounded-xs shadow-xl py-1 z-50 border ${
                        isDark ? 'bg-[#4e5157] border-[#6a6e77] text-zinc-100' : 'bg-[#f4f4f6] border-[#9a9ea4] text-zinc-900'
                      }`}>
                        <button
                          onClick={() => {
                            (onAcquireImage ? onAcquireImage('file') : onImport?.());
                            setActiveMenu(null);
                          }}
                          className="w-full text-left px-3 py-1 hover:bg-[#0078d7] hover:text-white"
                        >
                          Select Source / File...
                        </button>
                        <button
                          onClick={() => {
                            onAcquireImage?.('clipboard');
                            setActiveMenu(null);
                          }}
                          className="w-full text-left px-3 py-1 hover:bg-[#0078d7] hover:text-white"
                        >
                          Acquire from Clipboard
                        </button>
                      </ViewportSubmenu>
                    )}
                  </div>

                  {/* 14. Import... */}
                  <button
                    onMouseEnter={() => setActiveFileSubmenu(null)}
                    onClick={() => {
                      (onImport || onOpenJSON)();
                      setActiveMenu(null);
                    }}
                    className="w-full text-left px-2.5 py-1 hover:bg-[#c9ced4] dark:hover:bg-zinc-700 flex items-center justify-between"
                  >
                    <span className="flex items-center gap-2.5">
                      <IconImportArrow className="w-4 h-4 shrink-0" />
                      <span><span className="underline">I</span>mport...</span>
                    </span>
                    <span className="text-zinc-500 dark:text-zinc-400 text-[11px]">Ctrl+I</span>
                  </button>

                  {/* 15. Export... */}
                  <button
                    onMouseEnter={() => setActiveFileSubmenu(null)}
                    onClick={() => {
                      onExport('svg');
                      setActiveMenu(null);
                    }}
                    className="w-full text-left px-2.5 py-1 hover:bg-[#c9ced4] dark:hover:bg-zinc-700 flex items-center justify-between"
                  >
                    <span className="flex items-center gap-2.5">
                      <IconExportArrow className="w-4 h-4 shrink-0" />
                      <span><span className="underline">E</span>xport...</span>
                    </span>
                    <span className="text-zinc-500 dark:text-zinc-400 text-[11px]">Ctrl+E</span>
                  </button>

                  {/* 16. Export For > */}
                  <div
                    className="relative"
                    onMouseEnter={() => setActiveFileSubmenu('export_for')}
                  >
                    <button
                      onClick={() => setActiveFileSubmenu(activeFileSubmenu === 'export_for' ? null : 'export_for')}
                      className="w-full text-left px-2.5 py-1 hover:bg-[#c9ced4] dark:hover:bg-zinc-700 flex items-center justify-between"
                    >
                      <span className="flex items-center gap-2.5">
                        <span className="w-4 h-4 shrink-0" />
                        <span>Export Fo<span className="underline">r</span></span>
                      </span>
                      <span className="text-[10px] text-zinc-600 dark:text-zinc-400">▶</span>
                    </button>
                    {activeFileSubmenu === 'export_for' && (
                      <ViewportSubmenu className={`absolute left-full top-0 ml-0.5 w-52 rounded-xs shadow-xl py-1 z-50 border ${
                        isDark ? 'bg-[#4e5157] border-[#6a6e77] text-zinc-100' : 'bg-[#f4f4f6] border-[#9a9ea4] text-zinc-900'
                      }`}>
                        <button
                          onClick={() => {
                            (onQuickExport ? onQuickExport('png', 1) : onExport('png'));
                            setActiveMenu(null);
                          }}
                          className="w-full text-left px-3 py-1 hover:bg-[#0078d7] hover:text-white flex items-center justify-between gap-2"
                        >
                          <span>Web (PNG 1x)...</span>
                          <span className="text-[10px] opacity-75">Ctrl+Alt+Shift+S</span>
                        </button>
                        <button
                          onClick={() => {
                            (onQuickExport ? onQuickExport('png', 3) : onExport('png'));
                            setActiveMenu(null);
                          }}
                          className="w-full text-left px-3 py-1 hover:bg-[#0078d7] hover:text-white"
                        >
                          Office / High-Res (PNG 3x)...
                        </button>
                        <button
                          onClick={() => {
                            (onQuickExport ? onQuickExport('svg') : onExport('svg'));
                            setActiveMenu(null);
                          }}
                          className="w-full text-left px-3 py-1 hover:bg-[#0078d7] hover:text-white"
                        >
                          HTML5 / Vector (SVG)...
                        </button>
                        <button
                          onClick={() => {
                            (onQuickExport ? onQuickExport('dwg') : onExport('dwg'));
                            setActiveMenu(null);
                          }}
                          className="w-full text-left px-3 py-1 hover:bg-[#0078d7] hover:text-white"
                        >
                          AutoCAD Drawing (.dwg)...
                        </button>
                      </ViewportSubmenu>
                    )}
                  </div>

                  {/* 17. Export Docker > */}
                  <div
                    className="relative"
                    onMouseEnter={() => setActiveFileSubmenu('export_docker')}
                  >
                    <button
                      onClick={() => setActiveFileSubmenu(activeFileSubmenu === 'export_docker' ? null : 'export_docker')}
                      className="w-full text-left px-2.5 py-1 hover:bg-[#c9ced4] dark:hover:bg-zinc-700 flex items-center justify-between"
                    >
                      <span className="flex items-center gap-2.5">
                        <span className="w-4 h-4 shrink-0" />
                        <span>Export Docker</span>
                      </span>
                      <span className="text-[10px] text-zinc-600 dark:text-zinc-400">▶</span>
                    </button>
                    {activeFileSubmenu === 'export_docker' && (
                      <ViewportSubmenu className={`absolute left-full top-0 ml-0.5 w-48 rounded-xs shadow-xl py-1 z-50 border ${
                        isDark ? 'bg-[#4e5157] border-[#6a6e77] text-zinc-100' : 'bg-[#f4f4f6] border-[#9a9ea4] text-zinc-900'
                      }`}>
                        <button
                          onClick={() => {
                            onExport('svg');
                            setActiveMenu(null);
                          }}
                          className="w-full text-left px-3 py-1 hover:bg-[#0078d7] hover:text-white"
                        >
                          Open Export Panel...
                        </button>
                        <button
                          onClick={() => {
                            (onQuickExport ? onQuickExport('svg') : onExport('svg'));
                            setActiveMenu(null);
                          }}
                          className="w-full text-left px-3 py-1 hover:bg-[#0078d7] hover:text-white"
                        >
                          Quick Export SVG
                        </button>
                        <button
                          onClick={() => {
                            (onQuickExport ? onQuickExport('png', 2) : onExport('png'));
                            setActiveMenu(null);
                          }}
                          className="w-full text-left px-3 py-1 hover:bg-[#0078d7] hover:text-white"
                        >
                          Quick Export PNG
                        </button>
                        <button
                          onClick={() => {
                            (onQuickExport ? onQuickExport('dwg') : onExport('dwg'));
                            setActiveMenu(null);
                          }}
                          className="w-full text-left px-3 py-1 hover:bg-[#0078d7] hover:text-white"
                        >
                          Quick Export DWG
                        </button>
                      </ViewportSubmenu>
                    )}
                  </div>

                  {/* 18. Send To > */}
                  <div
                    className="relative"
                    onMouseEnter={() => setActiveFileSubmenu('send_to')}
                  >
                    <button
                      onClick={() => setActiveFileSubmenu(activeFileSubmenu === 'send_to' ? null : 'send_to')}
                      className="w-full text-left px-2.5 py-1 hover:bg-[#c9ced4] dark:hover:bg-zinc-700 flex items-center justify-between"
                    >
                      <span className="flex items-center gap-2.5">
                        <span className="w-4 h-4 shrink-0" />
                        <span>Sen<span className="underline">d</span> To</span>
                      </span>
                      <span className="text-[10px] text-zinc-600 dark:text-zinc-400">▶</span>
                    </button>
                    {activeFileSubmenu === 'send_to' && (
                      <ViewportSubmenu className={`absolute left-full top-0 ml-0.5 w-52 rounded-xs shadow-xl py-1 z-50 border ${
                        isDark ? 'bg-[#4e5157] border-[#6a6e77] text-zinc-100' : 'bg-[#f4f4f6] border-[#9a9ea4] text-zinc-900'
                      }`}>
                        <button
                          onClick={() => {
                            (onSendTo ? onSendTo('desktop') : onQuickExport?.('ndr'));
                            setActiveMenu(null);
                          }}
                          className="w-full text-left px-3 py-1 hover:bg-[#0078d7] hover:text-white"
                        >
                          Desktop (Download .ndr)
                        </button>
                        <button
                          onClick={() => {
                            (onSendTo ? onSendTo('mail') : setShowCollabModal(true));
                            setActiveMenu(null);
                          }}
                          className="w-full text-left px-3 py-1 hover:bg-[#0078d7] hover:text-white"
                        >
                          Mail / Copy Share Link
                        </button>
                        <button
                          onClick={() => {
                            (onSendTo ? onSendTo('cloud') : onSaveToCloud?.());
                            setActiveMenu(null);
                          }}
                          className="w-full text-left px-3 py-1 hover:bg-[#0078d7] hover:text-white"
                        >
                          Cloud Workspace
                        </button>
                      </ViewportSubmenu>
                    )}
                  </div>

                  {/* 19. Publish to PDF */}
                  <button
                    onMouseEnter={() => setActiveFileSubmenu(null)}
                    onClick={() => {
                      onExport('pdf');
                      setActiveMenu(null);
                    }}
                    className="w-full text-left px-2.5 py-1 hover:bg-[#c9ced4] dark:hover:bg-zinc-700 flex items-center justify-between"
                  >
                    <span className="flex items-center gap-2.5">
                      <IconExportPdf className="w-4 h-4 shrink-0" />
                      <span>Publis<span className="underline">h</span> to PDF</span>
                    </span>
                  </button>

                  <div className={`h-px my-1 mx-2 ${isDark ? 'bg-zinc-700' : 'bg-zinc-300'}`} />

                  {/* 20. Print Merge > */}
                  <div
                    className="relative"
                    onMouseEnter={() => setActiveFileSubmenu('print_merge')}
                  >
                    <button
                      onClick={() => setActiveFileSubmenu(activeFileSubmenu === 'print_merge' ? null : 'print_merge')}
                      className="w-full text-left px-2.5 py-1 hover:bg-[#c9ced4] dark:hover:bg-zinc-700 flex items-center justify-between"
                    >
                      <span className="flex items-center gap-2.5">
                        <span className="w-4 h-4 shrink-0" />
                        <span>Print <span className="underline">M</span>erge</span>
                      </span>
                      <span className="text-[10px] text-zinc-600 dark:text-zinc-400">▶</span>
                    </button>
                    {activeFileSubmenu === 'print_merge' && (
                      <ViewportSubmenu className={`absolute left-full top-0 ml-0.5 w-60 rounded-xs shadow-xl py-1 z-50 border ${
                        isDark ? 'bg-[#4e5157] border-[#6a6e77] text-zinc-100' : 'bg-[#f4f4f6] border-[#9a9ea4] text-zinc-900'
                      }`}>
                        <button
                          onClick={() => {
                            onPrintMerge?.('create_load');
                            setActiveMenu(null);
                          }}
                          className="w-full text-left px-3 py-1 hover:bg-[#0078d7] hover:text-white font-medium"
                        >
                          Create/Load Print Merge...
                        </button>
                        <button
                          disabled={!hasPrintMergeData}
                          onClick={() => {
                            onPrintMerge?.('edit');
                            setActiveMenu(null);
                          }}
                          className="w-full text-left px-3 py-1 hover:bg-[#0078d7] hover:text-white disabled:opacity-40 disabled:pointer-events-none"
                        >
                          Edit Print Merge...
                        </button>
                        <div className={`h-px my-1 mx-2 ${isDark ? 'bg-zinc-700' : 'bg-zinc-300'}`} />
                        <button
                          disabled={!hasPrintMergeData}
                          onClick={() => {
                            onPrintMerge?.('merge_new_doc');
                            setActiveMenu(null);
                          }}
                          className="w-full text-left px-3 py-1 hover:bg-[#0078d7] hover:text-white disabled:opacity-40 disabled:pointer-events-none"
                        >
                          Merge to New Document
                        </button>
                        <button
                          disabled={!hasPrintMergeData}
                          onClick={() => {
                            onPrintMerge?.('perform');
                            setActiveMenu(null);
                          }}
                          className="w-full text-left px-3 py-1 hover:bg-[#0078d7] hover:text-white disabled:opacity-40 disabled:pointer-events-none"
                        >
                          Perform Print Merge...
                        </button>
                        <div className={`h-px my-1 mx-2 ${isDark ? 'bg-zinc-700' : 'bg-zinc-300'}`} />
                        <button
                          onClick={() => {
                            onPrintMerge?.('insert_field');
                            setActiveMenu(null);
                          }}
                          className="w-full text-left px-3 py-1 hover:bg-[#0078d7] hover:text-white"
                        >
                          Insert Merge Field (&lt;Name&gt;)
                        </button>
                        <button
                          disabled={!hasPrintMergeData}
                          onClick={() => {
                            onPrintMerge?.('toggle_toolbar');
                            setActiveMenu(null);
                          }}
                          className="w-full text-left px-3 py-1 hover:bg-[#0078d7] hover:text-white disabled:opacity-40 disabled:pointer-events-none"
                        >
                          Toggle Print Merge Toolbar
                        </button>
                      </ViewportSubmenu>
                    )}
                  </div>

                  <div className={`h-px my-1 mx-2 ${isDark ? 'bg-zinc-700' : 'bg-zinc-300'}`} />

                  {/* 21. Print... */}
                  <button
                    onMouseEnter={() => setActiveFileSubmenu(null)}
                    onClick={() => {
                      (onPrint || (() => window.print()))();
                      setActiveMenu(null);
                    }}
                    className="w-full text-left px-2.5 py-1 hover:bg-[#c9ced4] dark:hover:bg-zinc-700 flex items-center justify-between"
                  >
                    <span className="flex items-center gap-2.5">
                      <IconPrinter className="w-4 h-4 shrink-0" />
                      <span><span className="underline">P</span>rint...</span>
                    </span>
                    <span className="text-zinc-500 dark:text-zinc-400 text-[11px]">Ctrl+P</span>
                  </button>

                  {/* 22. Print Preview... */}
                  <button
                    onMouseEnter={() => setActiveFileSubmenu(null)}
                    onClick={() => {
                      onPrintPreview?.();
                      setActiveMenu(null);
                    }}
                    className="w-full text-left px-2.5 py-1 hover:bg-[#c9ced4] dark:hover:bg-zinc-700 flex items-center justify-between"
                  >
                    <span className="flex items-center gap-2.5">
                      <IconPrintPreview className="w-4 h-4 shrink-0" />
                      <span>Print Pre<span className="underline">v</span>iew...</span>
                    </span>
                  </button>

                  <div className={`h-px my-1 mx-2 ${isDark ? 'bg-zinc-700' : 'bg-zinc-300'}`} />

                  {/* 23. Document Properties... */}
                  <button
                    onMouseEnter={() => setActiveFileSubmenu(null)}
                    onClick={() => {
                      onOpenPageSetup?.();
                      setActiveMenu(null);
                    }}
                    className="w-full text-left px-2.5 py-1 hover:bg-[#c9ced4] dark:hover:bg-zinc-700 flex items-center justify-between"
                  >
                    <span className="flex items-center gap-2.5">
                      <IconDocProperties className="w-4 h-4 shrink-0" />
                      <span>Document <span className="underline">P</span>roperties...</span>
                    </span>
                  </button>

                  {/* 23b. Options & Settings... */}
                  <button
                    onMouseEnter={() => setActiveFileSubmenu(null)}
                    onClick={() => {
                      onOpenSettings?.();
                      setActiveMenu(null);
                    }}
                    className="w-full text-left px-2.5 py-1 hover:bg-[#c9ced4] dark:hover:bg-zinc-700 flex items-center justify-between"
                  >
                    <span className="flex items-center gap-2.5">
                      <Settings className="w-4 h-4 shrink-0 text-emerald-500" />
                      <span>Options &amp; Settings...</span>
                    </span>
                    <span className="text-zinc-500 dark:text-zinc-400 text-[11px]">Ctrl+J</span>
                  </button>

                  <div className={`h-px my-1 mx-2 ${isDark ? 'bg-zinc-700' : 'bg-zinc-300'}`} />

                  {/* 24. Exit */}
                  <button
                    onMouseEnter={() => setActiveFileSubmenu(null)}
                    onClick={() => {
                      (onExit || onOpenWelcome)?.();
                      setActiveMenu(null);
                    }}
                    className="w-full text-left px-2.5 py-1 hover:bg-[#c9ced4] dark:hover:bg-zinc-700 flex items-center justify-between"
                  >
                    <span className="flex items-center gap-2.5">
                      <IconPowerExit className="w-4 h-4 shrink-0" />
                      <span>E<span className="underline">x</span>it</span>
                    </span>
                    <span className="text-zinc-500 dark:text-zinc-400 text-[11px]">Alt+F4</span>
                  </button>
                </ViewportDropdown>
              )}

              {/* Edit Dropdown Menu (Exact NuraDraw Edit Menu Layout matching edit_tab_c6f39bd0.jpg) */}
              {activeMenu === 'edit' && item.key === 'edit' && (
                <ViewportDropdown
                  className={`absolute left-0 top-full mt-0.5 w-64 rounded-xs shadow-2xl py-1 z-50 text-[12px] border ${
                    isDark
                      ? 'bg-[#4e5157] border-[#6a6e77] text-zinc-100'
                      : 'bg-[#f4f4f6] border-[#9a9ea4] text-zinc-900'
                  }`}
                  onMouseLeave={() => setActiveEditSubmenu(null)}
                >
                  {/* 1. Undo */}
                  <button
                    disabled={!canUndo}
                    onMouseEnter={() => setActiveEditSubmenu(null)}
                    onClick={() => {
                      onUndo();
                      setActiveMenu(null);
                    }}
                    className="w-full text-left px-2.5 py-1 hover:bg-[#c9ced4] dark:hover:bg-zinc-700 flex items-center justify-between disabled:opacity-40 disabled:pointer-events-none"
                  >
                    <span className="flex items-center gap-2.5">
                      <IconUndoMenu className="w-4 h-4 shrink-0" />
                      <span>
                        <span className="underline">U</span>ndo{undoLabel ? ` ${undoLabel}` : ''}
                      </span>
                    </span>
                    <span className="text-zinc-500 dark:text-zinc-400 text-[11px]">Ctrl+Z</span>
                  </button>

                  {/* 2. Redo */}
                  <button
                    disabled={!canRedo}
                    onMouseEnter={() => setActiveEditSubmenu(null)}
                    onClick={() => {
                      onRedo();
                      setActiveMenu(null);
                    }}
                    className="w-full text-left px-2.5 py-1 hover:bg-[#c9ced4] dark:hover:bg-zinc-700 flex items-center justify-between disabled:opacity-40 disabled:pointer-events-none"
                  >
                    <span className="flex items-center gap-2.5">
                      <IconRedoMenu className="w-4 h-4 shrink-0" />
                      <span>
                        R<span className="underline">e</span>do
                      </span>
                    </span>
                    <span className="text-zinc-500 dark:text-zinc-400 text-[11px]">Ctrl+Shift+Z</span>
                  </button>

                  {/* 3. Repeat */}
                  <button
                    disabled={!canRepeat}
                    onMouseEnter={() => setActiveEditSubmenu(null)}
                    onClick={() => {
                      onRepeat?.();
                      setActiveMenu(null);
                    }}
                    className="w-full text-left px-2.5 py-1 hover:bg-[#c9ced4] dark:hover:bg-zinc-700 flex items-center justify-between disabled:opacity-40 disabled:pointer-events-none"
                  >
                    <span className="flex items-center gap-2.5">
                      <IconRepeatMenu className="w-4 h-4 shrink-0" />
                      <span>{repeatLabel || 'Repeat'}</span>
                    </span>
                    <span className="text-zinc-500 dark:text-zinc-400 text-[11px]">Ctrl+R</span>
                  </button>

                  <div className={`h-px my-1 mx-2 ${isDark ? 'bg-zinc-700' : 'bg-zinc-300'}`} />

                  {/* 4. Bring into Focus */}
                  <button
                    disabled={!selectedObject}
                    onMouseEnter={() => setActiveEditSubmenu(null)}
                    onClick={() => {
                      onBringIntoFocus?.();
                      setActiveMenu(null);
                    }}
                    className="w-full text-left px-2.5 py-1 hover:bg-[#c9ced4] dark:hover:bg-zinc-700 flex items-center justify-between disabled:opacity-40 disabled:pointer-events-none"
                  >
                    <span className="flex items-center gap-2.5">
                      <IconBringIntoFocus className="w-4 h-4 shrink-0" />
                      <span>
                        Bring into <span className="underline">F</span>ocus
                      </span>
                    </span>
                  </button>

                  {/* 5. Exit Focus Mode */}
                  <button
                    disabled={!isFocusMode && !isPowerClipEditing}
                    onMouseEnter={() => setActiveEditSubmenu(null)}
                    onClick={() => {
                      onExitFocusMode?.();
                      setActiveMenu(null);
                    }}
                    className="w-full text-left px-2.5 py-1 hover:bg-[#c9ced4] dark:hover:bg-zinc-700 flex items-center justify-between disabled:opacity-40 disabled:pointer-events-none"
                  >
                    <span className="flex items-center gap-2.5">
                      <IconExitFocusMode className="w-4 h-4 shrink-0" />
                      <span>Exit Focus Mode</span>
                    </span>
                    <span className="text-zinc-500 dark:text-zinc-400 text-[11px]">Shift+Esc</span>
                  </button>

                  <div className={`h-px my-1 mx-2 ${isDark ? 'bg-zinc-700' : 'bg-zinc-300'}`} />

                  {/* 6. Cut */}
                  <button
                    disabled={!selectedObject}
                    onMouseEnter={() => setActiveEditSubmenu(null)}
                    onClick={() => {
                      onCut?.();
                      setActiveMenu(null);
                    }}
                    className="w-full text-left px-2.5 py-1 hover:bg-[#c9ced4] dark:hover:bg-zinc-700 flex items-center justify-between disabled:opacity-40 disabled:pointer-events-none"
                  >
                    <span className="flex items-center gap-2.5">
                      <IconCut className="w-4 h-4 shrink-0" />
                      <span>
                        Cu<span className="underline">t</span>
                      </span>
                    </span>
                    <span className="text-zinc-500 dark:text-zinc-400 text-[11px]">Ctrl+X</span>
                  </button>

                  {/* 7. Copy */}
                  <button
                    disabled={!selectedObject}
                    onMouseEnter={() => setActiveEditSubmenu(null)}
                    onClick={() => {
                      onCopy?.();
                      setActiveMenu(null);
                    }}
                    className="w-full text-left px-2.5 py-1 hover:bg-[#c9ced4] dark:hover:bg-zinc-700 flex items-center justify-between disabled:opacity-40 disabled:pointer-events-none"
                  >
                    <span className="flex items-center gap-2.5">
                      <IconCopyDoc className="w-4 h-4 shrink-0" />
                      <span>
                        <span className="underline">C</span>opy
                      </span>
                    </span>
                    <span className="text-zinc-500 dark:text-zinc-400 text-[11px]">Ctrl+C</span>
                  </button>

                  {/* 8. Copy Properties From... */}
                  <button
                    disabled={!selectedObject}
                    onMouseEnter={() => setActiveEditSubmenu(null)}
                    onClick={() => {
                      onCopyPropertiesFrom?.();
                      setActiveMenu(null);
                    }}
                    className="w-full text-left px-2.5 py-1 hover:bg-[#c9ced4] dark:hover:bg-zinc-700 flex items-center justify-between disabled:opacity-40 disabled:pointer-events-none"
                  >
                    <span className="flex items-center gap-2.5">
                      <IconCopyProperties className="w-4 h-4 shrink-0" />
                      <span>
                        Copy Properties Fro<span className="underline">m</span>...
                      </span>
                    </span>
                  </button>

                  {/* 9. Paste */}
                  <button
                    disabled={!canPaste}
                    onMouseEnter={() => setActiveEditSubmenu(null)}
                    onClick={() => {
                      onPaste?.();
                      setActiveMenu(null);
                    }}
                    className="w-full text-left px-2.5 py-1 hover:bg-[#c9ced4] dark:hover:bg-zinc-700 flex items-center justify-between disabled:opacity-40 disabled:pointer-events-none"
                  >
                    <span className="flex items-center gap-2.5">
                      <IconPasteDoc className="w-4 h-4 shrink-0" />
                      <span>
                        <span className="underline">P</span>aste
                      </span>
                    </span>
                    <span className="text-zinc-500 dark:text-zinc-400 text-[11px]">Ctrl+V</span>
                  </button>

                  {/* 10. Paste in View */}
                  <button
                    disabled={!canPaste}
                    onMouseEnter={() => setActiveEditSubmenu(null)}
                    onClick={() => {
                      onPasteInView?.();
                      setActiveMenu(null);
                    }}
                    className="w-full text-left px-2.5 py-1 hover:bg-[#c9ced4] dark:hover:bg-zinc-700 flex items-center justify-between disabled:opacity-40 disabled:pointer-events-none"
                  >
                    <span className="flex items-center gap-2.5">
                      <IconPasteInView className="w-4 h-4 shrink-0" />
                      <span>
                        Paste in <span className="underline">V</span>iew
                      </span>
                    </span>
                    <span className="text-zinc-500 dark:text-zinc-400 text-[11px]">Ctrl+Shift+V</span>
                  </button>

                  {/* 11. Paste Special... */}
                  <button
                    disabled={!canPaste}
                    onMouseEnter={() => setActiveEditSubmenu(null)}
                    onClick={() => {
                      onPasteSpecial?.();
                      setActiveMenu(null);
                    }}
                    className="w-full text-left px-2.5 py-1 hover:bg-[#c9ced4] dark:hover:bg-zinc-700 flex items-center justify-between disabled:opacity-40 disabled:pointer-events-none"
                  >
                    <span className="flex items-center gap-2.5">
                      <IconPasteSpecial className="w-4 h-4 shrink-0" />
                      <span>
                        Paste <span className="underline">S</span>pecial...
                      </span>
                    </span>
                  </button>

                  {/* 12. Delete */}
                  <button
                    disabled={!selectedObject}
                    onMouseEnter={() => setActiveEditSubmenu(null)}
                    onClick={() => {
                      onDelete?.();
                      setActiveMenu(null);
                    }}
                    className="w-full text-left px-2.5 py-1 hover:bg-[#c9ced4] dark:hover:bg-zinc-700 flex items-center justify-between disabled:opacity-40 disabled:pointer-events-none"
                  >
                    <span className="flex items-center gap-2.5">
                      <IconTrashDelete className="w-4 h-4 shrink-0" />
                      <span>
                        <span className="underline">D</span>elete
                      </span>
                    </span>
                    <span className="text-zinc-500 dark:text-zinc-400 text-[11px]">Delete</span>
                  </button>

                  <div className={`h-px my-1 mx-2 ${isDark ? 'bg-zinc-700' : 'bg-zinc-300'}`} />

                  {/* 13. Duplicate */}
                  <button
                    disabled={!selectedObject}
                    onMouseEnter={() => setActiveEditSubmenu(null)}
                    onClick={() => {
                      onDuplicate?.();
                      setActiveMenu(null);
                    }}
                    className="w-full text-left px-2.5 py-1 hover:bg-[#c9ced4] dark:hover:bg-zinc-700 flex items-center justify-between disabled:opacity-40 disabled:pointer-events-none"
                  >
                    <span className="flex items-center gap-2.5">
                      <IconDuplicatePlus className="w-4 h-4 shrink-0" />
                      <span>
                        <span className="underline">D</span>uplicate
                      </span>
                    </span>
                    <span className="text-zinc-500 dark:text-zinc-400 text-[11px]">Ctrl+D</span>
                  </button>

                  {/* 14. Clone */}
                  <button
                    disabled={!selectedObject}
                    onMouseEnter={() => setActiveEditSubmenu(null)}
                    onClick={() => {
                      onClone?.();
                      setActiveMenu(null);
                    }}
                    className="w-full text-left px-2.5 py-1 hover:bg-[#c9ced4] dark:hover:bg-zinc-700 flex items-center justify-between disabled:opacity-40 disabled:pointer-events-none"
                  >
                    <span className="flex items-center gap-2.5">
                      <IconCloneDual className="w-4 h-4 shrink-0" />
                      <span>
                        Clo<span className="underline">n</span>e
                      </span>
                    </span>
                  </button>

                  <div className={`h-px my-1 mx-2 ${isDark ? 'bg-zinc-700' : 'bg-zinc-300'}`} />

                  {/* 15. Select All > */}
                  <div
                    className="relative"
                    onMouseEnter={() => setActiveEditSubmenu('select_all')}
                  >
                    <button
                      onClick={() =>
                        setActiveEditSubmenu(activeEditSubmenu === 'select_all' ? null : 'select_all')
                      }
                      className="w-full text-left px-2.5 py-1 hover:bg-[#c9ced4] dark:hover:bg-zinc-700 flex items-center justify-between"
                    >
                      <span className="flex items-center gap-2.5">
                        <span className="w-4 h-4 shrink-0" />
                        <span>
                          Select <span className="underline">A</span>ll
                        </span>
                      </span>
                      <span className="text-[10px] text-zinc-600 dark:text-zinc-400">▶</span>
                    </button>
                    {activeEditSubmenu === 'select_all' && (
                      <ViewportSubmenu
                        className={`absolute left-full top-0 ml-0.5 w-48 rounded-xs shadow-xl py-1 z-50 border ${
                          isDark
                            ? 'bg-[#4e5157] border-[#6a6e77] text-zinc-100'
                            : 'bg-[#f4f4f6] border-[#9a9ea4] text-zinc-900'
                        }`}
                      >
                        <button
                          onClick={() => {
                            onSelectAll?.('objects');
                            setActiveMenu(null);
                          }}
                          className="w-full text-left px-3 py-1 hover:bg-[#0078d7] hover:text-white flex items-center justify-between"
                        >
                          <span>Objects</span>
                          <span className="text-[11px] opacity-75">Ctrl+A</span>
                        </button>
                        <button
                          onClick={() => {
                            onSelectAll?.('text');
                            setActiveMenu(null);
                          }}
                          className="w-full text-left px-3 py-1 hover:bg-[#0078d7] hover:text-white flex items-center justify-between"
                        >
                          <span>Text</span>
                        </button>
                        <button
                          onClick={() => {
                            onSelectAll?.('curves');
                            setActiveMenu(null);
                          }}
                          className="w-full text-left px-3 py-1 hover:bg-[#0078d7] hover:text-white flex items-center justify-between"
                        >
                          <span>Curves</span>
                        </button>
                        <button
                          onClick={() => {
                            onSelectAll?.('nodes');
                            setActiveMenu(null);
                          }}
                          className="w-full text-left px-3 py-1 hover:bg-[#0078d7] hover:text-white flex items-center justify-between"
                        >
                          <span>Nodes (Shape Tool)</span>
                        </button>
                      </ViewportSubmenu>
                    )}
                  </div>

                  <div className={`h-px my-1 mx-2 ${isDark ? 'bg-zinc-700' : 'bg-zinc-300'}`} />

                  {/* 16. Find and Replace */}
                  <button
                    onMouseEnter={() => setActiveEditSubmenu(null)}
                    onClick={() => {
                      onOpenFindReplace?.();
                      setActiveMenu(null);
                    }}
                    className="w-full text-left px-2.5 py-1 hover:bg-[#c9ced4] dark:hover:bg-zinc-700 flex items-center justify-between"
                  >
                    <span className="flex items-center gap-2.5">
                      <span className="w-4 h-4 shrink-0 flex items-center justify-center">
                        {findReplaceOpen && <Check className="w-3.5 h-3.5 stroke-[2.6]" />}
                      </span>
                      <span>
                        <span className="underline">F</span>ind and Replace
                      </span>
                    </span>
                    <span className="text-zinc-500 dark:text-zinc-400 text-[11px]">Ctrl+F</span>
                  </button>

                  {/* 17. Step and Repeat */}
                  <button
                    onMouseEnter={() => setActiveEditSubmenu(null)}
                    onClick={() => {
                      onOpenStepAndRepeat?.();
                      setActiveMenu(null);
                    }}
                    className="w-full text-left px-2.5 py-1 hover:bg-[#c9ced4] dark:hover:bg-zinc-700 flex items-center justify-between"
                  >
                    <span className="flex items-center gap-2.5">
                      <span className="w-4 h-4 shrink-0" />
                      <span>
                        Step and Repea<span className="underline">t</span>
                      </span>
                    </span>
                    <span className="text-zinc-500 dark:text-zinc-400 text-[11px]">Ctrl+Shift+D</span>
                  </button>
                </ViewportDropdown>
              )}

              {/* View Dropdown Menu (Exact NuraDraw View Menu Layout matching view tab screenshot) */}
              {activeMenu === 'view' && item.key === 'view' && (
                <ViewportDropdown
                  className={`absolute left-0 top-full mt-0.5 w-64 rounded-xs shadow-2xl py-1 z-50 text-[12px] border ${
                    isDark
                      ? 'bg-[#4e5157] border-[#6a6e77] text-zinc-100'
                      : 'bg-[#f4f4f6] border-[#9a9ea4] text-zinc-900'
                  }`}
                  onMouseLeave={() => setActiveViewSubmenu(null)}
                >
                  {/* 1. Wireframe */}
                  <button
                    onMouseEnter={() => setActiveViewSubmenu(null)}
                    onClick={() => {
                      onChangeViewQualityMode?.('wireframe');
                      setActiveMenu(null);
                    }}
                    className="w-full text-left px-2.5 py-1 hover:bg-[#c9ced4] dark:hover:bg-zinc-700 flex items-center justify-between"
                  >
                    <span className="flex items-center gap-2.5">
                      <span className="w-4 h-4 shrink-0 flex items-center justify-center">
                        {viewQualityMode === 'wireframe' && <span className="w-2 h-2 rounded-full bg-current" />}
                      </span>
                      <span>
                        <span className="underline">W</span>ireframe
                      </span>
                    </span>
                  </button>

                  {/* 2. Normal */}
                  <button
                    onMouseEnter={() => setActiveViewSubmenu(null)}
                    onClick={() => {
                      onChangeViewQualityMode?.('normal');
                      setActiveMenu(null);
                    }}
                    className="w-full text-left px-2.5 py-1 hover:bg-[#c9ced4] dark:hover:bg-zinc-700 flex items-center justify-between"
                  >
                    <span className="flex items-center gap-2.5">
                      <span className="w-4 h-4 shrink-0 flex items-center justify-center">
                        {viewQualityMode === 'normal' && <span className="w-2 h-2 rounded-full bg-current" />}
                      </span>
                      <span>
                        <span className="underline">N</span>ormal
                      </span>
                    </span>
                  </button>

                  {/* 3. Enhanced */}
                  <button
                    onMouseEnter={() => setActiveViewSubmenu(null)}
                    onClick={() => {
                      onChangeViewQualityMode?.('enhanced');
                      setActiveMenu(null);
                    }}
                    className="w-full text-left px-2.5 py-1 hover:bg-[#c9ced4] dark:hover:bg-zinc-700 flex items-center justify-between"
                  >
                    <span className="flex items-center gap-2.5">
                      <span className="w-4 h-4 shrink-0 flex items-center justify-center">
                        {viewQualityMode === 'enhanced' && <span className="w-2 h-2 rounded-full bg-current" />}
                      </span>
                      <span>
                        <span className="underline">E</span>nhanced
                      </span>
                    </span>
                  </button>

                  {/* 4. Pixels */}
                  <button
                    onMouseEnter={() => setActiveViewSubmenu(null)}
                    onClick={() => {
                      onChangeViewQualityMode?.('pixels');
                      setActiveMenu(null);
                    }}
                    className="w-full text-left px-2.5 py-1 hover:bg-[#c9ced4] dark:hover:bg-zinc-700 flex items-center justify-between"
                  >
                    <span className="flex items-center gap-2.5">
                      <span className="w-4 h-4 shrink-0 flex items-center justify-center">
                        {viewQualityMode === 'pixels' && <span className="w-2 h-2 rounded-full bg-current" />}
                      </span>
                      <span>
                        Pi<span className="underline">x</span>els
                      </span>
                    </span>
                  </button>

                  <div className={`h-px my-1 mx-2 ${isDark ? 'bg-zinc-700' : 'bg-zinc-300'}`} />

                  {/* 5. Full-screen Preview */}
                  <button
                    onMouseEnter={() => setActiveViewSubmenu(null)}
                    onClick={() => {
                      onFullScreenPreview?.();
                      setActiveMenu(null);
                    }}
                    className="w-full text-left px-2.5 py-1 hover:bg-[#c9ced4] dark:hover:bg-zinc-700 flex items-center justify-between"
                  >
                    <span className="flex items-center gap-2.5">
                      <IconFullScreenF9 className="w-4 h-4 shrink-0" />
                      <span>
                        <span className="underline">F</span>ull-screen Preview
                      </span>
                    </span>
                    <span className="text-zinc-500 dark:text-zinc-400 text-[11px]">F9</span>
                  </button>

                  {/* 6. Preview Selected Only */}
                  <button
                    disabled={!selectedObject}
                    onMouseEnter={() => setActiveViewSubmenu(null)}
                    onClick={() => {
                      onPreviewSelectedOnly?.();
                      setActiveMenu(null);
                    }}
                    className="w-full text-left px-2.5 py-1 hover:bg-[#c9ced4] dark:hover:bg-zinc-700 flex items-center justify-between disabled:opacity-40 disabled:pointer-events-none"
                  >
                    <span className="flex items-center gap-2.5">
                      <IconPreviewSelected className="w-4 h-4 shrink-0" />
                      <span>
                        Preview Selected <span className="underline">O</span>nly
                      </span>
                    </span>
                  </button>

                  {/* 7. Multipage View */}
                  <button
                    onMouseEnter={() => setActiveViewSubmenu(null)}
                    onClick={() => {
                      onToggleMultipageView?.();
                      setActiveMenu(null);
                    }}
                    className="w-full text-left px-2.5 py-1 hover:bg-[#c9ced4] dark:hover:bg-zinc-700 flex items-center justify-between"
                  >
                    <span className="flex items-center gap-2.5">
                      <span className="w-4 h-4 shrink-0 flex items-center justify-center">
                        {multipageView && <Check className="w-3.5 h-3.5 stroke-[2.6]" />}
                      </span>
                      <span>
                        <span className="underline">M</span>ultipage View
                      </span>
                    </span>
                  </button>

                  <div className={`h-px my-1 mx-2 ${isDark ? 'bg-zinc-700' : 'bg-zinc-300'}`} />

                  {/* 8. Zoom In */}
                  <button
                    onMouseEnter={() => setActiveViewSubmenu(null)}
                    onClick={() => {
                      onZoomIn();
                      setActiveMenu(null);
                    }}
                    className="w-full text-left px-2.5 py-1 hover:bg-[#c9ced4] dark:hover:bg-zinc-700 flex items-center justify-between"
                  >
                    <span className="flex items-center gap-2.5">
                      <IconZoomInMenu className="w-4 h-4 shrink-0" />
                      <span>
                        Zoom <span className="underline">I</span>n
                      </span>
                    </span>
                    <span className="text-zinc-500 dark:text-zinc-400 text-[11px]">Ctrl++</span>
                  </button>

                  {/* 9. Zoom Out */}
                  <button
                    onMouseEnter={() => setActiveViewSubmenu(null)}
                    onClick={() => {
                      onZoomOut();
                      setActiveMenu(null);
                    }}
                    className="w-full text-left px-2.5 py-1 hover:bg-[#c9ced4] dark:hover:bg-zinc-700 flex items-center justify-between"
                  >
                    <span className="flex items-center gap-2.5">
                      <IconZoomOutMenu className="w-4 h-4 shrink-0" />
                      <span>
                        Zoom <span className="underline">O</span>ut
                      </span>
                    </span>
                    <span className="text-zinc-500 dark:text-zinc-400 text-[11px]">F3 / Ctrl+-</span>
                  </button>

                  {/* 10. Zoom To Fit */}
                  <button
                    disabled={!hasCanvasObjects}
                    onMouseEnter={() => setActiveViewSubmenu(null)}
                    onClick={() => {
                      (onZoomToFitObjects || onZoomFit)();
                      setActiveMenu(null);
                    }}
                    className="w-full text-left px-2.5 py-1 hover:bg-[#c9ced4] dark:hover:bg-zinc-700 flex items-center justify-between disabled:opacity-40 disabled:pointer-events-none"
                  >
                    <span className="flex items-center gap-2.5">
                      <IconZoomToFitMenu className="w-4 h-4 shrink-0" />
                      <span>
                        Zoom To <span className="underline">F</span>it
                      </span>
                    </span>
                    <span className="text-zinc-500 dark:text-zinc-400 text-[11px]">F4</span>
                  </button>

                  <div className={`h-px my-1 mx-2 ${isDark ? 'bg-zinc-700' : 'bg-zinc-300'}`} />

                  {/* 11. Proof Colors */}
                  <button
                    onMouseEnter={() => setActiveViewSubmenu(null)}
                    onClick={() => {
                      onToggleProofColors?.();
                      setActiveMenu(null);
                    }}
                    className="w-full text-left px-2.5 py-1 hover:bg-[#c9ced4] dark:hover:bg-zinc-700 flex items-center justify-between"
                  >
                    <span className="flex items-center gap-2.5">
                      <span className="w-4 h-4 shrink-0 flex items-center justify-center">
                        {proofColors && <Check className="w-3.5 h-3.5 stroke-[2.6]" />}
                      </span>
                      <span>
                        Proof <span className="underline">C</span>olors
                      </span>
                    </span>
                  </button>

                  {/* 12. Simulate Overprints */}
                  <button
                    onMouseEnter={() => setActiveViewSubmenu(null)}
                    onClick={() => {
                      onToggleSimulateOverprints?.();
                      setActiveMenu(null);
                    }}
                    className="w-full text-left px-2.5 py-1 hover:bg-[#c9ced4] dark:hover:bg-zinc-700 flex items-center justify-between"
                  >
                    <span className="flex items-center gap-2.5">
                      <span className="w-4 h-4 shrink-0 flex items-center justify-center">
                        {simulateOverprints && <Check className="w-3.5 h-3.5 stroke-[2.6]" />}
                      </span>
                      <span>
                        Simulate O<span className="underline">v</span>erprints
                      </span>
                    </span>
                  </button>

                  {/* 13. Rasterize Complex Effects */}
                  <button
                    onMouseEnter={() => setActiveViewSubmenu(null)}
                    onClick={() => {
                      onToggleRasterizeComplexEffects?.();
                      setActiveMenu(null);
                    }}
                    className="w-full text-left px-2.5 py-1 hover:bg-[#c9ced4] dark:hover:bg-zinc-700 flex items-center justify-between"
                  >
                    <span className="flex items-center gap-2.5">
                      <span className="w-4 h-4 shrink-0 flex items-center justify-center">
                        {rasterizeComplexEffects && <Check className="w-3.5 h-3.5 stroke-[2.6]" />}
                      </span>
                      <span>
                        Rasteri<span className="underline">z</span>e Complex Effects
                      </span>
                    </span>
                  </button>

                  <div className={`h-px my-1 mx-2 ${isDark ? 'bg-zinc-700' : 'bg-zinc-300'}`} />

                  {/* 14. Page > */}
                  <div className="relative" onMouseEnter={() => setActiveViewSubmenu('page')}>
                    <button
                      onClick={() => setActiveViewSubmenu(activeViewSubmenu === 'page' ? null : 'page')}
                      className="w-full text-left px-2.5 py-1 hover:bg-[#c9ced4] dark:hover:bg-zinc-700 flex items-center justify-between"
                    >
                      <span className="flex items-center gap-2.5">
                        <span className="w-4 h-4 shrink-0" />
                        <span>
                          <span className="underline">P</span>age
                        </span>
                      </span>
                      <span className="text-[10px] text-zinc-600 dark:text-zinc-400">▶</span>
                    </button>
                    {activeViewSubmenu === 'page' && (
                      <ViewportSubmenu
                        className={`absolute left-full top-0 ml-0.5 w-48 rounded-xs shadow-xl py-1 z-50 border ${
                          isDark
                            ? 'bg-[#4e5157] border-[#6a6e77] text-zinc-100'
                            : 'bg-[#f4f4f6] border-[#9a9ea4] text-zinc-900'
                        }`}
                      >
                        <button
                          onClick={() => {
                            onUpdatePageConfig({ showPageBorder: pageConfig.showPageBorder === false });
                            setActiveMenu(null);
                          }}
                          className="w-full text-left px-2.5 py-1 hover:bg-[#0078d7] hover:text-white flex items-center gap-2"
                        >
                          <span className="w-3.5 h-3.5 flex items-center justify-center">
                            {pageConfig.showPageBorder !== false && <Check className="w-3.5 h-3.5 stroke-[2.5]" />}
                          </span>
                          <span>Page Border</span>
                        </button>
                        <button
                          onClick={() => {
                            onUpdatePageConfig({ showBleed: !pageConfig.showBleed });
                            setActiveMenu(null);
                          }}
                          className="w-full text-left px-2.5 py-1 hover:bg-[#0078d7] hover:text-white flex items-center gap-2"
                        >
                          <span className="w-3.5 h-3.5 flex items-center justify-center">
                            {pageConfig.showBleed && <Check className="w-3.5 h-3.5 stroke-[2.5]" />}
                          </span>
                          <span>Bleed</span>
                        </button>
                        <button
                          onClick={() => {
                            onTogglePrintableArea?.();
                            setActiveMenu(null);
                          }}
                          className="w-full text-left px-2.5 py-1 hover:bg-[#0078d7] hover:text-white flex items-center gap-2"
                        >
                          <span className="w-3.5 h-3.5 flex items-center justify-center">
                            {showPrintableArea && <Check className="w-3.5 h-3.5 stroke-[2.5]" />}
                          </span>
                          <span>Printable Area</span>
                        </button>
                        <button
                          onClick={() => {
                            onUpdatePageConfig({ facingPages: !pageConfig.facingPages });
                            setActiveMenu(null);
                          }}
                          className="w-full text-left px-2.5 py-1 hover:bg-[#0078d7] hover:text-white flex items-center gap-2"
                        >
                          <span className="w-3.5 h-3.5 flex items-center justify-center">
                            {pageConfig.facingPages && <Check className="w-3.5 h-3.5 stroke-[2.5]" />}
                          </span>
                          <span>Facing Pages</span>
                        </button>
                      </ViewportSubmenu>
                    )}
                  </div>

                  {/* 15. Grid > */}
                  <div className="relative" onMouseEnter={() => setActiveViewSubmenu('grid')}>
                    <button
                      onClick={() => setActiveViewSubmenu(activeViewSubmenu === 'grid' ? null : 'grid')}
                      className="w-full text-left px-2.5 py-1 hover:bg-[#c9ced4] dark:hover:bg-zinc-700 flex items-center justify-between"
                    >
                      <span className="flex items-center gap-2.5">
                        <span className="w-4 h-4 shrink-0" />
                        <span>
                          <span className="underline">G</span>rid
                        </span>
                      </span>
                      <span className="text-[10px] text-zinc-600 dark:text-zinc-400">▶</span>
                    </button>
                    {activeViewSubmenu === 'grid' && (
                      <ViewportSubmenu
                        className={`absolute left-full top-0 ml-0.5 w-48 rounded-xs shadow-xl py-1 z-50 border ${
                          isDark
                            ? 'bg-[#4e5157] border-[#6a6e77] text-zinc-100'
                            : 'bg-[#f4f4f6] border-[#9a9ea4] text-zinc-900'
                        }`}
                      >
                        <button
                          onClick={() => {
                            onToggleGrid();
                            setActiveMenu(null);
                          }}
                          className="w-full text-left px-2.5 py-1 hover:bg-[#0078d7] hover:text-white flex items-center gap-2"
                        >
                          <span className="w-3.5 h-3.5 flex items-center justify-center">
                            {showGrid && <Check className="w-3.5 h-3.5 stroke-[2.5]" />}
                          </span>
                          <span>Document Grid</span>
                        </button>
                        <button
                          onClick={() => {
                            onToggleBaselineGrid?.();
                            setActiveMenu(null);
                          }}
                          className="w-full text-left px-2.5 py-1 hover:bg-[#0078d7] hover:text-white flex items-center gap-2"
                        >
                          <span className="w-3.5 h-3.5 flex items-center justify-center">
                            {showBaselineGrid && <Check className="w-3.5 h-3.5 stroke-[2.5]" />}
                          </span>
                          <span>Baseline Grid</span>
                        </button>
                        <div className={`h-px my-1 mx-2 ${isDark ? 'bg-zinc-700' : 'bg-zinc-300'}`} />
                        <button
                          onClick={() => {
                            onOpenPageSetup?.();
                            setActiveMenu(null);
                          }}
                          className="w-full text-left px-2.5 py-1 hover:bg-[#0078d7] hover:text-white flex items-center gap-2"
                        >
                          <span className="w-3.5 h-3.5" />
                          <span>Grid Setup...</span>
                        </button>
                      </ViewportSubmenu>
                    )}
                  </div>

                  {/* 16. Rulers */}
                  <button
                    onMouseEnter={() => setActiveViewSubmenu(null)}
                    onClick={() => {
                      onToggleRulers();
                      setActiveMenu(null);
                    }}
                    className="w-full text-left px-2.5 py-1 hover:bg-[#c9ced4] dark:hover:bg-zinc-700 flex items-center justify-between"
                  >
                    <span className="flex items-center gap-2.5">
                      <span className="w-4 h-4 shrink-0 flex items-center justify-center">
                        {showRulers && <Check className="w-3.5 h-3.5 stroke-[2.6]" />}
                      </span>
                      <span>
                        <span className="underline">R</span>ulers
                      </span>
                    </span>
                    <span className="text-zinc-500 dark:text-zinc-400 text-[11px]">Alt+Shift+R</span>
                  </button>

                  {/* 17. Guidelines */}
                  <button
                    onMouseEnter={() => setActiveViewSubmenu(null)}
                    onClick={() => {
                      onToggleGuidelines?.();
                      setActiveMenu(null);
                    }}
                    className="w-full text-left px-2.5 py-1 hover:bg-[#c9ced4] dark:hover:bg-zinc-700 flex items-center justify-between"
                  >
                    <span className="flex items-center gap-2.5">
                      <span className="w-4 h-4 shrink-0 flex items-center justify-center">
                        {showGuidelines && <Check className="w-3.5 h-3.5 stroke-[2.6]" />}
                      </span>
                      <span>
                        <span className="underline">G</span>uidelines
                      </span>
                    </span>
                  </button>

                  {/* 18. Alignment Guides */}
                  <button
                    onMouseEnter={() => setActiveViewSubmenu(null)}
                    onClick={() => {
                      onToggleAlignmentGuides?.();
                      setActiveMenu(null);
                    }}
                    className="w-full text-left px-2.5 py-1 hover:bg-[#c9ced4] dark:hover:bg-zinc-700 flex items-center justify-between"
                  >
                    <span className="flex items-center gap-2.5">
                      <span className="w-4 h-4 shrink-0 flex items-center justify-center">
                        {showAlignmentGuides && <Check className="w-3.5 h-3.5 stroke-[2.6]" />}
                      </span>
                      <span>
                        <span className="underline">A</span>lignment Guides
                      </span>
                    </span>
                    <span className="text-zinc-500 dark:text-zinc-400 text-[11px]">Alt+Shift+A</span>
                  </button>

                  {/* 19. Dynamic Guides */}
                  <button
                    onMouseEnter={() => setActiveViewSubmenu(null)}
                    onClick={() => {
                      onToggleDynamicGuides?.();
                      setActiveMenu(null);
                    }}
                    className="w-full text-left px-2.5 py-1 hover:bg-[#c9ced4] dark:hover:bg-zinc-700 flex items-center justify-between"
                  >
                    <span className="flex items-center gap-2.5">
                      <span className="w-4 h-4 shrink-0 flex items-center justify-center">
                        {showDynamicGuides && <Check className="w-3.5 h-3.5 stroke-[2.6]" />}
                      </span>
                      <span>
                        <span className="underline">D</span>ynamic Guides
                      </span>
                    </span>
                    <span className="text-zinc-500 dark:text-zinc-400 text-[11px]">Alt+Shift+D</span>
                  </button>

                  <div className={`h-px my-1 mx-2 ${isDark ? 'bg-zinc-700' : 'bg-zinc-300'}`} />

                  {/* 20. Snap To > */}
                  <div className="relative" onMouseEnter={() => setActiveViewSubmenu('snap_to')}>
                    <button
                      onClick={() => setActiveViewSubmenu(activeViewSubmenu === 'snap_to' ? null : 'snap_to')}
                      className="w-full text-left px-2.5 py-1 hover:bg-[#c9ced4] dark:hover:bg-zinc-700 flex items-center justify-between"
                    >
                      <span className="flex items-center gap-2.5">
                        <span className="w-4 h-4 shrink-0" />
                        <span>
                          Snap <span className="underline">T</span>o
                        </span>
                      </span>
                      <span className="text-[10px] text-zinc-600 dark:text-zinc-400">▶</span>
                    </button>
                    {activeViewSubmenu === 'snap_to' && (
                      <ViewportSubmenu
                        className={`absolute left-full top-0 ml-0.5 w-48 rounded-xs shadow-xl py-1 z-50 border ${
                          isDark
                            ? 'bg-[#4e5157] border-[#6a6e77] text-zinc-100'
                            : 'bg-[#f4f4f6] border-[#9a9ea4] text-zinc-900'
                        }`}
                      >
                        <button
                          onClick={() => {
                            onUpdateSnapConfig({ snapToGrid: !snapConfig.snapToGrid });
                            setActiveMenu(null);
                          }}
                          className="w-full text-left px-2.5 py-1 hover:bg-[#0078d7] hover:text-white flex items-center gap-2"
                        >
                          <span className="w-3.5 h-3.5 flex items-center justify-center">
                            {snapConfig.snapToGrid && <Check className="w-3.5 h-3.5 stroke-[2.5]" />}
                          </span>
                          <span>Document Grid</span>
                        </button>
                        <button
                          onClick={() => {
                            onUpdateSnapConfig({ snapToBaselineGrid: !snapConfig.snapToBaselineGrid });
                            setActiveMenu(null);
                          }}
                          className="w-full text-left px-2.5 py-1 hover:bg-[#0078d7] hover:text-white flex items-center gap-2"
                        >
                          <span className="w-3.5 h-3.5 flex items-center justify-center">
                            {snapConfig.snapToBaselineGrid && <Check className="w-3.5 h-3.5 stroke-[2.5]" />}
                          </span>
                          <span>Baseline Grid</span>
                        </button>
                        <button
                          onClick={() => {
                            onUpdateSnapConfig({ snapToGuidelines: !(snapConfig.snapToGuidelines ?? true) });
                            setActiveMenu(null);
                          }}
                          className="w-full text-left px-2.5 py-1 hover:bg-[#0078d7] hover:text-white flex items-center gap-2"
                        >
                          <span className="w-3.5 h-3.5 flex items-center justify-center">
                            {(snapConfig.snapToGuidelines ?? true) && <Check className="w-3.5 h-3.5 stroke-[2.5]" />}
                          </span>
                          <span>Guidelines</span>
                        </button>
                        <button
                          onClick={() => {
                            onUpdateSnapConfig({ snapToObjects: !snapConfig.snapToObjects });
                            setActiveMenu(null);
                          }}
                          className="w-full text-left px-2.5 py-1 hover:bg-[#0078d7] hover:text-white flex items-center gap-2"
                        >
                          <span className="w-3.5 h-3.5 flex items-center justify-center">
                            {snapConfig.snapToObjects && <Check className="w-3.5 h-3.5 stroke-[2.5]" />}
                          </span>
                          <span>Objects</span>
                        </button>
                        <button
                          onClick={() => {
                            onUpdateSnapConfig({ snapToPage: !snapConfig.snapToPage });
                            setActiveMenu(null);
                          }}
                          className="w-full text-left px-2.5 py-1 hover:bg-[#0078d7] hover:text-white flex items-center gap-2"
                        >
                          <span className="w-3.5 h-3.5 flex items-center justify-center">
                            {snapConfig.snapToPage && <Check className="w-3.5 h-3.5 stroke-[2.5]" />}
                          </span>
                          <span>Page</span>
                        </button>
                        <div className={`h-px my-1 ${isDark ? 'bg-zinc-600' : 'bg-zinc-300'}`} />
                        <button
                          onClick={() => {
                            onUpdateSnapConfig({ orthoMode: !snapConfig.orthoMode });
                            setActiveMenu(null);
                          }}
                          className="w-full text-left px-2.5 py-1 hover:bg-[#0078d7] hover:text-white flex items-center justify-between gap-2"
                        >
                          <span className="flex items-center gap-2">
                            <span className="w-3.5 h-3.5 flex items-center justify-center">
                              {snapConfig.orthoMode && <Check className="w-3.5 h-3.5 stroke-[2.5]" />}
                            </span>
                            <span>Ortho Mode (90°)</span>
                          </span>
                          <span className="text-[10px] opacity-70">Shift+F8</span>
                        </button>
                      </ViewportSubmenu>
                    )}
                  </div>

                  {/* 21. Snap Off */}
                  <button
                    onMouseEnter={() => setActiveViewSubmenu(null)}
                    onClick={() => {
                      onUpdateSnapConfig({ enabled: !snapConfig.enabled });
                      setActiveMenu(null);
                    }}
                    className="w-full text-left px-2.5 py-1 hover:bg-[#c9ced4] dark:hover:bg-zinc-700 flex items-center justify-between"
                  >
                    <span className="flex items-center gap-2.5">
                      <span className="w-4 h-4 shrink-0 flex items-center justify-center">
                        {!snapConfig.enabled && <Check className="w-3.5 h-3.5 stroke-[2.6]" />}
                      </span>
                      <span>
                        Snap <span className="underline">O</span>ff
                      </span>
                    </span>
                    <span className="text-zinc-500 dark:text-zinc-400 text-[11px]">Alt+Q</span>
                  </button>

                  <div className={`h-px my-1 mx-2 ${isDark ? 'bg-zinc-700' : 'bg-zinc-300'}`} />

                  {/* 22. Document Navigator */}
                  <button
                    onMouseEnter={() => setActiveViewSubmenu(null)}
                    onClick={() => {
                      onToggleDocNavigator?.();
                      setActiveMenu(null);
                    }}
                    className="w-full text-left px-2.5 py-1 hover:bg-[#c9ced4] dark:hover:bg-zinc-700 flex items-center justify-between"
                  >
                    <span className="flex items-center gap-2.5">
                      <span className="w-4 h-4 shrink-0 flex items-center justify-center">
                        {showDocNavigator && <Check className="w-3.5 h-3.5 stroke-[2.6]" />}
                      </span>
                      <span>
                        <span className="underline">D</span>ocument Navigator
                      </span>
                    </span>
                  </button>

                  {/* 23. Scrollbars */}
                  <button
                    onMouseEnter={() => setActiveViewSubmenu(null)}
                    onClick={() => {
                      onToggleScrollbars?.();
                      setActiveMenu(null);
                    }}
                    className="w-full text-left px-2.5 py-1 hover:bg-[#c9ced4] dark:hover:bg-zinc-700 flex items-center justify-between"
                  >
                    <span className="flex items-center gap-2.5">
                      <span className="w-4 h-4 shrink-0 flex items-center justify-center">
                        {showScrollbars && <Check className="w-3.5 h-3.5 stroke-[2.6]" />}
                      </span>
                      <span>
                        <span className="underline">S</span>crollbars
                      </span>
                    </span>
                  </button>
                </ViewportDropdown>
              )}



              {/* Object Dropdown Menu (Includes PowerClip) */}
              {activeMenu === 'object' && item.key === 'object' && (
                <ViewportDropdown
                  className={`absolute left-0 top-full mt-0.5 w-64 rounded-xs shadow-2xl py-1 z-50 text-xs ${
                    isDark ? 'bg-[#4e5157] border border-[#6a6e77] text-zinc-100' : 'bg-[#f5f5f7] border border-[#a1a5ab] text-zinc-800'
                  }`}
                  onClick={() => setActiveMenu(null)}
                >
                  {/* Insert Section (QR Code) */}
                  <div className="px-3 py-0.5 font-semibold text-[10px] uppercase text-zinc-400">Insert</div>
                  <button
                    onClick={() => onOpenQrCode?.()}
                    className="w-full text-left px-3 py-1.5 hover:bg-[#0078d7] hover:text-white flex justify-between items-center"
                    title="Insert Vector QR Code..."
                  >
                    <div className="flex items-center gap-2">
                      <QrCode className="w-4 h-4 text-[#0078d7]" />
                      <span className="font-medium">QR Code...</span>
                    </div>
                    <span className="font-mono text-[10px] opacity-70">Vector</span>
                  </button>

                  <div className={`h-px my-1 ${isDark ? 'bg-zinc-700' : 'bg-zinc-300'}`} />

                  {/* PowerClip Header & Options */}
                  <div className="px-3 py-1 font-semibold text-[10px] uppercase text-blue-600 dark:text-blue-400 flex items-center justify-between border-b border-zinc-200 dark:border-zinc-700 mb-1">
                    <span className="flex items-center gap-1.5">
                      <IconPowerClip className="w-3.5 h-3.5" />
                      PowerClip
                    </span>
                    <span className="text-[9px] bg-blue-100 dark:bg-blue-900/50 text-blue-700 dark:text-blue-300 px-1 py-0.2 rounded font-semibold">NuraDraw</span>
                  </div>

                  <button
                    onClick={onPowerClipPlace}
                    disabled={!selectedObject}
                    className="w-full text-left px-3 py-1.5 hover:bg-[#0078d7] hover:text-white flex justify-between items-center disabled:opacity-40"
                    title="Place selected object inside another frame/container"
                  >
                    <div className="flex items-center gap-2">
                      <IconPowerClip className="w-4 h-4 text-[#0078d7]" />
                      <span className="font-medium">Place Inside Frame...</span>
                    </div>
                    <span className="font-mono text-[10px] opacity-70">Click Frame</span>
                  </button>

                  <button
                    onClick={onPowerClipExtract}
                    disabled={!selectedObject || (!((selectedObject as any).isPowerClip) && !((selectedObject as any).customType === 'powerclip'))}
                    className="w-full text-left px-3 py-1.5 hover:bg-[#0078d7] hover:text-white flex justify-between items-center disabled:opacity-40"
                    title="Extract contents out of the PowerClip frame"
                  >
                    <div className="flex items-center gap-2">
                      <span className="w-4 text-center text-xs">📤</span>
                      <span>Extract Contents</span>
                    </div>
                  </button>

                  {!isPowerClipEditing ? (
                    <button
                      onClick={onPowerClipEdit}
                      disabled={!selectedObject || (!((selectedObject as any).isPowerClip) && !((selectedObject as any).customType === 'powerclip'))}
                      className="w-full text-left px-3 py-1.5 hover:bg-[#0078d7] hover:text-white flex justify-between items-center disabled:opacity-40"
                      title="Edit objects inside this PowerClip frame"
                    >
                      <div className="flex items-center gap-2">
                        <span className="w-4 text-center text-xs">✏️</span>
                        <span>Edit PowerClip</span>
                      </div>
                    </button>
                  ) : (
                    <button
                      onClick={onPowerClipFinish}
                      className="w-full text-left px-3 py-1.5 bg-emerald-50 dark:bg-emerald-900/30 hover:bg-emerald-600 hover:text-white text-emerald-700 dark:text-emerald-300 flex justify-between items-center font-semibold"
                      title="Finish editing and re-apply clipping mask"
                    >
                      <div className="flex items-center gap-2">
                        <span className="w-4 text-center text-xs">✔️</span>
                        <span>Finish Editing PowerClip</span>
                      </div>
                    </button>
                  )}

                  <div className={`h-px my-1 ${isDark ? 'bg-zinc-700' : 'bg-zinc-300'}`} />

                  {/* Symmetry Header & Options */}
                  <div className="px-3 py-1 font-semibold text-[10px] uppercase text-sky-600 dark:text-sky-400 flex items-center justify-between border-b border-zinc-200 dark:border-zinc-700 mb-1">
                    <span className="flex items-center gap-1.5">
                      <IconSymmetryCreate className="w-3.5 h-3.5" />
                      Symmetry
                    </span>
                    <span className="text-[9px] bg-sky-100 dark:bg-sky-900/50 text-sky-700 dark:text-sky-300 px-1 py-0.2 rounded font-semibold">Live Mirror</span>
                  </div>

                  {!symmetryEditingConfig ? (
                    <button
                      onClick={() => {
                        onCreateSymmetry?.();
                        setActiveMenu(null);
                      }}
                      disabled={!selectedObject || !!(selectedObject as any)?.isSymmetryGroup}
                      className="w-full text-left px-3 py-1.5 hover:bg-[#0078d7] hover:text-white flex justify-between items-center disabled:opacity-40"
                    >
                      <div className="flex items-center gap-2">
                        <IconSymmetryCreate className="w-4 h-4 shrink-0" />
                        <span className="font-medium">Create New Symmetry</span>
                      </div>
                      <span className="font-mono text-[10px] opacity-70">Alt+S</span>
                    </button>
                  ) : (
                    <button
                      onClick={() => {
                        onFinishSymmetry?.();
                        setActiveMenu(null);
                      }}
                      className="w-full text-left px-3 py-1.5 bg-sky-50 dark:bg-sky-900/30 hover:bg-[#0078d7] hover:text-white text-sky-700 dark:text-sky-300 flex justify-between items-center font-semibold"
                    >
                      <div className="flex items-center gap-2">
                        <IconSymmetryFinish className="w-4 h-4 shrink-0" />
                        <span>Finish Editing Symmetry</span>
                      </div>
                    </button>
                  )}

                  <button
                    onClick={() => {
                      onEditSymmetry?.();
                      setActiveMenu(null);
                    }}
                    disabled={!!symmetryEditingConfig || !selectedObject || !(selectedObject as any)?.isSymmetryGroup}
                    className="w-full text-left px-3 py-1.5 hover:bg-[#0078d7] hover:text-white flex justify-between items-center disabled:opacity-40"
                  >
                    <div className="flex items-center gap-2">
                      <IconSymmetryEdit className="w-4 h-4 shrink-0" />
                      <span>Edit Symmetry</span>
                    </div>
                  </button>

                  <button
                    onClick={() => {
                      onBreakSymmetryLink?.();
                      setActiveMenu(null);
                    }}
                    disabled={!symmetryEditingConfig && (!selectedObject || !(selectedObject as any)?.isSymmetryGroup)}
                    className="w-full text-left px-3 py-1.5 hover:bg-[#0078d7] hover:text-white flex justify-between items-center disabled:opacity-40"
                  >
                    <div className="flex items-center gap-2">
                      <IconSymmetryBreak className="w-4 h-4 shrink-0" />
                      <span>Break Symmetry Link</span>
                    </div>
                  </button>

                  <button
                    onClick={() => {
                      onRemoveSymmetry?.();
                      setActiveMenu(null);
                    }}
                    disabled={!symmetryEditingConfig && (!selectedObject || !(selectedObject as any)?.isSymmetryGroup)}
                    className="w-full text-left px-3 py-1.5 hover:bg-[#0078d7] hover:text-white flex justify-between items-center disabled:opacity-40"
                  >
                    <div className="flex items-center gap-2">
                      <IconSymmetryRemove className="w-4 h-4 shrink-0" />
                      <span>Remove Symmetry</span>
                    </div>
                  </button>

                  <div className={`h-px my-1 ${isDark ? 'bg-zinc-700' : 'bg-zinc-300'}`} />

                  {/* Order */}
                  <div className="px-3 py-0.5 font-semibold text-[10px] uppercase text-zinc-400">Order</div>
                  <button onClick={onBringForward} disabled={!selectedObject} className="w-full text-left px-3 py-1 hover:bg-[#0078d7] hover:text-white flex justify-between items-center disabled:opacity-40">
                    <span>Forward One</span>
                    <span className="font-mono text-[10px] opacity-70">Ctrl+PgUp</span>
                  </button>
                  <button onClick={onSendBackward} disabled={!selectedObject} className="w-full text-left px-3 py-1 hover:bg-[#0078d7] hover:text-white flex justify-between items-center disabled:opacity-40">
                    <span>Back One</span>
                    <span className="font-mono text-[10px] opacity-70">Ctrl+PgDn</span>
                  </button>

                  <div className={`h-px my-1 ${isDark ? 'bg-zinc-700' : 'bg-zinc-300'}`} />

                  {/* Group */}
                  <div className="px-3 py-0.5 font-semibold text-[10px] uppercase text-zinc-400">Group</div>
                  <button
                    onClick={() => {
                      onGroup();
                      setActiveMenu(null);
                    }}
                    disabled={!selectedObject || selectedObject.type !== 'activeselection'}
                    className="w-full text-left px-3 py-1 hover:bg-[#0078d7] hover:text-white flex justify-between items-center disabled:opacity-40"
                  >
                    <span>Group Objects</span>
                    <span className="font-mono text-[10px] opacity-70">Ctrl+G</span>
                  </button>
                  <button
                    onClick={() => {
                      onUngroup();
                      setActiveMenu(null);
                    }}
                    disabled={!selectedObject || selectedObject.type !== 'group'}
                    className="w-full text-left px-3 py-1 hover:bg-[#0078d7] hover:text-white flex justify-between items-center disabled:opacity-40"
                  >
                    <span>Ungroup Objects</span>
                    <span className="font-mono text-[10px] opacity-70">Ctrl+U</span>
                  </button>
                  <button
                    onClick={() => {
                      onUngroupAll?.();
                      setActiveMenu(null);
                    }}
                    disabled={!selectedObject || selectedObject.type !== 'group'}
                    className="w-full text-left px-3 py-1 hover:bg-[#0078d7] hover:text-white flex justify-between items-center disabled:opacity-40"
                  >
                    <span>Ungroup All Objects</span>
                  </button>
                  <button
                    onClick={() => {
                      onEnterGroupEdit?.();
                      setActiveMenu(null);
                    }}
                    disabled={
                      !selectedObject ||
                      selectedObject.type !== 'group' ||
                      !!(selectedObject as any).isPowerClip ||
                      (selectedObject as any).customType === 'powerclip' ||
                      !!(selectedObject as any).isTextOnPath
                    }
                    className="w-full text-left px-3 py-1 hover:bg-[#0078d7] hover:text-white flex justify-between items-center disabled:opacity-40"
                  >
                    <span>Edit Group Contents</span>
                    <span className="font-mono text-[10px] opacity-70">Dbl-Click</span>
                  </button>
                  {groupEditDepth > 0 && (
                    <button
                      onClick={() => {
                        onExitGroupEdit?.();
                        setActiveMenu(null);
                      }}
                      className="w-full text-left px-3 py-1 bg-sky-500/15 hover:bg-[#0078d7] hover:text-white text-sky-600 dark:text-sky-300 font-semibold flex justify-between items-center"
                    >
                      <span>Finish Editing Group</span>
                      <span className="font-mono text-[10px] opacity-70">Esc</span>
                    </button>
                  )}
                  <button
                    onClick={onConvertToCurves}
                    disabled={!selectedObject || selectedObject.type === 'activeselection'}
                    className="w-full text-left px-3 py-1 hover:bg-[#0078d7] hover:text-white flex justify-between items-center disabled:opacity-40"
                  >
                    <span>Convert to Curves</span>
                    <span className="font-mono text-[10px] opacity-70">Ctrl+Q</span>
                  </button>
                  <button
                    onClick={() => {
                      onShapeOperation?.('combine');
                      setActiveMenu(null);
                    }}
                    disabled={!canShape}
                    title="Combine (Ctrl+L) — Merges curves into one object or punches holes/cutouts"
                    className="w-full text-left px-3 py-1 hover:bg-[#0078d7] hover:text-white flex justify-between items-center disabled:opacity-40"
                  >
                    <span>Combine</span>
                    <span className="font-mono text-[10px] opacity-70">Ctrl+L</span>
                  </button>

                  <div className={`h-px my-1 ${isDark ? 'bg-zinc-700' : 'bg-zinc-300'}`} />

                  {/* Shaping */}
                  <div className="px-3 py-0.5 font-semibold text-[10px] uppercase text-zinc-400">Shaping</div>
                  <div className="grid grid-cols-4 gap-1 px-2.5 py-1">
                    {(
                      [
                        { op: 'weld' as ShapeOperation, label: 'Weld', Icon: IconShapeWeld },
                        { op: 'trim' as ShapeOperation, label: 'Trim', Icon: IconShapeTrim },
                        { op: 'intersect' as ShapeOperation, label: 'Intersect', Icon: IconShapeIntersect },
                        { op: 'simplify' as ShapeOperation, label: 'Simplify', Icon: IconShapeSimplify },
                        { op: 'front_minus_back' as ShapeOperation, label: 'Front Minus Back', Icon: IconShapeFrontMinusBack },
                        { op: 'back_minus_front' as ShapeOperation, label: 'Back Minus Front', Icon: IconShapeBackMinusFront },
                        { op: 'create_boundary' as ShapeOperation, label: 'Create Boundary', Icon: IconShapeBoundary },
                      ] as const
                    ).map(({ op, label, Icon }) => (
                      <button
                        key={op}
                        onClick={() => {
                          onShapeOperation?.(op);
                          setActiveMenu(null);
                        }}
                        disabled={!canShape}
                        title={label}
                        className="p-1.5 rounded-xs hover:bg-[#0078d7] hover:text-white flex items-center justify-center disabled:opacity-35 cursor-pointer"
                      >
                        <Icon className="w-4 h-4" />
                      </button>
                    ))}
                  </div>

                  <div className={`h-px my-1 ${isDark ? 'bg-zinc-700' : 'bg-zinc-300'}`} />

                  {/* Align and Distribute */}
                  <div className="px-3 py-0.5 font-semibold text-[10px] uppercase text-zinc-400">Align and Distribute</div>
                  <button onClick={() => { onAlign?.('left'); setActiveMenu(null); }} disabled={!selectedObject} className="w-full text-left px-3 py-1 hover:bg-[#0078d7] hover:text-white flex justify-between items-center disabled:opacity-40">
                    <span>Align Left</span>
                    <span className="font-mono text-[10px] opacity-70">L</span>
                  </button>
                  <button onClick={() => { onAlign?.('center'); setActiveMenu(null); }} disabled={!selectedObject} className="w-full text-left px-3 py-1 hover:bg-[#0078d7] hover:text-white flex justify-between items-center disabled:opacity-40">
                    <span>Align Centers Horizontally</span>
                    <span className="font-mono text-[10px] opacity-70">C</span>
                  </button>
                  <button onClick={() => { onAlign?.('right'); setActiveMenu(null); }} disabled={!selectedObject} className="w-full text-left px-3 py-1 hover:bg-[#0078d7] hover:text-white flex justify-between items-center disabled:opacity-40">
                    <span>Align Right</span>
                    <span className="font-mono text-[10px] opacity-70">R</span>
                  </button>
                  <button onClick={() => { onAlign?.('top'); setActiveMenu(null); }} disabled={!selectedObject} className="w-full text-left px-3 py-1 hover:bg-[#0078d7] hover:text-white flex justify-between items-center disabled:opacity-40">
                    <span>Align Top</span>
                    <span className="font-mono text-[10px] opacity-70">T</span>
                  </button>
                  <button onClick={() => { onAlign?.('middle'); setActiveMenu(null); }} disabled={!selectedObject} className="w-full text-left px-3 py-1 hover:bg-[#0078d7] hover:text-white flex justify-between items-center disabled:opacity-40">
                    <span>Align Centers Vertically</span>
                    <span className="font-mono text-[10px] opacity-70">E</span>
                  </button>
                  <button onClick={() => { onAlign?.('bottom'); setActiveMenu(null); }} disabled={!selectedObject} className="w-full text-left px-3 py-1 hover:bg-[#0078d7] hover:text-white flex justify-between items-center disabled:opacity-40">
                    <span>Align Bottom</span>
                    <span className="font-mono text-[10px] opacity-70">B</span>
                  </button>
                  <button onClick={() => { onAlign?.('center-page'); setActiveMenu(null); }} disabled={!selectedObject} className="w-full text-left px-3 py-1 hover:bg-[#0078d7] hover:text-white flex justify-between items-center disabled:opacity-40">
                    <span>Center to Page</span>
                  </button>
                  <button onClick={() => { onToggleDocker('align'); setActiveMenu(null); }} className="w-full text-left px-3 py-1 hover:bg-[#0078d7] hover:text-white flex justify-between items-center">
                    <span>Align and Distribute Docker...</span>
                    <span className="font-mono text-[10px] opacity-70">Ctrl+Shift+A</span>
                  </button>

                  <div className={`h-px my-1 ${isDark ? 'bg-zinc-700' : 'bg-zinc-300'}`} />

                  {/* Transformations */}
                  <div className="px-3 py-0.5 font-semibold text-[10px] uppercase text-zinc-400">Transformations</div>
                  <button onClick={() => onToggleDocker('transform')} className="w-full text-left px-3 py-1 hover:bg-[#0078d7] hover:text-white flex justify-between items-center">
                    <span>Transform Docker...</span>
                    <span className="font-mono text-[10px] opacity-70">Alt+F7</span>
                  </button>
                  <button onClick={() => onRotate(90)} disabled={!selectedObject} className="w-full text-left px-3 py-1 hover:bg-[#0078d7] hover:text-white flex justify-between items-center disabled:opacity-40">
                    <span>Rotate 90° Clockwise</span>
                  </button>
                  <button onClick={onFlipH} disabled={!selectedObject} className="w-full text-left px-3 py-1 hover:bg-[#0078d7] hover:text-white flex justify-between items-center disabled:opacity-40">
                    <span>Mirror Horizontally</span>
                  </button>
                  <button onClick={onFlipV} disabled={!selectedObject} className="w-full text-left px-3 py-1 hover:bg-[#0078d7] hover:text-white flex justify-between items-center disabled:opacity-40">
                    <span>Mirror Vertically</span>
                  </button>
                </ViewportDropdown>
              )}

              {/* Text Dropdown Menu (Matches text_tab_ea200fa1.jpg) */}
              {activeMenu === 'text' && item.key === 'text' && (() => {
                const isTextObjSelected = !!(
                  selectedObject &&
                  (selectedObject.type === 'i-text' ||
                    selectedObject.type === 'text' ||
                    selectedObject.type === 'textbox' ||
                    Boolean((selectedObject as any).isTextOnPath))
                );
                const isParagraphSelected = !!(selectedObject && selectedObject.type === 'textbox');
                return (
                  <ViewportDropdown
                    className={`absolute left-0 top-full mt-0.5 w-72 rounded-xs shadow-2xl py-1 z-50 text-[12px] border select-none ${
                      isDark
                        ? 'bg-[#4e5157] border-[#6a6e77] text-zinc-100'
                        : 'bg-[#f4f4f6] border-[#9a9ea4] text-zinc-900'
                    }`}
                  >
                    {/* 1. Tabs... */}
                    <button
                      disabled={!isTextObjSelected}
                      onMouseEnter={() => setActiveTextSubmenu(null)}
                      onClick={() => {
                        onTextAction?.('tabs');
                        setActiveMenu(null);
                      }}
                      className="w-full text-left px-2.5 py-1 hover:bg-[#c9ced4] dark:hover:bg-zinc-700 flex items-center justify-between disabled:opacity-40 disabled:pointer-events-none"
                    >
                      <span className="flex items-center gap-2.5">
                        <IconTextTabs className="w-4 h-4 shrink-0" />
                        <span>
                          T<span className="underline">a</span>bs...
                        </span>
                      </span>
                    </button>

                    {/* 2. Columns... */}
                    <button
                      disabled={!isTextObjSelected}
                      onMouseEnter={() => setActiveTextSubmenu(null)}
                      onClick={() => {
                        onTextAction?.('columns');
                        setActiveMenu(null);
                      }}
                      className="w-full text-left px-2.5 py-1 hover:bg-[#c9ced4] dark:hover:bg-zinc-700 flex items-center justify-between disabled:opacity-40 disabled:pointer-events-none"
                    >
                      <span className="flex items-center gap-2.5">
                        <IconTextColumns className="w-4 h-4 shrink-0" />
                        <span>
                          C<span className="underline">o</span>lumns...
                        </span>
                      </span>
                    </button>

                    {/* 3. Bullets and Numbering... */}
                    <button
                      disabled={!isTextObjSelected}
                      onMouseEnter={() => setActiveTextSubmenu(null)}
                      onClick={() => {
                        onTextAction?.('bullets');
                        setActiveMenu(null);
                      }}
                      className="w-full text-left px-2.5 py-1 hover:bg-[#c9ced4] dark:hover:bg-zinc-700 flex items-center justify-between disabled:opacity-40 disabled:pointer-events-none"
                    >
                      <span className="flex items-center gap-2.5">
                        <IconBulletsNumbering className="w-4 h-4 shrink-0" />
                        <span>
                          B<span className="underline">u</span>llets and Numbering...
                        </span>
                      </span>
                    </button>

                    {/* 4. Drop Cap... */}
                    <button
                      disabled={!isTextObjSelected}
                      onMouseEnter={() => setActiveTextSubmenu(null)}
                      onClick={() => {
                        onTextAction?.('drop_cap');
                        setActiveMenu(null);
                      }}
                      className="w-full text-left px-2.5 py-1 hover:bg-[#c9ced4] dark:hover:bg-zinc-700 flex items-center justify-between disabled:opacity-40 disabled:pointer-events-none"
                    >
                      <span className="flex items-center gap-2.5">
                        <IconDropCap className="w-4 h-4 shrink-0" />
                        <span>
                          D<span className="underline">r</span>op Cap...
                        </span>
                      </span>
                    </button>

                    {/* 5. Text Statistics... */}
                    <button
                      onMouseEnter={() => setActiveTextSubmenu(null)}
                      onClick={() => {
                        onTextAction?.('statistics');
                        setActiveMenu(null);
                      }}
                      className="w-full text-left px-2.5 py-1 hover:bg-[#c9ced4] dark:hover:bg-zinc-700 flex items-center justify-between"
                    >
                      <span className="flex items-center gap-2.5">
                        <IconTextStatistics className="w-4 h-4 shrink-0" />
                        <span>
                          Text Statisti<span className="underline">c</span>s...
                        </span>
                      </span>
                    </button>

                    <div className={`h-px my-1 ml-7 mr-1 ${isDark ? 'bg-zinc-700' : 'bg-[#d4d6da]'}`} />

                    {/* 6. Edit Text... Ctrl+Shift+T */}
                    <button
                      onMouseEnter={() => setActiveTextSubmenu(null)}
                      onClick={() => {
                        onTextAction?.('edit_text');
                        setActiveMenu(null);
                      }}
                      className="w-full text-left px-2.5 py-1 hover:bg-[#c9ced4] dark:hover:bg-zinc-700 flex items-center justify-between"
                    >
                      <span className="flex items-center gap-2.5">
                        <IconEditText className="w-4 h-4 shrink-0" />
                        <span>
                          Edit Te<span className="underline">x</span>t...
                        </span>
                      </span>
                      <span className="text-zinc-500 dark:text-zinc-400 text-[11px]">Ctrl+Shift+T</span>
                    </button>

                    {/* 7. Insert Formatting Code ▶ */}
                    <div
                      className="relative"
                      onMouseEnter={() => setActiveTextSubmenu('formatting_code')}
                    >
                      <button
                        onClick={() =>
                          setActiveTextSubmenu(
                            activeTextSubmenu === 'formatting_code' ? null : 'formatting_code'
                          )
                        }
                        className={`w-full text-left px-2.5 py-1 flex items-center justify-between ${
                          activeTextSubmenu === 'formatting_code'
                            ? isDark
                              ? 'bg-zinc-700 text-white'
                              : 'bg-[#c9ced4] text-zinc-900'
                            : isDark
                            ? 'hover:bg-zinc-700'
                            : 'hover:bg-[#c9ced4]'
                        }`}
                      >
                        <span className="flex items-center gap-2.5">
                          <span className="w-4 h-4 shrink-0" />
                          <span>
                            Insert Fo<span className="underline">r</span>matting Code
                          </span>
                        </span>
                        <span className="text-[10px] text-zinc-600 dark:text-zinc-400">▶</span>
                      </button>

                      {activeTextSubmenu === 'formatting_code' && (
                        <ViewportSubmenu
                          className={`absolute left-full top-0 ml-0.5 w-52 rounded-xs shadow-xl py-1 z-50 border ${
                            isDark
                              ? 'bg-[#4e5157] border-[#6a6e77] text-zinc-100'
                              : 'bg-[#f4f4f6] border-[#9a9ea4] text-zinc-900'
                          }`}
                        >
                          {[
                            { label: 'Em Dash (—)', code: '—' },
                            { label: 'En Dash (–)', code: '–' },
                            { label: 'Non-breaking Space', code: '\u00A0' },
                            { label: 'Optional Hyphen (-)', code: '-' },
                            { label: 'Line Break (↵)', code: '\n' },
                            { label: 'Copyright (©)', code: '©' },
                            { label: 'Registered (®)', code: '®' },
                            { label: 'Trademark (™)', code: '™' },
                          ].map((fmt) => (
                            <button
                              key={fmt.label}
                              onClick={() => {
                                onTextAction?.('insert_code', fmt.code);
                                setActiveMenu(null);
                                setActiveTextSubmenu(null);
                              }}
                              className="w-full text-left px-3 py-1 hover:bg-[#0078d7] hover:text-white flex items-center justify-between"
                            >
                              <span>{fmt.label}</span>
                            </button>
                          ))}
                        </ViewportSubmenu>
                      )}
                    </div>

                    <div className={`h-px my-1 ml-7 mr-1 ${isDark ? 'bg-zinc-700' : 'bg-[#d4d6da]'}`} />

                    {/* 8. Convert To Paragraph Text Ctrl+F8 */}
                    <button
                      disabled={!isTextObjSelected}
                      onMouseEnter={() => setActiveTextSubmenu(null)}
                      onClick={() => {
                        onTextAction?.('convert_paragraph');
                        setActiveMenu(null);
                      }}
                      className="w-full text-left px-2.5 py-1 hover:bg-[#c9ced4] dark:hover:bg-zinc-700 flex items-center justify-between disabled:opacity-40 disabled:pointer-events-none"
                    >
                      <span className="flex items-center gap-2.5">
                        <IconConvertParagraphText className="w-4 h-4 shrink-0" />
                        <span>
                          {isParagraphSelected ? (
                            <>
                              Con<span className="underline">v</span>ert To Artistic Text
                            </>
                          ) : (
                            <>
                              Con<span className="underline">v</span>ert To Paragraph Text
                            </>
                          )}
                        </span>
                      </span>
                      <span className="text-zinc-500 dark:text-zinc-400 text-[11px]">Ctrl+F8</span>
                    </button>

                    {/* 9. Show Non-Printing Characters */}
                    <button
                      onMouseEnter={() => setActiveTextSubmenu(null)}
                      onClick={() => {
                        onTextAction?.('toggle_non_printing');
                        setActiveMenu(null);
                      }}
                      className="w-full text-left px-2.5 py-1 hover:bg-[#c9ced4] dark:hover:bg-zinc-700 flex items-center justify-between"
                    >
                      <span className="flex items-center gap-2.5">
                        <span className="w-4 h-4 shrink-0 flex items-center justify-center">
                          {showNonPrintingChars && <Check className="w-3.5 h-3.5 stroke-[2.5]" />}
                        </span>
                        <span>
                          Show <span className="underline">N</span>on-Printing Characters
                        </span>
                      </span>
                    </button>

                    <div className={`h-px my-1 ml-7 mr-1 ${isDark ? 'bg-zinc-700' : 'bg-[#d4d6da]'}`} />

                    {/* 10. Paragraph Text Frame ▶ */}
                    <div
                      className="relative"
                      onMouseEnter={() => setActiveTextSubmenu('paragraph_frame')}
                    >
                      <button
                        onClick={() =>
                          setActiveTextSubmenu(
                            activeTextSubmenu === 'paragraph_frame' ? null : 'paragraph_frame'
                          )
                        }
                        className={`w-full text-left px-2.5 py-1 flex items-center justify-between ${
                          activeTextSubmenu === 'paragraph_frame'
                            ? isDark
                              ? 'bg-zinc-700 text-white'
                              : 'bg-[#c9ced4] text-zinc-900'
                            : isDark
                            ? 'hover:bg-zinc-700'
                            : 'hover:bg-[#c9ced4]'
                        }`}
                      >
                        <span className="flex items-center gap-2.5">
                          <span className="w-4 h-4 shrink-0" />
                          <span>
                            Paragraph Te<span className="underline">x</span>t Frame
                          </span>
                        </span>
                        <span className="text-[10px] text-zinc-600 dark:text-zinc-400">▶</span>
                      </button>

                      {activeTextSubmenu === 'paragraph_frame' && (
                        <ViewportSubmenu
                          className={`absolute left-full top-0 ml-0.5 w-48 rounded-xs shadow-xl py-1 z-50 border ${
                            isDark
                              ? 'bg-[#4e5157] border-[#6a6e77] text-zinc-100'
                              : 'bg-[#f4f4f6] border-[#9a9ea4] text-zinc-900'
                          }`}
                        >
                          <button
                            onClick={() => {
                              onTextAction?.('fit_text_to_frame');
                              setActiveMenu(null);
                              setActiveTextSubmenu(null);
                            }}
                            className="w-full text-left px-3 py-1 hover:bg-[#0078d7] hover:text-white"
                          >
                            Fit Text to Frame
                          </button>
                          <button
                            onClick={() => {
                              onTextAction?.('toggle_text_frames');
                              setActiveMenu(null);
                              setActiveTextSubmenu(null);
                            }}
                            className="w-full text-left px-3 py-1 hover:bg-[#0078d7] hover:text-white flex items-center justify-between"
                          >
                            <span>Show Text Frames</span>
                            {showTextFrames && <Check className="w-3.5 h-3.5 stroke-[2.5]" />}
                          </button>
                          <button
                            onClick={() => {
                              onTextAction?.('convert_paragraph');
                              setActiveMenu(null);
                              setActiveTextSubmenu(null);
                            }}
                            className="w-full text-left px-3 py-1 hover:bg-[#0078d7] hover:text-white"
                          >
                            Create / Convert Frame
                          </button>
                        </ViewportSubmenu>
                      )}
                    </div>

                    <div className={`h-px my-1 ml-7 mr-1 ${isDark ? 'bg-zinc-700' : 'bg-[#d4d6da]'}`} />

                    {/* 11a. Curve to Text... */}
                    <button
                      disabled={!isTextObjSelected && !selectedObject}
                      onMouseEnter={() => setActiveTextSubmenu(null)}
                      onClick={() => {
                        onTextAction?.('curve_to_text');
                        setActiveMenu(null);
                      }}
                      className="w-full text-left px-2.5 py-1 hover:bg-[#c9ced4] dark:hover:bg-zinc-700 flex items-center justify-between disabled:opacity-40 disabled:pointer-events-none"
                    >
                      <span className="flex items-center gap-2.5">
                        <IconFitTextToPath className="w-4 h-4 shrink-0" />
                        <span>
                          <span className="underline">C</span>urve to Text...
                        </span>
                      </span>
                    </button>

                    {/* 11b. Fit Text to Path */}
                    <button
                      disabled={!isTextObjSelected && !selectedObject}
                      onMouseEnter={() => setActiveTextSubmenu(null)}
                      onClick={() => {
                        onTextAction?.('fit_to_path');
                        setActiveMenu(null);
                      }}
                      className="w-full text-left px-2.5 py-1 hover:bg-[#c9ced4] dark:hover:bg-zinc-700 flex items-center justify-between disabled:opacity-40 disabled:pointer-events-none"
                    >
                      <span className="flex items-center gap-2.5">
                        <IconFitTextToPath className="w-4 h-4 shrink-0" />
                        <span>
                          Fit <span className="underline">T</span>ext to Path
                        </span>
                      </span>
                    </button>

                    {/* 12. Straighten Text */}
                    <button
                      disabled={!isTextObjSelected}
                      onMouseEnter={() => setActiveTextSubmenu(null)}
                      onClick={() => {
                        onTextAction?.('straighten');
                        setActiveMenu(null);
                      }}
                      className="w-full text-left px-2.5 py-1 hover:bg-[#c9ced4] dark:hover:bg-zinc-700 flex items-center justify-between disabled:opacity-40 disabled:pointer-events-none"
                    >
                      <span className="flex items-center gap-2.5">
                        <IconStraightenText className="w-4 h-4 shrink-0" />
                        <span>
                          <span className="underline">S</span>traighten Text
                        </span>
                      </span>
                    </button>

                    {/* 12b. Convert Text to Curves (Ctrl+Q) */}
                    <button
                      disabled={!isTextObjSelected}
                      onMouseEnter={() => setActiveTextSubmenu(null)}
                      onClick={() => {
                        onTextAction?.('convert_to_curves');
                        setActiveMenu(null);
                      }}
                      className="w-full text-left px-2.5 py-1 hover:bg-[#c9ced4] dark:hover:bg-zinc-700 flex items-center justify-between disabled:opacity-40 disabled:pointer-events-none"
                    >
                      <span className="flex items-center gap-2.5">
                        <IconPenNib className="w-4 h-4 shrink-0" />
                        <span>
                          Convert to C<span className="underline">u</span>rves
                        </span>
                      </span>
                      <span className="text-zinc-500 dark:text-zinc-400 text-[11px]">Ctrl+Q</span>
                    </button>

                    {/* 12c. Make Text Editable (restore IText from curve / static text / curved text) */}
                    <button
                      disabled={
                        !(
                          selectedObject &&
                          (isTextObjSelected || Boolean((selectedObject as any).originalTextData))
                        )
                      }
                      onMouseEnter={() => setActiveTextSubmenu(null)}
                      onClick={() => {
                        onTextAction?.('make_text_editable');
                        setActiveMenu(null);
                      }}
                      className="w-full text-left px-2.5 py-1 hover:bg-[#c9ced4] dark:hover:bg-zinc-700 flex items-center justify-between disabled:opacity-40 disabled:pointer-events-none"
                    >
                      <span className="flex items-center gap-2.5">
                        <Type className="w-4 h-4 shrink-0 text-[#0078d7]" />
                        <span>Make Text Editable</span>
                      </span>
                    </button>

                    {/* 13. Align to Baseline Alt+F12 */}
                    <button
                      disabled={!isTextObjSelected}
                      onMouseEnter={() => setActiveTextSubmenu(null)}
                      onClick={() => {
                        onTextAction?.('align_baseline');
                        setActiveMenu(null);
                      }}
                      className="w-full text-left px-2.5 py-1 hover:bg-[#c9ced4] dark:hover:bg-zinc-700 flex items-center justify-between disabled:opacity-40 disabled:pointer-events-none"
                    >
                      <span className="flex items-center gap-2.5">
                        <IconAlignToBaseline className="w-4 h-4 shrink-0" />
                        <span>
                          <span className="underline">A</span>lign to Baseline
                        </span>
                      </span>
                      <span className="text-zinc-500 dark:text-zinc-400 text-[11px]">Alt+F12</span>
                    </button>

                    {/* 14. Align to Baseline Grid */}
                    <button
                      disabled={!isTextObjSelected}
                      onMouseEnter={() => setActiveTextSubmenu(null)}
                      onClick={() => {
                        onTextAction?.('align_baseline_grid');
                        setActiveMenu(null);
                      }}
                      className="w-full text-left px-2.5 py-1 hover:bg-[#c9ced4] dark:hover:bg-zinc-700 flex items-center justify-between disabled:opacity-40 disabled:pointer-events-none"
                    >
                      <span className="flex items-center gap-2.5">
                        <span className="w-4 h-4 shrink-0" />
                        <span>
                          Align to Baseline <span className="underline">G</span>rid
                        </span>
                      </span>
                    </button>

                    <div className={`h-px my-1 ml-7 mr-1 ${isDark ? 'bg-zinc-700' : 'bg-[#d4d6da]'}`} />

                    {/* 15. Use Hyphenation */}
                    <button
                      disabled={!isTextObjSelected}
                      onMouseEnter={() => setActiveTextSubmenu(null)}
                      onClick={() => {
                        onTextAction?.('toggle_hyphenation');
                        setActiveMenu(null);
                      }}
                      className="w-full text-left px-2.5 py-1 hover:bg-[#c9ced4] dark:hover:bg-zinc-700 flex items-center justify-between disabled:opacity-40 disabled:pointer-events-none"
                    >
                      <span className="flex items-center gap-2.5">
                        <span className="w-4 h-4 shrink-0 flex items-center justify-center">
                          {useHyphenation && <Check className="w-3.5 h-3.5 stroke-[2.5]" />}
                        </span>
                        <span>Use Hyphenation</span>
                      </span>
                    </button>

                    {/* 16. Writing Tools ▶ */}
                    <div
                      className="relative"
                      onMouseEnter={() => setActiveTextSubmenu('writing_tools')}
                    >
                      <button
                        onClick={() =>
                          setActiveTextSubmenu(
                            activeTextSubmenu === 'writing_tools' ? null : 'writing_tools'
                          )
                        }
                        className={`w-full text-left px-2.5 py-1 flex items-center justify-between ${
                          activeTextSubmenu === 'writing_tools'
                            ? isDark
                              ? 'bg-zinc-700 text-white'
                              : 'bg-[#c9ced4] text-zinc-900'
                            : isDark
                            ? 'hover:bg-zinc-700'
                            : 'hover:bg-[#c9ced4]'
                        }`}
                      >
                        <span className="flex items-center gap-2.5">
                          <span className="w-4 h-4 shrink-0" />
                          <span>
                            <span className="underline">W</span>riting Tools
                          </span>
                        </span>
                        <span className="text-[10px] text-zinc-600 dark:text-zinc-400">▶</span>
                      </button>

                      {activeTextSubmenu === 'writing_tools' && (
                        <ViewportSubmenu
                          className={`absolute left-full top-0 ml-0.5 w-48 rounded-xs shadow-xl py-1 z-50 border ${
                            isDark
                              ? 'bg-[#4e5157] border-[#6a6e77] text-zinc-100'
                              : 'bg-[#f4f4f6] border-[#9a9ea4] text-zinc-900'
                          }`}
                        >
                          <button
                            onClick={() => {
                              onTextAction?.('spell_check');
                              setActiveMenu(null);
                              setActiveTextSubmenu(null);
                            }}
                            className="w-full text-left px-3 py-1 hover:bg-[#0078d7] hover:text-white"
                          >
                            Spell Check...
                          </button>
                          <button
                            onClick={() => {
                              onTextAction?.('quick_correct');
                              setActiveMenu(null);
                              setActiveTextSubmenu(null);
                            }}
                            className="w-full text-left px-3 py-1 hover:bg-[#0078d7] hover:text-white"
                          >
                            QuickCorrect (Auto-Format)
                          </button>
                          <button
                            onClick={() => {
                              onTextAction?.('statistics');
                              setActiveMenu(null);
                              setActiveTextSubmenu(null);
                            }}
                            className="w-full text-left px-3 py-1 hover:bg-[#0078d7] hover:text-white"
                          >
                            Word &amp; Font Report...
                          </button>
                        </ViewportSubmenu>
                      )}
                    </div>

                    <div className={`h-px my-1 ml-7 mr-1 ${isDark ? 'bg-zinc-700' : 'bg-[#d4d6da]'}`} />

                    {/* 17. Metallic Text ▶ (Silver, Gold, Copper, Cobalt, Bismuth + Adjustments) */}
                    <div
                      className="relative"
                      onMouseEnter={() => setActiveTextSubmenu('metallic_text')}
                    >
                      <button
                        onClick={() => {
                          onTextAction?.('metallic_adjust');
                          setActiveMenu(null);
                          setActiveTextSubmenu(null);
                        }}
                        className={`w-full text-left px-2.5 py-1 flex items-center justify-between ${
                          activeTextSubmenu === 'metallic_text'
                            ? isDark
                              ? 'bg-zinc-700 text-white'
                              : 'bg-[#c9ced4] text-zinc-900'
                            : isDark
                            ? 'hover:bg-zinc-700'
                            : 'hover:bg-[#c9ced4]'
                        }`}
                      >
                        <span className="flex items-center gap-2.5">
                          <Sparkles className="w-4 h-4 shrink-0 text-amber-500" />
                          <span>Metallic Text &amp; Effect</span>
                        </span>
                        <span className="text-[10px] text-zinc-600 dark:text-zinc-400">▶</span>
                      </button>

                      {activeTextSubmenu === 'metallic_text' && (
                        <ViewportSubmenu
                          className={`absolute left-full top-0 ml-0.5 w-64 max-h-[75vh] overflow-y-auto rounded-xs shadow-xl py-1 z-50 border ${
                            isDark
                              ? 'bg-[#4e5157] border-[#6a6e77] text-zinc-100'
                              : 'bg-[#f4f4f6] border-[#9a9ea4] text-zinc-900'
                          }`}
                        >
                          <div className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider opacity-60">
                            Text &amp; Object Effects
                          </div>
                          {TEXT_EFFECT_PRESET_ORDER.map((pid) => {
                            const preset = METALLIC_PRESETS[pid];
                            const swatch = getMetallicPreviewCss(getPresetDefaultConfig(pid));
                            return (
                              <button
                                key={pid}
                                onClick={() => {
                                  onTextAction?.('metallic_preset', pid);
                                  setActiveMenu(null);
                                  setActiveTextSubmenu(null);
                                }}
                                className="w-full text-left px-2.5 py-1.5 hover:bg-[#0078d7] hover:text-white flex items-center justify-between gap-2"
                              >
                                <span className="flex items-center gap-2 min-w-0">
                                  <span
                                    className="w-4 h-4 rounded-xs shrink-0 shadow-inner"
                                    style={{
                                      background: swatch,
                                      border:
                                        pid === 'outline'
                                          ? '2px solid #09090b'
                                          : '1px solid rgba(0,0,0,0.3)',
                                      boxShadow:
                                        pid === 'neon'
                                          ? '0 0 6px rgba(168, 85, 247, 0.9)'
                                          : undefined,
                                    }}
                                  />
                                  <span className="font-medium truncate">{preset.label}</span>
                                </span>
                                <span className="text-[10px] opacity-65 truncate">
                                  {preset.categoryTag}
                                </span>
                              </button>
                            );
                          })}

                          <div className={`h-px my-1 ${isDark ? 'bg-zinc-600' : 'bg-[#d4d6da]'}`} />
                          <div className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider opacity-60">
                            Metal Finishes
                          </div>
                          {METALLIC_PRESET_ORDER.map((pid) => {
                            const preset = METALLIC_PRESETS[pid];
                            const swatch = getMetallicPreviewCss(getPresetDefaultConfig(pid));
                            return (
                              <button
                                key={pid}
                                onClick={() => {
                                  onTextAction?.('metallic_preset', pid);
                                  setActiveMenu(null);
                                  setActiveTextSubmenu(null);
                                }}
                                className="w-full text-left px-2.5 py-1.5 hover:bg-[#0078d7] hover:text-white flex items-center justify-between gap-2"
                              >
                                <span className="flex items-center gap-2 min-w-0">
                                  <span
                                    className="w-4 h-4 rounded-xs border border-black/30 shrink-0 shadow-inner"
                                    style={{ background: swatch }}
                                  />
                                  <span className="font-medium truncate">{preset.label}</span>
                                </span>
                                <span className="text-[10px] opacity-65 truncate">
                                  {preset.categoryTag}
                                </span>
                              </button>
                            );
                          })}
                          <div className={`h-px my-1 ${isDark ? 'bg-zinc-600' : 'bg-[#d4d6da]'}`} />
                          <button
                            onClick={() => {
                              onTextAction?.('metallic_adjust');
                              setActiveMenu(null);
                              setActiveTextSubmenu(null);
                            }}
                            className="w-full text-left px-2.5 py-1.5 hover:bg-[#0078d7] hover:text-white flex items-center gap-2 font-medium"
                          >
                            <Sliders className="w-3.5 h-3.5 shrink-0" />
                            <span>Adjustments (Gloss, Size...)</span>
                          </button>
                          <button
                            onClick={() => {
                              onTextAction?.('metallic_remove');
                              setActiveMenu(null);
                              setActiveTextSubmenu(null);
                            }}
                            className="w-full text-left px-2.5 py-1 hover:bg-red-600 hover:text-white flex items-center gap-2 opacity-85"
                          >
                            <X className="w-3.5 h-3.5 shrink-0" />
                            <span>Remove Effect</span>
                          </button>
                        </ViewportSubmenu>
                      )}
                    </div>

                    <div className={`h-px my-1 ml-7 mr-1 ${isDark ? 'bg-zinc-700' : 'bg-[#d4d6da]'}`} />

                    {/* 18. Change Case... */}
                    <button
                      disabled={!isTextObjSelected}
                      onMouseEnter={() => setActiveTextSubmenu(null)}
                      onClick={() => {
                        onTextAction?.('change_case');
                        setActiveMenu(null);
                      }}
                      className="w-full text-left px-2.5 py-1 hover:bg-[#c9ced4] dark:hover:bg-zinc-700 flex items-center justify-between disabled:opacity-40 disabled:pointer-events-none"
                    >
                      <span className="flex items-center gap-2.5">
                        <IconChangeCase className="w-4 h-4 shrink-0" />
                        <span>Change Case...</span>
                      </span>
                    </button>

                    {/* 18. Make Text Web-compatible */}
                    <button
                      disabled={!isTextObjSelected}
                      onMouseEnter={() => setActiveTextSubmenu(null)}
                      onClick={() => {
                        onTextAction?.('web_compatible');
                        setActiveMenu(null);
                      }}
                      className="w-full text-left px-2.5 py-1 hover:bg-[#c9ced4] dark:hover:bg-zinc-700 flex items-center justify-between disabled:opacity-40 disabled:pointer-events-none"
                    >
                      <span className="flex items-center gap-2.5">
                        <span className="w-4 h-4 shrink-0" />
                        <span>
                          <span className="underline">M</span>ake Text Web-compatible
                        </span>
                      </span>
                    </button>

                    <div className={`h-px my-1 ml-7 mr-1 ${isDark ? 'bg-zinc-700' : 'bg-[#d4d6da]'}`} />

                    {/* 19. Encode... */}
                    <button
                      disabled={!isTextObjSelected}
                      onMouseEnter={() => setActiveTextSubmenu(null)}
                      onClick={() => {
                        onTextAction?.('encode');
                        setActiveMenu(null);
                      }}
                      className="w-full text-left px-2.5 py-1 hover:bg-[#c9ced4] dark:hover:bg-zinc-700 flex items-center justify-between disabled:opacity-40 disabled:pointer-events-none"
                    >
                      <span className="flex items-center gap-2.5">
                        <IconEncodeText className="w-4 h-4 shrink-0" />
                        <span>
                          <span className="underline">E</span>ncode...
                        </span>
                      </span>
                    </button>

                    <div className={`h-px my-1 ml-7 mr-1 ${isDark ? 'bg-zinc-700' : 'bg-[#d4d6da]'}`} />

                    {/* 20. Text Ctrl+T */}
                    <button
                      onMouseEnter={() => setActiveTextSubmenu(null)}
                      onClick={() => {
                        onToggleDocker('text');
                        setActiveMenu(null);
                      }}
                      className="w-full text-left px-2.5 py-1 hover:bg-[#c9ced4] dark:hover:bg-zinc-700 flex items-center justify-between"
                    >
                      <span className="flex items-center gap-2.5">
                        <span className="w-4 h-4 shrink-0 flex items-center justify-center">
                          {activeDockers.includes('text') && <Check className="w-3.5 h-3.5 stroke-[2.5]" />}
                        </span>
                        <span>Text</span>
                      </span>
                      <span className="text-zinc-500 dark:text-zinc-400 text-[11px]">Ctrl+T</span>
                    </button>

                    {/* 21. Glyphs Ctrl+F11 */}
                    <button
                      onMouseEnter={() => setActiveTextSubmenu(null)}
                      onClick={() => {
                        onToggleDocker('glyphs');
                        setActiveMenu(null);
                      }}
                      className="w-full text-left px-2.5 py-1 hover:bg-[#c9ced4] dark:hover:bg-zinc-700 flex items-center justify-between"
                    >
                      <span className="flex items-center gap-2.5">
                        <span className="w-4 h-4 shrink-0 flex items-center justify-center">
                          {activeDockers.includes('glyphs') && <Check className="w-3.5 h-3.5 stroke-[2.5]" />}
                        </span>
                        <span>Glyphs</span>
                      </span>
                      <span className="text-zinc-500 dark:text-zinc-400 text-[11px]">Ctrl+F11</span>
                    </button>
                  </ViewportDropdown>
                );
              })()}

              {/* Bitmap Dropdown Menu (Exact NuraDraw Bitmaps Menu matching image_16077128.png) */}
              {activeMenu === 'bitmap' && item.key === 'bitmap' && (() => {
                const isBitmapSelected = selectedObject?.type === 'image';
                const hasLinkedSource = Boolean((selectedObject as any)?.linkedSrc);
                const modeItems: Array<{ id: string; label: React.ReactNode }> = [
                  { id: 'bw', label: <><span className="underline">B</span>lack and White (1-bit)...</> },
                  { id: 'grayscale', label: <><span className="underline">G</span>rayscale (8-bit)</> },
                  { id: 'duotone', label: <><span className="underline">D</span>uotone (8-bit)...</> },
                  { id: 'paletted', label: <><span className="underline">P</span>aletted (8-bit)...</> },
                  { id: 'rgb', label: <><span className="underline">R</span>GB Color (24-bit)</> },
                  { id: 'lab', label: <><span className="underline">L</span>ab Color (24-bit)</> },
                  { id: 'cmyk', label: <><span className="underline">C</span>MYK Color (32-bit)</> },
                ];
                const centerlineItems: Array<{ id: string; label: React.ReactNode; preset: string }> = [
                  { id: 'tech', label: <><span className="underline">T</span>echnical Illustration...</>, preset: 'Technical Illustration' },
                  { id: 'line', label: <><span className="underline">L</span>ine Drawing...</>, preset: 'Line Drawing' },
                ];
                const outlineItems: Array<{ id: string; label: React.ReactNode; preset: string }> = [
                  { id: 'line_art', label: <><span className="underline">L</span>ine Art...</>, preset: 'Line Art' },
                  { id: 'logo', label: <>L<span className="underline">o</span>go...</>, preset: 'Logo' },
                  { id: 'detailed_logo', label: <><span className="underline">D</span>etailed Logo...</>, preset: 'Detailed Logo' },
                  { id: 'clipart', label: <><span className="underline">C</span>lipart...</>, preset: 'Clipart' },
                  { id: 'low_quality', label: <>Lo<span className="underline">w</span> Quality Image...</>, preset: 'Low Quality Image' },
                  { id: 'high_quality', label: <><span className="underline">H</span>igh Quality Image...</>, preset: 'High Quality Image' },
                ];

                return (
                  <div
                    className="relative left-0 top-0 mt-0.5"
                    onMouseLeave={() => setActiveBitmapSubmenu(null)}
                  >
                    <ViewportDropdown
                      className={`absolute left-0 top-0 w-56 rounded-xs shadow-2xl py-1 z-50 text-[12px] border select-none ${
                        isDark
                          ? 'bg-[#4e5157] border-[#6a6e77] text-zinc-100'
                          : 'bg-[#f4f4f6] border-[#9a9ea4] text-zinc-900'
                      }`}
                    >
                      {/* Left NuraDraw Icon Gutter Strip */}
                      <div
                        className={`pointer-events-none absolute left-0 top-0 bottom-0 w-7 border-r ${
                          isDark ? 'bg-[#46494f] border-[#646870]' : 'bg-[#eeeeef] border-[#d8dadf]'
                        }`}
                      />

                      {/* 1. Convert to Bitmap... */}
                      <button
                        disabled={!selectedObject}
                        onMouseEnter={() => setActiveBitmapSubmenu(null)}
                        onClick={() => {
                          onConvertToBitmap?.();
                          setActiveMenu(null);
                          setActiveBitmapSubmenu(null);
                        }}
                        className="relative z-10 w-full text-left pl-1 pr-2.5 py-1 hover:bg-[#c9ced4] dark:hover:bg-zinc-700 flex items-center gap-2.5 disabled:opacity-45 disabled:pointer-events-none"
                      >
                        <span className="w-5 flex items-center justify-center shrink-0">
                          <IconConvertToBitmap className="w-4 h-4 shrink-0" />
                        </span>
                        <span>
                          <span className="underline">C</span>onvert to Bitmap...
                        </span>
                      </button>

                      <div className={`relative z-10 h-px my-1 ml-7 mr-1 ${isDark ? 'bg-zinc-700' : 'bg-[#d4d6da]'}`} />

                      {/* 2. Straighten Image... */}
                      <button
                        disabled={!selectedObject}
                        onMouseEnter={() => setActiveBitmapSubmenu(null)}
                        onClick={() => {
                          onStraightenImage?.();
                          setActiveMenu(null);
                          setActiveBitmapSubmenu(null);
                        }}
                        className="relative z-10 w-full text-left pl-1 pr-2.5 py-1 hover:bg-[#c9ced4] dark:hover:bg-zinc-700 flex items-center gap-2.5 disabled:opacity-45 disabled:pointer-events-none"
                      >
                        <span className="w-5 flex items-center justify-center shrink-0">
                          <IconStraightenImage className="w-4 h-4 shrink-0" />
                        </span>
                        <span>
                          Strai<span className="underline">g</span>hten Image...
                        </span>
                      </button>

                      {/* 3. Image Adjustment Lab... */}
                      <button
                        disabled={!selectedObject}
                        onMouseEnter={() => setActiveBitmapSubmenu(null)}
                        onClick={() => {
                          onImageAdjustmentLab?.();
                          setActiveMenu(null);
                          setActiveBitmapSubmenu(null);
                        }}
                        className="relative z-10 w-full text-left pl-1 pr-2.5 py-1 hover:bg-[#c9ced4] dark:hover:bg-zinc-700 flex items-center gap-2.5 disabled:opacity-45 disabled:pointer-events-none"
                      >
                        <span className="w-5 flex items-center justify-center shrink-0">
                          <IconImageAdjustmentLab className="w-4 h-4 shrink-0" />
                        </span>
                        <span>Image Adjustment Lab...</span>
                      </button>

                      {/* 4. Remove JPEG Artifacts */}
                      <button
                        disabled={!selectedObject}
                        onMouseEnter={() => setActiveBitmapSubmenu(null)}
                        onClick={() => {
                          onBitmapAction?.('remove_jpeg_artifacts');
                          setActiveMenu(null);
                          setActiveBitmapSubmenu(null);
                        }}
                        className="relative z-10 w-full text-left pl-1 pr-2.5 py-1 hover:bg-[#c9ced4] dark:hover:bg-zinc-700 flex items-center gap-2.5 disabled:opacity-45 disabled:pointer-events-none"
                      >
                        <span className="w-5 flex items-center justify-center shrink-0">
                          <svg viewBox="0 0 16 16" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="1.1">
                            <rect x="2" y="2.5" width="5.5" height="5.5" />
                            <path d="M3 4.5h3.5M4.75 3v3" />
                            <rect x="8.5" y="8" width="5.5" height="5.5" fill="currentColor" fillOpacity="0.15" />
                            <path d="M9.5 11.5l1.3-1.4 1.2 1 1-1.1" />
                            <path d="M3.5 9.5c0 2.1 1.4 3.2 3.3 3.2" />
                            <path d="M5.6 11.5l1.3 1.2-1.3 1.2" />
                          </svg>
                        </span>
                        <span>Remove JPEG Artifacts</span>
                      </button>

                      <div className={`relative z-10 h-px my-1 ml-7 mr-1 ${isDark ? 'bg-zinc-700' : 'bg-[#d4d6da]'}`} />

                      {/* 5. Edit Bitmap... */}
                      <button
                        disabled={!isBitmapSelected}
                        onMouseEnter={() => setActiveBitmapSubmenu(null)}
                        onClick={() => {
                          onBitmapAction?.('edit_bitmap');
                          setActiveMenu(null);
                          setActiveBitmapSubmenu(null);
                        }}
                        className="relative z-10 w-full text-left pl-1 pr-2.5 py-1 hover:bg-[#c9ced4] dark:hover:bg-zinc-700 flex items-center gap-2.5 disabled:opacity-45 disabled:pointer-events-none"
                      >
                        <span className="w-5 flex items-center justify-center shrink-0">
                          <svg viewBox="0 0 16 16" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="1.2">
                            <path d="M9 3.5H3v9.5h9.5V7" />
                            <path d="M8.5 8.5l5-5 1.4 1.4-5 5-2 .5.6-1.9z" />
                          </svg>
                        </span>
                        <span>
                          <span className="underline">E</span>dit Bitmap...
                        </span>
                      </button>

                      {/* 6. Crop Bitmap */}
                      <button
                        disabled={!isBitmapSelected}
                        onMouseEnter={() => setActiveBitmapSubmenu(null)}
                        onClick={() => {
                          onBitmapAction?.('crop_bitmap');
                          setActiveMenu(null);
                          setActiveBitmapSubmenu(null);
                        }}
                        className="relative z-10 w-full text-left pl-1 pr-2.5 py-1 hover:bg-[#c9ced4] dark:hover:bg-zinc-700 flex items-center gap-2.5 disabled:opacity-45 disabled:pointer-events-none"
                      >
                        <span className="w-5 flex items-center justify-center shrink-0">
                          <svg viewBox="0 0 16 16" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="1.2">
                            <rect x="2.5" y="2.5" width="11" height="11" />
                            <path d="M5 6.5h4.5V11M6.5 5v4.5H11" />
                          </svg>
                        </span>
                        <span>Crop Bitmap</span>
                      </button>

                      {/* 7. Resample... */}
                      <button
                        disabled={!selectedObject}
                        onMouseEnter={() => setActiveBitmapSubmenu(null)}
                        onClick={() => {
                          onBitmapAction?.('resample');
                          setActiveMenu(null);
                          setActiveBitmapSubmenu(null);
                        }}
                        className="relative z-10 w-full text-left pl-1 pr-2.5 py-1 hover:bg-[#c9ced4] dark:hover:bg-zinc-700 flex items-center gap-2.5 disabled:opacity-45 disabled:pointer-events-none"
                      >
                        <span className="w-5 flex items-center justify-center shrink-0">
                          <svg viewBox="0 0 16 16" className="w-4 h-4">
                            <rect x="3" y="3" width="10" height="10" fill="#ffffff" stroke="#1f2937" strokeWidth="1" />
                            <path
                              d="M3.5 3.5h2v2h-2zM7.5 3.5h2v2h-2zM11.5 3.5h1v2h-1zM5.5 5.5h2v2h-2zM9.5 5.5h2v2h-2zM3.5 7.5h2v2h-2zM7.5 7.5h2v2h-2zM11.5 7.5h1v2h-1zM5.5 9.5h2v2h-2zM9.5 9.5h2v2h-2zM3.5 11.5h2v1h-2zM7.5 11.5h2v1h-2zM11.5 11.5h1v1h-1z"
                              fill="#0284c7"
                            />
                            <rect x="2" y="2" width="2" height="2" fill="#111827" />
                            <rect x="12" y="2" width="2" height="2" fill="#111827" />
                            <rect x="2" y="12" width="2" height="2" fill="#111827" />
                            <rect x="12" y="12" width="2" height="2" fill="#111827" />
                          </svg>
                        </span>
                        <span>
                          <span className="underline">R</span>esample...
                        </span>
                      </button>

                      {/* 8. Mode ▶ */}
                      <div
                        className="relative z-10"
                        onMouseEnter={() => setActiveBitmapSubmenu('mode')}
                      >
                        <button
                          disabled={!selectedObject}
                          onClick={() => setActiveBitmapSubmenu('mode')}
                          className={`w-full text-left pl-1 pr-2.5 py-1 flex items-center justify-between disabled:opacity-45 disabled:pointer-events-none ${
                            activeBitmapSubmenu === 'mode'
                              ? isDark
                                ? 'bg-zinc-700'
                                : 'bg-[#d4d7dc]'
                              : 'hover:bg-[#c9ced4] dark:hover:bg-zinc-700'
                          }`}
                        >
                          <span className="flex items-center gap-2.5">
                            <span className="w-5 shrink-0" />
                            <span>
                              Mo<span className="underline">d</span>e
                            </span>
                          </span>
                          <span className="text-[9px] text-zinc-600 dark:text-zinc-400">▶</span>
                        </button>
                        {activeBitmapSubmenu === 'mode' && selectedObject && (
                          <ViewportSubmenu
                            className={`absolute left-full top-0 ml-0.5 w-52 rounded-xs shadow-xl py-1 z-50 border text-[12px] ${
                              isDark
                                ? 'bg-[#4e5157] border-[#6a6e77] text-zinc-100'
                                : 'bg-[#f4f4f6] border-[#9a9ea4] text-zinc-900'
                            }`}
                          >
                            {modeItems.map((m) => (
                              <button
                                key={m.id}
                                onClick={() => {
                                  onBitmapAction?.('mode', { modeId: m.id });
                                  setActiveMenu(null);
                                  setActiveBitmapSubmenu(null);
                                }}
                                className="w-full text-left px-3 py-1 hover:bg-[#0078d7] hover:text-white flex items-center"
                              >
                                {m.label}
                              </button>
                            ))}
                          </ViewportSubmenu>
                        )}
                      </div>

                      {/* 9. Inflate Bitmap ▶ */}
                      <div
                        className="relative z-10"
                        onMouseEnter={() => setActiveBitmapSubmenu('inflate')}
                      >
                        <button
                          disabled={!selectedObject}
                          onClick={() => setActiveBitmapSubmenu('inflate')}
                          className={`w-full text-left pl-1 pr-2.5 py-1 flex items-center justify-between disabled:opacity-45 disabled:pointer-events-none ${
                            activeBitmapSubmenu === 'inflate'
                              ? isDark
                                ? 'bg-zinc-700'
                                : 'bg-[#d4d7dc]'
                              : 'hover:bg-[#c9ced4] dark:hover:bg-zinc-700'
                          }`}
                        >
                          <span className="flex items-center gap-2.5">
                            <span className="w-5 shrink-0" />
                            <span>
                              In<span className="underline">f</span>late Bitmap
                            </span>
                          </span>
                          <span className="text-[9px] text-zinc-600 dark:text-zinc-400">▶</span>
                        </button>
                        {activeBitmapSubmenu === 'inflate' && selectedObject && (
                          <ViewportSubmenu
                            className={`absolute left-full top-0 ml-0.5 w-48 rounded-xs shadow-xl py-1 z-50 border text-[12px] ${
                              isDark
                                ? 'bg-[#4e5157] border-[#6a6e77] text-zinc-100'
                                : 'bg-[#f4f4f6] border-[#9a9ea4] text-zinc-900'
                            }`}
                          >
                            <button
                              onClick={() => {
                                onBitmapAction?.('inflate_auto');
                                setActiveMenu(null);
                                setActiveBitmapSubmenu(null);
                              }}
                              className="w-full text-left px-3 py-1 hover:bg-[#0078d7] hover:text-white flex items-center"
                            >
                              <span>
                                <span className="underline">A</span>uto Inflate Bitmap
                              </span>
                            </button>
                            <button
                              onClick={() => {
                                onBitmapAction?.('inflate_manual');
                                setActiveMenu(null);
                                setActiveBitmapSubmenu(null);
                              }}
                              className="w-full text-left px-3 py-1 hover:bg-[#0078d7] hover:text-white flex items-center"
                            >
                              <span>
                                <span className="underline">M</span>anually Inflate Bitmap...
                              </span>
                            </button>
                          </ViewportSubmenu>
                        )}
                      </div>

                      <div className={`relative z-10 h-px my-1 ml-7 mr-1 ${isDark ? 'bg-zinc-700' : 'bg-[#d4d6da]'}`} />

                      {/* 10. Break Link */}
                      <button
                        disabled={!hasLinkedSource}
                        onMouseEnter={() => setActiveBitmapSubmenu(null)}
                        onClick={() => {
                          onBitmapAction?.('break_link');
                          setActiveMenu(null);
                          setActiveBitmapSubmenu(null);
                        }}
                        className="relative z-10 w-full text-left pl-1 pr-2.5 py-1 hover:bg-[#c9ced4] dark:hover:bg-zinc-700 flex items-center gap-2.5 disabled:opacity-45 disabled:pointer-events-none"
                      >
                        <span className="w-5 flex items-center justify-center shrink-0">
                          <svg viewBox="0 0 16 16" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="1.2">
                            <rect x="2" y="9" width="6.5" height="3.5" rx="1.5" />
                            <rect x="5.5" y="7" width="6.5" height="3.5" rx="1.5" />
                            <circle cx="11.5" cy="4.2" r="2.5" fill="currentColor" fillOpacity="0.2" />
                            <path d="M10.4 4.2h2.2" />
                          </svg>
                        </span>
                        <span>
                          Break Lin<span className="underline">k</span>
                        </span>
                      </button>

                      {/* 11. Update from Link */}
                      <button
                        disabled={!hasLinkedSource}
                        onMouseEnter={() => setActiveBitmapSubmenu(null)}
                        onClick={() => {
                          onBitmapAction?.('update_link');
                          setActiveMenu(null);
                          setActiveBitmapSubmenu(null);
                        }}
                        className="relative z-10 w-full text-left pl-1 pr-2.5 py-1 hover:bg-[#c9ced4] dark:hover:bg-zinc-700 flex items-center gap-2.5 disabled:opacity-45 disabled:pointer-events-none"
                      >
                        <span className="w-5 flex items-center justify-center shrink-0">
                          <svg viewBox="0 0 16 16" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="1.2">
                            <rect x="2" y="9" width="6.5" height="3.5" rx="1.5" />
                            <rect x="5.5" y="7" width="6.5" height="3.5" rx="1.5" />
                            <path d="M11 2.5l-1.5 2h2L10 6.5" />
                          </svg>
                        </span>
                        <span>Update from Link</span>
                      </button>

                      <div className={`relative z-10 h-px my-1 ml-7 mr-1 ${isDark ? 'bg-zinc-700' : 'bg-[#d4d6da]'}`} />

                      {/* 12. Quick Trace */}
                      <button
                        disabled={!selectedObject}
                        onMouseEnter={() => setActiveBitmapSubmenu(null)}
                        onClick={() => {
                          onBitmapAction?.('quick_trace');
                          setActiveMenu(null);
                          setActiveBitmapSubmenu(null);
                        }}
                        className="relative z-10 w-full text-left pl-1 pr-2.5 py-1 hover:bg-[#c9ced4] dark:hover:bg-zinc-700 flex items-center gap-2.5 disabled:opacity-45 disabled:pointer-events-none"
                      >
                        <span className="w-5 flex items-center justify-center shrink-0">
                          <svg viewBox="0 0 16 16" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="1.2">
                            <path d="M9.5 3.5H3v9.5h9.5V6.5" />
                            <path d="M8.5 7.5l4.2-4.2 1.2 1.2-4.2 4.2-1.8.4.6-1.6z" />
                            <path d="M5 10.2c1.2-1.2 2.2-.8 3.2-1.8" strokeDasharray="1.5 1.2" />
                          </svg>
                        </span>
                        <span>
                          <span className="underline">Q</span>uick Trace
                        </span>
                      </button>

                      {/* 13. Centerline Trace ▶ */}
                      <div
                        className="relative z-10"
                        onMouseEnter={() => setActiveBitmapSubmenu('centerline')}
                      >
                        <button
                          disabled={!selectedObject}
                          onClick={() => setActiveBitmapSubmenu('centerline')}
                          className={`w-full text-left pl-1 pr-2.5 py-1 flex items-center justify-between disabled:opacity-45 disabled:pointer-events-none ${
                            activeBitmapSubmenu === 'centerline'
                              ? isDark
                                ? 'bg-zinc-700'
                                : 'bg-[#d4d7dc]'
                              : 'hover:bg-[#c9ced4] dark:hover:bg-zinc-700'
                          }`}
                        >
                          <span className="flex items-center gap-2.5">
                            <span className="w-5 shrink-0" />
                            <span>
                              <span className="underline">C</span>enterline Trace
                            </span>
                          </span>
                          <span className="text-[9px] text-zinc-600 dark:text-zinc-400">▶</span>
                        </button>
                        {activeBitmapSubmenu === 'centerline' && selectedObject && (
                          <ViewportSubmenu
                            className={`absolute left-full top-0 ml-0.5 w-48 rounded-xs shadow-xl py-1 z-50 border text-[12px] ${
                              isDark
                                ? 'bg-[#4e5157] border-[#6a6e77] text-zinc-100'
                                : 'bg-[#f4f4f6] border-[#9a9ea4] text-zinc-900'
                            }`}
                          >
                            {centerlineItems.map((c) => (
                              <button
                                key={c.id}
                                onClick={() => {
                                  onBitmapAction?.('centerline_trace', { preset: c.preset });
                                  setActiveMenu(null);
                                  setActiveBitmapSubmenu(null);
                                }}
                                className="w-full text-left px-3 py-1 hover:bg-[#0078d7] hover:text-white flex items-center"
                              >
                                {c.label}
                              </button>
                            ))}
                          </ViewportSubmenu>
                        )}
                      </div>

                      {/* 14. Outline Trace ▶ */}
                      <div
                        className="relative z-10"
                        onMouseEnter={() => setActiveBitmapSubmenu('outline')}
                      >
                        <button
                          disabled={!selectedObject}
                          onClick={() => setActiveBitmapSubmenu('outline')}
                          className={`w-full text-left pl-1 pr-2.5 py-1 flex items-center justify-between disabled:opacity-45 disabled:pointer-events-none ${
                            activeBitmapSubmenu === 'outline'
                              ? isDark
                                ? 'bg-zinc-700'
                                : 'bg-[#d4d7dc]'
                              : 'hover:bg-[#c9ced4] dark:hover:bg-zinc-700'
                          }`}
                        >
                          <span className="flex items-center gap-2.5">
                            <span className="w-5 shrink-0" />
                            <span>
                              <span className="underline">O</span>utline Trace
                            </span>
                          </span>
                          <span className="text-[9px] text-zinc-600 dark:text-zinc-400">▶</span>
                        </button>
                        {activeBitmapSubmenu === 'outline' && selectedObject && (
                          <ViewportSubmenu
                            className={`absolute left-full top-0 ml-0.5 w-48 rounded-xs shadow-xl py-1 z-50 border text-[12px] ${
                              isDark
                                ? 'bg-[#4e5157] border-[#6a6e77] text-zinc-100'
                                : 'bg-[#f4f4f6] border-[#9a9ea4] text-zinc-900'
                            }`}
                          >
                            {outlineItems.map((o) => (
                              <button
                                key={o.id}
                                onClick={() => {
                                  onBitmapAction?.('outline_trace', { preset: o.preset });
                                  setActiveMenu(null);
                                  setActiveBitmapSubmenu(null);
                                }}
                                className="w-full text-left px-3 py-1 hover:bg-[#0078d7] hover:text-white flex items-center"
                              >
                                {o.label}
                              </button>
                            ))}
                          </ViewportSubmenu>
                        )}
                      </div>

                      <div className={`relative z-10 h-px my-1 ml-7 mr-1 ${isDark ? 'bg-zinc-700' : 'bg-[#d4d6da]'}`} />

                      {/* 15. Plug-ins ▶ */}
                      <div
                        className="relative z-10"
                        onMouseEnter={() => setActiveBitmapSubmenu('plugins')}
                      >
                        <button
                          onClick={() => setActiveBitmapSubmenu('plugins')}
                          className={`w-full text-left pl-1 pr-2.5 py-1 flex items-center justify-between ${
                            activeBitmapSubmenu === 'plugins'
                              ? isDark
                                ? 'bg-zinc-700'
                                : 'bg-[#d4d7dc]'
                              : 'hover:bg-[#c9ced4] dark:hover:bg-zinc-700'
                          }`}
                        >
                          <span className="flex items-center gap-2.5">
                            <span className="w-5 shrink-0" />
                            <span>
                              <span className="underline">P</span>lug-ins
                            </span>
                          </span>
                          <span className="text-[9px] text-zinc-600 dark:text-zinc-400">▶</span>
                        </button>
                        {activeBitmapSubmenu === 'plugins' && (
                          <ViewportSubmenu
                            className={`absolute left-full top-0 ml-0.5 w-56 rounded-xs shadow-xl py-1 z-50 border text-[12px] ${
                              isDark
                                ? 'bg-[#4e5157] border-[#6a6e77] text-zinc-100'
                                : 'bg-[#f4f4f6] border-[#9a9ea4] text-zinc-900'
                            }`}
                          >
                            <button
                              disabled={!selectedObject}
                              onClick={() => {
                                onBitmapCmykSeparation?.();
                                setActiveMenu(null);
                                setActiveBitmapSubmenu(null);
                              }}
                              className="w-full text-left px-3 py-1 hover:bg-[#0078d7] hover:text-white flex items-center justify-between disabled:opacity-45 disabled:pointer-events-none"
                            >
                              <span>CMYK Color Separation (New Page)</span>
                            </button>
                            <div className={`h-px my-1 mx-2 ${isDark ? 'bg-zinc-700' : 'bg-[#d4d6da]'}`} />
                            <button
                              disabled={!selectedObject}
                              onClick={() => {
                                onEffectAction?.('filter', { category: 'Blur', effectName: 'Gaussian Blur...' });
                                setActiveMenu(null);
                                setActiveBitmapSubmenu(null);
                              }}
                              className="w-full text-left px-3 py-1 hover:bg-[#0078d7] hover:text-white flex items-center disabled:opacity-45 disabled:pointer-events-none"
                            >
                              <span>Gaussian Blur...</span>
                            </button>
                            <button
                              disabled={!selectedObject}
                              onClick={() => {
                                onEffectAction?.('filter', { category: 'Sharpen', effectName: 'Sharpen...' });
                                setActiveMenu(null);
                                setActiveBitmapSubmenu(null);
                              }}
                              className="w-full text-left px-3 py-1 hover:bg-[#0078d7] hover:text-white flex items-center disabled:opacity-45 disabled:pointer-events-none"
                            >
                              <span>Sharpen...</span>
                            </button>
                            <button
                              disabled={!selectedObject}
                              onClick={() => {
                                onEffectAction?.('filter', { category: 'Sharpen', effectName: 'Unsharp Mask...' });
                                setActiveMenu(null);
                                setActiveBitmapSubmenu(null);
                              }}
                              className="w-full text-left px-3 py-1 hover:bg-[#0078d7] hover:text-white flex items-center disabled:opacity-45 disabled:pointer-events-none"
                            >
                              <span>Unsharp Mask...</span>
                            </button>
                          </ViewportSubmenu>
                        )}
                      </div>

                      <div className={`relative z-10 h-px my-1 ml-7 mr-1 ${isDark ? 'bg-zinc-700' : 'bg-[#d4d6da]'}`} />

                      {/* 16. Bitmap Mask */}
                      <button
                        disabled={!selectedObject}
                        onMouseEnter={() => setActiveBitmapSubmenu(null)}
                        onClick={() => {
                          onBitmapAction?.('bitmap_mask');
                          setActiveMenu(null);
                          setActiveBitmapSubmenu(null);
                        }}
                        className="relative z-10 w-full text-left pl-1 pr-2.5 py-1 hover:bg-[#c9ced4] dark:hover:bg-zinc-700 flex items-center gap-2.5 disabled:opacity-45 disabled:pointer-events-none"
                      >
                        <span className="w-5 shrink-0" />
                        <span>
                          Bitmap <span className="underline">M</span>ask
                        </span>
                      </button>
                    </ViewportDropdown>
                  </div>
                );
              })()}

              {/* Effects Dropdown Menu (Exact NuraDraw Effects Menu matching effect_tab_19a41bcd.jpg) */}
              {activeMenu === 'effects' && item.key === 'effects' && (() => {
                const effectCategories: {
                  key: string;
                  labelNode: React.ReactNode;
                  labelText: string;
                  items: string[];
                }[] = [
                  {
                    key: '3d',
                    labelText: '3D Effects',
                    labelNode: <span>3D Effects</span>,
                    items: ['3D Rotate...', 'Cylinder...', 'Emboss...', 'Page Curl...', 'Perspective...', 'Pinch/Punch...', 'Sphere...'],
                  },
                  {
                    key: 'adjust',
                    labelText: 'Adjust',
                    labelNode: (
                      <span>
                        <span className="underline">A</span>djust
                      </span>
                    ),
                    items: [
                      'Auto Adjust',
                      'Levels...',
                      'Equalize...',
                      'Sample & Target...',
                      'Tone Curve...',
                      'Light...',
                      'Color Balance...',
                      'Gamma...',
                      'White Balance...',
                      'Hue/Saturation/Lightness...',
                      'Black & White...',
                      'Vibrance...',
                      'Selective Color...',
                      'Replace Colors...',
                      'Desaturate',
                      'Channel Mixer...',
                    ],
                  },
                  {
                    key: 'art_strokes',
                    labelText: 'Art Strokes',
                    labelNode: (
                      <span>
                        <span className="underline">A</span>rt Strokes
                      </span>
                    ),
                    items: [
                      'Charcoal...',
                      'Conté Crayon...',
                      'Crayon...',
                      'Cubist...',
                      'Dabble...',
                      'Impressionist...',
                      'Palette Knife...',
                      'Pastels...',
                      'Pen & Ink...',
                      'Pointillist...',
                      'Scraperboard...',
                      'Sketch Pad...',
                      'Watercolor...',
                      'Water Marker...',
                      'Wave Paper...',
                    ],
                  },
                  {
                    key: 'blur',
                    labelText: 'Blur',
                    labelNode: (
                      <span>
                        <span className="underline">B</span>lur
                      </span>
                    ),
                    items: [
                      'Tune Blur...',
                      'Directional Smooth...',
                      'Feather...',
                      'Gaussian Blur...',
                      'Jaggy Despeckle...',
                      'Low Pass...',
                      'Motion Blur...',
                      'Radial Blur...',
                      'Smart Blur...',
                      'Smooth...',
                      'Soften...',
                      'Zoom...',
                    ],
                  },
                  {
                    key: 'camera',
                    labelText: 'Camera',
                    labelNode: (
                      <span>
                        <span className="underline">C</span>amera
                      </span>
                    ),
                    items: [
                      'Colorize...',
                      'Diffuse...',
                      'Photo Filter...',
                      'Lens Flare...',
                      'Lighting Effects...',
                      'Sepia Toning...',
                      'Spot Filter...',
                      'Time Machine...',
                    ],
                  },
                  {
                    key: 'color_transform',
                    labelText: 'Color Transform',
                    labelNode: (
                      <span>
                        Co<span className="underline">l</span>or Transform
                      </span>
                    ),
                    items: ['Bit Planes...', 'Halftone...', 'Psychedelic...', 'Solarize...'],
                  },
                  {
                    key: 'contour_cat',
                    labelText: 'Contour',
                    labelNode: (
                      <span>
                        C<span className="underline">o</span>ntour
                      </span>
                    ),
                    items: ['Edge Detect...', 'Find Edges...', 'Trace Contour...'],
                  },
                  {
                    key: 'correction',
                    labelText: 'Correction',
                    labelNode: (
                      <span>
                        C<span className="underline">o</span>rrection
                      </span>
                    ),
                    items: ['Dust and Scratch...', 'Tune Sharpen...'],
                  },
                  {
                    key: 'creative',
                    labelText: 'Creative',
                    labelNode: (
                      <span>
                        Creati<span className="underline">v</span>e
                      </span>
                    ),
                    items: [
                      'Art Style...',
                      'Crystalize...',
                      'Fabric...',
                      'Frame...',
                      'Glass Block...',
                      'Mosaic...',
                      'Scatter...',
                      'Smoked Glass...',
                      'Stained Glass...',
                      'Vignette...',
                      'Vortex...',
                    ],
                  },
                  {
                    key: 'custom',
                    labelText: 'Custom',
                    labelNode: (
                      <span>
                        C<span className="underline">u</span>stom
                      </span>
                    ),
                    items: ['Band Pass...', 'Bump Map...', 'User Defined...'],
                  },
                  {
                    key: 'distort',
                    labelText: 'Distort',
                    labelNode: (
                      <span>
                        <span className="underline">D</span>istort
                      </span>
                    ),
                    items: [
                      'Blocks...',
                      'Displace...',
                      'Mesh Warp...',
                      'Offset...',
                      'Pixelate...',
                      'Ripple...',
                      'Shear...',
                      'Swirl...',
                      'Tile...',
                      'Wet Paint...',
                      'Whirlpool...',
                      'Wind...',
                    ],
                  },
                  {
                    key: 'noise',
                    labelText: 'Noise',
                    labelNode: (
                      <span>
                        <span className="underline">N</span>oise
                      </span>
                    ),
                    items: [
                      'Tune Noise...',
                      'Add Noise...',
                      '3-D Stereo Noise...',
                      'Maximum...',
                      'Median...',
                      'Minimum...',
                      'Remove Moiré...',
                      'Remove Noise...',
                    ],
                  },
                  {
                    key: 'sharpen',
                    labelText: 'Sharpen',
                    labelNode: (
                      <span>
                        <span className="underline">S</span>harpen
                      </span>
                    ),
                    items: ['Adaptive Unsharp...', 'Directional Sharpen...', 'High Pass...', 'Sharpen...', 'Unsharp Mask...'],
                  },
                  {
                    key: 'texture',
                    labelText: 'Texture',
                    labelNode: (
                      <span>
                        <span className="underline">T</span>exture
                      </span>
                    ),
                    items: [
                      'Brick Wall...',
                      'Bubbles...',
                      'Canvas...',
                      'Cobblestone...',
                      'Elephant Skin...',
                      'Etching...',
                      'Plastic...',
                      'Plaster Wall...',
                      'Relief Sculpture...',
                      'Screen Door...',
                      'Stone...',
                      'Underpainting...',
                    ],
                  },
                  {
                    key: 'transform_cat',
                    labelText: 'Transform',
                    labelNode: (
                      <span>
                        Tran<span className="underline">s</span>form
                      </span>
                    ),
                    items: ['DeInterlace...', 'Invert Colors', 'Posterize...', 'Threshold...'],
                  },
                ];

                return (
                  <div
                    className={`relative left-0 top-0 mt-0.5`}
                    onMouseLeave={() => setActiveEffectsSubmenu(null)}
                  >
                    <ViewportDropdown
                      className={`absolute left-0 top-0 w-56 rounded-xs shadow-2xl py-1 z-50 text-[12px] border select-none ${
                        isDark
                          ? 'bg-[#4e5157] border-[#6a6e77] text-zinc-100'
                          : 'bg-[#f4f4f6] border-[#9a9ea4] text-zinc-900'
                      }`}
                    >
                      {/* Left NuraDraw Icon Gutter Strip */}
                      <div
                        className={`pointer-events-none absolute left-0 top-0 bottom-0 w-7 border-r ${
                          isDark ? 'bg-[#46494f] border-[#646870]' : 'bg-[#eeeeef] border-[#d8dadf]'
                        }`}
                      />

                      {/* 1. Flatten Effects (with fx icon in gutter) */}
                      <button
                        disabled={!selectedObject}
                        onMouseEnter={() => setActiveEffectsSubmenu(null)}
                        onClick={() => {
                          onEffectAction?.('flatten_effects');
                          setActiveMenu(null);
                          setActiveEffectsSubmenu(null);
                        }}
                        className="relative z-10 w-full text-left pl-1 pr-2.5 py-1 hover:bg-[#c9ced4] dark:hover:bg-zinc-700 flex items-center gap-2.5 disabled:opacity-40 disabled:pointer-events-none"
                      >
                        <span className="w-5 flex items-center justify-center shrink-0 italic font-serif font-bold text-[11px] text-zinc-600 dark:text-zinc-400">
                          fx
                        </span>
                        <span>Flatten Effects</span>
                      </button>

                      <div className={`relative z-10 h-px my-1 ml-7 mr-1 ${isDark ? 'bg-zinc-700' : 'bg-[#d4d6da]'}`} />

                      {/* 15 Flyout Effect Categories */}
                      {effectCategories.map((cat, catIdx) => (
                        <div
                          key={cat.key}
                          className="relative z-10"
                          onMouseEnter={() => setActiveEffectsSubmenu(cat.key)}
                        >
                          <button
                            onClick={() => {
                              if (
                                cat.key === 'adjust' ||
                                cat.key === 'art_strokes' ||
                                cat.key === 'blur' ||
                                cat.key === 'camera' ||
                                cat.key === 'color_transform' ||
                                cat.key === 'correction' ||
                                cat.key === 'creative' ||
                                cat.key === 'custom' ||
                                cat.key === 'distort' ||
                                cat.key === 'noise' ||
                                cat.key === 'sharpen' ||
                                cat.key === 'texture' ||
                                cat.key === 'transform_cat'
                              ) {
                                setActiveEffectsSubmenu(cat.key);
                                return;
                              }
                              onEffectAction?.('filter', {
                                category: cat.labelText,
                                effectName: cat.items[0],
                              });
                              setActiveMenu(null);
                              setActiveEffectsSubmenu(null);
                            }}
                            className={`w-full text-left pl-8 pr-2.5 py-1 flex items-center justify-between ${
                              activeEffectsSubmenu === cat.key
                                ? isDark
                                  ? 'bg-zinc-700'
                                  : 'bg-[#d4d7dc]'
                                : 'hover:bg-[#c9ced4] dark:hover:bg-zinc-700'
                            }`}
                          >
                            {cat.labelNode}
                            <span className="text-[9px] text-zinc-600 dark:text-zinc-400">▶</span>
                          </button>

                          {activeEffectsSubmenu === cat.key && cat.key === 'adjust' && (
                            <ViewportSubmenu
                              className={`absolute left-full top-0 ml-0.5 w-[268px] rounded-xs shadow-xl py-1 z-50 border text-[12px] ${
                                isDark
                                  ? 'bg-[#4e5157] border-[#6a6e77] text-zinc-100'
                                  : 'bg-[#f4f4f6] border-[#9a9ea4] text-zinc-900'
                              }`}
                            >
                              {(
                                [
                                  { id: 'auto_adjust', label: <>Au<span className="underline">t</span>o Adjust</>, icon: 'auto', dividerAfter: true },
                                  { id: 'levels', label: <><span className="underline">L</span>evels...</>, icon: 'levels', dividerAfter: true },
                                  { id: 'equalize', label: <><span className="underline">E</span>qualize...</>, icon: 'equalize' },
                                  { id: 'sample_target', label: <>Sa<span className="underline">m</span>ple &amp; Target...</>, icon: 'sample' },
                                  { id: 'tone_curve', label: <><span className="underline">T</span>one Curve...</>, icon: 'curve', dividerAfter: true },
                                  { id: 'light', label: <><span className="underline">L</span>ight...</>, shortcut: 'Ctrl+Shift+B', icon: 'light' },
                                  { id: 'color_balance', label: <>Co<span className="underline">l</span>or Balance...</>, shortcut: 'Ctrl+Shift+K', icon: 'balance' },
                                  { id: 'gamma', label: <><span className="underline">G</span>amma...</>, icon: 'gamma', dividerAfter: true },
                                  { id: 'white_balance', label: <><span className="underline">W</span>hite Balance...</>, icon: 'wb' },
                                  { id: 'hsl', label: <>Hue/<span className="underline">S</span>aturation/Lightness...</>, shortcut: 'Ctrl+Shift+U', icon: 'hsl' },
                                  { id: 'black_white', label: <>Blac<span className="underline">k</span> &amp; White...</>, icon: 'bw' },
                                  { id: 'vibrance', label: <>Vib<span className="underline">r</span>ance...</>, icon: 'vibrance' },
                                  { id: 'selective_color', label: <>Selecti<span className="underline">v</span>e Color...</>, icon: 'selective' },
                                  { id: 'replace_colors', label: <><span className="underline">R</span>eplace Colors...</>, icon: 'replace' },
                                  { id: 'desaturate', label: <><span className="underline">D</span>esaturate</>, icon: 'desat', dividerAfter: true },
                                  { id: 'channel_mixer', label: <>Cha<span className="underline">n</span>nel Mixer...</>, icon: 'mixer' },
                                ] as Array<{
                                  id: string;
                                  label: React.ReactNode;
                                  icon: string;
                                  shortcut?: string;
                                  dividerAfter?: boolean;
                                }>
                              ).map((adj) => (
                                <React.Fragment key={adj.id}>
                                  <button
                                    onClick={() => {
                                      onEffectAction?.('adjust', { adjustId: adj.id });
                                      setActiveMenu(null);
                                      setActiveEffectsSubmenu(null);
                                    }}
                                    className="w-full text-left px-2 py-1 hover:bg-[#0078d7] hover:text-white flex items-center justify-between gap-2"
                                  >
                                    <span className="flex items-center gap-2 min-w-0">
                                      <span className="w-4 h-4 flex items-center justify-center shrink-0">
                                        {adj.icon === 'auto' && (
                                          <svg viewBox="0 0 16 16" className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="1.3">
                                            <rect x="2" y="3" width="12" height="10" rx="1" />
                                            <path d="M9.5 3v10" />
                                            <path d="M11 4.5l1.2 1.2 2-2.2" stroke="#16a34a" strokeWidth="1.6" />
                                          </svg>
                                        )}
                                        {adj.icon === 'levels' && (
                                          <svg viewBox="0 0 16 16" className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="1.2">
                                            <rect x="2" y="2.5" width="12" height="11" />
                                            <rect x="2.5" y="8" width="11" height="5" fill="currentColor" stroke="none" />
                                          </svg>
                                        )}
                                        {adj.icon === 'equalize' && (
                                          <svg viewBox="0 0 16 16" className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="1.2">
                                            <rect x="2" y="2.5" width="12" height="11" />
                                            <rect x="3.5" y="5" width="3" height="3" fill="#ef4444" stroke="none" />
                                            <rect x="6.5" y="4" width="3" height="4" fill="#22c55e" stroke="none" />
                                            <rect x="9.5" y="5" width="3" height="3" fill="#3b82f6" stroke="none" />
                                            <path d="M3 11h10" />
                                          </svg>
                                        )}
                                        {adj.icon === 'sample' && (
                                          <svg viewBox="0 0 16 16" className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="1.2">
                                            <rect x="2" y="2.5" width="12" height="11" />
                                            <path d="M3 13L13 3v10H3z" fill="currentColor" fillOpacity="0.25" stroke="none" />
                                            <path d="M5 11l6-6" strokeWidth="1.6" />
                                          </svg>
                                        )}
                                        {adj.icon === 'curve' && (
                                          <svg viewBox="0 0 16 16" className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="1.2">
                                            <rect x="2" y="2.5" width="12" height="11" />
                                            <path d="M3 12.5C6.5 12.5 9.5 3.5 13 3.5" strokeWidth="1.5" />
                                          </svg>
                                        )}
                                        {adj.icon === 'light' && (
                                          <svg viewBox="0 0 16 16" className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="1.2">
                                            <circle cx="8" cy="7" r="3" />
                                            <path d="M6.5 10.5h3M7 12.5h2M8 1.5v1.3M3 7H1.5M14.5 7H13M4.2 3.2l1 1M11.8 3.2l-1 1" />
                                          </svg>
                                        )}
                                        {adj.icon === 'balance' && (
                                          <svg viewBox="0 0 16 16" className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="1.1">
                                            <rect x="2" y="2.5" width="12" height="11" />
                                            <rect x="3" y="3.5" width="10" height="2.5" fill="#ef4444" stroke="none" />
                                            <rect x="3" y="6.8" width="10" height="2.5" fill="#22c55e" stroke="none" />
                                            <rect x="3" y="10.1" width="10" height="2.5" fill="#3b82f6" stroke="none" />
                                          </svg>
                                        )}
                                        {adj.icon === 'gamma' && (
                                          <svg viewBox="0 0 16 16" className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="1.2">
                                            <rect x="2" y="2.5" width="12" height="11" />
                                            <path d="M4.5 5c1.5 0 2.8 3.5 3.5 6 .7-2.5 2-6 3.5-6" />
                                          </svg>
                                        )}
                                        {adj.icon === 'wb' && (
                                          <svg viewBox="0 0 16 16" className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="1.2">
                                            <rect x="2" y="2.5" width="12" height="11" />
                                            <path d="M2 13.5L14 2.5v11H2z" fill="currentColor" stroke="none" />
                                          </svg>
                                        )}
                                        {adj.icon === 'hsl' && (
                                          <svg viewBox="0 0 16 16" className="w-3.5 h-3.5">
                                            <circle cx="8" cy="5.5" r="3" fill="#ef4444" fillOpacity="0.85" />
                                            <circle cx="5.8" cy="9.5" r="3" fill="#22c55e" fillOpacity="0.85" />
                                            <circle cx="10.2" cy="9.5" r="3" fill="#3b82f6" fillOpacity="0.85" />
                                          </svg>
                                        )}
                                        {adj.icon === 'bw' && (
                                          <svg viewBox="0 0 16 16" className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="1.1">
                                            <rect x="2" y="2" width="12" height="12" />
                                            <text x="3.2" y="7.2" fontSize="4.6" fontWeight="bold" fill="currentColor" stroke="none">GR</text>
                                            <text x="3.5" y="12.4" fontSize="4.6" fontWeight="bold" fill="currentColor" stroke="none">AY</text>
                                          </svg>
                                        )}
                                        {adj.icon === 'vibrance' && (
                                          <svg viewBox="0 0 16 16" className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="1.2">
                                            <rect x="2" y="2.5" width="12" height="11" />
                                            <path d="M4.5 4.5h7L8 11.5z" />
                                          </svg>
                                        )}
                                        {adj.icon === 'selective' && (
                                          <svg viewBox="0 0 16 16" className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="1.2">
                                            <rect x="2" y="2.5" width="12" height="11" />
                                            <path d="M5 11l5.5-5.5" strokeWidth="1.6" />
                                            <circle cx="11" cy="5" r="1.2" fill="#f59e0b" stroke="none" />
                                          </svg>
                                        )}
                                        {adj.icon === 'replace' && (
                                          <svg viewBox="0 0 16 16" className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="1.2">
                                            <rect x="2" y="3" width="10.5" height="10" />
                                            <path d="M4.5 10.5L9.5 5.5" strokeWidth="1.5" />
                                            <path d="M11 2.5h3v3" strokeWidth="1.2" />
                                          </svg>
                                        )}
                                        {adj.icon === 'desat' && (
                                          <svg viewBox="0 0 16 16" className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="1.2">
                                            <rect x="2" y="2.5" width="12" height="11" />
                                            <path d="M3 12.5L13 3.5" />
                                          </svg>
                                        )}
                                        {adj.icon === 'mixer' && (
                                          <svg viewBox="0 0 16 16" className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="1.2">
                                            <rect x="2" y="2.5" width="12" height="11" />
                                            <path d="M3.5 5.5h9M3.5 8h9M3.5 10.5h9" />
                                            <circle cx="6" cy="5.5" r="1" fill="currentColor" />
                                            <circle cx="10" cy="8" r="1" fill="currentColor" />
                                            <circle cx="7.5" cy="10.5" r="1" fill="currentColor" />
                                          </svg>
                                        )}
                                      </span>
                                      <span className="truncate">{adj.label}</span>
                                    </span>
                                    {adj.shortcut && (
                                      <span className="text-[11px] opacity-75 shrink-0">{adj.shortcut}</span>
                                    )}
                                  </button>
                                  {adj.dividerAfter && (
                                    <div className={`h-px my-1 ${isDark ? 'bg-zinc-600' : 'bg-[#d4d6da]'}`} />
                                  )}
                                </React.Fragment>
                              ))}
                            </ViewportSubmenu>
                          )}

                          {activeEffectsSubmenu === cat.key && cat.key === 'art_strokes' && (
                            <ViewportSubmenu
                              className={`absolute left-full top-0 ml-0.5 w-52 rounded-xs shadow-xl py-1 z-50 border text-[12px] ${
                                isDark
                                  ? 'bg-[#4e5157] border-[#6a6e77] text-zinc-100'
                                  : 'bg-[#f4f4f6] border-[#9a9ea4] text-zinc-900'
                              }`}
                            >
                              {(
                                [
                                  { name: 'Charcoal...', icon: 'charcoal', label: <><span className="underline">C</span>harcoal...</> },
                                  { name: 'Conté Crayon...', icon: 'conte', label: <>C<span className="underline">o</span>nté Crayon...</> },
                                  { name: 'Crayon...', icon: 'crayon', label: <>C<span className="underline">r</span>ayon...</> },
                                  { name: 'Cubist...', icon: 'cubist', label: <>C<span className="underline">u</span>bist...</> },
                                  { name: 'Dabble...', icon: 'dabble', label: <><span className="underline">D</span>abble...</> },
                                  { name: 'Impressionist...', icon: 'impressionist', label: <><span className="underline">I</span>mpressionist...</> },
                                  { name: 'Palette Knife...', icon: 'knife', label: <><span className="underline">P</span>alette Knife...</> },
                                  { name: 'Pastels...', icon: 'pastels', label: <>P<span className="underline">a</span>stels...</> },
                                  { name: 'Pen & Ink...', icon: 'pen', label: <>P<span className="underline">e</span>n &amp; Ink...</> },
                                  { name: 'Pointillist...', icon: 'pointillist', label: <>Pointi<span className="underline">l</span>list...</> },
                                  { name: 'Scraperboard...', icon: 'scraperboard', label: <><span className="underline">S</span>craperboard...</> },
                                  { name: 'Sketch Pad...', icon: 'sketchpad', label: <>S<span className="underline">k</span>etch Pad...</> },
                                  { name: 'Watercolor...', icon: 'watercolor', label: <><span className="underline">W</span>atercolor...</> },
                                  { name: 'Water Marker...', icon: 'marker', label: <>Water <span className="underline">M</span>arker...</> },
                                  { name: 'Wave Paper...', icon: 'wavepaper', label: <>Wa<span className="underline">v</span>e Paper...</> },
                                ] as Array<{ name: string; icon: string; label: React.ReactNode }>
                              ).map((art) => (
                                <button
                                  key={art.name}
                                  onClick={() => {
                                    onEffectAction?.('filter', {
                                      category: 'Art Strokes',
                                      effectName: art.name,
                                    });
                                    setActiveMenu(null);
                                    setActiveEffectsSubmenu(null);
                                  }}
                                  className="w-full text-left px-2 py-1 hover:bg-[#0078d7] hover:text-white flex items-center gap-2"
                                >
                                  <span className="w-4 h-4 flex items-center justify-center shrink-0">
                                    {art.icon === 'charcoal' && (
                                      <svg viewBox="0 0 16 16" className="w-3.5 h-3.5">
                                        <rect x="4" y="2" width="5" height="12" fill="#27272a" />
                                        <rect x="9" y="2" width="3" height="12" fill="#52525b" />
                                      </svg>
                                    )}
                                    {art.icon === 'conte' && (
                                      <svg viewBox="0 0 16 16" className="w-3.5 h-3.5">
                                        <polygon points="4,4 8,2 12,4 8,6" fill="#fb923c" />
                                        <rect x="4" y="4" width="4" height="10" fill="#ea580c" />
                                        <rect x="8" y="4" width="4" height="10" fill="#f97316" />
                                      </svg>
                                    )}
                                    {art.icon === 'crayon' && (
                                      <svg viewBox="0 0 16 16" className="w-3.5 h-3.5">
                                        <polygon points="8,1.5 11.5,7 4.5,7" fill="#ea580c" />
                                        <rect x="4.5" y="7" width="7" height="7" rx="1" fill="#f97316" />
                                        <rect x="4.5" y="8.5" width="7" height="1.5" fill="#fff" fillOpacity="0.7" />
                                      </svg>
                                    )}
                                    {art.icon === 'cubist' && (
                                      <svg viewBox="0 0 16 16" className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="1.2">
                                        <rect x="2" y="2" width="12" height="12" />
                                        <path d="M2 8l6-6 6 6-6 6z" fill="currentColor" fillOpacity="0.25" />
                                        <path d="M6 2v12M2 6h12" />
                                      </svg>
                                    )}
                                    {art.icon === 'dabble' && (
                                      <svg viewBox="0 0 16 16" className="w-3.5 h-3.5">
                                        <ellipse cx="8" cy="9.5" rx="6" ry="4" fill="#d4d4d8" stroke="#3f3f46" strokeWidth="1" />
                                        <circle cx="5.2" cy="9" r="1" fill="#ef4444" />
                                        <circle cx="7.8" cy="7.5" r="1" fill="#eab308" />
                                        <circle cx="10.5" cy="9" r="1" fill="#3b82f6" />
                                        <path d="M9 6.5l4.5-4" stroke="#27272a" strokeWidth="1.4" />
                                      </svg>
                                    )}
                                    {art.icon === 'impressionist' && (
                                      <svg viewBox="0 0 16 16" className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="1.2">
                                        <circle cx="8" cy="8" r="4" />
                                        <circle cx="8" cy="3" r="1" />
                                        <circle cx="8" cy="13" r="1" />
                                        <circle cx="3" cy="8" r="1" />
                                        <circle cx="13" cy="8" r="1" />
                                      </svg>
                                    )}
                                    {art.icon === 'knife' && (
                                      <svg viewBox="0 0 16 16" className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="1.2">
                                        <ellipse cx="8" cy="5.5" rx="2.5" ry="4" />
                                        <path d="M8 9.5v2M6.5 11.5h3v3h-3z" />
                                      </svg>
                                    )}
                                    {art.icon === 'pastels' && (
                                      <svg viewBox="0 0 16 16" className="w-3.5 h-3.5">
                                        <polygon points="4,4 8,2 12,4 8,6" fill="#4ade80" />
                                        <rect x="4" y="4" width="4" height="10" fill="#16a34a" />
                                        <rect x="8" y="4" width="4" height="10" fill="#22c55e" />
                                      </svg>
                                    )}
                                    {art.icon === 'pen' && (
                                      <svg viewBox="0 0 16 16" className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="1.2">
                                        <path d="M8 2l3 5-1.5 5h-3L5 7z" />
                                        <path d="M8 2v5" />
                                        <circle cx="8" cy="7.5" r="0.8" fill="currentColor" />
                                      </svg>
                                    )}
                                    {art.icon === 'pointillist' && (
                                      <svg viewBox="0 0 16 16" className="w-3.5 h-3.5">
                                        <circle cx="8" cy="3.5" r="1.4" fill="#22c55e" />
                                        <circle cx="4" cy="6.5" r="1.4" fill="#f97316" />
                                        <circle cx="12" cy="6.5" r="1.4" fill="#0ea5e9" />
                                        <circle cx="5.2" cy="11.5" r="1.4" fill="#ef4444" />
                                        <circle cx="10.8" cy="11.5" r="1.4" fill="#27272a" />
                                      </svg>
                                    )}
                                    {art.icon === 'scraperboard' && (
                                      <svg viewBox="0 0 16 16" className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="1.2">
                                        <path d="M5.5 5a2.5 2.5 0 0 1 5 0v4.5h-5z" />
                                        <path d="M6.5 9.5v4.5M9.5 9.5v4.5" />
                                      </svg>
                                    )}
                                    {art.icon === 'sketchpad' && (
                                      <svg viewBox="0 0 16 16" className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="1.2">
                                        <rect x="2.5" y="3" width="11" height="11" />
                                        <path d="M4.5 1.8v2.4M8 1.8v2.4M11.5 1.8v2.4M9.5 14l4-4" />
                                      </svg>
                                    )}
                                    {art.icon === 'watercolor' && (
                                      <svg viewBox="0 0 16 16" className="w-3.5 h-3.5">
                                        <path d="M8 2C8 2 3.5 7.2 3.5 10.2a4.5 4.5 0 0 0 9 0C12.5 7.2 8 2 8 2z" fill="#0ea5e9" />
                                      </svg>
                                    )}
                                    {art.icon === 'marker' && (
                                      <svg viewBox="0 0 16 16" className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="1.2">
                                        <path d="M6.5 5L8 2l1.5 3z" />
                                        <rect x="5" y="5" width="6" height="9" />
                                        <path d="M5 7.5h6" />
                                      </svg>
                                    )}
                                    {art.icon === 'wavepaper' && (
                                      <svg viewBox="0 0 16 16" className="w-3.5 h-3.5">
                                        <path d="M2 12c2-6 4.5-8.5 8-8.5 2.2 0 3.5 1.2 3.5 2.8 0 1.4-1.2 2.2-2.4 2.2-1.5 0-2 1.2-1 2.2 1 1 3 1.3 4 1.3H2z" fill="#0284c7" />
                                      </svg>
                                    )}
                                  </span>
                                  <span className="truncate">{art.label}</span>
                                </button>
                              ))}
                            </ViewportSubmenu>
                          )}

                          {activeEffectsSubmenu === cat.key && cat.key === 'blur' && (
                            <ViewportSubmenu
                              className={`absolute left-full top-0 ml-0.5 w-52 rounded-xs shadow-xl py-1 z-50 border text-[12px] ${
                                isDark
                                  ? 'bg-[#4e5157] border-[#6a6e77] text-zinc-100'
                                  : 'bg-[#f4f4f6] border-[#9a9ea4] text-zinc-900'
                              }`}
                            >
                              {(
                                [
                                  { name: 'Tune Blur...', icon: 'tune', label: <><span className="underline">T</span>une Blur...</>, dividerAfter: true },
                                  { name: 'Directional Smooth...', icon: 'dir', label: <><span className="underline">D</span>irectional Smooth...</> },
                                  { name: 'Feather...', icon: 'feather', label: <><span className="underline">F</span>eather...</> },
                                  { name: 'Gaussian Blur...', icon: 'gaussian', label: <><span className="underline">G</span>aussian Blur...</> },
                                  { name: 'Jaggy Despeckle...', icon: 'jaggy', label: <><span className="underline">J</span>aggy Despeckle...</> },
                                  { name: 'Low Pass...', icon: 'lowpass', label: <><span className="underline">L</span>ow Pass...</> },
                                  { name: 'Motion Blur...', icon: 'motion', label: <><span className="underline">M</span>otion Blur...</> },
                                  { name: 'Radial Blur...', icon: 'radial', label: <><span className="underline">R</span>adial Blur...</> },
                                  { name: 'Smart Blur...', icon: 'smart', label: <>Sm<span className="underline">a</span>rt Blur...</> },
                                  { name: 'Smooth...', icon: 'smooth', label: <><span className="underline">S</span>mooth...</> },
                                  { name: 'Soften...', icon: 'soften', label: <>Sof<span className="underline">t</span>en...</> },
                                  { name: 'Zoom...', icon: 'zoom', label: <>Z<span className="underline">o</span>om...</> },
                                ] as Array<{ name: string; icon: string; label: React.ReactNode; dividerAfter?: boolean }>
                              ).map((bl) => (
                                <React.Fragment key={bl.name}>
                                  <button
                                    onClick={() => {
                                      onEffectAction?.('filter', {
                                        category: 'Blur',
                                        effectName: bl.name,
                                      });
                                      setActiveMenu(null);
                                      setActiveEffectsSubmenu(null);
                                    }}
                                    className="w-full text-left px-2 py-1 hover:bg-[#0078d7] hover:text-white flex items-center gap-2"
                                  >
                                    <span className="w-4 h-4 flex items-center justify-center shrink-0">
                                      {bl.icon === 'tune' && (
                                        <svg viewBox="0 0 16 16" className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="1.2">
                                          <rect x="2" y="3" width="12" height="10" rx="1" />
                                          <path d="M5 10.5c1.5-2 3.5-5 6-5.5l-1 1.5c-1.5 2-3.2 4-5 4z" fill="currentColor" fillOpacity="0.25" />
                                        </svg>
                                      )}
                                      {bl.icon === 'dir' && (
                                        <svg viewBox="0 0 16 16" className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="1.2">
                                          <path d="M3 4h10M4 4l1.5-1.5M12 4l-1.5-1.5" />
                                          <path d="M4.5 11.5l5-5M3 13h10" />
                                        </svg>
                                      )}
                                      {bl.icon === 'feather' && (
                                        <svg viewBox="0 0 16 16" className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="1.2">
                                          <path d="M8 2c2.5 2 3.5 5 2 8-.8 1.5-2 2.5-2 4 0-1.5-1.2-2.5-2-4-1.5-3-.5-6 2-8z" fill="currentColor" fillOpacity="0.25" />
                                          <path d="M8 3v11" />
                                        </svg>
                                      )}
                                      {bl.icon === 'gaussian' && (
                                        <svg viewBox="0 0 16 16" className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="1.2">
                                          <rect x="2.5" y="2.5" width="11" height="11" strokeDasharray="1.5 1.2" />
                                          <rect x="5" y="5" width="6" height="6" fill="currentColor" />
                                        </svg>
                                      )}
                                      {bl.icon === 'jaggy' && (
                                        <svg viewBox="0 0 16 16" className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="1.2">
                                          <path d="M2 5l2.5-2.5L7 5l2.5-2.5L12 5" />
                                          <path d="M3 9l4 4M7 9l-4 4" />
                                          <circle cx="11" cy="10" r="0.8" fill="currentColor" />
                                          <circle cx="13" cy="12" r="0.8" fill="currentColor" />
                                        </svg>
                                      )}
                                      {bl.icon === 'lowpass' && (
                                        <svg viewBox="0 0 16 16" className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="1.2">
                                          <path d="M3 13V6c2 2 3-1 5 1s2-2 4 0v6H3z" fill="currentColor" fillOpacity="0.7" />
                                          <path d="M13 3v10" />
                                        </svg>
                                      )}
                                      {bl.icon === 'motion' && (
                                        <svg viewBox="0 0 16 16" className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="1.2">
                                          <path d="M2 6h5M2 8h6M2 10h5" />
                                          <circle cx="10.5" cy="8" r="2.8" fill="currentColor" />
                                        </svg>
                                      )}
                                      {bl.icon === 'radial' && (
                                        <svg viewBox="0 0 16 16" className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="1.2">
                                          <circle cx="8" cy="8" r="3" fill="currentColor" />
                                          <circle cx="8" cy="8" r="5.5" strokeDasharray="1.5 1.5" />
                                        </svg>
                                      )}
                                      {bl.icon === 'smart' && (
                                        <svg viewBox="0 0 16 16" className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="1.2">
                                          <circle cx="8" cy="8" r="5.5" />
                                          <path d="M5 6l2 2-2 2M9 6l2 2-2 2" />
                                        </svg>
                                      )}
                                      {bl.icon === 'smooth' && (
                                        <svg viewBox="0 0 16 16" className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="1.2">
                                          <rect x="2" y="3" width="12" height="10" />
                                          <path d="M4 11c2-4 5-1 8-5" />
                                        </svg>
                                      )}
                                      {bl.icon === 'soften' && (
                                        <svg viewBox="0 0 16 16" className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="1.2">
                                          <path d="M4 3c1.5 2-1.5 4 0 6s-1.5 3 0 4" />
                                          <path d="M12 3v10M7 8h4" />
                                        </svg>
                                      )}
                                      {bl.icon === 'zoom' && (
                                        <svg viewBox="0 0 16 16" className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="1.2">
                                          <circle cx="8" cy="8" r="5.5" />
                                          <path d="M8 2.5v3M8 10.5v3M2.5 8h3M10.5 8h3" />
                                        </svg>
                                      )}
                                    </span>
                                    <span className="truncate">{bl.label}</span>
                                  </button>
                                  {bl.dividerAfter && (
                                    <div className={`h-px my-1 ${isDark ? 'bg-zinc-600' : 'bg-[#d4d6da]'}`} />
                                  )}
                                </React.Fragment>
                              ))}
                            </ViewportSubmenu>
                          )}

                          {activeEffectsSubmenu === cat.key && cat.key === 'camera' && (
                            <ViewportSubmenu
                              className={`absolute left-full top-0 ml-0.5 w-52 rounded-xs shadow-xl py-1 z-50 border text-[12px] ${
                                isDark
                                  ? 'bg-[#4e5157] border-[#6a6e77] text-zinc-100'
                                  : 'bg-[#f4f4f6] border-[#9a9ea4] text-zinc-900'
                              }`}
                            >
                              {(
                                [
                                  { name: 'Colorize...', icon: 'colorize', label: <><span className="underline">C</span>olorize...</> },
                                  { name: 'Diffuse...', icon: 'diffuse', label: <><span className="underline">D</span>iffuse...</> },
                                  { name: 'Photo Filter...', icon: 'photo', label: <>Pho<span className="underline">t</span>o Filter...</> },
                                  { name: 'Lens Flare...', icon: 'flare', label: <>Lens <span className="underline">F</span>lare...</> },
                                  { name: 'Lighting Effects...', icon: 'lighting', label: <><span className="underline">L</span>ighting Effects...</> },
                                  { name: 'Sepia Toning...', icon: 'sepia', label: <><span className="underline">S</span>epia Toning...</> },
                                  { name: 'Spot Filter...', icon: 'spot', label: <>S<span className="underline">p</span>ot Filter...</> },
                                  { name: 'Time Machine...', icon: 'time', label: <><span className="underline">T</span>ime Machine...</> },
                                ] as Array<{ name: string; icon: string; label: React.ReactNode }>
                              ).map((cam) => (
                                <button
                                  key={cam.name}
                                  onClick={() => {
                                    onEffectAction?.('filter', {
                                      category: 'Camera',
                                      effectName: cam.name,
                                    });
                                    setActiveMenu(null);
                                    setActiveEffectsSubmenu(null);
                                  }}
                                  className="w-full text-left px-2 py-1 hover:bg-[#0078d7] hover:text-white flex items-center gap-2"
                                >
                                  <span className="w-4 h-4 flex items-center justify-center shrink-0">
                                    {cam.icon === 'colorize' && (
                                      <svg viewBox="0 0 16 16" className="w-3.5 h-3.5">
                                        <rect x="2" y="2" width="5.5" height="5.5" fill="#3f3f46" />
                                        <circle cx="4.75" cy="4.75" r="1.2" fill="#ffffff" />
                                        <path d="M9 3.5c1.5 0 2.5 1 2.5 2.5" fill="none" stroke="currentColor" strokeWidth="1.1" />
                                        <path d="M10.5 5.2l1 1.2 1-1.2" fill="none" stroke="currentColor" strokeWidth="1.1" />
                                        <rect x="8.5" y="8.5" width="5.5" height="5.5" fill="#0ea5e9" />
                                        <circle cx="11.25" cy="11.25" r="1.2" fill="#ffffff" />
                                      </svg>
                                    )}
                                    {cam.icon === 'diffuse' && (
                                      <svg viewBox="0 0 16 16" className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="1.1">
                                        <path d="M2 3h11M11 1.5l2 1.5-2 1.5" />
                                        <rect x="2" y="5.5" width="5" height="8" fill="currentColor" stroke="none" />
                                        <circle cx="9" cy="7" r="0.8" fill="currentColor" stroke="none" />
                                        <circle cx="11.5" cy="8.5" r="0.8" fill="currentColor" stroke="none" />
                                        <circle cx="8.5" cy="10.5" r="0.8" fill="currentColor" stroke="none" />
                                        <circle cx="12" cy="12" r="0.8" fill="currentColor" stroke="none" />
                                        <circle cx="10" cy="12.5" r="0.8" fill="currentColor" stroke="none" />
                                      </svg>
                                    )}
                                    {cam.icon === 'photo' && (
                                      <svg viewBox="0 0 16 16" className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="1.1">
                                        <rect x="2.5" y="2.5" width="11" height="11" />
                                        <circle cx="6.5" cy="6.2" r="1.6" />
                                        <path d="M4 12.2c0-1.8 1.2-2.8 2.5-2.8s2.5 1 2.5 2.8" />
                                        <path d="M9 3l4.5 4.5M9 6.5l4.5 4.5M9 10l3.5 3.5" strokeWidth="0.9" />
                                      </svg>
                                    )}
                                    {cam.icon === 'flare' && (
                                      <svg viewBox="0 0 16 16" className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="1.2">
                                        <path d="M2 5.5h2.5l1-1.5h5l1 1.5H14v7.5H2z" />
                                        <circle cx="8" cy="9" r="2.2" />
                                        <circle cx="11.8" cy="7.2" r="0.6" fill="currentColor" stroke="none" />
                                      </svg>
                                    )}
                                    {cam.icon === 'lighting' && (
                                      <svg viewBox="0 0 16 16" className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="1.2">
                                        <path d="M5.5 9.5a3.5 3.5 0 1 1 5 0c-.6.6-.8 1.2-.8 2h-3.4c0-.8-.2-1.4-.8-2z" />
                                        <path d="M6.5 13h3M7 14.5h2" />
                                      </svg>
                                    )}
                                    {cam.icon === 'sepia' && (
                                      <svg viewBox="0 0 16 16" className="w-3.5 h-3.5">
                                        <rect x="2" y="2" width="5.5" height="5.5" fill="#3f3f46" />
                                        <circle cx="4.75" cy="4.75" r="1.2" fill="#ffffff" />
                                        <path d="M9 3.5c1.5 0 2.5 1 2.5 2.5" fill="none" stroke="currentColor" strokeWidth="1.1" />
                                        <path d="M10.5 5.2l1 1.2 1-1.2" fill="none" stroke="currentColor" strokeWidth="1.1" />
                                        <rect x="8.5" y="8.5" width="5.5" height="5.5" fill="#f97316" />
                                        <circle cx="11.25" cy="11.25" r="1.2" fill="#ffffff" />
                                      </svg>
                                    )}
                                    {cam.icon === 'spot' && (
                                      <svg viewBox="0 0 16 16" className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="1.2">
                                        <path d="M2 5.5h2.5l1-1.5h5l1 1.5H14v7.5H2z" />
                                        <circle cx="8" cy="9" r="2.2" />
                                        <circle cx="11.8" cy="7.2" r="0.6" fill="currentColor" stroke="none" />
                                      </svg>
                                    )}
                                    {cam.icon === 'time' && (
                                      <svg viewBox="0 0 16 16" className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="1.2">
                                        <path d="M3.2 6.2A5.5 5.5 0 1 1 2.8 9.8" />
                                        <path d="M2 7.5l1.2-1.8 1.5 1.4" />
                                        <path d="M8.5 5v3.5l2.2 1.2" />
                                      </svg>
                                    )}
                                  </span>
                                  <span className="truncate">{cam.label}</span>
                                </button>
                              ))}
                            </ViewportSubmenu>
                          )}

                          {activeEffectsSubmenu === cat.key && cat.key === 'color_transform' && (
                            <ViewportSubmenu
                              className={`absolute left-full top-0 ml-0.5 w-48 rounded-xs shadow-xl py-1 z-50 border text-[12px] ${
                                isDark
                                  ? 'bg-[#4e5157] border-[#6a6e77] text-zinc-100'
                                  : 'bg-[#f4f4f6] border-[#9a9ea4] text-zinc-900'
                              }`}
                            >
                              {(
                                [
                                  { name: 'Bit Planes...', icon: 'bitplanes', label: <><span className="underline">B</span>it Planes...</> },
                                  { name: 'Halftone...', icon: 'halftone', label: <><span className="underline">H</span>alftone...</> },
                                  { name: 'Psychedelic...', icon: 'psychedelic', label: <><span className="underline">P</span>sychedelic...</> },
                                  { name: 'Solarize...', icon: 'solarize', label: <><span className="underline">S</span>olarize...</> },
                                ] as Array<{ name: string; icon: string; label: React.ReactNode }>
                              ).map((ct) => (
                                <button
                                  key={ct.name}
                                  onClick={() => {
                                    onEffectAction?.('filter', {
                                      category: 'Color Transform',
                                      effectName: ct.name,
                                    });
                                    setActiveMenu(null);
                                    setActiveEffectsSubmenu(null);
                                  }}
                                  className="w-full text-left px-2 py-1 hover:bg-[#0078d7] hover:text-white flex items-center gap-2"
                                >
                                  <span className="w-4 h-4 flex items-center justify-center shrink-0">
                                    {ct.icon === 'bitplanes' && (
                                      <svg viewBox="0 0 16 16" className="w-3.5 h-3.5">
                                        <path d="M2 2h6a6 6 0 0 0 6 6v6H2z" fill="currentColor" opacity="0.85" />
                                        <path d="M2 9h5v5H2z" fill="#ffffff" />
                                        <path d="M2 10.5h5M2 12.5h5M3.5 9v5M5.5 9v5" stroke="currentColor" strokeWidth="0.9" />
                                      </svg>
                                    )}
                                    {ct.icon === 'halftone' && (
                                      <svg viewBox="0 0 16 16" className="w-3.5 h-3.5" fill="currentColor">
                                        <circle cx="8" cy="8" r="2.1" />
                                        <circle cx="8" cy="3.5" r="1.1" />
                                        <circle cx="8" cy="12.5" r="1.1" />
                                        <circle cx="3.5" cy="8" r="1.1" />
                                        <circle cx="12.5" cy="8" r="1.1" />
                                        <circle cx="4.8" cy="4.8" r="0.9" />
                                        <circle cx="11.2" cy="4.8" r="0.9" />
                                        <circle cx="4.8" cy="11.2" r="0.9" />
                                        <circle cx="11.2" cy="11.2" r="0.9" />
                                      </svg>
                                    )}
                                    {ct.icon === 'psychedelic' && (
                                      <svg viewBox="0 0 16 16" className="w-3.5 h-3.5">
                                        <path d="M2 2h6c0 4-3 5-3 12H2z" fill="currentColor" opacity="0.85" />
                                        <rect x="8.5" y="2.5" width="5.5" height="6.5" fill="none" stroke="currentColor" strokeWidth="0.9" strokeDasharray="1.2 1.2" />
                                        <path d="M9 4.5h4M9 6.8h4" stroke="currentColor" strokeWidth="0.9" strokeDasharray="1.2 1.2" />
                                      </svg>
                                    )}
                                    {ct.icon === 'solarize' && (
                                      <svg viewBox="0 0 16 16" className="w-3.5 h-3.5">
                                        <rect x="3" y="2" width="5" height="12" fill="currentColor" opacity="0.88" />
                                        <path d="M8 5a3 3 0 0 0 0 6z" fill="#ffffff" />
                                        <path d="M8 5a3 3 0 0 1 0 6z" fill="currentColor" opacity="0.88" />
                                        <circle cx="8" cy="8" r="3" fill="none" stroke="currentColor" strokeWidth="0.9" />
                                      </svg>
                                    )}
                                  </span>
                                  <span className="truncate">{ct.label}</span>
                                </button>
                              ))}
                            </ViewportSubmenu>
                          )}

                          {activeEffectsSubmenu === cat.key && cat.key === 'correction' && (
                            <ViewportSubmenu
                              className={`absolute left-full top-0 ml-0.5 w-48 rounded-xs shadow-xl py-1 z-50 border text-[12px] ${
                                isDark
                                  ? 'bg-[#4e5157] border-[#6a6e77] text-zinc-100'
                                  : 'bg-[#f4f4f6] border-[#9a9ea4] text-zinc-900'
                              }`}
                            >
                              {(
                                [
                                  {
                                    name: 'Dust and Scratch...',
                                    icon: 'dust',
                                    label: (
                                      <>
                                        Dust and <span className="underline">S</span>cratch...
                                      </>
                                    ),
                                  },
                                  {
                                    name: 'Tune Sharpen...',
                                    icon: 'tunesharpen',
                                    label: (
                                      <>
                                        <span className="underline">T</span>une Sharpen...
                                      </>
                                    ),
                                  },
                                ] as Array<{ name: string; icon: string; label: React.ReactNode }>
                              ).map((corr) => (
                                <button
                                  key={corr.name}
                                  onClick={() => {
                                    onEffectAction?.('filter', {
                                      category: 'Correction',
                                      effectName: corr.name,
                                    });
                                    setActiveMenu(null);
                                    setActiveEffectsSubmenu(null);
                                  }}
                                  className="w-full text-left px-2 py-1 hover:bg-[#0078d7] hover:text-white flex items-center gap-2"
                                >
                                  <span className="w-4 h-4 flex items-center justify-center shrink-0">
                                    {corr.icon === 'dust' && (
                                      <svg viewBox="0 0 16 16" className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="1.1">
                                        <rect x="2" y="2" width="12" height="12" />
                                        <circle cx="4.2" cy="4.2" r="0.6" fill="currentColor" stroke="none" />
                                        <circle cx="6" cy="4.8" r="0.6" fill="currentColor" stroke="none" />
                                        <circle cx="4.5" cy="6.6" r="0.6" fill="currentColor" stroke="none" />
                                        <circle cx="6.2" cy="8" r="0.6" fill="currentColor" stroke="none" />
                                        <circle cx="4.8" cy="9.4" r="0.6" fill="currentColor" stroke="none" />
                                        <path d="M8.5 13c0-4 2.2-6 4.8-6" />
                                        <path d="M10.8 13c0-2.5 1.2-3.8 2.6-3.8" />
                                      </svg>
                                    )}
                                    {corr.icon === 'tunesharpen' && (
                                      <svg viewBox="0 0 16 16" className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="1.1">
                                        <rect x="2" y="2" width="12" height="12" />
                                        <polygon points="4.2,8.8 6.4,4.2 8.6,8.8" />
                                        <path d="M3.5 11.5h9" />
                                        <path d="M6 10.2v2.6" strokeWidth="1.4" />
                                      </svg>
                                    )}
                                  </span>
                                  <span className="truncate">{corr.label}</span>
                                </button>
                              ))}
                            </ViewportSubmenu>
                          )}

                          {activeEffectsSubmenu === cat.key && cat.key === 'creative' && (
                            <ViewportSubmenu
                              className={`absolute left-full top-0 ml-0.5 w-52 rounded-xs shadow-xl py-1 z-50 border text-[12px] ${
                                isDark
                                  ? 'bg-[#4e5157] border-[#6a6e77] text-zinc-100'
                                  : 'bg-[#f4f4f6] border-[#9a9ea4] text-zinc-900'
                              }`}
                            >
                              {(
                                [
                                  { name: 'Art Style...', icon: 'artstyle', label: <>Art Style...</> },
                                  { name: 'Crystalize...', icon: 'crystalize', label: <>Cr<span className="underline">y</span>stalize...</> },
                                  { name: 'Fabric...', icon: 'fabric', label: <><span className="underline">F</span>abric...</> },
                                  { name: 'Frame...', icon: 'frame', label: <>F<span className="underline">r</span>ame...</> },
                                  { name: 'Glass Block...', icon: 'glassblock', label: <><span className="underline">G</span>lass Block...</> },
                                  { name: 'Mosaic...', icon: 'mosaic', label: <><span className="underline">M</span>osaic...</> },
                                  { name: 'Scatter...', icon: 'scatter', label: <><span className="underline">S</span>catter...</> },
                                  { name: 'Smoked Glass...', icon: 'smokedglass', label: <>Sm<span className="underline">o</span>ked Glass...</> },
                                  { name: 'Stained Glass...', icon: 'stainedglass', label: <>S<span className="underline">t</span>ained Glass...</> },
                                  { name: 'Vignette...', icon: 'vignette', label: <><span className="underline">V</span>ignette...</> },
                                  { name: 'Vortex...', icon: 'vortex', label: <>Vorte<span className="underline">x</span>...</> },
                                ] as Array<{ name: string; icon: string; label: React.ReactNode }>
                              ).map((cr) => (
                                <button
                                  key={cr.name}
                                  onClick={() => {
                                    onEffectAction?.('filter', {
                                      category: 'Creative',
                                      effectName: cr.name,
                                    });
                                    setActiveMenu(null);
                                    setActiveEffectsSubmenu(null);
                                  }}
                                  className="w-full text-left px-2 py-1 hover:bg-[#0078d7] hover:text-white flex items-center gap-2"
                                >
                                  <span className="w-4 h-4 flex items-center justify-center shrink-0">
                                    {cr.icon === 'artstyle' && (
                                      <svg viewBox="0 0 16 16" className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="1.1">
                                        <path d="M3.5 8L12.5 3.5M3.5 8h9M3.5 8l9 4.5" />
                                        <circle cx="3.2" cy="8" r="1.4" fill="currentColor" stroke="none" />
                                        <circle cx="12.5" cy="3.5" r="1.4" fill="currentColor" stroke="none" />
                                        <circle cx="12.5" cy="8" r="1.4" fill="currentColor" stroke="none" />
                                        <circle cx="12.5" cy="12.5" r="1.4" fill="currentColor" stroke="none" />
                                      </svg>
                                    )}
                                    {cr.icon === 'crystalize' && (
                                      <svg viewBox="0 0 16 16" className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="1.1">
                                        <polygon points="4,3 12,3 14.5,6 8,14 1.5,6" />
                                        <path d="M1.5 6h13M4 3l2 3 2 8 2-8 2-3" />
                                      </svg>
                                    )}
                                    {cr.icon === 'fabric' && (
                                      <svg viewBox="0 0 16 16" className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="1.2">
                                        <path d="M2.5 12.5C4.5 6 7 10 13 3.5" />
                                        <path d="M3 10C6.5 3 9 11 13.5 5.5" />
                                      </svg>
                                    )}
                                    {cr.icon === 'frame' && (
                                      <svg viewBox="0 0 16 16" className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="1.1">
                                        <path d="M2.5 3.5l2-.8 2 .7 2-.8 2.5.9 2-.7v2.5l-.7 2 .8 2-.9 2.7-2.2.5-2-.7-2.2.8-2.3-.7-2.2.6V10l.7-2-.7-2z" />
                                      </svg>
                                    )}
                                    {cr.icon === 'glassblock' && (
                                      <svg viewBox="0 0 16 16" className="w-3.5 h-3.5">
                                        <rect x="2" y="2" width="12" height="12" fill="currentColor" opacity="0.88" />
                                        <circle cx="6.2" cy="6.2" r="4.2" fill="#ffffff" />
                                      </svg>
                                    )}
                                    {cr.icon === 'mosaic' && (
                                      <svg viewBox="0 0 16 16" className="w-3.5 h-3.5">
                                        <rect x="2" y="2" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="1" />
                                        <rect x="3" y="3" width="2.7" height="2.7" fill="#3f3f46" />
                                        <rect x="6.6" y="3" width="2.7" height="2.7" fill="#0ea5e9" />
                                        <rect x="10.2" y="3" width="2.7" height="2.7" fill="#ef4444" />
                                        <rect x="3" y="6.6" width="2.7" height="2.7" fill="#22c55e" />
                                        <rect x="6.6" y="6.6" width="2.7" height="2.7" fill="#a855f7" />
                                        <rect x="10.2" y="6.6" width="2.7" height="2.7" fill="#eab308" />
                                        <rect x="3" y="10.2" width="2.7" height="2.7" fill="#ef4444" />
                                        <rect x="6.6" y="10.2" width="2.7" height="2.7" fill="#22c55e" />
                                        <rect x="10.2" y="10.2" width="2.7" height="2.7" fill="#3b82f6" />
                                      </svg>
                                    )}
                                    {cr.icon === 'scatter' && (
                                      <svg viewBox="0 0 16 16" className="w-3.5 h-3.5">
                                        <rect x="2.5" y="6" width="2" height="2" fill="currentColor" />
                                        <rect x="2.5" y="10.5" width="2" height="2" fill="currentColor" />
                                        <rect x="6.5" y="4.5" width="2" height="2" fill="none" stroke="currentColor" strokeWidth="0.9" />
                                        <rect x="8.5" y="8" width="2" height="2" fill="currentColor" />
                                        <rect x="11.5" y="2.5" width="2" height="2" fill="currentColor" />
                                        <rect x="11" y="11" width="2" height="2" fill="none" stroke="currentColor" strokeWidth="0.9" />
                                      </svg>
                                    )}
                                    {cr.icon === 'smokedglass' && (
                                      <svg viewBox="0 0 16 16" className="w-3.5 h-3.5">
                                        <rect x="2.5" y="2.5" width="11" height="11" fill="none" stroke="currentColor" strokeWidth="1.2" />
                                        <path d="M5 13.5C7 8 9 6 13.5 5v8.5z" fill="currentColor" opacity="0.85" />
                                      </svg>
                                    )}
                                    {cr.icon === 'stainedglass' && (
                                      <svg viewBox="0 0 16 16" className="w-3.5 h-3.5">
                                        <polygon points="2,2 10,2 6.5,6.5 2,5" fill="#0ea5e9" />
                                        <polygon points="10,2 14,2 14,7.5 6.5,6.5" fill="#27272a" />
                                        <polygon points="2,5 6.5,6.5 5,11 2,12" fill="#16a34a" />
                                        <polygon points="6.5,6.5 14,7.5 14,14 8,14 5,11" fill="#ef4444" />
                                        <polygon points="2,12 5,11 8,14 2,14" fill="#f97316" />
                                      </svg>
                                    )}
                                    {cr.icon === 'vignette' && (
                                      <svg viewBox="0 0 16 16" className="w-3.5 h-3.5">
                                        <rect x="2" y="2" width="12" height="12" fill="currentColor" opacity="0.88" />
                                        <circle cx="8" cy="8" r="4.2" fill="#ffffff" />
                                      </svg>
                                    )}
                                    {cr.icon === 'vortex' && (
                                      <svg viewBox="0 0 16 16" className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="1.2">
                                        <circle cx="8" cy="8" r="2.2" fill="currentColor" />
                                        <path d="M8 2.5c2 0 3 1.5 2.5 3.5M13.5 8c0 2-1.5 3-3.5 2.5M8 13.5c-2 0-3-1.5-2.5-3.5M2.5 8c0-2 1.5-3 3.5-2.5" />
                                      </svg>
                                    )}
                                  </span>
                                  <span className="truncate">{cr.label}</span>
                                </button>
                              ))}
                            </ViewportSubmenu>
                          )}

                          {activeEffectsSubmenu === cat.key && cat.key === 'custom' && (
                            <ViewportSubmenu
                              className={`absolute left-full top-0 ml-0.5 w-48 rounded-xs shadow-xl py-1 z-50 border text-[12px] ${
                                isDark
                                  ? 'bg-[#4e5157] border-[#6a6e77] text-zinc-100'
                                  : 'bg-[#f4f4f6] border-[#9a9ea4] text-zinc-900'
                              }`}
                            >
                              {(
                                [
                                  {
                                    name: 'Band Pass...',
                                    icon: 'bandpass',
                                    label: (
                                      <>
                                        Band <span className="underline">P</span>ass...
                                      </>
                                    ),
                                  },
                                  {
                                    name: 'Bump Map...',
                                    icon: 'bumpmap',
                                    label: (
                                      <>
                                        <span className="underline">B</span>ump Map...
                                      </>
                                    ),
                                  },
                                  {
                                    name: 'User Defined...',
                                    icon: 'userdefined',
                                    label: (
                                      <>
                                        <span className="underline">U</span>ser Defined...
                                      </>
                                    ),
                                  },
                                ] as Array<{ name: string; icon: string; label: React.ReactNode }>
                              ).map((cu) => (
                                <button
                                  key={cu.name}
                                  onClick={() => {
                                    onEffectAction?.('filter', {
                                      category: 'Custom',
                                      effectName: cu.name,
                                    });
                                    setActiveMenu(null);
                                    setActiveEffectsSubmenu(null);
                                  }}
                                  className="w-full text-left px-2 py-1 hover:bg-[#0078d7] hover:text-white flex items-center gap-2"
                                >
                                  <span className="w-4 h-4 flex items-center justify-center shrink-0">
                                    {cu.icon === 'bandpass' && (
                                      <svg viewBox="0 0 16 16" className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="1.2">
                                        <path d="M2.5 2v12M5.5 2v12M8.5 2v12M11.5 2v12" strokeOpacity="0.45" strokeWidth="0.9" />
                                        <path d="M2.5 2.5v3.5M2.5 10v3.5" strokeWidth="1.4" />
                                        <circle cx="8" cy="8" r="4.3" />
                                      </svg>
                                    )}
                                    {cu.icon === 'bumpmap' && (
                                      <svg viewBox="0 0 16 16" className="w-3.5 h-3.5">
                                        <path d="M2 3l3 2.5L8 3v3.5L5 9 2 6.5z" fill="currentColor" opacity="0.88" />
                                        <path d="M8 3l3 2.5L14 3v3.5L11 9 8 6.5z" fill="currentColor" opacity="0.7" />
                                        <path d="M5 8.5l3 2.5 3-2.5V12l-3 2.5L5 12z" fill="currentColor" opacity="0.88" />
                                      </svg>
                                    )}
                                    {cu.icon === 'userdefined' && (
                                      <svg viewBox="0 0 16 16" className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="1">
                                        <rect x="2" y="2" width="3" height="3" />
                                        <rect x="6.5" y="2" width="3" height="3" />
                                        <path d="M11 2h3v3h-3" />
                                        <rect x="2" y="6.5" width="3" height="3" />
                                        <rect x="6.5" y="6.5" width="3" height="3" />
                                        <path d="M11 6.5h3v3h-3" />
                                        <path d="M2 11h3v3H2" />
                                        <path d="M6.5 11h3v3h-3" />
                                        <path d="M11 11h3v3" />
                                      </svg>
                                    )}
                                  </span>
                                  <span className="truncate">{cu.label}</span>
                                </button>
                              ))}
                            </ViewportSubmenu>
                          )}

                          {activeEffectsSubmenu === cat.key && cat.key === 'distort' && (
                            <ViewportSubmenu
                              className={`absolute left-full bottom-0 ml-0.5 w-52 rounded-xs shadow-xl py-1 z-50 border text-[12px] ${
                                isDark
                                  ? 'bg-[#4e5157] border-[#6a6e77] text-zinc-100'
                                  : 'bg-[#f4f4f6] border-[#9a9ea4] text-zinc-900'
                              }`}
                            >
                              {(
                                [
                                  { name: 'Blocks...', icon: 'blocks', label: <><span className="underline">B</span>locks...</> },
                                  { name: 'Displace...', icon: 'displace', label: <><span className="underline">D</span>isplace...</> },
                                  { name: 'Mesh Warp...', icon: 'meshwarp', label: <><span className="underline">M</span>esh Warp...</> },
                                  { name: 'Offset...', icon: 'offset', label: <><span className="underline">O</span>ffset...</> },
                                  { name: 'Pixelate...', icon: 'pixelate', label: <><span className="underline">P</span>ixelate...</> },
                                  { name: 'Ripple...', icon: 'ripple', label: <><span className="underline">R</span>ipple...</> },
                                  { name: 'Shear...', icon: 'shear', label: <><span className="underline">S</span>hear...</> },
                                  { name: 'Swirl...', icon: 'swirl', label: <>Sw<span className="underline">i</span>rl...</> },
                                  { name: 'Tile...', icon: 'tile', label: <><span className="underline">T</span>ile...</> },
                                  { name: 'Wet Paint...', icon: 'wetpaint', label: <><span className="underline">W</span>et Paint...</> },
                                  { name: 'Whirlpool...', icon: 'whirlpool', label: <>W<span className="underline">h</span>irlpool...</> },
                                  { name: 'Wind...', icon: 'wind', label: <>Wi<span className="underline">n</span>d...</> },
                                ] as Array<{ name: string; icon: string; label: React.ReactNode }>
                              ).map((di) => (
                                <button
                                  key={di.name}
                                  onClick={() => {
                                    onEffectAction?.('filter', {
                                      category: 'Distort',
                                      effectName: di.name,
                                    });
                                    setActiveMenu(null);
                                    setActiveEffectsSubmenu(null);
                                  }}
                                  className="w-full text-left px-2 py-1 hover:bg-[#0078d7] hover:text-white flex items-center gap-2"
                                >
                                  <span className="w-4 h-4 flex items-center justify-center shrink-0">
                                    {di.icon === 'blocks' && (
                                      <svg viewBox="0 0 16 16" className="w-3.5 h-3.5" fill="currentColor">
                                        <rect x="2" y="2" width="4" height="4" transform="rotate(-12 4 4)" />
                                        <rect x="9" y="2.5" width="4" height="4" transform="rotate(15 11 4.5)" />
                                        <rect x="5" y="7" width="4" height="4" transform="rotate(20 7 9)" />
                                        <rect x="10" y="9.5" width="4" height="4" transform="rotate(-15 12 11.5)" />
                                        <rect x="2" y="10.5" width="3.5" height="3.5" />
                                      </svg>
                                    )}
                                    {di.icon === 'displace' && (
                                      <svg viewBox="0 0 16 16" className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="1.1">
                                        <path d="M2.5 2.5v11h11v-3h-8v-8z" />
                                        <rect x="8.5" y="2.5" width="4.5" height="4.5" />
                                        <path d="M5 4.8h2.5M10.8 10V7.8" />
                                      </svg>
                                    )}
                                    {di.icon === 'meshwarp' && (
                                      <svg viewBox="0 0 16 16" className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="1.1">
                                        <path d="M2.5 5.5c3.5-1.5 7.5 1.5 11 0M2.5 10.5c3.5-1.5 7.5 1.5 11 0" />
                                        <path d="M5.5 2.5c1.5 3.5-1.5 7.5 0 11M10.5 2.5c1.5 3.5-1.5 7.5 0 11" />
                                        <circle cx="5.5" cy="5.5" r="1.1" fill="#fff" />
                                        <circle cx="10.5" cy="10.5" r="1.1" fill="#fff" />
                                      </svg>
                                    )}
                                    {di.icon === 'offset' && (
                                      <svg viewBox="0 0 16 16" className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="1.1">
                                        <path d="M4.5 2v10.5H15" />
                                        <path d="M4.5 5.5h5v5" />
                                        <path d="M8.3 9.3l1.2 1.4 1.2-1.4" />
                                      </svg>
                                    )}
                                    {di.icon === 'pixelate' && (
                                      <svg viewBox="0 0 16 16" className="w-3.5 h-3.5">
                                        <circle cx="4.8" cy="4.8" r="2.8" fill="currentColor" />
                                        <path d="M3.5 9.5c0 2 1.2 3 3 3" fill="none" stroke="currentColor" strokeWidth="1.1" />
                                        <path d="M9.5 7.5h4v4h-4z" fill="currentColor" />
                                        <rect x="8.5" y="8.5" width="6" height="2" fill="currentColor" />
                                        <rect x="10.5" y="6.5" width="2" height="6" fill="currentColor" />
                                      </svg>
                                    )}
                                    {di.icon === 'ripple' && (
                                      <svg viewBox="0 0 16 16" className="w-3.5 h-3.5" fill="currentColor">
                                        <path d="M2 2h12v4l-2 3-2-3-2 3-2-3-2 3-2-3z" opacity="0.88" />
                                        <path d="M2 14h12v-4l-2-3-2 3-2-3-2 3-2-3-2 3z" opacity="0.5" />
                                      </svg>
                                    )}
                                    {di.icon === 'shear' && (
                                      <svg viewBox="0 0 16 16" className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="1.1">
                                        <polygon points="2.5,2.5 11.5,5 13.5,13.5 4.5,11" />
                                        <path d="M5 4.5c5 2-1 5 6 7" />
                                        <circle cx="6.2" cy="5.8" r="1" fill="#fff" />
                                        <circle cx="9.8" cy="10.2" r="1" fill="#fff" />
                                      </svg>
                                    )}
                                    {di.icon === 'swirl' && (
                                      <svg viewBox="0 0 16 16" className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="1.2">
                                        <path d="M8 8a1 1 0 0 1 1 1 2 2 0 0 1-2 2 3 3 0 0 1-3-3 4 4 0 0 1 4-4 5 5 0 0 1 5 5 5.5 5.5 0 0 1-5.5 5.5" />
                                      </svg>
                                    )}
                                    {di.icon === 'tile' && (
                                      <svg viewBox="0 0 16 16" className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="1">
                                        <rect x="2" y="2" width="4.5" height="4.5" />
                                        <path d="M7.5 3.5c2 0 3.2 1.2 3.2 3.2" />
                                        <rect x="2.5" y="9" width="11" height="4.5" />
                                        <path d="M5.2 9v4.5M8 9v4.5M10.8 9v4.5M2.5 11.2h11" />
                                      </svg>
                                    )}
                                    {di.icon === 'wetpaint' && (
                                      <svg viewBox="0 0 16 16" className="w-3.5 h-3.5" fill="currentColor">
                                        <path d="M2 5h1.5v5h1.5V4h1.5v7h1.5V6h1.5v4h1.5V3.5h1.5V14H2z" />
                                      </svg>
                                    )}
                                    {di.icon === 'whirlpool' && (
                                      <svg viewBox="0 0 16 16" className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="1.2">
                                        <ellipse cx="8" cy="3.8" rx="5.5" ry="1.5" />
                                        <ellipse cx="8" cy="6.8" rx="4" ry="1.1" />
                                        <ellipse cx="8" cy="9.6" rx="2.6" ry="0.9" />
                                        <ellipse cx="8" cy="12.2" rx="1.2" ry="0.6" />
                                      </svg>
                                    )}
                                    {di.icon === 'wind' && (
                                      <svg viewBox="0 0 16 16" className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="1.2">
                                        <path d="M2 4.8h7.5a1.5 1.5 0 1 0-1.5-1.5" />
                                        <path d="M2 8h10a1.5 1.5 0 1 1-1.5 1.5" />
                                        <path d="M2 11.2h5.5a1.5 1.5 0 1 1-1.5 1.5" />
                                      </svg>
                                    )}
                                  </span>
                                  <span className="truncate">{di.label}</span>
                                </button>
                              ))}
                            </ViewportSubmenu>
                          )}

                          {activeEffectsSubmenu === cat.key && cat.key === 'noise' && (
                            <ViewportSubmenu
                              className={`absolute left-full bottom-0 ml-0.5 w-52 rounded-xs shadow-xl py-1 z-50 border text-[12px] ${
                                isDark
                                  ? 'bg-[#4e5157] border-[#6a6e77] text-zinc-100'
                                  : 'bg-[#f4f4f6] border-[#9a9ea4] text-zinc-900'
                              }`}
                            >
                              {(
                                [
                                  {
                                    name: 'Tune Noise...',
                                    icon: 'tunen',
                                    label: (
                                      <>
                                        <span className="underline">T</span>une Noise...
                                      </>
                                    ),
                                    dividerAfter: true,
                                  },
                                  {
                                    name: 'Add Noise...',
                                    icon: 'addn',
                                    label: (
                                      <>
                                        <span className="underline">A</span>dd Noise...
                                      </>
                                    ),
                                  },
                                  {
                                    name: '3-D Stereo Noise...',
                                    icon: 'stereo',
                                    label: (
                                      <>
                                        <span className="underline">3</span>-D Stereo Noise...
                                      </>
                                    ),
                                  },
                                  {
                                    name: 'Maximum...',
                                    icon: 'max',
                                    label: (
                                      <>
                                        <span className="underline">M</span>aximum...
                                      </>
                                    ),
                                  },
                                  {
                                    name: 'Median...',
                                    icon: 'med',
                                    label: (
                                      <>
                                        M<span className="underline">e</span>dian...
                                      </>
                                    ),
                                  },
                                  {
                                    name: 'Minimum...',
                                    icon: 'min',
                                    label: (
                                      <>
                                        M<span className="underline">i</span>nimum...
                                      </>
                                    ),
                                  },
                                  {
                                    name: 'Remove Moiré...',
                                    icon: 'remm',
                                    label: (
                                      <>
                                        <span className="underline">R</span>emove Moiré...
                                      </>
                                    ),
                                  },
                                  {
                                    name: 'Remove Noise...',
                                    icon: 'remn',
                                    label: (
                                      <>
                                        Remove <span className="underline">N</span>oise...
                                      </>
                                    ),
                                  },
                                ] as Array<{ name: string; icon: string; label: React.ReactNode; dividerAfter?: boolean }>
                              ).map((no) => (
                                <React.Fragment key={no.name}>
                                  <button
                                    onClick={() => {
                                      onEffectAction?.('filter', {
                                        category: 'Noise',
                                        effectName: no.name,
                                      });
                                      setActiveMenu(null);
                                      setActiveEffectsSubmenu(null);
                                    }}
                                    className="w-full text-left px-2 py-1 hover:bg-[#0078d7] hover:text-white flex items-center gap-2"
                                  >
                                    <span className="w-4 h-4 flex items-center justify-center shrink-0">
                                      {no.icon === 'tunen' && (
                                        <svg viewBox="0 0 16 16" className="w-3.5 h-3.5">
                                          <rect x="2" y="2" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="1" strokeDasharray="1.2 1.2" />
                                          <circle cx="4.5" cy="4.5" r="0.8" fill="currentColor" />
                                          <circle cx="4.5" cy="8.5" r="0.8" fill="currentColor" />
                                          <circle cx="4.5" cy="11.5" r="0.8" fill="currentColor" />
                                          <path d="M9.5 3.5v9M7.8 5.2L9.5 3.5l1.7 1.7M7.8 10.8l1.7 1.7 1.7-1.7" fill="none" stroke="currentColor" strokeWidth="1.2" />
                                        </svg>
                                      )}
                                      {no.icon === 'addn' && (
                                        <svg viewBox="0 0 16 16" className="w-3.5 h-3.5">
                                          <circle cx="3.5" cy="4.5" r="0.8" fill="currentColor" />
                                          <circle cx="6" cy="7" r="0.8" fill="currentColor" />
                                          <circle cx="4" cy="10" r="0.8" fill="currentColor" />
                                          <circle cx="7.5" cy="11.5" r="0.8" fill="currentColor" />
                                          <circle cx="3.5" cy="13" r="0.8" fill="currentColor" />
                                          <circle cx="11" cy="12" r="0.8" fill="currentColor" />
                                          <rect x="9" y="2" width="5.5" height="5.5" rx="0.8" fill="#16a34a" />
                                          <path d="M11.75 3.2v3.1M10.2 4.75h3.1" stroke="#ffffff" strokeWidth="1.2" />
                                        </svg>
                                      )}
                                      {no.icon === 'stereo' && (
                                        <svg viewBox="0 0 16 16" className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="1.1">
                                          <path d="M2 6.5h2.5L8.5 3.5v9L4.5 9.5H2z" />
                                          <path d="M10.5 5.2c1.2 1.5 1.2 4.1 0 5.6M12.3 3.5c1.9 2.4 1.9 6.6 0 9" />
                                        </svg>
                                      )}
                                      {no.icon === 'max' && (
                                        <svg viewBox="0 0 16 16" className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="1.3">
                                          <path d="M2 4h5M2 8h3.5M2 12h2.5" />
                                          <path d="M14 4H9m1.5-1.5L9 4l1.5 1.5" strokeWidth="1.1" />
                                        </svg>
                                      )}
                                      {no.icon === 'med' && (
                                        <svg viewBox="0 0 16 16" className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="1.3">
                                          <path d="M2 4h5M2 8h3.5M2 12h2.5" />
                                          <path d="M14 8H8m1.5-1.5L8 8l1.5 1.5" strokeWidth="1.1" />
                                        </svg>
                                      )}
                                      {no.icon === 'min' && (
                                        <svg viewBox="0 0 16 16" className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="1.3">
                                          <path d="M2 4h5M2 8h3.5M2 12h2.5" />
                                          <path d="M14 12H7m1.5-1.5L7 12l1.5 1.5" strokeWidth="1.1" />
                                        </svg>
                                      )}
                                      {(no.icon === 'remm' || no.icon === 'remn') && (
                                        <svg viewBox="0 0 16 16" className="w-3.5 h-3.5">
                                          <circle cx="3.5" cy="4.5" r="0.8" fill="currentColor" />
                                          <circle cx="6" cy="7" r="0.8" fill="currentColor" />
                                          <circle cx="4" cy="10" r="0.8" fill="currentColor" />
                                          <circle cx="7.5" cy="11.5" r="0.8" fill="currentColor" />
                                          <circle cx="3.5" cy="13" r="0.8" fill="currentColor" />
                                          <circle cx="11" cy="12" r="0.8" fill="currentColor" />
                                          <circle cx="11.75" cy="4.75" r="2.8" fill="#dc2626" />
                                          <path d="M10.2 4.75h3.1" stroke="#ffffff" strokeWidth="1.3" />
                                        </svg>
                                      )}
                                    </span>
                                    <span className="truncate">{no.label}</span>
                                  </button>
                                  {no.dividerAfter && (
                                    <div className={`h-px my-1 ${isDark ? 'bg-zinc-600' : 'bg-[#d4d6da]'}`} />
                                  )}
                                </React.Fragment>
                              ))}
                            </ViewportSubmenu>
                          )}

                          {activeEffectsSubmenu === cat.key && cat.key === 'sharpen' && (
                            <ViewportSubmenu
                              className={`absolute left-full bottom-0 ml-0.5 w-52 rounded-xs shadow-xl py-1 z-50 border text-[12px] ${
                                isDark
                                  ? 'bg-[#4e5157] border-[#6a6e77] text-zinc-100'
                                  : 'bg-[#f4f4f6] border-[#9a9ea4] text-zinc-900'
                              }`}
                            >
                              {(
                                [
                                  {
                                    name: 'Adaptive Unsharp...',
                                    icon: 'adaptive',
                                    label: (
                                      <>
                                        <span className="underline">A</span>daptive Unsharp...
                                      </>
                                    ),
                                  },
                                  {
                                    name: 'Directional Sharpen...',
                                    icon: 'directional',
                                    label: (
                                      <>
                                        <span className="underline">D</span>irectional Sharpen...
                                      </>
                                    ),
                                  },
                                  {
                                    name: 'High Pass...',
                                    icon: 'highpass',
                                    label: (
                                      <>
                                        <span className="underline">H</span>igh Pass...
                                      </>
                                    ),
                                  },
                                  {
                                    name: 'Sharpen...',
                                    icon: 'sharpen',
                                    label: (
                                      <>
                                        <span className="underline">S</span>harpen...
                                      </>
                                    ),
                                  },
                                  {
                                    name: 'Unsharp Mask...',
                                    icon: 'unsharp',
                                    label: (
                                      <>
                                        <span className="underline">U</span>nsharp Mask...
                                      </>
                                    ),
                                  },
                                ] as Array<{ name: string; icon: string; label: React.ReactNode }>
                              ).map((sh) => (
                                <button
                                  key={sh.name}
                                  onClick={() => {
                                    onEffectAction?.('filter', {
                                      category: 'Sharpen',
                                      effectName: sh.name,
                                    });
                                    setActiveMenu(null);
                                    setActiveEffectsSubmenu(null);
                                  }}
                                  className="w-full text-left px-2 py-1 hover:bg-[#0078d7] hover:text-white flex items-center gap-2"
                                >
                                  <span className="w-4 h-4 flex items-center justify-center shrink-0">
                                    {sh.icon === 'adaptive' && (
                                      <svg viewBox="0 0 16 16" className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="1.1">
                                        <path d="M2.5 11.5C3.5 7 7 8 10 2.5M4.5 13c1-4 4-3 7-8.5" />
                                        <path d="M12.5 2v5M11.3 3.2L12.5 2l1.2 1.2M11.3 5.8L12.5 7l1.2-1.2" />
                                        <path d="M8.5 8.5l3.5 3.5" strokeWidth="2.2" />
                                      </svg>
                                    )}
                                    {sh.icon === 'directional' && (
                                      <svg viewBox="0 0 16 16" className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="1.1">
                                        <path d="M2.5 11.5C3.5 7 7 8 10 2.5M4.5 13c1-4 4-3 7-8.5" />
                                        <path d="M5.5 13h5M6.7 11.8L5.5 13l1.2 1.2M9.3 11.8L10.5 13l-1.2 1.2" />
                                        <path d="M8.5 8.5l3.5 3.5" strokeWidth="2.2" />
                                      </svg>
                                    )}
                                    {sh.icon === 'highpass' && (
                                      <svg viewBox="0 0 16 16" className="w-3.5 h-3.5">
                                        <path d="M2 2h8v7.5c-1.5-1.5-3 1.5-4.5 0S3.5 11 2 9.5z" fill="currentColor" opacity="0.88" />
                                        <path d="M2 12c1.5-1.2 2.5 1 4 0s2.5 1 4 0" fill="none" stroke="currentColor" strokeWidth="0.9" />
                                        <path d="M12.5 14V2.5M11 4.2L12.5 2.5 14 4.2" fill="none" stroke="currentColor" strokeWidth="1.2" />
                                      </svg>
                                    )}
                                    {sh.icon === 'sharpen' && (
                                      <svg viewBox="0 0 16 16" className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="1.1">
                                        <path d="M2.5 11.5C3.5 7 7 8 10 2.5M4.5 13c1-4 4-3 7-8.5" />
                                        <path d="M8.5 8.5l3.5 3.5" strokeWidth="2.2" />
                                      </svg>
                                    )}
                                    {sh.icon === 'unsharp' && (
                                      <svg viewBox="0 0 16 16" className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="1.1">
                                        <path d="M2 8.5C3 4 6.5 5 9 1.5M3 10.5c1-4 4.2-3 6.8-7.5M5 12.5c1-4 4-3 7-8.5" />
                                        <path d="M8.5 8.5l3.5 3.5" strokeWidth="2.2" />
                                      </svg>
                                    )}
                                  </span>
                                  <span className="truncate">{sh.label}</span>
                                </button>
                              ))}
                            </ViewportSubmenu>
                          )}

                          {activeEffectsSubmenu === cat.key && cat.key === 'texture' && (
                            <ViewportSubmenu
                              className={`absolute left-full bottom-0 ml-0.5 w-52 rounded-xs shadow-xl py-1 z-50 border text-[12px] ${
                                isDark
                                  ? 'bg-[#4e5157] border-[#6a6e77] text-zinc-100'
                                  : 'bg-[#f4f4f6] border-[#9a9ea4] text-zinc-900'
                              }`}
                            >
                              {(
                                [
                                  { name: 'Brick Wall...', icon: 'brick', label: <><span className="underline">B</span>rick Wall...</> },
                                  { name: 'Bubbles...', icon: 'bubbles', label: <>Bubb<span className="underline">l</span>es...</> },
                                  { name: 'Canvas...', icon: 'canvas', label: <><span className="underline">C</span>anvas...</> },
                                  { name: 'Cobblestone...', icon: 'cobble', label: <>C<span className="underline">o</span>bblestone...</> },
                                  { name: 'Elephant Skin...', icon: 'elephant', label: <><span className="underline">E</span>lephant Skin...</> },
                                  { name: 'Etching...', icon: 'etching', label: <>E<span className="underline">t</span>ching...</> },
                                  { name: 'Plastic...', icon: 'plastic', label: <><span className="underline">P</span>lastic...</> },
                                  { name: 'Plaster Wall...', icon: 'plaster', label: <>Plaster <span className="underline">W</span>all...</> },
                                  { name: 'Relief Sculpture...', icon: 'relief', label: <><span className="underline">R</span>elief Sculpture...</> },
                                  { name: 'Screen Door...', icon: 'screendoor', label: <><span className="underline">S</span>creen Door...</> },
                                  { name: 'Stone...', icon: 'stone', label: <>S<span className="underline">t</span>one...</> },
                                  { name: 'Underpainting...', icon: 'underpaint', label: <><span className="underline">U</span>nderpainting...</> },
                                ] as Array<{ name: string; icon: string; label: React.ReactNode }>
                              ).map((tx) => (
                                <button
                                  key={tx.name}
                                  onClick={() => {
                                    onEffectAction?.('filter', {
                                      category: 'Texture',
                                      effectName: tx.name,
                                    });
                                    setActiveMenu(null);
                                    setActiveEffectsSubmenu(null);
                                  }}
                                  className="w-full text-left px-2 py-1 hover:bg-[#0078d7] hover:text-white flex items-center gap-2"
                                >
                                  <span className="w-4 h-4 flex items-center justify-center shrink-0">
                                    {tx.icon === 'brick' && (
                                      <svg viewBox="0 0 16 16" className="w-3.5 h-3.5" fill="currentColor">
                                        <rect x="2" y="2" width="5.5" height="2.5" />
                                        <rect x="8.5" y="2" width="5.5" height="2.5" />
                                        <rect x="2" y="5.5" width="2.5" height="2.5" />
                                        <rect x="5.5" y="5.5" width="5" height="2.5" />
                                        <rect x="11.5" y="5.5" width="2.5" height="2.5" />
                                        <rect x="2" y="9" width="5.5" height="2.5" />
                                        <rect x="8.5" y="9" width="5.5" height="2.5" />
                                        <rect x="2" y="12.5" width="2.5" height="1.8" />
                                        <rect x="5.5" y="12.5" width="5" height="1.8" />
                                        <rect x="11.5" y="12.5" width="2.5" height="1.8" />
                                      </svg>
                                    )}
                                    {tx.icon === 'bubbles' && (
                                      <svg viewBox="0 0 16 16" className="w-3.5 h-3.5">
                                        <rect x="2" y="2" width="12" height="12" fill="currentColor" opacity="0.88" />
                                        <circle cx="8" cy="8" r="5" fill="#ffffff" />
                                        <path d="M5 7c0-2 2-3.5 4-3.5-1.5 1-2 2.5-1.5 4.2.5 1.5 2 2 3.2 1.8C9.8 11.2 7 11 5 7z" fill="currentColor" opacity="0.88" />
                                      </svg>
                                    )}
                                    {tx.icon === 'canvas' && (
                                      <svg viewBox="0 0 16 16" className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="1">
                                        <path d="M2 4l2-2M2 8l6-6M2 12l10-10M4 14l10-10M8 14l6-6M12 14l2-2" />
                                        <path d="M4 2l10 10M2 4l10 10M2 8l6 6" opacity="0.5" />
                                      </svg>
                                    )}
                                    {tx.icon === 'cobble' && (
                                      <svg viewBox="0 0 16 16" className="w-3.5 h-3.5" fill="currentColor">
                                        <rect x="2" y="2" width="3.5" height="4" rx="1" />
                                        <rect x="6.5" y="2" width="3.5" height="3.2" rx="1" />
                                        <rect x="11" y="2" width="3" height="4.5" rx="1" />
                                        <rect x="2" y="7" width="4" height="3.5" rx="1" />
                                        <rect x="7" y="6.2" width="3.2" height="4" rx="1" />
                                        <rect x="11" y="7.5" width="3" height="3" rx="1" />
                                        <rect x="2" y="11.5" width="3.5" height="2.5" rx="0.8" />
                                        <rect x="6.5" y="11" width="4" height="3" rx="0.8" />
                                        <rect x="11.2" y="11.2" width="2.8" height="2.8" rx="0.8" />
                                      </svg>
                                    )}
                                    {tx.icon === 'elephant' && (
                                      <svg viewBox="0 0 16 16" className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="1.1">
                                        <path d="M8 2.5C7 5.5 8 7.5 13 8M12 12.5C9.5 10 7.5 10 6.5 14M2.5 8C5.5 7 6.5 5 5.5 2.5M3.5 12c2.5-1.5 4.5-1 5.5 1" />
                                      </svg>
                                    )}
                                    {tx.icon === 'etching' && (
                                      <svg viewBox="0 0 16 16" className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="1.2">
                                        <path d="M2 10l4 4M2 6l8 8M2 2l12 12M6 2l8 8M10 2l4 4" />
                                      </svg>
                                    )}
                                    {tx.icon === 'plastic' && (
                                      <svg viewBox="0 0 16 16" className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="1.4">
                                        <rect x="2.5" y="2.5" width="11" height="11" rx="3.2" />
                                      </svg>
                                    )}
                                    {tx.icon === 'plaster' && (
                                      <svg viewBox="0 0 16 16" className="w-3.5 h-3.5">
                                        <rect x="2" y="2" width="12" height="12" fill="currentColor" opacity="0.88" />
                                        <path d="M2 8l3-2 1-4 4 3 4-1-3 4 1 6-5-3-5 2z" fill="#ffffff" />
                                      </svg>
                                    )}
                                    {tx.icon === 'relief' && (
                                      <svg viewBox="0 0 16 16" className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="1.2">
                                        <polygon points="8,2 9.8,6 14,6.4 10.8,9.2 11.8,13.5 8,11.2 4.2,13.5 5.2,9.2 2,6.4 6.2,6" />
                                      </svg>
                                    )}
                                    {tx.icon === 'screendoor' && (
                                      <svg viewBox="0 0 16 16" className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="1.5">
                                        <path d="M4 2v12M8 2v12M12 2v12M2 4h12M2 8h12M2 12h12" />
                                      </svg>
                                    )}
                                    {tx.icon === 'stone' && (
                                      <svg viewBox="0 0 16 16" className="w-3.5 h-3.5" fill="currentColor">
                                        <ellipse cx="5" cy="5.5" rx="2.6" ry="3.2" transform="rotate(-15 5 5.5)" />
                                        <ellipse cx="11.2" cy="5.2" rx="2.2" ry="1.8" transform="rotate(20 11.2 5.2)" />
                                        <ellipse cx="9.2" cy="11" rx="3.2" ry="2.4" transform="rotate(-10 9.2 11)" />
                                      </svg>
                                    )}
                                    {tx.icon === 'underpaint' && (
                                      <svg viewBox="0 0 16 16" className="w-3.5 h-3.5">
                                        <rect x="2" y="2" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="1" strokeDasharray="1.5 1.5" />
                                        <path d="M2 14V6l3 2 3-5 3 4 3-2v9z" fill="currentColor" opacity="0.8" />
                                      </svg>
                                    )}
                                  </span>
                                  <span className="truncate">{tx.label}</span>
                                </button>
                              ))}
                            </ViewportSubmenu>
                          )}

                          {activeEffectsSubmenu === cat.key && cat.key === 'transform_cat' && (
                            <ViewportSubmenu
                              className={`absolute left-full bottom-0 ml-0.5 w-48 rounded-xs shadow-xl py-1 z-50 border text-[12px] ${
                                isDark
                                  ? 'bg-[#4e5157] border-[#6a6e77] text-zinc-100'
                                  : 'bg-[#f4f4f6] border-[#9a9ea4] text-zinc-900'
                              }`}
                            >
                              {(
                                [
                                  {
                                    name: 'DeInterlace...',
                                    icon: 'deinterlace',
                                    label: (
                                      <>
                                        <span className="underline">D</span>eInterlace...
                                      </>
                                    ),
                                  },
                                  {
                                    name: 'Invert Colors',
                                    icon: 'invert',
                                    label: (
                                      <>
                                        <span className="underline">I</span>nvert Colors
                                      </>
                                    ),
                                  },
                                  {
                                    name: 'Posterize...',
                                    icon: 'posterize',
                                    label: (
                                      <>
                                        <span className="underline">P</span>osterize...
                                      </>
                                    ),
                                  },
                                  {
                                    name: 'Threshold...',
                                    icon: 'threshold',
                                    label: (
                                      <>
                                        <span className="underline">T</span>hreshold...
                                      </>
                                    ),
                                  },
                                ] as Array<{ name: string; icon: string; label: React.ReactNode }>
                              ).map((tr) => (
                                <button
                                  key={tr.name}
                                  onClick={() => {
                                    onEffectAction?.('filter', {
                                      category: 'Transform',
                                      effectName: tr.name,
                                    });
                                    setActiveMenu(null);
                                    setActiveEffectsSubmenu(null);
                                  }}
                                  className="w-full text-left px-2 py-1 hover:bg-[#0078d7] hover:text-white flex items-center gap-2"
                                >
                                  <span className="w-4 h-4 flex items-center justify-center shrink-0">
                                    {tr.icon === 'deinterlace' && (
                                      <svg viewBox="0 0 16 16" className="w-3.5 h-3.5">
                                        <path d="M2 3h5M2 5.5h5M2 8h5M2 10.5h12M2 13h12" stroke="currentColor" strokeWidth="1.2" />
                                        <path d="M9.5 2.5l4 4M13.5 2.5l-4 4" stroke="#dc2626" strokeWidth="1.4" />
                                      </svg>
                                    )}
                                    {tr.icon === 'invert' && (
                                      <svg viewBox="0 0 16 16" className="w-3.5 h-3.5">
                                        <rect x="2" y="2" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="1" />
                                        <path d="M2 14L14 2v12H2z" fill="currentColor" opacity="0.88" />
                                        <polygon points="4.5,6.5 8,4.5 8,8.5" fill="currentColor" />
                                        <polygon points="11.5,9.5 8,7.5 8,11.5" fill="#ffffff" />
                                      </svg>
                                    )}
                                    {tr.icon === 'posterize' && (
                                      <svg viewBox="0 0 16 16" className="w-3.5 h-3.5">
                                        <rect x="2" y="2" width="12" height="12" fill="currentColor" opacity="0.88" />
                                        <polygon points="3.5,13 8,4 12.5,13" fill="#e4e4e7" />
                                        <polygon points="5.5,13 8,7.5 10.5,13" fill="#ffffff" />
                                      </svg>
                                    )}
                                    {tr.icon === 'threshold' && (
                                      <svg viewBox="0 0 16 16" className="w-3.5 h-3.5">
                                        <path d="M2.5 3.5c1.5-.5 2.5 1.2 1.5 2.5-1 .8-1.8-.5-1.5-2.5z" fill="#0ea5e9" />
                                        <path d="M8.5 3.5h4.5c0 1.2-2 1.5-4.5 1z" fill="#0ea5e9" />
                                        <path d="M2.5 13c.5-4 3-6.5 5.5-5.5 1.5.5 2.5 2 4 1.5 1-.3 1.5 1.5 1 4h-2c0-1.8-1-2.2-1.8-1.5-.8.8-1.2 1.5-2.2 1.5H2.5z" fill="currentColor" opacity="0.88" />
                                      </svg>
                                    )}
                                  </span>
                                  <span className="truncate">{tr.label}</span>
                                </button>
                              ))}
                            </ViewportSubmenu>
                          )}

                          {activeEffectsSubmenu === cat.key && cat.key !== 'adjust' && cat.key !== 'art_strokes' && cat.key !== 'blur' && cat.key !== 'camera' && cat.key !== 'color_transform' && cat.key !== 'correction' && cat.key !== 'creative' && cat.key !== 'custom' && cat.key !== 'distort' && cat.key !== 'noise' && cat.key !== 'sharpen' && cat.key !== 'texture' && cat.key !== 'transform_cat' && (
                            <ViewportSubmenu
                              className={`absolute left-full ${catIdx >= 8 ? 'bottom-0' : 'top-0'} ml-0.5 w-56 rounded-xs shadow-xl py-1 z-50 border text-[12px] ${
                                isDark
                                  ? 'bg-[#4e5157] border-[#6a6e77] text-zinc-100'
                                  : 'bg-[#f4f4f6] border-[#9a9ea4] text-zinc-900'
                              }`}
                            >
                              {cat.items.map((subName) => (
                                <button
                                  key={subName}
                                  onClick={() => {
                                    onEffectAction?.('filter', {
                                      category: cat.labelText,
                                      effectName: subName,
                                    });
                                    setActiveMenu(null);
                                    setActiveEffectsSubmenu(null);
                                  }}
                                  className="w-full text-left px-3 py-1 hover:bg-[#0078d7] hover:text-white"
                                >
                                  {subName}
                                </button>
                              ))}
                            </ViewportSubmenu>
                          )}
                        </div>
                      ))}

                      <div className={`relative z-10 h-px my-1 ml-7 mr-1 ${isDark ? 'bg-zinc-700' : 'bg-[#d4d6da]'}`} />

                      {/* Bottom 9 Vector / Creative Effect Tools */}
                      {[
                        {
                          action: 'artistic_media',
                          label: (
                            <span>
                              Artistic Me<span className="underline">d</span>ia
                            </span>
                          ),
                        },
                        {
                          action: 'bevel',
                          label: (
                            <span>
                              Be<span className="underline">v</span>el
                            </span>
                          ),
                        },
                        {
                          action: 'blend',
                          label: (
                            <span>
                              <span className="underline">B</span>lend
                            </span>
                          ),
                        },
                        {
                          action: 'contour',
                          label: (
                            <span>
                              <span className="underline">C</span>ontour
                            </span>
                          ),
                          shortcut: 'Ctrl+F9',
                        },
                        {
                          action: 'envelope',
                          label: (
                            <span>
                              <span className="underline">E</span>nvelope
                            </span>
                          ),
                          shortcut: 'Ctrl+F7',
                        },
                        {
                          action: 'extrude',
                          label: (
                            <span>
                              <span className="underline">E</span>xtrude
                            </span>
                          ),
                        },
                        {
                          action: 'lens',
                          label: (
                            <span>
                              Len<span className="underline">s</span>
                            </span>
                          ),
                          shortcut: 'Alt+F3',
                        },
                        {
                          action: 'photococktail',
                          label: (
                            <span>
                              <span className="underline">P</span>hotoCocktail
                            </span>
                          ),
                        },
                        {
                          action: 'pointillizer',
                          label: (
                            <span>
                              <span className="underline">P</span>ointillizer
                            </span>
                          ),
                        },
                      ].map((entry) => (
                        <button
                          key={entry.action}
                          onMouseEnter={() => setActiveEffectsSubmenu(null)}
                          onClick={() => {
                            onEffectAction?.(entry.action);
                            setActiveMenu(null);
                            setActiveEffectsSubmenu(null);
                          }}
                          className="relative z-10 w-full text-left pl-8 pr-2.5 py-1 hover:bg-[#c9ced4] dark:hover:bg-zinc-700 flex items-center justify-between"
                        >
                          {entry.label}
                          {entry.shortcut && (
                            <span className="text-[11px] text-zinc-600 dark:text-zinc-400">
                              {entry.shortcut}
                            </span>
                          )}
                        </button>
                      ))}
                    </ViewportDropdown>
                  </div>
                );
              })()}

              {/* Layout Dropdown Menu (Exact NuraDraw Layout Menu matching layout_tab_457dd0e8.png) */}
              {activeMenu === 'layout' && item.key === 'layout' && (
                <ViewportDropdown
                  className={`absolute left-0 top-full mt-0.5 w-60 rounded-xs shadow-2xl py-1 z-50 text-[12px] border ${
                    isDark
                      ? 'bg-[#4e5157] border-[#6a6e77] text-zinc-100'
                      : 'bg-[#f4f4f6] border-[#9a9ea4] text-zinc-900'
                  }`}
                  onMouseLeave={() => setActiveLayoutSubmenu(null)}
                >
                  {/* 1. Insert Page... */}
                  <button
                    onMouseEnter={() => setActiveLayoutSubmenu(null)}
                    onClick={() => {
                      (onInsertPage || onAddPage)?.();
                      setActiveMenu(null);
                    }}
                    className="w-full text-left px-2.5 py-1 hover:bg-[#c9ced4] dark:hover:bg-zinc-700 flex items-center justify-between"
                  >
                    <span className="flex items-center gap-2.5">
                      <IconInsertPage className="w-4 h-4 shrink-0" />
                      <span><span className="underline">I</span>nsert Page...</span>
                    </span>
                  </button>

                  {/* 2. Duplicate Page... */}
                  <button
                    onMouseEnter={() => setActiveLayoutSubmenu(null)}
                    onClick={() => {
                      onDuplicatePage?.();
                      setActiveMenu(null);
                    }}
                    className="w-full text-left px-2.5 py-1 hover:bg-[#c9ced4] dark:hover:bg-zinc-700 flex items-center justify-between"
                  >
                    <span className="flex items-center gap-2.5">
                      <IconDuplicatePage className="w-4 h-4 shrink-0" />
                      <span><span className="underline">D</span>uplicate Page...</span>
                    </span>
                  </button>

                  {/* 3. Rename Page... */}
                  <button
                    onMouseEnter={() => setActiveLayoutSubmenu(null)}
                    onClick={() => {
                      onRenamePage?.();
                      setActiveMenu(null);
                    }}
                    className="w-full text-left px-2.5 py-1 hover:bg-[#c9ced4] dark:hover:bg-zinc-700 flex items-center justify-between"
                  >
                    <span className="flex items-center gap-2.5">
                      <IconRenamePage className="w-4 h-4 shrink-0" />
                      <span>Ren<span className="underline">a</span>me Page...</span>
                    </span>
                  </button>

                  {/* 4. Delete Page... */}
                  <button
                    disabled={pagesCount <= 1}
                    onMouseEnter={() => setActiveLayoutSubmenu(null)}
                    onClick={() => {
                      onDeletePage?.();
                      setActiveMenu(null);
                    }}
                    className="w-full text-left px-2.5 py-1 hover:bg-[#c9ced4] dark:hover:bg-zinc-700 flex items-center justify-between disabled:opacity-40 disabled:pointer-events-none"
                  >
                    <span className="flex items-center gap-2.5">
                      <IconDeletePage className="w-4 h-4 shrink-0" />
                      <span><span className="underline">D</span>elete Page...</span>
                    </span>
                  </button>

                  {/* 5. Go to Page... */}
                  <button
                    onMouseEnter={() => setActiveLayoutSubmenu(null)}
                    onClick={() => {
                      onGoToPage?.();
                      setActiveMenu(null);
                    }}
                    className="w-full text-left px-2.5 py-1 hover:bg-[#c9ced4] dark:hover:bg-zinc-700 flex items-center justify-between"
                  >
                    <span className="flex items-center gap-2.5">
                      <IconGoToPage className="w-4 h-4 shrink-0" />
                      <span><span className="underline">G</span>o to Page...</span>
                    </span>
                  </button>

                  <div className={`h-px my-1 mx-2 ${isDark ? 'bg-zinc-700' : 'bg-zinc-300'}`} />

                  {/* 6. Insert Page Number > */}
                  <div
                    className="relative"
                    onMouseEnter={() => setActiveLayoutSubmenu('insert_page_number')}
                  >
                    <button
                      onClick={() =>
                        setActiveLayoutSubmenu(
                          activeLayoutSubmenu === 'insert_page_number' ? null : 'insert_page_number'
                        )
                      }
                      className={`w-full text-left px-2.5 py-1 flex items-center justify-between ${
                        activeLayoutSubmenu === 'insert_page_number'
                          ? isDark
                            ? 'bg-[#0078d7] text-white'
                            : 'bg-[#cde6f7] text-zinc-900'
                          : 'hover:bg-[#c9ced4] dark:hover:bg-zinc-700'
                      }`}
                    >
                      <span className="flex items-center gap-2.5">
                        <span className="w-4 h-4 shrink-0" />
                        <span>Insert Page <span className="underline">N</span>umber</span>
                      </span>
                      <span className="text-[10px] opacity-75">▶</span>
                    </button>

                    {activeLayoutSubmenu === 'insert_page_number' && (
                      <ViewportSubmenu
                        className={`absolute left-full top-0 ml-0.5 w-48 rounded-xs shadow-2xl py-1 z-50 text-[12px] border ${
                          isDark
                            ? 'bg-[#4e5157] border-[#6a6e77] text-zinc-100'
                            : 'bg-[#f4f4f6] border-[#9a9ea4] text-zinc-900'
                        }`}
                      >
                        <button
                          onClick={() => {
                            onInsertPageNumber?.('active');
                            setActiveMenu(null);
                          }}
                          className="w-full text-left px-2.5 py-1 hover:bg-[#c9ced4] dark:hover:bg-zinc-700 flex items-center gap-2.5"
                        >
                          <IconLayerActive className="w-4 h-4 shrink-0" />
                          <span>On <span className="underline">A</span>ctive Layer</span>
                        </button>

                        <div className={`h-px my-1 mx-2 ${isDark ? 'bg-zinc-700' : 'bg-zinc-300'}`} />

                        <button
                          onClick={() => {
                            onInsertPageNumber?.('all');
                            setActiveMenu(null);
                          }}
                          className="w-full text-left px-2.5 py-1 hover:bg-[#c9ced4] dark:hover:bg-zinc-700 flex items-center gap-2.5"
                        >
                          <IconAllPages123 className="w-4 h-4 shrink-0" />
                          <span>On All <span className="underline">P</span>ages</span>
                        </button>

                        <button
                          onClick={() => {
                            onInsertPageNumber?.('odd');
                            setActiveMenu(null);
                          }}
                          className="w-full text-left px-2.5 py-1 hover:bg-[#c9ced4] dark:hover:bg-zinc-700 flex items-center gap-2.5"
                        >
                          <IconOddPages135 className="w-4 h-4 shrink-0" />
                          <span>On All <span className="underline">O</span>dd Pages</span>
                        </button>

                        <button
                          onClick={() => {
                            onInsertPageNumber?.('even');
                            setActiveMenu(null);
                          }}
                          className="w-full text-left px-2.5 py-1 hover:bg-[#c9ced4] dark:hover:bg-zinc-700 flex items-center gap-2.5"
                        >
                          <IconEvenPages246 className="w-4 h-4 shrink-0" />
                          <span>On All <span className="underline">E</span>ven Pages</span>
                        </button>
                      </ViewportSubmenu>
                    )}
                  </div>

                  {/* 7. Page Number Settings... */}
                  <button
                    onMouseEnter={() => setActiveLayoutSubmenu(null)}
                    onClick={() => {
                      onPageNumberSettings?.();
                      setActiveMenu(null);
                    }}
                    className="w-full text-left px-2.5 py-1 hover:bg-[#c9ced4] dark:hover:bg-zinc-700 flex items-center justify-between"
                  >
                    <span className="flex items-center gap-2.5">
                      <IconPageNumberSettings className="w-4 h-4 shrink-0" />
                      <span>Page Number <span className="underline">S</span>ettings...</span>
                    </span>
                  </button>

                  <div className={`h-px my-1 mx-2 ${isDark ? 'bg-zinc-700' : 'bg-zinc-300'}`} />

                  {/* 8. Switch Page Orientation */}
                  <button
                    onMouseEnter={() => setActiveLayoutSubmenu(null)}
                    onClick={() => {
                      onUpdatePageConfig({
                        orientation: pageConfig.orientation === 'portrait' ? 'landscape' : 'portrait',
                        width: pageConfig.height,
                        height: pageConfig.width,
                      });
                      setActiveMenu(null);
                    }}
                    className="w-full text-left px-2.5 py-1 hover:bg-[#c9ced4] dark:hover:bg-zinc-700 flex items-center justify-between"
                  >
                    <span className="flex items-center gap-2.5">
                      <IconSwitchOrientation className="w-4 h-4 shrink-0" />
                      <span>Switch Page Or<span className="underline">i</span>entation</span>
                    </span>
                  </button>

                  <div className={`h-px my-1 mx-2 ${isDark ? 'bg-zinc-700' : 'bg-zinc-300'}`} />

                  {/* 9. Document Options... */}
                  <button
                    onMouseEnter={() => setActiveLayoutSubmenu(null)}
                    onClick={() => {
                      (onOpenPageSetupTab ? () => onOpenPageSetupTab('units') : onOpenPageSetup)?.();
                      setActiveMenu(null);
                    }}
                    className="w-full text-left px-2.5 py-1 hover:bg-[#c9ced4] dark:hover:bg-zinc-700 flex items-center justify-between"
                  >
                    <span className="flex items-center gap-2.5">
                      <IconDocOptions className="w-4 h-4 shrink-0" />
                      <span>Document Options...</span>
                    </span>
                  </button>

                  {/* 10. Page Size... */}
                  <button
                    onMouseEnter={() => setActiveLayoutSubmenu(null)}
                    onClick={() => {
                      (onOpenPageSetupTab ? () => onOpenPageSetupTab('size') : onOpenPageSetup)?.();
                      setActiveMenu(null);
                    }}
                    className="w-full text-left px-2.5 py-1 hover:bg-[#c9ced4] dark:hover:bg-zinc-700 flex items-center justify-between"
                  >
                    <span className="flex items-center gap-2.5">
                      <IconPageSize className="w-4 h-4 shrink-0" />
                      <span><span className="underline">P</span>age Size...</span>
                    </span>
                  </button>

                  {/* Autofit Page */}
                  <button
                    onMouseEnter={() => setActiveLayoutSubmenu(null)}
                    onClick={() => {
                      onAutofitPage?.(currentAutofitMarginPx);
                      setActiveMenu(null);
                    }}
                    className="w-full text-left px-2.5 py-1 hover:bg-[#c9ced4] dark:hover:bg-zinc-700 flex items-center justify-between"
                  >
                    <span className="flex items-center gap-2.5">
                      <IconAutofitPage className="w-4 h-4 shrink-0" />
                      <span>Autofit Page</span>
                    </span>
                  </button>

                  {/* 11. Page Layout... */}
                  <button
                    onMouseEnter={() => setActiveLayoutSubmenu(null)}
                    onClick={() => {
                      (onOpenPageSetupTab ? () => onOpenPageSetupTab('orientation') : onOpenPageSetup)?.();
                      setActiveMenu(null);
                    }}
                    className="w-full text-left px-2.5 py-1 hover:bg-[#c9ced4] dark:hover:bg-zinc-700 flex items-center justify-between"
                  >
                    <span className="flex items-center gap-2.5">
                      <IconPageLayout className="w-4 h-4 shrink-0" />
                      <span>Page La<span className="underline">y</span>out...</span>
                    </span>
                  </button>

                  {/* 12. Page Background... */}
                  <button
                    onMouseEnter={() => setActiveLayoutSubmenu(null)}
                    onClick={() => {
                      (onOpenPageSetupTab ? () => onOpenPageSetupTab('background') : onOpenPageSetup)?.();
                      setActiveMenu(null);
                    }}
                    className="w-full text-left px-2.5 py-1 hover:bg-[#c9ced4] dark:hover:bg-zinc-700 flex items-center justify-between"
                  >
                    <span className="flex items-center gap-2.5">
                      <IconPageBackground className="w-4 h-4 shrink-0" />
                      <span>Page <span className="underline">B</span>ackground...</span>
                    </span>
                  </button>

                  <div className={`h-px my-1 mx-2 ${isDark ? 'bg-zinc-700' : 'bg-zinc-300'}`} />

                  {/* 13. Border and Grommet... */}
                  <button
                    onMouseEnter={() => setActiveLayoutSubmenu(null)}
                    onClick={() => {
                      onBorderAndGrommet?.();
                      setActiveMenu(null);
                    }}
                    className="w-full text-left px-2.5 py-1 hover:bg-[#c9ced4] dark:hover:bg-zinc-700 flex items-center justify-between"
                  >
                    <span className="flex items-center gap-2.5">
                      <IconBorderGrommet className="w-4 h-4 shrink-0" />
                      <span>Border and Grommet...</span>
                    </span>
                  </button>
                </ViewportDropdown>
              )}

              {/* Tools Dropdown Menu */}
              {activeMenu === 'tools' && item.key === 'tools' && (
                <ViewportDropdown
                  className={`absolute left-0 top-full mt-0.5 w-64 rounded-xs shadow-xl py-1 z-50 text-xs ${
                    isDark ? 'bg-[#4e5157] border border-[#6a6e77] text-zinc-100' : 'bg-[#f5f5f7] border border-[#a1a5ab] text-zinc-800'
                  }`}
                  onClick={() => setActiveMenu(null)}
                >
                  <button
                    onClick={() => onToggleProjectTimer?.()}
                    className="w-full text-left px-3 py-1.5 hover:bg-[#0078d7] hover:text-white flex justify-between items-center"
                  >
                    <div className="flex items-center gap-2">
                      <Timer className="w-3.5 h-3.5 text-[#0078d7]" />
                      <span>Project Timer Window...</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span className="font-mono text-[10px] opacity-80 tabular-nums">
                        {formatDurationHMS(projectTimerSeconds)}
                      </span>
                      {showProjectTimer && <Check className="w-3 h-3 stroke-[2.5]" />}
                    </div>
                  </button>
                  <button
                    onClick={() => onOpenQrCode?.()}
                    className="w-full text-left px-3 py-1.5 hover:bg-[#0078d7] hover:text-white flex justify-between items-center"
                  >
                    <div className="flex items-center gap-2">
                      <QrCode className="w-3.5 h-3.5 text-sky-500" />
                      <span>QR Code Generator...</span>
                    </div>
                  </button>
                  <button
                    onClick={() => onOpenRandomFiller?.()}
                    className="w-full text-left px-3 py-1.5 hover:bg-[#0078d7] hover:text-white flex justify-between items-center"
                  >
                    <div className="flex items-center gap-2">
                      <Sparkles className="w-3.5 h-3.5 text-purple-500" />
                      <span>Random Filler...</span>
                    </div>
                  </button>
                  <button
                    onClick={() => onOpenNotchTool?.()}
                    className="w-full text-left px-3 py-1.5 hover:bg-[#0078d7] hover:text-white flex justify-between items-center"
                  >
                    <div className="flex items-center gap-2">
                      <Scissors className="w-3.5 h-3.5 text-[#0078d7]" />
                      <span>Notch...</span>
                    </div>
                    {showNotchTool && <Check className="w-3 h-3 stroke-[2.5]" />}
                  </button>
                  <div className={`h-px my-1 ${isDark ? 'bg-zinc-700' : 'bg-zinc-300'}`} />
                  <button onClick={onToggleTheme} className="w-full text-left px-3 py-1.5 hover:bg-[#0078d7] hover:text-white flex justify-between items-center">
                    <div className="flex items-center gap-2">
                      {theme === 'dark' ? <Sun className="w-3.5 h-3.5 text-amber-400" /> : <Moon className="w-3.5 h-3.5 text-indigo-600" />}
                      <span>{theme === 'dark' ? 'Switch to Light Theme' : 'Switch to Dark Theme'}</span>
                    </div>
                  </button>
                </ViewportDropdown>
              )}

              {/* Window Dropdown Menu (Matches windows_3f4ff24d.jpg) */}
              {activeMenu === 'window' && item.key === 'window' && (
                <ViewportDropdown
                  className={`absolute left-0 top-full mt-0.5 w-64 rounded-xs shadow-xl py-1 z-50 text-[12px] select-none ${
                    isDark
                      ? 'bg-[#4e5157] border border-[#6a6e77] text-zinc-100'
                      : 'bg-[#f4f4f6] border border-[#9a9ea4] text-zinc-900'
                  }`}
                >
                  {[
                    {
                      type: 'item' as const,
                      label: (
                        <>
                          Propert<span className="underline">i</span>es
                        </>
                      ),
                      shortcut: 'Alt+Enter',
                      checked: activeDockers.includes('properties'),
                      onClick: () => onToggleDocker('properties'),
                    },
                    {
                      type: 'item' as const,
                      label: (
                        <>
                          <span className="underline">O</span>bjects
                        </>
                      ),
                      checked: activeDockers.includes('objects'),
                      onClick: () => onToggleDocker('objects'),
                    },
                    {
                      type: 'item' as const,
                      label: 'Pages',
                      checked: activeDockers.includes('pages'),
                      onClick: () => onToggleDocker('pages'),
                    },
                    {
                      type: 'item' as const,
                      label: (
                        <>
                          <span className="underline">C</span>omments
                        </>
                      ),
                      checked: activeDockers.includes('comments'),
                      onClick: () => onToggleDocker('comments'),
                    },
                    {
                      type: 'item' as const,
                      label: 'Object Data',
                      checked: activeDockers.includes('object_data'),
                      onClick: () => onToggleDocker('object_data'),
                    },
                    {
                      type: 'item' as const,
                      label: (
                        <>
                          Object <span className="underline">S</span>tyles
                        </>
                      ),
                      shortcut: 'Ctrl+F5',
                      checked: activeDockers.includes('object_styles'),
                      onClick: () => onToggleDocker('object_styles'),
                    },
                    {
                      type: 'item' as const,
                      label: (
                        <>
                          Symb<span className="underline">o</span>ls
                        </>
                      ),
                      shortcut: 'Ctrl+F3',
                      checked: activeDockers.includes('symbols'),
                      onClick: () => onToggleDocker('symbols'),
                    },
                    {
                      type: 'item' as const,
                      label: (
                        <>
                          <span className="underline">F</span>ind and Replace
                        </>
                      ),
                      shortcut: 'Ctrl+F',
                      checked: !!findReplaceOpen,
                      onClick: () => onOpenFindReplace?.(),
                    },
                    {
                      type: 'item' as const,
                      label: 'Export',
                      checked: false,
                      onClick: () => onExport('png'),
                    },
                    { type: 'sep' as const },
                    {
                      type: 'item' as const,
                      label: (
                        <>
                          <span className="underline">T</span>ransform
                        </>
                      ),
                      shortcut: 'Alt+F7',
                      checked: activeDockers.includes('transform'),
                      onClick: () => onToggleDocker('transform'),
                    },
                    {
                      type: 'item' as const,
                      label: 'Coordinates',
                      checked: activeDockers.includes('coordinates'),
                      onClick: () => onToggleDocker('coordinates'),
                    },
                    { type: 'sep' as const },
                    {
                      type: 'item' as const,
                      label: (
                        <>
                          Live <span className="underline">G</span>uides
                        </>
                      ),
                      checked: !!showAlignmentGuides,
                      onClick: () => onToggleAlignmentGuides?.(),
                    },
                    {
                      type: 'item' as const,
                      label: (
                        <>
                          <span className="underline">G</span>uidelines
                        </>
                      ),
                      checked: !!showGuidelines,
                      onClick: () => onToggleGuidelines?.(),
                    },
                    { type: 'sep' as const },
                    {
                      type: 'item' as const,
                      label: (
                        <>
                          <span className="underline">A</span>lign and Distribute
                        </>
                      ),
                      shortcut: 'Ctrl+Shift+A',
                      checked: activeDockers.includes('align'),
                      onClick: () => onToggleDocker('align'),
                    },
                    {
                      type: 'item' as const,
                      label: 'Fit Objects to Path',
                      checked: activeDockers.includes('fit_to_path'),
                      onClick: () => onToggleDocker('fit_to_path'),
                    },
                    {
                      type: 'item' as const,
                      label: 'Step and Repeat',
                      shortcut: 'Ctrl+Shift+D',
                      checked: false,
                      onClick: () => onOpenStepAndRepeat?.(),
                    },
                    { type: 'sep' as const },
                    {
                      type: 'item' as const,
                      label: (
                        <>
                          S<span className="underline">h</span>ape
                        </>
                      ),
                      checked: activeDockers.includes('shape'),
                      onClick: () => onToggleDocker('shape'),
                    },
                    {
                      type: 'item' as const,
                      label: 'Corners',
                      checked: activeDockers.includes('corners'),
                      onClick: () => onToggleDocker('corners'),
                    },
                    {
                      type: 'item' as const,
                      label: (
                        <>
                          <span className="underline">J</span>oin Curves
                        </>
                      ),
                      checked: activeDockers.includes('join_curves'),
                      onClick: () => onToggleDocker('join_curves'),
                    },
                    { type: 'sep' as const },
                    {
                      type: 'item' as const,
                      label: (
                        <>
                          Te<span className="underline">x</span>t
                        </>
                      ),
                      shortcut: 'Ctrl+T',
                      checked: activeDockers.includes('text'),
                      onClick: () => onToggleDocker('text'),
                    },
                    {
                      type: 'item' as const,
                      label: 'Font Sampler',
                      checked: activeDockers.includes('font_sampler'),
                      onClick: () => onToggleDocker('font_sampler'),
                    },
                    {
                      type: 'item' as const,
                      label: (
                        <>
                          <span className="underline">G</span>lyphs
                        </>
                      ),
                      shortcut: 'Ctrl+F11',
                      checked: activeDockers.includes('glyphs'),
                      onClick: () => onToggleDocker('glyphs'),
                    },
                    { type: 'sep' as const },
                    {
                      type: 'submenu' as const,
                      key: 'effects',
                      label: 'Effects',
                    },
                    { type: 'sep' as const },
                    {
                      type: 'item' as const,
                      label: (
                        <>
                          C<span className="underline">o</span>lor
                        </>
                      ),
                      checked: activeDockers.includes('color'),
                      onClick: () => onToggleDocker('color'),
                    },
                    {
                      type: 'item' as const,
                      label: 'Palettes',
                      checked: activeDockers.includes('palettes'),
                      onClick: () => onToggleDocker('palettes'),
                    },
                    {
                      type: 'item' as const,
                      label: (
                        <>
                          <span className="underline">C</span>olor Styles
                        </>
                      ),
                      shortcut: 'Ctrl+F6',
                      checked: activeDockers.includes('color_styles'),
                      onClick: () => onToggleDocker('color_styles'),
                    },
                    {
                      type: 'item' as const,
                      label: 'Color Proofing',
                      checked: !!proofColors,
                      onClick: () => onToggleProofColors?.(),
                    },
                    { type: 'sep' as const },
                    {
                      type: 'item' as const,
                      label: 'Assets',
                      checked: activeDockers.includes('assets'),
                      onClick: () => onToggleDocker('assets'),
                    },
                    {
                      type: 'item' as const,
                      label: 'Tray',
                      checked: activeDockers.includes('tray'),
                      onClick: () => onToggleDocker('tray'),
                    },
                    {
                      type: 'item' as const,
                      label: '3D Tray',
                      checked: activeDockers.includes('three_d_tray'),
                      onClick: () => onToggleDocker('three_d_tray'),
                    },
                    { type: 'sep' as const },
                    {
                      type: 'item' as const,
                      label: 'Links and Rollovers',
                      checked: activeDockers.includes('links'),
                      onClick: () => onToggleDocker('links'),
                    },
                  ].map((entry, idx) => {
                    if (entry.type === 'sep') {
                      return (
                        <div
                          key={`win-sep-${idx}`}
                          className={`h-px my-1 ml-6 mr-1 ${isDark ? 'bg-zinc-700' : 'bg-[#d4d6da]'}`}
                        />
                      );
                    }
                    if (entry.type === 'submenu') {
                      return (
                        <div
                          key="win-effects-sub"
                          className="relative"
                          onMouseEnter={() => setActiveWindowSubmenu('effects')}
                        >
                          <button
                            onClick={() => {
                              onToggleDocker('effects');
                              setActiveMenu(null);
                              setActiveWindowSubmenu(null);
                            }}
                            className={`w-full text-left px-2 py-1 flex items-center justify-between ${
                              activeWindowSubmenu === 'effects'
                                ? isDark
                                  ? 'bg-zinc-700 text-white'
                                  : 'bg-[#c9ced4] text-zinc-900'
                                : isDark
                                ? 'hover:bg-zinc-700'
                                : 'hover:bg-[#c9ced4]'
                            }`}
                          >
                            <span className="flex items-center gap-2">
                              <span className="w-4 h-4 shrink-0 flex items-center justify-center">
                                {activeDockers.includes('effects') && <Check className="w-3.5 h-3.5 stroke-[2.6]" />}
                              </span>
                              <span>{entry.label}</span>
                            </span>
                            <span className="text-[10px] text-zinc-600 dark:text-zinc-400">▶</span>
                          </button>

                          {activeWindowSubmenu === 'effects' && (
                            <ViewportSubmenu
                              className={`absolute left-full top-0 ml-0.5 w-48 rounded-xs shadow-xl py-1 z-50 border ${
                                isDark
                                  ? 'bg-[#4e5157] border-[#6a6e77] text-zinc-100'
                                  : 'bg-[#f4f4f6] border-[#9a9ea4] text-zinc-900'
                              }`}
                            >
                              {[
                                { label: 'Shadow', tool: 'shadow' as ToolType },
                                { label: 'Contour', tool: 'contour' as ToolType },
                                { label: 'Blend', tool: 'blend' as ToolType },
                                { label: 'Distort', tool: 'distort' as ToolType },
                                { label: 'Envelope', tool: 'envelope' as ToolType },
                                { label: 'Extrude', tool: 'extrude' as ToolType },
                                { label: 'Block Shadow', tool: 'block_shadow' as ToolType },
                                { label: 'Transparency', tool: 'transparency' as ToolType },
                                { label: 'Artistic Media', tool: 'artistic_media' as ToolType },
                              ].map((eff) => (
                                <button
                                  key={eff.tool}
                                  onClick={() => {
                                    onSelectTool?.(eff.tool);
                                    setActiveMenu(null);
                                    setActiveWindowSubmenu(null);
                                  }}
                                  className="w-full text-left px-2.5 py-1 hover:bg-[#0078d7] hover:text-white flex items-center gap-2"
                                >
                                  <span className="w-3.5 h-3.5 shrink-0 flex items-center justify-center">
                                    {activeTool === eff.tool && <Check className="w-3.5 h-3.5 stroke-[2.5]" />}
                                  </span>
                                  <span>{eff.label}</span>
                                </button>
                              ))}
                              <div className={`h-px my-1 mx-2 ${isDark ? 'bg-zinc-700' : 'bg-zinc-300'}`} />
                              <button
                                onClick={() => {
                                  onToggleDocker('effects');
                                  setActiveMenu(null);
                                  setActiveWindowSubmenu(null);
                                }}
                                className="w-full text-left px-2.5 py-1 hover:bg-[#0078d7] hover:text-white flex items-center gap-2"
                              >
                                <span className="w-3.5 h-3.5 shrink-0 flex items-center justify-center">
                                  {activeDockers.includes('effects') && <Check className="w-3.5 h-3.5 stroke-[2.5]" />}
                                </span>
                                <span>Effects Docker...</span>
                              </button>
                            </ViewportSubmenu>
                          )}
                        </div>
                      );
                    }
                    return (
                      <button
                        key={`win-item-${idx}`}
                        onMouseEnter={() => setActiveWindowSubmenu(null)}
                        onClick={() => {
                          entry.onClick();
                          setActiveMenu(null);
                          setActiveWindowSubmenu(null);
                        }}
                        className={`w-full text-left px-2 py-1 flex items-center justify-between ${
                          isDark ? 'hover:bg-zinc-700' : 'hover:bg-[#c9ced4]'
                        }`}
                      >
                        <span className="flex items-center gap-2">
                          <span className="w-4 h-4 shrink-0 flex items-center justify-center">
                            {entry.checked && <Check className="w-3.5 h-3.5 stroke-[2.6]" />}
                          </span>
                          <span>{entry.label}</span>
                        </span>
                        {entry.shortcut && (
                          <span className="text-zinc-500 dark:text-zinc-400 text-[11px] pl-3">{entry.shortcut}</span>
                        )}
                      </button>
                    );
                  })}
                </ViewportDropdown>
              )}

              {/* Macros Dropdown Menu (After Window tab) */}
              {activeMenu === 'macros' && item.key === 'macros' && (
                <ViewportDropdown
                  className={`absolute left-0 top-full mt-0.5 w-72 rounded-xs shadow-2xl py-1 z-50 text-[12px] border select-none ${
                    isDark
                      ? 'bg-[#4e5157] border-[#6a6e77] text-zinc-100'
                      : 'bg-[#f4f4f6] border-[#9a9ea4] text-zinc-900'
                  }`}
                >
                  {/* Macro Controls */}
                  <button
                    type="button"
                    onClick={() => {
                      onMacroAction?.('open_manager');
                      setActiveMenu(null);
                    }}
                    className="w-full text-left px-2.5 py-1.5 hover:bg-[#0078d7] hover:text-white flex items-center justify-between"
                  >
                    <span className="flex items-center gap-2.5">
                      <Play className="w-4 h-4 shrink-0" />
                      <span>Run Macro...</span>
                    </span>
                    <span className="text-[11px] opacity-65">Alt+F8</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onMacroAction?.('toggle_record');
                      setActiveMenu(null);
                    }}
                    className="w-full text-left px-2.5 py-1.5 hover:bg-[#0078d7] hover:text-white flex items-center justify-between"
                  >
                    <span className="flex items-center gap-2.5">
                      <CircleDot
                        className={`w-4 h-4 shrink-0 ${
                          isRecordingMacro ? 'text-red-500 animate-pulse' : ''
                        }`}
                      />
                      <span>{isRecordingMacro ? 'Stop Recording Macro' : 'Record Macro'}</span>
                    </span>
                    <span className="text-[11px] opacity-65">Ctrl+Shift+R</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onMacroAction?.('open_script_editor');
                      setActiveMenu(null);
                    }}
                    className="w-full text-left px-2.5 py-1.5 hover:bg-[#0078d7] hover:text-white flex items-center justify-between"
                  >
                    <span className="flex items-center gap-2.5">
                      <Code2 className="w-4 h-4 shrink-0" />
                      <span>Macro Script Editor...</span>
                    </span>
                    <span className="text-[11px] opacity-65">JS</span>
                  </button>

                  <div className={`h-px my-1 ${isDark ? 'bg-zinc-600' : 'bg-[#d4d6da]'}`} />
                  <div className="px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider opacity-60">
                    Built-in Automation Scripts
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      onMacroAction?.('open_calendar');
                      setActiveMenu(null);
                    }}
                    className="w-full text-left px-2.5 py-1.5 hover:bg-[#0078d7] hover:text-white flex items-center gap-2.5"
                  >
                    <Calendar className="w-4 h-4 shrink-0 text-[#0078d7]" />
                    <span>Calendar Wizard...</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onMacroAction?.('open_converter');
                      setActiveMenu(null);
                    }}
                    className="w-full text-left px-2.5 py-1.5 hover:bg-[#0078d7] hover:text-white flex items-center gap-2.5"
                  >
                    <FileOutput className="w-4 h-4 shrink-0 text-[#0078d7]" />
                    <span>File Converter (Batch)...</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onMacroAction?.('open_numbering');
                      setActiveMenu(null);
                    }}
                    className="w-full text-left px-2.5 py-1.5 hover:bg-[#0078d7] hover:text-white flex items-center gap-2.5"
                  >
                    <Hash className="w-4 h-4 shrink-0 text-[#0078d7]" />
                    <span>Ticket / Numbering Generator...</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onMacroAction?.('generate_swatches');
                      setActiveMenu(null);
                    }}
                    className="w-full text-left px-2.5 py-1.5 hover:bg-[#0078d7] hover:text-white flex items-center gap-2.5"
                  >
                    <Palette className="w-4 h-4 shrink-0 text-[#0078d7]" />
                    <span>Color Palette Swatch Sheet</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onMacroAction?.('open_guides');
                      setActiveMenu(null);
                    }}
                    className="w-full text-left px-2.5 py-1.5 hover:bg-[#0078d7] hover:text-white flex items-center gap-2.5"
                  >
                    <Grid3x3 className="w-4 h-4 shrink-0 text-[#0078d7]" />
                    <span>Grid &amp; Guide Generator...</span>
                  </button>
                  {onOpenRandomFiller && (
                    <button
                      type="button"
                      onClick={() => {
                        onOpenRandomFiller();
                        setActiveMenu(null);
                      }}
                      className="w-full text-left px-2.5 py-1.5 hover:bg-[#0078d7] hover:text-white flex items-center gap-2.5"
                    >
                      <Wand2 className="w-4 h-4 shrink-0 text-[#0078d7]" />
                      <span>Random Filler Generator...</span>
                    </button>
                  )}
                  {onOpenQrCode && (
                    <button
                      type="button"
                      onClick={() => {
                        onOpenQrCode();
                        setActiveMenu(null);
                      }}
                      className="w-full text-left px-2.5 py-1.5 hover:bg-[#0078d7] hover:text-white flex items-center gap-2.5"
                    >
                      <QrCode className="w-4 h-4 shrink-0 text-[#0078d7]" />
                      <span>QR Code Generator...</span>
                    </button>
                  )}

                  <div className={`h-px my-1 ${isDark ? 'bg-zinc-600' : 'bg-[#d4d6da]'}`} />
                  <div className="px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider opacity-60">
                    Page Cleanup &amp; Batch Utilities
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      onMacroAction?.('cleanup_convert_all_text');
                      setActiveMenu(null);
                    }}
                    className="w-full text-left px-2.5 py-1 hover:bg-[#0078d7] hover:text-white flex items-center gap-2.5"
                  >
                    <Sparkles className="w-3.5 h-3.5 shrink-0" />
                    <span>Convert All Text to Curves</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onMacroAction?.('cleanup_remove_hidden');
                      setActiveMenu(null);
                    }}
                    className="w-full text-left px-2.5 py-1 hover:bg-[#0078d7] hover:text-white flex items-center gap-2.5"
                  >
                    <Trash2 className="w-3.5 h-3.5 shrink-0" />
                    <span>Remove Hidden / Empty Objects</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onMacroAction?.('cleanup_center_all');
                      setActiveMenu(null);
                    }}
                    className="w-full text-left px-2.5 py-1 hover:bg-[#0078d7] hover:text-white flex items-center gap-2.5"
                  >
                    <Crosshair className="w-3.5 h-3.5 shrink-0" />
                    <span>Center All Objects to Page</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onMacroAction?.('cleanup_select_same_fill');
                      setActiveMenu(null);
                    }}
                    className="w-full text-left px-2.5 py-1 hover:bg-[#0078d7] hover:text-white flex items-center gap-2.5"
                  >
                    <Palette className="w-3.5 h-3.5 shrink-0" />
                    <span>Select All Same Fill Color</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onMacroAction?.('cleanup_randomize_fills');
                      setActiveMenu(null);
                    }}
                    className="w-full text-left px-2.5 py-1 hover:bg-[#0078d7] hover:text-white flex items-center gap-2.5"
                  >
                    <RotateCw className="w-3.5 h-3.5 shrink-0" />
                    <span>Randomize Fill Colors</span>
                  </button>
                </ViewportDropdown>
              )}

              {/* Parametric & Constraints Dropdown Menu (After Macros tab) */}
              {activeMenu === 'parametric' && item.key === 'parametric' && (
                <ViewportDropdown
                  className={`absolute left-0 top-full mt-0.5 w-72 rounded-xs shadow-2xl py-1 z-50 text-[12px] border ${
                    isDark
                      ? 'bg-[#4e5157] border-[#6a6e77] text-zinc-100'
                      : 'bg-[#f4f4f6] border-[#9a9ea4] text-zinc-900'
                  }`}
                  onMouseLeave={() => setActiveParametricSubmenu(null)}
                >
                  {/* 1. PARAMETERS (PAR) */}
                  <button
                    onMouseEnter={() => setActiveParametricSubmenu(null)}
                    onClick={() => {
                      onOpenParametersManager?.();
                      setActiveMenu(null);
                    }}
                    className={`w-full text-left px-3 py-1.5 flex items-center justify-between ${
                      isDark ? 'hover:bg-[#0078d7] hover:text-white' : 'hover:bg-[#0078d7] hover:text-white'
                    }`}
                  >
                    <span className="flex items-center gap-2 font-medium">
                      <Sliders className="w-3.5 h-3.5 text-cyan-500" />
                      <span>Parameters Manager...</span>
                    </span>
                    <span className="font-mono text-[10px] opacity-75">PAR</span>
                  </button>

                  <button
                    onMouseEnter={() => setActiveParametricSubmenu(null)}
                    onClick={() => {
                      onStartParamPick?.('auto');
                      setActiveMenu(null);
                    }}
                    className={`w-full text-left px-3 py-1.5 flex items-center justify-between ${
                      activeTool === 'param_pick'
                        ? 'bg-[#0078d7] text-white'
                        : isDark
                        ? 'hover:bg-[#0078d7] hover:text-white'
                        : 'hover:bg-[#0078d7] hover:text-white'
                    }`}
                  >
                    <span className="flex items-center gap-2 font-medium">
                      <Crosshair className="w-3.5 h-3.5 text-sky-500" />
                      <span>Place Parameter by Points (Pick)...</span>
                    </span>
                    <span className="font-mono text-[10px] opacity-75">PICK</span>
                  </button>

                  <div className={`h-px my-1 mx-2 ${isDark ? 'bg-zinc-600' : 'bg-zinc-300'}`} />

                  {/* 2. GEOMCONSTRAINT (GCON) Submenu */}
                  <div
                    className="relative"
                    onMouseEnter={() => setActiveParametricSubmenu('gcon')}
                  >
                    <button
                      onClick={() =>
                        setActiveParametricSubmenu(activeParametricSubmenu === 'gcon' ? null : 'gcon')
                      }
                      className={`w-full text-left px-3 py-1.5 flex items-center justify-between ${
                        activeParametricSubmenu === 'gcon'
                          ? 'bg-[#0078d7] text-white'
                          : isDark
                          ? 'hover:bg-zinc-700'
                          : 'hover:bg-[#c9ced4]'
                      }`}
                    >
                      <span className="flex items-center gap-2 font-medium">
                        <span className="w-3.5 text-center font-mono text-emerald-500 font-bold">⊥</span>
                        <span>Geometric Constraints (GCON)</span>
                      </span>
                      <span className="text-[10px]">▶</span>
                    </button>

                    {activeParametricSubmenu === 'gcon' && (
                      <ViewportSubmenu
                        className={`absolute left-full top-0 ml-0.5 w-60 rounded-xs shadow-2xl py-1 z-50 border ${
                          isDark
                            ? 'bg-[#4e5157] border-[#6a6e77] text-zinc-100'
                            : 'bg-[#f4f4f6] border-[#9a9ea4] text-zinc-900'
                        }`}
                      >
                        {(
                          [
                            { type: 'coincident', label: 'Coincident', glyph: '⊡', hint: 'Snap/link points' },
                            { type: 'parallel', label: 'Parallel', glyph: '//', hint: 'Match angles' },
                            { type: 'perpendicular', label: 'Perpendicular', glyph: '⊥', hint: '90° angle' },
                            { type: 'tangent', label: 'Tangent', glyph: '⌖', hint: 'Touch curve/circle' },
                            { type: 'concentric', label: 'Concentric', glyph: '◎', hint: 'Share center' },
                            { type: 'equal', label: 'Equal Size / Length', glyph: '=', hint: 'Equal W/H/R/Len' },
                            { type: 'symmetric', label: 'Symmetric', glyph: '◫', hint: 'Mirror pair' },
                            { type: 'horizontal', label: 'Horizontal', glyph: '—', hint: 'Align 0°' },
                            { type: 'vertical', label: 'Vertical', glyph: '|', hint: 'Align 90°' },
                            { type: 'fix', label: 'Fix Position', glyph: '🔒', hint: 'Lock anchor' },
                          ] as { type: GeometricConstraintType; label: string; glyph: string; hint: string }[]
                        ).map((gc) => (
                          <button
                            key={gc.type}
                            onClick={() => {
                              onAddGeomConstraint?.(gc.type);
                              setActiveMenu(null);
                              setActiveParametricSubmenu(null);
                            }}
                            className="w-full text-left px-3 py-1.5 hover:bg-[#0078d7] hover:text-white flex items-center justify-between gap-2"
                          >
                            <span className="flex items-center gap-2">
                              <span className="w-4 text-center font-mono font-bold text-emerald-500">{gc.glyph}</span>
                              <span>{gc.label}</span>
                            </span>
                            <span className="text-[10px] opacity-70">{gc.hint}</span>
                          </button>
                        ))}
                      </ViewportSubmenu>
                    )}
                  </div>

                  {/* 3. DIMCONSTRAINT (DCON) Submenu */}
                  <div
                    className="relative"
                    onMouseEnter={() => setActiveParametricSubmenu('dcon')}
                  >
                    <button
                      onClick={() =>
                        setActiveParametricSubmenu(activeParametricSubmenu === 'dcon' ? null : 'dcon')
                      }
                      className={`w-full text-left px-3 py-1.5 flex items-center justify-between ${
                        activeParametricSubmenu === 'dcon'
                          ? 'bg-[#0078d7] text-white'
                          : isDark
                          ? 'hover:bg-zinc-700'
                          : 'hover:bg-[#c9ced4]'
                      }`}
                    >
                      <span className="flex items-center gap-2 font-medium">
                        <span className="w-3.5 text-center font-mono text-blue-500 font-bold">↔</span>
                        <span>Dynamic Dimensions (DCON)</span>
                      </span>
                      <span className="text-[10px]">▶</span>
                    </button>

                    {activeParametricSubmenu === 'dcon' && (
                      <ViewportSubmenu
                        className={`absolute left-full top-0 ml-0.5 w-64 rounded-xs shadow-2xl py-1 z-50 border ${
                          isDark
                            ? 'bg-[#4e5157] border-[#6a6e77] text-zinc-100'
                            : 'bg-[#f4f4f6] border-[#9a9ea4] text-zinc-900'
                        }`}
                      >
                        {(
                          [
                            { kind: 'horizontal', label: 'Horizontal Width / Dist X', glyph: '↔' },
                            { kind: 'vertical', label: 'Vertical Height / Dist Y', glyph: '↕' },
                            { kind: 'aligned', label: 'Aligned / Length / Dist', glyph: '⤢' },
                            { kind: 'radius', label: 'Radius (R)', glyph: 'R' },
                            { kind: 'diameter', label: 'Diameter (Ø)', glyph: 'Ø' },
                            { kind: 'angular', label: 'Angular (∠)', glyph: '∠' },
                          ] as { kind: DimConstraintKind; label: string; glyph: string }[]
                        ).map((dc) => (
                          <button
                            key={dc.kind}
                            onClick={() => {
                              onAddDimConstraint?.(dc.kind);
                              setActiveMenu(null);
                              setActiveParametricSubmenu(null);
                            }}
                            className="w-full text-left px-3 py-1.5 hover:bg-[#0078d7] hover:text-white flex items-center justify-between gap-2"
                          >
                            <span className="flex items-center gap-2">
                              <span className="w-4 text-center font-mono font-bold text-blue-500">{dc.glyph}</span>
                              <span>{dc.label}</span>
                            </span>
                            <span className="font-mono text-[10px] opacity-70">DCON</span>
                          </button>
                        ))}
                        <div className={`h-px my-1 mx-2 ${isDark ? 'bg-zinc-600' : 'bg-zinc-300'}`} />
                        {(
                          [
                            { mode: 'auto', label: 'Pick Points (Auto H / V)', glyph: '⌖' },
                            { mode: 'horizontal', label: 'Pick Points — Horizontal', glyph: '↔' },
                            { mode: 'vertical', label: 'Pick Points — Vertical', glyph: '↕' },
                            { mode: 'aligned', label: 'Pick Points — Aligned', glyph: '⤢' },
                          ] as { mode: ParamPickMode; label: string; glyph: string }[]
                        ).map((pm) => (
                          <button
                            key={pm.mode}
                            onClick={() => {
                              onStartParamPick?.(pm.mode);
                              setActiveMenu(null);
                              setActiveParametricSubmenu(null);
                            }}
                            className="w-full text-left px-3 py-1.5 hover:bg-[#0078d7] hover:text-white flex items-center justify-between gap-2"
                          >
                            <span className="flex items-center gap-2">
                              <span className="w-4 text-center font-mono font-bold text-sky-400">{pm.glyph}</span>
                              <span>{pm.label}</span>
                            </span>
                            <span className="font-mono text-[10px] opacity-70">PICK</span>
                          </button>
                        ))}
                      </ViewportSubmenu>
                    )}
                  </div>

                  {/* 4. AUTOCONSTRAIN */}
                  <button
                    onMouseEnter={() => setActiveParametricSubmenu(null)}
                    onClick={() => {
                      onAutoConstrain?.();
                      setActiveMenu(null);
                    }}
                    className={`w-full text-left px-3 py-1.5 flex items-center justify-between ${
                      isDark ? 'hover:bg-[#0078d7] hover:text-white' : 'hover:bg-[#0078d7] hover:text-white'
                    }`}
                  >
                    <span className="flex items-center gap-2 font-medium">
                      <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                      <span>AutoConstrain Selected Objects</span>
                    </span>
                    <span className="font-mono text-[10px] opacity-75">AUTO</span>
                  </button>

                  <div className={`h-px my-1 mx-2 ${isDark ? 'bg-zinc-600' : 'bg-zinc-300'}`} />

                  {/* Quick GCON Shortcuts directly in menu for 1-click access */}
                  <div className={`px-3 py-0.5 text-[10px] uppercase tracking-wider font-semibold ${isDark ? 'text-zinc-400' : 'text-zinc-500'}`}>
                    Quick Apply (Selected Objects)
                  </div>
                  <div className="px-2 py-1 grid grid-cols-4 gap-1">
                    {(
                      [
                        { type: 'parallel', glyph: '//', title: 'Parallel (GCON)' },
                        { type: 'perpendicular', glyph: '⊥', title: 'Perpendicular (GCON)' },
                        { type: 'tangent', glyph: '⌖', title: 'Tangent (GCON)' },
                        { type: 'concentric', glyph: '◎', title: 'Concentric (GCON)' },
                        { type: 'coincident', glyph: '⊡', title: 'Coincident (GCON)' },
                        { type: 'equal', glyph: '=', title: 'Equal (GCON)' },
                        { type: 'symmetric', glyph: '◫', title: 'Symmetric (GCON)' },
                        { type: 'fix', glyph: '🔒', title: 'Fix Position' },
                      ] as { type: GeometricConstraintType; glyph: string; title: string }[]
                    ).map((q) => (
                      <button
                        key={q.type}
                        onClick={() => {
                          onAddGeomConstraint?.(q.type);
                          setActiveMenu(null);
                        }}
                        title={q.title}
                        className={`py-1 rounded-xs border text-center font-mono text-[11px] font-bold transition ${
                          isDark
                            ? 'bg-[#3d4047] border-[#5b606b] hover:bg-[#0078d7] hover:text-white'
                            : 'bg-white border-[#c4c8cf] hover:bg-[#0078d7] hover:text-white'
                        }`}
                      >
                        {q.glyph}
                      </button>
                    ))}
                  </div>

                  <div className={`h-px my-1 mx-2 ${isDark ? 'bg-zinc-600' : 'bg-zinc-300'}`} />

                  {/* Visibility & Management */}
                  <button
                    onMouseEnter={() => setActiveParametricSubmenu(null)}
                    onClick={() => {
                      onToggleShowConstraints?.();
                      setActiveMenu(null);
                    }}
                    className={`w-full text-left px-3 py-1.5 flex items-center justify-between ${
                      isDark ? 'hover:bg-zinc-700' : 'hover:bg-[#c9ced4]'
                    }`}
                  >
                    <span className="flex items-center gap-2">
                      <span className="w-3.5 h-3.5 flex items-center justify-center">
                        {(parametricState?.showConstraints ?? true) && <Check className="w-3.5 h-3.5 stroke-[2.5]" />}
                      </span>
                      <span>Show Constraint Badges &amp; Dims</span>
                    </span>
                    <span className="text-[10px] font-mono opacity-70">
                      {(parametricState?.dimConstraints.length || 0) + (parametricState?.geomConstraints.length || 0)}
                    </span>
                  </button>

                  <button
                    onMouseEnter={() => setActiveParametricSubmenu(null)}
                    onClick={() => {
                      onSolveConstraints?.();
                      setActiveMenu(null);
                    }}
                    className={`w-full text-left px-3 py-1.5 flex items-center gap-2 ${
                      isDark ? 'hover:bg-zinc-700' : 'hover:bg-[#c9ced4]'
                    }`}
                  >
                    <span className="w-3.5 h-3.5" />
                    <span>Re-Solve All Constraints &amp; Formulas</span>
                  </button>

                  <button
                    onMouseEnter={() => setActiveParametricSubmenu(null)}
                    onClick={() => {
                      onClearSelectedConstraints?.();
                      setActiveMenu(null);
                    }}
                    className={`w-full text-left px-3 py-1.5 flex items-center gap-2 ${
                      isDark ? 'hover:bg-zinc-700' : 'hover:bg-[#c9ced4]'
                    }`}
                  >
                    <span className="w-3.5 h-3.5" />
                    <span>Remove Constraints on Selection</span>
                  </button>

                  <button
                    onMouseEnter={() => setActiveParametricSubmenu(null)}
                    onClick={() => {
                      onClearAllConstraints?.();
                      setActiveMenu(null);
                    }}
                    className={`w-full text-left px-3 py-1.5 flex items-center gap-2 text-red-500 ${
                      isDark ? 'hover:bg-zinc-700' : 'hover:bg-[#c9ced4]'
                    }`}
                  >
                    <span className="w-3.5 h-3.5" />
                    <span>Delete All Constraints</span>
                  </button>
                </ViewportDropdown>
              )}

              {/* 3D Modeling Dropdown Menu */}
              {activeMenu === 'modeling3d' && item.key === 'modeling3d' && (
                <ViewportDropdown
                  className={`absolute left-0 top-full mt-0.5 w-64 rounded-xs shadow-xl py-1 z-50 text-xs border ${
                    isDark
                      ? 'bg-[#4e5157] border-[#6a6e77] text-zinc-100'
                      : 'bg-[#f4f4f6] border-[#9a9ea4] text-zinc-900'
                  }`}
                >
                  <button
                    onMouseEnter={() => setActive3DSubmenu(null)}
                    onClick={() => {
                      on3DAction?.('open');
                      setActiveMenu(null);
                    }}
                    className={`w-full text-left px-3 py-1.5 flex items-center justify-between ${
                      isDark ? 'hover:bg-zinc-700' : 'hover:bg-[#c9ced4]'
                    }`}
                  >
                    <span className="flex items-center gap-2 font-semibold">
                      <Box className="w-3.5 h-3.5 text-sky-500" />
                      <span>Open 3D Modeling Studio</span>
                    </span>
                  </button>

                  <div className={`h-px my-1 ${isDark ? 'bg-zinc-600' : 'bg-zinc-300'}`} />

                  {/* 1. Modeling */}
                  <div className="relative" onMouseEnter={() => setActive3DSubmenu('modeling')}>
                    <button
                      onClick={() => {
                        on3DAction?.('section', 'modeling');
                        setActiveMenu(null);
                      }}
                      className={`w-full text-left px-3 py-1.5 flex items-center justify-between ${
                        isDark ? 'hover:bg-zinc-700' : 'hover:bg-[#c9ced4]'
                      }`}
                    >
                      <span className="flex items-center gap-2">
                        <span className="w-4 h-4 rounded-xs bg-sky-500/15 text-sky-500 text-[10px] font-bold flex items-center justify-center">
                          1
                        </span>
                        <span>Modeling</span>
                      </span>
                      <span className="text-[10px] opacity-70">▶</span>
                    </button>
                    {active3DSubmenu === 'modeling' && (
                      <ViewportSubmenu
                        className={`absolute left-full top-0 ml-0.5 w-56 max-h-96 overflow-y-auto rounded-xs shadow-xl py-1 z-50 border ${
                          isDark
                            ? 'bg-[#4e5157] border-[#6a6e77] text-zinc-100'
                            : 'bg-[#f4f4f6] border-[#9a9ea4] text-zinc-900'
                        }`}
                      >
                        <button
                          onClick={() => {
                            on3DAction?.('extrude_2d');
                            setActiveMenu(null);
                          }}
                          className="w-full text-left px-3 py-1.5 hover:bg-[#0078d7] hover:text-white flex items-center justify-between font-medium"
                        >
                          <span>Extrude 2D Selection → 3D</span>
                        </button>
                        <div className={`h-px my-1 ${isDark ? 'bg-zinc-600' : 'bg-zinc-300'}`} />
                        {PRIMITIVE_CATALOG.map((prim) => (
                          <button
                            key={prim.kind}
                            onClick={() => {
                              on3DAction?.('primitive', prim.kind);
                              setActiveMenu(null);
                            }}
                            className="w-full text-left px-3 py-1 hover:bg-[#0078d7] hover:text-white flex items-center justify-between"
                          >
                            <span>Add {prim.label}</span>
                            <span className="text-[10px] opacity-60 capitalize">{prim.group}</span>
                          </button>
                        ))}
                      </ViewportSubmenu>
                    )}
                  </div>

                  {/* 2. Modifiers */}
                  <div className="relative" onMouseEnter={() => setActive3DSubmenu('modifiers')}>
                    <button
                      onClick={() => {
                        on3DAction?.('section', 'modifiers');
                        setActiveMenu(null);
                      }}
                      className={`w-full text-left px-3 py-1.5 flex items-center justify-between ${
                        isDark ? 'hover:bg-zinc-700' : 'hover:bg-[#c9ced4]'
                      }`}
                    >
                      <span className="flex items-center gap-2">
                        <span className="w-4 h-4 rounded-xs bg-amber-500/15 text-amber-500 text-[10px] font-bold flex items-center justify-center">
                          2
                        </span>
                        <span>Modifiers</span>
                      </span>
                      <span className="text-[10px] opacity-70">▶</span>
                    </button>
                    {active3DSubmenu === 'modifiers' && (
                      <ViewportSubmenu
                        className={`absolute left-full top-0 ml-0.5 w-60 max-h-96 overflow-y-auto rounded-xs shadow-xl py-1 z-50 border ${
                          isDark
                            ? 'bg-[#4e5157] border-[#6a6e77] text-zinc-100'
                            : 'bg-[#f4f4f6] border-[#9a9ea4] text-zinc-900'
                        }`}
                      >
                        {MODIFIER_CATALOG.map((mod) => (
                          <button
                            key={mod.type}
                            onClick={() => {
                              on3DAction?.('modifier', mod.type);
                              setActiveMenu(null);
                            }}
                            className="w-full text-left px-3 py-1.5 hover:bg-[#0078d7] hover:text-white flex flex-col"
                          >
                            <span className="font-medium">{mod.label}</span>
                            <span className="text-[10px] opacity-75">{mod.summary}</span>
                          </button>
                        ))}
                      </ViewportSubmenu>
                    )}
                  </div>

                  {/* 3. Materials */}
                  <div className="relative" onMouseEnter={() => setActive3DSubmenu('materials')}>
                    <button
                      onClick={() => {
                        on3DAction?.('section', 'materials');
                        setActiveMenu(null);
                      }}
                      className={`w-full text-left px-3 py-1.5 flex items-center justify-between ${
                        isDark ? 'hover:bg-zinc-700' : 'hover:bg-[#c9ced4]'
                      }`}
                    >
                      <span className="flex items-center gap-2">
                        <span className="w-4 h-4 rounded-xs bg-emerald-500/15 text-emerald-500 text-[10px] font-bold flex items-center justify-center">
                          3
                        </span>
                        <span>Materials</span>
                      </span>
                      <span className="text-[10px] opacity-70">▶</span>
                    </button>
                    {active3DSubmenu === 'materials' && (
                      <ViewportSubmenu
                        className={`absolute left-full top-0 ml-0.5 w-52 max-h-96 overflow-y-auto rounded-xs shadow-xl py-1 z-50 border ${
                          isDark
                            ? 'bg-[#4e5157] border-[#6a6e77] text-zinc-100'
                            : 'bg-[#f4f4f6] border-[#9a9ea4] text-zinc-900'
                        }`}
                      >
                        {MATERIAL_PRESET_ORDER.map((presetId) => {
                          const preset = MATERIAL_PRESETS[presetId];
                          return (
                            <button
                              key={presetId}
                              onClick={() => {
                                on3DAction?.('material', presetId);
                                setActiveMenu(null);
                              }}
                              className="w-full text-left px-3 py-1.5 hover:bg-[#0078d7] hover:text-white flex items-center gap-2"
                            >
                              <span
                                className="w-3.5 h-3.5 rounded-full border border-black/20 shrink-0"
                                style={{ background: preset.swatchCss }}
                              />
                              <span>{preset.label}</span>
                            </button>
                          );
                        })}
                      </ViewportSubmenu>
                    )}
                  </div>
                </ViewportDropdown>
              )}

              {/* Help Dropdown Menu */}
              {activeMenu === 'help' && item.key === 'help' && (
                <ViewportDropdown
                  className={`absolute left-0 top-full mt-0.5 w-60 rounded-xs shadow-xl py-1 z-50 text-xs ${
                    isDark ? 'bg-[#4e5157] border border-[#6a6e77] text-zinc-100' : 'bg-[#f5f5f7] border border-[#a1a5ab] text-zinc-800'
                  }`}
                  onClick={() => setActiveMenu(null)}
                >
                  <button
                    onClick={() => onToggleDocker('hints')}
                    className="w-full text-left px-3 py-1.5 hover:bg-[#0078d7] hover:text-white flex justify-between items-center"
                  >
                    <span>TraceDraw User Guide</span>
                    <span className="font-mono text-[10px] opacity-70">F1</span>
                  </button>
                  <button
                    onClick={() => onToggleDocker('hints')}
                    className="w-full text-left px-3 py-1.5 hover:bg-[#0078d7] hover:text-white flex justify-between items-center"
                  >
                    <span>NuraDraw Shortcuts</span>
                  </button>
                  <button
                    onClick={() => onToggleDocker('hints')}
                    className="w-full text-left px-3 py-1.5 hover:bg-[#0078d7] hover:text-white flex justify-between items-center"
                  >
                    <span>Snapping & Snapping Engine Guide</span>
                  </button>
                  <div className={`h-px my-1 ${isDark ? 'bg-zinc-700' : 'bg-zinc-300'}`} />
                  <div className="px-3 py-1.5 text-zinc-500 text-[10.5px]">
                    <div className="font-semibold text-zinc-700 dark:text-zinc-300">NuraDraw Vector Studio</div>
                    <div>High-precision vector editor with magnetic node snapping.</div>
                  </div>
                </ViewportDropdown>
              )}
            </div>
          ))}
        </div>

        {/* Right side: Project Timer & Real-time collaboration */}
        <div className={`flex items-center space-x-2 ${isDark ? 'text-zinc-200' : 'text-zinc-600'}`}>
          <button
            onClick={() => onToggleProjectTimer?.()}
            title="Open / Toggle Project Timer Window"
            className={`flex items-center space-x-1.5 px-2 py-0.5 rounded-xs border text-[11px] transition cursor-pointer ${
              showProjectTimer
                ? isDark
                  ? 'bg-[#5c6068] border-sky-400 text-white'
                  : 'bg-[#d0e1f9] border-[#7da2ce] text-zinc-900'
                : isDark
                ? 'bg-[#53575f] border-[#6a6e77] text-zinc-100 hover:bg-[#5e626b]'
                : 'bg-[#e2e4e8] border-zinc-300 text-zinc-800 hover:bg-[#d5d8de]'
            }`}
          >
            <span
              className={`w-2 h-2 rounded-full ${
                projectTimerStatus === 'running'
                  ? 'bg-emerald-500 animate-pulse'
                  : projectTimerStatus === 'paused'
                  ? 'bg-amber-500'
                  : 'bg-zinc-400'
              }`}
            />
            <Timer className="w-3 h-3 text-[#38bdf8]" />
            <span className="font-mono text-[10.5px] font-semibold tabular-nums">
              {formatDurationHMS(projectTimerSeconds)}
            </span>
          </button>
        </div>
      </div>

      {show3DModelingTab && !showWelcomeScreen && ribbon3DProps ? (
        <Nura3DRibbon theme={theme} {...ribbon3DProps} />
      ) : (
        <>
      {/* =========================================================================
          ROW 2: NuraDraw Standard Command Bar (Exact Icons from Screenshot)
          ========================================================================= */}
      <div className={`h-8 border-b px-1.5 flex items-center gap-1 relative z-20 ${
        isDark ? 'nura-dark-bar bg-[#4d5056] border-[#646870] text-zinc-100' : 'bg-[#ebecee] border-[#cfd1d6] text-zinc-900'
      }`}>
        {/* New Document */}
        <button onClick={onNewDocument} title="New Document (Ctrl+N)" className="p-1 hover:bg-[#dbe0e6] rounded-xs border border-transparent hover:border-zinc-300">
          <IconDocNew className="w-4 h-4" />
        </button>

        {/* Open Document with dropdown */}
        <div className="flex items-center">
          <button onClick={onOpenJSON} title="Open Document (Ctrl+O)" className="p-1 hover:bg-[#dbe0e6] rounded-l-xs border border-transparent hover:border-zinc-300">
            <IconFolderOpen className="w-4 h-4" />
          </button>
          <button onClick={onOpenJSON} className="p-0.5 hover:bg-[#dbe0e6] rounded-r-xs text-zinc-600">
            <ChevronDown className="w-2.5 h-2.5" />
          </button>
        </div>

        {/* Save */}
        <button
          onClick={() => (onSave || (() => onExport('ndr')))()}
          title="Save Document (.ndr) (Ctrl+S)"
          className="p-1 hover:bg-[#dbe0e6] rounded-xs border border-transparent hover:border-zinc-300"
        >
          <IconSaveDisk className="w-4 h-4" />
        </button>

        {/* Cloud Open & Cloud Save */}
        <button onClick={onOpenFromCloud || onOpenJSON} title="Open from Cloud" className="p-1 hover:bg-[#dbe0e6] rounded-xs border border-transparent hover:border-zinc-300">
          <IconCloudOpen className="w-4 h-4" />
        </button>
        <button onClick={onSaveToCloud || (() => onExport('ndr'))} title="Save to Cloud" className="p-1 hover:bg-[#dbe0e6] rounded-xs border border-transparent hover:border-zinc-300">
          <IconCloudSave className="w-4 h-4" />
        </button>

        {/* Print */}
        <button onClick={() => (onPrint || (() => window.print()))()} title="Print Document (Ctrl+P)" className="p-1 hover:bg-[#dbe0e6] rounded-xs border border-transparent hover:border-zinc-300">
          <IconPrinter className="w-4 h-4" />
        </button>

        {/* Divider */}
        <div className="h-5 w-px bg-[#c2c5cb] mx-0.5" />

        {/* Cut, Copy, Paste, Delete */}
        <button
          onClick={onCut}
          disabled={!selectedObject}
          title="Cut (Ctrl+X)"
          className="p-1 hover:bg-[#dbe0e6] dark:hover:bg-zinc-700 rounded-xs border border-transparent hover:border-zinc-300 dark:hover:border-zinc-600 disabled:opacity-40 transition"
        >
          <IconCut className="w-4 h-4" />
        </button>
        <button
          onClick={onCopy}
          disabled={!selectedObject}
          title="Copy (Ctrl+C)"
          className="p-1 hover:bg-[#dbe0e6] dark:hover:bg-zinc-700 rounded-xs border border-transparent hover:border-zinc-300 dark:hover:border-zinc-600 disabled:opacity-40 transition"
        >
          <IconCopyDoc className="w-4 h-4" />
        </button>
        <button
          onClick={onPaste}
          disabled={!canPaste}
          title="Paste (Ctrl+V)"
          className="p-1 hover:bg-[#dbe0e6] dark:hover:bg-zinc-700 rounded-xs border border-transparent hover:border-zinc-300 dark:hover:border-zinc-600 disabled:opacity-40 transition"
        >
          <IconPasteDoc className="w-4 h-4" />
        </button>
        <button
          onClick={onDelete}
          disabled={!selectedObject}
          title="Delete (Delete)"
          className="p-1 hover:bg-[#dbe0e6] dark:hover:bg-zinc-700 rounded-xs border border-transparent hover:border-zinc-300 dark:hover:border-zinc-600 disabled:opacity-40 transition"
        >
          <IconTrashDelete className="w-4 h-4" />
        </button>

        {/* Divider */}
        <div className="h-5 w-px bg-[#c2c5cb] mx-0.5" />

        {/* Undo / Redo */}
        <div className="flex items-center">
          <button
            onClick={onUndo}
            disabled={!canUndo}
            title="Undo (Ctrl+Z)"
            className="p-1 hover:bg-[#dbe0e6] rounded-xs text-zinc-700 disabled:opacity-30"
          >
            <Undo2 className="w-3.5 h-3.5" />
          </button>
          <ChevronDown className="w-2.5 h-2.5 text-zinc-500 mr-1 cursor-pointer" />
          <button
            onClick={onRedo}
            disabled={!canRedo}
            title="Redo (Ctrl+Y)"
            className="p-1 hover:bg-[#dbe0e6] rounded-xs text-zinc-700 disabled:opacity-30"
          >
            <Redo2 className="w-3.5 h-3.5" />
          </button>
          <ChevronDown className="w-2.5 h-2.5 text-zinc-500 cursor-pointer" />
        </div>

        {/* Divider */}
        <div className="h-5 w-px bg-[#c2c5cb] mx-0.5" />

        {/* Import, Export, Export PDF */}
        <button onClick={onImport || onOpenJSON} title="Import (Ctrl+I)" className="p-1 hover:bg-[#dbe0e6] rounded-xs border border-transparent hover:border-zinc-300">
          <IconImportArrow className="w-4 h-4" />
        </button>
        <button onClick={() => onExport('svg')} title="Export Vector SVG (Ctrl+E)" className="p-1 hover:bg-[#dbe0e6] rounded-xs border border-transparent hover:border-zinc-300">
          <IconExportArrow className="w-4 h-4" />
        </button>
        <button onClick={() => onExport('pdf')} title="Publish To PDF" className="p-1 hover:bg-[#dbe0e6] rounded-xs border border-transparent hover:border-zinc-300">
          <IconExportPdf className="w-4 h-4" />
        </button>
        <button
          onClick={() => onOpenQrCode?.()}
          title="Insert Vector QR Code Generator"
          className="p-1 hover:bg-[#dbe0e6] dark:hover:bg-zinc-700 rounded-xs border border-transparent hover:border-zinc-300 dark:hover:border-zinc-600 flex items-center gap-1 text-zinc-800 dark:text-zinc-200 transition"
        >
          <QrCode className="w-4 h-4 text-[#0078d7]" />
        </button>

        {/* Divider */}
        <div className="h-5 w-px bg-[#c2c5cb] mx-0.5" />

        {/* Zoom Level Dropdown (Includes To Page, To Width, To Height, To Fit & up to 409,600%) */}
        <div className="flex items-center bg-white border border-[#abadb3] rounded-xs px-1.5 py-0.5 h-6">
          <select
            value={Math.max(1, Math.round(zoomLevel * 100))}
            onChange={(e) => {
              const val = e.target.value;
              if (val === 'to_page' || val === 'to_width' || val === 'to_height' || val === 'to_fit') {
                onZoomMode?.(val);
              } else {
                onZoomSet(Math.min(4096, Math.max(0.01, Number(val) / 100)));
              }
            }}
            title="Zoom Levels (To Page, To Width, To Height, To Fit, or %)"
            className="text-xs text-zinc-900 bg-transparent outline-none cursor-pointer pr-1 font-sans"
          >
            <optgroup label="Fit Options">
              <option value="to_page">To Page (Shift+F4)</option>
              <option value="to_width">To Width</option>
              <option value="to_height">To Height</option>
              <option value="to_fit">To Fit (F4)</option>
            </optgroup>
            <optgroup label="Zoom Levels">
              {(() => {
                const curPct = Math.max(1, Math.round(zoomLevel * 100));
                const presets = [
                  1, 5, 10, 25, 50, 75, 100, 150, 200, 400, 800, 1600, 3200, 6400, 12800, 25600, 50000, 100000, 200000, 409600,
                ];
                const list = presets.includes(curPct)
                  ? presets
                  : [...presets, curPct].sort((a, b) => a - b);
                return list.map((pct) => (
                  <option key={pct} value={pct}>
                    {pct.toLocaleString()}%
                  </option>
                ));
              })()}
            </optgroup>
          </select>
        </div>

        {/* Full Screen Preview F9 */}
        <button onClick={onZoomFit} title="Full-Screen Preview (F9)" className="p-1 hover:bg-[#dbe0e6] rounded-xs border border-transparent hover:border-zinc-300">
          <IconFullScreenF9 className="w-4 h-4" />
        </button>

        {/* Divider */}
        <div className="h-5 w-px bg-[#c2c5cb] mx-0.5" />

        {/* Show Rulers, Grid, Guidelines */}
        <button
          onClick={onToggleRulers}
          title="Show Rulers"
          className={`p-1 rounded-xs border ${showRulers ? 'bg-[#d0e1f9] border-[#7da2ce]' : 'hover:bg-[#dbe0e6] border-transparent'}`}
        >
          <IconRulersEye className="w-4 h-4" />
        </button>
        <button
          onClick={onToggleGrid}
          title="Show Grid"
          className={`p-1 rounded-xs border ${showGrid ? 'bg-[#d0e1f9] border-[#7da2ce]' : 'hover:bg-[#dbe0e6] border-transparent'}`}
        >
          <IconGridEye className="w-4 h-4" />
        </button>
        <button
          title="Show Guidelines"
          className="p-1 hover:bg-[#dbe0e6] rounded-xs border border-transparent hover:border-zinc-300"
        >
          <IconGuidelinesEye className="w-4 h-4" />
        </button>

        {/* Divider */}
        <div className="h-5 w-px bg-[#c2c5cb] mx-0.5" />

        {/* Snap Off & Snap To */}
        <div className="relative flex items-center">
          {/* Master Snap Button: NuraDraw Snap Off / Snap On toggle */}
          <button
            onClick={() => onUpdateSnapConfig({ enabled: !snapConfig.enabled })}
            title={
              snapConfig.enabled
                ? 'Snap Off (Click to turn snapping off)'
                : 'Snap On (Click to turn snapping on)'
            }
            className={`p-1 rounded-xs border transition-colors ${
              snapConfig.enabled
                ? isDark
                  ? 'bg-blue-900/40 border-blue-500/60 text-blue-300'
                  : 'bg-[#d0e1f9] border-[#7da2ce] text-[#004e98]'
                : isDark
                ? 'hover:bg-zinc-700 border-transparent text-zinc-500 opacity-60'
                : 'hover:bg-[#dbe0e6] border-transparent text-zinc-400 opacity-60'
            }`}
          >
            <IconSnapToggle className="w-4 h-4" active={snapConfig.enabled} />
          </button>

          {/* AutoCAD-style Ortho Mode Toggle */}
          <button
            onClick={() => onUpdateSnapConfig({ orthoMode: !snapConfig.orthoMode })}
            aria-pressed={!!snapConfig.orthoMode}
            title={
              snapConfig.orthoMode
                ? 'Ortho Mode ON (Shift+F8) — Constrained to 0° / 90° (Hold Shift to temporarily unlock)'
                : 'Ortho Mode OFF (Shift+F8) — Click to restrict drawing & moves to 0° / 90° like AutoCAD'
            }
            className={`ml-0.5 px-1.5 py-0.5 rounded-xs border transition-colors flex items-center gap-1 text-[10px] font-mono font-semibold ${
              snapConfig.orthoMode
                ? isDark
                  ? 'bg-cyan-900/50 border-cyan-500/70 text-cyan-200'
                  : 'bg-[#d0e8f9] border-[#5b9bd5] text-[#004e98]'
                : isDark
                ? 'hover:bg-zinc-700 border-transparent text-zinc-400'
                : 'hover:bg-[#dbe0e6] border-transparent text-zinc-600'
            }`}
          >
            <svg className="w-3.5 h-3.5 shrink-0" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="square" strokeLinejoin="miter">
              <path d="M3 2.5V13H13.5" />
              <path d="M3 8.5H7.5V13" strokeWidth="1.2" opacity="0.85" />
            </svg>
            <span>ORTHO</span>
          </button>

          {/* Snap To Dropdown trigger */}
          <div className="relative">
            <button
              ref={snapButtonRef}
              onClick={handleToggleSnapMenu}
              className={`flex items-center text-xs px-1.5 py-0.5 rounded-xs cursor-pointer border transition-colors ${
                snapMenuOpen
                  ? isDark
                    ? 'bg-[#5c6068] border-[#747982] text-white'
                    : 'bg-[#c9d0d8] border-[#a1a5ab] text-black font-medium'
                  : isDark
                  ? 'text-zinc-100 hover:bg-[#5c6068] border-transparent hover:border-[#6e737d]'
                  : 'text-zinc-800 hover:bg-[#dbe0e6] border-transparent hover:border-zinc-300'
              }`}
            >
              <span>Snap <u>T</u>o</span>
              <ChevronDown className="w-2.5 h-2.5 ml-1" />
            </button>

            {/* Snap To Dropdown Popover */}
            {snapMenuOpen && (
              <>
                <div
                  className="fixed inset-0 z-[99]"
                  onClick={() => setSnapMenuOpen(false)}
                />
                <ViewportDropdown
                  className={`fixed w-60 rounded-xs shadow-2xl py-1.5 z-[100] text-xs border ${
                    isDark ? 'bg-[#4e5157] border-[#6a6e77] text-zinc-100' : 'bg-[#f5f5f7] border-[#a1a5ab] text-zinc-800'
                  }`}
                  style={{
                    top: `${snapMenuPos.top}px`,
                    left: `${snapMenuPos.left}px`,
                    fontFamily: 'Segoe UI, Tahoma, sans-serif'
                  }}
                >
                  <div className={`px-3 py-1 font-semibold text-[10px] uppercase tracking-wider ${isDark ? 'text-zinc-400' : 'text-zinc-500'}`}>
                    Snap To
                  </div>
                  <div className={`h-px my-0.5 ${isDark ? 'bg-zinc-700' : 'bg-zinc-200'}`} />

                  {/* Document Grid */}
                  <button
                    onClick={() => onUpdateSnapConfig({ snapToGrid: !snapConfig.snapToGrid })}
                    className={`w-full text-left px-3 py-1.5 flex justify-between items-center ${
                      isDark ? 'hover:bg-blue-600 hover:text-white' : 'hover:bg-[#0078d7] hover:text-white'
                    }`}
                  >
                    <div className="flex items-center space-x-2">
                      <span className="w-4 flex items-center justify-center">
                        {snapConfig.snapToGrid && <Check className="w-3.5 h-3.5 text-blue-500 group-hover:text-white" />}
                      </span>
                      <span>Document <u>G</u>rid</span>
                    </div>
                    <span className="font-mono text-[10px] opacity-70">Ctrl+Y</span>
                  </button>

                  {/* Objects */}
                  <button
                    onClick={() => onUpdateSnapConfig({ snapToObjects: !snapConfig.snapToObjects })}
                    className={`w-full text-left px-3 py-1.5 flex justify-between items-center ${
                      isDark ? 'hover:bg-blue-600 hover:text-white' : 'hover:bg-[#0078d7] hover:text-white'
                    }`}
                  >
                    <div className="flex items-center space-x-2">
                      <span className="w-4 flex items-center justify-center">
                        {snapConfig.snapToObjects && <Check className="w-3.5 h-3.5 text-blue-500 group-hover:text-white" />}
                      </span>
                      <span><u>O</u>bjects</span>
                    </div>
                    <span className="font-mono text-[10px] opacity-70">Alt+Z</span>
                  </button>

                  {/* Page */}
                  <button
                    onClick={() => onUpdateSnapConfig({ snapToPage: !snapConfig.snapToPage })}
                    className={`w-full text-left px-3 py-1.5 flex justify-between items-center ${
                      isDark ? 'hover:bg-blue-600 hover:text-white' : 'hover:bg-[#0078d7] hover:text-white'
                    }`}
                  >
                    <div className="flex items-center space-x-2">
                      <span className="w-4 flex items-center justify-center">
                        {snapConfig.snapToPage && <Check className="w-3.5 h-3.5 text-blue-500 group-hover:text-white" />}
                      </span>
                      <span><u>P</u>age</span>
                    </div>
                  </button>

                  {/* AutoCAD Ortho Mode */}
                  <button
                    onClick={() => onUpdateSnapConfig({ orthoMode: !snapConfig.orthoMode })}
                    className={`w-full text-left px-3 py-1.5 flex justify-between items-center ${
                      isDark ? 'hover:bg-blue-600 hover:text-white' : 'hover:bg-[#0078d7] hover:text-white'
                    }`}
                  >
                    <div className="flex items-center space-x-2">
                      <span className="w-4 flex items-center justify-center">
                        {snapConfig.orthoMode && <Check className="w-3.5 h-3.5 text-cyan-500 group-hover:text-white" />}
                      </span>
                      <span><u>O</u>rtho Mode (90°)</span>
                    </div>
                    <span className="font-mono text-[10px] opacity-70">Shift+F8</span>
                  </button>

                  <div className={`h-px my-1 ${isDark ? 'bg-zinc-700' : 'bg-zinc-300'}`} />

                  {/* Master Snapping Switch */}
                  <button
                    onClick={() => onUpdateSnapConfig({ enabled: !snapConfig.enabled })}
                    className={`w-full text-left px-3 py-1.5 flex justify-between items-center font-medium ${
                      isDark ? 'hover:bg-blue-600 hover:text-white' : 'hover:bg-[#0078d7] hover:text-white'
                    }`}
                  >
                    <div className="flex items-center space-x-2">
                      <span className="w-4 flex items-center justify-center">
                        {snapConfig.enabled && <Check className="w-3.5 h-3.5 text-emerald-500" />}
                      </span>
                      <span>Snapping {snapConfig.enabled ? 'On' : 'Off'}</span>
                    </div>
                    <span className={`text-[10px] font-mono px-1.5 py-0.5 rounded ${
                      snapConfig.enabled ? 'bg-emerald-500/20 text-emerald-400' : 'bg-zinc-500/20 text-zinc-400'
                    }`}>
                      {snapConfig.enabled ? 'Active' : 'Off'}
                    </span>
                  </button>
                </ViewportDropdown>
              </>
            )}
          </div>
        </div>

        {/* Options / Settings Gear */}
        <button
          onClick={onOpenSettings}
          title="Options & Settings (Ctrl+J)"
          className={`p-1 rounded-xs border border-transparent ${
            isDark ? 'hover:bg-zinc-700 hover:border-zinc-600 text-zinc-300' : 'hover:bg-[#dbe0e6] hover:border-zinc-300 text-zinc-700'
          }`}
        >
          <Settings className="w-4 h-4" />
        </button>

        {/* Quick Theme Toggle (Light / Dark) */}
        <button
          onClick={onToggleTheme}
          title={`Switch to ${theme === 'dark' ? 'Light' : 'Dark'} Theme`}
          className={`p-1 rounded-xs border border-transparent ${
            isDark ? 'hover:bg-zinc-700 hover:border-zinc-600 text-amber-400' : 'hover:bg-[#dbe0e6] hover:border-zinc-300 text-indigo-600'
          }`}
        >
          {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
        </button>

        {/* Docker Quick View Toggle */}
        <button
          onClick={() => onToggleDocker('objects')}
          title="Toggle Objects Docker"
          className={`p-1 rounded-xs border border-transparent ${
            activeDockers.includes('objects')
              ? 'bg-[#d0e1f9] border-[#7da2ce] text-[#004e98]'
              : isDark
              ? 'hover:bg-zinc-700 hover:border-zinc-600 text-zinc-300'
              : 'hover:bg-[#dbe0e6] hover:border-zinc-300 text-zinc-700'
          }`}
        >
          <Layers className="w-4 h-4" />
        </button>

        {/* AI Generate Button (Exact from TraceDraw image_2b0a935b.png) */}
        <button
          onClick={() => onToggleDocker('ai_generate')}
          title="AI Vector Generation"
          className="flex items-center text-xs text-sky-700 dark:text-sky-300 px-2 py-0.5 hover:bg-sky-100 dark:hover:bg-sky-950/60 rounded-xs cursor-pointer border border-sky-300 dark:border-sky-700 font-medium ml-1 transition"
        >
          <Sparkles className="w-3.5 h-3.5 mr-1 text-sky-500" />
          <span>AI Generate</span>
          <ChevronDown className="w-2.5 h-2.5 ml-1 opacity-70" />
        </button>
      </div>

      {/* =========================================================================
          ROW 3: Exact NuraDraw Property Bar (Matches Screenshot)
          ========================================================================= */}
      <div className={`h-9 px-2 flex items-center gap-2 overflow-x-auto text-xs border-t ${
        isDark ? 'nura-dark-bar bg-[#52555c] border-[#676b73] text-zinc-100' : 'bg-[#ebecee] border-[#f5f6f8]'
      }`}>
        {activeTool === 'shape' ? (
          /* Shape Tool (F10): NuraDraw Curve & Node Editing Property Bar */
          <div className="flex items-center gap-1.5 w-full shrink-0">
            <div className="flex items-center gap-1 pr-1.5 border-r border-[#c2c5cb] shrink-0">
              <Spline className="w-3.5 h-3.5 text-[#0078d7]" />
              <span className="font-semibold text-[11px] text-zinc-800">Shape Tool (F10)</span>
            </div>

            {curveEditState?.isCurveObject ? (
              <>
                {Boolean((selectedObject as any)?.originalTextData) && (
                  <button
                    type="button"
                    onClick={() => onTextAction?.('make_text_editable')}
                    title="Convert this curve back into live editable text"
                    className="px-2 h-6 bg-[#e5f1fb] hover:bg-[#cce4f7] border border-[#0078d7] text-[#005a9e] rounded-xs flex items-center gap-1 text-[11px] font-semibold shrink-0 cursor-pointer"
                  >
                    <Type className="w-3.5 h-3.5" />
                    <span>Edit as Text</span>
                  </button>
                )}
                {/* Manual Add Point Mode (Click anywhere) + Add / Delete Nodes */}
                <div className="flex items-center bg-[#f0f1f3] border border-[#abadb3] rounded-xs p-0.5 gap-0.5 shrink-0">
                  <button
                    onClick={() => onCurveAction?.('toggle_add_node_mode')}
                    title="Interactive Add Point Mode: Click anywhere on any curve segment to insert a node, or click on canvas to extend open curves (Alt+Click / Double-Click also adds points)"
                    className={`px-1.5 h-6 flex items-center gap-1 rounded-xs font-medium transition cursor-pointer ${
                      curveEditState.addNodeMode
                        ? 'bg-[#dcfce7] border border-[#16a34a] text-[#14532d] font-semibold shadow-2xs'
                        : 'hover:bg-[#dbe0e6] text-zinc-900'
                    }`}
                  >
                    <svg className="w-3.5 h-3.5" viewBox="0 0 16 16" fill="none">
                      <path d="M2 12C5 4.5 11 4.5 14 12" stroke="currentColor" strokeWidth="1.3" />
                      <rect x="6.4" y="4.8" width="3.2" height="3.2" fill="#107C10" stroke="#FFFFFF" strokeWidth="0.6" />
                      <path d="M12.5 1.8V5.4M10.7 3.6H14.3" stroke="#107C10" strokeWidth="1.55" strokeLinecap="square" />
                    </svg>
                    <span className="text-[11px]">{curveEditState.addNodeMode ? '+ Add Point (ON)' : '+ Add Point'}</span>
                  </button>
                  <button
                    onClick={() => onCurveAction?.('add_node')}
                    title="Insert Node at Midpoint of Selected Segment"
                    className="px-1.5 h-6 flex items-center gap-1 hover:bg-[#dbe0e6] rounded-xs text-zinc-900 font-medium cursor-pointer"
                  >
                    <svg className="w-3.5 h-3.5" viewBox="0 0 16 16" fill="none">
                      <path d="M2 12C5 4.5 11 4.5 14 12" stroke="currentColor" strokeWidth="1.3" />
                      <rect x="6.5" y="4.5" width="3" height="3" fill="#0078D4" stroke="#FFFFFF" strokeWidth="0.6" />
                      <path d="M12.2 2V5.5M10.5 3.75H14" stroke="#107C10" strokeWidth="1.5" strokeLinecap="square" />
                    </svg>
                    <span className="text-[11px]">Add Mid</span>
                  </button>
                  <button
                    onClick={() => onCurveAction?.('delete_node')}
                    disabled={curveEditState.selectedNodeCount === 0 || curveEditState.nodeCount <= 2}
                    title="Delete Selected Nodes (Del / Double-click node)"
                    className="px-1.5 h-6 flex items-center gap-1 hover:bg-[#dbe0e6] disabled:opacity-40 rounded-xs text-zinc-900 font-medium cursor-pointer"
                  >
                    <svg className="w-3.5 h-3.5" viewBox="0 0 16 16" fill="none">
                      <path d="M2 12L8 6L14 12" stroke="currentColor" strokeWidth="1.3" />
                      <rect x="6.5" y="4.5" width="3" height="3" fill="#E81123" stroke="#FFFFFF" strokeWidth="0.6" />
                      <path d="M10.5 3.8H14" stroke="#E81123" strokeWidth="1.5" strokeLinecap="square" />
                    </svg>
                    <span className="text-[11px]">Delete</span>
                  </button>
                </div>

                {/* Join / Break Nodes */}
                <div className="flex items-center bg-[#f0f1f3] border border-[#abadb3] rounded-xs p-0.5 gap-0.5 shrink-0">
                  <button
                    onClick={() => onCurveAction?.('join_nodes')}
                    disabled={curveEditState.selectedNodeCount < 2}
                    title="Join Two Nodes"
                    className="px-1.5 h-6 flex items-center gap-1 hover:bg-[#dbe0e6] disabled:opacity-40 rounded-xs text-zinc-900 cursor-pointer"
                  >
                    <svg className="w-3.5 h-3.5" viewBox="0 0 16 16" fill="none">
                      <path d="M2 12L6.5 8M14 12L9.5 8" stroke="currentColor" strokeWidth="1.3" />
                      <rect x="6.5" y="6.5" width="3" height="3" fill="#0078D4" stroke="#FFFFFF" strokeWidth="0.6" />
                    </svg>
                    <span className="text-[11px]">Join</span>
                  </button>
                  <button
                    onClick={() => onCurveAction?.('break_curve')}
                    disabled={curveEditState.selectedNodeCount === 0}
                    title="Break Curve at Selected Node"
                    className="px-1.5 h-6 flex items-center gap-1 hover:bg-[#dbe0e6] disabled:opacity-40 rounded-xs text-zinc-900 cursor-pointer"
                  >
                    <svg className="w-3.5 h-3.5" viewBox="0 0 16 16" fill="none">
                      <path d="M2 11.5L5.5 8M10.5 8L14 11.5" stroke="currentColor" strokeWidth="1.3" />
                      <rect x="4.5" y="5.5" width="2.6" height="2.6" fill="#50E6FF" stroke="#0078D4" strokeWidth="0.9" />
                      <rect x="8.9" y="5.5" width="2.6" height="2.6" fill="#50E6FF" stroke="#0078D4" strokeWidth="0.9" />
                    </svg>
                    <span className="text-[11px]">Break</span>
                  </button>
                </div>

                <div className="h-6 w-px bg-[#c2c5cb] shrink-0" />

                {/* Segment Type: To Line / To Curve / All Bezier */}
                <div className="flex items-center bg-[#f0f1f3] border border-[#abadb3] rounded-xs p-0.5 gap-0.5 shrink-0">
                  <button
                    onClick={() => onCurveAction?.('to_line')}
                    title="Convert Segment to Straight Line"
                    className={`px-1.5 h-6 flex items-center gap-1 rounded-xs text-[11px] transition cursor-pointer ${
                      curveEditState.activeSegmentType === 'line'
                        ? 'bg-[#cce8ff] border border-[#99d1ff] font-semibold text-zinc-900'
                        : 'hover:bg-[#dbe0e6] text-zinc-800'
                    }`}
                  >
                    <svg className="w-3.5 h-3.5" viewBox="0 0 16 16" fill="none">
                      <line x1="3.5" y1="12.5" x2="12.5" y2="3.5" stroke="currentColor" strokeWidth="1.35" />
                      <rect x="1.8" y="11.2" width="2.8" height="2.8" fill="#0078D4" stroke="#FFFFFF" strokeWidth="0.6" />
                      <rect x="11.4" y="1.8" width="2.8" height="2.8" fill="#0078D4" stroke="#FFFFFF" strokeWidth="0.6" />
                    </svg>
                    <span>To Line</span>
                  </button>
                  <button
                    onClick={() => onCurveAction?.('to_curve')}
                    title="Convert Selected Segment to Cubic Bezier Curve"
                    className={`px-1.5 h-6 flex items-center gap-1 rounded-xs text-[11px] transition cursor-pointer ${
                      curveEditState.activeSegmentType === 'curve'
                        ? 'bg-[#cce8ff] border border-[#99d1ff] font-semibold text-zinc-900'
                        : 'hover:bg-[#dbe0e6] text-zinc-800'
                    }`}
                  >
                    <svg className="w-3.5 h-3.5" viewBox="0 0 16 16" fill="none">
                      <path d="M3 12.5C5 3.5 11 12.5 13 3.5" stroke="currentColor" strokeWidth="1.35" />
                      <rect x="1.8" y="11" width="2.8" height="2.8" fill="#0078D4" stroke="#FFFFFF" strokeWidth="0.6" />
                      <rect x="11.4" y="2" width="2.8" height="2.8" fill="#0078D4" stroke="#FFFFFF" strokeWidth="0.6" />
                    </svg>
                    <span>To Curve</span>
                  </button>
                  <button
                    onClick={() => onCurveAction?.('all_to_curve')}
                    title="Convert All Segments to Editable Cubic Bezier Handles"
                    className="px-1.5 h-6 flex items-center gap-1 hover:bg-[#dbe0e6] rounded-xs text-[11px] font-medium text-[#005a9e] transition cursor-pointer"
                  >
                    <Spline className="w-3 h-3" />
                    <span>All Bezier</span>
                  </button>
                </div>

                <div className="h-6 w-px bg-[#c2c5cb] shrink-0" />

                {/* Node Continuity Types: Cusp / Smooth / Symmetrical */}
                <div className="flex items-center bg-[#f0f1f3] border border-[#abadb3] rounded-xs p-0.5 gap-0.5 shrink-0">
                  <button
                    onClick={() => onCurveAction?.('node_cusp')}
                    title="Cusp Node (Independent Bezier handles)"
                    className={`px-1.5 h-6 flex items-center gap-1 rounded-xs text-[11px] transition cursor-pointer ${
                      curveEditState.activeNodeType === 'cusp'
                        ? 'bg-[#cce8ff] border border-[#99d1ff] font-semibold text-zinc-900'
                        : 'hover:bg-[#dbe0e6] text-zinc-800'
                    }`}
                  >
                    <svg className="w-3.5 h-3.5" viewBox="0 0 16 16" fill="none">
                      <path d="M2 13C4 6.5 7 6.5 8 8.5C9 6.5 12 6.5 14 13" stroke="currentColor" strokeWidth="1.3" />
                      <rect x="6.5" y="6.8" width="3" height="3" fill="#0078D4" stroke="#FFFFFF" strokeWidth="0.6" />
                    </svg>
                    <span>Cusp</span>
                  </button>
                  <button
                    onClick={() => onCurveAction?.('node_smooth')}
                    title="Smooth Node (Auto-adds Bezier handles with collinear tangent)"
                    className={`px-1.5 h-6 flex items-center gap-1 rounded-xs text-[11px] transition cursor-pointer ${
                      curveEditState.activeNodeType === 'smooth'
                        ? 'bg-[#cce8ff] border border-[#99d1ff] font-semibold text-zinc-900'
                        : 'hover:bg-[#dbe0e6] text-zinc-800'
                    }`}
                  >
                    <svg className="w-3.5 h-3.5" viewBox="0 0 16 16" fill="none">
                      <path d="M2 12C5 6.5 11 6.5 14 4" stroke="currentColor" strokeWidth="1.3" />
                      <circle cx="8" cy="7.2" r="2" fill="#0078D4" stroke="#FFFFFF" strokeWidth="0.6" />
                    </svg>
                    <span>Smooth</span>
                  </button>
                  <button
                    onClick={() => onCurveAction?.('node_symmetrical')}
                    title="Symmetrical Node (Auto-adds equal mirrored Bezier handles)"
                    className={`px-1.5 h-6 flex items-center gap-1 rounded-xs text-[11px] transition cursor-pointer ${
                      curveEditState.activeNodeType === 'symmetrical'
                        ? 'bg-[#cce8ff] border border-[#99d1ff] font-semibold text-zinc-900'
                        : 'hover:bg-[#dbe0e6] text-zinc-800'
                    }`}
                  >
                    <svg className="w-3.5 h-3.5" viewBox="0 0 16 16" fill="none">
                      <path d="M2 12C5 5.5 11 5.5 14 12" stroke="currentColor" strokeWidth="1.3" />
                      <polygon points="8,4.2 10.6,6.8 8,9.4 5.4,6.8" fill="#0078D4" stroke="#FFFFFF" strokeWidth="0.6" />
                    </svg>
                    <span>Symmetrical</span>
                  </button>
                </div>

                <div className="h-6 w-px bg-[#c2c5cb] shrink-0" />

                {/* Reverse / Close Curve / Select All Nodes */}
                <div className="flex items-center bg-[#f0f1f3] border border-[#abadb3] rounded-xs p-0.5 gap-0.5 shrink-0">
                  <button
                    onClick={() => onCurveAction?.('reverse_curve')}
                    title="Reverse Direction"
                    className="px-1.5 h-6 hover:bg-[#dbe0e6] rounded-xs text-[11px] text-zinc-800 cursor-pointer"
                  >
                    ⇄ Reverse
                  </button>
                  <button
                    onClick={() => onCurveAction?.('close_curve')}
                    title={curveEditState.isClosed ? 'Open Curve' : 'Close Curve'}
                    className={`px-1.5 h-6 rounded-xs text-[11px] transition cursor-pointer ${
                      curveEditState.isClosed
                        ? 'bg-[#cce8ff] border border-[#99d1ff] font-semibold text-zinc-900'
                        : 'hover:bg-[#dbe0e6] text-zinc-800'
                    }`}
                  >
                    {curveEditState.isClosed ? 'Closed ✓' : 'Close Curve'}
                  </button>
                  <button
                    onClick={() => onCurveAction?.('select_all_nodes')}
                    title="Select All Nodes (Or drag a Window Box anywhere around nodes; Shift+Drag to add)"
                    className="px-1.5 h-6 hover:bg-[#dbe0e6] rounded-xs text-[11px] text-zinc-800 cursor-pointer"
                  >
                    Select All
                  </button>
                </div>

                <div className="h-6 w-px bg-[#c2c5cb] shrink-0" />

                {/* Nudge Distance control available directly while nudging curve points */}
                <div className="flex items-center gap-1 text-zinc-700 shrink-0" title="Nudge distance for keyboard arrow keys on selected curve nodes">
                  <IconNudgeDistance className="w-3.5 h-3.5 shrink-0" />
                  <div className="flex items-stretch h-6 bg-white border border-[#abadb3] focus-within:border-[#0078d7]">
                    <input
                      type="text"
                      aria-label="Curve nudge distance"
                      value={nudgeDraft !== null ? nudgeDraft : formatFineUnit(currentNudgePx, pageConfig.units, 1)}
                      onFocus={(e) => {
                        setNudgeDraft(formatFineUnit(currentNudgePx, pageConfig.units, 1));
                        setTimeout(() => e.target.select(), 0);
                      }}
                      onChange={(e) => setNudgeDraft(e.target.value)}
                      onBlur={(e) => commitNudgeValue(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          commitNudgeValue((e.target as HTMLInputElement).value);
                          (e.target as HTMLInputElement).blur();
                        } else if (e.key === 'ArrowUp') {
                          e.preventDefault();
                          stepNudgeDistance(1);
                        } else if (e.key === 'ArrowDown') {
                          e.preventDefault();
                          stepNudgeDistance(-1);
                        } else if (e.key === 'Escape') {
                          setNudgeDraft(null);
                          (e.target as HTMLInputElement).blur();
                        }
                      }}
                      className="w-16 px-1.5 text-left text-xs font-sans text-zinc-900 outline-none bg-transparent"
                    />
                    <div className="flex flex-col w-4 border-l border-[#c2c5cb] bg-[#ececef]">
                      <button
                        type="button"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => stepNudgeDistance(1)}
                        className="flex-1 flex items-center justify-center hover:bg-[#cce8ff] active:bg-[#99d1ff] border-b border-[#d0d3d8]"
                        title="Increase Nudge Distance"
                      >
                        <svg viewBox="0 0 8 5" className="w-2 h-1.5" fill="#444"><path d="M4 0.5 L7.5 4.5 L0.5 4.5 Z" /></svg>
                      </button>
                      <button
                        type="button"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => stepNudgeDistance(-1)}
                        className="flex-1 flex items-center justify-center hover:bg-[#cce8ff] active:bg-[#99d1ff]"
                        title="Decrease Nudge Distance"
                      >
                        <svg viewBox="0 0 8 5" className="w-2 h-1.5" fill="#444"><path d="M4 4.5 L7.5 0.5 L0.5 0.5 Z" /></svg>
                      </button>
                    </div>
                  </div>
                </div>

                <span
                  className="ml-auto text-[10px] font-mono text-zinc-600 bg-white border border-[#c2c5cb] px-1.5 py-0.5 rounded-xs shrink-0"
                  title="Drag box anywhere to Window-Select nodes • Alt+Click or Double-Click to add node"
                >
                  {curveEditState.selectedNodeCount}/{curveEditState.nodeCount} nodes · Arrow Keys: Nudge
                </span>
              </>
            ) : isSelected ? (
              <div className="flex items-center gap-2">
                <button
                  onClick={onConvertToCurves}
                  title="Convert Object to Editable Curves (Ctrl+Q)"
                  className="px-2.5 py-0.5 rounded-xs border border-[#0078d7] bg-[#e5f1fb] hover:bg-[#cce8ff] flex items-center gap-1.5 text-xs text-zinc-900 font-semibold transition cursor-pointer"
                >
                  <Spline className="w-3.5 h-3.5 text-[#0078d7]" />
                  <span>Convert to Curves (Ctrl+Q)</span>
                </button>
                <span className="text-[11px] text-zinc-600">
                  Click Convert to Curves or double-click shape to edit individual Bezier nodes, add points anywhere, &amp; window-select nodes
                </span>
              </div>
            ) : (
              <span className="text-[11px] text-zinc-600">
                Click any curve or shape on the canvas to edit its nodes, Bezier handles, add points anywhere, &amp; window-select nodes
              </span>
            )}
          </div>
        ) : isDimensionTool || isDimensionSelected ? (
          /* Dimension Tools & Selected Dimension Object Property Bar */
          (() => {
            const selDimData = isDimensionSelected
              ? ((selectedObject as any).dimensionData as DimensionData | undefined)
              : undefined;
            const selDimKind = isDimensionSelected
              ? selDimData?.kind || (selectedObject as any).dimensionKind || 'parallel'
              : null;
            const isAngularMode =
              (isDimensionTool && activeTool === 'angular_dimension') ||
              (!isDimensionTool && selDimKind === 'angular');
            const isCalloutMode =
              (isDimensionTool && activeTool === 'callout') ||
              (!isDimensionTool && selDimKind === 'callout');

            const curUnit = selDimData?.unit ?? dimensionConfig.unit;
            const curPrecision = selDimData?.precision ?? dimensionConfig.precision;
            const curStyle = selDimData?.style ?? dimensionConfig.style;
            const curTextPos = selDimData?.textPosition ?? dimensionConfig.textPosition;
            const curShowUnit = selDimData?.showUnit ?? dimensionConfig.showUnit;
            const curFontFamily =
              selDimData?.fontFamily ??
              (isDimensionSelected ? properties.fontFamily : dimensionConfig.fontFamily) ??
              'Montserrat';
            const curFontSize =
              selDimData?.fontSize ??
              (isDimensionSelected ? properties.fontSize : dimensionConfig.fontSize) ??
              13;
            const curFontWeight =
              selDimData?.fontWeight ??
              (isDimensionSelected ? properties.fontWeight : dimensionConfig.fontWeight) ??
              'bold';
            const curFontStyle =
              selDimData?.fontStyle ??
              (isDimensionSelected ? properties.fontStyle : dimensionConfig.fontStyle) ??
              'normal';
            const curTextColor =
              selDimData?.textColor ??
              (isDimensionSelected && typeof properties.fill === 'string' && properties.fill.startsWith('#')
                ? properties.fill
                : dimensionConfig.textColor) ??
              '#0f172a';
            const curStrokeColor =
              selDimData?.strokeColor ??
              (isDimensionSelected && typeof properties.stroke === 'string' && properties.stroke.startsWith('#')
                ? properties.stroke
                : dimensionConfig.strokeColor) ??
              '#1e293b';

            const applyDimUpdate = (patch: Partial<DimensionConfig>) => {
              onUpdateDimensionConfig?.(patch);
            };

            return (
              <div className="flex items-center gap-1.5 w-full shrink-0 overflow-x-auto no-scrollbar">
                <div className="flex items-center gap-1 pr-2 border-r border-[#c2c5cb] shrink-0">
                  <IconDimension className="w-3.5 h-3.5 text-[#0078d7]" />
                  <span className="font-semibold text-[11px]">
                    {isDimensionSelected && !isDimensionTool
                      ? `Dimension (${String(selDimKind || 'parallel').toUpperCase()})`
                      : 'Dimension'}
                  </span>
                </div>

                {/* 5 Dimension Subtool Switcher (shown when Dimension tool is active) */}
                {isDimensionTool && (
                  <div className="flex items-center bg-[#f0f1f3] border border-[#abadb3] rounded-xs p-0.5 gap-0.5 shrink-0">
                    {[
                      { id: 'dimension' as ToolType, label: 'Parallel', icon: <IconDimension className="w-3.5 h-3.5" /> },
                      { id: 'hv_dimension' as ToolType, label: 'Horiz/Vert', icon: <IconHVDimension className="w-3.5 h-3.5" /> },
                      { id: 'angular_dimension' as ToolType, label: 'Angular', icon: <IconAngularDimension className="w-3.5 h-3.5" /> },
                      { id: 'segment_dimension' as ToolType, label: 'Segment', icon: <IconSegmentDimension className="w-3.5 h-3.5" /> },
                      { id: 'callout' as ToolType, label: 'Callout', icon: <IconCallout className="w-3.5 h-3.5" /> },
                    ].map((dt) => (
                      <button
                        key={dt.id}
                        onClick={() => onSelectTool?.(dt.id)}
                        title={dt.label}
                        className={`px-1.5 h-6 flex items-center gap-1 rounded-xs text-[11px] transition cursor-pointer ${
                          activeTool === dt.id
                            ? 'bg-[#cce8ff] border border-[#99d1ff] font-semibold text-zinc-900'
                            : 'hover:bg-[#dbe0e6] text-zinc-800'
                        }`}
                      >
                        {dt.icon}
                        <span>{dt.label}</span>
                      </button>
                    ))}
                  </div>
                )}

                {!isCalloutMode && (
                  <>
                    <div className="h-6 w-px bg-[#c2c5cb] shrink-0" />

                    {/* Unit Selector (Auto / mm / cm / in / pt / px) */}
                    {!isAngularMode && (
                      <div className="flex items-center gap-1 shrink-0">
                        <span className="text-[11px] opacity-75">Units:</span>
                        <select
                          value={curUnit}
                          onChange={(e) => applyDimUpdate({ unit: e.target.value as any })}
                          className="bg-white border border-[#abadb3] h-6 px-1 text-[11px] text-zinc-900 rounded-xs outline-none cursor-pointer font-medium"
                          title="Dimension Measurement Unit Symbol"
                        >
                          <option value="auto">Auto ({activeUnitInfo.symbol})</option>
                          <option value="mm">mm</option>
                          <option value="cm">cm</option>
                          <option value="in">in</option>
                          <option value="pt">pt</option>
                          <option value="px">px</option>
                        </select>
                      </div>
                    )}

                    {/* Precision */}
                    <div className="flex items-center gap-1 shrink-0">
                      <span className="text-[11px] opacity-75">Dec:</span>
                      <select
                        value={curPrecision}
                        onChange={(e) => applyDimUpdate({ precision: Number(e.target.value) as 0 | 1 | 2 | 3 })}
                        className="bg-white border border-[#abadb3] h-6 px-1 text-[11px] text-zinc-900 rounded-xs outline-none cursor-pointer font-mono"
                        title="Decimal Precision"
                      >
                        <option value={0}>0</option>
                        <option value={1}>0.0</option>
                        <option value={2}>0.00</option>
                        <option value={3}>0.000</option>
                      </select>
                    </div>

                    {/* Show Unit Symbol toggle */}
                    {!isAngularMode && (
                      <label className="flex items-center gap-1 text-[11px] cursor-pointer shrink-0 px-1" title="Include Unit Symbol with Dimension Value">
                        <input
                          type="checkbox"
                          checked={curShowUnit}
                          onChange={(e) => applyDimUpdate({ showUnit: e.target.checked })}
                          className="accent-[#0078d7]"
                        />
                        <span>Unit</span>
                      </label>
                    )}

                    {/* Style: Arrows / Ticks */}
                    {!isAngularMode && (
                      <div className="flex items-center bg-[#f0f1f3] border border-[#abadb3] rounded-xs p-0.5 gap-0.5 shrink-0">
                        <button
                          onClick={() => applyDimUpdate({ style: 'arrows' })}
                          className={`px-1.5 h-5 rounded-xs text-[11px] cursor-pointer ${
                            curStyle === 'arrows'
                              ? 'bg-[#cce8ff] border border-[#99d1ff] font-semibold text-zinc-900'
                              : 'hover:bg-[#dbe0e6] text-zinc-800'
                          }`}
                          title="Arrowhead Endpoints"
                        >
                          Arrows
                        </button>
                        <button
                          onClick={() => applyDimUpdate({ style: 'ticks' })}
                          className={`px-1.5 h-5 rounded-xs text-[11px] cursor-pointer ${
                            curStyle === 'ticks'
                              ? 'bg-[#cce8ff] border border-[#99d1ff] font-semibold text-zinc-900'
                              : 'hover:bg-[#dbe0e6] text-zinc-800'
                          }`}
                          title="45° Architectural Tick Endpoints"
                        >
                          Ticks
                        </button>
                      </div>
                    )}

                    {/* Text Placement */}
                    <button
                      onClick={() =>
                        applyDimUpdate({
                          textPosition: curTextPos === 'above' ? 'center' : 'above',
                        })
                      }
                      title="Toggle Dimension Text Position (Above Line / Centered)"
                      className="px-1.5 h-6 bg-white border border-[#abadb3] hover:bg-[#e5f1fb] rounded-xs text-[11px] text-zinc-900 cursor-pointer shrink-0"
                    >
                      {curTextPos === 'above' ? 'Above' : 'Center'}
                    </button>
                  </>
                )}

                <div className="h-6 w-px bg-[#c2c5cb] shrink-0" />

                {/* Dimension Text Typography & Colors */}
                <div className="flex items-center gap-1 shrink-0" title="Dimension Text Font">
                  <select
                    value={curFontFamily}
                    onChange={(e) => applyDimUpdate({ fontFamily: e.target.value })}
                    className="bg-white border border-[#abadb3] h-6 px-1 text-[11px] text-zinc-900 rounded-xs outline-none cursor-pointer max-w-[110px]"
                    style={{ fontFamily: curFontFamily }}
                  >
                    {POPULAR_FONTS.map((f) => (
                      <option key={f.name} value={f.name} style={{ fontFamily: f.name }}>
                        {f.name}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Text Size */}
                <div className="flex items-center gap-1 shrink-0" title="Dimension Text Size (pt)">
                  <span className="text-[11px] opacity-75">Size:</span>
                  <div className="flex items-center border border-[#abadb3] bg-white h-6 rounded-xs">
                    <input
                      type="number"
                      min="6"
                      max="120"
                      value={Math.round(curFontSize)}
                      onChange={(e) => {
                        const v = Number(e.target.value);
                        if (v >= 6 && v <= 200) applyDimUpdate({ fontSize: v });
                      }}
                      className="w-10 px-1 text-center text-[11px] font-mono text-zinc-900 outline-none"
                    />
                    <select
                      value={Math.round(curFontSize)}
                      onChange={(e) => applyDimUpdate({ fontSize: Number(e.target.value) })}
                      className="w-4 bg-zinc-100 hover:bg-zinc-200 border-l border-[#abadb3] text-[10px] text-zinc-700 outline-none cursor-pointer h-full px-0"
                      title="Text Size Presets"
                    >
                      {[8, 9, 10, 11, 12, 13, 14, 16, 18, 20, 24, 28, 36, 48].map((sz) => (
                        <option key={sz} value={sz}>
                          {sz} pt
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Bold & Italic */}
                <div className="flex items-center border border-[#abadb3] rounded-xs bg-white p-0.5 gap-0.5 shrink-0">
                  <button
                    onClick={() =>
                      applyDimUpdate({
                        fontWeight: curFontWeight === 'bold' || curFontWeight === '700' ? 'normal' : 'bold',
                      })
                    }
                    title="Bold Dimension Text"
                    className={`w-5 h-5 flex items-center justify-center rounded-xs cursor-pointer ${
                      curFontWeight === 'bold' || curFontWeight === '700'
                        ? 'bg-[#00aeef] text-white'
                        : 'text-zinc-700 hover:bg-zinc-200'
                    }`}
                  >
                    <Bold className="w-3 h-3" />
                  </button>
                  <button
                    onClick={() =>
                      applyDimUpdate({
                        fontStyle: curFontStyle === 'italic' ? 'normal' : 'italic',
                      })
                    }
                    title="Italic Dimension Text"
                    className={`w-5 h-5 flex items-center justify-center rounded-xs cursor-pointer ${
                      curFontStyle === 'italic'
                        ? 'bg-[#00aeef] text-white'
                        : 'text-zinc-700 hover:bg-zinc-200'
                    }`}
                  >
                    <Italic className="w-3 h-3" />
                  </button>
                </div>

                {/* Text Color & Line/Arrow Color */}
                <div className="flex items-center gap-1 shrink-0" title="Dimension Text Color">
                  <span className="text-[10.5px] opacity-75">Txt:</span>
                  <input
                    type="color"
                    value={/^#[0-9a-f]{6}$/i.test(curTextColor) ? curTextColor : '#0f172a'}
                    onChange={(e) => applyDimUpdate({ textColor: e.target.value })}
                    className="w-5 h-5 border border-[#abadb3] bg-white cursor-pointer rounded-xs p-0"
                  />
                </div>
                <div className="flex items-center gap-1 shrink-0" title="Lines & Arrows Color">
                  <span className="text-[10.5px] opacity-75">Line:</span>
                  <input
                    type="color"
                    value={/^#[0-9a-f]{6}$/i.test(curStrokeColor) ? curStrokeColor : '#1e293b'}
                    onChange={(e) => applyDimUpdate({ strokeColor: e.target.value })}
                    className="w-5 h-5 border border-[#abadb3] bg-white cursor-pointer rounded-xs p-0"
                  />
                </div>

                <span className="ml-auto text-[10.5px] opacity-75 shrink-0 whitespace-nowrap">
                  {isDimensionSelected && !isDimensionTool
                    ? 'Double-click dimension to edit text directly • Adjust Units & Text Size above'
                    : activeTool === 'angular_dimension'
                    ? 'Click Vertex → Ray 1 → Ray 2 (Esc cancels)'
                    : activeTool === 'callout'
                    ? 'Click Target → Elbow → Shoulder (Esc cancels)'
                    : activeTool === 'segment_dimension'
                    ? 'Click edge → Move anywhere → Click to place (or 3-click P1→P2→P3)'
                    : 'Click P1 → Click P2 → Move anywhere & Click P3 to place (Esc cancels)'}
                </span>
              </div>
            );
          })()
        ) : activeTool === 'param_pick' ? (
          <div className="flex items-center gap-2 w-full shrink-0 overflow-x-auto no-scrollbar">
            <div className="flex items-center gap-1 pr-2 border-r border-[#c2c5cb] shrink-0">
              <Crosshair className="w-3.5 h-3.5 text-[#0284c7]" />
              <span className="font-semibold text-[11px]">Place Parameter by Points</span>
            </div>

            <div className="flex items-center bg-[#f0f1f3] border border-[#abadb3] rounded-xs p-0.5 gap-0.5 shrink-0">
              {(
                [
                  { mode: 'auto', label: 'Auto (H/V)' },
                  { mode: 'horizontal', label: 'Horizontal ↔' },
                  { mode: 'vertical', label: 'Vertical ↕' },
                  { mode: 'aligned', label: 'Aligned ⤢' },
                ] as { mode: ParamPickMode; label: string }[]
              ).map((pm) => (
                <button
                  key={pm.mode}
                  type="button"
                  onClick={() => onChangeParamPickMode?.(pm.mode)}
                  className={`px-2 h-6 flex items-center rounded-xs text-[11px] transition cursor-pointer ${
                    paramPickMode === pm.mode
                      ? 'bg-[#cce8ff] border border-[#99d1ff] font-semibold text-zinc-900'
                      : 'hover:bg-[#dbe0e6] text-zinc-800'
                  }`}
                >
                  {pm.label}
                </button>
              ))}
            </div>

            <div className="h-6 w-px bg-[#c2c5cb] shrink-0" />

            <span className="text-[11px] text-zinc-700 shrink-0 whitespace-nowrap">
              Click 1st Point (Endpoint / Midpoint / Corner / Center) → Click 2nd Point → Click to place parameter
            </span>

            <button
              type="button"
              onClick={() => onSelectTool?.('pick')}
              className="ml-auto px-2.5 h-6 bg-white border border-[#abadb3] hover:bg-[#e5f1fb] rounded-xs text-[11px] font-medium text-zinc-900 cursor-pointer shrink-0"
            >
              Done (Esc)
            </button>
          </div>
        ) : isEffectTool ? (
          /* Interactive Drop Shadow & Effect Sub-Commands Property Bar (Dropdown) */
          (() => {
            const effectSubCommands = [
              { id: 'shadow' as ToolType, label: 'Shadow', icon: <IconShadow className="w-4 h-4" /> },
              { id: 'contour' as ToolType, label: 'Contour', icon: <IconContour className="w-4 h-4" /> },
              { id: 'blend' as ToolType, label: 'Blend', icon: <IconBlend className="w-4 h-4" /> },
              { id: 'distort' as ToolType, label: 'Distort', icon: <IconDistort className="w-4 h-4" /> },
              { id: 'envelope' as ToolType, label: 'Envelope', icon: <IconEnvelope className="w-4 h-4" /> },
              { id: 'extrude' as ToolType, label: 'Extrude', icon: <IconExtrude className="w-4 h-4" /> },
              { id: 'block_shadow' as ToolType, label: 'Block Shadow', icon: <IconBlockShadow className="w-4 h-4" /> },
            ];
            const currentEffect = effectSubCommands.find((ef) => ef.id === activeTool) || effectSubCommands[0];
            return (
              <div className="flex items-center gap-2 w-full shrink-0">
                <div className="flex items-center gap-1 pr-2 border-r border-[#c2c5cb] shrink-0">
                  <IconShadow className="w-3.5 h-3.5 text-[#0078d7]" />
                  <span className="font-semibold text-[11px]">Drop Shadow Effects</span>
                </div>

                {/* NuraDraw Effect Sub-Commands Dropdown */}
                <div className="relative shrink-0">
                  <button
                    ref={effectButtonRef}
                    onClick={() => {
                      if (!effectDropdownOpen && effectButtonRef.current) {
                        const rect = effectButtonRef.current.getBoundingClientRect();
                        setEffectMenuPos({
                          top: rect.bottom + 2,
                          left: Math.max(8, Math.min(rect.left, window.innerWidth - 200)),
                        });
                      }
                      setEffectDropdownOpen((prev) => !prev);
                    }}
                    className="h-6 min-w-[145px] px-2 bg-white border border-[#abadb3] hover:bg-[#e5f1fb] rounded-xs text-[11px] text-zinc-900 flex items-center justify-between gap-2 cursor-pointer shadow-2xs"
                    title="Select Drop Shadow Sub-Command"
                  >
                    <span className="flex items-center gap-1.5 font-medium">
                      {currentEffect.icon}
                      <span>{currentEffect.label}</span>
                    </span>
                    <ChevronDown className="w-3.5 h-3.5 text-zinc-600 shrink-0" />
                  </button>

                  {effectDropdownOpen && (
                    <ViewportDropdown
                      ref={effectDropdownRef}
                      style={{ top: effectMenuPos.top, left: effectMenuPos.left }}
                      className={`fixed z-[999] min-w-[180px] rounded-xs shadow-xl py-1 border text-[12px] ${
                        isDark
                          ? 'bg-[#4e5157] border-[#6a6e77] text-zinc-100'
                          : 'bg-[#f5f5f7] border-zinc-400 text-zinc-900'
                      }`}
                    >
                      {effectSubCommands.map((ef) => {
                        const isSelected = activeTool === ef.id;
                        return (
                          <button
                            key={ef.id}
                            onClick={() => {
                              onSelectTool?.(ef.id);
                              setEffectDropdownOpen(false);
                            }}
                            className={`w-full px-2.5 py-1.5 flex items-center justify-between text-left hover:bg-[#0078d7] hover:text-white transition cursor-pointer ${
                              isSelected
                                ? isDark
                                  ? 'bg-[#5c6068] font-semibold text-white'
                                  : 'bg-[#dde8f5] font-semibold text-zinc-900'
                                : ''
                            }`}
                          >
                            <span className="flex items-center gap-2.5">
                              <span className="w-4 h-4 flex items-center justify-center shrink-0">{ef.icon}</span>
                              <span>{ef.label}</span>
                            </span>
                            {isSelected && <Check className="w-3.5 h-3.5 shrink-0" />}
                          </button>
                        );
                      })}
                    </ViewportDropdown>
                  )}
                </div>

                {activeTool === 'shadow' && (() => {
                  const targetShadow = extractTargetShadowForUi(selectedObject);
                  const sm = getShadowMetrics(targetShadow, {
                    color: properties.shadowColor,
                    blur: properties.shadowBlur,
                    offsetX: properties.shadowOffsetX,
                    offsetY: properties.shadowOffsetY,
                  });
                  return (
                    <div className="flex items-center gap-2 shrink-0 flex-wrap">
                      {/* Quick Shadow Presets */}
                      <select
                        value=""
                        onChange={(e) => {
                          const p = SHADOW_PRESETS.find((pr) => pr.id === e.target.value);
                          if (p) {
                            onUpdateShadow?.(
                              {
                                distance: p.distance,
                                angle: p.angle,
                                blur: p.blur,
                                transparency: p.transparency,
                                ...(p.colorHex ? { colorHex: p.colorHex } : {}),
                              },
                              true
                            );
                          }
                        }}
                        className="h-6 px-1.5 bg-white border border-[#abadb3] hover:border-[#0078d7] rounded-xs text-[11px] text-zinc-900 outline-none cursor-pointer"
                        title="Apply Drop Shadow Preset"
                      >
                        <option value="" disabled>
                          Presets...
                        </option>
                        {SHADOW_PRESETS.map((pr) => (
                          <option key={pr.id} value={pr.id}>
                            {pr.label}
                          </option>
                        ))}
                      </select>

                      {/* Distance (px, supports multi-unit) */}
                      <label className="flex items-center gap-1 text-[11px]">
                        <span className="opacity-80">Dist:</span>
                        <input
                          type="text"
                          value={numDraft?.field === 'shadow_dist' ? numDraft.value : Math.round(sm.distance)}
                          onFocus={(e) => {
                            setNumDraft({ field: 'shadow_dist', value: String(Math.round(sm.distance)) });
                            setTimeout(() => e.target.select(), 0);
                          }}
                          onChange={(e) => setNumDraft({ field: 'shadow_dist', value: e.target.value })}
                          onBlur={(e) => {
                            if (skipNextBlurCommitRef.current) {
                              skipNextBlurCommitRef.current = false;
                            } else {
                              const px = parseMeasurementToPx(e.currentTarget.value, 'px');
                              if (px !== null) onUpdateShadow?.({ distance: Math.max(0, px) }, true);
                            }
                            setNumDraft(null);
                          }}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') (e.currentTarget as HTMLInputElement).blur();
                            else if (e.key === 'Escape') {
                              skipNextBlurCommitRef.current = true;
                              (e.currentTarget as HTMLInputElement).blur();
                            }
                          }}
                          className="w-13 h-6 px-1 text-right font-mono tabular-nums text-[11px] bg-white text-zinc-900 border border-[#abadb3] focus:border-[#0078d7] rounded-xs outline-none"
                          title="Drop Shadow Distance (px, or enter e.g. 5mm / 0.2in)"
                        />
                        <span className="text-[10px] opacity-70">px</span>
                      </label>

                      {/* Angle (deg) */}
                      <label className="flex items-center gap-1 text-[11px]">
                        <span className="opacity-80">Angle:</span>
                        <input
                          type="number"
                          min={0}
                          max={359}
                          step={5}
                          value={Math.round(sm.angle)}
                          onChange={(e) => {
                            const val = Number(e.target.value);
                            if (!Number.isNaN(val)) onUpdateShadow?.({ angle: val }, true);
                          }}
                          className="w-12 h-6 px-1 text-right font-mono tabular-nums text-[11px] bg-white text-zinc-900 border border-[#abadb3] focus:border-[#0078d7] rounded-xs outline-none"
                          title="Drop Shadow Angle (degrees)"
                        />
                        <span className="text-[10px] opacity-70">°</span>
                      </label>

                      {/* Transparency (%) */}
                      <div className="flex items-center gap-1.5 text-[11px]">
                        <span className="opacity-80">Transp:</span>
                        <input
                          type="range"
                          min={0}
                          max={100}
                          step={1}
                          value={sm.transparency}
                          onChange={(e) => onUpdateShadow?.({ transparency: Number(e.target.value) }, false)}
                          onMouseUp={(e) =>
                            onUpdateShadow?.({ transparency: Number((e.target as HTMLInputElement).value) }, true)
                          }
                          className="w-16 h-1.5 accent-[#0078d7] cursor-pointer"
                          title="Shadow Transparency (0% = Solid, 100% = Invisible)"
                        />
                        <input
                          type="number"
                          min={0}
                          max={100}
                          step={1}
                          value={sm.transparency}
                          onChange={(e) => {
                            const val = Number(e.target.value);
                            if (!Number.isNaN(val)) {
                              onUpdateShadow?.({ transparency: Math.max(0, Math.min(100, val)) }, true);
                            }
                          }}
                          className="w-11 h-6 px-1 text-right font-mono tabular-nums text-[11px] bg-white text-zinc-900 border border-[#abadb3] focus:border-[#0078d7] rounded-xs outline-none"
                          title="Shadow Transparency (%)"
                        />
                        <span className="text-[10px] opacity-70">%</span>
                      </div>

                      {/* Feathering / Blur (px) */}
                      <label className="flex items-center gap-1 text-[11px]">
                        <span className="opacity-80">Feather:</span>
                        <input
                          type="number"
                          min={0}
                          max={100}
                          step={1}
                          value={Math.round(sm.blur)}
                          onChange={(e) => {
                            const val = Number(e.target.value);
                            if (!Number.isNaN(val)) onUpdateShadow?.({ blur: Math.max(0, val) }, true);
                          }}
                          className="w-12 h-6 px-1 text-right font-mono tabular-nums text-[11px] bg-white text-zinc-900 border border-[#abadb3] focus:border-[#0078d7] rounded-xs outline-none"
                          title="Shadow Feathering / Blur (px)"
                        />
                      </label>

                      {/* Color Swatch */}
                      <label className="flex items-center gap-1 text-[11px]" title="Shadow Color">
                        <span className="opacity-80">Color:</span>
                        <input
                          type="color"
                          value={sm.colorHex}
                          onChange={(e) => onUpdateShadow?.({ colorHex: e.target.value }, true)}
                          className="w-6 h-6 p-0 border border-[#abadb3] rounded-xs bg-white cursor-pointer"
                        />
                      </label>

                      {/* Clear Shadow Button */}
                      <button
                        type="button"
                        disabled={!sm.hasShadow}
                        onClick={() => onUpdateShadow?.({ remove: true }, true)}
                        className="h-6 px-2 bg-white border border-[#abadb3] hover:bg-[#fee2e2] hover:border-[#dc2626] text-zinc-900 rounded-xs text-[11px] font-medium cursor-pointer disabled:opacity-40 disabled:pointer-events-none"
                        title="Remove Drop Shadow from selected object"
                      >
                        Clear
                      </button>
                    </div>
                  );
                })()}

                {activeTool === 'contour' && (() => {
                  const cfg = (selectedObject as any)?.contourConfig as
                    | {
                        direction?: ContourDirection;
                        steps?: number;
                        offsetPx?: number;
                        outlineColor?: string;
                        fillColor?: string;
                      }
                    | undefined;
                  const hasContour = !!cfg || !!(selectedObject as any)?.isContourStep;
                  const dir: ContourDirection =
                    cfg?.direction ?? properties.contourDirection ?? DEFAULT_CONTOUR_PARAMS.direction;
                  const steps = Math.max(
                    1,
                    Math.min(50, Math.round(cfg?.steps ?? properties.contourSteps ?? DEFAULT_CONTOUR_PARAMS.steps))
                  );
                  const offsetPx = Math.max(
                    1,
                    Math.min(250, Math.round((cfg?.offsetPx ?? properties.contourOffset ?? DEFAULT_CONTOUR_PARAMS.offsetPx) * 10) / 10)
                  );
                  const outlineColor = normalizeContourHex(
                    cfg?.outlineColor ?? properties.contourOutlineColor,
                    DEFAULT_CONTOUR_PARAMS.outlineColor
                  );
                  const fillColor = normalizeContourHex(
                    cfg?.fillColor ?? properties.contourFillColor,
                    DEFAULT_CONTOUR_PARAMS.fillColor
                  );

                  return (
                    <div className="flex items-center gap-2 shrink-0 flex-wrap">
                      {/* Quick Contour Presets */}
                      <select
                        value=""
                        onChange={(e) => {
                          const p = CONTOUR_PRESETS.find((pr) => pr.id === e.target.value);
                          if (p) {
                            onUpdateContour?.(
                              {
                                direction: p.direction,
                                steps: p.steps,
                                offsetPx: p.offsetPx,
                                ...(p.outlineColor ? { outlineColor: p.outlineColor } : {}),
                                ...(p.fillColor ? { fillColor: p.fillColor } : {}),
                              },
                              true
                            );
                          }
                        }}
                        className="h-6 px-1.5 bg-white border border-[#abadb3] hover:border-[#0078d7] rounded-xs text-[11px] text-zinc-900 outline-none cursor-pointer"
                        title="Apply Contour Preset"
                      >
                        <option value="" disabled>
                          Presets...
                        </option>
                        {CONTOUR_PRESETS.map((pr) => (
                          <option key={pr.id} value={pr.id}>
                            {pr.label}
                          </option>
                        ))}
                      </select>

                      {/* Contour Direction: To Center | Inside | Outside */}
                      <div className="flex items-center border border-[#abadb3] rounded-xs overflow-hidden bg-white">
                        {(
                          [
                            { id: 'center', label: 'Center', title: 'Contour To Center' },
                            { id: 'inside', label: 'Inside', title: 'Inside Contour' },
                            { id: 'outside', label: 'Outside', title: 'Outside Contour' },
                          ] as const
                        ).map((opt) => (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => onUpdateContour?.({ direction: opt.id }, true)}
                            title={opt.title}
                            className={`h-6 px-2 text-[11px] cursor-pointer transition-colors ${
                              dir === opt.id
                                ? 'bg-[#0078d7] text-white font-semibold'
                                : 'text-zinc-800 hover:bg-[#e5f1fb]'
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>

                      {/* Contour Steps */}
                      <label className="flex items-center gap-1 text-[11px]">
                        <span className="opacity-80">Steps:</span>
                        <input
                          type="number"
                          min={1}
                          max={50}
                          step={1}
                          value={steps}
                          onChange={(e) => {
                            const val = Number(e.target.value);
                            if (!Number.isNaN(val)) {
                              onUpdateContour?.({ steps: Math.max(1, Math.min(50, Math.round(val))) }, true);
                            }
                          }}
                          className="w-12 h-6 px-1 text-right font-mono tabular-nums text-[11px] bg-white text-zinc-900 border border-[#abadb3] focus:border-[#0078d7] rounded-xs outline-none"
                          title="Number of Contour Steps (1–50)"
                        />
                      </label>

                      {/* Contour Offset (px, supports multi-unit) */}
                      <label className="flex items-center gap-1 text-[11px]">
                        <span className="opacity-80">Offset:</span>
                        <input
                          type="text"
                          value={numDraft?.field === 'contour_offset' ? numDraft.value : offsetPx}
                          onFocus={(e) => {
                            setNumDraft({ field: 'contour_offset', value: String(offsetPx) });
                            setTimeout(() => e.target.select(), 0);
                          }}
                          onChange={(e) => setNumDraft({ field: 'contour_offset', value: e.target.value })}
                          onBlur={(e) => {
                            if (skipNextBlurCommitRef.current) {
                              skipNextBlurCommitRef.current = false;
                            } else {
                              const px = parseMeasurementToPx(e.currentTarget.value, 'px');
                              if (px !== null) {
                                onUpdateContour?.({ offsetPx: Math.max(1, Math.min(250, px)) }, true);
                              }
                            }
                            setNumDraft(null);
                          }}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') (e.currentTarget as HTMLInputElement).blur();
                            else if (e.key === 'Escape') {
                              skipNextBlurCommitRef.current = true;
                              (e.currentTarget as HTMLInputElement).blur();
                            }
                          }}
                          className="w-13 h-6 px-1 text-right font-mono tabular-nums text-[11px] bg-white text-zinc-900 border border-[#abadb3] focus:border-[#0078d7] rounded-xs outline-none"
                          title="Contour Offset per step (px, or enter e.g. 5mm / 0.25in)"
                        />
                        <span className="text-[10px] opacity-70">px</span>
                      </label>

                      {/* Outline Color */}
                      <label className="flex items-center gap-1 text-[11px]" title="Contour Outline Color">
                        <span className="opacity-80">Outline:</span>
                        <input
                          type="color"
                          value={outlineColor}
                          onChange={(e) => onUpdateContour?.({ outlineColor: e.target.value }, true)}
                          className="w-6 h-6 p-0 border border-[#abadb3] rounded-xs bg-white cursor-pointer"
                        />
                      </label>

                      {/* Fill Color */}
                      <label className="flex items-center gap-1 text-[11px]" title="Contour Fill Color">
                        <span className="opacity-80">Fill:</span>
                        <input
                          type="color"
                          value={fillColor}
                          onChange={(e) => onUpdateContour?.({ fillColor: e.target.value }, true)}
                          className="w-6 h-6 p-0 border border-[#abadb3] rounded-xs bg-white cursor-pointer"
                        />
                      </label>

                      {/* Clear Contour */}
                      <button
                        type="button"
                        disabled={!hasContour}
                        onClick={() => onUpdateContour?.({ remove: true }, true)}
                        className="h-6 px-2 bg-white border border-[#abadb3] hover:bg-[#fee2e2] hover:border-[#dc2626] text-zinc-900 rounded-xs text-[11px] font-medium cursor-pointer disabled:opacity-40 disabled:pointer-events-none"
                        title="Remove Contour from selected object"
                      >
                        Clear
                      </button>
                    </div>
                  );
                })()}

                {activeTool === 'blend' && (() => {
                  const blendCfg = (selectedObject as any)?.blendConfig?.params as
                    | {
                        steps?: number;
                        colorMode?: BlendColorMode;
                        accelObject?: number;
                        accelColor?: number;
                      }
                    | undefined;
                  const hasBlend = !!(selectedObject as any)?.blendConfig || !!(selectedObject as any)?.isBlendStep;
                  const canBlendSelection =
                    hasBlend ||
                    (selectedObject?.type === 'activeselection' &&
                      ((selectedObject as any).getObjects?.()?.length ?? 0) >= 2);
                  const steps = Math.max(
                    1,
                    Math.min(50, Math.round(blendCfg?.steps ?? properties.blendSteps ?? DEFAULT_BLEND_PARAMS.steps))
                  );
                  const colorMode: BlendColorMode =
                    blendCfg?.colorMode ?? properties.blendColorMode ?? DEFAULT_BLEND_PARAMS.colorMode;
                  const accelObj = blendCfg?.accelObject ?? properties.blendAccelObject ?? DEFAULT_BLEND_PARAMS.accelObject;
                  const accelCol = blendCfg?.accelColor ?? properties.blendAccelColor ?? DEFAULT_BLEND_PARAMS.accelColor;

                  return (
                    <div className="flex items-center gap-2 shrink-0 flex-wrap">
                      {/* Blend Steps */}
                      <label className="flex items-center gap-1 text-[11px]">
                        <span className="opacity-80">Steps:</span>
                        <input
                          type="number"
                          min={1}
                          max={50}
                          step={1}
                          value={steps}
                          onChange={(e) => {
                            const val = Number(e.target.value);
                            if (!Number.isNaN(val)) {
                              onUpdateBlend?.({ steps: Math.max(1, Math.min(50, Math.round(val))) }, true);
                            }
                          }}
                          className="w-12 h-6 px-1 text-right font-mono tabular-nums text-[11px] bg-white text-zinc-900 border border-[#abadb3] focus:border-[#0078d7] rounded-xs outline-none"
                          title="Number of Blend Steps (1–50)"
                        />
                      </label>

                      {/* Color Blend Progression Mode */}
                      <div className="flex items-center border border-[#abadb3] rounded-xs overflow-hidden bg-white">
                        {(
                          [
                            { id: 'direct', label: 'Direct', title: 'Direct Color Blend (Smooth RGB Match)' },
                            { id: 'clockwise', label: 'CW', title: 'Clockwise Spectrum Blend' },
                            { id: 'counterclockwise', label: 'CCW', title: 'Counterclockwise Spectrum Blend' },
                          ] as const
                        ).map((opt) => (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => onUpdateBlend?.({ colorMode: opt.id }, true)}
                            title={opt.title}
                            className={`h-6 px-2 text-[11px] cursor-pointer transition-colors ${
                              colorMode === opt.id
                                ? 'bg-[#0078d7] text-white font-semibold'
                                : 'text-zinc-800 hover:bg-[#e5f1fb]'
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>

                      {/* Object & Color Acceleration */}
                      <div className="flex items-center gap-1 text-[11px]" title="Object Spacing Acceleration">
                        <span className="opacity-80">Obj:</span>
                        <input
                          type="range"
                          min={-100}
                          max={100}
                          step={5}
                          value={accelObj}
                          onChange={(e) => onUpdateBlend?.({ accelObject: Number(e.target.value) }, false)}
                          onMouseUp={(e) =>
                            onUpdateBlend?.({ accelObject: Number((e.target as HTMLInputElement).value) }, true)
                          }
                          className="w-14 h-1.5 accent-[#0078d7] cursor-pointer"
                        />
                      </div>
                      <div className="flex items-center gap-1 text-[11px]" title="Color Transition Acceleration">
                        <span className="opacity-80">Color:</span>
                        <input
                          type="range"
                          min={-100}
                          max={100}
                          step={5}
                          value={accelCol}
                          onChange={(e) => onUpdateBlend?.({ accelColor: Number(e.target.value) }, false)}
                          onMouseUp={(e) =>
                            onUpdateBlend?.({ accelColor: Number((e.target as HTMLInputElement).value) }, true)
                          }
                          className="w-14 h-1.5 accent-[#0078d7] cursor-pointer"
                        />
                      </div>

                      {/* Apply if 2 objects selected */}
                      {!hasBlend && canBlendSelection && (
                        <button
                          type="button"
                          onClick={() => onUpdateBlend?.({ steps }, true)}
                          className="h-6 px-2 bg-[#0078d7] hover:bg-[#005a9e] text-white rounded-xs text-[11px] font-medium cursor-pointer"
                          title="Blend the two selected objects"
                        >
                          Blend Selected
                        </button>
                      )}

                      {/* Clear Blend */}
                      <button
                        type="button"
                        disabled={!hasBlend}
                        onClick={() => onUpdateBlend?.({ remove: true }, true)}
                        className="h-6 px-2 bg-white border border-[#abadb3] hover:bg-[#fee2e2] hover:border-[#dc2626] text-zinc-900 rounded-xs text-[11px] font-medium cursor-pointer disabled:opacity-40 disabled:pointer-events-none"
                        title="Remove Blend steps"
                      >
                        Clear
                      </button>
                    </div>
                  );
                })()}

                {activeTool === 'extrude' && (() => {
                  const extCfg = (selectedObject as any)?.extrudeConfig?.params as
                    | {
                        extrudeType?: ExtrudeType;
                        offsetX?: number;
                        offsetY?: number;
                        depth?: number;
                        colorMode?: ExtrudeColorMode;
                        solidColor?: string;
                        shadeColor?: string;
                        lightIntensity?: number;
                        showOutline?: boolean;
                      }
                    | undefined;
                  const hasExtrude = !!extCfg || !!(selectedObject as any)?.isExtrudeBody;
                  const extType: ExtrudeType =
                    extCfg?.extrudeType ?? properties.extrudeType ?? DEFAULT_EXTRUDE_PARAMS.extrudeType;
                  const depth = Math.max(
                    1,
                    Math.min(95, Math.round(extCfg?.depth ?? properties.extrudeDepth ?? DEFAULT_EXTRUDE_PARAMS.depth))
                  );
                  const offsetX = Math.round(extCfg?.offsetX ?? properties.extrudeOffsetX ?? DEFAULT_EXTRUDE_PARAMS.offsetX);
                  const offsetY = Math.round(extCfg?.offsetY ?? properties.extrudeOffsetY ?? DEFAULT_EXTRUDE_PARAMS.offsetY);
                  const colorMode: ExtrudeColorMode =
                    extCfg?.colorMode ?? properties.extrudeColorMode ?? DEFAULT_EXTRUDE_PARAMS.colorMode;
                  const solidColor = normalizeExtrudeHex(
                    extCfg?.solidColor ?? properties.extrudeColor,
                    DEFAULT_EXTRUDE_PARAMS.solidColor
                  );
                  const shadeColor = normalizeExtrudeHex(
                    extCfg?.shadeColor ?? properties.extrudeShadeColor,
                    DEFAULT_EXTRUDE_PARAMS.shadeColor
                  );
                  const lightIntensity = Math.max(
                    0,
                    Math.min(100, Math.round(extCfg?.lightIntensity ?? properties.extrudeLight ?? DEFAULT_EXTRUDE_PARAMS.lightIntensity))
                  );

                  return (
                    <div className="flex items-center gap-2 shrink-0 flex-wrap">
                      {/* Presets */}
                      <select
                        value=""
                        onChange={(e) => {
                          const p = EXTRUDE_PRESETS.find((pr) => pr.id === e.target.value);
                          if (p) {
                            onUpdateExtrude?.(p.params, true);
                          }
                        }}
                        className="h-6 px-1.5 bg-white text-zinc-900 border border-[#abadb3] rounded-xs text-[11px] cursor-pointer outline-none"
                        title="Extrude 3D Presets"
                      >
                        <option value="">Presets...</option>
                        {EXTRUDE_PRESETS.map((pr) => (
                          <option key={pr.id} value={pr.id}>
                            {pr.label}
                          </option>
                        ))}
                      </select>

                      {/* Projection Type */}
                      <select
                        value={extType}
                        onChange={(e) =>
                          onUpdateExtrude?.({ extrudeType: e.target.value as ExtrudeType }, true)
                        }
                        className="h-6 px-1.5 bg-white text-zinc-900 border border-[#abadb3] rounded-xs text-[11px] cursor-pointer outline-none"
                        title="Extrude Projection Type"
                      >
                        <option value="small_back">Small Back</option>
                        <option value="big_back">Big Back</option>
                        <option value="back_parallel">Back Parallel</option>
                        <option value="small_front">Small Front</option>
                        <option value="big_front">Big Front</option>
                        <option value="front_parallel">Front Parallel</option>
                      </select>

                      {/* Depth */}
                      <label className="flex items-center gap-1 text-[11px]" title="Extrusion Depth (%)">
                        <span className="opacity-80">Depth:</span>
                        <input
                          type="number"
                          min={1}
                          max={95}
                          step={1}
                          value={depth}
                          onChange={(e) => {
                            const v = Number(e.target.value);
                            if (!Number.isNaN(v)) {
                              onUpdateExtrude?.({ depth: Math.max(1, Math.min(95, Math.round(v))) }, true);
                            }
                          }}
                          className="w-12 h-6 px-1 text-right font-mono tabular-nums text-[11px] bg-white text-zinc-900 border border-[#abadb3] focus:border-[#0078d7] rounded-xs outline-none"
                        />
                      </label>

                      {/* Vanishing Point X / Y */}
                      <label className="flex items-center gap-1 text-[11px]" title="Vanishing Point Offset X (px, or enter e.g. 10mm / 0.5&quot;)">
                        <span className="opacity-80">VP X:</span>
                        <input
                          type="text"
                          value={numDraft?.field === 'extrude_x' ? numDraft.value : offsetX}
                          onFocus={(e) => {
                            setNumDraft({ field: 'extrude_x', value: String(offsetX) });
                            setTimeout(() => e.target.select(), 0);
                          }}
                          onChange={(e) => setNumDraft({ field: 'extrude_x', value: e.target.value })}
                          onBlur={(e) => {
                            if (skipNextBlurCommitRef.current) {
                              skipNextBlurCommitRef.current = false;
                            } else {
                              const px = parseMeasurementToPx(e.currentTarget.value, 'px');
                              if (px !== null) onUpdateExtrude?.({ offsetX: Math.round(px) }, true);
                            }
                            setNumDraft(null);
                          }}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') (e.currentTarget as HTMLInputElement).blur();
                            else if (e.key === 'Escape') {
                              skipNextBlurCommitRef.current = true;
                              (e.currentTarget as HTMLInputElement).blur();
                            }
                          }}
                          className="w-14 h-6 px-1 text-right font-mono tabular-nums text-[11px] bg-white text-zinc-900 border border-[#abadb3] focus:border-[#0078d7] rounded-xs outline-none"
                        />
                      </label>
                      <label className="flex items-center gap-1 text-[11px]" title="Vanishing Point Offset Y (px, or enter e.g. 10mm / 0.5&quot;)">
                        <span className="opacity-80">Y:</span>
                        <input
                          type="text"
                          value={numDraft?.field === 'extrude_y' ? numDraft.value : offsetY}
                          onFocus={(e) => {
                            setNumDraft({ field: 'extrude_y', value: String(offsetY) });
                            setTimeout(() => e.target.select(), 0);
                          }}
                          onChange={(e) => setNumDraft({ field: 'extrude_y', value: e.target.value })}
                          onBlur={(e) => {
                            if (skipNextBlurCommitRef.current) {
                              skipNextBlurCommitRef.current = false;
                            } else {
                              const px = parseMeasurementToPx(e.currentTarget.value, 'px');
                              if (px !== null) onUpdateExtrude?.({ offsetY: Math.round(px) }, true);
                            }
                            setNumDraft(null);
                          }}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') (e.currentTarget as HTMLInputElement).blur();
                            else if (e.key === 'Escape') {
                              skipNextBlurCommitRef.current = true;
                              (e.currentTarget as HTMLInputElement).blur();
                            }
                          }}
                          className="w-14 h-6 px-1 text-right font-mono tabular-nums text-[11px] bg-white text-zinc-900 border border-[#abadb3] focus:border-[#0078d7] rounded-xs outline-none"
                        />
                      </label>

                      {/* Color Mode */}
                      <div className="flex items-center border border-[#abadb3] rounded-xs overflow-hidden bg-white">
                        {(
                          [
                            { id: 'object_fill', label: 'Fill', title: 'Use Object Fill Shading' },
                            { id: 'solid', label: 'Solid', title: 'Use Solid Color' },
                            { id: 'shade', label: 'Shade', title: 'Use Color Shading (From -> To)' },
                          ] as const
                        ).map((opt) => (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => onUpdateExtrude?.({ colorMode: opt.id }, true)}
                            title={opt.title}
                            className={`h-6 px-2 text-[11px] cursor-pointer transition-colors ${
                              colorMode === opt.id
                                ? 'bg-[#0078d7] text-white font-semibold'
                                : 'text-zinc-800 hover:bg-[#e5f1fb]'
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>

                      {colorMode !== 'object_fill' && (
                        <label className="flex items-center gap-1 text-[11px]" title="Extrude Color">
                          <input
                            type="color"
                            value={solidColor}
                            onChange={(e) => onUpdateExtrude?.({ solidColor: e.target.value }, true)}
                            className="w-6 h-6 p-0 border border-[#abadb3] rounded-xs bg-white cursor-pointer"
                          />
                        </label>
                      )}
                      {colorMode === 'shade' && (
                        <label className="flex items-center gap-1 text-[11px]" title="Extrude Deep Shade Color">
                          <span className="opacity-75">→</span>
                          <input
                            type="color"
                            value={shadeColor}
                            onChange={(e) => onUpdateExtrude?.({ shadeColor: e.target.value }, true)}
                            className="w-6 h-6 p-0 border border-[#abadb3] rounded-xs bg-white cursor-pointer"
                          />
                        </label>
                      )}

                      {/* Lighting */}
                      <div className="flex items-center gap-1 text-[11px]" title="3D Directional Light Intensity">
                        <span className="opacity-80">Light:</span>
                        <input
                          type="range"
                          min={0}
                          max={100}
                          step={5}
                          value={lightIntensity}
                          onChange={(e) => onUpdateExtrude?.({ lightIntensity: Number(e.target.value) }, false)}
                          onMouseUp={(e) =>
                            onUpdateExtrude?.({ lightIntensity: Number((e.target as HTMLInputElement).value) }, true)
                          }
                          className="w-14 h-1.5 accent-[#0078d7] cursor-pointer"
                        />
                      </div>

                      {/* Clear Extrude */}
                      <button
                        type="button"
                        disabled={!hasExtrude}
                        onClick={() => onUpdateExtrude?.({ remove: true }, true)}
                        className="h-6 px-2 bg-white border border-[#abadb3] hover:bg-[#fee2e2] hover:border-[#dc2626] text-zinc-900 rounded-xs text-[11px] font-medium cursor-pointer disabled:opacity-40 disabled:pointer-events-none"
                        title="Remove 3D Extrude from selected object"
                      >
                        Clear
                      </button>
                    </div>
                  );
                })()}

                {activeTool === 'envelope' && (() => {
                  const envCfg = (selectedObject as any)?.envelopeConfig as
                    | { mode?: EnvelopeMode }
                    | undefined;
                  const hasEnvelope = !!envCfg;
                  const envMode: EnvelopeMode =
                    envCfg?.mode ?? properties.envelopeMode ?? DEFAULT_ENVELOPE_MODE;
                  const mirrorOpposite = !!properties.envelopeMirror;

                  return (
                    <div className="flex items-center gap-2 shrink-0 flex-wrap">
                      {/* Presets */}
                      <select
                        value=""
                        disabled={!selectedObject}
                        onChange={(e) => {
                          if (e.target.value) {
                            onUpdateEnvelope?.({ presetId: e.target.value }, true);
                          }
                        }}
                        className="h-6 px-1.5 bg-white text-zinc-900 border border-[#abadb3] rounded-xs text-[11px] cursor-pointer outline-none disabled:opacity-45"
                        title="Apply Envelope Preset Shape"
                      >
                        <option value="">Presets...</option>
                        {ENVELOPE_PRESETS.map((pr) => (
                          <option key={pr.id} value={pr.id}>
                            {pr.label}
                          </option>
                        ))}
                      </select>

                      {/* Envelope Curve Mode */}
                      <div className="flex items-center border border-[#abadb3] rounded-xs overflow-hidden bg-white">
                        {(
                          [
                            { id: 'straight', label: 'Straight' },
                            { id: 'single_arc', label: 'Single Arc' },
                            { id: 'double_arc', label: 'Double Arc' },
                            { id: 'unconstrained', label: 'Unconstrained' },
                          ] as { id: EnvelopeMode; label: string }[]
                        ).map((opt) => (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => onUpdateEnvelope?.({ mode: opt.id }, true)}
                            className={`h-6 px-2 text-[11px] cursor-pointer border-r last:border-r-0 border-[#d4d6dc] ${
                              envMode === opt.id
                                ? 'bg-[#0078d7] text-white font-semibold'
                                : 'bg-white text-zinc-800 hover:bg-[#e5f1fb]'
                            }`}
                            title={`Envelope ${opt.label} mode`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>

                      {/* Symmetric Mirror Toggle */}
                      <button
                        type="button"
                        onClick={() => onUpdateEnvelope?.({ mirrorOpposite: !mirrorOpposite }, false)}
                        className={`h-6 px-2 border rounded-xs text-[11px] cursor-pointer ${
                          mirrorOpposite
                            ? 'bg-[#0078d7] text-white border-[#0064b6] font-semibold'
                            : 'bg-white text-zinc-800 border-[#abadb3] hover:bg-[#e5f1fb]'
                        }`}
                        title="Mirror opposite edge symmetrically while dragging nodes (or hold Shift)"
                      >
                        Mirror Opposite
                      </button>

                      {/* Reset */}
                      <button
                        type="button"
                        disabled={!hasEnvelope}
                        onClick={() => onUpdateEnvelope?.({ reset: true }, true)}
                        className="h-6 px-2 bg-white border border-[#abadb3] hover:bg-[#e5f1fb] text-zinc-900 rounded-xs text-[11px] font-medium cursor-pointer disabled:opacity-40 disabled:pointer-events-none"
                        title="Reset Envelope cage to rectangular shape"
                      >
                        Reset
                      </button>

                      {/* Clear Envelope */}
                      <button
                        type="button"
                        disabled={!hasEnvelope}
                        onClick={() => onUpdateEnvelope?.({ remove: true }, true)}
                        className="h-6 px-2 bg-white border border-[#abadb3] hover:bg-[#fee2e2] hover:border-[#dc2626] text-zinc-900 rounded-xs text-[11px] font-medium cursor-pointer disabled:opacity-40 disabled:pointer-events-none"
                        title="Clear Envelope warp from selected object"
                      >
                        Clear
                      </button>
                    </div>
                  );
                })()}

                {activeTool === 'distort' && (
                  <button
                    onClick={() => {
                      onEffectAction?.('filter', { category: 'Distort', effectName: 'ZigZag...' });
                    }}
                    className="px-2 h-6 bg-white border border-[#abadb3] hover:bg-[#e5f1fb] rounded-xs text-[11px] text-zinc-900 cursor-pointer shrink-0 font-medium"
                    title="Open Interactive Effect Settings Dialog"
                  >
                    Effect Options...
                  </button>
                )}

                {activeTool === 'block_shadow' && (() => {
                  const bsCfg = (selectedObject as any)?.blockShadowConfig?.params as
                    | Partial<BlockShadowParams>
                    | undefined;
                  const hasBlockShadow = !!bsCfg || !!(selectedObject as any)?.isBlockShadow;
                  const bsColor = normalizeBlockShadowHex(
                    bsCfg?.color ?? properties.blockShadowColor,
                    DEFAULT_BLOCK_SHADOW_PARAMS.color
                  );
                  const overprint = bsCfg?.overprint ?? properties.blockShadowOverprint ?? DEFAULT_BLOCK_SHADOW_PARAMS.overprint;
                  const simplify = bsCfg?.simplify ?? properties.blockShadowSimplify ?? DEFAULT_BLOCK_SHADOW_PARAMS.simplify;
                  const removeHoles = bsCfg?.removeHoles ?? properties.blockShadowRemoveHoles ?? DEFAULT_BLOCK_SHADOW_PARAMS.removeHoles;
                  const fromOutline = bsCfg?.fromOutline ?? properties.blockShadowFromOutline ?? DEFAULT_BLOCK_SHADOW_PARAMS.fromOutline;
                  const expandEnabled = bsCfg?.expandEnabled ?? properties.blockShadowExpandEnabled ?? DEFAULT_BLOCK_SHADOW_PARAMS.expandEnabled;
                  const expandPx = bsCfg?.expandPx ?? properties.blockShadowExpandPx ?? DEFAULT_BLOCK_SHADOW_PARAMS.expandPx;
                  const expandDisp = pxToUnit(expandPx, pageConfig.units, pageConfig.units === 'px' ? 1 : 2);
                  const expandStep = getFineStepForUnit(pageConfig.units);
                  const unitSym = (UNITS_DATA[pageConfig.units] || UNITS_DATA.mm).symbol;

                  return (
                    <div className="flex items-center gap-1.5 shrink-0 flex-wrap">
                      {/* Block Shadow Color Picker */}
                      <label
                        className="flex items-center gap-1 h-6 px-1.5 bg-white border border-[#abadb3] rounded-xs cursor-pointer"
                        title="Block Shadow Color"
                      >
                        <svg viewBox="0 0 16 16" className="w-3.5 h-3.5 shrink-0" fill="none">
                          <path d="M2.5 9.5L7.5 4.5L11.5 8.5L6.5 13.5L2.5 9.5Z" fill="#334155" />
                          <path d="M12.5 10.5C12.5 10.5 14 12.2 14 13.2C14 14 13.3 14.5 12.5 14.5C11.7 14.5 11 14 11 13.2C11 12.2 12.5 10.5 12.5 10.5Z" fill="#f97316" />
                        </svg>
                        <input
                          type="color"
                          value={bsColor}
                          onChange={(e) => onUpdateBlockShadow?.({ color: e.target.value }, true)}
                          className="w-6 h-4 border border-zinc-400 cursor-pointer bg-transparent p-0"
                        />
                      </label>

                      {/* Overprint Block Shadow */}
                      <button
                        type="button"
                        onClick={() => onUpdateBlockShadow?.({ overprint: !overprint }, true)}
                        className={`h-6 px-1.5 border rounded-xs flex items-center gap-1 text-[11px] cursor-pointer ${
                          overprint
                            ? 'bg-[#cce4f7] border-[#0078d7] text-zinc-900 font-semibold'
                            : 'bg-white border-[#abadb3] text-zinc-800 hover:bg-[#e5f1fb]'
                        }`}
                        title="Overprint Block Shadow"
                      >
                        <svg viewBox="0 0 16 16" className="w-3.5 h-3.5" fill="none">
                          <rect x="2.5" y="7" width="6.5" height="6.5" rx="3" transform="rotate(-45 2.5 7)" stroke="#334155" strokeWidth="1.4" fill="#334155" fillOpacity="0.8" />
                          <rect x="6" y="4" width="6.5" height="6.5" rx="3" transform="rotate(-45 6 4)" stroke="#ea580c" strokeWidth="1.4" fill="#f97316" fillOpacity="0.85" />
                        </svg>
                      </button>

                      <div className="h-4 w-[1px] bg-[#c2c5cb] mx-0.5" />

                      {/* Simplify */}
                      <button
                        type="button"
                        onClick={() => onUpdateBlockShadow?.({ simplify: !simplify }, true)}
                        className={`h-6 px-2 border rounded-xs flex items-center gap-1 text-[11px] cursor-pointer ${
                          simplify
                            ? 'bg-[#cce4f7] border-[#0078d7] text-zinc-900 font-semibold'
                            : 'bg-white border-[#abadb3] text-zinc-800 hover:bg-[#e5f1fb]'
                        }`}
                        title="Simplify Block Shadow"
                      >
                        <span className="inline-block w-3 h-2.5 rounded-full bg-zinc-700 -rotate-45" />
                        <span>Simplify</span>
                      </button>

                      {/* Remove Holes */}
                      <button
                        type="button"
                        onClick={() => onUpdateBlockShadow?.({ removeHoles: !removeHoles }, true)}
                        className={`h-6 px-2 border rounded-xs flex items-center gap-1 text-[11px] cursor-pointer ${
                          removeHoles
                            ? 'bg-[#cce4f7] border-[#0078d7] text-zinc-900 font-semibold'
                            : 'bg-white border-[#abadb3] text-zinc-800 hover:bg-[#e5f1fb]'
                        }`}
                        title="Remove Holes in Block Shadow"
                      >
                        <span className="w-2.5 h-2.5 rounded-full bg-red-600 text-white text-[8px] font-bold flex items-center justify-center leading-none">-</span>
                        <span>Remove Holes</span>
                      </button>

                      <div className="h-4 w-[1px] bg-[#c2c5cb] mx-0.5" />

                      {/* Generate from Object Outline */}
                      <button
                        type="button"
                        onClick={() => onUpdateBlockShadow?.({ fromOutline: !fromOutline }, true)}
                        className={`h-6 px-2 border rounded-xs flex items-center gap-1 text-[11px] cursor-pointer ${
                          fromOutline
                            ? 'bg-[#cce4f7] border-[#0078d7] text-zinc-900 font-semibold'
                            : 'bg-white border-[#abadb3] text-zinc-800 hover:bg-[#e5f1fb]'
                        }`}
                        title="Generate from Object Outline"
                      >
                        <span className="inline-block w-2.5 h-2.5 rounded-full border-2 border-zinc-700 bg-white" />
                        <span>Outline</span>
                      </button>

                      {/* Expand Block Shadow Toggle + Numeric Offset */}
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateBlockShadow?.(
                              {
                                expandEnabled: !expandEnabled,
                                expandPx: !expandEnabled && expandPx === 0 ? fromDisplay(pageConfig.units === 'px' ? 4 : 1) : expandPx,
                              },
                              true
                            )
                          }
                          className={`h-6 px-1.5 border rounded-xs flex items-center gap-1 text-[11px] cursor-pointer ${
                            expandEnabled
                              ? 'bg-[#cce4f7] border-[#0078d7] text-zinc-900 font-semibold'
                              : 'bg-white border-[#abadb3] text-zinc-800 hover:bg-[#e5f1fb]'
                          }`}
                          title="Expand Block Shadow"
                        >
                          <span className="inline-block w-2.5 h-2.5 rounded-full border border-[#ea580c] bg-zinc-700" />
                          <span>Expand</span>
                        </button>
                        <div className="flex items-center h-6 bg-white border border-[#abadb3] rounded-xs overflow-hidden">
                          <input
                            type="text"
                            value={numDraft?.field === 'bs_expand' ? numDraft.value : Number(expandDisp.toFixed(pageConfig.units === 'px' ? 0 : 1))}
                            onFocus={(e) => {
                              setNumDraft({ field: 'bs_expand', value: String(Number(expandDisp.toFixed(pageConfig.units === 'px' ? 0 : 2))) });
                              setTimeout(() => e.target.select(), 0);
                            }}
                            onChange={(e) => setNumDraft({ field: 'bs_expand', value: e.target.value })}
                            onBlur={(e) => {
                              if (skipNextBlurCommitRef.current) {
                                skipNextBlurCommitRef.current = false;
                              } else {
                                const pxVal = parseMeasurementToPx(e.currentTarget.value, pageConfig.units);
                                if (pxVal !== null && pxVal >= 0) {
                                  onUpdateBlockShadow?.({ expandEnabled: pxVal > 0, expandPx: pxVal }, true);
                                }
                              }
                              setNumDraft(null);
                            }}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') (e.currentTarget as HTMLInputElement).blur();
                              else if (e.key === 'Escape') {
                                skipNextBlurCommitRef.current = true;
                                (e.currentTarget as HTMLInputElement).blur();
                              }
                            }}
                            className="w-14 h-full px-1 text-[11px] text-zinc-900 outline-none font-mono tabular-nums text-right"
                            title={`Block Shadow Expand Width (${unitSym}, supports e.g. 1" or 25.4mm)`}
                          />
                          <span className="px-1 text-[10px] text-zinc-500 border-l border-[#e2e4e8]">
                            {unitSym}
                          </span>
                        </div>
                      </div>

                      {/* Clear Block Shadow */}
                      <button
                        type="button"
                        disabled={!hasBlockShadow}
                        onClick={() => onUpdateBlockShadow?.({ remove: true }, true)}
                        className="h-6 px-2 bg-white border border-[#abadb3] hover:bg-[#fee2e2] hover:border-[#dc2626] text-zinc-900 rounded-xs text-[11px] font-medium cursor-pointer disabled:opacity-40 disabled:pointer-events-none flex items-center gap-1"
                        title="Clear Block Shadow"
                      >
                        <span className="w-2.5 h-2.5 rounded-full bg-red-600 text-white text-[8px] font-bold flex items-center justify-center leading-none">-</span>
                        <span>Clear</span>
                      </button>
                    </div>
                  );
                })()}

                <span className="ml-auto text-[10.5px] opacity-75 shrink-0 truncate max-w-[300px]">
                  {activeTool === 'shadow'
                    ? 'Drag directly from any object (or end handle ■) · Shift snaps 15°'
                    : activeTool === 'contour'
                    ? 'Drag inward/outward from any object (or handle ■) · Shift snaps 2 px'
                    : activeTool === 'blend'
                    ? 'Drag from first object to second object (or drag mid slider for steps)'
                    : activeTool === 'distort'
                    ? 'Click any vector shape to apply Push & Pull vector distortion'
                    : activeTool === 'envelope'
                    ? 'Drag any corner □ or edge node ○ to warp · Shift mirrors opposite edge'
                    : activeTool === 'extrude'
                    ? 'Drag from any object for 3D Extrude (or drag handle × / slider |) · Shift snaps 15°'
                    : 'Drag directly from any object (or handle ■) for solid Block Shadow · Shift snaps 15°'}
                </span>
              </div>
            );
          })()
        ) : isFreehandCurveTool ? (
          /* Freehand & Curve Tools Property Bar (Dropdown matching image_2c33f052.png) */
          (() => {
            const curveTools = [
              { id: 'freehand' as ToolType, label: 'Freehand', shortcut: 'F5', icon: <IconFreehand className="w-4 h-4" /> },
              { id: 'line2p' as ToolType, label: '2-Point Line', icon: <IconLine2P className="w-4 h-4" /> },
              { id: 'bezier' as ToolType, label: 'Bézier', icon: <IconBezier className="w-4 h-4" /> },
              { id: 'pen' as ToolType, label: 'Pen', icon: <IconPen className="w-4 h-4" /> },
              { id: 'b_spline' as ToolType, label: 'B-Spline', icon: <IconBSpline className="w-4 h-4" /> },
              { id: 'polyline' as ToolType, label: 'Polyline', icon: <IconPolyline className="w-4 h-4" /> },
              { id: 'curve_3p' as ToolType, label: '3-Point Curve', icon: <IconCurve3P className="w-4 h-4" /> },
            ];
            const currentCurve = curveTools.find((ct) => ct.id === activeTool) || curveTools[0];
            return (
              <div className="flex items-center gap-2 w-full shrink-0">
                <div className="flex items-center gap-1 pr-2 border-r border-[#c2c5cb] shrink-0">
                  <IconFreehand className="w-3.5 h-3.5 text-[#0078d7]" />
                  <span className="font-semibold text-[11px]">Curve Tools</span>
                </div>

                {/* Freehand Curve Sub-Tools Dropdown */}
                <div className="relative shrink-0">
                  <button
                    ref={curveButtonRef}
                    onClick={() => {
                      if (!curveDropdownOpen && curveButtonRef.current) {
                        const rect = curveButtonRef.current.getBoundingClientRect();
                        setCurveMenuPos({
                          top: rect.bottom + 2,
                          left: Math.max(8, Math.min(rect.left, window.innerWidth - 210)),
                        });
                      }
                      setCurveDropdownOpen((prev) => !prev);
                    }}
                    className="h-6 min-w-[155px] px-2 bg-white border border-[#abadb3] hover:bg-[#e5f1fb] rounded-xs text-[11px] text-zinc-900 flex items-center justify-between gap-2 cursor-pointer shadow-2xs"
                    title="Select Freehand / Curve Tool"
                  >
                    <span className="flex items-center gap-1.5 font-medium">
                      {currentCurve.icon}
                      <span>{currentCurve.label}</span>
                    </span>
                    <ChevronDown className="w-3.5 h-3.5 text-zinc-600 shrink-0" />
                  </button>

                  {curveDropdownOpen && (
                    <ViewportDropdown
                      ref={curveDropdownRef}
                      style={{ top: curveMenuPos.top, left: curveMenuPos.left }}
                      className={`fixed z-[999] min-w-[195px] rounded-xs shadow-xl py-1 border text-[12px] ${
                        isDark
                          ? 'bg-[#4e5157] border-[#6a6e77] text-zinc-100'
                          : 'bg-[#f5f5f7] border-zinc-400 text-zinc-900'
                      }`}
                    >
                      {curveTools.map((ct) => {
                        const isSelected = activeTool === ct.id;
                        return (
                          <button
                            key={ct.id}
                            onClick={() => {
                              onSelectTool?.(ct.id);
                              setCurveDropdownOpen(false);
                            }}
                            className={`w-full px-2.5 py-1.5 flex items-center justify-between text-left hover:bg-[#0078d7] hover:text-white transition cursor-pointer ${
                              isSelected
                                ? isDark
                                  ? 'bg-[#5c6068] font-semibold text-white'
                                  : 'bg-[#dde8f5] font-semibold text-zinc-900'
                                : ''
                            }`}
                          >
                            <span className="flex items-center gap-2.5">
                              <span className="w-4 h-4 flex items-center justify-center shrink-0">{ct.icon}</span>
                              <span>{ct.label}</span>
                            </span>
                            <span className="flex items-center gap-1.5">
                              {ct.shortcut && <span className="text-[10px] opacity-65 font-mono">{ct.shortcut}</span>}
                              {isSelected && <Check className="w-3.5 h-3.5 shrink-0" />}
                            </span>
                          </button>
                        );
                      })}
                    </ViewportDropdown>
                  )}
                </div>

                <div className="h-6 w-px bg-[#c2c5cb] shrink-0" />

                {/* Outline Width & Dash Controls while Drawing */}
                <div className="flex items-center gap-1 shrink-0">
                  <IconPenNib className="w-4 h-4 text-zinc-700" />
                  <select
                    value={properties.strokeWidth}
                    onChange={(e) => onUpdateProperties({ strokeWidth: Number(e.target.value) })}
                    className="bg-white border border-[#abadb3] px-1.5 py-0.5 h-6 text-xs text-zinc-900 outline-none cursor-pointer"
                    title="Outline Width"
                  >
                    {STROKE_WIDTHS.map((sw) => (
                      <option key={sw.value} value={sw.value}>
                        {sw.label}
                      </option>
                    ))}
                    {!STROKE_WIDTHS.some((sw) => sw.value === properties.strokeWidth) && (
                      <option value={properties.strokeWidth}>{properties.strokeWidth} pt</option>
                    )}
                  </select>
                </div>

                <select
                  value={
                    !properties.strokeDashArray?.length
                      ? 'solid'
                      : properties.strokeDashArray[0] >= 4
                      ? 'dashed'
                      : 'dotted'
                  }
                  onChange={(e) => {
                    const val = e.target.value;
                    if (val === 'solid') onUpdateProperties({ strokeDashArray: [] });
                    else if (val === 'dashed') onUpdateProperties({ strokeDashArray: [6, 4] });
                    else if (val === 'dotted') onUpdateProperties({ strokeDashArray: [2, 2] });
                  }}
                  className="bg-white border border-[#abadb3] px-2 py-0.5 h-6 text-xs text-zinc-900 outline-none cursor-pointer shrink-0"
                  title="Outline Style"
                >
                  <option value="solid">━━━━━━ Solid</option>
                  <option value="dashed">━ ━ ━ ━ Dashed</option>
                  <option value="dotted">•••••••• Dotted</option>
                </select>

                <span className="ml-auto text-[10.5px] opacity-75 shrink-0">
                  {activeTool === 'freehand'
                    ? 'Click and drag to draw a freehand stroke; return to start endpoint to snap & close object'
                    : activeTool === 'line2p'
                    ? 'Click start point P1, move & click end point P2 (Esc to cancel)'
                    : activeTool === 'bezier' || activeTool === 'pen'
                    ? 'Click for corner or drag for smooth handle; Double-click / Enter to finish'
                    : activeTool === 'b_spline'
                    ? 'Click control vertices for smooth B-Spline; Double-click / Enter to finish'
                    : activeTool === 'polyline'
                    ? 'Click points to draw connected segments; Double-click / Enter to finish'
                    : 'Drag P1 → P2 chord, then move & click P3 to set arc'}
                </span>
              </div>
            );
          })()
        ) : isCropTool ? (
          /* Crop, Knife, Virtual Segment Delete & Eraser Property Bar (Dropdown matching image_e9f592a5.png) */
          (() => {
            const cropTools = [
              { id: 'crop' as ToolType, label: 'Crop', icon: <IconCrop className="w-4 h-4" /> },
              { id: 'knife' as ToolType, label: 'Knife', icon: <IconKnife className="w-4 h-4" /> },
              { id: 'virtual_segment_delete' as ToolType, label: 'Virtual Segment Delete', icon: <IconVirtualSegmentDelete className="w-4 h-4" /> },
              { id: 'eraser' as ToolType, label: 'Eraser', shortcut: 'X', dividerBefore: true, icon: <IconEraser className="w-4 h-4" /> },
            ];
            const currentCrop = cropTools.find((ct) => ct.id === activeTool) || cropTools[0];
            return (
              <div className="flex items-center gap-2 w-full shrink-0">
                <div className="flex items-center gap-1 pr-2 border-r border-[#c2c5cb] shrink-0">
                  <IconCrop className="w-3.5 h-3.5 text-[#0078d7]" />
                  <span className="font-semibold text-[11px]">Crop Tools</span>
                </div>

                {/* Crop Sub-Tools Dropdown */}
                <div className="relative shrink-0">
                  <button
                    ref={cropButtonRef}
                    onClick={() => {
                      if (!cropDropdownOpen && cropButtonRef.current) {
                        const rect = cropButtonRef.current.getBoundingClientRect();
                        setCropMenuPos({
                          top: rect.bottom + 2,
                          left: Math.max(8, Math.min(rect.left, window.innerWidth - 220)),
                        });
                      }
                      setCropDropdownOpen((prev) => !prev);
                    }}
                    className="h-6 min-w-[185px] px-2 bg-white border border-[#abadb3] hover:bg-[#e5f1fb] rounded-xs text-[11px] text-zinc-900 flex items-center justify-between gap-2 cursor-pointer shadow-2xs"
                    title="Select Crop / Segment Delete Tool"
                  >
                    <span className="flex items-center gap-1.5 font-medium">
                      {currentCrop.icon}
                      <span>{currentCrop.label}</span>
                    </span>
                    <ChevronDown className="w-3.5 h-3.5 text-zinc-600 shrink-0" />
                  </button>

                  {cropDropdownOpen && (
                    <ViewportDropdown
                      ref={cropDropdownRef}
                      style={{ top: cropMenuPos.top, left: cropMenuPos.left }}
                      className={`fixed z-[999] min-w-[215px] rounded-xs shadow-xl py-1 border text-[12px] ${
                        isDark
                          ? 'bg-[#4e5157] border-[#6a6e77] text-zinc-100'
                          : 'bg-[#f5f5f7] border-zinc-400 text-zinc-900'
                      }`}
                    >
                      {cropTools.map((ct) => {
                        const isSelected = activeTool === ct.id;
                        return (
                          <React.Fragment key={ct.id}>
                            {ct.dividerBefore && (
                              <div className={`my-1 h-px ${isDark ? 'bg-[#646870]' : 'bg-zinc-300'}`} />
                            )}
                            <button
                              onClick={() => {
                                onSelectTool?.(ct.id);
                                setCropDropdownOpen(false);
                              }}
                              className={`w-full px-2.5 py-1.5 flex items-center justify-between text-left hover:bg-[#0078d7] hover:text-white transition cursor-pointer ${
                                isSelected
                                  ? isDark
                                    ? 'bg-[#5c6068] font-semibold text-white'
                                    : 'bg-[#dde8f5] font-semibold text-zinc-900'
                                  : ''
                              }`}
                            >
                              <span className="flex items-center gap-2.5">
                                <span className="w-4 h-4 flex items-center justify-center shrink-0">{ct.icon}</span>
                                <span>{ct.label}</span>
                              </span>
                              <span className="flex items-center gap-1.5">
                                {ct.shortcut && <span className="text-[10px] opacity-65 font-mono">{ct.shortcut}</span>}
                                {isSelected && <Check className="w-3.5 h-3.5 shrink-0" />}
                              </span>
                            </button>
                          </React.Fragment>
                        );
                      })}
                    </ViewportDropdown>
                  )}
                </div>

                <div className="h-6 w-px bg-[#c2c5cb] shrink-0" />

                {/* Tool-Specific Controls for Crop, Knife, Virtual Segment Delete, Eraser */}
                {activeTool === 'crop' && (
                  <div className="flex items-center gap-2 shrink-0">
                    <div className="flex items-center gap-1 text-[11px]">
                      <span className="opacity-75 font-mono">X:</span>
                      <input
                        type="text"
                        disabled={!cropToolsConfig.cropRegion}
                        value={
                          numDraft?.field === 'crop_x'
                            ? numDraft.value
                            : cropToolsConfig.cropRegion
                            ? `${toDisplay(cropToolsConfig.cropRegion.x)}${unitSuffix}`
                            : ''
                        }
                        placeholder="—"
                        onFocus={(e) => {
                          if (!cropToolsConfig.cropRegion) return;
                          setNumDraft({ field: 'crop_x', value: String(toDisplay(cropToolsConfig.cropRegion.x)) });
                          setTimeout(() => e.target.select(), 0);
                        }}
                        onChange={(e) => setNumDraft({ field: 'crop_x', value: e.target.value })}
                        onBlur={(e) => {
                          if (skipNextBlurCommitRef.current) {
                            skipNextBlurCommitRef.current = false;
                          } else if (cropToolsConfig.cropRegion) {
                            const px = parseMeasurementToPx(e.currentTarget.value, pageConfig.units);
                            if (px !== null) {
                              onUpdateCropToolsConfig?.({
                                cropRegion: { ...cropToolsConfig.cropRegion, x: px },
                              });
                            }
                          }
                          setNumDraft(null);
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') (e.currentTarget as HTMLInputElement).blur();
                          else if (e.key === 'Escape') {
                            skipNextBlurCommitRef.current = true;
                            (e.currentTarget as HTMLInputElement).blur();
                          }
                        }}
                        className="w-16 bg-white border border-[#abadb3] px-1 py-0.5 h-6 text-[11px] text-zinc-900 font-mono disabled:opacity-50"
                        title={`Crop Left (${unitSuffix.trim()})`}
                      />
                      <span className="opacity-75 font-mono ml-1">Y:</span>
                      <input
                        type="text"
                        disabled={!cropToolsConfig.cropRegion}
                        value={
                          numDraft?.field === 'crop_y'
                            ? numDraft.value
                            : cropToolsConfig.cropRegion
                            ? `${toDisplay(cropToolsConfig.cropRegion.y)}${unitSuffix}`
                            : ''
                        }
                        placeholder="—"
                        onFocus={(e) => {
                          if (!cropToolsConfig.cropRegion) return;
                          setNumDraft({ field: 'crop_y', value: String(toDisplay(cropToolsConfig.cropRegion.y)) });
                          setTimeout(() => e.target.select(), 0);
                        }}
                        onChange={(e) => setNumDraft({ field: 'crop_y', value: e.target.value })}
                        onBlur={(e) => {
                          if (skipNextBlurCommitRef.current) {
                            skipNextBlurCommitRef.current = false;
                          } else if (cropToolsConfig.cropRegion) {
                            const px = parseMeasurementToPx(e.currentTarget.value, pageConfig.units);
                            if (px !== null) {
                              onUpdateCropToolsConfig?.({
                                cropRegion: { ...cropToolsConfig.cropRegion, y: px },
                              });
                            }
                          }
                          setNumDraft(null);
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') (e.currentTarget as HTMLInputElement).blur();
                          else if (e.key === 'Escape') {
                            skipNextBlurCommitRef.current = true;
                            (e.currentTarget as HTMLInputElement).blur();
                          }
                        }}
                        className="w-16 bg-white border border-[#abadb3] px-1 py-0.5 h-6 text-[11px] text-zinc-900 font-mono disabled:opacity-50"
                        title={`Crop Top (${unitSuffix.trim()})`}
                      />
                      <span className="opacity-75 font-mono ml-1">W:</span>
                      <input
                        type="text"
                        disabled={!cropToolsConfig.cropRegion}
                        value={
                          numDraft?.field === 'crop_w'
                            ? numDraft.value
                            : cropToolsConfig.cropRegion
                            ? `${toDisplay(cropToolsConfig.cropRegion.width)}${unitSuffix}`
                            : ''
                        }
                        placeholder="—"
                        onFocus={(e) => {
                          if (!cropToolsConfig.cropRegion) return;
                          setNumDraft({ field: 'crop_w', value: String(toDisplay(cropToolsConfig.cropRegion.width)) });
                          setTimeout(() => e.target.select(), 0);
                        }}
                        onChange={(e) => setNumDraft({ field: 'crop_w', value: e.target.value })}
                        onBlur={(e) => {
                          if (skipNextBlurCommitRef.current) {
                            skipNextBlurCommitRef.current = false;
                          } else if (cropToolsConfig.cropRegion) {
                            const px = parseMeasurementToPx(e.currentTarget.value, pageConfig.units);
                            if (px !== null && px > 0) {
                              onUpdateCropToolsConfig?.({
                                cropRegion: { ...cropToolsConfig.cropRegion, width: Math.max(10, px) },
                              });
                            }
                          }
                          setNumDraft(null);
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') (e.currentTarget as HTMLInputElement).blur();
                          else if (e.key === 'Escape') {
                            skipNextBlurCommitRef.current = true;
                            (e.currentTarget as HTMLInputElement).blur();
                          }
                        }}
                        className="w-16 bg-white border border-[#abadb3] px-1 py-0.5 h-6 text-[11px] text-zinc-900 font-mono disabled:opacity-50"
                        title={`Crop Width (${unitSuffix.trim()})`}
                      />
                      <span className="opacity-75 font-mono ml-1">H:</span>
                      <input
                        type="text"
                        disabled={!cropToolsConfig.cropRegion}
                        value={
                          numDraft?.field === 'crop_h'
                            ? numDraft.value
                            : cropToolsConfig.cropRegion
                            ? `${toDisplay(cropToolsConfig.cropRegion.height)}${unitSuffix}`
                            : ''
                        }
                        placeholder="—"
                        onFocus={(e) => {
                          if (!cropToolsConfig.cropRegion) return;
                          setNumDraft({ field: 'crop_h', value: String(toDisplay(cropToolsConfig.cropRegion.height)) });
                          setTimeout(() => e.target.select(), 0);
                        }}
                        onChange={(e) => setNumDraft({ field: 'crop_h', value: e.target.value })}
                        onBlur={(e) => {
                          if (skipNextBlurCommitRef.current) {
                            skipNextBlurCommitRef.current = false;
                          } else if (cropToolsConfig.cropRegion) {
                            const px = parseMeasurementToPx(e.currentTarget.value, pageConfig.units);
                            if (px !== null && px > 0) {
                              onUpdateCropToolsConfig?.({
                                cropRegion: { ...cropToolsConfig.cropRegion, height: Math.max(10, px) },
                              });
                            }
                          }
                          setNumDraft(null);
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') (e.currentTarget as HTMLInputElement).blur();
                          else if (e.key === 'Escape') {
                            skipNextBlurCommitRef.current = true;
                            (e.currentTarget as HTMLInputElement).blur();
                          }
                        }}
                        className="w-16 bg-white border border-[#abadb3] px-1 py-0.5 h-6 text-[11px] text-zinc-900 font-mono disabled:opacity-50"
                        title={`Crop Height (${unitSuffix.trim()})`}
                      />
                    </div>
                    <button
                      disabled={!cropToolsConfig.cropRegion}
                      onClick={() => onCropAction?.('apply_crop')}
                      className="h-6 px-2.5 bg-[#0078d7] hover:bg-[#006abc] text-white rounded-xs text-[11px] font-semibold flex items-center gap-1 cursor-pointer disabled:opacity-40 disabled:pointer-events-none shadow-2xs"
                      title="Apply Crop Region (Enter / Double-Click inside Crop Box)"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>Crop</span>
                    </button>
                    <button
                      disabled={!cropToolsConfig.cropRegion}
                      onClick={() => onCropAction?.('clear_crop')}
                      className="h-6 px-2 bg-white border border-[#abadb3] hover:bg-zinc-100 text-zinc-800 rounded-xs text-[11px] flex items-center gap-1 cursor-pointer disabled:opacity-40 disabled:pointer-events-none shadow-2xs"
                      title="Clear Crop Selection (Esc)"
                    >
                      <X className="w-3.5 h-3.5" />
                      <span>Clear</span>
                    </button>
                  </div>
                )}

                {activeTool === 'knife' && (
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      onClick={() => onUpdateCropToolsConfig?.({ knifeAutoGap: !cropToolsConfig.knifeAutoGap })}
                      className={`h-6 px-2.5 rounded-xs border text-[11px] font-medium cursor-pointer transition ${
                        cropToolsConfig.knifeAutoGap
                          ? 'bg-[#0078d7] text-white border-[#005a9e]'
                          : 'bg-white text-zinc-800 border-[#abadb3] hover:bg-zinc-100'
                      }`}
                      title="Slightly separate sliced halves after cutting"
                    >
                      Auto-Gap on Cut: {cropToolsConfig.knifeAutoGap ? 'On' : 'Off'}
                    </button>
                  </div>
                )}

                {activeTool === 'eraser' && (
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="text-[11px] opacity-80">Thickness:</span>
                    <input
                      type="number"
                      min={2}
                      max={120}
                      value={cropToolsConfig.eraserSize}
                      onChange={(e) => {
                        const val = Math.max(2, Math.min(120, Number(e.target.value) || 2));
                        onUpdateCropToolsConfig?.({ eraserSize: val });
                      }}
                      className="w-14 bg-white border border-[#abadb3] px-1.5 py-0.5 h-6 text-[11px] text-zinc-900 font-mono"
                      title="Eraser Nib Thickness (px)"
                    />
                    <select
                      value={cropToolsConfig.eraserSize}
                      onChange={(e) => onUpdateCropToolsConfig?.({ eraserSize: Number(e.target.value) })}
                      className="bg-white border border-[#abadb3] px-1.5 py-0.5 h-6 text-[11px] text-zinc-900 outline-none cursor-pointer"
                      title="Eraser Preset Thickness"
                    >
                      {[6, 12, 18, 28, 42, 64].map((sz) => (
                        <option key={sz} value={sz}>
                          {sz} px
                        </option>
                      ))}
                    </select>

                    <div className="h-5 w-px bg-[#c2c5cb] mx-0.5" />

                    <span className="text-[11px] opacity-80">Nib:</span>
                    <div className="flex items-center border border-[#abadb3] rounded-xs overflow-hidden bg-white">
                      <button
                        onClick={() => onUpdateCropToolsConfig?.({ eraserNib: 'round' })}
                        className={`h-6 px-2 text-[11px] flex items-center gap-1 cursor-pointer ${
                          cropToolsConfig.eraserNib === 'round'
                            ? 'bg-[#0078d7] text-white font-semibold'
                            : 'text-zinc-800 hover:bg-zinc-100'
                        }`}
                        title="Round Eraser Nib"
                      >
                        <span className="inline-block w-2.5 h-2.5 rounded-full border border-current bg-current/25" />
                        <span>Round</span>
                      </button>
                      <button
                        onClick={() => onUpdateCropToolsConfig?.({ eraserNib: 'square' })}
                        className={`h-6 px-2 text-[11px] flex items-center gap-1 border-l border-[#abadb3] cursor-pointer ${
                          cropToolsConfig.eraserNib === 'square'
                            ? 'bg-[#0078d7] text-white font-semibold'
                            : 'text-zinc-800 hover:bg-zinc-100'
                        }`}
                        title="Square Eraser Nib"
                      >
                        <span className="inline-block w-2.5 h-2.5 border border-current bg-current/25" />
                        <span>Square</span>
                      </button>
                    </div>
                  </div>
                )}

                <span className="ml-auto text-[10.5px] opacity-80 shrink-0">
                  {activeTool === 'crop'
                    ? cropToolsConfig.cropRegion
                      ? selectedObject
                        ? 'Target: Selected Object(s) Only • Double-click or Enter to Crop'
                        : 'Target: All Objects • Double-click or Enter to Crop'
                      : selectedObject
                      ? 'Selected Object(s) Mode: Drag crop box (other objects stay untouched)'
                      : 'Click an object to crop only it, or drag box to crop all objects'
                    : activeTool === 'knife'
                    ? 'Drag a line across any object to slice it into two pieces (Shift: 15°/45°/90°)'
                    : activeTool === 'virtual_segment_delete'
                    ? 'Hover & click any highlighted edge or curve segment to remove only that segment'
                    : 'Drag across objects to erase along the nib path (Shortcut: X)'}
                </span>
              </div>
            );
          })()
        ) : isSmartFillTool ? (
          /* Smart Fill Tool Property Bar */
          <div className="flex items-center gap-2.5 w-full shrink-0">
            <div className="flex items-center gap-1.5 pr-2.5 border-r border-[#c2c5cb] shrink-0">
              <Palette className="w-4 h-4 text-amber-500" />
              <span className="font-semibold text-[11px]">Smart Fill Tool</span>
            </div>

            {/* Fill Options */}
            <div className="flex items-center gap-1.5 pr-2.5 border-r border-[#c2c5cb] shrink-0">
              <span className="text-[11px] opacity-80">Fill:</span>
              <select
                value={smartFillConfig.useFillColor ? 'specify' : 'none'}
                onChange={(e) =>
                  onUpdateSmartFillConfig?.({ useFillColor: e.target.value === 'specify' })
                }
                className="h-6 text-[11px] bg-white text-zinc-900 border border-[#abadb3] rounded-xs px-1.5 outline-none cursor-pointer"
              >
                <option value="specify">Specify</option>
                <option value="none">No Fill</option>
              </select>
              {smartFillConfig.useFillColor && (
                <>
                  <input
                    type="color"
                    value={
                      /^#[0-9a-f]{6}$/i.test(smartFillConfig.fillColor)
                        ? smartFillConfig.fillColor
                        : '#00a651'
                    }
                    onChange={(e) => onUpdateSmartFillConfig?.({ fillColor: e.target.value })}
                    className="w-6 h-6 p-0.5 bg-white border border-[#abadb3] rounded-xs cursor-pointer"
                    title="Smart Fill Color"
                  />
                  <span className="font-mono text-[10.5px] uppercase min-w-[54px]">
                    {smartFillConfig.fillColor}
                  </span>
                </>
              )}
            </div>

            {/* Outline Options */}
            <div className="flex items-center gap-1.5 pr-2.5 border-r border-[#c2c5cb] shrink-0">
              <span className="text-[11px] opacity-80">Outline:</span>
              <select
                value={smartFillConfig.outlineMode}
                onChange={(e) => {
                  const mode = e.target.value as 'none' | 'specify';
                  onUpdateSmartFillConfig?.({
                    outlineMode: mode,
                    outlineWidth: mode === 'specify' ? Math.max(1, smartFillConfig.outlineWidth || 1) : 0,
                  });
                }}
                className="h-6 text-[11px] bg-white text-zinc-900 border border-[#abadb3] rounded-xs px-1.5 outline-none cursor-pointer"
              >
                <option value="none">No Outline</option>
                <option value="specify">Specify</option>
              </select>
              {smartFillConfig.outlineMode === 'specify' && (
                <>
                  <select
                    value={smartFillConfig.outlineWidth || 1}
                    onChange={(e) =>
                      onUpdateSmartFillConfig?.({ outlineWidth: Number(e.target.value) || 1 })
                    }
                    className="h-6 text-[11px] bg-white text-zinc-900 border border-[#abadb3] rounded-xs px-1 outline-none cursor-pointer"
                    title="Outline Width"
                  >
                    {[0.5, 1, 1.5, 2, 3, 5, 8].map((w) => (
                      <option key={w} value={w}>
                        {w} px
                      </option>
                    ))}
                  </select>
                  <input
                    type="color"
                    value={
                      /^#[0-9a-f]{6}$/i.test(smartFillConfig.outlineColor)
                        ? smartFillConfig.outlineColor
                        : '#000000'
                    }
                    onChange={(e) => onUpdateSmartFillConfig?.({ outlineColor: e.target.value })}
                    className="w-6 h-6 p-0.5 bg-white border border-[#abadb3] rounded-xs cursor-pointer"
                    title="Outline Color"
                  />
                </>
              )}
            </div>

            <button
              onClick={() => onSelectTool?.('pick')}
              className="h-6 px-2.5 bg-white border border-[#abadb3] hover:bg-[#e5f1fb] hover:border-[#0078d7] rounded-xs text-[11px] text-zinc-900 font-medium cursor-pointer shadow-2xs shrink-0"
              title="Finish Smart Fill and switch to Pick Tool (Esc)"
            >
              Done (Pick)
            </button>

            <span className="ml-auto text-[10.5px] opacity-75 shrink-0">
              Click inside any overlapping intersection or enclosed area to create a new filled object
            </span>
          </div>
        ) : isTransparencyTool ? (
          /* Transparency Tool Property Bar */
          <div className="flex items-center gap-2.5 w-full shrink-0">
            <div className="flex items-center gap-1.5 pr-2.5 border-r border-[#c2c5cb] shrink-0">
              <span className="inline-block w-3.5 h-3.5 rounded-xs border border-zinc-500 bg-gradient-to-br from-[#0078d7] to-transparent shrink-0" />
              <span className="font-semibold text-[11px]">Transparency Tool</span>
            </div>

            <div className="flex items-center gap-2 pr-2.5 border-r border-[#c2c5cb] shrink-0">
              <span className="text-[11px] opacity-80">Current Transparency:</span>
              <span className="font-mono text-[11px] font-semibold px-1.5 py-0.5 bg-white border border-[#abadb3] rounded-xs text-zinc-900 min-w-[44px] text-center">
                {Math.round((1 - (properties.opacity ?? 1)) * 100)}%
              </span>
            </div>

            <button
              onClick={() => onSelectTool?.('pick')}
              className="h-6 px-2.5 bg-white border border-[#abadb3] hover:bg-[#e5f1fb] hover:border-[#0078d7] rounded-xs text-[11px] text-zinc-900 font-medium cursor-pointer shadow-2xs shrink-0"
              title="Finish Transparency adjustment and switch to Pick Tool (Esc)"
            >
              Done (Pick)
            </button>

            <span className="ml-auto text-[10.5px] opacity-75 shrink-0">
              Click any object on canvas to open the temporary transparency % box below it
            </span>
          </div>
        ) : isEyedropperTool ? (
          /* Color Eyedropper Property Bar */
          <div className="flex items-center gap-3 w-full shrink-0">
            <div className="flex items-center gap-1.5 pr-2.5 border-r border-[#c2c5cb] shrink-0">
              <IconEyedropper className="w-4 h-4 text-[#0078d7]" />
              <span className="font-semibold text-[11px]">Color Eyedropper (I)</span>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <span className="text-[11px] opacity-80">Primary Fill:</span>
              <span
                className="inline-block w-4 h-4 rounded-xs border border-zinc-500 shadow-2xs shrink-0"
                style={{
                  background:
                    !currentFill || currentFill === 'transparent'
                      ? 'repeating-conic-gradient(#d4d4d8 0% 25%, #ffffff 0% 50%) 50% / 8px 8px'
                      : currentFill,
                }}
                title={`Primary Fill: ${currentFill}`}
              />
              <span className="font-mono text-[11px] font-medium min-w-[60px]">
                {!currentFill || currentFill === 'transparent' ? 'None' : currentFill.toUpperCase()}
              </span>
            </div>

            <div className="flex items-center gap-2 pl-2 border-l border-[#c2c5cb] shrink-0">
              <span className="text-[11px] opacity-80">Primary Stroke:</span>
              <span
                className="inline-block w-4 h-4 rounded-xs border border-zinc-500 shadow-2xs shrink-0"
                style={{
                  background:
                    !currentStroke || currentStroke === 'transparent'
                      ? 'repeating-conic-gradient(#d4d4d8 0% 25%, #ffffff 0% 50%) 50% / 8px 8px'
                      : currentStroke,
                }}
                title={`Primary Stroke: ${currentStroke}`}
              />
              <span className="font-mono text-[11px] font-medium min-w-[60px]">
                {!currentStroke || currentStroke === 'transparent' ? 'None' : currentStroke.toUpperCase()}
              </span>
            </div>

            <button
              onClick={() => onSelectTool?.('pick')}
              className="ml-2 h-6 px-2.5 bg-white border border-[#abadb3] hover:bg-[#e5f1fb] rounded-xs text-[11px] text-zinc-900 font-medium cursor-pointer shadow-2xs shrink-0"
              title="Return to Pick Tool"
            >
              Done (Pick)
            </button>

            <span className="ml-auto text-[10.5px] opacity-75 shrink-0">
              Click any canvas object to sample its Fill & Stroke • Hold Shift to sample multiple
            </span>
          </div>
        ) : isZoomTool ? (
          /* Zoom / Pan Tool Property Bar with Zoom Levels Dropdown & To Page */
          <div className="flex items-center gap-2 w-full shrink-0">
            <div className="flex items-center gap-1.5 pr-2.5 border-r border-[#c2c5cb] shrink-0">
              <ZoomIn className="w-4 h-4 text-[#0078d7]" />
              <span className="font-semibold text-[11px]">
                {activeTool === 'pan' ? 'Pan Tool (H)' : 'Zoom Tool (F2)'}
              </span>
            </div>

            <div className="flex items-center bg-white border border-[#abadb3] rounded-xs px-1.5 py-0.5 h-6 shrink-0">
              <select
                value={Math.max(1, Math.round(zoomLevel * 100))}
                onChange={(e) => {
                  const val = e.target.value;
                  if (val === 'to_page' || val === 'to_width' || val === 'to_height' || val === 'to_fit') {
                    onZoomMode?.(val);
                  } else {
                    onZoomSet(Math.min(4096, Math.max(0.01, Number(val) / 100)));
                  }
                }}
                className="text-xs text-zinc-900 bg-transparent outline-none cursor-pointer pr-1 font-sans"
              >
                <optgroup label="Fit Options">
                  <option value="to_page">To Page (Shift+F4)</option>
                  <option value="to_width">To Width</option>
                  <option value="to_height">To Height</option>
                  <option value="to_fit">To Fit (F4)</option>
                </optgroup>
                <optgroup label="Zoom Levels">
                  {(() => {
                    const curPct = Math.max(1, Math.round(zoomLevel * 100));
                    const presets = [10, 25, 50, 75, 100, 150, 200, 400, 800, 1600, 3200];
                    const list = presets.includes(curPct)
                      ? presets
                      : [...presets, curPct].sort((a, b) => a - b);
                    return list.map((pct) => (
                      <option key={pct} value={pct}>
                        {pct.toLocaleString()}%
                      </option>
                    ));
                  })()}
                </optgroup>
              </select>
            </div>

            <button
              onClick={onZoomIn}
              className="h-6 px-2 bg-white border border-[#abadb3] hover:bg-[#e5f1fb] hover:border-[#0078d7] rounded-xs text-[11px] text-zinc-900 font-medium flex items-center gap-1 cursor-pointer shrink-0"
              title="Zoom In (Ctrl++)"
            >
              <ZoomIn className="w-3.5 h-3.5 text-[#0078d7]" />
              <span>Zoom In</span>
            </button>

            <button
              onClick={onZoomOut}
              className="h-6 px-2 bg-white border border-[#abadb3] hover:bg-[#e5f1fb] hover:border-[#0078d7] rounded-xs text-[11px] text-zinc-900 font-medium flex items-center gap-1 cursor-pointer shrink-0"
              title="Zoom Out (Ctrl+-)"
            >
              <ZoomOut className="w-3.5 h-3.5 text-[#0078d7]" />
              <span>Zoom Out</span>
            </button>

            <div className="h-5 w-px bg-[#c2c5cb] shrink-0" />

            <button
              onClick={() => onZoomSet(1)}
              className="h-6 px-2 bg-white border border-[#abadb3] hover:bg-[#e5f1fb] hover:border-[#0078d7] rounded-xs text-[11px] text-zinc-900 font-medium cursor-pointer shrink-0"
              title="Zoom to Actual Size (100%) (Ctrl+Alt+0)"
            >
              1:1 (100%)
            </button>

            <button
              onClick={() => onZoomMode?.('to_page')}
              className="h-6 px-2.5 bg-[#e5f1fb] border border-[#0078d7] hover:bg-[#cce8ff] rounded-xs text-[11px] text-zinc-900 font-semibold cursor-pointer shrink-0"
              title="Fit to Page (Ctrl+Shift+E / Shift+F4)"
            >
              To Page
            </button>

            <button
              onClick={() => onZoomMode?.('to_width')}
              className="h-6 px-2 bg-white border border-[#abadb3] hover:bg-[#e5f1fb] hover:border-[#0078d7] rounded-xs text-[11px] text-zinc-900 font-medium cursor-pointer shrink-0"
              title="Zoom To Page Width"
            >
              To Width
            </button>

            <button
              onClick={() => onZoomMode?.('to_height')}
              className="h-6 px-2 bg-white border border-[#abadb3] hover:bg-[#e5f1fb] hover:border-[#0078d7] rounded-xs text-[11px] text-zinc-900 font-medium cursor-pointer shrink-0"
              title="Zoom To Page Height"
            >
              To Height
            </button>

            <button
              onClick={() => onZoomMode?.('to_fit')}
              className="h-6 px-2 bg-white border border-[#abadb3] hover:bg-[#e5f1fb] hover:border-[#0078d7] rounded-xs text-[11px] text-zinc-900 font-medium cursor-pointer shrink-0"
              title="Zoom To Fit All Objects (F4)"
            >
              To Fit
            </button>
          </div>
        ) : isText ? (
          /* When Text is Selected or Text Tool Active: Full Typography & Font Styling Property Bar */
          <div className="flex items-center gap-2 w-full shrink-0">
            {/* Origin & Positions if text selected */}
            {selectedObject ? (
              <>
                <div className="w-6 h-6 border border-[#abadb3] bg-white grid grid-cols-3 grid-rows-3 p-0.5 gap-0.5 rounded-xs" title="Object Origin (Anchor Point)">
                  {[0, 1, 2, 3, 4, 5, 6, 7, 8].map((idx) => (
                    <button
                      key={idx}
                      type="button"
                      title={ORIGIN_LABELS[idx]}
                      onClick={() => handleSelectAnchor(idx)}
                      className={`w-full h-full rounded-none transition cursor-pointer ${
                        activeAnchor === idx ? 'bg-[#00aeef] border border-[#0072bc]' : 'bg-[#e5e7eb] hover:bg-[#9ca3af]'
                      }`}
                    />
                  ))}
                </div>
                <div className="flex flex-col gap-0.5">
                  <div className="flex items-center">
                    <span className="w-3.5 text-zinc-500 font-mono text-[11px]">X:</span>
                    <input
                      type="text"
                      value={numDraft?.field === 'text_x' ? numDraft.value : `${toDisplay(properties.x)}${unitSuffix}`}
                      onFocus={(e) => {
                        setNumDraft({ field: 'text_x', value: String(toDisplay(properties.x)) });
                        setTimeout(() => e.target.select(), 0);
                      }}
                      onChange={(e) => setNumDraft({ field: 'text_x', value: e.target.value })}
                      onBlur={(e) => {
                        if (skipNextBlurCommitRef.current) {
                          skipNextBlurCommitRef.current = false;
                        } else {
                          const px = parseMeasurementToPx(e.currentTarget.value, pageConfig.units);
                          if (px !== null) onUpdateProperties({ x: px });
                        }
                        setNumDraft(null);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') (e.currentTarget as HTMLInputElement).blur();
                        else if (e.key === 'Escape') {
                          skipNextBlurCommitRef.current = true;
                          (e.currentTarget as HTMLInputElement).blur();
                        }
                      }}
                      title="Origin X (supports e.g. 1&quot;, 25.4mm, 2.54cm)"
                      className="w-16 h-4 bg-white border border-[#abadb3] px-1 text-right text-[11px] font-mono text-zinc-900 outline-none focus:border-[#0078d7]"
                    />
                  </div>
                  <div className="flex items-center">
                    <span className="w-3.5 text-zinc-500 font-mono text-[11px]">Y:</span>
                    <input
                      type="text"
                      value={numDraft?.field === 'text_y' ? numDraft.value : `${toDisplay(properties.y)}${unitSuffix}`}
                      onFocus={(e) => {
                        setNumDraft({ field: 'text_y', value: String(toDisplay(properties.y)) });
                        setTimeout(() => e.target.select(), 0);
                      }}
                      onChange={(e) => setNumDraft({ field: 'text_y', value: e.target.value })}
                      onBlur={(e) => {
                        if (skipNextBlurCommitRef.current) {
                          skipNextBlurCommitRef.current = false;
                        } else {
                          const px = parseMeasurementToPx(e.currentTarget.value, pageConfig.units);
                          if (px !== null) onUpdateProperties({ y: px });
                        }
                        setNumDraft(null);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') (e.currentTarget as HTMLInputElement).blur();
                        else if (e.key === 'Escape') {
                          skipNextBlurCommitRef.current = true;
                          (e.currentTarget as HTMLInputElement).blur();
                        }
                      }}
                      title="Origin Y (supports e.g. 1&quot;, 25.4mm, 2.54cm)"
                      className="w-16 h-4 bg-white border border-[#abadb3] px-1 text-right text-[11px] font-mono text-zinc-900 outline-none focus:border-[#0078d7]"
                    />
                  </div>
                </div>
                <div className="h-6 w-px bg-[#c2c5cb] shrink-0" />
              </>
            ) : null}

            {/* Angle of Rotation + Mirror Horizontally/Vertically (matches Text Property Bar) */}
            <div className="flex items-center gap-1.5 shrink-0">
              <div className="flex items-center" title="Angle of Rotation">
                <RotateCcw className="w-3.5 h-3.5 text-zinc-600 mr-1" />
                <input
                  type="text"
                  disabled={!selectedObject}
                  value={
                    numDraft?.field === 'text_angle'
                      ? numDraft.value
                      : Number((((properties.angle || 0) % 360) + 360) % 360).toFixed(1)
                  }
                  onFocus={() =>
                    setNumDraft({
                      field: 'text_angle',
                      value: Number((((properties.angle || 0) % 360) + 360) % 360).toFixed(1),
                    })
                  }
                  onChange={(e) => {
                    const raw = e.target.value;
                    setNumDraft({ field: 'text_angle', value: raw });
                    const parsed = parseFloat(raw);
                    if (!isNaN(parsed)) onUpdateProperties({ angle: parsed });
                  }}
                  onBlur={() => setNumDraft(null)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') (e.currentTarget as HTMLInputElement).blur();
                  }}
                  className="w-12 h-6 bg-white border border-[#abadb3] px-1 text-right text-xs font-mono text-zinc-900 outline-none focus:border-[#0078d7] disabled:bg-zinc-100 disabled:text-zinc-400"
                />
                <span className="text-zinc-600 text-xs ml-0.5">°</span>
              </div>

              <div className="flex items-center bg-[#f0f1f3] border border-[#abadb3] rounded-xs p-0.5 shrink-0">
                <button
                  type="button"
                  disabled={!selectedObject}
                  onClick={onFlipH}
                  title="Mirror Horizontally"
                  className="p-0.5 hover:bg-[#dbe0e6] rounded-xs disabled:opacity-40 cursor-pointer disabled:cursor-default"
                >
                  <IconMirrorHorizontal className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  disabled={!selectedObject}
                  onClick={onFlipV}
                  title="Mirror Vertically"
                  className="p-0.5 hover:bg-[#dbe0e6] rounded-xs disabled:opacity-40 cursor-pointer disabled:cursor-default"
                >
                  <IconMirrorVertical className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="h-6 w-px bg-[#c2c5cb] shrink-0" />

            {/* Font Family Dropdown */}
            <div className="flex items-center gap-1 shrink-0">
              <span className="text-zinc-500 font-semibold text-[11px]">Font:</span>
              <select
                value={properties.fontFamily || 'Montserrat'}
                onChange={(e) => onUpdateProperties({ fontFamily: e.target.value })}
                className="bg-white border border-[#abadb3] px-2 py-0.5 h-6 text-xs text-zinc-900 outline-none focus:border-[#0078d7] cursor-pointer min-w-[130px] max-w-[160px]"
                title="Font List (Select Typeface)"
                style={{ fontFamily: properties.fontFamily || 'Montserrat' }}
              >
                <optgroup label="Sans-Serif">
                  {POPULAR_FONTS.filter((f) => f.category === 'Sans-Serif').map((f) => (
                    <option key={f.name} value={f.name} style={{ fontFamily: f.name }}>
                      {f.name}
                    </option>
                  ))}
                </optgroup>
                <optgroup label="Serif">
                  {POPULAR_FONTS.filter((f) => f.category === 'Serif').map((f) => (
                    <option key={f.name} value={f.name} style={{ fontFamily: f.name }}>
                      {f.name}
                    </option>
                  ))}
                </optgroup>
                <optgroup label="Display">
                  {POPULAR_FONTS.filter((f) => f.category === 'Display').map((f) => (
                    <option key={f.name} value={f.name} style={{ fontFamily: f.name }}>
                      {f.name}
                    </option>
                  ))}
                </optgroup>
                <optgroup label="Script">
                  {POPULAR_FONTS.filter((f) => f.category === 'Script').map((f) => (
                    <option key={f.name} value={f.name} style={{ fontFamily: f.name }}>
                      {f.name}
                    </option>
                  ))}
                </optgroup>
                <optgroup label="Monospace">
                  {POPULAR_FONTS.filter((f) => f.category === 'Monospace').map((f) => (
                    <option key={f.name} value={f.name} style={{ fontFamily: f.name }}>
                      {f.name}
                    </option>
                  ))}
                </optgroup>
              </select>
            </div>

            {/* Font Size with quick presets */}
            <div className="flex items-center gap-1 shrink-0">
              <span className="text-zinc-500 font-semibold text-[11px]">Size:</span>
              <div className="flex items-center border border-[#abadb3] bg-white h-6">
                <input
                  type="number"
                  min="4"
                  max="500"
                  value={properties.fontSize || 24}
                  onChange={(e) => {
                    const val = Number(e.target.value);
                    if (val > 0) onUpdateProperties({ fontSize: val });
                  }}
                  className="w-12 px-1 text-center text-xs text-zinc-900 outline-none font-mono"
                  title="Font Size (pt) — Ctrl+Shift+> to Increase"
                />
                <select
                  value={properties.fontSize || 24}
                  onChange={(e) => onUpdateProperties({ fontSize: Number(e.target.value) })}
                  className="w-4 bg-zinc-100 hover:bg-zinc-200 border-l border-[#abadb3] text-[10px] text-zinc-700 outline-none cursor-pointer h-full px-0"
                  title="Preset Sizes"
                >
                  {FONT_SIZES.map((sz) => (
                    <option key={sz} value={sz}>
                      {sz} pt
                    </option>
                  ))}
                </select>
              </div>
              <span className="text-zinc-500 text-[10px]">pt</span>
            </div>

            {/* Change Case (AA) quick menu button right next to Font Size */}
            <div className="relative shrink-0">
              <button
                type="button"
                disabled={!selectedObject}
                onClick={() => setCaseMenuOpen((o) => !o)}
                title="Change Case (AA)"
                className="h-6 px-1.5 flex items-center gap-0.5 rounded-xs border border-[#abadb3] bg-white hover:bg-[#e5f1fb] hover:border-[#0078d7] text-zinc-800 disabled:opacity-40 cursor-pointer disabled:cursor-default"
              >
                <IconChangeCase className="w-4 h-4" />
                <ChevronDown className="w-2.5 h-2.5 text-zinc-500" />
              </button>
              {caseMenuOpen && selectedObject && (
                <ViewportDropdown
                  className="absolute left-0 top-7 z-50 w-36 bg-white border border-[#abadb3] shadow-md py-1 text-xs text-zinc-800"
                  onMouseLeave={() => setCaseMenuOpen(false)}
                >
                  <button
                    type="button"
                    onClick={() => handleTransformCase('upper')}
                    className="w-full px-3 py-1.5 text-left hover:bg-[#e5f1fb] flex items-center justify-between"
                  >
                    <span>UPPERCASE</span>
                    <span className="font-mono text-[10px] text-zinc-500">AA</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleTransformCase('lower')}
                    className="w-full px-3 py-1.5 text-left hover:bg-[#e5f1fb] flex items-center justify-between"
                  >
                    <span>lowercase</span>
                    <span className="font-mono text-[10px] text-zinc-500">aa</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleTransformCase('title')}
                    className="w-full px-3 py-1.5 text-left hover:bg-[#e5f1fb] flex items-center justify-between"
                  >
                    <span>Title Case</span>
                    <span className="font-mono text-[10px] text-zinc-500">Aa</span>
                  </button>
                </ViewportDropdown>
              )}
            </div>

            <div className="h-6 w-px bg-[#c2c5cb] shrink-0" />

            {/* Font Style Toggles: Bold, Italic, Underline, Strikethrough */}
            <div className="flex items-center border border-[#abadb3] rounded-xs bg-white p-0.5 gap-0.5 shrink-0">
              <button
                onClick={() =>
                  onUpdateProperties({
                    fontWeight: properties.fontWeight === 'bold' || properties.fontWeight === '700' ? 'normal' : 'bold',
                  })
                }
                title="Bold (Ctrl+B)"
                className={`w-6 h-5 flex items-center justify-center rounded-xs transition ${
                  properties.fontWeight === 'bold' || properties.fontWeight === '700'
                    ? 'bg-[#00aeef] text-white font-bold'
                    : 'text-zinc-700 hover:bg-zinc-200'
                }`}
              >
                <Bold className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={() =>
                  onUpdateProperties({
                    fontStyle: properties.fontStyle === 'italic' ? 'normal' : 'italic',
                  })
                }
                title="Italic (Ctrl+I)"
                className={`w-6 h-5 flex items-center justify-center rounded-xs transition ${
                  properties.fontStyle === 'italic'
                    ? 'bg-[#00aeef] text-white'
                    : 'text-zinc-700 hover:bg-zinc-200'
                }`}
              >
                <Italic className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={() => onUpdateProperties({ underline: !properties.underline })}
                title="Underline (Ctrl+U)"
                className={`w-6 h-5 flex items-center justify-center rounded-xs transition ${
                  properties.underline ? 'bg-[#00aeef] text-white' : 'text-zinc-700 hover:bg-zinc-200'
                }`}
              >
                <Underline className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={() => onUpdateProperties({ linethrough: !properties.linethrough })}
                title="Strikethrough (Ctrl+Shift+K)"
                className={`w-6 h-5 flex items-center justify-center rounded-xs transition ${
                  properties.linethrough ? 'bg-[#00aeef] text-white' : 'text-zinc-700 hover:bg-zinc-200'
                }`}
              >
                <Strikethrough className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="h-6 w-px bg-[#c2c5cb] shrink-0" />

            {/* Text Alignment */}
            <div className="flex items-center border border-[#abadb3] rounded-xs bg-white p-0.5 gap-0.5 shrink-0">
              <button
                onClick={() => onUpdateProperties({ textAlign: 'left' })}
                title="Align Left (L)"
                className={`w-6 h-5 flex items-center justify-center rounded-xs transition ${
                  properties.textAlign === 'left' || !properties.textAlign ? 'bg-[#00aeef] text-white' : 'text-zinc-700 hover:bg-zinc-200'
                }`}
              >
                <AlignLeft className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={() => onUpdateProperties({ textAlign: 'center' })}
                title="Align Center"
                className={`w-6 h-5 flex items-center justify-center rounded-xs transition ${
                  properties.textAlign === 'center' ? 'bg-[#00aeef] text-white' : 'text-zinc-700 hover:bg-zinc-200'
                }`}
              >
                <AlignCenter className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={() => onUpdateProperties({ textAlign: 'right' })}
                title="Align Right (Ctrl+R)"
                className={`w-6 h-5 flex items-center justify-center rounded-xs transition ${
                  properties.textAlign === 'right' ? 'bg-[#00aeef] text-white' : 'text-zinc-700 hover:bg-zinc-200'
                }`}
              >
                <AlignRight className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={() => onUpdateProperties({ textAlign: 'justify' })}
                title="Fully Justify (Ctrl+J)"
                className={`w-6 h-5 flex items-center justify-center rounded-xs transition ${
                  properties.textAlign === 'justify' ? 'bg-[#00aeef] text-white' : 'text-zinc-700 hover:bg-zinc-200'
                }`}
              >
                <AlignJustify className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="h-6 w-px bg-[#c2c5cb] shrink-0" />

            {/* Font Colors: Fill, Outline Stroke, Background */}
            <div className="flex items-center gap-2 shrink-0">
              {/* Text Fill Color */}
              <div className="flex items-center gap-1" title="Font Color (Text Fill)">
                <span className="text-zinc-600 font-semibold text-[11px] flex items-center gap-0.5">
                  <Type className="w-3 h-3 text-[#00aeef]" />
                  Color:
                </span>
                <input
                  type="color"
                  value={
                    typeof properties.fill === 'string' && properties.fill.startsWith('#')
                      ? properties.fill
                      : '#000000'
                  }
                  onChange={(e) => onUpdateProperties({ fill: e.target.value })}
                  className="w-5 h-5 border border-[#abadb3] bg-white cursor-pointer rounded-xs p-0"
                />
              </div>

              {/* Text Outline Stroke */}
              <div className="flex items-center gap-1" title="Font Outline (Stroke Color & Width)">
                <span className="text-zinc-600 font-semibold text-[11px] flex items-center gap-0.5">
                  <IconPenNib className="w-3 h-3 text-amber-600" />
                  Outline:
                </span>
                <input
                  type="color"
                  value={
                    typeof properties.stroke === 'string' && properties.stroke.startsWith('#')
                      ? properties.stroke
                      : '#000000'
                  }
                  onChange={(e) => onUpdateProperties({ stroke: e.target.value })}
                  className="w-5 h-5 border border-[#abadb3] bg-white cursor-pointer rounded-xs p-0"
                />
                <select
                  value={selectedObject ? Number(selectedObject.strokeWidth || 0) : 0}
                  onChange={(e) => onUpdateProperties({ strokeWidth: Number(e.target.value) })}
                  className="bg-white border border-[#abadb3] px-1 py-0.5 h-5 text-[11px] text-zinc-900 outline-none cursor-pointer"
                >
                  {STROKE_WIDTHS.map((sw) => (
                    <option key={sw.value} value={sw.value}>
                      {sw.label}
                    </option>
                  ))}
                  {selectedObject &&
                    !STROKE_WIDTHS.some((sw) => sw.value === Number(selectedObject.strokeWidth || 0)) && (
                      <option value={Number(selectedObject.strokeWidth || 0)}>
                        {selectedObject.strokeWidth} pt
                      </option>
                    )}
                </select>
              </div>

              {/* Background Highlight */}
              <div className="flex items-center gap-1" title="Text Highlight / Background Color">
                <span className="text-zinc-500 text-[11px]">Bg:</span>
                <input
                  type="color"
                  value={
                    properties.textBackgroundColor && properties.textBackgroundColor.startsWith('#')
                      ? properties.textBackgroundColor
                      : '#ffffff'
                  }
                  onChange={(e) => onUpdateProperties({ textBackgroundColor: e.target.value })}
                  className="w-5 h-5 border border-[#abadb3] bg-white cursor-pointer rounded-xs p-0"
                />
                {properties.textBackgroundColor && properties.textBackgroundColor !== 'transparent' && (
                  <button
                    onClick={() => onUpdateProperties({ textBackgroundColor: 'transparent' })}
                    title="Clear Background Highlight"
                    className="text-[10px] text-zinc-500 hover:text-red-500 px-1"
                  >
                    ✕
                  </button>
                )}
              </div>
            </div>

            <div className="h-6 w-px bg-[#c2c5cb] shrink-0" />

            {/* Tracking (charSpacing) & Leading (lineHeight) */}
            <div className="flex items-center gap-2 shrink-0">
              <div className="flex items-center gap-1" title="Character Spacing (Tracking)">
                <span className="text-zinc-500 font-mono text-[10px]">AV:</span>
                <input
                  type="number"
                  step="10"
                  min="-200"
                  max="1000"
                  value={properties.charSpacing || 0}
                  onChange={(e) => onUpdateProperties({ charSpacing: Number(e.target.value) })}
                  className="w-12 h-5 bg-white border border-[#abadb3] px-1 text-right text-[11px] font-mono text-zinc-900 outline-none"
                />
              </div>

              <div className="flex items-center gap-1" title="Line Spacing (Leading / Line Height)">
                <span className="text-zinc-500 font-mono text-[10px]">LH:</span>
                <input
                  type="number"
                  step="0.1"
                  min="0.5"
                  max="5"
                  value={properties.lineHeight || 1.16}
                  onChange={(e) => onUpdateProperties({ lineHeight: Number(e.target.value) })}
                  className="w-12 h-5 bg-white border border-[#abadb3] px-1 text-right text-[11px] font-mono text-zinc-900 outline-none"
                />
              </div>
            </div>

            <div className="h-6 w-px bg-[#c2c5cb] shrink-0" />

            {/* Case Conversion */}
            <div className="flex items-center border border-[#abadb3] rounded-xs bg-white p-0.5 gap-0.5 shrink-0">
              <button
                onClick={() => handleTransformCase('upper')}
                title="Convert to UPPERCASE"
                className="px-1.5 h-5 text-[11px] font-bold text-zinc-700 hover:bg-zinc-200 rounded-xs"
              >
                AA
              </button>
              <button
                onClick={() => handleTransformCase('lower')}
                title="Convert to lowercase"
                className="px-1.5 h-5 text-[11px] font-normal text-zinc-700 hover:bg-zinc-200 rounded-xs"
              >
                aa
              </button>
              <button
                onClick={() => handleTransformCase('title')}
                title="Convert to Title Case"
                className="px-1.5 h-5 text-[11px] capitalize text-zinc-700 hover:bg-zinc-200 rounded-xs"
              >
                Aa
              </button>
            </div>

            {/* Curve to Text & Convert to Curves Buttons for Text */}
            <button
              type="button"
              disabled={!selectedObject}
              onClick={() => onTextAction?.('curve_to_text')}
              title="Curve to Text (Arch, Smile, Wave, Circle or Path)..."
              className="px-2 py-0.5 rounded-xs border border-[#abadb3] bg-white hover:bg-[#e5f1fb] hover:border-[#0078d7] flex items-center gap-1 text-xs text-zinc-900 font-medium shrink-0 transition disabled:opacity-40 cursor-pointer disabled:cursor-default"
            >
              <IconFitTextToPath className="w-3.5 h-3.5 text-[#0078d7]" />
              <span>Curve to Text</span>
            </button>
            <button
              type="button"
              disabled={!selectedObject}
              onClick={() => onConvertToCurves?.()}
              title="Convert Text to Curves (Ctrl+Q)"
              className="px-2 py-0.5 rounded-xs border border-[#abadb3] bg-white hover:bg-[#e5f1fb] hover:border-[#0078d7] flex items-center gap-1 text-xs text-zinc-900 font-medium shrink-0 transition disabled:opacity-40 cursor-pointer disabled:cursor-default"
            >
              <IconPenNib className="w-3.5 h-3.5 text-[#0078d7]" />
              <span>To Curves</span>
            </button>

            {/* PowerClip Button for Text */}
            <button
              onClick={onPowerClipPlace}
              title="PowerClip: Place Inside Frame..."
              className="px-2 py-0.5 rounded-xs border border-[#abadb3] bg-white hover:bg-[#e5f1fb] hover:border-[#0078d7] flex items-center gap-1 text-xs text-zinc-900 font-medium shrink-0 transition"
            >
              <IconPowerClip className="w-3.5 h-3.5 text-[#0078d7]" />
              <span>PowerClip</span>
            </button>
          </div>
        ) : isSelected ? (
          /* When Object / Rectangle is Selected: EXACT Row 3 from Screenshot */
          <div className="flex items-center gap-2 w-full">
            {/* 1. 9-Point Anchor Box (Object Origin selector) */}
            <div className="w-6 h-6 border border-[#abadb3] bg-white grid grid-cols-3 grid-rows-3 p-0.5 gap-0.5 rounded-xs" title="Object Origin (Anchor Point)">
              {[0, 1, 2, 3, 4, 5, 6, 7, 8].map((idx) => (
                <button
                  key={idx}
                  type="button"
                  title={ORIGIN_LABELS[idx]}
                  onClick={() => handleSelectAnchor(idx)}
                  className={`w-full h-full rounded-none transition cursor-pointer ${
                    activeAnchor === idx ? 'bg-[#00aeef] border border-[#0072bc]' : 'bg-[#e5e7eb] hover:bg-[#9ca3af]'
                  }`}
                />
              ))}
            </div>

            {/* 2. X and Y Position Inputs (Stacked) */}
            <div className="flex flex-col gap-0.5">
              <div className="flex items-center">
                <span className="w-3.5 text-zinc-500 font-mono text-[11px]">X:</span>
                <input
                  type="text"
                  value={numDraft?.field === 'x' ? numDraft.value : `${toDisplay(properties.x)}${unitSuffix}`}
                  onFocus={(e) => {
                    setNumDraft({ field: 'x', value: String(toDisplay(properties.x)) });
                    setTimeout(() => e.target.select(), 0);
                  }}
                  onChange={(e) => setNumDraft({ field: 'x', value: e.target.value })}
                  onBlur={(e) => {
                    if (skipNextBlurCommitRef.current) {
                      skipNextBlurCommitRef.current = false;
                    } else {
                      const px = parseMeasurementToPx(e.currentTarget.value, pageConfig.units);
                      if (px !== null) onUpdateProperties({ x: px });
                    }
                    setNumDraft(null);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') (e.currentTarget as HTMLInputElement).blur();
                    else if (e.key === 'Escape') {
                      skipNextBlurCommitRef.current = true;
                      (e.currentTarget as HTMLInputElement).blur();
                    }
                  }}
                  title="Object Origin X (supports e.g. 1&quot;, 25.4mm, 2.54cm)"
                  className="w-18 h-4 bg-white border border-[#abadb3] px-1 text-right text-[11px] font-mono text-zinc-900 outline-none focus:border-[#0078d7]"
                />
              </div>
              <div className="flex items-center">
                <span className="w-3.5 text-zinc-500 font-mono text-[11px]">Y:</span>
                <input
                  type="text"
                  value={numDraft?.field === 'y' ? numDraft.value : `${toDisplay(properties.y)}${unitSuffix}`}
                  onFocus={(e) => {
                    setNumDraft({ field: 'y', value: String(toDisplay(properties.y)) });
                    setTimeout(() => e.target.select(), 0);
                  }}
                  onChange={(e) => setNumDraft({ field: 'y', value: e.target.value })}
                  onBlur={(e) => {
                    if (skipNextBlurCommitRef.current) {
                      skipNextBlurCommitRef.current = false;
                    } else {
                      const px = parseMeasurementToPx(e.currentTarget.value, pageConfig.units);
                      if (px !== null) onUpdateProperties({ y: px });
                    }
                    setNumDraft(null);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') (e.currentTarget as HTMLInputElement).blur();
                    else if (e.key === 'Escape') {
                      skipNextBlurCommitRef.current = true;
                      (e.currentTarget as HTMLInputElement).blur();
                    }
                  }}
                  title="Object Origin Y (supports e.g. 1&quot;, 25.4mm, 2.54cm)"
                  className="w-18 h-4 bg-white border border-[#abadb3] px-1 text-right text-[11px] font-mono text-zinc-900 outline-none focus:border-[#0078d7]"
                />
              </div>
            </div>

            {/* Divider */}
            <div className="h-6 w-px bg-[#c2c5cb]" />

            {/* 3. Width & Height Inputs (with |↔| and |↕| arrows) */}
            <div className="flex flex-col gap-0.5">
              <div className="flex items-center">
                <span className="w-4 text-zinc-600 font-bold text-[10px]" title="Object Width">|↔|</span>
                <input
                  type="text"
                  value={numDraft?.field === 'width' ? numDraft.value : `${toDisplay(properties.width)}${unitSuffix}`}
                  onFocus={(e) => {
                    setNumDraft({ field: 'width', value: String(toDisplay(properties.width)) });
                    setTimeout(() => e.target.select(), 0);
                  }}
                  onChange={(e) => setNumDraft({ field: 'width', value: e.target.value })}
                  onBlur={(e) => {
                    if (skipNextBlurCommitRef.current) {
                      skipNextBlurCommitRef.current = false;
                    } else {
                      const newW = parseMeasurementToPx(e.currentTarget.value, pageConfig.units);
                      if (newW !== null && newW > 0) {
                        if (lockRatio && properties.width > 0) {
                          const ratio = newW / properties.width;
                          onUpdateProperties({ width: newW, height: properties.height * ratio });
                        } else {
                          onUpdateProperties({ width: newW });
                        }
                      }
                    }
                    setNumDraft(null);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') (e.currentTarget as HTMLInputElement).blur();
                    else if (e.key === 'Escape') {
                      skipNextBlurCommitRef.current = true;
                      (e.currentTarget as HTMLInputElement).blur();
                    }
                  }}
                  title="Object Width (supports e.g. 1&quot;, 25.4mm, 2.54cm)"
                  className="w-18 h-4 bg-white border border-[#abadb3] px-1 text-right text-[11px] font-mono text-zinc-900 outline-none focus:border-[#0078d7]"
                />
              </div>
              <div className="flex items-center">
                <span className="w-4 text-zinc-600 font-bold text-[10px]" title="Object Height">|↕|</span>
                <input
                  type="text"
                  value={numDraft?.field === 'height' ? numDraft.value : `${toDisplay(properties.height)}${unitSuffix}`}
                  onFocus={(e) => {
                    setNumDraft({ field: 'height', value: String(toDisplay(properties.height)) });
                    setTimeout(() => e.target.select(), 0);
                  }}
                  onChange={(e) => setNumDraft({ field: 'height', value: e.target.value })}
                  onBlur={(e) => {
                    if (skipNextBlurCommitRef.current) {
                      skipNextBlurCommitRef.current = false;
                    } else {
                      const newH = parseMeasurementToPx(e.currentTarget.value, pageConfig.units);
                      if (newH !== null && newH > 0) {
                        if (lockRatio && properties.height > 0) {
                          const ratio = newH / properties.height;
                          onUpdateProperties({ height: newH, width: properties.width * ratio });
                        } else {
                          onUpdateProperties({ height: newH });
                        }
                      }
                    }
                    setNumDraft(null);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') (e.currentTarget as HTMLInputElement).blur();
                    else if (e.key === 'Escape') {
                      skipNextBlurCommitRef.current = true;
                      (e.currentTarget as HTMLInputElement).blur();
                    }
                  }}
                  title="Object Height (supports e.g. 1&quot;, 25.4mm, 2.54cm)"
                  className="w-18 h-4 bg-white border border-[#abadb3] px-1 text-right text-[11px] font-mono text-zinc-900 outline-none focus:border-[#0078d7]"
                />
              </div>
            </div>

            {/* 4. Scale Factor Percentage Inputs */}
            <div className="flex flex-col gap-0.5">
              <div className="flex items-center">
                <input
                  type="text"
                  value={
                    numDraft?.field === 'scaleX'
                      ? numDraft.value
                      : ((selectedObject?.scaleX ?? 1) * 100).toFixed(1)
                  }
                  onFocus={() =>
                    setNumDraft({
                      field: 'scaleX',
                      value: ((selectedObject?.scaleX ?? 1) * 100).toFixed(1),
                    })
                  }
                  onChange={(e) => setNumDraft({ field: 'scaleX', value: e.target.value })}
                  onBlur={() => {
                    if (numDraft?.field === 'scaleX') {
                      const pct = parseFloat(numDraft.value);
                      const baseW = Number(selectedObject?.width || 0);
                      const curScaleX = Number(selectedObject?.scaleX || 1);
                      if (!isNaN(pct) && pct > 0 && baseW > 0) {
                        const nextW = baseW * (pct / 100);
                        if (lockRatio && curScaleX > 0 && properties.height > 0) {
                          const factor = (pct / 100) / curScaleX;
                          onUpdateProperties({ width: nextW, height: properties.height * factor });
                        } else {
                          onUpdateProperties({ width: nextW });
                        }
                      }
                    }
                    setNumDraft(null);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') (e.currentTarget as HTMLInputElement).blur();
                  }}
                  title="Horizontal Scale Factor (%)"
                  className="w-12 h-4 bg-white border border-[#abadb3] px-1 text-right text-[11px] font-mono text-zinc-700 outline-none focus:border-[#0078d7]"
                />
                <span className="text-zinc-500 text-[10px] ml-0.5">%</span>
              </div>
              <div className="flex items-center">
                <input
                  type="text"
                  value={
                    numDraft?.field === 'scaleY'
                      ? numDraft.value
                      : ((selectedObject?.scaleY ?? 1) * 100).toFixed(1)
                  }
                  onFocus={() =>
                    setNumDraft({
                      field: 'scaleY',
                      value: ((selectedObject?.scaleY ?? 1) * 100).toFixed(1),
                    })
                  }
                  onChange={(e) => setNumDraft({ field: 'scaleY', value: e.target.value })}
                  onBlur={() => {
                    if (numDraft?.field === 'scaleY') {
                      const pct = parseFloat(numDraft.value);
                      const baseH = Number(selectedObject?.height || 0);
                      const curScaleY = Number(selectedObject?.scaleY || 1);
                      if (!isNaN(pct) && pct > 0 && baseH > 0) {
                        const nextH = baseH * (pct / 100);
                        if (lockRatio && curScaleY > 0 && properties.width > 0) {
                          const factor = (pct / 100) / curScaleY;
                          onUpdateProperties({ height: nextH, width: properties.width * factor });
                        } else {
                          onUpdateProperties({ height: nextH });
                        }
                      }
                    }
                    setNumDraft(null);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') (e.currentTarget as HTMLInputElement).blur();
                  }}
                  title="Vertical Scale Factor (%)"
                  className="w-12 h-4 bg-white border border-[#abadb3] px-1 text-right text-[11px] font-mono text-zinc-700 outline-none focus:border-[#0078d7]"
                />
                <span className="text-zinc-500 text-[10px] ml-0.5">%</span>
              </div>
            </div>

            {/* 5. Lock Ratio Padlock */}
            <button
              onClick={() => setLockRatio(!lockRatio)}
              title={lockRatio ? 'Unlock Ratio' : 'Lock Ratio'}
              className="p-1 hover:bg-[#dbe0e6] rounded-xs text-zinc-700"
            >
              {lockRatio ? <Lock className="w-3.5 h-3.5 text-zinc-900" /> : <Unlock className="w-3.5 h-3.5 text-zinc-500" />}
            </button>

            {/* Divider */}
            <div className="h-6 w-px bg-[#c2c5cb]" />

            {/* 6. Angle of Rotation */}
            <div className="flex items-center">
              <RotateCcw className="w-3.5 h-3.5 text-zinc-600 mr-1" />
              <input
                type="number"
                value={Math.round(properties.angle % 360)}
                onChange={(e) => onUpdateProperties({ angle: Number(e.target.value) })}
                className="w-12 h-5 bg-white border border-[#abadb3] px-1 text-right text-xs font-mono outline-none focus:border-[#0078d7]"
              />
              <span className="text-zinc-600 text-xs ml-0.5">°</span>
            </div>

            {/* 7. Mirror Horizontally and Vertically */}
            <div className="flex items-center bg-[#f0f1f3] border border-[#abadb3] rounded-xs p-0.5">
              <button onClick={onFlipH} title="Mirror Horizontally" className="p-0.5 hover:bg-[#dbe0e6] rounded-xs">
                <IconMirrorHorizontal className="w-4 h-4" />
              </button>
              <button onClick={onFlipV} title="Mirror Vertically" className="p-0.5 hover:bg-[#dbe0e6] rounded-xs">
                <IconMirrorVertical className="w-4 h-4" />
              </button>
            </div>

            {/* Divider */}
            <div className="h-6 w-px bg-[#c2c5cb] shrink-0" />

            {/* Multi-Selection Shaping & Combine Toolbar (Matches reference Property Bar) */}
            {canShape ? (
              <div className="flex items-center gap-0.5 shrink-0">
                <button
                  onClick={() => onShapeOperation?.('combine')}
                  title="Combine (Ctrl+L) — Merges curves into one object or punches holes/cutouts"
                  className="w-6 h-6 flex items-center justify-center rounded-xs border border-transparent hover:bg-[#e5f1fb] hover:border-[#0078d7] text-zinc-800 transition cursor-pointer"
                >
                  <IconShapeCombine className="w-4 h-4" />
                </button>
                <div className="h-5 w-px bg-[#c2c5cb] mx-1 shrink-0" />
                <button
                  onClick={() => onShapeOperation?.('weld')}
                  title="Weld"
                  className="w-6 h-6 flex items-center justify-center rounded-xs border border-transparent hover:bg-[#e5f1fb] hover:border-[#0078d7] text-zinc-800 transition cursor-pointer"
                >
                  <IconShapeWeld className="w-4 h-4" />
                </button>
                <button
                  onClick={() => onShapeOperation?.('trim')}
                  title="Trim"
                  className="w-6 h-6 flex items-center justify-center rounded-xs border border-transparent hover:bg-[#e5f1fb] hover:border-[#0078d7] text-zinc-800 transition cursor-pointer"
                >
                  <IconShapeTrim className="w-4 h-4" />
                </button>
                <button
                  onClick={() => onShapeOperation?.('intersect')}
                  title="Intersect"
                  className="w-6 h-6 flex items-center justify-center rounded-xs border border-transparent hover:bg-[#e5f1fb] hover:border-[#0078d7] text-zinc-800 transition cursor-pointer"
                >
                  <IconShapeIntersect className="w-4 h-4" />
                </button>
                <button
                  onClick={() => onShapeOperation?.('simplify')}
                  title="Simplify"
                  className="w-6 h-6 flex items-center justify-center rounded-xs border border-transparent hover:bg-[#e5f1fb] hover:border-[#0078d7] text-zinc-800 transition cursor-pointer"
                >
                  <IconShapeSimplify className="w-4 h-4" />
                </button>
                <button
                  onClick={() => onShapeOperation?.('front_minus_back')}
                  title="Front Minus Back"
                  className="w-6 h-6 flex items-center justify-center rounded-xs border border-transparent hover:bg-[#e5f1fb] hover:border-[#0078d7] text-zinc-800 transition cursor-pointer"
                >
                  <IconShapeFrontMinusBack className="w-4 h-4" />
                </button>
                <button
                  onClick={() => onShapeOperation?.('back_minus_front')}
                  title="Back Minus Front"
                  className="w-6 h-6 flex items-center justify-center rounded-xs border border-transparent hover:bg-[#e5f1fb] hover:border-[#0078d7] text-zinc-800 transition cursor-pointer"
                >
                  <IconShapeBackMinusFront className="w-4 h-4" />
                </button>
                <button
                  onClick={() => onShapeOperation?.('create_boundary')}
                  title="Create Boundary"
                  className="w-6 h-6 flex items-center justify-center rounded-xs border border-transparent hover:bg-[#e5f1fb] hover:border-[#0078d7] text-zinc-800 transition cursor-pointer"
                >
                  <IconShapeBoundary className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <>
                {/* 8. Corner Styles: Round, Scallop, Chamfer (NuraDraw signature rect controls) */}
                <div className="flex items-center bg-[#f0f1f3] border border-[#abadb3] rounded-xs p-0.5">
                  <button
                    onClick={() => setCornerStyle('round')}
                    title="Round Corner"
                    className={`p-0.5 rounded-xs ${cornerStyle === 'round' ? 'bg-[#cce8ff] border border-[#99d1ff]' : 'hover:bg-[#dbe0e6]'}`}
                  >
                    <IconCornerRound className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => setCornerStyle('scallop')}
                    title="Scalloped Corner"
                    className={`p-0.5 rounded-xs ${cornerStyle === 'scallop' ? 'bg-[#cce8ff] border border-[#99d1ff]' : 'hover:bg-[#dbe0e6]'}`}
                  >
                    <IconCornerScallop className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => setCornerStyle('chamfer')}
                    title="Chamfered Corner"
                    className={`p-0.5 rounded-xs ${cornerStyle === 'chamfer' ? 'bg-[#cce8ff] border border-[#99d1ff]' : 'hover:bg-[#dbe0e6]'}`}
                  >
                    <IconCornerChamfer className="w-4 h-4" />
                  </button>
                </div>

                {/* 9. Corner Radii Inputs with center padlock */}
                <div className="flex items-center gap-1">
                  {/* Left corners (Top-Left & Bottom-Left) */}
                  <div className="flex flex-col gap-0.5">
                    <input
                      type="text"
                      value={numDraft?.field === 'rx' ? numDraft.value : `${toDisplay(properties.rx)}${unitSuffix}`}
                      onFocus={(e) => {
                        setNumDraft({ field: 'rx', value: String(toDisplay(properties.rx)) });
                        setTimeout(() => e.target.select(), 0);
                      }}
                      onChange={(e) => setNumDraft({ field: 'rx', value: e.target.value })}
                      onBlur={(e) => {
                        if (skipNextBlurCommitRef.current) {
                          skipNextBlurCommitRef.current = false;
                        } else {
                          const val = parseMeasurementToPx(e.currentTarget.value, pageConfig.units);
                          if (val !== null && val >= 0) {
                            onUpdateProperties(lockCorners ? { rx: val, ry: val } : { rx: val });
                          }
                        }
                        setNumDraft(null);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') (e.currentTarget as HTMLInputElement).blur();
                        else if (e.key === 'Escape') {
                          skipNextBlurCommitRef.current = true;
                          (e.currentTarget as HTMLInputElement).blur();
                        }
                      }}
                      className="w-14 h-4 bg-white border border-[#abadb3] px-1 text-right text-[11px] font-mono outline-none focus:border-[#0078d7]"
                      title="Top-Left Corner Radius (supports multi-unit input)"
                    />
                    <input
                      type="text"
                      value={numDraft?.field === 'ry' ? numDraft.value : `${toDisplay(properties.ry)}${unitSuffix}`}
                      onFocus={(e) => {
                        setNumDraft({ field: 'ry', value: String(toDisplay(properties.ry)) });
                        setTimeout(() => e.target.select(), 0);
                      }}
                      onChange={(e) => setNumDraft({ field: 'ry', value: e.target.value })}
                      onBlur={(e) => {
                        if (skipNextBlurCommitRef.current) {
                          skipNextBlurCommitRef.current = false;
                        } else {
                          const val = parseMeasurementToPx(e.currentTarget.value, pageConfig.units);
                          if (val !== null && val >= 0) {
                            onUpdateProperties(lockCorners ? { rx: val, ry: val } : { ry: val });
                          }
                        }
                        setNumDraft(null);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') (e.currentTarget as HTMLInputElement).blur();
                        else if (e.key === 'Escape') {
                          skipNextBlurCommitRef.current = true;
                          (e.currentTarget as HTMLInputElement).blur();
                        }
                      }}
                      className="w-14 h-4 bg-white border border-[#abadb3] px-1 text-right text-[11px] font-mono outline-none focus:border-[#0078d7]"
                      title="Bottom-Left Corner Radius (supports multi-unit input)"
                    />
                  </div>

                  {/* Center Lock Corners Padlock */}
                  <button
                    onClick={() => setLockCorners(!lockCorners)}
                    title={lockCorners ? 'All Corners Linked' : 'Independent Corners'}
                    className="p-1 hover:bg-[#dbe0e6] rounded-xs text-zinc-700"
                  >
                    {lockCorners ? <Lock className="w-3.5 h-3.5 text-zinc-900" /> : <Unlock className="w-3.5 h-3.5 text-zinc-500" />}
                  </button>

                  {/* Right corners (Top-Right & Bottom-Right) */}
                  <div className="flex flex-col gap-0.5">
                    <input
                      type="text"
                      value={`${toDisplay(properties.rx)}${unitSuffix}`}
                      readOnly
                      className="w-14 h-4 bg-white border border-[#abadb3] px-1 text-right text-[11px] font-mono"
                      title="Top-Right Corner Radius"
                    />
                    <input
                      type="text"
                      value={`${toDisplay(properties.ry)}${unitSuffix}`}
                      readOnly
                      className="w-14 h-4 bg-white border border-[#abadb3] px-1 text-right text-[11px] font-mono"
                      title="Bottom-Right Corner Radius"
                    />
                  </div>
                </div>
              </>
            )}

            {/* Divider */}
            <div className="h-6 w-px bg-[#c2c5cb] shrink-0" />

            {/* 10. Pen Nib + Outline Width */}
            <div className="flex items-center gap-1">
              <IconPenNib className="w-4 h-4 text-zinc-700" />
              <select
                value={properties.strokeWidth}
                onChange={(e) => onUpdateProperties({ strokeWidth: Number(e.target.value) })}
                className="bg-white border border-[#abadb3] px-1.5 py-0.5 h-6 text-xs text-zinc-900 outline-none cursor-pointer"
              >
                {STROKE_WIDTHS.map((sw) => (
                  <option key={sw.value} value={sw.value}>
                    {sw.label}
                  </option>
                ))}
                {!STROKE_WIDTHS.some((sw) => sw.value === properties.strokeWidth) && (
                  <option value={properties.strokeWidth}>{properties.strokeWidth} pt</option>
                )}
              </select>
            </div>

            {/* 11. Outline Dash Style Dropdown */}
            <select
              value={
                properties.strokeDashArray?.length === 0
                  ? 'solid'
                  : properties.strokeDashArray?.[0] === 5
                  ? 'dashed'
                  : 'dotted'
              }
              onChange={(e) => {
                const val = e.target.value;
                if (val === 'solid') onUpdateProperties({ strokeDashArray: [] });
                else if (val === 'dashed') onUpdateProperties({ strokeDashArray: [6, 4] });
                else if (val === 'dotted') onUpdateProperties({ strokeDashArray: [2, 2] });
              }}
              className="bg-white border border-[#abadb3] px-2 py-0.5 h-6 text-xs text-zinc-900 outline-none cursor-pointer"
            >
              <option value="solid">━━━━━━ Solid</option>
              <option value="dashed">━ ━ ━ ━ Dashed</option>
              <option value="dotted">•••••••• Dotted</option>
            </select>

            {/* Divider */}
            <div className="h-6 w-px bg-[#c2c5cb] shrink-0" />

            {/* PowerClip & Convert to Curves Actions in Property Bar */}
            <div className="flex items-center gap-1 shrink-0">
              {selectedObject &&
                selectedObject.type !== 'path' &&
                selectedObject.type !== 'activeselection' &&
                onConvertToCurves && (
                  <button
                    onClick={onConvertToCurves}
                    title="Convert to Curves (Ctrl+Q)"
                    className="px-2 py-0.5 rounded-xs border border-[#abadb3] bg-white hover:bg-[#e5f1fb] hover:border-[#0078d7] flex items-center gap-1 text-xs text-zinc-900 font-medium transition cursor-pointer"
                  >
                    <Spline className="w-3.5 h-3.5 text-[#0078d7]" />
                    <span>Convert to Curves</span>
                  </button>
                )}

              <button
                onClick={onPowerClipPlace}
                title="PowerClip: Place Inside Frame..."
                className="px-2 py-0.5 rounded-xs border border-[#abadb3] bg-white hover:bg-[#e5f1fb] hover:border-[#0078d7] flex items-center gap-1 text-xs text-zinc-900 font-medium transition"
              >
                <IconPowerClip className="w-3.5 h-3.5 text-[#0078d7]" />
                <span>PowerClip</span>
              </button>

              {(selectedObject as any)?.customType === 'qrcode' && onOpenQrCode && (
                <button
                  onClick={onOpenQrCode}
                  title="Edit QR Code Data & Style"
                  className="px-2 py-0.5 rounded-xs border border-[#0078d7] bg-[#e5f1fb] hover:bg-[#cce8ff] flex items-center gap-1 text-xs text-zinc-900 font-semibold transition cursor-pointer"
                >
                  <QrCode className="w-3.5 h-3.5 text-[#0078d7]" />
                  <span>Edit QR Code...</span>
                </button>
              )}

              {((selectedObject as any)?.isPowerClip || (selectedObject as any)?.customType === 'powerclip') && (
                <>
                  <button
                    onClick={onPowerClipExtract}
                    title="Extract PowerClip Contents"
                    className="px-2 py-0.5 rounded-xs border border-[#abadb3] bg-white hover:bg-[#e5f1fb] hover:border-[#0078d7] flex items-center gap-1 text-xs text-zinc-900 font-medium transition"
                  >
                    <span>📤 Extract</span>
                  </button>

                  {!isPowerClipEditing ? (
                    <button
                      onClick={onPowerClipEdit}
                      title="Edit PowerClip Contents"
                      className="px-2 py-0.5 rounded-xs border border-[#abadb3] bg-white hover:bg-[#e5f1fb] hover:border-[#0078d7] flex items-center gap-1 text-xs text-zinc-900 font-medium transition"
                    >
                      <span>✏️ Edit</span>
                    </button>
                  ) : (
                    <button
                      onClick={onPowerClipFinish}
                      title="Finish Editing PowerClip"
                      className="px-2 py-0.5 rounded-xs border border-emerald-500 bg-emerald-50 text-emerald-800 hover:bg-emerald-100 flex items-center gap-1 text-xs font-semibold transition"
                    >
                      <span>✔️ Finish</span>
                    </button>
                  )}
                </>
              )}

              {/* Group / Ungroup / Group Editing Buttons */}
              {selectedObject?.type === 'activeselection' && (
                <button
                  onClick={onGroup}
                  title="Group Selected Objects (Ctrl+G)"
                  className="px-2 py-0.5 rounded-xs border border-[#0078d7] bg-[#e5f1fb] hover:bg-[#cce8ff] flex items-center gap-1 text-xs text-zinc-900 font-semibold transition cursor-pointer"
                >
                  <Layers className="w-3.5 h-3.5 text-[#0078d7]" />
                  <span>Group</span>
                </button>
              )}

              {selectedObject?.type === 'group' && (
                <>
                  {!(selectedObject as any)?.isPowerClip &&
                    (selectedObject as any)?.customType !== 'powerclip' &&
                    !(selectedObject as any)?.isSymmetryGroup &&
                    !(selectedObject as any)?.isTextOnPath &&
                    (selectedObject as any)?.customType !== 'qrcode' &&
                    onEnterGroupEdit && (
                      <button
                        onClick={onEnterGroupEdit}
                        title="Edit Group Contents (Double-click Group)"
                        className="px-2 py-0.5 rounded-xs border border-[#0078d7] bg-[#e5f1fb] hover:bg-[#cce8ff] flex items-center gap-1 text-xs text-zinc-900 font-semibold transition cursor-pointer"
                      >
                        <span>✎ Edit Group</span>
                      </button>
                    )}
                  {!(selectedObject as any)?.isSymmetryGroup && (
                    <button
                      onClick={onUngroup}
                      title="Ungroup Objects (Ctrl+U)"
                      className="px-2 py-0.5 rounded-xs border border-[#abadb3] bg-white hover:bg-[#e5f1fb] hover:border-[#0078d7] flex items-center gap-1 text-xs text-zinc-900 font-medium transition cursor-pointer"
                    >
                      <span>Ungroup</span>
                    </button>
                  )}
                  {!(selectedObject as any)?.isSymmetryGroup && onUngroupAll && (
                    <button
                      onClick={onUngroupAll}
                      title="Ungroup All Nested Groups"
                      className="px-2 py-0.5 rounded-xs border border-[#abadb3] bg-white hover:bg-[#e5f1fb] hover:border-[#0078d7] flex items-center gap-1 text-xs text-zinc-900 font-medium transition cursor-pointer"
                    >
                      <span>Ungroup All</span>
                    </button>
                  )}
                </>
              )}

              {/* Selected Symmetry Group Quick Actions */}
              {selectedObject && (selectedObject as any)?.isSymmetryGroup && !symmetryEditingConfig && (
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    onClick={onEditSymmetry}
                    title="Edit Symmetry (Double-click)"
                    className="px-2 py-0.5 rounded-xs border border-[#0078d7] bg-[#e5f1fb] hover:bg-[#cce8ff] flex items-center gap-1 text-xs text-zinc-900 font-semibold transition cursor-pointer"
                  >
                    <IconSymmetryEdit className="w-3.5 h-3.5" />
                    <span>Edit Symmetry</span>
                  </button>
                  <button
                    onClick={onBreakSymmetryLink}
                    title="Break Symmetry Link into independent objects"
                    className="px-2 py-0.5 rounded-xs border border-[#abadb3] bg-white hover:bg-[#e5f1fb] hover:border-[#0078d7] flex items-center gap-1 text-xs text-zinc-900 font-medium transition cursor-pointer"
                  >
                    <IconSymmetryBreak className="w-3.5 h-3.5" />
                    <span>Break Link</span>
                  </button>
                  <button
                    onClick={onRemoveSymmetry}
                    title="Remove Symmetry copies"
                    className="px-2 py-0.5 rounded-xs border border-[#abadb3] bg-white hover:bg-red-50 hover:border-red-400 flex items-center gap-1 text-xs text-zinc-900 font-medium transition cursor-pointer"
                  >
                    <IconSymmetryRemove className="w-3.5 h-3.5" />
                    <span>Remove Symmetry</span>
                  </button>
                </div>
              )}

              {/* Create New Symmetry Quick Button for Selected Object(s) */}
              {selectedObject && !(selectedObject as any)?.isSymmetryGroup && !symmetryEditingConfig && onCreateSymmetry && (
                <button
                  onClick={onCreateSymmetry}
                  title="Create New Symmetry (Alt+S)"
                  className="px-2 py-0.5 rounded-xs border border-[#abadb3] bg-white hover:bg-[#e5f1fb] hover:border-[#0078d7] flex items-center gap-1 text-xs text-zinc-900 font-medium transition cursor-pointer shrink-0"
                >
                  <IconSymmetryCreate className="w-3.5 h-3.5 shrink-0" />
                  <span>Symmetry</span>
                </button>
              )}

              {selectedObject?.type === 'image' && onBitmapCmykSeparation && (
                <button
                  onClick={onBitmapCmykSeparation}
                  title="CMYK Separation: Split Cyan, Magenta, Yellow & Black plates onto a New Page"
                  className="px-2 py-0.5 rounded-xs border border-[#0078d7] bg-[#e5f1fb] hover:bg-[#cce8ff] flex items-center gap-1.5 text-xs text-zinc-900 font-semibold transition cursor-pointer shrink-0"
                >
                  <IconCmykSeparation className="w-3.5 h-3.5 shrink-0" />
                  <span>CMYK Separation</span>
                </button>
              )}

              {symmetryEditingConfig && (
                <div className="flex items-center gap-1.5 shrink-0 pl-1 border-l border-[#c2c5cb]">
                  <span className="text-[11px] font-medium text-zinc-600">Mirrors:</span>
                  <div className="flex items-center border border-[#abadb3] bg-white rounded-xs overflow-hidden">
                    <button
                      onClick={() =>
                        onUpdateSymmetryConfig?.({
                          mirrorLines: Math.max(1, (symmetryEditingConfig.mirrorLines || 1) - 1),
                        })
                      }
                      className="px-1.5 py-0.5 text-xs hover:bg-[#e5f1fb] border-r border-[#d0d3d8] cursor-pointer"
                      title="Decrease Mirror Lines"
                    >
                      −
                    </button>
                    <span className="px-2 text-xs font-mono font-semibold text-zinc-900">
                      {symmetryEditingConfig.mirrorLines || 1}
                    </span>
                    <button
                      onClick={() =>
                        onUpdateSymmetryConfig?.({
                          mirrorLines: Math.min(12, (symmetryEditingConfig.mirrorLines || 1) + 1),
                        })
                      }
                      className="px-1.5 py-0.5 text-xs hover:bg-[#e5f1fb] border-l border-[#d0d3d8] cursor-pointer"
                      title="Increase Mirror Lines"
                    >
                      +
                    </button>
                  </div>
                  <button
                    onClick={() =>
                      onUpdateSymmetryConfig?.({
                        angleDeg: Math.abs((symmetryEditingConfig.angleDeg || 0) % 180) < 45 ? 90 : 0,
                      })
                    }
                    title="Switch Vertical / Horizontal Mirror Axis"
                    className="px-1.5 py-0.5 rounded-xs border border-[#abadb3] bg-white hover:bg-[#e5f1fb] text-[11px] text-zinc-800 cursor-pointer"
                  >
                    {Math.round(symmetryEditingConfig.angleDeg || 0)}°
                  </button>
                  <button
                    onClick={onFinishSymmetry}
                    title="Finish Editing Symmetry"
                    className="px-2 py-0.5 rounded-xs border border-sky-600 bg-[#0078d7] text-white hover:bg-[#0063b1] flex items-center gap-1 text-xs font-semibold transition cursor-pointer"
                  >
                    <span>✓ Finish Symmetry</span>
                  </button>
                  <button
                    onClick={onBreakSymmetryLink}
                    title="Break Symmetry Link"
                    className="px-2 py-0.5 rounded-xs border border-[#abadb3] bg-white hover:bg-[#e5f1fb] text-xs text-zinc-900 cursor-pointer"
                  >
                    Break Link
                  </button>
                  <button
                    onClick={onRemoveSymmetry}
                    title="Remove Symmetry"
                    className="px-2 py-0.5 rounded-xs border border-[#abadb3] bg-white hover:bg-red-50 hover:border-red-400 text-xs text-zinc-900 cursor-pointer"
                  >
                    Remove
                  </button>
                </div>
              )}

              {groupEditDepth > 0 && onExitGroupEdit && (
                <button
                  onClick={onExitGroupEdit}
                  title="Finish Editing Group (Esc)"
                  className="px-2 py-0.5 rounded-xs border border-sky-500 bg-sky-100 text-sky-900 hover:bg-sky-200 flex items-center gap-1 text-xs font-semibold transition cursor-pointer"
                >
                  <span>✓ Finish Group</span>
                </button>
              )}
            </div>
          </div>
        ) : (
          /* When NO Object is Selected: NuraDraw Contextual Page Setup Bar (or Symmetry Editing Bar) */
          <div className="flex items-center gap-2.5 w-full overflow-x-auto py-0.5">
            {symmetryEditingConfig && (
              <>
                <div className="flex items-center gap-1.5 shrink-0">
                  <IconSymmetryEdit className="w-4 h-4 shrink-0" />
                  <span className="text-xs font-bold text-[#0078d7]">Symmetry Editing:</span>
                  <span className="text-xs text-zinc-600">Mirror lines:</span>
                  <div className="flex items-center border border-[#abadb3] bg-white rounded-xs overflow-hidden">
                    <button
                      onClick={() =>
                        onUpdateSymmetryConfig?.({
                          mirrorLines: Math.max(1, (symmetryEditingConfig.mirrorLines || 1) - 1),
                        })
                      }
                      className="px-1.5 py-0.5 text-xs hover:bg-[#e5f1fb] border-r border-[#d0d3d8] cursor-pointer"
                    >
                      −
                    </button>
                    <span className="px-2 text-xs font-mono font-semibold text-zinc-900">
                      {symmetryEditingConfig.mirrorLines || 1}
                    </span>
                    <button
                      onClick={() =>
                        onUpdateSymmetryConfig?.({
                          mirrorLines: Math.min(12, (symmetryEditingConfig.mirrorLines || 1) + 1),
                        })
                      }
                      className="px-1.5 py-0.5 text-xs hover:bg-[#e5f1fb] border-l border-[#d0d3d8] cursor-pointer"
                    >
                      +
                    </button>
                  </div>
                  <button
                    onClick={() =>
                      onUpdateSymmetryConfig?.({
                        angleDeg: Math.abs((symmetryEditingConfig.angleDeg || 0) % 180) < 45 ? 90 : 0,
                      })
                    }
                    className="px-2 py-0.5 rounded-xs border border-[#abadb3] bg-white hover:bg-[#e5f1fb] text-xs text-zinc-800 cursor-pointer"
                    title="Toggle Vertical (0°) / Horizontal (90°) Mirror Axis"
                  >
                    Axis: {Math.round(symmetryEditingConfig.angleDeg || 0)}°
                  </button>
                  <button
                    onClick={onFinishSymmetry}
                    className="px-2.5 py-0.5 rounded-xs border border-sky-600 bg-[#0078d7] text-white hover:bg-[#0063b1] flex items-center gap-1 text-xs font-semibold cursor-pointer"
                  >
                    <span>✓ Finish Editing Symmetry</span>
                  </button>
                  <button
                    onClick={onBreakSymmetryLink}
                    className="px-2 py-0.5 rounded-xs border border-[#abadb3] bg-white hover:bg-[#e5f1fb] text-xs text-zinc-900 cursor-pointer"
                  >
                    Break Symmetry Link
                  </button>
                  <button
                    onClick={onRemoveSymmetry}
                    className="px-2 py-0.5 rounded-xs border border-[#abadb3] bg-white hover:bg-red-50 hover:border-red-400 text-xs text-zinc-900 cursor-pointer"
                  >
                    Remove Symmetry
                  </button>
                </div>
                <div className="h-5 w-px bg-[#c2c5cb] shrink-0" />
              </>
            )}
            {groupEditDepth > 0 && onExitGroupEdit && (
              <>
                <button
                  onClick={onExitGroupEdit}
                  title="Finish Editing Group (Esc)"
                  className="px-2.5 py-0.5 rounded-xs border border-sky-500 bg-sky-100 text-sky-900 hover:bg-sky-200 flex items-center gap-1 text-xs font-semibold shrink-0 transition cursor-pointer"
                >
                  <span>✓ Finish Editing Group (Esc)</span>
                </button>
                <div className="h-5 w-px bg-[#c2c5cb] shrink-0" />
              </>
            )}
            {/* Page Setup Launcher Dialog Button */}
            <button
              onClick={onOpenPageSetup}
              title="Open Page Setup Dialog (Ctrl+Shift+P)"
              className="px-2 py-0.5 rounded-xs border border-[#abadb3] bg-white hover:bg-[#e5f1fb] hover:border-[#0078d7] flex items-center gap-1.5 text-xs text-zinc-900 shadow-2xs font-medium shrink-0 transition"
            >
              <FileText className="w-3.5 h-3.5 text-[#0078d7]" />
              <span>Page Setup...</span>
            </button>

            <div className="h-5 w-px bg-[#c2c5cb] shrink-0" />

            {/* Page Preset Dropdown */}
            <div className="flex items-center gap-1.5 shrink-0">
              <span className="text-zinc-600 font-medium text-xs">Paper:</span>
              <select
                value={pageConfig.preset}
                onChange={(e) => {
                  const presetId = e.target.value;
                  const found = PAGE_PRESETS.find((p) => p.id === presetId);
                  if (found) {
                    let w = found.widthPx;
                    let h = found.heightPx;
                    if (pageConfig.orientation === 'landscape') {
                      const max = Math.max(w, h);
                      const min = Math.min(w, h);
                      w = max;
                      h = min;
                    } else {
                      const max = Math.max(w, h);
                      const min = Math.min(w, h);
                      w = min;
                      h = max;
                    }
                    onUpdatePageConfig({ preset: presetId, width: w, height: h });
                  } else {
                    onUpdatePageConfig({ preset: presetId });
                  }
                }}
                className="bg-white border border-[#abadb3] px-1.5 py-0.5 text-xs text-zinc-900 outline-none focus:border-[#0078d7] cursor-pointer max-w-[170px]"
              >
                <optgroup label="Standard Print">
                  {PAGE_PRESETS.filter((p) => p.category === 'Print').map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.description.split(' (')[0]})
                    </option>
                  ))}
                </optgroup>
                <optgroup label="Commercial / Stationery">
                  {PAGE_PRESETS.filter((p) => p.category === 'Stationery').map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </optgroup>
                <optgroup label="Digital / Web">
                  {PAGE_PRESETS.filter((p) => p.category === 'Digital / Web').map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </optgroup>
                <optgroup label="Social Media">
                  {PAGE_PRESETS.filter((p) => p.category === 'Social Media').map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </optgroup>
                <option value="Custom">Custom Dimensions</option>
              </select>
            </div>

            <div className="h-5 w-px bg-[#c2c5cb] shrink-0" />

            {/* Page Width & Height */}
            <div className="flex items-center gap-1 shrink-0">
              <span className="text-zinc-600 font-bold text-[10px]" title="Page Width">|↔|</span>
              <input
                type="text"
                value={numDraft?.field === 'page_w' ? numDraft.value : `${toDisplay(pageConfig.width)}${unitSuffix}`}
                onFocus={(e) => {
                  setNumDraft({ field: 'page_w', value: String(toDisplay(pageConfig.width)) });
                  setTimeout(() => e.target.select(), 0);
                }}
                onChange={(e) => setNumDraft({ field: 'page_w', value: e.target.value })}
                onBlur={(e) => {
                  if (skipNextBlurCommitRef.current) {
                    skipNextBlurCommitRef.current = false;
                  } else {
                    const px = parseMeasurementToPx(e.currentTarget.value, pageConfig.units);
                    if (px !== null && px >= 10) {
                      onUpdatePageConfig({ width: px, preset: 'Custom' });
                    }
                  }
                  setNumDraft(null);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') (e.currentTarget as HTMLInputElement).blur();
                  else if (e.key === 'Escape') {
                    skipNextBlurCommitRef.current = true;
                    (e.currentTarget as HTMLInputElement).blur();
                  }
                }}
                title="Page Width (supports e.g. 8.5&quot;, 210mm, 21cm)"
                className="w-20 h-5 bg-white border border-[#abadb3] px-1.5 text-right text-xs font-mono text-zinc-900 outline-none focus:border-[#0078d7]"
              />
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <span className="text-zinc-600 font-bold text-[10px]" title="Page Height">|↕|</span>
              <input
                type="text"
                value={numDraft?.field === 'page_h' ? numDraft.value : `${toDisplay(pageConfig.height)}${unitSuffix}`}
                onFocus={(e) => {
                  setNumDraft({ field: 'page_h', value: String(toDisplay(pageConfig.height)) });
                  setTimeout(() => e.target.select(), 0);
                }}
                onChange={(e) => setNumDraft({ field: 'page_h', value: e.target.value })}
                onBlur={(e) => {
                  if (skipNextBlurCommitRef.current) {
                    skipNextBlurCommitRef.current = false;
                  } else {
                    const px = parseMeasurementToPx(e.currentTarget.value, pageConfig.units);
                    if (px !== null && px >= 10) {
                      onUpdatePageConfig({ height: px, preset: 'Custom' });
                    }
                  }
                  setNumDraft(null);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') (e.currentTarget as HTMLInputElement).blur();
                  else if (e.key === 'Escape') {
                    skipNextBlurCommitRef.current = true;
                    (e.currentTarget as HTMLInputElement).blur();
                  }
                }}
                title="Page Height (supports e.g. 11&quot;, 297mm, 29.7cm)"
                className="w-20 h-5 bg-white border border-[#abadb3] px-1.5 text-right text-xs font-mono text-zinc-900 outline-none focus:border-[#0078d7]"
              />
            </div>

            {/* Orientation buttons */}
            <div className="flex items-center bg-[#f0f1f3] border border-[#abadb3] rounded-xs p-0.5 shrink-0">
              <button
                onClick={() => {
                  if (pageConfig.orientation !== 'portrait') {
                    onUpdatePageConfig({
                      orientation: 'portrait',
                      width: Math.min(pageConfig.width, pageConfig.height),
                      height: Math.max(pageConfig.width, pageConfig.height),
                    });
                  }
                }}
                title="Portrait Orientation"
                className={`px-2 py-0.5 rounded-xs text-xs flex items-center gap-1 transition ${
                  pageConfig.orientation === 'portrait'
                    ? 'bg-[#cce8ff] border border-[#99d1ff] font-semibold text-zinc-900 shadow-2xs'
                    : 'text-zinc-600 hover:text-black'
                }`}
              >
                <div className="w-2.5 h-3.5 border border-current rounded-2xs" />
                <span>Portrait</span>
              </button>
              <button
                onClick={() => {
                  if (pageConfig.orientation !== 'landscape') {
                    onUpdatePageConfig({
                      orientation: 'landscape',
                      width: Math.max(pageConfig.width, pageConfig.height),
                      height: Math.min(pageConfig.width, pageConfig.height),
                    });
                  }
                }}
                title="Landscape Orientation"
                className={`px-2 py-0.5 rounded-xs text-xs flex items-center gap-1 transition ${
                  pageConfig.orientation === 'landscape'
                    ? 'bg-[#cce8ff] border border-[#99d1ff] font-semibold text-zinc-900 shadow-2xs'
                    : 'text-zinc-600 hover:text-black'
                }`}
              >
                <div className="w-3.5 h-2.5 border border-current rounded-2xs" />
                <span>Landscape</span>
              </button>
            </div>

            <div className="h-5 w-px bg-[#c2c5cb] shrink-0" />

            {/* Autofit Page Margin Flyout Button (Exact from image_387e6bbe.png) */}
            <div className="relative shrink-0">
              <button
                ref={autofitButtonRef}
                onClick={() => {
                  if (!autofitDropdownOpen && autofitButtonRef.current) {
                    const rect = autofitButtonRef.current.getBoundingClientRect();
                    setAutofitMenuPos({
                      top: rect.bottom + 2,
                      left: Math.max(8, Math.min(rect.left, window.innerWidth - 210)),
                    });
                  }
                  setAutofitDropdownOpen((prev) => !prev);
                }}
                title="Autofit Page Margin"
                className={`relative w-7 h-6 flex items-center justify-center rounded-xs border transition ${
                  autofitDropdownOpen
                    ? 'bg-[#cce8ff] border-[#0078d7] shadow-2xs'
                    : 'border-transparent hover:bg-[#e5f1fb] hover:border-[#99d1ff]'
                }`}
              >
                <IconAutofitPage className="w-4 h-4" />
                <span
                  className="absolute bottom-0.5 right-0.5 w-0 h-0 border-l-[4px] border-l-transparent border-b-[4px] border-b-zinc-700"
                  aria-hidden="true"
                />
              </button>

              {autofitDropdownOpen && (
                <ViewportDropdown
                  ref={autofitDropdownRef}
                  style={{ top: autofitMenuPos.top, left: autofitMenuPos.left }}
                  className="fixed z-[999] w-[196px] bg-[#f0f0f0] border border-[#9a9ea4] shadow-lg p-2.5 select-none text-zinc-900"
                >
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <span className="text-xs text-zinc-900">Margin:</span>
                    <div className="flex items-stretch h-6 bg-white border border-[#abadb3] focus-within:border-[#0078d7]">
                      <input
                        type="text"
                        value={autofitMarginDraft !== null ? autofitMarginDraft : formatFineUnit(currentAutofitMarginPx, pageConfig.units, 1)}
                        onFocus={(e) => {
                          setAutofitMarginDraft(formatFineUnit(currentAutofitMarginPx, pageConfig.units, 1));
                          setTimeout(() => e.target.select(), 0);
                        }}
                        onChange={(e) => setAutofitMarginDraft(e.target.value)}
                        onBlur={(e) => commitAutofitMarginValue(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            commitAutofitMarginValue((e.target as HTMLInputElement).value);
                            (e.target as HTMLInputElement).blur();
                          } else if (e.key === 'ArrowUp') {
                            e.preventDefault();
                            stepAutofitMargin(1);
                          } else if (e.key === 'ArrowDown') {
                            e.preventDefault();
                            stepAutofitMargin(-1);
                          } else if (e.key === 'Escape') {
                            setAutofitMarginDraft(null);
                            setAutofitDropdownOpen(false);
                          }
                        }}
                        className="w-20 px-1.5 text-left text-xs font-sans text-zinc-900 outline-none bg-transparent"
                      />
                      <div className="flex flex-col w-4 border-l border-[#c2c5cb] bg-[#ececef]">
                        <button
                          type="button"
                          onMouseDown={(e) => e.preventDefault()}
                          onClick={() => stepAutofitMargin(1)}
                          className="flex-1 flex items-center justify-center hover:bg-[#cce8ff] active:bg-[#99d1ff] border-b border-[#d0d3d8]"
                          title="Increase Margin"
                        >
                          <svg viewBox="0 0 8 5" className="w-2 h-1.5" fill="#444"><path d="M4 0.5 L7.5 4.5 L0.5 4.5 Z" /></svg>
                        </button>
                        <button
                          type="button"
                          onMouseDown={(e) => e.preventDefault()}
                          onClick={() => stepAutofitMargin(-1)}
                          className="flex-1 flex items-center justify-center hover:bg-[#cce8ff] active:bg-[#99d1ff]"
                          title="Decrease Margin"
                        >
                          <svg viewBox="0 0 8 5" className="w-2 h-1.5" fill="#444"><path d="M4 4.5 L7.5 0.5 L0.5 0.5 Z" /></svg>
                        </button>
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const parsedDraft = autofitMarginDraft !== null ? parseMeasurementToPx(autofitMarginDraft, pageConfig.units) : null;
                      const activeMargin = parsedDraft !== null && parsedDraft >= 0 ? parsedDraft : currentAutofitMarginPx;
                      if (autofitMarginDraft !== null) {
                        commitAutofitMarginValue(autofitMarginDraft);
                      }
                      onAutofitPage?.(activeMargin);
                      setAutofitDropdownOpen(false);
                    }}
                    className="w-full h-6 bg-[#e1e1e1] hover:bg-[#e5f1fb] active:bg-[#cce8ff] border border-[#adadad] hover:border-[#0078d7] text-xs text-zinc-900 flex items-center justify-center transition cursor-pointer"
                  >
                    Autofit Page
                  </button>
                </ViewportDropdown>
              )}
            </div>

            <div className="h-5 w-px bg-[#c2c5cb] shrink-0" />

            {/* All 9 Measurement Units dropdown */}
            <div className="flex items-center gap-1 text-zinc-600 shrink-0">
              <span className="font-medium text-xs">Units:</span>
              <select
                value={pageConfig.units}
                onChange={(e) => onUpdatePageConfig({ units: e.target.value as any })}
                className="bg-white border border-[#abadb3] px-1.5 py-0.5 text-xs text-zinc-900 outline-none focus:border-[#0078d7] cursor-pointer"
              >
                {ALL_UNITS.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.label} ({u.symbol})
                  </option>
                ))}
              </select>
            </div>

            <div className="h-5 w-px bg-[#c2c5cb] shrink-0" />

            {/* Nudge Distance (Exact from image_205e352e.png: Icon + Input + Spinners + Tooltip) */}
            <div
              ref={nudgeControlRef}
              onMouseEnter={() => {
                if (nudgeControlRef.current) {
                  const rect = nudgeControlRef.current.getBoundingClientRect();
                  setNudgeTooltipPos({
                    top: rect.bottom + 4,
                    left: Math.max(8, Math.min(rect.left + 18, window.innerWidth - 230)),
                  });
                }
                setNudgeTooltipOpen(true);
              }}
              onMouseLeave={() => setNudgeTooltipOpen(false)}
              className="relative flex items-center gap-1 text-zinc-700 shrink-0"
            >
              <IconNudgeDistance className="w-4 h-4 shrink-0" />
              <div className="flex items-stretch h-6 bg-white border border-[#abadb3] focus-within:border-[#0078d7]">
                <input
                  type="text"
                  aria-label="Nudge distance"
                  value={nudgeDraft !== null ? nudgeDraft : formatFineUnit(currentNudgePx, pageConfig.units, 1)}
                  onFocus={(e) => {
                    setNudgeTooltipOpen(false);
                    setNudgeDraft(formatFineUnit(currentNudgePx, pageConfig.units, 1));
                    setTimeout(() => e.target.select(), 0);
                  }}
                  onChange={(e) => setNudgeDraft(e.target.value)}
                  onBlur={(e) => commitNudgeValue(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      commitNudgeValue((e.target as HTMLInputElement).value);
                      (e.target as HTMLInputElement).blur();
                    } else if (e.key === 'ArrowUp') {
                      e.preventDefault();
                      stepNudgeDistance(1);
                    } else if (e.key === 'ArrowDown') {
                      e.preventDefault();
                      stepNudgeDistance(-1);
                    } else if (e.key === 'Escape') {
                      setNudgeDraft(null);
                      (e.target as HTMLInputElement).blur();
                    }
                  }}
                  className="w-16 px-1.5 text-left text-xs font-sans text-zinc-900 outline-none bg-transparent"
                />
                <div className="flex flex-col w-4 border-l border-[#c2c5cb] bg-[#ececef]">
                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => stepNudgeDistance(1)}
                    className="flex-1 flex items-center justify-center hover:bg-[#cce8ff] active:bg-[#99d1ff] border-b border-[#d0d3d8]"
                    title="Increase Nudge Distance"
                  >
                    <svg viewBox="0 0 8 5" className="w-2 h-1.5" fill="#444"><path d="M4 0.5 L7.5 4.5 L0.5 4.5 Z" /></svg>
                  </button>
                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => stepNudgeDistance(-1)}
                    className="flex-1 flex items-center justify-center hover:bg-[#cce8ff] active:bg-[#99d1ff]"
                    title="Decrease Nudge Distance"
                  >
                    <svg viewBox="0 0 8 5" className="w-2 h-1.5" fill="#444"><path d="M4 4.5 L7.5 0.5 L0.5 0.5 Z" /></svg>
                  </button>
                </div>
              </div>

              {nudgeTooltipOpen && (
                <div
                  style={{ top: nudgeTooltipPos.top, left: nudgeTooltipPos.left }}
                  className="fixed z-[998] bg-white border border-zinc-500 shadow-md px-2.5 py-1.5 pointer-events-none text-left"
                >
                  <div className="text-[11px] font-bold text-zinc-900 leading-tight">Nudge distance</div>
                  <div className="text-[11px] text-zinc-700 leading-tight mt-0.5">Set the distance for nudging objects.</div>
                </div>
              )}
            </div>

            <div className="h-5 w-px bg-[#c2c5cb] shrink-0" />

            {/* Duplicate Distance X & Y (Multi-unit aware, synced to PageConfig) */}
            <div className="flex flex-col gap-0.5 shrink-0" title="Duplicate Distance Offset (supports e.g. 1&quot;, 25.4mm)">
              <div className="flex items-center">
                <span className="text-[9px] font-mono text-zinc-500 mr-1">X:</span>
                <input
                  type="text"
                  value={
                    numDraft?.field === 'dup_x'
                      ? numDraft.value
                      : formatFineUnit(pageConfig.duplicateDistanceX ?? 0, pageConfig.units, 1)
                  }
                  onFocus={(e) => {
                    setNumDraft({
                      field: 'dup_x',
                      value: formatFineUnit(pageConfig.duplicateDistanceX ?? 0, pageConfig.units, 1),
                    });
                    setTimeout(() => e.target.select(), 0);
                  }}
                  onChange={(e) => setNumDraft({ field: 'dup_x', value: e.target.value })}
                  onBlur={(e) => {
                    if (skipNextBlurCommitRef.current) {
                      skipNextBlurCommitRef.current = false;
                    } else {
                      const px = parseMeasurementToPx(e.currentTarget.value, pageConfig.units);
                      if (px !== null) onUpdatePageConfig({ duplicateDistanceX: px });
                    }
                    setNumDraft(null);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') (e.currentTarget as HTMLInputElement).blur();
                    else if (e.key === 'Escape') {
                      skipNextBlurCommitRef.current = true;
                      (e.currentTarget as HTMLInputElement).blur();
                    }
                  }}
                  className="w-16 h-3.5 bg-white border border-[#abadb3] px-1 text-right text-[10px] font-mono text-zinc-900 outline-none focus:border-[#0078d7]"
                />
              </div>
              <div className="flex items-center">
                <span className="text-[9px] font-mono text-zinc-500 mr-1">Y:</span>
                <input
                  type="text"
                  value={
                    numDraft?.field === 'dup_y'
                      ? numDraft.value
                      : formatFineUnit(pageConfig.duplicateDistanceY ?? 0, pageConfig.units, 1)
                  }
                  onFocus={(e) => {
                    setNumDraft({
                      field: 'dup_y',
                      value: formatFineUnit(pageConfig.duplicateDistanceY ?? 0, pageConfig.units, 1),
                    });
                    setTimeout(() => e.target.select(), 0);
                  }}
                  onChange={(e) => setNumDraft({ field: 'dup_y', value: e.target.value })}
                  onBlur={(e) => {
                    if (skipNextBlurCommitRef.current) {
                      skipNextBlurCommitRef.current = false;
                    } else {
                      const px = parseMeasurementToPx(e.currentTarget.value, pageConfig.units);
                      if (px !== null) onUpdatePageConfig({ duplicateDistanceY: px });
                    }
                    setNumDraft(null);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') (e.currentTarget as HTMLInputElement).blur();
                    else if (e.key === 'Escape') {
                      skipNextBlurCommitRef.current = true;
                      (e.currentTarget as HTMLInputElement).blur();
                    }
                  }}
                  className="w-16 h-3.5 bg-white border border-[#abadb3] px-1 text-right text-[10px] font-mono text-zinc-900 outline-none focus:border-[#0078d7]"
                />
              </div>
            </div>

            <div className="h-5 w-px bg-[#c2c5cb] shrink-0" />

            {/* Selection Mode / Treat as Filled icon */}
            <button
              title="Treat As Filled (Select by clicking inside unfilled objects)"
              className="p-1 hover:bg-[#dbe0e6] rounded-xs border border-zinc-400 bg-white"
            >
              <div className="w-3.5 h-3.5 border border-dashed border-zinc-800" />
            </button>
          </div>
        )}
      </div>
        </>
      )}

      {/* =========================================================================
          ROW 4: Document Tab Bar (Exact match with image_2b0a935b.png)
          ========================================================================= */}
      <div className={`h-6 px-1 flex items-center border-t text-xs select-none ${
        isDark ? 'bg-[#484b51] border-[#646870]' : 'bg-[#e1e3e7] border-[#cbced4]'
      }`}>
        {/* Home Page Tab */}
        <button
          onClick={onOpenWelcome}
          title="Home Page"
          className={`flex items-center gap-1.5 px-2.5 py-1 text-xs border-r transition cursor-pointer ${
            isDark ? 'border-[#646870]' : 'border-[#cbced4]'
          } ${
            showWelcomeScreen
              ? isDark
                ? 'bg-[#5c6068] font-semibold text-sky-300'
                : 'bg-white font-semibold text-sky-600'
              : isDark
              ? 'text-zinc-200 hover:bg-[#575b63]'
              : 'text-zinc-700 hover:bg-zinc-200'
          }`}
        >
          <Home className="w-3.5 h-3.5 shrink-0" />
          <span className="text-[11px] font-medium">Home</span>
        </button>

        {/* Closeable 3D Modeling Tab */}
        {is3DTabOpen && (
          <div
            onClick={onOpen3DModeling}
            title="3D Modeling Studio (Modeling, Modifiers & Materials)"
            className={`flex items-center gap-1.5 px-2.5 py-1 text-xs border-r transition cursor-pointer ${
              isDark ? 'border-[#646870]' : 'border-[#cbced4]'
            } ${
              show3DModelingTab && !showWelcomeScreen
                ? isDark
                  ? 'bg-[#5c6068] font-semibold text-sky-300 border-t-2 border-t-sky-400'
                  : 'bg-[#cfe4fc] font-semibold text-zinc-950 border-t-2 border-t-sky-600'
                : isDark
                ? 'text-zinc-200 hover:bg-[#575b63]'
                : 'text-zinc-700 hover:bg-zinc-200'
            }`}
          >
            <Box className="w-3.5 h-3.5 shrink-0 text-sky-500" />
            <span className="text-[11px] font-medium whitespace-nowrap">3D Modeling</span>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onClose3DModeling?.();
              }}
              className={`ml-0.5 rounded p-0.5 transition cursor-pointer ${
                isDark
                  ? 'text-zinc-300 hover:text-red-400 hover:bg-red-500/20'
                  : 'text-zinc-500 hover:text-red-600 hover:bg-red-500/15'
              }`}
              title="Close 3D Modeling Tab"
            >
              <X className="w-3 h-3" />
            </button>
          </div>
        )}

        {/* Document Tabs */}
        {docTabs.map((tab) => {
          const isActive = tab === activeDocTab && !showWelcomeScreen && !show3DModelingTab;
          return (
            <div
              key={tab}
              onClick={() => onSelectDocTab?.(tab)}
              className={`flex items-center gap-2 px-3 py-1 text-xs border-r cursor-pointer transition ${
                isDark ? 'border-[#646870]' : 'border-[#cbced4]'
              } ${
                isActive
                  ? isDark
                    ? 'bg-[#5c6068] text-white font-semibold border-t-2 border-t-sky-400'
                    : 'bg-[#cfe4fc] text-zinc-950 font-semibold border-t-2 border-t-sky-600'
                  : isDark
                  ? 'text-zinc-300 hover:bg-[#575b63]'
                  : 'text-zinc-700 hover:bg-zinc-200'
              }`}
            >
              <img
                src="/assets/aistudio/file_icon_4603f4b9.png"
                alt=""
                className="w-3.5 h-3.5 object-contain shrink-0"
                draggable={false}
              />
              <span className="text-[11px]">{tab}</span>
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  onCloseDocTab?.(tab);
                }}
                className={`ml-0.5 rounded p-0.5 transition cursor-pointer ${
                  isDark
                    ? 'text-zinc-300 hover:text-red-400 hover:bg-red-500/20'
                    : 'text-zinc-500 hover:text-red-600 hover:bg-red-500/15'
                }`}
                title={`Close ${tab}`}
              >
                <X className="w-3 h-3" />
              </button>
            </div>
          );
        })}

        {/* New Document Tab (+) */}
        <button
          onClick={onNewDocTab}
          title="New Document Tab"
          className={`w-6 h-6 flex items-center justify-center rounded-xs transition ml-1 ${
            isDark
              ? 'text-zinc-300 hover:text-white hover:bg-[#575b63]'
              : 'text-zinc-600 hover:text-black hover:bg-zinc-200'
          }`}
        >
          <Plus className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Collaboration Dialog */}
      {showCollabModal && (
        <div className="fixed inset-0 bg-black/25 flex items-center justify-center z-50">
          <div className="bg-[#f5f5f7] border border-zinc-400 rounded-sm p-4 w-96 shadow-2xl text-zinc-800">
            <div className="flex items-center justify-between pb-2 border-b border-zinc-300">
              <div className="flex items-center space-x-2">
                <Users className="w-4 h-4 text-[#0078d7]" />
                <h3 className="font-semibold text-sm">Multi-User Collaboration</h3>
              </div>
              <button onClick={() => setShowCollabModal(false)} className="text-zinc-500 hover:text-black font-bold">
                &times;
              </button>
            </div>
            <div className="mt-3 space-y-3 text-xs">
              <div>
                <label className="block text-zinc-600 mb-1 font-medium">Your Name</label>
                <input
                  type="text"
                  defaultValue={currentUser.name}
                  onBlur={(e) => onUpdateUserName(e.target.value)}
                  className="w-full bg-white border border-zinc-400 rounded px-2 py-1 text-xs"
                />
              </div>
              <div>
                <label className="block text-zinc-600 mb-1 font-medium">Room ID</label>
                <input
                  type="text"
                  defaultValue={roomId}
                  onBlur={(e) => onSwitchRoom(e.target.value)}
                  className="w-full bg-white border border-zinc-400 rounded px-2 py-1 text-xs font-mono"
                />
              </div>
              <div className="pt-2 border-t border-zinc-300">
                <div className="font-medium text-zinc-600 mb-1">Active Collaborators ({collaborators.length})</div>
                <div className="space-y-1 max-h-32 overflow-y-auto">
                  {collaborators.map((user) => (
                    <div key={user.id} className="flex items-center justify-between bg-white px-2 py-1 rounded border border-zinc-200">
                      <div className="flex items-center gap-1.5">
                        <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: user.color }} />
                        <span>{user.name} {user.id === currentUser.id && '(You)'}</span>
                      </div>
                      <span className="text-[10px] text-emerald-600 font-medium">online</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
