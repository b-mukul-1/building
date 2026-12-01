import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { OrbitControls, useGLTF } from '@react-three/drei';
import gsap from 'gsap';
import * as THREE from 'three';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import { getBlueprintForLayout } from '../data/apartmentLayoutsBlueprint';
import { resolveFinishOption } from '../data/interiorThemes';
import type { ApartmentBlueprintData, BlueprintRoom } from '../data/types';
import { rangeProgress, useApartmentStore } from '../store/useApartmentStore';
import { useInteriorCustomizerStore, type EmptyCompareMode } from '../store/useInteriorCustomizerStore';
import { applyFinishesToApartmentScene, isSoftwareWebGL, normalizeArchitecturalGlass } from './themeMaterialEngine';
import { attachFullScreenCanvasWheelScroll, getHardwareProfile } from '../utils/deviceTier';

const APARTMENT_GLB = '/assets/models/elevate_apartment_3c.glb';

function easeOutCubic(x: number): number {
  const t = Math.max(0, Math.min(1, x));
  return 1 - (1 - t) ** 3;
}

interface ParametricResidenceProps {
  blueprint: ApartmentBlueprintData;
  finishes: ReturnType<typeof useInteriorCustomizerStore.getState>['finishes'];
  sectionEnabled: boolean;
  emptyCompareMode: EmptyCompareMode;
  clipPlane: THREE.Plane;
  emptySplitPlane: THREE.Plane;
  floorGroupRef: React.RefObject<THREE.Group | null>;
  wallGroupRef: React.RefObject<THREE.Group | null>;
  furnGroupRef: React.RefObject<THREE.Group | null>;
}

function ParametricTypologyResidence({
  blueprint,
  finishes,
  sectionEnabled,
  emptyCompareMode,
  clipPlane,
  emptySplitPlane,
  floorGroupRef,
  wallGroupRef,
  furnGroupRef,
}: ParametricResidenceProps) {
  const floorSpec = resolveFinishOption('flooring', finishes.flooring);
  const furnSpec = resolveFinishOption('furnitureStyle', finishes.furnitureStyle);
  const wallSpec = resolveFinishOption('wallColor', finishes.wallColor);
  const cabSpec = resolveFinishOption('cabinetry', finishes.cabinetry);
  const counterSpec = resolveFinishOption('countertop', finishes.countertop);
  const lightSpec = resolveFinishOption('lighting', finishes.lighting);

  const floorMainColor = floorSpec.albedoHex;
  const woodColor = furnSpec.secondaryHex ?? furnSpec.albedoHex;
  const upholsteryColor = furnSpec.albedoHex;
  const wallPaintColor = wallSpec.albedoHex;
  const cabinetColor = cabSpec.albedoHex;
  const counterColor = counterSpec.albedoHex;
  const bronzeColor = lightSpec.swatchHex;

  const structClips = sectionEnabled ? [clipPlane] : undefined;
  const furnClips = useMemo(() => {
    const planes: THREE.Plane[] = [];
    if (sectionEnabled) planes.push(clipPlane);
    if (emptyCompareMode === 'split') planes.push(emptySplitPlane);
    return planes.length > 0 ? planes : undefined;
  }, [sectionEnabled, emptyCompareMode, clipPlane, emptySplitPlane]);

  const wallSegments = useMemo(() => {
    return blueprint.walls.map((wall) => {
      const [x1, z1] = wall.p1;
      const [x2, z2] = wall.p2;
      const dx = x2 - x1;
      const dz = z2 - z1;
      const len = Math.max(0.08, Math.hypot(dx, dz));
      const mx = (x1 + x2) * 0.5;
      const mz = (z1 + z2) * 0.5;
      const angleY = -Math.atan2(dz, dx);
      return {
        id: wall.id,
        kind: wall.kind,
        len,
        thickness: wall.thicknessM,
        height: wall.heightM,
        mx,
        mz,
        angleY,
        hasAperture: wall.openings.length > 0,
      };
    });
  }, [blueprint.walls]);

  const keyRooms = useMemo(() => {
    const byId = new Map(blueprint.rooms.map((r) => [r.id, r]));
    return {
      living: byId.get('living_dining') ?? byId.get('lounge') ?? null,
      dining: byId.get('dining_room') ?? null,
      master: byId.get('master_bedroom') ?? null,
      bed2: byId.get('bedroom_2') ?? null,
      bed3: byId.get('bedroom_3') ?? null,
      bed4: byId.get('bedroom_4') ?? null,
      kitchen: byId.get('kitchen') ?? null,
    };
  }, [blueprint.rooms]);

  return (
    <group>
      {/* Structural Slab Under-Deck */}
      <mesh receiveShadow position={[0, -0.06, 0]}>
        <boxGeometry
          args={[
            blueprint.meta.boundsM.widthM + 0.45,
            0.12,
            blueprint.meta.boundsM.depthM + 0.45,
          ]}
        />
        <meshStandardMaterial
          color="#23262d"
          roughness={0.86}
          clippingPlanes={structClips}
          clipShadows
        />
      </mesh>

      {/* Stage 6: Room Flooring Zones Responsive to Marble / Wood Finishes */}
      <group ref={floorGroupRef}>
        {blueprint.rooms.map((rm) => {
          const isDeck = rm.floorMaterial === 'timber_deck' || rm.category === 'balcony';
          const isWood = rm.floorMaterial === 'wood_laminate' || rm.category === 'bedroom';
          const isTile = rm.floorMaterial === 'anti_skid_tile' || rm.floorMaterial === 'vitrified_tile';
          const col = isDeck
            ? '#74563a'
            : isWood
              ? woodColor
              : isTile
                ? '#c9c2b4'
                : floorMainColor;
          return (
            <mesh
              key={`pf-${rm.id}`}
              receiveShadow
              position={[rm.centerXZ[0], 0.015, rm.centerXZ[1]]}
            >
              <boxGeometry args={[Math.max(0.3, rm.widthM - 0.02), 0.03, Math.max(0.3, rm.depthM - 0.02)]} />
              <meshStandardMaterial
                color={col}
                roughness={isWood || isDeck ? 0.52 : 0.24}
                metalness={isTile || isDeck ? 0.04 : 0.08}
                envMapIntensity={1.15}
                clippingPlanes={structClips}
                clipShadows
              />
            </mesh>
          );
        })}
      </group>

      {/* Stage 4 & 5: Rising Structural RC Columns, Walls & Bronze Terrace Glazing */}
      <group ref={wallGroupRef}>
        {blueprint.columns.map((col) => (
          <mesh
            key={`pc-${col.id}`}
            castShadow
            receiveShadow
            position={[col.centerXZ[0], col.sizeM[1] * 0.5, col.centerXZ[1]]}
          >
            <boxGeometry args={[col.sizeM[0], col.sizeM[1], col.sizeM[2]]} />
            <meshStandardMaterial
              color={wallPaintColor}
              roughness={0.62}
              clippingPlanes={structClips}
              clipShadows
            />
          </mesh>
        ))}

        {wallSegments.map((w) =>
          w.kind === 'parapet' ? (
            <group key={`pw-${w.id}`} position={[w.mx, 0, w.mz]} rotation={[0, w.angleY, 0]}>
              <mesh position={[0, 0.52, 0]}>
                <boxGeometry args={[w.len, 1.04, 0.04]} />
                <meshPhysicalMaterial
                  color="#c9dce6"
                  transparent
                  opacity={0.34}
                  roughness={0.08}
                  metalness={0.1}
                  transmission={0.68}
                  clippingPlanes={structClips}
                />
              </mesh>
              <mesh position={[0, 1.08, 0]}>
                <boxGeometry args={[w.len + 0.04, 0.06, 0.09]} />
                <meshStandardMaterial
                  color={bronzeColor || '#9e845c'}
                  roughness={0.28}
                  metalness={0.78}
                  clippingPlanes={structClips}
                />
              </mesh>
            </group>
          ) : (
            <mesh
              key={`pw-${w.id}`}
              castShadow
              receiveShadow
              position={[w.mx, w.height * 0.5, w.mz]}
              rotation={[0, w.angleY, 0]}
            >
              <boxGeometry args={[w.len, w.height, w.thickness]} />
              <meshStandardMaterial
                color={w.kind === 'external' ? wallPaintColor : wallPaintColor}
                roughness={0.68}
                envMapIntensity={0.85}
                clippingPlanes={structClips}
                clipShadows
              />
            </mesh>
          ),
        )}
      </group>

      {/* Stage 7 & 8: Proportional Kitchen Counter & Bespoke Furniture Massing */}
      <group ref={furnGroupRef}>
        {keyRooms.kitchen && (() => {
          const k = keyRooms.kitchen;
          return (
            <group position={[k.centerXZ[0], 0, k.centerXZ[1]]}>
              <mesh castShadow receiveShadow position={[0, 0.44, -k.depthM * 0.25]}>
                <boxGeometry args={[Math.max(1.2, k.widthM * 0.72), 0.86, 0.65]} />
                <meshStandardMaterial color={cabinetColor} roughness={0.44} clippingPlanes={furnClips} />
              </mesh>
              <mesh castShadow position={[0, 0.89, -k.depthM * 0.25]}>
                <boxGeometry args={[Math.max(1.24, k.widthM * 0.74), 0.05, 0.68]} />
                <meshStandardMaterial color={counterColor} roughness={0.18} clippingPlanes={furnClips} />
              </mesh>
            </group>
          );
        })()}

        {keyRooms.living && (() => {
          const liv = keyRooms.living;
          return (
            <group position={[liv.centerXZ[0], 0, liv.centerXZ[1]]}>
              <mesh receiveShadow position={[0, 0.04, 0]}>
                <boxGeometry args={[Math.min(2.9, liv.widthM * 0.7), 0.025, Math.min(3.8, liv.depthM * 0.65)]} />
                <meshStandardMaterial color="#b7afa2" roughness={0.92} clippingPlanes={furnClips} />
              </mesh>
              <mesh castShadow receiveShadow position={[-liv.widthM * 0.14, 0.26, -liv.depthM * 0.12]}>
                <boxGeometry args={[Math.min(2.3, liv.widthM * 0.56), 0.44, 0.92]} />
                <meshStandardMaterial color={upholsteryColor} roughness={0.68} clippingPlanes={furnClips} />
              </mesh>
              <mesh castShadow position={[0.1, 0.2, 0.45]}>
                <boxGeometry args={[1.15, 0.34, 0.68]} />
                <meshStandardMaterial color={counterColor} roughness={0.22} clippingPlanes={furnClips} />
              </mesh>
            </group>
          );
        })()}

        {keyRooms.dining && (
          <group position={[keyRooms.dining.centerXZ[0], 0, keyRooms.dining.centerXZ[1]]}>
            <mesh castShadow position={[0, 0.39, 0]}>
              <boxGeometry args={[1.9, 0.76, 0.96]} />
              <meshStandardMaterial color={counterColor} roughness={0.24} clippingPlanes={furnClips} />
            </mesh>
          </group>
        )}

        {[keyRooms.master, keyRooms.bed2, keyRooms.bed3, keyRooms.bed4]
          .filter((r): r is BlueprintRoom => Boolean(r))
          .map((br) => (
            <group key={`pbed-${br.id}`} position={[br.centerXZ[0], 0, br.centerXZ[1]]}>
              <mesh castShadow receiveShadow position={[0, 0.24, 0]}>
                <boxGeometry
                  args={[
                    br.id === 'master_bedroom' ? 1.95 : 1.65,
                    0.42,
                    br.id === 'master_bedroom' ? 2.15 : 2.0,
                  ]}
                />
                <meshStandardMaterial color="#d9d1c5" roughness={0.82} clippingPlanes={furnClips} />
              </mesh>
              <mesh castShadow position={[0, 0.56, -0.96]}>
                <boxGeometry
                  args={[br.id === 'master_bedroom' ? 2.15 : 1.75, 0.96, 0.12]}
                />
                <meshStandardMaterial color={woodColor} roughness={0.5} clippingPlanes={furnClips} />
              </mesh>
            </group>
          ))}
      </group>
    </group>
  );
}

function setGroupOpacity(obj: THREE.Object3D | undefined, opacity: number, skipFade = false) {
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
      if (skipFade || clamped >= 0.96) {
        mat.transparent = baseOp < 0.99;
        mat.opacity = baseOp;
        mat.depthWrite = baseOp >= 0.99;
        return;
      }
      const nextOp = baseOp * clamped;
      mat.transparent = baseOp < 0.99 || clamped < 0.96;
      mat.opacity = nextOp;
      mat.depthWrite = nextOp > 0.88;
    });
  });
}

interface ApartmentInteriorSceneProps {
  pinContainerRef: React.RefObject<HTMLDivElement | null>;
}

export function ApartmentInteriorScene({ pinContainerRef }: ApartmentInteriorSceneProps) {
  const { camera, gl, invalidate } = useThree();
  const gltf = useGLTF(APARTMENT_GLB);
  const hw = useMemo(() => getHardwareProfile(), []);
  const controlsRef = useRef<OrbitControlsImpl | null>(null);
  const aptRootRef = useRef<THREE.Group>(null);
  const ghostPlateRef = useRef<THREE.Group>(null);
  const cadLineGroupRef = useRef<THREE.Group>(null);
  const camTweenRef = useRef<gsap.core.Tween | null>(null);

  const smoothProgressRef = useRef(useApartmentStore.getState().buildProgress);
  const projVecRef = useRef(new THREE.Vector3());
  const clipPlaneRef = useRef(new THREE.Plane(new THREE.Vector3(0, -1, 0), 999));
  const emptySplitPlaneRef = useRef(new THREE.Plane(new THREE.Vector3(-1, 0, 0), 999));

  const warmLivLightRef = useRef<THREE.PointLight>(null);
  const paramFloorGroupRef = useRef<THREE.Group>(null);
  const paramWallGroupRef = useRef<THREE.Group>(null);
  const paramFurnGroupRef = useRef<THREE.Group>(null);
  const orbitTimerRef = useRef<number | null>(null);
  const swDprAppliedRef = useRef(false);

  const activeLayoutId = useApartmentStore((s) => s.activeLayoutId);
  const blueprintData = useMemo(() => getBlueprintForLayout(activeLayoutId), [activeLayoutId]);

  const selectedRoomId = useApartmentStore((s) => s.selectedRoomId);
  const hoveredRoomId = useApartmentStore((s) => s.hoveredRoomId);
  const wallMode = useApartmentStore((s) => s.wallMode);
  const emptyMode = useApartmentStore((s) => s.emptyMode);
  const sectionEnabled = useApartmentStore((s) => s.sectionEnabled);
  const sectionAxis = useApartmentStore((s) => s.sectionAxis);
  const sectionCutValue = useApartmentStore((s) => s.sectionCutValue);
  const cameraPreset = useApartmentStore((s) => s.cameraPreset);
  const lightingPreset = useApartmentStore((s) => s.lightingPreset);
  const revision = useApartmentStore((s) => s.revision);
  const buildProgress = useApartmentStore((s) => s.buildProgress);

  const finishes = useInteriorCustomizerStore((s) => s.finishes);
  const emptyCompareMode = useInteriorCustomizerStore((s) => s.emptyCompareMode);
  const compareSplitPct = useInteriorCustomizerStore((s) => s.compareSplitPct);
  const measureActive = useInteriorCustomizerStore((s) => s.measureActive);
  const measurePointsXZ = useInteriorCustomizerStore((s) => s.measurePointsXZ);
  const addMeasurePointXZ = useInteriorCustomizerStore((s) => s.addMeasurePointXZ);

  const setSelectedRoomId = useApartmentStore((s) => s.setSelectedRoomId);
  const setHoveredRoomId = useApartmentStore((s) => s.setHoveredRoomId);
  const setUserInteracting = useApartmentStore((s) => s.setUserInteracting);

  // Clone GLB materials per layer so each stage can fade independently without 200+ redundant shader clones
  const { clonedScene, nodesByName, clonedMaterials, furnMaterialSet } = useMemo(() => {
    const root = gltf.scene.clone(true);
    const map: Record<string, THREE.Object3D> = {};
    const matsToDispose: THREE.Material[] = [];
    const furnSet = new Set<THREE.Material>();
    const layerPool = new Map<string, THREE.Material>();

    root.traverse((obj) => {
      if (obj.name.startsWith('Apt3C_')) {
        map[obj.name] = obj;
      }
      const mesh = obj as THREE.Mesh;
      if (!mesh.isMesh) return;

      let cur: THREE.Object3D | null = obj;
      let layerTag = 'root';
      let isFurnishedGroup = false;
      while (cur && cur !== root) {
        if (
          cur.name === 'Apt3C_Furniture' ||
          cur.name === 'Apt3C_Decor_Lighting'
        ) {
          isFurnishedGroup = true;
        }
        if (layerTag === 'root' && cur.name.startsWith('Apt3C_')) {
          layerTag = cur.name;
        }
        cur = cur.parent;
      }

      mesh.castShadow = true;
      mesh.receiveShadow = true;
      const cloneMat = (m: THREE.Material): THREE.Material => {
        const key = `${layerTag}:${m.uuid}:${isFurnishedGroup ? 1 : 0}`;
        const existing = layerPool.get(key);
        if (existing) return existing;

        const c = m.clone();
        normalizeArchitecturalGlass(c);
        const std = c as THREE.MeshStandardMaterial;
        std.userData.baseOpacity = std.opacity ?? 1;
        std.clippingPlanes = null;
        std.clipShadows = true;
        layerPool.set(key, c);
        matsToDispose.push(c);
        if (isFurnishedGroup) furnSet.add(c);
        return c;
      };
      mesh.material = Array.isArray(mesh.material)
        ? mesh.material.map(cloneMat)
        : cloneMat(mesh.material);
    });

    return {
      clonedScene: root,
      nodesByName: map,
      clonedMaterials: matsToDispose,
      furnMaterialSet: furnSet,
    };
  }, [gltf.scene]);

  useEffect(() => {
    if (nodesByName.Apt3C_Ceiling) {
      nodesByName.Apt3C_Ceiling.visible = false;
    }
    clonedScene.visible = activeLayoutId === '3C';
    applyFinishesToApartmentScene(clonedScene, finishes, invalidate);
    invalidate();
  }, [clonedScene, nodesByName, finishes, activeLayoutId, invalidate]);

  useEffect(() => {
    const dom = gl.domElement;
    dom.style.touchAction = 'pan-y';
    const onWheelCapture = (ev: WheelEvent) => {
      if (controlsRef.current) {
        controlsRef.current.enableZoom = ev.ctrlKey || ev.metaKey;
      }
    };
    dom.addEventListener('wheel', onWheelCapture, { capture: true, passive: true });
    const detachScroll = attachFullScreenCanvasWheelScroll(dom);
    return () => {
      detachScroll();
      dom.removeEventListener('wheel', onWheelCapture, { capture: true });
    };
  }, [gl]);

  useEffect(() => {
    return () => {
      if (orbitTimerRef.current !== null && typeof window !== 'undefined') {
        window.clearTimeout(orbitTimerRef.current);
        orbitTimerRef.current = null;
      }
      clonedMaterials.forEach((m) => m.dispose());
    };
  }, [clonedMaterials]);

  // Build 3D CAD linework directly from shared blueprint dataset for Stage 2 draw-on
  const { cadGeo, cadLineCount, cadMat } = useMemo(() => {
    const positions: number[] = [];
    const y = 0.036;

    for (const wall of blueprintData.walls) {
      const [x1, z1] = wall.p1;
      const [x2, z2] = wall.p2;
      const wlen = Math.hypot(x2 - x1, z2 - z1);
      if (wlen < 0.05) continue;
      const nx = (-(z2 - z1) / wlen) * (wall.thicknessM * 0.5);
      const nz = ((x2 - x1) / wlen) * (wall.thicknessM * 0.5);

      positions.push(x1 + nx, y, z1 + nz, x2 + nx, y, z2 + nz);
      positions.push(x1 - nx, y, z1 - nz, x2 - nx, y, z2 - nz);
      positions.push(x1 + nx, y, z1 + nz, x1 - nx, y, z1 - nz);
      positions.push(x2 + nx, y, z2 + nz, x2 - nx, y, z2 - nz);
    }

    for (const col of blueprintData.columns) {
      const [cx, cz] = col.centerXZ;
      const hw = col.sizeM[0] * 0.5;
      const hd = col.sizeM[2] * 0.5;
      const pts: [number, number][] = [
        [cx - hw, cz - hd],
        [cx + hw, cz - hd],
        [cx + hw, cz + hd],
        [cx - hw, cz + hd],
      ];
      for (let i = 0; i < 4; i += 1) {
        const a = pts[i];
        const b = pts[(i + 1) % 4];
        positions.push(a[0], y + 0.004, a[1], b[0], y + 0.004, b[1]);
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    const mat = new THREE.LineBasicMaterial({
      color: '#d8bd8a',
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
    });
    return {
      cadGeo: geo,
      cadLineCount: positions.length / 3,
      cadMat: mat,
    };
  }, [blueprintData]);

  useEffect(() => {
    return () => {
      cadGeo.dispose();
      cadMat.dispose();
    };
  }, [cadGeo, cadMat]);

  // Synchronize live WebGL section plane & split Empty-Home comparison plane dynamically
  useEffect(() => {
    const plane = clipPlaneRef.current;
    if (!sectionEnabled) {
      plane.set(new THREE.Vector3(0, -1, 0), 999);
    } else if (sectionAxis === 'y') {
      plane.set(new THREE.Vector3(0, -1, 0), sectionCutValue);
    } else {
      plane.set(new THREE.Vector3(-1, 0, 0), sectionCutValue);
    }

    const splitPlane = emptySplitPlaneRef.current;
    const isSplit = emptyCompareMode === 'split';
    if (!isSplit) {
      splitPlane.set(new THREE.Vector3(-1, 0, 0), 999);
    } else {
      const { minX, maxX } = blueprintData.meta.boundsM;
      const cutX = minX + (maxX - minX) * (compareSplitPct / 100);
      splitPlane.set(new THREE.Vector3(-1, 0, 0), cutX);
    }

    for (const m of clonedMaterials) {
      const std = m as THREE.MeshStandardMaterial;
      const isFurn = furnMaterialSet.has(m);
      const nextPlanes: THREE.Plane[] = [];
      if (sectionEnabled) nextPlanes.push(plane);
      if (isSplit && isFurn) nextPlanes.push(splitPlane);
      const hadPlanes = Boolean(std.clippingPlanes && std.clippingPlanes.length > 0);
      const hasPlanes = nextPlanes.length > 0;
      std.clippingPlanes = hasPlanes ? nextPlanes : null;
      if (hadPlanes !== hasPlanes) {
        std.needsUpdate = true;
      }
    }
    invalidate();
  }, [
    blueprintData,
    sectionEnabled,
    sectionAxis,
    sectionCutValue,
    emptyCompareMode,
    compareSplitPct,
    clonedMaterials,
    furnMaterialSet,
    invalidate,
  ]);

  // GSAP Smooth Camera Framing when Preset, Layout, or Room Selection changes
  useEffect(() => {
    const controls = controlsRef.current;
    if (!controls) return;
    camTweenRef.current?.kill();

    let nextCam =
      activeLayoutId === '4'
        ? new THREE.Vector3(-14.2, 13.4, 15.2)
        : new THREE.Vector3(-11.5, 11.2, 12.6);
    let nextTarget = new THREE.Vector3(0.0, 0.8, 0.0);

    if (cameraPreset === 'top') {
      nextCam = new THREE.Vector3(0.0, activeLayoutId === '4' ? 24.5 : 21.8, 0.25);
      nextTarget = new THREE.Vector3(0.0, 0.0, 0.0);
    } else if (cameraPreset === 'room' && selectedRoomId) {
      const rm = blueprintData.rooms.find((r) => r.id === selectedRoomId);
      if (rm) {
        const [rx, rz] = rm.centerXZ;
        const span = Math.max(rm.widthM, rm.depthM, 2.8);
        nextTarget = new THREE.Vector3(rx, 0.85, rz);
        const dirSignZ = rz > 1.5 ? -1 : 1;
        nextCam = new THREE.Vector3(
          rx - span * 0.72,
          2.8 + span * 0.85,
          rz + dirSignZ * (2.6 + span * 0.75),
        );
      }
    }

    const proxy = {
      cx: camera.position.x,
      cy: camera.position.y,
      cz: camera.position.z,
      tx: controls.target.x,
      ty: controls.target.y,
      tz: controls.target.z,
    };

    camTweenRef.current = gsap.to(proxy, {
      cx: nextCam.x,
      cy: nextCam.y,
      cz: nextCam.z,
      tx: nextTarget.x,
      ty: nextTarget.y,
      tz: nextTarget.z,
      duration: 0.95,
      ease: 'power3.out',
      onUpdate: () => {
        camera.position.set(proxy.cx, proxy.cy, proxy.cz);
        controls.target.set(proxy.tx, proxy.ty, proxy.tz);
        controls.update();
        invalidate();
      },
    });

    return () => {
      camTweenRef.current?.kill();
    };
  }, [camera, cameraPreset, selectedRoomId, activeLayoutId, blueprintData, revision, invalidate]);

  useEffect(() => {
    invalidate();
  }, [
    buildProgress,
    wallMode,
    emptyMode,
    lightingPreset,
    hoveredRoomId,
    measureActive,
    measurePointsXZ,
    invalidate,
  ]);

  const lastAnimSigRef = useRef('');

  // 10-Stage Reversible Frame Update + Screen-Space Room Pins (Zero DOM Portals)
  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    const storeState = useApartmentStore.getState();

    if (storeState.autoPlaying) {
      const next = Math.min(1, storeState.buildProgress + dt * 0.068);
      useApartmentStore.setState({
        buildProgress: next,
        autoPlaying: next < 1,
      });
    }

    const targetProg = useApartmentStore.getState().buildProgress;
    const diff = targetProg - smoothProgressRef.current;
    if (Math.abs(diff) > 0.001) {
      smoothProgressRef.current += diff * Math.min(1, dt * 16);
    } else {
      smoothProgressRef.current = targetProg;
    }
    const p = smoothProgressRef.current;

    const orbitActive = p >= 0.94 && storeState.cameraPreset === 'cinematic' && !storeState.selectedRoomId;
    if (storeState.autoPlaying || Math.abs(diff) > 0.001) {
      state.invalidate();
    } else if (orbitActive) {
      const swRenderer = isSoftwareWebGL(state.gl);
      if (swRenderer && !swDprAppliedRef.current) {
        swDprAppliedRef.current = true;
        state.setDpr(0.78);
      }
      // Yield main thread under slow frames or software WebGL so UI clicks never queue-stall
      if (!swRenderer && delta <= 0.045) {
        state.invalidate();
      } else if (orbitTimerRef.current === null && typeof window !== 'undefined') {
        orbitTimerRef.current = window.setTimeout(() => {
          orbitTimerRef.current = null;
          state.invalidate();
        }, swRenderer ? 240 : 120);
      }
    }

    const curSig = `${storeState.activeLayoutId}|${p.toFixed(4)}|${storeState.wallMode}|${storeState.emptyMode ? 1 : 0}`;
    const needSceneUpdate = curSig !== lastAnimSigRef.current;
    if (needSceneUpdate) {
      lastAnimSigRef.current = curSig;
    }

    if (needSceneUpdate) {
      // Stage 1 (0.00 -> 0.10): Apartment lifts/separates from floor plate below
      const sepProg = easeOutCubic(rangeProgress(p, 0.0, 0.1));
      if (aptRootRef.current) {
        aptRootRef.current.position.y = (sepProg - 1) * 0.35;
      }
      if (ghostPlateRef.current) {
        const plateFade = 1 - easeOutCubic(rangeProgress(p, 0.04, 0.24));
        ghostPlateRef.current.visible = plateFade > 0.02;
        ghostPlateRef.current.position.y = -0.35 - sepProg * 1.45;
        setGroupOpacity(ghostPlateRef.current, plateFade * 0.65);
      }

      // Stage 2 (0.10 -> 0.22): CAD lines draw progressively in 3D
      const cadProg = easeOutCubic(rangeProgress(p, 0.1, 0.22));
      if (cadLineGroupRef.current) {
        cadLineGroupRef.current.visible = cadProg > 0.01 && p < 0.72;
        cadGeo.setDrawRange(0, Math.floor(cadLineCount * cadProg));
        cadMat.opacity = cadProg * (p > 0.56 ? Math.max(0.15, 1 - rangeProgress(p, 0.56, 0.72)) : 0.92);
      }
    }

    // Stage 3 (0.22 -> 0.32): Room labels project onto screen
    const labelProg = easeOutCubic(rangeProgress(p, 0.22, 0.32));
    const pinEl = pinContainerRef.current;
    if (pinEl) {
      const pins = pinEl.querySelectorAll<HTMLElement>('[data-room-pin]');
      const cw = state.size.width;
      const ch = state.size.height;
      const proj = projVecRef.current;

      pins.forEach((el) => {
        const rx = Number(el.dataset.x || 0);
        const rz = Number(el.dataset.z || 0);
        const isSel = el.dataset.selected === '1';
        const showLabel = isSel ? Math.max(0.9, labelProg) : labelProg;
        if (showLabel <= 0.04) {
          el.style.opacity = '0';
          el.style.pointerEvents = 'none';
          return;
        }
        proj.set(rx, wallMode === 'all' ? 0.95 : 0.35, rz).project(camera);
        if (proj.z > 1 || proj.z < -1) {
          el.style.opacity = '0';
          return;
        }
        const sx = (proj.x * 0.5 + 0.5) * cw;
        const sy = (-proj.y * 0.5 + 0.5) * ch;
        const inView = sx > 32 && sx < cw - 32 && sy > 24 && sy < ch - 24;
        el.style.transform = `translate3d(${sx.toFixed(1)}px, ${sy.toFixed(1)}px, 0) translate(-50%, -50%)`;
        el.style.opacity = inView ? String(showLabel) : '0';
        el.style.pointerEvents = inView ? 'auto' : 'none';
      });
    }

    if (needSceneUpdate) {
      // Stage 4 (0.32 -> 0.45): Columns & Walls rise
      const wallProg = easeOutCubic(rangeProgress(p, 0.32, 0.45));
      const targetWallH = wallMode === 'cutaway' ? 0.42 : wallMode === 'hidden' ? 0.001 : 1.0;
      const wallVisible = wallProg > 0.01 && wallMode !== 'hidden';

      const colNode = nodesByName.Apt3C_Columns;
      if (colNode) {
        colNode.visible = wallVisible;
        colNode.scale.y = Math.max(0.001, wallProg * targetWallH);
      }

      for (const wName of ['Apt3C_Walls_External', 'Apt3C_Walls_Internal'] as const) {
        const wNode = nodesByName[wName];
        if (wNode) {
          wNode.visible = wallVisible;
          wNode.scale.y = Math.max(0.001, wallProg * targetWallH);
        }
      }

      // Stage 5 (0.45 -> 0.56): Doors & Windows seat cleanly into apertures
      const openProg = easeOutCubic(rangeProgress(p, 0.45, 0.56));
      const openNode = nodesByName.Apt3C_Doors_Windows;
      if (openNode) {
        openNode.visible = openProg > 0.01;
        const openScaleY = wallMode === 'cutaway' ? 0.52 : wallMode === 'hidden' ? 0.25 : 1.0;
        openNode.scale.y = Math.max(0.001, (0.2 + 0.8 * openProg) * openScaleY);
        openNode.position.y = (1 - openProg) * 0.95;
        setGroupOpacity(openNode, wallMode === 'hidden' ? 0.26 : 1, wallMode !== 'hidden');
      }

      // Stage 6 (0.56 -> 0.66): Marble/Oak/Tile Flooring materializes
      const floorProg = easeOutCubic(rangeProgress(p, 0.56, 0.66));
      const floorNode = nodesByName.Apt3C_Flooring;
      if (floorNode) {
        floorNode.visible = floorProg > 0.02;
        floorNode.position.y = (1 - floorProg) * 0.06;
      }

      // Stage 7 (0.66 -> 0.76): Kitchen & Bath fittings assemble
      const fitProg = easeOutCubic(rangeProgress(p, 0.66, 0.76));
      const fitNode = nodesByName.Apt3C_Kitchen_Baths;
      if (fitNode) {
        fitNode.visible = fitProg > 0.02;
        fitNode.position.y = (1 - fitProg) * 0.75;
        fitNode.scale.setScalar(0.86 + 0.14 * fitProg);
      }

      const wallVisibleParam = wallProg > 0.01 && storeState.wallMode !== 'hidden';
      const targetWallParamH = storeState.wallMode === 'cutaway' ? 0.42 : storeState.wallMode === 'hidden' ? 0.001 : 1.0;
      if (paramWallGroupRef.current) {
        paramWallGroupRef.current.visible = wallVisibleParam;
        paramWallGroupRef.current.scale.y = Math.max(0.001, wallProg * targetWallParamH);
      }
      if (paramFloorGroupRef.current) {
        paramFloorGroupRef.current.visible = floorProg > 0.02;
        paramFloorGroupRef.current.position.y = (1 - floorProg) * 0.06;
      }

      // Stage 8 (0.76 -> 0.86): Bespoke Furniture drops into position (respects Empty Mode)
      const furnProg = easeOutCubic(rangeProgress(p, 0.76, 0.86));
      const furnNode = nodesByName.Apt3C_Furniture;
      if (furnNode) {
        furnNode.visible = !emptyMode && furnProg > 0.02;
        furnNode.position.y = (1 - furnProg) * 0.95;
        furnNode.scale.setScalar(0.92 + 0.08 * furnProg);
      }
      if (paramFurnGroupRef.current) {
        paramFurnGroupRef.current.visible = !emptyMode && furnProg > 0.02;
        paramFurnGroupRef.current.position.y = (1 - furnProg) * 0.95;
        paramFurnGroupRef.current.scale.setScalar(0.92 + 0.08 * furnProg);
      }

      // Stage 9 (0.86 -> 0.94): Decor, Drapes & Architectural Lighting
      const decorProg = easeOutCubic(rangeProgress(p, 0.86, 0.94));
      const decorNode = nodesByName.Apt3C_Decor_Lighting;
      if (decorNode) {
        decorNode.visible = !emptyMode && decorProg > 0.02;
        decorNode.position.y = (1 - decorProg) * 0.65;
      }

      const warmBoost = lightingPreset === 'evening' ? 2.1 : 1.0;
      if (warmLivLightRef.current) warmLivLightRef.current.intensity = decorProg * 22 * warmBoost;
    }
  });

  const isOrbitStage = buildProgress >= 0.94 && cameraPreset === 'cinematic' && !selectedRoomId;
  const activeLightSpec = resolveFinishOption('lighting', finishes.lighting);
  const isEvening =
    lightingPreset === 'evening' || activeLightSpec.lightPreset === 'evening';
  const splitCutX =
    blueprintData.meta.boundsM.minX +
    (blueprintData.meta.boundsM.maxX - blueprintData.meta.boundsM.minX) * (compareSplitPct / 100);

  return (
    <>
      <color attach="background" args={[activeLightSpec.id === 'midnight_spots' ? '#05070b' : isEvening ? '#070a10' : '#0b0e12']} />
      <fog attach="fog" args={[isEvening ? '#070a10' : '#0b0e12', 30, 85]} />

      <hemisphereLight
        intensity={activeLightSpec.ambientIntensity ?? (isEvening ? 0.52 : 1.05)}
        color={activeLightSpec.ambientColor ?? (isEvening ? '#9db6df' : '#fff5e4')}
        groundColor={isEvening ? '#241c15' : '#3f362c'}
      />
      <directionalLight
        position={[14, 24, -12]}
        intensity={activeLightSpec.keyIntensity ?? (isEvening ? 0.72 : 2.15)}
        color={activeLightSpec.keyColor ?? (isEvening ? '#b4c9ef' : '#fff0d6')}
        castShadow={hw.shadows}
        shadow-mapSize={[hw.shadowMapSize, hw.shadowMapSize]}
        shadow-bias={-0.0008}
        shadow-normalBias={0.03}
        shadow-camera-left={-12}
        shadow-camera-right={12}
        shadow-camera-top={12}
        shadow-camera-bottom={-12}
      />
      <directionalLight
        position={[-14, 16, 14]}
        intensity={isEvening ? 0.42 : 0.85}
        color="#d4e2f4"
      />

      {/* Soft architectural indirect fill + Stage 9 luminaire */}
      <pointLight position={[0.2, 2.8, 0.2]} color="#fff2df" intensity={isEvening ? 8 : 11} distance={22} decay={1.2} />
      <pointLight ref={warmLivLightRef} position={[-0.8, 2.55, -2.0]} color="#ffe2b0" distance={18} decay={1.4} />

      <OrbitControls
        ref={controlsRef}
        makeDefault
        enableDamping
        dampingFactor={0.08}
        enableRotate
        enableZoom={false}
        enablePan
        minDistance={3.8}
        maxDistance={34}
        maxPolarAngle={Math.PI * 0.475}
        autoRotate={isOrbitStage}
        autoRotateSpeed={0.55}
        onStart={() => {
          camTweenRef.current?.kill();
          setUserInteracting(true);
        }}
        onEnd={() => setUserInteracting(false)}
      />

      {/* Stage 1 Typological Floor-Plate Base Ghost */}
      <group ref={ghostPlateRef} position={[0, -0.35, 0]}>
        <mesh receiveShadow position={[0, -0.09, 0]}>
          <boxGeometry args={[28, 0.16, 17.5]} />
          <meshStandardMaterial color="#181c22" roughness={0.85} transparent opacity={0.48} />
        </mesh>
        <mesh position={[-10.2, 0.85, 0]}>
          <boxGeometry args={[6.2, 1.7, 13.4]} />
          <meshStandardMaterial color="#2a2d34" wireframe transparent opacity={0.32} />
        </mesh>
        <mesh position={[10.2, 0.85, 0]}>
          <boxGeometry args={[6.2, 1.7, 13.4]} />
          <meshStandardMaterial color="#2a2d34" wireframe transparent opacity={0.32} />
        </mesh>
      </group>

      {/* Main Type 3C Apartment GLB + Parametric 3A/3B/4 Residences + Room Overlays */}
      <group ref={aptRootRef}>
        <primitive object={clonedScene} />
        {activeLayoutId !== '3C' && (
          <ParametricTypologyResidence
            blueprint={blueprintData}
            finishes={finishes}
            sectionEnabled={sectionEnabled}
            emptyCompareMode={emptyCompareMode}
            clipPlane={clipPlaneRef.current}
            emptySplitPlane={emptySplitPlaneRef.current}
            floorGroupRef={paramFloorGroupRef}
            wallGroupRef={paramWallGroupRef}
            furnGroupRef={paramFurnGroupRef}
          />
        )}

        {/* Stage 2 3D Progressive Architectural Blueprint Linework */}
        <group ref={cadLineGroupRef}>
          <lineSegments geometry={cadGeo} material={cadMat} />
        </group>

        {/* Interactive Clickable Room Highlight Hit Pads */}
        <group position={[0, 0.032, 0]}>
          {blueprintData.rooms.map((rm: BlueprintRoom) => {
            const isSel = selectedRoomId === rm.id;
            const isHov = hoveredRoomId === rm.id;
            const [cx, cz] = rm.centerXZ;
            return (
              <mesh
                key={rm.id}
                position={[cx, 0, cz]}
                rotation={[-Math.PI / 2, 0, 0]}
                onClick={(e) => {
                  e.stopPropagation();
                  if (measureActive) {
                    addMeasurePointXZ([e.point.x, e.point.z]);
                    return;
                  }
                  setSelectedRoomId(isSel ? null : rm.id, true);
                }}
                onPointerOver={(e) => {
                  e.stopPropagation();
                  setHoveredRoomId(rm.id);
                  document.body.style.cursor = measureActive ? 'crosshair' : 'pointer';
                }}
                onPointerOut={() => {
                  setHoveredRoomId(null);
                  document.body.style.cursor = '';
                }}
              >
                <planeGeometry args={[Math.max(0.5, rm.widthM - 0.12), Math.max(0.5, rm.depthM - 0.12)]} />
                <meshBasicMaterial
                  color={isSel ? '#d8bd8a' : '#f4f0ea'}
                  transparent
                  opacity={isSel ? 0.24 : isHov ? 0.12 : 0.0}
                  depthWrite={false}
                />
              </mesh>
            );
          })}
        </group>

        {/* Full-Floor Measure Tool Surface & Laser Line Pins */}
        {measureActive && (
          <mesh
            position={[0, 0.04, 0]}
            rotation={[-Math.PI / 2, 0, 0]}
            onClick={(e) => {
              e.stopPropagation();
              addMeasurePointXZ([e.point.x, e.point.z]);
            }}
          >
            <planeGeometry args={[18, 16]} />
            <meshBasicMaterial transparent opacity={0.0} depthWrite={false} />
          </mesh>
        )}

        {measurePointsXZ.length > 0 && (
          <group position={[0, 0.09, 0]}>
            {measurePointsXZ.map(([px, pz], idx) => (
              <mesh key={`mp-${idx}`} position={[px, 0.18, pz]}>
                <cylinderGeometry args={[0.075, 0.075, 0.36, 12]} />
                <meshStandardMaterial color="#f0c878" emissive="#d8bd8a" emissiveIntensity={0.65} />
              </mesh>
            ))}
            {measurePointsXZ.length === 2 && (() => {
              const [x1, z1] = measurePointsXZ[0];
              const [x2, z2] = measurePointsXZ[1];
              const dx = x2 - x1;
              const dz = z2 - z1;
              const len = Math.max(0.05, Math.hypot(dx, dz));
              const angle = Math.atan2(dx, dz);
              return (
                <mesh
                  position={[(x1 + x2) * 0.5, 0.05, (z1 + z2) * 0.5]}
                  rotation={[0, angle, 0]}
                >
                  <boxGeometry args={[0.06, 0.03, len]} />
                  <meshStandardMaterial color="#f5cf82" emissive="#d8bd8a" emissiveIntensity={0.85} />
                </mesh>
              );
            })()}
          </group>
        )}

        {/* Empty-Home Split Curtain Line Indicator */}
        {emptyCompareMode === 'split' && (
          <mesh position={[splitCutX, 0.9, 0]}>
            <boxGeometry args={[0.035, 1.8, blueprintData.meta.boundsM.depthM + 0.6]} />
            <meshBasicMaterial color="#d8bd8a" transparent opacity={0.55} />
          </mesh>
        )}
      </group>
    </>
  );
}
