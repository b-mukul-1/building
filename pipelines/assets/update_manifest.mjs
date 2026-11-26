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

const geoAssets = [
  ['GEO-CITY-BLEND', 'models/source/elevate_city_gurugram.blend', 'model_source', 'generated_demonstration', 'Procedural Blender Gurugram Copernicus DEM + OSM arterials/metro/parks scene'],
  ['GEO-CITY-OPT', 'public/assets/models/elevate_city_gurugram.glb', 'web_model', 'active_web_asset', 'Draco-compressed city-scale Gurugram GLB served to R3F'],
  ['GEO-S59-BLEND', 'models/source/elevate_sector59_context.blend', 'model_source', 'generated_demonstration', 'Procedural Blender Sector 59 neighborhood (1,568 OSM buildings, 943 roads)'],
  ['GEO-S59-OPT', 'public/assets/models/elevate_sector59_context.glb', 'web_model', 'active_web_asset', 'Draco-compressed Sector 59 neighborhood GLB served to R3F'],
  ['GEO-CTX-JSON', 'website/data/geo-context.json', 'data', 'verified_source_ledger', 'Processed Copernicus DEM + curated OSM landmark & parcel geo-context'],
  ['DESCENT-PATH-JSON', 'website/data/descent-path.json', 'data', 'generated_demonstration', '7-stage continuous camera curve waypoints and editorial copy'],
].map(([id, relPath, cat, status, note]) => fileRecord(id, relPath, cat, status, note));

const descentRenderRecords = [
  ['DESCENT-01', 'descent_01_city_aerial.png', 'Cycles CPU Stage 1 Wide Aerial City View'],
  ['DESCENT-02', 'descent_02_neighbourhood_infra.png', 'Cycles CPU Stage 2 Neighbourhood Infrastructure Reveal'],
  ['DESCENT-03', 'descent_03_approach_elevate.png', 'Cycles CPU Stage 3 Approach Towards Elevate'],
  ['DESCENT-04', 'descent_04_boundary_reveal.png', 'Cycles CPU Stage 4 Project Boundary Reveal (7.782 acres)'],
  ['DESCENT-05', 'descent_05_five_towers.png', 'Cycles CPU Stage 5 Five-Tower Architectural Reveal'],
  ['DESCENT-06', 'descent_06_amenities_courtyard.png', 'Cycles CPU Stage 6 Central Landscaping & Amenity Discovery'],
  ['DESCENT-07', 'descent_07_interactive_explore.png', 'Cycles CPU Stage 7 Transition Into Interactive Explore'],
].map(([id, file, note]) =>
  fileRecord(`CYCLES-${id}`, `cinematic/renders/descent/${file}`, 'render_cycles', 'generated_demonstration', note),
);

const apartment3cAssets = [
  ['APT3C-DATA', 'website/data/apartment-3c-blueprint.json', 'data', 'verified_source_ledger', 'Shared Type 3C metric coordinate dataset driving SVG blueprint & 3D interior pipeline'],
  ['APT3C-BLEND', 'models/source/elevate_apartment_3c.blend', 'model_source', 'generated_demonstration', 'Procedural Blender Type 3C residence source file (9 animatable node groups)'],
  ['APT3C-RAW-GLB', 'models/raw/elevate_apartment_3c.glb', 'model_raw', 'generated_demonstration', 'Raw Y-up GLB exported from apartment_builder.py'],
  ['APT3C-OPT-GLB', 'models/optimized/elevate_apartment_3c.glb', 'model_optimized', 'generated_demonstration', 'Draco-compressed Type 3C interior GLB'],
  ['APT3C-WEB-GLB', 'public/assets/models/elevate_apartment_3c.glb', 'web_model', 'active_web_asset', 'Runtime Type 3C apartment GLB served to R3F interior transformation engine'],
  ['CYCLES-APT3C-01', 'cinematic/renders/apartment_3c/apt3c_01_top_plan.png', 'render_cycles', 'generated_demonstration', 'Cycles CPU Type 3C full top-down architectural plan verification'],
  ['CYCLES-APT3C-02', 'cinematic/renders/apartment_3c/apt3c_02_living_balcony.png', 'render_cycles', 'generated_demonstration', 'Cycles CPU Type 3C Living Room looking out to North L-balcony'],
  ['CYCLES-APT3C-03', 'cinematic/renders/apartment_3c/apt3c_03_master_suite.png', 'render_cycles', 'generated_demonstration', 'Cycles CPU Type 3C Master Bedroom suite with corner windows & bedside brass lamps'],
  ['CYCLES-APT3C-04', 'cinematic/renders/apartment_3c/apt3c_04_kitchen_dining.png', 'render_cycles', 'generated_demonstration', 'Cycles CPU Type 3C Dining and Kitchen portal perspective'],
].map(([id, relPath, cat, status, note]) => fileRecord(id, relPath, cat, status, note));

const walkthroughAssets = [
  ['CYCLES-WT-01', 'cinematic/renders/walkthrough/wt_01_dollhouse_cutaway.png', 'render_cycles', 'generated_demonstration', 'Cycles CPU exterior dollhouse cutaway overview (morning sun, ceiling open)'],
  ['CYCLES-WT-02', 'cinematic/renders/walkthrough/wt_02_cutaway_descent_living.png', 'render_cycles', 'generated_demonstration', 'Cycles CPU cutaway descent entering Living Room as ceiling coves & downlights restore'],
  ['CYCLES-WT-03', 'cinematic/renders/walkthrough/wt_03_living_sunset.png', 'render_cycles', 'generated_demonstration', 'Cycles CPU eye-level (1.58 m) Living & Dining at 17:40 IST Sunset'],
  ['CYCLES-WT-04', 'cinematic/renders/walkthrough/wt_04_kitchen_morning.png', 'render_cycles', 'generated_demonstration', 'Cycles CPU eye-level Kitchen prep & hob galley at 07:30 IST Morning'],
  ['CYCLES-WT-05', 'cinematic/renders/walkthrough/wt_05_master_suite_night.png', 'render_cycles', 'generated_demonstration', 'Cycles CPU eye-level Master Suite enclosed night lighting (21:00 IST)'],
  ['CYCLES-WT-06', 'cinematic/renders/walkthrough/wt_06_balcony_floor18_sunset.png', 'render_cycles', 'generated_demonstration', 'Cycles CPU Tower A Level 18 Balcony vista over Central Water Spine & Sector 59 OSM context at Sunset'],
].map(([id, relPath, cat, status, note]) => fileRecord(id, relPath, cat, status, note));

const cinematicPipelineAssets = [
  ['CINE-MANIFEST', 'CINEMATIC_MANIFEST.json', 'data', 'verified_source_ledger', 'Complete 13-scene cinematic sequence manifest tracking keyframes, Flow prompts, inspection & FFmpeg outputs'],
  ['CINE-PROMPTS', 'CINEMATIC_GENERATION/cinematic_prompts.json', 'data', 'generated_demonstration', 'Structured Google Flow Frames-to-Video prompts & camera vectors for Scenes 01-13'],
  ['CINE-RUNBOOK', 'CINEMATIC_GENERATION/GOOGLE_FLOW_RUNBOOK.md', 'docs', 'generated_demonstration', 'Minimal 3-step Google AI Pro / Flow generation guide preserving subscription allowance'],
].map(([id, relPath, cat, status, note]) => fileRecord(id, relPath, cat, status, note));

const manifest = {
  project: 'Conscient × Hines Elevate, Sector 59, Gurugram (Independent Visualization Study)',
  schemaVersion: '1.6.0',
  generatedAt: new Date().toISOString(),
  provenanceNotice:
    'All spatial geometry generated in this session is procedural demonstration massing calibrated to HRERA A-01, A-32..A-45, OCs, historical brochure plates, OpenStreetMap Overpass, and Open-Meteo Copernicus DEM 90m. No official developer CAD/BIM, live inventory, or unverified flat numbers are included.',
  generatedAssets: [
    fileRecord(
      'DATA-01',
      'website/data/project.json',
      'data',
      'verified_source_ledger',
      'Canonical project source ledger reconciled across HRERA/DTCP/Brochure/OSM',
    ),
    ...lodAssets,
    ...geoAssets,
    fileRecord(
      'REND-HERO',
      'cinematic/renders/elevate_master_hero.png',
      'render_still',
      'generated_demonstration',
      'Cycles CPU aerial architectural hero still render',
    ),
    ...viewRecords,
    ...descentRenderRecords,
    ...apartment3cAssets,
    ...walkthroughAssets,
    ...cinematicPipelineAssets,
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
    fileRecord('THEME-01', 'public/assets/renders/themes/theme_01_modern_reserve.png', 'render_cycles', 'active_web_asset', 'Cycles interior render for Modern Reserve theme'),
    fileRecord('THEME-02', 'public/assets/renders/themes/theme_02_timeless_luxury.png', 'render_cycles', 'active_web_asset', 'Cycles interior render for Timeless Luxury theme'),
    fileRecord('THEME-03', 'public/assets/renders/themes/theme_03_nordic_serenity.png', 'render_cycles', 'active_web_asset', 'Cycles interior render for Nordic Serenity theme'),
    fileRecord('THEME-04', 'public/assets/renders/themes/theme_04_midnight_residence.png', 'render_cycles', 'active_web_asset', 'Cycles interior render for Midnight Residence theme'),
    fileRecord('PBR-PROVENANCE', 'textures/TEXTURE_PROVENANCE.json', 'data', 'verified_source_ledger', 'CC0 Poly Haven & ambientCG PBR/HDRI texture provenance and license registry'),
    ...['daylight', 'sunset', 'twilight'].map((mood) =>
      fileRecord(
        `ENV-${mood.toUpperCase()}`,
        `public/assets/textures/env/${mood}.webp`,
        'web_environment',
        'active_web_asset',
        `Local Poly Haven CC0 equirectangular HDRI sky map (${mood})`,
      ),
    ),
    ...[
      'botticino_marble',
      'calacatta_marble',
      'european_oak',
      'american_walnut',
      'boucle_linen',
      'white_plaster',
      'slate_tile',
      'travertine',
      'courtyard_pavers',
      'pool_mosaic',
      'grass_turf',
      'asphalt',
    ].map((slug) =>
      fileRecord(
        `PBR-${slug.toUpperCase()}`,
        `public/assets/textures/pbr/${slug}/color.webp`,
        'web_texture_pbr',
        'active_web_asset',
        `Shared 512px CC0 PBR texture set (${slug}: color/normal/roughness)`,
      ),
    ),
    fileRecord('PBR-FACADE-WINDOWS', 'public/assets/textures/pbr/facade_windows/emissive.webp', 'web_texture_pbr', 'active_web_asset', 'Procedural varied apartment twilight window illumination mask'),
    fileRecord('PBR-UNIT-FLOORPLATE', 'public/assets/textures/pbr/unit_floorplate/color.webp', 'web_texture_pbr', 'active_web_asset', 'Procedural architectural floorplate wing bay plan overlay'),
    fileRecord('DB-SCHEMA', 'database/schema.sql', 'schema', 'verified_source_ledger', 'PostgreSQL/SQLite compatible reusable multi-developer schema'),
    fileRecord('DB-SEED', 'database/seed_elevate.sql', 'schema', 'verified_source_ledger', 'Elevate Sector 59 public archive SQL seed'),
    fileRecord('PLATFORM-DOC', 'docs/PLATFORM_ARCHITECTURE.md', 'documentation', 'verified_source_ledger', 'Multi-developer reusable property platform architecture guide'),
    fileRecord('DEPLOY-DOC', 'docs/DEPLOYMENT.md', 'documentation', 'verified_source_ledger', 'Clean build, MIME/cache, database, and static deployment guide'),
    fileRecord('AUDIT-REPORT', 'docs/FINAL_AUDIT_REPORT.md', 'documentation', 'verified_source_ledger', 'Independent jury audit defect register and verified check matrix'),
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
      status: 'type3c_blueprint_3d_active_rest_pending',
      requirement: 'Verified Type 3A/3B/4 millwork CAD sheets & official finish specifications',
      currentFallback: 'Type 3C procedural SVG+Blender+Three.js residence calibrated to Brochure p.29 & HRERA A-32/A-40; indicative interior finishes; Type 3A/3B/4 dimension tables',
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
