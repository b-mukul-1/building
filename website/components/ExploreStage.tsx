import { useEffect, useMemo, useRef, useState } from 'react';
import { getFloorUnitSlots } from '../data/towerSlots';
import type { TowerId } from '../data/types';
import {
  descentPathData,
  geoContextData,
  getTowerRecord,
  projectData,
  serializeSceneToQuery,
  useElevateStore,
} from '../store/useElevateStore';
import { cinematicManifest, useCinemaStore } from '../store/useCinemaStore';
import { ElevateCanvas } from '../scene/ElevateCanvas';
import { getActivePinsForStage } from '../scene/GeoEnvironmentScene';
import {
  cancelDisassemblyAnimation,
  playCollapseSequence,
  playExtractFloorSequence,
} from '../scene/disassemblyController';
import { DESCENT_END_SCROLL_FRAC, scrollWindowToProgress } from './StudioHeader';
import { ScrollMouseCue } from './ScrollMouseCue';

const STAGE_SHORT_NAMES = [
  'City',
  'Infra',
  'Approach',
  'Boundary',
  'Towers',
  'Sanctuary',
  'Explore',
];

export function ExploreStage() {
  const sectionRef = useRef<HTMLElement | null>(null);
  const [copied, setCopied] = useState(false);
  const [panelCollapsed, setPanelCollapsed] = useState(false);

  const selectedTower = useElevateStore((s) => s.tower);
  const floor = useElevateStore((s) => s.floor);
  const spread = useElevateStore((s) => s.spread);
  const slotIndex = useElevateStore((s) => s.slotIndex);
  const hoveredUnitIndex = useElevateStore((s) => s.hoveredUnitIndex);
  const cameraMode = useElevateStore((s) => s.cameraMode);
  const lightingMode = useElevateStore((s) => s.lightingMode);
  const modelLod = useElevateStore((s) => s.modelLod);
  const reducedMotion = useElevateStore((s) => s.reducedMotion);
  const modelSource = useElevateStore((s) => s.modelSource);
  const activeStage = useElevateStore((s) => s.activeStage);
  const journeyProgress = useElevateStore((s) => s.journeyProgress);
  const cityLoaded = useElevateStore((s) => s.cityLoaded);
  const sector59Loaded = useElevateStore((s) => s.sector59Loaded);
  const webglAvailable = useElevateStore((s) => s.webglAvailable);
  const floorExtracted = useElevateStore((s) => s.floorExtracted);

  const selectTower = useElevateStore((s) => s.selectTower);
  const setFloor = useElevateStore((s) => s.setFloor);
  const setSpread = useElevateStore((s) => s.setSpread);
  const setSlotIndex = useElevateStore((s) => s.setSlotIndex);
  const setHoveredUnitIndex = useElevateStore((s) => s.setHoveredUnitIndex);
  const setCameraMode = useElevateStore((s) => s.setCameraMode);
  const setLightingMode = useElevateStore((s) => s.setLightingMode);
  const setModelLod = useElevateStore((s) => s.setModelLod);
  const setJourneyProgress = useElevateStore((s) => s.setJourneyProgress);

  const towerRecord = getTowerRecord(selectedTower);
  const isExplore =
    activeStage === 7 || journeyProgress >= 0.93 || !webglAvailable || reducedMotion;
  const stageMeta =
    descentPathData.stages.find((s) => s.stage === activeStage) ?? descentPathData.stages[0];

  const floorSlots = useMemo(
    () => getFloorUnitSlots(selectedTower, floor),
    [selectedTower, floor],
  );

  const urlGuardActiveRef = useRef<boolean>(
    typeof window !== 'undefined' &&
      (window.location.search.includes('spread=') || window.location.search.includes('cam=extracted')),
  );

  // Bidirectional deterministic scroll handler:
  // 0..DESCENT_END_SCROLL_FRAC -> 7-stage city descent (journeyProgress 0..1)
  // DESCENT_END_SCROLL_FRAC..1 -> forward & reverse floor disassembly transform (spread 0..1)
  useEffect(() => {
    let prevScrollY = window.scrollY;
    const mountedAt = performance.now();
    let userWheelTouched = false;

    const markUserScroll = () => {
      userWheelTouched = true;
      urlGuardActiveRef.current = false;
    };

    const syncFromScroll = () => {
      if (reducedMotion || !webglAvailable || !sectionRef.current) return;
      const curY = window.scrollY;
      // Ignore browser automatic scroll-restoration firing on reload without user scroll input
      if (!userWheelTouched && urlGuardActiveRef.current) {
        if (Math.abs(curY - prevScrollY) < 2 || performance.now() - mountedAt < 3000) {
          prevScrollY = curY;
          return;
        }
      }
      if (!userWheelTouched && performance.now() - mountedAt < 1200) {
        prevScrollY = curY;
        return;
      }
      if (Math.abs(curY - prevScrollY) < 1) return;
      prevScrollY = curY;

      const rect = sectionRef.current.getBoundingClientRect();
      const denom = rect.height - window.innerHeight + 50;
      if (denom <= 40) return;

      const raw = (50 - rect.top) / denom;
      const clampedScroll = Math.max(0, Math.min(1, raw));
      const compact = window.innerWidth < 820;

      if (clampedScroll <= DESCENT_END_SCROLL_FRAC) {
        const nextJourney = Math.min(1, clampedScroll / DESCENT_END_SCROLL_FRAC);
        setJourneyProgress(nextJourney, compact);
        if (useElevateStore.getState().spread > 0) {
          cancelDisassemblyAnimation();
          setSpread(0);
          if (useElevateStore.getState().cameraMode === 'extracted') {
            setCameraMode('master');
          }
        }
      } else {
        setJourneyProgress(1.0, compact);
        const rawDisassembly =
          (clampedScroll - DESCENT_END_SCROLL_FRAC) / (1 - DESCENT_END_SCROLL_FRAC);
        cancelDisassemblyAnimation();
        setSpread(Math.max(0, Math.min(1, rawDisassembly)));
      }
    };

    window.addEventListener('wheel', markUserScroll, { passive: true });
    window.addEventListener('touchmove', markUserScroll, { passive: true });
    window.addEventListener('scroll', syncFromScroll, { passive: true });
    window.addEventListener('resize', syncFromScroll, { passive: true });
    return () => {
      window.removeEventListener('wheel', markUserScroll);
      window.removeEventListener('touchmove', markUserScroll);
      window.removeEventListener('scroll', syncFromScroll);
      window.removeEventListener('resize', syncFromScroll);
    };
  }, [reducedMotion, webglAvailable, setJourneyProgress, setSpread, setCameraMode]);

  // Persist interactive selection in shareable URL query string cleanly inside Explore phase
  useEffect(() => {
    if (!webglAvailable || !isExplore) return;
    const currentParams = new URLSearchParams(window.location.search);
    if (currentParams.get('webgl') === '0') return;

    const query = serializeSceneToQuery({
      tower: selectedTower,
      floor,
      spread,
      slotIndex,
      cameraMode,
      lightingMode,
    });
    const nextUrl = `${window.location.pathname}${query}&stage=explore${window.location.hash}`;
    window.history.replaceState(null, '', nextUrl);
  }, [
    webglAvailable,
    isExplore,
    selectedTower,
    floor,
    spread,
    slotIndex,
    cameraMode,
    lightingMode,
  ]);

  // Keyboard accessibility for interactive 3D exploration
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!isExplore) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')
      ) {
        return;
      }

      const key = e.key.toLowerCase();
      const towerMap: Record<string, TowerId> = {
        a: 'A',
        b: 'B',
        c: 'C',
        d: 'D',
        e: 'E',
        '1': 'A',
        '2': 'B',
        '3': 'C',
        '4': 'D',
        '5': 'E',
      };

      if (towerMap[key]) {
        e.preventDefault();
        cancelDisassemblyAnimation();
        const tid = towerMap[key];
        selectTower(tid);
        return;
      }

      const state = useElevateStore.getState();
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        cancelDisassemblyAnimation();
        const nextF = Math.min(getTowerRecord(state.tower).topRecordedFloor, state.floor + 1);
        setFloor(nextF);
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        cancelDisassemblyAnimation();
        const nextF = Math.max(0, state.floor - 1);
        setFloor(nextF);
      } else if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
        const slots = getFloorUnitSlots(state.tower, state.floor);
        if (slots.length > 0 && state.floor > 0) {
          e.preventDefault();
          const dir = e.key === 'ArrowRight' ? 1 : -1;
          const nextIdx =
            state.slotIndex === null
              ? 0
              : (state.slotIndex + dir + slots.length) % slots.length;
          setSlotIndex(nextIdx);
        }
      } else if (e.key === ' ') {
        if (target?.tagName !== 'BUTTON') {
          e.preventDefault();
          const targetFloor = state.floor > 0 ? state.floor : 12;
          if (state.floorExtracted && state.spread > 0.7) {
            playCollapseSequence('tower');
          } else {
            playExtractFloorSequence(state.tower, targetFloor);
          }
        }
      } else if (e.key === 'Escape') {
        e.preventDefault();
        playCollapseSequence('master');
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isExplore, selectTower, setFloor, setSlotIndex]);

  const jumpToStage = (stageNumber: number) => {
    const stageObj = descentPathData.stages.find((s) => s.stage === stageNumber);
    if (!stageObj) return;
    scrollWindowToProgress(stageObj.progress, 0);
  };

  const handleCopyShareLink = async () => {
    const query = serializeSceneToQuery({
      tower: selectedTower,
      floor,
      spread,
      slotIndex,
      cameraMode,
      lightingMode,
    });
    const shareUrl = `${window.location.origin}${window.location.pathname}${query}&stage=explore#explore`;
    window.history.replaceState(null, '', `${query}&stage=explore#explore`);
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  const HeadingTag = activeStage === 1 ? 'h1' : 'h2';
  const activePins = webglAvailable ? getActivePinsForStage(activeStage, sector59Loaded) : [];

  const modeSummary =
    floorExtracted && floor > 0 && spread > 0.55
      ? `FLOOR ${String(floor).padStart(2, '0')} EXTRACTED · OVERHEAD`
      : cameraMode === 'tower'
        ? `ORBITING TOWER ${selectedTower}`
        : 'MASTER PLAN · ALL TOWERS';

  return (
    <section
      id="explore"
      ref={sectionRef}
      className={isExplore ? 'experience experience-explore' : 'experience'}
      aria-label="Continuous spatial descent and interactive studio"
    >
      <div className="stage">
        <div className={isExplore ? 'stage-canvas-wrap stage-canvas-split' : 'stage-canvas-wrap'}>
          <ElevateCanvas />
        </div>

        {/* Stages 1-6: Projected landmarks, boundary, tower & amenity pins */}
        {webglAvailable && !isExplore && (
          <div id="spatial-pin-layer" className="spatial-pin-layer" aria-hidden="true">
            {activePins.map((pin) => (
              <div
                key={pin.id}
                data-pin-id={pin.id}
                className={pin.accent ? 'spatial-pin spatial-pin-accent' : 'spatial-pin'}
                style={{ opacity: 0 }}
              >
                <span className="spatial-pin-dot" />
                <span className="spatial-pin-body">
                  <strong>{pin.label}</strong>
                  {pin.detail ? <small>{pin.detail}</small> : null}
                </span>
              </div>
            ))}
          </div>
        )}

        {/* Stage 7: Projected floating unit tags over extracted floor wing overlays */}
        {webglAvailable && isExplore && floorSlots.length > 0 && (
          <div id="unit-pin-layer" className="spatial-pin-layer" aria-hidden="true">
            {floorSlots.map((slot) => (
              <div
                key={`unit-pin-${selectedTower}-${floor}-${slot.slotIndex}`}
                data-unit-slot={slot.slotIndex}
                className={
                  slotIndex === slot.slotIndex
                    ? 'spatial-pin spatial-pin-accent'
                    : hoveredUnitIndex === slot.slotIndex
                      ? 'spatial-pin spatial-pin-accent'
                      : 'spatial-pin'
                }
                style={{ opacity: 0 }}
              >
                <span className="spatial-pin-dot" />
                <span className="spatial-pin-body">
                  <strong>
                    {slot.wingCode} · Type {slot.layoutId}
                  </strong>
                  <small>{slot.layout.superSqft.toLocaleString()} sq ft</small>
                </span>
              </div>
            ))}
          </div>
        )}

        {/* Stages 1-6: Continuous Editorial Opening Overlay */}
        {webglAvailable && (
          <div
            className={isExplore ? 'descent-hud descent-hud-hidden' : 'descent-hud'}
            aria-hidden={isExplore}
          >
            <div className="descent-card">
              <div className="eyebrow">{stageMeta.eyebrow}</div>
              <HeadingTag className="descent-title">{stageMeta.title}</HeadingTag>
              <p className="descent-caption">{stageMeta.caption}</p>

              {activeStage === 1 && (
                <div className="descent-metrics" aria-label="Verified development summary">
                  <span>
                    <b>{projectData.towers.length}</b> towers
                  </span>
                  <span>
                    <b>{projectData.residences}</b> residences
                  </span>
                  <span>
                    <b>{geoContextData.elevateParcel.sanctionedAcres}</b> acres
                  </span>
                  <span>
                    <b>{geoContextData.meta.siteDatumMetersAmsl}m</b> AMSL
                  </span>
                </div>
              )}

              <div className="descent-actions">
                <button
                  type="button"
                  id="next-chapter-btn"
                  onClick={() => jumpToStage(Math.min(7, activeStage + 1))}
                >
                  {activeStage < 6 ? 'Continue descent ↓' : 'Enter interactive studio ↓'}
                </button>
                <button
                  type="button"
                  id="skip-to-explore"
                  className="ghost"
                  onClick={() => jumpToStage(7)}
                >
                  Skip to 07 Explore →
                </button>
                {(() => {
                  const matched = cinematicManifest.scenes.find(
                    (s) => s.targetAnchor.section === 'explore' && s.targetAnchor.stage === activeStage,
                  );
                  return matched ? (
                    <button
                      type="button"
                      className="ghost"
                      onClick={() => useCinemaStore.getState().startMatchedScene(matched.id)}
                    >
                      Play Scene {matched.id} Film ▸
                    </button>
                  ) : null;
                })()}
              </div>
            </div>

            <nav className="chapter-rail" aria-label="Opening descent chapters">
              <span className="chapter-rail-label">Tap stage</span>
              {descentPathData.stages.map((s) => (
                <button
                  key={s.stage}
                  type="button"
                  data-stage={s.stage}
                  aria-pressed={activeStage === s.stage}
                  onClick={() => jumpToStage(s.stage)}
                >
                  <span className="chapter-num">{String(s.stage).padStart(2, '0')}</span>
                  <span className="chapter-name">{STAGE_SHORT_NAMES[s.stage - 1]}</span>
                </button>
              ))}
            </nav>

            <ScrollMouseCue
              testId="scroll-mouse-cue"
              label="Scroll anywhere to descend"
              sublabel="Tap stage 01–07 on right · or Skip to Explore"
              onClick={() => jumpToStage(Math.min(7, activeStage + 1))}
            />
          </div>
        )}

        {isExplore && (
          <ScrollMouseCue
            compact
            testId="explore-scroll-cue"
            label="Scroll anywhere"
            sublabel="Drag 3D to orbit · Ctrl/⌘ + scroll zoom"
          />
        )}

        {isExplore && panelCollapsed && (
          <button
            type="button"
            id="reopen-explore-dock-btn"
            className="dock-reopen-pill"
            onClick={() => setPanelCollapsed(false)}
          >
            Studio Controls ⊞
          </button>
        )}

        {/* Stage 7: Signature Interactive Tower & Floor Exploration Studio */}
        <aside
          className={
            isExplore
              ? panelCollapsed
                ? 'control-aside control-aside-open control-aside-collapsed'
                : 'control-aside control-aside-open'
              : 'control-aside'
          }
          aria-label="Tower and floor controls"
          aria-hidden={!isExplore || panelCollapsed}
        >
          <div className="aside-top-row">
            <div className="eyebrow">07 / {modeSummary}</div>
            <div className="aside-top-actions">
              {webglAvailable && !reducedMotion && (
                <button
                  type="button"
                  className="ghost revisit-btn"
                  onClick={() => jumpToStage(1)}
                >
                  ↑ Stages 1–6
                </button>
              )}
              <button
                type="button"
                id="toggle-explore-dock-btn"
                className="dock-collapse-btn"
                aria-expanded={!panelCollapsed}
                onClick={() => setPanelCollapsed(true)}
              >
                Hide ✕
              </button>
            </div>
          </div>

          <h2 id="stage-heading">
            Discover
            <br />
            your floor.
          </h2>
          <p className="notice">
            Click any tower level in 3D or use controls below to trigger floor separation &amp;
            overhead inspection. No live availability or unverified flat allocations.
          </p>
          <div className="tap-guide-pill">
            Where to tap: Tower A–E buttons · Floor slider · Wing pills · or directly on any 3D tower
          </div>

          <div className="choices" role="group" aria-label="Tower selection">
            {projectData.towers.map((t) => (
              <button
                key={t.id}
                type="button"
                data-tower={t.id}
                aria-label={`Tower ${t.id}, Phase ${t.phase}, ${t.topRecordedFloor} floors`}
                aria-pressed={t.id === selectedTower}
                onClick={() => {
                  cancelDisassemblyAnimation();
                  selectTower(t.id);
                }}
              >
                {t.id}
              </button>
            ))}
          </div>

          <div className="floor-control-row">
            <label className="control-label" htmlFor="floor-range">
              Recorded level{' '}
              <output id="floor-output">
                {floor === 0 ? 'Stilt / ground' : String(floor).padStart(2, '0')}
              </output>
            </label>
            <div className="floor-stepper">
              <button
                type="button"
                className="ghost step-btn"
                aria-label="Decrease level"
                disabled={floor <= 0}
                onClick={() => {
                  cancelDisassemblyAnimation();
                  setFloor(floor - 1);
                }}
              >
                −
              </button>
              <input
                id="floor-range"
                type="range"
                min={0}
                max={towerRecord.topRecordedFloor}
                value={floor}
                aria-valuetext={
                  floor === 0 ? 'Stilt / ground' : `Level ${String(floor).padStart(2, '0')}`
                }
                onChange={(e) => {
                  cancelDisassemblyAnimation();
                  setFloor(Number(e.target.value));
                }}
              />
              <button
                type="button"
                className="ghost step-btn"
                aria-label="Increase level"
                disabled={floor >= towerRecord.topRecordedFloor}
                onClick={() => {
                  cancelDisassemblyAnimation();
                  setFloor(floor + 1);
                }}
              >
                +
              </button>
            </div>
          </div>

          <div className="action-row extract-row">
            <button
              type="button"
              id="extract-floor-btn"
              disabled={floor === 0}
              onClick={() => {
                if (floorExtracted && spread > 0.72) {
                  playCollapseSequence('tower');
                } else {
                  playExtractFloorSequence(selectedTower, floor);
                }
              }}
            >
              {floor === 0
                ? 'Select Level 01+ to Extract'
                : floorExtracted && spread > 0.72
                  ? `Collapse Level ${String(floor).padStart(2, '0')}`
                  : `Extract Level ${String(floor).padStart(2, '0')} ↗`}
            </button>
          </div>

          <label className="control-label" htmlFor="explode-range">
            Disassembly <output id="explode-output">{Math.round(spread * 100)}%</output>
          </label>
          <input
            id="explode-range"
            type="range"
            min={0}
            max={100}
            value={Math.round(spread * 100)}
            onChange={(e) => {
              cancelDisassemblyAnimation();
              setSpread(Number(e.target.value) / 100);
            }}
          />

          <div className="segmented" role="group" aria-label="Camera framing">
            <button
              type="button"
              aria-pressed={cameraMode === 'master'}
              onClick={() => {
                cancelDisassemblyAnimation();
                setCameraMode('master');
              }}
            >
              Master plan
            </button>
            <button
              type="button"
              aria-pressed={cameraMode === 'tower'}
              onClick={() => {
                cancelDisassemblyAnimation();
                setCameraMode('tower');
              }}
            >
              Focus Tower {selectedTower}
            </button>
            <button
              type="button"
              aria-pressed={cameraMode === 'extracted'}
              disabled={floor === 0}
              onClick={() => {
                if (floor > 0) playExtractFloorSequence(selectedTower, floor);
              }}
            >
              Overhead Floor
            </button>
          </div>

          {/* Interactive Apartment Selector inside Aside when residential floor > 0 */}
          {floor > 0 && floorSlots.length > 0 && (
            <div className="aside-units-box" aria-label="Floor wing selector">
              <div className="eyebrow">
                SELECTABLE WING BAYS · LEVEL {String(floor).padStart(2, '0')}
              </div>
              <div className="aside-unit-grid">
                {floorSlots.map((slot) => (
                  <button
                    key={`${selectedTower}-${floor}-aside-${slot.slotIndex}`}
                    type="button"
                    data-unit-btn={slot.slotIndex}
                    aria-pressed={slotIndex === slot.slotIndex}
                    onMouseEnter={() => setHoveredUnitIndex(slot.slotIndex)}
                    onMouseLeave={() => setHoveredUnitIndex(null)}
                    onClick={() => {
                      setSlotIndex(slot.slotIndex);
                      if (spread < 0.72 && webglAvailable) {
                        playExtractFloorSequence(selectedTower, floor);
                      }
                    }}
                  >
                    <strong>
                      {slot.wingCode} · Type {slot.layoutId}
                    </strong>
                    <span>{slot.layout.superSqft.toLocaleString()} sq ft</span>
                  </button>
                ))}
              </div>
              <p className="notice">{floorSlots[0].provenanceBadge}</p>
            </div>
          )}

          <div className="segmented" role="group" aria-label="Lighting study">
            <button
              type="button"
              aria-pressed={lightingMode === 'daylight'}
              onClick={() => setLightingMode('daylight')}
            >
              Daylight
            </button>
            <button
              type="button"
              aria-pressed={lightingMode === 'dusk'}
              onClick={() => setLightingMode('dusk')}
            >
              Dusk study
            </button>
          </div>

          <div className="segmented" role="group" aria-label="Model detail level">
            {(['lightweight', 'medium', 'detailed'] as const).map((lodOption) => (
              <button
                key={lodOption}
                type="button"
                aria-pressed={modelLod === lodOption}
                onClick={() => setModelLod(lodOption)}
              >
                {lodOption === 'lightweight' ? 'Light' : lodOption === 'medium' ? 'Med' : 'Detail'}
              </button>
            ))}
          </div>

          <div className="action-row">
            <button
              type="button"
              id="reset-view"
              onClick={() => {
                urlGuardActiveRef.current = false;
                playCollapseSequence('master');
              }}
            >
              Return to master plan
            </button>
            <button type="button" className="ghost" onClick={handleCopyShareLink}>
              {copied ? 'Link updated ✓' : 'Share state link'}
            </button>
          </div>

          <p className="info-line" id="tower-info">
            Tower {towerRecord.id} · Phase {towerRecord.phase} · {towerRecord.units} sanctioned
            residences · top recorded floor {towerRecord.topRecordedFloor} · OC {towerRecord.oc} ·
            RBTA / Arcop
          </p>
          <p className="hint">
            Scroll anywhere to navigate · click any 3D floor · Drag to orbit (Ctrl/⌘ + scroll to
            zoom) · Keys: A–E, ↑↓, Space, Esc
          </p>
        </aside>

        <div className={isExplore && !panelCollapsed ? 'stage-hud stage-hud-split' : 'stage-hud'}>
          <div className="stage-label" id="stage-label" data-model-source={modelSource}>
            {isExplore ? (
              <>
                TOWER {selectedTower} / LEVEL {floor === 0 ? 'STILT' : String(floor).padStart(2, '0')}{' '}
                {floorExtracted && spread > 0.6 ? '/ EXTRACTED ' : ''}/{' '}
                {modelSource === 'blender-glb' ? 'ARCHITECTURAL 3D MODEL' : 'SITE MASSING'}
              </>
            ) : (
              <>
                STAGE {String(activeStage).padStart(2, '0')} / 07 · {stageMeta.slug.toUpperCase()} ·{' '}
                {modelSource === 'blender-glb' ? 'ARCHITECTURAL 3D' : 'SITE MASSING'}
              </>
            )}
          </div>
          <div className="geo-attribution" id="geo-attribution">
            © OpenStreetMap contributors (ODbL) · Copernicus DEM GLO-90
            {webglAvailable
              ? !cityLoaded || !sector59Loaded
                ? ' · Loading Topography…'
                : ' · Verified Topography'
              : ' · Accessible Matrix'}
          </div>
        </div>
      </div>
    </section>
  );
}
