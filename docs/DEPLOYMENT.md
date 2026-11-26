# Elevate Spatial Platform — Build, Database & Deployment Guide

## 1. Prerequisites
- **Node.js:** `24.x` (tested on `v24.18.0`) + `npm`
- **Production Runtime Requirements:** Zero backend runtime required for the interactive 3D showcase, interior configurator, and local advisory sandbox.
- **Optional Offline Pipeline Tools** (only needed when regenerating 3D models or Cycles renders):
  - Blender `5.3.0+` (`--background` CLI)
  - FFmpeg (`libx264`, `libwebp`)
  - Playwright Chromium / Brave for headless WebGL QA

## 2. Clean Build & Verification
```bash
npm ci
npm run typecheck        # Strict TypeScript validation (tsc --noEmit)
npm test                 # Vitest unit, schema, reconciliation & physics suite
npm run build            # Vite production bundle into dist/
npm run qa:browser       # Multi-device Chromium WebGL QA across Desktop, Tablet, Mobile & 3G
```

## 3. Static Production Deployment (`dist/`)
Upload `dist/` to any modern static edge host (Cloudflare Pages, Vercel, Netlify, AWS S3 + CloudFront, or NGINX).

### Recommended MIME & Caching Headers
- `/assets/models/*.glb`, `/assets/renders/*`, `/assets/cinematic/*`:
  `Cache-Control: public, max-age=31536000, immutable`
- `/draco/*.wasm`:
  Serve with MIME type `application/wasm`
- `/assets/*.js`, `/assets/*.css`:
  Content-hashed Vite assets -> `Cache-Control: public, max-age=31536000, immutable`
- `/index.html`:
  `Cache-Control: no-cache` so app updates deploy cleanly.

## 4. Separating Customer Showroom vs. Sales Administration Console
- **Customer Showroom (Default Root `/`):** Loads the city aerial descent, five-tower architectural explorer, Type 3C blueprint configurator, 4 interior themes, walkthrough, fullscreen Sales-Gallery mode, and verified advisory suite.
- **Administration Console (`/?mode=admin` or `#/admin`):** Isolated chunk (`AdminConsole-*.js`) loaded strictly when opening the administration view for multi-developer pack onboarding, unit availability/pricing overrides, CRM leads/appointments management, and asset health inspection.

## 5. Persistent Backend Database Upgrade Path
1. Apply [database/schema.sql](file:///Users/mukulbhardwaj/Downloads/elevate-starter/database/schema.sql) to PostgreSQL 15+ or SQLite 3.40+.
2. Load initial verified public records with [database/seed_elevate.sql](file:///Users/mukulbhardwaj/Downloads/elevate-starter/database/seed_elevate.sql) (official unit codes and developer quotes remain `NULL` until explicitly authorized by your sales admin).
3. Wire your REST/tRPC persistence endpoints into [website/store/usePlatformStore.ts](file:///Users/mukulbhardwaj/Downloads/elevate-starter/website/store/usePlatformStore.ts) (`upsertUnitOverride`, `submitSiteVisitEnquiry`, `updateLeadStatus`) to share inventory and CRM state across devices and sales desks.

## 6. Offline Asset Pipeline Reference
```bash
npm run pipeline:blender           # Multi-LOD towers + 6 Cycles views
npm run pipeline:blender:geo       # Copernicus DEM city & Sector 59 GLBs
npm run pipeline:blender:apartment # Type 3C interior GLB & 4 Cycles views
npm run pipeline:blender:walkthrough
npm run pipeline:blender:themes    # 4 Cycles interior theme previews
npm run pipeline:blender:cinematic # 26 Cycles keyframes & Google Flow runbook
npm run pipeline:cinematic:ingest  # Consistency audit raw Flow clips + H.264/WebP sequences
npm run pipeline:optimize          # gltf-transform Draco compression
npm run pipeline:manifest          # Refresh ASSET_MANIFEST.json SHA-256 digests
```
