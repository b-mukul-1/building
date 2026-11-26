"""Automated Cycles 6-viewpoint architectural renderer for Conscient x Hines Elevate.

Loads Elevate_Master + Sector59 + City Gurugram geography, configures Poly Haven HDRI sky
+ AgX filmic compositor, and renders 6 column-free architectural reference viewpoints matching
Brochure p.06, p.09, p.10, p.11, and p.19.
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

sys.path.insert(0, str(Path(__file__).resolve().parent))
from materials import setup_hdri_world_and_compositor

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
        "location": (0.0, 21.0, 2.55),
        "target": (0.0, -68.0, 26.0),
        "lens": 20.0,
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
        "title": "Stone-Clad Arcade Colonnade & Courtyard Lawn",
        "location": (22.9, 24.5, 2.35),
        "target": (16.5, -18.0, 5.5),
        "lens": 21.0,
        "reference": "Brochure p.11 The Arcade",
    },
    {
        "id": "view_05_active_club_waterfall",
        "title": "Active Club Pool, Cascading Waterfall & Glazed Gym",
        "location": (5.8, -40.2, 2.65),
        "target": (-6.5, -21.0, 5.2),
        "lens": 21.0,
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


def append_surrounding_geography(repo_root: Path) -> None:
    """Composite Sector 59 & City Gurugram context around Master Plan so horizon feels real."""
    sources_dir = repo_root / "models" / "source"
    loaded = False
    for bname, prefix in (
        ("elevate_sector59_context.blend", ("Sector59_", "Geo_")),
        ("elevate_city_gurugram.blend", ("City_",)),
    ):
        bpath = sources_dir / bname
        if not bpath.exists():
            continue
        with bpy.data.libraries.load(str(bpath), link=False) as (df, dt):
            dt.objects = [n for n in df.objects if n.startswith(prefix) and not n.endswith("_Root")]
        for obj in dt.objects:
            if obj is not None and obj.name not in bpy.context.scene.collection.objects:
                bpy.context.scene.collection.objects.link(obj)
                loaded = True
    if loaded:
        dummy_horizon = bpy.data.objects.get("Site_Terrain_Horizon")
        if dummy_horizon is not None:
            dummy_horizon.hide_render = True
            dummy_horizon.hide_viewport = True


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
    scene.cycles.transparent_max_bounces = 6

    setup_hdri_world_and_compositor(scene, mood="daylight", sun_elev_deg=26.0, sun_az_deg=135.0, exposure=-0.95)

    sun_data = bpy.data.lights.new("ElevateGoldenSun", type="SUN")
    sun_data.energy = 2.8
    sun_data.color = (1.0, 0.92, 0.80)
    sun_data.angle = math.radians(1.6)
    sun_obj = bpy.data.objects.new("ElevateGoldenSun", sun_data)
    sun_obj.location = (80.0, 60.0, 140.0)
    sun_dir = Vector((0.0, 0.0, 0.0)) - Vector((120.0, 85.0, 105.0))
    sun_obj.rotation_euler = sun_dir.to_track_quat("-Z", "Y").to_euler()
    scene.collection.objects.link(sun_obj)

    for lname, loc, energy in [
        ("Glow_SocialClub", (0.0, 41.0, 4.8), 4500.0),
        ("Glow_ActiveGym", (-14.5, -29.0, 3.8), 3200.0),
        ("Glow_Commercial", (62.0, 62.0, 3.8), 2200.0),
    ]:
        pt = bpy.data.lights.new(lname, type="POINT")
        pt.energy = energy
        pt.color = (1.0, 0.82, 0.56)
        pt.shadow_soft_size = 2.0
        pt_obj = bpy.data.objects.new(lname, pt)
        pt_obj.location = loc
        pt_obj.visible_glossy = False
        pt_obj.visible_transmission = False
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
    append_surrounding_geography(repo_root)
    scene = bpy.context.scene
    configure_cycles_environment(scene, args.samples)

    cam_data = bpy.data.cameras.new("CyclesArchCam")
    cam_data.clip_start = 0.2
    cam_data.clip_end = 15000.0
    cam_obj = bpy.data.objects.new("CyclesArchCam", cam_data)
    scene.collection.objects.link(cam_obj)
    scene.camera = cam_obj

    scene.render.resolution_x = args.width
    scene.render.resolution_y = args.height
    scene.render.image_settings.file_format = "PNG"

    report = []
    for view in VIEWPOINTS:
        t0 = time.time()
        loc = Vector(view["location"])
        tgt = Vector(view["target"])
        cam_obj.location = loc
        cam_obj.rotation_euler = (tgt - loc).to_track_quat("-Z", "Y").to_euler()
        cam_data.lens = float(view["lens"])

        out_path = views_dir / f"{view['id']}.png"
        scene.render.filepath = str(out_path)
        bpy.ops.render.render(write_still=True)
        elapsed = round(time.time() - t0, 2)
        report.append({"id": view["id"], "file": str(out_path.relative_to(repo_root)), "seconds": elapsed})
        print(f"[cycles] Rendered {view['id']} in {elapsed}s", flush=True)

        if view["id"] == "view_01_aerial_master":
            hero_path.parent.mkdir(parents=True, exist_ok=True)
            hero_path.write_bytes(out_path.read_bytes())

    (views_dir / "render_report.json").write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()
