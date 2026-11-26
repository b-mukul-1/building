# PROJECT_MASTER.md — Conscient × Hines Elevate Spatial Study

> **Classification:** Independent spatial visualization concept. Not commissioned by, affiliated with, or endorsed by Conscient or Hines. No live pricing, availability, or booking. All geometry generated to date is strictly schematic concept massing derived from documented project counts (`website/data/project.json`).

---

## 1. Studio Vision & Experience Roadmap

Build an editorial, architecturally disciplined 3D web experience for **Conscient × Hines Elevate, Sector 59, Gurugram** using a single persistent WebGL canvas, deterministic state serialization, accessible non-WebGL fallbacks, and `prefers-reduced-motion` support.

### Planned Continuous Journey (Target End-State)
1. **Geographic Flyover** — Sector 59, Gurugram approach using licensed/attributed geospatial context (`GEO-01`, pending source).
2. **Master Plan** — Five individually selectable towers (`A`–`E`), water spine, clubhouse massing, and perimeter landscape (`SITE-01`).
3. **Tower & Dynamic Floor Selection** — All documented floors (`0..31` for A/E, `0..33` for B/D, `0..30` for C) kept distinct from non-residential stilt/ground (`0`).
4. **Building Disassembly** — Smooth reversible scroll-driven and slider-driven vertical floor separation + active floor slide-out.
5. **Apartment Selection** — Verified historical reading-order slots for Towers A/B/C; Towers D/E strictly kept unresolved (`null`) until signed plans are obtained.
6. **Animated Blueprints** — Scaled SVG plates derived only from verified CAD/HRERA drawings (currently using proportional super/carpet/balcony area schematics without inventing unverified walls).
7. **Real-Time Apartment Construction & 360° Orbit** — Named GLB object hierarchy (`walls`, `doors`, `floor`, `glazing`, `furniture`, `ceiling`) driven by deterministic GSAP/R3F timelines.
8. **Eye-Level Walkthrough & Balcony Views** — Room-by-room navigation and surveyed floor-level vistas (`VIEW-01`).
9. **Lighting Simulation, Interior Customization & Property Comparison** — Geometric daylight/dusk simulation, material palettes (limestone, oak, champagne bronze, deep forest), and side-by-side unit comparison + URL state sharing.

---

## 2. Technology Stack & Tooling

| Layer | Technology / Binary | Role |
|---|---|---|
| Frontend Framework | React 19 + TypeScript 7 + Vite 8 | Modular UI & fast ESM bundling |
| 3D Engine | Three.js + React Three Fiber 9 + Drei 10 | Persistent `<Canvas>`, GLB loading, OrbitControls |
| Animation & State | GSAP 3 + Zustand 5 | Deterministic camera/assembly tweens & URL-serializable store |
| 3D Modelling & Render | Blender 5.3.0 (headless Python 3.13 CLI) | Parametric `.blend`, raw `.glb`, and EEVEE/Cycles renders |
| Asset Optimization | `@gltf-transform` + `draco3dgltf` + local `/draco/` | Deduplication, pruning, and Draco mesh compression |
| Video & Image Processing | FFmpeg 7.1 (via Python `imageio-ffmpeg`) | MP4 (H.264), WebM (VP9), and WebP poster encoding |
| Testing & QA | Vitest + Playwright (Chromium/Brave SwiftShader) | Provenance unit tests + headless desktop/mobile/fallback screenshots |

---

## 3. Repository Architecture

```text
elevate-starter/
├── PROJECT_MASTER.md          # Master architecture, roadmap & engineering standards
├── RESEARCH.md                # Primary-source HRERA/brochure ledger & data gaps
├── PROGRESS.md                # Chronological milestone & verification log
├── ASSET_MANIFEST.json        # SHA-256 tracked inventory & acquisition pipeline
├── docs/                      # Original ANTIGRAVITY.md brief & ASSETS.md plan
├── research/                  # Source notes & verification checklists
├── models/
│   ├── source/                # Editable Blender .blend master files
│   ├── raw/                   # Direct Y-up GLB exports from Blender
│   └── optimized/             # Draco-compressed production GLBs
├── cinematic/
│   ├── renders/               # Blender still renders & frame sequences
│   ├── sequences/             # FFmpeg MP4/WebM deliverables
│   └── storyboards/           # Camera presets & shot definitions
├── textures/                  # PBR texture maps, SVG blueprints & sky profiles
├── website/                   # React + TypeScript + R3F application source
│   ├── data/                  # Canonical project.json & TypeScript schemas
│   ├── store/                 # Zustand store + deterministic URL serializer
│   ├── scene/                 # R3F Canvas, GLB/procedural master plan, CameraRig, LightingRig
│   ├── components/            # Editorial UI, ExploreStage, BlueprintSection, WebGLFallback
│   ├── styles/                # Editorial theme (forest, limestone, champagne)
│   └── test/                  # Vitest provenance & store invariant tests
├── public/
│   ├── draco/                 # Local WASM/JS Draco decoders (zero external CDN dependency)
│   └── assets/                # Served models, textures & cinematic posters
└── pipelines/
    ├── blender/               # Headless Blender verification, generation & render scripts
    ├── assets/                # GLB optimization, FFmpeg encoding & manifest scripts
    └── qa/                    # Automated Playwright screenshot & assertion suite
```

---

## 4. Core Engineering Guardrails

1. **Zero Fabricated Architecture:** Never invent room layouts, floor-to-unit allocations (especially Towers D/E), pricing, live inventory, or unverified skyline geometry.
2. **Data Provenance First:** `website/data/project.json` is the single source of truth for tower IDs, phase numbers, OC dates, unit counts (556 total = 308 Phase I + 248 Phase II), and layout figures. Any schema change must pass `npm test`.
3. **Deterministic Scene State:** All interactive state (`tower`, `floor`, `spread`, `slotIndex`, `cameraMode`, `lightingMode`) lives in Zustand and serializes cleanly to URL query params without personal data.
4. **Accessibility & Resilience:** WebGL fallback (`?webgl=0` or missing context) and `prefers-reduced-motion: reduce` must always remain functional and verified in browser QA.
5. **No Paid Subscriptions / API Purchases:** Use open-source tools and local assets unless explicitly approved by the user.

---

## 5. Standard Commands

- `npm run dev` — Start Vite development server
- `npm run typecheck` — Run strict TypeScript check (`tsc --noEmit`)
- `npm test` — Run Vitest provenance & store tests
- `npm run build` — Typecheck and build production bundle to `dist/`
- `npm run pipeline:blender:verify` — Verify headless Blender CLI, engines, and glTF export
- `npm run pipeline:blender` — Generate `.blend`, export raw `.glb`, and render 6 Cycles architectural views
- `npm run pipeline:blender:geo` — Generate multiscale Gurugram city & Sector 59 `.blend`/`.glb` and render 7 Cycles descent reference views
- `npm run pipeline:blender:apartment` — Generate Type 3C `.blend`/`.glb` and render 4 Cycles interior views (`apt3c_01..04.png`)
- `npm run pipeline:blender:walkthrough` — Render 6 Cycles interior walkthrough, solar time-of-day, and balcony overlook frames (`wt_01..06.png`)
- `npm run pipeline:blender:cinematic` — Render 26 Cycles start/end keyframes across 13 scenes and generate Google Flow prompts & runbook (`CINEMATIC_GENERATION/`)
- `npm run pipeline:blender:themes` — Render 4 Cycles interior theme reference previews (`Modern Reserve`, `Timeless Luxury`, `Nordic Serenity`, `Midnight Residence`)
- `npm run pipeline:cinematic:ingest` — Inspect raw Google Flow MP4s against Blender keyframes, optimize H.264/WebP sequences, and build `CINEMATIC_MANIFEST.json`
- `npm run pipeline:optimize` — Compress raw GLBs with `gltf-transform` + Draco and sync to `public/assets/models/`
- `npm run pipeline:video` — Transcode renders into H.264 MP4, VP9 WebM, and WebP poster via FFmpeg
- `npm run pipeline:manifest` — Regenerate `ASSET_MANIFEST.json` with current SHA-256 digests
- `npm run qa:browser` — Run headless browser QA across desktop, mobile, and non-WebGL fallback
