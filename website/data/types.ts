export type TowerId = 'A' | 'B' | 'C' | 'D' | 'E';
export type LayoutId = '3A' | '3B' | '3C' | '4';
export type CameraMode = 'master' | 'tower' | 'extracted';
export type LightingMode = 'daylight' | 'dusk';
export type ModelLod = 'detailed' | 'medium' | 'lightweight';

export interface TowerRecord {
  id: TowerId;
  phase: 1 | 2;
  topRecordedFloor: number;
  units: number;
  schematicPosition: [number, number];
  typicalSlots: LayoutId[] | null;
  upperWingSlots?: LayoutId[] | null;
  steppedSetbackFloor?: number | null;
  slotSource?: string;
  drawingGroups?: string[];
  oc: string;
}

export interface LayoutRecord {
  id: LayoutId;
  name: string;
  superSqft: number;
  carpetSqft: number;
  balconySqft: number;
}

export interface RoomDimension {
  name: string;
  imperial: string;
  metricMm?: string;
  metricSource?: string;
}

export interface DetailedLayoutRecord {
  id: LayoutId;
  name: string;
  provenance: string;
  areas: {
    superSqft: number;
    superSqm: number;
    carpetSqft: number;
    carpetSqm: number;
    balconySqft: number;
    balconySqm: number;
  };
  exposureAndFeatures: string[];
  rooms: RoomDimension[];
  unresolved?: string[];
}

export interface ProjectData {
  name: string;
  sector: string;
  status: string;
  residences: number;
  serviceUnits?: number;
  ewsUnits?: number;
  marketedAcres: number;
  approvedSiteAcres?: number;
  approvedSiteSqm?: number;
  architects?: {
    designArchitect: string;
    executiveArchitect: string;
  };
  location: {
    latitude: number;
    longitude: number;
    status: string;
    frontageMeters?: number;
  };
  towers: TowerRecord[];
  layouts: LayoutRecord[];
  layoutStatus: string;
  sources: Record<string, string>;
}

export interface SerializableSceneState {
  tower: TowerId;
  floor: number;
  spread: number;
  slotIndex: number | null;
  cameraMode: CameraMode;
  lightingMode: LightingMode;
}

export interface GeoLandmark {
  id: string;
  name: string;
  category: string;
  subtitle: string;
  scale: 'city' | 'neighborhood';
  lat: number;
  lon: number;
  positionThree: [number, number, number];
  distanceKm: number;
  osmId: number;
  provenance: string;
}

export interface GeoContextData {
  schemaVersion: string;
  meta: {
    centerLat: number;
    centerLon: number;
    pinStatus: string;
    siteDatumMetersAmsl: number;
    demMinMetersAmsl: number;
    demMaxMetersAmsl: number;
    attributions: string[];
    provenanceSummary: string;
  };
  counts: {
    cityRoadWays: number;
    cityRailWays: number;
    cityGreenPolys: number;
    sector59Buildings: number;
    sector59OsmHeightTagged: number;
    sector59Roads: number;
    sector59GreenAndWaterPolys: number;
    curatedLandmarks: number;
  };
  elevateParcel: {
    sanctionedAcres: number;
    approvedSqm: number;
    frontageMeters: number;
    sectorRoadMeters: number;
    serviceRoadMeters: number;
    westRastaMeters: number;
    boundaryEnvelopeXZ: [number, number][];
    provenance: string;
  };
  landmarks: GeoLandmark[];
}

export interface DescentStage {
  stage: number;
  progress: number;
  slug: string;
  eyebrow: string;
  title: string;
  caption: string;
  camThree: [number, number, number];
  targetThree: [number, number, number];
  fov: number;
  visibleScales: string[];
  renderFile: string;
}

export interface DescentWaypoint {
  t: number;
  camThree: [number, number, number];
  targetThree: [number, number, number];
}

export interface DescentPathData {
  schemaVersion: string;
  coordinateSystem: string;
  stages: DescentStage[];
  curveWaypoints: DescentWaypoint[];
}
