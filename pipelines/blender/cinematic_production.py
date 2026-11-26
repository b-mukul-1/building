"""Locked-camera 21-scene Cycles production pipeline for Conscient x Hines Elevate.

Generates and manages under `cinematic-production/`:
  keyframes/            Desktop (16:9) & Portrait (9:16) locked-camera Cycles renders
  references/           Verified local HRERA / brochure reference plates + index
  camera-data/          Full per-scene camera, sun, lighting, geometry IDs & provenance JSON
  depth-maps/           Calibrated grayscale Z/Mist depth maps & 12-class material masks
  enhancement-prompts/  Geometry-preserving AI image enhancement prompts per scene
  enhanced-images/      Target staging folder for verified hero-validated AI enhancements
  video-prompts/        Scene-to-scene camera continuity video prompts
  approved-clips/       Target staging folder for approved transition video clips

Strict phased execution:
  --phase heroes        Render ONLY the 3 hero validation frames (04, 11, 13) + all metadata/prompts/refs
  --phase preview-all   Render fast low-res previews for all 21 scenes (desktop + portrait + depth/masks)
  --phase final-all     Render high-res locked-camera renders after preview inspection & fixes
  --scenes 05,18        Optional comma-separated subset override for targeted fixes/re-renders
"""

from __future__ import annotations

import argparse
import json
import math
import shutil
import subprocess
import sys
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[2]
BLENDER_BIN = "/Applications/Blender.app/Contents/MacOS/Blender"

# If invoked directly via standard Python instead of Blender, trampoline transparently into Blender CLI
if __name__ == "__main__" and "bpy" not in sys.modules:
    try:
        import bpy  # type: ignore  # noqa: F401
    except ImportError:
        cmd = [BLENDER_BIN, "--background", "--python-exit-code", "1", "--python", str(Path(__file__).resolve()), "--", *sys.argv[1:]]
        raise SystemExit(subprocess.run(cmd, check=False).returncode)

import bpy  # type: ignore
from mathutils import Vector  # type: ignore

sys.path.insert(0, str(Path(__file__).resolve().parent))
from apartment_builder import append_outdoor_window_horizon
from common import MODELS_SOURCE_DIR
from materials import HDRI_FILES, HDRI_SRC_DIR, _load_image_cached, setup_hdri_world_and_compositor

PROD_DIR = REPO_ROOT / "cinematic-production"
KEYFRAMES_DIR = PROD_DIR / "keyframes"
REFERENCES_DIR = PROD_DIR / "references"
CAMERA_DATA_DIR = PROD_DIR / "camera-data"
DEPTH_MAPS_DIR = PROD_DIR / "depth-maps"
ENHANCEMENT_PROMPTS_DIR = PROD_DIR / "enhancement-prompts"
ENHANCED_IMAGES_DIR = PROD_DIR / "enhanced-images"
VIDEO_PROMPTS_DIR = PROD_DIR / "video-prompts"
APPROVED_CLIPS_DIR = PROD_DIR / "approved-clips"

QUALITY_PROFILES = {
    "hero_validation": {
        "desktop": (1280, 720),
        "portrait": (720, 1280),
        "samples": 18,
    },
    "preview": {
        "desktop": (640, 360),
        "portrait": (360, 640),
        "samples": 10,
    },
    "final": {
        "desktop": (1600, 900),
        "portrait": (900, 1600),
        "samples": 24,
    },
}

# Consistent afternoon / golden-hour / twilight lighting presets across the continuous narrative
LIGHTING_PRESETS = {
    "afternoon": {
        "mood": "daylight",
        "hdriFile": HDRI_FILES["daylight"],
        "sunElevationDeg": 29.0,
        "sunAzimuthDeg": 228.0,
        "sunEnergy": 4.2,
        "sunColor": [1.0, 0.94, 0.86],
        "exposure": -0.78,
        "worldStrength": 0.92,
        "interiorLampScale": 0.85,
        "windowEmission": 0.0,
    },
    "sunset": {
        "mood": "sunset",
        "hdriFile": HDRI_FILES["sunset"],
        "sunElevationDeg": 16.0,
        "sunAzimuthDeg": 238.0,
        "sunEnergy": 3.4,
        "sunColor": [1.0, 0.78, 0.56],
        "exposure": -0.65,
        "worldStrength": 0.72,
        "interiorLampScale": 1.15,
        "windowEmission": 0.55,
    },
    "twilight": {
        "mood": "twilight",
        "hdriFile": HDRI_FILES["twilight"],
        "sunElevationDeg": 7.5,
        "sunAzimuthDeg": 248.0,
        "sunEnergy": 0.45,
        "sunColor": [0.76, 0.82, 0.98],
        "exposure": -0.35,
        "worldStrength": 0.36,
        "interiorLampScale": 1.4,
        "windowEmission": 1.65,
    },
}

# 12-class categorical semantic segmentation stops for _mask.png (ShaderNodeValToRGB CONSTANT)
MATERIAL_MASK_PALETTE = [
    (0.0, (0.02, 0.02, 0.03, 1.0), "Sky / Background"),
    (1.0, (0.36, 0.34, 0.24, 1.0), "Terrain / Earth"),
    (2.0, (0.20, 0.22, 0.25, 1.0), "Asphalt / Roads"),
    (3.0, (0.20, 0.68, 0.28, 1.0), "Vegetation / Lawns / Palms"),
    (4.0, (0.10, 0.74, 0.86, 1.0), "Water / Pools / Waterfall"),
    (5.0, (0.94, 0.92, 0.88, 1.0), "Architectural Plaster / Walls / Ceilings"),
    (6.0, (0.85, 0.73, 0.48, 1.0), "Natural Stone / Travertine / Marble"),
    (7.0, (0.32, 0.56, 0.92, 1.0), "Architectural Glazing / Mirrors"),
    (8.0, (0.58, 0.32, 0.16, 1.0), "Timber / Walnut / Oak / GRC Fins"),
    (9.0, (0.76, 0.52, 0.86, 1.0), "Upholstery / Rugs / Bedding / Drapery"),
    (10.0, (0.95, 0.42, 0.30, 1.0), "Metals / Fixtures / Luminaires"),
    (11.0, (0.52, 0.54, 0.58, 1.0), "Surrounding Sector 59 / City Massing"),
]

# Verified local primary reference assets under research/rendered_pages/
REFERENCE_ASSETS = {
    "ref_brochure_p06_aerial.png": "research/rendered_pages/brochure_pdf_p06.png",
    "ref_brochure_p07_masterplan.png": "research/rendered_pages/brochure_pdf_p07.png",
    "ref_brochure_p09_water_spine.png": "research/rendered_pages/brochure_pdf_p09.png",
    "ref_brochure_p10_balcony.png": "research/rendered_pages/brochure_pdf_p10.png",
    "ref_brochure_p11_arcade.png": "research/rendered_pages/brochure_pdf_p11.png",
    "ref_brochure_p17_social_club.png": "research/rendered_pages/brochure_pdf_p17.png",
    "ref_brochure_p19_active_club.png": "research/rendered_pages/brochure_pdf_p19.png",
    "ref_brochure_p23_living_dining.png": "research/rendered_pages/brochure_pdf_p23.png",
    "ref_brochure_p24_kitchen.png": "research/rendered_pages/brochure_pdf_p24.png",
    "ref_brochure_p25_master_suite.png": "research/rendered_pages/brochure_pdf_p25.png",
    "ref_brochure_p26_master_bath.png": "research/rendered_pages/brochure_pdf_p26.png",
    "ref_brochure_p29_type3c_plan.png": "research/rendered_pages/brochure_pdf_p29.png",
    "ref_hrera_site_plan.png": "research/rendered_pages/hrera/p2_approved_site_plan_p01.png",
    "ref_hrera_tower_d_plan.png": "research/rendered_pages/hrera/p2_tower_d_1_21_p01.png",
}

PROVENANCE_VERIFIED_BASE = (
    "Verified property geometry & context: 7.782-acre parcel boundary (HRERA A-01), "
    "5 towers (E/A/D/B/C) floor counts (S+31/S+31/S+30/S+33/S+30) per DTCP OCs, "
    "Copernicus DEM GLO-90 site datum (244.0 m AMSL), OpenStreetMap Sector 59 arterials & "
    "1,568 building footprints, and Type 3C room dimensions from HRERA A-32/A-40 & Brochure p.29 "
    "(2,595 sq ft super / 1,432 sq ft carpet / 303 sq ft balcony)."
)

PROVENANCE_APPROX_EXTERIOR = (
    "Approximate / procedural demonstration elements: facade window mullions, courtyard paver tiling, "
    "landscaped foliage species placement, surrounding OSM uniform extrusions without facade photos, "
    "and Phase I Towers A/B typical wing arrangement derived from Brochure p.27 (2018 CAD pending)."
)

PROVENANCE_APPROX_INTERIOR = (
    "Approximate / procedural demonstration elements: indicative designer furniture silhouettes, "
    "fluted walnut millwork & cove lighting, stone/oak/linen surface finishes, non-structural accessories, "
    "and extrapolated exterior window horizon at +64 m floor height."
)

# All 21 Locked-Camera Scenes matching sequential transition story (coordinates in Three.js Y-up meters)
PRODUCTION_SCENES = [
    {
        "num": "01",
        "slug": "gurugram_wide_aerial",
        "title": "Gurugram Wide Aerial",
        "isHeroValidation": False,
        "heroLabel": None,
        "blendMode": "exterior_full",
        "lighting": "afternoon",
        "mistRange": (140.0, 2200.0),
        "desktop": {"eye": (-680.0, 390.0, 960.0), "target": (0.0, 32.0, -80.0), "lens": 24.0},
        "portrait": {"eye": (-590.0, 420.0, 880.0), "target": (0.0, 36.0, -40.0), "lens": 22.0},
        "geometryIds": ["City_Terrain_DEM", "City_Arterial_Roads", "City_Rapid_Metro", "City_Green_Parks", "Sector59_Buildings", "Tower_A", "Tower_B", "Tower_C", "Tower_D", "Tower_E"],
        "references": ["ref_hrera_site_plan.png", "ref_brochure_p06_aerial.png"],
        "approxSummary": PROVENANCE_APPROX_EXTERIOR,
        "transitionFrom": "Opening aerial establishing shot above Gurugram plains & Aravalli ridge.",
        "transitionTo": "02_sector59_neighbourhood (glides down Golf Course Extension Road corridor).",
        "enhancePrompt": "Photorealistic high-altitude architectural drone photography of Gurugram Sector 59 across Aravalli foothills at golden afternoon light. Strictly preserve exact Copernicus DEM terrain contours, Rapid Metro corridor ribbon, OpenStreetMap road layout, and the five-tower Conscient Hines Elevate cluster rising from its 7.782-acre parcel. Crisp natural atmospheric haze gradient, realistic Indo-Gangetic foliage textures, zero invented skyscrapers or landmarks.",
        "videoPrompt": "Slow majestic aerial drone descent moving forward from wide Gurugram city scale toward Sector 59 along Golf Course Extension Road, connecting Scene 01 seamlessly into Scene 02 under consistent afternoon sun azimuth 228 deg.",
    },
    {
        "num": "02",
        "slug": "sector59_neighbourhood",
        "title": "Sector 59 Neighbourhood",
        "isHeroValidation": False,
        "heroLabel": None,
        "blendMode": "exterior_full",
        "lighting": "afternoon",
        "mistRange": (55.0, 1250.0),
        "desktop": {"eye": (-265.0, 148.0, 415.0), "target": (0.0, 32.0, 0.0), "lens": 25.0},
        "portrait": {"eye": (-235.0, 158.0, 398.0), "target": (0.0, 38.0, 0.0), "lens": 22.0},
        "geometryIds": ["Sector59_Buildings", "Sector59_Terrain_DEM", "Sector59_Streets_Greens", "City_Rapid_Metro", "Tower_A", "Tower_B", "Tower_C", "Tower_D", "Tower_E"],
        "references": ["ref_hrera_site_plan.png", "ref_brochure_p07_masterplan.png"],
        "approxSummary": PROVENANCE_APPROX_EXTERIOR,
        "transitionFrom": "01_gurugram_wide_aerial continuous descending path.",
        "transitionTo": "03_elevate_development_approach approaching the 60m North Sector Road frontage.",
        "enhancePrompt": "Architectural aerial drone shot of Sector 59 Gurugram neighbourhood showing surrounding low-to-mid-rise urban massing and paved avenues leading toward Conscient Hines Elevate's five pale ivory stepped towers. Maintain exact OSM street widths, footprint placements, afternoon shadow cast angle, and natural warm sandstone earth palette.",
        "videoPrompt": "Smooth forward descending drone flight bridging Sector 59 neighbourhood streets into Elevate's 60m northern approach corridor.",
    },
    {
        "num": "03",
        "slug": "elevate_development_approach",
        "title": "Elevate Development Approach",
        "isHeroValidation": False,
        "heroLabel": None,
        "blendMode": "exterior_full",
        "lighting": "afternoon",
        "mistRange": (25.0, 560.0),
        "desktop": {"eye": (136.0, 58.0, -245.0), "target": (0.0, 48.0, 8.0), "lens": 24.0},
        "portrait": {"eye": (126.0, 62.0, -262.0), "target": (0.0, 52.0, 8.0), "lens": 21.0},
        "geometryIds": ["Site_Ground_And_Roads", "SocialClub_And_Arcade", "Tower_E", "Tower_A", "Tower_D", "Tower_B", "Tower_C", "Sector59_Buildings"],
        "references": ["ref_brochure_p06_aerial.png", "ref_brochure_p07_masterplan.png"],
        "approxSummary": PROVENANCE_APPROX_EXTERIOR,
        "transitionFrom": "02_sector59_neighbourhood sweeping around the 60m North Sector Road frontage.",
        "transitionTo": "04_complete_five_tower_reveal orbiting gently into the iconic 3/4 five-tower reveal.",
        "enhancePrompt": "Architectural exterior approach view along Sector 59's 60m northern road revealing Elevate's landscaped avenue, arrival rotonda plinth, Social Club pavilion, and all five RBTA/Arcop residential towers in crisp ivory limestone and clear-bronze glass balustrades. Preserve exact setback geometry, double-height travertine stilt podiums, and afternoon sun direction.",
        "videoPrompt": "Fluid orbital aerial dolly sweeping gracefully from the North Sector Road approach around Towers E and A into the iconic five-tower hero composition.",
    },
    {
        "num": "04",
        "slug": "complete_five_tower_reveal",
        "title": "Complete Five-Tower Reveal",
        "isHeroValidation": True,
        "heroLabel": "Elevate exterior aerial",
        "blendMode": "exterior_full",
        "lighting": "afternoon",
        "mistRange": (110.0, 260.0),
        "desktop": {"eye": (-154.0, 88.0, -190.0), "target": (0.0, 50.0, 4.0), "lens": 24.0},
        "portrait": {"eye": (-118.0, 88.0, -172.0), "target": (0.0, 48.0, 2.0), "lens": 24.0},
        "geometryIds": ["Tower_E", "Tower_A", "Tower_D", "Tower_B", "Tower_C", "SocialClub_And_Arcade", "WaterSpine_And_ActiveClub", "Site_Ground_And_Roads"],
        "references": ["ref_brochure_p06_aerial.png", "ref_brochure_p07_masterplan.png"],
        "approxSummary": PROVENANCE_APPROX_EXTERIOR,
        "transitionFrom": "03_elevate_development_approach continuous aerial orbit.",
        "transitionTo": "05_main_entrance descending smoothly onto the North Rotonda porte-cochere driveway.",
        "enhancePrompt": "Ultra-realistic architectural visualization photograph of Conscient Hines Elevate (Sector 59, Gurugram) five-tower development at golden afternoon sun. Strictly lock camera pose, five-tower H-wing and twin-wing massing, open RBTA rooftop portal crowns, 1.8m projecting L-balconies, double-height travertine stone plinths, central landscaped courtyard spine, and surrounding Sector 59 context. Natural ivory plaster, tempered sky-tinted glass balustrades, crisp afternoon shadows; zero added towers or ungrounded signage.",
        "videoPrompt": "Graceful descending drone arc descending from the five-tower hero overview down toward Elevate's landscaped Rotonda arrival court.",
    },
    {
        "num": "05",
        "slug": "main_entrance",
        "title": "Main Entrance",
        "isHeroValidation": False,
        "heroLabel": None,
        "blendMode": "exterior_site",
        "lighting": "afternoon",
        "mistRange": (5.0, 145.0),
        "desktop": {"eye": (-8.5, 4.2, -98.0), "target": (0.0, 8.0, -40.0), "lens": 21.0},
        "portrait": {"eye": (-6.0, 3.8, -104.0), "target": (0.0, 18.0, -35.0), "lens": 19.0},
        "geometryIds": ["Site_Ground_And_Roads", "SocialClub_And_Arcade", "Tower_E", "Tower_A", "RoyalPalm_Avenue"],
        "references": ["ref_brochure_p17_social_club.png", "ref_brochure_p07_masterplan.png"],
        "approxSummary": PROVENANCE_APPROX_EXTERIOR,
        "transitionFrom": "04_complete_five_tower_reveal arrival descent into North gateway.",
        "transitionTo": "06_central_landscaped_water_spine gliding south past the Social Club portico into the courtyard sanctuary.",
        "enhancePrompt": "Human-scale architectural arrival photograph at Conscient Hines Elevate's main circular rotonda drop-off court looking toward the travertine-clad Social Club colonnade flanked by Towers E and A. Preserve exact circular stone ring, manicured palm boulevard, bronze facade screens, and sunlit afternoon limestone reflections.",
        "videoPrompt": "Smooth vehicular-free arrival glide passing the Rotonda entrance stone court under the Social Club colonnade into the central water spine sanctuary.",
    },
    {
        "num": "06",
        "slug": "central_landscaped_water_spine",
        "title": "Central Landscaped Water Spine",
        "isHeroValidation": False,
        "heroLabel": None,
        "blendMode": "exterior_site",
        "lighting": "afternoon",
        "mistRange": (4.0, 135.0),
        "desktop": {"eye": (-4.5, 2.3, -18.5), "target": (0.0, 16.0, 56.0), "lens": 19.0},
        "portrait": {"eye": (-3.6, 2.4, -18.5), "target": (0.0, 32.0, 56.0), "lens": 18.0},
        "geometryIds": ["WaterSpine_And_ActiveClub", "Tower_C", "Tower_B", "Tower_D", "SocialClub_And_Arcade", "RoyalPalm_Avenue"],
        "references": ["ref_brochure_p09_water_spine.png", "ref_brochure_p19_active_club.png"],
        "approxSummary": PROVENANCE_APPROX_EXTERIOR,
        "transitionFrom": "05_main_entrance continuing directly down the central pedestrian axis.",
        "transitionTo": "07_tower_facade_from_ground_level panning rightward across the travertine stilt colonnade and Tower B/C elevation.",
        "enhancePrompt": "Architectural resort-style courtyard photograph along Elevate's 47.95m vehicle-free Central Water Spine looking south toward the cascading travertine waterfall weir, mosaic lap pool, Royal Palms, and symmetrical twin-wing Tower C facade. Preserve exact vertical stone piers, glass balcony proportions, walnut core spine, and natural specular water reflections.",
        "videoPrompt": "Calm low-altitude gimbal walk along the Central Water Spine edge turning toward the stone stilt colonnade and rising tower facade.",
    },
    {
        "num": "07",
        "slug": "tower_facade_from_ground_level",
        "title": "Tower Facade From Ground Level",
        "isHeroValidation": False,
        "heroLabel": None,
        "blendMode": "exterior_site",
        "lighting": "afternoon",
        "mistRange": (3.0, 140.0),
        "desktop": {"eye": (9.5, 2.2, -5.0), "target": (28.0, 34.0, 18.0), "lens": 19.0},
        "portrait": {"eye": (7.5, 2.0, -8.0), "target": (28.0, 44.0, 18.0), "lens": 17.0},
        "geometryIds": ["Tower_B", "Tower_C", "WaterSpine_And_ActiveClub", "Site_Ground_And_Roads"],
        "references": ["ref_brochure_p11_arcade.png", "ref_brochure_p06_aerial.png"],
        "approxSummary": PROVENANCE_APPROX_EXTERIOR,
        "transitionFrom": "06_central_landscaped_water_spine panning upward from courtyard paving.",
        "transitionTo": "08_selected_tower_exterior ascending smoothly to focus full Tower A elevation.",
        "enhancePrompt": "Dramatic upward ground-level architectural perspective looking across courtyard palms and double-height travertine stilt columns up the crisp grid of cantilevered L-balconies, dark bronze mullions, and fluted GRC fins of Elevate towers against deep afternoon sky. Preserve exact rhythmic floor spacing and stone ashlar joints.",
        "videoPrompt": "Continuous upward tilting drone ascent rising from courtyard level up the tower exterior to inspect Tower A's full 31-story massing.",
    },
    {
        "num": "08",
        "slug": "selected_tower_exterior",
        "title": "Selected Tower Exterior",
        "isHeroValidation": False,
        "heroLabel": None,
        "blendMode": "exterior_full",
        "lighting": "afternoon",
        "mistRange": (22.0, 260.0),
        "desktop": {"eye": (146.0, 56.0, -146.0), "target": (34.0, 52.0, -40.0), "lens": 20.0},
        "portrait": {"eye": (116.0, 52.0, -128.0), "target": (34.0, 52.0, -40.0), "lens": 18.5},
        "geometryIds": ["Tower_A", "TW_A_F00..F31", "Site_Ground_And_Roads"],
        "references": ["ref_brochure_p06_aerial.png", "ref_hrera_tower_d_plan.png"],
        "approxSummary": PROVENANCE_APPROX_EXTERIOR,
        "transitionFrom": "07_tower_facade_from_ground_level climbing into dedicated mid-air inspection orbit around Tower A.",
        "transitionTo": "09_selected_floor_perspective vertically separating floors around Tower A Level 18.",
        "enhancePrompt": "Clean architectural three-quarter elevation study isolating Tower A (Phase I, S+31) showing double-height travertine stilt podium, H-wing balcony projections, upper stepped terrace setback above Floor 29, and RBTA rooftop portal crown. Preserve exact structural proportions and afternoon lighting.",
        "videoPrompt": "Smooth focus lock around Tower A transitioning straight into architectural floor disassembly as Level 18 separates horizontally.",
    },
    {
        "num": "09",
        "slug": "selected_floor_perspective",
        "title": "Selected Floor Perspective",
        "isHeroValidation": False,
        "heroLabel": None,
        "blendMode": "exterior_disassembled",
        "lighting": "afternoon",
        "mistRange": (14.0, 220.0),
        "desktop": {"eye": (86.0, 94.0, -96.0), "target": (38.0, 68.0, -44.0), "lens": 23.0},
        "portrait": {"eye": (84.0, 98.0, -104.0), "target": (38.0, 66.0, -44.0), "lens": 20.0},
        "geometryIds": ["Tower_A", "TW_A_F18", "TW_A_F17", "TW_A_F19", "Site_Ground_And_Roads"],
        "references": ["ref_hrera_tower_d_plan.png", "ref_brochure_p29_type3c_plan.png"],
        "approxSummary": PROVENANCE_APPROX_EXTERIOR,
        "transitionFrom": "08_selected_tower_exterior as Tower A floors separate vertically and Level 18 slides forward.",
        "transitionTo": "10_extracted_apartment_architectural_model isolating the corner Type 3C wing floorplate.",
        "enhancePrompt": "High-craft architectural concept render showing Tower A Floor 18 separated vertically from adjacent floors and subtly slid outward into open daylight air for spatial inspection. Keep physical concrete slabs, ivory balconies, and tempered glass clean and faithful to real structural CAD boundaries without floating disconnected rubble.",
        "videoPrompt": "Precision architectural disassembly zoom closing into the extracted SE wing of Floor 18, fading adjacent floors into the isolated Type 3C architectural shell.",
    },
    {
        "num": "10",
        "slug": "extracted_apartment_architectural_model",
        "title": "Extracted Apartment Architectural Model",
        "isHeroValidation": False,
        "heroLabel": None,
        "blendMode": "interior_3c_shell",
        "lighting": "afternoon",
        "mistRange": (9.5, 22.0),
        "desktop": {"eye": (-9.2, 14.8, 10.2), "target": (0.2, 0.4, 0.2), "lens": 28.0},
        "portrait": {"eye": (-9.0, 15.6, 10.6), "target": (0.2, 0.4, 0.2), "lens": 24.0},
        "geometryIds": ["Apt3C_Slab", "Apt3C_Flooring", "Apt3C_Columns", "Apt3C_Walls_Ext", "Apt3C_Walls_Int", "Apt3C_Openings"],
        "references": ["ref_brochure_p29_type3c_plan.png", "ref_hrera_tower_d_plan.png"],
        "approxSummary": "Verified Type 3C metric floorplate walls, columns & openings (HRERA A-32/A-40); demonstration architectural maquette presentation over matte studio plinth.",
        "transitionFrom": "09_selected_floor_perspective zooming onto isolated Type 3C structural layout.",
        "transitionTo": "11_furnished_apartment_dollhouse locked camera match-cut populating all rooms with fittings, stone/wood finishes, and furniture.",
        "enhancePrompt": "Museum-grade architectural maquette photograph of the extracted Conscient Hines Elevate Type 3C (2,595 sq ft super) structural cutaway model with crisp white limewash partitions, 15 structural columns, marble/oak floor zoning, bronze-framed sliding doors, and L-balcony balustrade on a dark architectural studio plinth. Locked isometric camera ready for match-cut transition.",
        "videoPrompt": "Exact locked-camera architectural assembly sequence where kitchen islands, stone counters, oak cabinetry, drapes, and bespoke furniture glide smoothly into the shell (Match-Cut Scene 10 -> Scene 11).",
    },
    {
        "num": "11",
        "slug": "furnished_apartment_dollhouse",
        "title": "Fully Furnished Apartment Dollhouse",
        "isHeroValidation": True,
        "heroLabel": "Furnished apartment dollhouse",
        "blendMode": "interior_3c_dollhouse",
        "lighting": "afternoon",
        "mistRange": (9.5, 22.0),
        "desktop": {"eye": (-9.2, 14.8, 10.2), "target": (0.2, 0.4, 0.2), "lens": 28.0},
        "portrait": {"eye": (-9.0, 15.6, 10.6), "target": (0.2, 0.4, 0.2), "lens": 24.0},
        "geometryIds": ["Apt3C_Slab", "Apt3C_Flooring", "Apt3C_Columns", "Apt3C_Walls_Ext", "Apt3C_Walls_Int", "Apt3C_Openings", "Apt3C_Fittings", "Apt3C_Furniture", "Apt3C_Decor"],
        "references": ["ref_brochure_p29_type3c_plan.png", "ref_brochure_p23_living_dining.png"],
        "approxSummary": PROVENANCE_APPROX_INTERIOR,
        "transitionFrom": "10_extracted_apartment_architectural_model locked match-cut after assembly.",
        "transitionTo": "12_living_room_entry descending smoothly down through cutaway ceiling into the marble Foyer entrance.",
        "enhancePrompt": "Photorealistic luxury architectural cutaway dollhouse photograph of the furnished Elevate Type 3C residence (13'3\"x23'9\" Living & Dining, 9'5\"x8'0\" Lounge, 12'0\"x16'5\" Master Suite, 14'1\"x8'4\" Kitchen, Bedrooms 2 & 3, and 5'11\" L-balcony). Preserve exact partition walls, furniture placement, warm Botticino marble, European oak, walnut timber, and clear afternoon daylight direction without warping walls.",
        "videoPrompt": "Smooth descending crane camera diving down from the isometric dollhouse overview directly into the marble Foyer doorway as ceiling coves restore overhead.",
    },
    {
        "num": "12",
        "slug": "living_room_entry",
        "title": "Living Room Entry",
        "isHeroValidation": False,
        "heroLabel": None,
        "blendMode": "interior_3c_enclosed",
        "lighting": "afternoon",
        "mistRange": (0.8, 8.0),
        "desktop": {"eye": (-0.82, 1.54, 3.35), "target": (0.20, 1.25, -2.60), "lens": 20.0},
        "portrait": {"eye": (-0.82, 1.52, 3.45), "target": (0.18, 1.36, -2.60), "lens": 18.0},
        "geometryIds": ["Apt3C_Ceiling", "Apt3C_Walls_Int", "Apt3C_Flooring", "Apt3C_Furniture", "Apt3C_Openings", "Room:foyer", "Room:living_dining"],
        "references": ["ref_brochure_p23_living_dining.png", "ref_brochure_p29_type3c_plan.png"],
        "approxSummary": PROVENANCE_APPROX_INTERIOR,
        "transitionFrom": "11_furnished_apartment_dollhouse arriving cleanly at human eye height in Foyer.",
        "transitionTo": "13_living_and_dining_area gliding forward past the dining gallery into full living perspective.",
        "enhancePrompt": "Human eye-level architectural interior photograph taken from the Foyer threshold looking past walnut portal frames across creamy Botticino marble toward the sunlit Living & Dining gallery and floor-to-ceiling balcony glass. Keep ceiling coves, door heights, dining table alignment, and afternoon light spill strictly locked to depth map.",
        "videoPrompt": "Gentle eye-level steadicam glide moving from the Foyer doorway across the marble dining area into the open living space.",
    },
    {
        "num": "13",
        "slug": "living_and_dining_area",
        "title": "Living And Dining Area",
        "isHeroValidation": True,
        "heroLabel": "Living room interior",
        "blendMode": "interior_3c_enclosed",
        "lighting": "afternoon",
        "mistRange": (1.2, 8.8),
        "desktop": {"eye": (1.38, 1.44, 1.92), "target": (-0.15, 1.18, -4.45), "lens": 21.0},
        "portrait": {"eye": (1.45, 1.44, 2.25), "target": (-0.10, 1.38, -4.25), "lens": 18.0},
        "geometryIds": ["Apt3C_Ceiling", "Apt3C_Walls_Int", "Apt3C_Flooring", "Apt3C_Furniture", "Apt3C_Decor", "Apt3C_Openings", "Room:living_dining"],
        "references": ["ref_brochure_p23_living_dining.png", "ref_brochure_p29_type3c_plan.png"],
        "approxSummary": PROVENANCE_APPROX_INTERIOR,
        "transitionFrom": "12_living_room_entry natural walk-in continuity.",
        "transitionTo": "14_kitchen pivoting smoothly into the matte taupe and Calacatta kitchen corridor.",
        "enhancePrompt": "Architectural Digest caliber interior photograph of Elevate Type 3C Living & Dining room (13'3\" x 23'9\"): honed travertine dining table foreground, oatmeal bouclé L-sofa with sage accents, vertical fluted walnut TV feature wall grazed by recessed cove LED lighting, pleated sheer ecru linen drapes, and bronze balcony sliders looking onto Sector 59 horizon. Maintain exact geometry, camera angle, depth map, and natural afternoon daylight.",
        "videoPrompt": "Calm interior pan-and-dolly gliding beside the dining table toward the western Kitchen portal.",
    },
    {
        "num": "14",
        "slug": "kitchen",
        "title": "Kitchen",
        "isHeroValidation": False,
        "heroLabel": None,
        "blendMode": "interior_3c_enclosed",
        "lighting": "afternoon",
        "mistRange": (0.6, 6.8),
        "desktop": {"eye": (-1.90, 1.50, 3.07), "target": (-6.00, 1.25, 3.07), "lens": 19.0},
        "portrait": {"eye": (-1.82, 1.48, 3.07), "target": (-5.90, 1.32, 3.07), "lens": 18.0},
        "geometryIds": ["Apt3C_Ceiling", "Apt3C_Fittings", "Apt3C_Flooring", "Apt3C_Openings", "Room:kitchen", "Room:utility_balcony"],
        "references": ["ref_brochure_p24_kitchen.png", "ref_brochure_p29_type3c_plan.png"],
        "approxSummary": PROVENANCE_APPROX_INTERIOR,
        "transitionFrom": "13_living_and_dining_area looking west into the kitchen corridor.",
        "transitionTo": "15_lounge returning across the central living gallery into the eastern Family Lounge.",
        "enhancePrompt": "Photorealistic luxury architectural photograph inside Elevate Type 3C modular kitchen (14'1\" x 8'4\") with parallel Calacatta gold marble countertops, matte taupe upper & lower lacquer cabinetry with continuous under-cabinet warm LED grazing, brushed steel hood, refrigerator column, slate flooring, and glazed door to Utility Balcony. Strictly preserve cabinet proportions and perspective.",
        "videoPrompt": "Smooth linear slider shot peering down the dual marble kitchen counters before gliding back across to the sunlit Family Lounge.",
    },
    {
        "num": "15",
        "slug": "lounge",
        "title": "Lounge",
        "isHeroValidation": False,
        "heroLabel": None,
        "blendMode": "interior_3c_enclosed",
        "lighting": "afternoon",
        "mistRange": (0.6, 5.5),
        "desktop": {"eye": (2.55, 1.54, -2.55), "target": (4.65, 1.25, -4.35), "lens": 20.0},
        "portrait": {"eye": (2.45, 1.52, -2.45), "target": (4.65, 1.32, -4.35), "lens": 18.0},
        "geometryIds": ["Apt3C_Ceiling", "Apt3C_Furniture", "Apt3C_Openings", "Apt3C_Decor", "Room:lounge"],
        "references": ["ref_brochure_p23_living_dining.png", "ref_brochure_p29_type3c_plan.png"],
        "approxSummary": PROVENANCE_APPROX_INTERIOR,
        "transitionFrom": "14_kitchen traversing the main hall toward the east alcove.",
        "transitionTo": "16_master_bedroom transitioning quietly across to the western Master Suite.",
        "enhancePrompt": "Serene afternoon architectural photograph of Type 3C eastern Family Lounge / Study (9'5\" x 8'0\"), showcasing compact oatmeal bouclé seating, slim stone & walnut console table under corner bronze glazing, dropped gypsum ceiling cove lighting, and open sightline onto L-balcony deck seating. Preserve all wall corners and window mullions.",
        "videoPrompt": "Soft architectural turn from the corner-glazed Family Lounge pivoting west toward the Master Bedroom suite.",
    },
    {
        "num": "16",
        "slug": "master_bedroom",
        "title": "Master Bedroom",
        "isHeroValidation": False,
        "heroLabel": None,
        "blendMode": "interior_3c_enclosed",
        "lighting": "afternoon",
        "mistRange": (0.6, 6.2),
        "desktop": {"eye": (-4.95, 1.42, -1.72), "target": (-2.55, 1.14, -4.65), "lens": 20.0},
        "portrait": {"eye": (-5.05, 1.44, -1.65), "target": (-2.70, 1.28, -4.55), "lens": 18.0},
        "geometryIds": ["Apt3C_Ceiling", "Apt3C_Furniture", "Apt3C_Flooring", "Apt3C_Decor", "Apt3C_Openings", "Room:master_bedroom"],
        "references": ["ref_brochure_p25_master_suite.png", "ref_brochure_p29_type3c_plan.png"],
        "approxSummary": PROVENANCE_APPROX_INTERIOR,
        "transitionFrom": "15_lounge crossing cleanly into the western Master Wing.",
        "transitionTo": "17_additional_bedrooms showcasing Bedroom 2 before moving into Master Bath.",
        "enhancePrompt": "Architectural interior photograph of Elevate Type 3C Master Bedroom (12'0\" x 16'5\") with upholstered ivory headboard framed in walnut, sage-and-cream linen bedding, glowing warm bedside lamps, engineered European oak plank floor, dresser vanity mirror, and tall floor-to-ceiling draperies beside sunlit windows. Lock exact bed, column, and window geometry.",
        "videoPrompt": "Smooth architectural reveal drifting across the Master Suite toward the adjoining additional bedroom.",
    },
    {
        "num": "17",
        "slug": "additional_bedrooms",
        "title": "Additional Bedrooms",
        "isHeroValidation": False,
        "heroLabel": None,
        "blendMode": "interior_3c_enclosed",
        "lighting": "afternoon",
        "mistRange": (0.6, 6.5),
        "desktop": {"eye": (3.88, 1.46, -0.75), "target": (6.45, 1.18, -0.95), "lens": 21.0},
        "portrait": {"eye": (3.85, 1.46, -0.78), "target": (6.45, 1.24, -0.95), "lens": 19.0},
        "geometryIds": ["Apt3C_Ceiling", "Apt3C_Furniture", "Apt3C_Flooring", "Apt3C_Openings", "Room:bedroom_2"],
        "references": ["ref_brochure_p25_master_suite.png", "ref_brochure_p29_type3c_plan.png"],
        "approxSummary": PROVENANCE_APPROX_INTERIOR,
        "transitionFrom": "16_master_bedroom showing secondary guest bedroom comfort (Bedroom 2, 15'1\" x 11'2\").",
        "transitionTo": "18_bathroom stepping into the Master Dressing & Stone Bathroom.",
        "enhancePrompt": "Photorealistic luxury bedroom interior photograph of Elevate Type 3C Bedroom 2 (15'1\" x 11'2\") with warm European oak flooring, bespoke upholstered queen bed, walnut bedside tables, built-in wardrobe joinery, gypsum ceiling cove glow, and generous natural afternoon window illumination.",
        "videoPrompt": "Gentle lateral camera glide framing Bedroom 2 before cutting smoothly into the stone-clad Master Bathroom.",
    },
    {
        "num": "18",
        "slug": "bathroom",
        "title": "Bathroom",
        "isHeroValidation": False,
        "heroLabel": None,
        "blendMode": "interior_3c_enclosed",
        "lighting": "afternoon",
        "mistRange": (0.4, 3.5),
        "desktop": {"eye": (-4.85, 1.46, 0.45), "target": (-4.12, 1.24, -0.78), "lens": 15.0},
        "portrait": {"eye": (-4.90, 1.45, 0.55), "target": (-4.12, 1.28, -0.78), "lens": 14.0},
        "geometryIds": ["Apt3C_Ceiling", "Apt3C_Fittings", "Apt3C_Walls_Int", "Apt3C_Flooring", "Room:master_toilet"],
        "references": ["ref_brochure_p26_master_bath.png", "ref_brochure_p29_type3c_plan.png"],
        "approxSummary": PROVENANCE_APPROX_INTERIOR,
        "transitionFrom": "17_additional_bedrooms entering the Master Bath sanctuary.",
        "transitionTo": "19_balcony_entrance returning to the Living terrace sliders opening outdoors.",
        "enhancePrompt": "Spa-luxury interior photograph of Elevate Type 3C Master Bathroom (6'6\" x 9'0\") featuring a walnut floating vanity beneath Calacatta marble countertop, ceramic vessel basin, crisp backlit rectangular LED vanity mirror, brushed bronze hardware, frameless walk-in rain shower partition, and honed stone tilework.",
        "videoPrompt": "Slow refined push-in toward the backlit LED vanity mirror before transitioning outward toward the sunlit balcony threshold.",
    },
    {
        "num": "19",
        "slug": "balcony_entrance",
        "title": "Balcony Entrance",
        "isHeroValidation": False,
        "heroLabel": None,
        "blendMode": "interior_3c_enclosed",
        "lighting": "afternoon",
        "mistRange": (0.5, 45.0),
        "desktop": {"eye": (-0.25, 1.54, -3.45), "target": (0.95, 1.18, -6.20), "lens": 20.0},
        "portrait": {"eye": (-0.25, 1.52, -3.30), "target": (0.95, 1.32, -6.20), "lens": 18.0},
        "geometryIds": ["Apt3C_Openings", "Apt3C_Decor", "Apt3C_Flooring", "Room:living_dining", "Room:balcony_main"],
        "references": ["ref_brochure_p10_balcony.png", "ref_brochure_p23_living_dining.png"],
        "approxSummary": PROVENANCE_APPROX_INTERIOR,
        "transitionFrom": "18_bathroom moving toward the open North glass sliders of the Living Room.",
        "transitionTo": "20_panoramic_balcony_view stepping straight across the 1800 mm timber balcony deck into Elevate's elevated courtyard panorama.",
        "enhancePrompt": "Architectural indoor-outdoor threshold photograph looking straight through the bronze-framed sliding doors onto Elevate Type 3C's 1.8m wide timber-decked L-balcony, pleated ecru draperies, terrazzo palm planter, and clear laminated glass balustrade opening to sky & courtyard below.",
        "videoPrompt": "Fluid forward camera step passing across the bronze slider track onto the 18th-floor balcony deck overlooking Elevate's central pool courtyard.",
    },
    {
        "num": "20",
        "slug": "panoramic_balcony_view",
        "title": "Panoramic Balcony View",
        "isHeroValidation": False,
        "heroLabel": None,
        "blendMode": "exterior_full",
        "lighting": "sunset",
        "mistRange": (2.0, 380.0),
        "desktop": {"eye": (24.8, 67.95, -26.9), "target": (-6.0, 44.0, 28.0), "lens": 19.0},
        "portrait": {"eye": (24.8, 67.95, -26.9), "target": (-4.0, 46.0, 28.0), "lens": 17.5},
        "geometryIds": ["Tower_A", "TW_A_F18", "Tower_B", "Tower_C", "Tower_D", "WaterSpine_And_ActiveClub", "Sector59_Buildings"],
        "references": ["ref_brochure_p10_balcony.png", "ref_brochure_p09_water_spine.png"],
        "approxSummary": PROVENANCE_APPROX_EXTERIOR,
        "transitionFrom": "19_balcony_entrance seamless step onto Tower A Level 18 terrace.",
        "transitionTo": "21_evening_residence pulling outward across the Sector 59 dusk sky into the illuminated night hero.",
        "enhancePrompt": "Sun-washed late-afternoon elevated architectural view from Elevate Tower A 18th-floor glass balcony (+67.6m) overlooking the 47.95m turquoise Central Water Spine, Active Club lap pool, Royal Palm avenues, symmetrical Tower C twin-wing facade, and authentic Sector 59 low-rise Gurugram horizon. Keep glass balustrade reflections natural without inventing coastal or downtown skyscrapers.",
        "videoPrompt": "Sweeping elevated pull-back rising gently off the balcony rail as golden sunset deepens into blue twilight across all five illuminated Elevate towers.",
    },
    {
        "num": "21",
        "slug": "evening_residence",
        "title": "Evening Residence",
        "isHeroValidation": False,
        "heroLabel": None,
        "blendMode": "exterior_full",
        "lighting": "twilight",
        "mistRange": (35.0, 380.0),
        "desktop": {"eye": (-156.0, 74.0, -194.0), "target": (0.0, 48.0, 4.0), "lens": 24.0},
        "portrait": {"eye": (-148.0, 78.0, -208.0), "target": (0.0, 52.0, 4.0), "lens": 21.0},
        "geometryIds": ["Tower_A", "Tower_B", "Tower_C", "Tower_D", "Tower_E", "SocialClub_And_Arcade", "WaterSpine_And_ActiveClub", "Sector59_Buildings"],
        "references": ["ref_brochure_p06_aerial.png", "ref_brochure_p17_social_club.png"],
        "approxSummary": PROVENANCE_APPROX_EXTERIOR,
        "transitionFrom": "20_panoramic_balcony_view exterior pull-back into dusk establishing finale.",
        "transitionTo": "Loops gracefully or hands back to interactive 3D Dusk Exploration Mode.",
        "enhancePrompt": "Quiet luxury blue-hour architectural twilight photograph of Conscient Hines Elevate (Sector 59, Gurugram) under crisp dusk sky. Maintain exact five-tower geometry, varied warm amber lit residential window panes (realistic selective occupancy across blue-tinted dark glass), warm travertine stilt colonnade glow, shimmering courtyard pool reflections, and dark Sector 59 evening context.",
        "videoPrompt": "Slow stately twilight architectural orbit circling the softly glowing five-tower sanctuary beneath deep cobalt evening skies.",
    },
]


def _three_to_blender(pt_three: tuple[float, float, float]) -> Vector:
    x, y_up, z_three = pt_three
    return Vector((float(x), -float(z_three), float(y_up)))


def _blender_to_three(vec_bl: Vector) -> list[float]:
    return [round(float(vec_bl.x), 4), round(float(vec_bl.z), 4), round(float(-vec_bl.y), 4)]


def _sun_direction_vector(elev_deg: float, az_deg: float) -> tuple[list[float], list[float]]:
    el = math.radians(elev_deg)
    az = math.radians(az_deg)
    # Direction FROM origin TOWARD sun
    bx = math.cos(el) * math.sin(az)
    by = math.cos(el) * math.cos(az)
    bz = math.sin(el)
    bvec = Vector((bx, by, bz)).normalized()
    return [round(bvec.x, 5), round(bvec.y, 5), round(bvec.z, 5)], [
        round(bvec.x, 5),
        round(bvec.z, 5),
        round(-bvec.y, 5),
    ]


def _assign_semantic_material_indices() -> dict[str, int]:
    """Assign deterministic Pass Index (0..11) to every Blender material for _mask.png segmentation."""
    assigned: dict[str, int] = {}
    for mat in bpy.data.materials:
        name = mat.name
        n = name.lower()
        if any(k in n for k in ("contextbuilding", "citybuilding", "contextcommercial", "contexthighrise", "contextmidrise", "contextlowrise", "commercial")):
            idx = 11
        elif any(k in n for k in ("terrain", "earth", "ground", "plain", "ridge", "plinth", "dem")):
            idx = 1
        elif "asphalt" in n or "road" in n or "street" in n:
            idx = 2
        elif any(k in n for k in ("lawn", "turf", "palm", "tree", "foliage", "jacaranda", "sport", "tennis", "park", "plant", "greenbelt")):
            idx = 3
        elif any(k in n for k in ("water", "pool", "waterfall")):
            idx = 4
        elif any(k in n for k in ("travertine", "marble", "calacatta", "botticino", "bottochino", "paver", "stiltstone", "quartz", "stone")):
            idx = 6
        elif any(k in n for k in ("glass", "mirror")):
            idx = 7
        elif any(k in n for k in ("walnut", "oak", "timber", "wood", "bark", "grc")):
            idx = 8
        elif any(k in n for k in ("boucle", "linen", "velvet", "fabric", "curtain", "sheer", "rug")):
            idx = 9
        elif any(k in n for k in ("bronze", "brass", "lamp", "chrome", "porcelain", "black", "cove", "metal", "glow", "metro")):
            idx = 10
        elif any(k in n for k in ("plaster", "wall", "slab", "lacquer", "ceil")):
            idx = 5
        else:
            idx = 5
        mat.pass_index = idx
        assigned[name] = idx
    return assigned


def _setup_lighting_for_preset(scene: bpy.types.Scene, lighting_key: str, is_interior: bool) -> dict:
    cfg = LIGHTING_PRESETS[lighting_key]
    setup_hdri_world_and_compositor(
        scene,
        mood=cfg["mood"],
        sun_elev_deg=cfg["sunElevationDeg"],
        sun_az_deg=cfg["sunAzimuthDeg"],
        exposure=cfg["exposure"],
    )

    # Clear extra scene lamps created in prior scenes while keeping base interior coves cleanly tuned
    for obj in list(bpy.data.objects):
        if obj.type == "LIGHT" and obj.name.startswith("ProdLight_"):
            bpy.data.objects.remove(obj, do_unlink=True)

    # Set sun light accurately matching configured solar vector
    sun_vec_bl, sun_vec_three = _sun_direction_vector(cfg["sunElevationDeg"], cfg["sunAzimuthDeg"])
    sun_data = bpy.data.lights.new("ProdLight_Sun_Key", type="SUN")
    sun_data.energy = cfg["sunEnergy"] * (0.85 if is_interior else 1.0)
    sun_data.color = tuple(cfg["sunColor"])
    sun_data.angle = math.radians(1.6 if lighting_key == "afternoon" else 2.6)
    sun_obj = bpy.data.objects.new("ProdLight_Sun_Key", sun_data)
    sun_obj.location = Vector(sun_vec_bl) * 60.0
    sun_obj.rotation_euler = (-Vector(sun_vec_bl)).to_track_quat("-Z", "Y").to_euler()
    scene.collection.objects.link(sun_obj)

    # Scale warm interior fixtures or add twilight pool highlights cleanly
    if is_interior:
        scale = cfg["interiorLampScale"]
        fill_specs = [
            ("ProdLight_Living_Fill", (0.15, 2.75, -1.6), 210.0 * scale),
            ("ProdLight_Dining_Fill", (0.35, 2.75, 1.4), 160.0 * scale),
            ("ProdLight_Master_Fill", (-3.7, 2.72, -3.5), 145.0 * scale),
            ("ProdLight_Kitchen_Fill", (-3.6, 2.68, 3.1), 130.0 * scale),
            ("ProdLight_Lounge_Fill", (4.0, 2.68, -3.4), 125.0 * scale),
            ("ProdLight_Bed2_Fill", (4.8, 2.68, -0.5), 120.0 * scale),
            ("ProdLight_Bath_Fill", (-4.4, 2.55, 0.2), 115.0 * scale),
        ]
        for lname, pt_three, energy in fill_specs:
            ld = bpy.data.lights.new(lname, type="POINT")
            ld.energy = energy
            ld.color = (1.0, 0.90, 0.74)
            ld.shadow_soft_size = 0.6
            lo = bpy.data.objects.new(lname, ld)
            lo.location = _three_to_blender(pt_three)
            lo.visible_glossy = False
            lo.visible_transmission = False
            scene.collection.objects.link(lo)
    elif lighting_key == "twilight":
        for lname, pt_three, en in [
            ("ProdLight_Pool_Glow_1", (0.0, 3.8, 8.0), 3400.0),
            ("ProdLight_Pool_Glow_2", (0.0, 3.8, -24.0), 3000.0),
            ("ProdLight_Lobby_Glow", (0.0, 4.6, -66.0), 2600.0),
        ]:
            ld = bpy.data.lights.new(lname, type="POINT")
            ld.energy = en
            ld.color = (1.0, 0.78, 0.45)
            ld.shadow_soft_size = 2.6
            lo = bpy.data.objects.new(lname, ld)
            lo.location = _three_to_blender(pt_three)
            lo.visible_glossy = False
            lo.visible_transmission = False
            scene.collection.objects.link(lo)

    # Tune ArchGlass emission on twilight vs daylight exterior
    arch_glass = bpy.data.materials.get("Mat_ArchGlass")
    if arch_glass and arch_glass.use_nodes:
        for node in arch_glass.node_tree.nodes:
            if node.type == "BSDF_PRINCIPLED" and "Emission Strength" in node.inputs:
                node.inputs["Emission Strength"].default_value = cfg["windowEmission"]

    return {
        "preset": lighting_key,
        "mood": cfg["mood"],
        "hdriFile": cfg["hdriFile"],
        "worldStrength": cfg["worldStrength"],
        "exposure": cfg["exposure"],
        "sunElevationDeg": cfg["sunElevationDeg"],
        "sunAzimuthDeg": cfg["sunAzimuthDeg"],
        "sunEnergy": cfg["sunEnergy"],
        "sunColor": cfg["sunColor"],
        "sunDirectionBlenderZUp": sun_vec_bl,
        "sunDirectionThreeYUp": sun_vec_three,
    }


def _configure_blender53_compositor(
    scene: bpy.types.Scene,
    mist_start: float,
    mist_depth: float,
    depth_out_path: Path,
    mask_out_path: Path,
) -> None:
    """Wire Blender 5.3 Compositor for beauty output + Mist Depth PNG + 12-class Material Mask PNG."""
    scene.use_nodes = True
    vl = scene.view_layers[0]
    vl.use_pass_z = True
    vl.use_pass_mist = True
    vl.use_pass_material_index = True
    if scene.world:
        scene.world.mist_settings.use_mist = True
        scene.world.mist_settings.start = float(mist_start)
        scene.world.mist_settings.depth = float(mist_depth)
        scene.world.mist_settings.falloff = "LINEAR"

    nt = getattr(scene, "compositing_node_group", None)
    if nt is None:
        nt = bpy.data.node_groups.new("ProdCompositor", "CompositorNodeTree")
        scene.compositing_node_group = nt
    nt.nodes.clear()
    nt.interface.clear()
    nt.interface.new_socket(name="Image", in_out="OUTPUT", socket_type="NodeSocketColor")

    rl = nt.nodes.new("CompositorNodeRLayers")
    glare = nt.nodes.new("CompositorNodeGlare")
    for candidate in ("Fog Glow", "FOG_GLOW"):
        try:
            glare.inputs["Type"].default_value = candidate
            break
        except (KeyError, TypeError, ValueError):
            pass
    for candidate in ("Medium", "MEDIUM"):
        try:
            glare.inputs["Quality"].default_value = candidate
            break
        except (KeyError, TypeError, ValueError):
            pass
    if "Threshold" in glare.inputs:
        glare.inputs["Threshold"].default_value = 1.65
    if "Size" in glare.inputs:
        glare.inputs["Size"].default_value = 0.65
    if "Strength" in glare.inputs:
        glare.inputs["Strength"].default_value = 0.18

    ng_out = nt.nodes.new("NodeGroupOutput")
    nt.links.new(rl.outputs["Image"], glare.inputs["Image"])
    nt.links.new(glare.outputs["Image"], ng_out.inputs["Image"])

    # Depth Ramp: near = white (1.0), far = black (0.0) standard depth control convention
    depth_ramp = nt.nodes.new("ShaderNodeValToRGB")
    depth_ramp.color_ramp.elements[0].position = 0.0
    depth_ramp.color_ramp.elements[0].color = (1.0, 1.0, 1.0, 1.0)
    depth_ramp.color_ramp.elements[1].position = 1.0
    depth_ramp.color_ramp.elements[1].color = (0.0, 0.0, 0.0, 1.0)
    nt.links.new(rl.outputs["Mist"], depth_ramp.inputs["Factor"])

    # Categorical Segmentation Ramp over normalized Material Index / 12.0
    mr = nt.nodes.new("ShaderNodeMapRange")
    mr.clamp = True
    mr.inputs["From Min"].default_value = 0.0
    mr.inputs["From Max"].default_value = 11.5
    mr.inputs["To Min"].default_value = 0.0
    mr.inputs["To Max"].default_value = 1.0
    nt.links.new(rl.outputs["Material Index"], mr.inputs["Value"])

    mask_ramp = nt.nodes.new("ShaderNodeValToRGB")
    mask_ramp.color_ramp.interpolation = "CONSTANT"
    elems = mask_ramp.color_ramp.elements
    elems[0].position = 0.0
    elems[0].color = MATERIAL_MASK_PALETTE[0][1]
    elems[1].position = 11.0 / 11.5
    elems[1].color = MATERIAL_MASK_PALETTE[-1][1]
    for stop_val, rgba, _ in MATERIAL_MASK_PALETTE[1:-1]:
        el = elems.new((stop_val - 0.45) / 11.5)
        el.color = rgba
    nt.links.new(mr.outputs["Result"], mask_ramp.inputs["Factor"])

    # Single File Output node writing exact sibling PNGs inside depth-maps/
    DEPTH_MAPS_DIR.mkdir(parents=True, exist_ok=True)
    fo = nt.nodes.new("CompositorNodeOutputFile")
    fo.format.media_type = "IMAGE"
    fo.format.file_format = "PNG"
    fo.format.color_depth = "8"
    fo.directory = str(DEPTH_MAPS_DIR)
    fo.file_name = ""
    fo.file_output_items.clear()
    fo.file_output_items.new("RGBA", depth_out_path.stem)
    fo.file_output_items.new("RGBA", mask_out_path.stem)
    nt.links.new(depth_ramp.outputs["Color"], fo.inputs[depth_out_path.stem])
    nt.links.new(mask_ramp.outputs["Color"], fo.inputs[mask_out_path.stem])


def _append_geo_objects(include_city: bool, include_sector59: bool) -> None:
    city_blend = MODELS_SOURCE_DIR / "elevate_city_gurugram.blend"
    ctx_blend = MODELS_SOURCE_DIR / "elevate_sector59_context.blend"

    if include_city and city_blend.is_file():
        with bpy.data.libraries.load(str(city_blend), link=False) as (df, dt):
            dt.objects = [n for n in df.objects if n.startswith("City_")]
        for obj in dt.objects:
            if obj is not None and obj.name not in bpy.context.scene.collection.objects:
                bpy.context.scene.collection.objects.link(obj)

    if include_sector59 and ctx_blend.is_file():
        with bpy.data.libraries.load(str(ctx_blend), link=False) as (df, dt):
            dt.objects = [n for n in df.objects if n.startswith("Sector59_")]
        for obj in dt.objects:
            if obj is not None and obj.name not in bpy.context.scene.collection.objects:
                bpy.context.scene.collection.objects.link(obj)
        horizon = bpy.data.objects.get("Site_Terrain_Horizon")
        if horizon is not None:
            horizon.hide_render = True


def _apply_disassembled_tower_a(selected_floor: int = 18, spread: float = 0.90) -> None:
    """Replicate exact WebGL computeFloorVerticalPosition & lateral extract for Tower A inside Blender."""
    for obj in bpy.data.objects:
        if obj.name.startswith("TW_A_F"):
            suffix = obj.name.split("_F")[-1]
            try:
                lv = int(suffix)
            except ValueError:
                continue
            base_z = 0.0 if lv == 0 else 9.0 + (lv - 1) * 3.35
            lower_gap = 0.85 * spread
            feat_below = 5.8 * spread
            feat_above = 9.4 * spread
            if lv == 0:
                new_z = base_z
            elif lv < selected_floor:
                new_z = base_z + (lv - 1) * lower_gap
            elif lv == selected_floor:
                new_z = base_z + (lv - 1) * lower_gap + feat_below
            else:
                new_z = base_z + (lv - 1) * lower_gap + feat_below + feat_above

            obj.location.z = new_z
            if lv == selected_floor:
                # Slide Level 18 outward along Tower A vector (+0.65, +0.76) in Blender XY (Three XZ)
                obj.location.x = obj.location.x + 11.5 * spread
                obj.location.y = obj.location.y + 11.5 * spread


def _add_dollhouse_plinth() -> None:
    if bpy.data.objects.get("Prod_Dollhouse_Plinth"):
        return
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(0.0, 0.0, -0.32))
    plinth = bpy.context.active_object
    plinth.name = "Prod_Dollhouse_Plinth"
    plinth.scale = (26.0, 26.0, 0.36)
    mat = bpy.data.materials.new("Mat_ProdPlinthSlate")
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    if bsdf:
        bsdf.inputs["Base Color"].default_value = (0.045, 0.052, 0.062, 1.0)
        bsdf.inputs["Roughness"].default_value = 0.72
    plinth.data.materials.append(mat)


def _setup_camera(
    scene: bpy.types.Scene,
    cam_obj: bpy.types.Object,
    cam_spec: dict,
    orientation: str,
    res_xy: tuple[int, int],
) -> dict:
    eye_three = cam_spec["eye"]
    tgt_three = cam_spec["target"]
    lens_mm = float(cam_spec["lens"])

    eye_bl = _three_to_blender(eye_three)
    tgt_bl = _three_to_blender(tgt_three)

    cam_obj.location = eye_bl
    direction = (tgt_bl - eye_bl).normalized()
    quat = direction.to_track_quat("-Z", "Y")
    cam_obj.rotation_mode = "XYZ"
    euler = quat.to_euler("XYZ")
    cam_obj.rotation_euler = euler

    cam_data = cam_obj.data
    cam_data.lens = lens_mm
    cam_data.clip_start = 0.15 if abs(eye_three[0]) < 20 else 1.0
    cam_data.clip_end = 16000.0
    if orientation == "portrait":
        cam_data.sensor_fit = "VERTICAL"
        cam_data.sensor_height = 36.0
        cam_data.sensor_width = 20.25
    else:
        cam_data.sensor_fit = "HORIZONTAL"
        cam_data.sensor_width = 36.0
        cam_data.sensor_height = 20.25

    scene.render.resolution_x = res_xy[0]
    scene.render.resolution_y = res_xy[1]
    scene.render.resolution_percentage = 100

    bpy.context.view_layer.update()
    fov_x = math.degrees(cam_data.angle_x)
    fov_y = math.degrees(cam_data.angle_y)
    diag_sensor = math.hypot(cam_data.sensor_width, cam_data.sensor_height)
    fov_diag = math.degrees(2.0 * math.atan(diag_sensor / (2.0 * lens_mm)))

    return {
        "orientation": orientation,
        "resolution": list(res_xy),
        "aspectRatio": "9:16" if orientation == "portrait" else "16:9",
        "positionThreeYUp": [round(float(v), 4) for v in eye_three],
        "positionBlenderZUp": [round(eye_bl.x, 4), round(eye_bl.y, 4), round(eye_bl.z, 4)],
        "targetThreeYUp": [round(float(v), 4) for v in tgt_three],
        "targetBlenderZUp": [round(tgt_bl.x, 4), round(tgt_bl.y, 4), round(tgt_bl.z, 4)],
        "rotationEulerRad": [round(euler.x, 6), round(euler.y, 6), round(euler.z, 6)],
        "rotationEulerDeg": [round(math.degrees(euler.x), 3), round(math.degrees(euler.y), 3), round(math.degrees(euler.z), 3)],
        "quaternionWXYZ": [round(quat.w, 6), round(quat.x, 6), round(quat.y, 6), round(quat.z, 6)],
        "focalLengthMm": lens_mm,
        "sensorFit": cam_data.sensor_fit,
        "sensorSizeMm": [cam_data.sensor_width, cam_data.sensor_height],
        "fovDeg": {
            "horizontal": round(fov_x, 3),
            "vertical": round(fov_y, 3),
            "diagonal": round(fov_diag, 3),
        },
    }


def _prepare_directory_scaffolding_and_docs(lighting_info_by_key: dict) -> dict:
    for d in (
        KEYFRAMES_DIR,
        REFERENCES_DIR,
        CAMERA_DATA_DIR,
        DEPTH_MAPS_DIR,
        ENHANCEMENT_PROMPTS_DIR,
        ENHANCED_IMAGES_DIR,
        VIDEO_PROMPTS_DIR,
        APPROVED_CLIPS_DIR,
    ):
        d.mkdir(parents=True, exist_ok=True)

    # Copy verified local references cleanly into cinematic-production/references/
    ref_records = {}
    for dest_name, src_rel in REFERENCE_ASSETS.items():
        src_path = REPO_ROOT / src_rel
        dst_path = REFERENCES_DIR / dest_name
        if src_path.is_file():
            shutil.copy2(src_path, dst_path)
            ref_records[dest_name] = {
                "localPath": f"cinematic-production/references/{dest_name}",
                "sourcePath": src_rel,
                "bytes": dst_path.stat().st_size,
            }
    (REFERENCES_DIR / "REFERENCE_INDEX.json").write_text(json.dumps(ref_records, indent=2) + "\n", encoding="utf-8")

    # Stage enhanced-images/ & approved-clips/ cleanly without spending AI credits
    (ENHANCED_IMAGES_DIR / ".gitkeep").write_text("", encoding="utf-8")
    (ENHANCED_IMAGES_DIR / "README.md").write_text(
        "# Enhanced Images Staging\n\n"
        "Zero AI credits spent during pipeline build.\n"
        "1. Visually inspect the 3 hero validation renders in `../keyframes/` (`04`, `11`, `13`).\n"
        "2. Run enhancement using `../enhancement-prompts/<scene>.txt` paired with the matching base keyframe, depth map (`../depth-maps/*_depth.png`), and material mask (`../depth-maps/*_mask.png`).\n"
        "3. Save approved outputs here using exact scene slugs (`<nn>_<slug>_desktop.png` / `_portrait.png`).\n",
        encoding="utf-8",
    )
    (APPROVED_CLIPS_DIR / ".gitkeep").write_text("", encoding="utf-8")
    (APPROVED_CLIPS_DIR / "README.md").write_text(
        "# Approved Transition Clips Staging\n\n"
        "Generate clips only after hero keyframes & full scene enhancements pass geometry validation.\n"
        "Use `../video-prompts/<scene>.txt` with locked start/end frames.\n",
        encoding="utf-8",
    )
    return ref_records


def _write_scene_metadata_and_prompts(
    sc: dict,
    cam_desktop: dict,
    cam_portrait: dict,
    light_cfg: dict,
    render_files: dict,
    mat_indices: dict[str, int],
) -> Path:
    num = sc["num"]
    slug = sc["slug"]
    stem = f"{num}_{slug}"

    enh_text = (
        f"ELEVATE CINEMATIC PRODUCTION — AI ENHANCEMENT PROMPT · SCENE {num}: {sc['title'].upper()}\n"
        f"{'=' * 78}\n"
        f"Hero Validation Frame: {'YES (' + str(sc['heroLabel']) + ')' if sc['isHeroValidation'] else 'No'}\n"
        f"Locked Geometries: {', '.join(sc['geometryIds'])}\n"
        f"Desktop Ref: cinematic-production/keyframes/{stem}_desktop.png\n"
        f"Portrait Ref: cinematic-production/keyframes/{stem}_portrait.png\n"
        f"Depth Map Guidance: cinematic-production/depth-maps/{stem}_desktop_depth.png\n"
        f"Segmentation Mask: cinematic-production/depth-maps/{stem}_desktop_mask.png\n"
        f"Primary References: {', '.join(sc['references'])}\n\n"
        f"PROMPT:\n"
        f"{sc['enhancePrompt']}\n\n"
        f"STRICT ARCHITECTURAL GUARDRAILS:\n"
        f"- {PROVENANCE_VERIFIED_BASE}\n"
        f"- {sc['approxSummary']}\n"
        f"- Maintain locked perspective, camera lens ({sc['desktop']['lens']}mm desktop / {sc['portrait']['lens']}mm portrait), "
        f"sun azimuth {light_cfg['sunAzimuthDeg']} deg / elevation {light_cfg['sunElevationDeg']} deg ({light_cfg['preset']}), "
        f"and edge fidelity matching depth & segmentation maps.\n"
    )
    enh_path = ENHANCEMENT_PROMPTS_DIR / f"{stem}.txt"
    enh_path.write_text(enh_text, encoding="utf-8")

    vid_text = (
        f"ELEVATE CINEMATIC PRODUCTION — VIDEO TRANSITION PROMPT · SCENE {num}: {sc['title'].upper()}\n"
        f"{'=' * 78}\n"
        f"Incoming Continuity: {sc['transitionFrom']}\n"
        f"Outgoing Continuity: {sc['transitionTo']}\n"
        f"Sun Direction (Three Y-up): {light_cfg['sunDirectionThreeYUp']} ({light_cfg['preset']})\n\n"
        f"VIDEO MOTION PROMPT:\n"
        f"{sc['videoPrompt']}\n\n"
        f"CONSTRAINTS:\n"
        f"- Keep identical sun shadow angles, architectural proportions, glazing tint, and room boundaries across entire clip.\n"
        f"- Do not invent furniture, billboards, coastal waterlines, or unverified tower crowns.\n"
    )
    vid_path = VIDEO_PROMPTS_DIR / f"{stem}.txt"
    vid_path.write_text(vid_text, encoding="utf-8")

    payload = {
        "sceneNumber": num,
        "slug": slug,
        "title": sc["title"],
        "isHeroValidation": sc["isHeroValidation"],
        "heroLabel": sc["heroLabel"],
        "blendMode": sc["blendMode"],
        "continuity": {
            "transitionFrom": sc["transitionFrom"],
            "transitionTo": sc["transitionTo"],
        },
        "cameras": {
            "desktop": cam_desktop,
            "portrait": cam_portrait,
        },
        "lighting": light_cfg,
        "mistRangeMeters": list(sc["mistRange"]),
        "architecturalGeometryIdentifiers": sc["geometryIds"],
        "semanticMaterialSegmentationClasses": [
            {"id": int(idx), "label": label, "rgbMask": list(rgba[:3])}
            for idx, rgba, label in MATERIAL_MASK_PALETTE
        ],
        "activeMaterialPassIndicesCount": len(mat_indices),
        "references": [f"cinematic-production/references/{r}" for r in sc["references"]],
        "provenance": {
            "verifiedFacts": PROVENANCE_VERIFIED_BASE,
            "approximateElements": sc["approxSummary"],
        },
        "outputs": render_files,
        "prompts": {
            "enhancementPrompt": f"cinematic-production/enhancement-prompts/{stem}.txt",
            "videoPrompt": f"cinematic-production/video-prompts/{stem}.txt",
        },
    }
    json_path = CAMERA_DATA_DIR / f"{stem}.json"
    json_path.write_text(json.dumps(payload, indent=2) + "\n", encoding="utf-8")
    return json_path


def run_production(phase: str, only_scenes: set[str] | None, custom_samples: int | None) -> dict:
    ref_records = _prepare_directory_scaffolding_and_docs(LIGHTING_PRESETS)

    if phase == "heroes":
        render_targets = {"04", "11", "13"}
        q_key = "hero_validation"
    elif phase == "preview-all":
        render_targets = {sc["num"] for sc in PRODUCTION_SCENES}
        q_key = "preview"
    elif phase == "final-all":
        render_targets = {sc["num"] for sc in PRODUCTION_SCENES}
        q_key = "final"
    else:
        render_targets = set()
        q_key = "preview"

    if only_scenes is not None:
        render_targets = render_targets & only_scenes

    q = QUALITY_PROFILES[q_key]
    samples = custom_samples if custom_samples is not None else q["samples"]

    # Always write full metadata, prompts, and analytical camera-data for all 21 scenes,
    # rendering only the requested target scenes grouped cleanly by blendMode to avoid redundant file loads.
    scenes_by_blend: dict[str, list[dict]] = {}
    for sc in PRODUCTION_SCENES:
        scenes_by_blend.setdefault(sc["blendMode"], []).append(sc)

    index_records: dict[str, dict] = {}
    blend_map = {
        "exterior_full": MODELS_SOURCE_DIR / "elevate_master_detailed.blend",
        "exterior_site": MODELS_SOURCE_DIR / "elevate_master_detailed.blend",
        "exterior_disassembled": MODELS_SOURCE_DIR / "elevate_master_detailed.blend",
        "interior_3c_shell": MODELS_SOURCE_DIR / "elevate_apartment_3c.blend",
        "interior_3c_dollhouse": MODELS_SOURCE_DIR / "elevate_apartment_3c.blend",
        "interior_3c_enclosed": MODELS_SOURCE_DIR / "elevate_apartment_3c.blend",
    }

    for blend_mode, group_scenes in scenes_by_blend.items():
        blend_path = blend_map[blend_mode]
        bpy.ops.wm.open_mainfile(filepath=str(blend_path))
        scene = bpy.context.scene
        scene.render.engine = "CYCLES"
        scene.cycles.device = "CPU"
        scene.cycles.samples = samples
        scene.cycles.use_adaptive_sampling = True
        scene.cycles.adaptive_threshold = 0.03
        scene.cycles.use_denoising = True
        scene.cycles.max_bounces = 6
        scene.cycles.diffuse_bounces = 3
        scene.cycles.glossy_bounces = 3
        scene.cycles.transmission_bounces = 4
        scene.render.image_settings.file_format = "PNG"
        scene.render.image_settings.color_mode = "RGB"

        is_interior = blend_mode.startswith("interior_3c")
        if blend_mode == "exterior_full":
            _append_geo_objects(include_city=True, include_sector59=True)
        elif blend_mode == "exterior_site":
            _append_geo_objects(include_city=False, include_sector59=True)
        elif blend_mode == "exterior_disassembled":
            _append_geo_objects(include_city=True, include_sector59=True)
            _apply_disassembled_tower_a(selected_floor=18, spread=0.90)
        elif blend_mode == "interior_3c_shell":
            for nm in ("Apt3C_Ceiling", "Apt3C_Furniture", "Apt3C_Decor", "Apt3C_Fittings"):
                o = bpy.data.objects.get(nm)
                if o:
                    o.hide_render = True
            _add_dollhouse_plinth()
        elif blend_mode == "interior_3c_dollhouse":
            c = bpy.data.objects.get("Apt3C_Ceiling")
            if c:
                c.hide_render = True
            _add_dollhouse_plinth()
        elif blend_mode == "interior_3c_enclosed":
            c = bpy.data.objects.get("Apt3C_Ceiling")
            if c:
                c.hide_render = False
            append_outdoor_window_horizon()

        mat_indices = _assign_semantic_material_indices()
        cam = scene.camera or bpy.data.objects.new("ProdCamera", bpy.data.cameras.new("ProdCamera"))
        if cam.name not in scene.collection.objects:
            scene.collection.objects.link(cam)
        scene.camera = cam

        for sc in group_scenes:
            num = sc["num"]
            slug = sc["slug"]
            stem = f"{num}_{slug}"
            light_cfg = _setup_lighting_for_preset(scene, sc["lighting"], is_interior=blend_mode == "interior_3c_enclosed")

            rendered_outputs: dict[str, str] = {}
            cam_desktop = {}
            cam_portrait = {}

            for orientation in ("desktop", "portrait"):
                res_xy = q[orientation]
                cam_meta = _setup_camera(scene, cam, sc[orientation], orientation, res_xy)
                if orientation == "desktop":
                    cam_desktop = cam_meta
                else:
                    cam_portrait = cam_meta

                if num in render_targets:
                    kf_path = KEYFRAMES_DIR / f"{stem}_{orientation}.png"
                    depth_path = DEPTH_MAPS_DIR / f"{stem}_{orientation}_depth.png"
                    mask_path = DEPTH_MAPS_DIR / f"{stem}_{orientation}_mask.png"

                    _configure_blender53_compositor(
                        scene,
                        mist_start=sc["mistRange"][0],
                        mist_depth=sc["mistRange"][1],
                        depth_out_path=depth_path,
                        mask_out_path=mask_path,
                    )
                    scene.render.filepath = str(kf_path)
                    bpy.ops.render.render(write_still=True)
                    print(
                        f"[cinematic_production] Rendered {kf_path.relative_to(REPO_ROOT)} "
                        f"({kf_path.stat().st_size:,} B) + depth & material mask ({q_key}, {samples} spp)",
                        flush=True,
                    )
                    rendered_outputs[orientation] = {
                        "keyframe": str(kf_path.relative_to(REPO_ROOT)),
                        "bytes": kf_path.stat().st_size,
                        "depthMap": str(depth_path.relative_to(REPO_ROOT)),
                        "materialMask": str(mask_path.relative_to(REPO_ROOT)),
                    }
                else:
                    rendered_outputs[orientation] = {
                        "keyframePending": f"cinematic-production/keyframes/{stem}_{orientation}.png",
                        "depthMapPending": f"cinematic-production/depth-maps/{stem}_{orientation}_depth.png",
                        "materialMaskPending": f"cinematic-production/depth-maps/{stem}_{orientation}_mask.png",
                    }

            json_path = _write_scene_metadata_and_prompts(
                sc, cam_desktop, cam_portrait, light_cfg, rendered_outputs, mat_indices
            )
            index_records[num] = {
                "sceneNumber": num,
                "slug": slug,
                "title": sc["title"],
                "isHeroValidation": sc["isHeroValidation"],
                "rendered": num in render_targets,
                "quality": q_key if num in render_targets else "pending",
                "cameraData": str(json_path.relative_to(REPO_ROOT)),
                "outputs": rendered_outputs,
            }

    ordered_scenes = [index_records[f"{i:02d}"] for i in range(1, 22)]
    summary = {
        "schemaVersion": "1.0.0",
        "phase": phase,
        "qualityProfile": q_key,
        "samplesPerPixel": samples,
        "aiCreditsSpent": 0,
        "totalScenesPrepared": len(ordered_scenes),
        "totalScenesRenderedThisRun": len(render_targets),
        "heroValidationScenes": ["04", "11", "13"],
        "referencesCopied": len(ref_records),
        "scenes": ordered_scenes,
    }
    (PROD_DIR / "PRODUCTION_INDEX.json").write_text(json.dumps(summary, indent=2) + "\n", encoding="utf-8")
    print("[cinematic_production] Summary:", json.dumps({k: v for k, v in summary.items() if k != "scenes"}, indent=2))
    return summary


def main() -> None:
    argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else sys.argv[1:]
    parser = argparse.ArgumentParser(description="Elevate 21-Scene Locked-Camera Production Pipeline")
    parser.add_argument(
        "--phase",
        choices=("heroes", "preview-all", "final-all", "metadata-only"),
        default="heroes",
        help="Execution stage: heroes (3 hero scenes first), preview-all (21 low-res), final-all (21 high-res)",
    )
    parser.add_argument("--scenes", default="", help="Optional comma-separated scene numbers e.g. 04,11,13")
    parser.add_argument("--samples", type=int, default=None, help="Optional Cycles sample override")
    args = parser.parse_args(argv)
    only = {s.strip().zfill(2) for s in args.scenes.split(",") if s.strip()} if args.scenes else None
    run_production(args.phase, only, args.samples)


if __name__ == "__main__":
    main()
