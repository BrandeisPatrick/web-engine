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

from kit import (BLACK, CREAM, DGREEN, DGREY, GREEN, GREY, RED, UP, WHITE, YELLOW, beam, bezel, blk, blob, bolt, card, cbox, cext,
                 crect, hoop, inset, lathe_up, obox, piece, plate, prism_x, regular, ribbed, screw, seg, shrub, slat, tint, turned)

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


# ---------------------------------------------------------------- near levels
def bolts(P, pts, r=0.01, mat=GALV, h=None):
    """Hex bolt heads standing up from the points."""
    for p in pts:
        bolt(P, p, UP, r, mat, h=h)


def hydrant_near(P):
    """Dry-barrel hydrant: breakaway ground flange and its bolts, barrel with a bead, the nozzle section, the bonnet
    flange and bolts, a domed bonnet with a weather shield and a pentagonal operating nut, two hose nozzles and the
    pumper with threaded collars and capped ends with their own nuts."""
    n = 20
    s0 = len(P.faces)
    P.lathe([(0.165, 0.0), (0.165, 0.035), (0.158, 0.042), (0.128, 0.05), (0.12, 0.06), (0.126, 0.066), (0.126, 0.094),
             (0.116, 0.1), (0.11, 0.13), (0.11, 0.3), (0.116, 0.305), (0.116, 0.315), (0.11, 0.32), (0.114, 0.35),
             (0.126, 0.38), (0.128, 0.47), (0.12, 0.5), (0.12, 0.52), (0.148, 0.526), (0.152, 0.534), (0.152, 0.6),
             (0.148, 0.61)], PAINT, n, caps=(False, False))
    bolts(P, [(0.145 * math.cos(a), 0.036, 0.145 * math.sin(a)) for a in (math.pi / 8 + math.pi / 4 * i for i in range(8))],
          0.011, PAINT)
    for s in (-1, 1):                                                        # hose nozzles: boss, collar, cap, nut
        turned(P, [(0.05, 0.1), (0.05, 0.16), (0.044, 0.165), (0.044, 0.19), (0.052, 0.193), (0.052, 0.225),
                   (0.046, 0.235)], (0, 0.42, 0), (s, 0, 0), PAINT, 16)
        turned(P, [(0.022, 0.234), (0.022, 0.252), (0.017, 0.255)], (0, 0.42, 0), (s, 0, 0), PAINT, 5)
    turned(P, [(0.072, 0.1), (0.072, 0.165), (0.066, 0.17), (0.066, 0.195), (0.078, 0.198), (0.078, 0.228),
               (0.07, 0.236)], (0, 0.38, 0), (0, 0, -1), PAINT, 20)
    turned(P, [(0.03, 0.235), (0.03, 0.256), (0.024, 0.259)], (0, 0.38, 0), (0, 0, -1), PAINT, 5)
    tint(P, s0, YELLOW)
    s0 = len(P.faces)
    P.lathe([(0.148, 0.61), (0.13, 0.616), (0.12, 0.64), (0.114, 0.69), (0.1, 0.74), (0.08, 0.78), (0.06, 0.805),
             (0.045, 0.82)], PAINT, n, caps=(False, False))
    bolts(P, [(0.138 * math.cos(a), 0.605, 0.138 * math.sin(a)) for a in (math.pi / 6 * (2 * i + 1) for i in range(6))],
          0.01, PAINT)
    P.lathe([(0.045, 0.82), (0.056, 0.822), (0.056, 0.832), (0.03, 0.838)], PAINT, n, caps=(False, False))
    P.lathe([(0.03, 0.836), (0.03, 0.884), (0.024, 0.89)], PAINT, 5)
    tint(P, s0, RED)


def bollard_near(P):
    n = 24
    lathe_t(P, [(0.103, 0.0), (0.103, 0.012), (0.1, 0.018), (0.1, 0.3), (0.1, 0.6)], PAINT, n, DGREY, caps=(False, False))
    lathe_t(P, [(0.1, 0.6), (0.1015, 0.602), (0.1015, 0.678), (0.1, 0.68)], PAINT, n, WHITE, caps=(False, False))
    lathe_t(P, [(0.1, 0.68), (0.1, 0.835), (0.103, 0.84), (0.103, 0.848), (0.097, 0.856), (0.088, 0.885), (0.074, 0.91),
                (0.054, 0.932), (0.03, 0.946), (0.012, 0.95)], PAINT, n, DGREY)


def trash_can_near(P):
    """Slatted steel receptacle: a base ring, two banks of vertical slats either side of a hoop, the top band, the dark
    opening under a domed lid with a rolled rim."""
    n = 28
    lathe_t(P, [(0.3, 0.0), (0.312, 0.008), (0.312, 0.05), (0.3, 0.058), (0.3, 0.118), (0.286, 0.12)], PAINT, n, DGREEN,
            caps=(False, False))
    s0 = len(P.faces)
    for y0, y1 in ((0.12, 0.42), (0.48, 0.74)):
        ribbed(P, [(0.3, y0), (0.3, (y0 + y1) / 2), (0.3, y1)], PAINT, 30, 0.045)
    tint(P, s0, DGREEN)
    lathe_t(P, [(0.286, 0.42), (0.306, 0.424), (0.306, 0.476), (0.286, 0.48)], PAINT, n, DGREEN, caps=(False, False))
    lathe_t(P, [(0.286, 0.74), (0.306, 0.744), (0.306, 0.786), (0.28, 0.79)], PAINT, n, DGREEN, caps=(False, False))
    lathe_t(P, [(0.28, 0.79), (0.28, 0.825)], RUBBER, n, BLACK, caps=(False, False))
    lathe_t(P, [(0.27, 0.82), (0.3, 0.814), (0.322, 0.822), (0.326, 0.838), (0.32, 0.854), (0.302, 0.872), (0.262, 0.93),
                (0.22, 0.968), (0.17, 0.998), (0.12, 1.018), (0.06, 1.034), (0.02, 1.04)], PAINT, n, DGREEN)


def bench_near(P):
    """Cast iron ends on foot pads with anchor bolts; five seat and four back boards with chamfered edges, screwed
    down over the ends."""
    end = [(-0.23, 0.0), (-0.17, 0.0), (-0.17, 0.36), (0.08, 0.36), (0.10, 0.0), (0.16, 0.0), (0.26, 0.86), (0.21, 0.86),
           (0.12, 0.42), (-0.23, 0.42)]
    for x in (-0.78, 0.78):
        prism_x(P, end, x - 0.025, x + 0.025, IRON)
        for z0, z1 in ((-0.24, -0.16), (0.09, 0.17)):
            cbox(P, (x - 0.05, 0.0, z0), (x + 0.05, 0.014, z1), IRON, r=0.004)
            bolts(P, [(x + s * 0.037, 0.014, (z0 + z1) / 2) for s in (-1, 1)], 0.008, GALV, h=0.006)
    for z in (-0.2, -0.13, -0.06, 0.01, 0.08):
        slat(P, -0.9, 0.9, (z, 0.4375), 0.062, 0.035, TIMBER, r=0.005)
        for x in (-0.78, 0.78):
            screw(P, (x, 0.455, z), UP, 0.0065, GALV)
    ang = math.atan2(0.44, 0.09)
    nz, ny = -math.sin(ang), math.cos(ang)                                  # the back boards' front face normal
    for y in (0.53, 0.62, 0.71, 0.8):
        c = (0.12 + (y - 0.42) * 0.09 / 0.44 - 0.0175 - 0.004, y)
        slat(P, -0.9, 0.9, c, 0.075, 0.035, TIMBER, ang=ang, r=0.005)
        for x in (-0.78, 0.78):
            screw(P, (x, y + ny * 0.0175, c[0] + nz * 0.0175), (0, ny, nz), 0.0065, GALV)


def bike_rack_near(P):
    hoop(P, (0, 0.78, 0), 0.3, 0.025, GALV, n=36, m=8, axis='z')
    P.lathe([(0.058, 0.0), (0.058, 0.008), (0.036, 0.012), (0.03, 0.03), (0.03, 0.455), (0.034, 0.46), (0.034, 0.485)],
            GALV, 16, caps=(False, False))
    bolts(P, [(0.045 * math.cos(a), 0.008, 0.045 * math.sin(a)) for a in (math.pi / 2 + 2 * math.pi / 3 * i for i in range(3))],
          0.008, GALV, h=0.006)


def bike_rack_u_near(P):
    pts = [(-0.3, 0.008, 0)] + [(-0.3 * math.cos(math.radians(a)), 0.6 + 0.3 * math.sin(math.radians(a)), 0)
                                for a in range(0, 181, 10)] + [(0.3, 0.008, 0)]
    P.sweep(pts, 0.024, GALV, n=14, caps=(False, False))
    for x in (-0.3, 0.3):                                                    # surface-mount flanges
        cbox(P, (x - 0.05, 0.0, -0.05), (x + 0.05, 0.01, 0.05), GALV, r=0.004)
        bolts(P, [(x - 0.035, 0.01, -0.035), (x + 0.035, 0.01, 0.035)], 0.008, GALV, h=0.006)


def news_box_near(P):
    """Coin-op news rack: a pedestal on a bolted plate, the box with chamfered edges, a door with a framed window over
    the day's paper, a pull handle, a hinge along its top and the coin box with its slot and return button."""
    s0 = len(P.faces)
    cbox(P, (-0.2, 0.0, -0.17), (0.2, 0.012, 0.17), PAINT, r=0.004)
    cbox(P, (-0.18, 0.012, -0.15), (0.18, 0.36, 0.15), PAINT, r=0.01, top=False)
    bolts(P, [(sx * 0.17, 0.012, sz * 0.14) for sx in (-1, 1) for sz in (-1, 1)], 0.008, GALV, h=0.006)
    tint(P, s0, BLACK)
    s0 = len(P.faces)
    cbox(P, (-0.25, 0.35, -0.21), (0.25, 1.09, 0.21), PAINT, r=0.012, bottom=True)
    cbox(P, (-0.26, 1.08, -0.22), (0.26, 1.12, 0.22), PAINT, r=0.008, bottom=True)
    bezel(P, (0, 0.73, -0.21), (0.47, 0.66), (0.38, 0.36), 0.009, PAINT, r=0.003)          # the door, its window
    P.tube((-0.21, 1.064, -0.214), (0.21, 1.064, -0.214), 0.008, PAINT, n=8)              # hinge
    tint(P, s0, RED)
    s0 = len(P.faces)
    P.face([(-0.19, 0.55, -0.2115), (0.19, 0.55, -0.2115), (0.19, 0.91, -0.2115), (-0.19, 0.91, -0.2115)], PLASTIC,
           toward=(0, 0, -1))
    tint(P, s0, (0.62, 0.61, 0.58))                                                    # the paper behind the glass
    P.face([(-0.19, 0.55, -0.216), (0.19, 0.55, -0.216), (0.19, 0.91, -0.216), (-0.19, 0.91, -0.216)], GLASS,
           toward=(0, 0, -1))
    s0 = len(P.faces)
    P.sweep([(-0.06, 0.5, -0.218), (-0.06, 0.5, -0.24), (0.06, 0.5, -0.24), (0.06, 0.5, -0.218)], 0.007, GALV, n=8,
            caps=(False, False))
    cbox(P, (0.1, 0.985, -0.236), (0.22, 1.072, -0.215), PAINT, r=0.005, bottom=True)        # coin box
    tint(P, s0, GREY)
    s0 = len(P.faces)
    P.face([(0.14, 1.045, -0.2365), (0.18, 1.045, -0.2365), (0.18, 1.051, -0.2365), (0.14, 1.051, -0.2365)], RUBBER,
           toward=(0, 0, -1))
    turned(P, [(0.009, 0.0), (0.009, 0.006), (0.006, 0.008)], (0.16, 1.01, -0.236), (0, 0, -1), GALV, 10)
    tint(P, s0, (0.03, 0.03, 0.03))


def mailbox_near(P):
    """Street collection box (no marks): arched body with chamfered ends, side legs on bolted feet, the pull-down chute
    with its handle under a dark slot, the front door with hinges and a lock."""
    k = 16
    prof = [(-0.27, 0.28), (0.27, 0.28)] + [(0.27 * math.cos(math.pi * i / k), 1.0 + 0.27 * math.sin(math.pi * i / k))
                                            for i in range(k + 1)]
    s0 = len(P.faces)
    cext(P, prof, 0.24, -0.24, PAINT, axis='z', r=0.01)
    for x in (-0.25, 0.25):
        cbox(P, (x - 0.02, 0.0, -0.23), (x + 0.02, 0.285, 0.23), PAINT, r=0.005)
        for z in (-0.2, 0.2):
            cbox(P, (x - 0.045, 0.0, z - 0.035), (x + 0.045, 0.012, z + 0.035), PAINT, r=0.004)
            bolt(P, (x + 0.03 * (1 if x > 0 else -1), 0.012, z), UP, 0.008, GALV, h=0.006)
    cbox(P, (-0.17, 0.86, -0.262), (0.17, 0.985, -0.239), PAINT, r=0.01, bottom=True)          # chute
    P.sweep([(-0.12, 0.93, -0.262), (-0.12, 0.93, -0.278), (0.12, 0.93, -0.278), (0.12, 0.93, -0.262)], 0.009, PAINT, n=8,
            caps=(False, False))
    cbox(P, (-0.22, 0.33, -0.247), (0.22, 0.8, -0.238), PAINT, r=0.004, bottom=True)          # door
    for y in (0.4, 0.73):
        P.tube((-0.226, y - 0.03, -0.244), (-0.226, y + 0.03, -0.244), 0.007, PAINT, n=8)
    turned(P, [(0.014, 0.0), (0.014, 0.008), (0.011, 0.011)], (0.17, 0.74, -0.247), (0, 0, -1), GALV, 12)
    tint(P, s0, (0.05, 0.06, 0.055))
    s0 = len(P.faces)
    P.box((-0.15, 0.985, -0.252), (0.15, 0.997, -0.24), RUBBER)                              # the slot
    tint(P, s0, BLACK)


def meter_near(P):
    """Single-space meter: a post on a bolted flange with a collar, the head with a domed top, a darker face plate with
    the screen in a bezel, four keys, card and coin slots, the solar panel in its frame."""
    s0 = len(P.faces)
    P.lathe([(0.06, 0.0), (0.06, 0.008), (0.044, 0.012), (0.04, 0.03), (0.04, 0.55), (0.04, 1.05), (0.046, 1.055),
             (0.046, 1.09)], PAINT, 16, caps=(False, False))
    bolts(P, [(0.05 * math.cos(a), 0.008, 0.05 * math.sin(a)) for a in (math.pi / 2 + 2 * math.pi / 3 * i for i in range(3))],
          0.008, PAINT, h=0.006)
    cbox(P, (-0.085, 1.09, -0.07), (0.085, 1.39, 0.07), PAINT, r=0.012, bottom=True, top=False)
    k = 10
    cext(P, [(-0.085, 1.39), (0.085, 1.39)] + [(0.085 * math.cos(math.pi * i / k), 1.39 + 0.085 * math.sin(math.pi * i / k))
                                               for i in range(1, k)], 0.07, -0.07, PAINT, axis='z', r=0.008)
    tint(P, s0, GREY)
    s0 = len(P.faces)
    cbox(P, (-0.074, 1.11, -0.0745), (0.074, 1.37, -0.068), PAINT, r=0.004)
    tint(P, s0, (0.12, 0.125, 0.13))
    s0 = len(P.faces)
    bezel(P, (0, 1.28, -0.0745), (0.13, 0.09), (0.11, 0.07), 0.003, PAINT, r=0.001)
    for i in range(4):
        P.box((-0.045 + 0.03 * i - 0.01, 1.205, -0.08), (-0.045 + 0.03 * i + 0.01, 1.221, -0.0745), PAINT, caps=(False, True))
    tint(P, s0, (0.03, 0.03, 0.03))
    s0 = len(P.faces)
    P.face([(-0.055, 1.245, -0.0748), (0.055, 1.245, -0.0748), (0.055, 1.315, -0.0748), (-0.055, 1.315, -0.0748)], LENS,
           toward=(0, 0, -1))
    tint(P, s0, (0.3, 0.6, 0.42))
    s0 = len(P.faces)
    for x0, x1, y in ((-0.03, 0.03, 1.165), (0.035, 0.05, 1.345)):
        P.face([(x0, y - 0.003, -0.0748), (x1, y - 0.003, -0.0748), (x1, y + 0.003, -0.0748), (x0, y + 0.003, -0.0748)],
               RUBBER, toward=(0, 0, -1))
    obox(P, (0, 1.5, 0.01), (0.17, 0.01, 0.13), PAINT, rx=0.35)
    tint(P, s0, BLACK)
    obox(P, (0, 1.5 + 0.94 * 0.0055, 0.01 + 0.343 * 0.0055), (0.155, 0.002, 0.115), GLASS, rx=0.35)


def pay_station_near(P):
    """Multi-space pay station: bolted base plate, the cabinet with chamfered edges and a door panel, a sloped hood with
    its solar panel, the screen in a bezel, a keypad of twelve keys, card, coin and receipt slots, a lock."""
    s0 = len(P.faces)
    cbox(P, (-0.25, 0.0, -0.2), (0.25, 0.05, 0.2), PAINT, r=0.008)
    bolts(P, [(sx * 0.215, 0.05, sz * 0.165) for sx in (-1, 1) for sz in (-1, 1)], 0.01, GALV, h=0.008)
    cbox(P, (-0.21, 0.05, -0.16), (0.21, 1.45, 0.16), PAINT, r=0.015, top=False)
    cext(P, [(-0.2, 1.45), (0.18, 1.45), (0.18, 1.62), (-0.2, 1.52)], -0.22, 0.22, PAINT, r=0.01)
    cbox(P, (-0.19, 0.14, -0.167), (0.19, 1.4, -0.159), PAINT, r=0.004)                     # door panel
    tint(P, s0, GREY)
    s0 = len(P.faces)
    obox(P, (0, 1.5758, -0.0115), (0.41, 0.01, 0.35), PAINT, rx=-0.257)
    cbox(P, (-0.12, 0.88, -0.19), (0.12, 1.06, -0.166), PAINT, r=0.008)                     # keypad housing
    bezel(P, (0, 1.22, -0.167), (0.29, 0.23), (0.26, 0.2), 0.005, PAINT, r=0.0015)
    for i in range(3):
        for j in range(4):
            x, y = -0.05 + 0.05 * i, 0.9 + 0.035 * j
            P.box((x - 0.016, y - 0.011, -0.196), (x + 0.016, y + 0.011, -0.19), GALV, caps=(False, True))
    for x0, x1, y in ((0.04, 0.1, 1.02), (-0.1, -0.04, 1.02), (-0.07, 0.07, 0.75)):
        P.face([(x0, y - 0.004, -0.1675), (x1, y - 0.004, -0.1675), (x1, y + 0.004, -0.1675), (x0, y + 0.004, -0.1675)],
               RUBBER, toward=(0, 0, -1))
    turned(P, [(0.012, 0.0), (0.012, 0.008), (0.009, 0.01)], (0.15, 0.3, -0.167), (0, 0, -1), GALV, 10)
    tint(P, s0, DGREY)
    obox(P, (0, 1.5811, -0.0129), (0.39, 0.002, 0.33), GLASS, rx=-0.257)
    s0 = len(P.faces)
    P.face([(-0.13, 1.12, -0.1675), (0.13, 1.12, -0.1675), (0.13, 1.32, -0.1675), (-0.13, 1.32, -0.1675)], LENS,
           toward=(0, 0, -1))
    tint(P, s0, (0.3, 0.5, 0.6))


def planter_near(P):
    """Precast planter: a recessed plinth, the body with chamfered edges, a coping round the soil, a shrub of five
    lumps in two greens."""
    cbox(P, (-0.68, 0.0, -0.28), (0.68, 0.05, 0.28), CONC, r=0.005, top=False)
    cbox(P, (-0.7, 0.05, -0.3), (0.7, 0.55, 0.3), CONC, r=0.012, bottom=True, top=False)
    q = crect(-0.71, -0.31, 0.71, 0.31, 0.012)
    P.loft([[(x, y, z) for x, z in ring] for ring, y in ((crect(-0.7, -0.3, 0.7, 0.3, 0.012), 0.55), (q, 0.55), (q, 0.592), (inset(q, 0.008), 0.6),
                                                          (inset(q, 0.05), 0.6), (inset(q, 0.05), 0.585))],
           CONC, caps=(False, True), smooth=60)
    tint(P, len(P.faces) - 1, SOIL)
    shrub(P, (0, 0.85, 0), (0.62, 0.36, 0.26), 3)


def pot_near(P):
    n = 24
    lathe_t(P, [(0.2, 0.0), (0.22, 0.004), (0.245, 0.02), (0.29, 0.6), (0.312, 0.62),
                (0.318, 0.64), (0.316, 0.668), (0.308, 0.68), (0.29, 0.682), (0.278, 0.676), (0.276, 0.66)], CONC, n,
            (0.13, 0.13, 0.135))
    tint(P, len(P.faces) - 1, SOIL)                                        # the cap: the soil
    shrub(P, (0, 1.02, 0), (0.34, 0.42, 0.34), 5)


# ---------------------------------------------------------------- kerbside
@piece('hydrant', 'kerbside', (500, 0), 2500, 'hydrant', place='furniture zone, 0.5-0.6 m behind the kerb face; '
       'pumper (-Z) to the street')
def hydrant(P):
    if P.near:
        return hydrant_near(P)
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
    if P.near:
        return bollard_near(P)
    n = seg(P, 12)
    lathe_t(P, [(0.1, 0.0), (0.1, 0.6)], PAINT, n, DGREY, caps=(False, False))
    lathe_t(P, [(0.1, 0.6), (0.1, 0.68)], PAINT, n, WHITE, caps=(False, False))
    lathe_t(P, [(0.1, 0.68), (0.1, 0.84), (0.075, 0.92), (0.03, 0.95)], PAINT, n, DGREY)


@piece('trashCan', 'kerbside', (300, 0), 2000, 'trashCan', place='furniture zone near corners and stops')
def trash_can(P):
    if P.near:
        return trash_can_near(P)
    n = seg(P, 14)
    lathe_t(P, [(0.3, 0.0), (0.31, 0.06), (0.3, 0.12), (0.3, 0.78)], PAINT, n, DGREEN, caps=(False, False))
    lathe_t(P, [(0.3, 0.78), (0.3, 0.82)], RUBBER, n, BLACK, caps=(False, False))   # the opening under the lid
    lathe_t(P, [(0.3, 0.82), (0.32, 0.84), (0.3, 0.87), (0.22, 0.97), (0.12, 1.02), (0.03, 1.04)], PAINT, n, DGREEN)


@piece('bench', 'kerbside', (300, 60), 2000, 'bench', place='furniture zone, seat (-Z) to the sidewalk or the street')
def bench(P):
    if P.near:
        return bench_near(P)
    end = [(-0.23, 0.0), (-0.17, 0.0), (-0.17, 0.36), (0.08, 0.36), (0.10, 0.0), (0.16, 0.0), (0.26, 0.86), (0.21, 0.86),
           (0.12, 0.42), (-0.23, 0.42)]
    if P.far:                                       # the ends as one face each way, the seat, the back: 54 triangles
        for x in (-0.78, 0.78):
            P.plate([(x, y, z) for z, y in end], IRON)
        blk(P, (-0.9, 0.42, -0.231), (0.9, 0.455, 0.111), TIMBER)
        obox(P, (0, 0.665, 0.149), (1.8, 0.36, 0.035), TIMBER, rx=0.2)
        return
    for x in (-0.78, 0.78):
        prism_x(P, end, x - 0.025, x + 0.025, IRON)
    for z in (-0.2, -0.13, -0.06, 0.01, 0.08):                              # the near level's boards
        blk(P, (-0.9, 0.42, z - 0.031), (0.9, 0.455, z + 0.031), TIMBER, True)
    for y in (0.53, 0.62, 0.71, 0.8):
        obox(P, (0, y, 0.12 + (y - 0.42) * 0.09 / 0.44 - 0.0215), (1.8, 0.075, 0.035), TIMBER, rx=0.2)


@piece('bikeRack', 'kerbside', (220, 0), 900, 'bikeRack', place='furniture zone, ring across the kerb (X along it)')
def bike_rack(P):
    if P.near:
        return bike_rack_near(P)
    hoop(P, (0, 0.78, 0), 0.3, 0.025, GALV, n=seg(P, 16), m=seg(P, 6), axis='z')
    P.lathe([(0.03, 0.0), (0.03, 0.48)], GALV, seg(P, 8), caps=(False, False))


@piece('bikeRackU', 'kerbside', (200, 0), 900, place='furniture zone, 0.9 m apart, U across the kerb or along it')
def bike_rack_u(P):
    if P.near:
        return bike_rack_u_near(P)
    pts = [(-0.3, 0.0, 0)] + [(-0.3 * math.cos(math.radians(a)), 0.6 + 0.3 * math.sin(math.radians(a)), 0)
                              for a in range(0, 181, 30)] + [(0.3, 0.0, 0)]
    P.sweep(pts, 0.024, GALV, n=seg(P, 8), caps=(False, False))


@piece('newsBox', 'kerbside', (150, 0), 1200, 'newsBox', place='furniture zone or against a wall; window (-Z) out')
def news_box(P):
    if P.near:
        return news_box_near(P)
    s0 = len(P.faces)
    blk(P, (-0.18, 0.0, -0.15), (0.18, 0.36, 0.15), PAINT)
    tint(P, s0, BLACK)
    s0 = len(P.faces)
    blk(P, (-0.25, 0.35, -0.21), (0.25, 1.09, 0.21), PAINT, True)
    blk(P, (-0.26, 1.08, -0.22), (0.26, 1.12, 0.22), PAINT, True)
    tint(P, s0, RED)
    s0 = len(P.faces)
    P.face([(-0.19, 0.55, -0.2115), (0.19, 0.55, -0.2115), (0.19, 0.91, -0.2115), (-0.19, 0.91, -0.2115)], PLASTIC,
           toward=(0, 0, -1))
    tint(P, s0, (0.62, 0.61, 0.58))                                                    # the paper behind the glass
    P.face([(-0.19, 0.55, -0.216), (0.19, 0.55, -0.216), (0.19, 0.91, -0.216), (-0.19, 0.91, -0.216)], GLASS,
           toward=(0, 0, -1))
    s0 = len(P.faces)
    blk(P, (0.1, 0.99, -0.235), (0.22, 1.07, -0.21), PAINT, True)                    # coin box
    tint(P, s0, GREY)


@piece('mailbox', 'kerbside', (200, 48), 1500, 'mailbox', place='furniture zone near a corner; slot (-Z) to the '
       'sidewalk (neutral colour, no marks)')
def mailbox(P):
    if P.near:
        return mailbox_near(P)
    k = seg(P, 8)
    arch = [(0.27 * math.cos(math.pi * i / k), 1.0 + 0.27 * math.sin(math.pi * i / k)) for i in range(k + 1)]
    prof = [(-0.27, 0.28), (0.27, 0.28)] + arch
    s0 = len(P.faces)
    P.prism(prof, 0.24, -0.24, PAINT)
    for x in (-0.25, 0.25):
        blk(P, (x - 0.02, 0.0, -0.23), (x + 0.02, 0.28, 0.23), PAINT, True)
    if not P.far:
        P.box((-0.15, 0.93, -0.26), (0.15, 0.97, -0.24), RUBBER)                         # the slot flap
    tint(P, s0, (0.05, 0.06, 0.055))


@piece('meter', 'kerbside', (150, 0), 1000, 'meter', place='furniture zone, 0.6 m behind the kerb, one per stall; '
       'screen (-Z) to the sidewalk')
def meter(P):
    if P.near:
        return meter_near(P)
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


@piece('payStation', 'kerbside', (150, 28), 1200, place='furniture zone, one per block face; screen (-Z) to the '
       'sidewalk')
def pay_station(P):
    if P.near:
        return pay_station_near(P)
    s0 = len(P.faces)
    blk(P, (-0.25, 0.0, -0.2), (0.25, 0.05, 0.2), PAINT)                               # base plate
    P.prism_y([(-0.21, -0.16), (0.21, -0.16), (0.21, 0.16), (-0.21, 0.16)], 0.05, 1.45 + 0.17 * P.far, PAINT,
              caps=(False, True))
    if P.far:                                       # the solar panel and the screen as faces
        tint(P, s0, GREY)
        P.face([(-0.2, 1.621, -0.16), (0.2, 1.621, -0.16), (0.2, 1.621, 0.16), (-0.2, 1.621, 0.16)], GLASS, toward=UP)
        s0 = len(P.faces)
        P.face([(-0.13, 1.12, -0.161), (0.13, 1.12, -0.161), (0.13, 1.32, -0.161), (-0.13, 1.32, -0.161)], LENS,
               toward=(0, 0, -1))
        tint(P, s0, (0.3, 0.5, 0.6))
        return
    prism_x(P, [(-0.2, 1.45), (0.18, 1.45), (0.18, 1.62), (-0.2, 1.52)], -0.22, 0.22, PAINT)   # sloped hood
    tint(P, s0, GREY)
    obox(P, (0, 1.5768, -0.0118), (0.4, 0.012, 0.34), GLASS, rx=-0.257)                # solar panel on the hood
    s0 = len(P.faces)
    P.face([(-0.13, 1.12, -0.161), (0.13, 1.12, -0.161), (0.13, 1.32, -0.161), (-0.13, 1.32, -0.161)], LENS,
           toward=(0, 0, -1))
    tint(P, s0, (0.3, 0.5, 0.6))
    blk(P, (-0.12, 0.88, -0.19), (0.12, 1.06, -0.16), RUBBER, True)                     # keypad and card slot block


def chair(P, x, z, d, frame=DGREEN, seat=(0.3, 0.18, 0.08)):
    """A bistro chair at (x, z), its back towards d (+1: +X, -1: -X)."""
    if P.near:
        return chair_near(P, x, z, d, frame, seat)
    s0 = len(P.faces)
    for lx, lz in ((-0.17, -0.17), (0.17, -0.17), (0.17, 0.17), (-0.17, 0.17)):
        blk(P, (x + lx - 0.015, 0.0, z + lz - 0.015), (x + lx + 0.015, 0.435, z + lz + 0.015), PAINT)
    for sz in (-1, 1):                                                     # the back posts
        beam(P, (x + d * 0.17, 0.435, z + sz * 0.17), (x + d * 0.235, 0.9, z + sz * 0.17), 0.03, 0.03, PAINT, r=0.0,
             caps=(False, True))
    tint(P, s0, frame)
    s0 = len(P.faces)
    blk(P, (x - 0.21, 0.435, z - 0.21), (x + 0.21, 0.465, z + 0.21), TIMBER, True)
    for y, post in ((0.62, 0.201), (0.72, 0.217), (0.82, 0.227)):          # three back slats
        obox(P, (x + d * (post - 0.016), y, z), (0.02, 0.07, 0.38), TIMBER, rz=-d * 0.1)
    tint(P, s0, seat)


def chair_near(P, x, z, d, frame, seat):
    """The bistro chair, near: round legs (the rear pair rising into the back posts), a seat frame of tube, five seat
    slats, three back slats, a ring of stretchers."""
    s0 = len(P.faces)
    for sz in (-1, 1):
        P.tube((x - d * 0.19, 0.0, z + sz * 0.19), (x - d * 0.17, 0.44, z + sz * 0.17), 0.011, PAINT, n=8, caps=(False, True))
        P.sweep([(x + d * 0.19, 0.0, z + sz * 0.19), (x + d * 0.17, 0.435, z + sz * 0.17), (x + d * 0.215, 0.7, z + sz * 0.17),
                 (x + d * 0.235, 0.9, z + sz * 0.17)], 0.011, PAINT, n=8, caps=(False, True))
    for a, b in (((-1, -1), (1, -1)), ((1, -1), (1, 1)), ((1, 1), (-1, 1)), ((-1, 1), (-1, -1))):
        P.tube((x + a[0] * 0.17, 0.428, z + a[1] * 0.17), (x + b[0] * 0.17, 0.428, z + b[1] * 0.17), 0.009, PAINT, n=6,
               caps=(False, False))
        P.tube((x + a[0] * 0.184, 0.13, z + a[1] * 0.184), (x + b[0] * 0.184, 0.13, z + b[1] * 0.184), 0.007, PAINT, n=6,
               caps=(False, False))
    tint(P, s0, frame)
    s0 = len(P.faces)
    for k in range(5):
        slat(P, z - 0.2, z + 0.2, (x + 0.08 * (k - 2), 0.448), 0.07, 0.02, TIMBER, axis='z', r=0.004)
    ang = math.atan2(0.2, d * 0.02)
    for y, post in ((0.62, 0.201), (0.72, 0.217), (0.82, 0.227)):
        slat(P, z - 0.19, z + 0.19, (x + d * (post - 0.016), y), 0.07, 0.016, TIMBER, ang=ang, axis='z', r=0.004)
    tint(P, s0, seat)


def table_near(P, top_r, mat, base=0.22, n=28):
    """A bistro table: a cast base, a column with a collar, a top with a rolled edge."""
    P.lathe([(base, 0.0), (base, 0.008), (base - 0.02, 0.02), (0.12, 0.034), (0.05, 0.056), (0.034, 0.09), (0.03, 0.12),
             (0.03, 0.66), (0.036, 0.665), (0.036, 0.69), (0.06, 0.7), (0.06, 0.718)], IRON, 16, caps=(False, False))
    P.lathe([(0.06, 0.718), (top_r - 0.01, 0.72), (top_r, 0.726), (top_r + 0.002, 0.742), (top_r, 0.758),
             (top_r - 0.01, 0.765)], mat, n)


@piece('shelter', 'kerbside', (700, 60), 10000, 'shelter', place='at the stop, opening (-Z) to the kerb, 0.6 m '
       'behind it; glass in the piece (Street Glass)')
def shelter(P):
    """Three back posts carry the cross beams and the edge beams of a glass roof; glass back and end walls in rails
    (the end wall's front stile), a frosted band, the advert box on two feet, the bench and a lean rail, a light strip.
    Near adds base plates and bolts, chamfered members, the posters' bezels and glass, roof glazing bars, a perforated
    seat on bolted legs."""
    if P.far:
        blk(P, (-2.03, 2.55, -0.74), (2.03, 2.68, 0.74), GALV)
        blk(P, (-1.95, 0.0, 0.66), (1.95, 2.55, 0.72), GLASS)
        blk(P, (1.995, 0.275, -0.6), (2.165, 2.225, 0.7), GALV)
        return
    near = P.near
    bar = (lambda lo, hi, r=0.006, bottom=False: cbox(P, lo, hi, GALV, r=r, bottom=bottom)) if near else \
          (lambda lo, hi, r=0.0, bottom=False: blk(P, lo, hi, GALV, bottom))
    top = 2.69 if near else 2.665
    for x in (-1.95, 0.0, 1.95):
        bar((x - 0.04, 0.0, 0.64), (x + 0.04, 2.575, 0.72), r=0.008)
        bar((x - 0.035, 2.565, -0.725), (x + 0.035, 2.635, 0.725), bottom=True)
        if near:
            cbox(P, (x - 0.08, 0.0, 0.61), (x + 0.08, 0.012, 0.75), GALV, r=0.004)
            bolts(P, [(x + sx * 0.058, 0.012, 0.68 + sz * 0.05) for sx in (-1, 1) for sz in (-1, 1)], 0.009, GALV, h=0.007)
    for z in (-0.7, 0.7):
        bar((-2.03, 2.575, z - 0.035), (2.03, top, z + 0.035), bottom=True)
    for sx in (-1, 1):                                                   # the roof's end fascia
        bar((min(sx * 1.995, sx * 2.03), 2.575, -0.735), (max(sx * 1.995, sx * 2.03), top, 0.735), bottom=True)
    for x0, x1 in ((-1.91, -0.04), (0.04, 1.91)):                         # back wall rails
        bar((x0, 0.1, 0.66), (x1, 0.14, 0.7), bottom=True)
        bar((x0, 2.46, 0.66), (x1, 2.5, 0.7), bottom=True)
    bar((-2.02, 0.0, -0.66), (-1.98, 2.575, -0.62))                       # end wall: front stile, rails
    for y0, y1 in ((0.1, 0.14), (2.46, 2.5)):
        bar((-2.02, y0, -0.62), (-1.98, y1, 0.64), bottom=True)
    bar((-1.78, 2.535, -0.12), (1.78, 2.565, 0.02), bottom=True)          # light housing
    P.face([(-1.75, 2.534, -0.1), (1.75, 2.534, -0.1), (1.75, 2.534, 0.0), (-1.75, 2.534, 0.0)], LENS, toward=(0, -1, 0))
    bar((1.995, 0.275, -0.6), (2.165, 2.225, 0.7), r=0.015, bottom=True)  # ad box on two feet
    for z in (-0.45, 0.55):
        bar((2.03, 0.0, z - 0.04), (2.13, 0.275, z + 0.04))
    for x, d in ((1.994, -1), (2.166, 1)):                                # its two poster faces
        P.face([(x, 0.4, -0.5), (x, 0.4, 0.6), (x, 2.1, 0.6), (x, 2.1, -0.5)], 'SignFace',
               lambda p, d=d: (((p[2] + 0.5) if d > 0 else (0.6 - p[2])) / 1.1, (p[1] - 0.4) / 1.7), toward=(d, 0, 0))
        if near:
            bezel(P, (0.05, 1.25, x), (1.2, 1.8), (1.1, 1.7), 0.012, GALV, axis='x', face=d, r=0.003)
            P.face([(x + d * 0.008, 0.4, -0.5), (x + d * 0.008, 0.4, 0.6), (x + d * 0.008, 2.1, 0.6),
                    (x + d * 0.008, 2.1, -0.5)], GLASS, toward=(d, 0, 0))
    if near:                                                              # bench: perforated pan on bolted legs
        cbox(P, (-0.7, 0.44, 0.22), (1.1, 0.48, 0.62), GALV, r=0.015, bottom=True)
        s0 = len(P.faces)
        for i in range(24):
            for j in range(3):
                x, z = -0.64 + 1.68 * i / 23, 0.3 + 0.12 * j
                P.face([(x - 0.012, 0.4805, z - 0.012), (x + 0.012, 0.4805, z - 0.012), (x + 0.012, 0.4805, z + 0.012),
                        (x - 0.012, 0.4805, z + 0.012)], RUBBER, toward=UP)
        tint(P, s0, (0.012, 0.012, 0.012))
        for x in (-0.6, 1.0):
            cbox(P, (x - 0.025, 0.0, 0.45), (x + 0.025, 0.44, 0.55), GALV, r=0.006)
            cbox(P, (x - 0.06, 0.0, 0.43), (x + 0.06, 0.01, 0.57), GALV, r=0.003)
            bolts(P, [(x - 0.045, 0.01, 0.5), (x + 0.045, 0.01, 0.5)], 0.008, GALV, h=0.006)
            cbox(P, (x - 0.015, 0.84, 0.64), (x + 0.015, 0.87, 0.665), GALV, r=0.004)
        turned(P, [(0.033, 0.0), (0.033, 1.8)], (-0.7, 0.855, 0.635), (1, 0, 0), GALV, 16, caps=(True, True))
        for z in (-0.35, 0.0, 0.35):                                      # roof glazing bars
            cbox(P, (-1.995, 2.635, z - 0.02), (1.995, 2.676, z + 0.02), GALV, r=0.004)
    else:
        blk(P, (-0.7, 0.44, 0.22), (1.1, 0.48, 0.62), GALV, True)
        for x in (-0.6, 1.0):
            blk(P, (x - 0.025, 0.0, 0.45), (x + 0.025, 0.44, 0.55), GALV)
        blk(P, (-0.7, 0.82, 0.62), (1.1, 0.89, 0.66), GALV, True)
    for pts in ([(-0.04, 0.14, 0.68), (-1.91, 0.14, 0.68), (-1.91, 2.46, 0.68), (-0.04, 2.46, 0.68)],    # back wall
                [(1.91, 0.14, 0.68), (0.04, 0.14, 0.68), (0.04, 2.46, 0.68), (1.91, 2.46, 0.68)],
                [(-2.0, 0.14, -0.62), (-2.0, 0.14, 0.64), (-2.0, 2.46, 0.64), (-2.0, 2.46, -0.62)],      # end wall
                [(-2.02, 2.68, -0.73), (2.02, 2.68, -0.73), (2.02, 2.68, 0.73), (-2.02, 2.68, 0.73)]):  # roof
        card(P, pts, GLASS)
    s0 = len(P.faces)                                                     # the frosted band on the walls
    for pts in ([(-0.04, 1.4, 0.676), (-1.91, 1.4, 0.676), (-1.91, 1.5, 0.676), (-0.04, 1.5, 0.676)],
                [(1.91, 1.4, 0.676), (0.04, 1.4, 0.676), (0.04, 1.5, 0.676), (1.91, 1.5, 0.676)],
                [(-1.996, 1.4, -0.62), (-1.996, 1.4, 0.64), (-1.996, 1.5, 0.64), (-1.996, 1.5, -0.62)]):
        card(P, pts, GLASS)
    tint(P, s0, (0.85, 0.87, 0.88))


@piece('planter', 'kerbside', (120, 24), 1500, 'planter', place='furniture zone or building line; long side along '
       'the kerb')
def planter(P):
    if P.near:
        return planter_near(P)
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
    if P.near:
        return pot_near(P)
    n = seg(P, 12)
    lathe_t(P, [(0.2, 0.0), (0.26, 0.02), (0.29, 0.62), (0.31, 0.64), (0.31, 0.68), (0.27, 0.68), (0.27, 0.66)], CONC, n,
            (0.13, 0.13, 0.135))
    tint(P, len(P.faces) - 1, SOIL)                                        # the cap: the soil, facing up
    blob(P, (0, 1.02, 0), (0.34, 0.42, 0.34), FOLIAGE, nu=8, nv=5, seed=5)


# ---------------------------------------------------------------- frontage
@piece('aframe', 'frontage', (96, 0), 600, 'aframe', place='building line or furniture zone; boards face +-Z')
def aframe(P):
    if P.near:
        return aframe_near(P)
    for s in (-1, 1):                               # the near level's frames, square, round the board (both faces)
        zf = lambda y: s * (0.19 - 0.175 * y / 0.92)
        n = (0, 0.175, s * 0.92)
        s0 = len(P.faces)
        for x in (-0.285, 0.285):
            beam(P, (x, 0.0, zf(0.0)), (x, 0.905, zf(0.905)), 0.05, 0.028, PAINT, up=n, r=0.0, caps=(False, True))
        for y in (0.11, 0.86):
            beam(P, (-0.26, y, zf(y)), (0.26, y, zf(y)), 0.06, 0.024, PAINT, up=n, r=0.0, caps=(False, False))
        tint(P, s0, (0.25, 0.12, 0.05))
        s0 = len(P.faces)
        pts = [(x, y, zf(y) + s * 0.006) for x, y in ((-0.26, 0.14), (0.26, 0.14), (0.26, 0.83), (-0.26, 0.83))]
        card(P, pts if s > 0 else pts[::-1], PAINT, eps=0.008)
        tint(P, s0, (0.02, 0.035, 0.03))
    blk(P, (-0.3, 0.9, -0.03), (0.3, 0.93, 0.03), GALV, True)


def aframe_near(P):
    """Two timber frames (stiles and rails) round chalkboards, hinged at the top under a metal cap, two stays."""
    for s in (-1, 1):
        zf = lambda y: s * (0.19 - 0.175 * y / 0.92)
        n = (0, 0.175, s * 0.92)                                          # the frame's outward normal
        s0 = len(P.faces)
        for x in (-0.285, 0.285):
            beam(P, (x, 0.0, zf(0.0)), (x, 0.905, zf(0.905)), 0.05, 0.028, PAINT, up=n, r=0.005)
        for y in (0.11, 0.86):
            beam(P, (-0.26, y, zf(y)), (0.26, y, zf(y)), 0.06, 0.024, PAINT, up=n, r=0.004)
        tint(P, s0, (0.25, 0.12, 0.05))
        s0 = len(P.faces)
        k = 0.0102 / math.hypot(0.175, 0.92)
        pts = [(x, y, zf(y) + s * 0.92 * k * 0.6) for x, y in ((-0.26, 0.14), (0.26, 0.14), (0.26, 0.83), (-0.26, 0.83))]
        card(P, pts if s > 0 else pts[::-1], PAINT, eps=0.008)
        tint(P, s0, (0.02, 0.035, 0.03))
        for x in (-0.24, 0.24):                                           # stays
            beam(P, (x, 0.45, zf(0.45) - s * 0.012), (x, 0.45, -s * 0.0), 0.012, 0.004, GALV, up=(0, 1, 0), r=0.0)
    cbox(P, (-0.3, 0.9, -0.03), (0.3, 0.93, 0.03), GALV, r=0.006)
    for x in (-0.2, 0.2):
        P.tube((x - 0.03, 0.905, 0.0), (x + 0.03, 0.905, 0.0), 0.012, GALV, n=8)


@piece('cafeSet', 'frontage', (380, 0), 2500, 'cafeSet', place='building line or café zone; chairs along X')
def cafe_set(P):
    if P.near:
        table_near(P, 0.34, GALV)
    else:
        P.lathe([(0.22, 0.0), (0.2, 0.02), (0.04, 0.05), (0.03, 0.72)], IRON, seg(P, 10))
        P.lathe([(0.34, 0.72), (0.35, 0.74), (0.34, 0.765)], GALV, seg(P, 14))
    for d in (-1, 1):
        chair(P, d * 0.62, 0.0, d)


def umbrella_near(P, rim=1.35, y0=2.05, y1=2.45, ribs=8):
    """A market umbrella's canopy: eight panels that sag between the ribs, a scalloped valance, ribs and stretchers to
    the runner, hub and finial, the pole with its joint."""
    s0 = len(P.faces)
    lerp = lambda p, q, t: tuple(a + (b - a) * t for a, b in zip(p, q))
    for k in range(ribs):
        a0, a1 = 2 * math.pi * k / ribs, 2 * math.pi * (k + 1) / ribs
        rows = []
        for i in range(5):
            t = i / 4
            r, y = 0.06 + (rim - 0.06) * t, y1 + (y0 - y1) * t
            rows.append([(lambda p: (p[0], p[1] - 0.05 * math.sin(math.pi * j / 4) * t, p[2]))(
                lerp((r * math.cos(a0), y, r * math.sin(a0)), (r * math.cos(a1), y, r * math.sin(a1)), j / 4)) for j in range(5)])
        P.grid(rows, PLASTIC, lambda p: (0, 0), toward=UP)
        P.grid(rows, PLASTIC, lambda p: (0, 0), toward=(0, -1, 0))
        hem = [(p[0], p[1] - 0.09 - 0.03 * math.sin(math.pi * j / 4), p[2]) for j, p in enumerate(rows[-1])]
        out = tuple(math.cos((a0 + a1) / 2) * v for v in (1, 0)) + (math.sin((a0 + a1) / 2),)
        P.grid([rows[-1], hem], PLASTIC, lambda p: (0, 0), toward=(out[0], 0, out[2]))
        P.grid([rows[-1], hem], PLASTIC, lambda p: (0, 0), toward=(-out[0], 0, -out[2]))
    tint(P, s0, CREAM)
    for k in range(ribs):
        a = 2 * math.pi * k / ribs
        c, s_ = math.cos(a), math.sin(a)
        rib_y = lambda r: y1 + (y0 - y1) * (r - 0.06) / (rim - 0.06) - 0.012
        beam(P, (0.05 * c, 2.4, 0.05 * s_), (1.3 * c, rib_y(1.3), 1.3 * s_), 0.012, 0.016, GALV, up=(0, 1, 0), r=0.0,
             caps=(False, False))
        beam(P, (0.03 * c, 1.9, 0.03 * s_), (0.55 * c, rib_y(0.55), 0.55 * s_), 0.01, 0.01, GALV, up=(0, 1, 0), r=0.0,
             caps=(False, False))
    P.lathe([(0.019, 0.0), (0.019, 1.18), (0.024, 1.19), (0.024, 1.23), (0.019, 1.24), (0.019, 2.44)], GALV, 12,
            caps=(False, False))
    P.lathe([(0.036, 1.86), (0.036, 1.94), (0.022, 1.95)], GALV, 12)                       # runner
    P.lathe([(0.05, 2.37), (0.05, 2.42), (0.03, 2.43)], GALV, 12)                          # hub
    P.lathe([(0.07, 2.44), (0.07, 2.455), (0.045, 2.47), (0.03, 2.49), (0.012, 2.51)], PLASTIC, 12)
    tint(P, len(P.faces) - 37, CREAM)


@piece('cafeUmbrella', 'frontage', (400, 88), 3500, place='café zone in front of a restaurant; table and two chairs '
       'under a 2.7 m umbrella')
def cafe_umbrella(P):
    if P.near:
        umbrella_near(P)
        table_near(P, 0.4, TIMBER, base=0.25, n=28)
        for d in (-1, 1):
            chair(P, d * 0.72, 0.0, d, frame=BLACK)
        return
    n = 8
    canopy(P, 1.35, 2.05, 0.06, 2.45, PLASTIC, n, CREAM)
    s0 = len(P.faces)
    ring = ring_pts(n, 1.35, 2.05)
    for a, b in zip(ring, ring[1:] + ring[:1]):                            # the valance, 0.1 m deep
        quad = [a, b, (b[0], 1.95, b[2]), (a[0], 1.95, a[2])]
        out = ((a[0] + b[0]) / 2, 0.0, (a[2] + b[2]) / 2)
        P.face(quad, PLASTIC, toward=out)
        if not P.far:
            P.face(quad, PLASTIC, toward=(-out[0], 0.0, -out[2]))
    tint(P, s0, CREAM)
    P.lathe([(0.019, 0.0), (0.019, 2.5)], GALV, seg(P, 6))
    if P.far:                                       # the table top on its column; each chair's legs, seat and back
        P.lathe([(0.03, 0.0), (0.03, 0.72)], IRON, 3, caps=(False, False))
        s0 = len(P.faces)
        for d in (-1, 1):                           # the legs as the sides of an open box (they read as one at 80 m)
            P.box((d * 0.72 - 0.18, 0.0, -0.18), (d * 0.72 + 0.18, 0.465, 0.18), PAINT, caps=(False, False))
        tint(P, s0, BLACK)
        s0 = len(P.faces)
        blk(P, (-0.4, 0.72, -0.4), (0.4, 0.765, 0.4), TIMBER)
        for d in (-1, 1):
            x = d * 0.72
            P.face([(x - 0.21, 0.466, -0.21), (x + 0.21, 0.466, -0.21), (x + 0.21, 0.466, 0.21), (x - 0.21, 0.466, 0.21)],
                   TIMBER, toward=UP)
            card(P, [(x + d * 0.2, 0.45, -0.19), (x + d * 0.2, 0.45, 0.19), (x + d * 0.23, 0.9, 0.19), (x + d * 0.23, 0.9, -0.19)],
                 TIMBER)
        tint(P, s0, (0.3, 0.18, 0.08))
        return
    P.lathe([(0.25, 0.0), (0.04, 0.05), (0.03, 0.72)], IRON, 10)
    P.lathe([(0.4, 0.72), (0.4, 0.75)], TIMBER, 16)
    for d in (-1, 1):
        chair(P, d * 0.72, 0.0, d, frame=BLACK)


GOODS = [(0.55, 0.12, 0.08), (0.08, 0.2, 0.45), (0.7, 0.55, 0.1), (0.1, 0.35, 0.15), (0.6, 0.6, 0.58), (0.45, 0.05, 0.25),
         (0.85, 0.4, 0.05), (0.15, 0.15, 0.17)]


@piece('newsstand', 'frontage', (250, 48), 12000, place='wide sidewalks near corners, 3 m clear of the kerb line; '
       'service window (-Z) to the sidewalk')
def newsstand(P):
    """The kiosk with its service window let into the front (jambs, sill, header, the dim inside), the counter, the
    awning flap, the roll-up shutter's housing, the roof slab, magazine boards on the ends. Near adds a kick plate,
    shelves of goods in the window, counter brackets, magazine ledges, the back door and a roof vent."""
    s0 = len(P.faces)
    if P.far:                                       # the box, the roof, the window (goods below, the dim inside above),
        blk(P, (-1.5, 0.0, -0.9), (1.5, 2.4, 0.9), PAINT)                  # the boards and their ledges
        blk(P, (-1.65, 2.4, -1.05), (1.65, 2.55, 1.05), PAINT, True)
        tint(P, s0, DGREEN)
        s0 = len(P.faces)
        P.face([(-1.2, 0.95, -0.901), (1.2, 0.95, -0.901), (1.2, 1.5, -0.901), (-1.2, 1.5, -0.901)], PLASTIC,
               toward=(0, 0, -1))
        tint(P, s0, (0.435, 0.3, 0.23))
        s0 = len(P.faces)
        P.face([(-1.2, 1.5, -0.901), (1.2, 1.5, -0.901), (1.2, 2.05, -0.901), (-1.2, 2.05, -0.901)], RUBBER,
               toward=(0, 0, -1))
        tint(P, s0, (0.08, 0.07, 0.06))
        for d in (-1, 1):
            x = 1.501 * d
            P.face([(x, 0.5, -0.7), (x, 0.5, 0.7), (x, 2.1, 0.7), (x, 2.1, -0.7)], 'SignFace',
                   lambda p, d=d: (((p[2] + 0.7) if d < 0 else (0.7 - p[2])) / 1.4, (p[1] - 0.5) / 1.6), toward=(d, 0, 0))
            for y in (0.82, 1.17, 1.52, 1.87):
                P.face([(1.575 * d, y, -0.69), (1.575 * d, y, 0.69), (1.575 * d, y + 0.07, 0.69), (1.575 * d, y + 0.07, -0.69)],
                       GALV, toward=(d, 0, 0))
        return
    near = P.near
    bx = (lambda lo, hi, r=0.012, bottom=False: cbox(P, lo, hi, PAINT, r=r, bottom=bottom)) if near else \
         (lambda lo, hi, r=0.0, bottom=False: blk(P, lo, hi, PAINT, bottom))
    bx((-1.5, 0.0, -0.75), (1.5, 2.4, 0.9), r=0.02)
    bx((-1.5, 0.0, -0.9), (-1.2, 2.4, -0.75))                              # jambs, sill, header
    bx((1.2, 0.0, -0.9), (1.5, 2.4, -0.75))
    bx((-1.2, 0.0, -0.9), (1.2, 0.95, -0.75))
    bx((-1.2, 2.05, -0.9), (1.2, 2.4, -0.75), bottom=True)
    bx((-1.65, 2.4, -1.05), (1.65, 2.55, 1.05), r=0.02, bottom=True)      # roof slab
    bx((-1.25, 0.9, -1.15), (1.25, 0.96, -0.88), r=0.008, bottom=True)     # counter
    bx((-1.22, 2.05, -0.99), (1.22, 2.2, -0.9), r=0.02, bottom=True)       # roll-up shutter housing
    if near:
        slat(P, -1.3, 1.3, (-1.15, 2.2), 0.55, 0.03, PAINT, ang=0.35, r=0.006)    # awning flap
        for x in (-1.0, 0.0, 1.0):                                          # counter brackets
            beam(P, (x, 0.7, -0.9), (x, 0.9, -1.1), 0.03, 0.01, PAINT, up=(1, 0, 0), r=0.0)
        cbox(P, (-0.45, 0.05, 0.9), (0.45, 2.1, 0.912), PAINT, r=0.004)    # back door, its handle
        beam(P, (0.35, 1.0, 0.93), (0.35, 1.2, 0.93), 0.02, 0.02, GALV, r=0.005)
        cbox(P, (-0.3, 2.55, 0.3), (0.3, 2.575, 0.7), PAINT, r=0.006)      # roof vent
    else:
        obox(P, (0, 2.2, -1.15), (2.6, 0.03, 0.55), PAINT, rx=-0.35)
    tint(P, s0, DGREEN)
    if near:
        s0 = len(P.faces)
        cbox(P, (-1.51, 0.0, -0.91), (1.51, 0.1, 0.91), PAINT, r=0.006, top=False)   # kick plate
        tint(P, s0, (0.02, 0.03, 0.025))
    s0 = len(P.faces)
    P.face([(-1.2, 0.95, -0.751), (1.2, 0.95, -0.751), (1.2, 2.05, -0.751), (-1.2, 2.05, -0.751)], RUBBER, toward=(0, 0, -1))
    tint(P, s0, (0.08, 0.07, 0.06))                                         # the dim inside
    if not near:                                                            # the goods on the shelves, a band each
        s0 = len(P.faces)
        for y in (0.95, 1.25, 1.55, 1.85):
            P.face([(-1.16, y, -0.88), (1.16, y, -0.88), (1.16, y + 0.17, -0.88), (-1.16, y + 0.17, -0.88)], PLASTIC,
                   toward=(0, 0, -1))
        tint(P, s0, (0.435, 0.3, 0.23))
    if near:                                                                # shelves of goods in the window
        for k, y in enumerate((0.95, 1.25, 1.55, 1.85)):
            if k:
                s0 = len(P.faces)
                slat(P, -1.19, 1.19, (-0.82, y - 0.01), 0.13, 0.02, PAINT, r=0.004)
                tint(P, s0, (0.5, 0.5, 0.48))
            x = -1.16
            for i in range(40):
                h = 0.12 + 0.1 * ((i * 7 + k * 3) % 5) / 4 * (0.6 if k == 0 else 1.0)
                w = 0.1 + 0.05 * ((i * 3 + k) % 3) / 2
                if x + w > 1.16:
                    break
                s0 = len(P.faces)
                P.box((x, y, -0.88), (x + w, y + h, -0.79), PLASTIC, caps=(False, True))
                tint(P, s0, GOODS[(i * 5 + k * 3) % len(GOODS)])
                x += w + 0.015
    for d in (-1, 1):                                                       # magazine boards on the ends
        x = 1.501 * d
        P.face([(x, 0.5, -0.7), (x, 0.5, 0.7), (x, 2.1, 0.7), (x, 2.1, -0.7)], 'SignFace',
               lambda p, d=d: (((p[2] + 0.7) if d < 0 else (0.7 - p[2])) / 1.4, (p[1] - 0.5) / 1.6), toward=(d, 0, 0))
        if near:
            bezel(P, (0.0, 1.3, 1.5 * d), (1.46, 1.66), (1.4, 1.6), 0.012, GALV, axis='x', face=d, r=0.003)
            for y in (0.82, 1.17, 1.52, 1.87):
                cbox(P, (min(1.5 * d, 1.57 * d), y, -0.69), (max(1.5 * d, 1.57 * d), y + 0.02, 0.69), GALV, r=0.004)
                cbox(P, (min(1.56 * d, 1.575 * d), y + 0.02, -0.69), (max(1.56 * d, 1.575 * d), y + 0.07, 0.69), GALV, r=0.003)
        else:                                                               # the magazine ledges as one bar each
            for y in (0.82, 1.17, 1.52, 1.87):
                P.box((min(1.5 * d, 1.575 * d), y, -0.69), (max(1.5 * d, 1.575 * d), y + 0.07, 0.69), GALV, caps=(True, True))


@piece('bikeDock', 'frontage', (80, 0), 800, place='a row along the kerb, docks every 0.75 m, heads (-Z) to the street',
       kind='module', L=0.75)
def bike_dock(P):
    s0 = len(P.faces)
    if P.near:
        return bike_dock_near(P)
    blk(P, (0.0, 0.0, -0.12), (0.75, 0.08, 0.12), GALV)
    blk(P, (0.3, 0.08, -0.07), (0.45, 0.72, 0.07), PLASTIC)
    obox(P, (0.375, 0.8, -0.05), (0.16, 0.22, 0.2), PLASTIC, rx=-0.4)
    tint(P, s0, GREY)


def bike_dock_near(P):
    """One dock: the base plate with its end bolts and a tread, the tapered post, the tilted head with the latch slot,
    a status light and the release button."""
    s0 = len(P.faces)
    cbox(P, (0.0, 0.0, -0.12), (0.75, 0.08, 0.12), GALV, r=0.01)
    bolts(P, [(x, 0.08, z) for x in (0.05, 0.7) for z in (-0.08, 0.08)], 0.01, GALV, h=0.008)
    for i in range(6):
        x = 0.06 + 0.11 * i
        if 0.26 < x < 0.49:
            continue
        P.box((x, 0.08, -0.1), (x + 0.05, 0.084, 0.1), GALV, caps=(False, True))
    tint(P, s0, GREY)
    s0 = len(P.faces)
    rings = [[(0.375 + u * k, y, v * k) for u, v in crect(-0.075, -0.07, 0.075, 0.07, 0.02)] for y, k in ((0.08, 1.0), (0.4, 0.93),
                                                                                                    (0.72, 0.82))]
    P.loft(rings, PLASTIC, caps=(False, False), smooth=60)
    yv, zv = (0, math.cos(-0.4), math.sin(-0.4)), (0, -math.sin(-0.4), math.cos(-0.4))
    c = (0.375, 0.8, -0.05)
    end = lambda k: tuple(c[i] + yv[i] * k for i in range(3))
    beam(P, end(-0.11), end(0.11), 0.16, 0.2, PLASTIC, up=zv, r=0.02)
    tint(P, s0, GREY)
    s0 = len(P.faces)
    f = lambda u, v: tuple(c[i] - zv[i] * 0.1005 + yv[i] * v + (u if i == 0 else 0) for i in range(3))
    P.face([f(-0.03, -0.07), f(0.03, -0.07), f(0.03, 0.05), f(-0.03, 0.05)], RUBBER, toward=tuple(-v for v in zv))
    tint(P, s0, (0.01, 0.01, 0.01))
    s0 = len(P.faces)
    g = lambda u, v: tuple(c[i] + yv[i] * 0.1105 + zv[i] * v + (u if i == 0 else 0) for i in range(3))
    P.face([g(-0.012, -0.07), g(0.012, -0.07), g(0.012, -0.05), g(-0.012, -0.05)], LENS, toward=yv)
    tint(P, s0, (0.1, 0.8, 0.2))
    turned(P, [(0.012, 0.0), (0.012, 0.006), (0.009, 0.008)], g(0.0, 0.02), yv, PLASTIC, 10)


@piece('bikeDockKiosk', 'frontage', (100, 24), 1500, place='one per bike-share row, map panel (-Z) to the sidewalk')
def bike_dock_kiosk(P):
    if P.near:
        return bike_dock_kiosk_near(P)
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


def bike_dock_kiosk_near(P):
    """The station kiosk: plinth, a cabinet with chamfered edges and a door seam, the screen in a bezel under a hood,
    keys, a card reader, the map panel in a frame on the back, the solar panel in its frame on a stem."""
    s0 = len(P.faces)
    cbox(P, (-0.32, 0.0, -0.19), (0.32, 0.06, 0.19), PAINT, r=0.008, top=False)
    cbox(P, (-0.3, 0.06, -0.175), (0.3, 2.1, 0.175), PAINT, r=0.02)
    cbox(P, (-0.26, 0.12, -0.181), (0.26, 0.95, -0.174), PAINT, r=0.003)              # service door
    cbox(P, (-0.16, 1.36, -0.22), (0.16, 1.378, -0.17), PAINT, r=0.004, bottom=True)     # hood over the screen
    beam(P, (0.0, 2.1, 0.0), (0.0, 2.17, 0.0), 0.06, 0.06, PAINT, r=0.01)               # panel stem
    obox(P, (0, 2.2, 0.0), (0.62, 0.016, 0.42), PAINT, rx=0.3)
    tint(P, s0, GREY)
    obox(P, (0, 2.2 + 0.955 * 0.009, 0.296 * 0.009), (0.6, 0.002, 0.4), GLASS, rx=0.3)
    s0 = len(P.faces)
    bezel(P, (0, 1.235, -0.175), (0.28, 0.21), (0.24, 0.17), 0.006, PAINT, r=0.002)
    for i in range(3):
        for j in range(2):
            x, y = -0.05 + 0.05 * i, 1.06 + 0.04 * j
            P.box((x - 0.016, y - 0.012, -0.182), (x + 0.016, y + 0.012, -0.175), GALV, caps=(False, True))
    cbox(P, (0.1, 1.04, -0.2), (0.18, 1.12, -0.175), PAINT, r=0.006)                     # card reader
    bezel(P, (0, 1.45, 0.175), (0.54, 0.94), (0.5, 0.9), 0.006, GALV, face=1, r=0.002)
    tint(P, s0, DGREY)
    plate(P, 0.5, 0.9, (0, 1.45, 0.178), t=0.002, back_sign=False)
    s0 = len(P.faces)
    P.face([(-0.12, 1.15, -0.176), (0.12, 1.15, -0.176), (0.12, 1.32, -0.176), (-0.12, 1.32, -0.176)], LENS,
           toward=(0, 0, -1))
    tint(P, s0, (0.3, 0.5, 0.6))


@piece('treeGrate', 'frontage', (100, 0), 600, place='furniture zone, the tree at its centre; top flush with the '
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
    if P.near:                                                              # slots in rings, the trunk ring's rim
        s0 = len(P.faces)
        for r0, r1, m in ((0.33, 0.4, 20), (0.44, 0.51, 28)):
            for i in range(m):
                a0, a1 = 2 * math.pi * (i + 0.18) / m, 2 * math.pi * (i + 0.82) / m
                P.face([(r0 * math.cos(a0), y + 0.0006, r0 * math.sin(a0)), (r1 * math.cos(a0), y + 0.0006, r1 * math.sin(a0)),
                        (r1 * math.cos(a1), y + 0.0006, r1 * math.sin(a1)), (r0 * math.cos(a1), y + 0.0006, r0 * math.sin(a1))],
                       RUBBER, toward=UP)
        for sx in (-1, 1):
            for sz in (-1, 1):
                for k in range(3):
                    x0, z0 = sx * (0.53 - 0.025 * k), sz * 0.53
                    P.face([(x0, y + 0.0006, z0), (x0 - sx * 0.012, y + 0.0006, z0), (x0 - sx * 0.012, y + 0.0006, z0 - sz * 0.07 + sz * 0.02 * k),
                            (x0, y + 0.0006, z0 - sz * 0.07 + sz * 0.02 * k)], RUBBER, toward=UP)
        tint(P, s0, (0.02, 0.018, 0.015))
        lathe_up(P, [(0.3, y), (0.29, y + 0.006), (0.28, y)], IRON, n * 2, caps=(False, False))
    else:                                                                   # the slot rings, as dark as they read
        s0 = len(P.faces)
        for r0, r1 in ((0.345, 0.39), (0.455, 0.5)):
            P.grid([ring_pts(8, r1, y + 0.0006) + ring_pts(8, r1, y + 0.0006)[:1],
                    ring_pts(8, r0, y + 0.0006) + ring_pts(8, r0, y + 0.0006)[:1]], RUBBER, lambda p: (0, 0), toward=UP)
        tint(P, s0, (0.02, 0.018, 0.015))
    s0 = len(P.faces)
    P.face([(x, 0.01, z) for x, _, z in inner], CONC, toward=UP)                         # the soil, just under the grate
    tint(P, s0, SOIL)


@piece('treeGuard', 'frontage', (320, 0), 1500, place='on a tree grate, round the trunk')
def tree_guard(P):
    if P.near:
        for i in range(8):
            a = 2 * math.pi * i / 8
            c, s = 0.3 * math.cos(a), 0.3 * math.sin(a)
            P.tube((c, 0.0, s), (c, 1.47, s), 0.012, IRON, n=8, caps=(False, False))
            P.lathe([(0.012, 1.47), (0.02, 1.48), (0.004, 1.5)], IRON, 8, c=(c, s))   # finial
            P.lathe([(0.026, 0.0), (0.026, 0.008)], IRON, 8, c=(c, s))                 # foot
        for y in (0.15, 0.75, 1.42):
            hoop(P, (0, y, 0), 0.3, 0.012, IRON, n=24, m=5)
        return
    for i in range(8):                                                     # mid: 3 cm bars (nothing thinner far off)
        a = 2 * math.pi * i / 8
        P.tube((0.3 * math.cos(a), 0.0, 0.3 * math.sin(a)), (0.3 * math.cos(a), 1.5, 0.3 * math.sin(a)), 0.015, IRON,
               n=4, caps=(False, True))
    for y in (0.15, 0.75, 1.42):
        hoop(P, (0, y, 0), 0.3, 0.015, IRON, n=12, m=3)
