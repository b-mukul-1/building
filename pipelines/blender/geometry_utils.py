"""Reusable procedural bmesh geometry builders for architectural massing and landscape."""

from __future__ import annotations

import math
import bmesh
import bpy
from mathutils import Matrix, Vector


def add_box_to_bmesh(
    bm: bmesh.types.BMesh,
    size: tuple[float, float, float],
    center: tuple[float, float, float],
    mat_index: int = 0,
    rot_z: float = 0.0,
    rot_y: float = 0.0,
) -> None:
    """Append an axis-aligned or rotated box primitive into an existing BMesh."""
    res = bmesh.ops.create_cube(bm, size=1.0)
    verts = res["verts"]
    scale_mat = Matrix.Diagonal((size[0], size[1], size[2], 1.0))
    ry_mat = Matrix.Rotation(rot_y, 4, "Y")
    rz_mat = Matrix.Rotation(rot_z, 4, "Z")
    trans_mat = Matrix.Translation(center)
    bmesh.ops.transform(bm, matrix=trans_mat @ rz_mat @ ry_mat @ scale_mat, verts=verts)

    vert_set = set(verts)
    for face in bm.faces:
        if all(v in vert_set for v in face.verts):
            face.material_index = mat_index


def add_cylinder_to_bmesh(
    bm: bmesh.types.BMesh,
    radius_bottom: float,
    radius_top: float,
    depth: float,
    center: tuple[float, float, float],
    segments: int = 12,
    mat_index: int = 0,
    tilt_euler: tuple[float, float, float] = (0.0, 0.0, 0.0),
) -> None:
    """Append a tapered cylinder/cone primitive into an existing BMesh."""
    res = bmesh.ops.create_cone(
        bm,
        cap_ends=True,
        cap_tris=False,
        segments=segments,
        radius1=radius_bottom,
        radius2=radius_top,
        depth=depth,
    )
    verts = res["verts"]
    rx = Matrix.Rotation(tilt_euler[0], 4, "X")
    ry = Matrix.Rotation(tilt_euler[1], 4, "Y")
    rz = Matrix.Rotation(tilt_euler[2], 4, "Z")
    trans = Matrix.Translation(center)
    bmesh.ops.transform(bm, matrix=trans @ rz @ ry @ rx, verts=verts)

    vert_set = set(verts)
    for face in bm.faces:
        if all(v in vert_set for v in face.verts):
            face.material_index = mat_index


def add_ring_to_bmesh(
    bm: bmesh.types.BMesh,
    outer_r: float,
    inner_r: float,
    height: float,
    center: tuple[float, float, float],
    segments: int = 24,
    mat_index: int = 0,
) -> None:
    """Create a hollow circular/annular band (e.g. rotonda court or curb)."""
    cx, cy, cz = center
    z0, z1 = cz - height * 0.5, cz + height * 0.5
    ring_verts = []
    for i in range(segments):
        a = (i / segments) * math.pi * 2.0
        ca, sa = math.cos(a), math.sin(a)
        v_ob = bm.verts.new((cx + outer_r * ca, cy + outer_r * sa, z0))
        v_ot = bm.verts.new((cx + outer_r * ca, cy + outer_r * sa, z1))
        v_ib = bm.verts.new((cx + inner_r * ca, cy + inner_r * sa, z0))
        v_it = bm.verts.new((cx + inner_r * ca, cy + inner_r * sa, z1))
        ring_verts.append((v_ob, v_ot, v_ib, v_it))

    for i in range(segments):
        n = (i + 1) % segments
        ob0, ot0, ib0, it0 = ring_verts[i]
        ob1, ot1, ib1, it1 = ring_verts[n]
        for quad in (
            (ob0, ob1, ot1, ot0),
            (it0, it1, ib1, ib0),
            (ot0, ot1, it1, it0),
            (ib0, ib1, ob1, ob0),
        ):
            f = bm.faces.new(quad)
            f.material_index = mat_index


def finalize_bmesh_to_mesh(
    bm: bmesh.types.BMesh, name: str, materials: list[bpy.types.Material]
) -> bpy.types.Mesh:
    """Convert a BMesh into a Blender Mesh data-block with bound material slots."""
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    for mat in materials:
        mesh.materials.append(mat)
    return mesh


def create_palm_tree_mesh(
    name: str, mats: dict[str, bpy.types.Material], lod: str = "detailed"
) -> bpy.types.Mesh:
    """Create a sculpted Royal Palm / Date Palm with two-tier arching arched fronds."""
    bm = bmesh.new()
    trunk_segs = 8 if lod == "detailed" else 6
    trunk_h = 8.4
    add_cylinder_to_bmesh(
        bm, 0.30, 0.16, trunk_h, (0.0, 0.0, trunk_h * 0.5),
        segments=trunk_segs, mat_index=0, tilt_euler=(0.03, 0.02, 0.0),
    )
    # Green crownshaft collar at top of palm trunk
    add_cylinder_to_bmesh(
        bm, 0.21, 0.18, 1.1, (0.0, 0.0, trunk_h - 0.1),
        segments=trunk_segs, mat_index=1,
    )

    if lod == "lightweight":
        add_cylinder_to_bmesh(
            bm, 2.5, 0.3, 2.4, (0.0, 0.0, trunk_h + 0.8),
            segments=6, mat_index=1,
        )
    else:
        tiers = [
            (10 if lod == "detailed" else 6, -0.45, 2.2, 0.35),
            (8 if lod == "detailed" else 5, 0.15, 2.5, 0.55),
        ]
        for frond_count, pitch_base, f_len, z_off in tiers:
            for i in range(frond_count):
                ang = (i / frond_count) * math.pi * 2.0 + pitch_base
                # Inner ascending spine
                r1 = f_len * 0.42
                add_box_to_bmesh(
                    bm,
                    (f_len * 0.55, 0.42 if lod == "detailed" else 0.65, 0.06),
                    (math.cos(ang) * r1, math.sin(ang) * r1, trunk_h + z_off + 0.35),
                    mat_index=1,
                    rot_z=ang,
                    rot_y=pitch_base,
                )
                # Outer gracefully drooping frond tip
                r2 = f_len * 0.92
                add_box_to_bmesh(
                    bm,
                    (f_len * 0.58, 0.52 if lod == "detailed" else 0.72, 0.05),
                    (math.cos(ang) * r2, math.sin(ang) * r2, trunk_h + z_off - 0.12),
                    mat_index=1,
                    rot_z=ang,
                    rot_y=0.52,
                )

    return finalize_bmesh_to_mesh(bm, name, [mats["bark"], mats["foliage"]])


def create_canopy_tree_mesh(
    name: str,
    mats: dict[str, bpy.types.Material],
    bloom: bool = False,
    lod: str = "detailed",
) -> bpy.types.Mesh:
    """Create a layered deciduous/Jacaranda tree mesh for peripheral green canopy."""
    bm = bmesh.new()
    segs = 8 if lod == "detailed" else 6
    add_cylinder_to_bmesh(bm, 0.32, 0.18, 3.6, (0.0, 0.0, 1.8), segments=segs, mat_index=0)

    crown_mat = 2 if bloom else 1
    if lod == "lightweight":
        add_cylinder_to_bmesh(bm, 2.4, 0.8, 4.2, (0.0, 0.0, 5.1), segments=6, mat_index=crown_mat)
    else:
        sub_crowns = [
            (0.0, 0.0, 5.4, 2.4, 2.8),
            (1.1, 0.7, 4.7, 1.6, 2.1),
            (-1.0, 0.6, 4.9, 1.7, 2.2),
            (0.1, -1.1, 4.8, 1.6, 2.0),
        ]
        if lod == "medium":
            sub_crowns = sub_crowns[:2]
        for ox, oy, oz, rad, h in sub_crowns:
            res = bmesh.ops.create_icosphere(bm, subdivisions=1, radius=rad)
            verts = res["verts"]
            bmesh.ops.transform(
                bm,
                matrix=Matrix.Translation((ox, oy, oz)) @ Matrix.Diagonal((1.0, 1.0, h / (rad * 2.0), 1.0)),
                verts=verts,
            )
            vset = set(verts)
            for f in bm.faces:
                if all(v in vset for v in f.verts):
                    f.material_index = crown_mat

    return finalize_bmesh_to_mesh(bm, name, [mats["bark"], mats["foliage"], mats["bloom"]])


def link_object(
    name: str,
    data: bpy.types.ID | None,
    location: tuple[float, float, float],
    parent: bpy.types.Object | None = None,
    collection: bpy.types.Collection | None = None,
    rotation_z: float = 0.0,
) -> bpy.types.Object:
    """Create and link a Blender object into the specified collection and parent."""
    obj = bpy.data.objects.new(name, data)
    obj.location = location
    if rotation_z != 0.0:
        obj.rotation_euler = (0.0, 0.0, rotation_z)
    if parent is not None:
        obj.parent = parent
    target_col = collection or bpy.context.scene.collection
    target_col.objects.link(obj)
    return obj
