import gsap from 'gsap';
import type { TowerId } from '../data/types';
import { useElevateStore } from '../store/useElevateStore';

// Ensure disassembly timelines stay locked to wall-clock time even during initial GPU shader upload
gsap.ticker.lagSmoothing(0);

let activeDisassemblyTimeline: gsap.core.Timeline | null = null;
const spreadProxy = { value: 0 };

/**
 * Cancel any in-flight signature disassembly GSAP timeline cleanly so manual scrolling,
 * keyboard stepping, range sliders, or rapid re-selections take immediate control.
 */
export function cancelDisassemblyAnimation(): void {
  if (activeDisassemblyTimeline) {
    activeDisassemblyTimeline.kill();
    activeDisassemblyTimeline = null;
  }
}

/**
 * Trigger Elevate's signature floor disassembly timeline:
 * approach tower + frame -> fan floors apart & fade siblings -> illuminate & extract floor ->
 * settle camera into overhead perspective revealing selectable units.
 */
export function playExtractFloorSequence(
  towerId: TowerId,
  floor: number,
  options?: { jumpToExplore?: boolean },
): void {
  cancelDisassemblyAnimation();
  const store = useElevateStore.getState();
  const nextFloor = Math.max(0, Math.min(33, Math.round(floor)));

  // If clicking stilt/ground (0), frame tower podium cleanly without extraction
  if (nextFloor === 0) {
    store.setFloorExtracted(towerId, 0, false);
    store.setSpread(0);
    store.setCameraMode('tower');
    return;
  }

  const wasAlreadyExtracted = store.floorExtracted && store.tower === towerId && store.spread >= 0.85;
  const startSpread = store.spread;

  store.setFloorExtracted(towerId, nextFloor, true);
  store.setCameraMode('extracted');
  if (options?.jumpToExplore && store.journeyProgress < 0.93) {
    store.setJourneyProgress(1.0);
  }

  if (store.reducedMotion || wasAlreadyExtracted) {
    store.setSpread(1.0);
    return;
  }

  spreadProxy.value = startSpread;
  const tl = gsap.timeline({
    onComplete: () => {
      if (activeDisassemblyTimeline === tl) {
        activeDisassemblyTimeline = null;
      }
    },
  });

  tl.to(spreadProxy, {
    value: 1.0,
    duration: Math.max(0.55, (1.0 - startSpread) * 1.25),
    ease: 'power3.inOut',
    onUpdate: () => {
      useElevateStore.getState().setSpread(spreadProxy.value);
    },
  });

  activeDisassemblyTimeline = tl;
}

/**
 * Collapse an extracted tower smoothly back to its intact architectural state.
 */
export function playCollapseSequence(nextMode: 'master' | 'tower' = 'master'): void {
  cancelDisassemblyAnimation();
  const store = useElevateStore.getState();

  store.setSlotIndex(null);
  store.setCameraMode(nextMode);
  store.setFloorExtracted(store.tower, store.floor, false);

  if (store.reducedMotion || store.spread <= 0.01) {
    store.setSpread(0);
    return;
  }

  spreadProxy.value = store.spread;
  const tl = gsap.timeline({
    onComplete: () => {
      if (activeDisassemblyTimeline === tl) {
        activeDisassemblyTimeline = null;
      }
    },
  });

  tl.to(spreadProxy, {
    value: 0,
    duration: Math.max(0.45, store.spread * 0.85),
    ease: 'power2.out',
    onUpdate: () => {
      useElevateStore.getState().setSpread(spreadProxy.value);
    },
  });

  activeDisassemblyTimeline = tl;
}
