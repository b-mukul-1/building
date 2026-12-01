import { create } from 'zustand';
import type {
  InteriorCameraPreset,
  InteriorLightingPreset,
  InteriorWallMode,
  LayoutId,
} from '../data/types';

export interface InteriorStageMeta {
  id: number;
  range: [number, number];
  eyebrow: string;
  shortLabel: string;
  title: string;
  caption: string;
}

export const INTERIOR_STAGES: InteriorStageMeta[] = [
  {
    id: 1,
    range: [0.0, 0.1],
    eyebrow: 'Stage 01 · Detach',
    shortLabel: 'Detach',
    title: 'Floor-Plate Separation',
    caption: 'The selected bay separates cleanly above the podium & typical floor plate.',
  },
  {
    id: 2,
    range: [0.1, 0.22],
    eyebrow: 'Stage 02 · Blueprint',
    shortLabel: 'Blueprint',
    title: 'Architectural Linework',
    caption: 'Shared metric CAD grid draws 200 mm external walls, 100 mm partitions, and openings.',
  },
  {
    id: 3,
    range: [0.22, 0.32],
    eyebrow: 'Stage 03 · Annotation',
    shortLabel: 'Rooms',
    title: 'Rooms & Dimensions',
    caption: 'Verified HRERA A-32/A-40 millimeter spans and Brochure p.29 labels annotate every space.',
  },
  {
    id: 4,
    range: [0.32, 0.45],
    eyebrow: 'Stage 04 · Structure',
    shortLabel: 'Walls',
    title: 'Walls & Columns Rise',
    caption: 'Structural RC columns and masonry walls extrude to 3.13 m clear floor-to-soffit height.',
  },
  {
    id: 5,
    range: [0.45, 0.56],
    eyebrow: 'Stage 05 · Envelopes',
    shortLabel: 'Glazing',
    title: 'Doors & Glazing',
    caption: 'Brushed bronze sliding terrace panels, corner windows, and walnut doors seat into openings.',
  },
  {
    id: 6,
    range: [0.56, 0.66],
    eyebrow: 'Stage 06 · Materiality',
    shortLabel: 'Finishes',
    title: 'Stone, Timber & Plaster',
    caption: 'Botticino marble, European oak bedroom flooring, and deck finishes materialize across rooms.',
  },
  {
    id: 7,
    range: [0.66, 0.76],
    eyebrow: 'Stage 07 · Fit-Out',
    shortLabel: 'Kitchen',
    title: 'Kitchen & Baths',
    caption: 'Quartz worktops, 4-burner hob & chimney, vanities, wall-hung WCs, and shower glass assemble.',
  },
  {
    id: 8,
    range: [0.76, 0.86],
    eyebrow: 'Stage 08 · Staging',
    shortLabel: 'Furnish',
    title: 'Furnishings Arrive',
    caption: 'Sectional sofa, OLED media wall, 6-seater dining table, bedrooms, and walk-in closet settle in.',
  },
  {
    id: 9,
    range: [0.86, 0.94],
    eyebrow: 'Stage 09 · Atmosphere',
    shortLabel: 'Lighting',
    title: 'Lighting & Drapery',
    caption: 'Side-gathered sheer drapes, linear brass chandelier, lamps, and balcony palms complete the home.',
  },
  {
    id: 10,
    range: [0.94, 1.0],
    eyebrow: 'Stage 10 · Explore',
    shortLabel: 'Orbit',
    title: 'Cinematic Residence Orbit',
    caption: 'Inspect freely at 360° — click any room, slice live section planes, hide walls, or view empty floor.',
  },
];

export function stageFromBuildProgress(progress: number): number {
  const clamped = Math.max(0, Math.min(1, progress));
  for (let i = INTERIOR_STAGES.length - 1; i >= 0; i -= 1) {
    if (clamped >= INTERIOR_STAGES[i].range[0]) {
      return INTERIOR_STAGES[i].id;
    }
  }
  return 1;
}

export function rangeProgress(progress: number, start: number, end: number): number {
  if (progress <= start) return 0;
  if (progress >= end) return 1;
  return (progress - start) / Math.max(1e-5, end - start);
}

interface ApartmentStoreState {
  activeLayoutId: LayoutId;
  buildProgress: number;
  selectedRoomId: string | null;
  hoveredRoomId: string | null;
  wallMode: InteriorWallMode;
  emptyMode: boolean;
  sectionEnabled: boolean;
  sectionAxis: 'y' | 'x';
  sectionCutValue: number;
  cameraPreset: InteriorCameraPreset;
  lightingPreset: InteriorLightingPreset;
  blueprintExpanded: boolean;
  autoPlaying: boolean;
  userInteracting: boolean;
  revision: number;

  setActiveLayoutId: (layoutId: LayoutId) => void;
  setBuildProgress: (progress: number, cancelAutoPlay?: boolean) => void;
  jumpToStage: (stageId: number) => void;
  setSelectedRoomId: (roomId: string | null, focusCamera?: boolean) => void;
  setHoveredRoomId: (roomId: string | null) => void;
  setWallMode: (mode: InteriorWallMode) => void;
  setEmptyMode: (empty: boolean) => void;
  setSectionEnabled: (enabled: boolean) => void;
  setSectionAxis: (axis: 'y' | 'x') => void;
  setSectionCutValue: (val: number) => void;
  setCameraPreset: (preset: InteriorCameraPreset) => void;
  setLightingPreset: (preset: InteriorLightingPreset) => void;
  setBlueprintExpanded: (open: boolean) => void;
  setAutoPlaying: (playing: boolean) => void;
  setUserInteracting: (interacting: boolean) => void;
  resetInteriorView: () => void;
}

export const useApartmentStore = create<ApartmentStoreState>((set) => ({
  activeLayoutId: '3C',
  buildProgress: 1.0,
  selectedRoomId: null,
  hoveredRoomId: null,
  wallMode: 'all',
  emptyMode: false,
  sectionEnabled: false,
  sectionAxis: 'y',
  sectionCutValue: 1.55,
  cameraPreset: 'cinematic',
  lightingPreset: 'daylight',
  blueprintExpanded: true,
  autoPlaying: false,
  userInteracting: false,
  revision: 0,

  setActiveLayoutId: (activeLayoutId) =>
    set((s) => ({
      activeLayoutId,
      selectedRoomId: null,
      hoveredRoomId: null,
      cameraPreset: 'cinematic',
      autoPlaying: false,
      revision: s.revision + 1,
    })),

  setBuildProgress: (progress, cancelAutoPlay = true) =>
    set((s) => ({
      buildProgress: Math.max(0, Math.min(1, progress)),
      autoPlaying: cancelAutoPlay ? false : s.autoPlaying,
    })),

  jumpToStage: (stageId) => {
    const meta = INTERIOR_STAGES.find((st) => st.id === stageId) ?? INTERIOR_STAGES[0];
    const target = meta.id === 10 ? 1.0 : Number(((meta.range[0] + meta.range[1]) * 0.5).toFixed(3));
    set((s) => ({
      buildProgress: target,
      autoPlaying: false,
      revision: s.revision + 1,
    }));
  },

  setSelectedRoomId: (roomId, focusCamera = true) =>
    set((s) => ({
      selectedRoomId: roomId,
      cameraPreset: roomId && focusCamera ? 'room' : roomId === null && s.cameraPreset === 'room' ? 'cinematic' : s.cameraPreset,
      autoPlaying: false,
      revision: s.revision + 1,
    })),

  setHoveredRoomId: (hoveredRoomId) => set({ hoveredRoomId }),
  setWallMode: (wallMode) => set({ wallMode }),
  setEmptyMode: (emptyMode) => set({ emptyMode }),
  setSectionEnabled: (sectionEnabled) => set({ sectionEnabled }),
  setSectionAxis: (sectionAxis) =>
    set({
      sectionAxis,
      sectionCutValue: sectionAxis === 'y' ? 1.55 : 0.4,
    }),
  setSectionCutValue: (sectionCutValue) => set({ sectionCutValue }),
  setCameraPreset: (cameraPreset) =>
    set((s) => ({
      cameraPreset,
      autoPlaying: false,
      revision: s.revision + 1,
    })),
  setLightingPreset: (lightingPreset) => set({ lightingPreset }),
  setBlueprintExpanded: (blueprintExpanded) => set({ blueprintExpanded }),
  setAutoPlaying: (autoPlaying) => set({ autoPlaying }),
  setUserInteracting: (userInteracting) => set({ userInteracting }),

  resetInteriorView: () =>
    set((s) => ({
      buildProgress: 1.0,
      selectedRoomId: null,
      wallMode: 'all',
      emptyMode: false,
      sectionEnabled: false,
      sectionAxis: 'y',
      sectionCutValue: 1.55,
      cameraPreset: 'cinematic',
      lightingPreset: 'daylight',
      autoPlaying: false,
      revision: s.revision + 1,
    })),
}));
