"""Parametric Master Plan site, roads, arcade, water spine, amenities & vegetation builder.

Grounded in HRERA Drawing A-01, Brochure Master Plan p.07 (Legend 1..20), Brochure p.09-19,
and OpenStreetMap Sector 59 road context. Uses Z-up Blender coordinates (+Y = North).
"""

from __future__ import annotations

import math
import bmesh
import bpy

from geometry_utils import (
    add_box_to_bmesh,
    add_cylinder_to_bmesh,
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
    """Build roads, stone-clad arcade, Social/Active clubs, water spine, sports, EWS & flora."""

    # 1. Surrounding Sector 59 terrain + undulating Aravalli horizon ridge + contextual arterials
    bm_terrain = bmesh.new()
    terrain_mats = [mats["terrain"], mats["road"], mats["foliage"]]
    add_box_to_bmesh(bm_terrain, (960.0, 960.0, 2.0), (0.0, 0.0, -1.2), mat_index=0)
    # Surrounding Sector 59 arterial roads (Golf Course Ext. Rd corridor & cross-roads)
    add_box_to_bmesh(bm_terrain, (920.0, 26.0, 0.14), (0.0, 102.0, -0.1), mat_index=1, rot_z=math.radians(-6.0))
    add_box_to_bmesh(bm_terrain, (24.0, 860.0, 0.14), (240.0, 0.0, -0.1), mat_index=1, rot_z=math.radians(-4.0))
    if lod != "lightweight":
        ridge_peaks = [
            (-260.0, -350.0, 26.0, 145.0),
            (-90.0, -375.0, 30.0, 175.0),
            (115.0, -360.0, 22.0, 155.0),
            (-330.0, -180.0, 20.0, 115.0),
        ]
        for rx, ry, rz, rw in ridge_peaks:
            add_cylinder_to_bmesh(bm_terrain, rw * 0.62, rw * 0.16, rz, (rx, ry, rz * 0.4), segments=10, mat_index=0)
    terrain_mesh = finalize_bmesh_to_mesh(bm_terrain, f"Mesh_Sector59_Terrain_{lod}", terrain_mats)
    link_object("Site_Terrain_Horizon", terrain_mesh, (0.0, 0.0, 0.0), root, collection)

    # 2. Parcel base lawns & perimeter road corridors (aligned to HRERA A-01 North frontage)
    bm_ground = bmesh.new()
    ground_mats = [mats["lawn"], mats["road"], mats["paver"], mats["water"], mats["timber"]]
    # Main manicured parcel platform (+0.0..+0.4m)
    add_box_to_bmesh(bm_ground, (172.0, 168.0, 0.6), (0.0, -4.0, -0.3), mat_index=0)
    # 60m Sector Road + 12m Service Road along North frontage (Y = +82..+108, slight 6 deg sector curve)
    add_box_to_bmesh(bm_ground, (290.0, 24.0, 0.16), (0.0, 102.0, 0.02), mat_index=1, rot_z=math.radians(-6.0))
    add_box_to_bmesh(bm_ground, (240.0, 11.0, 0.14), (0.0, 82.0, 0.03), mat_index=1, rot_z=math.radians(-4.0))
    # West 2-Karam Revenue Rasta (6m road)
    add_box_to_bmesh(bm_ground, (6.5, 196.0, 0.14), (-86.0, -6.0, 0.02), mat_index=1)
    # North arrival driveway, Rotonda drop-off (5) & Basement ramp portals (3)
    add_box_to_bmesh(bm_ground, (34.0, 18.0, 0.18), (0.0, 71.0, 0.09), mat_index=2)
    add_ring_to_bmesh(bm_ground, 11.5, 4.2, 0.16, (0.0, 67.0, 0.12), segments=24, mat_index=2)
    add_box_to_bmesh(bm_ground, (3.2, 3.2, 0.35), (0.0, 67.0, 0.25), mat_index=3)  # Rotonda water fountain
    # Twin curved/sloped basement ramp portals flanking arrival court
    for sx in (-1, 1):
        add_box_to_bmesh(bm_ground, (7.5, 16.0, 1.2), (sx * 18.5, 68.0, -0.35), mat_index=1)
        add_box_to_bmesh(bm_ground, (8.6, 16.8, 0.6), (sx * 18.5, 68.0, 0.30), mat_index=2)

    # Central Courtyard Stone Paver Plaza & Pedestrian Walking Loop (11)
    add_box_to_bmesh(bm_ground, (50.0, 96.0, 0.20), (0.0, -6.0, 0.10), mat_index=2)
    # Recessed lush garden lawn islands flanking water spine
    for sx in (-1, 1):
        add_box_to_bmesh(bm_ground, (13.0, 44.0, 0.28), (sx * 16.5, 0.0, 0.16), mat_index=0)
    # Pool wooden sun deck strips
    for sx in (-1, 1):
        add_box_to_bmesh(bm_ground, (5.2, 26.0, 0.24), (sx * 10.6, -27.0, 0.14), mat_index=4)

    ground_mesh = finalize_bmesh_to_mesh(bm_ground, f"Mesh_Site_Ground_Roads_{lod}", ground_mats)
    link_object("Site_Ground_And_Roads", ground_mesh, (0.0, 0.0, 0.0), root, collection)

    # 3. Central Water Spine (7), Cascading Waterfall (8), and Active Club Pool (9)
    bm_water = bmesh.new()
    water_mats = [mats["water"], mats["travertine"], mats["paver"], mats["arch_glass"], mats["bronze_frame"], mats["timber"]]
    # Upper reflecting water spine (47.95 m length)
    add_box_to_bmesh(bm_water, (15.6, 42.0, 0.45), (0.0, 3.0, 0.22), mat_index=1)
    add_box_to_bmesh(bm_water, (14.0, 40.4, 0.38), (0.0, 3.0, 0.32), mat_index=0)
    # Cascading Waterfall weir drop wall + glazed Active Club gymnasium behind waterfall (p.19!)
    add_box_to_bmesh(bm_water, (15.0, 1.4, 4.2), (0.0, -17.8, 1.6), mat_index=1)
    add_box_to_bmesh(bm_water, (10.5, 0.35, 3.8), (0.0, -18.55, 1.8), mat_index=0)
    # Active Club Pool (15m x 25.4m) + lap coping
    add_box_to_bmesh(bm_water, (16.4, 26.8, 0.42), (0.0, -30.0, 0.16), mat_index=2)
    add_box_to_bmesh(bm_water, (15.0, 25.4, 0.38), (0.0, -30.0, 0.24), mat_index=0)
    # Active Club double-height glass gym flanking the pool with travertine colonnade piers (p.19)
    add_box_to_bmesh(bm_water, (12.0, 18.0, 6.4), (-14.5, -29.0, 3.2), mat_index=3)
    add_box_to_bmesh(bm_water, (13.6, 19.6, 0.8), (-14.5, -29.0, 6.7), mat_index=1)
    for py in (-37.5, -31.8, -26.2, -20.5):
        add_box_to_bmesh(bm_water, (0.95, 0.95, 6.4), (-8.1, py, 3.2), mat_index=1)
        add_box_to_bmesh(bm_water, (0.18, 0.18, 6.4), (-8.5, py + 2.8, 3.2), mat_index=4)
    add_box_to_bmesh(bm_water, (0.18, 18.0, 0.18), (-8.5, -29.0, 3.2), mat_index=4)

    # Curved Amphitheatre (17) east of Swimming Pool
    for step in range(4):
        add_box_to_bmesh(
            bm_water,
            (4.0 - step * 0.6, 16.0 - step * 1.4, 0.45),
            (16.0 + step * 1.1, -28.0, 0.25 + step * 0.45),
            mat_index=1,
        )

    water_mesh = finalize_bmesh_to_mesh(bm_water, f"Mesh_WaterSpine_ActiveClub_{lod}", water_mats)
    link_object("Site_WaterSpine_And_Pool", water_mesh, (0.0, 0.0, 0.0), root, collection)

    # 4. Social Club Pavilion (G+1, 21.2m x 39.3m) & Stone-Clad Pedestrian Arcade (10)
    bm_club = bmesh.new()
    club_mats = [mats["travertine"], mats["arch_glass"], mats["bronze_frame"], mats["timber"], mats["ivory_plaster"]]
    # Social Club G+1 pavilion bridging arrival court and Central Water Spine
    add_box_to_bmesh(bm_club, (21.2, 34.0, 0.6), (0.0, 41.0, 0.3), mat_index=0)
    add_box_to_bmesh(bm_club, (19.0, 30.0, 8.2), (0.0, 41.0, 4.4), mat_index=1)
    add_box_to_bmesh(bm_club, (21.6, 34.6, 0.85), (0.0, 41.0, 8.9), mat_index=0)
    add_box_to_bmesh(bm_club, (21.0, 34.0, 0.25), (0.0, 41.0, 8.35), mat_index=3)
    # Social Club double-height travertine colonnade piers (p.17!)
    for px in (-9.6, -4.8, 0.0, 4.8, 9.6):
        for py in (24.5, 57.5):
            add_box_to_bmesh(bm_club, (1.1, 1.1, 8.4), (px, py, 4.4), mat_index=0)
    for py in (31.0, 38.0, 45.0, 52.0):
        for px in (-9.8, 9.8):
            add_box_to_bmesh(bm_club, (1.1, 1.1, 8.4), (px, py, 4.4), mat_index=0)

    # Stone-Clad Arcade (10) connecting E->D->C->B->A with travertine piers + timber soffit (p.11!)
    arcade_h = 5.4
    # West arcade gallery (linking Tower E to Tower D)
    add_box_to_bmesh(bm_club, (5.2, 34.0, 0.6), (-23.0, 11.0, arcade_h), mat_index=0)
    add_box_to_bmesh(bm_club, (4.8, 33.6, 0.18), (-23.0, 11.0, arcade_h - 0.35), mat_index=3)
    # East arcade gallery (linking Tower A to Tower B)
    add_box_to_bmesh(bm_club, (5.2, 34.0, 0.6), (23.0, 11.0, arcade_h), mat_index=0)
    add_box_to_bmesh(bm_club, (4.8, 33.6, 0.18), (23.0, 11.0, arcade_h - 0.35), mat_index=3)
    # Arcade piers along both galleries
    if lod != "lightweight":
        for sx in (-1, 1):
            for py in range(-4, 28, 6):
                add_box_to_bmesh(bm_club, (0.95, 0.95, arcade_h), (sx * 20.9, float(py), arcade_h * 0.5), mat_index=0)
                add_box_to_bmesh(bm_club, (0.95, 0.95, arcade_h), (sx * 25.1, float(py), arcade_h * 0.5), mat_index=0)

    club_mesh = finalize_bmesh_to_mesh(bm_club, f"Mesh_SocialClub_Arcade_{lod}", club_mats)
    link_object("Site_SocialClub_And_Arcade", club_mesh, (0.0, 0.0, 0.0), root, collection)

    # 5. Sports Fields (12, 13), Play Areas (14, 15), Commercial Block (20), Guard Room & EWS Block (19)
    bm_amen = bmesh.new()
    amen_mats = [
        mats["sports_turf"], mats["tennis_court"], mats["ivory_plaster"],
        mats["travertine"], mats["arch_glass"], mats["stilt"], mats["paver"],
    ]
    # Flood-lit Football Field (12) South-East
    add_box_to_bmesh(bm_amen, (38.0, 24.0, 0.22), (56.0, -56.0, 0.12), mat_index=0)
    add_box_to_bmesh(bm_amen, (36.0, 0.25, 0.26), (56.0, -44.8, 0.14), mat_index=2)
    add_box_to_bmesh(bm_amen, (36.0, 0.25, 0.26), (56.0, -67.2, 0.14), mat_index=2)
    add_box_to_bmesh(bm_amen, (0.25, 22.4, 0.26), (56.0, -56.0, 0.14), mat_index=2)
    # Tennis Court (13) beside football field
    add_box_to_bmesh(bm_amen, (18.0, 24.0, 0.22), (26.0, -56.0, 0.12), mat_index=1)
    add_box_to_bmesh(bm_amen, (15.0, 0.12, 1.05), (26.0, -56.0, 0.65), mat_index=2)

    # Commercial & Banquet Building (20, G+1, OC 2025-12-09) North-East Entrance + Guard Cabin
    add_box_to_bmesh(bm_amen, (22.0, 19.0, 7.8), (62.0, 62.0, 3.9), mat_index=3)
    add_box_to_bmesh(bm_amen, (22.4, 15.0, 5.4), (62.0, 62.0, 3.5), mat_index=4)
    add_box_to_bmesh(bm_amen, (23.0, 20.0, 0.6), (62.0, 62.0, 7.9), mat_index=2)
    add_box_to_bmesh(bm_amen, (6.5, 6.5, 3.8), (11.0, 74.0, 1.9), mat_index=3)  # Guard / Security Room

    # EWS Block (19, S+6, 98 units, OC 2024-02-08) South-West corner
    add_box_to_bmesh(bm_amen, (15.0, 32.0, 2.8), (-64.0, -58.0, 1.4), mat_index=5)
    for lvl in range(1, 7):
        z_ews = 2.8 + (lvl - 1) * 2.95
        add_box_to_bmesh(bm_amen, (15.4, 32.4, 0.28), (-64.0, -58.0, z_ews + 0.14), mat_index=2)
        add_box_to_bmesh(bm_amen, (14.4, 31.4, 2.55), (-64.0, -58.0, z_ews + 1.45), mat_index=3)

    # Kid's Play Area (14) & Pet Park (15) pads
    add_box_to_bmesh(bm_amen, (14.0, 14.0, 0.24), (54.0, 14.0, 0.12), mat_index=6)
    add_box_to_bmesh(bm_amen, (14.0, 14.0, 0.24), (-44.0, 66.0, 0.12), mat_index=0)

    amen_mesh = finalize_bmesh_to_mesh(bm_amen, f"Mesh_Amenities_EWS_Sports_{lod}", amen_mats)
    link_object("Site_Amenities_Sports_EWS", amen_mesh, (0.0, 0.0, 0.0), root, collection)

    # 6. Procedural Royal Palms along Central Water Spine & Perimeter Canopy Trees
    palm_mesh = create_palm_tree_mesh(f"Mesh_RoyalPalm_{lod}", mats, lod)
    canopy_mesh = create_canopy_tree_mesh(f"Mesh_CanopyTree_{lod}", mats, bloom=False, lod=lod)
    jacaranda_mesh = create_canopy_tree_mesh(f"Mesh_JacarandaTree_{lod}", mats, bloom=True, lod=lod)

    flora_col_count = 0
    # Palm avenues flanking the Central Water Spine & Pool (matching p.09 & p.10!)
    for sx in (-1, 1):
        for py in (-38, -30, -22, -12, -4, 4, 12, 20):
            link_object(
                f"Palm_Court_{'E' if sx > 0 else 'W'}_{abs(py)}",
                palm_mesh,
                (sx * 12.2, float(py), 0.18),
                root,
                collection,
                rotation_z=float(py) * 0.4,
            )
            flora_col_count += 1

    # North Rotonda & Entrance Palms
    for px, py in [(-12, 74), (12, 74), (-28, 74), (28, 74)]:
        link_object(f"Palm_Entry_{px}_{py}", palm_mesh, (float(px), float(py), 0.12), root, collection)
        flora_col_count += 1

    # Perimeter Green Canopy Buffer & Jacaranda accent trees
    tree_ring_count = 44 if lod == "detailed" else (28 if lod == "medium" else 16)
    for idx in range(tree_ring_count):
        ang = (idx / tree_ring_count) * math.pi * 2.0
        tx = 76.0 * math.cos(ang)
        ty = -4.0 + 74.0 * math.sin(ang)
        # Leave road entry opening on North arrival sector
        if ty > 66.0 and abs(tx) < 28.0:
            continue
        mesh_choice = jacaranda_mesh if idx % 5 == 0 else canopy_mesh
        link_object(f"Tree_Buffer_{idx:02d}", mesh_choice, (tx, ty, 0.1), root, collection, rotation_z=ang)
        flora_col_count += 1

    return {"floraPlaced": flora_col_count, "lod": lod}
