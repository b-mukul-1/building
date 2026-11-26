import { create } from 'zustand';
import type { WingCode } from '../data/towerSlots';
import type { TimeOfDayPreset, TowerId, WalkthroughMode } from '../data/types';

export interface WalkthroughState {
  mode: WalkthroughMode;
  walkProgress: number;
  playing: boolean;
  timeOfDay: TimeOfDayPreset;
  cutawayOverride: 'auto' | 'open';
  balconyTower: TowerId;
  balconyFloor: number;
  balconyWing: WingCode;
  currentRoomId: string | null;
  targetRoomId: string | null;
  activeStageTitle: string;
  navNonce: number;
  minimapOpen: boolean;

  setMode: (mode: WalkthroughMode) => void;
  setWalkProgress: (progress: number, cancelPlay?: boolean) => void;
  setPlaying: (playing: boolean) => void;
  setTimeOfDay: (tod: TimeOfDayPreset) => void;
  setCutawayOverride: (mode: 'auto' | 'open') => void;
  setBalconyTower: (tower: TowerId) => void;
  setBalconyFloor: (floor: number) => void;
  setBalconyWing: (wing: WingCode) => void;
  navigateToRoom: (roomId: string) => void;
  setLiveRoomMeta: (roomId: string | null, stageTitle?: string) => void;
  setMinimapOpen: (open: boolean) => void;
  stepOutToBalcony: () => void;
  resetWalkthrough: () => void;
}

const MAX_FLOOR_BY_TOWER: Record<TowerId, number> = {
  A: 31,
  B: 33,
  C: 30,
  D: 33,
  E: 31,
};

export const useWalkthroughStore = create<WalkthroughState>((set) => ({
  mode: 'guided',
  walkProgress: 0.29,
  playing: false,
  timeOfDay: 'sunset',
  cutawayOverride: 'auto',
  balconyTower: 'A',
  balconyFloor: 18,
  balconyWing: 'SW',
  currentRoomId: 'living_dining',
  targetRoomId: null,
  activeStageTitle: 'Eye-Level Arrival (Ceiling Restored)',
  navNonce: 0,
  minimapOpen: true,

  setMode: (mode) => set({ mode, playing: false }),

  setWalkProgress: (progress, cancelPlay = true) =>
    set((s) => ({
      walkProgress: Math.max(0, Math.min(1, progress)),
      playing: cancelPlay ? false : s.playing,
    })),

  setPlaying: (playing) => set({ playing, mode: 'guided' }),
  setTimeOfDay: (timeOfDay) => set({ timeOfDay }),
  setCutawayOverride: (cutawayOverride) => set({ cutawayOverride }),

  setBalconyTower: (balconyTower) =>
    set((s) => ({
      balconyTower,
      balconyFloor: Math.min(s.balconyFloor, MAX_FLOOR_BY_TOWER[balconyTower]),
    })),

  setBalconyFloor: (floor) =>
    set((s) => ({
      balconyFloor: Math.max(1, Math.min(MAX_FLOOR_BY_TOWER[s.balconyTower], Math.round(floor))),
    })),

  setBalconyWing: (balconyWing) => set({ balconyWing }),

  navigateToRoom: (roomId) =>
    set((s) => ({
      mode: 'free',
      playing: false,
      targetRoomId: roomId,
      navNonce: s.navNonce + 1,
    })),

  setLiveRoomMeta: (currentRoomId, activeStageTitle) =>
    set((s) => ({
      currentRoomId: currentRoomId ?? s.currentRoomId,
      activeStageTitle: activeStageTitle ?? s.activeStageTitle,
    })),

  setMinimapOpen: (minimapOpen) => set({ minimapOpen }),

  stepOutToBalcony: () =>
    set((s) => ({
      mode: 'free',
      playing: false,
      targetRoomId: 'balcony_main',
      navNonce: s.navNonce + 1,
    })),

  resetWalkthrough: () =>
    set({
      mode: 'guided',
      walkProgress: 0.0,
      playing: false,
      cutawayOverride: 'auto',
      targetRoomId: null,
      activeStageTitle: 'Dollhouse Exterior',
    }),
}));
