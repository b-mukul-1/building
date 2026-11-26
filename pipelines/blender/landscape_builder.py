"""Parametric Master Plan site, roads, arcade, cascading waterfall, clubs, & botanical flora.

Grounded in HRERA Drawing A-01, Brochure Master Plan p.07 (Legend 1..20), Brochure p.06-19,
and OpenStreetMap Sector 59 road context. Uses Z-up Blender coordinates (+Y = North).
"""

from __future__ import annotations

import math
import bmesh
import bpy
from mathutils import Matrix

from geometry_utils import (
    add_box_to_bmesh,
    add_plush_cushion_to_bmesh,
    add_ring_to_bmesh,
    create_canopy_tree_mesh,
    create_palm_tree_mesh,
    finalize_bmesh_to_mesh,
    link_object,
)


def build_site_and_landscape(
    root: bpy.types.Object,
    collection: bpy.types.Collection,
    mats: dict[str, bpy.types.Material],
    lod: str,
) -> dict:
    """Build Sector 59 apron, curbed arterials, limestone arcade, waterfall, clubs, and lush flora."""
    bev = 0.03 if lod == "detailed" else 0.0

    # 1. Extended Sector 59 ground skirt + softly sculpted Aravalli horizon belt (visible when isolated)
    bm_terrain = bmesh.new()
    terrain_mats = [mats["terrain"], mats["road"], mats["foliage"]]
    add_box_to_bmesh(bm_terrain, (2800.0, 2800.0, 1.4), (0.0, 0.0, -1.05), mat_index=0)
    add_box_to_bmesh(bm_terrain, (1800.0, 26.0, 0.14), (0.0, 102.0, -0.1), mat_index=1, rot_z=math.radians(-6.0))
    add_box_to_bmesh(bm_terrain, (24.0, 1600.0, 0.14), (240.0, 0.0, -0.1), mat_index=1, rot_z=math.radians(-4.0))
    if lod != "lightweight":
        # Sculpt smooth undulating multi-crest Aravalli foothills rather than polygonal cones
        for rx, ry, w_x, w_y, h_max in [
            (-260.0, -490.0, 280.0, 210.0, 22.0),
            (-50.0, -520.0, 320.0, 220.0, 26.0),
            (180.0, -485.0, 260.0, 195.0, 18.0),
            (-410.0, -240.0, 220.0, 260.0, 16.0),
        ]:
            res = bmesh.ops.create_icosphere(bm_terrain, subdivisions=2, radius=1.0)
            verts = res["verts"]
            for v in verts:
                noise = 0.85 + 0.18 * math.sin(v.co.x * 3.1 + rx) * math.cos(v.co.y * 2.9)
                v.co.x = rx + v.co.x * w_x * 0.55 * noise
                v.co.y = ry + v.co.y * w_y * 0.55 * noise
                v.co.z = max(-0.8, v.co.z * h_max * 0.65 - 1.5)
            vset = set(verts)
            for f in bm_terrain.faces:
                if all(v in vset for v in f.verts):
                    f.material_index = 0
                    f.smooth = True
    terrain_mesh = finalize_bmesh_to_mesh(bm_terrain, f"Mesh_Sector59_Terrain_{lod}", terrain_mats, uv_scale=0.04)
    link_object("Site_Terrain_Horizon", terrain_mesh, (0.0, 0.0, 0.0), root, collection)

    # 2. Parcel lawns, curbed road frontages, arrival rotonda, medians, & stone promenade
    bm_ground = bmesh.new()
    ground_mats = [mats["lawn"], mats["road"], mats["paver"], mats["water"], mats["timber"], mats["travertine"]]
    add_box_to_bmesh(bm_ground, (176.0, 172.0, 0.6), (0.0, -4.0, -0.3), mat_index=0)
    # 60m Sector Road + median + curbs + 12m Service Road
    add_box_to_bmesh(bm_ground, (295.0, 24.0, 0.16), (0.0, 102.0, 0.02), mat_index=1, rot_z=math.radians(-6.0))
    add_box_to_bmesh(bm_ground, (295.0, 1.8, 0.26), (0.0, 102.0, 0.09), mat_index=0, rot_z=math.radians(-6.0))
    add_box_to_bmesh(bm_ground, (295.0, 0.65, 0.24), (0.0, 90.0, 0.08), mat_index=5, rot_z=math.radians(-6.0))
    add_box_to_bmesh(bm_ground, (240.0, 11.0, 0.14), (0.0, 82.0, 0.03), mat_index=1, rot_z=math.radians(-4.0))
    add_box_to_bmesh(bm_ground, (6.5, 196.0, 0.14), (-86.0, -6.0, 0.02), mat_index=1)
    # Arrival driveway & Rotonda Drop-Off (Legend 5)
    add_box_to_bmesh(bm_ground, (34.0, 18.0, 0.18), (0.0, 71.0, 0.09), mat_index=2, bevel=bev)
    add_ring_to_bmesh(bm_ground, 11.8, 4.4, 0.18, (0.0, 67.0, 0.12), segments=28, mat_index=2)
    add_ring_to_bmesh(bm_ground, 4.4, 3.6, 0.36, (0.0, 67.0, 0.20), segments=24, mat_index=5)
    add_box_to_bmesh(bm_ground, (3.6, 3.6, 0.32), (0.0, 67.0, 0.22), mat_index=3)
    for sx in (-1, 1):
        add_box_to_bmesh(bm_ground, (7.5, 16.0, 1.2), (sx * 18.5, 68.0, -0.35), mat_index=1)
        add_box_to_bmesh(bm_ground, (8.6, 16.8, 0.6), (sx * 18.5, 68.0, 0.30), mat_index=2)

    # Central Courtyard Limestone Paver Plaza & Pedestrian Walking Loop (11)
    add_box_to_bmesh(bm_ground, (52.0, 98.0, 0.20), (0.0, -6.0, 0.10), mat_index=2)
    for sx in (-1, 1):
        add_box_to_bmesh(bm_ground, (13.2, 44.0, 0.28), (sx * 16.5, 0.0, 0.16), mat_index=0, bevel=bev)
        # Limestone curbing edging inner water-spine lawn islands
        add_box_to_bmesh(bm_ground, (0.35, 44.4, 0.34), (sx * 9.9, 0.0, 0.18), mat_index=5)
    # Pool wooden sun deck strips + Outdoor lounger daybeds
    for sx in (-1, 1):
        add_box_to_bmesh(bm_ground, (5.4, 26.5, 0.26), (sx * 10.6, -27.0, 0.14), mat_index=4, bevel=bev)
    if lod != "lightweight":
        for ly in (-35.5, -31.5, -27.5, -23.5):
            add_box_to_bmesh(bm_ground, (2.1, 0.85, 0.22), (10.5, ly, 0.36), mat_index=4, bevel=0.02)
            add_plush_cushion_to_bmesh(bm_ground, (1.95, 0.78, 0.12), (10.5, ly, 0.50), mat_index=5)

    ground_mesh = finalize_bmesh_to_mesh(bm_ground, f"Mesh_Site_Ground_Roads_{lod}", ground_mats, uv_scale=0.22)
    link_object("Site_Ground_And_Roads", ground_mesh, (0.0, 0.0, 0.0), root, collection)

    # 3. Central Water Spine (7), Cascading Multi-Sheet Waterfall (8), Mosaic Pool Bed & Active Club (9)
    bm_water = bmesh.new()
    water_mats = [
        mats["water"],          # 0
        mats["travertine"],     # 1
        mats["paver"],          # 2
        mats["arch_glass"],     # 3
        mats["bronze_frame"],   # 4
        mats["timber"],         # 5
        mats["waterfall"],      # 6
        mats["pool_mosaic"],    # 7
        mats["foliage"],        # 8
    ]
    # Water Spine basin coping + Mosaic Pool Floor + Reflective water top
    add_box_to_bmesh(bm_water, (15.8, 42.2, 0.48), (0.0, 3.0, 0.24), mat_index=1, bevel=bev)
    add_box_to_bmesh(bm_water, (14.2, 40.6, 0.10), (0.0, 3.0, 0.28), mat_index=7)
    add_box_to_bmesh(bm_water, (14.2, 40.6, 0.14), (0.0, 3.0, 0.42), mat_index=0)

    # Sculpted Travertine Cascading Waterfall Weir & Aerated Silver-Aqua Veils (Brochure p.19)
    add_box_to_bmesh(bm_water, (15.2, 1.35, 4.35), (0.0, -17.8, 2.0), mat_index=1, bevel=bev)
    add_box_to_bmesh(bm_water, (15.4, 1.55, 0.24), (0.0, -17.8, 4.22), mat_index=4)
    # Multi-stream translucent falling water sheets + aerated splash sill
    for wf_off, wf_t in ((0.0, 0.14), (-0.18, 0.08)):
        add_box_to_bmesh(bm_water, (10.6, wf_t, 3.95), (0.0, -18.62 + wf_off, 2.05), mat_index=6)
    add_box_to_bmesh(bm_water, (11.2, 1.4, 0.14), (0.0, -18.7, 0.34), mat_index=6)

    # Active Club Lap Pool (15m x 25.4m) with Mosaic bed & infinity stone coping
    add_box_to_bmesh(bm_water, (16.6, 27.0, 0.44), (0.0, -30.0, 0.18), mat_index=2, bevel=bev)
    add_box_to_bmesh(bm_water, (15.0, 25.4, 0.10), (0.0, -30.0, 0.22), mat_index=7)
    add_box_to_bmesh(bm_water, (15.0, 25.4, 0.18), (0.0, -30.0, 0.36), mat_index=0)

    # Double-height Glass Active Club Gym + Travertine Piers + Living Green Wall (matching p.19)
    add_box_to_bmesh(bm_water, (12.0, 18.4, 6.5), (-14.8, -29.0, 3.25), mat_index=3)
    add_box_to_bmesh(bm_water, (13.8, 20.0, 0.85), (-14.8, -29.0, 6.85), mat_index=1, bevel=bev)
    add_box_to_bmesh(bm_water, (13.2, 19.2, 0.25), (-14.8, -29.0, 6.32), mat_index=5)
    # Vertical greenery planting beds wrapping gym terrace parapet
    add_box_to_bmesh(bm_water, (1.2, 19.6, 0.75), (-8.4, -29.0, 7.35), mat_index=8)
    for py in (-37.5, -31.8, -26.2, -20.5):
        add_box_to_bmesh(bm_water, (0.98, 0.98, 6.5), (-8.1, py, 3.25), mat_index=1, bevel=bev)
        add_box_to_bmesh(bm_water, (0.18, 0.18, 6.5), (-8.55, py + 2.8, 3.25), mat_index=4)
    add_box_to_bmesh(bm_water, (0.18, 18.0, 0.18), (-8.55, -29.0, 3.25), mat_index=4)

    # Curved Stepped Stone Amphitheatre (17) east of Swimming Pool
    for step in range(4):
        add_box_to_bmesh(
            bm_water,
            (4.0 - step * 0.6, 16.0 - step * 1.4, 0.45),
            (16.0 + step * 1.1, -28.0, 0.25 + step * 0.45),
            mat_index=1,
            bevel=bev,
        )

    water_mesh = finalize_bmesh_to_mesh(bm_water, f"Mesh_WaterSpine_ActiveClub_{lod}", water_mats, uv_scale=0.30)
    link_object("Site_WaterSpine_And_Pool", water_mesh, (0.0, 0.0, 0.0), root, collection)

    # 4. Social Club Pavilion (G+1) & Coffered Timber/Travertine Pedestrian Arcade (p.11 & p.17)
    bm_club = bmesh.new()
    club_mats = [mats["travertine"], mats["arch_glass"], mats["bronze_frame"], mats["timber"], mats["ivory_plaster"]]
    add_box_to_bmesh(bm_club, (21.4, 34.2, 0.65), (0.0, 41.0, 0.32), mat_index=0, bevel=bev)
    add_box_to_bmesh(bm_club, (19.0, 30.0, 8.2), (0.0, 41.0, 4.4), mat_index=1)
    add_box_to_bmesh(bm_club, (21.8, 34.8, 0.88), (0.0, 41.0, 8.95), mat_index=0, bevel=bev)
    add_box_to_bmesh(bm_club, (21.0, 34.0, 0.25), (0.0, 41.0, 8.35), mat_index=3)
    for px in (-9.6, -4.8, 0.0, 4.8, 9.6):
        for py in (24.5, 57.5):
            add_box_to_bmesh(bm_club, (1.12, 1.12, 8.4), (px, py, 4.4), mat_index=0, bevel=bev)
            if lod == "detailed":
                add_box_to_bmesh(bm_club, (1.16, 1.16, 0.06), (px, py, 3.0), mat_index=2)
                add_box_to_bmesh(bm_club, (1.16, 1.16, 0.06), (px, py, 6.0), mat_index=2)
    for py in (31.0, 38.0, 45.0, 52.0):
        for px in (-9.8, 9.8):
            add_box_to_bmesh(bm_club, (1.12, 1.12, 8.4), (px, py, 4.4), mat_index=0, bevel=bev)

    # Stone-Clad Arcade Galleries linking Towers E->D->C->B->A with Walnut Coffered Ceiling
    arcade_h = 5.4
    for sx in (-1, 1):
        # Upper stone entablature & coffered walnut wood ceiling underside
        add_box_to_bmesh(bm_club, (5.4, 34.4, 0.62), (sx * 23.0, 11.0, arcade_h + 0.06), mat_index=0, bevel=bev)
        add_box_to_bmesh(bm_club, (4.8, 33.8, 0.20), (sx * 23.0, 11.0, arcade_h - 0.34), mat_index=3)
        add_box_to_bmesh(bm_club, (5.1, 34.0, 0.14), (sx * 23.0, 11.0, 0.07), mat_index=0)
        if lod != "lightweight":
            for py in range(-4, 28, 6):
                for bx in (20.9, 25.1):
                    add_box_to_bmesh(bm_club, (0.96, 0.96, arcade_h), (sx * bx, float(py), arcade_h * 0.5), mat_index=0, bevel=bev)
                    if lod == "detailed":
                        add_box_to_bmesh(bm_club, (1.0, 1.0, 0.05), (sx * bx, float(py), 2.7), mat_index=2)
                # Coffered stone crossbeams beneath walnut timber planks (Brochure p.11)
                add_box_to_bmesh(bm_club, (4.4, 0.46, 0.38), (sx * 23.0, float(py), arcade_h - 0.48), mat_index=0)

    club_mesh = finalize_bmesh_to_mesh(bm_club, f"Mesh_SocialClub_Arcade_{lod}", club_mats, uv_scale=0.35)
    link_object("Site_SocialClub_And_Arcade", club_mesh, (0.0, 0.0, 0.0), root, collection)

    # 5. Sports Fields, Commercial Pavilion & EWS Block
    bm_amen = bmesh.new()
    amen_mats = [
        mats["sports_turf"], mats["tennis_court"], mats["ivory_plaster"],
        mats["travertine"], mats["arch_glass"], mats["stilt"], mats["paver"],
    ]
    add_box_to_bmesh(bm_amen, (38.0, 24.0, 0.22), (56.0, -56.0, 0.12), mat_index=0)
    add_box_to_bmesh(bm_amen, (36.0, 0.25, 0.26), (56.0, -44.8, 0.14), mat_index=2)
    add_box_to_bmesh(bm_amen, (36.0, 0.25, 0.26), (56.0, -67.2, 0.14), mat_index=2)
    add_box_to_bmesh(bm_amen, (0.25, 22.4, 0.26), (56.0, -56.0, 0.14), mat_index=2)
    add_box_to_bmesh(bm_amen, (18.0, 24.0, 0.22), (26.0, -56.0, 0.12), mat_index=1)
    add_box_to_bmesh(bm_amen, (15.0, 0.12, 1.05), (26.0, -56.0, 0.65), mat_index=2)
    add_box_to_bmesh(bm_amen, (22.0, 19.0, 7.8), (62.0, 62.0, 3.9), mat_index=3, bevel=bev)
    add_box_to_bmesh(bm_amen, (22.4, 15.0, 5.4), (62.0, 62.0, 3.5), mat_index=4)
    add_box_to_bmesh(bm_amen, (23.0, 20.0, 0.6), (62.0, 62.0, 7.9), mat_index=2, bevel=bev)
    add_box_to_bmesh(bm_amen, (6.5, 6.5, 3.8), (11.0, 74.0, 1.9), mat_index=3, bevel=bev)

    add_box_to_bmesh(bm_amen, (15.0, 32.0, 2.8), (-64.0, -58.0, 1.4), mat_index=5)
    for lvl in range(1, 7):
        z_ews = 2.8 + (lvl - 1) * 2.95
        add_box_to_bmesh(bm_amen, (15.4, 32.4, 0.28), (-64.0, -58.0, z_ews + 0.14), mat_index=2)
        add_box_to_bmesh(bm_amen, (14.4, 31.4, 2.55), (-64.0, -58.0, z_ews + 1.45), mat_index=3)

    add_box_to_bmesh(bm_amen, (14.0, 14.0, 0.24), (54.0, 14.0, 0.12), mat_index=6)
    add_box_to_bmesh(bm_amen, (14.0, 14.0, 0.24), (-44.0, 66.0, 0.12), mat_index=0)

    # Low sculpted Flowering Bougainvillea Hedge Beds along North frontage (matching Brochure p.06)
    if lod != "lightweight":
        bm_hedge = bmesh.new()
        hedge_mats = [mats["bloom"], mats["foliage"]]
        for hx in (-70, -56, -42, 42, 56, 70):
            add_box_to_bmesh(bm_hedge, (12.0, 3.8, 1.15), (float(hx), 76.5, 0.58), mat_index=0, bevel=0.35)
        for hy in (-6, 4, 14):
            for sx in (-1, 1):
                add_box_to_bmesh(bm_hedge, (3.2, 6.5, 0.85), (sx * 16.5, float(hy), 0.65), mat_index=1, bevel=0.25)
        hedge_mesh = finalize_bmesh_to_mesh(bm_hedge, f"Mesh_FloweringHedges_{lod}", hedge_mats, uv_scale=0.5)
        link_object("Site_Botanical_Hedges", hedge_mesh, (0.0, 0.0, 0.0), root, collection)

    amen_mesh = finalize_bmesh_to_mesh(bm_amen, f"Mesh_Amenities_EWS_Sports_{lod}", amen_mats, uv_scale=0.25)
    link_object("Site_Amenities_Sports_EWS", amen_mesh, (0.0, 0.0, 0.0), root, collection)

    # 6. Botanical Date Palms, Sector Road Median Avenues, & Dense Green Peripheral Canopy
    palm_mesh = create_palm_tree_mesh(f"Mesh_RoyalPalm_{lod}", mats, lod)
    canopy_mesh = create_canopy_tree_mesh(f"Mesh_CanopyTree_{lod}", mats, bloom=False, lod=lod)
    jacaranda_mesh = create_canopy_tree_mesh(f"Mesh_JacarandaTree_{lod}", mats, bloom=True, lod=lod)

    flora_col_count = 0
    for sx in (-1, 1):
        for py in (-38, -30, -22, -12, -4, 4, 12, 20):
            link_object(
                f"Palm_Court_{'E' if sx > 0 else 'W'}_{abs(py)}",
                palm_mesh,
                (sx * 12.2, float(py), 0.18),
                root,
                collection,
                rotation_z=float(py) * 0.42,
            )
            flora_col_count += 1

    # Entrance Rotonda & Boulevard Palms along Sector 59 60m Road frontage (p.06)
    for px, py in [(-14, 72), (14, 72), (-32, 74), (32, 74), (-52, 86), (-24, 88), (24, 88), (52, 86)]:
        link_object(f"Palm_Entry_{px}_{py}", palm_mesh, (float(px), float(py), 0.12), root, collection, rotation_z=px * 0.15)
        flora_col_count += 1

    tree_ring_count = 58 if lod == "detailed" else (34 if lod == "medium" else 18)
    for idx in range(tree_ring_count):
        ang = (idx / tree_ring_count) * math.pi * 2.0
        r_var = 74.0 + (idx % 3) * 3.8
        tx = r_var * math.cos(ang)
        ty = -4.0 + (r_var - 2.0) * math.sin(ang)
        if ty > 65.0 and abs(tx) < 28.0:
            continue
        mesh_choice = jacaranda_mesh if idx % 4 == 0 else canopy_mesh
        link_object(f"Tree_Buffer_{idx:02d}", mesh_choice, (tx, ty, 0.1), root, collection, rotation_z=ang * 1.7)
        flora_col_count += 1

    return {"floraPlaced": flora_col_count, "lod": lod}
