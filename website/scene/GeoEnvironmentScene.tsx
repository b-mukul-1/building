import { Component, Suspense, useEffect, useMemo } from 'react';
import type { ReactNode } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Line, useGLTF } from '@react-three/drei';
import * as THREE from 'three';
import { geoContextData, projectData, useElevateStore } from '../store/useElevateStore';
import { applyExteriorPBRMaterials } from './masterMaterialEngine';

const CITY_GLB_PATH = '/assets/models/elevate_city_gurugram.glb';
const SECTOR59_GLB_PATH = '/assets/models/elevate_sector59_context.glb';
useGLTF.setDecoderPath('/draco/');

class GeoLayerBoundary extends Component<
  { children: ReactNode },
  { hasError: boolean }
> {
  state = { hasError: false };

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  render() {
    if (this.state.hasError) return null;
    return this.props.children;
  }
}

function CityScaleLayer() {
  const { invalidate } = useThree();
  const gltf = useGLTF(CITY_GLB_PATH);
  const setGeoLayerLoaded = useElevateStore((s) => s.setGeoLayerLoaded);
  const lightingMode = useElevateStore((s) => s.lightingMode);
  const sceneClone = useMemo(() => gltf.scene.clone(true), [gltf.scene]);

  useEffect(() => {
    applyExteriorPBRMaterials(sceneClone, lightingMode, invalidate);
    invalidate();
  }, [sceneClone, lightingMode, invalidate]);

  useEffect(() => {
    setGeoLayerLoaded('city', true);
    return () => setGeoLayerLoaded('city', false);
  }, [setGeoLayerLoaded]);

  return <primitive object={sceneClone} />;
}

function Sector59Layer() {
  const { invalidate } = useThree();
  const gltf = useGLTF(SECTOR59_GLB_PATH);
  const setGeoLayerLoaded = useElevateStore((s) => s.setGeoLayerLoaded);
  const lightingMode = useElevateStore((s) => s.lightingMode);
  const sceneClone = useMemo(() => gltf.scene.clone(true), [gltf.scene]);

  useEffect(() => {
    applyExteriorPBRMaterials(sceneClone, lightingMode, invalidate);
    invalidate();
  }, [sceneClone, lightingMode, invalidate]);

  useEffect(() => {
    setGeoLayerLoaded('sector59', true);
    return () => setGeoLayerLoaded('sector59', false);
  }, [setGeoLayerLoaded]);

  return <primitive object={sceneClone} />;
}

export interface ProjectedPinSpec {
  id: string;
  position: [number, number, number];
  label: string;
  detail?: string;
  accent?: boolean;
}

const CURATED_CITY_NAMES = new Set([
  'DLF Golf and Country Club',
  'Sector 55–56',
  'Fortis Memorial Research Institute',
  'Artemis Health Institute',
]);

const CURATED_NEIGHBOR_NAMES = new Set([
  'Golf Course Extension Road',
  'Capital Cyberscape',
  'Digital Greens',
  'Sector 55–56',
  'Sector 56',
]);

export function getActivePinsForStage(
  activeStage: number,
  sector59Loaded: boolean,
): ProjectedPinSpec[] {
  if (activeStage <= 2) {
    const names = activeStage === 1 ? CURATED_CITY_NAMES : CURATED_NEIGHBOR_NAMES;
    const pins: ProjectedPinSpec[] = [
      {
        id: 'pin-elevate-site',
        position: [0, 140, 0],
        label: 'Elevate Sector 59',
        detail: sector59Loaded
          ? `${geoContextData.elevateParcel.sanctionedAcres} ac · Approx. Pin`
          : 'Loading Sector 59…',
        accent: true,
      },
    ];
    for (const lm of geoContextData.landmarks) {
      if (names.has(lm.name)) {
        pins.push({
          id: `pin-${lm.id}`,
          position: [
            lm.positionThree[0],
            Math.max(38, lm.positionThree[1] + 22),
            lm.positionThree[2],
          ],
          label: lm.name,
          detail: `${lm.distanceKm} km · OSM`,
        });
      }
    }
    return pins;
  }

  if (activeStage === 3) {
    return [
      {
        id: 'pin-elevate-approach',
        position: [0, 134, 0],
        label: 'Conscient × Hines Elevate',
        detail: '5 Towers · 556 Residences',
        accent: true,
      },
    ];
  }

  if (activeStage === 4) {
    return [
      {
        id: 'pin-frontage',
        position: [0, 12, -92],
        label: `${geoContextData.elevateParcel.frontageMeters} m Frontage`,
        detail: '60m Sector Rd + 12m Service',
        accent: true,
      },
      {
        id: 'pin-rasta',
        position: [-95, 10, 6],
        label: '6m West Rasta',
        detail: '2-karam boundary',
      },
    ];
  }

  if (activeStage === 5) {
    return projectData.towers.map((t) => ({
      id: `pin-tw-${t.id}`,
      position: [
        t.schematicPosition[0],
        10 + t.topRecordedFloor * 3.35,
        t.schematicPosition[1],
      ],
      label: `Tower ${t.id}`,
      detail: `S+${t.topRecordedFloor} · ${t.units} units`,
      accent: t.id === 'C',
    }));
  }

  if (activeStage === 6) {
    return [
      {
        id: 'pin-social',
        position: [0, 11.5, -42],
        label: 'Social Club (G+1)',
        detail: '928.36 sqm',
      },
      {
        id: 'pin-spine',
        position: [0, 5.5, -2],
        label: 'Central Water Spine',
        detail: '47.95 m Sanctuary Axis',
        accent: true,
      },
      {
        id: 'pin-pool',
        position: [0, 5.0, 24],
        label: 'Active Club & Pool',
        detail: '25.4m × 15.0m',
      },
    ];
  }

  return [];
}

function PinProjectionUpdater() {
  const { camera, size } = useThree();
  const activeStage = useElevateStore((s) => s.activeStage);
  const sector59Loaded = useElevateStore((s) => s.sector59Loaded);
  const pins = useMemo(
    () => getActivePinsForStage(activeStage, sector59Loaded),
    [activeStage, sector59Loaded],
  );
  const scratch = useMemo(() => new THREE.Vector3(), []);

  useFrame(() => {
    const layer = document.getElementById('spatial-pin-layer');
    if (!layer) return;

    const isDesktop = size.width >= 820;
    for (const pin of pins) {
      const el = layer.querySelector<HTMLElement>(`[data-pin-id="${pin.id}"]`);
      if (!el) continue;

      scratch.set(pin.position[0], pin.position[1], pin.position[2]).project(camera);
      const xPx = (scratch.x * 0.5 + 0.5) * size.width;
      const yPx = (-scratch.y * 0.5 + 0.5) * size.height;

      const behindOrOffscreen =
        scratch.z > 1 ||
        xPx < 24 ||
        xPx > size.width - 24 ||
        yPx < 20 ||
        yPx > size.height - 46;

      // Avoid occluding editorial card top-left (desktop) or chapter rail right edge
      const insideCardZone =
        isDesktop &&
        ((xPx < 435 && yPx < 330) || (xPx > size.width - 170 && yPx < 360));

      if (behindOrOffscreen || insideCardZone) {
        el.style.opacity = '0';
      } else {
        el.style.opacity = '1';
        el.style.transform = `translate3d(${Math.round(xPx)}px, ${Math.round(yPx)}px, 0) translate(-50%, -50%)`;
      }
    }
  });

  return null;
}

export function GeoEnvironmentScene() {
  const journeyProgress = useElevateStore((s) => s.journeyProgress);

  const boundaryPts = useMemo(() => {
    const raw = geoContextData.elevateParcel.boundaryEnvelopeXZ;
    const pts: [number, number, number][] = raw.map(([x, z]) => [x, 1.0, z]);
    if (pts.length > 0) pts.push(pts[0]);
    return pts;
  }, []);

  const boundaryOpacity =
    journeyProgress < 0.25 || journeyProgress > 0.68
      ? 0
      : journeyProgress < 0.42
        ? (journeyProgress - 0.25) / 0.17
        : journeyProgress <= 0.56
          ? 0.95
          : Math.max(0, 1 - (journeyProgress - 0.56) / 0.12);

  return (
    <group name="GeoEnvironmentRoot">
      <GeoLayerBoundary>
        <Suspense fallback={null}>
          <CityScaleLayer />
        </Suspense>
      </GeoLayerBoundary>

      <GeoLayerBoundary>
        <Suspense fallback={null}>
          <Sector59Layer />
        </Suspense>
      </GeoLayerBoundary>

      {boundaryOpacity > 0.04 && (
        <Line
          points={boundaryPts}
          color="#d8c398"
          lineWidth={2.2}
          transparent
          opacity={boundaryOpacity}
        />
      )}

      <PinProjectionUpdater />
    </group>
  );
}
