export type ShortcutCategory =
  | 'File & Document'
  | 'Edit & Clipboard'
  | 'Objects & Curves'
  | 'Tools'
  | 'Align & Distribute'
  | 'View, Snap & Guides'
  | 'Text & Effects'
  | 'Window & Dockers';

export interface ShortcutDefinition {
  id: string;
  label: string;
  category: ShortcutCategory;
  defaultCombo: string;
  description?: string;
}

export const SHORTCUT_CATEGORIES: ShortcutCategory[] = [
  'File & Document',
  'Edit & Clipboard',
  'Objects & Curves',
  'Tools',
  'Align & Distribute',
  'View, Snap & Guides',
  'Text & Effects',
  'Window & Dockers',
];

export const DEFAULT_SHORTCUTS: ShortcutDefinition[] = [
  // File & Document
  { id: 'file_new', label: 'New Document', category: 'File & Document', defaultCombo: 'Ctrl+N' },
  { id: 'file_open', label: 'Open Document', category: 'File & Document', defaultCombo: 'Ctrl+O' },
  { id: 'file_save', label: 'Save', category: 'File & Document', defaultCombo: 'Ctrl+S' },
  { id: 'file_save_as', label: 'Save As...', category: 'File & Document', defaultCombo: 'Ctrl+Shift+S' },
  { id: 'file_close', label: 'Close Document', category: 'File & Document', defaultCombo: 'Ctrl+W' },
  { id: 'file_import', label: 'Import File', category: 'File & Document', defaultCombo: 'Ctrl+I' },
  { id: 'file_export', label: 'Export File...', category: 'File & Document', defaultCombo: 'Ctrl+E' },
  { id: 'file_export_web', label: 'Export for Web (PNG)', category: 'File & Document', defaultCombo: 'Ctrl+Alt+Shift+S' },
  { id: 'file_print', label: 'Print...', category: 'File & Document', defaultCombo: 'Ctrl+P' },
  { id: 'file_page_setup', label: 'Page Setup...', category: 'File & Document', defaultCombo: 'Ctrl+Shift+P' },
  { id: 'file_settings', label: 'Options & Settings', category: 'File & Document', defaultCombo: 'Ctrl+J' },

  // Edit & Clipboard
  { id: 'edit_undo', label: 'Undo', category: 'Edit & Clipboard', defaultCombo: 'Ctrl+Z' },
  { id: 'edit_redo', label: 'Redo', category: 'Edit & Clipboard', defaultCombo: 'Ctrl+Y' },
  { id: 'edit_copy', label: 'Copy', category: 'Edit & Clipboard', defaultCombo: 'Ctrl+C' },
  { id: 'edit_cut', label: 'Cut', category: 'Edit & Clipboard', defaultCombo: 'Ctrl+X' },
  { id: 'edit_paste', label: 'Paste', category: 'Edit & Clipboard', defaultCombo: 'Ctrl+V' },
  { id: 'edit_paste_in_view', label: 'Paste in View', category: 'Edit & Clipboard', defaultCombo: 'Ctrl+Shift+V' },
  { id: 'edit_duplicate', label: 'Duplicate', category: 'Edit & Clipboard', defaultCombo: 'Ctrl+D' },
  { id: 'edit_step_repeat', label: 'Step and Repeat...', category: 'Edit & Clipboard', defaultCombo: 'Ctrl+Shift+D' },
  { id: 'edit_repeat', label: 'Repeat Last Action', category: 'Edit & Clipboard', defaultCombo: 'Ctrl+R' },
  { id: 'edit_delete', label: 'Delete Selection', category: 'Edit & Clipboard', defaultCombo: 'Delete' },
  { id: 'edit_select_all', label: 'Select All Objects', category: 'Edit & Clipboard', defaultCombo: 'Ctrl+A' },
  { id: 'edit_find_replace', label: 'Find and Replace Docker', category: 'Edit & Clipboard', defaultCombo: 'Ctrl+F' },

  // Objects & Curves
  { id: 'obj_group', label: 'Group Objects', category: 'Objects & Curves', defaultCombo: 'Ctrl+G' },
  { id: 'obj_ungroup', label: 'Ungroup Objects', category: 'Objects & Curves', defaultCombo: 'Ctrl+U' },
  { id: 'obj_combine', label: 'Combine Objects', category: 'Objects & Curves', defaultCombo: 'Ctrl+L' },
  { id: 'obj_break_apart', label: 'Break Apart', category: 'Objects & Curves', defaultCombo: 'Ctrl+K' },
  { id: 'obj_convert_curves', label: 'Convert to Curves', category: 'Objects & Curves', defaultCombo: 'Ctrl+Q' },
  { id: 'obj_switch_colors', label: 'Swap Fill / Outline', category: 'Objects & Curves', defaultCombo: 'X' },
  { id: 'obj_fountain_fill', label: 'Fountain Fill Dialog', category: 'Objects & Curves', defaultCombo: 'F11' },
  { id: 'obj_outline_color', label: 'Outline Color Dialog', category: 'Objects & Curves', defaultCombo: 'F12' },
  { id: 'obj_properties', label: 'Properties Docker', category: 'Objects & Curves', defaultCombo: 'Alt+Enter' },

  // Tools
  { id: 'tool_pick', label: 'Pick Tool', category: 'Tools', defaultCombo: 'P' },
  { id: 'tool_shape', label: 'Shape / Node Tool', category: 'Tools', defaultCombo: 'F10' },
  { id: 'tool_zoom', label: 'Zoom Tool', category: 'Tools', defaultCombo: 'F2' },
  { id: 'tool_freehand', label: 'Freehand Tool', category: 'Tools', defaultCombo: 'F5' },
  { id: 'tool_bezier', label: 'Bézier Tool', category: 'Tools', defaultCombo: 'Shift+F5' },
  { id: 'tool_rectangle', label: 'Rectangle Tool', category: 'Tools', defaultCombo: 'F6' },
  { id: 'tool_ellipse', label: 'Ellipse Tool', category: 'Tools', defaultCombo: 'F7' },
  { id: 'tool_text', label: 'Text Tool', category: 'Tools', defaultCombo: 'F8' },
  { id: 'tool_eyedropper', label: 'Color Eyedropper', category: 'Tools', defaultCombo: 'I' },
  { id: 'tool_eraser', label: 'Eraser Tool', category: 'Tools', defaultCombo: 'Shift+X' },

  // Align & Distribute
  { id: 'align_left', label: 'Align Left', category: 'Align & Distribute', defaultCombo: 'L' },
  { id: 'align_right', label: 'Align Right', category: 'Align & Distribute', defaultCombo: 'R' },
  { id: 'align_top', label: 'Align Top', category: 'Align & Distribute', defaultCombo: 'T' },
  { id: 'align_bottom', label: 'Align Bottom', category: 'Align & Distribute', defaultCombo: 'B' },
  { id: 'align_center', label: 'Align Centers Horizontally', category: 'Align & Distribute', defaultCombo: 'C' },
  { id: 'align_middle', label: 'Align Centers Vertically', category: 'Align & Distribute', defaultCombo: 'E' },
  { id: 'dist_left', label: 'Distribute Left', category: 'Align & Distribute', defaultCombo: 'Alt+L' },
  { id: 'dist_right', label: 'Distribute Right', category: 'Align & Distribute', defaultCombo: 'Alt+R' },
  { id: 'dist_top', label: 'Distribute Top', category: 'Align & Distribute', defaultCombo: 'Alt+T' },
  { id: 'dist_bottom', label: 'Distribute Bottom', category: 'Align & Distribute', defaultCombo: 'Alt+B' },
  { id: 'dist_center', label: 'Distribute Center H', category: 'Align & Distribute', defaultCombo: 'Alt+C' },
  { id: 'dist_middle', label: 'Distribute Middle V', category: 'Align & Distribute', defaultCombo: 'Alt+E' },
  { id: 'dist_horizontal', label: 'Distribute Spacing H', category: 'Align & Distribute', defaultCombo: 'Alt+H' },
  { id: 'dist_vertical', label: 'Distribute Spacing V', category: 'Align & Distribute', defaultCombo: 'Alt+V' },

  // View, Snap & Guides
  { id: 'view_zoom_in', label: 'Zoom In', category: 'View, Snap & Guides', defaultCombo: 'Ctrl+=' },
  { id: 'view_zoom_out', label: 'Zoom Out', category: 'View, Snap & Guides', defaultCombo: 'Ctrl+-' },
  { id: 'view_actual_size', label: 'Actual Size (100%)', category: 'View, Snap & Guides', defaultCombo: 'Ctrl+Alt+0' },
  { id: 'view_zoom_fit', label: 'Zoom to Fit Selection', category: 'View, Snap & Guides', defaultCombo: 'F4' },
  { id: 'view_fit_page', label: 'Fit to Page', category: 'View, Snap & Guides', defaultCombo: 'Shift+F4' },
  { id: 'view_reduce_size', label: 'Zoom Out Step', category: 'View, Snap & Guides', defaultCombo: 'F3' },
  { id: 'view_fullscreen', label: 'Full-Screen Preview', category: 'View, Snap & Guides', defaultCombo: 'F9' },
  { id: 'view_rulers', label: 'Toggle Rulers', category: 'View, Snap & Guides', defaultCombo: 'Alt+Shift+R' },
  { id: 'view_align_guides', label: 'Toggle Alignment Guides', category: 'View, Snap & Guides', defaultCombo: 'Alt+Shift+A' },
  { id: 'view_dynamic_guides', label: 'Toggle Dynamic Guides', category: 'View, Snap & Guides', defaultCombo: 'Alt+Shift+D' },
  { id: 'snap_toggle', label: 'Toggle Snap On / Off', category: 'View, Snap & Guides', defaultCombo: 'Alt+Q' },
  { id: 'snap_objects', label: 'Toggle Snap to Objects', category: 'View, Snap & Guides', defaultCombo: 'Alt+Z' },
  { id: 'snap_grid', label: 'Toggle Snap to Grid', category: 'View, Snap & Guides', defaultCombo: 'Alt+Y' },
  { id: 'snap_ortho', label: 'Toggle Ortho Mode', category: 'View, Snap & Guides', defaultCombo: 'Shift+F8' },

  // Text & Effects
  { id: 'text_edit', label: 'Edit Text Dialog', category: 'Text & Effects', defaultCombo: 'Ctrl+Shift+T' },
  { id: 'text_convert_para', label: 'Convert Paragraph / Artistic', category: 'Text & Effects', defaultCombo: 'Ctrl+F8' },
  { id: 'text_align_baseline', label: 'Align to Baseline', category: 'Text & Effects', defaultCombo: 'Alt+F12' },
  { id: 'fx_contour', label: 'Contour Effect', category: 'Text & Effects', defaultCombo: 'Ctrl+F9' },
  { id: 'fx_envelope', label: 'Envelope Effect', category: 'Text & Effects', defaultCombo: 'Ctrl+F7' },
  { id: 'fx_lens', label: 'Lens Effect', category: 'Text & Effects', defaultCombo: 'Alt+F3' },
  { id: 'fx_symmetry', label: 'Create Symmetry', category: 'Text & Effects', defaultCombo: 'Alt+S' },

  // Window & Dockers
  { id: 'win_hints', label: 'Hints & Help Docker', category: 'Window & Dockers', defaultCombo: 'F1' },
  { id: 'win_transform', label: 'Transform Docker', category: 'Window & Dockers', defaultCombo: 'Alt+F7' },
  { id: 'win_align_docker', label: 'Align & Distribute Docker', category: 'Window & Dockers', defaultCombo: 'Ctrl+Shift+A' },
  { id: 'win_text_docker', label: 'Text Properties Docker', category: 'Window & Dockers', defaultCombo: 'Ctrl+T' },
  { id: 'win_symbols_docker', label: 'Symbols Docker', category: 'Window & Dockers', defaultCombo: 'Ctrl+F3' },
  { id: 'win_styles_docker', label: 'Object Styles Docker', category: 'Window & Dockers', defaultCombo: 'Ctrl+F5' },
  { id: 'win_color_styles', label: 'Color Styles Docker', category: 'Window & Dockers', defaultCombo: 'Ctrl+F6' },
  { id: 'win_glyphs_docker', label: 'Glyphs Docker', category: 'Window & Dockers', defaultCombo: 'Ctrl+F11' },
];

export type CustomShortcutMap = Record<string, string>;

const STORAGE_KEY = 'nuradraw_custom_shortcuts_v1';

export function loadCustomShortcuts(): CustomShortcutMap {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as CustomShortcutMap;
    }
  } catch {}
  return {};
}

export function saveCustomShortcuts(map: CustomShortcutMap): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(map));
  } catch {}
}

export function getEffectiveShortcut(id: string, customMap: CustomShortcutMap): string {
  if (Object.prototype.hasOwnProperty.call(customMap, id)) {
    return customMap[id];
  }
  const def = DEFAULT_SHORTCUTS.find((s) => s.id === id);
  return def ? def.defaultCombo : '';
}

export function isShortcutCustomized(id: string, customMap: CustomShortcutMap): boolean {
  if (!Object.prototype.hasOwnProperty.call(customMap, id)) return false;
  const def = DEFAULT_SHORTCUTS.find((s) => s.id === id);
  return (def?.defaultCombo || '') !== customMap[id];
}

function normalizeKeyName(key: string, code: string): string {
  if (/^F([1-9]|1[0-2])$/i.test(key)) return key.toUpperCase();
  if (/^F([1-9]|1[0-2])$/i.test(code)) return code.toUpperCase();
  if (key === ' ') return 'Space';
  if (key === 'Delete' || key === 'Del') return 'Delete';
  if (key === 'Backspace') return 'Backspace';
  if (key === 'Enter') return 'Enter';
  if (key === 'Escape' || key === 'Esc') return 'Escape';
  if (key === 'ArrowUp' || key === 'ArrowDown' || key === 'ArrowLeft' || key === 'ArrowRight') {
    return key;
  }
  if (key === '+' || code === 'NumpadAdd') return '=';
  if (key === '_' || key === '-' || code === 'NumpadSubtract') return '-';
  if (key === '=' || code === 'Equal') return '=';
  if (code.startsWith('Digit') && code.length === 6) return code.slice(5);
  if (key.length === 1) return key.toUpperCase();
  return key;
}

/**
 * Converts a live KeyboardEvent into a canonical shortcut string like "Ctrl+Shift+K" or "F10".
 * Returns null if only a modifier key is pressed.
 */
export function formatKeyEventToCombo(e: KeyboardEvent): string | null {
  const key = e.key;
  if (key === 'Control' || key === 'Shift' || key === 'Alt' || key === 'Meta') {
    return null;
  }
  const parts: string[] = [];
  if (e.ctrlKey || e.metaKey) parts.push('Ctrl');
  if (e.altKey) parts.push('Alt');
  if (e.shiftKey) parts.push('Shift');
  parts.push(normalizeKeyName(key, e.code || ''));
  return parts.join('+');
}

/**
 * Checks whether a KeyboardEvent matches a canonical shortcut string (e.g. "Ctrl+Shift+P").
 */
export function matchesShortcutCombo(e: KeyboardEvent, combo: string): boolean {
  if (!combo) return false;
  const pressed = formatKeyEventToCombo(e);
  if (!pressed) return false;
  const norm = (s: string) =>
    s
      .split('+')
      .map((p) => (p === '+' ? '=' : p.trim().toLowerCase()))
      .join('+');
  return norm(pressed) === norm(combo);
}

/**
 * Returns another ShortcutDefinition that currently uses the given combo (if any).
 */
export function findShortcutConflict(
  targetId: string,
  combo: string,
  customMap: CustomShortcutMap
): ShortcutDefinition | null {
  if (!combo) return null;
  const targetNorm = combo.trim().toLowerCase();
  for (const def of DEFAULT_SHORTCUTS) {
    if (def.id === targetId) continue;
    const eff = getEffectiveShortcut(def.id, customMap);
    if (eff && eff.trim().toLowerCase() === targetNorm) {
      return def;
    }
  }
  return null;
}
