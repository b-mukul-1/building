import { create } from 'zustand';
import type {
  AdminUnitOverride,
  DeveloperProjectPack,
  LayoutId,
  LeadAppointment,
  LeadStatus,
  TowerId,
} from '../data/types';
import { DEFAULT_PROJECT_PACKS } from '../platform/developerAdapters';
import { validateDeveloperPack } from '../platform/platformSchema';

const PLATFORM_STORAGE_KEY = 'elevate.platformStore.v1';

interface PersistedPlatformSlice {
  activeProjectId: string;
  customPacks: DeveloperProjectPack[];
  whatsappByProject: Record<string, string | null>;
  crmWebhookUrl: string | null;
  unitOverrides: Record<string, AdminUnitOverride>;
  favourites: string[];
  leads: LeadAppointment[];
}

function getDefaultEnvWebhookUrl(): string | null {
  try {
    const raw = (import.meta as ImportMeta & { env?: Record<string, string> }).env?.VITE_CRM_WEBHOOK_URL;
    return raw && raw.trim() ? raw.trim() : null;
  } catch {
    return null;
  }
}

function readPersistedPlatform(): Partial<PersistedPlatformSlice> {
  if (typeof window === 'undefined' || !window.localStorage) return {};
  try {
    const raw = window.localStorage.getItem(PLATFORM_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as Partial<PersistedPlatformSlice>) : {};
  } catch {
    return {};
  }
}

function persistPlatform(slice: PersistedPlatformSlice) {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(PLATFORM_STORAGE_KEY, JSON.stringify(slice));
  } catch {
    // Ignore storage quota errors
  }
}

function csvCell(value: unknown): string {
  const raw = String(value ?? '');
  // Neutralize formula injection in spreadsheet tools
  const safe = /^[=+\-@]/.test(raw) ? `'${raw}` : raw;
  return `"${safe.replace(/"/g, '""')}"`;
}

function formatEndpointLabel(endpoint: string): string {
  if (endpoint.startsWith('/')) return endpoint;
  try {
    return new URL(endpoint).hostname;
  } catch {
    return endpoint;
  }
}

async function dispatchLeadWebhook(
  endpoint: string,
  lead: LeadAppointment,
): Promise<{ ok: boolean; label: string; note: string }> {
  const trimmed = endpoint.trim();
  const label = formatEndpointLabel(trimmed);
  if (!/^(\/|https?:\/\/)/i.test(trimmed)) {
    return {
      ok: false,
      label,
      note: 'Webhook URL must begin with https://, http://, or /api/...',
    };
  }
  try {
    const res = await fetch(trimmed, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        source: 'elevate-spatial-platform',
        sentAt: new Date().toISOString(),
        lead,
      }),
    });
    let payload: { ok?: boolean; delivered?: boolean; mode?: string } | null = null;
    try {
      payload = (await res.json()) as { ok?: boolean; delivered?: boolean; mode?: string };
    } catch {
      // Upstream webhooks (e.g., Zapier/Slack/custom) may return 200 text/empty
    }
    if (!res.ok) {
      return {
        ok: false,
        label,
        note: `Webhook returned HTTP ${res.status} (${label}). Lead stays queued locally.`,
      };
    }
    if (payload && payload.delivered === false) {
      return {
        ok: false,
        label,
        note: `Endpoint reached (${label}), but upstream CRM_WEBHOOK_URL is unconfigured (${payload.mode ?? 'pending'}).`,
      };
    }
    return {
      ok: true,
      label,
      note: `Synced lead ${lead.id} to ${label}.`,
    };
  } catch (err) {
    return {
      ok: false,
      label,
      note: `Network error syncing ${lead.id} to ${label}: ${err instanceof Error ? err.message : String(err)}`,
    };
  }
}

export interface GalleryChapter {
  id: string;
  label: string;
  section: 'explore' | 'interior-3c' | 'walkthrough' | 'advisory';
  durationMs: number;
}

export const PRESENTATION_CHAPTERS: GalleryChapter[] = [
  { id: 'city_descent', label: '01 · Gurugram & Sector 59 Approach', section: 'explore', durationMs: 4200 },
  { id: 'five_towers', label: '02 · Five-Tower Disassembly Showcase', section: 'explore', durationMs: 4600 },
  { id: 'blueprint_rise', label: '03 · Type 3C Blueprint → 3D Reveal', section: 'interior-3c', durationMs: 4600 },
  { id: 'theme_modern', label: '04 · Theme I: Modern Reserve', section: 'interior-3c', durationMs: 3600 },
  { id: 'theme_luxury', label: '05 · Theme II: Timeless Luxury', section: 'interior-3c', durationMs: 3600 },
  { id: 'theme_nordic', label: '06 · Theme III: Nordic Serenity', section: 'interior-3c', durationMs: 3600 },
  { id: 'theme_midnight', label: '07 · Theme IV: Midnight Residence', section: 'interior-3c', durationMs: 3600 },
  { id: 'walkthrough_balcony', label: '08 · Sunset Living & Balcony Overlook', section: 'walkthrough', durationMs: 4600 },
  { id: 'advisory_dossier', label: '09 · Verified Facts & Brochure Desk', section: 'advisory', durationMs: 4600 },
];

interface PlatformStoreState {
  adminMode: boolean;
  activeProjectId: string;
  customPacks: DeveloperProjectPack[];
  whatsappByProject: Record<string, string | null>;
  crmWebhookUrl: string | null;
  crmLastSyncNote: string | null;
  unitOverrides: Record<string, AdminUnitOverride>;
  favourites: string[];
  compareLayoutIds: LayoutId[];
  emiPriceInr: number;
  emiDownPaymentPct: number;
  emiTenureYears: number;
  emiInterestRatePct: number;
  leads: LeadAppointment[];

  // Fullscreen Sales-Gallery Presentation Mode
  presentationOpen: boolean;
  presentationChapterIdx: number;
  presentationAutoPlay: boolean;
  presentationManualOverride: boolean;

  setAdminMode: (open: boolean) => void;
  switchActiveProject: (projectId: string) => void;
  importProjectPackJson: (jsonText: string) => { ok: boolean; errors: string[] };
  setWhatsappE164: (projectId: string, phone: string | null) => void;
  setCrmWebhookUrl: (url: string | null) => void;
  syncLeadToCrm: (leadId: string) => Promise<boolean>;
  retryPendingLeadSync: () => Promise<{ synced: number; failed: number }>;
  exportLeadsCsv: () => string;
  upsertUnitOverride: (override: Omit<AdminUnitOverride, 'updatedAt'>) => void;
  clearUnitOverride: (unitKey: string) => void;

  toggleFavourite: (favKey: string) => void;
  toggleCompareLayout: (layoutId: LayoutId) => void;
  setEmiInputs: (patch: {
    emiPriceInr?: number;
    emiDownPaymentPct?: number;
    emiTenureYears?: number;
    emiInterestRatePct?: number;
  }) => void;

  submitSiteVisitEnquiry: (input: {
    visitorName: string;
    visitorPhone: string;
    visitorEmail: string;
    preferredDate: string;
    interestedTower: TowerId;
    interestedFloor: number;
    interestedLayout: LayoutId | null;
    savedConfigSummary: string;
    channel?: LeadAppointment['channel'];
  }) => LeadAppointment;
  updateLeadStatus: (leadId: string, status: LeadStatus, advisorNote?: string) => void;
  exportPlatformSnapshotJson: () => string;

  openPresentationMode: () => void;
  setPresentationChapter: (idx: number, manualOverride?: boolean) => void;
  advancePresentationChapter: () => void;
  triggerManualOverride: () => void;
  resumePresentationAuto: () => void;
  closePresentationMode: () => void;
}

const initialPersisted = readPersistedPlatform();

function syncSlice(s: PlatformStoreState) {
  persistPlatform({
    activeProjectId: s.activeProjectId,
    customPacks: s.customPacks,
    whatsappByProject: s.whatsappByProject,
    crmWebhookUrl: s.crmWebhookUrl,
    unitOverrides: s.unitOverrides,
    favourites: s.favourites,
    leads: s.leads,
  });
}

export function getAllProjectPacks(state: Pick<PlatformStoreState, 'customPacks'>): DeveloperProjectPack[] {
  return [...DEFAULT_PROJECT_PACKS, ...state.customPacks];
}

export function getActiveProjectPack(
  state: Pick<PlatformStoreState, 'activeProjectId' | 'customPacks' | 'whatsappByProject'>,
): DeveloperProjectPack {
  const all = getAllProjectPacks(state);
  const found = all.find((p) => p.id === state.activeProjectId) ?? all[0];
  const wa = state.whatsappByProject[found.id];
  return wa !== undefined ? { ...found, whatsappE164: wa } : found;
}

export const usePlatformStore = create<PlatformStoreState>((set, get) => ({
  adminMode:
    typeof window !== 'undefined' &&
    (new URLSearchParams(window.location.search).get('mode') === 'admin' ||
      window.location.hash.startsWith('#/admin')),
  activeProjectId: initialPersisted.activeProjectId ?? 'proj_elevate_59',
  customPacks: initialPersisted.customPacks ?? [],
  whatsappByProject: initialPersisted.whatsappByProject ?? {},
  crmWebhookUrl: initialPersisted.crmWebhookUrl ?? getDefaultEnvWebhookUrl(),
  crmLastSyncNote: null,
  unitOverrides: initialPersisted.unitOverrides ?? {},
  favourites: initialPersisted.favourites ?? ['layout:3C'],
  compareLayoutIds: ['3A', '3B', '3C'],
  emiPriceInr: 0, // Strictly zero until user or admin enters an explicit illustrative figure
  emiDownPaymentPct: 20,
  emiTenureYears: 20,
  emiInterestRatePct: 8.5,
  leads: initialPersisted.leads ?? [],

  presentationOpen: false,
  presentationChapterIdx: 0,
  presentationAutoPlay: true,
  presentationManualOverride: false,

  setAdminMode: (adminMode) => {
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      if (adminMode) {
        url.searchParams.set('mode', 'admin');
      } else {
        url.searchParams.delete('mode');
      }
      window.history.replaceState(null, '', url.toString());
    }
    set({ adminMode, presentationOpen: false });
  },

  switchActiveProject: (activeProjectId) => {
    set({ activeProjectId });
    syncSlice(get());
  },

  importProjectPackJson: (jsonText) => {
    try {
      const parsed = JSON.parse(jsonText);
      const res = validateDeveloperPack(parsed);
      if (!res.valid || !res.pack) {
        return { ok: false, errors: res.errors };
      }
      set((s) => {
        const filtered = s.customPacks.filter((p) => p.id !== res.pack!.id);
        return {
          customPacks: [...filtered, res.pack!],
          activeProjectId: res.pack!.id,
        };
      });
      syncSlice(get());
      return { ok: true, errors: [] };
    } catch (err) {
      return { ok: false, errors: [err instanceof Error ? err.message : 'Invalid JSON'] };
    }
  },

  setWhatsappE164: (projectId, phone) => {
    const cleaned = phone ? phone.replace(/[^\d+]/g, '').trim() : '';
    set((s) => ({
      whatsappByProject: {
        ...s.whatsappByProject,
        [projectId]: cleaned || null,
      },
    }));
    syncSlice(get());
  },

  setCrmWebhookUrl: (url) => {
    const cleaned = url ? url.trim() : '';
    set({
      crmWebhookUrl: cleaned || null,
      crmLastSyncNote: cleaned
        ? `CRM webhook configured (${formatEndpointLabel(cleaned)}).`
        : 'CRM webhook cleared; new enquiries save to local advisory queue only.',
    });
    syncSlice(get());
  },

  syncLeadToCrm: async (leadId) => {
    const { crmWebhookUrl, leads } = get();
    const lead = leads.find((l) => l.id === leadId);
    if (!lead) return false;
    if (!crmWebhookUrl || !crmWebhookUrl.trim()) {
      set({
        crmLastSyncNote:
          'Configure a CRM webhook URL (e.g. /api/enquiries on Vercel or HubSpot/Zapier webhook) to dispatch leads.',
      });
      return false;
    }
    const result = await dispatchLeadWebhook(crmWebhookUrl, lead);
    const attemptAt = new Date().toISOString();
    set((s) => ({
      crmLastSyncNote: result.note,
      leads: s.leads.map((item) =>
        item.id === leadId
          ? {
              ...item,
              syncStatus: result.ok ? 'webhook_synced' : 'webhook_failed',
              lastSyncAttemptAt: attemptAt,
              syncEndpointLabel: result.label,
            }
          : item,
      ),
    }));
    syncSlice(get());
    return result.ok;
  },

  retryPendingLeadSync: async () => {
    const pending = get().leads.filter((l) => l.syncStatus !== 'webhook_synced');
    if (pending.length === 0) {
      set({ crmLastSyncNote: 'All captured leads are already synced to CRM.' });
      return { synced: 0, failed: 0 };
    }
    let synced = 0;
    let failed = 0;
    for (const lead of pending) {
      const ok = await get().syncLeadToCrm(lead.id);
      if (ok) synced += 1;
      else failed += 1;
    }
    set({
      crmLastSyncNote: `CRM retry finished: ${synced} synced, ${failed} pending/failed.`,
    });
    return { synced, failed };
  },

  exportLeadsCsv: () => {
    const headers = [
      'ID',
      'CreatedAt',
      'ProjectId',
      'VisitorName',
      'VisitorPhone',
      'VisitorEmail',
      'PreferredDate',
      'Tower',
      'Floor',
      'Layout',
      'Channel',
      'Status',
      'SyncStatus',
      'SavedConfig',
      'AdvisorNote',
    ];
    const rows = get().leads.map((l) =>
      [
        l.id,
        l.createdAt,
        l.projectId,
        l.visitorName,
        l.visitorPhone,
        l.visitorEmail,
        l.preferredDate,
        l.interestedTower,
        l.interestedFloor,
        l.interestedLayout ?? '3C',
        l.channel,
        l.status,
        l.syncStatus ?? 'local_queue',
        l.savedConfigSummary,
        l.advisorNote,
      ]
        .map(csvCell)
        .join(','),
    );
    return [headers.map(csvCell).join(','), ...rows].join('\n');
  },

  upsertUnitOverride: (override) => {
    const full: AdminUnitOverride = {
      ...override,
      updatedAt: new Date().toISOString(),
    };
    set((s) => ({
      unitOverrides: {
        ...s.unitOverrides,
        [override.unitKey]: full,
      },
    }));
    syncSlice(get());
  },

  clearUnitOverride: (unitKey) => {
    set((s) => {
      const next = { ...s.unitOverrides };
      delete next[unitKey];
      return { unitOverrides: next };
    });
    syncSlice(get());
  },

  toggleFavourite: (favKey) => {
    set((s) => {
      const exists = s.favourites.includes(favKey);
      const favourites = exists
        ? s.favourites.filter((k) => k !== favKey)
        : [...s.favourites, favKey];
      return { favourites };
    });
    syncSlice(get());
  },

  toggleCompareLayout: (layoutId) => {
    set((s) => {
      const exists = s.compareLayoutIds.includes(layoutId);
      if (exists && s.compareLayoutIds.length <= 2) {
        return s; // keep at least 2 columns for meaningful comparison
      }
      const next = exists
        ? s.compareLayoutIds.filter((id) => id !== layoutId)
        : [...s.compareLayoutIds, layoutId].slice(-4);
      return { compareLayoutIds: next };
    });
  },

  setEmiInputs: (patch) => set((s) => ({ ...s, ...patch })),

  submitSiteVisitEnquiry: (input) => {
    const lead: LeadAppointment = {
      id: `ENQ-${Date.now().toString(36).toUpperCase().slice(-6)}`,
      projectId: get().activeProjectId,
      visitorName: input.visitorName.trim(),
      visitorPhone: input.visitorPhone.trim(),
      visitorEmail: input.visitorEmail.trim(),
      preferredDate: input.preferredDate.trim(),
      interestedTower: input.interestedTower,
      interestedFloor: input.interestedFloor,
      interestedLayout: input.interestedLayout,
      savedConfigSummary: input.savedConfigSummary,
      channel: input.channel ?? 'web_enquiry',
      status: 'pending_developer_contact', // Strictly never fabricate confirmed appointment
      advisorNote: 'Captured in advisory queue; awaiting project desk outreach.',
      createdAt: new Date().toISOString(),
      syncStatus: 'local_queue',
    };
    set((s) => ({ leads: [lead, ...s.leads] }));
    syncSlice(get());
    if (get().crmWebhookUrl?.trim()) {
      void get().syncLeadToCrm(lead.id);
    }
    return lead;
  },

  updateLeadStatus: (leadId, status, advisorNote) => {
    set((s) => ({
      leads: s.leads.map((l) =>
        l.id === leadId
          ? {
              ...l,
              status,
              advisorNote: advisorNote !== undefined ? advisorNote : l.advisorNote,
            }
          : l,
      ),
    }));
    syncSlice(get());
  },

  exportPlatformSnapshotJson: () => {
    const s = get();
    return JSON.stringify(
      {
        exportedAt: new Date().toISOString(),
        activeProject: getActiveProjectPack(s).slug,
        unitOverridesCount: Object.keys(s.unitOverrides).length,
        unitOverrides: s.unitOverrides,
        leadsCount: s.leads.length,
        leads: s.leads,
        favourites: s.favourites,
      },
      null,
      2,
    );
  },

  openPresentationMode: () =>
    set({
      adminMode: false,
      presentationOpen: true,
      presentationChapterIdx: 0,
      presentationAutoPlay: true,
      presentationManualOverride: false,
    }),

  setPresentationChapter: (idx, manualOverride = true) =>
    set({
      presentationChapterIdx: Math.max(0, Math.min(PRESENTATION_CHAPTERS.length - 1, idx)),
      presentationAutoPlay: !manualOverride,
      presentationManualOverride: manualOverride,
    }),

  advancePresentationChapter: () =>
    set((s) => ({
      presentationChapterIdx: (s.presentationChapterIdx + 1) % PRESENTATION_CHAPTERS.length,
    })),

  triggerManualOverride: () =>
    set({
      presentationAutoPlay: false,
      presentationManualOverride: true,
    }),

  resumePresentationAuto: () =>
    set({
      presentationAutoPlay: true,
      presentationManualOverride: false,
    }),

  closePresentationMode: () =>
    set({
      presentationOpen: false,
      presentationAutoPlay: false,
      presentationManualOverride: false,
    }),
}));
