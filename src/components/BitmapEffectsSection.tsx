import React, { useEffect, useRef, useState } from 'react';
import * as fabric from 'fabric';
import { Plus, Sparkles, Trash2 } from 'lucide-react';
import { ThemeMode } from '../types';
import {
  DEFAULT_ROTATE3D_PARAMS,
  ROTATE3D_PRESETS,
  applyRotate3DParamsToTarget,
  extractTargetRotate3DForUi,
  removeRotate3DFromTarget,
} from '../utils/rotate3dHelpers';
import {
  DEFAULT_CYLINDER_PARAMS,
  applyCylinderParamsToTarget,
  extractTargetCylinderForUi,
  removeCylinderFromTarget,
} from '../utils/cylinderHelpers';
import {
  DEFAULT_EMBOSS_PARAMS,
  applyEmbossParamsToTarget,
  extractTargetEmbossForUi,
  removeEmbossFromTarget,
} from '../utils/embossHelpers';
import {
  DEFAULT_PAGE_CURL_PARAMS,
  applyPageCurlParamsToTarget,
  extractTargetPageCurlForUi,
  removePageCurlFromTarget,
} from '../utils/pageCurlHelpers';
import {
  DEFAULT_PINCH_PUNCH_PARAMS,
  applyPinchPunchParamsToTarget,
  extractTargetPinchPunchForUi,
  removePinchPunchFromTarget,
} from '../utils/pinchPunchHelpers';
import {
  DEFAULT_SPHERE_PARAMS,
  applySphereParamsToTarget,
  extractTargetSphereForUi,
  removeSphereFromTarget,
} from '../utils/sphereHelpers';
import {
  DEFAULT_ZIG_ZAG_PARAMS,
  applyZigZagParamsToTarget,
  extractTargetZigZagForUi,
  removeZigZagFromTarget,
} from '../utils/zigZagHelpers';
import { LiveRotate3DSection } from './Rotate3DControlsPanel';
import { LiveCylinderSection } from './CylinderControlsPanel';
import { LiveEmbossSection } from './EmbossControlsPanel';
import { LivePageCurlSection } from './PageCurlControlsPanel';
import { LivePinchPunchSection } from './PinchPunchControlsPanel';
import { LiveSphereSection } from './SphereControlsPanel';
import { LiveZigZagSection } from './ZigZagControlsPanel';

type ActiveBitmapEffectKey =
  | 'rotate3d'
  | 'cylinder'
  | 'emboss'
  | 'pageCurl'
  | 'pinchPunch'
  | 'sphere'
  | 'zigZag';

interface BitmapEffectsSectionProps {
  canvas: fabric.Canvas | null;
  selectedObject: fabric.FabricObject | null;
  theme?: ThemeMode;
  onRefresh?: () => void;
}

export const BitmapEffectsSection: React.FC<BitmapEffectsSectionProps> = ({
  canvas,
  selectedObject,
  theme = 'light',
  onRefresh,
}) => {
  const isDark = theme === 'dark';
  const [menuOpen, setMenuOpen] = useState(false);
  const [selectedEffect, setSelectedEffect] = useState<ActiveBitmapEffectKey | null>(null);
  const [presetValue, setPresetValue] = useState('');
  const menuRef = useRef<HTMLDivElement | null>(null);

  const rotate3dInfo = extractTargetRotate3DForUi(selectedObject);
  const cylinderInfo = extractTargetCylinderForUi(selectedObject);
  const embossInfo = extractTargetEmbossForUi(selectedObject);
  const pageCurlInfo = extractTargetPageCurlForUi(selectedObject);
  const pinchPunchInfo = extractTargetPinchPunchForUi(selectedObject);
  const sphereInfo = extractTargetSphereForUi(selectedObject);
  const zigZagInfo = extractTargetZigZagForUi(selectedObject);

  const activeEffects: { key: ActiveBitmapEffectKey; label: string }[] = [];
  if (rotate3dInfo.hasRotate3D) activeEffects.push({ key: 'rotate3d', label: '3D Rotate' });
  if (cylinderInfo.hasCylinder) activeEffects.push({ key: 'cylinder', label: 'Cylinder' });
  if (embossInfo.hasEmboss) activeEffects.push({ key: 'emboss', label: 'Emboss' });
  if (pageCurlInfo.hasPageCurl) activeEffects.push({ key: 'pageCurl', label: 'Page Curl' });
  if (pinchPunchInfo.hasPinchPunch) activeEffects.push({ key: 'pinchPunch', label: 'Pinch/Punch' });
  if (sphereInfo.hasSphere) activeEffects.push({ key: 'sphere', label: 'Sphere' });
  if (zigZagInfo.hasZigZag) activeEffects.push({ key: 'zigZag', label: 'Zig Zag' });

  useEffect(() => {
    if (selectedEffect && activeEffects.some((e) => e.key === selectedEffect)) return;
    if (rotate3dInfo.hasRotate3D) setSelectedEffect('rotate3d');
    else if (cylinderInfo.hasCylinder) setSelectedEffect('cylinder');
    else if (embossInfo.hasEmboss) setSelectedEffect('emboss');
    else if (pageCurlInfo.hasPageCurl) setSelectedEffect('pageCurl');
    else if (pinchPunchInfo.hasPinchPunch) setSelectedEffect('pinchPunch');
    else if (sphereInfo.hasSphere) setSelectedEffect('sphere');
    else if (zigZagInfo.hasZigZag) setSelectedEffect('zigZag');
    else setSelectedEffect(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    selectedObject,
    rotate3dInfo.hasRotate3D,
    cylinderInfo.hasCylinder,
    embossInfo.hasEmboss,
    pageCurlInfo.hasPageCurl,
    pinchPunchInfo.hasPinchPunch,
    sphereInfo.hasSphere,
    zigZagInfo.hasZigZag,
  ]);

  useEffect(() => {
    if (!menuOpen) return;
    const onDocDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocDown);
    return () => document.removeEventListener('mousedown', onDocDown);
  }, [menuOpen]);

  const handleAddEffect = async (key: ActiveBitmapEffectKey) => {
    setMenuOpen(false);
    setSelectedEffect(key);
    if (!canvas || !selectedObject) return;
    const target = canvas.getActiveObject() || selectedObject;
    if (key === 'rotate3d') {
      await applyRotate3DParamsToTarget(
        canvas,
        target,
        rotate3dInfo.hasRotate3D ? rotate3dInfo.params : { ...DEFAULT_ROTATE3D_PARAMS }
      );
    } else if (key === 'cylinder') {
      await applyCylinderParamsToTarget(
        canvas,
        target,
        cylinderInfo.hasCylinder ? cylinderInfo.params : { ...DEFAULT_CYLINDER_PARAMS }
      );
    } else if (key === 'emboss') {
      await applyEmbossParamsToTarget(
        canvas,
        target,
        embossInfo.hasEmboss ? embossInfo.params : { ...DEFAULT_EMBOSS_PARAMS }
      );
    } else if (key === 'pageCurl') {
      await applyPageCurlParamsToTarget(
        canvas,
        target,
        pageCurlInfo.hasPageCurl ? pageCurlInfo.params : { ...DEFAULT_PAGE_CURL_PARAMS }
      );
    } else if (key === 'pinchPunch') {
      await applyPinchPunchParamsToTarget(
        canvas,
        target,
        pinchPunchInfo.hasPinchPunch ? pinchPunchInfo.params : { ...DEFAULT_PINCH_PUNCH_PARAMS }
      );
    } else if (key === 'sphere') {
      await applySphereParamsToTarget(
        canvas,
        target,
        sphereInfo.hasSphere ? sphereInfo.params : { ...DEFAULT_SPHERE_PARAMS }
      );
    } else {
      await applyZigZagParamsToTarget(
        canvas,
        target,
        zigZagInfo.hasZigZag ? zigZagInfo.params : { ...DEFAULT_ZIG_ZAG_PARAMS }
      );
    }
    onRefresh?.();
  };

  const handleDeleteSelected = async () => {
    if (!canvas || !selectedObject || !selectedEffect) return;
    const target = canvas.getActiveObject() || selectedObject;
    if (selectedEffect === 'rotate3d') {
      await removeRotate3DFromTarget(canvas, target);
    } else if (selectedEffect === 'cylinder') {
      await removeCylinderFromTarget(canvas, target);
    } else if (selectedEffect === 'emboss') {
      await removeEmbossFromTarget(canvas, target);
    } else if (selectedEffect === 'pageCurl') {
      await removePageCurlFromTarget(canvas, target);
    } else if (selectedEffect === 'pinchPunch') {
      await removePinchPunchFromTarget(canvas, target);
    } else if (selectedEffect === 'sphere') {
      await removeSphereFromTarget(canvas, target);
    } else {
      await removeZigZagFromTarget(canvas, target);
    }
    setSelectedEffect(null);
    onRefresh?.();
  };

  const handlePresetChange = async (presetId: string) => {
    setPresetValue('');
    if (!canvas || !selectedObject || !presetId) return;
    const preset = ROTATE3D_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    const target = canvas.getActiveObject() || selectedObject;
    setSelectedEffect('rotate3d');
    await applyRotate3DParamsToTarget(canvas, target, preset.params);
    onRefresh?.();
  };

  const selectCls = isDark
    ? 'bg-[#3e4147] border-[#686c75] text-zinc-100'
    : 'bg-white border-[#b8b8b8] text-[#1e1e1e]';
  const listCls = isDark
    ? 'bg-[#34373c] border-[#646870] text-zinc-100'
    : 'bg-white border-[#b8b8b8] text-[#1e1e1e]';
  const menuCls = isDark
    ? 'bg-[#3b3e44] border-[#6a6e77] text-zinc-100 shadow-lg'
    : 'bg-white border-[#b8b8b8] text-[#1e1e1e] shadow-lg';

  return (
    <div className="space-y-2.5 text-[12px] select-none">
      {/* Bitmap Effects Header matching CorelDRAW fx tab */}
      <div className="flex items-center justify-between">
        <div
          className={`flex items-center gap-1.5 font-semibold ${
            isDark ? 'text-zinc-100' : 'text-zinc-900'
          }`}
        >
          <Sparkles className="w-3.5 h-3.5 text-[#0078d7]" />
          <span>Bitmap Effects</span>
        </div>
      </div>

      {/* Presets Dropdown */}
      <select
        value={presetValue}
        disabled={!selectedObject}
        onChange={(e) => void handlePresetChange(e.target.value)}
        className={`w-full h-[25px] px-1.5 border text-[12px] outline-none cursor-pointer disabled:opacity-50 ${selectCls}`}
      >
        <option value="">Presets</option>
        {ROTATE3D_PRESETS.map((p) => (
          <option key={p.id} value={p.id}>
            3D Rotate — {p.label}
          </option>
        ))}
      </select>

      {/* Active Effects List Box */}
      <div className={`border min-h-[78px] max-h-[140px] overflow-y-auto ${listCls}`}>
        {activeEffects.length === 0 ? (
          <div
            className={`px-2 py-2 text-[11px] italic ${
              isDark ? 'text-zinc-500' : 'text-zinc-400'
            }`}
          >
            No bitmap effects applied
          </div>
        ) : (
          activeEffects.map((item) => {
            const isSelected = selectedEffect === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => setSelectedEffect(item.key)}
                className={`w-full text-left px-2.5 py-1 text-[12px] cursor-pointer transition-colors ${
                  isSelected
                    ? 'bg-[#0078d7] text-white'
                    : isDark
                    ? 'hover:bg-white/10 text-zinc-100'
                    : 'hover:bg-[#e5f1fb] text-zinc-900'
                }`}
              >
                {item.label}
              </button>
            );
          })
        )}
      </div>

      {/* Bottom Add (+) / Delete (Trash) Toolbar */}
      <div className="flex items-center justify-between pt-0.5 relative" ref={menuRef}>
        <button
          type="button"
          disabled={!selectedObject}
          title="Add Bitmap Effect"
          onClick={() => setMenuOpen((prev) => !prev)}
          className={`w-6 h-6 flex items-center justify-center rounded cursor-pointer disabled:opacity-40 ${
            isDark ? 'hover:bg-white/10 text-zinc-100' : 'hover:bg-black/10 text-zinc-800'
          }`}
        >
          <Plus className="w-4 h-4 stroke-[2.5]" />
        </button>

        {menuOpen && (
          <div className={`absolute left-0 bottom-7 z-30 w-44 border py-1 text-[12px] ${menuCls}`}>
            <div
              className={`px-2.5 py-0.5 text-[10px] uppercase tracking-wide ${
                isDark ? 'text-zinc-400' : 'text-zinc-500'
              }`}
            >
              3D Effects
            </div>
            {(
              [
                { key: 'rotate3d', label: '3D Rotate' },
                { key: 'cylinder', label: 'Cylinder' },
                { key: 'emboss', label: 'Emboss' },
                { key: 'pageCurl', label: 'Page Curl' },
                { key: 'pinchPunch', label: 'Pinch/Punch' },
                { key: 'sphere', label: 'Sphere' },
              ] as { key: ActiveBitmapEffectKey; label: string }[]
            ).map((opt) => (
              <button
                key={opt.key}
                type="button"
                onClick={() => void handleAddEffect(opt.key)}
                className="w-full text-left px-3 py-1 cursor-pointer hover:bg-[#0078d7] hover:text-white"
              >
                {opt.label}
              </button>
            ))}
            <div
              className={`px-2.5 pt-1.5 pb-0.5 text-[10px] uppercase tracking-wide ${
                isDark ? 'text-zinc-400' : 'text-zinc-500'
              }`}
            >
              Distort
            </div>
            <button
              type="button"
              onClick={() => void handleAddEffect('zigZag')}
              className="w-full text-left px-3 py-1 cursor-pointer hover:bg-[#0078d7] hover:text-white"
            >
              Zig Zag
            </button>
          </div>
        )}

        <button
          type="button"
          disabled={!selectedObject || !selectedEffect}
          title="Remove selected Bitmap Effect"
          onClick={() => void handleDeleteSelected()}
          className={`w-6 h-6 flex items-center justify-center rounded cursor-pointer disabled:opacity-35 ${
            isDark ? 'hover:bg-white/10 text-zinc-300' : 'hover:bg-black/10 text-zinc-600'
          }`}
        >
          <Trash2 className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Inline Effect Property Controls */}
      {selectedEffect === 'rotate3d' && (
        <div className={`pt-2 border-t ${isDark ? 'border-zinc-700' : 'border-zinc-300'}`}>
          <LiveRotate3DSection
            canvas={canvas}
            selectedObject={selectedObject}
            theme={theme}
            defaultExpanded={true}
            onRefresh={onRefresh}
          />
        </div>
      )}

      {selectedEffect === 'cylinder' && (
        <div className={`pt-2 border-t ${isDark ? 'border-zinc-700' : 'border-zinc-300'}`}>
          <LiveCylinderSection
            canvas={canvas}
            selectedObject={selectedObject}
            theme={theme}
            defaultExpanded={true}
            onRefresh={onRefresh}
          />
        </div>
      )}

      {selectedEffect === 'emboss' && (
        <div className={`pt-2 border-t ${isDark ? 'border-zinc-700' : 'border-zinc-300'}`}>
          <LiveEmbossSection
            canvas={canvas}
            selectedObject={selectedObject}
            theme={theme}
            defaultExpanded={true}
            onRefresh={onRefresh}
          />
        </div>
      )}

      {selectedEffect === 'pageCurl' && (
        <div className={`pt-2 border-t ${isDark ? 'border-zinc-700' : 'border-zinc-300'}`}>
          <LivePageCurlSection
            canvas={canvas}
            selectedObject={selectedObject}
            theme={theme}
            defaultExpanded={true}
            onRefresh={onRefresh}
          />
        </div>
      )}

      {selectedEffect === 'pinchPunch' && (
        <div className={`pt-2 border-t ${isDark ? 'border-zinc-700' : 'border-zinc-300'}`}>
          <LivePinchPunchSection
            canvas={canvas}
            selectedObject={selectedObject}
            theme={theme}
            defaultExpanded={true}
            onRefresh={onRefresh}
          />
        </div>
      )}

      {selectedEffect === 'sphere' && (
        <div className={`pt-2 border-t ${isDark ? 'border-zinc-700' : 'border-zinc-300'}`}>
          <LiveSphereSection
            canvas={canvas}
            selectedObject={selectedObject}
            theme={theme}
            defaultExpanded={true}
            onRefresh={onRefresh}
          />
        </div>
      )}

      {selectedEffect === 'zigZag' && (
        <div className={`pt-2 border-t ${isDark ? 'border-zinc-700' : 'border-zinc-300'}`}>
          <LiveZigZagSection
            canvas={canvas}
            selectedObject={selectedObject}
            theme={theme}
            defaultExpanded={true}
            onRefresh={onRefresh}
          />
        </div>
      )}

      {selectedEffect === null && (
        <div className={`pt-2 border-t space-y-2 ${isDark ? 'border-zinc-700' : 'border-zinc-300'}`}>
          <LiveRotate3DSection
            canvas={canvas}
            selectedObject={selectedObject}
            theme={theme}
            defaultExpanded={false}
            onRefresh={onRefresh}
          />
          <div className={`pt-2 border-t ${isDark ? 'border-zinc-700' : 'border-zinc-300'}`}>
            <LiveCylinderSection
              canvas={canvas}
              selectedObject={selectedObject}
              theme={theme}
              defaultExpanded={false}
              onRefresh={onRefresh}
            />
          </div>
          <div className={`pt-2 border-t ${isDark ? 'border-zinc-700' : 'border-zinc-300'}`}>
            <LiveEmbossSection
              canvas={canvas}
              selectedObject={selectedObject}
              theme={theme}
              defaultExpanded={false}
              onRefresh={onRefresh}
            />
          </div>
          <div className={`pt-2 border-t ${isDark ? 'border-zinc-700' : 'border-zinc-300'}`}>
            <LivePageCurlSection
              canvas={canvas}
              selectedObject={selectedObject}
              theme={theme}
              defaultExpanded={false}
              onRefresh={onRefresh}
            />
          </div>
          <div className={`pt-2 border-t ${isDark ? 'border-zinc-700' : 'border-zinc-300'}`}>
            <LivePinchPunchSection
              canvas={canvas}
              selectedObject={selectedObject}
              theme={theme}
              defaultExpanded={false}
              onRefresh={onRefresh}
            />
          </div>
          <div className={`pt-2 border-t ${isDark ? 'border-zinc-700' : 'border-zinc-300'}`}>
            <LiveSphereSection
              canvas={canvas}
              selectedObject={selectedObject}
              theme={theme}
              defaultExpanded={false}
              onRefresh={onRefresh}
            />
          </div>
          <div className={`pt-2 border-t ${isDark ? 'border-zinc-700' : 'border-zinc-300'}`}>
            <LiveZigZagSection
              canvas={canvas}
              selectedObject={selectedObject}
              theme={theme}
              defaultExpanded={false}
              onRefresh={onRefresh}
            />
          </div>
        </div>
      )}
    </div>
  );
};
