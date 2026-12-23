"""Utility, service, boundary and parking pieces: what stands at the back of the sidewalk, in alleys and lots.

| Figure | Value | Source / rule of thumb |
|---|---|---|
| Telecom cabinet | 1.00 x 1.35 x 0.45 on a 1.10 x 0.55 x 0.10 pad | cross-connect cabinets 36-44 in wide, 48-56 in tall |
| Telecom pedestal | 0.30 x 0.95 x 0.30 | splice / service pedestals 10-12 in square, 36-40 in tall |
| Pad-mounted transformer | 1.30 x 1.10 x 1.05 on a 1.50 x 1.30 x 0.10 pad | single / three-phase pad-mounts 45-60 in wide, 40-50 in tall |
| Standpipe connection | twin 2.5 in inlets, centre at 0.75 m, 0.30 m out from the wall | NFPA 14: fire department connections 18-48 in above grade |
| Front-load dumpster | 1.83 wide x 1.55 high x 1.60 deep at the top (6 cu yd), sloped front, fork pockets | 6 ft wide, 5 ft 6 in deep, 5 ft tall 6-yard containers |
| Wheeled bin | 0.58 x 1.07 x 0.73, wheels 0.20 dia | EN 840 240-litre cart: 580 x 1070 x 740 mm |
| Kerbside mailbox | box 0.17 x 0.22 x 0.49, its bottom at 1.04 on a 90 mm timber post | rural-type box 6.5 x 8.5 x 19 in, 41-45 in to its bottom, 4 x 4 in post |
| Rubbish bags | three bags about 0.55 dia x 0.6 | 30-40 gal bags |
| Pallet | 1.22 x 0.12 x 1.02, 7 top boards, 3 stringers, 3 bottom boards | GMA 48 x 40 in stringer pallet, 5/8 in boards, 1.5 x 3.5 in stringers |
| Crates | 0.33 x 0.28 x 0.33 each, two and one on top | 13 x 11 x 13 in plastic dairy crates |
| Type II barricade | 1.20 x 0.95, two rails 0.20 deep at 0.50 and 0.80 | MUTCD 6F.68: rails 8-12 in, 2-4 ft long or more, top at 3 ft or more |
| Crowd barrier | 2.30 x 1.07, 12 bars, flat feet 0.6 long | steel interlocking barriers 7.5 ft x 42 in |
| Chain-link fence | 3.05 m bays, 1.83 high, 60 mm line posts, 42 mm top rail | 10 ft post spacing, 6 ft fabric, 2-3/8 in posts, 1-5/8 in rail (ASTM F1083 / F567) |
| End post | 73 mm dia x 1.88 | 2-7/8 in terminal posts |
| Chain-link gate | 1.22 wide | 4 ft walk gate |
| Iron railing fence | 2.44 m panels, 1.52 high, 64 mm posts, 19 mm pickets at 0.12 m | ornamental steel fence; 4 in sphere rule |
| Timber fence | 2.44 m bays, 1.83 high, 89 mm posts, 140 mm boards | 8 ft bays of 6 ft privacy fence on 4 x 4 posts, 1 x 6 boards |
| Low wall | 2.0 m modules, 0.60 high, 0.30 thick, coping 0.36 | site walls 18-30 in (also seating height) |
| Hedge | 2.0 m modules, 1.0 high, 0.70 deep | clipped privet / boxwood frontage hedges |
| Wheel stop | 1.83 x 0.127 x 0.23 | 6 ft precast wheel stops, 5 in tall, 9 in wide |
| Lot light | 7.6 m square pole on a 0.76 dia x 0.60 pier, shoebox head 0.60 x 0.15 x 0.44 on a 0.45 m arm | 25 ft parking-lot poles, 30 in concrete bases 2 ft above grade |
| Ticket machine | 0.50 x 1.40 x 0.40 | entry / exit ticket dispensers at a car's window height (1.0-1.3 m) |
| Barrier arm | cabinet 0.34 x 1.00 x 0.30, boom 3.0 m at 0.90 m | parking barrier gates, 10 ft booms |
| Stall sign | post 2.10 m, plate 0.30 x 0.45 with its bottom at 1.55 | ADA 502.6: reserved-space signs 60 in or more to the bottom |
"""
import math

from mathutils import Vector

from kit import (BRASS, DGREEN, DGREY, GREEN, GREY, ORANGE, RED, UP, WHITE, YELLOW, beam, bezel, blk, blob, bolt, card, cbox, cext,
                 crect, hoop, inset, obox, piece, plate, prism_x, screw, seg, slat, spline, tint, turned)
from poles import post_cap, sign_clamp

GALV, IRON, PAINT, LENS, PLASTIC = 'Street Galv', 'Street Iron', 'Street Paint', 'Street Lens', 'Street Plastic'
CONC, TIMBER, RUBBER, WIRE, FOLIAGE = 'Street Concrete', 'Street Timber', 'Street Rubber', 'Street Wire', 'Street Foliage'
SOIL = (0.05, 0.035, 0.022)
PALE_WOOD = (0.42, 0.31, 0.18)


def boxt(P, lo, hi, mat, rgb, bottom=False):
    s0 = len(P.faces)
    blk(P, lo, hi, mat, bottom)
    return tint(P, s0, rgb)


# ---------------------------------------------------------------- utility
CAB, PED, PADMOUNT = (0.32, 0.33, 0.27), (0.06, 0.14, 0.08), (0.07, 0.17, 0.09)
DULL, LABEL, VENT = (0.42, 0.42, 0.41), (0.6, 0.42, 0.03), (0.015, 0.016, 0.015)


def louvres(P, c, w, h, k, axis, face, rgb):
    """A louvred vent on a face across `axis` (x or z) at c: a dark backing w x h and k slats tipped down and out."""
    s0 = len(P.faces)
    x, y, z = c
    if axis == 'z':
        P.face([(x - w / 2, y - h / 2, z), (x + w / 2, y - h / 2, z), (x + w / 2, y + h / 2, z), (x - w / 2, y + h / 2, z)],
               PAINT, toward=(0, 0, face))
    else:
        P.face([(x, y - h / 2, z - w / 2), (x, y - h / 2, z + w / 2), (x, y + h / 2, z + w / 2), (x, y + h / 2, z - w / 2)],
               PAINT, toward=(face, 0, 0))
    tint(P, s0, VENT)
    s0 = len(P.faces)
    for i in range(k):
        yy = y - h / 2 + h * (i + 0.5) / k
        if axis == 'z':
            obox(P, (x, yy, z + face * 0.008), (w, 0.006, 0.022), PAINT, rx=face * 0.7)
        else:
            obox(P, (x + face * 0.008, yy, z), (0.022, 0.006, w), PAINT, rz=-face * 0.7)
    tint(P, s0, rgb)


def leaves(P, x1, y0, y1, z, rgb, t=0.007):
    """Two door leaves on a -Z face at z (proud by t), a 6 mm gap between, three hinge knuckles at each outer edge."""
    s0 = len(P.faces)
    for s in (-1, 1):
        a, b = sorted((s * 0.003, s * x1))
        cbox(P, (a, y0, z - t), (b, y1, z + 0.002), PAINT, r=0.003)
        for y in (y0 + 0.12, (y0 + y1) / 2, y1 - 0.12):
            P.tube((s * (x1 + 0.004), y - 0.035, z - 0.006), (s * (x1 + 0.004), y + 0.035, z - 0.006), 0.007, PAINT, n=6)
    tint(P, s0, rgb)


def label(P, c, w, h, z, rgb):
    """A blank label or plate on a -Z face (no lettering)."""
    s0 = len(P.faces)
    cbox(P, (c[0] - w / 2, c[1] - h / 2, z - 0.002), (c[0] + w / 2, c[1] + h / 2, z + 0.001), PAINT, r=0.001)
    tint(P, s0, rgb)


def padlock(P, x, y, z):
    """A hasp and a brass padlock hanging from it on a -Z face at z."""
    s0 = len(P.faces)
    cbox(P, (x - 0.015, y - 0.04, z - 0.012), (x + 0.015, y + 0.04, z), GALV, r=0.003, bottom=True)
    hoop(P, (x, y - 0.045, z - 0.018), 0.014, 0.003, GALV, n=8, m=4, axis='x')
    s1 = len(P.faces)
    cbox(P, (x - 0.02, y - 0.1, z - 0.03), (x + 0.02, y - 0.055, z - 0.008), GALV, r=0.004, bottom=True)
    tint(P, s1, BRASS)


def cabinet_telecom_near(P):
    """The cross-connect cabinet, near: chamfered body on a base rail, rain lip, two door leaves with hinges, a
    T-handle and padlock, louvred vents low on the doors and high on the sides, a blank warning label and ID plate."""
    s0 = len(P.faces)
    cbox(P, (-0.55, 0.0, -0.275), (0.55, 0.1, 0.275), CONC, r=0.012)
    tint(P, s0, (0.5, 0.49, 0.46))
    s0 = len(P.faces)
    cbox(P, (-0.5, 0.1, -0.225), (0.5, 1.45, 0.225), PAINT, r=0.008)
    cbox(P, (-0.506, 0.1, -0.231), (0.506, 0.16, 0.231), PAINT, r=0.004)                          # base rail
    cbox(P, (-0.53, 1.45, -0.25), (0.53, 1.48, 0.25), PAINT, r=0.006, bottom=True)                # rain lip
    s1 = len(P.faces)
    cbox(P, (0.045, 0.78, -0.24), (0.075, 0.92, -0.232), GALV, r=0.003, bottom=True)              # T-handle
    P.tube((0.06, 0.86, -0.24), (0.06, 0.86, -0.255), 0.012, GALV, n=8)
    cbox(P, (0.03, 0.845, -0.262), (0.09, 0.875, -0.25), GALV, r=0.004, bottom=True)
    tint(P, s1, DULL)
    tint(P, s0, CAB)
    leaves(P, 0.485, 0.2, 1.4, -0.225, CAB)
    padlock(P, -0.04, 0.86, -0.232)
    for s in (-1, 1):
        louvres(P, (s * 0.25, 0.4, -0.2325), 0.3, 0.2, 5, 'z', -1, CAB)
        louvres(P, (s * 0.5005, 1.22, 0.0), 0.3, 0.22, 6, 'x', s, CAB)
    label(P, (-0.25, 1.22), 0.1, 0.06, -0.2325, LABEL)
    label(P, (0.25, 1.24), 0.08, 0.04, -0.2325, DULL)


@piece('cabinetTelecom', 'utility', (60, 24), 1500, place='back of the sidewalk or furniture zone; doors (-Z) out')
def cabinet_telecom(P):
    if P.near:
        return cabinet_telecom_near(P)
    blk(P, (-0.55, 0.0, -0.275), (0.55, 0.1, 0.275), CONC)
    boxt(P, (-0.5, 0.1, -0.225), (0.5, 1.45, 0.225), PAINT, CAB)
    if not P.far:
        boxt(P, (-0.53, 1.45, -0.25), (0.53, 1.48, 0.25), PAINT, CAB, True)                         # rain lip
        for s in (-1, 1):                                                                        # door leaves
            boxt(P, (min(s * 0.004, s * 0.485), 0.2, -0.231), (max(s * 0.004, s * 0.485), 1.4, -0.225), PAINT, CAB)


def pedestal_near(P):
    """The splice pedestal, near: the sloped cover with chamfered edges over its base, the lip where they meet, a
    penta-head security bolt, side vent slots and a blank tag."""
    s0 = len(P.faces)
    prof = [(-0.15, 0.0), (0.15, 0.0), (0.15, 0.938), (0.1382, 0.9476), (-0.1382, 0.8924), (-0.15, 0.878)]
    cext(P, prof, -0.15, 0.15, PAINT, axis='x', r=0.008)
    cbox(P, (-0.156, 0.27, -0.156), (0.156, 0.3, 0.156), PAINT, r=0.004, bottom=True)
    tint(P, s0, PED)
    s0 = len(P.faces)
    bolt(P, (0, 0.2, -0.15), (0, 0, -1), 0.012, GALV, h=0.009, n=5)
    tint(P, s0, DULL)
    for s in (-1, 1):
        s0 = len(P.faces)
        for y in (0.74, 0.77, 0.8):
            P.face([(s * 0.1502, y, -0.08), (s * 0.1502, y, 0.08), (s * 0.1502, y + 0.012, 0.08),
                    (s * 0.1502, y + 0.012, -0.08)], PAINT, toward=(s, 0, 0))
        tint(P, s0, VENT)
    label(P, (0, 0.62), 0.08, 0.05, -0.15, DULL)


@piece('pedestalTelecom', 'utility', (40, 0), 400, place='verge or back of the sidewalk')
def pedestal_telecom(P):
    if P.near:
        return pedestal_near(P)
    s0 = len(P.faces)
    blk(P, (-0.15, 0.0, -0.15), (0.15, 0.85, 0.15), PAINT)
    prism_x(P, [(-0.15, 0.85), (0.15, 0.85), (0.15, 0.95), (-0.15, 0.89)], -0.15, 0.15, PAINT)
    tint(P, s0, PED)


def padmount_near(P):
    """The pad-mounted transformer, near: the cabinet with its sloped front hood and chamfered edges on a sill, two
    door leaves with hinges, a handle, the hasp and padlock, cooling fins on two headers at the back, lifting lugs and
    blank labels."""
    s0 = len(P.faces)
    cbox(P, (-0.75, 0.0, -0.65), (0.75, 0.1, 0.65), CONC, r=0.015)
    tint(P, s0, (0.5, 0.49, 0.46))
    s0 = len(P.faces)
    prof = [(-0.55, 0.1), (0.55, 0.1), (0.55, 1.135), (0.535, 1.15), (-0.435, 1.15), (-0.4606, 1.1394),
            (-0.5394, 1.0606), (-0.55, 1.035)]
    cext(P, prof, -0.65, 0.65, PAINT, axis='x', r=0.012)
    cbox(P, (-0.66, 0.1, -0.56), (0.66, 0.15, 0.56), PAINT, r=0.006)                               # sill
    for x in (-0.66, 0.66):                                                                       # lifting lugs
        for z in (-0.4, 0.4):
            P.box((min(x, x * 1.03), 1.06, z - 0.03), (max(x, x * 1.03), 1.12, z + 0.03), PAINT)
    for i in range(9):                                                                            # cooling fins
        x = -0.44 + 0.11 * i
        P.box((x - 0.005, 0.26, 0.55), (x + 0.005, 0.94, 0.63), PAINT)
    for y in (0.24, 0.96):
        P.tube((-0.5, y, 0.59), (0.5, y, 0.59), 0.025, PAINT, n=8)
    P.tube((0.36, 0.5, -0.565), (0.36, 0.72, -0.565), 0.01, PAINT, n=6)                           # handle
    for y in (0.52, 0.7):
        P.tube((0.36, y, -0.556), (0.36, y, -0.566), 0.01, PAINT, n=6, caps=(False, False))
    tint(P, s0, PADMOUNT)
    leaves(P, 0.63, 0.17, 1.0, -0.55, PADMOUNT)
    padlock(P, 0.04, 0.62, -0.557)
    label(P, (-0.32, 0.8), 0.14, 0.09, -0.557, LABEL)
    label(P, (0.32, 0.9), 0.08, 0.04, -0.557, DULL)


@piece('cabinetElectric', 'utility', (60, 30), 1200, place='verge or lot edge on its pad; doors (-Z) to the access side')
def cabinet_electric(P):
    if P.near:
        return padmount_near(P)
    blk(P, (-0.75, 0.0, -0.65), (0.75, 0.1, 0.65), CONC)
    s0 = len(P.faces)
    prism_x(P, [(-0.55, 0.1), (0.55, 0.1), (0.55, 1.15), (-0.45, 1.15), (-0.55, 1.05)], -0.65, 0.65, PAINT)
    if not P.far:
        for s in (-1, 1):                                                                        # door leaves
            blk(P, (min(s * 0.004, s * 0.63), 0.17, -0.556), (max(s * 0.004, s * 0.63), 1.0, -0.55), PAINT)
    tint(P, s0, PADMOUNT)


def standpipe_near(P):
    """The fire department connection, near: the escutcheon with a raised rim and four screws, the pipe and its
    flange, the Y body, two swivel inlets with rocker lugs, their caps with pin lugs and the caps' chains."""
    s0 = len(P.faces)
    turned(P, [(0.15, 0.0), (0.15, 0.006), (0.14, 0.013), (0.125, 0.0145), (0.07, 0.016), (0.065, 0.02),
               (0.065, 0.15), (0.084, 0.152), (0.084, 0.17), (0.1, 0.185), (0.1, 0.225), (0.085, 0.24), (0.04, 0.245)],
           (0, 0.75, 0), (0, 0, -1), GALV, 16, caps=(False, True))
    for a in (0.785, 2.356, 3.927, 5.498):
        screw(P, (0.128 * math.cos(a), 0.75 + 0.128 * math.sin(a), -0.0142), (0, 0, -1), 0.007, GALV)
    for s in (-1, 1):
        a, b = (0.04 * s, 0.74, -0.215), (0.13 * s, 0.69, -0.28)
        P.tube(a, b, 0.045, GALV, n=12, caps=(False, False))
        d = (0.73 * s, -0.365, -0.584)
        turned(P, [(0.045, 0.0), (0.058, 0.004), (0.058, 0.024), (0.05, 0.028), (0.054, 0.03), (0.054, 0.052),
                   (0.044, 0.06), (0.018, 0.062)], b, d, GALV, 12, caps=(False, True))
        db = Vector(d).normalized()
        u = db.cross(Vector((0, 0, 1))).normalized()
        v = db.cross(u)
        for k in range(3):                                               # rocker lugs on the swivel, pin lugs on the cap
            q = 2 * math.pi * k / 3 + 0.3
            n_ = u * math.cos(q) + v * math.sin(q)
            p0 = Vector(b) + db * 0.014
            beam(P, p0 + n_ * 0.055, p0 + n_ * 0.072, 0.012, 0.014, GALV, up=tuple(db))
        for q in (0.0, math.pi):
            n_ = u * math.cos(q) + v * math.sin(q)
            p0 = Vector(b) + db * 0.042
            P.tube(p0 + n_ * 0.05, p0 + n_ * 0.066, 0.007, GALV, n=5)
        tip = Vector(b) + db * 0.062
        P.sweep(spline([tuple(tip), (0.16 * s, 0.6, -0.27), (0.09 * s, 0.6, -0.2), (0.05 * s, 0.66, -0.19)], 2),
                0.003, GALV, n=4, caps=(False, False))
    tint(P, s0, BRASS)


@piece('standpipe', 'utility', (220, 0), 1200, place='on a building wall beside the entrance', kind='wall')
def standpipe(P):
    if P.near:
        return standpipe_near(P)
    s0 = len(P.faces)
    P.tube((0, 0.75, 0.0), (0, 0.75, -0.012), 0.15, GALV, n=12, caps=(False, True))           # escutcheon plate
    P.tube((0, 0.75, -0.012), (0, 0.75, -0.15), 0.065, GALV, n=10, caps=(False, False))
    P.tube((0, 0.75, -0.15), (0, 0.75, -0.24), 0.092, GALV, n=10, caps=(True, True))            # the body of the Y
    for s in (-1, 1):
        P.tube((0.05 * s, 0.73, -0.22), (0.15 * s, 0.68, -0.3), 0.045, GALV, n=8, caps=(False, False))
        P.tube((0.15 * s, 0.68, -0.3), (0.17 * s, 0.67, -0.32), 0.052, GALV, n=8, caps=(False, True))
        P.sweep([(0.175 * s, 0.667, -0.316), (0.16 * s, 0.6, -0.27), (0.09 * s, 0.6, -0.2), (0.05 * s, 0.66, -0.19)],
                0.004, GALV, n=3, caps=(False, False))                          # the cap's chain
    tint(P, s0, BRASS)


# ---------------------------------------------------------------- service
DUMP, BIN, BAG, SAND = (0.04, 0.09, 0.14), (0.05, 0.12, 0.06), (0.012, 0.012, 0.014), (0.3, 0.27, 0.19)
CRATES = ((0.05, 0.08, 0.16), (0.25, 0.03, 0.02), (0.05, 0.08, 0.16))


def dumpster_near(P):
    """The 6-yard front-load container, near: chamfered body, rolled top rim, pressed ribs on every face, fork
    pockets with open ends, skids, two plastic lids with ribs, a front lip and hinges on brackets."""
    s0 = len(P.faces)
    prof = [(-0.6, 0.1), (0.75, 0.1), (0.75, 1.405), (0.735, 1.42), (-0.835, 1.42), (-0.8472, 1.4053)]
    cext(P, prof, -0.915, 0.915, PAINT, axis='x', r=0.01)
    for s in (-1, 1):
        a, b = sorted((s * 0.913, s * 0.935))
        cbox(P, (a, 1.36, -0.84), (b, 1.42, 0.75), PAINT, r=0.005, bottom=True)                 # rim
        for z in (-0.3, 0.1, 0.45):                                                             # side ribs
            P.box((a, 0.12, z - 0.03), (b - 0.004 if s > 0 else b, 1.36, z + 0.03), PAINT)
        a, b = sorted((s * 0.915, s * 0.985))
        cbox(P, (a, 0.95, -0.55), (b, 1.12, 0.45), PAINT, r=0.006, bottom=True)                 # fork pocket
    cbox(P, (-0.935, 1.36, 0.748), (0.935, 1.42, 0.772), PAINT, r=0.005, bottom=True)
    cbox(P, (-0.935, 1.36, -0.87), (0.935, 1.42, -0.84), PAINT, r=0.005, bottom=True)
    n = (0.0, -0.186, -0.9825)                                                                  # the front's normal
    for x in (-0.6, 0.0, 0.6):
        P.box((x - 0.03, 0.12, 0.748), (x + 0.03, 1.36, 0.768), PAINT)
        beam(P, (x, 0.13 - 0.01 * n[1], -0.6017 + 0.01 * n[2]), (x, 1.35, -0.8323 + 0.01 * n[2]), 0.06, 0.02, PAINT,
             up=n, r=0.004)
    tint(P, s0, DUMP)
    s0 = len(P.faces)
    for s in (-1, 1):                                                                           # the pockets' ends
        for z, f in ((-0.5505, -1), (0.4505, 1)):
            xs = sorted((s * 0.925, s * 0.975))
            P.face([(xs[0], 0.96, z), (xs[1], 0.96, z), (xs[1], 1.11, z), (xs[0], 1.11, z)], PAINT, toward=(0, 0, f))
    tint(P, s0, VENT)
    s0 = len(P.faces)
    for x in (-0.7, 0.7):
        cbox(P, (x - 0.05, 0.0, -0.6), (x + 0.05, 0.1, 0.75), GALV, r=0.006)                     # skids
    bolt(P, (0.0, 0.2, -0.62), (0, -0.186, -0.9825), 0.02, GALV, h=0.012)                       # drain plug
    tint(P, s0, DGREY)
    s0 = len(P.faces)
    for x in (-0.46, 0.46):                                                                     # lids
        cext(P, [(-0.86, 1.42), (0.76, 1.495), (0.76, 1.535), (-0.86, 1.46)], x - 0.448, x + 0.448, PLASTIC, axis='x',
             r=0.01)
        cbox(P, (x - 0.448, 1.385, -0.884), (x + 0.448, 1.46, -0.862), PLASTIC, r=0.006, bottom=True)
        for o in (-0.28, 0.0, 0.28):
            beam(P, (x + o, 1.464, -0.84), (x + o, 1.539, 0.74), 0.045, 0.012, PLASTIC, up=(0, 0.999, -0.046))
        for o in (-0.3, 0.3):                                                                    # hinges
            cbox(P, (x + o - 0.03, 1.4, 0.75), (x + o + 0.03, 1.52, 0.775), GALV, r=0.004, bottom=True)
        P.tube((x - 0.42, 1.5, 0.765), (x + 0.42, 1.5, 0.765), 0.01, GALV, n=6)
    tint(P, s0, (0.02, 0.02, 0.02))


@piece('dumpster', 'service', (160, 48), 2500, place='alleys, lots, behind buildings; lids up, front (-Z) to the truck')
def dumpster(P):
    if P.near:
        return dumpster_near(P)
    s0 = len(P.faces)
    prism_x(P, [(-0.6, 0.1), (0.75, 0.1), (0.75, 1.42), (-0.85, 1.42)], -0.915, 0.915, PAINT)
    tint(P, s0, DUMP)
    for x in (-0.7, 0.7):
        boxt(P, (x - 0.05, 0.0, -0.6), (x + 0.05, 0.1, 0.75), GALV, DGREY)                        # skids
    if P.far:
        boxt(P, (-0.915, 1.42, -0.85), (0.915, 1.52, 0.75), PLASTIC, (0.02, 0.02, 0.02))
        return
    for x in (-0.46, 0.46):
        s0 = len(P.faces)
        obox(P, (x, 1.47, -0.05), (0.9, 0.05, 1.62), PLASTIC, rx=-0.06)
        tint(P, s0, (0.02, 0.02, 0.02))
    for s in (-1, 1):
        boxt(P, (0.915 * s - (0.07 if s < 0 else 0), 0.95, -0.55), (0.915 * s + (0.07 if s > 0 else 0), 1.12, 0.45),
             PAINT, DUMP, True)                                                                  # fork pockets


def wheeled_bin_near(P):
    """The 240-litre cart, near: a tapered body with rounded corners and a flared collar, a domed lid with a front tab
    and hinge lugs, the handle on its mouldings, the lifter's comb bar, the axle housing, wheels with treads and hubs."""
    s0 = len(P.faces)
    ring = lambda y, hw, hd: [(x, y, z) for x, z in crect(-hw, -hd, hw, hd, 0.05)]
    P.loft([ring(0.06, 0.24, 0.3), ring(0.9, 0.275, 0.345), ring(0.92, 0.29, 0.36), ring(0.975, 0.29, 0.36)], PLASTIC,
           caps=(True, False), smooth=50)
    cbox(P, (-0.2, 0.0, -0.33), (0.2, 0.065, -0.26), PLASTIC, r=0.008)                           # front foot
    cext(P, [(-0.38, 0.975), (0.37, 0.975), (0.37, 1.01), (0.2, 1.028), (-0.2, 1.028), (-0.38, 1.01)], -0.3, 0.3,
         PLASTIC, axis='x', r=0.008)                                                               # lid
    cbox(P, (-0.06, 0.95, -0.396), (0.06, 1.0, -0.378), PLASTIC, r=0.005, bottom=True)
    for x in (-0.15, 0.15):
        P.tube((x - 0.04, 0.985, 0.37), (x + 0.04, 0.985, 0.37), 0.016, PLASTIC, n=8)
    P.tube((-0.25, 0.97, 0.39), (0.25, 0.97, 0.39), 0.02, PLASTIC, n=10)                          # handle
    for x in (-0.22, 0.22):
        cbox(P, (x - 0.02, 0.9, 0.33), (x + 0.02, 0.985, 0.395), PLASTIC, r=0.006, bottom=True)
    cbox(P, (-0.2, 0.84, -0.36), (0.2, 0.88, -0.335), PLASTIC, r=0.006, bottom=True)               # comb bar
    cbox(P, (-0.24, 0.04, 0.24), (0.24, 0.17, 0.33), PLASTIC, r=0.01, bottom=True)                # axle housing
    tint(P, s0, BIN)
    s0 = len(P.faces)
    for s in (-1, 1):
        turned(P, [(0.035, 0.0), (0.085, 0.0), (0.1, 0.01), (0.1, 0.05), (0.085, 0.06), (0.035, 0.06)],
               (0.25 * s, 0.1, 0.3), (s, 0, 0), RUBBER, 16, caps=(False, False))
    P.tube((-0.32, 0.1, 0.3), (0.32, 0.1, 0.3), 0.012, GALV, n=6)                                 # axle
    tint(P, s0, (0.02, 0.02, 0.02))
    s0 = len(P.faces)
    for s in (-1, 1):
        turned(P, [(0.035, 0.0), (0.045, 0.004), (0.045, 0.058), (0.02, 0.064)], (0.25 * s, 0.1, 0.3), (s, 0, 0),
               PLASTIC, 10)
    tint(P, s0, (0.12, 0.12, 0.12))


@piece('wheeledBin', 'service', (150, 0), 1500, place='kerb on collection day, behind buildings; lid hinge and '
       'wheels on +Z')
def wheeled_bin(P):
    if P.near:
        return wheeled_bin_near(P)
    s0 = len(P.faces)
    ring = lambda y, hw, hd: [(-hw, y, -hd), (hw, y, -hd), (hw, y, hd), (-hw, y, hd)]
    P.loft([ring(0.06, 0.24, 0.3), ring(0.98, 0.28, 0.35)], PLASTIC, caps=(True, False))
    blk(P, (-0.2, 0.0, -0.33), (0.2, 0.06, -0.26), PLASTIC)                                      # front foot
    blk(P, (-0.3, 0.98, -0.38), (0.3, 1.03, 0.37), PLASTIC, True)                                 # lid
    P.tube((-0.25, 0.97, 0.39), (0.25, 0.97, 0.39), 0.02, PLASTIC, n=6)                           # handle
    tint(P, s0, BIN)
    for s in (-1, 1):
        s0 = len(P.faces)
        P.tube((0.25 * s, 0.1, 0.3), (0.31 * s, 0.1, 0.3), 0.1, RUBBER, n=seg(P, 10))
        tint(P, s0, (0.02, 0.02, 0.02))
    P.tube((-0.25, 0.1, 0.3), (0.25, 0.1, 0.3), 0.012, GALV, n=4)                                 # axle


def bag(P, x, z, rx, ry, rz, y0=0.0, seed=1):
    """A full bag (mid, far: a lumpy ellipsoid); near: a sack with a flattened bottom, folds and lumps, narrowing to
    the gathered neck, its knot and two ears, as tall as the mid level's bag."""
    c = math.cos(math.pi / 5)
    s0 = len(P.faces)
    if not P.near:
        blob(P, (x, y0 + ry * c, z), (rx, ry, rz), PLASTIC, nu=seg(P, 8), nv=5, seed=seed, rough=0.1)
        return tint(P, s0, BAG)
    h, n = 2 * ry * c * 0.93, 14
    prof = [(0.0, 0.55), (0.03, 0.85), (0.12, 0.97), (0.3, 1.0), (0.5, 0.97), (0.68, 0.86), (0.8, 0.66), (0.88, 0.42),
            (0.92, 0.2), (0.95, 0.09)]
    rings = []
    for k, (t, f) in enumerate(prof):
        ring = []
        for i in range(n):
            a = 2 * math.pi * i / n
            g = f
            if 0 < k < len(prof) - 1:
                g *= (1 + 0.05 * math.sin(5 * a + seed * 1.7 + t * 4) + 0.03 * math.sin(9 * a + seed * 3.1)) * \
                     (1 + 0.06 * math.sin(seed * 12.9898 + k * 7.31 + i * 3.77) * math.sin(seed * 4.1 + i * 1.9))
            ring.append((x + rx * g * math.cos(a), y0 + h * t, z + rz * g * math.sin(a)))
        rings.append(ring)
    P.loft(rings, PLASTIC, caps=(True, True), smooth=70)
    top = y0 + h * 0.95
    P.tube((x, top - 0.01, z), (x, top + 0.03, z), 0.018, PLASTIC, n=6, r1=0.026)                   # the neck
    blob(P, (x, top + 0.04, z), (0.032, 0.022, 0.032), PLASTIC, nu=6, nv=4, seed=seed + 5, rough=0.2)
    a = seed * 2.3
    for k in (-1, 1):                                                                             # its ears
        blob(P, (x + k * 0.05 * math.cos(a), top + 0.045, z + k * 0.05 * math.sin(a)), (0.045, 0.014, 0.03), PLASTIC,
             nu=6, nv=4, seed=seed + 7 + k, rough=0.25)
    tint(P, s0, BAG)


@piece('rubbishBags', 'service', (240, 0), 1500, place='kerb at night before collection, beside a wall')
def rubbish_bags(P):
    bag(P, -0.27, 0.0, 0.28, 0.3, 0.26, seed=1)
    bag(P, 0.27, 0.05, 0.27, 0.28, 0.25, seed=2)
    bag(P, 0.02, -0.05, 0.25, 0.22, 0.23, y0=0.42, seed=3)


@piece('pallet', 'service', (200, 0), 800, place='lots and alleys, flat or leaning on a wall')
def pallet(P):
    if P.near:                                       # chamfered boards of differing tone, notched stringers, nails
        tones = (0.92, 1.08, 0.85, 1.0, 1.15, 0.95, 1.05, 0.88, 1.12, 1.0)
        for i, x in enumerate((-0.5, 0.0, 0.5)):
            s0 = len(P.faces)
            slat(P, -0.508, 0.508, (x, 0.008), 0.14, 0.016, TIMBER, axis='z', r=0.0, e=0.0)
            tint(P, s0, tuple(c * tones[i + 7] for c in PALE_WOOD))
        s0 = len(P.faces)
        for z in (-0.489, 0.0, 0.489):
            for x0, x1 in ((-0.6095, -0.42), (-0.15, 0.15), (0.42, 0.6095)):
                P.box((x0, 0.016, z - 0.019), (x1, 0.105, z + 0.019), TIMBER, caps=(False, False))
            for x0, x1 in ((-0.42, -0.15), (0.15, 0.42)):
                P.box((x0, 0.054, z - 0.019), (x1, 0.105, z + 0.019), TIMBER, caps=(True, False))
        for x in (-0.6095, 0.6095):
            for z in (-0.489, 0.0, 0.489):
                P.face([(x, 0.016, z - 0.019), (x, 0.016, z + 0.019), (x, 0.105, z + 0.019), (x, 0.105, z - 0.019)], TIMBER,
                       toward=(x, 0, 0))
        tint(P, s0, tuple(c * 0.8 for c in PALE_WOOD))
        for i in range(7):
            x = -0.54 + 1.08 * i / 6
            s0 = len(P.faces)
            slat(P, -0.508, 0.508, (x, 0.113), 0.14, 0.016, TIMBER, axis='z', r=0.004, e=0.003)
            tint(P, s0, tuple(c * tones[i] for c in PALE_WOOD))
        s0 = len(P.faces)
        for i in range(7):
            x = -0.54 + 1.08 * i / 6
            for z in (-0.489, 0.0, 0.489):
                P.face([(x - 0.005, 0.1215, z - 0.005), (x + 0.005, 0.1215, z - 0.005), (x + 0.005, 0.1215, z + 0.005),
                        (x - 0.005, 0.1215, z + 0.005)], TIMBER, toward=UP)
        tint(P, s0, (0.04, 0.035, 0.03))
        return
    s0 = len(P.faces)
    for x in (-0.5, 0.0, 0.5):                                       # bottom boards across the stringers
        blk(P, (x - 0.07, 0.0, -0.508), (x + 0.07, 0.016, 0.508), TIMBER)
    for z in (-0.489, 0.0, 0.489):                                   # stringers along X
        blk(P, (-0.6095, 0.016, z - 0.019), (0.6095, 0.105, z + 0.019), TIMBER, True)
    for i in range(7):                                               # top deck boards
        x = -0.54 + 1.08 * i / 6
        blk(P, (x - 0.07, 0.105, -0.508), (x + 0.07, 0.121, 0.508), TIMBER, True)
    tint(P, s0, PALE_WOOD)


def crate_near(P, x, y, rgb):
    """A dairy crate, near: open top with a rim and an inside, the hand holds and the grid of openings in its walls."""
    s0 = len(P.faces)
    o = crect(x - 0.165, -0.165, x + 0.165, 0.165, 0.02)
    i = inset(o, 0.012)
    P.loft([[(u, y, v) for u, v in o], [(u, y + 0.28, v) for u, v in o], [(u, y + 0.28, v) for u, v in i],
            [(u, y + 0.025, v) for u, v in i]], PLASTIC, caps=(True, True), smooth=40)
    tint(P, s0, rgb)
    s0 = len(P.faces)
    for f in (-1, 1):
        for k in range(3):
            for y0, y1 in ((0.05, 0.12), (0.15, 0.22)):
                a, b = -0.13 + 0.09 * k, -0.06 + 0.09 * k
                P.face([(x + a, y + y0, f * 0.1652), (x + b, y + y0, f * 0.1652), (x + b, y + y1, f * 0.1652),
                        (x + a, y + y1, f * 0.1652)], PLASTIC, toward=(0, 0, f))
                if y0 < 0.1:
                    P.face([(x + f * 0.1652, y + y0, a), (x + f * 0.1652, y + y0, b), (x + f * 0.1652, y + y1, b),
                            (x + f * 0.1652, y + y1, a)], PLASTIC, toward=(f, 0, 0))
        P.face([(x + f * 0.1652, y + 0.2, -0.06), (x + f * 0.1652, y + 0.2, 0.06), (x + f * 0.1652, y + 0.25, 0.06),
                (x + f * 0.1652, y + 0.25, -0.06)], PLASTIC, toward=(f, 0, 0))                    # hand hold
    tint(P, s0, tuple(c * 0.25 for c in rgb))


@piece('crateStack', 'service', (120, 0), 1200, place='alleys, loading docks, beside shop doors')
def crate_stack(P):
    for (x, y), rgb in zip(((-0.17, 0.0), (0.17, 0.0), (0.0, 0.28)), CRATES):
        if P.near:
            crate_near(P, x, y, rgb)
            continue
        s0 = len(P.faces)
        blk(P, (x - 0.165, y, -0.165), (x + 0.165, y + 0.28, 0.165), PLASTIC, y > 0)
        tint(P, s0, rgb)


def clip_x(pts, x0, x1):
    """A convex polygon (x, y) clipped to x0 <= x <= x1."""
    for lim, keep in ((x0, lambda p: p[0] >= x0), (x1, lambda p: p[0] <= x1)):
        out = []
        for a, b in zip(pts, pts[1:] + pts[:1]):
            if keep(a):
                out.append(a)
            if keep(a) != keep(b):
                t = (lim - a[0]) / (b[0] - a[0])
                out.append((lim, a[1] + (b[1] - a[1]) * t))
        pts = out
    return pts


def barricade_near(P):
    """The Type II barricade, near: chamfered rails with orange diagonal stripes on both faces, bolted to spreaders
    across the A-frame legs, the legs' top blocks and foot pads, a sandbag on one foot."""
    for y in (0.5, 0.8):
        s0 = len(P.faces)
        cbox(P, (-0.6, y - 0.1, -0.015), (0.6, y + 0.1, 0.015), PLASTIC, r=0.006, bottom=True)
        tint(P, s0, WHITE)
        s0 = len(P.faces)
        for i in range(-4, 4):
            x = i * 0.2
            q = clip_x([(x, y - 0.094), (x + 0.1, y - 0.094), (x + 0.288, y + 0.094), (x + 0.188, y + 0.094)], -0.594, 0.594)
            for f in (-1, 1):
                if len(q) >= 3:
                    P.face([(a, b, f * 0.0155) for a, b in q], PLASTIC, toward=(0, 0, f))
        tint(P, s0, ORANGE)
    for x in (-0.5, 0.5):
        s0 = len(P.faces)
        for s in (-1, 1):
            leg = lambda y, zc: [(x + u, y, zc + v) for u, v in crect(-0.025, -0.02, 0.025, 0.02, 0.006)]
            P.loft([leg(0.0, s * 0.28), leg(0.95, s * 0.02)], PLASTIC, caps=(False, True), smooth=50)
            cbox(P, (x - 0.04, 0.0, s * 0.28 - 0.04), (x + 0.04, 0.022, s * 0.28 + 0.04), PLASTIC, r=0.006)
        cbox(P, (x - 0.032, 0.89, -0.045), (x + 0.032, 0.95, 0.045), PLASTIC, r=0.008)
        for y in (0.5, 0.8):
            zl = 0.02 + 0.26 * (1 - y / 0.95)
            cbox(P, (x - 0.012, y - 0.012, -zl), (x + 0.012, y + 0.012, zl), PLASTIC, r=0.003, bottom=True)
        tint(P, s0, WHITE)
        s0 = len(P.faces)
        for y in (0.5, 0.8):
            for f in (-1, 1):
                bolt(P, (x, y, f * 0.0155), (0, 0, f), 0.009, GALV, h=0.006)
        tint(P, s0, DGREY)
    s0 = len(P.faces)
    blob(P, (-0.5, 0.055, -0.24), (0.13, 0.045, 0.075), PLASTIC, nu=10, nv=5, seed=4, rough=0.06)
    tint(P, s0, SAND)


@piece('barricade', 'service', (200, 0), 1000, place='road works, closed sidewalks; rails face +-Z')
def barricade(P):
    if P.near:
        return barricade_near(P)
    for y in (0.5, 0.8):
        s0 = len(P.faces)
        blk(P, (-0.6, y - 0.1, -0.015), (0.6, y + 0.1, 0.015), PLASTIC, True)
        tint(P, s0, WHITE)
        s0 = len(P.faces)
        for i in range(-4, 4):                                          # the stripes, a face each way
            x = i * 0.2
            q = clip_x([(x, y - 0.1), (x + 0.1, y - 0.1), (x + 0.3, y + 0.1), (x + 0.2, y + 0.1)], -0.6, 0.6)
            for f in (-1, 1):
                if len(q) >= 3:
                    P.face([(a, b, f * 0.0155) for a, b in q], PLASTIC, toward=(0, 0, f))
        tint(P, s0, ORANGE)
    for x in (-0.5, 0.5):
        for s in (-1, 1):
            s0 = len(P.faces)
            P.loft([[(x - 0.025, 0.0, s * 0.28 - 0.02), (x + 0.025, 0.0, s * 0.28 - 0.02), (x + 0.025, 0.0, s * 0.28 + 0.02),
                     (x - 0.025, 0.0, s * 0.28 + 0.02)],
                    [(x - 0.025, 0.95, s * 0.02 - 0.02), (x + 0.025, 0.95, s * 0.02 - 0.02),
                     (x + 0.025, 0.95, s * 0.02 + 0.02), (x - 0.025, 0.95, s * 0.02 + 0.02)]], PLASTIC, caps=(False, True))
            tint(P, s0, WHITE)
        if not P.far:                                                  # spreaders across the legs under the rails
            s0 = len(P.faces)
            for y in (0.5, 0.8):
                zl = 0.02 + 0.26 * (1 - y / 0.95)
                blk(P, (x - 0.015, y - 0.015, -zl), (x + 0.015, y + 0.015, zl), PLASTIC, True)
            tint(P, s0, WHITE)


@piece('crowdBarrier', 'service', (300, 0), 1500, place='events, closed sidewalks, in a row along X (2.3 m apart)')
def crowd_barrier(P):
    if P.near:                                       # rounded frame corners, couplers, rubber-capped feet
        arc = lambda cx, angles: [(cx + 0.07 * math.cos(a), 1.0 + 0.07 * math.sin(a), 0) for a in angles]
        P.sweep([(-1.15, 0.12, 0)] + arc(-1.08, (math.pi, 5 * math.pi / 6, 2 * math.pi / 3, math.pi / 2))
                + arc(1.08, (math.pi / 2, math.pi / 3, math.pi / 6, 0.0)) + [(1.15, 0.12, 0)], 0.019, GALV, n=10)
        P.tube((-1.15, 0.2, 0), (1.15, 0.2, 0), 0.015, GALV, n=8)
        for i in range(12):
            x = -1.0 + 2.0 * i / 11
            P.tube((x, 0.2, 0), (x, 1.07, 0), 0.009, GALV, n=6, caps=(False, False))
        for x in (-1.05, 1.05):
            cbox(P, (x - 0.025, 0.0, -0.28), (x + 0.025, 0.012, 0.28), GALV, r=0.003)
            P.tube((x, 0.012, 0), (-1.15 if x < 0 else 1.15, 0.13, 0), 0.015, GALV, n=8)
            s0 = len(P.faces)
            for z in (-1, 1):
                cbox(P, (x - 0.028, 0.0, z * 0.28 - 0.02), (x + 0.028, 0.016, z * 0.28 + 0.02), RUBBER, r=0.004)
            tint(P, s0, (0.02, 0.02, 0.02))
        for y in (0.35, 0.95):                                             # couplers: tabs on the left, hooks on the right
            cbox(P, (-1.196, y - 0.015, -0.012), (-1.16, y + 0.015, 0.012), GALV, r=0.003, bottom=True)
            P.sweep([(1.16, y, 0), (1.19, y, 0), (1.19, y - 0.05, 0)], 0.007, GALV, n=5)
        return
    P.sweep([(-1.15, 0.12, 0), (-1.15, 1.07, 0), (1.15, 1.07, 0), (1.15, 0.12, 0)], 0.019, GALV, n=6)
    P.tube((-1.15, 0.2, 0), (1.15, 0.2, 0), 0.015, GALV, n=6)
    for i in range(6):                                 # 3 cm bars at twice the pitch (the near level has the 12)
        x = -1.0 + 2.0 * i / 5
        P.tube((x, 0.2, 0), (x, 1.07, 0), 0.015, GALV, n=4, caps=(False, False))
    for x in (-1.05, 1.05):
        blk(P, (x - 0.025, 0.0, -0.3), (x + 0.025, 0.012, 0.3), GALV)
        P.tube((x, 0.012, 0), (-1.15 if x < 0 else 1.15, 0.13, 0), 0.015, GALV, n=4)


# ---------------------------------------------------------------- boundaries
def footing(P, x, r):
    """A post's concrete collar, crowned to shed water."""
    s0 = len(P.faces)
    P.lathe([(r, 0.0), (r * 0.95, 0.02), (r * 0.6, 0.03)], CONC, 12, c=(x, 0.0), caps=(False, True))
    tint(P, s0, (0.42, 0.41, 0.38))


@piece('fenceChainlink', 'boundaries', (100, 20), 600, place='property lines, lots; repeats along +X, start post at '
       'x = 0', kind='module', L=3.05)
def fence_chainlink(P):
    if P.near:                                       # line post in a footing, its loop cap round the rail, a sleeve
        footing(P, 0.0, 0.055)
        P.lathe([(0.03, 0.0), (0.03, 0.9), (0.03, 1.78)], GALV, 12, caps=(False, False))
        cbox(P, (-0.035, 1.775, -0.032), (0.035, 1.84, 0.032), GALV, r=0.008, bottom=True)
        P.tube((0.0, 1.81, 0.0), (3.05, 1.81, 0.0), 0.021, GALV, n=10, caps=(False, False))
        P.tube((1.45, 1.81, 0.0), (1.6, 1.81, 0.0), 0.0235, GALV, n=10)
        for y in (0.4, 0.9, 1.4):                                          # wire ties on the post
            P.lathe([(0.0315, y - 0.003), (0.0315, y + 0.003)], GALV, 8, c=(0.0, 0.0), caps=(False, False))
        card(P, [(0.0, 0.05, 0.0), (3.05, 0.05, 0.0), (3.05, 1.8, 0.0), (0.0, 1.8, 0.0)], WIRE)
        return
    P.lathe([(0.03, 0.0), (0.03, 1.86)], GALV, seg(P, 8))
    P.tube((0.0, 1.81, 0.0), (3.05, 1.81, 0.0), 0.021, GALV, n=seg(P, 6), caps=(False, False))
    card(P, [(0.0, 0.05, 0.0), (3.05, 0.05, 0.0), (3.05, 1.8, 0.0), (0.0, 1.8, 0.0)], WIRE)


@piece('fencePost', 'boundaries', (100, 0), 400, place='the last post of a fence run, and beside gates')
def fence_post(P):
    if P.near:                                       # footing, domed cap, tension bands with ears, the tension bar
        footing(P, 0.0, 0.07)
        P.lathe([(0.0365, 0.0), (0.0365, 0.9), (0.0365, 1.86), (0.042, 1.862), (0.042, 1.895), (0.034, 1.912),
                 (0.018, 1.92)], GALV, 12)
        for y in (0.3, 0.9, 1.5):
            P.lathe([(0.039, y - 0.012), (0.039, y + 0.012)], GALV, 12, caps=(False, False))
            P.box((0.036, y - 0.012, -0.007), (0.058, y + 0.012, 0.007), GALV)
        P.box((0.058, 0.06, -0.0025), (0.066, 1.78, 0.0025), GALV)
        cbox(P, (0.034, 1.79, -0.026), (0.07, 1.83, 0.026), GALV, r=0.006, bottom=True)          # rail end cup
        return
    P.lathe([(0.0365, 0.0), (0.0365, 1.86), (0.042, 1.86), (0.042, 1.9), (0.02, 1.92)], GALV, seg(P, 8))
    P.box((0.05, 0.06, -0.005), (0.07, 1.78, 0.005), GALV, caps=(False, True))            # tension bar, 2 cm here
    P.box((0.034, 1.79, -0.026), (0.07, 1.83, 0.026), GALV, caps=(True, True))            # rail end cup


@piece('fenceGate', 'boundaries', (110, 30), 600, place='between two fence posts 1.22 m apart, hinge at x = 0; '
       'swings about the hinge post', kind='mounted', at='the hinge post\'s axis at the ground; the leaf spans x 0..1.22, '
       '40 mm above the ground')
def fence_gate(P):
    n = 10 if P.near else 8 if not P.far else 3
    P.sweep([(0.06, 0.06, 0), (0.06, 1.8, 0), (1.16, 1.8, 0), (1.16, 0.06, 0), (0.0601, 0.0601, 0)], 0.021, GALV,
            n=n, caps=(False, False))
    card(P, [(0.06, 0.06, 0.0), (1.16, 0.06, 0.0), (1.16, 1.8, 0.0), (0.06, 1.8, 0.0)], WIRE)
    if P.far:
        return
    P.tube((0.06, 0.93, 0), (1.16, 0.93, 0), 0.016, GALV, n=8 if P.near else 6, caps=(False, False))
    if P.near:                                       # hinge knuckles and lugs toward the post, the fork latch
        for y in (0.25, 1.6):
            P.lathe([(0.028, y - 0.035), (0.028, y + 0.035)], GALV, 10, c=(0.06, 0.0))
            cbox(P, (0.012, y - 0.02, -0.01), (0.04, y + 0.02, 0.01), GALV, r=0.003, bottom=True)
            bolt(P, (0.026, y, 0.01), (0, 0, 1), 0.007, GALV, h=0.005)
        cbox(P, (1.14, 0.92, -0.02), (1.205, 0.96, 0.02), GALV, r=0.005, bottom=True)
        P.tube((1.17, 0.96, 0.0), (1.17, 1.04, 0.0), 0.008, GALV, n=6)


def iron_post(P):
    """A square fence post, near: chamfered, a cap plate and a ball finial."""
    cbox(P, (-0.032, 0.0, -0.032), (0.032, 1.6, 0.032), IRON, r=0.004)
    P.lathe([(0.045, 1.6), (0.045, 1.612), (0.03, 1.618), (0.012, 1.625), (0.012, 1.64), (0.026, 1.652), (0.03, 1.668),
             (0.024, 1.684), (0.01, 1.696), (0.0, 1.7)], IRON, 12, caps=(True, False))


@piece('fenceIron', 'boundaries', (480, 40), 2500, place='front yards, parks, lots; repeats along +X', kind='module',
       L=2.44)
def fence_iron(P):
    if P.near:                                       # channel rails, 19 square pickets with flared spear tops
        iron_post(P)
        for y in (0.12, 1.38):
            cbox(P, (0.032, y, -0.015), (2.408, y + 0.04, 0.015), IRON, r=0.003, bottom=True)
        sq = lambda x, y, h: [(x - h, y, -h), (x + h, y, -h), (x + h, y, h), (x - h, y, h)]
        for i in range(19):
            x = 0.12 + i * 0.12
            P.loft([[(u, 0.08, v) for u, v in crect(x - 0.0095, -0.0095, x + 0.0095, 0.0095, 0.002)],
                    [(u, 1.47, v) for u, v in crect(x - 0.0095, -0.0095, x + 0.0095, 0.0095, 0.002)]], IRON,
                   caps=(False, False), smooth=50)
            P.loft([sq(x, 1.468, 0.0095), sq(x, 1.482, 0.016), sq(x, 1.49, 0.012), sq(x, 1.52, 0.001)], IRON,
                   caps=(True, True), smooth=30)
        return
    blk(P, (-0.032, 0.0, -0.032), (0.032, 1.6 + 0.1 * P.far, 0.032), IRON)
    for y in (0.12, 1.38):
        blk(P, (0.032, y, -0.015), (2.44 - 0.032, y + 0.04, 0.015), IRON, True)
    if P.far:
        card(P, [(0.032, 0.0, 0.0), (2.408, 0.0, 0.0), (2.408, 1.52, 0.0), (0.032, 1.52, 0.0)], WIRE)
        return
    P.lathe([(0.045, 1.6), (0.045, 1.62), (0.03, 1.66), (0.01, 1.7)], IRON, 6)             # post finial
    for i in range(10):                              # 3 cm pickets at twice the pitch (the near level has the 19)
        x = 0.12 + i * 0.24
        blk(P, (x - 0.015, 0.08, -0.015), (x + 0.015, 1.47, 0.015), IRON)
        P.loft([[(x - 0.015, 1.47, -0.015), (x + 0.015, 1.47, -0.015), (x + 0.015, 1.47, 0.015),
                 (x - 0.015, 1.47, 0.015)], [(x - 0.001, 1.52, -0.001), (x + 0.001, 1.52, -0.001),
                                             (x + 0.001, 1.52, 0.001), (x - 0.001, 1.52, 0.001)]], IRON, caps=(False, True))


@piece('fenceTimber', 'boundaries', (260, 40), 1200, place='back yards, alleys; boards (-Z) face out', kind='module',
       L=2.44)
def fence_timber(P):
    if P.near:                                       # chamfered post and rails, dog-eared boards of differing tone, nails
        s0 = len(P.faces)
        P.loft([[(x, y, z) for x, z in crect(-0.0445, -0.0445, 0.0445, 0.0445, 0.005)] for y in (0.0, 1.86)] +
               [[(x, 1.88, z) for x, z in crect(-0.03, -0.03, 0.03, 0.03, 0.004)]], TIMBER, caps=(False, True), smooth=40)
        for y in (0.3, 1.5):
            slat(P, 0.0445, 2.3955, (-0.0255, y + 0.0445), 0.038, 0.089, TIMBER, axis='x', r=0.004, e=0.002)
        tint(P, s0, tuple(c * 0.85 for c in PALE_WOOD))
        for i in range(17):
            x = 0.0445 + i * 0.1408
            x0, x1 = x + 0.002, x + 0.1388
            s0 = len(P.faces)
            cext(P, [(x0, 0.05), (x1, 0.05), (x1, 1.805), (x1 - 0.025, 1.83), (x0 + 0.025, 1.83), (x0, 1.805)], -0.0605,
                 -0.0445, TIMBER, axis='z', r=0.002)
            f = 0.82 + 0.3 * ((i * 7919) % 17) / 16
            tint(P, s0, tuple(c * f * (1.0 if i % 5 else 0.9) for c in PALE_WOOD))
        s0 = len(P.faces)
        for i in range(17):
            x = 0.0445 + i * 0.1408 + 0.0704
            for y in (0.3445, 1.5445):
                P.face([(x - 0.004, y - 0.004, -0.0606), (x + 0.004, y - 0.004, -0.0606), (x + 0.004, y + 0.004, -0.0606),
                        (x - 0.004, y + 0.004, -0.0606)], TIMBER, toward=(0, 0, -1))
        tint(P, s0, (0.03, 0.03, 0.03))
        return
    s0 = len(P.faces)
    blk(P, (-0.0445, 0.0, -0.0445), (0.0445, 1.88, 0.0445), TIMBER)
    for y in (0.3, 1.5):                             # rails flush with the post's face, the boards nailed on them
        blk(P, (0.0445, y, -0.0445), (2.44 - 0.0445, y + 0.089, -0.0065), TIMBER, True)
    if P.far:
        card(P, [(0.0, 0.05, -0.0445), (2.44, 0.05, -0.0445), (2.44, 1.83, -0.0445), (0.0, 1.83, -0.0445)], TIMBER)
    else:
        for i in range(17):
            x = 0.0445 + i * 0.1408
            blk(P, (x + 0.002, 0.05, -0.0605), (x + 0.1388, 1.83, -0.0445), TIMBER, True)
    tint(P, s0, PALE_WOOD)


@piece('lowWall', 'boundaries', (30, 24), 400, place='frontage and lot edges; repeats along +X', kind='module', L=2.0)
def low_wall(P):
    if P.near:                                       # chamfered pour with its tie holes and a control joint, the coping
        s0 = len(P.faces)
        cbox(P, (0.0, 0.0, -0.15), (2.0, 0.55, 0.15), CONC, r=0.01, top=False)
        tint(P, s0, (0.5, 0.49, 0.45))
        s0 = len(P.faces)
        cbox(P, (0.0, 0.55, -0.18), (2.0, 0.6, 0.18), CONC, r=0.008, bottom=True)
        tint(P, s0, (0.55, 0.54, 0.5))
        s0 = len(P.faces)
        for f in (-1, 1):
            for x in (0.25, 0.75, 1.25, 1.75):
                for y in (0.15, 0.4):
                    P.face([(x - 0.012, y - 0.012, f * 0.1502), (x + 0.012, y - 0.012, f * 0.1502),
                            (x + 0.012, y + 0.012, f * 0.1502), (x - 0.012, y + 0.012, f * 0.1502)], CONC, toward=(0, 0, f))
            P.face([(0.996, 0.0, f * 0.1502), (1.004, 0.0, f * 0.1502), (1.004, 0.55, f * 0.1502), (0.996, 0.55, f * 0.1502)],
                   CONC, toward=(0, 0, f))
        tint(P, s0, (0.2, 0.2, 0.19))
        return
    blk(P, (0.0, 0.0, -0.15), (2.0, 0.55, 0.15), CONC)
    s0 = len(P.faces)
    blk(P, (0.0, 0.55, -0.18), (2.0, 0.6, 0.18), CONC, True)
    tint(P, s0, (0.55, 0.54, 0.5))


def hedge_tone(p):
    """Clipped privet: bare and dark at the foot, green through the middle, the clipped top lighter, patchy along X."""
    t = min(1.0, max(0.0, p.y / 0.9))
    f = 0.9 + 0.1 * math.sin(p.x * 4.3 + p.z * 7.1)
    lo, mid, hi = (0.03, 0.055, 0.02), (0.075, 0.16, 0.045), (0.11, 0.22, 0.065)
    c = [a + (b - a) * min(1.0, t * 2) for a, b in zip(lo, mid)] if t < 0.5 else \
        [a + (b - a) * (t - 0.5) * 2 for a, b in zip(mid, hi)]
    return tuple(v * f for v in c)


@piece('hedge', 'boundaries', (160, 40), 1500, place='frontage, lot edges; repeats along +X', kind='module', L=2.0)
def hedge(P):
    s0 = len(P.faces)
    if P.near:                                       # a fine skin pushed in and out leaf-clump by leaf-clump, speckled
        side = [(0.36, 0.12), (0.365, 0.25), (0.37, 0.4), (0.372, 0.55), (0.368, 0.68), (0.355, 0.78), (0.33, 0.87),
                (0.28, 0.94), (0.2, 0.985), (0.1, 1.0)]
        prof = [(-0.35, 0.0), (0.35, 0.0)] + side + [(0.0, 1.005)] + [(-z, y) for z, y in reversed(side)]
        m, k = len(prof), 25
        nrm = []
        for n in range(m):                                                 # the profile's outward normals
            (z0, y0), (z1, y1) = prof[n - 1], prof[(n + 1) % m]
            d = math.hypot(z1 - z0, y1 - y0)
            nrm.append(((y1 - y0) / d, -(z1 - z0) / d) if n > 1 else (0.0, 0.0))
        rings = []
        for i in range(k):
            x, w = 2.0 * i / (k - 1), min(1.0, min(i, k - 1 - i) / 2)        # the module ends stay true (seams)
            ring = []
            for n, (z, y) in enumerate(prof):
                h = math.sin(i * 12.9898 + n * 78.233) * 43758.5453
                d = w * (0.015 * (2 * (h - math.floor(h)) - 1) + 0.025 * math.sin(i * 0.9 + n * 1.7) * math.sin(i * 0.37 + n * 0.8 + 2))
                ring.append((x, y + d * nrm[n][1], z + d * nrm[n][0]))
            rings.append(ring)
        P.loft(rings, FOLIAGE, caps=(True, True), smooth=80)

        def speckle(p):
            h = math.sin(p.x * 91.3 + p.y * 47.1 + p.z * 13.7) * 43758.5453
            return tuple(v * (0.72 + 0.5 * (h - math.floor(h))) for v in hedge_tone(p))
        P.shade(s0, speckle, down=False)
        return
    rings, k = [], (2 if P.far else 9)
    prof = [(-0.35, 0.0), (0.35, 0.0), (0.36, 0.7), (0.3, 0.92), (0.15, 1.0), (-0.15, 1.0), (-0.3, 0.92), (-0.36, 0.7)]
    for i in range(k):
        x = 2.0 * i / (k - 1)
        j = 0 if i in (0, k - 1) else 1
        rings.append([(x, y * (1 + 0.06 * j * math.sin(i * 2.1 + y * 5)) if y else 0.0,
                       z * (1 + 0.08 * j * math.sin(i * 1.7 + n * 2.3))) for n, (z, y) in enumerate(prof)])
    P.loft(rings, FOLIAGE, caps=(True, True), smooth=80)
    P.shade(s0, hedge_tone, down=False)


# ---------------------------------------------------------------- parking
@piece('wheelStop', 'parking', (12, 0), 200, place='stall head, 0.6-0.9 m from the stall end, along X')
def wheel_stop(P):
    s0 = len(P.faces)
    if not P.near:
        prism_x(P, [(-0.115, 0.0), (0.115, 0.0), (0.08, 0.127), (-0.08, 0.127)], -0.915, 0.915, CONC, caps=(True, True))
        return tint(P, s0, (0.55, 0.53, 0.48))
    cext(P, [(-0.115, 0.0), (0.115, 0.0), (0.08, 0.127), (-0.08, 0.127)], -0.915, 0.915, CONC, axis='x', r=0.012)
    tint(P, s0, (0.55, 0.53, 0.48))
    s0 = len(P.faces)                                # anchor pins in their holes, drain notches, worn yellow tape
    for x in (-0.6, 0.6):
        P.face([(x - 0.02, 0.1272, -0.02), (x + 0.02, 0.1272, -0.02), (x + 0.02, 0.1272, 0.02), (x - 0.02, 0.1272, 0.02)],
               CONC, toward=UP)
        for f in (-1, 1):
            z = f * 0.1151
            P.face([(x - 0.07, 0.0, z), (x + 0.07, 0.0, z), (x + 0.07, 0.025, f * 0.1086), (x - 0.07, 0.025, f * 0.1086)],
                   CONC, toward=(0, 0, f))
    tint(P, s0, (0.06, 0.06, 0.055))
    s0 = len(P.faces)
    for x in (-0.6, 0.6):
        bolt(P, (x, 0.122, 0.0), (0, 1, 0), 0.012, GALV, h=0.008)
    tint(P, s0, (0.2, 0.12, 0.07))
    s0 = len(P.faces)
    for x in (-0.82, -0.3, 0.3, 0.82):
        for f in (-1, 1):
            P.face([(x - 0.05, 0.03, f * 0.1072), (x + 0.05, 0.03, f * 0.1072), (x + 0.05, 0.1, f * 0.0879),
                    (x - 0.05, 0.1, f * 0.0879)], CONC, toward=(0, 0.25, f))
    tint(P, s0, (0.6, 0.45, 0.05))


def lot_light_near(P):
    """The lot light, near: a chamfered pier with its form seam, the base plate on four anchor bolts and nuts, a
    square pole with a handhole and tag, the arm on a bolted plate, the shoebox head with a framed lens and fins."""
    s0 = len(P.faces)
    P.lathe([(0.38, 0.0), (0.38, 0.3), (0.38, 0.58), (0.365, 0.6), (0.34, 0.6)], CONC, 20)
    tint(P, s0, (0.48, 0.47, 0.43))
    s0 = len(P.faces)
    cbox(P, (-0.14, 0.6, -0.14), (0.14, 0.625, 0.14), GALV, r=0.004)
    for x in (-0.11, 0.11):
        for z in (-0.11, 0.11):
            P.tube((x, 0.625, z), (x, 0.66, z), 0.011, GALV, n=6, caps=(False, True))
            bolt(P, (x, 0.625, z), (0, 1, 0), 0.02, GALV, h=0.015)
    P.loft([[(x, y, z) for x, z in crect(-0.05, -0.05, 0.05, 0.05, 0.006)] for y in (0.625, 2.4, 4.2, 6.0, 7.6)],
           GALV, caps=(False, True), smooth=40)
    cbox(P, (-0.035, 1.0, -0.058), (0.035, 1.25, -0.048), GALV, r=0.003)                         # handhole cover
    for y in (1.02, 1.23):
        screw(P, (0.0, y, -0.058), (0, 0, -1), 0.006, GALV)
    cbox(P, (0.05, 7.38, -0.05), (0.06, 7.52, 0.05), GALV, r=0.003, bottom=True)                  # arm plate
    for y in (7.4, 7.5):
        for z in (-0.035, 0.035):
            bolt(P, (0.06, y, z), (1, 0, 0), 0.007, GALV, h=0.005)
    cbox(P, (0.06, 7.42, -0.03), (0.5, 7.48, 0.03), GALV, r=0.006)                                 # arm
    s1 = len(P.faces)
    cbox(P, (-0.03, 1.75, -0.052), (0.03, 1.8, -0.05), GALV, r=0.001)                               # tag
    tint(P, s1, (0.42, 0.42, 0.41))
    s0 = len(P.faces)
    cbox(P, (0.45, 7.33, -0.22), (1.05, 7.47, 0.22), PAINT, r=0.012, bottom=True)                   # head
    for i in range(7):
        z = -0.18 + 0.06 * i
        P.box((0.52, 7.47, z - 0.004), (0.98, 7.48, z + 0.004), PAINT, caps=(False, True))
    bezel(P, (0.75, 0.0, 7.33), (0.56, 0.4), (0.5, 0.36), 0.008, PAINT, axis='y', face=-1)
    tint(P, s0, DGREY)
    P.face([(0.5, 7.325, -0.18), (1.0, 7.325, -0.18), (1.0, 7.325, 0.18), (0.5, 7.325, 0.18)], LENS, toward=(0, -1, 0))


@piece('lotLight', 'parking', (140, 48), 2000, place='lot islands, every 25-30 m; head reaches +X')
def lot_light(P):
    if P.near:
        return lot_light_near(P)
    s0 = len(P.faces)
    P.lathe([(0.38, 0.0), (0.38, 0.6)], CONC, 6 if P.far else seg(P, 10))
    tint(P, s0, (0.48, 0.47, 0.43))
    P.box((-0.05, 0.6, -0.05), (0.05, 7.6, 0.05), GALV, caps=(False, True))
    P.box((0.05, 7.42, -0.03), (0.45, 7.48, 0.03), GALV, caps=(False, False) if P.far else (True, True))
    s0 = len(P.faces)
    P.box((0.45, 7.33, -0.22), (1.05, 7.48, 0.22), PAINT, caps=(True, True))
    tint(P, s0, DGREY)
    P.face([(0.5, 7.329, -0.18), (1.0, 7.329, -0.18), (1.0, 7.329, 0.18), (0.5, 7.329, 0.18)], LENS, toward=(0, -1, 0))


def ticket_machine_near(P):
    """The ticket dispenser, near: a chamfered cabinet on a plinth under a sloped hood, a framed screen with a visor,
    the ticket mouth, a push button, a card slot, an intercom grille, the service door with its lock, side louvres."""
    s0 = len(P.faces)
    cbox(P, (-0.26, 0.0, -0.21), (0.26, 0.08, 0.21), PAINT, r=0.006)
    tint(P, s0, DGREY)
    s0 = len(P.faces)
    cbox(P, (-0.25, 0.08, -0.2), (0.25, 1.3, 0.2), PAINT, r=0.01, top=False)
    cext(P, [(-0.24, 1.3), (0.2, 1.3), (0.2, 1.4), (-0.24, 1.34)], -0.26, 0.26, PAINT, axis='x', r=0.008)
    cbox(P, (-0.22, 0.14, -0.207), (0.22, 0.7, -0.2), PAINT, r=0.003)                              # service door
    cbox(P, (-0.15, 1.18, -0.235), (0.15, 1.195, -0.2), PAINT, r=0.004, bottom=True)              # screen visor
    for s in (-1, 1):
        louvres(P, (s * 0.2505, 0.45, 0.0), 0.24, 0.2, 5, 'x', s, YELLOW)
    tint(P, s0, YELLOW)
    s0 = len(P.faces)
    bezel(P, (0.0, 1.09, -0.2), (0.28, 0.21), (0.24, 0.18), 0.008, PAINT, axis='z', face=-1)
    blk(P, (-0.06, 0.85, -0.23), (0.06, 0.93, -0.2), RUBBER, True)                                  # ticket mouth
    cbox(P, (-0.17, 0.86, -0.212), (-0.11, 0.92, -0.2), PAINT, r=0.003)                            # card slot
    P.face([(-0.155, 0.885, -0.2125), (-0.125, 0.885, -0.2125), (-0.125, 0.895, -0.2125), (-0.155, 0.895, -0.2125)],
           RUBBER, toward=(0, 0, -1))
    turned(P, [(0.032, 0.0), (0.032, 0.008), (0.024, 0.01)], (0.0, 0.78, -0.2), (0, 0, -1), PAINT, 12)  # grille ring
    tint(P, s0, DGREY)
    s0 = len(P.faces)
    turned(P, [(0.03, 0.0), (0.03, 0.012), (0.022, 0.02), (0.0, 0.022)], (0.14, 0.89, -0.2), (0, 0, -1), PLASTIC, 12)
    tint(P, s0, (0.35, 0.03, 0.02))
    s0 = len(P.faces)
    for i in range(3):
        for j in range(3):
            P.face([(-0.012 + 0.012 * i - 0.003, 0.768 + 0.012 * j, -0.2082), (-0.012 + 0.012 * i + 0.003, 0.768 + 0.012 * j, -0.2082),
                    (-0.012 + 0.012 * i + 0.003, 0.774 + 0.012 * j, -0.2082), (-0.012 + 0.012 * i - 0.003, 0.774 + 0.012 * j, -0.2082)],
                   RUBBER, toward=(0, 0, -1))
    P.tube((0.17, 0.42, -0.207), (0.17, 0.42, -0.215), 0.012, GALV, n=8)                         # door lock
    tint(P, s0, (0.02, 0.02, 0.02))
    s0 = len(P.faces)
    P.face([(-0.12, 1.0, -0.2012), (0.12, 1.0, -0.2012), (0.12, 1.18, -0.2012), (-0.12, 1.18, -0.2012)], LENS,
           toward=(0, 0, -1))
    tint(P, s0, (0.3, 0.5, 0.6))


@piece('ticketMachine', 'parking', (60, 0), 1200, place='lot entry island, at the driver\'s window; front (-Z) to '
       'the lane')
def ticket_machine(P):
    if P.near:
        return ticket_machine_near(P)
    s0 = len(P.faces)
    blk(P, (-0.25, 0.0, -0.2), (0.25, 1.3, 0.2), PAINT)
    prism_x(P, [(-0.24, 1.3), (0.2, 1.3), (0.2, 1.4), (-0.24, 1.34)], -0.26, 0.26, PAINT)
    tint(P, s0, YELLOW)
    s0 = len(P.faces)
    P.face([(-0.12, 1.0, -0.201), (0.12, 1.0, -0.201), (0.12, 1.18, -0.201), (-0.12, 1.18, -0.201)], LENS, toward=(0, 0, -1))
    tint(P, s0, (0.3, 0.5, 0.6))
    blk(P, (-0.06, 0.85, -0.23), (0.06, 0.93, -0.2), RUBBER, True)                              # ticket mouth


def barrier_arm_near(P):
    """The barrier gate, near: the cabinet on a bolted flange under an overhanging lid, a door with its lock, side
    louvres, the drive hub and the boom's clamp, the boom in red and white bands to a rubber tip."""
    s0 = len(P.faces)
    cbox(P, (-0.19, 0.0, -0.17), (0.19, 0.02, 0.17), PAINT, r=0.004)
    cbox(P, (-0.17, 0.02, -0.15), (0.17, 0.98, 0.15), PAINT, r=0.01, top=False)
    cbox(P, (-0.18, 0.98, -0.16), (0.18, 1.0, 0.16), PAINT, r=0.006, bottom=True)
    cbox(P, (-0.14, 0.1, 0.15), (0.14, 0.82, 0.156), PAINT, r=0.003)                              # door (+Z)
    for s in (-1, 1):
        louvres(P, (s * 0.1705, 0.75, 0.0), 0.2, 0.16, 4, 'x', s, YELLOW)
    tint(P, s0, YELLOW)
    s0 = len(P.faces)
    for x in (-0.16, 0.16):
        for z in (-0.14, 0.14):
            bolt(P, (x, 0.02, z), (0, 1, 0), 0.012, GALV, h=0.01)
    P.tube((0.1, 0.45, 0.156), (0.1, 0.45, 0.164), 0.011, GALV, n=8)                              # lock
    turned(P, [(0.07, 0.0), (0.07, 0.03), (0.06, 0.045), (0.035, 0.05)], (0.0, 0.9, -0.15), (0, 0, -1), GALV, 12)
    cbox(P, (-0.06, 0.85, -0.215), (0.24, 0.95, -0.195), GALV, r=0.005, bottom=True)              # boom clamp
    for x in (0.08, 0.2):
        bolt(P, (x, 0.9, -0.215), (0, 0, -1), 0.009, GALV, h=0.006)
    tint(P, s0, DGREY)
    k, x0, x1 = 10, 0.17, 3.17
    for i in range(k):                                                                            # boom bands
        s0 = len(P.faces)
        a, b = x0 + (x1 - x0) * i / k, x0 + (x1 - x0) * (i + 1) / k
        ra, rb = 0.04 - 0.01 * i / k, 0.04 - 0.01 * (i + 1) / k
        P.tube((a, 0.9, -0.17), (b, 0.9, -0.17), ra, PAINT, n=10, r1=rb, caps=(i == 0, False))
        tint(P, s0, (0.45, 0.03, 0.03) if i % 2 else WHITE)
    s0 = len(P.faces)
    turned(P, [(0.031, 0.0), (0.031, 0.03), (0.02, 0.04)], (x1, 0.9, -0.17), (1, 0, 0), RUBBER, 10)
    tint(P, s0, (0.02, 0.02, 0.02))


@piece('barrierArm', 'parking', (80, 24), 800, place='lot entry and exit; boom along +X over the lane')
def barrier_arm(P):
    if P.near:
        return barrier_arm_near(P)
    boxt(P, (-0.17, 0.0, -0.15), (0.17, 1.0, 0.15), PAINT, YELLOW)
    s0 = len(P.faces)
    P.tube((0.17, 0.9, -0.17), (3.2, 0.9, -0.17), 0.04, PAINT, n=seg(P, 8), r1=0.03)
    tint(P, s0, WHITE)
    if not P.far:
        P.tube((0.0, 0.9, -0.15), (0.0, 0.9, -0.2), 0.07, GALV, n=8)                             # hub


@piece('stallSign', 'parking', (60, 0), 400, place='stall head, plate (+Z) to the stall')
def stall_sign(P):
    if P.near:                                       # the pipe cap, two band clamps
        P.lathe([(0.03, 0.0), (0.03, 1.0)] + post_cap(0.03, 2.1), GALV, 12)
        for y in (1.62, 1.92):
            sign_clamp(P, y, 0.03, z=0.04)
        plate(P, 0.3, 0.45, (0, 1.77, 0.04))
        return
    P.lathe([(0.03, 0.0), (0.03, 2.1)], GALV, seg(P, 8))
    plate(P, 0.3, 0.45, (0, 1.77, 0.04))


# ---------------------------------------------------------------- the kerbside mailbox of a house
MBOX_W, MBOX_H, MBOX_D, MBOX_Y = 0.17, 0.22, 0.49, 1.06      # the box; the bottom of it (41-45 in: carriers' height)


def mbox_arch(w, h, n):
    """The box's section (x, y from its bottom): upright sides under a half round."""
    r = w / 2
    return [(-r, 0.0), (r, 0.0)] + [(r * math.cos(math.pi * i / n), h - r + r * math.sin(math.pi * i / n)) for i in range(n + 1)]


@piece('curbMailbox', 'service', (110, 0), 900, place='residential streets, 0.45 m behind the kerb by a house; door (-Z) to '
       'the street (neutral colours, no marks)')
def curb_mailbox(P):
    n = 10 if P.near else 5
    s0 = len(P.faces)                                # the post, its arm and brace
    if P.near:
        cext(P, crect(-0.045, -0.045, 0.045, 0.045, 0.006), 0.0, MBOX_Y - 0.02, TIMBER, axis='y', r=0.004)
        slat(P, -0.21, 0.17, (0.0, MBOX_Y - 0.045), 0.09, 0.05, TIMBER, axis='z', r=0.004)
        beam(P, (0, 0.80, -0.045), (0, MBOX_Y - 0.075, -0.19), 0.05, 0.04, TIMBER, up=(1, 0, 0))
    else:
        blk(P, (-0.045, 0.0, -0.045), (0.045, MBOX_Y - 0.02, 0.045), TIMBER)
        blk(P, (-0.045, MBOX_Y - 0.07, -0.21), (0.045, MBOX_Y - 0.02, 0.17), TIMBER, True)
    tint(P, s0, (0.20, 0.155, 0.11))
    z0, z1 = -MBOX_D / 2 - 0.02, MBOX_D / 2 - 0.02
    prof = [(x, MBOX_Y - 0.02 + y) for x, y in mbox_arch(MBOX_W, MBOX_H, n)]
    s0 = len(P.faces)
    P.loft([[(x, y, z) for x, y in prof] for z in (z0 + 0.012, z1)], PAINT, smooth=60)
    tint(P, s0, DGREY)
    s0 = len(P.faces)                                # the door: a lipped lid over the front, its pull
    if P.near:
        c = MBOX_Y - 0.02 + MBOX_H / 2
        lid = [(x * 1.05, c + (y - c) * 1.03) for x, y in prof]
        P.loft([[(x, y, z) for x, y in q] for q, z in ((lid, z0 + 0.03), (lid, z0 + 0.004), ([(x * 0.93, c + (y - c) * 0.94) for x, y in lid], z0 - 0.002))],
               PAINT, smooth=45)
        cbox(P, (-0.018, MBOX_Y + 0.155, z0 - 0.022), (0.018, MBOX_Y + 0.175, z0), PAINT, r=0.004, bottom=True)
    else:
        P.face([(x, y, z0) for x, y in prof], PAINT, toward=(0, 0, -1))
    tint(P, s0, (0.10, 0.105, 0.11))
    s0 = len(P.faces)                                # the red flag, lying down along the box's side
    x = MBOX_W / 2 + 0.004
    if P.near:
        cbox(P, (x, MBOX_Y + 0.055, -0.06), (x + 0.004, MBOX_Y + 0.07, 0.10), PAINT, r=0.001, bottom=True)
        cbox(P, (x, MBOX_Y + 0.045, 0.10), (x + 0.004, MBOX_Y + 0.105, 0.17), PAINT, r=0.001, bottom=True)
    else:
        card(P, [(x, MBOX_Y + 0.045, 0.02), (x, MBOX_Y + 0.045, 0.17), (x, MBOX_Y + 0.10, 0.17), (x, MBOX_Y + 0.10, 0.02)], PAINT)
    tint(P, s0, RED)
    if P.near:
        turned(P, [(0.012, 0.0), (0.012, 0.008), (0.004, 0.012)], (x, MBOX_Y + 0.062, -0.055), (1, 0, 0), GALV, 8)
