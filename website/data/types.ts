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

export type InteriorWallMode = 'all' | 'cutaway' | 'hidden';
export type InteriorCameraPreset = 'cinematic' | 'top' | 'room';
export type InteriorLightingPreset = 'daylight' | 'evening';
export type WalkthroughMode = 'guided' | 'free';
export type TimeOfDayPreset = 'morning' | 'afternoon' | 'sunset' | 'nighttime';

export interface WalkthroughPortal {
  id: string;
  rooms: [string, string];
  pos: [number, number, number];
}

export interface WalkthroughGuidedWaypoint {
  t: number;
  stage: string;
  roomId: string | null;
  cutaway: number;
  eye: [number, number, number];
  look: [number, number, number];
}

export interface WalkthroughRoomViewpoint {
  eye: [number, number, number];
  look: [number, number, number];
}

export interface BlueprintRoom {
  id: string;
  name: string;
  category: 'living' | 'bedroom' | 'bath' | 'service' | 'circulation' | 'balcony';
  boundsRawXZ: [number, number, number, number];
  boundsXZ: [number, number, number, number];
  polygonXZ: [number, number][];
  centerXZ: [number, number];
  widthM: number;
  depthM: number;
  areaSqm: number;
  imperial: string;
  metricMm: string;
  dimensionSource: string;
  floorMaterial: 'marble' | 'wood_laminate' | 'vitrified_tile' | 'anti_skid_tile' | 'timber_deck';
}

export interface BlueprintWallOpening {
  id: string;
  type: 'door' | 'slider' | 'window' | 'arched_opening';
  u0: number;
  u1: number;
  sillM: number;
  headM: number;
}

export interface BlueprintWall {
  id: string;
  p1: [number, number];
  p2: [number, number];
  lengthM: number;
  thicknessM: number;
  heightM: number;
  kind: 'external' | 'internal' | 'parapet';
  openings: BlueprintWallOpening[];
}

export interface BlueprintColumn {
  id: string;
  centerXZ: [number, number];
  sizeM: [number, number, number];
}

export interface BlueprintDimension {
  id: string;
  p1: [number, number];
  p2: [number, number];
  labelImperial: string;
  labelMetric: string;
  roomId: string;
}

export interface BlueprintFurnitureItem {
  id: string;
  roomId: string;
  kind: string;
  label: string;
  centerXZ: [number, number];
  sizeM: [number, number, number];
  rotDeg: number;
  stageGroup: 'fittings' | 'furniture' | 'decor';
}

export interface ApartmentBlueprintData {
  schemaVersion: string;
  meta: {
    id: string;
    name: string;
    superSqft: number;
    superSqm: number;
    carpetSqft: number;
    carpetSqm: number;
    balconySqft: number;
    balconySqm: number;
    floorToFloorM: number;
    slabThicknessM: number;
    clearHeightM: number;
    externalWallThicknessM: number;
    internalWallThicknessM: number;
    originOffsetRawXZ: [number, number];
    boundsM: {
      minX: number;
      maxX: number;
      minZ: number;
      maxZ: number;
      widthM: number;
      depthM: number;
    };
    provenance: string;
    unresolved: string[];
  };
  rooms: BlueprintRoom[];
  columns: BlueprintColumn[];
  walls: BlueprintWall[];
  dimensions: BlueprintDimension[];
  furniture: BlueprintFurnitureItem[];
  walkthrough?: {
    eyeHeightM: number;
    roomViewpoints: Record<string, WalkthroughRoomViewpoint>;
    portals: WalkthroughPortal[];
    guidedWaypoints: WalkthroughGuidedWaypoint[];
  };
}
