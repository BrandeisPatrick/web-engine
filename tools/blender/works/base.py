"""The works kit's shared parts: its materials, its piece registry and the shapes its modules share (wheels, truck
cabs, lattice booms, lettering), on top of the street kit's (tools/blender/street/kit.py) and the roadside kit's
`geo.Parts`.

Frame: the GAME frame (metres, x right, y up); a piece's front faces -Z and it stands on y = 0, except the moving
parts of a machine, whose origin is their joint (README.md lists them).

Materials: the street kit's plain ones plus the ones below. The colour is in the vertex colours; the engine reads
roughness and metalness from the material and what a lamp does from its name (src/world/WorksKit.js CODES).
"""
import math
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
for p in (HERE, os.path.join(HERE, '..'), os.path.join(HERE, '..', 'roadside'), os.path.join(HERE, '..', 'street')):
    if p in sys.path:
        sys.path.remove(p)
    sys.path.insert(0, p)
import bpy  # noqa: E402
import kit  # noqa: E402
from kit import Parts, beam, cbox, cext, obox, regular, seg, tint, turned  # noqa: E402,F401
from geo import Region, REGIONS, S  # noqa: E402
from mathutils import Vector  # noqa: E402

# name: (default colour (linear), roughness, metallic, extras)
WORKS = {
    'Works Fabric': ((0.62, 0.62, 0.60), 0.88, 0.0, {}),        # canopies, tarpaulins, cloth
    'Works Flag': ((0.62, 0.62, 0.60), 0.85, 0.0, {}),          # cloth that waves (the engine moves it by its x)
    'Works Tint': ((0.80, 0.80, 0.78), 0.42, 0.15, {}),         # paint that takes the instance colour
    'Works TintCloth': ((0.80, 0.80, 0.78), 0.88, 0.0, {}),     # cloth that takes the instance colour
    'Works Dirt': ((0.16, 0.11, 0.07), 1.0, 0.0, {}),
    'Works Beacon': ((0.95, 0.42, 0.03), 0.25, 0.0, {}),        # an amber beacon: turns round
    'Works Red': ((0.75, 0.02, 0.02), 0.25, 0.0, {}),           # a red warning lamp: flashes against the blue
    'Works Blue': ((0.02, 0.08, 0.80), 0.25, 0.0, {}),
    'Works Hazard': ((0.85, 0.30, 0.02), 0.25, 0.0, {}),        # hazard lights and barricade flashers: on, off
    'Works Arrow': ((1.0, 0.62, 0.06), 0.3, 0.0, {}),           # an arrow board's lamps, lit one after the other by x
    'Works Lamp': ((1.0, 0.92, 0.78), 0.25, 0.0, {}),           # work lights, stage lights: lit after dark
    'Works Net': ((0.035, 0.12, 0.07), 0.9, 0.0, {'alpha': 0.55}),   # debris netting on a scaffold
    'Works Mesh': ((0.86, 0.17, 0.015), 0.8, 0.0, {'alpha': 0.5}),  # orange edge netting
    'Works Blur': ((0.10, 0.10, 0.11), 0.5, 0.0, {'alpha': 0.28}),  # a rotor turning
}
kit.MATERIALS.update(WORKS)
REGIONS.update({m: Region(0, 0, S, S, 1.0, mat=m, periodic=True) for m in WORKS})

PAINT, GALV, IRON, CONC, TIMBER, GLASS, PLASTIC, RUBBER, LENS, WIRE = (
    'Street ' + n for n in ('Paint', 'Galv', 'Iron', 'Concrete', 'Timber', 'Glass', 'Plastic', 'Rubber', 'Lens', 'Wire'))
FABRIC, FLAG, TINT, CLOTH, DIRT, BEACON, RED, BLUE, HAZARD, ARROW, LAMP, NET = (
    'Works ' + n for n in ('Fabric', 'Flag', 'Tint', 'TintCloth', 'Dirt', 'Beacon', 'Red', 'Blue', 'Hazard', 'Arrow', 'Lamp', 'Net'))

# paints (linear)
CAT = (0.72, 0.38, 0.015)           # machine yellow
MACH = (0.78, 0.44, 0.03)
CRANE_RED, CRANE_WHITE = (0.55, 0.045, 0.02), (0.72, 0.72, 0.70)
DARK, STEEL, RUST = (0.028, 0.029, 0.031), (0.42, 0.43, 0.45), (0.22, 0.075, 0.03)
ORANGE, WHITE, YELLOW = (0.86, 0.17, 0.015), (0.80, 0.80, 0.78), (0.80, 0.55, 0.03)
FIRE_RED, NAVY, GREEN, BLUEW = (0.42, 0.010, 0.010), (0.02, 0.05, 0.16), (0.03, 0.16, 0.06), (0.06, 0.20, 0.45)
SIGN_ORANGE = (0.90, 0.21, 0.01)

PIECES = []
BACK = 0.004        # metres between the two sides of a plate: the engine draws front faces only, and no two faces share corners


def _plate(self, points, mat, uv=None, back=None, back_uv=None):
    pts = [Vector(p) for p in points]
    n = Vector((0, 0, 0))
    for a, b in zip(pts, pts[1:] + pts[:1]):
        n += a.cross(b)
    n = n.normalized() * BACK if n.length > 1e-12 else n
    self.face(pts, mat, uv)
    return self.face([p - n for p in reversed(pts)], back or mat, uv)


Parts.plate = _plate


def both(P, start):
    """The faces added since `start` once more, seen from behind."""
    for idx, mat, uv, sm in P.faces[start:]:
        P.face([P.verts[i] for i in reversed(idx)], mat, None, smooth=sm)


def piece(name, family, near, far, lite=False, **meta):
    """Registers a builder. near / far: triangle caps of the two levels (far 0: none); lite: phones carry its far level."""
    def deco(fn):
        PIECES.append(dict(name=name, fn=fn, family=family, near=near, far=far, lite=lite, meta=meta))
        return fn
    return deco


def col(P, rgb, fn, *a, **k):
    """Draw with fn and paint what it drew."""
    s = len(P.faces)
    fn(*a, **k)
    tint(P, s, rgb)
    return P


def cb(P, rgb, lo, hi, mat=PAINT, r=0.012, bottom=False, top=True):
    """A chamfered, painted box."""
    return col(P, rgb, cbox, P, lo, hi, mat, r, bottom, top)


def bar(P, rgb, a, b, w, t=None, mat=PAINT, **k):
    return col(P, rgb, beam, P, a, b, w, t or w, mat, **k)


def pipe(P, rgb, a, b, r, mat=PAINT, n=8, **k):
    return col(P, rgb, P.tube, a, b, r, mat, seg(P, n), **k)


def bx(P, rgb, c, size, mat=PAINT, **k):
    return col(P, rgb, obox, P, c, size, mat, **k)


def wheel(P, x, y, z, r, w, rim=STEEL, hub=0.55, lugs=0):
    """A wheel turning about X: a tyre with a rounded shoulder, its rim dished on the outer side (the side x is on)."""
    s = 1 if x >= 0 else -1
    n = 10 if P.far else 20
    a = (x - s * w / 2, y, z)
    d = (s, 0, 0)
    if P.far:
        col(P, DARK, turned, P, [(r, 0), (r, w)], a, d, RUBBER, n)
        return col(P, rim, turned, P, [(r * hub, 0), (r * hub * 0.9, 0.012)], (x + s * w / 2, y, z), d, GALV, n)
    col(P, DARK, turned, P, [(r * 0.72, 0), (r * 0.95, 0.0), (r, w * 0.16), (r, w * 0.84), (r * 0.95, w), (r * hub, w)], a, d, RUBBER, n, caps=(True, False))
    col(P, rim, turned, P, [(r * hub, w), (r * hub * 0.96, w * 0.80), (r * 0.30, w * 0.74), (r * 0.26, w * 0.98), (r * 0.12, w * 1.0)], a, d, GALV, n)
    if lugs and P.near:
        for i in range(lugs):
            t = 2 * math.pi * i / lugs
            p = (x + s * w * 0.27, y + r * 0.38 * math.cos(t), z + r * 0.38 * math.sin(t))
            P.bolt(p, d, r * 0.05, r * 0.05, GALV)


def lattice(P, rgb, a, b, w, h, bays, chord=0.05, web=0.025, taper=1.0, tri=False):
    """A lattice boom from a to b along Z or Y: square (or a triangle, apex up) section w x h, its lacing one zigzag a face."""
    a, b = Vector(a), Vector(b)
    d = (b - a).normalized()
    up = Vector((0, 1, 0)) if abs(d.y) < 0.9 else Vector((0, 0, 1))
    u = d.cross(up).normalized()
    v = u.cross(d)
    cor = [(-w / 2, -h / 2), (w / 2, -h / 2), (0, h / 2)] if tri else [(-w / 2, -h / 2), (w / 2, -h / 2), (w / 2, h / 2), (-w / 2, h / 2)]
    at = lambda i, t: a + (b - a) * t + (u * cor[i][0] + v * cor[i][1]) * (1 + (taper - 1) * t)
    n = len(cor)
    k = 3 if P.far else 4
    m = max(1, bays // 2) if P.far else bays
    for i in range(n):
        col(P, rgb, P.tube, at(i, 0), at(i, 1), chord, PAINT, k, caps=(P.near, P.near))
    for i in range(n):
        j = (i + 1) % n
        for q in range(m):
            p0, p1 = (i, j) if q % 2 else (j, i)
            col(P, rgb, P.tube, at(p0, q / m), at(p1, (q + 1) / m), web * (1.5 if P.far else 1), PAINT, 3, caps=(False, False))
            if P.near:
                col(P, rgb, P.tube, at(i, q / m), at(j, q / m), web, PAINT, 3, caps=(False, False))


def letters(P, text, c, height, rgb, axis='z', face=-1, mat=PAINT, bold=0.0):
    """Flat lettering centred on c = (x, y, z), on a plane across Z (face -1: read from -Z) or X (face: the side it is
    read from). The words of the kit are plain ones (ROAD WORK, MARKET): no names, no logos. Near level only."""
    if not P.near:
        return P
    cu = bpy.data.curves.new('t', 'FONT')
    cu.body, cu.align_x, cu.align_y, cu.size, cu.resolution_u, cu.offset = text, 'CENTER', 'CENTER', 1.0, 1, bold
    ob = bpy.data.objects.new('t', cu)
    bpy.context.scene.collection.objects.link(ob)
    me = ob.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh()
    ys = [v.co.y for v in me.vertices]
    k, mid = height / (max(ys) - min(ys)), (max(ys) + min(ys)) / 2
    s = len(P.faces)
    for f in me.polygons:
        pts = [me.vertices[i].co for i in f.vertices]
        if axis == 'z':
            q = [(c[0] + p.x * k * face, c[1] + (p.y - mid) * k, c[2]) for p in pts]
            P.face(q, mat, toward=(0, 0, face))
        else:
            q = [(c[0], c[1] + (p.y - mid) * k, c[2] - p.x * k * face) for p in pts]
            P.face(q, mat, toward=(face, 0, 0))
    tint(P, s, rgb)
    bpy.data.objects.remove(ob)
    bpy.data.curves.remove(cu)
    return P


def panel(P, rgb, pts, mat=PAINT, back=True):
    """One flat plate through pts, seen from both sides whichever way pts run (back False: glass on a body; the same)."""
    s = len(P.faces)
    P.plate(pts, mat)
    return tint(P, s, rgb)


def truck_cab(P, rgb, z, w=2.45, h0=0.95, top=2.75, d=1.75, bumper=(0.06, 0.06, 0.065), mat=PAINT):
    """A flat-fronted truck cab whose front is at z (facing -Z), d deep."""
    x = w / 2
    prof = [(z + 0.10, h0 - 0.35), (z + 0.02, h0 + 0.1), (z, h0 + 0.55), (z + 0.26, top - 0.15), (z + 0.45, top), (z + d, top), (z + d, h0 - 0.35)]
    col(P, rgb, cext, P, prof, -x, x, mat, 'x', r=0.05)
    # windscreen, side windows, grille, lamps, bumper, mirrors, steps
    f = lambda t: z + 0.26 * t - 0.012
    y0, y1 = h0 + 0.62, top - 0.22
    zf = lambda y: z - 0.014 + 0.26 * (y - (h0 + 0.55)) / (top - 0.15 - h0 - 0.55)
    panel(P, DARK, [(-x + 0.12, y0, zf(y0)), (x - 0.12, y0, zf(y0)), (x - 0.2, y1, zf(y1)), (-x + 0.2, y1, zf(y1))], 'Works Glazing', False)
    for s in (-1, 1):
        xx = s * (x + 0.006)
        w0 = [(xx, y0 + 0.02, z + 0.25), (xx, y0 + 0.02, z + d * 0.70), (xx, y1 + 0.08, z + d * 0.70), (xx, y1 + 0.08, z + 0.45)]
        panel(P, DARK, w0 if s > 0 else w0[::-1], 'Works Glazing', False)
        cb(P, WHITE, (s * x * 0.78 - 0.16, h0 - 0.02, z - 0.012), (s * x * 0.78 + 0.16, h0 + 0.16, z + 0.09), 'Works Head', 0.01)
        cb(P, ORANGE, (s * x * 0.965 - 0.05, h0 - 0.02, z + 0.0), (s * x * 0.965 + 0.05, h0 + 0.16, z + 0.12), HAZARD, 0.01)
        if not P.far:
            cb(P, bumper, (s * (x + 0.13) - 0.08, y0 + 0.1, z - 0.02), (s * (x + 0.13) + 0.08, y1 - 0.05, z + 0.08), PLASTIC, 0.02)
            for yy in (y0 + 0.2, y1 - 0.15):
                bar(P, bumper, (s * (x - 0.02), yy, z + 0.4), (s * (x + 0.12), yy, z + 0.05), 0.03, mat=PLASTIC)
            for a, b in (((z + 0.22, h0 - 0.1), (z + 0.235, y1 + 0.1)), ((z + d * 0.74, h0 - 0.1), (z + d * 0.74 + 0.015, y1 + 0.1)), ((z + 0.22, h0 - 0.1), (z + d * 0.74, h0 - 0.085))):
                cb(P, DARK, (s * x - 0.004, a[1], a[0]), (s * x + 0.004, b[1], b[0]), PLASTIC, 0.0)
            cb(P, DARK, (s * x * 0.78 - 0.2, h0 - 0.06, z - 0.006), (s * x * 0.78 + 0.2, h0 + 0.2, z + 0.05), PLASTIC, 0.01)
            cb(P, bumper, (s * (x - 0.05) - 0.08, h0 - 0.62, z + 0.35), (s * (x - 0.05) + 0.08, h0 - 0.5, z + 0.85), PLASTIC)
            bar(P, bumper, (xx, y0 - 0.12, z + d * 0.6), (xx, y0 - 0.12, z + d * 0.6 + 0.16), 0.03, mat=PLASTIC)
    cb(P, bumper, (-x, h0 - 0.55, z - 0.06), (x, h0 - 0.18, z + 0.2), PLASTIC, 0.04, bottom=True)
    if not P.far:
        for i in range(5):
            cb(P, DARK, (-x * 0.6, h0 + 0.02 + i * 0.09, z - 0.02), (x * 0.6, h0 + 0.07 + i * 0.09, z + 0.03), PLASTIC, 0.006)
    return P


def chassis(P, z0, z1, axles, r=0.5, y=None, w=2.35, dual=True):
    """Two rails and the axles (z of each), the front one single wheels, the others in pairs."""
    y = y or r + 0.28
    for s in (-1, 1):
        cb(P, DARK, (s * 0.42 - 0.05, y - 0.12, z0), (s * 0.42 + 0.05, y + 0.12, z1), IRON, 0.01, bottom=True)
    for i, z in enumerate(axles):
        pipe(P, DARK, (-w / 2 + 0.2, r, z), (w / 2 - 0.2, r, z), 0.07, IRON, 6)
        for s in (-1, 1):
            tw = 0.30 if i == 0 or not dual else 0.27
            wheel(P, s * (w / 2 - tw / 2), r, z, r, tw, lugs=8)
            if i and dual and not P.far:
                wheel(P, s * (w / 2 - tw * 1.5 - 0.05), r, z, r, tw)
            if i or True:
                if not P.far:
                    k = 6
                    pts = [(z + (r + 0.09) * math.cos(math.pi * (0.12 + 0.76 * j / k)), r + (r + 0.09) * math.sin(math.pi * (0.12 + 0.76 * j / k))) for j in range(k + 1)]
                    s0 = len(P.faces)
                    P.grid([[(s * (w / 2 - tw * 2 if i else w / 2 - tw - 0.03), b, a) for a, b in pts], [(s * (w / 2 + 0.03), b, a) for a, b in pts]], PLASTIC, lambda p: (0, 0), (0, 1, 0), smooth=60)
                    tint(P, s0, DARK)


def tail_lamps(P, z, y, w=2.35):
    for s in (-1, 1):
        cb(P, (0.5, 0.01, 0.01), (s * (w / 2 - 0.2) - 0.09, y, z), (s * (w / 2 - 0.2) + 0.09, y + 0.12, z + 0.04), 'Works Tail', 0.008)
        cb(P, ORANGE, (s * (w / 2 - 0.42) - 0.06, y, z), (s * (w / 2 - 0.42) + 0.06, y + 0.12, z + 0.04), HAZARD, 0.008)


def beacon(P, x, y, z, r=0.09, mat=BEACON, rgb=(0.95, 0.42, 0.03)):
    pipe(P, DARK, (x, y, z), (x, y + 0.04, z), r * 1.15, PLASTIC, 8)
    return col(P, rgb, P.lathe, [(r, y + 0.04), (r, y + 0.15), (r * 0.7, y + 0.2)], mat, seg(P, 8), c=(x, z))


for n, (rgb, ro, me) in {'Works Glazing': ((0.02, 0.025, 0.03), 0.05, 0.25), 'Works Head': ((0.9, 0.9, 0.86), 0.12, 0.3),
                         'Works Tail': ((0.4, 0.01, 0.01), 0.2, 0.1), 'Works Aviation': ((0.8, 0.02, 0.02), 0.3, 0.0),
                         'Works Window': ((0.5, 0.42, 0.28), 0.12, 0.1), 'Works Kitchen': ((0.75, 0.55, 0.32), 0.5, 0.1),
                         'Works FlagTint': ((0.8, 0.8, 0.78), 0.85, 0.0)}.items():
    WORKS[n] = (rgb, ro, me, {})
kit.MATERIALS.update(WORKS)
REGIONS.update({m: Region(0, 0, S, S, 1.0, mat=m, periodic=True) for m in WORKS})
