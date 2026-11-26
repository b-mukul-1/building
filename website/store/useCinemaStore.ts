import { create } from 'zustand';
import manifestJson from '../data/cinematic-manifest.json';
import type { CinematicManifestData, CinematicSceneRecord } from '../data/types';
import { scrollWindowToProgress } from '../components/StudioHeader';
import { scrollToWalkthroughStop } from '../components/WalkthroughStage';

export const cinematicManifest = manifestJson as unknown as CinematicManifestData;

export type CinemaPhase = 'idle' | 'aligning' | 'playing' | 'handoff';

interface CinemaState {
  drawerOpen: boolean;
  activeSceneId: string | null;
  phase: CinemaPhase;
  frameScrubIndex: number | null;
  lastPlayedSceneId: string | null;

  setDrawerOpen: (open: boolean) => void;
  startMatchedScene: (sceneId: string) => void;
  setPhase: (phase: CinemaPhase) => void;
  setFrameScrubIndex: (idx: number | null) => void;
  handoffToLive3D: () => void;
  cancelToLive3D: () => void;
}

let alignTimer: ReturnType<typeof setTimeout> | null = null;
let handoffTimer: ReturnType<typeof setTimeout> | null = null;

function clearTimers() {
  if (alignTimer) clearTimeout(alignTimer);
  if (handoffTimer) clearTimeout(handoffTimer);
  alignTimer = null;
  handoffTimer = null;
}

function alignRealTimeCamera(anchor: CinematicSceneRecord['targetAnchor'], toEnd: boolean) {
  const prog = toEnd ? anchor.endProgress : anchor.startProgress;
  if (anchor.section === 'explore') {
    scrollWindowToProgress(prog, 0);
  } else {
    scrollToWalkthroughStop(prog);
  }
}

export const useCinemaStore = create<CinemaState>((set, get) => ({
  drawerOpen: false,
  activeSceneId: null,
  phase: 'idle',
  frameScrubIndex: null,
  lastPlayedSceneId: null,

  setDrawerOpen: (drawerOpen) => set({ drawerOpen }),

  setPhase: (phase) => set({ phase }),

  setFrameScrubIndex: (frameScrubIndex) => set({ frameScrubIndex }),

  startMatchedScene: (sceneId) => {
    const scene = cinematicManifest.scenes.find((s) => s.id === sceneId);
    if (!scene) return;
    clearTimers();

    // 1. Align live WebGL 3D camera cleanly onto exact scene Start keyframe pose
    alignRealTimeCamera(scene.targetAnchor, false);
    set({
      drawerOpen: false,
      activeSceneId: sceneId,
      phase: 'aligning',
      frameScrubIndex: null,
      lastPlayedSceneId: sceneId,
    });

    // 2. Smoothly crossfade from live WebGL into matched video sequence
    alignTimer = setTimeout(() => {
      if (get().activeSceneId === sceneId && get().phase === 'aligning') {
        set({ phase: 'playing' });
      }
    }, 320);
  },

  handoffToLive3D: () => {
    const { activeSceneId } = get();
    const scene = cinematicManifest.scenes.find((s) => s.id === activeSceneId);
    clearTimers();
    if (!scene) {
      set({ activeSceneId: null, phase: 'idle', frameScrubIndex: null });
      return;
    }

    // Move live interactive 3D camera directly to matched End pose BEFORE dissolving video out
    alignRealTimeCamera(scene.targetAnchor, true);
    set({ phase: 'handoff' });
    handoffTimer = setTimeout(() => {
      set({ activeSceneId: null, phase: 'idle', frameScrubIndex: null });
    }, 380);
  },

  cancelToLive3D: () => {
    clearTimers();
    set({ activeSceneId: null, phase: 'idle', frameScrubIndex: null });
  },
}));
