"""Family 1, more ground floors: shop fronts of other ages beside frontage.py's aluminium one, entrances, and what a shop
puts out on the sidewalk. Same frame, contract and stretch rule as frontage.py's BAY modules (nominal 3.2 x 3.7, the
glazing head 0.6 under the bay's top, 0.3 m piers a bay shares with its neighbour), so any bay stands beside any other.

  shop-timber, shop-timber-door    a painted timber front of the 1880s: panelled stall riser, turned colonnettes, arched
                                   lights, consoles at the piers
  shop-deco, shop-deco-door        1930s: tiled piers in bands, bright metal, round-cornered glass, a lit tube at the head
  shop-steel, shop-steel-door      today: full-height glass in slim dark steel, a lit slot over it, a tall pull
  shop-cafe                        a serving hatch: a folded-up sash over a timber counter, pendant lamps, a menu board
  shop-grocer                      a greengrocer's: a stepped stand of crates under the window (0.8 out: solids)
  shop-arch, office-arch-door      a rusticated stone ground floor with a round arch (banks, old offices), as a window
                                   or an entrance
  entrance-deco, entrance-portico, entrance-canopy    doors for flats and offices
  planter-box, cafe-set, a-board   free pieces for the sidewalk against the wall

extras `solids`: what stands on the sidewalk, flat [x0, x1, z0, z1, height, ...] in the piece's frame: the engine keeps
them off the road and gives them colliders. An opening stays shallower than 0.4 m where it can: then the engine's shop
glass with its room stays behind the piece (BuildingKit.js DEEP).
"""
import math

import dims as D
from frontage import AL, FR, H0, HEAD, SY, W0, bead, bolts, door, ex, hinges, lever, pull, threshold
from kit import Parts, arc, pane, reveal

BACK = ('z-',)
T, S, M = 'Timber', 'Stone', 'DarkMetal'
X0, X1 = 0.3, W0 - 0.3


def corner_fill(P, x, y, r, z0, z1, mat, q):
    """The quarter-round spandrel in a light's top corner: q = 1 at its left end, -1 at its right."""
    n = 5 if P.near else 2
    a = [(x + q * (r - r * math.cos(math.radians(t))), y - r + r * math.sin(math.radians(t))) for t in [90 * i / n for i in range(n + 1)]]
    return P.ext_z([(x, y)] + (a if q > 0 else a), z0, z1, mat, caps=(False, True))


# ------------------------------------------------------------------ 1880s: painted timber
def _timber(lod, with_door):
    e = ex('bay', 'a design of the STOREFRONT unit (one bay)', 3200, sx=(1.0, 1.0) if with_door else (0.45, 0.45),
           Wr=(2.7, 4.8) if with_door else (2.0, 5.2), opening=(X0, 0, X1, HEAD))
    if lod == 'far':
        return None, e
    P = Parts(lod)
    z, riser = -0.14, 0.62
    reveal(P, X0, 0, X1, HEAD, 0.3, T, sill=False)
    dx0, dx1 = (W0 - 0.95) / 2, (W0 + 0.95) / 2
    parts = [(X0, dx0), (dx1, X1)] if with_door else [(X0, X1)]
    tr = D.TRANSOM_BAR
    for a, b in parts:
        P.box((a, 0, z - 0.06), (b, riser, z + 0.05), T, BACK)                                     # stall riser
        P.box((a - 0.01, riser, z - 0.08), (b + 0.01, riser + 0.06, z + 0.12), T, BACK)              # its sill
        pane(P, a, riser + 0.06, b, tr, z)
        n = max(1, round((b - a) / 0.85))
        for i in range(n):
            u, v = a + (b - a) * i / n, a + (b - a) * (i + 1) / n
            for q, x in ((1, u + 0.03), (-1, v - 0.03)):
                corner_fill(P, x, tr, 0.16, z - 0.01, z + 0.03, T, q)
            if P.near:
                P.box((u + 0.07, 0.14, z + 0.05), (v - 0.07, riser - 0.09, z + 0.066), T, BACK, bev=0.012)     # raised panels
                P.frame(u + 0.03, 0.1, v - 0.03, riser - 0.05, 0.025, z + 0.05, z + 0.075, T, skip=BACK)
                bead(P, u + 0.03, riser + 0.06, v - 0.03, tr, z + 0.001, mat=T)
            if i:
                if P.near:                                                                       # colonnettes between the lights
                    P.lathe([(0.03, riser + 0.06), (0.036, riser + 0.1), (0.022, riser + 0.14), (0.026, riser + 0.5), (0.02, tr - 0.2), (0.034, tr - 0.12),
                             (0.034, tr)], T, 5, c=(u, z + 0.045), caps=(False, False))
                P.box((u - 0.03, riser + 0.06, z - 0.03), (u + 0.03, tr, z + 0.03), T, BACK)
        if P.near:
            P.box((a, 0, z + 0.05), (b, 0.1, z + 0.085), T, BACK)                                   # plinth
    P.box((X0, tr, z - 0.04), (X1, tr + 0.09, z + 0.1), T, BACK)                                    # transom bar, lights over it
    pane(P, X0, tr + 0.09, X1, HEAD, z)
    k = 8 if P.near else 4
    for i in range(1, k):
        x, w = X0 + (X1 - X0) * i / k, 0.014 if P.near else 0.02
        P.box((x - w, tr + 0.09, z - 0.01), (x + w, HEAD, z + 0.03), T, BACK, bev=0)
    if with_door:
        door(P, dx0 + 0.02, 0.02, z - 0.02, w=D.DOOR_W, mat=T, glass=0.62)
        pane(P, dx0, D.DOOR_H + 0.06, dx1, tr, z)
        P.box((dx0 - 0.03, 0, z - 0.05), (dx0 + 0.03, tr, z + 0.08), T, BACK)
        P.box((dx1 - 0.03, 0, z - 0.05), (dx1 + 0.03, tr, z + 0.08), T, BACK)
        if P.near:
            threshold(P, dx0, dx1, z - 0.06, 0.04)
            P.box((dx0 + 0.32, 0.95, z), (dx0 + 0.6, 1.0, z + 0.006), AL)                           # letter plate
    for xa, xb in ((0.0, X0), (X1, W0)):                                                          # pilasters, consoles
        c = (xa + xb) / 2
        P.box((xa + 0.02, 0, 0), (xb - 0.02, HEAD, 0.05), T, BACK)
        P.box((xa, 0, 0), (xb, 0.35, 0.085), T, BACK)
        if P.near:
            for y0, y1 in ((0.45, 1.55), (1.7, HEAD - 0.5)):
                P.frame(xa + 0.06, y0, xb - 0.06, y1, 0.022, 0.05, 0.068, T, skip=BACK)
            for q in (-0.045, 0.0, 0.045):
                P.tube((c + q, 1.76, 0.05), (c + q, HEAD - 0.56, 0.05), 0.013, T, 5)
            y, h = HEAD + 0.02, 0.4
            con = [(0, y - h), (0.06, y - h), (0.1, y - h + 0.05), (0.09, y - h + 0.11), (0.07, y - h + 0.17), (0.11, y - 0.13), (0.18, y - 0.07), (0.2, y - 0.03),
                   (0.18, y), (0, y)]
            P.ext_x(con, c - 0.1, c + 0.1, T)
        else:
            P.ext_x([(0, HEAD - 0.38), (0.07, HEAD - 0.38), (0.19, HEAD - 0.06), (0.19, HEAD + 0.02), (0, HEAD + 0.02)], c - 0.1, c + 0.1, T)
    prof = [(0, HEAD), (0.05, HEAD), (0.07, HEAD + 0.03), (0.14, HEAD + 0.05), (0.14, HEAD + 0.085), (0, HEAD + 0.1)]
    P.ext_x(prof if P.near else [(0, HEAD), (0.13, HEAD + 0.04), (0.13, HEAD + 0.09), (0, HEAD + 0.1)], 0, W0, T, caps=(False, False))    # the cornice under the sign
    return P, e


def shop_timber(lod):
    """A painted timber display front: panelled stall riser, round-cornered lights between turned colonnettes, a row of
    small transom lights, pilasters with consoles."""
    return _timber(lod, False)


def shop_timber_door(lod):
    """The timber front's door bay: a half-glazed panelled door between two narrow display lights."""
    return _timber(lod, True)


# ------------------------------------------------------------------ 1930s
def _deco(lod, with_door):
    e = ex('bay', 'a design of the STOREFRONT unit (one bay)', 2600, sx=(1.05, 1.05) if with_door else (0.75, 0.75),
           Wr=(2.7, 4.8) if with_door else (2.0, 5.2), opening=(X0, 0, X1, HEAD))
    if lod == 'far':
        return None, e
    P = Parts(lod)
    z, riser, R = -0.16, 0.5, 0.34
    reveal(P, X0, 0, X1, HEAD, 0.3, S, sill=False)
    c = W0 / 2
    dx0, dx1 = c - 0.55, c + 0.55
    parts = [(X0, dx0 - 0.06), (dx1 + 0.06, X1)] if with_door else [(X0, X1)]
    top = HEAD - 0.12
    for a, b in parts:
        P.box((a, 0, z - 0.06), (b, riser, z + 0.1), S, BACK)                                      # tiled riser with a bright band
        P.box((a, riser - 0.09, z + 0.1), (b, riser - 0.04, z + 0.115), AL, BACK)
        P.box((a, riser, z - 0.06), (b, riser + 0.05, z + 0.13), AL, BACK)
        pane(P, a, riser + 0.05, b, top, z)
        r = min(R, (b - a) * 0.4)
        n = 6 if P.near else 3
        for q, x in ((1, a), (-1, b)):                                                            # the glass's round top corners, trimmed in metal
            pts = [(x + q * (r - r * math.cos(math.radians(90 * i / n))), top - r + r * math.sin(math.radians(90 * i / n))) for i in range(n + 1)]
            P.ext_z([(x, top)] + pts, z - 0.02, z + 0.09, S, caps=(False, True))
            for (xa, ya), (xb, yb) in zip(pts, pts[1:]):
                P.face([(xa, ya, z + 0.0), (xb, yb, z + 0.0), (xb, yb, z + 0.11), (xa, ya, z + 0.11)], AL, (q, -1, 0))
        if b - a > 1.6:
            P.box(((a + b) / 2 - 0.02, riser + 0.05, z - 0.02), ((a + b) / 2 + 0.02, top, z + 0.05), AL, BACK)
        if P.near:
            for y in (0.12, 0.2, 0.28):                                                            # speed lines on the riser
                P.box((a, y, z + 0.1), (b, y + 0.02, z + 0.11), AL, BACK, bev=0)
    P.box((X0, top, z - 0.06), (X1, HEAD, z + 0.12), S, BACK)                                       # head, the lit tube along it
    P.box((X0, top - 0.02, z + 0.12), (X1, top + 0.03, z + 0.16), AL, BACK)
    P.tube((X0, top + 0.075, z + 0.14), (X1, top + 0.075, z + 0.14), 0.018 if P.near else 0.022, 'Emissive', 6 if P.near else 4, caps=(False, False))
    if with_door:
        P.box((dx0 - 0.06, 0, z - 0.05), (dx0, top, z + 0.08), AL, BACK)
        P.box((dx1, 0, z - 0.05), (dx1 + 0.06, top, z + 0.08), AL, BACK)
        w, h = dx1 - dx0, 2.25
        P.box((dx0, h, z - 0.04), (dx1, h + 0.06, z + 0.06), AL, BACK)
        pane(P, dx0, h + 0.06, dx1, top, z)
        zz, rr = z - 0.02, 0.27                                                                   # one wide leaf with a round light
        n = 16 if P.near else 8
        cy = 1.45
        ring = [(c + rr * math.cos(2 * math.pi * i / n), cy + rr * math.sin(2 * math.pi * i / n)) for i in range(n)]
        cor = [(dx1, cy), (dx1, h), (c, h), (dx0, h), (dx0, cy), (dx0, 0.02), (c, 0.02), (dx1, 0.02)]
        step = n // 8
        for i in range(8):                                                                        # the leaf round it
            arc_pts = [ring[(i * step + j) % n] for j in range(step + 1)]
            P.face([(x, y, zz + 0.02) for x, y in [cor[i], cor[(i + 1) % 8]] + arc_pts[::-1]], FR, (0, 0, 1))
        P.face([(x, y, zz) for x, y in ring], 'Glass', (0, 0, 1))
        for i in range(n):
            (xa, ya), (xb, yb) = ring[i], ring[(i + 1) % n]
            o = lambda x, y, f: (c + (x - c) * f, cy + (y - cy) * f)
            P.face([(*o(xa, ya, 1), zz + 0.045), (*o(xb, yb, 1), zz + 0.045), (*o(xb, yb, 1.13), zz + 0.03), (*o(xa, ya, 1.13), zz + 0.03)], AL, (0, 0, 1))
            if P.near:
                P.face([(xa, ya, zz), (xb, yb, zz), (xb, yb, zz + 0.045), (xa, ya, zz + 0.045)], AL, (c - xa, cy - ya, 0))
        P.box((dx0 + 0.04, 0.05, zz + 0.02), (dx1 - 0.04, 0.32, zz + 0.026), AL, BACK)
        if P.near:
            for y in (0.42, 0.5, 0.58):
                P.box((dx0 + 0.06, y, zz + 0.02), (dx1 - 0.06, y + 0.025, zz + 0.03), AL, BACK, bev=0)
            threshold(P, dx0, dx1, z - 0.06, 0.04)
        pull(P, dx1 - 0.12, 0.85, 1.3, zz + 0.02) if P.near else P.tube((dx1 - 0.12, 0.85, zz + 0.09), (dx1 - 0.12, 1.3, zz + 0.09), 0.02, AL, 5)
    for xa, xb, q in ((0.0, X0, 1), (X1, W0, -1)):                                                # piers: tile courses, metal bands, a fluted cap
        P.box((xa, 0, 0), (xb, HEAD, 0.05), S, BACK)
        for y in (1.0, 1.12, 1.24):
            P.box((xa - 0.0, y, 0.05), (xb, y + 0.035, 0.062), AL, BACK, bev=0)
        P.box((xa + 0.04, HEAD - 0.62, 0.05), (xb - 0.04, HEAD + 0.02, 0.1), S, BACK)
        if P.near:
            for i in range(4):
                x = xa + 0.075 + 0.05 * i
                P.tube((x, HEAD - 0.6, 0.1), (x, HEAD + 0.0, 0.1), 0.02, S, 5)
            for j in range(1, 8):                                                                 # tile joints
                y = 0.3 * j
                if not 0.95 < y < 1.3:
                    P.box((xa, y - 0.004, 0.05), (xb, y + 0.004, 0.053), M, BACK, bev=0)
    return P, e


def shop_deco(lod):
    """A streamlined display front: tiled piers and riser, bright metal bands, glass with round top corners, a lit tube
    along the head."""
    return _deco(lod, False)


def shop_deco_door(lod):
    """The streamlined front's door bay: one wide leaf with a round light between two narrow displays."""
    return _deco(lod, True)


# ------------------------------------------------------------------ today
def _steel(lod, with_door):
    e = ex('bay', 'a design of the STOREFRONT unit (one bay)', 1500, sx=(0.4, 0.4) if not with_door else (1.45, 0.4),
           Wr=(1.8, 6.0) if not with_door else (2.4, 5.6), opening=(X0, 0, X1, HEAD), **(dict(mirror=True) if with_door else {}))
    if lod == 'far':
        return None, e
    P = Parts(lod)
    z = -0.18
    reveal(P, X0, 0, X1, HEAD, 0.3, FR, sill=False)
    P.box((X0, 0, z - 0.05), (X1, 0.1, z + 0.05), FR, BACK)
    pane(P, X0, 0.1, X1, HEAD - 0.3, z)
    P.frame(X0, 0.1, X1, HEAD - 0.3, 0.045, z - 0.04, z + 0.05, FR, bars=(False, True, True, True), skip=BACK)
    P.box((X0, HEAD - 0.3, z - 0.04), (X1, HEAD, z + 0.09), FR, BACK)                                # the head panel, a lit slot under it
    P.box((X0 + 0.05, HEAD - 0.325, z + 0.05), (X1 - 0.05, HEAD - 0.3, z + 0.085), 'Emissive', BACK)
    if with_door:
        x0, x1 = X0 + 0.05, X0 + 1.1
        P.box((x1, 0.0, z - 0.04), (x1 + 0.05, HEAD - 0.3, z + 0.06), FR, BACK)
        P.frame(x0, 0.02, x1, HEAD - 0.38, 0.05, z + 0.0, z + 0.055, FR, skip=BACK)
        if P.near:
            pull(P, x1 - 0.11, 0.6, 2.0, z + 0.055, r=0.018, mat=M)
            threshold(P, X0, x1, z - 0.06, 0.03)
            P.box((x0 + 0.2, 1.35, z + 0.004), (x0 + 0.42, 1.65, z + 0.006), 'SignFace')               # hours on the glass
        else:
            P.tube((x1 - 0.11, 0.6, z + 0.12), (x1 - 0.11, 2.0, z + 0.12), 0.022, M, 5)
        a = x1 + 0.05
    else:
        a = X0 + 0.045
    mid = (a + X1) / 2
    P.box((mid - 0.022, 0.1, z - 0.04), (mid + 0.022, HEAD - 0.3, z + 0.06), FR, BACK)
    P.box((a, 2.35, z - 0.03), (X1 - 0.045, 2.385, z + 0.04), FR, BACK)
    if P.near:
        for u, v in ((a, mid - 0.022), (mid + 0.022, X1 - 0.045)):
            bead(P, u, 0.1, v, 2.35, z + 0.001, w=0.012, d=0.02, mat=FR)
        for i in range(5):                                                                        # the head panel's slots
            y = HEAD - 0.26 + 0.045 * i
            P.box((X0 + 0.1, y, z + 0.09), (X1 - 0.1, y + 0.015, z + 0.096), M, BACK, bev=0)
    for xa, xb in ((0.0, X0), (X1, W0)):                                                          # piers: folded metal with a shadow gap
        P.box((xa + 0.012, 0.06, 0), (xb - 0.012, HEAD, 0.045), FR, BACK)
        if P.near:
            P.box((xa + 0.13, 0.06, 0.045), (xa + 0.17, HEAD, 0.05), M, BACK, bev=0)
            P.box((xa + 0.02, 0, 0), (xb - 0.02, 0.06, 0.02), M, BACK)
            P.box((xa + 0.09, 2.15, 0.045), (xa + 0.21, 2.45, 0.13), M, BACK)                        # an up-and-down light
            for y in (2.142, 2.45):
                P.box((xa + 0.11, y, 0.06), (xa + 0.19, y + 0.008, 0.115), 'Emissive')
    return P, e


def shop_steel(lod):
    """A full-height display window in slim painted steel, a lit slot along the head panel."""
    return _steel(lod, False)


def shop_steel_door(lod):
    """The steel front's door bay: a tall glass door with a long pull on the left (mirror for the right)."""
    return _steel(lod, True)


# ------------------------------------------------------------------ a cafe hatch, a greengrocer
def shop_cafe(lod):
    """A cafe's serving hatch: the sash folded up under the head, a timber counter 0.35 out on brackets, boarded front
    below, two pendant lamps in the opening, a menu board on the pier side."""
    e = ex('bay', 'a design of the STOREFRONT unit (one bay)', 2600, sx=(0.75, 0.75), Wr=(2.2, 5.0), opening=(X0, 0, X1, HEAD))
    if lod == 'far':
        return None, e
    P = Parts(lod)
    z, y0, y1 = -0.16, 1.05, 2.4
    reveal(P, X0, 0, X1, HEAD, 0.3, T, sill=False)
    P.box((X0, 0, z - 0.06), (X1, y0 - 0.06, z + 0.06), T, BACK)                                     # the boarded front
    if P.near:
        k = 14
        for i in range(k):
            a, b = X0 + (X1 - X0) * i / k + 0.004, X0 + (X1 - X0) * (i + 1) / k - 0.004
            P.box((a, 0.12, z + 0.06), (b, y0 - 0.14, z + 0.075), T, BACK, bev=0.004)
        P.box((X0, 0, z + 0.06), (X1, 0.12, z + 0.09), T, BACK)
    P.box((X0 - 0.02, y0 - 0.05, z - 0.1), (X1 + 0.02, y0, 0.35), T)                                 # counter
    for x in (X0 + 0.25, W0 / 2, X1 - 0.25):
        P.ext_x([(z + 0.06, y0 - 0.05), (0.28, y0 - 0.05), (0.28, y0 - 0.09), (z + 0.1, y0 - 0.42), (z + 0.06, y0 - 0.42)], x - 0.025, x + 0.025, M)
    pane(P, X0, y0, X1, y1, z - 0.02)
    P.frame(X0, y0, X1, y1, 0.06, z - 0.03, z + 0.04, T, bars=(False, True, True, True), skip=BACK)
    n = 3
    for i in range(n):                                                                            # leaves folded up, hung from the head
        a, b = X0 + 0.07 + (X1 - X0 - 0.14) * i / n, X0 + 0.07 + (X1 - X0 - 0.14) * (i + 1) / n
        q = lambda s, d: (y1 - 0.05 - 0.12 * s - d * 0.98, z + 0.05 + 0.62 * s + d * 0.0)
        for s0, s1 in ((0.0, 0.09), (0.91, 1.0)):
            (ya, za), (yb, zb) = q(s0, 0), q(s1, 0)
            P.loft([[(a + 0.01, ya, za), (b - 0.01, ya, za), (b - 0.01, ya - 0.035, za), (a + 0.01, ya - 0.035, za)],
                    [(a + 0.01, yb, zb), (b - 0.01, yb, zb), (b - 0.01, yb - 0.035, zb), (a + 0.01, yb - 0.035, zb)]], T)
        (ya, za), (yb, zb) = q(0.09, 0), q(0.91, 0)
        for x in (a + 0.01, b - 0.06):
            P.loft([[(x, ya, za), (x + 0.05, ya, za), (x + 0.05, ya - 0.035, za), (x, ya - 0.035, za)],
                    [(x, yb, zb), (x + 0.05, yb, zb), (x + 0.05, yb - 0.035, zb), (x, yb - 0.035, zb)]], T, caps=(False, False))
    P.box((X0, y1, z - 0.04), (X1, y1 + 0.08, z + 0.09), T, BACK)
    pane(P, X0, y1 + 0.08, X1, HEAD, z)
    for i in range(1, 6 if P.near else 3):
        x = X0 + (X1 - X0) * i / (6 if P.near else 3)
        P.box((x - 0.014, y1 + 0.08, z - 0.01), (x + 0.014, HEAD, z + 0.03), T, BACK, bev=0)
    for x in (X0 + 0.65, X1 - 0.65):                                                              # pendants
        if P.near:
            P.tube((x, y1, z + 0.02), (x, y1 - 0.3, z + 0.02), 0.006, M, 4)
            P.lathe([(0.02, y1 - 0.3), (0.05, y1 - 0.33), (0.11, y1 - 0.42), (0.1, y1 - 0.42)], M, 8, c=(x, z + 0.02), caps=(True, False))
        P.lathe([(0.0, y1 - 0.48), (0.055, y1 - 0.45), (0.06, y1 - 0.41), (0.0, y1 - 0.38)], 'Emissive', 6, c=(x, z + 0.02))
    for xa, xb in ((0.0, X0), (X1, W0)):
        P.box((xa + 0.02, 0, 0), (xb - 0.02, HEAD, 0.035), T, BACK)
        if P.near:
            P.box((xa + 0.01, 0, 0), (xb - 0.01, 0.2, 0.05), T, BACK)
            P.box((xa + 0.01, HEAD - 0.14, 0), (xb - 0.01, HEAD, 0.06), T, BACK)
    P.box((0.05, 1.25, 0.035), (0.25, 1.75, 0.055), M, BACK)                                        # the menu board
    if P.near:
        P.frame(0.045, 1.245, 0.255, 1.755, 0.02, 0.055, 0.07, T, skip=BACK)
        for j in range(7):
            P.box((0.08, 1.32 + 0.055 * j, 0.055), (0.13 + 0.09 * ((j * 5) % 3) / 2, 1.333 + 0.055 * j, 0.057), S, BACK, bev=0)
    return P, e


def shop_grocer(lod):
    """A greengrocer's: a display window behind a stepped timber stand of crates, heaped with fruit and greens, 0.8 out
    on the sidewalk."""
    out = 0.82
    e = ex('bay', 'a design of the STOREFRONT unit (one bay)', 4200, sx=(0.35, 0.35), Wr=(2.2, 5.2), opening=(X0, 0, X1, HEAD),
           out=out, solids=[0.35, W0 - 0.35, 0.0, out, 0.95])
    if lod == 'far':
        return None, e
    P = Parts(lod)
    z = -0.15
    reveal(P, X0, 0, X1, HEAD, 0.3, FR, sill=False)
    P.box((X0, 0, z - 0.06), (X1, 0.95, z + 0.04), FR, BACK)
    pane(P, X0, 0.95, X1, HEAD, z)
    P.frame(X0, 0.95, X1, HEAD, 0.05, z - 0.03, z + 0.05, FR, skip=BACK)
    P.box((X0, D.TRANSOM_BAR, z - 0.03), (X1, D.TRANSOM_BAR + 0.06, z + 0.06), FR, BACK)
    P.box((W0 / 2 - 0.025, 0.95, z - 0.03), (W0 / 2 + 0.025, HEAD, z + 0.05), FR, BACK)
    a, b = 0.35, W0 - 0.35
    steps = ((0.5, 0.42, out), (0.8, 0.02, 0.44))
    for x in (a, (a + b) / 2, b - 0.05):                                                          # the stand's frames
        P.ext_x([(0.02, 0), (0.07, 0), (0.07, 0.55), (0.42, 0.55), (0.42, 0.3), (out - 0.06, 0.3), (out - 0.06, 0), (out, 0), (out, 0.36), (0.44, 0.36),
                 (0.44, 0.62), (0.02, 0.62)], x, x + 0.05, T)
    mats = ['Citrus', 'Planting', 'Fruit', 'Planting', 'Citrus', 'Fruit', 'Planting', 'Citrus']
    n = 4
    for r, (y, z0, z1) in enumerate(steps):
        for i in range(n):
            xa, xb = a + (b - a) * i / n + 0.012, a + (b - a) * (i + 1) / n - 0.012
            lo, tilt = y - 0.13, 0.07                                                             # a crate tilted to the street
            for ya, yb in (((lo, lo + 0.055), (lo + 0.075, lo + 0.13)) if P.near else ((lo, lo + 0.13),)):
                P.box((xa, ya, z1 - 0.016), (xb, yb, z1), T)                                       # front slats
                P.box((xa, ya + tilt, z0), (xb, yb + tilt, z0 + 0.016), T, ('z-',))
                for x in (xa, xb - 0.014):
                    P.loft([[(x, ya + tilt, z0), (x + 0.014, ya + tilt, z0), (x + 0.014, yb + tilt, z0), (x, yb + tilt, z0)],
                            [(x, ya, z1), (x + 0.014, ya, z1), (x + 0.014, yb, z1), (x, yb, z1)]], T, caps=(False, False))
            mat = mats[(i * 3 + r * 5) % 8]
            yb = lambda zz: lo + 0.075 + tilt * (z1 - zz) / (z1 - z0)
            P.face([(xa, yb(z1), z1 - 0.01), (xb, yb(z1), z1 - 0.01), (xb, yb(z0), z0 + 0.01), (xa, yb(z0), z0 + 0.01)], mat, (0, 1, 0))
            if P.near:                                                                            # heaped: rows of round fruit or tufts of leaves
                kx, kz = (6, 3) if mat != 'Planting' else (4, 2)
                rr = (xb - xa) / kx / 2 * 1.08
                for u in range(kx):
                    for v in range(kz):
                        x, zz = xa + (xb - xa) * (u + 0.5) / kx, z0 + 0.03 + (z1 - z0 - 0.06) * (v + 0.5) / kz
                        yy = yb(zz)
                        h = rr * (1.5 if mat != 'Planting' else 2.0)
                        ring = lambda q, dy: [(x + rr * q * math.cos(t), yy + dy, zz + rr * q * math.sin(t)) for t in [2 * math.pi * k / 5 + u + v for k in range(5)]]
                        P.loft([ring(1.0, 0.01), ring(0.95, h * 0.55), ring(0.35, h)], mat, caps=(False, True))
            else:
                P.loft([[(xa + 0.02, yb(z1), z1 - 0.03), (xb - 0.02, yb(z1), z1 - 0.03), (xb - 0.02, yb(z0), z0 + 0.03), (xa + 0.02, yb(z0), z0 + 0.03)],
                        [(xa + 0.07, yb(z1) + 0.09, z1 - 0.1), (xb - 0.07, yb(z1) + 0.09, z1 - 0.1), (xb - 0.07, yb(z0) + 0.07, z0 + 0.1), (xa + 0.07, yb(z0) + 0.07, z0 + 0.1)]],
                       mat, caps=(False, True))
            if P.near and (i + r) % 2 == 0:                                                       # price cards
                x = (xa + xb) / 2
                P.plate([(x - 0.045, y + 0.03, z1 - 0.005), (x + 0.045, y + 0.03, z1 - 0.005), (x + 0.045, y + 0.1, z1 - 0.02), (x - 0.045, y + 0.1, z1 - 0.02)], S, (0, 0, 1))
    for xa, xb in ((0.0, X0), (X1, W0)):
        P.box((xa + 0.02, 0, 0), (xb - 0.02, HEAD, 0.03), FR, BACK)
        if P.near:
            P.box((xa + 0.01, HEAD - 0.14, 0), (xb - 0.01, HEAD, 0.05), FR, BACK)
    return P, e


# ------------------------------------------------------------------ rusticated stone with an arch
def _arch(lod, with_door):
    W, H = W0, H0
    x0, x1, top = 0.55, W0 - 0.55, HEAD
    e = ex('bay', 'a design of the STOREFRONT unit, or an entrance: old offices and banks', 2600, sx=(0.35, 0.35), sy=[2.0, 0.5],
           Wr=(2.6, 4.6), opening=(x0, 0, x1, top), **(dict(entrance=True) if with_door else {}))
    P = Parts(lod)
    if lod == 'far':
        return None, e
    R, c = (x1 - x0) / 2, W / 2
    ry = 0.85                                                                                     # the arch: an ellipse, 0.85 high
    yc, o, r = top - ry, 0.07, 0.3
    n = 13 if P.near else 8
    inn = [(c - R * math.cos(math.pi * i / n), yc + ry * math.sin(math.pi * i / n)) for i in range(n + 1)]
    for q, xa, xb in ((1, 0.0, x0), (-1, x1, W)):                                                  # piers in V-jointed courses
        P.box((xa, 0, -r if P.near else 0), (xb + (0.012 if q > 0 else 0), 0.35, o + 0.03), S, BACK) if q > 0 else P.box((xa - 0.012, 0, -r if P.near else 0), (xb, 0.35, o + 0.03), S, BACK)
        k = 5
        for j in range(k):
            ya, yb = 0.35 + (yc - 0.35) * j / k, 0.35 + (yc - 0.35) * (j + 1) / k
            if P.near:
                P.box((xa + 0.004, ya + 0.008, 0), (xb - 0.004, yb - 0.008, o), S, BACK, bev=0.018)
            elif j == 0:
                P.box((xa, 0.35, 0), (xb, yc, o), S, BACK)
        P.face([(xa, 0.35, 0.02), (xb, 0.35, 0.02), (xb, yc, 0.02), (xa, yc, 0.02)], S, (0, 0, 1)) if P.near else None
        x = x0 if q > 0 else x1
        P.face([(x, 0, o), (x, yc, o), (x, yc, -r), (x, 0, -r)], S, (q, 0, 0))
    for (xa, ya), (xb, yb) in zip(inn, inn[1:]):                                                   # soffit
        P.face([(xa, ya, o), (xb, yb, o), (xb, yb, -r), (xa, ya, -r)], S, (c - (xa + xb) / 2, yc - (ya + yb) / 2, 0))
    head = H - 0.02
    if not P.near:                                                                                # mid: the spandrels whole
        P.face([(0, yc, o), (x0, yc, o)] + [(x, y, o) for x, y in inn[1:n // 2 + 1]] + [(c, head, o), (0, head, o)], S, (0, 0, 1))
        P.face([(x1, yc, o), (W, yc, o), (W, head, o), (c, head, o)] + [(x, y, o) for x, y in inn[n // 2:-1]], S, (0, 0, 1))
    for i in range(n if P.near else 0):                                                                            # voussoirs run up to the course's line
        (xa, ya), (xb, yb) = inn[i], inn[i + 1]
        def end(x, y, t):
            u, v = -math.cos(t), math.sin(t)
            s = min((head - y) / max(1e-3, v), ((x if u < 0 else W - x) / max(1e-3, abs(u))), 0.8)
            return x + u * s, y + v * s
        A, B = end(xa, ya, math.pi * i / n), end(xb, yb, math.pi * (i + 1) / n)
        ring = [(xa, ya), A] + ([(0.0, head)] if A[0] < 1e-3 < B[0] and B[1] > head - 1e-3 else []) + ([(W, head)] if B[0] > W - 1e-3 > A[0] and A[1] > head - 1e-3 else []) + [B, (xb, yb)]
        m = (sum(p[0] for p in ring) / len(ring), sum(p[1] for p in ring) / len(ring))
        ins = lambda d, zz: [(p[0] + (m[0] - p[0]) * min(0.4, d / max(0.05, math.dist(p, m))), p[1] + (m[1] - p[1]) * min(0.4, d / max(0.05, math.dist(p, m))), zz) for p in ring]
        P.loft([ins(0.006, 0.0), ins(0.006, o - 0.018), ins(0.024, o + (0.05 if i == n // 2 else 0))], S, caps=(False, True))
    P.face([(0, yc, 0.02), (x0, yc, 0.02)] + [(x, y, 0.02) for x, y in inn[:n // 2 + 1]] + [(c, head, 0.02), (0, head, 0.02)], S, (0, 0, 1)) if P.near else None
    P.face([(x1, yc, 0.02), (W, yc, 0.02), (W, head, 0.02), (c, head, 0.02)] + [(x, y, 0.02) for x, y in inn[n // 2:]], S, (0, 0, 1)) if P.near else None
    if P.near:
        P.box((0, H - 0.1, 0), (W, H, 0.145), S, ('z-', 'x-', 'x+'))
    z = -0.2                                                                                      # what stands in the arch
    P.face([(x0, 0, z), (x1, 0, z), (x1, yc, z)] + [(x, y, z) for x, y in reversed(inn)] + [(x0, yc, z)], 'Glass', (0, 0, 1))
    P.box((x0, 2.2, z - 0.03), (x1, 2.29, z + 0.07), M, BACK)
    if with_door:
        for s in (-1, 1):
            P.frame(c + (0 if s > 0 else -0.88), 0.02, c + (0.88 if s > 0 else 0), 2.2, 0.1, z - 0.02, z + 0.04, T, skip=BACK)
            P.box((c + min(0, s * 0.88) + 0.1, 0.12, z - 0.02), (c + max(0, s * 0.88) - 0.1, 0.75, z + 0.03), T, BACK)
            if P.near:
                P.box((c + min(0, s * 0.88) + 0.16, 0.2, z + 0.03), (c + max(0, s * 0.88) - 0.16, 0.67, z + 0.045), T, BACK, bev=0.01)
                pull(P, c + s * 0.06, 0.95, 1.35, z + 0.04, mat=AL)
                hinges(P, c + s * 0.874, 0.02, 2.15, z + 0.045)
        for x in (x0, c - 0.93, c + 0.88, x1 - 0.05):
            P.box((x, 0, z - 0.03), (x + 0.05, 2.2, z + 0.06), M, BACK)
        if P.near:
            threshold(P, x0, x1, z - 0.05, 0.05)
    else:
        P.box((x0, 0, z - 0.05), (x1, 0.6, z + 0.08), S, BACK)
        for i in range(1, 3):
            x = x0 + (x1 - x0) * i / 3
            P.box((x - 0.025, 0.6, z - 0.02), (x + 0.025, 2.2, z + 0.05), M, BACK)
        if P.near:
            P.box((x0, 0.6, z - 0.05), (x1, 0.66, z + 0.11), S, BACK)
            for i in range(3):
                a, b = x0 + (x1 - x0) * i / 3 + 0.06, x0 + (x1 - x0) * (i + 1) / 3 - 0.06
                P.frame(a, 0.12, b, 0.5, 0.03, z + 0.08, z + 0.1, S, skip=BACK)
    for a in ((30, 60, 90, 120, 150) if P.near else (60, 90, 120)):                                # the fanlight's bars
        t = math.radians(a)
        u, v, g = math.cos(t), math.sin(t), 0.016 if P.near else 0.022
        y0 = 2.29 if yc < 2.29 else yc
        d = lambda s: (c + u * s * R, y0 + v * s * (top - y0))
        p, q = d(0.18 if P.near else 0.0), d(1.0)
        P.loft([[(p[0] - g, p[1], z), (p[0] + g, p[1], z), (p[0] + g, p[1], z + 0.04), (p[0] - g, p[1], z + 0.04)],
                [(q[0] - g, q[1], z), (q[0] + g, q[1], z), (q[0] + g, q[1], z + 0.04), (q[0] - g, q[1], z + 0.04)]], M, caps=(False, False))
    if P.near:
        y0 = max(2.29, yc)
        P.sweep([(c + 0.18 * R * math.cos(math.radians(t)), y0 + 0.18 * (top - y0) * math.sin(math.radians(t)), z + 0.02) for t in range(0, 181, 30)], 0.016, M, 5)
        P.lathe([(0.0, 2.02), (0.06, 2.0), (0.08, 1.94), (0.06, 1.74), (0.0, 1.7)], 'Emissive', 7, c=(0.27, 0.19))    # a lantern on the pier
        P.box((0.21, 1.98, 0.1), (0.33, 2.06, 0.26), M)
        P.box((0.24, 1.8, o), (0.3, 1.95, 0.13), M)
    return P, e


def shop_arch(lod):
    """A rusticated stone bay with a wide arched window, a panelled stone riser, a fanlight: banks, old stores."""
    return _arch(lod, False)


def office_arch_door(lod):
    """The arched stone bay as an entrance: a pair of panelled doors under the fanlight, a lantern on the pier."""
    return _arch(lod, True)


# ------------------------------------------------------------------ entrances
def entrance_deco(lod):
    """A deco entrance: the doorway steps back in three folds of stone under a fluted panel and a stepped crest, a pair
    of doors with a metal grille, a lamp each side."""
    W, H = 3.0, 4.2
    e = ex('bay', "massing()'s entrance (flats and offices of the 1920s and 30s)", 3600, W=W, H=H, sx=(0.65, 0.65), sy=[2.3, 1.0], Wr=(2.4, 4.4), Hr=(3.4, 5.0),
           opening=(0.55, 0, W - 0.55, H - 1.0), entrance=True)
    P = Parts(lod)
    top = H - 1.0
    if lod == 'far':
        P.box((0.2, 0, 0), (0.55, H - 0.1, 0.16), S, BACK)
        P.box((W - 0.55, 0, 0), (W - 0.2, H - 0.1, 0.16), S, BACK)
        P.box((0.55, top, 0), (W - 0.55, H - 0.1, 0.16), S, BACK)
        return P, e
    for k, (d, zz) in enumerate(((0.0, 0.2), (0.12, 0.14), (0.24, 0.08))):                          # three folds
        a, b = 0.19 + d, W - 0.19 - d
        P.box((a, 0, 0), (a + 0.12, top + 0.36 - d, zz), S, BACK)
        P.box((b - 0.12, 0, 0), (b, top + 0.36 - d, zz), S, BACK)
        P.box((a + 0.12, top + 0.24 - d, 0), (b - 0.12, top + 0.36 - d, zz), S, BACK)
    reveal(P, 0.55, 0, W - 0.55, top, 0.3, S, sill=False)
    c, y = W / 2, top + 0.36
    P.box((0.35, y, 0), (W - 0.35, y + 0.34, 0.1), S, BACK)                                         # the fluted panel, its crest
    n = 15 if P.near else 5
    for i in range(n):
        x = 0.45 + (W - 0.9) * (i + 0.5) / n
        if P.near:
            P.tube((x, y + 0.03, 0.1), (x, y + 0.31, 0.1), 0.035, S, 5)
        else:
            P.box((x - 0.1, y + 0.03, 0.1), (x + 0.1, y + 0.31, 0.125), S, BACK)
    for w, ya, yb, zz in ((0.62, y + 0.0, y + 0.46, 0.17), (0.4, y + 0.0, y + 0.56, 0.21), (0.18, y + 0.0, y + 0.64, 0.25)):
        P.box((c - w / 2, ya - 0.1, 0), (c + w / 2, yb, zz), S, BACK)
    z = -0.2
    pane(P, 0.55, 0, W - 0.55, top, z)
    P.box((0.55, 2.2, z - 0.03), (W - 0.55, 2.28, z + 0.07), AL, BACK)
    P.frame(0.55, 0, W - 0.55, top, 0.06, z - 0.04, z + 0.06, AL, bars=(False, True, True, True), skip=BACK)
    for s in (-1, 1):
        a, b = sorted((c + s * 0.01, c + s * 0.88))
        P.frame(a, 0.02, b, 2.2, 0.07, z - 0.02, z + 0.04, M, skip=BACK)
        P.box((a + 0.07, 0.09, z), (b - 0.07, 0.4, z + 0.03), M, BACK)
        if P.near:                                                                                # the grille: a sunrise of bars over chevrons
            m, w = (a + b) / 2, (b - a) / 2 - 0.07
            for i in range(-3, 4):
                x = m + w * i / 3.6
                P.box((x - 0.007, 0.4, z + 0.012), (x + 0.007, 2.13, z + 0.026), AL, BACK, bev=0)
            for j in range(5):
                yy = 0.62 + 0.3 * j
                for q in (-1, 1):
                    P.loft([[(m, yy + 0.16, z + 0.026), (m, yy + 0.185, z + 0.026), (m, yy + 0.185, z + 0.036), (m, yy + 0.16, z + 0.036)],
                            [(m + q * w, yy, z + 0.026), (m + q * w, yy + 0.025, z + 0.026), (m + q * w, yy + 0.025, z + 0.036), (m + q * w, yy, z + 0.036)]], AL, caps=(False, False))
            pull(P, c + s * 0.07, 0.95, 1.45, z + 0.04)
        else:
            P.box(((a + b) / 2 - 0.02, 0.4, z), ((a + b) / 2 + 0.02, 2.13, z + 0.03), AL, BACK)
    for x in (0.1, W - 0.1):                                                                      # lamps: stepped glass on brackets
        P.box((x - 0.05, 1.75, 0), (x + 0.05, 2.3, 0.05), AL, BACK)
        P.box((x - 0.055, 1.85, 0.05), (x + 0.055, 2.2, 0.13), 'Emissive', BACK)
        if P.near:
            P.box((x - 0.035, 2.2, 0.05), (x + 0.035, 2.3, 0.1), 'Emissive', BACK)
            for yy in (1.94, 2.08):
                P.box((x - 0.065, yy, 0.05), (x + 0.065, yy + 0.018, 0.14), AL, BACK, bev=0)
    if P.near:
        threshold(P, 0.55, W - 0.55, z - 0.05, 0.04)
    return P, e


def entrance_portico(lod):
    """A small portico: two steps up, two columns carrying an entablature 1.1 out, a panelled door between sidelights
    under a fanlight. Flats, clubs and old offices."""
    W, H, out, rise = 3.2, 4.2, 1.15, 0.3
    e = ex('bay', "massing()'s entrance (pre-war)", 5200, W=W, H=H, sx=(0.6, 0.6), sy=[2.6, 0.75], Wr=(2.8, 3.8), Hr=(3.45, 5.2),
           opening=(0.65, rise, W - 0.65, 3.05), steps=dict(rise=rise, out=out + 0.35, risers=2), out=out, entrance=True)
    P = Parts(lod)
    y1 = H - 0.75
    if lod == 'far':
        P.box((0.25, y1, 0), (W - 0.25, H - 0.1, out), S, BACK)
        for x in (0.5, W - 0.5):
            P.box((x - 0.13, 0, out - 0.38), (x + 0.13, y1, out - 0.12), S, ('y-', 'y+'))
        P.box((0.25, 0, 0), (W - 0.25, rise, out), 'Concrete', ('z-', 'y-'))
        return P, e
    P.box((0.2, 0, 0), (W - 0.2, rise / 2, out + 0.35), 'Concrete', ('z-', 'y-'))                       # two steps
    P.box((0.25, rise / 2, 0), (W - 0.25, rise, out + 0.03), 'Concrete', ('z-', 'y-'))
    n = 9
    for x in (0.5, W - 0.5):                                                                      # columns, pilasters behind
        zc = out - 0.25
        P.box((x - 0.18, rise, zc - 0.18), (x + 0.18, rise + 0.1, zc + 0.18), S, ('y-',))
        if P.near:
            P.lathe([(0.17, rise + 0.1), (0.18, rise + 0.13), (0.17, rise + 0.17), (0.145, rise + 0.19), (0.15, rise + 0.22), (0.135, rise + 0.25), (0.135, rise + 1.0),
                     (0.115, y1 - 0.26), (0.13, y1 - 0.25), (0.13, y1 - 0.22), (0.115, y1 - 0.21), (0.12, y1 - 0.15), (0.17, y1 - 0.09)], S, n, c=(x, zc), caps=(False, False))
        else:
            P.lathe([(0.15, rise + 0.1), (0.135, rise + 1.0), (0.115, y1 - 0.18), (0.16, y1 - 0.09)], S, 8, c=(x, zc), caps=(False, False))
        P.box((x - 0.18, y1 - 0.09, zc - 0.18), (x + 0.18, y1, zc + 0.18), S)
        P.box((x - 0.14, rise, 0), (x + 0.14, y1, 0.09), S, BACK)
    a, b = 0.27, W - 0.27                                                                         # entablature: architrave, frieze, cornice
    P.box((a, y1, 0), (b, y1 + 0.2, out - 0.05), S, BACK)
    P.box((a + 0.02, y1 + 0.2, 0), (b - 0.02, y1 + 0.42, out - 0.07), S, BACK)
    P.box((a - 0.12, y1 + 0.5, 0), (b + 0.12, y1 + 0.6, out + 0.1), S, BACK)
    P.box((a - 0.07, y1 + 0.42, 0), (b + 0.07, y1 + 0.5, out + 0.03), S, BACK)
    if P.near:
        P.box((a - 0.015, y1 + 0.17, 0), (b + 0.015, y1 + 0.2, out - 0.035), S, BACK)
        P.box((a - 0.15, y1 + 0.6, 0), (b + 0.15, y1 + 0.65, out + 0.13), S, BACK)
        k = 16
        for i in range(k):
            x = a + (b - a) * (i + 0.5) / k
            P.box((x - 0.045, y1 + 0.35, out - 0.07), (x + 0.045, y1 + 0.42, out - 0.02), S, ('z-', 'y+'), bev=0)
        for x in (a + 0.02, b - 0.02):
            for i in range(6):
                zz = 0.1 + (out - 0.2) * i / 5
                P.box((min(x, x + (0.05 if x > 1 else -0.05)), y1 + 0.35, zz), (max(x, x + (0.05 if x > 1 else -0.05)), y1 + 0.42, zz + 0.09), S, bev=0)
        P.lathe([(0.0, y1 - 0.02), (0.05, y1 - 0.03), (0.02, y1 - 0.09), (0.02, y1 - 0.22), (0.1, y1 - 0.25), (0.11, y1 - 0.28)], M, 7, c=(W / 2, out * 0.5), caps=(False, False))
        P.lathe([(0.09, y1 - 0.28), (0.1, y1 - 0.42), (0.05, y1 - 0.52), (0.0, y1 - 0.53)], 'Emissive', 7, c=(W / 2, out * 0.5), caps=(False, False))    # its lantern
    x0, x1, yh, z = 0.65, W - 0.65, 3.05, -0.18
    reveal(P, x0, rise, x1, yh, 0.25, S, sill=False)
    c = W / 2
    door(P, c - D.DOOR_W / 2, rise, z, mat=T, glass=0, hinge='l')
    for a, b in ((x0, c - D.DOOR_W / 2 - 0.06), (c + D.DOOR_W / 2 + 0.06, x1)):                      # sidelights over panels
        P.box((a, rise, z - 0.04), (b, rise + 0.7, z + 0.03), T, BACK)
        pane(P, a, rise + 0.7, b, rise + D.DOOR_H, z)
        P.frame(a, rise + 0.7, b, rise + D.DOOR_H + 0.04, 0.045, z - 0.03, z + 0.04, T, skip=BACK)
        if P.near:
            for j in (1, 2):
                y = rise + 0.7 + (D.DOOR_H - 0.7) * j / 3
                P.box((a, y - 0.012, z - 0.01), (b, y + 0.012, z + 0.025), T, BACK, bev=0)
            P.box((a + 0.06, rise + 0.1, z + 0.03), (b - 0.06, rise + 0.6, z + 0.045), T, BACK, bev=0.008) if b - a > 0.2 else None
    yt = rise + D.DOOR_H + 0.06
    P.box((x0, yt - 0.02, z - 0.03), (x1, yt + 0.06, z + 0.06), T, BACK)
    pane(P, x0, yt + 0.06, x1, yh, z)
    k = 7 if P.near else 3
    for i in range(1, k):
        x = x0 + (x1 - x0) * i / k
        P.box((x - 0.013, yt + 0.06, z - 0.01), (x + 0.013, yh, z + 0.03), T, BACK, bev=0)
    return P, e


def entrance_canopy(lod):
    """An apartment house's canopy: a barrel of canvas on a frame 2.3 out over the sidewalk, two bright posts at its end,
    a pair of glazed doors in a stone surround behind."""
    W, H, out = 3.2, 3.9, 2.3
    e = ex('bay', "massing()'s entrance (flats)", 3000, W=W, H=H, sx=(0.6, 0.6), sy=[2.3, 0.7], Wr=(2.6, 4.2), Hr=(3.2, 5.0),
           opening=(0.5, 0, W - 0.5, H - 0.7), out=out, solids=[0.66, 0.78, out - 0.12, out, 2.3, W - 0.78, W - 0.66, out - 0.12, out, 2.3], entrance=True)
    P = Parts(lod)
    a, b, y0, n = 0.62, W - 0.62, 2.45, (8 if P.near else 5) if lod != 'far' else 3
    c, R, ry = (a + b) / 2, (b - a) / 2, 0.6
    arch = [(c - R * math.cos(math.pi * i / n), y0 + ry * math.sin(math.pi * i / n)) for i in range(n + 1)]
    for (xa, ya), (xb, yb) in zip(arch, arch[1:]):
        P.plate([(xa, ya, 0.02), (xb, yb, 0.02), (xb, yb, out), (xa, ya, out)], 'Canvas', ((xa + xb) / 2 - c, (ya + yb) / 2 - y0 + 0.2, 0))
    P.plate([(x, y, out) for x, y in arch] + [(b, y0 - 0.22, out), (a, y0 - 0.22, out)], 'Canvas', (0, 0, 1))
    for x, q in ((a, -1), (b, 1)):
        P.plate([(x, y0 - 0.22, 0.02), (x, y0 - 0.22, out), (x, y0, out), (x, y0, 0.02)], 'Canvas', (q, 0, 0))
    for x in (0.72, W - 0.72):
        P.tube((x, 0, out - 0.06), (x, y0, out - 0.06), 0.028, AL, 6 if P.mid else 4)
    if lod == 'far':
        return P, e
    if P.near:
        for x in (0.72, W - 0.72):
            P.lathe([(0.075, 0.0), (0.075, 0.03), (0.04, 0.06)], AL, 7, c=(x, out - 0.06), caps=(False, False))
        for zz in (0.06, out / 2, out - 0.03):                                                       # hoops, a ridge
            P.sweep([(x, y - 0.02, zz) for x, y in arch], 0.012, AL, 5)
        for x in (a, b):
            P.tube((x, y0, 0.03), (x, y0, out), 0.012, AL, 5)
    top, z = H - 0.7, -0.2
    reveal(P, 0.5, 0, W - 0.5, top, 0.3, S, sill=False)
    P.box((0.28, 0, 0), (0.5, top + 0.22, 0.07), S, BACK)                                           # the surround
    P.box((W - 0.5, 0, 0), (W - 0.28, top + 0.22, 0.07), S, BACK)
    P.box((0.5, top, 0), (W - 0.5, top + 0.22, 0.07), S, BACK)
    P.box((0.2, top + 0.22, 0), (W - 0.2, top + 0.32, 0.17), S, BACK)
    pane(P, 0.5, 0, W - 0.5, top, z)
    P.frame(0.5, 0, W - 0.5, top, 0.06, z - 0.03, z + 0.05, FR, bars=(False, True, True, True), skip=BACK)
    P.box((0.5, 2.18, z - 0.03), (W - 0.5, 2.26, z + 0.06), FR, BACK)
    for s in (-1, 1):
        u, v = sorted((c + s * 0.005, c + s * 0.86))
        P.frame(u, 0.02, v, 2.18, 0.1, z - 0.02, z + 0.035, FR, skip=BACK)
        P.box((u + 0.1, 0.12, z), (v - 0.1, 0.42, z + 0.025), FR, BACK)
        if P.near:
            pull(P, c + s * 0.06, 0.9, 1.4, z + 0.035)
            P.box((u + 0.02, 0.03, z + 0.035), (v - 0.02, 0.26, z + 0.04), AL, BACK)
            hinges(P, c + s * 0.855, 0.02, 2.1, z + 0.04)
        P.box((c + s * 0.86 - (0.03 if s < 0 else 0), 0, z - 0.03), (c + s * 0.86 + (0.03 if s > 0 else 0), 2.18, z + 0.05), FR, BACK)
    if P.near:
        threshold(P, 0.5, W - 0.5, z - 0.05, 0.04)
        for x in (0.39, W - 0.39):                                                                # lanterns
            P.box((x - 0.04, 1.8, 0.07), (x + 0.04, 2.05, 0.09), M, BACK)
            P.lathe([(0.0, 1.76), (0.05, 1.78), (0.065, 1.96), (0.0, 2.06)], 'Emissive', 6, c=(x, 0.17))
            P.box((x - 0.07, 1.96, 0.1), (x + 0.07, 1.985, 0.24), M)
    return P, e


# ------------------------------------------------------------------ on the sidewalk, against the wall
def free(replaces, near, sx, sy, sz, **kw):
    return dict(kind='free', replaces=replaces, nearTris=near, sx=sx, sy=sy, sz=sz, scale='uniform', **kw)


def leaves(P, c, y, r, h, n, seed):
    """A clipped or loose shrub: near, tufts of blade clusters round a core; mid the core alone."""
    P.lathe([(r * 0.7, y), (r, y + h * 0.35), (r * 0.8, y + h * 0.75), (r * 0.25, y + h)], 'Planting', 6, c=c, caps=(False, True))
    if P.near:
        for i in range(n):
            a = i * 2.399 + seed
            t = ((i * 7 + seed) % n) / n
            rr, yy = r * (0.95 - 0.35 * t), y + h * (0.15 + 0.8 * t)
            u = (math.cos(a), math.sin(a))
            p = (c[0] + u[0] * rr * 0.8, yy, c[1] + u[1] * rr * 0.8)
            q = (c[0] + u[0] * (rr + 0.09), yy + 0.1, c[1] + u[1] * (rr + 0.09))
            w = 0.05
            P.plate([(p[0] - u[1] * w * 0.4, p[1], p[2] + u[0] * w * 0.4), (p[0] + u[1] * w * 0.4, p[1], p[2] - u[0] * w * 0.4),
                     (q[0] + u[1] * w, q[1] - 0.02, q[2] - u[0] * w), (q[0], q[1] + 0.06, q[2]), (q[0] - u[1] * w, q[1] - 0.02, q[2] + u[0] * w)], 'Planting', (u[0], 0.6, u[1]))
    return P


def planter_box(lod):
    """A square planter 0.6 across with a clipped shrub, 1.15 tall: by a door or a shop front."""
    e = free('new', 700, 0.6, 1.15, 0.6, solids=[-0.3, 0.3, -0.3, 0.3, 1.1])
    P = Parts(lod)
    if lod == 'far':
        P.box((-0.28, 0, -0.28), (0.28, 0.5, 0.28), FR, ('y-', 'z-'))
        P.box((-0.24, 0.5, -0.24), (0.24, 1.08, 0.24), 'Planting', ('y-', 'z-'))
        return P, e
    s = 0.3
    P.loft([[(x * (s - 0.03), 0.03, zz * (s - 0.03)) for x, zz in ((-1, -1), (1, -1), (1, 1), (-1, 1))],
            [(x * s, 0.5, zz * s) for x, zz in ((-1, -1), (1, -1), (1, 1), (-1, 1))]], FR, caps=(False, False))
    P.box((-s - 0.015, 0.47, -s - 0.015), (s + 0.015, 0.53, s + 0.015), FR, ('y-',))
    if P.near:
        for x in (-0.2, 0.2):
            for zz in (-0.2, 0.2):
                P.box((x - 0.03, 0, zz - 0.03), (x + 0.03, 0.04, zz + 0.03), M)
        P.frame(-0.2, 0.12, 0.2, 0.42, 0.02, 0.287, 0.302, FR, skip=BACK)
    else:
        P.box((-0.24, 0, -0.24), (0.24, 0.03, 0.24), M, ('y-', 'y+'))
    leaves(P, (0.0, 0.0), 0.52, 0.27, 0.6, 26, 3)
    return P, e


def cafe_set(lod):
    """A small round table and two bentwood-and-metal chairs in a row along the wall, 1.7 wide and 0.6 deep."""
    e = free('new', 1500, 1.7, 0.9, 0.6, solids=[-0.85, 0.85, -0.3, 0.3, 0.8])
    P = Parts(lod)
    if lod == 'far':
        P.box((-0.28, 0.68, -0.28), (0.28, 0.75, 0.28), 'Aluminium', ('y-', 'z-'))
        for x in (-0.62, 0.62):
            P.box((x - 0.2, 0, -0.18), (x + 0.2, 0.46, 0.18), T, ('y-', 'z-'))
        return P, e
    P.lathe([(0.3, 0.72), (0.3, 0.745), (0.0, 0.747)], 'Aluminium', 8, caps=(True, False))
    P.tube((0, 0.03, 0), (0, 0.72, 0), 0.025, M, 5, caps=(False, False))
    P.lathe([(0.21, 0.0), (0.2, 0.03), (0.03, 0.05)], M, 7, caps=(False, False))
    for q in (-1, 1):
        x = q * 0.62
        P.box((x - 0.2, 0.44, -0.2), (x + 0.2, 0.465, 0.2), T)
        r = 0.011 if P.near else 0.016
        for lx, lz in ((-0.17, -0.17), (0.17, -0.17), (0.17, 0.17), (-0.17, 0.17)):
            P.tube((x + lx * 1.12, 0, lz * 1.12), (x + lx, 0.44, lz), r, M, 4, caps=(False, False))
        xb = x + q * 0.19                                                                         # the back, away from the table
        if P.near:
            P.sweep([(xb, 0.44, -0.17), (xb + q * 0.05, 0.75, -0.17), (xb + q * 0.06, 0.86, -0.1), (xb + q * 0.06, 0.88, 0.0), (xb + q * 0.06, 0.86, 0.1), (xb + q * 0.05, 0.75, 0.17),
                     (xb, 0.44, 0.17)], 0.012, M, 5)
            for y in (0.58, 0.68, 0.78):
                d = 0.05 * (y - 0.44) / 0.31
                P.box((xb + q * d - 0.008, y - 0.022, -0.165), (xb + q * d + 0.008, y + 0.022, 0.165), T)
        else:
            P.box((xb + q * 0.02 - 0.012, 0.56, -0.18), (xb + q * 0.02 + 0.012, 0.86, 0.18), T)
    if P.near:
        for x, zz in ((-0.1, 0.08), (0.12, -0.06)):                                                  # cups
            P.lathe([(0.022, 0.747), (0.035, 0.8), (0.032, 0.8)], S, 6, c=(x, zz), caps=(False, False))
    return P, e


def a_board(lod):
    """A folding sidewalk board 0.6 x 0.95, its faces for the engine to paint."""
    e = free('new', 250, 0.6, 0.95, 0.55, solids=[-0.3, 0.3, -0.27, 0.27, 0.95])
    P = Parts(lod)
    if lod == 'far':
        P.face([(-0.3, 0, 0.27), (0.3, 0, 0.27), (0.3, 0.95, 0.05), (-0.3, 0.95, 0.05)], T, (0, 0.2, 1))
        P.face([(-0.3, 0, -0.27), (0.3, 0, -0.27), (0.3, 0.95, -0.05), (-0.3, 0.95, -0.05)], T, (0, 0.2, -1))
        return P, e
    for q in (-1, 1):
        f = lambda x, y, d=0.0: (x, y, q * (0.27 - 0.25 * y / 0.95 + d))
        P.loft([[f(-0.3, 0), f(0.3, 0), f(0.3, 0.95), f(-0.3, 0.95)], [f(-0.3, 0, 0.025), f(0.3, 0, 0.025), f(0.3, 0.95, 0.025), f(-0.3, 0.95, 0.025)]], T)
        P.face([f(-0.25, 0.16, 0.028), f(0.25, 0.16, 0.028), f(0.25, 0.89, 0.028), f(-0.25, 0.89, 0.028)], M, (0, 0, q))
        if P.near:
            for j in range(6):                                                                    # chalk lines, no words
                y, w = 0.28 + 0.095 * j, 0.1 + 0.09 * ((j * 5 + (q > 0)) % 3) / 2
                P.face([f(-w, y, 0.03), f(w, y, 0.03), f(w, y + 0.02, 0.03), f(-w, y + 0.02, 0.03)], S, (0, 0, q))
    return P, e


PIECES = [
    ('shop-timber', shop_timber, (420, 0)),
    ('shop-timber-door', shop_timber_door, (560, 0)),
    ('shop-deco', shop_deco, (420, 0)),
    ('shop-deco-door', shop_deco_door, (560, 0)),
    ('shop-steel', shop_steel, (220, 0)),
    ('shop-steel-door', shop_steel_door, (320, 0)),
    ('shop-cafe', shop_cafe, (520, 0)),
    ('shop-grocer', shop_grocer, (700, 0)),
    ('shop-arch', shop_arch, (520, 0)),
    ('office-arch-door', office_arch_door, (620, 0)),
    ('entrance-deco', entrance_deco, (520, 36)),
    ('entrance-portico', entrance_portico, (700, 60)),
    ('entrance-canopy', entrance_canopy, (420, 40)),
    ('planter-box', planter_box, (90, 16)),
    ('cafe-set', cafe_set, (260, 24)),
    ('a-board', a_board, (40, 4)),
]
