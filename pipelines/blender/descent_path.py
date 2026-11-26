"""Blender camera path generator + 7-stage Cycles CPU opening descent renderer.

Generates:
1. website/data/descent-path.json & cinematic/storyboards/opening_descent_path.json
   containing the continuous 7-stage curve waypoints in Three.js Y-up coordinates
   AND stage editorial copy / HUD metadata.
2. cinematic/renders/descent/descent_01..07.png
   Compositing City + Sector 59 + Detailed Elevate GLB geometry together in Blender
   and rendering Cycles CPU (denoised 1280x720) reference views along the trajectory.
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
from common import (
    CINEMATIC_DIR,
    MODELS_RAW_DIR,
    RENDERS_DIR,
    REPO_ROOT,
    ensure_clean_scene,
)
from geometry_utils import add_box_to_bmesh, finalize_bmesh_to_mesh, link_object
from materials import _get_or_create_material


DESCENT_STORYBOARD = [
    {
        "stage": 1,
        "progress": 0.00,
        "slug": "city-aerial",
        "eyebrow": "01 / GURUGRAM CITY MATRIX",
        "title": "Across the Aravalli foothills.",
        "caption": "Copernicus DEM 90m topography sweeping from Gurugram's plains toward Sector 59, Rapid Metro, and Golf Course Road.",
        "camThree": [-1120.0, 680.0, 1720.0],
        "targetThree": [-100.0, 35.0, -1450.0],
        "fov": 38,
        "visibleScales": ["city", "sector59", "elevate"],
        "renderFile": "descent_01_city_aerial.png",
    },
    {
        "stage": 2,
        "progress": 0.17,
        "slug": "neighbourhood-infra",
        "eyebrow": "02 / INFRASTRUCTURE CORRIDOR",
        "title": "Linked to Golf Course Extension.",
        "caption": "Verified OpenStreetMap arterials, Rapid Metro spine (Sector 55-56 terminus 1.56 km north), and Sector 58-62 urban grain.",
        "camThree": [-340.0, 460.0, 920.0],
        "targetThree": [-20.0, 36.0, -320.0],
        "fov": 38,
        "visibleScales": ["city", "sector59", "elevate"],
        "renderFile": "descent_02_neighbourhood_infra.png",
    },
    {
        "stage": 3,
        "progress": 0.34,
        "slug": "site-approach",
        "eyebrow": "03 / SECTOR 59 APPROACH",
        "title": "Rising above the neighbourhood.",
        "caption": "Approaching 1,568 mapped Sector 59/60 buildings as Elevate's stepped H-wing silhouettes emerge above surrounding rooftops.",
        "camThree": [195.0, 268.0, 425.0],
        "targetThree": [0.0, 42.0, 0.0],
        "fov": 38,
        "visibleScales": ["city", "sector59", "elevate"],
        "renderFile": "descent_03_approach_elevate.png",
    },
    {
        "stage": 4,
        "progress": 0.50,
        "slug": "boundary-reveal",
        "eyebrow": "04 / ENVELOPE & FRONTAGE",
        "title": "7.782 acres along the 60m corridor.",
        "caption": "Schematic site boundary calibrated to HRERA A-01: 153.76 m North sector-road frontage, 12 m service flank, and 6 m West revenue rasta.",
        "camThree": [196.0, 236.0, -276.0],
        "targetThree": [0.0, 34.0, 0.0],
        "fov": 38,
        "visibleScales": ["city", "sector59", "elevate"],
        "renderFile": "descent_04_boundary_reveal.png",
    },
    {
        "stage": 5,
        "progress": 0.67,
        "slug": "five-tower-reveal",
        "eyebrow": "05 / RBTA × ARCOP COMPOSITION",
        "title": "Five stepped residential towers.",
        "caption": "Towers E & A flanking the North entry court, Towers D & B framing the water spine, and Tower C anchoring the tranquil South axis.",
        "camThree": [-174.0, 146.0, -238.0],
        "targetThree": [0.0, 52.0, 8.0],
        "fov": 38,
        "visibleScales": ["city", "sector59", "elevate"],
        "renderFile": "descent_05_five_towers.png",
    },
    {
        "stage": 6,
        "progress": 0.84,
        "slug": "courtyard-amenities",
        "eyebrow": "06 / VEHICLE-FREE HEART",
        "title": "Water spine, arcade & sanctuary.",
        "caption": "Gliding above the Social Club past the 47.95 m Central Water Spine, Cascading Waterfall, Active Club pool, and stone-clad pedestrian arcade.",
        "camThree": [8.0, 28.0, -54.0],
        "targetThree": [0.0, 9.0, 24.0],
        "fov": 42,
        "visibleScales": ["city", "sector59", "elevate"],
        "renderFile": "descent_06_amenities_courtyard.png",
    },
    {
        "stage": 7,
        "progress": 1.00,
        "slug": "interactive-explore",
        "eyebrow": "07 / INTERACTIVE SPATIAL STUDIO",
        "title": "Select any tower, floor or apartment.",
        "caption": "Continuous handoff to interactive orbit controls: inspect 163 floor objects, trigger vertical disassembly, test daylight/dusk, and verify area tables.",
        "camThree": [175.0, 155.0, 210.0],
        "targetThree": [0.0, 44.0, 0.0],
        "fov": 38,
        "visibleScales": ["city", "sector59", "elevate"],
        "renderFile": "descent_07_interactive_explore.png",
    },
]

# Smooth courtyard exit transition knot between Stage 6 (t=0.84) and Stage 7 (t=1.00)
# so the Catmull-Rom curve clears Tower B & Tower C cleanly while climbing out.
CURVE_WAYPOINTS = [
    {"t": 0.00, "camThree": [-1120.0, 680.0, 1720.0], "targetThree": [-100.0, 35.0, -1450.0]},
    {"t": 0.17, "camThree": [-340.0, 460.0, 920.0], "targetThree": [-20.0, 36.0, -320.0]},
    {"t": 0.34, "camThree": [195.0, 268.0, 425.0], "targetThree": [0.0, 42.0, 0.0]},
    {"t": 0.50, "camThree": [196.0, 236.0, -276.0], "targetThree": [0.0, 34.0, 0.0]},
    {"t": 0.67, "camThree": [-174.0, 146.0, -238.0], "targetThree": [0.0, 52.0, 8.0]},
    {"t": 0.84, "camThree": [8.0, 28.0, -54.0], "targetThree": [0.0, 9.0, 24.0]},
    {"t": 0.92, "camThree": [92.0, 96.0, 86.0], "targetThree": [0.0, 34.0, 0.0]},
    {"t": 1.00, "camThree": [175.0, 155.0, 210.0], "targetThree": [0.0, 44.0, 0.0]},
]


def export_descent_json() -> None:
    payload = {
        "schemaVersion": "1.0.0",
        "coordinateSystem": "Three.js Y-up meters relative to site datum 244.0m AMSL (North = -Z)",
        "stages": DESCENT_STORYBOARD,
        "curveWaypoints": CURVE_WAYPOINTS,
    }
    text = json.dumps(payload, indent=2) + "\n"
    storyboard_dir = CINEMATIC_DIR / "storyboards"
    storyboard_dir.mkdir(parents=True, exist_ok=True)
    (storyboard_dir / "opening_descent_path.json").write_text(text, encoding="utf-8")
    (REPO_ROOT / "website" / "data" / "descent-path.json").write_text(text, encoding="utf-8")
    print("[descent_path] Exported 7-stage storyboard & curve waypoints JSON.")


def three_to_blender(pos: list[float]) -> tuple[float, float, float]:
    # Three.js (x, y_up, z_south) -> Blender (x, -z_south, y_up)
    return (float(pos[0]), -float(pos[2]), float(pos[1]))


def setup_world_sky_city(elevation_deg: float = 26.0, azimuth_deg: float = 135.0) -> None:
    scene = bpy.context.scene
    world = bpy.data.worlds.new("ElevateCitySky")
    scene.world = world
    if not world.use_nodes:
        world.use_nodes = True
    nt = world.node_tree
    nt.nodes.clear()

    bg = nt.nodes.new("ShaderNodeBackground")
    bg.inputs["Strength"].default_value = 0.25
    sky = nt.nodes.new("ShaderNodeTexSky")
    available_sky_types = [i.identifier for i in sky.bl_rna.properties["sky_type"].enum_items]
    if "MULTIPLE_SCATTERING" in available_sky_types:
        sky.sky_type = "MULTIPLE_SCATTERING"
    elif "SINGLE_SCATTERING" in available_sky_types:
        sky.sky_type = "SINGLE_SCATTERING"
    else:
        sky.sky_type = "PREETHAM"

    if hasattr(sky, "sun_elevation"):
        sky.sun_elevation = math.radians(elevation_deg)
    if hasattr(sky, "sun_rotation"):
        sky.sun_rotation = math.radians(azimuth_deg)
    if hasattr(sky, "altitude"):
        sky.altitude = 244.0
    if hasattr(sky, "air_density"):
        sky.air_density = 1.2
    if hasattr(sky, "dust_density"):
        sky.dust_density = 1.4

    out = nt.nodes.new("ShaderNodeOutputWorld")
    nt.links.new(sky.outputs["Color"], bg.inputs["Color"])
    nt.links.new(bg.outputs["Background"], out.inputs["Surface"])


def point_camera_at(cam_obj: bpy.types.Object, eye: tuple[float, float, float], target: tuple[float, float, float]) -> None:
    cam_obj.location = Vector(eye)
    direction = Vector(target) - cam_obj.location
    cam_obj.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()


def render_descent_frames(samples: int = 24) -> list[dict]:
    ensure_clean_scene()
    setup_world_sky_city()

    # Load all three GLBs into one unified Cycles composition
    for glb_name in (
        "elevate_city_gurugram.glb",
        "elevate_sector59_context.glb",
        "elevate_master_detailed.glb",
    ):
        glb_path = MODELS_RAW_DIR / glb_name
        if not glb_path.exists():
            raise FileNotFoundError(f"Missing {glb_path}")
        bpy.ops.import_scene.gltf(filepath=str(glb_path))

    # Hide schematic Site_Terrain_Horizon inside elevate_master_detailed so Copernicus DEM shows cleanly!
    horizon = bpy.data.objects.get("Site_Terrain_Horizon")
    if horizon:
        horizon.hide_render = True
        horizon.hide_viewport = True

    # Add glowing champagne 7.782-acre perimeter frame at z = 0.65m (visible primarily in Stage 4 reference)
    mat_bnd, _, bsdf_bnd = _get_or_create_material("Mat_BoundaryHighlight")
    bsdf_bnd.inputs["Base Color"].default_value = (0.85, 0.72, 0.45, 1.0)
    bsdf_bnd.inputs["Emission Color"].default_value = (0.85, 0.72, 0.45, 1.0)
    bsdf_bnd.inputs["Emission Strength"].default_value = 3.2
    import bmesh
    bm_bnd = bmesh.new()
    # Envelope around parcel in Blender coords (Y-north = -Z-three): North=+84..+90, South=-92, X=+-89
    add_box_to_bmesh(bm_bnd, (180.0, 2.0, 1.2), (0.0, 87.0, 0.7), rot_z=math.radians(2.0))
    add_box_to_bmesh(bm_bnd, (180.0, 2.0, 1.2), (0.0, -92.0, 0.7))
    add_box_to_bmesh(bm_bnd, (2.0, 179.0, 1.2), (-89.0, -2.5, 0.7))
    add_box_to_bmesh(bm_bnd, (2.0, 182.0, 1.2), (89.0, -1.0, 0.7))
    bnd_mesh = finalize_bmesh_to_mesh(bm_bnd, "Mesh_Parcel_Boundary", [mat_bnd])
    bnd_obj = link_object("Site_Boundary_Highlight", bnd_mesh, (0.0, 0.0, 0.0))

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
    try:
        scene.view_settings.look = "AgX - Medium Contrast"
    except TypeError:
        pass
    scene.view_settings.exposure = -1.15

    sun_data = bpy.data.lights.new("Descent_Sun", type="SUN")
    sun_data.energy = 2.6
    sun_data.color = (1.0, 0.92, 0.80)
    sun_data.angle = math.radians(1.6)
    sun_obj = bpy.data.objects.new("Descent_Sun", sun_data)
    scene.collection.objects.link(sun_obj)
    sun_dir = Vector((0.0, 0.0, 0.0)) - Vector((120.0, 85.0, 105.0))
    sun_obj.rotation_euler = sun_dir.to_track_quat("-Z", "Y").to_euler()

    cam_data = bpy.data.cameras.new("Descent_Camera")
    cam_data.clip_start = 1.0
    cam_data.clip_end = 20000.0
    cam_obj = bpy.data.objects.new("Descent_Camera", cam_data)
    scene.collection.objects.link(cam_obj)
    scene.camera = cam_obj

    out_dir = RENDERS_DIR / "descent"
    out_dir.mkdir(parents=True, exist_ok=True)

    rendered: list[dict] = []
    for stage in DESCENT_STORYBOARD:
        eye = three_to_blender(stage["camThree"])
        target = three_to_blender(stage["targetThree"])
        cam_data.lens = 35.0 if stage["fov"] == 38 else 29.0
        point_camera_at(cam_obj, eye, target)

        # Highlight parcel boundary prominently in Stages 3-4
        bnd_obj.hide_render = stage["stage"] not in (3, 4)

        out_path = out_dir / stage["renderFile"]
        scene.render.filepath = str(out_path)
        bpy.ops.render.render(write_still=True)
        rendered.append({"stage": stage["stage"], "file": str(out_path.relative_to(REPO_ROOT)), "bytes": out_path.stat().st_size})
        print(f"[descent_render] Stage {stage['stage']} -> {out_path.name} ({out_path.stat().st_size:,} B)", flush=True)

    return rendered


def main() -> None:
    argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else sys.argv[1:]
    parser = argparse.ArgumentParser()
    parser.add_argument("--samples", type=int, default=22)
    parser.add_argument("--export-only", action="store_true")
    args = parser.parse_args(argv)

    export_descent_json()
    if not args.export_only:
        render_descent_frames(samples=args.samples)


if __name__ == "__main__":
    main()
