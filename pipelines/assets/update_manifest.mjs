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

const manifest = {
  project: 'Conscient × Hines Elevate, Sector 59, Gurugram (Independent Visualization Study)',
  schemaVersion: '1.0.0',
  generatedAt: new Date().toISOString(),
  provenanceNotice:
    'All spatial geometry generated in this session is strictly schematic concept massing derived from project.json. No official CAD/BIM, live inventory, or unverified unit plans are included.',
  generatedAssets: [
    fileRecord(
      'DATA-01',
      'website/data/project.json',
      'data',
      'verified_source_ledger',
      'Canonical project source ledger preserved from starter and tested via Vitest',
    ),
    fileRecord(
      'BLEND-01',
      'models/source/elevate_master_schematic.blend',
      'model_source',
      'generated_schematic',
      'Procedural Blender 5.3.0 master plan schematic scene with 5 towers and 163 floor nodes',
    ),
    fileRecord(
      'SITE-01-RAW',
      'models/raw/elevate_master_schematic.glb',
      'model_raw',
      'generated_schematic',
      'Raw Y-up GLB exported directly from Blender with custom provenance extras',
    ),
    fileRecord(
      'SITE-01-OPT',
      'models/optimized/elevate_master_schematic.glb',
      'model_optimized',
      'generated_schematic',
      'Deduplicated, pruned, Draco-compressed GLB via gltf-transform',
    ),
    fileRecord(
      'SITE-01-WEB',
      'public/assets/models/elevate_master_schematic.glb',
      'web_model',
      'active_web_asset',
      'Runtime GLB served to React Three Fiber Canvas with local /draco/ decoder',
    ),
    fileRecord(
      'REND-01',
      'cinematic/renders/elevate_master_hero.png',
      'render_still',
      'generated_schematic',
      'BLENDER_EEVEE schematic still render from Blender 5.3.0',
    ),
    fileRecord(
      'SEQ-01-MP4',
      'cinematic/sequences/elevate_master_preview.mp4',
      'cinematic_video',
      'generated_schematic',
      'FFmpeg H.264 architectural push-in preview derived from Blender hero render',
    ),
    fileRecord(
      'SEQ-01-WEBM',
      'cinematic/sequences/elevate_master_preview.webm',
      'cinematic_video',
      'generated_schematic',
      'FFmpeg VP9 architectural preview sequence',
    ),
    fileRecord(
      'TEX-POSTER-01',
      'public/assets/cinematic/elevate_master_poster.webp',
      'web_image',
      'active_web_asset',
      'WebP poster image derived from Blender render via FFmpeg',
    ),
  ],
  externalAcquisitionPipeline: [
    {
      id: 'GEO-01',
      status: 'pending_licensed_geospatial_source',
      requirement: 'Licensed terrain/imagery tiles + surveyed site coordinates for Gurugram fly-in',
      currentFallback: 'Schematic Sector 59 terrain context + approximate third-party coordinates',
    },
    {
      id: 'SITE-01',
      status: 'schematic_placeholder_active',
      requirement: 'Signed as-built site plan / DWG / IFC demarcation',
      currentFallback: 'elevate_master_schematic.glb',
    },
    {
      id: 'TW-A..E',
      status: 'schematic_placeholder_active',
      requirement: 'Approved building sections & elevation drawings per tower',
      currentFallback: 'Named nodes Tower_A..E with exact OC topRecordedFloor counts',
    },
    {
      id: 'FL-A..E',
      status: 'unresolved_for_D_E',
      requirement: 'Floor-specific schedule and Tower D/E unit layout drawings',
      currentFallback: 'A/B/C reading-order typicalSlots only; D/E explicitly kept null',
    },
    {
      id: 'UNIT-3A/3B/3C/4',
      status: 'pending_verified_cad_plans',
      requirement: 'Verified scaled plans for animated blueprints & 3D room assembly',
      currentFallback: 'Proportional area SVG breakdown from brochure figures',
    },
    {
      id: 'INT-3C',
      status: 'pending_approved_renders',
      requirement: 'Approved Type 3C interior renders & finish schedule',
      currentFallback: 'Editorial limestone/champagne/forest material tokens',
    },
    {
      id: 'CIN-01..03',
      status: 'pending_authorized_footage',
      requirement: 'Licensed aerial drone / approved facade & room renders',
      currentFallback: 'Local Blender Cycles + FFmpeg schematic preview pipeline',
    },
    {
      id: 'VIEW-01',
      status: 'pending_surveyed_panoramas',
      requirement: 'Privacy-safe floor-level surveyed balcony panoramas',
      currentFallback: 'Geometric daylight & dusk lighting simulation in Three.js',
    },
  ],
};

const outPath = path.join(REPO_ROOT, 'ASSET_MANIFEST.json');
fs.writeFileSync(outPath, JSON.stringify(manifest, null, 2) + '\n', 'utf-8');
console.log('[update_manifest] Wrote', outPath, 'with', manifest.generatedAssets.length, 'tracked assets.');
