# Source acquisition & cinematic asset plan — 26 November 2026

## Primary source ledger
- https://conscient.in/elevate/ — official developer gallery, amenities and project identity. Dedicated https://www.elevate.in/ was under maintenance.
- https://elevatehomes.co.in/projects-elevate/ — delivered status, 556 premium residences, 7.78 acres, architect, frontage and access.
- https://haryanarera.gov.in/view_project/project_preview_open/307 — Phase I document list, including approved site plan, demarcation and building plan set. Some direct drawing links were not renderable in the research session.
- https://haryanarera.gov.in/view_project/project_preview_open/1395 — Phase II plan index, elevations, sections and floor groups; OC uploads.
- https://haryanarera.gov.in/assistancecontrol/view_corrigendum/MTMwNw== — Phase I occupation certificate dated 8 Feb 2024, A/B/C: 120/128/60 homes; stilt to 31/33/30. EWS separately recorded.
- https://haryanarera.gov.in/assistancecontrol/view_corrigendum/MTU0Mw== — Phase II OC dated 8 May 2025, D/E: 128/120, stilt/ground to 33/31.
- https://haryanarera.gov.in/assistancecontrol/view_corrigendum/MTY5NA== — separate commercial/activity/security/fire control OC dated 9 Dec 2025.
- https://media.reratracker.com/hrera/UkVSQS1HUkctMTIwLTIwMTg%3D/1762939320917_Conscient-Hines-Elevate-Brochure.pdf — historical original-style brochure mirror, indicative and not to scale; A/B/C layouts and amenities, not final construction drawings.
- https://www.conscientelevategurgaon.com/floor-plan.html — secondary accessible unit plan images.
- https://iaad.in/portfolio-item/elevate-gurugram/ — actual experience center design references, not apartment interiors.
- https://www.youtube.com/watch?v=3Dw7wNq-Gzg — 20 July 2026 third-party walkthrough reference; request permission for reuse.
- https://www.youtube.com/watch?v=oS3yKS2LZQA — 3 Aug 2025 third-party tour reference; request permission for reuse.
- https://higgsfield.ai/blog/higgsfield-property-studio — workflow, beta status and credit estimates.

## Needed from developer
Latest as-built DWG/IFC/Revit or signed PDF floor plans and elevations; tower positions and site coordinates; actual floor/unit schedule, facade details, ceiling heights, approved room areas, orientation and handedness; landscape plan; licensed recent drone footage; approved interior photos/renders; permission to use names and marketing imagery; privacy-safe floor-level panoramas. Live inventory and pricing only with authorized feed. No security-sensitive service routes or resident-specific data in public site.

## Asset IDs and requirements
| ID | Source | Output |
|---|---|---|
| GEO-01 | Licensed geospatial tiles / site survey | City fly-in camera path; map attribution |
| SITE-01 | As-built site plan | GLB master plan with five named tower nodes |
| TW-A..E | Latest building sections and elevations | GLB per tower, named floor meshes |
| FL-A..E | Floor-specific schedule and drawings | GLB per unique floor plate + mapping JSON |
| UNIT-3A/3B/3C/4 | Verified plans | SVG and GLB per geometry, mirrored transforms only where validated |
| INT-3C | Approved reference renders | Materials, furnishings, room camera bookmarks |
| CIN-01 | Real exterior drone or approved render | 8–12s smooth aerial approach |
| CIN-02 | Matching approved facade render | 5–8s subtle exterior orbit |
| CIN-03 | Verified Type 3C room renders | Short cinematic room shots; matching start/end frames |
| VIEW-01 | Surveyed panorama | Floor-specific views or explicit illustrative fallback |

## Higgsfield prompts
1. **Exterior:** Using ONLY authorized reference photos of Conscient Hines Elevate Sector 59, reproduce its observed massing, facade rhythm, visible balconies and landscaping. Controlled slow aerial dolly, late afternoon, natural shadows, no changed buildings, no text, no added infrastructure. End at a matched Blender camera angle. Reject geometrical inconsistencies.
2. **Type 3C:** Use approved plan and room renders. Preserve room arrangement, windows, openings and furniture placements. Warm natural oak, restrained cream stone, quiet contemporary luxury. Generate a 45s preview; review every recognized room before generating. Export cinematic inserts only, not authoritative geometry. Do not claim furniture included.
3. **Living room:** Match exact Blender reference camera start/end, human eye-level glide toward balcony, no architectural deformation or camera shake, no text. If mismatch occurs use actual 3D rendering instead.
4. **Day/night:** Render in Blender/Three.js against the same measured geometry and validated surroundings; optional AI post-production only if the resulting skyline remains accurate.

Property Studio beta estimates 1,500–2,000 credits per walkthrough; test one layout first. Do not assume GLB export or account access. Use authorized assets; public visibility is not a reuse license.
