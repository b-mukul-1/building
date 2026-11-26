"""Photorealistic PBR architectural material & Cycles HDRI/Compositor helpers for Elevate.

Assigns full 1K CC0 Poly Haven / ambientCG PBR Image Textures + Box-projected UVs +
subsurface botanical transmission in Blender for Cycles renders, while preserving
exact scalar BSDF colors, metadata, and TEXCOORD_0 UVs for lightweight shared-WebP GLB export.
"""

from __future__ import annotations

from pathlib import Path
import bpy

from common import REPO_ROOT

PBR_SRC_DIR = REPO_ROOT / "textures" / "pbr"
HDRI_SRC_DIR = REPO_ROOT / "textures" / "hdri"

HDRI_FILES = {
    "daylight": "kloofendal_43d_clear_puresky_1k.hdr",
    "morning": "kloofendal_43d_clear_puresky_1k.hdr",
    "afternoon": "kloofendal_43d_clear_puresky_1k.hdr",
    "sunset": "qwantani_dusk_2_puresky_1k.hdr",
    "dusk": "qwantani_dusk_2_puresky_1k.hdr",
    "twilight": "evening_road_01_puresky_1k.hdr",
    "evening": "qwantani_dusk_2_puresky_1k.hdr",
    "nighttime": "evening_road_01_puresky_1k.hdr",
}


def _load_image_cached(path: Path, colorspace: str = "sRGB") -> bpy.types.Image | None:
    if not path.is_file():
        return None
    name = f"Tex_{path.parent.name}_{path.stem}"
    existing = bpy.data.images.get(name)
    if existing:
        existing.filepath = str(path)
        return existing
    img = bpy.data.images.load(str(path), check_existing=True)
    img.name = name
    try:
        img.colorspace_settings.name = colorspace
    except Exception:
        pass
    return img


def _get_or_create_material(name: str) -> tuple[bpy.types.Material, bpy.types.NodeTree, bpy.types.Node]:
    existing = bpy.data.materials.get(name)
    if existing:
        bpy.data.materials.remove(existing)
    mat = bpy.data.materials.new(name=name)
    if not mat.use_nodes:
        mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    out.location = (420, 0)
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.location = (120, 0)
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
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
    """Apply metric noise bump + rich tonal variation while preserving scalar BSDF base color."""
    avg_color = tuple((a + b) * 0.5 for a, b in zip(color_a, color_b))
    bsdf.inputs["Base Color"].default_value = avg_color

    tex_coord = nt.nodes.new("ShaderNodeTexCoord")
    noise = nt.nodes.new("ShaderNodeTexNoise")
    noise.inputs["Scale"].default_value = scale
    noise.inputs["Detail"].default_value = detail
    noise.inputs["Roughness"].default_value = 0.62

    ramp = nt.nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].position = 0.28
    ramp.color_ramp.elements[0].color = color_a
    ramp.color_ramp.elements[1].position = 0.72
    ramp.color_ramp.elements[1].color = color_b

    bump = nt.nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = strength
    bump.inputs["Distance"].default_value = 0.025

    nt.links.new(tex_coord.outputs["Object"], noise.inputs["Vector"])
    nt.links.new(noise.outputs["Fac"], ramp.inputs["Fac"])
    nt.links.new(ramp.outputs["Color"], bsdf.inputs["Base Color"])
    nt.links.new(noise.outputs["Fac"], bump.inputs["Height"])
    nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])


def attach_pbr_image_set(
    nt: bpy.types.NodeTree,
    bsdf: bpy.types.Node,
    slug: str,
    uv_scale: float = 1.0,
    tint_rgba: tuple[float, float, float, float] | None = None,
    normal_strength: float = 0.65,
    rough_mult: float = 1.0,
    rough_base: float | None = None,
    remap_luma: tuple[tuple[float, float, float, float], tuple[float, float, float, float]] | None = None,
) -> bool:
    """Attach downloaded Poly Haven / ambientCG CC0 image maps onto Principled BSDF.

    When `remap_luma=(dark_rgba, light_rgba)` is passed, extracts pure surface texture luminance
    via RGBToBW -> ColorRamp so the real photographic marble veins, weave or plaster detail drive
    exact calibrated architectural colors without inheriting unwanted raw blue/black casts.
    """
    tex_dir = PBR_SRC_DIR / slug
    col_img = _load_image_cached(tex_dir / "color.jpg", "sRGB") or _load_image_cached(
        tex_dir / "color.png", "sRGB"
    )
    if col_img is None:
        return False

    tex_coord = nt.nodes.new("ShaderNodeTexCoord")
    tex_coord.location = (-920, 0)
    mapping = nt.nodes.new("ShaderNodeMapping")
    mapping.location = (-740, 0)
    mapping.inputs["Scale"].default_value = (uv_scale, uv_scale, uv_scale)
    nt.links.new(tex_coord.outputs["UV"], mapping.inputs["Vector"])

    t_col = nt.nodes.new("ShaderNodeTexImage")
    t_col.location = (-500, 240)
    t_col.image = col_img
    nt.links.new(mapping.outputs["Vector"], t_col.inputs["Vector"])

    if remap_luma is not None:
        dark_col, light_col = remap_luma
        bsdf.inputs["Base Color"].default_value = tuple((a + b) * 0.5 for a, b in zip(dark_col, light_col))
        bw = nt.nodes.new("ShaderNodeRGBToBW")
        bw.location = (-280, 240)
        ramp = nt.nodes.new("ShaderNodeValToRGB")
        ramp.location = (-80, 240)
        ramp.color_ramp.elements[0].position = 0.12
        ramp.color_ramp.elements[0].color = dark_col
        ramp.color_ramp.elements[1].position = 0.88
        ramp.color_ramp.elements[1].color = light_col
        nt.links.new(t_col.outputs["Color"], bw.inputs["Color"])
        nt.links.new(bw.outputs["Val"], ramp.inputs["Fac"])
        nt.links.new(ramp.outputs["Color"], bsdf.inputs["Base Color"])
    elif tint_rgba is not None:
        bsdf.inputs["Base Color"].default_value = tint_rgba
        mix = nt.nodes.new("ShaderNodeMix")
        mix.data_type = "RGBA"
        mix.blend_type = "MULTIPLY"
        mix.location = (-180, 240)
        mix.inputs["Factor"].default_value = 0.72
        nt.links.new(t_col.outputs["Color"], mix.inputs[6])
        mix.inputs[7].default_value = tint_rgba
        nt.links.new(mix.outputs[2], bsdf.inputs["Base Color"])
    else:
        nt.links.new(t_col.outputs["Color"], bsdf.inputs["Base Color"])

    # Roughness map
    r_img = _load_image_cached(tex_dir / "roughness.jpg", "Non-Color") or _load_image_cached(
        tex_dir / "roughness.png", "Non-Color"
    )
    if r_img is not None:
        t_rough = nt.nodes.new("ShaderNodeTexImage")
        t_rough.location = (-500, -40)
        t_rough.image = r_img
        nt.links.new(mapping.outputs["Vector"], t_rough.inputs["Vector"])

        math_r = nt.nodes.new("ShaderNodeMath")
        math_r.operation = "MULTIPLY_ADD" if rough_base is not None else "MULTIPLY"
        math_r.location = (-180, -40)
        math_r.inputs[1].default_value = rough_mult
        if rough_base is not None:
            math_r.inputs[2].default_value = rough_base
        nt.links.new(t_rough.outputs["Color"], math_r.inputs[0])
        nt.links.new(math_r.outputs["Value"], bsdf.inputs["Roughness"])

    # OpenGL Normal Map
    n_img = _load_image_cached(tex_dir / "normal.jpg", "Non-Color") or _load_image_cached(
        tex_dir / "normal.png", "Non-Color"
    )
    if n_img is not None:
        t_norm = nt.nodes.new("ShaderNodeTexImage")
        t_norm.location = (-500, -320)
        t_norm.image = n_img
        nt.links.new(mapping.outputs["Vector"], t_norm.inputs["Vector"])

        nmap = nt.nodes.new("ShaderNodeNormalMap")
        nmap.location = (-180, -320)
        nmap.inputs["Strength"].default_value = normal_strength
        nt.links.new(t_norm.outputs["Color"], nmap.inputs["Color"])
        nt.links.new(nmap.outputs["Normal"], bsdf.inputs["Normal"])

    return True


def setup_hdri_world_and_compositor(
    scene: bpy.types.Scene,
    mood: str = "daylight",
    sun_elev_deg: float = 28.0,
    sun_az_deg: float = 140.0,
    exposure: float = -0.85,
) -> None:
    """Configure physical Poly Haven HDRI world + subtle Kodak-Portra-inspired AgX compositor."""
    hdri_name = HDRI_FILES.get(mood, HDRI_FILES["daylight"])
    hdri_path = HDRI_SRC_DIR / hdri_name

    world = scene.world or bpy.data.worlds.new(f"ElevateWorld_{mood}")
    scene.world = world
    if not world.use_nodes:
        world.use_nodes = True
    nt = world.node_tree
    nt.nodes.clear()

    out = nt.nodes.new("ShaderNodeOutputWorld")
    bg = nt.nodes.new("ShaderNodeBackground")

    env_img = _load_image_cached(hdri_path, "Linear Rec.709") if hdri_path.is_file() else None
    if env_img is not None:
        tc = nt.nodes.new("ShaderNodeTexCoord")
        mp = nt.nodes.new("ShaderNodeMapping")
        mp.inputs["Rotation"].default_value = (0.0, 0.0, (sun_az_deg - 90.0) * 0.01745329)
        env_node = nt.nodes.new("ShaderNodeTexEnvironment")
        env_node.image = env_img
        bg.inputs["Strength"].default_value = (
            0.35 if mood in ("twilight", "nighttime") else (0.72 if mood in ("sunset", "dusk", "evening") else 0.92)
        )
        nt.links.new(tc.outputs["Generated"], mp.inputs["Vector"])
        nt.links.new(mp.outputs["Vector"], env_node.inputs["Vector"])
        nt.links.new(env_node.outputs["Color"], bg.inputs["Color"])
    else:
        sky = nt.nodes.new("ShaderNodeTexSky")
        avail = [i.identifier for i in sky.bl_rna.properties["sky_type"].enum_items]
        sky.sky_type = "MULTIPLE_SCATTERING" if "MULTIPLE_SCATTERING" in avail else "PREETHAM"
        if hasattr(sky, "sun_elevation"):
            sky.sun_elevation = sun_elev_deg * 0.01745329
        if hasattr(sky, "sun_rotation"):
            sky.sun_rotation = sun_az_deg * 0.01745329
        bg.inputs["Strength"].default_value = 0.25 if mood != "twilight" else 0.10
        nt.links.new(sky.outputs["Color"], bg.inputs["Color"])

    nt.links.new(bg.outputs["Background"], out.inputs["Surface"])

    scene.view_settings.view_transform = "AgX"
    try:
        scene.view_settings.look = "AgX - Medium High Contrast" if mood in ("sunset", "twilight") else "AgX - Medium Contrast"
    except TypeError:
        try:
            scene.view_settings.look = "AgX - Medium Contrast"
        except TypeError:
            pass
    scene.view_settings.exposure = exposure

    # Subtle Blender Compositor Glare (Fog Glow only on strong solar/evening window peaks, zero gaudy bloom)
    scene.use_nodes = True
    c_tree = getattr(scene, "node_tree", None)
    if c_tree is not None:
        c_tree.nodes.clear()
        rl = c_tree.nodes.new("CompositorNodeRLayers")
        glare = c_tree.nodes.new("CompositorNodeGlare")
        glare.glare_type = "FOG_GLOW"
        glare.quality = "MEDIUM"
        glare.threshold = 1.65
        glare.size = 6
        glare.mix = -0.68  # very delicate 16% bloom roll-off
        comp = c_tree.nodes.new("CompositorNodeComposite")
        c_tree.links.new(rl.outputs["Image"], glare.inputs["Image"])
        c_tree.links.new(glare.outputs["Image"], comp.inputs["Image"])


def build_material_library() -> dict[str, bpy.types.Material]:
    """Create the upgraded Elevate exterior architectural PBR material suite."""
    mats: dict[str, bpy.types.Material] = {}

    # 1. Warm Ivory RBTA Plaster (luminance-remapped so towers stay crisp off-white architectural stone)
    mat, nt, bsdf = _get_or_create_material("Mat_IvoryPlaster")
    bsdf.inputs["Roughness"].default_value = 0.66
    if not attach_pbr_image_set(
        nt,
        bsdf,
        "white_plaster",
        uv_scale=0.35,
        normal_strength=0.14,
        rough_mult=0.80,
        remap_luma=((0.81, 0.79, 0.74, 1.0), (0.94, 0.92, 0.88, 1.0)),
    ):
        _add_procedural_noise_bump(
            nt, bsdf, scale=3.5, detail=6.0, strength=0.06,
            color_a=(0.82, 0.79, 0.73, 1.0), color_b=(0.91, 0.89, 0.84, 1.0),
        )
    mats["ivory_plaster"] = mat

    # 2. Honed Roman Travertine Limestone (Podium, Arcade Colonnade, Coping)
    mat, nt, bsdf = _get_or_create_material("Mat_TravertineStone")
    bsdf.inputs["Roughness"].default_value = 0.56
    if not attach_pbr_image_set(
        nt, bsdf, "travertine", uv_scale=0.38, tint_rgba=(0.86, 0.77, 0.66, 1.0), normal_strength=0.75, rough_mult=0.72
    ):
        _add_procedural_noise_bump(
            nt, bsdf, scale=2.2, detail=8.0, strength=0.18,
            color_a=(0.48, 0.39, 0.29, 1.0), color_b=(0.64, 0.54, 0.41, 1.0),
        )
    mats["travertine"] = mat

    # 3. Stilt / Concrete Architectural Plinth
    mat, nt, bsdf = _get_or_create_material("Mat_StiltStone")
    bsdf.inputs["Roughness"].default_value = 0.72
    attach_pbr_image_set(
        nt, bsdf, "slate_tile", uv_scale=0.45, tint_rgba=(0.62, 0.57, 0.49, 1.0), normal_strength=0.50, rough_mult=0.85
    )
    bsdf.inputs["Base Color"].default_value = (0.50, 0.46, 0.39, 1.0)
    mats["stilt"] = mat

    # 4. Brushed Anodized Dark Bronze Mullions & Coping
    mat, nt, bsdf = _get_or_create_material("Mat_BronzeFrame")
    bsdf.inputs["Base Color"].default_value = (0.11, 0.095, 0.08, 1.0)
    bsdf.inputs["Metallic"].default_value = 0.76
    bsdf.inputs["Roughness"].default_value = 0.29
    mats["bronze_frame"] = mat

    # 5. Architectural Double Glazing with Organic Apartment Room Parallax & Evening Emissive Mask
    mat, nt, bsdf = _get_or_create_material("Mat_ArchGlass")
    bsdf.inputs["Base Color"].default_value = (0.06, 0.14, 0.17, 1.0)
    bsdf.inputs["Metallic"].default_value = 0.34
    bsdf.inputs["Roughness"].default_value = 0.08
    bsdf.inputs["IOR"].default_value = 1.52
    if "Specular IOR Level" in bsdf.inputs:
        bsdf.inputs["Specular IOR Level"].default_value = 0.92
    col_win = _load_image_cached(PBR_SRC_DIR / "facade_windows" / "color.png", "sRGB")
    em_win = _load_image_cached(PBR_SRC_DIR / "facade_windows" / "emissive.png", "sRGB")
    if col_win is not None:
        tc = nt.nodes.new("ShaderNodeTexCoord")
        t_c = nt.nodes.new("ShaderNodeTexImage")
        t_c.image = col_win
        nt.links.new(tc.outputs["UV"], t_c.inputs["Vector"])
        nt.links.new(t_c.outputs["Color"], bsdf.inputs["Base Color"])
    if em_win is not None and "Emission Color" in bsdf.inputs:
        t_e = nt.nodes.new("ShaderNodeTexImage")
        t_e.image = em_win
        nt.links.new(tc.outputs["UV"], t_e.inputs["Vector"])
        nt.links.new(t_e.outputs["Color"], bsdf.inputs["Emission Color"])
        bsdf.inputs["Emission Strength"].default_value = 0.08  # quiet daylight hint; boosted selectively at twilight
    mats["arch_glass"] = mat

    # 6. Balcony Clear-Tinted Architectural Balustrade Glass
    mat, nt, bsdf = _get_or_create_material("Mat_BalconyGlass")
    bsdf.inputs["Base Color"].default_value = (0.52, 0.72, 0.76, 1.0)
    bsdf.inputs["Roughness"].default_value = 0.04
    bsdf.inputs["Metallic"].default_value = 0.12
    bsdf.inputs["Alpha"].default_value = 0.34
    if "IOR" in bsdf.inputs:
        bsdf.inputs["IOR"].default_value = 1.52
    if hasattr(mat, "blend_method"):
        mat.blend_method = "BLEND"
    mats["balcony_glass"] = mat

    # 7. GRC Jaali Perforated Terracotta Screen
    mat, nt, bsdf = _get_or_create_material("Mat_GRCJaali")
    bsdf.inputs["Roughness"].default_value = 0.58
    _add_procedural_noise_bump(
        nt, bsdf, scale=14.0, detail=6.0, strength=0.34,
        color_a=(0.24, 0.15, 0.10, 1.0), color_b=(0.36, 0.24, 0.17, 1.0),
    )
    mats["grc_jaali"] = mat

    # 8. Rich Dark Walnut Timber Soffit (Arcade Coffered Ceiling & Pool Deck)
    mat, nt, bsdf = _get_or_create_material("Mat_TimberDeck")
    bsdf.inputs["Roughness"].default_value = 0.48
    if not attach_pbr_image_set(
        nt, bsdf, "american_walnut", uv_scale=0.55, tint_rgba=(0.48, 0.31, 0.20, 1.0), normal_strength=0.65, rough_mult=0.75
    ):
        _add_procedural_noise_bump(
            nt, bsdf, scale=6.0, detail=6.0, strength=0.12,
            color_a=(0.30, 0.20, 0.13, 1.0), color_b=(0.44, 0.31, 0.21, 1.0),
        )
    mats["timber"] = mat

    # 9. Central Water Spine & Pool Water (Deep Aquamarine Reflections + Ripples)
    mat, nt, bsdf = _get_or_create_material("Mat_WaterSurface")
    bsdf.inputs["Roughness"].default_value = 0.03
    bsdf.inputs["Metallic"].default_value = 0.14
    bsdf.inputs["IOR"].default_value = 1.333
    _add_procedural_noise_bump(
        nt, bsdf, scale=12.0, detail=6.0, strength=0.10,
        color_a=(0.04, 0.29, 0.33, 1.0), color_b=(0.11, 0.44, 0.46, 1.0),
    )
    bsdf.inputs["Base Color"].default_value = (0.07, 0.36, 0.39, 1.0)
    mats["water"] = mat

    # 10. Cascading Aerated Waterfall Curtain (Translucent Silver-Aqua Vertical Veils)
    mat, nt, bsdf = _get_or_create_material("Mat_WaterfallCurtain")
    bsdf.inputs["Base Color"].default_value = (0.76, 0.91, 0.94, 1.0)
    bsdf.inputs["Roughness"].default_value = 0.08
    bsdf.inputs["Alpha"].default_value = 0.68
    bsdf.inputs["IOR"].default_value = 1.33
    if hasattr(mat, "blend_method"):
        mat.blend_method = "BLEND"
    _add_procedural_noise_bump(
        nt, bsdf, scale=18.0, detail=8.0, strength=0.35,
        color_a=(0.68, 0.87, 0.91, 1.0), color_b=(0.94, 0.98, 0.99, 1.0),
    )
    bsdf.inputs["Base Color"].default_value = (0.78, 0.92, 0.95, 1.0)
    mats["waterfall"] = mat

    # 11. Pool Mosaic Floor Bed (Tiles007 CC0)
    mat, nt, bsdf = _get_or_create_material("Mat_PoolMosaic")
    bsdf.inputs["Roughness"].default_value = 0.22
    if not attach_pbr_image_set(
        nt, bsdf, "pool_mosaic", uv_scale=0.65, tint_rgba=(0.24, 0.66, 0.68, 1.0), normal_strength=0.45, rough_mult=0.55
    ):
        bsdf.inputs["Base Color"].default_value = (0.14, 0.46, 0.49, 1.0)
    mats["pool_mosaic"] = mat

    # 12. Courtyard Stone Pavers & Pathways
    mat, nt, bsdf = _get_or_create_material("Mat_PaverStone")
    bsdf.inputs["Roughness"].default_value = 0.68
    if not attach_pbr_image_set(
        nt, bsdf, "travertine", uv_scale=0.50, tint_rgba=(0.76, 0.67, 0.56, 1.0), normal_strength=0.65, rough_mult=0.85
    ):
        _add_procedural_noise_bump(
            nt, bsdf, scale=4.0, detail=6.0, strength=0.12,
            color_a=(0.42, 0.37, 0.29, 1.0), color_b=(0.54, 0.47, 0.38, 1.0),
        )
    mats["paver"] = mat

    # 13. Manicured Lawn Turf (Poly Haven grass grain remapped to rich resort emerald-olive turf)
    mat, nt, bsdf = _get_or_create_material("Mat_LawnTurf")
    bsdf.inputs["Roughness"].default_value = 0.86
    if not attach_pbr_image_set(
        nt,
        bsdf,
        "grass_turf",
        uv_scale=0.22,
        normal_strength=0.35,
        rough_mult=1.0,
        remap_luma=((0.085, 0.21, 0.065, 1.0), (0.19, 0.36, 0.12, 1.0)),
    ):
        _add_procedural_noise_bump(
            nt, bsdf, scale=3.0, detail=8.0, strength=0.18,
            color_a=(0.08, 0.19, 0.06, 1.0), color_b=(0.16, 0.28, 0.11, 1.0),
        )
    mats["lawn"] = mat

    # 14. Botanical Palm & Canopy Foliage (natural green + subtle sunlight subsurface)
    mat, nt, bsdf = _get_or_create_material("Mat_PalmFoliage")
    bsdf.inputs["Roughness"].default_value = 0.54
    _add_procedural_noise_bump(
        nt, bsdf, scale=4.5, detail=5.0, strength=0.12,
        color_a=(0.07, 0.19, 0.055, 1.0), color_b=(0.16, 0.32, 0.09, 1.0),
    )
    if "Subsurface Weight" in bsdf.inputs:
        bsdf.inputs["Subsurface Weight"].default_value = 0.22
    mats["foliage"] = mat

    mat, nt, bsdf = _get_or_create_material("Mat_JacarandaBloom")
    bsdf.inputs["Roughness"].default_value = 0.66
    _add_procedural_noise_bump(
        nt, bsdf, scale=5.5, detail=6.0, strength=0.16,
        color_a=(0.24, 0.15, 0.42, 1.0), color_b=(0.42, 0.26, 0.58, 1.0),
    )
    mats["bloom"] = mat

    mat, nt, bsdf = _get_or_create_material("Mat_TreeBark")
    bsdf.inputs["Roughness"].default_value = 0.88
    _add_procedural_noise_bump(
        nt, bsdf, scale=8.0, detail=7.0, strength=0.28,
        color_a=(0.16, 0.12, 0.08, 1.0), color_b=(0.24, 0.18, 0.12, 1.0),
    )
    mats["bark"] = mat

    # 15. Asphalt Road & Granite Curb
    mat, nt, bsdf = _get_or_create_material("Mat_AsphaltRoad")
    bsdf.inputs["Roughness"].default_value = 0.80
    if not attach_pbr_image_set(
        nt, bsdf, "asphalt", uv_scale=0.18, tint_rgba=(0.26, 0.27, 0.27, 1.0), normal_strength=0.60, rough_mult=0.92
    ):
        _add_procedural_noise_bump(
            nt, bsdf, scale=7.0, detail=7.0, strength=0.14,
            color_a=(0.06, 0.07, 0.07, 1.0), color_b=(0.11, 0.12, 0.12, 1.0),
        )
    mats["road"] = mat

    # 16. Sports Turf & Tennis Clay Court
    mat, nt, bsdf = _get_or_create_material("Mat_SportsTurf")
    bsdf.inputs["Roughness"].default_value = 0.80
    attach_pbr_image_set(
        nt, bsdf, "grass_turf", uv_scale=0.28, tint_rgba=(0.24, 0.50, 0.20, 1.0), normal_strength=0.40
    )
    bsdf.inputs["Base Color"].default_value = (0.09, 0.26, 0.09, 1.0)
    mats["sports_turf"] = mat

    mat, nt, bsdf = _get_or_create_material("Mat_TennisCourt")
    bsdf.inputs["Base Color"].default_value = (0.12, 0.26, 0.33, 1.0)
    bsdf.inputs["Roughness"].default_value = 0.72
    mats["tennis_court"] = mat

    # 17. Surround Terrain (Sector 59 / Aravalli Backdrop)
    mat, nt, bsdf = _get_or_create_material("Mat_TerrainEarth")
    bsdf.inputs["Roughness"].default_value = 0.90
    if not attach_pbr_image_set(
        nt, bsdf, "grass_turf", uv_scale=0.06, tint_rgba=(0.30, 0.34, 0.24, 1.0), normal_strength=0.45
    ):
        _add_procedural_noise_bump(
            nt, bsdf, scale=0.8, detail=6.0, strength=0.25,
            color_a=(0.11, 0.14, 0.09, 1.0), color_b=(0.17, 0.20, 0.13, 1.0),
        )
    mats["terrain"] = mat

    return mats
