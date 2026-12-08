"""Kerbside furniture (the furniture zone, 0.5 to 1.5 m behind the kerb) and frontage pieces (the building side).

Replaced types keep src/world/Furniture.js's frame: origin on the sidewalk top, +Y up, front -Z (bench seat, shelter
opening, meter screen, news box window, mailbox slot), centred on the origin as there.

| Figure | Value | Source / rule of thumb |
|---|---|---|
| Fire hydrant | 0.84 m to the bonnet top, 0.89 m to the nut; barrel 0.24 dia; flange 0.32 dia; 2 x 2.5 in hose nozzles at 0.42 m, a 4.5 in pumper nozzle at 0.38 m facing -Z | AWWA C502 dry-barrel hydrants: 30-36 in above grade, nozzle centres 18 in or more above grade, the pumper towards the street |
| Bollard | 0.20 dia x 0.95, reflective band at 0.60-0.68 | 6-8 in steel pipe bollards, 36-42 in tall |
| Litter receptacle | 0.62 dia x 1.04 | 32-36 gal street receptacles, 24-26 in dia, 40-42 in tall |
| Bench | 1.80 long, seat 0.42-0.455 high and 0.40 deep, back to 0.86 at 11 degrees | seat 17-19 in (ADA 902.3), depth 15-18 in, 6 ft benches |
| Circle bike rack | ring 0.60 dia on a 0.06 post, top at 1.1 m | ring racks; APBP: 33-36 in contact height |
| Inverted-U rack | 0.60 wide x 0.90, 48 mm pipe | APBP Essentials of Bike Parking: 2-3 ft wide, 33-36 in tall, 1.9 in OD |
| News box | 0.52 x 1.12 x 0.44 | coin-op news racks about 20 x 45 x 17 in |
| Collection box | 0.54 wide x 1.27 x 0.48 deep, arched top, on two legs | street collection boxes 20 x 50 x 19 in (colour neutral, no marks) |
| Parking meter | head 0.17 x 0.30 x 0.14 on a 0.08 post, 1.52 m overall | single-space meters, 50-60 in tall, ADA reach 48 in max to the controls |
| Pay station | 0.42 x 1.62 x 0.32, screen at 1.2 m | multi-space pay stations, 16-18 in wide, 60-66 in tall |
| Bus shelter | 4.06 x 2.68 x 1.45, posts 0.08, clear height 2.55, 1.8 m bench at 0.46, ad box 0.17 x 1.95 x 1.3 | 13 ft shelters, 7-8 ft clear, ADA 30 x 48 in wheelchair space inside |
| Concrete planter | 1.40 x 0.60 x 0.60 with a shrub to 1.23 | precast planters, 2 ft high (also a vehicle barrier line) |
| Shop pot | 0.62 dia x 0.68 with a shrub to 1.44 | tall shop-front pots |
| A-frame board | 0.62 wide x 0.93, feet 0.38 apart | 24 x 36 in sandwich boards |
| Cafe set | table 0.70 dia x 0.765, chairs with seats at 0.45, 1.70 across | bistro tables 28 in, seat height 18 in |
| Cafe umbrella | 2.7 m canopy, rim at 2.05, apex 2.45, table 0.80 dia | 9 ft market umbrellas; rim above 2.0 m for head room |
| Newsstand kiosk | 3.0 x 2.55 x 2.1 with its roof | sidewalk newsstands about 10 x 6 ft (8-9 ft clear path kept) |
| Bike-share dock | one dock 0.75 wide, post 0.75 tall, head tilted to the street | station docks at 26-30 in spacing |
| Dock terminal | 0.60 x 2.25 x 0.35 | station kiosks with a map panel, 7-7.5 ft |
| Tree grate | 1.22 square, 15 mm proud, opening 0.56 dia | 4 x 4 ft cast grates with an expandable trunk ring |
| Tree guard | 0.60 dia x 1.50 cage of 8 bars | cylindrical steel guards, 5 ft |
"""
import math

from kit import (BLACK, CREAM, DGREEN, DGREY, GREEN, GREY, RED, UP, WHITE, YELLOW, blk, blob, card, hoop, obox, piece, plate,
                 prism_x, regular, seg, tint)

GALV, IRON, PAINT, LENS, PLASTIC = 'Street Galv', 'Street Iron', 'Street Paint', 'Street Lens', 'Street Plastic'
CONC, TIMBER, GLASS, RUBBER, FOLIAGE = 'Street Concrete', 'Street Timber', 'Street Glass', 'Street Rubber', 'Street Foliage'
SOIL = (0.05, 0.035, 0.022)


def lathe_t(P, prof, mat, n, rgb, **kw):
    s0 = len(P.faces)
    P.lathe(prof, mat, n, **kw)
    return tint(P, s0, rgb)


def ring_pts(n, r, y, c=(0, 0)):
    return [(c[0] + x, y, c[1] + z) for x, z in regular(n, r)]


def canopy(P, rim, y0, apex, y1, mat, n, rgb, c=(0, 0)):
    """A cone of fabric or sheet, seen from above and below."""
    rows = [ring_pts(n, rim, y0, c) + [ring_pts(n, rim, y0, c)[0]], ring_pts(n, apex, y1, c) + [ring_pts(n, apex, y1, c)[0]]]
    s0 = len(P.faces)
    uv = lambda p: (p[0], p[2])
    P.grid(rows, mat, uv, toward=UP)
    P.grid(rows, mat, uv, toward=(0, -1, 0))
    tint(P, s0, rgb)


# ---------------------------------------------------------------- kerbside
@piece('hydrant', 'kerbside', (500, 0), 2500, 'hydrant', place='furniture zone, 0.5-0.6 m behind the kerb face; '
       'pumper (-Z) to the street')
def hydrant(P):
    n = seg(P, 12)
    lathe_t(P, [(0.16, 0.0), (0.16, 0.06), (0.12, 0.09), (0.11, 0.13), (0.12, 0.52), (0.15, 0.55), (0.15, 0.61)],
            PAINT, n, YELLOW, caps=(False, False))
    lathe_t(P, [(0.15, 0.61), (0.12, 0.64), (0.11, 0.7), (0.075, 0.79), (0.03, 0.83), (0.02, 0.84)], PAINT, n, RED)
    lathe_t(P, [(0.035, 0.84), (0.035, 0.89)], PAINT, 5, RED)                          # operating nut
    s0 = len(P.faces)
    for s in (-1, 1):                                                                 # hose nozzles and caps
        P.tube((0.1 * s, 0.42, 0), (0.2 * s, 0.42, 0), 0.045, PAINT, n=seg(P, 8), caps=(False, False))
        P.tube((0.2 * s, 0.42, 0), (0.24 * s, 0.42, 0), 0.05, PAINT, n=seg(P, 8), caps=(False, True))
    P.tube((0, 0.38, -0.1), (0, 0.38, -0.2), 0.07, PAINT, n=seg(P, 10), caps=(False, False))     # pumper
    P.tube((0, 0.38, -0.2), (0, 0.38, -0.24), 0.075, PAINT, n=seg(P, 10), caps=(False, True))
    tint(P, s0, YELLOW)


@piece('bollard', 'kerbside', (140, 0), 800, 'bollard', place='kerb line or building line, 1.5 m apart')
def bollard(P):
    n = seg(P, 12)
    lathe_t(P, [(0.1, 0.0), (0.1, 0.6)], PAINT, n, DGREY, caps=(False, False))
    lathe_t(P, [(0.1, 0.6), (0.1, 0.68)], PAINT, n, WHITE, caps=(False, False))
    lathe_t(P, [(0.1, 0.68), (0.1, 0.84), (0.075, 0.92), (0.03, 0.95)], PAINT, n, DGREY)


@piece('trashCan', 'kerbside', (300, 0), 2000, 'trashCan', place='furniture zone near corners and stops')
def trash_can(P):
    n = seg(P, 14)
    lathe_t(P, [(0.3, 0.0), (0.31, 0.06), (0.3, 0.12), (0.3, 0.78)], PAINT, n, DGREEN, caps=(False, False))
    lathe_t(P, [(0.3, 0.78), (0.3, 0.82)], RUBBER, n, BLACK, caps=(False, False))   # the opening under the lid
    lathe_t(P, [(0.3, 0.82), (0.32, 0.84), (0.3, 0.87), (0.22, 0.97), (0.12, 1.02), (0.03, 1.04)], PAINT, n, DGREEN)


@piece('bench', 'kerbside', (300, 24), 2000, 'bench', place='furniture zone, seat (-Z) to the sidewalk or the street')
def bench(P):
    if P.far:
        blk(P, (-0.9, 0.0, -0.23), (0.9, 0.455, 0.12), TIMBER)
        obox(P, (0, 0.66, 0.16), (1.8, 0.4, 0.06), TIMBER, rx=0.2)
        return
    end = [(-0.23, 0.0), (-0.17, 0.0), (-0.17, 0.36), (0.08, 0.36), (0.10, 0.0), (0.16, 0.0), (0.26, 0.86), (0.21, 0.86),
           (0.12, 0.42), (-0.23, 0.42)]
    for x in (-0.78, 0.78):
        prism_x(P, end, x - 0.025, x + 0.025, IRON)
    for z in (-0.2, -0.07, 0.06):
        blk(P, (-0.9, 0.42, z - 0.05), (0.9, 0.455, z + 0.05), TIMBER, True)
    for y in (0.6, 0.76):
        obox(P, (0, y, 0.12 + (y - 0.42) * 0.2 - 0.03), (1.8, 0.1, 0.03), TIMBER, rx=0.2)


@piece('bikeRack', 'kerbside', (220, 0), 900, 'bikeRack', place='furniture zone, ring across the kerb (X along it)')
def bike_rack(P):
    hoop(P, (0, 0.78, 0), 0.3, 0.025, GALV, n=seg(P, 16), m=seg(P, 6), axis='z')
    P.lathe([(0.03, 0.0), (0.03, 0.48)], GALV, seg(P, 8), caps=(False, False))


@piece('bikeRackU', 'kerbside', (200, 0), 900, place='furniture zone, 0.9 m apart, U across the kerb or along it')
def bike_rack_u(P):
    pts = [(-0.3, 0.0, 0)] + [(-0.3 * math.cos(math.radians(a)), 0.6 + 0.3 * math.sin(math.radians(a)), 0)
                              for a in range(0, 181, 30)] + [(0.3, 0.0, 0)]
    P.sweep(pts, 0.024, GALV, n=seg(P, 8), caps=(False, False))


@piece('newsBox', 'kerbside', (150, 0), 1200, 'newsBox', place='furniture zone or against a wall; window (-Z) out')
def news_box(P):
    s0 = len(P.faces)
    blk(P, (-0.18, 0.0, -0.15), (0.18, 0.36, 0.15), PAINT)
    tint(P, s0, BLACK)
    s0 = len(P.faces)
    blk(P, (-0.25, 0.35, -0.21), (0.25, 1.09, 0.21), PAINT, True)
    blk(P, (-0.26, 1.08, -0.22), (0.26, 1.12, 0.22), PAINT, True)
    tint(P, s0, RED)
    P.face([(-0.19, 0.6, -0.212), (0.19, 0.6, -0.212), (0.19, 1.0, -0.212), (-0.19, 1.0, -0.212)], GLASS, toward=(0, 0, -1))
    s0 = len(P.faces)
    blk(P, (0.1, 0.99, -0.235), (0.22, 1.07, -0.21), PAINT, True)                    # coin box
    tint(P, s0, GREY)


@piece('mailbox', 'kerbside', (200, 24), 1500, 'mailbox', place='furniture zone near a corner; slot (-Z) to the '
       'sidewalk (neutral colour, no marks)')
def mailbox(P):
    k = seg(P, 8)
    arch = [(0.27 * math.cos(math.pi * i / k), 1.0 + 0.27 * math.sin(math.pi * i / k)) for i in range(k + 1)]
    prof = [(-0.27, 0.28), (0.27, 0.28)] + arch
    s0 = len(P.faces)
    P.prism(prof, 0.24, -0.24, PAINT)
    if not P.far:
        for x in (-0.25, 0.25):
            blk(P, (x - 0.02, 0.0, -0.23), (x + 0.02, 0.28, 0.23), PAINT, True)
        P.box((-0.15, 0.93, -0.26), (0.15, 0.97, -0.24), RUBBER)                         # the slot flap
    else:
        blk(P, (-0.27, 0.0, -0.23), (0.27, 0.28, 0.23), PAINT)
    tint(P, s0, (0.05, 0.06, 0.055))


@piece('meter', 'kerbside', (150, 0), 1000, 'meter', place='furniture zone, 0.6 m behind the kerb, one per stall; '
       'screen (-Z) to the sidewalk')
def meter(P):
    s0 = len(P.faces)
    P.lathe([(0.04, 0.0), (0.04, 1.09)], PAINT, seg(P, 8), caps=(False, False))
    blk(P, (-0.085, 1.09, -0.07), (0.085, 1.39, 0.07), PAINT, True)
    k = 6
    P.prism([(0.085 * math.cos(math.pi * i / k), 1.39 + 0.085 * math.sin(math.pi * i / k)) for i in range(k + 1)],
            0.07, -0.07, PAINT)
    tint(P, s0, GREY)
    s0 = len(P.faces)
    P.face([(-0.055, 1.245, -0.071), (0.055, 1.245, -0.071), (0.055, 1.315, -0.071), (-0.055, 1.315, -0.071)], LENS,
           toward=(0, 0, -1))
    tint(P, s0, (0.3, 0.6, 0.42))
    obox(P, (0, 1.5, 0.01), (0.16, 0.012, 0.12), GLASS, rx=0.35)                       # solar panel


@piece('payStation', 'kerbside', (150, 20), 1200, place='furniture zone, one per block face; screen (-Z) to the '
       'sidewalk')
def pay_station(P):
    s0 = len(P.faces)
    blk(P, (-0.25, 0.0, -0.2), (0.25, 0.05, 0.2), PAINT)                               # base plate
    P.prism_y([(-0.21, -0.16), (0.21, -0.16), (0.21, 0.16), (-0.21, 0.16)], 0.05, 1.45 + 0.17 * P.far, PAINT,
              caps=(False, True))
    if P.far:
        tint(P, s0, GREY)
        return
    prism_x(P, [(-0.2, 1.45), (0.18, 1.45), (0.18, 1.62), (-0.2, 1.52)], -0.22, 0.22, PAINT)   # sloped hood
    tint(P, s0, GREY)
    obox(P, (0, 1.6, 0.0), (0.4, 0.012, 0.32), GLASS, rx=0.26)                         # solar panel on the hood
    s0 = len(P.faces)
    P.face([(-0.13, 1.12, -0.161), (0.13, 1.12, -0.161), (0.13, 1.32, -0.161), (-0.13, 1.32, -0.161)], LENS,
           toward=(0, 0, -1))
    tint(P, s0, (0.3, 0.5, 0.6))
    blk(P, (-0.12, 0.88, -0.19), (0.12, 1.06, -0.16), RUBBER, True)                     # keypad and card slot block


def chair(P, x, z, d, frame=DGREEN, seat=(0.3, 0.18, 0.08)):
    """A bistro chair at (x, z), its back towards d (+1: +X, -1: -X)."""
    s0 = len(P.faces)
    for lx, lz in ((-0.17, -0.17), (0.17, -0.17), (0.17, 0.17), (-0.17, 0.17)):
        blk(P, (x + lx - 0.0125, 0.0, z + lz - 0.0125), (x + lx + 0.0125, 0.435, z + lz + 0.0125), PAINT)
    obox(P, (x + d * 0.2, 0.68, z), (0.025, 0.46, 0.4), PAINT, rz=-d * 0.12)
    tint(P, s0, frame)
    s0 = len(P.faces)
    blk(P, (x - 0.21, 0.435, z - 0.21), (x + 0.21, 0.465, z + 0.21), TIMBER, True)
    tint(P, s0, seat)


@piece('shelter', 'kerbside', (700, 60), 10000, 'shelter', place='at the stop, opening (-Z) to the kerb, 0.6 m '
       'behind it; glass in the piece (Street Glass)')
def shelter(P):
    if P.far:
        blk(P, (-2.03, 2.55, -0.74), (2.03, 2.68, 0.74), GALV)
        blk(P, (-1.95, 0.0, 0.66), (1.95, 2.55, 0.72), GLASS)
        blk(P, (1.995, 0.275, -0.6), (2.165, 2.225, 0.7), GALV)
        return
    for x in (-1.95, 0.0, 1.95):
        blk(P, (x - 0.04, 0.0, 0.64), (x + 0.04, 2.575, 0.72), GALV)
        blk(P, (x - 0.035, 2.565, -0.725), (x + 0.035, 2.635, 0.725), GALV, True)
    for z in (-0.7, 0.7):
        blk(P, (-2.03, 2.575, z - 0.035), (2.03, 2.665, z + 0.035), GALV, True)
    P.face([(-1.75, 2.545, -0.1), (1.75, 2.545, -0.1), (1.75, 2.545, 0.0), (-1.75, 2.545, 0.0)], LENS, toward=(0, -1, 0))
    blk(P, (1.995, 0.275, -0.6), (2.165, 2.225, 0.7), GALV, True)                       # ad box
    for x, d in ((1.994, -1), (2.166, 1)):                                              # its two poster faces
        P.face([(x, 0.4, -0.5), (x, 0.4, 0.6), (x, 2.1, 0.6), (x, 2.1, -0.5)], 'SignFace',
               lambda p, d=d: (((p[2] + 0.5) if d > 0 else (0.6 - p[2])) / 1.1, (p[1] - 0.4) / 1.7), toward=(d, 0, 0))
    blk(P, (-0.7, 0.44, 0.22), (1.1, 0.48, 0.62), GALV, True)                           # bench
    for x in (-0.6, 1.0):
        blk(P, (x - 0.025, 0.0, 0.45), (x + 0.025, 0.44, 0.55), GALV)
    blk(P, (-0.7, 0.82, 0.62), (1.1, 0.89, 0.66), GALV, True)
    for pts in ([(-1.9, 0.12, 0.68), (1.9, 0.12, 0.68), (1.9, 2.5, 0.68), (-1.9, 2.5, 0.68)],       # back wall
                [(-2.0, 0.12, -0.63), (-2.0, 0.12, 0.64), (-2.0, 2.5, 0.64), (-2.0, 2.5, -0.63)],     # end wall
                [(-2.02, 2.68, -0.73), (2.02, 2.68, -0.73), (2.02, 2.68, 0.73), (-2.02, 2.68, 0.73)]):  # roof
        card(P, pts, GLASS)


@piece('planter', 'kerbside', (120, 24), 1500, 'planter', place='furniture zone or building line; long side along '
       'the kerb')
def planter(P):
    blk(P, (-0.7, 0.0, -0.3), (0.7, 0.6, 0.3), CONC)
    if P.far:
        P.box((-0.62, 0.6, -0.25), (0.62, 1.15, 0.25), FOLIAGE)
        return
    s0 = len(P.faces)
    P.face([(-0.65, 0.602, -0.25), (0.65, 0.602, -0.25), (0.65, 0.602, 0.25), (-0.65, 0.602, 0.25)], CONC, toward=UP)
    tint(P, s0, SOIL)
    blob(P, (0, 0.85, 0), (0.62, 0.38, 0.27), FOLIAGE, nu=10, nv=5, seed=3)


@piece('pot', 'frontage', (220, 0), 1500, 'pot', place='building line, beside doors')
def pot(P):
    n = seg(P, 12)
    lathe_t(P, [(0.2, 0.0), (0.26, 0.02), (0.29, 0.62), (0.31, 0.64), (0.31, 0.68)], CONC, n, (0.13, 0.13, 0.135),
            caps=(False, False))
    s0 = len(P.faces)
    P.lathe([(0.31, 0.68), (0.27, 0.68), (0.27, 0.66)], CONC, n, caps=(False, True))
    tint(P, s0, SOIL)
    blob(P, (0, 1.02, 0), (0.34, 0.42, 0.34), FOLIAGE, nu=8, nv=5, seed=5)


# ---------------------------------------------------------------- frontage
@piece('aframe', 'frontage', (80, 0), 600, 'aframe', place='building line or furniture zone; boards face +-Z')
def aframe(P):
    for s in (-1, 1):
        prof = [(s * 0.19 - 0.014, 0.0), (s * 0.19 + 0.014, 0.0), (s * 0.015 + 0.014, 0.92), (s * 0.015 - 0.014, 0.92)]
        s0 = len(P.faces)
        prism_x(P, prof, -0.31, 0.31, PAINT)
        tint(P, s0, (0.25, 0.12, 0.05))
        s0 = len(P.faces)
        zf = lambda y: s * (0.19 - 0.175 * y / 0.92 + 0.0155)
        P.face([(-0.25, 0.15, zf(0.15)), (0.25, 0.15, zf(0.15)), (0.25, 0.82, zf(0.82)), (-0.25, 0.82, zf(0.82))], PAINT,
               toward=(0, 0.2, s))
        tint(P, s0, (0.02, 0.035, 0.03))
    blk(P, (-0.3, 0.9, -0.03), (0.3, 0.93, 0.03), GALV, True)


@piece('cafeSet', 'frontage', (300, 0), 2500, 'cafeSet', place='building line or café zone; chairs along X')
def cafe_set(P):
    P.lathe([(0.22, 0.0), (0.2, 0.02), (0.04, 0.05), (0.03, 0.72)], IRON, seg(P, 10))
    P.lathe([(0.34, 0.72), (0.35, 0.74), (0.34, 0.765)], GALV, seg(P, 14))
    for d in (-1, 1):
        chair(P, d * 0.62, 0.0, d)


@piece('cafeUmbrella', 'frontage', (400, 30), 3500, place='café zone in front of a restaurant; table and two chairs '
       'under a 2.7 m umbrella')
def cafe_umbrella(P):
    n = seg(P, 8)
    canopy(P, 1.35, 2.05, 0.06, 2.45, PLASTIC, n, CREAM)
    P.lathe([(0.019, 0.0), (0.019, 2.5)], GALV, seg(P, 6))
    if P.far:
        P.lathe([(0.4, 0.0), (0.4, 0.74)], IRON, 4)
        return
    P.lathe([(0.25, 0.0), (0.04, 0.05), (0.03, 0.72)], IRON, 10)
    P.lathe([(0.4, 0.72), (0.4, 0.75)], TIMBER, 16)
    for d in (-1, 1):
        chair(P, d * 0.72, 0.0, d, frame=BLACK)


@piece('newsstand', 'frontage', (250, 24), 12000, place='wide sidewalks near corners, 3 m clear of the kerb line; '
       'service window (-Z) to the sidewalk')
def newsstand(P):
    s0 = len(P.faces)
    blk(P, (-1.5, 0.0, -0.9), (1.5, 2.4, 0.9), PAINT)
    blk(P, (-1.65, 2.4, -1.05), (1.65, 2.55, 1.05), PAINT, True)                         # roof slab
    tint(P, s0, DGREEN)
    if P.far:
        return
    s0 = len(P.faces)
    P.face([(-1.2, 0.95, -0.901), (1.2, 0.95, -0.901), (1.2, 2.05, -0.901), (-1.2, 2.05, -0.901)], RUBBER, toward=(0, 0, -1))
    tint(P, s0, (0.08, 0.07, 0.06))                                                    # the open window
    s0 = len(P.faces)
    blk(P, (-1.25, 0.9, -1.15), (1.25, 0.96, -0.9), PAINT, True)                        # counter
    obox(P, (0, 2.2, -1.15), (2.6, 0.03, 0.55), PAINT, rx=-0.35)                        # awning flap
    tint(P, s0, DGREEN)
    for d in (-1, 1):                                                                   # magazine boards on the ends
        x = 1.501 * d
        P.face([(x, 0.5, -0.7), (x, 0.5, 0.7), (x, 2.1, 0.7), (x, 2.1, -0.7)], 'SignFace',
               lambda p, d=d: (((p[2] + 0.7) if d < 0 else (0.7 - p[2])) / 1.4, (p[1] - 0.5) / 1.6), toward=(d, 0, 0))


@piece('bikeDock', 'frontage', (80, 0), 800, place='a row along the kerb, docks every 0.75 m, heads (-Z) to the street',
       kind='module', L=0.75)
def bike_dock(P):
    s0 = len(P.faces)
    blk(P, (0.0, 0.0, -0.12), (0.75, 0.08, 0.12), GALV)
    blk(P, (0.3, 0.08, -0.07), (0.45, 0.72, 0.07), PLASTIC)
    obox(P, (0.375, 0.8, -0.05), (0.16, 0.22, 0.2), PLASTIC, rx=-0.4)
    tint(P, s0, GREY)


@piece('bikeDockKiosk', 'frontage', (100, 24), 1500, place='one per bike-share row, map panel (-Z) to the sidewalk')
def bike_dock_kiosk(P):
    s0 = len(P.faces)
    blk(P, (-0.3, 0.0, -0.175), (0.3, 2.1, 0.175), PAINT)
    tint(P, s0, GREY)
    obox(P, (0, 2.2, 0.0), (0.6, 0.02, 0.4), GLASS, rx=0.3)                             # solar panel
    if P.far:
        return
    plate(P, 0.5, 0.9, (0, 1.45, 0.178), t=0.002, back_sign=False)                       # map panel behind
    s0 = len(P.faces)
    P.face([(-0.12, 1.15, -0.176), (0.12, 1.15, -0.176), (0.12, 1.32, -0.176), (-0.12, 1.32, -0.176)], LENS,
           toward=(0, 0, -1))
    tint(P, s0, (0.3, 0.5, 0.6))


@piece('treeGrate', 'frontage', (80, 0), 600, place='furniture zone, the tree at its centre; top flush with the '
       'sidewalk (15 mm proud)')
def tree_grate(P):
    n, y = 16, 0.015
    outer = []
    for i in range(n):
        a = 2 * math.pi * i / n + math.pi / 4
        c, s = math.cos(a), math.sin(a)
        k = 0.61 / max(abs(c), abs(s))
        outer.append((k * c, y, k * s))
    inner = [(0.28 * math.cos(2 * math.pi * i / n + math.pi / 4), y, 0.28 * math.sin(2 * math.pi * i / n + math.pi / 4))
             for i in range(n)]
    P.grid([outer + outer[:1], inner + inner[:1]], IRON, lambda p: (p[0], p[2]), toward=UP)
    P.prism_y([(-0.61, -0.61), (0.61, -0.61), (0.61, 0.61), (-0.61, 0.61)], 0.0, y, IRON, caps=(False, False))
    s0 = len(P.faces)
    P.face([(x, 0.0, z) for x, _, z in inner], CONC, toward=UP)                          # the soil in the opening
    tint(P, s0, SOIL)


@piece('treeGuard', 'frontage', (300, 0), 1500, place='on a tree grate, round the trunk')
def tree_guard(P):
    for i in range(8):
        a = 2 * math.pi * i / 8
        P.tube((0.3 * math.cos(a), 0.0, 0.3 * math.sin(a)), (0.3 * math.cos(a), 1.5, 0.3 * math.sin(a)), 0.012, IRON,
               n=4, caps=(False, True))
    for y in (0.75, 1.488):
        hoop(P, (0, y, 0), 0.3, 0.012, IRON, n=12, m=4)
