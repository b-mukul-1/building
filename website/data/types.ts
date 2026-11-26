export type TowerId = 'A' | 'B' | 'C' | 'D' | 'E';
export type LayoutId = '3A' | '3B' | '3C' | '4';
export type CameraMode = 'master' | 'tower';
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
