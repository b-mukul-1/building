import { create } from 'zustand';
import projectJson from '../data/project.json';
import geoContextJson from '../data/geo-context.json';
import descentPathJson from '../data/descent-path.json';
import { getFloorUnitSlots } from '../data/towerSlots';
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
  if (rawCam === 'master' || rawCam === 'tower' || rawCam === 'extracted') {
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
  floorExtracted: boolean;
  hoveredUnitIndex: number | null;
  resetCounter: number;

  selectTower: (id: TowerId) => void;
  setFloor: (floor: number) => void;
  selectTowerAndFloor: (id: TowerId, floor: number) => void;
  setFloorExtracted: (id: TowerId, floor: number, extracted: boolean) => void;
  setHoveredUnitIndex: (index: number | null) => void;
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
  floorExtracted: false,
  hoveredUnitIndex: null,
  resetCounter: 0,

  selectTower: (id) =>
    set((state) => {
      const nextFloor = clampFloorForTower(id, state.floor);
      const validSlots = getFloorUnitSlots(id, nextFloor);
      return {
        tower: id,
        floor: nextFloor,
        slotIndex: null,
        hoveredUnitIndex: null,
        floorExtracted: nextFloor > 0 ? state.floorExtracted : false,
        cameraMode:
          state.cameraMode === 'extracted' && nextFloor === 0
            ? 'tower'
            : validSlots.length === 0 && state.cameraMode === 'extracted'
              ? 'tower'
              : state.cameraMode,
      };
    }),

  setFloor: (floor) =>
    set((state) => {
      const nextFloor = clampFloorForTower(state.tower, floor);
      const validSlots = getFloorUnitSlots(state.tower, nextFloor);
      const keepSlot =
        state.slotIndex !== null && state.slotIndex < validSlots.length ? state.slotIndex : null;
      return {
        floor: nextFloor,
        slotIndex: keepSlot,
        floorExtracted: nextFloor > 0 ? state.floorExtracted : false,
        cameraMode:
          nextFloor === 0 && state.cameraMode === 'extracted' ? 'tower' : state.cameraMode,
      };
    }),

  selectTowerAndFloor: (id, floor) =>
    set(() => {
      const nextFloor = clampFloorForTower(id, floor);
      return {
        tower: id,
        floor: nextFloor,
        slotIndex: null,
        hoveredUnitIndex: null,
      };
    }),

  setFloorExtracted: (id, floor, extracted) =>
    set((state) => {
      const nextFloor = clampFloorForTower(id, floor);
      const validSlots = getFloorUnitSlots(id, nextFloor);
      const nextSlot =
        id === state.tower && state.slotIndex !== null && state.slotIndex < validSlots.length
          ? state.slotIndex
          : null;
      return {
        tower: id,
        floor: nextFloor,
        floorExtracted: extracted && nextFloor > 0,
        slotIndex: extracted ? nextSlot : null,
        hoveredUnitIndex: null,
      };
    }),

  setHoveredUnitIndex: (hoveredUnitIndex) => set({ hoveredUnitIndex }),

  setSpread: (spread) =>
    set((state) => {
      const clamped = Math.max(0, Math.min(1, spread));
      return {
        spread: clamped,
        floorExtracted: clamped > 0.15 && state.floor > 0 ? state.floorExtracted || clamped > 0.4 : clamped > 0.05 && state.floorExtracted,
      };
    }),

  setSlotIndex: (slotIndex) =>
    set((state) => {
      const slots = getFloorUnitSlots(state.tower, state.floor);
      if (slotIndex === null || slotIndex < 0 || slotIndex >= slots.length) {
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
      slotIndex: null,
      hoveredUnitIndex: null,
      floorExtracted: false,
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
      const nextFloor =
        parsed.floor !== undefined
          ? clampFloorForTower(nextTower, parsed.floor)
          : clampFloorForTower(nextTower, state.floor);
      const nextSpread = parsed.spread ?? state.spread;
      const nextCam = parsed.cameraMode ?? state.cameraMode;
      const isExtracted =
        nextFloor > 0 && (nextCam === 'extracted' || nextSpread >= 0.45);
      return {
        tower: nextTower,
        floor: nextFloor,
        spread: nextSpread,
        slotIndex: parsed.slotIndex !== undefined ? parsed.slotIndex : state.slotIndex,
        cameraMode: nextCam,
        floorExtracted: isExtracted,
        lightingMode: parsed.lightingMode ?? state.lightingMode,
        webglAvailable: parsed.forceNoWebgl ? false : state.webglAvailable,
        journeyProgress: jumpExplore ? 1 : state.journeyProgress,
        activeStage: jumpExplore ? 7 : state.activeStage,
        modelLod: jumpExplore && !state.userLodOverride ? 'medium' : state.modelLod,
      };
    });
  },
}));

// Hydrate URL parameters synchronously on module load in browser contexts so
// child effects (like URL persistence) never race ahead of initial search state.
if (typeof window !== 'undefined' && window.location.search) {
  useElevateStore.getState().hydrateFromSearch(window.location.search);
}
