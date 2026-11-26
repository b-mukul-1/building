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

---

## Session 4 — 2026-11-26 (Multiscale Gurugram -> Sector 59 -> Elevate Opening Experience)

### 1. Open Geographic & Topographic Pipeline (Zero Paid Services)
- `pipelines/research/fetch_open_geo.py`: Collected `research/raw/dem_gurugram_grid.json` (Copernicus DEM GLO-90 via Open-Meteo `21×21` city + `11×11` fine Sector 59 grids, site pin datum `244.0 m` AMSL, city min/max `218.0–311.0 m` spanning plains to Aravalli ridge), `osm_gurugram_city.json` (`1,133` OSM elements: highways, Rapid Metro / Yellow Line corridors, 12 subway stations, golf courses, nature reserves, hospitals), and `osm_sector59_neighborhood.json` (`2,578` OSM elements: `1,568` building footprints, `944` roads, parks & water bodies).
- `pipelines/research/build_geo_context.py`: Projected WGS84 coordinates around `(28.409367, 77.10596)` to metric coordinates (`North = -Z` Three.js / `+Y` Blender) with site terrain leveled smoothly at `-0.35 m`, excluding Elevate's parcel from Sector 59 OSM extrusions to eliminate overlap, producing `website/data/geo-context.json` (`25` curated OSM landmarks, `7.782-acre` boundary envelope) and `research/data/geo-geometry-cache.json`.

### 2. Blender Multiscale Environment & 7-Stage Cycles Reference Renders
- `pipelines/blender/geo_builder.py`: Procedural Blender terrain reliefs, city arteries + elevated champagne Rapid Metro spine, concave tessellated (`tessellate_polygon`) city golf/forest reserves, and `1,568` extruded Sector 59 context buildings -> `elevate_city_gurugram.glb` (`59,536` bytes Draco) and `elevate_sector59_context.glb` (`142,796` bytes Draco).
- `pipelines/blender/descent_path.py`: Exported continuous 7-stage camera curve (`website/data/descent-path.json`, `cinematic/storyboards/opening_descent_path.json`) and rendered **7 Cycles CPU denoised reference frames** (`cinematic/renders/descent/descent_01..07.png`):
  1. Wide aerial city view (Aravalli foothills, plains, Rapid Metro corridor)
  2. Neighbourhood infrastructure reveal (Golf Course Ext. Rd, Sector 58–62)
  3. Approach towards Elevate (`1,568` Sector 59 blocks vs 5 rising towers)
  4. Project boundary reveal (`7.782 acres`, `153.76 m` frontage, `6 m` revenue rasta)
  5. Five-tower RBTA / Arcop reveal (`E, A, D, B, C` + stepped crowns)
  6. Central landscaping & amenity discovery (`Social Club`, `47.95 m Central Water Spine`, `Cascading Waterfall`, `Active Club Pool`, `The Arcade`)
  7. Continuous transition into interactive spatial studio

### 3. Continuous R3F Opening Descent, Adaptive LOD & Restraint HUD
- Single persistent canvas viewport (`App.tsx`, `ExploreStage.tsx`, `StudioHeader.tsx`, `global.css`) driven by un-hijacked native scroll (`460vh` track) + `01–07` chapter rail + screen-space projected spatial badges (`GeoEnvironmentScene.tsx`) with zero Drei portal unmount errors.
- Progressive multi-GLB loading (`City` `58 KB` + `Sector 59` `139 KB` + `Elevate` adaptive `lightweight -> medium -> detailed` via `useDeferredValue`) and required visible `© OpenStreetMap contributors (ODbL) · Copernicus DEM GLO-90` attribution.
- Verified with `npm run typecheck`, `npm test` (`8/8` passed), `npm run build`, `npm run qa:browser` (`5/5` passed across desktop Stages 1/4/6/7, interactive floor/disassembly/dusk/blueprint, mobile `390×844`, reduced motion + `?webgl=0` fallback, `0` console/page/network errors), and visual screenshot audit.

---

## Session 5 — 2026-11-26 (Interactive Tower & Floor Exploration Engine, Signature Disassembly & Unit Overlay)

### 1. Provenance-Strict Floor & Apartment Wing Mapping (`website/data/towerSlots.ts`)
- Built unified slot geometry, lateral extraction vectors, and vertical separation functions across all 5 towers (`A..E`, `163` floors):
  - **Tower C**: Symmetric Twin-Wing Type 4 bays (`W`, `E`), explicitly tagged `Verified Twin-Wing (OC + Brochure)`.
  - **Towers D & E**: HRERA Phase II CAD (`A-32/A-34`, `A-40/A-41`) + Form `REP-I` reconciled mixes & tall West upper setback wings (`D: 32-33`, `E: 30-31`).
  - **Towers A & B**: Key plan arrangement reconciled to Brochure p.27 & HRERA `A-01` setbacks (`A: 30-31`, `B: 32-33` East wing), explicitly labeled `Brochure Key Plan · 2018 CAD Pending`.
  - Enforced zero live availability or fabricated flat unit IDs.

### 2. Signature GSAP Disassembly & Interactive 3D Floor Units
- **[disassemblyController.ts](file:///Users/mukulbhardwaj/Downloads/elevate-starter/website/scene/disassemblyController.ts)**: Interruptible GSAP timeline driving smooth vertical slab separation (anchoring Level 0 on the podium while opening a showcase gap around the active floor), sibling-floor/neighbor-tower opacity fade (`MasterPlanScene.tsx` cloned per-role material pools), warm champagne emissive floor illumination, smooth peripheral lateral extraction, and automatic overhead camera framing (`CameraRig.tsx`).
- **[FloorUnitOverlays.tsx](file:///Users/mukulbhardwaj/Downloads/elevate-starter/website/scene/FloorUnitOverlays.tsx)**: Real-time interactive 3D apartment bays with raycast click/hover highlights synced to URL query state (`?tower=...&floor=...&spread=...&slot=...&cam=extracted&stage=explore`), screen-space wing labels (`#unit-pin-layer`), and unified room dimension inspection (`BlueprintSection.tsx`).

### 3. Bidirectional Scroll, Keyboard Accessibility & Interruption Safety
- Extended `.experience` (`580vh`) so `0% -> 74%` maps the 7-stage aerial descent and `74% -> 100%` deterministically scrubs floor disassembly (`spread 0% -> 100%`), supporting reverse scroll back down to `0%`, instant GSAP timeline cancellation on wheel/drag/slider input, `OrbitControls` touch/mouse drag interruption, synchronous URL state persistence across page reloads, and full keyboard navigation (`A–E`, `↑↓` levels, `Space` extract/collapse, `←→` wings, `Esc` reset).
- **Checks:** `npm run typecheck`, `npm test` (`9/9` passed), `npm run build`, and extended `npm run qa:browser` (`6/6` passed including signature disassembly overhead framing, unit selection & reload URL persistence, rapid multi-tower switching, bidirectional scroll, mobile `390×844` responsiveness, and non-WebGL fallback with `0` console/page/network errors).

---

## Session 6 — 2026-11-26 (Type 3C Blueprint-to-Reality 10-Stage Transformation)

### 1. Shared Metric Coordinate Dataset & Procedural SVG + Blender Pipeline
- **[build_apartment_3c_dataset.py](file:///Users/mukulbhardwaj/Downloads/elevate-starter/pipelines/research/build_apartment_3c_dataset.py)**: Extracted Brochure p.29 & HRERA A-32/A-40 millimeter dimensions for Type 3C (`2,595 sq ft` super / `1,432 sq ft` carpet / `303 sq ft` balcony) into one canonical JSON dataset ([apartment-3c-blueprint.json](file:///Users/mukulbhardwaj/Downloads/elevate-starter/website/data/apartment-3c-blueprint.json)): `16` spaces, `35` external/internal/parapet walls with true doorway/slider/window openings, `15` structural RC columns, `7` CAD dimension chains, and `44` room-bounded fittings, furniture & decor items.
- **[apartment_builder.py](file:///Users/mukulbhardwaj/Downloads/elevate-starter/pipelines/blender/apartment_builder.py)**: Reusable schema-driven Blender generator outputting `elevate_apartment_3c.blend`, Draco-optimized `elevate_apartment_3c.glb` (`54,248` bytes across 9 functional animation node groups), and 4 Cycles CPU inspection renders (`cinematic/renders/apartment_3c/apt3c_01..04.png`), visually audited and refined to eliminate coplanar intersections and sofa/bed orientation collisions.
- **[BlueprintSvg3C.tsx](file:///Users/mukulbhardwaj/Downloads/elevate-starter/website/components/BlueprintSvg3C.tsx)**: Dynamic CAD SVG floor plan synced 1-to-1 to `apartment-3c-blueprint.json` with progressive stroke-dashoffset drawing, 90° door swing arcs, glazed window symbols, verified room labels, clickable room sync, and ghost furniture footprints.

### 2. Reversible 10-Stage WebGL Studio & Interactive Controls
- **[useApartmentStore.ts](file:///Users/mukulbhardwaj/Downloads/elevate-starter/website/store/useApartmentStore.ts)**, **[ApartmentInteriorScene.tsx](file:///Users/mukulbhardwaj/Downloads/elevate-starter/website/scene/ApartmentInteriorScene.tsx)**, **[ApartmentCanvas.tsx](file:///Users/mukulbhardwaj/Downloads/elevate-starter/website/scene/ApartmentCanvas.tsx)**, & **[Interior3CStage.tsx](file:///Users/mukulbhardwaj/Downloads/elevate-starter/website/components/Interior3CStage.tsx)**:
  - Deterministic bidirectional scroll & GSAP/timeline playback (`01` Floor-Plate Detach -> `02` Linework -> `03` Dimensions -> `04` Columns & Walls Rise -> `05` Doors & Windows -> `06` Stone/Oak/Plaster -> `07` Kitchen & Bath Fittings -> `08` Furniture -> `09` Drapery, Palms & Warm Luminaires -> `10` Interruptible 360° Showcase Orbit).
  - Live WebGL `localClippingEnabled` section-plane slicing (`Y` height cut & `X` transverse slice), `Full Walls / Cutaway / Hide Walls`, `Furnished / Empty Apt` mode, `360° Orbit / Top Plan / Daylight / Warm Glow`, clickable room framing in both 3D & SVG, viewport-visibility frameloop gating across dual canvases, and provenance disclosures for indicative interior finishes.
- **Checks:** `npm run typecheck`, `npm test` (`10/10` passed), `npm run build`, and `npm run qa:browser` (`7/7` verification groups across 17 screenshots with `0` console, page, or network errors).

---

## Session 7 — 2026-11-26 (Photorealistic Architectural Walkthrough, Collision Navigation & Solar Balcony Horizon)

### 1. Enriched Ceiling Restoration & Walkthrough Graph
- **[build_apartment_3c_dataset.py](file:///Users/mukulbhardwaj/Downloads/elevate-starter/pipelines/research/build_apartment_3c_dataset.py)**: Added schema v1.1.0 walkthrough dataset (`guidedWaypoints`, `portals`, `roomViewpoints`), explicit per-door swing directions (`swingDeg` avoiding all sofa/bed/fixture collisions), and clearer Bed 3 circulation.
- **[apartment_builder.py](file:///Users/mukulbhardwaj/Downloads/elevate-starter/pipelines/blender/apartment_builder.py)** & **[walkthrough_renderer.py](file:///Users/mukulbhardwaj/Downloads/elevate-starter/pipelines/blender/walkthrough_renderer.py)**: Added `Apt3C_Ceiling` (plaster soffit, dropped gypsum cove trays, warm LED strips, flush circular downlights), tabletop monograph/vessel styling, `63,904`-byte Draco GLB export, and rendered 6 Cycles CPU reference stills (`wt_01..06.png`) covering dollhouse cutaway, living cutaway entry, 17:40 sunset Living Room, 07:30 morning Kitchen, 21:00 moody nighttime Master Suite, and elevated Tower A Floor 18 balcony overlook (`+67.6 m`).

### 2. Dual-Mode Real-Time Walkthrough, Portal Routing & Astronomical Solar Physics
- **[walkthroughNavigation.ts](file:///Users/mukulbhardwaj/Downloads/elevate-starter/website/data/walkthroughNavigation.ts)**: Catmull-Rom guided walkthrough spline (`Dollhouse -> Cutaway Entry -> Eye-Level 1.58 m -> Rooms -> Balcony`), constant-step 2D SDF wall + furniture collision avoidance with open-aperture pass-through, BFS shortest doorway polyline routing, Sector 59 solar calculations (`28.409367° N, 77.10596° E`) for Morning / Afternoon / Sunset / Night, and verified wing compass orientation (`NW/NE/SW/SE`) + vertical floor datum (`+9.0 m + 3.35 m/floor`).
- **[WalkthroughScene.tsx](file:///Users/mukulbhardwaj/Downloads/elevate-starter/website/scene/WalkthroughScene.tsx)**, **[WalkthroughCanvas.tsx](file:///Users/mukulbhardwaj/Downloads/elevate-starter/website/scene/WalkthroughCanvas.tsx)**, **[WalkthroughStage.tsx](file:///Users/mukulbhardwaj/Downloads/elevate-starter/website/components/WalkthroughStage.tsx)**, & **[BlueprintSvg3C.tsx](file:///Users/mukulbhardwaj/Downloads/elevate-starter/website/components/BlueprintSvg3C.tsx)**: Smooth cutaway wall/ceiling restoration below `3.0 m`, collision-aware WASD + drag free exploration, 60fps interactive SVG mini floor plan (`#wt-minimap-fov`) with directional radar cone, clickable doorway-routed room walking, dynamic gradient sky dome + rotated exterior Elevate/OSM Sector 59 horizon, and transparent Tower C Type 4 disclosures.
- **Checks:** `npm run typecheck`, `npm test` (`11/11` passed), `npm run build`, and `npm run qa:browser` (`8/8` checks across 23 screenshots, `0` console/page/network errors).

---

## Session 8 — 2026-11-26 (13-Scene Blender/Flow Cinematic Asset Pipeline & Matched Cinema↔3D Transitions)

### 1. Blender Keyframes, Geometry-Preserving Google Flow Prompts & Runbook
- **[cinematic_keyframes.py](file:///Users/mukulbhardwaj/Downloads/elevate-starter/pipelines/blender/cinematic_keyframes.py)** (`npm run pipeline:blender:cinematic`): Loaded verified procedural Blender scenes (`elevate_master_detailed.blend` overlaid with `City_*` Copernicus DEM/arterials + `Sector59_*` surrounding massing, and `elevate_apartment_3c.blend` with interior ceiling restored and glossy point-light sphere reflections suppressed) to render all `26` Cycles CPU denoised keyframes (`1280x720`, 16:9) across all `13` scenes (`01_gurugram_aerial_intro` through `13_evening_exterior`).
- Generated `CINEMATIC_GENERATION/prompts/<nn>_<slug>.txt`, `CINEMATIC_GENERATION/cinematic_prompts.json`, `CINEMATIC_GENERATION/raw_clips/.gitkeep`, and [GOOGLE_FLOW_RUNBOOK.md](file:///Users/mukulbhardwaj/Downloads/elevate-starter/CINEMATIC_GENERATION/GOOGLE_FLOW_RUNBOOK.md) documenting the exact minimal Google AI Pro Frames-to-Video workflow without purchasing extra credits.

### 2. Consistency Inspection, FFmpeg Optimization & Matched Cinema↔Live 3D Handoff
- **[process_cinematic_clips.py](file:///Users/mukulbhardwaj/Downloads/elevate-starter/pipelines/assets/process_cinematic_clips.py)** (`npm run pipeline:cinematic:ingest`): Audits `CINEMATIC_GENERATION/raw_clips/<nn>_<slug>.mp4` via FFmpeg video probing + `16x9` RGB block MAE start/end frame validation (`MAX_DRIFT_MAE = 44.0`, rejecting dark/frozen/short/drifting clips), encodes H.264 `+faststart` MP4s (`1280x720`), WebP posters (`960x540`), and `11`-frame scrubbable WebP sequences (`640x360`, `-f image2 -c:v libwebp`) into `public/assets/cinematic/sequences/` (providing Cycles+FFmpeg baseline clips for scenes awaiting user Google Flow generation), and outputs [CINEMATIC_MANIFEST.json](file:///Users/mukulbhardwaj/Downloads/elevate-starter/CINEMATIC_MANIFEST.json) & [cinematic-manifest.json](file:///Users/mukulbhardwaj/Downloads/elevate-starter/website/data/cinematic-manifest.json).
- **[useCinemaStore.ts](file:///Users/mukulbhardwaj/Downloads/elevate-starter/website/store/useCinemaStore.ts)** & **[CinemaTransitionOverlay.tsx](file:///Users/mukulbhardwaj/Downloads/elevate-starter/website/components/CinemaTransitionOverlay.tsx)**: 13-scene Architectural Cinematics drawer (`#cinema-director-drawer`) + matched fullscreen cinema transition curtain (`#cinema-transition-stage`) aligning underlying Three.js cameras to exact `startProgress`/`endProgress` coordinates while preserving 100% real-time Three.js geometry for all interactive manipulation.
- **Checks:** `npm run typecheck`, `npm test` (`12/12` passed), `npm run build`, and `npm run qa:browser` (`9/9` checks across `25` screenshots, `0` console, page, or network errors).

---

## Session 9 — 2026-11-26 (Interior Themes, Real-Time Surface Customizer, Advisory Desk, Sales-Gallery Mode & Separated Admin Console)

### 1. 4 Interior Themes, Real-Time PBR Customization & Interactive Spatial Tools
- **[theme_renderer.py](file:///Users/mukulbhardwaj/Downloads/elevate-starter/pipelines/blender/theme_renderer.py)** (`npm run pipeline:blender:themes`) & **[themeMaterialEngine.ts](file:///Users/mukulbhardwaj/Downloads/elevate-starter/website/scene/themeMaterialEngine.ts)**: Generated offline Cycles CPU previews (`public/assets/renders/themes/theme_01..04.png`) and cached procedural PBR CanvasTexture shaders (`marble`, `wood`, `stone`, `weave`) driving live real-time customization across **4 Signature Themes** (`Modern Reserve`, `Timeless Luxury`, `Nordic Serenity`, `Midnight Residence`) and **7 material/lighting channels** (`flooring`, `furnitureStyle`, `wallColor`, `cabinetry`, `countertop`, `curtains`, `lighting`) across both [ApartmentInteriorScene.tsx](file:///Users/mukulbhardwaj/Downloads/elevate-starter/website/scene/ApartmentInteriorScene.tsx) and [WalkthroughScene.tsx](file:///Users/mukulbhardwaj/Downloads/elevate-starter/website/scene/WalkthroughScene.tsx).
- **[useInteriorCustomizerStore.ts](file:///Users/mukulbhardwaj/Downloads/elevate-starter/website/store/useInteriorCustomizerStore.ts)** & **[InteriorCustomizerControls.tsx](file:///Users/mukulbhardwaj/Downloads/elevate-starter/website/components/InteriorCustomizerControls.tsx)**: Added Empty-Home X-axis split curtain comparison, interactive 3D floor-plane laser tape measure (`m` & `ft/in`), local named preset saving, and deterministic shareable tour links (`?tour=1&theme=...`).

### 2. Customer Advisory Desk, Fullscreen Sales-Gallery Mode, Separated Admin & Multi-Developer Schema
- **[AdvisoryPlatformSection.tsx](file:///Users/mukulbhardwaj/Downloads/elevate-starter/website/components/AdvisoryPlatformSection.tsx)** & **[brochureGenerator.ts](file:///Users/mukulbhardwaj/Downloads/elevate-starter/website/utils/brochureGenerator.ts)**: Apartment layout comparison matrix (`3A/3B/3C/4`), persistent favourites, user-configurable EMI scenario estimator (`computeEmiEstimate`), printable/downloadable HTML dossier, verified HRERA/OC ledger, WhatsApp summary composer (without fake phone numbers), and honest site-visit lead queue (`pending_developer_contact`).
- **[SalesGalleryOverlay.tsx](file:///Users/mukulbhardwaj/Downloads/elevate-starter/website/components/SalesGalleryOverlay.tsx)** & **[AdminConsole.tsx](file:///Users/mukulbhardwaj/Downloads/elevate-starter/website/components/AdminConsole.tsx)**: Fullscreen kiosk tour with instant manual override (`#sales-gallery-bar`) and cleanly separated Developer Administration Console (`?mode=admin`) managing white-label projects, tower/floor/unit overrides, leads/appointments, and Blender/cinema assets.
- **Database & Reusable Architecture:** Created PostgreSQL/SQLite compatible [schema.sql](file:///Users/mukulbhardwaj/Downloads/elevate-starter/database/schema.sql), [seed_elevate.sql](file:///Users/mukulbhardwaj/Downloads/elevate-starter/database/seed_elevate.sql), [platformSchema.ts](file:///Users/mukulbhardwaj/Downloads/elevate-starter/website/platform/platformSchema.ts), [developerAdapters.ts](file:///Users/mukulbhardwaj/Downloads/elevate-starter/website/platform/developerAdapters.ts), and [PLATFORM_ARCHITECTURE.md](file:///Users/mukulbhardwaj/Downloads/elevate-starter/docs/PLATFORM_ARCHITECTURE.md).
- **Checks:** `npm run typecheck`, `npm test` (`14/14` passed), `npm run build`, and `npm run qa:browser` (`13/13` checks across `29` screenshots, `0` console, page, or network errors).

---

## Session 10 — 2026-11-26 (International Jury Audit, Photorealism IBL Rig, Responsive Polish & Code-Splitting)

- **Photorealism & Material Upgrade:** Added GPU PMREM IBL reflection rig ([StudioEnvironment.tsx](file:///Users/mukulbhardwaj/Downloads/elevate-starter/website/scene/StudioEnvironment.tsx)) with `ACESFilmicToneMapping` across all 3 R3F canvases and procedural tactile `bumpMap` synthesis in [themeMaterialEngine.ts](file:///Users/mukulbhardwaj/Downloads/elevate-starter/website/scene/themeMaterialEngine.ts).
- **Defect Closure:** Isolated [#walkthrough](file:///Users/mukulbhardwaj/Downloads/elevate-starter/website/scene/WalkthroughScene.tsx) staging from [#interior-3c](file:///Users/mukulbhardwaj/Downloads/elevate-starter/website/scene/ApartmentInteriorScene.tsx) Empty-Apt state, hid `Apt3C_Ceiling` in dollhouse mode, refined balcony skyline framing ([apartment-3c-blueprint.json](file:///Users/mukulbhardwaj/Downloads/elevate-starter/website/data/apartment-3c-blueprint.json)), refactored `.apt3c-panel` into 3 workspace tabs, added portrait camera FOV compensation ([CameraRig.tsx](file:///Users/mukulbhardwaj/Downloads/elevate-starter/website/scene/CameraRig.tsx)), mobile navigation sheet (`#mobile-nav-sheet`), fixed tablet (`<= 1140px`) and phone (`<= 640px`) header clipping, tightened GPU active margins (`120px`), added `gsap.ticker.lagSmoothing(0)`, and split Vite chunks via `React.lazy` (`AdminConsole`, `AdvisoryPlatformSection`) reducing entry JS to `229.05 kB` (`69.61 kB` gzip).
- **Documentation & Checks:** Published [DEPLOYMENT.md](file:///Users/mukulbhardwaj/Downloads/elevate-starter/docs/DEPLOYMENT.md) and [FINAL_AUDIT_REPORT.md](file:///Users/mukulbhardwaj/Downloads/elevate-starter/docs/FINAL_AUDIT_REPORT.md); verified via `npm run typecheck`, `npm test` (`14/14` passed), `npm run build`, and `npm run qa:browser` (`15/15` checks across `31` Desktop, Tablet `1024×768`, Mobile Touch `390×844`, Slow-3G CDP, and No-WebGL screenshots, `0` errors).

---

## Session 11 — 2026-11-27 (Photorealism PBR Upgrade, 21-Scene Production Pipeline & WebGL Performance Closure)

- **21-Scene Locked-Camera Production Pipeline (`cinematic-production/`):** Built and executed [cinematic_production.py](file:///Users/mukulbhardwaj/Downloads/elevate-starter/pipelines/blender/cinematic_production.py) (`npm run pipeline:production:final`) across Desktop (`1600×900`) and Portrait (`900×1600`) aspect ratios: `42` Cycles CPU denoised keyframes (`24` samples), `84` calibrated Mist depth & 12-class semantic material masks, `21` camera/lighting JSON specs, `21` enhancement prompts, `21` video continuity prompts, `14` verified HRERA/brochure reference PNGs (`REFERENCE_INDEX.json`), and [HERO_VALIDATION_REPORT.md](file:///Users/mukulbhardwaj/Downloads/elevate-starter/cinematic-production/HERO_VALIDATION_REPORT.md) with **`$0` AI credits spent** (`enhanced-images/` & `approved-clips/` staged only).
- **WebGL Rendering & Responsiveness Hardening:** Converted all 3 R3F canvases ([ElevateCanvas.tsx](file:///Users/mukulbhardwaj/Downloads/elevate-starter/website/scene/ElevateCanvas.tsx), [ApartmentCanvas.tsx](file:///Users/mukulbhardwaj/Downloads/elevate-starter/website/scene/ApartmentCanvas.tsx), [WalkthroughCanvas.tsx](file:///Users/mukulbhardwaj/Downloads/elevate-starter/website/scene/WalkthroughCanvas.tsx)) to `frameloop="demand"`, cached PMREM HDR targets per renderer in [StudioEnvironment.tsx](file:///Users/mukulbhardwaj/Downloads/elevate-starter/website/scene/StudioEnvironment.tsx), kept facade PBR window maps bound across `daylight` and `dusk` modes in [masterMaterialEngine.ts](file:///Users/mukulbhardwaj/Downloads/elevate-starter/website/scene/masterMaterialEngine.ts) to prevent shader recompiles, extracted shared `normalizeArchitecturalGlass` and `isSoftwareWebGL` helpers in [themeMaterialEngine.ts](file:///Users/mukulbhardwaj/Downloads/elevate-starter/website/scene/themeMaterialEngine.ts) eliminating expensive `KHR_materials_transmission` FBO double-scene blur passes on `Mat_ClearArchGlass`, merged `VerifiedExteriorHorizon` site/tower geometries by material (`mergeGeometries`) in [WalkthroughScene.tsx](file:///Users/mukulbhardwaj/Downloads/elevate-starter/website/scene/WalkthroughScene.tsx), guarded URL selection reload restoration in [ExploreStage.tsx](file:///Users/mukulbhardwaj/Downloads/elevate-starter/website/components/ExploreStage.tsx), and compacted floating `.control-aside` spacing (`826 === 826`) in [global.css](file:///Users/mukulbhardwaj/Downloads/elevate-starter/website/styles/global.css).
- **Final Verification:** `npm run typecheck` (`0` errors), `npm test` (`14/14` passed), `npm run build` (`vite build` `326ms`), `npm run qa:browser` (`15/15` checks passed across `31` screenshots, `0` console/page/request errors), and `npm run pipeline:manifest` (`81` tracked assets in [ASSET_MANIFEST.json](file:///Users/mukulbhardwaj/Downloads/elevate-starter/ASSET_MANIFEST.json)).
