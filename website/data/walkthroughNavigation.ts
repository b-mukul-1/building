import type { WingCode } from './towerSlots';
import { getFloorUnitSlots } from './towerSlots';
import type {
  ApartmentBlueprintData,
  BlueprintRoom,
  TimeOfDayPreset,
  TowerId,
} from './types';
import projectJson from './project.json';
import geoContextJson from './geo-context.json';
import type { GeoContextData, ProjectData } from './types';

const projectData = projectJson as unknown as ProjectData;
const geoData = geoContextJson as unknown as GeoContextData;

export interface SolarProfile {
  id: TimeOfDayPreset;
  label: string;
  istTime: string;
  azimuthDeg: number;
  elevationDeg: number;
  shadowBearingDeg: number;
  sunWorldDir: [number, number, number];
  sunColor: string;
  sunIntensity: number;
  skyTopColor: string;
  skyHorizonColor: string;
  hemiSkyColor: string;
  hemiGroundColor: string;
  hemiIntensity: number;
  interiorLightMult: number;
  note: string;
}

export interface BalconyContext {
  towerId: TowerId;
  floor: number;
  wingCode: WingCode;
  wingLabel: string;
  bearingDeg: number;
  facingLabel: string;
  heightAboveRoadM: number;
  elevationAmslM: number;
  worldOffsetXZ: [number, number];
  provenanceNote: string;
  usesFallbackBay: boolean;
}

const WING_BEARINGS: Record<WingCode, { deg: number; label: string }> = {
  NE: { deg: 45, label: '45° NE · Open Parkland & Aravalli Morning Light' },
  SE: { deg: 135, label: '135° SE · Golf Course Ext. Greens & Sector 60 Edge' },
  SW: { deg: 225, label: '225° SW · Central Water Spine, Towers B/C/D & Sunset' },
  NW: { deg: 315, label: '315° NW · 60 m Sector Road Arrival & Afternoon Horizon' },
  E: { deg: 90, label: '90° E · Eastern Pavilion & Courtyard Vista' },
  W: { deg: 270, label: '270° W · Western Sunset Aspect & Water Spine' },
};

const SOLAR_PRESETS: Record<TimeOfDayPreset, Omit<SolarProfile, 'shadowBearingDeg' | 'sunWorldDir'>> = {
  morning: {
    id: 'morning',
    label: 'Morning',
    istTime: '07:30 IST',
    azimuthDeg: 108,
    elevationDeg: 21,
    sunColor: '#ffd49e',
    sunIntensity: 2.35,
    skyTopColor: '#4c79a6',
    skyHorizonColor: '#f3d4aa',
    hemiSkyColor: '#ffe7c4',
    hemiGroundColor: '#4a3d2e',
    hemiIntensity: 0.78,
    interiorLightMult: 0.65,
    note: 'Low East-South-East morning shafts across 28.41° N Sector 59 lattice',
  },
  afternoon: {
    id: 'afternoon',
    label: 'Afternoon',
    istTime: '13:30 IST',
    azimuthDeg: 194,
    elevationDeg: 54,
    sunColor: '#fff4e3',
    sunIntensity: 2.65,
    skyTopColor: '#2d5c8e',
    skyHorizonColor: '#b7cde0',
    hemiSkyColor: '#f2f6ff',
    hemiGroundColor: '#564d42',
    hemiIntensity: 0.92,
    interiorLightMult: 0.45,
    note: 'High midday solar altitude casting compact south-north courtyard shadows',
  },
  sunset: {
    id: 'sunset',
    label: 'Sunset',
    istTime: '17:40 IST',
    azimuthDeg: 256,
    elevationDeg: 9,
    sunColor: '#ff9654',
    sunIntensity: 2.45,
    skyTopColor: '#242946',
    skyHorizonColor: '#e2814c',
    hemiSkyColor: '#ffb57a',
    hemiGroundColor: '#35261e',
    hemiIntensity: 0.62,
    interiorLightMult: 1.55,
    note: 'Grazing West-South-West sunset rays + warming architectural cove glow',
  },
  nighttime: {
    id: 'nighttime',
    label: 'Night',
    istTime: '21:00 IST',
    azimuthDeg: 270,
    elevationDeg: -6,
    sunColor: '#6b88bd',
    sunIntensity: 0.24,
    skyTopColor: '#060a12',
    skyHorizonColor: '#131d2e',
    hemiSkyColor: '#415780',
    hemiGroundColor: '#14110d',
    hemiIntensity: 0.34,
    interiorLightMult: 2.45,
    note: 'Lunar nocturnal sky with active 2700K coves, chandelier & bedside luminaires',
  },
};

export function computeGurugramSolarProfile(timeOfDay: TimeOfDayPreset): SolarProfile {
  const base = SOLAR_PRESETS[timeOfDay];
  const azRad = (base.azimuthDeg * Math.PI) / 180;
  const elRad = (Math.max(4, base.elevationDeg) * Math.PI) / 180;
  const cosEl = Math.cos(elRad);
  // North = -Z, East = +X in Three.js site frame
  const sx = Math.sin(azRad) * cosEl;
  const sy = Math.sin(elRad);
  const sz = -Math.cos(azRad) * cosEl;
  const len = Math.hypot(sx, sy, sz) || 1;
  return {
    ...base,
    shadowBearingDeg: (base.azimuthDeg + 180) % 360,
    sunWorldDir: [sx / len, sy / len, sz / len],
  };
}

export function rotateDirY(dir: [number, number, number], angleRad: number): [number, number, number] {
  const c = Math.cos(angleRad);
  const s = Math.sin(angleRad);
  const [x, y, z] = dir;
  return [x * c + z * s, y, -x * s + z * c];
}

export function getBalconyContextForUnit(
  towerId: TowerId,
  floor: number,
  preferredWing?: WingCode,
): BalconyContext {
  const tower = projectData.towers.find((t) => t.id === towerId) ?? projectData.towers[0];
  const safeFloor = Math.max(1, Math.min(tower.topRecordedFloor, floor));
  const heightAboveRoadM = Number((9.0 + (safeFloor - 1) * 3.35).toFixed(2));
  const elevationAmslM = Number((geoData.meta.siteDatumMetersAmsl + heightAboveRoadM).toFixed(2));

  const slots = getFloorUnitSlots(towerId, safeFloor);
  const matching3c = slots.filter((s) => s.layoutId === '3C');

  let chosenSlot =
    matching3c.find((s) => (preferredWing ? s.wingCode === preferredWing : false)) ?? matching3c[0];

  let usesFallbackBay = false;
  let effectiveTower = tower;

  if (!chosenSlot) {
    // Tower C only has Type 4 (or upper wing missing 3C); fall back cleanly while disclosing clearly
    usesFallbackBay = true;
    const fallbackTower = projectData.towers.find((t) => t.id === 'A') ?? tower;
    effectiveTower = fallbackTower;
    const fbSlots = getFloorUnitSlots(fallbackTower.id, Math.min(safeFloor, fallbackTower.topRecordedFloor));
    chosenSlot = fbSlots.find((s) => s.layoutId === '3C') ?? fbSlots[0];
  }

  const wingCode = (chosenSlot?.wingCode ?? 'NE') as WingCode;
  const wingMeta = WING_BEARINGS[wingCode] ?? WING_BEARINGS.NE;
  const tx = effectiveTower.schematicPosition[0] + (chosenSlot?.localOffset[0] ?? 0);
  const tz = effectiveTower.schematicPosition[1] + (chosenSlot?.localOffset[2] ?? 0);

  return {
    towerId,
    floor: safeFloor,
    wingCode,
    wingLabel: chosenSlot?.wingLabel ?? `${wingCode} Wing`,
    bearingDeg: wingMeta.deg,
    facingLabel: wingMeta.label,
    heightAboveRoadM,
    elevationAmslM,
    worldOffsetXZ: [tx, tz],
    usesFallbackBay,
    provenanceNote: usesFallbackBay
      ? `Tower ${towerId} Floor ${safeFloor} does not carry Type 3C in HRERA/brochure unit mixes; showing equivalent Elevation +65/${heightAboveRoadM.toFixed(0)}m courtyard horizon calibrated on schematic ${effectiveTower.id} ${wingCode}.`
      : `Aligned to verified +9.00 m datum + 3.35 m/floor (${effectiveTower.id} · Level ${String(safeFloor).padStart(2, '0')} · ${wingMeta.label}) over Copernicus DEM + OSM Sector 59 context.`,
  };
}

function catmullRom1D(p0: number, p1: number, p2: number, p3: number, t: number): number {
  const t2 = t * t;
  const t3 = t2 * t;
  return (
    0.5 *
    (2 * p1 +
      (-p0 + p2) * t +
      (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 +
      (-p0 + 3 * p1 - 3 * p2 + p3) * t3)
  );
}

export interface SampledWalkthroughPose {
  eye: [number, number, number];
  look: [number, number, number];
  cutaway: number;
  stage: string;
  roomId: string | null;
}

export function sampleWalkthroughPath(
  t: number,
  data: ApartmentBlueprintData,
): SampledWalkthroughPose {
  const wps = data.walkthrough?.guidedWaypoints;
  if (!wps || wps.length === 0) {
    return {
      eye: [0, 1.58, 0],
      look: [0, 1.4, -4],
      cutaway: 0,
      stage: 'Living & Dining',
      roomId: 'living_dining',
    };
  }
  const clamped = Math.max(0, Math.min(1, t));
  if (clamped <= wps[0].t) {
    return { ...wps[0] };
  }
  const lastIdx = wps.length - 1;
  if (clamped >= wps[lastIdx].t) {
    return { ...wps[lastIdx] };
  }

  let i = 0;
  while (i < lastIdx - 1 && clamped > wps[i + 1].t) {
    i += 1;
  }
  const a = wps[Math.max(0, i - 1)];
  const b = wps[i];
  const c = wps[Math.min(lastIdx, i + 1)];
  const d = wps[Math.min(lastIdx, i + 2)];

  const segLen = Math.max(1e-5, c.t - b.t);
  const u = Math.max(0, Math.min(1, (clamped - b.t) / segLen));

  const eye: [number, number, number] = [
    catmullRom1D(a.eye[0], b.eye[0], c.eye[0], d.eye[0], u),
    catmullRom1D(a.eye[1], b.eye[1], c.eye[1], d.eye[1], u),
    catmullRom1D(a.eye[2], b.eye[2], c.eye[2], d.eye[2], u),
  ];
  const look: [number, number, number] = [
    catmullRom1D(a.look[0], b.look[0], c.look[0], d.look[0], u),
    catmullRom1D(a.look[1], b.look[1], c.look[1], d.look[1], u),
    catmullRom1D(a.look[2], b.look[2], c.look[2], d.look[2], u),
  ];
  const cutaway = b.cutaway + (c.cutaway - b.cutaway) * u;
  const active = u < 0.5 ? b : c;
  return {
    eye,
    look,
    cutaway,
    stage: active.stage,
    roomId: active.roomId,
  };
}

export function detectRoomAtPosition(
  x: number,
  z: number,
  data: ApartmentBlueprintData,
): BlueprintRoom | null {
  for (const rm of data.rooms) {
    const [x0, z0, x1, z1] = rm.boundsXZ;
    if (x >= x0 - 0.12 && x <= x1 + 0.12 && z >= z0 - 0.12 && z <= z1 + 0.12) {
      return rm;
    }
  }
  let best: BlueprintRoom | null = null;
  let bestD = Infinity;
  for (const rm of data.rooms) {
    const d = Math.hypot(x - rm.centerXZ[0], z - rm.centerXZ[1]);
    if (d < bestD) {
      bestD = d;
      best = rm;
    }
  }
  return best;
}

export function resolveWalkthroughCollision(
  targetX: number,
  targetZ: number,
  curX: number,
  curZ: number,
  data: ApartmentBlueprintData,
  playerRadius = 0.30,
): [number, number] {
  const steps = Math.max(1, Math.min(80, Math.ceil(Math.hypot(targetX - curX, targetZ - curZ) / 0.08)));
  const stepX = (targetX - curX) / steps;
  const stepZ = (targetZ - curZ) / steps;
  let px = curX;
  let pz = curZ;

  const { minX, maxX, minZ, maxZ } = data.meta.boundsM;

  for (let s = 1; s <= steps; s += 1) {
    px += stepX;
    pz += stepZ;

    // 1. Clamp strictly inside perimeter balustrade envelope
    px = Math.max(minX + 0.38, Math.min(maxX - 0.38, px));
    pz = Math.max(minZ + 0.38, Math.min(maxZ - 0.38, pz));

    // 2. Wall-segment SDF pushing out except inside walkable door / slider / arch openings
    for (const wall of data.walls) {
      const [x1, z1] = wall.p1;
      const [x2, z2] = wall.p2;
      const dx = x2 - x1;
      const dz = z2 - z1;
      const wlen = Math.hypot(dx, dz);
      if (wlen < 0.05) continue;
      const ux = dx / wlen;
      const uz = dz / wlen;
      const u = (px - x1) * ux + (pz - z1) * uz;
      const clampedU = Math.max(0, Math.min(wlen, u));
      const cx = x1 + ux * clampedU;
      const cz = z1 + uz * clampedU;

      // Skip collision inside full-height open doorway / balcony slider / archway intervals
      let inOpenPortal = false;
      for (const op of wall.openings) {
        if (
          (op.type === 'door' || op.type === 'slider' || op.type === 'arched_opening') &&
          op.headM >= 2.05 &&
          u >= op.u0 + 0.16 &&
          u <= op.u1 - 0.16
        ) {
          inOpenPortal = true;
          break;
        }
      }
      if (inOpenPortal) continue;

      const distX = px - cx;
      const distZ = pz - cz;
      const dist = Math.hypot(distX, distZ);
      const minClear = wall.thicknessM * 0.5 + playerRadius;
      if (dist < minClear) {
        if (dist > 1e-4) {
          const push = minClear - dist;
          px += (distX / dist) * push;
          pz += (distZ / dist) * push;
        } else {
          // Orthogonal fallback push along wall normal
          px += -uz * minClear;
          pz += ux * minClear;
        }
      }
    }

    // 3. Solid furniture obstacle avoidance (beds, sofas, counters, tables)
    for (const item of data.furniture) {
      if (item.kind === 'rug' || item.kind === 'chandelier' || item.kind === 'curtain_drapes') {
        continue;
      }
      const [ix, iz] = item.centerXZ;
      const [w, , d] = item.sizeM;
      const rad = (item.rotDeg * Math.PI) / 180;
      const c = Math.cos(rad);
      const sn = Math.sin(rad);
      const dx = px - ix;
      const dz = pz - iz;
      // Rotate into furniture local axes
      const lx = dx * c + dz * sn;
      const lz = -dx * sn + dz * c;
      const hx = w * 0.5 + 0.22;
      const hz = d * 0.5 + 0.22;
      if (Math.abs(lx) < hx && Math.abs(lz) < hz) {
        const penX = hx - Math.abs(lx);
        const penZ = hz - Math.abs(lz);
        let nlx = lx;
        let nlz = lz;
        if (penX < penZ) {
          nlx = lx >= 0 ? hx : -hx;
        } else {
          nlz = lz >= 0 ? hz : -hz;
        }
        px = ix + nlx * c - nlz * sn;
        pz = iz + nlx * sn + nlz * c;
      }
    }
  }

  return [px, pz];
}

export interface RoomNavigationPlan {
  waypoints: [number, number, number][];
  finalLook: [number, number, number];
  roomIds: string[];
}

export function buildRoomNavigationPath(
  fromX: number,
  fromZ: number,
  targetRoomId: string,
  data: ApartmentBlueprintData,
): RoomNavigationPlan {
  const eyeY = data.walkthrough?.eyeHeightM ?? 1.58;
  const startRoom = detectRoomAtPosition(fromX, fromZ, data);
  const startId = startRoom?.id ?? 'living_dining';
  const targetView = data.walkthrough?.roomViewpoints[targetRoomId];
  const fallbackTarget = data.rooms.find((r) => r.id === targetRoomId);
  const endEye: [number, number, number] = targetView?.eye ?? [
    fallbackTarget?.centerXZ[0] ?? 0,
    eyeY,
    fallbackTarget?.centerXZ[1] ?? 0,
  ];
  const finalLook: [number, number, number] = targetView?.look ?? [
    endEye[0],
    1.35,
    endEye[2] - 2.0,
  ];

  if (startId === targetRoomId || !data.walkthrough?.portals?.length) {
    return {
      waypoints: [[fromX, eyeY, fromZ], endEye],
      finalLook,
      roomIds: [targetRoomId],
    };
  }

  // BFS across doorway portal graph so click-to-navigate NEVER passes through solid walls
  const adj = new Map<string, Array<{ next: string; pos: [number, number, number] }>>();
  for (const p of data.walkthrough.portals) {
    const [a, b] = p.rooms;
    if (!adj.has(a)) adj.set(a, []);
    if (!adj.has(b)) adj.set(b, []);
    adj.get(a)!.push({ next: b, pos: p.pos });
    adj.get(b)!.push({ next: a, pos: p.pos });
  }

  const queue: Array<{ room: string; pts: [number, number, number][]; chain: string[] }> = [
    { room: startId, pts: [[fromX, eyeY, fromZ]], chain: [startId] },
  ];
  const visited = new Set<string>([startId]);

  while (queue.length > 0) {
    const cur = queue.shift()!;
    if (cur.room === targetRoomId) {
      return {
        waypoints: [...cur.pts, endEye],
        finalLook,
        roomIds: cur.chain,
      };
    }
    for (const edge of adj.get(cur.room) ?? []) {
      if (!visited.has(edge.next)) {
        visited.add(edge.next);
        queue.push({
          room: edge.next,
          pts: [...cur.pts, edge.pos],
          chain: [...cur.chain, edge.next],
        });
      }
    }
  }

  return {
    waypoints: [[fromX, eyeY, fromZ], endEye],
    finalLook,
    roomIds: [startId, targetRoomId],
  };
}
