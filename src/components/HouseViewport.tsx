import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import {
  Move,
  RotateCcw,
  X,
  CheckCircle2,
  AlertTriangle,
  Crosshair,
  Repeat2,
  Check,
} from 'lucide-react';
import type {
  HouseParams,
  PartOverride,
  SelectedPartInfo,
  TopologyConfig,
  TopologyStats,
  ViewportBackdrop,
  ViewportOverlayMode,
} from '../engine/types';
import {
  buildHouse,
  evaluateWallDrop,
  findSelectablePart,
  setPartHighlight,
  type WallDropEvaluation,
} from '../engine/houseMaker';
import {
  applyTopologyAutomation,
  type PolyFaceData,
} from '../engine/topologyOptimizer';
import { getSparepartVariants } from '../rumah';

export type CameraPreset = 'iso' | 'front' | 'side' | 'top';

export interface HouseViewportProps {
  params: HouseParams;
  topoConfig: TopologyConfig;
  overlayMode: ViewportOverlayMode;
  backdrop: ViewportBackdrop;
  cameraPresetReq: { preset: CameraPreset; seq: number } | null;
  selectedPart: SelectedPartInfo | null;
  onSelectPart: (info: SelectedPartInfo | null) => void;
  onUpdatePartOverride: (partId: string, patch: Partial<PartOverride> | null) => void;
  onUpdateParams: (patch: Partial<HouseParams>) => void;
  onTopologyComputed: (
    stats: TopologyStats,
    houseGroup: THREE.Group,
    partPolyMap: WeakMap<THREE.Mesh, PolyFaceData>,
  ) => void;
}

const BACKDROP_COLORS: Record<
  ViewportBackdrop,
  { bg: number; fog: number; grid1: number; grid2: number; floor: number; isDark: boolean }
> = {
  draft_dark: {
    bg: 0x262930,
    fog: 0x262930,
    grid1: 0x3b404c,
    grid2: 0x2f333d,
    floor: 0x21242b,
    isDark: true,
  },
  studio_light: {
    bg: 0xebeef3,
    fog: 0xebeef3,
    grid1: 0xc8cfd9,
    grid2: 0xdce1e8,
    floor: 0xe3e7ed,
    isDark: false,
  },
  clay_warm: {
    bg: 0xe6dfd3,
    fog: 0xe6dfd3,
    grid1: 0xcbc2b3,
    grid2: 0xdad2c5,
    floor: 0xdfd7ca,
    isDark: false,
  },
};

export const HouseViewport: React.FC<HouseViewportProps> = ({
  params,
  topoConfig,
  overlayMode,
  backdrop,
  cameraPresetReq,
  selectedPart,
  onSelectPart,
  onUpdatePartOverride,
  onUpdateParams,
  onTopologyComputed,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);

  const [moveMode, setMoveMode] = useState(false);
  const [changeOpen, setChangeOpen] = useState(false);
  const [hoverDrop, setHoverDrop] = useState<WallDropEvaluation | null>(null);
  const [contextLost, setContextLost] = useState(false);
  const [stats, setStats] = useState<TopologyStats | null>(null);
  const [holdSize, setHoldSize] = useState(false);
  const [holdBase, setHoldBase] = useState<{
    kind: 'floor1' | 'floor2' | 'floor1_single';
    edges: { left: number; right: number; front: number; back: number };
    w: number;
    d: number;
  } | null>(null);
  const [holdTrim, setHoldTrim] = useState({
    front: 0,
    back: 0,
    left: 0,
    right: 0,
  });

  // Refs for syncing React props cleanly into Three.js loop/handlers
  const paramsRef = useRef(params);
  paramsRef.current = params;
  const topoConfigRef = useRef(topoConfig);
  topoConfigRef.current = topoConfig;
  const overlayModeRef = useRef(overlayMode);
  overlayModeRef.current = overlayMode;
  const selectedPartRef = useRef(selectedPart);
  selectedPartRef.current = selectedPart;
  const moveModeRef = useRef(moveMode);
  moveModeRef.current = moveMode;

  const onSelectPartRef = useRef(onSelectPart);
  onSelectPartRef.current = onSelectPart;
  const onUpdatePartOverrideRef = useRef(onUpdatePartOverride);
  onUpdatePartOverrideRef.current = onUpdatePartOverride;
  const onTopologyComputedRef = useRef(onTopologyComputed);
  onTopologyComputedRef.current = onTopologyComputed;

  const sceneRefs = useRef<{
    scene: THREE.Scene;
    camera: THREE.PerspectiveCamera;
    renderer: THREE.WebGLRenderer;
    controls: OrbitControls;
    houseRoot: THREE.Group;
    overlayRoot: THREE.Group;
    grid: THREE.GridHelper;
    groundPlane: THREE.Mesh;
    dropMarker: THREE.Mesh;
    currentHouse: THREE.Group | null;
    camAnim: {
      active: boolean;
      targetPos: THREE.Vector3;
      targetLook: THREE.Vector3;
    };
    requestRender: () => void;
  } | null>(null);

  // Cancel move mode, variant picker & Hold Size when selection changes/clears
  useEffect(() => {
    setChangeOpen(false);
    setHoldSize(false);
    setHoldBase(null);
    setHoldTrim({ front: 0, back: 0, left: 0, right: 0 });
    if (
      !selectedPart ||
      selectedPart.partKind === 'wing' ||
      selectedPart.partKind === 'porch' ||
      selectedPart.partKind === 'floor1' ||
      selectedPart.partKind === 'floor2'
    ) {
      setMoveMode(false);
      setHoverDrop(null);
    }
  }, [selectedPart?.partId, selectedPart?.partKind]);

  // Initialize Three.js WebGL Viewport once
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const scene = new THREE.Scene();
    const bd = BACKDROP_COLORS[backdrop];
    scene.background = new THREE.Color(bd.bg);
    scene.fog = new THREE.Fog(bd.fog, 16, 42);

    const width = Math.max(1, el.clientWidth);
    const height = Math.max(1, el.clientHeight);
    const camera = new THREE.PerspectiveCamera(42, width / height, 0.05, 120);
    camera.position.set(5.6, 4.1, 6.4);

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.04;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    el.appendChild(renderer.domElement);

    // Optional IBL environment (guard software WebGL renderers)
    let envRT: THREE.WebGLRenderTarget | null = null;
    try {
      const gl = renderer.getContext();
      const dbg = gl.getExtension('WEBGL_debug_renderer_info');
      const gpuName = dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)) : '';
      const isSoftware = /swiftshader|llvmpipe|software/i.test(gpuName);
      if (!isSoftware) {
        const pmrem = new THREE.PMREMGenerator(renderer);
        const roomEnv = new RoomEnvironment();
        envRT = pmrem.fromScene(roomEnv, 0.04);
        scene.environment = envRT.texture;
        scene.environmentIntensity = 0.42;
        roomEnv.dispose();
        pmrem.dispose();
      }
    } catch {
      // Fallback safely to directional + hemisphere lighting
    }

    // 3-Point Studio Lighting
    const hemi = new THREE.HemisphereLight(0xfff5e8, 0x3b4252, 0.95);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfff2de, 2.05);
    keyLight.position.set(6.5, 9.5, 6.2);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(2048, 2048);
    keyLight.shadow.camera.near = 1;
    keyLight.shadow.camera.far = 28;
    keyLight.shadow.camera.left = -5.5;
    keyLight.shadow.camera.right = 5.5;
    keyLight.shadow.camera.top = 5.5;
    keyLight.shadow.camera.bottom = -5.5;
    keyLight.shadow.bias = -0.0005;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0xb8d4ff, 0.72);
    rimLight.position.set(-6.0, 4.5, -5.5);
    scene.add(rimLight);

    // Ground & Grid
    const groundGeo = new THREE.CircleGeometry(14, 48);
    groundGeo.rotateX(-Math.PI / 2);
    const groundMat = new THREE.MeshStandardMaterial({
      color: bd.floor,
      roughness: 0.95,
      metalness: 0.0,
    });
    const groundPlane = new THREE.Mesh(groundGeo, groundMat);
    groundPlane.position.y = -0.002;
    groundPlane.receiveShadow = true;
    groundPlane.raycast = () => {};
    scene.add(groundPlane);

    const grid = new THREE.GridHelper(18, 36, bd.grid1, bd.grid2);
    grid.position.y = 0.001;
    grid.raycast = () => {};
    scene.add(grid);

    const houseRoot = new THREE.Group();
    scene.add(houseRoot);

    const overlayRoot = new THREE.Group();
    scene.add(overlayRoot);

    // Wall drop marker preview
    const markerGeo = new THREE.RingGeometry(0.11, 0.16, 24);
    const markerMat = new THREE.MeshBasicMaterial({
      color: 0x22c55e,
      side: THREE.DoubleSide,
      depthTest: false,
    });
    const dropMarker = new THREE.Mesh(markerGeo, markerMat);
    dropMarker.visible = false;
    dropMarker.renderOrder = 999;
    dropMarker.raycast = () => {};
    scene.add(dropMarker);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.075;
    controls.target.set(0, 1.55, 0);
    controls.minDistance = 1.8;
    controls.maxDistance = 24;
    controls.maxPolarAngle = Math.PI * 0.495;
    controls.update();

    const camAnim = {
      active: false,
      targetPos: new THREE.Vector3(),
      targetLook: new THREE.Vector3(),
    };

    let rafId = 0;
    let needsRender = true;
    const requestRender = () => {
      needsRender = true;
    };

    const onControlStart = () => {
      camAnim.active = false;
      requestRender();
    };
    const onControlChange = () => {
      requestRender();
    };
    controls.addEventListener('start', onControlStart);
    controls.addEventListener('change', onControlChange);

    const animate = () => {
      rafId = requestAnimationFrame(animate);
      if (camAnim.active) {
        camera.position.lerp(camAnim.targetPos, 0.14);
        controls.target.lerp(camAnim.targetLook, 0.14);
        if (
          camera.position.distanceTo(camAnim.targetPos) < 0.01 &&
          controls.target.distanceTo(camAnim.targetLook) < 0.01
        ) {
          camera.position.copy(camAnim.targetPos);
          controls.target.copy(camAnim.targetLook);
          camAnim.active = false;
        }
        needsRender = true;
      }
      if (controls.update()) needsRender = true;
      if (needsRender) {
        renderer.render(scene, camera);
        needsRender = false;
      }
    };
    animate();

    const ro = new ResizeObserver(() => {
      if (!el) return;
      const w = Math.max(1, el.clientWidth);
      const h = Math.max(1, el.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      requestRender();
    });
    ro.observe(el);

    const handleContextLost = (e: Event) => {
      e.preventDefault();
      setContextLost(true);
    };
    const handleContextRestored = () => {
      setContextLost(false);
      requestRender();
    };
    renderer.domElement.addEventListener('webglcontextlost', handleContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', handleContextRestored);

    // Raycasting for Part Selection & Move-on-Wall
    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2();
    let downX = 0;
    let downY = 0;

    const getHit = (clientX: number, clientY: number) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointerNdc, camera);
      return raycaster.intersectObjects(houseRoot.children, true);
    };

    const onPointerDown = (ev: PointerEvent) => {
      downX = ev.clientX;
      downY = ev.clientY;
    };

    const onPointerMove = (ev: PointerEvent) => {
      const currHouse = sceneRefs.current?.currentHouse;
      if (!moveModeRef.current || !selectedPartRef.current || !currHouse) {
        if (dropMarker.visible) {
          dropMarker.visible = false;
          requestRender();
        }
        return;
      }

      const hits = getHit(ev.clientX, ev.clientY);
      let wallHit: THREE.Intersection | null = null;
      for (let i = 0; i < hits.length; i++) {
        const obj = hits[i].object as THREE.Mesh;
        if (
          obj.userData &&
          (obj.userData.isWall || typeof obj.userData.wallKey === 'string') &&
          hits[i].face
        ) {
          wallHit = hits[i];
          break;
        }
      }

      if (!wallHit || !wallHit.face) {
        dropMarker.visible = false;
        setHoverDrop(null);
        requestRender();
        return;
      }

      const nm = new THREE.Matrix3().getNormalMatrix(wallHit.object.matrixWorld);
      const worldNormal = wallHit.face.normal.clone().applyMatrix3(nm).normalize();
      const evDrop = evaluateWallDrop(
        currHouse,
        selectedPartRef.current.partId,
        wallHit.point,
        worldNormal,
        wallHit.object as THREE.Mesh,
      );

      if (!evDrop) {
        dropMarker.visible = false;
        setHoverDrop(null);
        requestRender();
        return;
      }

      setHoverDrop(evDrop);
      dropMarker.visible = true;
      dropMarker.position.copy(wallHit.point).addScaledVector(worldNormal, 0.03);
      dropMarker.lookAt(wallHit.point.clone().add(worldNormal));
      (dropMarker.material as THREE.MeshBasicMaterial).color.setHex(
        evDrop.valid ? 0x22c55e : 0xef4444,
      );
      requestRender();
    };

    const onPointerUp = (ev: PointerEvent) => {
      const dist = Math.hypot(ev.clientX - downX, ev.clientY - downY);
      if (dist > 6) return;

      const currHouse = sceneRefs.current?.currentHouse;
      if (!currHouse) return;

      const hits = getHit(ev.clientX, ev.clientY);

      if (moveModeRef.current && selectedPartRef.current) {
        let wallHit: THREE.Intersection | null = null;
        for (let i = 0; i < hits.length; i++) {
          const obj = hits[i].object as THREE.Mesh;
          if (
            obj.userData &&
            (obj.userData.isWall || typeof obj.userData.wallKey === 'string') &&
            hits[i].face
          ) {
            wallHit = hits[i];
            break;
          }
        }
        if (wallHit && wallHit.face) {
          const nm = new THREE.Matrix3().getNormalMatrix(wallHit.object.matrixWorld);
          const worldNormal = wallHit.face.normal.clone().applyMatrix3(nm).normalize();
          const evDrop = evaluateWallDrop(
            currHouse,
            selectedPartRef.current.partId,
            wallHit.point,
            worldNormal,
            wallHit.object as THREE.Mesh,
          );
          if (evDrop && evDrop.valid) {
            onUpdatePartOverrideRef.current(selectedPartRef.current.partId, {
              wall: evDrop.wall,
              face: evDrop.face,
              u: evDrop.u,
              y: evDrop.y,
            });
            setMoveMode(false);
            setHoverDrop(null);
            dropMarker.visible = false;
            requestRender();
            return;
          }
        }
        return;
      }

      for (let i = 0; i < hits.length; i++) {
        const partObj = findSelectablePart(hits[i].object);
        if (partObj && partObj.userData?.partId) {
          onSelectPartRef.current({
            partId: partObj.userData.partId,
            partKind: partObj.userData.partKind,
            partLabel: partObj.userData.partLabel || partObj.userData.partId,
            partVariant: partObj.userData.partVariant,
          });
          return;
        }
      }
      onSelectPartRef.current(null);
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointermove', onPointerMove);
    renderer.domElement.addEventListener('pointerup', onPointerUp);

    sceneRefs.current = {
      scene,
      camera,
      renderer,
      controls,
      houseRoot,
      overlayRoot,
      grid,
      groundPlane,
      dropMarker,
      currentHouse: null,
      camAnim,
      requestRender,
    };

    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
      controls.removeEventListener('start', onControlStart);
      controls.removeEventListener('change', onControlChange);
      controls.dispose();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', handleContextRestored);

      scene.traverse((obj) => {
        const m = obj as THREE.Mesh;
        if (m.geometry) m.geometry.dispose();
        if (m.material) {
          const mats = Array.isArray(m.material) ? m.material : [m.material];
          mats.forEach((mt) => mt.dispose());
        }
      });
      if (envRT) envRT.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === el) el.removeChild(renderer.domElement);
      sceneRefs.current = null;
    };
  }, []);

  // Update backdrop & grid colors without rebuilding geometry
  useEffect(() => {
    const refs = sceneRefs.current;
    if (!refs) return;
    const bd = BACKDROP_COLORS[backdrop];
    refs.scene.background = new THREE.Color(bd.bg);
    refs.scene.fog = new THREE.Fog(bd.fog, 16, 42);
    (refs.groundPlane.material as THREE.MeshStandardMaterial).color.setHex(bd.floor);
    refs.scene.remove(refs.grid);
    refs.grid.geometry.dispose();
    (refs.grid.material as THREE.Material).dispose();
    const newGrid = new THREE.GridHelper(18, 36, bd.grid1, bd.grid2);
    newGrid.position.y = 0.001;
    newGrid.raycast = () => {};
    refs.scene.add(newGrid);
    refs.grid = newGrid;
    refs.requestRender();
  }, [backdrop]);

  // Rebuild house + run Auto-Topology pipeline whenever params or topoConfig change
  useEffect(() => {
    const refs = sceneRefs.current;
    if (!refs) return;

    // Dispose old house and overlays
    const disposeGroup = (grp: THREE.Group) => {
      grp.traverse((ch) => {
        const m = ch as THREE.Mesh;
        if (m.geometry) m.geometry.dispose();
        if (m.material) {
          const mats = Array.isArray(m.material) ? m.material : [m.material];
          mats.forEach((mt) => mt.dispose());
        }
      });
      grp.clear();
    };

    disposeGroup(refs.houseRoot);
    disposeGroup(refs.overlayRoot);

    const house = buildHouse(params);
    refs.houseRoot.add(house);
    refs.currentHouse = house;

    const result = applyTopologyAutomation(house, topoConfig);
    setStats(result.stats);
    onTopologyComputedRef.current(result.stats, house, result.partPolyMap);

    // Build non-raycastable topology overlays
    if (result.quadWirePositions.length > 0) {
      const qGeo = new THREE.BufferGeometry();
      qGeo.setAttribute('position', new THREE.BufferAttribute(result.quadWirePositions, 3));
      const qMat = new THREE.LineBasicMaterial({
        color: overlayMode === 'edit_mode' ? 0xfb923c : 0x38bdf8,
        transparent: true,
        opacity: overlayMode === 'xray_topo' ? 0.92 : 0.85,
        depthTest: overlayMode !== 'xray_topo',
      });
      const qLines = new THREE.LineSegments(qGeo, qMat);
      qLines.name = '__quadOverlay';
      qLines.renderOrder = 5;
      qLines.raycast = () => {};
      refs.overlayRoot.add(qLines);
    }

    if (result.triWirePositions.length > 0) {
      const tGeo = new THREE.BufferGeometry();
      tGeo.setAttribute('position', new THREE.BufferAttribute(result.triWirePositions, 3));
      const tMat = new THREE.LineBasicMaterial({
        color: !topoConfig.enabled ? 0xff8a1e : 0xf59e0b,
        transparent: true,
        opacity: overlayMode === 'xray_topo' ? 0.88 : 0.8,
        depthTest: overlayMode !== 'xray_topo',
      });
      const tLines = new THREE.LineSegments(tGeo, tMat);
      tLines.name = '__triOverlay';
      tLines.renderOrder = 6;
      tLines.raycast = () => {};
      refs.overlayRoot.add(tLines);
    }

    if (result.vertexPositions.length > 0) {
      const vGeo = new THREE.BufferGeometry();
      vGeo.setAttribute('position', new THREE.BufferAttribute(result.vertexPositions, 3));
      const vMat = new THREE.PointsMaterial({
        color: 0xff8a1e,
        size: 4.5,
        sizeAttenuation: false,
        depthTest: overlayMode !== 'xray_topo',
      });
      const vPts = new THREE.Points(vGeo, vMat);
      vPts.name = '__vertOverlay';
      vPts.renderOrder = 8;
      vPts.raycast = () => {};
      refs.overlayRoot.add(vPts);
    }

    // Re-apply selection highlight if a part was selected
    if (selectedPartRef.current) {
      setPartHighlight(house, selectedPartRef.current.partId, 'selected');
    }

    refs.requestRender();
  }, [params, topoConfig]);

  // Apply overlayMode visibility & X-Ray material state without rebuilding geometry
  useEffect(() => {
    const refs = sceneRefs.current;
    if (!refs || !refs.currentHouse) return;

    const showWire = overlayMode !== 'shaded';
    const showVerts = overlayMode === 'edit_mode' || overlayMode === 'xray_topo';
    const isXray = overlayMode === 'xray_topo';
    const isEdit = overlayMode === 'edit_mode';

    refs.overlayRoot.traverse((ch) => {
      if (ch.name === '__quadOverlay') {
        ch.visible = showWire;
        const mat = (ch as THREE.LineSegments).material as THREE.LineBasicMaterial;
        mat.color.setHex(isEdit ? 0xfb923c : 0x38bdf8);
        mat.depthTest = !isXray;
      } else if (ch.name === '__triOverlay') {
        ch.visible = showWire;
        const mat = (ch as THREE.LineSegments).material as THREE.LineBasicMaterial;
        mat.color.setHex(!topoConfig.enabled || isEdit ? 0xff8a1e : 0xf59e0b);
        mat.depthTest = !isXray;
      } else if (ch.name === '__vertOverlay') {
        ch.visible = showVerts;
        const mat = (ch as THREE.Points).material as THREE.PointsMaterial;
        mat.depthTest = !isXray;
      }
    });

    refs.currentHouse.traverse((ch) => {
      const m = ch as THREE.Mesh;
      if (!m.isMesh) return;
      const mats = Array.isArray(m.material) ? m.material : [m.material];
      mats.forEach((mt) => {
        const sm = mt as THREE.MeshStandardMaterial;
        sm.transparent = isXray;
        sm.opacity = isXray ? 0.42 : 1.0;
        sm.depthWrite = !isXray;
        sm.needsUpdate = true;
      });
    });

    refs.requestRender();
  }, [overlayMode, topoConfig.enabled, params, topoConfig]);

  // Sync selection highlight on click
  useEffect(() => {
    const refs = sceneRefs.current;
    if (!refs || !refs.currentHouse) return;
    setPartHighlight(refs.currentHouse, selectedPart?.partId ?? null, 'selected');
    refs.requestRender();
  }, [selectedPart]);

  // Handle camera preset animation
  useEffect(() => {
    if (!cameraPresetReq) return;
    const refs = sceneRefs.current;
    if (!refs) return;

    const look = new THREE.Vector3(0, 1.55, 0);
    const pos = new THREE.Vector3(5.6, 4.1, 6.4);
    if (cameraPresetReq.preset === 'front') {
      pos.set(0, 1.8, 7.2);
    } else if (cameraPresetReq.preset === 'side') {
      pos.set(7.2, 2.0, 0.2);
    } else if (cameraPresetReq.preset === 'top') {
      pos.set(0.01, 8.2, 1.2);
    }

    refs.camAnim.targetPos.copy(pos);
    refs.camAnim.targetLook.copy(look);
    refs.camAnim.active = true;
    refs.requestRender();
  }, [cameraPresetReq]);

  const currentOverride: PartOverride =
    (selectedPart && params.partOverrides?.[selectedPart.partId]) || {};
  const canMove =
    selectedPart &&
    selectedPart.partKind !== 'wing' &&
    selectedPart.partKind !== 'porch' &&
    selectedPart.partKind !== 'floor1' &&
    selectedPart.partKind !== 'floor2';
  const sparepartVariants = selectedPart
    ? getSparepartVariants(selectedPart.partKind)
    : [];
  const activeVariantId =
    currentOverride.variant ||
    selectedPart?.partVariant ||
    (sparepartVariants.length > 0 ? sparepartVariants[0].id : undefined);
  const activeVariantObj = sparepartVariants.find((v) => v.id === activeVariantId);
  const hasOverride =
    !!selectedPart && !!params.partOverrides?.[selectedPart.partId];

  const f1FlareScale = 1 + 0.897 * (params.flare || 0);
  const f1TopW = params.width * f1FlareScale;
  const f1TopD = params.depth * f1FlareScale;
  const f2TopW = f1TopW * (params.upperWidthScale ?? 1);
  const f2TopD = f1TopD * params.upperScale;

  const effOffX = params.upperOffsetX || 0;
  const rawOffZ = params.upperOffsetZ || 0;
  const autoBackShiftZ =
    params.floors === 2 &&
    params.gable1 &&
    !params.terraceEnabled &&
    Math.abs(rawOffZ) < 0.005 &&
    params.upperScale < 0.99 &&
    (params.upperWidthScale ?? 1) <= 1.02
      ? -Math.max(0, (f1TopD - f2TopD) * 0.5)
      : 0;
  const effOffZ = autoBackShiftZ !== 0 ? autoBackShiftZ : rawOffZ;

  // Floor 2 edge deltas relative to Floor 1 (+ = extends outward, - = pulls inward, 0 = flush)
  const f2Edges = {
    left: +((f2TopW - f1TopW) * 0.5 - effOffX).toFixed(2),
    right: +((f2TopW - f1TopW) * 0.5 + effOffX).toFixed(2),
    front: +((f2TopD - f1TopD) * 0.5 + effOffZ).toFixed(2),
    back: +((f2TopD - f1TopD) * 0.5 - effOffZ).toFixed(2),
  };

  // Floor 1 edge deltas relative to Floor 2 (+ = Floor 1 wider than Floor 2, - = Floor 1 narrower)
  const f1Edges = {
    left: +(-f2Edges.left).toFixed(2),
    right: +(-f2Edges.right).toFixed(2),
    front: +(-f2Edges.front).toFixed(2),
    back: +(-f2Edges.back).toFixed(2),
  };

  const applyFloor2Edges = (next: {
    left: number;
    right: number;
    front: number;
    back: number;
  }) => {
    const nextW2 = Math.min(5.2, Math.max(0.55, f1TopW + next.left + next.right));
    const nextD2 = Math.min(5.2, Math.max(0.55, f1TopD + next.front + next.back));
    const nextUWS = Math.min(2.8, Math.max(0.25, +(nextW2 / f1TopW).toFixed(3)));
    const nextUS = Math.min(2.8, Math.max(0.25, +(nextD2 / f1TopD).toFixed(3)));
    const nextOffX = +((next.right - next.left) * 0.5).toFixed(3);
    const nextOffZ = +((next.front - next.back) * 0.5).toFixed(3);
    const hasSetback =
      next.left < -0.15 || next.right < -0.15 || next.front < -0.15 || next.back < -0.15;
    onUpdateParams({
      upperWidthScale: nextUWS,
      upperScale: nextUS,
      upperOffsetX: nextOffX,
      upperOffsetZ: nextOffZ,
      ...(hasSetback && !params.terraceEnabled
        ? { terraceEnabled: true, gable1: false }
        : {}),
    });
  };

  const applyFloor1Edges = (next: {
    left: number;
    right: number;
    front: number;
    back: number;
  }) => {
    const nextF1W = Math.min(5.2, Math.max(0.7 * f1FlareScale, f2TopW + next.left + next.right));
    const nextF1D = Math.min(5.2, Math.max(0.7 * f1FlareScale, f2TopD + next.front + next.back));
    const nextW1 = Math.min(4.8, Math.max(0.7, +(nextF1W / f1FlareScale).toFixed(2)));
    const nextD1 = Math.min(4.8, Math.max(0.7, +(nextF1D / f1FlareScale).toFixed(2)));
    const actualF1W = nextW1 * f1FlareScale;
    const actualF1D = nextD1 * f1FlareScale;
    const nextUWS = Math.min(2.8, Math.max(0.25, +(f2TopW / actualF1W).toFixed(3)));
    const nextUS = Math.min(2.8, Math.max(0.25, +(f2TopD / actualF1D).toFixed(3)));
    const nextOffX = +((next.left - next.right) * 0.5).toFixed(3);
    const nextOffZ = +((next.back - next.front) * 0.5).toFixed(3);
    const hasSetback =
      next.left > 0.15 || next.right > 0.15 || next.front > 0.15 || next.back > 0.15;
    onUpdateParams({
      width: nextW1,
      depth: nextD1,
      upperWidthScale: nextUWS,
      upperScale: nextUS,
      upperOffsetX: nextOffX,
      upperOffsetZ: nextOffZ,
      ...(hasSetback && !params.terraceEnabled
        ? { terraceEnabled: true, gable1: false }
        : {}),
    });
  };

  const toggleHoldSize = (checked: boolean, kind: 'floor1' | 'floor2') => {
    if (!checked) {
      setHoldSize(false);
      setHoldBase(null);
      setHoldTrim({ front: 0, back: 0, left: 0, right: 0 });
      return;
    }
    if (kind === 'floor2') {
      setHoldBase({
        kind: 'floor2',
        edges: { ...f2Edges },
        w: f2TopW,
        d: f2TopD,
      });
    } else if (params.floors === 2) {
      setHoldBase({
        kind: 'floor1',
        edges: { ...f1Edges },
        w: f1TopW,
        d: f1TopD,
      });
    } else {
      setHoldBase({
        kind: 'floor1_single',
        edges: { left: 0, right: 0, front: 0, back: 0 },
        w: params.width,
        d: params.depth,
      });
    }
    setHoldTrim({ front: 0, back: 0, left: 0, right: 0 });
    setHoldSize(true);
  };

  const applyHoldTrim = (nextTrim: {
    front: number;
    back: number;
    left: number;
    right: number;
  }) => {
    setHoldTrim(nextTrim);
    if (!holdBase) return;
    const minW = Math.min(0.7, holdBase.w * 0.4);
    const minD = Math.min(0.7, holdBase.d * 0.4);

    let cutL = nextTrim.left * (holdBase.w * 0.5);
    let cutR = nextTrim.right * (holdBase.w * 0.5);
    const maxCutX = Math.max(0.05, holdBase.w - minW);
    if (cutL + cutR > maxCutX) {
      const s = maxCutX / (cutL + cutR);
      cutL *= s;
      cutR *= s;
    }

    let cutF = nextTrim.front * (holdBase.d * 0.5);
    let cutB = nextTrim.back * (holdBase.d * 0.5);
    const maxCutZ = Math.max(0.05, holdBase.d - minD);
    if (cutF + cutB > maxCutZ) {
      const s = maxCutZ / (cutF + cutB);
      cutF *= s;
      cutB *= s;
    }

    if (holdBase.kind === 'floor2') {
      applyFloor2Edges({
        left: holdBase.edges.left - cutL,
        right: holdBase.edges.right - cutR,
        front: holdBase.edges.front - cutF,
        back: holdBase.edges.back - cutB,
      });
    } else if (holdBase.kind === 'floor1') {
      applyFloor1Edges({
        left: holdBase.edges.left - cutL,
        right: holdBase.edges.right - cutR,
        front: holdBase.edges.front - cutF,
        back: holdBase.edges.back - cutB,
      });
    } else {
      onUpdateParams({
        width: Math.max(0.7, +(holdBase.w - cutL - cutR).toFixed(2)),
        depth: Math.max(0.7, +(holdBase.d - cutF - cutB).toFixed(2)),
      });
    }
  };

  const hasF2Overhang =
    params.floors === 2 &&
    (f2Edges.left > 0.14 ||
      f2Edges.right > 0.14 ||
      f2Edges.front > 0.14 ||
      f2Edges.back > 0.14);
  const hasF2Setback =
    params.floors === 2 &&
    (f2Edges.left < -0.18 ||
      f2Edges.right < -0.18 ||
      f2Edges.front < -0.18 ||
      f2Edges.back < -0.18);

  const handleScaleChange = (key: 'scaleW' | 'scaleH' | 'scale', val: number) => {
    if (!selectedPart) return;
    onUpdatePartOverride(selectedPart.partId, { [key]: val });
  };

  return (
    <div className="relative flex-1 h-full w-full overflow-hidden select-none">
      {/* WebGL Canvas Container */}
      <div
        ref={containerRef}
        className={`w-full h-full ${moveMode ? 'cursor-crosshair' : 'cursor-grab active:cursor-grabbing'}`}
      />

      {/* WebGL Context Lost Banner */}
      {contextLost && (
        <div className="absolute inset-0 bg-[#14171f] flex items-center justify-center z-40">
          <div className="bg-[#1b1f29] border border-slate-700 rounded-lg p-5 max-w-sm text-center">
            <p className="text-sm font-semibold text-slate-100">
              Konteks WebGL terputus sementara
            </p>
            <p className="text-xs text-slate-400 mt-1">
              Browser sedang memulihkan GPU viewport. Muat ulang halaman jika tidak pulih otomatis.
            </p>
          </div>
        </div>
      )}

      {/* Blender-Style Topology HUD (Top-Left, solid surface without backdrop-blur) */}
      {stats && (
        <div className="absolute top-3 left-3 z-20 pointer-events-none">
          <div className="bg-[#151820]/95 border border-slate-700/80 rounded-lg px-3.5 py-2.5 shadow-lg min-w-[235px]">
            <div className="flex items-center justify-between gap-3 mb-1.5 pb-1.5 border-b border-slate-700/70">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-300">
                {topoConfig.enabled ? 'Topologi Bersih (Aktif)' : 'Asli (Triangle Soup)'}
              </span>
              {topoConfig.enabled ? (
                <span className="text-[11px] font-mono-tabular font-semibold text-emerald-400">
                  -{stats.vertexReductionPct}% verts
                </span>
              ) : (
                <span className="text-[11px] font-mono-tabular font-semibold text-amber-400">
                  Non-Indexed
                </span>
              )}
            </div>

            <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-[11px] font-mono-tabular">
              <div className="text-slate-400">Vertices</div>
              <div className="text-right text-slate-100 font-medium">
                {stats.cleanVertices.toLocaleString('id-ID')}
                {topoConfig.enabled && stats.rawVertices !== stats.cleanVertices && (
                  <span className="text-slate-500 ml-1.5 line-through text-[10px]">
                    {stats.rawVertices.toLocaleString('id-ID')}
                  </span>
                )}
              </div>

              <div className="text-slate-400">Edges</div>
              <div className="text-right text-slate-100 font-medium">
                {stats.cleanEdges.toLocaleString('id-ID')}
              </div>

              <div className="text-slate-400">Faces</div>
              <div className="text-right text-slate-100 font-medium">
                {stats.cleanFaces.toLocaleString('id-ID')}
              </div>

              <div className="text-slate-400">Quads / Tris</div>
              <div className="text-right font-medium">
                <span className="text-sky-400">{stats.quadCount.toLocaleString('id-ID')}Q</span>
                <span className="text-slate-500 mx-1">/</span>
                <span className="text-amber-400">{stats.triCount.toLocaleString('id-ID')}T</span>
              </div>

              <div className="text-slate-400">Rasio Quad</div>
              <div className="text-right font-semibold text-sky-300">
                {stats.quadPercent}%
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Move-on-Wall Live Instruction Banner */}
      {moveMode && selectedPart && (
        <div className="absolute top-3 left-1/2 -translate-x-1/2 z-30">
          <div
            className={`px-3.5 py-2 rounded-lg border shadow-lg flex items-center gap-2.5 text-xs font-medium ${
              hoverDrop
                ? hoverDrop.valid
                  ? 'bg-[#12261c] border-emerald-500/70 text-emerald-200'
                  : 'bg-[#2a1417] border-red-500/70 text-red-200'
                : 'bg-[#161a24] border-sky-500/70 text-sky-100'
            }`}
          >
            {hoverDrop ? (
              hoverDrop.valid ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
              ) : (
                <AlertTriangle className="w-4 h-4 text-red-400 shrink-0" />
              )
            ) : (
              <Crosshair className="w-4 h-4 text-sky-400 shrink-0" />
            )}
            <span>
              {hoverDrop
                ? hoverDrop.valid
                  ? `Klik dinding (${hoverDrop.wall} · ${hoverDrop.face}) untuk menempelkan ${selectedPart.partLabel}`
                  : hoverDrop.reason
                : `Arahkan kursor & klik dinding rumah untuk memindahkan ${selectedPart.partLabel}`}
            </span>
            <button
              type="button"
              onClick={() => {
                setMoveMode(false);
                setHoverDrop(null);
              }}
              className="ml-1 px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 text-[11px]"
            >
              Batal
            </button>
          </div>
        </div>
      )}

      {/* Floating Selected Part Inspector (Bottom-Left) */}
      {selectedPart && (
        <div className="absolute bottom-3 left-3 z-20 w-[268px]">
          <div className="bg-[#161922]/96 border border-slate-700 rounded-lg p-3 shadow-xl text-slate-100">
            <div className="flex items-center justify-between gap-2 pb-2 mb-2.5 border-b border-slate-700/70">
              <div className="min-w-0">
                <div className="text-[10px] uppercase tracking-wider text-sky-400 font-semibold">
                  Part Terpilih
                </div>
                <div className="text-xs font-semibold truncate">{selectedPart.partLabel}</div>
              </div>
              <button
                type="button"
                onClick={() => onSelectPart(null)}
                className="p-1 rounded hover:bg-slate-800 text-slate-400 hover:text-slate-100"
                title="Tutup"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            {selectedPart.partKind === 'floor1' || selectedPart.partKind === 'floor2' ? (
              <div className="space-y-2">
                {selectedPart.partKind === 'floor1' && (
                  <div className="space-y-1">
                    <div className="text-[10px] text-slate-400">Model Dinding Lt.1</div>
                    <div className="grid grid-cols-4 gap-1">
                      {(
                        [
                          ['solid', 'Penuh'],
                          ['half_open', '1/2 Buka'],
                          ['open_posts', 'Tiang'],
                          ['semi_open', 'Kandang'],
                        ] as const
                      ).map(([ws, lbl]) => (
                        <button
                          key={ws}
                          type="button"
                          onClick={() => onUpdateParams({ floor1WallStyle: ws })}
                          className={`px-1 py-1 rounded text-[10px] font-medium border truncate ${
                            (params.floor1WallStyle || 'solid') === ws
                              ? 'bg-amber-500 text-slate-950 border-amber-400 font-semibold'
                              : 'bg-[#11151e] border-slate-700 text-slate-300 hover:border-slate-600'
                          }`}
                        >
                          {lbl}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <label className="flex items-center justify-between gap-2 bg-[#11151e] border border-slate-700/80 rounded px-2.5 py-1.5 cursor-pointer">
                  <div>
                    <div className="text-[11px] font-semibold text-amber-200">
                      Hold Size
                    </div>
                    <div className="text-[9px] text-slate-400">
                      0 = size asal · 1 = kurangi sampai tengah
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={holdSize}
                    onChange={(e) =>
                      toggleHoldSize(
                        e.target.checked,
                        selectedPart.partKind === 'floor2' ? 'floor2' : 'floor1',
                      )
                    }
                    className="accent-amber-400 w-4 h-4 shrink-0"
                  />
                </label>

                {holdSize ? (
                  <>
                    {(
                      [
                        ['front', 'Kurangi Depan'],
                        ['back', 'Kurangi Belakang'],
                        ['left', 'Kurangi Kiri'],
                        ['right', 'Kurangi Kanan'],
                      ] as const
                    ).map(([dir, lbl]) => (
                      <div key={dir}>
                        <div className="flex justify-between text-[11px] text-slate-300 mb-0.5">
                          <span>{lbl}</span>
                          <span
                            className={`font-mono-tabular ${
                              holdTrim[dir] > 0.01 ? 'text-amber-300' : 'text-slate-400'
                            }`}
                          >
                            {holdTrim[dir].toFixed(2)}
                          </span>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={1}
                          step={0.02}
                          value={holdTrim[dir]}
                          onChange={(e) =>
                            applyHoldTrim({
                              ...holdTrim,
                              [dir]: parseFloat(e.target.value),
                            })
                          }
                          className="w-full"
                        />
                      </div>
                    ))}
                    <button
                      type="button"
                      onClick={() =>
                        applyHoldTrim({ front: 0, back: 0, left: 0, right: 0 })
                      }
                      className="w-full px-2.5 py-1.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 text-[11px] flex items-center justify-center gap-1"
                    >
                      <RotateCcw className="w-3 h-3" />
                      Reset ke Size Asal (0)
                    </button>
                  </>
                ) : selectedPart.partKind === 'floor1' ? (
                  params.floors === 2 ? (
                    <>
                      <div className="text-[10px] text-slate-400">
                        Atur sisi Lt.1 relatif ke Lt.2 (0 = pas rata)
                      </div>
                      {(
                        [
                          ['front', 'Depan'],
                          ['back', 'Belakang'],
                          ['left', 'Kiri'],
                          ['right', 'Kanan'],
                        ] as const
                      ).map(([dir, lbl]) => {
                        const val = f1Edges[dir];
                        return (
                          <div key={dir}>
                            <div className="flex justify-between text-[11px] text-slate-300 mb-0.5">
                              <span>{lbl}</span>
                              <span
                                className={`font-mono-tabular ${
                                  Math.abs(val) < 0.03
                                    ? 'text-slate-400'
                                    : val > 0
                                      ? 'text-emerald-300'
                                      : 'text-amber-300'
                                }`}
                              >
                                {val > 0 ? `+${val.toFixed(2)}m` : `${val.toFixed(2)}m`}
                              </span>
                            </div>
                            <input
                              type="range"
                              min={-1.4}
                              max={1.4}
                              step={0.05}
                              value={val}
                              onChange={(e) =>
                                applyFloor1Edges({
                                  ...f1Edges,
                                  [dir]: parseFloat(e.target.value),
                                })
                              }
                              className="w-full"
                            />
                          </div>
                        );
                      })}
                      <div>
                        <div className="flex justify-between text-[11px] text-slate-300 mb-0.5">
                          <span>Tinggi Lt.1</span>
                          <span className="font-mono-tabular">{params.height1.toFixed(2)}m</span>
                        </div>
                        <input
                          type="range"
                          min={1.2}
                          max={3.2}
                          step={0.05}
                          value={params.height1}
                          onChange={(e) =>
                            onUpdateParams({ height1: parseFloat(e.target.value) })
                          }
                          className="w-full"
                        />
                      </div>
                      <div className="text-[10px] text-slate-400 leading-snug pt-1 border-t border-slate-800">
                        {hasF2Overhang && hasF2Setback
                          ? 'Sisi negatif → tiang penyangga · sisi positif → dek balkoni.'
                          : hasF2Overhang
                            ? 'Sisi lebih kecil (-) → tiang & palang sudut otomatis aktif.'
                            : hasF2Setback
                              ? 'Sisi lebih lebar (+) → dek atap datar + tembok rendah.'
                              : 'Semua 0 = ukuran Lt.1 pas sejajar dengan Lt.2.'}
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateParams({
                            upperWidthScale: 1,
                            upperScale: 1,
                            upperOffsetX: 0,
                            upperOffsetZ: 0,
                          })
                        }
                        className="w-full px-2.5 py-1.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 text-[11px] flex items-center justify-center gap-1"
                      >
                        <RotateCcw className="w-3 h-3" />
                        0 Semua (Pas dengan Lt.2)
                      </button>
                    </>
                  ) : (
                    <>
                      <div>
                        <div className="flex justify-between text-[11px] text-slate-300 mb-1">
                          <span>Lebar Lt.1 (m)</span>
                          <span className="font-mono-tabular">{params.width.toFixed(2)}m</span>
                        </div>
                        <input
                          type="range"
                          min={0.9}
                          max={4.2}
                          step={0.05}
                          value={params.width}
                          onChange={(e) =>
                            onUpdateParams({ width: parseFloat(e.target.value) })
                          }
                          className="w-full"
                        />
                      </div>
                      <div>
                        <div className="flex justify-between text-[11px] text-slate-300 mb-1">
                          <span>Panjang Lt.1 (m)</span>
                          <span className="font-mono-tabular">{params.depth.toFixed(2)}m</span>
                        </div>
                        <input
                          type="range"
                          min={0.9}
                          max={4.2}
                          step={0.05}
                          value={params.depth}
                          onChange={(e) =>
                            onUpdateParams({ depth: parseFloat(e.target.value) })
                          }
                          className="w-full"
                        />
                      </div>
                      <div>
                        <div className="flex justify-between text-[11px] text-slate-300 mb-1">
                          <span>Tinggi Lt.1 (m)</span>
                          <span className="font-mono-tabular">{params.height1.toFixed(2)}m</span>
                        </div>
                        <input
                          type="range"
                          min={1.2}
                          max={3.2}
                          step={0.05}
                          value={params.height1}
                          onChange={(e) =>
                            onUpdateParams({ height1: parseFloat(e.target.value) })
                          }
                          className="w-full"
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() => onUpdateParams({ floors: 2 })}
                        className="w-full px-2.5 py-1.5 rounded bg-sky-500/20 hover:bg-sky-500/30 border border-sky-500/50 text-sky-200 text-[11px] font-medium"
                      >
                        + Tambah Lantai 2
                      </button>
                    </>
                  )
                ) : (
                  <>
                    <div className="text-[10px] text-slate-400">
                      Atur sisi Lt.2 relatif ke Lt.1 (0 = pas rata)
                    </div>
                    {(
                      [
                        ['front', 'Depan'],
                        ['back', 'Belakang'],
                        ['left', 'Kiri'],
                        ['right', 'Kanan'],
                      ] as const
                    ).map(([dir, lbl]) => {
                      const val = f2Edges[dir];
                      return (
                        <div key={dir}>
                          <div className="flex justify-between text-[11px] text-slate-300 mb-0.5">
                            <span>{lbl}</span>
                            <span
                              className={`font-mono-tabular ${
                                Math.abs(val) < 0.03
                                  ? 'text-slate-400'
                                  : val > 0
                                    ? 'text-sky-300'
                                    : 'text-emerald-300'
                              }`}
                            >
                              {val > 0 ? `+${val.toFixed(2)}m` : `${val.toFixed(2)}m`}
                            </span>
                          </div>
                          <input
                            type="range"
                            min={-1.4}
                            max={1.4}
                            step={0.05}
                            value={val}
                            onChange={(e) =>
                              applyFloor2Edges({
                                ...f2Edges,
                                [dir]: parseFloat(e.target.value),
                              })
                            }
                            className="w-full"
                          />
                        </div>
                      );
                    })}
                    <div>
                      <div className="flex justify-between text-[11px] text-slate-300 mb-0.5">
                        <span>Tinggi Lt.2</span>
                        <span className="font-mono-tabular">{params.upperHeight.toFixed(2)}m</span>
                      </div>
                      <input
                        type="range"
                        min={1.1}
                        max={3.2}
                        step={0.05}
                        value={params.upperHeight}
                        onChange={(e) =>
                          onUpdateParams({ upperHeight: parseFloat(e.target.value) })
                        }
                        className="w-full"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-1.5 pt-1 border-t border-slate-800">
                      <label className="flex items-center gap-1.5 text-[10px] text-slate-200 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={!!params.terraceEnabled}
                          onChange={(e) =>
                            onUpdateParams({
                              terraceEnabled: e.target.checked,
                              ...(e.target.checked ? { gable1: false } : {}),
                            })
                          }
                          className="accent-sky-500"
                        />
                        <span>Atap Datar</span>
                      </label>
                      <label className="flex items-center gap-1.5 text-[10px] text-slate-200 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={params.balconyDoorEnabled !== false}
                          onChange={(e) =>
                            onUpdateParams({ balconyDoorEnabled: e.target.checked })
                          }
                          className="accent-sky-500"
                        />
                        <span>Pintu Balkon</span>
                      </label>
                    </div>
                    <div className="text-[10px] text-slate-400 leading-snug">
                      {hasF2Overhang && hasF2Setback
                        ? 'Sisi (+) → tiang sudut · sisi (-) → dek balkoni.'
                        : hasF2Overhang
                          ? 'Sisi menonjol (+) → tiang & palang sudut tanpa lantai.'
                          : hasF2Setback
                            ? 'Sisi masuk (-) → dek atap datar + tembok rendah + pintu.'
                            : 'Semua 0 = ukuran Lt.2 pas sejajar dengan Lt.1.'}
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateParams({
                          upperWidthScale: 1,
                          upperScale: 1,
                          upperOffsetX: 0,
                          upperOffsetZ: 0,
                          terraceEnabled: false,
                        })
                      }
                      className="w-full px-2.5 py-1.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 text-[11px] flex items-center justify-center gap-1"
                    >
                      <RotateCcw className="w-3 h-3" />
                      0 Semua (Pas dengan Lt.1)
                    </button>
                  </>
                )}
              </div>
            ) : selectedPart.partKind === 'window' || selectedPart.partKind === 'door' ? (
              <div className="space-y-2.5">
                <div>
                  <div className="flex justify-between text-[11px] text-slate-300 mb-1">
                    <span>Lebar Part</span>
                    <span className="font-mono-tabular">
                      {(currentOverride.scaleW ?? 1).toFixed(2)}x
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0.6}
                    max={1.7}
                    step={0.05}
                    value={currentOverride.scaleW ?? 1}
                    onChange={(e) => handleScaleChange('scaleW', parseFloat(e.target.value))}
                    className="w-full"
                  />
                </div>
                <div>
                  <div className="flex justify-between text-[11px] text-slate-300 mb-1">
                    <span>Tinggi Part</span>
                    <span className="font-mono-tabular">
                      {(currentOverride.scaleH ?? 1).toFixed(2)}x
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0.6}
                    max={1.65}
                    step={0.05}
                    value={currentOverride.scaleH ?? 1}
                    onChange={(e) => handleScaleChange('scaleH', parseFloat(e.target.value))}
                    className="w-full"
                  />
                </div>
              </div>
            ) : selectedPart.partKind === 'wing' ? (
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] text-slate-300">Sisi Sayap</span>
                  <div className="flex gap-1">
                    {(
                      [
                        ['left', 'Kiri'],
                        ['right', 'Kanan'],
                      ] as const
                    ).map(([side, lbl]) => (
                      <button
                        key={side}
                        type="button"
                        onClick={() => onUpdateParams({ wingSide: side })}
                        className={`px-2.5 py-1 rounded text-[11px] font-medium border ${
                          params.wingSide === side
                            ? 'bg-sky-500 text-slate-950 border-sky-400 font-semibold'
                            : 'bg-[#11151e] border-slate-700 text-slate-300'
                        }`}
                      >
                        {lbl}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] text-slate-300">Atap Sayap</span>
                  <div className="flex gap-1">
                    {(
                      [
                        ['shed', 'Shed'],
                        ['pitched', 'Pelana'],
                      ] as const
                    ).map(([rt, lbl]) => (
                      <button
                        key={rt}
                        type="button"
                        onClick={() => onUpdateParams({ wingRoofType: rt })}
                        className={`px-2.5 py-1 rounded text-[11px] font-medium border ${
                          params.wingRoofType === rt
                            ? 'bg-sky-500 text-slate-950 border-sky-400 font-semibold'
                            : 'bg-[#11151e] border-slate-700 text-slate-300'
                        }`}
                      >
                        {lbl}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <div className="flex justify-between text-[11px] text-slate-300 mb-0.5">
                    <span>Lebar Sayap (m)</span>
                    <span className="font-mono-tabular">{params.wingWidth.toFixed(2)}m</span>
                  </div>
                  <input
                    type="range"
                    min={0.75}
                    max={2.4}
                    step={0.05}
                    value={params.wingWidth}
                    onChange={(e) =>
                      onUpdateParams({ wingWidth: parseFloat(e.target.value) })
                    }
                    className="w-full"
                  />
                </div>

                <div>
                  <div className="flex justify-between text-[11px] text-slate-300 mb-0.5">
                    <span>Panjang Sayap (m)</span>
                    <span className="font-mono-tabular">{params.wingDepth.toFixed(2)}m</span>
                  </div>
                  <input
                    type="range"
                    min={0.85}
                    max={2.6}
                    step={0.05}
                    value={params.wingDepth}
                    onChange={(e) =>
                      onUpdateParams({ wingDepth: parseFloat(e.target.value) })
                    }
                    className="w-full"
                  />
                </div>

                <div>
                  <div className="flex justify-between text-[11px] text-slate-300 mb-0.5">
                    <span>Tinggi Sayap (m)</span>
                    <span className="font-mono-tabular">{params.wingHeight.toFixed(2)}m</span>
                  </div>
                  <input
                    type="range"
                    min={0.9}
                    max={Math.max(1.2, +(params.height1 * 0.95).toFixed(2))}
                    step={0.05}
                    value={Math.min(params.wingHeight, Math.max(1.2, +(params.height1 * 0.95).toFixed(2)))}
                    onChange={(e) =>
                      onUpdateParams({ wingHeight: parseFloat(e.target.value) })
                    }
                    className="w-full"
                  />
                </div>

                <button
                  type="button"
                  onClick={() => {
                    onUpdateParams({
                      wingEnabled: false,
                      ...(params.doorSide === 'wing' ? { doorSide: 'front' } : {}),
                    });
                    onSelectPart(null);
                  }}
                  className="w-full px-2.5 py-1.5 rounded bg-red-500/15 hover:bg-red-500/25 border border-red-500/40 text-red-200 text-[11px] font-medium"
                >
                  Hapus Sayap Samping
                </button>
              </div>
            ) : selectedPart.partKind === 'porch' ? (
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] text-slate-300">Posisi</span>
                  <div className="flex gap-1">
                    {(
                      [
                        ['left', 'Kiri'],
                        ['center', 'Tengah'],
                        ['right', 'Kanan'],
                      ] as const
                    ).map(([side, lbl]) => (
                      <button
                        key={side}
                        type="button"
                        onClick={() => onUpdateParams({ porchSide: side })}
                        className={`px-2 py-1 rounded text-[11px] font-medium border ${
                          params.porchSide === side
                            ? 'bg-sky-500 text-slate-950 border-sky-400 font-semibold'
                            : 'bg-[#11151e] border-slate-700 text-slate-300'
                        }`}
                      >
                        {lbl}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <div className="flex justify-between text-[11px] text-slate-300 mb-0.5">
                    <span>Lebar Serambi (m)</span>
                    <span className="font-mono-tabular">{params.porchWidth.toFixed(2)}m</span>
                  </div>
                  <input
                    type="range"
                    min={0.75}
                    max={2.0}
                    step={0.05}
                    value={params.porchWidth}
                    onChange={(e) =>
                      onUpdateParams({ porchWidth: parseFloat(e.target.value) })
                    }
                    className="w-full"
                  />
                </div>

                <div>
                  <div className="flex justify-between text-[11px] text-slate-300 mb-0.5">
                    <span>Dalam Serambi (m)</span>
                    <span className="font-mono-tabular">{params.porchDepth.toFixed(2)}m</span>
                  </div>
                  <input
                    type="range"
                    min={0.6}
                    max={1.55}
                    step={0.05}
                    value={params.porchDepth}
                    onChange={(e) =>
                      onUpdateParams({ porchDepth: parseFloat(e.target.value) })
                    }
                    className="w-full"
                  />
                </div>

                <div>
                  <div className="flex justify-between text-[11px] text-slate-300 mb-0.5">
                    <span>Tinggi Serambi (m)</span>
                    <span className="font-mono-tabular">{params.porchHeight.toFixed(2)}m</span>
                  </div>
                  <input
                    type="range"
                    min={0.85}
                    max={Math.max(1.1, +(params.height1 * 0.92).toFixed(2))}
                    step={0.05}
                    value={Math.min(params.porchHeight, Math.max(1.1, +(params.height1 * 0.92).toFixed(2)))}
                    onChange={(e) =>
                      onUpdateParams({ porchHeight: parseFloat(e.target.value) })
                    }
                    className="w-full"
                  />
                </div>

                <button
                  type="button"
                  onClick={() => {
                    onUpdateParams({
                      porchEnabled: false,
                      ...(params.doorSide === 'porch' ? { doorSide: 'front' } : {}),
                    });
                    onSelectPart(null);
                  }}
                  className="w-full px-2.5 py-1.5 rounded bg-red-500/15 hover:bg-red-500/25 border border-red-500/40 text-red-200 text-[11px] font-medium"
                >
                  Hapus Serambi Pintu
                </button>
              </div>
            ) : (
              <div>
                <div className="flex justify-between text-[11px] text-slate-300 mb-1">
                  <span>Skala Part</span>
                  <span className="font-mono-tabular">
                    {(currentOverride.scale ?? 1).toFixed(2)}x
                  </span>
                </div>
                <input
                  type="range"
                  min={0.6}
                  max={1.75}
                  step={0.05}
                  value={currentOverride.scale ?? 1}
                  onChange={(e) => handleScaleChange('scale', parseFloat(e.target.value))}
                  className="w-full"
                />
              </div>
            )}

            {(canMove || sparepartVariants.length > 0 || hasOverride) && (
              <div className="space-y-1.5 mt-3 pt-2.5 border-t border-slate-700/70">
                {canMove && (
                  <button
                    type="button"
                    onClick={() => {
                      setMoveMode((m) => !m);
                      setChangeOpen(false);
                    }}
                    className={`w-full flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded text-[11px] font-medium transition-colors ${
                      moveMode
                        ? 'bg-sky-500 text-slate-950 font-semibold'
                        : 'bg-slate-800 hover:bg-slate-700 text-slate-100'
                    }`}
                  >
                    <Move className="w-3.5 h-3.5" />
                    {moveMode ? 'Klik Dinding...' : 'Pindah ke Tembok'}
                  </button>
                )}

                {sparepartVariants.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setChangeOpen((o) => !o);
                      setMoveMode(false);
                    }}
                    className={`w-full flex items-center justify-between gap-1.5 px-2.5 py-1.5 rounded text-[11px] font-medium transition-colors border ${
                      changeOpen
                        ? 'bg-amber-500 text-slate-950 border-amber-400 font-semibold'
                        : 'bg-[#1c212d] hover:bg-slate-700 border-slate-700 text-slate-100'
                    }`}
                  >
                    <span className="flex items-center gap-1.5">
                      <Repeat2 className="w-3.5 h-3.5" />
                      Change ({sparepartVariants.length} Varian)
                    </span>
                    <span className="text-[10px] opacity-80 truncate max-w-[105px]">
                      {activeVariantObj?.name || activeVariantId}
                    </span>
                  </button>
                )}

                {changeOpen && sparepartVariants.length > 0 && (
                  <div className="bg-[#11141c] border border-slate-700 rounded-md p-1.5 space-y-1 max-h-[195px] overflow-y-auto studio-scroll">
                    {sparepartVariants.map((variant) => {
                      const isCurr = variant.id === activeVariantId;
                      return (
                        <button
                          key={variant.id}
                          type="button"
                          onClick={() =>
                            onUpdatePartOverride(selectedPart.partId, {
                              variant: variant.id,
                            })
                          }
                          className={`w-full text-left px-2 py-1.5 rounded border transition-colors ${
                            isCurr
                              ? 'bg-amber-500/20 border-amber-500/80 text-amber-100'
                              : 'bg-[#171a24] border-slate-800 hover:border-slate-600 text-slate-200'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-1.5">
                            <span className="text-[11px] font-semibold">
                              {variant.name}
                            </span>
                            {isCurr && (
                              <Check className="w-3 h-3 text-amber-400 shrink-0" />
                            )}
                          </div>
                          <div className="text-[10px] text-slate-400 leading-tight mt-0.5">
                            {variant.description}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}

                {hasOverride && (
                  <button
                    type="button"
                    onClick={() => {
                      onUpdatePartOverride(selectedPart.partId, null);
                      setMoveMode(false);
                      setChangeOpen(false);
                    }}
                    className="w-full px-2.5 py-1.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 text-[11px] flex items-center justify-center gap-1"
                    title="Reset posisi, ukuran & model part ini"
                  >
                    <RotateCcw className="w-3 h-3" />
                    Reset Part Ini
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Subtle Bottom-Right Controls Hint */}
      <div className="absolute bottom-3 right-3 z-10 pointer-events-none hidden sm:block">
        <div className="bg-[#151820]/90 border border-slate-800 rounded px-2.5 py-1 text-[10px] text-slate-400">
          Drag: Putar · Scroll: Zoom · Klik Part: Edit &amp; Pindah
        </div>
      </div>
    </div>
  );
};
