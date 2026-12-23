"""Atlanta's third set of landmarks: the mail-order warehouse on Ponce de Leon Avenue as it stands (its first model was in
atlanta_sites.py), what lies round it (the court, the avenue's steps, the roof, the trail and its old railway bridge)
and the shopping strip of 1939 further east with the picture house. atlanta.py merges the tables at the end.

  warehouse        the building: loads with the city (seen from miles off, on phones too)
  warehouse-yard   what only a passer-by sees: `lazy`, fetched when the player comes near (samples/shared/city-landmarks.js)
  marquee-row      the strip: `lazy` too

Sources, read and put in our own words; nothing traced, copied or downloaded, no name, logo or letter on any model:
  https://en.wikipedia.org/wiki/Ponce_City_Market                    built 1926 by Chicago architects, 2.1 million sq ft on
                                                                    16 acres, a farmers' market behind it until 1947, a
                                                                    neon sign and a fairground on its roof, beside the trail
  https://www.traditionalbuilding.com/projects/ponce-city-market    columns 20 ft apart, a neoclassical tower 227 ft high, steel
                                                                    windows, a 46,000 gallon water tank, a trestle to the
                                                                    trail, a plaza on North Avenue, enlarged twice by 1966
  https://www.ajc.com/lifestyles/from-sears-ponce-city-market-1926-present/qfwE5XOs9SrK6fW50iFZUI
                                                                    ten more storeys on the east wing and the parking deck
                                                                    in 1966, goods wagons at the back dock
  https://commons.wikimedia.org/wiki/Category:Ponce_City_Market     looked at, for the proportions told at each part below
  https://en.wikipedia.org/wiki/Plaza_Theatre_(Atlanta) and https://commons.wikimedia.org/wiki/Category:Plaza_Theatre_(Atlanta)
                                                                    the strip: opened in 1939, art deco, the first in the
                                                                    city with parking off the street, its marquee kept
Outlines: OpenStreetMap, through map/city.json, and for the warehouse the same data's Georgia extract.

The ground here falls by five metres from the avenue to the court and the trail runs on a bank, so what touches the
ground reads its height from atlanta_ponce_ground.json: the game's own ground (roads and walks laid), sampled every 4 m by
tools/checks/ground-at.mjs. Everything still goes on into the ground below it.
"""
import json
import math
import os

from materials import MILL
from mesh import Front, Mesh, RECESS, SOFFIT, circle, offset, opening, outline, outward
from models import bbox_centre, edges, local, records, turned
from shapes import loft
from atlanta_sites import DEEP, LV, awning, fascia, leaves, railing, rod, steps

# ---------------------------------------------------------------- the ground
_PATCHES = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'atlanta_ponce_ground.json')))


def ground(x, z):
    """The game's ground at a point of the bake frame, metres."""
    for g in _PATCHES:
        u, v = (x - g['x0']) / g['cell'], (z - g['z0']) / g['cell']
        if 0 <= u <= g['nx'] - 1 and 0 <= v <= g['nz'] - 1:
            i, k = min(int(u), g['nx'] - 2), min(int(v), g['nz'] - 2)
            h, n = g['h'], g['nx']
            a = h[k * n + i] * (1 - u + i) + h[k * n + i + 1] * (u - i)
            b = h[(k + 1) * n + i] * (1 - u + i) + h[(k + 1) * n + i + 1] * (u - i)
            return (a * (1 - v + k) + b * (v - k)) / 100
    raise ValueError(f'no ground sampled at {x}, {z}')


def meet(a, b, c, d):
    """Where the lines a-b and c-d cross."""
    ux, uz, vx, vz = b[0] - a[0], b[1] - a[1], d[0] - c[0], d[1] - c[1]
    t = ((c[0] - a[0]) * vz - (c[1] - a[1]) * vx) / (ux * vz - uz * vx)
    return (a[0] + ux * t, a[1] + uz * t)


# ---------------------------------------------------------------- 1. the mail-order warehouse
# From the pages above: 20 ft bays, a tower of 227 ft, the wings of the extensions. Seen in the photographs: the avenue's front
# is nine floors of dark red brick, a flat pier on every bay line and a steel window nearly as wide as the bay, thin
# spandrels, no stone but thin copings; it breaks into pavilions of three narrower bays (one at the east corner, one half
# way to the west end) that stand forward a little under parapets stepped up to the middle, and into higher shoulders
# beside the tower. The tower stands proud of the front, plain brick with two pairs of windows a floor; three floors over
# the roof a deep white cornice, then a storey with two round-headed windows a side in white frames, a white frieze, wide
# bracketed eaves, a low hipped roof of pale green copper, a small deck and a long pole with a flag. At its foot a white
# frontispiece with two tall arches up a flight of steps, and at its west corner a tall red neon blade (here without its
# letters: lit lozenges) over a teal board and a disc. The west wing is a floor lower; along the east wing's outside runs
# the open concrete parking deck of 1966, two floors lower than the brick. A steel framed roof sign faces south (here a
# row of lit shapes). Floors are 4.2 m here, so that nine of them and the tower come to the heights the pages give.
# The south and court sides stand a storey lower than the avenue: tall shop fronts where the docks were.
MILL_RING = [(2194.3, -1306.9), (2230.1, -1304.4), (2233.9, -1358.4), (2308.3, -1353.1), (2299.5, -1230.6), (2360.6, -1226.3),
             (2361.4, -1237.9), (2370.8, -1237.2), (2377.4, -1329.0), (2367.4, -1329.8), (2371.8, -1391.5), (2318.5, -1395.3),
             (2301.6, -1396.6), (2201.2, -1403.8)]
NW, NE, TE, TW = (2201.2, -1403.8), (2371.8, -1391.5), (2318.5, -1395.3), (2301.6, -1396.6)
W0, W1, IW, IE, E0, E1 = (2194.3, -1306.9), (2230.1, -1304.4), (2233.9, -1358.4), (2308.3, -1353.1), (2299.5, -1230.6), (2360.6, -1226.3)
DECK = [(2361.4, -1237.9), (2370.8, -1237.2), (2377.4, -1329.0), (2367.4, -1329.8)]
X1, X2 = meet(NW, W0, IW, IE), meet(E1, NE, IW, IE)     # where the court's north wall meets the outer walls, run on
FL, BASE = 4.2, ground(2308.0, -1404.0)                 # a floor; the ground at DOOR, where the game stands the models
BR, WH = 'BrickFine', 'GlazedWhite'
WIN = (MILL / 2 + 0.02, 1 - MILL / 2 - 0.02, 0.27, 0.93)   # the window painted in a cell of the brick tile (materials.brick)


def sash(F, s0, s1, y0, y1, d, k=0.86, nx=None, ny=None, at=0):
    """A steel window from the panes of the brick tile's window (nine across, four up; about half a metre a pane)."""
    x0, x1, v0, v1 = WIN
    nx, ny = nx or min(9, max(3, round((s1 - s0) / 0.5))), ny or min(4, max(1, round((y1 - y0) / 0.7)))
    u0, u1, w0, w1 = x0 + (x1 - x0) * at / 9, x0 + (x1 - x0) * (at + nx) / 9, v0, v0 + (v1 - v0) * ny / 4
    with F.m.shaded(k):
        F.m.face([F.P(s0, d, y0), F.P(s1, d, y0), F.P(s1, d, y1), F.P(s0, d, y1)], 'MillSash',
                 [(u0 / 2, w0 / 2), (u1 / 2, w0 / 2), (u1 / 2, w1 / 2), (u0 / 2, w1 / 2)])


def column_of(F, c, w, y0, y1, d=-0.02):
    """A column of windows in a plain wall, one a floor, as one quad: the window of the brick tile with the brick over it."""
    x0, x1, _, _ = WIN
    F.m.face([F.P(c - w / 2, d, y0), F.P(c + w / 2, d, y0), F.P(c + w / 2, d, y1), F.P(c - w / 2, d, y1)], 'BrickMill',
             [(x0 / 2, y0 / FL / 2), (x1 / 2, y0 / FL / 2), (x1 / 2, y1 / FL / 2), (x0 / 2, y1 / FL / 2)])


def coping(F, s0, s1, y, d0=-0.07, d1=0.45, h=0.2, sides='ftk'):
    F.slab(s0, s1, y, y + h, d0, d1, 'StoneTrim', sides)


def body(F, s0, s1, y0, floors, q, pitch=6.1, depth=0.35, top=1.4):
    """A stretch of the front from height y0 to `floors` floors, in bays, under a plain parapet `top` high. Detail: brick
    spandrels and stone sills with depth between the piers."""
    y1, n = floors * FL, max(1, round((s1 - s0) / pitch))
    cell = (s1 - s0) / n
    if q < 2:
        F.sheet([(s0, y0), (s1, y0), (s1, y1), (s0, y1)], 0.0, 'BrickMill', (s0, 0.0, cell, FL))
        F.sheet([(s0, y1), (s1, y1), (s1, y1 + top), (s0, y1 + top)], 0.0, BR)
        return
    F.m.pier_wall([F.at(s0), F.at(s1)], y0, y1, 'BrickMill', pitch, depth, closed=False, ends=True, share=MILL)
    F.slab(s0, s1, y1 - 0.25, y1 + top, 0.0, depth, BR, 'fb')
    coping(F, s0, s1, y1 + top, sides='ft' if q == 2 else 'ftk')
    F.slab(s0, s1, y1, y1 + top, 0.38, 0.4, BR, 'k')
    if q == 3:
        for k in range(round(y0 / FL), floors):
            y = k * FL
            if k > round(y0 / FL):
                lo, d = y - 0.07 * FL, 0.13
                with F.m.shaded(0.9):
                    F.sheet([(s0, lo), (s1, lo), (s1, y + 0.94), (s0, y + 0.94)], d, 'BrickMill')
                F.poly([(s0, depth, lo), (s1, depth, lo), (s1, d, lo), (s0, d, lo)], BR, SOFFIT)
            F.slab(s0, s1, y + 0.94, y + 1.06, 0.07, depth, 'StoneTrim', 'ft')


def stepped(F, parts, y0, d0, d1, q):
    """A brick parapet in steps: parts [(s0, s1, top)] from left to right, front at d0, back at d1, copings of stone."""
    for i, (a, b, y) in enumerate(parts):
        F.sheet([(a, y0), (b, y0), (b, y), (a, y)], d0, BR)
        if q < 1:
            continue
        F.slab(a, b, y0, y, d0, d1, BR, 'k')
        for j, s, side in ((i - 1, a, 'l'), (i + 1, b, 'r')):
            lo = parts[j][2] if 0 <= j < len(parts) else y0
            if lo < y - 0.01:
                F.slab(a, b, lo, y, d0, d1, BR, side)
        F.slab(a - 0.05, b + 0.05, y, y + 0.22, d0 - 0.08, d1 + 0.05, 'StoneTrim', 'fltr' if q > 1 else 't')


def pavilion(F, s0, s1, floors, q, y0=0.0, out=0.55, bays=3, lift=(1.6, 2.9, 4.0)):
    """Three narrower bays that stand `out` forward under a parapet that steps up to its middle."""
    y1, n = floors * FL, bays
    cell, w = (s1 - s0) / n, 2.1
    if q < 2:
        F.sheet([(s0, y0), (s1, y0), (s1, y1), (s0, y1)], -out, 'BrickMill', (s0, 0.0, cell, FL))
        F.slab(s0, s1, y0, y1 + lift[0], -out, 0.0, BR, 'lr')
    else:
        back = -out + 0.4
        with F.m.shaded(RECESS):
            F.sheet([(s0, y0), (s1, y0), (s1, y1), (s0, y1)], back, 'BrickMill', (s0, 0.0, cell, FL))
        for k in range(n + 1):
            a = min(max(s0 + k * cell - w / 2, s0), s1 - w * 0.75)
            b = a + (w * 0.75 if k in (0, n) else w)
            F.slab(a, b, y0, y1, -out, 0.0 if k in (0, n) else back, BR, 'flr')
        F.slab(s0, s1, y1 - 0.2, y1 + 0.1, -out, back, BR, 'fb')
        for k in range(1 if y0 == 0 else round(y0 / FL), floors) if q == 3 else range(0):
            y = k * FL
            with F.m.shaded(0.92):
                F.slab(s0, s1, y - 0.07 * FL, y + 0.94, -out + 0.1, back, BR, 'fb')
            F.slab(s0, s1, y + 0.94, y + 1.06, -out + 0.04, back, 'StoneTrim', 'ft')
    L, c = s1 - s0, (s0 + s1) / 2
    e = L * 0.17
    stepped(F, [(s0, s0 + e, y1 + lift[0]), (s0 + e, c - e, y1 + lift[1]), (c - e, c + e, y1 + lift[2]),
                (c + e, s1 - e, y1 + lift[1]), (s1 - e, s1, y1 + lift[0])], y1, -out, 0.45, q)
    if q >= 2:                                          # a stone band and a small attic window under the steps
        F.slab(s0 - 0.05, s1 + 0.05, y1 + 0.1, y1 + 0.35, -out - 0.12, -out, 'StoneTrim', 'fltb')
        sash(F, c - 0.9, c + 0.9, y1 + 1.0, y1 + 2.3, -out - 0.02, nx=3, ny=2)


def shoulder(F, s0, s1, floors, q, y0=0.0, top=4.2, cols=1, w=2.4):
    """A plain brick stretch with a column of windows or two, its parapet higher than the body's."""
    y1 = floors * FL
    F.sheet([(s0, y0), (s1, y0), (s1, y1 + top), (s0, y1 + top)], -0.12 if q > 1 else 0.0, BR)
    for k in range(cols if q else 0):
        column_of(F, s0 + (s1 - s0) * (k + 0.5) / cols, w, max(y0, FL), y1, -0.14 if q > 1 else -0.04)
    if q > 1:
        F.slab(s0, s1, y0, y1 + top, -0.12, 0.45, BR, 'lr')
        F.slab(s0, s1, y1, y1 + top, 0.4, 0.45, BR, 'k')
        F.slab(s0 - 0.05, s1 + 0.05, y1 + top, y1 + top + 0.22, -0.2, 0.5, 'StoneTrim', 'fltrk')
    elif q:
        F.slab(s0, s1, y1, y1 + top, 0.0, 0.45, BR, 'lrtk')


def foot_street(F, s0, s1, q, n=None, out=0.0):
    """The avenue's and the west side's ground floor, in the bays of the wall over it (n; `out` where that stands forward):
    a stone plinth, steel windows in brick between the piers, their sills over the walk (it climbs towards both ends)."""
    n = n or max(1, round((s1 - s0) / 6.1))
    cell = (s1 - s0) / n
    w, holes, foot = MILL * cell, [], []
    for k in range(n):
        a, b = s0 + k * cell + w / 2 + 0.35, s0 + (k + 1) * cell - w / 2 - 0.35
        p = F.at((a + b) / 2, -1.0)
        lo = max(1.0, ground(p[0] + F.m.origin[0], p[1] + F.m.origin[1]) - BASE + 0.9)
        foot.append(lo - 0.45)
        if lo < 2.7 and cell > 3.0:
            holes.append(opening(a, b, lo, 3.75))
    d = 0.12 - out
    if q == 3:
        F.wall(DEEP, FL, BR, holes, d=d, s0=s0, s1=s1)
        for h in holes:
            (a, lo), (b, _), hi = h[0][0], h[0][1], h[1][0][1]
            F.reveal(h, d, d + 0.28, BR, sill=False)
            sash(F, a, b, lo, hi, d + 0.28, ny=2 if hi - lo < 2 else 3)
            F.slab(a - 0.1, b + 0.1, lo - 0.16, lo, d - 0.08, d + 0.28, 'StoneTrim', 'ftb')
            F.slab(a - 0.1, b + 0.1, hi, hi + 0.3, d - 0.03, d, 'StoneTrim', 'fb')
    else:
        F.sheet([(s0, DEEP), (s1, DEEP), (s1, FL), (s0, FL)], d, BR)
        for h in holes:
            sash(F, h[0][0][0], h[0][1][0], h[0][0][1], h[1][0][1], d - 0.03)
    for k in range(n + 1):
        s = min(max(s0 + k * cell - w / 2, s0), s1 - w)
        F.slab(s, s + w, DEEP, FL, -out, d, BR, 'flr')
    for k in range(n):
        F.slab(s0 + k * cell, s0 + (k + 1) * cell, DEEP, foot[k], -out - 0.12, -out, 'StoneTrim', 'ft' if q == 2 else 'fltr')
    if out:
        F.slab(s0, s1, DEEP, FL, -out, 0.0, BR, 'lr')


def foot_shops(F, s0, s1, q, pitch=6.1, head=3.3, docks=()):
    """The lower side's shop fronts, where the goods docks were: tall glass behind brick piers, a steel transom, a riser
    that follows the ground. docks: bays kept as docks, a ribbed shutter over a concrete platform."""
    n = max(1, round((s1 - s0) / pitch))
    cell = (s1 - s0) / n
    w, depth = MILL * cell, 0.7
    with F.m.shaded(RECESS):
        F.sheet([(s0, DEEP), (s1, DEEP), (s1, head), (s0, head)], depth, 'GlassDark')
    for k in range(n + 1):
        s = min(max(s0 + k * cell - w / 2, s0), s1 - w)
        F.slab(s, s + w, DEEP, head, 0.0, depth, BR, 'flr')
    F.slab(s0, s1, head, FL, 0.0, depth, BR, 'fb')
    for k in range(n):
        a, b = s0 + k * cell + w / 2, s0 + (k + 1) * cell - w / 2
        p = F.at((a + b) / 2, -1.0)
        g = ground(p[0] + F.m.origin[0], p[1] + F.m.origin[1]) - BASE
        if k in docks:
            F.slab(a, b, DEEP, g + 1.15, -1.5, depth, 'Concrete2', 'fltr')
            F.slab(a + 0.2, b - 0.2, g + 1.15, head - 0.5, depth - 0.12, depth, 'ScreenSteel', 'f')
        else:
            F.slab(a, b, DEEP, g + 0.5, depth - 0.12, depth, 'SteelSash', 'ft')
        F.slab(a, b, 1.6, 1.78, depth - 0.12, depth, 'SteelSash', 'ftb' if q == 3 else 'f')


def tank(m, c, r, y0, h, q):
    """The timber water tank on its steel stand: staves under a low cone; in the detail its hoops, the stand's braces."""
    fine, segs = q == 3, 16 if q == 3 else 10 if q == 2 else 6
    yb = y0 + 4.6
    legs = [(c[0] + i * r * 0.62, c[1] + j * r * 0.62) for i, j in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
    if q >= 1:
        for p in legs:
            m.beam((p[0], y0, p[1]), (p[0], yb, p[1]), 0.3, 'SteelSash')
        m.cap(outward(circle(c, r, segs)), yb, 'TankWood', up=False)
    for a, b in zip(legs, legs[1:] + legs[:1]) if fine else ():
        rod(m, (a[0], y0 + 0.2, a[1]), (b[0], yb - 0.2, b[1]), 0.09, 'SteelSash')
        rod(m, (b[0], y0 + 0.2, b[1]), (a[0], yb - 0.2, a[1]), 0.09, 'SteelSash')
    m.lathe([(r, yb if q >= 1 else y0), (r, yb + h)], c, segs, 'TankWood', smooth=q >= 2, close_top=False)
    m.lathe([(r * 1.07, yb + h), (0.0, yb + h + r * 0.5)], c, segs, 'SteelSash', smooth=False)
    for f in (0.08, 0.3, 0.52, 0.74, 0.94) if fine else ():
        m.lathe([(r + 0.04, yb + h * f), (r + 0.04, yb + h * f + 0.12)], c, segs, 'SteelSash', close_top=False)


def mill_tower(m, q):
    """The tower: a plain brick shaft with two columns of windows a side, the white cornice, the storey with the round
    heads, the frieze and the wide eaves, the hipped roof, its deck and the pole."""
    near, fine = q >= 2, q == 3
    ring = outward(local(records('Ponce City Market')[0]['p'], m.origin))
    BAND, BEL, FRZ, EAV, TOP = 52.4, 54.0, 62.6, 64.1, 68.6
    for a, b, L, mid, o in edges(ring):
        F = Front(m, a, b)
        front = o[1] < -0.7
        lo, hi = (3 if front else 10) * FL, 12 * FL      # behind the front the wings hide the shaft
        cols = [(L * f - 1.55, L * f + 1.55) for f in (0.29, 0.71)]
        foot = 8.4 if front and near else DEEP
        if foot > 0:                                    # the way in is cut out: the frontispiece fills it
            for s0, s1 in ((0.0, L / 2 - 4.0), (L / 2 + 4.0, L)):
                F.sheet([(s0, DEEP), (s1, DEEP), (s1, foot), (s0, foot)], 0.0, BR)
        if fine:                                        # the windows in slots, a pier between, brick at every floor
            F.wall(foot, BAND, BR, [opening(s0, s1, lo, hi) for s0, s1 in cols])
            for s0, s1 in cols:
                F.reveal(opening(s0, s1, lo, hi), 0.0, 0.3, BR, sill=False)
                with m.shaded(0.86):
                    column_of(F, (s0 + s1) / 2, s1 - s0, lo, hi, 0.3)
                for k in range(round(lo / FL), 12):
                    F.slab(s0, s1, k * FL - 0.07 * FL if k * FL > lo + 1 else lo, k * FL + 0.94, 0.06, 0.3, BR, 'fb')
                    F.slab(s0, s1, k * FL + 0.94, k * FL + 1.06, -0.04, 0.3, 'StoneTrim', 'ft')
        else:
            F.sheet([(0.0, foot), (L, foot), (L, BAND), (0.0, BAND)], 0.0, BR)
            for s0, s1 in cols if q else ():
                column_of(F, (s0 + s1) / 2, s1 - s0, lo, hi - 0.1)
        holes = [opening(L * f - 1.35, L * f + 1.35, BEL + 1.5, FRZ - 1.0, True, 8 if fine else 6 if near else 4) for f in (0.3, 0.7)]
        if near:
            F.wall(BEL, FRZ, BR, holes)
            for h, f in zip(holes, (0.3, 0.7)):
                c = L * f
                F.reveal(h, -0.14, 0.55, WH, 'GlassDark')
                F.frame(h, 0.42, 0.14, WH)
                F.slab(c - 1.95, c + 1.95, BEL + 1.1, BEL + 1.5, -0.35, 0.0, WH, 'fltrb')
                if fine:
                    F.bars(h, 0.5, WH, [c - 0.45, c + 0.45], [BEL + 3.2, FRZ - 2.35], 0.09, 0.08)
                    F.slab(c - 0.28, c + 0.28, FRZ - 1.12, FRZ - 0.35, -0.3, 0.0, WH, 'flrtb')
                    for s in (-1.95, 1.55):             # the imposts, brackets under the sill
                        F.slab(c + s, c + s + 0.4, FRZ - 2.5, FRZ - 2.2, -0.26, -0.14, WH, 'flrtb')
                        F.slab(c + s, c + s + 0.4, BEL + 0.6, BEL + 1.1, -0.28, 0.0, WH, 'flrb')
        else:
            F.sheet([(0.0, BEL), (L, BEL), (L, FRZ), (0.0, FRZ)], 0.0, BR)
            for h in holes:
                F.sheet(outline(opening(h[0][0][0] - 0.4, h[0][1][0] + 0.4, BEL + 1.1, FRZ - 0.6, q > 0, 4)), -0.03, WH if q else 'GlassDark')
                if q:
                    F.sheet(outline(h), -0.06, 'GlassDark')
        for k in range(9) if fine else ():               # the brackets under the eaves
            s = L * (k + 0.5) / 9
            F.slab(s - 0.18, s + 0.18, EAV - 0.75, EAV, -1.35, 0.0, WH, 'flrb')
    if near:
        m.ledge(ring, BAND - 0.1, BAND + 0.8, 0.3, WH)
        m.ledge(ring, BAND + 0.8, BAND + 1.25, 0.8, WH)
        m.ledge(ring, BAND + 1.25, BEL, 0.25, WH)
        m.ledge(ring, FRZ, FRZ + 0.35, 0.3, WH)
        m.ledge(ring, FRZ + 0.35, EAV, 0.12, WH, over=False)
    else:
        m.wall(offset(ring, 0.4), BAND, BEL, WH)
        m.wall(ring, FRZ, EAV, WH)
    eaves = offset(ring, 1.75)
    m.prism(eaves, EAV, EAV + 0.5, WH, bottom=True)
    c = (sum(p[0] for p in ring) / 4, sum(p[1] for p in ring) / 4)
    deck = [(c[0] + (p[0] - c[0]) * 0.16, c[1] + (p[1] - c[1]) * 0.16) for p in eaves]
    loft(m, offset(ring, 1.6), EAV + 0.5, deck, TOP, 'CopperPale')
    m.prism(offset(deck, 0.25), TOP - 0.05, TOP + 0.45, 'CopperGreen', bottom=near)
    if fine:
        r = offset(deck, 0.1)
        railing(m, [(p[0], TOP + 0.45, p[1]) for p in r + r[:1]], 1.0, 'SteelSash', 0.08, every=1.6)
    rod(m, (c[0], TOP + 0.4, c[1]), (c[0], WAREHOUSE_TOP, c[1]), 0.3 if near else 0.4, 'Steel')
    if q:                                               # the flag, out to the north-east: two plain fields of our own
        x0, z0, y1, n = c[0], c[1], WAREHOUSE_TOP - 0.5, 3 if near else 1
        P = lambda f, y: (x0 + 4.6 * f, y + (0.25 * math.sin(f * 5.0) if near else 0.0), z0 - 2.6 * f + (0.5 * math.sin(f * 6.0) if near else 0.0))
        for k in range(n):
            f0, f1 = k / n, (k + 1) / n
            for lo, hi, mt in ((y1 - 1.5, y1, 'CanvasGreen'), (y1 - 3.0, y1 - 1.5, 'BoardIvory')):
                quad = [P(f0, lo), P(f1, lo), P(f1, hi), P(f0, hi)]
                m.poly(quad, mt)                        # (a hand between its two faces: back to back they share every
                m.poly([(x + 0.05, y, z + 0.09) for x, y, z in quad[::-1]], mt)     # edge, and the cluster build folds them away)
    return ring


WAREHOUSE_TOP = 81.0


def frontispiece(m, F, q):
    """The tower's foot on the avenue: a white stone front with two tall arches over a landing, a blank band and a cornice."""
    c, h, y0 = F.L / 2, 8.4, 1.05
    s0, s1, out = c - 5.0, c + 5.0, 0.4
    if q < 2:
        F.slab(s0, s1, DEEP, h, -out, 0.0, WH, 'fltr')
        for sg in (-1, 1):
            F.sheet(outline(opening(c + sg * 2.15 - 1.35, c + sg * 2.15 + 1.35, y0, 6.4, True, 4)), -out - 0.03, 'GlassDark')
        return
    segs = 10 if q == 3 else 6
    holes = [opening(c + sg * 2.15 - 1.4, c + sg * 2.15 + 1.4, y0, 6.5, True, segs) for sg in (-1, 1)]
    F.wall(DEEP, h, WH, holes, d=-out, s0=s0, s1=s1)
    F.slab(s0, s1, DEEP, h, -out, 0.0, WH, 'lr')
    for i, o in enumerate(holes):
        F.reveal(o, -out - (0.1 if q == 3 else 0.0), 0.5, WH, 'GlassDark', sill=False)
        cc = c + (-2.15 if i == 0 else 2.15)
        if q == 3:
            F.frame(o, 0.3, out + 0.1, WH)
            F.bars(o, 0.5, 'BronzeDark', [cc - 0.47, cc + 0.47], [3.7, 5.1], 0.09, 0.1)
            leaves(F, 3, cc, 1, y0, 0.48, 2.5, 2.55)
            F.slab(cc - 0.2, cc + 0.2, 6.4, 7.05, -out - 0.22, -out, WH, 'flrtb')
    if q == 3:
        for s in (s0 + 0.35, c, s1 - 0.35):             # flat pilasters, a blank band between them and the cornice
            F.slab(s - 0.3, s + 0.3, DEEP, 7.1, -out - 0.14, -out, WH, 'flr')
            F.slab(s - 0.38, s + 0.38, 7.1, 7.35, -out - 0.22, -out, WH, 'flrtb')
        F.slab(s0 + 1.0, s1 - 1.0, 7.5, 8.05, -out - 0.06, -out, 'BoardIvory', 'fltrb')
    F.slab(s0 - 0.25, s1 + 0.25, h - 0.05, h + 0.4, -out - 0.45, 0.0, WH, 'fltrb')
    F.slab(s0, s1, DEEP, y0, -out - 1.7, -out, 'StoneTrim', 'fltr')          # the landing and the steps down to the walk
    steps(F, s0 + 1.2, s1 - 1.2, y0 - 0.16, -out - 1.7, 5)
    F.slab(s0 + 0.1, s1 - 0.1, y0, y0 + 0.01, 0.0, 1.2, 'StoneTrim', 't')
    for s in (s0 + 0.1, s1 - 0.7) if q == 3 else ():      # the walls beside the steps, a lamp on each
        F.slab(s, s + 0.6, DEEP, y0 + 0.75, -out - 3.5, -out - 1.7, 'StoneTrim', 'fltrk')
        rod(m, F.P(s + 0.3, -out - 3.1, y0 + 0.75), F.P(s + 0.3, -out - 3.1, y0 + 2.6), 0.12, 'PaintBlack')
        c = F.at(s + 0.3, -out - 3.1)
        m.lathe([(0.0, y0 + 2.55), (0.27, y0 + 2.75), (0.27, y0 + 3.0), (0.0, y0 + 3.2)], c, 8, 'GlowWarm', smooth=True, close_top=False)


def blade(m, F, s, q, y0=13.0, y1=30.5):
    """The tall neon blade at the tower's west corner: a red box with a hood of three bent bands, a teal board and a disc
    under it. Letters in life; here a column of lit lozenges between two tubes, on both faces."""
    B = Front(m, F.at(s, -0.5), F.at(s, -3.5))            # a line out from the wall; seen from the east and from the west
    L, t = B.L, 0.35
    B.slab(0.0, L, y0, y1, -t, t, 'CanopyRed', 'fltrbk')
    if q < 1:
        return
    B.slab(-0.25, L + 0.25, y0 - 2.6, y0 - 0.4, -t - 0.1, t + 0.1, 'TileTurquoise', 'fltrbk')
    faces = ((-t, 1), (t, -1))
    for d, sg in faces if q >= 2 else ():
        def put(pts, mat, off):
            ps = [B.P(u, d - sg * off, y) for u, y in pts]
            m.poly(ps if sg > 0 else ps[::-1], mat)
        for a, b in ((0.18, 0.32), (L - 0.32, L - 0.18)):  # the tubes up both sides
            put([(a, y0 + 0.4), (b, y0 + 0.4), (b, y1 - 0.3), (a, y1 - 0.3)], 'GlowRed', 0.05)
        n = 5
        for k in range(n):
            y, r = y0 + (y1 - y0) * (k + 0.5) / n, 0.95
            put([(L / 2, y - r * 1.25), (L / 2 + r, y), (L / 2, y + r * 1.25), (L / 2 - r, y)], 'GlowWhite', 0.05)
            if q == 3:
                put([(L / 2, y - r * 0.8), (L / 2 + r * 0.62, y), (L / 2, y + r * 0.8), (L / 2 - r * 0.62, y)], 'CanopyRed', 0.07)
        c, r, seg = (L / 2, y0 - 3.6), 1.15, 14 if q == 3 else 8   # the disc
        put([(c[0] + r * math.cos(2 * math.pi * k / seg), c[1] + r * math.sin(2 * math.pi * k / seg)) for k in range(seg)], 'ClockFace', 0.2)
        for j in range(3) if q == 3 else ():              # the hood: three bands bent over the top towards the street
            r0, r1, sg2 = 1.1 + 0.75 * j, 1.55 + 0.75 * j, 6
            for k in range(sg2):
                a0, a1 = math.pi * k / sg2 / 2, math.pi * (k + 1) / sg2 / 2
                put([(r0 * math.sin(a0) + 0.2, y1 + 0.1 + r0 * math.cos(a0)), (r1 * math.sin(a0) + 0.2, y1 + 0.1 + r1 * math.cos(a0)),
                     (r1 * math.sin(a1) + 0.2, y1 + 0.1 + r1 * math.cos(a1)), (r0 * math.sin(a1) + 0.2, y1 + 0.1 + r0 * math.cos(a1))][::-1], 'GlowWarm' if j == 1 else 'SteelBright', 0.0)
    if q == 3:
        for y in (y0 + 1.0, y1 - 1.0, y0 - 1.5):
            rod(m, B.P(0.0, 0.0, y), F.P(s, 0.0, y), 0.16, 'SteelSash')


def parking_deck(m, q):
    """The open concrete deck of 1966 along the east wing's outside: floor edges and parapets between slim columns."""
    ring = outward(local(DECK, m.origin))
    lv, C = 7, 'Concrete2'
    H = lv * FL
    for a, b, L, mid, o in edges(ring):
        if o[0] < -0.7:
            continue
        F = Front(m, a, b)
        with m.shaded(0.55):
            if q:
                F.sheet([(0.0, DEEP), (L, DEEP), (L, H), (0.0, H)], 0.9, 'ConcreteDark')
            else:                                       # from afar the open floors are bands between the parapets, all on one plane
                for k in range(0, lv - 1, 3):
                    F.sheet([(0.0, k * FL + 0.95), (L, k * FL + 0.95), (L, (k + 3) * FL - 0.35), (0.0, (k + 3) * FL - 0.35)], 0.0, 'ConcreteDark')
                F.sheet([(0.0, (lv - 1) * FL + 0.95), (L, (lv - 1) * FL + 0.95), (L, H), (0.0, H)], 0.0, 'ConcreteDark')
        with m.shaded(0.78):
            for k in range(0, lv + 1, 1 if q else 3):
                y = k * FL
                F.slab(0.0, L, y - 0.35 if k else DEEP, y + 0.95, 0.0, 0.9, C, 'f' if q < 2 else 'ftb')
            n = max(1, round(L / 9.2))
            for k in range(n + 1) if q >= 2 else ():
                s = min(max(L * k / n - 0.35, 0.0), L - 0.7)
                F.slab(s, s + 0.7, DEEP, H, -0.12, 0.9, C, 'flr')
    with m.shaded(0.8):
        m.cap(ring, H, 'Roof')


def roof_sign(m, a, b, y, q):
    """The big sign that looks south over the court: a steel frame on the roof with a row of lit shapes, discs and
    lozenges by turns, between two tubes (letters in life)."""
    F = Front(m, a, b)
    L, n = F.L, 13
    B = 'SteelSash'
    if q < 1:
        return
    for yy in (y + 2.6, y + 7.4):
        F.slab(0.0, L, yy, yy + 0.22, -0.1, 0.1, 'GlowWarm', 'fk' if q < 2 else 'ftbk')
    for k in range(n):
        s, r, yc = L * (k + 0.5) / n, 1.75, y + 5.1
        seg = (4 if k % 2 else 10 if q == 3 else 6) if q >= 2 else 4
        pts = [(s + r * math.sin(2 * math.pi * i / seg), yc - (1.12 if seg == 4 else 1.0) * r * math.cos(2 * math.pi * i / seg)) for i in range(seg)]
        F.sheet(pts, -0.12, 'ScreenC')
        F.sheet(pts[::-1], 0.12, B)
        if q == 3:
            inner = [(s + (p[0] - s) * 0.55, yc + (p[1] - yc) * 0.55) for p in pts]
            F.sheet(inner, -0.16, 'PaintBlack')
    for k in range(n + 1) if q >= 2 else ():
        s = L * k / n
        rod(m, F.P(s, 0.2, y), F.P(s, 0.2, y + 7.7), 0.16, B)
        if q == 3:
            rod(m, F.P(s, 3.4, y), F.P(s, 0.2, y + 5.6), 0.12, B)
    for yy in (y + 1.4, y + 4.0, y + 6.2) if q == 3 else ():
        rod(m, F.P(0.0, 0.3, yy), F.P(L, 0.3, yy), 0.12, B)


def warehouse(lod):
    q = LV[lod]
    near = q >= 2
    m = Mesh()
    m.origin = O = ORIGINS['warehouse']
    m.grade = (0.0, 0.84, 40.0, 1.0)
    at = lambda p: (p[0] - O[0], p[1] - O[1])
    line = lambda a, b: Front(m, at(a), at(b))
    lo = FL if near else 0.0
    n9, n8 = 9, 8

    def skirt(F, s0=0.0, s1=None):
        if not near:
            F.sheet([(s0, DEEP), (F.L if s1 is None else s1, DEEP), (F.L if s1 is None else s1, 0.0), (s0, 0.0)], 0.0, BR)
    # the avenue, east of the tower and west of it
    F = line(NE, TE)
    L = F.L
    pavilion(F, 0.0, 18.3, n9, q, lo)
    body(F, 18.3, L - 5.0, lo, n9, q)
    shoulder(F, L - 5.0, L, n9, q, lo)
    skirt(F)
    if near:
        foot_street(F, 0.0, 18.3, q, 3, 0.55)
        foot_street(F, 18.3, L - 5.0, q)
        foot_street(F, L - 5.0, L, q, 1, 0.12)
    F = line(TW, NW)
    L = F.L
    shoulder(F, 0.0, 5.0, n9, q, lo)
    body(F, 5.0, 53.8, lo, n9, q)
    pavilion(F, 53.8, 72.1, n9, q, lo)
    body(F, 72.1, L, lo, n9, q)
    skirt(F)
    if near:
        foot_street(F, 0.0, 5.0, q, 1, 0.12)
        foot_street(F, 5.0, 53.8, q)
        foot_street(F, 53.8, 72.1, q, 3, 0.55)
        foot_street(F, 72.1, L, q)
    # the west side: the north block, then the lower wing
    F = line(NW, W0)
    s = math.dist(NW, X1)
    body(F, 0.0, s, lo, n9, q)
    body(F, s, F.L, lo, n8, q)
    skirt(F)
    if near:
        foot_street(F, 0.0, s, q)
        foot_street(F, s, F.L, q)
    # the lower side: the west wing's end, the court, the east wing's end
    for a, b, floors, ends in ((W0, W1, n8, 0), (W1, IW, n8, 0), (IW, IE, n9, 0), (IE, E0, n9, 0), (E0, E1, n9, 1)):
        F = line(a, b)
        w = 4.6 if ends else 0.0
        body(F, w, F.L - w, lo, floors, q)
        if ends:                                        # brick towers at the corners of the south end
            shoulder(F, 0.0, w, floors, q, lo, 3.0, 0)
            shoulder(F, F.L - w, F.L, floors, q, lo, 3.0, 0)
        skirt(F)
        if near:
            foot_shops(F, w, F.L - w, q)
            if ends:
                F.sheet([(0.0, DEEP), (w, DEEP), (w, FL), (0.0, FL)], -0.12, BR)
                F.sheet([(F.L - w, DEEP), (F.L, DEEP), (F.L, FL), (F.L - w, FL)], -0.12, BR)
    F = line(E1, NE)
    d0, d1 = math.dist(E1, DECK[0]), math.dist(E1, DECK[3])
    body(F, 0.0, d0, lo, n9, q)
    body(F, d0, d1, 7 * FL, n9, q)
    body(F, d1, F.L - 12.4, lo, n9, q)
    shoulder(F, F.L - 12.4, F.L, n9, q, lo, 1.6, 2)
    skirt(F, 0.0, d0)
    skirt(F, d1)
    if near:
        foot_shops(F, 0.0, d0, q)
        foot_shops(F, d1, F.L - 12.4, q, docks=(1, 2, 3, 5, 6))
        foot_street(F, F.L - 12.4, F.L, q, 2, 0.12)
    parking_deck(m, q)
    # the north block over the lower wing's roof; the roofs behind their parapets
    body(line(X1, IW), 0.0, math.dist(X1, IW), n8 * FL, n9, q)
    RN, RW = n9 * FL, n8 * FL
    top = 0.0 if near else 1.4
    with m.shaded(0.72):
        m.cap(outward([at(p) for p in (NW, NE, X2, E1, E0, IE, IW, X1)]), RN + top, 'Roof')
        m.cap(outward([at(p) for p in (X1, IW, W1, W0)]), RW + top, 'Roof')
    # stair and lift towers, the plant on the roofs
    T = turned(math.atan2(12.3, 170.6))
    houses = ((-88.0, 8.0, 4.6, 4.0, RN, 44.4), (-40.0, 24.0, 5.0, 5.4, RN, 45.4), (36.0, 8.0, 4.6, 5.0, RN, 44.4), (54.0, 50.0, 5.2, 4.4, RN, 45.4),
                               (12.0, 36.0, 4.4, 4.4, RN, 44.0), (30.0, 143.0, 6.0, 4.4, RN, 43.6), (-92.0, 78.0, 4.4, 5.0, RW, 39.6), (28.0, 96.0, 4.0, 9.0, RN, 40.6))
    for x, z, hx, hz, y, h in houses if q else houses[1:7:4]:
        b = outward([T(x + i * hx, z + j * hz) for i, j in ((-1, -1), (1, -1), (1, 1), (-1, 1))])
        m.prism(b, y, h, BR, top='Roof')
        if near:
            m.ledge(b, h - 0.3, h, 0.12, 'StoneTrim')
    if q:
        tank(m, T(50.0, 28.0), 3.3, RN, 5.4, q)
    roof_sign(m, T(-66.0, 35.0), T(-14.0, 35.0), RN, q)
    ring = mill_tower(m, q)
    a, b = next((e[0], e[1]) for e in edges(ring) if e[4][1] < -0.7)
    F = Front(m, a, b)
    frontispiece(m, F, q)
    blade(m, F, F.L - 1.3, q)
    return m


# ---------------------------------------------------------------- 2. what lies round the warehouse
# Told by the pages above: a trestle from the building to the trail, a plaza, the roof with its garden, beer garden and
# fairground, the shed the goods wagons drew up to. Seen in the photographs: the trail (a pale concrete path between
# grasses and black steel railings) crosses the avenue on an old railway bridge, riveted plate girders painted pale grey on
# slim steel bents between concrete abutments; in the court a single-storey hall with a planted roof and tall openings,
# steel canopies on both sides of it, flag masts and lights strung across. The map's trail stops at the avenue's two kerbs
# and its ground has no bank there, so the bank is ours: two ramps between concrete walls, painted with shapes of our own.
# The rides and the painting are invented; so is every colour on the banners.
DOOR = (2308.0, -1404.0)                                # the foot of the tower's steps: both models stand at its ground
TRAIL = [(2413.8, -1343.4), (2400.5, -1404.6), (2393.8, -1436.8), (2388.1, -1464.1), (2385.7, -1480.3)]
UNDER = 33.2 - BASE                                     # the girders' underside: 4.6 m and more over the avenue
PATH = UNDER + 0.45
HALL = [(2241.0, -1303.2), (2243.1, -1330.3), (2292.5, -1326.5), (2290.4, -1299.3)]
SHED = ((2393.0, -1326.0), (2411.2, -1239.6))           # its middle line, 7 m wide; the map's runs on to the trestle
YARD_TOP = 54.0


def gy(x, z):
    """The ground at a point of the bake frame in the height the models of this block are built in."""
    return ground(x, z) - BASE


def along(pts, t):
    """The point t metres along a line of points, and its direction there."""
    for a, b in zip(pts, pts[1:]):
        L = math.dist(a, b)
        if t <= L or b is pts[-1]:
            return (a[0] + (b[0] - a[0]) * t / L, a[1] + (b[1] - a[1]) * t / L), ((b[0] - a[0]) / L, (b[1] - a[1]) / L)
        t -= L


def ramp(end, n):
    """The bank of one end of the bridge in n lengths: [(left, right, height of the path)] from its foot up to the
    abutment; end 0 the south one, 1 the north one."""
    pts = TRAIL[:2] if end == 0 else TRAIL[:1:-1]
    L = sum(math.dist(a, b) for a, b in zip(pts, pts[1:]))
    out = []
    for k in range(n + 1):
        t = k / n
        c, d = along(pts, L * t)
        lo = gy(*pts[0]) - 0.02
        rise = t * t * (3 - 2 * t) * 0.35 + t * 0.65       # a slope eased at both ends
        side = [(c[0] + sg * d[1] * 3.0, c[1] - sg * d[0] * 3.0) for sg in (1, -1)]
        out.append((side[0], side[1], max(lo + (PATH - lo) * rise, max(gy(*q) for q in side) + 0.05 if t < 1 else PATH)))
    return out


def bank_solids():
    """The banks as steps a walker can climb, the deck between them (a solid that hangs: `from`), the bents."""
    out = []
    for end, n in ((0, 26), (1, 15)):
        R = ramp(end, n)
        for a, b in zip(R, R[1:]):
            out.append(dict(p=[a[0], b[0], b[1], a[1]], h=round((a[2] + b[2]) / 2, 2)))
    s, n = ramp(0, 1)[1], ramp(1, 1)[1]
    out.append(dict(p=[s[0], s[1], n[0], n[1]], h=round(PATH, 2), **{'from': round(UNDER, 2)}))
    for t in BENTS:
        for c in bent(t):
            out.append(dict(p=[(c[0] + i * 0.3, c[1] + j * 0.3) for i, j in ((-1, -1), (1, -1), (1, 1), (-1, 1))], h=round(UNDER, 2)))
    return out


BENTS = (4.2, 28.6)                                     # metres along the span: at the two kerbs


def bent(t):
    c, d = along(TRAIL[1:3], t)
    return [(c[0] + sg * d[1] * 2.6, c[1] - sg * d[0] * 2.6) for sg in (1, -1)]


MURAL = ('TileTurquoise', 'BoardIvory', 'CanopyRed', 'GoldTrim', 'DecoBlue', 'CanvasSand')


def painting(F, s0, s1, lo, hi, n, seed, d=-0.03):
    """A painted wall: bands of colour that run on in waves, a disc or two over them. lo, hi: its foot and its head at s."""
    ph = [seed * 1.7, seed * 0.6 + 2.0, seed * 2.3 + 4.0]
    cut = lambda i, u: (0.0, 0.30 + 0.13 * math.sin(u * 5.2 + ph[0]), 0.56 + 0.12 * math.sin(u * 7.3 + ph[1]),
                        0.80 + 0.09 * math.sin(u * 4.1 + ph[2]), 1.0)[i]
    Y = lambda i, s: lo(s) + (hi(s) - lo(s)) * cut(i, s / 9.0)
    for k in range(n):
        a, b = s0 + (s1 - s0) * k / n, s0 + (s1 - s0) * (k + 1) / n
        for i in range(4):
            F.sheet([(a, Y(i, a)), (b, Y(i, b)), (b, Y(i + 1, b)), (a, Y(i + 1, a))], d, MURAL[(i + seed) % 6])
    for f, r in ((0.3, 0.8), (0.74, 0.55)):
        c = s0 + (s1 - s0) * f
        y = (lo(c) + hi(c)) / 2 + 0.3
        r = min(r, (hi(c) - lo(c)) * 0.32)
        F.sheet([(c + r * math.cos(2 * math.pi * k / 12), y + r * math.sin(2 * math.pi * k / 12)) for k in range(12)], d - 0.02, MURAL[(seed + 4) % 6])


def tuft(m, x, z, y, r=0.42, h=0.95, mat='CanvasSand'):
    """A clump of tall grass: a sheaf that opens above its foot and closes to a plume."""
    c = (x - m.origin[0], z - m.origin[1])
    with m.shaded(0.85):
        m.lathe([(r * 0.3, y - 0.15), (r * 0.8, y + h * 0.5), (r * 0.62, y + h * 0.8), (0.0, y + h * 1.15)], c, 5, mat, smooth=True, close_top=False)


def shrub(m, x, z, y, r=0.8, k=1.0):
    c = (x - m.origin[0], z - m.origin[1])
    with m.shaded(k):
        m.lathe([(r * 0.7, y - 0.1), (r, y + r * 0.7), (r * 0.55, y + r * 1.35), (0.0, y + r * 1.5)], c, 6, 'Field', smooth=True, close_top=False)


def hoop(m, a, y, d, h=0.85, w=0.75):
    """A bicycle stand: one bent tube."""
    p = lambda f, yy: (a[0] + d[0] * w * f - m.origin[0], yy, a[1] + d[1] * w * f - m.origin[1])
    rod(m, p(-0.5, y - 0.2), p(-0.5, y + h), 0.07, 'SteelBright')
    rod(m, p(-0.5, y + h), p(0.5, y + h), 0.07, 'SteelBright')
    rod(m, p(0.5, y + h), p(0.5, y - 0.2), 0.07, 'SteelBright')


def parasol(m, x, z, y, mat, r=1.35):
    c = (x - m.origin[0], z - m.origin[1])
    rod(m, (c[0], y - 0.1, c[1]), (c[0], y + 2.5, c[1]), 0.07, 'SteelSash')
    m.lathe([(r, y + 2.15), (0.0, y + 2.75)], c, 6, mat, smooth=False)
    m.cap(outward(circle(c, r, 6)), y + 2.15, mat, up=False)
    m.cylinder(c, 0.45, y + 0.68, y + 0.74, 6, 'BoardIvory')


def lamp(m, x, z, y, h=4.2):
    c = (x - m.origin[0], z - m.origin[1])
    rod(m, (c[0], y - 0.3, c[1]), (c[0], y + h, c[1]), 0.13, 'PaintBlack', 4)
    m.lathe([(0.05, y + h), (0.3, y + h + 0.25), (0.22, y + h + 0.55), (0.0, y + h + 0.62)], c, 7, 'GlowWarm', smooth=True, close_top=False)


def rail_line(m, pts, q, mat='PaintBlack', h=1.1, every=3.0, rails=(1.0, 0.55, 0.15)):
    """A railing along points of the bake frame (x, z, y)."""
    if q == 3:
        railing(m, [(x - m.origin[0], y, z - m.origin[1]) for x, z, y in pts], h, mat, 0.06, rails, every)


def bridge(m, q):
    """The trail over the avenue: the two banks between their walls, the girders on their bents, the railings."""
    O = m.origin
    at = lambda p: (p[0] - O[0], p[1] - O[1])
    P3 = lambda p, y: (p[0] - O[0], y, p[1] - O[1])
    for end, n in ((0, (3, 5, 9, 26)[q]), (1, (2, 3, 6, 15)[q])):
        R = ramp(end, n)
        for a, b in zip(R, R[1:]):
            quad = [P3(a[0], a[2]), P3(a[1], a[2]), P3(b[1], b[2]), P3(b[0], b[2])]
            with m.shaded(0.72):
                m.poly(quad, 'Concrete2')
            for i, (p, r) in ((0, (b, a)), (1, (a, b))):
                F = Front(m, at(p[i]), at(r[i]))         # each wall seen from outside, a kerb on its head
                with m.shaded(0.78):
                    F.sheet([(0.0, DEEP), (F.L, DEEP), (F.L, r[2] + 0.25), (0.0, p[2] + 0.25)], 0.0, 'Concrete2')
                if q >= 2:
                    F.poly([(0.0, 0.0, p[2] + 0.25), (F.L, 0.0, r[2] + 0.25), (F.L, 0.35, r[2] + 0.25), (0.0, 0.35, p[2] + 0.25)], 'StoneTrim')
                    F.poly([(F.L, 0.35, r[2]), (0.0, 0.35, p[2]), (0.0, 0.35, p[2] + 0.25), (F.L, 0.35, r[2] + 0.25)], 'Concrete2')
        top, foot = R[-1], R[0]
        F = Front(m, *((at(top[1]), at(top[0])) if end == 0 else (at(top[1]), at(top[0]))))
        F.sheet([(0.0, DEEP), (F.L, DEEP), (F.L, UNDER), (0.0, UNDER)], 0.0, 'Concrete2')     # the abutment's face
        F.sheet([(0.0, UNDER), (F.L, UNDER), (F.L, PATH), (0.0, PATH)], 0.3, 'Concrete2')
        lo = lambda F: lambda s: gy(F.at(s, -0.4)[0] + O[0], F.at(s, -0.4)[1] + O[1]) + 0.35
        if q >= 2:
            painting(F, 0.2, F.L - 0.2, lo(F), lambda s: UNDER - 0.25, 10 if q == 3 else 3, 1 + 2 * end)
            for i, (p, r) in ((0, (len(R) - 1, 0)), (1, (0, len(R) - 1))):   # and the walls beside it, as far as they are tall
                k = len(R) // 2 + 1
                a, b = (R[-1], R[k]) if i == 0 else (R[k], R[-1])
                G = Front(m, at(a[i]), at(b[i]))
                h0, h1 = a[2], b[2]
                painting(G, 0.3, G.L - 0.3, lo(G), lambda s, h0=h0, h1=h1, L=G.L: h0 + (h1 - h0) * s / L - 0.12, 12 if q == 3 else 4, 2 + i + 2 * end)
        if q == 3:                                      # railings, grass at the walls' feet
            for i in (0, 1):
                stops = R[::2] + ([R[-1]] if (len(R) - 1) % 2 else [])
                rail_line(m, [(p[i][0] + (p[1 - i][0] - p[i][0]) * 0.03, p[i][1] + (p[1 - i][1] - p[i][1]) * 0.03,
                               p[2] + 0.25) for p in stops], q, every=5.0)
            for k in range(1, len(R) - 1):
                for i, sg in ((0, 1), (1, -1)):
                    a, o = R[k][i], R[k][1 - i]
                    x, z = a[0] + (a[0] - o[0]) * 0.13, a[1] + (a[1] - o[1]) * 0.13
                    if (k + i) % 2 or k < 4:
                        tuft(m, x, z, gy(x, z), 0.45 + 0.12 * ((k * 7) % 3), 0.9 + 0.15 * ((k * 5) % 3), 'CanvasSand' if (k + i) % 3 else 'Field')
    # the span: two plate girders, the deck between them
    s, n = ramp(0, 1)[1], ramp(1, 1)[1]
    PG = 'BandTrim'
    for a, b in ((n[1], s[0]), (s[1], n[0])):            # seen from the west, from the east
        F = Front(m, at(a), at(b))
        L, y0, y1 = F.L, UNDER, UNDER + 1.9
        if q < 2:
            F.slab(0.0, L, y0, y1, 0.0, 0.4, PG, 'ftbk')
            continue
        F.slab(0.0, L, y0 + 0.08, y1 - 0.08, 0.17, 0.23, PG, 'fk', 0.9)
        F.slab(0.0, L, y0, y0 + 0.08, 0.0, 0.4, PG, 'fbkt')
        F.slab(0.0, L, y1 - 0.08, y1, 0.0, 0.4, PG, 'fbkt')
        k = round(L / (1.55 if q == 3 else 6.0))
        for i in range(k + 1):
            c = min(max(L * i / k, 0.06), L - 0.06)
            F.slab(c - 0.05, c + 0.05, y0 + 0.08, y1 - 0.08, 0.02, 0.17, PG, 'flr')
        if q == 3:                                      # the mesh railing over the girder
            pts = [F.P(L * i / 10, 0.2, y1) for i in range(11)]
            railing(m, pts, 0.75, 'PaintBlack', 0.06, (1.0, 0.5))
    F = Front(m, at(n[1]), at(s[0]))
    W = math.dist(s[0], s[1])
    F.slab(0.0, F.L, UNDER + 0.2, PATH, 0.3, W - 0.3, 'Concrete2', 'tb')
    for i in range(1, 11) if q == 3 else ():             # the floor beams under it, a lamp on every third
        c = F.L * i / 11
        F.slab(c - 0.09, c + 0.09, UNDER - 0.02 + 0.05, UNDER + 0.2, 0.3, W - 0.3, PG, 'lrb')
        if i % 3 == 2:
            F.slab(c - 0.5, c + 0.5, UNDER - 0.06, UNDER + 0.03, W / 2 - 0.12, W / 2 + 0.12, 'GlowWhite', 'fltrbk')
    for t in BENTS if q else ():
        cs = [at(c) for c in bent(t)]
        for c in cs:
            m.beam((c[0], DEEP + 3.0, c[1]), (c[0], UNDER - 0.3, c[1]), 0.36, PG)
        m.beam((cs[0][0], UNDER - 0.18, cs[0][1]), (cs[1][0], UNDER - 0.18, cs[1][1]), 0.36, PG, True)
        if q == 3:
            g = gy(*along(TRAIL[1:3], t)[0])
            for a, b in (cs, cs[::-1]):
                rod(m, (a[0], g + 2.6, a[1]), (b[0], UNDER - 0.4, b[1]), 0.12, PG)


def goods_shed(m, q):
    """The long steel shed beside the trail: posts, a ribbed roof with one fall, lamps; three stalls and benches under it."""
    A, B = SHED
    F = Front(m, (A[0] - m.origin[0], A[1] - m.origin[1]), (B[0] - m.origin[0], B[1] - m.origin[1]))
    F = Front(m, F.at(0.0, -3.5), F.at(F.L, -3.5))       # moved out to the edge its front looks from
    L, D, ya, yb = F.L, 7.0, 5.1, 4.3
    G = lambda s, d: gy(F.at(s, d)[0] + m.origin[0], F.at(s, d)[1] + m.origin[1])
    F.poly([(-0.6, -0.7, ya), (L + 0.6, -0.7, ya), (L + 0.6, D + 0.7, yb), (-0.6, D + 0.7, yb)], 'CopperPale')
    F.poly([(-0.6, D + 0.7, yb - 0.16), (L + 0.6, D + 0.7, yb - 0.16), (L + 0.6, -0.7, ya - 0.16), (-0.6, -0.7, ya - 0.16)], 'CopperPale', SOFFIT)
    F.slab(-0.6, L + 0.6, ya - 0.3, ya, -0.72, -0.7, 'SteelSash', 'f')
    F.slab(-0.6, L + 0.6, yb - 0.3, yb, D + 0.7, D + 0.72, 'SteelSash', 'k')
    for s, side in ((-0.62, 'l'), (L + 0.6, 'r')):
        F.poly([(s, D + 0.7, yb - 0.3), (s, -0.7, ya - 0.3), (s, -0.7, ya), (s, D + 0.7, yb)] if side == 'l' else
               [(s, -0.7, ya - 0.3), (s, D + 0.7, yb - 0.3), (s, D + 0.7, yb), (s, -0.7, ya)], 'SteelSash')
    if q < 1:
        return
    n = 10 if q >= 2 else 5
    for k in range(n + 1):
        s = min(max(L * k / n, 0.2), L - 0.2)
        m.beam(F.P(s, 0.0, DEEP + 3.5), F.P(s, 0.0, ya - 0.2), 0.24, 'SteelSash')
        m.beam(F.P(s, D, DEEP + 3.5), F.P(s, D, yb - 0.2), 0.24, 'SteelSash')
        if q == 3:
            rod(m, F.P(s, 0.0, ya - 0.35), F.P(s, D, yb - 0.35), 0.2, 'SteelSash')
            rod(m, F.P(s, 0.0, ya - 1.5), F.P(s, 1.6, ya - 0.5), 0.1, 'SteelSash')
            rod(m, F.P(s, D, yb - 1.4), F.P(s, D - 1.6, yb - 0.3), 0.1, 'SteelSash')
            if k < n:
                c = s + L / n / 2
                F.slab(c - 0.6, c + 0.6, yb - 0.1, yb, D / 2 - 0.1, D / 2 + 0.1, 'GlowWarm', 'fltrbk')
    for i, (f, mat) in enumerate(STALLS):
        s, g = L * f, G(L * f, 5.0)
        F.slab(s - 2.6, s + 2.6, DEEP + 2.0, g + 1.05, 3.6, 6.4, BR, 'fltrk')
        F.slab(s - 2.5, s + 2.5, g + 1.05, g + 2.9, 5.0, 6.3, 'BoardIvory' if q == 3 else BR, 'fltrk')
        if q == 3:
            F.slab(s - 2.7, s + 2.7, g + 1.05, g + 1.13, 3.4, 5.0, 'StoneTrim', 'fltrb')
            F.slab(s - 2.2, s + 2.2, g + 1.4, g + 2.6, 4.97, 5.0, 'LobbyWall', 'f')
            awning(Front(m, F.at(0.0, 5.0), F.at(L, 5.0)), s - 2.6, s + 2.6, g + 2.95, 1.6, 0.45, mat)
    for k in range(7) if q == 3 else ():                  # benches between the stalls
        s = L * (k + 0.5) / 7
        if min(abs(s - L * f) for f, _ in STALLS) < 4.5:
            continue
        g = G(s, 2.0)
        F.slab(s - 1.2, s + 1.2, g + 0.42, g + 0.5, 1.6, 2.1, 'TankWood', 'fltrbk')
        for e in (-0.95, 0.85):
            F.slab(s + e, s + e + 0.1, g - 0.3, g + 0.42, 1.65, 2.05, 'PaintBlack', 'flrk')


STALLS = ((0.2, 'CanvasRed'), (0.52, 'CanvasGreen'), (0.8, 'CanvasSand'))


def trestle(m, q):
    """The steel footbridge from the building's second floor over the drive, and its stair down to the trail."""
    a, b, y = (2368.2, -1342.0), (2392.6, -1340.2), FL
    F = Front(m, (a[0] - m.origin[0], a[1] - m.origin[1]), (b[0] - m.origin[0], b[1] - m.origin[1]))   # seen from the south
    L, w = F.L, 1.6
    F.slab(-0.6, L, y - 0.35, y, -w, w, 'SteelSash', 'ftbkr')
    g = gy(2400.0, -1339.7)
    n = {3: 23, 2: 6}.get(q, 2)
    run = 7.0
    for k in range(n):                                  # the stair
        s0, s1 = L + run * k / n, L + run * (k + 1) / n
        top = y - (y - g) * (k + 1) / (n + 1)
        F.slab(s0, s1, max(top - 0.5, DEEP) if q == 3 else DEEP + 2.0, top, -w, w, 'SteelSash', 'ftkrb' if q == 3 else 'ftkr')
    for s in (L * 0.62, L - 0.5):
        for d in (-w + 0.15, w - 0.15) if q else ():
            m.beam(F.P(s, d, DEEP + 2.0), F.P(s, d, y - 0.35), 0.24, 'SteelSash')
    if q < 2:
        return
    F.slab(-0.7, 0.1, y, y + 3.0, -w - 0.5, w + 0.5, WH, 'fltrk')     # the doorway in the brick, a hood over it
    F.slab(0.1, 0.14, y, y + 2.5, -w + 0.3, w - 0.3, 'GlassDark', 'r')
    F.slab(0.1, 1.8, y + 2.7, y + 2.9, -w - 0.2, w + 0.2, 'CanopyRed', 'ftbrk')
    if q == 3:
        for d in (-w + 0.05, w - 0.05):
            railing(m, [F.P(0.3, d, y), F.P(L, d, y), F.P(L + run, d, g + 0.1)], 1.1, 'PaintBlack', 0.06, (1.0, 0.66, 0.33), 2.0)
        for k in range(4):
            s = 3.5 + k * 6.0
            rod(m, F.P(s, w - 0.05, y + 1.1), F.P(s, w - 0.05, y + 2.9), 0.09, 'PaintBlack')
            F.slab(s - 0.14, s + 0.14, y + 2.9, y + 3.2, w - 0.19, w + 0.09, 'GlowWarm', 'fltrbk')


def court(m, q):
    """The court: the low hall with its planted roof, steel and glass canopies, strung lights, masts, tables, planters."""
    O = m.origin
    at = lambda p: (p[0] - O[0], p[1] - O[1])
    ring = outward([at(p) for p in HALL])
    g = min(gy(*p) for p in HALL)
    H = HALL_TOP
    if q < 2:
        m.wall(ring, DEEP, H, BR)
    for a, b, L, mid, o in edges(ring) if q >= 2 else ():
        F = Front(m, a, b)
        n = round(L / 5.5)
        with m.shaded(RECESS):
            F.sheet([(0.0, DEEP), (L, DEEP), (L, g + 4.6), (0.0, g + 4.6)], 0.45, 'GlassDark')
        F.slab(0.0, L, g + 4.6, H, 0.0, 0.45, BR, 'fb')
        F.slab(0.0, L, H - 0.02, H + 0.16, -0.08, 0.45, 'StoneTrim', 'ftk' if q == 3 else 'ft')
        for k in range(n + 1):
            s = min(max(L * k / n - 0.4, 0.0), L - 0.8)
            F.slab(s, s + 0.8, DEEP, g + 4.6, 0.0, 0.45, BR, 'flr')
        F.slab(0.6, L - 0.6, g + 3.35, g + 3.6, -2.4, 0.45, 'SteelSash', 'flrtb')           # the canopy
        for k in range(n) if q == 3 else ():
            s0, s1 = L * k / n + 0.4, L * (k + 1) / n - 0.4
            F.slab(s0, s1, DEEP, g + 0.45, 0.33, 0.45, 'SteelSash', 'ft')
            for f in (0.25, 0.5, 0.75):
                F.slab(s0 + (s1 - s0) * f - 0.05, s0 + (s1 - s0) * f + 0.05, g + 0.45, g + 4.6, 0.36, 0.45, 'SteelSash', 'flr')
            rod(m, F.P(s0 - 0.4, -2.2, g + 3.6), F.P(s0 - 0.4, 0.0, g + 5.4), 0.06, 'SteelSash')
            fascia(F, s0 + 0.2, s1 - 0.2, g + 4.75, g + 5.5, ('BoardIvory', 'CanvasGreen', 'CanopyRed', 'CanvasSand')[k % 4])
            F.slab((s0 + s1) / 2 - 0.3, (s0 + s1) / 2 + 0.3, g + 3.3, g + 3.35, -1.5, -1.2, 'GlowWarm', 'fb')
    m.cap(ring, H - (0.35 if q >= 2 else 0.0), 'Field' if q else 'Roof')
    F = Front(m, ring[0], ring[1])
    inner = offset(ring, -5.5)
    if q >= 2:                                          # a terrace in the middle of the planting, two rooflights
        with m.shaded(0.9):
            m.cap(outward(inner), H - 0.3, 'PavingBrick')
        for f in (0.32, 0.68):
            a, b = [(inner[0][i] + (inner[2][i] - inner[0][i]) * f) for i in (0, 1)]
            m.box(a, b, 3.0, 1.8, H - 0.3, H + 0.9, 'GlassDark')
    # the canopy between the hall and the north block: a saw-tooth of six glass sheds on steel posts
    c0, c1 = (2305.0, -1337.0), (2241.0, -1342.2)
    F = Front(m, at(c0), at(c1))
    n, D, y0 = 7, 13.0, g + 4.6
    for k in range(n if q else 0):
        a, b = F.L * k / n, F.L * (k + 1) / n
        F.poly([(a, 0.0, y0 + 1.5), (b, 0.0, y0), (b, D, y0), (a, D, y0 + 1.5)], 'GlassSilver')
        F.poly([(a, D, y0 + 1.5), (b, D, y0), (b, 0.0, y0), (a, 0.0, y0 + 1.5)], 'GlassSilver', 0.7)
        if q >= 2:
            for d in (0.0, D):
                rod(m, F.P(a, d, y0 + 1.5), F.P(b, d, y0), 0.16, 'SteelSash')
                rod(m, F.P(b, d, y0), F.P(b, d, y0 + (1.5 if k < n - 1 else 0.05)), 0.16, 'SteelSash')
            for d in (0.3, D - 0.3):
                m.beam(F.P(a + 0.1, d, DEEP + 2.0), F.P(a + 0.1, d, y0 + 1.4), 0.2, 'SteelSash')
    if q < 2:
        return
    # flags on the lawn south of the service road, planters with seats round them
    for k in range(5):
        x, z = 2238.0 + k * 11.0, -1281.6 + k * 0.35
        y = gy(x, z)
        rod(m, (x - O[0], y - 0.5, z - O[1]), (x - O[0], y + 11.0, z - O[1]), 0.16, 'SteelBright')
        G = Front(m, at((x + 0.1, z)), at((x + 1.6, z)))
        for sg in ('f', 'k'):
            G.slab(0.0, 1.5, y + 5.6, y + 10.6, -0.01, 0.01, MURAL[(k * 2 + 2) % 6], sg)
    if q < 3:
        return
    for k in range(4):
        x, z = 2243.5 + k * 11.0, -1280.6 + k * 0.35
        y = gy(x, z)
        m.box(x - O[0], z - O[1], 2.6, 0.9, y - 0.6, y + 0.5, 'Concrete2', 'CanvasSand')
        for i in (-1.7, 0.0, 1.7):
            shrub(m, x + i, z, y + 0.45, 0.72, 0.8 + 0.12 * ((k + round(i)) % 3))
    # tables on both sides of the hall, lights strung over them
    for i, (xa, za, xb, zb) in enumerate(((2297.6, -1306.0, 2299.0, -1328.0), (2234.6, -1308.0, 2236.4, -1330.0))):
        for k in range(5):
            x, z = xa + (xb - xa) * k / 4, za + (zb - za) * k / 4
            parasol(m, x, z, gy(x, z), ('CanvasRed', 'CanvasSand', 'CanvasGreen')[(k + i) % 3])
        for k in range(6):
            z = za - 2.0 - k * 4.2
            x0, x1 = (2291.0 + k * 0.3, 2305.0 - k * 0.0 + 0.3 * k) if i == 0 else (2230.4 + k * 0.3, 2241.4 + k * 0.3)
            mid = (x0 + x1) / 2
            P3 = lambda x, y: (x - O[0], y, z - O[1])
            rod(m, P3(x0, g + 6.6), P3(mid, g + 5.5), 0.04, 'PaintBlack')
            rod(m, P3(mid, g + 5.5), P3(x1, g + 6.6), 0.04, 'PaintBlack')
            for f in (0.14, 0.38, 0.62, 0.86):
                x, y = x0 + (x1 - x0) * f, g + 5.42 + abs(f - 0.5) * 2.2
                m.lathe([(0.0, y - 0.14), (0.12, y), (0.0, y + 0.1)], (x - O[0], z - O[1]), 4, 'GlowWarm', smooth=True, close_top=False)
    for x, z in ((2302.0, -1290.0), (2302.6, -1298.0), (2233.0, -1302.5), (2289.0, -1281.0), (2234.0, -1283.0)):
        lamp(m, x, z, gy(x, z))


HALL_TOP = 3.4


def street_fronts(m, q):
    """The avenue's side: a hedge and a black railing along the areaway, banners on the piers, bicycle stands. North
    Avenue's side: awnings and a canopy on the shop fronts, bollards, planters, tables."""
    O = m.origin
    at = lambda p: (p[0] - O[0], p[1] - O[1])
    if q < 2:
        return
    G = lambda F, s, d: gy(F.at(s, d)[0] + O[0], F.at(s, d)[1] + O[1])
    for a, b, s0, s1, n in ((NE, TE, 1.0, 50.0, 8), (TW, NW, 3.0, 98.5, 16)):
        F = Front(m, at(a), at(b))
        c = (s1 - s0) / n
        for k in range(n):
            u0, u1 = s0 + k * c, s0 + (k + 1) * c - 0.7
            y = min(G(F, u0, -1.7), G(F, u1, -1.7))
            with m.shaded(0.85 + 0.1 * (k % 2)):
                F.slab(u0, u1, y - 0.6, max(G(F, u0, -1.7), G(F, u1, -1.7)) + 0.65, -2.0, -1.2, 'Field', 'fltr')
        rail_line(m, [(F.at(s0 + c * k, -2.5)[0] + O[0], F.at(s0 + c * k, -2.5)[1] + O[1], G(F, s0 + c * k, -2.5)) for k in range(n + 1)], q)
        for k in range(1, n // 2):                      # banners across the walk, of plain cloth
            s = F.L * (2 * k) / n + 1.0
            B = Front(m, F.at(s, -0.35), F.at(s, -1.55))
            for sg in ('f', 'k'):
                B.slab(0.0, 1.2, 8.8, 14.4, -0.02, 0.02, MURAL[(k + (n > 9)) % 6], sg)
            for y in (8.75, 14.45) if q == 3 else ():
                rod(m, F.P(s, 0.0, y), F.P(s, -1.7, y), 0.06, 'PaintBlack')
    if q == 3:
        F = Front(m, at(TE), at(TW))
        d = (F.P(1.0, 0.0, 0.0)[0] - F.P(0.0, 0.0, 0.0)[0], F.P(1.0, 0.0, 0.0)[2] - F.P(0.0, 0.0, 0.0)[2])
        for k in range(12):
            s = (-9.0 + k * 1.1) if k < 6 else (18.5 + (k - 6) * 1.1)
            x, z = F.at(s, -6.6)[0] + O[0], F.at(s, -6.6)[1] + O[1]
            hoop(m, (x, z), gy(x, z), (d[1], -d[0]))
    # the south end of the east wing
    F = Front(m, at(E0), at(E1))
    L, n = F.L, 8
    c = (L - 9.2) / n
    for k in range(n):
        s0, s1 = 4.6 + k * c + 0.7, 4.6 + (k + 1) * c - 0.7
        if k in (3, 4):
            continue
        awning(F, s0, s1, 1.55, 2.0, 0.75, ('CanvasGreen', 'CanvasSand')[k % 2])
    F.slab(4.6 + 3 * c - 0.4, 4.6 + 5 * c + 0.4, 1.7, 2.05, -4.6, 0.0, 'SteelSash', 'fltr')      # the way in from the plaza
    F.slab(4.6 + 3 * c - 0.4, 4.6 + 5 * c + 0.4, 1.7, 2.05, -4.6, 0.0, 'GlowWarm' if q == 3 else 'SteelSash', 'b')
    for s in (4.6 + 3 * c, 4.6 + 5 * c):
        m.beam(F.P(s, -4.3, DEEP + 2.0), F.P(s, -4.3, 1.7), 0.22, 'SteelSash')
    if q < 3:
        return
    for k in range(13):
        s = 2.0 + k * (L - 4.0) / 12
        y = G(F, s, -6.6)
        m.cylinder(F.at(s, -6.6), 0.11, y - 0.3, y + 0.95, 6, 'SteelSash')
    for k in range(8):
        s = 3.4 + (k if k < 4 else k + 5.6) * 4.2
        if k % 2:
            parasol(m, F.at(s, -3.7)[0] + O[0], F.at(s, -3.7)[1] + O[1], G(F, s, -3.7), 'CanvasRed' if k % 4 == 1 else 'CanvasSand')
        else:
            y = G(F, s, -4.4)
            F.slab(s - 1.3, s + 1.3, y - 0.4, y + 0.55, -5.0, -3.9, 'Concrete2', 'fltrk')
            for i in (-0.7, 0.6):
                shrub(m, F.at(s + i, -4.45)[0] + O[0], F.at(s + i, -4.45)[1] + O[1], y + 0.45, 0.62, 0.9)
    for k in range(6):
        x, z = F.at(L - 2.0 - k * 1.1, -8.2)
        hoop(m, (x + O[0], z + O[1]), gy(x + O[0], z + O[1]), (0.07, 0.99))


def roof_park(m, q):
    """On the roofs: beds of green and timber decks over the north block, and on the east wing the fairground: a drop
    tower, a chair swing under a striped tent, a three-lane slide, a putting course, huts and parasols, a railing."""
    dx, dz = ORIGINS['warehouse'][0] - m.origin[0], ORIGINS['warehouse'][1] - m.origin[1]
    R = turned(math.atan2(12.3, 170.6))
    T = lambda x, z: (R(x, z)[0] + dx, R(x, z)[1] + dz)
    RN = 9 * FL
    P3 = lambda x, z, y: (T(x, z)[0], y, T(x, z)[1])
    quad = lambda x0, x1, z0, z1: outward([T(x0, z0), T(x1, z0), T(x1, z1), T(x0, z1)])
    O = m.origin
    # the drop tower: it is the model's highest point at every level
    c, w, top = (17.0, 62.0), 1.1, RN + 13.0
    if q < 2:
        m.prism(quad(c[0] - w, c[0] + w, c[1] - w, c[1] + w), RN, top, 'SteelSash')
    else:
        legs = [(c[0] + i * w, c[1] + j * w) for i, j in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
        for l in legs:
            rod(m, P3(*l, RN), P3(*l, top), 0.2, 'CanopyRed')
        for k in range(8 if q == 3 else 3):
            y0, y1 = RN + 13.0 * k / (8 if q == 3 else 3), RN + 13.0 * (k + 1) / (8 if q == 3 else 3)
            for a, b in zip(legs, legs[1:] + legs[:1]):
                rod(m, P3(*a, y1), P3(*b, y1), 0.12, 'BoardIvory')
                if q == 3:
                    rod(m, P3(*a, y0), P3(*b, y1), 0.09, 'BoardIvory')
        m.lathe([(w * 1.9, RN + 8.0), (w * 2.3, RN + 8.4), (w * 2.3, RN + 9.0), (w * 1.9, RN + 9.4)], T(*c), 10, 'TileTurquoise', close_top=False)
        m.cap(outward(circle(T(*c), w * 1.9, 10)), RN + 9.4, 'TileTurquoise')
        m.cap(outward(circle(T(*c), w * 1.9, 10)), RN + 8.0, 'TileTurquoise', up=False)
        m.lathe([(w * 1.7, top), (w * 1.7, top + 0.5), (0.0, top + 1.6)], T(*c), 8, 'CanopyRed', smooth=False)
    rod(m, P3(*c, top), P3(*c, YARD_TOP), 0.16, 'GlowRed')
    if q < 1:
        return
    # the chair swing
    c, r = (41.0, 74.0), 4.6
    m.cylinder(T(*c), 0.55, RN, RN + 6.2, 6 if q < 3 else 8, 'BoardIvory')
    n = 12 if q >= 2 else 6
    for k in range(n):                                  # the tent, gores of two colours, a valance under it
        a0, a1 = 2 * math.pi * k / n, 2 * math.pi * (k + 1) / n
        p = lambda a, rr: (c[0] + rr * math.cos(a), c[1] + rr * math.sin(a))
        mt = 'CanvasRed' if k % 2 else 'BoardIvory'
        m.poly([P3(*p(a1, r), RN + 6.0), P3(*p(a0, r), RN + 6.0), P3(*c, RN + 8.4)], mt)
        m.poly([P3(*p(a1, r), RN + 5.3), P3(*p(a0, r), RN + 5.3), P3(*p(a0, r), RN + 6.0), P3(*p(a1, r), RN + 6.0)], 'GlowWarm' if k % 2 else mt)
        if q >= 2:
            with m.shaded(SOFFIT):
                m.poly([P3(*p(a0, r), RN + 5.3), P3(*p(a1, r), RN + 5.3), P3(*c, RN + 5.3)], 'BoardIvory')
        if q == 3:
            am = (a0 + a1) / 2
            rod(m, P3(*p(am, r - 0.5), RN + 5.4), P3(*p(am, r + 0.5), RN + 1.6), 0.035, 'SteelBright')
            b = T(*p(am, r + 0.5))
            m.box(b[0], b[1], 0.28, 0.28, RN + 1.05, RN + 1.6, 'TileTurquoise' if k % 2 else 'CanopyRed', bottom=True)
    # the slide: a landing on a frame, three lanes that dip twice
    x0, z0, n = 24.0, 84.0, 12 if q == 3 else 5
    prof = lambda t: RN + 0.3 + 6.7 * (1 - t) ** 1.25 + 0.42 * math.sin(t * math.pi * 3.0) * (1 - t)
    for i, mt in enumerate(('TileTurquoise', 'BoardIvory', 'CanopyRed')):
        a, b = z0 + i * 1.3, z0 + i * 1.3 + 1.2
        for k in range(n):
            t0, t1 = k / n, (k + 1) / n
            xa, xb = x0 + 19.0 * t0, x0 + 19.0 * t1
            m.poly([P3(xa, a, prof(t0)), P3(xa, b, prof(t0)), P3(xb, b, prof(t1)), P3(xb, a, prof(t1))], mt)
            m.poly([P3(xa, a, prof(t0) - 0.1), P3(xb, a, prof(t1) - 0.1), P3(xb, b, prof(t1) - 0.1), P3(xa, b, prof(t0) - 0.1)], mt)
    m.prism(quad(x0 - 2.6, x0, z0 - 0.2, z0 + 4.0), RN if q < 3 else RN + 6.6, RN + 7.0, 'SteelSash' if q < 3 else 'TankWood', bottom=q == 3)
    if q == 3:
        for i, j in ((x0 - 2.4, z0), (x0 - 0.2, z0), (x0 - 0.2, z0 + 3.8), (x0 - 2.4, z0 + 3.8)):
            rod(m, P3(i, j, RN), P3(i, j, RN + 6.6), 0.2, 'SteelSash')
        rod(m, P3(x0 - 2.4, z0, RN), P3(x0 - 0.2, z0, RN + 6.4), 0.1, 'SteelSash')
        rod(m, P3(x0 - 2.4, z0 + 3.8, RN), P3(x0 - 0.2, z0 + 3.8, RN + 6.4), 0.1, 'SteelSash')
        railing(m, [P3(x0 - 2.6, z0 - 0.2, RN + 7.0), P3(x0 - 2.6, z0 + 4.0, RN + 7.0)], 1.0, 'PaintBlack', 0.06, every=1.4)
        for t in (0.3, 0.6):
            for z in (z0 + 0.1, z0 + 3.7):
                rod(m, P3(x0 + 19.0 * t, z, RN), P3(x0 + 19.0 * t, z, prof(t) - 0.1), 0.14, 'SteelSash')
    # green: beds on the north block, the putting course on the wing
    beds = [(-104.0, -95.0, -6.0, 22.0), (-81.0, -48.0, 12.0, 27.0), (-81.0, -30.0, -6.0, 5.0), (-32.0, -14.0, 14.0, 28.0)]
    for k, b in enumerate(beds):
        with m.shaded((0.9, 1.15, 1.0, 0.85)[k]):
            m.prism(quad(*b), RN, RN + 0.4, 'TankWood' if q == 3 else 'Field', 'Field')
    for k in range(6) if q >= 2 else ():
        x, z = 14.0 + 15.0 * (k % 3) + (3.0 if k > 2 else 0.0), 112.0 + 10.0 * (k // 3)
        ring = [T(x + 5.4 * math.cos(a) * (1.0 if j % 2 else 0.72), z + 3.4 * math.sin(a)) for j, a in ((j, 2 * math.pi * j / 8) for j in range(8))]
        with m.shaded(1.25):
            m.cap(outward(ring), RN + 0.08, 'Field')
        if q == 3:
            rod(m, P3(x + 2.5, z, RN), P3(x + 2.5, z, RN + 2.0), 0.05, 'BoardIvory')
            f = [P3(x + 2.5, z, RN + 2.0), P3(x + 2.5, z, RN + 1.5), P3(x + 3.3, z, RN + 1.75)]
            m.poly(f, 'CanopyRed')
            m.poly(f[::-1], 'CanopyRed')
    if q < 2:
        return
    # huts with awnings, parasols on a timber deck
    with m.shaded(0.9):
        m.prism(quad(44.0, 56.0, 86.0, 104.0), RN, RN + 0.2, 'TankWood')
    for k, (x, z) in enumerate(((52.0, 109.0), (8.0, 102.0), (52.0, 62.0))):
        m.prism(quad(x - 2.6, x + 2.6, z - 1.5, z + 1.5), RN, RN + 2.9, ('TileTurquoise', 'BoardIvory', 'CanvasRed')[k], 'Roof')
        if q == 3:
            F = Front(m, T(x + 2.6, z - 1.5), T(x - 2.6, z - 1.5))
            awning(F, 0.2, F.L - 0.2, RN + 2.7, 1.4, 0.5, ('CanvasSand', 'CanvasRed', 'CanvasGreen')[k])
            F.slab(0.4, F.L - 0.4, RN + 1.0, RN + 2.2, -0.03, 0.0, 'LobbyWall', 'f')
    if q == 3:
        for k in range(8):
            x, z = 46.5 + 6.5 * (k % 2), 88.0 + 4.4 * (k // 2)
            p = T(x, z)
            parasol(m, p[0] + O[0], p[1] + O[1], RN + 0.2, ('CanvasSand', 'CanvasRed')[(k + k // 2) % 2])
        for pts in ([(2.6, 46.0), (2.6, 156.0), (57.0, 156.0)],):
            railing(m, [P3(x, z, RN + 1.4) for x, z in pts], 0.9, 'PaintBlack', 0.07, (1.0, 0.5), 5.0)
        for k in range(9):                              # lights strung from mast to mast round the rides
            a, b = (6.0 + 5.4 * k, 100.0 - (k % 2) * 4.0), (6.0 + 5.4 * (k + 1), 100.0 - ((k + 1) % 2) * 4.0)
            rod(m, P3(*a, RN), P3(*a, RN + 4.6), 0.1, 'PaintBlack')
            if k < 8:
                mid = ((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)
                rod(m, P3(*a, RN + 4.5), P3(*mid, RN + 3.9), 0.04, 'PaintBlack')
                rod(m, P3(*mid, RN + 3.9), P3(*b, RN + 4.5), 0.04, 'PaintBlack')
                for t in (0.25, 0.5, 0.75):
                    p = P3(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, RN + 3.75 + abs(t - 0.5) * 1.2)
                    m.lathe([(0.0, p[1] - 0.14), (0.13, p[1]), (0.0, p[1] + 0.1)], (p[0], p[2]), 4, 'GlowWarm', smooth=True, close_top=False)


def warehouse_yard(lod):
    q = LV[lod]
    m = Mesh()
    m.origin = ORIGINS['warehouse-yard']
    bridge(m, q)
    goods_shed(m, q)
    court(m, q)
    roof_park(m, q)
    if q:
        trestle(m, q)
    street_fronts(m, q)
    return m


def yard_solids():
    F = Front(None, *SHED)
    stalls = [dict(p=[F.at(F.L * f + s, d - 3.5) for s, d in ((-2.6, 3.6), (2.6, 3.6), (2.6, 6.4), (-2.6, 6.4))],
                   h=round(gy(*F.at(F.L * f, 1.5)) + 2.9, 2)) for f, _ in STALLS]
    stair = [dict(p=[(2392.6, -1341.8), (2396.0, -1341.6), (2396.0, -1338.4), (2392.6, -1338.6)], h=FL - 0.6)]
    return [dict(p=HALL, h=HALL_TOP)] + bank_solids() + stalls + stair


# ---------------------------------------------------------------- 3. the shopping strip of 1939
# From the pages above: one storey of shops round a picture house, finished in 1939 in the streamlined taste, set back from
# the avenue behind its own row of parking (the city's first), the theatre's marquee still lit, a diner at the end. Seen in
# the photographs: a pale, smooth front with bands running along it, a thin flat canopy, large panes over dark tiles, the
# marquee a blunt wedge of white boards edged with coloured tubes. The crest over the marquee is another shape than the
# real one (a stepped pylon with chevrons), and no board carries a word. Map: four records that join into one block, 73 m
# along the avenue; the ground rises two metres along it, so the shops step up from the corner diner.
ROW_W, ROW_E, ROW_Z, ROW_B = 3432.6, 3505.7, -1433.2, -1389.0
CINEMA = (3462.0, 3470.4)
ROW_BASE = ground(3464.0, -1440.0)
ROW_TOP = 15.5
CREAM, TRIM, TILES = 'TileCream', 'TileTurquoise', 'PaintBlack'


def ry(x, z):
    return ground(x, z) - ROW_BASE


def tube(F, s0, s1, y, d, mat, w=0.07):
    F.slab(s0, s1, y, y + w, d - w, d, mat, 'ftb')


def shop_row(m, F, s0, s1, n, y, q, seed):
    """A run of n shops on one floor height y: dark tiles, panes and a door set back in the middle, a thin canopy, a blank
    board over it between two tubes, three bands along the parapet."""
    c, H = (s1 - s0) / n, y + 5.6
    F.sheet([(s0, y + 3.45), (s1, y + 3.45), (s1, H), (s0, H)], 0.0, CREAM)
    with m.shaded(RECESS):
        F.sheet([(s0, DEEP), (s1, DEEP), (s1, y + 3.45), (s0, y + 3.45)], 0.35, 'GlassDark')
    F.slab(s0, s1, y + 3.2, y + 3.45, -2.1, 0.35, TRIM if q < 3 else CREAM, 'ftblr')
    for k in range(n + 1):
        s = min(max(s0 + k * c - 0.3, s0), s1 - 0.6)
        F.slab(s, s + 0.6, DEEP, y + 3.2, 0.0, 0.35, TILES if q == 3 else CREAM, 'flr')
    if q == 2:
        F.slab(s0, s1, DEEP, y + 0.55, 0.05, 0.35, TILES, 'ft')
        F.slab(s0, s1, H - 0.9, H - 0.7, -0.06, 0.0, TRIM, 'ftb')
        return
    for h in (0.45, 0.8, 1.15):                          # the bands
        F.slab(s0, s1, H - h - 0.12, H - h, -0.07, 0.0, TRIM, 'ftb')
    F.slab(s0, s1, H, H + 0.14, -0.08, 0.45, 'StoneTrim', 'ftk')
    F.slab(s0, s1, y + 3.26, y + 3.39, -2.13, -2.1, TRIM, 'f')
    tube(F, s0, s1, y + 3.4, -2.05, 'GlowRed' if seed % 2 else 'NeonBlue')
    for k in range(n):
        a, b = s0 + k * c + 0.3, s0 + (k + 1) * c - 0.3
        mid = (a + b) / 2 + (0.8 if (k + seed) % 2 else -0.8)
        for u, v in ((a, mid - 0.65), (mid + 0.65, b)):
            F.slab(u, v, DEEP, y + 0.55, 0.02, 0.35, TILES, 'ftlr')
            F.slab(u, v, y + 2.55, y + 2.63, 0.25, 0.35, 'SteelBright', 'fb')
            for f in ((0.5,) if v - u > 2.4 else ()):
                F.slab(u + (v - u) * f - 0.03, u + (v - u) * f + 0.03, y + 0.55, y + 3.2, 0.25, 0.35, 'SteelBright', 'flr')
        leaves(F, 3, mid, 1, y + 0.02, 0.3, 1.2, 2.4)
        F.slab(mid - 0.65, mid + 0.65, DEEP, y + 0.02, -0.5, 0.35, 'Terrazzo', 'ftlr')
        F.slab(a + 0.3, b - 0.3, y + 3.75, y + 4.35, -0.1, 0.0, ('BoardIvory', 'CanopyRed', 'TileTurquoise', 'BoardIvory', 'CanvasGreen')[(k + seed) % 5], 'fltrb')
        if (k + seed) % 3 != 1:
            tube(F, a + 0.3, b - 0.3, y + 3.66, -0.1, ('NeonPink', 'GlowWarm', 'NeonBlue')[(k + seed) % 3])
        F.slab((a + b) / 2 - 0.35, (a + b) / 2 + 0.35, y + 3.17, y + 3.2, -1.3, -0.7, 'GlowWarm', 'fb')


def corner_diner(m, x0, x1, y, q):
    """The diner at the west end: a rounded corner of glass between bands of steel, a stepped fin with tubes over it."""
    O = m.origin
    r, H = 3.6, y + 4.9
    segs = {3: 8, 2: 4}.get(q, 2)
    cx, cz = x0 + r - O[0], ROW_Z + r - O[1]
    arc = [(cx - r * math.sin(math.pi / 2 * k / segs), cz - r * math.cos(math.pi / 2 * k / segs)) for k in range(segs + 1)]
    line = [(x1 - O[0], ROW_Z - O[1])] + arc + [(x0 - O[0], ROW_Z + 14.0 - O[1])]
    glass = [(line[0][0], line[0][1] + 0.3)] + [(cx + (p[0] - cx) * (r - 0.3) / r, cz + (p[1] - cz) * (r - 0.3) / r) for p in arc] + [(line[-1][0] + 0.3, line[-1][1])]
    m.wall(line, DEEP, y + 0.85, TILES, smooth=False, closed=False)
    with m.shaded(0.85):
        m.wall(glass, y + 0.85, y + 3.05, 'GlassDark', closed=False)
    m.wall(line, y + 3.05, H, CREAM, smooth=q >= 2, closed=False)
    if q >= 2:
        lip = [(p[0] + (p[0] - g[0]) / 0.3 * 1.3, p[1] + (p[1] - g[1]) / 0.3 * 1.3) for p, g in zip(line, glass)]
        for u0, u1, a, mt in ((y + 3.05, y + 3.3, lip, TRIM),):
            m.wall(a, u0, u1, mt, closed=False)
            for i in range(len(a) - 1):
                m.poly([(a[i][0], u1, a[i][1]), (a[i + 1][0], u1, a[i + 1][1]), (line[i + 1][0], u1, line[i + 1][1]), (line[i][0], u1, line[i][1])], CREAM)
                with m.shaded(SOFFIT):
                    m.poly([(line[i][0], u0, line[i][1]), (line[i + 1][0], u0, line[i + 1][1]), (a[i + 1][0], u0, a[i + 1][1]), (a[i][0], u0, a[i][1])], CREAM)
    if q == 3:
        for i in range(len(line) - 1):                  # steel bars before the glass, bands and tubes round the head
            F = Front(m, line[i], line[i + 1])
            k = max(1, round(F.L / 1.5))
            for j in range(k):
                F.slab(F.L * j / k - 0.03, F.L * j / k + 0.03, y + 0.85, y + 3.05, 0.08, 0.2, 'SteelBright', 'flr')
            F.slab(0.0, F.L, y + 0.75, y + 0.88, -0.05, 0.3, 'SteelBright', 'ft')
            for h, mt in ((3.62, 'GlowRed'), (3.98, 'SteelBright'), (4.34, 'GlowRed')):
                F.slab(0.0, F.L, y + h, y + h + 0.1, -0.07, 0.0, mt, 'ftb')
            F.slab(0.0, F.L, H, H + 0.14, -0.06, 0.3, 'StoneTrim', 'ftk')
        lit = [(p[0] + (g[0] - p[0]) * 0.94, p[1] + (g[1] - p[1]) * 0.94) for p, g in zip(line, glass)]
        m.wall(lit, y + 2.5, y + 2.72, 'GlowWarm', closed=False)          # the lamps over the counter, seen through the panes
        m.wall(lit, y + 1.25, y + 1.5, 'CanopyRed', closed=False)         # the backs of the booths
    # the fin over the corner
    F = Front(m, (cx + 0.2, cz - r - 0.5), (cx - 0.35, cz - r - 0.5))
    if q:
        for w0, w1, y1 in ((-0.4, 2.2, H + 2.4), (0.4, 1.6, H + 3.8)) if q >= 2 else ((-0.4, 2.2, H + 3.0),):
            B = Front(m, (cx + 0.2, cz - r - 1.6 + w0), (cx + 0.2, cz - r - 1.6 + w1 + 1.0))
            B.slab(0.0, B.L, y + 3.3, y1, -0.2 if w0 < 0 else -0.28, 0.2 if w0 < 0 else 0.28, 'CanopyRed' if w0 < 0 else CREAM, 'fltrbk')
            if q == 3 and w0 > 0:
                for h in range(4):
                    yy = H + 0.2 + h * 0.75
                    for sd, d in (('f', -0.3), ('k', 0.3)):
                        B.slab(0.25, B.L - 0.25, yy, yy + 0.3, min(d, 0.0), max(d, 0.0), 'GlowWarm' if h % 2 else 'NeonPink', sd)


def marquee(m, F, y, q):
    """The picture house: a taller smooth front with a stepped pylon, a wedge of blank boards over the walk, the ticket box."""
    L, H = F.L, y + 8.6
    c = L / 2
    F.slab(0.0, L, y + 3.6, H, -0.5, 6.0, CREAM, 'flrk')
    F.m.poly([F.P(0.0, -0.5, H), F.P(L, -0.5, H), F.P(L, 6.0, H), F.P(0.0, 6.0, H)], 'Roof')
    with m.shaded(RECESS):
        F.sheet([(0.0, DEEP), (L, DEEP), (L, y + 3.6), (0.0, y + 3.6)], 1.6, 'GlassDark')
    for s in (0.0, L - 0.7):
        F.slab(s, s + 0.7, DEEP, y + 3.6, -0.5, 1.6, TILES, 'flr')
    F.slab(0.7, L - 0.7, DEEP, y + 0.02, -0.5, 1.6, 'Terrazzo', 'ft')
    with m.shaded(0.9):
        F.slab(0.7, L - 0.7, y + 3.5, y + 3.6, -0.5, 1.6, 'LobbyWall', 'b')
    steps_ = ((1.5, 1.6, H + 1.6), (0.95, 1.9, H + 3.2), (0.42, 2.2, ROW_TOP))   # the pylon: half width, proud, top
    for i, (w, out, top) in enumerate(steps_ if q else steps_[2:]):
        F.slab(c - w, c + w, y + 5.4, top, -out, 0.3, (CREAM, TRIM, 'CanopyRed')[i], 'fltrk')
    # the marquee: a wedge that points up the avenue both ways
    w, d0, d1, y0, y1 = L / 2 + 0.9, 0.5, 4.3, y + 3.75, y + 5.5
    P = [(c - w, -d0), (c - 1.0, -d1), (c + 1.0, -d1), (c + w, -d0)]
    ring = [F.at(s, d) for s, d in P]
    m.wall(ring[::1], y0, y1, 'BoardIvory', closed=False)
    top = [(p[0], y1, p[1]) for p in ring]
    m.poly(top, 'Roof')
    with m.shaded(0.95):
        m.poly([(p[0], y0, p[1]) for p in ring[::-1]], 'LobbyWall')
    if q < 3:
        return
    for i in range(3):                                  # tubes along its edges, lines for the letters nobody has set
        G = Front(m, ring[i], ring[i + 1])
        for yy, mt in ((y0 + 0.02, 'GlowRed'), (y0 + 0.16, 'NeonBlue'), (y1 - 0.12, 'GlowRed'), (y1 - 0.26, 'GlowWarm')):
            tube(G, 0.0, G.L, yy, 0.0, mt, 0.08)
        for f in (0.32, 0.5, 0.68) if i != 1 else ():
            yy = y0 + (y1 - y0) * f
            G.slab(0.3, G.L - 0.3, yy, yy + 0.03, -0.03, 0.0, 'SteelSash', 'ft')
        G.slab(0.0, G.L, y1, y1 + 0.12, -0.08, 0.1, 'SteelBright', 'ftk')
    for k in range(5):                                  # rows of lamps under it
        for j in range(3 if 0 < k < 4 else 1):
            s, d = c + (k - 2) * 1.7, -1.1 - j * 1.1
            F.slab(s - 0.1, s + 0.1, y0 - 0.1, y0, d - 0.1, d + 0.1, 'GlowWarm', 'fltrbk')
    for i, (w, out, top) in enumerate(steps_):           # the crest: chevrons between two tubes on every step
        for s in (c - w + 0.08, c + w - 0.16):
            F.slab(s, s + 0.08, y + 5.7, top - 0.1, -out - 0.05, -out, ('NeonBlue', 'GlowWarm', 'GlowRed')[i], 'flr')
    for k in range(5):
        yy, a = y + 7.2 + k * 1.35, 0.95 if k < 2 else 0.62
        for sg in (-1, 1):
            q4 = [(c, yy), (c + sg * a, yy + 0.55), (c + sg * a, yy + 0.8), (c, yy + 0.25)]
            F.sheet(q4 if sg > 0 else q4[::-1], -2.27, ('GlowRed', 'GlowWarm', 'NeonPink')[k % 3])
    for h in (0.4, 0.75, 1.1):
        F.slab(0.0, L, H - h - 0.12, H - h, -0.57, -0.5, TRIM, 'ftb')
    F.slab(-0.05, L + 0.05, H, H + 0.16, -0.6, 0.2, 'StoneTrim', 'fltrk')
    leaves(F, 3, c - 2.1, 1, y + 0.02, 1.55, 1.9, 2.4)
    leaves(F, 3, c + 2.1, 1, y + 0.02, 1.55, 1.9, 2.4)
    b = F.at(c, 0.7)                                    # the ticket box, poster cases with nothing in them
    m.lathe([(0.75, y), (0.75, y + 1.1)], b, 8, 'CanopyRed', smooth=False, close_top=False)
    m.lathe([(0.7, y + 1.1), (0.7, y + 2.4)], b, 8, 'LobbyWall', smooth=False, close_top=False)
    m.lathe([(0.85, y + 2.4), (0.85, y + 2.65), (0.0, y + 2.75)], b, 8, 'SteelBright', smooth=False)
    for s in (0.12, L - 0.58):
        F.slab(s, s + 0.46, y + 1.0, y + 2.4, -0.56, -0.5, 'GoldTrim', 'fltrb')
        F.slab(s + 0.05, s + 0.41, y + 1.06, y + 2.34, -0.58, -0.56, 'GlowWarm', 'f')


def marquee_row(lod):
    q = LV[lod]
    m = Mesh()
    m.origin = O = ORIGINS['marquee-row']
    at = lambda x, z: (x - O[0], z - O[1])
    F = Front(m, at(ROW_E, ROW_Z), at(ROW_W, ROW_Z))     # the avenue's side, from the east corner
    S = lambda x: ROW_E - x
    floor = lambda x0, x1: ry((x0 + x1) / 2, ROW_Z - 2.0) + 0.12
    runs = [(3495.0, ROW_E, 2, 0), (3482.7, 3495.0, 2, 2), (CINEMA[1], 3482.7, 2, 4), (3452.4, CINEMA[0], 2, 1), (3443.0, 3452.4, 2, 3)]
    y0 = floor(*CINEMA)
    if q >= 2:
        for x0, x1, n, seed in runs:
            y = floor(x0, x1)
            shop_row(m, F, S(x1), S(x0), n, y, q, seed)
            m.cap(outward([at(x0, ROW_Z), at(x1, ROW_Z), at(x1, ROW_B), at(x0, ROW_B)]), y + 5.2, 'Roof')
            for x, dx in ((x0, -1), (x1, 1)):            # the step to the next roof (the last shop's end is the brick wall below)
                if x == ROW_E:
                    continue
                G = Front(m, at(x, ROW_Z), at(x, ROW_B)) if dx < 0 else Front(m, at(x, ROW_B), at(x, ROW_Z))
                G.sheet([(0.0, y + 2.0), (G.L, y + 2.0), (G.L, y + 5.6), (0.0, y + 5.6)], 0.0, CREAM)
        yd = floor(ROW_W, 3443.0)
        corner_diner(m, ROW_W, 3443.0, yd, q)
        m.cap(outward([at(ROW_W + 3.6, ROW_Z), at(3443.0, ROW_Z), at(3443.0, ROW_B), at(ROW_W, ROW_B), at(ROW_W, ROW_Z + 3.6), at(ROW_W + 1.05, ROW_Z + 1.05)]), yd + 4.6, 'Roof')
        G = Front(m, at(ROW_W, ROW_Z + 14.0), at(ROW_W, ROW_B))
        G.sheet([(0.0, DEEP), (G.L, DEEP), (G.L, yd + 4.9), (0.0, yd + 4.9)], 0.0, BR)
    else:
        ring = outward([at(ROW_W, ROW_Z), at(ROW_E, ROW_Z), at(ROW_E, ROW_B), at(ROW_W, ROW_B)])
        m.prism(ring, DEEP, y0 + 5.4, CREAM, 'Roof')
        F.slab(0.0, F.L, y0 + 3.1, y0 + 3.4, -2.0, 0.0, TRIM, 'ftb')
    marquee(m, Front(m, at(CINEMA[1], ROW_Z), at(CINEMA[0], ROW_Z)), y0, q)
    # the hall behind the front, the back and the east side in brick; the shops turn the east corner
    a = [at(3452.0, -1427.0), at(3478.0, -1427.0), at(3478.0, ROW_B), at(3452.0, ROW_B)]
    m.prism(outward(a), y0 + (3.0 if q >= 2 else 5.4), y0 + 7.4, BR, 'Roof')
    if q >= 2:
        m.ledge(outward(a), y0 + 7.1, y0 + 7.4, 0.1, 'StoneTrim')
        B = Front(m, at(ROW_W, ROW_B), at(ROW_E, ROW_B))
        B.sheet([(0.0, DEEP), (B.L, DEEP), (B.L, y0 + 6.0), (0.0, y0 + 4.7)], 0.0, BR)
        E = Front(m, at(ROW_E, ROW_B), at(ROW_E, ROW_Z))
        ye = floor(3495.0, ROW_E)
        shop_row(m, E, E.L - 14.0, E.L, 2, ye, q, 3)
        E.sheet([(0.0, DEEP), (E.L - 14.0, DEEP), (E.L - 14.0, ye + 5.6), (0.0, ye + 5.6)], 0.0, BR)
    if q == 3:
        for k in range(9):                              # doors to the yard, plant on the roofs
            s = 4.0 + k * 8.0
            g = ry(ROW_W + s, ROW_B + 1.5)
            B.slab(s - 0.6, s + 0.6, DEEP, g + 2.2, -0.05, 0.0, 'SteelSash', 'fltr')
        for x, z in ((3437.0, -1408.0), (3447.5, -1415.0), (3484.0, -1420.0), (3491.0, -1408.0), (3500.0, -1416.0)):
            m.box(*at(x, z), 1.3, 0.9, floor(x - 2, x + 2) + 5.0, floor(x - 2, x + 2) + 6.3, 'SteelGrey')
    # the strip's own sign at the way in: a mast, two blank boards, a bent arrow of lamps
    x, z = SIGN
    g = ry(x, z)
    B = Front(m, at(x, z - 1.4), at(x, z + 1.4))
    if q:
        for d in (0.35, 2.45) if q >= 2 else (1.4,):
            m.beam(B.P(d, 0.0, DEEP + 3.0), B.P(d, 0.0, g + 7.6), 0.2, 'SteelBright')
        B.slab(-0.1, 2.9, g + 4.4, g + 6.4, -0.18, 0.18, TRIM, 'fltrbk')
        B.slab(0.35, 2.45, g + 6.6, g + 7.9, -0.18, 0.18, 'CanopyRed', 'fltrbk')
    if q == 3:
        for d, sd in ((-0.2, 'f'), (0.2, 'k')):
            a, b = min(d, 0.0), max(d, 0.0)
            B.slab(0.15, 2.65, g + 4.65, g + 6.15, a, b, 'BoardIvory', sd)
            B.slab(0.55, 2.25, g + 6.78, g + 7.7, a, b, 'BoardIvory', sd)
            for yy in (4.45, 6.25):
                B.slab(-0.05, 2.85, g + yy, g + yy + 0.09, a * 1.2, b * 1.2, 'GlowRed', sd)
        for k in range(7):                              # the arrow: seven lamps bent over the top towards the shops
            t = k / 6 * math.pi * 0.8
            p = B.P(1.4 + 1.9 * math.cos(math.pi - t), 0.0, g + 7.9 + 1.3 * math.sin(t))
            m.lathe([(0.0, p[1] - 0.16), (0.16, p[1]), (0.0, p[1] + 0.16)], (p[0], p[2]), 5, 'GlowWarm', smooth=True, close_top=False)
    return m


SIGN = (3436.0, -1460.5)


ORIGINS = {
    'warehouse': bbox_centre('Ponce City Market'),
    'warehouse-yard': (2330.0, -1350.0),
    'marquee-row': (3464.0, -1420.0),
}
LANDMARKS = {
    'warehouse': dict(replaces='Ponce City Market', height=WAREHOUSE_TOP, kind='large', build=warehouse, skirt=DEEP, apart=True, detail=14000,
                      site=dict(ring=MILL_RING, solid=[dict(p=MILL_RING, h=39.4), dict(p=records('Ponce City Market')[0]['p'], h=69.0)]),
                      entrance=DOOR, origin_is='centre of the tower on the avenue'),
    'warehouse-yard': dict(replaces=[], height=YARD_TOP, kind='large', build=warehouse_yard, skirt=DEEP, apart=True, detail=16000, lazy=260,
                           site=dict(ring=[(2190.0, -1412.0), (2404.0, -1412.0), (2420.0, -1236.0), (2190.0, -1262.0)], solid=yard_solids()),
                           entrance=DOOR, origin_is='between the warehouse\'s wings and the trail'),
    'marquee-row': dict(replaces='Plaza Theatre', height=ROW_TOP, kind='large', build=marquee_row, skirt=DEEP, apart=True, detail=9000, lazy=260,
                        site=dict(ring=[(3430.0, -1441.0), (3508.0, -1441.0), (3508.0, -1386.0), (3430.0, -1386.0)],
                                  solid=[dict(p=[(ROW_W, ROW_Z), (ROW_E, ROW_Z), (ROW_E, ROW_B), (ROW_W, ROW_B)], h=5.6)]),
                        entrance=(3464.0, -1440.0), origin_is='on the picture house\'s middle line, in the block'),
}
PICTURES = {'warehouse': (0.45, 0.9), 'warehouse-yard': (0.8, 0.6), 'marquee-row': (0.5, 0.95)}
