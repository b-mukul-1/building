import { useEffect, useRef, useState } from 'react';
import {
  getTowerRecord,
  projectData,
  serializeSceneToQuery,
  useElevateStore,
} from '../store/useElevateStore';
import { ElevateCanvas } from '../scene/ElevateCanvas';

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

  const selectTower = useElevateStore((s) => s.selectTower);
  const setFloor = useElevateStore((s) => s.setFloor);
  const setSpread = useElevateStore((s) => s.setSpread);
  const setCameraMode = useElevateStore((s) => s.setCameraMode);
  const setLightingMode = useElevateStore((s) => s.setLightingMode);
  const setModelLod = useElevateStore((s) => s.setModelLod);
  const resetView = useElevateStore((s) => s.resetView);

  const towerRecord = getTowerRecord(selectedTower);

  useEffect(() => {
    const onScroll = () => {
      if (reducedMotion || !sectionRef.current) return;
      const rect = sectionRef.current.getBoundingClientRect();
      if (rect.top <= 60 && rect.bottom > window.innerHeight) {
        const denom = rect.height - window.innerHeight + 60;
        if (denom > 0) {
          const next = Math.max(0, Math.min(1, (60 - rect.top) / denom));
          setSpread(next);
        }
      }
    };

    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [reducedMotion, setSpread]);

  const handleCopyShareLink = async () => {
    const query = serializeSceneToQuery({
      tower: selectedTower,
      floor,
      spread,
      slotIndex,
      cameraMode,
      lightingMode,
    });
    const shareUrl = `${window.location.origin}${window.location.pathname}${query}#explore`;
    window.history.replaceState(null, '', `${query}#explore`);
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  return (
    <section id="explore" ref={sectionRef} className="experience" aria-labelledby="stage-heading">
      <div className="stage">
        <div className="stage-canvas-wrap">
          <ElevateCanvas />
        </div>

        <aside className="control-aside" aria-label="Tower and floor controls">
          <div className="eyebrow">01 / SELECT AN ELEVATION</div>
          <h2 id="stage-heading">
            Discover
            <br />
            your floor.
          </h2>
          <p className="notice">
            Illustrative geometry, not an as-built model. Floor selection is a study of recorded
            levels, not saleable inventory.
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
          <p className="hint">Drag canvas to orbit · scroll page or drag slider to separate floors</p>
        </aside>

        <div className="stage-hud">
          <div className="stage-label" id="stage-label">
            TOWER {selectedTower} / LEVEL {floor === 0 ? 'STILT' : String(floor).padStart(2, '0')} /{' '}
            {modelSource === 'blender-glb' ? 'BLENDER GLB SCHEMATIC' : 'SCHEMATIC MASSING'}
          </div>
        </div>
      </div>
    </section>
  );
}
