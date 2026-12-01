import { useEffect } from 'react';
import { cinematicManifest, useCinemaStore } from '../store/useCinemaStore';

export function CinemaTransitionOverlay() {
  const drawerOpen = useCinemaStore((s) => s.drawerOpen);
  const activeSceneId = useCinemaStore((s) => s.activeSceneId);
  const phase = useCinemaStore((s) => s.phase);
  const frameScrubIndex = useCinemaStore((s) => s.frameScrubIndex);

  const setDrawerOpen = useCinemaStore((s) => s.setDrawerOpen);
  const startMatchedScene = useCinemaStore((s) => s.startMatchedScene);
  const setFrameScrubIndex = useCinemaStore((s) => s.setFrameScrubIndex);
  const handoffToLive3D = useCinemaStore((s) => s.handoffToLive3D);
  const cancelToLive3D = useCinemaStore((s) => s.cancelToLive3D);

  const activeScene = activeSceneId
    ? cinematicManifest.scenes.find((sc) => sc.id === activeSceneId) ?? null
    : null;

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (useCinemaStore.getState().phase !== 'idle') {
          handoffToLive3D();
        } else if (useCinemaStore.getState().drawerOpen) {
          setDrawerOpen(false);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handoffToLive3D, setDrawerOpen]);

  return (
    <>
      {/* 13-Scene Architectural Film Director Drawer (Non-Interactive Transition Library) */}
      {drawerOpen && (
        <div
          id="cinema-director-drawer"
          className="cinema-drawer"
          role="dialog"
          aria-modal="false"
          aria-label="13-Scene Architectural Cinematic Asset Director"
        >
          <div className="cinema-drawer-header">
            <div>
              <span className="eyebrow">05 / ARCHITECTURAL CINEMATICS · {cinematicManifest.counts.totalScenes} SCENES</span>
              <h2>Matched Film Sequences ↔ Live 3D</h2>
              <p>
                Every clip starts and ends on exact Blender &amp; WebGL camera coordinates. Play any
                sequence to crossfade smoothly from live 3D into film lighting and hand back into
                interactive 3D geometry. Real-time manipulation stays 100% live 3D.
              </p>
            </div>
            <button
              type="button"
              className="cinema-close-btn"
              onClick={() => setDrawerOpen(false)}
            >
              Close ×
            </button>
          </div>

          <div className="cinema-stats-bar">
            <span>{cinematicManifest.counts.totalScenes} Locked-Camera Film Sequences (26+ Keyframes)</span>
            <span>{cinematicManifest.counts.cyclesBaselineFallback} Studio Cycles Renders Active</span>
            <span>
              {cinematicManifest.counts.googleFlowVerified > 0
                ? `${cinematicManifest.counts.googleFlowVerified} AI Enhanced Active`
                : 'AI Video Enhancement Slot: Ready'}
            </span>
          </div>

          <div className="cinema-scene-grid">
            {cinematicManifest.scenes.map((sc) => (
              <article key={sc.id} className="cinema-card">
                <div className="cinema-thumb-wrap">
                  <img
                    src={sc.posterUrl}
                    alt={`${sc.title} architectural start keyframe`}
                  />
                  <span className="cinema-scene-badge">
                    {sc.id} · {sc.sourceStatus === 'google_flow_verified' ? 'AI Film Verified' : 'Studio Cycles'}
                  </span>
                </div>
                <div className="cinema-card-body">
                  <strong>{sc.title}</strong>
                  <small>
                    Target: {sc.targetAnchor.section === 'explore' ? `Geo Stage ${sc.targetAnchor.stage}` : `Walkthrough Stop ${sc.targetAnchor.stage}`} · {sc.durationSec.toFixed(1)}s · {Math.round(sc.mp4Bytes / 1024)} KB
                  </small>
                  <button
                    type="button"
                    className="cinema-play-scene-btn"
                    data-cinema-scene={sc.id}
                    onClick={() => startMatchedScene(sc.id)}
                  >
                    Play Matched Transition ▸
                  </button>
                </div>
              </article>
            ))}
          </div>
        </div>
      )}

      {/* Matched Fullscreen Cinema Crossfade Curtain */}
      {activeScene && phase !== 'idle' && (
        <div
          id="cinema-transition-stage"
          className={`cinema-stage-overlay phase-${phase}`}
          aria-live="polite"
          aria-label={`Playing matched architectural sequence ${activeScene.title}`}
        >
          <div className="cinema-media-frame">
            {frameScrubIndex !== null && activeScene.frameSequenceUrls[frameScrubIndex] ? (
              <img
                src={activeScene.frameSequenceUrls[frameScrubIndex]}
                alt={`${activeScene.title} scrubbed keyframe ${frameScrubIndex + 1}`}
                className="cinema-video-el"
              />
            ) : (
              <video
                key={activeScene.id}
                src={activeScene.mp4Url}
                poster={activeScene.posterUrl}
                className="cinema-video-el"
                autoPlay
                muted
                playsInline
                onEnded={handoffToLive3D}
              />
            )}
          </div>

          <div className="cinema-letterbox-hud">
            <div className="cinema-hud-meta">
              <span className="eyebrow">
                SCENE {activeScene.id} ·{' '}
                {activeScene.sourceStatus === 'google_flow_verified'
                  ? 'AI FILM CONSISTENCY VERIFIED'
                  : 'STUDIO CYCLES ARCHITECTURAL SEQUENCE'}
              </span>
              <h3>{activeScene.title}</h3>
              <p>
                Matched transition {activeScene.targetAnchor.section} (
                {Math.round(activeScene.targetAnchor.startProgress * 100)}% →{' '}
                {Math.round(activeScene.targetAnchor.endProgress * 100)}%) · Interactive tools resume
                seamlessly at End Frame
              </p>
            </div>

            <div className="cinema-hud-actions">
              {activeScene.frameSequenceUrls.length > 0 && (
                <div className="cinema-scrub-wrap">
                  <span>
                    Frame Seq ({frameScrubIndex !== null ? frameScrubIndex + 1 : 'Live'}/
                    {activeScene.frameSequenceUrls.length})
                  </span>
                  <input
                    type="range"
                    min={0}
                    max={activeScene.frameSequenceUrls.length - 1}
                    value={frameScrubIndex ?? 0}
                    aria-label="Scrub cinema sequence frames"
                    onChange={(e) => setFrameScrubIndex(Number(e.target.value))}
                  />
                  {frameScrubIndex !== null && (
                    <button type="button" onClick={() => setFrameScrubIndex(null)}>
                      Resume Video
                    </button>
                  )}
                </div>
              )}
              <button
                type="button"
                id="cinema-return-live-btn"
                className="cinema-return-btn"
                onClick={handoffToLive3D}
              >
                Match-Cut to Live 3D Now ↗
              </button>
              <button type="button" className="cinema-cancel-btn" onClick={cancelToLive3D}>
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
