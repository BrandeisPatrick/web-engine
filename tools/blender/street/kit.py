"""The street kit's shared parts: materials, the piece registry and a few shape helpers on top of the roadside kit's
`geo.Parts` (tools/blender/roadside/geo.py: loft, lathe, tube, sweep, box, prism, grid, face, plate, shade).

Frame: the GAME frame (metres, x right, y up, z towards the viewer); geo.build turns it into Blender's. A piece's
front faces -Z, as in src/world/Furniture.js.

Materials. Plain Principled materials by name, one per family of surface, so a shared texture sheet can later
replace each with a region of one sheet (the detail pass). Their base colour factor is white: the colour is in the
vertex colours (COLOR_0, linear), the material's default colour unless a builder tints the faces (tint()), as the
engine's procedural furniture is coloured today. `Street Paint` and `Street Plastic` faces are the ones the engine may
recolour per instance (hydrant bonnets, bins, news boxes, chair frames).

Levels. Builders take a Parts whose `lod` is 'near' (P.near), 'mid' or 'far' (P.far). seg() gives round members more
sides at near; cbox() chamfers a box's edges (near and mid), so it catches the light along them.

UVs. Only two kinds of surface use them: SignFace (0..1 over the face, the engine paints it) and Street Wire (one
unit is one 70.7 mm diamond of chain link, for a repeating alpha picture). Every other face gets uv (0, 0): the kit has
no texture sheet (README "Materials"), and a constant UV splits no vertex.
"""
import math
import os
import sys

import bpy
from mathutils import Euler, Vector

HERE = os.path.dirname(os.path.abspath(__file__))
for p in (os.path.join(HERE, '..', 'roadside'), os.path.join(HERE, '..')):
    if p not in sys.path:
        sys.path.insert(0, p)
from geo import Parts, Region, REGIONS, S, inset, regular, rounded  # noqa: E402,F401

# name: (default colour (linear), roughness, metallic, extras)
MATERIALS = {
    'Street Paint': ((0.05, 0.06, 0.06), 0.45, 0.3, {}),        # painted steel and cast parts
    'Street Galv': ((0.50, 0.51, 0.52), 0.42, 0.85, {}),        # galvanised or bare steel, aluminium
    'Street Iron': ((0.03, 0.032, 0.03), 0.5, 0.6, {}),         # cast and wrought iron, black
    'Street Concrete': ((0.46, 0.45, 0.42), 0.92, 0.0, {}),
    'Street Masonry': ((0.36, 0.16, 0.10), 0.88, 0.0, {}),      # brick and stone (tinted per piece)
    'Street Timber': ((0.30, 0.20, 0.11), 0.8, 0.0, {}),
    'Street Glass': ((0.55, 0.66, 0.70), 0.06, 0.1, {'alpha': 0.3}),
    'Street Plastic': ((0.10, 0.10, 0.10), 0.55, 0.0, {}),
    'Street Rubber': ((0.025, 0.025, 0.025), 0.9, 0.0, {}),
    'Street Wire': ((0.50, 0.52, 0.53), 0.45, 0.8, {'alpha': 0.45}),   # chain-link and mesh: an alpha card later
    'Street Foliage': ((0.10, 0.22, 0.06), 0.9, 0.0, {}),
    'Street Lens': ((1.0, 0.86, 0.66), 0.2, 0.0, {'emit': 2.0}),       # lamp lenses, screens: lit at night
}
SIGN = 'SignFace'                     # geo's: a blank plate, uv 0..1 over the face read from +Z, painted by the engine
REGIONS.update({m: Region(0, 0, S, S, 1.0, mat=m, periodic=True) for m in MATERIALS})

# a few named tints (linear)
YELLOW, ORANGE, RED, WHITE = (0.75, 0.52, 0.02), (0.85, 0.22, 0.02), (0.45, 0.03, 0.03), (0.78, 0.78, 0.76)
GREEN, DGREEN, GREY, DGREY = (0.05, 0.16, 0.07), (0.02, 0.05, 0.03), (0.3, 0.31, 0.32), (0.08, 0.085, 0.09)
BRONZE, BRASS, CREAM, BLACK = (0.06, 0.05, 0.03), (0.45, 0.32, 0.08), (0.7, 0.62, 0.45), (0.02, 0.02, 0.02)
UP = (0, 1, 0)

PIECES = []                           # every piece, in registration order (dicts, see piece())


def piece(name, family, budget, near, replaces='new', place='sidewalk top', kind='free', **meta):
    """Registers a builder. budget: (mid, far) triangle caps (far 0: no far node); near: the triangle target of the
    detail pass. kind: 'free' (stands on y = 0), 'module' (stands on y = 0, repeats along +X from 0 to meta L),
    'wall' (origin on the wall face at the ground, the piece in z <= 0), 'mounted' (origin at the attachment point,
    meta at=...), 'unit' (scaled by code along meta axis: extents 0..1 or -0.5..0.5)."""
    def deco(fn):
        PIECES.append(dict(name=name, fn=fn, family=family, budget=budget, near=near, replaces=replaces, place=place,
                           kind=kind, meta=meta))
        return fn
    return deco


def seg(P, k):
    """Sides of a round member: k at mid, about 1.6 k at near (even), about half at far (at least 3)."""
    if P.far:
        return max(3, k // 2)
    return int(k * 1.6 + 1) // 2 * 2 if P.near else k


def crect(x0, z0, x1, z1, r):
    """A rectangle in a plane with its four corners cut at 45 degrees by r (eight points, counter-clockwise)."""
    return [(x0 + r, z0), (x1 - r, z0), (x1, z0 + r), (x1, z1 - r), (x1 - r, z1), (x0 + r, z1), (x0, z1 - r), (x0, z0 + r)]


def cbox(P, lo, hi, mat, r=0.01, bottom=False, top=True):
    """A box with every edge chamfered by r (smooth-shaded: the chamfers catch the light as a rounded edge would);
    its bottom face only when asked. At far a plain box."""
    (x0, y0, z0), (x1, y1, z1) = lo, hi
    r = min(r, (x1 - x0) / 3, (y1 - y0) / 3, (z1 - z0) / 3)
    if P.far or r < 0.0015:
        return P.box(lo, hi, mat, caps=(bottom, top))
    full = crect(x0, z0, x1, z1, r)
    inner = inset(full, r)
    rings = [[(x, y0, z) for x, z in inner]] if bottom else []
    rings += [[(x, y0 + (r if bottom else 0.0), z) for x, z in full], [(x, y1 - (r if top else 0.0), z) for x, z in full]]
    if top:
        rings.append([(x, y1, z) for x, z in inner])
    return P.loft(rings, mat, caps=(bottom, top), smooth=60)


AXES = {'x': lambda a, u, v: (a, v, u), 'y': lambda a, u, v: (u, a, v), 'z': lambda a, u, v: (u, v, a)}


def cext(P, prof, a0, a1, mat, axis='x', r=0.008, caps=(True, True)):
    """A convex 2D profile extruded along `axis` from a0 to a1, its two end edges chamfered by r (at far: plain).
    The profile's (u, v) are (z, y) along x, (x, z) along y, (x, y) along z."""
    f = AXES[axis]
    ring = lambda a, pts: [f(a, u, v) for u, v in pts]
    if P.far or r <= 0:
        return P.loft([ring(a0, prof), ring(a1, prof)], mat, caps)
    d = r if a1 > a0 else -r
    small = inset(prof, r)
    return P.loft([ring(a0, small), ring(a0 + d, prof), ring(a1 - d, prof), ring(a1, small)], mat, caps, smooth=60)


def slat(P, a0, a1, c, w, t, mat, ang=0.0, axis='x', r=0.004, e=0.003):
    """A board or bar along `axis` from a0 to a1: section w across by t thick about c (the profile plane's (u, v), as
    cext), turned ang radians in that plane (0: lying flat), long edges chamfered by r, its ends by e."""
    ca, sa = math.cos(ang), math.sin(ang)
    r = min(r, w / 3, t / 3)
    prof = [(c[0] + u * ca - v * sa, c[1] + u * sa + v * ca) for u, v in crect(-w / 2, -t / 2, w / 2, t / 2, r)]
    return cext(P, prof, a0, a1, mat, axis, r=e)


def beam(P, a, b, w, t, mat, up=(0, 1, 0), r=0.004, caps=(True, True)):
    """A bar of w x t section from a to b, its t side facing `up` (made square to the bar), long edges chamfered by r
    (at far: square)."""
    a, b = Vector(a), Vector(b)
    d = (b - a).normalized()
    v = Vector(up) - d * d.dot(Vector(up))
    v = v.normalized() if v.length > 1e-6 else d.orthogonal().normalized()
    u = d.cross(v)
    r = min(r, w / 3, t / 3)
    sec = [(-w / 2, -t / 2), (w / 2, -t / 2), (w / 2, t / 2), (-w / 2, t / 2)] if P.far or r < 0.0015 else \
        crect(-w / 2, -t / 2, w / 2, t / 2, r)
    return P.loft([[p + u * x + v * y for x, y in sec] for p in (a, b)], mat, caps, smooth=60)


def turned(P, prof, a, d, mat, n, caps=(False, True), phase=0.0):
    """A lathe about any axis: prof is (radius, distance along d from the point a)."""
    a, d = Vector(a), Vector(d).normalized()
    u = d.cross(Vector((0, 0, 1)) if abs(d.z) < 0.9 else Vector((1, 0, 0))).normalized()
    v = d.cross(u)
    rings = [[a + d * t + r * (math.cos(q) * u + math.sin(q) * v) for q in (phase + 2 * math.pi * i / n for i in range(n))]
             for r, t in prof]
    return P.loft(rings, mat, caps, uv='wrap', smooth=75)


def bezel(P, c, outer, inner, depth, mat, axis='z', face=-1, r=0.002):
    """A frame round a window: outer and inner (w, h) about c = (u, v, a) in the plane across `axis` (u, v as cext),
    standing `depth` proud on the `face` (+-1) side, its outer edge chamfered by r."""
    f = AXES[axis]
    rect = lambda w, h, a: [f(a, c[0] + x * w / 2, c[1] + y * h / 2) for x, y in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
    a1 = c[2] + face * depth
    return P.loft([rect(*outer, c[2]), rect(outer[0] - 2 * r, outer[1] - 2 * r, a1), rect(inner[0] + 2 * r, inner[1] + 2 * r, a1),
                   rect(*inner, c[2] + face * 1e-5)], mat, caps=(False, False), smooth=40)


def spline(pts, k=4):
    """A Catmull-Rom curve through the points, k samples per span (the ends kept)."""
    pts = [Vector(p) for p in pts]
    ext = [pts[0] * 2 - pts[1]] + pts + [pts[-1] * 2 - pts[-2]]
    out = []
    for i in range(1, len(ext) - 2):
        p0, p1, p2, p3 = ext[i - 1:i + 3]
        for j in range(k):
            t = j / k
            out.append(0.5 * (2 * p1 + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t +
                              (3 * p1 - p0 - 3 * p2 + p3) * t ** 3))
    out.append(pts[-1])
    return [tuple(p) for p in out]


def ribbed(P, profile, mat, ribs, depth, k=2, c=(0.0, 0.0), caps=(False, False), phase=0.0):
    """A turned shape whose radius dips `depth` (a fraction) between `ribs` ridges: fluted shafts, prismatic globes.
    profile: (radius, height) from the bottom up; k points per rib."""
    n = ribs * k
    rings = []
    for r, y in profile:
        ring = []
        for i in range(n):
            a = phase + 2 * math.pi * i / n
            rr = r * (1 - depth * (0.5 - 0.5 * math.cos(ribs * (a - phase))))
            ring.append((c[0] + rr * math.cos(a), y, c[1] + rr * math.sin(a)))
        rings.append(ring)
    return P.loft(rings, mat, caps, smooth=70)


def bolt(P, p, d, r, mat, h=None, n=6):
    """A hex head (or nut) standing on p along d."""
    return P.bolt(p, d, r, h or r * 0.7, mat, n=n)


def screw(P, p, d, r, mat):
    """A domed screw or rivet head standing on p along d (5 sides, two rings)."""
    p, d = Vector(p), Vector(d).normalized()
    return P.tube(p, p + d * r * 0.45, r, mat, n=5, r1=r * 0.55, caps=(False, True))


def shrub(P, c, r, seed, lumps=14):
    """A clipped shrub (near): a core under foliage clumps (14: two rings round the sides, a ring and a crown on top;
    8: one ring of six and two on top), darker low and lighter on top, so it reads as a mass of clumps rather than one
    smooth blob."""
    blob(P, c, (0.75 * r[0], 0.75 * r[1], 0.75 * r[2]), 'Street Foliage', nu=12, nv=6, seed=seed, rough=0.08)
    dirs = [(k / 8, 0.15 if k % 2 else 0.5) for k in range(8)] + [(k / 5 + 0.1, 0.95) for k in range(5)] + [(0, 1.5)] \
        if lumps == 14 else [(k / 6, 0.3) for k in range(6)] + [(0.1, 1.0), (0.6, 1.0)]
    for i, (k, el) in enumerate(dirs):
        a = 2 * math.pi * k + 0.9 * seed
        d = (math.cos(el) * math.cos(a), math.sin(el), math.cos(el) * math.sin(a))
        cc = tuple(c[j] + (0.55 if j == 1 else 0.66) * r[j] * d[j] for j in range(3))
        s1 = len(P.faces)
        blob(P, cc, (0.34 * r[0], 0.36 * r[1], 0.34 * r[2]), 'Street Foliage', nu=8, nv=5, seed=seed * 7 + i, rough=0.2)
        tint(P, s1, ((0.07, 0.17, 0.045), (0.1, 0.21, 0.06), (0.14, 0.27, 0.075))[0 if el < 0.3 else 1 if el < 0.9 else 2])


def lathe_up(P, prof, mat, n, **kw):
    """P.lathe facing as if its profile climbed: outward on a rising wall, inward on a falling one, up on a profile
    running towards the axis. P.lathe orients its rings by the profile's start and end heights, so a profile that
    ends lower comes out inside out and one that ends level faces whichever way rounding tips it."""
    s0, v0 = len(P.faces), len(P.verts)
    P.lathe(prof, mat, n, **kw)
    ring = P.verts[v0:v0 + n]
    c = sum(ring, Vector()) / n
    if sum(((a - c).cross(b - c) for a, b in zip(ring, ring[1:] + ring[:1])), Vector()).y < 0:
        P.faces[s0:] = [(f[::-1], m, uv[::-1] if uv else uv, sm) for f, m, uv, sm in P.faces[s0:]]
    return P


def tint(P, start, rgb):
    """Colour the faces added since `start` (their vertex colours)."""
    P.shade(start, lambda p: rgb, down=False)
    return P


def blk(P, lo, hi, mat, bottom=False):
    """A box; its bottom face only when asked (most stand on something)."""
    return P.box(lo, hi, mat, caps=(bottom, True))


def obox(P, c, size, mat, rx=0.0, ry=0.0, rz=0.0):
    """A box of `size` about its centre c, turned by (rx, ry, rz) radians (order YXZ, as Furniture.js's M4)."""
    R = Euler((rx, ry, rz), 'YXZ').to_matrix()
    sx, sy, sz = (s / 2 for s in size)
    ring = lambda y: [Vector(c) + R @ Vector((x, y, z)) for x, z in ((-sx, -sz), (sx, -sz), (sx, sz), (-sx, sz))]
    return P.loft([ring(-sy), ring(sy)], mat)


def prism_x(P, prof, x0, x1, mat, caps=(True, True)):
    """A (z, y) profile extruded along x from x0 to x1."""
    return P.loft([[(x0, y, z) for z, y in prof], [(x1, y, z) for z, y in prof]], mat, caps)


def ellipsoid(P, c, r, mat, nu=8, nv=5):
    """An ellipsoid (radii r = (rx, ry, rz)) about c, closed by small caps at the poles."""
    rings = []
    for i in range(1, nv):
        t = math.pi * i / nv
        y, k = -math.cos(t), math.sin(t)
        rings.append([(c[0] + r[0] * k * math.cos(a), c[1] + r[1] * y, c[2] + r[2] * k * math.sin(a))
                      for a in (2 * math.pi * j / nu for j in range(nu))])
    return P.loft(rings, mat, smooth=80)


def blob(P, c, r, mat, nu=8, nv=5, seed=1, rough=0.12):
    """A lumpy ellipsoid (shrubs, bags, hedges): every ring point pushed in or out a little."""
    rings = []
    for i in range(1, nv):
        t = math.pi * i / nv
        y, k = -math.cos(t), math.sin(t)
        ring = []
        for j in range(nu):
            a = 2 * math.pi * j / nu
            f = 1 + rough * math.sin(seed * 12.9898 + i * 7.31 + j * 3.77) * math.sin(seed * 4.1 + j * 1.9)
            ring.append((c[0] + r[0] * k * f * math.cos(a), c[1] + r[1] * y * (1 if i in (1, nv - 1) else f),
                         c[2] + r[2] * k * f * math.sin(a)))
        rings.append(ring)
    return P.loft(rings, mat, smooth=80)


def hoop(P, c, R, r, mat, n=12, m=4, axis='y'):
    """A ring of round bar (a torus): centre c, radius R, bar radius r, in the plane across `axis`."""
    pts = []
    for i in range(n + 1):
        a = 2 * math.pi * i / n
        u, v = R * math.cos(a), R * math.sin(a)
        pts.append({'y': (c[0] + u, c[1], c[2] + v), 'z': (c[0] + u, c[1] + v, c[2]), 'x': (c[0], c[1] + u, c[2] + v)}[axis])
    pts[-1] = tuple(p + 1e-4 for p in pts[-1])
    return P.sweep(pts, r, mat, n=m, caps=(False, False))


def half_tube(P, y, z0, z1, r, mat, x=0.0, a0=-25, a1=205, n=6):
    """A visor: the upper part of a tube along z (z0 -> z1) about (x, y), angles a0..a1 degrees from +x, both faces."""
    rows = [[(x + r * math.cos(math.radians(a)), y + r * math.sin(math.radians(a)), z) for z in (z0, z1)]
            for a in (a0 + (a1 - a0) * i / n for i in range(n + 1))]
    uv = lambda p: (p[0] + p[2], p[1])
    P.grid(rows, mat, uv, toward=UP)
    return P.grid(rows, mat, uv, toward=(0, -1, 0))


def card(P, pts, mat, eps=0.001):
    """A thin sheet seen from both sides (glass, mesh, boards): two faces eps apart, the first facing the way its
    points wind."""
    n = (Vector(pts[1]) - Vector(pts[0])).cross(Vector(pts[2]) - Vector(pts[1])).normalized() * eps
    P.face(pts, mat)
    return P.face([tuple(Vector(p) - n) for p in reversed(pts)], mat)


def plate(P, w, h, c=(0, 0, 0), t=0.004, edge='Street Galv', back_sign=True):
    """A blank sign plate w x h about c, front +Z (SignFace, uv 0..1 over the face), back -Z (SignFace with u
    mirrored, as makePanelGeometry, or the edge material), edges of thickness t."""
    x0, x1, y0, y1, z = c[0] - w / 2, c[0] + w / 2, c[1] - h / 2, c[1] + h / 2, c[2]
    front = [(x0, y0, z + t / 2), (x1, y0, z + t / 2), (x1, y1, z + t / 2), (x0, y1, z + t / 2)]
    P.face(front, SIGN, 'unit', toward=(0, 0, 1))
    back = [(x, y, z - t / 2) for x, y, _ in front]
    P.face(back, SIGN if back_sign else edge, (lambda p: ((x1 - p[0]) / w, (p[1] - y0) / h)), toward=(0, 0, -1))
    return P.prism([(x0, y0), (x1, y0), (x1, y1), (x0, y1)], z + t / 2, z - t / 2, edge, caps=(False, False))


# ---------------------------------------------------------------- Blender materials
def materials():
    """Makes the kit's materials once: base colour from the 'Color' attribute (the vertex colours)."""
    out = {}
    for name, (col, rough, metal, ex) in MATERIALS.items():
        m = bpy.data.materials.get(name)
        if not m:
            m = bpy.data.materials.new(name)
            m.use_backface_culling = True
            nt = m.node_tree
            b = nt.nodes['Principled BSDF']
            a = nt.nodes.new('ShaderNodeVertexColor')
            a.layer_name = 'Color'
            nt.links.new(a.outputs['Color'], b.inputs['Base Color'])
            b.inputs['Base Color'].default_value = (1, 1, 1, 1)        # the factor the exporter writes: white
            b.inputs['Roughness'].default_value = rough
            b.inputs['Metallic'].default_value = metal
            if 'alpha' in ex:
                b.inputs['Alpha'].default_value = ex['alpha']
                m.surface_render_method = 'BLENDED'
            if 'emit' in ex:
                b.inputs['Emission Color'].default_value = (*col, 1)
                b.inputs['Emission Strength'].default_value = ex['emit']
        out[name] = m
    return out


def default_colour(surface):
    mat = REGIONS[surface].mat
    return MATERIALS[mat][0] if mat in MATERIALS else (1, 1, 1)     # SignFace: white, its colour is the engine's
