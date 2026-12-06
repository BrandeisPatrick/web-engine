"""Geometry for the roadside kit, written in the GAME frame (metres, x right, y up, z towards the viewer; the
engine's heading 0 faces -Z) and turned into Blender's frame (x, -z, y) only when a piece becomes an object.

Parts               collects closed solids with a material per face, then build() makes one object of them
  .loft(rings)      rings of points joined in order, capped; the winding is fixed from the rings' direction
  .tube(a, b, r)    a round (n-sided) member from a to b, optionally tapered (r1)
  .box(lo, hi)      an axis-aligned box
  .prism(profile, z0, z1)    an x-y profile extruded along z (z0 the +z end)
  .prism_y(profile, y0, y1)  an x-z profile extruded upwards
A cap can carry its own material and planar UVs 0..1 over its bounding box (the sign faces).
SHARED holds the kit's one list of materials (plain Principled colours, glTF-exportable).
"""
import math

import bmesh
import bpy
from mathutils import Vector

# one list for the whole kit, so a later pass can give it one texture sheet
SHARED = {
    'Concrete': dict(color=(0.55, 0.54, 0.51), rough=0.9),
    'Galvanized': dict(color=(0.62, 0.64, 0.65), metal=0.8, rough=0.45),
    'SteelDark': dict(color=(0.06, 0.065, 0.07), metal=0.3, rough=0.6),
    'SignFace': dict(color=(0.86, 0.86, 0.84), rough=0.35),                 # the picture goes here (UV 0..1)
    'SignBack': dict(color=(0.48, 0.49, 0.50), metal=0.6, rough=0.5),       # bare aluminium back
    'Reflector': dict(color=(0.95, 0.85, 0.55), rough=0.15),
    'PaintYellow': dict(color=(0.85, 0.62, 0.04), rough=0.5),
    'PaintRed': dict(color=(0.55, 0.04, 0.03), rough=0.5),
    'Lamp': dict(color=(0.95, 0.92, 0.85), rough=0.2, emit=2.0),
    'Glass': dict(color=(0.05, 0.06, 0.07), rough=0.05),
    'Wood': dict(color=(0.30, 0.22, 0.14), rough=0.85),
    'Plastic': dict(color=(0.85, 0.85, 0.83), rough=0.45),
}


def _newell(ring):
    n = Vector((0, 0, 0))
    for i, p in enumerate(ring):
        q = ring[(i + 1) % len(ring)]
        n += Vector(((p.y - q.y) * (p.z + q.z), (p.z - q.z) * (p.x + q.x), (p.x - q.x) * (p.y + q.y)))
    return n


def _centroid(ring):
    return sum(ring, Vector()) / len(ring)


class Parts:
    def __init__(self):
        self.verts = []
        self.faces = []     # (vertex indices, material, uvs or None)

    def loft(self, rings, mat, caps=(True, True), cap_mats=None, uv_caps=(False, False)):
        rings = [[Vector(p) for p in r] for r in rings]
        d = _centroid(rings[-1]) - _centroid(rings[0])
        if _newell(rings[0]).dot(d) < 0:            # make every ring counter-clockwise about the loft direction
            rings = [list(reversed(r)) for r in rings]
        n, base = len(rings[0]), len(self.verts)
        for r in rings:
            self.verts += r
        for k in range(len(rings) - 1):
            a, b = base + k * n, base + (k + 1) * n
            for i in range(n):
                j = (i + 1) % n
                self.faces.append(((a + i, a + j, b + j, b + i), mat, None))
        cm = cap_mats or (mat, mat)
        ends = ((0, list(range(n - 1, -1, -1))), (len(rings) - 1, list(range(n))))
        for (k, order), cap, m, uv in zip(ends, caps, cm, uv_caps):
            if cap:
                idx = tuple(base + k * n + i for i in order)
                self.faces.append((idx, m, _planar_uv([self.verts[i] for i in idx]) if uv else None))
        return self

    def tube(self, a, b, r, mat, n=8, r1=None, caps=(True, True), phase=0.0):
        a, b = Vector(a), Vector(b)
        d = (b - a).normalized()
        u = d.cross(Vector((0, 0, 1)) if abs(d.z) < 0.9 else Vector((1, 0, 0))).normalized()
        v = d.cross(u)
        ring = lambda c, rr: [c + rr * (math.cos(t) * u + math.sin(t) * v)
                              for t in (phase + 2 * math.pi * i / n for i in range(n))]
        return self.loft([ring(a, r), ring(b, r if r1 is None else r1)], mat, caps)

    def box(self, lo, hi, mat, caps=(True, True), cap_mats=None):
        (x0, y0, z0), (x1, y1, z1) = lo, hi
        rect = [(x0, z0), (x1, z0), (x1, z1), (x0, z1)]
        return self.prism_y(rect, y0, y1, mat, caps, cap_mats)

    def prism(self, profile, z0, z1, mat, caps=(True, True), cap_mats=None, uv_front=False):
        return self.loft([[(x, y, z0) for x, y in profile], [(x, y, z1) for x, y in profile]], mat, caps, cap_mats,
                         (uv_front, False))

    def prism_y(self, profile, y0, y1, mat, caps=(True, True), cap_mats=None):
        return self.loft([[(x, y0, z) for x, z in profile], [(x, y1, z) for x, z in profile]], mat, caps, cap_mats)

    def chain(self, points, r, mat, n=8):
        """A bent member through points (one tube per leg)."""
        for p, q in zip(points, points[1:]):
            self.tube(p, q, r, mat, n)
        return self


def _planar_uv(pts):
    """UVs 0..1 over the face's bounding box, u along x and v along y (the face is read from +z)."""
    xs, ys = [p.x for p in pts], [p.y for p in pts]
    x0, x1, y0, y1 = min(xs), max(xs), min(ys), max(ys)
    return [((p.x - x0) / (x1 - x0), (p.y - y0) / (y1 - y0)) for p in pts]


def i_section(depth, width, flange, web):
    """An I (H) section in its own 2D frame: flanges across the first axis at +-depth/2, the web along it."""
    d, w, f, t = depth / 2, width / 2, flange, web / 2
    return [(-d, -w), (-d + f, -w), (-d + f, -t), (d - f, -t), (d - f, -w), (d, -w),
            (d, w), (d - f, w), (d - f, t), (-d + f, t), (-d + f, w), (-d, w)]


def regular(n, r, cx=0.0, cy=0.0, phase=0.0):
    return [(cx + r * math.cos(phase + 2 * math.pi * i / n), cy + r * math.sin(phase + 2 * math.pi * i / n))
            for i in range(n)]


def materials():
    """The kit's materials (made once), by name."""
    out = {}
    for name, s in SHARED.items():
        m = bpy.data.materials.get(name)
        if m is None:
            m = bpy.data.materials.new(name)
            b = m.node_tree.nodes['Principled BSDF']
            b.inputs['Base Color'].default_value = (*s['color'], 1)
            b.inputs['Metallic'].default_value = s.get('metal', 0.0)
            b.inputs['Roughness'].default_value = s['rough']
            if 'emit' in s:
                b.inputs['Emission Color'].default_value = (*s['color'], 1)
                b.inputs['Emission Strength'].default_value = s['emit']
        out[name] = m
    return out


def build(name, parts, props, smooth_deg=50):
    """One Blender object from the parts (game frame -> Blender frame), with its custom properties."""
    mats = materials()
    names = []
    for _, m, _ in parts.faces:
        if m not in names:
            names.append(m)
    me = bpy.data.meshes.new(name)
    me.from_pydata([(v.x, -v.z, v.y) for v in parts.verts], [], [f for f, _, _ in parts.faces])
    for m in names:
        me.materials.append(mats[m])
    uvl = me.uv_layers.new(name='UVMap')
    for poly, (_, m, uv) in zip(me.polygons, parts.faces):
        poly.material_index = names.index(m)
        if uv:
            for li, t in zip(poly.loop_indices, uv):
                uvl.data[li].uv = t
    me.update()
    bm = bmesh.new()
    bm.from_mesh(me)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-6)
    bmesh.ops.dissolve_degenerate(bm, edges=bm.edges, dist=1e-6)
    lim = math.radians(smooth_deg)
    for f in bm.faces:
        f.smooth = True
    for e in bm.edges:
        if len(e.link_faces) != 2 or e.calc_face_angle(0.0) > lim:
            e.smooth = False
    bm.to_mesh(me)
    bm.free()
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    for k, v in props.items():
        ob[k] = v
    return ob
