export type TowerId = 'A' | 'B' | 'C' | 'D' | 'E';
export type LayoutId = '3A' | '3B' | '3C' | '4';
export type CameraMode = 'master' | 'tower';
export type LightingMode = 'daylight' | 'dusk';

export interface TowerRecord {
  id: TowerId;
  phase: 1 | 2;
  topRecordedFloor: number;
  units: number;
  schematicPosition: [number, number];
  typicalSlots: LayoutId[] | null;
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

export interface ProjectData {
  name: string;
  sector: string;
  status: string;
  residences: number;
  marketedAcres: number;
  location: {
    latitude: number;
    longitude: number;
    status: string;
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
