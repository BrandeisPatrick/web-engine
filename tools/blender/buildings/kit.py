"""Geometry for the building facade kit, written in the KIT frame and turned into Blender's frame (x, -z, y) only
when a piece becomes an object (glTF export with +Y up turns it back).

The kit frame (metres): seen from the street facing the wall, x runs to the RIGHT along the wall, y up, z out of
the wall toward the street; the wall's face is the plane z = 0 (openings recess into -z, trim stands out in +z).
Free-standing pieces (the roof) use the same axes: they stand on y = 0, their front faces +z.

Parts(lod)              collects faces (points, material, sheet region) and makes one object of them; lod 'near',
                        'mid' or 'far'. At near every box is chamfered (P.bevel, 1 cm; never on a skipped side, which
                        sits against the wall), round members and turned shapes take more sides (P.seg)
  .face(pts, mat)       one polygon; `toward` fixes its winding, else the points' order does; uv: a sheet region
                        other than the material's (a card: 'Grille', 'Grate')
  .box(lo, hi, mat)     an axis-aligned box (skip: faces to leave out, of 'x-', 'x+', 'y-', 'y+', 'z-', 'z+'; bev:
                        the chamfer, default P.bevel at near and none below)
  .loft(rings, mat)     rings of points joined in order and capped, wound outward
  .ext_x(prof, x0, x1)  a (z, y) profile swept along x (trim runs, sills, rails)
  .ext_y(prof, y0, y1)  an (x, z) profile swept up y (posts, pilasters, mullions)
  .ext_z(prof, z0, z1)  an (x, y) profile swept out along z (arches, frames, sign boards)
  .tube(a, b, r, n)     a round member from a to b
  .lathe(prof, n, c)    a turned shape about the vertical through c = (x, z): prof is (radius, y) bottom up
  .frame(x0, y0, x1, y1, w, z0, z1)   a rectangular frame (four bars) in an opening
UVs (the kit's one texture sheet, sheet.py paints it; README "Materials and the sheet"): each material is a strip
of the sheet that spans its width (it repeats along u), 256 px a metre; a face is laid on its material's strip in
metres, up the face along v where the face fits the strip's height (weathering runs down), else its long side along
u, scaled down only where both sides exceed the strip's height. Cards ('Grille', 'Grate') are tiles fitted to the
face. Glass and Emissive sit on a white patch ('Flat'); SignFace is 0..1 over the face, read from the front, for the
engine to paint.
"""
import math

import bmesh
import bpy
from mathutils import Vector

# Materials by name, each a strip of the shared sheet. Plain Principled settings as the file carries them (base colour
# factor, roughness, metallic, emission strength): the sheet's colour is a neutral multiplier on the factor (the engine
# tints the factor), its normal and packed occlusion / roughness / metalness add the rest (kit.texture_materials).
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
    'Planting':     ((0.10, 0.19, 0.06), 0.90, 0.0, 0.0),   # leaves and greens: their own colour (no tint)
    'Citrus':       ((0.80, 0.36, 0.05), 0.60, 0.0, 0.0),   # a greengrocer's oranges and lemons
    'Fruit':        ((0.50, 0.06, 0.04), 0.55, 0.0, 0.0),   # its apples and tomatoes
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


def texture_materials(sheet):
    """For the pictures (after the export, which carries the plain factors): each material takes the sheet, its colour
    multiplied by the factor and the occlusion, the normal map, roughness and metalness from the packed map.
    sheet: {'diff', 'nor', 'arm'} -> path. Glass, Emissive and SignFace stay plain."""
    img = {}
    for k, p in sheet.items():
        img[k] = bpy.data.images.load(p, check_existing=True)
        if k != 'diff':
            img[k].colorspace_settings.name = 'Non-Color'
    for name, m in materials().items():
        if name in ('Glass', 'Emissive', 'SignFace'):
            continue
        nt, b = m.node_tree, m.node_tree.nodes['Principled BSDF']
        tex = {}
        for k in img:
            t = tex[k] = nt.nodes.new('ShaderNodeTexImage')
            t.image = img[k]
        mul = nt.nodes.new('ShaderNodeMix')
        mul.data_type, mul.blend_type = 'RGBA', 'MULTIPLY'
        mul.inputs['Factor'].default_value = 1.0
        mul.inputs['B'].default_value = b.inputs['Base Color'].default_value[:]
        nt.links.new(tex['diff'].outputs['Color'], mul.inputs['A'])
        sep = nt.nodes.new('ShaderNodeSeparateColor')
        nt.links.new(tex['arm'].outputs['Color'], sep.inputs['Color'])
        ao = nt.nodes.new('ShaderNodeMix')
        ao.data_type, ao.blend_type = 'RGBA', 'MULTIPLY'
        ao.inputs['Factor'].default_value = 1.0
        nt.links.new(mul.outputs['Result'], ao.inputs['A'])
        nt.links.new(sep.outputs['Red'], ao.inputs['B'])
        nt.links.new(ao.outputs['Result'], b.inputs['Base Color'])
        nt.links.new(sep.outputs['Green'], b.inputs['Roughness'])
        nt.links.new(sep.outputs['Blue'], b.inputs['Metallic'])
        nm = nt.nodes.new('ShaderNodeNormalMap')
        nt.links.new(tex['nor'].outputs['Color'], nm.inputs['Color'])
        nt.links.new(nm.outputs['Normal'], b.inputs['Normal'])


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
        self.lod, self.far, self.mid, self.near = lod, lod == 'far', lod != 'far', lod == 'near'
        self.bevel = 0.01 if self.near else 0.0
        self.run = False                     # a run module (trim by the metre): its faces take the 1 m band
        self.verts, self.faces = [], []      # faces: (vertex indices, material, sheet region or None)

    def seg(self, n):
        """Sides of a round member at this level: more at near (smooth-shaded from 10 up)."""
        return min(24, max(n + 2, round(n * 1.75))) if self.near else n

    def face(self, pts, mat, toward=None, uv=None):
        pts = [Vector(p) for p in pts]
        if toward is not None and _newell(pts).dot(Vector(toward)) < 0:
            pts.reverse()
        b = len(self.verts)
        self.verts += pts
        self.faces.append((tuple(range(b, b + len(pts))), mat, uv))
        return self

    def plate(self, pts, mat, toward, uv=None):
        """A face seen from both sides (thin sheet: canvas, glass rail, a sign seen from behind)."""
        self.face(pts, mat, toward, uv)
        return self.face(pts, mat, tuple(-c for c in toward), uv)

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
                self.faces.append(((a0 + i, a0 + j, a1 + j, a1 + i), mat, None))
        cm = cap_mat or mat
        if caps[0] and n > 2:
            self.faces.append((tuple(b + i for i in range(n - 1, -1, -1)), cm, None))
        if caps[1] and n > 2:
            k = (len(rings) - 1) * n
            self.faces.append((tuple(b + k + i for i in range(n)), cm, None))
        return self

    def box(self, lo, hi, mat, skip=(), bev=None, uv=None):
        (x0, y0, z0), (x1, y1, z1) = lo, hi
        x0, x1, y0, y1, z0, z1 = min(x0, x1), max(x0, x1), min(y0, y1), max(y0, y1), min(z0, z1), max(z0, z1)
        m = min(x1 - x0, y1 - y0, z1 - z0)
        b = min(self.bevel if bev is None and m >= 0.025 else (bev or 0.0), 0.2 * m)   # trim under 2.5 cm stays square
        if b >= 0.0015:
            return self._chamfer((x0, y0, z0), (x1, y1, z1), mat, skip, b, uv)
        F = {'x-': ([(x0, y0, z0), (x0, y0, z1), (x0, y1, z1), (x0, y1, z0)], (-1, 0, 0)),
             'x+': ([(x1, y0, z0), (x1, y1, z0), (x1, y1, z1), (x1, y0, z1)], (1, 0, 0)),
             'y-': ([(x0, y0, z0), (x1, y0, z0), (x1, y0, z1), (x0, y0, z1)], (0, -1, 0)),
             'y+': ([(x0, y1, z0), (x0, y1, z1), (x1, y1, z1), (x1, y1, z0)], (0, 1, 0)),
             'z-': ([(x0, y0, z0), (x0, y1, z0), (x1, y1, z0), (x1, y0, z0)], (0, 0, -1)),
             'z+': ([(x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1)], (0, 0, 1))}
        for k, (pts, n) in F.items():
            if k not in skip:
                self.face(pts, mat, n, uv)
        return self

    def _chamfer(self, lo, hi, mat, skip, b, uv):
        """A box with every edge chamfered by b, except where a side is skipped (that side stays square to sit flush)."""
        B = {(a, s): (0.0 if f'{"xyz"[a]}{"+" if s > 0 else "-"}' in skip else b) for a in range(3) for s in (-1, 1)}
        E = lambda a, s: hi[a] if s > 0 else lo[a]
        S = (-1, 1)

        def pt(c, a):          # corner c = (sx, sy, sz) on the face of axis a: pulled in along the other two axes
            return tuple(E(k, c[k]) - (c[k] * B[(k, c[k])] if k != a else 0) for k in range(3))
        on = lambda a, s: f'{"xyz"[a]}{"+" if s > 0 else "-"}' not in skip
        for a in range(3):                                         # the six faces
            o = [k for k in range(3) if k != a]
            for s in S:
                if on(a, s):
                    cs = []
                    for p, q in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
                        c = [0, 0, 0]
                        c[a], c[o[0]], c[o[1]] = s, p, q
                        cs.append(pt(tuple(c), a))
                    n = [0, 0, 0]
                    n[a] = s
                    self.face(cs, mat, n, uv)
        for a, c2 in ((0, 1), (0, 2), (1, 2)):                     # the twelve edges
            k = 3 - a - c2
            for sa in S:
                for sc in S:
                    if not (on(a, sa) and on(c2, sc)) or (B[(a, sa)] == 0 and B[(c2, sc)] == 0):
                        continue
                    pts = []
                    for t, ax in ((-1, a), (1, a), (1, c2), (-1, c2)):
                        c = [0, 0, 0]
                        c[a], c[c2], c[k] = sa, sc, t
                        pts.append(pt(tuple(c), ax))
                    n = [0, 0, 0]
                    n[a], n[c2] = sa, sc
                    self.face(pts, mat, n, uv)
        for c in ((x, y, z) for x in S for y in S for z in S):    # the eight corners
            if all(on(a, c[a]) for a in range(3)) and sum(B[(a, c[a])] > 0 for a in range(3)) >= 2:
                self.face([pt(c, 0), pt(c, 1), pt(c, 2)], mat, c, uv)
        return self

    def ext_x(self, prof, x0, x1, mat, caps=(True, True)):
        return self.loft([[(x0, y, z) for z, y in prof], [(x1, y, z) for z, y in prof]], mat, caps)

    def ext_y(self, prof, y0, y1, mat, caps=(True, True)):
        return self.loft([[(x, y0, z) for x, z in prof], [(x, y1, z) for x, z in prof]], mat, caps)

    def ext_z(self, prof, z0, z1, mat, caps=(True, True)):
        return self.loft([[(x, y, z0) for x, y in prof], [(x, y, z1) for x, y in prof]], mat, caps)

    def tube(self, a, b, r, mat, n=6, r1=None, caps=(True, True)):
        n = self.seg(n) if r >= 0.01 else n
        a, b = Vector(a), Vector(b)
        d = (b - a).normalized()
        u = d.cross(Vector((0, 1, 0)) if abs(d.y) < 0.9 else Vector((1, 0, 0))).normalized()
        v = d.cross(u)
        ring = lambda c, rr: [c + rr * (math.cos(t) * u + math.sin(t) * v) for t in (2 * math.pi * (i + 0.5) / n for i in range(n))]
        return self.loft([ring(a, r), ring(b, r if r1 is None else r1)], mat, caps)

    def sweep(self, pts, r, mat, n=6):
        """A bent round member through points (handrails, pipes with bends, goosenecks)."""
        n = self.seg(n) if r >= 0.01 else n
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
        n = self.seg(n)
        rings = [[(c[0] + r * math.cos(2 * math.pi * i / n), y, c[1] + r * math.sin(2 * math.pi * i / n)) for i in range(n)]
                 for r, y in prof]
        return self.loft(rings, mat, caps)

    def frame(self, x0, y0, x1, y1, w, z0, z1, mat, bars=(True, True, True, True), skip=()):
        """Four bars of width w inside the rectangle (x0, y0)-(x1, y1), from z0 to z1: bottom, top, left, right."""
        b, t, l, r = bars
        if b:
            self.box((x0, y0, z0), (x1, y0 + w, z1), mat, skip)
        if t:
            self.box((x0, y1 - w, z0), (x1, y1, z1), mat, skip)
        if l:
            self.box((x0, y0 + w * b, z0), (x0 + w, y1 - w * t, z1), mat, skip)
        if r:
            self.box((x1 - w, y0 + w * b, z0), (x1, y1 - w * t, z1), mat, skip)
        return self

    def turn(self, first, x0, z0, ux, uz):
        """Move what was added since vertex `first` from a wall's own frame (x along it, z out of it) to a wall that
        starts at (x0, z0) and runs along the unit vector (ux, uz): a splayed side of a bay is built flat, then turned."""
        for v in self.verts[first:]:
            x, z = v.x, v.z
            v.x, v.z = x0 + ux * x - uz * z, z0 + uz * x + ux * z
        return self

    def tris(self):
        return sum(len(f[0]) - 2 for f in self.faces)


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
        if balusters:                       # near: every picket, round; mid: every third, a 3 cm square bar (no flicker)
            m = max(1, round(L / k / balusters))                       # pickets a bay between posts
            for i in range(1, m * k):
                if i % m == 0 or (not P.near and i % 3):
                    continue
                q = a + (b - a) * (i / (m * k))
                if P.near:
                    P.tube(q + Vector((0, 0.12, 0)), q + Vector((0, h, 0)), max(0.007, r * 0.55), mat, 6)
                else:
                    P.box(q + Vector((-0.015, 0.12, -0.015)), q + Vector((0.015, h, 0.015)), mat, skip=('y-', 'y+'))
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


# ------------------------------------------------------------------ the sheet's regions and the UVs on them
SHEET, GUTTER, PX_M = 2048, 8, 256          # sheet size, gutter between regions (px), texel density (px a metre)


class Region:
    """A rectangle of the sheet (px, y from the top); um, vm: the metres it stands for. A strip spans the sheet's
    width and repeats along u (the sampler wraps), so a face may run any length along it."""

    def __init__(self, x, y, w, h):
        self.px, self.um, self.vm, self.strip = (x, y, w, h), w / PX_M, h / PX_M, w == SHEET
        self.u0, self.du, self.v0, self.dv = x / SHEET, w / SHEET, 1 - (y + h) / SHEET, h / SHEET


def _layout():
    R, y = {}, GUTTER
    for name, h in (('Stone', 384), ('Concrete', 320), ('BrickTrim', 192), ('Timber', 256), ('PaintedMetal', 256),
                    ('DarkMetal', 128), ('Aluminium', 128), ('Canvas', 192)):
        R[name] = Region(0, y, SHEET, h)
        y += h + GUTTER
    x = GUTTER
    for name, w, h in (('Grille', 112, 112), ('Grate', 112, 112), ('Flat', 64, 64)):
        R[name] = Region(x, y, w, h)
        x += w + GUTTER
    return R


REGIONS = _layout()
RUN_BAND, RUN_MATS = 0.5, ('Stone', 'Concrete', 'PaintedMetal')   # the strips' bottom half metre repeats every metre
REGION_OF = {m: m for m in REGIONS}
REGION_OF.update(Glass='Flat', Emissive='Flat', Planting='Canvas', Citrus='Flat', Fruit='Flat')


def _hash(*v):
    h = math.sin(sum(c * k for c, k in zip(v, (12.9898, 78.233, 37.719, 4.581)))) * 43758.5453
    return h - math.floor(h)


def _uv(pts, mat, reg=None, run=False):
    n = _newell(pts).normalized() if _newell(pts).length > 1e-12 else Vector((0, 0, 1))
    if mat == 'SignFace':
        e1 = Vector((0, 1, 0)).cross(n)
        if e1.length < 1e-6:
            e1 = Vector((1, 0, 0))
        e1.normalize()
        e2 = n.cross(e1)
        a, b = [p.dot(e1) for p in pts], [p.dot(e2) for p in pts]
        return [((s - min(a)) / max(1e-6, max(a) - min(a)), (t - min(b)) / max(1e-6, max(b) - min(b))) for s, t in zip(a, b)]
    R = REGIONS[reg or REGION_OF[mat]]
    if abs(n.y) > 0.7:                                  # a top or underside: its axes are x and z
        e1, e2 = Vector((1, 0, 0)), Vector((0, 0, 1))
    else:                                               # a wall-like face: along it and up it
        e1 = Vector((0, 1, 0)).cross(n).normalized()
        e2 = n.cross(e1).normalized()
    a, b = [p.dot(e1) for p in pts], [p.dot(e2) for p in pts]
    A, B = max(a) - min(a), max(b) - min(b)
    if R.strip and (run or mat == 'Canvas') and abs(n.x) < 0.7:
        # metres along x exactly: a run module's ends meet its neighbour's in the 1 m band (no seam at the joints);
        # Canvas: u x 8 is metres across the awning (the engine stripes it as its own awnings, every 0.42 m)
        band = RUN_BAND if run and mat in RUN_MATS else R.vm
        sv = min(1.0, band / max(B, 1e-6))
        vo = (band - B * sv) * _hash(*(sum(pts, Vector()) / len(pts)))
        return [(R.u0 + R.du * p.x / R.um, R.v0 + R.dv * ((v - min(b)) * sv + vo) / R.vm) for p, v in zip(pts, b)]
    if R is REGIONS['Flat']:
        return [(R.u0 + R.du / 2, R.v0 + R.dv / 2)] * len(pts)
    if not R.strip:                                     # a card: the tile fitted to the face
        return [(R.u0 + R.du * (0.02 + 0.96 * (s - min(a)) / max(A, 1e-6)), R.v0 + R.dv * (0.02 + 0.96 * (t - min(b)) / max(B, 1e-6)))
                for s, t in zip(a, b)]
    if B > R.vm and A <= R.vm or (abs(n.y) > 0.7 and B > A):   # the long side along u
        a, b, A, B = b, a, B, A
    s = min(1.0, R.vm / max(B, 1e-6))
    c = sum(pts, Vector()) / len(pts)
    vo = (R.vm - B * s) * _hash(c.x, c.y, c.z)          # where the face sits across the strip
    return [(R.u0 + R.du * (u * s) / R.um, R.v0 + R.dv * ((v - min(b)) * s + vo) / R.vm) for u, v in zip(a, b)]


def build(name, parts, props, smooth_deg=40):
    """One Blender object from the parts (kit frame -> Blender frame), its extras as custom properties. Edges sharper
    than smooth_deg stay hard: a chamfer's two edges (45 degrees), not a tube of ten sides or more."""
    mats = materials()
    names = []
    for _, m, _ in parts.faces:
        assert m in MATERIALS, f'{name}: unknown material {m}'
        if m not in names:
            names.append(m)
    me = bpy.data.meshes.new(name)
    me.from_pydata([(v.x, -v.z, v.y) for v in parts.verts], [], [f for f, _, _ in parts.faces])
    for m in names:
        me.materials.append(mats[m])
    uvl = me.uv_layers.new(name='UVMap')
    for poly, (idx, m, reg) in zip(me.polygons, parts.faces):
        poly.material_index = names.index(m)
        for li, t in zip(poly.loop_indices, _uv([parts.verts[i] for i in idx], m, reg, parts.run)):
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
