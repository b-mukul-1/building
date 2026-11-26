-- Verified Public Seed Data for Conscient x Hines Elevate, Sector 59, Gurugram
-- Strict Provenance Rule: official_flat_code and admin_price_inr remain NULL (unpublished)
-- unless explicitly entered by an authorized developer administrator.

INSERT INTO developers (id, slug, display_name, legal_entity, website_url, whatsapp_e164)
VALUES (
  'dev_conscient_hines',
  'conscient-hines',
  'Conscient x Hines',
  'Conscient Infrastructure Pvt. Ltd. & Hines',
  'https://conscient.in/elevate/',
  NULL
);

INSERT INTO projects (
  id, developer_id, slug, name, sector_locality, city, latitude, longitude,
  total_units, service_units, ews_units, site_acres,
  rera_registrations_json, architect_credits_json, provenance_disclaimer,
  master_glb_url, geo_context_url
)
VALUES (
  'proj_elevate_59',
  'dev_conscient_hines',
  'elevate-sector-59',
  'Conscient x Hines Elevate',
  'Sector 59, Golf Course Extension Corridor',
  'Gurugram',
  28.409367,
  77.10596,
  556,
  60,
  98,
  7.782,
  '["HARERA Phase I ID 307 (2018)", "HARERA Phase II ID 1395", "OC Phase I 2024-02-08", "OC Phase II 2025-05-08"]',
  '{"designArchitect":"Ricardo Bofill Taller de Arquitectura (RBTA)","executiveArchitect":"Arcop Associates Pvt. Ltd."}',
  'Public research & spatial visualization. Live pricing, official unit numbers, and availability remain NULL until supplied by the developer.',
  '/assets/models/elevate_master_detailed.glb',
  '/assets/models/elevate_city_gurugram.glb'
);

INSERT INTO towers (id, project_id, code, phase_number, top_recorded_floor, total_units, occupation_cert_date, schematic_pos_x, schematic_pos_z, stepped_setback_floor) VALUES
  ('tw_A', 'proj_elevate_59', 'A', 1, 31, 120, '2024-02-08',  34, -40, 29),
  ('tw_B', 'proj_elevate_59', 'B', 1, 33, 128, '2024-02-08',  34,  18, 31),
  ('tw_C', 'proj_elevate_59', 'C', 1, 30,  60, '2024-02-08',   0,  58, NULL),
  ('tw_D', 'proj_elevate_59', 'D', 2, 33, 128, '2025-05-08', -34,  18, 31),
  ('tw_E', 'proj_elevate_59', 'E', 2, 31, 120, '2025-05-08', -34, -40, 29);

INSERT INTO unit_layouts (id, project_id, code, name, super_sqft, carpet_sqft, balcony_sqft, rooms_json, blueprint_glb_url, provenance) VALUES
  ('lay_3A', 'proj_elevate_59', '3A', '3 BHK',             2095, 1159, 222, '[]', NULL, 'historical_brochure_and_hrera_cad'),
  ('lay_3B', 'proj_elevate_59', '3B', '3 BHK + Powder',    2295, 1274, 230, '[]', NULL, 'historical_brochure_and_hrera_cad'),
  ('lay_3C', 'proj_elevate_59', '3C', '3 BHK + Lounge',    2595, 1432, 303, '[]', '/assets/models/elevate_apartment_3c.glb', 'historical_brochure_and_hrera_cad'),
  ('lay_4',  'proj_elevate_59', '4',  '4 BHK + Utility',   3395, 1933, 412, '[]', NULL, 'historical_brochure_plate_p30');

INSERT INTO interior_themes (id, project_id, slug, name, subtitle, default_finishes_json, preview_render_url) VALUES
  ('modern_reserve',   'proj_elevate_59', 'modern-reserve',   'Modern Reserve',   'Honed travertine, smoked walnut, bouclé linen & warm brass light', '{"flooring":"marble_botticino","furnitureStyle":"modern_reserve","wallColor":"warm_ivory","cabinetry":"taupe_lacquer","countertop":"calacatta_gold","curtains":"belgian_sheer","lighting":"daylight"}', '/assets/renders/themes/theme_01_modern_reserve.png'),
  ('timeless_luxury',  'proj_elevate_59', 'timeless-luxury',  'Timeless Luxury',  'Statuario pearl marble, mahogany millwork & cognac saddle leather', '{"flooring":"statuario_pearl","furnitureStyle":"timeless_luxury","wallColor":"alabaster_silk","cabinetry":"chestnut_veneer","countertop":"emperador_cream","curtains":"champagne_silk","lighting":"evening"}', '/assets/renders/themes/theme_02_timeless_luxury.png'),
  ('nordic_serenity',  'proj_elevate_59', 'nordic-serenity',  'Nordic Serenity',  'Pale European ash plank, birch mist limewash & pale flax bouclé',  '{"flooring":"nordic_ash","furnitureStyle":"nordic_serenity","wallColor":"birch_mist","cabinetry":"pale_ash_matte","countertop":"limestone_matt","curtains":"oat_flax","lighting":"daylight"}', '/assets/renders/themes/theme_03_nordic_serenity.png'),
  ('midnight_residence','proj_elevate_59', 'midnight-residence','Midnight Residence','Cardoso charcoal slate, ebonized oak & moody architectural spots','{"flooring":"charcoal_slate","furnitureStyle":"midnight_residence","wallColor":"nocturne_mineral","cabinetry":"ebonized_oak","countertop":"nero_marquina","curtains":"charcoal_drape","lighting":"evening"}', '/assets/renders/themes/theme_04_midnight_residence.png');
