"""Procedural Blender schematic massing generator driven by website/data/project.json.

All tower positions, floor counts, and layout statuses remain strictly schematic
concept placeholders until verified as-built CAD/HRERA drawings are ingested.
"""

from __future__ import annotations

import json
import math
from pathlib import Path

import bmesh
import bpy

FLOOR_HEIGHT_STEP = 1.18
FLOOR_BASE_Y = 0.55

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
    """Create a Blender Z-up box mesh that matches Three.js (w, h, d) after Y-up export."""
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
    """Convert Three.js Y-up coordinates into Blender Z-up so Y-up glTF export is exact."""
    return (x, -z_three, y_up)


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

    site_col = bpy.data.collections.new("01_Site_Context")
    towers_col = bpy.data.collections.new("02_Towers_Schematic")
    scene.collection.children.link(site_col)
    scene.collection.children.link(towers_col)

    mats = {
        name: make_material(name, rgba, rough, metal)
        for name, (rgba, rough, metal) in MATERIAL_PALETTE.items()
    }

    root = link_object("Elevate_Master_Schematic", None, (0.0, 0.0, 0.0), None, site_col)
    root["provenance"] = "SCHEMATIC_CONCEPT_NOT_AS_BUILT"
    root["sector"] = project["sector"]
    root["residences"] = int(project["residences"])

    site_boxes = [
        ("Site_Ground", 82.0, 1.0, 72.0, (0.0, -0.65, 0.0), "Mat_Lawn"),
        ("Road_GolfCourseExt", 9.0, 0.12, 72.0, (39.0, 0.0, 0.0), "Mat_Road"),
        ("Road_NorthSpine", 82.0, 0.10, 5.0, (0.0, 0.0, -35.0), "Mat_Road"),
        ("Water_CentralSpine", 24.0, 0.20, 6.0, (-3.0, 0.0, 0.0), "Mat_Water"),
        ("Water_WestCourt", 9.0, 0.20, 10.0, (-14.0, 0.0, 0.0), "Mat_Water"),
        ("Clubhouse_Pavilion", 13.0, 3.0, 9.0, (13.0, 1.5, 0.0), "Mat_Clubhouse"),
        ("Landscape_Deck_West", 15.0, 0.15, 9.0, (-20.0, 0.0, 23.0), "Mat_DeckSage"),
        ("Landscape_Plaza", 6.0, 0.15, 9.0, (-8.0, 0.0, 23.0), "Mat_PlazaSand"),
    ]
    for name, w, h, d, pos, mat_key in site_boxes:
        mesh = create_box_mesh(f"Mesh_{name}", w, h, d, mats[mat_key])
        link_object(name, mesh, to_blender_coords(*pos), root, site_col)

    tree_mesh = create_cone_mesh("Mesh_PerimeterTree", 1.3, 3.8, 8, mats["Mat_Lawn"])
    for i in range(44):
        angle = (i / 44.0) * math.pi * 2.0
        tx = 33.0 * math.cos(angle)
        tz = 29.0 * math.sin(angle)
        link_object(
            f"Tree_{i:02d}",
            tree_mesh,
            to_blender_coords(tx, 1.9, tz),
            root,
            site_col,
        )

    # Shared reusable floor geometry data-blocks (keeps GLB lightweight while preserving pickable nodes)
    shared_meshes = {}
    for width_key, width in [("std", 11.0), ("wide", 14.0)]:
        shared_meshes[(width_key, "core_res")] = create_box_mesh(
            f"Mesh_Core_{width_key}_Res", width, 0.90, 8.0, mats["Mat_Glass"]
        )
        shared_meshes[(width_key, "core_stilt")] = create_box_mesh(
            f"Mesh_Core_{width_key}_Stilt", width, 0.90, 8.0, mats["Mat_Stilt"]
        )
        shared_meshes[(width_key, "slab")] = create_box_mesh(
            f"Mesh_Slab_{width_key}", width + 0.55, 0.18, 8.55, mats["Mat_Limestone"]
        )
    mullion_mesh = create_box_mesh(
        "Mesh_Mullion", 0.28, 0.94, 8.55, mats["Mat_Limestone"]
    )

    total_floors = 0
    for tower in project["towers"]:
        tid = tower["id"]
        px, pz = tower["schematicPosition"]
        width_key = "wide" if tid == "C" else "std"
        width = 14.0 if tid == "C" else 11.0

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
            floor_z = level * FLOOR_HEIGHT_STEP + FLOOR_BASE_Y
            floor_empty = link_object(
                floor_name,
                None,
                (0.0, 0.0, floor_z),
                tower_empty,
                towers_col,
            )
            floor_empty["towerId"] = tid
            floor_empty["floor"] = level
            floor_empty["levelKind"] = "stilt_ground" if level == 0 else "residential"

            core_mesh = shared_meshes[
                (width_key, "core_stilt" if level == 0 else "core_res")
            ]
            link_object(
                f"{floor_name}_Core", core_mesh, (0.0, 0.0, 0.0), floor_empty, towers_col
            )
            link_object(
                f"{floor_name}_Slab",
                shared_meshes[(width_key, "slab")],
                (0.0, 0.0, -0.48),
                floor_empty,
                towers_col,
            )
            for idx, mx in enumerate((-width / 2.0 + 0.5, 0.0, width / 2.0 - 0.5)):
                link_object(
                    f"{floor_name}_Mullion_{idx}",
                    mullion_mesh,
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
