import { useEffect } from 'react';
import { scrollWindowToProgress } from './StudioHeader';
import { scrollToInteriorStage } from './Interior3CStage';
import { scrollToWalkthroughStop } from './WalkthroughStage';
import { useElevateStore } from '../store/useElevateStore';
import { useInteriorCustomizerStore } from '../store/useInteriorCustomizerStore';
import { PRESENTATION_CHAPTERS, usePlatformStore } from '../store/usePlatformStore';

/**
 * Fullscreen Sales-Gallery Presentation Mode controller.
 * Drives curated architectural chapters automatically while honoring instant manual override
 * whenever a presenter touches controls, drags 3D, or selects any chapter manually.
 */
export function SalesGalleryOverlay() {
  const presentationOpen = usePlatformStore((s) => s.presentationOpen);
  const chapterIdx = usePlatformStore((s) => s.presentationChapterIdx);
  const autoPlay = usePlatformStore((s) => s.presentationAutoPlay);
  const manualOverride = usePlatformStore((s) => s.presentationManualOverride);

  const setPresentationChapter = usePlatformStore((s) => s.setPresentationChapter);
  const advancePresentationChapter = usePlatformStore((s) => s.advancePresentationChapter);
  const triggerManualOverride = usePlatformStore((s) => s.triggerManualOverride);
  const resumePresentationAuto = usePlatformStore((s) => s.resumePresentationAuto);
  const closePresentationMode = usePlatformStore((s) => s.closePresentationMode);

  // Sync native Fullscreen + kiosk HUD clearance class cleanly on open/close
  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.body.classList.toggle('gallery-kiosk-active', presentationOpen);
    }
    if (!presentationOpen) {
      if (typeof document !== 'undefined' && document.fullscreenElement) {
        document.exitFullscreen?.().catch(() => {});
      }
      return;
    }
    if (typeof document !== 'undefined') {
      document.documentElement.requestFullscreen?.().catch(() => {
        // Headless browsers without user gesture fall back seamlessly to kiosk viewport mode
      });
    }
    return () => {
      if (typeof document !== 'undefined') {
        document.body.classList.remove('gallery-kiosk-active');
      }
    };
  }, [presentationOpen]);

  // Execute active chapter choreography cleanly across existing sections & stores
  useEffect(() => {
    if (!presentationOpen) return;
    const ch = PRESENTATION_CHAPTERS[chapterIdx] ?? PRESENTATION_CHAPTERS[0];
    const el = useElevateStore.getState();
    const cust = useInteriorCustomizerStore.getState();

    if (ch.id === 'city_descent') {
      scrollWindowToProgress(0.24, 0);
    } else if (ch.id === 'five_towers') {
      el.selectTowerAndFloor('A', 18);
      scrollWindowToProgress(1.0, 0.72);
    } else if (ch.id === 'blueprint_rise') {
      scrollToInteriorStage(0.42, false);
    } else if (ch.id === 'theme_modern') {
      scrollToInteriorStage(1.0, false);
      cust.applyTheme('modern_reserve');
    } else if (ch.id === 'theme_luxury') {
      scrollToInteriorStage(1.0, false);
      cust.applyTheme('timeless_luxury');
    } else if (ch.id === 'theme_nordic') {
      scrollToInteriorStage(1.0, false);
      cust.applyTheme('nordic_serenity');
    } else if (ch.id === 'theme_midnight') {
      scrollToInteriorStage(1.0, false);
      cust.applyTheme('midnight_residence');
    } else if (ch.id === 'walkthrough_balcony') {
      scrollToWalkthroughStop(0.95);
    } else if (ch.id === 'advisory_dossier') {
      document.getElementById('advisory')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, [presentationOpen, chapterIdx]);

  // Auto-advance guided tour unless manual override is active
  useEffect(() => {
    if (!presentationOpen || !autoPlay || manualOverride) return;
    const ch = PRESENTATION_CHAPTERS[chapterIdx] ?? PRESENTATION_CHAPTERS[0];
    const timer = window.setTimeout(() => {
      advancePresentationChapter();
    }, ch.durationMs);
    return () => window.clearTimeout(timer);
  }, [presentationOpen, autoPlay, manualOverride, chapterIdx, advancePresentationChapter]);

  // Instant keyboard Escape exit / Space override
  useEffect(() => {
    if (!presentationOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        closePresentationMode();
      } else if (e.key === ' ') {
        e.preventDefault();
        if (manualOverride) resumePresentationAuto();
        else triggerManualOverride();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [presentationOpen, manualOverride, triggerManualOverride, resumePresentationAuto, closePresentationMode]);

  if (!presentationOpen) return null;
  const activeChapter = PRESENTATION_CHAPTERS[chapterIdx] ?? PRESENTATION_CHAPTERS[0];

  return (
    <aside
      id="sales-gallery-bar"
      className="gallery-kiosk-bar"
      role="region"
      aria-label="Sales-Gallery Fullscreen Presentation Controller"
    >
      <div className="gallery-bar-top">
        <div>
          <span className="eyebrow">
            SALES-GALLERY PRESENTATION · {manualOverride ? 'MANUAL OVERRIDE' : 'GUIDED PLAYBACK'}
          </span>
          <strong>{activeChapter.label}</strong>
        </div>

        <div className="gallery-bar-controls">
          <button
            type="button"
            id="gallery-manual-override-btn"
            className={manualOverride ? 'gal-btn is-accent' : 'gal-btn'}
            onClick={() => (manualOverride ? resumePresentationAuto() : triggerManualOverride())}
          >
            {manualOverride ? 'Resume Guided Tour ▸' : 'Pause / Manual Override ✋'}
          </button>
          <button
            type="button"
            id="gallery-exit-btn"
            className="gal-btn-close"
            onClick={closePresentationMode}
          >
            Exit Presentation ×
          </button>
        </div>
      </div>

      <div className="gallery-chapters-strip" role="tablist" aria-label="Presentation Chapters">
        {PRESENTATION_CHAPTERS.map((ch, idx) => (
          <button
            key={ch.id}
            type="button"
            data-gallery-chapter={ch.id}
            aria-selected={chapterIdx === idx}
            className={chapterIdx === idx ? 'is-current' : undefined}
            onClick={() => setPresentationChapter(idx, true)}
          >
            {ch.label}
          </button>
        ))}
      </div>
    </aside>
  );
}
