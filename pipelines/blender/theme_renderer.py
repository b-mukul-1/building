"""Offline Blender Cycles reference renderer for the 4 interior residence themes.

Loads `models/source/elevate_apartment_3c.blend`, applies theme-specific PBR materials &
lighting onto existing named material slots, and renders 960x540 Cycles CPU references into
`public/assets/renders/themes/theme_01..04.png` (and `cinematic/renders/themes/`).
"""

from __future__ import annotations

import argparse
import json
import math
import shutil
import sys
from pathlib import Path

import bpy
from mathutils import Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
from common import MODELS_SOURCE_DIR, RENDERS_DIR, REPO_ROOT

PUBLIC_THEMES_DIR = REPO_ROOT / "public" / "assets" / "renders" / "themes"
RENDERS_THEMES_DIR = RENDERS_DIR / "themes"

THEME_SPECS = [
    {
        "id": "modern_reserve",
        "file": "theme_01_modern_reserve.png",
        "mood": "daylight",
        "mats": {
            "Mat_BottochinoMarble": ((0.76, 0.72, 0.64, 1.0), 0.18),
            "Mat_EuropeanOak": ((0.35, 0.25, 0.16, 1.0), 0.40),
            "Mat_AptWallInt": ((0.89, 0.87, 0.82, 1.0), 0.76),
            "Mat_AptWallExt": ((0.88, 0.85, 0.80, 1.0), 0.78),
            "Mat_TaupeLacquer": ((0.36, 0.32, 0.28, 1.0), 0.34),
            "Mat_AmericanWalnut": ((0.16, 0.09, 0.05, 1.0), 0.36),
            "Mat_CalacattaQuartz": ((0.90, 0.89, 0.86, 1.0), 0.14),
            "Mat_BoucleLinen": ((0.64, 0.60, 0.52, 1.0), 0.88),
            "Mat_SageVelvet": ((0.22, 0.30, 0.23, 1.0), 0.86),
            "Mat_SheerCurtain": ((0.92, 0.90, 0.84, 1.0), 0.84),
        },
        "lamp_em": 2.4,
    },
    {
        "id": "timeless_luxury",
        "file": "theme_02_timeless_luxury.png",
        "mood": "evening",
        "mats": {
            "Mat_BottochinoMarble": ((0.91, 0.90, 0.87, 1.0), 0.14),
            "Mat_EuropeanOak": ((0.25, 0.14, 0.08, 1.0), 0.34),
            "Mat_AptWallInt": ((0.94, 0.92, 0.88, 1.0), 0.68),
            "Mat_AptWallExt": ((0.92, 0.90, 0.86, 1.0), 0.70),
            "Mat_TaupeLacquer": ((0.25, 0.14, 0.08, 1.0), 0.32),
            "Mat_AmericanWalnut": ((0.22, 0.12, 0.06, 1.0), 0.30),
            "Mat_CalacattaQuartz": ((0.82, 0.76, 0.66, 1.0), 0.16),
            "Mat_BoucleLinen": ((0.44, 0.22, 0.11, 1.0), 0.44),
            "Mat_SageVelvet": ((0.76, 0.66, 0.50, 1.0), 0.78),
            "Mat_SheerCurtain": ((0.81, 0.74, 0.62, 1.0), 0.60),
        },
        "lamp_em": 5.2,
    },
    {
        "id": "nordic_serenity",
        "file": "theme_03_nordic_serenity.png",
        "mood": "nordic",
        "mats": {
            "Mat_BottochinoMarble": ((0.72, 0.61, 0.48, 1.0), 0.44),
            "Mat_EuropeanOak": ((0.74, 0.64, 0.50, 1.0), 0.44),
            "Mat_AptWallInt": ((0.89, 0.91, 0.88, 1.0), 0.80),
            "Mat_AptWallExt": ((0.88, 0.90, 0.87, 1.0), 0.80),
            "Mat_TaupeLacquer": ((0.78, 0.71, 0.60, 1.0), 0.45),
            "Mat_AmericanWalnut": ((0.64, 0.54, 0.40, 1.0), 0.42),
            "Mat_CalacattaQuartz": ((0.84, 0.82, 0.78, 1.0), 0.34),
            "Mat_BoucleLinen": ((0.83, 0.80, 0.74, 1.0), 0.90),
            "Mat_SageVelvet": ((0.46, 0.56, 0.50, 1.0), 0.88),
            "Mat_SheerCurtain": ((0.95, 0.94, 0.90, 1.0), 0.88),
        },
        "lamp_em": 1.8,
    },
    {
        "id": "midnight_residence",
        "file": "theme_04_midnight_residence.png",
        "mood": "midnight",
        "mats": {
            "Mat_BottochinoMarble": ((0.14, 0.15, 0.17, 1.0), 0.48),
            "Mat_EuropeanOak": ((0.10, 0.10, 0.12, 1.0), 0.42),
            "Mat_AptWallInt": ((0.33, 0.30, 0.27, 1.0), 0.76),
            "Mat_AptWallExt": ((0.28, 0.26, 0.24, 1.0), 0.76),
            "Mat_TaupeLacquer": ((0.09, 0.09, 0.10, 1.0), 0.38),
            "Mat_AmericanWalnut": ((0.08, 0.08, 0.09, 1.0), 0.36),
            "Mat_CalacattaQuartz": ((0.07, 0.08, 0.09, 1.0), 0.14),
            "Mat_BoucleLinen": ((0.14, 0.16, 0.20, 1.0), 0.84),
            "Mat_SageVelvet": ((0.44, 0.34, 0.20, 1.0), 0.80),
            "Mat_SheerCurtain": ((0.18, 0.19, 0.22, 1.0), 0.88),
        },
        "lamp_em": 6.4,
    },
]


def _set_bsdf(mat_name: str, rgba: tuple[float, float, float, float], rough: float) -> None:
    mat = bpy.data.materials.get(mat_name)
    if not mat or not mat.use_nodes:
        return
    nt = mat.node_tree
    bsdf = next((n for n in nt.nodes if n.type == "BSDF_PRINCIPLED"), None)
    if bsdf is None:
        return
    bsdf.inputs["Roughness"].default_value = rough
    if "Base Color" in bsdf.inputs:
        bsdf.inputs["Base Color"].default_value = rgba
    # Also tint MixRGB/ColorRamp if procedural texture drives Base Color
    for link in list(bsdf.inputs["Base Color"].links):
        src = link.from_node
        if src.type == "VALTORGB" and hasattr(src, "color_ramp") and len(src.color_ramp.elements) >= 2:
            src.color_ramp.elements[0].color = rgba
            src.color_ramp.elements[1].color = (
                min(1.0, rgba[0] * 1.12),
                min(1.0, rgba[1] * 1.12),
                min(1.0, rgba[2] * 1.12),
                1.0,
            )


def _setup_mood(mood: str) -> None:
    scene = bpy.context.scene
    for obj in list(scene.objects):
        if obj.type == "LIGHT":
            bpy.data.objects.remove(obj, do_unlink=True)

    world = scene.world or bpy.data.worlds.new("ThemeSky")
    scene.world = world
    if not world.use_nodes:
        world.use_nodes = True
    nt = world.node_tree
    nt.nodes.clear()
    bg = nt.nodes.new("ShaderNodeBackground")
    out = nt.nodes.new("ShaderNodeOutputWorld")
    nt.links.new(bg.outputs["Background"], out.inputs["Surface"])

    if mood == "midnight":
        bg.inputs["Color"].default_value = (0.04, 0.05, 0.08, 1.0)
        bg.inputs["Strength"].default_value = 0.25
        scene.view_settings.exposure = -0.20
        sun_e, sun_c, elev = 0.35, (0.62, 0.72, 1.0), 8.0
    elif mood == "evening":
        bg.inputs["Color"].default_value = (0.28, 0.22, 0.20, 1.0)
        bg.inputs["Strength"].default_value = 0.32
        scene.view_settings.exposure = -0.35
        sun_e, sun_c, elev = 2.6, (1.0, 0.70, 0.44), 11.0
    elif mood == "nordic":
        bg.inputs["Color"].default_value = (0.68, 0.76, 0.84, 1.0)
        bg.inputs["Strength"].default_value = 0.58
        scene.view_settings.exposure = -0.55
        sun_e, sun_c, elev = 2.1, (0.98, 0.99, 1.0), 38.0
    else:
        bg.inputs["Color"].default_value = (0.58, 0.64, 0.72, 1.0)
        bg.inputs["Strength"].default_value = 0.45
        scene.view_settings.exposure = -0.45
        sun_e, sun_c, elev = 2.9, (1.0, 0.94, 0.84), 34.0

    sd = bpy.data.lights.new("Theme_Sun", type="SUN")
    sd.energy = sun_e
    sd.color = sun_c
    so = bpy.data.objects.new("Theme_Sun", sd)
    so.rotation_euler = (math.radians(90.0 - elev), 0.0, math.radians(145.0))
    scene.collection.objects.link(so)

    for lname, loc, en, col in [
        ("Fill_Living", (0.45, 2.2, 2.75), 140.0 if mood != "midnight" else 185.0, (1.0, 0.86, 0.68)),
        ("Fill_Dining", (0.35, -0.3, 2.65), 150.0 if mood != "midnight" else 160.0, (1.0, 0.88, 0.72)),
        ("Fill_Kitchen", (-3.2, -2.9, 2.65), 115.0 if mood != "midnight" else 135.0, (1.0, 0.92, 0.82)),
    ]:
        pd = bpy.data.lights.new(lname, type="POINT")
        pd.energy = en
        pd.color = col
        pd.shadow_soft_size = 0.45
        po = bpy.data.objects.new(lname, pd)
        po.location = loc
        po.visible_glossy = False
        po.visible_transmission = False
        scene.collection.objects.link(po)


def render_themes(samples: int = 18) -> list[dict]:
    blend_file = MODELS_SOURCE_DIR / "elevate_apartment_3c.blend"
    if not blend_file.exists():
        raise FileNotFoundError(f"Missing {blend_file}")

    PUBLIC_THEMES_DIR.mkdir(parents=True, exist_ok=True)
    RENDERS_THEMES_DIR.mkdir(parents=True, exist_ok=True)

    bpy.ops.wm.open_mainfile(filepath=str(blend_file))
    ceil_obj = bpy.data.objects.get("Apt3C_Ceiling")
    if ceil_obj is not None:
        ceil_obj.hide_render = False
        ceil_obj.hide_viewport = False

    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = samples
    scene.cycles.use_adaptive_sampling = True
    scene.cycles.use_denoising = True
    scene.render.resolution_x = 960
    scene.render.resolution_y = 540
    scene.render.image_settings.file_format = "PNG"
    scene.view_settings.view_transform = "AgX"

    cam_obj = scene.camera or bpy.data.objects.new("Theme_Cam", bpy.data.cameras.new("Theme_Cam"))
    if cam_obj.name not in scene.collection.objects:
        scene.collection.objects.link(cam_obj)
        scene.camera = cam_obj
    # Look diagonally across Dining Table -> Sectional Sofa -> Open Kitchen & North Terrace Sliders
    eye = Vector((-0.85, -2.05, 1.58))
    tgt = Vector((0.35, 3.35, 1.18))
    cam_obj.location = eye
    cam_obj.rotation_euler = (tgt - eye).to_track_quat("-Z", "Y").to_euler()
    cam_obj.data.lens = 20.0

    results = []
    for spec in THEME_SPECS:
        for mat_name, (rgba, rough) in spec["mats"].items():
            _set_bsdf(mat_name, rgba, rough)
        lamp = bpy.data.materials.get("Mat_WarmBrassLamp")
        if lamp and lamp.use_nodes:
            bsdf = next((n for n in lamp.node_tree.nodes if n.type == "BSDF_PRINCIPLED"), None)
            if bsdf and "Emission Strength" in bsdf.inputs:
                bsdf.inputs["Emission Strength"].default_value = spec["lamp_em"]
        _setup_mood(spec["mood"])

        pub_out = PUBLIC_THEMES_DIR / spec["file"]
        ren_out = RENDERS_THEMES_DIR / spec["file"]
        scene.render.filepath = str(pub_out)
        bpy.ops.render.render(write_still=True)
        shutil.copy2(pub_out, ren_out)
        results.append({"id": spec["id"], "file": str(pub_out.relative_to(REPO_ROOT)), "bytes": pub_out.stat().st_size})
        print(f"[theme_renderer] {spec['file']} ({pub_out.stat().st_size:,} B)", flush=True)

    return results


def main() -> None:
    argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else sys.argv[1:]
    parser = argparse.ArgumentParser()
    parser.add_argument("--samples", type=int, default=18)
    args = parser.parse_args(argv)
    out = render_themes(samples=args.samples)
    print("[theme_renderer]", json.dumps(out, indent=2))


if __name__ == "__main__":
    main()
