"""Poles: street lamps, traffic signals, sign posts and their plates and brackets, transit and kerb poles, utility poles.

The replaced types keep src/world/Furniture.js's frame exactly (origin on the sidewalk top at the pole's axis, +Y up;
lamps reach along +X; signal and pedestrian heads face -Z; the mast arm is a unit length along +X; a sign post is a
unit height). One change: nothing goes below y = 0 (Furniture.js sinks lamp bases 0.3 m to hide slopes; the kit's
pieces stand on y = 0 and the placing code may sink them).

| Figure | Value | Source / rule of thumb |
|---|---|---|
| Arterial cobra lamp | 9.0 m pole, 2.5 m upswept arm, head 0.84 x 0.40 x 0.15 | 30 ft mounting height, 8 ft arm (AASHTO roadway lighting practice); LED cobra heads are 0.7-0.85 m long |
| Residential cobra | 7.6 m, 1.8 m arm | 25 ft mounting, 6 ft arm |
| Pole shaft | 0.24 m at the base cover to 0.136 m at the top | round tapered steel, 9-10 in butt, 4.5-5 in top |
| Base cover | 0.40 dia x 0.58 m | two-piece cast skirt over the anchor bolts |
| Trident standard | 7.9 m to the top lantern, lanterns 0.42 / 0.34 m wide | ornate cast standards of the early 1900s, 25-26 ft |
| Twin globe | 5.24 m, globes 0.46 dia on a 1.24 m crossarm | promenade post tops, 16-18 in globes |
| Acorn | 4.78 m, globe 0.38 dia | 12-14 ft post-top luminaires |
| Signal mast pole | 7.0 m, 0.38 to 0.26 m dia, arm plate at 6.3 m | mast arm poles 22-30 ft; arm attachment 18-21 ft so heads clear 16-17 ft over the road |
| Mast arm | 0.23 to 0.13 m dia, scaled to 6-14 m | tapered round arms, 9 to 5 in |
| Pedestal pole | 4.62 m, 0.18 to 0.15 m dia | 15 ft pedestal (heads at 8-15 ft per MUTCD 4D.15) |
| Signal head | 3 x 12 in sections: 0.36 x 1.06 x 0.25 housing, visors 0.24 deep, backplate 0.64 x 1.34 with a 45 mm border | ITE vehicle traffic control signal heads (12 in lenses, 13.2 in pitch); 5 in backplate margin; MUTCD 4D.12 retroreflective border 1-3 in |
| Pedestrian head | 0.40 x 0.44 x 0.20 at 2.75 m on a 0.24 m bracket | 16 in ped heads, bottom 7-10 ft over the sidewalk (MUTCD 4E.06) |
| Push button | housing 0.11 x 0.17 at 1.05 m | ADA / PROWAG: button at most 42 in (1.07 m) above the sidewalk |
| Sign post | round 60 mm pipe | 2-3/8 in OD galvanised pipe |
| Square sign post | 51 mm square | 2 in perforated square tube (14 ga) |
| Sign plates | unit size, 4 mm thick, the engine scales them (stop 0.76, speed 0.61 x 0.76, blades 0.9 x 0.17) | MUTCD sign sizes; 0.080 in aluminium blanks |
| Bus stop pole | 3.0 m post, flag 0.45 x 0.6 at the top, timetable case 0.25 x 0.5 at 1.45 m | transit agency bus stop flags, 18 x 24 in |
| Loading-zone pole | 2.6 m post, plate 0.45 x 0.6 with its bottom at 2.1 m | MUTCD 2B.46: 7 ft to the bottom of a sign in a business district |
| Wood utility pole | 11.0 m above ground, 0.27 m dia at the ground to 0.17 m at the top | 40 ft class 4 pole (ANSI O5.1: 21 in top circumference, about 33 in at the ground line), 6 ft buried |
| Crossarm | 2.44 x 0.09 x 0.11 at 10.2 m, braces 0.75 m | 8 ft, 3-1/2 x 4-1/2 in timber arm, flat steel braces |
| Pin insulators | 0.12 dia x 0.17 | 15 kV porcelain pin insulators |
| Pole transformer | 0.56 dia x 0.85 at 8.6 m | 25-50 kVA single-phase pole-mount can |
| Comms bracket | at 7.6 m | the communications space 40 in under the supply space (NESC) |
"""
import math

from kit import (BRASS, BRONZE, DGREEN, DGREY, GREY, UP, WHITE, YELLOW, blk, half_tube, hoop, obox, piece, plate, regular,
                 seg, tint)

GALV, IRON, PAINT, LENS = 'Street Galv', 'Street Iron', 'Street Paint', 'Street Lens'


# ---------------------------------------------------------------- lamps
def base_cover(P, r, h, mat, n):
    P.lathe([(r, 0.0), (r, h * 0.72), (r * 0.75, h * 0.9), (r * 0.65, h)], mat, n)


def cobra_light(P, H, A):
    n = seg(P, 10)
    base_cover(P, 0.2, 0.58, GALV, n)
    P.lathe([(0.12, 0.58), (0.068, H)], GALV, n)
    if P.far:
        P.tube((0.0, H - 0.4, 0), (A, H + 0.04, 0), 0.05, GALV, n=3)
        P.box((A - 0.1, H - 0.05, -0.18), (A + 0.72, H + 0.1, 0.18), GALV)
        return
    P.sweep([(0.0, H - 0.62, 0), (0.4, H - 0.3, 0), (0.95, H - 0.06, 0), (A * 0.7, H + 0.04, 0), (A, H + 0.06, 0)],
            0.05, GALV, n=6)
    # the head: rings across x, a flat bottom (the lens) and a domed top
    yb, rings = H - 0.04, []
    for x, hw, h in ((A - 0.06, 0.06, 0.07), (A + 0.06, 0.15, 0.12), (A + 0.3, 0.2, 0.15), (A + 0.58, 0.18, 0.12),
                     (A + 0.78, 0.07, 0.06)):
        rings.append([(x, yb + h * math.sin(math.radians(t)), hw * math.cos(math.radians(t))) for t in range(0, 181, 30)])
    s0 = len(P.faces)
    P.loft(rings, PAINT, smooth=60)
    tint(P, s0, GREY)
    P.face([(A + 0.06, yb - 0.004, -0.13), (A + 0.58, yb - 0.004, -0.15), (A + 0.58, yb - 0.004, 0.15),
            (A + 0.06, yb - 0.004, 0.13)], LENS, toward=(0, -1, 0))


@piece('cobra', 'lighting', (700, 48), 4000, 'cobra', place='kerb, 0.6 m in; arm over the road')
def cobra(P):
    cobra_light(P, 9.0, 2.5)


@piece('cobraRes', 'lighting', (700, 48), 3500, 'cobraRes', place='kerb, 0.6 m in; arm over the road')
def cobra_res(P):
    cobra_light(P, 7.6, 1.8)


def lantern(P, x, y, s, n):
    """A gold-glass lantern standing on (x, y): cast cup, glass body, cap and finial (s = 1: 0.42 wide, 0.9 tall)."""
    P.lathe([(0.05 * s, y), (0.12 * s, y + 0.05 * s), (0.07 * s, y + 0.1 * s)], PAINT, n, c=(x, 0), caps=(True, False))
    tint(P, len(P.faces) - n * 2, BRONZE)
    s0 = len(P.faces)
    P.lathe([(0.07 * s, y + 0.1 * s), (0.2 * s, y + 0.32 * s), (0.21 * s, y + 0.5 * s), (0.14 * s, y + 0.68 * s),
             (0.08 * s, y + 0.75 * s)], LENS, n, c=(x, 0), caps=(False, False))
    tint(P, s0, (1.0, 0.56, 0.2))
    s0 = len(P.faces)
    P.lathe([(0.08 * s, y + 0.75 * s), (0.13 * s, y + 0.8 * s), (0.05 * s, y + 0.9 * s), (0.015 * s, y + 1.0 * s)],
            PAINT, n, c=(x, 0))
    tint(P, s0, BRONZE)


@piece('pathOfGold', 'lighting', (900, 80), 6000, 'pathOfGold', place='kerb, 0.7 m in (ornate boulevards)')
def path_of_gold(P):
    n = seg(P, 10)
    s0 = len(P.faces)
    P.lathe([(0.36, 0.0), (0.36, 0.05), (0.31, 0.12), (0.30, 0.5), (0.25, 0.62), (0.24, 0.95), (0.17, 1.15),
             (0.13, 1.3)], PAINT, n)
    P.lathe([(0.115, 1.3), (0.09, 6.55)], PAINT, seg(P, 12))
    P.lathe([(0.09, 6.5), (0.16, 6.6), (0.16, 6.72), (0.1, 6.82), (0.1, 6.92)], PAINT, n)
    tint(P, s0, BRONZE)
    if P.far:                                         # the three lanterns as boxes on a bar
        P.box((-0.8, 6.72, -0.03), (0.8, 6.78, 0.03), PAINT)
        for x, y, s in ((0.0, 6.92, 1.0), (-0.8, 7.06, 0.8), (0.8, 7.06, 0.8)):
            P.box((x - 0.2 * s, y, -0.2 * s), (x + 0.2 * s, y + 0.9 * s, 0.2 * s), LENS)
        return
    k = 8
    lantern(P, 0, 6.92, 1.0, k)
    for s in (-1, 1):
        s0 = len(P.faces)
        P.sweep([(0.06 * s, 6.72, 0), (0.42 * s, 6.74, 0), (0.68 * s, 6.86, 0), (0.8 * s, 7.04, 0)], 0.035, PAINT, n=5)
        tint(P, s0, BRONZE)
        lantern(P, 0.8 * s, 7.06, 0.8, k)


@piece('doubleGlobe', 'lighting', (700, 60), 4000, 'doubleGlobe', place='kerb; the crossarm runs along the kerb')
def double_globe(P):
    n = seg(P, 10)
    s0 = len(P.faces)
    P.lathe([(0.24, 0.0), (0.24, 0.1), (0.2, 0.18), (0.19, 0.55), (0.13, 0.75), (0.1, 0.9)], IRON, n)
    P.lathe([(0.085, 0.9), (0.065, 4.25)], IRON, seg(P, 8))
    P.lathe([(0.065, 4.25), (0.11, 4.32), (0.11, 4.4), (0.06, 4.46), (0.03, 4.75), (0.06, 4.8), (0.02, 4.9)], IRON, n)
    if P.far:
        P.tube((-0.62, 4.5, 0), (0.62, 4.5, 0), 0.03, IRON, n=3)
        for s in (-1, 1):
            P.box((0.62 * s - 0.23, 4.69, -0.23), (0.62 * s + 0.23, 5.15, 0.23), LENS)
        return
    P.sweep([(-0.62, 4.62, 0), (-0.5, 4.42, 0), (-0.25, 4.36, 0), (0, 4.4, 0), (0.25, 4.36, 0), (0.5, 4.42, 0),
             (0.62, 4.62, 0)], 0.032, IRON, n=5)
    for s in (-1, 1):
        P.lathe([(0.04, 4.6), (0.09, 4.66), (0.06, 4.7)], IRON, 8, c=(0.62 * s, 0), caps=(True, False))
        P.lathe([(0.06, 4.70), (0.17, 4.74), (0.23, 4.86), (0.22, 5.0), (0.15, 5.1), (0.07, 5.13)], LENS, 10,
                c=(0.62 * s, 0), caps=(False, False))
        P.lathe([(0.07, 5.13), (0.03, 5.2), (0.008, 5.24)], IRON, 6, c=(0.62 * s, 0))


@piece('acorn', 'lighting', (500, 40), 3000, 'acorn', place='plazas, parks, paths')
def acorn(P):
    n = seg(P, 10)
    P.lathe([(0.17, 0.0), (0.17, 0.08), (0.13, 0.16), (0.12, 0.5), (0.08, 0.65)], IRON, n)
    P.lathe([(0.06, 0.65), (0.05, 3.8)], IRON, seg(P, 8))
    P.lathe([(0.05, 3.8), (0.12, 3.88), (0.1, 3.94)], IRON, n, caps=(False, False))
    P.lathe([(0.1, 3.94), (0.19, 4.12), (0.17, 4.42), (0.07, 4.6)], LENS, n, caps=(False, False))
    P.lathe([(0.07, 4.6), (0.05, 4.62), (0.03, 4.72), (0.008, 4.78)], IRON, seg(P, 6))


# ---------------------------------------------------------------- signals
@piece('mastPole', 'signals', (300, 30), 3000, 'mastPole', place='corner, 1 m behind the kerb; arm plate faces +X')
def mast_pole(P):
    n = seg(P, 12)
    P.lathe([(0.34, 0.0), (0.34, 0.02), (0.3, 0.08), (0.22, 0.12), (0.2, 0.42)], GALV, n)
    tint(P, 0, GREY)
    P.lathe([(0.19, 0.42), (0.13, 7.02)], GALV, n)
    if not P.far:
        P.box((0.09, 6.09, -0.18), (0.15, 6.51, 0.18), GALV)                           # arm plate
        P.lathe([(0.13, 7.02), (0.14, 7.05), (0.06, 7.1)], GALV, n, caps=(False, True))  # pole cap


@piece('mastArm', 'signals', (60, 16), 600, 'mastArm', place='on mastPole at (0.15, 6.3); scale X to the reach',
       kind='unit', axis='x')
def mast_arm(P):
    P.tube((0, 0, 0), (1, 0, 0), 0.115, GALV, n=seg(P, 10), r1=0.065)


@piece('pedPole', 'signals', (200, 20), 1500, 'pedPole', place='corner, 0.6-1 m behind the kerb')
def ped_pole(P):
    n = seg(P, 10)
    P.lathe([(0.2, 0.0), (0.2, 0.02), (0.15, 0.08), (0.11, 0.12), (0.1, 0.32)], GALV, n)
    tint(P, 0, GREY)
    P.lathe([(0.09, 0.32), (0.075, 4.62)], GALV, n)


@piece('sigHead', 'signals', (500, 12), 3000, 'sigHead', place='hung under a mast arm or on a pedestal; faces -Z',
       kind='mounted', at='the hanger top (the arm); the head hangs below')
def sig_head(P):
    if P.far:
        P.box((-0.32, -1.27, -0.36), (0.32, 0.07, 0.145), PAINT)
        return
    blk(P, (-0.035, -0.08, -0.035), (0.035, 0.02, 0.035), PAINT, True)
    P.box((-0.18, -1.13, -0.125), (0.18, -0.07, 0.125), PAINT)
    for k in range(3):
        y = -0.6 + 0.335 * (1 - k)
        P.face([(0.15 * math.cos(a) , y + 0.15 * math.sin(a), -0.127) for a, _ in
                ((2 * math.pi * i / 10, 0) for i in range(10))], LENS, toward=(0, 0, -1))
        half_tube(P, y, -0.125, -0.365, 0.165, PAINT, n=6)
    P.box((-0.32, -1.27, 0.125), (0.32, 0.07, 0.145), 'Street Plastic')               # backplate
    s0, z, w, X, Y0, Y1 = len(P.faces), 0.1245, 0.045, 0.32, -1.27, 0.07
    for a, b, c, d in (((-X, Y0), (X, Y0), (X, Y0 + w), (-X, Y0 + w)), ((-X, Y1 - w), (X, Y1 - w), (X, Y1), (-X, Y1)),
                       ((-X, Y0), (-X + w, Y0), (-X + w, Y1), (-X, Y1)), ((X - w, Y0), (X, Y0), (X, Y1), (X - w, Y1))):
        P.face([(*a, z), (*b, z), (*c, z), (*d, z)], 'Street Plastic', toward=(0, 0, -1))
    tint(P, s0, YELLOW)                                                                 # the retroreflective border


def push_button(P, y=1.05, z=0.0):
    blk(P, (-0.025, y - 0.025, z - 0.14), (0.025, y + 0.025, z - 0.07), PAINT, True)
    s0 = len(P.faces)
    P.box((-0.055, y - 0.085, z - 0.275), (0.055, y + 0.085, z - 0.14), PAINT)
    tint(P, s0, (0.45, 0.4, 0.05))
    P.tube((0, y, z - 0.275), (0, y, z - 0.29), 0.026, GALV, n=8)
    plate(P, 0.15, 0.22, (0, y + 0.25, z - 0.2), t=0.006, back_sign=False)


@piece('pedHead', 'signals', (300, 0), 2500, 'pedHead', place='on a signal pole; faces -Z, across the crosswalk',
       kind='mounted', at='the pole axis at the sidewalk top (head at 2.75 m, button at 1.05 m)')
def ped_head(P):
    blk(P, (-0.03, 2.72, -0.32), (0.03, 2.78, -0.08), PAINT, True)
    P.box((-0.2, 2.53, -0.52), (0.2, 2.97, -0.32), PAINT)
    P.face([(-0.17, 2.56, -0.522), (0.17, 2.56, -0.522), (0.17, 2.94, -0.522), (-0.17, 2.94, -0.522)], LENS,
           toward=(0, 0, -1))
    P.box((-0.21, 2.968, -0.69), (0.21, 2.983, -0.52), PAINT)                     # hood
    for s in (-1, 1):
        P.box((0.2 * s - 0.008, 2.75, -0.69), (0.2 * s + 0.008, 2.97, -0.52), PAINT)
    push_button(P)


@piece('pushButton', 'signals', (120, 0), 600, place='on any pole; faces -Z', kind='mounted',
       at='the pole axis at the sidewalk top (button at 1.05 m); a 0.07 m bracket reaches -Z to the pole face')
def push_button_piece(P):
    push_button(P)


# ---------------------------------------------------------------- signs
@piece('signPost', 'signs', (34, 10), 200, 'signPost', place='sidewalk, 0.6 m behind the kerb; scale Y to its height',
       kind='unit', axis='y')
def sign_post(P):
    P.lathe([(0.032, 0.0), (0.03, 1.0)], GALV, seg(P, 8))


@piece('signPostSquare', 'signs', (12, 0), 200, place='as signPost (the common modern post); scale Y', kind='unit',
       axis='y')
def sign_post_square(P):
    P.box((-0.0255, 0, -0.0255), (0.0255, 1.0, 0.0255), GALV, caps=(False, True))


@piece('signPlate', 'signs', (12, 4), 12, 'makePanelGeometry (sign panels)', place='scale X, Y to the sign',
       kind='unit', axis='xy')
def sign_plate(P):
    if not P.far:
        return plate(P, 1.0, 1.0)
    q = [(-0.5, -0.5), (0.5, -0.5), (0.5, 0.5), (-0.5, 0.5)]
    P.face([(x, y, 0.001) for x, y in q], 'SignFace', 'unit', toward=(0, 0, 1))
    P.face([(x, y, -0.001) for x, y in q], 'SignFace', lambda p: (0.5 - p[0], p[1] + 0.5), toward=(0, 0, -1))


@piece('signPlateOctagon', 'signs', (36, 12), 36, place='stop sign; scale X, Y to 0.76 (across the flats)',
       kind='unit', axis='xy')
def sign_plate_octagon(P):
    R = 0.5 / math.cos(math.pi / 8)
    pts = [(x, y, 0.002) for x, y in regular(8, R, phase=math.pi / 8)]
    P.face(pts, 'SignFace', 'unit', toward=(0, 0, 1))
    P.face([(x, y, -0.002) for x, y, _ in pts], 'SignFace', lambda p: (0.5 - p[0], p[1] + 0.5), toward=(0, 0, -1))
    if not P.far:
        P.prism([(x, y) for x, y, _ in pts], 0.002, -0.002, GALV, caps=(False, False))


@piece('signBracket', 'signs', (80, 0), 300, place='on a post at the plate centre; the plate is at z +0.045',
       kind='mounted', at='the post axis at the plate centre height')
def sign_bracket(P):
    for y in (-0.15, 0.15):
        P.lathe([(0.036, y - 0.015), (0.036, y + 0.015)], GALV, 8, caps=(True, True))
        blk(P, (-0.02, y - 0.015, 0.03), (0.02, y + 0.015, 0.043), GALV, True)


@piece('signBladeBracket', 'signs', (120, 0), 400, place='on a post top: blades along X (y -0.30) and Z (y -0.08)',
       kind='mounted', at='the post axis at the post top')
def sign_blade_bracket(P):
    P.lathe([(0.042, -0.42), (0.042, 0.0), (0.03, 0.02)], GALV, 8, caps=(True, True))
    for y, along in ((-0.30, 'x'), (-0.08, 'z')):
        for s in (-1, 1):                          # a U channel each side of the blade, 0.25 m long
            if along == 'x':
                blk(P, (-0.125, y - 0.09, s * 0.008 - 0.004), (0.125, y + 0.09, s * 0.008 + 0.004), GALV, True)
            else:
                blk(P, (s * 0.008 - 0.004, y - 0.09, -0.125), (s * 0.008 + 0.004, y + 0.09, 0.125), GALV, True)


@piece('busStopPole', 'signs', (160, 16), 1200, place='sidewalk at the stop, 0.6 m behind the kerb; flag faces +-Z')
def bus_stop_pole(P):
    P.lathe([(0.04, 0.0), (0.04, 3.0)], GALV, seg(P, 8))
    if P.far:
        P.box((0.04, 2.38, -0.01), (0.5, 2.98, 0.01), 'SignFace')
        return
    blk(P, (0.04, 2.6, -0.012), (0.06, 2.9, 0.012), GALV, True)
    plate(P, 0.45, 0.6, (0.285, 2.68, 0.0), t=0.006)
    P.box((-0.125, 1.2, 0.045), (0.125, 1.7, 0.105), 'Street Galv', caps=(True, True))   # timetable case, faces +Z
    plate(P, 0.21, 0.44, (0, 1.45, 0.106), t=0.002, back_sign=False)


@piece('loadingZonePole', 'signs', (90, 16), 400, place='sidewalk, 0.6 m behind the kerb; plate faces +Z')
def loading_zone_pole(P):
    P.lathe([(0.032, 0.0), (0.03, 2.75)], GALV, seg(P, 8))
    if P.far:
        P.box((-0.225, 2.1, 0.04), (0.225, 2.7, 0.05), 'SignFace')
        return
    plate(P, 0.45, 0.6, (0, 2.4, 0.045), t=0.004)
    plate(P, 0.3, 0.15, (0, 2.0, 0.045), t=0.004)


# ---------------------------------------------------------------- utility poles
def utility_pole(P, tx):
    n = seg(P, 10)
    P.lathe([(0.135, 0.0), (0.085, 11.0)], 'Street Timber', n)
    P.box((-1.22, 10.145, -0.045), (1.22, 10.255, 0.045), 'Street Timber', caps=(True, True))        # crossarm
    if not P.far:
        for s in (-1, 1):                          # braces: foot on the pole, top under the arm
            obox(P, (0.36 * s, 9.88, 0.06), (0.04, 0.78, 0.008), GALV, rz=-s * 0.75)
            obox(P, (0.36 * s, 9.88, -0.06), (0.04, 0.78, 0.008), GALV, rz=-s * 0.75)
        s0 = len(P.faces)
        for x in (-0.95, 0.0, 0.95):
            P.lathe([(0.05, 10.255), (0.06, 10.31), (0.04, 10.35), (0.055, 10.38), (0.02, 10.425)], 'Street Concrete',
                    6, c=(x, 0))
        tint(P, s0, (0.55, 0.52, 0.45))
        P.box((0.04, 7.57, -0.03), (0.32, 7.63, 0.03), GALV, caps=(True, True))                       # comms bracket
    if tx:
        P.lathe([(0.28, 8.175), (0.28, 9.025), (0.24, 9.06)], GALV, seg(P, 10), c=(0, 0.42), caps=(True, True))
        tint(P, len(P.faces) - (seg(P, 10) * 2 + 2), GREY)
        P.box((-0.05, 8.5, 0.08), (0.05, 9.0, 0.16), GALV, caps=(True, True))
        if not P.far:
            for x in (-0.1, 0.1):                  # bushings
                P.lathe([(0.03, 9.06), (0.03, 9.2)], 'Street Concrete', 6, c=(x, 0.42))


@piece('utilityPole', 'utility', (450, 40), 3000, 'utilityPole', place='verge or sidewalk back; crossarm along X '
       '(across the line); wires: FURNITURE_META.utilityPole')
def utility_pole_plain(P):
    utility_pole(P, False)


@piece('utilityPoleTx', 'utility', (560, 60), 3800, 'utilityPoleTx', place='as utilityPole; transformer on +Z')
def utility_pole_tx(P):
    utility_pole(P, True)
