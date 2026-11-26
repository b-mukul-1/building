import projectJson from './project.json';
import type { LayoutId, LayoutRecord, ProjectData, TowerId, TowerRecord } from './types';

const projectData = projectJson as unknown as ProjectData;

export type WingCode = 'NW' | 'NE' | 'SW' | 'SE' | 'W' | 'E';
export type SlotProvenanceLevel =
  | 'verified_hrera_cad'
  | 'verified_symmetric_pair'
  | 'brochure_indicative';

export interface FloorUnitSlotSpec {
  slotIndex: number;
  layoutId: LayoutId;
  wingCode: WingCode;
  wingLabel: string;
  localOffset: [number, number, number];
  wingSize: [number, number];
  provenanceLevel: SlotProvenanceLevel;
  provenanceBadge: string;
  provenanceDetail: string;
  layout: LayoutRecord;
}

const EXTRACT_VECTORS: Record<TowerId, [number, number, number]> = {
  A: [1, 0, -0.45],
  B: [1, 0, 0.45],
  C: [0, 0, 1],
  D: [-1, 0, 0.45],
  E: [-1, 0, -0.45],
};

/**
 * Normalized outward floor-extraction vector per tower so sliding trays move away from
 * the central landscaped courtyard into open peripheral sky without colliding with neighboring towers.
 */
export function getTowerExtractDirection(id: TowerId): [number, number, number] {
  const [vx, vy, vz] = EXTRACT_VECTORS[id];
  const len = Math.hypot(vx, vy, vz) || 1;
  return [vx / len, vy / len, vz / len];
}

export function computeFloorVerticalPosition(
  floor: number,
  selectedFloor: number,
  isSelectedTower: boolean,
  spread: number,
): number {
  const baseY = floor === 0 ? 0 : 9.0 + (floor - 1) * 3.35;
  if (!isSelectedTower || spread <= 0.0001) return baseY;

  // Keep stilt/ground (0) anchored on podium; fan levels upward smoothly around selectedFloor
  const lowerGap = 0.85 * spread;
  const featuredGapBelow = selectedFloor > 0 ? 5.8 * spread : 0;
  const featuredGapAbove = 9.4 * spread;
  const upperGap = 1.05 * spread;

  if (floor === 0) return 0;
  if (floor < selectedFloor) {
    return baseY + floor * lowerGap;
  }
  if (floor === selectedFloor) {
    return baseY + selectedFloor * lowerGap + featuredGapBelow;
  }
  return (
    baseY +
    selectedFloor * lowerGap +
    featuredGapBelow +
    featuredGapAbove +
    (floor - selectedFloor - 1) * upperGap
  );
}

export function computeFloorLateralExtraction(
  towerId: TowerId,
  floor: number,
  selectedFloor: number,
  isSelectedTower: boolean,
  spread: number,
): [number, number] {
  if (!isSelectedTower || floor === 0 || floor !== selectedFloor || spread <= 0.02) {
    return [0, 0];
  }
  // Smooth delayed slide beginning at 20% spread and locking crisp by 90%
  const slideT = Math.max(0, Math.min(1, (spread - 0.18) / 0.72));
  const eased = slideT * slideT * (3 - 2 * slideT);
  const [dx, , dz] = getTowerExtractDirection(towerId);
  const maxTravelMeters = 24.0;
  return [dx * maxTravelMeters * eased, dz * maxTravelMeters * eased];
}

const H_TYPICAL_WINGS: Record<
  TowerId,
  Array<{ layoutId: LayoutId; wingCode: WingCode; wingLabel: string; offset: [number, number] }>
> = {
  // Brochure p.27 key plan: NW 3B, NE 3C, SW 3C, SE 3A (tall East wings rise S+31)
  A: [
    { layoutId: '3B', wingCode: 'NW', wingLabel: 'North-West Wing', offset: [-8.4, -7.4] },
    { layoutId: '3C', wingCode: 'NE', wingLabel: 'North-East Wing', offset: [8.4, -7.4] },
    { layoutId: '3C', wingCode: 'SW', wingLabel: 'South-West Wing', offset: [-8.4, 7.4] },
    { layoutId: '3A', wingCode: 'SE', wingLabel: 'South-East Wing', offset: [8.4, 7.4] },
  ],
  // Brochure p.27 key plan: NW 3A, NE 3B, SW 3B, SE 3C (tall East wings rise S+33)
  B: [
    { layoutId: '3A', wingCode: 'NW', wingLabel: 'North-West Wing', offset: [-8.4, -7.4] },
    { layoutId: '3B', wingCode: 'NE', wingLabel: 'North-East Wing', offset: [8.4, -7.4] },
    { layoutId: '3B', wingCode: 'SW', wingLabel: 'South-West Wing', offset: [-8.4, 7.4] },
    { layoutId: '3C', wingCode: 'SE', wingLabel: 'South-East Wing', offset: [8.4, 7.4] },
  ],
  // Handled directly below (twin symmetrical Type 4 wings)
  C: [],
  // HRERA 1395 A-32/A-34 + Form REP-I: 31x3A + 64x3B + 33x3C = 128 (tall West side rises S+33)
  D: [
    { layoutId: '3C', wingCode: 'NW', wingLabel: 'West Wing Bay 1', offset: [-8.4, -7.4] },
    { layoutId: '3B', wingCode: 'SW', wingLabel: 'West Wing Bay 2', offset: [-8.4, 7.4] },
    { layoutId: '3B', wingCode: 'NE', wingLabel: 'East Wing Bay 3', offset: [8.4, -7.4] },
    { layoutId: '3A', wingCode: 'SE', wingLabel: 'East Wing Bay 4', offset: [8.4, 7.4] },
  ],
  // HRERA 1395 A-40/A-41 + Form REP-I: 31x3A + 29x3B + 60x3C = 120 (tall West side rises S+31)
  E: [
    { layoutId: '3B', wingCode: 'NE', wingLabel: 'East Wing Bay 1', offset: [8.4, -7.4] },
    { layoutId: '3C', wingCode: 'SE', wingLabel: 'East Wing Bay 2', offset: [8.4, 7.4] },
    { layoutId: '3C', wingCode: 'NW', wingLabel: 'West Wing Bay 3', offset: [-8.4, -7.4] },
    { layoutId: '3A', wingCode: 'SW', wingLabel: 'West Wing Bay 4', offset: [-8.4, 7.4] },
  ],
};

function findLayout(id: LayoutId): LayoutRecord {
  return projectData.layouts.find((l) => l.id === id) ?? projectData.layouts[0];
}

function getTower(id: TowerId): TowerRecord {
  return projectData.towers.find((t) => t.id === id) ?? projectData.towers[0];
}

/**
 * Returns individually mapped wing/slot geometry and strict source provenance for any tower floor.
 * Floor 0 is non-residential stilt/service podium and returns [].
 */
export function getFloorUnitSlots(towerId: TowerId, floor: number): FloorUnitSlotSpec[] {
  if (floor <= 0) return [];
  const tower = getTower(towerId);

  if (towerId === 'C') {
    const layout = findLayout('4');
    return [
      {
        slotIndex: 0,
        layoutId: '4',
        wingCode: 'W',
        wingLabel: 'West Courtyard Bay',
        localOffset: [-10.6, 3.6, 0],
        wingSize: [16.2, 20.6],
        provenanceLevel: 'verified_symmetric_pair',
        provenanceBadge: 'Verified Twin-Wing (OC + Brochure)',
        provenanceDetail:
          'Symmetric twin Type 4 configuration (60 main units across Floors 01-30). Official flat numbers & post-2018 CAD unchanged/unresolved.',
        layout,
      },
      {
        slotIndex: 1,
        layoutId: '4',
        wingCode: 'E',
        wingLabel: 'East Courtyard Bay',
        localOffset: [10.6, 3.6, 0],
        wingSize: [16.2, 20.6],
        provenanceLevel: 'verified_symmetric_pair',
        provenanceBadge: 'Verified Twin-Wing (OC + Brochure)',
        provenanceDetail:
          'Symmetric twin Type 4 configuration (60 main units across Floors 01-30). Official flat numbers & post-2018 CAD unchanged/unresolved.',
        layout,
      },
    ];
  }

  const setback = tower.steppedSetbackFloor ?? 99;
  const inUpper = floor > setback;
  const tallSideX = towerId === 'A' || towerId === 'B' ? 8.4 : -8.4;

  if (towerId === 'D' || towerId === 'E') {
    const allWings = H_TYPICAL_WINGS[towerId];
    const activeWings = inUpper
      ? allWings.filter((w) => Math.sign(w.offset[0]) === Math.sign(tallSideX))
      : allWings;
    const cadRef = towerId === 'D' ? 'HRERA A-32/A-34' : 'HRERA A-40/A-41';
    return activeWings.map((w, idx) => ({
      slotIndex: idx,
      layoutId: w.layoutId,
      wingCode: w.wingCode,
      wingLabel: w.wingLabel,
      localOffset: [w.offset[0], 3.6, w.offset[1]],
      wingSize: [12.0, 10.0],
      provenanceLevel: 'verified_hrera_cad',
      provenanceBadge: `${cadRef} Verified Wing`,
      provenanceDetail: `${cadRef} & REP-I verify wing unit mix & tall-side setback; official flat numbering & directional handedness remain unresolved.`,
      layout: findLayout(w.layoutId),
    }));
  }

  // Towers A & B: stepped geometry verified on A-01 + OC; wing reading order from Brochure p.27 (indicative)
  const allWings = H_TYPICAL_WINGS[towerId];
  const activeWings = inUpper
    ? allWings.filter((w) => Math.sign(w.offset[0]) === Math.sign(tallSideX))
    : allWings;
  return activeWings.map((w, idx) => ({
    slotIndex: idx,
    layoutId: w.layoutId,
    wingCode: w.wingCode,
    wingLabel: `${w.wingLabel} (Brochure)`,
    localOffset: [w.offset[0], 3.6, w.offset[1]],
    wingSize: [12.0, 10.0],
    provenanceLevel: 'brochure_indicative',
    provenanceBadge: 'Brochure Key Plan · 2018 CAD Pending',
    provenanceDetail:
      'Placement follows historical brochure p.27 key plan (matching A-01 unit counts); 2018-10-10 Phase I individual CAD sheets & official flat numbers remain unresolved.',
    layout: findLayout(w.layoutId),
  }));
}
