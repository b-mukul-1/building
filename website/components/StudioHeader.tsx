import { descentPathData, useElevateStore } from '../store/useElevateStore';
import { cancelDisassemblyAnimation } from '../scene/disassemblyController';

export const DESCENT_END_SCROLL_FRAC = 0.74;

export function scrollWindowToProgress(journeyProgress: number, spreadOverride?: number) {
  const section = document.getElementById('explore');
  const clampedJourney = Math.max(0, Math.min(1, journeyProgress));
  const reduced = useElevateStore.getState().reducedMotion;

  cancelDisassemblyAnimation();
  useElevateStore.getState().setJourneyProgress(clampedJourney, window.innerWidth < 820);
  if (spreadOverride !== undefined) {
    useElevateStore.getState().setSpread(spreadOverride);
  }

  if (!section || reduced || section.scrollHeight <= window.innerHeight + 80) {
    return;
  }

  const track = Math.max(1, section.offsetHeight - window.innerHeight + 58);
  const targetFrac =
    clampedJourney < 1
      ? clampedJourney * DESCENT_END_SCROLL_FRAC
      : DESCENT_END_SCROLL_FRAC +
        (spreadOverride ?? 0) * (1 - DESCENT_END_SCROLL_FRAC);
  const targetY = Math.round(targetFrac * track);

  window.scrollTo({
    top: targetY,
    behavior: 'auto',
  });
}

export function StudioHeader() {
  const activeStage = useElevateStore((s) => s.activeStage);
  const stages = descentPathData.stages;

  return (
    <header className="studio-header">
      <a
        href="#explore"
        className="wordmark"
        onClick={(e) => {
          e.preventDefault();
          scrollWindowToProgress(0, 0);
        }}
      >
        elevate<span> / sector 59 · gurugram</span>
      </a>
      <nav className="header-nav" aria-label="Primary spatial navigation">
        <span className="concept-pill">Independent Concept · Schematic Only</span>
        <button
          type="button"
          className="header-jump"
          aria-current={activeStage < 7 ? 'step' : undefined}
          onClick={() => scrollWindowToProgress(0, 0)}
        >
          01 City Aerial
        </button>
        <button
          type="button"
          className="header-jump"
          aria-current={activeStage === 7 ? 'step' : undefined}
          onClick={() => scrollWindowToProgress(stages[stages.length - 1].progress, 0)}
        >
          07 Interactive Study ↓
        </button>
        <a href="#plans">Layouts</a>
        <a href="#interior-3c">3C Residence</a>
        <a href="#walkthrough">Walkthrough</a>
      </nav>
    </header>
  );
}
