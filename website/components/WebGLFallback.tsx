import { projectData, useElevateStore } from '../store/useElevateStore';

export function WebGLFallback({
  contextLost = false,
  onRetry,
}: {
  contextLost?: boolean;
  onRetry?: () => void;
} = {}) {
  const selectedTower = useElevateStore((s) => s.tower);
  const floor = useElevateStore((s) => s.floor);
  const selectTower = useElevateStore((s) => s.selectTower);

  return (
    <div className="fallback-panel" role="region" aria-label="Accessible spatial fallback">
      <div className="eyebrow">
        {contextLost ? 'LOW-MEMORY ACCESSIBLE MATRIX' : 'NON-WEBGL ARCHITECTURAL MATRIX'}
      </div>
      <p className="notice">
        {contextLost
          ? '3D graphics paused to protect device memory. All tower records, floor ranges, and documented layouts remain accessible.'
          : '3D rendering is unavailable or disabled in this browser context. All tower records, level ranges, and documented layout figures remain accessible.'}
      </p>
      {onRetry && (
        <div style={{ marginBottom: 14 }}>
          <button type="button" className="adv-sec-btn" onClick={onRetry}>
            Reload 3D Canvas
          </button>
        </div>
      )}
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
