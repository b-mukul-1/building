import { useState } from 'react';
import { descentPathData, useElevateStore } from '../store/useElevateStore';
import { useCinemaStore } from '../store/useCinemaStore';
import { usePlatformStore } from '../store/usePlatformStore';
import { cancelDisassemblyAnimation } from '../scene/disassemblyController';

export const DESCENT_END_SCROLL_FRAC = 0.74;

export function scrollWindowToProgress(journeyProgress: number, spreadOverride?: number) {
  const clampedJourney = Math.max(0, Math.min(1, journeyProgress));
  const reduced = useElevateStore.getState().reducedMotion;
  const isCompact = typeof window !== 'undefined' ? window.innerWidth < 820 : false;

  cancelDisassemblyAnimation();
  useElevateStore.getState().setJourneyProgress(clampedJourney, isCompact);
  if (spreadOverride !== undefined) {
    useElevateStore.getState().setSpread(spreadOverride);
  }

  if (typeof document === 'undefined' || typeof window === 'undefined') return;
  const section = document.getElementById('explore');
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
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const activeStage = useElevateStore((s) => s.activeStage);
  const drawerOpen = useCinemaStore((s) => s.drawerOpen);
  const setDrawerOpen = useCinemaStore((s) => s.setDrawerOpen);
  const openPresentationMode = usePlatformStore((s) => s.openPresentationMode);
  const setAdminMode = usePlatformStore((s) => s.setAdminMode);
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
          07 Interactive ↓
        </button>
        <a href="#plans">Layouts</a>
        <a href="#interior-3c">3C Residence</a>
        <a href="#walkthrough">Walkthrough</a>
        <a href="#advisory">Advisory</a>
        <button
          type="button"
          id="cinema-drawer-btn"
          className="header-jump"
          aria-expanded={drawerOpen}
          onClick={() => setDrawerOpen(!drawerOpen)}
        >
          Cinematics ▸
        </button>
        <button
          type="button"
          id="presentation-mode-btn"
          className="header-jump"
          onClick={openPresentationMode}
        >
          Gallery Mode ⛶
        </button>
        <button
          type="button"
          id="admin-mode-btn"
          className="header-admin-pill"
          onClick={() => setAdminMode(true)}
        >
          Sales Admin
        </button>
        <button
          type="button"
          id="mobile-nav-btn"
          className="header-mobile-btn"
          aria-expanded={mobileMenuOpen}
          aria-controls="mobile-nav-sheet"
          onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
        >
          {mobileMenuOpen ? 'Close ×' : 'Menu ☰'}
        </button>
      </nav>

      {mobileMenuOpen && (
        <div id="mobile-nav-sheet" className="mobile-nav-sheet" role="dialog" aria-label="Mobile Navigation">
          <button type="button" onClick={() => { setMobileMenuOpen(false); scrollWindowToProgress(0, 0); }}>
            01 · City Aerial Descent
          </button>
          <button type="button" onClick={() => { setMobileMenuOpen(false); scrollWindowToProgress(stages[stages.length - 1].progress, 0); }}>
            07 · Interactive Five Towers
          </button>
          <a href="#interior-3c" onClick={() => setMobileMenuOpen(false)}>03 · 3C Theme &amp; Material Customizer</a>
          <a href="#walkthrough" onClick={() => setMobileMenuOpen(false)}>04 · Photorealistic Walkthrough</a>
          <a href="#advisory" onClick={() => setMobileMenuOpen(false)}>06 · Comparison, EMI &amp; Enquiry</a>
          <button type="button" onClick={() => { setMobileMenuOpen(false); setDrawerOpen(true); }}>
            Cinematics Director (13 Scenes) ▸
          </button>
          <button type="button" onClick={() => { setMobileMenuOpen(false); openPresentationMode(); }}>
            Fullscreen Sales-Gallery Mode ⛶
          </button>
          <button type="button" onClick={() => { setMobileMenuOpen(false); setAdminMode(true); }}>
            Developer Sales Admin ↗
          </button>
        </div>
      )}
    </header>
  );
}
