import * as THREE from 'three';
import type { LightingMode } from '../data/types';

export function floorElevationMeters(level: number): number {
  if (level === 0) return 4.5;
  return 9.0 + (level - 1) * 3.35 + 1.65;
}

export const STUDIO_MATERIALS = {
  stone: new THREE.MeshStandardMaterial({ color: 0xc6c4b5, roughness: 0.72, metalness: 0.05 }),
  glass: new THREE.MeshStandardMaterial({ color: 0x527778, roughness: 0.28, metalness: 0.18 }),
  stilt: new THREE.MeshStandardMaterial({ color: 0x8d8f82, roughness: 0.8, metalness: 0.05 }),
  activeGold: new THREE.MeshStandardMaterial({
    color: 0xcbb68e,
    roughness: 0.35,
    metalness: 0.32,
    emissive: 0x3b2e18,
    emissiveIntensity: 0.35,
  }),
  lawn: new THREE.MeshStandardMaterial({ color: 0x536c4f, roughness: 0.88 }),
  water: new THREE.MeshStandardMaterial({ color: 0x4b9c9d, roughness: 0.14, metalness: 0.12 }),
  road: new THREE.MeshStandardMaterial({ color: 0x515852, roughness: 0.85 }),
  clubhouse: new THREE.MeshStandardMaterial({ color: 0xe8e1d0, roughness: 0.65 }),
  deckSage: new THREE.MeshStandardMaterial({ color: 0x78916c, roughness: 0.8 }),
  plazaSand: new THREE.MeshStandardMaterial({ color: 0x9b8b67, roughness: 0.78 }),
};

export interface LightingProfile {
  background: string;
  fogColor: string;
  hemiSky: string;
  hemiGround: string;
  hemiIntensity: number;
  sunColor: string;
  sunIntensity: number;
  sunPosition: [number, number, number];
}

export const LIGHTING_PROFILES: Record<LightingMode, LightingProfile> = {
  daylight: {
    background: '#223034',
    fogColor: '#8d9d9a',
    hemiSky: '#f6f2e8',
    hemiGround: '#545b4f',
    hemiIntensity: 1.85,
    sunColor: '#ffe7c4',
    sunIntensity: 2.95,
    sunPosition: [110, 185, 115],
  },
  dusk: {
    background: '#141d26',
    fogColor: '#232f3d',
    hemiSky: '#8ea8c9',
    hemiGround: '#242c33',
    hemiIntensity: 1.35,
    sunColor: '#ffa76b',
    sunIntensity: 2.05,
    sunPosition: [-120, 72, -80],
  },
};
