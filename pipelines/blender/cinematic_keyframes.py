"""Automated 13-scene Blender Cycles start/end keyframe & Google Flow prompt pipeline.

Reuses the verified procedural Blender .blend models:
  - elevate_city_gurugram.blend + elevate_sector59_context.blend + elevate_master_detailed.blend
  - elevate_apartment_3c.blend (with ceiling restored for enclosed eye-level interior sequences)

Generates under CINEMATIC_GENERATION/:
  - keyframes/<nn>_<slug>_start.png & _end.png (26 Cycles CPU denoised stills)
  - prompts/<nn>_<slug>.txt
  - raw_clips/.gitkeep
  - cinematic_prompts.json
  - GOOGLE_FLOW_RUNBOOK.md
"""

from __future__ import annotations

import argparse
import json
import math
import sys
from pathlib import Path

import bpy
from mathutils import Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
from common import MODELS_SOURCE_DIR, REPO_ROOT
from apartment_builder import append_outdoor_window_horizon
from materials import setup_hdri_world_and_compositor

CINEMATIC_GEN_DIR = REPO_ROOT / "CINEMATIC_GENERATION"
KEYFRAMES_DIR = CINEMATIC_GEN_DIR / "keyframes"
PROMPTS_DIR = CINEMATIC_GEN_DIR / "prompts"
RAW_CLIPS_DIR = CINEMATIC_GEN_DIR / "raw_clips"


def _three_to_blender(pt_three: tuple[float, float, float]) -> Vector:
    x, y_up, z_three = pt_three
    return Vector((float(x), -float(z_three), float(y_up)))


def _aim_camera(
    cam_obj: bpy.types.Object,
    eye_three: tuple[float, float, float],
    target_three: tuple[float, float, float],
    lens_mm: float,
) -> None:
    eye = _three_to_blender(eye_three)
    tgt = _three_to_blender(target_three)
    cam_obj.location = eye
    cam_obj.rotation_euler = (tgt - eye).to_track_quat("-Z", "Y").to_euler()
    cam_obj.data.lens = float(lens_mm)


def _configure_render(samples: int) -> bpy.types.Object:
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = samples
    scene.cycles.use_adaptive_sampling = True
    scene.cycles.adaptive_threshold = 0.025
    scene.cycles.use_denoising = True
    scene.cycles.max_bounces = 6
    scene.cycles.diffuse_bounces = 3
    scene.cycles.glossy_bounces = 3
    scene.render.resolution_x = 1280
    scene.render.resolution_y = 720
    scene.render.image_settings.file_format = "PNG"
    scene.view_settings.view_transform = "AgX"

    cam_obj = scene.camera
    if cam_obj is None:
        cam_data = bpy.data.cameras.new("Cine_Cam")
        cam_obj = bpy.data.objects.new("Cine_Cam", cam_data)
        scene.collection.objects.link(cam_obj)
        scene.camera = cam_obj
    cam_obj.data.clip_start = 0.08
    cam_obj.data.clip_end = 15000.0
    return cam_obj


def _setup_lighting(mood: str, is_interior: bool = False) -> None:
    scene = bpy.context.scene
    for obj in list(scene.objects):
        if obj.type == "LIGHT":
            bpy.data.objects.remove(obj, do_unlink=True)

    world = bpy.data.worlds.new(f"CineSky_{mood}")
    scene.world = world
    if not world.use_nodes:
        world.use_nodes = True
    nt = world.node_tree
    nt.nodes.clear()
    bg = nt.nodes.new("ShaderNodeBackground")
    out = nt.nodes.new("ShaderNodeOutputWorld")

    presets = {
        "morning": (0.28, 22.0, 108.0, 2.7, (1.0, 0.90, 0.76), -0.82, 0.55),
        "afternoon": (0.34, 48.0, 192.0, 3.1, (1.0, 0.96, 0.90), -0.90, 0.45),
        "sunset": (0.22, 9.5, 256.0, 3.3, (1.0, 0.68, 0.42), -0.50, 0.95),
        "twilight": (0.10, 2.5, 255.0, 0.6, (0.55, 0.68, 0.95), -0.35, 1.25),
    }
    _, elev, az, sun_e, sun_c, exp, int_mult = presets.get(mood, presets["afternoon"])
    setup_hdri_world_and_compositor(scene, mood=mood, sun_elev_deg=elev, sun_az_deg=az, exposure=exp)

    arch_glass = bpy.data.materials.get("Mat_ArchGlass")
    if arch_glass and arch_glass.use_nodes:
        bsdf = next((n for n in arch_glass.node_tree.nodes if n.type == "BSDF_PRINCIPLED"), None)
        if bsdf and "Emission Strength" in bsdf.inputs:
            # Preserve per-bay organic window mask (42% warm lit rooms vs 58% dark sapphire reflections)
            bsdf.inputs["Emission Strength"].default_value = 1.65 if mood == "twilight" else 0.08

    sun_data = bpy.data.lights.new("Cine_Sun", type="SUN")
    sun_data.energy = sun_e
    sun_data.color = sun_c
    sun_data.angle = math.radians(2.0)
    sun_obj = bpy.data.objects.new("Cine_Sun", sun_data)
    scene.collection.objects.link(sun_obj)
    az_r = math.radians(az)
    el_r = math.radians(max(4.0, elev))
    svec = Vector((math.sin(az_r) * math.cos(el_r), math.cos(az_r) * math.cos(el_r), math.sin(el_r)))
    sun_obj.rotation_euler = (-svec).to_track_quat("-Z", "Y").to_euler()

    if is_interior:
        fill_specs = [
            ("Cine_Foyer", (-0.9, 2.65, 4.0), 110.0 * int_mult),
            ("Cine_Living", (0.5, 2.75, -2.5), 160.0 * int_mult),
            ("Cine_Dining", (0.45, 2.55, 0.3), 180.0 * int_mult),
            ("Cine_Kitchen", (-3.8, 2.70, 3.05), 145.0 * int_mult),
            ("Cine_Master", (-3.8, 2.65, -3.6), 140.0 * int_mult),
            ("Cine_Lounge", (4.0, 2.65, -3.3), 130.0 * int_mult),
        ]
        for lname, tloc, en in fill_specs:
            ld = bpy.data.lights.new(lname, type="POINT")
            ld.energy = en
            ld.color = (1.0, 0.88, 0.70)
            ld.shadow_soft_size = 0.55
            lo = bpy.data.objects.new(lname, ld)
            lo.location = _three_to_blender(tloc)
            # Prevent spherical point-light fill proxy orbs from reflecting in sliding window glass
            lo.visible_glossy = False
            lo.visible_transmission = False
            scene.collection.objects.link(lo)
    elif mood == "twilight":
        for lname, tloc, en in [
            ("Cine_Pool_Glow_1", (0.0, 3.5, 8.0), 3200.0),
            ("Cine_Pool_Glow_2", (0.0, 3.5, -24.0), 2800.0),
            ("Cine_Lobby_Glow", (0.0, 4.5, -66.0), 2400.0),
        ]:
            ld = bpy.data.lights.new(lname, type="POINT")
            ld.energy = en
            ld.color = (1.0, 0.78, 0.45)
            ld.shadow_soft_size = 2.5
            lo = bpy.data.objects.new(lname, ld)
            lo.location = _three_to_blender(tloc)
            # Prevent spherical point-light fill proxy orbs from reflecting in sliding window glass
            lo.visible_glossy = False
            lo.visible_transmission = False
            scene.collection.objects.link(lo)


def _append_geo_context(include_city: bool, include_sector59: bool) -> None:
    city_blend = MODELS_SOURCE_DIR / "elevate_city_gurugram.blend"
    ctx_blend = MODELS_SOURCE_DIR / "elevate_sector59_context.blend"
    loaded_any = False
    for should_load, bpath in ((include_sector59, ctx_blend), (include_city, city_blend)):
        if not (should_load and bpath.exists()):
            continue
        with bpy.data.libraries.load(str(bpath), link=False) as (df, dt):
            dt.objects = [
                n for n in df.objects if n.startswith(("City_", "Sector59_", "Geo_")) and not n.endswith("_Root")
            ]
        for obj in dt.objects:
            if obj is not None:
                if obj.name not in bpy.context.scene.collection.objects:
                    bpy.context.scene.collection.objects.link(obj)
                loaded_any = True
    if loaded_any:
        dummy_horizon = bpy.data.objects.get("Site_Terrain_Horizon")
        if dummy_horizon is not None:
            dummy_horizon.hide_render = True
            dummy_horizon.hide_viewport = True


SCENE_SPECS = [
    {
        "num": "01",
        "slug": "gurugram_aerial_intro",
        "title": "Gurugram Aerial Introduction",
        "blendMode": "exterior_full",
        "mood": "morning",
        "targetAnchor": {"section": "explore", "stage": 1, "startProgress": 0.0, "endProgress": 0.16},
        "start": {"eye": (-1100, 650, 1680), "target": (0, 20, 0), "lens": 36},
        "end": {"eye": (-420, 290, 680), "target": (0, 25, 0), "lens": 36},
        "motion": "Smooth high-altitude aerial push-in descending gently from Aravalli ridge foothills toward Sector 59 along the Golf Course Extension corridor.",
        "prompt": (
            "Architectural aerial documentary footage gliding smoothly from the start keyframe to the end keyframe over Gurugram Sector 59, India. "
            "Preserve exact Copernicus DEM terrain relief, Aravalli green ridges, muted champagne Rapid Metro corridor alignment, and low-rise urban massing without inventing signage, skyscrapers, or text overlays. "
            "Crisp morning haze, natural golden sun shafts from ESE, photorealistic atmospheric perspective, 24fps cinema lens stability."
        ),
    },
    {
        "num": "02",
        "slug": "sector59_descent",
        "title": "Sector 59 Descent",
        "blendMode": "exterior_full",
        "mood": "morning",
        "targetAnchor": {"section": "explore", "stage": 2, "startProgress": 0.16, "endProgress": 0.36},
        "start": {"eye": (-420, 290, 680), "target": (0, 25, 0), "lens": 36},
        "end": {"eye": (-165, 138, 220), "target": (0, 32, -8), "lens": 34},
        "motion": "Continuous angled orbital descent crossing Golf Course Extension Road toward the Conscient Hines Elevate site.",
        "prompt": (
            "Photorealistic architectural drone descent matching the exact start and end camera frames over Sector 59, Gurugram. "
            "Maintain faithful urban block geometry, road grid proportions, and the five-tower Conscient Hines Elevate envelope emerging ahead at the end of the corridor. "
            "No invented logos or synthetic street signs; authentic warm limestone, tarmac, soft dusty-gold northern Indian morning sunlight and natural shadows."
        ),
    },
    {
        "num": "03",
        "slug": "elevate_exterior_approach",
        "title": "Elevate Exterior Approach",
        "blendMode": "exterior_sector59",
        "mood": "afternoon",
        "targetAnchor": {"section": "explore", "stage": 4, "startProgress": 0.36, "endProgress": 0.62},
        "start": {"eye": (-165, 138, 220), "target": (0, 32, -8), "lens": 34},
        "end": {"eye": (4, 34, -142), "target": (0, 24, 6), "lens": 30},
        "motion": "Measured cinematic crane approach swinging across the 60-meter northern sector road frontage toward Elevate's circular arrival rotonda.",
        "prompt": (
            "Architectural visualization film moving smoothly between the start and end keyframes toward Conscient Hines Elevate's northern approach road. "
            "Strictly preserve the Ricardo Bofill Taller de Arquitectura ivory plaster colonnaded grid facade, stepped H-wing setbacks, bronze UPVC glazing proportions, palm avenue, and elliptical stone rotonda. "
            "Clear North Indian afternoon daylight, crisp shadow geometry across 60m frontage and podium terrace."
        ),
    },
    {
        "num": "04",
        "slug": "five_tower_reveal",
        "title": "Five-Tower Reveal",
        "blendMode": "exterior_sector59",
        "mood": "afternoon",
        "targetAnchor": {"section": "explore", "stage": 5, "startProgress": 0.62, "endProgress": 0.80},
        "start": {"eye": (4, 34, -142), "target": (0, 24, 6), "lens": 30},
        "end": {"eye": (108, 92, -135), "target": (0, 42, -5), "lens": 32},
        "motion": "Sweeping right-climbing helicopter arc revealing all five residential towers (E, A, D, B, C) and their rooftop sculptural portal crowns.",
        "prompt": (
            "Monumental architectural showcase pull-up smoothly bridging start and end frames around Conscient Hines Elevate's five residential towers. "
            "Keep exact tower spacing, recessed glass loggias, vertical GRC perforated Jaali screens, L-shaped 1.8m cantilevered glass balconies, and stepped dual-height crowns unchanged. "
            "Refined editorial tone, warm travertine stone podium, azure sky reflection in glass railings, no invented towers or altered skylines."
        ),
    },
    {
        "num": "05",
        "slug": "central_water_spine",
        "title": "Central Water Spine",
        "blendMode": "exterior_sector59",
        "mood": "afternoon",
        "targetAnchor": {"section": "explore", "stage": 6, "startProgress": 0.80, "endProgress": 0.90},
        "start": {"eye": (0.0, 3.2, -21.0), "target": (0.0, 14.0, 48.0), "lens": 22},
        "end": {"eye": (0.0, 4.2, 6.0), "target": (0.0, 22.0, 58.0), "lens": 24},
        "motion": "Gentle stabilized gimbal glide passing beneath the northern Social Club portal straight along the serene central reflecting water spine.",
        "prompt": (
            "Architectural steady-cam walkthrough between the start and end keyframes along the vehicle-free Central Water Spine of Elevate Sector 59. "
            "Preserve the limestone arcade piers flanking left and right, tranquil turquoise reflecting channel ripples catching soft sunlight, flanking date palms, and twin-wing Tower C rising symmetrically ahead at the end of the axial axis. "
            "Photorealistic architectural stone textures, calm breeze over palms and pool water, zero distortion of building mullions."
        ),
    },
    {
        "num": "06",
        "slug": "landscaped_amenities",
        "title": "Landscaped Amenities",
        "blendMode": "exterior_sector59",
        "mood": "afternoon",
        "targetAnchor": {"section": "explore", "stage": 6, "startProgress": 0.86, "endProgress": 0.96},
        "start": {"eye": (19.0, 4.8, -16.0), "target": (-6.0, 4.0, 24.0), "lens": 22},
        "end": {"eye": (11.5, 5.8, 6.0), "target": (-6.0, 4.8, 32.0), "lens": 21},
        "motion": "Smooth curved track moving from the sunlit courtyard promenade past the Cascading Waterfall and Active Club lap pool.",
        "prompt": (
            "Quiet luxury resort-style architectural cinematography tracking smoothly from the start colonnade angle to the end Active Club pool courtyard view. "
            "Maintain faithful travertine double-height columns, glazed fitness pavilion roof deck, stepped emerald lawn berms, mature palms, and surrounding ivory H-wing facades. "
            "Subtle water shimmer, warm stone bounce lighting, natural foliage sway without hallucinated umbrellas or signage."
        ),
    },
    {
        "num": "07",
        "slug": "apartment_entrance",
        "title": "Apartment Entrance (Type 3C)",
        "blendMode": "interior_3c",
        "mood": "morning",
        "targetAnchor": {"section": "walkthrough", "stage": 3, "startProgress": 0.25, "endProgress": 0.29},
        "start": {"eye": (-0.92, 1.58, 4.65), "target": (0.25, 1.35, 0.0), "lens": 22},
        "end": {"eye": (-0.75, 1.58, 2.15), "target": (0.35, 1.32, -3.55), "lens": 21},
        "motion": "Smooth eye-level dolly walk starting at the marble Foyer beside walnut doors and entering into the sunlit Living & Dining gallery.",
        "prompt": (
            "Human eye-level (1.58m) interior architectural walkthrough gliding cleanly forward from the Type 3C marble foyer to the central dining and living axis. "
            "Strictly maintain the Botticino marble flooring, matte ivory plaster walls, linear ceiling gypsum cove tray with soft warm indirect LED strip, open kitchen portal on left, walnut doorway frames, and balanced dining table geometry. "
            "Crisp morning natural light diffusing through sheer balcony drapes ahead."
        ),
    },
    {
        "num": "08",
        "slug": "living_room_walkthrough",
        "title": "Living Room Walkthrough",
        "blendMode": "interior_3c",
        "mood": "afternoon",
        "targetAnchor": {"section": "walkthrough", "stage": 3, "startProgress": 0.29, "endProgress": 0.38},
        "start": {"eye": (-0.75, 1.58, 2.15), "target": (0.35, 1.32, -3.55), "lens": 21},
        "end": {"eye": (1.45, 1.58, -1.65), "target": (-0.55, 1.25, -4.30), "lens": 21},
        "motion": "Balanced eye-level steadicam glide sweeping past the 6-seater dining table and sculpted brass luminaire into the main living lounge.",
        "prompt": (
            "Photorealistic eye-level interior steadicam motion seamlessly interpolating start and end compositions of the Elevate Type 3C living room. "
            "Preserve the L-shaped oatmeal boucle sectional sofa with sage throw pillows, low travertine coffee table with art book and ceramic vessel, marble-topped walnut media credenza with thin dark OLED display, linear chandelier, and side-gathered linen sheer drapes framing North sliders. "
            "Subtle afternoon sun reflections on brushed bronze mullions and timber legs."
        ),
    },
    {
        "num": "09",
        "slug": "kitchen_reveal",
        "title": "Kitchen Reveal",
        "blendMode": "interior_3c",
        "mood": "morning",
        "targetAnchor": {"section": "walkthrough", "stage": 5, "startProgress": 0.50, "endProgress": 0.54},
        "start": {"eye": (-0.85, 1.58, 2.55), "target": (-3.65, 1.25, 3.05), "lens": 21},
        "end": {"eye": (-2.45, 1.58, 3.07), "target": (-5.45, 1.25, 3.07), "lens": 20},
        "motion": "Steady axial push-in from the Dining gallery through the full-height walnut transom archway into the double-galley modular kitchen.",
        "prompt": (
            "Clean eye-level architectural kitchen reveal gliding straight through the kitchen portal along exact start and end compositions. "
            "Strictly preserve parallel taupe-lacquered base and overhead cabinetry, pale Calacatta quartz countertops, dark brushed induction hob and chimney hood on the left return, double refrigerator recess, honed slate flooring, and glazed door opening onto the utility balcony ahead. "
            "Bright natural daylight pouring from the utility terrace."
        ),
    },
    {
        "num": "10",
        "slug": "master_bedroom",
        "title": "Master Bedroom",
        "blendMode": "interior_3c",
        "mood": "sunset",
        "targetAnchor": {"section": "walkthrough", "stage": 6, "startProgress": 0.70, "endProgress": 0.78},
        "start": {"eye": (-2.05, 1.58, -1.95), "target": (-3.55, 1.25, -3.95), "lens": 20},
        "end": {"eye": (-4.55, 1.58, -2.05), "target": (-3.15, 1.22, -4.45), "lens": 20},
        "motion": "Gentle late-afternoon pan stepping across European oak planks past the Master King bed toward twin corner terrace windows.",
        "prompt": (
            "Serene sunset interior walkthrough between start and end master bedroom frames inside Type 3C. "
            "Keep exact European oak flooring, upholstered king bed backed flush against East wall with sage knit throw, twin walnut nightstands with warm glowing brass ceramic lamps, low walnut dresser beneath West window, side-draped sheer curtains, and dual North-West glazing geometry unchanged. "
            "Golden 17:40 sunset light grazing pillow pleats and warm cove recess."
        ),
    },
    {
        "num": "11",
        "slug": "lounge",
        "title": "Family Lounge / Study",
        "blendMode": "interior_3c",
        "mood": "afternoon",
        "targetAnchor": {"section": "walkthrough", "stage": 4, "startProgress": 0.38, "endProgress": 0.45},
        "start": {"eye": (1.95, 1.58, -3.20), "target": (4.65, 1.28, -3.45), "lens": 21},
        "end": {"eye": (2.55, 1.56, -2.55), "target": (4.65, 1.25, -4.35), "lens": 20},
        "motion": "Smooth intimate arc turning from the central Living Room archway into the sunlit eastern Family Lounge overlooking the terrace.",
        "prompt": (
            "Calm architectural interior push-in connecting the central living portal to the compact 9'5\" x 8'0\" Type 3C Family Lounge. "
            "Preserve exact proportions of the compact oatmeal two-seater loveseat, slender walnut and bronze study credenza, dropped ceiling cove perimeter, and corner double glazing looking out to North-East balcony greenery. "
            "Natural soft indoor-outdoor brightness balance without adding extra chairs or bookshelves."
        ),
    },
    {
        "num": "12",
        "slug": "balcony_reveal",
        "title": "Floor-Specific Balcony Reveal",
        "blendMode": "hybrid_balcony",
        "mood": "sunset",
        "targetAnchor": {"section": "walkthrough", "stage": 8, "startProgress": 0.94, "endProgress": 1.0},
        "start": {"eye": (-0.25, 1.58, -5.55), "target": (1.65, 1.15, -7.15), "lens": 20},
        "end": {"eye": (26.5, 67.6, -24.2), "target": (-6.0, 16.0, 28.0), "lens": 22},
        "motion": "Thrilling step-out glide moving through the open North glass sliders past teak decking onto the 18th-floor overlooking Sector 59 courtyard horizon.",
        "prompt": (
            "Seamless architectural step-out transition beginning inside the glazed North sliders of Type 3C and arriving atop the 18th-floor elevated terrace facing Elevate's inner courtyard and Sector 59 horizon. "
            "Strictly maintain bronze glazing transoms, 1800mm wide timber balcony decking, terrazzo palm planters, glass balustrade handrail height (1200mm), flanking ivory RBTA facade piers, and courtyard turquoise pools below. "
            "Golden sunset reflections on balustrade glass; do not invent iconic city skylines."
        ),
    },
    {
        "num": "13",
        "slug": "evening_exterior",
        "title": "Evening Exterior Twilight",
        "blendMode": "exterior_sector59",
        "mood": "twilight",
        "targetAnchor": {"section": "explore", "stage": 7, "startProgress": 0.92, "endProgress": 1.0},
        "start": {"eye": (18, 14.0, -56), "target": (0, 28.0, 18), "lens": 28},
        "end": {"eye": (195, 118, -198), "target": (0, 42, -2), "lens": 26},
        "motion": "Slow majestic evening pull-back rising from the warmly illuminated central water spine courtyard to reveal all five towers at blue hour.",
        "prompt": (
            "Architectural blue-hour exterior twilight ascent pulling gracefully back from Elevate Sector 59's warmly lit courtyard promenade toward an elevated wide shot of all five towers. "
            "Maintain faithful ivory facade pilasters, travertine colonnade uplighting, soft glowing recessed residential glass bays in 2700K amber warmth, reflecting pool shimmer, and surrounding low Sector 59 massing against deep indigo twilight sky. "
            "Calm luxury film finish, zero lens-flare clutter, no fabricated signage."
        ),
    },
]


def _lerp_pose(pose_a: dict, pose_b: dict, t: float) -> dict:
    eye = tuple(pose_a["eye"][i] + (pose_b["eye"][i] - pose_a["eye"][i]) * t for i in range(3))
    target = tuple(pose_a["target"][i] + (pose_b["target"][i] - pose_a["target"][i]) * t for i in range(3))
    lens = pose_a["lens"] + (pose_b["lens"] - pose_a["lens"]) * t
    return {"eye": eye, "target": target, "lens": lens}


def _render_single_mode(mode: str, scenes_for_mode: list[dict], samples: int) -> None:
    if mode == "interior_3c":
        bpy.ops.wm.open_mainfile(filepath=str(MODELS_SOURCE_DIR / "elevate_apartment_3c.blend"))
        append_outdoor_window_horizon()
        ceil_obj = bpy.data.objects.get("Apt3C_Ceiling")
        if ceil_obj is not None:
            ceil_obj.hide_render = False
            ceil_obj.hide_viewport = False
        cam_obj = _configure_render(samples)
        for sc in scenes_for_mode:
            _setup_lighting(sc["mood"], is_interior=True)
            for tag in ("start", "mid", "end"):
                if sc["blendMode"] == "hybrid_balcony" and tag in ("mid", "end"):
                    continue
                pose = _lerp_pose(sc["start"], sc["end"], 0.5) if tag == "mid" else sc[tag]
                bpy.context.scene.cycles.samples = max(12, samples - 4) if tag == "mid" else samples
                bpy.context.scene.render.resolution_x = 960 if tag == "mid" else 1280
                bpy.context.scene.render.resolution_y = 540 if tag == "mid" else 720
                _aim_camera(cam_obj, tuple(pose["eye"]), tuple(pose["target"]), pose["lens"])
                out_path = KEYFRAMES_DIR / f"{sc['num']}_{sc['slug']}_{tag}.png"
                bpy.context.scene.render.filepath = str(out_path)
                bpy.ops.render.render(write_still=True)
                print(f"[cine_kf] {out_path.name} ({out_path.stat().st_size:,} B)", flush=True)
    else:
        bpy.ops.wm.open_mainfile(filepath=str(MODELS_SOURCE_DIR / "elevate_master_detailed.blend"))
        _append_geo_context(include_city=True, include_sector59=True)
        cam_obj = _configure_render(samples)
        for sc in scenes_for_mode:
            _setup_lighting(sc["mood"], is_interior=False)
            tags = ("end",) if sc["blendMode"] == "hybrid_balcony" else ("start", "mid", "end")
            for tag in tags:
                pose = _lerp_pose(sc["start"], sc["end"], 0.5) if tag == "mid" else sc[tag]
                bpy.context.scene.cycles.samples = max(12, samples - 4) if tag == "mid" else samples
                bpy.context.scene.render.resolution_x = 960 if tag == "mid" else 1280
                bpy.context.scene.render.resolution_y = 540 if tag == "mid" else 720
                _aim_camera(cam_obj, tuple(pose["eye"]), tuple(pose["target"]), pose["lens"])
                out_path = KEYFRAMES_DIR / f"{sc['num']}_{sc['slug']}_{tag}.png"
                bpy.context.scene.render.filepath = str(out_path)
                bpy.ops.render.render(write_still=True)
                print(f"[cine_kf] {out_path.name} ({out_path.stat().st_size:,} B)", flush=True)


def generate_all(samples: int = 18, only_scenes: set[str] | None = None) -> dict:
    KEYFRAMES_DIR.mkdir(parents=True, exist_ok=True)
    PROMPTS_DIR.mkdir(parents=True, exist_ok=True)
    RAW_CLIPS_DIR.mkdir(parents=True, exist_ok=True)
    (RAW_CLIPS_DIR / ".gitkeep").touch(exist_ok=True)

    active_specs = [s for s in SCENE_SPECS if not only_scenes or s["num"] in only_scenes]

    # 1. Group renders cleanly by loaded .blend file so large master/city geometry loads only once
    ext_full_group = [s for s in active_specs if s["blendMode"] == "exterior_full"]
    ext_s59_group = [s for s in active_specs if s["blendMode"] in ("exterior_sector59", "hybrid_balcony")]
    int_group = [s for s in active_specs if s["blendMode"] in ("interior_3c", "hybrid_balcony")]

    if ext_full_group:
        _render_single_mode("exterior_full", ext_full_group, samples=max(16, samples - 2))
    if ext_s59_group:
        _render_single_mode("exterior_sector59", ext_s59_group, samples=samples)
    if int_group:
        _render_single_mode("interior_3c", int_group, samples=samples)

    # 2. Write per-scene Google Flow prompt files, structured JSON index, and minimal user runbook
    prompt_records = []
    runbook_lines = [
        "# Google Flow Architectural Video Generation Runbook — Elevate Sector 59",
        "",
        "Every scene below uses verified Blender Cycles keyframes (`1280x720`, 16:9) saved in `CINEMATIC_GENERATION/keyframes/`.",
        "Use **Google Flow -> Frames to Video** within your existing **Google AI Pro** subscription (do not purchase extra credits).",
        "",
        "## Minimal 3-Step Workflow per Scene",
        "1. Open Google Flow -> New Project -> **Frames to Video** -> Set **Aspect Ratio: 16:9**, **Outputs per prompt: 1**, **Quality / Model: Veo 3.1 / Veo 2 Frames-to-Video**.",
        "2. Upload **Start Frame** (`<nn>_<slug>_start.png`) + **End Frame** (`<nn>_<slug>_end.png`) and paste the matching `.txt` prompt from `CINEMATIC_GENERATION/prompts/`.",
        "3. Download the generated MP4 to `CINEMATIC_GENERATION/raw_clips/<nn>_<slug>.mp4`, then run:",
        "   ```bash",
        "   npm run pipeline:cinematic:ingest",
        "   ```",
        "   This automatically audits start/end structural frame consistency, rejects drifting clips, encodes optimized MP4/WebM + WebP posters & frame sequences, and updates `CINEMATIC_MANIFEST.json`.",
        "",
        "---",
        "",
    ]

    for sc in SCENE_SPECS:
        stem = f"{sc['num']}_{sc['slug']}"
        start_rel = f"CINEMATIC_GENERATION/keyframes/{stem}_start.png"
        end_rel = f"CINEMATIC_GENERATION/keyframes/{stem}_end.png"
        prompt_rel = f"CINEMATIC_GENERATION/prompts/{stem}.txt"
        raw_rel = f"CINEMATIC_GENERATION/raw_clips/{stem}.mp4"

        prompt_content = (
            f"SCENE {sc['num']} — {sc['title']}\n"
            f"RECOMMENDED GOOGLE FLOW SETTINGS: Veo Frames-to-Video | 16:9 | 8s | 1 output per prompt (preserve AI Pro allowance)\n"
            f"START FRAME: {start_rel}\n"
            f"END FRAME: {end_rel}\n"
            f"EXPECTED RAW OUTPUT FILENAME: {raw_rel}\n\n"
            f"CAMERA MOTION: {sc['motion']}\n\n"
            f"PROMPT:\n{sc['prompt']}\n\n"
            f"NEGATIVE CONSTRAINTS:\n"
            f"No added skyscraper towers, no altered window proportions, no floating text or realtor signage, no warped railings, no morphing room walls or extra furniture.\n"
        )
        (PROMPTS_DIR / f"{stem}.txt").write_text(prompt_content, encoding="utf-8")

        prompt_records.append(
            {
                "id": sc["num"],
                "slug": sc["slug"],
                "title": sc["title"],
                "mood": sc["mood"],
                "targetAnchor": sc["targetAnchor"],
                "startFrame": start_rel,
                "endFrame": end_rel,
                "promptFile": prompt_rel,
                "expectedRawClip": raw_rel,
                "cameraStartThree": sc["start"],
                "cameraEndThree": sc["end"],
                "recommendedSettings": {
                    "workflow": "Google Flow — Frames to Video",
                    "model": "Veo 3.1 / Veo 2 Frames-to-Video",
                    "aspectRatio": "16:9",
                    "durationSec": 8,
                    "outputsPerPrompt": 1,
                },
                "promptText": sc["prompt"],
            }
        )

        runbook_lines.extend(
            [
                f"### Scene {sc['num']} — {sc['title']} (`{sc['mood']}`)",
                f"- **Upload Start:** `{start_rel}`",
                f"- **Upload End:** `{end_rel}`",
                f"- **Save Download As:** `{raw_rel}`",
                f"- **Prompt:**",
                f"  > {sc['prompt']}",
                "",
            ]
        )

    (CINEMATIC_GEN_DIR / "cinematic_prompts.json").write_text(
        json.dumps({"schemaVersion": "1.0.0", "scenes": prompt_records}, indent=2) + "\n",
        encoding="utf-8",
    )
    (CINEMATIC_GEN_DIR / "GOOGLE_FLOW_RUNBOOK.md").write_text(
        "\n".join(runbook_lines),
        encoding="utf-8",
    )

    return {
        "scenes": len(prompt_records),
        "keyframesRendered": len(list(KEYFRAMES_DIR.glob("*.png"))),
        "promptsWritten": len(list(PROMPTS_DIR.glob("*.txt"))),
    }


def main() -> None:
    argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else sys.argv[1:]
    parser = argparse.ArgumentParser()
    parser.add_argument("--samples", type=int, default=18)
    parser.add_argument("--scenes", default="", help="Optional comma-separated scene numbers e.g. 05,12")
    args = parser.parse_args(argv)
    only = {s.strip().zfill(2) for s in args.scenes.split(",") if s.strip()} if args.scenes else None
    summary = generate_all(samples=args.samples, only_scenes=only)
    print("[cinematic_keyframes]", json.dumps(summary, indent=2))


if __name__ == "__main__":
    main()
