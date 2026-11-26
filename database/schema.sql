-- Elevate / Multi-Developer Real Estate Visualization Platform Schema
-- Compatible with PostgreSQL 15+ and SQLite 3.40+ (with standard ISO SQL types)

CREATE TABLE IF NOT EXISTS developers (
  id                TEXT PRIMARY KEY,
  slug              TEXT NOT NULL UNIQUE,
  display_name      TEXT NOT NULL,
  legal_entity      TEXT,
  website_url       TEXT,
  whatsapp_e164     TEXT, -- Nullable: only set when officially verified/configured by Admin
  created_at        TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS projects (
  id                      TEXT PRIMARY KEY,
  developer_id            TEXT NOT NULL REFERENCES developers(id) ON DELETE CASCADE,
  slug                    TEXT NOT NULL UNIQUE,
  name                    TEXT NOT NULL,
  sector_locality         TEXT NOT NULL,
  city                    TEXT NOT NULL,
  country                 TEXT NOT NULL DEFAULT 'India',
  latitude                REAL NOT NULL,
  longitude               REAL NOT NULL,
  total_units             INTEGER NOT NULL,
  service_units           INTEGER DEFAULT 0,
  ews_units               INTEGER DEFAULT 0,
  site_acres              REAL,
  rera_registrations_json TEXT NOT NULL, -- JSON array of official regulator IDs
  architect_credits_json  TEXT NOT NULL,
  provenance_disclaimer   TEXT NOT NULL,
  master_glb_url          TEXT NOT NULL,
  geo_context_url         TEXT NOT NULL,
  is_published            INTEGER NOT NULL DEFAULT 1,
  updated_at              TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS towers (
  id                    TEXT PRIMARY KEY,
  project_id            TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  code                  TEXT NOT NULL, -- 'A', 'B', 'C', 'D', 'E'
  phase_number          INTEGER NOT NULL,
  top_recorded_floor    INTEGER NOT NULL,
  total_units           INTEGER NOT NULL,
  occupation_cert_date  TEXT,
  schematic_pos_x       REAL NOT NULL,
  schematic_pos_z       REAL NOT NULL,
  stepped_setback_floor INTEGER,
  UNIQUE(project_id, code)
);

CREATE TABLE IF NOT EXISTS floors (
  id                TEXT PRIMARY KEY,
  tower_id          TEXT NOT NULL REFERENCES towers(id) ON DELETE CASCADE,
  level_number      INTEGER NOT NULL, -- 0 = Stilt, 1..N = Residential
  elevation_m       REAL NOT NULL,
  is_stepped_wing   INTEGER NOT NULL DEFAULT 0,
  typical_slots_json TEXT,
  UNIQUE(tower_id, level_number)
);

CREATE TABLE IF NOT EXISTS unit_layouts (
  id                TEXT PRIMARY KEY,
  project_id        TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  code              TEXT NOT NULL, -- '3A', '3B', '3C', '4'
  name              TEXT NOT NULL,
  super_sqft        REAL NOT NULL,
  carpet_sqft       REAL NOT NULL,
  balcony_sqft      REAL NOT NULL,
  rooms_json        TEXT NOT NULL, -- Shared metric coordinate & HRERA dimension table
  blueprint_glb_url TEXT,
  provenance        TEXT NOT NULL,
  UNIQUE(project_id, code)
);

CREATE TABLE IF NOT EXISTS units (
  id                 TEXT PRIMARY KEY,
  floor_id           TEXT NOT NULL REFERENCES floors(id) ON DELETE CASCADE,
  layout_id          TEXT NOT NULL REFERENCES unit_layouts(id),
  slot_index         INTEGER NOT NULL,
  wing_code          TEXT NOT NULL, -- 'SW', 'SE', 'NW', 'NE'
  official_flat_code TEXT,          -- NULL when unresolved in public records
  availability       TEXT NOT NULL DEFAULT 'unverified_public_archive'
    CHECK (availability IN ('unverified_public_archive', 'available', 'reserved', 'sold')),
  admin_price_inr    INTEGER,       -- NULL unless explicitly entered by Admin user
  price_source       TEXT NOT NULL DEFAULT 'unpublished',
  updated_by         TEXT,
  updated_at         TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(floor_id, slot_index)
);

CREATE TABLE IF NOT EXISTS interior_themes (
  id                  TEXT PRIMARY KEY,
  project_id          TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  slug                TEXT NOT NULL,
  name                TEXT NOT NULL,
  subtitle            TEXT NOT NULL,
  default_finishes_json TEXT NOT NULL,
  preview_render_url  TEXT,
  UNIQUE(project_id, slug)
);

CREATE TABLE IF NOT EXISTS saved_configurations (
  id                  TEXT PRIMARY KEY,
  project_id          TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  name                TEXT NOT NULL,
  tower_code          TEXT NOT NULL,
  floor_number        INTEGER NOT NULL,
  slot_index          INTEGER,
  theme_id            TEXT NOT NULL REFERENCES interior_themes(id),
  finishes_json       TEXT NOT NULL,
  share_token         TEXT NOT NULL UNIQUE,
  created_at          TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS leads_appointments (
  id                  TEXT PRIMARY KEY,
  project_id          TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  visitor_name        TEXT NOT NULL,
  visitor_phone       TEXT,
  visitor_email       TEXT,
  preferred_date      TEXT,
  interested_tower    TEXT,
  interested_floor    INTEGER,
  interested_layout   TEXT,
  saved_config_id     TEXT REFERENCES saved_configurations(id),
  notes               TEXT,
  channel             TEXT NOT NULL DEFAULT 'web_enquiry'
    CHECK (channel IN ('web_enquiry', 'whatsapp_composer', 'sales_gallery_kiosk')),
  status              TEXT NOT NULL DEFAULT 'pending_developer_contact'
    CHECK (status IN ('pending_developer_contact', 'contacted', 'scheduled_by_staff', 'closed')),
  created_at          TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at          TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS architectural_assets (
  id                  TEXT PRIMARY KEY,
  project_id          TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  asset_kind          TEXT NOT NULL CHECK (asset_kind IN ('glb', 'blend', 'keyframe', 'cinema_mp4', 'blueprint_json')),
  relative_path       TEXT NOT NULL UNIQUE,
  sha256_digest       TEXT,
  bytes_size          INTEGER NOT NULL DEFAULT 0,
  status              TEXT NOT NULL DEFAULT 'verified'
);
