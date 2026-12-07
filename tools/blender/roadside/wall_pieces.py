"""The retaining-wall kit's pieces, in the GAME frame of geo.py (metres, x right, y up, a module runs z = 0 -> -L).

The wall frame every piece shares: the wall line runs along -Z; the wall's FACE is the plane x = 0 and looks +X (at
the road in the cutting); behind it (-X) is the earth and the street above. Each builder takes the level ('hero' or
'far') and returns (Parts, extras); a piece with nothing to draw far away returns (None, extras).

| Piece | Size | Origin (y = 0 there) | Placed by code |
|---|---|---|---|
| wall-pilaster | 0.60 wide, 0.15 proud, 1.0 tall | the face at its foot, centred along the wall | stacked at panel joints (every 6 m, u = 0 of the face tile), the top one cut or scaled in y |
| wall-pilaster-cap | 0.70 wide, 0.20 proud, 0.30 tall | the face at the wall's top (its top is y = 0) | on each pilaster, at the wall top |
| wall-coping | 6 m, 0.45 wide (0.08 over the face), 0.25 tall | the face line at the wall top, start end | end to end along the top |
| wall-barrier | 6 m, 0.405 deep, 0.813 tall (the median barrier's section, one side) | the face line at the foot, start end | end to end along the foot |
| wall-fence | 3 m, 1.8 m fabric on the coping | as the coping (stands at y = 0.25) | end to end; post at the start, one more at a run's end |
| wall-parapet | 3 m, 0.25 thick, 0.80 tall + rail to 1.365 | as the coping (stands at y = 0.25) | end to end instead of the fence |
| wall-drain | 0.50 apron, pipe 0.20 across, 0.14 proud | the face, at the pipe's centre | on the face, with a wall-stain under it |
| wall-stain | 0.60 x 4.0, 4 mm off the face | the face, at the streak's top middle | under drains, under coping joints |
| wall-vine-a, -b, -c | 3.0 wide, hanging 3.0, 2.25, 1.5 m | as the coping (the wall top), centred along | here and there along the top |
| wall-slope | 6 m, rises 5.2 over 8.0 (1.5 : 1) | the toe on the wall line, start end | end to end under a bridge deck; scale y (and x) to the deck |
| wall-light | 0.32 x 0.36 plate, head 0.21 proud | the face, at the plate's middle | on the face, about 4.5 m up |
"""
import math

from mathutils import Vector

import freeway as F
import geo
from geo import Parts, Region
from wall_textures import BAND, FLUTE, LINK, STAIN_M, TILE
from wall_vines import ATLAS, CARD_M, CELL, CARDS, STAIN_X

for _m in ('WallFace', 'Paving', 'ChainLink', 'Vines', 'Stain'):          # surfaces off the roadside sheet
    geo.REGIONS[_m] = Region(0, 0, geo.S, geo.S, 1.0, mat=_m)

UP = (0, 1, 0)
COPING_H = 0.25
PIL_W, PIL_D, PIL_SEG = 0.60, 0.15, 1.0
BAR_OFF = 0.10                          # the barrier's section moved this far off the wall: its top is 0.176 wide
WALL_BAR_L = 6.0
FENCE_X, FENCE_H, FENCE_L = -0.15, 1.8, 3.0


def band_uv(along, across, length=0.0):
    """WallFace's plain band: `along` metres along the tile's u, `across` metres up the band (a face wider than
    the band is fitted into it)."""
    span = BAND[1] - BAND[0] - 0.01
    k = min(1.0, span / length) if length > 1e-9 else 1.0
    return (along / TILE[0], (BAND[0] + 0.005 + across * k) / TILE[1])


def extrude(P, prof, a0, a1, axis, mat, inside, uv, closed=False):
    """A 2D profile swept straight from a0 to a1 along z (points (x, y)) or along y (points (x, z)), each face facing
    away from `inside`. uv(along, across, face_width, developed) -> uv; along is metres along the run (-z or y)."""
    segs = list(zip(prof, prof[1:] + (prof[:1] if closed else [])))
    p3 = (lambda q, a: Vector((q[0], q[1], a))) if axis == 'z' else (lambda q, a: Vector((q[0], a, q[1])))
    along = (lambda v: -v.z) if axis == 'z' else (lambda v: v.y)
    dev = 0.0
    for p, q in segs:
        d = Vector((q[0] - p[0], q[1] - p[1]))
        L = d.length
        n = Vector((d.y, -d.x)).normalized()
        if n.dot(Vector(((p[0] + q[0]) / 2 - inside[0], (p[1] + q[1]) / 2 - inside[1]))) < 0:
            n = -n
        o, t, d0 = p3(p, 0.0), d.normalized(), dev

        def f(v, o=o, t=t, L=L, d0=d0):
            w = Vector((v.x - o.x, v.y - o.y)) if axis == 'z' else Vector((v.x - o.x, v.z - o.z))
            return uv(along(v), w.dot(t), L, d0)
        P.face([p3(p, a0), p3(q, a0), p3(q, a1), p3(p, a1)], mat, f, toward=p3(n, 0.0) - p3((0, 0), 0.0))
        dev += L
    return P


def band(along, across, L, dev):
    return band_uv(along, across, L)


# ---------------------------------------------------------------- on the face
PIL_PROFILE = [(0.0, 0.30), (0.13, 0.30), (0.15, 0.28), (0.15, -0.28), (0.13, -0.30), (0.0, -0.30)]


def pilaster(lod):
    P = Parts(lod)
    ex = dict(kind='face', H=PIL_SEG, W=PIL_W, D=PIL_D, origin='the face at its foot, centred along the wall',
              place='stack at the panel joints (u = 0 of the face tile, every 6 m); cut or scale the top one in y')
    if P.far:
        P.face([(PIL_D, 0, 0.3), (PIL_D, 0, -0.3), (PIL_D, PIL_SEG, -0.3), (PIL_D, PIL_SEG, 0.3)], 'WallFace',
               lambda v: band_uv(1.0 + v.y, 0.3 - v.z, 0.6), toward=(1, 0, 0))
        return P, ex
    extrude(P, PIL_PROFILE, 0.0, PIL_SEG, 'y', 'WallFace', (0.05, 0.0),
            lambda a, w, L, d: band_uv(1.0 + a, w, L))
    return P, ex


CAP_PROFILE = [(0.0, 0.0), (0.20, 0.0), (0.20, -0.12), (0.15, -0.22), (0.15, -0.30), (0.0, -0.30)]


def pilaster_cap(lod):
    ex = dict(kind='top', H=0.0, W=0.70, D=0.20, drop=0.30, origin='the face at the wall top (its top at y = 0)',
              place='on each pilaster stack, at the wall top, under the coping')
    if lod == 'far':
        return None, ex
    P = Parts(lod)
    extrude(P, CAP_PROFILE, 0.35, -0.35, 'z', 'WallFace', (0.05, -0.15), lambda a, w, L, d: band_uv(2.5 + a, w, L))
    for z, s in ((0.35, 1), (-0.35, -1)):
        P.face([(x, y, z) for x, y in CAP_PROFILE], 'WallFace', lambda v: band_uv(2.0 + v.y, v.x), toward=(0, 0, s))
    return P, ex


DRAIN_R, DRAIN_IN = 0.10, 0.085


def drain(lod):
    ex = dict(kind='face', H=0.25, W=0.50, D=0.14, origin='the face, at the pipe centre',
              place='on the face (weep outlets about 1.5 m above the barrier, or higher), a wall-stain under it')
    if lod == 'far':
        return None, ex
    P = Parts(lod)
    apron = [(0.0, -0.25), (0.04, -0.25), (0.04, 0.25), (0.0, 0.25)]
    extrude(P, apron, 0.25, -0.25, 'z', 'WallFace', (0.0, 0.0), lambda a, w, L, d: band_uv(3.0 + a, w, L))
    for z, s in ((0.25, 1), (-0.25, -1)):
        P.face([(x, y, z) for x, y in apron], 'WallFace', lambda v: band_uv(3.6 + v.y, v.x), toward=(0, 0, s))
    ring = lambda r, x: [Vector((x, r * math.cos(a), r * math.sin(a))) for a in (2 * math.pi * (i + 0.5) / 8 for i in range(8))]
    P.tube((0.04, 0, 0), (0.14, 0, 0), DRAIN_R, 'SteelDark', n=8, caps=(False, False), phase=math.pi / 8)
    o, i_, back = ring(DRAIN_R, 0.14), ring(DRAIN_IN, 0.14), ring(DRAIN_IN, 0.06)
    for k in range(8):
        j = (k + 1) % 8
        P.face([o[k], o[j], i_[j], i_[k]], 'SteelDark', toward=(1, 0, 0))                     # the pipe's lip
        mid = (i_[k] + i_[j]) / 2
        P.face([i_[k], i_[j], back[j], back[k]], 'SteelDark', toward=(0, -mid.y, -mid.z))     # its bore
    P.face(back, 'SteelDark', toward=(1, 0, 0))                                                 # dark at the back
    return P, ex


def stain(lod):
    P = Parts(lod)
    w, h = STAIN_M
    uv = lambda v: ((STAIN_X + (w / 2 - v.z) / w * (ATLAS[0] - STAIN_X)) / ATLAS[0], 1 + v.y / h)
    P.face([(0.004, 0, w / 2), (0.004, 0, -w / 2), (0.004, -h, -w / 2), (0.004, -h, w / 2)], 'Stain', uv,
           toward=(1, 0, 0))
    return P, dict(kind='face', H=0.0, W=w, drop=h, origin='the face, at the top middle of the streak (it hangs down)',
                   place='under drains and coping joints; blended (darkens), drawn after the wall')


def light(lod):
    P = Parts(lod)
    ex = dict(kind='face', H=0.18, W=0.32, D=0.21, origin='the face, at the middle of the wall plate',
              place='on the face about 4.5 m up, every 30 to 40 m; the lens (Lamp) faces down and out')
    lens = [(0.205, -0.045), (0.035, -0.115)]
    a, b = (Vector(lens[0]), Vector(lens[1]))
    n = Vector((0.07, -0.17)).normalized() * 0.003
    pts = [a + (b - a) * 0.12 + n, a + (b - a) * 0.88 + n]
    quad = [(pts[0].x, pts[0].y, 0.11), (pts[1].x, pts[1].y, 0.11), (pts[1].x, pts[1].y, -0.11),
            (pts[0].x, pts[0].y, -0.11)]
    if P.far:
        P.face(quad, 'Lamp', 'unit', toward=(0.4, -1, 0))
        return P, ex
    P.box((0.0, -0.18, -0.16), (0.03, 0.18, 0.16), 'SteelDark')
    P.prism([(0.03, 0.14), (0.19, 0.10), (0.21, -0.04), (0.03, -0.12)], 0.14, -0.14, 'SteelDark')
    P.face(quad, 'Lamp', 'unit', toward=(0.4, -1, 0))
    return P, ex


# ---------------------------------------------------------------- along the foot
def _bar_v(y):
    """The Barrier strip's v for a height on the section: the toe's reveal takes the slope's paint (the strip's
    reveal has the median barrier's drain slots painted on it)."""
    return F.nj_dev(y) + (0.09 if y < F.NJ_SIDE[1][1] - 1e-6 else 0.0)


def wall_barrier(lod):
    P, L = Parts(lod), WALL_BAR_L
    ex = dict(kind='module', L=L, H=F.NJ_H, W=F.NJ_SIDE[0][0] + BAR_OFF, origin='the face line at the foot, start end',
              place='end to end along the foot; the run ends need the wall or a taper', profile=[
                  [round(x + BAR_OFF, 4), y] for x, y in F.NJ_SIDE] + [[0.0, F.NJ_H]])
    side, top = F._nj_lines(P.hero)
    if P.far:
        side = [F.NJ_SIDE[0], F.NJ_SIDE[-1]]
    side = [(x + BAR_OFF, y) for x, y in side]
    tx = [side[-1][0]] + ([top[1][0] + BAR_OFF] if P.hero else []) + [0.0]
    ty = [side[-1][1]] + ([F.NJ_H] if P.hero else []) + [F.NJ_H]
    bar = F.BAR
    P.grid([[(x, y, -s) for x, y in side] for s in (0.0, L)], 'Barrier',
           [[bar.at(s, _bar_v(y)) for _, y in side] for s in (0.0, L)], (1, 0, 0), smooth=32)
    tv = lambda x: F.NJ_TOP_V[0] + (F.NJ_TOP_V[1] - F.NJ_TOP_V[0]) * (tx[0] - x) / tx[0]
    P.grid([[(x, y, -s) for x, y in zip(tx, ty)] for s in (0.0, L)], 'Barrier',
           [[bar.at(s, tv(x)) for x in tx] for s in (0.0, L)], UP, smooth=32)
    return P, ex


# ---------------------------------------------------------------- along the top
COPING = [(0.0, 0.0), (0.025, 0.0), (0.03, 0.015), (0.04, 0.015), (0.045, 0.0), (0.07, 0.0), (0.08, 0.01),
          (0.08, 0.225), (0.055, 0.25), (-0.35, 0.235), (-0.37, 0.215), (-0.37, 0.0)]


def coping(lod):
    P, L = Parts(lod), TILE[0]
    ex = dict(kind='module', L=L, H=COPING_H, W=0.45, over=0.08, origin='the face line at the wall top, start end',
              place='end to end along the top; the fence, parapet and vines share its origin')
    prof = [(0.08, 0.0), (0.08, 0.25), (-0.37, 0.25)] if P.far else COPING
    extrude(P, prof, 0.0, -L, 'z', 'WallFace', (-0.1, 0.1), lambda a, w, L_, d: band_uv(a, w, L_))
    return P, ex


def fence(lod):
    P, L = Parts(lod), FENCE_L
    y0, d = COPING_H, LINK['d']
    ex = dict(kind='module', L=L, H=y0 + FENCE_H + 0.06, W=0.06, x=FENCE_X, origin='as wall-coping (stands on it)',
              place='end to end on the coping; the post is at the start: a run needs one more at its end',
              fabric='ChainLink: blended, double sided, uv in diamonds (one texture repeat = 70.7 mm)')
    fx = FENCE_X + 0.035
    fabric = [(fx, y0 + 0.05, 0.0), (fx, y0 + 0.05, -L), (fx, y0 + FENCE_H, -L), (fx, y0 + FENCE_H, 0.0)]
    P.face(fabric, 'ChainLink', lambda v: (-v.z / d, (v.y - y0) / d), toward=(1, 0, 0))
    if P.far:
        return P, ex
    top = y0 + FENCE_H + 0.06
    pz = -0.03                                           # the post stands just inside the module's start
    P.tube((FENCE_X, y0, pz), (FENCE_X, top - 0.03, pz), 0.030, 'SteelDark', n=6, caps=(False, False))
    P.tube((FENCE_X, top - 0.03, pz), (FENCE_X, top, pz), 0.030, 'SteelDark', n=6, r1=0.012, caps=(False, False))
    P.tube((FENCE_X + 0.01, top - 0.05, 0.0), (FENCE_X + 0.01, top - 0.05, -L), 0.021, 'SteelDark', n=6,
           caps=(False, False))
    return P, ex


PARAPET = [(-0.05, COPING_H), (-0.05, 1.03), (-0.07, 1.05), (-0.28, 1.05), (-0.30, 1.03), (-0.30, COPING_H)]
RAIL_Y, RAIL_X = 1.32, -0.175


def parapet(lod):
    P, L = Parts(lod), 3.0
    ex = dict(kind='module', L=L, H=RAIL_Y + 0.045, W=0.25, origin='as wall-coping (stands on it)',
              place='end to end on the coping where a sidewalk runs along the edge (instead of the fence)')
    prof = [(-0.05, COPING_H), (-0.05, 1.05), (-0.30, 1.05)] if P.far else PARAPET
    extrude(P, prof, 0.0, -L, 'z', 'WallFace', (-0.175, 0.6), lambda a, w, L_, d: band_uv(a, w, L_))
    if P.far:
        return P, ex
    for z in (-0.75, -2.25):
        P.box((RAIL_X - 0.03, 1.05, z + 0.03), (RAIL_X + 0.03, RAIL_Y - 0.03, z - 0.03), 'Galvanized',
              caps=(False, False))
    P.tube((RAIL_X, RAIL_Y, 0.0), (RAIL_X, RAIL_Y, -L), 0.045, 'Galvanized', n=8, caps=(False, False))
    return P, ex


def _vine(card):
    drop = card['drop']

    def build(lod):
        P = Parts(lod)
        ex = dict(kind='top', H=COPING_H + 0.025, W=3.0, drop=drop, origin='as wall-coping (the wall top), centred along',
                  place='over the coping here and there, ends 1 m or more apart; alpha-tested (cut at 0.5), double sided',
                  cell=[CELL[0] * CARDS.index(card), 0, *CELL])
        rows = [(-0.33, 0.27, 0.0), (0.07, 0.272, 0.42), (0.115, 0.21, 0.5), (0.105, -0.05, None),
                (0.07, 0.21 - 0.45 * drop, None), (0.05, 0.21 - 0.78 * drop, None), (0.04, 0.21 - drop, None)]
        if P.far:
            rows = [rows[0], rows[2], rows[-1]]
        zs = (1.5, -1.5) if P.far else (1.5, 0.5, -0.5, -1.5)
        k = CARDS.index(card)
        pts, uvs = [], []
        for r, (x, y, t) in enumerate(rows):
            t = 0.5 + (0.21 - y) if t is None else t
            wob = [0.0 if (P.far or y > 0) else 0.025 * math.sin(3.1 * r + 2.3 * i + k) for i in range(len(zs))]
            pts.append([(x + w, y, z) for z, w in zip(zs, wob)])
            uvs.append([((k * CELL[0] + (1.5 - z) / CARD_M[0] * CELL[0]) / ATLAS[0],
                         1 - t / CARD_M[1] * CELL[1] / ATLAS[1]) for z in zs])
        P.grid(pts, 'Vines', uvs, (1, 1, 0), smooth=80)
        return P, ex
    return build


# ---------------------------------------------------------------- under a bridge deck
SLOPE = [(0.0, 0.0), (0.0, 0.30), (-0.15, 0.30), (-3.80, 2.75), (-7.45, 5.20), (-8.0, 5.20)]


def slope(lod):
    P, L = Parts(lod), 6.0
    ex = dict(kind='module', L=L, H=5.20, W=8.0, rise='1.5 : 1', origin='the toe on the wall line, start end',
              place='end to end under a bridge deck; scale y (and x) to the deck: the paving stretches with it')
    prof = [(0.0, 0.0), (-8.0, 5.20)] if P.far else SLOPE
    extrude(P, prof, 0.0, -L, 'z', 'Paving', (-8.0, 0.0), lambda a, w, L_, d: (a / 3.0, (d + w) / 3.0))
    return P, ex


# name, builder, triangle budgets (near, far): 0 = nothing far away
PIECES = [
    ('wall-pilaster', pilaster, (24, 2)),
    ('wall-pilaster-cap', pilaster_cap, (40, 0)),
    ('wall-coping', coping, (40, 4)),
    ('wall-barrier', wall_barrier, (40, 4)),
    ('wall-fence', fence, (60, 2)),
    ('wall-parapet', parapet, (60, 4)),
    ('wall-drain', drain, (80, 0)),
    ('wall-stain', stain, (2, 2)),
] + [(f'wall-{c["name"]}', _vine(c), (40, 4)) for c in CARDS] + [
    ('wall-slope', slope, (24, 2)),
    ('wall-light', light, (60, 2)),
]
