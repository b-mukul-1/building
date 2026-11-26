"""Demonstration 1:1 metric Blender schematic massing generator driven by verified HRERA/research JSON.

Generates stepped-wing demonstration towers calibrated to HRERA A-01 orientation,
vertical datum (+1.0m ground, +5.65m service, +9.0m 1st floor, 3.35m floor-to-floor),
and stepped crowns (S+29/S+31 for A/E, S+31/S+33 for B/D, S+30 for C) plus EWS,
Social Club, Commercial building, water spine, pool, and North sector road frontage.
Explicitly tagged as DEMONSTRATION_GEOMETRY_NOT_AS_BUILT_SURVEY.
"""

from __future__ import annotations

import json
import math
from pathlib import Path

import bmesh
import bpy

MATERIAL_PALETTE = {
    "Mat_Limestone": ((0.776, 0.769, 0.710, 1.0), 0.72, 0.05),
    "Mat_Glass": ((0.322, 0.467, 0.471, 1.0), 0.28, 0.18),
    "Mat_Stilt": ((0.553, 0.561, 0.510, 1.0), 0.80, 0.05),
    "Mat_Lawn": ((0.325, 0.424, 0.310, 1.0), 0.88, 0.0),
    "Mat_Water": ((0.294, 0.612, 0.616, 1.0), 0.14, 0.12),
    "Mat_Road": ((0.318, 0.345, 0.322, 1.0), 0.85, 0.0),
    "Mat_Clubhouse": ((0.910, 0.882, 0.816, 1.0), 0.65, 0.0),
    "Mat_DeckSage": ((0.471, 0.569, 0.424, 1.0), 0.80, 0.0),
    "Mat_PlazaSand": ((0.608, 0.545, 0.404, 1.0), 0.78, 0.0),
}


def make_material(
    name: str, rgba: tuple[float, float, float, float], roughness: float, metallic: float
) -> bpy.types.Material:
    mat = bpy.data.materials.new(name=name)
    if not mat.use_nodes:
        mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    if bsdf:
        bsdf.inputs["Base Color"].default_value = rgba
        bsdf.inputs["Roughness"].default_value = roughness
        bsdf.inputs["Metallic"].default_value = metallic
    return mat


def create_box_mesh(
    name: str, w: float, h_up: float, d_depth: float, material: bpy.types.Material
) -> bpy.types.Mesh:
    mesh = bpy.data.meshes.new(name)
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=(w, d_depth, h_up), verts=bm.verts)
    bm.to_mesh(mesh)
    bm.free()
    mesh.materials.append(material)
    return mesh


def create_cone_mesh(
    name: str, radius: float, height: float, segments: int, material: bpy.types.Material
) -> bpy.types.Mesh:
    mesh = bpy.data.meshes.new(name)
    bm = bmesh.new()
    bmesh.ops.create_cone(
        bm,
        cap_ends=True,
        cap_tris=False,
        segments=segments,
        radius1=radius,
        radius2=0.0,
        depth=height,
    )
    bm.to_mesh(mesh)
    bm.free()
    mesh.materials.append(material)
    return mesh


def link_object(
    name: str,
    data: bpy.types.ID | None,
    location: tuple[float, float, float],
    parent: bpy.types.Object | None = None,
    collection: bpy.types.Collection | None = None,
) -> bpy.types.Object:
    obj = bpy.data.objects.new(name, data)
    obj.location = location
    if parent is not None:
        obj.parent = parent
    target_col = collection or bpy.context.scene.collection
    target_col.objects.link(obj)
    return obj


def to_blender_coords(x: float, y_up: float, z_three: float) -> tuple[float, float, float]:
    return (x, -z_three, y_up)


def floor_elevation_m(level: int) -> float:
    """Match verified HRERA A-38/A-43 vertical datum: Ground +1.0m, 1st floor +9.0m, +3.35m/floor."""
    if level == 0:
        return 4.5
    return 9.0 + (level - 1) * 3.35 + 1.65


def build_elevate_master_scene() -> dict:
    repo_root = Path(__file__).resolve().parents[2]
    project_path = repo_root / "website" / "data" / "project.json"
    blend_out = repo_root / "models" / "source" / "elevate_master_schematic.blend"
    raw_glb_out = repo_root / "models" / "raw" / "elevate_master_schematic.glb"

    blend_out.parent.mkdir(parents=True, exist_ok=True)
    raw_glb_out.parent.mkdir(parents=True, exist_ok=True)

    project = json.loads(project_path.read_text(encoding="utf-8"))

    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.unit_settings.system = "METRIC"
    scene.unit_settings.scale_length = 1.0

    site_col = bpy.data.collections.new("01_Site_Context_Metric")
    towers_col = bpy.data.collections.new("02_Towers_Demonstration")
    scene.collection.children.link(site_col)
    scene.collection.children.link(towers_col)

    mats = {
        name: make_material(name, rgba, rough, metal)
        for name, (rgba, rough, metal) in MATERIAL_PALETTE.items()
    }

    root = link_object("Elevate_Master_Demonstration", None, (0.0, 0.0, 0.0), None, site_col)
    root["provenance"] = "DEMONSTRATION_GEOMETRY_CALIBRATED_TO_HRERA_A01"
    root["sector"] = project["sector"]
    root["residences"] = int(project["residences"])

    # Metric site layout aligned True North (-Z): 60m Sector Road + 12m Service Road along North (-Z)
    site_boxes = [
        ("Site_Ground", 190.0, 1.2, 185.0, (0.0, -0.6, 0.0), "Mat_Lawn"),
        ("Road_Sector60m_North", 210.0, 0.16, 22.0, (0.0, 0.05, -96.0), "Mat_Road"),
        ("Road_Service12m_North", 190.0, 0.14, 10.0, (0.0, 0.04, -79.0), "Mat_Road"),
        ("Road_RevenueRasta_West", 6.0, 0.14, 180.0, (-86.0, 0.04, 2.0), "Mat_Road"),
        ("Clubhouse_Social_G1", 21.2, 8.2, 39.3, (0.0, 4.1, -44.0), "Mat_Clubhouse"),
        ("Water_CentralSpine", 14.0, 0.28, 48.0, (0.0, 0.14, -2.0), "Mat_Water"),
        ("Pool_ActiveClub", 15.0, 0.30, 25.4, (0.0, 0.15, 25.0), "Mat_Water"),
        ("Commercial_Block_G1", 22.0, 8.0, 22.0, (62.0, 4.0, -60.0), "Mat_Clubhouse"),
        ("EWS_Block_S6", 16.0, 20.0, 32.0, (-62.0, 10.0, 56.0), "Mat_Stilt"),
        ("PlayField_Football", 36.0, 0.18, 22.0, (54.0, 0.09, 54.0), "Mat_DeckSage"),
        ("PlayCourt_Tennis", 18.0, 0.18, 22.0, (24.0, 0.09, 54.0), "Mat_PlazaSand"),
    ]
    for name, w, h, d, pos, mat_key in site_boxes:
        mesh = create_box_mesh(f"Mesh_{name}", w, h, d, mats[mat_key])
        link_object(name, mesh, to_blender_coords(*pos), root, site_col)

    tree_mesh = create_cone_mesh("Mesh_PerimeterTree", 2.4, 7.2, 8, mats["Mat_Lawn"])
    for i in range(48):
        angle = (i / 48.0) * math.pi * 2.0
        tx = 72.0 * math.cos(angle)
        tz = 70.0 * math.sin(angle)
        link_object(
            f"Tree_{i:02d}",
            tree_mesh,
            to_blender_coords(tx, 3.6, tz),
            root,
            site_col,
        )

    # Shared reusable floor geometry blocks at real 1:1 metric proportions
    shared_meshes = {
        ("full", "core_res"): create_box_mesh("Mesh_Core_Full_Res", 26.0, 2.75, 22.0, mats["Mat_Glass"]),
        ("full", "core_stilt"): create_box_mesh("Mesh_Core_Full_Stilt", 26.0, 7.2, 22.0, mats["Mat_Stilt"]),
        ("full", "slab"): create_box_mesh("Mesh_Slab_Full", 27.6, 0.45, 23.6, mats["Mat_Limestone"]),
        ("stepped", "core_res"): create_box_mesh("Mesh_Core_Stepped_Res", 13.5, 2.75, 22.0, mats["Mat_Glass"]),
        ("stepped", "slab"): create_box_mesh("Mesh_Slab_Stepped", 15.0, 0.45, 23.6, mats["Mat_Limestone"]),
        ("wide", "core_res"): create_box_mesh("Mesh_Core_Wide_Res", 38.8, 2.75, 24.0, mats["Mat_Glass"]),
        ("wide", "core_stilt"): create_box_mesh("Mesh_Core_Wide_Stilt", 38.8, 7.2, 24.0, mats["Mat_Stilt"]),
        ("wide", "slab"): create_box_mesh("Mesh_Slab_Wide", 40.4, 0.45, 25.6, mats["Mat_Limestone"]),
    }
    mullion_mesh = create_box_mesh("Mesh_Mullion", 0.55, 2.95, 23.8, mats["Mat_Limestone"])
    mullion_wide_mesh = create_box_mesh("Mesh_Mullion_Wide", 0.65, 2.95, 25.8, mats["Mat_Limestone"])

    total_floors = 0
    for tower in project["towers"]:
        tid = tower["id"]
        px, pz = tower["schematicPosition"]
        setback_floor = tower.get("steppedSetbackFloor")
        is_wide = tid == "C"

        tower_empty = link_object(
            f"Tower_{tid}",
            None,
            to_blender_coords(float(px), 0.0, float(pz)),
            root,
            towers_col,
        )
        tower_empty["towerId"] = tid
        tower_empty["phase"] = int(tower["phase"])
        tower_empty["units"] = int(tower["units"])
        tower_empty["topRecordedFloor"] = int(tower["topRecordedFloor"])
        tower_empty["ocDate"] = tower["oc"]

        for level in range(int(tower["topRecordedFloor"]) + 1):
            floor_name = f"TW_{tid}_F{level:02d}"
            floor_z = floor_elevation_m(level)
            is_stepped = bool(setback_floor is not None and level > setback_floor)

            # Stepped wing shift matches A-01 (A/B tall outer east wing; D/E tall outer west wing)
            step_x = 0.0
            if is_stepped:
                step_x = 6.2 if tid in ("A", "B") else -6.2

            floor_empty = link_object(
                floor_name,
                None,
                (step_x, 0.0, floor_z),
                tower_empty,
                towers_col,
            )
            floor_empty["towerId"] = tid
            floor_empty["floor"] = level
            floor_empty["levelKind"] = "stilt_ground" if level == 0 else ("stepped_wing" if is_stepped else "typical_plate")

            shape_key = "wide" if is_wide else ("stepped" if is_stepped else "full")
            core_key = "core_stilt" if (level == 0 and not is_stepped) else "core_res"

            link_object(
                f"{floor_name}_Core",
                shared_meshes[(shape_key, core_key)],
                (0.0, 0.0, 0.0),
                floor_empty,
                towers_col,
            )
            slab_z = -3.7 if level == 0 else -1.55
            link_object(
                f"{floor_name}_Slab",
                shared_meshes[(shape_key, "slab")],
                (0.0, 0.0, slab_z),
                floor_empty,
                towers_col,
            )

            if level > 0:
                if is_wide:
                    m_offsets = (-17.5, -6.0, 6.0, 17.5)
                    m_mesh = mullion_wide_mesh
                elif is_stepped:
                    m_offsets = (-5.5, 0.0, 5.5)
                    m_mesh = mullion_mesh
                else:
                    m_offsets = (-11.8, -4.0, 4.0, 11.8)
                    m_mesh = mullion_mesh
                for idx, mx in enumerate(m_offsets):
                    link_object(
                        f"{floor_name}_Mullion_{idx}",
                        m_mesh,
                        (mx, 0.0, 0.0),
                        floor_empty,
                        towers_col,
                    )
            total_floors += 1

    bpy.ops.wm.save_as_mainfile(filepath=str(blend_out))
    bpy.ops.export_scene.gltf(
        filepath=str(raw_glb_out),
        export_format="GLB",
        export_yup=True,
        export_extras=True,
        export_materials="EXPORT",
        export_apply=False,
    )

    summary = {
        "blendPath": str(blend_out),
        "rawGlbPath": str(raw_glb_out),
        "rawGlbBytes": raw_glb_out.stat().st_size,
        "towersBuilt": len(project["towers"]),
        "totalFloorNodes": total_floors,
    }
    print("BLENDER_BUILD_JSON:" + json.dumps(summary))
    return summary


if __name__ == "__main__":
    build_elevate_master_scene()
