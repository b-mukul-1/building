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

export interface CinematicSceneRecord {
  id: string;
  slug: string;
  title: string;
  mood: string;
  targetAnchor: {
    section: 'explore' | 'walkthrough';
    stage: number;
    startProgress: number;
    endProgress: number;
  };
  startFrameRel: string;
  endFrameRel: string;
  promptFileRel: string;
  expectedRawClipRel: string;
  recommendedSettings: {
    workflow: string;
    model: string;
    aspectRatio: string;
    durationSec: number;
    outputsPerPrompt: number;
  };
  promptText: string;
  inspection: {
    accepted: boolean;
    reason: string;
    startMae?: number;
    endMae?: number;
  };
  sourceStatus: 'google_flow_verified' | 'blender_cycles_baseline';
  mp4Url: string;
  posterUrl: string;
  mp4Bytes: number;
  durationSec: number;
  frameSequenceUrls: string[];
}

export interface CinematicManifestData {
  schemaVersion: string;
  generatedAt: string;
  pipelineNotes: string;
  counts: {
    totalScenes: number;
    googleFlowVerified: number;
    rejectedClips: number;
    cyclesBaselineFallback: number;
  };
  scenes: CinematicSceneRecord[];
}

export type InteriorThemeId =
  | 'modern_reserve'
  | 'timeless_luxury'
  | 'nordic_serenity'
  | 'midnight_residence';

export type FinishChannelId =
  | 'flooring'
  | 'furnitureStyle'
  | 'wallColor'
  | 'cabinetry'
  | 'countertop'
  | 'curtains'
  | 'lighting';

export interface FinishSelection {
  flooring: string;
  furnitureStyle: string;
  wallColor: string;
  cabinetry: string;
  countertop: string;
  curtains: string;
  lighting: string;
}

export interface FinishOptionSpec {
  id: string;
  channel: FinishChannelId;
  label: string;
  shortLabel: string;
  swatchHex: string;
  albedoHex: string;
  secondaryHex?: string;
  trimHex?: string;
  roughness: number;
  metalness: number;
  pattern?: 'marble' | 'wood' | 'stone' | 'weave';
  opacity?: number;
  lightPreset?: InteriorLightingPreset;
  ambientColor?: string;
  ambientIntensity?: number;
  keyColor?: string;
  keyIntensity?: number;
  warmLampIntensity?: number;
}

export interface InteriorThemeSpec {
  id: InteriorThemeId;
  name: string;
  tagline: string;
  paletteSwatches: string[];
  accentHex: string;
  description: string;
  finishes: FinishSelection;
}

export interface SavedInteriorConfig {
  id: string;
  name: string;
  createdAt: string;
  tower: TowerId;
  floor: number;
  slotIndex: number | null;
  themeId: InteriorThemeId;
  finishes: FinishSelection;
  cameraPreset: InteriorCameraPreset;
  selectedRoomId: string | null;
}

export type UnitAvailabilityStatus =
  | 'unverified_public_archive'
  | 'available'
  | 'reserved'
  | 'sold';

export interface AdminUnitOverride {
  unitKey: string; // e.g. "A-18-1"
  tower: TowerId;
  floor: number;
  slotIndex: number;
  layoutId: LayoutId;
  wingCode: string;
  officialFlatCode: string | null;
  availability: UnitAvailabilityStatus;
  adminPriceInr: number | null;
  advisorNote?: string;
  updatedAt: string;
}

export type LeadStatus =
  | 'pending_developer_contact'
  | 'contacted'
  | 'scheduled_by_staff'
  | 'closed';

export interface LeadAppointment {
  id: string;
  projectId: string;
  visitorName: string;
  visitorPhone: string;
  visitorEmail: string;
  preferredDate: string;
  interestedTower: TowerId;
  interestedFloor: number;
  interestedLayout: LayoutId | null;
  savedConfigSummary: string;
  channel: 'web_enquiry' | 'whatsapp_composer' | 'sales_gallery_kiosk';
  status: LeadStatus;
  advisorNote: string;
  createdAt: string;
  syncStatus?: 'webhook_synced' | 'local_queue' | 'webhook_failed';
  lastSyncAttemptAt?: string;
  syncEndpointLabel?: string;
}

export interface DeveloperProjectPack {
  schemaVersion: string;
  id: string;
  slug: string;
  developerName: string;
  projectName: string;
  sectorLocality: string;
  city: string;
  country: string;
  reraIds: string[];
  occupationCertificates: { phase: number; date: string; summary: string }[];
  whatsappE164: string | null;
  salesDeskLabel: string;
  provenanceDisclaimer: string;
  project: ProjectData;
  layouts: DetailedLayoutRecord[];
  enabledThemes: InteriorThemeId[];
}
