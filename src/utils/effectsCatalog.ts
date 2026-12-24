export type EffectFieldType =
  | 'slider'
  | 'number'
  | 'seed'
  | 'checkbox'
  | 'radio'
  | 'select'
  | 'color'
  | 'angle'
  | 'center'
  | 'matrix3x3'
  | 'texture_gallery';

export interface EffectSelectOption {
  value: string;
  label: string;
}

export interface EffectParamField {
  key: string;
  label: string;
  type: EffectFieldType;
  min?: number;
  max?: number;
  step?: number;
  suffix?: string;
  options?: EffectSelectOption[];
  gradientBg?: string;
  withEyedropper?: boolean;
  defaultValue: number | boolean | string | number[];
}

export interface EffectSchema {
  id: string;
  label: string;
  category: string;
  fields: EffectParamField[];
  hasCenterPick?: boolean;
}

export type EffectParamValues = Record<string, any> & { enabled: boolean };

const S = (
  key: string,
  label: string,
  defaultValue: number,
  min = 0,
  max = 100,
  step = 1,
  suffix = '',
  gradientBg?: string
): EffectParamField => ({ key, label, type: 'slider', defaultValue, min, max, step, suffix, gradientBg });

const N = (
  key: string,
  label: string,
  defaultValue: number,
  min = 0,
  max = 400,
  step = 1,
  suffix = ''
): EffectParamField => ({ key, label, type: 'number', defaultValue, min, max, step, suffix });

const C = (key: string, label: string, defaultValue = false): EffectParamField => ({
  key,
  label,
  type: 'checkbox',
  defaultValue,
});

const R = (
  key: string,
  label: string,
  defaultValue: string,
  options: EffectSelectOption[]
): EffectParamField => ({ key, label, type: 'radio', defaultValue, options });

const TEX = (key: string, label: string, defaultValue = 'linen'): EffectParamField => ({
  key,
  label,
  type: 'texture_gallery',
  defaultValue,
});

const COL = (
  key: string,
  label: string,
  defaultValue: string,
  withEyedropper = false
): EffectParamField => ({
  key,
  label,
  type: 'color',
  defaultValue,
  withEyedropper,
});

const SEED = (
  key: string,
  label: string,
  defaultValue = 1,
  min = 1,
  max = 999
): EffectParamField => ({ key, label, type: 'seed', defaultValue, min, max });

const ANG = (key: string, label: string, defaultValue = 45): EffectParamField => ({
  key,
  label,
  type: 'angle',
  defaultValue,
  min: 0,
  max: 360,
  suffix: '°',
});

const SEL = (
  key: string,
  label: string,
  defaultValue: string,
  options: [string, string][]
): EffectParamField => ({
  key,
  label,
  type: 'select',
  defaultValue,
  options: options.map(([value, labelText]) => ({ value, label: labelText })),
});

const CENTER = (key = 'center', label = 'Center'): EffectParamField => ({
  key,
  label,
  type: 'center',
  defaultValue: [0.5, 0.5],
});

const MAT3 = (key = 'matrix', label = 'Convolution Matrix (3×3)'): EffectParamField => ({
  key,
  label,
  type: 'matrix3x3',
  defaultValue: [0, -1, 0, -1, 5, -1, 0, -1, 0],
});

export const EFFECT_SCHEMAS: Record<string, EffectSchema> = {
  // ========== 3D EFFECTS: PERSPECTIVE ==========
  perspective: {
    id: 'perspective',
    label: 'Perspective',
    category: '3D Effects',
    fields: [
      SEL('plane', 'Type', 'vertical', [
        ['vertical', 'Vertical'],
        ['horizontal', 'Horizontal'],
      ]),
      S('depth', 'Perspective', 45, -100, 100, 1, '%'),
      S('shear', 'Shear', 0, -60, 60, 1, '%'),
      C('bestFit', 'Auto-fit bounds', true),
    ],
  },

  // ========== ART STROKES (15) ==========
  charcoal: {
    id: 'charcoal',
    label: 'Charcoal',
    category: 'Art Strokes',
    fields: [
      S('size', 'Size', 35, 1, 100),
      S('edge', 'Edge', 55, 1, 100),
      COL('inkColor', 'Charcoal Color', '#1a1a1a'),
      COL('paperColor', 'Paper Color', '#f5f2eb'),
    ],
  },
  conte_crayon: {
    id: 'conte_crayon',
    label: 'Conté Crayon',
    category: 'Art Strokes',
    fields: [
      SEL('crayonMode', 'Crayon Colors', 'sanguine', [
        ['sanguine', 'Sanguine & Black'],
        ['sepia', 'Sepia & White'],
        ['mono', 'Black & White'],
        ['color', 'Full Color'],
      ]),
      S('pressure', 'Crayon Pressure', 55, 1, 100),
      S('granularity', 'Granularity', 50, 0, 100),
      COL('paperColor', 'Paper Color', '#f3e9d8'),
    ],
  },
  crayon: {
    id: 'crayon',
    label: 'Crayon',
    category: 'Art Strokes',
    fields: [
      S('pressure', 'Crayon Pressure', 60, 1, 100),
      S('outline', 'Dark Outline', 35, 0, 100),
      S('grain', 'Paper Grain', 45, 0, 100),
    ],
  },
  cubist: {
    id: 'cubist',
    label: 'Cubist',
    category: 'Art Strokes',
    fields: [
      S('size', 'Square Size', 28, 4, 100, 1, 'px'),
      S('light', 'Light Amount', 35, 0, 100),
      S('jitter', 'Angle Variation', 40, 0, 100),
      COL('paperColor', 'Paper Color', '#f1f5f9'),
    ],
  },
  dabble: {
    id: 'dabble',
    label: 'Dabble',
    category: 'Art Strokes',
    fields: [
      S('size', 'Brush Size', 24, 2, 100),
      S('density', 'Density', 55, 1, 100),
      ANG('angle', 'Brush Angle', 35),
      S('variation', 'Color Variation', 25, 0, 100),
    ],
  },
  impressionist: {
    id: 'impressionist',
    label: 'Impressionist',
    category: 'Art Strokes',
    fields: [
      SEL('style', 'Style', 'dabs', [
        ['dabs', 'Dabs'],
        ['strokes', 'Brush Strokes'],
        ['soft', 'Soft Wash'],
      ]),
      S('size', 'Dab Size', 25, 2, 100),
      S('coverage', 'Coverage', 70, 10, 100),
      S('variation', 'Color Shift', 30, 0, 100),
    ],
  },
  palette_knife: {
    id: 'palette_knife',
    label: 'Palette Knife',
    category: 'Art Strokes',
    fields: [
      S('size', 'Blade Size', 30, 2, 100),
      S('softness', 'Softness', 35, 0, 100),
      ANG('angle', 'Knife Angle', 45),
      S('detail', 'Detail', 45, 0, 100),
    ],
  },
  pastels: {
    id: 'pastels',
    label: 'Pastels',
    category: 'Art Strokes',
    fields: [
      SEL('type', 'Type', 'soft', [
        ['soft', 'Soft Pastel'],
        ['oil', 'Oil Pastel'],
      ]),
      S('size', 'Stroke Size', 30, 2, 100),
      S('hueVar', 'Hue Variation', 20, 0, 100),
      S('grain', 'Paper Grain', 45, 0, 100),
    ],
  },
  pen_ink: {
    id: 'pen_ink',
    label: 'Pen & Ink',
    category: 'Art Strokes',
    fields: [
      SEL('style', 'Style', 'crosshatch', [
        ['crosshatch', 'Crosshatch'],
        ['hatch', 'Diagonal Hatch'],
        ['stipple', 'Stipple'],
      ]),
      S('density', 'Density', 55, 1, 100),
      S('inkPool', 'Ink Pool', 40, 0, 100),
      COL('inkColor', 'Ink Color', '#111827'),
      COL('paperColor', 'Paper Color', '#f8f5ee'),
    ],
  },
  pointillist: {
    id: 'pointillist',
    label: 'Pointillist',
    category: 'Art Strokes',
    fields: [
      S('size', 'Size', 22, 2, 100),
      S('brightness', 'Brightness', 0, -50, 50),
      S('contrast', 'Color Pop', 35, 0, 100),
      COL('bgColor', 'Background', '#ffffff'),
    ],
  },
  scraperboard: {
    id: 'scraperboard',
    label: 'Scraperboard',
    category: 'Art Strokes',
    fields: [
      SEL('mode', 'Style', 'bw', [
        ['bw', 'Black & White'],
        ['color', 'Color Tint'],
      ]),
      S('density', 'Density', 55, 1, 100),
      S('size', 'Stroke Width', 35, 1, 100),
      S('threshold', 'Threshold', 50, 5, 95),
    ],
  },
  sketch_pad: {
    id: 'sketch_pad',
    label: 'Sketch Pad',
    category: 'Art Strokes',
    fields: [
      SEL('style', 'Style', 'graphite', [
        ['graphite', 'Graphite'],
        ['color_pencil', 'Color Pencil'],
      ]),
      S('outline', 'Outline', 60, 0, 100),
      S('detail', 'Detail', 50, 1, 100),
      S('shading', 'Shading', 55, 0, 100),
    ],
  },
  watercolor: {
    id: 'watercolor',
    label: 'Watercolor',
    category: 'Art Strokes',
    fields: [
      S('brushSize', 'Brush Size', 35, 2, 100),
      S('granulation', 'Granulation', 35, 0, 100),
      S('water', 'Water Amount', 50, 0, 100),
      S('bleed', 'Bleed', 40, 0, 100),
      S('brightness', 'Brightness', 8, -50, 50),
    ],
  },
  water_marker: {
    id: 'water_marker',
    label: 'Water Marker',
    category: 'Art Strokes',
    fields: [
      SEL('mode', 'Mode', 'color', [
        ['color', 'Color Marker'],
        ['bw', 'Monochrome'],
      ]),
      S('size', 'Brush Size', 30, 2, 100),
      S('variation', 'Variation', 40, 0, 100),
      S('saturation', 'Saturation', 30, -50, 100),
    ],
  },
  wave_paper: {
    id: 'wave_paper',
    label: 'Wave Paper',
    category: 'Art Strokes',
    fields: [
      S('pressure', 'Pressure', 55, 1, 100),
      S('waveHeight', 'Wave Height', 45, 1, 100),
      S('waveFreq', 'Wave Frequency', 45, 5, 100),
      COL('paperColor', 'Paper Color', '#f5f0e6'),
    ],
  },

  // ========== COLOR TRANSFORM (4) ==========
  bit_planes: {
    id: 'bit_planes',
    label: 'Bit Planes',
    category: 'Color Transform',
    fields: [
      S('redBits', 'Red Bits', 2, 1, 8, 1),
      S('greenBits', 'Green Bits', 2, 1, 8, 1),
      S('blueBits', 'Blue Bits', 2, 1, 8, 1),
    ],
  },
  halftone: {
    id: 'halftone',
    label: 'Halftone',
    category: 'Color Transform',
    fields: [
      S('dotRadius', 'Max Dot Radius', 8, 2, 32, 1, 'px'),
      SEL('colorMode', 'Screen Mode', 'cmyk', [
        ['cmyk', 'CMYK Color Dots'],
        ['mono', 'Monochrome Dots'],
        ['duotone', 'Duotone'],
      ]),
      S('cyanAngle', 'Cyan / Main Angle', 15, 0, 180, 1, '°'),
      S('magentaAngle', 'Magenta Angle', 75, 0, 180, 1, '°'),
      S('yellowAngle', 'Yellow Angle', 0, 0, 180, 1, '°'),
      S('blackAngle', 'Black Angle', 45, 0, 180, 1, '°'),
    ],
  },
  psychedelic: {
    id: 'psychedelic',
    label: 'Psychedelic',
    category: 'Color Transform',
    fields: [
      S('level', 'Level', 50, 1, 100),
      S('hueShift', 'Hue Shift', 0, 0, 360, 1, '°', 'linear-gradient(to right, #f00,#ff0,#0f0,#0ff,#00f,#f0f,#f00)'),
      S('saturation', 'Saturation', 90, 0, 100),
    ],
  },
  solarize: {
    id: 'solarize',
    label: 'Solarize',
    category: 'Color Transform',
    fields: [
      S('threshold', 'Level', 128, 1, 254, 1),
      C('invertAbove', 'Invert Highlights', true),
      S('blend', 'Blend', 100, 0, 100, 1, '%'),
    ],
  },

  // ========== CONTOUR (3) ==========
  edge_detect: {
    id: 'edge_detect',
    label: 'Edge Detect',
    category: 'Contour',
    fields: [
      S('sensitivity', 'Sensitivity', 55, 1, 100),
      COL('bgColor', 'Background', '#000000'),
      C('mono', 'Monochrome Edges', false),
    ],
  },
  find_edges: {
    id: 'find_edges',
    label: 'Find Edges',
    category: 'Contour',
    fields: [
      S('level', 'Level', 50, 1, 100),
      SEL('edgeType', 'Type', 'solid', [
        ['solid', 'Solid (White BG)'],
        ['soft', 'Soft Ink'],
        ['neon', 'Neon (Dark BG)'],
      ]),
      C('invert', 'Invert Output', false),
    ],
  },
  trace_contour: {
    id: 'trace_contour',
    label: 'Trace Contour',
    category: 'Contour',
    fields: [
      S('level', 'Level', 128, 1, 254, 1),
      SEL('edge', 'Edge', 'lower', [
        ['lower', 'Lower'],
        ['upper', 'Upper'],
      ]),
      COL('lineColor', 'Line Color', '#0f172a'),
      COL('bgColor', 'Background', '#ffffff'),
    ],
  },

  // ========== CORRECTION (2) ==========
  dust_scratch: {
    id: 'dust_scratch',
    label: 'Dust and Scratch',
    category: 'Correction',
    fields: [
      S('radius', 'Radius', 2, 1, 12, 1, 'px'),
      S('threshold', 'Threshold', 22, 0, 100),
    ],
  },
  tune_sharpen: {
    id: 'tune_sharpen',
    label: 'Tune Sharpen',
    category: 'Correction',
    fields: [
      S('amount', 'Amount', 65, 1, 200, 1, '%'),
      S('radius', 'Radius', 2, 1, 15, 0.5, 'px'),
      S('threshold', 'Threshold', 12, 0, 100),
      S('halo', 'Suppress Halos', 25, 0, 100),
    ],
  },

  // ========== CREATIVE (11) ==========
  art_style: {
    id: 'art_style',
    label: 'Art Style',
    category: 'Creative',
    fields: [
      SEL('preset', 'Style', 'poster_ink', [
        ['poster_ink', 'Bold Comic Ink'],
        ['oil_paint', 'Oil Canvas'],
        ['pastel_glow', 'Pastel Dream'],
        ['blueprint', 'Cyan Blueprint'],
        ['sunset_pop', 'Sunset Pop'],
        ['golden_foil', 'Golden Warmth'],
      ]),
      S('intensity', 'Intensity', 80, 0, 100, 1, '%'),
      S('detail', 'Detail', 55, 0, 100),
      S('smooth', 'Smoothing', 35, 0, 100),
    ],
  },
  crystalize: {
    id: 'crystalize',
    label: 'Crystalize',
    category: 'Creative',
    fields: [
      S('size', 'Size', 22, 4, 100, 1, 'px'),
      S('jitter', 'Irregularity', 75, 0, 100),
      S('edge', 'Facet Edge', 15, 0, 100),
    ],
  },
  fabric: {
    id: 'fabric',
    label: 'Fabric',
    category: 'Creative',
    fields: [
      SEL('weave', 'Pattern', 'linen', [
        ['linen', 'Linen Weave'],
        ['twill', 'Diagonal Twill'],
        ['burlap', 'Coarse Burlap'],
        ['silk', 'Fine Silk'],
      ]),
      S('scale', 'Size', 24, 5, 100),
      S('depth', 'Relief', 48, 0, 100),
      S('brightness', 'Brightness', 0, -50, 50),
    ],
  },
  frame: {
    id: 'frame',
    label: 'Frame',
    category: 'Creative',
    fields: [
      SEL('style', 'Frame Style', 'classic', [
        ['classic', 'Classic Border'],
        ['soft_edge', 'Soft Vignette Edge'],
        ['film', 'Film Strip'],
        ['polaroid', 'Polaroid Matte'],
        ['torn', 'Torn Paper Edge'],
      ]),
      S('width', 'Width', 28, 2, 100, 1, '%'),
      S('feather', 'Feather', 25, 0, 100),
      S('opacity', 'Opacity', 100, 0, 100, 1, '%'),
      COL('color', 'Frame Color', '#ffffff'),
    ],
  },
  glass_block: {
    id: 'glass_block',
    label: 'Glass Block',
    category: 'Creative',
    fields: [
      S('blockSize', 'Block Width', 28, 6, 120, 1, 'px'),
      S('distortion', 'Distortion', 45, 0, 100),
      S('bevel', 'Bevel Highlight', 55, 0, 100),
    ],
  },
  mosaic: {
    id: 'mosaic',
    label: 'Mosaic',
    category: 'Creative',
    fields: [
      S('size', 'Tile Size', 20, 3, 100, 1, 'px'),
      S('groutWidth', 'Grout Width', 12, 0, 40, 1, '%'),
      S('enhance', 'Enhance Vignette', 35, 0, 100),
      COL('groutColor', 'Grout Color', '#1e293b'),
    ],
  },
  scatter: {
    id: 'scatter',
    label: 'Scatter',
    category: 'Creative',
    fields: [
      S('horizontal', 'Horizontal', 35, 0, 100),
      S('vertical', 'Vertical', 35, 0, 100),
      S('density', 'Density', 85, 10, 100),
    ],
  },
  smoked_glass: {
    id: 'smoked_glass',
    label: 'Smoked Glass',
    category: 'Creative',
    fields: [
      S('tint', 'Tint Amount', 55, 0, 100, 1, '%'),
      S('blur', 'Frost Blur', 25, 0, 100),
      S('sheen', 'Glass Sheen', 35, 0, 100),
      COL('color', 'Tint Color', '#1e293b'),
    ],
  },
  stained_glass: {
    id: 'stained_glass',
    label: 'Stained Glass',
    category: 'Creative',
    fields: [
      S('size', 'Pane Size', 26, 6, 100, 1, 'px'),
      S('solderWidth', 'Solder Width', 2, 0, 10, 1, 'px'),
      S('light', 'Light Intensity', 30, 0, 100),
      COL('solderColor', 'Solder Color', '#111827'),
    ],
  },
  vignette: {
    id: 'vignette',
    label: 'Vignette',
    category: 'Creative',
    hasCenterPick: true,
    fields: [
      SEL('shape', 'Shape', 'ellipse', [
        ['ellipse', 'Ellipse'],
        ['circle', 'Circle'],
        ['rect', 'Rectangle'],
      ]),
      S('offset', 'Offset', 52, 5, 100, 1, '%'),
      S('fade', 'Fade', 55, 5, 100, 1, '%'),
      S('opacity', 'Opacity', 80, 0, 100, 1, '%'),
      COL('color', 'Color', '#000000'),
      CENTER(),
    ],
  },
  vortex: {
    id: 'vortex',
    label: 'Vortex',
    category: 'Creative',
    hasCenterPick: true,
    fields: [
      S('strength', 'Strength', 55, -100, 100),
      S('radius', 'Radius', 75, 10, 100, 1, '%'),
      SEL('mode', 'Edge Mode', 'clamp', [
        ['clamp', 'Extend'],
        ['transparent', 'Transparent'],
      ]),
      CENTER(),
    ],
  },

  // ========== CUSTOM (3) ==========
  band_pass: {
    id: 'band_pass',
    label: 'Band Pass',
    category: 'Custom',
    fields: [
      S('low', 'Low Frequency', 15, 0, 95),
      S('high', 'High Frequency', 65, 5, 100),
      S('gain', 'Gain', 120, 20, 300, 5, '%'),
      C('mono', 'Grayscale Output', false),
    ],
  },
  bump_map: {
    id: 'bump_map',
    label: 'Bump Map',
    category: 'Custom',
    fields: [
      SEL('surface', 'Height Map', 'source', [
        ['source', 'Source Luminance'],
        ['waves', 'Rippled Waves'],
        ['grid', 'Embossed Grid'],
        ['noise', 'Stone Grain'],
      ]),
      ANG('lightAngle', 'Light Direction', 135),
      S('depth', 'Bump Depth', 60, 1, 100),
      S('shininess', 'Highlight', 45, 0, 100),
      S('ambient', 'Ambient', 45, 0, 100),
    ],
  },
  user_defined: {
    id: 'user_defined',
    label: 'User Defined',
    category: 'Custom',
    fields: [
      SEL('preset', 'Preset Kernel', 'sharpen', [
        ['identity', 'Identity (None)'],
        ['sharpen', 'Sharpen'],
        ['blur', 'Box Blur'],
        ['edge', 'Edge Detect'],
        ['emboss', 'Emboss'],
        ['laplacian', 'Laplacian'],
      ]),
      MAT3('matrix', 'Filter Matrix (3×3)'),
      S('divisor', 'Divisor', 1, 1, 25, 1),
      S('offset', 'Offset', 0, -128, 128, 1),
    ],
  },

  // ========== DISTORT (12) ==========
  blocks: {
    id: 'blocks',
    label: 'Blocks',
    category: 'Distort',
    fields: [
      S('blockSize', 'Block Size', 26, 6, 120, 1, 'px'),
      S('distance', 'Distance', 45, 0, 100),
      S('gap', 'Gap Width', 0, 0, 12, 1, 'px'),
      COL('bgColor', 'Background', '#ffffff'),
    ],
  },
  displace: {
    id: 'displace',
    label: 'Displace',
    category: 'Distort',
    fields: [
      SEL('map', 'Displacement Map', 'self', [
        ['self', 'Image Luminance'],
        ['wave', 'Cross Waves'],
        ['radial', 'Radial Rings'],
        ['noise', 'Organic Noise'],
      ]),
      S('horizontal', 'Horizontal', 25, -100, 100, 1, '%'),
      S('vertical', 'Vertical', 25, -100, 100, 1, '%'),
      S('scale', 'Pattern Scale', 40, 5, 100),
    ],
  },
  mesh_warp: {
    id: 'mesh_warp',
    label: 'Mesh Warp',
    category: 'Distort',
    fields: [
      S('gridX', 'Grid Columns', 4, 2, 10, 1),
      S('gridY', 'Grid Rows', 4, 2, 10, 1),
      S('amplitude', 'Warp Amount', 45, -100, 100),
      S('phase', 'Phase', 20, 0, 360, 1, '°'),
      SEL('pattern', 'Warp Mode', 'wave', [
        ['wave', 'Sine Mesh'],
        ['bulge', 'Center Bulge'],
        ['twist', 'Organic Twist'],
        ['saddle', 'Saddle Curve'],
      ]),
    ],
  },
  offset: {
    id: 'offset',
    label: 'Offset',
    category: 'Distort',
    fields: [
      S('horizontal', 'Horizontal', 25, -100, 100, 1, '%'),
      S('vertical', 'Vertical', 0, -100, 100, 1, '%'),
      SEL('edgeMode', 'Undefined Areas', 'wrap', [
        ['wrap', 'Wrap Around'],
        ['clamp', 'Repeat Edge'],
        ['transparent', 'Transparent'],
      ]),
    ],
  },
  pixelate: {
    id: 'pixelate',
    label: 'Pixelate',
    category: 'Distort',
    fields: [
      S('width', 'Width', 16, 2, 100, 1, 'px'),
      S('height', 'Height', 16, 2, 100, 1, 'px'),
      C('square', 'Square Cells', true),
    ],
  },
  ripple: {
    id: 'ripple',
    label: 'Ripple',
    category: 'Distort',
    hasCenterPick: true,
    fields: [
      S('period', 'Period', 30, 5, 100),
      S('amplitude', 'Amplitude', 45, 0, 100),
      ANG('angle', 'Angle', 0),
      SEL('direction', 'Orientation', 'horizontal', [
        ['horizontal', 'Horizontal'],
        ['vertical', 'Vertical'],
        ['radial', 'Radial Waves'],
      ]),
      CENTER(),
    ],
  },
  shear: {
    id: 'shear',
    label: 'Shear',
    category: 'Distort',
    fields: [
      S('horizontal', 'Horizontal Skew', 30, -100, 100, 1, '%'),
      S('vertical', 'Vertical Curve', 0, -100, 100, 1, '%'),
      S('wave', 'S-Curve Amount', 35, -100, 100, 1, '%'),
      SEL('edgeMode', 'Edge Mode', 'transparent', [
        ['transparent', 'Transparent'],
        ['wrap', 'Wrap'],
        ['clamp', 'Repeat Edge'],
      ]),
    ],
  },
  swirl: {
    id: 'swirl',
    label: 'Swirl',
    category: 'Distort',
    hasCenterPick: true,
    fields: [
      S('angle', 'Angle', 160, -720, 720, 1, '°'),
      S('radius', 'Radius', 78, 10, 100, 1, '%'),
      C('clockwise', 'Clockwise', true),
      CENTER(),
    ],
  },
  tile: {
    id: 'tile',
    label: 'Tile',
    category: 'Distort',
    fields: [
      S('cols', 'Columns', 3, 1, 10, 1),
      S('rows', 'Rows', 3, 1, 10, 1),
      C('mirror', 'Mirror Alternate', false),
      S('gap', 'Gap', 0, 0, 20, 1, 'px'),
    ],
  },
  wet_paint: {
    id: 'wet_paint',
    label: 'Wet Paint',
    category: 'Distort',
    fields: [
      S('wetness', 'Wetness', 55, 1, 100),
      S('percent', 'Percent', 65, 5, 100, 1, '%'),
      S('dripLength', 'Drip Length', 45, 5, 100),
    ],
  },
  whirlpool: {
    id: 'whirlpool',
    label: 'Whirlpool',
    category: 'Distort',
    hasCenterPick: true,
    fields: [
      S('smear', 'Smear', 55, 0, 100),
      S('spacing', 'Spacing', 40, 5, 100),
      S('twist', 'Twist', 60, -100, 100),
      S('streak', 'Streak', 35, 0, 100),
      CENTER(),
    ],
  },
  wind: {
    id: 'wind',
    label: 'Wind',
    category: 'Distort',
    fields: [
      S('strength', 'Strength', 55, 1, 100),
      S('opacity', 'Opacity', 75, 5, 100, 1, '%'),
      ANG('angle', 'Direction', 0),
    ],
  },

  // ========== NOISE (8) ==========
  tune_noise: {
    id: 'tune_noise',
    label: 'Tune Noise',
    category: 'Noise',
    fields: [
      S('level', 'Level', 25, 1, 100),
      SEL('noiseType', 'Noise Type', 'gaussian', [
        ['gaussian', 'Gaussian'],
        ['uniform', 'Uniform'],
        ['spike', 'Spike'],
      ]),
      C('mono', 'Monochromatic', false),
    ],
  },
  add_noise: {
    id: 'add_noise',
    label: 'Add Noise',
    category: 'Noise',
    fields: [
      S('level', 'Level', 28, 1, 100, 1, '%'),
      S('density', 'Density', 85, 5, 100, 1, '%'),
      SEL('noiseType', 'Noise Type', 'gaussian', [
        ['gaussian', 'Gaussian'],
        ['uniform', 'Uniform'],
        ['spike', 'Spike'],
      ]),
      SEL('colorMode', 'Color Mode', 'random', [
        ['random', 'Random Color'],
        ['single', 'Monochromatic'],
      ]),
    ],
  },
  stereo_noise: {
    id: 'stereo_noise',
    label: '3-D Stereo Noise',
    category: 'Noise',
    fields: [
      S('level', 'Level', 55, 1, 100),
      S('depth', 'Depth Shift', 14, 2, 40, 1, 'px'),
    ],
  },
  maximum: {
    id: 'maximum',
    label: 'Maximum',
    category: 'Noise',
    fields: [
      S('radius', 'Radius', 2, 1, 8, 1, 'px'),
      S('strength', 'Blend', 100, 1, 100, 1, '%'),
    ],
  },
  median: {
    id: 'median',
    label: 'Median',
    category: 'Noise',
    fields: [
      S('radius', 'Radius', 2, 1, 5, 1, 'px'),
      S('blend', 'Blend', 100, 1, 100, 1, '%'),
    ],
  },
  minimum: {
    id: 'minimum',
    label: 'Minimum',
    category: 'Noise',
    fields: [
      S('radius', 'Radius', 2, 1, 8, 1, 'px'),
      S('strength', 'Blend', 100, 1, 100, 1, '%'),
    ],
  },
  remove_moire: {
    id: 'remove_moire',
    label: 'Remove Moiré',
    category: 'Noise',
    fields: [
      S('amount', 'Strength', 45, 1, 100, 1, '%'),
      S('detail', 'Preserve Detail', 55, 0, 100, 1, '%'),
    ],
  },
  remove_noise: {
    id: 'remove_noise',
    label: 'Remove Noise',
    category: 'Noise',
    fields: [
      S('strength', 'Strength', 55, 1, 100, 1, '%'),
      S('preserve', 'Preserve Edges', 50, 0, 100, 1, '%'),
    ],
  },

  // ========== SHARPEN (5) ==========
  adaptive_unsharp: {
    id: 'adaptive_unsharp',
    label: 'Adaptive Unsharp',
    category: 'Sharpen',
    fields: [
      S('amount', 'Amount', 70, 1, 200, 1, '%'),
      S('radius', 'Radius', 3, 1, 12, 0.5, 'px'),
      S('threshold', 'Threshold', 15, 0, 100),
    ],
  },
  directional_sharpen: {
    id: 'directional_sharpen',
    label: 'Directional Sharpen',
    category: 'Sharpen',
    fields: [
      S('amount', 'Amount', 65, 1, 200, 1, '%'),
      ANG('angle', 'Angle', 45),
      S('threshold', 'Threshold', 8, 0, 100),
    ],
  },
  high_pass: {
    id: 'high_pass',
    label: 'High Pass',
    category: 'Sharpen',
    fields: [
      S('radius', 'Radius', 10, 1, 60, 1, 'px'),
      S('strength', 'Percentage', 100, 10, 200, 1, '%'),
      C('overlayBlend', 'Overlay Contrast', false),
    ],
  },
  sharpen: {
    id: 'sharpen',
    label: 'Sharpen',
    category: 'Sharpen',
    fields: [
      S('edgeLevel', 'Edge Level', 55, 1, 100, 1, '%'),
      S('threshold', 'Threshold', 10, 0, 100),
      C('preserveColors', 'Preserve Colors', true),
    ],
  },
  unsharp_mask: {
    id: 'unsharp_mask',
    label: 'Unsharp Mask',
    category: 'Sharpen',
    fields: [
      S('percentage', 'Percentage', 90, 1, 300, 1, '%'),
      S('radius', 'Radius', 2, 0.5, 16, 0.5, 'px'),
      S('threshold', 'Threshold', 8, 0, 100),
    ],
  },

  // ========== TEXTURE (12) ==========
  brick_wall: {
    id: 'brick_wall',
    label: 'Brick Wall',
    category: 'Texture',
    fields: [
      S('roughness', 'Roughness', 23, 0, 100, 1),
      N('brickWidth', 'Brick Width', 71, 10, 400, 1),
      N('brickHeight', 'Brick Height', 33, 10, 400, 1),
      C('maintainAspect', 'Maintain Aspect Ratio', false),
      N('groutWidth', 'Grout Width', 5, 1, 50, 1),
      ANG('lightDirection', 'Light Direction', 315),
    ],
  },
  bubbles: {
    id: 'bubbles',
    label: 'Bubbles',
    category: 'Texture',
    fields: [
      S('diameter', 'Diameter', 117, 10, 400, 1),
      S('coverage', 'Coverage', 50, 1, 100, 1),
      ANG('lightDirection', 'Light Direction', 315),
      C('refraction', 'Refraction', true),
    ],
  },
  canvas_tex: {
    id: 'canvas_tex',
    label: 'Canvas',
    category: 'Texture',
    fields: [
      S('transparency', 'Transparency', 100, 0, 100, 1),
      S('emboss', 'Emboss', 100, 0, 200, 1),
      S('xOffset', 'X Offset', 0, -100, 100, 1),
      S('yOffset', 'Y Offset', 0, -100, 100, 1),
      R('tileOffset', 'Tile Offset', 'rows', [
        { value: 'rows', label: 'Rows' },
        { value: 'columns', label: 'Columns' },
        { value: 'stretch', label: 'Stretch to fit' },
      ]),
      S('offset', 'Offset', 0, 0, 100, 1),
      TEX('textureId', 'Texture', 'linen'),
    ],
  },
  cobblestone: {
    id: 'cobblestone',
    label: 'Cobblestone',
    category: 'Texture',
    fields: [
      S('roughness', 'Roughness', 10, 0, 100, 1),
      S('size', 'Size', 20, 5, 100, 1),
      N('groutWidth', 'Grout width', 10, 1, 50, 1),
      ANG('lightDirection', 'Light direction', 315),
      C('warp', 'Warp', false),
    ],
  },
  elephant_skin: {
    id: 'elephant_skin',
    label: 'Elephant Skin',
    category: 'Texture',
    fields: [
      S('age', 'Age', 20, 1, 100, 1),
      SEED('seed', 'Randomize', 1, 1, 999),
      COL('color', 'Color', '#000000', true),
    ],
  },
  etching: {
    id: 'etching',
    label: 'Etching',
    category: 'Texture',
    fields: [
      S('detail', 'Detail', 55, 1, 100),
      S('depth', 'Depth', 60, 0, 100),
      ANG('angle', 'Line Angle', 45),
      COL('inkColor', 'Ink Color', '#1e293b'),
    ],
  },
  plastic: {
    id: 'plastic',
    label: 'Plastic',
    category: 'Texture',
    fields: [
      S('highlight', 'Highlight', 59, 0, 100, 1),
      S('depth', 'Depth', 68, 0, 100, 1),
      S('smoothness', 'Smoothness', 90, 0, 100, 1),
      ANG('lightDirection', 'Light Direction', 173),
      COL('lightColor', 'Light Color', '#ffffff', true),
    ],
  },
  plaster_wall: {
    id: 'plaster_wall',
    label: 'Plaster Wall',
    category: 'Texture',
    fields: [
      S('detail', 'Detail', 50, 1, 100, 1),
      S('brightness', 'Brightness', 50, 0, 100, 1),
      SEED('seed', 'Randomize', 1, 1, 999),
    ],
  },
  relief_sculpture: {
    id: 'relief_sculpture',
    label: 'Relief Sculpture',
    category: 'Texture',
    fields: [
      S('detail', 'Detail', 60, 1, 100),
      S('depth', 'Depth', 65, 1, 100),
      S('smooth', 'Smoothing', 30, 0, 100),
      ANG('lightAngle', 'Light Direction', 135),
      C('preserveColor', 'Preserve Color', false),
    ],
  },
  screen_door: {
    id: 'screen_door',
    label: 'Screen Door',
    category: 'Texture',
    fields: [
      R('backgroundColor', 'Background Color', 'bw', [
        { value: 'bw', label: 'Black and White' },
        { value: 'color', label: 'Color' },
      ]),
      S('meshDensity', 'Mesh Density', 40, 1, 100, 1),
      S('softness', 'Softness', 85, 0, 100, 1),
      S('brightness', 'Brightness', 100, 0, 100, 1),
    ],
  },
  stone: {
    id: 'stone',
    label: 'Stone',
    category: 'Texture',
    fields: [
      S('roughness', 'Roughness', 100, 0, 100, 1),
      S('detail', 'Detail', 100, 0, 100, 1),
      ANG('lightDirection', 'Light Direction', 315),
      C('invert', 'Invert', false),
    ],
  },
  underpainting: {
    id: 'underpainting',
    label: 'Underpainting',
    category: 'Texture',
    fields: [
      S('amount', 'Amount', 10, 0, 20, 1),
      S('brightness', 'Brightness', 50, 0, 100, 1),
    ],
  },

  // ========== TRANSFORM (4) ==========
  deinterlace: {
    id: 'deinterlace',
    label: 'DeInterlace',
    category: 'Transform',
    fields: [
      SEL('eliminate', 'Eliminate', 'even', [
        ['even', 'Even Lines'],
        ['odd', 'Odd Lines'],
      ]),
      SEL('create', 'Create New Lines By', 'interpolate', [
        ['interpolate', 'Interpolation'],
        ['duplicate', 'Duplication'],
      ]),
    ],
  },
  invert_colors: {
    id: 'invert_colors',
    label: 'Invert Colors',
    category: 'Transform',
    fields: [
      S('amount', 'Amount', 100, 0, 100, 1, '%'),
      C('invertR', 'Red Channel', true),
      C('invertG', 'Green Channel', true),
      C('invertB', 'Blue Channel', true),
    ],
  },
  posterize: {
    id: 'posterize',
    label: 'Posterize',
    category: 'Transform',
    fields: [
      S('levels', 'Level', 4, 2, 32, 1),
      C('preserveLum', 'Soft Dither', false),
    ],
  },
  threshold: {
    id: 'threshold',
    label: 'Threshold',
    category: 'Transform',
    fields: [
      S('level', 'Level', 128, 1, 254, 1),
      C('invert', 'Invert', false),
      COL('darkColor', 'Dark Color', '#000000'),
      COL('lightColor', 'Light Color', '#ffffff'),
    ],
  },
};

export function getDefaultEffectValues(schema: EffectSchema): EffectParamValues {
  const vals: EffectParamValues = { enabled: true };
  for (const f of schema.fields) {
    vals[f.key] = Array.isArray(f.defaultValue) ? [...f.defaultValue] : f.defaultValue;
  }
  return vals;
}

export const USER_DEFINED_KERNELS: Record<string, { matrix: number[]; divisor: number; offset: number }> = {
  identity: { matrix: [0, 0, 0, 0, 1, 0, 0, 0, 0], divisor: 1, offset: 0 },
  sharpen: { matrix: [0, -1, 0, -1, 5, -1, 0, -1, 0], divisor: 1, offset: 0 },
  blur: { matrix: [1, 1, 1, 1, 1, 1, 1, 1, 1], divisor: 9, offset: 0 },
  edge: { matrix: [-1, -1, -1, -1, 8, -1, -1, -1, -1], divisor: 1, offset: 0 },
  emboss: { matrix: [-2, -1, 0, -1, 1, 1, 0, 1, 2], divisor: 1, offset: 128 },
  laplacian: { matrix: [0, -1, 0, -1, 4, -1, 0, -1, 0], divisor: 1, offset: 128 },
};

/**
 * Resolves any non-Blur, non-Camera, non-custom-3D Effects menu item into its
 * typed CorelDRAW property schema.
 */
export function detectCatalogEffectSchema(
  effectName: string,
  category?: string
): EffectSchema | null {
  const eff = effectName.toLowerCase().replace(/\.\.\.$/, '').trim();
  const cat = (category || '').toLowerCase();

  if (eff === 'perspective') return EFFECT_SCHEMAS.perspective;

  // Art Strokes
  if (eff.includes('conté') || eff.includes('conte')) return EFFECT_SCHEMAS.conte_crayon;
  if (eff.includes('charcoal')) return EFFECT_SCHEMAS.charcoal;
  if (eff === 'crayon') return EFFECT_SCHEMAS.crayon;
  if (eff.includes('cubist')) return EFFECT_SCHEMAS.cubist;
  if (eff.includes('dabble')) return EFFECT_SCHEMAS.dabble;
  if (eff.includes('impressionist')) return EFFECT_SCHEMAS.impressionist;
  if (eff.includes('palette knife')) return EFFECT_SCHEMAS.palette_knife;
  if (eff.includes('pastel')) return EFFECT_SCHEMAS.pastels;
  if (eff.includes('pen & ink') || eff.includes('pen and ink')) return EFFECT_SCHEMAS.pen_ink;
  if (eff.includes('pointillist')) return EFFECT_SCHEMAS.pointillist;
  if (eff.includes('scraperboard')) return EFFECT_SCHEMAS.scraperboard;
  if (eff.includes('sketch pad')) return EFFECT_SCHEMAS.sketch_pad;
  if (eff.includes('watercolor')) return EFFECT_SCHEMAS.watercolor;
  if (eff.includes('water marker')) return EFFECT_SCHEMAS.water_marker;
  if (eff.includes('wave paper')) return EFFECT_SCHEMAS.wave_paper;

  // Color Transform
  if (eff.includes('bit planes')) return EFFECT_SCHEMAS.bit_planes;
  if (eff.includes('halftone')) return EFFECT_SCHEMAS.halftone;
  if (eff.includes('psychedelic')) return EFFECT_SCHEMAS.psychedelic;
  if (eff.includes('solarize')) return EFFECT_SCHEMAS.solarize;

  // Contour
  if (eff.includes('edge detect')) return EFFECT_SCHEMAS.edge_detect;
  if (eff.includes('find edges')) return EFFECT_SCHEMAS.find_edges;
  if (eff.includes('trace contour')) return EFFECT_SCHEMAS.trace_contour;

  // Correction
  if (eff.includes('dust and scratch')) return EFFECT_SCHEMAS.dust_scratch;
  if (eff.includes('tune sharpen')) return EFFECT_SCHEMAS.tune_sharpen;

  // Creative
  if (eff.includes('art style')) return EFFECT_SCHEMAS.art_style;
  if (eff.includes('crystalize') || eff.includes('crystallize')) return EFFECT_SCHEMAS.crystalize;
  if (eff.includes('fabric')) return EFFECT_SCHEMAS.fabric;
  if (eff === 'frame') return EFFECT_SCHEMAS.frame;
  if (eff.includes('glass block')) return EFFECT_SCHEMAS.glass_block;
  if (eff.includes('mosaic')) return EFFECT_SCHEMAS.mosaic;
  if (eff.includes('scatter')) return EFFECT_SCHEMAS.scatter;
  if (eff.includes('smoked glass')) return EFFECT_SCHEMAS.smoked_glass;
  if (eff.includes('stained glass')) return EFFECT_SCHEMAS.stained_glass;
  if (eff.includes('vignette')) return EFFECT_SCHEMAS.vignette;
  if (eff.includes('vortex')) return EFFECT_SCHEMAS.vortex;

  // Custom
  if (eff.includes('band pass')) return EFFECT_SCHEMAS.band_pass;
  if (eff.includes('bump map')) return EFFECT_SCHEMAS.bump_map;
  if (eff.includes('user defined')) return EFFECT_SCHEMAS.user_defined;

  // Distort
  if (eff === 'blocks') return EFFECT_SCHEMAS.blocks;
  if (eff.includes('displace')) return EFFECT_SCHEMAS.displace;
  if (eff.includes('mesh warp')) return EFFECT_SCHEMAS.mesh_warp;
  if (eff === 'offset') return EFFECT_SCHEMAS.offset;
  if (eff.includes('pixelate')) return EFFECT_SCHEMAS.pixelate;
  if (eff.includes('ripple')) return EFFECT_SCHEMAS.ripple;
  if (eff.includes('shear')) return EFFECT_SCHEMAS.shear;
  if (eff.includes('swirl')) return EFFECT_SCHEMAS.swirl;
  if (eff === 'tile') return EFFECT_SCHEMAS.tile;
  if (eff.includes('wet paint')) return EFFECT_SCHEMAS.wet_paint;
  if (eff.includes('whirlpool')) return EFFECT_SCHEMAS.whirlpool;
  if (eff === 'wind') return EFFECT_SCHEMAS.wind;

  // Noise
  if (eff.includes('tune noise')) return EFFECT_SCHEMAS.tune_noise;
  if (eff.includes('add noise')) return EFFECT_SCHEMAS.add_noise;
  if (eff.includes('stereo noise')) return EFFECT_SCHEMAS.stereo_noise;
  if (eff === 'maximum') return EFFECT_SCHEMAS.maximum;
  if (eff === 'median') return EFFECT_SCHEMAS.median;
  if (eff === 'minimum') return EFFECT_SCHEMAS.minimum;
  if (eff.includes('moiré') || eff.includes('moire')) return EFFECT_SCHEMAS.remove_moire;
  if (eff.includes('remove noise')) return EFFECT_SCHEMAS.remove_noise;

  // Sharpen
  if (eff.includes('adaptive unsharp')) return EFFECT_SCHEMAS.adaptive_unsharp;
  if (eff.includes('directional sharpen')) return EFFECT_SCHEMAS.directional_sharpen;
  if (eff.includes('high pass')) return EFFECT_SCHEMAS.high_pass;
  if (eff.includes('unsharp mask')) return EFFECT_SCHEMAS.unsharp_mask;
  if (eff === 'sharpen' || (cat === 'sharpen' && eff.includes('sharpen'))) return EFFECT_SCHEMAS.sharpen;

  // Texture
  if (eff.includes('brick wall')) return EFFECT_SCHEMAS.brick_wall;
  if (eff.includes('bubbles')) return EFFECT_SCHEMAS.bubbles;
  if (eff === 'canvas') return EFFECT_SCHEMAS.canvas_tex;
  if (eff.includes('cobblestone')) return EFFECT_SCHEMAS.cobblestone;
  if (eff.includes('elephant skin')) return EFFECT_SCHEMAS.elephant_skin;
  if (eff.includes('etching')) return EFFECT_SCHEMAS.etching;
  if (eff.includes('plastic')) return EFFECT_SCHEMAS.plastic;
  if (eff.includes('plaster wall')) return EFFECT_SCHEMAS.plaster_wall;
  if (eff.includes('relief sculpture')) return EFFECT_SCHEMAS.relief_sculpture;
  if (eff.includes('screen door')) return EFFECT_SCHEMAS.screen_door;
  if (eff === 'stone') return EFFECT_SCHEMAS.stone;
  if (eff.includes('underpainting')) return EFFECT_SCHEMAS.underpainting;

  // Transform
  if (eff.includes('deinterlace')) return EFFECT_SCHEMAS.deinterlace;
  if (eff.includes('invert')) return EFFECT_SCHEMAS.invert_colors;
  if (eff.includes('posterize')) return EFFECT_SCHEMAS.posterize;
  if (eff.includes('threshold')) return EFFECT_SCHEMAS.threshold;

  return null;
}
