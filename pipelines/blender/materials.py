"""Procedural PBR architectural materials for Conscient x Hines Elevate.

Uses Blender shader nodes cleanly compatible with both Cycles and glTF 2.0 export
(Principled BSDF base color, metallic, roughness, normal/bump, and transmission/alpha).
"""

from __future__ import annotations

import bpy


def _get_or_create_material(name: str) -> tuple[bpy.types.Material, bpy.types.NodeTree, bpy.types.Node]:
    existing = bpy.data.materials.get(name)
    if existing:
        bpy.data.materials.remove(existing)
    mat = bpy.data.materials.new(name=name)
    if not mat.use_nodes:
        mat.use_nodes = True
    nt = mat.node_tree
    bsdf = nt.nodes.get("Principled BSDF")
    if bsdf is None:
        bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    return mat, nt, bsdf


def _add_procedural_noise_bump(
    nt: bpy.types.NodeTree,
    bsdf: bpy.types.Node,
    scale: float,
    detail: float,
    strength: float,
    color_a: tuple[float, float, float, float],
    color_b: tuple[float, float, float, float],
) -> None:
    # Set explicit Base Color default so glTF 2.0 export preserves exact PBR tint in WebGL,
    # while procedural Noise drives surface Bump & Roughness micro-variation in Cycles.
    avg_color = tuple((a + b) * 0.5 for a, b in zip(color_a, color_b))
    bsdf.inputs["Base Color"].default_value = avg_color

    tex_coord = nt.nodes.new("ShaderNodeTexCoord")
    noise = nt.nodes.new("ShaderNodeTexNoise")
    noise.inputs["Scale"].default_value = scale
    noise.inputs["Detail"].default_value = detail
    noise.inputs["Roughness"].default_value = 0.6

    bump = nt.nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = strength
    bump.inputs["Distance"].default_value = 0.03

    nt.links.new(tex_coord.outputs["Object"], noise.inputs["Vector"])
    nt.links.new(noise.outputs["Fac"], bump.inputs["Height"])
    nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])


def build_material_library() -> dict[str, bpy.types.Material]:
    """Create the complete Elevate architectural PBR material suite."""
    mats: dict[str, bpy.types.Material] = {}

    # 1. Warm Ivory / Off-white RBTA Facade Plaster
    mat, nt, bsdf = _get_or_create_material("Mat_IvoryPlaster")
    bsdf.inputs["Roughness"].default_value = 0.68
    _add_procedural_noise_bump(
        nt, bsdf, scale=3.5, detail=6.0, strength=0.06,
        color_a=(0.82, 0.79, 0.73, 1.0), color_b=(0.91, 0.89, 0.84, 1.0),
    )
    mats["ivory_plaster"] = mat

    # 2. Warm Travertine Limestone (Podium & Arcade Colonnade)
    mat, nt, bsdf = _get_or_create_material("Mat_TravertineStone")
    bsdf.inputs["Roughness"].default_value = 0.62
    _add_procedural_noise_bump(
        nt, bsdf, scale=2.2, detail=8.0, strength=0.18,
        color_a=(0.48, 0.39, 0.29, 1.0), color_b=(0.64, 0.54, 0.41, 1.0),
    )
    mats["travertine"] = mat

    # 3. Stilt / Base Podium Concrete & Plaster
    mat, nt, bsdf = _get_or_create_material("Mat_StiltStone")
    bsdf.inputs["Base Color"].default_value = (0.45, 0.41, 0.34, 1.0)
    bsdf.inputs["Roughness"].default_value = 0.78
    mats["stilt"] = mat

    # 4. Dark Bronze / Charcoal UPVC Mullions & Structural Frames
    mat, nt, bsdf = _get_or_create_material("Mat_BronzeFrame")
    bsdf.inputs["Base Color"].default_value = (0.10, 0.09, 0.08, 1.0)
    bsdf.inputs["Metallic"].default_value = 0.68
    bsdf.inputs["Roughness"].default_value = 0.34
    mats["bronze_frame"] = mat

    # 5. Architectural Double Glazing (Deep Cool Blue-Green Reflective Glass)
    mat, nt, bsdf = _get_or_create_material("Mat_ArchGlass")
    bsdf.inputs["Base Color"].default_value = (0.06, 0.13, 0.16, 1.0)
    bsdf.inputs["Metallic"].default_value = 0.42
    bsdf.inputs["Roughness"].default_value = 0.07
    bsdf.inputs["IOR"].default_value = 1.52
    if "Specular IOR Level" in bsdf.inputs:
        bsdf.inputs["Specular IOR Level"].default_value = 0.90
    mats["arch_glass"] = mat

    # 6. Balcony Clear/Tinted Safety Glass Balustrade
    mat, nt, bsdf = _get_or_create_material("Mat_BalconyGlass")
    bsdf.inputs["Base Color"].default_value = (0.36, 0.54, 0.57, 1.0)
    bsdf.inputs["Roughness"].default_value = 0.05
    bsdf.inputs["Metallic"].default_value = 0.18
    bsdf.inputs["Alpha"].default_value = 0.38
    mat.blend_method = "BLEND" if hasattr(mat, "blend_method") else "BLEND"
    mats["balcony_glass"] = mat

    # 7. GRC Jaali Terracotta/Bronze Perforated Screen
    mat, nt, bsdf = _get_or_create_material("Mat_GRCJaali")
    bsdf.inputs["Roughness"].default_value = 0.68
    _add_procedural_noise_bump(
        nt, bsdf, scale=10.0, detail=6.0, strength=0.28,
        color_a=(0.27, 0.18, 0.13, 1.0), color_b=(0.39, 0.28, 0.20, 1.0),
    )
    mats["grc_jaali"] = mat

    # 8. Timber Soffit (Arcade Ceiling & Pool Deck)
    mat, nt, bsdf = _get_or_create_material("Mat_TimberDeck")
    bsdf.inputs["Roughness"].default_value = 0.56
    _add_procedural_noise_bump(
        nt, bsdf, scale=6.0, detail=6.0, strength=0.12,
        color_a=(0.30, 0.20, 0.13, 1.0), color_b=(0.44, 0.31, 0.21, 1.0),
    )
    mats["timber"] = mat

    # 9. Central Water Spine & Pool Water (Ripple Bump + Deep Emerald-Turquoise Tint)
    mat, nt, bsdf = _get_or_create_material("Mat_WaterSurface")
    bsdf.inputs["Roughness"].default_value = 0.04
    bsdf.inputs["Metallic"].default_value = 0.15
    bsdf.inputs["IOR"].default_value = 1.333
    _add_procedural_noise_bump(
        nt, bsdf, scale=14.0, detail=5.0, strength=0.14,
        color_a=(0.05, 0.32, 0.36, 1.0), color_b=(0.12, 0.46, 0.48, 1.0),
    )
    mats["water"] = mat

    # 10. Courtyard Stone Pavers & Pathways
    mat, nt, bsdf = _get_or_create_material("Mat_PaverStone")
    bsdf.inputs["Roughness"].default_value = 0.75
    _add_procedural_noise_bump(
        nt, bsdf, scale=4.0, detail=6.0, strength=0.12,
        color_a=(0.42, 0.37, 0.29, 1.0), color_b=(0.54, 0.47, 0.38, 1.0),
    )
    mats["paver"] = mat

    # 11. Manicured Lawn & Green Canopy
    mat, nt, bsdf = _get_or_create_material("Mat_LawnTurf")
    bsdf.inputs["Roughness"].default_value = 0.88
    _add_procedural_noise_bump(
        nt, bsdf, scale=3.0, detail=8.0, strength=0.18,
        color_a=(0.08, 0.19, 0.06, 1.0), color_b=(0.16, 0.28, 0.11, 1.0),
    )
    mats["lawn"] = mat

    # 12. Palm & Canopy Foliage + Bark
    mat, nt, bsdf = _get_or_create_material("Mat_PalmFoliage")
    bsdf.inputs["Base Color"].default_value = (0.07, 0.19, 0.06, 1.0)
    bsdf.inputs["Roughness"].default_value = 0.62
    mats["foliage"] = mat

    mat, nt, bsdf = _get_or_create_material("Mat_JacarandaBloom")
    bsdf.inputs["Base Color"].default_value = (0.29, 0.18, 0.46, 1.0)
    bsdf.inputs["Roughness"].default_value = 0.72
    mats["bloom"] = mat

    mat, nt, bsdf = _get_or_create_material("Mat_TreeBark")
    bsdf.inputs["Base Color"].default_value = (0.19, 0.14, 0.09, 1.0)
    bsdf.inputs["Roughness"].default_value = 0.90
    mats["bark"] = mat

    # 13. Asphalt Road & Granite Curb
    mat, nt, bsdf = _get_or_create_material("Mat_AsphaltRoad")
    bsdf.inputs["Roughness"].default_value = 0.84
    _add_procedural_noise_bump(
        nt, bsdf, scale=7.0, detail=7.0, strength=0.14,
        color_a=(0.06, 0.07, 0.07, 1.0), color_b=(0.11, 0.12, 0.12, 1.0),
    )
    mats["road"] = mat

    # 14. Sports Turf & Tennis Clay Court
    mat, nt, bsdf = _get_or_create_material("Mat_SportsTurf")
    bsdf.inputs["Base Color"].default_value = (0.08, 0.24, 0.09, 1.0)
    bsdf.inputs["Roughness"].default_value = 0.82
    mats["sports_turf"] = mat

    mat, nt, bsdf = _get_or_create_material("Mat_TennisCourt")
    bsdf.inputs["Base Color"].default_value = (0.12, 0.25, 0.31, 1.0)
    bsdf.inputs["Roughness"].default_value = 0.74
    mats["tennis_court"] = mat

    # 15. Surround Terrain (Sector 59 / Aravalli Backdrop)
    mat, nt, bsdf = _get_or_create_material("Mat_TerrainEarth")
    bsdf.inputs["Roughness"].default_value = 0.92
    _add_procedural_noise_bump(
        nt, bsdf, scale=0.8, detail=6.0, strength=0.25,
        color_a=(0.11, 0.14, 0.09, 1.0), color_b=(0.17, 0.20, 0.13, 1.0),
    )
    mats["terrain"] = mat

    return mats
