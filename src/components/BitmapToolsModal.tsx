import React, { useEffect, useRef, useState } from 'react';
import * as fabric from 'fabric';
import { X, Eraser, Paintbrush, RotateCcw, Pipette, Check } from 'lucide-react';
import {
  applyColorMaskToCanvas,
  inflateObjectBitmap,
  objectToSourceCanvas,
  replaceTargetWithCanvas,
  resampleObjectBitmap,
  traceObjectAndPlaceOnCanvas,
  traceSourceCanvasToVector,
  type TraceOptions,
  type TraceResult,
} from '../utils/bitmapEngine';

export type BitmapToolModalState =
  | null
  | { kind: 'resample' }
  | { kind: 'edit_bitmap' }
  | { kind: 'inflate' }
  | { kind: 'trace'; mode: 'centerline' | 'outline'; preset: string }
  | { kind: 'bitmap_mask' };

interface BitmapToolsModalProps {
  dialog: BitmapToolModalState;
  canvas: fabric.Canvas | null;
  selectedObject: fabric.FabricObject | null;
  theme: 'light' | 'dark';
  onClose: () => void;
  onCompleted: (nextObj: fabric.FabricObject, historyLabel: string, toastMsg: string) => void;
}

export const BitmapToolsModal: React.FC<BitmapToolsModalProps> = ({
  dialog,
  canvas,
  selectedObject,
  theme,
  onClose,
  onCompleted,
}) => {
  const isDark = theme === 'dark';
  const [srcCanvas, setSrcCanvas] = useState<HTMLCanvasElement | null>(null);
  const [srcBounds, setSrcBounds] = useState<{ left: number; top: number; width: number; height: number } | null>(null);
  const [srcUrl, setSrcUrl] = useState<string>('');
  const [busy, setBusy] = useState(false);

  // Resample state
  const [resW, setResW] = useState(300);
  const [resH, setResH] = useState(300);
  const [resDpi, setResDpi] = useState(300);
  const [resLockAspect, setResLockAspect] = useState(true);
  const [resMaintainSize, setResMaintainSize] = useState(true);
  const [resAntiAlias, setResAntiAlias] = useState(true);

  // Inflate state
  const [inflatePad, setInflatePad] = useState(24);

  // Trace state
  const [traceMode, setTraceMode] = useState<'centerline' | 'outline'>('outline');
  const [tracePreset, setTracePreset] = useState('Logo...');
  const [traceDetail, setTraceDetail] = useState(65);
  const [traceSmoothing, setTraceSmoothing] = useState(25);
  const [traceColors, setTraceColors] = useState(12);
  const [traceRemoveBg, setTraceRemoveBg] = useState(true);
  const [traceDeleteOrig, setTraceDeleteOrig] = useState(false);
  const [tracePreview, setTracePreview] = useState<TraceResult | null>(null);
  const [previewBusy, setPreviewBusy] = useState(false);

  // Bitmap Mask state
  const [maskHex, setMaskHex] = useState('#ffffff');
  const [maskTol, setMaskTol] = useState(22);
  const [maskType, setMaskType] = useState<'hide' | 'show'>('hide');
  const maskCanvasRef = useRef<HTMLCanvasElement | null>(null);

  // Edit Bitmap paint state
  const editCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const isPaintingRef = useRef(false);
  const lastPtRef = useRef<{ x: number; y: number } | null>(null);
  const [paintTool, setPaintTool] = useState<'brush' | 'eraser'>('brush');
  const [paintColor, setPaintColor] = useState('#0284c7');
  const [paintSize, setPaintSize] = useState(10);

  // Load source canvas whenever dialog opens
  useEffect(() => {
    if (!dialog || !selectedObject) {
      setSrcCanvas(null);
      setSrcUrl('');
      setTracePreview(null);
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const { canvas: c, bounds } = await objectToSourceCanvas(selectedObject, 1280);
        if (cancelled) return;
        setSrcCanvas(c);
        setSrcBounds(bounds);
        setSrcUrl(c.toDataURL('image/png'));

        if (dialog.kind === 'resample') {
          setResW(c.width);
          setResH(c.height);
          setResDpi((selectedObject as any).bitmapDpi || 300);
        } else if (dialog.kind === 'trace') {
          setTraceMode(dialog.mode);
          setTracePreset(dialog.preset);
          const presetLc = dialog.preset.toLowerCase();
          if (dialog.mode === 'centerline') {
            setTraceDetail(86);
            setTraceSmoothing(24);
          } else if (presetLc.includes('high quality')) {
            setTraceDetail(95);
            setTraceColors(40);
            setTraceSmoothing(18);
          } else if (presetLc.includes('detailed logo')) {
            setTraceDetail(92);
            setTraceColors(24);
            setTraceSmoothing(22);
          } else if (presetLc.includes('low quality')) {
            setTraceDetail(78);
            setTraceColors(18);
            setTraceSmoothing(42);
          } else if (presetLc.includes('line art')) {
            setTraceDetail(90);
            setTraceColors(6);
            setTraceSmoothing(22);
          } else {
            setTraceDetail(86);
            setTraceColors(16);
            setTraceSmoothing(24);
          }
        }
      } catch (err) {
        console.error('Bitmap modal source load failed', err);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [dialog, selectedObject]);

  // Seed Edit Bitmap canvas once srcCanvas loads
  useEffect(() => {
    if (dialog?.kind !== 'edit_bitmap' || !srcCanvas || !editCanvasRef.current) return;
    const ec = editCanvasRef.current;
    ec.width = srcCanvas.width;
    ec.height = srcCanvas.height;
    const ctx = ec.getContext('2d')!;
    ctx.clearRect(0, 0, ec.width, ec.height);
    ctx.drawImage(srcCanvas, 0, 0);
  }, [dialog, srcCanvas]);

  // Live Mask Preview rendering
  useEffect(() => {
    if (dialog?.kind !== 'bitmap_mask' || !srcCanvas || !maskCanvasRef.current) return;
    const masked = applyColorMaskToCanvas(srcCanvas, maskHex, maskTol, maskType);
    const mc = maskCanvasRef.current;
    mc.width = masked.width;
    mc.height = masked.height;
    const ctx = mc.getContext('2d')!;
    ctx.clearRect(0, 0, mc.width, mc.height);
    ctx.drawImage(masked, 0, 0);
  }, [dialog, srcCanvas, maskHex, maskTol, maskType]);

  // Debounced non-blocking Live Trace SVG preview (480px preview grid & capped path count keeps sliders silky-smooth)
  useEffect(() => {
    if (dialog?.kind !== 'trace' || !srcCanvas) {
      setTracePreview(null);
      setPreviewBusy(false);
      return;
    }
    let cancelled = false;
    setPreviewBusy(true);
    const delayMs = tracePreview ? 140 : 20;
    const timer = window.setTimeout(() => {
      if (cancelled) return;
      try {
        const opts: TraceOptions = {
          mode: traceMode,
          preset: tracePreset,
          detail: traceDetail,
          smoothing: traceSmoothing,
          colorCount: traceColors,
          removeBg: traceRemoveBg,
          deleteOriginal: false,
        };
        const res = traceSourceCanvasToVector(srcCanvas, opts, 420, 180);
        if (!cancelled) {
          setTracePreview(res);
        }
      } catch (err) {
        console.error('Trace preview failed', err);
      } finally {
        if (!cancelled) {
          setPreviewBusy(false);
        }
      }
    }, delayMs);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [dialog?.kind, srcCanvas, traceMode, tracePreset, traceDetail, traceSmoothing, traceColors, traceRemoveBg]);

  if (!dialog || !selectedObject) return null;

  const panelBg = isDark ? 'bg-[#3b3e44] border-[#5b5f68] text-zinc-100' : 'bg-[#f4f4f6] border-[#9a9ea4] text-zinc-900';
  const cardBg = isDark ? 'bg-[#2e3035] border-[#4f535b]' : 'bg-white border-zinc-300';
  const inputCls = isDark
    ? 'bg-[#26282c] border-[#585c66] text-zinc-100'
    : 'bg-white border-zinc-300 text-zinc-900';

  const getEditCoords = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const c = editCanvasRef.current!;
    const rect = c.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / Math.max(1, rect.width)) * c.width,
      y: ((e.clientY - rect.top) / Math.max(1, rect.height)) * c.height,
    };
  };

  const strokeEditLine = (from: { x: number; y: number }, to: { x: number; y: number }) => {
    const c = editCanvasRef.current;
    if (!c) return;
    const ctx = c.getContext('2d')!;
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = paintSize;
    if (paintTool === 'eraser') {
      ctx.globalCompositeOperation = 'destination-out';
      ctx.strokeStyle = 'rgba(0,0,0,1)';
    } else {
      ctx.globalCompositeOperation = 'source-over';
      ctx.strokeStyle = paintColor;
    }
    ctx.beginPath();
    ctx.moveTo(from.x, from.y);
    ctx.lineTo(to.x, to.y);
    ctx.stroke();
    ctx.restore();
  };

  const handleSampleMaskColor = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!srcCanvas) return;
    const c = maskCanvasRef.current;
    if (!c) return;
    const rect = c.getBoundingClientRect();
    const px = Math.min(srcCanvas.width - 1, Math.max(0, Math.floor(((e.clientX - rect.left) / Math.max(1, rect.width)) * srcCanvas.width)));
    const py = Math.min(srcCanvas.height - 1, Math.max(0, Math.floor(((e.clientY - rect.top) / Math.max(1, rect.height)) * srcCanvas.height)));
    const p = srcCanvas.getContext('2d')!.getImageData(px, py, 1, 1).data;
    const hex =
      '#' +
      [p[0], p[1], p[2]].map((v) => v.toString(16).padStart(2, '0')).join('');
    setMaskHex(hex);
  };

  const handleApply = async () => {
    if (!canvas || !selectedObject || busy) return;
    setBusy(true);
    try {
      if (dialog.kind === 'resample') {
        const nextObj = await resampleObjectBitmap(
          canvas,
          selectedObject,
          resW,
          resH,
          resDpi,
          resAntiAlias,
          resMaintainSize
        );
        onCompleted(nextObj, 'Resample Bitmap', `Resampled bitmap to ${resW}×${resH} px (${resDpi} DPI)`);
      } else if (dialog.kind === 'edit_bitmap' && editCanvasRef.current && srcBounds) {
        const nextObj = await replaceTargetWithCanvas(
          canvas,
          selectedObject,
          editCanvasRef.current,
          srcBounds,
          'Edited Bitmap'
        );
        onCompleted(nextObj, 'Edit Bitmap', 'Applied bitmap paint edits');
      } else if (dialog.kind === 'inflate') {
        const nextObj = await inflateObjectBitmap(canvas, selectedObject, inflatePad);
        onCompleted(nextObj, 'Inflate Bitmap', `Inflated bitmap bounds by ${inflatePad} px`);
      } else if (dialog.kind === 'trace') {
        const nextObj = await traceObjectAndPlaceOnCanvas(canvas, selectedObject, {
          mode: traceMode,
          preset: tracePreset.replace('...', ''),
          detail: traceDetail,
          smoothing: traceSmoothing,
          colorCount: traceColors,
          removeBg: traceRemoveBg,
          deleteOriginal: traceDeleteOrig,
        });
        onCompleted(
          nextObj,
          `${traceMode === 'centerline' ? 'Centerline' : 'Outline'} Trace`,
          `Traced bitmap into vector (${tracePreview?.paths.length || 1} paths)`
        );
      } else if (dialog.kind === 'bitmap_mask' && srcCanvas && srcBounds) {
        const masked = applyColorMaskToCanvas(srcCanvas, maskHex, maskTol, maskType);
        const nextObj = await replaceTargetWithCanvas(
          canvas,
          selectedObject,
          masked,
          srcBounds,
          'Masked Bitmap'
        );
        onCompleted(nextObj, 'Bitmap Color Mask', `Applied ${maskType === 'hide' ? 'Hide' : 'Show'} Color Mask`);
      }
      onClose();
    } catch (err) {
      console.error('Bitmap modal apply failed', err);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[95] flex items-center justify-center bg-black/25 select-none">
      <div
        className={`rounded shadow-2xl border overflow-hidden flex flex-col ${panelBg} ${
          dialog.kind === 'trace' || dialog.kind === 'edit_bitmap'
            ? 'w-[760px] max-w-[95vw]'
            : 'w-[460px] max-w-[95vw]'
        }`}
      >
        {/* Header */}
        <div
          className={`flex items-center justify-between px-3.5 py-2 border-b text-xs font-semibold ${
            isDark ? 'bg-[#303339] border-[#525660]' : 'bg-[#e6e8ec] border-[#c4c8cf]'
          }`}
        >
          <span>
            {dialog.kind === 'resample' && 'Resample'}
            {dialog.kind === 'edit_bitmap' && 'Edit Bitmap'}
            {dialog.kind === 'inflate' && 'Manually Inflate Bitmap'}
            {dialog.kind === 'trace' && `Vector Trace — ${tracePreset.replace('...', '')}`}
            {dialog.kind === 'bitmap_mask' && 'Bitmap Color Mask'}
          </span>
          <button
            onClick={onClose}
            className="p-0.5 rounded hover:bg-red-500/80 hover:text-white"
            title="Close"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-4 text-xs space-y-3 max-h-[78vh] overflow-y-auto">
          {dialog.kind === 'resample' && (
            <div className="space-y-3">
              <div className={`p-3 rounded border space-y-2.5 ${cardBg}`}>
                <div className="font-semibold text-[11px] uppercase tracking-wide opacity-70">Image Size (Pixels)</div>
                <div className="grid grid-cols-2 gap-3">
                  <label className="flex flex-col gap-1">
                    <span>Width (px)</span>
                    <input
                      type="number"
                      min={8}
                      max={6000}
                      value={resW}
                      onChange={(e) => {
                        const val = Math.max(8, Number(e.target.value) || 8);
                        setResW(val);
                        if (resLockAspect && srcCanvas) {
                          setResH(Math.max(8, Math.round((val * srcCanvas.height) / Math.max(1, srcCanvas.width))));
                        }
                      }}
                      className={`px-2 py-1 rounded border ${inputCls}`}
                    />
                  </label>
                  <label className="flex flex-col gap-1">
                    <span>Height (px)</span>
                    <input
                      type="number"
                      min={8}
                      max={6000}
                      value={resH}
                      onChange={(e) => {
                        const val = Math.max(8, Number(e.target.value) || 8);
                        setResH(val);
                        if (resLockAspect && srcCanvas) {
                          setResW(Math.max(8, Math.round((val * srcCanvas.width) / Math.max(1, srcCanvas.height))));
                        }
                      }}
                      className={`px-2 py-1 rounded border ${inputCls}`}
                    />
                  </label>
                </div>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={resLockAspect}
                    onChange={(e) => setResLockAspect(e.target.checked)}
                  />
                  <span>Maintain aspect ratio</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={resMaintainSize}
                    onChange={(e) => setResMaintainSize(e.target.checked)}
                  />
                  <span>Maintain original physical size on page</span>
                </label>
              </div>

              <div className={`p-3 rounded border space-y-2 ${cardBg}`}>
                <div className="font-semibold text-[11px] uppercase tracking-wide opacity-70">Resolution</div>
                <div className="flex items-center justify-between gap-3">
                  <span>Horizontal / Vertical DPI</span>
                  <select
                    value={resDpi}
                    onChange={(e) => setResDpi(Number(e.target.value))}
                    className={`px-2 py-1 rounded border ${inputCls}`}
                  >
                    <option value={72}>72 DPI (Screen)</option>
                    <option value={96}>96 DPI (Web)</option>
                    <option value={150}>150 DPI (Draft Print)</option>
                    <option value={300}>300 DPI (High Quality Print)</option>
                    <option value={600}>600 DPI (Fine Print)</option>
                  </select>
                </div>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={resAntiAlias}
                    onChange={(e) => setResAntiAlias(e.target.checked)}
                  />
                  <span>Anti-aliasing (Bicubic smooth interpolation)</span>
                </label>
              </div>

              {srcCanvas && (
                <div className="flex items-center justify-between text-[11px] opacity-80 px-1">
                  <span>Original: {srcCanvas.width} × {srcCanvas.height} px</span>
                  <span>New: {resW} × {resH} px</span>
                </div>
              )}
            </div>
          )}

          {dialog.kind === 'edit_bitmap' && (
            <div className="space-y-3">
              <div className={`flex flex-wrap items-center justify-between gap-2 p-2 rounded border ${cardBg}`}>
                <div className="flex items-center gap-1.5">
                  <button
                    onClick={() => setPaintTool('brush')}
                    className={`px-2.5 py-1 rounded flex items-center gap-1.5 border ${
                      paintTool === 'brush'
                        ? 'bg-[#0078d7] text-white border-[#0078d7]'
                        : isDark
                        ? 'border-zinc-600 hover:bg-zinc-700'
                        : 'border-zinc-300 hover:bg-zinc-100'
                    }`}
                  >
                    <Paintbrush className="w-3.5 h-3.5" />
                    <span>Brush</span>
                  </button>
                  <button
                    onClick={() => setPaintTool('eraser')}
                    className={`px-2.5 py-1 rounded flex items-center gap-1.5 border ${
                      paintTool === 'eraser'
                        ? 'bg-[#0078d7] text-white border-[#0078d7]'
                        : isDark
                        ? 'border-zinc-600 hover:bg-zinc-700'
                        : 'border-zinc-300 hover:bg-zinc-100'
                    }`}
                  >
                    <Eraser className="w-3.5 h-3.5" />
                    <span>Eraser</span>
                  </button>
                </div>

                <div className="flex items-center gap-3">
                  <label className="flex items-center gap-1.5">
                    <span>Color</span>
                    <input
                      type="color"
                      value={paintColor}
                      onChange={(e) => setPaintColor(e.target.value)}
                      className="w-6 h-6 rounded border cursor-pointer"
                    />
                  </label>
                  <label className="flex items-center gap-1.5">
                    <span>Size: {paintSize}px</span>
                    <input
                      type="range"
                      min={2}
                      max={48}
                      value={paintSize}
                      onChange={(e) => setPaintSize(Number(e.target.value))}
                      className="w-24"
                    />
                  </label>
                  <button
                    onClick={() => {
                      if (!srcCanvas || !editCanvasRef.current) return;
                      const ctx = editCanvasRef.current.getContext('2d')!;
                      ctx.clearRect(0, 0, editCanvasRef.current.width, editCanvasRef.current.height);
                      ctx.drawImage(srcCanvas, 0, 0);
                    }}
                    className="px-2 py-1 rounded border border-zinc-400/50 hover:bg-zinc-500/20 flex items-center gap-1"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>Reset</span>
                  </button>
                </div>
              </div>

              <div
                className="flex items-center justify-center p-3 rounded border overflow-hidden"
                style={{
                  backgroundImage:
                    'linear-gradient(45deg, #cbd5e1 25%, transparent 25%), linear-gradient(-45deg, #cbd5e1 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #cbd5e1 75%), linear-gradient(-45deg, transparent 75%, #cbd5e1 75%)',
                  backgroundSize: '16px 16px',
                  backgroundPosition: '0 0, 0 8px, 8px -8px, -8px 0',
                  backgroundColor: '#f8fafc',
                }}
              >
                <canvas
                  ref={editCanvasRef}
                  onPointerDown={(e) => {
                    isPaintingRef.current = true;
                    const pt = getEditCoords(e);
                    lastPtRef.current = pt;
                    strokeEditLine(pt, pt);
                  }}
                  onPointerMove={(e) => {
                    if (!isPaintingRef.current || !lastPtRef.current) return;
                    const pt = getEditCoords(e);
                    strokeEditLine(lastPtRef.current, pt);
                    lastPtRef.current = pt;
                  }}
                  onPointerUp={() => {
                    isPaintingRef.current = false;
                    lastPtRef.current = null;
                  }}
                  onPointerLeave={() => {
                    isPaintingRef.current = false;
                    lastPtRef.current = null;
                  }}
                  className="max-h-[360px] max-w-full cursor-crosshair shadow"
                />
              </div>
            </div>
          )}

          {dialog.kind === 'inflate' && (
            <div className="space-y-3">
              <div className={`p-3 rounded border space-y-2 ${cardBg}`}>
                <div className="flex items-center justify-between">
                  <span>Transparent Border Padding</span>
                  <span className="font-mono font-semibold">{inflatePad} px</span>
                </div>
                <input
                  type="range"
                  min={4}
                  max={160}
                  value={inflatePad}
                  onChange={(e) => setInflatePad(Number(e.target.value))}
                  className="w-full"
                />
                <p className="text-[11px] opacity-75">
                  Expands the transparent canvas bounds around your bitmap without scaling the artwork inside.
                </p>
              </div>
            </div>
          )}

          {dialog.kind === 'trace' && (
            <div className="grid grid-cols-1 md:grid-cols-[1fr_240px] gap-3">
              {/* Before & After Preview */}
              <div className="grid grid-cols-2 gap-2">
                <div className={`p-2 rounded border flex flex-col gap-1.5 ${cardBg}`}>
                  <div className="text-[11px] font-semibold opacity-75">Original Bitmap</div>
                  <div className="flex-1 min-h-[240px] flex items-center justify-center bg-zinc-100 dark:bg-zinc-900 rounded overflow-hidden p-2">
                    {srcUrl && (
                      <img src={srcUrl} alt="Original bitmap" className="max-h-[240px] max-w-full object-contain" />
                    )}
                  </div>
                </div>
                <div className={`p-2 rounded border flex flex-col gap-1.5 ${cardBg}`}>
                  <div className="flex items-center justify-between text-[11px] font-semibold opacity-75">
                    <span>Traced Vector Result</span>
                    {previewBusy && <span className="text-[10px] font-normal opacity-75">Updating...</span>}
                  </div>
                  <div className="flex-1 min-h-[240px] flex items-center justify-center bg-zinc-100 dark:bg-zinc-900 rounded overflow-hidden p-2">
                    {tracePreview && (
                      <svg
                        viewBox={`0 0 ${tracePreview.width} ${tracePreview.height}`}
                        shapeRendering="geometricPrecision"
                        className="max-h-[240px] max-w-full"
                      >
                        {tracePreview.paths.map((p, idx) => (
                          <path
                            key={idx}
                            d={p.d}
                            fill={p.fill || 'none'}
                            fillRule="evenodd"
                            stroke={p.stroke || 'none'}
                            strokeWidth={p.strokeWidth}
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          />
                        ))}
                      </svg>
                    )}
                  </div>
                </div>
              </div>

              {/* Controls */}
              <div className={`p-3 rounded border space-y-3 ${cardBg}`}>
                <label className="flex flex-col gap-1">
                  <span className="font-semibold">Trace Type</span>
                  <select
                    value={tracePreset}
                    onChange={(e) => {
                      const val = e.target.value;
                      setTracePreset(val);
                      const lc = val.toLowerCase();
                      if (val === 'Technical Illustration...' || val === 'Line Drawing...') {
                        setTraceMode('centerline');
                        setTraceDetail(86);
                        setTraceSmoothing(24);
                      } else {
                        setTraceMode('outline');
                        if (lc.includes('high quality')) {
                          setTraceDetail(95);
                          setTraceColors(40);
                          setTraceSmoothing(18);
                        } else if (lc.includes('detailed logo')) {
                          setTraceDetail(92);
                          setTraceColors(24);
                          setTraceSmoothing(22);
                        } else if (lc.includes('low quality')) {
                          setTraceDetail(78);
                          setTraceColors(18);
                          setTraceSmoothing(42);
                        } else if (lc.includes('line art')) {
                          setTraceDetail(90);
                          setTraceColors(6);
                          setTraceSmoothing(22);
                        } else {
                          setTraceDetail(86);
                          setTraceColors(16);
                          setTraceSmoothing(24);
                        }
                      }
                    }}
                    className={`px-2 py-1 rounded border ${inputCls}`}
                  >
                    <optgroup label="Centerline Trace">
                      <option value="Technical Illustration...">Technical Illustration</option>
                      <option value="Line Drawing...">Line Drawing</option>
                    </optgroup>
                    <optgroup label="Outline Trace">
                      <option value="Line Art...">Line Art</option>
                      <option value="Logo...">Logo</option>
                      <option value="Detailed Logo...">Detailed Logo</option>
                      <option value="Clipart...">Clipart</option>
                      <option value="Low Quality Image...">Low Quality Image</option>
                      <option value="High Quality Image...">High Quality Image</option>
                    </optgroup>
                  </select>
                </label>

                <label className="flex flex-col gap-1">
                  <div className="flex justify-between">
                    <span>Detail</span>
                    <span>{traceDetail}%</span>
                  </div>
                  <input
                    type="range"
                    min={10}
                    max={100}
                    value={traceDetail}
                    onChange={(e) => setTraceDetail(Number(e.target.value))}
                  />
                </label>

                <label className="flex flex-col gap-1">
                  <div className="flex justify-between">
                    <span>Smoothing</span>
                    <span>{traceSmoothing}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={traceSmoothing}
                    onChange={(e) => setTraceSmoothing(Number(e.target.value))}
                  />
                </label>

                {traceMode === 'outline' && (
                  <label className="flex flex-col gap-1">
                    <div className="flex justify-between">
                      <span>Colors</span>
                      <span>{traceColors}</span>
                    </div>
                    <input
                      type="range"
                      min={2}
                      max={64}
                      value={traceColors}
                      onChange={(e) => setTraceColors(Number(e.target.value))}
                    />
                  </label>
                )}

                <div className="space-y-1.5 pt-1 border-t border-zinc-400/30">
                  {traceMode === 'outline' && (
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={traceRemoveBg}
                        onChange={(e) => setTraceRemoveBg(e.target.checked)}
                      />
                      <span>Remove background color</span>
                    </label>
                  )}
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={traceDeleteOrig}
                      onChange={(e) => setTraceDeleteOrig(e.target.checked)}
                    />
                    <span>Delete original image</span>
                  </label>
                </div>

                {tracePreview && (
                  <div className="text-[11px] opacity-80 pt-1 border-t border-zinc-400/30 space-y-0.5">
                    <div>Vector Curves: {tracePreview.paths.length}</div>
                    <div>Vector Nodes: {tracePreview.nodeCount}</div>
                    <div>Colors Used: {tracePreview.colorUsedCount}</div>
                  </div>
                )}
              </div>
            </div>
          )}

          {dialog.kind === 'bitmap_mask' && (
            <div className="space-y-3">
              <div
                className="p-3 rounded border flex items-center justify-center min-h-[220px]"
                style={{
                  backgroundImage:
                    'linear-gradient(45deg, #cbd5e1 25%, transparent 25%), linear-gradient(-45deg, #cbd5e1 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #cbd5e1 75%), linear-gradient(-45deg, transparent 75%, #cbd5e1 75%)',
                  backgroundSize: '14px 14px',
                  backgroundPosition: '0 0, 0 7px, 7px -7px, -7px 0',
                  backgroundColor: '#f8fafc',
                }}
              >
                <canvas
                  ref={maskCanvasRef}
                  onClick={handleSampleMaskColor}
                  title="Click on preview to pick target mask color"
                  className="max-h-[240px] max-w-full cursor-crosshair shadow"
                />
              </div>

              <div className={`p-3 rounded border space-y-2.5 ${cardBg}`}>
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-1.5">
                    <Pipette className="w-3.5 h-3.5" />
                    <span>Target Color (click image or pick):</span>
                  </span>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      value={maskHex}
                      onChange={(e) => setMaskHex(e.target.value)}
                      className="w-7 h-6 rounded border cursor-pointer"
                    />
                    <span className="font-mono text-[11px]">{maskHex.toUpperCase()}</span>
                  </div>
                </div>

                <div className="flex items-center gap-4">
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="radio"
                      name="maskMode"
                      checked={maskType === 'hide'}
                      onChange={() => setMaskType('hide')}
                    />
                    <span>Hide Selected Color</span>
                  </label>
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="radio"
                      name="maskMode"
                      checked={maskType === 'show'}
                      onChange={() => setMaskType('show')}
                    />
                    <span>Show Only Selected Color</span>
                  </label>
                </div>

                <label className="flex flex-col gap-1">
                  <div className="flex justify-between">
                    <span>Color Tolerance</span>
                    <span>{maskTol}%</span>
                  </div>
                  <input
                    type="range"
                    min={1}
                    max={85}
                    value={maskTol}
                    onChange={(e) => setMaskTol(Number(e.target.value))}
                  />
                </label>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div
          className={`flex items-center justify-end gap-2 px-3.5 py-2.5 border-t text-xs ${
            isDark ? 'bg-[#303339] border-[#525660]' : 'bg-[#e6e8ec] border-[#c4c8cf]'
          }`}
        >
          <button
            onClick={onClose}
            className={`px-3 py-1 rounded border ${
              isDark ? 'border-zinc-500 hover:bg-zinc-700' : 'border-zinc-400 bg-white hover:bg-zinc-100'
            }`}
          >
            Cancel
          </button>
          <button
            disabled={busy || !srcCanvas}
            onClick={handleApply}
            className="px-3.5 py-1 rounded bg-[#0078d7] hover:bg-[#0066b8] text-white font-medium flex items-center gap-1.5 disabled:opacity-50"
          >
            <Check className="w-3.5 h-3.5" />
            <span>{busy ? 'Applying...' : 'OK'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
