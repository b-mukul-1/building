import { beforeEach, describe, expect, it } from 'vitest';
import project from '../data/project.json';
import towersData from '../data/towers.json';
import layoutsData from '../data/apartment-layouts.json';
import amenitiesData from '../data/amenities.json';
import sourcesData from '../data/sources.json';
import {
  parseSceneFromSearch,
  serializeSceneToQuery,
  useElevateStore,
} from '../store/useElevateStore';

describe('Elevate data provenance & reconciliation', () => {
  it('unit counts reconcile across phases, towers, and OC totals', () => {
    expect(project.towers.reduce((n, t) => n + t.units, 0)).toBe(556);
    expect(
      project.towers.filter((t) => t.phase === 1).reduce((n, t) => n + t.units, 0),
    ).toBe(308);
    expect(
      project.towers.filter((t) => t.phase === 2).reduce((n, t) => n + t.units, 0),
    ).toBe(248);
  });

  it('all tower floor schedules reconcile exactly to sanctioned unit counts', () => {
    for (const tower of towersData.towers) {
      const sumFromSchedule = tower.floorSchedule.reduce((acc, f) => acc + f.unitsOnFloor, 0);
      expect(sumFromSchedule).toBe(tower.unitsSanctioned);
      expect(tower.floorSchedule[0].kind).toBe('non_residential_stilt');
      expect(tower.floorSchedule[0].unitsOnFloor).toBe(0);
    }

    const towerD = towersData.towers.find((t) => t.id === 'D');
    const towerE = towersData.towers.find((t) => t.id === 'E');
    expect(towerD?.unitMix.counts).toEqual({ '3A': 31, '3B': 64, '3C': 33 });
    expect(towerE?.unitMix.counts).toEqual({ '3A': 31, '3B': 29, '3C': 60 });
  });

  it('all known typical slots resolve to documented layouts and room tables exist', () => {
    for (const tower of project.towers) {
      for (const id of tower.typicalSlots ?? []) {
        expect(project.layouts.some((x) => x.id === id)).toBe(true);
      }
      for (const id of tower.upperWingSlots ?? []) {
        expect(project.layouts.some((x) => x.id === id)).toBe(true);
      }
    }

    expect(layoutsData.layouts).toHaveLength(4);
    for (const layout of layoutsData.layouts) {
      expect(layout.rooms.length).toBeGreaterThan(8);
    }
    expect(amenitiesData.masterPlanFeatures).toHaveLength(20);
    expect(sourcesData.webAndRegulatorySources.length).toBeGreaterThanOrEqual(10);
  });
});

describe('Elevate Zustand state store', () => {
  beforeEach(() => {
    useElevateStore.setState({
      tower: 'A',
      floor: 12,
      spread: 0,
      slotIndex: null,
      cameraMode: 'master',
      lightingMode: 'daylight',
      reducedMotion: false,
      webglAvailable: true,
      modelSource: 'procedural-fallback',
      resetCounter: 0,
    });
  });

  it('clamps floor safely when switching from Tower B (33) to Tower C (30)', () => {
    const store = useElevateStore.getState();
    store.selectTower('B');
    store.setFloor(33);
    expect(useElevateStore.getState().floor).toBe(33);

    store.selectTower('C');
    expect(useElevateStore.getState().tower).toBe('C');
    expect(useElevateStore.getState().floor).toBe(30);
    expect(useElevateStore.getState().slotIndex).toBeNull();
  });

  it('serializes and parses scene state deterministically without personal data', () => {
    const query = serializeSceneToQuery({
      tower: 'B',
      floor: 24,
      spread: 0.65,
      slotIndex: 3,
      cameraMode: 'tower',
      lightingMode: 'dusk',
    });

    const parsed = parseSceneFromSearch(query);
    expect(parsed).toEqual({
      tower: 'B',
      floor: 24,
      spread: 0.65,
      slotIndex: 3,
      cameraMode: 'tower',
      lightingMode: 'dusk',
    });
  });

  it('clamps out-of-range floors and rejects invalid slot indices', () => {
    const parsed = parseSceneFromSearch('?tower=D&floor=40&slot=9');
    expect(parsed.tower).toBe('D');
    expect(parsed.floor).toBe(33);
    expect(parsed.slotIndex).toBeUndefined();
  });
});
