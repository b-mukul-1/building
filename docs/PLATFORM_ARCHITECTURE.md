# Multi-Developer Interactive Property Platform Architecture

This codebase separates the **core interactive 3D visualization, customization, and advisory engine** from **developer-specific project datapacks**, allowing new residential developments to be onboarded through structured JSON & SQL records rather than rebuilding components.

## 1. Layered Reusable Architecture

```
+-------------------------------------------------------------------+
| Presentation Shell (Separated Customer Cinema vs Admin Console)   |
|  - Customer Flow: Geo Descent -> Disassembly -> Configurator ->   |
|    Walkthrough -> Cinematics -> Advisory/Comparison/EMI/Brochure  |
|  - Fullscreen Sales-Gallery Mode (Kiosk + Instant Manual Override)|
|  - Admin Workspace (?mode=admin): Projects / Towers / Units /     |
|    Inventory / Pricing Overrides / Assets / Leads & Appointments  |
+-------------------------------------------------------------------+
| Domain State & Persistence Layer (Zustand + Local/API Repository) |
|  - useElevateStore: tower, floor, slot, camera, disassembly, LOD  |
|  - useApartmentStore: 10-stage construction, clipping planes       |
|  - useInteriorCustomizerStore: 4 themes, 7 finish channels,        |
|    empty compare, 3D tape measure, saved configs, sharable tours  |
|  - usePlatformStore: active project pack, unit overrides, EMI,    |
|    favourites, comparison tray, leads, WhatsApp desk settings     |
+-------------------------------------------------------------------+
| Procedural Asset & Data Adapter Layer                              |
|  - platformSchema.ts: DeveloperProjectPack contract & validation   |
|  - developerAdapters.ts: Elevate adapter + White-label starter pack|
|  - themeMaterialEngine.ts: Cached procedural PBR CanvasTexture     |
|    engine applying live swatches onto named GLB material slots      |
+-------------------------------------------------------------------+
| Offline Blender & Database Pipeline                               |
|  - pipelines/blender/* -> GLB models & Cycles reference stills    |
|  - pipelines/assets/* -> Draco optimization, FFmpeg + QA ingest    |
|  - database/schema.sql & database/seed_elevate.sql                 |
+-------------------------------------------------------------------+
```

## 2. Provenance & Anti-Fabrication Contract

1. **Zero Invented Pricing or Availability:** Every residential unit starts with `availability = 'unverified_public_archive'` and `adminPriceInr = null`. The customer Comparison Table and Blueprint Detail explicitly disclose `"Not Published — Request Developer Quote"` unless a project administrator enters verified pricing/status inside the separated Admin Console.
2. **Configurable EMI Guardrail:** The EMI calculator never hardcodes official developer pricing; all price/down-payment/rate inputs are explicitly labelled user-entered scenario inputs.
3. **Honest Lead Capture:** Submitting a site visit request appends a structured lead to `leads_appointments` with status `'pending_developer_contact'`. No fake confirmed appointment slot or confirmation code is shown.
4. **Optional Official WhatsApp Desk:** If `whatsappE164` is unconfigured (`null`), the WhatsApp composer prepares a structured specification message to copy or target a user-entered recipient rather than fabricating an official number.

## 3. Onboarding a New Real Estate Project

To onboard a second developer without modifying React/Three.js scenes:
1. Run `pipelines/blender/master_builder.py` and `pipelines/blender/apartment_builder.py` against the new project's metrics JSON to export named semantic GLBs (`TW_<TOWER>_F<LEVEL>`, `Apt3C_Flooring`, `Mat_*`).
2. Populate a `DeveloperProjectPack` matching `website/platform/platformSchema.ts` (either via `database/schema.sql` API endpoint or importing JSON in the Admin Console -> Projects tab).
3. Select the newly imported project inside **Admin -> Projects & White-Label Packs** to immediately re-drive site metadata, towers, unit comparison, themes, and advisory dossiers.
