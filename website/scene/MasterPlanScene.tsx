import { Component, Suspense, useEffect, useMemo, useRef } from 'react';
import type { ReactNode } from 'react';
import { useFrame } from '@react-three/fiber';
import type { ThreeEvent } from '@react-three/fiber';
import { useGLTF } from '@react-three/drei';
import * as THREE from 'three';
import type { TowerId } from '../data/types';
import { projectData, useElevateStore } from '../store/useElevateStore';
import {
  FLOOR_BASE_Y,
  FLOOR_HEIGHT_STEP,
  LIGHTING_PROFILES,
  STUDIO_MATERIALS,
} from './materials';

const MODEL_PATH = '/assets/models/elevate_master_schematic.glb';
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
        entry.baseY + (isSelectedTower ? (entry.floor - selectedFloor) * spread * 0.72 : 0);
      const targetX = entry.baseX + (isSelectedFloor ? spread * 8 : 0);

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
        } else if (mesh.name.includes('Slab') || mesh.name.includes('Mullion')) {
          mesh.material = STUDIO_MATERIALS.stone;
        } else if (entry.floor === 0) {
          mesh.material = STUDIO_MATERIALS.stilt;
        } else {
          mesh.material = STUDIO_MATERIALS.glass;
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
  const gltf = useGLTF(MODEL_PATH);
  const setModelSource = useElevateStore((s) => s.setModelSource);
  const { onPointerDown, onPointerUp } = usePickHandler();

  const { clonedScene, floorEntries } = useMemo(() => {
    const clone = gltf.scene.clone(true);
    const entries: FloorEntry[] = [];

    clone.traverse((obj) => {
      const match = FLOOR_NAME_PATTERN.exec(obj.name);
      if (match) {
        const towerId = match[1] as TowerId;
        const floor = Number(match[2]);
        const meshes: THREE.Mesh[] = [];
        obj.traverse((child) => {
          if ((child as THREE.Mesh).isMesh) {
            const mesh = child as THREE.Mesh;
            mesh.userData = { towerId, floor };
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

    return { clonedScene: clone, floorEntries: entries };
  }, [gltf.scene]);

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
    root.name = 'ProceduralSchematicRoot';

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

    addBox(root, 82, 1, 72, 0, -0.65, 0, STUDIO_MATERIALS.lawn, 'Site_Ground');
    addBox(root, 9, 0.12, 72, 39, 0, 0, STUDIO_MATERIALS.road, 'Road_GolfCourseExt');
    addBox(root, 82, 0.1, 5, 0, 0, -35, STUDIO_MATERIALS.road, 'Road_NorthSpine');
    addBox(root, 24, 0.2, 6, -3, 0, 0, STUDIO_MATERIALS.water, 'Water_CentralSpine');
    addBox(root, 9, 0.2, 10, -14, 0, 0, STUDIO_MATERIALS.water, 'Water_WestCourt');
    addBox(root, 13, 3, 9, 13, 1.5, 0, STUDIO_MATERIALS.clubhouse, 'Clubhouse_Pavilion');
    addBox(root, 15, 0.15, 9, -20, 0, 23, STUDIO_MATERIALS.deckSage, 'Landscape_Deck_West');
    addBox(root, 6, 0.15, 9, -8, 0, 23, STUDIO_MATERIALS.plazaSand, 'Landscape_Plaza');

    const treeGeo = new THREE.ConeGeometry(1.3, 3.8, 8);
    for (let i = 0; i < 44; i++) {
      const angle = (i / 44) * Math.PI * 2;
      const tree = new THREE.Mesh(treeGeo, STUDIO_MATERIALS.lawn);
      tree.name = `Tree_${String(i).padStart(2, '0')}`;
      tree.position.set(33 * Math.cos(angle), 1.9, 29 * Math.sin(angle));
      root.add(tree);
    }

    const entries: FloorEntry[] = [];
    for (const tower of projectData.towers) {
      const towerGroup = new THREE.Group();
      towerGroup.name = `Tower_${tower.id}`;
      towerGroup.position.set(tower.schematicPosition[0], 0, tower.schematicPosition[1]);
      root.add(towerGroup);

      const width = tower.id === 'C' ? 14 : 11;
      for (let n = 0; n <= tower.topRecordedFloor; n++) {
        const floorGroup = new THREE.Group();
        const baseY = n * FLOOR_HEIGHT_STEP + FLOOR_BASE_Y;
        floorGroup.name = `TW_${tower.id}_F${String(n).padStart(2, '0')}`;
        floorGroup.position.set(0, baseY, 0);
        towerGroup.add(floorGroup);

        const core = addBox(
          floorGroup,
          width,
          0.9,
          8,
          0,
          0,
          0,
          n === 0 ? STUDIO_MATERIALS.stilt : STUDIO_MATERIALS.glass,
          `${floorGroup.name}_Core`,
        );
        const slab = addBox(
          floorGroup,
          width + 0.55,
          0.18,
          8.55,
          0,
          -0.48,
          0,
          STUDIO_MATERIALS.stone,
          `${floorGroup.name}_Slab`,
        );

        const meshes: THREE.Mesh[] = [core, slab];
        for (const [idx, mx] of [-width / 2 + 0.5, 0, width / 2 - 0.5].entries()) {
          const mullion = addBox(
            floorGroup,
            0.28,
            0.94,
            8.55,
            mx,
            0,
            0,
            STUDIO_MATERIALS.stone,
            `${floorGroup.name}_Mullion_${idx}`,
          );
          meshes.push(mullion);
        }

        for (const m of meshes) {
          m.userData = { towerId: tower.id, floor: n };
        }

        entries.push({
          towerId: tower.id,
          floor: n,
          group: floorGroup,
          meshes,
          baseY,
          baseX: 0,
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
  const profile = LIGHTING_PROFILES[lightingMode];

  return (
    <>
      <color attach="background" args={[profile.background]} />
      <fog attach="fog" args={[profile.fogColor, 170, 380]} />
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
