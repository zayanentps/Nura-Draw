import React, { useState, useEffect, useRef } from 'react';
import {
  ChevronsRight,
  X,
  Plus,
  Check,
  RotateCcw,
  Move,
  AlignHorizontalJustifyStart,
  FileText,
  MessageSquare,
  Database,
  Layers,
  Shapes,
  Compass,
  Spline,
  Pentagon,
  CornerUpRight,
  GitMerge,
  Type,
  FileType,
  Sparkles,
  Palette,
  SwatchBook,
  Droplets,
  Wand2,
  FolderOpen,
  Inbox,
  Link2,
  Box,
  Search,
} from 'lucide-react';
import * as fabric from 'fabric';
import { PageConfig, PropertyState, ThemeMode } from '../../types';
import { Custom3DTrayItem } from '../../types/three3d';
import { TransformDocker } from './TransformDocker';
import { PropertiesDocker } from './PropertiesDocker';
import { ObjectsDocker } from './ObjectsDocker';
import { AlignDocker } from './AlignDocker';
import { HintsDocker } from './HintsDocker';
import { AiGenerateDocker } from './AiGenerateDocker';
import { Tray3DDocker } from './Tray3DDocker';
import { FindReplaceDocker } from './FindReplaceDocker';
import { ExtendedWindowDockers, ExtendedDockerId } from './ExtendedWindowDockers';
import type { ShapeOperation } from '../../utils/shapingEngine';
import type { EffectDialogState } from '../EffectToolsModal';
import type { AdjustEffectId } from '../../utils/adjustEngine';
import type { UnitType } from '../../utils/units';

export type DockerId =
  | 'properties'
  | 'transform'
  | 'objects'
  | 'align'
  | 'hints'
  | 'ai_generate'
  | 'three_d_tray'
  | 'find_replace'
  | ExtendedDockerId;

export const DEFAULT_OPEN_DOCKERS: DockerId[] = ['hints', 'properties', 'objects', 'ai_generate'];

export const DOCKER_LABELS: Record<DockerId, string> = {
  properties: 'Properties',
  transform: 'Transform',
  objects: 'Objects',
  align: 'Align and Distribute',
  hints: 'Hints',
  ai_generate: 'AI Generate',
  pages: 'Pages',
  comments: 'Comments',
  object_data: 'Object Data',
  object_styles: 'Object Styles',
  symbols: 'Symbols',
  coordinates: 'Coordinates',
  fit_to_path: 'Fit Objects to Path',
  shape: 'Shape',
  corners: 'Corners',
  join_curves: 'Join Curves',
  text: 'Text',
  font_sampler: 'Font Sampler',
  glyphs: 'Glyphs',
  effects: 'Effects',
  color: 'Color',
  palettes: 'Palettes',
  color_styles: 'Color Styles',
  assets: 'Assets',
  tray: 'Tray',
  three_d_tray: '3D Tray',
  find_replace: 'Find and Replace',
  links: 'Links and Rollovers',
};

export const ALL_DOCKER_IDS = Object.keys(DOCKER_LABELS) as DockerId[];

export function isValidDockerId(id: string): id is DockerId {
  return Object.prototype.hasOwnProperty.call(DOCKER_LABELS, id);
}

interface DockerCatalogGroup {
  group: string;
  items: { id: DockerId; shortcut?: string }[];
}

const DOCKER_CATALOG_GROUPS: DockerCatalogGroup[] = [
  {
    group: 'Essentials',
    items: [
      { id: 'hints', shortcut: 'F1' },
      { id: 'properties', shortcut: 'Alt+Enter' },
      { id: 'objects' },
      { id: 'ai_generate' },
      { id: 'pages' },
      { id: 'find_replace', shortcut: 'Ctrl+F' },
      { id: 'comments' },
    ],
  },
  {
    group: 'Object & Transform',
    items: [
      { id: 'transform', shortcut: 'Alt+F7' },
      { id: 'align', shortcut: 'Ctrl+Shift+A' },
      { id: 'coordinates' },
      { id: 'fit_to_path' },
      { id: 'object_data' },
      { id: 'object_styles', shortcut: 'Ctrl+F5' },
      { id: 'symbols', shortcut: 'Ctrl+F3' },
    ],
  },
  {
    group: 'Shape & Curves',
    items: [
      { id: 'shape' },
      { id: 'corners' },
      { id: 'join_curves' },
    ],
  },
  {
    group: 'Text & Typography',
    items: [
      { id: 'text', shortcut: 'Ctrl+T' },
      { id: 'font_sampler' },
      { id: 'glyphs', shortcut: 'Ctrl+F11' },
    ],
  },
  {
    group: 'Color & Effects',
    items: [
      { id: 'color' },
      { id: 'palettes' },
      { id: 'color_styles', shortcut: 'Ctrl+F6' },
      { id: 'effects' },
    ],
  },
  {
    group: 'Content & Links',
    items: [
      { id: 'assets' },
      { id: 'tray' },
      { id: 'three_d_tray' },
      { id: 'links' },
    ],
  },
];

interface DockersSidebarProps {
  canvas: fabric.Canvas | null;
  selectedObject: fabric.FabricObject | null;
  properties: PropertyState;
  onUpdateProperties: (props: Partial<PropertyState>) => void;
  pageConfig: PageConfig;
  pages?: PageConfig[];
  activePageIndex?: number;
  onSelectPage?: (idx: number) => void;
  onAddPage?: () => void;
  multipageView?: boolean;
  onToggleMultipageView?: () => void;
  onOpenInsertPageModal?: () => void;
  onOpenDuplicatePageModal?: () => void;
  onOpenRenamePageModal?: () => void;
  onOpenDeletePageModal?: () => void;
  onRenamePageDirect?: (idx: number, newName: string) => void;
  onOpenPageSetup?: () => void;
  pageThumbnails?: Record<number, string>;
  onSelectTool?: (tool: any) => void;
  onConvertToCurves?: () => void;
  onTextAction?: (action: string, payload?: any) => void;
  onShapeOperation?: (op: ShapeOperation) => void;
  onGroup?: () => void;
  onUngroup?: () => void;
  onEnterGroupEdit?: (target?: fabric.FabricObject) => void;
  onExitGroupEdit?: () => void;
  isGroupEditing?: boolean;
  theme?: ThemeMode;
  openDockers: DockerId[];
  activeDockerId: DockerId | null;
  onSelectDocker: (id: DockerId | null) => void;
  onAddDocker: (id: DockerId) => void;
  onCloseDocker: (id: DockerId) => void;
  onResetDockers?: () => void;
  onRefresh?: () => void;
  onOpenAiSettings?: () => void;
  onOpenUserGuide?: () => void;
  activeTool?: any;
  activeEffectDialog?: EffectDialogState;
  onCloseEffectDialog?: () => void;
  activeAdjustEffect?: AdjustEffectId | null;
  onCloseAdjustEffect?: () => void;
  documentUnit?: UnitType;
  onFlattenToRaster?: () => void;
  onEffectUpdated?: (label: string, replacement?: fabric.FabricObject) => void;
  onToast?: (msg: string) => void;
  tray3DItems?: Custom3DTrayItem[];
  onAddSelectedTo3DTray?: () => void;
  onAddImageFileTo3DTray?: (file: File) => void;
  onApply3DTrayItem?: (item: Custom3DTrayItem) => void;
  onRename3DTrayItem?: (id: string, name: string) => void;
  onDelete3DTrayItem?: (id: string) => void;
  onClear3DTray?: () => void;
  onOpen3DModeling?: () => void;
  findReplaceState?: {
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
  };
}

function renderDockerIcon(id: DockerId): React.ReactNode {
  switch (id) {
    case 'hints':
      return (
        <svg className="w-3.5 h-3.5" viewBox="0 0 16 16" fill="none">
          <path
            d="M8 1.8A4 4 0 0 0 4 5.8C4 7.3 4.8 8.3 5.5 9.2C5.8 9.6 6 10 6 10.6H10C10 10 10.2 9.6 10.5 9.2C11.2 8.3 12 7.3 12 5.8A4 4 0 0 0 8 1.8Z"
            fill="#FFC83D"
            stroke="#9C6500"
            strokeWidth="1.05"
          />
          <rect x="6" y="10.8" width="4" height="2" fill="#D2D0CE" stroke="currentColor" strokeWidth="0.9" />
          <line x1="6.8" y1="14.2" x2="9.2" y2="14.2" stroke="currentColor" strokeWidth="1.2" strokeLinecap="square" />
        </svg>
      );
    case 'properties':
      return (
        <svg className="w-3.5 h-3.5" viewBox="0 0 16 16" fill="none">
          <line x1="2" y1="4.8" x2="14" y2="4.8" stroke="currentColor" strokeWidth="1.25" />
          <rect x="4.5" y="3.2" width="3.2" height="3.2" fill="#0078D4" stroke="#FFFFFF" strokeWidth="0.6" />
          <line x1="2" y1="11.2" x2="14" y2="11.2" stroke="currentColor" strokeWidth="1.25" />
          <rect x="8.5" y="9.6" width="3.2" height="3.2" fill="#0078D4" stroke="#FFFFFF" strokeWidth="0.6" />
        </svg>
      );
    case 'objects':
      return (
        <svg className="w-3.5 h-3.5" viewBox="0 0 16 16" fill="none">
          <polygon points="8,1.8 14,5 8,8.2 2,5" fill="#50E6FF" stroke="#0078D4" strokeWidth="1.05" strokeLinejoin="miter" />
          <polyline points="2,8.2 8,11.4 14,8.2" stroke="currentColor" strokeWidth="1.2" strokeLinejoin="miter" />
          <polyline points="2,11.2 8,14.4 14,11.2" stroke="currentColor" strokeWidth="1.2" strokeLinejoin="miter" />
        </svg>
      );
    case 'ai_generate':
      return (
        <svg className="w-3.5 h-3.5" viewBox="0 0 16 16" fill="none">
          <path d="M8 1.5L9.5 6L14 7.5L9.5 9L8 13.5L6.5 9L2 7.5L6.5 6L8 1.5Z" fill="#8661C5" stroke="#5C2D91" strokeWidth="1" strokeLinejoin="miter" />
          <rect x="11.8" y="2" width="2" height="2" fill="#50E6FF" />
        </svg>
      );
    case 'transform':
      return <Move className="w-3.5 h-3.5 text-[#0078d7]" />;
    case 'align':
      return <AlignHorizontalJustifyStart className="w-3.5 h-3.5 text-[#0078d7]" />;
    case 'pages':
      return <FileText className="w-3.5 h-3.5" />;
    case 'comments':
      return <MessageSquare className="w-3.5 h-3.5" />;
    case 'object_data':
      return <Database className="w-3.5 h-3.5" />;
    case 'object_styles':
      return <Layers className="w-3.5 h-3.5" />;
    case 'symbols':
      return <Shapes className="w-3.5 h-3.5" />;
    case 'coordinates':
      return <Compass className="w-3.5 h-3.5" />;
    case 'fit_to_path':
      return <Spline className="w-3.5 h-3.5" />;
    case 'shape':
      return <Pentagon className="w-3.5 h-3.5" />;
    case 'corners':
      return <CornerUpRight className="w-3.5 h-3.5" />;
    case 'join_curves':
      return <GitMerge className="w-3.5 h-3.5" />;
    case 'text':
      return <Type className="w-3.5 h-3.5" />;
    case 'font_sampler':
      return <FileType className="w-3.5 h-3.5" />;
    case 'glyphs':
      return <Sparkles className="w-3.5 h-3.5" />;
    case 'effects':
      return <Wand2 className="w-3.5 h-3.5 text-[#0078d7]" />;
    case 'color':
      return <Palette className="w-3.5 h-3.5 text-[#0078d7]" />;
    case 'palettes':
      return <SwatchBook className="w-3.5 h-3.5" />;
    case 'color_styles':
      return <Droplets className="w-3.5 h-3.5" />;
    case 'assets':
      return <FolderOpen className="w-3.5 h-3.5" />;
    case 'tray':
      return <Inbox className="w-3.5 h-3.5" />;
    case 'three_d_tray':
      return <Box className="w-3.5 h-3.5 text-[#0078d7]" />;
    case 'find_replace':
      return <Search className="w-3.5 h-3.5 text-[#0078d7]" />;
    case 'links':
      return <Link2 className="w-3.5 h-3.5" />;
    default:
      return (
        <svg className="w-3.5 h-3.5" viewBox="0 0 16 16" fill="none">
          <rect x="2" y="2" width="12" height="12" fill="#FFFFFF" stroke="currentColor" strokeWidth="1.15" />
          <rect x="2" y="2" width="12" height="2.8" fill="#0078D4" />
          <line x1="4.5" y1="7.5" x2="11.5" y2="7.5" stroke="currentColor" strokeWidth="1.15" />
          <line x1="4.5" y1="10.5" x2="9.5" y2="10.5" stroke="currentColor" strokeWidth="1.15" />
        </svg>
      );
  }
}

export const DockersSidebar: React.FC<DockersSidebarProps> = ({
  canvas,
  selectedObject,
  properties,
  onUpdateProperties,
  pageConfig,
  pages,
  activePageIndex,
  onSelectPage,
  onAddPage,
  multipageView,
  onToggleMultipageView,
  onOpenInsertPageModal,
  onOpenDuplicatePageModal,
  onOpenRenamePageModal,
  onOpenDeletePageModal,
  onRenamePageDirect,
  onOpenPageSetup,
  pageThumbnails,
  onSelectTool,
  onConvertToCurves,
  onTextAction,
  onShapeOperation,
  onGroup,
  onUngroup,
  onEnterGroupEdit,
  onExitGroupEdit,
  isGroupEditing = false,
  theme = 'light',
  openDockers,
  activeDockerId,
  onSelectDocker,
  onAddDocker,
  onCloseDocker,
  onResetDockers,
  onRefresh,
  onOpenAiSettings,
  onOpenUserGuide,
  activeTool = 'pick',
  activeEffectDialog = null,
  onCloseEffectDialog,
  activeAdjustEffect = null,
  onCloseAdjustEffect,
  documentUnit = 'in',
  onFlattenToRaster,
  onEffectUpdated,
  onToast,
  tray3DItems = [],
  onAddSelectedTo3DTray,
  onAddImageFileTo3DTray,
  onApply3DTrayItem,
  onRename3DTrayItem,
  onDelete3DTrayItem,
  onClear3DTray,
  onOpen3DModeling,
  findReplaceState,
}) => {
  const isDark = theme === 'dark';
  const [showAddMenu, setShowAddMenu] = useState(false);
  const addMenuContainerRef = useRef<HTMLDivElement | null>(null);

  // Close the [+] Add Docker popover on outside click or Escape
  useEffect(() => {
    if (!showAddMenu) return;
    const handlePointerDown = (e: MouseEvent) => {
      if (addMenuContainerRef.current && !addMenuContainerRef.current.contains(e.target as Node)) {
        setShowAddMenu(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowAddMenu(false);
    };
    window.addEventListener('mousedown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('mousedown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [showAddMenu]);

  // Ensure all openDockers (and activeDockerId if non-null) are represented in the vertical tab strip
  const visibleTabIds: DockerId[] =
    activeDockerId && !openDockers.includes(activeDockerId)
      ? [...openDockers, activeDockerId]
      : openDockers;

  const tabs = visibleTabIds.map((id) => ({
    id,
    label: DOCKER_LABELS[id] || id,
    icon: renderDockerIcon(id),
  }));

  const handleTabClick = (id: DockerId) => {
    if (activeDockerId === id) {
      // Clicking the active tab collapses the drawer while keeping the tab in the strip
      onSelectDocker(null);
    } else {
      onSelectDocker(id);
    }
  };

  const handleCollapse = () => {
    onSelectDocker(null);
  };

  const handleCloseActive = () => {
    if (activeDockerId) {
      onCloseDocker(activeDockerId);
    }
  };

  const isExpanded = activeDockerId !== null;
  const isCoreDocker =
    activeDockerId === 'transform' ||
    activeDockerId === 'properties' ||
    activeDockerId === 'objects' ||
    activeDockerId === 'align' ||
    activeDockerId === 'hints' ||
    activeDockerId === 'ai_generate' ||
    activeDockerId === 'three_d_tray' ||
    activeDockerId === 'find_replace';

  return (
    <div
      className="flex h-full select-none z-20 shrink-0"
      style={{ fontFamily: 'Segoe UI, Tahoma, sans-serif' }}
    >
      {/* Expanded Docker Panel (Width ~288px when open, 0 when collapsed) */}
      {isExpanded && (
        <aside
          className={`w-72 h-full flex flex-col border-l shadow-md overflow-hidden transition-all duration-150 ${
            isDark ? 'bg-[#4d5056] border-[#646870] text-zinc-100' : 'bg-[#f4f5f7] border-[#c0c2c6] text-zinc-900'
          }`}
        >
          {/* Header for dockers other than Transform (TransformDocker renders its own matching header) */}
          {activeDockerId !== 'transform' && (
            <div
              className={`h-7 px-2.5 flex items-center justify-between border-b shrink-0 ${
                isDark ? 'bg-[#545860] border-[#6a6e77] text-zinc-100' : 'bg-[#e9eaec] border-[#abadb3] text-zinc-800'
              }`}
            >
              <span className="font-semibold text-[12px] tracking-wide">
                {DOCKER_LABELS[activeDockerId!] || activeDockerId}
              </span>
              <div className="flex items-center gap-1">
                <button
                  onClick={handleCollapse}
                  title="Collapse Docker (keep tab)"
                  className={`p-0.5 rounded-xs transition ${
                    isDark ? 'hover:bg-[#62666f] text-zinc-300' : 'hover:bg-[#d8dadf] text-zinc-600'
                  }`}
                >
                  <ChevronsRight className="w-3.5 h-3.5" />
                </button>
                <button
                  onClick={handleCloseActive}
                  title="Close Docker (remove tab)"
                  className={`p-0.5 rounded-xs transition ${
                    isDark ? 'hover:bg-[#62666f] text-zinc-300' : 'hover:bg-[#d8dadf] text-zinc-600'
                  }`}
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}

          {/* Docker Body Content */}
          <div className="flex-1 overflow-y-auto">
            {activeDockerId === 'transform' && (
              <TransformDocker
                canvas={canvas}
                selectedObject={selectedObject}
                pageConfig={pageConfig}
                theme={theme}
                onCollapse={handleCollapse}
                onClose={() => onCloseDocker('transform')}
                onRefresh={onRefresh}
              />
            )}

            {activeDockerId === 'properties' && (
              <PropertiesDocker
                canvas={canvas}
                selectedObject={selectedObject}
                properties={properties}
                onUpdateProperties={onUpdateProperties}
                theme={theme}
                onRefresh={onRefresh}
                activeEffectDialog={activeEffectDialog}
                onCloseEffectDialog={onCloseEffectDialog}
                activeAdjustEffect={activeAdjustEffect}
                onCloseAdjustEffect={onCloseAdjustEffect}
                documentUnit={documentUnit}
                onFlattenToRaster={onFlattenToRaster}
                onEffectUpdated={onEffectUpdated}
                onToast={onToast}
              />
            )}

            {activeDockerId === 'objects' && (
              <ObjectsDocker
                canvas={canvas}
                theme={theme}
                activePageName={
                  pages && activePageIndex !== undefined
                    ? pages[activePageIndex]?.name || `Page ${activePageIndex + 1}`
                    : pageConfig.name || 'Page 1'
                }
                onGroup={onGroup}
                onUngroup={onUngroup}
                onEnterGroupEdit={onEnterGroupEdit}
                onExitGroupEdit={onExitGroupEdit}
                isGroupEditing={isGroupEditing}
                onSelectObject={(obj) => {
                  if (canvas) {
                    canvas.setActiveObject(obj);
                    canvas.renderAll();
                    onRefresh?.();
                  }
                }}
                onRefresh={() => {
                  canvas?.renderAll();
                  onRefresh?.();
                }}
              />
            )}

            {activeDockerId === 'align' && (
              <AlignDocker
                canvas={canvas}
                pageWidth={pageConfig.width}
                pageHeight={pageConfig.height}
                theme={theme}
                onRefresh={onRefresh}
              />
            )}

            {activeDockerId === 'hints' && (
              <HintsDocker
                theme={theme}
                activeTool={activeTool}
                onOpenUserGuide={onOpenUserGuide}
              />
            )}

            {activeDockerId === 'ai_generate' && (
              <AiGenerateDocker
                canvas={canvas}
                theme={theme}
                onRefresh={onRefresh}
                onOpenAiSettings={onOpenAiSettings}
              />
            )}

            {activeDockerId === 'three_d_tray' && (
              <Tray3DDocker
                theme={theme}
                items={tray3DItems}
                hasActive2DObject={Boolean(selectedObject)}
                onAddSelected2D={() => onAddSelectedTo3DTray?.()}
                onAddImageFile={(f) => onAddImageFileTo3DTray?.(f)}
                onApplyTo3D={(item) => onApply3DTrayItem?.(item)}
                onRenameItem={(id, name) => onRename3DTrayItem?.(id, name)}
                onDeleteItem={(id) => onDelete3DTrayItem?.(id)}
                onClearAll={() => onClear3DTray?.()}
                onOpen3DModeling={onOpen3DModeling}
              />
            )}

            {activeDockerId === 'find_replace' && findReplaceState && (
              <FindReplaceDocker
                theme={theme}
                canvas={canvas}
                selectedObject={selectedObject}
                tab={findReplaceState.tab}
                onChangeTab={findReplaceState.onChangeTab}
                findQuery={findReplaceState.findQuery}
                onChangeFindQuery={findReplaceState.onChangeFindQuery}
                replaceQuery={findReplaceState.replaceQuery}
                onChangeReplaceQuery={findReplaceState.onChangeReplaceQuery}
                caseSensitive={findReplaceState.caseSensitive}
                onChangeCaseSensitive={findReplaceState.onChangeCaseSensitive}
                findColorHex={findReplaceState.findColorHex}
                onChangeFindColorHex={findReplaceState.onChangeFindColorHex}
                replaceColorHex={findReplaceState.replaceColorHex}
                onChangeReplaceColorHex={findReplaceState.onChangeReplaceColorHex}
                colorScope={findReplaceState.colorScope}
                onChangeColorScope={findReplaceState.onChangeColorScope}
                onFindNext={findReplaceState.onFindNext}
                onReplaceCurrent={findReplaceState.onReplaceCurrent}
                onReplaceAll={findReplaceState.onReplaceAll}
                onToast={onToast}
              />
            )}

            {activeDockerId && !isCoreDocker && (
              <ExtendedWindowDockers
                dockerId={activeDockerId as ExtendedDockerId}
                canvas={canvas}
                selectedObject={selectedObject}
                properties={properties}
                onUpdateProperties={onUpdateProperties}
                pageConfig={pageConfig}
                pages={pages}
                activePageIndex={activePageIndex}
                onSelectPage={onSelectPage}
                onAddPage={onAddPage}
                multipageView={multipageView}
                onToggleMultipageView={onToggleMultipageView}
                onOpenInsertPageModal={onOpenInsertPageModal}
                onOpenDuplicatePageModal={onOpenDuplicatePageModal}
                onOpenRenamePageModal={onOpenRenamePageModal}
                onOpenDeletePageModal={onOpenDeletePageModal}
                onRenamePageDirect={onRenamePageDirect}
                onOpenPageSetup={onOpenPageSetup}
                pageThumbnails={pageThumbnails}
                onSelectTool={onSelectTool}
                onConvertToCurves={onConvertToCurves}
                onTextAction={onTextAction}
                onShapeOperation={onShapeOperation}
                theme={theme}
                onRefresh={onRefresh}
              />
            )}
          </div>
        </aside>
      )}

      {/* Vertical Docker Tab Strip (Fixed ~28px width on the right edge) */}
      <div
        className={`w-7 h-full flex flex-col items-center pt-1.5 pb-1 border-l border-r shrink-0 z-30 transition-colors relative ${
          isDark
            ? 'bg-[#46494f] border-[#646870] text-zinc-200'
            : 'bg-[#e4e5e8] border-[#c0c2c6] text-zinc-700'
        }`}
      >
        <div className="flex-1 min-h-0 w-full overflow-y-auto overflow-x-hidden flex flex-col items-center gap-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {tabs.map((tab) => {
            const isActive = activeDockerId === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => handleTabClick(tab.id)}
                title={`${tab.label} (Click to ${isActive ? 'collapse' : 'open'})`}
                className={`w-full py-2 shrink-0 flex flex-col items-center justify-start cursor-pointer transition-all relative ${
                  isActive
                    ? isDark
                      ? 'bg-[#4d5056] text-white -ml-[1px] border-y border-[#6a6e77] font-semibold shadow-xs'
                      : 'bg-[#f4f5f7] text-zinc-950 -ml-[1px] border-y border-[#c0c2c6] font-semibold shadow-xs'
                    : isDark
                    ? 'hover:bg-[#575b63] text-zinc-300 hover:text-white border border-transparent'
                    : 'hover:bg-[#d6d8dc] text-zinc-600 hover:text-zinc-900 border border-transparent'
                }`}
              >
                {/* Active Indicator Bar on the edge */}
                {isActive && (
                  <span
                    className={`absolute -left-[1px] top-0 bottom-0 w-[2px] ${
                      isDark ? 'bg-[#4d5056]' : 'bg-[#f4f5f7]'
                    }`}
                  />
                )}

                {/* Tab Icon */}
                <div className="w-4 h-4 flex items-center justify-center shrink-0 mb-1">
                  {tab.icon}
                </div>

                {/* Vertical Label Text (Top-to-Bottom as in NuraDraw) */}
                <span
                  style={{ writingMode: 'vertical-rl' }}
                  className="text-[11px] tracking-wider select-none leading-none py-1.5"
                >
                  {tab.label}
                </span>
              </button>
            );
          })}
        </div>

        {/* Quick Add [+] & Manage Dockers Popover at the bottom of the tab strip */}
        <div
          ref={addMenuContainerRef}
          className={`shrink-0 pt-1.5 mt-1 flex justify-center w-full border-t relative ${
            isDark ? 'border-[#5a5e66]' : 'border-[#c8cacf]'
          }`}
        >
          <button
            type="button"
            title="Add / Manage Dockers"
            onClick={() => setShowAddMenu((prev) => !prev)}
            className={`w-5 h-5 flex items-center justify-center rounded-xs transition cursor-pointer ${
              showAddMenu
                ? 'bg-[#0078d7] text-white'
                : isDark
                ? 'text-zinc-300 hover:text-white hover:bg-[#575b63]'
                : 'text-zinc-700 hover:text-zinc-950 hover:bg-[#d6d8dc]'
            }`}
          >
            <Plus className="w-3.5 h-3.5" />
          </button>

          {showAddMenu && (
            <div
              className={`absolute right-full bottom-0 mr-1.5 w-64 max-h-[min(75vh,calc(100vh-76px))] flex flex-col rounded-sm border shadow-xl z-50 overflow-hidden text-xs ${
                isDark
                  ? 'bg-[#4d5056] border-[#6a6e77] text-zinc-100'
                  : 'bg-[#f4f5f7] border-[#9a9ea4] text-zinc-900'
              }`}
            >
              {/* Popover Header */}
              <div
                className={`h-8 px-2.5 flex items-center justify-between border-b shrink-0 ${
                  isDark ? 'bg-[#44474d] border-[#5f636b]' : 'bg-[#e5e7eb] border-[#c8cacf]'
                }`}
              >
                <span className="font-semibold text-[11.5px]">
                  Dockers ({visibleTabIds.length} open)
                </span>
                <div className="flex items-center gap-1">
                  {onResetDockers && (
                    <button
                      type="button"
                      onClick={() => {
                        onResetDockers();
                        setShowAddMenu(false);
                      }}
                      title="Restore Default Docker Tabs"
                      className={`px-1.5 py-0.5 rounded-xs text-[10px] flex items-center gap-1 cursor-pointer transition ${
                        isDark
                          ? 'hover:bg-[#5a5e67] text-zinc-300'
                          : 'hover:bg-[#d4d7dc] text-zinc-700'
                      }`}
                    >
                      <RotateCcw className="w-2.5 h-2.5" />
                      Reset
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setShowAddMenu(false)}
                    title="Close Menu"
                    className={`p-0.5 rounded-xs cursor-pointer transition ${
                      isDark
                        ? 'hover:bg-[#5a5e67] text-zinc-300'
                        : 'hover:bg-[#d4d7dc] text-zinc-600'
                    }`}
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {/* Grouped Checklist */}
              <div className="flex-1 overflow-y-auto overscroll-contain py-1">
                {DOCKER_CATALOG_GROUPS.map((grp, gIdx) => (
                  <div key={grp.group}>
                    {gIdx > 0 && (
                      <div
                        className={`h-px my-1 mx-2 ${
                          isDark ? 'bg-[#5d616a]' : 'bg-[#d4d7dc]'
                        }`}
                      />
                    )}
                    <div
                      className={`px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider ${
                        isDark ? 'text-zinc-400' : 'text-zinc-500'
                      }`}
                    >
                      {grp.group}
                    </div>
                    {grp.items.map((item) => {
                      const isPinned = visibleTabIds.includes(item.id);
                      const isCurrent = activeDockerId === item.id;
                      return (
                        <div
                          key={item.id}
                          className={`px-2 py-1 flex items-center justify-between gap-1.5 transition ${
                            isCurrent
                              ? isDark
                                ? 'bg-[#0078d7]/30 text-white'
                                : 'bg-[#d8e8f8] text-zinc-950'
                              : isDark
                              ? 'hover:bg-[#5a5e67]'
                              : 'hover:bg-[#e1e4e9]'
                          }`}
                        >
                          {/* Checkbox toggles pinned status without losing other dockers */}
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              if (isPinned) {
                                onCloseDocker(item.id);
                              } else {
                                onAddDocker(item.id);
                              }
                            }}
                            title={isPinned ? 'Remove tab from sidebar' : 'Add tab to sidebar'}
                            className={`w-4 h-4 shrink-0 rounded-xs border flex items-center justify-center cursor-pointer transition ${
                              isPinned
                                ? 'bg-[#0078d7] border-[#0078d7] text-white'
                                : isDark
                                ? 'bg-[#3e4147] border-[#6a6e77] hover:border-zinc-400'
                                : 'bg-white border-[#a8acb3] hover:border-zinc-600'
                            }`}
                          >
                            {isPinned && <Check className="w-3 h-3 stroke-[2.6]" />}
                          </button>

                          {/* Label button adds (if needed) and opens/focuses the docker */}
                          <button
                            type="button"
                            onClick={() => {
                              onAddDocker(item.id);
                              setShowAddMenu(false);
                            }}
                            className="flex-1 min-w-0 flex items-center justify-between gap-2 text-left cursor-pointer"
                          >
                            <span className="flex items-center gap-1.5 min-w-0">
                              <span className="w-3.5 h-3.5 shrink-0 flex items-center justify-center">
                                {renderDockerIcon(item.id)}
                              </span>
                              <span className="truncate text-[11.5px]">
                                {DOCKER_LABELS[item.id]}
                              </span>
                            </span>
                            {item.shortcut && (
                              <span
                                className={`text-[10px] shrink-0 ${
                                  isDark ? 'text-zinc-400' : 'text-zinc-500'
                                }`}
                              >
                                {item.shortcut}
                              </span>
                            )}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

