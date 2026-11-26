"""Automated Cycles CPU 6-viewpoint architectural renderer for Conscient x Hines Elevate.

Uses physical multiple-scattering sky lighting, architectural interior accent lights,
and denoised Cycles CPU rendering on Apple Silicon to produce six reference-aligned
preview renders plus the canonical hero still.
"""

from __future__ import annotations

import argparse
import json
import math
import sys
import time
from pathlib import Path

import bpy
from mathutils import Vector

VIEWPOINTS = [
    {
        "id": "view_01_aerial_master",
        "title": "Aerial Master Plan (North-East Approach)",
        "location": (176.0, 224.0, 168.0),
        "target": (0.0, -6.0, 50.0),
        "lens": 28.0,
        "reference": "Brochure p.06 Aerial View & HRERA A-01",
    },
    {
        "id": "view_02_water_spine_tower_c",
        "title": "Central Water Spine Looking South to Tower C",
        "location": (0.0, 22.5, 2.8),
        "target": (0.0, -58.0, 34.0),
        "lens": 18.5,
        "reference": "Brochure p.09 Central Water Spine",
    },
    {
        "id": "view_03_balcony_courtyard",
        "title": "Elevated Tower A Balcony Overlooking Central Court",
        "location": (24.5, 26.5, 30.75),
        "target": (-26.0, -24.0, 10.0),
        "lens": 26.0,
        "reference": "Brochure p.10 Balcony Overlooking Central Court",
    },
    {
        "id": "view_04_colonnaded_arcade",
        "title": "Stone-Clad Arcade Gallery & Courtyard Lawn",
        "location": (23.0, 17.2, 2.2),
        "target": (-8.0, -14.0, 12.0),
        "lens": 24.0,
        "reference": "Brochure p.11 The Arcade",
    },
    {
        "id": "view_05_active_club_waterfall",
        "title": "Active Club Pool, Cascading Waterfall & Glazed Gym",
        "location": (12.5, -40.5, 2.4),
        "target": (-6.0, -17.0, 12.0),
        "lens": 24.0,
        "reference": "Brochure p.19 Active Club with Swimming Pool",
    },
    {
        "id": "view_06_north_arrival_crowns",
        "title": "Sector 59 Road Approach, Rotonda & Stepped Crowns",
        "location": (74.0, 152.0, 34.0),
        "target": (-4.0, 10.0, 56.0),
        "lens": 25.0,
        "reference": "HRERA A-01 North Frontage & A-36/A-43 Elevations",
    },
]


def parse_args() -> argparse.Namespace:
    argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    parser = argparse.ArgumentParser(description="Cycles 6-view architectural renderer")
    parser.add_argument("--lod", default="detailed", choices=["detailed", "medium", "lightweight"])
    parser.add_argument("--samples", type=int, default=28)
    parser.add_argument("--width", type=int, default=1280)
    parser.add_argument("--height", type=int, default=720)
    return parser.parse_args(argv)


def configure_cycles_environment(scene: bpy.types.Scene, samples: int) -> None:
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = samples
    scene.cycles.use_adaptive_sampling = True
    scene.cycles.adaptive_threshold = 0.025
    scene.cycles.use_denoising = True
    scene.cycles.max_bounces = 6
    scene.cycles.diffuse_bounces = 3
    scene.cycles.glossy_bounces = 3
    scene.cycles.transmission_bounces = 4
    scene.cycles.transparent_max_bounces = 4

    # Physical sky lighting (late afternoon golden angle matching Gurugram winter sun)
    world = bpy.data.worlds.new("ElevatePhysicalSky")
    if not world.use_nodes:
        world.use_nodes = True
    nt = world.node_tree
    nt.nodes.clear()

    out = nt.nodes.new("ShaderNodeOutputWorld")
    bg = nt.nodes.new("ShaderNodeBackground")
    sky = nt.nodes.new("ShaderNodeTexSky")

    available_sky_types = [i.identifier for i in sky.bl_rna.properties["sky_type"].enum_items]
    if "MULTIPLE_SCATTERING" in available_sky_types:
        sky.sky_type = "MULTIPLE_SCATTERING"
    elif "SINGLE_SCATTERING" in available_sky_types:
        sky.sky_type = "SINGLE_SCATTERING"
    else:
        sky.sky_type = "PREETHAM"

    if hasattr(sky, "sun_elevation"):
        sky.sun_elevation = math.radians(26.0)
    if hasattr(sky, "sun_rotation"):
        sky.sun_rotation = math.radians(135.0)
    if hasattr(sky, "altitude"):
        sky.altitude = 220.0
    if hasattr(sky, "air_density"):
        sky.air_density = 1.2
    if hasattr(sky, "dust_density"):
        sky.dust_density = 1.4

    bg.inputs["Strength"].default_value = 0.25
    nt.links.new(sky.outputs["Color"], bg.inputs["Color"])
    nt.links.new(bg.outputs["Background"], out.inputs["Surface"])
    scene.world = world
    scene.view_settings.exposure = -1.15

    # Crisp directional golden afternoon sun synced with sky
    sun_data = bpy.data.lights.new("ElevateGoldenSun", type="SUN")
    sun_data.energy = 2.6
    sun_data.color = (1.0, 0.92, 0.80)
    sun_data.angle = math.radians(1.6)
    sun_obj = bpy.data.objects.new("ElevateGoldenSun", sun_data)
    sun_obj.location = (80.0, 60.0, 140.0)
    sun_dir = Vector((0.0, 0.0, 0.0)) - Vector((120.0, 85.0, 105.0))
    sun_obj.rotation_euler = sun_dir.to_track_quat("-Z", "Y").to_euler()
    scene.collection.objects.link(sun_obj)

    # Warm interior architectural glow inside Social Club & Active Club glazed pavilions
    for lname, loc, energy in [
        ("Glow_SocialClub", (0.0, 41.0, 4.8), 4500.0),
        ("Glow_ActiveGym", (-14.5, -29.0, 3.8), 3000.0),
        ("Glow_Commercial", (62.0, 62.0, 3.8), 2200.0),
    ]:
        pt = bpy.data.lights.new(lname, type="POINT")
        pt.energy = energy
        pt.color = (1.0, 0.82, 0.56)
        pt.shadow_soft_size = 2.0
        pt_obj = bpy.data.objects.new(lname, pt)
        pt_obj.location = loc
        scene.collection.objects.link(pt_obj)


def main() -> None:
    args = parse_args()
    repo_root = Path(__file__).resolve().parents[2]
    blend_path = repo_root / "models" / "source" / f"elevate_master_{args.lod}.blend"
    views_dir = repo_root / "cinematic" / "renders" / "views"
    hero_path = repo_root / "cinematic" / "renders" / "elevate_master_hero.png"

    if not blend_path.is_file():
        raise FileNotFoundError(f"Missing LOD blend file: {blend_path}")

    views_dir.mkdir(parents=True, exist_ok=True)
    bpy.ops.wm.open_mainfile(filepath=str(blend_path))
    scene = bpy.context.scene
    configure_cycles_environment(scene, args.samples)

    cam_data = bpy.data.cameras.new("CyclesArchCam")
    cam_data.clip_start = 0.2
    cam_data.clip_end = 1500.0
    cam_obj = bpy.data.objects.new("CyclesArchCam", cam_data)
    scene.collection.objects.link(cam_obj)
    scene.camera = cam_obj

    scene.render.resolution_x = args.width
    scene.render.resolution_y = args.height
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "PNG"

    rendered = []
    for vp in VIEWPOINTS:
        t0 = time.time()
        cam_data.lens = vp["lens"]
        cam_obj.location = vp["location"]
        direction = Vector(vp["target"]) - Vector(vp["location"])
        cam_obj.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()

        out_path = views_dir / f"{vp['id']}.png"
        scene.render.filepath = str(out_path)
        bpy.ops.render.render(write_still=True)

        if vp["id"] == "view_01_aerial_master":
            hero_path.write_bytes(out_path.read_bytes())

        rendered.append(
            {
                "id": vp["id"],
                "title": vp["title"],
                "reference": vp["reference"],
                "path": str(out_path.relative_to(repo_root)),
                "bytes": out_path.stat().st_size,
                "seconds": round(time.time() - t0, 2),
            }
        )

    print("BLENDER_CYCLES_VIEWS_JSON:" + json.dumps({"lod": args.lod, "samples": args.samples, "views": rendered}))


if __name__ == "__main__":
    main()
