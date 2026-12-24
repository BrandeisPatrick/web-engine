"""Family 3 and 4, more designs: cornices, courses, wall panels between windows, crests and balustrades on the roof line,
balconies, chimneys, tanks and roof terraces. What gives two buildings of one height and wall a different top and a
different face (src/world/KitMix.js KIT_MIX picks). Frames and rules as trim.py (runs and corners), windows.py
(stacks) and roof.py (free pieces).

  cornice-dentil     a small stone cornice on a dentil band            cornice-corbel    brick corbel arches (mills, walk-ups)
  cornice-deco       a stepped band of flutes and chevrons (1930s)     string-fret       a course with a key pattern
  balustrade         turned balusters on the parapet, with pedestals   crest-*           a centrepiece on the front's roof line
  spandrel-*         a panel under a window                            balcony-*         bellied iron, solid panels, a box loggia
"""
import math

import dims as D
import trim
from kit import Parts, rail
from roof import coping, ex as free, shell
from trim import _corner_piece, _ex, corner, curve, dentils, run
from window_styles import console, hood_cap

S, B, M, T = 'Stone', 'BrickTrim', 'DarkMetal', 'Timber'
BACK = ('z-',)

# ------------------------------------------------------------------ profiles (z out, y up)
DENTIL = [(0, 0), (0.05, 0.0), (0.05, 0.16), (0.09, 0.18), (0.09, 0.32), (0.34, 0.36), (0.34, 0.45), (0.4, 0.5), (0.4, 0.55), (0, 0.55)]
CORBEL = [(0, 0), (0.03, 0), (0.03, 0.5), (0.12, 0.5), (0.12, 0.62), (0.17, 0.62), (0.17, 0.74), (0.22, 0.74), (0.22, 0.86), (0, 0.86)]
DECO = [(0, 0), (0.05, 0), (0.05, 0.1), (0.09, 0.1), (0.09, 0.72), (0.14, 0.72), (0.14, 0.84), (0.19, 0.84), (0.19, 0.95), (0, 0.95)]
FRET = [(0, 0), (0.07, 0), (0.07, 0.05), (0.04, 0.05), (0.04, 0.27), (0.07, 0.27), (0.1, 0.33), (0, 0.33)]
trim.PROFILES.update(dentil=DENTIL, corbel=CORBEL, deco=DECO, fret=FRET)
trim.NEAR.update(
    dentil=[(0, 0), (0.02, 0)] + curve((0.02, 0), (0.05, 0.03), 'convex', 3) + [(0.05, 0.13)] + curve((0.05, 0.13), (0.09, 0.18), 'concave', 3)
           + [(0.09, 0.32), (0.31, 0.35), (0.31, 0.342), (0.322, 0.342), (0.322, 0.354), (0.34, 0.36), (0.34, 0.445)]
           + curve((0.34, 0.445), (0.4, 0.52), 's', 4) + [(0.4, 0.55), (0, 0.55)],
    corbel=[(0, 0), (0.03, 0), (0.03, 0.5), (0.12, 0.5), (0.12, 0.575), (0.145, 0.575), (0.145, 0.65), (0.17, 0.65), (0.17, 0.725), (0.195, 0.725),
            (0.195, 0.8), (0.22, 0.8), (0.22, 0.86), (0, 0.875)],
    deco=[(0, 0), (0.05, 0), (0.05, 0.1), (0.09, 0.1), (0.09, 0.72), (0.12, 0.72), (0.12, 0.77), (0.14, 0.77), (0.14, 0.84), (0.165, 0.84), (0.165, 0.9),
          (0.19, 0.9), (0.19, 0.95), (0, 0.96)],
    fret=[(0, 0), (0.055, 0), (0.07, 0.015), (0.07, 0.04), (0.06, 0.05), (0.04, 0.05), (0.04, 0.27), (0.06, 0.27)] + curve((0.06, 0.27), (0.1, 0.32), 's', 4)
         + [(0.1, 0.33), (0, 0.345)])


def cornice_dentil(lod):
    e = _ex('run', 'cornice() on smaller pre-war fronts', 260, "the band's bottom on the face", P=0.4, H=0.55, scale='uniform by P / 0.4')
    P = run(DENTIL, lod, S)
    if P.near:
        dentils(P, 0, 1, S, 0.09, 0.17, 0.2, 0.31)
    elif P.mid:
        for i in range(5):
            P.box((0.1 + 0.2 * i - 0.05, 0.2, 0.09), (0.1 + 0.2 * i + 0.05, 0.31, 0.17), S, ('z-', 'y+'))
    return P, e


def cornice_corbel(lod):
    """A brick cornice: little arches on corbels over a recessed band, four courses stepping out over them."""
    e = _ex('run', 'cornice() on brick buildings', 420, "the arcade's bottom on the face", P=0.22, H=0.86, scale='uniform by P / 0.22')
    P = run(CORBEL, lod, B)
    if P.far:
        return P, e
    n = 4 if P.near else 2                                                                       # arches a metre
    w = 1.0 / n
    for i in range(n):
        x0, x1, r = w * i, w * (i + 1), w / 2 - 0.045
        c = (x0 + x1) / 2
        k = 5 if P.near else 2
        pts = [(c - r * math.cos(math.pi * j / k), 0.26 + r * math.sin(math.pi * j / k)) for j in range(k + 1)]
        for half in (0, 1):                                                                      # the spandrels round the arch
            q = pts[:k // 2 + 1] + ([((c), 0.26 + r)] if k % 2 else []) if half == 0 else ([((c), 0.26 + r)] if k % 2 else []) + pts[(k + 1) // 2:]
            edge = x0 if half == 0 else x1
            poly = ([(edge, 0.26)] + q + [(c, 0.5), (edge, 0.5)]) if half == 0 else ([(c, 0.5)] + q + [(edge, 0.26), (edge, 0.5)])
            P.face([(x, y, 0.1) for x, y in poly], B, (0, 0, 1))
        for (xa, ya), (xb, yb) in zip(pts, pts[1:]):
            P.face([(xa, ya, 0.1), (xb, yb, 0.1), (xb, yb, 0.03), (xa, ya, 0.03)], B, (c - (xa + xb) / 2, 0.26 - (ya + yb) / 2, 0))
    for i in range(n + 1):                                                                       # the corbels they stand on
        x = w * i
        a, b = max(0.0, x - 0.045), min(1.0, x + 0.045)
        P.ext_x([(0.03, 0.1), (0.055, 0.1), (0.055, 0.17), (0.08, 0.17), (0.08, 0.22), (0.1, 0.22), (0.1, 0.27), (0.03, 0.27)] if P.near
                else [(0.03, 0.1), (0.1, 0.26), (0.03, 0.26)], a, b, B, caps=(a > 0, b < 1))
    if P.near:
        for i in range(8):                                                                       # a sawtooth course between the steps
            x = (i + 0.5) / 8
            P.ext_y([(x - 0.045, 0.145), (x, 0.19), (x + 0.045, 0.145)], 0.585, 0.645, B, caps=(True, False))
    return P, e


def cornice_deco(lod):
    e = _ex('run', 'cornice() on flats and offices of the 1930s', 320, "the band's bottom on the face", P=0.19, H=0.95)
    P = run(DECO, lod, S)
    if P.far:
        return P, e
    if P.near:
        for i in range(2):                                                                       # chevrons and flutes by turns
            c = 0.25 + 0.5 * i
            for y in (0.16, 0.3, 0.44):
                P.ext_z([(c - 0.15, y), (c, y + 0.13), (c + 0.15, y), (c + 0.15, y + 0.06), (c, y + 0.19), (c - 0.15, y + 0.06)], 0.09, 0.125, S, caps=(False, True))
            for q in (-0.225, -0.19, 0.19, 0.225):
                P.box((c + q - 0.012, 0.14, 0.09), (c + q + 0.012, 0.68, 0.115), S, BACK, bev=0)
    else:
        for i in range(2):
            c = 0.25 + 0.5 * i
            P.ext_z([(c - 0.15, 0.18), (c, 0.4), (c + 0.15, 0.18), (c + 0.15, 0.4), (c, 0.62), (c - 0.15, 0.4)], 0.09, 0.13, S, caps=(False, True))
    return P, e


def string_fret(lod):
    """A string course with a square key pattern raised in a sunk band."""
    e = _ex('run', 'ledge() string courses', 240, "the course's bottom", P=0.1, H=0.33)
    P = run(FRET, lod, S)
    if P.far:
        return P, e
    n = 4 if P.near else 2
    w, t = 1.0 / n, 0.028 if P.near else 0.05
    for i in range(n):
        x, y0, y1 = w * i, 0.075, 0.245
        z = (0.04, 0.062)
        bar = lambda a, b, c, d: P.box((a, b, z[0]), (c, d, z[1]), S, BACK, bev=0)
        bar(x, y0, x + w * 0.72, y0 + t)
        bar(x + w * 0.72 - t, y0 + t, x + w * 0.72, y1)
        if P.near:
            bar(x + w * 0.18, y1 - t, x + w * 0.72 - t, y1)
            bar(x + w * 0.18, y0 + 2.3 * t, x + w * 0.18 + t, y1 - t)
            bar(x + w * 0.18 + t, y0 + 2.3 * t, x + w * 0.45, y0 + 3.3 * t)
            bar(x + w * 0.88, y0, x + w * 0.88 + t, y1)
    return P, e


# ------------------------------------------------------------------ the roof line
def balustrade(lod):
    """A metre of balustrade standing on the parapet: a base course, five turned balusters, a moulded rail (0.95 tall,
    its axis 0.17 behind the face). The pedestals between lengths: balustrade-corner, set at corners and ends."""
    e = _ex('run', 'parapet() coping: pre-war fronts', 700, "the parapet's top on the face", P=0.05, H=0.95, back=0.4)
    P = Parts(lod)
    P.run = True
    c = -0.17
    ends = ('x-', 'x+')
    P.box((0, 0, c - 0.2), (1, 0.14, c + 0.2), S, ends + ('y-',))
    if P.near:
        P.ext_x([(c - 0.16, 0.78), (c + 0.16, 0.78), (c + 0.17, 0.8), (c + 0.21, 0.82), (c + 0.21, 0.88), (c + 0.18, 0.91), (c + 0.0, 0.95), (c - 0.18, 0.91), (c - 0.21, 0.88),
                 (c - 0.21, 0.82), (c - 0.17, 0.8)], 0, 1, S, caps=(False, False))
    else:
        P.box((0, 0.78, c - 0.2), (1, 0.93, c + 0.2), S, ends)
    if P.far:
        for i in range(3):
            x = (i + 0.5) / 3
            P.box((x - 0.07, 0.14, c - 0.07), (x + 0.07, 0.78, c + 0.07), S, ('y-', 'y+', 'z-'))
        return P, e
    for i in range(5):
        x = (i + 0.5) / 5
        if P.near:
            P.box((x - 0.065, 0.14, c - 0.065), (x + 0.065, 0.19, c + 0.065), S, ('y-',), bev=0)
            P.lathe([(0.055, 0.19), (0.035, 0.22), (0.062, 0.34), (0.058, 0.42), (0.03, 0.58), (0.036, 0.66), (0.05, 0.7), (0.05, 0.73)], S, 5, c=(x, c), caps=(False, False))
            P.box((x - 0.06, 0.73, c - 0.06), (x + 0.06, 0.78, c + 0.06), S, ('y+',), bev=0)
        else:
            P.lathe([(0.05, 0.14), (0.06, 0.34), (0.03, 0.58), (0.05, 0.78)], S, 5, c=(x, c), caps=(False, False))
    return P, e


def balustrade_corner(lod):
    """The balustrade's pedestal at a corner: a panelled block with a cap and a ball (corner frame)."""
    e = dict(kind='corner', replaces='parapet() coping at a corner', nearTris=320)
    P = Parts(lod)
    a, b = -0.4, 0.04
    P.box((a, 0, a), (b, 0.95, b), S, ('y-',))
    P.box((a - 0.05, 0.95, a - 0.05), (b + 0.05, 1.05, b + 0.05), S)
    if P.far:
        return P, e
    P.box((a - 0.03, 0, a - 0.03), (b + 0.03, 0.14, b + 0.03), S, ('y-', 'y+') if not P.near else ('y-',))
    c = (a + b) / 2
    P.lathe([(0.1, 1.05), (0.06, 1.1), (0.13, 1.18), (0.16, 1.27), (0.13, 1.36), (0.0, 1.42)] if P.near else [(0.07, 1.05), (0.16, 1.25), (0.0, 1.42)], S, 6, c=(c, c), caps=(False, False))
    if P.near:
        P.frame(a + 0.07, 0.22, b - 0.07, 0.86, 0.025, b, b + 0.014, S, skip=BACK)
        for y0, y1, z0, z1 in ((0.22, 0.245, a + 0.07, b - 0.07), (0.835, 0.86, a + 0.07, b - 0.07), (0.245, 0.835, a + 0.07, a + 0.095), (0.245, 0.835, b - 0.095, b - 0.07)):
            P.box((b, y0, z0), (b + 0.014, y1, z1), S, ('x-',), bev=0)
    return P, e


def crest(W, H, near, name):
    return dict(kind='wall', replaces=f'new ({name}: a centrepiece on the front, standing on the cornice or the parapet)', nearTris=near, W=W, H=H, out=0.3,
                note="origin at its left end on the parapet's top; the body reaches 0.35 behind the face")


def crest_pediment(lod):
    """A triangular pediment 5.0 wide on short piers, a round panel in its field, acroteria at the ends and the peak."""
    W, y0, hh = 5.0, 0.55, 1.1
    e = crest(W, 2.1, 900, 'pre-war')
    P = Parts(lod)
    P.box((0.15, 0, -0.35), (W - 0.15, y0, 0.05), S, ('y-',))
    c = W / 2
    P.ext_z([(0.0, y0), (W, y0), (c, y0 + hh)], -0.35, 0.05, S, caps=(True, True))
    prof = [(-0.4, 0.0), (0.2, 0.0), (0.26, 0.07), (0.26, 0.16), (-0.4, 0.16)] if P.mid else [(-0.4, 0.0), (0.26, 0.0), (0.26, 0.16), (-0.4, 0.16)]
    P.loft([[(x, y + dy, z) for z, dy in prof] for x, y in ((-0.1, y0 - 0.02), (c, y0 + hh), (W + 0.1, y0 - 0.02))], S)
    P.box((-0.05, y0 - 0.14, -0.38), (W + 0.05, y0, 0.2), S)
    if P.far:
        return P, e
    n = 12 if P.near else 8
    ring = lambda r, z: [(c + r * math.cos(2 * math.pi * i / n), y0 + 0.42 + r * math.sin(2 * math.pi * i / n), z) for i in range(n)]
    P.loft([ring(0.3, 0.05), ring(0.29, 0.1), ring(0.23, 0.1), ring(0.21, 0.065)], S, caps=(False, True))
    for x, y in ((0.05, y0 + 0.14), (c, y0 + hh + 0.16), (W - 0.05, y0 + 0.14)):                     # urns
        P.box((x - 0.14, y - 0.02, -0.2), (x + 0.14, y + 0.12, 0.08), S, ('y-',))
        P.lathe([(0.05, y + 0.12), (0.15, y + 0.28), (0.13, y + 0.36), (0.07, y + 0.4), (0.0, y + 0.5)], S, 6 if P.near else 5, c=(x, -0.06), caps=(False, False))
    if P.near:
        for i in range(7):                                                                       # sunk panels along the base
            a = 0.3 + (W - 0.6) * i / 7
            P.frame(a + 0.06, 0.08, a + (W - 0.6) / 7 - 0.06, y0 - 0.2, 0.025, 0.05, 0.066, S, skip=BACK)
        for q in (-1, 1):
            P.sweep([(c + q * 0.4, y0 + 0.4, 0.06), (c + q * 0.65, y0 + 0.5, 0.06), (c + q * 0.9, y0 + 0.38, 0.06), (c + q * 1.2, y0 + 0.32, 0.06), (c + q * 1.45, y0 + 0.2, 0.06)], 0.025, S, 4)
    return P, e


def crest_deco(lod):
    """A stepped deco crest 4.4 wide: five blocks rising to the middle, fluted, a mast of stone with a chevron cap."""
    W = 4.4
    e = crest(W, 2.6, 700, '1930s')
    P = Parts(lod)
    c = W / 2
    for k, (w, h, z) in enumerate(((2.2, 0.6, 0.04), (1.55, 1.05, 0.08), (0.95, 1.55, 0.12), (0.45, 2.1, 0.17))):
        P.box((c - w, 0, -0.35 + 0.03 * k), (c + w, h, z), S, ('y-',))
        if P.near:
            P.box((c - w - 0.03, h, -0.38 + 0.03 * k), (c + w + 0.03, h + 0.06, z + 0.03), S)
    P.ext_z([(c - 0.45, 2.1), (c + 0.45, 2.1), (c + 0.22, 2.4), (c, 2.6), (c - 0.22, 2.4)], -0.2, 0.17, S)
    if P.mid:
        for q in ((-0.27, 0.0, 0.27) if P.near else (0.0,)):
            P.box((c + q - 0.06, 0.15, 0.17), (c + q + 0.06, 1.95, 0.24), S, BACK)
        for q in (-1, 1):
            for x, h, z in ((0.7, 1.4, 0.12), (1.25, 0.92, 0.08), (1.88, 0.48, 0.04)):
                P.box((c + q * x - 0.05, 0.1, z), (c + q * x + 0.05, h, z + 0.05), S, BACK)
                if P.near:
                    for d in (-0.13, 0.13):
                        P.box((c + q * x + d - 0.03, 0.1, z), (c + q * x + d + 0.03, h - 0.12, z + 0.03), S, BACK, bev=0)
    return P, e


def crest_arch(lod):
    """A curved brick gable 4.8 wide with a stone coping and a sunk panel: mill offices, Dutch-fronted stores."""
    W = 4.8
    e = crest(W, 1.9, 700, 'brick')
    P = Parts(lod)
    c = W / 2
    n = dict(far=4, mid=8, near=12)[lod]
    top = [(0.75, 0.62)] + [(c - (c - 0.75) * math.cos(math.pi * i / n), 0.62 + 1.1 * math.sin(math.pi * i / n)) for i in range(n + 1)][1:-1] + [(W - 0.75, 0.62)]
    out = [(0, 0), (0, 0.62)] + top + [(W, 0.62), (W, 0)]
    P.ext_z(out, -0.35, 0.05, B)
    line = [(0, 0.62)] + top + [(W, 0.62)]
    prof = [(-0.4, 0.0), (0.1, 0.0), (0.12, 0.04), (0.1, 0.1), (-0.4, 0.1)] if P.near else [(-0.4, 0.0), (0.11, 0.0), (0.11, 0.1), (-0.4, 0.1)]
    P.loft([[(x, y + dy, z) for z, dy in prof] for x, y in line], S)
    if P.mid:
        P.frame(c - 0.8, 0.35, c + 0.8, 1.0, 0.08, 0.05, 0.1, S, skip=BACK)
        P.face([(c - 0.72, 0.43, 0.055), (c + 0.72, 0.43, 0.055), (c + 0.72, 0.92, 0.055), (c - 0.72, 0.92, 0.055)], S, (0, 0, 1))
        P.lathe([(0.12, 1.8), (0.07, 1.86), (0.15, 1.95), (0.16, 2.02), (0.0, 2.16)], S, 6 if P.near else 5, c=(c, -0.15), caps=(True, False))
        if P.near:
            for i in range(9):                                                                   # bricks on edge over the panel
                x = c - 0.8 + 1.6 * i / 9
                P.box((x + 0.006, 1.02, 0.05), (x + 1.6 / 9 - 0.006, 1.2, 0.075), B, BACK, bev=0.003)
    return P, e


# ------------------------------------------------------------------ panels under the windows
def spandrel_brick(lod):
    """A brick panel under a window, 1.0 x 0.6: a border on edge round a lozenge laid proud of the wall."""
    W, H = 1.0, 0.6
    e = dict(kind='panel', replaces='new (under a window: brick walls)', nearTris=700, W=W, H=H, sx=[0.45, 0.45], sy=[0.28, 0.28], Wr=[0.95, 2.6], Hr=[0.56, 1.0])
    P = Parts(lod)
    if P.far:                                                                                   # its field alone, proud of the wall
        P.face([(0, 0, 0.03), (W, 0, 0.03), (W, H, 0.03), (0, H, 0.03)], B, (0, 0, 1))
        return P, e
    P.frame(0, 0, W, H, 0.07, 0, 0.025, B, skip=BACK)
    c, y = W / 2, H / 2
    if not P.near:
        P.ext_z([(c - 0.32, y), (c, y - 0.19), (c + 0.32, y), (c, y + 0.19)], 0, 0.03, B, caps=(False, True))
        return P, e
    for i in range(-3, 4):                                                                       # stepped lozenge of headers
        h = (3 - abs(i)) * 0.058 + 0.02
        P.box((c + i * 0.1 - 0.046, y - h, 0), (c + i * 0.1 + 0.046, y + h, 0.03 + (0.012 if i == 0 else 0)), B, BACK, bev=0.004)
    for x in (0.12, W - 0.12):
        for q in (-0.13, 0.0, 0.13):
            P.box((x - 0.035, y + q - 0.03, 0), (x + 0.035, y + q + 0.03, 0.022), B, BACK, bev=0.003)
    return P, e


def spandrel_deco(lod):
    """A cast panel under a window, 1.4 x 0.6: a fan of rays between fluted ends, in a stepped border."""
    W, H = 1.4, 0.6
    e = dict(kind='panel', replaces='new (under a window: 1920s and 30s)', nearTris=700, W=W, H=H, sx=[0.6, 0.6], sy=[0.55, 0.04], Wr=[1.25, 3.2], Hr=[0.56, 1.0])
    P = Parts(lod)
    if P.far:                                                                                   # its field alone, proud of the wall
        P.face([(0, 0, 0.03), (W, 0, 0.03), (W, H, 0.03), (0, H, 0.03)], S, (0, 0, 1))
        return P, e
    P.box((0, 0, 0), (W, H, 0.03), S, BACK)
    P.frame(0, 0, W, H, 0.045, 0.03, 0.055, S, skip=BACK)
    c, y = W / 2, 0.07
    k = 7 if P.near else 5
    for i in range(k):
        a = math.pi * (i + 0.5) / k
        r = 0.42
        u, v, w0, w1 = math.cos(a), math.sin(a), 0.012, 0.062 if P.near else 0.09
        q = [(c + u * 0.1 + v * w0, y + v * 0.1 - u * w0), (c + u * r + v * w1, y + v * r - u * w1), (c + u * (r + 0.03), y + v * (r + 0.03)),
             (c + u * r - v * w1, y + v * r + u * w1), (c + u * 0.1 - v * w0, y + v * 0.1 + u * w0)]
        q = [(x, max(y, yy)) for x, yy in q]
        P.loft([[(x, yy, 0.03) for x, yy in q], [(x, yy, 0.055) for x, yy in q]], S, caps=(False, True))
    P.ext_z([(c + 0.09, y)] + [(c + 0.09 * math.cos(math.radians(t)), y + 0.09 * math.sin(math.radians(t))) for t in ((45, 90, 135, 180) if P.near else (90, 180))], 0.03, 0.065, S, caps=(False, True))
    for x in (0.09, W - 0.09):
        for q in ((-0.03, 0.0, 0.03) if P.near else (0.0,)):
            P.box((x + q - (0.009 if P.near else 0.025), 0.07, 0.03), (x + q + (0.009 if P.near else 0.025), H - 0.07, 0.05), S, BACK, bev=0)
    return P, e


def spandrel_iron(lod):
    """A cast-iron panel under a window, 1.2 x 0.6: a raised field with a rosette and corner bosses (lofts, stores)."""
    W, H = 1.2, 0.6
    e = dict(kind='panel', replaces='new (under a window: lofts and the Chicago window)', nearTris=700, W=W, H=H, sx=[0.55, 0.55], sy=[0.27, 0.27], Wr=[1.15, 3.2], Hr=[0.56, 1.0])
    P = Parts(lod)
    if P.far:                                                                                   # its field alone, proud of the wall
        P.face([(0, 0, 0.03), (W, 0, 0.03), (W, H, 0.03), (0, H, 0.03)], 'PaintedMetal', (0, 0, 1))
        return P, e
    A = 'PaintedMetal'
    P.box((0, 0, 0), (W, H, 0.02), A, BACK)
    P.frame(0, 0, W, H, 0.05, 0.02, 0.05, A, skip=BACK)
    P.box((0.11, 0.11, 0.02), (W - 0.11, H - 0.11, 0.045), A, BACK, bev=0.012 if P.near else None)
    c, y = W / 2, H / 2
    n = 8 if P.near else 6
    ring = lambda r, z: [(c + r * math.cos(2 * math.pi * i / n), y + r * math.sin(2 * math.pi * i / n), z) for i in range(n)]
    P.loft([ring(0.14, 0.045), ring(0.13, 0.065), ring(0.06, 0.06), ring(0.04, 0.085)] if P.near else [ring(0.14, 0.045), ring(0.08, 0.075)], A, caps=(False, True))
    if P.near:
        for i in range(8):                                                                       # petals
            a = 2 * math.pi * i / 8
            u, v = math.cos(a), math.sin(a)
            P.plate([(c + u * 0.05, y + v * 0.05, 0.07), (c + u * 0.1 + v * 0.03, y + v * 0.1 - u * 0.03, 0.08), (c + u * 0.135, y + v * 0.135, 0.07), (c + u * 0.1 - v * 0.03, y + v * 0.1 + u * 0.03, 0.08)],
                    A, (0, 0, 1))
        for x in (0.17, W - 0.17):
            for yy in (0.17, H - 0.17):
                P.ext_z([(x - 0.035, yy), (x, yy - 0.035), (x + 0.035, yy), (x, yy + 0.035)], 0.045, 0.062, A, caps=(False, True))
    return P, e


# ------------------------------------------------------------------ balconies
def _stack(name, near, W, H, out, **kw):
    return dict(kind='stack', replaces=name, nearTris=near, W=W, H=H, out=out, **kw)


def balcony_curved(lod):
    """A small stone balcony on two consoles with a bellied iron rail, its front corners round: 2.4 wide, 0.85 out."""
    W, Dp = 2.4, 0.85
    e = _stack('balconies() on pre-war fronts', 3400, W, 1.0, Dp, sx=[0.5, 0.5], Wr=[1.5, 4.0], note='origin at the floor line: the slab top is y = 0')
    P = Parts(lod)
    r, n = 0.35, dict(far=1, mid=3, near=5)[lod]
    edge = [(0, 0)] + [(r - r * math.cos(math.radians(90 * i / n)), Dp - r + r * math.sin(math.radians(90 * i / n))) for i in range(n + 1)]
    edge += [(W - x, z) for x, z in reversed(edge)]
    P.ext_y(edge, -0.14, 0.0, S)
    if P.far:
        for (xa, za), (xb, zb) in list(zip(edge, edge[1:]))[1:-1]:                                  # the front only, as balcony-rail's: a rail is mostly air
            P.face([(xa, 0, za), (xb, 0, zb), (xb, 0.98, zb), (xa, 0.98, za)], M, (za - zb, 0, xb - xa))
        return P, e
    if P.near:
        P.loft([[(W / 2 + (x - W / 2) * k, y, z * k2) for x, z in edge] for k, k2, y in ((1.0, 1.0, -0.14), (0.985, 0.97, -0.17), (0.96, 0.92, -0.18), (0.95, 0.9, -0.22))], S, caps=(False, True))
    for x in (0.42, W - 0.42):
        for v0 in (len(P.verts),):
            console(P, x, -0.14 if not P.near else -0.22, 0.16, 0.55, 0.62)
    rl = [(W / 2 + (x - W / 2) * 0.975, z * 0.965) for x, z in edge]
    for y, rr in ((0.98, 0.022), (0.86, 0.01), (0.07, 0.013)) if P.near else ((0.98, 0.026), (0.07, 0.02)):
        P.sweep([(x, y, z) for x, z in rl], rr, M, 4)
    seg = []
    step = 0.11 if P.near else 0.34
    for (xa, za), (xb, zb) in zip(rl, rl[1:]):                                                    # pickets along the outline, bellied
        L = math.hypot(xb - xa, zb - za)
        k = max(1, round(L / step))
        nx, nz = (za - zb) / L, (xb - xa) / L
        if nx * (xa + xb - W) + nz * (za + zb) < 0:
            nx, nz = -nx, -nz
        seg += [(xa + (xb - xa) * i / k, za + (zb - za) * i / k, nx, nz) for i in range(k)]
    for x, z, nx, nz in seg[1:]:
        o = lambda d, y: (x + nx * d, y, z + nz * d)
        if P.near:
            P.sweep([o(0, 0.07), o(0.05, 0.2), o(0.1, 0.36), o(0.07, 0.55), o(0.01, 0.74), o(0, 0.98)], 0.008, M, 4)
        else:
            P.loft([[(x - 0.014, 0.07, z - 0.014), (x + 0.014, 0.07, z - 0.014), (x + 0.014, 0.07, z + 0.014), (x - 0.014, 0.07, z + 0.014)],
                    [(x + nx * 0.09 - 0.014, 0.36, z + nz * 0.09 - 0.014), (x + nx * 0.09 + 0.014, 0.36, z + nz * 0.09 - 0.014), (x + nx * 0.09 + 0.014, 0.36, z + nz * 0.09 + 0.014), (x + nx * 0.09 - 0.014, 0.36, z + nz * 0.09 + 0.014)],
                    [(x - 0.014, 0.98, z - 0.014), (x + 0.014, 0.98, z - 0.014), (x + 0.014, 0.98, z + 0.014), (x - 0.014, 0.98, z + 0.014)]], M, caps=(False, False))
    return P, e


def balcony_panel(lod):
    """A concrete balcony with coloured metal panels hung in front of its slab, slits between them, a slim handrail
    over: flats of the 1960s and of today. 2.8 wide, 1.3 out."""
    W, Dp, t = 2.8, 1.3, 0.18
    e = _stack('balconies() on modern flats', 1600, W, D.GUARD, Dp, sx=[0.1, 0.1], Wr=[1.6, 6.0], note='origin at the floor line: the slab top is y = 0')
    P = Parts(lod)
    P.box((0, -t, 0), (W, 0, Dp - 0.04), 'Concrete', BACK)
    A = 'PaintedMetal'
    if P.far:
        P.box((0, -0.1, Dp - 0.04), (W, 0.95, Dp), A, ('y-',))
        return P, e
    k = 4
    for i in range(k):
        a, b = W * i / k + 0.015, W * (i + 1) / k - 0.015
        P.box((a, -0.12, Dp - 0.03), (b, 0.94, Dp), A)
        if P.near:                                                                               # a folded rib in each, fixings
            m = (a + b) / 2
            P.ext_y([(m - 0.05, Dp), (m, Dp + 0.025), (m + 0.05, Dp)], -0.12, 0.94, A)
            for x in (a + 0.05, b - 0.05):
                for y in (0.06, 0.86):
                    P.tube((x, y, Dp), (x, y, Dp + 0.008), 0.012, 'Aluminium', 4, caps=(False, True))
    for x, q in ((0.0, 1), (W, -1)):
        P.box((x - q * 0.012, -0.12, 0.08), (x + q * 0.03, 0.94, Dp - 0.05), A)
    P.sweep([(0.03, D.GUARD, 0.0), (0.03, D.GUARD, Dp - 0.03), (W - 0.03, D.GUARD, Dp - 0.03), (W - 0.03, D.GUARD, 0.0)], 0.02, 'Aluminium', 4)
    for i in range(k + 1):
        x = min(W - 0.03, max(0.03, W * i / k))
        P.box((x - 0.012, 0.0, Dp - 0.055), (x + 0.012, D.GUARD, Dp - 0.03), 'Aluminium', ('y-',))
    return P, e


def balcony_box(lod):
    """A framed loggia hung on the wall: a metal box open to the front, a glass guard, a timber soffit and back lining.
    2.8 wide, 1.4 out, a storey tall."""
    W, H, Dp, t = 2.8, 2.9, 1.4, 0.12
    e = _stack('balconies() on new flats', 900, W, H, Dp, sx=[0.2, 0.2], sy=[1.2, 0.2], Wr=[1.8, 5.0], Hr=[2.6, 3.6], note='origin at the floor line: its floor is y = 0; every second floor or in a pattern')
    P = Parts(lod)
    A = 'PaintedMetal'
    P.box((0, -t, 0), (W, 0, Dp), A, BACK)
    P.box((0, H - 2 * t, 0), (W, H - t, Dp), A, BACK)
    P.box((0, 0, 0), (t, H - 2 * t, Dp), A, ('z-', 'y-', 'y+'))
    P.box((W - t, 0, 0), (W, H - 2 * t, Dp), A, ('z-', 'y-', 'y+'))
    P.plate([(t, 0.06, Dp - 0.06), (W - t, 0.06, Dp - 0.06), (W - t, 1.02, Dp - 0.06), (t, 1.02, Dp - 0.06)], 'Glass', (0, 0, 1)) if P.mid else \
        P.face([(t, 0.0, Dp - 0.06), (W - t, 0.0, Dp - 0.06), (W - t, 1.02, Dp - 0.06), (t, 1.02, Dp - 0.06)], 'Glass', (0, 0, 1))
    if P.far:
        return P, e
    P.box((t, 1.02, Dp - 0.08), (W - t, 1.07, Dp - 0.04), 'Aluminium')
    P.box((t, 0, Dp - 0.09), (W - t, 0.07, Dp - 0.03), 'Aluminium', ('y-',))
    k = 8 if P.near else 1
    for i in range(k):                                                                           # the soffit's boards
        a, b = t + (W - 2 * t) * i / k, t + (W - 2 * t) * (i + 1) / k
        g = 0.005 if P.near else 0.0
        P.box((a + g, H - 2 * t - 0.02, 0.02), (b - g, H - 2 * t, Dp - 0.04), T, ('y+',), bev=0)
    if P.near:
        P.box((W / 2 - 0.09, H - 2 * t - 0.035, Dp * 0.5 - 0.09), (W / 2 + 0.09, H - 2 * t - 0.02, Dp * 0.5 + 0.09), 'Emissive', ('y+',))
        for x in (0.02, W - 0.02):
            P.box((x - 0.012, -t, Dp), (x + 0.012, H - t, Dp + 0.006), 'Aluminium', BACK, bev=0)
    return P, e


# ------------------------------------------------------------------ on the roof
def chimney(lod):
    """A brick chimney stack 1.1 x 0.6, 2.4 tall, a corbelled head and two clay pots."""
    sx, sz, h = 1.1, 0.6, 2.4
    e = free('house() chimney box; new on pre-war roofs', 700, sx, h + 0.5, sz, scale='uniform')
    P = Parts(lod)
    shell(P, sx, sz, h - 0.4, B)
    if P.far:
        P.box((-sx / 2 - 0.08, h - 0.4, -sz / 2 - 0.08), (sx / 2 + 0.08, h, sz / 2 + 0.08), B)
    else:
        for i, o in enumerate((0.03, 0.06, 0.09, 0.05)):
            P.box((-sx / 2 - o, h - 0.4 + 0.08 * i, -sz / 2 - o), (sx / 2 + o, h - 0.32 + 0.08 * i, sz / 2 + o), B, bev=0.004 if P.near else 0)
        P.box((-sx / 2 - 0.02, h - 0.08, -sz / 2 - 0.02), (sx / 2 + 0.02, h, sz / 2 + 0.02), 'Concrete')
        P.box((-sx / 2 - 0.02, 0, -sz / 2 - 0.02), (sx / 2 + 0.02, 0.22, sz / 2 + 0.02), M, ('y-', 'y+'))    # flashing
    for x in (-0.25, 0.25):
        P.lathe([(0.13, h), (0.11, h + 0.38), (0.15, h + 0.42), (0.14, h + 0.48)] if P.mid else [(0.13, h), (0.13, h + 0.48)], B, 6 if P.mid else 4, c=(x, 0.0), caps=(False, not P.mid))
        if P.mid:
            P.lathe([(0.14, h + 0.48), (0.09, h + 0.47), (0.0, h + 0.4)], M, 6, c=(x, 0.0), caps=(False, False))
    return P, e


def steel_tank(lod):
    """A riveted steel water tank 3.6 across on a braced steel tower, a shallow cone on it, a hemispherical bottom:
    mills and warehouses."""
    r, th, st = 1.8, 3.0, 5.0
    e = free('rooftop() water tank on industrial roofs', 2600, 4.4, st + th + 1.9, 4.4, scale='uniform')
    P = Parts(lod)
    n = 8 if P.far else 12
    A = 'PaintedMetal'
    P.lathe([(0.0, st - 1.0), (r * 0.55, st - 0.8), (r * 0.88, st - 0.42), (r, st)], A, n, caps=(False, False)) if P.mid else P.lathe([(0.0, st - 1.0), (r, st)], A, n, caps=(False, False))
    P.lathe([(r, st), (r, st + th)], A, n, caps=(False, False))
    P.lathe([(r + 0.12, st + th - 0.02), (0.15, st + th + 0.75), (0.0, st + th + 0.78)], A, n, caps=(True, False))
    k = 1.55
    legs = [(-1, -1), (1, -1), (1, 1), (-1, 1)]
    top = 1.27
    for lx, lz in legs:
        P.tube((lx * k, 0, lz * k), (lx * top, st + 0.3, lz * top), 0.09, A, 4, caps=(False, False))
    if P.mid:
        for (ax, az), (bx, bz) in zip(legs, legs[1:] + legs[:1]):
            for y0, y1 in ((0.1, 2.3), (2.3, 4.5)):
                q = lambda y: k + (top - k) * y / (st + 0.3)
                P.tube((ax * q(y0), y0, az * q(y0)), (bx * q(y1), y1, bz * q(y1)), 0.022, M, 3, caps=(False, False))
                P.tube((bx * q(y0), y0, bz * q(y0)), (ax * q(y1), y1, az * q(y1)), 0.022, M, 3, caps=(False, False))
                P.tube((ax * q(y1), y1, az * q(y1)), (bx * q(y1), y1, bz * q(y1)), 0.05, A, 4, caps=(False, False))
        P.lathe([(r + 0.02, st - 0.04), (r + 0.55, st - 0.04), (r + 0.55, st + 0.04), (r + 0.02, st + 0.04)], M, n, caps=(False, False))    # walkway
        m = 12
        ring = [((r + 0.52) * math.cos(2 * math.pi * i / m), st + 0.95, (r + 0.52) * math.sin(2 * math.pi * i / m)) for i in range(m + 1)]
        P.sweep(ring, 0.025, M, 3)
        for x, y, z in ring[:-1]:
            P.tube((x, st, z), (x, y, z), 0.02, M, 3, caps=(False, False))
        for y in (st + 1.0, st + 2.0, st + th - 0.06):                                             # seams
            P.lathe([(r + 0.012, y), (r + 0.012, y + 0.05)], A, n, caps=(False, False))
        P.tube((0, 0, 0), (0, st - 0.95, 0), 0.12, A, 6, caps=(False, False))                       # riser
        for x in (-0.2, 0.2):
            P.tube((x, 0.2, r + 0.2), (x, st + th + 0.1, r + 0.1), 0.018, M, 3)
        for i in range(1, 24):
            y = 0.35 * i
            P.tube((-0.2, y, r + 0.19), (0.2, y, r + 0.19), 0.012, M, 3, caps=(False, False))
    return P, e


def pergola(lod):
    """A roof terrace 5.0 x 3.2: a timber pergola of four posts, beams and rafters over a deck, a planter hedge along its
    street side, string lights."""
    sx, sy, sz = 5.0, 2.7, 3.2
    e = free('new (roof terraces on flats and hotels)', 1600, sx, sy, sz)
    P = Parts(lod)
    hx, hz = sx / 2, sz / 2
    P.box((-hx, 0, -hz), (hx, 0.12, hz), T, ('y-',))
    for x in (-hx + 0.25, hx - 0.25):
        for z in (-hz + 0.25, hz - 0.45):
            P.box((x - 0.075, 0.12, z - 0.075), (x + 0.075, 2.4, z + 0.075), T, ('y-', 'y+'))
    for z in (-hz + 0.25, hz - 0.45):
        P.box((-hx, 2.4, z - 0.05), (hx, 2.58, z + 0.05), T)
    n = dict(far=4, mid=8, near=11)[lod]
    for i in range(n):
        x = -hx + 0.12 + (sx - 0.24) * i / (n - 1)
        P.box((x - 0.035, 2.58, -hz), (x + 0.035, 2.7, hz), T, ('y-',) if P.far else ())
    P.box((-hx, 0.12, hz - 0.35), (hx, 0.6, hz), 'PaintedMetal', ('y-', 'y+'))                       # hedge in troughs
    P.box((-hx + 0.05, 0.6, hz - 0.33), (hx - 0.05, 1.15, hz - 0.03), 'Planting', ('y-',), bev=0)
    if P.mid:
        m = 5
        for z in (-hz + 0.25, 0.0, hz - 0.45):
            pts = [(-hx + 0.25 + (sx - 0.5) * i / m, 2.38 - 0.28 * math.sin(math.pi * i / m), z) for i in range(m + 1)]
            P.sweep(pts, 0.008, M, 3)
            for x, y, zz in pts[1:-1]:
                P.box((x - 0.035, y - 0.09, zz - 0.035), (x + 0.035, y - 0.01, zz + 0.035), 'Emissive')
        P.box((-1.0, 0.12, -0.9), (1.0, 0.85, -0.2), T, ('y-',))                                    # a bar, stools
        for x in (-0.7, 0.0, 0.7):
            P.lathe([(0.03, 0.12), (0.03, 0.72), (0.17, 0.74), (0.17, 0.8), (0.0, 0.8)], M, 5, c=(x, 0.2), caps=(False, False))
    return P, e


PIECES = [
    ('cornice-dentil', cornice_dentil, (90, 6)),
    ('cornice-dentil-corner', _corner_piece(DENTIL, S, 120, 'cornice() at a corner'), (50, 12)),
    ('cornice-corbel', cornice_corbel, (120, 6)),
    ('cornice-corbel-corner', _corner_piece(CORBEL, B, 120, 'cornice() at a corner'), (60, 12)),
    ('cornice-deco', cornice_deco, (100, 6)),
    ('cornice-deco-corner', _corner_piece(DECO, S, 120, 'cornice() at a corner'), (60, 12)),
    ('string-fret', string_fret, (70, 6)),
    ('string-fret-corner', _corner_piece(FRET, S, 90, 'ledge() at a corner'), (50, 12)),
    ('balustrade', balustrade, (230, 34)),
    ('balustrade-corner', balustrade_corner, (80, 24)),
    ('crest-pediment', crest_pediment, (340, 60)),
    ('crest-deco', crest_deco, (200, 60)),
    ('crest-arch', crest_arch, (220, 84)),
    ('spandrel-brick', spandrel_brick, (60, 2)),
    ('spandrel-deco', spandrel_deco, (160, 2)),
    ('spandrel-iron', spandrel_iron, (110, 2)),
    ('balcony-curved', balcony_curved, (700, 26)),
    ('balcony-panel', balcony_panel, (330, 24)),
    ('balcony-box', balcony_box, (150, 44)),
]
ROOF = [
    ('roof-chimney', chimney, (220, 60)),
    ('roof-tank-steel', steel_tank, (1100, 110)),
    ('roof-pergola', pergola, (620, 130)),
]
