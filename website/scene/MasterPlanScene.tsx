import { Component, Suspense, useDeferredValue, useEffect, useMemo, useRef } from 'react';
import type { ReactNode } from 'react';
import { useFrame } from '@react-three/fiber';
import type { ThreeEvent } from '@react-three/fiber';
import { useGLTF } from '@react-three/drei';
import * as THREE from 'three';
import type { ModelLod, TowerId } from '../data/types';
import { projectData, useElevateStore } from '../store/useElevateStore';
import {
  floorElevationMeters,
  LIGHTING_PROFILES,
  STUDIO_MATERIALS,
} from './materials';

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
}

const FLOOR_NAME_PATTERN = /^TW_([A-E])_F(\d{2})$/;

function useFloorAnimation(entries: FloorEntry[]) {
  const selectedTower = useElevateStore((s) => s.tower);
  const selectedFloor = useElevateStore((s) => s.floor);
  const spread = useElevateStore((s) => s.spread);
  const reducedMotion = useElevateStore((s) => s.reducedMotion);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    for (const entry of entries) {
      const isSelectedTower = entry.towerId === selectedTower;
      const isSelectedFloor = isSelectedTower && entry.floor === selectedFloor;

      const targetY =
        entry.baseY + (isSelectedTower ? (entry.floor - selectedFloor) * spread * 2.1 : 0);
      const targetX = entry.baseX + (isSelectedFloor ? spread * 18 : 0);

      if (reducedMotion) {
        entry.group.position.y = targetY;
        entry.group.position.x = targetX;
      } else {
        entry.group.position.y = THREE.MathUtils.damp(entry.group.position.y, targetY, 8, dt);
        entry.group.position.x = THREE.MathUtils.damp(entry.group.position.x, targetX, 7, dt);
      }

      for (const mesh of entry.meshes) {
        if (isSelectedFloor) {
          mesh.material = STUDIO_MATERIALS.activeGold;
        } else if (mesh.userData.originalMaterial) {
          mesh.material = mesh.userData.originalMaterial;
        }
      }
    }
  });
}

function usePickHandler() {
  const pointerDownPos = useRef<[number, number] | null>(null);
  const selectTowerAndFloor = useElevateStore((s) => s.selectTowerAndFloor);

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
      selectTowerAndFloor(hit.towerId, hit.floor);
    }
  };

  return { onPointerDown, onPointerUp };
}

function BlenderMasterPlan() {
  const modelLod = useElevateStore((s) => s.modelLod);
  const deferredLod = useDeferredValue(modelLod);
  const sector59Loaded = useElevateStore((s) => s.sector59Loaded);
  const gltf = useGLTF(LOD_MODEL_PATHS[deferredLod]);
  const setModelSource = useElevateStore((s) => s.setModelSource);
  const { onPointerDown, onPointerUp } = usePickHandler();

  const { clonedScene, floorEntries, horizonObj } = useMemo(() => {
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
        });
      }
    });

    return { clonedScene: clone, floorEntries: entries, horizonObj: horizon as THREE.Object3D | null };
  }, [gltf.scene]);

  useEffect(() => {
    if (horizonObj) {
      horizonObj.visible = !sector59Loaded;
    }
  }, [horizonObj, sector59Loaded]);

  useEffect(() => {
    setModelSource(floorEntries.length > 0 ? 'blender-glb' : 'procedural-fallback');
  }, [floorEntries.length, setModelSource]);

  useFloorAnimation(floorEntries);

  return (
    <primitive
      object={clonedScene}
      onPointerDown={onPointerDown}
      onPointerUp={onPointerUp}
    />
  );
}

function ProceduralMasterPlan() {
  const setModelSource = useElevateStore((s) => s.setModelSource);
  const { onPointerDown, onPointerUp } = usePickHandler();

  const { proceduralRoot, floorEntries } = useMemo(() => {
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

        const core = addBox(
          floorGroup,
          width,
          height,
          depth,
          0,
          0,
          0,
          n === 0 ? STUDIO_MATERIALS.stilt : STUDIO_MATERIALS.glass,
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
          m.userData = { towerId: tower.id, floor: n };
        }

        entries.push({
          towerId: tower.id,
          floor: n,
          group: floorGroup,
          meshes,
          baseY,
          baseX,
        });
      }
    }

    return { proceduralRoot: root, floorEntries: entries };
  }, []);

  useEffect(() => {
    setModelSource('procedural-fallback');
  }, [setModelSource]);

  useFloorAnimation(floorEntries);

  return (
    <primitive
      object={proceduralRoot}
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
    // Wide city visibility at high altitude -> intimate atmospheric depth in courtyard/explore
    const targetNear = THREE.MathUtils.lerp(2400, 280, Math.pow(p, 0.72));
    const targetFar = THREE.MathUtils.lerp(11500, 1450, Math.pow(p, 0.65));
    const dt = Math.min(delta, 0.05);
    fog.near = THREE.MathUtils.damp(fog.near, targetNear, 7, dt);
    fog.far = THREE.MathUtils.damp(fog.far, targetFar, 7, dt);
  });

  return (
    <>
      <color attach="background" args={[profile.background]} />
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
