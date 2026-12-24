"""Family 8, houses: the windows, doors, porches and roof pieces of a detached house or a row of them. Same frame, contract
and stretch rule as windows.py and frontage.py. Buildings.js cuts a house's walls as it cuts a block's (a pitched roof's
walls up to the eaves; the gable over them stays a plain wall, which a vent dresses).

  house-sash      a six-over-one sash in flat boards with a crown over its head
  house-craft     a three-over-one sash in tapered casings, a wide sill on blocks
  house-brick     a sash in a brick wall: a rowlock sill, a soldier head
  house-shutter   a six-over-six sash between two louvred shutters
  house-door      a panelled door with a side light in a pilastered case, one step
  house-porch     a craftsman porch: tapered columns on brick piers, a gabled roof, brick cheeks beside the steps
  house-portico   a small gabled hood on two columns over a stoop
  house-dormer    a gabled dormer with its own sash (free: on a roof plane)
  house-vent      a gable's louvred vent in a board frame;  house-round a round one
  house-gutter    a metre of half-round gutter on its fascia; house-rafters a metre of open rafter tails
  house-garage    a sectional garage door in boards, proud of the wall, under a small pent roof
  house-unit      a condenser on its pad with its pipes up the wall
"""
import math

import dims as D
from frontage import door, threshold
from kit import Parts, pane, reveal
from windows import ex, hung

BACK = ('z-',)
A, B, C, F, M, S, T = 'Aluminium', 'BrickTrim', 'Concrete', 'PaintedMetal', 'DarkMetal', 'Stone', 'Timber'
USE = "a house's windows (new)"


def win(near, **kw):
    return ex('window', USE, near, 1.0, 1.6, (0.14, 0.14), (0.2, 0.25), (0.7, 2.3), (1.1, 2.7), 0.12, **kw)


def lights(P, W, H, r, nx, ny, low=1):
    """A sash pair, the upper one in nx x ny lights, the lower in `low`."""
    hung(P, W, H, r, nx=low if low > 1 else 1, ny=ny if low > 1 else 1)
    if P.near and low == 1:
        z, m = -r + 0.11, H / 2
        for i in range(1, nx):
            x = 0.11 + (W - 0.22) * i / nx
            P.box((x - 0.01, m + 0.03, z - 0.01), (x + 0.01, H - 0.11, z + 0.02), T, BACK, bev=0)
        for j in range(1, ny):
            y = m + 0.03 + (H - 0.14 - m) * j / ny
            P.box((0.11, y - 0.01, z - 0.01), (W - 0.11, y + 0.01, z + 0.02), T, BACK, bev=0)
    return P


def house_sash(lod):
    """A six-over-one sash in flat boards, a moulded crown over the head board, a sill with an apron."""
    W, H, r = 1.0, 1.6, 0.12
    e = win(900)
    if lod == 'far':
        return None, e
    P = Parts(lod)
    reveal(P, 0, 0, W, H, r, T)
    lights(P, W, H, r, 3, 2)
    for a, b in ((-0.11, 0), (W, W + 0.11)):
        P.box((a, -0.02, 0), (b, H, 0.03), T, BACK)
    P.box((-0.13, H, 0), (W + 0.13, H + 0.15, 0.035), T, BACK)
    P.ext_x([(0, H + 0.15), (0.045, H + 0.15), (0.06, H + 0.18), (0.1, H + 0.2), (0.1, H + 0.215), (0, H + 0.235)] if P.near else [(0, H + 0.15), (0.09, H + 0.18), (0.09, H + 0.21), (0, H + 0.23)], -0.17, W + 0.17, T)
    P.box((-0.15, -0.07, -0.02), (W + 0.15, -0.02, 0.075), T, BACK)
    P.box((-0.1, -0.17, 0), (W + 0.1, -0.07, 0.025), T, BACK)
    return P, e


def house_craft(lod):
    """A three-over-one sash in casings that taper to the head, a head board past them, a sill on two blocks."""
    W, H, r = 1.0, 1.6, 0.12
    e = win(800)
    if lod == 'far':
        return None, e
    P = Parts(lod)
    reveal(P, 0, 0, W, H, r, T)
    lights(P, W, H, r, 3, 1)
    for q, x in ((-1, 0), (1, W)):
        pts = [(x, -0.03), (x + q * 0.17, -0.03), (x + q * 0.1, H), (x, H)]
        P.ext_z(pts, 0, 0.032, T, caps=(False, True))
        P.box((x + q * 0.03, -0.2, 0), (x + q * 0.12, -0.09, 0.055), T, BACK)
    P.ext_z([(-0.2, H), (W + 0.2, H), (W + 0.16, H + 0.17), (-0.16, H + 0.17)], 0, 0.045, T, caps=(False, True))
    P.box((-0.22, H + 0.17, 0), (W + 0.22, H + 0.205, 0.085), T, BACK)
    P.box((-0.22, -0.09, -0.02), (W + 0.22, -0.03, 0.085), T, BACK)
    return P, e


def house_brick(lod):
    """A sash in a brick wall: a sloped rowlock sill, a soldier course over the head, a slim brickmould."""
    W, H, r = 1.0, 1.6, 0.12
    e = win(1300)
    if lod == 'far':
        return None, e
    P = Parts(lod)
    reveal(P, 0, 0, W, H, r, B)
    lights(P, W, H, r, 2, 2)
    n = round((W + 0.24) / 0.075) if P.near else 1
    for i in range(n):
        a, b = -0.12 + (W + 0.24) * i / n, -0.12 + (W + 0.24) * (i + 1) / n
        g = 0.004 if P.near else 0
        P.box((a + g, H, 0), (b - g, H + 0.215, 0.022), B, BACK, bev=0)
        P.ext_x([(-0.02, -0.11), (0.045, -0.11), (0.055, -0.03), (-0.02, 0)], a + g, b - g, B)
    return P, e


def house_shutter(lod):
    """A six-over-six sash with a plain head between two louvred shutters on their hinges, a stone sill."""
    W, H, r = 1.0, 1.6, 0.12
    e = win(1500)
    if lod == 'far':
        return None, e
    P = Parts(lod)
    reveal(P, 0, 0, W, H, r, T)
    lights(P, W, H, r, 3, 2, low=3)
    P.box((-0.08, H, 0), (W + 0.08, H + 0.12, 0.04), T, BACK)
    P.box((-0.1, -0.08, -0.02), (W + 0.1, 0, 0.07), S, BACK)
    for x0, x1 in ((-0.5, -0.06), (W + 0.06, W + 0.5)):
        P.frame(x0, 0, x1, H, 0.055, 0.015, 0.05, F)
        P.box((x0 + 0.055, H * 0.5 - 0.035, 0.015), (x1 - 0.055, H * 0.5 + 0.035, 0.05), F, BACK, bev=0)
        for a, b in ((0.055, H * 0.5 - 0.035), (H * 0.5 + 0.035, H - 0.055)):
            if P.near:
                k = 9
                for i in range(k):
                    y = a + (b - a) * i / k
                    P.loft([[(x0 + 0.055, y, 0.045), (x1 - 0.055, y, 0.045)], [(x0 + 0.055, y + (b - a) / k, 0.02), (x1 - 0.055, y + (b - a) / k, 0.02)]], F, caps=(False, False))
            else:
                P.face([(x0 + 0.055, a, 0.03), (x1 - 0.055, a, 0.03), (x1 - 0.055, b, 0.03), (x0 + 0.055, b, 0.03)], F, (0, 0, 1), uv='Grille')
        if P.near:
            for y in (0.2, H - 0.2):
                P.box((min(x0, x1) + 0.0, y - 0.015, 0.05), (max(x0, x1), y + 0.015, 0.056), M, BACK, bev=0)
    return P, e


def house_door(lod):
    """A house's front door 1.9 wide: six panels, a side light, pilasters and an entablature round them, one stone step."""
    W, H = 1.9, 2.75
    e = dict(kind='bay', replaces="house()'s door quad", nearTris=2200, W=W, H=H, sx=[0.9, 0.9], Wr=[1.9, 1.9], note='its floor at y 0')
    if lod == 'far':
        return None, e
    P = Parts(lod)
    P.face([(0.2, 0, 0.005), (W - 0.2, 0, 0.005), (W - 0.2, 2.3, 0.005), (0.2, 2.3, 0.005)], M, (0, 0, 1))
    x0 = 0.26
    P.box((x0, 0.02, 0.0), (x0 + 0.94, 2.12, 0.045), F, BACK)                                        # the leaf
    for a, b in ((0.1, 0.42), (0.52, 0.84)):
        for c, d in ((0.18, 0.8), (0.95, 1.55), (1.68, 2.0)):
            if P.near:
                P.frame(x0 + a, c, x0 + b, d, 0.03, 0.045, 0.058, F, skip=BACK)
                P.box((x0 + a + 0.05, c + 0.05, 0.045), (x0 + b - 0.05, d - 0.05, 0.057), F, BACK, bev=0.006)
            else:
                P.box((x0 + a, c, 0.045), (x0 + b, d, 0.06), F, BACK)
    P.box((x0 + 0.84, 0.95, 0.045), (x0 + 0.89, 1.2, 0.06), A, BACK, bev=0)                            # handle set
    if P.near:
        P.tube((x0 + 0.865, 1.0, 0.06), (x0 + 0.865, 1.0, 0.11), 0.028, A, 8)
        P.tube((x0 + 0.865, 1.17, 0.06), (x0 + 0.865, 1.17, 0.075), 0.022, A, 8)
        P.box((x0 + 0.36, 0.86, 0.045), (x0 + 0.58, 0.9, 0.06), A, BACK, bev=0)                       # letter slot
        P.box((0.1, 0.0, 0.32), (1.3, 0.016, 0.85), M, ('y-',), bev=0)
    P.box((x0 + 0.94, 0.0, 0), (x0 + 1.0, 2.2, 0.07), T, BACK)
    a, b = x0 + 1.0, W - 0.24                                                                     # the side light
    P.box((a, 0.02, 0), (b, 0.6, 0.045), T, BACK)
    pane(P, a, 0.6, b, 2.12, 0.02)
    P.frame(a, 0.6, b, 2.12, 0.04, 0.01, 0.05, T, skip=BACK)
    if P.near:
        for y in (1.1, 1.6):
            P.box((a + 0.04, y - 0.01, 0.015), (b - 0.04, y + 0.01, 0.04), T, BACK, bev=0)
    for u, v in ((0.04, 0.22), (W - 0.22, W - 0.04)):                                               # pilasters
        P.box((u, 0, 0), (v, 2.2, 0.08), T, BACK)
        P.box((u - 0.02, 0, 0), (v + 0.02, 0.2, 0.1), T, BACK)
        P.box((u - 0.02, 2.12, 0), (v + 0.02, 2.2, 0.1), T, BACK)
        if P.near:
            for k in range(3):
                c = u + 0.045 + 0.045 * k
                P.box((c - 0.01, 0.3, 0.08), (c + 0.01, 2.02, 0.088), T, BACK, bev=0)
    P.box((0.2, 2.12, 0), (W - 0.2, 2.2, 0.06), T, BACK)
    P.box((0.0, 2.2, 0), (W, 2.45, 0.09), T, BACK)
    P.ext_x([(0, 2.45), (0.1, 2.45), (0.14, 2.5), (0.2, 2.53), (0.2, 2.57), (0, 2.62)], -0.06, W + 0.06, T)
    return P, e


def house_porch(lod):
    """A craftsman's porch 6.0 wide and 2.5 deep: four columns tapering on brick piers, a deck on a brick foot, a low
    gabled roof with a boarded face and knee braces, steps between brick cheeks."""
    W, Dp, y0, yb = 6.0, 2.5, 0.7, 2.85
    e = dict(kind='bay', replaces='house() porch (relief boxes)', nearTris=4200, W=W, H=4.15, out=Dp, sx=[0.3, 0.3], Wr=[3.6, 10.0])
    P = Parts(lod)
    c, yr = W / 2, 4.15
    for q in (-1, 1):                                                                              # the two roof planes, their undersides
        x = c + q * (W / 2 + 0.35)
        P.face([(c, yr, -0.02), (c, yr, Dp + 0.4), (x, yb + 0.25, Dp + 0.4), (x, yb + 0.25, -0.02)], M, (q * 0.4, 1, 0))
        P.face([(c, yr - 0.12, 0), (c, yr - 0.12, Dp + 0.4), (x, yb + 0.13, Dp + 0.4), (x, yb + 0.13, 0)], T, (0, -1, 0))
        P.face([(c, yr - 0.16, Dp + 0.41), (c, yr + 0.01, Dp + 0.41), (x, yb + 0.26, Dp + 0.41), (x, yb + 0.09, Dp + 0.41)], T, (0, 0, 1))
        P.face([(x, yb + 0.09, 0), (x, yb + 0.26, 0), (x, yb + 0.26, Dp + 0.41), (x, yb + 0.09, Dp + 0.41)], T, (q, 0, 0))
    P.face([(0, yb + 0.25, Dp - 0.05), (W, yb + 0.25, Dp - 0.05), (c, yr - 0.1, Dp - 0.05)], T, (0, 0, 1))    # the gable's boards
    P.box((0, y0 - 0.14, 0), (W, y0, Dp), T, BACK)
    if P.far:
        P.box((0, 0, 0), (W, y0 - 0.14, Dp - 0.05), B, BACK + ('y-', 'y+'))
        for x in (0.25, W - 0.25):
            P.box((x - 0.18, y0, Dp - 0.4), (x + 0.18, yb, Dp - 0.04), T, ('y-', 'y+'))
        return P, e
    P.box((0, 0, 0), (W, y0 - 0.14, Dp - 0.05), B, BACK + ('y-', 'y+'), bev=0)
    P.box((0, yb, Dp - 0.36), (W, yb + 0.26, Dp - 0.08), T)
    for x in (0.0, W - 0.24):
        P.box((x, yb, 0), (x + 0.24, yb + 0.26, Dp - 0.36), T, BACK)
    posts = (0.28, c - 0.98, c + 0.98, W - 0.28)
    for x in posts:                                                                                # brick piers, tapered columns
        z = Dp - 0.24
        P.box((x - 0.24, y0, z - 0.24), (x + 0.24, 1.55, z + 0.24), B, ('y-', 'y+'), bev=0)
        P.box((x - 0.29, 1.55, z - 0.29), (x + 0.29, 1.65, z + 0.29), S)
        a, b = 0.17, 0.12
        P.loft([[(x - a, 1.65, z - a), (x + a, 1.65, z - a), (x + a, 1.65, z + a), (x - a, 1.65, z + a)], [(x - b, yb - 0.09, z - b), (x + b, yb - 0.09, z - b), (x + b, yb - 0.09, z + b), (x - b, yb - 0.09, z + b)]], T, caps=(False, False))
        P.box((x - 0.18, yb - 0.09, z - 0.18), (x + 0.18, yb, z + 0.18), T)
    if P.near:
        for i in range(17):                                                                        # battens on the gable
            x = W * (i + 0.5) / 17
            h = (yr - 0.1 - yb - 0.25) * (1 - abs(x - c) / c)
            if h > 0.12:
                P.box((x - 0.025, yb + 0.25, Dp - 0.05), (x + 0.025, yb + 0.25 + h, Dp - 0.025), T, BACK + ('y+',), bev=0)
        for x in (0.1, c, W - 0.1):                                                                # knee braces
            h = yb + 0.1 if x != c else yr - 0.45
            P.ext_x([(Dp - 0.05, h - 0.25), (Dp + 0.02, h - 0.25), (Dp + 0.36, h + 0.12), (Dp + 0.36, h + 0.2), (Dp - 0.05, h + 0.2)], x - 0.045, x + 0.045, T)
    from kit import rail
    for xa, xb in ((posts[0], posts[1]), (posts[2], posts[3])):
        rail(P, [(xa + 0.24, y0, Dp - 0.24), (xb - 0.24, y0, Dp - 0.24)], 0.86, T, post_every=10, r=0.025, top=0.045, balusters=0.13)
    for k in range(3):
        y = y0 * (3 - k) / 4
        P.box((c - 0.72, 0, Dp + 0.3 * k), (c + 0.72, y, Dp + 0.3 * (k + 1)), C, ('y-', 'z-'))
    for x in (c - 0.98, c + 0.74):
        P.box((x, 0, Dp - 0.05), (x + 0.24, 0.62, Dp + 0.95), B, ('y-', 'y+', 'z-'), bev=0)
        P.box((x - 0.04, 0.62, Dp - 0.05), (x + 0.28, 0.7, Dp + 0.99), S, BACK)
    return P, e


def house_portico(lod):
    """A gabled hood on two turned columns over a small stoop, 2.6 wide and 1.4 deep: brick and siding houses close to
    the street."""
    W, Dp, y0, yb = 2.6, 1.4, 0.55, 2.95
    e = dict(kind='bay', replaces='house() porch (relief boxes)', nearTris=1500, W=W, H=3.9, out=Dp, sx=[0.6, 0.6], Wr=[2.6, 3.4])
    P = Parts(lod)
    c, yr = W / 2, 3.85
    for q in (-1, 1):
        x = c + q * (W / 2 + 0.12)
        P.face([(c, yr, 0), (c, yr, Dp + 0.15), (x, yb + 0.22, Dp + 0.15), (x, yb + 0.22, 0)], M, (q * 0.5, 1, 0))
        P.face([(c, yr - 0.14, Dp + 0.16), (c, yr + 0.01, Dp + 0.16), (x, yb + 0.23, Dp + 0.16), (x, yb + 0.08, Dp + 0.16)], T, (0, 0, 1))
        P.face([(x, yb + 0.08, 0), (x, yb + 0.23, 0), (x, yb + 0.23, Dp + 0.16), (x, yb + 0.08, Dp + 0.16)], T, (q, 0, 0))
    P.face([(0, yb + 0.22, Dp + 0.05), (W, yb + 0.22, Dp + 0.05), (c, yr - 0.1, Dp + 0.05)], T, (0, 0, 1))
    P.box((0, yb, 0), (W, yb + 0.22, Dp + 0.08), T, BACK)
    P.box((0, 0, 0), (W, y0, Dp), B, BACK + ('y-', 'y+'), bev=0)
    P.box((-0.03, y0 - 0.06, 0), (W + 0.03, y0, Dp + 0.03), C, BACK)
    if P.far:
        return P, e
    for x in (0.18, W - 0.18):
        z = Dp - 0.18
        P.box((x - 0.13, y0, z - 0.13), (x + 0.13, y0 + 0.1, z + 0.13), T, ('y-',))
        P.lathe([(0.115, y0 + 0.1), (0.115, y0 + 0.16), (0.095, y0 + 0.2), (0.085, yb - 0.18), (0.11, yb - 0.12), (0.11, yb - 0.08)] if P.near else [(0.1, y0 + 0.1), (0.09, yb - 0.08)], T, 8, c=(x, z), caps=(False, False))
        P.box((x - 0.13, yb - 0.08, z - 0.13), (x + 0.13, yb, z + 0.13), T, ('y+',))
    for k in range(2):
        P.box((c - 0.75, 0, Dp + 0.3 * k), (c + 0.75, y0 * (2 - k) / 3, Dp + 0.3 * (k + 1)), C, ('y-', 'z-'))
    if P.near:
        for x in (0.05, W - 0.05):
            P.sweep([(x, y0 + 0.86, 0.05), (x, y0 + 0.86, Dp - 0.32)], 0.02, M, 6)
            for i in range(6):
                P.tube((x, y0, 0.16 + 0.15 * i), (x, y0 + 0.86, 0.16 + 0.15 * i), 0.008, M, 4, caps=(False, False))
        P.lathe([(0.0, yb - 0.02), (0.1, yb - 0.02), (0.08, yb - 0.09), (0.0, yb - 0.09)], 'Emissive', 8, c=(c, Dp * 0.5), caps=(False, False))
    return P, e


def house_dormer(lod):
    """A gabled dormer 1.7 wide, 2.0 tall over its foot, 2.6 deep (its back runs into the roof): boarded cheeks, a sash in its
    face, a small roof with a fascia."""
    W, H, Dp = 1.7, 1.45, 2.6
    e = dict(kind='free', replaces='new (a pitched roof)', nearTris=1300, sx=W, sy=2.0, sz=Dp, scale='uniform', note='its face at z +1.3')
    P = Parts(lod)
    z, x = Dp / 2, W / 2
    P.box((-x, 0, -z), (x, H, z), T, ('z-', 'y-', 'y+', 'z+'), bev=0)
    P.face([(-x, 0, z), (x, 0, z), (x, H, z), (0, 1.98, z), (-x, H, z)], T, (0, 0, 1))
    for q in (-1, 1):
        a, b = q * (x + 0.16), H - 0.1
        P.face([(0, 2.06, -z), (0, 2.06, z + 0.2), (a, b, z + 0.2), (a, b, -z)], M, (q * 0.5, 1, 0))
        P.face([(0, 1.92, z + 0.205), (0, 2.065, z + 0.205), (a, b + 0.005, z + 0.205), (a, b - 0.13, z + 0.205)], T, (0, 0, 1))
        P.face([(a, b - 0.13, -z), (a, b, -z), (a, b, z + 0.205), (a, b - 0.13, z + 0.205)], T, (q, 0, 0))
        P.face([(0, 1.93, z), (0, 1.93, z + 0.2), (a, b - 0.12, z + 0.2), (a, b - 0.12, z)], T, (0, -1, 0))
    w0, w1, h0, h1 = -0.45, 0.45, 0.2, 1.32
    pane(P, w0, h0, w1, h1, z + 0.012)
    if P.far:
        return P, e
    P.frame(w0 - 0.1, h0 - 0.08, w1 + 0.1, h1 + 0.1, 0.1, z, z + 0.045, T, skip=BACK)
    P.frame(w0, h0, w1, h1, 0.05, z, z + 0.03, T, skip=BACK)
    P.box((w0, (h0 + h1) / 2 - 0.025, z), (w1, (h0 + h1) / 2 + 0.025, z + 0.035), T, BACK)
    if P.near:
        P.box((-0.01, (h0 + h1) / 2, z), (0.01, h1, z + 0.024), T, BACK, bev=0)
        for y in (0.25, 0.5, 0.75, 1.0, 1.25):                                                      # the cheeks' boards
            for q in (-1, 1):
                P.box((q * x, y, -z), (q * (x + 0.012), y + 0.02, z), T, ('z-',), bev=0)
    return P, e


def house_vent(lod):
    """A gable's louvred vent 0.7 x 0.95 in a board frame with a small sill, origin at its foot's middle."""
    e = dict(kind='wall', replaces='new (a gable)', nearTris=420, W=0.7, H=0.95, note='centred: x -0.35 .. 0.35')
    if lod == 'far':
        return None, e
    P = Parts(lod)
    P.face([(-0.27, 0.08, 0.01), (0.27, 0.08, 0.01), (0.27, 0.87, 0.01), (-0.27, 0.87, 0.01)], M, (0, 0, 1))
    P.frame(-0.35, 0, 0.35, 0.95, 0.08, 0, 0.045, T, skip=BACK)
    n = 9 if P.near else 5
    for i in range(n):
        y = 0.09 + 0.78 * i / n
        P.loft([[(-0.27, y, 0.045), (0.27, y, 0.045)], [(-0.27, y + 0.75 / n, 0.012), (0.27, y + 0.75 / n, 0.012)]], T, caps=(False, False))
    P.box((-0.4, -0.05, 0), (0.4, 0, 0.075), T, BACK)
    return P, e


def house_round(lod):
    """A round louvred vent 0.8 across in a moulded ring, origin at its foot."""
    e = dict(kind='wall', replaces='new (a gable)', nearTris=700, W=0.8, H=0.8, note='centred: x -0.4 .. 0.4')
    if lod == 'far':
        return None, e
    P = Parts(lod)
    n = 20 if P.near else 10
    ring = lambda r, z: [(r * math.cos(2 * math.pi * i / n), 0.4 + r * math.sin(2 * math.pi * i / n), z) for i in range(n)]
    P.face(ring(0.32, 0.012), M, (0, 0, 1))
    for (ra, za), (rb, zb) in (((0.4, 0), (0.4, 0.04)), ((0.4, 0.04), (0.36, 0.055)), ((0.36, 0.055), (0.31, 0.055)), ((0.31, 0.055), (0.31, 0.01))):
        a, b = ring(ra, za), ring(rb, zb)
        for i in range(n):
            j = (i + 1) % n
            mid = (a[i][0], a[i][1] - 0.4)
            t = (mid[0], mid[1], 0.0) if za < zb and ra == rb else (0, 0, 1) if za == zb else (-mid[0], -mid[1], 0) if ra == rb else (mid[0], mid[1], 0.3)
            P.face([a[i], a[j], b[j], b[i]], T, t)
    k = 7 if P.near else 4
    for i in range(k):
        y = 0.1 + 0.58 * i / k
        w = math.sqrt(max(0.0, 0.31 ** 2 - (y + 0.03 - 0.4) ** 2))
        P.loft([[(-w, y, 0.045), (w, y, 0.045)], [(-w, y + 0.58 / k, 0.013), (w, y + 0.58 / k, 0.013)]], T, caps=(False, False))
    return P, e


def house_gutter(lod):
    """A metre of half-round gutter on a fascia board, its top at y 0, its back at z 0."""
    e = dict(kind='run', replaces='new (eaves)', nearTris=120, L=1.0, P=0.13, H=0.16, note="the gutter's top")
    P = Parts(lod)
    P.run = True
    if P.far:
        P.face([(0, -0.14, 0.12), (1, -0.14, 0.12), (1, 0, 0.12), (0, 0, 0.12)], F, (0, 0, 1))
        return P, e
    n = 6 if P.near else 3
    prof = [(0.0, 0.0), (0.0, -0.05)] + [(0.065 - 0.065 * math.cos(math.pi * i / n), -0.05 - 0.07 * math.sin(math.pi * i / n)) for i in range(1, n)] + [(0.13, -0.05), (0.13, 0.0), (0.118, 0.0), (0.118, -0.05), (0.012, -0.05)]
    P.ext_x(prof, 0, 1, F, caps=(False, False))
    if P.near:
        P.box((0.48, -0.004, 0), (0.51, 0.004, 0.13), F, BACK, bev=0)
    return P, e


def house_rafters(lod):
    """A metre of open eaves: two rafter tails under the soffit, their ends cut; the top at y 0, the wall at z 0."""
    e = dict(kind='run', replaces='new (eaves)', nearTris=80, L=1.0, P=0.34, H=0.16, note="the soffit")
    P = Parts(lod)
    P.run = True
    if P.far:
        return None, e
    for x in (0.25, 0.75):
        P.ext_x([(0, -0.16), (0.16, -0.14), (0.24, -0.1), (0.3, -0.05), (0.3, 0.02), (0, 0.02)] if P.near else [(0, -0.16), (0.2, -0.12), (0.3, 0.02), (0, 0.02)], x - 0.04, x + 0.04, T)
    return P, e


def house_garage(lod):
    """A house's garage door, 3.0 wide: a sectional leaf of raised panels with a row of lights, a board case, a pent roof on
    two brackets, a lamp each side, the drive's apron."""
    W, H = 3.6, 3.05
    e = dict(kind='bay', replaces='new (a house with a drive)', nearTris=2400, W=W, H=H, out=0.6, sx=[0.5, 0.5], Wr=[3.2, 5.4])
    P = Parts(lod)
    if P.far:
        P.box((0.0, 2.55, 0), (W, 2.95, 0.55), M, BACK)
        return P, e
    x0, x1, top = 0.3, W - 0.3, 2.25
    P.face([(x0, 0, 0.012), (x1, 0, 0.012), (x1, top, 0.012), (x0, top, 0.012)], F, (0, 0, 1))
    n = 4
    for r in range(4):
        a, b = top * r / 4, top * (r + 1) / 4
        for i in range(n):
            u, v = x0 + (x1 - x0) * i / n + 0.06, x0 + (x1 - x0) * (i + 1) / n - 0.06
            if r == 3:
                pane(P, u, a + 0.09, v, b - 0.09, 0.022)
                P.frame(u - 0.03, a + 0.06, v + 0.03, b - 0.06, 0.04, 0.012, 0.05, F, skip=BACK)
                if P.near:
                    P.box(((u + v) / 2 - 0.01, a + 0.09, 0.022), ((u + v) / 2 + 0.01, b - 0.09, 0.04), F, BACK, bev=0)
            else:
                P.box((u, a + 0.08, 0.012), (v, b - 0.08, 0.04), F, BACK, bev=0.012 if P.near else 0)
        if P.near and r:
            P.box((x0, a - 0.006, 0.008), (x1, a + 0.006, 0.014), M, BACK, bev=0)
    if P.near:
        P.box(((x0 + x1) / 2 - 0.09, 0.2, 0.04), ((x0 + x1) / 2 + 0.09, 0.24, 0.075), M, BACK, bev=0)
    for u, v in ((x0 - 0.16, x0), (x1, x1 + 0.16)):
        P.box((u, 0, 0), (v, top, 0.1), T, BACK)
        P.box(((u + v) / 2 - 0.05, 1.75, 0.1), ((u + v) / 2 + 0.05, 1.98, 0.2), M, BACK)
        P.box(((u + v) / 2 - 0.035, 1.78, 0.2), ((u + v) / 2 + 0.035, 1.94, 0.21), 'Emissive', BACK, bev=0)
    P.box((x0 - 0.16, top, 0), (x1 + 0.16, top + 0.18, 0.1), T, BACK)
    P.loft([[(0, 2.55, 0.6), (W, 2.55, 0.6)], [(0, 2.95, 0), (W, 2.95, 0)]], M, caps=(False, False))
    P.loft([[(W, 2.5, 0.6), (0, 2.5, 0.6)], [(W, 2.5, 0), (0, 2.5, 0)]], T, caps=(False, False))
    P.face([(0, 2.45, 0.605), (W, 2.45, 0.605), (W, 2.56, 0.605), (0, 2.56, 0.605)], T, (0, 0, 1))
    for x, q in ((0, -1), (W, 1)):
        P.face([(x, 2.45, 0.6), (x, 2.56, 0.6), (x, 2.95, 0), (x, 2.45, 0)], T, (q, 0, 0))
    for x in (0.2, W - 0.2):
        P.ext_x([(0, 2.0), (0.07, 2.0), (0.48, 2.38), (0.48, 2.5), (0, 2.5)], x - 0.045, x + 0.045, T)
    return P, e


def house_unit(lod):
    """An air conditioner's condenser on its pad by a wall, its pipes and disconnect box."""
    e = dict(kind='wall', replaces='new (a side wall)', nearTris=1100, W=1.0, H=1.4, note='centred: x -0.5 .. 0.5', solids=[-0.45, 0.45, 0.2, 1.05, 0.95])
    if lod == 'far':
        return None, e
    P = Parts(lod)
    P.box((-0.5, 0, 0.12), (0.5, 0.08, 1.1), C, ('y-',))
    P.box((-0.4, 0.08, 0.22), (0.4, 0.88, 1.02), A, ('y-',))
    for z, n in ((1.03, (0, 0, 1)),):
        P.face([(-0.36, 0.14, z), (0.36, 0.14, z), (0.36, 0.82, z), (-0.36, 0.82, z)], M, n, uv='Grille')
    for x, q in ((-0.41, -1), (0.41, 1)):
        P.face([(x, 0.14, 0.26), (x, 0.14, 0.98), (x, 0.82, 0.98), (x, 0.82, 0.26)], M, (q, 0, 0), uv='Grille')
    n = P.seg(8)
    P.face([(0.32 * math.cos(2 * math.pi * i / n), 0.89, 0.62 + 0.32 * math.sin(2 * math.pi * i / n)) for i in range(n)], M, (0, 1, 0), uv='Grate')
    P.box((0.22, 1.05, 0), (0.4, 1.35, 0.1), A, BACK)
    if P.near:
        P.sweep([(0.31, 1.05, 0.05), (0.31, 0.6, 0.05), (0.31, 0.45, 0.12), (0.31, 0.45, 0.24)], 0.014, M, 5)
        P.sweep([(-0.2, 1.3, 0.03), (-0.2, 0.45, 0.05), (-0.2, 0.36, 0.12), (-0.2, 0.36, 0.24)], 0.026, M, 6)
    return P, e


PIECES = [
    ('house-sash', house_sash, (240, 0)),
    ('house-craft', house_craft, (240, 0)),
    ('house-brick', house_brick, (220, 0)),
    ('house-shutter', house_shutter, (330, 0)),
    ('house-door', house_door, (420, 0)),
    ('house-porch', house_porch, (900, 60)),
    ('house-portico', house_portico, (330, 40)),
    ('house-dormer', house_dormer, (130, 40)),
    ('house-vent', house_vent, (70, 0)),
    ('house-round', house_round, (120, 0)),
    ('house-gutter', house_gutter, (40, 2)),
    ('house-rafters', house_rafters, (40, 0)),
    ('house-garage', house_garage, (420, 12)),
    ('house-unit', house_unit, (110, 0)),
]
