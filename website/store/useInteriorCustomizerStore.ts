import { create } from 'zustand';
import { getThemeById, INTERIOR_THEMES, resolveFinishOption } from '../data/interiorThemes';
import type {
  FinishChannelId,
  FinishSelection,
  InteriorThemeId,
  SavedInteriorConfig,
} from '../data/types';
import { useApartmentStore } from './useApartmentStore';
import { useElevateStore } from './useElevateStore';

const SAVED_CONFIGS_KEY = 'elevate.savedConfigs.v1';

function readPersistedConfigs(): SavedInteriorConfig[] {
  if (typeof window === 'undefined' || !window.localStorage) return [];
  try {
    const raw = window.localStorage.getItem(SAVED_CONFIGS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as SavedInteriorConfig[]) : [];
  } catch {
    return [];
  }
}

function writePersistedConfigs(items: SavedInteriorConfig[]) {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(SAVED_CONFIGS_KEY, JSON.stringify(items));
  } catch {
    // Ignore quota errors in headless contexts
  }
}

export type EmptyCompareMode = 'off' | 'empty' | 'split';

interface InteriorCustomizerState {
  themeId: InteriorThemeId;
  finishes: FinishSelection;
  emptyCompareMode: EmptyCompareMode;
  compareSplitPct: number;
  measureActive: boolean;
  measurePointsXZ: [number, number][];
  measurePresetLabel: string | null;
  savedConfigs: SavedInteriorConfig[];
  customizerNonce: number;

  applyTheme: (themeId: InteriorThemeId) => void;
  setFinish: (channel: FinishChannelId, optionId: string) => void;
  setEmptyCompareMode: (mode: EmptyCompareMode) => void;
  setCompareSplitPct: (pct: number) => void;
  setMeasureActive: (active: boolean) => void;
  addMeasurePointXZ: (pt: [number, number]) => void;
  clearMeasurePoints: () => void;
  setPresetMeasurement: (a: [number, number], b: [number, number], label: string) => void;
  saveCurrentConfiguration: (name: string) => SavedInteriorConfig;
  loadConfiguration: (configId: string) => void;
  deleteConfiguration: (configId: string) => void;
  encodeShareableTourSearch: () => string;
  hydrateTourFromSearch: (search: string) => boolean;
}

const DEFAULT_THEME = INTERIOR_THEMES[0];

export function formatDistanceImperialMetric(distM: number): string {
  const feetTotal = distM * 3.28084;
  const ft = Math.floor(feetTotal);
  const inches = Math.round((feetTotal - ft) * 12);
  const adjFt = inches === 12 ? ft + 1 : ft;
  const adjIn = inches === 12 ? 0 : inches;
  return `${distM.toFixed(2)} m (${adjFt}'${adjIn}")`;
}

export const useInteriorCustomizerStore = create<InteriorCustomizerState>((set, get) => ({
  themeId: DEFAULT_THEME.id,
  finishes: { ...DEFAULT_THEME.finishes },
  emptyCompareMode: 'off',
  compareSplitPct: 50,
  measureActive: false,
  measurePointsXZ: [],
  measurePresetLabel: null,
  savedConfigs: readPersistedConfigs(),
  customizerNonce: 0,

  applyTheme: (themeId) => {
    const theme = getThemeById(themeId);
    const lightOpt = resolveFinishOption('lighting', theme.finishes.lighting);
    if (lightOpt.lightPreset) {
      useApartmentStore.getState().setLightingPreset(lightOpt.lightPreset);
    }
    set((s) => ({
      themeId: theme.id,
      finishes: { ...theme.finishes },
      customizerNonce: s.customizerNonce + 1,
    }));
  },

  setFinish: (channel, optionId) => {
    const resolved = resolveFinishOption(channel, optionId);
    if (channel === 'lighting' && resolved.lightPreset) {
      useApartmentStore.getState().setLightingPreset(resolved.lightPreset);
    }
    set((s) => ({
      finishes: { ...s.finishes, [channel]: resolved.id },
      customizerNonce: s.customizerNonce + 1,
    }));
  },

  setEmptyCompareMode: (emptyCompareMode) => {
    useApartmentStore.getState().setEmptyMode(emptyCompareMode === 'empty');
    set({ emptyCompareMode });
  },

  setCompareSplitPct: (pct) =>
    set({ compareSplitPct: Math.max(8, Math.min(92, Math.round(pct))) }),

  setMeasureActive: (measureActive) =>
    set({
      measureActive,
      measurePresetLabel: null,
    }),

  addMeasurePointXZ: (pt) =>
    set((s) => {
      const next: [number, number][] =
        s.measurePointsXZ.length >= 2 ? [pt] : [...s.measurePointsXZ, pt];
      return {
        measurePointsXZ: next,
        measurePresetLabel: null,
      };
    }),

  clearMeasurePoints: () =>
    set({
      measurePointsXZ: [],
      measurePresetLabel: null,
    }),

  setPresetMeasurement: (a, b, label) =>
    set({
      measureActive: true,
      measurePointsXZ: [a, b],
      measurePresetLabel: label,
    }),

  saveCurrentConfiguration: (name) => {
    const elState = useElevateStore.getState();
    const aptState = useApartmentStore.getState();
    const st = get();
    const entry: SavedInteriorConfig = {
      id: `cfg_${Date.now().toString(36)}`,
      name: name.trim() || `${getThemeById(st.themeId).name} · Tower ${elState.tower} L${elState.floor}`,
      createdAt: new Date().toISOString(),
      tower: elState.tower,
      floor: elState.floor,
      slotIndex: elState.slotIndex,
      themeId: st.themeId,
      finishes: { ...st.finishes },
      cameraPreset: aptState.cameraPreset,
      selectedRoomId: aptState.selectedRoomId,
    };
    const next = [entry, ...st.savedConfigs].slice(0, 18);
    writePersistedConfigs(next);
    set({ savedConfigs: next });
    return entry;
  },

  loadConfiguration: (configId) => {
    const found = get().savedConfigs.find((c) => c.id === configId);
    if (!found) return;
    useElevateStore.getState().selectTowerAndFloor(found.tower, found.floor);
    if (found.slotIndex !== null) {
      useElevateStore.getState().setSlotIndex(found.slotIndex);
    }
    const apt = useApartmentStore.getState();
    apt.setSelectedRoomId(found.selectedRoomId, false);
    apt.setCameraPreset(found.cameraPreset);
    const lightOpt = resolveFinishOption('lighting', found.finishes.lighting);
    if (lightOpt.lightPreset) apt.setLightingPreset(lightOpt.lightPreset);

    set((s) => ({
      themeId: found.themeId,
      finishes: { ...found.finishes },
      customizerNonce: s.customizerNonce + 1,
    }));
  },

  deleteConfiguration: (configId) =>
    set((s) => {
      const next = s.savedConfigs.filter((c) => c.id !== configId);
      writePersistedConfigs(next);
      return { savedConfigs: next };
    }),

  encodeShareableTourSearch: () => {
    const el = useElevateStore.getState();
    const apt = useApartmentStore.getState();
    const cust = get();
    const finCompact = [
      cust.finishes.flooring,
      cust.finishes.furnitureStyle,
      cust.finishes.wallColor,
      cust.finishes.cabinetry,
      cust.finishes.countertop,
      cust.finishes.curtains,
      cust.finishes.lighting,
    ].join(',');
    const params = new URLSearchParams();
    params.set('tower', el.tower);
    params.set('floor', String(el.floor));
    if (el.slotIndex !== null) params.set('slot', String(el.slotIndex));
    params.set('theme', cust.themeId);
    params.set('fin', finCompact);
    if (apt.selectedRoomId) params.set('room', apt.selectedRoomId);
    params.set('tour', '1');
    return `?${params.toString()}#interior-3c`;
  },

  hydrateTourFromSearch: (search) => {
    const params = new URLSearchParams(search);
    const themeParam = params.get('theme') as InteriorThemeId | null;
    const finParam = params.get('fin');
    if (!themeParam && !finParam) return false;

    const validTheme = INTERIOR_THEMES.some((t) => t.id === themeParam)
      ? (themeParam as InteriorThemeId)
      : 'modern_reserve';
    const base = { ...getThemeById(validTheme).finishes };

    if (finParam) {
      const parts = finParam.split(',');
      const channels: FinishChannelId[] = [
        'flooring',
        'furnitureStyle',
        'wallColor',
        'cabinetry',
        'countertop',
        'curtains',
        'lighting',
      ];
      channels.forEach((ch, idx) => {
        if (parts[idx]) {
          base[ch] = resolveFinishOption(ch, parts[idx]).id;
        }
      });
    }

    const room = params.get('room');
    if (room) {
      useApartmentStore.getState().setSelectedRoomId(room, false);
    }
    const lightOpt = resolveFinishOption('lighting', base.lighting);
    if (lightOpt.lightPreset) {
      useApartmentStore.getState().setLightingPreset(lightOpt.lightPreset);
    }

    set((s) => ({
      themeId: validTheme,
      finishes: base,
      customizerNonce: s.customizerNonce + 1,
    }));
    return true;
  },
}));
