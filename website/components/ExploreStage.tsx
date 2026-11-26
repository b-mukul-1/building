import { useEffect, useRef, useState } from 'react';
import {
  descentPathData,
  geoContextData,
  getTowerRecord,
  projectData,
  serializeSceneToQuery,
  useElevateStore,
} from '../store/useElevateStore';
import { ElevateCanvas } from '../scene/ElevateCanvas';
import { getActivePinsForStage } from '../scene/GeoEnvironmentScene';
import { scrollWindowToProgress } from './StudioHeader';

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

  const selectedTower = useElevateStore((s) => s.tower);
  const floor = useElevateStore((s) => s.floor);
  const spread = useElevateStore((s) => s.spread);
  const slotIndex = useElevateStore((s) => s.slotIndex);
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

  const selectTower = useElevateStore((s) => s.selectTower);
  const setFloor = useElevateStore((s) => s.setFloor);
  const setSpread = useElevateStore((s) => s.setSpread);
  const setCameraMode = useElevateStore((s) => s.setCameraMode);
  const setLightingMode = useElevateStore((s) => s.setLightingMode);
  const setModelLod = useElevateStore((s) => s.setModelLod);
  const setJourneyProgress = useElevateStore((s) => s.setJourneyProgress);
  const resetView = useElevateStore((s) => s.resetView);

  const towerRecord = getTowerRecord(selectedTower);
  const isExplore = activeStage === 7 || journeyProgress >= 0.93 || !webglAvailable || reducedMotion;
  const stageMeta =
    descentPathData.stages.find((s) => s.stage === activeStage) ?? descentPathData.stages[0];

  useEffect(() => {
    const syncFromScroll = () => {
      if (reducedMotion || !webglAvailable || !sectionRef.current) return;
      const rect = sectionRef.current.getBoundingClientRect();
      const denom = rect.height - window.innerHeight + 58;
      if (denom <= 40) return;

      const raw = (58 - rect.top) / denom;
      const clamped = Math.max(0, Math.min(1, raw));
      setJourneyProgress(clamped, window.innerWidth < 820);
    };

    window.addEventListener('scroll', syncFromScroll, { passive: true });
    window.addEventListener('resize', syncFromScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', syncFromScroll);
      window.removeEventListener('resize', syncFromScroll);
    };
  }, [reducedMotion, webglAvailable, setJourneyProgress]);

  const jumpToStage = (stageNumber: number) => {
    const stageObj = descentPathData.stages.find((s) => s.stage === stageNumber);
    if (!stageObj) return;
    setJourneyProgress(stageObj.progress, window.innerWidth < 820);
    scrollWindowToProgress(stageObj.progress);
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

        {/* Projected Screen-Space Landmarks / Boundary / Tower / Amenity Pins */}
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
              </div>
            </div>

            <nav className="chapter-rail" aria-label="Opening descent chapters">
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
          </div>
        )}

        {/* Stage 7: Interactive Development Explorer */}
        <aside
          className={isExplore ? 'control-aside control-aside-open' : 'control-aside'}
          aria-label="Tower and floor controls"
          aria-hidden={!isExplore}
        >
          <div className="aside-top-row">
            <div className="eyebrow">07 / SELECT AN ELEVATION</div>
            {webglAvailable && !reducedMotion && (
              <button
                type="button"
                className="ghost revisit-btn"
                onClick={() => jumpToStage(1)}
              >
                ↑ Replay aerial descent
              </button>
            )}
          </div>

          <h2 id="stage-heading">
            Discover
            <br />
            your floor.
          </h2>
          <p className="notice">
            Illustrative geometry calibrated to HRERA A-01 &amp; Copernicus DEM 90m. Floor selection
            is a study of recorded levels, not live saleable inventory.
          </p>

          <div className="choices" role="group" aria-label="Tower selection">
            {projectData.towers.map((t) => (
              <button
                key={t.id}
                type="button"
                data-tower={t.id}
                aria-label={`Tower ${t.id}`}
                aria-pressed={t.id === selectedTower}
                onClick={() => selectTower(t.id)}
              >
                {t.id}
              </button>
            ))}
          </div>

          <label className="control-label" htmlFor="floor-range">
            Recorded level{' '}
            <output id="floor-output">
              {floor === 0 ? 'Stilt / ground' : String(floor).padStart(2, '0')}
            </output>
          </label>
          <input
            id="floor-range"
            type="range"
            min={0}
            max={towerRecord.topRecordedFloor}
            value={floor}
            onChange={(e) => setFloor(Number(e.target.value))}
          />

          <label className="control-label" htmlFor="explode-range">
            Disassembly <output id="explode-output">{Math.round(spread * 100)}%</output>
          </label>
          <input
            id="explode-range"
            type="range"
            min={0}
            max={100}
            value={Math.round(spread * 100)}
            onChange={(e) => setSpread(Number(e.target.value) / 100)}
          />

          <div className="segmented" role="group" aria-label="Camera framing">
            <button
              type="button"
              aria-pressed={cameraMode === 'master'}
              onClick={() => setCameraMode('master')}
            >
              Master plan
            </button>
            <button
              type="button"
              aria-pressed={cameraMode === 'tower'}
              onClick={() => setCameraMode('tower')}
            >
              Focus Tower {selectedTower}
            </button>
          </div>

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
            <button type="button" id="reset-view" onClick={resetView}>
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
            Drag canvas to orbit · scroll page back up to replay descent · pick any floor plate
          </p>
        </aside>

        <div className={isExplore ? 'stage-hud stage-hud-split' : 'stage-hud'}>
          <div className="stage-label" id="stage-label">
            {isExplore ? (
              <>
                TOWER {selectedTower} / LEVEL {floor === 0 ? 'STILT' : String(floor).padStart(2, '0')} /{' '}
                {modelSource === 'blender-glb' ? 'BLENDER GLB SCHEMATIC' : 'SCHEMATIC MASSING'}
              </>
            ) : (
              <>
                STAGE {String(activeStage).padStart(2, '0')} / 07 · {stageMeta.slug.toUpperCase()} · LOD{' '}
                {modelLod.toUpperCase()} · {modelSource === 'blender-glb' ? 'BLENDER GLB SCHEMATIC' : 'MASSING'}
              </>
            )}
          </div>
          <div className="geo-attribution" id="geo-attribution">
            © OpenStreetMap contributors (ODbL) · Copernicus DEM GLO-90
            {webglAvailable
              ? ` · ${cityLoaded ? 'City ✓' : 'City…'} · ${sector59Loaded ? 'Sector 59 ✓' : 'Sector 59…'}`
              : ' · Accessible Matrix'}
          </div>
        </div>
      </div>
    </section>
  );
}
