import { Suspense, useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { useGLTF } from '@react-three/drei';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import blueprintRaw from '../data/apartment-3c-blueprint.json';
import type { ApartmentBlueprintData, BlueprintRoom } from '../data/types';
import {
  buildRoomNavigationPath,
  computeGurugramSolarProfile,
  detectRoomAtPosition,
  getBalconyContextForUnit,
  resolveWalkthroughCollision,
  rotateDirY,
  sampleWalkthroughPath,
} from '../data/walkthroughNavigation';
import { useWalkthroughStore } from '../store/useWalkthroughStore';
import { useInteriorCustomizerStore } from '../store/useInteriorCustomizerStore';
import { applyExteriorPBRMaterials } from './masterMaterialEngine';
import { applyFinishesToApartmentScene, isSoftwareWebGL, normalizeArchitecturalGlass } from './themeMaterialEngine';
import { attachFullScreenCanvasWheelScroll, getHardwareProfile } from '../utils/deviceTier';

const BLUEPRINT_DATA = blueprintRaw as unknown as ApartmentBlueprintData;
const APARTMENT_GLB = '/assets/models/elevate_apartment_3c.glb';
const MASTER_MEDIUM_GLB = '/assets/models/elevate_master_medium.glb';
const SECTOR59_CTX_GLB = '/assets/models/elevate_sector59_context.glb';

function setMeshOpacity(obj: THREE.Object3D | undefined, opacity: number) {
  if (!obj) return;
  const clamped = Math.max(0, Math.min(1, opacity));
  obj.traverse((child) => {
    const mesh = child as THREE.Mesh;
    if (!mesh.isMesh) return;
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    mats.forEach((m) => {
      if (!m) return;
      const mat = m as THREE.MeshStandardMaterial;
      const baseOp = typeof mat.userData.baseOpacity === 'number' ? mat.userData.baseOpacity : 1;
      if (clamped >= 0.96) {
        mat.transparent = baseOp < 0.99;
        mat.opacity = baseOp;
        mat.depthWrite = baseOp >= 0.99;
        return;
      }
      const next = baseOp * clamped;
      mat.transparent = baseOp < 0.99 || clamped < 0.96;
      mat.opacity = next;
      mat.depthWrite = next > 0.85;
    });
  });
}

function SolarSkyDome({
  topColor,
  horizonColor,
  sunColor,
  sunDir,
  isNight,
}: {
  topColor: string;
  horizonColor: string;
  sunColor: string;
  sunDir: [number, number, number];
  isNight: boolean;
}) {
  const mat = useMemo(() => {
    return new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        uTop: { value: new THREE.Color(topColor) },
        uHorizon: { value: new THREE.Color(horizonColor) },
        uSun: { value: new THREE.Color(sunColor) },
        uSunDir: { value: new THREE.Vector3(...sunDir).normalize() },
        uNight: { value: isNight ? 1.0 : 0.0 },
      },
      vertexShader: `
        varying vec3 vWorldDir;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldDir = normalize(position);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform vec3 uTop;
        uniform vec3 uHorizon;
        uniform vec3 uSun;
        uniform vec3 uSunDir;
        uniform float uNight;
        varying vec3 vWorldDir;
        void main() {
          vec3 d = normalize(vWorldDir);
          float h = clamp(d.y * 0.95 + 0.08, 0.0, 1.0);
          vec3 sky = mix(uHorizon, uTop, pow(h, 0.58));
          float below = clamp(-d.y * 6.0, 0.0, 1.0);
          sky = mix(sky, mix(uHorizon, vec3(0.06, 0.07, 0.09), 0.72), below);
          float sunAmt = max(0.0, dot(d, normalize(uSunDir)));
          float halo = pow(sunAmt, 16.0) * (1.0 - uNight * 0.85);
          float disc = smoothstep(0.997, 0.9994, sunAmt) * (1.0 - uNight);
          sky += uSun * (halo * 0.42 + disc * 1.15);
          gl_FragColor = vec4(sky, 1.0);
        }
      `,
    });
  }, []);

  useEffect(() => {
    mat.uniforms.uTop.value.set(topColor);
    mat.uniforms.uHorizon.value.set(horizonColor);
    mat.uniforms.uSun.value.set(sunColor);
    mat.uniforms.uSunDir.value.set(...sunDir).normalize();
    mat.uniforms.uNight.value = isNight ? 1.0 : 0.0;
  }, [mat, topColor, horizonColor, sunColor, sunDir, isNight]);

  useEffect(() => () => mat.dispose(), [mat]);

  return (
    <mesh material={mat} frustumCulled={false}>
      <sphereGeometry args={[2200, 28, 18]} />
    </mesh>
  );
}

interface BakedMeshEntry {
  geom: THREE.BufferGeometry;
  mat: THREE.Material;
  matrix: THREE.Matrix4;
}

function mergeBucketedMeshes(entries: BakedMeshEntry[], groupName: string): THREE.Group {
  const group = new THREE.Group();
  group.name = groupName;
  const buckets = new Map<string, { mat: THREE.Material; geoms: THREE.BufferGeometry[] }>();

  for (const entry of entries) {
    const baked = entry.geom.clone();
    baked.applyMatrix4(entry.matrix);
    const attrSig = Object.keys(baked.attributes).sort().join(',');
    const idxSig = baked.index ? 'I' : 'N';
    const key = `${entry.mat.uuid}|${idxSig}|${attrSig}`;
    let bucket = buckets.get(key);
    if (!bucket) {
      bucket = { mat: entry.mat, geoms: [] };
      buckets.set(key, bucket);
    }
    bucket.geoms.push(baked);
  }

  let idx = 0;
  for (const { mat, geoms } of buckets.values()) {
    let merged: THREE.BufferGeometry | null = null;
    if (geoms.length === 1) {
      merged = geoms[0];
    } else {
      merged = mergeGeometries(geoms, false);
      geoms.forEach((g) => g.dispose());
    }
    if (!merged) continue;
    const mesh = new THREE.Mesh(merged, mat);
    mesh.name = `${groupName}_${mat.name || idx}`;
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    mesh.matrixAutoUpdate = false;
    mesh.updateMatrix();
    group.add(mesh);
    idx += 1;
  }
  return group;
}

function disposeGroupGeometries(group: THREE.Group) {
  group.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.isMesh && mesh.geometry) {
      mesh.geometry.dispose();
    }
  });
}

function VerifiedExteriorHorizon({
  towerId,
  floor,
  wingOffsetXZ,
  heightAboveRoadM,
  bearingDeg,
  usesFallbackBay,
  visible,
  lightingMode,
}: {
  towerId: string;
  floor: number;
  wingOffsetXZ: [number, number];
  heightAboveRoadM: number;
  bearingDeg: number;
  usesFallbackBay: boolean;
  visible: boolean;
  lightingMode: 'daylight' | 'dusk';
}) {
  const { invalidate } = useThree();
  const masterGltf = useGLTF(MASTER_MEDIUM_GLB);
  const ctxGltf = useGLTF(SECTOR59_CTX_GLB);

  // Clone source materials once per horizon instance & index world-baked mesh entries for batch merging
  const horizonIndex = useMemo(() => {
    const clonedMats = new Map<string, THREE.Material>();
    const mapMat = (m: THREE.Material): THREE.Material => {
      const existing = clonedMats.get(m.uuid);
      if (existing) return existing;
      const copy = m.clone();
      copy.userData = {};
      clonedMats.set(m.uuid, copy);
      return copy;
    };

    const collectEntries = (root: THREE.Object3D, trackFloors: boolean) => {
      root.updateMatrixWorld(true);
      const floorPattern = /^TW_([A-E])_F(\d{2})$/;
      const shared: BakedMeshEntry[] = [];
      const byTower = new Map<string, Array<{ floor: number; entry: BakedMeshEntry }>>();

      const pushMesh = (mesh: THREE.Mesh, floorMeta: { tid: string; lv: number } | null) => {
        const rawMats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        const groups =
          Array.isArray(mesh.material) && mesh.geometry.groups.length > 0
            ? mesh.geometry.groups
            : [{ start: 0, count: Infinity, materialIndex: 0 }];
        const matrix = mesh.matrixWorld.clone();

        for (const grp of groups) {
          const srcMat = rawMats[grp.materialIndex ?? 0] ?? rawMats[0];
          if (!srcMat) continue;
          // Only full-geometry primitives merge directly; multi-group falls back cleanly per material
          if (groups.length === 1) {
            const entry: BakedMeshEntry = {
              geom: mesh.geometry,
              mat: mapMat(srcMat),
              matrix,
            };
            if (floorMeta) {
              let arr = byTower.get(floorMeta.tid);
              if (!arr) {
                arr = [];
                byTower.set(floorMeta.tid, arr);
              }
              arr.push({ floor: floorMeta.lv, entry });
            } else {
              shared.push(entry);
            }
            return;
          }
        }

        // Fallback if multi-material groups exist on a mesh: keep unmerged clone entry with first mat
        const fallbackMat = mapMat(rawMats[0]);
        const entry: BakedMeshEntry = { geom: mesh.geometry, mat: fallbackMat, matrix };
        if (floorMeta) {
          let arr = byTower.get(floorMeta.tid);
          if (!arr) {
            arr = [];
            byTower.set(floorMeta.tid, arr);
          }
          arr.push({ floor: floorMeta.lv, entry });
        } else {
          shared.push(entry);
        }
      };

      const walk = (obj: THREE.Object3D, curFloor: { tid: string; lv: number } | null) => {
        let nextFloor = curFloor;
        if (trackFloors && !nextFloor) {
          const m = floorPattern.exec(obj.name);
          if (m) {
            nextFloor = { tid: m[1], lv: parseInt(m[2], 10) };
          }
        }
        const mesh = obj as THREE.Mesh;
        if (mesh.isMesh && mesh.geometry) {
          pushMesh(mesh, nextFloor);
        }
        for (const ch of obj.children) {
          walk(ch, nextFloor);
        }
      };

      walk(root, null);
      return { shared, byTower };
    };

    const masterData = collectEntries(masterGltf.scene, true);
    const ctxData = collectEntries(ctxGltf.scene, false);
    const mergedCtxGroup = mergeBucketedMeshes(ctxData.shared, 'Merged_Sector59');

    return {
      masterData,
      mergedCtxGroup,
      disposableMats: Array.from(clonedMats.values()),
    };
  }, [masterGltf.scene, ctxGltf.scene]);

  useEffect(() => {
    return () => {
      disposeGroupGeometries(horizonIndex.mergedCtxGroup);
      horizonIndex.disposableMats.forEach((m) => m.dispose());
    };
  }, [horizonIndex]);

  // Merge non-host towers + shared landscape once per active tower (~18 draw calls total)
  const mergedBackdropGroup = useMemo(() => {
    const entries: BakedMeshEntry[] = [...horizonIndex.masterData.shared];
    for (const [tid, floors] of horizonIndex.masterData.byTower.entries()) {
      if (tid !== towerId) {
        for (const item of floors) entries.push(item.entry);
      }
    }
    return mergeBucketedMeshes(entries, `Merged_Backdrop_${towerId}`);
  }, [horizonIndex, towerId]);

  useEffect(() => {
    return () => disposeGroupGeometries(mergedBackdropGroup);
  }, [mergedBackdropGroup]);

  // Merge active host tower floors below apartment level (~4 draw calls total)
  const mergedHostTowerGroup = useMemo(() => {
    const hostFloors = horizonIndex.masterData.byTower.get(towerId) ?? [];
    const cutoff = Math.max(1, floor - 1);
    const entries: BakedMeshEntry[] = [];
    for (const item of hostFloors) {
      if (usesFallbackBay || item.floor < cutoff) {
        entries.push(item.entry);
      }
    }
    return mergeBucketedMeshes(entries, `Merged_HostTower_${towerId}_F${cutoff}`);
  }, [horizonIndex, towerId, floor, usesFallbackBay]);

  useEffect(() => {
    return () => disposeGroupGeometries(mergedHostTowerGroup);
  }, [mergedHostTowerGroup]);

  useEffect(() => {
    applyExteriorPBRMaterials(horizonIndex.mergedCtxGroup, lightingMode, invalidate);
    applyExteriorPBRMaterials(mergedBackdropGroup, lightingMode, invalidate);
    applyExteriorPBRMaterials(mergedHostTowerGroup, lightingMode, invalidate);
    invalidate();
  }, [horizonIndex.mergedCtxGroup, mergedBackdropGroup, mergedHostTowerGroup, lightingMode, invalidate]);

  // Align world outward past wing facade edge along bearingDeg (-Z local = outward balcony face)
  const bearingRad = (bearingDeg * Math.PI) / 180;
  const outX = Math.sin(bearingRad) * 9.5;
  const outZ = -Math.cos(bearingRad) * 9.5;

  return (
    <group visible={visible} rotation={[0, bearingRad, 0]}>
      <group position={[-(wingOffsetXZ[0] + outX), -heightAboveRoadM - 0.15, -(wingOffsetXZ[1] + outZ)]}>
        <primitive object={mergedBackdropGroup} />
        <primitive object={mergedHostTowerGroup} />
        <primitive object={horizonIndex.mergedCtxGroup} />
      </group>
    </group>
  );
}

interface WalkthroughSceneProps {
  minimapFovRef: React.RefObject<SVGGElement | null>;
}

export function WalkthroughScene({ minimapFovRef }: WalkthroughSceneProps) {
  const { camera, gl, setDpr, invalidate } = useThree();
  const gltf = useGLTF(APARTMENT_GLB);
  const hw = useMemo(() => getHardwareProfile(), []);

  useEffect(() => {
    if (isSoftwareWebGL(gl)) {
      setDpr(0.78);
      invalidate();
    }
  }, [gl, setDpr, invalidate]);

  const smoothWalkTRef = useRef(useWalkthroughStore.getState().walkProgress);
  const eyePosRef = useRef(new THREE.Vector3(-0.98, 1.58, 1.15));
  const lookPosRef = useRef(new THREE.Vector3(0.2, 1.35, -3.65));
  const yawRef = useRef(0.18);
  const pitchRef = useRef(-0.04);

  const navPathRef = useRef<THREE.Vector3[]>([]);
  const navStartMsRef = useRef<number>(0);
  const navDurationMsRef = useRef<number>(920);
  const navFinalLookRef = useRef<THREE.Vector3 | null>(null);
  const keysPressedRef = useRef<Set<string>>(new Set());
  const draggingRef = useRef(false);
  const lastPointerRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const lastReportedRoomRef = useRef<string | null>(null);
  const lastReportedStageRef = useRef<string>('');

  const wallScaleRef = useRef(1.0);
  const ceilAlphaRef = useRef(1.0);
  const sunLightRef = useRef<THREE.DirectionalLight>(null);
  const horizonGroupRef = useRef<THREE.Group>(null);

  const mode = useWalkthroughStore((s) => s.mode);
  const timeOfDay = useWalkthroughStore((s) => s.timeOfDay);
  const targetRoomId = useWalkthroughStore((s) => s.targetRoomId);
  const navNonce = useWalkthroughStore((s) => s.navNonce);
  const balconyTower = useWalkthroughStore((s) => s.balconyTower);
  const balconyFloor = useWalkthroughStore((s) => s.balconyFloor);
  const balconyWing = useWalkthroughStore((s) => s.balconyWing);
  const currentRoomId = useWalkthroughStore((s) => s.currentRoomId);
  const navigateToRoom = useWalkthroughStore((s) => s.navigateToRoom);
  const finishes = useInteriorCustomizerStore((s) => s.finishes);

  const solar = useMemo(() => computeGurugramSolarProfile(timeOfDay), [timeOfDay]);
  const balconyCtx = useMemo(
    () => getBalconyContextForUnit(balconyTower, balconyFloor, balconyWing),
    [balconyTower, balconyFloor, balconyWing],
  );
  const bearingRad = (balconyCtx.bearingDeg * Math.PI) / 180;
  const localSunDir = useMemo(
    () => rotateDirY(solar.sunWorldDir, bearingRad),
    [solar.sunWorldDir, bearingRad],
  );

  // Clone Type 3C GLB cleanly once with independent materials pooled per architectural layer
  const { clonedApt, nodes, clonedMats } = useMemo(() => {
    const root = gltf.scene.clone(true);
    const map: Record<string, THREE.Object3D> = {};
    const disposables: THREE.Material[] = [];
    const layerPool = new Map<string, THREE.Material>();

    root.traverse((obj) => {
      if (obj.name.startsWith('Apt3C_')) {
        map[obj.name] = obj;
      }
      const mesh = obj as THREE.Mesh;
      if (!mesh.isMesh) return;

      let cur: THREE.Object3D | null = obj;
      let layerTag = 'root';
      while (cur && cur !== root) {
        if (cur.name.startsWith('Apt3C_')) {
          layerTag = cur.name;
          break;
        }
        cur = cur.parent;
      }

      mesh.castShadow = layerTag !== 'Apt3C_Decor_Lighting';
      mesh.receiveShadow = true;
      const cloneMat = (m: THREE.Material): THREE.Material => {
        const key = `${layerTag}:${m.uuid}`;
        const existing = layerPool.get(key);
        if (existing) return existing;

        const c = m.clone();
        const std = c as THREE.MeshStandardMaterial;
        normalizeArchitecturalGlass(c);
        std.userData.baseOpacity = std.opacity ?? 1;
        // Boost matte diffuse realism on marble/oak without harsh glare
        if (std.name.includes('BottochinoMarble')) {
          std.roughness = 0.24;
        }
        layerPool.set(key, c);
        disposables.push(c);
        return c;
      };
      mesh.material = Array.isArray(mesh.material)
        ? mesh.material.map(cloneMat)
        : cloneMat(mesh.material);
    });

    return {
      clonedApt: root,
      nodes: map,
      clonedMats: disposables,
    };
  }, [gltf.scene]);

  useEffect(() => {
    applyFinishesToApartmentScene(clonedApt, finishes, invalidate);
    invalidate();
  }, [clonedApt, finishes, invalidate]);

  useEffect(() => {
    if (nodes.Apt3C_Furniture) nodes.Apt3C_Furniture.visible = true;
    if (nodes.Apt3C_Decor_Lighting) nodes.Apt3C_Decor_Lighting.visible = true;
  }, [nodes]);

  useEffect(() => {
    return () => {
      clonedMats.forEach((m) => m.dispose());
    };
  }, [clonedMats]);

  // Listen to keyboard (WASD/Arrows) and canvas drag-look for collision-aware Free Exploration
  useEffect(() => {
    const dom = gl.domElement;

    const onPointerDown = (e: PointerEvent) => {
      if (useWalkthroughStore.getState().mode !== 'free') return;
      draggingRef.current = true;
      lastPointerRef.current = { x: e.clientX, y: e.clientY };
      dom.style.cursor = 'grabbing';
    };

    const onPointerMove = (e: PointerEvent) => {
      if (!draggingRef.current) return;
      const dx = e.clientX - lastPointerRef.current.x;
      const dy = e.clientY - lastPointerRef.current.y;
      lastPointerRef.current = { x: e.clientX, y: e.clientY };
      navPathRef.current = [];
      yawRef.current -= dx * 0.0042;
      pitchRef.current = Math.max(-0.48, Math.min(0.45, pitchRef.current - dy * 0.0036));
      invalidate();
    };

    const onPointerUp = () => {
      draggingRef.current = false;
      dom.style.cursor = useWalkthroughStore.getState().mode === 'free' ? 'grab' : '';
    };

    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (useWalkthroughStore.getState().mode !== 'free') return;
      if (['w', 'a', 's', 'd', 'W', 'A', 'S', 'D', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) {
        keysPressedRef.current.add(e.key.toLowerCase());
        navPathRef.current = [];
        invalidate();
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      keysPressedRef.current.delete(e.key.toLowerCase());
    };

    dom.addEventListener('pointerdown', onPointerDown);
    const detachScroll = attachFullScreenCanvasWheelScroll(dom);
    dom.style.touchAction = 'pan-y';
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      detachScroll();
      dom.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [gl, invalidate]);

  // Trigger natural BFS portal route when clicking a room in Mini-Map / UI
  useEffect(() => {
    if (!targetRoomId || navNonce === 0) return;
    const startEyeY = eyePosRef.current.y > 2.4 ? 1.58 : eyePosRef.current.y;
    eyePosRef.current.y = startEyeY;

    const plan = buildRoomNavigationPath(
      eyePosRef.current.x,
      eyePosRef.current.z,
      targetRoomId,
      BLUEPRINT_DATA,
    );
    navPathRef.current = plan.waypoints.map((p) => new THREE.Vector3(p[0], p[1], p[2]));
    navStartMsRef.current = typeof performance !== 'undefined' ? performance.now() : Date.now();
    navDurationMsRef.current = Math.max(380, Math.min(520, plan.waypoints.length * 115));
    navFinalLookRef.current = new THREE.Vector3(...plan.finalLook);
    invalidate();
  }, [targetRoomId, navNonce, invalidate]);

  useFrame((frameState, delta) => {
    const dt = Math.min(delta, 0.05);
    const state = useWalkthroughStore.getState();
    let needsMoreFrames = false;

    // Sync shadow-casting directional sun vector
    if (sunLightRef.current) {
      sunLightRef.current.position.set(
        localSunDir[0] * 38,
        Math.max(4, localSunDir[1] * 38),
        localSunDir[2] * 38,
      );
    }

    let desiredCutaway = 0;

    if (state.mode === 'guided') {
      if (state.playing) {
        const next = Math.min(1, state.walkProgress + dt * 0.036);
        useWalkthroughStore.setState({
          walkProgress: next,
          playing: next < 1,
        });
        needsMoreFrames = true;
      }
      const targetT = useWalkthroughStore.getState().walkProgress;
      smoothWalkTRef.current += (targetT - smoothWalkTRef.current) * Math.min(1, dt * 8.5);
      const pose = sampleWalkthroughPath(smoothWalkTRef.current, BLUEPRINT_DATA);

      const targetEye = new THREE.Vector3(...pose.eye);
      const targetLook = new THREE.Vector3(...pose.look);
      eyePosRef.current.lerp(targetEye, Math.min(1, dt * 9));
      lookPosRef.current.lerp(targetLook, Math.min(1, dt * 9));
      desiredCutaway = pose.cutaway;

      if (
        Math.abs(targetT - smoothWalkTRef.current) > 0.0008 ||
        eyePosRef.current.distanceTo(targetEye) > 0.008 ||
        lookPosRef.current.distanceTo(targetLook) > 0.008
      ) {
        needsMoreFrames = true;
      }

      // Keep Free-Explore yaw/pitch seamlessly synchronized with guided camera orientation
      const viewDir = lookPosRef.current.clone().sub(eyePosRef.current).normalize();
      yawRef.current = Math.atan2(-viewDir.x, -viewDir.z);
      pitchRef.current = Math.asin(Math.max(-0.9, Math.min(0.9, viewDir.y)));

      if (pose.stage !== lastReportedStageRef.current || pose.roomId !== lastReportedRoomRef.current) {
        lastReportedStageRef.current = pose.stage;
        lastReportedRoomRef.current = pose.roomId;
        state.setLiveRoomMeta(pose.roomId, pose.stage);
      }
    } else {
      // Free Exploration Mode (Portal Waypoint Walking OR Manual WASD/Arrows with SDF Collision)
      desiredCutaway = state.cutawayOverride === 'open' ? 0.95 : 0.0;

      if (navPathRef.current.length >= 2) {
        needsMoreFrames = true;
        const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
        const rawT = Math.max(0, Math.min(1, (now - navStartMsRef.current) / navDurationMsRef.current));
        const eased = rawT < 0.5 ? 2 * rawT * rawT : 1 - (-2 * rawT + 2) ** 2 / 2;
        const pts = navPathRef.current;
        const segLens: number[] = [];
        let totalLen = 0;
        for (let i = 0; i < pts.length - 1; i += 1) {
          const l = Math.hypot(pts[i + 1].x - pts[i].x, pts[i + 1].z - pts[i].z);
          segLens.push(l);
          totalLen += l;
        }
        const targetDist = totalLen * eased;
        let accum = 0;
        let sampled = pts[pts.length - 1].clone();
        let dirVec = new THREE.Vector3(0, 0, -1);
        for (let i = 0; i < segLens.length; i += 1) {
          if (accum + segLens[i] >= targetDist || i === segLens.length - 1) {
            const u = segLens[i] > 1e-4 ? Math.max(0, Math.min(1, (targetDist - accum) / segLens[i])) : 1;
            sampled.lerpVectors(pts[i], pts[i + 1], u);
            dirVec.subVectors(pts[i + 1], pts[i]);
            break;
          }
          accum += segLens[i];
        }
        eyePosRef.current.set(sampled.x, 1.58, sampled.z);

        if (rawT >= 1) {
          navPathRef.current = [];
          if (navFinalLookRef.current) {
            const fDir = navFinalLookRef.current.clone().sub(eyePosRef.current).normalize();
            yawRef.current = Math.atan2(-fDir.x, -fDir.z);
            pitchRef.current = Math.asin(Math.max(-0.45, Math.min(0.42, fDir.y)));
          }
        } else if (dirVec.lengthSq() > 1e-4) {
          const targetYaw = Math.atan2(-dirVec.x, -dirVec.z);
          const diff = Math.atan2(Math.sin(targetYaw - yawRef.current), Math.cos(targetYaw - yawRef.current));
          yawRef.current += diff * Math.min(1, dt * 10);
          pitchRef.current += (0 - pitchRef.current) * Math.min(1, dt * 8);
        }
      } else {
        const keys = keysPressedRef.current;
        if (keys.has('arrowleft')) yawRef.current += 1.65 * dt;
        if (keys.has('arrowright')) yawRef.current -= 1.65 * dt;

        let fwd = 0;
        let strafe = 0;
        if (keys.has('w') || keys.has('arrowup')) fwd += 1;
        if (keys.has('s') || keys.has('arrowdown')) fwd -= 1;
        if (keys.has('d')) strafe += 1;
        if (keys.has('a')) strafe -= 1;
        if (keys.size > 0 || draggingRef.current) {
          needsMoreFrames = true;
        }

        if (fwd !== 0 || strafe !== 0) {
          const fx = -Math.sin(yawRef.current);
          const fz = -Math.cos(yawRef.current);
          const rx = Math.cos(yawRef.current);
          const rz = -Math.sin(yawRef.current);
          const mx = fx * fwd + rx * strafe;
          const mz = fz * fwd + rz * strafe;
          const mlen = Math.hypot(mx, mz) || 1;
          const speed = 2.65 * dt;
          const [nx, nz] = resolveWalkthroughCollision(
            eyePosRef.current.x + (mx / mlen) * speed,
            eyePosRef.current.z + (mz / mlen) * speed,
            eyePosRef.current.x,
            eyePosRef.current.z,
            BLUEPRINT_DATA,
          );
          eyePosRef.current.set(nx, 1.58, nz);
        }
      }

      const cosP = Math.cos(pitchRef.current);
      const lookDir = new THREE.Vector3(
        -Math.sin(yawRef.current) * cosP,
        Math.sin(pitchRef.current),
        -Math.cos(yawRef.current) * cosP,
      );
      lookPosRef.current.copy(eyePosRef.current).add(lookDir);

      const liveRm = detectRoomAtPosition(eyePosRef.current.x, eyePosRef.current.z, BLUEPRINT_DATA);
      const nextStageTitle = liveRm ? `${liveRm.name} · Free Walkthrough` : 'Free Walkthrough';
      if (
        (liveRm && liveRm.id !== lastReportedRoomRef.current) ||
        lastReportedStageRef.current !== nextStageTitle
      ) {
        lastReportedRoomRef.current = liveRm?.id ?? lastReportedRoomRef.current;
        lastReportedStageRef.current = nextStageTitle;
        state.setLiveRoomMeta(liveRm?.id ?? null, nextStageTitle);
      }
    }

    // Apply camera transform
    camera.position.copy(eyePosRef.current);
    camera.lookAt(lookPosRef.current);

    // Cutaway Wall Restoration & Ceiling Fade driven cleanly by camera descent altitude
    const targetWallScale =
      state.cutawayOverride === 'open' ? 0.48 : 1.0 - Math.max(0, Math.min(1, desiredCutaway)) * 0.52;
    wallScaleRef.current += (targetWallScale - wallScaleRef.current) * Math.min(1, dt * 8.0);

    const ceilTarget =
      state.cutawayOverride === 'open' || camera.position.y > 3.15
        ? 0.0
        : Math.max(0, Math.min(1, (3.0 - camera.position.y) / 0.85));
    if (camera.position.y > 3.15) {
      ceilAlphaRef.current = 0.0;
    } else {
      ceilAlphaRef.current += (ceilTarget - ceilAlphaRef.current) * Math.min(1, dt * 10.0);
    }

    for (const wName of ['Apt3C_Walls_External', 'Apt3C_Walls_Internal', 'Apt3C_Columns'] as const) {
      const wn = nodes[wName];
      if (wn) wn.scale.y = wallScaleRef.current;
    }

    const ceilNode = nodes.Apt3C_Ceiling;
    if (ceilNode) {
      ceilNode.visible = ceilAlphaRef.current > 0.02;
      ceilNode.position.y = (1 - ceilAlphaRef.current) * 0.45;
      setMeshOpacity(ceilNode, ceilAlphaRef.current);
    }

    // Show exterior courtyard & Sector 59 skyline cleanly only once camera enters or hovers close to apartment (hiding in tall Dollhouse overview so nothing blocks maquette silhouette)
    if (horizonGroupRef.current) {
      horizonGroupRef.current.visible = camera.position.y <= 3.6 && desiredCutaway < 0.35;
    }

    // Update live 60fps Mini-Map Camera Dot & 62° FOV Radar Cone SVG transform
    const radarEl = minimapFovRef.current;
    if (radarEl) {
      const lx = lookPosRef.current.x - eyePosRef.current.x;
      const lz = lookPosRef.current.z - eyePosRef.current.z;
      const headingDeg = Math.atan2(lx, -lz) * (180 / Math.PI);
      radarEl.setAttribute(
        'transform',
        `translate(${eyePosRef.current.x.toFixed(2)} ${eyePosRef.current.z.toFixed(2)}) rotate(${headingDeg.toFixed(1)})`,
      );
    }

    if (
      Math.abs(targetWallScale - wallScaleRef.current) > 0.004 ||
      (camera.position.y <= 3.15 && Math.abs(ceilTarget - ceilAlphaRef.current) > 0.004)
    ) {
      needsMoreFrames = true;
    }

    if (needsMoreFrames) {
      frameState.invalidate();
    }
  });

  const isNight = timeOfDay === 'nighttime';
  const warmMult = solar.interiorLightMult;

  return (
    <>
      <SolarSkyDome
        topColor={solar.skyTopColor}
        horizonColor={solar.skyHorizonColor}
        sunColor={solar.sunColor}
        sunDir={localSunDir}
        isNight={isNight}
      />
      <fog attach="fog" args={[solar.skyHorizonColor, 180, 1450]} />

      <hemisphereLight
        color={solar.hemiSkyColor}
        groundColor={solar.hemiGroundColor}
        intensity={solar.hemiIntensity * 1.12}
      />

      <directionalLight
        ref={sunLightRef}
        position={[localSunDir[0] * 38, Math.max(4, localSunDir[1] * 38), localSunDir[2] * 38]}
        intensity={solar.sunIntensity}
        color={solar.sunColor}
        castShadow={hw.shadows}
        shadow-mapSize={[hw.shadowMapSize, hw.shadowMapSize]}
        shadow-bias={-0.0007}
        shadow-normalBias={0.028}
        shadow-camera-left={-11}
        shadow-camera-right={11}
        shadow-camera-top={11}
        shadow-camera-bottom={-11}
      />

      {/* Soft architectural cove bounce fill (no shadow map cost) + warm luminaire glow */}
      <pointLight
        position={[0.2, 2.72, -0.4]}
        color={isNight ? '#ffdfba' : '#fff3e2'}
        intensity={isNight ? 16 * warmMult : 12 + warmMult * 8}
        distance={20}
        decay={1.2}
      />
      <pointLight position={[-0.6, 2.55, -1.8]} color="#ffe2b0" intensity={18 * warmMult} distance={14} decay={1.45} />
      <pointLight position={[1.4, 2.50, 1.8]} color="#ffdfa6" intensity={14 * warmMult} distance={13} decay={1.45} />

      {/* Floor-specific verified exterior site horizon aligned below L-balcony */}
      {hw.allowHorizonInWalkthrough && (
        <group ref={horizonGroupRef} visible={false}>
          <Suspense fallback={null}>
            <VerifiedExteriorHorizon
              towerId={balconyCtx.towerId}
              floor={balconyCtx.floor}
              wingOffsetXZ={balconyCtx.worldOffsetXZ}
              heightAboveRoadM={balconyCtx.heightAboveRoadM}
              bearingDeg={balconyCtx.bearingDeg}
              usesFallbackBay={balconyCtx.usesFallbackBay}
              visible
              lightingMode={isNight || timeOfDay === 'sunset' ? 'dusk' : 'daylight'}
            />
          </Suspense>
        </group>
      )}

      {/* Main Type 3C Apartment with Clickable Walk-To Floor Planes */}
      <group>
        <primitive object={clonedApt} />
        <group position={[0, 0.032, 0]}>
          {BLUEPRINT_DATA.rooms.map((rm: BlueprintRoom) => {
            const isActive = currentRoomId === rm.id;
            return (
              <mesh
                key={rm.id}
                position={[rm.centerXZ[0], 0, rm.centerXZ[1]]}
                rotation={[-Math.PI / 2, 0, 0]}
                onClick={(e) => {
                  if (mode === 'free') {
                    e.stopPropagation();
                    navigateToRoom(rm.id);
                  }
                }}
              >
                <planeGeometry args={[Math.max(0.5, rm.widthM - 0.14), Math.max(0.5, rm.depthM - 0.14)]} />
                <meshBasicMaterial
                  color="#d8bd8a"
                  transparent
                  opacity={isActive && mode === 'free' ? 0.08 : 0.0}
                  depthWrite={false}
                />
              </mesh>
            );
          })}
        </group>
      </group>
    </>
  );
}
