import { descentPathData, useElevateStore } from '../store/useElevateStore';

export function scrollWindowToProgress(progress: number) {
  const section = document.getElementById('explore');
  const clamped = Math.max(0, Math.min(1, progress));
  const reduced = useElevateStore.getState().reducedMotion;

  useElevateStore.getState().setJourneyProgress(clamped, window.innerWidth < 820);

  if (!section || reduced || section.scrollHeight <= window.innerHeight + 80) {
    return;
  }

  const track = Math.max(1, section.offsetHeight - window.innerHeight + 58);
  const targetY = Math.round(clamped * track);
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
          scrollWindowToProgress(0);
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
          onClick={() => scrollWindowToProgress(0)}
        >
          01 City Aerial
        </button>
        <button
          type="button"
          className="header-jump"
          aria-current={activeStage === 7 ? 'step' : undefined}
          onClick={() => scrollWindowToProgress(stages[stages.length - 1].progress)}
        >
          07 Interactive Study ↓
        </button>
        <a href="#plans">Layouts</a>
      </nav>
    </header>
  );
}
