"""Shape helpers of the park kit on top of the street kit's `kit.py` and the roadside kit's `geo.Parts`: surfaces and
materials, timber members with rounded, worn edges and their UVs, moulded sweeps, and the last pass over a finished mesh
(baked wear, weighted normals, triangle budget).

Frame: the GAME frame (metres, x right, y up, z towards the viewer; a piece's front faces -Z); geo.build turns it into
Blender's.

Surfaces (what a builder names) -> materials (what the file holds): the timber and stone surfaces are regions of the one
sheet (park_sheet.py), everything else has uv (0, 0). A material's base colour factor is white but for the dark ones (`Park
Iron`, `Park Steel`): 8-bit linear vertex colours have too few steps near black, so there the factor is dark and the
vertex colour runs round 0.5.
"""
import math
import os
import random
import sys

import bpy
import numpy as np
from mathutils import Matrix, Vector

HERE = os.path.dirname(os.path.abspath(__file__))
for p in ('roadside', 'street', '.'):
    sys.path.insert(0, os.path.join(HERE, '..', p))
sys.path.insert(0, HERE)
import kit  # noqa: E402  (the street kit's shape helpers)
import geo  # noqa: E402
import wear  # noqa: E402  (the street kit's baked occlusion, edge wear and ground dirt)
import park_sheet as sheet  # noqa: E402

TAU = 2 * math.pi
MEAN = sheet.MEAN
# name: (base colour factor (linear), roughness, metallic, extras)
MATERIALS = {
    'Park Timber': ((1, 1, 1), 0.82, 0.0, {'sheet': 1.0}),
    'Park Stone': ((1, 1, 1), 0.93, 0.0, {'sheet': 1.0}),
    'Park Leaf': ((1, 1, 1), 0.72, 0.0, {'sheet': 0.8, 'double': True}),
    'Park Plain': ((1, 1, 1), 0.68, 0.0, {}),                            # mushrooms, the lamp's enamelled reflector
    'Park Iron': ((0.14, 0.14, 0.14), 0.45, 0.1, {}),                    # painted cast iron
    'Park Steel': ((0.16, 0.165, 0.17), 0.45, 0.75, {}),                 # galvanised and bare steel: bolts, bands
    'Park Brass': ((0.62, 0.42, 0.16), 0.36, 0.9, {}),
    'Park Glass': ((0.80, 0.86, 0.84), 0.08, 0.0, {'alpha': 0.5}),       # alpha times the vertex alpha (dirty edges)
    'Park Bulb': ((1.0, 0.80, 0.52), 0.35, 0.0, {'emit': 2.0}),
}
IRON, STEEL, BRASS, GLASS, BULB, PLAIN, LEAF = ('Park Iron', 'Park Steel', 'Park Brass', 'Park Glass', 'Park Bulb',
                                               'Park Plain', 'Park Leaf')
S = geo.S
_band = lambda k, m, um: geo.Region(0, sheet.BANDS[k][0], S, sheet.BANDS[k][1], um * S, um * sheet.BANDS[k][1], mat=m)
geo.REGIONS.update({m: geo.Region(0, 0, S, S, 1.0, mat=m, periodic=True) for m in MATERIALS})
geo.REGIONS.update({'Planed': _band('Planed', 'Park Timber', sheet.WOOD), 'Rough': _band('Rough', 'Park Timber', sheet.WOOD),
                    'Stone': _band('Stone', 'Park Stone', sheet.STONE)})
for t in ('EndP', 'EndR'):
    geo.REGIONS[t] = geo.Region(*sheet.tile_px(t), sheet.TILE, sheet.TILE, 0.12, mat='Park Timber')
geo.REGIONS['Moss'] = geo.Region(*sheet.tile_px('Moss'), sheet.TILE, sheet.TILE, 0.16, mat='Park Timber')
SHEETED = {'Park Timber', 'Park Stone', 'Park Leaf'}

wear.SKIP |= {GLASS, BULB}
wear.EDGE.update({IRON: ((0.56, 0.54, 0.50), 0.7), STEEL: ((0.9, 0.9, 0.9), 0.25), 'Park Timber': ((0.62, 0.57, 0.5), 0.3),
                  'Park Stone': ((0.72, 0.70, 0.66), 0.18)})

PIECES = []


def piece(name, near, mid=0, kind='free', **meta):
    """Registers a builder fn(P). near, mid: triangle budgets (mid 0: no mid node). kind: 'free' (stands on y = 0) or
    'unit' (a rail: x from 0 to 1, scaled along x by code)."""
    def deco(fn):
        PIECES.append(dict(name=name, fn=fn, near=near, mid=mid, kind=kind, meta=meta))
        return fn
    return deco


class Parts(kit.Parts):
    """geo.Parts with a level, a seeded random generator and a colour per face or per corner."""

    def __init__(self, lod, seed):
        super().__init__(lod)
        self.near = lod == 'near'
        self.rng = random.Random(seed)
        self.alpha = {}                                   # glass: face index -> an alpha per corner

    def q(self, near, mid):
        return near if self.near else mid

    def add(self, pts, polys, surf, uvs, smooth=60):
        """Points and polygons as they are: uvs a list per polygon."""
        base = len(self.verts)
        self.verts += [Vector(p) for p in pts]
        for poly, uv in zip(polys, uvs):
            self.faces.append((tuple(base + i for i in poly), surf, uv, smooth))
        return self

    def tint(self, start, rgb):
        """Colour the faces added since `start`: a colour, or a function of the point."""
        f = rgb if callable(rgb) else (lambda p: rgb)
        for i in range(start, len(self.faces)):
            self.cols[i] = [f(self.verts[k]) for k in self.faces[i][0]]
        return self

    def turn(self, start, m):
        """Move the points added since vertex `start` by a 4x4 matrix."""
        for i in range(start, len(self.verts)):
            self.verts[i] = m @ self.verts[i]
        return self


def smooth1(rng, n, amp, waves=3):
    """A smooth random curve over 0..1 as a function."""
    w = [(rng.uniform(0.4, waves), rng.uniform(0, TAU), rng.uniform(0.4, 1)) for _ in range(n)]
    s = sum(a for *_, a in w)
    return lambda t: amp * sum(a * math.sin(TAU * f * t + ph) for f, ph, a in w) / s


def mul(c, k):
    return tuple(a * b for a, b in zip(c, k)) if isinstance(k, (tuple, list)) else tuple(a * k for a in c)


def lerp(a, b, t):
    return tuple(x + (y - x) * t for x, y in zip(a, b))


# ---------------------------------------------------------------- timber
def lane_uv(band, lane, u_px, across, width):
    """Metres along and across a face -> uv in a lane of a timber band; a face wider than the lane is squeezed in."""
    y0, h = sheet.BANDS[band][0] + sheet.LANES[band][lane][0], sheet.LANES[band][lane][1]
    k = min(1.0, (h - 1) * sheet.WOOD / width)
    return u_px / S, 1 - (y0 + h / 2 - across * k / sheet.WOOD) / S


def section(w, t, r, arc, mids):
    """A rectangle w (local z) by t (local y) with rounded corners as points and per segment its side: 0 top (+y),
    1 front (-z), 2 bottom, 3 back; mids: more points along the (wide, narrow) sides."""
    pts, side = [], []
    corners = [((w / 2 - r), (t / 2 - r), 0.0, 3, 0), (-(w / 2 - r), (t / 2 - r), math.pi / 2, 0, 1),
               (-(w / 2 - r), -(t / 2 - r), math.pi, 1, 2), ((w / 2 - r), -(t / 2 - r), 1.5 * math.pi, 2, 3)]
    for k, (cz, cy, a0, before, after) in enumerate(corners):
        for i in range(arc + 1):
            a = a0 + math.pi / 2 * i / arc
            pts.append((cz + r * math.cos(a), cy + r * math.sin(a)))
            if i < arc:
                side.append(before if i < arc / 2 and arc > 1 else after)
        nz, ny = corners[(k + 1) % 4][:2]
        a1 = a0 + math.pi / 2
        ez, ey = pts[-1]
        bz, by = nz + r * math.cos(a1), ny + r * math.sin(a1)
        m = mids[0] if after in (0, 2) else mids[1]
        for i in range(1, m + 1):
            pts.append((ez + (bz - ez) * i / (m + 1), ey + (by - ey) * i / (m + 1)))
        side += [after] * (m + 1)
    return pts, side


def board(P, place, L, w, t, *, r=0.005, band='Planed', end='EndP', rings=8, arc=2, mids=(1, 0), bow=0.0, rough=0.0,
          colour=(0.5, 0.4, 0.3), e=0.004, dirty_ends=0.25, stretch=1.0, ends=(True, True), shape=None, colfn=None,
          smooth=60):
    """A timber member of length L along local x (0..L), w across (local z), t thick (local y), `place` (point ->
    game frame) puts it in its place. Its long edges are rounded by r, its ends by e; bow: how far it is bent and
    wavers (m), rough: how far its surface wanders (m). stretch: pictures per metre along the grain. shape(x, z, y) ->
    (x, z, y) bends the finished member (twists, points); colfn(x, z, y, colour) -> colour paints it."""
    rng = P.rng
    pts2, side = section(w, t, r, arc, mids)
    n = len(pts2)
    by, bz, ww = smooth1(rng, 3, bow, 1.6), smooth1(rng, 3, bow * 0.7, 1.6), smooth1(rng, 3, bow * 0.5 / max(w, 1e-6), 4)
    xs = list(rings) if isinstance(rings, (list, tuple)) else [L * i / (rings - 1) for i in range(rings)]
    if e:
        xs = [0.0, e] + xs[1:-1] + [L - e, L]
    wob = [smooth1(rng, 3, rough, 5) for _ in range(n)]
    tone = rng.uniform(0.80, 1.18)
    warm = rng.uniform(-0.05, 0.05)
    base = (colour[0] * tone * (1 + warm), colour[1] * tone, colour[2] * tone * (1 - warm))
    base = tuple(c / MEAN for c in base)
    pts, cols, us = [], [], []
    along = smooth1(rng, 4, 0.10, 5)
    u0 = rng.uniform(0, S)
    flip = rng.choice((-1, 1))
    for k, x in enumerate(xs):
        s = x / L
        inset_ = e * 0.75 if e and k in (0, len(xs) - 1) else 0.0
        for j, (z, y) in enumerate(pts2):
            f = (1 + ww(s))
            zz = (z * f) - math.copysign(min(inset_, abs(z)), z)
            yy = y - math.copysign(min(inset_, abs(y)), y)
            d = wob[j](s) if rough else 0.0
            ll = math.hypot(z, y) or 1.0
            zz, yy = zz + d * z / ll, yy + d * y / ll
            q = (x, zz + bz(s), yy + by(s))
            if shape:
                q = shape(*q)
            pts.append(place(q))
            c = mul(base, 1 + along(s))
            near_end = max(0.0, 1 - min(x, L - x) / 0.05)
            c = mul(c, 1 - dirty_ends * near_end ** 2)
            if colfn:
                c = colfn(x, zz, yy, c)
            cols.append(c)
        us.append(u0 + flip * x * stretch / sheet.WOOD)
    polys, uvs, pc = [], [], []
    up_ = rng.choice((0, 1))                                             # which of the band's two faces is on top
    wide = {0: up_, 2: 1 - up_, 1: 2, 3: 3}
    dv = rng.choice((-1, 1))
    for k in range(len(xs) - 1):
        for j in range(n):
            j2 = (j + 1) % n
            sd = side[j]
            horizontal = sd in (0, 2)
            width = (w if horizontal else t)
            across = lambda i: (pts2[i][0] if horizontal else pts2[i][1]) * dv
            quad = (k * n + j, k * n + j2, (k + 1) * n + j2, (k + 1) * n + j)
            uv = [lane_uv(band, wide[sd], us[k], across(j), width), lane_uv(band, wide[sd], us[k], across(j2), width),
                  lane_uv(band, wide[sd], us[k + 1], across(j2), width), lane_uv(band, wide[sd], us[k + 1], across(j), width)]
            polys.append(quad[::-1])
            uvs.append(uv[::-1])
    start = len(P.faces)
    P.add(pts, polys, band, uvs, smooth)
    for i, poly in enumerate(polys):
        P.cols[start + i] = [cols[v] for v in poly]
    # end grain
    m = max(w, t) * 1.15
    oz, oy = rng.uniform(-0.05, 0.05), rng.uniform(-0.05, 0.05)
    for on, k in zip(ends, (0, len(xs) - 1)):
        if not on:
            continue
        ring = list(range(n))
        uv = [sheet.tile_uv(end, 0.5 + oz + pts2[i][0] / m, 0.5 + oy + pts2[i][1] / m) for i in ring]
        order = ring if k == 0 else ring[::-1]
        s0 = len(P.faces)
        P.add([pts[k * n + i] for i in ring], [order], end, [[uv[i] for i in order]], 30)
        P.cols[s0] = [mul(cols[k * n + i], (0.92, 0.88, 0.84)) for i in order]
    # the winding: outward (a loft's rule does not know the member's frame)
    k = (len(xs) - 1) // 2
    axis = sum((Vector(p) for p in pts[n * k:n * (k + 2)]), Vector()) / (2 * n)
    f0 = [Vector(pts[i]) for i in polys[k * n]]
    if geo._newell(f0).dot(sum(f0, Vector()) / 4 - axis) < 0:
        for i in range(start, len(P.faces)):
            f, m_, uv, sm = P.faces[i]
            P.faces[i] = (f[::-1], m_, uv[::-1], sm)
            P.cols[i] = P.cols[i][::-1]
    return P


# ---------------------------------------------------------------- metal
def rrect(w, h, r, arc=2):
    """A rounded rectangle (u, v) round (0, 0), counter-clockwise."""
    return [(x, y) for x, y in geo.rounded(w, h, min(r, w / 2 - 1e-5, h / 2 - 1e-5), n=arc)]


def lens(w, h):
    """A six-sided bar section (u, v), w wide with pointed sides, h thick: a cast scroll's."""
    return [(w / 2, 0.0), (w * 0.33, h / 2), (-w * 0.33, h / 2), (-w / 2, 0.0), (-w * 0.33, -h / 2), (w * 0.33, -h / 2)]


def bar(P, points, sec, mat, normal=(1, 0, 0), scale=None, caps=(True, True), smooth=60):
    """A moulded bar: the section `sec` (points (u, v)) swept through the points, u kept along `normal`, v in the plane
    of the curve; scale(t) -> (ku, kv) thins or thickens it along the way."""
    pts = [Vector(p) for p in points]
    N = Vector(normal).normalized()
    segs = [(b - a).normalized() for a, b in zip(pts, pts[1:])]
    tang = [segs[0]] + [(a + b).normalized() for a, b in zip(segs, segs[1:])] + [segs[-1]]
    dist = [0.0]
    for a, b in zip(pts, pts[1:]):
        dist.append(dist[-1] + (b - a).length)
    rings = []
    for i, (p, t) in enumerate(zip(pts, tang)):
        v = t.cross(N).normalized()
        ku, kv = scale(dist[i] / dist[-1]) if scale else (1, 1)
        k = 1 / max(0.6, t.dot(segs[min(i, len(segs) - 1)]))
        rings.append([p + N * (a * ku) + v * (b * kv * k) for a, b in sec])
    return loft(P, rings, mat, caps, smooth)


def loft(P, rings, mat, caps=(True, True), smooth=60):
    """Rings of points joined in order, faced outward by the signed volume (geo.loft goes by the end rings, which fails
    on a member that turns back on itself)."""
    n, base = len(rings[0]), len(P.verts)
    pts = [Vector(p) for r in rings for p in r]
    polys = [(k * n + i, k * n + (i + 1) % n, (k + 1) * n + (i + 1) % n, (k + 1) * n + i)
             for k in range(len(rings) - 1) for i in range(n)]
    ends = []
    if caps[0]:
        ends.append(tuple(range(n - 1, -1, -1)))
    if caps[1]:
        ends.append(tuple((len(rings) - 1) * n + i for i in range(n)))
    vol = 0.0
    c = [sum((pts[k * n + i] for i in range(n)), Vector()) / n for k in range(len(rings))]
    for f in polys:                                       # each face against its own ring's centre
        q = [pts[i] for i in f]
        mid = (c[f[0] // n] + c[f[2] // n]) / 2
        vol += geo._newell(q).dot(sum(q, Vector()) / 4 - mid)
    if vol < 0:
        polys, ends = [f[::-1] for f in polys], [f[::-1] for f in ends]
    region = geo.REGIONS[mat]
    uv0 = [(0.0, 0.0)] * n
    P.add(pts, polys + ends, mat, [uv0[:len(f)] if len(f) <= n else [(0.0, 0.0)] * len(f) for f in polys + ends], smooth)
    for i in range(len(P.faces) - len(ends), len(P.faces)):
        f, m, uv, _ = P.faces[i]
        P.faces[i] = (f, m, uv, 35)
    if region.mat in SHEETED:                               # a surface of the sheet: box-like faces get their patch
        for i in range(len(P.faces) - len(polys) - len(ends), len(P.faces)):
            f, m, _, sm = P.faces[i]
            P.faces[i] = (f, m, P._flat_uv([P.verts[k] for k in f], mat, None), sm)
    return P


def lathe(P, prof, mat, n, c=(0, 0, 0), caps=(False, True), smooth=50, flutes=0, phase=0.0, fk=5):
    """A turned shape about the vertical through c; prof: (radius, y) or (radius, y, flute depth as a share of the
    radius). flutes: how many hollows run round it (fk points each)."""
    m = flutes * fk if flutes else n
    rings = []
    for pr in prof:
        r, y, d = (*pr, 0.0)[:3]
        ring = []
        for i in range(m):
            a = phase + TAU * i / m
            k = 1.0
            if flutes and d:
                f = (i % fk) / fk                                      # a sharp arris, then a round hollow
                k = 1 - d * math.sin(math.pi * f) ** 0.75
            ring.append((c[0] + r * k * math.cos(a), c[1] + y, c[2] + r * k * math.sin(a)))
        rings.append(ring)
    return loft(P, rings, mat, caps, smooth)


def dome_head(P, p, d, r, mat, n=8, h=0.5, washer=False, small=False):
    """A coach bolt's round head standing on p along d, with a washer under it when asked; small: one ring fewer."""
    prof = [(r, 0.0), (r * 0.72, h * r * 0.82)] if small else [(r, 0.0), (r * 0.94, h * r * 0.45), (r * 0.62, h * r * 0.88)]
    if washer:
        prof = [(r * 1.5, 0.0), (r * 1.5, r * 0.16), (r, r * 0.17)] + [(a, b + r * 0.16) for a, b in prof[1:]]
    return kit.turned(P, prof, p, d, mat, n, caps=(False, True))


def arc3(c, r, a0, a1, n, ax='yz'):
    """Points of an arc in a plane (degrees; first axis cos, second sin), as (x, y, z)."""
    out = []
    for i in range(n + 1):
        a = math.radians(a0 + (a1 - a0) * i / n)
        u, v = r * math.cos(a), r * math.sin(a)
        out.append((c[0], c[1] + v, c[2] + u))
    return out


# ---------------------------------------------------------------- the last pass
def value_noise(p, scale, seed=0):
    """Smooth value noise at points p (n x 3), -1..1."""
    q = np.asarray(p) / scale + seed * 17.13
    i = np.floor(q)
    f = q - i
    f = f * f * (3 - 2 * f)
    out = np.zeros(len(q))
    for dx in (0, 1):
        for dy in (0, 1):
            for dz in (0, 1):
                k = i + (dx, dy, dz)
                h = np.sin(k[:, 0] * 127.1 + k[:, 1] * 311.7 + k[:, 2] * 74.7) * 43758.5453
                h -= np.floor(h)
                w = (f[:, 0] if dx else 1 - f[:, 0]) * (f[:, 1] if dy else 1 - f[:, 1]) * (f[:, 2] if dz else 1 - f[:, 2])
                out += w * h
    return out * 2 - 1


RUST, DUST, MUD = (0.62, 0.27, 0.13), (0.70, 0.62, 0.50), (0.62, 0.47, 0.31)     # times Park Iron's factor
# material: the broad mottling of its vertex colours (share), at 0.35 m and 0.07 m
MOTTLE = {'Park Timber': (0.10, 0.08), 'Park Stone': (0.10, 0.09), IRON: (0.20, 0.24), STEEL: (0.08, 0.10), BRASS: (0.05, 0.15)}


def finish(ob, spec, lod):
    """Bakes the wear and the mottling into the vertex colours, collapses to the budget, sets the normals."""
    wear.apply(ob, 'free' if spec['kind'] == 'free' else 'unit', spec['meta'].get('reach', 0.3))
    me = ob.data
    co = np.empty(len(me.vertices) * 3, np.float32)
    me.vertices.foreach_get('co', co)
    co = co.reshape(-1, 3)
    n1, n2 = value_noise(co, 0.35, 1), value_noise(co, 0.07, 2)
    lv = np.empty(len(me.loops), np.int64)
    me.loops.foreach_get('vertex_index', lv)
    col = me.color_attributes['Color']
    rgba = np.empty(len(me.loops) * 4, np.float32)
    col.data.foreach_get('color', rgba)
    rgba = rgba.reshape(-1, 4)
    mats = [m.name for m in me.materials]
    alpha = ob.pop('_alpha', None)
    for poly in me.polygons:
        a, b = MOTTLE.get(mats[poly.material_index], (0, 0))
        s = slice(poly.loop_start, poly.loop_start + poly.loop_total)
        if a:
            rgba[s, :3] *= (1 + a * n1[lv[s]] + b * n2[lv[s]])[:, None]
    # painted iron: dust lying on what faces up, rust in patches and near the ground, splashed earth on its foot
    if IRON in mats:
        nz = np.empty(len(me.vertices) * 3, np.float32)
        me.vertices.foreach_get('normal', nz)
        up = np.clip(nz.reshape(-1, 3)[:, 2] - 0.35, 0, 1)
        dust = np.clip(up * (0.6 + 0.6 * n1), 0, 1) * 0.55
        mud = np.clip(1 - co[:, 2] / 0.30, 0, 1) ** 1.5 * np.clip(0.55 + 0.7 * n2 + 0.4 * n1, 0, 1) * 0.55
        rust = np.clip(value_noise(co, 0.05, 5) * 0.6 + value_noise(co, 0.21, 6) * 0.7 - 0.36 + 0.55 * np.clip(1 - co[:, 2] / 0.12, 0, 1), 0, 1)
        for poly in me.polygons:
            if mats[poly.material_index] == IRON:
                s = slice(poly.loop_start, poly.loop_start + poly.loop_total)
                v = lv[s]
                if rgba[s, 1].max() < 0.06:                        # the dark insides
                    continue
                for amount, tone in ((np.minimum(rust[v] * 0.9, 0.7), RUST), (dust[v], DUST), (mud[v], MUD)):
                    rgba[s, :3] += (np.array(tone) - rgba[s, :3]) * amount[:, None]
    rgba[:, :3] = np.clip(rgba[:, :3], 0, 1)
    col.data.foreach_set('color', rgba.ravel())
    me.update()
    tris = sum(len(p.vertices) - 2 for p in me.polygons)
    cap = spec[lod]
    if tris > cap:
        print(f'{ob.name}: {tris} triangles, collapsed to {cap}')
        m = ob.modifiers.new('budget', 'DECIMATE')
        m.ratio = cap / tris * 0.985
    if spec['meta'].get('weighted', True):
        m = ob.modifiers.new('weighted', 'WEIGHTED_NORMAL')
        m.mode, m.keep_sharp, m.weight = 'FACE_AREA', True, 50
    dg = bpy.context.evaluated_depsgraph_get()
    out = bpy.data.meshes.new_from_object(ob.evaluated_get(dg), preserve_all_data_layers=True, depsgraph=dg)
    old = ob.data
    ob.modifiers.clear()
    ob.data = out
    bpy.data.meshes.remove(old)
    out.name = ob.name
    return ob
