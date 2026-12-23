"""Family 5, city flavour: a few pieces that make each city read as itself. Same frames as the other families
(bay, window, run, corner, stack: see their modules). Neutral shapes, no brands or lettering.

New York: brownstone stoop, cast-iron shopfront column (the rooftop water tank is roof.py's).
Chicago: terracotta cornice (with its corner), three-part projecting bay (the Chicago window in an oriel).
Miami: deco eyebrow ledge (with a rounded corner), porthole window, breeze-block screen, rounded corner balcony.
Atlanta: brick warehouse loft window, covered porch, modern glass canopy.
"""
import math

from kit import Parts, arc, bars, pane, rail, reveal
from frontage import hinges, lever
import trim
import windows as Wn
import dims as D


# ------------------------------------------------------------------ New York
def ny_stoop(lod):
    """A brownstone stoop: nine 0.18 risers up 1.65 m to the parlour door, 1.8 wide, running 3.0 m out to the
    sidewalk between solid stone balustrades that sweep into newels; the door (1.1 x 2.6, a transom) in a stone
    surround with a hood on brackets. Bay frame, W 2.8."""
    W, rise, run, n = 2.8, 1.65, 3.0, 9
    e = dict(kind='bay', replaces='massing() res doorway (New York row houses)', nearTris=7000, W=W, H=rise + 3.4,
             opening=[0.8, rise, 2.0, rise + 2.95], steps=dict(rise=rise, out=run, risers=n))
    P = Parts(lod)
    x0, x1 = 0.5, 2.3
    if lod == 'far':
        P.face([(x0 - 0.25, 0, run), (x1 + 0.25, 0, run), (x1 + 0.25, rise, 0.3), (x0 - 0.25, rise, 0.3)], 'Stone', (0, 1, 1))
        for x in (x0 - 0.25, x1 + 0.25):
            P.face([(x, 0, 0), (x, 0, run), (x, rise + 0.9, 0.3), (x, rise + 0.9, 0)], 'Stone', (1 if x > 1 else -1, 0, 0))
        return P, e
    for k in range(n):                                                    # treads and risers
        y0, y1 = rise * k / n, rise * (k + 1) / n
        z1 = run - (run - 0.3) * k / n
        z0 = run - (run - 0.3) * (k + 1) / n
        P.face([(x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1)], 'Stone', (0, 0, 1))
        P.face([(x0, y1, z1), (x1, y1, z1), (x1, y1, z0), (x0, y1, z0)], 'Stone', (0, 1, 0))
        if P.near:                                                        # the tread's rounded nosing
            P.ext_x([(z1 - 0.03, y1 - 0.045), (z1 + 0.02, y1 - 0.045), (z1 + 0.035, y1 - 0.03), (z1 + 0.035, y1 - 0.012),
                     (z1 + 0.02, y1), (z1 - 0.03, y1)], x0, x1, 'Stone', caps=(False, False))
    P.face([(x0, rise, 0.3), (x1, rise, 0.3), (x1, rise, 0), (x0, rise, 0)], 'Stone', (0, 1, 0))
    for xa, xb in ((x0 - 0.25, x0), (x1, x1 + 0.25)):                    # balustrade walls with a sloped top
        top = lambda z: 0.95 + rise * (1 - min(1, max(0, (z - 0.3) / (run - 0.3))))
        prof = [(0.0, 0.0), (run - 0.3, 0.0), (run - 0.3, 1.0), (run - 0.6, 1.0), (0.3, top(0.3)), (0.0, top(0.3))]
        P.loft([[(xa, y, z) for z, y in prof], [(xb, y, z) for z, y in prof]], 'Stone')
        if P.near:
            # a moulded cap along the balustrade's top, a plinth course, a sunk panel on its outer face, and a newel
            # turned with a base, a necking and a ball
            path = [(run - 0.3, 1.0), (run - 0.6, 1.0), (0.3, top(0.3)), (0.0, top(0.3))]
            P.loft([[(xa - 0.04, y - 0.02, z), (xb + 0.04, y - 0.02, z), (xb + 0.04, y + 0.06, z), (xa - 0.04, y + 0.06, z)]
                    for z, y in path], 'Stone', caps=(False, True))
            P.box((xa - 0.03, 0, 0.0), (xb + 0.03, 0.2, run - 0.3), 'Stone', skip=('z-', 'y-'))
            xo = xa - 0.002 if xa < x0 else xb + 0.002
            q = -1 if xa < x0 else 1
            for za, zb in ((0.45, 1.25), (1.45, run - 0.45)):
                ya = 0.35
                yb = top(zb) - 0.3
                P.face([(xo, ya, za), (xo, ya, zb), (xo, yb, zb), (xo, top(za) - 0.3, za)], 'Stone', (q, 0, 0))
                P.face([(xo + q * 0.012, ya + 0.03, za + 0.03), (xo + q * 0.012, ya + 0.03, zb - 0.03),
                        (xo + q * 0.012, yb - 0.03, zb - 0.03), (xo + q * 0.012, top(za) - 0.33, za + 0.03)], 'Stone', (q, 0, 0))
            P.lathe([(0.21, 0), (0.21, 0.12), (0.19, 0.16), (0.19, 0.95), (0.23, 1.0), (0.23, 1.08), (0.16, 1.12), (0.12, 1.15),
                     (0.15, 1.22), (0.16, 1.3), (0.12, 1.38), (0.0, 1.41)], 'Stone', 8, c=((xa + xb) / 2, run - 0.15))
        else:
            P.lathe([(0.2, 0), (0.2, 1.05), (0.24, 1.15), (0.0, 1.2)], 'Stone', 8, c=((xa + xb) / 2, run - 0.15))  # newel
    reveal(P, 0.8, rise, 2.0, rise + 2.95, 0.3, 'Stone', sill=False)
    Wn.sash(P, 0.8, rise + 2.62, 2.0, rise + 2.95, -0.3)                  # transom
    for x in (0.8, 1.4):                                                  # double doors
        P.box((x, rise, -0.3), (x + 0.6, rise + 2.6, -0.26), 'Timber')
        P.box((x + 0.1, rise + 1.3, -0.26), (x + 0.5, rise + 2.4, -0.24), 'Timber')
        if P.near:                                                        # lower panel, beads, hinges
            P.box((x + 0.1, rise + 0.15, -0.26), (x + 0.5, rise + 1.15, -0.245), 'Timber', bev=0.006)
            P.frame(x + 0.1, rise + 1.3, x + 0.5, rise + 2.4, 0.02, -0.24, -0.228, 'Timber')
            hinges(P, x + (0.004 if x < 1 else 0.596), rise, 2.6, -0.255)
    if P.near:
        lever(P, 1.32, rise + 1.05, -0.26, -1)
        P.box((1.08, rise + 0.95, -0.26), (1.32, rise + 1.0, -0.25), 'DarkMetal')                      # letter plate
    P.frame(0.55, rise, 2.25, rise + 3.2, 0.25, 0, 0.08, 'Stone', bars=(False, True, True, True))   # surround
    if P.near:                                                            # the hood moulded, the brackets scrolled
        P.frame(0.75, rise, 2.05, rise + 3.0, 0.035, 0.08, 0.1, 'Stone', bars=(False, True, True, True))
        P.ext_x([(0, rise + 3.2), (0.27, rise + 3.2), (0.27, rise + 3.22), (0.3, rise + 3.25), (0.3, rise + 3.3),
                 (0.33, rise + 3.34), (0.34, rise + 3.4), (0, rise + 3.4)], 0.4, 2.4, 'Stone')
        con = [(z * 0.3, rise + 2.7 + (y - 0.1) * 1.2) for z, y in trim.BRACKET[2:-1] if z <= 0.86] + [(0.28, rise + 3.2), (0, rise + 3.2)]
        for x in (0.5, 2.3):
            P.ext_x(con, x - 0.06, x + 0.06, 'Stone')
    else:
        P.box((0.4, rise + 3.2, 0), (2.4, rise + 3.4, 0.3), 'Stone')                                    # hood
        for x in (0.5, 2.3):
            P.loft([[(x - 0.06, rise + 2.7, 0), (x + 0.06, rise + 2.7, 0), (x + 0.06, rise + 2.7, 0.08), (x - 0.06, rise + 2.7, 0.08)],
                    [(x - 0.06, rise + 3.2, 0), (x + 0.06, rise + 3.2, 0), (x + 0.06, rise + 3.2, 0.28), (x - 0.06, rise + 3.2, 0.28)]], 'Stone')
    return P, e


def ny_castiron_column(lod):
    """A cast-iron shopfront column one storey (4.0) tall: a plinth, a fluted shaft 0.3 across standing half proud
    of the pier, a capital with an abacus. Origin at its foot on the wall face, the shaft's axis at x = 0, z = 0.12."""
    H = 4.0
    e = dict(kind='wall', replaces='new (pre-war shop fronts: piers between the bays)', nearTris=1500, W=0.45, H=H,
             sy=[0.6, 0.7], Hr=[3.2, 5.0], note='set on the pier between two frontage bays')
    P = Parts(lod)
    c = (0.0, 0.12)
    if lod == 'far':
        P.box((-0.2, 0, 0), (0.2, H, 0.3), 'PaintedMetal', skip=('z-',))
        return P, e
    P.box((-0.22, 0, 0), (0.22, 0.45, 0.34), 'PaintedMetal', skip=('z-',))
    if P.near:                                                            # plinth panel, base mouldings, astragal, bell
        P.box((-0.17, 0.08, 0.34), (0.17, 0.37, 0.352), 'PaintedMetal', bev=0.005)
        P.lathe([(0.2, 0.45), (0.2, 0.48), (0.18, 0.5), (0.18, 0.53), (0.16, 0.55), (0.15, H - 0.72), (0.165, H - 0.71),
                 (0.165, H - 0.68), (0.15, H - 0.67), (0.16, H - 0.6), (0.2, H - 0.45), (0.24, H - 0.32), (0.24, H - 0.3)],
                'PaintedMetal', 12, c=c, caps=(False, False))
        for k in range(8):                                                # leaves on the bell
            a = math.pi * (k + 0.5) / 8
            n, t = (math.cos(a), math.sin(a)), (-math.sin(a), math.cos(a))
            pt = lambda rr, w, y: (c[0] + rr * n[0] + w * t[0], y, c[1] + rr * n[1] + w * t[1])
            P.plate([pt(0.17, -0.03, H - 0.6), pt(0.17, 0.03, H - 0.6), pt(0.235, 0.045, H - 0.36), pt(0.27, 0.0, H - 0.3),
                     pt(0.235, -0.045, H - 0.36)], 'PaintedMetal', (n[0], 0, n[1]))
    else:
        P.lathe([(0.19, 0.45), (0.16, 0.55), (0.15, H - 0.7), (0.17, H - 0.6), (0.24, H - 0.3)], 'PaintedMetal', 12, c=c, caps=(False, False))
    for k in range(12):                                                   # fillets between flutes
        a = 2 * math.pi * (k + 0.5) / 12
        x, z = c[0] + 0.15 * math.cos(a), c[1] + 0.15 * math.sin(a)
        P.box((x - 0.008, 0.6, z - 0.008), (x + 0.008, H - 0.75, z + 0.008), 'PaintedMetal', skip=('y-', 'y+'))
    P.box((-0.26, H - 0.3, 0), (0.26, H, 0.38), 'PaintedMetal', skip=('z-',))
    return P, e


# ------------------------------------------------------------------ Chicago
CORNICE_TERRACOTTA = [(0, 0), (0.08, 0), (0.08, 0.55), (0.15, 0.58), (0.2, 0.66), (0.3, 0.7), (1.1, 0.78), (1.1, 1.02),
                      (1.15, 1.08), (1.15, 1.2), (0, 1.2)]
"""A deep glazed terracotta cornice of the Chicago School: a 0.55 frieze of raised panels, an egg-and-dart band (the
detail pass's), a 1.1 soffit on blocks, a 0.3 fascia; 1.2 tall."""


def chi_terracotta_cornice(lod):
    e = dict(kind='run', replaces='cornice() (Chicago pre-war offices)', nearTris=700, L=1.0, line="the frieze's bottom on the face",
             P=1.15, H=1.2)
    P = trim.run(CORNICE_TERRACOTTA, lod, 'Stone')
    if P.far:
        return P, e
    for x in (0.25, 0.75):
        P.box((x - 0.2, 0.1, 0.08), (x + 0.2, 0.45, 0.12), 'Stone', skip=('z-',))                      # frieze panels
        P.loft([[(x - 0.07, 0.76, 0.3), (x + 0.07, 0.76, 0.3), (x + 0.07, 0.76, 1.0), (x - 0.07, 0.76, 1.0)],
                [(x - 0.07, 0.6, 0.3), (x + 0.07, 0.6, 0.3), (x + 0.07, 0.68, 0.95), (x - 0.07, 0.68, 0.95)]], 'Stone')
        if P.near:                                                            # a star in each panel, a pendant under each block
            y = 0.275
            for i in range(8):
                a = math.pi * (i + 0.5) / 4
                u, v = math.cos(a), math.sin(a)
                P.ext_z([(x + u * 0.03, y + v * 0.03), (x + u * 0.08 + v * 0.028, y + v * 0.08 - u * 0.028), (x + u * 0.145, y + v * 0.145),
                         (x + u * 0.08 - v * 0.028, y + v * 0.08 + u * 0.028)], 0.12, 0.138, 'Stone', caps=(False, True))
            P.tube((x, 0.69, 0.86), (x, 0.61, 0.86), 0.05, 'Stone', 6, r1=0.02)
    if P.near:
        for i in range(8):                                                    # egg and dart along the bed mould, beads on the fascia
            x = (i + 0.5) / 8
            P.loft([[(x + 0.045 * math.cos(t) * k, 0.63 + 0.05 * math.sin(t) * k, z) for t in [2 * math.pi * j / 6 for j in range(6)]]
                    for k, z in ((1.0, 0.19), (0.8, 0.225), (0.3, 0.24))], 'Stone', caps=(False, True))
            P.box((x + 0.055, 0.585, 0.17), (x + 0.07, 0.675, 0.215), 'Stone', skip=('z-',), bev=0)
        for i in range(10):
            x = (i + 0.5) / 10
            P.box((x - 0.035, 0.86, 1.1), (x + 0.035, 0.94, 1.115), 'Stone', skip=('z-',), bev=0)
    return P, e


def chi_bay(lod):
    """A Chicago bay (oriel): 4.5 wide, 0.9 out, a wide fixed light in the front face between two narrow double-hung
    sashes in the splayed sides, a terracotta spandrel with a raised panel under it, slender reeded corner shafts; one
    storey, stacks. Far: the three faces with their glass."""
    W, H, Pj = 4.5, 3.6, 0.9
    e = dict(kind='stack', replaces='bayWindow() (Chicago masonry offices and flats)', nearTris=2600, W=W, H=H, out=Pj,
             sy=[1.0, 0.45], Hr=[3.0, 4.2])
    P = Parts(lod)
    G, m, y0, y1 = 'Stone', 0.15, 0.95, H - 0.45

    def face(P, L, i):
        if P.far:
            P.face([(0, 0, 0), (L, 0, 0), (L, H, 0), (0, H, 0)], G, (0, 0, 1))
            return pane(P, m, y0, L - m, y1, 0.015)
        P.face([(0, 0, 0), (L, 0, 0), (L, y0, 0), (0, y0, 0)], G, (0, 0, 1))
        P.face([(0, y1, 0), (L, y1, 0), (L, H, 0), (0, H, 0)], G, (0, 0, 1))
        for a, b in ((0, m), (L - m, L)):
            P.face([(a, y0, 0), (b, y0, 0), (b, y1, 0), (a, y1, 0)], G, (0, 0, 1))
        reveal(P, m, y0, L - m, y1, 0.16, G)
        A = 'PaintedMetal'
        if P.near:
            if L < 1.5:
                Wn.sash(P, m + 0.04, y0 + 0.02, L - m - 0.04, (y0 + y1) / 2 + 0.03, -0.12, w=0.045, mat=A, b=0.07)
                Wn.sash(P, m + 0.04, (y0 + y1) / 2 - 0.03, L - m - 0.04, y1 - 0.04, -0.09, w=0.045, mat=A)
            else:
                pane(P, m, y0, L - m, y1, -0.12)
                P.box((m, y1 - 0.62, -0.13), (L - m, y1 - 0.56, -0.06), A, ('z-',))
                Wn.putty(P, m + 0.045, y0 + 0.045, L - m - 0.045, y1 - 0.62, -0.12, -0.09, A, 0.02)
                for k in range(1, 6):
                    x = m + (L - 2 * m) * k / 6
                    P.box((x - 0.012, y1 - 0.56, -0.125), (x + 0.012, y1 - 0.045, -0.09), A, ('z-',), bev=0)
            P.frame(m, y0, L - m, y1, 0.045, -0.15, -0.05, A, skip=('z-',))
            n = 3 if L > 1.5 else 1                                          # spandrel: raised panels with a boss
            for k in range(n):
                a, b = 0.14 + (L - 0.28) * k / n + 0.04, 0.14 + (L - 0.28) * (k + 1) / n - 0.04
                P.frame(a, 0.2, b, 0.76, 0.035, 0, 0.03, G, skip=('z-',))
                c = (a + b) / 2
                P.ext_z([(c - 0.17, 0.48), (c, 0.31), (c + 0.17, 0.48), (c, 0.65)], 0, 0.022, G, caps=(False, True))
                P.tube((c, 0.48, 0.02), (c, 0.48, 0.05), 0.06, G, 6, r1=0.03, caps=(False, True))
            P.ext_x([(0, 0), (0.06, 0), (0.06, 0.08), (0.035, 0.12), (0, 0.13)], 0, L, G, caps=(False, False))
            P.ext_x([(0, 0.82), (0.05, 0.84), (0.09, 0.87), (0.09, 0.92), (0, 0.955)], 0, L, G, caps=(False, False))
            P.ext_x([(0, y1 + 0.02), (0.03, y1 + 0.02), (0.045, y1 + 0.07), (0, y1 + 0.09)], 0, L, G, caps=(False, False))
            P.ext_x([(0, H - 0.13), (0.05, H - 0.12), (0.09, H - 0.06), (0.09, H), (0, H)], 0, L, G, caps=(False, False))
            return
        pane(P, m, y0, L - m, y1, -0.1)
        P.box((0, y0 - 0.1, 0), (L, y0, 0.08), G, ('z-', 'x-', 'x+'))
        yb = (y0 + y1) / 2 if L < 1.5 else y1 - 0.62                         # the side sashes' meeting rail, the wide light's transom
        P.box((m, yb - 0.035, -0.1), (L - m, yb + 0.035, -0.04), A, ('z-',))
    pts = [(0, 0), (0.7, Pj), (W - 0.7, Pj), (W, 0)]
    Wn.bay_faces(P, pts, face)
    if P.near:
        for x, z in pts[1:3]:                                                # the corners' shafts
            P.lathe([(0.08, 0.0), (0.08, 0.9), (0.06, 0.96), (0.05, 1.02), (0.05, y1 - 0.12), (0.075, y1 - 0.04), (0.075, y1 + 0.05), (0.06, y1 + 0.08), (0.06, H)], G, 6, c=(x, z),
                    caps=(False, False))
    return P, e


# ------------------------------------------------------------------ Miami
EYEBROW = [(0, 0), (0.5, 0), (0.55, 0.05), (0.5, 0.1), (0, 0.1)]
# near: the nose a half round, a drip groove 12 mm deep under it (the rain leaves the slab there, not the wall)
EYEBROW_NEAR = ([(0, 0), (0.44, 0), (0.44, 0.012), (0.455, 0.012), (0.455, 0)]
                + [(0.5 + 0.05 * math.sin(math.radians(a)), 0.05 - 0.05 * math.cos(math.radians(a))) for a in range(0, 181, 30)]
                + [(0, 0.1)])


def mia_eyebrow(lod):
    """A deco eyebrow: a 0.1 slab 0.55 out with a rounded nose over a window or a band (Miami Beach deco). Both ends are
    capped (a window's eyebrow stands free; between modules of a band the caps meet inside the slab), at near a half-round
    nose and a drip groove. Far: the run's three faces."""
    e = dict(kind='run', replaces="new (Miami: over windows; Buildings.js relief 'bands' elsewhere)", nearTris=60, L=1.0,
             line="the slab's underside on the face", P=0.55, H=0.1)
    if lod == 'far':
        return trim.run(EYEBROW, lod, 'Concrete'), e
    P = Parts(lod)
    P.run = True
    return P.ext_x(EYEBROW_NEAR if P.near else EYEBROW, 0.0, 1.0, 'Concrete'), e


def mia_eyebrow_corner(lod):
    """The eyebrow wrapping an outside corner in a quarter circle of radius 0.55 (corner frame), the run's near
    profile at near."""
    e = dict(kind='corner', replaces='new', nearTris=150)
    P = Parts(lod)
    n = 2 if lod == 'far' else 6
    rings = []
    for k in range(n + 1):
        a = math.radians(90 * k / n)
        d = (math.sin(a), math.cos(a))                                    # from wall A's normal (+z) round to B's (+x)
        rings.append([(z * d[0], y, z * d[1]) for z, y in (EYEBROW_NEAR if P.near else EYEBROW)])
    return P.loft(rings, 'Concrete', caps=(False, False)), e


def mia_porthole(lod):
    """A porthole window 0.75 across: a round reveal, a thick ring frame 0.08 proud, one glass light."""
    R, r = 0.375, 0.15
    e = dict(kind='window', replaces='new (deco stair towers and corners)', nearTris=400, W=2 * R, H=2 * R, reveal=r,
             note='origin at the bottom-left of its square; the ring scales uniformly')
    P = Parts(lod)
    if lod == 'far':
        return None, e
    n = 16
    ring = [(R + R * math.cos(2 * math.pi * i / n), R + R * math.sin(2 * math.pi * i / n)) for i in range(n)]
    outer = [(R + (R + 0.1) * math.cos(2 * math.pi * i / n), R + (R + 0.1) * math.sin(2 * math.pi * i / n)) for i in range(n)]
    for i in range(n):                                                    # reveal
        a, b = ring[i], ring[(i + 1) % n]
        P.face([(a[0], a[1], 0), (b[0], b[1], 0), (b[0], b[1], -r), (a[0], a[1], -r)], 'Concrete', (R - (a[0] + b[0]) / 2, R - (a[1] + b[1]) / 2, 0))
        c, d = outer[i], outer[(i + 1) % n]
        P.face([(a[0], a[1], 0.08), (c[0], c[1], 0.08), (d[0], d[1], 0.08), (b[0], b[1], 0.08)], 'PaintedMetal', (0, 0, 1))
        P.face([(c[0], c[1], 0), (d[0], d[1], 0), (d[0], d[1], 0.08), (c[0], c[1], 0.08)], 'PaintedMetal', ((c[0] + d[0]) / 2 - R, (c[1] + d[1]) / 2 - R, 0))
        P.face([(a[0], a[1], 0), (b[0], b[1], 0), (b[0], b[1], 0.08), (a[0], a[1], 0.08)], 'PaintedMetal', (R - (a[0] + b[0]) / 2, R - (a[1] + b[1]) / 2, 0))
    P.face([(x, y, -r + 0.04) for x, y in ring], 'Glass', (0, 0, 1))
    return P, e


def mia_breeze_block(lod):
    """A breeze-block screen panel 1.2 x 1.2 x 0.1: a 4 x 4 grid of 0.3 blocks with an opening each (drawn as the
    webs between square openings at mid), standing in a wall opening or as a balcony screen. Tiles in x and y."""
    S, t = 1.2, 0.1
    e = dict(kind='panel', replaces='new (Miami: stair screens, balcony ends, garden walls)', nearTris=1500, W=S, H=S,
             note='tiles both ways; the openings show what is behind (no glass)')
    P = Parts(lod)
    if lod == 'far':
        P.box((0, 0, 0), (S, S, t), 'Concrete', skip=('z-',))
        return P, e
    w = 0.06
    bars(P, 0, 0, S, S, 4, 4, w, 0, t, 'Concrete')
    for i in range(4):                                                    # a diagonal web in each cell (the pattern)
        for j in range(4):
            x0, y0 = i * S / 4 + w / 2, j * S / 4 + w / 2
            x1, y1 = x0 + S / 4 - w, y0 + S / 4 - w
            if (i + j) % 2:
                x0, x1 = x1, x0
            P.loft([[(x0 - 0.02, y0, 0), (x0 + 0.02, y0, 0), (x0 + 0.02, y0, t), (x0 - 0.02, y0, t)],
                    [(x1 - 0.02, y1, 0), (x1 + 0.02, y1, 0), (x1 + 0.02, y1, t), (x1 - 0.02, y1, t)]], 'Concrete', caps=(False, False))
    return P, e


def mia_corner_balcony(lod):
    """A rounded corner balcony: a quarter-round slab of radius 1.6 wrapping an outside corner, a solid 0.6 parapet
    with a pipe rail over it to 1.07, three speed lines (corner frame; stacks by floor, y = 0 the slab top)."""
    R, t = 1.6, 0.16
    e = dict(kind='corner', replaces='new (Miami deco and modern corners)', nearTris=3000, out=R, H=D.GUARD)
    P = Parts(lod)
    n = 3 if lod == 'far' else 10
    # the plan: along A from x = -R to the corner, round the quarter circle centred on the corner, along B to z = -R
    edge = [(-R, R)] + [(R * math.sin(math.radians(90 * k / n)), R * math.cos(math.radians(90 * k / n))) for k in range(n + 1)] + [(R, -R)]
    plan = [(-R, 0)] + edge + [(0, -R), (0, 0)]
    P.face([(x, 0, z) for x, z in plan], 'Concrete', (0, 1, 0))
    P.face([(x, -t, z) for x, z in plan], 'Concrete', (0, -1, 0))
    for (x0, z0), (x1, z1) in zip(edge, edge[1:]):
        nx, nz = (z1 - z0), -(x1 - x0)
        P.face([(x0, -t, z0), (x1, -t, z1), (x1, 0.6, z1), (x0, 0.6, z0)], 'Concrete', (nx, 0, nz))
    for (x0, z0), (x1, z1), nrm in (((-R, 0), (-R, R), (-1, 0, 0)), ((R, -R), (0, -R), (0, 0, -1))):     # the two ends
        P.face([(x0, -t, z0), (x1, -t, z1), (x1, 0.6, z1), (x0, 0.6, z0)], 'Concrete', nrm)
    if lod == 'far':
        P.face([(x, 0.6, z) for x, z in [(-R, 0)] + edge + [(0, -R)]], 'Concrete', (0, 1, 0))
    if lod == 'far':
        return P, e
    inner = [(-R + 0.12, R - 0.12)] + [((R - 0.12) * math.sin(math.radians(90 * k / n)), (R - 0.12) * math.cos(math.radians(90 * k / n))) for k in range(n + 1)] + [(R - 0.12, -R + 0.12)]
    for (x0, z0), (x1, z1) in zip(inner, inner[1:]):
        P.face([(x0, 0, z0), (x1, 0, z1), (x1, 0.6, z1), (x0, 0.6, z0)], 'Concrete', (-(z1 - z0), 0, (x1 - x0)))
    for (a, b), (c, d) in zip(zip(edge, edge[1:]), zip(inner, inner[1:])):
        P.face([(a[0], 0.6, a[1]), (b[0], 0.6, b[1]), (d[0], 0.6, d[1]), (c[0], 0.6, c[1])], 'Concrete', (0, 1, 0))
    rail(P, [(x * 0.97, 0.6, z * 0.97) for x, z in edge], D.GUARD - 0.6, 'Aluminium', post_every=1.0, r=0.015)
    for y in (0.15, 0.3, 0.45):
        for (x0, z0), (x1, z1) in zip(edge, edge[1:]):
            nx, nz = (z1 - z0), -(x1 - x0)
            L = math.hypot(nx, nz)
            o = (0.025 * nx / L, 0.025 * nz / L)
            P.face([(x0 + o[0], y, z0 + o[1]), (x1 + o[0], y, z1 + o[1]), (x1 + o[0], y + 0.04, z1 + o[1]), (x0 + o[0], y + 0.04, z0 + o[1])], 'Concrete', (nx, 0, nz))
    return P, e


# ------------------------------------------------------------------ Atlanta
def atl_loft_window(lod):
    """A brick warehouse loft window 1.8 x 2.8: a segmental arch of two brick rowlocks (rise 0.25), a steel sash of
    3 x 5 lights with a pivoting centre, a stone sill. FACADE.INDUSTRIAL / brick masonry in Atlanta's lofts."""
    W, H, r = 1.8, 2.8, 0.3
    rise = 0.25
    e = dict(kind='window', replaces='unitWindow in FACADE.INDUSTRIAL openings on brick (Atlanta lofts)', nearTris=1200,
             W=W, H=H, sx=[0.1, 0.1], sy=[0.1, 0.4], Wr=[1.4, 2.4], Hr=[1.7, 3.4], reveal=r)
    P = Parts(lod)
    if lod == 'far':
        return None, e
    # segmental head: a circle through the springing points and the crown
    hs = H - rise
    Rr = (W * W / 4 + rise * rise) / (2 * rise)
    yc = H - Rr
    a0 = math.degrees(math.atan2(hs - yc, -W / 2))
    a1 = math.degrees(math.atan2(hs - yc, W / 2))
    head = arc(W / 2, yc, Rr, a0, a1, 6)
    P.face([(0, 0, 0), (0, hs, 0), (0, hs, -r), (0, 0, -r)], 'BrickTrim', (1, 0, 0))
    P.face([(W, 0, 0), (W, hs, 0), (W, hs, -r), (W, 0, -r)], 'BrickTrim', (-1, 0, 0))
    for (x0, y0), (x1, y1) in zip(head, head[1:]):
        P.face([(x0, y0, 0), (x1, y1, 0), (x1, y1, -r), (x0, y0, -r)], 'BrickTrim', (0, -1, 0))
    z = -r + 0.06
    P.face([(0, 0, z - 0.01), (W, 0, z - 0.01)] + [(x, y, z - 0.01) for x, y in reversed(head)], 'Glass', (0, 0, 1))
    if not P.near:
        bars(P, 0, 0, W, hs, 3, 5, 0.035, z - 0.02, z + 0.02, 'DarkMetal')
        outer = arc(W / 2, yc, Rr + 0.24, a0 + 1.5, a1 - 1.5, 6)
        for (p0, p1), (q0, q1) in zip(zip(head, head[1:]), zip(outer, outer[1:])):                # rowlock arch
            P.loft([[(p0[0], p0[1], 0), (q0[0], q0[1], 0), (q1[0], q1[1], 0), (p1[0], p1[1], 0)],
                    [(p0[0], p0[1], 0.02), (q0[0], q0[1], 0.02), (q1[0], q1[1], 0.02), (p1[0], p1[1], 0.02)]], 'BrickTrim', caps=(False, True))
        Wn.sill_lintel(P, W, H, lintel=None)
        return P, e
    # near: a steel frame and T-bars (2.5 cm) round 3 x 5 lights, the middle row's centre light pivoted open, a timber
    # sub-frame under the arch; the arch in two rowlock courses of single bricks with their joints
    M = 'DarkMetal'
    P.frame(0, 0, W, hs, 0.05, z - 0.03, z + 0.03, M, bars=(True, False, True, True), skip=('z-',))
    for (x0, y0), (x1, y1) in zip(head, head[1:]):
        P.face([(x0, y0, z + 0.03), (x1, y1, z + 0.03), (x1, y1 - 0.05, z + 0.03), (x0, y0 - 0.05, z + 0.03)], M, (0, 0, 1))
    for i in (1, 2):
        x = W * i / 3
        P.box((x - 0.0125, 0.05, z - 0.02), (x + 0.0125, hs, z + 0.02), M, bev=0)
    ys = [0.05 + (hs - 0.05) * j / 5 for j in range(6)]
    for y in ys[1:]:
        P.box((0.05, y - 0.0125, z - 0.02), (W - 0.05, y + 0.0125, z + 0.02), M, bev=0)
    x0, x1, y0, y1 = W / 3 + 0.0125, 2 * W / 3 - 0.0125, ys[2] + 0.0125, ys[3] - 0.0125
    P.loft([[(x0, (y0 + y1) / 2 - 0.18, z + 0.06), (x1, (y0 + y1) / 2 - 0.18, z + 0.06), (x1, (y0 + y1) / 2 - 0.16, z + 0.08),
             (x0, (y0 + y1) / 2 - 0.16, z + 0.08)], [(x0, (y0 + y1) / 2 + 0.16, z - 0.1), (x1, (y0 + y1) / 2 + 0.16, z - 0.1),
                                                      (x1, (y0 + y1) / 2 + 0.18, z - 0.08), (x0, (y0 + y1) / 2 + 0.18, z - 0.08)]], M)
    for c in range(2):                                                    # two rowlock courses
        r0, r1 = Rr + 0.005 + c * 0.12, Rr + 0.115 + c * 0.12
        da = math.degrees(0.075 / r1)
        k = max(6, round((a0 - a1) / da))
        for i in range(k):
            b0, b1 = a0 - (a0 - a1) * i / k, a0 - (a0 - a1) * (i + 1) / k
            g = math.degrees(0.005 / r1)
            q = [arc(W / 2, yc, rr, b0 - g, b1 + g, 1) for rr in (r0, r1)]
            ring = [q[0][0], q[1][0], q[1][1], q[0][1]]
            P.loft([[(x, y, 0) for x, y in ring], [(x, y, 0.02) for x, y in ring]], 'BrickTrim', caps=(False, True))
    Wn.sill_lintel(P, W, H, lintel=None)
    return P, e


def atl_porch(lod):
    """A covered porch 6.0 wide and 2.7 deep: a deck 0.7 over grade on a lattice skirt, four square posts, a beam and
    a shed roof back to the wall at 3.3, a rail of balusters, three steps in the middle. Bay frame (house fronts)."""
    W, Dp, y0, yb = 6.0, 2.7, 0.7, 2.9
    e = dict(kind='bay', replaces="house() porch (relief boxes)", nearTris=6000, W=W, H=3.4, out=Dp, sx=[0.3, 0.3],
             Wr=[3.6, 10.0], note='stretch moves the right posts; the steps stay centred if code places them by x = W / 2')
    P = Parts(lod)
    P.box((0, y0 - 0.12, 0), (W, y0, Dp), 'Timber', skip=('z-',))                                     # deck
    P.loft([[(-0.2, yb + 0.15, Dp + 0.3), (W + 0.2, yb + 0.15, Dp + 0.3)], [(-0.2, 3.4, 0), (W + 0.2, 3.4, 0)]], 'Concrete', caps=(False, False))
    P.loft([[(W + 0.2, yb + 0.05, Dp + 0.3), (-0.2, yb + 0.05, Dp + 0.3)], [(W + 0.2, 3.3, 0), (-0.2, 3.3, 0)]], 'Timber', caps=(False, False))
    if lod == 'far':
        P.box((0, 0, Dp - 0.02), (W, y0, Dp), 'Timber', skip=('z-',))
        for x in (0.1, W - 0.1):
            P.box((x - 0.08, y0, Dp - 0.2), (x + 0.08, yb, Dp - 0.04), 'Timber', skip=('y-', 'y+'))
        return P, e
    if P.near:                                                                                         # the dark crawl space
        P.face([(0, 0, Dp - 0.12), (W, 0, Dp - 0.12), (W, y0 - 0.12, Dp - 0.12), (0, y0 - 0.12, Dp - 0.12)], 'DarkMetal', (0, 0, 1))
    else:
        P.box((0, 0, Dp - 0.04), (W, y0 - 0.12, Dp - 0.02), 'Timber')                                 # skirt
    P.box((0, yb, Dp - 0.25), (W, yb + 0.25, Dp - 0.05), 'Timber')                                     # beam
    posts = [0.12, W / 2 - 0.75, W / 2 + 0.75, W - 0.12]
    for x in posts:
        P.box((x - 0.09, y0, Dp - 0.24), (x + 0.09, yb, Dp - 0.06), 'Timber', skip=('y-', 'y+'))
    if P.near:
        # the skirt's lattice in a frame, a rim board, post bases and capitals, brackets under the beam, the roof's
        # fascia and a half-round gutter, nosings on the steps
        for x in [i * 0.2 for i in range(-3, int(W / 0.2) + 1)]:
            for s in (1, -1):
                a, b = (x, 0.06), (x + s * (y0 - 0.24), y0 - 0.18)
                a = (min(max(a[0], 0.06), W - 0.06), a[1]) if 0.06 <= a[0] <= W - 0.06 else a
                if not (0.06 <= a[0] <= W - 0.06 and 0.06 <= b[0] <= W - 0.06):
                    continue
                P.plate([(a[0] - 0.02, a[1], Dp - 0.015 - 0.004 * (s > 0)), (a[0] + 0.02, a[1], Dp - 0.015 - 0.004 * (s > 0)),
                         (b[0] + 0.02, b[1], Dp - 0.015 - 0.004 * (s > 0)), (b[0] - 0.02, b[1], Dp - 0.015 - 0.004 * (s > 0))],
                        'Timber', (0, 0, 1))
        P.frame(0, 0.0, W, y0 - 0.12, 0.06, Dp - 0.02, Dp, 'Timber', skip=('z-',))
        P.box((-0.02, y0 - 0.14, Dp - 0.02), (W + 0.02, y0 + 0.02, Dp + 0.02), 'Timber')                # rim board
        for x in posts:
            P.box((x - 0.12, y0, Dp - 0.27), (x + 0.12, y0 + 0.25, Dp - 0.03), 'Timber', skip=('y-',))
            P.box((x - 0.12, yb - 0.12, Dp - 0.27), (x + 0.12, yb, Dp - 0.03), 'Timber', skip=('y+',))
            for q in ((-1, 1) if 0.2 < x < W - 0.2 else ((1,) if x < 1 else (-1,))):
                P.ext_z([(x + q * 0.09, yb - 0.4), (x + q * 0.09, yb), (x + q * 0.45, yb), (x + q * 0.45, yb - 0.04),
                         (x + q * 0.3, yb - 0.08), (x + q * 0.18, yb - 0.2), (x + q * 0.12, yb - 0.35)], Dp - 0.17, Dp - 0.13, 'Timber')
        P.box((-0.2, yb + 0.12, Dp + 0.26), (W + 0.2, yb + 0.3, Dp + 0.3), 'Timber')                   # fascia
        P.ext_x([(Dp + 0.3, yb + 0.22)] + [(Dp + 0.36 + 0.06 * math.cos(math.radians(a)), yb + 0.22 + 0.06 * math.sin(math.radians(a)))
                                          for a in range(180, 361, 30)] + [(Dp + 0.42, yb + 0.24), (Dp + 0.41, yb + 0.24),
                                          (Dp + 0.41, yb + 0.22)] + [(Dp + 0.36 + 0.05 * math.cos(math.radians(a)), yb + 0.22 + 0.05 * math.sin(math.radians(a)))
                                          for a in range(360, 179, -30)], -0.2, W + 0.2, 'PaintedMetal')
        for k in range(3):
            y = y0 * (k + 1) / 4
            zf = Dp + 0.3 * (3 - k)
            P.box((W / 2 - 0.72, y - 0.035, zf - 0.3), (W / 2 + 0.72, y, zf + 0.03), 'Timber')
    for xa, xb in ((posts[0], posts[1]), (posts[2], posts[3])):
        rail(P, [(xa + 0.1, y0, Dp - 0.15), (xb - 0.1, y0, Dp - 0.15)], 0.9, 'Timber', post_every=10, r=0.025, top=0.04, balusters=0.15)
    for k in range(3):                                                                                 # steps
        y = y0 * (k + 1) / 4
        P.box((W / 2 - 0.7, 0, Dp + 0.3 * (3 - k) - 0.3), (W / 2 + 0.7, y, Dp + 0.3 * (3 - k)), 'Timber', skip=('y-', 'z-'))
    return P, e


def atl_glass_canopy(lod):
    """A modern glass canopy 4.0 wide, 2.0 out, tilted 5 degrees up: laminated glass on three steel cantilever arms
    from wall plates, a slim edge profile. Origin at its left end on the wall at its underside."""
    W, out = 4.0, 2.0
    e = dict(kind='run', replaces='massing() entrance canopy box (offices)', nearTris=2000, W=W, H=0.4, out=out,
             sx=[0.2, 0.2], Wr=[2.4, 8.0])
    P = Parts(lod)
    tilt = math.tan(math.radians(5))
    if lod == 'far':
        P.plate([(0, 0.25, 0), (W, 0.25, 0), (W, 0.25 + out * tilt, out), (0, 0.25 + out * tilt, out)], 'Glass', (0, 1, 0))
        return P, e
    P.plate([(0, 0.25, 0.02), (W, 0.25, 0.02), (W, 0.25 + out * tilt, out), (0, 0.25 + out * tilt, out)], 'Glass', (0, 1, 0))
    for x in (0.2, W / 2, W - 0.2):
        P.loft([[(x - 0.03, 0.0, 0), (x + 0.03, 0.0, 0), (x + 0.03, 0.24, 0), (x - 0.03, 0.24, 0)],
                [(x - 0.03, 0.2 + out * tilt, out - 0.1), (x + 0.03, 0.2 + out * tilt, out - 0.1), (x + 0.03, 0.24 + out * tilt, out - 0.1),
                 (x - 0.03, 0.24 + out * tilt, out - 0.1)]], 'Aluminium')
        P.box((x - 0.1, -0.1, 0), (x + 0.1, 0.35, 0.03), 'Aluminium', skip=('z-',))
    P.box((0, 0.22 + out * tilt, out - 0.03), (W, 0.3 + out * tilt, out + 0.01), 'Aluminium')
    return P, e


PIECES = [
    ('ny-stoop', ny_stoop, (900, 24)),
    ('ny-castiron-column', ny_castiron_column, (500, 12)),
    ('chi-terracotta-cornice', chi_terracotta_cornice, (150, 6)),
    ('chi-terracotta-cornice-corner', trim._corner_piece(CORNICE_TERRACOTTA, 'Stone', 300, 'cornice() at a corner (Chicago)'), (60, 8)),
    ('chi-bay-window', chi_bay, (300, 12)),
    ('mia-eyebrow', mia_eyebrow, (30, 6)),
    ('mia-eyebrow-corner', mia_eyebrow_corner, (60, 20)),
    ('mia-porthole', mia_porthole, (200, 0)),
    ('mia-breeze-block', mia_breeze_block, (400, 10)),
    ('mia-corner-balcony', mia_corner_balcony, (700, 80)),
    ('atl-loft-window', atl_loft_window, (500, 0)),
    ('atl-porch', atl_porch, (1500, 60)),
    ('atl-glass-canopy', atl_glass_canopy, (300, 4)),
]
