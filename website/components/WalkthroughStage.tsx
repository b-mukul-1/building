import { useEffect, useMemo, useRef, useState } from 'react';
import blueprintRaw from '../data/apartment-3c-blueprint.json';
import type { WingCode } from '../data/towerSlots';
import type { ApartmentBlueprintData, TimeOfDayPreset, TowerId } from '../data/types';
import {
  computeGurugramSolarProfile,
  getBalconyContextForUnit,
  sampleWalkthroughPath,
} from '../data/walkthroughNavigation';
import { WalkthroughCanvas } from '../scene/WalkthroughCanvas';
import { useElevateStore } from '../store/useElevateStore';
import { useCinemaStore } from '../store/useCinemaStore';
import { useWalkthroughStore } from '../store/useWalkthroughStore';
import { BlueprintSvg3C } from './BlueprintSvg3C';
import { ScrollMouseCue } from './ScrollMouseCue';

const BLUEPRINT_DATA = blueprintRaw as unknown as ApartmentBlueprintData;

const TOUR_STOPS = [
  { label: '01 Dollhouse', t: 0.0 },
  { label: '02 Cutaway Entry', t: 0.22 },
  { label: '03 Living Eye', t: 0.29 },
  { label: '04 Lounge', t: 0.45 },
  { label: '05 Kitchen', t: 0.54 },
  { label: '06 Master Suite', t: 0.78 },
  { label: '07 Suites 2 & 3', t: 0.87 },
  { label: '08 Balcony View', t: 1.0 },
];

const QUICK_ROOMS = [
  { id: 'living_dining', label: 'Living' },
  { id: 'lounge', label: 'Lounge' },
  { id: 'kitchen', label: 'Kitchen' },
  { id: 'utility', label: 'Utility' },
  { id: 'master_bedroom', label: 'Master' },
  { id: 'master_toilet', label: 'M. Bath' },
  { id: 'bedroom_2', label: 'Bed 2' },
  { id: 'bedroom_3', label: 'Bed 3' },
  { id: 'balcony_main', label: 'Balcony' },
];

const TIME_OPTIONS: Array<{ id: TimeOfDayPreset; label: string }> = [
  { id: 'morning', label: 'Morning 07:30' },
  { id: 'afternoon', label: 'Noon 13:30' },
  { id: 'sunset', label: 'Sunset 17:40' },
  { id: 'nighttime', label: 'Night 21:00' },
];

export function scrollToWalkthroughStop(progress: number) {
  const reduced = useElevateStore.getState().reducedMotion;
  const clamped = Math.max(0, Math.min(1, progress));

  useWalkthroughStore.getState().setMode('guided');
  useWalkthroughStore.getState().setWalkProgress(clamped, true);

  if (typeof document === 'undefined' || typeof window === 'undefined') return;
  const sec = document.getElementById('walkthrough');
  if (!sec) return;
  if (reduced || sec.offsetHeight <= window.innerHeight + 120) {
    sec.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'start' });
    return;
  }

  const top = window.scrollY + sec.getBoundingClientRect().top;
  const track = Math.max(1, sec.offsetHeight - window.innerHeight);
  window.scrollTo({
    top: Math.round(top + clamped * track),
    behavior: 'auto',
  });
}

export function WalkthroughStage() {
  const sectionRef = useRef<HTMLElement | null>(null);
  const minimapFovRef = useRef<SVGGElement | null>(null);
  const lastScrollYRef = useRef(-1);
  const [panelCollapsed, setPanelCollapsed] = useState(false);

  const reducedMotion = useElevateStore((s) => s.reducedMotion);
  const webglAvailable = useElevateStore((s) => s.webglAvailable);
  const mode = useWalkthroughStore((s) => s.mode);
  const walkProgress = useWalkthroughStore((s) => s.walkProgress);
  const playing = useWalkthroughStore((s) => s.playing);
  const timeOfDay = useWalkthroughStore((s) => s.timeOfDay);
  const cutawayOverride = useWalkthroughStore((s) => s.cutawayOverride);
  const balconyTower = useWalkthroughStore((s) => s.balconyTower);
  const balconyFloor = useWalkthroughStore((s) => s.balconyFloor);
  const balconyWing = useWalkthroughStore((s) => s.balconyWing);
  const currentRoomId = useWalkthroughStore((s) => s.currentRoomId);
  const activeStageTitle = useWalkthroughStore((s) => s.activeStageTitle);
  const minimapOpen = useWalkthroughStore((s) => s.minimapOpen);

  const setMode = useWalkthroughStore((s) => s.setMode);
  const setWalkProgress = useWalkthroughStore((s) => s.setWalkProgress);
  const setPlaying = useWalkthroughStore((s) => s.setPlaying);
  const setTimeOfDay = useWalkthroughStore((s) => s.setTimeOfDay);
  const setCutawayOverride = useWalkthroughStore((s) => s.setCutawayOverride);
  const setBalconyTower = useWalkthroughStore((s) => s.setBalconyTower);
  const setBalconyFloor = useWalkthroughStore((s) => s.setBalconyFloor);
  const setBalconyWing = useWalkthroughStore((s) => s.setBalconyWing);
  const navigateToRoom = useWalkthroughStore((s) => s.navigateToRoom);
  const setMinimapOpen = useWalkthroughStore((s) => s.setMinimapOpen);
  const stepOutToBalcony = useWalkthroughStore((s) => s.stepOutToBalcony);

  // Sync Guided Walkthrough scroll cleanly inside #walkthrough sticky track
  useEffect(() => {
    const onScroll = () => {
      const el = sectionRef.current;
      if (!el || reducedMotion || el.offsetHeight <= window.innerHeight + 120) return;
      if (useWalkthroughStore.getState().mode !== 'guided') return;
      if (Math.abs(window.scrollY - lastScrollYRef.current) < 1) return;
      lastScrollYRef.current = window.scrollY;

      const rect = el.getBoundingClientRect();
      const track = el.offsetHeight - window.innerHeight;
      if (rect.top <= 48 && rect.bottom >= window.innerHeight - 48) {
        const raw = Math.max(0, Math.min(1, -rect.top / Math.max(1, track)));
        useWalkthroughStore.getState().setWalkProgress(raw, true);
      }
    };

    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [reducedMotion]);

  useEffect(() => {
    if (typeof window !== 'undefined' && window.innerWidth <= 960) {
      setMinimapOpen(false);
    }
  }, [setMinimapOpen]);

  const solar = useMemo(() => computeGurugramSolarProfile(timeOfDay), [timeOfDay]);
  const balconyCtx = useMemo(
    () => getBalconyContextForUnit(balconyTower, balconyFloor, balconyWing),
    [balconyTower, balconyFloor, balconyWing],
  );
  const pose = useMemo(() => sampleWalkthroughPath(walkProgress, BLUEPRINT_DATA), [walkProgress]);

  const activeRoom = useMemo(
    () => BLUEPRINT_DATA.rooms.find((r) => r.id === currentRoomId) ?? null,
    [currentRoomId],
  );

  return (
    <section
      id="walkthrough"
      ref={sectionRef}
      className="wt-track"
      aria-labelledby="wt-heading"
    >
      <div className="wt-sticky">
        <div className="wt-viewport">
          <WalkthroughCanvas minimapFovRef={minimapFovRef} />

          {/* Floating Architectural Story & Solar Bearing HUD */}
          <div className="wt-hud-top">
            <span className="eyebrow">
              04 / PHOTOREALISTIC WALKTHROUGH · {mode === 'guided' ? `${Math.round(walkProgress * 100)}% GUIDED` : 'FREE EXPLORE (WASD + DRAG)'}
            </span>
            <h2 id="wt-heading">
              {mode === 'guided' ? pose.stage : activeStageTitle}
            </h2>
            <p>
              <b>Tower {balconyCtx.towerId} · Level {String(balconyCtx.floor).padStart(2, '0')}</b>{' '}
              (+{balconyCtx.heightAboveRoadM.toFixed(1)} m / {balconyCtx.elevationAmslM.toFixed(1)} m AMSL) ·{' '}
              {solar.istTime} ·{' '}
              <span className="wt-solar-nowrap">
                Solar Az {solar.azimuthDeg}° · Alt {solar.elevationDeg}°
              </span>
            </p>
            <div className="tap-guide-pill">
              Tap any room on Interactive Plan (bottom-left) to walk · Tap Step to Balcony →
            </div>
          </div>

          <ScrollMouseCue
            compact
            testId="walkthrough-scroll-cue"
            label="Scroll anywhere"
            sublabel="Plans & Enquiry below"
          />

          {/* Interactive Miniature Floor Plan with Real-Time Position & Viewing Cone */}
          {webglAvailable && (
            <div className={minimapOpen ? 'wt-minimap is-open' : 'wt-minimap'}>
              <div className="wt-minimap-head">
                <span>Interactive Plan · Click Any Room to Walk</span>
                <button
                  type="button"
                  aria-expanded={minimapOpen}
                  onClick={() => setMinimapOpen(!minimapOpen)}
                >
                  {minimapOpen ? 'Hide Radar' : 'Show Radar'}
                </button>
              </div>
              {minimapOpen && (
                <div className="wt-minimap-body">
                  <BlueprintSvg3C
                    data={BLUEPRINT_DATA}
                    selectedRoomId={currentRoomId}
                    hoveredRoomId={null}
                    onSelectRoom={navigateToRoom}
                    onHoverRoom={() => {}}
                    lineDrawProgress={1}
                    labelsOpacity={0.9}
                    showFurnitureGhost
                    compact
                    minimapFovRef={minimapFovRef}
                  />
                </div>
              )}
            </div>
          )}
          {panelCollapsed && (
            <button
              type="button"
              id="reopen-wt-dock-btn"
              className="dock-reopen-pill"
              onClick={() => setPanelCollapsed(false)}
            >
              Walkthrough Controls ⊞
            </button>
          )}
        </div>

        <aside
          className={panelCollapsed ? 'wt-panel wt-panel-collapsed' : 'wt-panel'}
          aria-label="Photorealistic Walkthrough & Solar Horizon Controls"
          aria-hidden={panelCollapsed}
        >
          <div className="wt-panel-head">
            <div className="dock-head-row">
              <span className="eyebrow">04 / ARCHITECTURAL WALKTHROUGH</span>
              <button
                type="button"
                id="toggle-wt-dock-btn"
                className="dock-collapse-btn"
                aria-expanded={!panelCollapsed}
                onClick={() => setPanelCollapsed(true)}
              >
                Hide ✕
              </button>
            </div>
            <strong>Dollhouse → Eye-Level → Balcony</strong>
            <small>
              {activeRoom
                ? `${activeRoom.name} · ${activeRoom.imperial} (${activeRoom.metricMm} mm)`
                : 'Type 3C Exterior Cutaway · Ceiling & walls restore on descent'}
            </small>
          </div>

          {/* Mode Switcher */}
          <div className="segmented" role="group" aria-label="Walkthrough mode">
            <button
              type="button"
              aria-pressed={mode === 'guided'}
              onClick={() => setMode('guided')}
            >
              Guided Scroll Cruise
            </button>
            <button
              type="button"
              aria-pressed={mode === 'free'}
              onClick={() => setMode('free')}
            >
              Free Explore (WASD)
            </button>
          </div>

          {mode === 'guided' ? (
            <div className="wt-guided-box">
              <div className="apt3c-playback">
                <button
                  type="button"
                  className="apt3c-play-btn"
                  onClick={() => {
                    if (!playing && walkProgress >= 0.99) setWalkProgress(0.0, false);
                    setPlaying(!playing);
                  }}
                >
                  {playing ? 'Pause Walkthrough' : walkProgress >= 0.99 ? 'Replay Full Tour' : 'Auto-Cruise Tour'}
                </button>
                <button
                  type="button"
                  className="apt3c-reset-btn"
                  onClick={() => scrollToWalkthroughStop(0.0)}
                >
                  Dollhouse Top
                </button>
              </div>
              <label className="slider-row apt3c-scrubber">
                <span>Camera Path Progress ({Math.round(walkProgress * 100)}%)</span>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={Math.round(walkProgress * 100)}
                  aria-label="Walkthrough path progress"
                  onChange={(e) => setWalkProgress(Number(e.target.value) / 100, true)}
                />
              </label>
              <div className="wt-stops-grid">
                {TOUR_STOPS.map((stop) => (
                  <button
                    key={stop.label}
                    type="button"
                    aria-pressed={Math.abs(walkProgress - stop.t) < 0.055}
                    onClick={() => scrollToWalkthroughStop(stop.t)}
                  >
                    {stop.label}
                  </button>
                ))}
              </div>
              <button
                type="button"
                className="apt3c-reset-btn"
                onClick={() => useCinemaStore.getState().setDrawerOpen(true)}
              >
                Open Matched Cinema Sequence Reel (13 Scenes) ▸
              </button>
            </div>
          ) : (
            <div className="wt-free-box">
              <div className="segmented">
                <button
                  type="button"
                  aria-pressed={cutawayOverride === 'auto'}
                  onClick={() => setCutawayOverride('auto')}
                >
                  Enclosed Rooms (Ceiling)
                </button>
                <button
                  type="button"
                  aria-pressed={cutawayOverride === 'open'}
                  onClick={() => setCutawayOverride('open')}
                >
                  Cutaway Roof Open
                </button>
              </div>
              <small className="wt-hint">
                Drag canvas to look around · Use WASD / Arrows to walk (wall & furniture collision
                active) · Click any room below or on the Mini-Plan to walk through doorways naturally.
              </small>
            </div>
          )}

          {/* Clickable Room Doorway Navigator */}
          <div className="apt3c-control-group">
            <span className="group-label">Click Room to Navigate Through Doorways</span>
            <div className="apt3c-room-pills">
              {QUICK_ROOMS.map((r) => (
                <button
                  key={r.id}
                  type="button"
                  aria-pressed={currentRoomId === r.id}
                  onClick={() => navigateToRoom(r.id)}
                >
                  {r.label}
                </button>
              ))}
            </div>
          </div>

          {/* Dynamic Astronomical Sunlight & Time of Day */}
          <div className="apt3c-control-group">
            <span className="group-label">Dynamic Solar Time & Atmosphere (28.41° N)</span>
            <div className="wt-time-grid" role="group" aria-label="Time of day solar lighting">
              {TIME_OPTIONS.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  aria-pressed={timeOfDay === t.id}
                  onClick={() => setTimeOfDay(t.id)}
                >
                  {t.label}
                </button>
              ))}
            </div>
            <div className="wt-solar-readout">
              <span>
                Solar Az {solar.azimuthDeg}° · Alt {solar.elevationDeg}° · Shadow →{' '}
                {solar.shadowBearingDeg}°
              </span>
              <small>{solar.note}</small>
            </div>
          </div>

          {/* Floor-Specific Balcony Orientation & Tower Horizon */}
          <div className="apt3c-control-group">
            <div className="apt3c-section-row">
              <span className="group-label">Balcony Floor & Orientation</span>
              <button
                type="button"
                className="toggle-pill is-on"
                onClick={stepOutToBalcony}
              >
                Step to Balcony ↗
              </button>
            </div>

            <div className="wt-tower-strip" role="group" aria-label="Select tower for balcony vista">
              {(['A', 'B', 'C', 'D', 'E'] as TowerId[]).map((tid) => (
                <button
                  key={tid}
                  type="button"
                  aria-pressed={balconyTower === tid}
                  onClick={() => setBalconyTower(tid)}
                >
                  T-{tid}
                </button>
              ))}
            </div>

            <div className="wt-wing-strip" role="group" aria-label="Select wing compass orientation">
              {(['NW', 'NE', 'SW', 'SE'] as WingCode[]).map((wc) => (
                <button
                  key={wc}
                  type="button"
                  aria-pressed={balconyWing === wc}
                  onClick={() => setBalconyWing(wc)}
                >
                  {wc}
                </button>
              ))}
            </div>

            <label className="slider-row">
              <span>
                Level {String(balconyFloor).padStart(2, '0')} (+{balconyCtx.heightAboveRoadM.toFixed(1)} m road datum)
              </span>
              <input
                type="range"
                min={1}
                max={33}
                value={balconyFloor}
                aria-label="Select apartment floor for balcony altitude"
                onChange={(e) => setBalconyFloor(Number(e.target.value))}
              />
            </label>
          </div>

          <div className="apt3c-room-readout" aria-live="polite">
            <strong>{balconyCtx.facingLabel}</strong>
            <small>{balconyCtx.provenanceNote} Exterior courtyard uses OSM + Copernicus DEM massing with no fabricated skyline photos.</small>
          </div>
        </aside>
      </div>
    </section>
  );
}
