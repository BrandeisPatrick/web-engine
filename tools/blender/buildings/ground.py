"""Family 6, the ground floors of street walls without a shop, and what gives the walls over them depth. An office, a
block of flats or a warehouse meets the sidewalk as something built to be walked past: a rusticated or a brick base with
barred windows, a glazed lobby, a planted front, a loft's steel sash, a service bay, a side door. Same frame, contract and
stretch rule as frontage.py's BAY modules (nominal 3.2 x 3.7, the head 0.6 under the bay's top), so any bay stands beside
any other. Which building wears which: src/world/KitMix.js `base`.

  base-stone      channelled stone courses, a window under a flat arch with a keystone, its sill on brackets, a grille
  base-brick      banded brick piers, a window with a stone sill and head, a barred basement light in the plinth
  base-lobby      today: full-height glass between slim fins on a granite kerb, a metal soffit with a lit slot
  base-planter    today's flats: a raised bed of shrubs under a wide window, a slatted timber screen beside it
  base-service    a long wall's plant: tall louvres, a pair of steel doors, a conduit, a box, a bollard each side
  base-loft       a warehouse's steel sash over a brick riser, a concrete lintel, corner guards on the piers
  side-door       a way in on a side wall: a glazed door with a side light under a thin canopy, a lamp, a bell panel
  brick-pier      one storey of a brick pier with a sunk panel (stretch y); brick-pier-foot, brick-pier-cap its stone ends
  brick-band      a run: two rows of headers laid proud over a dogtooth course
  spandrel-metal  a ribbed metal panel between the windows of two floors
"""
import dims as D
from frontage import AL, FR, H0, HEAD, SY, W0, bead, bolts, door, ex, hinges, lever, pull, threshold
from kit import Parts, pane, reveal

BACK = ('z-',)
B, C, G, M, S, T = 'BrickTrim', 'Concrete', 'Planting', 'DarkMetal', 'Stone', 'Timber'
X0, X1 = 0.3, W0 - 0.3
USE = 'detailWall row 0 where a street wall has no shop'


def grille(P, x0, y0, x1, y1, z, belly=0.0):
    """Window bars: flat rails, square uprights with a collar and a spear at near, a card's worth of bars at mid."""
    n = max(3, round((x1 - x0) / (0.13 if P.near else 0.24)))
    r = 0.009 if P.near else 0.016
    for y in (y0 + 0.12, y1 - 0.16):
        P.box((x0, y - 0.012, z - 0.012), (x1, y + 0.012, z + 0.012), M, bev=0)
    for i in range(n + 1):
        x = x0 + (x1 - x0) * i / n
        P.box((x - r, y0, z - r), (x + r, y1, z + r), M, bev=0)
        if P.near:
            P.loft([[(x - 0.02, y1, z), (x, y1, z + 0.012), (x + 0.02, y1, z), (x, y1, z - 0.012)], [(x - 0.002, y1 + 0.07, z), (x, y1 + 0.07, z + 0.002), (x + 0.002, y1 + 0.07, z), (x, y1 + 0.07, z - 0.002)]], M, caps=(False, True))
            if i % 2:
                P.box((x - 0.022, (y0 + y1) / 2 - 0.03, z - 0.018), (x + 0.022, (y0 + y1) / 2 + 0.03, z + 0.018), M, bev=0.006)


def sash(P, x0, y0, x1, y1, z, mat, w=0.06, rail=0.5, lights=1):
    """A pair of sliding sashes in an opening: the frame, the lower sash 4 cm behind the upper, glazing bars."""
    m = y0 + (y1 - y0) * rail
    P.frame(x0, y0, x1, y1, w, z - 0.02, z + 0.05, mat, skip=BACK)
    P.box((x0 + w, m - 0.03, z - 0.02), (x1 - w, m + 0.03, z + 0.035), mat, BACK)
    pane(P, x0 + w, y0 + w, x1 - w, m, z - 0.012)
    pane(P, x0 + w, m, x1 - w, y1 - w, z)
    for i in range(1, lights):
        x = x0 + (x1 - x0) * i / lights
        P.box((x - 0.014, m, z), (x + 0.014, y1 - w, z + 0.025), mat, BACK, bev=0)
        P.box((x - 0.014, y0 + w, z - 0.012), (x + 0.014, m, z + 0.013), mat, BACK, bev=0)
    if P.near:
        bead(P, x0 + w, m + 0.03, x1 - w, y1 - w, z + 0.001, mat=mat)
        bead(P, x0 + w, y0 + w, x1 - w, m - 0.03, z - 0.011, mat=mat)


def base_stone(lod):
    """A bay of channelled stone: a plinth, five deep-jointed courses, a sash window under a flat arch with a keystone, its
    sill on two brackets, a grille over the lower sash, a moulded band along the top."""
    x0, x1, y0, y1, r = 0.72, W0 - 0.72, 1.05, 2.95, 0.3
    e = ex('bay', USE, 3400, sx=(0.6, 0.6), Wr=(2.3, 4.6), opening=(x0, y0, x1, y1))
    if lod == 'far':
        return None, e
    P = Parts(lod)
    W, o, top = W0, 0.075, H0 - 0.3
    P.box((0, 0, 0), (W, 0.5, o + 0.05), S, BACK + ('x-', 'x+'))
    P.ext_x([(0, 0.5), (o + 0.05, 0.5), (o, 0.56), (0, 0.56)], 0, W, S, caps=(False, False))
    ys = [0.56, y0, 1.525, 2.0, 2.475, y1, top]
    if P.near:                                                                                     # courses with open joints, each a chamfered block
        for j, (a, b) in enumerate(zip(ys, ys[1:])):
            if j == 0:
                cuts = [0, W * 0.32, W * 0.68, W]
            elif j == 5:
                continue
            else:
                cuts = None
            for u, v in (zip(cuts, cuts[1:]) if cuts else ((0, x0 - 0.13), (x1 + 0.13, W))):
                P.box((u + (0.006 if u else 0), a + 0.007, 0), (v - (0.006 if v < W else 0), b - 0.007, o), S, BACK, bev=0.016)
        P.face([(0, y1, 0.03), (W, y1, 0.03), (W, top, 0.03), (0, top, 0.03)], S, (0, 0, 1))
        n, c, h = 7, W / 2, top - y1                                                               # a flat arch: voussoirs splayed off the centre
        for i in range(n):
            u, v = x0 - 0.13 + (x1 - x0 + 0.26) * i / n, x0 - 0.13 + (x1 - x0 + 0.26) * (i + 1) / n
            k = 0.24
            q = lambda x: x + (x - c) * k
            key = i == n // 2
            P.loft([[(u + 0.005, y1 - (0.05 if key else 0), 0), (v - 0.005, y1 - (0.05 if key else 0), 0), (q(v) - 0.005, top - 0.006, 0), (q(u) + 0.005, top - 0.006, 0)],
                    [(u + 0.015, y1 - (0.04 if key else -0.01), o + (0.07 if key else 0)), (v - 0.015, y1 - (0.04 if key else -0.01), o + (0.07 if key else 0)), (q(v) - 0.015, top - 0.016, o + (0.07 if key else 0)), (q(u) + 0.015, top - 0.016, o + (0.07 if key else 0))]], S, caps=(False, True))
        a, b = c - (c - x0 + 0.13) * 1.24, c + (x1 + 0.13 - c) * 1.24
        P.box((0, y1 + 0.007, 0), (max(0.02, a - 0.006), top - 0.007, o), S, BACK, bev=0.008)
        P.box((min(W - 0.02, b + 0.006), y1 + 0.007, 0), (W, top - 0.007, o), S, BACK, bev=0.008)
    else:
        P.box((0, 0.56, 0), (W, y0, o), S, BACK + ('x-', 'x+', 'y-'))
        for u, v in ((0, x0 - 0.13), (x1 + 0.13, W)):
            for a, b in zip(ys[1:5], ys[2:6]):
                P.box((u, a + 0.02, 0), (v, b - 0.02, o), S, BACK + ('x-' if u == 0 else 'x+',))
        P.box((0, y1, 0), (W, top, o), S, BACK + ('x-', 'x+'))
        P.ext_z([(W / 2 - 0.13, y1 - 0.05), (W / 2 + 0.13, y1 - 0.05), (W / 2 + 0.2, top - 0.02), (W / 2 - 0.2, top - 0.02)], o, o + 0.07, S, caps=(False, True))
    P.ext_x([(0, top), (o + 0.02, top), (o + 0.05, top + 0.07), (o + 0.05, top + 0.13), (o + 0.13, top + 0.2), (o + 0.13, top + 0.26), (0, H0)], 0, W, S, caps=(False, False))
    P.frame(x0 - 0.13, y0, x1 + 0.13, y1 + (0 if P.near else 0.1), 0.13, 0, o + 0.03, S, bars=(False, False, True, True), skip=BACK)     # architrave
    reveal(P, x0, y0, x1, y1, r, S, sill=False)
    P.box((x0 - 0.2, y0 - 0.12, -0.05), (x1 + 0.2, y0, o + 0.13), S, BACK)
    for x in (x0 - 0.02, x1 + 0.02):
        P.ext_x([(o, y0 - 0.12), (o + 0.1, y0 - 0.12), (o + 0.08, y0 - 0.2), (o + 0.03, y0 - 0.32), (o, y0 - 0.34)], x - 0.06, x + 0.06, S)
    sash(P, x0, y0, x1, y1, -0.2, T, lights=2)
    grille(P, x0 + 0.03, y0 + 0.02, x1 - 0.03, y0 + 1.0, -0.02)
    return P, e


def base_brick(lod):
    """A bay of banded brick: a stone plinth with a barred basement light in a well, piers with every sixth course set back,
    a window with a stone sill and a splayed stone head, a row of soldiers along the top."""
    x0, x1, y0, y1, r = 0.66, W0 - 0.66, 1.12, 2.95, 0.3
    e = ex('bay', USE, 3400, sx=(0.55, 0.55), Wr=(2.2, 4.6), opening=(x0, y0, x1, y1))
    if lod == 'far':
        return None, e
    P = Parts(lod)
    W, o, top = W0, 0.06, H0 - 0.28
    bx0, bx1, by0, by1 = x0 + 0.2, x1 - 0.2, 0.14, 0.52                                            # the basement light, in the plinth's thickness
    z = o + 0.06
    P.box((0, 0, 0), (bx0, 0.66, z), S, BACK + ('x-',)); P.box((bx1, 0, 0), (W, 0.66, z), S, BACK + ('x+',))
    P.box((bx0, by1, 0), (bx1, 0.66, z), S, BACK + ('x-', 'x+')); P.box((bx0, 0, 0), (bx1, by0, z), S, BACK + ('x-', 'x+'))
    P.face([(bx0, by0, 0.012), (bx1, by0, 0.012), (bx1, by1, 0.012), (bx0, by1, 0.012)], M, (0, 0, 1))
    n = 9 if P.near else 4
    for i in range(1, n):
        x = bx0 + (bx1 - bx0) * i / n
        P.tube((x, by0, z - 0.03), (x, by1, z - 0.03), 0.008 if P.near else 0.014, M, 4, caps=(False, False))
    P.ext_x([(0, 0.66), (z, 0.66), (o, 0.74), (0, 0.74)], 0, W, S, caps=(False, False))
    for u, v, sk in ((0, x0, ('x-',)), (x1, W, ('x+',))):                                          # piers: bands proud, a course set back between
        bands = 6 if P.near else 3
        P.face([(u, 0.74, 0.02), (v, 0.74, 0.02), (v, top, 0.02), (u, top, 0.02)], B, (0, 0, 1))
        for j in range(bands):
            a, b = 0.74 + (top - 0.74) * j / bands, 0.74 + (top - 0.74) * (j + 1) / bands
            P.box((u, a + (0.028 if j else 0), 0), (v, b - (0.0 if P.near else 0.03), o), B, BACK + sk, bev=0.006 if P.near else 0)
    P.box((x0, 0.74, 0), (x1, y0 - 0.12, o * 0.6), B, BACK + ('x-', 'x+', 'y-'))
    if P.near:                                                                                     # a sunk panel under the sill
        P.frame(x0 + 0.12, 0.8, x1 - 0.12, y0 - 0.16, 0.05, o * 0.6, o * 0.6 + 0.022, B, skip=BACK, bars=(True, True, True, True))
    reveal(P, x0, y0, x1, y1, r, B, sill=False)
    P.box((x0 - 0.12, y0 - 0.12, -0.06), (x1 + 0.12, y0, o + 0.08), S, BACK)
    c, h = W / 2, 0.3                                                                              # the head: a splayed lintel with a keystone
    P.ext_z([(x0 - 0.02, y1), (x1 + 0.02, y1), (x1 + 0.13, y1 + h), (x0 - 0.13, y1 + h)], 0, o + 0.03, S, caps=(False, True))
    P.ext_z([(c - 0.09, y1 - 0.04), (c + 0.09, y1 - 0.04), (c + 0.14, y1 + h + 0.04), (c - 0.14, y1 + h + 0.04)], 0.02, o + 0.08, S, caps=(False, True))
    k = 26 if P.near else 0                                                                        # soldiers along the top
    P.box((0, top, 0), (W, top + 0.22, 0.035 if k else o), B, BACK + ('x-', 'x+'))
    for i in range(k):
        x = W * i / k
        P.box((x + 0.005, top + 0.008, 0.035), (x + W / k - 0.005, top + 0.212, o + 0.02), B, BACK, bev=0.004)
    P.ext_x([(0, top + 0.22), (o + 0.07, top + 0.22), (o + 0.09, top + 0.26), (0, H0)], 0, W, S, caps=(False, False))
    sash(P, x0, y0, x1, y1, -0.2, T, lights=3)
    return P, e


def base_lobby(lod):
    """A glazed bay of a lobby: a granite kerb, two tall lights and a low rail between slim fins that stand out from the
    glass, a metal soffit panel over it with a lit slot, a stone pier each side."""
    e = ex('bay', USE, 1500, sx=(0.35, 0.35), Wr=(1.9, 6.0), opening=(X0, 0.18, X1, HEAD + 0.1))
    if lod == 'far':
        return None, e
    P = Parts(lod)
    z, top = -0.2, HEAD + 0.1
    for u, v in ((0, X0), (X1, W0)):
        P.box((u, 0, 0), (v, H0, 0.05), S, BACK)
        if P.near:                                                                                 # open joints between the slabs
            for y in (0.95, 1.9, 2.85):
                P.box((u, y - 0.006, 0.046), (v, y + 0.006, 0.052), M, BACK, bev=0)
    P.box((X0, 0, z - 0.1), (X1, 0.18, 0.05), S, BACK)
    reveal(P, X0, 0.18, X1, top, 0.3, AL, sill=False)
    c = W0 / 2
    pane(P, X0, 0.18, X1, top, z)
    P.frame(X0, 0.18, X1, top, 0.05, z - 0.03, z + 0.05, FR, skip=BACK)
    P.box((X0 + 0.05, 1.05, z - 0.02), (X1 - 0.05, 1.1, z + 0.045), FR, BACK)
    P.box((X0 + 0.05, 2.55, z - 0.02), (X1 - 0.05, 2.6, z + 0.045), FR, BACK)
    for x in (X0 + (X1 - X0) / 3, X0 + 2 * (X1 - X0) / 3):                                          # fins, proud of the glass
        P.box((x - 0.02, 0.2, z), (x + 0.02, top, -0.02), AL, BACK)
    if P.near:
        for a, b in ((0.23, 1.05), (1.1, 2.55), (2.6, top - 0.05)):
            bead(P, X0 + 0.05, a, X1 - 0.05, b, z + 0.002, mat=FR)
        P.box((X0 + 0.02, 0.18, z + 0.05), (X1 - 0.02, 0.2, 0.0), AL, BACK, bev=0.004)
    P.box((X0, top, 0), (X1, H0, 0.09), FR, BACK)                                                  # the soffit panel, its joints and slot
    P.box((X0, top + 0.05, 0.09), (X1, top + 0.085, 0.1), 'Emissive', BACK, bev=0)
    if P.near:
        P.box((c - 0.004, top + 0.1, 0.09), (c + 0.004, H0, 0.092), M, BACK, bev=0)
        P.box((X0, H0 - 0.05, 0.09), (X1, H0, 0.13), AL, BACK)
    return P, e


def shrubs(P, x0, x1, y, z0, z1, h, seed=1):
    """A clipped row of shrubs: lumpy mounds, each its own height."""
    n = max(2, round((x1 - x0) / (0.36 if P.near else 0.8)))
    for i in range(n):
        a, b = x0 + (x1 - x0) * i / n, x0 + (x1 - x0) * (i + 1) / n
        q = ((i * 37 + seed * 11) % 7) / 7
        t, c, d, zc = h * (0.72 + 0.4 * q), (a + b) / 2, (b - a) * 0.62, (z0 + z1) / 2
        ring = lambda s, yy, tw: [(c + d * s * u, yy + (0.03 * ((j * 5 + i) % 3 - 1) if P.near else 0), zc + (z1 - z0) * 0.56 * s * v) for j, (u, v) in enumerate(((1, tw), (0.62, 0.8), (-tw, 1), (-0.8, 0.6), (-1, -tw), (-0.6, -0.8), (tw, -1), (0.8, -0.62)))]
        P.loft([ring(0.72, y, 0.1), ring(1.0, y + t * 0.42, -0.1), ring(0.82, y + t * 0.78, 0.15), ring(0.3, y + t, 0.0)] if P.near else [ring(0.9, y, 0), ring(0.9, y + t * 0.6, 0), ring(0.35, y + t, 0)], G, caps=(False, True))


def base_planter(lod):
    """A bay of new flats: a raised stone bed of shrubs against the wall, a wide window over it in a deep metal frame, a
    slatted timber screen beside the window up to the floor line."""
    x0, x1, y0, y1 = 0.35, 2.3, 0.95, HEAD
    e = ex('bay', USE, 2600, sx=(0.3, 1.0), Wr=(2.3, 5.2), opening=(x0, y0, x1, y1), solids=[0.12, W0 - 0.12, 0, 0.42, 0.55])
    if lod == 'far':
        return None, e
    P = Parts(lod)
    P.box((0.12, 0, 0), (W0 - 0.12, 0.5, 0.42), S, BACK + ('y+',))
    P.box((0.09, 0.5, 0), (W0 - 0.09, 0.56, 0.45), S, BACK)
    P.face([(0.15, 0.565, 0.02), (W0 - 0.15, 0.565, 0.02), (W0 - 0.15, 0.565, 0.4), (0.15, 0.565, 0.4)], G, (0, 1, 0))
    shrubs(P, 0.2, W0 - 0.2, 0.54, 0.06, 0.38, 0.42)
    reveal(P, x0, y0, x1, y1, 0.28, FR, sill=False)
    P.frame(x0 - 0.06, y0 - 0.06, x1 + 0.06, y1 + 0.06, 0.06, 0, 0.1, FR, skip=BACK)                    # the deep frame
    z = -0.16
    pane(P, x0, y0, x1, y1, z)
    P.frame(x0, y0, x1, y1, 0.055, z - 0.03, z + 0.04, FR, skip=BACK)
    x = x0 + (x1 - x0) * 0.62
    P.box((x - 0.03, y0 + 0.05, z - 0.02), (x + 0.03, y1 - 0.05, z + 0.045), FR, BACK)
    P.box((x + 0.03, y0 + 0.62, z - 0.02), (x1 - 0.05, y0 + 0.67, z + 0.045), FR, BACK)
    if P.near:
        bead(P, x0 + 0.055, y0 + 0.055, x - 0.03, y1 - 0.055, z + 0.002, mat=FR)
        bead(P, x + 0.03, y0 + 0.67, x1 - 0.055, y1 - 0.055, z + 0.002, mat=FR)
    n = 11 if P.near else 5                                                                        # the screen
    a, b = x1 + 0.14, W0 - 0.08
    P.box((a, 0.56, 0), (b, H0 - 0.12, 0.03), M, BACK, bev=0)
    for i in range(n):
        u = a + (b - a) * (i + 0.5) / n
        w = (b - a) / n * 0.32
        P.box((u - w, 0.56, 0.03), (u + w, H0 - 0.12, 0.1), T, BACK + ('y-',), bev=0.004)
    P.box((0, H0 - 0.12, 0), (W0, H0, 0.12), FR, BACK + ('x-', 'x+'))                                # a metal edge at the floor line
    return P, e


def base_service(lod):
    """A service bay: a tall bank of louvres in a frame, a pair of steel doors, a conduit up to a box, a bollard each side."""
    e = ex('bay', 'blank wall of detailWall row 0', 2400, sx=(1.7, 0.2), Wr=(2.7, 5.2), solids=[0.02, 0.2, 0.16, 0.34, 1.0, 1.72, 1.9, 0.16, 0.34, 1.0])
    if lod == 'far':
        return None, e
    P = Parts(lod)
    a, b = 0.3, 1.6                                                                               # the doors, fixed at the left
    P.frame(a - 0.07, 0, b + 0.07, 2.32, 0.07, 0, 0.05, FR, bars=(False, True, True, True), skip=BACK)
    for u, v, s in ((a, (a + b) / 2 - 0.004, 1), ((a + b) / 2 + 0.004, b, -1)):
        P.box((u, 0.03, 0), (v, 2.25, 0.025), FR, BACK)
        if P.near:
            P.box((u + 0.05, 0.08, 0.025), (v - 0.05, 0.38, 0.03), AL, BACK, bev=0)                  # kick plate
            hinges(P, u if s > 0 else v, 0.03, 2.2, 0.03)
            P.box((u + 0.1, 1.5, 0.025), (v - 0.1, 1.95, 0.034), M, BACK, bev=0)                     # a louvred light
            for k in range(6):
                y = 1.53 + 0.068 * k
                P.box((u + 0.11, y, 0.034), (v - 0.11, y + 0.03, 0.048), FR, BACK, bev=0)
    if P.near:
        lever(P, (a + b) / 2 - 0.07, 1.02, 0.025)
        threshold(P, a - 0.07, b + 0.07, 0.0, 0.09)
    P.box((a - 0.15, 2.42, 0), (b + 0.15, 2.47, 0.4), M, BACK)                                       # hood, a lamp under it
    P.box(((a + b) / 2 - 0.12, 2.37, 0.1), ((a + b) / 2 + 0.12, 2.42, 0.24), 'Emissive', ('y+',), bev=0)
    x0, x1, y0, y1 = 1.98, W0 - 0.22, 0.5, 3.05                                                    # louvres
    P.box((x0, y0, 0), (x1, y1, 0.012), M, BACK, bev=0)
    P.frame(x0 - 0.06, y0 - 0.06, x1 + 0.06, y1 + 0.06, 0.06, 0, 0.09, FR, skip=BACK)
    if P.near:
        n = 24
        for k in range(n):
            y = y0 + (y1 - y0) * k / n
            P.loft([[(x0, y, 0.075), (x1, y, 0.075)], [(x0, y + 0.085, 0.02), (x1, y + 0.085, 0.02)]], FR, caps=(False, False))
        bolts(P, [(x0 - 0.03, y) for y in (0.55, 1.4, 2.2, 3.0)] + [(x1 + 0.03, y) for y in (0.55, 1.4, 2.2, 3.0)], 0.09)
    else:
        P.face([(x0, y0, 0.06), (x1, y0, 0.06), (x1, y1, 0.06), (x0, y1, 0.06)], FR, (0, 0, 1), uv='Grille')
    P.box((1.7, 1.25, 0), (1.88, 1.62, 0.12), FR, BACK)                                              # a box on its conduit
    P.tube((1.79, 1.62, 0.05), (1.79, H0, 0.05), 0.014 if P.near else 0.018, M, 4, caps=(False, False))
    if P.near:
        for y in (2.0, 2.8, 3.5):
            P.box((1.755, y, 0), (1.825, y + 0.03, 0.068), AL, BACK, bev=0)
    for x in (0.11, 1.81):                                                                          # bollards
        P.tube((x, 0, 0.25), (x, 0.95, 0.25), 0.075, 'Concrete', 8 if P.near else 6, caps=(False, True))
        if P.near:
            P.tube((x, 0.7, 0.25), (x, 0.8, 0.25), 0.079, AL, 8, caps=(False, False))
    return P, e


def base_loft(lod):
    """A warehouse bay: steel sash in small lights over a brick riser with a sloped sill, a concrete lintel, a row of
    headers, iron corner guards on the piers."""
    x0, x1, y0, y1, z = 0.42, W0 - 0.42, 0.95, HEAD, -0.2
    e = ex('bay', USE, 2600, sx=(0.4, 0.4), Wr=(2.2, 5.6), opening=(x0, y0, x1, y1))
    if lod == 'far':
        return None, e
    P = Parts(lod)
    reveal(P, x0, y0, x1, y1, 0.3, B, sill=False)
    for u, v, q in ((0.0, x0, 1), (x1, W0, -1)):
        P.box((u, 0, 0), (v, H0, 0.05), B, BACK + ('x-' if q > 0 else 'x+', 'y+'))
        g = x0 if q > 0 else x1
        P.box((min(g, g - q * 0.09), 0, 0.05), (max(g, g - q * 0.09), 1.2, 0.062), M, BACK, bev=0)        # corner guard
        P.box((min(g, g + q * 0.012), 0, -0.1), (max(g, g + q * 0.012), 1.2, 0.062), M, BACK, bev=0)
    P.box((x0, 0, 0), (x1, y0 - 0.1, 0.03), B, BACK + ('x-', 'x+'))
    P.ext_x([(-0.1, y0), (-0.1, y0 - 0.1), (0.11, y0 - 0.1), (0.11, y0 - 0.05)], x0 - 0.06, x1 + 0.06, C)
    P.box((x0 - 0.2, y1, 0), (x1 + 0.2, y1 + 0.3, 0.07), C, BACK)
    n = 24 if P.near else 0
    for i in range(n):
        u = x0 - 0.2 + (x1 - x0 + 0.4) * i / n
        P.box((u + 0.006, y1 + 0.33, 0.0), (u + (x1 - x0 + 0.4) / n - 0.006, y1 + 0.44, 0.075), B, BACK, bev=0.004)
    pane(P, x0, y0, x1, y1, z)
    P.frame(x0, y0, x1, y1, 0.045, z - 0.03, z + 0.035, M, skip=BACK)
    nx, ny, w = (6, 5, 0.013) if P.near else (3, 3, 0.024)
    for i in range(1, nx):
        x = x0 + (x1 - x0) * i / nx
        P.box((x - w, y0, z - 0.01), (x + w, y1, z + 0.025), M, BACK, bev=0)
    for j in range(1, ny):
        y = y0 + (y1 - y0) * j / ny
        P.box((x0, y - w, z - 0.01), (x1, y + w, z + 0.025), M, BACK, bev=0)
    if P.near:                                                                                    # the pivoting lights' own frame, open a hand
        a, b, c, d = x0 + (x1 - x0) / 3, x1 - (x1 - x0) / 3, y0 + (y1 - y0) * 0.4, y0 + (y1 - y0) * 0.8
        P.frame(a, c, b, d, 0.03, z + 0.025, z + 0.06, M, skip=BACK)
        P.box(((a + b) / 2 - 0.05, c + 0.02, z + 0.06), ((a + b) / 2 + 0.05, c + 0.05, z + 0.09), AL)
    return P, e


def side_door(lod):
    """A second way in: a glazed door and a side light in a dark frame under a thin canopy on two rods, a lamp, a bell
    panel, a mat, the number over the door."""
    W, H = 2.4, H0
    x0, x1, top, z = 0.42, 1.98, 2.62, -0.24
    e = ex('bay', "a side wall's way in", 2200, W=W, sx=(1.5, 0.45), Wr=(2.1, 5.2), sy=[2.75, 0.1], opening=(x0, 0, x1, top))
    if lod == 'far':
        return None, e
    P = Parts(lod)
    P.frame(x0 - 0.14, 0, x1 + 0.14, top + 0.14, 0.14, 0, 0.06, S, bars=(False, True, True, True), skip=BACK)
    reveal(P, x0, 0, x1, top, 0.3, S, sill=False)
    dx = x0 + 0.07
    door(P, dx, 0.02, z, w=0.92, h=2.12, mat=FR, glass=0.82, hinge='l')
    P.box((dx + 0.98, 0, z - 0.05), (dx + 1.03, top, z + 0.05), FR, BACK)
    P.box((dx + 1.03, 0.0, z - 0.04), (x1, 0.3, z + 0.04), FR, BACK)
    pane(P, dx + 1.03, 0.3, x1, top, z)
    pane(P, x0, 2.2, dx + 0.98, top, z)
    P.box((x0, top - 0.05, z - 0.04), (x1, top, z + 0.05), FR, BACK)
    P.box((x0 - 0.2, 2.78, 0), (x1 + 0.2, 2.84, 1.0), M, BACK)                                       # canopy
    P.box((x0 - 0.2, 2.74, 0.96), (x1 + 0.2, 2.86, 1.0), AL, bev=0)
    for x in (x0 - 0.08, x1 + 0.08):
        P.tube((x, 3.45, 0.02), (x, 2.84, 0.86), 0.009 if P.near else 0.016, M, 4, caps=(False, False))
        if P.near:
            P.box((x - 0.04, 3.38, 0), (x + 0.04, 3.52, 0.02), M, BACK, bev=0)
    P.box((x1 + 0.2, 1.95, 0), (x1 + 0.32, 2.3, 0.1), M, BACK)                                       # lamp
    P.box((x1 + 0.215, 1.98, 0.1), (x1 + 0.305, 2.27, 0.115), 'Emissive', BACK, bev=0)
    P.box((x1 + 0.2, 1.2, 0), (x1 + 0.32, 1.5, 0.03), AL, BACK, bev=0)                                # bell panel
    if P.near:
        for k in range(5):
            P.box((x1 + 0.215, 1.23 + k * 0.05, 0.03), (x1 + 0.27, 1.255 + k * 0.05, 0.034), M, BACK, bev=0)
        threshold(P, x0, x1, z - 0.06, 0.02)
        P.box((x0 + 0.05, 0.0, 0.1), (x0 + 1.05, 0.015, 0.62), M, ('y-',), bev=0)
        bead(P, dx + 1.03, 0.3, x1, top - 0.05, z + 0.002, mat=FR)
    return P, e


# ------------------------------------------------------------------ the walls over them
def brick_pier(lod):
    """One storey of a brick pier 0.62 wide, 0.12 proud, a sunk panel up its face with a dentil under its head."""
    W, H, o = 0.62, 3.6, 0.12
    e = dict(kind='wall', replaces="relief() 'piers' boxes (brick)", nearTris=420, W=W, H=H, sx=[0.2, 0.2], Wr=[0.4, 0.9], sy=[0.6, 0.6], Hr=[2.4, 6.0])
    P = Parts(lod)
    if P.far:
        P.box((0, 0, 0), (W, H, o), B, skip=('z-', 'y-', 'y+'))
        return P, e
    a, b, c, d, s = 0.14, W - 0.14, 0.3, H - 0.3, 0.05
    P.box((0, 0, 0), (a, H, o), B, BACK + ('y-', 'y+')); P.box((b, 0, 0), (W, H, o), B, BACK + ('y-', 'y+'))
    P.box((a, 0, 0), (b, c, o), B, BACK + ('x-', 'x+', 'y-')); P.box((a, d, 0), (b, H, o), B, BACK + ('x-', 'x+', 'y+'))
    P.face([(a, c, o - s), (b, c, o - s), (b, d, o - s), (a, d, o - s)], B, (0, 0, 1))
    if P.near:
        n = 4
        for i in range(n):
            x = a + (b - a) * (i + 0.5) / n
            P.box((x - 0.026, d - 0.09, o - s), (x + 0.026, d, o), B, BACK + ('y+',), bev=0.004)
    return P, e


def brick_pier_foot(lod):
    """The stone block a brick pier stands on, 0.72 x 0.4."""
    e = dict(kind='wall', replaces='new', nearTris=120, W=0.72, H=0.4, note='centred: x -0.36 .. 0.36')
    P = Parts(lod)
    if P.far:
        return None, e
    P.box((-0.36, 0, 0), (0.36, 0.28, 0.17), S, BACK)
    P.ext_x([(0, 0.28), (0.17, 0.28), (0.125, 0.4), (0, 0.4)], -0.33, 0.33, S)
    return P, e


def brick_pier_cap(lod):
    """A brick pier's head: three brick courses stepping out under a stone cap, 0.78 x 0.55."""
    e = dict(kind='wall', replaces='new', nearTris=260, W=0.78, H=0.55, note='centred: x -0.39 .. 0.39')
    P = Parts(lod)
    if P.far:
        P.box((-0.35, 0, 0), (0.35, 0.55, 0.2), S, BACK)
        return P, e
    for j in range(3 if P.near else 1):
        w, o = 0.31 + 0.025 * j, 0.13 + 0.028 * j
        P.box((-w, 0.09 * j, 0), (w, 0.09 * (j + 1) if P.near else 0.27, o), B, BACK, bev=0.004)
    P.box((-0.39, 0.27, 0), (0.39, 0.4, 0.23), S, BACK)
    P.ext_x([(0, 0.4), (0.2, 0.4), (0.06, 0.55), (0, 0.55)], -0.36, 0.36, S)
    return P, e


BAND = 0.34


def _band_profile():
    return [(0, 0), (0.05, 0), (0.05, 0.08), (0.03, 0.08), (0.03, 0.2), (0.07, 0.2), (0.07, BAND), (0, BAND)]


def brick_band(lod):
    """A metre of brick band: a row of headers, a dogtooth course in its shadow, two courses laid proud over it."""
    e = dict(kind='run', replaces='ledge() string courses (brick)', nearTris=420, L=1.0, P=0.08, H=BAND, note="the course's bottom")
    P = Parts(lod)
    P.run = True
    if P.far:
        P.face([(0, 0, 0.06), (1, 0, 0.06), (1, BAND, 0.06), (0, BAND, 0.06)], B, (0, 0, 1))
        return P, e
    P.ext_x(_band_profile(), 0, 1, B, caps=(False, False))
    n = 9 if P.near else 0
    for i in range(n):                                                                            # dogtooth: bricks set on the diagonal
        x, r = (i + 0.5) / n, 0.047
        P.ext_y([(x - r, 0.028), (x, 0.028 + r), (x + r, 0.028)], 0.09, 0.195, B, caps=(False, False))
    if P.near:
        for i in range(5):
            P.box((i / 5 + 0.004, 0.268, 0.07), ((i + 1) / 5 - 0.004, BAND - 0.004, 0.08), B, BACK, bev=0.003)
    return P, e


def brick_band_corner(lod):
    """The band's outer corner (what two runs leave)."""
    e = dict(kind='corner', replaces='new', nearTris=60, H=BAND)
    P = Parts(lod)
    if P.far:
        return None, e
    P.box((-0.004, 0, 0), (0.05, 0.08, 0.05), B, ('x-', 'z-'), bev=0)
    P.box((-0.004, 0.08, 0), (0.03, 0.2, 0.03), B, ('x-', 'z-'), bev=0)
    P.box((-0.004, 0.2, 0), (0.07, BAND, 0.07), B, ('x-', 'z-'), bev=0)
    return P, e


def spandrel_metal(lod):
    """A ribbed metal panel under a window, 1.4 x 0.7: a folded edge, upright ribs, two joints."""
    W, H = 1.4, 0.7
    e = dict(kind='panel', replaces='new (under a window: today)', nearTris=560, W=W, H=H, sx=[0.1, 0.1], sy=[0.08, 0.08], Wr=[0.8, 4.0], Hr=[0.5, 1.6])
    P = Parts(lod)
    if P.far:
        P.face([(0, 0, 0.04), (W, 0, 0.04), (W, H, 0.04), (0, H, 0.04)], FR, (0, 0, 1))
        return P, e
    P.box((0, 0, 0), (W, H, 0.02), FR, BACK, bev=0)
    P.frame(0, 0, W, H, 0.045, 0.02, 0.055, FR, skip=BACK)
    n = 13 if P.near else 5
    for i in range(n):
        x = 0.07 + (W - 0.14) * (i + 0.5) / n
        w = (W - 0.14) / n * 0.27
        P.box((x - w, 0.045, 0.02), (x + w, H - 0.045, 0.045), FR, BACK + ('y-', 'y+'), bev=0.004)
    return P, e


PIECES = [
    ('base-stone', base_stone, (420, 0)),
    ('base-brick', base_brick, (460, 0)),
    ('base-lobby', base_lobby, (200, 0)),
    ('base-planter', base_planter, (420, 0)),
    ('base-service', base_service, (240, 0)),
    ('base-loft', base_loft, (240, 0)),
    ('side-door', side_door, (320, 0)),
    ('brick-pier', brick_pier, (60, 12)),
    ('brick-pier-foot', brick_pier_foot, (30, 0)),
    ('brick-pier-cap', brick_pier_cap, (60, 12)),
    ('brick-band', brick_band, (30, 4)),
    ('brick-band-corner', brick_band_corner, (30, 0)),
    ('spandrel-metal', spandrel_metal, (110, 4)),
]
