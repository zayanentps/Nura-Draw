import React, {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { TransformControls } from 'three/examples/jsm/controls/TransformControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { RectAreaLightUniformsLib } from 'three/examples/jsm/lights/RectAreaLightUniformsLib.js';
import { OBJExporter } from 'three/examples/jsm/exporters/OBJExporter.js';
import { STLExporter } from 'three/examples/jsm/exporters/STLExporter.js';
import { Box } from 'lucide-react';
import { ThemeMode } from '../types';
import {
  Camera3DPreset,
  Custom3DTrayItem,
  Material3DConfig,
  MaterialPresetId,
  ModifierItem,
  ModifierType,
  Primitive3DKind,
  ProjectionMode,
  SceneObjectSummary,
  SelectionLevel,
  Studio3DRibbonState,
  Studio3DSection,
  TransformGizmoMode,
  ViewportShadingMode,
} from '../types/three3d';
import { ActiveViewLabel, ViewportSettingsBar } from './ViewportSettingsBar';
import {
  MODIFIER_CATALOG,
  PRIMITIVE_CATALOG,
  applyModifierStackToGeometry,
  buildCompositeAssemblyGroup,
  createBaseGeometryForPrimitive,
  createDefaultModifier,
  createExtrudedGeometryFromFabricObject,
  placeObjectOnGround,
} from '../utils/threeModifiers';
import {
  DEFAULT_MATERIAL_CONFIG,
  MATERIAL_PRESETS,
  buildPhysicalMaterialFromConfig,
  disposeCachedProceduralTextures,
} from '../utils/threeMaterials';
import {
  SelectedFaceTarget,
  applyMaterialToMeshFaces,
  buildFaceHighlightGeometry,
  clearMeshFaceMaterials,
  detectLogicalFace,
  getGeometryTriangleCount,
  getMeshFaceMaterialConfig,
} from '../utils/threeFaceGroups';

export interface Studio3DWorkspaceHandle {
  setSection: (section: Studio3DSection) => void;
  addPrimitive: (kind: Primitive3DKind) => void;
  addModifier: (type: ModifierType) => void;
  updateModifier: (modifierId: string, patch: Partial<ModifierItem>) => void;
  moveModifier: (modifierId: string, dir: -1 | 1) => void;
  removeModifier: (modifierId: string) => void;
  applyAllModifiers: () => void;
  applyMaterialPreset: (presetId: MaterialPresetId) => void;
  applyCustomMaterial: (item: Custom3DTrayItem) => void;
  updateMaterialConfig: (patch: Partial<Material3DConfig>) => void;
  extrudeFrom2D: () => void;
  setCameraPreset: (preset: Camera3DPreset) => void;
  setGizmoMode: (mode: TransformGizmoMode) => void;
  toggleTransformSpace: () => void;
  toggleSnap: () => void;
  toggleWireOverlay: () => void;
  selectObjectById: (id: string) => void;
  setSelectionLevel: (level: SelectionLevel) => void;
  clearFaceSelection: () => void;
  dropToFloor: () => void;
  duplicateSelected: () => void;
  deleteSelected: () => void;
  updateTransformNumeric: (kind: 'pos' | 'rot' | 'scale', axisIdx: 0 | 1 | 2, val: number) => void;
  resetTransform: () => void;
  snapshotTo2D: () => void;
  exportModel: (fmt: 'obj' | 'stl' | 'png') => void;
}

interface Studio3DWorkspaceProps {
  visible: boolean;
  theme?: ThemeMode;
  active2DObject?: any | null;
  onRenderSnapshotTo2D?: (dataUrl: string) => void;
  onToast?: (msg: string) => void;
  onStateChange?: (state: Studio3DRibbonState) => void;
}

// Reusable module-scoped math helpers (zero GC inside animation/damp/selection loops)
const _camTargetGoal = new THREE.Vector3();
const _camPosGoal = new THREE.Vector3();
const _box3 = new THREE.Box3();
const _centerVec = new THREE.Vector3();
const _sizeVec = new THREE.Vector3();
const _projCorner = new THREE.Vector3();
const _dragPrevPos = new THREE.Vector3();
const _dragDeltaPos = new THREE.Vector3();

function detectSoftwareWebGL(): boolean {
  try {
    const c = document.createElement('canvas');
    const gl = c.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function createContactShadowTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const grad = ctx.createRadialGradient(size / 2, size / 2, 8, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(0, 0, 0, 0.42)');
  grad.addColorStop(0.55, 'rgba(0, 0, 0, 0.14)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function disposeObjectResources(obj: THREE.Object3D): void {
  obj.traverse((child) => {
    const mesh = child as THREE.Mesh;
    if (mesh.geometry) {
      mesh.geometry.dispose();
    }
    if (mesh.userData?.baseGeometry && mesh.userData.baseGeometry !== mesh.geometry) {
      (mesh.userData.baseGeometry as THREE.BufferGeometry).dispose();
    }
    if (mesh.material) {
      if (Array.isArray(mesh.material)) {
        mesh.material.forEach((m) => m.dispose());
      } else {
        mesh.material.dispose();
      }
    }
  });
}

function countObjectStats(obj: THREE.Object3D): { vertices: number; triangles: number } {
  let vertices = 0;
  let triangles = 0;
  obj.traverse((child) => {
    const mesh = child as THREE.Mesh;
    if (mesh.isMesh && mesh.geometry) {
      const pos = mesh.geometry.getAttribute('position');
      if (pos) vertices += pos.count;
      const idx = mesh.geometry.getIndex();
      if (idx) triangles += Math.floor(idx.count / 3);
      else if (pos) triangles += Math.floor(pos.count / 3);
    }
  });
  return { vertices, triangles };
}

function getFirstEditableMesh(obj: THREE.Object3D | null): THREE.Mesh | null {
  if (!obj) return null;
  if ((obj as THREE.Mesh).isMesh) return obj as THREE.Mesh;
  let found: THREE.Mesh | null = null;
  obj.traverse((child) => {
    if (!found && (child as THREE.Mesh).isMesh) {
      found = child as THREE.Mesh;
    }
  });
  return found;
}

export const Studio3DWorkspace = forwardRef<Studio3DWorkspaceHandle, Studio3DWorkspaceProps>(
  ({ visible, theme = 'dark', active2DObject, onRenderSnapshotTo2D, onToast, onStateChange }, ref) => {
    const isDark = theme === 'dark';

    const mountRef = useRef<HTMLDivElement | null>(null);
    const visibleRef = useRef(visible);
    visibleRef.current = visible;
    const isDarkRef = useRef(isDark);
    isDarkRef.current = isDark;
    const onToastRef = useRef(onToast);
    onToastRef.current = onToast;
    const onStateChangeRef = useRef(onStateChange);
    onStateChangeRef.current = onStateChange;

    const [gizmoMode, setGizmoMode] = useState<TransformGizmoMode>('translate');
    const [transformSpace, setTransformSpace] = useState<'world' | 'local'>('world');
    const [snapEnabled, setSnapEnabled] = useState<boolean>(false);
    const [wireOverlay, setWireOverlay] = useState<boolean>(false);
    const [webglError, setWebglError] = useState<string | null>(null);

    // Viewport navigation & display state (top-left ViewportSettingsBar)
    const [activeView, setActiveView] = useState<ActiveViewLabel>('persp');
    const activeViewRef = useRef<ActiveViewLabel>('persp');
    const setActiveViewSynced = useCallback((next: ActiveViewLabel) => {
      if (activeViewRef.current !== next) {
        activeViewRef.current = next;
        setActiveView(next);
      }
    }, []);
    const [projection, setProjection] = useState<ProjectionMode>('perspective');
    const [shadingMode, setShadingMode] = useState<ViewportShadingMode>('shaded');
    const [showGrid, setShowGrid] = useState<boolean>(true);
    const [showAxes, setShowAxes] = useState<boolean>(true);

    const [sceneObjects, setSceneObjects] = useState<SceneObjectSummary[]>([]);
    const [selectedObjectId, setSelectedObjectId] = useState<string | null>(null);
    const [selectionLevel, setSelectionLevel] = useState<SelectionLevel>('object');
    const selectionLevelRef = useRef<SelectionLevel>('object');
    selectionLevelRef.current = selectionLevel;
    const shadingModeRef = useRef<ViewportShadingMode>('shaded');
    shadingModeRef.current = shadingMode;
    const [selectedFaceLabel, setSelectedFaceLabel] = useState<string | null>(null);
    const [selectedFaceCount, setSelectedFaceCount] = useState<number>(0);
    const [selectedFaceMaterialConfig, setSelectedFaceMaterialConfig] =
      useState<Material3DConfig | null>(null);
    const selectedFaceRef = useRef<SelectedFaceTarget | null>(null);
    const hoverFaceRef = useRef<{ mesh: THREE.Mesh; triIndices: number[] } | null>(null);
    const marqueeRef = useRef<HTMLDivElement | null>(null);

    useEffect(() => {
      onStateChangeRef.current?.({
        sceneObjects,
        selectedObjectId,
        gizmoMode,
        transformSpace,
        snapEnabled,
        wireOverlay,
        webglError,
        selectionLevel,
        selectedFaceLabel,
        selectedFaceCount,
        selectedFaceMaterialConfig,
      });
    }, [
      sceneObjects,
      selectedObjectId,
      gizmoMode,
      transformSpace,
      snapEnabled,
      wireOverlay,
      webglError,
      selectionLevel,
      selectedFaceLabel,
      selectedFaceCount,
      selectedFaceMaterialConfig,
    ]);

    // Mutable Three.js engine state inside refs so React state updates never rebuild the WebGL context
    const engineRef = useRef<{
      scene: THREE.Scene;
      camera: THREE.Camera;
      perspCamera: THREE.PerspectiveCamera;
      orthoCamera: THREE.OrthographicCamera;
      renderer: THREE.WebGLRenderer;
      orbit: OrbitControls;
      transform: TransformControls;
      userRoot: THREE.Group;
      selectionHelpers: THREE.Group;
      faceHighlightGroup: THREE.Group;
      grid: THREE.GridHelper;
      axes: THREE.AxesHelper;
      contactShadowMat: THREE.MeshBasicMaterial | null;
      isSoftwareGl: boolean;
      maxAnisotropy: number;
      requestRender: () => void;
      animateCameraTo: (pos: THREE.Vector3, target: THREE.Vector3) => void;
      selectedObj: THREE.Object3D | null;
      selectedObjs: THREE.Object3D[];
      syncSelectionHelpers: () => void;
      syncFaceHighlights: () => void;
      objectCounter: number;
    } | null>(null);

    const syncSceneSummary = useCallback(() => {
      const eng = engineRef.current;
      if (!eng) return;
      const list: SceneObjectSummary[] = [];
      for (const child of eng.userRoot.children) {
        const mesh = getFirstEditableMesh(child);
        const stats = countObjectStats(child);
        const modifiers: ModifierItem[] = Array.isArray(child.userData.modifiers)
          ? child.userData.modifiers
          : [];
        const materialConfig: Material3DConfig =
          child.userData.materialConfig ||
          mesh?.userData?.materialConfig || { ...DEFAULT_MATERIAL_CONFIG };

        list.push({
          id: child.userData.studioId || child.uuid,
          name: child.name || 'Object 3D',
          kind: child.userData.kind || (child instanceof THREE.Group ? 'assembly' : 'mesh'),
          isGroup: child instanceof THREE.Group,
          visible: child.visible,
          position: [
            Number(child.position.x.toFixed(2)),
            Number(child.position.y.toFixed(2)),
            Number(child.position.z.toFixed(2)),
          ],
          rotationDeg: [
            Number(THREE.MathUtils.radToDeg(child.rotation.x).toFixed(1)),
            Number(THREE.MathUtils.radToDeg(child.rotation.y).toFixed(1)),
            Number(THREE.MathUtils.radToDeg(child.rotation.z).toFixed(1)),
          ],
          scale: [
            Number(child.scale.x.toFixed(2)),
            Number(child.scale.y.toFixed(2)),
            Number(child.scale.z.toFixed(2)),
          ],
          modifiers: modifiers.map((m) => ({ ...m })),
          materialConfig: { ...materialConfig },
          vertexCount: stats.vertices,
          triangleCount: stats.triangles,
        });
      }
      setSceneObjects(list);
      setSelectedObjectId(eng.selectedObj ? eng.selectedObj.userData.studioId || eng.selectedObj.uuid : null);
    }, []);

    const clearFaceSelectionInternal = useCallback(() => {
      selectedFaceRef.current = null;
      hoverFaceRef.current = null;
      setSelectedFaceLabel(null);
      setSelectedFaceCount(0);
      setSelectedFaceMaterialConfig(null);
      const eng = engineRef.current;
      if (eng) {
        eng.syncFaceHighlights();
        eng.requestRender();
      }
    }, []);

    const selectSceneObject = useCallback(
      (obj: THREE.Object3D | null) => {
        const eng = engineRef.current;
        if (!eng) return;
        eng.selectedObj = obj;
        eng.selectedObjs = obj ? [obj] : [];
        if (selectedFaceRef.current && selectedFaceRef.current.rootObj !== obj) {
          selectedFaceRef.current = null;
          setSelectedFaceLabel(null);
          setSelectedFaceCount(0);
          setSelectedFaceMaterialConfig(null);
        }
        if (obj && gizmoMode !== 'select' && selectionLevelRef.current === 'object') {
          eng.transform.attach(obj);
        } else {
          eng.transform.detach();
        }
        eng.syncSelectionHelpers();
        eng.syncFaceHighlights();
        syncSceneSummary();
        eng.requestRender();
      },
      [gizmoMode, syncSceneSummary]
    );

    const rebuildObjectWithModifiers = useCallback(
      (obj: THREE.Object3D, nextModifiers: ModifierItem[]) => {
        const eng = engineRef.current;
        if (!eng) return;
        obj.userData.modifiers = nextModifiers.map((m) => ({ ...m }));

        const resetMeshPerFaceIfChanged = (mesh: THREE.Mesh, nextGeo: THREE.BufferGeometry) => {
          const prevTris = getGeometryTriangleCount(mesh.geometry);
          const nextTris = getGeometryTriangleCount(nextGeo);
          if (mesh.geometry && mesh.geometry !== mesh.userData.baseGeometry) {
            mesh.geometry.dispose();
          }
          mesh.geometry = nextGeo;
          if (prevTris !== nextTris && Array.isArray(mesh.userData.faceMaterialSlots)) {
            const baseCfg: Material3DConfig =
              mesh.userData.materialConfig || obj.userData.materialConfig || { ...DEFAULT_MATERIAL_CONFIG };
            clearMeshFaceMaterials(mesh, baseCfg, (cfg) => {
              const m = buildPhysicalMaterialFromConfig(cfg, eng.isSoftwareGl, eng.maxAnisotropy, () =>
                eng.requestRender()
              );
              m.wireframe = wireOverlay;
              return m;
            });
            if (selectedFaceRef.current?.mesh === mesh) {
              clearFaceSelectionInternal();
            }
          }
        };

        if (obj instanceof THREE.Mesh && obj.userData.baseGeometry) {
          const base = obj.userData.baseGeometry as THREE.BufferGeometry;
          const nextGeo = applyModifierStackToGeometry(base, nextModifiers);
          resetMeshPerFaceIfChanged(obj, nextGeo);
        } else if (obj instanceof THREE.Group) {
          // Apply stack to each mesh inside composite assembly
          obj.traverse((child) => {
            if (child instanceof THREE.Mesh && child.userData.baseGeometry) {
              const base = child.userData.baseGeometry as THREE.BufferGeometry;
              const nextGeo = applyModifierStackToGeometry(base, nextModifiers);
              resetMeshPerFaceIfChanged(child, nextGeo);
            }
          });
        }
        eng.syncFaceHighlights();
        syncSceneSummary();
        eng.requestRender();
      },
      [syncSceneSummary, wireOverlay, clearFaceSelectionInternal]
    );

    const buildShadedMaterial = useCallback(
      (cfg: Material3DConfig, wireOverride?: boolean) => {
        const eng = engineRef.current;
        if (!eng) return null;
        const m = buildPhysicalMaterialFromConfig(
          cfg,
          eng.isSoftwareGl,
          eng.maxAnisotropy,
          () => eng.requestRender()
        );
        const mode = wireOverride !== undefined ? (wireOverride ? 'wireframe' : 'shaded') : shadingModeRef.current;
        if (mode === 'wireframe') {
          m.wireframe = true;
          m.opacity = 1;
          m.transparent = false;
          m.depthWrite = true;
        } else if (mode === 'xray') {
          m.wireframe = false;
          m.opacity = Math.min(cfg.opacity, 0.34);
          m.transparent = true;
          m.depthWrite = false;
        } else {
          m.wireframe = wireOverride !== undefined ? wireOverride : wireOverlay;
        }
        return m;
      },
      [wireOverlay]
    );

    const applyMaterialConfigToObject = useCallback(
      (obj: THREE.Object3D, nextCfg: Material3DConfig, wireOverride?: boolean) => {
        const eng = engineRef.current;
        if (!eng) return;
        obj.userData.materialConfig = { ...nextCfg };

        obj.traverse((child) => {
          if (child instanceof THREE.Mesh) {
            clearMeshFaceMaterials(child, nextCfg, (cfg) => {
              return (
                buildShadedMaterial(cfg, wireOverride) ||
                buildPhysicalMaterialFromConfig(cfg, eng.isSoftwareGl, eng.maxAnisotropy, () =>
                  eng.requestRender()
                )
              );
            });
          }
        });
        syncSceneSummary();
        eng.requestRender();
      },
      [syncSceneSummary, buildShadedMaterial]
    );

    const applyMaterialConfigToSelectedFace = useCallback(
      (nextCfg: Material3DConfig) => {
        const eng = engineRef.current;
        const face = selectedFaceRef.current;
        if (!eng || !face || face.triIndices.length === 0) return false;
        if (!face.mesh.parent) return false;

        const nextTriIndices = applyMaterialToMeshFaces(
          face.mesh,
          face.triIndices,
          nextCfg,
          (cfg) =>
            buildShadedMaterial(cfg) ||
            buildPhysicalMaterialFromConfig(cfg, eng.isSoftwareGl, eng.maxAnisotropy, () =>
              eng.requestRender()
            )
        );

        selectedFaceRef.current = {
          ...face,
          triIndices: nextTriIndices,
        };
        setSelectedFaceMaterialConfig({ ...nextCfg });
        eng.syncFaceHighlights();
        syncSceneSummary();
        eng.requestRender();
        return true;
      },
      [buildShadedMaterial, syncSceneSummary]
    );

    const spawnPrimitive = useCallback(
      (kind: Primitive3DKind, customMatCfg?: Material3DConfig) => {
        const eng = engineRef.current;
        if (!eng) return;
        eng.objectCounter += 1;
        const catalogEntry = PRIMITIVE_CATALOG.find((p) => p.kind === kind);
        const label = `${catalogEntry?.label || 'Mesh'} ${eng.objectCounter}`;
        const studioId = `obj3d_${Date.now().toString(36)}_${eng.objectCounter}`;

        let created: THREE.Object3D;
        const defaultMatCfg: Material3DConfig =
          customMatCfg || {
            ...MATERIAL_PRESETS.satin_plastic.config,
          };

        if (kind === 'arch_column' || kind === 'studio_lamp' || kind === 'gear_assembly') {
          const grp = buildCompositeAssemblyGroup(kind, (role) => {
            const roleCfg: Material3DConfig =
              role === 'primary'
                ? kind === 'gear_assembly'
                  ? { ...MATERIAL_PRESETS.gold_24k.config }
                  : kind === 'arch_column'
                  ? { ...MATERIAL_PRESETS.ceramic_glaze.config, pattern: 'marble', patternScale: 2 }
                  : { ...MATERIAL_PRESETS.car_paint.config, color: '#0ea5e9' }
                : role === 'secondary'
                ? { ...MATERIAL_PRESETS.matte_clay.config, color: '#334155' }
                : role === 'emissive'
                ? { ...MATERIAL_PRESETS.neon_emissive.config, color: '#fef08a', emissive: '#fde047', emissiveIntensity: 2.0 }
                : { ...MATERIAL_PRESETS.brushed_aluminum.config };
            return buildPhysicalMaterialFromConfig(roleCfg, eng.isSoftwareGl, eng.maxAnisotropy);
          });
          grp.traverse((child) => {
            if (child instanceof THREE.Mesh && child.geometry) {
              child.userData.baseGeometry = child.geometry.clone();
            }
          });
          grp.userData.materialConfig = { ...defaultMatCfg };
          created = grp;
        } else {
          const baseGeo = createBaseGeometryForPrimitive(kind);
          const mat = buildPhysicalMaterialFromConfig(
            defaultMatCfg,
            eng.isSoftwareGl,
            eng.maxAnisotropy
          );
          mat.wireframe = wireOverlay;
          const mesh = new THREE.Mesh(baseGeo.clone(), mat);
          mesh.castShadow = true;
          mesh.receiveShadow = true;
          mesh.userData.baseGeometry = baseGeo;
          mesh.userData.materialConfig = { ...defaultMatCfg };
          created = mesh;
        }

        created.name = label;
        created.userData.studioId = studioId;
        created.userData.kind = kind;
        created.userData.modifiers = [];

        // Offset slightly if scene already has items so newly added objects don't overlap identically
        const count = eng.userRoot.children.length;
        if (count > 0) {
          const angle = ((count - 1) % 8) * (Math.PI / 4);
          const rad = 1.65;
          created.position.set(
            Number((Math.cos(angle) * rad).toFixed(2)),
            0,
            Number((Math.sin(angle) * rad).toFixed(2))
          );
        }
        placeObjectOnGround(created);
        eng.userRoot.add(created);
        selectSceneObject(created);
        onToastRef.current?.(`Added ${label}`);
      },
      [selectSceneObject, wireOverlay]
    );

    const extrudeFrom2D = useCallback(() => {
      const eng = engineRef.current;
      if (!eng) return;
      if (!active2DObject) {
        onToastRef.current?.('Select a 2D shape or curve in your drawing tab first');
        return;
      }
      const extracted = createExtrudedGeometryFromFabricObject(active2DObject, 0.5, 0.05);
      if (!extracted) {
        onToastRef.current?.('Could not convert the selected 2D object to 3D');
        return;
      }
      eng.objectCounter += 1;
      const matCfg: Material3DConfig = {
        ...MATERIAL_PRESETS.satin_plastic.config,
        color: extracted.color,
      };
      const mat = buildPhysicalMaterialFromConfig(matCfg, eng.isSoftwareGl, eng.maxAnisotropy);
      mat.wireframe = wireOverlay;
      const mesh = new THREE.Mesh(extracted.geometry.clone(), mat);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.name = `${extracted.name} 3D`;
      mesh.userData.studioId = `obj3d_extrude_${Date.now().toString(36)}`;
      mesh.userData.kind = '2d_extrude';
      mesh.userData.baseGeometry = extracted.geometry;
      mesh.userData.modifiers = [];
      mesh.userData.materialConfig = matCfg;

      placeObjectOnGround(mesh);
      eng.userRoot.add(mesh);
      selectSceneObject(mesh);
      onToastRef.current?.(`Extruded 2D object "${extracted.name}" to 3D`);
    }, [active2DObject, selectSceneObject, wireOverlay]);

    const setCameraPreset = useCallback(
      (preset: Camera3DPreset | 'focus') => {
        const eng = engineRef.current;
        if (!eng) return;

        const target = new THREE.Vector3(0, 0.7, 0);
        let dist = 5.8;

        if (preset === 'focus' && eng.selectedObj) {
          _box3.setFromObject(eng.selectedObj);
          if (!_box3.isEmpty()) {
            _box3.getCenter(_centerVec);
            _box3.getSize(_sizeVec);
            target.copy(_centerVec);
            dist = Math.max(2.6, Math.max(_sizeVec.x, _sizeVec.y, _sizeVec.z) * 2.4);
          }
          // Preserve current viewing direction while smoothly framing the selected object
          const dir = eng.camera.position.clone().sub(eng.orbit.target);
          if (dir.lengthSq() < 1e-4) dir.set(0.65, 0.45, 0.72);
          dir.normalize();
          eng.animateCameraTo(target.clone().addScaledVector(dir, dist), target);
          setActiveViewSynced('focus');
          return;
        }

        const iso = dist * 0.68;
        const isoY = dist * 0.56;
        const normalized: ActiveViewLabel = preset === 'iso' ? 'se_iso' : preset;

        switch (normalized) {
          case 'front':
            eng.animateCameraTo(new THREE.Vector3(0, target.y, dist), target);
            break;
          case 'back':
            eng.animateCameraTo(new THREE.Vector3(0, target.y, -dist), target);
            break;
          case 'left':
            eng.animateCameraTo(new THREE.Vector3(-dist, target.y, 0), target);
            break;
          case 'right':
            eng.animateCameraTo(new THREE.Vector3(dist, target.y, 0), target);
            break;
          case 'top':
            eng.animateCameraTo(new THREE.Vector3(0, target.y + dist * 1.15, 0.02), new THREE.Vector3(0, 0, 0));
            break;
          case 'bottom':
            eng.animateCameraTo(new THREE.Vector3(0, target.y - dist * 1.15, -0.02), new THREE.Vector3(0, 0, 0));
            break;
          case 'se_iso':
            eng.animateCameraTo(new THREE.Vector3(iso, target.y + isoY, iso), target);
            break;
          case 'sw_iso':
            eng.animateCameraTo(new THREE.Vector3(-iso, target.y + isoY, iso), target);
            break;
          case 'ne_iso':
            eng.animateCameraTo(new THREE.Vector3(iso, target.y + isoY, -iso), target);
            break;
          case 'nw_iso':
            eng.animateCameraTo(new THREE.Vector3(-iso, target.y + isoY, -iso), target);
            break;
          case 'persp':
          default:
            eng.animateCameraTo(new THREE.Vector3(3.8, 2.8, 4.4), target);
            break;
        }
        setActiveViewSynced(normalized);
      },
      [setActiveViewSynced]
    );

    // Initialize WebGL Scene once
    useEffect(() => {
      const container = mountRef.current;
      if (!container) return;

      const isSoftwareGl = detectSoftwareWebGL();
      let renderer: THREE.WebGLRenderer;
      try {
        renderer = new THREE.WebGLRenderer({
          antialias: !isSoftwareGl,
          powerPreference: 'high-performance',
          alpha: false,
        });
      } catch (err: any) {
        setWebglError(err?.message || 'WebGL2 is unavailable in this browser context.');
        return;
      }

      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.1;
      renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
      renderer.shadowMap.enabled = !isSoftwareGl;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;

      const initW = Math.max(container.clientWidth, 640);
      const initH = Math.max(container.clientHeight, 420);
      renderer.setSize(initW, initH);
      renderer.domElement.style.display = 'block';
      renderer.domElement.style.width = '100%';
      renderer.domElement.style.height = '100%';
      container.innerHTML = '';
      container.appendChild(renderer.domElement);

      const scene = new THREE.Scene();
      const bgHex = isDarkRef.current ? 0x1e222b : 0xe5e9f0;
      scene.background = new THREE.Color(bgHex);
      scene.fog = new THREE.Fog(bgHex, 16, 44);

      const pmrem = new THREE.PMREMGenerator(renderer);
      const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
      scene.environment = envTex;
      pmrem.dispose();

      const aspect = initW / initH;
      const perspCamera = new THREE.PerspectiveCamera(42, aspect, 0.08, 120);
      perspCamera.position.set(3.8, 2.8, 4.4);

      const orthoFrustumH = 4.6;
      const orthoCamera = new THREE.OrthographicCamera(
        (-orthoFrustumH * aspect) / 2,
        (orthoFrustumH * aspect) / 2,
        orthoFrustumH / 2,
        -orthoFrustumH / 2,
        -80,
        120
      );
      orthoCamera.position.copy(perspCamera.position);

      const orbit = new OrbitControls(perspCamera, renderer.domElement);
      orbit.target.set(0, 0.7, 0);
      orbit.enableDamping = !isSoftwareGl;
      orbit.dampingFactor = 0.08;
      orbit.minDistance = 1.2;
      orbit.maxDistance = 40;
      // CAD / Blender Mouse Controls:
      // Scroll-wheel click (Middle) drag = Rotate/Orbit viewport (Shift+Middle = Pan)
      // Right-click drag = Pan viewport
      // Mouse wheel scroll = Zoom in/out
      // Left-drag on empty space = Window / Crossing Box Selection (Alt+Left-drag = Rotate fallback)
      orbit.mouseButtons = {
        LEFT: null as unknown as THREE.MOUSE,
        MIDDLE: THREE.MOUSE.ROTATE,
        RIGHT: THREE.MOUSE.PAN,
      };
      // Full polar range allows crisp Top & Bottom CAD views without getting stuck at horizon
      orbit.minPolarAngle = 0.002;
      orbit.maxPolarAngle = Math.PI - 0.002;
      orbit.update();

      const transform = new TransformControls(perspCamera, renderer.domElement);
      transform.setMode('translate');
      transform.setSize(0.85);
      const transformHelper = transform.getHelper();
      scene.add(transformHelper);

      // 3-Point Studio Lighting + Warm/Cool Contrast
      const hemiLight = new THREE.HemisphereLight(0xdbeafe, 0x334155, 0.8);
      scene.add(hemiLight);

      const keyLight = new THREE.DirectionalLight(0xfff4e6, 2.4);
      keyLight.position.set(5.5, 8.5, 5.0);
      keyLight.castShadow = !isSoftwareGl;
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.camera.near = 1;
      keyLight.shadow.camera.far = 26;
      keyLight.shadow.camera.left = -6;
      keyLight.shadow.camera.right = 6;
      keyLight.shadow.camera.top = 6;
      keyLight.shadow.camera.bottom = -6;
      keyLight.shadow.bias = -0.0005;
      keyLight.shadow.normalBias = 0.02;
      scene.add(keyLight);

      const rimLight = new THREE.DirectionalLight(0x93c5fd, 1.15);
      rimLight.position.set(-5.5, 4.5, -6.0);
      scene.add(rimLight);

      let rectLight: THREE.RectAreaLight | null = null;
      if (!isSoftwareGl) {
        RectAreaLightUniformsLib.init();
        rectLight = new THREE.RectAreaLight(0xffffff, 2.2, 5, 3);
        rectLight.position.set(-3.5, 5.2, 3.2);
        rectLight.lookAt(0, 0.8, 0);
        scene.add(rectLight);
      }

      // Ground Grid + World Axes + Shadow Receiver + Contact Shadow Plane
      const grid = new THREE.GridHelper(16, 16, 0x64748b, 0x3f4756);
      (grid.material as THREE.Material).polygonOffset = true;
      (grid.material as THREE.Material).polygonOffsetFactor = -1;
      (grid.material as THREE.Material).polygonOffsetUnits = -1;
      scene.add(grid);

      const axes = new THREE.AxesHelper(2.4);
      axes.position.y = 0.004;
      scene.add(axes);

      const shadowFloorGeo = new THREE.PlaneGeometry(18, 18);
      shadowFloorGeo.rotateX(-Math.PI / 2);
      const shadowFloorMat = new THREE.ShadowMaterial({ opacity: 0.28 });
      const shadowFloor = new THREE.Mesh(shadowFloorGeo, shadowFloorMat);
      shadowFloor.position.y = 0.001;
      shadowFloor.receiveShadow = true;
      scene.add(shadowFloor);

      const contactTex = createContactShadowTexture();
      const contactShadowGeo = new THREE.PlaneGeometry(5.6, 5.6);
      contactShadowGeo.rotateX(-Math.PI / 2);
      const contactShadowMat = new THREE.MeshBasicMaterial({
        map: contactTex,
        transparent: true,
        depthWrite: false,
        opacity: 0.45,
      });
      const contactPlane = new THREE.Mesh(contactShadowGeo, contactShadowMat);
      contactPlane.position.y = 0.002;
      scene.add(contactPlane);

      const userRoot = new THREE.Group();
      userRoot.name = 'SceneObjects';
      scene.add(userRoot);

      const selectionHelpers = new THREE.Group();
      selectionHelpers.name = 'SelectionHelpers';
      scene.add(selectionHelpers);

      const faceHighlightGroup = new THREE.Group();
      faceHighlightGroup.name = 'FaceHighlightGroup';
      scene.add(faceHighlightGroup);

      const selectedFaceFillMat = new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        opacity: 0.2,
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      });
      const selectedFaceWireMat = new THREE.MeshBasicMaterial({
        color: 0xbae6fd,
        wireframe: true,
        opacity: 0.55,
        transparent: true,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -3,
        polygonOffsetUnits: -3,
      });
      const hoverFaceFillMat = new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        opacity: 0.14,
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      });

      const selectedFaceMesh = new THREE.Mesh(new THREE.BufferGeometry(), selectedFaceFillMat);
      selectedFaceMesh.raycast = () => {};
      selectedFaceMesh.renderOrder = 10;
      const selectedFaceWireMesh = new THREE.Mesh(new THREE.BufferGeometry(), selectedFaceWireMat);
      selectedFaceWireMesh.raycast = () => {};
      selectedFaceWireMesh.renderOrder = 11;
      const hoverFaceMesh = new THREE.Mesh(new THREE.BufferGeometry(), hoverFaceFillMat);
      hoverFaceMesh.raycast = () => {};
      hoverFaceMesh.renderOrder = 9;
      faceHighlightGroup.add(hoverFaceMesh, selectedFaceMesh, selectedFaceWireMesh);

      const syncFaceHighlights = () => {
        const sel = selectedFaceRef.current;
        selectedFaceMesh.geometry?.dispose();
        selectedFaceWireMesh.geometry?.dispose();
        if (sel && sel.mesh.parent && sel.triIndices.length > 0) {
          const geo = buildFaceHighlightGeometry(sel.mesh, sel.triIndices);
          if (geo) {
            selectedFaceMesh.geometry = geo;
            selectedFaceWireMesh.geometry = geo.clone();
            selectedFaceMesh.visible = true;
            selectedFaceWireMesh.visible = true;
          } else {
            selectedFaceMesh.geometry = new THREE.BufferGeometry();
            selectedFaceWireMesh.geometry = new THREE.BufferGeometry();
            selectedFaceMesh.visible = false;
            selectedFaceWireMesh.visible = false;
          }
        } else {
          selectedFaceMesh.geometry = new THREE.BufferGeometry();
          selectedFaceWireMesh.geometry = new THREE.BufferGeometry();
          selectedFaceMesh.visible = false;
          selectedFaceWireMesh.visible = false;
        }

        const hov = hoverFaceRef.current;
        hoverFaceMesh.geometry?.dispose();
        if (hov && hov.mesh.parent && hov.triIndices.length > 0) {
          const hgeo = buildFaceHighlightGeometry(hov.mesh, hov.triIndices);
          if (hgeo) {
            hoverFaceMesh.geometry = hgeo;
            hoverFaceMesh.visible = true;
          } else {
            hoverFaceMesh.geometry = new THREE.BufferGeometry();
            hoverFaceMesh.visible = false;
          }
        } else {
          hoverFaceMesh.geometry = new THREE.BufferGeometry();
          hoverFaceMesh.visible = false;
        }
      };

      const clearSelectionHelpers = () => {
        while (selectionHelpers.children.length > 0) {
          const helper = selectionHelpers.children[0] as THREE.BoxHelper;
          selectionHelpers.remove(helper);
          helper.geometry?.dispose();
          if (Array.isArray(helper.material)) helper.material.forEach((m) => m.dispose());
          else helper.material?.dispose();
        }
      };

      const syncSelectionHelpers = () => {
        clearSelectionHelpers();
        const eng = engineRef.current;
        if (!eng || eng.selectedObjs.length < 2) return;
        for (const obj of eng.selectedObjs) {
          const box = new THREE.BoxHelper(obj, 0x38bdf8);
          box.raycast = () => {};
          selectionHelpers.add(box);
        }
      };

      // Coalesced On-Demand Renderer with Software WebGL pacing
      let frameId = 0;
      let renderBusy = false;
      let renderDirty = false;
      let cameraAnimating = false;
      let lastAnimTime = performance.now();

      const afterDraw = (cb: () => void) => {
        const gl = renderer.getContext() as WebGL2RenderingContext;
        if (!gl || typeof gl.fenceSync !== 'function') {
          frameId = window.setTimeout(cb, 80);
          return;
        }
        const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl.flush();
        const poll = () => {
          const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
          if (state === gl.UNSIGNALED) {
            frameId = window.setTimeout(poll, 5);
          } else {
            if (sync) gl.deleteSync(sync);
            frameId = window.setTimeout(cb, 80);
          }
        };
        frameId = window.setTimeout(poll, 5);
      };

      const requestRender = () => {
        if (renderBusy) {
          renderDirty = true;
          return;
        }
        renderBusy = true;
        frameId = requestAnimationFrame(() => {
          renderDirty = false;
          const now = performance.now();
          const dt = Math.min(0.05, (now - lastAnimTime) / 1000);
          lastAnimTime = now;

          const activeCam = engineRef.current ? engineRef.current.camera : perspCamera;
          if (cameraAnimating) {
            activeCam.position.x = THREE.MathUtils.damp(activeCam.position.x, _camPosGoal.x, 8, dt);
            activeCam.position.y = THREE.MathUtils.damp(activeCam.position.y, _camPosGoal.y, 8, dt);
            activeCam.position.z = THREE.MathUtils.damp(activeCam.position.z, _camPosGoal.z, 8, dt);
            orbit.target.x = THREE.MathUtils.damp(orbit.target.x, _camTargetGoal.x, 8, dt);
            orbit.target.y = THREE.MathUtils.damp(orbit.target.y, _camTargetGoal.y, 8, dt);
            orbit.target.z = THREE.MathUtils.damp(orbit.target.z, _camTargetGoal.z, 8, dt);

            const posDist = activeCam.position.distanceTo(_camPosGoal);
            const tgtDist = orbit.target.distanceTo(_camTargetGoal);
            if (posDist < 0.01 && tgtDist < 0.01) {
              activeCam.position.copy(_camPosGoal);
              orbit.target.copy(_camTargetGoal);
              cameraAnimating = false;
            } else {
              renderDirty = true;
            }
          }

          orbit.update();
          renderer.render(scene, activeCam);
          const done = () => {
            renderBusy = false;
            if (renderDirty) requestRender();
          };
          if (isSoftwareGl) afterDraw(done);
          else done();
        });
      };

      const animateCameraTo = (pos: THREE.Vector3, target: THREE.Vector3) => {
        const activeCam = engineRef.current ? engineRef.current.camera : perspCamera;
        _camPosGoal.copy(pos);
        _camTargetGoal.copy(target);
        if (isSoftwareGl) {
          activeCam.position.copy(pos);
          orbit.target.copy(target);
          cameraAnimating = false;
        } else {
          lastAnimTime = performance.now();
          cameraAnimating = true;
        }
        requestRender();
      };

      const maxAnisotropy = renderer.capabilities.getMaxAnisotropy();
      engineRef.current = {
        scene,
        camera: perspCamera,
        perspCamera,
        orthoCamera,
        renderer,
        orbit,
        transform,
        userRoot,
        selectionHelpers,
        faceHighlightGroup,
        grid,
        axes,
        contactShadowMat,
        isSoftwareGl,
        maxAnisotropy,
        requestRender,
        animateCameraTo,
        selectedObj: null,
        selectedObjs: [],
        syncSelectionHelpers,
        syncFaceHighlights,
        objectCounter: 0,
      };

      // Pre-warm shaders when hardware GPU is active
      if (!isSoftwareGl) {
        renderer.compile(scene, perspCamera);
      }

      // Starter 3D scene: Precision Cube + Sculpted Gear Assembly showcase
      const starterCubeGeo = createBaseGeometryForPrimitive('cube');
      const starterCubeMatCfg = { ...MATERIAL_PRESETS.satin_plastic.config };
      const starterCube = new THREE.Mesh(
        starterCubeGeo.clone(),
        buildPhysicalMaterialFromConfig(starterCubeMatCfg, isSoftwareGl, maxAnisotropy)
      );
      starterCube.castShadow = true;
      starterCube.receiveShadow = true;
      starterCube.name = 'Cube 1';
      starterCube.userData.studioId = 'obj3d_starter_cube';
      starterCube.userData.kind = 'cube';
      starterCube.userData.baseGeometry = starterCubeGeo;
      starterCube.userData.modifiers = [];
      starterCube.userData.materialConfig = starterCubeMatCfg;
      starterCube.position.set(-1.1, 0, 0);
      placeObjectOnGround(starterCube);

      const starterGear = buildCompositeAssemblyGroup('gear_assembly', (role) => {
        const cfg =
          role === 'primary'
            ? { ...MATERIAL_PRESETS.gold_24k.config }
            : role === 'secondary'
            ? { ...MATERIAL_PRESETS.matte_clay.config, color: '#334155' }
            : { ...MATERIAL_PRESETS.brushed_aluminum.config };
        return buildPhysicalMaterialFromConfig(cfg, isSoftwareGl, maxAnisotropy);
      });
      starterGear.traverse((child) => {
        if (child instanceof THREE.Mesh && child.geometry) {
          child.userData.baseGeometry = child.geometry.clone();
        }
      });
      starterGear.name = 'Gear Assembly 1';
      starterGear.userData.studioId = 'obj3d_starter_gear';
      starterGear.userData.kind = 'gear_assembly';
      starterGear.userData.modifiers = [];
      starterGear.userData.materialConfig = { ...MATERIAL_PRESETS.gold_24k.config };
      starterGear.position.set(1.15, 0, 0);
      placeObjectOnGround(starterGear);

      userRoot.add(starterCube, starterGear);
      engineRef.current.objectCounter = 2;
      engineRef.current.selectedObj = starterCube;
      engineRef.current.selectedObjs = [starterCube];
      transform.attach(starterCube);
      syncSelectionHelpers();
      syncSceneSummary();

      // Orbit & Transform events
      const handleOrbitChange = () => requestRender();
      const handleOrbitStart = () => {
        cameraAnimating = false;
        setActiveViewSynced('custom');
      };
      orbit.addEventListener('change', handleOrbitChange);
      orbit.addEventListener('start', handleOrbitStart);

      let isDraggingGizmo = false;
      const handleDraggingChanged = (event: any) => {
        isDraggingGizmo = Boolean(event.value);
        orbit.enabled = !isDraggingGizmo;
        const eng = engineRef.current;
        if (isDraggingGizmo && eng?.selectedObj) {
          _dragPrevPos.copy(eng.selectedObj.position);
        }
      };
      const handleTransformChange = () => {
        const eng = engineRef.current;
        if (eng && eng.selectedObjs.length > 1) {
          for (const h of selectionHelpers.children) {
            (h as THREE.BoxHelper).update();
          }
        }
        if (selectedFaceRef.current) {
          syncFaceHighlights();
        }
        requestRender();
      };
      const handleObjectChange = () => {
        const eng = engineRef.current;
        if (isDraggingGizmo && eng?.selectedObj && eng.selectedObjs.length > 1 && transform.getMode() === 'translate') {
          _dragDeltaPos.copy(eng.selectedObj.position).sub(_dragPrevPos);
          if (_dragDeltaPos.lengthSq() > 0) {
            for (const other of eng.selectedObjs) {
              if (other !== eng.selectedObj) {
                other.position.add(_dragDeltaPos);
              }
            }
            _dragPrevPos.copy(eng.selectedObj.position);
            for (const h of selectionHelpers.children) {
              (h as THREE.BoxHelper).update();
            }
          }
        }
        syncSceneSummary();
      };
      transform.addEventListener('dragging-changed', handleDraggingChanged);
      transform.addEventListener('change', handleTransformChange);
      transform.addEventListener('objectChange', handleObjectChange);

      // Capture-phase mouse routing so:
      //  - Middle-click (scroll button) drag = Orbit Rotate (Shift+Middle = Pan)
      //  - Alt + Left-click drag = Orbit Rotate fallback (laptop/trackpad friendly)
      //  - Left-click / drag = Single Select or Window (blue solid) / Crossing (green dashed) Box Select
      const raycaster = new THREE.Raycaster();
      const pointerNdc = new THREE.Vector2();
      let boxCandidate = false;
      let boxActive = false;
      let boxStartX = 0;
      let boxStartY = 0;
      let boxCurX = 0;
      let boxCurY = 0;
      let boxShift = false;
      let altOrbitActive = false;

      const updateMarqueeVisual = (show: boolean, x0 = 0, y0 = 0, x1 = 0, y1 = 0) => {
        const el = marqueeRef.current;
        if (!el) return;
        if (!show) {
          el.style.display = 'none';
          return;
        }
        const rect = renderer.domElement.getBoundingClientRect();
        const left = Math.min(x0, x1) - rect.left;
        const top = Math.min(y0, y1) - rect.top;
        const width = Math.abs(x1 - x0);
        const height = Math.abs(y1 - y0);
        const isCrossing = x1 < x0;
        el.style.display = 'block';
        el.style.left = `${left}px`;
        el.style.top = `${top}px`;
        el.style.width = `${width}px`;
        el.style.height = `${height}px`;
        el.style.borderStyle = isCrossing ? 'dashed' : 'solid';
        el.style.borderColor = isCrossing ? '#22c55e' : '#38bdf8';
        el.style.backgroundColor = isCrossing
          ? 'rgba(34, 197, 94, 0.16)'
          : 'rgba(14, 165, 233, 0.16)';
      };

      const onPointerDownCapture = (e: PointerEvent) => {
        if (e.button === 1) {
          // Scroll-wheel button: prevent browser auto-scroll icon; OrbitControls natively maps Middle-drag=Rotate and Shift+Middle-drag=Pan
          e.preventDefault();
          orbit.mouseButtons.MIDDLE = THREE.MOUSE.ROTATE;
          orbit.mouseButtons.LEFT = null as unknown as THREE.MOUSE;
          altOrbitActive = false;
          boxCandidate = false;
          return;
        }
        if (e.button === 0 && e.altKey) {
          orbit.mouseButtons.LEFT = THREE.MOUSE.ROTATE;
          altOrbitActive = true;
          boxCandidate = false;
          return;
        }
        orbit.mouseButtons.LEFT = null as unknown as THREE.MOUSE;
        altOrbitActive = false;
      };

      const onPointerDown = (e: PointerEvent) => {
        if (e.button !== 0 || e.altKey) return;
        if (isDraggingGizmo || (transform as any).axis !== null) return;
        boxCandidate = true;
        boxActive = false;
        boxStartX = e.clientX;
        boxStartY = e.clientY;
        boxCurX = e.clientX;
        boxCurY = e.clientY;
        boxShift = e.shiftKey;
      };

      let lastHoverRaycast = 0;

      const onPointerMoveWindow = (e: PointerEvent) => {
        // Subtle face hover highlight when in Face Mode and not dragging marquee/orbit
        if (
          selectionLevelRef.current === 'face' &&
          !boxActive &&
          !isDraggingGizmo &&
          !altOrbitActive &&
          e.buttons === 0
        ) {
          const now = performance.now();
          if (now - lastHoverRaycast > 32) {
            lastHoverRaycast = now;
            const eng = engineRef.current;
            const rect = renderer.domElement.getBoundingClientRect();
            const inside =
              e.clientX >= rect.left &&
              e.clientX <= rect.right &&
              e.clientY >= rect.top &&
              e.clientY <= rect.bottom;
            if (eng && inside) {
              pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
              pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
              raycaster.setFromCamera(pointerNdc, eng.camera);
              const hits = raycaster.intersectObjects(userRoot.children, true);
              const hit = hits.find((h) => h.object instanceof THREE.Mesh && typeof h.faceIndex === 'number');
              if (hit && hit.object instanceof THREE.Mesh && typeof hit.faceIndex === 'number') {
                const detected = detectLogicalFace(hit.object, hit.faceIndex);
                if (detected) {
                  hoverFaceRef.current = { mesh: hit.object, triIndices: detected.triIndices };
                } else {
                  hoverFaceRef.current = null;
                }
              } else {
                hoverFaceRef.current = null;
              }
              syncFaceHighlights();
              requestRender();
            } else if (hoverFaceRef.current) {
              hoverFaceRef.current = null;
              syncFaceHighlights();
              requestRender();
            }
          }
        }

        if (!boxCandidate) return;
        if (isDraggingGizmo || (transform as any).axis !== null) {
          boxCandidate = false;
          boxActive = false;
          updateMarqueeVisual(false);
          return;
        }
        if (selectionLevelRef.current === 'face') {
          return;
        }
        boxCurX = e.clientX;
        boxCurY = e.clientY;
        if (!boxActive && Math.hypot(boxCurX - boxStartX, boxCurY - boxStartY) > 5) {
          boxActive = true;
        }
        if (boxActive) {
          updateMarqueeVisual(true, boxStartX, boxStartY, boxCurX, boxCurY);
        }
      };

      const onPointerUpWindow = (e: PointerEvent) => {
        if (altOrbitActive && e.button === 0) {
          orbit.mouseButtons.LEFT = null as unknown as THREE.MOUSE;
          altOrbitActive = false;
        }
        if (!boxCandidate) return;
        const wasBox = boxActive;
        const sx = boxStartX;
        const sy = boxStartY;
        const ex = e.clientX;
        const ey = e.clientY;
        const addMode = boxShift || e.shiftKey;
        boxCandidate = false;
        boxActive = false;
        updateMarqueeVisual(false);

        const eng = engineRef.current;
        if (!eng || isDraggingGizmo) return;

        const rect = renderer.domElement.getBoundingClientRect();
        const activeCam = eng.camera;

        if (wasBox) {
          // Window Selection (left→right): all 8 Box3 corners must be strictly inside rectangle
          // Crossing Selection (right→left): projected Box3 bounds must touch/overlap rectangle
          const minX = Math.min(sx, ex);
          const maxX = Math.max(sx, ex);
          const minY = Math.min(sy, ey);
          const maxY = Math.max(sy, ey);
          const isCrossing = ex < sx;

          const matched: THREE.Object3D[] = [];
          activeCam.updateMatrixWorld();

          for (const obj of userRoot.children) {
            if (!obj.visible) continue;
            _box3.setFromObject(obj);
            if (_box3.isEmpty()) continue;

            const corners = [
              [_box3.min.x, _box3.min.y, _box3.min.z],
              [_box3.min.x, _box3.min.y, _box3.max.z],
              [_box3.min.x, _box3.max.y, _box3.min.z],
              [_box3.min.x, _box3.max.y, _box3.max.z],
              [_box3.max.x, _box3.min.y, _box3.min.z],
              [_box3.max.x, _box3.min.y, _box3.max.z],
              [_box3.max.x, _box3.max.y, _box3.min.z],
              [_box3.max.x, _box3.max.y, _box3.max.z],
            ];

            let allInside = true;
            let anyInFront = false;
            let pMinX = Infinity;
            let pMaxX = -Infinity;
            let pMinY = Infinity;
            let pMaxY = -Infinity;

            for (let i = 0; i < 8; i++) {
              _projCorner.set(corners[i][0], corners[i][1], corners[i][2]).project(activeCam);
              const inDepth = _projCorner.z >= -1 && _projCorner.z <= 1;
              if (!inDepth) {
                allInside = false;
                continue;
              }
              anyInFront = true;
              const px = rect.left + (_projCorner.x * 0.5 + 0.5) * rect.width;
              const py = rect.top + (-_projCorner.y * 0.5 + 0.5) * rect.height;
              if (px < pMinX) pMinX = px;
              if (px > pMaxX) pMaxX = px;
              if (py < pMinY) pMinY = py;
              if (py > pMaxY) pMaxY = py;
              if (px < minX || px > maxX || py < minY || py > maxY) {
                allInside = false;
              }
            }

            if (!anyInFront) continue;
            const overlaps = pMaxX >= minX && pMinX <= maxX && pMaxY >= minY && pMinY <= maxY;
            if (isCrossing ? overlaps : allInside) {
              matched.push(obj);
            }
          }

          let nextList: THREE.Object3D[];
          if (addMode) {
            const set = new Set<THREE.Object3D>(eng.selectedObjs);
            matched.forEach((m) => set.add(m));
            nextList = Array.from(set);
          } else {
            nextList = matched;
          }

          eng.selectedObjs = nextList;
          eng.selectedObj = nextList.length > 0 ? nextList[nextList.length - 1] : null;
          if (eng.selectedObj && transform.enabled) {
            transform.attach(eng.selectedObj);
          } else {
            transform.detach();
          }
          syncSelectionHelpers();
          syncSceneSummary();
          requestRender();
          if (nextList.length > 1) {
            onToastRef.current?.(
              `${isCrossing ? 'Crossing' : 'Window'} selected ${nextList.length} objects`
            );
          }
          return;
        }

        // Single Left-click Raycast Selection (Face Mode or Object Mode)
        pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
        raycaster.setFromCamera(pointerNdc, activeCam);
        const hits = raycaster.intersectObjects(userRoot.children, true);

        if (selectionLevelRef.current === 'face') {
          const hit = hits.find((h) => h.object instanceof THREE.Mesh && typeof h.faceIndex === 'number');
          if (hit && hit.object instanceof THREE.Mesh && typeof hit.faceIndex === 'number') {
            const hitMesh = hit.object;
            let rootObj: THREE.Object3D | null = hitMesh;
            while (rootObj && rootObj.parent && rootObj.parent !== userRoot) {
              rootObj = rootObj.parent;
            }
            if (rootObj && rootObj.parent === userRoot) {
              const detected = detectLogicalFace(hitMesh, hit.faceIndex);
              if (detected) {
                let nextTris = detected.triIndices;
                let nextLabel = detected.label;

                if (addMode && selectedFaceRef.current && selectedFaceRef.current.mesh === hitMesh) {
                  const prevSet = new Set(selectedFaceRef.current.triIndices);
                  const allAlreadyIn = detected.triIndices.every((t) => prevSet.has(t));
                  if (allAlreadyIn) {
                    detected.triIndices.forEach((t) => prevSet.delete(t));
                  } else {
                    detected.triIndices.forEach((t) => prevSet.add(t));
                  }
                  nextTris = Array.from(prevSet).sort((a, b) => a - b);
                  nextLabel =
                    nextTris.length === detected.triIndices.length
                      ? detected.label
                      : `${nextTris.length} tris selected`;
                }

                if (nextTris.length === 0) {
                  selectedFaceRef.current = null;
                  setSelectedFaceLabel(null);
                  setSelectedFaceCount(0);
                  setSelectedFaceMaterialConfig(null);
                } else {
                  selectedFaceRef.current = {
                    mesh: hitMesh,
                    rootObj,
                    triIndices: nextTris,
                    label: nextLabel,
                  };
                  setSelectedFaceLabel(nextLabel);
                  setSelectedFaceCount(nextTris.length);
                  setSelectedFaceMaterialConfig(getMeshFaceMaterialConfig(hitMesh, nextTris));
                }

                eng.selectedObjs = [rootObj];
                eng.selectedObj = rootObj;
                transform.detach();
                syncSelectionHelpers();
                syncFaceHighlights();
                syncSceneSummary();
                requestRender();
              }
            }
          } else if (!addMode) {
            selectedFaceRef.current = null;
            setSelectedFaceLabel(null);
            setSelectedFaceCount(0);
            setSelectedFaceMaterialConfig(null);
            syncFaceHighlights();
            requestRender();
          }
          return;
        }

        if (hits.length > 0) {
          let target: THREE.Object3D | null = hits[0].object;
          while (target && target.parent && target.parent !== userRoot) {
            target = target.parent;
          }
          if (target && target.parent === userRoot) {
            if (addMode) {
              const idx = eng.selectedObjs.indexOf(target);
              if (idx >= 0) {
                eng.selectedObjs = eng.selectedObjs.filter((o) => o !== target);
              } else {
                eng.selectedObjs = [...eng.selectedObjs, target];
              }
              eng.selectedObj =
                eng.selectedObjs.length > 0 ? eng.selectedObjs[eng.selectedObjs.length - 1] : null;
            } else {
              eng.selectedObjs = [target];
              eng.selectedObj = target;
            }
            if (eng.selectedObj && transform.enabled && selectionLevelRef.current === 'object') {
              transform.attach(eng.selectedObj);
            } else {
              transform.detach();
            }
            syncSelectionHelpers();
            syncSceneSummary();
            requestRender();
          }
        } else if (!addMode) {
          eng.selectedObj = null;
          eng.selectedObjs = [];
          selectedFaceRef.current = null;
          setSelectedFaceLabel(null);
          setSelectedFaceCount(0);
          setSelectedFaceMaterialConfig(null);
          transform.detach();
          syncSelectionHelpers();
          syncFaceHighlights();
          syncSceneSummary();
          requestRender();
        }
      };

      const onAuxClick = (e: MouseEvent) => {
        if (e.button === 1) e.preventDefault();
      };

      renderer.domElement.addEventListener('pointerdown', onPointerDownCapture, { capture: true });
      renderer.domElement.addEventListener('pointerdown', onPointerDown);
      renderer.domElement.addEventListener('auxclick', onAuxClick);
      window.addEventListener('pointermove', onPointerMoveWindow);
      window.addEventListener('pointerup', onPointerUpWindow);

      const onContextLost = (e: Event) => {
        e.preventDefault();
        setWebglError('WebGL rendering context was interrupted.');
      };
      const onContextRestored = () => {
        setWebglError(null);
        requestRender();
      };
      renderer.domElement.addEventListener('webglcontextlost', onContextLost);
      renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);

      // Resize observer keeps both Perspective & Orthographic cameras synced whenever layout changes
      const ro = new ResizeObserver(() => {
        const w = container.clientWidth;
        const h = container.clientHeight;
        if (w <= 0 || h <= 0) return;
        const nextAspect = w / h;
        perspCamera.aspect = nextAspect;
        perspCamera.updateProjectionMatrix();

        const halfH = (orthoCamera.top - orthoCamera.bottom) / 2;
        orthoCamera.left = -halfH * nextAspect;
        orthoCamera.right = halfH * nextAspect;
        orthoCamera.updateProjectionMatrix();

        renderer.setSize(w, h);
        requestRender();
      });
      ro.observe(container);

      requestRender();

      return () => {
        cancelAnimationFrame(frameId);
        clearTimeout(frameId);
        ro.disconnect();
        orbit.removeEventListener('change', handleOrbitChange);
        orbit.removeEventListener('start', handleOrbitStart);
        orbit.dispose();
        transform.removeEventListener('dragging-changed', handleDraggingChanged);
        transform.removeEventListener('change', handleTransformChange);
        transform.removeEventListener('objectChange', handleObjectChange);
        transform.dispose();
        renderer.domElement.removeEventListener('pointerdown', onPointerDownCapture, { capture: true } as EventListenerOptions);
        renderer.domElement.removeEventListener('pointerdown', onPointerDown);
        renderer.domElement.removeEventListener('auxclick', onAuxClick);
        window.removeEventListener('pointermove', onPointerMoveWindow);
        window.removeEventListener('pointerup', onPointerUpWindow);
        renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
        renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);

        clearSelectionHelpers();
        selectedFaceMesh.geometry?.dispose();
        selectedFaceWireMesh.geometry?.dispose();
        hoverFaceMesh.geometry?.dispose();
        selectedFaceFillMat.dispose();
        selectedFaceWireMat.dispose();
        hoverFaceFillMat.dispose();
        disposeObjectResources(userRoot);
        shadowFloorGeo.dispose();
        shadowFloorMat.dispose();
        contactShadowGeo.dispose();
        contactShadowMat.dispose();
        contactTex?.dispose();
        envTex.dispose();
        disposeCachedProceduralTextures();
        axes.geometry.dispose();
        (axes.material as THREE.Material).dispose();
        renderer.dispose();
        engineRef.current = null;
      };
    }, [syncSceneSummary, setActiveViewSynced]);

    // Sync scene theme background when Light/Dark theme toggles
    useEffect(() => {
      const eng = engineRef.current;
      if (!eng) return;
      const bgHex = isDark ? 0x1e222b : 0xe5e9f0;
      eng.scene.background = new THREE.Color(bgHex);
      eng.scene.fog = new THREE.Fog(bgHex, 16, 44);
      eng.requestRender();
    }, [isDark]);

    // Sync resize + initial render when 3D Modeling tab becomes visible
    useEffect(() => {
      if (!visible) return;
      const eng = engineRef.current;
      const container = mountRef.current;
      if (!eng || !container) return;
      const w = container.clientWidth;
      const h = container.clientHeight;
      if (w > 0 && h > 0) {
        const nextAspect = w / h;
        eng.perspCamera.aspect = nextAspect;
        eng.perspCamera.updateProjectionMatrix();

        const halfH = (eng.orthoCamera.top - eng.orthoCamera.bottom) / 2;
        eng.orthoCamera.left = -halfH * nextAspect;
        eng.orthoCamera.right = halfH * nextAspect;
        eng.orthoCamera.updateProjectionMatrix();

        eng.renderer.setSize(w, h);
      }
      eng.requestRender();
    }, [visible]);

    // Sync TransformControls mode / space / snap / selectionLevel
    useEffect(() => {
      const eng = engineRef.current;
      if (!eng) return;
      if (selectionLevel === 'face') {
        eng.transform.enabled = false;
        eng.transform.detach();
      } else if (gizmoMode === 'select') {
        eng.transform.enabled = false;
        eng.transform.detach();
        hoverFaceRef.current = null;
      } else {
        eng.transform.enabled = true;
        eng.transform.setMode(gizmoMode);
        hoverFaceRef.current = null;
        if (eng.selectedObj) {
          eng.transform.attach(eng.selectedObj);
        }
      }
      eng.transform.setSpace(transformSpace);
      eng.transform.setTranslationSnap(snapEnabled ? 0.25 : null);
      eng.transform.setRotationSnap(snapEnabled ? THREE.MathUtils.degToRad(15) : null);
      eng.transform.setScaleSnap(snapEnabled ? 0.1 : null);
      eng.syncFaceHighlights();
      eng.requestRender();
    }, [gizmoMode, transformSpace, snapEnabled, selectionLevel]);

    // Sync global wireframe overlay toggle with visual shading mode
    useEffect(() => {
      setShadingMode((prev) => {
        if (wireOverlay) return 'wireframe';
        return prev === 'wireframe' ? 'shaded' : prev;
      });
    }, [wireOverlay]);

    // Sync Shaded / Wireframe / X-Ray visual style safely without mutating stored material configs
    useEffect(() => {
      const eng = engineRef.current;
      if (!eng) return;
      eng.userRoot.traverse((child) => {
        if (child instanceof THREE.Mesh && child.material) {
          const mats = Array.isArray(child.material) ? child.material : [child.material];
          const cfg: Material3DConfig | undefined = child.userData?.materialConfig;
          mats.forEach((m: any) => {
            if (!m.userData) m.userData = {};
            if (!m.userData.__origStyle) {
              m.userData.__origStyle = {
                opacity: typeof m.opacity === 'number' ? m.opacity : 1,
                transparent: Boolean(m.transparent),
                depthWrite: m.depthWrite !== undefined ? Boolean(m.depthWrite) : true,
              };
            }
            const baseOpacity = cfg ? cfg.opacity : m.userData.__origStyle.opacity;
            const baseTransparent = cfg ? cfg.opacity < 0.99 || cfg.transmission > 0 : m.userData.__origStyle.transparent;
            const baseDepthWrite = cfg ? cfg.opacity >= 0.99 && cfg.transmission <= 0 : m.userData.__origStyle.depthWrite;

            if (shadingMode === 'wireframe') {
              if ('wireframe' in m) m.wireframe = true;
              m.opacity = 1;
              m.transparent = false;
              m.depthWrite = true;
            } else if (shadingMode === 'xray') {
              if ('wireframe' in m) m.wireframe = false;
              m.opacity = Math.min(baseOpacity, 0.34);
              m.transparent = true;
              m.depthWrite = false;
            } else {
              if ('wireframe' in m) m.wireframe = false;
              m.opacity = baseOpacity;
              m.transparent = baseTransparent;
              m.depthWrite = baseDepthWrite;
            }
            m.needsUpdate = true;
          });
        }
      });
      eng.requestRender();
    }, [shadingMode]);

    // Sync Perspective <-> Orthographic projection seamlessly preserving screen framing
    const handleChangeProjection = useCallback((nextMode: ProjectionMode) => {
      const eng = engineRef.current;
      if (!eng) {
        setProjection(nextMode);
        return;
      }
      const container = mountRef.current;
      const w = container?.clientWidth || 1;
      const h = container?.clientHeight || 1;
      const aspect = Math.max(0.1, w / Math.max(1, h));
      const { perspCamera, orthoCamera, orbit, transform } = eng;
      const target = orbit.target.clone();
      const fovRad = THREE.MathUtils.degToRad(perspCamera.fov * 0.5);

      if (nextMode === 'orthographic' && eng.camera === perspCamera) {
        const dist = Math.max(0.5, perspCamera.position.distanceTo(target));
        const frustumH = 2 * dist * Math.tan(fovRad);
        const frustumW = frustumH * aspect;
        orthoCamera.left = -frustumW / 2;
        orthoCamera.right = frustumW / 2;
        orthoCamera.top = frustumH / 2;
        orthoCamera.bottom = -frustumH / 2;
        orthoCamera.zoom = 1;
        orthoCamera.position.copy(perspCamera.position);
        orthoCamera.up.copy(perspCamera.up);
        orthoCamera.lookAt(target);
        orthoCamera.updateProjectionMatrix();

        eng.camera = orthoCamera;
        orbit.object = orthoCamera;
        transform.camera = orthoCamera;
        orbit.update();
      } else if (nextMode === 'perspective' && eng.camera === orthoCamera) {
        const frustumH = (orthoCamera.top - orthoCamera.bottom) / Math.max(0.05, orthoCamera.zoom);
        const dist = THREE.MathUtils.clamp(frustumH / (2 * Math.tan(fovRad)), 1.2, 40);
        const dir = orthoCamera.position.clone().sub(target);
        if (dir.lengthSq() < 1e-4) dir.set(0.65, 0.45, 0.72);
        dir.normalize();
        perspCamera.aspect = aspect;
        perspCamera.position.copy(target).addScaledVector(dir, dist);
        perspCamera.up.copy(orthoCamera.up);
        perspCamera.lookAt(target);
        perspCamera.updateProjectionMatrix();

        eng.camera = perspCamera;
        orbit.object = perspCamera;
        transform.camera = perspCamera;
        orbit.update();
      }

      setProjection(nextMode);
      eng.requestRender();
    }, []);

    // Sync ground grid & world axes visibility
    useEffect(() => {
      const eng = engineRef.current;
      if (!eng) return;
      eng.grid.visible = showGrid;
      eng.axes.visible = showAxes;
      eng.requestRender();
    }, [showGrid, showAxes]);

    // Keyboard shortcuts inside 3D Modeling tab (Q/G/R/S gizmos, Del, F Fit, H Home, Numpad views)
    useEffect(() => {
      if (!visible) return;
      const onKeyDown = (e: KeyboardEvent) => {
        const tag = (e.target as HTMLElement)?.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
        const k = e.key.toLowerCase();
        if (k === 'g') {
          setGizmoMode('translate');
        } else if (k === 'r') {
          setGizmoMode('rotate');
        } else if (k === 's' && !e.ctrlKey && !e.metaKey) {
          setGizmoMode('scale');
        } else if (k === 'q') {
          setGizmoMode('select');
        } else if (k === 'f' && !e.ctrlKey && !e.metaKey) {
          setCameraPreset('focus');
        } else if (k === 'h' && !e.ctrlKey && !e.metaKey) {
          setCameraPreset('se_iso');
        } else if (e.code === 'Numpad7') {
          e.preventDefault();
          setCameraPreset(e.ctrlKey ? 'bottom' : 'top');
        } else if (e.code === 'Numpad1') {
          e.preventDefault();
          setCameraPreset(e.ctrlKey ? 'back' : 'front');
        } else if (e.code === 'Numpad3') {
          e.preventDefault();
          setCameraPreset(e.ctrlKey ? 'left' : 'right');
        } else if (e.code === 'Numpad5') {
          e.preventDefault();
          handleChangeProjection(projection === 'perspective' ? 'orthographic' : 'perspective');
        } else if (e.key === 'Tab') {
          e.preventDefault();
          setSelectionLevel((lvl) => {
            const next = lvl === 'object' ? 'face' : 'object';
            onToastRef.current?.(
              next === 'face'
                ? 'Face Mode: click any face to apply material'
                : 'Object Mode'
            );
            return next;
          });
        } else if (e.key === 'Escape' && selectionLevelRef.current === 'face') {
          if (selectedFaceRef.current) {
            clearFaceSelectionInternal();
          } else {
            setSelectionLevel('object');
          }
        } else if (e.key === 'Delete' || e.key === 'Backspace') {
          const eng = engineRef.current;
          const targets = eng?.selectedObjs.length ? [...eng.selectedObjs] : eng?.selectedObj ? [eng.selectedObj] : [];
          if (eng && targets.length > 0) {
            eng.transform.detach();
            for (const target of targets) {
              eng.userRoot.remove(target);
              disposeObjectResources(target);
            }
            const fallback = eng.userRoot.children[0] || null;
            eng.selectedObj = fallback;
            eng.selectedObjs = fallback ? [fallback] : [];
            if (fallback && gizmoMode !== 'select') {
              eng.transform.attach(fallback);
            }
            eng.syncSelectionHelpers();
            syncSceneSummary();
            eng.requestRender();
          }
        }
      };
      window.addEventListener('keydown', onKeyDown);
      return () => window.removeEventListener('keydown', onKeyDown);
    }, [visible, gizmoMode, projection, syncSceneSummary, setCameraPreset, handleChangeProjection]);

    const addModifierToSelected = useCallback(
      (type: ModifierType) => {
        const eng = engineRef.current;
        if (!eng?.selectedObj) {
          onToastRef.current?.('Select a 3D object first to add a modifier');
          return;
        }
        const cur: ModifierItem[] = Array.isArray(eng.selectedObj.userData.modifiers)
          ? eng.selectedObj.userData.modifiers
          : [];
        const nextMod = createDefaultModifier(type);
        rebuildObjectWithModifiers(eng.selectedObj, [...cur, nextMod]);
        onToastRef.current?.(`Added ${MODIFIER_CATALOG.find((m) => m.type === type)?.label || type} modifier`);
      },
      [rebuildObjectWithModifiers]
    );

    const applyPresetToSelected = useCallback(
      (presetId: MaterialPresetId) => {
        const eng = engineRef.current;
        const preset = MATERIAL_PRESETS[presetId];
        if (!preset) return;

        if (selectedFaceRef.current) {
          const faceLabel = selectedFaceRef.current.label;
          if (applyMaterialConfigToSelectedFace({ ...preset.config })) {
            onToastRef.current?.(`Applied ${preset.label} to ${faceLabel}`);
            return;
          }
        }

        if (!eng?.selectedObj) {
          onToastRef.current?.('Select a 3D object or face first to apply a material');
          return;
        }
        applyMaterialConfigToObject(eng.selectedObj, { ...preset.config });
        onToastRef.current?.(`Applied ${preset.label} material`);
      },
      [applyMaterialConfigToObject, applyMaterialConfigToSelectedFace]
    );

    const handleDuplicateSelected = () => {
      const eng = engineRef.current;
      const sources = eng?.selectedObjs.length ? [...eng.selectedObjs] : eng?.selectedObj ? [eng.selectedObj] : [];
      if (!eng || sources.length === 0) return;

      const clones: THREE.Object3D[] = [];
      for (const src of sources) {
        eng.objectCounter += 1;
        const clone = src.clone();
        clone.name = `${src.name} Copy`;
        clone.userData.studioId = `obj3d_copy_${Date.now().toString(36)}_${eng.objectCounter}`;
        clone.userData.kind = src.userData.kind;
        clone.userData.modifiers = Array.isArray(src.userData.modifiers)
          ? src.userData.modifiers.map((m: ModifierItem) => ({ ...m }))
          : [];
        clone.userData.materialConfig = src.userData.materialConfig
          ? { ...src.userData.materialConfig }
          : { ...DEFAULT_MATERIAL_CONFIG };

        // Clone geometries, per-face slot maps & materials independently so edits don't mutate original
        clone.traverse((child) => {
          if (child instanceof THREE.Mesh) {
            if (child.geometry) child.geometry = child.geometry.clone();
            if (child.material) {
              child.material = Array.isArray(child.material)
                ? child.material.map((m) => m.clone())
                : child.material.clone();
            }
            if (child.userData.baseGeometry) {
              child.userData.baseGeometry = (child.userData.baseGeometry as THREE.BufferGeometry).clone();
            }
            if (Array.isArray(child.userData.faceMaterialSlots)) {
              child.userData.faceMaterialSlots = child.userData.faceMaterialSlots.map(
                (c: Material3DConfig) => ({ ...c })
              );
            }
            if (child.userData.triangleSlots instanceof Uint16Array) {
              child.userData.triangleSlots = new Uint16Array(child.userData.triangleSlots);
            }
          }
        });
        if (src instanceof THREE.Mesh && src.userData.baseGeometry) {
          clone.userData.baseGeometry = (src.userData.baseGeometry as THREE.BufferGeometry).clone();
        }
        clone.position.x += 1.5;
        eng.userRoot.add(clone);
        clones.push(clone);
      }

      eng.selectedObjs = clones;
      eng.selectedObj = clones[clones.length - 1] || null;
      if (eng.selectedObj && gizmoMode !== 'select') {
        eng.transform.attach(eng.selectedObj);
      } else {
        eng.transform.detach();
      }
      eng.syncSelectionHelpers();
      syncSceneSummary();
      eng.requestRender();
      onToastRef.current?.(
        clones.length > 1 ? `Duplicated ${clones.length} objects` : `Duplicated ${sources[0].name}`
      );
    };

    const handleDeleteSelected = () => {
      const eng = engineRef.current;
      const targets = eng?.selectedObjs.length ? [...eng.selectedObjs] : eng?.selectedObj ? [eng.selectedObj] : [];
      if (!eng || targets.length === 0) return;
      const removedLabel = targets.length > 1 ? `${targets.length} objects` : targets[0].name;
      eng.transform.detach();
      for (const target of targets) {
        eng.userRoot.remove(target);
        disposeObjectResources(target);
      }
      const fallback = eng.userRoot.children[0] || null;
      eng.selectedObj = fallback;
      eng.selectedObjs = fallback ? [fallback] : [];
      if (fallback && gizmoMode !== 'select') {
        eng.transform.attach(fallback);
      }
      eng.syncSelectionHelpers();
      syncSceneSummary();
      eng.requestRender();
      onToastRef.current?.(`Deleted ${removedLabel}`);
    };

    const handleUpdateTransformNumeric = (
      kind: 'pos' | 'rot' | 'scale',
      axisIdx: 0 | 1 | 2,
      val: number
    ) => {
      const eng = engineRef.current;
      if (!eng?.selectedObj || !Number.isFinite(val)) return;
      const obj = eng.selectedObj;
      if (kind === 'pos') {
        const next = [obj.position.x, obj.position.y, obj.position.z];
        next[axisIdx] = val;
        obj.position.set(next[0], next[1], next[2]);
      } else if (kind === 'rot') {
        const next = [obj.rotation.x, obj.rotation.y, obj.rotation.z];
        next[axisIdx] = THREE.MathUtils.degToRad(val);
        obj.rotation.set(next[0], next[1], next[2]);
      } else {
        const clamped = Math.max(0.05, val);
        const next = [obj.scale.x, obj.scale.y, obj.scale.z];
        next[axisIdx] = clamped;
        obj.scale.set(next[0], next[1], next[2]);
      }
      obj.updateMatrixWorld(true);
      syncSceneSummary();
      eng.requestRender();
    };

    const handleApplyModifierStack = () => {
      const eng = engineRef.current;
      if (!eng?.selectedObj) return;
      const obj = eng.selectedObj;
      if (obj instanceof THREE.Mesh && obj.userData.baseGeometry) {
        (obj.userData.baseGeometry as THREE.BufferGeometry).dispose();
        obj.userData.baseGeometry = obj.geometry.clone();
      } else if (obj instanceof THREE.Group) {
        obj.traverse((child) => {
          if (child instanceof THREE.Mesh && child.userData.baseGeometry) {
            (child.userData.baseGeometry as THREE.BufferGeometry).dispose();
            child.userData.baseGeometry = child.geometry.clone();
          }
        });
      }
      obj.userData.modifiers = [];
      syncSceneSummary();
      eng.requestRender();
      onToastRef.current?.(`Baked modifiers onto ${obj.name}`);
    };

    const handleSnapshotTo2D = () => {
      const eng = engineRef.current;
      if (!eng) return;
      const prevHelperVisible = eng.transform.getHelper().visible;
      const prevGridVisible = eng.grid.visible;
      const prevAxesVisible = eng.axes.visible;
      const prevSelHelpersVisible = eng.selectionHelpers.visible;
      const prevFaceHighlightVisible = eng.faceHighlightGroup.visible;
      eng.transform.getHelper().visible = false;
      eng.grid.visible = false;
      eng.axes.visible = false;
      eng.selectionHelpers.visible = false;
      eng.faceHighlightGroup.visible = false;
      eng.renderer.render(eng.scene, eng.camera);
      const dataUrl = eng.renderer.domElement.toDataURL('image/png');
      eng.transform.getHelper().visible = prevHelperVisible;
      eng.grid.visible = prevGridVisible;
      eng.axes.visible = prevAxesVisible;
      eng.selectionHelpers.visible = prevSelHelpersVisible;
      eng.faceHighlightGroup.visible = prevFaceHighlightVisible;
      eng.requestRender();
      onRenderSnapshotTo2D?.(dataUrl);
    };

    const handleExportModel = (fmt: 'obj' | 'stl' | 'png') => {
      const eng = engineRef.current;
      if (!eng) return;
      if (fmt === 'png') {
        const prevHelperVisible = eng.transform.getHelper().visible;
        const prevAxesVisible = eng.axes.visible;
        const prevSelHelpersVisible = eng.selectionHelpers.visible;
        const prevFaceHighlightVisible = eng.faceHighlightGroup.visible;
        eng.transform.getHelper().visible = false;
        eng.axes.visible = false;
        eng.selectionHelpers.visible = false;
        eng.faceHighlightGroup.visible = false;
        eng.renderer.render(eng.scene, eng.camera);
        const url = eng.renderer.domElement.toDataURL('image/png');
        eng.transform.getHelper().visible = prevHelperVisible;
        eng.axes.visible = prevAxesVisible;
        eng.selectionHelpers.visible = prevSelHelpersVisible;
        eng.faceHighlightGroup.visible = prevFaceHighlightVisible;
        eng.requestRender();
        const a = document.createElement('a');
        a.href = url;
        a.download = 'nuradraw-3d-render.png';
        a.click();
        onToastRef.current?.('Exported 3D Render PNG');
        return;
      }

      const target = eng.selectedObj || eng.userRoot;
      if (fmt === 'obj') {
        const exporter = new OBJExporter();
        const text = exporter.parse(target);
        const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `${(target.name || 'model').replace(/\s+/g, '_')}.obj`;
        a.click();
        URL.revokeObjectURL(url);
        onToastRef.current?.('Exported Wavefront .OBJ mesh');
      } else {
        const exporter = new STLExporter();
        const stl = exporter.parse(target, { binary: false });
        const blob = new Blob([stl], { type: 'model/stl' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `${(target.name || 'model').replace(/\s+/g, '_')}.stl`;
        a.click();
        URL.revokeObjectURL(url);
        onToastRef.current?.('Exported .STL 3D print mesh');
      }
    };

    useImperativeHandle(
      ref,
      () => ({
        setSection: () => {},
        addPrimitive: (kind) => spawnPrimitive(kind),
        addModifier: (type) => addModifierToSelected(type),
        updateModifier: (modifierId, patch) => {
          const eng = engineRef.current;
          if (!eng?.selectedObj) return;
          const cur: ModifierItem[] = Array.isArray(eng.selectedObj.userData.modifiers)
            ? eng.selectedObj.userData.modifiers
            : [];
          const next = cur.map((m) => (m.id === modifierId ? { ...m, ...patch } : m));
          rebuildObjectWithModifiers(eng.selectedObj, next);
        },
        moveModifier: (modifierId, dir) => {
          const eng = engineRef.current;
          if (!eng?.selectedObj) return;
          const cur: ModifierItem[] = Array.isArray(eng.selectedObj.userData.modifiers)
            ? [...eng.selectedObj.userData.modifiers]
            : [];
          const idx = cur.findIndex((m) => m.id === modifierId);
          const targetIdx = idx + dir;
          if (idx < 0 || targetIdx < 0 || targetIdx >= cur.length) return;
          const [moved] = cur.splice(idx, 1);
          cur.splice(targetIdx, 0, moved);
          rebuildObjectWithModifiers(eng.selectedObj, cur);
        },
        removeModifier: (modifierId) => {
          const eng = engineRef.current;
          if (!eng?.selectedObj) return;
          const cur: ModifierItem[] = Array.isArray(eng.selectedObj.userData.modifiers)
            ? eng.selectedObj.userData.modifiers
            : [];
          rebuildObjectWithModifiers(
            eng.selectedObj,
            cur.filter((m) => m.id !== modifierId)
          );
        },
        applyAllModifiers: () => handleApplyModifierStack(),
        applyMaterialPreset: (presetId) => applyPresetToSelected(presetId),
        applyCustomMaterial: (item) => {
          const eng = engineRef.current;
          if (!eng) return;

          if (selectedFaceRef.current) {
            const face = selectedFaceRef.current;
            const curFaceCfg = getMeshFaceMaterialConfig(face.mesh, face.triIndices);
            if (
              applyMaterialConfigToSelectedFace({
                ...curFaceCfg,
                color: '#ffffff',
                pattern: 'none',
                patternScale: 1,
                customTrayId: item.id,
                customTextureUrl: item.dataUrl,
                customTextureName: item.name,
              })
            ) {
              onToastRef.current?.(`Applied "${item.name}" to ${face.label}`);
              return;
            }
          }

          const targets = eng.selectedObjs.length
            ? eng.selectedObjs
            : eng.selectedObj
            ? [eng.selectedObj]
            : [];
          if (targets.length === 0) {
            onToastRef.current?.('Select a 3D object or face first to apply this custom material');
            return;
          }
          for (const obj of targets) {
            const cur: Material3DConfig =
              obj.userData.materialConfig || { ...DEFAULT_MATERIAL_CONFIG };
            applyMaterialConfigToObject(obj, {
              ...cur,
              color: '#ffffff',
              pattern: 'none',
              patternScale: 1,
              customTrayId: item.id,
              customTextureUrl: item.dataUrl,
              customTextureName: item.name,
            });
          }
          onToastRef.current?.(
            targets.length > 1
              ? `Applied "${item.name}" to ${targets.length} objects`
              : `Applied "${item.name}" material`
          );
        },
        updateMaterialConfig: (patch) => {
          const eng = engineRef.current;
          if (!eng) return;

          if (selectedFaceRef.current) {
            const face = selectedFaceRef.current;
            const curFaceCfg = getMeshFaceMaterialConfig(face.mesh, face.triIndices);
            if (applyMaterialConfigToSelectedFace({ ...curFaceCfg, ...patch })) {
              return;
            }
          }

          const targets = eng.selectedObjs.length
            ? eng.selectedObjs
            : eng.selectedObj
            ? [eng.selectedObj]
            : [];
          if (targets.length === 0) return;
          for (const obj of targets) {
            const cur: Material3DConfig =
              obj.userData.materialConfig || { ...DEFAULT_MATERIAL_CONFIG };
            applyMaterialConfigToObject(obj, { ...cur, ...patch });
          }
        },
        extrudeFrom2D: () => extrudeFrom2D(),
        setCameraPreset: (preset) => setCameraPreset(preset),
        setGizmoMode: (mode) => setGizmoMode(mode),
        setSelectionLevel: (lvl) => {
          setSelectionLevel(lvl);
          if (lvl === 'object') {
            clearFaceSelectionInternal();
          } else {
            onToastRef.current?.('Face Mode: click any face to apply material');
          }
        },
        clearFaceSelection: () => clearFaceSelectionInternal(),
        toggleTransformSpace: () => setTransformSpace((s) => (s === 'world' ? 'local' : 'world')),
        toggleSnap: () => setSnapEnabled((s) => !s),
        toggleWireOverlay: () => setWireOverlay((w) => !w),
        selectObjectById: (id) => {
          const eng = engineRef.current;
          if (!eng) return;
          const match = eng.userRoot.children.find(
            (c) => (c.userData.studioId || c.uuid) === id
          );
          selectSceneObject(match || null);
        },
        dropToFloor: () => {
          const eng = engineRef.current;
          const targets = eng?.selectedObjs.length ? eng.selectedObjs : eng?.selectedObj ? [eng.selectedObj] : [];
          if (!eng || targets.length === 0) return;
          for (const t of targets) {
            placeObjectOnGround(t);
          }
          eng.syncSelectionHelpers();
          syncSceneSummary();
          eng.requestRender();
        },
        duplicateSelected: () => handleDuplicateSelected(),
        deleteSelected: () => handleDeleteSelected(),
        updateTransformNumeric: (kind, axisIdx, val) =>
          handleUpdateTransformNumeric(kind, axisIdx, val),
        resetTransform: () => {
          const eng = engineRef.current;
          if (!eng?.selectedObj) return;
          eng.selectedObj.position.set(0, 0, 0);
          eng.selectedObj.rotation.set(0, 0, 0);
          eng.selectedObj.scale.set(1, 1, 1);
          placeObjectOnGround(eng.selectedObj);
          syncSceneSummary();
          eng.requestRender();
        },
        snapshotTo2D: () => handleSnapshotTo2D(),
        exportModel: (fmt) => handleExportModel(fmt),
      }),
      [
        spawnPrimitive,
        addModifierToSelected,
        rebuildObjectWithModifiers,
        applyPresetToSelected,
        applyMaterialConfigToObject,
        applyMaterialConfigToSelectedFace,
        clearFaceSelectionInternal,
        extrudeFrom2D,
        setCameraPreset,
        selectSceneObject,
        syncSceneSummary,
      ]
    );

    const panelBg = isDark
      ? 'bg-[#21252e] border-[#3b4252] text-zinc-100'
      : 'bg-[#f8fafc] border-[#cbd5e1] text-slate-900';

    return (
      <div
        className={`absolute inset-0 z-40 overflow-hidden select-none ${
          visible ? 'block' : 'hidden'
        } ${isDark ? 'bg-[#1e222b]' : 'bg-[#e5e9f0]'}`}
        onContextMenu={(e) => e.preventDefault()}
      >
        {/* Full-Viewport Unobstructed Three.js WebGL Canvas */}
        <div ref={mountRef} className="w-full h-full" />

        {/* Zero-GC Window (blue solid) / Crossing (green dashed) Selection Box Overlay */}
        <div
          ref={marqueeRef}
          className="pointer-events-none absolute z-20 border"
          style={{ display: 'none' }}
        />

        {/* Top-Left CAD-style Viewport Settings & Gizmo Options Panel */}
        {!webglError && (
          <ViewportSettingsBar
            isDark={isDark}
            activeView={activeView}
            projection={projection}
            shadingMode={shadingMode}
            showGrid={showGrid}
            showAxes={showAxes}
            hasSelection={Boolean(selectedObjectId)}
            gizmoMode={gizmoMode}
            transformSpace={transformSpace}
            snapEnabled={snapEnabled}
            selectionLevel={selectionLevel}
            onSelectView={(preset) => setCameraPreset(preset)}
            onChangeProjection={handleChangeProjection}
            onChangeShadingMode={(mode) => {
              setShadingMode(mode);
              setWireOverlay(mode === 'wireframe');
            }}
            onToggleGrid={() => setShowGrid((g) => !g)}
            onToggleAxes={() => setShowAxes((a) => !a)}
            onChangeGizmoMode={(mode) => setGizmoMode(mode)}
            onChangeSelectionLevel={(lvl) => {
              setSelectionLevel(lvl);
              if (lvl === 'object') {
                clearFaceSelectionInternal();
              } else {
                onToastRef.current?.('Face Mode: click any face to apply material');
              }
            }}
            onToggleTransformSpace={() =>
              setTransformSpace((s) => (s === 'world' ? 'local' : 'world'))
            }
            onToggleSnap={() => setSnapEnabled((s) => !s)}
          />
        )}

        {/* Graceful Fallback if WebGL Unavailable */}
        {webglError && (
          <div className="absolute inset-0 z-20 flex items-center justify-center p-6">
            <div className={`max-w-md rounded-lg border p-6 shadow-xl ${panelBg}`}>
              <div className="flex items-center gap-2.5 text-base font-semibold">
                <Box className="w-5 h-5 text-sky-500" />
                <span>3D Viewport Notice</span>
              </div>
              <p className="mt-2 text-xs leading-relaxed opacity-85">{webglError}</p>
            </div>
          </div>
        )}
      </div>
    );
  }
);

Studio3DWorkspace.displayName = 'Studio3DWorkspace';
