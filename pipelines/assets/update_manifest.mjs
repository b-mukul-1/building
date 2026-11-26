import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..', '..');

function fileRecord(assetId, relPath, category, status, notes) {
  const fullPath = path.join(REPO_ROOT, relPath);
  const exists = fs.existsSync(fullPath) && fs.statSync(fullPath).isFile();
  let bytes = 0;
  let sha256 = null;
  if (exists) {
    const buf = fs.readFileSync(fullPath);
    bytes = buf.length;
    sha256 = crypto.createHash('sha256').update(buf).digest('hex');
  }
  return {
    id: assetId,
    path: relPath,
    category,
    status: exists ? status : 'missing_file',
    exists,
    bytes,
    sha256,
    notes,
  };
}

const lodAssets = ['detailed', 'medium', 'lightweight'].flatMap((lod) => [
  fileRecord(
    `BLEND-${lod.toUpperCase()}`,
    `models/source/elevate_master_${lod}.blend`,
    'model_source',
    'generated_demonstration',
    `Procedural Blender 5.3.0 ${lod} master plan & 5-tower RBTA/Arcop demonstration scene`,
  ),
  fileRecord(
    `RAW-GLB-${lod.toUpperCase()}`,
    `models/raw/elevate_master_${lod}.glb`,
    'model_raw',
    'generated_demonstration',
    `Raw Y-up GLB exported from Blender (${lod} LOD, 163 floor nodes)`,
  ),
  fileRecord(
    `OPT-GLB-${lod.toUpperCase()}`,
    `models/optimized/elevate_master_${lod}.glb`,
    'model_optimized',
    'generated_demonstration',
    `Deduplicated, pruned, Draco-compressed ${lod} GLB via gltf-transform`,
  ),
  fileRecord(
    `WEB-GLB-${lod.toUpperCase()}`,
    `public/assets/models/elevate_master_${lod}.glb`,
    'web_model',
    'active_web_asset',
    `Runtime ${lod} GLB served to React Three Fiber Canvas`,
  ),
]);

const viewRecords = [
  ['VIEW-01', 'view_01_aerial_master.png', 'Cycles CPU aerial master plan view (Brochure p.06 reference)'],
  ['VIEW-02', 'view_02_water_spine_tower_c.png', 'Cycles CPU Central Water Spine looking south to Tower C (Brochure p.09 reference)'],
  ['VIEW-03', 'view_03_balcony_courtyard.png', 'Cycles CPU Tower A 7th floor balcony view overlooking central pool & courtyard (Brochure p.10 reference)'],
  ['VIEW-04', 'view_04_colonnaded_arcade.png', 'Cycles CPU stone-clad colonnaded arcade perspective (Brochure p.11 reference)'],
  ['VIEW-05', 'view_05_active_club_waterfall.png', 'Cycles CPU Active Club pool, waterfall & glazed gym (Brochure p.19 reference)'],
  ['VIEW-06', 'view_06_north_arrival_crowns.png', 'Cycles CPU Sector 59 60m road arrival, rotonda & stepped crowns'],
].map(([id, file, note]) =>
  fileRecord(`CYCLES-${id}`, `cinematic/renders/views/${file}`, 'render_cycles', 'generated_demonstration', note),
);

const manifest = {
  project: 'Conscient × Hines Elevate, Sector 59, Gurugram (Independent Visualization Study)',
  schemaVersion: '1.2.0',
  generatedAt: new Date().toISOString(),
  provenanceNotice:
    'All spatial geometry generated in this session is procedural demonstration massing calibrated to HRERA A-01, A-32..A-45, OCs, and historical brochure plates. No official developer CAD/BIM, live inventory, or unverified flat numbers are included.',
  generatedAssets: [
    fileRecord(
      'DATA-01',
      'website/data/project.json',
      'data',
      'verified_source_ledger',
      'Canonical project source ledger reconciled across HRERA/DTCP/Brochure/OSM',
    ),
    ...lodAssets,
    fileRecord(
      'REND-HERO',
      'cinematic/renders/elevate_master_hero.png',
      'render_still',
      'generated_demonstration',
      'Cycles CPU aerial architectural hero still render',
    ),
    ...viewRecords,
    fileRecord(
      'SEQ-01-MP4',
      'cinematic/sequences/elevate_master_preview.mp4',
      'cinematic_video',
      'generated_demonstration',
      'FFmpeg H.264 architectural push-in preview derived from Cycles hero render',
    ),
    fileRecord(
      'SEQ-01-WEBM',
      'cinematic/sequences/elevate_master_preview.webm',
      'cinematic_video',
      'generated_demonstration',
      'FFmpeg VP9 architectural preview sequence',
    ),
    fileRecord(
      'TEX-POSTER-01',
      'public/assets/cinematic/elevate_master_poster.webp',
      'web_image',
      'active_web_asset',
      'WebP poster image derived from Cycles render via FFmpeg',
    ),
  ],
  externalAcquisitionPipeline: [
    {
      id: 'GEO-01',
      status: 'osm_arterials_collected_survey_pending',
      requirement: 'Survey-grade WGS84 site boundary & licensed terrain/imagery tiles',
      currentFallback: 'research/osm/sector59_context.geojson + Sector 59 terrain backdrop',
    },
    {
      id: 'SITE-01',
      status: 'demonstration_geometry_active',
      requirement: 'Signed as-built DWG/IFC site plan',
      currentFallback: 'elevate_master_{detailed,medium,lightweight}.glb calibrated to HRERA A-01',
    },
    {
      id: 'TW-A..E',
      status: 'demonstration_geometry_active',
      requirement: 'Phase I individual 2018-10-10 CAD sheets (A/B/C) & as-built completion elevations',
      currentFallback: 'H-wing & Tower C procedural templates with 163 addressable floor nodes & stepped crowns',
    },
    {
      id: 'FL-A..E',
      status: 'unit_mix_resolved_flat_ids_unresolved',
      requirement: 'Official per-floor flat numbering & stack allocation schedule',
      currentFallback: 'HRERA A-32/A-40/A-41 & brochure typical reading-order layouts',
    },
    {
      id: 'UNIT-3A/3B/3C/4',
      status: 'dimensions_extracted_3d_interior_pending',
      requirement: 'Verified Type 4 millimeter CAD sheet & interior finish sign-off',
      currentFallback: 'Brochure + HRERA CAD room dimension tables & proportional area SVG',
    },
    {
      id: 'VIEW-01',
      status: 'pending_surveyed_panoramas',
      requirement: 'Privacy-safe floor-level surveyed balcony panoramas',
      currentFallback: 'Physical Nishita sky Cycles viewpoints & Three.js lighting simulation',
    },
  ],
};

const outPath = path.join(REPO_ROOT, 'ASSET_MANIFEST.json');
fs.writeFileSync(outPath, JSON.stringify(manifest, null, 2) + '\n', 'utf-8');
console.log('[update_manifest] Wrote', outPath, 'with', manifest.generatedAssets.length, 'tracked assets.');
