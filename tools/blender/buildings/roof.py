"""Family 4, the roof line. FREE pieces: origin on the roof at the centre of the piece's base, front (door, coil,
panel face) toward +z, nominal size in extras (sx along x, sz along z, sy up). Buildings.js places plant with
rooftopPiece(name, buf, cx, cz, y, sx, sz, sy, ang): opts.roofKit[name] can draw a kit piece there scaled from its
nominal size to (sx, sy, sz) (`scale` in extras: 'xyz' any, 'uniform' keep proportions, 'y' height only).
"""
import math

from kit import Parts, bars, pane

CURB = 0.15


def ex(replaces, near, sx, sy, sz, scale='xyz', **kw):
    return dict(kind='free', replaces=replaces, nearTris=near, sx=sx, sy=sy, sz=sz, scale=scale, **kw)


def louvres(P, x0, x1, y0, y1, z, n, mat='Aluminium', d=0.06, axis='z'):
    """Horizontal louvre blades on a face looking +z (axis 'z') or +x (axis 'x')."""
    for k in range(n):
        y = y0 + (y1 - y0) * (k + 0.15) / n
        h = (y1 - y0) / n * 0.7
        if axis == 'z':
            P.loft([[(x0, y, z), (x1, y, z)], [(x0, y + h, z - d), (x1, y + h, z - d)]], mat, caps=(False, False))
        else:
            P.loft([[(z, y, x0), (z, y, x1)], [(z - d, y + h, x0), (z - d, y + h, x1)]], mat, caps=(False, False))
    return P


def air_handler(lod):
    """A package air handler (rooftop unit) 4.0 x 1.8 x 1.6 on a 0.15 curb: casing, louvred intake, two condenser fans
    on top, a filter door, the duct drop at the back."""
    sx, sy, sz = 4.0, 1.75, 1.8
    e = ex('rooftop() HVAC boxes (1.6-5 x 1.2-3.6 x 1-2.6)', 3000, sx, sy, sz)
    P = Parts(lod)
    P.box((-sx / 2, 0, -sz / 2), (sx / 2, CURB, sz / 2), 'Concrete', skip=('y-',))
    P.box((-sx / 2 + 0.05, CURB, -sz / 2 + 0.05), (sx / 2 - 0.05, sy, sz / 2 - 0.05), 'PaintedMetal', skip=('y-',))
    if lod == 'far':
        return P, e
    louvres(P, -sx / 2 + 0.3, -0.4, CURB + 0.2, sy - 0.2, sz / 2 - 0.04, 5)
    for x in (0.6, 1.5):
        P.box((x - 0.35, 0.4, sz / 2 - 0.05), (x + 0.35, sy - 0.2, sz / 2 - 0.03), 'PaintedMetal')    # access doors
        P.box((x + 0.25, 1.0, sz / 2 - 0.03), (x + 0.28, 1.15, sz / 2), 'DarkMetal')
    for x in (-1.0, 1.0):                                                                              # fans
        P.lathe([(0.6, sy), (0.62, sy + 0.25), (0.0, sy + 0.25)], 'DarkMetal', 12, c=(x, 0.0), caps=(False, True))
    P.box((-0.6, CURB, -sz / 2 - 0.5), (0.6, 0.9, -sz / 2 + 0.05), 'Aluminium', skip=('y-',))           # supply duct
    return P, e


def condenser(lod):
    """A split-system condenser 1.0 x 1.0 x 0.95: coil on four sides behind a grille, a fan on top, on rails."""
    s, h = 1.0, 0.95
    e = ex('new (small roofs; rooftop() HVAC boxes)', 1200, s, h, s, scale='uniform')
    P = Parts(lod)
    P.box((-s / 2, 0.1 * (lod != 'far'), -s / 2), (s / 2, h, s / 2), 'Aluminium', skip=('y-',))
    if lod == 'far':
        return P, e
    for x in (-0.35, 0.35):
        P.box((x - 0.04, 0, -s / 2 - 0.05), (x + 0.04, 0.1, s / 2 + 0.05), 'DarkMetal', skip=('y-',))
    if not P.near:
        bars(P, -s / 2 + 0.05, 0.15, s / 2 - 0.05, h - 0.1, 6, 1, 0.02, s / 2, s / 2 + 0.015, 'DarkMetal', rim=False)
        P.lathe([(0.38, h), (0.38, h + 0.05), (0.0, h + 0.05)], 'DarkMetal', 12, caps=(False, True))
        return P, e
    # near: a wire grille over the coil on three sides (flat bars), a service panel with screws and the line set on
    # the fourth, the fan's shroud with a guard of rings and spokes over the blades
    for k in range(3):
        a = math.pi / 2 * k
        c, sn = math.cos(a), math.sin(a)
        rot = lambda x, y, z: (x * c + z * sn, y, -x * sn + z * c)
        for i in range(12):
            x = -s / 2 + 0.06 + (s - 0.12) * (i + 0.5) / 12
            P.box(rot(x - 0.006, 0.15, s / 2), rot(x + 0.006, h - 0.08, s / 2 + 0.012), 'DarkMetal')
        for y in (0.4, 0.7):
            P.box(rot(-s / 2 + 0.05, y - 0.006, s / 2 + 0.012), rot(s / 2 - 0.05, y + 0.006, s / 2 + 0.02), 'DarkMetal')
    P.box((-s / 2 - 0.012, 0.2, -0.35), (-s / 2, h - 0.12, 0.35), 'Aluminium', bev=0.004)              # service panel
    for y in (0.26, h - 0.18):
        for z in (-0.3, 0.3):
            P.tube((-s / 2 - 0.012, y, z), (-s / 2 - 0.02, y, z), 0.008, 'DarkMetal', 6, caps=(False, True))
    for z, r in ((-0.15, 0.012), (-0.05, 0.02)):                                                       # line set
        P.sweep([(-s / 2 - 0.01, 0.45, z), (-s / 2 - 0.08, 0.45, z), (-s / 2 - 0.08, 0.02, z)], r, 'Aluminium', 6)
    P.lathe([(0.42, h), (0.42, h + 0.06), (0.38, h + 0.06), (0.38, h + 0.02)], 'DarkMetal', 16, caps=(False, False))
    P.lathe([(0.37, h + 0.02), (0.06, h + 0.02)], 'DarkMetal', 16, caps=(False, False))               # the blades' disc
    for rr in (0.12, 0.22, 0.32):                                                                      # guard rings
        P.lathe([(rr - 0.006, h + 0.065), (rr + 0.006, h + 0.065)], 'DarkMetal', 16, caps=(False, False))
    for k in range(6):
        a = math.pi * k / 6
        P.box((-0.4 * math.cos(a) - 0.006, h + 0.06, -0.4 * math.sin(a) - 0.006),
              (0.4 * math.cos(a) + 0.006, h + 0.07, 0.4 * math.sin(a) + 0.006), 'DarkMetal')
    return P, e


def cooling_tower(lod):
    """A packaged cooling tower cell 3.4 x 3.4 x 2.8 (roofPlant 'cooling-tower'): a casing with louvred air inlets on
    two sides, a fan stack 2.4 across on top, a basin."""
    s, h = 3.4, 2.8
    e = ex("roofPlant() 'cooling-tower' box (3.4 x 3.4 x 2.8)", 4000, s, h, s, hook='cooling-tower')
    P = Parts(lod)
    P.box((-s / 2, 0, -s / 2), (s / 2, h, s / 2), 'PaintedMetal', skip=('y-',))
    P.lathe([(1.2, h), (1.2, h + 0.9), (1.25, h + 0.95), (1.15, h + 0.95)], 'PaintedMetal', 6 if lod == 'far' else 16,
            caps=(False, False))
    if lod == 'far':
        return P, e
    louvres(P, -s / 2 + 0.15, s / 2 - 0.15, 0.3, 1.8, s / 2 + 0.01, 8)
    louvres(P, -s / 2 + 0.15, s / 2 - 0.15, 0.3, 1.8, -s / 2 - 0.01, 8)
    P.lathe([(1.15, h + 0.6), (0.0, h + 0.6)], 'DarkMetal', 16, caps=(False, False))                   # fan guard deck
    for k in range(4):
        a = math.pi * k / 4
        P.box((-1.1 * math.cos(a) - 0.02, h + 0.62, -1.1 * math.sin(a) - 0.02), (1.1 * math.cos(a) + 0.02, h + 0.65, 1.1 * math.sin(a) + 0.02), 'DarkMetal')
    P.box((-s / 2 - 0.1, 0, -s / 2 - 0.1), (s / 2 + 0.1, 0.3, s / 2 + 0.1), 'Concrete', skip=('y-',))  # basin
    return P, e


def water_tank(lod):
    """A timber rooftop water tank (New York): staves 3.4 across and 4.0 tall with three steel hoops, a conical roof
    with a hatch, on a 2.0 m steel stand of four legs and cross-bracing (rooftop() water tank)."""
    r, th, st = 1.7, 4.0, 2.0
    e = ex('rooftop() water tank (legs, deck, cylinder, cone)', 5000, 2 * r + 0.4, st + th + 1.0, 2 * r + 0.4,
           scale='uniform')
    P = Parts(lod)
    n = 8 if lod == 'far' else 20
    P.lathe([(r, st + 0.12), (r, st + th), (r + 0.08, st + th), (0.15, st + th + 1.0)], 'Timber', n, caps=(True, False))
    for lx, lz in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
        x, z = lx * r * 0.65, lz * r * 0.65
        P.box((x - 0.1, 0, z - 0.1), (x + 0.1, st, z + 0.1), 'DarkMetal', skip=('y-',))
    P.box((-r - 0.1, st, -r - 0.1), (r + 0.1, st + 0.12, r + 0.1), 'DarkMetal')
    if lod == 'far':
        return P, e
    hoops = [st + 0.3, st + 0.7, st + 1.15, st + 1.65, st + 2.2, st + 2.8, st + 3.4] if P.near else [st + 0.6, st + 2.0, st + 3.4]
    for y in hoops:                                                                                    # hoops
        P.lathe([(r + 0.02, y), (r + 0.02, y + 0.05)], 'DarkMetal', n, caps=(False, False))
        if P.near:                                                                                     # the hoop's lug
            P.box((r - 0.02, y - 0.03, -0.12), (r + 0.07, y + 0.08, -0.04), 'DarkMetal', bev=0.005)
    if P.near:
        # the cone's finial and eave band, base plates under the legs, a ladder from the roof to the deck, the side
        # ladder's safety cage
        P.lathe([(0.17, st + th + 0.97), (0.1, st + th + 1.1), (0.05, st + th + 1.2), (0.0, st + th + 1.22)], 'DarkMetal', 8,
                caps=(False, False))
        P.lathe([(r + 0.085, st + th - 0.02), (r + 0.085, st + th + 0.04)], 'Timber', n, caps=(False, False))
        for lx, lz in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
            x, z = lx * r * 0.65, lz * r * 0.65
            P.box((x - 0.18, 0, z - 0.18), (x + 0.18, 0.025, z + 0.18), 'DarkMetal', skip=('y-',))
        kx = r * 0.65
        for x in (kx - 0.42, kx - 0.02):
            P.box((x - 0.025, 0, kx + 0.12), (x + 0.025, st + 0.9, kx + 0.15), 'DarkMetal')
        for k in range(1, int(st / 0.3) + 1):
            P.tube((kx - 0.42, k * 0.3, kx + 0.135), (kx - 0.02, k * 0.3, kx + 0.135), 0.011, 'DarkMetal', 4)
        for y in [st + 1.2 + 0.6 * i for i in range(int((th - 1.0) / 0.6))]:
            P.sweep([(0.3 * math.cos(math.radians(a)), y, r + 0.15 + 0.3 * math.sin(math.radians(a))) for a in range(0, 181, 30)],
                    0.009, 'DarkMetal', 4)
        for a in (0, 90, 180):
            x, z = 0.3 * math.cos(math.radians(a)), r + 0.15 + 0.3 * math.sin(math.radians(a))
            P.box((x - 0.015, st + 1.2, z - 0.004), (x + 0.015, st + th + 0.1, z + 0.004), 'DarkMetal')
    for (ax, az), (bx, bz) in (((-1, -1), (1, -1)), ((1, -1), (1, 1)), ((1, 1), (-1, 1)), ((-1, 1), (-1, -1))):
        k = r * 0.65
        P.tube((ax * k, 0.2, az * k), (bx * k, st - 0.1, bz * k), 0.025, 'DarkMetal', 4)                # bracing
        P.tube((bx * k, 0.2, bz * k), (ax * k, st - 0.1, az * k), 0.025, 'DarkMetal', 4)
    P.box((-0.25, st + th + 0.5, -0.25 + 0.6), (0.25, st + th + 0.6, 0.25 + 0.6), 'Timber')               # hatch
    for x in (-0.22, 0.22):                                                                            # ladder up the side
        P.tube((x, st + 0.1, r + 0.15), (x, st + th + 0.2, r + 0.15), 0.02, 'DarkMetal', 4)
    for k in range(1, 14):
        P.tube((-0.22, st + 0.1 + k * 0.3, r + 0.15), (0.22, st + 0.1 + k * 0.3, r + 0.15), 0.012, 'DarkMetal', 4)
    return P, e


def stair_bulkhead(lod):
    """A stair bulkhead 3.6 x 3.0 x 5.0 deep (roofPlant 'bulkhead'): masonry walls, a flat roof slab with a lip, a
    steel door with a hood on the front, a wall lamp."""
    sx, sy, sz = 3.6, 3.0, 5.0
    e = ex("roofPlant() 'bulkhead' box (3.6 x 5 x 0.7 screen + 1.5)", 2000, sx, sy, sz, hook='bulkhead',
           note='height stretches (y scales the walls; the door keeps 2.13 by the sy rule)', sy_rule=[2.4, 0.3])
    P = Parts(lod)
    P.box((-sx / 2, 0, -sz / 2), (sx / 2, sy - 0.2, sz / 2), 'Concrete', skip=('y-',))
    P.box((-sx / 2 - 0.1, sy - 0.2, -sz / 2 - 0.1), (sx / 2 + 0.1, sy, sz / 2 + 0.1), 'Concrete')
    if lod == 'far':
        return P, e
    P.box((-0.5, 0.15, sz / 2), (0.5, 2.3, sz / 2 + 0.05), 'DarkMetal')                              # door frame
    P.box((-0.45, 0.15, sz / 2 + 0.05), (0.45, 2.25, sz / 2 + 0.07), 'PaintedMetal')                 # door
    P.box((-0.7, 2.45, sz / 2), (0.7, 2.5, sz / 2 + 0.5), 'DarkMetal')                                # hood
    P.box((0.7, 2.0, sz / 2), (0.86, 2.2, sz / 2 + 0.1), 'Emissive')
    P.box((-0.7, 0, sz / 2), (0.7, 0.15, sz / 2 + 0.8), 'Concrete', skip=('y-',))                    # landing
    if P.near:
        from frontage import hinges, lever
        f = sz / 2 + 0.07
        hinges(P, -0.446, 0.15, 2.1, f)
        lever(P, 0.36, 1.05, f, -1)
        P.box((-0.4, 0.2, f), (0.4, 0.45, f + 0.004), 'DarkMetal')                                     # kick plate
        P.box((-0.25, 1.55, f), (0.25, 1.95, f + 0.012), 'DarkMetal', bev=0.003)                      # vision panel frame
        P.face([(-0.21, 1.59, f + 0.006), (0.21, 1.59, f + 0.006), (0.21, 1.91, f + 0.006), (-0.21, 1.91, f + 0.006)],
               'Glass', (0, 0, 1))
        for x in (-0.68, 0.68):                                                                        # hood brackets
            P.loft([[(x - 0.015, 2.45, sz / 2), (x + 0.015, 2.45, sz / 2), (x + 0.015, 2.45, sz / 2 + 0.45),
                     (x - 0.015, 2.45, sz / 2 + 0.45)], [(x - 0.015, 2.05, sz / 2), (x + 0.015, 2.05, sz / 2),
                                                          (x + 0.015, 2.43, sz / 2 + 0.45), (x - 0.015, 2.43, sz / 2 + 0.45)]], 'DarkMetal')
        P.box((0.68, 1.95, sz / 2), (0.88, 2.25, sz / 2 + 0.02), 'DarkMetal')                         # lamp plate, cage
        for x in (0.73, 0.83):
            P.box((x - 0.006, 1.98, sz / 2 + 0.1), (x + 0.006, 2.22, sz / 2 + 0.115), 'DarkMetal')
        louvres(P, -sx / 2 + 0.6, -sx / 2 + 1.2, 1.6, 2.2, -sz / 2 - 0.01, 5, d=-0.05)               # back vent
        P.box((-sx / 2 + 0.55, 1.55, -sz / 2 - 0.03), (-sx / 2 + 1.25, 2.25, -sz / 2), 'Aluminium', skip=('z+',))
        P.ext_x([(sz / 2 + 0.1, sy - 0.2), (sz / 2 + 0.13, sy - 0.2), (sz / 2 + 0.13, sy - 0.17), (sz / 2 + 0.1, sy - 0.15)],
                -sx / 2 - 0.1, sx / 2 + 0.1, 'Concrete')                                               # the slab's drip
        P.tube((sx / 2 - 0.4, sy, -sz / 2 + 0.6), (sx / 2 - 0.4, sy + 0.6, -sz / 2 + 0.6), 0.05, 'PaintedMetal', 8)
        P.lathe([(0.09, sy + 0.6), (0.09, sy + 0.66), (0.0, sy + 0.7)], 'PaintedMetal', 8, c=(sx / 2 - 0.4, -sz / 2 + 0.6))
    return P, e


def lift_overrun(lod):
    """A lift overrun 2.8 x 2.8 x 4.2 tall: a plain box with a louvred vent high on two sides, a coping."""
    s, h = 2.8, 4.2
    e = ex('rooftop() lift penthouse box (4.4 x 6 x 3.6)', 800, s, h, s)
    P = Parts(lod)
    P.box((-s / 2, 0, -s / 2), (s / 2, h, s / 2), 'Concrete', skip=('y-',))
    if lod == 'far':
        return P, e
    P.box((-s / 2 - 0.06, h, -s / 2 - 0.06), (s / 2 + 0.06, h + 0.12, s / 2 + 0.06), 'Stone')
    for z in (s / 2, -s / 2):
        sg = 1 if z > 0 else -1
        P.box((-0.6, h - 1.2, z), (0.6, h - 0.4, z + sg * 0.03), 'Aluminium')
        if sg > 0:
            louvres(P, -0.55, 0.55, h - 1.15, h - 0.45, z + sg * 0.035, 4)
    return P, e


def roof_vent(lod):
    """A mushroom roof vent: a 0.3 stack on a curb with a 0.6 cap."""
    e = ex('new', 300, 0.6, 0.9, 0.6, scale='uniform')
    P = Parts(lod)
    if lod == 'far':
        return None, e
    P.box((-0.3, 0, -0.3), (0.3, 0.2, 0.3), 'Aluminium', skip=('y-',))
    P.lathe([(0.15, 0.2), (0.15, 0.65), (0.32, 0.7), (0.3, 0.85), (0.0, 0.9)], 'Aluminium', 10, caps=(False, False))
    return P, e


def duct_run(lod):
    """A 1 m module of rectangular duct 0.8 x 0.5 on a strut 0.4 off the roof (along x; modules butt)."""
    e = dict(kind='run', replaces='new', nearTris=300, L=1.0, line='the roof (y = 0), the duct centred on z = 0',
             sx=1.0, sy=0.9, sz=0.8)
    P = Parts(lod)
    P.box((0, 0.4, -0.4), (1, 0.9, 0.4), 'Aluminium', skip=('x-', 'x+'))
    if lod == 'far':
        return P, e
    for x in (0.5,):
        P.box((x - 0.03, 0, -0.5), (x + 0.03, 0.4, -0.44), 'DarkMetal', skip=('y-',))
        P.box((x - 0.03, 0, 0.44), (x + 0.03, 0.4, 0.5), 'DarkMetal', skip=('y-',))
        P.box((x - 0.03, 0.34, -0.5), (x + 0.03, 0.4, 0.5), 'DarkMetal')
    P.box((0.0, 0.38, -0.42), (0.04, 0.92, 0.42), 'Aluminium')                                       # flange
    return P, e


def dish(lod):
    """A 1.2 m satellite dish on a non-penetrating mount (a ballast frame with a mast), facing up toward +z."""
    e = ex('new', 1200, 1.4, 1.9, 1.4, scale='uniform')
    P = Parts(lod)
    if lod == 'far':
        return None, e
    P.box((-0.6, 0, -0.6), (0.6, 0.08, 0.6), 'DarkMetal', skip=('y-',))
    for x, z in ((-0.5, -0.5), (0.5, -0.5), (0.5, 0.5), (-0.5, 0.5)):
        P.box((x - 0.12, 0.08, z - 0.12), (x + 0.12, 0.2, z + 0.12), 'Concrete', skip=('y-',))
    P.tube((0, 0.08, 0), (0, 1.2, 0), 0.04, 'DarkMetal', 6)
    # the dish: a shallow bowl tilted 35 degrees up, toward +z
    t = math.radians(35)
    rot = lambda x, y, z: (x, 1.3 + y * math.cos(t) + z * math.sin(t), 0.1 - y * math.sin(t) + z * math.cos(t))
    prof = [(0.0, -0.12), (0.3, -0.1), (0.5, -0.04), (0.6, 0.0)]
    rings = [[rot(r * math.cos(2 * math.pi * i / 12), r * math.sin(2 * math.pi * i / 12), dz) for i in range(12)] for r, dz in prof]
    P.loft(rings, 'PaintedMetal', caps=(False, False))
    P.loft(list(reversed(rings)), 'PaintedMetal', caps=(False, False))
    P.tube(rot(0, -0.55, 0.0), rot(0, 0, 0.6), 0.015, 'DarkMetal', 4)
    P.box(tuple(c - 0.06 for c in rot(0, 0, 0.6)), tuple(c + 0.06 for c in rot(0, 0, 0.6)), 'DarkMetal')
    return P, e


def antenna_mast(lod):
    """A guyed antenna mast 8 m tall: a lattice drawn as three legs with cross bars every 1 m, a whip, an aviation
    lamp at the top, three guys to deadmen."""
    H = 8.0
    e = ex('rooftop() antenna boxes (8-26 m)', 2000, 6.0, H + 1.5, 6.0, scale='y', note='height stretches; > 12 m stack two')
    P = Parts(lod)
    if lod == 'far':
        P.tube((0, 0, 0), (0, H + 1.5, 0), 0.12, 'DarkMetal', 3, r1=0.03)
        return P, e
    legs = [(0.15 * math.cos(a), 0.15 * math.sin(a)) for a in (0, 2.094, 4.189)]
    for x, z in legs:
        P.tube((x, 0, z), (x, H, z), 0.02, 'DarkMetal', 4)
    for k in range(1, int(H)):
        for (x0, z0), (x1, z1) in zip(legs, legs[1:] + legs[:1]):
            P.tube((x0, k, z0), (x1, k + 0.5, z1), 0.008, 'DarkMetal', 3)
    P.tube((0, H, 0), (0, H + 1.5, 0), 0.02, 'DarkMetal', 4, r1=0.008)
    P.box((-0.06, H, -0.06), (0.06, H + 0.12, 0.06), 'Emissive')
    for x, z in legs:
        P.tube((x, H * 0.7, z), (x * 18, 0.05, z * 18), 0.006, 'DarkMetal', 3)
        P.box((x * 18 - 0.15, 0, z * 18 - 0.15), (x * 18 + 0.15, 0.1, z * 18 + 0.15), 'Concrete', skip=('y-',))
    return P, e


def skylight(lod):
    """A ridge skylight 3.0 x 1.4 on a 0.35 curb: two glazed slopes, aluminium glazing bars (rooftop() skylights)."""
    L, w = 3.0, 1.4
    e = ex('rooftop() skylight (box + two glass faces)', 800, L, 0.95, w, scale='xyz')
    P = Parts(lod)
    P.box((-L / 2, 0, -w / 2), (L / 2, 0.35, w / 2), 'Concrete', skip=('y-',))
    P.face([(-L / 2, 0.35, w / 2), (L / 2, 0.35, w / 2), (L / 2, 0.95, 0), (-L / 2, 0.95, 0)], 'Glass', (0, 1, 1))
    P.face([(-L / 2, 0.35, -w / 2), (L / 2, 0.35, -w / 2), (L / 2, 0.95, 0), (-L / 2, 0.95, 0)], 'Glass', (0, 1, -1))
    P.face([(-L / 2, 0.35, -w / 2), (-L / 2, 0.35, w / 2), (-L / 2, 0.95, 0)], 'Aluminium', (-1, 0, 0))
    P.face([(L / 2, 0.35, -w / 2), (L / 2, 0.35, w / 2), (L / 2, 0.95, 0)], 'Aluminium', (1, 0, 0))
    if lod == 'far':
        return P, e
    for k in range(5):
        x = -L / 2 + L * k / 4
        for s in (-1, 1):
            P.loft([[(x - 0.025, 0.35, s * w / 2), (x + 0.025, 0.35, s * w / 2)], [(x - 0.025, 0.96, 0), (x + 0.025, 0.96, 0)]],
                   'Aluminium', caps=(False, False))
            P.loft([[(x - 0.025, 0.38, s * w / 2), (x - 0.025, 0.35, s * w / 2)], [(x - 0.025, 0.99, 0), (x - 0.025, 0.96, 0)]],
                   'Aluminium', caps=(False, False))
    P.box((-L / 2, 0.94, -0.05), (L / 2, 1.0, 0.05), 'Aluminium')
    return P, e


def roof_hatch(lod):
    """A roof hatch 0.76 x 1.37 on a 0.3 curb with its lid propped open and a ladder's rails above it."""
    e = ex('new', 800, 1.0, 1.5, 1.6, scale='uniform')
    P = Parts(lod)
    P.box((-0.45, 0, -0.75), (0.45, 0.3, 0.75), 'PaintedMetal', skip=('y-', 'y+'))
    if lod == 'far':
        P.face([(-0.45, 0.3, -0.75), (0.45, 0.3, -0.75), (0.45, 0.3, 0.75), (-0.45, 0.3, 0.75)], 'DarkMetal', (0, 1, 0))
        return P, e
    P.box((-0.38, 0.05, -0.68), (0.38, 0.3, 0.68), 'DarkMetal', skip=('y+', 'y-'))                    # the hole's inside
    P.face([(-0.38, 0.05, -0.68), (0.38, 0.05, -0.68), (0.38, 0.05, 0.68), (-0.38, 0.05, 0.68)], 'DarkMetal', (0, 1, 0))
    P.loft([[(-0.45, 0.3, -0.75), (0.45, 0.3, -0.75)], [(-0.45, 1.6, -0.95), (0.45, 1.6, -0.95)]], 'PaintedMetal', caps=(False, False))
    P.loft([[(0.45, 0.3, -0.75), (-0.45, 0.3, -0.75)], [(0.45, 1.6, -0.95), (-0.45, 1.6, -0.95)]], 'PaintedMetal', caps=(False, False))
    for x in (-0.25, 0.25):
        P.tube((x, 0.3, 0.5), (x, 1.4, 0.5), 0.02, 'Aluminium', 4)
    return P, e


def solar_rack(lod):
    """A solar rack: two 1.0 x 1.7 panels side by side tilted 15 degrees toward +z on rails and ballast."""
    t = math.radians(15)
    e = ex('new', 600, 2.1, 0.75, 1.9, scale='uniform', note='rows every 2.5 m; modules butt along x')
    P = Parts(lod)
    h0, d = 0.25, 1.7
    top = (h0 + d * math.sin(t), -d * math.cos(t) / 2)
    bot = (h0, d * math.cos(t) / 2)
    P.face([(-1.05, bot[0], bot[1]), (1.05, bot[0], bot[1]), (1.05, top[0], top[1]), (-1.05, top[0], top[1])], 'Glass', (0, 1, 0.3))
    P.face([(-1.05, bot[0] - 0.04, bot[1]), (1.05, bot[0] - 0.04, bot[1]), (1.05, top[0] - 0.04, top[1]), (-1.05, top[0] - 0.04, top[1])],
           'Aluminium', (0, -1, -0.3))
    if lod == 'far':
        P.face([(-1.05, 0, top[1]), (1.05, 0, top[1]), (1.05, top[0], top[1]), (-1.05, top[0], top[1])], 'Aluminium', (0, 0, -1))
        return P, e
    P.box((-0.005, bot[0], bot[1] - 0.02), (0.005, bot[0] + 0.01, bot[1]), 'Aluminium')
    for x in (-0.8, 0.8):
        P.box((x - 0.03, 0, bot[1] - 0.05), (x + 0.03, bot[0], bot[1]), 'Aluminium', skip=('y-',))
        P.box((x - 0.03, 0, top[1]), (x + 0.03, top[0], top[1] + 0.05), 'Aluminium', skip=('y-',))
        P.box((x - 0.1, 0, -1.0), (x + 0.1, 0.06, 1.0), 'Concrete', skip=('y-',))
    return P, e


def billboard(lod):
    """A blank rooftop billboard frame 6.7 x 3.0 (30-sheet poster): the panel (SignFace, uv 0..1, painted by code) on
    a steel frame 2.0 m up, a catwalk with a rail under it, two lamps."""
    W, Hp, y0 = 6.7, 3.0, 2.0
    e = ex('new', 3000, W, y0 + Hp, 2.0, scale='uniform', note='the face looks +z; uv 0..1 over the face')
    P = Parts(lod)
    P.box((-W / 2, y0, -0.15), (W / 2, y0 + Hp, 0), 'PaintedMetal', skip=('z+',))
    P.face([(-W / 2, y0, 0), (W / 2, y0, 0), (W / 2, y0 + Hp, 0), (-W / 2, y0 + Hp, 0)], 'SignFace', (0, 0, 1))
    for x in (-W / 2 + 0.6, 0, W / 2 - 0.6):
        P.box((x - 0.1, 0, -0.9), (x + 0.1, y0 + Hp - 0.2, -0.7), 'DarkMetal', skip=('y-',))
        if lod != 'far':
            P.tube((x, 0.06, -1.8), (x, y0 + Hp - 0.5, -0.8), 0.05, 'DarkMetal', 4)
    if lod == 'far':
        return P, e
    P.box((-W / 2, y0 - 0.1, 0), (W / 2, y0 - 0.05, 0.8), 'DarkMetal')                                # catwalk
    from kit import rail
    rail(P, [(-W / 2, y0 - 0.05, 0.78), (W / 2, y0 - 0.05, 0.78)], 1.0, 'DarkMetal', post_every=1.7, r=0.015)
    for x in (-W / 4, W / 4):
        P.sweep([(x, y0 - 0.05, 0.6), (x, y0 - 0.4, 1.0), (x, y0 - 0.2, 1.4)], 0.02, 'DarkMetal', 4)
        P.box((x - 0.2, y0 - 0.25, 1.35), (x + 0.2, y0 - 0.1, 1.55), 'Emissive')
    return P, e


def plant_screen(lod):
    """A 3 m module of louvred plant screen 3.0 tall on posts (roofPlant 'screen' is a ring of these round the plant):
    origin at its left end at the roof, the louvres look +z (outward). Modules butt; scale y to the screen height."""
    L, H = 3.0, 3.0
    e = dict(kind='run', replaces="roofPlant() 'screen' box walls (3-7 m)", nearTris=1500, L=L, H=H, sy=[0.0, 0.0],
             Hr=[2.0, 7.0], hook='screen', line='the roof (y = 0); the screen\'s outer face on z = 0')
    P = Parts(lod)
    P.box((0, 0, -0.1), (L, H, 0), 'Aluminium', skip=('x-', 'x+', 'y-'))
    if lod == 'far':
        return P, e
    louvres(P, 0.05, L - 0.05, 0.1, H - 0.1, 0.04, 12)
    P.box((0, 0, 0), (0.12, H + 0.1, 0.08), 'DarkMetal', skip=('y-',))
    P.box((0, H - 0.05, 0), (L, H + 0.05, 0.06), 'Aluminium')
    return P, e


PIECES = [
    ('roof-air-handler', air_handler, (500, 24)),
    ('roof-condenser', condenser, (250, 10)),
    ('roof-cooling-tower', cooling_tower, (700, 50)),
    ('roof-water-tank', water_tank, (1200, 180)),
    ('roof-stair-bulkhead', stair_bulkhead, (150, 24)),
    ('roof-lift-overrun', lift_overrun, (150, 10)),
    ('roof-vent', roof_vent, (100, 0)),
    ('roof-duct-run', duct_run, (100, 8)),
    ('roof-dish', dish, (300, 0)),
    ('roof-antenna-mast', antenna_mast, (800, 8)),
    ('roof-skylight', skylight, (200, 20)),
    ('roof-hatch', roof_hatch, (150, 12)),
    ('roof-solar-rack', solar_rack, (100, 6)),
    ('roof-billboard', billboard, (400, 60)),
    ('roof-plant-screen', plant_screen, (200, 8)),
]
