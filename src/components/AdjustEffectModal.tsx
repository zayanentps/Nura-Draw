import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as fabric from 'fabric';
import { Eye, Pipette, RotateCcw, SlidersHorizontal, X } from 'lucide-react';
import { ThemeMode } from '../types';
import { disableObjectCaching, ensureObjectId } from '../utils/canvasHelpers';
import {
  AdjustChannel,
  AdjustEffectId,
  AdjustHistogram,
  BlackWhiteParams,
  ChannelMixerParams,
  ColorBalanceParams,
  CurvePoint,
  EqualizeParams,
  GammaParams,
  HSLParams,
  LevelsParams,
  LightParams,
  ReplaceColorsParams,
  SampleTargetParams,
  SelectiveBand,
  SelectiveColorParams,
  ToneCurveParams,
  ToneRange,
  VibranceParams,
  WhiteBalanceParams,
  applyAutoAdjustCanvas,
  applyBlackWhiteCanvas,
  applyChannelMixerCanvas,
  applyColorBalanceCanvas,
  applyDesaturateCanvas,
  applyEqualizeCanvas,
  applyGammaCanvas,
  applyHSLCanvas,
  applyLevelsCanvas,
  applyLightCanvas,
  applyReplaceColorsCanvas,
  applySampleTargetCanvas,
  applySelectiveColorCanvas,
  applyToneCurveCanvas,
  applyVibranceCanvas,
  applyWhiteBalanceCanvas,
  clamp255,
  computeHistogram,
  createDefaultBlackWhiteParams,
  createDefaultChannelMixerParams,
  createDefaultColorBalanceParams,
  createDefaultEqualizeParams,
  createDefaultGammaParams,
  createDefaultHSLParams,
  createDefaultLevelsParams,
  createDefaultLightParams,
  createDefaultReplaceColorsParams,
  createDefaultSampleTargetParams,
  createDefaultSelectiveColorParams,
  createDefaultToneCurveParams,
  createDefaultVibranceParams,
  createDefaultWhiteBalanceParams,
  evaluateCurveLUT,
  formatHexRgb,
  pickWhiteBalanceFromRgb,
} from '../utils/adjustEngine';

export const ADJUST_TITLES: Record<AdjustEffectId, string> = {
  auto_adjust: 'Auto Adjust',
  levels: 'Levels',
  equalize: 'Equalize',
  sample_target: 'Sample & Target',
  tone_curve: 'Tone Curve',
  light: 'Light',
  color_balance: 'Color Balance',
  gamma: 'Gamma',
  white_balance: 'White Balance',
  hsl: 'Hue / Saturation / Lightness',
  black_white: 'Black & White',
  vibrance: 'Vibrance',
  selective_color: 'Selective Color',
  replace_colors: 'Replace Colors',
  desaturate: 'Desaturate',
  channel_mixer: 'Channel Mixer',
};

export async function extractObjectSourceCanvas(
  obj: fabric.FabricObject,
  maxDimension = 2600
): Promise<{ fullCanvas: HTMLCanvasElement; previewCanvas: HTMLCanvasElement; isImage: boolean }> {
  const isImage = obj.type === 'image';
  const fullCanvas = document.createElement('canvas');

  if (isImage) {
    const imgObj = obj as fabric.FabricImage;
    const el = imgObj.getElement() as HTMLImageElement | HTMLCanvasElement;
    const natW = (el as any)?.naturalWidth || (el as any)?.width || imgObj.width || 1;
    const natH = (el as any)?.naturalHeight || (el as any)?.height || imgObj.height || 1;
    const ratio = Math.min(1, maxDimension / Math.max(natW, natH));
    fullCanvas.width = Math.max(1, Math.round(natW * ratio));
    fullCanvas.height = Math.max(1, Math.round(natH * ratio));
    const ctx = fullCanvas.getContext('2d')!;
    ctx.drawImage(el, 0, 0, fullCanvas.width, fullCanvas.height);
  } else {
    const bound = obj.getBoundingRect();
    const maxSide = Math.max(1, bound.width, bound.height);
    const mult = maxSide * 2 > maxDimension ? Math.max(0.5, maxDimension / maxSide) : 2;
    const dataUrl = obj.toDataURL({
      format: 'png',
      multiplier: mult,
      withoutShadow: true,
      enableRetinaScaling: false,
    });
    const loaded = await new Promise<HTMLImageElement>((resolve, reject) => {
      const im = new Image();
      im.onload = () => resolve(im);
      im.onerror = reject;
      im.src = dataUrl;
    });
    fullCanvas.width = Math.max(1, loaded.width);
    fullCanvas.height = Math.max(1, loaded.height);
    fullCanvas.getContext('2d')!.drawImage(loaded, 0, 0);
  }

  // Scaled preview canvas (max 420px) for instant 60fps slider response
  const pMax = 420;
  const pRatio = Math.min(1, pMax / Math.max(fullCanvas.width, fullCanvas.height));
  const previewCanvas = document.createElement('canvas');
  previewCanvas.width = Math.max(1, Math.round(fullCanvas.width * pRatio));
  previewCanvas.height = Math.max(1, Math.round(fullCanvas.height * pRatio));
  previewCanvas.getContext('2d')!.drawImage(fullCanvas, 0, 0, previewCanvas.width, previewCanvas.height);

  return { fullCanvas, previewCanvas, isImage };
}

export async function commitAdjustedCanvasToTarget(
  canvas: fabric.Canvas,
  selectedObject: fabric.FabricObject,
  processedCanvas: HTMLCanvasElement,
  label: string
): Promise<fabric.FabricObject> {
  const dataUrl = processedCanvas.toDataURL('image/png');
  const nextImg = await fabric.FabricImage.fromURL(dataUrl);

  if (selectedObject.type === 'image') {
    const orig = selectedObject as fabric.FabricImage;
    const dispW = (orig.width || 1) * (orig.scaleX || 1);
    const dispH = (orig.height || 1) * (orig.scaleY || 1);
    nextImg.set({
      left: orig.left,
      top: orig.top,
      originX: orig.originX || 'left',
      originY: orig.originY || 'top',
      angle: orig.angle || 0,
      flipX: !!orig.flipX,
      flipY: !!orig.flipY,
      skewX: orig.skewX || 0,
      skewY: orig.skewY || 0,
      opacity: orig.opacity !== undefined ? orig.opacity : 1,
      scaleX: dispW / Math.max(1, nextImg.width || 1),
      scaleY: dispH / Math.max(1, nextImg.height || 1),
      objectCaching: false,
    });
    (nextImg as any).layerId = (orig as any).layerId;
    (nextImg as any).name = (orig as any).name || `${label} Image`;
  } else {
    const bound = selectedObject.getBoundingRect();
    nextImg.set({
      left: bound.left,
      top: bound.top,
      scaleX: bound.width / Math.max(1, nextImg.width || 1),
      scaleY: bound.height / Math.max(1, nextImg.height || 1),
      originX: 'left',
      originY: 'top',
      opacity: selectedObject.opacity !== undefined ? selectedObject.opacity : 1,
      objectCaching: false,
    });
  }

  (nextImg as any).hasEffects = true;
  ensureObjectId(nextImg, label);
  disableObjectCaching(nextImg);

  if (selectedObject.type === 'activeselection') {
    const items = [...(selectedObject as fabric.ActiveSelection).getObjects()];
    canvas.discardActiveObject();
    items.forEach((o) => canvas.remove(o));
  } else {
    canvas.discardActiveObject();
    canvas.remove(selectedObject);
  }
  canvas.add(nextImg);
  canvas.setActiveObject(nextImg);
  nextImg.setCoords();
  canvas.requestRenderAll();
  return nextImg;
}

export async function runInstantAdjustEffect(
  canvas: fabric.Canvas,
  selectedObject: fabric.FabricObject,
  effectId: 'auto_adjust' | 'desaturate'
): Promise<fabric.FabricObject> {
  const { fullCanvas } = await extractObjectSourceCanvas(selectedObject);
  const processed =
    effectId === 'auto_adjust'
      ? applyAutoAdjustCanvas(fullCanvas)
      : applyDesaturateCanvas(fullCanvas);
  return commitAdjustedCanvasToTarget(
    canvas,
    selectedObject,
    processed,
    effectId === 'auto_adjust' ? 'Auto Adjust' : 'Desaturate'
  );
}

interface AdjustEffectModalProps {
  effectId: AdjustEffectId | null;
  onClose: () => void;
  canvas: fabric.Canvas | null;
  selectedObject: fabric.FabricObject | null;
  theme?: ThemeMode;
  onCanvasUpdated: (label: string, replacement?: fabric.FabricObject) => void;
  onToast?: (msg: string) => void;
  inline?: boolean;
}

const SliderRow: React.FC<{
  label: string;
  rightLabel?: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  suffix?: string;
  onChange: (v: number) => void;
  gradientBg?: string;
}> = ({ label, rightLabel, value, min, max, step = 1, suffix = '', onChange, gradientBg }) => (
  <div className="space-y-1">
    <div className="flex items-center justify-between text-[11px]">
      <span>{label}</span>
      <span className="font-mono text-[11px]">
        {rightLabel ?? `${step < 1 ? value.toFixed(2) : value}${suffix}`}
      </span>
    </div>
    <input
      type="range"
      min={min}
      max={max}
      step={step}
      value={value}
      onChange={(e) => onChange(Number(e.target.value))}
      style={gradientBg ? { background: gradientBg } : undefined}
      className="w-full h-1.5 accent-[#0078d7] cursor-pointer rounded"
    />
  </div>
);

export const AdjustEffectModal: React.FC<AdjustEffectModalProps> = ({
  effectId,
  onClose,
  canvas,
  selectedObject,
  theme = 'light',
  onCanvasUpdated,
  onToast,
  inline = false,
}) => {
  const isDark = theme === 'dark';

  const [fullSrcCanvas, setFullSrcCanvas] = useState<HTMLCanvasElement | null>(null);
  const [previewSrcCanvas, setPreviewSrcCanvas] = useState<HTMLCanvasElement | null>(null);
  const [histogram, setHistogram] = useState<AdjustHistogram | null>(null);
  const [showOriginal, setShowOriginal] = useState(false);
  const [enablePreview, setEnablePreview] = useState(true);
  const [eyedropperSlot, setEyedropperSlot] = useState<string | null>(null);
  const [isApplying, setIsApplying] = useState(false);

  const previewOutRef = useRef<HTMLCanvasElement | null>(null);
  const histCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const curveSvgRef = useRef<SVGSVGElement | null>(null);
  const draggingCurveIdxRef = useRef<number | null>(null);

  // Per-tool adjustment states
  const [levels, setLevels] = useState<LevelsParams>(createDefaultLevelsParams);
  const [equalize, setEqualize] = useState<EqualizeParams>(createDefaultEqualizeParams);
  const [sampleTarget, setSampleTarget] = useState<SampleTargetParams>(createDefaultSampleTargetParams);
  const [toneCurve, setToneCurve] = useState<ToneCurveParams>(createDefaultToneCurveParams);
  const [light, setLight] = useState<LightParams>(createDefaultLightParams);
  const [colorBalance, setColorBalance] = useState<ColorBalanceParams>(createDefaultColorBalanceParams);
  const [gamma, setGamma] = useState<GammaParams>(createDefaultGammaParams);
  const [whiteBalance, setWhiteBalance] = useState<WhiteBalanceParams>(createDefaultWhiteBalanceParams);
  const [hsl, setHsl] = useState<HSLParams>(createDefaultHSLParams);
  const [bw, setBw] = useState<BlackWhiteParams>(createDefaultBlackWhiteParams);
  const [vibrance, setVibrance] = useState<VibranceParams>(createDefaultVibranceParams);
  const [selectiveColor, setSelectiveColor] = useState<SelectiveColorParams>(createDefaultSelectiveColorParams);
  const [replaceColors, setReplaceColors] = useState<ReplaceColorsParams>(createDefaultReplaceColorsParams);
  const [channelMixer, setChannelMixer] = useState<ChannelMixerParams>(createDefaultChannelMixerParams);

  const resetCurrentTool = () => {
    setLevels(createDefaultLevelsParams());
    setEqualize(createDefaultEqualizeParams());
    setSampleTarget(createDefaultSampleTargetParams());
    setToneCurve(createDefaultToneCurveParams());
    setLight(createDefaultLightParams());
    setColorBalance(createDefaultColorBalanceParams());
    setGamma(createDefaultGammaParams());
    setWhiteBalance(createDefaultWhiteBalanceParams());
    setHsl(createDefaultHSLParams());
    setBw(createDefaultBlackWhiteParams());
    setVibrance(createDefaultVibranceParams());
    setSelectiveColor(createDefaultSelectiveColorParams());
    setReplaceColors(createDefaultReplaceColorsParams());
    setChannelMixer(createDefaultChannelMixerParams());
    setEyedropperSlot(null);
  };

  useEffect(() => {
    if (!effectId || !selectedObject) {
      setFullSrcCanvas(null);
      setPreviewSrcCanvas(null);
      setHistogram(null);
      return;
    }
    let cancelled = false;
    resetCurrentTool();
    setShowOriginal(false);
    setEnablePreview(true);
    void extractObjectSourceCanvas(selectedObject).then(({ fullCanvas, previewCanvas }) => {
      if (cancelled) return;
      setFullSrcCanvas(fullCanvas);
      setPreviewSrcCanvas(previewCanvas);
      setHistogram(computeHistogram(previewCanvas));
    });
    return () => {
      cancelled = true;
    };
  }, [effectId, selectedObject]);

  const runOnCanvas = (src: HTMLCanvasElement): HTMLCanvasElement => {
    switch (effectId) {
      case 'auto_adjust':
        return applyAutoAdjustCanvas(src);
      case 'desaturate':
        return applyDesaturateCanvas(src);
      case 'levels':
        return applyLevelsCanvas(src, levels);
      case 'equalize':
        return applyEqualizeCanvas(src, equalize);
      case 'sample_target':
        return applySampleTargetCanvas(src, sampleTarget);
      case 'tone_curve':
        return applyToneCurveCanvas(src, toneCurve);
      case 'light':
        return applyLightCanvas(src, light);
      case 'color_balance':
        return applyColorBalanceCanvas(src, colorBalance);
      case 'gamma':
        return applyGammaCanvas(src, gamma);
      case 'white_balance':
        return applyWhiteBalanceCanvas(src, whiteBalance);
      case 'hsl':
        return applyHSLCanvas(src, hsl);
      case 'black_white':
        return applyBlackWhiteCanvas(src, bw);
      case 'vibrance':
        return applyVibranceCanvas(src, vibrance);
      case 'selective_color':
        return applySelectiveColorCanvas(src, selectiveColor);
      case 'replace_colors':
        return applyReplaceColorsCanvas(src, replaceColors);
      case 'channel_mixer':
        return applyChannelMixerCanvas(src, channelMixer);
      default:
        return src;
    }
  };

  // Render live preview canvas
  useEffect(() => {
    if (!effectId || !previewSrcCanvas || !previewOutRef.current) return;
    const processed =
      showOriginal || !enablePreview ? previewSrcCanvas : runOnCanvas(previewSrcCanvas);
    const out = previewOutRef.current;
    out.width = processed.width;
    out.height = processed.height;
    const ctx = out.getContext('2d')!;
    ctx.clearRect(0, 0, out.width, out.height);
    ctx.drawImage(processed, 0, 0);
  });

  // Render histogram canvas for Levels / Equalize
  useEffect(() => {
    if (!histogram || !histCanvasRef.current || (effectId !== 'levels' && effectId !== 'equalize')) return;
    const hc = histCanvasRef.current;
    const w = hc.width;
    const h = hc.height;
    const ctx = hc.getContext('2d')!;
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = isDark ? '#25272b' : '#f8fafc';
    ctx.fillRect(0, 0, w, h);

    const activeCh: AdjustChannel = effectId === 'levels' ? levels.activeChannel : 'master';
    const arr =
      activeCh === 'r'
        ? histogram.r
        : activeCh === 'g'
        ? histogram.g
        : activeCh === 'b'
        ? histogram.b
        : histogram.lum;
    let peak = 1;
    for (let i = 1; i < 255; i++) {
      if (arr[i] > peak) peak = arr[i];
    }
    ctx.fillStyle =
      activeCh === 'r'
        ? 'rgba(239,68,68,0.8)'
        : activeCh === 'g'
        ? 'rgba(34,197,94,0.8)'
        : activeCh === 'b'
        ? 'rgba(59,130,246,0.8)'
        : isDark
        ? 'rgba(228,228,231,0.85)'
        : 'rgba(39,39,42,0.85)';

    for (let x = 0; x < w; x++) {
      const bin = Math.min(255, Math.floor((x / w) * 256));
      const barH = Math.round((arr[bin] / peak) * (h - 6));
      ctx.fillRect(x, h - barH, 1, barH);
    }

    if (effectId === 'levels') {
      const ch = levels.channels[levels.activeChannel];
      const bx = (ch.inBlack / 255) * w;
      const wx = (ch.inWhite / 255) * w;
      ctx.strokeStyle = '#0078d7';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(bx, 0);
      ctx.lineTo(bx, h);
      ctx.moveTo(wx, 0);
      ctx.lineTo(wx, h);
      ctx.stroke();
    }
  }, [histogram, effectId, levels, isDark]);

  // Tone Curve SVG path preview
  const curveSvgPath = useMemo(() => {
    if (effectId !== 'tone_curve') return '';
    const pts = toneCurve.channels[toneCurve.activeChannel];
    const lut = evaluateCurveLUT(pts);
    const cmds: string[] = [];
    for (let x = 0; x <= 255; x += 3) {
      const sx = (x / 255) * 200;
      const sy = 200 - (lut[x] / 255) * 200;
      cmds.push(`${x === 0 ? 'M' : 'L'} ${sx.toFixed(1)} ${sy.toFixed(1)}`);
    }
    const lastY = 200 - (lut[255] / 255) * 200;
    cmds.push(`L 200 ${lastY.toFixed(1)}`);
    return cmds.join(' ');
  }, [effectId, toneCurve]);

  if (!effectId || !canvas) return null;

  const panelCls = isDark
    ? 'bg-[#46494f] border-[#6a6e77] text-zinc-100'
    : 'bg-[#f0f0f0] border-[#828790] text-[#1e1e1e]';
  const inputCls = isDark
    ? 'bg-[#36393f] border-[#646872] text-zinc-100'
    : 'bg-white border-[#adadad] text-[#111]';

  const handlePreviewClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!eyedropperSlot || !previewSrcCanvas || !previewOutRef.current) return;
    const rect = previewOutRef.current.getBoundingClientRect();
    const rx = (e.clientX - rect.left) / Math.max(1, rect.width);
    const ry = (e.clientY - rect.top) / Math.max(1, rect.height);
    const px = Math.max(0, Math.min(previewSrcCanvas.width - 1, Math.floor(rx * previewSrcCanvas.width)));
    const py = Math.max(0, Math.min(previewSrcCanvas.height - 1, Math.floor(ry * previewSrcCanvas.height)));
    const pData = previewSrcCanvas.getContext('2d')!.getImageData(px, py, 1, 1).data;
    const sampledHex = formatHexRgb(pData[0], pData[1], pData[2]);

    if (eyedropperSlot === 'wb') {
      const wb = pickWhiteBalanceFromRgb(pData[0], pData[1], pData[2]);
      setWhiteBalance(wb);
      onToast?.(`Sampled neutral point (${sampledHex})`);
    } else if (eyedropperSlot === 'replace_src') {
      setReplaceColors((p) => ({ ...p, sourceHex: sampledHex }));
      onToast?.(`Picked source color ${sampledHex}`);
    } else if (eyedropperSlot === 'st_shadow') {
      setSampleTarget((p) => ({ ...p, sampleShadow: sampledHex }));
    } else if (eyedropperSlot === 'st_mid') {
      setSampleTarget((p) => ({ ...p, sampleMidtone: sampledHex }));
    } else if (eyedropperSlot === 'st_highlight') {
      setSampleTarget((p) => ({ ...p, sampleHighlight: sampledHex }));
    }
    setEyedropperSlot(null);
  };

  const handleApplyOk = async () => {
    if (!selectedObject || !fullSrcCanvas || isApplying) return;
    setIsApplying(true);
    try {
      const processed = runOnCanvas(fullSrcCanvas);
      const nextObj = await commitAdjustedCanvasToTarget(
        canvas,
        selectedObject,
        processed,
        ADJUST_TITLES[effectId]
      );
      onCanvasUpdated(ADJUST_TITLES[effectId], nextObj);
      onToast?.(`Applied ${ADJUST_TITLES[effectId]}`);
      onClose();
    } finally {
      setIsApplying(false);
    }
  };

  // Helper to edit active Levels channel
  const activeLvl = levels.channels[levels.activeChannel];
  const updateLvl = (patch: Partial<typeof activeLvl>) => {
    setLevels((prev) => ({
      ...prev,
      channels: {
        ...prev.channels,
        [prev.activeChannel]: { ...prev.channels[prev.activeChannel], ...patch },
      },
    }));
  };

  // Helper to update Tone Curve points
  const activeCurvePts = toneCurve.channels[toneCurve.activeChannel];
  const setActiveCurvePts = (pts: CurvePoint[]) => {
    setToneCurve((prev) => ({
      ...prev,
      channels: { ...prev.channels, [prev.activeChannel]: pts },
    }));
  };

  const handleCurvePointerDown = (e: React.MouseEvent<SVGSVGElement>) => {
    if (!curveSvgRef.current) return;
    const rect = curveSvgRef.current.getBoundingClientRect();
    const x255 = clamp255(((e.clientX - rect.left) / Math.max(1, rect.width)) * 255);
    const y255 = clamp255((1 - (e.clientY - rect.top) / Math.max(1, rect.height)) * 255);

    const hitIdx = activeCurvePts.findIndex(
      (pt) => Math.hypot(pt.x - x255, pt.y - y255) < 16
    );
    if (hitIdx >= 0) {
      draggingCurveIdxRef.current = hitIdx;
    } else {
      const next = [...activeCurvePts, { x: x255, y: y255 }].sort((a, b) => a.x - b.x);
      const newIdx = next.findIndex((pt) => pt.x === x255 && pt.y === y255);
      setActiveCurvePts(next);
      draggingCurveIdxRef.current = newIdx;
    }
  };

  const handleCurvePointerMove = (e: React.MouseEvent<SVGSVGElement>) => {
    const idx = draggingCurveIdxRef.current;
    if (idx === null || !curveSvgRef.current) return;
    const rect = curveSvgRef.current.getBoundingClientRect();
    const x255 = clamp255(((e.clientX - rect.left) / Math.max(1, rect.width)) * 255);
    const y255 = clamp255((1 - (e.clientY - rect.top) / Math.max(1, rect.height)) * 255);
    const next = activeCurvePts.map((p, i) => {
      if (i !== idx) return p;
      const lockedX = i === 0 ? 0 : i === activeCurvePts.length - 1 ? 255 : x255;
      return { x: lockedX, y: y255 };
    });
    next.sort((a, b) => a.x - b.x);
    draggingCurveIdxRef.current = next.findIndex((pt) => pt.y === y255);
    setActiveCurvePts(next);
  };

  const activeBand = selectiveColor.bands[selectiveColor.activeBand];
  const updateSelectiveBand = (patch: Partial<typeof activeBand>) => {
    setSelectiveColor((prev) => ({
      ...prev,
      bands: {
        ...prev.bands,
        [prev.activeBand]: { ...prev.bands[prev.activeBand], ...patch },
      },
    }));
  };

  const activeMixKey = channelMixer.monochrome ? 'mono' : channelMixer.activeOutput;
  const activeMixRow = channelMixer[activeMixKey];
  const updateMixRow = (patch: Partial<typeof activeMixRow>) => {
    setChannelMixer((prev) => ({
      ...prev,
      [activeMixKey]: { ...prev[activeMixKey], ...patch },
    }));
  };

  const panelContent = (
    <div
      className={
        inline
          ? `w-full flex flex-col border-b text-[12px] ${panelCls}`
          : `w-[720px] max-w-[96vw] border shadow-2xl text-[12px] ${panelCls}`
      }
    >
      {/* Title Bar */}
      <div
        className={`h-[30px] px-3 flex items-center justify-between border-b ${
          isDark ? 'bg-[#3d4046] border-[#646870]' : 'bg-white border-[#dcdcdc]'
        }`}
      >
        <span className="font-semibold flex items-center gap-1.5 truncate pr-2">
          <SlidersHorizontal className="w-3.5 h-3.5 text-[#0078d7] shrink-0" />
          <span className="truncate">Adjust — {ADJUST_TITLES[effectId]}</span>
        </span>
        <button
          type="button"
          title="Close adjustment properties"
          onClick={onClose}
          className="w-6 h-6 -mr-1 flex items-center justify-center rounded-xs hover:bg-[#e81123] hover:text-white transition-colors shrink-0 cursor-pointer"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Main Layout: Stacked inside Properties docker, split side-by-side in modal */}
      <div className={inline ? 'p-3 flex flex-col gap-3' : 'p-4 grid grid-cols-12 gap-4'}>
        {/* Preview Pane */}
        <div className={inline ? 'flex flex-col gap-2' : 'col-span-6 flex flex-col gap-2'}>
          <div className={`w-full ${inline ? 'h-40' : 'h-72'} bg-[#2b2d31] border border-zinc-500 flex items-center justify-center overflow-hidden relative p-2`}>
              {previewSrcCanvas ? (
                <canvas
                  ref={previewOutRef}
                  onClick={handlePreviewClick}
                  className={`max-w-full max-h-full object-contain shadow ${
                    eyedropperSlot ? 'cursor-crosshair' : ''
                  }`}
                />
              ) : (
                <div className="text-zinc-400 text-xs text-center px-4">
                  Select an object or image on the canvas first.
                </div>
              )}
              {eyedropperSlot && (
                <div className="absolute bottom-2 left-1/2 -translate-x-1/2 px-2.5 py-1 bg-black/80 text-white text-[11px] rounded pointer-events-none">
                  Click anywhere on preview to sample
                </div>
              )}
              {showOriginal && (
                <div className="absolute top-2 left-2 px-2 py-0.5 bg-amber-600 text-white text-[10px] font-semibold rounded">
                  ORIGINAL
                </div>
              )}
            </div>

            <div className="flex items-center justify-between text-[11px]">
              <label className="flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={enablePreview}
                  onChange={(e) => setEnablePreview(e.target.checked)}
                  className="accent-[#0078d7]"
                />
                <span>Live Preview</span>
              </label>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onMouseDown={() => setShowOriginal(true)}
                  onMouseUp={() => setShowOriginal(false)}
                  onMouseLeave={() => setShowOriginal(false)}
                  className={`px-2 py-1 border rounded-xs flex items-center gap-1 text-[11px] ${inputCls} hover:border-[#0078d7]`}
                >
                  <Eye className="w-3 h-3" />
                  Hold: Original
                </button>
                <button
                  type="button"
                  onClick={resetCurrentTool}
                  className={`px-2 py-1 border rounded-xs flex items-center gap-1 text-[11px] ${inputCls} hover:border-[#0078d7]`}
                >
                  <RotateCcw className="w-3 h-3" />
                  Reset
                </button>
              </div>
            </div>
          </div>

          {/* Right Tool-Specific Controls */}
          <div className={inline ? 'flex flex-col justify-between space-y-3' : 'col-span-6 flex flex-col justify-between space-y-3 max-h-[340px] overflow-y-auto pr-1'}>
            {effectId === 'levels' && (
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-medium">Channel:</span>
                  <select
                    value={levels.activeChannel}
                    onChange={(e) => setLevels((p) => ({ ...p, activeChannel: e.target.value as AdjustChannel }))}
                    className={`h-6 px-2 border text-xs ${inputCls}`}
                  >
                    <option value="master">RGB (Master)</option>
                    <option value="r">Red</option>
                    <option value="g">Green</option>
                    <option value="b">Blue</option>
                  </select>
                </div>
                <canvas ref={histCanvasRef} width={310} height={84} className="w-full h-[84px] border border-zinc-400" />
                <SliderRow label="Input Black" value={activeLvl.inBlack} min={0} max={Math.min(250, activeLvl.inWhite - 4)} onChange={(v) => updateLvl({ inBlack: v })} />
                <SliderRow label="Midtones (Gamma)" value={activeLvl.inGamma} min={0.1} max={4.0} step={0.05} onChange={(v) => updateLvl({ inGamma: v })} />
                <SliderRow label="Input White" value={activeLvl.inWhite} min={Math.max(5, activeLvl.inBlack + 4)} max={255} onChange={(v) => updateLvl({ inWhite: v })} />
                <div className="pt-1 border-t border-zinc-400/40 space-y-2">
                  <SliderRow label="Output Black" value={activeLvl.outBlack} min={0} max={255} onChange={(v) => updateLvl({ outBlack: v })} />
                  <SliderRow label="Output White" value={activeLvl.outWhite} min={0} max={255} onChange={(v) => updateLvl({ outWhite: v })} />
                </div>
              </div>
            )}

            {effectId === 'equalize' && (
              <div className="space-y-3">
                <canvas ref={histCanvasRef} width={310} height={96} className="w-full h-[96px] border border-zinc-400" />
                <div>
                  <label className="block text-[11px] font-medium mb-1">Equalization Mode:</label>
                  <div className="grid grid-cols-2 gap-1.5">
                    {(['luminance', 'rgb'] as const).map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => setEqualize((p) => ({ ...p, mode: m }))}
                        className={`py-1 border capitalize ${
                          equalize.mode === m ? 'bg-[#0078d7] text-white border-[#0078d7]' : inputCls
                        }`}
                      >
                        {m === 'rgb' ? 'Independent RGB' : 'Luminance'}
                      </button>
                    ))}
                  </div>
                </div>
                <SliderRow label="Strength" value={equalize.strength} min={0} max={100} suffix="%" onChange={(v) => setEqualize((p) => ({ ...p, strength: v }))} />
              </div>
            )}

            {effectId === 'sample_target' && (
              <div className="space-y-2.5">
                <div className="text-[11px] opacity-80">
                  Pick a Sample color from the image or swatch, then set the Target color for Shadows, Midtones, and Highlights.
                </div>
                {(
                  [
                    { label: 'Shadows', sKey: 'sampleShadow', tKey: 'targetShadow', slot: 'st_shadow' },
                    { label: 'Midtones', sKey: 'sampleMidtone', tKey: 'targetMidtone', slot: 'st_mid' },
                    { label: 'Highlights', sKey: 'sampleHighlight', tKey: 'targetHighlight', slot: 'st_highlight' },
                  ] as const
                ).map((row) => (
                  <div key={row.label} className="flex items-center justify-between gap-2 border border-zinc-400/40 p-1.5 rounded-xs">
                    <span className="text-[11px] font-medium w-16">{row.label}</span>
                    <div className="flex items-center gap-1">
                      <span className="text-[10px] opacity-75">Sample</span>
                      <input
                        type="color"
                        value={sampleTarget[row.sKey]}
                        onChange={(e) => setSampleTarget((p) => ({ ...p, [row.sKey]: e.target.value }))}
                        className="w-6 h-5 border border-zinc-400 cursor-pointer"
                      />
                      <button
                        type="button"
                        onClick={() => setEyedropperSlot((cur) => (cur === row.slot ? null : row.slot))}
                        title="Pick from preview"
                        className={`p-1 border rounded-xs ${
                          eyedropperSlot === row.slot ? 'bg-[#0078d7] text-white border-[#0078d7]' : inputCls
                        }`}
                      >
                        <Pipette className="w-3 h-3" />
                      </button>
                    </div>
                    <div className="flex items-center gap-1">
                      <span className="text-[10px] opacity-75">Target</span>
                      <input
                        type="color"
                        value={sampleTarget[row.tKey]}
                        onChange={(e) => setSampleTarget((p) => ({ ...p, [row.tKey]: e.target.value }))}
                        className="w-6 h-5 border border-zinc-400 cursor-pointer"
                      />
                    </div>
                  </div>
                ))}
                <SliderRow label="Blend Strength" value={sampleTarget.strength} min={0} max={100} suffix="%" onChange={(v) => setSampleTarget((p) => ({ ...p, strength: v }))} />
              </div>
            )}

            {effectId === 'tone_curve' && (
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <select
                    value={toneCurve.activeChannel}
                    onChange={(e) => setToneCurve((p) => ({ ...p, activeChannel: e.target.value as AdjustChannel }))}
                    className={`h-6 px-2 border text-xs ${inputCls}`}
                  >
                    <option value="master">RGB (Master)</option>
                    <option value="r">Red</option>
                    <option value="g">Green</option>
                    <option value="b">Blue</option>
                  </select>
                  <div className="flex gap-1">
                    {[
                      { label: 'Linear', pts: [{ x: 0, y: 0 }, { x: 255, y: 255 }] },
                      { label: 'S-Curve', pts: [{ x: 0, y: 0 }, { x: 64, y: 46 }, { x: 192, y: 210 }, { x: 255, y: 255 }] },
                      { label: 'Invert', pts: [{ x: 0, y: 255 }, { x: 255, y: 0 }] },
                    ].map((preset) => (
                      <button
                        key={preset.label}
                        type="button"
                        onClick={() => setActiveCurvePts(preset.pts)}
                        className={`px-2 py-0.5 border text-[10px] ${inputCls} hover:border-[#0078d7]`}
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="flex justify-center">
                  <svg
                    ref={curveSvgRef}
                    viewBox="0 0 200 200"
                    className={`w-[210px] h-[210px] border cursor-crosshair ${
                      isDark ? 'bg-[#25272b] border-[#646872]' : 'bg-white border-zinc-400'
                    }`}
                    onMouseDown={handleCurvePointerDown}
                    onMouseMove={handleCurvePointerMove}
                    onMouseUp={() => {
                      draggingCurveIdxRef.current = null;
                    }}
                    onMouseLeave={() => {
                      draggingCurveIdxRef.current = null;
                    }}
                  >
                    {[50, 100, 150].map((pos) => (
                      <React.Fragment key={pos}>
                        <line x1={pos} y1={0} x2={pos} y2={200} stroke={isDark ? '#3a3d44' : '#e5e7eb'} strokeWidth={1} />
                        <line x1={0} y1={pos} x2={200} y2={pos} stroke={isDark ? '#3a3d44' : '#e5e7eb'} strokeWidth={1} />
                      </React.Fragment>
                    ))}
                    <line x1={0} y1={200} x2={200} y2={0} stroke={isDark ? '#52525b' : '#d4d4d8'} strokeDasharray="3 3" />
                    <path
                      d={curveSvgPath}
                      fill="none"
                      stroke={
                        toneCurve.activeChannel === 'r'
                          ? '#ef4444'
                          : toneCurve.activeChannel === 'g'
                          ? '#22c55e'
                          : toneCurve.activeChannel === 'b'
                          ? '#3b82f6'
                          : '#0078d7'
                      }
                      strokeWidth={2}
                    />
                    {activeCurvePts.map((pt, idx) => {
                      const cx = (pt.x / 255) * 200;
                      const cy = 200 - (pt.y / 255) * 200;
                      return (
                        <circle
                          key={`${idx}-${pt.x}`}
                          cx={cx}
                          cy={cy}
                          r={4.5}
                          fill="#ffffff"
                          stroke="#0078d7"
                          strokeWidth={1.5}
                          onDoubleClick={(ev) => {
                            ev.stopPropagation();
                            if (idx > 0 && idx < activeCurvePts.length - 1) {
                              setActiveCurvePts(activeCurvePts.filter((_, i) => i !== idx));
                            }
                          }}
                        />
                      );
                    })}
                  </svg>
                </div>
                <div className="text-[10px] opacity-75 text-center">
                  Click graph to add/drag nodes • Double-click an inner node to remove
                </div>
              </div>
            )}

            {effectId === 'light' && (
              <div className="space-y-2.5">
                <SliderRow label="Brightness" value={light.brightness} min={-100} max={100} onChange={(v) => setLight((p) => ({ ...p, brightness: v }))} />
                <SliderRow label="Contrast" value={light.contrast} min={-100} max={100} onChange={(v) => setLight((p) => ({ ...p, contrast: v }))} />
                <SliderRow label="Intensity" value={light.intensity} min={-100} max={100} onChange={(v) => setLight((p) => ({ ...p, intensity: v }))} />
                <SliderRow label="Shadows" value={light.shadows} min={-100} max={100} onChange={(v) => setLight((p) => ({ ...p, shadows: v }))} />
                <SliderRow label="Highlights" value={light.highlights} min={-100} max={100} onChange={(v) => setLight((p) => ({ ...p, highlights: v }))} />
              </div>
            )}

            {effectId === 'color_balance' && (
              <div className="space-y-3">
                <div>
                  <label className="block text-[11px] font-medium mb-1">Tone Balance:</label>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(['shadows', 'midtones', 'highlights'] as ToneRange[]).map((rng) => (
                      <button
                        key={rng}
                        type="button"
                        onClick={() => setColorBalance((p) => ({ ...p, activeRange: rng }))}
                        className={`py-1 border capitalize ${
                          colorBalance.activeRange === rng ? 'bg-[#0078d7] text-white border-[#0078d7]' : inputCls
                        }`}
                      >
                        {rng}
                      </button>
                    ))}
                  </div>
                </div>
                <SliderRow
                  label="Cyan ◀ ▶ Red"
                  value={colorBalance.ranges[colorBalance.activeRange].cr}
                  min={-100}
                  max={100}
                  gradientBg="linear-gradient(to right, #06b6d4, #e5e7eb, #ef4444)"
                  onChange={(v) =>
                    setColorBalance((p) => ({
                      ...p,
                      ranges: { ...p.ranges, [p.activeRange]: { ...p.ranges[p.activeRange], cr: v } },
                    }))
                  }
                />
                <SliderRow
                  label="Magenta ◀ ▶ Green"
                  value={colorBalance.ranges[colorBalance.activeRange].mg}
                  min={-100}
                  max={100}
                  gradientBg="linear-gradient(to right, #d946ef, #e5e7eb, #22c55e)"
                  onChange={(v) =>
                    setColorBalance((p) => ({
                      ...p,
                      ranges: { ...p.ranges, [p.activeRange]: { ...p.ranges[p.activeRange], mg: v } },
                    }))
                  }
                />
                <SliderRow
                  label="Yellow ◀ ▶ Blue"
                  value={colorBalance.ranges[colorBalance.activeRange].yb}
                  min={-100}
                  max={100}
                  gradientBg="linear-gradient(to right, #eab308, #e5e7eb, #3b82f6)"
                  onChange={(v) =>
                    setColorBalance((p) => ({
                      ...p,
                      ranges: { ...p.ranges, [p.activeRange]: { ...p.ranges[p.activeRange], yb: v } },
                    }))
                  }
                />
                <label className="flex items-center gap-2 pt-1 cursor-pointer text-[11px]">
                  <input
                    type="checkbox"
                    checked={colorBalance.preserveLuminance}
                    onChange={(e) => setColorBalance((p) => ({ ...p, preserveLuminance: e.target.checked }))}
                    className="accent-[#0078d7]"
                  />
                  <span>Preserve Luminance</span>
                </label>
              </div>
            )}

            {effectId === 'gamma' && (
              <div className="space-y-3">
                <label className="flex items-center gap-2 cursor-pointer text-[11px]">
                  <input
                    type="checkbox"
                    checked={gamma.linkChannels}
                    onChange={(e) => setGamma((p) => ({ ...p, linkChannels: e.target.checked }))}
                    className="accent-[#0078d7]"
                  />
                  <span>Link RGB Channels</span>
                </label>
                {gamma.linkChannels ? (
                  <SliderRow label="Gamma" value={gamma.gamma} min={0.1} max={5.0} step={0.05} onChange={(v) => setGamma((p) => ({ ...p, gamma: v }))} />
                ) : (
                  <>
                    <SliderRow label="Red Gamma" value={gamma.rGamma} min={0.1} max={5.0} step={0.05} onChange={(v) => setGamma((p) => ({ ...p, rGamma: v }))} />
                    <SliderRow label="Green Gamma" value={gamma.gGamma} min={0.1} max={5.0} step={0.05} onChange={(v) => setGamma((p) => ({ ...p, gGamma: v }))} />
                    <SliderRow label="Blue Gamma" value={gamma.bGamma} min={0.1} max={5.0} step={0.05} onChange={(v) => setGamma((p) => ({ ...p, bGamma: v }))} />
                  </>
                )}
              </div>
            )}

            {effectId === 'white_balance' && (
              <div className="space-y-3">
                <button
                  type="button"
                  onClick={() => setEyedropperSlot((cur) => (cur === 'wb' ? null : 'wb'))}
                  className={`w-full py-1.5 border flex items-center justify-center gap-1.5 text-xs font-medium ${
                    eyedropperSlot === 'wb' ? 'bg-[#0078d7] text-white border-[#0078d7]' : inputCls
                  }`}
                >
                  <Pipette className="w-3.5 h-3.5" />
                  {eyedropperSlot === 'wb' ? 'Click White/Gray on Preview...' : 'White Point Eyedropper'}
                </button>
                <SliderRow
                  label="Temperature (Cool ◀ ▶ Warm)"
                  value={whiteBalance.temperature}
                  min={-100}
                  max={100}
                  gradientBg="linear-gradient(to right, #38bdf8, #f3f4f6, #f59e0b)"
                  onChange={(v) => setWhiteBalance((p) => ({ ...p, temperature: v }))}
                />
                <SliderRow
                  label="Tint (Green ◀ ▶ Magenta)"
                  value={whiteBalance.tint}
                  min={-100}
                  max={100}
                  gradientBg="linear-gradient(to right, #22c55e, #f3f4f6, #ec4899)"
                  onChange={(v) => setWhiteBalance((p) => ({ ...p, tint: v }))}
                />
                <SliderRow label="Luminance" value={whiteBalance.luminance} min={-50} max={50} onChange={(v) => setWhiteBalance((p) => ({ ...p, luminance: v }))} />
              </div>
            )}

            {effectId === 'hsl' && (
              <div className="space-y-3">
                <SliderRow
                  label="Hue"
                  value={hsl.hue}
                  min={-180}
                  max={180}
                  suffix="°"
                  gradientBg="linear-gradient(to right, #ef4444, #eab308, #22c55e, #06b6d4, #3b82f6, #d946ef, #ef4444)"
                  onChange={(v) => setHsl((p) => ({ ...p, hue: v }))}
                />
                <SliderRow label="Saturation" value={hsl.saturation} min={-100} max={100} suffix="%" onChange={(v) => setHsl((p) => ({ ...p, saturation: v }))} />
                <SliderRow label="Lightness" value={hsl.lightness} min={-100} max={100} suffix="%" onChange={(v) => setHsl((p) => ({ ...p, lightness: v }))} />
                <label className="flex items-center gap-2 pt-1 cursor-pointer text-[11px]">
                  <input
                    type="checkbox"
                    checked={hsl.colorize}
                    onChange={(e) => setHsl((p) => ({ ...p, colorize: e.target.checked }))}
                    className="accent-[#0078d7]"
                  />
                  <span>Colorize</span>
                </label>
              </div>
            )}

            {effectId === 'black_white' && (
              <div className="space-y-2">
                <SliderRow label="Reds" value={bw.reds} min={-100} max={200} suffix="%" onChange={(v) => setBw((p) => ({ ...p, reds: v }))} />
                <SliderRow label="Yellows" value={bw.yellows} min={-100} max={200} suffix="%" onChange={(v) => setBw((p) => ({ ...p, yellows: v }))} />
                <SliderRow label="Greens" value={bw.greens} min={-100} max={200} suffix="%" onChange={(v) => setBw((p) => ({ ...p, greens: v }))} />
                <SliderRow label="Cyans" value={bw.cyans} min={-100} max={200} suffix="%" onChange={(v) => setBw((p) => ({ ...p, cyans: v }))} />
                <SliderRow label="Blues" value={bw.blues} min={-100} max={200} suffix="%" onChange={(v) => setBw((p) => ({ ...p, blues: v }))} />
                <SliderRow label="Magentas" value={bw.magentas} min={-100} max={200} suffix="%" onChange={(v) => setBw((p) => ({ ...p, magentas: v }))} />
                <div className="flex items-center justify-between pt-1">
                  <label className="flex items-center gap-1.5 cursor-pointer text-[11px]">
                    <input
                      type="checkbox"
                      checked={bw.tintEnabled}
                      onChange={(e) => setBw((p) => ({ ...p, tintEnabled: e.target.checked }))}
                      className="accent-[#0078d7]"
                    />
                    <span>Tint</span>
                  </label>
                  <input
                    type="color"
                    disabled={!bw.tintEnabled}
                    value={bw.tintHex}
                    onChange={(e) => setBw((p) => ({ ...p, tintHex: e.target.value }))}
                    className="w-8 h-5 border border-zinc-400 disabled:opacity-40 cursor-pointer"
                  />
                </div>
              </div>
            )}

            {effectId === 'vibrance' && (
              <div className="space-y-3">
                <SliderRow label="Vibrance" value={vibrance.vibrance} min={-100} max={100} suffix="%" onChange={(v) => setVibrance((p) => ({ ...p, vibrance: v }))} />
                <SliderRow label="Saturation" value={vibrance.saturation} min={-100} max={100} suffix="%" onChange={(v) => setVibrance((p) => ({ ...p, saturation: v }))} />
              </div>
            )}

            {effectId === 'selective_color' && (
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-medium">Colors:</span>
                  <select
                    value={selectiveColor.activeBand}
                    onChange={(e) => setSelectiveColor((p) => ({ ...p, activeBand: e.target.value as SelectiveBand }))}
                    className={`h-6 px-2 border text-xs flex-1 ${inputCls}`}
                  >
                    <option value="reds">Reds</option>
                    <option value="yellows">Yellows</option>
                    <option value="greens">Greens</option>
                    <option value="cyans">Cyans</option>
                    <option value="blues">Blues</option>
                    <option value="magentas">Magentas</option>
                    <option value="whites">Whites</option>
                    <option value="neutrals">Neutrals</option>
                    <option value="blacks">Blacks</option>
                  </select>
                </div>
                <SliderRow label="Cyan" value={activeBand.c} min={-100} max={100} suffix="%" onChange={(v) => updateSelectiveBand({ c: v })} />
                <SliderRow label="Magenta" value={activeBand.m} min={-100} max={100} suffix="%" onChange={(v) => updateSelectiveBand({ m: v })} />
                <SliderRow label="Yellow" value={activeBand.y} min={-100} max={100} suffix="%" onChange={(v) => updateSelectiveBand({ y: v })} />
                <SliderRow label="Black" value={activeBand.k} min={-100} max={100} suffix="%" onChange={(v) => updateSelectiveBand({ k: v })} />
                <div className="flex items-center gap-4 pt-1 text-[11px]">
                  <span>Method:</span>
                  {(['relative', 'absolute'] as const).map((m) => (
                    <label key={m} className="flex items-center gap-1 cursor-pointer capitalize">
                      <input
                        type="radio"
                        name="sel-color-method"
                        checked={selectiveColor.method === m}
                        onChange={() => setSelectiveColor((p) => ({ ...p, method: m }))}
                        className="accent-[#0078d7]"
                      />
                      {m}
                    </label>
                  ))}
                </div>
              </div>
            )}

            {effectId === 'replace_colors' && (
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-medium">Source Color:</span>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="color"
                      value={replaceColors.sourceHex}
                      onChange={(e) => setReplaceColors((p) => ({ ...p, sourceHex: e.target.value }))}
                      className="w-8 h-6 border border-zinc-400 cursor-pointer"
                    />
                    <button
                      type="button"
                      onClick={() => setEyedropperSlot((cur) => (cur === 'replace_src' ? null : 'replace_src'))}
                      className={`px-2 py-1 border text-[11px] flex items-center gap-1 ${
                        eyedropperSlot === 'replace_src' ? 'bg-[#0078d7] text-white border-[#0078d7]' : inputCls
                      }`}
                    >
                      <Pipette className="w-3 h-3" />
                      Pick
                    </button>
                  </div>
                </div>
                <SliderRow label="Range (Tolerance)" value={replaceColors.range} min={5} max={200} onChange={(v) => setReplaceColors((p) => ({ ...p, range: v }))} />
                <div className="grid grid-cols-2 gap-1.5 pt-1">
                  {(['hsl', 'target'] as const).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setReplaceColors((p) => ({ ...p, mode: m }))}
                      className={`py-1 border text-[11px] ${
                        replaceColors.mode === m ? 'bg-[#0078d7] text-white border-[#0078d7]' : inputCls
                      }`}
                    >
                      {m === 'hsl' ? 'HSL Shift' : 'Target Color'}
                    </button>
                  ))}
                </div>
                {replaceColors.mode === 'hsl' ? (
                  <>
                    <SliderRow label="Hue" value={replaceColors.replaceHue} min={-180} max={180} suffix="°" onChange={(v) => setReplaceColors((p) => ({ ...p, replaceHue: v }))} />
                    <SliderRow label="Saturation" value={replaceColors.replaceSat} min={-100} max={100} suffix="%" onChange={(v) => setReplaceColors((p) => ({ ...p, replaceSat: v }))} />
                    <SliderRow label="Lightness" value={replaceColors.replaceLight} min={-100} max={100} suffix="%" onChange={(v) => setReplaceColors((p) => ({ ...p, replaceLight: v }))} />
                  </>
                ) : (
                  <div className="flex items-center justify-between pt-2">
                    <span className="text-[11px] font-medium">New Target Color:</span>
                    <input
                      type="color"
                      value={replaceColors.targetHex}
                      onChange={(e) => setReplaceColors((p) => ({ ...p, targetHex: e.target.value }))}
                      className="w-10 h-6 border border-zinc-400 cursor-pointer"
                    />
                  </div>
                )}
              </div>
            )}

            {effectId === 'channel_mixer' && (
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-medium">Output Channel:</span>
                  <select
                    disabled={channelMixer.monochrome}
                    value={channelMixer.activeOutput}
                    onChange={(e) => setChannelMixer((p) => ({ ...p, activeOutput: e.target.value as 'red' | 'green' | 'blue' }))}
                    className={`h-6 px-2 border text-xs disabled:opacity-40 ${inputCls}`}
                  >
                    <option value="red">Red</option>
                    <option value="green">Green</option>
                    <option value="blue">Blue</option>
                  </select>
                </div>
                <SliderRow label="Red" value={activeMixRow.r} min={-200} max={200} suffix="%" onChange={(v) => updateMixRow({ r: v })} />
                <SliderRow label="Green" value={activeMixRow.g} min={-200} max={200} suffix="%" onChange={(v) => updateMixRow({ g: v })} />
                <SliderRow label="Blue" value={activeMixRow.b} min={-200} max={200} suffix="%" onChange={(v) => updateMixRow({ b: v })} />
                <SliderRow label="Total / Constant" value={activeMixRow.constant} min={-100} max={100} suffix="%" onChange={(v) => updateMixRow({ constant: v })} />
                <label className="flex items-center gap-2 pt-1 cursor-pointer text-[11px]">
                  <input
                    type="checkbox"
                    checked={channelMixer.monochrome}
                    onChange={(e) => setChannelMixer((p) => ({ ...p, monochrome: e.target.checked }))}
                    className="accent-[#0078d7]"
                  />
                  <span>Monochrome</span>
                </label>
              </div>
            )}
          </div>
        </div>

        {/* Footer Buttons */}
        <div className={`${inline ? 'px-3 pb-3 pt-2' : 'px-4 pb-3 pt-1'} flex items-center justify-end gap-2 border-t border-zinc-400/30`}>
          <button
            type="button"
            disabled={!selectedObject || !fullSrcCanvas || isApplying}
            onClick={handleApplyOk}
            className="w-[78px] h-[25px] bg-[#0078d7] hover:bg-[#0063b1] text-white text-[12px] font-medium disabled:opacity-40 cursor-pointer"
          >
            {isApplying ? 'Applying...' : 'OK'}
          </button>
          <button
            type="button"
            onClick={onClose}
            className={`w-[78px] h-[25px] border text-[12px] cursor-pointer ${
              isDark
                ? 'bg-[#3e4147] hover:bg-[#52565e] border-[#686c75] text-zinc-100'
                : 'bg-[#e1e1e1] hover:bg-[#e5f1fb] border-[#adadad] hover:border-[#0078d7] text-[#111]'
            }`}
          >
            Cancel
          </button>
        </div>
    </div>
  );

  if (inline) {
    return panelContent;
  }

  return (
    <div
      className="fixed inset-0 z-[75] flex items-center justify-center bg-black/35 select-none font-sans"
      onMouseDown={(e) => e.stopPropagation()}
    >
      {panelContent}
    </div>
  );
};
