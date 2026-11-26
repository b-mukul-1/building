import { getTowerRecord, projectData, useElevateStore } from '../store/useElevateStore';
import type { LayoutRecord } from '../data/types';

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
        <rect
          x="0"
          y="14"
          width={(420 * carpetPct) / 100}
          height="32"
          fill="#cbb68e"
        />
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
        PROPORTIONAL AREA SCHEMATIC ONLY — NO UNVERIFIED ROOM GEOMETRY INVENTED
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
  const selectedLayoutId =
    towerRecord.typicalSlots && slotIndex !== null ? towerRecord.typicalSlots[slotIndex] : null;
  const selectedLayout = selectedLayoutId
    ? projectData.layouts.find((l) => l.id === selectedLayoutId) ?? null
    : null;

  return (
    <section className="plans" id="plans" aria-labelledby="plans-heading">
      <div className="eyebrow">02 / APARTMENT DISCOVERY</div>
      <h2 id="plans-heading">Inside the residence.</h2>
      <p>
        Historical typical layouts in published drawing reading order, not a verified floor-specific
        unit allocation.
      </p>

      <div className="slots" role="group" aria-label="Typical brochure slots">
        {towerRecord.typicalSlots?.map((layoutId, index) => (
          <button
            key={`${towerRecord.id}-${index}-${layoutId}`}
            type="button"
            aria-pressed={slotIndex === index}
            onClick={() => setSlotIndex(index)}
          >
            Typical slot {index + 1} · {layoutId}
          </button>
        ))}
      </div>

      <div className="detail" aria-live="polite">
        {towerRecord.typicalSlots === null ? (
          <div>
            <strong>Tower {towerRecord.id} mapping unresolved</strong>
            <p>
              Tower D/E detailed unit mapping requires signed HRERA plan review; no unit slots are
              invented. Documented drawing groups:{' '}
              {towerRecord.drawingGroups?.join(' · ') ?? 'unavailable'}.
            </p>
            <p>
              <a
                className="detail-link"
                href={projectData.sources.phase2}
                target="_blank"
                rel="noopener noreferrer"
              >
                View Phase II HRERA index ↗
              </a>
            </p>
          </div>
        ) : selectedLayout ? (
          <>
            <div>
              <strong>
                {selectedLayout.name} · Type {selectedLayout.id}
              </strong>
              <p>
                {selectedLayout.superSqft.toLocaleString()} sq ft super area ·{' '}
                {selectedLayout.carpetSqft.toLocaleString()} sq ft carpet area ·{' '}
                {selectedLayout.balconySqft.toLocaleString()} sq ft balcony
              </p>
              <p>
                Historical brochure figures for typical slot {(slotIndex ?? 0) + 1} in Tower{' '}
                {towerRecord.id}, not verified for level{' '}
                {floor === 0 ? 'Stilt / ground' : floor}.{' '}
                <a
                  className="detail-link"
                  href={projectData.sources.brochure}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  View source brochure ↗
                </a>
              </p>
            </div>
            <AreaProportionDiagram layout={selectedLayout} />
          </>
        ) : (
          <div>
            <strong>Select a typical slot</strong>
            <p>
              Choose one of Tower {towerRecord.id}&apos;s historical brochure slots above to inspect
              its published super, carpet, and balcony figures.
            </p>
          </div>
        )}
      </div>
    </section>
  );
}
