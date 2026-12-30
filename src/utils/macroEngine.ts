import * as fabric from 'fabric';
import { zipSync, strToU8 } from 'fflate';
import jsPDF from 'jspdf';
import { PageConfig } from '../types';
import { disableObjectCaching, ensureObjectId } from './canvasHelpers';
import { convertObjectToCurves } from './curveEngine';
import { buildCorelCleanSvgString, buildNdrString } from './exportUtils';

export type MacroDialogId =
  | null
  | 'manager'
  | 'calendar'
  | 'converter'
  | 'numbering'
  | 'guides'
  | 'script_editor';

export type CalendarLayoutMode = 'month' | 'year_4x3' | 'month_notes' | 'compact_card';

export interface CalendarWizardConfig {
  year: number;
  month: number; // 0..11
  layout: CalendarLayoutMode;
  weekStart: 0 | 1; // 0 = Sunday, 1 = Monday
  fontFamily: string;
  headerColor: string;
  accentColor: string;
  weekendColor: string;
  textColor: string;
  borderColor: string;
  showBorders: boolean;
  showMiniMonths: boolean;
  showNotes: boolean;
  showYearTitle: boolean;
}

export interface NumberingConfig {
  prefix: string;
  suffix: string;
  startNumber: number;
  step: number;
  count: number;
  digits: number;
  columns: number;
  cardWidth: number;
  cardHeight: number;
  gap: number;
  accentColor: string;
  showBorder: boolean;
  titleText: string;
}

export interface GuideGridConfig {
  cols: number;
  rows: number;
  marginPx: number;
  ruleOfThirds: boolean;
  centerCross: boolean;
  color: string;
}

export type ConverterTargetFormat = 'png' | 'jpg' | 'webp' | 'svg' | 'pdf' | 'ndr';

export interface ConverterQueueItem {
  id: string;
  file?: File;
  name: string;
  size: number;
  sourceType: 'file' | 'current_canvas';
  status: 'queued' | 'converting' | 'done' | 'error';
  error?: string;
  outputBlob?: Blob;
  outputName?: string;
}

export interface FileConverterSettings {
  targetFormat: ConverterTargetFormat;
  quality: number; // 0.5..1
  scalePercent: number; // 25..400
  maxWidth: number; // 0 = no limit
  bgColor: string; // 'transparent' or hex
  prefix: string;
  suffix: string;
  packAsZip: boolean;
}

export interface SavedCustomMacro {
  id: string;
  name: string;
  description: string;
  code: string;
  updatedAt: number;
}

const CUSTOM_MACROS_STORAGE_KEY = 'nuradraw_custom_macros_v1';

export const DEFAULT_CUSTOM_MACROS: SavedCustomMacro[] = [
  {
    id: 'builtin_badge_frame',
    name: 'Rounded Badge Frame',
    description: 'Creates a centered rounded badge card with title text.',
    code: `// Built-in sample script
const w = 360, h = 150;
const cx = page.width / 2, cy = page.height / 2;
addRect(cx, cy, w, h, { fill: '#0078d7', stroke: '#004578', strokeWidth: 3, rx: 18, ry: 18 });
addText('VIP PASS', cx, cy - 12, { fontSize: 38, fontWeight: 'bold', fill: '#ffffff' });
addText('NuraDraw Automation Macro', cx, cy + 32, { fontSize: 15, fill: '#dbeafe' });
toast('Created Rounded Badge Frame');`,
    updatedAt: Date.now(),
  },
  {
    id: 'builtin_poster_border',
    name: 'Classic Poster Border',
    description: 'Adds a neat double border margin around the active page.',
    code: `// Double frame around active page
const m = 32;
addRect(page.width / 2, page.height / 2, page.width - m * 2, page.height - m * 2, {
  fill: 'transparent', stroke: '#1f2937', strokeWidth: 4
});
addRect(page.width / 2, page.height / 2, page.width - (m + 10) * 2, page.height - (m + 10) * 2, {
  fill: 'transparent', stroke: '#0078d7', strokeWidth: 1.5
});
toast('Added Classic Poster Border');`,
    updatedAt: Date.now(),
  },
];

export function loadCustomMacros(): SavedCustomMacro[] {
  try {
    const raw = localStorage.getItem(CUSTOM_MACROS_STORAGE_KEY);
    if (!raw) return DEFAULT_CUSTOM_MACROS;
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length > 0) return parsed;
  } catch {}
  return DEFAULT_CUSTOM_MACROS;
}

export function saveCustomMacros(macros: SavedCustomMacro[]): void {
  try {
    localStorage.setItem(CUSTOM_MACROS_STORAGE_KEY, JSON.stringify(macros));
  } catch {}
}

export const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

const SHORT_MONTHS = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
];

const DAY_NAMES_SUN = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];
const DAY_NAMES_MON = ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'];
const DAY_SHORT_SUN = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
const DAY_SHORT_MON = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

export function buildMonthMatrix(year: number, month: number, weekStart: 0 | 1): number[][] {
  const firstDay = new Date(year, month, 1).getDay();
  const offset = weekStart === 0 ? firstDay : (firstDay + 6) % 7;
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const weeks: number[][] = [];
  let row: number[] = new Array(offset).fill(0);
  for (let d = 1; d <= daysInMonth; d++) {
    row.push(d);
    if (row.length === 7) {
      weeks.push(row);
      row = [];
    }
  }
  if (row.length > 0) {
    while (row.length < 7) row.push(0);
    weeks.push(row);
  }
  while (weeks.length < 6) {
    weeks.push([0, 0, 0, 0, 0, 0, 0]);
  }
  return weeks;
}

function buildMiniMonthObjects(
  year: number,
  month: number,
  x: number,
  y: number,
  w: number,
  h: number,
  cfg: CalendarWizardConfig
): fabric.FabricObject[] {
  const objs: fabric.FabricObject[] = [];
  const headerH = Math.max(14, h * 0.2);
  objs.push(
    new fabric.Rect({
      left: x,
      top: y,
      width: w,
      height: h,
      fill: '#ffffff',
      stroke: cfg.showBorders ? cfg.borderColor : 'transparent',
      strokeWidth: cfg.showBorders ? 0.75 : 0,
      originX: 'left',
      originY: 'top',
    })
  );
  objs.push(
    new fabric.Rect({
      left: x,
      top: y,
      width: w,
      height: headerH,
      fill: cfg.headerColor,
      originX: 'left',
      originY: 'top',
    })
  );
  objs.push(
    new fabric.Text(`${MONTH_NAMES[month]} ${year}`, {
      left: x + w / 2,
      top: y + headerH / 2,
      fontSize: Math.max(7, headerH * 0.54),
      fontFamily: cfg.fontFamily,
      fontWeight: 'bold',
      fill: '#ffffff',
      originX: 'center',
      originY: 'center',
    })
  );

  const dayHeaders = cfg.weekStart === 0 ? DAY_SHORT_SUN : DAY_SHORT_MON;
  const colW = w / 7;
  const bodyTop = y + headerH + 2;
  const rowH = (h - headerH - 4) / 7;

  for (let c = 0; c < 7; c++) {
    const isWeekend = cfg.weekStart === 0 ? c === 0 : c === 6;
    objs.push(
      new fabric.Text(dayHeaders[c], {
        left: x + c * colW + colW / 2,
        top: bodyTop + rowH * 0.45,
        fontSize: Math.max(5.5, rowH * 0.52),
        fontFamily: cfg.fontFamily,
        fontWeight: 'bold',
        fill: isWeekend ? cfg.weekendColor : cfg.textColor,
        originX: 'center',
        originY: 'center',
      })
    );
  }

  const weeks = buildMonthMatrix(year, month, cfg.weekStart);
  for (let r = 0; r < 6; r++) {
    for (let c = 0; c < 7; c++) {
      const day = weeks[r][c];
      if (!day) continue;
      const isWeekend = cfg.weekStart === 0 ? c === 0 : c === 6;
      objs.push(
        new fabric.Text(String(day), {
          left: x + c * colW + colW / 2,
          top: bodyTop + (r + 1.45) * rowH,
          fontSize: Math.max(5.5, rowH * 0.54),
          fontFamily: cfg.fontFamily,
          fill: isWeekend ? cfg.weekendColor : cfg.textColor,
          originX: 'center',
          originY: 'center',
        })
      );
    }
  }
  return objs;
}

/**
 * Generates an editable vector calendar group on the active Fabric canvas.
 */
export function generateCalendarOnCanvas(
  canvas: fabric.Canvas,
  pageConfig: PageConfig,
  cfg: CalendarWizardConfig
): fabric.Group {
  const pw = pageConfig.width || 800;
  const ph = pageConfig.height || 1000;
  const margin = Math.max(24, Math.min(pw, ph) * 0.05);
  const contentW = Math.max(260, pw - margin * 2);
  const contentH = Math.max(240, ph - margin * 2);
  const objs: fabric.FabricObject[] = [];

  // Background card
  objs.push(
    new fabric.Rect({
      left: margin,
      top: margin,
      width: contentW,
      height: contentH,
      fill: '#ffffff',
      stroke: cfg.showBorders ? cfg.borderColor : 'transparent',
      strokeWidth: cfg.showBorders ? 1.5 : 0,
      originX: 'left',
      originY: 'top',
    })
  );

  if (cfg.layout === 'year_4x3') {
    const titleH = cfg.showYearTitle ? Math.max(46, contentH * 0.1) : 12;
    if (cfg.showYearTitle) {
      objs.push(
        new fabric.Rect({
          left: margin,
          top: margin,
          width: contentW,
          height: titleH,
          fill: cfg.headerColor,
          originX: 'left',
          originY: 'top',
        })
      );
      objs.push(
        new fabric.Text(`${cfg.year} CALENDAR`, {
          left: margin + contentW / 2,
          top: margin + titleH / 2,
          fontSize: Math.max(20, Math.min(48, titleH * 0.52)),
          fontFamily: cfg.fontFamily,
          fontWeight: 'bold',
          fill: '#ffffff',
          originX: 'center',
          originY: 'center',
        })
      );
    }

    const padX = 16;
    const padY = 14;
    const gap = 12;
    const cols = contentW >= contentH ? 4 : 3;
    const rows = cols === 4 ? 3 : 4;
    const cellW = (contentW - padX * 2 - gap * (cols - 1)) / cols;
    const cellH = (contentH - titleH - padY * 2 - gap * (rows - 1)) / rows;

    for (let m = 0; m < 12; m++) {
      const col = m % cols;
      const row = Math.floor(m / cols);
      const mx = margin + padX + col * (cellW + gap);
      const my = margin + titleH + padY + row * (cellH + gap);
      objs.push(...buildMiniMonthObjects(cfg.year, m, mx, my, cellW, cellH, cfg));
    }
  } else {
    const isNotes = cfg.layout === 'month_notes';
    const isCompact = cfg.layout === 'compact_card';
    const headerH = isCompact ? Math.max(42, contentH * 0.16) : Math.max(58, contentH * 0.14);

    // Header band
    objs.push(
      new fabric.Rect({
        left: margin,
        top: margin,
        width: contentW,
        height: headerH,
        fill: cfg.headerColor,
        originX: 'left',
        originY: 'top',
      })
    );

    const titleText = cfg.showYearTitle
      ? `${MONTH_NAMES[cfg.month]} ${cfg.year}`
      : MONTH_NAMES[cfg.month];

    objs.push(
      new fabric.Text(titleText, {
        left: cfg.showMiniMonths ? margin + contentW / 2 : margin + 24,
        top: margin + headerH / 2,
        fontSize: Math.max(20, Math.min(54, headerH * 0.44)),
        fontFamily: cfg.fontFamily,
        fontWeight: 'bold',
        fill: '#ffffff',
        originX: cfg.showMiniMonths ? 'center' : 'left',
        originY: 'center',
      })
    );

    // Optional Prev/Next Mini Months in header corners
    if (cfg.showMiniMonths && !isCompact && contentW >= 460) {
      const miniH = headerH - 12;
      const miniW = Math.min(138, contentW * 0.22);
      const prevM = (cfg.month + 11) % 12;
      const prevY = cfg.month === 0 ? cfg.year - 1 : cfg.year;
      const nextM = (cfg.month + 1) % 12;
      const nextY = cfg.month === 11 ? cfg.year + 1 : cfg.year;
      objs.push(
        ...buildMiniMonthObjects(prevY, prevM, margin + 8, margin + 6, miniW, miniH, {
          ...cfg,
          showBorders: false,
        })
      );
      objs.push(
        ...buildMiniMonthObjects(nextY, nextM, margin + contentW - miniW - 8, margin + 6, miniW, miniH, {
          ...cfg,
          showBorders: false,
        })
      );
    }

    const notesW = isNotes ? Math.max(120, contentW * 0.26) : 0;
    const gridLeft = margin;
    const gridTop = margin + headerH;
    const gridW = contentW - notesW;
    const gridH = contentH - headerH;
    const dowH = Math.max(26, gridH * 0.08);
    const colW = gridW / 7;
    const rowH = (gridH - dowH) / 6;

    // Weekday banner
    objs.push(
      new fabric.Rect({
        left: gridLeft,
        top: gridTop,
        width: gridW,
        height: dowH,
        fill: cfg.accentColor,
        opacity: 0.14,
        originX: 'left',
        originY: 'top',
      })
    );

    const dayHeaders = cfg.weekStart === 0 ? DAY_NAMES_SUN : DAY_NAMES_MON;
    for (let c = 0; c < 7; c++) {
      const isWeekend = cfg.weekStart === 0 ? c === 0 : c === 6;
      objs.push(
        new fabric.Text(isCompact ? dayHeaders[c][0] : dayHeaders[c], {
          left: gridLeft + c * colW + colW / 2,
          top: gridTop + dowH / 2,
          fontSize: Math.max(10, Math.min(18, dowH * 0.42)),
          fontFamily: cfg.fontFamily,
          fontWeight: 'bold',
          fill: isWeekend ? cfg.weekendColor : cfg.textColor,
          originX: 'center',
          originY: 'center',
        })
      );
    }

    // Calendar date grid
    const weeks = buildMonthMatrix(cfg.year, cfg.month, cfg.weekStart);
    for (let r = 0; r < 6; r++) {
      for (let c = 0; c < 7; c++) {
        const x = gridLeft + c * colW;
        const y = gridTop + dowH + r * rowH;
        const isWeekend = cfg.weekStart === 0 ? c === 0 : c === 6;
        if (cfg.showBorders) {
          objs.push(
            new fabric.Rect({
              left: x,
              top: y,
              width: colW,
              height: rowH,
              fill: isWeekend ? '#fff5f5' : 'transparent',
              stroke: cfg.borderColor,
              strokeWidth: 0.85,
              originX: 'left',
              originY: 'top',
            })
          );
        }
        const day = weeks[r][c];
        if (day > 0) {
          objs.push(
            new fabric.Text(String(day), {
              left: isCompact ? x + colW / 2 : x + 8,
              top: isCompact ? y + rowH / 2 : y + 7,
              fontSize: Math.max(11, Math.min(28, rowH * (isCompact ? 0.42 : 0.3))),
              fontFamily: cfg.fontFamily,
              fontWeight: 'bold',
              fill: isWeekend ? cfg.weekendColor : cfg.textColor,
              originX: isCompact ? 'center' : 'left',
              originY: isCompact ? 'center' : 'top',
            })
          );
        }
      }
    }

    // Optional Notes sidebar
    if (isNotes && notesW > 0) {
      const nx = gridLeft + gridW;
      objs.push(
        new fabric.Rect({
          left: nx,
          top: gridTop,
          width: notesW,
          height: gridH,
          fill: '#f8fafc',
          stroke: cfg.showBorders ? cfg.borderColor : 'transparent',
          strokeWidth: cfg.showBorders ? 1 : 0,
          originX: 'left',
          originY: 'top',
        })
      );
      objs.push(
        new fabric.Text('NOTES', {
          left: nx + 14,
          top: gridTop + 14,
          fontSize: 13,
          fontFamily: cfg.fontFamily,
          fontWeight: 'bold',
          fill: cfg.headerColor,
          originX: 'left',
          originY: 'top',
        })
      );
      const lineSpacing = Math.max(22, (gridH - 60) / 14);
      for (let i = 0; i < 14; i++) {
        const ly = gridTop + 44 + i * lineSpacing;
        if (ly > gridTop + gridH - 12) break;
        objs.push(
          new fabric.Line([nx + 12, ly, nx + notesW - 12, ly], {
            stroke: cfg.borderColor,
            strokeWidth: 0.75,
          })
        );
      }
    } else if (cfg.showNotes && !isCompact) {
      objs.push(
        new fabric.Text(`${SHORT_MONTHS[cfg.month]} ${cfg.year} • Notes`, {
          left: margin + 8,
          top: margin + contentH - 16,
          fontSize: 10,
          fontFamily: cfg.fontFamily,
          fill: '#64748b',
          originX: 'left',
          originY: 'center',
        })
      );
    }
  }

  const group = new fabric.Group(objs, {
    originX: 'center',
    originY: 'center',
    left: pw / 2,
    top: ph / 2,
    objectCaching: false,
  });
  disableObjectCaching(group);
  ensureObjectId(
    group,
    cfg.layout === 'year_4x3'
      ? `Calendar ${cfg.year}`
      : `Calendar ${MONTH_NAMES[cfg.month]} ${cfg.year}`
  );
  canvas.add(group);
  canvas.setActiveObject(group);
  group.setCoords();
  canvas.requestRenderAll();
  return group;
}

/**
 * Generates sequential numbered tickets / labels / badges in a grid on canvas.
 */
export function generateNumberingGridOnCanvas(
  canvas: fabric.Canvas,
  pageConfig: PageConfig,
  cfg: NumberingConfig
): fabric.Group {
  const count = Math.max(1, Math.min(100, Math.round(cfg.count)));
  const cols = Math.max(1, Math.min(12, Math.round(cfg.columns)));
  const w = Math.max(40, cfg.cardWidth);
  const h = Math.max(28, cfg.cardHeight);
  const gap = Math.max(0, cfg.gap);
  const rows = Math.ceil(count / cols);
  const totalW = cols * w + (cols - 1) * gap;
  const totalH = rows * h + (rows - 1) * gap;
  const objs: fabric.FabricObject[] = [];

  for (let i = 0; i < count; i++) {
    const col = i % cols;
    const row = Math.floor(i / cols);
    const x = col * (w + gap);
    const y = row * (h + gap);
    const numVal = cfg.startNumber + i * cfg.step;
    const padded = String(Math.max(0, numVal)).padStart(Math.max(1, cfg.digits), '0');
    const code = `${cfg.prefix}${padded}${cfg.suffix}`;

    objs.push(
      new fabric.Rect({
        left: x,
        top: y,
        width: w,
        height: h,
        rx: 6,
        ry: 6,
        fill: '#ffffff',
        stroke: cfg.showBorder ? cfg.accentColor : 'transparent',
        strokeWidth: cfg.showBorder ? 1.5 : 0,
        originX: 'left',
        originY: 'top',
      })
    );
    objs.push(
      new fabric.Rect({
        left: x,
        top: y,
        width: w,
        height: Math.max(14, h * 0.28),
        fill: cfg.accentColor,
        originX: 'left',
        originY: 'top',
      })
    );
    objs.push(
      new fabric.Text(cfg.titleText || 'TICKET', {
        left: x + w / 2,
        top: y + Math.max(14, h * 0.28) / 2,
        fontSize: Math.max(7, Math.min(13, h * 0.14)),
        fontFamily: 'Arial',
        fontWeight: 'bold',
        fill: '#ffffff',
        originX: 'center',
        originY: 'center',
      })
    );
    objs.push(
      new fabric.Text(code, {
        left: x + w / 2,
        top: y + h * 0.64,
        fontSize: Math.max(10, Math.min(28, h * 0.28)),
        fontFamily: 'Courier New',
        fontWeight: 'bold',
        fill: '#111827',
        originX: 'center',
        originY: 'center',
      })
    );
  }

  const group = new fabric.Group(objs, {
    left: (pageConfig.width || totalW + 40) / 2,
    top: (pageConfig.height || totalH + 40) / 2,
    originX: 'center',
    originY: 'center',
    objectCaching: false,
  });
  disableObjectCaching(group);
  ensureObjectId(group, `Numbering (${count} items)`);
  canvas.add(group);
  canvas.setActiveObject(group);
  group.setCoords();
  canvas.requestRenderAll();
  return group;
}

/**
 * Generates a neat grid of non-printing visual guide lines on the active page.
 */
export function generateGuideGridOnCanvas(
  canvas: fabric.Canvas,
  pageConfig: PageConfig,
  cfg: GuideGridConfig
): fabric.Group {
  const pw = pageConfig.width || 800;
  const ph = pageConfig.height || 1000;
  const m = Math.max(0, Math.min(Math.min(pw, ph) / 3, cfg.marginPx));
  const innerW = pw - m * 2;
  const innerH = ph - m * 2;
  const objs: fabric.FabricObject[] = [];

  const lineStyle = {
    stroke: cfg.color || '#00aeef',
    strokeWidth: 1,
    strokeDashArray: [6, 4],
    strokeUniform: true,
    selectable: true,
  };

  if (m > 0) {
    objs.push(
      new fabric.Rect({
        left: m,
        top: m,
        width: innerW,
        height: innerH,
        fill: 'transparent',
        ...lineStyle,
        originX: 'left',
        originY: 'top',
      })
    );
  }

  const cols = cfg.ruleOfThirds ? 3 : Math.max(0, Math.round(cfg.cols));
  const rows = cfg.ruleOfThirds ? 3 : Math.max(0, Math.round(cfg.rows));
  for (let i = 1; i < cols; i++) {
    const x = m + (innerW * i) / cols;
    objs.push(new fabric.Line([x, 0, x, ph], lineStyle));
  }
  for (let j = 1; j < rows; j++) {
    const y = m + (innerH * j) / rows;
    objs.push(new fabric.Line([0, y, pw, y], lineStyle));
  }
  if (cfg.centerCross) {
    objs.push(new fabric.Line([pw / 2, 0, pw / 2, ph], { ...lineStyle, strokeDashArray: [10, 5] }));
    objs.push(new fabric.Line([0, ph / 2, pw, ph / 2], { ...lineStyle, strokeDashArray: [10, 5] }));
  }

  const group = new fabric.Group(objs, {
    left: pw / 2,
    top: ph / 2,
    originX: 'center',
    originY: 'center',
    objectCaching: false,
  });
  (group as any).isGuideGrid = true;
  disableObjectCaching(group);
  ensureObjectId(group, 'Layout Guide Grid');
  canvas.add(group);
  canvas.setActiveObject(group);
  group.setCoords();
  canvas.requestRenderAll();
  return group;
}

/**
 * Extracts all unique solid fill/stroke hex colors from the canvas and builds a printable swatch sheet.
 */
export function generateColorSwatchSheetOnCanvas(
  canvas: fabric.Canvas,
  pageConfig: PageConfig
): fabric.Group | null {
  const colorSet = new Set<string>();
  const collect = (obj: fabric.FabricObject) => {
    if (typeof obj.fill === 'string' && obj.fill.startsWith('#')) {
      colorSet.add(obj.fill.toLowerCase());
    }
    if (typeof obj.stroke === 'string' && obj.stroke.startsWith('#')) {
      colorSet.add(obj.stroke.toLowerCase());
    }
    if (obj.type === 'group' && (obj as fabric.Group).getObjects) {
      for (const child of (obj as fabric.Group).getObjects()) collect(child);
    }
  };
  for (const obj of canvas.getObjects()) collect(obj);

  const colors = Array.from(colorSet).slice(0, 32);
  if (colors.length === 0) {
    colors.push('#0078d7', '#00aeef', '#ec008c', '#fff200', '#111827', '#ffffff');
  }

  const sw = 104;
  const sh = 68;
  const gap = 12;
  const cols = Math.min(6, Math.max(2, Math.ceil(Math.sqrt(colors.length))));
  const rows = Math.ceil(colors.length / cols);
  const pad = 20;
  const cardW = cols * sw + (cols - 1) * gap + pad * 2;
  const cardH = rows * sh + (rows - 1) * gap + pad * 2 + 34;

  const objs: fabric.FabricObject[] = [
    new fabric.Rect({
      left: 0,
      top: 0,
      width: cardW,
      height: cardH,
      fill: '#ffffff',
      stroke: '#cbd5e1',
      strokeWidth: 1.5,
      rx: 8,
      ry: 8,
      originX: 'left',
      originY: 'top',
    }),
    new fabric.Text(`Document Color Swatches (${colors.length})`, {
      left: pad,
      top: 14,
      fontSize: 15,
      fontFamily: 'Arial',
      fontWeight: 'bold',
      fill: '#0f172a',
      originX: 'left',
      originY: 'top',
    }),
  ];

  colors.forEach((hex, idx) => {
    const col = idx % cols;
    const row = Math.floor(idx / cols);
    const x = pad + col * (sw + gap);
    const y = pad + 26 + row * (sh + gap);
    objs.push(
      new fabric.Rect({
        left: x,
        top: y,
        width: sw,
        height: 44,
        fill: hex,
        stroke: '#94a3b8',
        strokeWidth: 1,
        rx: 4,
        ry: 4,
        originX: 'left',
        originY: 'top',
      })
    );
    objs.push(
      new fabric.Text(hex.toUpperCase(), {
        left: x + sw / 2,
        top: y + 54,
        fontSize: 10.5,
        fontFamily: 'Courier New',
        fontWeight: 'bold',
        fill: '#334155',
        originX: 'center',
        originY: 'center',
      })
    );
  });

  const group = new fabric.Group(objs, {
    left: (pageConfig.width || cardW + 40) / 2,
    top: (pageConfig.height || cardH + 40) / 2,
    originX: 'center',
    originY: 'center',
    objectCaching: false,
  });
  disableObjectCaching(group);
  ensureObjectId(group, 'Color Swatch Sheet');
  canvas.add(group);
  canvas.setActiveObject(group);
  group.setCoords();
  canvas.requestRenderAll();
  return group;
}

/**
 * One-click document cleanup & batch automation utilities.
 */
export function runCleanupMacro(
  canvas: fabric.Canvas,
  pageConfig: PageConfig,
  action:
    | 'remove_hidden'
    | 'convert_all_text'
    | 'center_all'
    | 'select_same_fill'
    | 'randomize_fills'
): { count: number; message: string } {
  const objects = canvas.getObjects().slice();
  if (action === 'remove_hidden') {
    let removed = 0;
    for (const o of objects) {
      const isEmptyText =
        (o.type === 'i-text' || o.type === 'text' || o.type === 'textbox') &&
        !String((o as any).text || '').trim();
      if (o.visible === false || o.opacity === 0 || isEmptyText) {
        canvas.remove(o);
        removed++;
      }
    }
    canvas.requestRenderAll();
    return { count: removed, message: removed ? `Removed ${removed} hidden/empty object(s)` : 'No hidden or empty objects found' };
  }

  if (action === 'convert_all_text') {
    let converted = 0;
    for (const o of objects) {
      const isTxt =
        o.type === 'i-text' ||
        o.type === 'text' ||
        o.type === 'textbox' ||
        Boolean((o as any).isTextOnPath);
      if (!isTxt) continue;
      const curve = convertObjectToCurves(o);
      if (curve && curve !== o) {
        const idx = canvas.getObjects().indexOf(o);
        canvas.remove(o);
        canvas.add(curve);
        if (idx >= 0 && typeof canvas.moveObjectTo === 'function') {
          canvas.moveObjectTo(curve, idx);
        }
        converted++;
      }
    }
    canvas.discardActiveObject();
    canvas.requestRenderAll();
    return { count: converted, message: converted ? `Converted ${converted} text object(s) to curves` : 'No text objects found on page' };
  }

  if (action === 'center_all') {
    if (objects.length === 0) return { count: 0, message: 'No objects on page' };
    const cx = (pageConfig.width || canvas.getWidth() || 800) / 2;
    const cy = (pageConfig.height || canvas.getHeight() || 600) / 2;
    for (const o of objects) {
      o.setPositionByOrigin(new fabric.Point(cx, cy), 'center', 'center');
      o.setCoords();
    }
    canvas.requestRenderAll();
    return { count: objects.length, message: `Centered ${objects.length} object(s) to page` };
  }

  if (action === 'select_same_fill') {
    const active = canvas.getActiveObject();
    const targetFill = typeof active?.fill === 'string' ? active.fill.toLowerCase() : null;
    if (!targetFill) return { count: 0, message: 'Select an object with a solid fill first' };
    const matched = objects.filter((o) => typeof o.fill === 'string' && o.fill.toLowerCase() === targetFill);
    if (matched.length === 0) return { count: 0, message: 'No matching objects found' };
    if (matched.length === 1) {
      canvas.setActiveObject(matched[0]);
    } else {
      const sel = new fabric.ActiveSelection(matched, { canvas });
      canvas.setActiveObject(sel);
    }
    canvas.requestRenderAll();
    return { count: matched.length, message: `Selected ${matched.length} object(s) with ${targetFill}` };
  }

  if (action === 'randomize_fills') {
    const palette = ['#0078d7', '#ec008c', '#f59e0b', '#10b981', '#6366f1', '#ef4444', '#14b8a6', '#8b5cf6'];
    const targets = canvas.getActiveObjects().length > 0 ? canvas.getActiveObjects() : objects;
    let count = 0;
    for (const o of targets) {
      if (o.type === 'line') continue;
      const pick = palette[Math.floor(Math.random() * palette.length)];
      o.set('fill', pick);
      count++;
    }
    canvas.requestRenderAll();
    return { count, message: count ? `Applied random palette colors to ${count} object(s)` : 'No objects to recolor' };
  }

  return { count: 0, message: 'Done' };
}

/**
 * Loads an image File or SVG File onto an HTMLCanvasElement for format conversion.
 */
async function loadSourceFileToBitmapCanvas(
  file: File,
  settings: FileConverterSettings
): Promise<{ canvas: HTMLCanvasElement; rawSvg?: string }> {
  const nameLower = file.name.toLowerCase();
  const isSvg = nameLower.endsWith('.svg') || file.type === 'image/svg+xml';
  let rawSvg: string | undefined;
  let imgUrl = '';

  if (isSvg) {
    rawSvg = await file.text();
    const blob = new Blob([rawSvg], { type: 'image/svg+xml;charset=utf-8' });
    imgUrl = URL.createObjectURL(blob);
  } else {
    imgUrl = URL.createObjectURL(file);
  }

  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error(`Unable to read "${file.name}"`));
      el.src = imgUrl;
    });

    const scale = Math.max(0.1, Math.min(4, settings.scalePercent / 100));
    let w = Math.max(1, Math.round((img.naturalWidth || 800) * scale));
    let h = Math.max(1, Math.round((img.naturalHeight || 600) * scale));
    if (settings.maxWidth > 0 && w > settings.maxWidth) {
      const ratio = settings.maxWidth / w;
      w = settings.maxWidth;
      h = Math.max(1, Math.round(h * ratio));
    }

    const outCanvas = document.createElement('canvas');
    outCanvas.width = w;
    outCanvas.height = h;
    const ctx = outCanvas.getContext('2d')!;
    const needsOpaqueBg =
      settings.targetFormat === 'jpg' ||
      settings.targetFormat === 'pdf' ||
      (settings.bgColor && settings.bgColor !== 'transparent');
    if (needsOpaqueBg) {
      ctx.fillStyle = settings.bgColor && settings.bgColor !== 'transparent' ? settings.bgColor : '#ffffff';
      ctx.fillRect(0, 0, w, h);
    }
    ctx.drawImage(img, 0, 0, w, h);
    return { canvas: outCanvas, rawSvg };
  } finally {
    URL.revokeObjectURL(imgUrl);
  }
}

function stripExt(filename: string): string {
  const idx = filename.lastIndexOf('.');
  return idx > 0 ? filename.slice(0, idx) : filename;
}

/**
 * Converts a single queue item (either uploaded file or current active canvas) into the chosen format.
 */
export async function convertSingleQueueItem(
  item: ConverterQueueItem,
  activeCanvas: fabric.Canvas | null,
  pageConfig: PageConfig,
  settings: FileConverterSettings
): Promise<{ blob: Blob; filename: string }> {
  const baseName = `${settings.prefix}${stripExt(item.name)}${settings.suffix}`;
  const ext = settings.targetFormat;
  const filename = `${baseName}.${ext}`;

  if (item.sourceType === 'current_canvas' && activeCanvas) {
    if (ext === 'svg') {
      const svg = buildCorelCleanSvgString(activeCanvas, pageConfig);
      return { blob: new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }), filename };
    }
    if (ext === 'ndr') {
      const ndr = buildNdrString(activeCanvas, pageConfig);
      return { blob: new Blob([ndr], { type: 'image/svg+xml;charset=utf-8' }), filename };
    }
    const mult = Math.max(0.25, Math.min(4, settings.scalePercent / 100));
    const dataUrl = activeCanvas.toDataURL({
      format: ext === 'jpg' ? 'jpeg' : 'png',
      quality: settings.quality,
      multiplier: mult,
    });
    if (ext === 'pdf') {
      const pw = pageConfig.width || activeCanvas.getWidth() || 800;
      const ph = pageConfig.height || activeCanvas.getHeight() || 600;
      const pdf = new jsPDF({
        orientation: pw >= ph ? 'landscape' : 'portrait',
        unit: 'px',
        format: [pw, ph],
      });
      pdf.addImage(dataUrl, 'PNG', 0, 0, pw, ph);
      return { blob: pdf.output('blob'), filename };
    }
    if (ext === 'webp') {
      const img = await new Promise<HTMLImageElement>((res, rej) => {
        const i = new Image();
        i.onload = () => res(i);
        i.onerror = rej;
        i.src = dataUrl;
      });
      const c = document.createElement('canvas');
      c.width = img.width;
      c.height = img.height;
      c.getContext('2d')!.drawImage(img, 0, 0);
      const webpBlob = await new Promise<Blob>((res, rej) =>
        c.toBlob((b) => (b ? res(b) : rej(new Error('WebP encode failed'))), 'image/webp', settings.quality)
      );
      return { blob: webpBlob, filename };
    }
    const res = await fetch(dataUrl);
    return { blob: await res.blob(), filename };
  }

  if (!item.file) {
    throw new Error('Missing source file');
  }

  const { canvas: bmpCanvas, rawSvg } = await loadSourceFileToBitmapCanvas(item.file, settings);

  if (ext === 'svg' || ext === 'ndr') {
    if (rawSvg) {
      return { blob: new Blob([rawSvg], { type: 'image/svg+xml;charset=utf-8' }), filename };
    }
    const pngDataUrl = bmpCanvas.toDataURL('image/png');
    const wrapped = `<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" width="${bmpCanvas.width}" height="${bmpCanvas.height}" viewBox="0 0 ${bmpCanvas.width} ${bmpCanvas.height}">\n  <image href="${pngDataUrl}" width="${bmpCanvas.width}" height="${bmpCanvas.height}" />\n</svg>`;
    return { blob: new Blob([wrapped], { type: 'image/svg+xml;charset=utf-8' }), filename };
  }

  if (ext === 'pdf') {
    const pdf = new jsPDF({
      orientation: bmpCanvas.width >= bmpCanvas.height ? 'landscape' : 'portrait',
      unit: 'px',
      format: [bmpCanvas.width, bmpCanvas.height],
    });
    const jpgUrl = bmpCanvas.toDataURL('image/jpeg', settings.quality);
    pdf.addImage(jpgUrl, 'JPEG', 0, 0, bmpCanvas.width, bmpCanvas.height);
    return { blob: pdf.output('blob'), filename };
  }

  const mime = ext === 'jpg' ? 'image/jpeg' : ext === 'webp' ? 'image/webp' : 'image/png';
  const blob = await new Promise<Blob>((resolve, reject) => {
    bmpCanvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error(`Could not convert to ${ext.toUpperCase()}`))),
      mime,
      settings.quality
    );
  });
  return { blob, filename };
}

/**
 * Downloads converted blobs either individually or bundled cleanly in a ZIP archive using fflate.
 */
export async function downloadConvertedFiles(
  results: Array<{ blob: Blob; filename: string }>,
  packAsZip: boolean
): Promise<void> {
  if (results.length === 0) return;

  if (packAsZip && results.length > 1) {
    const zipEntries: Record<string, Uint8Array> = {};
    for (const r of results) {
      const buf = new Uint8Array(await r.blob.arrayBuffer());
      zipEntries[r.filename] = buf;
    }
    const zipped = zipSync(zipEntries, { level: 6 });
    const zipBlob = new Blob([zipped.buffer as ArrayBuffer], { type: 'application/zip' });
    triggerDownload(zipBlob, `nuradraw_converted_${results.length}_files.zip`);
    return;
  }

  for (const r of results) {
    triggerDownload(r.blob, r.filename);
    await new Promise((res) => setTimeout(res, 120));
  }
}

export function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

/**
 * Executes a user-authored custom JavaScript macro script safely against the canvas API helpers.
 */
export function executeCustomMacroScript(
  code: string,
  canvas: fabric.Canvas,
  pageConfig: PageConfig,
  onToast: (msg: string) => void
): { ok: boolean; error?: string } {
  const page = {
    width: pageConfig.width || canvas.getWidth() || 800,
    height: pageConfig.height || canvas.getHeight() || 1000,
    name: pageConfig.name || 'Page 1',
  };

  const addRect = (cx: number, cy: number, w: number, h: number, opts: Record<string, any> = {}) => {
    const r = new fabric.Rect({
      left: cx,
      top: cy,
      width: w,
      height: h,
      originX: 'center',
      originY: 'center',
      fill: '#0078d7',
      stroke: '#004578',
      strokeWidth: 0,
      ...opts,
    });
    disableObjectCaching(r);
    ensureObjectId(r, 'Macro Rect');
    canvas.add(r);
    return r;
  };

  const addCircle = (cx: number, cy: number, radius: number, opts: Record<string, any> = {}) => {
    const c = new fabric.Circle({
      left: cx,
      top: cy,
      radius,
      originX: 'center',
      originY: 'center',
      fill: '#00aeef',
      ...opts,
    });
    disableObjectCaching(c);
    ensureObjectId(c, 'Macro Circle');
    canvas.add(c);
    return c;
  };

  const addText = (text: string, cx: number, cy: number, opts: Record<string, any> = {}) => {
    const t = new fabric.IText(String(text), {
      left: cx,
      top: cy,
      originX: 'center',
      originY: 'center',
      fontSize: 28,
      fontFamily: 'Arial',
      fill: '#111827',
      ...opts,
    });
    disableObjectCaching(t);
    ensureObjectId(t, 'Macro Text');
    canvas.add(t);
    return t;
  };

  try {
    // eslint-disable-next-line no-new-func
    const fn = new Function(
      'canvas',
      'page',
      'objects',
      'addRect',
      'addCircle',
      'addText',
      'toast',
      'strToU8',
      code
    );
    fn(canvas, page, canvas.getObjects(), addRect, addCircle, addText, onToast, strToU8);
    canvas.requestRenderAll();
    return { ok: true };
  } catch (err: any) {
    return { ok: false, error: err?.message || String(err) };
  }
}
