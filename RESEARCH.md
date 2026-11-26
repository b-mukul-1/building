# RESEARCH.md — Conscient × Hines Elevate Primary Research Ledger

> **Updated:** 2026-11-26 · Full architectural audit in [architectural-validation.md](file:///Users/mukulbhardwaj/Downloads/elevate-starter/research/architectural-validation.md)

## Structured Data Deliverables
- [project.json](file:///Users/mukulbhardwaj/Downloads/elevate-starter/research/data/project.json) — Master project schema, true-north orientation, OC dates, licenses, architects, and tower summary
- [towers.json](file:///Users/mukulbhardwaj/Downloads/elevate-starter/research/data/towers.json) — Floor-by-floor schedules (`A`–`E` + `EWS`, `Community`, `Commercial`), vertical datum (`-8.25 m` to `+128.55 m`), FAR/ground coverage, stepped crowns, and facade/lift specifications
- [apartment-layouts.json](file:///Users/mukulbhardwaj/Downloads/elevate-starter/research/data/apartment-layouts.json) — Type `3A`, `3B`, `3C`, `4` areas + room-by-room dimensions reconciled across brochure plates (`p.28–p.30`) and HRERA CAD sheets (`A-32`, `A-40`)
- [amenities.json](file:///Users/mukulbhardwaj/Downloads/elevate-starter/research/data/amenities.json) — All 20 master plan features, parking (`1,118 ECS`), green area (`17.58%`), `4-Star GRIHA`, and clubhouse program
- [sources.json](file:///Users/mukulbhardwaj/Downloads/elevate-starter/research/data/sources.json) — Complete HTTP audit, SHA-256 checksums, HRERA document links, and commercial rights restrictions
- [sector59_context.geojson](file:///Users/mukulbhardwaj/Downloads/elevate-starter/research/osm/sector59_context.geojson) — OpenStreetMap Overpass Sector 59 arterials & local context (`© OpenStreetMap contributors`, ODbL)
- [architectural-validation.md](file:///Users/mukulbhardwaj/Downloads/elevate-starter/research/architectural-validation.md) — Explicit classification of **Verified Facts**, **Historical Brochure Data**, **Approximate/Demonstration Geometry**, and **Unresolved Information**

---

## Key Verified Summary

| Tower | Phase | OC Date | Units | Configuration | Ground Coverage (`sqm`) | Sanctioned FAR (`sqm`) | Typical / Upper Slots |
|---|---|---|---|---|---|---|---|
| **A** | 1 | 2024-02-08 | 120 | S+31 (`S+29`/`S+31`) | 967.088 | 19,090.73 | `3B, 3C, 3C, 3A` (1–29) · `3C, 3A` (30–31) |
| **B** | 1 | 2024-02-08 | 128 | S+33 (`S+31`/`S+33`) | 973.863 | 19,905.402 | `3A, 3B, 3B, 3C` (1–31) · `3B, 3C` (32–33) |
| **C** | 1 | 2024-02-08 | 60 (+60 svc) | S+30 | 744.387 | 12,796.72 | `4, 4` (1–30) |
| **D** | 2 | 2025-05-08 | 128 | S+33 (`S+31`/`S+33`) | 973.863 | 19,905.402 | `3C, 3B, 3B, 3A` (1–31) · `3C, 3B` (32–33) |
| **E** | 2 | 2025-05-08 | 120 | S+31 (`S+29`/`S+31`) | 967.088 | 19,090.73 | `3B, 3C, 3C, 3A` (1–29) · `3C, 3A` (30–31) |
| **EWS** | 1 | 2024-02-08 | 98 | S+6 | 489.064 | 2,642.119 | Social Housing block |

## Open Gaps (No Unverified Fabrication)
1. Official per-floor flat numbers / stack unit IDs across Towers A–E remain unresolved pending developer unit allocation schedules.
2. Signed `10.10.2018` individual CAD plates for Phase I Towers A, B, and C (notably Type 4 millimeter dimensions) were not uploaded individually on HRERA `307`.
3. `https://www.hines.com/properties/elevate` returned `HTTP 403` (WAF-protected; not bypassed).
4. Surveyed WGS84 parcel polygon and privacy-safe floor-level balcony panoramas (`VIEW-01`) remain pending.
