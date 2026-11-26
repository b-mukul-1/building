"""Reusable procedural Blender interior & furniture pipeline for Elevate apartments.

Reads structured coordinate geometry from `research/data/apartment-3c-blueprint.json`,
builds separated functional architectural groups with beveled edges, plush cushions,
sinuous linen drapes, fluted walnut feature walls, backlit vanity mirrors, real CC0 PBR
maps (Botticino/Calacatta marble, European oak, American walnut, limewash plaster, rough linen),
exports lean UV-mapped glTF 2.0 `.glb` for 10-stage WebGL animation, and renders 4 Cycles
archviz viewpoints with outdoor Sector 59 horizon & sky lighting.
"""

from __future__ import annotations

import argparse
import json
import math
import sys
from pathlib import Path

import bmesh
import bpy
from mathutils import Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
from common import (
    MODELS_RAW_DIR,
    MODELS_SOURCE_DIR,
    RENDERS_DIR,
    REPO_ROOT,
    ensure_clean_scene,
    save_blend_and_export_glb,
)
from geometry_utils import (
    add_box_to_bmesh,
    add_cylinder_to_bmesh,
    add_drape_panel_to_bmesh,
    add_plush_cushion_to_bmesh,
    finalize_bmesh_to_mesh,
    link_object,
)
from materials import (
    _add_procedural_noise_bump,
    _get_or_create_material,
    attach_pbr_image_set,
    setup_hdri_world_and_compositor,
)

BLUEPRINT_3C_PATH = REPO_ROOT / "research" / "data" / "apartment-3c-blueprint.json"


def build_interior_materials() -> dict[str, bpy.types.Material]:
    """Create luxury PBR material palette backed by Poly Haven & ambientCG 1K maps."""
    mats: dict[str, bpy.types.Material] = {}

    specs = [
        ("slab", "Mat_AptSlabConcrete", (0.28, 0.27, 0.25, 1.0), (0.34, 0.33, 0.30, 1.0), 0.85, 0.0, 0.14, "slate_tile", 0.35, 0.35),
        ("wall_ext", "Mat_AptWallExt", (0.88, 0.85, 0.80, 1.0), (0.95, 0.93, 0.89, 1.0), 0.76, 0.0, 0.04, "white_plaster", 1.10, 0.06),
        ("wall_int", "Mat_AptWallInt", (0.90, 0.88, 0.84, 1.0), (0.96, 0.94, 0.91, 1.0), 0.74, 0.0, 0.03, "white_plaster", 1.15, 0.05),
        ("column", "Mat_AptColumnStone", (0.79, 0.75, 0.69, 1.0), (0.87, 0.83, 0.77, 1.0), 0.66, 0.0, 0.04, "travertine", 0.45, 0.25),
        ("marble", "Mat_BottochinoMarble", (0.74, 0.68, 0.58, 1.0), (0.92, 0.88, 0.80, 1.0), 0.14, 0.02, 0.03, "botticino_marble", 0.36, 0.18),
        ("wood_floor", "Mat_EuropeanOak", (0.33, 0.22, 0.13, 1.0), (0.48, 0.34, 0.21, 1.0), 0.38, 0.0, 0.08, "european_oak", 0.55, 0.32),
        ("walnut", "Mat_AmericanWalnut", (0.16, 0.09, 0.05, 1.0), (0.28, 0.17, 0.095, 1.0), 0.32, 0.0, 0.06, "american_walnut", 0.60, 0.30),
        ("tile_bath", "Mat_LimestoneTile", (0.64, 0.61, 0.57, 1.0), (0.80, 0.77, 0.73, 1.0), 0.38, 0.0, 0.06, "calacatta_marble", 0.50, 0.22),
        ("tile_kitch", "Mat_SlateKitchenTile", (0.19, 0.20, 0.19, 1.0), (0.28, 0.29, 0.27, 1.0), 0.36, 0.02, 0.06, "slate_tile", 0.50, 0.25),
        ("timber_deck", "Mat_BalconyTimber", (0.26, 0.17, 0.10, 1.0), (0.40, 0.26, 0.16, 1.0), 0.52, 0.0, 0.10, "european_oak", 0.55, 0.35),
        ("quartz", "Mat_CalacattaQuartz", (0.66, 0.64, 0.61, 1.0), (0.96, 0.95, 0.92, 1.0), 0.12, 0.02, 0.02, "calacatta_marble", 0.45, 0.14),
        ("fabric_oat", "Mat_BoucleLinen", (0.68, 0.63, 0.54, 1.0), (0.82, 0.78, 0.70, 1.0), 0.88, 0.0, 0.10, "boucle_linen", 1.15, 0.35),
        ("fabric_sage", "Mat_SageVelvet", (0.22, 0.31, 0.24, 1.0), (0.31, 0.41, 0.33, 1.0), 0.86, 0.0, 0.09, "boucle_linen", 1.15, 0.32),
        ("linen_white", "Mat_BeddingWhite", (0.87, 0.85, 0.82, 1.0), (0.97, 0.96, 0.94, 1.0), 0.84, 0.0, 0.05, "boucle_linen", 1.15, 0.22),
        ("foliage", "Mat_IndoorPalm", (0.09, 0.24, 0.075, 1.0), (0.16, 0.35, 0.11, 1.0), 0.48, 0.0, 0.06, None, 1.0, 0.1),
    ]
    for key, name, col_a, col_b, rough, metal, bump_str, slug, uv_sc, n_str in specs:
        mat, nt, bsdf = _get_or_create_material(name)
        bsdf.inputs["Roughness"].default_value = rough
        bsdf.inputs["Metallic"].default_value = metal
        if slug and attach_pbr_image_set(
            nt,
            bsdf,
            slug,
            uv_scale=uv_sc,
            normal_strength=n_str,
            rough_mult=max(0.25, rough),
            remap_luma=(col_a, col_b),
        ):
            bsdf.inputs["Base Color"].default_value = tuple((a + b) * 0.5 for a, b in zip(col_a, col_b))
        else:
            _add_procedural_noise_bump(nt, bsdf, scale=4.0, detail=6.0, strength=bump_str, color_a=col_a, color_b=col_b)
        mats[key] = mat

    flat_specs = [
        ("bronze", "Mat_BrushedBronze", (0.19, 0.145, 0.10, 1.0), 0.28, 0.88, 1.0),
        ("chrome", "Mat_ChromeFixture", (0.68, 0.69, 0.70, 1.0), 0.22, 0.92, 1.0),
        ("porcelain", "Mat_SanitaryPorcelain", (0.95, 0.95, 0.94, 1.0), 0.08, 0.0, 1.0),
        ("lacquer", "Mat_TaupeLacquer", (0.31, 0.28, 0.25, 1.0), 0.26, 0.05, 1.0),
        ("oled", "Mat_OledDisplay", (0.025, 0.028, 0.035, 1.0), 0.10, 0.22, 1.0),
        ("glass_clear", "Mat_ClearArchGlass", (0.62, 0.78, 0.82, 1.0), 0.03, 0.08, 0.20),
        ("curtain", "Mat_SheerCurtain", (0.93, 0.91, 0.86, 1.0), 0.82, 0.0, 0.72),
    ]
    for key, name, col, rough, metal, alpha in flat_specs:
        mat, _, bsdf = _get_or_create_material(name)
        bsdf.inputs["Base Color"].default_value = col
        bsdf.inputs["Roughness"].default_value = rough
        bsdf.inputs["Metallic"].default_value = metal
        bsdf.inputs["Alpha"].default_value = alpha
        if "Transmission Weight" in bsdf.inputs and key == "glass_clear":
            bsdf.inputs["Transmission Weight"].default_value = 0.85
            bsdf.inputs["IOR"].default_value = 1.50
        if alpha < 0.99 and hasattr(mat, "blend_method"):
            mat.blend_method = "BLEND"
        mats[key] = mat

    mat_lamp, _, bsdf_lamp = _get_or_create_material("Mat_WarmBrassLamp")
    bsdf_lamp.inputs["Base Color"].default_value = (0.96, 0.85, 0.58, 1.0)
    bsdf_lamp.inputs["Roughness"].default_value = 0.22
    bsdf_lamp.inputs["Emission Color"].default_value = (1.0, 0.82, 0.52, 1.0)
    bsdf_lamp.inputs["Emission Strength"].default_value = 4.4
    mats["brass_glow"] = mat_lamp

    return mats


def _three_to_blender_xz(x: float, z_three: float) -> tuple[float, float]:
    return (x, -z_three)


def _add_oriented_box(
    bm: bmesh.types.BMesh,
    center_three: tuple[float, float],
    y_center: float,
    size_whd_three: tuple[float, float, float],
    rot_y_deg: float,
    mat_index: int,
    bevel: float = 0.0,
) -> None:
    bx, by = _three_to_blender_xz(center_three[0], center_three[1])
    w, h, d = size_whd_three
    add_box_to_bmesh(
        bm,
        (w, d, h),
        (bx, by, y_center),
        mat_index=mat_index,
        rot_z=math.radians(-rot_y_deg),
        bevel=bevel,
    )


def _build_slab_and_flooring(data: dict, root: bpy.types.Object, col: bpy.types.Collection, mats: dict) -> None:
    bm_slab = bmesh.new()
    slab_mats = [mats["slab"], mats["quartz"]]
    for room in data["rooms"]:
        x0, z0, x1, z1 = room["boundsXZ"]
        w = (x1 - x0) + 0.16
        d = (z1 - z0) + 0.16
        _add_oriented_box(bm_slab, ((x0 + x1) * 0.5, (z0 + z1) * 0.5), -0.11, (w, 0.22, d), 0.0, 0)
    slab_mesh = finalize_bmesh_to_mesh(bm_slab, "Mesh_Apt3C_Slab", slab_mats, uv_scale=0.3)
    link_object("Apt3C_Slab", slab_mesh, (0.0, 0.0, 0.0), root, col)

    bm_floor = bmesh.new()
    floor_mat_keys = ["marble", "wood_floor", "tile_kitch", "tile_bath", "timber_deck"]
    floor_mat_list = [mats[k] for k in floor_mat_keys]
    mat_map = {
        "marble": 0,
        "wood_laminate": 1,
        "vitrified_tile": 2,
        "anti_skid_tile": 3,
        "timber_deck": 4,
    }
    for room in data["rooms"]:
        x0, z0, x1, z1 = room["boundsXZ"]
        w = max(0.2, x1 - x0)
        d = max(0.2, z1 - z0)
        mi = mat_map.get(room["floorMaterial"], 0)
        _add_oriented_box(bm_floor, ((x0 + x1) * 0.5, (z0 + z1) * 0.5), 0.012, (w, 0.024, d), 0.0, mi)
    floor_mesh = finalize_bmesh_to_mesh(bm_floor, "Mesh_Apt3C_Flooring", floor_mat_list, uv_scale=0.35)
    link_object("Apt3C_Flooring", floor_mesh, (0.0, 0.0, 0.0), root, col)


def _build_columns_and_walls(data: dict, root: bpy.types.Object, col: bpy.types.Collection, mats: dict) -> None:
    bm_col = bmesh.new()
    for c in data["columns"]:
        cx, cz = c["centerXZ"]
        w, h, d = c["sizeM"]
        h_col = h + 0.015
        _add_oriented_box(bm_col, (cx, cz), h_col * 0.5, (w, h_col, d), 0.0, 0, bevel=0.012)
    col_mesh = finalize_bmesh_to_mesh(bm_col, "Mesh_Apt3C_Columns", [mats["column"]], uv_scale=0.35)
    link_object("Apt3C_Columns", col_mesh, (0.0, 0.0, 0.0), root, col)

    bm_wext = bmesh.new()
    bm_wint = bmesh.new()
    bm_open = bmesh.new()
    open_mats = [mats["bronze"], mats["glass_clear"], mats["walnut"], mats["chrome"]]

    for wspec in data["walls"]:
        p1x, p1z = wspec["p1"]
        p2x, p2z = wspec["p2"]
        dx, dz = p2x - p1x, p2z - p1z
        wlen = math.hypot(dx, dz)
        if wlen < 0.05:
            continue
        ux, uz = dx / wlen, dz / wlen
        bx1, by1 = _three_to_blender_xz(p1x, p1z)
        bx2, by2 = _three_to_blender_xz(p2x, p2z)
        angle_blender = math.atan2(by2 - by1, bx2 - bx1)

        thick = float(wspec["thicknessM"])
        is_ext = wspec["kind"] in ("external", "parapet")
        wall_h = float(wspec["heightM"]) - (0.0 if is_ext else 0.008)
        target_bm = bm_wext if is_ext else bm_wint

        if wspec["kind"] == "parapet":
            mid_bx, mid_by = (bx1 + bx2) * 0.5, (by1 + by2) * 0.5
            add_box_to_bmesh(bm_wext, (wlen, thick, 0.15), (mid_bx, mid_by, 0.075), mat_index=0, rot_z=angle_blender, bevel=0.01)
            add_box_to_bmesh(bm_open, (wlen, 0.032, wall_h - 0.18), (mid_bx, mid_by, 0.15 + (wall_h - 0.18) * 0.5), mat_index=1, rot_z=angle_blender)
            add_box_to_bmesh(bm_open, (wlen + 0.04, 0.065, 0.055), (mid_bx, mid_by, wall_h - 0.02), mat_index=0, rot_z=angle_blender, bevel=0.008)
            # Balcony balustrade vertical stainless/bronze stanchion posts
            num_posts = max(2, int(wlen // 1.4))
            for pi in range(num_posts + 1):
                frac = pi / max(1, num_posts)
                px = bx1 + (bx2 - bx1) * frac
                py = by1 + (by2 - by1) * frac
                add_box_to_bmesh(bm_open, (0.045, 0.075, wall_h - 0.16), (px, py, 0.15 + (wall_h - 0.16) * 0.5), mat_index=3, rot_z=angle_blender)
            continue

        openings = sorted(wspec.get("openings", []), key=lambda o: o["u0"])
        cursor = 0.0
        for op in openings:
            u0 = max(cursor, float(op["u0"]))
            u1 = min(wlen, float(op["u1"]))
            if u0 > cursor + 0.02:
                seg_l = u0 - cursor
                s_mid = cursor + seg_l * 0.5
                sx, sz = p1x + ux * s_mid, p1z + uz * s_mid
                sbx, sby = _three_to_blender_xz(sx, sz)
                add_box_to_bmesh(target_bm, (seg_l, thick, wall_h), (sbx, sby, wall_h * 0.5), mat_index=0, rot_z=angle_blender)

            op_l = max(0.2, u1 - u0)
            op_mid = u0 + op_l * 0.5
            ox, oz = p1x + ux * op_mid, p1z + uz * op_mid
            obx, oby = _three_to_blender_xz(ox, oz)
            sill = float(op.get("sillM", 0.0))
            head = float(op.get("headM", 2.30))

            if sill > 0.03:
                add_box_to_bmesh(target_bm, (op_l, thick, sill), (obx, oby, sill * 0.5), mat_index=0, rot_z=angle_blender)
            if wall_h > head + 0.04:
                lh = wall_h - head
                add_box_to_bmesh(target_bm, (op_l, thick, lh), (obx, oby, head + lh * 0.5), mat_index=0, rot_z=angle_blender)

            op_type = op["type"]
            op_h = head - sill
            op_zc = sill + op_h * 0.5
            if op_type in ("window", "slider"):
                add_box_to_bmesh(bm_open, (op_l, 0.065, 0.048), (obx, oby, sill + 0.024), mat_index=0, rot_z=angle_blender)
                add_box_to_bmesh(bm_open, (op_l, 0.065, 0.048), (obx, oby, head - 0.024), mat_index=0, rot_z=angle_blender)
                jamb_h = max(0.2, op_h - 0.095)
                for end_off in (-op_l * 0.5 + 0.03, 0.0 if op_l > 1.3 else None, op_l * 0.5 - 0.03):
                    if end_off is None:
                        continue
                    mx = ox + ux * end_off
                    mz = oz + uz * end_off
                    mbx, mby = _three_to_blender_xz(mx, mz)
                    add_box_to_bmesh(bm_open, (0.048, 0.058, jamb_h), (mbx, mby, op_zc), mat_index=0, rot_z=angle_blender)
                add_box_to_bmesh(bm_open, (op_l - 0.11, 0.020, op_h - 0.10), (obx, oby, op_zc), mat_index=1, rot_z=angle_blender)
            elif op_type == "door":
                add_box_to_bmesh(bm_open, (op_l, thick + 0.018, 0.048), (obx, oby, head - 0.024), mat_index=2, rot_z=angle_blender)
                jamb_h = max(0.2, op_h - 0.05)
                jamb_zc = sill + jamb_h * 0.5
                for end_off in (-op_l * 0.5 + 0.028, op_l * 0.5 - 0.028):
                    mbx, mby = _three_to_blender_xz(ox + ux * end_off, oz + uz * end_off)
                    add_box_to_bmesh(bm_open, (0.048, thick + 0.018, jamb_h), (mbx, mby, jamb_zc), mat_index=2, rot_z=angle_blender)
                leaf_l = op_l - 0.11
                hinge_x = ox + ux * (-op_l * 0.5 + 0.055)
                hinge_z = oz + uz * (-op_l * 0.5 + 0.055)
                swing_rad = angle_blender + math.radians(float(op.get("swingDeg", 76.0)))
                ux_b, uy_b = math.cos(swing_rad), math.sin(swing_rad)
                hbx, hby = _three_to_blender_xz(hinge_x, hinge_z)
                add_box_to_bmesh(
                    bm_open,
                    (leaf_l, 0.042, jamb_h - 0.02),
                    (hbx + ux_b * (leaf_l * 0.5), hby + uy_b * (leaf_l * 0.5), jamb_zc - 0.005),
                    mat_index=2,
                    rot_z=swing_rad,
                    bevel=0.005,
                )
            elif op_type == "arched_opening":
                add_box_to_bmesh(bm_open, (op_l, thick + 0.018, 0.048), (obx, oby, head - 0.024), mat_index=2, rot_z=angle_blender)

            cursor = u1

        if wlen > cursor + 0.02:
            seg_l = wlen - cursor
            s_mid = cursor + seg_l * 0.5
            sbx, sby = _three_to_blender_xz(p1x + ux * s_mid, p1z + uz * s_mid)
            add_box_to_bmesh(target_bm, (seg_l, thick, wall_h), (sbx, sby, wall_h * 0.5), mat_index=0, rot_z=angle_blender)

    for mesh_bm, obj_name, mname, mlist in [
        (bm_wext, "Apt3C_Walls_External", "Mesh_Apt3C_Walls_Ext", [mats["wall_ext"]]),
        (bm_wint, "Apt3C_Walls_Internal", "Mesh_Apt3C_Walls_Int", [mats["wall_int"]]),
        (bm_open, "Apt3C_Doors_Windows", "Mesh_Apt3C_Openings", open_mats),
    ]:
        mesh = finalize_bmesh_to_mesh(mesh_bm, mname, mlist, uv_scale=0.35)
        link_object(obj_name, mesh, (0.0, 0.0, 0.0), root, col)


def _add_bespoke_item(
    bm: bmesh.types.BMesh,
    item: dict,
    mat_idx_map: dict[str, int],
) -> None:
    """Create chamfered, upholstered, and articulated archviz geometry matching Brochure p.23-26."""
    kind = item["kind"]
    cx, cz = item["centerXZ"]
    w, h, d = item["sizeM"]
    rot_deg = float(item.get("rotDeg", 0.0))
    rad = math.radians(-rot_deg)

    def _xform_xy(lx: float, lz_three: float) -> tuple[float, float]:
        rlx = lx * math.cos(math.radians(rot_deg)) - lz_three * math.sin(math.radians(rot_deg))
        rlz = lx * math.sin(math.radians(rot_deg)) + lz_three * math.cos(math.radians(rot_deg))
        return _three_to_blender_xz(cx + rlx, cz + rlz)

    def place_part(
        lx: float, lz_three: float, ly_up: float, pw: float, pd: float, ph: float, mat_key: str,
        extra_rot: float = 0.0, bevel: float = 0.008, rot_y: float = 0.0,
    ) -> None:
        pbx, pby = _xform_xy(lx, lz_three)
        add_box_to_bmesh(
            bm, (pw, pd, ph), (pbx, pby, ly_up),
            mat_index=mat_idx_map[mat_key],
            rot_z=rad + math.radians(-extra_rot),
            rot_y=math.radians(rot_y),
            bevel=bevel,
        )

    def place_cushion(
        lx: float, lz_three: float, ly_up: float, pw: float, pd: float, ph: float, mat_key: str,
        extra_rot: float = 0.0, bulge: float = 0.025, rot_y: float = 0.0,
    ) -> None:
        pbx, pby = _xform_xy(lx, lz_three)
        add_plush_cushion_to_bmesh(
            bm, (pw, pd, ph), (pbx, pby, ly_up),
            mat_index=mat_idx_map[mat_key],
            rot_z=rad + math.radians(-extra_rot),
            rot_y=math.radians(rot_y),
            crown_bulge=bulge,
        )

    def place_cyl(lx: float, lz_three: float, ly_up: float, r_bot: float, r_top: float, depth: float, mat_key: str, segs: int = 16) -> None:
        pbx, pby = _xform_xy(lx, lz_three)
        add_cylinder_to_bmesh(bm, r_bot, r_top, depth, (pbx, pby, ly_up), segments=segs, mat_index=mat_idx_map[mat_key])

    if kind == "kitchen_counter":
        place_part(0, 0, h * 0.46, w - 0.02, d - 0.02, h - 0.08, "lacquer", bevel=0.01)
        place_part(0, 0, h - 0.025, w, d, 0.055, "quartz", bevel=0.008)
        # Signature under-cabinet warm LED lighting strip (matching Brochure p.25)
        if w > 2.2:
            place_part(0, -d * 0.22, 2.15, w - 0.10, d * 0.55, 0.72, "lacquer", bevel=0.01)
            place_part(0, -d * 0.22, 1.78, w - 0.18, 0.04, 0.016, "brass_glow", bevel=0.0)
            place_cyl(0.45, 0.0, h + 0.14, 0.025, 0.02, 0.28, "chrome", 10)
    elif kind == "kitchen_hob":
        place_part(0, 0, 0.915, w, d, 0.03, "bronze", bevel=0.006)
        place_part(0, -0.05, 1.95, w * 0.95, d * 0.85, 0.55, "chrome", bevel=0.012)
        place_part(0, -0.05, 2.55, 0.34, 0.28, 0.75, "chrome", bevel=0.01)
    elif kind == "appliance_tall":
        place_part(0, 0, h * 0.5, w, d, h, "chrome", bevel=0.015)
        place_part(0.02, d * 0.51, h * 0.5, 0.025, 0.02, h * 0.7, "bronze", bevel=0.004)
    elif kind == "vanity_basin":
        place_part(0, 0, 0.58, w - 0.04, d - 0.04, 0.42, "walnut", bevel=0.012)
        place_part(0, 0, 0.81, w, d, 0.045, "quartz", bevel=0.008)
        place_cyl(0, 0.02, 0.89, 0.20, 0.24, 0.13, "porcelain", 18)
        # Backlit LED vanity mirror matching Brochure p.26
        place_part(0, -d * 0.46, 1.52, w * 0.86, 0.025, 0.94, "brass_glow", bevel=0.0)
        place_part(0, -d * 0.44, 1.52, w * 0.84, 0.025, 0.90, "glass_clear", bevel=0.004)
    elif kind == "wc_pan":
        place_part(0, -d * 0.35, 0.55, w, 0.14, 1.10, "wall_int", bevel=0.01)
        place_cyl(0, 0.08, 0.28, 0.16, 0.21, 0.26, "porcelain", 18)
        place_part(0, 0.06, 0.42, w * 0.80, d * 0.65, 0.04, "porcelain", bevel=0.015)
    elif kind == "shower_glass":
        place_part(0, 0, 0.025, w, d, 0.05, "quartz", bevel=0.008)
        place_part(0, -d * 0.46, h * 0.5, w, 0.025, h, "glass_clear", bevel=0.0)
        place_part(0, 0.0, h - 0.14, 0.24, 0.24, 0.018, "bronze", bevel=0.005)
    elif kind == "rug":
        place_cushion(0, 0, 0.014, w, d, 0.028, "fabric_sage", bulge=0.002)
    elif kind == "sofa_l_shape":
        for lx in (-w * 0.44, w * 0.44):
            for lz in (-d * 0.44, d * 0.44):
                place_cyl(lx, lz, 0.08, 0.025, 0.018, 0.16, "bronze", 10)
        place_part(0, -d * 0.18, 0.22, w * 0.98, d * 0.56, 0.15, "walnut", bevel=0.014)
        place_part(-w * 0.26, d * 0.28, 0.215, w * 0.46, d * 0.34, 0.14, "walnut", bevel=0.014)
        # Split segmented plush seat cushions + sculpted tufted backrest + softly tilted throw pillows
        for c_off in (-w * 0.31, 0.0, w * 0.31):
            place_cushion(c_off, -d * 0.16, 0.36, w * 0.30, d * 0.48, 0.16, "fabric_oat", bulge=0.026)
        place_cushion(-w * 0.26, d * 0.28, 0.355, w * 0.42, d * 0.32, 0.15, "fabric_oat", bulge=0.024)
        place_cushion(0, -d * 0.44, 0.55, w * 0.96, 0.18, 0.44, "fabric_oat", bulge=0.02)
        place_cushion(-w * 0.45, 0.02, 0.45, 0.16, d * 0.90, 0.34, "fabric_oat", bulge=0.018)
        place_cushion(-w * 0.25, -d * 0.26, 0.55, 0.38, 0.14, 0.28, "fabric_sage", extra_rot=14, rot_y=-10, bulge=0.032)
        place_cushion(w * 0.23, -d * 0.26, 0.55, 0.38, 0.14, 0.28, "fabric_sage", extra_rot=-12, rot_y=8, bulge=0.032)
    elif kind == "loveseat":
        place_part(0, 0, 0.24, w, d, 0.17, "walnut", bevel=0.014)
        for lx in (-w * 0.23, w * 0.23):
            place_cushion(lx, 0.04, 0.39, w * 0.43, d * 0.78, 0.18, "fabric_oat", bulge=0.026)
        place_cushion(0, -d * 0.40, 0.58, w * 0.96, 0.20, 0.46, "fabric_oat", bulge=0.02)
        place_cushion(-w * 0.32, -d * 0.22, 0.57, 0.34, 0.14, 0.28, "fabric_sage", extra_rot=14, bulge=0.028)
    elif kind == "coffee_table":
        place_cyl(-w * 0.28, 0, 0.18, 0.15, 0.17, 0.36, "quartz", 18)
        place_cyl(w * 0.28, 0, 0.18, 0.15, 0.17, 0.36, "quartz", 18)
        place_part(0, 0, h - 0.03, w, d, 0.06, "marble", bevel=0.015)
        place_part(-w * 0.16, 0.04, h + 0.02, 0.28, 0.22, 0.04, "lacquer", extra_rot=8, bevel=0.005)
        place_cyl(w * 0.18, -0.04, h + 0.045, 0.06, 0.11, 0.08, "porcelain", 18)
    elif kind == "tv_console":
        place_part(0, 0, 0.26, w, d, 0.38, "walnut", bevel=0.014)
        place_part(0, 0, h * 0.90, w * 0.98, d * 0.98, 0.04, "marble", bevel=0.008)
        place_part(0, -d * 0.28, 1.24, w * 0.72, 0.045, 0.84, "oled", bevel=0.004)
        place_part(0, -d * 0.31, 1.24, w * 0.735, 0.02, 0.86, "bronze", bevel=0.004)
        # Signature Elevate Vertical Fluted Walnut Slats Feature Wall + Warm LED Cove behind TV (Brochure p.23)
        if w > 1.8:
            slat_count = 19
            for si in range(slat_count):
                sx = ((si / (slat_count - 1)) - 0.5) * (w + 0.35)
                place_part(sx, -d * 0.44, 1.48, 0.048, 0.052, 2.94, "walnut", bevel=0.005)
            place_part(0, -d * 0.42, 2.96, w + 0.38, 0.06, 0.024, "brass_glow", bevel=0.0)
    elif kind == "side_table":
        place_part(0, 0, h - 0.03, w, d, 0.05, "marble", bevel=0.012)
        place_part(-w * 0.38, 0, h * 0.48, 0.045, d * 0.86, h - 0.05, "bronze", bevel=0.006)
        place_part(w * 0.38, 0, h * 0.48, 0.045, d * 0.86, h - 0.05, "bronze", bevel=0.006)
    elif kind == "dining_table_6":
        place_cyl(-w * 0.28, 0, h * 0.46, 0.16, 0.20, h - 0.08, "walnut", 18)
        place_cyl(w * 0.28, 0, h * 0.46, 0.16, 0.20, h - 0.08, "walnut", 18)
        place_part(0, 0, h - 0.025, w, d, 0.048, "quartz", bevel=0.014)
        place_part(0, 0, h + 0.015, 0.46, 0.28, 0.025, "walnut", bevel=0.006)
        place_cyl(-0.08, 0, h + 0.11, 0.055, 0.085, 0.17, "lacquer", 16)
        place_cyl(0.10, 0.02, h + 0.06, 0.065, 0.085, 0.075, "porcelain", 16)
        for sx in (-w * 0.31, 0.0, w * 0.31):
            for sz_sign in (-1, 1):
                cz_chair = sz_sign * (d * 0.5 + 0.25)
                place_cushion(sx, cz_chair, 0.45, 0.43, 0.43, 0.075, "fabric_oat", bulge=0.014)
                place_cushion(sx, cz_chair + sz_sign * 0.19, 0.68, 0.42, 0.055, 0.38, "walnut", bulge=0.010)
                for lx_off in (-0.17, 0.17):
                    for lz_off in (-0.17, 0.17):
                        place_cyl(sx + lx_off, cz_chair + lz_off, 0.21, 0.019, 0.013, 0.42, "walnut", 8)
    elif kind in ("bed_king", "bed_queen"):
        place_part(0, 0.04, 0.17, w * 0.88, d * 0.90, 0.22, "walnut", bevel=0.014)
        place_cushion(0, 0.06, 0.38, w * 0.84, d * 0.86, 0.22, "linen_white", bulge=0.032)
        place_cushion(0, 0.30, 0.45, w * 0.86, d * 0.50, 0.12, "fabric_sage", bulge=0.022)
        # Walnut trimmed dual upholstered headboard matching Brochure p.24
        place_part(0, -d * 0.45, h * 0.56, w * 0.96, 0.06, h * 1.02, "walnut", bevel=0.012)
        place_cushion(0, -d * 0.41, h * 0.56, w * 0.90, 0.07, h * 0.92, "fabric_oat", bulge=0.018)
        for px in (-w * 0.22, w * 0.22):
            place_cushion(px, -d * 0.28, 0.54, w * 0.32, 0.30, 0.12, "linen_white", rot_y=8 if px < 0 else -8, bulge=0.042)
        # Upholstered bench ottoman at foot of Master bed (Brochure p.24)
        if w > 1.7:
            place_cushion(0, d * 0.62, 0.24, w * 0.64, 0.44, 0.22, "fabric_oat", bulge=0.025)
            place_part(0, d * 0.62, 0.08, w * 0.58, 0.38, 0.10, "walnut", bevel=0.01)
        for nx_sign in (-1, 1):
            ns_x = nx_sign * (w * 0.52 + 0.26)
            place_part(ns_x, -d * 0.32, 0.25, 0.46, 0.42, 0.44, "walnut", bevel=0.014)
            place_cyl(ns_x, -d * 0.32, 0.54, 0.035, 0.025, 0.14, "bronze", 10)
            place_cyl(ns_x, -d * 0.32, 0.67, 0.12, 0.10, 0.20, "brass_glow", 16)
    elif kind == "wardrobe":
        place_part(0, 0, h * 0.5, w, d, h, "walnut", bevel=0.01)
        place_part(0, d * 0.49, h * 0.5, w * 0.96, 0.02, h * 0.96, "lacquer", bevel=0.005)
        place_part(0, d * 0.505, h * 0.5, 0.035, 0.02, h * 0.92, "bronze", bevel=0.004)
    elif kind == "lounge_chair":
        place_cushion(0, 0.03, 0.33, w * 0.80, d * 0.78, 0.16, "fabric_oat", bulge=0.026)
        place_cushion(0, -d * 0.34, 0.57, w * 0.78, 0.16, 0.42, "fabric_oat", bulge=0.02)
        place_part(0, 0, 0.16, w * 0.72, d * 0.72, 0.26, "walnut", bevel=0.014)
    elif kind == "planter_palm":
        # Ceramic textured vessel + natural branching fan stems (no upside-down geometric cone)
        place_cyl(0, 0, 0.26, 0.20, 0.27, 0.52, "quartz", 18)
        place_cyl(0, 0, 0.50, 0.22, 0.21, 0.04, "walnut", 18)
        for ang_deg, pitch in ((0, 32), (55, 24), (112, 36), (175, 28), (235, 34), (298, 22), (25, 14), (150, 12)):
            ar = math.radians(ang_deg)
            place_part(
                0.18 * math.cos(ar), 0.18 * math.sin(ar), 0.92, 0.11, 0.48, 0.022, "foliage",
                extra_rot=ang_deg + 90, rot_y=pitch, bevel=0.006,
            )
    elif kind == "curtain_drapes":
        # Sculpted sinuous pleated sheer linen panels flanking clear center glass view
        place_part(0, 0, h + 0.03, w + 0.10, 0.05, 0.04, "bronze", bevel=0.006)
        panel_w = w * 0.22
        for side in (-1, 1):
            side_cx, side_cy = _xform_xy(side * (w * 0.5 - panel_w * 0.5), 0.02)
            add_drape_panel_to_bmesh(
                bm, panel_w, h - 0.04, max(0.08, d * 0.8), (side_cx, side_cy, h * 0.5),
                rot_z=rad, folds=10, mat_index=mat_idx_map["curtain"],
            )
    elif kind == "chandelier":
        place_part(0, 0, 2.42, w, 0.08, 0.08, "brass_glow", bevel=0.01)
        place_part(0, 0, 2.48, w + 0.06, 0.12, 0.04, "bronze", bevel=0.008)
        for sx in (-w * 0.35, w * 0.35):
            place_cyl(sx, 0, 2.82, 0.015, 0.015, 0.68, "bronze", 10)
    elif kind == "floor_lamp":
        place_cyl(0, 0, 0.02, 0.18, 0.18, 0.04, "marble", 16)
        place_cyl(0, 0, h * 0.48, 0.018, 0.018, h * 0.9, "bronze", 10)
        place_cyl(0, 0, h - 0.12, 0.17, 0.12, 0.24, "brass_glow", 18)


def _build_fittings_furniture_decor(data: dict, root: bpy.types.Object, col: bpy.types.Collection, mats: dict) -> None:
    mat_keys = [
        "lacquer",      # 0
        "quartz",       # 1
        "chrome",       # 2
        "bronze",       # 3
        "porcelain",    # 4
        "glass_clear",  # 5
        "walnut",       # 6
        "marble",       # 7
        "fabric_oat",   # 8
        "fabric_sage",  # 9
        "linen_white",  # 10
        "wall_int",     # 11
        "foliage",      # 12
        "curtain",      # 13
        "brass_glow",   # 14
        "oled",         # 15
    ]
    mat_idx_map = {k: idx for idx, k in enumerate(mat_keys)}
    mat_list = [mats[k] for k in mat_keys]

    groups = {
        "fittings": ("Apt3C_Kitchen_Baths", "Mesh_Apt3C_Fittings", bmesh.new()),
        "furniture": ("Apt3C_Furniture", "Mesh_Apt3C_Furniture", bmesh.new()),
        "decor": ("Apt3C_Decor_Lighting", "Mesh_Apt3C_Decor", bmesh.new()),
    }

    for item in data["furniture"]:
        gkey = item["stageGroup"]
        if gkey in groups:
            _add_bespoke_item(groups[gkey][2], item, mat_idx_map)

    for _, (obj_name, mesh_name, bm) in groups.items():
        mesh = finalize_bmesh_to_mesh(bm, mesh_name, mat_list, uv_scale=0.55)
        link_object(obj_name, mesh, (0.0, 0.0, 0.0), root, col)


def _build_ceiling(data: dict, root: bpy.types.Object, col: bpy.types.Collection, mats: dict) -> bpy.types.Object:
    bm_ceil = bmesh.new()
    ceil_mats = [mats["wall_int"], mats["brass_glow"], mats["bronze"], mats["slab"]]
    cove_rooms = {"living_dining", "lounge", "master_bedroom", "bedroom_2", "bedroom_3"}

    for room in data["rooms"]:
        if room["category"] == "balcony":
            continue
        x0, z0, x1, z1 = room["boundsXZ"]
        w = max(0.3, x1 - x0) + 0.12
        d = max(0.3, z1 - z0) + 0.12
        cx, cz = (x0 + x1) * 0.5, (z0 + z1) * 0.5
        _add_oriented_box(bm_ceil, (cx, cz), 3.19, (w, 0.12, d), 0.0, 0)

        if room["id"] in cove_rooms and w > 2.2 and d > 2.2:
            cove_t = 0.28
            cove_h = 0.11
            zc = 3.075
            _add_oriented_box(bm_ceil, (cx, z0 + cove_t * 0.5), zc, (w - 0.12, cove_h, cove_t), 0.0, 0)
            _add_oriented_box(bm_ceil, (cx, z1 - cove_t * 0.5), zc, (w - 0.12, cove_h, cove_t), 0.0, 0)
            _add_oriented_box(bm_ceil, (x0 + cove_t * 0.5, cz), zc, (cove_t, cove_h, d - cove_t * 2.0 - 0.12), 0.0, 0)
            _add_oriented_box(bm_ceil, (x1 - cove_t * 0.5, cz), zc, (cove_t, cove_h, d - cove_t * 2.0 - 0.12), 0.0, 0)
            _add_oriented_box(bm_ceil, (cx, z0 + cove_t + 0.02), 3.115, (max(0.4, w - 0.72), 0.02, 0.03), 0.0, 1)
            _add_oriented_box(bm_ceil, (cx, z1 - cove_t - 0.02), 3.115, (max(0.4, w - 0.72), 0.02, 0.03), 0.0, 1)

        bx, by = _three_to_blender_xz(cx, cz)
        add_cylinder_to_bmesh(bm_ceil, 0.09, 0.09, 0.018, (bx, by, 3.122), segments=14, mat_index=1)
        add_cylinder_to_bmesh(bm_ceil, 0.11, 0.11, 0.012, (bx, by, 3.125), segments=14, mat_index=2)

    ceil_mesh = finalize_bmesh_to_mesh(bm_ceil, "Mesh_Apt3C_Ceiling", ceil_mats, uv_scale=0.35)
    return link_object("Apt3C_Ceiling", ceil_mesh, (0.0, 0.0, 0.0), root, col)


def append_outdoor_window_horizon() -> None:
    """Place Elevate Master Plan & Sector 59 terrain outside the Type 3C windows for Cycles realism."""
    ctx_blend = MODELS_SOURCE_DIR / "elevate_sector59_context.blend"
    master_blend = MODELS_SOURCE_DIR / "elevate_master_detailed.blend"
    offset = Vector((-8.0, -32.0, -64.0))

    for should_load, bpath, prefix in (
        (ctx_blend.exists(), ctx_blend, ("Sector59_",)),
        (master_blend.exists(), master_blend, ("Site_", "Tree_", "Palm_")),
    ):
        if not should_load:
            continue
        with bpy.data.libraries.load(str(bpath), link=False) as (df, dt):
            dt.objects = [n for n in df.objects if n.startswith(prefix) and not n.endswith("_Horizon")]
        for obj in dt.objects:
            if obj is None or obj.name in bpy.context.scene.collection.objects:
                continue
            bpy.context.scene.collection.objects.link(obj)
            obj.location = Vector(obj.location) + offset


def render_cycles_views(samples: int = 24) -> list[dict]:
    """Render 4 architectural Cycles viewpoints using Poly Haven HDRI + Compositor."""
    append_outdoor_window_horizon()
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
    scene.cycles.transmission_bounces = 4
    scene.render.resolution_x = 1280
    scene.render.resolution_y = 720
    scene.render.image_settings.file_format = "PNG"

    setup_hdri_world_and_compositor(scene, "daylight", sun_elev_deg=32.0, sun_az_deg=145.0, exposure=-0.85)

    sun_data = bpy.data.lights.new("Apt_Sun", type="SUN")
    sun_data.energy = 2.6
    sun_data.angle = math.radians(1.8)
    sun_obj = bpy.data.objects.new("Apt_Sun", sun_data)
    scene.collection.objects.link(sun_obj)
    sun_obj.rotation_euler = (math.radians(48), math.radians(16), math.radians(-35))

    for lname, three_loc, energy in [
        ("Fill_Living", (0.5, 2.75, -1.6), 280.0),
        ("Fill_Dining", (0.5, 2.75, 0.3), 260.0),
        ("Fill_Master", (-3.8, 2.75, -3.7), 240.0),
        ("Fill_Kitchen", (-3.8, 2.75, 3.0), 220.0),
        ("Fill_Bed2", (4.9, 2.75, -0.4), 220.0),
        ("Fill_Bed3", (1.9, 2.75, 4.4), 220.0),
    ]:
        l_data = bpy.data.lights.new(lname, type="POINT")
        l_data.energy = energy
        l_data.color = (1.0, 0.90, 0.74)
        l_data.shadow_soft_size = 0.65
        bx, by = _three_to_blender_xz(three_loc[0], three_loc[2])
        l_obj = bpy.data.objects.new(lname, l_data)
        l_obj.location = (bx, by, three_loc[1])
        l_obj.visible_glossy = False
        l_obj.visible_transmission = False
        scene.collection.objects.link(l_obj)

    cam_data = bpy.data.cameras.new("Apt_Cam")
    cam_data.clip_start = 0.1
    cam_data.clip_end = 5000.0
    cam_obj = bpy.data.objects.new("Apt_Cam", cam_data)
    scene.collection.objects.link(cam_obj)
    scene.camera = cam_obj

    views = [
        {"file": "apt3c_01_top_plan.png", "ceiling": False, "eyeThree": (0.0, 23.2, 4.4), "targetThree": (0.0, 0.2, 0.1), "lens": 29.0},
        {"file": "apt3c_02_living_balcony.png", "ceiling": True, "eyeThree": (0.45, 1.72, 1.45), "targetThree": (0.45, 1.15, -5.5), "lens": 20.0},
        {"file": "apt3c_03_master_suite.png", "ceiling": True, "eyeThree": (-5.15, 1.80, -1.9), "targetThree": (-2.45, 0.95, -3.7), "lens": 20.0},
        {"file": "apt3c_04_kitchen_dining.png", "ceiling": True, "eyeThree": (-1.35, 1.72, 2.75), "targetThree": (-4.80, 1.05, 3.05), "lens": 19.0},
    ]

    out_dir = RENDERS_DIR / "apartment_3c"
    out_dir.mkdir(parents=True, exist_ok=True)
    ceil_obj = bpy.data.objects.get("Apt3C_Ceiling")
    rendered = []
    for v in views:
        if ceil_obj is not None:
            ceil_obj.hide_render = not v["ceiling"]
            ceil_obj.hide_viewport = not v["ceiling"]
        ex, ey = _three_to_blender_xz(v["eyeThree"][0], v["eyeThree"][2])
        tx, ty = _three_to_blender_xz(v["targetThree"][0], v["targetThree"][2])
        eye = Vector((ex, ey, v["eyeThree"][1]))
        tgt = Vector((tx, ty, v["targetThree"][1]))
        cam_obj.location = eye
        cam_obj.rotation_euler = (tgt - eye).to_track_quat("-Z", "Y").to_euler()
        cam_data.lens = v["lens"]

        out_path = out_dir / v["file"]
        scene.render.filepath = str(out_path)
        bpy.ops.render.render(write_still=True)
        rendered.append({"file": str(out_path.relative_to(REPO_ROOT)), "bytes": out_path.stat().st_size})
        print(f"[apt3c_render] {v['file']} ({out_path.stat().st_size:,} B)", flush=True)

    return rendered


def build_apartment_3c(samples: int = 24, render_preview: bool = True) -> dict:
    if not BLUEPRINT_3C_PATH.exists():
        raise FileNotFoundError(f"Missing {BLUEPRINT_3C_PATH}")
    data = json.loads(BLUEPRINT_3C_PATH.read_text(encoding="utf-8"))

    ensure_clean_scene()
    mats = build_interior_materials()
    col = bpy.data.collections.new("Elevate_Type3C_Apartment")
    bpy.context.scene.collection.children.link(col)
    root = link_object("Apt3C_Root", None, (0.0, 0.0, 0.0), None, col)
    root["apartmentType"] = data["meta"]["id"]
    root["provenance"] = "BROCHURE_P29_HRERA_A32_A40_DEMONSTRATION"

    _build_slab_and_flooring(data, root, col, mats)
    _build_columns_and_walls(data, root, col, mats)
    _build_fittings_furniture_decor(data, root, col, mats)
    ceiling_obj = _build_ceiling(data, root, col, mats)

    blend_path = MODELS_SOURCE_DIR / "elevate_apartment_3c.blend"
    raw_glb_path = MODELS_RAW_DIR / "elevate_apartment_3c.glb"
    save_blend_and_export_glb(blend_path, raw_glb_path)

    ceiling_obj.hide_render = True
    renders = render_cycles_views(samples=samples) if render_preview else []
    return {
        "blend": str(blend_path.relative_to(REPO_ROOT)),
        "rawGlb": str(raw_glb_path.relative_to(REPO_ROOT)),
        "rawBytes": raw_glb_path.stat().st_size,
        "renders": renders,
    }


def main() -> None:
    argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else sys.argv[1:]
    parser = argparse.ArgumentParser()
    parser.add_argument("--samples", type=int, default=24)
    parser.add_argument("--no-render", action="store_true")
    args = parser.parse_args(argv)
    info = build_apartment_3c(samples=args.samples, render_preview=not args.no_render)
    print("[apartment_builder]", json.dumps(info, indent=2))


if __name__ == "__main__":
    main()
