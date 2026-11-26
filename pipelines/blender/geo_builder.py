"""Procedural multiscale Blender geographic builder for Conscient x Hines Elevate.

Generates two georeferenced GLB/Blend architectural backdrop assemblies around the
Elevate site pin (28.409367, 77.10596, Sector 59 datum 244.0m AMSL):

1. models/source/elevate_city_gurugram.blend -> models/raw/elevate_city_gurugram.glb
   ~13 km x 13 km Copernicus DEM topography (plains vs Aravalli ridge relief),
   motorway/trunk/primary/secondary arterials, Rapid Metro spine, golf courses,
   and nature reserves / city parks.

2. models/source/elevate_sector59_context.blend -> models/raw/elevate_sector59_context.glb
   ~3.2 km x 3.2 km fine Copernicus DEM topography around Sector 59 (smoothly
   leveled across Elevate's immediate 7.782-acre parcel), 1,568 OSM building
   extrusions, 943 Sector 59/58/60/61/62 street corridors, green belts & water bodies.

Blender uses Z-up (+Y = North). glTF 2.0 export converts cleanly to Three.js Y-up
(x, z_up, -y_north), matching Elevate_Master_*.glb to centimeter accuracy.
"""

from __future__ import annotations

import json
import math
import sys
from pathlib import Path

import bmesh
import bpy
from mathutils import Vector
from mathutils.geometry import tessellate_polygon

sys.path.insert(0, str(Path(__file__).resolve().parent))
from common import MODELS_RAW_DIR, MODELS_SOURCE_DIR, REPO_ROOT, ensure_clean_scene, save_blend_and_export_glb
from geometry_utils import add_box_to_bmesh, finalize_bmesh_to_mesh, link_object
from materials import _add_procedural_noise_bump, _get_or_create_material


GEO_CACHE_PATH = REPO_ROOT / "research" / "data" / "geo-geometry-cache.json"


def build_geo_materials() -> dict[str, bpy.types.Material]:
    """Create moody editorial studio materials for city & Sector 59 geography.

    Keeps Base Color unlinked on Principled BSDF so glTF 2.0 exports exact sRGB/linear
    hues to Three.js while procedural Noise drives subtle Cycles micro-bump.
    """
    mats: dict[str, bpy.types.Material] = {}

    specs = [
        ("city_plains", "Mat_CityPlains", (0.034, 0.052, 0.040, 1.0), (0.046, 0.068, 0.050, 1.0), 0.94, 0.0, 0.22),
        ("city_ridge", "Mat_AravalliRidge", (0.068, 0.090, 0.046, 1.0), (0.094, 0.118, 0.062, 1.0), 0.90, 0.0, 0.30),
        ("city_green", "Mat_CityGreenBelt", (0.028, 0.105, 0.038, 1.0), (0.046, 0.145, 0.055, 1.0), 0.85, 0.0, 0.18),
        ("city_arterial", "Mat_CityArterial", (0.022, 0.025, 0.025, 1.0), (0.034, 0.038, 0.037, 1.0), 0.80, 0.04, 0.10),
        ("city_secondary", "Mat_CitySecondaryRoad", (0.028, 0.032, 0.031, 1.0), (0.042, 0.046, 0.044, 1.0), 0.86, 0.0, 0.08),
        ("city_metro", "Mat_RapidMetroSpine", (0.640, 0.510, 0.240, 1.0), (0.760, 0.620, 0.320, 1.0), 0.32, 0.62, 0.05),
        ("s59_ground", "Mat_Sector59Ground", (0.038, 0.058, 0.043, 1.0), (0.052, 0.075, 0.055, 1.0), 0.92, 0.0, 0.20),
        ("s59_road", "Mat_Sector59Street", (0.024, 0.027, 0.026, 1.0), (0.036, 0.040, 0.038, 1.0), 0.84, 0.0, 0.10),
        ("s59_water", "Mat_Sector59Water", (0.045, 0.220, 0.255, 1.0), (0.080, 0.295, 0.325, 1.0), 0.08, 0.18, 0.10),
        ("bldg_high", "Mat_ContextHighrise", (0.215, 0.220, 0.202, 1.0), (0.265, 0.270, 0.246, 1.0), 0.68, 0.06, 0.08),
        ("bldg_mid", "Mat_ContextMidrise", (0.175, 0.182, 0.165, 1.0), (0.215, 0.222, 0.200, 1.0), 0.76, 0.04, 0.10),
        ("bldg_low", "Mat_ContextLowrise", (0.138, 0.144, 0.130, 1.0), (0.172, 0.178, 0.160, 1.0), 0.82, 0.02, 0.12),
        ("bldg_glass", "Mat_ContextCommercial", (0.095, 0.175, 0.195, 1.0), (0.125, 0.215, 0.240, 1.0), 0.22, 0.45, 0.04),
    ]

    for key, mat_name, col_a, col_b, rough, metal, bump_str in specs:
        mat, nt, bsdf = _get_or_create_material(mat_name)
        bsdf.inputs["Roughness"].default_value = rough
        bsdf.inputs["Metallic"].default_value = metal
        _add_procedural_noise_bump(
            nt, bsdf, scale=1.4, detail=5.0, strength=bump_str, color_a=col_a, color_b=col_b
        )
        mats[key] = mat

    return mats


def _bilinear_sample_grid(grid_rows: list[list[list[float]]], xe: float, yn: float) -> float:
    """Fast bilinear terrain Z lookup from cached [rows][cols] = [x, y, z] array."""
    rows = len(grid_rows)
    cols = len(grid_rows[0])
    x_min = grid_rows[0][0][0]
    x_max = grid_rows[0][-1][0]
    y_min = grid_rows[0][0][1]
    y_max = grid_rows[-1][0][1]

    fx = ((xe - x_min) / max(x_max - x_min, 1e-6)) * (cols - 1)
    fy = ((yn - y_min) / max(y_max - y_min, 1e-6)) * (rows - 1)
    fx = max(0.0, min(cols - 1.0001, fx))
    fy = max(0.0, min(rows - 1.0001, fy))

    c0, r0 = int(fx), int(fy)
    c1, r1 = min(c0 + 1, cols - 1), min(r0 + 1, rows - 1)
    tx, ty = fx - c0, fy - r0

    z00 = grid_rows[r0][c0][2]
    z01 = grid_rows[r0][c1][2]
    z10 = grid_rows[r1][c0][2]
    z11 = grid_rows[r1][c1][2]
    return z00 * (1 - tx) * (1 - ty) + z01 * tx * (1 - ty) + z10 * (1 - tx) * ty + z11 * tx * ty


def _add_dem_surface(
    bm: bmesh.types.BMesh,
    src_rows: list[list[list[float]]],
    subdiv_factor: int,
    plain_mat_idx: int,
    ridge_mat_idx: int | None = None,
    ridge_threshold_m: float = 16.0,
    cutout_half_box: float | None = None,
) -> None:
    """Build triangulated/quad terrain mesh bilinearly upsampled from DEM grid."""
    r_count = (len(src_rows) - 1) * subdiv_factor + 1
    c_count = (len(src_rows[0]) - 1) * subdiv_factor + 1

    x_min, x_max = src_rows[0][0][0], src_rows[0][-1][0]
    y_min, y_max = src_rows[0][0][1], src_rows[-1][0][1]

    grid_verts: list[list[bmesh.types.BMVert]] = []
    grid_zs: list[list[float]] = []

    for r in range(r_count):
        v_row = []
        z_row = []
        y = y_min + (y_max - y_min) * (r / (r_count - 1))
        for c in range(c_count):
            x = x_min + (x_max - x_min) * (c / (c_count - 1))
            z = _bilinear_sample_grid(src_rows, x, y)
            if cutout_half_box and abs(x) < cutout_half_box and abs(y) < cutout_half_box:
                z = min(z, -1.6)
            v = bm.verts.new((x, y, z))
            v_row.append(v)
            z_row.append(z)
        grid_verts.append(v_row)
        grid_zs.append(z_row)

    bm.verts.ensure_lookup_table()
    for r in range(r_count - 1):
        for c in range(c_count - 1):
            cx = (grid_verts[r][c].co.x + grid_verts[r + 1][c + 1].co.x) * 0.5
            cy = (grid_verts[r][c].co.y + grid_verts[r + 1][c + 1].co.y) * 0.5
            if cutout_half_box and abs(cx) < cutout_half_box * 0.78 and abs(cy) < cutout_half_box * 0.78:
                continue
            avg_z = (
                grid_zs[r][c] + grid_zs[r][c + 1] + grid_zs[r + 1][c] + grid_zs[r + 1][c + 1]
            ) * 0.25
            mat_idx = (
                ridge_mat_idx
                if (ridge_mat_idx is not None and avg_z >= ridge_threshold_m)
                else plain_mat_idx
            )
            try:
                f = bm.faces.new(
                    (
                        grid_verts[r][c],
                        grid_verts[r][c + 1],
                        grid_verts[r + 1][c + 1],
                        grid_verts[r + 1][c],
                    )
                )
                f.material_index = mat_idx
            except ValueError:
                pass


def _add_polyline_ribbon(
    bm: bmesh.types.BMesh,
    pts: list[list[float]],
    width: float,
    z_offset: float,
    grid_rows: list[list[list[float]]],
    mat_idx: int,
    thickness: float = 0.0,
) -> None:
    """Create a terrain-draped ribbon strip (optionally slightly extruded for viaducts/roads)."""
    if len(pts) < 2:
        return
    half_w = width * 0.5
    top_pairs: list[tuple[bmesh.types.BMVert, bmesh.types.BMVert]] = []

    for i, pt in enumerate(pts):
        x, y = pt[0], pt[1]
        if i == 0:
            dx, dy = pts[1][0] - x, pts[1][1] - y
        elif i == len(pts) - 1:
            dx, dy = x - pts[-2][0], y - pts[-2][1]
        else:
            dx, dy = pts[i + 1][0] - pts[i - 1][0], pts[i + 1][1] - pts[i - 1][1]
        seg_len = math.hypot(dx, dy)
        if seg_len < 1e-4:
            continue
        nx, ny = -dy / seg_len * half_w, dx / seg_len * half_w
        z = _bilinear_sample_grid(grid_rows, x, y) + z_offset
        vl = bm.verts.new((x + nx, y + ny, z))
        vr = bm.verts.new((x - nx, y - ny, z))
        top_pairs.append((vl, vr))

    for i in range(len(top_pairs) - 1):
        vl0, vr0 = top_pairs[i]
        vl1, vr1 = top_pairs[i + 1]
        try:
            f = bm.faces.new((vl0, vr0, vr1, vl1))
            f.material_index = mat_idx
        except ValueError:
            pass


def _add_polygon_patch(
    bm: bmesh.types.BMesh,
    pts: list[list[float]],
    base_z: float,
    extrude_h: float,
    mat_idx: int,
    grid_rows: list[list[list[float]]] | None = None,
    z_offset: float = 0.45,
) -> None:
    """Tessellate an arbitrary (possibly concave) 2D polygon cleanly via tessellate_polygon."""
    if len(pts) < 3:
        return
    cleaned: list[list[float]] = []
    for p in pts:
        if not cleaned or math.hypot(p[0] - cleaned[-1][0], p[1] - cleaned[-1][1]) > 0.3:
            cleaned.append(p)
    if len(cleaned) >= 3 and math.hypot(cleaned[0][0] - cleaned[-1][0], cleaned[0][1] - cleaned[-1][1]) <= 0.3:
        cleaned.pop()
    if len(cleaned) < 3:
        return

    signed_a = sum(
        cleaned[i][0] * cleaned[(i + 1) % len(cleaned)][1]
        - cleaned[(i + 1) % len(cleaned)][0] * cleaned[i][1]
        for i in range(len(cleaned))
    )
    if abs(signed_a) < 12.0:
        return
    if signed_a < 0:
        cleaned.reverse()

    poly_2d = [Vector((p[0], p[1], 0.0)) for p in cleaned]
    tris = tessellate_polygon([poly_2d])
    if not tris:
        return

    if extrude_h <= 0.05:
        verts_flat = [
            bm.verts.new(
                (
                    p[0],
                    p[1],
                    (_bilinear_sample_grid(grid_rows, p[0], p[1]) + z_offset) if grid_rows else base_z,
                )
            )
            for p in cleaned
        ]
        for i0, i1, i2 in tris:
            try:
                f = bm.faces.new((verts_flat[i0], verts_flat[i1], verts_flat[i2]))
                f.material_index = mat_idx
            except ValueError:
                pass
        return

    verts_bot = [bm.verts.new((p[0], p[1], base_z)) for p in cleaned]
    verts_top = [bm.verts.new((p[0], p[1], base_z + extrude_h)) for p in cleaned]
    for i0, i1, i2 in tris:
        try:
            f = bm.faces.new((verts_top[i0], verts_top[i1], verts_top[i2]))
            f.material_index = mat_idx
        except ValueError:
            pass

    n = len(cleaned)
    for i in range(n):
        j = (i + 1) % n
        try:
            side = bm.faces.new((verts_bot[i], verts_bot[j], verts_top[j], verts_top[i]))
            side.material_index = mat_idx
        except ValueError:
            pass


def build_city_gurugram(cache: dict) -> dict:
    ensure_clean_scene()
    mats = build_geo_materials()
    col = bpy.data.collections.new("Elevate_City_Gurugram")
    bpy.context.scene.collection.children.link(col)
    root = link_object("City_Gurugram_Root", None, (0.0, 0.0, 0.0), None, col)

    city_grid = cache["cityGridRows"]

    # 1. Copernicus DEM Topography (~13km x 13km, plains vs Aravalli ridge)
    bm_dem = bmesh.new()
    _add_dem_surface(
        bm_dem,
        city_grid,
        subdiv_factor=2,
        plain_mat_idx=0,
        ridge_mat_idx=1,
        ridge_threshold_m=15.0,
        cutout_half_box=120.0,
    )
    bmesh.ops.recalc_face_normals(bm_dem, faces=bm_dem.faces)
    dem_mesh = finalize_bmesh_to_mesh(bm_dem, "Mesh_City_DEM", [mats["city_plains"], mats["city_ridge"]])
    link_object("City_Copernicus_Terrain", dem_mesh, (0.0, 0.0, 0.0), root, col)

    # 2. City Highways & Expressways + Rapid Metro Corridor
    bm_roads = bmesh.new()
    road_mats = [mats["city_arterial"], mats["city_secondary"], mats["city_metro"]]
    road_widths = {
        "motorway": (28.0, 0, 1.35),
        "trunk": (24.0, 0, 1.25),
        "primary": (18.0, 0, 1.10),
        "motorway_link": (14.0, 0, 1.15),
        "trunk_link": (14.0, 0, 1.15),
        "primary_link": (12.0, 0, 1.05),
        "secondary": (11.0, 1, 0.85),
        "tertiary": (8.0, 1, 0.70),
    }
    for rd in cache["cityRoads"]:
        w, mi, zoff = road_widths.get(rd["class"], (8.0, 1, 0.75))
        _add_polyline_ribbon(bm_roads, rd["pts"], w, zoff, city_grid, mi)

    for rail in cache["cityRails"]:
        _add_polyline_ribbon(bm_roads, rail["pts"], 7.5, 6.2, city_grid, 2)

    bmesh.ops.recalc_face_normals(bm_roads, faces=bm_roads.faces)
    roads_mesh = finalize_bmesh_to_mesh(bm_roads, "Mesh_City_Arterials_Metro", road_mats)
    link_object("City_Arterials_And_Metro", roads_mesh, (0.0, 0.0, 0.0), root, col)

    # 3. City Golf Courses, Parks & Nature Reserves
    bm_greens = bmesh.new()
    for gr in cache["cityGreens"]:
        if len(gr["pts"]) < 3:
            continue
        cx = sum(p[0] for p in gr["pts"]) / len(gr["pts"])
        cy = sum(p[1] for p in gr["pts"]) / len(gr["pts"])
        # Skip inner Sector 59 parcels handled by the Sector 59 layer & drop unclosed lines
        if abs(cx) < 250.0 and abs(cy) < 250.0:
            continue
        _add_polygon_patch(
            bm_greens,
            gr["pts"],
            base_z=0.0,
            extrude_h=0.0,
            mat_idx=0,
            grid_rows=city_grid,
            z_offset=0.55,
        )

    bmesh.ops.recalc_face_normals(bm_greens, faces=bm_greens.faces)
    greens_mesh = finalize_bmesh_to_mesh(bm_greens, "Mesh_City_Greens", [mats["city_green"]])
    link_object("City_Green_Reserves", greens_mesh, (0.0, 0.0, 0.0), root, col)

    blend_path = MODELS_SOURCE_DIR / "elevate_city_gurugram.blend"
    raw_glb_path = MODELS_RAW_DIR / "elevate_city_gurugram.glb"
    save_blend_and_export_glb(blend_path, raw_glb_path)
    return {
        "blend": str(blend_path.relative_to(REPO_ROOT)),
        "rawGlb": str(raw_glb_path.relative_to(REPO_ROOT)),
        "rawBytes": raw_glb_path.stat().st_size,
    }


def build_sector59_context(cache: dict) -> dict:
    ensure_clean_scene()
    mats = build_geo_materials()
    col = bpy.data.collections.new("Elevate_Sector59_Context")
    bpy.context.scene.collection.children.link(col)
    root = link_object("Sector59_Context_Root", None, (0.0, 0.0, 0.0), None, col)

    local_grid = cache["localGridRows"]

    # 1. Sector 59 fine undulating terrain apron (leaving cutout hole for Elevate's 7.782-acre site)
    bm_dem = bmesh.new()
    _add_dem_surface(
        bm_dem,
        local_grid,
        subdiv_factor=3,
        plain_mat_idx=0,
        ridge_mat_idx=1,
        ridge_threshold_m=14.0,
        cutout_half_box=92.0,
    )
    bmesh.ops.recalc_face_normals(bm_dem, faces=bm_dem.faces)
    dem_mesh = finalize_bmesh_to_mesh(bm_dem, "Mesh_Sector59_DEM", [mats["s59_ground"], mats["city_ridge"]])
    link_object("Sector59_Local_Terrain", dem_mesh, (0.0, 0.0, 0.0), root, col)

    # 2. Sector 59 / 58 / 60 / 61 Street Network + Green & Water Pockets
    bm_infra = bmesh.new()
    infra_mats = [mats["s59_road"], mats["city_green"], mats["s59_water"]]
    s59_road_w = {"secondary": 15.0, "tertiary": 10.0, "residential": 6.8, "service": 4.2, "unclassified": 5.5}
    for rd in cache["s59Roads"]:
        w = s59_road_w.get(rd["class"], 5.5)
        _add_polyline_ribbon(bm_infra, rd["pts"], w, 0.45, local_grid, 0)

    for gr in cache["s59Greens"]:
        mat_idx = 2 if gr["kind"] == "water" else 1
        _add_polygon_patch(
            bm_infra,
            gr["pts"],
            base_z=0.0,
            extrude_h=0.0,
            mat_idx=mat_idx,
            grid_rows=local_grid,
            z_offset=0.35,
        )

    bmesh.ops.recalc_face_normals(bm_infra, faces=bm_infra.faces)
    infra_mesh = finalize_bmesh_to_mesh(bm_infra, "Mesh_Sector59_Streets_Greens", infra_mats)
    link_object("Sector59_Streets_And_Parks", infra_mesh, (0.0, 0.0, 0.0), root, col)

    # 3. Extruded OSM Context Buildings (1,568 buildings outside Elevate's parcel)
    bm_bldgs = bmesh.new()
    bldg_mats = [mats["bldg_high"], mats["bldg_mid"], mats["bldg_low"], mats["bldg_glass"]]
    for b in cache["s59Buildings"]:
        h = float(b["heightM"])
        kind = str(b.get("kind", "yes")).lower()
        if kind in ("commercial", "hotel", "office"):
            mat_idx = 3
        elif h >= 22.0:
            mat_idx = 0
        elif h >= 13.0:
            mat_idx = 1
        else:
            mat_idx = 2
        _add_polygon_patch(bm_bldgs, b["pts"], float(b["baseZM"]) - 0.5, h, mat_idx)

    bmesh.ops.recalc_face_normals(bm_bldgs, faces=bm_bldgs.faces)
    bldgs_mesh = finalize_bmesh_to_mesh(bm_bldgs, "Mesh_Sector59_Buildings", bldg_mats)
    link_object("Sector59_Buildings_Massing", bldgs_mesh, (0.0, 0.0, 0.0), root, col)

    blend_path = MODELS_SOURCE_DIR / "elevate_sector59_context.blend"
    raw_glb_path = MODELS_RAW_DIR / "elevate_sector59_context.glb"
    save_blend_and_export_glb(blend_path, raw_glb_path)
    return {
        "blend": str(blend_path.relative_to(REPO_ROOT)),
        "rawGlb": str(raw_glb_path.relative_to(REPO_ROOT)),
        "rawBytes": raw_glb_path.stat().st_size,
        "buildingsExtruded": len(cache["s59Buildings"]),
    }


def main() -> None:
    if not GEO_CACHE_PATH.exists():
        raise FileNotFoundError(
            f"Missing {GEO_CACHE_PATH}. Run '.venv/bin/python pipelines/research/build_geo_context.py' first."
        )
    cache = json.loads(GEO_CACHE_PATH.read_text(encoding="utf-8"))
    city_info = build_city_gurugram(cache)
    s59_info = build_sector59_context(cache)
    print("[geo_builder]", json.dumps({"city": city_info, "sector59": s59_info}, indent=2))


if __name__ == "__main__":
    main()
