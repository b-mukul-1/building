"""Blender Cycles renderer for Elevate photorealistic interior walkthrough & balcony exterior sequences.

Renders 6 denoised Cycles CPU reference frames across dynamic times of day (Morning, Sunset, Night):
  1. wt_01_dollhouse_cutaway.png       — Exterior dollhouse cutaway overview (Ceiling open, Morning sun)
  2. wt_02_cutaway_descent_living.png  — Descent through living cutaway reaching enclosed eye level
  3. wt_03_living_sunset.png           — Eye-level Living & Dining warm Sunset (17:40 IST) raking light
  4. wt_04_kitchen_morning.png         — Eye-level Kitchen counter & hob vista (Morning 07:30 IST)
  5. wt_05_master_suite_night.png      — Eye-level Master Suite enclosed night lighting (21:00 IST)
  6. wt_06_balcony_floor18_sunset.png  — Floor-specific Tower A Floor 18 Balcony vista over Sector 59 OSM context

Provenance notice: Exterior courtyard/city renders use procedural master massing + Copernicus DEM / OSM
context blocks only (zero fabricated property-specific photographic skyline).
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
from common import MODELS_SOURCE_DIR, RENDERS_DIR, REPO_ROOT


def _three_to_blender_xz(x: float, z_three: float) -> tuple[float, float]:
    return (x, -z_three)


def _setup_lighting(time_of_day: str, include_interior_lights: bool = True) -> None:
    scene = bpy.context.scene
    for obj in list(scene.objects):
        if obj.type == "LIGHT":
            bpy.data.objects.remove(obj, do_unlink=True)

    world = bpy.data.worlds.new(f"WalkthroughSky_{time_of_day}")
    scene.world = world
    if not world.use_nodes:
        world.use_nodes = True
    nt = world.node_tree
    nt.nodes.clear()
    bg = nt.nodes.new("ShaderNodeBackground")
    out = nt.nodes.new("ShaderNodeOutputWorld")

    profiles = {
        "morning": {
            "sky_strength": 0.30,
            "sun_elev": 22.0,
            "sun_rot": 108.0,
            "sun_energy": 2.8,
            "sun_color": (1.0, 0.90, 0.76),
            "interior_mult": 0.65,
            "exposure": -0.70,
        },
        "afternoon": {
            "sky_strength": 0.36,
            "sun_elev": 52.0,
            "sun_rot": 192.0,
            "sun_energy": 3.2,
            "sun_color": (1.0, 0.96, 0.90),
            "interior_mult": 0.50,
            "exposure": -0.80,
        },
        "sunset": {
            "sky_strength": 0.22,
            "sun_elev": 9.5,
            "sun_rot": 256.0,
            "sun_energy": 3.4,
            "sun_color": (1.0, 0.66, 0.38),
            "interior_mult": 1.45,
            "exposure": -0.55,
        },
        "nighttime": {
            "sky_strength": 0.04,
            "sun_elev": -5.0,
            "sun_rot": 265.0,
            "sun_energy": 0.04,
            "sun_color": (0.45, 0.58, 0.85),
            "interior_mult": 0.32,
            "exposure": -0.95,
        },
    }
    p = profiles.get(time_of_day, profiles["morning"])
    scene.view_settings.exposure = p["exposure"]

    if time_of_day == "nighttime":
        bg.inputs["Color"].default_value = (0.015, 0.022, 0.045, 1.0)
        bg.inputs["Strength"].default_value = 0.25
        nt.links.new(bg.outputs["Background"], out.inputs["Surface"])
    else:
        bg.inputs["Strength"].default_value = p["sky_strength"]
        sky = nt.nodes.new("ShaderNodeTexSky")
        avail = [i.identifier for i in sky.bl_rna.properties["sky_type"].enum_items]
        sky.sky_type = "MULTIPLE_SCATTERING" if "MULTIPLE_SCATTERING" in avail else "PREETHAM"
        if hasattr(sky, "sun_elevation"):
            sky.sun_elevation = math.radians(max(1.0, p["sun_elev"]))
        if hasattr(sky, "sun_rotation"):
            sky.sun_rotation = math.radians(p["sun_rot"])
        nt.links.new(sky.outputs["Color"], bg.inputs["Color"])
        nt.links.new(bg.outputs["Background"], out.inputs["Surface"])

    sun_data = bpy.data.lights.new("WT_Sun", type="SUN")
    sun_data.energy = p["sun_energy"]
    sun_data.color = p["sun_color"]
    sun_data.angle = math.radians(2.2)
    sun_obj = bpy.data.objects.new("WT_Sun", sun_data)
    scene.collection.objects.link(sun_obj)
    az_rad = math.radians(p["sun_rot"])
    el_rad = math.radians(max(5.0, p["sun_elev"]))
    sun_dir = Vector((math.sin(az_rad) * math.cos(el_rad), math.cos(az_rad) * math.cos(el_rad), math.sin(el_rad)))
    sun_obj.rotation_euler = (-sun_dir).to_track_quat("-Z", "Y").to_euler()

    if include_interior_lights:
        mult = p["interior_mult"]
        specs = [
            ("WT_Living", (0.5, 2.75, -2.5), 320.0 * mult),
            ("WT_Dining", (0.45, 2.55, 0.3), 380.0 * mult),
            ("WT_Kitchen", (-3.8, 2.70, 3.05), 320.0 * mult),
            ("WT_Master", (-3.8, 2.65, -3.6), 340.0 * mult),
            ("WT_Bed2", (5.2, 2.65, -0.8), 260.0 * mult),
            ("WT_Foyer", (-0.9, 2.65, 4.0), 220.0 * mult),
        ]
        for lname, three_loc, energy in specs:
            ld = bpy.data.lights.new(lname, type="POINT")
            ld.energy = energy
            ld.color = (1.0, 0.87, 0.68)
            ld.shadow_soft_size = 0.55
            lo = bpy.data.objects.new(lname, ld)
            bx, by = _three_to_blender_xz(three_loc[0], three_loc[2])
            lo.location = (bx, by, three_loc[1])
            scene.collection.objects.link(lo)


def _configure_cycles(samples: int) -> bpy.types.Object:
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
        cam_data = bpy.data.cameras.new("WT_Cam")
        cam_obj = bpy.data.objects.new("WT_Cam", cam_data)
        scene.collection.objects.link(cam_obj)
        scene.camera = cam_obj
    cam_obj.data.clip_start = 0.08
    cam_obj.data.clip_end = 4000.0
    return cam_obj


def _aim_camera_three(cam_obj: bpy.types.Object, eye_three: tuple[float, float, float], tgt_three: tuple[float, float, float], lens: float) -> None:
    ex, ey = _three_to_blender_xz(eye_three[0], eye_three[2])
    tx, ty = _three_to_blender_xz(tgt_three[0], tgt_three[2])
    eye = Vector((ex, ey, eye_three[1]))
    tgt = Vector((tx, ty, tgt_three[1]))
    cam_obj.location = eye
    cam_obj.rotation_euler = (tgt - eye).to_track_quat("-Z", "Y").to_euler()
    cam_obj.data.lens = lens


def render_walkthrough_frames(samples: int = 24) -> list[dict]:
    apt_blend = MODELS_SOURCE_DIR / "elevate_apartment_3c.blend"
    master_blend = MODELS_SOURCE_DIR / "elevate_master_detailed.blend"
    ctx_blend = MODELS_SOURCE_DIR / "elevate_sector59_context.blend"
    if not apt_blend.exists():
        raise FileNotFoundError(f"Missing {apt_blend}")

    out_dir = RENDERS_DIR / "walkthrough"
    out_dir.mkdir(parents=True, exist_ok=True)
    rendered = []

    # Part A: Interior & Dollhouse-to-Eye-Level Walkthrough Frames from elevate_apartment_3c.blend
    bpy.ops.wm.open_mainfile(filepath=str(apt_blend))
    cam_obj = _configure_cycles(samples=samples)
    ceil_obj = bpy.data.objects.get("Apt3C_Ceiling")

    interior_shots = [
        {
            "file": "wt_01_dollhouse_cutaway.png",
            "time": "morning",
            "ceiling": False,
            "eye": (-9.4, 12.2, 10.0),
            "target": (-0.2, 1.0, -0.8),
            "lens": 30.0,
        },
        {
            "file": "wt_02_cutaway_descent_living.png",
            "time": "morning",
            "ceiling": True,
            "eye": (-0.98, 2.25, 1.85),
            "target": (0.35, 1.30, -3.95),
            "lens": 21.0,
        },
        {
            "file": "wt_03_living_sunset.png",
            "time": "sunset",
            "ceiling": True,
            "eye": (1.85, 1.58, 0.25),
            "target": (-0.35, 1.25, -4.35),
            "lens": 20.0,
        },
        {
            "file": "wt_04_kitchen_morning.png",
            "time": "morning",
            "ceiling": True,
            "eye": (-2.45, 1.58, 3.07),
            "target": (-5.45, 1.25, 3.07),
            "lens": 20.0,
        },
        {
            "file": "wt_05_master_suite_night.png",
            "time": "nighttime",
            "ceiling": True,
            "eye": (-4.55, 1.58, -2.05),
            "target": (-3.15, 1.22, -4.45),
            "lens": 20.0,
        },
    ]

    for s in interior_shots:
        if ceil_obj is not None:
            ceil_obj.hide_render = not s["ceiling"]
            ceil_obj.hide_viewport = not s["ceiling"]
        _setup_lighting(s["time"], include_interior_lights=True)
        _aim_camera_three(cam_obj, s["eye"], s["target"], s["lens"])
        out_path = out_dir / s["file"]
        bpy.context.scene.render.filepath = str(out_path)
        bpy.ops.render.render(write_still=True)
        rendered.append({"file": str(out_path.relative_to(REPO_ROOT)), "bytes": out_path.stat().st_size})
        print(f"[walkthrough_render] {s['file']} ({out_path.stat().st_size:,} B)", flush=True)

    # Part B: Exterior Floor-Specific Balcony Panorama (Tower A Floor 18, +65.95 m above road)
    if master_blend.exists():
        bpy.ops.wm.open_mainfile(filepath=str(master_blend))
        if ctx_blend.exists():
            with bpy.data.libraries.load(str(ctx_blend), link=False) as (data_from, data_to):
                data_to.objects = [name for name in data_from.objects if name.startswith("Geo_")]
            for obj in data_to.objects:
                if obj is not None:
                    bpy.context.scene.collection.objects.link(obj)
        cam_obj = _configure_cycles(samples=max(18, samples - 4))
        _setup_lighting("sunset", include_interior_lights=False)
        bpy.context.scene.view_settings.exposure = -0.30
        # Position outside Tower A SW Floor 18 Balcony railing (clear of facade at +14.2m) overlooking Water Spine & Sector 59
        _aim_camera_three(cam_obj, (26.5, 67.6, -24.2), (-6.0, 16.0, 28.0), 22.0)
        out_path = out_dir / "wt_06_balcony_floor18_sunset.png"
        bpy.context.scene.render.filepath = str(out_path)
        bpy.ops.render.render(write_still=True)
        rendered.append({"file": str(out_path.relative_to(REPO_ROOT)), "bytes": out_path.stat().st_size})
        print(f"[walkthrough_render] wt_06_balcony_floor18_sunset.png ({out_path.stat().st_size:,} B)", flush=True)

    return rendered


def main() -> None:
    argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else sys.argv[1:]
    parser = argparse.ArgumentParser()
    parser.add_argument("--samples", type=int, default=24)
    args = parser.parse_args(argv)
    info = render_walkthrough_frames(samples=args.samples)
    print("[walkthrough_renderer]", json.dumps(info, indent=2))


if __name__ == "__main__":
    main()
