# PROGRESS.md — Studio Execution & Milestone Log

## Session 1 — 2026-11-26 (Environment Setup & Vertical Pipeline Verification)

### 1. System & Binary Audit
- **Hardware / OS:** Apple M5 (8-core GPU), 16 GB RAM, macOS `26.6.2` (`arm64`)
- **Node.js / npm:** `v24.18.0` / `11.16.0` (`/usr/local/bin/node`)
- **Git:** `2.50.1 (Apple Git-155)` (`/usr/bin/git`)
- **Python:** `3.9.6` (`/usr/bin/python3`), `3.12.15` (`~/.local/bin/python3.12` + `uv 0.12.24`), and Blender embedded `3.13.13`
- **Blender:** `5.3.0` (`/Applications/Blender.app/Contents/MacOS/Blender`, `BLENDER_EEVEE` + `CYCLES` + glTF/Draco bridge)
- **FFmpeg:** `7.1` static `macos-aarch64` build resolved via Python `imageio-ffmpeg` (`0.6.0`), since global `ffmpeg` / Homebrew are not installed on `$PATH`
- **Browser Engine:** `Brave Browser 156.1.98.63` (`/Applications/Brave Browser.app/Contents/MacOS/Brave Browser`) driven via `playwright 1.65.1`

### 2. Milestones & Checkpoints
- **Milestone 0 (`milestone-0-starter`):** Initialized local Git repo on `main` and tagged untouched starter snapshot (`4ecc046`).
- **Studio Architecture:** Organized top-level directories `research/`, `models/`, `cinematic/`, `textures/`, `website/`, `public/`, and `pipelines/`.
- **Web Stack Migration:** Installed and configured React `19.3.1`, TypeScript `7.0.2`, Vite `8.4.0`, Three.js `0.187.0`, React Three Fiber `9.8.2`, Drei `10.7.9`, GSAP `3.15.1`, Zustand `5.1.0`, Vitest `5.1.2`, `@gltf-transform/*` `4.5.1`, `draco3dgltf` `1.5.9`, and `playwright` `1.65.1`. Copied local Draco WASM decoders to `public/draco/`.
- **Blender Automation Pipeline:** Verified headless CLI execution (`pipelines/blender/verify_cli.py`), generated `models/source/elevate_master_schematic.blend` & `models/raw/elevate_master_schematic.glb` (5 towers, 163 floor nodes, `94,768` bytes) from `website/data/project.json`, and rendered `cinematic/renders/elevate_master_hero.png` (`1,395,213` bytes) via `BLENDER_EEVEE` in `1.71s`.
  - *Note on Cycles:* Headless `CYCLES` with `METAL` stalled during background execution on macOS sandbox; `BLENDER_EEVEE` executes reliably in ~1.7s and is set as the default automated render backend in `pipelines/blender/run_blender.py` and `render_turntable.py`.
- **GLB Optimization & Video Pipeline:** Compressed `elevate_master_schematic.glb` (`94,768` → `88,500` bytes, all 5 towers & 163 floor nodes intact) into `models/optimized/` and `public/assets/models/`. Generated H.264 MP4 (`332,114` bytes), VP9 WebM (`110,382` bytes), and WebP poster (`44,560` bytes) via FFmpeg `7.1`. Updated `ASSET_MANIFEST.json`.
- **Automated Testing & Visual QA:**
  - `npm run typecheck`: Passed (0 errors)
  - `npm test`: Passed (`5/5` Vitest cases covering data reconciliation, floor clamping, URL state serialization, and unresolved Phase II guardrails)
  - `npm run build`: Passed (`dist/` built cleanly)
  - `npm run qa:browser`: Passed (`5/5` Playwright checks; desktop master, exploded dusk, blueprint schematic, mobile `390×844`, reduced-motion + `?webgl=0` fallback; `0` console/page/network errors)

### 3. Next Planned Development Phases
1. **GEO-01 & Master Plan Enrichment:** Integrate attributed Gurugram Sector 59 terrain/road context and animated GSAP/R3F city-to-site fly-in transition.
2. **Tower & Apartment Interior Modules (`UNIT-3C` first):** Once verified floor plans/CAD drawings are acquired, implement animated SVG blueprints, real-time room/wall/furniture construction, 360° cutaway, eye-level walkthrough, balcony lighting/skyline study, interior material configurator, and side-by-side comparison.
