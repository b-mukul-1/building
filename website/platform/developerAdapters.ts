import projectRaw from '../data/project.json';
import layoutsRaw from '../data/apartment-layouts.json';
import type { DetailedLayoutRecord, DeveloperProjectPack, ProjectData } from '../data/types';

const elevateProject = projectRaw as unknown as ProjectData;
const elevateLayouts = layoutsRaw.layouts as unknown as DetailedLayoutRecord[];

/**
 * Primary verified Elevate adapter built cleanly from researched public/HRERA JSON sources.
 */
export const ELEVATE_PROJECT_PACK: DeveloperProjectPack = {
  schemaVersion: '1.0.0',
  id: 'proj_elevate_59',
  slug: 'elevate-sector-59',
  developerName: 'Conscient × Hines (Public Research Concept)',
  projectName: elevateProject.name,
  sectorLocality: 'Sector 59, Golf Course Extension Road',
  city: 'Gurugram',
  country: 'India',
  reraIds: [
    'HARERA Phase I Project Preview ID 307 (2018)',
    'HARERA Phase II Project Preview ID 1395',
    'DTCP Licenses 16/2008, 28/2008 & 44/2011',
  ],
  occupationCertificates: [
    {
      phase: 1,
      date: '2024-02-08',
      summary: 'Towers A (31 floors, 120 units), B (33 floors, 128 units), C (30 floors, 60 units) — 308 main units',
    },
    {
      phase: 2,
      date: '2025-05-08',
      summary: 'Towers D (33 floors, 128 units), E (31 floors, 120 units) — 248 main units',
    },
  ],
  whatsappE164: null, // Strictly NULL until explicitly configured inside the Sales Admin Console
  salesDeskLabel: 'Advisory Desk (Unconfigured Demo Channel)',
  provenanceDisclaimer:
    'All spatial geometry, HRERA areas, tower schedules, and Occupation Certificate metadata are derived from public documents. Official individual unit numbers, live developer availability, and official pricing are NOT fabricated and remain unpublished unless entered by an authorized administrator.',
  project: elevateProject,
  layouts: elevateLayouts,
  enabledThemes: ['modern_reserve', 'timeless_luxury', 'nordic_serenity', 'midnight_residence'],
};

/**
 * Secondary reusable developer starter pack demonstrating zero-code white-label onboarding
 * inside the Developer Administration Console.
 */
export const WHITE_LABEL_STARTER_PACK: DeveloperProjectPack = {
  schemaVersion: '1.0.0',
  id: 'proj_white_label_template',
  slug: 'developer-template-showcase',
  developerName: 'Partner Developer Template',
  projectName: 'Template Residences — White-Label Pack',
  sectorLocality: 'Configurable Corridor',
  city: 'Configurable City',
  country: 'India',
  reraIds: ['RERA ID Pending Onboarding'],
  occupationCertificates: [],
  whatsappE164: null,
  salesDeskLabel: 'Configure Official Advisory Phone in Admin',
  provenanceDisclaimer:
    'White-label onboarding template reusing the multi-tower 3D visualizer, Type 3C blueprint-to-reality configurator, walkthrough, EMI, and CRM schema.',
  project: {
    ...elevateProject,
    name: 'Template Residences — White-Label Pack',
    sector: 'Configurable Corridor',
    status: 'Onboarding Template (Reuse Demo)',
  },
  layouts: elevateLayouts,
  enabledThemes: ['modern_reserve', 'nordic_serenity'],
};

export const DEFAULT_PROJECT_PACKS: DeveloperProjectPack[] = [
  ELEVATE_PROJECT_PACK,
  WHITE_LABEL_STARTER_PACK,
];
