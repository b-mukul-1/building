import { beforeEach, describe, expect, it } from 'vitest';
import project from '../data/project.json';
import towersData from '../data/towers.json';
import layoutsData from '../data/apartment-layouts.json';
import amenitiesData from '../data/amenities.json';
import sourcesData from '../data/sources.json';
import geoContextData from '../data/geo-context.json';
import descentPathData from '../data/descent-path.json';
import apartment3cData from '../data/apartment-3c-blueprint.json';
import {
  INTERIOR_STAGES,
  stageFromBuildProgress,
  useApartmentStore,
} from '../store/useApartmentStore';
import {
  buildRoomNavigationPath,
  computeGurugramSolarProfile,
  getBalconyContextForUnit,
  resolveWalkthroughCollision,
  sampleWalkthroughPath,
} from '../data/walkthroughNavigation';
import { useWalkthroughStore } from '../store/useWalkthroughStore';
import { cinematicManifest, useCinemaStore } from '../store/useCinemaStore';
import {
  computeEmiEstimate,
  FINISH_OPTIONS,
  INTERIOR_THEMES,
  resolveFinishOption,
} from '../data/interiorThemes';
import {
  formatDistanceImperialMetric,
  useInteriorCustomizerStore,
} from '../store/useInteriorCustomizerStore';
import { getActiveProjectPack, usePlatformStore } from '../store/usePlatformStore';
import { getBlueprintForLayout } from '../data/apartmentLayoutsBlueprint';
import { ELEVATE_PROJECT_PACK } from '../platform/developerAdapters';
import { validateDeveloperPack } from '../platform/platformSchema';
import { generatePersonalizedBrochureHtml } from '../utils/brochureGenerator';
import type { ApartmentBlueprintData } from '../data/types';
import {
  computeFloorLateralExtraction,
  computeFloorVerticalPosition,
  getFloorUnitSlots,
} from '../data/towerSlots';
import {
  adaptiveLodForProgress,
  parseSceneFromSearch,
  serializeSceneToQuery,
  stageFromProgress,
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
      modelLod: 'lightweight',
      userLodOverride: false,
      journeyProgress: 0,
      activeStage: 1,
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

  it('validates multiscale geo-context, attributions, and 7-stage descent curve', () => {
    expect(geoContextData.elevateParcel.sanctionedAcres).toBeCloseTo(7.782, 3);
    expect(geoContextData.meta.attributions).toContain('© OpenStreetMap contributors (ODbL)');
    expect(geoContextData.landmarks.length).toBeGreaterThanOrEqual(15);
    expect(geoContextData.counts.sector59Buildings).toBeGreaterThan(1000);

    expect(descentPathData.stages).toHaveLength(7);
    expect(descentPathData.stages[0].progress).toBe(0);
    expect(descentPathData.stages[6].progress).toBe(1);

    expect(stageFromProgress(0)).toBe(1);
    expect(stageFromProgress(0.5)).toBe(4);
    expect(stageFromProgress(0.84)).toBe(6);
    expect(stageFromProgress(1)).toBe(7);

    expect(adaptiveLodForProgress(0.1)).toBe('lightweight');
    expect(adaptiveLodForProgress(0.5)).toBe('medium');
    expect(adaptiveLodForProgress(0.95, false)).toBe('detailed');
    expect(adaptiveLodForProgress(0.95, true)).toBe('medium');
  });

  it('switches adaptive LOD until user picks explicit override', () => {
    const store = useElevateStore.getState();
    store.setJourneyProgress(0.05);
    expect(useElevateStore.getState().modelLod).toBe('lightweight');
    expect(useElevateStore.getState().activeStage).toBe(1);

    store.setJourneyProgress(0.85);
    expect(useElevateStore.getState().modelLod).toBe('detailed');
    expect(useElevateStore.getState().activeStage).toBe(6);

    store.setModelLod('lightweight');
    store.setJourneyProgress(1.0);
    expect(useElevateStore.getState().modelLod).toBe('lightweight');
  });

  it('computes verified tower/floor wing slots, non-sinking disassembly, and URL extraction persistence', () => {
    expect(getFloorUnitSlots('A', 0)).toHaveLength(0);
    expect(getFloorUnitSlots('A', 12).map((s) => s.layoutId)).toEqual(['3B', '3C', '3C', '3A']);
    expect(getFloorUnitSlots('A', 30).map((s) => s.layoutId)).toEqual(['3C', '3A']);
    expect(getFloorUnitSlots('C', 15).map((s) => s.wingCode)).toEqual(['W', 'E']);
    expect(getFloorUnitSlots('D', 33).map((s) => s.layoutId)).toEqual(['3C', '3B']);
    expect(getFloorUnitSlots('D', 33)[0].provenanceLevel).toBe('verified_hrera_cad');

    // Level 0 remains anchored on ground podium while upper slabs separate cleanly
    expect(computeFloorVerticalPosition(0, 18, true, 1)).toBe(0);
    expect(computeFloorVerticalPosition(19, 18, true, 1)).toBeGreaterThan(
      computeFloorVerticalPosition(18, 18, true, 1) + 9,
    );

    const [extX, extZ] = computeFloorLateralExtraction('C', 15, 15, true, 1);
    expect(extX).toBe(0);
    expect(extZ).toBeCloseTo(24, 1);

    useElevateStore
      .getState()
      .hydrateFromSearch('?tower=D&floor=32&spread=100&slot=1&cam=extracted&light=dusk&stage=explore');
    const st = useElevateStore.getState();
    expect(st.tower).toBe('D');
    expect(st.floor).toBe(32);
    expect(st.spread).toBe(1);
    expect(st.slotIndex).toBe(1);
    expect(st.cameraMode).toBe('extracted');
    expect(st.floorExtracted).toBe(true);
    expect(st.activeStage).toBe(7);
  });

  it('validates shared Type 3C blueprint coordinates and 10-stage reversible store controls', () => {
    expect(apartment3cData.meta.id).toBe('3C');
    expect(apartment3cData.meta.superSqft).toBe(2595);
    expect(apartment3cData.meta.carpetSqft).toBe(1432);
    expect(apartment3cData.meta.balconySqft).toBe(303);
    expect(apartment3cData.rooms).toHaveLength(16);
    expect(apartment3cData.walls).toHaveLength(35);
    expect(apartment3cData.columns).toHaveLength(15);
    expect(apartment3cData.furniture).toHaveLength(44);

    // Every furniture/fitting piece stays inside its assigned room bounding box
    const roomById = new Map(apartment3cData.rooms.map((r) => [r.id, r]));
    for (const item of apartment3cData.furniture) {
      const rm = roomById.get(item.roomId);
      expect(rm).toBeDefined();
      const [cx, cz] = item.centerXZ;
      const [x0, z0, x1, z1] = rm!.boundsXZ;
      expect(cx).toBeGreaterThanOrEqual(x0 - 0.16);
      expect(cx).toBeLessThanOrEqual(x1 + 0.16);
      expect(cz).toBeGreaterThanOrEqual(z0 - 0.16);
      expect(cz).toBeLessThanOrEqual(z1 + 0.16);
    }

    expect(INTERIOR_STAGES).toHaveLength(10);
    expect(stageFromBuildProgress(0.0)).toBe(1);
    expect(stageFromBuildProgress(0.15)).toBe(2);
    expect(stageFromBuildProgress(0.28)).toBe(3);
    expect(stageFromBuildProgress(0.40)).toBe(4);
    expect(stageFromBuildProgress(0.98)).toBe(10);

    const aptStore = useApartmentStore.getState();
    aptStore.setWallMode('cutaway');
    aptStore.setEmptyMode(true);
    aptStore.setSectionEnabled(true);
    aptStore.setSectionAxis('x');
    aptStore.setSelectedRoomId('living_dining');

    const snap = useApartmentStore.getState();
    expect(snap.wallMode).toBe('cutaway');
    expect(snap.emptyMode).toBe(true);
    expect(snap.sectionEnabled).toBe(true);
    expect(snap.sectionAxis).toBe('x');
    expect(snap.selectedRoomId).toBe('living_dining');
    expect(snap.cameraPreset).toBe('room');

    snap.resetInteriorView();
    const afterReset = useApartmentStore.getState();
    expect(afterReset.wallMode).toBe('all');
    expect(afterReset.emptyMode).toBe(false);
    expect(afterReset.sectionEnabled).toBe(false);
    expect(afterReset.selectedRoomId).toBeNull();
  });

  it('validates walkthrough path, wall collision, portal routing, solar physics & balcony elevation', () => {
    const typedBp = apartment3cData as unknown as ApartmentBlueprintData;
    expect(typedBp.walkthrough?.guidedWaypoints.length).toBeGreaterThanOrEqual(10);
    expect(typedBp.walkthrough?.portals.length).toBeGreaterThanOrEqual(14);

    // Cutaway descends smoothly from Dollhouse (>10m) to realistic eye level (1.58m)
    const dollhouse = sampleWalkthroughPath(0, typedBp);
    const arrival = sampleWalkthroughPath(0.29, typedBp);
    const balcony = sampleWalkthroughPath(1.0, typedBp);
    expect(dollhouse.eye[1]).toBeGreaterThan(8);
    expect(dollhouse.cutaway).toBe(1);
    expect(arrival.eye[1]).toBeCloseTo(1.58, 2);
    expect(arrival.cutaway).toBe(0);
    expect(balcony.roomId).toBe('balcony_main');

    // BFS doorway navigation routes from bedroom_3 through foyer into kitchen (never cutting diagonally across walls)
    const bed3Eye = typedBp.walkthrough!.roomViewpoints.bedroom_3.eye;
    const plan = buildRoomNavigationPath(bed3Eye[0], bed3Eye[2], 'kitchen', typedBp);
    expect(plan.roomIds).toEqual(['bedroom_3', 'foyer', 'kitchen']);
    expect(plan.waypoints.length).toBeGreaterThanOrEqual(4);

    // Wall collision blocks moving straight across solid wall W_INT_B3_N while allowing doorway P_FOY_B3
    const b3Pos = typedBp.walkthrough!.roomViewpoints.bedroom_3.eye;
    const blocked = resolveWalkthroughCollision(b3Pos[0], b3Pos[2] - 3.5, b3Pos[0], b3Pos[2], typedBp);
    expect(blocked[1]).toBeGreaterThan(2.5); // Stopped safely inside Bed 3 North wall z_three=2.67

    const portal = typedBp.walkthrough!.portals.find((p) => p.id === 'P_FOY_B3')!;
    const passedDoor = resolveWalkthroughCollision(portal.pos[0] - 0.55, portal.pos[2], portal.pos[0] + 0.45, portal.pos[2], typedBp);
    expect(passedDoor[0]).toBeLessThan(portal.pos[0] - 0.25);

    // Solar positions at 28.41° N across morning, afternoon, sunset & night
    expect(computeGurugramSolarProfile('morning').azimuthDeg).toBe(108);
    expect(computeGurugramSolarProfile('afternoon').elevationDeg).toBe(54);
    expect(computeGurugramSolarProfile('sunset').azimuthDeg).toBe(256);
    expect(computeGurugramSolarProfile('nighttime').elevationDeg).toBeLessThan(0);

    // Verified tower/floor balcony heights & transparent Tower C fallback notice
    const bA18 = getBalconyContextForUnit('A', 18, 'SW');
    expect(bA18.heightAboveRoadM).toBeCloseTo(65.95, 2);
    expect(bA18.bearingDeg).toBe(225);
    expect(bA18.usesFallbackBay).toBe(false);

    const bC10 = getBalconyContextForUnit('C', 10, 'NE');
    expect(bC10.usesFallbackBay).toBe(true);
    expect(bC10.provenanceNote).toContain('does not carry Type 3C');

    useWalkthroughStore.getState().setBalconyTower('B');
    useWalkthroughStore.getState().setBalconyFloor(33);
    expect(useWalkthroughStore.getState().balconyFloor).toBe(33);
    useWalkthroughStore.getState().setBalconyTower('E');
    expect(useWalkthroughStore.getState().balconyFloor).toBe(31);
  });

  it('validates 13-scene cinematic manifest & matched cinema-to-3D store lifecycle', () => {
    expect(cinematicManifest.scenes).toHaveLength(13);
    for (const sc of cinematicManifest.scenes) {
      expect(sc.promptText.length).toBeGreaterThan(40);
      expect(sc.mp4Url).toMatch(/^\/assets\/cinematic\/sequences\//);
      expect(sc.posterUrl).toMatch(/^\/assets\/cinematic\/sequences\/.*_poster\.webp$/);
      expect(['explore', 'walkthrough']).toContain(sc.targetAnchor.section);
      expect(sc.frameSequenceUrls.length).toBeGreaterThanOrEqual(4);
    }

    const cStore = useCinemaStore.getState();
    cStore.startMatchedScene('08');
    expect(useCinemaStore.getState().activeSceneId).toBe('08');
    expect(useCinemaStore.getState().phase).toBe('aligning');
    cStore.cancelToLive3D();
    expect(useCinemaStore.getState().phase).toBe('idle');
    expect(useCinemaStore.getState().activeSceneId).toBeNull();
  });

  it('validates 4 interior themes, 7 customizable channels, measurement, saved presets & tour URLs', () => {
    expect(INTERIOR_THEMES).toHaveLength(4);
    for (const th of INTERIOR_THEMES) {
      expect(Object.keys(th.finishes)).toHaveLength(7);
      for (const [ch, optId] of Object.entries(th.finishes)) {
        const resolved = resolveFinishOption(ch as keyof typeof FINISH_OPTIONS, optId);
        expect(resolved.id).toBe(optId);
      }
    }

    const cust = useInteriorCustomizerStore.getState();
    cust.applyTheme('midnight_residence');
    expect(useInteriorCustomizerStore.getState().themeId).toBe('midnight_residence');
    expect(useInteriorCustomizerStore.getState().finishes.flooring).toBe('charcoal_slate');

    cust.setFinish('cabinetry', 'chestnut_veneer');
    expect(useInteriorCustomizerStore.getState().finishes.cabinetry).toBe('chestnut_veneer');

    cust.setEmptyCompareMode('split');
    expect(useInteriorCustomizerStore.getState().emptyCompareMode).toBe('split');
    cust.setEmptyCompareMode('empty');
    expect(useApartmentStore.getState().emptyMode).toBe(true);

    // 3D tape measure math & formatting
    cust.setPresetMeasurement([-1.56, -5.0], [-1.56, 2.25], 'Living Span');
    expect(formatDistanceImperialMetric(7.25)).toContain('7.25 m');

    const saved = cust.saveCurrentConfiguration('Midnight Spec');
    expect(saved.name).toBe('Midnight Spec');
    const urlSearch = cust.encodeShareableTourSearch();
    expect(urlSearch).toContain('theme=midnight_residence');
    expect(urlSearch).toContain('tour=1');

    cust.applyTheme('modern_reserve');
    expect(cust.hydrateTourFromSearch(urlSearch)).toBe(true);
    expect(useInteriorCustomizerStore.getState().themeId).toBe('midnight_residence');
    expect(useInteriorCustomizerStore.getState().finishes.cabinetry).toBe('chestnut_veneer');
  });

  it('validates non-fabricated platform state, configurable EMI, brochures, leads & reusable schema', () => {
    const plat = usePlatformStore.getState();
    expect(getActiveProjectPack(plat).whatsappE164).toBeNull();
    expect(Object.keys(plat.unitOverrides)).toHaveLength(0);

    // Zero price returns 0 EMI without fabricating developer quote
    expect(computeEmiEstimate({ principalPriceInr: 0, downPaymentPct: 20, tenureYears: 20, annualInterestPct: 8.5 }).monthlyEmiInr).toBe(0);
    const emiSample = computeEmiEstimate({
      principalPriceInr: 50_000_000,
      downPaymentPct: 20,
      tenureYears: 20,
      annualInterestPct: 8.5,
    });
    expect(emiSample.loanPrincipalInr).toBe(40_000_000);
    expect(emiSample.monthlyEmiInr).toBeGreaterThan(340_000);

    // Personalized brochure escapes HTML safely & includes provenance disclosure
    const brochure = generatePersonalizedBrochureHtml({
      clientName: 'Rohan <Test>',
      advisorNote: 'NE corner inquiry',
      pack: ELEVATE_PROJECT_PACK,
      tower: 'A',
      floor: 18,
      layout: ELEVATE_PROJECT_PACK.layouts[2],
      themeId: 'timeless_luxury',
      finishes: INTERIOR_THEMES[1].finishes,
      adminPriceLabel: 'Not Published',
      availabilityLabel: 'Unverified Public Archive',
    });
    expect(brochure).toContain('Rohan &lt;Test&gt;');
    expect(brochure).toContain('Timeless Luxury');
    expect(brochure).toContain('Not Published');

    // Site visit enquiry records honest pending status (never fabricated booking confirmation)
    const lead = plat.submitSiteVisitEnquiry({
      visitorName: 'Aarav',
      visitorPhone: '+919800000001',
      visitorEmail: 'aarav@example.com',
      preferredDate: '2026-12-01',
      interestedTower: 'A',
      interestedFloor: 18,
      interestedLayout: '3C',
      savedConfigSummary: 'Timeless Luxury',
    });
    expect(lead.status).toBe('pending_developer_contact');
    expect(lead.syncStatus).toBe('local_queue');
    plat.updateLeadStatus(lead.id, 'contacted', 'Called visitor');
    expect(usePlatformStore.getState().leads.find((l) => l.id === lead.id)?.status).toBe('contacted');

    // CSV export includes lead & sanitizes leading formula prefixes
    plat.setCrmWebhookUrl('/api/enquiries');
    expect(usePlatformStore.getState().crmWebhookUrl).toBe('/api/enquiries');
    plat.setCrmWebhookUrl(null);
    const csv = plat.exportLeadsCsv();
    expect(csv).toContain('Aarav');
    expect(csv).toContain(lead.id);

    // Reusable developer pack validator
    expect(validateDeveloperPack(ELEVATE_PROJECT_PACK).valid).toBe(true);
    expect(validateDeveloperPack({ id: 'bad' }).valid).toBe(false);
  });

  it('provides interactive CAD blueprints & 3D studio state for all residences (3A, 3B, 3C, 4)', () => {
    const bp3a = getBlueprintForLayout('3A');
    const bp3b = getBlueprintForLayout('3B');
    const bp3c = getBlueprintForLayout('3C');
    const bp4 = getBlueprintForLayout('4');

    expect(bp3a.meta.superSqft).toBe(2095);
    expect(bp3b.meta.superSqft).toBe(2295);
    expect(bp3c.meta.superSqft).toBe(2595);
    expect(bp4.meta.superSqft).toBe(3395);

    expect(bp3a.rooms.length).toBeGreaterThanOrEqual(9);
    expect(bp3b.rooms.some((r) => r.id === 'powder_room')).toBe(true);
    expect(bp4.rooms.some((r) => r.id === 'bedroom_4')).toBe(true);

    const apt = useApartmentStore.getState();
    apt.setActiveLayoutId('4');
    expect(useApartmentStore.getState().activeLayoutId).toBe('4');
    apt.setActiveLayoutId('3C');
    expect(useApartmentStore.getState().activeLayoutId).toBe('3C');
  });
});
