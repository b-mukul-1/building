# ELEVATE — Locked-Camera Production & Hero Validation Report

**Generated:** 2026-11-26  
**Pipeline Script:** [cinematic_production.py](../pipelines/blender/cinematic_production.py)  
**AI Credits Spent:** `$0` (`enhanced-images/` and `approved-clips/` staged with documentation & `.gitkeep` only)

---

## 1. Executive Summary

All **21 locked-camera architectural scenes** across **Desktop (`1600×900`, 16:9)** and **Portrait (`900×1600`, 9:16)** passed multi-stage validation (Hero Check -> Low-Res Preview Audit -> High-Res Final Cycles Production at `24` denoised CPU samples):

- **Keyframes (`cinematic-production/keyframes/`):** `42` PNG renders (`1600×900` & `900×1600`)
- **Depth & Material Maps (`cinematic-production/depth-maps/`):** `84` PNGs (`42` calibrated grayscale Mist depth maps + `42` 12-class semantic material segmentation masks)
- **Camera & Lighting Metadata (`cinematic-production/camera-data/`):** `21` JSON specs (`positionThreeYUp`, `positionBlenderZUp`, `target`, `rotationEulerDeg`, `quaternionWXYZ`, `focalLengthMm`, `fovDeg`, `architecturalGeometryIdentifiers`, `lighting`, `sunDirection`, `provenance`)
- **Prompt Packs:** `21` enhancement prompts (`cinematic-production/enhancement-prompts/`) + `21` continuity video prompts (`cinematic-production/video-prompts/`)
- **Verified References (`cinematic-production/references/`):** `14` verified HRERA / official brochure PNGs + [REFERENCE_INDEX.json](./references/REFERENCE_INDEX.json)

---

## 2. Hero Validation Pass (Stage 1)

Three representative hero keyframes (`04`, `11`, `13`) were rendered first at final resolution (`1600×900` / `900×1600`) to validate coordinate alignment (`Three Y-up` <-> `Blender Z-up`), depth normalization, and Blender 5.3.0 compositor Material Index masks:

| Scene | Hero Subject | Initial Finding & Fix Applied |
| :--- | :--- | :--- |
| `04` | Complete five-tower reveal | Initial desktop `24mm` view clipped top RBTA crowns -> pulled back to `(-156, 74, -194)` targeting `(0, 48, 4)` to frame stilt bases through rooftop crowns with full sky headroom. |
| `11` | Furnished apartment dollhouse | Adjusted steepness & `mistRange` `(9.5, 22.0)`, mapped studio plinth `Mat_Plinth` cleanly into semantic material pass indices, and verified cutaway wall/furniture alignment. |
| `13` | Living and dining area | Tightened `mistRange` `(1.2, 8.8)` for full foreground-to-balcony grayscale depth contrast and corrected `fovDeg.diagonal` trigonometric calculation. |

---

## 3. All-21 Low-Res Preview Audit & Fixes (Stage 2 -> Stage 3)

Every Desktop & Portrait preview (`42` total at `640×360` / `360×640`, `10 spp`) was visually inspected before launching `--phase final-all`. Ten camera/composition defects caught in preview were resolved and re-verified at low-res:

1. **`03_elevate_development_approach`:** Pulled back (`24mm` desktop / `21mm` portrait) so rooftop crowns on Towers A & E retain sky margin.
2. **`06_central_landscaped_water_spine` (Portrait):** Camera at `z=-26.0` was partially occluded on the right (`65%`) by a Social Club travertine pier -> moved into the open water spine promenade (`z=-18.5`).
3. **`07_tower_facade_from_ground_level`:** Original spot sat underneath Tower B's overhanging stilt ceiling (`19.0, 2.2, 2.5`) -> stepped out onto the central lawn axis (`9.5, 2.2, -5.0`).
4. **`08_selected_tower_exterior`:** Widened & pulled back desktop camera (`146.0, 56.0, -146.0`, `20mm`) so Tower A's full height (`S+31` + RBTA pergola) fits cleanly inside 16:9.
5. **`09_selected_floor_perspective`:** Pulled back (`86.0, 94.0, -96.0`, `23mm`) for balanced exploded Floor 18 slab legibility.
6. **`12_living_room_entry`:** Stepped forward past Foyer entry door jamb (`z=3.35`) to eliminate right-edge wooden frame crop while calibrating `mistRange (0.8, 8.0)`.
7. **`14`, `15`, `16` (Kitchen, Lounge, Master Bedroom):** Tightened room-scale `mistRange` (`0.6–6.8m`, `0.6–5.5m`, `0.6–6.2m`) for crisp depth maps.
8. **`17_additional_bedrooms` (`Bedroom 2`):** Initial framing clipped the built-in wardrobe (`[3.75, 0.91]`) -> aligned camera strictly to `(3.88, 1.46, -0.75) -> (6.45, 1.18, -0.95)` facing the upholstered bed & exterior sunlit window.
9. **`18_bathroom` (`Master Toilet`):** Original camera was blocked (`~70%`) by the inward bathroom door slab (`[-3.57, 1.60]`) -> relocated into the open shower bay (`-4.85, 1.46, 0.45`) aiming across the vessel sink & backlit mirror with `15mm` lens and `(0.4, 3.5)` depth range.
10. **`20_panoramic_balcony_view`:** Original position stepped off the outer Floor 18 balcony slab (`z=-24.8` vs `TW_A_F18` South boundary `-25.7`) -> anchored camera ON Tower A Floor 18 balcony deck (`24.8, 67.95, -26.9`) looking across the glass balustrade toward the central pool & evening towers.
11. **`21_evening_residence`:** Matched Scene `04` composition under twilight dusk (`exposure -0.42`, interior window glow) so all crowns remain unclipped.

---

## 4. Verified Data vs. Approximate Boundaries

- **Verified Property & Geo Data:** 7.782-acre parcel boundary (`HRERA A-01`), 5 towers (`E/A/D/B/C`) floor counts (`S+31`, `S+31`, `S+30`, `S+33`, `S+30`) per DTCP Occupation Certificates, Copernicus DEM GLO-90 elevation (`244.0 m AMSL`), OpenStreetMap Sector 59 road corridors & `1,568` building footprints, and Type 3C room dimensions (`HRERA A-32/A-40` & Brochure p.29: `2,595 sq ft` super / `1,432 sq ft` carpet / `303 sq ft` balcony).
- **Approximate / Procedural Elements:** Representative designer furniture silhouettes, interior stone/walnut/linen textures, generic exterior window reflections/sky horizons, surrounding building extrusion heights without published height tags, and evening interior window emission masks.

---

## 5. Next Stage (Before Any AI Spend)

1. Review the high-res renders in `keyframes/` alongside paired depth/material masks in `depth-maps/` and verified photos in `references/`.
2. Optionally enhance hero scenes (`04`, `11`, `13`) via `enhancement-prompts/` into `enhanced-images/` with explicit geometry/depth locking before scaling to remaining scenes or generating clips in `approved-clips/`.
