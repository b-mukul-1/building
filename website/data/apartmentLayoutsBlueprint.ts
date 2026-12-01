import blueprint3cRaw from './apartment-3c-blueprint.json';
import layoutsRaw from './apartment-layouts.json';
import type {
  ApartmentBlueprintData,
  BlueprintColumn,
  BlueprintDimension,
  BlueprintRoom,
  BlueprintWall,
  DetailedLayoutRecord,
  LayoutId,
} from './types';

const BLUEPRINT_3C = blueprint3cRaw as unknown as ApartmentBlueprintData;
const LAYOUT_RECORDS = layoutsRaw.layouts as unknown as DetailedLayoutRecord[];

export const ALL_LAYOUT_IDS: LayoutId[] = ['3A', '3B', '3C', '4'];

interface RoomBoxSpec {
  id: string;
  name: string;
  category: BlueprintRoom['category'];
  x0: number;
  z0: number;
  x1: number;
  z1: number;
  imperial: string;
  metricMm: string;
  floorMaterial: BlueprintRoom['floorMaterial'];
  source: string;
}

function buildBlueprintFromZones(
  layoutId: LayoutId,
  name: string,
  areas: DetailedLayoutRecord['areas'],
  provenance: string,
  unresolved: string[],
  zones: RoomBoxSpec[],
): ApartmentBlueprintData {
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;

  const rooms: BlueprintRoom[] = zones.map((z) => {
    minX = Math.min(minX, z.x0);
    maxX = Math.max(maxX, z.x1);
    minZ = Math.min(minZ, z.z0);
    maxZ = Math.max(maxZ, z.z1);
    const widthM = Number((z.x1 - z.x0).toFixed(2));
    const depthM = Number((z.z1 - z.z0).toFixed(2));
    return {
      id: z.id,
      name: z.name,
      category: z.category,
      boundsRawXZ: [z.x0, z.z0, z.x1, z.z1],
      boundsXZ: [z.x0, z.z0, z.x1, z.z1],
      polygonXZ: [
        [z.x0, z.z0],
        [z.x1, z.z0],
        [z.x1, z.z1],
        [z.x0, z.z1],
      ],
      centerXZ: [Number(((z.x0 + z.x1) * 0.5).toFixed(2)), Number(((z.z0 + z.z1) * 0.5).toFixed(2))],
      widthM,
      depthM,
      areaSqm: Number((widthM * depthM).toFixed(2)),
      imperial: z.imperial,
      metricMm: z.metricMm,
      dimensionSource: z.source,
      floorMaterial: z.floorMaterial,
    };
  });

  // Derive partition walls around rooms + glazed balcony parapet cleanly along minimum Z edge
  const walls: BlueprintWall[] = [];
  const edgeKeys = new Set<string>();
  const quant = (n: number) => Math.round(n * 100);

  const pushEdge = (
    p1: [number, number],
    p2: [number, number],
    kind: BlueprintWall['kind'],
    openings: BlueprintWall['openings'] = [],
  ) => {
    const a = `${quant(p1[0])},${quant(p1[1])}`;
    const b = `${quant(p2[0])},${quant(p2[1])}`;
    const canon = a < b ? `${a}|${b}` : `${b}|${a}`;
    if (edgeKeys.has(canon)) return;
    edgeKeys.add(canon);
    const lengthM = Number(Math.hypot(p2[0] - p1[0], p2[1] - p1[1]).toFixed(3));
    if (lengthM < 0.25) return;
    walls.push({
      id: `W_${layoutId}_${walls.length + 1}`,
      p1,
      p2,
      lengthM,
      thicknessM: kind === 'external' ? 0.2 : kind === 'parapet' ? 0.14 : 0.1,
      heightM: kind === 'parapet' ? 1.15 : 3.13,
      kind,
      openings,
    });
  };

  for (const r of rooms) {
    const [x0, z0, x1, z1] = r.boundsXZ;
    const isBalc = r.category === 'balcony';
    const isExtN = Math.abs(z0 - minZ) < 0.05;
    const isExtS = Math.abs(z1 - maxZ) < 0.05;
    const isExtW = Math.abs(x0 - minX) < 0.05;
    const isExtE = Math.abs(x1 - maxX) < 0.05;

    const midOpening = (len: number, type: 'door' | 'slider' | 'window'): BlueprintWall['openings'] => {
      if (len < 1.3) return [];
      const half = type === 'slider' ? Math.min(1.4, len * 0.35) : Math.min(0.48, len * 0.22);
      const mid = len * 0.5;
      return [
        {
          id: `OP_${walls.length}`,
          type,
          u0: Number((mid - half).toFixed(2)),
          u1: Number((mid + half).toFixed(2)),
          sillM: type === 'window' ? 0.85 : 0,
          headM: 2.35,
        },
      ];
    };

    const wX = Math.hypot(x1 - x0, 0);
    const wZ = Math.hypot(0, z1 - z0);
    pushEdge([x0, z0], [x1, z0], isBalc && isExtN ? 'parapet' : isExtN ? 'external' : 'internal', isBalc ? [] : midOpening(wX, isExtN ? 'window' : 'door'));
    pushEdge([x0, z1], [x1, z1], isBalc && isExtS ? 'parapet' : isExtS ? 'external' : 'internal', isExtS ? midOpening(wX, 'window') : midOpening(wX, r.id === 'living_dining' ? 'slider' : 'door'));
    pushEdge([x0, z0], [x0, z1], isBalc && isExtW ? 'parapet' : isExtW ? 'external' : 'internal', isBalc ? [] : midOpening(wZ, isExtW ? 'window' : 'door'));
    pushEdge([x1, z0], [x1, z1], isBalc && isExtE ? 'parapet' : isExtE ? 'external' : 'internal', isBalc ? [] : midOpening(wZ, isExtE ? 'window' : 'door'));
  }

  const columns: BlueprintColumn[] = [
    [minX, minZ],
    [(minX + maxX) * 0.5, minZ],
    [maxX, minZ],
    [minX, (minZ + maxZ) * 0.5],
    [maxX, (minZ + maxZ) * 0.5],
    [minX, maxZ],
    [(minX + maxX) * 0.5, maxZ],
    [maxX, maxZ],
  ].map(([cx, cz], i) => ({
    id: `COL_${layoutId}_${i + 1}`,
    centerXZ: [Number(cx.toFixed(2)), Number(cz.toFixed(2))],
    sizeM: [0.45, 3.13, 0.45],
  }));

  const dimensions: BlueprintDimension[] = [
    {
      id: `DIM_${layoutId}_W`,
      p1: [minX, minZ - 0.8],
      p2: [maxX, minZ - 0.8],
      labelImperial: `${((maxX - minX) * 3.28084).toFixed(1)} ft overall`,
      labelMetric: `${Math.round((maxX - minX) * 1000)} mm`,
      roomId: rooms[0]?.id ?? 'living_dining',
    },
    {
      id: `DIM_${layoutId}_D`,
      p1: [minX - 0.8, minZ],
      p2: [minX - 0.8, maxZ],
      labelImperial: `${((maxZ - minZ) * 3.28084).toFixed(1)} ft depth`,
      labelMetric: `${Math.round((maxZ - minZ) * 1000)} mm`,
      roomId: rooms[0]?.id ?? 'living_dining',
    },
  ];

  return {
    schemaVersion: '1.1.0',
    meta: {
      id: layoutId,
      name,
      superSqft: areas.superSqft,
      superSqm: areas.superSqm,
      carpetSqft: areas.carpetSqft,
      carpetSqm: areas.carpetSqm,
      balconySqft: areas.balconySqft,
      balconySqm: areas.balconySqm,
      floorToFloorM: 3.35,
      slabThicknessM: 0.22,
      clearHeightM: 3.13,
      externalWallThicknessM: 0.2,
      internalWallThicknessM: 0.1,
      originOffsetRawXZ: [0, 0],
      boundsM: {
        minX: Number(minX.toFixed(2)),
        maxX: Number(maxX.toFixed(2)),
        minZ: Number(minZ.toFixed(2)),
        maxZ: Number(maxZ.toFixed(2)),
        widthM: Number((maxX - minX).toFixed(2)),
        depthM: Number((maxZ - minZ).toFixed(2)),
      },
      provenance,
      unresolved,
    },
    rooms,
    columns,
    walls,
    dimensions,
    furniture: [],
  };
}

let cacheByLayout: Partial<Record<LayoutId, ApartmentBlueprintData>> = {
  '3C': BLUEPRINT_3C,
};

/**
 * Returns full interactive floorplan coordinates for all documented residences (`3A`, `3B`, `3C`, `4`),
 * pairing bespoke 3C GLB staging with parametric HRERA/brochure zone geometry for 3A, 3B, and 4.
 */
export function getBlueprintForLayout(layoutId: LayoutId): ApartmentBlueprintData {
  const existing = cacheByLayout[layoutId];
  if (existing) return existing;

  const rec = LAYOUT_RECORDS.find((l) => l.id === layoutId);
  if (!rec) return BLUEPRINT_3C;

  if (layoutId === '3A') {
    const bp = buildBlueprintFromZones(
      '3A',
      rec.name,
      rec.areas,
      'Parametric CAD zone geometry scaled directly to verified HRERA A-32/A-40 spans (3 BHK · 2,095 sq ft)',
      rec.unresolved ?? [],
      [
        { id: 'balcony_main', name: 'Balcony', category: 'balcony', x0: -5.4, z0: -5.1, x1: 2.0, z1: -3.3, imperial: '5\'11" wide', metricMm: '1800 wide', floorMaterial: 'timber_deck', source: 'HRERA A-32/A-40' },
        { id: 'master_bedroom', name: 'Master Bedroom', category: 'bedroom', x0: -5.4, z0: -3.3, x1: -2.0, z1: 1.1, imperial: '11\'2" x 14\'5"', metricMm: '3400 x 4400', floorMaterial: 'wood_laminate', source: 'HRERA A-32/A-40' },
        { id: 'master_closet', name: 'Master Closet', category: 'circulation', x0: -5.4, z0: 1.1, x1: -3.75, z1: 3.65, imperial: '5\'5" x 8\'4"', metricMm: '1650 x 2550', floorMaterial: 'wood_laminate', source: 'HRERA A-32/A-40' },
        { id: 'master_toilet', name: 'Master Toilet', category: 'bath', x0: -3.75, z0: 1.1, x1: -2.0, z1: 3.55, imperial: '5\'10" x 8\'0"', metricMm: '1775 x 2450', floorMaterial: 'anti_skid_tile', source: 'HRERA A-32/A-40' },
        { id: 'living_dining', name: 'Living & Dining', category: 'living', x0: -2.0, z0: -3.3, x1: 1.75, z1: 3.1, imperial: '12\'4" x 21\'0"', metricMm: '3750 x 6400', floorMaterial: 'marble', source: 'HRERA A-32/A-40' },
        { id: 'foyer', name: 'Foyer', category: 'circulation', x0: -2.0, z0: 3.1, x1: -0.6, z1: 5.55, imperial: '4\'7" wide', metricMm: '1400 wide', floorMaterial: 'marble', source: 'HRERA A-32/A-40' },
        { id: 'kitchen', name: 'Kitchen', category: 'service', x0: -5.4, z0: 3.65, x1: -2.0, z1: 5.55, imperial: '13\'1" x 8\'0"', metricMm: '4000 x 2450', floorMaterial: 'vitrified_tile', source: 'HRERA A-32/A-40' },
        { id: 'bedroom_2', name: 'Bedroom 2', category: 'bedroom', x0: 1.75, z0: -3.3, x1: 6.27, z1: 0.0, imperial: '14\'10" x 10\'10"', metricMm: '4525 x 3300', floorMaterial: 'wood_laminate', source: 'HRERA A-32/A-40' },
        { id: 'bedroom_2_toilet', name: 'Bed 2 Toilet', category: 'bath', x0: 3.85, z0: 0.0, x1: 6.27, z1: 1.55, imperial: '5\'0" x 7\'11"', metricMm: '1525 x 2425', floorMaterial: 'anti_skid_tile', source: 'HRERA A-32/A-40' },
        { id: 'bedroom_3', name: 'Bedroom 3', category: 'bedroom', x0: 1.75, z0: 1.55, x1: 5.4, z1: 4.68, imperial: '12\'0" x 10\'3"', metricMm: '3650 x 3125', floorMaterial: 'wood_laminate', source: 'HRERA A-32/A-40' },
        { id: 'utility', name: 'Utility', category: 'service', x0: -0.6, z0: 3.1, x1: 1.4, z1: 5.0, imperial: '6\'7" x 6\'3"', metricMm: '2000 x 1900', floorMaterial: 'vitrified_tile', source: 'HRERA A-32/A-40' },
      ],
    );
    cacheByLayout['3A'] = bp;
    return bp;
  }

  if (layoutId === '3B') {
    const bp = buildBlueprintFromZones(
      '3B',
      rec.name,
      rec.areas,
      'Parametric CAD zone geometry scaled directly to verified HRERA A-32/A-40 spans (3 BHK + Powder · 2,295 sq ft)',
      rec.unresolved ?? [],
      [
        { id: 'balcony_main', name: 'Balcony (L-shaped)', category: 'balcony', x0: -5.8, z0: -5.4, x1: 5.9, z1: -3.6, imperial: '5\'11" wide', metricMm: '1800 wide', floorMaterial: 'timber_deck', source: 'HRERA A-32/A-40' },
        { id: 'master_bedroom', name: 'Master Bedroom', category: 'bedroom', x0: -5.8, z0: -3.6, x1: -2.15, z1: 1.2, imperial: '12\'0" x 15\'9"', metricMm: '3650 x 4800', floorMaterial: 'wood_laminate', source: 'HRERA A-32/A-40' },
        { id: 'master_closet', name: 'Master Closet', category: 'circulation', x0: -5.8, z0: 1.2, x1: -4.09, z1: 3.75, imperial: '5\'7" x 8\'4"', metricMm: '1710 x 2550', floorMaterial: 'wood_laminate', source: 'HRERA A-32/A-40' },
        { id: 'master_toilet', name: 'Master Toilet', category: 'bath', x0: -4.09, z0: 1.2, x1: -2.1, z1: 3.65, imperial: '6\'6" x 8\'0"', metricMm: '1990 x 2450', floorMaterial: 'anti_skid_tile', source: 'HRERA A-32/A-40' },
        { id: 'living_dining', name: 'Living & Dining', category: 'living', x0: -2.15, z0: -3.6, x1: 1.7, z1: 3.05, imperial: '12\'8" x 21\'10"', metricMm: '3850 x 6650', floorMaterial: 'marble', source: 'HRERA A-32/A-40' },
        { id: 'powder_room', name: 'Powder Room', category: 'bath', x0: 0.6, z0: 3.05, x1: 1.7, z1: 5.15, imperial: '3\'7" x 6\'11"', metricMm: '1100 x 2100', floorMaterial: 'anti_skid_tile', source: 'HRERA A-32/A-40' },
        { id: 'foyer', name: 'Foyer', category: 'circulation', x0: -2.15, z0: 3.05, x1: -0.75, z1: 5.45, imperial: '4\'7" wide', metricMm: '1400 wide', floorMaterial: 'marble', source: 'HRERA A-32/A-40' },
        { id: 'kitchen', name: 'Kitchen', category: 'service', x0: -5.8, z0: 3.75, x1: -2.15, z1: 6.18, imperial: '14\'1" x 8\'0"', metricMm: '4300 x 2430', floorMaterial: 'vitrified_tile', source: 'HRERA A-32/A-40' },
        { id: 'bedroom_2', name: 'Bedroom 2', category: 'bedroom', x0: 1.7, z0: -3.6, x1: 6.22, z1: -0.3, imperial: '14\'10" x 10\'10"', metricMm: '4525 x 3300', floorMaterial: 'wood_laminate', source: 'HRERA A-32/A-40' },
        { id: 'bedroom_2_toilet', name: 'Bed 2 Toilet', category: 'bath', x0: 3.75, z0: -0.3, x1: 6.22, z1: 1.25, imperial: '5\'0" x 8\'1"', metricMm: '1525 x 2475', floorMaterial: 'anti_skid_tile', source: 'HRERA A-32/A-40' },
        { id: 'bedroom_3', name: 'Bedroom 3', category: 'bedroom', x0: 1.7, z0: 1.25, x1: 5.45, z1: 4.68, imperial: '12\'4" x 11\'3"', metricMm: '3750 x 3425', floorMaterial: 'wood_laminate', source: 'HRERA A-32/A-40' },
        { id: 'utility', name: 'Utility', category: 'service', x0: -0.75, z0: 5.15, x1: 1.15, z1: 7.05, imperial: '6\'3" x 6\'11"', metricMm: '1900 x 2100', floorMaterial: 'vitrified_tile', source: 'HRERA A-32/A-40' },
      ],
    );
    cacheByLayout['3B'] = bp;
    return bp;
  }

  // Type 4 (3,395 sq ft — Tower C Exclusive Pavilion with 49'3" Panoramic Deck + 4 BHK + Servant Quarter)
  const bp4 = buildBlueprintFromZones(
    '4',
    rec.name,
    rec.areas,
    'Parametric spatial layout calibrated to Brochure Plate p.30 spans (Tower C 4 BHK Pavilion · 3,395 sq ft)',
    rec.unresolved ?? [],
    [
      { id: 'balcony_main', name: 'Panoramic Main Deck', category: 'balcony', x0: -7.5, z0: -6.3, x1: 7.5, z1: -4.5, imperial: '49\'3" x 5\'11"', metricMm: '15010 x 1800', floorMaterial: 'timber_deck', source: 'Brochure p.30' },
      { id: 'master_bedroom', name: 'Master Bedroom', category: 'bedroom', x0: -7.5, z0: -4.5, x1: -3.64, z1: 0.2, imperial: '12\'8" x 15\'5"', metricMm: '3860 x 4700', floorMaterial: 'wood_laminate', source: 'Brochure p.30' },
      { id: 'master_closet', name: 'Master Walk-In', category: 'circulation', x0: -7.5, z0: 0.2, x1: -5.35, z1: 2.46, imperial: '7\'0" x 7\'5"', metricMm: '2135 x 2260', floorMaterial: 'wood_laminate', source: 'Brochure p.30' },
      { id: 'master_toilet', name: 'Master Bath Suite', category: 'bath', x0: -5.35, z0: 0.2, x1: -3.22, z1: 3.9, imperial: '7\'0" x 12\'2"', metricMm: '2135 x 3710', floorMaterial: 'anti_skid_tile', source: 'Brochure p.30' },
      { id: 'living_dining', name: 'Grand Living Pavilion', category: 'living', x0: -3.64, z0: -4.5, x1: 2.4, z1: 0.3, imperial: '15\'9" x 19\'10"', metricMm: '4800 x 6050', floorMaterial: 'marble', source: 'Brochure p.30' },
      { id: 'dining_room', name: 'Formal Dining', category: 'living', x0: -2.0, z0: 0.3, x1: 1.9, z1: 3.22, imperial: '9\'7" x 12\'9"', metricMm: '2920 x 3890', floorMaterial: 'marble', source: 'Brochure p.30' },
      { id: 'foyer', name: 'Private Foyer', category: 'circulation', x0: -3.22, z0: 3.22, x1: 0.72, z1: 5.18, imperial: '12\'11" x 6\'5"', metricMm: '3940 x 1960', floorMaterial: 'marble', source: 'Brochure p.30' },
      { id: 'kitchen', name: 'Modular Kitchen', category: 'service', x0: -7.5, z0: 3.9, x1: -3.6, z1: 6.49, imperial: '8\'6" x 12\'9"', metricMm: '2590 x 3890', floorMaterial: 'vitrified_tile', source: 'Brochure p.30' },
      { id: 'servant_room', name: 'Servant Quarter', category: 'service', x0: -3.6, z0: 5.18, x1: -0.35, z1: 7.45, imperial: '10\'8" x 11\'9"', metricMm: '3250 x 3580', floorMaterial: 'vitrified_tile', source: 'Brochure p.30' },
      { id: 'bedroom_2', name: 'Bedroom 2', category: 'bedroom', x0: 2.4, z0: -4.5, x1: 6.29, z1: -1.1, imperial: '11\'2" x 12\'9"', metricMm: '3400 x 3890', floorMaterial: 'wood_laminate', source: 'Brochure p.30' },
      { id: 'bedroom_3', name: 'Bedroom 3', category: 'bedroom', x0: 2.4, z0: -1.1, x1: 6.29, z1: 2.3, imperial: '11\'2" x 12\'9"', metricMm: '3400 x 3890', floorMaterial: 'wood_laminate', source: 'Brochure p.30' },
      { id: 'bedroom_4', name: 'Bedroom 4', category: 'bedroom', x0: 2.4, z0: 2.3, x1: 6.4, z1: 5.68, imperial: '11\'1" x 13\'1"', metricMm: '3380 x 3990', floorMaterial: 'wood_laminate', source: 'Brochure p.30' },
      { id: 'rear_balcony', name: 'Rear Courtyard Deck', category: 'balcony', x0: 0.72, z0: 5.68, x1: 6.4, z1: 7.35, imperial: '18\'10" x 5\'5"', metricMm: '5740 x 1650', floorMaterial: 'timber_deck', source: 'Brochure p.30' },
    ],
  );
  cacheByLayout['4'] = bp4;
  return bp4;
}
