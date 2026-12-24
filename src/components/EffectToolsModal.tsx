import React, { useEffect, useRef, useState } from 'react';
import * as fabric from 'fabric';
import { X, Sparkles } from 'lucide-react';
import { ThemeMode } from '../types';
import { disableObjectCaching, ensureObjectId } from '../utils/canvasHelpers';
import { hexToRgb, normalizeHex, rgbToHex } from '../utils/colorConversion';
import { applyExtrudeParamsToTarget } from '../utils/extrudeHelpers';
import { ENVELOPE_PRESETS, applyEnvelopePresetToTarget } from '../utils/envelopeHelpers';
import {
  DEFAULT_EMBOSS_PARAMS,
  EmbossParams,
  applyEmbossParamsToTarget,
  applyEmbossToCanvas,
  extractTargetEmbossForUi,
  removeEmbossFromTarget,
  sampleCanvasPixelHex,
} from '../utils/embossHelpers';
import { EmbossControlsPanel } from './EmbossControlsPanel';
import {
  DEFAULT_ROTATE3D_PARAMS,
  Rotate3DParams,
  applyRotate3DParamsToTarget,
  applyRotate3DToCanvas,
  extractTargetRotate3DForUi,
  removeRotate3DFromTarget,
} from '../utils/rotate3dHelpers';
import { Rotate3DControlsPanel } from './Rotate3DControlsPanel';
import {
  CylinderParams,
  DEFAULT_CYLINDER_PARAMS,
  applyCylinderParamsToTarget,
  applyCylinderToCanvas,
  extractTargetCylinderForUi,
  removeCylinderFromTarget,
} from '../utils/cylinderHelpers';
import { CylinderControlsPanel } from './CylinderControlsPanel';
import {
  DEFAULT_PAGE_CURL_PARAMS,
  PageCurlParams,
  applyPageCurlParamsToTarget,
  applyPageCurlToCanvas,
  extractTargetPageCurlForUi,
  removePageCurlFromTarget,
} from '../utils/pageCurlHelpers';
import { PageCurlControlsPanel } from './PageCurlControlsPanel';
import {
  DEFAULT_PINCH_PUNCH_PARAMS,
  PinchPunchParams,
  applyPinchPunchParamsToTarget,
  applyPinchPunchToCanvas,
  extractTargetPinchPunchForUi,
  removePinchPunchFromTarget,
} from '../utils/pinchPunchHelpers';
import { PinchPunchControlsPanel } from './PinchPunchControlsPanel';
import {
  DEFAULT_SPHERE_PARAMS,
  SphereParams,
  applySphereParamsToTarget,
  applySphereToCanvas,
  extractTargetSphereForUi,
  removeSphereFromTarget,
} from '../utils/sphereHelpers';
import { SphereControlsPanel } from './SphereControlsPanel';
import {
  DEFAULT_ZIG_ZAG_PARAMS,
  ZigZagParams,
  applyZigZagParamsToTarget,
  applyZigZagToCanvas,
  extractTargetZigZagForUi,
  removeZigZagFromTarget,
} from '../utils/zigZagHelpers';
import { ZigZagControlsPanel } from './ZigZagControlsPanel';
import { CornersPropertiesPanel } from './CornersPropertiesPanel';
import {
  CornersConfig,
  DEFAULT_CORNERS_CONFIG,
  applyCornersToCanvasSelection,
  canApplyCornersToObject,
  extractExistingCornersConfig,
} from '../utils/cornersEngine';
import { UnitType } from '../utils/units';
import {
  BlurEffectId,
  BlurEffectParams,
  DEFAULT_BLUR_PARAMS,
  FeatherEdgeMode,
  RadialBlurMode,
  applyBlurEffect,
  detectBlurEffectId,
  getBlurAmountLabel,
} from '../utils/blurEffectsEngine';
import {
  CameraEffectId,
  CameraEffectsState,
  applyCameraEffect,
  createDefaultCameraState,
  detectCameraEffectId,
  isCameraEffectEnabled,
} from '../utils/cameraEffectsEngine';
import { CameraControlsPanel, LightingPreviewOverlay } from './CameraControlsPanel';
import {
  EffectParamValues,
  EffectSchema,
  detectCatalogEffectSchema,
  getDefaultEffectValues,
} from '../utils/effectsCatalog';
import { applyCatalogEffect } from '../utils/corelEffectsEngine';
import { EffectsPropertyPanel } from './EffectsPropertyPanel';

export type EffectDialogState =
  | null
  | { kind: 'flatten_effects' }
  | { kind: 'bevel' }
  | { kind: 'blend' }
  | { kind: 'contour' }
  | { kind: 'envelope' }
  | { kind: 'extrude' }
  | { kind: 'lens' }
  | { kind: 'photococktail' }
  | { kind: 'pointillizer' }
  | { kind: 'filter'; category: string; effectName: string };

interface EffectToolsModalProps {
  dialog: EffectDialogState;
  onClose: () => void;
  canvas: fabric.Canvas | null;
  selectedObject: fabric.FabricObject | null;
  theme?: ThemeMode;
  documentUnit?: UnitType;
  onFlattenToRaster?: () => void;
  onCanvasUpdated: (label: string) => void;
  onToast?: (msg: string) => void;
  inline?: boolean;
}

function interpolateHex(hexA: string, hexB: string, t: number): string {
  const a = hexToRgb(normalizeHex(hexA) || '#00a651');
  const b = hexToRgb(normalizeHex(hexB) || '#0078d7');
  return rgbToHex(
    a.r + (b.r - a.r) * t,
    a.g + (b.g - a.g) * t,
    a.b + (b.b - a.b) * t
  );
}

function clamp255(v: number): number {
  return v < 0 ? 0 : v > 255 ? 255 : Math.round(v);
}

function hslToRgbTuple(hDeg: number, s: number, l: number): [number, number, number] {
  const h = (((hDeg % 360) + 360) % 360) / 360;
  if (s === 0) {
    const val = clamp255(l * 255);
    return [val, val, val];
  }
  const hue2rgb = (p: number, q: number, t: number) => {
    let tt = t;
    if (tt < 0) tt += 1;
    if (tt > 1) tt -= 1;
    if (tt < 1 / 6) return p + (q - p) * 6 * tt;
    if (tt < 1 / 2) return q;
    if (tt < 2 / 3) return p + (q - p) * (2 / 3 - tt) * 6;
    return p;
  };
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  return [
    clamp255(hue2rgb(p, q, h + 1 / 3) * 255),
    clamp255(hue2rgb(p, q, h) * 255),
    clamp255(hue2rgb(p, q, h - 1 / 3) * 255),
  ];
}

function applyConvolution3x3(
  orig: Uint8ClampedArray,
  data: Uint8ClampedArray,
  w: number,
  h: number,
  kernel: number[],
  bias = 0,
  preserveTransparent = true
): void {
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const di = (y * w + x) * 4;
      if (preserveTransparent && orig[di + 3] === 0) continue;
      let r = bias;
      let g = bias;
      let b = bias;
      let kIdx = 0;
      for (let ky = -1; ky <= 1; ky++) {
        for (let kx = -1; kx <= 1; kx++) {
          const idx = ((y + ky) * w + (x + kx)) * 4;
          const kv = kernel[kIdx++];
          r += orig[idx] * kv;
          g += orig[idx + 1] * kv;
          b += orig[idx + 2] * kv;
        }
      }
      data[di] = clamp255(r);
      data[di + 1] = clamp255(g);
      data[di + 2] = clamp255(b);
    }
  }
}

function applyRankFilter3x3(
  orig: Uint8ClampedArray,
  data: Uint8ClampedArray,
  w: number,
  h: number,
  mode: 'median' | 'min' | 'max',
  blendRatio = 1
): void {
  const rs = new Array<number>(9);
  const gs = new Array<number>(9);
  const bs = new Array<number>(9);
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const di = (y * w + x) * 4;
      if (orig[di + 3] === 0) continue;
      let n = 0;
      for (let ky = -1; ky <= 1; ky++) {
        for (let kx = -1; kx <= 1; kx++) {
          const idx = ((y + ky) * w + (x + kx)) * 4;
          rs[n] = orig[idx];
          gs[n] = orig[idx + 1];
          bs[n] = orig[idx + 2];
          n++;
        }
      }
      rs.sort((a, b) => a - b);
      gs.sort((a, b) => a - b);
      bs.sort((a, b) => a - b);
      const pick = mode === 'min' ? 0 : mode === 'max' ? 8 : 4;
      data[di] = clamp255(orig[di] + (rs[pick] - orig[di]) * blendRatio);
      data[di + 1] = clamp255(orig[di + 1] + (gs[pick] - orig[di + 1]) * blendRatio);
      data[di + 2] = clamp255(orig[di + 2] + (bs[pick] - orig[di + 2]) * blendRatio);
    }
  }
}

function applyPixelEffectToCanvas(
  srcCanvas: HTMLCanvasElement,
  effectName: string,
  category: string,
  amount: number // 0..100
): HTMLCanvasElement {
  const w = Math.max(1, srcCanvas.width);
  const h = Math.max(1, srcCanvas.height);
  const out = document.createElement('canvas');
  out.width = w;
  out.height = h;
  const ctx = out.getContext('2d')!;
  const norm = Math.max(0, Math.min(1, amount / 100));
  const eff = effectName.toLowerCase();
  const cat = category.toLowerCase();

  // 1. BLUR EFFECTS (Tune Blur, Directional Smooth, Feather, Gaussian Blur, Jaggy Despeckle, Low Pass, Motion Blur, Radial Blur, Smart Blur, Smooth, Soften, Zoom)
  if (eff.includes('feather')) {
    // Feather soft-edges: progressively fade alpha inward from canvas bounds and existing transparent borders
    ctx.drawImage(srcCanvas, 0, 0);
    const fImg = ctx.getImageData(0, 0, w, h);
    const fd = fImg.data;
    const rad = Math.max(4, Math.round(6 + norm * Math.min(w, h) * 0.28));
    // First blur alpha mask via offscreen canvas for smooth contour feathering on cutouts too
    const maskC = document.createElement('canvas');
    maskC.width = w;
    maskC.height = h;
    const mctx = maskC.getContext('2d')!;
    mctx.filter = `blur(${(rad * 0.45).toFixed(1)}px)`;
    mctx.drawImage(srcCanvas, 0, 0);
    const md = mctx.getImageData(0, 0, w, h).data;
    for (let y = 0; y < h; y++) {
      const edgeY = Math.min(y + 1, h - y) / rad;
      for (let x = 0; x < w; x++) {
        const idx = (y * w + x) * 4;
        if (fd[idx + 3] === 0) continue;
        const edgeX = Math.min(x + 1, w - x) / rad;
        const rectMask = Math.min(1, edgeX) * Math.min(1, edgeY);
        const softAlpha = Math.min(fd[idx + 3], md[idx + 3]) * rectMask;
        fd[idx + 3] = clamp255(softAlpha);
      }
    }
    ctx.putImageData(fImg, 0, 0);
    return out;
  }

  if (eff.includes('soften') || eff.includes('tune blur')) {
    // Soften / Tune Blur: blend soft Gaussian glow/blur cleanly with original detail
    const px = eff.includes('tune blur') ? 1.5 + norm * 10 : 2 + norm * 14;
    const blurC = document.createElement('canvas');
    blurC.width = w;
    blurC.height = h;
    const bctx = blurC.getContext('2d')!;
    bctx.filter = `blur(${px.toFixed(1)}px)`;
    bctx.drawImage(srcCanvas, 0, 0);
    const bData = bctx.getImageData(0, 0, w, h).data;
    ctx.drawImage(srcCanvas, 0, 0);
    const oImg = ctx.getImageData(0, 0, w, h);
    const od = oImg.data;
    const blendAmt = eff.includes('soften') ? 0.35 + norm * 0.48 : 0.25 + norm * 0.72;
    for (let i = 0; i < od.length; i += 4) {
      if (od[i + 3] === 0) continue;
      if (eff.includes('soften')) {
        // Screen-tinted dreamy soften glow
        const screenR = 255 - ((255 - od[i]) * (255 - bData[i])) / 255;
        const screenG = 255 - ((255 - od[i + 1]) * (255 - bData[i + 1])) / 255;
        const screenB = 255 - ((255 - od[i + 2]) * (255 - bData[i + 2])) / 255;
        od[i] = clamp255(od[i] * (1 - blendAmt) + (bData[i] * 0.65 + screenR * 0.35) * blendAmt);
        od[i + 1] = clamp255(od[i + 1] * (1 - blendAmt) + (bData[i + 1] * 0.65 + screenG * 0.35) * blendAmt);
        od[i + 2] = clamp255(od[i + 2] * (1 - blendAmt) + (bData[i + 2] * 0.65 + screenB * 0.35) * blendAmt);
      } else {
        // Tune Blur: adaptive edge-weighted blend
        const diff = (Math.abs(od[i] - bData[i]) + Math.abs(od[i + 1] - bData[i + 1]) + Math.abs(od[i + 2] - bData[i + 2])) / 765;
        const localW = blendAmt * Math.max(0.25, 1 - diff * 1.6);
        od[i] = clamp255(od[i] + (bData[i] - od[i]) * localW);
        od[i + 1] = clamp255(od[i + 1] + (bData[i + 1] - od[i + 1]) * localW);
        od[i + 2] = clamp255(od[i + 2] + (bData[i + 2] - od[i + 2]) * localW);
      }
    }
    ctx.putImageData(oImg, 0, 0);
    return out;
  }

  if (eff.includes('smart blur')) {
    // Edge-preserving bilateral-like blur (smooths flat tones while keeping crisp edges)
    const blurC = document.createElement('canvas');
    blurC.width = w;
    blurC.height = h;
    const bctx = blurC.getContext('2d')!;
    bctx.filter = `blur(${(1.5 + norm * 7).toFixed(1)}px)`;
    bctx.drawImage(srcCanvas, 0, 0);
    const bData = bctx.getImageData(0, 0, w, h).data;
    ctx.drawImage(srcCanvas, 0, 0);
    const oImg = ctx.getImageData(0, 0, w, h);
    const od = oImg.data;
    const threshold = 18 + norm * 55;
    for (let i = 0; i < od.length; i += 4) {
      if (od[i + 3] === 0) continue;
      const d = (Math.abs(od[i] - bData[i]) + Math.abs(od[i + 1] - bData[i + 1]) + Math.abs(od[i + 2] - bData[i + 2])) / 3;
      const wKeep = Math.max(0, 1 - d / threshold);
      od[i] = clamp255(od[i] + (bData[i] - od[i]) * wKeep);
      od[i + 1] = clamp255(od[i + 1] + (bData[i + 1] - od[i + 1]) * wKeep);
      od[i + 2] = clamp255(od[i + 2] + (bData[i + 2] - od[i + 2]) * wKeep);
    }
    ctx.putImageData(oImg, 0, 0);
    return out;
  }

  if (
    eff.includes('gaussian blur') ||
    eff.includes('low pass') ||
    eff.includes('smooth') ||
    eff.includes('directional smooth') ||
    eff.includes('underpainting')
  ) {
    const px = eff.includes('directional smooth') ? norm * 8 : eff.includes('low pass') ? norm * 12 : norm * 14;
    ctx.filter = `blur(${px.toFixed(1)}px)`;
    ctx.drawImage(srcCanvas, 0, 0);
    if (eff.includes('underpainting')) {
      ctx.filter = 'none';
      ctx.globalCompositeOperation = 'source-atop';
      ctx.fillStyle = `rgba(245, 240, 225, ${(norm * 0.16).toFixed(2)})`;
      ctx.fillRect(0, 0, w, h);
      ctx.globalCompositeOperation = 'source-over';
    }
    return out;
  }

  if (eff.includes('motion blur') || eff.includes('zoom') || eff.includes('wind')) {
    const steps = eff.includes('wind') ? 10 : 8;
    ctx.drawImage(srcCanvas, 0, 0);
    ctx.globalAlpha = eff.includes('wind') ? 0.2 : 0.25;
    for (let i = 0; i < steps; i++) {
      const dx = eff.includes('zoom')
        ? 0
        : eff.includes('wind')
        ? i * norm * 3.8
        : (i - steps / 2) * norm * 3.5;
      const scale = eff.includes('zoom') ? 1 + (i - steps / 2) * norm * 0.035 : 1;
      ctx.save();
      ctx.translate(w / 2 + dx, h / 2);
      ctx.scale(scale, scale);
      ctx.drawImage(srcCanvas, -w / 2, -h / 2);
      ctx.restore();
    }
    ctx.globalAlpha = 1;
    return out;
  }

  if (eff.includes('radial blur')) {
    ctx.drawImage(srcCanvas, 0, 0);
    ctx.globalAlpha = 0.22;
    const steps = 8;
    for (let i = 0; i < steps; i++) {
      const ang = ((i - steps / 2) * norm * 6 * Math.PI) / 180;
      ctx.save();
      ctx.translate(w / 2, h / 2);
      ctx.rotate(ang);
      ctx.drawImage(srcCanvas, -w / 2, -h / 2);
      ctx.restore();
    }
    ctx.globalAlpha = 1;
    return out;
  }

  // 2. ADJUST / COLOR EFFECTS (CSS Fast-paths + Pixel Curves)
  if (eff.includes('brightness') || eff.includes('color balance') || eff.includes('hue') || eff.includes('photo filter')) {
    if (eff.includes('brightness')) {
      const bright = 0.75 + norm * 0.75;
      const contrast = 0.85 + norm * 0.65;
      ctx.filter = `brightness(${bright.toFixed(2)}) contrast(${contrast.toFixed(2)})`;
      ctx.drawImage(srcCanvas, 0, 0);
      return out;
    }
    if (eff.includes('hue')) {
      const hueDeg = Math.round((norm - 0.5) * 360);
      const sat = 0.6 + norm * 1.4;
      ctx.filter = `hue-rotate(${hueDeg}deg) saturate(${sat.toFixed(2)})`;
      ctx.drawImage(srcCanvas, 0, 0);
      return out;
    }
    if (eff.includes('photo filter')) {
      ctx.drawImage(srcCanvas, 0, 0);
      ctx.globalCompositeOperation = 'source-atop';
      ctx.fillStyle = `rgba(255, 168, 52, ${(norm * 0.45).toFixed(2)})`;
      ctx.fillRect(0, 0, w, h);
      ctx.globalCompositeOperation = 'source-over';
      return out;
    }
    // Color Balance
    ctx.drawImage(srcCanvas, 0, 0);
    const id = ctx.getImageData(0, 0, w, h);
    const d = id.data;
    const warm = (norm - 0.5) * 70;
    for (let i = 0; i < d.length; i += 4) {
      if (d[i + 3] === 0) continue;
      d[i] = clamp255(d[i] + warm);
      d[i + 2] = clamp255(d[i + 2] - warm);
    }
    ctx.putImageData(id, 0, 0);
    return out;
  }

  // Draw base image for pixel operations
  ctx.drawImage(srcCanvas, 0, 0);
  const imgData = ctx.getImageData(0, 0, w, h);
  const data = imgData.data;
  const orig = new Uint8ClampedArray(data);

  // 3. GAMMA & AUTO EQUALIZE
  if (eff.includes('gamma')) {
    const gamma = Math.max(0.25, 0.35 + norm * 2.1);
    const inv = 1 / gamma;
    for (let i = 0; i < data.length; i += 4) {
      if (data[i + 3] === 0) continue;
      data[i] = clamp255(Math.pow(data[i] / 255, inv) * 255);
      data[i + 1] = clamp255(Math.pow(data[i + 1] / 255, inv) * 255);
      data[i + 2] = clamp255(Math.pow(data[i + 2] / 255, inv) * 255);
    }
    ctx.putImageData(imgData, 0, 0);
    return out;
  }

  if (eff.includes('auto equalize')) {
    let minL = 255;
    let maxL = 0;
    for (let i = 0; i < data.length; i += 4) {
      if (data[i + 3] < 10) continue;
      const lum = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
      if (lum < minL) minL = lum;
      if (lum > maxL) maxL = lum;
    }
    const span = Math.max(10, maxL - minL);
    for (let i = 0; i < data.length; i += 4) {
      if (data[i + 3] === 0) continue;
      for (let c = 0; c < 3; c++) {
        const stretched = ((orig[i + c] - minL) / span) * 255;
        data[i + c] = clamp255(orig[i + c] + (stretched - orig[i + c]) * norm);
      }
    }
    ctx.putImageData(imgData, 0, 0);
    return out;
  }

  // 4. TRANSFORM & COLOR TRANSFORM
  if (eff.includes('invert')) {
    for (let i = 0; i < data.length; i += 4) {
      if (data[i + 3] === 0) continue;
      data[i] = clamp255(orig[i] + (255 - orig[i] - orig[i]) * norm);
      data[i + 1] = clamp255(orig[i + 1] + (255 - orig[i + 1] - orig[i + 1]) * norm);
      data[i + 2] = clamp255(orig[i + 2] + (255 - orig[i + 2] - orig[i + 2]) * norm);
    }
    ctx.putImageData(imgData, 0, 0);
    return out;
  }

  if (eff.includes('deinterlace')) {
    const step = norm > 0.5 ? 2 : 1;
    for (let y = 1; y < h - 1; y += 2) {
      for (let x = 0; x < w; x++) {
        const di = (y * w + x) * 4;
        const up = ((y - step) * w + x) * 4;
        const dn = (Math.min(h - 1, y + step) * w + x) * 4;
        data[di] = clamp255((orig[up] + orig[dn]) * 0.5);
        data[di + 1] = clamp255((orig[up + 1] + orig[dn + 1]) * 0.5);
        data[di + 2] = clamp255((orig[up + 2] + orig[dn + 2]) * 0.5);
      }
    }
    ctx.putImageData(imgData, 0, 0);
    return out;
  }

  if (eff.includes('time machine')) {
    // Vintage photographic plate / aged film: warm faded amber-sepia curve + fine grain + subtle edge age
    const cx = w / 2;
    const cy = h / 2;
    const maxR = Math.hypot(cx, cy) || 1;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4;
        if (orig[i + 3] === 0) continue;
        const r = orig[i];
        const g = orig[i + 1];
        const b = orig[i + 2];
        const lum = 0.299 * r + 0.587 * g + 0.114 * b;
        // Fade blacks up (film lift) and warm highlights
        const agedR = Math.min(255, lum * 1.08 + 28 * norm);
        const agedG = Math.min(255, lum * 0.96 + 18 * norm);
        const agedB = Math.min(255, lum * 0.74 + 10 * norm);
        const grain = (Math.sin(x * 12.9898 + y * 78.233) * 43758.5453 % 1 - 0.5) * 28 * norm;
        const dist = Math.hypot(x - cx, y - cy) / maxR;
        const edgeFade = 1 - Math.pow(dist, 2.2) * (0.42 * norm);
        data[i] = clamp255((r + (agedR - r) * norm) * edgeFade + grain);
        data[i + 1] = clamp255((g + (agedG - g) * norm) * edgeFade + grain);
        data[i + 2] = clamp255((b + (agedB - b) * norm) * edgeFade + grain);
      }
    }
    ctx.putImageData(imgData, 0, 0);
    return out;
  }

  if (eff.includes('sepia')) {
    for (let i = 0; i < data.length; i += 4) {
      const r = orig[i];
      const g = orig[i + 1];
      const b = orig[i + 2];
      const sr = Math.min(255, 0.393 * r + 0.769 * g + 0.189 * b);
      const sg = Math.min(255, 0.349 * r + 0.686 * g + 0.168 * b);
      const sb = Math.min(255, 0.272 * r + 0.534 * g + 0.131 * b);
      data[i] = clamp255(r + (sr - r) * norm);
      data[i + 1] = clamp255(g + (sg - g) * norm);
      data[i + 2] = clamp255(b + (sb - b) * norm);
    }
    ctx.putImageData(imgData, 0, 0);
    return out;
  }

  if (eff.includes('colorize')) {
    const hue = norm * 360;
    const [tr, tg, tb] = hslToRgbTuple(hue, 0.75, 0.5);
    for (let i = 0; i < data.length; i += 4) {
      if (data[i + 3] === 0) continue;
      const lum = (0.299 * orig[i] + 0.587 * orig[i + 1] + 0.114 * orig[i + 2]) / 255;
      data[i] = clamp255(tr * lum * 1.45);
      data[i + 1] = clamp255(tg * lum * 1.45);
      data[i + 2] = clamp255(tb * lum * 1.45);
    }
    ctx.putImageData(imgData, 0, 0);
    return out;
  }

  if (eff.includes('psychedelic')) {
    for (let i = 0; i < data.length; i += 4) {
      if (data[i + 3] === 0) continue;
      const lum = (0.299 * orig[i] + 0.587 * orig[i + 1] + 0.114 * orig[i + 2]) / 255;
      const [pr, pg, pb] = hslToRgbTuple((lum * 360 * (1 + norm * 2.5)) % 360, 0.95, 0.55);
      data[i] = pr;
      data[i + 1] = pg;
      data[i + 2] = pb;
    }
    ctx.putImageData(imgData, 0, 0);
    return out;
  }

  if (eff.includes('bit planes')) {
    const shift = Math.max(1, Math.min(7, Math.round(2 + norm * 5)));
    const mask = (0xff << shift) & 0xff;
    const scale = 255 / Math.max(1, mask);
    for (let i = 0; i < data.length; i += 4) {
      if (data[i + 3] === 0) continue;
      data[i] = clamp255((orig[i] & mask) * scale);
      data[i + 1] = clamp255((orig[i + 1] & mask) * scale);
      data[i + 2] = clamp255((orig[i + 2] & mask) * scale);
    }
    ctx.putImageData(imgData, 0, 0);
    return out;
  }

  if (eff.includes('posterize') || eff.includes('crafts') || eff.includes('kids play')) {
    const levels = Math.max(2, Math.round(10 - norm * 7.5));
    const step = 255 / (levels - 1);
    for (let i = 0; i < data.length; i += 4) {
      if (data[i + 3] === 0) continue;
      data[i] = clamp255(Math.round(orig[i] / step) * step);
      data[i + 1] = clamp255(Math.round(orig[i + 1] / step) * step);
      data[i + 2] = clamp255(Math.round(orig[i + 2] / step) * step);
      if (eff.includes('kids play') || eff.includes('crafts')) {
        // Extra vibrant saturation pop
        const avg = (data[i] + data[i + 1] + data[i + 2]) / 3;
        data[i] = clamp255(avg + (data[i] - avg) * 1.35);
        data[i + 1] = clamp255(avg + (data[i + 1] - avg) * 1.35);
        data[i + 2] = clamp255(avg + (data[i + 2] - avg) * 1.35);
      }
    }
    ctx.putImageData(imgData, 0, 0);
    return out;
  }

  if (eff.includes('solarize')) {
    const thresh = Math.round(255 * (1 - norm * 0.78));
    for (let i = 0; i < data.length; i += 4) {
      if (data[i] > thresh) data[i] = 255 - data[i];
      if (data[i + 1] > thresh) data[i + 1] = 255 - data[i + 1];
      if (data[i + 2] > thresh) data[i + 2] = 255 - data[i + 2];
    }
    ctx.putImageData(imgData, 0, 0);
    return out;
  }

  if (eff.includes('threshold')) {
    const thresh = Math.round(25 + norm * 205);
    for (let i = 0; i < data.length; i += 4) {
      if (orig[i + 3] === 0) continue;
      const lum = 0.299 * orig[i] + 0.587 * orig[i + 1] + 0.114 * orig[i + 2];
      const v = lum >= thresh ? 255 : 0;
      data[i] = v;
      data[i + 1] = v;
      data[i + 2] = v;
    }
    ctx.putImageData(imgData, 0, 0);
    return out;
  }

  // 5. NOISE & CORRECTION FILTERS (Note: check 'remove noise' / 'tune noise' / '3-d stereo noise' / 'median' BEFORE 'add noise'!)
  if (eff.includes('tune noise')) {
    const tmp = new Uint8ClampedArray(orig);
    applyRankFilter3x3(orig, tmp, w, h, 'median', 0.45 + norm * 0.55);
    const edgeThresh = 18 + (1 - norm) * 42;
    for (let i = 0; i < data.length; i += 4) {
      if (orig[i + 3] === 0) continue;
      const diff = (Math.abs(orig[i] - tmp[i]) + Math.abs(orig[i + 1] - tmp[i + 1]) + Math.abs(orig[i + 2] - tmp[i + 2])) / 3;
      const blend = diff > edgeThresh ? norm * 0.25 : 0.45 + norm * 0.55;
      data[i] = clamp255(orig[i] + (tmp[i] - orig[i]) * blend);
      data[i + 1] = clamp255(orig[i + 1] + (tmp[i + 1] - orig[i + 1]) * blend);
      data[i + 2] = clamp255(orig[i + 2] + (tmp[i + 2] - orig[i + 2]) * blend);
    }
    ctx.putImageData(imgData, 0, 0);
    return out;
  }
  if (eff.includes('3-d stereo noise')) {
    const stripW = Math.max(18, Math.round(w / 6));
    const maxShift = Math.max(3, Math.round(4 + norm * 10));
    const grain = new Float32Array(w * h);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const idx = (y * w + x) * 4;
        if (x < stripW) {
          grain[y * w + x] = (Math.random() - 0.5) * (65 + norm * 140);
        } else {
          const lum = (0.299 * orig[idx] + 0.587 * orig[idx + 1] + 0.114 * orig[idx + 2]) / 255;
          const shift = Math.round(lum * maxShift);
          const sx = Math.max(0, x - stripW + shift);
          grain[y * w + x] = grain[y * w + sx];
        }
        if (orig[idx + 3] === 0) continue;
        const n = grain[y * w + x];
        data[idx] = clamp255(orig[idx] + n);
        data[idx + 1] = clamp255(orig[idx + 1] + n);
        data[idx + 2] = clamp255(orig[idx + 2] + n);
      }
    }
    ctx.putImageData(imgData, 0, 0);
    return out;
  }
  if (
    eff.includes('remove noise') ||
    eff.includes('remove moire') ||
    eff.includes('remove moiré') ||
    eff.includes('median') ||
    eff.includes('dust & scratch') ||
    eff.includes('dust and scratch') ||
    eff.includes('jaggy despeckle')
  ) {
    applyRankFilter3x3(orig, data, w, h, 'median', 0.35 + norm * 0.65);
    ctx.putImageData(imgData, 0, 0);
    return out;
  }
  if (eff.includes('maximum')) {
    applyRankFilter3x3(orig, data, w, h, 'max', 0.3 + norm * 0.7);
    ctx.putImageData(imgData, 0, 0);
    return out;
  }
  if (eff.includes('minimum')) {
    applyRankFilter3x3(orig, data, w, h, 'min', 0.3 + norm * 0.7);
    ctx.putImageData(imgData, 0, 0);
    return out;
  }
  if (eff.includes('add noise')) {
    const spread = norm * 110;
    for (let i = 0; i < data.length; i += 4) {
      if (data[i + 3] === 0) continue;
      const n = (Math.random() - 0.5) * spread;
      data[i] = clamp255(orig[i] + n);
      data[i + 1] = clamp255(orig[i + 1] + n);
      data[i + 2] = clamp255(orig[i + 2] + n);
    }
    ctx.putImageData(imgData, 0, 0);
    return out;
  }

  // 6. ART STROKES (Charcoal, Conté Crayon, Crayon, Cubist, Dabble, Impressionist, Palette Knife, Pastels, Pen & Ink, Pointillist, Scraperboard, Sketch Pad, Watercolor, Water Marker, Wave Paper)
  if (
    eff.includes('pen & ink') ||
    eff.includes('scraperboard') ||
    eff.includes('sketch pad') ||
    eff.includes('charcoal') ||
    eff.includes('conte') ||
    eff.includes('conté') ||
    eff.includes('crayon') ||
    eff.includes('pastels')
  ) {
    const isDarkMode = eff.includes('scraperboard');
    const isColorSketch = (eff.includes('crayon') && !eff.includes('cont')) || eff.includes('pastels');
    const isConteWarm = eff.includes('conte') || eff.includes('conté');
    const thresh = 90 + norm * 90;
    for (let y = 1; y < h - 1; y++) {
      for (let x = 1; x < w - 1; x++) {
        const di = (y * w + x) * 4;
        if (orig[di + 3] === 0) continue;
        const lum = 0.299 * orig[di] + 0.587 * orig[di + 1] + 0.114 * orig[di + 2];
        const rx = (y * w + (x + 1)) * 4;
        const dy = ((y + 1) * w + x) * 4;
        const lumR = 0.299 * orig[rx] + 0.587 * orig[rx + 1] + 0.114 * orig[rx + 2];
        const lumD = 0.299 * orig[dy] + 0.587 * orig[dy + 1] + 0.114 * orig[dy + 2];
        const edge = Math.abs(lum - lumR) + Math.abs(lum - lumD);
        const hatch = (x + y) % 5 === 0 && lum < thresh ? 1 : 0;
        const grain = (Math.sin(x * 1.7 + y * 2.3) * 0.5 + (Math.random() - 0.5)) * 28;

        if (isColorSketch) {
          const edgeDark = edge > 24 ? 0.55 : 1;
          data[di] = clamp255(orig[di] * edgeDark + grain);
          data[di + 1] = clamp255(orig[di + 1] * edgeDark + grain);
          data[di + 2] = clamp255(orig[di + 2] * edgeDark + grain);
        } else if (isConteWarm) {
          // Warm terracotta/sepia-brown & cream Conté chalk strokes
          const darkInk = edge > 20 || hatch;
          if (darkInk) {
            data[di] = 115;
            data[di + 1] = 48;
            data[di + 2] = 28;
          } else {
            const t = Math.min(1, (lum + 35 + grain * 0.6) / 255);
            data[di] = clamp255(155 + t * 95);
            data[di + 1] = clamp255(82 + t * 145);
            data[di + 2] = clamp255(52 + t * 155);
          }
        } else if (isDarkMode) {
          const ink = edge > 20 || lum > 255 - thresh * 0.6 ? 245 : 18;
          data[di] = ink;
          data[di + 1] = ink;
          data[di + 2] = ink;
        } else {
          const strokeVal = edge > 18 || hatch ? 26 : Math.min(250, lum + 55 + grain * 0.6);
          data[di] = clamp255(strokeVal);
          data[di + 1] = clamp255(strokeVal);
          data[di + 2] = clamp255(strokeVal);
        }
      }
    }
    ctx.putImageData(imgData, 0, 0);
    return out;
  }

  if (eff.includes('cubist')) {
    const cell = Math.max(8, Math.round(8 + norm * 22));
    ctx.clearRect(0, 0, w, h);
    for (let y = 0; y < h; y += Math.floor(cell * 0.8)) {
      for (let x = 0; x < w; x += Math.floor(cell * 0.8)) {
        const sx = Math.min(w - 1, Math.max(0, x + Math.floor(cell * 0.4)));
        const sy = Math.min(h - 1, Math.max(0, y + Math.floor(cell * 0.4)));
        const si = (sy * w + sx) * 4;
        if (orig[si + 3] < 20) continue;
        const rot = (((x * 13 + y * 7) % 11) - 5) * 0.11;
        const shade = 0.86 + (((x + y) % 5) / 5) * 0.28;
        ctx.save();
        ctx.translate(x + cell * 0.4, y + cell * 0.4);
        ctx.rotate(rot);
        ctx.fillStyle = `rgba(${clamp255(orig[si] * shade)},${clamp255(orig[si + 1] * shade)},${clamp255(orig[si + 2] * shade)},${(orig[si + 3] / 255).toFixed(2)})`;
        ctx.strokeStyle = 'rgba(24,24,27,0.22)';
        ctx.lineWidth = 0.8;
        ctx.fillRect(-cell * 0.55, -cell * 0.45, cell * 1.1, cell * 0.9);
        ctx.strokeRect(-cell * 0.55, -cell * 0.45, cell * 1.1, cell * 0.9);
        ctx.restore();
      }
    }
    return out;
  }

  if (eff.includes('dabble')) {
    const rad = Math.max(3, Math.round(3 + norm * 10));
    const step = Math.max(2, Math.floor(rad * 0.85));
    ctx.clearRect(0, 0, w, h);
    for (let y = 0; y < h; y += step) {
      for (let x = 0; x < w; x += step) {
        const jx = Math.min(w - 1, Math.max(0, x + ((x * 7 + y * 3) % 5) - 2));
        const jy = Math.min(h - 1, Math.max(0, y + ((x * 5 + y * 11) % 5) - 2));
        const si = (jy * w + jx) * 4;
        if (orig[si + 3] < 20) continue;
        ctx.fillStyle = `rgba(${orig[si]},${orig[si + 1]},${orig[si + 2]},0.84)`;
        ctx.beginPath();
        ctx.ellipse(jx, jy, rad * 0.95, rad * 0.65, ((x + y) % 6) * 0.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    return out;
  }

  if (eff.includes('watercolor')) {
    // Soft washed paint + crisp dark pigment pooling on edges + subtle cold-press grain
    const blurCanvas = document.createElement('canvas');
    blurCanvas.width = w;
    blurCanvas.height = h;
    const bctx = blurCanvas.getContext('2d')!;
    bctx.filter = `blur(${(1.5 + norm * 3.5).toFixed(1)}px) saturate(${(1.1 + norm * 0.35).toFixed(2)})`;
    bctx.drawImage(srcCanvas, 0, 0);
    const bData = bctx.getImageData(0, 0, w, h).data;
    const levels = Math.max(6, Math.round(14 - norm * 6));
    const step = 255 / (levels - 1);
    for (let y = 1; y < h - 1; y++) {
      for (let x = 1; x < w - 1; x++) {
        const di = (y * w + x) * 4;
        if (orig[di + 3] === 0) continue;
        const lC = 0.299 * bData[di] + 0.587 * bData[di + 1] + 0.114 * bData[di + 2];
        const lR = 0.299 * bData[di + 4] + 0.587 * bData[di + 5] + 0.114 * bData[di + 6];
        const lD = 0.299 * bData[di + w * 4] + 0.587 * bData[di + w * 4 + 1] + 0.114 * bData[di + w * 4 + 2];
        const edgePool = Math.min(0.42, (Math.abs(lC - lR) + Math.abs(lC - lD)) * 0.012 * norm);
        const paper = Math.sin(x * 0.55) * Math.cos(y * 0.55) * 9 * norm;
        for (let c = 0; c < 3; c++) {
          const washed = Math.round(bData[di + c] / step) * step;
          const blended = orig[di + c] * 0.22 + washed * 0.78;
          data[di + c] = clamp255(blended * (1 - edgePool) + paper);
        }
      }
    }
    ctx.putImageData(imgData, 0, 0);
    return out;
  }

  if (eff.includes('water marker')) {
    const strokeW = Math.max(4, Math.round(4 + norm * 10));
    ctx.clearRect(0, 0, w, h);
    const step = Math.max(3, Math.floor(strokeW * 0.72));
    for (let y = 0; y < h; y += step) {
      for (let x = 0; x < w; x += step) {
        const si = (y * w + x) * 4;
        if (orig[si + 3] < 20) continue;
        // Vivid translucent felt-tip chisel stroke at 35deg
        const avg = (orig[si] + orig[si + 1] + orig[si + 2]) / 3;
        const vr = clamp255(avg + (orig[si] - avg) * 1.28);
        const vg = clamp255(avg + (orig[si + 1] - avg) * 1.28);
        const vb = clamp255(avg + (orig[si + 2] - avg) * 1.28);
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(-0.6);
        ctx.fillStyle = `rgba(${vr},${vg},${vb},0.72)`;
        ctx.fillRect(-strokeW * 0.9, -strokeW * 0.25, strokeW * 1.8, strokeW * 0.5);
        ctx.restore();
      }
    }
    return out;
  }

  if (eff.includes('wave paper')) {
    const freq = 0.14 + norm * 0.18;
    const amp = 14 + norm * 38;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const di = (y * w + x) * 4;
        if (orig[di + 3] === 0) continue;
        const wave = Math.sin(x * freq + Math.sin(y * freq * 0.65) * 2.2) * Math.cos(y * freq * 0.45);
        const sx = Math.min(w - 1, Math.max(0, Math.round(x + wave * norm * 5)));
        const si = (y * w + sx) * 4;
        const relief = wave * amp;
        data[di] = clamp255(orig[si] + relief);
        data[di + 1] = clamp255(orig[si + 1] + relief);
        data[di + 2] = clamp255(orig[si + 2] + relief);
      }
    }
    ctx.putImageData(imgData, 0, 0);
    return out;
  }

  if (eff.includes('impressionist') || eff.includes('palette knife')) {
    const dab = Math.max(3, Math.round(3 + norm * 9));
    ctx.clearRect(0, 0, w, h);
    for (let y = 0; y < h; y += Math.max(2, Math.floor(dab * 0.75))) {
      for (let x = 0; x < w; x += Math.max(2, Math.floor(dab * 0.75))) {
        const si = (y * w + x) * 4;
        if (orig[si + 3] < 20) continue;
        ctx.fillStyle = `rgba(${orig[si]},${orig[si + 1]},${orig[si + 2]},0.92)`;
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(eff.includes('palette knife') ? 0.45 : ((x + y) % 7) * 0.25);
        ctx.fillRect(-dab / 2, -dab * 0.25, dab * 1.4, dab * 0.55);
        ctx.restore();
      }
    }
    return out;
  }

  if (eff.includes('art style')) {
    // Stylized artistic paint: smoothed vibrant color regions + crisp dark ink contours
    const blurC = document.createElement('canvas');
    blurC.width = w;
    blurC.height = h;
    const bctx = blurC.getContext('2d')!;
    bctx.filter = `blur(${(1.2 + norm * 3.2).toFixed(1)}px) saturate(${(1.2 + norm * 0.6).toFixed(2)})`;
    bctx.drawImage(srcCanvas, 0, 0);
    const bData = bctx.getImageData(0, 0, w, h).data;
    const levels = Math.max(5, Math.round(12 - norm * 6));
    const step = 255 / (levels - 1);
    for (let y = 1; y < h - 1; y++) {
      for (let x = 1; x < w - 1; x++) {
        const di = (y * w + x) * 4;
        if (orig[di + 3] === 0) continue;
        const lC = 0.299 * bData[di] + 0.587 * bData[di + 1] + 0.114 * bData[di + 2];
        const lR = 0.299 * bData[di + 4] + 0.587 * bData[di + 5] + 0.114 * bData[di + 6];
        const lD = 0.299 * bData[di + w * 4] + 0.587 * bData[di + w * 4 + 1] + 0.114 * bData[di + w * 4 + 2];
        const edge = Math.abs(lC - lR) + Math.abs(lC - lD);
        if (edge > 26 - norm * 10) {
          data[di] = clamp255(bData[di] * 0.28);
          data[di + 1] = clamp255(bData[di + 1] * 0.28);
          data[di + 2] = clamp255(bData[di + 2] * 0.32);
        } else {
          data[di] = clamp255(Math.round(bData[di] / step) * step);
          data[di + 1] = clamp255(Math.round(bData[di + 1] / step) * step);
          data[di + 2] = clamp255(Math.round(bData[di + 2] / step) * step);
        }
      }
    }
    ctx.putImageData(imgData, 0, 0);
    return out;
  }

  if (eff.includes('glass block')) {
    const block = Math.max(8, Math.round(10 + norm * 24));
    for (let y = 0; y < h; y++) {
      const by = y % block;
      const ny = (by / block) * 2 - 1;
      for (let x = 0; x < w; x++) {
        const bx = x % block;
        const nx = (bx / block) * 2 - 1;
        const di = (y * w + x) * 4;
        if (orig[di + 3] === 0) continue;
        const sx = Math.min(w - 1, Math.max(0, Math.round(x - Math.sin(nx * Math.PI) * block * 0.28)));
        const sy = Math.min(h - 1, Math.max(0, Math.round(y - Math.sin(ny * Math.PI) * block * 0.28)));
        const si = (sy * w + sx) * 4;
        const isTopLeftBevel = bx < 2 || by < 2;
        const isBottomRightBevel = bx >= block - 2 || by >= block - 2;
        const bevel = isTopLeftBevel ? 32 : isBottomRightBevel ? -36 : 0;
        data[di] = clamp255(orig[si] + bevel);
        data[di + 1] = clamp255(orig[si + 1] + bevel);
        data[di + 2] = clamp255(orig[si + 2] + bevel);
      }
    }
    ctx.putImageData(imgData, 0, 0);
    return out;
  }

  // 7. PIXELATE / MOSAIC / CRYSTALIZE / STAINED GLASS / BLOCKS
  if (
    eff.includes('pixelate') ||
    eff.includes('mosaic') ||
    eff.includes('blocks') ||
    eff.includes('stained glass') ||
    eff.includes('crystalize')
  ) {
    const blockSize = Math.max(3, Math.round(3 + norm * 22));
    const isStained = eff.includes('stained glass');
    const isCrystal = eff.includes('crystalize');
    for (let y = 0; y < h; y += blockSize) {
      for (let x = 0; x < w; x += blockSize) {
        const jx = isCrystal ? Math.floor((Math.sin(x * 0.13 + y * 0.07) * 0.4 + 0.5) * blockSize) : Math.floor(blockSize / 2);
        const jy = isCrystal ? Math.floor((Math.cos(y * 0.13 - x * 0.07) * 0.4 + 0.5) * blockSize) : Math.floor(blockSize / 2);
        const cx = Math.min(w - 1, Math.max(0, x + jx));
        const cy = Math.min(h - 1, Math.max(0, y + jy));
        const si = (cy * w + cx) * 4;
        for (let by = 0; by < blockSize && y + by < h; by++) {
          for (let bx = 0; bx < blockSize && x + bx < w; bx++) {
            const di = ((y + by) * w + (x + bx)) * 4;
            if (isStained && (bx === 0 || by === 0) && orig[di + 3] > 20) {
              data[di] = 20;
              data[di + 1] = 20;
              data[di + 2] = 24;
              data[di + 3] = orig[di + 3];
            } else {
              data[di] = orig[si];
              data[di + 1] = orig[si + 1];
              data[di + 2] = orig[si + 2];
              data[di + 3] = orig[si + 3];
            }
          }
        }
      }
    }
    ctx.putImageData(imgData, 0, 0);
    return out;
  }

  // 8. HALFTONE / POINTILLIST (preserves transparent background!)
  if (eff.includes('halftone') || eff.includes('pointillist')) {
    const cell = Math.max(4, Math.round(4 + norm * 12));
    ctx.clearRect(0, 0, w, h);
    for (let y = cell / 2; y < h; y += cell) {
      for (let x = cell / 2; x < w; x += cell) {
        const ix = Math.min(w - 1, Math.floor(x));
        const iy = Math.min(h - 1, Math.floor(y));
        const si = (iy * w + ix) * 4;
        if (orig[si + 3] < 25) continue;
        const lum = (0.299 * orig[si] + 0.587 * orig[si + 1] + 0.114 * orig[si + 2]) / 255;
        const r = Math.max(0.7, ((1 - lum * 0.65) * cell) / 2);
        ctx.fillStyle = `rgba(${orig[si]},${orig[si + 1]},${orig[si + 2]},${(orig[si + 3] / 255).toFixed(2)})`;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    return out;
  }

  if (eff.includes('band pass')) {
    // Difference-of-Gaussians (DoG) frequency bandpass isolating mid-frequency detail
    const rLow = 0.8 + norm * 2.2;
    const rHigh = 2.8 + norm * 10;
    const c1 = document.createElement('canvas');
    c1.width = w;
    c1.height = h;
    const x1 = c1.getContext('2d')!;
    x1.filter = `blur(${rLow.toFixed(1)}px)`;
    x1.drawImage(srcCanvas, 0, 0);
    const d1 = x1.getImageData(0, 0, w, h).data;

    const c2 = document.createElement('canvas');
    c2.width = w;
    c2.height = h;
    const x2 = c2.getContext('2d')!;
    x2.filter = `blur(${rHigh.toFixed(1)}px)`;
    x2.drawImage(srcCanvas, 0, 0);
    const d2 = x2.getImageData(0, 0, w, h).data;

    const gain = 1.6 + norm * 2.4;
    for (let i = 0; i < data.length; i += 4) {
      if (orig[i + 3] === 0) continue;
      data[i] = clamp255(128 + (d1[i] - d2[i]) * gain);
      data[i + 1] = clamp255(128 + (d1[i + 1] - d2[i + 1]) * gain);
      data[i + 2] = clamp255(128 + (d1[i + 2] - d2[i + 2]) * gain);
    }
    ctx.putImageData(imgData, 0, 0);
    return out;
  }

  if (eff.includes('high pass')) {
    const blurC = document.createElement('canvas');
    blurC.width = w;
    blurC.height = h;
    const bctx = blurC.getContext('2d')!;
    bctx.filter = `blur(${(1.2 + norm * 9.5).toFixed(1)}px)`;
    bctx.drawImage(srcCanvas, 0, 0);
    const bData = bctx.getImageData(0, 0, w, h).data;
    for (let i = 0; i < data.length; i += 4) {
      if (orig[i + 3] === 0) continue;
      data[i] = clamp255(128 + (orig[i] - bData[i]));
      data[i + 1] = clamp255(128 + (orig[i + 1] - bData[i + 1]));
      data[i + 2] = clamp255(128 + (orig[i + 2] - bData[i + 2]));
    }
    ctx.putImageData(imgData, 0, 0);
    return out;
  }

  if (eff.includes('unsharp') || eff.includes('adaptive unsharp')) {
    const blurC = document.createElement('canvas');
    blurC.width = w;
    blurC.height = h;
    const bctx = blurC.getContext('2d')!;
    bctx.filter = `blur(${(1.2 + norm * 3.5).toFixed(1)}px)`;
    bctx.drawImage(srcCanvas, 0, 0);
    const bData = bctx.getImageData(0, 0, w, h).data;
    const amt = 0.7 + norm * 2.5;
    const thresh = eff.includes('adaptive') ? 10 : 0;
    for (let i = 0; i < data.length; i += 4) {
      if (orig[i + 3] === 0) continue;
      for (let c = 0; c < 3; c++) {
        const diff = orig[i + c] - bData[i + c];
        data[i + c] = Math.abs(diff) > thresh ? clamp255(orig[i + c] + diff * amt) : orig[i + c];
      }
    }
    ctx.putImageData(imgData, 0, 0);
    return out;
  }

  // 9. EMBOSS / BUMP MAP / RELIEF / CONTOUR / EDGE / SHARPEN / USER DEFINED
  if (
    eff.includes('emboss') ||
    eff.includes('bump map') ||
    eff.includes('relief') ||
    eff.includes('edge') ||
    eff.includes('find edges') ||
    eff.includes('trace contour') ||
    eff.includes('sharpen') ||
    eff.includes('user defined')
  ) {
    const isEdge = eff.includes('edge') || eff.includes('trace contour');
    const isEmboss = eff.includes('emboss') || eff.includes('relief') || eff.includes('bump map');
    const isDirSharpen = eff.includes('directional sharpen');
    const strength = 0.5 + norm * 2.2;
    const kernel = isEmboss
      ? [-2 * strength, -1 * strength, 0, -1 * strength, 1, 1 * strength, 0, 1 * strength, 2 * strength]
      : isEdge
      ? [-1, -1, -1, -1, 8, -1, -1, -1, -1]
      : isDirSharpen
      ? [0, 0, 0, -strength, 1 + 2 * strength, -strength, 0, 0, 0]
      : [0, -strength, 0, -strength, 1 + 4 * strength, -strength, 0, -strength, 0];
    const bias = isEmboss ? 128 : 0;
    applyConvolution3x3(orig, data, w, h, kernel, bias, true);
    if (eff.includes('trace contour')) {
      for (let i = 0; i < data.length; i += 4) {
        if (data[i + 3] === 0) continue;
        const mag = (data[i] + data[i + 1] + data[i + 2]) / 3;
        const ink = mag > 65 ? 25 : 248;
        data[i] = ink;
        data[i + 1] = ink;
        data[i + 2] = ink;
      }
    }
    ctx.putImageData(imgData, 0, 0);
    return out;
  }

  // 10. 3D EFFECTS & DISTORT GEOMETRY (3D Rotate, Cylinder, Sphere, Perspective, Pinch, Swirl, Whirlpool, Vortex, Ripple, ZigZag, Displace, Offset, Wet Paint, Tile, Page Curl)
  if (eff.includes('tile')) {
    const grid = Math.max(2, Math.min(6, Math.round(2 + norm * 4)));
    ctx.clearRect(0, 0, w, h);
    const cw = w / grid;
    const ch = h / grid;
    for (let ry = 0; ry < grid; ry++) {
      for (let rx = 0; rx < grid; rx++) {
        ctx.drawImage(srcCanvas, rx * cw, ry * ch, cw, ch);
      }
    }
    return out;
  }

  if (eff.includes('offset')) {
    const ox = Math.round(norm * w * 0.5);
    const oy = Math.round(norm * h * 0.5);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const sx = (x + w - ox) % w;
        const sy = (y + h - oy) % h;
        const si = (sy * w + sx) * 4;
        const di = (y * w + x) * 4;
        data[di] = orig[si];
        data[di + 1] = orig[si + 1];
        data[di + 2] = orig[si + 2];
        data[di + 3] = orig[si + 3];
      }
    }
    ctx.putImageData(imgData, 0, 0);
    return out;
  }

  if (eff.includes('diffuse') || eff.includes('scatter') || eff.includes('particles')) {
    const rad = Math.max(1, Math.round(2 + norm * 16));
    ctx.clearRect(0, 0, w, h);
    const outImg = ctx.createImageData(w, h);
    const od = outImg.data;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const sx = Math.min(w - 1, Math.max(0, Math.round(x + (Math.random() - 0.5) * rad * 2)));
        const sy = Math.min(h - 1, Math.max(0, Math.round(y + (Math.random() - 0.5) * rad * 2)));
        const si = (sy * w + sx) * 4;
        const di = (y * w + x) * 4;
        od[di] = orig[si];
        od[di + 1] = orig[si + 1];
        od[di + 2] = orig[si + 2];
        od[di + 3] = orig[si + 3];
      }
    }
    ctx.putImageData(outImg, 0, 0);
    return out;
  }

  if (eff.includes('wet paint')) {
    const maxDrip = norm * 26;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const drip = Math.abs(Math.sin(x * 0.22) * Math.cos(x * 0.09)) * maxDrip;
        const sy = Math.max(0, Math.min(h - 1, Math.round(y - drip)));
        const si = (sy * w + x) * 4;
        const di = (y * w + x) * 4;
        data[di] = orig[si];
        data[di + 1] = orig[si + 1];
        data[di + 2] = orig[si + 2];
        data[di + 3] = orig[si + 3];
      }
    }
    ctx.putImageData(imgData, 0, 0);
    return out;
  }

  if (eff.includes('3d rotate') || eff.includes('perspective')) {
    ctx.clearRect(0, 0, w, h);
    const outImg = ctx.createImageData(w, h);
    const od = outImg.data;
    const tilt = 0.1 + norm * 0.45;
    for (let y = 0; y < h; y++) {
      const ny = y / Math.max(1, h - 1);
      const rowScale = eff.includes('perspective')
        ? 1 - (1 - ny) * tilt
        : 1 - Math.abs(ny - 0.5) * tilt * 0.5;
      const rowOffset = eff.includes('3d rotate') ? (ny - 0.5) * w * tilt * 0.35 : 0;
      for (let x = 0; x < w; x++) {
        const sx = Math.round(((x - w / 2 - rowOffset) / Math.max(0.2, rowScale)) + w / 2);
        const sy = eff.includes('3d rotate')
          ? Math.round(((y - h / 2) / Math.max(0.4, 1 - norm * 0.35)) + h / 2)
          : y;
        if (sx >= 0 && sx < w && sy >= 0 && sy < h) {
          const si = (sy * w + sx) * 4;
          const di = (y * w + x) * 4;
          const shade = eff.includes('3d rotate') ? 1 - (1 - ny) * norm * 0.25 : 1;
          od[di] = clamp255(orig[si] * shade);
          od[di + 1] = clamp255(orig[si + 1] * shade);
          od[di + 2] = clamp255(orig[si + 2] * shade);
          od[di + 3] = orig[si + 3];
        }
      }
    }
    ctx.putImageData(outImg, 0, 0);
    return out;
  }

  if (eff.includes('cylinder')) {
    ctx.clearRect(0, 0, w, h);
    const outImg = ctx.createImageData(w, h);
    const od = outImg.data;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const nx = (x / Math.max(1, w - 1)) * 2 - 1;
        const curved = Math.asin(Math.max(-1, Math.min(1, nx))) / (Math.PI / 2);
        const sx = Math.round((curved * norm + nx * (1 - norm) + 1) * 0.5 * (w - 1));
        if (sx >= 0 && sx < w) {
          const si = (y * w + sx) * 4;
          const di = (y * w + x) * 4;
          const spec = Math.max(0, 1 - Math.abs(nx + 0.22) * 2.5) * norm * 55;
          const edgeDark = 1 - Math.pow(Math.abs(nx), 2.2) * norm * 0.45;
          od[di] = clamp255(orig[si] * edgeDark + spec);
          od[di + 1] = clamp255(orig[si + 1] * edgeDark + spec);
          od[di + 2] = clamp255(orig[si + 2] * edgeDark + spec);
          od[di + 3] = orig[si + 3];
        }
      }
    }
    ctx.putImageData(outImg, 0, 0);
    return out;
  }

  if (eff.includes('mesh warp')) {
    ctx.clearRect(0, 0, w, h);
    const outImg = ctx.createImageData(w, h);
    const od = outImg.data;
    const amp = 0.08 + norm * 0.24;
    for (let y = 0; y < h; y++) {
      const ny = (y / Math.max(1, h - 1)) * 2 - 1;
      for (let x = 0; x < w; x++) {
        const nx = (x / Math.max(1, w - 1)) * 2 - 1;
        const dx = Math.sin(ny * Math.PI * 1.5) * Math.cos(nx * Math.PI * 0.5) * amp * w;
        const dy = Math.sin(nx * Math.PI * 1.5) * Math.cos(ny * Math.PI * 0.5) * amp * h;
        const sx = Math.round(x - dx);
        const sy = Math.round(y - dy);
        if (sx >= 0 && sx < w && sy >= 0 && sy < h) {
          const si = (sy * w + sx) * 4;
          const di = (y * w + x) * 4;
          od[di] = orig[si];
          od[di + 1] = orig[si + 1];
          od[di + 2] = orig[si + 2];
          od[di + 3] = orig[si + 3];
        }
      }
    }
    ctx.putImageData(outImg, 0, 0);
    return out;
  }

  if (eff.includes('shear')) {
    ctx.clearRect(0, 0, w, h);
    const outImg = ctx.createImageData(w, h);
    const od = outImg.data;
    const shiftMax = (0.12 + norm * 0.36) * w;
    for (let y = 0; y < h; y++) {
      const ny = (y / Math.max(1, h - 1)) * 2 - 1;
      const sxShift = Math.sin(ny * Math.PI) * shiftMax + ny * shiftMax * 0.35;
      for (let x = 0; x < w; x++) {
        const sx = (Math.round(x - sxShift) % w + w) % w;
        const si = (y * w + sx) * 4;
        const di = (y * w + x) * 4;
        od[di] = orig[si];
        od[di + 1] = orig[si + 1];
        od[di + 2] = orig[si + 2];
        od[di + 3] = orig[si + 3];
      }
    }
    ctx.putImageData(outImg, 0, 0);
    return out;
  }

  if (
    eff.includes('swirl') ||
    eff.includes('whirlpool') ||
    eff.includes('vortex') ||
    eff.includes('ripple') ||
    eff.includes('zigzag') ||
    eff.includes('displace') ||
    eff.includes('pinch') ||
    eff.includes('sphere')
  ) {
    const cx = w / 2;
    const cy = h / 2;
    const maxR = Math.min(w, h) * 0.55;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const dx = x - cx;
        const dy = y - cy;
        const dist = Math.hypot(dx, dy);
        let sx = x;
        let sy = y;
        let shade = 1;
        let spec = 0;
        if (eff.includes('ripple') || eff.includes('displace')) {
          const amp = norm * (eff.includes('displace') ? 16 : 12);
          sx = Math.round(x + Math.sin(y * 0.14) * amp);
          sy = Math.round(y + Math.cos(x * 0.14) * amp);
        } else if (eff.includes('zigzag')) {
          const ang = Math.atan2(dy, dx);
          const wave = Math.sin(dist * 0.22) * norm * 0.35;
          sx = Math.round(cx + dist * Math.cos(ang + wave));
          sy = Math.round(cy + dist * Math.sin(ang + wave));
        } else if (dist < maxR && dist > 0.5) {
          const factor = 1 - dist / maxR;
          if (eff.includes('pinch')) {
            const scale = 1 - factor * norm * 0.65;
            sx = Math.round(cx + dx * scale);
            sy = Math.round(cy + dy * scale);
          } else if (eff.includes('sphere')) {
            const rNorm = dist / maxR;
            const scale = Math.pow(rNorm, 1 + norm * 0.75) / Math.max(0.01, rNorm);
            sx = Math.round(cx + dx * scale);
            sy = Math.round(cy + dy * scale);
            spec = Math.max(0, 1 - Math.hypot(dx + maxR * 0.32, dy + maxR * 0.32) / (maxR * 0.55)) * norm * 70;
            shade = 1 - Math.pow(rNorm, 2.2) * norm * 0.4;
          } else {
            const angle = Math.atan2(dy, dx) + factor * norm * 4.5;
            sx = Math.round(cx + dist * Math.cos(angle));
            sy = Math.round(cy + dist * Math.sin(angle));
          }
        }
        if (sx >= 0 && sx < w && sy >= 0 && sy < h) {
          const si = (sy * w + sx) * 4;
          const di = (y * w + x) * 4;
          data[di] = clamp255(orig[si] * shade + spec);
          data[di + 1] = clamp255(orig[si + 1] * shade + spec);
          data[di + 2] = clamp255(orig[si + 2] * shade + spec);
          data[di + 3] = orig[si + 3];
        }
      }
    }
    ctx.putImageData(imgData, 0, 0);
    return out;
  }

  // 11. CAMERA / OVERLAY EFFECTS (Page Curl, Lens Flare, Vignette, Frame, Smoked Glass, Weather, Bubbles)
  if (eff.includes('page curl')) {
    const foldSize = Math.round(Math.min(w, h) * (0.18 + norm * 0.32));
    // Clip corner off original
    ctx.save();
    ctx.globalCompositeOperation = 'destination-out';
    ctx.beginPath();
    ctx.moveTo(w, h);
    ctx.lineTo(w - foldSize, h);
    ctx.lineTo(w, h - foldSize);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    // Draw curled flap
    const grad = ctx.createLinearGradient(w - foldSize, h - foldSize, w - foldSize * 0.2, h - foldSize * 0.2);
    grad.addColorStop(0, '#f8fafc');
    grad.addColorStop(0.55, '#cbd5e1');
    grad.addColorStop(1, '#475569');
    ctx.beginPath();
    ctx.moveTo(w - foldSize, h);
    ctx.lineTo(w - foldSize, h - foldSize);
    ctx.lineTo(w, h - foldSize);
    ctx.closePath();
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.strokeStyle = 'rgba(15,23,42,0.35)';
    ctx.stroke();
    return out;
  }

  if (eff.includes('lens flare')) {
    const fx = w * 0.32;
    const fy = h * 0.28;
    const rad = Math.max(w, h) * (0.35 + norm * 0.35);
    ctx.save();
    ctx.globalCompositeOperation = 'source-atop';
    const flare = ctx.createRadialGradient(fx, fy, 2, fx, fy, rad);
    flare.addColorStop(0, `rgba(255, 255, 240, ${(0.65 + norm * 0.35).toFixed(2)})`);
    flare.addColorStop(0.2, `rgba(255, 220, 140, ${(0.35 + norm * 0.35).toFixed(2)})`);
    flare.addColorStop(1, 'rgba(255, 200, 120, 0)');
    ctx.fillStyle = flare;
    ctx.fillRect(0, 0, w, h);
    // Secondary bokeh rings along axis
    [0.55, 0.72, 0.85].forEach((t, idx) => {
      const bx = fx + (w / 2 - fx) * t * 1.4;
      const by = fy + (h / 2 - fy) * t * 1.4;
      const br = Math.max(6, (10 + idx * 8) * (0.6 + norm * 0.6));
      ctx.beginPath();
      ctx.arc(bx, by, br, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(125, 211, 252, ${(0.14 + norm * 0.14).toFixed(2)})`;
      ctx.fill();
    });
    ctx.restore();
    return out;
  }

  if (eff.includes('lighting effects')) {
    // Directional studio spotlight illumination with ambient shadow falloff
    const lx = w * 0.38;
    const ly = h * 0.34;
    const spotR = Math.max(w, h) * (0.38 + (1 - norm) * 0.25);
    ctx.save();
    ctx.globalCompositeOperation = 'source-atop';
    const lightGrad = ctx.createRadialGradient(lx, ly, 4, lx, ly, spotR);
    lightGrad.addColorStop(0, `rgba(255, 248, 225, ${(0.22 + norm * 0.38).toFixed(2)})`);
    lightGrad.addColorStop(0.45, 'rgba(255, 255, 255, 0)');
    lightGrad.addColorStop(1, `rgba(8, 12, 24, ${(0.35 + norm * 0.5).toFixed(2)})`);
    ctx.fillStyle = lightGrad;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
    return out;
  }

  if (eff.includes('spot filter')) {
    // Crisp, vivid center spot with softly blurred and darkened/desaturated surround
    const blurC = document.createElement('canvas');
    blurC.width = w;
    blurC.height = h;
    const bctx = blurC.getContext('2d')!;
    bctx.filter = `blur(${(2 + norm * 9).toFixed(1)}px) brightness(${(0.82 - norm * 0.35).toFixed(2)}) saturate(${(0.85 - norm * 0.65).toFixed(2)})`;
    bctx.drawImage(srcCanvas, 0, 0);
    const bData = bctx.getImageData(0, 0, w, h).data;
    const cx = w / 2;
    const cy = h / 2;
    const maxR = Math.min(w, h) * 0.5;
    const innerR = maxR * (0.3 + (1 - norm) * 0.25);
    const outerR = Math.max(innerR + 4, maxR * 0.95);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4;
        if (orig[i + 3] === 0) continue;
        const d = Math.hypot(x - cx, y - cy);
        const t = Math.max(0, Math.min(1, (d - innerR) / (outerR - innerR)));
        const smoothT = t * t * (3 - 2 * t);
        data[i] = clamp255(orig[i] + (bData[i] - orig[i]) * smoothT);
        data[i + 1] = clamp255(orig[i + 1] + (bData[i + 1] - orig[i + 1]) * smoothT);
        data[i + 2] = clamp255(orig[i + 2] + (bData[i + 2] - orig[i + 2]) * smoothT);
      }
    }
    ctx.putImageData(imgData, 0, 0);
    return out;
  }

  if (eff.includes('vignette') || eff.includes('smoked glass')) {
    if (eff.includes('smoked glass')) {
      ctx.filter = `blur(${(2 + norm * 5).toFixed(1)}px) brightness(${(0.88 - norm * 0.28).toFixed(2)})`;
      ctx.drawImage(srcCanvas, 0, 0);
      ctx.filter = 'none';
    }
    const grad = ctx.createRadialGradient(
      w / 2,
      h / 2,
      Math.min(w, h) * (eff.includes('smoked') ? 0.1 : 0.2),
      w / 2,
      h / 2,
      Math.max(w, h) * 0.68
    );
    grad.addColorStop(0, eff.includes('smoked') ? `rgba(15,23,42,${(norm * 0.32).toFixed(2)})` : 'rgba(0,0,0,0)');
    grad.addColorStop(1, `rgba(10,12,18,${(0.35 + norm * 0.55).toFixed(2)})`);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
    return out;
  }

  if (eff.includes('frame')) {
    const bw = Math.max(6, Math.round(Math.min(w, h) * (0.04 + norm * 0.09)));
    ctx.strokeStyle = '#3f2e1d';
    ctx.lineWidth = bw;
    ctx.strokeRect(bw / 2, bw / 2, w - bw, h - bw);
    ctx.strokeStyle = '#eab308';
    ctx.lineWidth = Math.max(2, bw * 0.22);
    ctx.strokeRect(bw * 0.9, bw * 0.9, w - bw * 1.8, h - bw * 1.8);
    return out;
  }

  if (eff.includes('weather')) {
    ctx.filter = `brightness(${(0.92 - norm * 0.15).toFixed(2)}) contrast(${(1 + norm * 0.2).toFixed(2)})`;
    ctx.drawImage(srcCanvas, 0, 0);
    ctx.filter = 'none';
    ctx.strokeStyle = `rgba(224, 242, 254, ${(0.25 + norm * 0.45).toFixed(2)})`;
    ctx.lineWidth = 1.2;
    const dropCount = Math.round(35 + norm * 110);
    for (let i = 0; i < dropCount; i++) {
      const rx = ((i * 73) % w);
      const ry = ((i * 137) % h);
      ctx.beginPath();
      ctx.moveTo(rx, ry);
      ctx.lineTo(rx - 8, ry + 18 + norm * 12);
      ctx.stroke();
    }
    return out;
  }

  if (eff.includes('bubbles')) {
    const count = Math.round(6 + norm * 18);
    for (let i = 0; i < count; i++) {
      const bx = ((i * 97 + 31) % w);
      const by = ((i * 67 + 23) % h);
      const br = Math.max(6, Math.min(w, h) * (0.05 + ((i % 4) * 0.03)));
      const bg = ctx.createRadialGradient(bx - br * 0.3, by - br * 0.3, 1, bx, by, br);
      bg.addColorStop(0, 'rgba(255,255,255,0.7)');
      bg.addColorStop(0.65, 'rgba(186,230,253,0.18)');
      bg.addColorStop(1, 'rgba(255,255,255,0.55)');
      ctx.beginPath();
      ctx.arc(bx, by, br, 0, Math.PI * 2);
      ctx.fillStyle = bg;
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.6)';
      ctx.lineWidth = 1;
      ctx.stroke();
    }
    return out;
  }

  // 12. PROCEDURAL TEXTURES (Brick Wall, Canvas, Cobblestone, Elephant Skin, Etching, Plastic, Plaster Wall, Screen Door, Stone)
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const idx = (y * w + x) * 4;
      if (data[idx + 3] === 0) continue;
      let delta = 0;
      if (eff.includes('brick')) {
        const bh = 18;
        const bw = 36;
        const row = Math.floor(y / bh);
        const shift = (row % 2) * (bw / 2);
        const isMortar = y % bh < 2 || (x + shift) % bw < 2;
        delta = isMortar ? -norm * 75 : Math.sin(x * 0.3) * Math.cos(y * 0.3) * norm * 16;
      } else if (eff.includes('cobblestone')) {
        const cw = 20;
        const ch = 16;
        const row = Math.floor(y / ch);
        const cx = (x + (row % 2) * 10) % cw - cw / 2;
        const cy = (y % ch) - ch / 2;
        const d = Math.hypot(cx * 0.9, cy * 1.1) / (cw * 0.48);
        delta = d > 0.9 ? -norm * 72 : (1 - d * d) * norm * 34;
      } else if (eff.includes('elephant skin')) {
        const crack = Math.abs(Math.sin(x * 0.14 + Math.sin(y * 0.12) * 2.2) + Math.cos(y * 0.15 + Math.cos(x * 0.1) * 2));
        delta = (crack < 0.28 ? -62 : (crack - 1.0) * 18) * norm;
      } else if (eff.includes('plaster wall')) {
        const stucco = (Math.sin(x * 0.22 + y * 0.13) + Math.cos(x * 0.09 - y * 0.27)) * 22;
        const flake = ((x * 37 + y * 91) % 29 === 0 ? -48 : 0);
        delta = (stucco + flake) * norm;
      } else if (eff.includes('screen door')) {
        const step = 6;
        const wire = x % step <= 1 || y % step <= 1;
        delta = wire ? -norm * 78 : norm * 18;
      } else if (eff.includes('stone')) {
        const grain = Math.sin(x * 0.45) * Math.cos(y * 0.45) + Math.sin((x + y) * 0.22);
        const speckle = (((x * 19 + y * 53) % 11) - 5) * 3.5;
        delta = (grain * 24 + speckle) * norm;
      } else if (eff.includes('woodgrain')) {
        const ring = Math.sin(Math.hypot(x - w * 0.3, (y - h * 0.5) * 0.35) * 0.35);
        delta = ring * norm * 42;
      } else if (eff.includes('etching')) {
        const hatch = Math.sin((x + y) * 0.9);
        delta = hatch * norm * 52;
      } else if (eff.includes('plastic')) {
        const sheen = Math.pow(Math.max(0, Math.sin(x * 0.08 + y * 0.08)), 6);
        delta = sheen * norm * 85;
      } else if (eff.includes('fabric') || eff.includes('canvas')) {
        const weave = (Math.sin(x * 1.4) + Math.cos(y * 1.4)) * 0.5;
        delta = weave * norm * 32;
      } else {
        delta = (Math.sin(x * 0.45) * Math.cos(y * 0.45) + Math.sin((x + y) * 0.22)) * norm * 30;
      }
      data[idx] = clamp255(orig[idx] + delta);
      data[idx + 1] = clamp255(orig[idx + 1] + delta);
      data[idx + 2] = clamp255(orig[idx + 2] + delta);
    }
  }
  ctx.putImageData(imgData, 0, 0);
  void cat;
  return out;
}

function applyLensToObject(
  obj: fabric.FabricObject,
  lensType: 'transparency' | 'invert' | 'grayscale' | 'color_add' | 'brighten',
  lensAmount: number,
  lensColor: string
): void {
  const anyObj = obj as any;
  if ((obj.type === 'group' || obj.type === 'activeselection') && typeof anyObj.getObjects === 'function') {
    for (const child of anyObj.getObjects()) {
      applyLensToObject(child, lensType, lensAmount, lensColor);
    }
    anyObj.hasEffects = true;
    obj.setCoords();
    return;
  }

  if (lensType === 'transparency') {
    obj.set('opacity', Math.max(0.05, 1 - lensAmount / 100));
  } else {
    const transformHex = (col: string): string => {
      const hex = normalizeHex(col);
      if (!hex) return col;
      if (lensType === 'invert') {
        const { r, g, b } = hexToRgb(hex);
        return rgbToHex(255 - r, 255 - g, 255 - b);
      }
      if (lensType === 'grayscale') {
        const { r, g, b } = hexToRgb(hex);
        const lum = Math.round(0.299 * r + 0.587 * g + 0.114 * b);
        return rgbToHex(lum, lum, lum);
      }
      if (lensType === 'color_add') {
        return interpolateHex(hex, lensColor, lensAmount / 100);
      }
      if (lensType === 'brighten') {
        return interpolateHex(hex, '#ffffff', lensAmount / 100);
      }
      return col;
    };

    if (typeof obj.fill === 'string' && obj.fill !== 'transparent') {
      obj.set('fill', transformHex(obj.fill));
    } else if (obj.fill && typeof (obj.fill as any).colorStops !== 'undefined') {
      const grad = obj.fill as fabric.Gradient<'linear' | 'radial'>;
      if (Array.isArray(grad.colorStops)) {
        grad.colorStops = grad.colorStops.map((s) => ({
          ...s,
          color: transformHex(s.color),
        }));
      }
    }
  }
  anyObj.hasEffects = true;
  obj.setCoords();
}

function removeSelectedTarget(canvas: fabric.Canvas, selectedObject: fabric.FabricObject): void {
  if (selectedObject.type === 'activeselection') {
    const items = [...(selectedObject as fabric.ActiveSelection).getObjects()];
    canvas.discardActiveObject();
    items.forEach((o) => canvas.remove(o));
  } else {
    canvas.discardActiveObject();
    canvas.remove(selectedObject);
  }
}

export const EffectToolsModal: React.FC<EffectToolsModalProps> = ({
  dialog,
  onClose,
  canvas,
  selectedObject,
  theme = 'light',
  documentUnit = 'in',
  onFlattenToRaster,
  onCanvasUpdated,
  onToast,
  inline = false,
}) => {
  const isDark = theme === 'dark';

  // Vector Effect States
  const [cornersConfig, setCornersConfig] = useState<CornersConfig>({ ...DEFAULT_CORNERS_CONFIG });
  const [steps, setSteps] = useState(5);
  const [offsetPx, setOffsetPx] = useState(10);
  const [contourMode, setContourMode] = useState<'outside' | 'inside' | 'center'>('outside');
  const [contourColor, setContourColor] = useState('#0078d7');

  const [bevelDistance, setBevelDistance] = useState(12);
  const [bevelIntensity, setBevelIntensity] = useState(65);

  const [envelopePreset, setEnvelopePreset] = useState<'arc_top' | 'bulge' | 'skew_left' | 'skew_right'>('arc_top');
  const [envelopeAmount, setEnvelopeAmount] = useState(35);

  const [extrudeDepthX, setExtrudeDepthX] = useState(24);
  const [extrudeDepthY, setExtrudeDepthY] = useState(24);
  const [extrudeColor, setExtrudeColor] = useState('#334155');

  const [lensType, setLensType] = useState<'transparency' | 'invert' | 'grayscale' | 'color_add' | 'brighten'>('transparency');
  const [lensAmount, setLensAmount] = useState(55);
  const [lensColor, setLensColor] = useState('#00aeef');

  const [pointDotSize, setPointDotSize] = useState(8);
  const [pointSpacing, setPointSpacing] = useState(12);

  const [cocktailCols, setCocktailCols] = useState(4);

  // Filter Effect States
  const [filterAmount, setFilterAmount] = useState(50);
  const [embossParams, setEmbossParams] = useState<EmbossParams>({ ...DEFAULT_EMBOSS_PARAMS });
  const [embossEyedropper, setEmbossEyedropper] = useState(false);
  const [rotate3dParams, setRotate3DParams] = useState<Rotate3DParams>({ ...DEFAULT_ROTATE3D_PARAMS });
  const [cylinderParams, setCylinderParams] = useState<CylinderParams>({ ...DEFAULT_CYLINDER_PARAMS });
  const [pageCurlParams, setPageCurlParams] = useState<PageCurlParams>({ ...DEFAULT_PAGE_CURL_PARAMS });
  const [pageCurlEyedropper, setPageCurlEyedropper] = useState<'curlColor' | 'backgroundColor' | null>(null);
  const [pinchPunchParams, setPinchPunchParams] = useState<PinchPunchParams>({
    ...DEFAULT_PINCH_PUNCH_PARAMS,
  });
  const [pinchPunchPickCenter, setPinchPunchPickCenter] = useState(false);
  const [sphereParams, setSphereParams] = useState<SphereParams>({ ...DEFAULT_SPHERE_PARAMS });
  const [spherePickCenter, setSpherePickCenter] = useState(false);
  const [zigZagParams, setZigZagParams] = useState<ZigZagParams>({ ...DEFAULT_ZIG_ZAG_PARAMS });
  const [zigZagPickCenter, setZigZagPickCenter] = useState(false);
  const [blurParams, setBlurParams] = useState<BlurEffectParams>({ ...DEFAULT_BLUR_PARAMS });
  const [blurPickCenter, setBlurPickCenter] = useState(false);
  const [cameraState, setCameraState] = useState<CameraEffectsState>(() =>
    createDefaultCameraState()
  );
  const [cameraPickCenter, setCameraPickCenter] = useState(false);
  const [cameraEyedropper, setCameraEyedropper] = useState(false);
  const [catalogValues, setCatalogValues] = useState<EffectParamValues>({ enabled: true });
  const [catalogPickCenter, setCatalogPickCenter] = useState(false);
  const [catalogEyedropperKey, setCatalogEyedropperKey] = useState<string | null>(null);
  const [fullSrcCanvas, setFullSrcCanvas] = useState<HTMLCanvasElement | null>(null);
  const [previewSrcCanvas, setPreviewSrcCanvas] = useState<HTMLCanvasElement | null>(null);
  const previewOutRef = useRef<HTMLCanvasElement | null>(null);
  const livePreviewImgRef = useRef<fabric.FabricImage | null>(null);
  const livePreviewTargetRef = useRef<{
    obj: fabric.FabricObject;
    origVisible: boolean;
    canvas: fabric.Canvas;
  } | null>(null);
  const fullRefineTimerRef = useRef<number | null>(null);

  const clearLiveCanvasPreview = () => {
    if (fullRefineTimerRef.current !== null) {
      window.clearTimeout(fullRefineTimerRef.current);
      fullRefineTimerRef.current = null;
    }
    const prevImg = livePreviewImgRef.current;
    const targetInfo = livePreviewTargetRef.current;
    livePreviewImgRef.current = null;
    livePreviewTargetRef.current = null;

    if (prevImg && targetInfo?.canvas) {
      const c = targetInfo.canvas;
      const wasBatch = (c as any).__batchAdding;
      (c as any).__batchAdding = true;
      try {
        c.remove(prevImg);
      } finally {
        (c as any).__batchAdding = wasBatch;
      }
    }
    if (targetInfo?.obj) {
      targetInfo.obj.set({ visible: targetInfo.origVisible });
      targetInfo.obj.dirty = true;
    }
    if (targetInfo?.canvas) {
      targetInfo.canvas.requestRenderAll();
    }
  };

  const isEmbossDialog =
    dialog?.kind === 'filter' && dialog.effectName.toLowerCase().includes('emboss');
  const isRotate3DDialog =
    dialog?.kind === 'filter' && dialog.effectName.toLowerCase().includes('3d rotate');
  const isCylinderDialog =
    dialog?.kind === 'filter' && dialog.effectName.toLowerCase().includes('cylinder');
  const isPageCurlDialog =
    dialog?.kind === 'filter' && dialog.effectName.toLowerCase().includes('page curl');
  const isPinchPunchDialog =
    dialog?.kind === 'filter' && dialog.effectName.toLowerCase().includes('pinch');
  const isSphereDialog =
    dialog?.kind === 'filter' && dialog.effectName.toLowerCase().includes('sphere');
  const isZigZagDialog =
    dialog?.kind === 'filter' &&
    (dialog.effectName.toLowerCase().includes('zigzag') ||
      dialog.effectName.toLowerCase().includes('zig zag'));
  const activeBlurId: BlurEffectId | null =
    dialog?.kind === 'filter' ? detectBlurEffectId(dialog.effectName) : null;
  const isBlurDialog = activeBlurId !== null;
  const activeCameraId: CameraEffectId | null =
    dialog?.kind === 'filter' ? detectCameraEffectId(dialog.effectName, dialog.category) : null;
  const isCameraDialog = activeCameraId !== null;
  const isSpecializedDialog =
    isEmbossDialog ||
    isRotate3DDialog ||
    isCylinderDialog ||
    isPageCurlDialog ||
    isPinchPunchDialog ||
    isSphereDialog ||
    isZigZagDialog ||
    isBlurDialog ||
    isCameraDialog;
  const activeCatalogSchema: EffectSchema | null =
    dialog?.kind === 'filter' && !isSpecializedDialog
      ? detectCatalogEffectSchema(dialog.effectName, dialog.category)
      : null;
  const isCatalogDialog = activeCatalogSchema !== null;

  useEffect(() => {
    if (dialog?.kind === 'flatten_effects') {
      const existing = extractExistingCornersConfig(selectedObject);
      if (existing) {
        setCornersConfig(existing);
      }
      return;
    }
    if (!dialog || dialog.kind !== 'filter' || !selectedObject) {
      setFullSrcCanvas(null);
      setPreviewSrcCanvas(null);
      setEmbossEyedropper(false);
      setPageCurlEyedropper(null);
      setPinchPunchPickCenter(false);
      setSpherePickCenter(false);
      setZigZagPickCenter(false);
      setBlurPickCenter(false);
      setCameraPickCenter(false);
      setCameraEyedropper(false);
      return;
    }
    setFilterAmount(50);
    setEmbossEyedropper(false);
    setPageCurlEyedropper(null);
    setPinchPunchPickCenter(false);
    setSpherePickCenter(false);
    setZigZagPickCenter(false);
    setBlurPickCenter(false);
    setCameraPickCenter(false);
    setCameraEyedropper(false);
    setCatalogPickCenter(false);
    setCatalogEyedropperKey(null);
    const effLower = dialog.effectName.toLowerCase();
    const isEmboss = effLower.includes('emboss');
    const isRotate3D = effLower.includes('3d rotate');
    const isCylinder = effLower.includes('cylinder');
    const isPageCurl = effLower.includes('page curl');
    const isPinchPunch = effLower.includes('pinch');
    const isSphere = effLower.includes('sphere');
    const isZigZag = effLower.includes('zigzag') || effLower.includes('zig zag');
    const blurId = detectBlurEffectId(dialog.effectName);
    const cameraId = detectCameraEffectId(dialog.effectName, dialog.category);
    const isOtherSpecial =
      isEmboss || isRotate3D || isCylinder || isPageCurl || isPinchPunch || isSphere || isZigZag || blurId || cameraId;
    const catSchema = !isOtherSpecial
      ? detectCatalogEffectSchema(dialog.effectName, dialog.category)
      : null;
    if (blurId) {
      setBlurParams({ ...DEFAULT_BLUR_PARAMS });
    }
    if (cameraId) {
      setCameraState(createDefaultCameraState());
    }
    if (catSchema) {
      setCatalogValues(getDefaultEffectValues(catSchema));
    }
    if (isEmboss) {
      const existing = extractTargetEmbossForUi(selectedObject);
      setEmbossParams(existing.hasEmboss ? existing.params : { ...DEFAULT_EMBOSS_PARAMS });
    }
    if (isRotate3D) {
      const existing = extractTargetRotate3DForUi(selectedObject);
      setRotate3DParams(existing.hasRotate3D ? existing.params : { ...DEFAULT_ROTATE3D_PARAMS });
    }
    if (isCylinder) {
      const existing = extractTargetCylinderForUi(selectedObject);
      setCylinderParams(existing.hasCylinder ? existing.params : { ...DEFAULT_CYLINDER_PARAMS });
    }
    if (isPageCurl) {
      const existing = extractTargetPageCurlForUi(selectedObject);
      setPageCurlParams(existing.hasPageCurl ? existing.params : { ...DEFAULT_PAGE_CURL_PARAMS });
    }
    if (isPinchPunch) {
      const existing = extractTargetPinchPunchForUi(selectedObject);
      setPinchPunchParams(
        existing.hasPinchPunch ? existing.params : { ...DEFAULT_PINCH_PUNCH_PARAMS }
      );
    }
    if (isSphere) {
      const existing = extractTargetSphereForUi(selectedObject);
      setSphereParams(existing.hasSphere ? existing.params : { ...DEFAULT_SPHERE_PARAMS });
    }
    if (isZigZag) {
      const existing = extractTargetZigZagForUi(selectedObject);
      setZigZagParams(existing.hasZigZag ? existing.params : { ...DEFAULT_ZIG_ZAG_PARAMS });
    }

    // Fast synchronous canvas capture for Blur, Camera & all CorelDRAW catalog effects (avoids async image race conditions and gives crisp preview + full-res apply)
    if ((blurId || cameraId || catSchema) && typeof selectedObject.toCanvasElement === 'function') {
      try {
        const dispW = Math.max(
          1,
          typeof selectedObject.getScaledWidth === 'function'
            ? selectedObject.getScaledWidth()
            : (selectedObject.width || 1) * Math.abs(selectedObject.scaleX || 1)
        );
        const dispH = Math.max(
          1,
          typeof selectedObject.getScaledHeight === 'function'
            ? selectedObject.getScaledHeight()
            : (selectedObject.height || 1) * Math.abs(selectedObject.scaleY || 1)
        );
        const nativeMax = Math.max(dispW, dispH);
        const minApplySide = 1200;
        const maxApplySide = 2048;
        const desiredMax = Math.min(maxApplySide, Math.max(minApplySide, nativeMax * 2));
        const captureMult = Math.max(1, Math.min(10, desiredMax / nativeMax));

        const wasObjVisible = selectedObject.visible;
        let rawCanvas: HTMLCanvasElement;
        try {
          selectedObject.visible = true;
          rawCanvas = selectedObject.toCanvasElement({
            multiplier: captureMult,
            withoutShadow: true,
            enableRetinaScaling: false,
          });
        } finally {
          selectedObject.visible = wasObjVisible;
        }
        const maxDim = Math.max(rawCanvas.width, rawCanvas.height);
        let applyCanvas = rawCanvas;
        if (maxDim > maxApplySide) {
          const s = maxApplySide / maxDim;
          applyCanvas = document.createElement('canvas');
          applyCanvas.width = Math.max(1, Math.round(rawCanvas.width * s));
          applyCanvas.height = Math.max(1, Math.round(rawCanvas.height * s));
          const actx = applyCanvas.getContext('2d')!;
          actx.imageSmoothingEnabled = true;
          actx.imageSmoothingQuality = 'high';
          actx.drawImage(rawCanvas, 0, 0, applyCanvas.width, applyCanvas.height);
        }
        setFullSrcCanvas(applyCanvas);

        const maxPreviewSide = 560;
        const pMax = Math.max(applyCanvas.width, applyCanvas.height);
        if (pMax > maxPreviewSide) {
          const s = maxPreviewSide / pMax;
          const prev = document.createElement('canvas');
          prev.width = Math.max(1, Math.round(applyCanvas.width * s));
          prev.height = Math.max(1, Math.round(applyCanvas.height * s));
          const pctx = prev.getContext('2d')!;
          pctx.imageSmoothingEnabled = true;
          pctx.imageSmoothingQuality = 'high';
          pctx.drawImage(applyCanvas, 0, 0, prev.width, prev.height);
          setPreviewSrcCanvas(prev);
        } else {
          setPreviewSrcCanvas(applyCanvas);
        }
        return;
      } catch {
        // Fall through to toDataURL fallback below
      }
    }

    const existingEmbossSrcUrl = (selectedObject as any).embossSourceDataUrl as string | undefined;
    const existingRotate3DSrcUrl = (selectedObject as any).rotate3dSourceDataUrl as string | undefined;
    const existingCylinderSrcUrl = (selectedObject as any).cylinderSourceDataUrl as string | undefined;
    const existingPageCurlSrcUrl = (selectedObject as any).pageCurlSourceDataUrl as string | undefined;
    const existingPinchPunchSrcUrl = (selectedObject as any).pinchPunchSourceDataUrl as
      | string
      | undefined;
    const existingSphereSrcUrl = (selectedObject as any).sphereSourceDataUrl as string | undefined;
    const existingZigZagSrcUrl = (selectedObject as any).zigZagSourceDataUrl as string | undefined;
    const dataUrl =
      isEmboss && existingEmbossSrcUrl
        ? existingEmbossSrcUrl
        : isRotate3D && existingRotate3DSrcUrl
        ? existingRotate3DSrcUrl
        : isCylinder && existingCylinderSrcUrl
        ? existingCylinderSrcUrl
        : isPageCurl && existingPageCurlSrcUrl
        ? existingPageCurlSrcUrl
        : isPinchPunch && existingPinchPunchSrcUrl
        ? existingPinchPunchSrcUrl
        : isSphere && existingSphereSrcUrl
        ? existingSphereSrcUrl
        : isZigZag && existingZigZagSrcUrl
        ? existingZigZagSrcUrl
        : selectedObject.toDataURL({
            format: 'png',
            multiplier: 1,
            withoutShadow: true,
            enableRetinaScaling: false,
          });
    const img = new Image();
    img.onload = () => {
      const c = document.createElement('canvas');
      c.width = Math.max(1, img.width);
      c.height = Math.max(1, img.height);
      const cx = c.getContext('2d')!;
      cx.drawImage(img, 0, 0);
      setFullSrcCanvas(c);
      setPreviewSrcCanvas(c);
    };
    img.src = dataUrl;
  }, [dialog, selectedObject]);

  useEffect(() => {
    return () => {
      clearLiveCanvasPreview();
    };
  }, [dialog, selectedObject, canvas]);

  useEffect(() => {
    if (!dialog || dialog.kind !== 'filter' || !previewSrcCanvas || !previewOutRef.current) return;

    const isEffectEnabled = isCatalogDialog
      ? catalogValues.enabled !== false
      : isCameraDialog && activeCameraId
      ? Boolean(cameraState[activeCameraId]?.enabled ?? true)
      : isEmbossDialog
      ? embossParams.enabled
      : isRotate3DDialog
      ? rotate3dParams.enabled
      : isCylinderDialog
      ? cylinderParams.enabled
      : isPageCurlDialog
      ? pageCurlParams.enabled
      : isPinchPunchDialog
      ? pinchPunchParams.enabled
      : isSphereDialog
      ? sphereParams.enabled
      : isZigZagDialog
      ? zigZagParams.enabled
      : true;

    const runFilterOnCanvas = (
      src: HTMLCanvasElement
    ): { canvas: HTMLCanvasElement; padX: number; padY: number; srcW: number; srcH: number } => {
      if (!isEffectEnabled) {
        return { canvas: src, padX: 0, padY: 0, srcW: src.width, srcH: src.height };
      }
      if (isBlurDialog && activeBlurId) {
        const res = applyBlurEffect(src, activeBlurId, blurParams, true);
        return { canvas: res.canvas, padX: res.padX, padY: res.padY, srcW: src.width, srcH: src.height };
      }
      const processed =
        isCameraDialog && activeCameraId
          ? applyCameraEffect(src, activeCameraId, cameraState)
          : isCatalogDialog && activeCatalogSchema
          ? applyCatalogEffect(src, activeCatalogSchema.id, catalogValues)
          : isEmbossDialog
          ? applyEmbossToCanvas(src, embossParams)
          : isRotate3DDialog
          ? applyRotate3DToCanvas(src, rotate3dParams)
          : isCylinderDialog
          ? applyCylinderToCanvas(src, cylinderParams)
          : isPageCurlDialog
          ? applyPageCurlToCanvas(src, pageCurlParams)
          : isPinchPunchDialog
          ? applyPinchPunchToCanvas(src, pinchPunchParams)
          : isSphereDialog
          ? applySphereToCanvas(src, sphereParams)
          : isZigZagDialog
          ? applyZigZagToCanvas(src, zigZagParams)
          : applyPixelEffectToCanvas(src, dialog.effectName, dialog.category, filterAmount);
      return { canvas: processed, padX: 0, padY: 0, srcW: src.width, srcH: src.height };
    };

    const drawToDockerPreview = (processed: HTMLCanvasElement) => {
      const target = previewOutRef.current;
      if (!target) return;
      target.width = processed.width;
      target.height = processed.height;
      const tctx = target.getContext('2d');
      if (!tctx) return;
      tctx.imageSmoothingEnabled = true;
      tctx.imageSmoothingQuality = 'high';
      tctx.clearRect(0, 0, target.width, target.height);
      tctx.drawImage(processed, 0, 0);
    };

    const syncLiveMainCanvas = (
      processed: HTMLCanvasElement,
      padX: number,
      padY: number,
      srcW: number,
      srcH: number
    ) => {
      if (!canvas || !selectedObject) return;
      if (!isEffectEnabled) {
        clearLiveCanvasPreview();
        return;
      }
      const objects = canvas.getObjects();
      if (!objects.includes(selectedObject)) return;

      const bound = selectedObject.getBoundingRect();
      const padSceneX = (padX / Math.max(1, srcW)) * bound.width;
      const padSceneY = (padY / Math.max(1, srcH)) * bound.height;
      const nextLeft = bound.left - padSceneX;
      const nextTop = bound.top - padSceneY;
      const nextScaleX = (bound.width + padSceneX * 2) / Math.max(1, processed.width);
      const nextScaleY = (bound.height + padSceneY * 2) / Math.max(1, processed.height);

      let previewImg = livePreviewImgRef.current;
      const prevTarget = livePreviewTargetRef.current;
      if (previewImg && prevTarget && (prevTarget.obj !== selectedObject || prevTarget.canvas !== canvas)) {
        clearLiveCanvasPreview();
        previewImg = null;
      }

      if (!previewImg) {
        const origVisible = selectedObject.visible !== false;
        previewImg = new fabric.FabricImage(processed, {
          left: nextLeft,
          top: nextTop,
          scaleX: nextScaleX,
          scaleY: nextScaleY,
          originX: 'left',
          originY: 'top',
          selectable: false,
          evented: false,
          hasControls: false,
          hasBorders: false,
          excludeFromExport: true,
          objectCaching: false,
        });
        (previewImg as any).isLiveEffectPreview = true;
        const targetIdx = Math.max(0, objects.indexOf(selectedObject));
        const wasBatch = (canvas as any).__batchAdding;
        (canvas as any).__batchAdding = true;
        try {
          canvas.insertAt(targetIdx + 1, previewImg);
        } finally {
          (canvas as any).__batchAdding = wasBatch;
        }
        selectedObject.set({ visible: false });
        selectedObject.dirty = true;
        livePreviewImgRef.current = previewImg;
        livePreviewTargetRef.current = { obj: selectedObject, origVisible, canvas };
      } else {
        previewImg.setElement(processed);
        previewImg.set({
          left: nextLeft,
          top: nextTop,
          scaleX: nextScaleX,
          scaleY: nextScaleY,
          dirty: true,
        });
        previewImg.setCoords();
      }
      canvas.requestRenderAll();
    };

    // Instant live preview pass (560px) for smooth real-time slider dragging
    const fastRes = runFilterOnCanvas(previewSrcCanvas);
    drawToDockerPreview(fastRes.canvas);
    syncLiveMainCanvas(fastRes.canvas, fastRes.padX, fastRes.padY, fastRes.srcW, fastRes.srcH);

    // Debounced high-resolution refine pass (1200–2048px) so live preview matches Apply 1:1
    if (fullRefineTimerRef.current !== null) {
      window.clearTimeout(fullRefineTimerRef.current);
      fullRefineTimerRef.current = null;
    }
    if (
      isEffectEnabled &&
      fullSrcCanvas &&
      (fullSrcCanvas.width > previewSrcCanvas.width || fullSrcCanvas.height > previewSrcCanvas.height)
    ) {
      let cancelled = false;
      fullRefineTimerRef.current = window.setTimeout(() => {
        fullRefineTimerRef.current = null;
        if (cancelled) return;
        const hiRes = runFilterOnCanvas(fullSrcCanvas);
        if (cancelled) return;
        drawToDockerPreview(hiRes.canvas);
        syncLiveMainCanvas(hiRes.canvas, hiRes.padX, hiRes.padY, hiRes.srcW, hiRes.srcH);
      }, 90);
      return () => {
        cancelled = true;
        if (fullRefineTimerRef.current !== null) {
          window.clearTimeout(fullRefineTimerRef.current);
          fullRefineTimerRef.current = null;
        }
      };
    }
  }, [
    dialog,
    canvas,
    selectedObject,
    previewSrcCanvas,
    fullSrcCanvas,
    filterAmount,
    isBlurDialog,
    activeBlurId,
    blurParams,
    isCameraDialog,
    activeCameraId,
    cameraState,
    isCatalogDialog,
    activeCatalogSchema,
    catalogValues,
    isEmbossDialog,
    embossParams,
    isRotate3DDialog,
    rotate3dParams,
    isCylinderDialog,
    cylinderParams,
    isPageCurlDialog,
    pageCurlParams,
    isPinchPunchDialog,
    pinchPunchParams,
    isSphereDialog,
    sphereParams,
    isZigZagDialog,
    zigZagParams,
  ]);

  if (!dialog || !canvas) return null;

  const panelCls = isDark
    ? 'bg-[#4d5056] border-[#6a6e77] text-zinc-100'
    : 'bg-[#f0f0f0] border-[#828790] text-[#1e1e1e]';
  const inputCls = isDark
    ? 'bg-[#3e4147] border-[#686c75] text-zinc-100'
    : 'bg-white border-[#adadad] text-[#111]';

  const makeCloneableTemplate = async (target: fabric.FabricObject): Promise<fabric.FabricObject> => {
    if (target.type === 'activeselection') {
      const items = (target as fabric.ActiveSelection).getObjects();
      const clonedItems = await Promise.all(items.map((it) => it.clone()));
      return new fabric.Group(clonedItems, { objectCaching: false });
    }
    return await target.clone();
  };

  const applyContour = async () => {
    if (!selectedObject) return;
    const objects = canvas.getObjects();
    const firstItem =
      selectedObject.type === 'activeselection'
        ? (selectedObject as fabric.ActiveSelection).getObjects()[0]
        : selectedObject;
    const insertIdx = Math.max(0, objects.indexOf(firstItem));
    const origCenter = selectedObject.getCenterPoint();
    const baseFill = typeof selectedObject.fill === 'string' ? selectedObject.fill : '#00a651';

    for (let i = steps; i >= 1; i--) {
      const clone = await makeCloneableTemplate(selectedObject);
      const sign = contourMode === 'inside' ? -1 : contourMode === 'center' ? (i % 2 === 0 ? 1 : -1) : 1;
      const w = Math.max(8, selectedObject.getScaledWidth());
      const h = Math.max(8, selectedObject.getScaledHeight());
      const scaleFactorX = Math.max(0.15, (w + sign * i * offsetPx * 2) / w);
      const scaleFactorY = Math.max(0.15, (h + sign * i * offsetPx * 2) / h);
      const t = i / steps;
      clone.set({
        scaleX: (clone.scaleX || 1) * scaleFactorX,
        scaleY: (clone.scaleY || 1) * scaleFactorY,
        fill: interpolateHex(baseFill, contourColor, t),
        stroke: contourColor,
        strokeWidth: Math.max(1, selectedObject.strokeWidth || 1),
      });
      clone.setPositionByOrigin(origCenter, 'center', 'center');
      ensureObjectId(clone, `Contour Step ${i}`);
      disableObjectCaching(clone);
      canvas.add(clone);
      if (contourMode !== 'inside' && typeof canvas.moveObjectTo === 'function') {
        canvas.moveObjectTo(clone, insertIdx);
      }
    }
    canvas.requestRenderAll();
    onCanvasUpdated('Contour');
    onToast?.(`Applied ${steps}-step ${contourMode} Contour`);
    onClose();
  };

  const applyBevel = () => {
    if (!selectedObject) return;
    const targets =
      selectedObject.type === 'activeselection'
        ? (selectedObject as fabric.ActiveSelection).getObjects()
        : [selectedObject];

    for (const target of targets) {
      target.set({
        shadow: new fabric.Shadow({
          color: `rgba(15, 23, 42, ${(bevelIntensity / 100).toFixed(2)})`,
          blur: Math.max(2, bevelDistance * 1.4),
          offsetX: Math.round(bevelDistance * 0.45),
          offsetY: Math.round(bevelDistance * 0.45),
        }),
        stroke: target.stroke && target.stroke !== 'transparent' ? target.stroke : '#e2e8f0',
        strokeWidth: Math.max(2, target.strokeWidth || 3),
      });
      (target as any).hasEffects = true;
      target.setCoords();
    }
    canvas.requestRenderAll();
    onCanvasUpdated('Bevel');
    onToast?.('Applied 3D Bevel effect');
    onClose();
  };

  const applyBlend = async () => {
    if (!selectedObject) return;
    if (selectedObject.type === 'activeselection') {
      const sel = selectedObject as fabric.ActiveSelection;
      const items = sel.getObjects();
      if (items.length >= 2) {
        const a = items[0];
        const b = items[items.length - 1];
        const ca = a.getCenterPoint();
        const cb = b.getCenterPoint();
        const fa = typeof a.fill === 'string' ? a.fill : '#00a651';
        const fb = typeof b.fill === 'string' ? b.fill : '#0078d7';
        canvas.discardActiveObject();
        for (let i = 1; i <= steps; i++) {
          const t = i / (steps + 1);
          const clone = await a.clone();
          const cx = ca.x + (cb.x - ca.x) * t;
          const cy = ca.y + (cb.y - ca.y) * t;
          clone.set({
            scaleX: (a.scaleX || 1) + ((b.scaleX || 1) - (a.scaleX || 1)) * t,
            scaleY: (a.scaleY || 1) + ((b.scaleY || 1) - (a.scaleY || 1)) * t,
            angle: (a.angle || 0) + ((b.angle || 0) - (a.angle || 0)) * t,
            fill: interpolateHex(fa, fb, t),
          });
          clone.setPositionByOrigin(new fabric.Point(cx, cy), 'center', 'center');
          ensureObjectId(clone, `Blend Step ${i}`);
          disableObjectCaching(clone);
          canvas.add(clone);
        }
        canvas.requestRenderAll();
        onCanvasUpdated('Blend');
        onToast?.(`Created ${steps}-step Blend between objects`);
        onClose();
        return;
      }
    }

    // Single object stepped blend
    const baseFill = typeof selectedObject.fill === 'string' ? selectedObject.fill : '#00a651';
    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      const clone = await selectedObject.clone();
      clone.set({
        left: (selectedObject.left || 0) + i * offsetPx,
        top: (selectedObject.top || 0) + i * offsetPx,
        fill: interpolateHex(baseFill, contourColor, t),
        opacity: Math.max(0.2, 1 - t * 0.65),
      });
      ensureObjectId(clone, `Blend Step ${i}`);
      disableObjectCaching(clone);
      canvas.add(clone);
    }
    canvas.requestRenderAll();
    onCanvasUpdated('Blend');
    onToast?.(`Created ${steps}-step Blend`);
    onClose();
  };

  const applyEnvelope = () => {
    if (!selectedObject) return;
    const amt = Math.max(-0.9, Math.min(0.9, envelopeAmount / 100));
    const targets =
      selectedObject.type === 'activeselection'
        ? (selectedObject as fabric.ActiveSelection).getObjects()
        : [selectedObject];

    const mappedPresetId =
      envelopePreset === 'arc_top'
        ? 'inward_pinch'
        : envelopePreset === 'bulge'
        ? 'bulge_out'
        : envelopePreset;

    let lastResult: fabric.FabricObject | null = null;
    for (const target of targets) {
      lastResult = applyEnvelopePresetToTarget(canvas, target, mappedPresetId, amt);
    }
    if (targets.length === 1 && lastResult) {
      canvas.setActiveObject(lastResult);
      (canvas as any).fire('envelope:updated', { target: lastResult });
    }
    canvas.requestRenderAll();
    onCanvasUpdated('Envelope');
    onToast?.(`Applied ${envelopePreset.replace(/_/g, ' ')} Envelope`);
    onClose();
  };

  const applyExtrude = async () => {
    if (!selectedObject) return;
    await applyExtrudeParamsToTarget(canvas, selectedObject, {
      extrudeType: 'small_back',
      offsetX: extrudeDepthX * 2,
      offsetY: extrudeDepthY * 2,
      depth: 50,
      colorMode: 'solid',
      solidColor: extrudeColor,
    });
    onCanvasUpdated('Extrude');
    onToast?.('Applied 3D Extrude');
    onClose();
  };

  const applyLens = () => {
    if (!selectedObject) return;
    applyLensToObject(selectedObject, lensType, lensAmount, lensColor);
    canvas.requestRenderAll();
    onCanvasUpdated('Lens');
    onToast?.(`Applied ${lensType.replace('_', ' ')} Lens`);
    onClose();
  };

  const applyPointillizer = () => {
    if (!selectedObject) return;
    const bound = selectedObject.getBoundingRect();
    const offData = selectedObject.toDataURL({
      format: 'png',
      multiplier: 1,
      withoutShadow: true,
      enableRetinaScaling: false,
    });
    const img = new Image();
    img.onload = () => {
      const c = document.createElement('canvas');
      c.width = Math.max(1, img.width);
      c.height = Math.max(1, img.height);
      const ctx = c.getContext('2d')!;
      ctx.drawImage(img, 0, 0);
      const pix = ctx.getImageData(0, 0, c.width, c.height).data;
      // Auto-adapt spacing if object is huge so we never generate > ~1800 dots
      const minSafeSpacing = Math.sqrt((c.width * c.height) / 1800);
      const step = Math.max(pointSpacing, minSafeSpacing);
      const sxRatio = bound.width / Math.max(1, c.width);
      const syRatio = bound.height / Math.max(1, c.height);
      const dots: fabric.Circle[] = [];
      for (let y = step / 2; y < c.height; y += step) {
        for (let x = step / 2; x < c.width; x += step) {
          const ix = Math.floor(x);
          const iy = Math.floor(y);
          const idx = (iy * c.width + ix) * 4;
          if (pix[idx + 3] < 40) continue;
          const col = rgbToHex(pix[idx], pix[idx + 1], pix[idx + 2]);
          const dot = new fabric.Circle({
            left: bound.left + x * sxRatio,
            top: bound.top + y * syRatio,
            originX: 'center',
            originY: 'center',
            radius: Math.max(1.5, pointDotSize / 2),
            fill: col,
            strokeWidth: 0,
            objectCaching: false,
          });
          dots.push(dot);
        }
      }
      if (dots.length > 0) {
        const grp = new fabric.Group(dots, { objectCaching: false });
        ensureObjectId(grp, 'Pointillizer Mosaic');
        disableObjectCaching(grp);
        removeSelectedTarget(canvas, selectedObject);
        canvas.add(grp);
        canvas.setActiveObject(grp);
        canvas.requestRenderAll();
        onCanvasUpdated('Pointillizer');
        onToast?.(`Created Pointillizer mosaic (${dots.length} vector dots)`);
      } else {
        onToast?.('Object has no visible pixels for Pointillizer');
      }
      onClose();
    };
    img.src = offData;
  };

  const applyPhotoCocktail = async () => {
    if (!selectedObject) return;
    const bound = selectedObject.getBoundingRect();
    const cols = Math.max(2, Math.min(8, cocktailCols));
    const cellScale = 1 / cols;
    const gap = 4;
    const tiles: fabric.FabricObject[] = [];
    for (let row = 0; row < cols; row++) {
      for (let col = 0; col < cols; col++) {
        const clone = await makeCloneableTemplate(selectedObject);
        clone.set({
          scaleX: (clone.scaleX || 1) * cellScale,
          scaleY: (clone.scaleY || 1) * cellScale,
          left: bound.left + col * (bound.width / cols + gap),
          top: bound.top + row * (bound.height / cols + gap),
          opacity: 0.75 + ((row + col) % 2) * 0.25,
        });
        disableObjectCaching(clone);
        tiles.push(clone);
      }
    }
    const grp = new fabric.Group(tiles, { objectCaching: false });
    ensureObjectId(grp, 'PhotoCocktail Grid');
    disableObjectCaching(grp);
    removeSelectedTarget(canvas, selectedObject);
    canvas.add(grp);
    canvas.setActiveObject(grp);
    canvas.requestRenderAll();
    onCanvasUpdated('PhotoCocktail');
    onToast?.(`Created ${cols}×${cols} PhotoCocktail collage`);
    onClose();
  };

  const applyFilterEffect = async () => {
    if (!selectedObject || dialog.kind !== 'filter' || !previewSrcCanvas) return;
    clearLiveCanvasPreview();
    if (isEmbossDialog) {
      if (!embossParams.enabled && (selectedObject as any).embossConfig) {
        await removeEmbossFromTarget(canvas, selectedObject);
        onCanvasUpdated('Remove Emboss');
        onToast?.('Removed Emboss effect');
        onClose();
        return;
      }
      if (!embossParams.enabled) {
        onClose();
        return;
      }
      await applyEmbossParamsToTarget(canvas, selectedObject, embossParams);
      onCanvasUpdated('Emboss');
      onToast?.(
        `Applied Emboss (Depth: ${embossParams.depth}, Level: ${embossParams.level}, ${embossParams.direction}°)`
      );
      onClose();
      return;
    }
    if (isRotate3DDialog) {
      if (!rotate3dParams.enabled && (selectedObject as any).rotate3dConfig) {
        await removeRotate3DFromTarget(canvas, selectedObject);
        onCanvasUpdated('Remove 3D Rotate');
        onToast?.('Removed 3D Rotate effect');
        onClose();
        return;
      }
      if (!rotate3dParams.enabled) {
        onClose();
        return;
      }
      await applyRotate3DParamsToTarget(canvas, selectedObject, rotate3dParams);
      onCanvasUpdated('3D Rotate');
      onToast?.(
        `Applied 3D Rotate (V: ${rotate3dParams.vertical}°, H: ${rotate3dParams.horizontal}°${
          rotate3dParams.bestFit ? ', Best fit' : ''
        })`
      );
      onClose();
      return;
    }
    if (isCylinderDialog) {
      if (!cylinderParams.enabled && (selectedObject as any).cylinderConfig) {
        await removeCylinderFromTarget(canvas, selectedObject);
        onCanvasUpdated('Remove Cylinder');
        onToast?.('Removed Cylinder effect');
        onClose();
        return;
      }
      if (!cylinderParams.enabled) {
        onClose();
        return;
      }
      await applyCylinderParamsToTarget(canvas, selectedObject, cylinderParams);
      onCanvasUpdated('Cylinder');
      onToast?.(
        `Applied Cylinder (${cylinderParams.mode === 'horizontal' ? 'Horizontal' : 'Vertical'}, ${
          cylinderParams.percentage
        }%)`
      );
      onClose();
      return;
    }
    if (isPageCurlDialog) {
      if (!pageCurlParams.enabled && (selectedObject as any).pageCurlConfig) {
        await removePageCurlFromTarget(canvas, selectedObject);
        onCanvasUpdated('Remove Page Curl');
        onToast?.('Removed Page Curl effect');
        onClose();
        return;
      }
      if (!pageCurlParams.enabled) {
        onClose();
        return;
      }
      await applyPageCurlParamsToTarget(canvas, selectedObject, pageCurlParams);
      onCanvasUpdated('Page Curl');
      onToast?.(
        `Applied Page Curl (${pageCurlParams.corner}, W: ${pageCurlParams.width}, H: ${pageCurlParams.height})`
      );
      onClose();
      return;
    }
    if (isPinchPunchDialog) {
      if (!pinchPunchParams.enabled && (selectedObject as any).pinchPunchConfig) {
        await removePinchPunchFromTarget(canvas, selectedObject);
        onCanvasUpdated('Remove Pinch/Punch');
        onToast?.('Removed Pinch/Punch effect');
        onClose();
        return;
      }
      if (!pinchPunchParams.enabled) {
        onClose();
        return;
      }
      await applyPinchPunchParamsToTarget(canvas, selectedObject, pinchPunchParams);
      onCanvasUpdated('Pinch/Punch');
      onToast?.(`Applied Pinch/Punch (${pinchPunchParams.amount})`);
      onClose();
      return;
    }
    if (isSphereDialog) {
      if (!sphereParams.enabled && (selectedObject as any).sphereConfig) {
        await removeSphereFromTarget(canvas, selectedObject);
        onCanvasUpdated('Remove Sphere');
        onToast?.('Removed Sphere effect');
        onClose();
        return;
      }
      if (!sphereParams.enabled) {
        onClose();
        return;
      }
      await applySphereParamsToTarget(canvas, selectedObject, sphereParams);
      onCanvasUpdated('Sphere');
      onToast?.(`Applied Sphere (${sphereParams.percentage}%, ${sphereParams.optimize})`);
      onClose();
      return;
    }
    if (isZigZagDialog) {
      if (!zigZagParams.enabled && (selectedObject as any).zigZagConfig) {
        await removeZigZagFromTarget(canvas, selectedObject);
        onCanvasUpdated('Remove Zig Zag');
        onToast?.('Removed Zig Zag effect');
        onClose();
        return;
      }
      if (!zigZagParams.enabled) {
        onClose();
        return;
      }
      await applyZigZagParamsToTarget(canvas, selectedObject, zigZagParams);
      onCanvasUpdated('Zig Zag');
      onToast?.(`Applied Zig Zag (Waves: ${zigZagParams.waves}, Strength: ${zigZagParams.strength})`);
      onClose();
      return;
    }
    if (isBlurDialog && activeBlurId) {
      const sourceCanvas = fullSrcCanvas || previewSrcCanvas;
      const { canvas: blurred, padX, padY } = applyBlurEffect(
        sourceCanvas,
        activeBlurId,
        blurParams,
        true
      );
      const dataUrl = blurred.toDataURL('image/png');
      const bound = selectedObject.getBoundingRect();
      const origW = Math.max(1, sourceCanvas.width);
      const origH = Math.max(1, sourceCanvas.height);
      const padSceneX = (padX / origW) * bound.width;
      const padSceneY = (padY / origH) * bound.height;
      const imgObj = await fabric.FabricImage.fromURL(dataUrl);
      imgObj.set({
        left: bound.left - padSceneX,
        top: bound.top - padSceneY,
        scaleX: (bound.width + padSceneX * 2) / Math.max(1, imgObj.width || 1),
        scaleY: (bound.height + padSceneY * 2) / Math.max(1, imgObj.height || 1),
        originX: 'left',
        originY: 'top',
        objectCaching: false,
      });
      (imgObj as any).hasEffects = true;
      ensureObjectId(imgObj, `${dialog.effectName.replace(/\.\.\.$/, '')} Effect`);
      disableObjectCaching(imgObj);
      removeSelectedTarget(canvas, selectedObject);
      canvas.add(imgObj);
      canvas.setActiveObject(imgObj);
      canvas.requestRenderAll();
      onCanvasUpdated(dialog.effectName);
      onToast?.(`Applied ${dialog.effectName.replace(/\.\.\.$/, '')}`);
      onClose();
      return;
    }
    if (isCameraDialog && activeCameraId) {
      if (!isCameraEffectEnabled(activeCameraId, cameraState)) {
        onClose();
        return;
      }
      const sourceCanvas = fullSrcCanvas || previewSrcCanvas;
      const processed = applyCameraEffect(sourceCanvas, activeCameraId, cameraState);
      const dataUrl = processed.toDataURL('image/png');
      const bound = selectedObject.getBoundingRect();
      const imgObj = await fabric.FabricImage.fromURL(dataUrl);
      imgObj.set({
        left: bound.left,
        top: bound.top,
        scaleX: bound.width / Math.max(1, imgObj.width || 1),
        scaleY: bound.height / Math.max(1, imgObj.height || 1),
        originX: 'left',
        originY: 'top',
        objectCaching: false,
      });
      (imgObj as any).hasEffects = true;
      ensureObjectId(imgObj, `${dialog.effectName.replace(/\.\.\.$/, '')} Effect`);
      disableObjectCaching(imgObj);
      removeSelectedTarget(canvas, selectedObject);
      canvas.add(imgObj);
      canvas.setActiveObject(imgObj);
      canvas.requestRenderAll();
      onCanvasUpdated(dialog.effectName);
      onToast?.(`Applied ${dialog.effectName.replace(/\.\.\.$/, '')}`);
      onClose();
      return;
    }
    if (isCatalogDialog && activeCatalogSchema) {
      if (catalogValues.enabled === false) {
        onClose();
        return;
      }
      const sourceCanvas = fullSrcCanvas || previewSrcCanvas;
      const processed = applyCatalogEffect(sourceCanvas, activeCatalogSchema.id, catalogValues);
      const dataUrl = processed.toDataURL('image/png');
      const bound = selectedObject.getBoundingRect();
      const imgObj = await fabric.FabricImage.fromURL(dataUrl);
      imgObj.set({
        left: bound.left,
        top: bound.top,
        scaleX: bound.width / Math.max(1, imgObj.width || 1),
        scaleY: bound.height / Math.max(1, imgObj.height || 1),
        originX: 'left',
        originY: 'top',
        objectCaching: false,
      });
      (imgObj as any).hasEffects = true;
      ensureObjectId(imgObj, `${activeCatalogSchema.label} Effect`);
      disableObjectCaching(imgObj);
      removeSelectedTarget(canvas, selectedObject);
      canvas.add(imgObj);
      canvas.setActiveObject(imgObj);
      canvas.requestRenderAll();
      onCanvasUpdated(dialog.effectName);
      onToast?.(`Applied ${activeCatalogSchema.category} → ${activeCatalogSchema.label}`);
      onClose();
      return;
    }
    const processed = applyPixelEffectToCanvas(
      fullSrcCanvas || previewSrcCanvas,
      dialog.effectName,
      dialog.category,
      filterAmount
    );
    const dataUrl = processed.toDataURL('image/png');
    const bound = selectedObject.getBoundingRect();
    const imgObj = await fabric.FabricImage.fromURL(dataUrl);
    imgObj.set({
      left: bound.left,
      top: bound.top,
      scaleX: bound.width / Math.max(1, imgObj.width || 1),
      scaleY: bound.height / Math.max(1, imgObj.height || 1),
      originX: 'left',
      originY: 'top',
      objectCaching: false,
    });
    (imgObj as any).hasEffects = true;
    ensureObjectId(imgObj, `${dialog.effectName.replace(/\.\.\.$/, '')} Effect`);
    disableObjectCaching(imgObj);
    removeSelectedTarget(canvas, selectedObject);
    canvas.add(imgObj);
    canvas.setActiveObject(imgObj);
    canvas.requestRenderAll();
    onCanvasUpdated(dialog.effectName);
    onToast?.(`Applied ${dialog.category} → ${dialog.effectName}`);
    onClose();
  };

  const titleMap: Record<string, string> = {
    flatten_effects: 'Corners',
    bevel: 'Bevel Effect',
    blend: 'Blend Effect',
    contour: 'Contour (Ctrl+F9)',
    envelope: 'Envelope (Ctrl+F7)',
    extrude: 'Extrude 3D',
    lens: 'Lens (Alt+F3)',
    photococktail: 'PhotoCocktail Collage',
    pointillizer: 'Pointillizer Vector Mosaic',
  };

  const modalTitle =
    dialog.kind === 'filter'
      ? `${dialog.category} — ${dialog.effectName.replace(/\.\.\.$/, '')}`
      : titleMap[dialog.kind] || 'Effect';

  const applyCorners = () => {
    if (!selectedObject) return;
    const res = applyCornersToCanvasSelection(canvas, selectedObject, cornersConfig);
    if (res.ok) {
      const modeName =
        cornersConfig.mode === 'fillet'
          ? 'Fillet'
          : cornersConfig.mode === 'scallop'
          ? 'Scallop'
          : 'Chamfer';
      onCanvasUpdated(`Flatten Effects — ${modeName}`);
    }
    onToast?.(res.message);
  };

  const hasRasterEffects = Boolean(
    selectedObject &&
      (selectedObject.shadow ||
        (selectedObject.opacity ?? 1) < 0.99 ||
        (selectedObject as any).hasEffects ||
        (selectedObject as any).metallicEffectConfig ||
        typeof selectedObject.fill === 'object' ||
        selectedObject.type === 'group' ||
        selectedObject.type === 'activeselection')
  );

  const handleConfirm = () => {
    if (dialog.kind === 'flatten_effects') applyCorners();
    else if (dialog.kind === 'contour') applyContour();
    else if (dialog.kind === 'bevel') applyBevel();
    else if (dialog.kind === 'blend') applyBlend();
    else if (dialog.kind === 'envelope') applyEnvelope();
    else if (dialog.kind === 'extrude') applyExtrude();
    else if (dialog.kind === 'lens') applyLens();
    else if (dialog.kind === 'pointillizer') applyPointillizer();
    else if (dialog.kind === 'photococktail') applyPhotoCocktail();
    else if (dialog.kind === 'filter') applyFilterEffect();
  };

  const isCornersDialog = dialog.kind === 'flatten_effects';

  const bodyContent = (
    <div
      className={
        inline
          ? `w-full flex flex-col border-b text-[12px] ${panelCls}`
          : `${isCornersDialog ? 'w-[304px]' : 'w-[390px]'} max-h-[94vh] flex flex-col border shadow-2xl text-[12px] ${panelCls}`
      }
    >
      <div
        className={`h-[30px] shrink-0 px-3 flex items-center justify-between border-b ${
          isDark ? 'bg-[#44474d] border-[#646870]' : 'bg-white border-[#dcdcdc]'
        }`}
      >
        <span className="font-semibold flex items-center gap-1.5 truncate pr-2">
          {!isCornersDialog && <Sparkles className="w-3.5 h-3.5 text-[#0078d7] shrink-0" />}
          <span className="truncate">{modalTitle}</span>
        </span>
        <button
          type="button"
          title="Close effect properties"
          onClick={onClose}
          className={`w-6 h-6 -mr-1 flex items-center justify-center shrink-0 rounded-xs hover:bg-[#e81123] hover:text-white transition-colors cursor-pointer`}
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      <div className={`${inline ? 'p-3' : isCornersDialog ? 'p-3' : 'p-4'} space-y-3 ${inline ? '' : 'overflow-y-auto'}`}>
        {!selectedObject && (
          <div className="p-2 bg-amber-500/10 border border-amber-500/40 text-amber-600 dark:text-amber-300 text-[11px]">
            Select an object on the canvas first to apply this effect.
          </div>
        )}

        {isCornersDialog && (
          <CornersPropertiesPanel
            config={cornersConfig}
            onChange={setCornersConfig}
            documentUnit={documentUnit}
            theme={theme}
            canApply={canApplyCornersToObject(selectedObject)}
            onApply={applyCorners}
            hasRasterEffects={hasRasterEffects}
            onFlattenToRaster={
              onFlattenToRaster
                ? () => {
                    onFlattenToRaster();
                    onClose();
                  }
                : undefined
            }
          />
        )}

        {dialog.kind === 'filter' && (
          <div className="space-y-3">
            <div
              className={`w-full ${
                isCameraDialog && activeCameraId === 'lighting_effects'
                  ? inline
                    ? 'h-48'
                    : 'h-56'
                  : inline
                  ? 'h-36'
                  : 'h-44'
              } border border-zinc-500 flex items-center justify-center overflow-hidden p-4 relative ${
                isBlurDialog ? '' : isDark ? 'bg-[#060A12]' : 'bg-[#EEF2F7]'
              }`}
              style={
                isBlurDialog
                  ? {
                      backgroundColor: isDark ? '#1e293b' : '#ffffff',
                      backgroundImage: isDark
                        ? 'linear-gradient(45deg, #334155 25%, transparent 25%), linear-gradient(-45deg, #334155 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #334155 75%), linear-gradient(-45deg, transparent 75%, #334155 75%)'
                        : 'linear-gradient(45deg, #e2e8f0 25%, transparent 25%), linear-gradient(-45deg, #e2e8f0 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #e2e8f0 75%), linear-gradient(-45deg, transparent 75%, #e2e8f0 75%)',
                      backgroundSize: '12px 12px',
                      backgroundPosition: '0 0, 0 6px, 6px -6px, -6px 0',
                    }
                  : undefined
              }
            >
              <div className="relative inline-flex items-center justify-center max-w-full max-h-full">
                <canvas
                  ref={previewOutRef}
                  onClick={(e) => {
                    if (
                      isCatalogDialog &&
                      catalogEyedropperKey &&
                      previewSrcCanvas &&
                      previewOutRef.current
                    ) {
                      const sampled = sampleCanvasPixelHex(
                        previewSrcCanvas,
                        e.clientX,
                        e.clientY,
                        previewOutRef.current
                      );
                      if (sampled) {
                        setCatalogValues((prev) => ({ ...prev, [catalogEyedropperKey]: sampled }));
                      }
                      setCatalogEyedropperKey(null);
                      return;
                    }
                    if (isCatalogDialog && catalogPickCenter && previewOutRef.current) {
                      const rect = previewOutRef.current.getBoundingClientRect();
                      if (rect.width > 0 && rect.height > 0) {
                        const nx = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
                        const ny = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
                        setCatalogValues((prev) => ({ ...prev, center: [nx, ny] }));
                      }
                      setCatalogPickCenter(false);
                      return;
                    }
                    if (isCameraDialog && cameraPickCenter && previewOutRef.current) {
                      const rect = previewOutRef.current.getBoundingClientRect();
                      if (rect.width > 0 && rect.height > 0) {
                        const nx = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
                        const ny = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
                        if (activeCameraId === 'lens_flare') {
                          setCameraState((prev) => ({
                            ...prev,
                            lens_flare: { ...prev.lens_flare, centerX: nx, centerY: ny },
                          }));
                        } else if (activeCameraId === 'spot_filter') {
                          setCameraState((prev) => ({
                            ...prev,
                            spot_filter: { ...prev.spot_filter, centerX: nx, centerY: ny },
                          }));
                        }
                      }
                      setCameraPickCenter(false);
                      return;
                    }
                    if (isCameraDialog && cameraEyedropper && previewSrcCanvas && previewOutRef.current) {
                      const sampled = sampleCanvasPixelHex(
                        previewSrcCanvas,
                        e.clientX,
                        e.clientY,
                        previewOutRef.current
                      );
                      if (sampled) {
                        setCameraState((prev) => ({
                          ...prev,
                          lens_flare: { ...prev.lens_flare, color: sampled },
                        }));
                      }
                      setCameraEyedropper(false);
                      return;
                    }
                    if (isBlurDialog && blurPickCenter && previewOutRef.current) {
                      const rect = previewOutRef.current.getBoundingClientRect();
                      if (rect.width > 0 && rect.height > 0) {
                        const nx = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
                        const ny = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
                        setBlurParams((prev) => ({ ...prev, centerX: nx, centerY: ny }));
                      }
                      setBlurPickCenter(false);
                      return;
                    }
                    if (isEmbossDialog && embossEyedropper && previewSrcCanvas && previewOutRef.current) {
                      const sampled = sampleCanvasPixelHex(
                        previewSrcCanvas,
                        e.clientX,
                        e.clientY,
                        previewOutRef.current
                      );
                      if (sampled) {
                        setEmbossParams((prev) => ({
                          ...prev,
                          colorMode: 'other',
                          otherColor: sampled,
                        }));
                      }
                      setEmbossEyedropper(false);
                      return;
                    }
                    if (isPageCurlDialog && pageCurlEyedropper && previewSrcCanvas && previewOutRef.current) {
                      const sampled = sampleCanvasPixelHex(
                        previewSrcCanvas,
                        e.clientX,
                        e.clientY,
                        previewOutRef.current
                      );
                      if (sampled) {
                        setPageCurlParams((prev) => ({
                          ...prev,
                          [pageCurlEyedropper]: sampled,
                        }));
                      }
                      setPageCurlEyedropper(null);
                      return;
                    }
                    if (isPinchPunchDialog && pinchPunchPickCenter && previewOutRef.current) {
                      const rect = previewOutRef.current.getBoundingClientRect();
                      if (rect.width > 0 && rect.height > 0) {
                        const nx = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
                        const ny = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
                        setPinchPunchParams((prev) => ({ ...prev, centerX: nx, centerY: ny }));
                      }
                      setPinchPunchPickCenter(false);
                      return;
                    }
                    if (isSphereDialog && spherePickCenter && previewOutRef.current) {
                      const rect = previewOutRef.current.getBoundingClientRect();
                      if (rect.width > 0 && rect.height > 0) {
                        const nx = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
                        const ny = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
                        setSphereParams((prev) => ({ ...prev, centerX: nx, centerY: ny }));
                      }
                      setSpherePickCenter(false);
                      return;
                    }
                    if (isZigZagDialog && zigZagPickCenter && previewOutRef.current) {
                      const rect = previewOutRef.current.getBoundingClientRect();
                      if (rect.width > 0 && rect.height > 0) {
                        const nx = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
                        const ny = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
                        setZigZagParams((prev) => ({ ...prev, centerX: nx, centerY: ny }));
                      }
                      setZigZagPickCenter(false);
                    }
                  }}
                  className={`${
                    isCameraDialog && activeCameraId === 'lighting_effects'
                      ? 'w-auto h-auto max-w-full max-h-full block'
                      : 'max-w-full max-h-full object-contain block'
                  } ${
                    (isCatalogDialog && (catalogPickCenter || catalogEyedropperKey)) ||
                    (isCameraDialog && (cameraPickCenter || cameraEyedropper)) ||
                    (isBlurDialog && blurPickCenter) ||
                    (isEmbossDialog && embossEyedropper) ||
                    (isPageCurlDialog && pageCurlEyedropper) ||
                    (isPinchPunchDialog && pinchPunchPickCenter) ||
                    (isSphereDialog && spherePickCenter) ||
                    (isZigZagDialog && zigZagPickCenter)
                      ? 'cursor-crosshair'
                      : ''
                  }`}
                />
                {isCameraDialog && activeCameraId === 'lighting_effects' && cameraState.lighting_effects.enabled && (
                  <LightingPreviewOverlay
                    lights={cameraState.lighting_effects.lights}
                    activeLightId={cameraState.lighting_effects.activeLightId}
                    onSelectLight={(id) =>
                      setCameraState((prev) => ({
                        ...prev,
                        lighting_effects: { ...prev.lighting_effects, activeLightId: id },
                      }))
                    }
                    onUpdateLight={(id, patch) =>
                      setCameraState((prev) => ({
                        ...prev,
                        lighting_effects: {
                          ...prev.lighting_effects,
                          lights: prev.lighting_effects.lights.map((l) =>
                            l.id === id ? { ...l, ...patch } : l
                          ),
                        },
                      }))
                    }
                  />
                )}
              </div>
                {isCatalogDialog && catalogPickCenter && (
                  <div className="absolute bottom-1.5 left-1/2 -translate-x-1/2 px-2 py-0.5 rounded bg-black/75 text-white text-[10px] pointer-events-none">
                    Click preview to place {activeCatalogSchema?.label} center
                  </div>
                )}
                {isCameraDialog && cameraPickCenter && (
                  <div className="absolute bottom-1.5 left-1/2 -translate-x-1/2 px-2 py-0.5 rounded bg-black/75 text-white text-[10px] pointer-events-none">
                    Click preview to place {activeCameraId === 'lens_flare' ? 'flare' : 'spot'} center
                  </div>
                )}
                {isCameraDialog && cameraEyedropper && (
                  <div className="absolute bottom-1.5 left-1/2 -translate-x-1/2 px-2 py-0.5 rounded bg-black/75 text-white text-[10px] pointer-events-none">
                    Click preview to sample flare color
                  </div>
                )}
                {isBlurDialog && blurPickCenter && (
                  <div className="absolute bottom-1.5 left-1/2 -translate-x-1/2 px-2 py-0.5 rounded bg-black/75 text-white text-[10px] pointer-events-none">
                    Click preview to set blur center
                  </div>
                )}
                {isEmbossDialog && embossEyedropper && (
                  <div className="absolute bottom-1.5 left-1/2 -translate-x-1/2 px-2 py-0.5 rounded bg-black/75 text-white text-[10px] pointer-events-none">
                    Click preview to sample Emboss color
                  </div>
                )}
                {isPageCurlDialog && pageCurlEyedropper && (
                  <div className="absolute bottom-1.5 left-1/2 -translate-x-1/2 px-2 py-0.5 rounded bg-black/75 text-white text-[10px] pointer-events-none">
                    Click preview to sample{' '}
                    {pageCurlEyedropper === 'curlColor' ? 'Curl Color' : 'Background Color'}
                  </div>
                )}
                {isPinchPunchDialog && pinchPunchPickCenter && (
                  <div className="absolute bottom-1.5 left-1/2 -translate-x-1/2 px-2 py-0.5 rounded bg-black/75 text-white text-[10px] pointer-events-none">
                    Click preview to set Pinch/Punch center
                  </div>
                )}
                {isSphereDialog && spherePickCenter && (
                  <div className="absolute bottom-1.5 left-1/2 -translate-x-1/2 px-2 py-0.5 rounded bg-black/75 text-white text-[10px] pointer-events-none">
                    Click preview to set Sphere center
                  </div>
                )}
                {isZigZagDialog && zigZagPickCenter && (
                  <div className="absolute bottom-1.5 left-1/2 -translate-x-1/2 px-2 py-0.5 rounded bg-black/75 text-white text-[10px] pointer-events-none">
                    Click preview to set Zig Zag center
                  </div>
                )}
              </div>
              {isEmbossDialog ? (
                <EmbossControlsPanel
                  params={embossParams}
                  onChange={(next) => setEmbossParams(next)}
                  onReset={() => setEmbossParams({ ...DEFAULT_EMBOSS_PARAMS })}
                  theme={theme}
                  collapsible={false}
                  eyedropperActive={embossEyedropper}
                  onTriggerEyedropper={async () => {
                    if (embossEyedropper) {
                      setEmbossEyedropper(false);
                      return;
                    }
                    const EyeDropperCtor = (window as any).EyeDropper;
                    if (typeof EyeDropperCtor === 'function') {
                      try {
                        const res = await new EyeDropperCtor().open();
                        if (res?.sRGBHex) {
                          setEmbossParams((prev) => ({
                            ...prev,
                            colorMode: 'other',
                            otherColor: res.sRGBHex,
                          }));
                          return;
                        }
                      } catch {
                        // Fall through to canvas preview sampler
                      }
                    }
                    setEmbossEyedropper(true);
                  }}
                />
              ) : isRotate3DDialog ? (
                <Rotate3DControlsPanel
                  params={rotate3dParams}
                  onChange={(next) => setRotate3DParams(next)}
                  onReset={() => setRotate3DParams({ ...DEFAULT_ROTATE3D_PARAMS })}
                  theme={theme}
                  collapsible={false}
                />
              ) : isCylinderDialog ? (
                <CylinderControlsPanel
                  params={cylinderParams}
                  onChange={(next) => setCylinderParams(next)}
                  onReset={() => setCylinderParams({ ...DEFAULT_CYLINDER_PARAMS })}
                  theme={theme}
                  collapsible={false}
                />
              ) : isPageCurlDialog ? (
                <PageCurlControlsPanel
                  params={pageCurlParams}
                  onChange={(next) => setPageCurlParams(next)}
                  onReset={() => setPageCurlParams({ ...DEFAULT_PAGE_CURL_PARAMS })}
                  theme={theme}
                  collapsible={false}
                  activeEyedropperTarget={pageCurlEyedropper}
                  onTriggerEyedropper={async (field) => {
                    if (pageCurlEyedropper === field) {
                      setPageCurlEyedropper(null);
                      return;
                    }
                    const EyeDropperCtor = (window as any).EyeDropper;
                    if (typeof EyeDropperCtor === 'function') {
                      try {
                        const res = await new EyeDropperCtor().open();
                        if (res?.sRGBHex) {
                          setPageCurlParams((prev) => ({
                            ...prev,
                            [field]: res.sRGBHex,
                          }));
                          return;
                        }
                      } catch {
                        // Fall back to canvas preview sampler
                      }
                    }
                    setPageCurlEyedropper(field);
                  }}
                />
              ) : isPinchPunchDialog ? (
                <PinchPunchControlsPanel
                  params={pinchPunchParams}
                  onChange={(next) => setPinchPunchParams(next)}
                  onReset={() => setPinchPunchParams({ ...DEFAULT_PINCH_PUNCH_PARAMS })}
                  centerPickActive={pinchPunchPickCenter}
                  onToggleCenterPick={() => setPinchPunchPickCenter((prev) => !prev)}
                  theme={theme}
                  collapsible={false}
                />
              ) : isSphereDialog ? (
                <SphereControlsPanel
                  params={sphereParams}
                  onChange={(next) => setSphereParams(next)}
                  onReset={() => setSphereParams({ ...DEFAULT_SPHERE_PARAMS })}
                  centerPickActive={spherePickCenter}
                  onToggleCenterPick={() => setSpherePickCenter((prev) => !prev)}
                  theme={theme}
                  collapsible={false}
                />
              ) : isZigZagDialog ? (
                <ZigZagControlsPanel
                  params={zigZagParams}
                  onChange={(next) => setZigZagParams(next)}
                  onReset={() => setZigZagParams({ ...DEFAULT_ZIG_ZAG_PARAMS })}
                  centerPickActive={zigZagPickCenter}
                  onToggleCenterPick={() => setZigZagPickCenter((prev) => !prev)}
                  theme={theme}
                  collapsible={false}
                />
              ) : isBlurDialog && activeBlurId ? (
                <div className="space-y-3">
                  <div>
                    <div className="flex items-center justify-between text-[11px] mb-1">
                      <span>{getBlurAmountLabel(activeBlurId)}</span>
                      <div className="flex items-center gap-1.5">
                        <input
                          type="number"
                          min={1}
                          max={100}
                          value={blurParams.amount}
                          onChange={(e) => {
                            const val = Math.max(1, Math.min(100, Number(e.target.value) || 1));
                            setBlurParams((prev) => ({ ...prev, amount: val }));
                          }}
                          className={`w-12 h-5 px-1 border text-right font-mono text-[11px] ${inputCls}`}
                        />
                        <button
                          type="button"
                          onClick={() => setBlurParams({ ...DEFAULT_BLUR_PARAMS })}
                          className={`px-1.5 h-5 text-[10px] border cursor-pointer ${inputCls}`}
                          title="Reset blur settings"
                        >
                          Reset
                        </button>
                      </div>
                    </div>
                    <input
                      type="range"
                      min={1}
                      max={100}
                      value={blurParams.amount}
                      onChange={(e) =>
                        setBlurParams((prev) => ({ ...prev, amount: Number(e.target.value) }))
                      }
                      className="w-full accent-[#0078d7] cursor-pointer"
                    />
                  </div>

                  {(activeBlurId === 'motion_blur' || activeBlurId === 'directional_smooth') && (
                    <div>
                      <div className="flex items-center justify-between text-[11px] mb-1">
                        <span>Direction Angle</span>
                        <span className="font-mono">{blurParams.angle}°</span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={360}
                        value={blurParams.angle}
                        onChange={(e) =>
                          setBlurParams((prev) => ({ ...prev, angle: Number(e.target.value) }))
                        }
                        className="w-full accent-[#0078d7] cursor-pointer"
                      />
                    </div>
                  )}

                  {activeBlurId === 'smart_blur' && (
                    <div>
                      <div className="flex items-center justify-between text-[11px] mb-1">
                        <span>Edge Threshold</span>
                        <span className="font-mono">{blurParams.threshold}</span>
                      </div>
                      <input
                        type="range"
                        min={5}
                        max={100}
                        value={blurParams.threshold}
                        onChange={(e) =>
                          setBlurParams((prev) => ({
                            ...prev,
                            threshold: Number(e.target.value),
                          }))
                        }
                        className="w-full accent-[#0078d7] cursor-pointer"
                      />
                    </div>
                  )}

                  {activeBlurId === 'feather' && (
                    <div className="space-y-1">
                      <div className="text-[11px]">Edge Profile</div>
                      <div className="grid grid-cols-3 gap-1">
                        {(['linear', 'curved', 'smooth'] as FeatherEdgeMode[]).map((mode) => (
                          <button
                            key={mode}
                            type="button"
                            onClick={() => setBlurParams((prev) => ({ ...prev, edgeMode: mode }))}
                            className={`h-6 text-[11px] border capitalize cursor-pointer ${
                              blurParams.edgeMode === mode
                                ? 'bg-[#0078d7] text-white border-[#0078d7]'
                                : inputCls
                            }`}
                          >
                            {mode}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {activeBlurId === 'radial_blur' && (
                    <div className="space-y-1">
                      <div className="text-[11px]">Radial Mode</div>
                      <div className="grid grid-cols-2 gap-1">
                        {(['spin', 'zoom'] as RadialBlurMode[]).map((mode) => (
                          <button
                            key={mode}
                            type="button"
                            onClick={() =>
                              setBlurParams((prev) => ({ ...prev, radialMode: mode }))
                            }
                            className={`h-6 text-[11px] border capitalize cursor-pointer ${
                              blurParams.radialMode === mode
                                ? 'bg-[#0078d7] text-white border-[#0078d7]'
                                : inputCls
                            }`}
                          >
                            {mode}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {(activeBlurId === 'radial_blur' || activeBlurId === 'zoom_blur') && (
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <span>
                        Center: <span className="font-mono">{Math.round(blurParams.centerX * 100)}%, {Math.round(blurParams.centerY * 100)}%</span>
                      </span>
                      <button
                        type="button"
                        onClick={() => setBlurPickCenter((prev) => !prev)}
                        className={`px-2 h-6 text-[11px] border cursor-pointer ${
                          blurPickCenter
                            ? 'bg-[#0078d7] text-white border-[#0078d7]'
                            : inputCls
                        }`}
                      >
                        {blurPickCenter ? 'Cancel' : 'Pick Center'}
                      </button>
                    </div>
                  )}
                </div>
              ) : isCameraDialog && activeCameraId ? (
                <CameraControlsPanel
                  effectId={activeCameraId}
                  state={cameraState}
                  onChange={setCameraState}
                  isDark={isDark}
                  pickCenterActive={cameraPickCenter}
                  onTogglePickCenter={() => {
                    setCameraEyedropper(false);
                    setCameraPickCenter((prev) => !prev);
                  }}
                  eyedropperActive={cameraEyedropper}
                  onToggleEyedropper={() => {
                    setCameraPickCenter(false);
                    setCameraEyedropper((prev) => !prev);
                  }}
                  onNativeEyedropper={async () => {
                    const EyeDropperCtor = (window as any).EyeDropper;
                    if (typeof EyeDropperCtor === 'function') {
                      try {
                        const res = await new EyeDropperCtor().open();
                        if (res?.sRGBHex) return res.sRGBHex as string;
                      } catch {
                        // Fall through to canvas preview sampler
                      }
                    }
                    return null;
                  }}
                />
              ) : isCatalogDialog && activeCatalogSchema ? (
                <EffectsPropertyPanel
                  schema={activeCatalogSchema}
                  values={catalogValues}
                  onChange={setCatalogValues}
                  isDark={isDark}
                  pickCenterActive={catalogPickCenter}
                  onTogglePickCenter={() => setCatalogPickCenter((prev) => !prev)}
                  eyedropperKey={catalogEyedropperKey}
                  onToggleEyedropper={(key) =>
                    setCatalogEyedropperKey((prev) => (prev === key ? null : key))
                  }
                />
              ) : (
                <div>
                  <div className="flex justify-between text-[11px] mb-1">
                    <span>Effect Intensity / Amount</span>
                    <span className="font-mono">{filterAmount}%</span>
                  </div>
                  <input
                    type="range"
                    min={5}
                    max={100}
                    value={filterAmount}
                    onChange={(e) => setFilterAmount(Number(e.target.value))}
                    className="w-full accent-[#0078d7] cursor-pointer"
                  />
                </div>
              )}
            </div>
          )}

          {dialog.kind === 'contour' && (
            <div className="space-y-2.5">
              <div>
                <label className="block text-[11px] mb-1">Contour Direction:</label>
                <div className="grid grid-cols-3 gap-1.5">
                  {(['outside', 'inside', 'center'] as const).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setContourMode(m)}
                      className={`py-1 border capitalize ${
                        contourMode === m ? 'bg-[#0078d7] text-white border-[#0078d7]' : inputCls
                      }`}
                    >
                      {m}
                    </button>
                  ))}
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] mb-1">Steps:</label>
                  <input
                    type="number"
                    min={1}
                    max={20}
                    value={steps}
                    onChange={(e) => setSteps(Math.max(1, Number(e.target.value) || 1))}
                    className={`w-full h-6 px-2 border ${inputCls}`}
                  />
                </div>
                <div>
                  <label className="block text-[11px] mb-1">Offset (px):</label>
                  <input
                    type="number"
                    min={2}
                    max={60}
                    value={offsetPx}
                    onChange={(e) => setOffsetPx(Math.max(2, Number(e.target.value) || 4))}
                    className={`w-full h-6 px-2 border ${inputCls}`}
                  />
                </div>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[11px]">End Contour Color:</span>
                <input
                  type="color"
                  value={contourColor}
                  onChange={(e) => setContourColor(e.target.value)}
                  className="w-8 h-6 border border-zinc-400 cursor-pointer"
                />
              </div>
            </div>
          )}

          {dialog.kind === 'bevel' && (
            <div className="space-y-2.5">
              <div>
                <div className="flex justify-between text-[11px] mb-1">
                  <span>Bevel Distance</span>
                  <span className="font-mono">{bevelDistance} px</span>
                </div>
                <input
                  type="range"
                  min={2}
                  max={36}
                  value={bevelDistance}
                  onChange={(e) => setBevelDistance(Number(e.target.value))}
                  className="w-full accent-[#0078d7]"
                />
              </div>
              <div>
                <div className="flex justify-between text-[11px] mb-1">
                  <span>Shadow Intensity</span>
                  <span className="font-mono">{bevelIntensity}%</span>
                </div>
                <input
                  type="range"
                  min={10}
                  max={100}
                  value={bevelIntensity}
                  onChange={(e) => setBevelIntensity(Number(e.target.value))}
                  className="w-full accent-[#0078d7]"
                />
              </div>
            </div>
          )}

          {dialog.kind === 'blend' && (
            <div className="space-y-2.5">
              <div className="text-[11px] opacity-80">
                Select two objects to blend smoothly between them, or one object for a stepped fade blend.
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] mb-1">Blend Steps:</label>
                  <input
                    type="number"
                    min={2}
                    max={30}
                    value={steps}
                    onChange={(e) => setSteps(Math.max(2, Number(e.target.value) || 5))}
                    className={`w-full h-6 px-2 border ${inputCls}`}
                  />
                </div>
                <div>
                  <label className="block text-[11px] mb-1">Target Color:</label>
                  <input
                    type="color"
                    value={contourColor}
                    onChange={(e) => setContourColor(e.target.value)}
                    className="w-full h-6 border border-zinc-400 cursor-pointer"
                  />
                </div>
              </div>
            </div>
          )}

          {dialog.kind === 'envelope' && (
            <div className="space-y-2.5">
              <div>
                <label className="block text-[11px] mb-1">Envelope Warp Preset:</label>
                <select
                  value={envelopePreset}
                  onChange={(e) => setEnvelopePreset(e.target.value as any)}
                  className={`w-full h-6 px-1.5 border ${inputCls}`}
                >
                  <option value="arc_top">Inward Pinch (4-Side)</option>
                  <option value="bulge">Bulge Out (4-Side)</option>
                  <option value="skew_left">Slant Left</option>
                  <option value="skew_right">Slant Right</option>
                  {ENVELOPE_PRESETS.filter(
                    (p) => !['inward_pinch', 'bulge_out', 'skew_left', 'skew_right'].includes(p.id)
                  ).map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <div className="flex justify-between text-[11px] mb-1">
                  <span>Warp Amount</span>
                  <span className="font-mono">{envelopeAmount}%</span>
                </div>
                <input
                  type="range"
                  min={-100}
                  max={100}
                  value={envelopeAmount}
                  onChange={(e) => setEnvelopeAmount(Number(e.target.value))}
                  className="w-full accent-[#0078d7]"
                />
              </div>
            </div>
          )}

          {dialog.kind === 'extrude' && (
            <div className="space-y-2.5">
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] mb-1">Depth X (px):</label>
                  <input
                    type="number"
                    min={-100}
                    max={100}
                    value={extrudeDepthX}
                    onChange={(e) => setExtrudeDepthX(Number(e.target.value) || 0)}
                    className={`w-full h-6 px-2 border ${inputCls}`}
                  />
                </div>
                <div>
                  <label className="block text-[11px] mb-1">Depth Y (px):</label>
                  <input
                    type="number"
                    min={-100}
                    max={100}
                    value={extrudeDepthY}
                    onChange={(e) => setExtrudeDepthY(Number(e.target.value) || 0)}
                    className={`w-full h-6 px-2 border ${inputCls}`}
                  />
                </div>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[11px]">Extrude Shading Color:</span>
                <input
                  type="color"
                  value={extrudeColor}
                  onChange={(e) => setExtrudeColor(e.target.value)}
                  className="w-8 h-6 border border-zinc-400 cursor-pointer"
                />
              </div>
            </div>
          )}

          {dialog.kind === 'lens' && (
            <div className="space-y-2.5">
              <div>
                <label className="block text-[11px] mb-1">Lens Effect Type:</label>
                <select
                  value={lensType}
                  onChange={(e) => setLensType(e.target.value as any)}
                  className={`w-full h-6 px-1.5 border ${inputCls}`}
                >
                  <option value="transparency">Transparency</option>
                  <option value="invert">Invert</option>
                  <option value="grayscale">Grayscale</option>
                  <option value="color_add">Color Add / Tint</option>
                  <option value="brighten">Brighten</option>
                </select>
              </div>
              <div>
                <div className="flex justify-between text-[11px] mb-1">
                  <span>Rate / Amount</span>
                  <span className="font-mono">{lensAmount}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={lensAmount}
                  onChange={(e) => setLensAmount(Number(e.target.value))}
                  className="w-full accent-[#0078d7]"
                />
              </div>
              {lensType === 'color_add' && (
                <div className="flex items-center justify-between">
                  <span className="text-[11px]">Lens Tint Color:</span>
                  <input
                    type="color"
                    value={lensColor}
                    onChange={(e) => setLensColor(e.target.value)}
                    className="w-8 h-6 border border-zinc-400 cursor-pointer"
                  />
                </div>
              )}
            </div>
          )}

          {dialog.kind === 'pointillizer' && (
            <div className="space-y-2.5">
              <div>
                <div className="flex justify-between text-[11px] mb-1">
                  <span>Dot Diameter</span>
                  <span className="font-mono">{pointDotSize} px</span>
                </div>
                <input
                  type="range"
                  min={3}
                  max={20}
                  value={pointDotSize}
                  onChange={(e) => setPointDotSize(Number(e.target.value))}
                  className="w-full accent-[#0078d7]"
                />
              </div>
              <div>
                <div className="flex justify-between text-[11px] mb-1">
                  <span>Grid Spacing</span>
                  <span className="font-mono">{pointSpacing} px</span>
                </div>
                <input
                  type="range"
                  min={5}
                  max={28}
                  value={pointSpacing}
                  onChange={(e) => setPointSpacing(Number(e.target.value))}
                  className="w-full accent-[#0078d7]"
                />
              </div>
            </div>
          )}

          {dialog.kind === 'photococktail' && (
            <div className="space-y-2.5">
              <div>
                <div className="flex justify-between text-[11px] mb-1">
                  <span>Collage Grid Size</span>
                  <span className="font-mono">{cocktailCols} × {cocktailCols}</span>
                </div>
                <input
                  type="range"
                  min={2}
                  max={6}
                  value={cocktailCols}
                  onChange={(e) => setCocktailCols(Number(e.target.value))}
                  className="w-full accent-[#0078d7]"
                />
              </div>
            </div>
          )}
        </div>

        {!isCornersDialog && (
          <div className={`${inline ? 'px-3 pb-3 pt-2 border-t' : 'px-4 pb-3 pt-1'} flex items-center justify-end gap-2 ${isDark ? 'border-[#646870]' : 'border-[#dcdcdc]'}`}>
            <button
              type="button"
              disabled={!selectedObject}
              onClick={handleConfirm}
              className="w-[74px] h-[25px] bg-[#0078d7] hover:bg-[#0063b1] text-white text-[12px] font-medium disabled:opacity-40 cursor-pointer"
            >
              Apply
            </button>
            <button
              type="button"
              onClick={onClose}
              className={`w-[74px] h-[25px] border text-[12px] cursor-pointer ${
                isDark
                  ? 'bg-[#3e4147] hover:bg-[#52565e] border-[#686c75] text-zinc-100'
                  : 'bg-[#e1e1e1] hover:bg-[#e5f1fb] border-[#adadad] hover:border-[#0078d7] text-[#111]'
              }`}
            >
              Cancel
            </button>
          </div>
        )}
    </div>
  );

  if (inline) {
    return bodyContent;
  }

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-black/35 select-none font-sans"
      onMouseDown={(e) => e.stopPropagation()}
    >
      {bodyContent}
    </div>
  );
};
