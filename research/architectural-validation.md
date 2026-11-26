# Architectural Validation & Data Provenance Audit

> **Project:** Conscient × Hines Elevate, Sector 59, Gurugram  
> **Generated:** 2026-11-26 12:35 UTC  
> **Method:** Direct inspection of Haryana DTCP Occupation Certificates (`MTMwNw==`, `MTU0Mw==`, `MTY5NA==`), HRERA Phase I (`307`) & Phase II (`1395`) HTML filings and 19 official CAD PDF sheets (`A-01`, `A-32`–`A-45`), 35-page brochure mirror, Conscient / Elevate Homes pages, and OpenStreetMap Overpass queries.

---

## 1. Verified Regulatory Facts (DTCP / HRERA Primary Records)

- **Land & Licenses:** Approved Group Housing part-plan spans **7.782 acres (31,494.482 sqm)** within a **34.175-acre** parent license (`16 of 2008`, `28 of 2008`, `44 of 2011`); combined FAR calculation pool is **13.118 acres (53,087.023 sqm)**.
- **Sanctioned & Occupied Housing Stock:**
  - **Phase I OC (`2024-02-08`, Memo `ZP-409-Vol-II/JD(RA)/2024/4825`):** Tower A (`120` units, `S+31`), Tower B (`128` units, `S+33`), Tower C (`60` main units, `S+30`), EWS (`98` units, `S+6`), Community Building (`G+1`), Basements 1 & 2, Guard Room, Meter Room. Total Phase I main units = **308**.
  - **Phase II OC (`2025-05-08`, Memo `ZP-409-II/PA(DK)/2025/17048`):** Tower D (`128` units, `S+33`), Tower E (`120` units, `S+31`), Pedestrian Arcade (`109.463 sqm` Non-FAR), Mumty & Machine Rooms (`119.40 sqm` / `121.136 sqm`). Total Phase II main units = **248**.
  - **Commercial / Security OC (`2025-12-09`, Memo `ZP-409-II/PA(DK)/2025/46679`):** Convenient Shopping / Commercial Building + Activity (`G+1`, `443.075 sqm` achieved FAR), Security & Fire Control (`G`, `48.875 sqm`).
  - **Reconciled Project Totals:** `120 + 128 + 60 + 128 + 120 = 556` main units + `60` service units (Tower C) + `98` EWS units (`S+6`) = `714` total units (`3,096` design population).
- **Verified Stepped Massing & Vertical Datum (`A-01`, `A-38`, `A-43`):**
  - Basement 2: `-8.25 m` · Basement 1: `-4.25 m` · External Road: `±0.00 m` · Ground/Stilt: `+1.00 m` · Service Floor: `+5.65 m` · 1st Floor: `+9.00 m` · Typical Floor-to-Floor: **`3.35 m` (`3350 mm`)**.
  - Tower D reaches `+116.20 m` (33rd floor) and `+128.55 m` (top of water tank); Tower E reaches `+109.50 m` (31st floor) and `+121.85 m` (top of water tank).
  - Towers A & E step back above floor 29 (`S+29` & `S+31` wings); Towers B & D step back above floor 31 (`S+31` & `S+33` wings).
- **Newly Resolved Tower D & Tower E Typical Unit Mix (`HRERA 1395` + `A-32`, `A-40`, `A-41`):**
  - **Tower D:** `31 × 3A` + `64 × 3B` + `33 × 3C` = `128` units (`["3C", "3B", "3B", "3A"]` on floors 1–31; `["3C", "3B"]` on floors 32–33; Refuge Terraces on 17th & 25th).
  - **Tower E:** `31 × 3A` + `29 × 3B` + `60 × 3C` = `120` units (`["3B", "3C", "3C", "3A"]` on floors 1–29; `["3C", "3A"]` on floors 30–31; Refuge Terrace on 17th).
- **Construction & Facade Envelope:** `200 mm` external / `100 mm` internal AAC blocks, `1800 mm` balconies with `1200 mm` railings, `UPVC` double glazing, vertical `GRC Jaali` shaft screens, `4` passenger + `1` service/fireman lift per high-rise core (`2.5 m/s`), `1,118 ECS` parking, `5,537.929 sqm` (`17.58%`) green area, `6,993.941 sqm` (`22.207%`) ground coverage.

---

## 2. Historical Brochure Information (Indicative, Non-Contractual)

- **Room Dimensions & Areas (`3A`, `3B`, `3C`, `4`):** Brochure imperial dimensions (`p.28–p.30`) reconcile closely with HRERA `A-32`/`A-40` metric room labels for `3A`, `3B`, and `3C`, while **Type 4** room dimensions are sourced strictly from brochure plate `p.30` (marked indicative, not to scale).
- **Finishes & Amenities (`p.16–p.20`, `p.31`):** Imported marble living/dining, laminated wooden bedrooms, VRV AC, modular kitchen with hob & chimney, British-styled Social Club + Active Club with resort/lap/kids pools, squash/tennis/football, and naturally lit basement drop-offs. Note that HRERA REP-I baseline filings list conservative minimum finishes (`tiles/paint`), whereas brochure p.31 states marketed upgrades subject to Agreement for Sale.
- **Towers A/B/C Reading-Order Slots:** Brochure key plans confirm A (`["3B", "3C", "3C", "3A"]`), B (`["3A", "3B", "3B", "3C"]`), C (`["4", "4"]`), whose wing setbacks match the `A-01` stepped massing (`120`, `128`, `60` units).

---

## 3. Approximate / Demonstration Geometry

- **True-North Orientation Reconciliation:** Triangulation across HRERA `A-01`, brochure p.7 compass arrow, and OpenStreetMap Sector 59 road vectors confirms the **60 m Sector Road + 12 m Service Road (`153.76 m` frontage)** sits along the **North / North-North-West (`-Z`)** boundary, with Towers E & A flanking the North Social Club (`G+1`), Towers D & B flanking the Central Water Spine & Pool (`47.95 m` + `25.4 m`), and Tower C closing the South end of the courtyard.
- **3D Scene Coordinates & Procedural Modeling Approximations:** Current 3D tower centroids (`±34 m` E-W, `-40 / +18 / +58 m` N-S), articulated H-wing setbacks (`A-01`/`A-32`/`A-40`), `1.8 m` L-shaped balcony cantilevers, `1.2 m` glass railings, RBTA `4.55 m` portal crowns, stone-clad arcade, Social/Active clubs, water spine, sports courts, and procedural palm/canopy flora in `models/source/elevate_master_{detailed,medium,lightweight}.blend` are **demonstration geometry calibrated to HRERA CAD & brochure plates**, NOT as-built survey DWG/BIM meshes. Interior room partitions inside the tower massing remain unmodeled until Phase II interior modeling (`UNIT-3C`).
- **OpenStreetMap Context (`research/osm/sector59_context.geojson`):** Contains 156 features across Sector 59 arterials (Golf Course Extension Road, Golf Course Road, Maidawas Road, Samrat Nagbhatt Gurjar Road), with 57 generic building ways mapped; Elevate's 5 towers are unmapped in OSM.

---

## 4. Unresolved Information & Next Acquisition Targets

1. **Official Flat Unit Numbers & Handedness Map:** Exact flat IDs (e.g., unit numbering per floor/stack) for Towers A–E require the developer's signed unit allocation schedule / post-OC completion drawings.
2. **Phase I Signed 2018-10-10 Individual CAD Sheets (`Towers A, B, C`):** HRERA Project `307` contains the earlier `08.07.2017` 8-tower concept drawing (`A-H`); the final `10.10.2018` individual floor plates for Towers A, B, and C (especially Type 4 millimeter CAD sheets) were not uploaded individually on HRERA `307`.
3. **WAF-Protected Partner Documentation:** `https://www.hines.com/properties/elevate` returned `HTTP 403` to automated requests (corroborated only via web search summaries; WAF not bypassed).
4. **Site Boundary Survey & Floor-Level Panoramas (`GEO-01`, `VIEW-01`):** Surveyed WGS84 parcel polygon, Aravalli horizon elevation profile, and privacy-safe balcony panoramas remain required for final photorealistic vistas.
