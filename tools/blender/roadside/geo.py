"""Geometry for the roadside kit, written in the GAME frame (metres, x right, y up, z towards the viewer; the
engine's heading 0 faces -Z) and turned into Blender's frame (x, -z, y) only when a piece becomes an object.

REGIONS             the kit's one texture sheet (sheet.py paints it): every surface name is a rectangle of it
Parts(lod)          collects faces with a surface and UVs, then build() makes one object of them
  .loft(rings)      rings of points joined in order, capped; the winding is fixed from the rings' direction
  .tube(a, b, r)    a round (n-sided) member from a to b, optionally tapered (r1)
  .sweep(points, r) a round member bent through points (mitred, one skin)
  .box(lo, hi)      an axis-aligned box
  .prism(profile, z0, z1)    an x-y profile extruded along z (z0 the +z end)
  .prism_y(profile, y0, y1)  an x-z profile extruded upwards, optionally with a chamfered top
  .grid(rows)       a sheet of quads through rows of points, UVs given per point
  .lathe(profile)   a turned shape about a vertical axis
  .face(points)     one polygon; .plate(points) the same seen from both sides
  .shade(start, tone)  vertex colours for the faces added since `start`, their normals straight down (a deck's shade)
  .bolt(p, d, r, h) a hex head or nut standing on p along d

UVs. Every face lands in the rectangle of its surface. A loft's `uv` says how:
  'facet'  each side face on its own, its long side along the sheet's u (strips that span the sheet repeat in u)
  'wrap'   round members: once round the member is once up the strip (the strips repeat in v inside themselves)
  'hoop'   wide drums: round the drum along u (a whole number of repeats), the height fills the strip
  a function point -> (u, v): planar() and Region.at() make them
Detail is denser than the strip's nominal scale only where a face is larger than the strip; then it is fitted.
"""
import math

import bmesh
import bpy
from mathutils import Vector

S = 1024            # the sheet's reference size: regions are in these pixels, y from the top
GUTTER = 6


class Region:
    """A rectangle of the sheet. um, vm: the metres its width and height stand for at the nominal scale."""

    def __init__(self, x, y, w, h, um, vm=None, mat='Roadside', periodic=False, pad=GUTTER // 2):
        self.px = (x, y, w, h)
        self.pad = pad                              # its own picture runs on this far round it (pixels)
        self.um, self.vm = um, vm or um * h / w
        self.u0, self.du = x / S, w / S
        self.v0, self.dv = 1 - (y + h) / S, h / S
        self.tile = w == S
        self.periodic = periodic                    # repeats in v inside itself (plain strips)
        self.mat = mat

    def at(self, um, vm):
        """Metres along and up the region -> uv."""
        return (self.u0 + self.du * um / self.um, self.v0 + self.dv * vm / self.vm)

    def patch(self, A, B, key, mode='facet'):
        """f(a, b) -> uv for a patch A metres along by B across."""
        A, B, um, vm = max(A, 1e-9), max(B, 1e-9), self.um, self.vm
        uo = vo = 0.0
        if mode == 'fit':
            swap, su, sv = False, um / A, vm / B
        elif mode == 'hoop':
            swap, su, sv = True, (max(1, round(B / um)) if self.tile else 1) * um / B, vm / A
        else:
            swap = mode == 'facet' and B > A and self.tile
            L, W = (B, A) if swap else (A, B)
            sv = vm / W if (mode == 'wrap' or W > vm) else 1.0
            su = sv if (self.tile or L * sv <= um) else um / L
            vo = (vm - W * sv) * _hash(key)
            uo = um * _hash(key + 7919) if self.tile else (um - L * su) * _hash(key + 7919)

        def f(a, b):
            l, w = (b, a) if swap else (a, b)
            return (self.u0 + self.du * (uo + l * su) / um, self.v0 + self.dv * (vo + w * sv) / vm)
        return f


def _layout():
    """The sheet: strips that span it (they repeat along u), then one row of tiles. Neighbours are alike in colour,
    the thin strips most of all, because far away (small mip levels) each takes in some of the next."""
    R, y = {}, GUTTER // 2
    for name, h, um, vm, per in (
            ('Barrier', 206, 3.0, 1.024, False),        # the safety shape's side, ground to top, and its top
            ('Concrete', 64, 3.0, None, True),
            ('Wall', 120, 5.79, 1.22, False),           # one precast noise wall panel between two posts
            ('Rail', 100, 1.905, None, False),          # the W beam developed, one module long
            ('Post', 20, 2.032, 0.064, False),          # one face of a perforated square post
            ('SignBack', 32, 6.1, 0.305, False),        # one aluminium extrusion of a sign panel
            ('Galvanized', 72, 3.0, None, True),
            ('Wood', 48, 3.0, None, True),
            ('Barrel', 96, 2.859, 0.86, False)):        # round the sand barrel, ground to rim
        R[name] = Region(0, y, S, h, um, vm, periodic=per)
        y += h + GUTTER
    x = GUTTER // 2
    for name, w, um, vm in (('Manhole', 192, 0.76, 0.76), ('Grate', 128, 0.61, 0.91), ('Cabinet', 152, 1.12, 1.42),
                            ('Hazard', 104, 0.37, 0.69)):
        R[name] = Region(x, y, w, 192, um, vm)
        x += w + GUTTER
    for name, w, um in (('SteelDark', 96, 0.3), ('Plastic', 64, 0.2), ('PaintYellow', 64, 0.2)):
        R[name] = Region(x, y, w, 192, um, periodic=True)
        x += w + GUTTER
    for name in ('Reflector', 'ReflectorAmber'):    # small plates seen from far: a wide margin of their own colour
        R[name] = Region(x + 18, y + 18, 48, 156, 0.1, mat='Reflector', periodic=True, pad=18)
        x += 84 + GUTTER
    R['SignFace'] = Region(0, 0, S, S, 1.0, mat='SignFace')         # the engine paints it: uv 0..1 over the face
    R['Lamp'] = Region(0, 0, S, S, 1.0, mat='Lamp')                 # the luminaire's lens: lit at night
    return R


REGIONS = _layout()


def _hash(k):
    return ((k * 2654435761) % 4294967296) / 4294967296


def planar(region, origin, e1, e2, w=None, h=None):
    """point -> uv: the rectangle origin + e1 * w, + e2 * h laid over the region (w, h default to its metres)."""
    R, o, e1, e2 = REGIONS[region], Vector(origin), Vector(e1), Vector(e2)
    w, h = w or R.um, h or R.vm
    return lambda p: (R.u0 + R.du * (Vector(p) - o).dot(e1) / w, R.v0 + R.dv * (Vector(p) - o).dot(e2) / h)


def _newell(ring):
    n = Vector((0, 0, 0))
    for i, p in enumerate(ring):
        q = ring[(i + 1) % len(ring)]
        n += Vector(((p.y - q.y) * (p.z + q.z), (p.z - q.z) * (p.x + q.x), (p.x - q.x) * (p.y + q.y)))
    return n


def _centroid(ring):
    return sum(ring, Vector()) / len(ring)


def inset(poly, d):
    """A convex 2D polygon moved inward by d (either winding)."""
    n = len(poly)
    area = sum(poly[i][0] * poly[(i + 1) % n][1] - poly[(i + 1) % n][0] * poly[i][1] for i in range(n))
    s, out = (1 if area > 0 else -1), []
    for i in range(n):
        p, a, b = Vector(poly[i]), Vector(poly[i - 1]), Vector(poly[(i + 1) % n])
        e0, e1 = (p - a).normalized(), (b - p).normalized()
        n0, n1 = Vector((-e0.y, e0.x)) * s, Vector((-e1.y, e1.x)) * s
        m = (n0 + n1).normalized()
        out.append(tuple(p + m * (d / max(0.2, m.dot(n0)))))
    return out


class Parts:
    def __init__(self, lod='hero'):
        self.lod, self.hero, self.far = lod, lod == 'hero', lod == 'far'
        self.verts = []
        self.faces = []     # (vertex indices, surface, uvs, smooth angle or None)
        self.cols = {}      # face index -> a colour per corner (shade())
        self.down = set()   # the faces whose normals point straight down (shade())
        self._k = 0

    def _key(self):
        self._k += 1
        return self._k

    def _flat_uv(self, pts, mat, uv):
        if callable(uv):
            return [uv(p) for p in pts]
        if uv == 'unit':                             # 0..1 over the bounding box, read from +z (the sign faces)
            xs, ys = [p.x for p in pts], [p.y for p in pts]
            return [((p.x - min(xs)) / (max(xs) - min(xs)), (p.y - min(ys)) / (max(ys) - min(ys))) for p in pts]
        n = _newell(pts).normalized()
        ax = min((Vector(a) for a in ((1, 0, 0), (0, 0, 1), (0, 1, 0))), key=lambda a: abs(a.dot(n)))
        e1 = (ax - n * ax.dot(n)).normalized()
        e2 = n.cross(e1)
        a, b = [p.dot(e1) for p in pts], [p.dot(e2) for p in pts]
        f = REGIONS[mat].patch(max(a) - min(a), max(b) - min(b), self._key(), uv or 'facet')
        return [f(s - min(a), t - min(b)) for s, t in zip(a, b)]

    def face(self, points, mat, uv=None, toward=None, smooth=None):
        """One polygon; `toward` is a direction its front must face (else the points' order decides)."""
        pts = [Vector(p) for p in points]
        if toward and _newell(pts).dot(Vector(toward)) < 0:
            pts.reverse()
        base = len(self.verts)
        self.verts += pts
        self.faces.append((tuple(range(base, base + len(pts))), mat, self._flat_uv(pts, mat, uv), smooth))
        return self

    def shade(self, start, tone, down=True):
        """Vertex colours for the faces from index `start` on: tone(point) -> (r, g, b), multiplied into the texture.
        down: their normals straight down too, so the engine lights them as it lights a deck's underside (no sun, the
        ground's bounce) whichever way they face: what stands under a deck is in its shade."""
        for i in range(start, len(self.faces)):
            self.cols[i] = [tone(self.verts[k]) for k in self.faces[i][0]]
            if down:
                self.down.add(i)
        return self

    def plate(self, points, mat, uv=None, back=None, back_uv=None):
        self.face(points, mat, uv)
        return self.face(list(reversed(points)), back or mat, back_uv if back else uv)

    def grid(self, rows, mat, uvs, toward, skip=(), smooth=None):
        """Quads through rows of points, facing `toward`; uvs is a function point -> uv or rows of uv; skip
        holds the (row, column) cells to leave open."""
        rows = [[Vector(p) for p in r] for r in rows]
        if callable(uvs):
            uvs = [[uvs(p) for p in r] for r in rows]
        n, base = len(rows[0]), len(self.verts)
        for r in rows:
            self.verts += r
        cells = [[(k, i), (k, i + 1), (k + 1, i + 1), (k + 1, i)] for k in range(len(rows) - 1) for i in range(n - 1)]
        total = sum((_newell([rows[a][b] for a, b in q]) for q in cells), Vector())
        for q in cells:
            if q[0] in skip:
                continue
            if total.dot(Vector(toward)) < 0:
                q = q[::-1]
            self.faces.append((tuple(base + a * n + b for a, b in q), mat, [uvs[a][b] for a, b in q], smooth))
        return self

    def lathe(self, profile, mat, n, c=(0.0, 0.0), caps=(False, True), uv='hoop', **kw):
        """A turned shape about the vertical through c = (x, z): profile is (radius, height) from the bottom up."""
        rings = [[(c[0] + a, y, c[1] + b) for a, b in regular(n, r)] for r, y in profile]
        return self.loft(rings, mat, caps, uv=uv, smooth=75, **kw)

    def loft(self, rings, mat, caps=(True, True), cap_mats=None, uv='facet', cap_uv=None, smooth=None):
        rings = [[Vector(p) for p in r] for r in rings]
        d = _centroid(rings[-1]) - _centroid(rings[0])
        if _newell(rings[0]).dot(d) < 0:            # make every ring counter-clockwise about the loft direction
            rings = [list(reversed(r)) for r in rings]
        n, base, R = len(rings[0]), len(self.verts), REGIONS[mat]
        for r in rings:
            self.verts += r
        along = [0.0]
        for a, b in zip(rings, rings[1:]):
            along.append(along[-1] + (_centroid(b) - _centroid(a)).length)
        edge = [max((r[(i + 1) % n] - r[i]).length for r in rings) for i in range(n)]
        per = [sum(edge[:i]) for i in range(n + 1)]
        if callable(uv):
            f = lambda k, i, c: uv(rings[k][(i + c) % n])
        elif uv == 'facet':
            fs = [R.patch(along[-1], edge[i], self._key()) for i in range(n)]
            f = lambda k, i, c: fs[i](along[k], edge[i] * c)
        else:
            g = R.patch(along[-1], per[-1], self._key(), uv)
            f = lambda k, i, c: g(along[k], per[i + c])
        for k in range(len(rings) - 1):
            a, b = base + k * n, base + (k + 1) * n
            for i in range(n):
                j = (i + 1) % n
                self.faces.append(((a + i, a + j, b + j, b + i), mat,
                                   [f(k, i, 0), f(k, i, 1), f(k + 1, i, 1), f(k + 1, i, 0)], smooth))
        cm = cap_mats or (mat, mat)
        cu = cap_uv if isinstance(cap_uv, tuple) else (cap_uv, cap_uv)
        ends = ((0, list(range(n - 1, -1, -1))), (len(rings) - 1, list(range(n))))
        for (k, order), cap, m, u in zip(ends, caps, cm, cu):
            if cap:
                idx = tuple(base + k * n + i for i in order)
                self.faces.append((idx, m, self._flat_uv([self.verts[i] for i in idx], m, u), None))
        return self

    def tube(self, a, b, r, mat, n=8, r1=None, caps=(True, True), phase=0.0, uv='wrap', smooth=75, **kw):
        a, b = Vector(a), Vector(b)
        d = (b - a).normalized()
        u = d.cross(Vector((0, 0, 1)) if abs(d.z) < 0.9 else Vector((1, 0, 0))).normalized()
        v = d.cross(u)
        ring = lambda c, rr: [c + rr * (math.cos(t) * u + math.sin(t) * v)
                              for t in (phase + 2 * math.pi * i / n for i in range(n))]
        return self.loft([ring(a, r), ring(b, r if r1 is None else r1)], mat, caps, uv=uv, smooth=smooth, **kw)

    def sweep(self, points, r, mat, n=8, caps=(True, True)):
        """A bent round member: rings on the bisecting planes, so the skin is continuous."""
        pts = [Vector(p) for p in points]
        seg = [(b - a).normalized() for a, b in zip(pts, pts[1:])]
        tang = [seg[0]] + [(a + b).normalized() for a, b in zip(seg, seg[1:])] + [seg[-1]]
        u = tang[0].cross(Vector((0, 0, 1)) if abs(tang[0].z) < 0.9 else Vector((1, 0, 0))).normalized()
        rings = []
        for p, t in zip(pts, tang):
            u = (u - t * u.dot(t)).normalized()
            v = t.cross(u)
            k = 1 / max(0.5, t.dot(seg[min(len(rings), len(seg) - 1)]))          # mitre: keep the member's width
            rings.append([p + r * k * (math.cos(a) * u + math.sin(a) * v)
                          for a in (2 * math.pi * i / n for i in range(n))])
        return self.loft(rings, mat, caps, uv='wrap', smooth=75)

    def bolt(self, p, d, r, h, mat='Galvanized', n=6, top=0.75):
        p, d = Vector(p), Vector(d).normalized()
        return self.tube(p, p + d * h, r, mat, n, r1=r * top, caps=(False, True), uv='facet', smooth=35)

    def box(self, lo, hi, mat, caps=(True, True), cap_mats=None, **kw):
        (x0, y0, z0), (x1, y1, z1) = lo, hi
        rect = [(x0, z0), (x1, z0), (x1, z1), (x0, z1)]
        return self.prism_y(rect, y0, y1, mat, caps, cap_mats, **kw)

    def prism(self, profile, z0, z1, mat, caps=(True, True), cap_mats=None, **kw):
        return self.loft([[(x, y, z0) for x, y in profile], [(x, y, z1) for x, y in profile]], mat, caps, cap_mats,
                         **kw)

    def prism_y(self, profile, y0, y1, mat, caps=(True, True), cap_mats=None, chamfer=0.0, **kw):
        rings = [[(x, y0, z) for x, z in profile], [(x, y1 - chamfer, z) for x, z in profile]]
        if chamfer:
            rings.append([(x, y1, z) for x, z in inset(profile, chamfer)])
        return self.loft(rings, mat, caps, cap_mats, **kw)


def i_section(depth, width, flange, web):
    """An I (H) section in its own 2D frame: flanges across the first axis at +-depth/2, the web along it."""
    d, w, f, t = depth / 2, width / 2, flange, web / 2
    return [(-d, -w), (-d + f, -w), (-d + f, -t), (d - f, -t), (d - f, -w), (d, -w),
            (d, w), (d - f, w), (d - f, t), (-d + f, t), (-d + f, w), (-d, w)]


def regular(n, r, cx=0.0, cy=0.0, phase=0.0):
    return [(cx + r * math.cos(phase + 2 * math.pi * i / n), cy + r * math.sin(phase + 2 * math.pi * i / n))
            for i in range(n)]


def rounded(w, h, r, cx=0.0, cy=0.0, n=3):
    """A rectangle with rounded corners, counter-clockwise from the lower right corner."""
    out = []
    for k, (sx, sy) in enumerate(((1, -1), (1, 1), (-1, 1), (-1, -1))):
        for i in range(n + 1):
            a = math.pi / 2 * (k - 1 + i / n)
            out.append((cx + sx * (w / 2 - r) + r * math.cos(a), cy + sy * (h / 2 - r) + r * math.sin(a)))
    return out


# ---------------------------------------------------------------- materials
MATERIALS = ('Roadside', 'Reflector', 'SignFace', 'Lamp')        # the only four in the files
SIGN_FACE = dict(color=(0.86, 0.86, 0.84), rough=0.35)
LAMP = dict(color=(0.95, 0.92, 0.85), rough=0.2, emit=2.0)
REFLECTOR = dict(rough=0.2, emit=0.6)                            # colour and glow from the sheet


def materials(sheet=None):
    """The kit's four materials (made once). sheet: {'diff', 'nor', 'arm'} -> image path, from sheet.paint()."""
    out = {m: bpy.data.materials.get(m) for m in MATERIALS}
    if all(out.values()):
        return out
    img = {}
    for k, path in (sheet or {}).items():
        img[k] = bpy.data.images.load(path)
        if k != 'diff':
            img[k].colorspace_settings.name = 'Non-Color'
    for name in MATERIALS:
        m = out[name] = bpy.data.materials.new(name)
        m.use_backface_culling = True                # the engine draws front faces only: a wrong winding must show
        nt = m.node_tree
        b = nt.nodes['Principled BSDF']
        tex = lambda k: _image_node(nt, img[k])
        if name == 'Roadside' and img:
            nt.links.new(tex('diff').outputs['Color'], b.inputs['Base Color'])
            sep = nt.nodes.new('ShaderNodeSeparateColor')
            nt.links.new(tex('arm').outputs['Color'], sep.inputs['Color'])
            nt.links.new(sep.outputs['Green'], b.inputs['Roughness'])
            nt.links.new(sep.outputs['Blue'], b.inputs['Metallic'])
            nm = nt.nodes.new('ShaderNodeNormalMap')
            nt.links.new(tex('nor').outputs['Color'], nm.inputs['Color'])
            nt.links.new(nm.outputs['Normal'], b.inputs['Normal'])
        elif name == 'Reflector' and img:
            t = tex('diff')
            nt.links.new(t.outputs['Color'], b.inputs['Base Color'])
            nt.links.new(t.outputs['Color'], b.inputs['Emission Color'])
            b.inputs['Emission Strength'].default_value = REFLECTOR['emit']
            b.inputs['Roughness'].default_value = REFLECTOR['rough']
        else:
            s = LAMP if name == 'Lamp' else SIGN_FACE
            b.inputs['Base Color'].default_value = (*s['color'], 1)
            b.inputs['Roughness'].default_value = s['rough']
            if 'emit' in s:
                b.inputs['Emission Color'].default_value = (*s['color'], 1)
                b.inputs['Emission Strength'].default_value = s['emit']
    return out


def _image_node(nt, image):
    n = nt.nodes.new('ShaderNodeTexImage')
    n.image = image
    return n


def build(name, parts, props, smooth_deg=50):
    """One Blender object from the parts (game frame -> Blender frame), with its custom properties. A surface whose
    material is not one of the kit's four (the wall kit's) uses the Blender material of that name."""
    materials()
    mats = bpy.data.materials
    names = []
    for _, s, _, _ in parts.faces:
        if REGIONS[s].mat not in names:
            names.append(REGIONS[s].mat)
    me = bpy.data.meshes.new(name)
    me.from_pydata([(v.x, -v.z, v.y) for v in parts.verts], [], [f[0] for f in parts.faces])
    for m in names:
        me.materials.append(mats[m])
    uvl = me.uv_layers.new(name='UVMap')
    for poly, (_, s, uv, _) in zip(me.polygons, parts.faces):
        poly.material_index = names.index(REGIONS[s].mat)
        for li, t in zip(poly.loop_indices, uv):
            uvl.data[li].uv = t
    if parts.cols:
        col = me.color_attributes.new('Color', 'FLOAT_COLOR', 'CORNER')
        for i, poly in enumerate(me.polygons):
            for li, c in zip(poly.loop_indices, parts.cols.get(i) or [(1, 1, 1)] * poly.loop_total):
                col.data[li].color = (*c, 1)
    me.update()
    bm = bmesh.new()
    bm.from_mesh(me)
    lim = bm.faces.layers.float.new('lim')
    for f, (_, _, _, sm) in zip(bm.faces, parts.faces):
        f[lim] = math.radians(sm or smooth_deg)
        f.smooth = True
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-6)
    bmesh.ops.dissolve_degenerate(bm, edges=bm.edges, dist=1e-6)
    for e in bm.edges:
        if len(e.link_faces) != 2 or e.calc_face_angle(0.0) > min(f[lim] for f in e.link_faces):
            e.smooth = False
    bm.faces.layers.float.remove(lim)
    bm.to_mesh(me)
    bm.free()
    if parts.down:
        assert len(me.polygons) == len(parts.faces), f'{name}: a face was dissolved'
        me.normals_split_custom_set([(0, 0, -1) if i in parts.down else (0, 0, 0)        # (0, 0, 0): as computed
                                     for i, poly in enumerate(me.polygons) for _ in poly.loop_indices])
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    for k, v in props.items():
        ob[k] = v
    return ob
