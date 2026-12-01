import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ALL_LAYOUT_IDS,
  getBlueprintForLayout,
} from '../data/apartmentLayoutsBlueprint';
import { ApartmentCanvas } from '../scene/ApartmentCanvas';
import {
  INTERIOR_STAGES,
  rangeProgress,
  stageFromBuildProgress,
  useApartmentStore,
} from '../store/useApartmentStore';
import { useElevateStore } from '../store/useElevateStore';
import { useInteriorCustomizerStore } from '../store/useInteriorCustomizerStore';
import { BlueprintSvg3C } from './BlueprintSvg3C';
import { InteriorCustomizerControls } from './InteriorCustomizerControls';
import { ScrollMouseCue } from './ScrollMouseCue';

const SELECTABLE_ROOM_ORDER = [
  'living_dining',
  'dining_room',
  'lounge',
  'master_bedroom',
  'master_closet',
  'master_toilet',
  'kitchen',
  'bedroom_2',
  'bedroom_3',
  'bedroom_4',
  'balcony_main',
  'rear_balcony',
  'foyer',
];

export function scrollToInteriorStage(progressOrStage: number, isStageId = false) {
  const reduced = useElevateStore.getState().reducedMotion;

  let targetProg = progressOrStage;
  if (isStageId) {
    const meta = INTERIOR_STAGES.find((st) => st.id === progressOrStage) ?? INTERIOR_STAGES[0];
    targetProg =
      meta.id === 10 ? 1.0 : Number(((meta.range[0] + meta.range[1]) * 0.5).toFixed(3));
  }
  targetProg = Math.max(0, Math.min(1, targetProg));

  useApartmentStore.getState().setBuildProgress(targetProg, true);

  if (typeof document === 'undefined' || typeof window === 'undefined') return;
  const section = document.getElementById('interior-3c');
  if (!section) return;
  if (reduced || section.offsetHeight <= window.innerHeight + 120) {
    section.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'start' });
    return;
  }

  const sectionTop = window.scrollY + section.getBoundingClientRect().top;
  const track = Math.max(1, section.offsetHeight - window.innerHeight);
  window.scrollTo({
    top: Math.round(sectionTop + targetProg * track),
    behavior: 'auto',
  });
}

export function Interior3CStage() {
  const sectionRef = useRef<HTMLElement | null>(null);
  const lastScrollYRef = useRef(-1);
  const [studioTab, setStudioTab] = useState<'build' | 'themes' | 'tools'>('build');
  const [panelCollapsed, setPanelCollapsed] = useState(false);

  const reducedMotion = useElevateStore((s) => s.reducedMotion);
  const webglAvailable = useElevateStore((s) => s.webglAvailable);
  const activeLayoutId = useApartmentStore((s) => s.activeLayoutId);
  const buildProgress = useApartmentStore((s) => s.buildProgress);
  const selectedRoomId = useApartmentStore((s) => s.selectedRoomId);
  const hoveredRoomId = useApartmentStore((s) => s.hoveredRoomId);
  const wallMode = useApartmentStore((s) => s.wallMode);
  const emptyMode = useApartmentStore((s) => s.emptyMode);
  const sectionEnabled = useApartmentStore((s) => s.sectionEnabled);
  const sectionAxis = useApartmentStore((s) => s.sectionAxis);
  const sectionCutValue = useApartmentStore((s) => s.sectionCutValue);
  const cameraPreset = useApartmentStore((s) => s.cameraPreset);
  const lightingPreset = useApartmentStore((s) => s.lightingPreset);
  const blueprintExpanded = useApartmentStore((s) => s.blueprintExpanded);
  const autoPlaying = useApartmentStore((s) => s.autoPlaying);

  const setActiveLayoutId = useApartmentStore((s) => s.setActiveLayoutId);
  const setBuildProgress = useApartmentStore((s) => s.setBuildProgress);
  const setSelectedRoomId = useApartmentStore((s) => s.setSelectedRoomId);
  const setHoveredRoomId = useApartmentStore((s) => s.setHoveredRoomId);
  const setWallMode = useApartmentStore((s) => s.setWallMode);
  const setEmptyMode = useApartmentStore((s) => s.setEmptyMode);
  const setSectionEnabled = useApartmentStore((s) => s.setSectionEnabled);
  const setSectionAxis = useApartmentStore((s) => s.setSectionAxis);
  const setSectionCutValue = useApartmentStore((s) => s.setSectionCutValue);
  const setCameraPreset = useApartmentStore((s) => s.setCameraPreset);
  const setLightingPreset = useApartmentStore((s) => s.setLightingPreset);
  const setBlueprintExpanded = useApartmentStore((s) => s.setBlueprintExpanded);
  const setAutoPlaying = useApartmentStore((s) => s.setAutoPlaying);
  const resetInteriorView = useApartmentStore((s) => s.resetInteriorView);

  const blueprintData = useMemo(
    () => getBlueprintForLayout(activeLayoutId),
    [activeLayoutId],
  );

  // Bidirectional scroll synchronization for #interior-3c sticky section
  useEffect(() => {
    const syncFromScroll = () => {
      const el = sectionRef.current;
      if (!el || reducedMotion || el.offsetHeight <= window.innerHeight + 120) return;
      if (Math.abs(window.scrollY - lastScrollYRef.current) < 1) return;
      lastScrollYRef.current = window.scrollY;

      const rect = el.getBoundingClientRect();
      const track = el.offsetHeight - window.innerHeight;
      if (rect.top <= 48 && rect.bottom >= window.innerHeight - 48) {
        const rawFrac = Math.max(0, Math.min(1, -rect.top / Math.max(1, track)));
        useApartmentStore.getState().setBuildProgress(rawFrac, true);
      }
    };

    window.addEventListener('scroll', syncFromScroll, { passive: true });
    return () => window.removeEventListener('scroll', syncFromScroll);
  }, [reducedMotion]);

  // Collapse CAD mini-drawer automatically on compact viewports so mobile 3D stays unobstructed
  useEffect(() => {
    if (typeof window !== 'undefined' && window.innerWidth <= 960) {
      setBlueprintExpanded(false);
    }
  }, [setBlueprintExpanded]);

  const activeStageId = stageFromBuildProgress(buildProgress);
  const activeStageMeta = INTERIOR_STAGES[activeStageId - 1] ?? INTERIOR_STAGES[0];
  const selectedRoom = useMemo(
    () => blueprintData.rooms.find((r) => r.id === selectedRoomId) ?? null,
    [blueprintData, selectedRoomId],
  );

  // Synchronized SVG progress with 3D stages 2 & 3 (stays crisp in full inspect mode when finished)
  const svgDrawProg =
    buildProgress < 0.08
      ? 0.12
      : buildProgress < 0.34
        ? Math.max(0.15, rangeProgress(buildProgress, 0.08, 0.24))
        : 1;
  const svgLabelOpacity = buildProgress < 0.22 ? 0.25 : buildProgress < 0.34 ? rangeProgress(buildProgress, 0.20, 0.32) : 1;

  return (
    <section
      id="interior-3c"
      ref={sectionRef}
      className="interior-3c-track"
      aria-labelledby="interior-3c-heading"
    >
      <div className="interior-3c-sticky">
        <div className="apt3c-viewport">
          <ApartmentCanvas />

          <div className="apt3c-hud-top">
            <div>
              <span className="eyebrow">
                {activeStageMeta.eyebrow} · {Math.round(buildProgress * 100)}%
              </span>
              <h2 id="interior-3c-heading">{activeStageMeta.title}</h2>
              <p>{activeStageMeta.caption}</p>
              <div className="tap-guide-pill">
                Tap any room in 3D or blueprint · Switch Type 3A–4 &amp; Stages 01–10 →
              </div>
            </div>
          </div>

          <ScrollMouseCue
            compact
            testId="interior-scroll-cue"
            label="Scroll anywhere"
            sublabel="Walkthrough below"
          />

          {/* Synchronized CAD SVG Blueprint Overlay synced directly from shared JSON */}
          {webglAvailable && (
            <div className={blueprintExpanded ? 'apt3c-cad-drawer is-open' : 'apt3c-cad-drawer'}>
              <div className="apt3c-cad-header">
                <span>CAD · Type {activeLayoutId} · {blueprintData.meta.superSqft.toLocaleString()} ft²</span>
                <button
                  type="button"
                  aria-expanded={blueprintExpanded}
                  onClick={() => setBlueprintExpanded(!blueprintExpanded)}
                >
                  {blueprintExpanded ? 'Collapse Plan' : 'Show Blueprint'}
                </button>
              </div>
              {blueprintExpanded && (
                <div className="apt3c-cad-body">
                  <BlueprintSvg3C
                    data={blueprintData}
                    selectedRoomId={selectedRoomId}
                    hoveredRoomId={hoveredRoomId}
                    onSelectRoom={(id) => setSelectedRoomId(selectedRoomId === id ? null : id, true)}
                    onHoverRoom={setHoveredRoomId}
                    lineDrawProgress={svgDrawProg}
                    labelsOpacity={svgLabelOpacity}
                    showFurnitureGhost={buildProgress >= 0.64}
                    emptyMode={emptyMode}
                    compact
                  />
                </div>
              )}
            </div>
          )}
          {panelCollapsed && (
            <button
              type="button"
              id="reopen-apt3c-dock-btn"
              className="dock-reopen-pill"
              onClick={() => setPanelCollapsed(false)}
            >
              {activeLayoutId} Studio ⊞
            </button>
          )}
        </div>

        <aside
          className={panelCollapsed ? 'apt3c-panel apt3c-panel-collapsed' : 'apt3c-panel'}
          aria-label={`Type ${activeLayoutId} Blueprint-to-Reality Controls`}
          aria-hidden={panelCollapsed}
        >
          <div className="apt3c-panel-head">
            <div className="dock-head-row">
              <span className="eyebrow apt3c-panel-eyebrow">03 / RESIDENCE {activeLayoutId} · STUDIO</span>
              <button
                type="button"
                id="toggle-apt3c-dock-btn"
                className="dock-collapse-btn"
                aria-expanded={!panelCollapsed}
                onClick={() => setPanelCollapsed(true)}
              >
                Hide ✕
              </button>
            </div>
            <strong>{blueprintData.meta.name}</strong>
            <small>
              {blueprintData.meta.superSqft.toLocaleString()} sq ft super ·{' '}
              {blueprintData.meta.carpetSqft.toLocaleString()} sq ft carpet ·{' '}
              {blueprintData.meta.balconySqft} sq ft balcony
            </small>
            <div className="apt3c-typology-row" role="group" aria-label="Select residence layout">
              {ALL_LAYOUT_IDS.map((lid) => {
                const bp = getBlueprintForLayout(lid);
                return (
                  <button
                    key={lid}
                    type="button"
                    data-testid={`layout-pill-${lid}`}
                    className={activeLayoutId === lid ? 'is-active' : undefined}
                    aria-pressed={activeLayoutId === lid}
                    onClick={() => setActiveLayoutId(lid)}
                  >
                    <span>Type {lid}</span>
                    <small>{bp.meta.superSqft.toLocaleString()} ft²</small>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="apt3c-playback">
            <button
              type="button"
              className="apt3c-play-btn"
              onClick={() => {
                if (!autoPlaying && buildProgress >= 0.99) {
                  setBuildProgress(0.0, false);
                }
                setAutoPlaying(!autoPlaying);
              }}
            >
              {autoPlaying ? 'Pause Sequence' : buildProgress >= 0.99 ? 'Replay 01→10 Sequence' : 'Play Sequence'}
            </button>
            <button
              type="button"
              className="apt3c-reset-btn"
              onClick={resetInteriorView}
            >
              Reset View
            </button>
          </div>

          <label className="slider-row apt3c-scrubber">
            <span>
              Construction timeline ({activeStageMeta.eyebrow} · {Math.round(buildProgress * 100)}%)
            </span>
            <input
              type="range"
              min={0}
              max={100}
              value={Math.round(buildProgress * 100)}
              aria-label="Blueprint to reality construction progress"
              onChange={(e) => setBuildProgress(Number(e.target.value) / 100, true)}
            />
          </label>

          <div className="apt3c-studio-tabs" role="tablist" aria-label="Interior studio workspaces">
            {(
              [
                ['build', 'Build & Rooms'],
                ['themes', 'Themes & Finishes'],
                ['tools', 'Measure & Save'],
              ] as const
            ).map(([tid, label]) => (
              <button
                key={tid}
                type="button"
                role="tab"
                data-studio-tab={tid}
                aria-selected={studioTab === tid}
                className={studioTab === tid ? 'is-active' : undefined}
                onClick={() => setStudioTab(tid)}
              >
                {label}
              </button>
            ))}
          </div>

          {studioTab === 'build' && (
            <>
              <div className="apt3c-stage-grid" role="tablist" aria-label="10 construction sequence stages">
                {INTERIOR_STAGES.map((st) => (
                  <button
                    key={st.id}
                    type="button"
                    role="tab"
                    aria-selected={activeStageId === st.id}
                    className={activeStageId === st.id ? 'is-active' : undefined}
                    title={st.title}
                    onClick={() => scrollToInteriorStage(st.id, true)}
                  >
                    <span>{String(st.id).padStart(2, '0')}</span>
                    <small>{st.shortLabel}</small>
                  </button>
                ))}
              </div>

              <div className="apt3c-control-group">
                <span className="group-label">Architectural Walls & Staging</span>
                <div className="segmented">
                  {(['all', 'cutaway', 'hidden'] as const).map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      aria-pressed={wallMode === mode}
                      onClick={() => setWallMode(mode)}
                    >
                      {mode === 'all' ? 'Full Walls' : mode === 'cutaway' ? 'Cutaway' : 'Hide Walls'}
                    </button>
                  ))}
                </div>
                <div className="segmented">
                  <button
                    type="button"
                    aria-pressed={!emptyMode}
                    onClick={() => {
                      setEmptyMode(false);
                      useInteriorCustomizerStore.getState().setEmptyCompareMode('off');
                    }}
                  >
                    Furnished
                  </button>
                  <button
                    type="button"
                    aria-pressed={emptyMode}
                    onClick={() => {
                      setEmptyMode(true);
                      useInteriorCustomizerStore.getState().setEmptyCompareMode('empty');
                    }}
                  >
                    Empty Apt
                  </button>
                </div>
              </div>

              <div className="apt3c-control-group">
                <span className="group-label">Camera & Atmosphere</span>
                <div className="segmented">
                  <button
                    type="button"
                    aria-pressed={cameraPreset === 'cinematic'}
                    onClick={() => {
                      setSelectedRoomId(null, false);
                      setCameraPreset('cinematic');
                    }}
                  >
                    360° Orbit
                  </button>
                  <button
                    type="button"
                    aria-pressed={cameraPreset === 'top'}
                    onClick={() => {
                      setSelectedRoomId(null, false);
                      setCameraPreset('top');
                    }}
                  >
                    Top Plan
                  </button>
                  <button
                    type="button"
                    aria-pressed={lightingPreset === 'evening'}
                    onClick={() =>
                      setLightingPreset(lightingPreset === 'daylight' ? 'evening' : 'daylight')
                    }
                  >
                    {lightingPreset === 'daylight' ? 'Daylight ☀' : 'Warm Glow ✦'}
                  </button>
                </div>
              </div>

              <div className="apt3c-control-group">
                <div className="apt3c-section-row">
                  <span className="group-label">Live Section Plane Clipping</span>
                  <button
                    type="button"
                    className={sectionEnabled ? 'toggle-pill is-on' : 'toggle-pill'}
                    aria-pressed={sectionEnabled}
                    onClick={() => setSectionEnabled(!sectionEnabled)}
                  >
                    {sectionEnabled ? 'Section ON' : 'Section OFF'}
                  </button>
                </div>
                {sectionEnabled && (
                  <div className="apt3c-section-controls">
                    <div className="segmented">
                      <button
                        type="button"
                        aria-pressed={sectionAxis === 'y'}
                        onClick={() => setSectionAxis('y')}
                      >
                        Height Cut (Y)
                      </button>
                      <button
                        type="button"
                        aria-pressed={sectionAxis === 'x'}
                        onClick={() => setSectionAxis('x')}
                      >
                        Cross Slice (X)
                      </button>
                    </div>
                    <label className="slider-row">
                      <span>
                        Cut Plane:{' '}
                        {sectionAxis === 'y'
                          ? `${sectionCutValue.toFixed(2)} m above slab`
                          : `${sectionCutValue.toFixed(2)} m East-West`}
                      </span>
                      <input
                        type="range"
                        min={sectionAxis === 'y' ? 0.35 : -6.5}
                        max={sectionAxis === 'y' ? 3.2 : 6.5}
                        step={0.05}
                        value={sectionCutValue}
                        aria-label="Live WebGL section plane cut coordinate"
                        onChange={(e) => setSectionCutValue(Number(e.target.value))}
                      />
                    </label>
                  </div>
                )}
              </div>

              <div className="apt3c-control-group">
                <span className="group-label">Inspect Room (Click 3D, Blueprint, or Pill)</span>
                <div className="apt3c-room-pills">
                  {SELECTABLE_ROOM_ORDER.map((rid) => {
                    const rm = blueprintData.rooms.find((r) => r.id === rid);
                    if (!rm) return null;
                    return (
                      <button
                        key={rid}
                        type="button"
                        aria-pressed={selectedRoomId === rid}
                        onClick={() => setSelectedRoomId(selectedRoomId === rid ? null : rid, true)}
                      >
                        {rm.name}
                      </button>
                    );
                  })}
                </div>
              </div>
            </>
          )}

          {studioTab !== 'build' && <InteriorCustomizerControls mode={studioTab} />}

          <div className="apt3c-room-readout" aria-live="polite">
            {selectedRoom ? (
              <>
                <div className="readout-title">
                  <strong>{selectedRoom.name}</strong>
                  <span>{selectedRoom.areaSqm} sq m</span>
                </div>
                <p>
                  <b>Brochure:</b> {selectedRoom.imperial} · <b>CAD:</b> {selectedRoom.metricMm} mm
                </p>
                <small>Source: {selectedRoom.dimensionSource}. Finishes & staging indicative.</small>
              </>
            ) : (
              <>
                <strong>Provenance & Architectural Notice</strong>
                <small>
                  {activeLayoutId === '3C'
                    ? 'Type 3C combines verified Brochure p.29 & HRERA A-32/A-40 coordinates with bespoke furnished GLB staging. Textures & furnishings are illustrative studio staging.'
                    : `Type ${activeLayoutId} renders parametric CAD zone massing calibrated directly to verified ${blueprintData.meta.provenance}. Indicative furnishing blocks only.`}
                </small>
              </>
            )}
          </div>
        </aside>
      </div>
    </section>
  );
}
