"""Parametric RBTA / Arcop 5-tower architectural generator for Conscient x Hines Elevate.

Builds articulated H-wing 4-unit towers (A, B, D, E) with stepped crowns (S+29/S+31,
S+31/S+33), twin-wing panoramic Tower C (S+30), projecting chamfered eyebrow cornices,
L-shaped 1.8m balconies, 1.2m glass balustrades with spigot stanchions, recessed bronze
UPVC double glazing mapped with organic per-bay interior parallax/twilight cells,
vertical GRC Jaali core screens, double-height travertine ashlar podium stilts, and
monumental RBTA rooftop pergola portal crowns.

Every floor `TW_{id}_F{00..NN}` preserves its exact name, base transform & metadata.
"""

from __future__ import annotations

import bmesh
import bpy

from geometry_utils import (
    add_box_to_bmesh,
    apply_atlas_uvs_to_faces,
    ensure_box_uvs,
    finalize_bmesh_to_mesh,
    link_object,
)


def floor_elevation_m(level: int) -> float:
    """Vertical datum verified from HRERA Drawings A-38 & A-43."""
    if level == 0:
        return 0.0
    return 9.0 + (level - 1) * 3.35


def _material_slot_list(mats: dict[str, bpy.types.Material]) -> list[bpy.types.Material]:
    return [
        mats["ivory_plaster"],   # 0
        mats["travertine"],      # 1
        mats["stilt"],           # 2
        mats["bronze_frame"],    # 3
        mats["arch_glass"],      # 4
        mats["balcony_glass"],   # 5
        mats["grc_jaali"],       # 6
    ]


def _add_wing_bay_geometry(
    bm: bmesh.types.BMesh,
    cx: float,
    cy: float,
    x_sign: int,
    y_sign: int,
    wing_w: float,
    wing_d: float,
    floor_h: float,
    lod: str,
    glass_faces_out: list[bmesh.types.BMFace],
    is_crown: bool = False,
) -> None:
    """Build one apartment wing with chamfered eyebrow cornices, glazing, & balcony details."""
    slab_t = 0.34
    bev_arch = 0.025 if lod == "detailed" else 0.0

    # Main floor slab (z=0..slab_t) + subtle projecting RBTA perimeter cornice brow at floor base
    add_box_to_bmesh(
        bm,
        (wing_w + 0.56, wing_d + 0.56, 0.14),
        (cx, cy, 0.07),
        mat_index=0,
        bevel=bev_arch,
    )
    add_box_to_bmesh(bm, (wing_w + 0.35, wing_d + 0.35, slab_t), (cx, cy, slab_t * 0.5), mat_index=0)

    # Inner recessed apartment core box (glazed envelope with organic interior bay atlas UVs)
    inner_w = wing_w - 0.58
    inner_d = wing_d - 0.58
    glaze_h = floor_h - slab_t
    glaze_z = slab_t + glaze_h * 0.5
    glaze_faces = add_box_to_bmesh(bm, (inner_w, inner_d, glaze_h), (cx, cy, glaze_z), mat_index=4)
    glass_faces_out.extend(glaze_faces)

    # Corner & mid-bay ivory plaster structural piers (RBTA grid articulation)
    pier_w = 0.72
    pier_h = glaze_h
    outer_x = cx + x_sign * (wing_w * 0.5 - 0.12)
    outer_y = cy + y_sign * (wing_d * 0.5 - 0.12)
    inner_x = cx - x_sign * (wing_w * 0.5 - 0.22)
    inner_y = cy - y_sign * (wing_d * 0.5 - 0.22)

    for px in (outer_x, inner_x):
        for py in (outer_y, inner_y):
            add_box_to_bmesh(bm, (pier_w, pier_w, pier_h), (px, py, glaze_z), mat_index=0, bevel=bev_arch)

    # Intermediate structural piers + dark bronze UPVC window mullions & spandrels
    if lod != "lightweight":
        for frac in (-0.33, 0.33):
            mx = cx + frac * (wing_w * 0.72)
            my = cy + frac * (wing_d * 0.72)
            add_box_to_bmesh(bm, (0.48, 0.44, pier_h), (mx, outer_y, glaze_z), mat_index=0, bevel=bev_arch)
            add_box_to_bmesh(bm, (0.44, 0.48, pier_h), (outer_x, my, glaze_z), mat_index=0, bevel=bev_arch)

        if lod == "detailed":
            # Slim anodized bronze top header, horizontal transom & sill mullions around recessed sliders
            add_box_to_bmesh(bm, (inner_w + 0.14, inner_d + 0.14, 0.09), (cx, cy, floor_h - 0.44), mat_index=3)
            add_box_to_bmesh(bm, (inner_w + 0.14, inner_d + 0.14, 0.07), (cx, cy, slab_t + 0.04), mat_index=3)
            for frac in (-0.16, 0.16, -0.5, 0.5):
                mx = cx + frac * (wing_w * 0.74)
                add_box_to_bmesh(bm, (0.09, 0.18, pier_h), (mx, outer_y - y_sign * 0.16, glaze_z), mat_index=3)

    # Projecting L-shaped 1.8m wide wrap-around balcony deck + timber/stone edge fascia + balustrade
    bal_depth = 1.80
    bal_slab_t = 0.24
    bx_front = cx + x_sign * (bal_depth * 0.45)
    by_front = cy + y_sign * (wing_d * 0.5 + bal_depth * 0.5)
    bw_front = wing_w + bal_depth * 0.9
    add_box_to_bmesh(
        bm, (bw_front, bal_depth, bal_slab_t), (bx_front, by_front, bal_slab_t * 0.5), mat_index=0, bevel=bev_arch
    )

    bx_side = cx + x_sign * (wing_w * 0.5 + bal_depth * 0.5)
    by_side = cy + y_sign * (0.05 * wing_d)
    bd_side = wing_d * 0.78
    add_box_to_bmesh(
        bm, (bal_depth, bd_side, bal_slab_t), (bx_side, by_side, bal_slab_t * 0.5), mat_index=0, bevel=bev_arch
    )

    if lod != "lightweight":
        rail_h = 1.18
        rail_z = bal_slab_t + rail_h * 0.5
        rail_y_edge = by_front + y_sign * (bal_depth * 0.5 - 0.05)
        rail_x_edge = bx_side + x_sign * (bal_depth * 0.5 - 0.05)

        add_box_to_bmesh(bm, (bw_front, 0.055, rail_h), (bx_front, rail_y_edge, rail_z), mat_index=5)
        add_box_to_bmesh(
            bm,
            (0.055, bd_side + bal_depth, rail_h),
            (rail_x_edge, by_side + y_sign * (bal_depth * 0.35), rail_z),
            mat_index=5,
        )

        if lod == "detailed":
            hr_z = bal_slab_t + rail_h + 0.03
            add_box_to_bmesh(bm, (bw_front + 0.06, 0.09, 0.06), (bx_front, rail_y_edge, hr_z), mat_index=3)
            add_box_to_bmesh(
                bm,
                (0.09, bd_side + bal_depth + 0.06, 0.06),
                (rail_x_edge, by_side + y_sign * (bal_depth * 0.35), hr_z),
                mat_index=3,
            )
            # Subtle brushed bronze glass balustrade spigot posts matching Brochure p.10
            for frac in (-0.42, -0.14, 0.14, 0.42):
                add_box_to_bmesh(
                    bm,
                    (0.05, 0.08, rail_h * 0.92),
                    (bx_front + frac * bw_front, rail_y_edge, bal_slab_t + rail_h * 0.46),
                    mat_index=3,
                )

    # Iconic RBTA Rooftop Portal Crown (4.55 m open pergola crown matching Brochure p.06)
    if is_crown:
        crown_h = 4.55
        cz_top = floor_h + crown_h
        add_box_to_bmesh(bm, (wing_w + 0.55, wing_d + 0.55, 0.40), (cx, cy, floor_h + 0.20), mat_index=0, bevel=bev_arch)
        for px in (outer_x, cx, inner_x):
            add_box_to_bmesh(bm, (0.84, 0.84, crown_h), (px, outer_y, floor_h + crown_h * 0.5), mat_index=0, bevel=bev_arch)
        for py in (cy, inner_y):
            add_box_to_bmesh(bm, (0.84, 0.84, crown_h), (outer_x, py, floor_h + crown_h * 0.5), mat_index=0, bevel=bev_arch)
        add_box_to_bmesh(bm, (wing_w + 0.72, 1.08, 0.76), (cx, outer_y, cz_top - 0.38), mat_index=0, bevel=bev_arch)
        add_box_to_bmesh(bm, (1.08, wing_d + 0.72, 0.76), (outer_x, cy, cz_top - 0.38), mat_index=0, bevel=bev_arch)
        add_box_to_bmesh(bm, (wing_w + 0.22, wing_d + 0.22, 0.42), (cx, cy, floor_h + 0.62), mat_index=0)
        if lod == "detailed":
            # Brushed bronze rooftop pergola trellis fins inside open crown loggia
            for l_frac in (-0.32, -0.16, 0.0, 0.16, 0.32):
                add_box_to_bmesh(
                    bm,
                    (0.14, wing_d * 0.82, 0.24),
                    (cx + l_frac * wing_w * 0.85, cy, cz_top - 0.50),
                    mat_index=3,
                )


def build_h_floor_template(
    name: str,
    mats: dict[str, bpy.types.Material],
    lod: str,
    active_sides: tuple[int, ...],
    crown_sides: tuple[int, ...] = (),
    include_top_mumty: bool = False,
) -> bpy.types.Mesh:
    """Create a reusable UV-mapped BMesh template for an H-wing floor (Towers A/B/D/E)."""
    bm = bmesh.new()
    floor_h = 3.35
    wing_w = 12.2
    wing_d = 10.2
    offset_x = 8.4
    offset_y = 7.4
    glass_faces: list[bmesh.types.BMFace] = []

    add_box_to_bmesh(bm, (5.2, 13.6, floor_h), (0.0, 0.0, floor_h * 0.5), mat_index=0)
    for sy in (-1, 1):
        add_box_to_bmesh(bm, (4.4, 0.45, floor_h), (0.0, sy * 7.05, floor_h * 0.5), mat_index=6)
        if lod == "detailed":
            for jx in (-1.4, -0.5, 0.5, 1.4):
                add_box_to_bmesh(bm, (0.18, 0.62, floor_h), (jx, sy * 7.18, floor_h * 0.5), mat_index=3)

    for x_sign in active_sides:
        for y_sign in (-1, 1):
            is_crown = x_sign in crown_sides
            _add_wing_bay_geometry(
                bm,
                cx=x_sign * offset_x,
                cy=y_sign * offset_y,
                x_sign=x_sign,
                y_sign=y_sign,
                wing_w=wing_w,
                wing_d=wing_d,
                floor_h=floor_h,
                lod=lod,
                glass_faces_out=glass_faces,
                is_crown=is_crown,
            )

    if len(active_sides) == 1:
        terrace_x = -active_sides[0] * offset_x
        for y_sign in (-1, 1):
            add_box_to_bmesh(bm, (wing_w, wing_d, 0.4), (terrace_x, y_sign * offset_y, 0.2), mat_index=0)

    if include_top_mumty:
        add_box_to_bmesh(bm, (5.6, 13.8, 3.35), (0.0, 0.0, floor_h + 1.67), mat_index=0)
        add_box_to_bmesh(bm, (4.8, 9.8, 3.0), (0.0, 0.0, floor_h + 4.85), mat_index=6)
        add_box_to_bmesh(bm, (4.4, 7.2, 3.0), (0.0, 0.0, floor_h + 7.85), mat_index=1)

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    ensure_box_uvs(bm, scale=0.22)
    apply_atlas_uvs_to_faces(bm, glass_faces, u_scale=0.055, v_scale=0.095)
    return finalize_bmesh_to_mesh(bm, name, _material_slot_list(mats), preserve_existing_uv=True)


def build_h_stilt_template(
    name: str, mats: dict[str, bpy.types.Material], lod: str
) -> bpy.types.Mesh:
    """Create the double-height travertine ashlar stilt/service podium (0.0m -> +9.0m)."""
    bm = bmesh.new()
    podium_h = 9.0
    bev = 0.035 if lod == "detailed" else 0.0
    glass_faces: list[bmesh.types.BMFace] = []

    add_box_to_bmesh(bm, (30.4, 26.8, 0.65), (0.0, 0.0, 0.32), mat_index=1, bevel=bev)
    glass_faces.extend(
        add_box_to_bmesh(bm, (15.2, 17.6, podium_h - 0.6), (0.0, 0.0, podium_h * 0.5), mat_index=4)
    )
    pier_xs = (-13.6, -7.2, 0.0, 7.2, 13.6)
    pier_ys = (-11.8, -5.2, 5.2, 11.8)
    for px in pier_xs:
        for py in pier_ys:
            if abs(px) > 10.0 or abs(py) > 9.0:
                add_box_to_bmesh(bm, (1.38, 1.38, podium_h - 0.8), (px, py, podium_h * 0.5), mat_index=1, bevel=bev)
                if lod == "detailed":
                    # Travertine ashlar horizontal joint bands
                    for rz in (2.8, 5.65):
                        add_box_to_bmesh(bm, (1.44, 1.44, 0.07), (px, py, rz), mat_index=3)

    add_box_to_bmesh(bm, (30.8, 27.2, 0.78), (0.0, 0.0, 5.65), mat_index=1, bevel=bev)
    add_box_to_bmesh(bm, (31.3, 27.7, 0.58), (0.0, 0.0, 8.72), mat_index=0, bevel=bev)
    if lod == "detailed":
        add_box_to_bmesh(bm, (15.6, 18.0, 0.25), (0.0, 0.0, 4.5), mat_index=3)

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    ensure_box_uvs(bm, scale=0.22)
    apply_atlas_uvs_to_faces(bm, glass_faces, u_scale=0.055, v_scale=0.095)
    return finalize_bmesh_to_mesh(bm, name, _material_slot_list(mats), preserve_existing_uv=True)


def build_tower_c_floor_template(
    name: str,
    mats: dict[str, bpy.types.Material],
    lod: str,
    is_crown: bool = False,
) -> bpy.types.Mesh:
    """Create the twin-wing 4 BHK Tower C floor template matching Brochure p.09 & p.30."""
    bm = bmesh.new()
    floor_h = 3.35
    wing_w = 16.4
    wing_d = 21.0
    wing_offset_x = 10.6
    bev = 0.025 if lod == "detailed" else 0.0
    glass_faces: list[bmesh.types.BMFace] = []

    add_box_to_bmesh(bm, (4.8, 15.8, floor_h), (0.0, -1.2, floor_h * 0.5), mat_index=2)
    add_box_to_bmesh(bm, (3.2, 0.45, floor_h), (0.0, 8.6, floor_h * 0.5), mat_index=6)
    add_box_to_bmesh(bm, (3.2, 0.45, floor_h), (0.0, -10.8, floor_h * 0.5), mat_index=6)
    if lod != "lightweight":
        for jx in (-1.1, 0.0, 1.1):
            add_box_to_bmesh(bm, (0.16, 0.58, floor_h), (jx, 8.72, floor_h * 0.5), mat_index=3)
            add_box_to_bmesh(bm, (0.16, 0.58, floor_h), (jx, -10.92, floor_h * 0.5), mat_index=3)

    for x_sign in (-1, 1):
        cx = x_sign * wing_offset_x
        add_box_to_bmesh(bm, (wing_w + 0.62, wing_d + 0.62, 0.14), (cx, 0.0, 0.07), mat_index=0, bevel=bev)
        add_box_to_bmesh(bm, (wing_w + 0.4, wing_d + 0.4, 0.34), (cx, 0.0, 0.17), mat_index=0)
        glass_faces.extend(
            add_box_to_bmesh(bm, (wing_w - 0.5, wing_d - 0.6, floor_h - 0.34), (cx, 0.0, 0.34 + (floor_h - 0.34) * 0.5), mat_index=4)
        )

        add_box_to_bmesh(bm, (wing_w + 0.4, 2.0, 0.26), (cx, wing_d * 0.5 + 1.0, 0.13), mat_index=0, bevel=bev)
        add_box_to_bmesh(bm, (wing_w * 0.62, 1.65, 0.24), (cx, -(wing_d * 0.5 + 0.8), 0.12), mat_index=0, bevel=bev)

        for bx in (-0.48, -0.16, 0.16, 0.48):
            px = cx + bx * wing_w
            add_box_to_bmesh(bm, (0.62, 0.68, floor_h), (px, wing_d * 0.5 + 1.65, floor_h * 0.5), mat_index=0, bevel=bev)
            add_box_to_bmesh(bm, (0.58, 0.58, floor_h), (px, -wing_d * 0.5 + 0.2, floor_h * 0.5), mat_index=0, bevel=bev)
        for by in (-0.42, 0.0, 0.42):
            py = by * wing_d
            add_box_to_bmesh(bm, (0.68, 0.62, floor_h), (cx + x_sign * (wing_w * 0.5 - 0.1), py, floor_h * 0.5), mat_index=0, bevel=bev)

        if lod != "lightweight":
            add_box_to_bmesh(bm, (wing_w + 0.1, 0.06, 1.18), (cx, wing_d * 0.5 + 1.95, 0.26 + 0.59), mat_index=5)
            add_box_to_bmesh(bm, (wing_w * 0.62, 0.06, 1.15), (cx, -(wing_d * 0.5 + 1.58), 0.24 + 0.57), mat_index=5)
            if lod == "detailed":
                add_box_to_bmesh(bm, (wing_w + 0.14, 0.10, 0.07), (cx, wing_d * 0.5 + 1.95, 1.47), mat_index=3)
                for frac in (-0.38, -0.12, 0.12, 0.38):
                    add_box_to_bmesh(bm, (0.05, 0.08, 1.08), (cx + frac * wing_w, wing_d * 0.5 + 1.95, 0.80), mat_index=3)

        if is_crown:
            crown_h = 4.6
            add_box_to_bmesh(bm, (wing_w + 0.5, wing_d + 2.5, 0.40), (cx, 0.8, floor_h + 0.2), mat_index=0, bevel=bev)
            for bx in (-0.48, -0.16, 0.16, 0.48):
                px = cx + bx * wing_w
                add_box_to_bmesh(bm, (0.76, 0.76, crown_h), (px, wing_d * 0.5 + 1.65, floor_h + crown_h * 0.5), mat_index=0, bevel=bev)
                add_box_to_bmesh(bm, (0.76, 0.76, crown_h), (px, -wing_d * 0.5 + 0.2, floor_h + crown_h * 0.5), mat_index=0, bevel=bev)
            add_box_to_bmesh(bm, (wing_w + 0.7, 1.0, 0.72), (cx, wing_d * 0.5 + 1.65, floor_h + crown_h - 0.36), mat_index=0, bevel=bev)
            add_box_to_bmesh(bm, (wing_w + 0.7, 1.0, 0.72), (cx, -wing_d * 0.5 + 0.2, floor_h + crown_h - 0.36), mat_index=0, bevel=bev)

    if is_crown:
        add_box_to_bmesh(bm, (5.4, 15.0, 3.6), (0.0, -1.2, floor_h + 1.8), mat_index=0)
        add_box_to_bmesh(bm, (4.8, 9.0, 4.2), (0.0, -1.2, floor_h + 5.7), mat_index=6)

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    ensure_box_uvs(bm, scale=0.22)
    apply_atlas_uvs_to_faces(bm, glass_faces, u_scale=0.055, v_scale=0.095)
    return finalize_bmesh_to_mesh(bm, name, _material_slot_list(mats), preserve_existing_uv=True)


def build_tower_c_stilt_template(
    name: str, mats: dict[str, bpy.types.Material]
) -> bpy.types.Mesh:
    bm = bmesh.new()
    podium_h = 9.0
    glass_faces: list[bmesh.types.BMFace] = []
    add_box_to_bmesh(bm, (39.0, 25.0, 0.65), (0.0, 0.0, 0.32), mat_index=1)
    glass_faces.extend(
        add_box_to_bmesh(bm, (22.0, 16.0, podium_h - 0.6), (0.0, 0.0, podium_h * 0.5), mat_index=4)
    )
    for px in (-18.2, -10.5, -3.0, 3.0, 10.5, 18.2):
        for py in (-10.8, 10.8):
            add_box_to_bmesh(bm, (1.42, 1.42, podium_h - 0.8), (px, py, podium_h * 0.5), mat_index=1)
            add_box_to_bmesh(bm, (1.46, 1.46, 0.07), (px, py, 2.8), mat_index=3)
    add_box_to_bmesh(bm, (39.4, 25.4, 0.78), (0.0, 0.0, 5.65), mat_index=1)
    add_box_to_bmesh(bm, (39.8, 25.8, 0.58), (0.0, 0.0, 8.72), mat_index=0)

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    ensure_box_uvs(bm, scale=0.22)
    apply_atlas_uvs_to_faces(bm, glass_faces, u_scale=0.055, v_scale=0.095)
    return finalize_bmesh_to_mesh(bm, name, _material_slot_list(mats), preserve_existing_uv=True)


def build_all_towers(
    project: dict,
    root: bpy.types.Object,
    collection: bpy.types.Collection,
    mats: dict[str, bpy.types.Material],
    lod: str,
) -> tuple[int, int]:
    """Instantiate all 5 towers and 163 individually addressable floor nodes."""
    templates = {
        "h_stilt": build_h_stilt_template(f"Mesh_H_Stilt_{lod}", mats, lod),
        "h_full": build_h_floor_template(f"Mesh_H_Full_{lod}", mats, lod, (-1, 1)),
        "h_crown_east_step": build_h_floor_template(f"Mesh_H_CrownW_{lod}", mats, lod, (-1, 1), crown_sides=(-1,)),
        "h_crown_west_step": build_h_floor_template(f"Mesh_H_CrownE_{lod}", mats, lod, (-1, 1), crown_sides=(1,)),
        "h_upper_east": build_h_floor_template(f"Mesh_H_UpperE_{lod}", mats, lod, (1,)),
        "h_upper_west": build_h_floor_template(f"Mesh_H_UpperW_{lod}", mats, lod, (-1,)),
        "h_top_east": build_h_floor_template(f"Mesh_H_TopE_{lod}", mats, lod, (1,), crown_sides=(1,), include_top_mumty=True),
        "h_top_west": build_h_floor_template(f"Mesh_H_TopW_{lod}", mats, lod, (-1,), crown_sides=(-1,), include_top_mumty=True),
        "c_stilt": build_tower_c_stilt_template(f"Mesh_C_Stilt_{lod}", mats),
        "c_typ": build_tower_c_floor_template(f"Mesh_C_Typ_{lod}", mats, lod, is_crown=False),
        "c_top": build_tower_c_floor_template(f"Mesh_C_Top_{lod}", mats, lod, is_crown=True),
    }

    total_floors = 0
    for tower in project["towers"]:
        tid = tower["id"]
        px, pz_three = tower["schematicPosition"]
        tower_empty = link_object(f"Tower_{tid}", None, (float(px), -float(pz_three), 0.0), root, collection)
        tower_empty["towerId"] = tid
        tower_empty["phase"] = int(tower["phase"])
        tower_empty["units"] = int(tower["units"])
        tower_empty["topRecordedFloor"] = int(tower["topRecordedFloor"])
        tower_empty["ocDate"] = tower["oc"]
        tower_empty["lod"] = lod

        top_floor = int(tower["topRecordedFloor"])
        setback_floor = tower.get("steppedSetbackFloor")
        tall_on_east = tid in ("A", "B")

        for level in range(top_floor + 1):
            floor_name = f"TW_{tid}_F{level:02d}"
            floor_z = floor_elevation_m(level)

            if tid == "C":
                if level == 0:
                    mesh_key = "c_stilt"
                elif level == top_floor:
                    mesh_key = "c_top"
                else:
                    mesh_key = "c_typ"
            else:
                if level == 0:
                    mesh_key = "h_stilt"
                elif level == setback_floor:
                    mesh_key = "h_crown_east_step" if tall_on_east else "h_crown_west_step"
                elif setback_floor is not None and level > setback_floor:
                    if level == top_floor:
                        mesh_key = "h_top_east" if tall_on_east else "h_top_west"
                    else:
                        mesh_key = "h_upper_east" if tall_on_east else "h_upper_west"
                else:
                    mesh_key = "h_full"

            floor_obj = link_object(
                floor_name,
                templates[mesh_key],
                (0.0, 0.0, floor_z),
                tower_empty,
                collection,
            )
            floor_obj["towerId"] = tid
            floor_obj["floor"] = level
            floor_obj["elevationM"] = round(floor_z, 2)
            floor_obj["levelKind"] = (
                "stilt_ground"
                if level == 0
                else ("stepped_wing" if (setback_floor and level > setback_floor) else "typical_plate")
            )
            total_floors += 1

    return len(project["towers"]), total_floors
