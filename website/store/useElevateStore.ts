import { create } from 'zustand';
import projectJson from '../data/project.json';
import geoContextJson from '../data/geo-context.json';
import descentPathJson from '../data/descent-path.json';
import type {
  CameraMode,
  DescentPathData,
  GeoContextData,
  LightingMode,
  ModelLod,
  ProjectData,
  SerializableSceneState,
  TowerId,
  TowerRecord,
} from '../data/types';

export const projectData = projectJson as unknown as ProjectData;
export const geoContextData = geoContextJson as unknown as GeoContextData;
export const descentPathData = descentPathJson as unknown as DescentPathData;

export function stageFromProgress(progress: number): number {
  const p = Math.max(0, Math.min(1, progress));
  if (p < 0.11) return 1;
  if (p < 0.27) return 2;
  if (p < 0.44) return 3;
  if (p < 0.60) return 4;
  if (p < 0.77) return 5;
  if (p < 0.93) return 6;
  return 7;
}

export function adaptiveLodForProgress(progress: number, isCompactViewport = false): ModelLod {
  if (progress < 0.40) return 'lightweight';
  if (progress < 0.72) return 'medium';
  return isCompactViewport ? 'medium' : 'detailed';
}

export function getTowerRecord(id: TowerId): TowerRecord {
  return projectData.towers.find((t) => t.id === id) ?? projectData.towers[0];
}

export function clampFloorForTower(id: TowerId, floor: number): number {
  const tower = getTowerRecord(id);
  const rounded = Math.round(Number.isFinite(floor) ? floor : 0);
  return Math.max(0, Math.min(tower.topRecordedFloor, rounded));
}

export function serializeSceneToQuery(state: SerializableSceneState): string {
  const params = new URLSearchParams();
  params.set('tower', state.tower);
  params.set('floor', String(state.floor));
  params.set('spread', String(Math.round(state.spread * 100)));
  if (state.slotIndex !== null) {
    params.set('slot', String(state.slotIndex));
  }
  if (state.cameraMode !== 'master') {
    params.set('cam', state.cameraMode);
  }
  if (state.lightingMode !== 'daylight') {
    params.set('light', state.lightingMode);
  }
  return `?${params.toString()}`;
}

export function parseSceneFromSearch(search: string): Partial<SerializableSceneState> & {
  forceNoWebgl?: boolean;
} {
  const params = new URLSearchParams(search);
  const result: Partial<SerializableSceneState> & { forceNoWebgl?: boolean } = {};

  const rawTower = params.get('tower')?.toUpperCase() as TowerId | undefined;
  const validTowerIds: TowerId[] = ['A', 'B', 'C', 'D', 'E'];
  const activeTower: TowerId = rawTower && validTowerIds.includes(rawTower) ? rawTower : 'A';
  if (rawTower && validTowerIds.includes(rawTower)) {
    result.tower = rawTower;
  }

  const rawFloor = params.get('floor');
  if (rawFloor !== null && rawFloor !== '') {
    const parsedFloor = Number(rawFloor);
    if (Number.isFinite(parsedFloor)) {
      result.floor = clampFloorForTower(activeTower, parsedFloor);
    }
  }

  const rawSpread = params.get('spread');
  if (rawSpread !== null && rawSpread !== '') {
    const pct = Number(rawSpread);
    if (Number.isFinite(pct)) {
      result.spread = Math.max(0, Math.min(1, pct / 100));
    }
  }

  const rawSlot = params.get('slot');
  if (rawSlot !== null && rawSlot !== '') {
    const idx = Number(rawSlot);
    const tower = getTowerRecord(activeTower);
    if (
      Number.isInteger(idx) &&
      tower.typicalSlots !== null &&
      idx >= 0 &&
      idx < tower.typicalSlots.length
    ) {
      result.slotIndex = idx;
    }
  }

  const rawCam = params.get('cam');
  if (rawCam === 'master' || rawCam === 'tower') {
    result.cameraMode = rawCam;
  }

  const rawLight = params.get('light');
  if (rawLight === 'daylight' || rawLight === 'dusk') {
    result.lightingMode = rawLight;
  }

  if (params.get('webgl') === '0') {
    result.forceNoWebgl = true;
  }

  return result;
}

interface ElevateStoreState extends SerializableSceneState {
  reducedMotion: boolean;
  webglAvailable: boolean;
  modelSource: 'blender-glb' | 'procedural-fallback';
  modelLod: ModelLod;
  userLodOverride: boolean;
  journeyProgress: number;
  activeStage: number;
  cityLoaded: boolean;
  sector59Loaded: boolean;
  resetCounter: number;

  selectTower: (id: TowerId) => void;
  setFloor: (floor: number) => void;
  selectTowerAndFloor: (id: TowerId, floor: number) => void;
  setSpread: (spread: number) => void;
  setSlotIndex: (index: number | null) => void;
  setCameraMode: (mode: CameraMode) => void;
  setLightingMode: (mode: LightingMode) => void;
  setModelLod: (lod: ModelLod) => void;
  setReducedMotion: (reduced: boolean) => void;
  setWebglAvailable: (available: boolean) => void;
  setModelSource: (source: 'blender-glb' | 'procedural-fallback') => void;
  setJourneyProgress: (progress: number, isCompactViewport?: boolean) => void;
  setGeoLayerLoaded: (layer: 'city' | 'sector59', loaded: boolean) => void;
  resetView: () => void;
  hydrateFromSearch: (search: string) => void;
}

export const useElevateStore = create<ElevateStoreState>((set) => ({
  tower: 'A',
  floor: 12,
  spread: 0,
  slotIndex: null,
  cameraMode: 'master',
  lightingMode: 'daylight',
  reducedMotion: false,
  webglAvailable: true,
  modelSource: 'procedural-fallback',
  modelLod: 'lightweight',
  userLodOverride: false,
  journeyProgress: 0,
  activeStage: 1,
  cityLoaded: false,
  sector59Loaded: false,
  resetCounter: 0,

  selectTower: (id) =>
    set((state) => ({
      tower: id,
      floor: clampFloorForTower(id, state.floor),
      slotIndex: null,
    })),

  setFloor: (floor) =>
    set((state) => ({
      floor: clampFloorForTower(state.tower, floor),
    })),

  selectTowerAndFloor: (id, floor) =>
    set(() => ({
      tower: id,
      floor: clampFloorForTower(id, floor),
      slotIndex: null,
    })),

  setSpread: (spread) =>
    set(() => ({
      spread: Math.max(0, Math.min(1, spread)),
    })),

  setSlotIndex: (slotIndex) =>
    set((state) => {
      const tower = getTowerRecord(state.tower);
      if (
        slotIndex === null ||
        tower.typicalSlots === null ||
        slotIndex < 0 ||
        slotIndex >= tower.typicalSlots.length
      ) {
        return { slotIndex: null };
      }
      return { slotIndex };
    }),

  setCameraMode: (cameraMode) => set({ cameraMode }),
  setLightingMode: (lightingMode) => set({ lightingMode }),
  setModelLod: (modelLod) => set({ modelLod, userLodOverride: true }),
  setReducedMotion: (reducedMotion) =>
    set((state) => ({
      reducedMotion,
      journeyProgress: reducedMotion ? 1 : state.journeyProgress,
      activeStage: reducedMotion ? 7 : state.activeStage,
      modelLod: reducedMotion && !state.userLodOverride ? 'medium' : state.modelLod,
    })),
  setWebglAvailable: (webglAvailable) =>
    set((state) => ({
      webglAvailable,
      journeyProgress: !webglAvailable ? 1 : state.journeyProgress,
      activeStage: !webglAvailable ? 7 : state.activeStage,
    })),
  setModelSource: (modelSource) => set({ modelSource }),
  setJourneyProgress: (progress, isCompactViewport = false) =>
    set((state) => {
      const clamped = Math.max(0, Math.min(1, progress));
      const nextStage = stageFromProgress(clamped);
      const nextLod = state.userLodOverride
        ? state.modelLod
        : adaptiveLodForProgress(clamped, isCompactViewport);
      return {
        journeyProgress: clamped,
        activeStage: nextStage,
        modelLod: nextLod,
      };
    }),
  setGeoLayerLoaded: (layer, loaded) =>
    set(() => (layer === 'city' ? { cityLoaded: loaded } : { sector59Loaded: loaded })),

  resetView: () =>
    set((state) => ({
      spread: 0,
      cameraMode: 'master',
      journeyProgress: 1,
      activeStage: 7,
      resetCounter: state.resetCounter + 1,
    })),

  hydrateFromSearch: (search) => {
    const parsed = parseSceneFromSearch(search);
    const params = new URLSearchParams(search);
    const jumpExplore =
      params.get('stage') === 'explore' ||
      params.has('tower') ||
      params.has('floor') ||
      params.has('spread') ||
      params.has('cam') ||
      params.get('webgl') === '0';

    set((state) => {
      const nextTower = parsed.tower ?? state.tower;
      return {
        tower: nextTower,
        floor:
          parsed.floor !== undefined
            ? clampFloorForTower(nextTower, parsed.floor)
            : clampFloorForTower(nextTower, state.floor),
        spread: parsed.spread ?? state.spread,
        slotIndex: parsed.slotIndex !== undefined ? parsed.slotIndex : state.slotIndex,
        cameraMode: parsed.cameraMode ?? state.cameraMode,
        lightingMode: parsed.lightingMode ?? state.lightingMode,
        webglAvailable: parsed.forceNoWebgl ? false : state.webglAvailable,
        journeyProgress: jumpExplore ? 1 : state.journeyProgress,
        activeStage: jumpExplore ? 7 : state.activeStage,
        modelLod: jumpExplore && !state.userLodOverride ? 'medium' : state.modelLod,
      };
    });
  },
}));
