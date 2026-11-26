import { beforeEach, describe, expect, it } from 'vitest';
import project from '../data/project.json';
import {
  parseSceneFromSearch,
  serializeSceneToQuery,
  useElevateStore,
} from '../store/useElevateStore';

describe('Elevate data provenance & reconciliation', () => {
  it('unit counts reconcile across phases and total', () => {
    expect(project.towers.reduce((n, t) => n + t.units, 0)).toBe(556);
    expect(
      project.towers.filter((t) => t.phase === 1).reduce((n, t) => n + t.units, 0),
    ).toBe(308);
    expect(
      project.towers.filter((t) => t.phase === 2).reduce((n, t) => n + t.units, 0),
    ).toBe(248);
  });

  it('all known brochure slots resolve and unresolved Phase II towers remain null', () => {
    for (const tower of project.towers) {
      if (tower.phase === 2) {
        expect(tower.typicalSlots).toBeNull();
      } else {
        expect(Array.isArray(tower.typicalSlots)).toBe(true);
        for (const id of tower.typicalSlots ?? []) {
          expect(project.layouts.some((layout) => layout.id === id)).toBe(true);
        }
      }
    }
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

  it('ignores invalid slot indices for Phase II unresolved towers', () => {
    const parsed = parseSceneFromSearch('?tower=D&floor=40&slot=0');
    expect(parsed.tower).toBe('D');
    expect(parsed.floor).toBe(33);
    expect(parsed.slotIndex).toBeUndefined();
  });
});
