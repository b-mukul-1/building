"""Reusable high-detail procedural BMesh geometry builders for Elevate archviz & glTF export.

Includes metric box-projection UVs, architectural edge bevels, sinuous cloth drapes,
upholstered cushions, ringed pinnate Date Palms, and organic branched Jacaranda/canopy trees.
"""

from __future__ import annotations

import math
import bmesh
import bpy
from mathutils import Matrix, Vector


def ensure_box_uvs(bm: bmesh.types.BMesh, scale: float = 0.28) -> None:
    """Populate metric triplanar box UVs on every face without an assigned UV."""
    uv_layer = bm.loops.layers.uv.verify()
    for face in bm.faces:
        n = face.normal
        ax, ay, az = abs(n.x), abs(n.y), abs(n.z)
        for loop in face.loops:
            co = loop.vert.co
            if az >= ax and az >= ay:
                u, v = co.x * scale, co.y * scale
            elif ax >= ay and ax >= az:
                u, v = co.y * scale, co.z * scale
            else:
                u, v = co.x * scale, co.z * scale
            loop[uv_layer].uv = (u, v)


def apply_atlas_uvs_to_faces(
    bm: bmesh.types.BMesh,
    faces: list[bmesh.types.BMFace],
    u_scale: float = 0.08,
    v_scale: float = 0.095,
    seed_offset: float = 0.0,
) -> None:
    """Project metric atlas UVs cleanly onto facade window glazing faces."""
    uv_layer = bm.loops.layers.uv.verify()
    for face in faces:
        n = face.normal
        ax, ay = abs(n.x), abs(n.y)
        for loop in face.loops:
            co = loop.vert.co
            if ax >= ay:
                u = (co.y + co.x * 0.37) * u_scale + seed_offset
            else:
                u = (co.x + co.y * 0.37) * u_scale + seed_offset
            v = co.z * v_scale
            loop[uv_layer].uv = (u, v)


def add_box_to_bmesh(
    bm: bmesh.types.BMesh,
    size: tuple[float, float, float],
    center: tuple[float, float, float],
    mat_index: int = 0,
    rot_z: float = 0.0,
    rot_y: float = 0.0,
    bevel: float = 0.0,
    bevel_segments: int = 1,
) -> list[bmesh.types.BMFace]:
    """Append an axis-aligned, rotated, or chamfered box primitive into an existing BMesh."""
    res = bmesh.ops.create_cube(bm, size=1.0)
    verts = res["verts"]
    scale_mat = Matrix.Diagonal((size[0], size[1], size[2], 1.0))
    ry_mat = Matrix.Rotation(rot_y, 4, "Y")
    rz_mat = Matrix.Rotation(rot_z, 4, "Z")
    trans_mat = Matrix.Translation(center)
    bmesh.ops.transform(bm, matrix=trans_mat @ rz_mat @ ry_mat @ scale_mat, verts=verts)

    vert_set = set(verts)
    if bevel > 0.002:
        edges = [e for e in bm.edges if e.verts[0] in vert_set and e.verts[1] in vert_set]
        if edges:
            bev = bmesh.ops.bevel(
                bm,
                geom=edges,
                offset=min(bevel, min(size) * 0.28),
                segments=max(1, bevel_segments),
                affect="EDGES",
                clamp_overlap=True,
            )
            vert_set.update(bev.get("verts", []))

    created_faces = []
    for face in bm.faces:
        if all(v in vert_set for v in face.verts):
            face.material_index = mat_index
            created_faces.append(face)
    return created_faces


def add_plush_cushion_to_bmesh(
    bm: bmesh.types.BMesh,
    size: tuple[float, float, float],
    center: tuple[float, float, float],
    mat_index: int = 0,
    rot_z: float = 0.0,
    rot_y: float = 0.0,
    bevel_frac: float = 0.26,
    crown_bulge: float = 0.032,
) -> None:
    """Create a softly chamfered & slightly crowned upholstered cushion/pillow/mattress."""
    sub_bm = bmesh.new()
    bmesh.ops.create_cube(sub_bm, size=1.0)
    bmesh.ops.transform(
        sub_bm,
        matrix=Matrix.Diagonal((size[0], size[1], size[2], 1.0)),
        verts=sub_bm.verts,
    )
    bev = min(size) * bevel_frac
    bmesh.ops.bevel(
        sub_bm,
        geom=list(sub_bm.edges),
        offset=bev,
        segments=3,
        profile=0.55,
        affect="EDGES",
        clamp_overlap=True,
    )
    if crown_bulge > 0.0:
        hx = max(1e-4, size[0] * 0.5)
        hy = max(1e-4, size[1] * 0.5)
        for v in sub_bm.verts:
            nx = abs(v.co.x) / hx
            ny = abs(v.co.y) / hy
            crown = max(0.0, 1.0 - (nx * nx * 0.65 + ny * ny * 0.65))
            if v.co.z > 0:
                v.co.z += crown_bulge * crown
    ry_mat = Matrix.Rotation(rot_y, 4, "Y")
    rz_mat = Matrix.Rotation(rot_z, 4, "Z")
    trans_mat = Matrix.Translation(center)
    bmesh.ops.transform(sub_bm, matrix=trans_mat @ rz_mat @ ry_mat, verts=sub_bm.verts)

    vert_map = {v: bm.verts.new(v.co) for v in sub_bm.verts}
    for f in sub_bm.faces:
        try:
            nf = bm.faces.new([vert_map[v] for v in f.verts])
            nf.material_index = mat_index
            nf.smooth = True
        except ValueError:
            pass
    sub_bm.free()


def add_drape_panel_to_bmesh(
    bm: bmesh.types.BMesh,
    width: float,
    height: float,
    depth: float,
    center: tuple[float, float, float],
    rot_z: float = 0.0,
    folds: int = 12,
    mat_index: int = 0,
) -> None:
    """Create a sculpted sinusoidal sheer curtain panel with thickness."""
    cols = folds * 2 + 1
    rows = 5
    thick = 0.016
    rz_mat = Matrix.Rotation(rot_z, 4, "Z")
    cvec = Vector(center)

    grid_front = []
    grid_back = []
    for r in range(rows):
        vf_row = []
        vb_row = []
        v_frac = r / (rows - 1)
        z = (v_frac - 0.5) * height
        flare = 1.0 + 0.14 * (1.0 - v_frac)
        for c in range(cols):
            u_frac = c / (cols - 1)
            x = (u_frac - 0.5) * width
            y_wave = math.sin(u_frac * folds * math.pi) * (depth * 0.45 * flare)
            p_front = rz_mat @ Vector((x, y_wave + thick * 0.5, z)) + cvec
            p_back = rz_mat @ Vector((x, y_wave - thick * 0.5, z)) + cvec
            vf_row.append(bm.verts.new(p_front))
            vb_row.append(bm.verts.new(p_back))
        grid_front.append(vf_row)
        grid_back.append(vb_row)

    for r in range(rows - 1):
        for c in range(cols - 1):
            for quad in (
                (grid_front[r][c], grid_front[r][c + 1], grid_front[r + 1][c + 1], grid_front[r + 1][c]),
                (grid_back[r][c], grid_back[r + 1][c], grid_back[r + 1][c + 1], grid_back[r][c + 1]),
            ):
                try:
                    nf = bm.faces.new(quad)
                    nf.material_index = mat_index
                    nf.smooth = True
                except ValueError:
                    pass


def add_cylinder_to_bmesh(
    bm: bmesh.types.BMesh,
    radius_bottom: float,
    radius_top: float,
    depth: float,
    center: tuple[float, float, float],
    segments: int = 12,
    mat_index: int = 0,
    tilt_euler: tuple[float, float, float] = (0.0, 0.0, 0.0),
    smooth: bool = True,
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
            face.smooth = smooth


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
    bm: bmesh.types.BMesh,
    name: str,
    materials: list[bpy.types.Material],
    uv_scale: float = 0.25,
    preserve_existing_uv: bool = False,
) -> bpy.types.Mesh:
    """Convert a BMesh into a UV-mapped Blender Mesh data-block with bound material slots."""
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    if not preserve_existing_uv:
        ensure_box_uvs(bm, scale=uv_scale)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    for mat in materials:
        mesh.materials.append(mat)
    return mesh


def _add_curved_frond(
    bm: bmesh.types.BMesh,
    origin: Vector,
    azimuth: float,
    lift_angle: float,
    length: float,
    segs: int,
    mat_stem: int,
    mat_leaf: int,
    detailed_leaflets: bool,
) -> None:
    """Sculpt an arched pinnate date palm frond with tapered V-folded leaflet pairs."""
    dir_xy = Vector((math.cos(azimuth), math.sin(azimuth), 0.0))
    side_xy = Vector((-math.sin(azimuth), math.cos(azimuth), 0.0))
    pts = []
    for s in range(segs + 1):
        t = s / segs
        radial = length * (t * 0.92 + 0.08 * t * t)
        arch_z = math.sin(t * math.pi * 0.62) * (length * 0.36 * lift_angle) - (t ** 2.1) * (length * 0.38)
        pts.append(origin + dir_xy * radial + Vector((0.0, 0.0, arch_z)))

    for s in range(segs):
        p0, p1 = pts[s], pts[s + 1]
        t_mid = (s + 0.5) / segs
        span = 1.0 - abs(t_mid * 1.4 - 0.55)
        half_span = max(0.18, length * 0.16 * span)
        chord = (p1 - p0)
        chord_len = max(0.05, chord.length)
        mid = (p0 + p1) * 0.5
        tang = chord.normalized()

        if detailed_leaflets:
            # 2 opposing angled leaflets per segment creating authentic feathery silhouette
            for sub_t in (0.28, 0.72):
                anchor = p0.lerp(p1, sub_t)
                for lr in (-1.0, 1.0):
                    tip = anchor + side_xy * (lr * half_span) + tang * (chord_len * 0.35) + Vector((0.0, 0.0, -0.22 * t_mid))
                    w_off = tang * 0.09
                    v0 = bm.verts.new(anchor - w_off)
                    v1 = bm.verts.new(anchor + w_off)
                    v2 = bm.verts.new(tip + tang * 0.02)
                    try:
                        f = bm.faces.new((v0, v1, v2))
                        f.material_index = mat_leaf
                    except ValueError:
                        pass
        else:
            # Clean folded V-blade diamond for fast GLB performance
            for lr in (-1.0, 1.0):
                tip = mid + side_xy * (lr * half_span) + Vector((0.0, 0.0, -0.24 * t_mid))
                v0 = bm.verts.new(p0)
                v1 = bm.verts.new(p1)
                v2 = bm.verts.new(tip)
                try:
                    f = bm.faces.new((v0, v1, v2))
                    f.material_index = mat_leaf
                except ValueError:
                    pass
        # Thin frond rachis spine
        if s == 0:
            add_box_to_bmesh(
                bm,
                (chord_len, 0.07, 0.05),
                tuple(mid),
                mat_index=mat_stem,
                rot_z=azimuth,
            )


def create_palm_tree_mesh(
    name: str, mats: dict[str, bpy.types.Material], lod: str = "detailed"
) -> bpy.types.Mesh:
    """Create a botanical Royal / Date Palm with segmented ringed trunk & feathered arched fronds."""
    bm = bmesh.new()
    trunk_segs = 10 if lod == "detailed" else 7
    height = 8.8
    steps = 7 if lod == "detailed" else (5 if lod == "medium" else 3)

    # Gently S-curved segmented trunk rings
    cur_pos = Vector((0.0, 0.0, 0.0))
    lean_x = 0.045
    step_h = height / steps
    for st in range(steps):
        frac0 = st / steps
        frac1 = (st + 1) / steps
        r0 = 0.34 * (1.0 - frac0 * 0.42)
        r1 = 0.29 * (1.0 - frac1 * 0.40)
        dx = math.sin(frac0 * 2.2) * lean_x * step_h
        center = (cur_pos.x + dx * 0.5, cur_pos.y + dx * 0.25, cur_pos.z + step_h * 0.5)
        add_cylinder_to_bmesh(
            bm, r0, r1, step_h * 1.03, center, segments=trunk_segs, mat_index=0, smooth=True
        )
        cur_pos = Vector((cur_pos.x + dx, cur_pos.y + dx * 0.25, cur_pos.z + step_h))

    # Woven fibrous crownshaft collar
    add_cylinder_to_bmesh(
        bm, 0.22, 0.25, 0.85, (cur_pos.x, cur_pos.y, cur_pos.z - 0.15), segments=trunk_segs, mat_index=1
    )

    crown_origin = Vector((cur_pos.x, cur_pos.y, cur_pos.z + 0.18))
    if lod == "lightweight":
        for i in range(7):
            _add_curved_frond(
                bm, crown_origin, (i / 7.0) * math.pi * 2.0, 0.9, 2.75, 2, 0, 1, False
            )
    else:
        tiers = (
            [(9, 1.35, 2.55, 0.15, True), (10, 0.85, 3.15, 0.52, True), (7, 0.45, 2.70, 0.88, False)]
            if lod == "detailed"
            else [(7, 1.25, 2.75, 0.20, False), (7, 0.72, 2.95, 0.55, False)]
        )
        for count, lift, flen, ang_off, use_leaflets in tiers:
            for i in range(count):
                ang = (i / count) * math.pi * 2.0 + ang_off
                _add_curved_frond(
                    bm,
                    crown_origin,
                    ang,
                    lift,
                    flen,
                    4 if lod == "detailed" else 3,
                    mat_stem=0,
                    mat_leaf=1,
                    detailed_leaflets=use_leaflets,
                )

    return finalize_bmesh_to_mesh(bm, name, [mats["bark"], mats["foliage"]], uv_scale=0.6)


def create_canopy_tree_mesh(
    name: str,
    mats: dict[str, bpy.types.Material],
    bloom: bool = False,
    lod: str = "detailed",
) -> bpy.types.Mesh:
    """Create a natural branching broadleaf / Jacaranda canopy tree (zero cartoonish spheres)."""
    bm = bmesh.new()
    segs = 8 if lod == "detailed" else 6

    # Main forked trunk + 3 structural limbs
    add_cylinder_to_bmesh(bm, 0.30, 0.18, 2.7, (0.0, 0.0, 1.35), segments=segs, mat_index=0)
    limb_specs = [
        (0.45, 0.25, 3.2, 2.2, (0.38, 0.0, 0.4)),
        (-0.42, 0.32, 3.3, 2.1, (-0.35, 0.0, -0.5)),
        (0.05, -0.48, 3.1, 2.0, (-0.42, 0.0, 1.2)),
    ]
    for lx, ly, lz, ll, rot in limb_specs:
        add_cylinder_to_bmesh(bm, 0.14, 0.07, ll, (lx, ly, lz), segments=6, mat_index=0, tilt_euler=rot)

    crown_mat = 2 if bloom else 1
    if lod == "lightweight":
        cluster_pts = [(0.0, 0.0, 4.9, 2.1, 1.5)]
    elif lod == "medium":
        cluster_pts = [
            (0.0, 0.0, 5.1, 2.2, 1.45),
            (1.15, 0.65, 4.4, 1.5, 1.15),
            (-1.1, 0.55, 4.5, 1.55, 1.15),
        ]
    else:
        cluster_pts = [
            (0.0, 0.0, 5.35, 1.85, 1.25),
            (1.25, 0.72, 4.65, 1.42, 1.02),
            (-1.18, 0.68, 4.75, 1.45, 1.05),
            (0.15, -1.25, 4.55, 1.38, 0.98),
            (-0.85, -0.95, 4.95, 1.25, 0.92),
            (0.92, -0.75, 5.05, 1.22, 0.88),
        ]

    for c_idx, (ox, oy, oz, rx, rz) in enumerate(cluster_pts):
        res = bmesh.ops.create_icosphere(bm, subdivisions=2 if lod == "detailed" else 1, radius=1.0)
        verts = res["verts"]
        for v in verts:
            # Organic ruffled harmonic leaf silhouette instead of uniform ball
            n = (
                1.0
                + 0.18 * math.sin(v.co.x * 4.3 + c_idx * 1.1) * math.cos(v.co.y * 4.7)
                + 0.12 * math.sin(v.co.z * 5.2 + v.co.x * 3.1)
            )
            v.co.x = ox + v.co.x * rx * n
            v.co.y = oy + v.co.y * rx * 0.96 * n
            v.co.z = oz + v.co.z * rz * n
        vset = set(verts)
        for f in bm.faces:
            if all(v in vset for v in f.verts):
                f.material_index = crown_mat if (c_idx % 2 == 0 or not bloom) else 1
                f.smooth = True

    return finalize_bmesh_to_mesh(bm, name, [mats["bark"], mats["foliage"], mats["bloom"]], uv_scale=0.5)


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
