"""Multi-LOD architectural model builder and GLB exporter for Conscient x Hines Elevate.

Builds Detailed (LOD0), Medium (LOD1), and Lightweight (LOD2) variants using
shared procedural modules, saves .blend sources, and exports Y-up GLBs with
preserved Tower_A..E and TW_{id}_F{00..NN} identifiers and metadata.
"""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

import bpy

sys.path.insert(0, str(Path(__file__).resolve().parent))
from geometry_utils import link_object
from landscape_builder import build_site_and_landscape
from materials import build_material_library
from tower_builder import build_all_towers


def parse_args() -> argparse.Namespace:
    argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    parser = argparse.ArgumentParser(description="Build & export Elevate architectural LODs")
    parser.add_argument(
        "--lods",
        default="detailed,medium,lightweight",
        help="Comma-separated LODs to build (detailed,medium,lightweight)",
    )
    return parser.parse_args(argv)


def build_lod_scene(lod: str, project: dict, repo_root: Path) -> dict:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.unit_settings.system = "METRIC"
    scene.unit_settings.scale_length = 1.0

    site_col = bpy.data.collections.new("01_MasterPlan_Landscape")
    towers_col = bpy.data.collections.new("02_Residential_Towers")
    scene.collection.children.link(site_col)
    scene.collection.children.link(towers_col)

    mats = build_material_library()

    root = link_object("Elevate_Master_Plan", None, (0.0, 0.0, 0.0), None, site_col)
    root["provenance"] = "PROCEDURAL_ARCHITECTURAL_DEMONSTRATION_NOT_AS_BUILT"
    root["lod"] = lod
    root["sector"] = project["sector"]
    root["residences"] = int(project["residences"])
    root["architects"] = "RBTA (Design) / Arcop Associates (Executive)"

    landscape_info = build_site_and_landscape(root, site_col, mats, lod)
    towers_count, floors_count = build_all_towers(project, root, towers_col, mats, lod)

    blend_dir = repo_root / "models" / "source"
    raw_dir = repo_root / "models" / "raw"
    blend_dir.mkdir(parents=True, exist_ok=True)
    raw_dir.mkdir(parents=True, exist_ok=True)

    blend_path = blend_dir / f"elevate_master_{lod}.blend"
    raw_glb_path = raw_dir / f"elevate_master_{lod}.glb"

    bpy.ops.wm.save_as_mainfile(filepath=str(blend_path))
    bpy.ops.export_scene.gltf(
        filepath=str(raw_glb_path),
        export_format="GLB",
        export_yup=True,
        export_extras=True,
        export_materials="EXPORT",
        export_apply=False,
    )

    # Keep canonical medium blend/raw aliases synced for downstream defaults
    if lod == "medium":
        (blend_dir / "elevate_master_schematic.blend").write_bytes(blend_path.read_bytes())
        (raw_dir / "elevate_master_schematic.glb").write_bytes(raw_glb_path.read_bytes())

    mesh_polys = sum(len(m.polygons) for m in bpy.data.meshes)
    mesh_verts = sum(len(m.vertices) for m in bpy.data.meshes)

    return {
        "lod": lod,
        "blendPath": str(blend_path),
        "rawGlbPath": str(raw_glb_path),
        "rawGlbBytes": raw_glb_path.stat().st_size,
        "towersBuilt": towers_count,
        "floorNodes": floors_count,
        "uniqueTemplateMeshes": len(bpy.data.meshes),
        "templatePolygons": mesh_polys,
        "templateVertices": mesh_verts,
        "floraPlaced": landscape_info["floraPlaced"],
    }


def main() -> None:
    args = parse_args()
    repo_root = Path(__file__).resolve().parents[2]
    project_path = repo_root / "website" / "data" / "project.json"
    project = json.loads(project_path.read_text(encoding="utf-8"))

    lods = [item.strip() for item in args.lods.split(",") if item.strip()]
    results = []
    for lod in lods:
        if lod not in ("detailed", "medium", "lightweight"):
            raise ValueError(f"Unsupported LOD: {lod}")
        results.append(build_lod_scene(lod, project, repo_root))

    print("BLENDER_LOD_BUILD_JSON:" + json.dumps(results))


if __name__ == "__main__":
    main()
