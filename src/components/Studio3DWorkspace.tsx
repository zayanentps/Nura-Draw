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
  Material3DConfig,
  MaterialPresetId,
  ModifierItem,
  ModifierType,
  Primitive3DKind,
  SceneObjectSummary,
  Studio3DRibbonState,
  Studio3DSection,
  TransformGizmoMode,
} from '../types/three3d';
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

export interface Studio3DWorkspaceHandle {
  setSection: (section: Studio3DSection) => void;
  addPrimitive: (kind: Primitive3DKind) => void;
  addModifier: (type: ModifierType) => void;
  updateModifier: (modifierId: string, patch: Partial<ModifierItem>) => void;
  moveModifier: (modifierId: string, dir: -1 | 1) => void;
  removeModifier: (modifierId: string) => void;
  applyAllModifiers: () => void;
  applyMaterialPreset: (presetId: MaterialPresetId) => void;
  updateMaterialConfig: (patch: Partial<Material3DConfig>) => void;
  extrudeFrom2D: () => void;
  setCameraPreset: (preset: Camera3DPreset) => void;
  setGizmoMode: (mode: TransformGizmoMode) => void;
  toggleTransformSpace: () => void;
  toggleSnap: () => void;
  toggleWireOverlay: () => void;
  selectObjectById: (id: string) => void;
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

// Reusable module-scoped math helpers (zero GC inside animation/damp loops)
const _camTargetGoal = new THREE.Vector3();
const _camPosGoal = new THREE.Vector3();
const _box3 = new THREE.Box3();
const _centerVec = new THREE.Vector3();
const _sizeVec = new THREE.Vector3();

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

    const [sceneObjects, setSceneObjects] = useState<SceneObjectSummary[]>([]);
    const [selectedObjectId, setSelectedObjectId] = useState<string | null>(null);

    useEffect(() => {
      onStateChangeRef.current?.({
        sceneObjects,
        selectedObjectId,
        gizmoMode,
        transformSpace,
        snapEnabled,
        wireOverlay,
        webglError,
      });
    }, [
      sceneObjects,
      selectedObjectId,
      gizmoMode,
      transformSpace,
      snapEnabled,
      wireOverlay,
      webglError,
    ]);

    // Mutable Three.js engine state inside refs so React state updates never rebuild the WebGL context
    const engineRef = useRef<{
      scene: THREE.Scene;
      camera: THREE.PerspectiveCamera;
      renderer: THREE.WebGLRenderer;
      orbit: OrbitControls;
      transform: TransformControls;
      userRoot: THREE.Group;
      grid: THREE.GridHelper;
      contactShadowMat: THREE.MeshBasicMaterial | null;
      isSoftwareGl: boolean;
      maxAnisotropy: number;
      requestRender: () => void;
      animateCameraTo: (pos: THREE.Vector3, target: THREE.Vector3) => void;
      selectedObj: THREE.Object3D | null;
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

    const selectSceneObject = useCallback(
      (obj: THREE.Object3D | null) => {
        const eng = engineRef.current;
        if (!eng) return;
        eng.selectedObj = obj;
        if (obj && gizmoMode !== 'select') {
          eng.transform.attach(obj);
        } else {
          eng.transform.detach();
        }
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

        if (obj instanceof THREE.Mesh && obj.userData.baseGeometry) {
          const base = obj.userData.baseGeometry as THREE.BufferGeometry;
          const nextGeo = applyModifierStackToGeometry(base, nextModifiers);
          if (obj.geometry && obj.geometry !== base) {
            obj.geometry.dispose();
          }
          obj.geometry = nextGeo;
        } else if (obj instanceof THREE.Group) {
          // Apply stack to each mesh inside composite assembly
          obj.traverse((child) => {
            if (child instanceof THREE.Mesh && child.userData.baseGeometry) {
              const base = child.userData.baseGeometry as THREE.BufferGeometry;
              const nextGeo = applyModifierStackToGeometry(base, nextModifiers);
              if (child.geometry && child.geometry !== base) {
                child.geometry.dispose();
              }
              child.geometry = nextGeo;
            }
          });
        }
        syncSceneSummary();
        eng.requestRender();
      },
      [syncSceneSummary]
    );

    const applyMaterialConfigToObject = useCallback(
      (obj: THREE.Object3D, nextCfg: Material3DConfig, wireOverride?: boolean) => {
        const eng = engineRef.current;
        if (!eng) return;
        obj.userData.materialConfig = { ...nextCfg };
        const effectiveWire = wireOverride !== undefined ? wireOverride : wireOverlay;

        obj.traverse((child) => {
          if (child instanceof THREE.Mesh) {
            const nextMat = buildPhysicalMaterialFromConfig(
              nextCfg,
              eng.isSoftwareGl,
              eng.maxAnisotropy
            );
            nextMat.wireframe = effectiveWire;
            if (Array.isArray(child.material)) {
              child.material.forEach((m) => m.dispose());
            } else if (child.material) {
              child.material.dispose();
            }
            child.material = nextMat;
            child.userData.materialConfig = { ...nextCfg };
          }
        });
        syncSceneSummary();
        eng.requestRender();
      },
      [syncSceneSummary, wireOverlay]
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

    const setCameraPreset = useCallback((preset: Camera3DPreset | 'focus') => {
      const eng = engineRef.current;
      if (!eng) return;

      const target = new THREE.Vector3(0, 0.7, 0);
      let dist = 5.6;

      if (preset === 'focus' && eng.selectedObj) {
        _box3.setFromObject(eng.selectedObj);
        if (!_box3.isEmpty()) {
          _box3.getCenter(_centerVec);
          _box3.getSize(_sizeVec);
          target.copy(_centerVec);
          dist = Math.max(2.6, Math.max(_sizeVec.x, _sizeVec.y, _sizeVec.z) * 2.4);
        }
        eng.animateCameraTo(
          new THREE.Vector3(target.x + dist * 0.65, target.y + dist * 0.45, target.z + dist * 0.72),
          target
        );
        return;
      }

      switch (preset) {
        case 'front':
          eng.animateCameraTo(new THREE.Vector3(0, 1.1, dist), target);
          break;
        case 'top':
          eng.animateCameraTo(new THREE.Vector3(0, dist * 1.15, 0.01), new THREE.Vector3(0, 0, 0));
          break;
        case 'right':
          eng.animateCameraTo(new THREE.Vector3(dist, 1.1, 0), target);
          break;
        case 'iso':
          eng.animateCameraTo(new THREE.Vector3(dist * 0.75, dist * 0.65, dist * 0.75), target);
          break;
        case 'persp':
        default:
          eng.animateCameraTo(new THREE.Vector3(3.8, 2.8, 4.4), target);
          break;
      }
    }, []);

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

      const camera = new THREE.PerspectiveCamera(42, initW / initH, 0.08, 120);
      camera.position.set(3.8, 2.8, 4.4);

      const orbit = new OrbitControls(camera, renderer.domElement);
      orbit.target.set(0, 0.7, 0);
      orbit.enableDamping = !isSoftwareGl;
      orbit.dampingFactor = 0.08;
      orbit.minDistance = 1.4;
      orbit.maxDistance = 35;
      orbit.maxPolarAngle = Math.PI * 0.495;
      orbit.update();

      const transform = new TransformControls(camera, renderer.domElement);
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

      // Ground Grid + Shadow Receiver + Contact Shadow Plane
      const grid = new THREE.GridHelper(16, 16, 0x64748b, 0x3f4756);
      (grid.material as THREE.Material).polygonOffset = true;
      (grid.material as THREE.Material).polygonOffsetFactor = -1;
      (grid.material as THREE.Material).polygonOffsetUnits = -1;
      scene.add(grid);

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

          if (cameraAnimating) {
            camera.position.x = THREE.MathUtils.damp(camera.position.x, _camPosGoal.x, 8, dt);
            camera.position.y = THREE.MathUtils.damp(camera.position.y, _camPosGoal.y, 8, dt);
            camera.position.z = THREE.MathUtils.damp(camera.position.z, _camPosGoal.z, 8, dt);
            orbit.target.x = THREE.MathUtils.damp(orbit.target.x, _camTargetGoal.x, 8, dt);
            orbit.target.y = THREE.MathUtils.damp(orbit.target.y, _camTargetGoal.y, 8, dt);
            orbit.target.z = THREE.MathUtils.damp(orbit.target.z, _camTargetGoal.z, 8, dt);

            const posDist = camera.position.distanceTo(_camPosGoal);
            const tgtDist = orbit.target.distanceTo(_camTargetGoal);
            if (posDist < 0.01 && tgtDist < 0.01) {
              camera.position.copy(_camPosGoal);
              orbit.target.copy(_camTargetGoal);
              cameraAnimating = false;
            } else {
              renderDirty = true;
            }
          }

          orbit.update();
          renderer.render(scene, camera);
          const done = () => {
            renderBusy = false;
            if (renderDirty) requestRender();
          };
          if (isSoftwareGl) afterDraw(done);
          else done();
        });
      };

      const animateCameraTo = (pos: THREE.Vector3, target: THREE.Vector3) => {
        _camPosGoal.copy(pos);
        _camTargetGoal.copy(target);
        if (isSoftwareGl) {
          camera.position.copy(pos);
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
        camera,
        renderer,
        orbit,
        transform,
        userRoot,
        grid,
        contactShadowMat,
        isSoftwareGl,
        maxAnisotropy,
        requestRender,
        animateCameraTo,
        selectedObj: null,
        objectCounter: 0,
      };

      // Pre-warm shaders when hardware GPU is active
      if (!isSoftwareGl) {
        renderer.compile(scene, camera);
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
      transform.attach(starterCube);
      syncSceneSummary();

      // Orbit & Transform events
      const handleOrbitChange = () => requestRender();
      const handleOrbitStart = () => {
        cameraAnimating = false;
      };
      orbit.addEventListener('change', handleOrbitChange);
      orbit.addEventListener('start', handleOrbitStart);

      const handleDraggingChanged = (event: any) => {
        orbit.enabled = !event.value;
      };
      const handleTransformChange = () => {
        requestRender();
      };
      const handleObjectChange = () => {
        syncSceneSummary();
      };
      transform.addEventListener('dragging-changed', handleDraggingChanged);
      transform.addEventListener('change', handleTransformChange);
      transform.addEventListener('objectChange', handleObjectChange);

      // Raycaster selection on click (skip drag rotations/pans)
      const raycaster = new THREE.Raycaster();
      const pointerNdc = new THREE.Vector2();
      let downX = 0;
      let downY = 0;

      const onPointerDown = (e: PointerEvent) => {
        downX = e.clientX;
        downY = e.clientY;
      };

      const onPointerUp = (e: PointerEvent) => {
        if (transform.dragging) return;
        const moved = Math.hypot(e.clientX - downX, e.clientY - downY);
        if (moved > 5) return;

        const rect = renderer.domElement.getBoundingClientRect();
        pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

        raycaster.setFromCamera(pointerNdc, camera);
        const hits = raycaster.intersectObjects(userRoot.children, true);
        if (hits.length > 0) {
          let target: THREE.Object3D | null = hits[0].object;
          while (target && target.parent && target.parent !== userRoot) {
            target = target.parent;
          }
          if (target && target.parent === userRoot) {
            engineRef.current!.selectedObj = target;
            if (transform.enabled) {
              transform.attach(target);
            }
            syncSceneSummary();
            requestRender();
          }
        } else {
          engineRef.current!.selectedObj = null;
          transform.detach();
          syncSceneSummary();
          requestRender();
        }
      };

      renderer.domElement.addEventListener('pointerdown', onPointerDown);
      renderer.domElement.addEventListener('pointerup', onPointerUp);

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

      // Resize observer keeps viewport perfectly synced whenever layout changes or tab becomes visible
      const ro = new ResizeObserver(() => {
        const w = container.clientWidth;
        const h = container.clientHeight;
        if (w <= 0 || h <= 0) return;
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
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
        renderer.domElement.removeEventListener('pointerdown', onPointerDown);
        renderer.domElement.removeEventListener('pointerup', onPointerUp);
        renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
        renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);

        disposeObjectResources(userRoot);
        shadowFloorGeo.dispose();
        shadowFloorMat.dispose();
        contactShadowGeo.dispose();
        contactShadowMat.dispose();
        contactTex?.dispose();
        envTex.dispose();
        disposeCachedProceduralTextures();
        renderer.dispose();
        engineRef.current = null;
      };
    }, [syncSceneSummary]);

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
        eng.camera.aspect = w / h;
        eng.camera.updateProjectionMatrix();
        eng.renderer.setSize(w, h);
      }
      eng.requestRender();
    }, [visible]);

    // Sync TransformControls mode / space / snap
    useEffect(() => {
      const eng = engineRef.current;
      if (!eng) return;
      if (gizmoMode === 'select') {
        eng.transform.enabled = false;
        eng.transform.detach();
      } else {
        eng.transform.enabled = true;
        eng.transform.setMode(gizmoMode);
        if (eng.selectedObj) {
          eng.transform.attach(eng.selectedObj);
        }
      }
      eng.transform.setSpace(transformSpace);
      eng.transform.setTranslationSnap(snapEnabled ? 0.25 : null);
      eng.transform.setRotationSnap(snapEnabled ? THREE.MathUtils.degToRad(15) : null);
      eng.transform.setScaleSnap(snapEnabled ? 0.1 : null);
      eng.requestRender();
    }, [gizmoMode, transformSpace, snapEnabled]);

    // Sync global wireframe preview toggle
    useEffect(() => {
      const eng = engineRef.current;
      if (!eng) return;
      eng.userRoot.traverse((child) => {
        if (child instanceof THREE.Mesh && child.material) {
          const mats = Array.isArray(child.material) ? child.material : [child.material];
          mats.forEach((m: any) => {
            if ('wireframe' in m) m.wireframe = wireOverlay;
          });
        }
      });
      eng.requestRender();
    }, [wireOverlay]);

    // Keyboard shortcuts inside 3D Modeling tab (Q Select, G Move, R Rotate, S Scale, Delete)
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
        } else if (e.key === 'Delete' || e.key === 'Backspace') {
          const eng = engineRef.current;
          if (eng?.selectedObj) {
            const target = eng.selectedObj;
            eng.transform.detach();
            eng.userRoot.remove(target);
            disposeObjectResources(target);
            eng.selectedObj = eng.userRoot.children[0] || null;
            if (eng.selectedObj && gizmoMode !== 'select') {
              eng.transform.attach(eng.selectedObj);
            }
            syncSceneSummary();
            eng.requestRender();
          }
        }
      };
      window.addEventListener('keydown', onKeyDown);
      return () => window.removeEventListener('keydown', onKeyDown);
    }, [visible, gizmoMode, syncSceneSummary]);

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
        if (!eng?.selectedObj) {
          onToastRef.current?.('Select a 3D object first to apply a material');
          return;
        }
        const preset = MATERIAL_PRESETS[presetId];
        if (!preset) return;
        applyMaterialConfigToObject(eng.selectedObj, { ...preset.config });
        onToastRef.current?.(`Applied ${preset.label} material`);
      },
      [applyMaterialConfigToObject]
    );

    const handleDuplicateSelected = () => {
      const eng = engineRef.current;
      if (!eng?.selectedObj) return;
      const src = eng.selectedObj;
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

      // Clone geometries & materials independently so edits don't mutate original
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
        }
      });
      if (src instanceof THREE.Mesh && src.userData.baseGeometry) {
        clone.userData.baseGeometry = (src.userData.baseGeometry as THREE.BufferGeometry).clone();
      }
      clone.position.x += 1.5;
      eng.userRoot.add(clone);
      selectSceneObject(clone);
      onToastRef.current?.(`Duplicated ${src.name}`);
    };

    const handleDeleteSelected = () => {
      const eng = engineRef.current;
      if (!eng?.selectedObj) return;
      const target = eng.selectedObj;
      const removedName = target.name;
      eng.transform.detach();
      eng.userRoot.remove(target);
      disposeObjectResources(target);
      const fallback = eng.userRoot.children[0] || null;
      eng.selectedObj = fallback;
      if (fallback && gizmoMode !== 'select') {
        eng.transform.attach(fallback);
      }
      syncSceneSummary();
      eng.requestRender();
      onToastRef.current?.(`Deleted ${removedName}`);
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
      eng.transform.getHelper().visible = false;
      eng.grid.visible = false;
      eng.renderer.render(eng.scene, eng.camera);
      const dataUrl = eng.renderer.domElement.toDataURL('image/png');
      eng.transform.getHelper().visible = prevHelperVisible;
      eng.grid.visible = prevGridVisible;
      eng.requestRender();
      onRenderSnapshotTo2D?.(dataUrl);
    };

    const handleExportModel = (fmt: 'obj' | 'stl' | 'png') => {
      const eng = engineRef.current;
      if (!eng) return;
      if (fmt === 'png') {
        const prevHelperVisible = eng.transform.getHelper().visible;
        eng.transform.getHelper().visible = false;
        eng.renderer.render(eng.scene, eng.camera);
        const url = eng.renderer.domElement.toDataURL('image/png');
        eng.transform.getHelper().visible = prevHelperVisible;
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
        updateMaterialConfig: (patch) => {
          const eng = engineRef.current;
          if (!eng?.selectedObj) return;
          const cur: Material3DConfig =
            eng.selectedObj.userData.materialConfig || { ...DEFAULT_MATERIAL_CONFIG };
          applyMaterialConfigToObject(eng.selectedObj, { ...cur, ...patch });
        },
        extrudeFrom2D: () => extrudeFrom2D(),
        setCameraPreset: (preset) => setCameraPreset(preset),
        setGizmoMode: (mode) => setGizmoMode(mode),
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
          if (!eng?.selectedObj) return;
          placeObjectOnGround(eng.selectedObj);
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
      >
        {/* Full-Viewport Unobstructed Three.js WebGL Canvas */}
        <div ref={mountRef} className="w-full h-full" />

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
