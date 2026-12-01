import { getFloorUnitSlots } from '../data/towerSlots';
import { getTowerRecord, projectData, useElevateStore } from '../store/useElevateStore';
import { useApartmentStore } from '../store/useApartmentStore';
import layoutsJson from '../data/apartment-layouts.json';
import type { DetailedLayoutRecord, LayoutRecord } from '../data/types';

const detailedLayouts = layoutsJson.layouts as DetailedLayoutRecord[];

function AreaProportionDiagram({ layout }: { layout: LayoutRecord }) {
  const remainderSqft = Math.max(0, layout.superSqft - layout.carpetSqft - layout.balconySqft);
  const total = layout.superSqft || 1;
  const carpetPct = (layout.carpetSqft / total) * 100;
  const balconyPct = (layout.balconySqft / total) * 100;
  const remainderPct = (remainderSqft / total) * 100;

  return (
    <figure className="area-diagram">
      <svg
        viewBox="0 0 420 118"
        width="100%"
        role="img"
        aria-label={`Proportional area breakdown for ${layout.id}: ${layout.carpetSqft} sq ft carpet, ${layout.balconySqft} sq ft balcony, ${layout.superSqft} sq ft super area`}
      >
        <rect x="0" y="14" width="420" height="32" fill="#20302a" stroke="#cbb68e44" />
        <rect x="0" y="14" width={(420 * carpetPct) / 100} height="32" fill="#cbb68e" />
        <rect
          x={(420 * carpetPct) / 100}
          y="14"
          width={(420 * balconyPct) / 100}
          height="32"
          fill="#4b9c9d"
        />
        <rect
          x={(420 * (carpetPct + balconyPct)) / 100}
          y="14"
          width={(420 * remainderPct) / 100}
          height="32"
          fill="#536c4f"
        />
        <text x="0" y="72" fill="#cbb68e" fontSize="11" fontFamily="system-ui, sans-serif">
          Carpet: {layout.carpetSqft.toLocaleString()} sq ft ({carpetPct.toFixed(1)}%)
        </text>
        <text x="0" y="90" fill="#77c3c4" fontSize="11" fontFamily="system-ui, sans-serif">
          Balcony: {layout.balconySqft.toLocaleString()} sq ft ({balconyPct.toFixed(1)}%)
        </text>
        <text x="0" y="108" fill="#a8bca3" fontSize="11" fontFamily="system-ui, sans-serif">
          Walls / Circulation / Share to Super: {remainderSqft.toLocaleString()} sq ft (
          {remainderPct.toFixed(1)}%)
        </text>
      </svg>
      <figcaption>
        PROPORTIONAL AREA SCHEMATIC — ROOM DIMENSIONS SOURCED TO BROCHURE &amp; HRERA A-32/A-40
      </figcaption>
    </figure>
  );
}

export function BlueprintSection() {
  const selectedTower = useElevateStore((s) => s.tower);
  const floor = useElevateStore((s) => s.floor);
  const slotIndex = useElevateStore((s) => s.slotIndex);
  const setSlotIndex = useElevateStore((s) => s.setSlotIndex);

  const towerRecord = getTowerRecord(selectedTower);
  const inUpperSetback =
    towerRecord.steppedSetbackFloor !== undefined &&
    towerRecord.steppedSetbackFloor !== null &&
    floor > towerRecord.steppedSetbackFloor;

  const activeFloorSlots = getFloorUnitSlots(selectedTower, floor);

  const clampedSlotIdx =
    slotIndex !== null && slotIndex < activeFloorSlots.length ? slotIndex : null;

  const selectedSlotSpec =
    clampedSlotIdx !== null ? activeFloorSlots[clampedSlotIdx] : null;
  const selectedLayoutId = selectedSlotSpec ? selectedSlotSpec.layoutId : null;
  const selectedLayout = selectedSlotSpec ? selectedSlotSpec.layout : null;
  const detailedRecord = selectedLayoutId
    ? detailedLayouts.find((l) => l.id === selectedLayoutId) ?? null
    : null;

  return (
    <section className="plans" id="plans" aria-labelledby="plans-heading">
      <div className="eyebrow">02 / APARTMENT DISCOVERY</div>
      <h2 id="plans-heading">Inside the residence.</h2>
      <p>
        {towerRecord.slotSource ??
          'Typical layouts from published brochure and HRERA filings. Individual apartment flat numbers remain unresolved pending final as-built unit allocation schedules.'}
      </p>

      <div className="slots" role="group" aria-label="Floor slot configurations">
        {activeFloorSlots.map((slot) => (
          <button
            key={`${towerRecord.id}-${floor}-${slot.slotIndex}-${slot.layoutId}`}
            type="button"
            aria-pressed={clampedSlotIdx === slot.slotIndex}
            onClick={() => setSlotIndex(slot.slotIndex)}
          >
            Typical slot {slot.slotIndex + 1} · {slot.layoutId} ({slot.wingCode})
          </button>
        ))}
      </div>

      <div className="detail" aria-live="polite">
        {floor === 0 ? (
          <div>
            <strong>Tower {towerRecord.id} — Stilt / Ground Level</strong>
            <p>
              Non-residential podium level (+1.00 m datum, service transition at +5.65 m, first
              residential level at +9.00 m). Select Level 01–{towerRecord.topRecordedFloor} to
              inspect residential configurations.
            </p>
          </div>
        ) : selectedLayout && detailedRecord && selectedSlotSpec ? (
          <>
            <div>
              <strong>
                {selectedLayout.name} · Type {selectedLayout.id} ({selectedSlotSpec.wingLabel})
              </strong>
              <p>
                {selectedLayout.superSqft.toLocaleString()} sq ft super area ·{' '}
                {selectedLayout.carpetSqft.toLocaleString()} sq ft carpet area ·{' '}
                {selectedLayout.balconySqft} sq ft balcony
              </p>
              <p className="notice">
                Tower {towerRecord.id} · Level {String(floor).padStart(2, '0')} (
                {inUpperSetback ? 'stepped upper wing' : 'typical floor plate'}).{' '}
                {selectedSlotSpec.provenanceDetail} Official flat unit numbers remain unresolved
                pending developer allocation schedule.{' '}
                <a
                  className="detail-link"
                  href={towerRecord.phase === 2 ? projectData.sources.phase2 : projectData.sources.brochure}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  {towerRecord.phase === 2 ? 'View Phase II HRERA record ↗' : 'View source brochure ↗'}
                </a>
                {' · '}
                <a
                  className="detail-link"
                  href="#interior-3c"
                  onClick={() => useApartmentStore.getState().setActiveLayoutId(selectedLayout.id)}
                >
                  Launch Type {selectedLayout.id} in 3D Studio ↓
                </a>
              </p>

              <div className="room-table-wrap">
                <table className="room-table">
                  <thead>
                    <tr>
                      <th>Space</th>
                      <th>Brochure (ft/in)</th>
                      <th>HRERA CAD (mm)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {detailedRecord.rooms.slice(0, 10).map((room) => (
                      <tr key={room.name}>
                        <td>{room.name}</td>
                        <td>{room.imperial}</td>
                        <td>{room.metricMm ?? 'Brochure only'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
            <AreaProportionDiagram layout={selectedLayout} />
          </>
        ) : (
          <div>
            <strong>Select a typical slot on Tower {towerRecord.id}</strong>
            <p>
              Choose one of the {activeFloorSlots.length} floor slots above to inspect published
              super, carpet, and balcony areas alongside extracted room dimensions. Individual unit
              numbers remain unresolved pending developer allocation schedules.
            </p>
          </div>
        )}
      </div>
    </section>
  );
}
