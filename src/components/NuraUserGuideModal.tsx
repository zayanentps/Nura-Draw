import React, { useEffect, useMemo, useState } from 'react';
import {
  X,
  Search,
  BookOpen,
  LayoutDashboard,
  FolderOpen,
  Files,
  Wrench,
  Spline,
  Type,
  Layers,
  Palette,
  Sparkles,
  Magnet,
  PanelRight,
  Zap,
  Box,
  Keyboard,
  Printer,
  ChevronRight,
  Lightbulb,
  Info,
  Sliders,
} from 'lucide-react';
import { ThemeMode } from '../types';
import {
  CustomShortcutMap,
  DEFAULT_SHORTCUTS,
  SHORTCUT_CATEGORIES,
  getEffectiveShortcut,
  isShortcutCustomized,
} from '../utils/shortcutsEngine';

export type GuideSectionId =
  | 'getting_started'
  | 'files_export'
  | 'pages_spreads'
  | 'toolbox'
  | 'curves_shaping'
  | 'text_curves'
  | 'objects_align'
  | 'color_fills'
  | 'effects_adjust'
  | 'snapping_guides'
  | 'dockers'
  | 'macros'
  | 'parametric_3d'
  | 'settings_shortcuts';

interface NuraUserGuideModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialSection?: GuideSectionId;
  theme: ThemeMode;
  customShortcuts?: CustomShortcutMap;
  onOpenShortcutSettings?: () => void;
}

interface GuideBlock {
  heading: string;
  body?: string;
  steps?: string[];
  bullets?: { label: string; detail: string; key?: string }[];
  tip?: string;
  note?: string;
}

interface GuideSection {
  id: GuideSectionId;
  title: string;
  subtitle: string;
  icon: React.ReactNode;
  badge?: string;
  intro: string;
  blocks: GuideBlock[];
}

const GUIDE_SECTIONS: GuideSection[] = [
  {
    id: 'getting_started',
    title: 'Getting Started & Workspace',
    subtitle: 'Interface layout, navigation, themes, and project timer',
    icon: <LayoutDashboard className="w-4 h-4" />,
    intro:
      'NuraDraw is a precision vector graphics, page layout, and 3D modeling studio built for fast sign-making, print design, packaging, and illustration workflows. Everything is arranged around a familiar multi-bar workspace so you can move seamlessly from sketch to print-ready output.',
    blocks: [
      {
        heading: 'Main Interface Areas',
        bullets: [
          { label: 'Title Bar & Document Tabs', detail: 'Displays the active file name, unsaved indicator (*), and open document tabs so you can work on multiple projects at once.' },
          { label: 'Menu Bar', detail: 'Top menus include File, Edit, View, Layout, Object, Text, Bitmap, Effects, Tools, Window, Macros, Parametric & Constraints, 3D Modeling, and Help.' },
          { label: 'Standard Command Bar', detail: 'Quick icons for New, Open, Save, Cloud Open/Save, Print, Undo/Redo, Clipboard, Zoom, Grid, Rulers, and AI Generate.' },
          { label: 'Contextual Property Bar', detail: 'Updates automatically based on the active tool or selected object — showing coordinates, dimensions, corner radius, font settings, curve node actions, or 3D tools.' },
          { label: 'Left Toolbox', detail: 'All drawing, editing, shaping, text, dimension, effect, transparency, eyedropper, and fill tools organized into grouped flyouts.' },
          { label: 'Canvas & Rulers', detail: 'Center workspace with infinite pan/zoom, horizontal and vertical rulers, page shadows, bleed boundaries, and multi-page spread display.' },
          { label: 'Right Dockers Sidebar', detail: 'Collapsible tool panels (Properties, Objects, Pages, Find & Replace, Align, Text, Color, Hints, and more) with a [+] button to add or restore any docker.' },
          { label: 'Color Palette & Status Bar', detail: 'Right-edge swatches and bottom Document Palette for instant fill/outline coloring, plus live cursor coordinates, zoom level, snap indicators, and object info.' },
        ],
      },
      {
        heading: 'Theme & Project Timer',
        bullets: [
          { label: 'Light & Dark Mode', detail: 'Switch themes anytime from the top toolbar or inside Options & Settings → Appearance. You can also customize the outer workspace background color.' },
          { label: 'Built-in Project Timer', detail: 'Click the timer chip on the top right of the menu bar to Start, Pause, Stop, Reset, or auto-track active session time per document.' },
          { label: 'Real-Time Collaboration', detail: 'Switch rooms, edit your display name, and collaborate live with connected teammates via the collaboration panel and Comments docker.' },
        ],
      },
      {
        heading: 'Quick Navigation Essentials',
        steps: [
          'Press Spacebar or select Pan Hand Tool (H) to drag across the canvas.',
          'Hold Ctrl + Mouse Wheel (or press Ctrl+= / Ctrl+-) to zoom smoothly from 1% up to 409,600%.',
          'Press F4 to fit all objects on screen, Shift+F4 or Ctrl+Shift+E to fit the active page, and Ctrl+Alt+0 for 100% Actual Size.',
          'Press F9 to toggle a clean Full-Screen Preview of your design without toolbars.',
        ],
        tip: 'Press F1 at any time to open the quick contextual Hints Docker on the right side — it automatically explains whichever tool you currently have selected.',
      },
    ],
  },
  {
    id: 'files_export',
    title: 'Files, Import, Export & Print',
    subtitle: 'Native .ndr files, PDF/SVG/DWG/PNG export, Print Merge',
    icon: <FolderOpen className="w-4 h-4" />,
    intro:
      'NuraDraw supports full project preservation with its native .ndr format alongside industry-standard vector, CAD, raster, and print formats.',
    blocks: [
      {
        heading: 'Creating, Opening & Saving Projects',
        bullets: [
          { label: 'New Document', detail: 'Start a blank project with custom page size, units, orientation, and color settings.', key: 'Ctrl+N' },
          { label: 'New from Template', detail: 'Launch ready-made layouts for flyers, business cards, posters, social media, and packaging.' },
          { label: 'Open Document', detail: 'Open saved .ndr or .json NuraDraw project files, plus supported vector/image formats.', key: 'Ctrl+O' },
          { label: 'Save / Save As', detail: 'Saves all pages, objects, curve data, metadata, palettes, and editable text history.', key: 'Ctrl+S / Ctrl+Shift+S' },
          { label: 'Close Document', detail: 'Closes the active tab and prompts safely if there are unsaved changes.', key: 'Ctrl+W' },
          { label: 'Cloud Open & Save', detail: 'Quick buttons on the standard bar to access cloud-backed project saves and loading.' },
        ],
      },
      {
        heading: 'Importing Assets & PDFs',
        steps: [
          'Press Ctrl+I (or File → Import) to pick SVG, PNG, JPG, WebP, or PDF files.',
          'For multi-page or vector PDFs, the PDF Import modal lets you choose which pages to load and whether to import as editable vectors or crisp images.',
          'After importing, position your cursor to place the object interactively — or press Enter / Space to place it centered on the active page at original size.',
          'Press Esc to cancel pending import placement at any time.',
        ],
      },
      {
        heading: 'Exporting & Publishing',
        bullets: [
          { label: 'Export Dialog', detail: 'Export single pages, selected objects, or full documents to PDF, SVG, PNG, JPG, WebP, DWG, or NDR.', key: 'Ctrl+E' },
          { label: 'Export for Web (PNG)', detail: 'One-click shortcut straight into PNG web-optimized export.', key: 'Ctrl+Alt+Shift+S' },
          { label: 'Publish to PDF', detail: 'Creates print-ready vector PDFs honoring page dimensions, bleed, and crop settings.' },
          { label: 'Batch File Converter', detail: 'Need to convert many files or pages at once? Open Macros → Batch File Converter to export everything into a single ZIP download.' },
        ],
      },
      {
        heading: 'Printing & Print Merge',
        bullets: [
          { label: '6-Tab Print Dialog', detail: 'Configure printer/layout, color separations, prepress marks, scaling, tiling, and page ranges before printing.', key: 'Ctrl+P' },
          { label: 'Print Merge (Variable Data)', detail: 'Use File → Print Merge to load CSV/data lists (names, badges, ticket numbers, addresses), edit fields, merge to a new multi-page document, or print directly.' },
        ],
      },
    ],
  },
  {
    id: 'pages_spreads',
    title: 'Pages & Multipage Spreads',
    subtitle: 'Pages Docker, thumbnails, spread view, and page setup',
    icon: <Files className="w-4 h-4" />,
    intro:
      'Manage brochures, catalogs, decks, and multi-variant designs effortlessly using the Pages Docker and side-by-side Multipage Spread View.',
    blocks: [
      {
        heading: 'Using the Pages Docker',
        bullets: [
          { label: 'Live Page Thumbnails', detail: 'Every page shows an updated thumbnail preview. The active page is highlighted in light blue with bold text.' },
          { label: 'Search Pages', detail: 'Type in the top search bar to quickly filter long multi-page documents by page name or number.' },
          { label: 'Quick Toolbar Actions', detail: 'Use the toolbar icons right below Search to Add New Page, Duplicate Page, toggle Multipage Spread View, or open Page Setup.' },
          { label: 'Insert, Rename & Delete', detail: 'Double-click or use the page menu to rename pages directly, insert pages before/after, duplicate content, or safely remove unused pages.' },
        ],
      },
      {
        heading: 'Multipage Spread View',
        steps: [
          'Click the grid/spread icon inside the Pages Docker (or View menu) to switch between Single Page View and Multipage View.',
          'In Multipage View, all pages appear side-by-side on the canvas with crisp labels above each sheet.',
          'The currently active page is outlined in bright cyan so you always know which page you are editing.',
          'Click any page label or sheet to switch the active page immediately.',
        ],
      },
      {
        heading: 'Page Setup & Units',
        bullets: [
          { label: 'Open Page Setup', detail: 'Press Ctrl+Shift+P or click the gear icon in the Pages Docker to configure size, orientation, units, bleed, and page background.' },
          { label: 'Supported Units', detail: 'Work in inches, millimeters, centimeters, meters, points, picas, or pixels — rulers, coordinates, and dimension tools update automatically.' },
        ],
      },
    ],
  },
  {
    id: 'toolbox',
    title: 'Toolbox — Every Tool Explained',
    subtitle: 'Complete guide to all drawing, editing, and measuring tools',
    icon: <Wrench className="w-4 h-4" />,
    intro:
      'The left Toolbox groups related tools behind small corner flyout arrows. Click and hold (or click the tiny arrow) on any tool icon to reveal all sub-tools in that group.',
    blocks: [
      {
        heading: 'Selection, Shaping & Cropping',
        bullets: [
          { label: 'Pick Tool', detail: 'Select, move, resize, rotate, skew, and snap objects. Shift+Click multi-selects; Alt+Click selects objects behind others.', key: 'P' },
          { label: 'Freehand Pick', detail: 'Draw a freeform lasso around irregularly placed objects to select them together.' },
          { label: 'Shape / Node Tool', detail: 'Edit Bezier curve nodes, handles, segment curvature, rounded rectangle corners, and text character spacing.', key: 'F10' },
          { label: 'Smooth Tool', detail: 'Drag along jagged curves to soften and reduce excess nodes smoothly.' },
          { label: 'Crop Tool', detail: 'Drag a crop box and press Enter (or double-click inside) to trim everything outside the marquee.' },
          { label: 'Knife Tool', detail: 'Drag a line across any shape, curve, text, or image to slice it cleanly into two separate objects.' },
          { label: 'Virtual Segment Delete', detail: 'Hover over any overlapping line/curve segment and click to delete just that portion.' },
          { label: 'Eraser Tool', detail: 'Drag a Round or Square nib across objects to erase interactively. Adjust thickness on the Property Bar.', key: 'Shift+X' },
        ],
      },
      {
        heading: 'Zoom, Pan & Drawing Curves',
        bullets: [
          { label: 'Zoom Tool', detail: 'Click to zoom in, Shift/Alt+Click to zoom out, or drag a rectangle to zoom tightly into an area.', key: 'F2' },
          { label: 'Pan Hand Tool', detail: 'Drag anywhere on the canvas to pan smoothly without disturbing objects.', key: 'H' },
          { label: 'Freehand Tool', detail: 'Sketch natural freehand vector strokes directly with mouse or stylus.', key: 'F5' },
          { label: '2-Point Line', detail: 'Click start point P1, move cursor, and click end point P2. Hold Shift for strict 0°/90° lines.' },
          { label: 'Bézier Tool', detail: 'Click for sharp corner nodes; click and drag to pull smooth cubic Bezier handles.', key: 'Shift+F5' },
          { label: 'Pen Tool', detail: 'Continuous curve drawing with live rubber-band preview of the next segment.' },
          { label: 'B-Spline Tool', detail: 'Draw ultra-smooth organic paths using floating control points with zero sharp kinks.' },
          { label: 'Polyline Tool', detail: 'Chain straight line segments into open or closed polygons. Double-click or Enter to finish.' },
          { label: '3-Point Curve', detail: 'Drag P1 to P2 to define the chord, then move and click P3 to set the arc bend.' },
          { label: 'Artistic Media', detail: 'Apply expressive brush, calligraphic, and variable-width strokes.' },
        ],
      },
      {
        heading: 'Shapes, Text & Tables',
        bullets: [
          { label: 'Rectangle Tool', detail: 'Drag rectangles; hold Ctrl/Shift for squares or Alt to draw from center. Double-click the icon to frame the entire page.', key: 'F6' },
          { label: 'Ellipse & 3-Point Ellipse', detail: 'Draw circles, ovals, pies, and arcs. Hold Ctrl/Shift for perfect circles.', key: 'F7' },
          { label: 'Polygon, Star & Spiral', detail: 'Draw customizable multi-sided polygons (Y), crisp stars, and uniform/logarithmic spirals (A).' },
          { label: 'Text Tool (Artistic & Paragraph)', detail: 'Click once for Artistic headline text; drag a box for wrapped Paragraph text.', key: 'F8' },
          { label: 'Table Tool', detail: 'Create structured grids and editable tables directly on the page.' },
        ],
      },
      {
        heading: 'Dimensions, Callouts & Connectors',
        bullets: [
          { label: 'Parallel Dimension', detail: 'Measure sloped or straight true distance between two snapped points.' },
          { label: 'Horizontal / Vertical Dimension', detail: 'Lock measurements strictly to X or Y axis with crisp extension lines.' },
          { label: 'Angular Dimension', detail: 'Click vertex, first ray, and second ray to display an exact angle arc in degrees.' },
          { label: 'Segment Dimension', detail: 'Hover over any shape edge and click once to auto-place an offset measurement.' },
          { label: '2-Leg Callout', detail: 'Click anchor point, elbow, and shoulder to attach an editable leader label.' },
          { label: 'Straight-Line Connector', detail: 'Draw flow lines and diagram connectors between shapes.' },
        ],
      },
      {
        heading: 'Interactive Effects, Transparency & Fills',
        bullets: [
          { label: 'Interactive Effects Flyout', detail: 'Quick canvas tools for Drop Shadow, Contour, Blend, Distort, Envelope, Extrude, and Block Shadow.' },
          { label: 'Transparency Tool', detail: 'Apply uniform or gradient opacity fades to shapes, groups, and photos.' },
          { label: 'Color Eyedropper', detail: 'Hover any object or bitmap to preview live hex values; click to sample Fill & Stroke.', key: 'I' },
          { label: 'Interactive Fill', detail: 'Create and drag linear/radial fountain fills directly on the object.', key: 'G' },
          { label: 'Smart Fill Tool', detail: 'Click inside any enclosed gap formed by overlapping shapes to flood-fill it as a new independent vector shape.' },
        ],
      },
    ],
  },
  {
    id: 'curves_shaping',
    title: 'Curves, Nodes & Vector Shaping',
    subtitle: 'Convert to curves, node editing, Combine, Break Apart, booleans',
    icon: <Spline className="w-4 h-4" />,
    intro:
      'Turn any rectangle, circle, polygon, line, or text object into pure editable vector paths with full node and Bezier handle control.',
    blocks: [
      {
        heading: 'Convert to Curves & Node Editing',
        steps: [
          'Select any shape or text object and press Ctrl+Q (or click Convert to Curves on the Property Bar / Object menu).',
          'For text objects, NuraDraw vectorizes every letter contour into real editable vector paths (preserving counters/holes automatically) and switches you straight into the Shape Tool (F10) so all nodes appear immediately.',
          'Drag any node to reshape, or drag its control handles to adjust curvature. Use Arrow keys to nudge selected nodes precisely.',
          'Switch node types (Cusp, Smooth, Symmetrical), convert lines to curves or vice versa, add/delete nodes, and open/close subpaths from the Property Bar or Shape Docker.',
        ],
        tip: 'Use the Corners Docker to apply Round, Scallop, or Chamfer corner radii with live numeric precision, and the Join Curves Docker to close open gaps cleanly.',
      },
      {
        heading: 'Combine, Break Apart & Boolean Shaping',
        bullets: [
          { label: 'Combine', detail: 'Merges multiple paths into a single compound object — overlapping inner regions automatically punch transparent cutouts/holes!', key: 'Ctrl+L' },
          { label: 'Break Apart', detail: 'Splits combined curves, compound shapes, or multi-line text into separate independent objects.', key: 'Ctrl+K' },
          { label: 'Weld / Union', detail: 'Fuses selected shapes into one seamless outer silhouette.' },
          { label: 'Trim / Subtract', detail: 'Uses the top shape to cut away a matching area from the shape underneath.' },
          { label: 'Intersect', detail: 'Creates a new shape strictly from the overlapping region of selected objects.' },
          { label: 'Simplify & Boundary', detail: 'Removes hidden overlapping sections or traces a clean single outer outline around a complex group.' },
        ],
      },
    ],
  },
  {
    id: 'text_curves',
    title: 'Text, Curve to Text & Editable Text',
    subtitle: 'Artistic & paragraph text, Curve to Text, Make Text Editable',
    icon: <Type className="w-4 h-4" />,
    intro:
      'NuraDraw gives you full typographic control including curved logos, badges, multi-line frames, glyphs, and lossless round-trip conversion between editable text and vector curves.',
    blocks: [
      {
        heading: 'Formatting & Typography',
        bullets: [
          { label: 'Inline Editing', detail: 'Double-click any text object to type directly on canvas. Select specific words to apply mixed styling.' },
          { label: 'Quick Formatting', detail: 'Bold (Ctrl+B), Italic (Ctrl+I), Underline (Ctrl+U), Strikethrough (Ctrl+Shift+K), and Font Size step (Ctrl+Shift+> / Ctrl+Shift+<).' },
          { label: 'Convert Paragraph ↔ Artistic', detail: 'Toggle between single-flow Artistic text and wrapped Paragraph text frames.', key: 'Ctrl+F8' },
          { label: 'Align to Baseline', detail: 'Aligns selected text neatly to a shared horizontal baseline.', key: 'Alt+F12' },
          { label: 'Edit Text Dialog', detail: 'Open a clean full-text editor window for long copy.', key: 'Ctrl+Shift+T' },
          { label: 'Glyphs & Font Sampler Dockers', detail: 'Browse special symbols, accented characters, and compare fonts side-by-side in the right sidebar.' },
        ],
      },
      {
        heading: 'Curve to Text (Fit Text to Path)',
        steps: [
          'Select any text object and open Text → Curve to Text (or click the Curve to Text button on the Text Property Bar or Text Properties Docker).',
          'Choose a built-in shape preset right away — Arch, Smile, Wave, or Circle — and drag the Bend slider from -100% to +100% with live preview.',
          'Or choose Pick Canvas Path... to click any freehand curve, ellipse, circle, or Bezier line on your canvas and wrap the text directly along its contour.',
          'Fine-tune orientation, offset distance, and placement, then apply. You can still edit the wording or bend later!',
        ],
      },
      {
        heading: 'Convert to Curves & Make Text Editable',
        bullets: [
          { label: 'Convert Text to Curves', detail: 'Press Ctrl+Q to turn text or curved text into pure editable vector letter paths. NuraDraw automatically preserves the original text metadata inside the curve and activates node editing immediately.', key: 'Ctrl+Q' },
          { label: 'Make Text Editable / Edit as Text', detail: 'Have static text, a Curve-to-Text group, or a curve previously converted from text? Click Text → Make Text Editable, Text Properties Docker → Make Text Editable, or Edit as Text on the Curve Property Bar to turn it straight back into live editable text!' },
        ],
        note: 'Converted text remembers its original wording, font, size, color, and alignment so you can switch back and forth freely during design revisions.',
      },
    ],
  },
  {
    id: 'objects_align',
    title: 'Objects, Align, Distribute & Grouping',
    subtitle: 'Layers, groups, PowerClip, Symmetry, Find & Replace Docker',
    icon: <Layers className="w-4 h-4" />,
    intro:
      'Keep complex artwork neatly structured with groups, layers, non-destructive PowerClip frames, live Symmetry mirrors, and instant Find & Replace.',
    blocks: [
      {
        heading: 'Grouping, Layers & Editing Inside Groups',
        bullets: [
          { label: 'Group / Ungroup', detail: 'Bundle multiple objects into one unit (Ctrl+G) or release them (Ctrl+U). Use Ungroup All for nested groups.', key: 'Ctrl+G / Ctrl+U' },
          { label: 'Group Editing Mode', detail: 'Enter a group to move, color, or reshape individual objects inside without ungrouping. Press Esc to exit cleanly.' },
          { label: 'Objects Docker', detail: 'View stacking order, drag to reorder layers, toggle visibility/lock, and jump directly to buried items.' },
          { label: 'Object Properties Docker', detail: 'Inspect and adjust fill, outline, transparency, size, and object attributes.', key: 'Alt+Enter' },
        ],
      },
      {
        heading: 'Align, Distribute & Transform',
        bullets: [
          { label: 'Single-Key Alignment', detail: 'With objects selected: L (Left), R (Right), T (Top), B (Bottom), C (Center Horizontally), E (Center Vertically).' },
          { label: 'Distribute & Equal Spacing', detail: 'Alt+L / R / T / B / C / E distribute edges/centers; Alt+H / Alt+V distribute equal spacing horizontally or vertically.' },
          { label: 'Transform & Coordinates Dockers', detail: 'Apply exact numeric position, rotation, scale, skew, and mirror copies anchored to any of the 9 reference points.', key: 'Alt+F7' },
          { label: 'Duplicate & Step and Repeat', detail: 'Ctrl+D smart-duplicates using your last offset. Ctrl+Shift+D opens Step and Repeat for exact grid/row arrays.' },
          { label: 'Repeat Last Action', detail: 'Re-apply your most recent move, scale, or transform step onto the current selection.', key: 'Ctrl+R' },
        ],
      },
      {
        heading: 'PowerClip, Symmetry & Find and Replace',
        bullets: [
          { label: 'PowerClip', detail: 'Place photos, patterns, or complex artwork inside any vector container shape non-destructively. Edit or extract contents anytime.' },
          { label: 'Live Symmetry', detail: 'Create mirrored logos, mandalas, and seamless patterns in real time. Finish editing with Esc.', key: 'Alt+S' },
          { label: 'Find and Replace Docker', detail: 'Press Ctrl+F to open the right-side Find and Replace Docker (theme-matched, non-blocking). Search and replace text across the document or swap Fill/Outline colors in bulk!', key: 'Ctrl+F' },
        ],
      },
    ],
  },
  {
    id: 'color_fills',
    title: 'Color, Fills, Outlines & Styles',
    subtitle: 'Swatches, Fountain Fills, Outline Pen, Palettes, CMYK',
    icon: <Palette className="w-4 h-4" />,
    intro:
      'Control solid colors, gradients, print-ready outlines, CMYK separations, and reusable document styles with single clicks and dedicated dialogs.',
    blocks: [
      {
        heading: 'Quick Color Controls',
        bullets: [
          { label: 'Left & Right Click on Swatches', detail: 'Left-click any swatch in the Color Palette to set Fill; right-click to set Outline stroke color.' },
          { label: 'Swap Fill / Outline', detail: 'Instantly swap an object’s fill and outline colors with one key.', key: 'X' },
          { label: 'Fountain Fill Dialog', detail: 'Build multi-stop linear, radial, conical, or rectangular gradients with custom angle and midpoint.', key: 'F11' },
          { label: 'Outline Color & Width Dialog', detail: 'Set exact stroke width (pt/mm/px), dash patterns, line caps, corners, and arrowheads.', key: 'F12' },
          { label: 'Interactive Fill Tool', detail: 'Drag gradient handles directly across the selected shape on canvas.', key: 'G' },
        ],
      },
      {
        heading: 'Palettes, Styles & Color Separation',
        bullets: [
          { label: 'Document Palette Bar', detail: 'Automatically tracks colors used in your open document along the bottom edge for fast reuse.' },
          { label: 'Palette Editor', detail: 'Add, edit, rename, organize, and save custom brand color palettes.' },
          { label: 'Color & Object Styles Dockers', detail: 'Link shared fills, outlines, and typography across multiple objects so updating one style refreshes everything.', key: 'Ctrl+F6 / Ctrl+F5' },
          { label: 'CMYK Plate Separation', detail: 'Inspect Cyan, Magenta, Yellow, and Black separation plates when preparing screen-print or offset files.' },
        ],
      },
    ],
  },
  {
    id: 'effects_adjust',
    title: 'Effects, Adjustments & Bitmaps',
    subtitle: 'Shadows, contours, blends, warps, lens, and photo color tuning',
    icon: <Sparkles className="w-4 h-4" />,
    intro:
      'Enhance vector illustrations, signage, and imported photos using NuraDraw’s built-in vector effects and non-destructive adjustment controls inside the Properties Docker.',
    blocks: [
      {
        heading: 'Vector Effects',
        bullets: [
          { label: 'Drop Shadow', detail: 'Soft feathered shadows with configurable offset, blur, opacity, and color.' },
          { label: 'Block Shadow', detail: 'Crisp solid-color vector shadows tailored for vinyl cutting, signage, and screen printing.' },
          { label: 'Contour', detail: 'Add concentric inner or outer offset rings with custom step count and color progression.', key: 'Ctrl+F9' },
          { label: 'Blend', detail: 'Morph smoothly between shapes with customizable intermediate steps.' },
          { label: 'Distort', detail: 'Apply Push & Pull, Zipper, or Twister distortions to vector objects.' },
          { label: 'Envelope', detail: 'Warp text or artwork into Arc, Bulge, or Perspective Skew shapes.', key: 'Ctrl+F7' },
          { label: 'Extrude', detail: 'Project 2D text or graphics into isometric 3D depth faces right on the 2D canvas.' },
          { label: 'Lens Effect', detail: 'Apply optical effects such as magnify, brighten, tint, or invert through a shape.', key: 'Alt+F3' },
          { label: 'Metallic Effects', detail: 'Give logos and badges realistic brushed gold, chrome, silver, or copper finishes.' },
        ],
      },
      {
        heading: 'Bitmap & Color Adjustments',
        bullets: [
          { label: 'Brightness / Contrast / Light', detail: 'Quickly balance exposure and contrast on selected objects or images.', key: 'Ctrl+Shift+B' },
          { label: 'Hue / Saturation / Lightness', detail: 'Shift color tone, saturation, and brightness smoothly.', key: 'Ctrl+Shift+U' },
          { label: 'Color Balance', detail: 'Fine-tune Cyan/Red, Magenta/Green, and Yellow/Blue balance.', key: 'Ctrl+Shift+K' },
          { label: 'Convert to Bitmap / Rasterize', detail: 'Flatten vector artwork with effects into crisp high-DPI raster images directly from the Bitmap menu.' },
        ],
      },
    ],
  },
  {
    id: 'snapping_guides',
    title: 'Snapping, Grids, Guides & Dimensions',
    subtitle: 'Magnetic OSNAP engine, Ortho mode, Rulers, and Nudge distance',
    icon: <Magnet className="w-4 h-4" />,
    intro:
      'NuraDraw features a precision magnetic snapping engine designed for both graphic design and technical CAD-like drafting.',
    blocks: [
      {
        heading: 'How the Snapping Engine Works',
        bullets: [
          { label: 'Master Snap Toggle', detail: 'Quickly enable or disable all snapping temporarily when dragging freely.', key: 'Alt+Q' },
          { label: 'Snap to Objects (OSNAP)', detail: 'Locks cursor and dragged nodes directly onto object corners, midpoints, centers, and intersections with live visual snap indicators.', key: 'Alt+Z' },
          { label: 'Snap to Document Grid', detail: 'Aligns drawing and movement cleanly to your configured grid spacing.', key: 'Alt+Y' },
          { label: 'Dynamic Guides', detail: 'Displays smart dashed alignment projections at 0°, 45°, 90°, and extension angles while drawing.', key: 'Alt+Shift+D' },
          { label: 'Alignment Guides', detail: 'Smart spacing and edge-match guides flash as you move objects near neighbors.', key: 'Alt+Shift+A' },
          { label: 'Ortho Mode', detail: 'Locks lines and drags strictly to horizontal/vertical (0° / 90°) directions.', key: 'Shift+F8 / Alt+F8' },
          { label: 'Toggle Rulers', detail: 'Show or hide top and left measurement rulers.', key: 'Alt+Shift+R' },
        ],
      },
      {
        heading: 'Precision Nudging with Arrow Keys',
        steps: [
          'Configure your base Nudge Distance inside Options & Settings → Document (default 0.1 mm).',
          'Select any object or curve node and press Arrow Keys to move by 1× Nudge Distance.',
          'Hold Shift + Arrow Keys to Super Nudge (2× distance).',
          'Hold Ctrl + Arrow Keys to Micro Nudge (0.5× distance).',
        ],
        tip: 'When dragging an object with Pick Tool, grab it directly by a corner, midpoint, or center point — NuraDraw uses that exact point as the magnetic snap anchor!',
      },
    ],
  },
  {
    id: 'dockers',
    title: 'Dockers Reference',
    subtitle: 'Customize your right-side sidebar panels',
    icon: <PanelRight className="w-4 h-4" />,
    intro:
      'Dockers keep specialized tools tucked neatly on the right edge without cluttering your canvas. Open, pin, collapse, or reset dockers from the Window menu or the [+] button in the sidebar tab strip.',
    blocks: [
      {
        heading: 'All Available Dockers',
        bullets: [
          { label: 'Essentials', detail: 'Hints (F1), Properties (Alt+Enter), Objects, AI Generate, Pages, Find and Replace (Ctrl+F), and Comments.' },
          { label: 'Object & Transform', detail: 'Transform (Alt+F7), Align & Distribute (Ctrl+Shift+A), Coordinates, Fit to Path, Object Data, Object Styles (Ctrl+F5), and Symbols (Ctrl+F3).' },
          { label: 'Shape & Curves', detail: 'Shape, Corners, and Join Curves dockers for surgical Bezier adjustments.' },
          { label: 'Text', detail: 'Text Properties (Ctrl+T), Font Sampler, and Glyphs (Ctrl+F11).' },
          { label: 'Color & Effects', detail: 'Effects, Color, Palettes, and Color Styles (Ctrl+F6).' },
          { label: 'Assets & 3D', detail: 'Assets, Tray, 3D Tray (send 2D shapes directly into the 3D Modeling workspace), and Links and Rollovers.' },
        ],
      },
    ],
  },
  {
    id: 'macros',
    title: 'Macros & Automation',
    subtitle: 'Calendar Wizard, Batch Converter, Numbering, Scripts & Cleanup',
    icon: <Zap className="w-4 h-4" />,
    intro:
      'Located right after the Window tab, the Macros menu automates repetitive production work — from full-year calendars and ticket numbering to batch file conversion and custom JavaScript scripts.',
    blocks: [
      {
        heading: 'Built-In Wizards & Productivity Macros',
        bullets: [
          { label: 'Calendar Wizard', detail: 'Generates live-previewed Monthly, Full Year (4×3), Month+Notes, or Compact Card calendars directly as editable vector layouts on your page.' },
          { label: 'Batch File Converter', detail: 'Convert multiple files or pages into PNG, JPG, WebP, SVG, PDF, or NDR and download everything packaged in a single ZIP file.' },
          { label: 'Ticket / Numbering Generator', detail: 'Creates sequential serial numbers, vouchers, coupons, or event tickets with custom prefix, suffix, padding, and layout.' },
          { label: 'Color Palette Swatch Sheet', detail: 'Auto-builds a neat labeled swatch sheet showing all document/brand colors with hex/CMYK info.' },
          { label: 'Grid & Guide Generator', detail: 'Places accurate rows, columns, margins, and gutter guide layouts on the page in one click.' },
          { label: 'Random Filler & QR Code Generator', detail: 'Quick links to generate vector QR codes or populate randomized placeholder designs.' },
        ],
      },
      {
        heading: 'Recording, Scripts & Cleanup Utilities',
        bullets: [
          { label: 'Run Macro...', detail: 'Launch the Macro runner dialog to pick and execute any built-in macro quickly.', key: 'Alt+F8' },
          { label: 'Record Macro / Stop Recording', detail: 'Capture sequences of canvas actions so you can replay repetitive steps.' },
          { label: 'Macro Script Editor (JS)', detail: 'Write and execute custom JavaScript automation scripts against the active document.' },
          { label: 'One-Click Cleanup', detail: 'Run Convert All Text to Curves or Remove Hidden Objects to prep final files for print houses or plotters.' },
        ],
      },
    ],
  },
  {
    id: 'parametric_3d',
    title: 'Parametric Constraints & 3D Modeling',
    subtitle: 'Engineering constraints, multi-viewport 3D studio & 3D Tray',
    icon: <Box className="w-4 h-4" />,
    intro:
      'Beyond 2D illustration, NuraDraw includes both Parametric & Constraints drafting tools and an integrated 3D Modeling workspace so you can extrude logos, mock up packaging, and visualize solid geometry without leaving the app.',
    blocks: [
      {
        heading: 'Parametric & Constraints',
        bullets: [
          { label: 'Geometric Constraints', detail: 'Lock relationships such as Horizontal, Vertical, Parallel, Perpendicular, Coincident, Tangent, Equal Length, and Concentric.' },
          { label: 'Dimensional Constraints', detail: 'Drive object sizes, distances, and angles with live numeric constraints that update geometry cleanly.' },
        ],
      },
      {
        heading: 'Using the 3D Modeling Workspace',
        steps: [
          'Open the 3D Modeling tab from the top Menu Bar anytime (even after closing it — simply click 3D Modeling again in the top bar or via the 3D Tray docker).',
          'Send 2D vector logos, text, or images into 3D using the 3D Tray docker on the right sidebar.',
          'Use the left-side vertical icon toolbar for instant Undo, Redo, Zoom In, Zoom Out, Pan, Delete, Copy, and Paste inside the 3D viewport.',
          'Switch between multi-viewport layouts (Top, Front, Right, Perspective) and apply PBR material presets (gold, chrome, glass, plastic, wood, and more).',
          'Sculpt and refine geometry with Extrude, CSG Boolean/negative cuts, Inset, bevels, and mesh editing tools.',
          'Close or switch out of the 3D Modeling tab anytime to return right back to your 2D canvas without losing your work.',
        ],
      },
    ],
  },
  {
    id: 'settings_shortcuts',
    title: 'Options, Settings & Short Keys',
    subtitle: 'Customize preferences and record your own keyboard shortcuts',
    icon: <Keyboard className="w-4 h-4" />,
    intro:
      'Open Options & Settings (Ctrl+J) to configure Appearance, Document defaults, Collaboration, AI settings, and fully customizable Short Keys.',
    blocks: [
      {
        heading: 'Settings Tabs Overview',
        bullets: [
          { label: 'Appearance', detail: 'Switch Light/Dark theme and choose your outer workspace canvas background color.' },
          { label: 'Document', detail: 'Set default page size, units, grid spacing, and nudge distance.' },
          { label: 'Collaboration', detail: 'Update your display name and real-time room preferences.' },
          { label: 'AI', detail: 'Optional browser-stored key settings for AI Generate features.' },
          { label: 'Short Keys', detail: 'Search and filter every app shortcut, click any row to record a new key combo, clear with Backspace/Delete, handle conflicts cleanly, and Reset individual rows or Reset All. Saves automatically in your browser!' },
        ],
      },
    ],
  },
];

export const NuraUserGuideModal: React.FC<NuraUserGuideModalProps> = ({
  isOpen,
  onClose,
  initialSection = 'getting_started',
  theme,
  customShortcuts = {},
  onOpenShortcutSettings,
}) => {
  const isDark = theme === 'dark';
  const [activeSectionId, setActiveSectionId] = useState<GuideSectionId>(initialSection);
  const [searchQuery, setSearchQuery] = useState('');
  const [shortcutFilter, setShortcutFilter] = useState('');

  useEffect(() => {
    if (isOpen) {
      setActiveSectionId(initialSection);
    }
  }, [isOpen, initialSection]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [isOpen, onClose]);

  const filteredSections = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return GUIDE_SECTIONS;
    return GUIDE_SECTIONS.filter((sec) => {
      if (sec.title.toLowerCase().includes(q) || sec.subtitle.toLowerCase().includes(q) || sec.intro.toLowerCase().includes(q)) {
        return true;
      }
      for (const b of sec.blocks) {
        if (b.heading.toLowerCase().includes(q)) return true;
        if (b.body?.toLowerCase().includes(q)) return true;
        if (b.tip?.toLowerCase().includes(q)) return true;
        if (b.note?.toLowerCase().includes(q)) return true;
        if (b.steps?.some((s) => s.toLowerCase().includes(q))) return true;
        if (b.bullets?.some((it) => it.label.toLowerCase().includes(q) || it.detail.toLowerCase().includes(q) || it.key?.toLowerCase().includes(q))) {
          return true;
        }
      }
      if (sec.id === 'settings_shortcuts') {
        return DEFAULT_SHORTCUTS.some(
          (s) =>
            s.label.toLowerCase().includes(q) ||
            s.category.toLowerCase().includes(q) ||
            getEffectiveShortcut(s.id, customShortcuts).toLowerCase().includes(q)
        );
      }
      return false;
    });
  }, [searchQuery, customShortcuts]);

  const currentSection = useMemo(() => {
    const found = filteredSections.find((s) => s.id === activeSectionId);
    return found || filteredSections[0] || GUIDE_SECTIONS[0];
  }, [filteredSections, activeSectionId]);

  const currentSectionIndex = GUIDE_SECTIONS.findIndex((s) => s.id === currentSection.id);
  const prevSection = currentSectionIndex > 0 ? GUIDE_SECTIONS[currentSectionIndex - 1] : null;
  const nextSection = currentSectionIndex < GUIDE_SECTIONS.length - 1 ? GUIDE_SECTIONS[currentSectionIndex + 1] : null;

  const groupedShortcuts = useMemo(() => {
    const q = (shortcutFilter || searchQuery).trim().toLowerCase();
    return SHORTCUT_CATEGORIES.map((category) => {
      const items = DEFAULT_SHORTCUTS.filter((s) => {
        if (s.category !== category) return false;
        if (!q) return true;
        const eff = getEffectiveShortcut(s.id, customShortcuts);
        return (
          s.label.toLowerCase().includes(q) ||
          s.category.toLowerCase().includes(q) ||
          eff.toLowerCase().includes(q)
        );
      });
      return { category, items };
    }).filter((g) => g.items.length > 0);
  }, [shortcutFilter, searchQuery, customShortcuts]);

  if (!isOpen) return null;

  const shellCls = isDark
    ? 'bg-[#3d4046] border-[#646870] text-zinc-100'
    : 'bg-white border-zinc-300 text-zinc-900';
  const headerCls = isDark
    ? 'bg-[#33363b] border-[#595d65] text-zinc-100'
    : 'bg-[#f1f3f6] border-zinc-200 text-zinc-900';
  const sidebarCls = isDark
    ? 'bg-[#35383e] border-[#595d65]'
    : 'bg-[#f8f9fb] border-zinc-200';
  const cardCls = isDark
    ? 'bg-[#464950] border-[#5e626a]'
    : 'bg-zinc-50 border-zinc-200';
  const mutedText = isDark ? 'text-zinc-300' : 'text-zinc-600';
  const subtleText = isDark ? 'text-zinc-400' : 'text-zinc-500';
  const keyBadgeCls = isDark
    ? 'bg-[#2c2f34] border-[#646870] text-sky-300'
    : 'bg-white border-zinc-300 text-sky-700';

  return (
    <div
      className="fixed inset-0 z-[100] bg-black/45 flex items-center justify-center p-3 sm:p-5 select-text print:static print:bg-white print:p-0"
      onClick={onClose}
    >
      <div
        className={`w-[1080px] max-w-[97vw] h-[86vh] max-h-[820px] rounded-md border shadow-2xl flex flex-col overflow-hidden print:h-auto print:max-h-none print:w-full print:shadow-none ${shellCls}`}
        onClick={(e) => e.stopPropagation()}
        style={{ fontFamily: 'Segoe UI, Tahoma, sans-serif' }}
      >
        {/* Header */}
        <div className={`h-12 px-4 border-b flex items-center justify-between gap-3 shrink-0 print:hidden ${headerCls}`}>
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-7 h-7 rounded bg-[#0078d7] text-white flex items-center justify-center shrink-0">
              <BookOpen className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-semibold leading-tight truncate">NuraDraw Complete User Guide</h2>
              <p className={`text-[11px] leading-tight truncate ${subtleText}`}>
                Full documentation for every tool, docker, effect, macro, 3D feature &amp; shortcut
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div className="relative hidden sm:block">
              <Search className={`w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 ${subtleText}`} />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search guide..."
                className={`pl-8 pr-7 py-1 text-xs rounded border w-56 outline-none transition ${
                  isDark
                    ? 'bg-[#2c2f34] border-[#646870] text-zinc-100 placeholder:text-zinc-400 focus:border-sky-400'
                    : 'bg-white border-zinc-300 text-zinc-900 placeholder:text-zinc-400 focus:border-[#0078d7]'
                }`}
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className={`absolute right-2 top-1/2 -translate-y-1/2 text-[11px] hover:opacity-100 opacity-70 cursor-pointer ${subtleText}`}
                  title="Clear search"
                >
                  ✕
                </button>
              )}
            </div>

            {onOpenShortcutSettings && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenShortcutSettings();
                }}
                className={`hidden md:flex items-center gap-1.5 px-2.5 py-1 rounded border text-[11px] font-medium cursor-pointer transition ${
                  isDark
                    ? 'bg-[#464950] border-[#646870] text-zinc-100 hover:bg-[#52565e]'
                    : 'bg-white border-zinc-300 text-zinc-700 hover:bg-zinc-100'
                }`}
                title="Customize keyboard shortcuts"
              >
                <Sliders className="w-3.5 h-3.5 text-sky-500" />
                <span>Customize Keys</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => window.print()}
              className={`p-1.5 rounded border cursor-pointer transition ${
                isDark
                  ? 'border-[#646870] text-zinc-200 hover:bg-[#4e5157]'
                  : 'border-zinc-300 text-zinc-600 hover:bg-zinc-200'
              }`}
              title="Print current guide"
            >
              <Printer className="w-3.5 h-3.5" />
            </button>

            <button
              type="button"
              onClick={onClose}
              className={`p-1.5 rounded cursor-pointer transition ${
                isDark ? 'text-zinc-300 hover:bg-[#e81123] hover:text-white' : 'text-zinc-600 hover:bg-[#e81123] hover:text-white'
              }`}
              title="Close User Guide (Esc)"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Mobile Search */}
        <div className={`sm:hidden px-3 py-2 border-b ${sidebarCls}`}>
          <div className="relative">
            <Search className={`w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 ${subtleText}`} />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search guide..."
              className={`w-full pl-8 pr-3 py-1.5 text-xs rounded border outline-none ${
                isDark
                  ? 'bg-[#2c2f34] border-[#646870] text-zinc-100 placeholder:text-zinc-400'
                  : 'bg-white border-zinc-300 text-zinc-900 placeholder:text-zinc-400'
              }`}
            />
          </div>
        </div>

        {/* Main Body: Table of Contents + Reading Pane */}
        <div className="flex-1 flex min-h-0 overflow-hidden">
          {/* Sidebar Table of Contents */}
          <aside className={`w-64 shrink-0 border-r overflow-y-auto py-2 px-2 space-y-0.5 print:hidden ${sidebarCls}`}>
            <div className={`px-2 py-1 text-[10.5px] font-semibold uppercase tracking-wider ${subtleText}`}>
              Chapters ({filteredSections.length})
            </div>

            {filteredSections.length === 0 ? (
              <div className={`px-2.5 py-6 text-center text-xs ${subtleText}`}>
                No chapters match &ldquo;{searchQuery}&rdquo;.
              </div>
            ) : (
              filteredSections.map((sec, idx) => {
                const isActive = currentSection.id === sec.id;
                return (
                  <button
                    key={sec.id}
                    type="button"
                    onClick={() => setActiveSectionId(sec.id)}
                    className={`w-full text-left px-2.5 py-2 rounded flex items-center gap-2.5 text-xs transition cursor-pointer ${
                      isActive
                        ? 'bg-[#0078d7] text-white font-medium shadow-xs'
                        : isDark
                        ? 'text-zinc-200 hover:bg-[#464950]'
                        : 'text-zinc-700 hover:bg-zinc-200/80'
                    }`}
                  >
                    <span className={`shrink-0 ${isActive ? 'text-white' : 'text-sky-500'}`}>{sec.icon}</span>
                    <span className="truncate flex-1">{idx + 1}. {sec.title}</span>
                    {isActive && <ChevronRight className="w-3.5 h-3.5 shrink-0 opacity-90" />}
                  </button>
                );
              })
            )}
          </aside>

          {/* Content Reading Pane */}
          <main className="flex-1 overflow-y-auto px-6 py-5 sm:px-8 sm:py-6 space-y-6">
            {/* Chapter Header */}
            <div className={`pb-4 border-b ${isDark ? 'border-[#5e626a]' : 'border-zinc-200'}`}>
              <div className="flex items-center gap-2 text-sky-500 text-xs font-semibold uppercase tracking-wider mb-1">
                {currentSection.icon}
                <span>Chapter {currentSectionIndex + 1} of {GUIDE_SECTIONS.length}</span>
              </div>
              <h1 className="text-xl font-bold tracking-tight">{currentSection.title}</h1>
              <p className={`text-xs mt-1 ${subtleText}`}>{currentSection.subtitle}</p>
              <p className={`text-[13px] leading-relaxed mt-3 ${mutedText}`}>{currentSection.intro}</p>
            </div>

            {/* Chapter Content Blocks */}
            {currentSection.blocks.map((block, bIdx) => (
              <section key={bIdx} className="space-y-2.5">
                <h3 className="text-sm font-semibold flex items-center gap-2">
                  <span className="w-1.5 h-4 rounded-xs bg-[#0078d7] inline-block shrink-0" />
                  <span>{block.heading}</span>
                </h3>

                {block.body && (
                  <p className={`text-[13px] leading-relaxed ${mutedText}`}>{block.body}</p>
                )}

                {block.steps && (
                  <ol className="space-y-2 pl-1">
                    {block.steps.map((step, sIdx) => (
                      <li
                        key={sIdx}
                        className={`flex items-start gap-2.5 p-2.5 rounded border text-[12.5px] leading-relaxed ${cardCls}`}
                      >
                        <span className="w-5 h-5 rounded-full bg-[#0078d7]/15 text-sky-600 dark:text-sky-300 font-semibold text-[11px] flex items-center justify-center shrink-0 mt-0.5">
                          {sIdx + 1}
                        </span>
                        <span className={mutedText}>{step}</span>
                      </li>
                    ))}
                  </ol>
                )}

                {block.bullets && (
                  <div className="grid grid-cols-1 gap-1.5">
                    {block.bullets.map((item, iIdx) => (
                      <div
                        key={iIdx}
                        className={`px-3 py-2 rounded border text-[12.5px] leading-relaxed flex flex-col sm:flex-row sm:items-start sm:justify-between gap-1 sm:gap-3 ${cardCls}`}
                      >
                        <div className="min-w-0">
                          <span className="font-semibold">{item.label}: </span>
                          <span className={mutedText}>{item.detail}</span>
                        </div>
                        {item.key && (
                          <kbd
                            className={`font-mono text-[10.5px] font-semibold px-1.5 py-0.5 rounded border shrink-0 self-start ${keyBadgeCls}`}
                          >
                            {item.key}
                          </kbd>
                        )}
                      </div>
                    ))}
                  </div>
                )}

                {block.tip && (
                  <div
                    className={`flex items-start gap-2.5 px-3 py-2.5 rounded border text-[12.5px] leading-relaxed ${
                      isDark
                        ? 'bg-amber-950/35 border-amber-700/50 text-amber-100'
                        : 'bg-amber-50 border-amber-200 text-amber-900'
                    }`}
                  >
                    <Lightbulb className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
                    <div>
                      <span className="font-semibold">Tip: </span>
                      <span>{block.tip}</span>
                    </div>
                  </div>
                )}

                {block.note && (
                  <div
                    className={`flex items-start gap-2.5 px-3 py-2.5 rounded border text-[12.5px] leading-relaxed ${
                      isDark
                        ? 'bg-sky-950/35 border-sky-700/50 text-sky-100'
                        : 'bg-sky-50 border-sky-200 text-sky-900'
                    }`}
                  >
                    <Info className="w-4 h-4 text-sky-500 shrink-0 mt-0.5" />
                    <div>
                      <span className="font-semibold">Note: </span>
                      <span>{block.note}</span>
                    </div>
                  </div>
                )}
              </section>
            ))}

            {/* Live Searchable Shortcut Table inside the Settings & Short Keys chapter */}
            {currentSection.id === 'settings_shortcuts' && (
              <section className="space-y-3 pt-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold flex items-center gap-2">
                    <span className="w-1.5 h-4 rounded-xs bg-[#0078d7] inline-block shrink-0" />
                    <span>Complete Active Keyboard Shortcuts</span>
                  </h3>
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={shortcutFilter}
                      onChange={(e) => setShortcutFilter(e.target.value)}
                      placeholder="Filter shortcuts..."
                      className={`px-2.5 py-1 text-xs rounded border w-44 outline-none ${
                        isDark
                          ? 'bg-[#2c2f34] border-[#646870] text-zinc-100 placeholder:text-zinc-400'
                          : 'bg-white border-zinc-300 text-zinc-900 placeholder:text-zinc-400'
                      }`}
                    />
                    {onOpenShortcutSettings && (
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onOpenShortcutSettings();
                        }}
                        className="px-2.5 py-1 rounded bg-[#0078d7] hover:bg-[#0069bd] text-white text-xs font-medium cursor-pointer transition"
                      >
                        Customize Short Keys
                      </button>
                    )}
                  </div>
                </div>

                <div className="space-y-4">
                  {groupedShortcuts.map((group) => (
                    <div key={group.category} className={`rounded border overflow-hidden ${cardCls}`}>
                      <div
                        className={`px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wide border-b ${
                          isDark
                            ? 'bg-[#35383e] border-[#5e626a] text-zinc-300'
                            : 'bg-zinc-100 border-zinc-200 text-zinc-600'
                        }`}
                      >
                        {group.category}
                      </div>
                      <div className="grid grid-cols-1 md:grid-cols-2">
                        {group.items.map((item) => {
                          const eff = getEffectiveShortcut(item.id, customShortcuts);
                          const isCustom = isShortcutCustomized(item.id, customShortcuts);
                          return (
                            <div
                              key={item.id}
                              className={`px-3 py-1.5 text-xs flex items-center justify-between gap-2 border-b last:border-b-0 ${
                                isDark ? 'border-[#555961]' : 'border-zinc-200/70'
                              }`}
                            >
                              <span className="truncate flex items-center gap-1.5">
                                <span className="truncate">{item.label}</span>
                                {isCustom && (
                                  <span className="text-[9.5px] px-1 py-px rounded bg-sky-500/20 text-sky-500 font-semibold shrink-0">
                                    Custom
                                  </span>
                                )}
                              </span>
                              <kbd className={`font-mono text-[10.5px] font-semibold px-1.5 py-0.5 rounded border shrink-0 ${keyBadgeCls}`}>
                                {eff || 'Unassigned'}
                              </kbd>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* Chapter Footer Prev / Next Navigation */}
            <div
              className={`pt-4 mt-4 border-t flex items-center justify-between gap-3 print:hidden ${
                isDark ? 'border-[#5e626a]' : 'border-zinc-200'
              }`}
            >
              {prevSection ? (
                <button
                  type="button"
                  onClick={() => setActiveSectionId(prevSection.id)}
                  className={`px-3 py-1.5 rounded border text-xs font-medium cursor-pointer transition ${
                    isDark
                      ? 'bg-[#464950] border-[#646870] text-zinc-100 hover:bg-[#52565e]'
                      : 'bg-zinc-50 border-zinc-300 text-zinc-700 hover:bg-zinc-100'
                  }`}
                >
                  ← {prevSection.title}
                </button>
              ) : (
                <span />
              )}

              {nextSection ? (
                <button
                  type="button"
                  onClick={() => setActiveSectionId(nextSection.id)}
                  className="px-3 py-1.5 rounded bg-[#0078d7] hover:bg-[#0069bd] text-white text-xs font-medium cursor-pointer transition"
                >
                  {nextSection.title} →
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onClose}
                  className="px-3 py-1.5 rounded bg-[#0078d7] hover:bg-[#0069bd] text-white text-xs font-medium cursor-pointer transition"
                >
                  Done Reading
                </button>
              )}
            </div>
          </main>
        </div>
      </div>
    </div>
  );
};
