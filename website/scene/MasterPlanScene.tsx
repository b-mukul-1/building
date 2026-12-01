import { Component, Suspense, useDeferredValue, useEffect, useMemo, useRef } from 'react';
import type { ReactNode } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import type { ThreeEvent } from '@react-three/fiber';
import { useGLTF } from '@react-three/drei';
import * as THREE from 'three';
import type { ModelLod, TowerId } from '../data/types';
import {
  computeFloorLateralExtraction,
  computeFloorVerticalPosition,
} from '../data/towerSlots';
import { projectData, useElevateStore } from '../store/useElevateStore';
import { getHardwareProfile } from '../utils/deviceTier';
import { cancelDisassemblyAnimation, playExtractFloorSequence } from './disassemblyController';
import {
  floorElevationMeters,
  LIGHTING_PROFILES,
  STUDIO_MATERIALS,
} from './materials';
import { applyExteriorPBRMaterials } from './masterMaterialEngine';

const LOD_MODEL_PATHS: Record<ModelLod, string> = {
  detailed: '/assets/models/elevate_master_detailed.glb',
  medium: '/assets/models/elevate_master_medium.glb',
  lightweight: '/assets/models/elevate_master_lightweight.glb',
};
useGLTF.setDecoderPath('/draco/');

interface FloorEntry {
  towerId: TowerId;
  floor: number;
  group: THREE.Object3D;
  meshes: THREE.Mesh[];
  baseY: number;
  baseX: number;
  baseZ: number;
}

interface MaterialPools {
  illuminatedMap: Map<string, THREE.Material>;
  fadedSameTowerMap: Map<string, THREE.Material>;
  fadedOtherTowerMap: Map<string, THREE.Material>;
  disposables: THREE.Material[];
}

const FLOOR_NAME_PATTERN = /^TW_([A-E])_F(\d{2})$/;
const WARM_GLOW_COLOR = new THREE.Color('#8e6e38');

function createMaterialPools(entries: FloorEntry[]): MaterialPools {
  const illuminatedMap = new Map<string, THREE.Material>();
  const fadedSameTowerMap = new Map<string, THREE.Material>();
  const fadedOtherTowerMap = new Map<string, THREE.Material>();
  const disposables: THREE.Material[] = [];

  for (const entry of entries) {
    for (const mesh of entry.meshes) {
      const orig = mesh.userData.originalMaterial as THREE.Material | undefined;
      if (!orig) continue;
      const key = orig.uuid;
      if (!illuminatedMap.has(key)) {
        const illum = orig.clone() as THREE.MeshStandardMaterial;
        if ('emissive' in illum) {
          if (illum.name === 'Mat_ArchGlass') {
            illum.emissiveMap = null;
          }
          illum.emissive = WARM_GLOW_COLOR.clone();
          illum.emissiveIntensity = 0.28;
        }
        illuminatedMap.set(key, illum);
        disposables.push(illum);

        const sameFaded = orig.clone() as THREE.MeshStandardMaterial;
        sameFaded.transparent = true;
        sameFaded.opacity = 1.0;
        sameFaded.depthWrite = true;
        fadedSameTowerMap.set(key, sameFaded);
        disposables.push(sameFaded);

        const otherFaded = orig.clone() as THREE.MeshStandardMaterial;
        otherFaded.transparent = true;
        otherFaded.opacity = 1.0;
        otherFaded.depthWrite = true;
        fadedOtherTowerMap.set(key, otherFaded);
        disposables.push(otherFaded);
      }
    }
  }

  return { illuminatedMap, fadedSameTowerMap, fadedOtherTowerMap, disposables };
}

function useFloorAnimation(entries: FloorEntry[], pools: MaterialPools) {
  useFrame((frameState, delta) => {
    const dt = Math.min(delta, 0.05);
    const state = useElevateStore.getState();
    const selectedTower = state.tower;
    const selectedFloor = state.floor;
    const spread = state.spread;
    const reducedMotion = state.reducedMotion;
    const isDissolved = spread > 0.04;
    let needsMoreFrames = false;

    // Fade opacities driven cleanly by disassembly spread
    const targetSameTowerOpacity = Math.max(0.16, 1.0 - spread * 0.84);
    const targetOtherTowerOpacity = Math.max(0.24, 1.0 - spread * 0.76);
    const targetEmissiveIntensity = spread > 0.05 ? 0.34 + spread * 0.38 : 0.22;

    for (const mat of pools.fadedSameTowerMap.values()) {
      const std = mat as THREE.MeshStandardMaterial;
      std.opacity = reducedMotion
        ? targetSameTowerOpacity
        : THREE.MathUtils.damp(std.opacity, targetSameTowerOpacity, 10, dt);
      std.depthWrite = std.opacity > 0.85;
      if (!reducedMotion && Math.abs(std.opacity - targetSameTowerOpacity) > 0.002) {
        needsMoreFrames = true;
      }
    }

    for (const mat of pools.fadedOtherTowerMap.values()) {
      const std = mat as THREE.MeshStandardMaterial;
      std.opacity = reducedMotion
        ? targetOtherTowerOpacity
        : THREE.MathUtils.damp(std.opacity, targetOtherTowerOpacity, 10, dt);
      std.depthWrite = std.opacity > 0.85;
      if (!reducedMotion && Math.abs(std.opacity - targetOtherTowerOpacity) > 0.002) {
        needsMoreFrames = true;
      }
    }

    for (const mat of pools.illuminatedMap.values()) {
      const std = mat as THREE.MeshStandardMaterial;
      if ('emissiveIntensity' in std) {
        std.emissiveIntensity = reducedMotion
          ? targetEmissiveIntensity
          : THREE.MathUtils.damp(std.emissiveIntensity, targetEmissiveIntensity, 10, dt);
        if (!reducedMotion && Math.abs(std.emissiveIntensity - targetEmissiveIntensity) > 0.003) {
          needsMoreFrames = true;
        }
      }
    }

    for (const entry of entries) {
      const isSelectedTower = entry.towerId === selectedTower;
      const isSelectedFloor = isSelectedTower && entry.floor === selectedFloor;

      const desiredWorldY = computeFloorVerticalPosition(
        entry.floor,
        selectedFloor,
        isSelectedTower,
        spread,
      );
      const [extX, extZ] = computeFloorLateralExtraction(
        entry.towerId,
        entry.floor,
        selectedFloor,
        isSelectedTower,
        spread,
      );

      // Note: floor nodes live under Tower_X; keep relative offset from base position
      const targetY =
        desiredWorldY + (entry.baseY - (entry.floor === 0 ? 0 : 9.0 + (entry.floor - 1) * 3.35));
      const targetX = entry.baseX + extX;
      const targetZ = entry.baseZ + extZ;

      if (reducedMotion) {
        entry.group.position.set(targetX, targetY, targetZ);
      } else {
        entry.group.position.x = THREE.MathUtils.damp(entry.group.position.x, targetX, 9, dt);
        entry.group.position.y = THREE.MathUtils.damp(entry.group.position.y, targetY, 9, dt);
        entry.group.position.z = THREE.MathUtils.damp(entry.group.position.z, targetZ, 9, dt);
        if (
          Math.abs(entry.group.position.x - targetX) > 0.01 ||
          Math.abs(entry.group.position.y - targetY) > 0.01 ||
          Math.abs(entry.group.position.z - targetZ) > 0.01
        ) {
          needsMoreFrames = true;
        }
      }

      for (const mesh of entry.meshes) {
        const orig = mesh.userData.originalMaterial as THREE.Material | undefined;
        if (!orig) continue;
        if (isSelectedFloor) {
          mesh.material = pools.illuminatedMap.get(orig.uuid) ?? STUDIO_MATERIALS.activeGold;
        } else if (isDissolved) {
          mesh.material = isSelectedTower
            ? pools.fadedSameTowerMap.get(orig.uuid) ?? orig
            : pools.fadedOtherTowerMap.get(orig.uuid) ?? orig;
        } else {
          mesh.material = orig;
        }
      }
    }

    if (needsMoreFrames) {
      frameState.invalidate();
    }
  });
}

function usePickHandler() {
  const pointerDownPos = useRef<[number, number] | null>(null);

  const onPointerOver = (e: ThreeEvent<PointerEvent>) => {
    const hit = e.object.userData as { towerId?: TowerId; floor?: number };
    if (hit.towerId && typeof hit.floor === 'number') {
      e.stopPropagation();
      document.body.style.cursor = 'pointer';
    }
  };

  const onPointerOut = () => {
    document.body.style.cursor = '';
  };

  const onPointerDown = (e: ThreeEvent<PointerEvent>) => {
    pointerDownPos.current = [e.clientX, e.clientY];
  };

  const onPointerUp = (e: ThreeEvent<PointerEvent>) => {
    if (!pointerDownPos.current) return;
    const dist = Math.hypot(
      e.clientX - pointerDownPos.current[0],
      e.clientY - pointerDownPos.current[1],
    );
    pointerDownPos.current = null;
    if (dist > 7) return;

    const hit = e.object.userData as { towerId?: TowerId; floor?: number };
    if (hit.towerId && typeof hit.floor === 'number') {
      e.stopPropagation();
      cancelDisassemblyAnimation();
      playExtractFloorSequence(hit.towerId, hit.floor, { jumpToExplore: true });
    }
  };

  return { onPointerOver, onPointerOut, onPointerDown, onPointerUp };
}

function BlenderMasterPlan() {
  const { invalidate } = useThree();
  const modelLod = useElevateStore((s) => s.modelLod);
  const userLodOverride = useElevateStore((s) => s.userLodOverride);
  const deferredLod = useDeferredValue(modelLod);
  const hw = useMemo(() => getHardwareProfile(), []);
  const resolvedLod: ModelLod =
    userLodOverride || hw.allowDetailedLod
      ? deferredLod
      : hw.isLowSpec
        ? 'lightweight'
        : deferredLod === 'detailed'
          ? 'medium'
          : deferredLod;
  const sector59Loaded = useElevateStore((s) => s.sector59Loaded);
  const lightingMode = useElevateStore((s) => s.lightingMode);
  const gltf = useGLTF(LOD_MODEL_PATHS[resolvedLod]);
  const setModelSource = useElevateStore((s) => s.setModelSource);
  const { onPointerOver, onPointerOut, onPointerDown, onPointerUp } = usePickHandler();

  const { clonedScene, floorEntries, pools, horizonObj } = useMemo(() => {
    const clone = gltf.scene.clone(true);
    const entries: FloorEntry[] = [];
    let horizon: THREE.Object3D | null = null;

    clone.traverse((obj) => {
      if (obj.name === 'Site_Terrain_Horizon') {
        horizon = obj;
      }
      const match = FLOOR_NAME_PATTERN.exec(obj.name);
      if (match) {
        const towerId = match[1] as TowerId;
        const floor = Number(match[2]);
        const meshes: THREE.Mesh[] = [];
        obj.traverse((child) => {
          if ((child as THREE.Mesh).isMesh) {
            const mesh = child as THREE.Mesh;
            mesh.userData = {
              towerId,
              floor,
              originalMaterial: mesh.material,
            };
            meshes.push(mesh);
          }
        });
        entries.push({
          towerId,
          floor,
          group: obj,
          meshes,
          baseY: obj.position.y,
          baseX: obj.position.x,
          baseZ: obj.position.z,
        });
      }
    });

    const materialPools = createMaterialPools(entries);
    return {
      clonedScene: clone,
      floorEntries: entries,
      pools: materialPools,
      horizonObj: horizon as THREE.Object3D | null,
    };
  }, [gltf.scene]);

  useEffect(() => {
    return () => {
      document.body.style.cursor = '';
      for (const m of pools.disposables) {
        m.dispose();
      }
    };
  }, [pools]);

  useEffect(() => {
    if (horizonObj) {
      horizonObj.visible = !sector59Loaded;
    }
  }, [horizonObj, sector59Loaded]);

  useEffect(() => {
    applyExteriorPBRMaterials(clonedScene, lightingMode, invalidate);
    const isDusk = lightingMode === 'dusk';
    for (const entry of floorEntries) {
      for (const mesh of entry.meshes) {
        const orig = mesh.userData.originalMaterial as THREE.MeshStandardMaterial | undefined;
        if (orig && orig.name === 'Mat_ArchGlass') {
          if (isDusk) {
            orig.emissive.set('#ffc884');
            orig.emissiveIntensity = 1.35;
            orig.color.set('#8ba2b4');
          } else {
            orig.map = null;
            orig.emissiveMap = null;
            orig.emissive.set('#58758a');
            orig.emissiveIntensity = 0.24;
            orig.color.set('#9cb6c9');
          }
          orig.needsUpdate = true;
        }
      }
    }
    invalidate();
  }, [clonedScene, floorEntries, lightingMode, invalidate]);

  useEffect(() => {
    setModelSource(floorEntries.length > 0 ? 'blender-glb' : 'procedural-fallback');
  }, [floorEntries.length, setModelSource]);

  useFloorAnimation(floorEntries, pools);

  return (
    <primitive
      object={clonedScene}
      onPointerOver={onPointerOver}
      onPointerOut={onPointerOut}
      onPointerDown={onPointerDown}
      onPointerUp={onPointerUp}
    />
  );
}

function ProceduralMasterPlan() {
  const setModelSource = useElevateStore((s) => s.setModelSource);
  const { onPointerOver, onPointerOut, onPointerDown, onPointerUp } = usePickHandler();

  const { proceduralRoot, floorEntries, pools } = useMemo(() => {
    const root = new THREE.Group();
    root.name = 'ProceduralDemonstrationRoot';

    const addBox = (
      parent: THREE.Object3D,
      w: number,
      h: number,
      d: number,
      x: number,
      y: number,
      z: number,
      material: THREE.Material,
      name: string,
    ) => {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
      mesh.name = name;
      mesh.position.set(x, y, z);
      parent.add(mesh);
      return mesh;
    };

    addBox(root, 190, 1.2, 185, 0, -0.6, 0, STUDIO_MATERIALS.lawn, 'Site_Ground');
    addBox(root, 210, 0.16, 22, 0, 0.05, -96, STUDIO_MATERIALS.road, 'Road_Sector60m_North');
    addBox(root, 190, 0.14, 10, 0, 0.04, -79, STUDIO_MATERIALS.road, 'Road_Service12m_North');
    addBox(root, 6, 0.14, 180, -86, 0.04, 2, STUDIO_MATERIALS.road, 'Road_RevenueRasta_West');
    addBox(root, 21.2, 8.2, 39.3, 0, 4.1, -44, STUDIO_MATERIALS.clubhouse, 'Clubhouse_Social_G1');
    addBox(root, 14, 0.28, 48, 0, 0.14, -2, STUDIO_MATERIALS.water, 'Water_CentralSpine');
    addBox(root, 15, 0.3, 25.4, 0, 0.15, 25, STUDIO_MATERIALS.water, 'Pool_ActiveClub');
    addBox(root, 22, 8.0, 22, 62, 4.0, -60, STUDIO_MATERIALS.clubhouse, 'Commercial_Block_G1');
    addBox(root, 16, 20.0, 32, -62, 10.0, 56, STUDIO_MATERIALS.stilt, 'EWS_Block_S6');

    const treeGeo = new THREE.ConeGeometry(2.4, 7.2, 8);
    for (let i = 0; i < 48; i++) {
      const angle = (i / 48) * Math.PI * 2;
      const tree = new THREE.Mesh(treeGeo, STUDIO_MATERIALS.lawn);
      tree.name = `Tree_${String(i).padStart(2, '0')}`;
      tree.position.set(72 * Math.cos(angle), 3.6, 70 * Math.sin(angle));
      root.add(tree);
    }

    const entries: FloorEntry[] = [];
    for (const tower of projectData.towers) {
      const towerGroup = new THREE.Group();
      towerGroup.name = `Tower_${tower.id}`;
      towerGroup.position.set(tower.schematicPosition[0], 0, tower.schematicPosition[1]);
      root.add(towerGroup);

      const isWide = tower.id === 'C';
      const setback = tower.steppedSetbackFloor ?? null;

      for (let n = 0; n <= tower.topRecordedFloor; n++) {
        const floorGroup = new THREE.Group();
        const baseY = floorElevationMeters(n);
        const isStepped = setback !== null && n > setback;
        const baseX = isStepped ? (tower.id === 'A' || tower.id === 'B' ? 6.2 : -6.2) : 0;

        floorGroup.name = `TW_${tower.id}_F${String(n).padStart(2, '0')}`;
        floorGroup.position.set(baseX, baseY, 0);
        towerGroup.add(floorGroup);

        const width = isWide ? 38.8 : isStepped ? 13.5 : 26.0;
        const depth = isWide ? 24.0 : 22.0;
        const height = n === 0 ? 7.2 : 2.75;
        const glassMat = n === 0 ? STUDIO_MATERIALS.stilt : STUDIO_MATERIALS.glass;

        const core = addBox(
          floorGroup,
          width,
          height,
          depth,
          0,
          0,
          0,
          glassMat,
          `${floorGroup.name}_Core`,
        );
        const slab = addBox(
          floorGroup,
          width + 1.6,
          0.45,
          depth + 1.6,
          0,
          n === 0 ? -3.7 : -1.55,
          0,
          STUDIO_MATERIALS.stone,
          `${floorGroup.name}_Slab`,
        );

        const meshes: THREE.Mesh[] = [core, slab];
        for (const m of meshes) {
          m.userData = {
            towerId: tower.id,
            floor: n,
            originalMaterial: m.material,
          };
        }

        entries.push({
          towerId: tower.id,
          floor: n,
          group: floorGroup,
          meshes,
          baseY,
          baseX,
          baseZ: 0,
        });
      }
    }

    const materialPools = createMaterialPools(entries);
    return { proceduralRoot: root, floorEntries: entries, pools: materialPools };
  }, []);

  useEffect(() => {
    return () => {
      for (const m of pools.disposables) m.dispose();
    };
  }, [pools]);

  useEffect(() => {
    setModelSource('procedural-fallback');
  }, [setModelSource]);

  useFloorAnimation(floorEntries, pools);

  return (
    <primitive
      object={proceduralRoot}
      onPointerOver={onPointerOver}
      onPointerOut={onPointerOut}
      onPointerDown={onPointerDown}
      onPointerUp={onPointerUp}
    />
  );
}

class ModelErrorBoundary extends Component<
  { fallback: ReactNode; children: ReactNode },
  { hasError: boolean }
> {
  state = { hasError: false };

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  render() {
    if (this.state.hasError) {
      return this.props.fallback;
    }
    return this.props.children;
  }
}

export function LightingRig() {
  const lightingMode = useElevateStore((s) => s.lightingMode);
  const fogRef = useRef<THREE.Fog | null>(null);
  const profile = LIGHTING_PROFILES[lightingMode];

  useFrame((_, delta) => {
    const fog = fogRef.current;
    if (!fog) return;
    const p = useElevateStore.getState().journeyProgress;
    const targetNear = THREE.MathUtils.lerp(2400, 280, Math.pow(p, 0.72));
    const targetFar = THREE.MathUtils.lerp(11500, 1450, Math.pow(p, 0.65));
    const dt = Math.min(delta, 0.05);
    fog.near = THREE.MathUtils.damp(fog.near, targetNear, 7, dt);
    fog.far = THREE.MathUtils.damp(fog.far, targetFar, 7, dt);
  });

  return (
    <>
      <fog ref={fogRef} attach="fog" args={[profile.fogColor, 2400, 11500]} />
      <ambientLight intensity={0.44} />
      <hemisphereLight
        args={[profile.hemiSky, profile.hemiGround, profile.hemiIntensity]}
      />
      <directionalLight
        color={profile.sunColor}
        intensity={profile.sunIntensity}
        position={profile.sunPosition}
      />
    </>
  );
}

export function MasterPlanScene() {
  return (
    <ModelErrorBoundary fallback={<ProceduralMasterPlan />}>
      <Suspense fallback={<ProceduralMasterPlan />}>
        <BlenderMasterPlan />
      </Suspense>
    </ModelErrorBoundary>
  );
}
