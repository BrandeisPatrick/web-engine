"""The retaining-wall kit's pieces, in the GAME frame of geo.py (metres, x right, y up, a module runs z = 0 -> -L).

The wall frame every piece shares: the wall line runs along -Z; the wall's FACE is the plane x = 0 and looks +X (at
the road in the cutting); behind it (-X) is the earth and the street above. Each builder takes the level ('hero' or
'far') and returns (Parts, extras); a piece with nothing to draw far away returns (None, extras).

| Piece | Size | Origin (y = 0 there) | Placed by code |
|---|---|---|---|
| wall-face | 6 x 3 m, the face tile on one quad | the face line at the tile's foot, start end | code draws long faces as its own strip with these uvs; this piece carries the material |
| wall-pilaster | 0.60 wide, 0.15 proud, 1.0 tall, a recess down its middle | the face at its foot, centred along the wall | stacked at panel joints (every 6 m, u = 0 of the face tile), the top one cut or scaled in y; its strip holds six lifts: add k / 6 to u for the k-th one up |
| wall-pilaster-cap | 0.70 wide, 0.20 proud, 0.30 tall, stepped round three sides | the face at the wall's top (its top is y = 0) | on each pilaster, at the wall top |
| wall-coping | 6 m, 0.45 wide (0.08 over the face), 0.25 tall | the face line at the wall top, start end | end to end along the top |
| wall-barrier | 6 m, 0.405 deep, 0.813 tall (the median barrier's section, one side) | the face line at the foot, start end | end to end along the foot |
| wall-fence | 3 m, 1.8 m fabric on the coping, a post on a base plate, top rail, tension wire | as the coping (stands at y = 0.25) | end to end; its post is at the start |
| wall-fence-post | the fence's post alone | as the coping, at the end of a fence run | one at the end of each run |
| wall-parapet | 3 m, 0.25 thick, 0.80 tall + rail to 1.365 | as the coping (stands at y = 0.25) | end to end instead of the fence; add 0.5 to u on every other one (the strip holds two) |
| wall-drain | 0.50 apron, pipe 0.20 across with a flap, 0.17 proud | the face, at the pipe's centre | on the face, with a wall-rust or a wall-stain under it |
| wall-stain, wall-streak, wall-rust | 0.60 x 4.0, 0.36 x 1.5, 0.30 x 1.2, 6 mm off the face | the face, at the top middle (they hang down) | under coping joints, drains, lights, tie holes: blended, drawn after the wall |
| wall-patch-a, -b, -c | 1.3 x 1.0 (a repair), 2.6 x 1.5 (painted over), 1.8 x 1.2 (a damp bloom) | the face, at the patch's middle | here and there, never two alike in sight; blended |
| wall-grime | 6 m x 1.0 m of road spray | the face line at its lower edge, start end | end to end on the barrier's top (y = 0.813); blended |
| wall-vine-a, -b, -c | 3.0 wide, hanging 3.0, 2.25, 1.5 m | as the coping (the wall top), centred along | here and there along the top |
| wall-slope | 6 m, rises 5.2 over 8.0 (1.5 : 1) | the toe on the wall line, start end | end to end under a bridge deck; scale y (and x) to the deck |
| wall-slope-side | the wing wall above the slope's start: 7.45 back, 0.30 to 5.20 up | as wall-slope | at a slope run's start; mirrored in z at its end; scaled with the slope |
| wall-light | 0.32 x 0.36 plate, housing 0.21 proud, conduit to 0.60 above | the face, at the plate's middle | on the face, about 4.5 m up |
| deck-fascia | 6 m, the edge beam of a street's deck: 1.20 deep, 0.36 wide, its face 0.06 proud, a drip nose | the deck edge (the parapet's outer line) at the road surface, start end | end to end along a deck edge's barrier, the wall-parapet on it |
| deck-girder | 6 m, 0.50 wide, 0.75 deep under a 0.45 slab | its centre line at the slab's underside, start end | end to end along a deck, side by side about 2.4 m apart |

A street's deck over the cutting uses the same frame with its edge for the face: X looks out over the cutting.

Near levels keep to a few dozen triangles: the detail is in the textures (wall_textures.py). Far levels are quads.
"""
import math

from mathutils import Vector

import freeway as F
from geo import Parts, REGIONS
from wall_textures import DECALS, LINK, TILE
from wall_vines import ATLAS, CARD_M, CELL, CARDS

UP = (0, 1, 0)
COPING_H = 0.25
PIL_W, PIL_D, PIL_SEG = 0.60, 0.15, 1.0
BAR_OFF = 0.10                          # the barrier's section moved this far off the wall: its top is 0.176 wide
WALL_BAR_L = 6.0
FENCE_X, FENCE_H, FENCE_L = -0.15, 1.8, 3.0
DECAL_OFF = dict(hero=0.006, far=0.03)  # blended marks stand off the face (more where the depth buffer is coarse)
# pieces that stand proud of the face: wall_kit turns the normals of their sides toward the road (see bend_returns)
PROUD = ('wall-pilaster', 'wall-pilaster-cap', 'wall-drain', 'wall-light')


def developed(prof):
    """Metres along a profile at each of its points."""
    out = [0.0]
    for p, q in zip(prof, prof[1:]):
        out.append(out[-1] + math.dist(p, q))
    return out


def extrude(P, prof, a0, a1, axis, region, inside, dev=None, u0=0.0):
    """A 2D profile swept straight from a0 to a1 along z (points (x, y)) or along y (points (x, z)), each face
    facing away from `inside`, on a strip of its region: u0 + metres along the run (-z or y), and across it the
    profile developed (or `dev`: metres up the strip at each profile point)."""
    R, dev = REGIONS[region], dev or developed(prof)
    p3 = (lambda q, a: (q[0], q[1], a)) if axis == 'z' else (lambda q, a: (q[0], a, q[1]))
    s0, s1 = (u0 - a0, u0 - a1) if axis == 'z' else (u0 + a0, u0 + a1)
    for p, q, v0, v1 in zip(prof, prof[1:], dev, dev[1:]):
        n = Vector((q[1] - p[1], p[0] - q[0]))
        if n.dot(Vector(((p[0] + q[0]) / 2 - inside[0], (p[1] + q[1]) / 2 - inside[1]))) < 0:
            n = -n
        P.grid([[p3(p, a0), p3(q, a0)], [p3(p, a1), p3(q, a1)]], region,
               [[R.at(s0, v0), R.at(s0, v1)], [R.at(s1, v0), R.at(s1, v1)]], p3(n, 0.0))
    return P


def cell_uv(cell, s, t):
    """The cards atlas's uv (v up, as Blender's) at s across and t down a cell (x, y, w, h pixels from the top left)."""
    x, y, w, h = cell
    return ((x + s * w) / ATLAS[0], 1 - (y + t * h) / ATLAS[1])


# ---------------------------------------------------------------- on the face
def face(lod):
    P = Parts(lod)
    P.face([(0, 0, 0), (0, 0, -TILE[0]), (0, TILE[1], -TILE[0]), (0, TILE[1], 0)], 'WallFace',
           lambda v: REGIONS['WallFace'].at(-v.z, v.y), toward=(1, 0, 0))
    return P, dict(kind='module', L=TILE[0], H=TILE[1], origin='the face line at the tile foot, start end',
                   place='the face tile once; code draws a long wall as its own strip: glTF u = metres along / 6, '
                         'v = -metres up / 3, the pour line (v = 0) on the foot barrier top')


PIL_PROFILE = [(0.0, 0.30), (0.11, 0.30), (0.15, 0.26), (0.15, 0.115), (0.125, 0.10), (0.125, -0.10), (0.15, -0.115),
               (0.15, -0.26), (0.11, -0.30), (0.0, -0.30)]
PIL_DEV = developed(PIL_PROFILE)


def pilaster(lod):
    P = Parts(lod)
    ex = dict(kind='face', H=PIL_SEG, W=PIL_W, D=PIL_D, origin='the face at its foot, centred along the wall',
              place='stack at the panel joints (u = 0 of the face tile, every 6 m); cut or scale the top one in y; '
                    'add k * uStep to u for the k-th lift up (the strip holds six, any start)', uStep=1 / 6)
    if P.far:
        return extrude(P, [(PIL_D, 0.30), (PIL_D, -0.30)], 0.0, PIL_SEG, 'y', 'WPilaster', (0.05, 0.0),
                       [PIL_DEV[2] - 0.04, PIL_DEV[7] + 0.04]), ex
    return extrude(P, PIL_PROFILE, 0.0, PIL_SEG, 'y', 'WPilaster', (0.05, 0.0)), ex


CAP = [(0.20, 0.0), (0.20, -0.10), (0.165, -0.16), (0.165, -0.24), (0.15, -0.30)]     # (proud, y): fascia, splay, neck, splay


def pilaster_cap(lod):
    ex = dict(kind='top', H=0.0, W=0.70, D=0.20, drop=0.30, origin='the face at the wall top (its top at y = 0)',
              place='on each pilaster stack, at the wall top, under the coping')
    if lod == 'far':
        return None, ex
    P, R, dev = Parts(lod), REGIONS['WCap'], developed(CAP)
    rows, uvs = [], []
    for (d, y), s in zip(CAP, dev):                      # the section carried round the front and both returns
        hw = PIL_W / 2 + d - PIL_D
        rows.append([(0, y, hw), (d, y, hw), (d, y, -hw), (0, y, -hw)])
        uvs.append([R.at(0.55 + a, dev[-1] - s) for a in (-hw - d, -hw, hw, hw + d)])
    P.grid(rows, 'WCap', uvs, (1, 0, 0))
    P.face(rows[0], 'WCap', lambda v: R.at(0.55 - v.z, dev[-1] + 0.18 * v.x), toward=UP)
    return P, ex


DRAIN_R, DRAIN_IN = 0.10, 0.085


def drain(lod):
    ex = dict(kind='face', H=0.25, W=0.50, D=0.17, origin='the face, at the pipe centre',
              place='on the face (weep outlets about 1.5 m above the barrier, or higher), a wall-rust under it')
    if lod == 'far':
        return None, ex
    P, A = Parts(lod), REGIONS['WApron']
    slab = lambda v: A.at(0.25 - 0.96 * v.z, 0.25 + 0.96 * v.y)                 # the edges take the tile's rim
    P.box((0.0, -0.25, 0.25), (0.04, 0.25, -0.25), 'WApron', uv=slab, cap_uv=slab)
    ring = lambda r, x, lean=0.0: [Vector((x + lean * (0.10 - r * math.cos(a)), r * math.cos(a), r * math.sin(a)))
                                   for a in (2 * math.pi * (i + 0.5) / 8 for i in range(8))]
    P.tube((0.04, 0, 0), (0.13, 0, 0), DRAIN_R, 'WIron', n=8, caps=(False, False), phase=math.pi / 8)
    o, i_ = ring(DRAIN_R, 0.13), ring(DRAIN_IN, 0.13)
    for k in range(8):
        P.face([o[k], o[(k + 1) % 8], i_[(k + 1) % 8], i_[k]], 'WIron', toward=(1, 0, 0))    # the pipe's lip
    P.face(i_, 'WApron', lambda v: A.at(0.25 + 0.2 * v.z, 0.25 + 0.2 * v.y), toward=(1, 0, 0))   # the dark inside
    P.face(ring(0.108, 0.135, 0.15), 'WIron', toward=(1, 0, 0))                  # the flap, hanging a little open
    P.box((0.125, 0.085, 0.07), (0.16, 0.125, -0.07), 'WIron')                   # its hinge
    return P, ex


def light(lod):
    P = Parts(lod)
    ex = dict(kind='face', H=0.60, W=0.32, D=0.21, origin='the face, at the middle of the wall plate',
              place='on the face about 4.5 m up, every 30 to 40 m; the lens (Lamp) faces out and down; the conduit '
                    'runs 0.6 m up and turns into the wall')
    a, b = Vector((0.21, 0.07)), Vector((0.12, -0.13))                           # the housing's lens face, top to bottom
    n = Vector((0.20, -0.09)).normalized()

    def bar(t0, t1, hz, off):
        p, q = a + (b - a) * t0 + n * off, a + (b - a) * t1 + n * off
        return [(p.x, p.y, hz), (q.x, q.y, hz), (q.x, q.y, -hz), (p.x, p.y, -hz)]
    P.face(bar(0.14, 0.86, 0.10, 0.004), 'Lamp', 'unit', toward=(1, -0.4, 0))
    if P.far:
        return P, ex
    P.prism([(0.0, -0.18), (0.02, -0.18), (0.02, 0.18), (0.0, 0.18)], 0.16, -0.16, 'WBronze')      # the wall plate
    P.prism([(0.02, 0.15), (0.10, 0.15), tuple(a), tuple(b), (0.02, -0.13)], 0.13, -0.13, 'WBronze')   # the housing
    for t in (0.26, 0.5, 0.74):                                                  # the guard's bars across the lens
        P.face(bar(t - 0.014, t + 0.014, 0.118, 0.02), 'WBronze', toward=(1, -0.4, 0))
    P.tube((0.03, 0.15, -0.07), (0.03, 0.60, -0.07), 0.014, 'WGalv', n=4, caps=(False, True))     # the conduit
    return P, ex


def _decal(name, anchor, origin, place, far=True):
    """A blended mark on the face: one quad on its cell of the cards atlas. anchor: 'top' (it hangs from its top
    middle), 'middle', or 'foot' (a module: it runs z = 0 .. -width and rises)."""
    cell, (w, h) = DECALS[name]

    def build(lod):
        ex = dict(kind='module' if anchor == 'foot' else 'face', H=h if anchor == 'foot' else 0.0, W=w,
                  origin=origin, place=place + '; blended, drawn after the wall', cell=list(cell))
        if anchor == 'foot':
            ex['L'] = w
        else:
            ex['drop'] = h if anchor == 'top' else h / 2
        if lod == 'far' and not far:
            return None, ex
        x, z0, y1 = DECAL_OFF[lod], (0.0 if anchor == 'foot' else w / 2), dict(top=0.0, middle=h / 2, foot=h)[anchor]
        P = Parts(lod)
        P.face([(x, y1, z0), (x, y1, z0 - w), (x, y1 - h, z0 - w), (x, y1 - h, z0)], 'Stain',
               lambda v: cell_uv(cell, (z0 - v.z) / w, (y1 - v.y) / h), toward=(1, 0, 0))
        return P, ex
    return build


# ---------------------------------------------------------------- along the foot
def wall_barrier(lod):
    P, L, R = Parts(lod), WALL_BAR_L, REGIONS['WBarrier']
    ex = dict(kind='module', L=L, H=F.NJ_H, W=F.NJ_SIDE[0][0] + BAR_OFF, origin='the face line at the foot, start end',
              place='end to end along the foot; the run ends need the wall or a taper', profile=[
                  [round(x + BAR_OFF, 4), y] for x, y in F.NJ_SIDE] + [[0.0, F.NJ_H]])
    side, top = F._nj_lines(P.hero)
    if P.far:
        side = [F.NJ_SIDE[0], F.NJ_SIDE[-1]]
    side = [(x + BAR_OFF, y) for x, y in side]
    tx = [side[-1][0]] + ([top[1][0] + BAR_OFF] if P.hero else []) + [0.0]
    ty = [side[-1][1]] + ([F.NJ_H] if P.hero else []) + [F.NJ_H]
    P.grid([[(x, y, -s) for x, y in side] for s in (0.0, L)], 'WBarrier',
           [[R.at(s, F.nj_dev(y)) for _, y in side] for s in (0.0, L)], (1, 0, 0), smooth=32)
    P.grid([[(x, y, -s) for x, y in zip(tx, ty)] for s in (0.0, L)], 'WBarrier',
           [[R.at(s, F.NJ_DEV[3] + tx[0] - x) for x in tx] for s in (0.0, L)], UP, smooth=32)
    return P, ex


# ---------------------------------------------------------------- along the top
COPING = [(0.0, 0.0), (0.025, 0.0), (0.03, 0.015), (0.04, 0.015), (0.045, 0.0), (0.07, 0.0), (0.08, 0.01),
          (0.08, 0.225), (0.055, 0.25), (-0.35, 0.235), (-0.37, 0.215), (-0.37, 0.0)]
COPING_DEV = developed(COPING)
COPING_ZONES = COPING_DEV[6:10]         # where the front face, its top arris, the top and the back start (metres round)


def coping(lod):
    P, L = Parts(lod), TILE[0]
    ex = dict(kind='module', L=L, H=COPING_H, W=0.45, over=0.08, origin='the face line at the wall top, start end',
              place='end to end along the top (four 1.5 m units, a joint at each end); the fence, parapet and vines '
                    'share its origin')
    if P.far:
        return extrude(P, [(0.08, 0.0), (0.08, 0.25), (-0.37, 0.25)], 0.0, -L, 'z', 'WCoping', (-0.1, 0.1),
                       [COPING_DEV[6], COPING_DEV[8], COPING_DEV[9]]), ex
    return extrude(P, COPING, 0.0, -L, 'z', 'WCoping', (-0.1, 0.1)), ex


def _post(P, pz, rail):
    """A fence post at z = pz: base plate on the coping, the post, the eye top the rail runs through."""
    y0 = COPING_H
    P.box((FENCE_X - 0.075, y0, pz + 0.075), (FENCE_X + 0.075, y0 + 0.012, pz - 0.075), 'WGalv', caps=(False, True))
    P.tube((FENCE_X, y0 + 0.012, pz), (FENCE_X, rail, pz), 0.030, 'WGalv', n=6, caps=(False, False))
    P.tube((FENCE_X, rail, pz + 0.045), (FENCE_X, rail, pz - 0.045), 0.034, 'WGalv', n=4, phase=math.pi / 4)


FENCE_RAIL = COPING_H + FENCE_H + 0.03
POST_IN = 0.08                           # a post stands this far inside its module's start (or its run's end)


def fence(lod):
    P, L = Parts(lod), FENCE_L
    y0, d = COPING_H, LINK['d']
    ex = dict(kind='module', L=L, H=FENCE_RAIL + 0.03, W=0.15, x=FENCE_X, origin='as wall-coping (stands on it)',
              place='end to end on the coping; the post is at the start: end a run with a wall-fence-post',
              fabric='ChainLink: blended, double sided, uv in diamonds (one texture repeat = 70.7 mm)')
    fx = FENCE_X + 0.035                                 # the fabric hangs on the road side of the posts
    P.face([(fx, y0 + 0.05, 0.0), (fx, y0 + 0.05, -L), (fx, y0 + FENCE_H, -L), (fx, y0 + FENCE_H, 0.0)], 'ChainLink',
           lambda v: (-v.z / d, (v.y - y0) / d), toward=(1, 0, 0))
    if P.far:
        return P, ex
    cell, (w, h) = DECALS['wire']                        # the tension wire along the fabric's foot, a blended line
    P.face([(fx + 0.003, y0 + 0.13, 0.0), (fx + 0.003, y0 + 0.13, -L), (fx + 0.003, y0 + 0.13 - h, -L),
            (fx + 0.003, y0 + 0.13 - h, 0.0)], 'Stain', lambda v: cell_uv(cell, -v.z / w, (y0 + 0.13 - v.y) / h),
           toward=(1, 0, 0))
    _post(P, -POST_IN, FENCE_RAIL)
    P.tube((FENCE_X, FENCE_RAIL, 0.0), (FENCE_X, FENCE_RAIL, -L), 0.021, 'WGalv', n=6, caps=(False, False))    # the top rail
    return P, ex


def fence_post(lod):
    ex = dict(kind='top', H=FENCE_RAIL + 0.03, W=0.15, x=FENCE_X, origin='as wall-coping, at the end of a fence run',
              place='one at the end of each fence run: the modules carry their post at the start')
    if lod == 'far':
        return None, ex
    P = Parts(lod)
    _post(P, POST_IN, FENCE_RAIL)
    return P, ex


PARAPET = [(-0.05, COPING_H), (-0.05, 1.03), (-0.07, 1.05), (-0.28, 1.05), (-0.30, 1.03), (-0.30, COPING_H)]
PARAPET_ZONES = (0.78, 0.808)           # on its strip: the face ends, the top starts (metres up)
RAIL_Y, RAIL_X = 1.32, -0.175


def parapet(lod):
    P, L = Parts(lod), 3.0
    ex = dict(kind='module', L=L, H=RAIL_Y + 0.045, W=0.25, origin='as wall-coping (stands on it)',
              place='end to end on the coping where a sidewalk runs along the edge (instead of the fence); add 0.5 to '
                    'u on every other one (the strip holds two modules)')
    if P.far:
        return extrude(P, [(-0.05, COPING_H), (-0.05, 1.05), (-0.30, 1.05)], 0.0, -L, 'z', 'WParapet', (-0.175, 0.6),
                       [0.0, 0.79, 1.03]), ex
    extrude(P, PARAPET[:5], 0.0, -L, 'z', 'WParapet', (-0.175, 0.6), [0.0, *PARAPET_ZONES, 1.018, 1.03])
    extrude(P, PARAPET[4:], 0.0, -L, 'z', 'WParapet', (-0.175, 0.6), [0.78, 0.0], u0=3.0)   # the back: the other module's face
    for z in (-0.75, -2.25):
        P.box((RAIL_X - 0.07, 1.05, z + 0.07), (RAIL_X + 0.07, 1.062, z - 0.07), 'WGalv', caps=(False, True))
        P.box((RAIL_X - 0.03, 1.062, z + 0.03), (RAIL_X + 0.03, RAIL_Y - 0.03, z - 0.03), 'WGalv', caps=(False, False))
    P.tube((RAIL_X, RAIL_Y, 0.0), (RAIL_X, RAIL_Y, -L), 0.045, 'WGalv', n=6, caps=(False, False))
    return P, ex


def _vine(card):
    drop, cell = card['drop'], (CELL[0] * CARDS.index(card), 0, *CELL)
    uv = lambda z, t: cell_uv(cell, (1.5 - z) / CARD_M[0], t / CARD_M[1])        # t: metres down the unfolded card

    def build(lod):
        P = Parts(lod)
        ex = dict(kind='top', H=COPING_H + 0.025, W=3.0, drop=drop, origin='as wall-coping (the wall top), centred along',
                  place='over the coping here and there, ends 1 m or more apart; alpha-tested (cut at 0.5), double sided',
                  cell=list(cell))
        rows = [(-0.33, 0.27, 0.0), (0.07, 0.272, 0.42), (0.115, 0.21, 0.5), (0.105, -0.05, None),
                (0.07, 0.21 - 0.45 * drop, None), (0.05, 0.21 - 0.78 * drop, None), (0.04, 0.21 - drop, None)]
        if P.far:
            rows = [rows[0], rows[2], rows[-1]]
        k = CARDS.index(card)
        pts, uvs = [], []
        for r, (x, y, t) in enumerate(rows):
            t = 0.5 + (0.21 - y) if t is None else t
            if P.far or y > 0:
                zs, off = ((1.5, -1.5) if P.far else (1.5, 0.5, -0.5, -1.5)), (0.0,) * 4
            else:
                # the hanging part stands off the wall along two folds (body when seen along the wall); the folds
                # wander and each row stands off its own way, so the card's outline is not a straight line
                wave = [math.sin(2.1 * r + 1.7 * i + k) for i in range(4)]
                belly = card['belly'] * math.sin(math.pi * (0.21 - y) / (drop + 0.2))
                zs = (1.5, 0.5 + 0.2 * wave[0], -0.5 + 0.2 * wave[1], -1.5)
                off = (0.0, belly * (0.7 + 0.3 * wave[2]), belly * (0.7 + 0.3 * wave[3]), 0.0)
            pts.append([(x + o, y, z) for z, o in zip(zs, off)])
            uvs.append([uv(z, t) for z in zs])
        P.grid(pts, 'Vines', uvs, (1, 1, 0), smooth=80)
        return P, ex
    return build


# ---------------------------------------------------------------- under a bridge deck
SLOPE = [(0.0, 0.0), (0.0, 0.30), (-0.15, 0.30), (-3.80, 2.75), (-7.45, 5.20), (-8.0, 5.20)]


def slope(lod):
    P, L = Parts(lod), 6.0
    ex = dict(kind='module', L=L, H=5.20, W=8.0, rise='1.5 : 1', origin='the toe on the wall line, start end',
              place='end to end under a bridge deck; scale y (and x) to the deck: the paving stretches with it')
    return extrude(P, [SLOPE[0], SLOPE[-1]] if P.far else SLOPE, 0.0, -L, 'z', 'Paving', (-8.0, 0.0)), ex


def slope_side(lod):
    P = Parts(lod)
    P.face([(0.0, 0.30, 0.0), (0.0, 5.20, 0.0), (-7.45, 5.20, 0.0), (-0.15, 0.30, 0.0)], 'WallFace',
           lambda v: REGIONS['WallFace'].at(-v.x, v.y), toward=(0, 0, -1))
    return P, dict(kind='face', H=5.20, W=7.45, origin='as wall-slope: the toe on the wall line, at the run start',
                   place='the wing wall over the slope at the start of a slope run, looking along the run (-Z); '
                         'mirror it in z for the far end; scale it with the slope; the wall above 5.2 is code')


# ---------------------------------------------------------------- a street's deck over the cutting
# The deck's own frame: x = 0 is the edge (the fascia's back line, 0.40 m outside the carriageway) looking +X out over
# the cutting, y = 0 the road surface, the deck runs along -Z. The deck is DECK_D deep (BRIDGE.depth.other): a slab
# SLAB thick on girders, the fascia beam its full depth along each edge. FIRST MODELS: proportions, origin and uvs only.
DECK_D, SLAB = 1.20, 0.45


def deck_fascia(lod):
    P, L = Parts(lod), 6.0
    ex = dict(kind='module', L=L, H=DECK_D, W=0.36, over=0.06, drip=0.03,
              origin='the deck edge line at the road surface, start end (x = 0: the parapet\'s outer line)',
              place='end to end along a deck edge where its barrier stands, under the wall-parapet (as wall-coping: '
                    'y - 0.25); the front a smooth face 6 cm proud, a drip nose under it, the beam\'s back down to the '
                    'girders\' depth')
    inside = (-0.12, -0.6)
    if P.far:   # the top, the front, the bottom and the back (seen from under the deck)
        return extrude(P, [(-0.05, 0.0), (0.06, 0.0), (0.06, -DECK_D), (-0.30, -DECK_D), (-0.30, -SLAB)], 0.0, -L,
                       'z', 'WBarrier', inside, [1.05, 1.0, 0.0, 0.1, 0.8]), ex
    extrude(P, [(-0.05, 0.0), (0.04, 0.0), (0.06, -0.02), (0.06, -DECK_D), (-0.04, -DECK_D)], 0.0, -L, 'z',
            'WBarrier', inside, [1.05, 1.04, 1.02, 0.0, 0.03])
    extrude(P, [(-0.04, -DECK_D), (-0.04, -DECK_D + 0.03)], 0.0, -L, 'z', 'WBarrier', (0.0, -DECK_D + 0.015),
            [0.03, 0.06])                                                        # the drip nose's back
    return extrude(P, [(-0.04, -DECK_D + 0.03), (-0.30, -DECK_D + 0.03), (-0.30, -SLAB)], 0.0, -L, 'z', 'WBarrier',
                   inside, [0.06, 0.12, 0.84]), ex


GIRDER = [(-0.10, 0.0), (-0.10, -0.50), (-0.25, -0.58), (-0.25, -0.75), (0.25, -0.75), (0.25, -0.58), (0.10, -0.50),
          (0.10, 0.0)]


def deck_girder(lod):
    P, L = Parts(lod), 6.0
    ex = dict(kind='module', L=L, H=DECK_D - SLAB, W=0.50,
              origin='the girder\'s centre line at the slab\'s underside (road surface - 0.45), start end',
              place='end to end along the deck, side by side about 2.4 m apart between the fascia beams; the slab\'s '
                    'underside (code) at its top, its bottom level with the fascia\'s and the abutment seat\'s top')
    if P.far:
        return extrude(P, [(-0.25, 0.0), (-0.25, -0.75), (0.25, -0.75), (0.25, 0.0)], 0.0, -L, 'z', 'WBarrier',
                       (0.0, -0.4), [0.8, 0.05, 0.55, 1.05]), ex
    return extrude(P, GIRDER, 0.0, -L, 'z', 'WBarrier', (0.0, -0.65), [1.05, 0.55, 0.38, 0.21, 0.71, 0.88, 1.05, 0.55]), ex


# name, builder, triangle budgets (near, far): 0 = nothing far away
PIECES = [
    ('wall-face', face, (2, 2)),
    ('wall-pilaster', pilaster, (20, 2)),
    ('wall-pilaster-cap', pilaster_cap, (30, 0)),
    ('wall-coping', coping, (24, 4)),
    ('wall-barrier', wall_barrier, (20, 4)),
    ('wall-fence', fence, (56, 2)),
    ('wall-fence-post', fence_post, (36, 0)),
    ('wall-parapet', parapet, (60, 4)),
    ('wall-drain', drain, (72, 0)),
    ('wall-stain', _decal('stain', 'top', 'the face, at the top middle of the streak (it hangs down)',
                          'under coping joints and where water leaves the top'), (2, 2)),
    ('wall-streak', _decal('streak', 'top', 'the face, at the top middle of the streak', 'under coping joints'), (2, 2)),
    ('wall-rust', _decal('rust', 'top', 'the face, at the top middle of the weep',
                         'under drains, lights and rail posts', far=False), (2, 0)),
    ('wall-patch-a', _decal('patch-a', 'middle', 'the face, at the middle of the patch', 'a repair, on plain concrete'), (2, 2)),
    ('wall-patch-b', _decal('patch-b', 'middle', 'the face, at the middle of the patch',
                            'paint rolled over something, within reach of the ground or the top'), (2, 2)),
    ('wall-patch-c', _decal('patch-c', 'middle', 'the face, at the middle of the patch',
                            'a damp bloom, low on the wall or under a joint'), (2, 2)),
    ('wall-grime', _decal('grime', 'foot', 'the face line at its lower edge, start end',
                          'end to end on the barrier top (y = 0.813)'), (2, 2)),
] + [(f'wall-{c["name"]}', _vine(c), (36, 4)) for c in CARDS] + [
    ('wall-slope', slope, (12, 2)),
    ('wall-slope-side', slope_side, (2, 2)),
    ('wall-light', light, (48, 2)),
    ('deck-fascia', deck_fascia, (14, 8)),
    ('deck-girder', deck_girder, (14, 6)),
]
