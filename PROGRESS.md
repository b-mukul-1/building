# PROGRESS.md — Studio Execution & Milestone Log

## Session 1 — 2026-11-26 (Environment Setup & Vertical Pipeline Verification)
- Audited binaries (`Node v24.18.0`, `Git 2.50.1`, `Python 3.9.6 / 3.12.15 / Blender 3.13.13`, `Blender 5.3.0`, `FFmpeg 7.1` via `imageio-ffmpeg`, `Brave Browser 156.1.98.63`).
- Created studio directory hierarchy and migrated web app to React 19, TypeScript 7, Vite 8, Three.js, React Three Fiber 9, Drei 10, GSAP 3, Zustand 5, and Vitest 5 (`milestone-1-r3f-stack`).
- Established Blender CLI, `@gltf-transform` Draco optimization, FFmpeg video/WebP encoding, and Playwright visual QA (`milestone-2-pipelines-qa`).

## Session 2 — 2026-11-26 (Primary Architectural Research & Data Reconciliation)
- Collected and extracted primary sources from Conscient, Elevate Homes, HRERA Phase I (`307`) & Phase II (`1395`), 3 DTCP Occupation Certificates, 19 official HRERA CAD PDFs (`A-01`, `A-31`–`A-45`), 35-page brochure mirror, and OpenStreetMap Overpass (`milestone-3-architectural-research`).
- Produced `project.json`, `towers.json`, `apartment-layouts.json`, `amenities.json`, `sources.json`, `sector59_context.geojson`, and `architectural-validation.md`.

---

## Session 3 — 2026-11-26 (Procedural Blender Architectural Pipeline, Multi-LOD GLBs & 6-View Cycles QA)

### 1. Modular Blender Python Architecture (`pipelines/blender/`)
- `materials.py`: Procedural PBR material suite (`Mat_IvoryPlaster`, `Mat_TravertineStone`, `Mat_StiltStone`, `Mat_BronzeFrame`, `Mat_ArchGlass`, `Mat_BalconyGlass`, `Mat_GRCJaali`, `Mat_TimberDeck`, `Mat_WaterSurface`, `Mat_PaverStone`, `Mat_LawnTurf`, `Mat_PalmFoliage`, `Mat_JacarandaBloom`, `Mat_TreeBark`, `Mat_AsphaltRoad`, `Mat_SportsTurf`, `Mat_TennisCourt`, `Mat_TerrainEarth`) tuned for both Cycles procedural bump and WebGL/glTF 2.0 base-color fidelity.
- `geometry_utils.py`: Reusable BMesh primitives, annular rotonda courts, two-tier arching Royal Palms, and layered canopy/Jacaranda trees.
- `tower_builder.py`: Parametric H-wing 4-unit towers (`A, B, D, E`) and twin-wing panoramic Tower C (`49'3"` front decks), projecting `1.8 m` L-shaped balconies, `1.2 m` tinted glass balustrades, recessed dark UPVC glazing, vertical GRC Jaali core screens, double-height travertine stilt podiums (`+9.0 m`), stepped setbacks (`S+29/S+31`, `S+31/S+33`), and `4.55 m` RBTA rooftop portal crowns across `163` individually addressable `TW_{id}_F{00..NN}` nodes.
- `landscape_builder.py`: Angled North `60 m` Sector Road & `12 m` Service Road frontage, West `6 m` Revenue Rasta, Rotonda arrival court & basement ramps, colonnaded stone-clad Arcade (`Mat_TimberDeck` soffit), Social Club (`G+1`), Central Water Spine (`47.95 m`) + Cascading Waterfall + Active Club Pool (`15×25.4 m`) + double-height glass gym, Amphitheatre, Football & Tennis courts, Commercial (`G+1`), EWS (`S+6`), palm avenues, and Sector 59 / Aravalli backdrop terrain.
- `lod_exporter.py`: Automated `detailed` (LOD0), `medium` (LOD1), and `lightweight` (LOD2) `.blend` & raw `.glb` exports.
- `cycles_renderer.py`: Automated physical sky (`MULTIPLE_SCATTERING`) + golden-hour sun + pavilion interior glow rendering across **6 reference-aligned Cycles CPU viewpoints** (`1280×720`, 28 denoised samples, `8.57s`–`18.19s`/frame).

### 2. Iterative Visual Critique & Fixes Applied
1. Diagnosed headless Cycles Metal stall vs Cycles CPU (`0.31s` smoke, `8.5–18.2s` full 720p denoised render) and standardized on Cycles CPU.
2. Corrected `view_01`/`view_06` framing to capture full stepped rooftop portal crowns, lowered `view_02` camera lens to `18.5 mm` to include the Central Water Spine foreground + Tower C full height, repositioned `view_03` onto Tower A's 7th-floor balcony behind the glass balustrade, cleared pier occlusion in `view_04`, and refined `view_05` pool/waterfall/Active Club framing.
3. Replaced flat horizontal palm bars with sculpted two-tier arching fronds and recessed Tower C's vertical GRC Jaali center spine.
4. Fixed glTF 2.0 Base Color export for procedural PBR shaders (unlinked `Base Color` default tints while preserving Cycles procedural noise Bump) so WebGL rendering matches Cycles colors 1:1.

### 3. Verified Outputs & Checks
- **Optimized LOD GLBs (`optimize_glb.mjs`):**
  - `elevate_master_detailed.glb`: `654,384` → `126,812` bytes (`80.6%` savings, `5` towers, `163` floors)
  - `elevate_master_medium.glb`: `512,356` → `110,844` bytes (`78.4%` savings, `5` towers, `163` floors)
  - `elevate_master_lightweight.glb`: `380,848` → `94,264` bytes (`75.2%` savings, `5` towers, `163` floors)
- **WebGL LOD Integration:** Added live `Light / Med / Detail` LOD switching in `ExploreStage.tsx` + `useElevateStore.ts` + `MasterPlanScene.tsx`, preserving per-mesh Blender PBR materials while highlighting active floors in champagne gold.
- **Checks:** `npm run typecheck` (`0` errors), `npm test` (`6/6` passed), `npm run build` (`dist/` built), `npm run qa:browser` (`5/5` passed, `0` console/page/network errors), `ASSET_MANIFEST.json` (`23` tracked assets).
