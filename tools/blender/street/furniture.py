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

from kit import (BLACK, CREAM, DGREEN, DGREY, GREEN, GREY, RED, UP, WHITE, YELLOW, bezel, blk, blob, bolt, card, cbox, cext,
                 crect, hoop, inset, obox, piece, plate, prism_x, regular, ribbed, screw, seg, slat, tint, turned)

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


def shrub(P, c, r, seed):
    """A clipped shrub: a core under fourteen foliage clumps (two rings round the sides, a ring and a crown on top),
    darker low and lighter on top, so it reads as a mass of clumps rather than one smooth blob."""
    blob(P, c, (0.75 * r[0], 0.75 * r[1], 0.75 * r[2]), FOLIAGE, nu=12, nv=6, seed=seed, rough=0.08)
    dirs = [(k / 8, 0.15 if k % 2 else 0.5) for k in range(8)] + [(k / 5 + 0.1, 0.95) for k in range(5)] + [(0, 1.5)]
    for i, (k, el) in enumerate(dirs):
        a = 2 * math.pi * k + 0.9 * seed
        d = (math.cos(el) * math.cos(a), math.sin(el), math.cos(el) * math.sin(a))
        cc = tuple(c[j] + (0.55 if j == 1 else 0.66) * r[j] * d[j] for j in range(3))
        s1 = len(P.faces)
        blob(P, cc, (0.34 * r[0], 0.36 * r[1], 0.34 * r[2]), FOLIAGE, nu=8, nv=5, seed=seed * 7 + i, rough=0.2)
        tint(P, s1, ((0.07, 0.17, 0.045), (0.1, 0.21, 0.06), (0.14, 0.27, 0.075))[0 if el < 0.3 else 1 if el < 0.9 else 2])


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


@piece('bench', 'kerbside', (300, 24), 2000, 'bench', place='furniture zone, seat (-Z) to the sidewalk or the street')
def bench(P):
    if P.near:
        return bench_near(P)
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
    P.face([(-0.19, 0.6, -0.212), (0.19, 0.6, -0.212), (0.19, 1.0, -0.212), (-0.19, 1.0, -0.212)], GLASS, toward=(0, 0, -1))
    s0 = len(P.faces)
    blk(P, (0.1, 0.99, -0.235), (0.22, 1.07, -0.21), PAINT, True)                    # coin box
    tint(P, s0, GREY)


@piece('mailbox', 'kerbside', (200, 24), 1500, 'mailbox', place='furniture zone near a corner; slot (-Z) to the '
       'sidewalk (neutral colour, no marks)')
def mailbox(P):
    if P.near:
        return mailbox_near(P)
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


@piece('payStation', 'kerbside', (150, 20), 1200, place='furniture zone, one per block face; screen (-Z) to the '
       'sidewalk')
def pay_station(P):
    if P.near:
        return pay_station_near(P)
    s0 = len(P.faces)
    blk(P, (-0.25, 0.0, -0.2), (0.25, 0.05, 0.2), PAINT)                               # base plate
    P.prism_y([(-0.21, -0.16), (0.21, -0.16), (0.21, 0.16), (-0.21, 0.16)], 0.05, 1.45 + 0.17 * P.far, PAINT,
              caps=(False, True))
    if P.far:
        tint(P, s0, GREY)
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
