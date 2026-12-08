"""Geometry for the building facade kit, written in the KIT frame and turned into Blender's frame (x, -z, y) only
when a piece becomes an object (glTF export with +Y up turns it back).

The kit frame (metres): seen from the street facing the wall, x runs to the RIGHT along the wall, y up, z out of
the wall toward the street; the wall's face is the plane z = 0 (openings recess into -z, trim stands out in +z).
Free-standing pieces (the roof) use the same axes: they stand on y = 0, their front faces +z.

Parts(lod)              collects faces (points, material) and makes one object of them
  .face(pts, mat)       one polygon; `toward` fixes its winding, else the points' order does
  .box(lo, hi, mat)     an axis-aligned box (skip: faces to leave out, of 'x-', 'x+', 'y-', 'y+', 'z-', 'z+')
  .loft(rings, mat)     rings of points joined in order and capped, wound outward
  .ext_x(prof, x0, x1)  a (z, y) profile swept along x (trim runs, sills, rails)
  .ext_y(prof, y0, y1)  an (x, z) profile swept up y (posts, pilasters, mullions)
  .ext_z(prof, z0, z1)  an (x, y) profile swept out along z (arches, frames, sign boards)
  .tube(a, b, r, n)     a round member from a to b
  .lathe(prof, n, c)    a turned shape about the vertical through c = (x, z): prof is (radius, y) bottom up
  .frame(x0, y0, x1, y1, w, z0, z1)   a rectangular frame (four bars) in an opening
UVs are planar in metres (u, v = the two axes the face looks least along), except SignFace (0..1 over the face, read
from the front, for the engine to paint). The detail pass replaces them with sheet regions.
"""
import math

import bmesh
import bpy
from mathutils import Vector

# Materials by name, grouped the way the shared sheet will be (one region family each). Plain Principled settings:
# (base colour, roughness, metallic, emission strength).
MATERIALS = {
    'Stone':        ((0.70, 0.66, 0.58), 0.80, 0.0, 0.0),   # limestone, cast stone, terracotta, granite base
    'BrickTrim':    ((0.46, 0.22, 0.16), 0.85, 0.0, 0.0),   # brick arches, soldier courses, brick sills
    'Concrete':     ((0.62, 0.62, 0.60), 0.90, 0.0, 0.0),   # slabs, stoops, plinths, roof curbs, breeze block
    'PaintedMetal': ((0.24, 0.30, 0.28), 0.55, 0.3, 0.0),   # shopfront frames, rails, awning frames, plant casings
    'DarkMetal':    ((0.06, 0.06, 0.065), 0.50, 0.6, 0.0),  # fire escapes, steel sash, brackets, door hardware
    'Aluminium':    ((0.72, 0.73, 0.75), 0.35, 1.0, 0.0),   # curtain wall, storefront extrusions, louvres, ducts
    'Timber':       ((0.40, 0.27, 0.17), 0.70, 0.0, 0.0),   # doors, sashes, water tank staves, porch
    'Glass':        ((0.05, 0.07, 0.08), 0.06, 0.0, 0.0),   # every pane: the engine's glass shader takes it
    'Canvas':       ((0.55, 0.13, 0.10), 0.90, 0.0, 0.0),   # awning fabric (code tints it)
    'Emissive':     ((1.00, 0.88, 0.70), 0.30, 0.0, 3.0),   # lamp lenses, lit at night
    'SignFace':     ((0.86, 0.86, 0.83), 0.40, 0.0, 0.0),   # sign faces the engine paints: uv 0..1 over the face
}


def materials():
    out = {}
    for name, (rgb, rough, metal, emit) in MATERIALS.items():
        m = bpy.data.materials.get(name)
        if not m:
            m = bpy.data.materials.new(name)
            m.use_backface_culling = True
            b = m.node_tree.nodes['Principled BSDF']
            b.inputs['Base Color'].default_value = (*rgb, 1)
            b.inputs['Roughness'].default_value = rough
            b.inputs['Metallic'].default_value = metal
            if emit:
                b.inputs['Emission Color'].default_value = (*rgb, 1)
                b.inputs['Emission Strength'].default_value = emit
        out[name] = m
    return out


def _newell(pts):
    n = Vector((0, 0, 0))
    for i, p in enumerate(pts):
        q = pts[(i + 1) % len(pts)]
        n += Vector(((p.y - q.y) * (p.z + q.z), (p.z - q.z) * (p.x + q.x), (p.x - q.x) * (p.y + q.y)))
    return n


def _centroid(pts):
    return sum(pts, Vector()) / len(pts)


class Parts:
    def __init__(self, lod='mid'):
        self.lod, self.far, self.mid = lod, lod == 'far', lod != 'far'
        self.verts, self.faces = [], []      # faces: (vertex indices, material)

    def face(self, pts, mat, toward=None):
        pts = [Vector(p) for p in pts]
        if toward is not None and _newell(pts).dot(Vector(toward)) < 0:
            pts.reverse()
        b = len(self.verts)
        self.verts += pts
        self.faces.append((tuple(range(b, b + len(pts))), mat))
        return self

    def plate(self, pts, mat, toward):
        """A face seen from both sides (thin sheet: canvas, glass rail, a sign seen from behind)."""
        self.face(pts, mat, toward)
        return self.face(pts, mat, tuple(-c for c in toward))

    def loft(self, rings, mat, caps=(True, True), cap_mat=None):
        rings = [[Vector(p) for p in r] for r in rings]
        d = _centroid(rings[-1]) - _centroid(rings[0])
        if _newell(rings[0]).dot(d) < 0:
            rings = [list(reversed(r)) for r in rings]
        n, b = len(rings[0]), len(self.verts)
        for r in rings:
            self.verts += r
        for k in range(len(rings) - 1):
            a0, a1 = b + k * n, b + (k + 1) * n
            for i in range(n if n > 2 else 1):  # a two-point ring is a strip, not a loop
                j = (i + 1) % n
                self.faces.append(((a0 + i, a0 + j, a1 + j, a1 + i), mat))
        cm = cap_mat or mat
        if caps[0] and n > 2:
            self.faces.append((tuple(b + i for i in range(n - 1, -1, -1)), cm))
        if caps[1] and n > 2:
            k = (len(rings) - 1) * n
            self.faces.append((tuple(b + k + i for i in range(n)), cm))
        return self

    def box(self, lo, hi, mat, skip=()):
        (x0, y0, z0), (x1, y1, z1) = lo, hi
        x0, x1, y0, y1, z0, z1 = min(x0, x1), max(x0, x1), min(y0, y1), max(y0, y1), min(z0, z1), max(z0, z1)
        F = {'x-': ([(x0, y0, z0), (x0, y0, z1), (x0, y1, z1), (x0, y1, z0)], (-1, 0, 0)),
             'x+': ([(x1, y0, z0), (x1, y1, z0), (x1, y1, z1), (x1, y0, z1)], (1, 0, 0)),
             'y-': ([(x0, y0, z0), (x1, y0, z0), (x1, y0, z1), (x0, y0, z1)], (0, -1, 0)),
             'y+': ([(x0, y1, z0), (x0, y1, z1), (x1, y1, z1), (x1, y1, z0)], (0, 1, 0)),
             'z-': ([(x0, y0, z0), (x0, y1, z0), (x1, y1, z0), (x1, y0, z0)], (0, 0, -1)),
             'z+': ([(x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1)], (0, 0, 1))}
        for k, (pts, n) in F.items():
            if k not in skip:
                self.face(pts, mat, n)
        return self

    def ext_x(self, prof, x0, x1, mat, caps=(True, True)):
        return self.loft([[(x0, y, z) for z, y in prof], [(x1, y, z) for z, y in prof]], mat, caps)

    def ext_y(self, prof, y0, y1, mat, caps=(True, True)):
        return self.loft([[(x, y0, z) for x, z in prof], [(x, y1, z) for x, z in prof]], mat, caps)

    def ext_z(self, prof, z0, z1, mat, caps=(True, True)):
        return self.loft([[(x, y, z0) for x, y in prof], [(x, y, z1) for x, y in prof]], mat, caps)

    def tube(self, a, b, r, mat, n=6, r1=None, caps=(True, True)):
        a, b = Vector(a), Vector(b)
        d = (b - a).normalized()
        u = d.cross(Vector((0, 1, 0)) if abs(d.y) < 0.9 else Vector((1, 0, 0))).normalized()
        v = d.cross(u)
        ring = lambda c, rr: [c + rr * (math.cos(t) * u + math.sin(t) * v) for t in (2 * math.pi * (i + 0.5) / n for i in range(n))]
        return self.loft([ring(a, r), ring(b, r if r1 is None else r1)], mat, caps)

    def sweep(self, pts, r, mat, n=6):
        """A bent round member through points (handrails, pipes with bends, goosenecks)."""
        pts = [Vector(p) for p in pts]
        seg = [(b - a).normalized() for a, b in zip(pts, pts[1:])]
        tang = [seg[0]] + [(a + b).normalized() for a, b in zip(seg, seg[1:])] + [seg[-1]]
        u = tang[0].cross(Vector((0, 1, 0)) if abs(tang[0].y) < 0.9 else Vector((1, 0, 0))).normalized()
        rings = []
        for k, (p, t) in enumerate(zip(pts, tang)):
            u = (u - t * u.dot(t)).normalized()
            v = t.cross(u)
            m = 1 / max(0.5, t.dot(seg[min(k, len(seg) - 1)]))
            rings.append([p + r * m * (math.cos(a) * u + math.sin(a) * v) for a in (2 * math.pi * (i + 0.5) / n for i in range(n))])
        return self.loft(rings, mat)

    def lathe(self, prof, mat, n=12, c=(0.0, 0.0), caps=(True, True)):
        rings = [[(c[0] + r * math.cos(2 * math.pi * i / n), y, c[1] + r * math.sin(2 * math.pi * i / n)) for i in range(n)]
                 for r, y in prof]
        return self.loft(rings, mat, caps)

    def frame(self, x0, y0, x1, y1, w, z0, z1, mat, bars=(True, True, True, True)):
        """Four bars of width w inside the rectangle (x0, y0)-(x1, y1), from z0 to z1: bottom, top, left, right."""
        b, t, l, r = bars
        if b:
            self.box((x0, y0, z0), (x1, y0 + w, z1), mat)
        if t:
            self.box((x0, y1 - w, z0), (x1, y1, z1), mat)
        if l:
            self.box((x0, y0 + w * b, z0), (x0 + w, y1 - w * t, z1), mat)
        if r:
            self.box((x1 - w, y0 + w * b, z0), (x1, y1 - w * t, z1), mat)
        return self

    def tris(self):
        return sum(len(f) - 2 for f, _ in self.faces)


# ------------------------------------------------------------------ shared shapes
def reveal(P, x0, y0, x1, y1, d, mat, sill=True):
    """The four sides of an opening cut into the wall from z = 0 back to z = -d, facing into the opening."""
    P.face([(x0, y0, 0), (x0, y1, 0), (x0, y1, -d), (x0, y0, -d)], mat, (1, 0, 0))
    P.face([(x1, y0, 0), (x1, y1, 0), (x1, y1, -d), (x1, y0, -d)], mat, (-1, 0, 0))
    P.face([(x0, y1, 0), (x1, y1, 0), (x1, y1, -d), (x0, y1, -d)], mat, (0, -1, 0))
    if sill:
        P.face([(x0, y0, 0), (x1, y0, 0), (x1, y0, -d), (x0, y0, -d)], mat, (0, 1, 0))
    return P


def pane(P, x0, y0, x1, y1, z, mat='Glass'):
    return P.face([(x0, y0, z), (x1, y0, z), (x1, y1, z), (x0, y1, z)], mat, (0, 0, 1))


def bars(P, x0, y0, x1, y1, nx, ny, w, z0, z1, mat, rim=True):
    """A rectangle divided into nx x ny lights: rim (optional) and the bars between, w wide, from z0 to z1."""
    if rim:
        P.frame(x0, y0, x1, y1, w, z0, z1, mat)
    for i in range(1, nx):
        x = x0 + (x1 - x0) * i / nx
        P.box((x - w / 2, y0 + w * rim, z0), (x + w / 2, y1 - w * rim, z1), mat)
    for j in range(1, ny):
        y = y0 + (y1 - y0) * j / ny
        P.box((x0 + w * rim, y - w / 2, z0), (x1 - w * rim, y + w / 2, z1), mat)
    return P


def rail(P, pts, h, mat, post_every=1.2, r=0.02, top=0.025, balusters=0.0, panel=None, n=4):
    """A guard along a polyline of (x, z) at floor height y = pts[k][1]: a top rail at h, posts, a mid rail, and
    either balusters every `balusters` m or a glass / solid panel (panel = material) between the posts."""
    pts = [Vector(p) for p in pts]
    P.sweep([(p.x, p.y + h, p.z) for p in pts], top, mat, n)
    if panel is None:
        P.sweep([(p.x, p.y + 0.12, p.z) for p in pts], r * 0.8, mat, n)
    for a, b in zip(pts, pts[1:]):
        L = (b - a).length
        k = max(1, round(L / post_every))
        for i in range(k + (b is pts[-1])):
            q = a + (b - a) * (i / k)
            P.tube(q, q + Vector((0, h, 0)), r * 1.2, mat, n)
        if balusters:
            m = max(1, int(L / balusters))
            for i in range(1, m * k):
                if i % m == 0:
                    continue
                q = a + (b - a) * (i / (m * k))
                P.tube(q + Vector((0, 0.12, 0)), q + Vector((0, h, 0)), r * 0.55, mat, 4)
        if panel:
            d = (b - a).normalized()
            nrm = Vector((d.z, 0, -d.x))
            q0, q1 = a + d * 0.04, b - d * 0.04
            P.plate([q0 + Vector((0, 0.10, 0)), q1 + Vector((0, 0.10, 0)), q1 + Vector((0, h - 0.06, 0)),
                     q0 + Vector((0, h - 0.06, 0))], panel, tuple(nrm))
    return P


def arc(cx, cy, r, a0, a1, n):
    """Points on a circle in a plane: angles in degrees, n segments (n + 1 points)."""
    return [(cx + r * math.cos(math.radians(a0 + (a1 - a0) * i / n)), cy + r * math.sin(math.radians(a0 + (a1 - a0) * i / n)))
            for i in range(n + 1)]


def _uv(pts, mat):
    if mat == 'SignFace':
        n = _newell(pts).normalized()
        e1 = Vector((0, 1, 0)).cross(n)
        if e1.length < 1e-6:
            e1 = Vector((1, 0, 0))
        e1.normalize()
        e2 = n.cross(e1)
        a, b = [p.dot(e1) for p in pts], [p.dot(e2) for p in pts]
        return [((s - min(a)) / max(1e-6, max(a) - min(a)), (t - min(b)) / max(1e-6, max(b) - min(b))) for s, t in zip(a, b)]
    n = _newell(pts)
    k = max(range(3), key=lambda i: abs(n[i]))
    i, j = [(2, 1), (0, 2), (0, 1)][k]          # x-facing: (z, y); y-facing: (x, z); z-facing: (x, y)
    return [(p[i], p[j]) for p in pts]


def build(name, parts, props, smooth_deg=35):
    """One Blender object from the parts (kit frame -> Blender frame), its extras as custom properties."""
    mats = materials()
    names = []
    for _, m in parts.faces:
        assert m in MATERIALS, f'{name}: unknown material {m}'
        if m not in names:
            names.append(m)
    me = bpy.data.meshes.new(name)
    me.from_pydata([(v.x, -v.z, v.y) for v in parts.verts], [], [f for f, _ in parts.faces])
    for m in names:
        me.materials.append(mats[m])
    uvl = me.uv_layers.new(name='UVMap')
    for poly, (idx, m) in zip(me.polygons, parts.faces):
        poly.material_index = names.index(m)
        for li, t in zip(poly.loop_indices, _uv([parts.verts[i] for i in idx], m)):
            uvl.data[li].uv = t
    me.update()
    bm = bmesh.new()
    bm.from_mesh(me)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    bmesh.ops.dissolve_degenerate(bm, edges=bm.edges, dist=1e-6)
    bm.to_mesh(me)
    bm.free()
    for p in me.polygons:
        p.use_smooth = True
    me.set_sharp_from_angle(angle=math.radians(smooth_deg))
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    for k, v in props.items():
        ob[k] = v
    return ob


def tris(ob):
    return sum(len(p.vertices) - 2 for p in ob.data.polygons)


def _slide(v, fixed, n0, n1):
    """One coordinate under the stretch rule: v <= fixed[0] stays, v >= n0 - fixed[1] moves by n1 - n0, linear between."""
    lo, hi = fixed
    if v <= lo:
        return v
    if v >= n0 - hi:
        return v + n1 - n0
    return lo + (v - lo) * (n1 - lo - hi) / max(1e-6, n0 - lo - hi)


def stretch_x(x, ex, W):
    return _slide(x, ex['sx'], ex['W'], W) if W and ex.get('sx') else x


def stretch_y(y, ex, H):
    return _slide(y, ex['sy'], ex['H'], H) if H and ex.get('sy') else y


def stretch(ob, W, H, ex):
    """The stretch rule every bay and window piece states in its extras, applied to a copy of its mesh: a piece made
    at its nominal width W and height H (extras) grows to W x H by moving the vertices past the fixed margins
    (ex['sx'] = [left, right], ex['sy'] = [bottom, top]); the band between stretches. The engine does the same."""
    me = ob.data.copy()
    for vt in me.vertices:                        # Blender (x, -z, y): game x is x, game y is z
        vt.co.x, vt.co.z = stretch_x(vt.co.x, ex, W), stretch_y(vt.co.z, ex, H)
    return me
