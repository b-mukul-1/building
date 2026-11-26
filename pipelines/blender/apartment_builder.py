"""Reusable procedural Blender interior & furniture pipeline for Elevate apartments.

Reads structured coordinate geometry from `research/data/apartment-3c-blueprint.json`
(and supports future apartment types using the same schema), builds separated functional
architectural groups for Three.js 10-stage construction animation, exports .blend & .glb,
and renders 4 Cycles CPU inspection viewpoints for collision & visual audit.
"""

from __future__ import annotations

import argparse
import json
import math
import sys
from pathlib import Path

import bmesh
import bpy
from mathutils import Matrix, Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
from common import (
    MODELS_RAW_DIR,
    MODELS_SOURCE_DIR,
    RENDERS_DIR,
    REPO_ROOT,
    ensure_clean_scene,
    save_blend_and_export_glb,
)
from geometry_utils import add_box_to_bmesh, add_cylinder_to_bmesh, finalize_bmesh_to_mesh, link_object
from materials import _add_procedural_noise_bump, _get_or_create_material


BLUEPRINT_3C_PATH = REPO_ROOT / "research" / "data" / "apartment-3c-blueprint.json"


def build_interior_materials() -> dict[str, bpy.types.Material]:
    """Create luxury PBR material palette calibrated for both Cycles and glTF 2.0 WebGL."""
    mats: dict[str, bpy.types.Material] = {}

    noisy_specs = [
        ("slab", "Mat_AptSlabConcrete", (0.28, 0.27, 0.25, 1.0), (0.34, 0.33, 0.30, 1.0), 0.85, 0.0, 0.14),
        ("wall_ext", "Mat_AptWallExt", (0.86, 0.84, 0.79, 1.0), (0.91, 0.89, 0.85, 1.0), 0.78, 0.0, 0.05),
        ("wall_int", "Mat_AptWallInt", (0.89, 0.87, 0.83, 1.0), (0.93, 0.91, 0.88, 1.0), 0.76, 0.0, 0.04),
        ("column", "Mat_AptColumnStone", (0.76, 0.73, 0.68, 1.0), (0.82, 0.79, 0.74, 1.0), 0.70, 0.0, 0.04),
        ("marble", "Mat_BottochinoMarble", (0.80, 0.76, 0.68, 1.0), (0.89, 0.85, 0.77, 1.0), 0.16, 0.02, 0.04),
        ("wood_floor", "Mat_EuropeanOak", (0.31, 0.21, 0.13, 1.0), (0.41, 0.29, 0.18, 1.0), 0.42, 0.0, 0.10),
        ("walnut", "Mat_AmericanWalnut", (0.14, 0.08, 0.045, 1.0), (0.21, 0.125, 0.072, 1.0), 0.36, 0.0, 0.08),
        ("tile_bath", "Mat_LimestoneTile", (0.40, 0.39, 0.36, 1.0), (0.48, 0.47, 0.43, 1.0), 0.52, 0.0, 0.08),
        ("tile_kitch", "Mat_SlateKitchenTile", (0.16, 0.17, 0.17, 1.0), (0.22, 0.23, 0.22, 1.0), 0.38, 0.02, 0.08),
        ("timber_deck", "Mat_BalconyTimber", (0.26, 0.17, 0.11, 1.0), (0.36, 0.24, 0.15, 1.0), 0.58, 0.0, 0.12),
        ("quartz", "Mat_CalacattaQuartz", (0.88, 0.87, 0.84, 1.0), (0.95, 0.94, 0.92, 1.0), 0.14, 0.02, 0.03),
        ("fabric_oat", "Mat_BoucleLinen", (0.64, 0.60, 0.52, 1.0), (0.72, 0.68, 0.60, 1.0), 0.90, 0.0, 0.12),
        ("fabric_sage", "Mat_SageVelvet", (0.20, 0.29, 0.23, 1.0), (0.26, 0.36, 0.29, 1.0), 0.88, 0.0, 0.10),
        ("linen_white", "Mat_BeddingWhite", (0.91, 0.90, 0.87, 1.0), (0.96, 0.95, 0.93, 1.0), 0.85, 0.0, 0.06),
        ("foliage", "Mat_IndoorPalm", (0.08, 0.22, 0.07, 1.0), (0.14, 0.32, 0.11, 1.0), 0.55, 0.0, 0.06),
    ]
    for key, name, col_a, col_b, rough, metal, bump_str in noisy_specs:
        mat, nt, bsdf = _get_or_create_material(name)
        bsdf.inputs["Roughness"].default_value = rough
        bsdf.inputs["Metallic"].default_value = metal
        _add_procedural_noise_bump(
            nt, bsdf, scale=4.0, detail=6.0, strength=bump_str, color_a=col_a, color_b=col_b
        )
        mats[key] = mat

    # Smooth metals, porcelain, glass, lacquer, dark OLED & emissive brass
    flat_specs = [
        ("bronze", "Mat_BrushedBronze", (0.18, 0.14, 0.10, 1.0), 0.30, 0.86, 1.0),
        ("chrome", "Mat_ChromeFixture", (0.64, 0.65, 0.66, 1.0), 0.26, 0.90, 1.0),
        ("porcelain", "Mat_SanitaryPorcelain", (0.95, 0.95, 0.94, 1.0), 0.08, 0.0, 1.0),
        ("lacquer", "Mat_TaupeLacquer", (0.31, 0.28, 0.25, 1.0), 0.32, 0.04, 1.0),
        ("oled", "Mat_OledDisplay", (0.025, 0.028, 0.035, 1.0), 0.12, 0.22, 1.0),
        ("glass_clear", "Mat_ClearArchGlass", (0.55, 0.72, 0.76, 1.0), 0.04, 0.08, 0.22),
        ("curtain", "Mat_SheerCurtain", (0.91, 0.89, 0.84, 1.0), 0.84, 0.0, 0.82),
    ]
    for key, name, col, rough, metal, alpha in flat_specs:
        mat, _, bsdf = _get_or_create_material(name)
        bsdf.inputs["Base Color"].default_value = col
        bsdf.inputs["Roughness"].default_value = rough
        bsdf.inputs["Metallic"].default_value = metal
        bsdf.inputs["Alpha"].default_value = alpha
        if alpha < 0.99 and hasattr(mat, "blend_method"):
            mat.blend_method = "BLEND"
        mats[key] = mat

    mat_lamp, _, bsdf_lamp = _get_or_create_material("Mat_WarmBrassLamp")
    bsdf_lamp.inputs["Base Color"].default_value = (0.96, 0.84, 0.56, 1.0)
    bsdf_lamp.inputs["Roughness"].default_value = 0.20
    bsdf_lamp.inputs["Emission Color"].default_value = (1.0, 0.82, 0.50, 1.0)
    bsdf_lamp.inputs["Emission Strength"].default_value = 4.2
    mats["brass_glow"] = mat_lamp

    return mats


def _three_to_blender_xz(x: float, z_three: float) -> tuple[float, float]:
    """Convert Three.js (x, z) horizontal plane into Blender (x, -z_three) XY plane."""
    return (x, -z_three)


def _add_oriented_box(
    bm: bmesh.types.BMesh,
    center_three: tuple[float, float],
    y_center: float,
    size_whd_three: tuple[float, float, float],
    rot_y_deg: float,
    mat_index: int,
) -> None:
    """Create box centered in Three.js XZ and vertical Y inside Blender Z-up BMesh."""
    bx, by = _three_to_blender_xz(center_three[0], center_three[1])
    w, h, d = size_whd_three
    # Rotate around Blender +Z == Three +Y (note Three Y-rot == Blender Z-rot sign parity)
    add_box_to_bmesh(
        bm,
        (w, d, h),
        (bx, by, y_center),
        mat_index=mat_index,
        rot_z=math.radians(-rot_y_deg),
    )


def _build_slab_and_flooring(data: dict, root: bpy.types.Object, col: bpy.types.Collection, mats: dict) -> None:
    # 1. Apt3C_Slab (structural RC floor slab + balcony cantilever pads)
    bm_slab = bmesh.new()
    slab_mats = [mats["slab"], mats["quartz"]]
    for room in data["rooms"]:
        x0, z0, x1, z1 = room["boundsXZ"]
        w = (x1 - x0) + 0.16
        d = (z1 - z0) + 0.16
        _add_oriented_box(bm_slab, ((x0 + x1) * 0.5, (z0 + z1) * 0.5), -0.11, (w, 0.22, d), 0.0, 0)
    bmesh.ops.recalc_face_normals(bm_slab, faces=bm_slab.faces)
    slab_mesh = finalize_bmesh_to_mesh(bm_slab, "Mesh_Apt3C_Slab", slab_mats)
    link_object("Apt3C_Slab", slab_mesh, (0.0, 0.0, 0.0), root, col)

    # 2. Apt3C_Flooring (finish stone/wood/tile overlays sitting at Z = 0..+0.025m)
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
    bmesh.ops.recalc_face_normals(bm_floor, faces=bm_floor.faces)
    floor_mesh = finalize_bmesh_to_mesh(bm_floor, "Mesh_Apt3C_Flooring", floor_mat_list)
    link_object("Apt3C_Flooring", floor_mesh, (0.0, 0.0, 0.0), root, col)


def _build_columns_and_walls(data: dict, root: bpy.types.Object, col: bpy.types.Collection, mats: dict) -> None:
    # 3. Apt3C_Columns (+15mm proud above walls so structural RC reveals never Z-fight in Cycles)
    bm_col = bmesh.new()
    for c in data["columns"]:
        cx, cz = c["centerXZ"]
        w, h, d = c["sizeM"]
        h_col = h + 0.015
        _add_oriented_box(bm_col, (cx, cz), h_col * 0.5, (w, h_col, d), 0.0, 0)
    bmesh.ops.recalc_face_normals(bm_col, faces=bm_col.faces)
    col_mesh = finalize_bmesh_to_mesh(bm_col, "Mesh_Apt3C_Columns", [mats["column"]])
    link_object("Apt3C_Columns", col_mesh, (0.0, 0.0, 0.0), root, col)

    # 4. Separate External & Internal Walls with Real Cutout Apertures + Doors & Windows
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
            # Solid curb (0.14m) + balcony glass railing panel up to 1.20m + slim bronze handrail
            mid_bx, mid_by = (bx1 + bx2) * 0.5, (by1 + by2) * 0.5
            add_box_to_bmesh(bm_wext, (wlen, thick, 0.14), (mid_bx, mid_by, 0.07), mat_index=0, rot_z=angle_blender)
            add_box_to_bmesh(bm_open, (wlen, 0.035, wall_h - 0.18), (mid_bx, mid_by, 0.14 + (wall_h - 0.18) * 0.5), mat_index=1, rot_z=angle_blender)
            add_box_to_bmesh(bm_open, (wlen + 0.04, 0.06, 0.05), (mid_bx, mid_by, wall_h - 0.02), mat_index=0, rot_z=angle_blender)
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

            # Sill masonry below windows
            if sill > 0.03:
                add_box_to_bmesh(target_bm, (op_l, thick, sill), (obx, oby, sill * 0.5), mat_index=0, rot_z=angle_blender)
            # Lintel masonry above door/window
            if wall_h > head + 0.04:
                lh = wall_h - head
                add_box_to_bmesh(target_bm, (op_l, thick, lh), (obx, oby, head + lh * 0.5), mat_index=0, rot_z=angle_blender)

            # Door / Window / Slider assembly in Apt3C_Doors_Windows
            op_type = op["type"]
            op_h = head - sill
            op_zc = sill + op_h * 0.5
            if op_type in ("window", "slider"):
                # Non-overlapping perimeter mullions + glass pane + mid mullion
                add_box_to_bmesh(bm_open, (op_l, 0.06, 0.045), (obx, oby, sill + 0.0225), mat_index=0, rot_z=angle_blender)
                add_box_to_bmesh(bm_open, (op_l, 0.06, 0.045), (obx, oby, head - 0.0225), mat_index=0, rot_z=angle_blender)
                jamb_h = max(0.2, op_h - 0.095)
                for end_off in (-op_l * 0.5 + 0.03, 0.0 if op_l > 1.3 else None, op_l * 0.5 - 0.03):
                    if end_off is None:
                        continue
                    mx = ox + ux * end_off
                    mz = oz + uz * end_off
                    mbx, mby = _three_to_blender_xz(mx, mz)
                    add_box_to_bmesh(bm_open, (0.048, 0.056, jamb_h), (mbx, mby, op_zc), mat_index=0, rot_z=angle_blender)
                add_box_to_bmesh(bm_open, (op_l - 0.11, 0.022, op_h - 0.10), (obx, oby, op_zc), mat_index=1, rot_z=angle_blender)
            elif op_type == "door":
                # Non-overlapping walnut frame + hinged walnut leaf (ajar 26 deg from left jamb)
                add_box_to_bmesh(bm_open, (op_l, thick + 0.016, 0.045), (obx, oby, head - 0.0225), mat_index=2, rot_z=angle_blender)
                jamb_h = max(0.2, op_h - 0.05)
                jamb_zc = sill + jamb_h * 0.5
                for end_off in (-op_l * 0.5 + 0.028, op_l * 0.5 - 0.028):
                    mbx, mby = _three_to_blender_xz(ox + ux * end_off, oz + uz * end_off)
                    add_box_to_bmesh(bm_open, (0.048, thick + 0.016, jamb_h), (mbx, mby, jamb_zc), mat_index=2, rot_z=angle_blender)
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
                )
            elif op_type == "arched_opening":
                add_box_to_bmesh(bm_open, (op_l, thick + 0.016, 0.045), (obx, oby, head - 0.0225), mat_index=2, rot_z=angle_blender)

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
        bmesh.ops.recalc_face_normals(mesh_bm, faces=mesh_bm.faces)
        mesh = finalize_bmesh_to_mesh(mesh_bm, mname, mlist)
        link_object(obj_name, mesh, (0.0, 0.0, 0.0), root, col)


def _add_bespoke_item(
    bm: bmesh.types.BMesh,
    item: dict,
    mat_idx_map: dict[str, int],
) -> None:
    """Create articulated BMesh geometry for fittings, bespoke furniture, or decor items."""
    kind = item["kind"]
    cx, cz = item["centerXZ"]
    w, h, d = item["sizeM"]
    rot_deg = float(item.get("rotDeg", 0.0))
    bx0, by0 = _three_to_blender_xz(cx, cz)
    rad = math.radians(-rot_deg)
    cos_r, sin_r = math.cos(rad), math.sin(rad)

    def place_part(lx: float, lz_three: float, ly_up: float, pw: float, pd: float, ph: float, mat_key: str, extra_rot: float = 0.0) -> None:
        # Rotate local XZ offset by rot_deg around item center
        rlx = lx * math.cos(math.radians(rot_deg)) - lz_three * math.sin(math.radians(rot_deg))
        rlz = lx * math.sin(math.radians(rot_deg)) + lz_three * math.cos(math.radians(rot_deg))
        pbx, pby = _three_to_blender_xz(cx + rlx, cz + rlz)
        add_box_to_bmesh(bm, (pw, pd, ph), (pbx, pby, ly_up), mat_index=mat_idx_map[mat_key], rot_z=rad + math.radians(-extra_rot))

    def place_cyl(lx: float, lz_three: float, ly_up: float, r_bot: float, r_top: float, depth: float, mat_key: str, segs: int = 12) -> None:
        rlx = lx * math.cos(math.radians(rot_deg)) - lz_three * math.sin(math.radians(rot_deg))
        rlz = lx * math.sin(math.radians(rot_deg)) + lz_three * math.cos(math.radians(rot_deg))
        pbx, pby = _three_to_blender_xz(cx + rlx, cz + rlz)
        add_cylinder_to_bmesh(bm, r_bot, r_top, depth, (pbx, pby, ly_up), segments=segs, mat_index=mat_idx_map[mat_key])

    _ = (bx0, by0, cos_r, sin_r)

    if kind == "kitchen_counter":
        place_part(0, 0, h * 0.46, w - 0.02, d - 0.02, h - 0.08, "lacquer")
        place_part(0, 0, h - 0.025, w, d, 0.05, "quartz")
        if w > 2.2:
            # Upper suspended cabinetry along wall + brushed faucet
            place_part(0, -d * 0.22, 2.15, w - 0.10, d * 0.55, 0.72, "lacquer")
            place_cyl(0.45, 0.0, h + 0.14, 0.025, 0.02, 0.28, "chrome", 8)
    elif kind == "kitchen_hob":
        place_part(0, 0, 0.915, w, d, 0.03, "bronze")
        place_part(0, -0.05, 1.95, w * 0.95, d * 0.85, 0.55, "chrome")
        place_part(0, -0.05, 2.55, 0.34, 0.28, 0.75, "chrome")
    elif kind == "appliance_tall":
        place_part(0, 0, h * 0.5, w, d, h, "chrome")
        place_part(0.02, d * 0.51, h * 0.5, 0.02, 0.02, h * 0.7, "bronze")
    elif kind == "vanity_basin":
        place_part(0, 0, 0.58, w - 0.04, d - 0.04, 0.42, "walnut")
        place_part(0, 0, 0.81, w, d, 0.04, "quartz")
        place_cyl(0, 0.02, 0.89, 0.20, 0.24, 0.13, "porcelain", 16)
        place_part(0, -d * 0.45, 1.50, w * 0.85, 0.03, 0.92, "glass_clear")
    elif kind == "wc_pan":
        place_part(0, -d * 0.35, 0.55, w, 0.14, 1.10, "wall_int")
        place_cyl(0, 0.08, 0.28, 0.16, 0.21, 0.26, "porcelain", 16)
        place_part(0, 0.06, 0.42, w * 0.80, d * 0.65, 0.04, "porcelain")
    elif kind == "shower_glass":
        place_part(0, 0, 0.025, w, d, 0.05, "quartz")
        place_part(0, -d * 0.46, h * 0.5, w, 0.03, h, "glass_clear")
        place_part(0, 0.0, h - 0.14, 0.22, 0.22, 0.018, "bronze")
    elif kind == "rug":
        place_part(0, 0, 0.015, w, d, 0.03, "fabric_sage")
    elif kind == "sofa_l_shape":
        # Non-overlapping modular sectional (main seat + forward chaise extension)
        for lx in (-w * 0.44, w * 0.44):
            for lz in (-d * 0.44, d * 0.44):
                place_cyl(lx, lz, 0.08, 0.025, 0.02, 0.16, "bronze", 8)
        place_part(0, -d * 0.18, 0.22, w * 0.98, d * 0.56, 0.16, "walnut")
        place_part(-w * 0.26, d * 0.28, 0.215, w * 0.46, d * 0.34, 0.15, "walnut")
        place_part(0.02, -d * 0.16, 0.36, w * 0.92, d * 0.50, 0.16, "fabric_oat")
        place_part(-w * 0.26, d * 0.28, 0.355, w * 0.44, d * 0.33, 0.15, "fabric_oat")
        # Backrest + left arm (offset clear of seat cushions)
        place_part(0, -d * 0.44, 0.54, w, 0.18, 0.46, "fabric_oat")
        place_part(-w * 0.45, 0.02, 0.45, 0.16, d * 0.92, 0.34, "fabric_oat")
        # Accent pillows
        place_part(-w * 0.24, -d * 0.26, 0.54, 0.38, 0.16, 0.28, "fabric_sage", 12)
        place_part(w * 0.22, -d * 0.26, 0.54, 0.38, 0.16, 0.28, "fabric_sage", -10)
    elif kind == "loveseat":
        place_part(0, 0, 0.24, w, d, 0.18, "walnut")
        place_part(0, 0.04, 0.39, w * 0.90, d * 0.82, 0.18, "fabric_oat")
        place_part(0, -d * 0.40, 0.58, w, 0.20, 0.48, "fabric_oat")
        place_part(-w * 0.34, -d * 0.22, 0.56, 0.34, 0.16, 0.30, "fabric_sage", 14)
    elif kind == "coffee_table":
        place_cyl(-w * 0.28, 0, 0.18, 0.14, 0.16, 0.36, "quartz", 14)
        place_cyl(w * 0.28, 0, 0.18, 0.14, 0.16, 0.36, "quartz", 14)
        place_part(0, 0, h - 0.03, w, d, 0.06, "marble")
        # Architectural coffee-table books & ceramic bowl decor
        place_part(-w * 0.16, 0.04, h + 0.02, 0.28, 0.22, 0.04, "lacquer", 8)
        place_cyl(w * 0.18, -0.04, h + 0.045, 0.06, 0.11, 0.08, "porcelain", 14)
    elif kind == "tv_console":
        place_part(0, 0, 0.26, w, d, 0.40, "walnut")
        place_part(0, 0, h * 0.90, w * 0.98, d * 0.98, 0.04, "marble")
        place_part(0, -d * 0.28, 1.24, w * 0.72, 0.045, 0.84, "oled")
        place_part(0, -d * 0.31, 1.24, w * 0.735, 0.02, 0.86, "bronze")
    elif kind == "side_table":
        place_part(0, 0, h - 0.03, w, d, 0.05, "marble")
        place_part(-w * 0.38, 0, h * 0.48, 0.05, d * 0.88, h - 0.05, "bronze")
        place_part(w * 0.38, 0, h * 0.48, 0.05, d * 0.88, h - 0.05, "bronze")
    elif kind == "dining_table_6":
        place_cyl(-w * 0.28, 0, h * 0.46, 0.16, 0.20, h - 0.08, "walnut", 16)
        place_cyl(w * 0.28, 0, h * 0.46, 0.16, 0.20, h - 0.08, "walnut", 16)
        place_part(0, 0, h - 0.025, w, d, 0.048, "quartz")
        # Sculpted centerpiece tray & sculptural ceramic vessel
        place_part(0, 0, h + 0.015, 0.46, 0.28, 0.025, "walnut")
        place_cyl(-0.08, 0, h + 0.11, 0.055, 0.085, 0.17, "lacquer", 14)
        place_cyl(0.10, 0.02, h + 0.06, 0.065, 0.085, 0.075, "porcelain", 14)
        # 6 airy dining chairs with 4 slender walnut legs, boucle pad, curved walnut back
        for sx in (-w * 0.31, 0.0, w * 0.31):
            for sz_sign in (-1, 1):
                cz_chair = sz_sign * (d * 0.5 + 0.25)
                place_part(sx, cz_chair, 0.45, 0.42, 0.42, 0.065, "fabric_oat")
                place_part(sx, cz_chair + sz_sign * 0.19, 0.67, 0.40, 0.04, 0.40, "walnut")
                for lx_off in (-0.17, 0.17):
                    for lz_off in (-0.17, 0.17):
                        place_cyl(sx + lx_off, cz_chair + lz_off, 0.21, 0.018, 0.014, 0.42, "walnut", 8)
    elif kind in ("bed_king", "bed_queen"):
        # Universal rule: local -Z is headboard/wall-back edge, local +Z faces into room
        place_part(0, 0.04, 0.17, w * 0.88, d * 0.90, 0.22, "walnut")
        place_part(0, 0.06, 0.38, w * 0.84, d * 0.86, 0.22, "linen_white")
        place_part(0, 0.32, 0.43, w * 0.86, d * 0.50, 0.14, "fabric_sage")
        place_part(0, -d * 0.44, h * 0.50, w * 0.94, 0.12, h * 0.88, "fabric_oat")
        # Twin pillows & nightstands + warm glowing lamps
        for px in (-w * 0.22, w * 0.22):
            place_part(px, -d * 0.28, 0.53, w * 0.32, 0.32, 0.10, "linen_white")
        for nx_sign in (-1, 1):
            ns_x = nx_sign * (w * 0.52 + 0.26)
            place_part(ns_x, -d * 0.32, 0.25, 0.46, 0.42, 0.46, "walnut")
            place_cyl(ns_x, -d * 0.32, 0.62, 0.12, 0.14, 0.24, "brass_glow", 12)
    elif kind == "wardrobe":
        place_part(0, 0, h * 0.5, w, d, h, "walnut")
        place_part(0, d * 0.49, h * 0.5, w * 0.96, 0.02, h * 0.96, "lacquer")
        place_part(0, d * 0.505, h * 0.5, 0.035, 0.02, h * 0.92, "bronze")
    elif kind == "lounge_chair":
        place_part(0, 0, 0.32, w * 0.82, d * 0.82, 0.14, "fabric_oat")
        place_part(0, -d * 0.34, 0.56, w * 0.80, 0.14, 0.42, "walnut")
        place_part(0, 0, 0.16, w * 0.72, d * 0.72, 0.28, "walnut")
    elif kind == "planter_palm":
        place_cyl(0, 0, 0.28, 0.22, 0.28, 0.56, "quartz", 14)
        for ang_deg in range(0, 360, 60):
            ar = math.radians(ang_deg)
            place_cyl(0.14 * math.cos(ar), 0.14 * math.sin(ar), 1.05, 0.06, 0.22, 0.95, "foliage", 6)
    elif kind == "curtain_drapes":
        # Open architectural side-gathered sheer linen panels (leaving central 56% open vista)
        place_part(0, 0, h + 0.03, w + 0.10, 0.05, 0.04, "bronze")
        panel_w = w * 0.21
        for side in (-1, 1):
            side_center = side * (w * 0.5 - panel_w * 0.5)
            for i in range(4):
                fx = side_center - panel_w * 0.38 + (i / 3.0) * panel_w * 0.76
                place_part(fx, 0.02, h * 0.5, 0.09, d * 0.85, h - 0.05, "curtain", (14 if i % 2 else -14))
    elif kind == "chandelier":
        place_part(0, 0, 2.42, w, 0.08, 0.08, "brass_glow")
        place_part(0, 0, 2.48, w + 0.06, 0.12, 0.04, "bronze")
        for sx in (-w * 0.35, w * 0.35):
            place_cyl(sx, 0, 2.82, 0.015, 0.015, 0.68, "bronze", 8)
    elif kind == "floor_lamp":
        place_cyl(0, 0, 0.02, 0.18, 0.18, 0.04, "bronze", 14)
        place_cyl(0, 0, h * 0.48, 0.02, 0.02, h * 0.9, "bronze", 8)
        place_cyl(0, 0, h - 0.12, 0.16, 0.12, 0.24, "brass_glow", 14)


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

    for gkey, (obj_name, mesh_name, bm) in groups.items():
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        mesh = finalize_bmesh_to_mesh(bm, mesh_name, mat_list)
        link_object(obj_name, mesh, (0.0, 0.0, 0.0), root, col)


def _build_ceiling(data: dict, root: bpy.types.Object, col: bpy.types.Collection, mats: dict) -> bpy.types.Object:
    """Create interior ceiling soffits, perimeter dropped cove trays, LED cove trim & downlights."""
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
        # Main upper ceiling soffit / roof slab covering habitable zones
        _add_oriented_box(bm_ceil, (cx, cz), 3.19, (w, 0.12, d), 0.0, 0)

        if room["id"] in cove_rooms and w > 2.2 and d > 2.2:
            # Perimeter dropped gypsum cove bulkhead (3.01..3.13m) + glowing LED cove strip + center recessed disk
            cove_t = 0.28
            cove_h = 0.11
            zc = 3.075
            _add_oriented_box(bm_ceil, (cx, z0 + cove_t * 0.5), zc, (w - 0.12, cove_h, cove_t), 0.0, 0)
            _add_oriented_box(bm_ceil, (cx, z1 - cove_t * 0.5), zc, (w - 0.12, cove_h, cove_t), 0.0, 0)
            _add_oriented_box(bm_ceil, (x0 + cove_t * 0.5, cz), zc, (cove_t, cove_h, d - cove_t * 2.0 - 0.12), 0.0, 0)
            _add_oriented_box(bm_ceil, (x1 - cove_t * 0.5, cz), zc, (cove_t, cove_h, d - cove_t * 2.0 - 0.12), 0.0, 0)
            # Warm LED inner cove strips
            _add_oriented_box(bm_ceil, (cx, z0 + cove_t + 0.02), 3.115, (max(0.4, w - 0.72), 0.02, 0.03), 0.0, 1)
            _add_oriented_box(bm_ceil, (cx, z1 - cove_t - 0.02), 3.115, (max(0.4, w - 0.72), 0.02, 0.03), 0.0, 1)

        # Flush architectural recessed LED downlights
        bx, by = _three_to_blender_xz(cx, cz)
        add_cylinder_to_bmesh(bm_ceil, 0.09, 0.09, 0.018, (bx, by, 3.122), segments=12, mat_index=1)
        add_cylinder_to_bmesh(bm_ceil, 0.11, 0.11, 0.012, (bx, by, 3.125), segments=12, mat_index=2)

    bmesh.ops.recalc_face_normals(bm_ceil, faces=bm_ceil.faces)
    ceil_mesh = finalize_bmesh_to_mesh(bm_ceil, "Mesh_Apt3C_Ceiling", ceil_mats)
    return link_object("Apt3C_Ceiling", ceil_mesh, (0.0, 0.0, 0.0), root, col)


def render_cycles_views(samples: int = 24) -> list[dict]:
    """Render 4 architectural Cycles CPU viewpoints for geometry & collision verification."""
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
    scene.view_settings.view_transform = "AgX"
    try:
        scene.view_settings.look = "AgX - Medium Contrast"
    except TypeError:
        pass
    scene.view_settings.exposure = -0.95

    world = bpy.data.worlds.new("AptInteriorSky")
    scene.world = world
    if not world.use_nodes:
        world.use_nodes = True
    nt = world.node_tree
    nt.nodes.clear()
    bg = nt.nodes.new("ShaderNodeBackground")
    bg.inputs["Strength"].default_value = 0.24
    sky = nt.nodes.new("ShaderNodeTexSky")
    avail = [i.identifier for i in sky.bl_rna.properties["sky_type"].enum_items]
    sky.sky_type = "MULTIPLE_SCATTERING" if "MULTIPLE_SCATTERING" in avail else "PREETHAM"
    if hasattr(sky, "sun_elevation"):
        sky.sun_elevation = math.radians(32.0)
    if hasattr(sky, "sun_rotation"):
        sky.sun_rotation = math.radians(145.0)
    out = nt.nodes.new("ShaderNodeOutputWorld")
    nt.links.new(sky.outputs["Color"], bg.inputs["Color"])
    nt.links.new(bg.outputs["Background"], out.inputs["Surface"])

    # Golden sun + subtle interior fill lights for crisp interior photography
    sun_data = bpy.data.lights.new("Apt_Sun", type="SUN")
    sun_data.energy = 2.4
    sun_data.angle = math.radians(2.0)
    sun_obj = bpy.data.objects.new("Apt_Sun", sun_data)
    scene.collection.objects.link(sun_obj)
    sun_obj.rotation_euler = (math.radians(48), math.radians(16), math.radians(-35))

    for lname, three_loc, energy in [
        ("Fill_Living", (0.5, 2.75, -1.6), 420.0),
        ("Fill_Dining", (0.5, 2.75, 0.3), 380.0),
        ("Fill_Master", (-3.8, 2.75, -3.7), 340.0),
        ("Fill_Kitchen", (-3.8, 2.75, 3.0), 320.0),
        ("Fill_Bed2", (4.9, 2.75, -0.4), 320.0),
        ("Fill_Bed3", (1.9, 2.75, 4.4), 320.0),
    ]:
        l_data = bpy.data.lights.new(lname, type="POINT")
        l_data.energy = energy
        l_data.color = (1.0, 0.92, 0.78)
        l_data.shadow_soft_size = 0.65
        bx, by = _three_to_blender_xz(three_loc[0], three_loc[2])
        l_obj = bpy.data.objects.new(lname, l_data)
        l_obj.location = (bx, by, three_loc[1])
        scene.collection.objects.link(l_obj)

    cam_data = bpy.data.cameras.new("Apt_Cam")
    cam_data.clip_start = 0.1
    cam_data.clip_end = 500.0
    cam_obj = bpy.data.objects.new("Apt_Cam", cam_data)
    scene.collection.objects.link(cam_obj)
    scene.camera = cam_obj

    views = [
        {
            "file": "apt3c_01_top_plan.png",
            "eyeThree": (0.0, 23.2, 4.4),
            "targetThree": (0.0, 0.2, 0.1),
            "lens": 29.0,
        },
        {
            "file": "apt3c_02_living_balcony.png",
            "eyeThree": (0.45, 2.0, 1.4),
            "targetThree": (0.45, 1.05, -5.5),
            "lens": 21.0,
        },
        {
            "file": "apt3c_03_master_suite.png",
            "eyeThree": (-5.15, 2.05, -1.9),
            "targetThree": (-2.45, 0.90, -3.7),
            "lens": 21.0,
        },
        {
            "file": "apt3c_04_kitchen_dining.png",
            "eyeThree": (0.85, 2.10, 0.85),
            "targetThree": (-3.60, 0.95, 2.95),
            "lens": 19.0,
        },
    ]

    out_dir = RENDERS_DIR / "apartment_3c"
    out_dir.mkdir(parents=True, exist_ok=True)
    rendered = []
    for v in views:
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

    # Keep top-down dollhouse overview renders unobstructed while retaining ceiling inside blend/glb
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
