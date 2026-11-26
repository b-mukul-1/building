"""Headless Blender verification script executed inside Blender's Python runtime."""

from __future__ import annotations

import json
import sys
from pathlib import Path

import bpy


def main() -> None:
    repo_root = Path(__file__).resolve().parents[2]
    qa_out = repo_root / "pipelines" / "qa" / "output"
    qa_out.mkdir(parents=True, exist_ok=True)

    scene = bpy.context.scene
    engines = [
        item.identifier
        for item in bpy.types.RenderSettings.bl_rna.properties["engine"].enum_items
    ]

    cycles_devices = []
    cycles_ok = False
    try:
        scene.render.engine = "CYCLES"
        cycles_ok = True
        prefs = bpy.context.preferences.addons["cycles"].preferences
        prefs.refresh_devices()
        for dev in prefs.devices:
            cycles_devices.append({"name": dev.name, "type": dev.type, "use": bool(dev.use)})
    except Exception as exc:
        cycles_devices.append({"error": str(exc)})

    scene.render.engine = "BLENDER_EEVEE"

    # Smoke-test mesh creation, material assignment, GLB export, and small EEVEE render
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.render.engine = "BLENDER_EEVEE"

    bpy.ops.mesh.primitive_cube_add(size=2.0, location=(0.0, 0.0, 1.0))
    cube = bpy.context.active_object
    cube.name = "SmokeVerifyCube"

    mat = bpy.data.materials.new(name="SmokeChampagne")
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    if bsdf:
        bsdf.inputs["Base Color"].default_value = (0.796, 0.714, 0.557, 1.0)
        bsdf.inputs["Roughness"].default_value = 0.4
    cube.data.materials.append(mat)

    cam_data = bpy.data.cameras.new("SmokeCam")
    cam_obj = bpy.data.objects.new("SmokeCam", cam_data)
    cam_obj.location = (4.5, -4.5, 3.2)
    bpy.context.collection.objects.link(cam_obj)
    direction = cube.location - cam_obj.location
    cam_obj.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
    scene.camera = cam_obj

    light_data = bpy.data.lights.new("SmokeSun", type="SUN")
    light_data.energy = 3.0
    light_obj = bpy.data.objects.new("SmokeSun", light_data)
    light_obj.rotation_euler = (0.6, 0.2, 0.4)
    bpy.context.collection.objects.link(light_obj)

    smoke_glb = qa_out / "blender_smoke.glb"
    bpy.ops.export_scene.gltf(
        filepath=str(smoke_glb),
        export_format="GLB",
        export_yup=True,
    )

    smoke_png = qa_out / "blender_smoke.png"
    scene.render.resolution_x = 320
    scene.render.resolution_y = 180
    scene.render.image_settings.file_format = "PNG"
    scene.render.filepath = str(smoke_png)
    bpy.ops.render.render(write_still=True)

    gltf_props = [
        p.identifier for p in bpy.ops.export_scene.gltf.get_rna_type().properties
    ]

    report = {
        "blenderVersion": bpy.app.version_string,
        "pythonVersion": sys.version.split()[0],
        "engines": engines,
        "cyclesSupported": cycles_ok,
        "cyclesDevices": cycles_devices,
        "gltfExporterAvailable": hasattr(bpy.ops.export_scene, "gltf"),
        "dracoSupportedInBlender": "export_draco_mesh_compression_enable" in gltf_props,
        "smokeGlbBytes": smoke_glb.stat().st_size if smoke_glb.is_file() else 0,
        "smokePngBytes": smoke_png.stat().st_size if smoke_png.is_file() else 0,
    }
    print("BLENDER_VERIFY_JSON:" + json.dumps(report))


if __name__ == "__main__":
    main()
