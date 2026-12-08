"""The street kit's shared parts: materials, the piece registry and a few shape helpers on top of the roadside kit's
`geo.Parts` (tools/blender/roadside/geo.py: loft, lathe, tube, sweep, box, prism, grid, face, plate, shade).

Frame: the GAME frame (metres, x right, y up, z towards the viewer); geo.build turns it into Blender's. A piece's
front faces -Z, as in src/world/Furniture.js.

Materials. Plain Principled materials by name, one per family of surface, so a shared texture sheet can later
replace each with a region of one sheet (the detail pass). Their base colour factor is white: the colour is in the
vertex colours (COLOR_0, linear), the material's default colour unless a builder tints the faces (tint()), as the
engine's procedural furniture is coloured today. `Street Paint` and `Street Plastic` faces are the ones the engine may
recolour per instance (hydrant bonnets, bins, news boxes, chair frames).

Levels. Builders take a Parts whose `lod` is 'mid' or 'far' (P.far) and return their extras. 'near' is a slot: it
calls the builder at 'mid' until the detail pass writes near branches.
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
from geo import Parts, Region, REGIONS, S, regular, rounded  # noqa: E402,F401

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
    """Sides of a round member: k at mid, about half at far (at least 3)."""
    return max(3, k // 2) if P.far else k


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
