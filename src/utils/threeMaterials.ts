import * as THREE from 'three';
import {
  Material3DConfig,
  MaterialPresetId,
  TexturePatternId,
} from '../types/three3d';

export interface MaterialPresetDefinition {
  id: MaterialPresetId;
  label: string;
  swatchCss: string;
  config: Material3DConfig;
}

export const DEFAULT_MATERIAL_CONFIG: Material3DConfig = {
  presetId: 'satin_plastic',
  color: '#3b82f6',
  metalness: 0.08,
  roughness: 0.34,
  clearcoat: 0.35,
  clearcoatRoughness: 0.14,
  transmission: 0,
  ior: 1.5,
  opacity: 1,
  emissive: '#000000',
  emissiveIntensity: 0,
  pattern: 'none',
  patternScale: 2,
  flatShading: false,
  doubleSided: false,
  normalScale: 1,
  uvRepeatX: 1,
  uvRepeatY: 1,
  uvOffsetX: 0,
  uvOffsetY: 0,
  uvRotationDeg: 0,
};

export const MATERIAL_PRESETS: Record<MaterialPresetId, MaterialPresetDefinition> = {
  matte_clay: {
    id: 'matte_clay',
    label: 'Matte Clay',
    swatchCss: 'linear-gradient(135deg, #e5e7eb, #9ca3af)',
    config: {
      ...DEFAULT_MATERIAL_CONFIG,
      presetId: 'matte_clay',
      color: '#d1d5db',
      metalness: 0,
      roughness: 0.88,
      clearcoat: 0,
    },
  },
  satin_plastic: {
    id: 'satin_plastic',
    label: 'Satin Plastic',
    swatchCss: 'linear-gradient(135deg, #60a5fa, #1d4ed8)',
    config: {
      ...DEFAULT_MATERIAL_CONFIG,
      presetId: 'satin_plastic',
      color: '#3b82f6',
      metalness: 0.05,
      roughness: 0.32,
      clearcoat: 0.4,
      clearcoatRoughness: 0.18,
    },
  },
  car_paint: {
    id: 'car_paint',
    label: 'Car Paint',
    swatchCss: 'linear-gradient(135deg, #f87171, #991b1b)',
    config: {
      ...DEFAULT_MATERIAL_CONFIG,
      presetId: 'car_paint',
      color: '#dc2626',
      metalness: 0.65,
      roughness: 0.24,
      clearcoat: 1.0,
      clearcoatRoughness: 0.06,
    },
  },
  brushed_aluminum: {
    id: 'brushed_aluminum',
    label: 'Brushed Steel',
    swatchCss: 'linear-gradient(135deg, #f8fafc, #64748b, #cbd5e1)',
    config: {
      ...DEFAULT_MATERIAL_CONFIG,
      presetId: 'brushed_aluminum',
      color: '#cbd5e1',
      metalness: 0.96,
      roughness: 0.22,
      clearcoat: 0.1,
      pattern: 'brushed_metal',
      patternScale: 3,
    },
  },
  gold_24k: {
    id: 'gold_24k',
    label: '24K Gold',
    swatchCss: 'linear-gradient(135deg, #fef08a, #ca8a04, #713f12)',
    config: {
      ...DEFAULT_MATERIAL_CONFIG,
      presetId: 'gold_24k',
      color: '#f5b942',
      metalness: 0.98,
      roughness: 0.14,
      clearcoat: 0.2,
    },
  },
  copper_burnished: {
    id: 'copper_burnished',
    label: 'Copper',
    swatchCss: 'linear-gradient(135deg, #fed7aa, #c2410c, #431407)',
    config: {
      ...DEFAULT_MATERIAL_CONFIG,
      presetId: 'copper_burnished',
      color: '#d97745',
      metalness: 0.95,
      roughness: 0.2,
    },
  },
  obsidian_chrome: {
    id: 'obsidian_chrome',
    label: 'Dark Chrome',
    swatchCss: 'linear-gradient(135deg, #475569, #0f172a, #334155)',
    config: {
      ...DEFAULT_MATERIAL_CONFIG,
      presetId: 'obsidian_chrome',
      color: '#27303f',
      metalness: 1.0,
      roughness: 0.09,
      clearcoat: 0.5,
    },
  },
  frosted_glass: {
    id: 'frosted_glass',
    label: 'Frosted Glass',
    swatchCss: 'linear-gradient(135deg, #e0f2fe, #7dd3fc)',
    config: {
      ...DEFAULT_MATERIAL_CONFIG,
      presetId: 'frosted_glass',
      color: '#bae6fd',
      metalness: 0.0,
      roughness: 0.28,
      transmission: 0.85,
      ior: 1.5,
      clearcoat: 0.8,
      opacity: 0.82,
    },
  },
  crystal_glass: {
    id: 'crystal_glass',
    label: 'Crystal Glass',
    swatchCss: 'linear-gradient(135deg, #ffffff, #a5f3fc, #0284c7)',
    config: {
      ...DEFAULT_MATERIAL_CONFIG,
      presetId: 'crystal_glass',
      color: '#f0f9ff',
      metalness: 0.0,
      roughness: 0.04,
      transmission: 0.96,
      ior: 1.62,
      clearcoat: 1.0,
      clearcoatRoughness: 0.02,
      opacity: 0.72,
    },
  },
  neon_emissive: {
    id: 'neon_emissive',
    label: 'Neon Glow',
    swatchCss: 'linear-gradient(135deg, #e879f9, #6d28d9)',
    config: {
      ...DEFAULT_MATERIAL_CONFIG,
      presetId: 'neon_emissive',
      color: '#7c3aed',
      metalness: 0.15,
      roughness: 0.2,
      emissive: '#a855f7',
      emissiveIntensity: 1.4,
      clearcoat: 0.6,
    },
  },
  ceramic_glaze: {
    id: 'ceramic_glaze',
    label: 'Ceramic',
    swatchCss: 'linear-gradient(135deg, #fffbeb, #e7e5e4)',
    config: {
      ...DEFAULT_MATERIAL_CONFIG,
      presetId: 'ceramic_glaze',
      color: '#f5f5f4',
      metalness: 0.0,
      roughness: 0.14,
      clearcoat: 1.0,
      clearcoatRoughness: 0.05,
    },
  },
  carbon_weave: {
    id: 'carbon_weave',
    label: 'Carbon Fiber',
    swatchCss: 'repeating-linear-gradient(45deg, #18181b 0 4px, #3f3f46 4px 8px)',
    config: {
      ...DEFAULT_MATERIAL_CONFIG,
      presetId: 'carbon_weave',
      color: '#27272a',
      metalness: 0.35,
      roughness: 0.36,
      clearcoat: 0.85,
      clearcoatRoughness: 0.12,
      pattern: 'carbon_weave',
      patternScale: 4,
    },
  },
};

export const MATERIAL_PRESET_ORDER: MaterialPresetId[] = [
  'matte_clay',
  'satin_plastic',
  'car_paint',
  'brushed_aluminum',
  'gold_24k',
  'copper_burnished',
  'obsidian_chrome',
  'frosted_glass',
  'crystal_glass',
  'neon_emissive',
  'ceramic_glaze',
  'carbon_weave',
];

const textureCache = new Map<string, THREE.CanvasTexture>();
const customImageCache = new Map<string, HTMLImageElement>();
const customTextureCache = new Map<string, THREE.CanvasTexture>();
const pbrDataTextureCache = new Map<string, THREE.Texture>();

function applyUvTransform(
  tex: THREE.Texture,
  cfg: Material3DConfig,
  fallbackScale = 1
): void {
  const rx = Math.max(0.05, Number(cfg.uvRepeatX ?? fallbackScale) || fallbackScale);
  const ry = Math.max(0.05, Number(cfg.uvRepeatY ?? fallbackScale) || fallbackScale);
  const ox = Number(cfg.uvOffsetX ?? 0) || 0;
  const oy = Number(cfg.uvOffsetY ?? 0) || 0;
  const rot = THREE.MathUtils.degToRad(Number(cfg.uvRotationDeg ?? 0) || 0);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.center.set(0.5, 0.5);
  tex.repeat.set(rx, ry);
  tex.offset.set(ox, oy);
  tex.rotation = rot;
}

export function getProceduralTexture(
  pattern: TexturePatternId,
  baseColorHex: string,
  scale: number,
  maxAnisotropy: number
): THREE.CanvasTexture | null {
  if (pattern === 'none' || typeof document === 'undefined') return null;
  const repeat = Math.max(1, Math.min(12, Math.round(scale || 2)));
  const key = `${pattern}_${baseColorHex}_${repeat}`;
  const existing = textureCache.get(key);
  if (existing) {
    existing.repeat.set(repeat, repeat);
    return existing;
  }

  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = baseColorHex || '#cccccc';
  ctx.fillRect(0, 0, size, size);

  if (pattern === 'checker') {
    const cells = 4;
    const step = size / cells;
    for (let y = 0; y < cells; y++) {
      for (let x = 0; x < cells; x++) {
        ctx.fillStyle = (x + y) % 2 === 0 ? 'rgba(255,255,255,0.22)' : 'rgba(0,0,0,0.26)';
        ctx.fillRect(x * step, y * step, step, step);
      }
    }
  } else if (pattern === 'brushed_metal') {
    for (let y = 0; y < size; y++) {
      const alpha = (((y * 73) % 19) / 19) * 0.16;
      ctx.fillStyle = y % 2 === 0 ? `rgba(255,255,255,${alpha})` : `rgba(0,0,0,${alpha})`;
      ctx.fillRect(0, y, size, 1);
    }
  } else if (pattern === 'carbon_weave') {
    const cell = 16;
    for (let y = 0; y < size; y += cell) {
      for (let x = 0; x < size; x += cell) {
        const alt = ((x / cell + y / cell) | 0) % 2 === 0;
        ctx.fillStyle = alt ? 'rgba(255,255,255,0.14)' : 'rgba(0,0,0,0.34)';
        ctx.fillRect(x, y, cell, cell);
        ctx.fillStyle = alt ? 'rgba(0,0,0,0.2)' : 'rgba(255,255,255,0.08)';
        ctx.fillRect(x + 2, y + 2, cell - 4, cell - 4);
      }
    }
  } else if (pattern === 'wood_grain') {
    for (let y = 0; y < size; y++) {
      const wave = Math.sin(y * 0.08) * 14 + Math.cos(y * 0.21) * 5;
      const shade = 0.08 + Math.abs(Math.sin((y + wave) * 0.14)) * 0.22;
      ctx.fillStyle = `rgba(60, 26, 6, ${shade.toFixed(3)})`;
      ctx.fillRect(0, y, size, 1);
    }
  } else if (pattern === 'marble') {
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 2.5;
    for (let v = 0; v < 6; v++) {
      ctx.beginPath();
      let py = (v / 6) * size;
      ctx.moveTo(0, py);
      for (let x = 0; x <= size; x += 16) {
        py += Math.sin(x * 0.05 + v * 1.9) * 9;
        ctx.lineTo(x, py);
      }
      ctx.stroke();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat, repeat);
  tex.anisotropy = Math.max(1, maxAnisotropy);
  tex.needsUpdate = true;

  textureCache.set(key, tex);
  return tex;
}

function paintCustomArtworkOnCanvas(
  canvas: HTMLCanvasElement,
  img: HTMLImageElement,
  baseColorHex: string
): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const size = canvas.width;
  ctx.clearRect(0, 0, size, size);
  ctx.fillStyle = baseColorHex || '#ffffff';
  ctx.fillRect(0, 0, size, size);

  const iw = img.naturalWidth || img.width || size;
  const ih = img.naturalHeight || img.height || size;
  const scale = Math.min(size / iw, size / ih);
  const dw = iw * scale;
  const dh = ih * scale;
  const dx = (size - dw) / 2;
  const dy = (size - dh) / 2;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, dx, dy, dw, dh);
}

export function getCustomTrayTexture(
  dataUrl: string,
  baseColorHex: string,
  scale: number,
  maxAnisotropy: number,
  onTextureLoaded?: () => void
): THREE.CanvasTexture | null {
  if (!dataUrl || typeof document === 'undefined') return null;
  const repeat = Math.max(1, Math.min(12, Math.round(scale || 1)));
  const bg = baseColorHex || '#ffffff';
  const key = `${dataUrl.slice(0, 64)}_${dataUrl.length}_${bg}`;

  let tex = customTextureCache.get(key);
  if (tex) {
    tex.repeat.set(repeat, repeat);
    tex.anisotropy = Math.max(1, maxAnisotropy);
    return tex;
  }

  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, size, size);
  }

  tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat, repeat);
  tex.anisotropy = Math.max(1, maxAnisotropy);
  tex.needsUpdate = true;
  customTextureCache.set(key, tex);

  const cachedImg = customImageCache.get(dataUrl);
  if (cachedImg && cachedImg.complete && cachedImg.naturalWidth > 0) {
    paintCustomArtworkOnCanvas(canvas, cachedImg, bg);
    tex.needsUpdate = true;
    onTextureLoaded?.();
  } else {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      customImageCache.set(dataUrl, img);
      const currentTex = customTextureCache.get(key);
      if (currentTex) {
        paintCustomArtworkOnCanvas(canvas, img, bg);
        currentTex.needsUpdate = true;
        onTextureLoaded?.();
      }
    };
    img.src = dataUrl;
  }

  return tex;
}

/**
 * Loads linear PBR data textures (normalMap / roughnessMap) using NoColorSpace
 * so tangent normals and roughness values are never gamma-corrupted.
 */
export function getLinearPbrTexture(
  dataUrl: string,
  maxAnisotropy: number,
  onTextureLoaded?: () => void
): THREE.Texture | null {
  if (!dataUrl || typeof document === 'undefined') return null;
  const key = `lin_${dataUrl.slice(0, 64)}_${dataUrl.length}`;
  let tex = pbrDataTextureCache.get(key);
  if (tex) {
    tex.anisotropy = Math.max(1, maxAnisotropy);
    return tex;
  }

  const canvas = document.createElement('canvas');
  canvas.width = 4;
  canvas.height = 4;
  tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = Math.max(1, maxAnisotropy);
  pbrDataTextureCache.set(key, tex);

  const img = new Image();
  img.crossOrigin = 'anonymous';
  img.onload = () => {
    const current = pbrDataTextureCache.get(key);
    if (current) {
      current.image = img;
      current.colorSpace = THREE.NoColorSpace;
      current.needsUpdate = true;
      onTextureLoaded?.();
    }
  };
  img.src = dataUrl;
  return tex;
}

export function buildPhysicalMaterialFromConfig(
  cfg: Material3DConfig,
  isSoftwareGl: boolean,
  maxAnisotropy: number,
  onTextureLoaded?: () => void
): THREE.MeshPhysicalMaterial {
  const customTex = cfg.customTextureUrl
    ? getCustomTrayTexture(
        cfg.customTextureUrl,
        cfg.color || '#ffffff',
        cfg.patternScale || 1,
        maxAnisotropy,
        onTextureLoaded
      )
    : null;
  const procTex = !customTex
    ? getProceduralTexture(cfg.pattern, cfg.color, cfg.patternScale, maxAnisotropy)
    : null;
  const baseTex = customTex || procTex;

  if (baseTex) {
    const fallbackScale = customTex ? cfg.uvRepeatX ?? 1 : cfg.patternScale || 2;
    const tx = customTex
      ? getUvClonedOrDirect(baseTex, cfg, 1)
      : getUvClonedOrDirect(baseTex, cfg, fallbackScale);
    const normalMap = cfg.normalMapUrl
      ? getLinearPbrTexture(cfg.normalMapUrl, maxAnisotropy, onTextureLoaded)
      : null;
    const roughnessMap = cfg.roughnessMapUrl
      ? getLinearPbrTexture(cfg.roughnessMapUrl, maxAnisotropy, onTextureLoaded)
      : null;
    if (normalMap) applyUvTransform(normalMap, cfg, 1);
    if (roughnessMap) applyUvTransform(roughnessMap, cfg, 1);

    const useTrans = !isSoftwareGl && cfg.transmission > 0.02;
    const fallbackGlassOpacity =
      isSoftwareGl && cfg.transmission > 0.1
        ? Math.max(0.28, Math.min(cfg.opacity, 1 - cfg.transmission * 0.65))
        : cfg.opacity;
    const isTransparent =
      cfg.opacity < 0.99 || (isSoftwareGl && cfg.transmission > 0.1);
    const nScale = THREE.MathUtils.clamp(cfg.normalScale ?? 1, 0, 3);

    return new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#ffffff'),
      map: tx,
      normalMap: normalMap || undefined,
      normalScale: new THREE.Vector2(nScale, nScale),
      roughnessMap: roughnessMap || undefined,
      metalness: THREE.MathUtils.clamp(cfg.metalness, 0, 1),
      roughness: roughnessMap
        ? 1.0
        : THREE.MathUtils.clamp(cfg.roughness, 0.02, 1),
      clearcoat: THREE.MathUtils.clamp(cfg.clearcoat, 0, 1),
      clearcoatRoughness: THREE.MathUtils.clamp(cfg.clearcoatRoughness, 0.02, 1),
      transmission: useTrans ? THREE.MathUtils.clamp(cfg.transmission, 0, 1) : 0,
      thickness: useTrans ? 1.2 : 0,
      ior: THREE.MathUtils.clamp(cfg.ior || 1.5, 1, 2.4),
      opacity: THREE.MathUtils.clamp(fallbackGlassOpacity, 0.05, 1),
      transparent: isTransparent,
      emissive: new THREE.Color(cfg.emissive || '#000000'),
      emissiveIntensity: Math.max(0, cfg.emissiveIntensity || 0),
      anisotropy:
        cfg.presetId === 'brushed_aluminum' || cfg.pattern === 'brushed_metal'
          ? 0.8
          : 0,
      flatShading: Boolean(cfg.flatShading),
      side: cfg.doubleSided ? THREE.DoubleSide : THREE.FrontSide,
      envMapIntensity: 1.15,
    });
  }

  const normalMap = cfg.normalMapUrl
    ? getLinearPbrTexture(cfg.normalMapUrl, maxAnisotropy, onTextureLoaded)
    : null;
  const roughnessMap = cfg.roughnessMapUrl
    ? getLinearPbrTexture(cfg.roughnessMapUrl, maxAnisotropy, onTextureLoaded)
    : null;
  if (normalMap) applyUvTransform(normalMap, cfg, 1);
  if (roughnessMap) applyUvTransform(roughnessMap, cfg, 1);

  const useTrans = !isSoftwareGl && cfg.transmission > 0.02;
  const fallbackGlassOpacity =
    isSoftwareGl && cfg.transmission > 0.1
      ? Math.max(0.28, Math.min(cfg.opacity, 1 - cfg.transmission * 0.65))
      : cfg.opacity;
  const isTransparent =
    cfg.opacity < 0.99 || (isSoftwareGl && cfg.transmission > 0.1);
  const nScale = THREE.MathUtils.clamp(cfg.normalScale ?? 1, 0, 3);

  return new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(cfg.color),
    normalMap: normalMap || undefined,
    normalScale: new THREE.Vector2(nScale, nScale),
    roughnessMap: roughnessMap || undefined,
    metalness: THREE.MathUtils.clamp(cfg.metalness, 0, 1),
    roughness: roughnessMap
      ? 1.0
      : THREE.MathUtils.clamp(cfg.roughness, 0.02, 1),
    clearcoat: THREE.MathUtils.clamp(cfg.clearcoat, 0, 1),
    clearcoatRoughness: THREE.MathUtils.clamp(cfg.clearcoatRoughness, 0.02, 1),
    transmission: useTrans ? THREE.MathUtils.clamp(cfg.transmission, 0, 1) : 0,
    thickness: useTrans ? 1.2 : 0,
    ior: THREE.MathUtils.clamp(cfg.ior || 1.5, 1, 2.4),
    opacity: THREE.MathUtils.clamp(fallbackGlassOpacity, 0.05, 1),
    transparent: isTransparent,
    emissive: new THREE.Color(cfg.emissive || '#000000'),
    emissiveIntensity: Math.max(0, cfg.emissiveIntensity || 0),
    anisotropy:
      cfg.presetId === 'brushed_aluminum' || cfg.pattern === 'brushed_metal'
        ? 0.8
        : 0,
    flatShading: Boolean(cfg.flatShading),
    side: cfg.doubleSided ? THREE.DoubleSide : THREE.FrontSide,
    envMapIntensity: 1.15,
  });
}

function getUvClonedOrDirect(
  tex: THREE.Texture,
  cfg: Material3DConfig,
  fallbackScale: number
): THREE.Texture {
  const rx = Math.max(0.05, Number(cfg.uvRepeatX ?? fallbackScale) || fallbackScale);
  const ry = Math.max(0.05, Number(cfg.uvRepeatY ?? fallbackScale) || fallbackScale);
  const ox = Number(cfg.uvOffsetX ?? 0) || 0;
  const oy = Number(cfg.uvOffsetY ?? 0) || 0;
  const rot = THREE.MathUtils.degToRad(Number(cfg.uvRotationDeg ?? 0) || 0);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.center.set(0.5, 0.5);
  tex.repeat.set(rx, ry);
  tex.offset.set(ox, oy);
  tex.rotation = rot;
  return tex;
}

export function disposeCachedProceduralTextures(): void {
  for (const tex of textureCache.values()) {
    tex.dispose();
  }
  textureCache.clear();
  for (const tex of customTextureCache.values()) {
    tex.dispose();
  }
  customTextureCache.clear();
  for (const tex of pbrDataTextureCache.values()) {
    tex.dispose();
  }
  pbrDataTextureCache.clear();
  customImageCache.clear();
}
