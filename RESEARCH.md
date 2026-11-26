# RESEARCH.md — Source Ledger & Verification Matrix

> **Purpose:** Consolidates verified factual records for **Conscient × Hines Elevate, Sector 59, Gurugram** from `docs/ASSETS.md` and `website/data/project.json`, while explicitly tracking every unresolved architectural and licensing gap.

---

## 1. Verified Project Summary

| Attribute | Documented Value | Provenance / Status |
|---|---|---|
| Project Name | Conscient × Hines Elevate | Official developer identity (`conscient.in/elevate/`) |
| Location | Sector 59, Gurugram, Haryana, India | `28.409367, 77.10596` (third-party approximate pin; site survey required) |
| Marketed Site Area | 7.78 acres | Elevate Homes (`elevatehomes.co.in/projects-elevate/`) |
| Total Sanctioned Residences | 556 (Phase I: 308 · Phase II: 248) | Reconciled across HRERA Phase I & II Occupation Certificates |
| Delivery Status | Delivered per Elevate Homes | Separate OCs issued for Phase I, Phase II, and Commercial/Activity block |

---

## 2. Primary Source Ledger

| Key | Source | Recorded Scope |
|---|---|---|
| `developer` | `https://conscient.in/elevate/` | Official developer gallery, amenities, project identity (dedicated `elevate.in` reported under maintenance during research) |
| `manager` | `https://elevatehomes.co.in/projects-elevate/` | Delivered status, 556 residences, 7.78 acres, frontage and access context |
| `phase1` | `https://haryanarera.gov.in/view_project/project_preview_open/307` | Phase I approved site plan, demarcation, and building plan index |
| `phase2` | `https://haryanarera.gov.in/view_project/project_preview_open/1395` | Phase II plan index, elevations, sections, floor groups, OC uploads |
| `oc1` | `https://haryanarera.gov.in/assistancecontrol/view_corrigendum/MTMwNw==` | Phase I OC (`2024-02-08`): Towers A/B/C = 120/128/60 residences; stilt to floors 31/33/30; EWS recorded separately |
| `oc2` | `https://haryanarera.gov.in/assistancecontrol/view_corrigendum/MTU0Mw==` | Phase II OC (`2025-05-08`): Towers D/E = 128/120 residences; stilt/ground to floors 33/31 |
| `commercialOC` | `https://haryanarera.gov.in/assistancecontrol/view_corrigendum/MTY5NA==` | Commercial / activity / security / fire control OC (`2025-12-09`) |
| `brochure` | `https://media.reratracker.com/hrera/..._Conscient-Hines-Elevate-Brochure.pdf` | Historical brochure mirror (indicative, not to scale); source for A/B/C typical reading-order layouts |

---

## 3. Tower & Floor Provenance Table

| Tower | Phase | OC Date | Sanctioned Units | Top Recorded Floor | Schematic Site Pos `[x, z]` | Typical Layout Slots (Reading Order Only) | Status |
|---|---|---|---|---|---|---|---|
| **A** | 1 | 2024-02-08 | 120 | 31 (+ Stilt/Ground 0) | `[22, 10]` | `["3B", "3C", "3C", "3A"]` | Brochure reading-order only; floor-specific allocation unverified |
| **B** | 1 | 2024-02-08 | 128 | 33 (+ Stilt/Ground 0) | `[0, 23]` | `["3A", "3B", "3B", "3C"]` | Brochure reading-order only; floor-specific allocation unverified |
| **C** | 1 | 2024-02-08 | 60 | 30 (+ Stilt/Ground 0) | `[-23, 1]` | `["4", "4"]` | Brochure reading-order only; floor-specific allocation unverified |
| **D** | 2 | 2025-05-08 | 128 | 33 (+ Stilt/Ground 0) | `[0, -23]` | `null` (intentionally unresolved) | Drawing groups: `ground`, `1–21`, `22–31`, `32–33`, `terrace` |
| **E** | 2 | 2025-05-08 | 120 | 31 (+ Stilt/Ground 0) | `[22, -16]` | `null` (intentionally unresolved) | Drawing groups: `ground`, `1–21`, `22–30`, `31`, `terrace` |

---

## 4. Historical Typical Area Figures (Brochure — Indicative Only)

| Layout ID | Classification | Super Area (sq ft) | Carpet Area (sq ft) | Balcony Area (sq ft) | Remainder to Super (sq ft) |
|---|---|---|---|---|---|
| `3A` | 3 BHK | 2,095 | 1,159 | 222 | 714 |
| `3B` | 3 BHK + powder | 2,295 | 1,274 | 230 | 791 |
| `3C` | 3 BHK + lounge | 2,595 | 1,432 | 303 | 860 |
| `4` | 4 BHK | 3,395 | 1,855 | 392 | 1,148 |

---

## 5. Open Gaps Requiring Verified Developer / Survey Assets

1. **As-built CAD / BIM / Signed PDFs:** DWG, IFC, Revit, or signed HRERA floor plans & elevations for Towers A–E, specifically resolving Towers D & E unit allocations (`typicalSlots: null`).
2. **Surveyed Site Coordinates & Skyline:** Survey-grade parcel boundary, Golf Course Extension Road frontage geometry, and privacy-safe floor-level balcony panoramas (`VIEW-01`).
3. **Apartment Interior Geometry (`UNIT-*`, `INT-3C`):** Verified wall dimensions, structural columns, ceiling heights, door/window swings, and orientation/handedness per tower core.
4. **Media & Brand Licensing:** Explicit developer permission for official branding, architectural photography, licensed aerial drone video (`CIN-01`), or approved exterior/interior renders (`CIN-02`, `CIN-03`).
