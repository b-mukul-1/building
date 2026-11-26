import { projectData, useElevateStore } from '../store/useElevateStore';

export function WebGLFallback() {
  const selectedTower = useElevateStore((s) => s.tower);
  const floor = useElevateStore((s) => s.floor);
  const selectTower = useElevateStore((s) => s.selectTower);

  return (
    <div className="fallback-panel" role="region" aria-label="Accessible spatial fallback">
      <div className="eyebrow">NON-WEBGL SCHEMATIC MATRIX</div>
      <p className="notice">
        3D rendering is unavailable or disabled in this browser context. All tower records,
        level ranges, and documented layout figures remain accessible.
      </p>
      <div className="fallback-grid">
        {projectData.towers.map((t) => {
          const active = t.id === selectedTower;
          return (
            <button
              key={t.id}
              type="button"
              className="fallback-card"
              data-active={active}
              onClick={() => selectTower(t.id)}
            >
              <strong>Tower {t.id}</strong>
              <div>Phase {t.phase}</div>
              <div>{t.units} residences</div>
              <div>Top floor: {t.topRecordedFloor}</div>
              {active && <div>Selected level: {floor === 0 ? 'Stilt / ground' : floor}</div>}
            </button>
          );
        })}
      </div>
    </div>
  );
}
