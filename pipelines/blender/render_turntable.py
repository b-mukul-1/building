"""Automated Blender still & turntable sequence renderer."""

from __future__ import annotations

import argparse
import json
import math
import sys
from pathlib import Path

import bpy
from mathutils import Vector


def parse_args() -> argparse.Namespace:
    argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    parser = argparse.ArgumentParser(description="Render Elevate schematic master plan")
    parser.add_argument("--engine", default="BLENDER_EEVEE", choices=["BLENDER_EEVEE", "CYCLES"])
    parser.add_argument("--samples", type=int, default=24)
    parser.add_argument("--width", type=int, default=1440)
    parser.add_argument("--height", type=int, default=810)
    parser.add_argument("--frames", type=int, default=0, help="Turntable frames to render (0 = hero still only)")
    return parser.parse_args(argv)


def configure_render_engine(scene: bpy.types.Scene, engine: str, samples: int) -> str:
    scene.render.engine = engine
    if engine == "CYCLES":
        scene.cycles.samples = samples
        scene.cycles.use_denoising = True
        prefs = bpy.context.preferences.addons["cycles"].preferences
        prefs.compute_device_type = "METAL"
        prefs.refresh_devices()
        metal_available = any(d.type == "METAL" for d in prefs.devices)
        if metal_available:
            for d in prefs.devices:
                d.use = d.type == "METAL"
            scene.cycles.device = "GPU"
            return "CYCLES_METAL_GPU"
        scene.cycles.device = "CPU"
        return "CYCLES_CPU"
    scene.eevee.taa_render_samples = max(16, samples)
    return "BLENDER_EEVEE"


def setup_studio_lighting(scene: bpy.types.Scene) -> bpy.types.Object:
    world = bpy.data.worlds.new("ElevateEditorialWorld")
    if not world.use_nodes:
        world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    if bg:
        bg.inputs["Color"].default_value = (0.088, 0.140, 0.118, 1.0)
        bg.inputs["Strength"].default_value = 0.9
    scene.world = world

    sun_data = bpy.data.lights.new("ElevateSun", type="SUN")
    sun_data.energy = 3.2
    sun_data.color = (1.0, 0.894, 0.741)
    sun_data.angle = math.radians(2.5)
    sun_obj = bpy.data.objects.new("ElevateSun", sun_data)
    sun_obj.location = (35.0, -40.0, 80.0)
    sun_obj.rotation_euler = (math.radians(42), math.radians(15), math.radians(32))
    scene.collection.objects.link(sun_obj)

    fill_data = bpy.data.lights.new("ElevateSkyFill", type="AREA")
    fill_data.energy = 2400.0
    fill_data.size = 65.0
    fill_data.color = (0.85, 0.91, 0.89)
    fill_obj = bpy.data.objects.new("ElevateSkyFill", fill_data)
    fill_obj.location = (-45.0, 45.0, 75.0)
    direction = Vector((0.0, 0.0, 14.0)) - fill_obj.location
    fill_obj.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
    scene.collection.objects.link(fill_obj)

    cam_data = bpy.data.cameras.new("MasterCamera")
    cam_data.lens = 38.0
    cam_data.clip_end = 1200.0
    cam_obj = bpy.data.objects.new("MasterCamera", cam_data)
    cam_obj.location = (175.0, -210.0, 155.0)
    target = Vector((0.0, 0.0, 44.0))
    cam_obj.rotation_euler = (target - cam_obj.location).to_track_quat("-Z", "Y").to_euler()
    scene.collection.objects.link(cam_obj)
    scene.camera = cam_obj
    return cam_obj


def main() -> None:
    args = parse_args()
    repo_root = Path(__file__).resolve().parents[2]
    blend_path = repo_root / "models" / "source" / "elevate_master_schematic.blend"
    hero_out = repo_root / "cinematic" / "renders" / "elevate_master_hero.png"
    frames_dir = repo_root / "cinematic" / "renders" / "frames"

    if not blend_path.is_file():
        raise FileNotFoundError(f"Missing master blend file: {blend_path}")

    hero_out.parent.mkdir(parents=True, exist_ok=True)
    bpy.ops.wm.open_mainfile(filepath=str(blend_path))
    scene = bpy.context.scene

    active_backend = configure_render_engine(scene, args.engine, args.samples)
    cam_obj = setup_studio_lighting(scene)

    scene.render.resolution_x = args.width
    scene.render.resolution_y = args.height
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "PNG"
    scene.render.filepath = str(hero_out)
    bpy.ops.render.render(write_still=True)

    rendered_frames = 0
    if args.frames > 0:
        frames_dir.mkdir(parents=True, exist_ok=True)
        radius = 128.0
        target = Vector((0.0, 0.0, 16.0))
        scene.render.resolution_x = 960
        scene.render.resolution_y = 540
        for idx in range(args.frames):
            angle = (idx / args.frames) * math.pi * 2.0 + math.radians(38.0)
            cam_obj.location = (
                radius * math.cos(angle),
                -radius * math.sin(angle),
                74.0,
            )
            cam_obj.rotation_euler = (
                target - cam_obj.location
            ).to_track_quat("-Z", "Y").to_euler()
            frame_path = frames_dir / f"turntable_{idx:04d}.png"
            scene.render.filepath = str(frame_path)
            bpy.ops.render.render(write_still=True)
            rendered_frames += 1

    report = {
        "backend": active_backend,
        "heroRenderPath": str(hero_out),
        "heroRenderBytes": hero_out.stat().st_size,
        "turntableFramesRendered": rendered_frames,
    }
    print("BLENDER_RENDER_JSON:" + json.dumps(report))


if __name__ == "__main__":
    main()
