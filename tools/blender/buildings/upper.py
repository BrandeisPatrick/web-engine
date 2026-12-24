"""Family 9, more over the ground floor: windows of the walls the first designs did not cover (brick flats with splayed heads,
steel casements, stone mullions, concrete surrounds, hotel bays with a unit under the glass, loft grids, a guarded
opening), what people put on a balcony, what the services put on a side wall, and roof decks. Same frame, contract and
stretch rule as windows.py; free pieces as roof.py's.

  win-jack        a sash under a splayed brick arch with a stone key, a stone sill
  win-steel       a steel casement in small lights in a stepped stone case
  win-mullion     two sashes and their transom lights round a stone mullion
  win-splay       a light at the back of a precast concrete surround that splays in to it
  win-ptac        a wide light over a metal grille, a narrow vent beside it: hotels and flats of the 1960s on
  win-grid        a black steel grid three lights by four, one part open
  win-guard       a floor-length pair of leaves behind a scrolled iron guard on a stone shelf
  win-ribbon-fin  the ribbon window behind slim upright fins
  balcony-set     two chairs and a round table;  balcony-green planters and a potted shrub
  wall-duct       a metre of kitchen exhaust duct in its straps;  wall-duct-head its hood
  wall-unit       a condenser on wall brackets with its pipes;  wall-ladder three metres of caged ladder
  roof-deck       a roof terrace: decking, a parasol, loungers, planters, a rail to the front
  roof-planter    a long planter of grasses and shrubs;  roof-fan a mushroom exhaust fan on its curb
  roof-cells      phone antennas on a tripod
"""
import math

import dims as D
from frontage import AL, bead
from ground import shrubs
from kit import Parts, bars, pane, rail, reveal
from roof import ex as free
from window_styles import bricks
from windows import FR_W, ex, hung, putty, sash, sill_lintel

BACK = ('z-',)
A, B, C, F, G, M, S, T = 'Aluminium', 'BrickTrim', 'Concrete', 'PaintedMetal', 'Planting', 'DarkMetal', 'Stone', 'Timber'


def jack(lod):
    """A one-over-one sash under a splayed flat arch of bricks on edge with a stone key, a deep stone sill."""
    W, H, r = 1.0, 1.9, 0.2
    e = ex('window', 'a design of FACADE.PAIR / SMALL / PUNCHED (pre-war brick) openings', 1100, W, H, (0.1, 0.1), (0.2, 0.3), (0.7, 1.9), (1.3, 2.7), r)
    if lod == 'far':
        return None, e
    P = Parts(lod)
    reveal(P, 0, 0, W, H, r, B)
    hung(P, W, H, r)
    h, c, n = 0.26, W / 2, 13 if P.near else 3
    q = lambda x: x + (x - c) * 0.3
    row = []
    for i in range(n):
        a, b = -0.03 + (W + 0.06) * i / n, -0.03 + (W + 0.06) * (i + 1) / n
        if i != n // 2:
            row.append([(a, H), (q(a), H + h), (q(b), H + h), (b, H)])
    bricks(P, row, proud=0.02)
    P.ext_z([(c - 0.055, H - 0.03), (c + 0.055, H - 0.03), (c + 0.095, H + h + 0.04), (c - 0.095, H + h + 0.04)], 0, 0.055, S, caps=(False, True))
    sill_lintel(P, W, H, lintel=None)
    return P, e


def steel(lod):
    """A steel casement of small lights in a stone case that steps back twice, a fluted block over its head."""
    W, H, r = 1.3, 1.9, 0.2
    e = ex('window', 'a design of FACADE.PUNCHED / SMALL (stone, stucco) openings', 1300, W, H, (0.2, 0.2), (0.25, 0.3), (0.9, 2.5), (1.3, 2.7), r)
    if lod == 'far':
        return None, e
    P = Parts(lod)
    reveal(P, 0, 0, W, H, r, S)
    z = -r + 0.05
    for w, d in ((0.16, 0.03), (0.08, 0.06)):                                                       # the stepped case
        P.frame(-w, 0, W + w, H + w, w if w < 0.1 else 0.08, 0, d, S, bars=(False, True, True, True), skip=BACK)
    P.box((-0.18, -0.12, -0.03), (W + 0.18, 0, 0.09), S, BACK)
    k = 5 if P.near else 1
    P.box((W / 2 - 0.2, H + 0.06, 0), (W / 2 + 0.2, H + 0.3, 0.075), S, BACK)
    if P.near:
        for i in range(k):
            x = W / 2 - 0.15 + 0.3 * i / (k - 1)
            P.box((x - 0.018, H + 0.09, 0.075), (x + 0.018, H + 0.27, 0.092), S, BACK, bev=0.005)
    pane(P, 0, 0, W, H, z - 0.01)
    nx, ny = (4, 5) if P.near else (2, 3)
    bars(P, 0, 0, W, H, nx, ny, 0.026 if P.near else 0.045, z - 0.015, z + 0.025, M)
    if P.near:
        P.frame(W / 4, H * 0.2, W * 3 / 4, H * 0.8, 0.03, z + 0.02, z + 0.05, M, skip=BACK)            # the opening leaves
        P.box((W / 2 - 0.02, H * 0.2, z + 0.02), (W / 2 + 0.02, H * 0.8, z + 0.055), M, BACK, bev=0)
        P.box((W / 2 + 0.03, H * 0.48, z + 0.05), (W / 2 + 0.05, H * 0.48 + 0.12, z + 0.09), A)
    return P, e


def mullion(lod):
    """Two sashes side by side round a stone mullion, a transom light over each behind a stone bar, a label over all."""
    W, H, r, m = 2.0, 2.0, 0.22, 0.09
    e = ex('window', 'a design of FACADE.PUNCHED / CLASSIC openings (pre-war)', 1700, W, H, (0.2, 0.2), (0.25, 0.6), (1.6, 2.6), (1.6, 3.6), r)
    if lod == 'far':
        return None, e
    P = Parts(lod)
    reveal(P, 0, 0, W, H, r, S)
    bar = H - 0.5
    P.box((W / 2 - m, 0, -r), (W / 2 + m, H, 0.02), S, BACK)
    for x0, x1 in ((0, W / 2 - m), (W / 2 + m, W)):
        P.box((x0, bar, -r), (x1, bar + 0.12, 0.0), S, BACK)
        z = -r + 0.06
        P.frame(x0, 0, x1, bar, FR_W, -r, z, T)
        sash(P, x0 + FR_W, FR_W, x1 - FR_W, bar / 2 + 0.03, z, b=0.09 if P.near else None)
        sash(P, x0 + FR_W, bar / 2 - 0.03, x1 - FR_W, bar - FR_W, z + 0.05, horns=P.near)
        sash(P, x0, bar + 0.12, x1, H, z, nx=3)
    P.frame(-0.1, 0, W + 0.1, H + 0.12, 0.1, 0, 0.04, S, bars=(False, False, True, True), skip=BACK)
    P.box((-0.1, H, 0), (W + 0.1, H + 0.14, 0.05), S, BACK)
    P.ext_x([(0, H + 0.14), (0.05, H + 0.14), (0.13, H + 0.2), (0.13, H + 0.24), (0, H + 0.27)], -0.16, W + 0.16, S)
    P.box((-0.15, -0.13, -0.03), (W + 0.15, 0, 0.1), S, BACK)
    if P.near:
        for x in (-0.1, W):                                                                        # label stops
            P.box((x, H - 0.16, 0), (x + 0.1, H + 0.0, 0.1), S, BACK)
        for x in (W / 2 - m, W / 2 + m - 0.03):
            P.box((x, 0.02, 0.02), (x + 0.03, H - 0.02, 0.035), S, BACK, bev=0)
    return P, e


def splay(lod):
    """One light at the back of a precast surround: the panel stands 0.16 out, its four sides splay in to the frame."""
    W, H, r, o = 1.9, 1.9, 0.14, 0.18
    e = ex('window', 'a design of FACADE.PUNCHED / OFFICE_MODERN openings (modern)', 300, W, H, (0.3, 0.3), (0.35, 0.3), (1.2, 3.4), (1.2, 2.9), r, out=o)
    if lod == 'far':
        return None, e
    P = Parts(lod)
    x, y0, y1, t = 0.24, 0.32, 0.2, 0.07
    out = [(-t, -t), (W + t, -t), (W + t, H + t), (-t, H + t)]
    lip = [(0.0, 0.0), (W, 0.0), (W, H), (0.0, H)]
    inn = [(x, y0), (W - x, y0), (W - x, H - y1), (x, H - y1)]
    c = (W / 2, H / 2)
    for i in range(4):
        j = (i + 1) % 4
        q = ((out[i][0] + out[j][0]) / 2 - c[0], (out[i][1] + out[j][1]) / 2 - c[1])
        P.face([(*out[i], 0), (*out[j], 0), (*out[j], o), (*out[i], o)], C, (*q, 0))
        P.face([(*out[i], o), (*out[j], o), (*lip[j], o), (*lip[i], o)], C, (0, 0, 1))
        P.face([(*lip[i], o), (*lip[j], o), (*inn[j], -r + 0.05), (*inn[i], -r + 0.05)], C, (-q[0], -q[1], 0.4))
    z = -r + 0.03
    pane(P, x, y0, W - x, H - y1, z)
    P.frame(x, y0, W - x, H - y1, 0.045, z - 0.01, z + 0.035, M, skip=BACK)
    if P.near:
        bead(P, x + 0.045, y0 + 0.045, W - x - 0.045, H - y1 - 0.045, z, mat=M)
        for px in (0.12, W - 0.12):                                                                # the panel's lifting plugs
            P.tube((px, H + 0.03, o), (px, H + 0.03, o + 0.004), 0.025, M, 7, caps=(False, True))
        P.box((W / 2 - 0.05, -t - 0.002, 0.05), (W / 2 + 0.05, -t, 0.09), M, bev=0)
    return P, e


def ptac(lod):
    """A wide light with a narrow vent beside it over a metal panel, a unit's louvred grille in the panel."""
    W, H, r, sp = 2.1, 2.1, 0.12, 0.62
    e = ex('window', 'a design of FACADE.PUNCHED / PAIR openings (modern)', 750, W, H, (0.95, 0.7), (sp + 0.05, 0.1), (1.3, 3.4), (1.5, 2.9), r)
    if lod == 'far':
        return None, e
    P = Parts(lod)
    z = -r + 0.04
    reveal(P, 0, 0, W, H, r, C)
    P.box((0, 0, -r), (W, sp, -0.05), F, BACK)
    pane(P, 0, sp, W, H, z - 0.01)
    P.frame(0, 0, W, H, 0.05, z - 0.03, z + 0.05, A, skip=BACK)
    P.box((0.05, sp - 0.03, z), (W - 0.05, sp + 0.04, z + 0.06), A, BACK)
    x = W - 0.6
    P.box((x - 0.025, sp, z - 0.03), (x + 0.025, H, z + 0.04), A, BACK)
    P.box((0.12, 0.1, -0.05), (0.98, sp - 0.1, -0.005), M, BACK)                                    # the grille
    if P.near:
        n = 9
        for i in range(n):
            y = 0.12 + (sp - 0.24) * i / n
            P.loft([[(0.14, y, 0.015), (0.96, y, 0.015)], [(0.14, y + 0.03, -0.004), (0.96, y + 0.03, -0.004)]], A, caps=(False, False))
        P.frame(0.1, 0.08, 1.0, sp - 0.08, 0.025, -0.005, 0.02, A, skip=BACK)
        P.frame(x + 0.025, sp + 0.04, W - 0.05, H - 0.05, 0.035, z + 0.03, z + 0.055, A, skip=BACK)
        P.box((x + 0.035, sp + 0.6, z + 0.055), (x + 0.055, sp + 0.74, z + 0.09), M)
        P.box((1.02, 0.02, -0.05), (1.035, sp - 0.03, -0.046), M, BACK, bev=0)
    else:
        P.face([(0.14, 0.12, 0.0), (0.96, 0.12, 0.0), (0.96, sp - 0.12, 0.0), (0.14, sp - 0.12, 0.0)], A, (0, 0, 1), uv='Grille')
    P.box((-0.06, -0.09, -0.02), (W + 0.06, 0, 0.06), C, BACK)
    return P, e


def grid(lod):
    """A black steel grid of three lights by four, a pair of them on hinges, a slim channel round the opening."""
    W, H, r = 2.4, 2.5, 0.16
    e = ex('window', 'a design of FACADE.MODERN_RES / OFFICE_MODERN openings', 800, W, H, (0.1, 0.1), (0.1, 0.1), (1.7, 3.8), (1.7, 3.2), r)
    if lod == 'far':
        return None, e
    P = Parts(lod)
    z = -r + 0.05
    reveal(P, 0, 0, W, H, r, M)
    pane(P, 0, 0, W, H, z - 0.01)
    bars(P, 0, 0, W, H, 3, 4, 0.045 if P.near else 0.06, z - 0.02, z + 0.035, M)
    P.frame(-0.06, -0.06, W + 0.06, H + 0.06, 0.06, 0, 0.045, M, skip=BACK)
    if P.near:
        for i in range(3):
            for j in range(4):
                a, b, c, d = W * i / 3 + 0.024, W * (i + 1) / 3 - 0.024, H * j / 4 + 0.024, H * (j + 1) / 4 - 0.024
                putty(P, a, c, b, d, z - 0.008, z + 0.02, M)
        P.frame(W / 3, H / 4, 2 * W / 3, H * 3 / 4, 0.04, z + 0.035, z + 0.06, M, skip=BACK)
        P.box((W / 2 - 0.02, H / 4, z + 0.035), (W / 2 + 0.02, H * 3 / 4, z + 0.06), M, BACK, bev=0)
        P.box((W / 2 + 0.03, H * 0.46, z + 0.06), (W / 2 + 0.05, H * 0.46 + 0.14, z + 0.1), A)
    return P, e


def scroll(P, x, y, s, z, mat, r=0.0075):
    """An S scroll of iron, s across, centred on (x, y)."""
    pts = []
    for q in (1, -1):
        c = y + q * s * 0.52
        arcp = [(x + q * s * 0.5 * (0.35 + 0.65 * t) * math.cos(math.radians(-90 * q + q * 300 * (1 - t))), c + s * 0.5 * (0.35 + 0.65 * t) * math.sin(math.radians(-90 * q + q * 300 * (1 - t))), z) for t in (0.0, 0.25, 0.5, 0.75, 1.0)]
        pts += arcp if q > 0 else list(reversed(arcp))
    return P.sweep(pts, r, mat, 3)


def guard(lod):
    """A floor-length pair of leaves under a transom behind a scrolled iron guard on a stone shelf with two brackets, a
    moulded head: the first floor of a grand street."""
    W, H, r = 1.6, 2.9, 0.2
    e = ex('window', 'a design of FACADE.CLASSIC openings', 2700, W, H, (0.15, 0.15), (1.2, 0.6), (1.2, 2.4), (2.4, 3.6), r, out=0.4)
    if lod == 'far':
        return None, e
    P = Parts(lod)
    z, tb, zb = -r + 0.06, H - 0.52, 0.3
    reveal(P, 0, 0, W, H, r, S)
    P.frame(0, 0, W, H, FR_W, z - 0.05, z + 0.05, T, skip=BACK)
    P.box((FR_W, tb, z - 0.03), (W - FR_W, tb + 0.07, z + 0.05), T, BACK)
    for x0, x1 in ((FR_W, W / 2), (W / 2, W - FR_W)):
        sash(P, x0, 0.03, x1, tb, z, w=0.075, ny=3, b=0.3 if P.near else None)
    sash(P, FR_W, tb + 0.07, W - FR_W, H - FR_W, z, w=0.045, nx=3)
    P.frame(-0.13, 0, W + 0.13, H + 0.13, 0.13, 0, 0.05, S, bars=(False, True, True, True), skip=BACK)
    P.box((-0.13, H + 0.13, 0), (W + 0.13, H + 0.3, 0.04), S, BACK)
    P.ext_x([(0, H + 0.3), (0.08, H + 0.3), (0.12, H + 0.36), (0.22, H + 0.4), (0.22, H + 0.45), (0, H + 0.49)], -0.2, W + 0.2, S)
    P.box((-0.25, -0.12, 0), (W + 0.25, 0, 0.4), S, BACK)                                            # the shelf, its brackets
    for x in (-0.08, W + 0.08):
        P.ext_x([(0, -0.42), (0.08, -0.4), (0.14, -0.28), (0.3, -0.18), (0.32, -0.12), (0, -0.12)], x - 0.06, x + 0.06, S)
    for y in (0.07, 0.2, 0.92, 1.0):
        P.box((-0.18, y, zb - 0.012), (W + 0.18, y + 0.025, zb + 0.012), M, bev=0)
        for x in (-0.18, W + 0.155):
            P.box((x, y, 0), (x + 0.025, y + 0.025, zb), M, BACK, bev=0)
    n = 7
    for i in range(n + 1):
        x = -0.17 + (W + 0.34) * i / n
        P.box((x - 0.011, 0.0, zb - 0.011), (x + 0.011, 1.0, zb + 0.011), M, ('y-',), bev=0)
        if P.near and i < n:
            scroll(P, x + (W + 0.34) / n / 2, 0.57, 0.17, zb, M)
    return P, e


def ribbon_fin(lod):
    """win-ribbon behind slim upright fins on a sill and a head channel, a fin every 0.6."""
    W, H, r, o = 3.0, 1.9, 0.14, 0.3
    e = ex('run', 'a design of FACADE.RIBBON (one per floor run)', 420, W, H, (0.03, 0.03), (0.05, 0.05), (2.0, 4.0), (1.4, 2.4), r, out=o)
    if lod == 'far':
        return None, e
    P = Parts(lod)
    z, E = -r + 0.04, ('x-', 'x+', 'z-')
    P.face([(0, 0, 0), (W, 0, 0), (W, 0, -r), (0, 0, -r)], C, (0, 1, 0))
    P.face([(0, H, 0), (W, H, 0), (W, H, -r), (0, H, -r)], C, (0, -1, 0))
    pane(P, 0, 0, W, H, z - 0.01)
    P.box((0, 0, z - 0.03), (W, 0.06, z + 0.04), A, E)
    P.box((0, H - 0.06, z - 0.03), (W, H, z + 0.04), A, E)
    for x in (0.0, W / 2):
        P.box((x, 0.06, z - 0.03), (x + 0.045, H - 0.06, z + 0.05), A, BACK)
    for y in (-0.1, H + 0.04):
        P.box((0, y, 0.02), (W, y + 0.06, 0.1), F, ('x-', 'x+'))
    n = 5
    for i in range(n):
        x = W * (i + 0.5) / n
        P.box((x - 0.025, -0.16, 0.08), (x + 0.025, H + 0.16, o), F, bev=0.01 if P.near else 0)
        if P.near:
            for y in (-0.09, H + 0.05):
                P.box((x - 0.05, y, 0.1), (x + 0.05, y + 0.04, 0.115), M, BACK, bev=0)
    return P, e


# ------------------------------------------------------------------ balconies and side walls
def chair(P, x, z, q, mat=M):
    """A slatted chair 0.5 square facing the table: q -1 or 1 along x."""
    b = x - q * 0.2
    for i in range(4 if P.near else 1):
        w = 0.4 / (4 if P.near else 1)
        P.box((x - 0.2 + i * w, 0.42, z - 0.2), (x - 0.2 + (i + 0.85) * w, 0.445, z + 0.2), T, bev=0)
        P.box((b - 0.015, 0.55 + i * w * 0.85, z - 0.2), (b + 0.015, 0.55 + (i * 0.85 + 0.7) * w, z + 0.2), T, bev=0)
    for dx in (-0.18, 0.18):
        for dz in (-0.18, 0.18):
            P.box((x + dx - 0.012, 0, z + dz - 0.012), (x + dx + 0.012, 0.42 if dx * q > 0 else 0.92, z + dz + 0.012), mat, ('y-',), bev=0)
    return P


def balcony_set(lod):
    """Two folding chairs and a round table with a cup and a plant on it, 1.7 x 0.6."""
    e = dict(kind='wall', replaces='new (a balcony)', nearTris=900, W=1.7, H=0.95, note='centred: x -0.85 .. 0.85, z 0.2 .. 0.8')
    P = Parts(lod)
    if P.far:
        P.box((-0.8, 0, 0.3), (0.8, 0.75, 0.7), M, ('y-', 'z-'))
        return P, e
    chair(P, -0.6, 0.5, 1); chair(P, 0.6, 0.5, -1)
    n = P.seg(8)
    P.lathe([(0.3, 0.7), (0.3, 0.725)], M, 8, c=(0, 0.5))
    P.tube((0, 0, 0.5), (0, 0.7, 0.5), 0.02, M, 5, caps=(False, False))
    P.box((-0.2, 0, 0.3), (0.2, 0.02, 0.7), M, bev=0)
    if P.near:
        P.lathe([(0.05, 0.725), (0.06, 0.83)], B, 7, c=(0.08, 0.44))
        P.lathe([(0.04, 0.83), (0.11, 0.9), (0.08, 0.99), (0.01, 1.03)], G, 6, c=(0.08, 0.44))
        P.lathe([(0.03, 0.725), (0.035, 0.79)], S, 7, c=(-0.12, 0.56))
    return P, e


def leaves(P, x, y, z, r, h, seed=0):
    """A loose potted shrub: a few leaf blades out of a mound."""
    P.lathe([(r * 0.45, y), (r * 0.9, y + h * 0.3), (r * 0.75, y + h * 0.7), (r * 0.2, y + h * 0.95)], G, 7, c=(x, z))
    for i in range(9 if P.near else 0):
        a = 2.4 * i + seed
        u, v, t = math.cos(a), math.sin(a), 0.75 + 0.45 * ((i * 5 + seed) % 3) / 3
        b = (x + u * r * 0.3, y + h * 0.45, z + v * r * 0.3)
        P.plate([(b[0] - v * 0.03, b[1], b[2] + u * 0.03), (b[0] + v * 0.03, b[1], b[2] - u * 0.03), (x + u * r * 1.35 * t + v * 0.02, y + h * (0.9 + 0.25 * t), z + v * r * 1.35 * t - u * 0.02), (x + u * r * 1.35 * t - v * 0.02, y + h * (0.9 + 0.25 * t), z + v * r * 1.35 * t + u * 0.02)], G, (u, 0.7, v))


def balcony_green(lod):
    """A long planter of trailing green at a balcony's rail and a potted shrub beside it, 1.8 x 0.8."""
    e = dict(kind='wall', replaces='new (a balcony)', nearTris=1100, W=1.8, H=1.2, note='centred: x -0.9 .. 0.9, z 0.25 .. 1.05')
    P = Parts(lod)
    if P.far:
        P.box((-0.9, 0.2, 0.75), (0.35, 0.65, 1.05), G, ('y-', 'z-'))
        P.box((0.45, 0.3, 0.3), (0.85, 1.1, 0.7), G, ('y-', 'z-'))
        return P, e
    P.box((-0.9, 0, 0.78), (0.35, 0.32, 1.04), F, ('y+',))
    P.face([(-0.88, 0.28, 0.8), (0.33, 0.28, 0.8), (0.33, 0.28, 1.02), (-0.88, 0.28, 1.02)], M, (0, 1, 0))
    shrubs(P, -0.86, 0.32, 0.28, 0.78, 1.04, 0.42, seed=3)
    P.lathe([(0.13, 0), (0.18, 0.34), (0.2, 0.34), (0.2, 0.38), (0.15, 0.38)], B, 8, c=(0.65, 0.5), caps=(True, True))
    leaves(P, 0.65, 0.36, 0.5, 0.26, 0.75, 1)
    return P, e


def wall_duct(lod):
    """A metre of rectangular exhaust duct 0.5 x 0.4 on a wall: standing seams, a strap; stacks up y."""
    e = dict(kind='run-y', replaces='new (a side wall)', nearTris=150, L=1.0, W=0.5, out=0.48, note='centred: x -0.25 .. 0.25')
    P = Parts(lod)
    P.box((-0.25, 0, 0.08), (0.25, 1, 0.48), A, ('y-', 'y+', 'z-') if P.far else ('y-', 'y+'), bev=0)
    if P.far:
        return P, e
    P.box((-0.28, 0.0, 0.05), (0.28, 0.045, 0.51), A, bev=0.004 if P.near else 0)
    if P.near:
        P.box((-0.3, 0.5, 0), (0.3, 0.55, 0.49), M, BACK, bev=0)
        for q in ((-0.25, 0.25), (0.25, -0.25)):                                                    # the cross break
            P.loft([[(q[0], 0.06, 0.481), (q[0] + (0.02 if q[0] < 0 else -0.02), 0.06, 0.481)], [(q[1] - (0.02 if q[0] < 0 else -0.02), 0.98, 0.481), (q[1], 0.98, 0.481)]], A, caps=(False, False))
    return P, e


def wall_duct_head(lod):
    """The duct's top: a bend off the wall into a rain hood with a screen, 1.0 tall."""
    e = dict(kind='wall', replaces='new (a side wall)', nearTris=230, W=0.6, H=1.0, out=0.9, note='centred: x -0.3 .. 0.3')
    P = Parts(lod)
    P.ext_x([(0.08, 0), (0.48, 0), (0.48, 0.25), (0.9, 0.5), (0.9, 0.95), (0.4, 0.95), (0.08, 0.6)], -0.25, 0.25, A)
    if P.far:
        return P, e
    P.box((-0.3, 0.9, 0.36), (0.3, 1.0, 1.0), A)
    P.face([(-0.22, 0.52, 0.905), (0.22, 0.52, 0.905), (0.22, 0.88, 0.905), (-0.22, 0.88, 0.905)], M, (0, 0, 1), uv='Grille')
    if P.near:
        P.frame(-0.25, 0.49, 0.25, 0.91, 0.03, 0.9, 0.93, A)
    return P, e


def wall_unit(lod):
    """A split system's condenser 0.85 x 0.65 on two wall brackets, its fan behind a guard, pipes to the wall."""
    e = dict(kind='wall', replaces='new (a side wall)', nearTris=900, W=0.9, H=0.8, out=0.5, note='centred: x -0.45 .. 0.45, its foot at y 0')
    P = Parts(lod)
    P.box((-0.43, 0.04, 0.1), (0.43, 0.7, 0.44), A, bev=None if P.near else 0)
    if P.far:
        return P, e
    n = P.seg(8)
    c = (-0.1, 0.37)
    P.face([(c[0] + 0.27 * math.cos(2 * math.pi * i / n), c[1] + 0.27 * math.sin(2 * math.pi * i / n), 0.443) for i in range(n)], M, (0, 0, 1))
    for x in (-0.33, 0.33):
        P.ext_x([(0, -0.3), (0.05, -0.3), (0.45, 0.0), (0.45, 0.04), (0, 0.04)], x - 0.018, x + 0.018, M)
    if P.near:
        for rr in (0.09, 0.16, 0.23, 0.28):
            P.sweep([(c[0] + rr * math.cos(2 * math.pi * i / 12), c[1] + rr * math.sin(2 * math.pi * i / 12), 0.455) for i in range(13)], 0.006, A, 3)
        for k in range(5):
            P.box((0.24, 0.14 + 0.11 * k, 0.44), (0.4, 0.18 + 0.11 * k, 0.447), M, BACK, bev=0)
        P.sweep([(0.38, 0.12, 0.3), (0.52, 0.12, 0.3), (0.52, 0.12, 0.04), (0.52, 0.95, 0.03)], 0.02, C, 5)
    else:
        P.box((-0.32, 0.35, 0.44), (0.12, 0.39, 0.455), A, bev=0)
    return P, e


def wall_ladder(lod):
    """Three metres of steel ladder 0.45 wide with a cage of three hoops and five straps; stacks up y."""
    e = dict(kind='run-y', replaces='new (a side wall)', nearTris=700, L=3.0, W=0.5, out=0.85, note='centred: x -0.25 .. 0.25')
    P = Parts(lod)
    if P.far:
        return None, e
    for x in (-0.225, 0.225):
        P.box((x - 0.012, 0, 0.17), (x + 0.012, 3, 0.23), F, ('y-', 'y+'), bev=0)
        for y in (0.4, 1.9):
            P.box((x - 0.02, y, 0), (x + 0.02, y + 0.05, 0.17), F, BACK, bev=0)
    for i in range(10 if P.near else 5):
        y = 3.0 * (i + 0.5) / (10 if P.near else 5)
        P.tube((-0.225, y, 0.2), (0.225, y, 0.2), 0.011 if P.near else 0.018, F, 4, caps=(False, False))
    n = 8 if P.near else 5
    hoop = lambda t: (0.34 * math.cos(t), 0.22 + 0.62 * math.sin(t))
    for y in (0.2, 1.2, 2.2):
        pts = [hoop(math.pi * i / n) for i in range(n + 1)]
        for (x0, z0), (x1, z1) in zip(pts, pts[1:]):
            P.plate([(x0, y, z0), (x1, y, z1), (x1, y + 0.05, z1), (x0, y + 0.05, z0)], F, (x0 + x1, 0, z0 + z1 - 0.4))
    for i in range(5 if P.near else 3):
        x, z = hoop(math.pi * (i + 0.5) / (5 if P.near else 3))
        P.box((x - 0.02, 0, z - 0.006), (x + 0.02, 3, z + 0.006), F, ('y-', 'y+'), bev=0)
    return P, e


# ------------------------------------------------------------------ roofs
def roof_deck(lod):
    """A roof terrace 6.0 x 3.6: boards on a frame, a parasol over a table, two loungers, planters at both ends, a glass and
    steel rail along the front (+z)."""
    sx, sz = 6.0, 3.6
    e = free('new (roofs of flats, hotels, offices)', 3200, sx, 3.0, sz, scale='uniform')
    P = Parts(lod)
    P.box((-sx / 2, 0, -sz / 2), (sx / 2, 0.16, sz / 2), T, ('y-',))
    n = P.seg(6) if not P.far else 6
    c = (-0.9, 0.0)
    rim = [(c[0] + 1.35 * math.cos(2 * math.pi * i / n), 2.35, c[1] + 1.35 * math.sin(2 * math.pi * i / n)) for i in range(n)]
    for i in range(n):
        P.plate([rim[i], rim[(i + 1) % n], (c[0], 2.85, c[1])], 'Canvas', (rim[i][0] - c[0], 1.0, rim[i][2] - c[1]))
    for x in (-sx / 2 + 0.3, sx / 2 - 0.3):
        P.box((x - 0.28, 0.16, -sz / 2 + 0.1), (x + 0.28, 0.7, sz / 2 - 0.2), S, ('y+', 'y-'))
        if P.far:
            P.box((x - 0.25, 0.7, -sz / 2 + 0.15), (x + 0.25, 1.35, sz / 2 - 0.25), G)
    if P.far:
        return P, e
    for x in (-sx / 2 + 0.3, sx / 2 - 0.3):
        for k in range(4 if P.near else 2):
            m = 4 if P.near else 2
            z = -sz / 2 + 0.1 + (sz - 0.3) * (k + 0.5) / m
            leaves(P, x, 0.62, z, 0.36 if P.near else 0.6, 0.75 + 0.2 * (k % 2), k)
    P.tube((c[0], 0.16, c[1]), (c[0], 2.85, c[1]), 0.03, A, 6)
    P.lathe([(0.55, 0.86), (0.55, 0.9)], T, 10, c=c)
    for x in (0.7, 1.7):                                                                          # loungers
        P.box((x - 0.33, 0.42, -0.6), (x + 0.33, 0.52, 0.95), 'Canvas')
        P.loft([[(x - 0.33, 0.45, -0.6), (x + 0.33, 0.45, -0.6), (x + 0.33, 0.53, -0.55), (x - 0.33, 0.53, -0.55)], [(x - 0.33, 0.98, -1.05), (x + 0.33, 0.98, -1.05), (x + 0.33, 1.04, -0.98), (x - 0.33, 1.04, -0.98)]], 'Canvas')
        for z in (-0.5, 0.85):
            for q in (-0.28, 0.28):
                P.box((x + q - 0.02, 0.16, z - 0.02), (x + q + 0.02, 0.42, z + 0.02), M, ('y-', 'y+'), bev=0)
    if P.near:
        for q, zz in ((-0.8, 0.0), (0.8, 0.0)):
            chair_at = Parts(lod)
            chair(chair_at, 0, 0, 1 if q < 0 else -1)
            b = len(P.verts)
            P.verts += [type(v)((v.x + c[0] + q, v.y + 0.16, v.z + zz)) for v in chair_at.verts]
            P.faces += [(tuple(b + i for i in idx), m, uv) for idx, m, uv in chair_at.faces]
        for i in range(1, 9):
            z = -sz / 2 + sz * i / 9
            P.box((-sx / 2 + 0.6, 0.159, z - 0.008), (sx / 2 - 0.6, 0.1605, z + 0.008), M, ('y-',), bev=0)
    rail(P, [(-sx / 2 + 0.05, 0.16, sz / 2 - 0.06), (sx / 2 - 0.05, 0.16, sz / 2 - 0.06)], 1.07, A, post_every=1.5, r=0.022, top=0.028, balusters=0.13)
    return P, e


def roof_planter(lod):
    """A roof's planter 3.0 x 0.8: a metal trough of shrubs and grasses to 1.5."""
    e = free('new (roofs)', 1100, 3.0, 1.5, 0.8, scale='xyz')
    P = Parts(lod)
    P.box((-1.5, 0, -0.4), (1.5, 0.6, 0.4), F, ('y-', 'y+'))
    if P.far:
        P.box((-1.45, 0.6, -0.35), (1.45, 1.2, 0.35), G, ('y-',))
        return P, e
    P.face([(-1.48, 0.56, -0.38), (1.48, 0.56, -0.38), (1.48, 0.56, 0.38), (-1.48, 0.56, 0.38)], M, (0, 1, 0))
    n = 7 if P.near else 4
    for i in range(n):
        leaves(P, -1.5 + 3.0 * (i + 0.5) / n, 0.5, 0.08 * (i % 3 - 1), 0.32 if P.near else 0.45, 0.6 + 0.3 * ((i * 3) % 4) / 3, i)
    return P, e


def roof_fan(lod):
    """A mushroom exhaust fan 0.9 across on its curb."""
    e = free('new (roofs)', 700, 0.95, 0.95, 0.95, scale='uniform')
    P = Parts(lod)
    P.box((-0.34, 0, -0.34), (0.34, 0.35, 0.34), C, ('y-',))
    P.lathe([(0.28, 0.35), (0.3, 0.5)], A, 8, caps=(False, False))
    P.lathe([(0.3, 0.44), (0.475, 0.46), (0.47, 0.6), (0.4, 0.74), (0.2, 0.78)], A, 8 if not P.far else 6, caps=(True, True))
    if P.far:
        return P, e
    P.lathe([(0.2, 0.78), (0.2, 0.93), (0.12, 0.95)], A, 7, caps=(False, True))
    if P.near:
        P.tube((0.2, 0.86, 0), (0.42, 0.2, 0.3), 0.012, M, 4)
        P.box((-0.38, 0.33, -0.38), (0.38, 0.37, 0.38), A, bev=0)
    return P, e


def roof_cells(lod):
    """A tripod of phone antennas: three tall white panels in sectors, their radios behind them, ballast on the feet."""
    e = free('new (roofs)', 1200, 2.2, 3.4, 2.2, scale='uniform')
    P = Parts(lod)
    P.tube((0, 0, 0), (0, 3.2, 0), 0.05, A, 6)
    for k in range(3):
        t = math.radians(90 + 120 * k)
        u, v = math.cos(t), math.sin(t)
        c = (u * 0.75, v * 0.75)
        w = (-v * 0.15, u * 0.15)
        d = (u * 0.09, v * 0.09)
        ring = [(c[0] - w[0], c[1] - w[1]), (c[0] + w[0], c[1] + w[1]), (c[0] + w[0] + d[0], c[1] + w[1] + d[1]), (c[0] - w[0] + d[0], c[1] - w[1] + d[1])]
        P.ext_y(ring, 1.5, 3.4, F)
        if P.far:
            continue
        for y in (1.8, 3.0):
            P.tube((0, y, 0), (c[0], y, c[1]), 0.03, A, 4)
        P.tube((0, 1.6, 0), (u * 1.05, 0.1, v * 1.05), 0.035, A, 4)
        P.box((u * 0.95 - 0.22, 0, v * 0.95 - 0.22), (u * 0.95 + 0.22, 0.2, v * 0.95 + 0.22), C, ('y-',))
        if P.near:
            q = (u * 0.45, v * 0.45)
            P.box((q[0] - 0.13, 1.9, q[1] - 0.13), (q[0] + 0.13, 2.4, q[1] + 0.13), F)
            P.sweep([(q[0], 1.9, q[1]), (q[0] * 0.6, 1.5, q[1] * 0.6), (0.06, 0.9, 0)], 0.012, M, 4)
    return P, e


PIECES = [
    ('win-jack', jack, (250, 0)),
    ('win-steel', steel, (300, 0)),
    ('win-mullion', mullion, (520, 0)),
    ('win-splay', splay, (90, 0)),
    ('win-ptac', ptac, (160, 0)),
    ('win-grid', grid, (180, 0)),
    ('win-guard', guard, (700, 0)),
    ('win-ribbon-fin', ribbon_fin, (160, 0)),
    ('balcony-set', balcony_set, (330, 8)),
    ('balcony-green', balcony_green, (300, 16)),
    ('wall-duct', wall_duct, (30, 8)),
    ('wall-duct-head', wall_duct_head, (60, 24)),
    ('wall-unit', wall_unit, (90, 14)),
    ('wall-ladder', wall_ladder, (260, 0)),
]
ROOF = [
    ('roof-deck', roof_deck, (900, 90)),
    ('roof-planter', roof_planter, (260, 24)),
    ('roof-fan', roof_fan, (140, 90)),
    ('roof-cells', roof_cells, (240, 60)),
]
