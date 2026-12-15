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

from kit import (BLACK, BRASS, BRONZE, DGREEN, DGREY, GREY, UP, WHITE, YELLOW, beam, blk, bolt, card, cbox, crect,
                 half_tube, hoop, inset, obox, piece, plate, regular, ribbed, screw, seg, slat, spline, tint, turned)

GALV, IRON, PAINT, LENS, PLASTIC = 'Street Galv', 'Street Iron', 'Street Paint', 'Street Lens', 'Street Plastic'
TIMBER = 'Street Timber'
CAST = (0.40, 0.40, 0.39)             # cast aluminium, a little darker than the galvanised shaft
TAG = (0.72, 0.72, 0.70)              # the pole's blank number tag


# ---------------------------------------------------------------- lamps
def base_cover(P, r, h, mat, n):
    P.lathe([(r, 0.0), (r, h * 0.72), (r * 0.75, h * 0.9), (r * 0.65, h)], mat, n)


def taper(r0, r1, y0, y1):
    """The radius of a straight tapered shaft at height y."""
    return lambda y: r0 + (r1 - r0) * (y - y0) / (y1 - y0)


def shaft(r, y0, y1, step=1.2):
    """Lathe points of a tapered shaft from y0 to y1, a ring every `step` m or so (the baked wear stays local)."""
    k = max(1, round((y1 - y0) / step))
    return [(r(y0 + (y1 - y0) * i / k), y0 + (y1 - y0) * i / k) for i in range(k + 1)]


def pole_furniture(P, r, door=(0.75, 1.02), tag=1.8, mat=GALV):
    """What a steel pole carries at hand height: a handhole cover with two screws on its -Z side and a blank number
    tag with two rivets above it. r: the shaft radius as a function of height."""
    for (y0, y1), w, t, rgb in ((door, 0.045, 0.012, None), ((tag - 0.04, tag + 0.04), 0.03, 0.003, TAG)):
        rr = r((y0 + y1) / 2)
        s0 = len(P.faces)
        cbox(P, (-w, y0, -rr - t), (w, y1, -rr + 0.01), mat, r=min(0.004, t / 2.5), bottom=True)
        for yy in ((y0 + 0.02, y1 - 0.02) if rgb is None else (y0 + 0.015, y1 - 0.015)):
            screw(P, (0, yy, -rr - t), (0, 0, -1), 0.007 if rgb is None else 0.004, mat)
        if rgb:
            tint(P, s0, rgb)


def cobra_near(P, H, A):
    """The arterial cobra head lamp, near: cast base cover with its seam, tapered shaft with handhole and tag, bolted
    arm plate, upswept arm, LED head with a hinged door, an optic array under the lens, heat-sink fins and a
    twist-lock photocell on top, a pole cap."""
    n = 24
    s0 = len(P.faces)
    P.lathe([(0.2, 0.0), (0.2, 0.012), (0.205, 0.02), (0.205, 0.034), (0.199, 0.042), (0.196, 0.40), (0.204, 0.408),
             (0.204, 0.424), (0.194, 0.434), (0.152, 0.495), (0.14, 0.53), (0.14, 0.562), (0.128, 0.58)], GALV, n)
    for s in (-1, 1):                                                  # the two halves' seam flanges and screws
        x0, x1 = sorted((0.186 * s, 0.209 * s))
        cbox(P, (x0, 0.045, -0.006), (x1, 0.395, 0.006), GALV, r=0.002)
        for y in (0.12, 0.33):
            screw(P, ((0.2 + 0.006) * s, y, 0.0), (s, 0, 0), 0.006, GALV)
    tint(P, s0, CAST)
    r = taper(0.12, 0.068, 0.58, H)
    P.lathe([(0.125, 0.575), (0.125, 0.59)] + shaft(r, 0.6, H - 0.01), GALV, n, caps=(False, False))
    pole_furniture(P, r)
    P.lathe([(0.068, H - 0.01), (0.075, H - 0.005), (0.075, H + 0.018), (0.06, H + 0.032), (0.03, H + 0.045),
             (0.0, H + 0.05)], GALV, 16, caps=(False, False))                                         # pole cap
    ya = H - 0.62                                                      # the arm plate, bolted to the shaft
    ra = r(ya)
    cbox(P, (ra - 0.012, ya - 0.2, -0.065), (ra + 0.012, ya + 0.2, 0.065), GALV, r=0.006, bottom=True)
    for y in (ya - 0.15, ya + 0.15):
        for z in (-0.042, 0.042):
            bolt(P, (ra + 0.012, y, z), (1, 0, 0), 0.012, GALV)
    path = spline([(ra + 0.01, ya, 0), (0.42, H - 0.3, 0), (0.95, H - 0.06, 0), (A * 0.7, H + 0.04, 0),
                   (A, H + 0.06, 0)], 4)
    P.sweep(path, 0.05, GALV, n=12, caps=(False, True))
    # the head: rings across x (a half-ellipse over a dropped door frame), smooth along x
    yb, rings = H - 0.04, []
    keys = [(A - 0.06, 0.062, 0.07), (A + 0.06, 0.15, 0.115), (A + 0.3, 0.198, 0.135), (A + 0.58, 0.18, 0.118),
            (A + 0.78, 0.07, 0.055)]
    prof = spline([(x, hw, h) for x, hw, h in keys], 3)
    for x, hw, h in prof:
        drop = min(0.018, h * 0.2)
        ring = [(x, yb - drop, hw * 0.97)]
        ring += [(x, yb + h * math.sin(math.radians(t)), hw * math.cos(math.radians(t))) for t in range(0, 181, 15)]
        rings.append(ring + [(x, yb - drop, -hw * 0.97)])
    s0 = len(P.faces)
    P.loft(rings, PAINT, smooth=60)
    hshell = lambda x: max(h for xx, hw, h in prof if abs(xx - x) < 0.06)
    for i in range(6):                                                 # heat-sink fins on the rear top
        z = -0.075 + 0.03 * i
        x0, x1 = A + 0.09, A + 0.27
        base = yb + min(hh * math.sqrt(max(0.0, 1 - (z / hw) ** 2)) for xx, hw, hh in prof if x0 <= xx <= x1) - 0.012
        cbox(P, (x0, base, z - 0.0025), (x1, base + 0.03, z + 0.0025), PAINT, r=0.0015)
    for x in (A - 0.03, A + 0.03):                                     # slipfitter bolts on the neck
        bolt(P, (x, yb + 0.068, 0), (0, 1, 0), 0.01, GALV)
    P.tube((A - 0.03, yb - 0.012, -0.07), (A - 0.03, yb - 0.012, 0.07), 0.009, PAINT, n=8)   # door hinge
    cbox(P, (A + 0.7, yb - 0.03, -0.028), (A + 0.75, yb - 0.008, 0.028), PAINT, r=0.004, bottom=True)  # latch
    tint(P, s0, GREY)
    xp = A + 0.45                                                      # twist-lock photocell
    yt = yb + hshell(xp) - 0.006
    s0 = len(P.faces)
    P.lathe([(0.046, yt - 0.006), (0.046, yt + 0.008), (0.04, yt + 0.012)], PAINT, 16, c=(xp, 0), caps=(False, True))
    tint(P, s0, GREY)
    s0 = len(P.faces)
    P.lathe([(0.036, yt + 0.012), (0.037, yt + 0.03), (0.03, yt + 0.042), (0.016, yt + 0.047), (0.0, yt + 0.048)],
            PLASTIC, 16, c=(xp, 0), caps=(False, False))
    tint(P, s0, (0.06, 0.06, 0.065))
    yl = yb - 0.021                                                    # the lens and its LED optics
    P.face([(A + 0.08, yl, -0.135), (A + 0.62, yl, -0.15), (A + 0.62, yl, 0.15), (A + 0.08, yl, 0.135)], LENS,
           toward=(0, -1, 0))
    for i in range(10):
        for z in (-0.075, 0.0, 0.075):
            x = A + 0.13 + 0.048 * i
            P.tube((x, yl, z), (x, yl - 0.008, z), 0.016, LENS, n=6, r1=0.007, caps=(False, True))


def cobra_light(P, H, A):
    if P.near:
        return cobra_near(P, H, A)
    n = seg(P, 10)
    if P.far:                                      # 48 triangles: base, shaft, the arm's two runs, the head and lens
        P.lathe([(0.2, 0.0), (0.13, 0.58), (0.068, H)], GALV, 4, caps=(False, True))
        P.tube((0.0, H - 0.62, 0), (0.95, H - 0.06, 0), 0.05, GALV, n=3, caps=(False, False))
        P.tube((0.95, H - 0.06, 0), (A, H + 0.06, 0), 0.05, GALV, n=3, caps=(False, False))
        s0 = len(P.faces)
        P.prism([(A - 0.06, H - 0.04), (A + 0.78, H - 0.04), (A + 0.58, H + 0.08), (A + 0.06, H + 0.11)], 0.17, -0.17,
                PAINT, caps=(True, True))
        tint(P, s0, GREY)
        P.face([(A + 0.06, H - 0.044, -0.13), (A + 0.58, H - 0.044, -0.15), (A + 0.58, H - 0.044, 0.15),
                (A + 0.06, H - 0.044, 0.13)], LENS, toward=(0, -1, 0))
        return
    base_cover(P, 0.2, 0.58, GALV, n)
    P.lathe([(0.12, 0.58), (0.068, H)], GALV, n)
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


def scroll(P, x, y, s, size, r, mat, turns=1.15):
    """A cast scroll under a lamp's arm: a flat spiral in the x-y plane that leaves the shaft at (x, y), runs down,
    out along +x * s, up under the arm and curls inward, its radius shrinking from `size` to about a quarter."""
    cx, pts = x + s * size, []
    for i in range(29):
        t = i / 28
        a, rr = math.pi + t * turns * 2 * math.pi, size * (1 - 0.72 * t)
        pts.append((cx + s * rr * math.cos(a), y + rr * math.sin(a), 0.0))
    P.sweep(pts, r, mat, n=6)


def door(P, c, w, h, face, mat, rgb=None):
    """An access door on a round base or post: a raised panel of w x h centred on c (its face plane point), facing
    `face` (+-1 along z), with a keyhole screw."""
    x, y, z = c
    s0 = len(P.faces)
    cbox(P, (x - w / 2, y - h / 2, min(z, z + 0.012 * face) - 0.01), (x + w / 2, y + h / 2, max(z, z + 0.012 * face) + 0.01),
         mat, r=0.004, bottom=True)
    screw(P, (x, y + h * 0.25, z + 0.022 * face), (0, 0, face), 0.007, mat)
    if rgb:
        tint(P, s0, rgb)


def acorn_near(P):
    n = 24
    P.lathe([(0.17, 0.0), (0.17, 0.025), (0.163, 0.035), (0.163, 0.06), (0.15, 0.075), (0.142, 0.1), (0.135, 0.3),
             (0.125, 0.42), (0.13, 0.43), (0.13, 0.45), (0.105, 0.48), (0.1, 0.56), (0.106, 0.57), (0.106, 0.59),
             (0.08, 0.62), (0.07, 0.65)], IRON, n)
    door(P, (0, 0.22, -0.137), 0.08, 0.17, -1, IRON)
    ribbed(P, [(0.064, 0.645)] + shaft(taper(0.06, 0.052, 0.72, 3.78), 0.72, 3.78), IRON, 12, 0.14)          # fluted shaft
    P.lathe([(0.06, 3.74), (0.072, 3.76), (0.072, 3.79), (0.062, 3.8), (0.09, 3.84), (0.12, 3.875), (0.122, 3.9),
             (0.1, 3.94)], IRON, n, caps=(False, False))                              # capital and fitter
    ribbed(P, [(0.1, 3.94), (0.14, 3.975), (0.172, 4.04), (0.188, 4.12), (0.188, 4.2), (0.181, 4.3), (0.168, 4.41),
               (0.13, 4.52), (0.072, 4.598)], LENS, 16, 0.05)                         # prismatic globe
    P.lathe([(0.072, 4.596), (0.09, 4.6), (0.094, 4.612), (0.07, 4.63), (0.055, 4.65), (0.058, 4.665), (0.032, 4.72),
             (0.014, 4.76), (0.0, 4.78)], IRON, 16, caps=(True, False))                 # cap and finial


def double_globe_near(P):
    n = 24
    P.lathe([(0.24, 0.0), (0.24, 0.03), (0.232, 0.04), (0.232, 0.09), (0.215, 0.105), (0.205, 0.13), (0.19, 0.55),
             (0.198, 0.56), (0.198, 0.58), (0.17, 0.62), (0.13, 0.75), (0.105, 0.88), (0.11, 0.89), (0.11, 0.91),
             (0.085, 0.93)], IRON, 18)
    door(P, (0, 0.33, -0.197), 0.1, 0.26, -1, IRON)
    ribbed(P, [(0.08, 0.925)] + shaft(taper(0.075, 0.065, 1.0, 4.26), 1.0, 4.26, 1.6), IRON, 16, 0.12)
    P.lathe([(0.066, 4.24), (0.1, 4.29), (0.112, 4.31), (0.112, 4.37), (0.1, 4.39), (0.06, 4.46), (0.034, 4.6),
             (0.03, 4.74), (0.055, 4.78), (0.06, 4.8), (0.04, 4.83), (0.016, 4.88), (0.0, 4.9)], IRON, 18,
            caps=(False, False))
    for s in (-1, 1):
        P.sweep(spline([(0.0, 4.4, 0), (0.25 * s, 4.36, 0), (0.5 * s, 4.42, 0), (0.62 * s, 4.6, 0)], 4)[1:], 0.032,
                IRON, n=12, caps=(False, False))
        scroll(P, 0.06 * s, 4.27, s, 0.11, 0.012, IRON)
        P.lathe([(0.03, 4.58), (0.045, 4.6), (0.09, 4.645), (0.094, 4.665), (0.07, 4.7)], IRON, 16, c=(0.62 * s, 0),
                caps=(True, False))
        P.lathe([(0.066, 4.698), (0.12, 4.715), (0.175, 4.755), (0.212, 4.82), (0.229, 4.9), (0.225, 4.97),
                 (0.205, 5.04), (0.165, 5.095), (0.1, 5.128), (0.07, 5.132)], LENS, 28, c=(0.62 * s, 0), caps=(False, False))
        P.lathe([(0.07, 5.13), (0.078, 5.14), (0.05, 5.165), (0.03, 5.2), (0.0, 5.24)], IRON, 16, c=(0.62 * s, 0),
                caps=(True, False))


def lantern_near(P, x, y, s):
    """lantern() at near: a cast cup with a bead, prismatic gold glass, a crown cap with a ring of points, a finial."""
    k = 16
    s0 = len(P.faces)
    P.lathe([(0.03 * s, y - 0.01 * s), (0.05 * s, y), (0.11 * s, y + 0.04 * s), (0.125 * s, y + 0.055 * s),
             (0.12 * s, y + 0.07 * s), (0.08 * s, y + 0.1 * s)], PAINT, k, c=(x, 0), caps=(True, False))
    tint(P, s0, BRONZE)
    s0 = len(P.faces)
    ribbed(P, [(0.078 * s, y + 0.098 * s), (0.15 * s, y + 0.19 * s), (0.2 * s, y + 0.32 * s), (0.212 * s, y + 0.42 * s),
               (0.205 * s, y + 0.52 * s), (0.17 * s, y + 0.62 * s), (0.12 * s, y + 0.7 * s), (0.082 * s, y + 0.752 * s)],
           LENS, 12, 0.06, c=(x, 0))
    tint(P, s0, (1.0, 0.56, 0.2))
    s0 = len(P.faces)
    P.lathe([(0.082 * s, y + 0.748 * s), (0.135 * s, y + 0.79 * s), (0.138 * s, y + 0.805 * s), (0.1 * s, y + 0.82 * s),
             (0.06 * s, y + 0.86 * s), (0.04 * s, y + 0.9 * s), (0.03 * s, y + 0.93 * s), (0.0, y + 1.0 * s)], PAINT, k,
            c=(x, 0), caps=(True, False))
    for i in range(8):                                                 # the crown's points round the cap
        a = 2 * math.pi * (i + 0.5) / 8
        px, pz = x + 0.118 * s * math.cos(a), 0.118 * s * math.sin(a)
        P.tube((px, y + 0.8 * s, pz), (px, y + 0.86 * s, pz), 0.012 * s, PAINT, n=4, r1=0.002, caps=(False, False))
    tint(P, s0, BRONZE)


def path_of_gold_near(P):
    n = 24
    s0 = len(P.faces)
    P.lathe([(0.36, 0.0), (0.36, 0.04), (0.35, 0.05), (0.35, 0.08), (0.318, 0.11), (0.312, 0.14)], PAINT, n,
            caps=(False, True))
    ribbed(P, [(0.312, 0.14), (0.302, 0.48)], PAINT, 8, 0.05, k=4)                 # the panelled drum
    P.lathe([(0.302, 0.48), (0.312, 0.49), (0.312, 0.52), (0.262, 0.6), (0.252, 0.64), (0.245, 0.93), (0.256, 0.94),
             (0.256, 0.96), (0.19, 1.1), (0.16, 1.18), (0.13, 1.28), (0.118, 1.3)], PAINT, n)
    door(P, (0, 0.78, -0.248), 0.12, 0.22, -1, PAINT)
    ribbed(P, [(0.116, 1.298)] + shaft(taper(0.112, 0.09, 1.4, 6.56), 1.4, 6.56), PAINT, 16, 0.12)
    P.lathe([(0.09, 6.5), (0.12, 6.54), (0.16, 6.6), (0.166, 6.62), (0.166, 6.7), (0.12, 6.74), (0.1, 6.8),
             (0.106, 6.84), (0.106, 6.9), (0.075, 6.93)], PAINT, n, caps=(False, True))
    for s in (-1, 1):
        P.sweep(spline([(0.06 * s, 6.72, 0), (0.42 * s, 6.74, 0), (0.68 * s, 6.86, 0), (0.8 * s, 7.04, 0)], 4), 0.035,
                PAINT, n=10, caps=(False, False))
        scroll(P, 0.1 * s, 6.6, s, 0.13, 0.014, PAINT)
    tint(P, s0, BRONZE)
    lantern_near(P, 0, 6.92, 1.0)
    for s in (-1, 1):
        lantern_near(P, 0.8 * s, 7.06, 0.8)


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


@piece('pathOfGold', 'lighting', (900, 140), 6000, 'pathOfGold', place='kerb, 0.7 m in (ornate boulevards)')
def path_of_gold(P):
    if P.near:
        return path_of_gold_near(P)
    if P.far:                                         # one turned post, the arms, three lanterns of glass and cap
        s0 = len(P.faces)
        P.lathe([(0.36, 0.0), (0.3, 0.5), (0.24, 0.95), (0.115, 1.3), (0.09, 6.55), (0.16, 6.65), (0.1, 6.92)], PAINT, 4,
                caps=(False, False))
        P.sweep([(-0.8, 7.04, 0), (-0.42, 6.74, 0), (0.42, 6.74, 0), (0.8, 7.04, 0)], 0.035, PAINT, n=3, caps=(False, False))
        tint(P, s0, BRONZE)
        for x, y, s in ((0.0, 6.92, 1.0), (-0.8, 7.06, 0.8), (0.8, 7.06, 0.8)):
            s0 = len(P.faces)
            P.lathe([(0.07 * s, y + 0.1 * s), (0.21 * s, y + 0.4 * s), (0.13 * s, y + 0.75 * s)], LENS, 4, c=(x, 0),
                    caps=(False, False))
            tint(P, s0, (1.0, 0.56, 0.2))
            s0 = len(P.faces)
            P.lathe([(0.13 * s, y + 0.75 * s), (0.015 * s, y + s)], PAINT, 4, c=(x, 0), caps=(False, False))
            tint(P, s0, BRONZE)
        return
    n = seg(P, 10)
    s0 = len(P.faces)
    P.lathe([(0.36, 0.0), (0.36, 0.05), (0.31, 0.12), (0.30, 0.5), (0.25, 0.62), (0.24, 0.95), (0.17, 1.15),
             (0.13, 1.3)], PAINT, n)
    P.lathe([(0.115, 1.3), (0.09, 6.55)], PAINT, seg(P, 12))
    P.lathe([(0.09, 6.5), (0.16, 6.6), (0.16, 6.72), (0.1, 6.82), (0.1, 6.92)], PAINT, n)
    tint(P, s0, BRONZE)
    k = 8
    lantern(P, 0, 6.92, 1.0, k)
    for s in (-1, 1):
        s0 = len(P.faces)
        P.sweep([(0.06 * s, 6.72, 0), (0.42 * s, 6.74, 0), (0.68 * s, 6.86, 0), (0.8 * s, 7.04, 0)], 0.035, PAINT, n=5)
        tint(P, s0, BRONZE)
        lantern(P, 0.8 * s, 7.06, 0.8, k)


@piece('doubleGlobe', 'lighting', (700, 112), 4000, 'doubleGlobe', place='kerb; the crossarm runs along the kerb')
def double_globe(P):
    if P.near:
        return double_globe_near(P)
    n = seg(P, 10)
    if P.far:                                      # 108 triangles: post, arms dipping to the globes, globes
        P.lathe([(0.24, 0.0), (0.19, 0.55), (0.085, 0.9), (0.065, 4.3), (0.03, 4.75)], IRON, 4, caps=(False, False))
        for s in (-1, 1):
            P.sweep([(0.0, 4.4, 0), (0.35 * s, 4.37, 0), (0.62 * s, 4.66, 0)], 0.032, IRON, n=3, caps=(False, False))
            P.lathe([(0.06, 4.7), (0.21, 4.78), (0.23, 4.98), (0.07, 5.13)], LENS, 4, c=(0.62 * s, 0), caps=(False, True))
        return
    s0 = len(P.faces)
    P.lathe([(0.24, 0.0), (0.24, 0.1), (0.2, 0.18), (0.19, 0.55), (0.13, 0.75), (0.1, 0.9)], IRON, n)
    P.lathe([(0.085, 0.9), (0.065, 4.25)], IRON, seg(P, 8))
    P.lathe([(0.065, 4.25), (0.11, 4.32), (0.11, 4.4), (0.06, 4.46), (0.03, 4.75), (0.06, 4.8), (0.02, 4.9)], IRON, n)
    P.sweep([(-0.62, 4.62, 0), (-0.5, 4.42, 0), (-0.25, 4.36, 0), (0, 4.4, 0), (0.25, 4.36, 0), (0.5, 4.42, 0),
             (0.62, 4.62, 0)], 0.032, IRON, n=5)
    for s in (-1, 1):
        P.lathe([(0.04, 4.6), (0.09, 4.66), (0.06, 4.7)], IRON, 8, c=(0.62 * s, 0), caps=(True, False))
        P.lathe([(0.06, 4.70), (0.17, 4.74), (0.23, 4.86), (0.22, 5.0), (0.15, 5.1), (0.07, 5.13)], LENS, 10,
                c=(0.62 * s, 0), caps=(False, False))
        P.lathe([(0.07, 5.13), (0.03, 5.2), (0.008, 5.24)], IRON, 6, c=(0.62 * s, 0))


@piece('acorn', 'lighting', (500, 40), 3000, 'acorn', place='plazas, parks, paths')
def acorn(P):
    if P.near:
        return acorn_near(P)
    n = seg(P, 10)
    if P.far:                                      # 40 triangles: base, shaft, globe
        P.lathe([(0.17, 0.0), (0.06, 0.65), (0.055, 3.94)], IRON, 4, caps=(False, False))
        P.lathe([(0.1, 3.94), (0.19, 4.2), (0.07, 4.6)], LENS, 4, caps=(False, True))
        return
    P.lathe([(0.17, 0.0), (0.17, 0.08), (0.13, 0.16), (0.12, 0.5), (0.08, 0.65)], IRON, n)
    P.lathe([(0.06, 0.65), (0.05, 3.8)], IRON, seg(P, 8))
    P.lathe([(0.05, 3.8), (0.12, 3.88), (0.1, 3.94)], IRON, n, caps=(False, False))
    P.lathe([(0.1, 3.94), (0.19, 4.12), (0.17, 4.42), (0.07, 4.6)], LENS, n, caps=(False, False))
    P.lathe([(0.07, 4.6), (0.05, 4.62), (0.03, 4.72), (0.008, 4.78)], IRON, seg(P, 6))


# ---------------------------------------------------------------- signals
def anchor_base(P, half, rod, at, mat=GALV):
    """A square base plate (half-width `half`) on the foundation and four anchor rods with washers and nuts at
    (+-at, +-at)."""
    cbox(P, (-half, 0.0, -half), (half, 0.035, half), mat, r=0.008)
    for x in (-at, at):
        for z in (-at, at):
            P.lathe([(rod * 1.9, 0.035), (rod * 1.9, 0.041)], mat, 12, c=(x, z), caps=(False, True))     # washer
            bolt(P, (x, 0.041, z), (0, 1, 0), rod * 1.75, mat, h=rod * 1.6)                              # nut
            P.lathe([(rod, 0.041 + rod * 1.6), (rod, 0.041 + rod * 3.4), (rod * 0.7, 0.041 + rod * 3.7)], mat, 8,
                    c=(x, z), caps=(False, True))                                                        # rod end


def mast_pole_near(P):
    n = 28
    anchor_base(P, 0.3, 0.019, 0.225)
    tint(P, 0, GREY)
    r = taper(0.19, 0.13, 0.09, 7.02)
    P.lathe([(0.2, 0.035), (0.2, 0.05), (0.192, 0.062)] + shaft(r, 0.09, 7.0), GALV, n, caps=(False, False))
    for a in range(4):                                                   # base gussets between the corners
        c, sn = math.cos(a * math.pi / 2 + math.pi / 4), math.sin(a * math.pi / 2 + math.pi / 4)
        prof = [(0.185, 0.035), (0.29, 0.035), (0.185, 0.3)]
        P.loft([[(c * u - sn * 0.006, y, sn * u + c * 0.006) for u, y in prof],
                [(c * u + sn * 0.006, y, sn * u - c * 0.006) for u, y in prof]], GALV)
    pole_furniture(P, r, door=(0.45, 0.75))
    P.lathe([(0.13, 6.995), (0.14, 7.0), (0.14, 7.035), (0.11, 7.065), (0.06, 7.09), (0.0, 7.1)], GALV, 20,
            caps=(False, False))                                                                         # pole cap
    ra = r(6.3)                                    # arm connection: a plate welded to the shaft, the arm's flange on it
    cbox(P, (ra - 0.04, 6.09, -0.18), (0.136, 6.51, 0.18), GALV, r=0.01)
    cbox(P, (0.136, 6.11, -0.165), (0.15, 6.49, 0.165), GALV, r=0.004)
    for y in (6.13, 6.47):
        for z in (-0.145, 0.145):
            bolt(P, (0.15, y, z), (1, 0, 0), 0.02, GALV, h=0.014)


def ped_pole_near(P):
    n = 24
    anchor_base(P, 0.2, 0.013, 0.15)
    tint(P, 0, GREY)
    r = taper(0.09, 0.075, 0.1, 4.6)
    P.lathe([(0.1, 0.035), (0.1, 0.045), (0.093, 0.055)] + shaft(r, 0.1, 4.6), GALV, n, caps=(False, False))
    for a in range(4):
        c, sn = math.cos(a * math.pi / 2 + math.pi / 4), math.sin(a * math.pi / 2 + math.pi / 4)
        prof = [(0.085, 0.035), (0.18, 0.035), (0.085, 0.2)]
        P.loft([[(c * u - sn * 0.005, y, sn * u + c * 0.005) for u, y in prof],
                [(c * u + sn * 0.005, y, sn * u - c * 0.005) for u, y in prof]], GALV)
    pole_furniture(P, r, door=(0.4, 0.62))
    P.lathe([(0.075, 4.595), (0.082, 4.6), (0.082, 4.612), (0.05, 4.618), (0.0, 4.62)], GALV, 16, caps=(False, False))


@piece('mastPole', 'signals', (300, 30), 3000, 'mastPole', place='corner, 1 m behind the kerb; arm plate faces +X')
def mast_pole(P):
    if P.near:
        return mast_pole_near(P)
    if P.far:                                      # base and shaft in one turned shape: 26 triangles
        P.lathe([(0.34, 0.0), (0.3, 0.08), (0.2, 0.42), (0.13, 7.02)], GALV, 4)
        return tint(P, 0, GREY)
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
    P.tube((0, 0, 0), (1, 0, 0), 0.115, GALV, n=seg(P, 10) + 4 * P.near, r1=0.065, caps=(not P.near, True))
    if P.near:
        P.tube((0, 0, 0), (0.004, 0, 0), 0.125, GALV, n=20, r1=0.118, caps=(True, False))  # the root's flange lip


@piece('pedPole', 'signals', (200, 20), 1500, 'pedPole', place='corner, 0.6-1 m behind the kerb')
def ped_pole(P):
    if P.near:
        return ped_pole_near(P)
    n = seg(P, 10)
    if P.far:                                      # 16 triangles
        P.lathe([(0.2, 0.0), (0.1, 0.32), (0.075, 4.62)], GALV, 4, caps=(False, False))
        return tint(P, 0, GREY)
    P.lathe([(0.2, 0.0), (0.2, 0.02), (0.15, 0.08), (0.11, 0.12), (0.1, 0.32)], GALV, n)
    tint(P, 0, GREY)
    P.lathe([(0.09, 0.32), (0.075, 4.62)], GALV, n)


def lens_dome(P, c, r, bulge, face, n=24, mat=LENS):
    """A lens facing `face` (+-1 along z) at c = (x, y, z): a shallow dome of radius r."""
    x, y, z = c
    rings = [[(x + rr * math.cos(a), y + rr * math.sin(a), z + face * dz) for a in (2 * math.pi * i / n for i in range(n))]
             for rr, dz in ((r, 0.0), (r * 0.86, bulge * 0.55), (r * 0.55, bulge * 0.9))]
    return P.loft(rings, mat, caps=(False, True), smooth=60)


def visor(P, x, y, z0, z1, r, mat, a0=-28, a1=208, n=12, t=0.003):
    """A tunnel visor from z0 out to z1: a part tube of sheet (inside and out) with a rolled lip at its mouth."""
    rows = lambda rr: [[(x + rr * math.cos(math.radians(a)), y + rr * math.sin(math.radians(a)), zz) for zz in (z0, z1)]
                       for a in (a0 + (a1 - a0) * i / n for i in range(n + 1))]
    P.grid(rows(r + t), mat, lambda p: (0, 0), toward=UP)
    P.grid(rows(r), mat, lambda p: (0, 0), toward=(0, -1, 0))
    lip = [(x + (r + t / 2) * math.cos(math.radians(a)), y + (r + t / 2) * math.sin(math.radians(a)), z1)
           for a in (a0 + (a1 - a0) * i / n for i in range(n + 1))]
    P.sweep(lip, t * 1.2, mat, n=5)


def sig_head_near(P):
    s0 = len(P.faces)
    P.lathe([(0.03, -0.1), (0.03, -0.03), (0.036, -0.025), (0.036, -0.012)], PAINT, 12, caps=(False, False))   # hanger
    cbox(P, (-0.055, -0.012, -0.06), (0.055, 0.01, 0.06), PAINT, r=0.006, bottom=True)                      # clamp
    for x in (-0.04, 0.04):
        bolt(P, (x, 0.01, 0.0), (0, 1, 0), 0.009, GALV)
    for k in range(3):
        yc = -0.6 + 0.335 * (1 - k)
        y0, y1 = yc - 0.1655, yc + 0.1655
        if k == 0:
            y1 = -0.07
        if k == 2:
            y0 = -1.13
        cbox(P, (-0.18, y0 + 0.002, -0.118), (0.18, y1 - 0.002, 0.125), PAINT, r=0.014, bottom=True)
        cbox(P, (-0.168, y0 + 0.012, -0.126), (0.168, y1 - 0.012, -0.11), PAINT, r=0.006, bottom=True)  # door
        for yy in (y0 + 0.05, y1 - 0.05):                                                       # hinges, latch
            P.tube((-0.172, yy - 0.025, -0.124), (-0.172, yy + 0.025, -0.124), 0.008, PAINT, n=8)
        cbox(P, (0.158, yc - 0.03, -0.132), (0.176, yc + 0.03, -0.118), PAINT, r=0.003, bottom=True)
        visor(P, 0, yc, -0.126, -0.365, 0.165, PAINT)
    tint(P, s0, (0.05, 0.055, 0.05))
    for k in range(3):                                                    # lenses and their rubber gaskets
        yc = -0.6 + 0.335 * (1 - k)
        s0 = len(P.faces)
        P.tube((0, yc, -0.126), (0, yc, -0.129), 0.162, 'Street Rubber', n=24, r1=0.156, caps=(False, False))
        lens_dome(P, (0, yc, -0.129), 0.152, 0.02, -1)
    s0 = len(P.faces)                                                      # backplate, louvred, with its border
    cbox(P, (-0.32, -1.27, 0.125), (0.32, 0.07, 0.145), PLASTIC, r=0.004, bottom=True)
    for k in range(3):
        yc = -0.6 + 0.335 * (1 - k)
        for x in (-0.25, 0.25):
            for i in range(4):
                yy = yc - 0.09 + 0.06 * i
                cbox(P, (x - 0.035, yy - 0.006, 0.118), (x + 0.035, yy + 0.006, 0.126), PLASTIC, r=0.002)
    for x, y in ((-0.29, -1.24), (0.29, -1.24), (-0.29, 0.04), (0.29, 0.04)):
        screw(P, (x, y, 0.1235), (0, 0, -1), 0.007, GALV)
    tint(P, s0, BLACK)
    s0, z, w, X, Y0, Y1 = len(P.faces), 0.1235, 0.045, 0.32, -1.27, 0.07
    for a, b, c, d in (((-X, Y0), (X, Y0), (X, Y0 + w), (-X, Y0 + w)), ((-X, Y1 - w), (X, Y1 - w), (X, Y1), (-X, Y1)),
                       ((-X, Y0 + w), (-X + w, Y0 + w), (-X + w, Y1 - w), (-X, Y1 - w)),
                       ((X - w, Y0 + w), (X, Y0 + w), (X, Y1 - w), (X - w, Y1 - w))):
        P.face([(*a, z), (*b, z), (*c, z), (*d, z)], PLASTIC, toward=(0, 0, -1))
    tint(P, s0, YELLOW)                                                    # the retroreflective border


@piece('sigHead', 'signals', (500, 24), 3000, 'sigHead', place='hung under a mast arm or on a pedestal; faces -Z',
       kind='mounted', at='the hanger top (the arm); the head hangs below')
def sig_head(P):
    if P.near:
        return sig_head_near(P)
    if P.far:                                      # the head, the backplate's two faces, three lenses: 22 triangles
        P.box((-0.18, -1.13, -0.365), (0.18, -0.07, 0.125), PAINT, caps=(True, True))
        s0 = len(P.faces)
        P.face([(-0.32, -1.27, 0.124), (0.32, -1.27, 0.124), (0.32, 0.07, 0.124), (-0.32, 0.07, 0.124)], PLASTIC,
               toward=(0, 0, -1))
        tint(P, s0, (0.25, 0.18, 0.02))            # black with its yellow border, as it reads from afar
        s0 = len(P.faces)
        P.face([(-0.32, -1.27, 0.145), (0.32, -1.27, 0.145), (0.32, 0.07, 0.145), (-0.32, 0.07, 0.145)], PLASTIC,
               toward=(0, 0, 1))
        tint(P, s0, BLACK)
        for k in range(3):
            y = -0.6 + 0.335 * (1 - k)
            P.face([(-0.13, y - 0.13, -0.366), (0.13, y - 0.13, -0.366), (0.13, y + 0.13, -0.366), (-0.13, y + 0.13, -0.366)],
                   LENS, toward=(0, 0, -1))                     # in the visors' mouths, as they read from afar
        return
    blk(P, (-0.035, -0.08, -0.035), (0.035, 0.02, 0.035), PAINT, True)
    P.box((-0.18, -1.13, -0.125), (0.18, -0.07, 0.125), PAINT)
    for k in range(3):
        y = -0.6 + 0.335 * (1 - k)
        P.face([(0.15 * math.cos(a) , y + 0.15 * math.sin(a), -0.127) for a, _ in
                ((2 * math.pi * i / 10, 0) for i in range(10))], LENS, toward=(0, 0, -1))
        half_tube(P, y, -0.125, -0.365, 0.165, PAINT, n=6)
    s0 = len(P.faces)
    P.box((-0.32, -1.27, 0.125), (0.32, 0.07, 0.145), PLASTIC)                       # backplate
    tint(P, s0, BLACK)
    s0, z, w, X, Y0, Y1 = len(P.faces), 0.1245, 0.045, 0.32, -1.27, 0.07
    for a, b, c, d in (((-X, Y0), (X, Y0), (X, Y0 + w), (-X, Y0 + w)), ((-X, Y1 - w), (X, Y1 - w), (X, Y1), (-X, Y1)),
                       ((-X, Y0), (-X + w, Y0), (-X + w, Y1), (-X, Y1)), ((X - w, Y0), (X, Y0), (X, Y1), (X - w, Y1))):
        P.face([(*a, z), (*b, z), (*c, z), (*d, z)], 'Street Plastic', toward=(0, 0, -1))
    tint(P, s0, YELLOW)                                                                 # the retroreflective border


BUTTON = (0.45, 0.4, 0.05)


def sign_faces(P, w, h, c):
    """A far level's sign plate: its two SignFace faces about c (front +Z, uv 0..1; the back mirrored in u), no edges."""
    x0, x1, y0, y1, z = c[0] - w / 2, c[0] + w / 2, c[1] - h / 2, c[1] + h / 2, c[2]
    pts = [(x0, y0, z), (x1, y0, z), (x1, y1, z), (x0, y1, z)]
    P.face(pts, 'SignFace', 'unit', toward=(0, 0, 1))
    return P.face(pts, 'SignFace', lambda p: ((x1 - p[0]) / w, (p[1] - y0) / h), toward=(0, 0, -1))


def sign_plate_back(P, w, h, c, t=0.004):
    """A blank plate w x h about c whose readable face is -Z (SignFace, uv 0..1 read from -Z), back Galv."""
    x0, x1, y0, y1, z = c[0] - w / 2, c[0] + w / 2, c[1] - h / 2, c[1] + h / 2, c[2]
    P.face([(x0, y0, z - t / 2), (x1, y0, z - t / 2), (x1, y1, z - t / 2), (x0, y1, z - t / 2)], 'SignFace',
           lambda p: ((x1 - p[0]) / w, (p[1] - y0) / h), toward=(0, 0, -1))
    P.face([(x0, y0, z + t / 2), (x1, y0, z + t / 2), (x1, y1, z + t / 2), (x0, y1, z + t / 2)], GALV, toward=(0, 0, 1))
    return P.prism([(x0, y0), (x1, y0), (x1, y1), (x0, y1)], z + t / 2, z - t / 2, GALV, caps=(False, False))


def push_button(P, y=1.05, z=0.0):
    """The accessible push button station: bracket to the pole face, housing, button, its sign above (readable -Z)."""
    if P.far:                                      # bracket, housing to the button, the sign's frame: 32 triangles
        s0 = len(P.faces)
        P.box((-0.03, y - 0.045, z - 0.14), (0.03, y + 0.045, z - 0.07), PAINT, caps=(False, True))
        P.box((-0.055, y - 0.085, z - 0.29), (0.055, y + 0.085, z - 0.14), PAINT, caps=(False, True))
        P.prism([(-0.082, y + 0.13), (0.082, y + 0.13), (0.082, y + 0.37), (-0.082, y + 0.37)], z - 0.19, z - 0.203, PAINT,
                caps=(False, False))
        P.face([(-0.082, y + 0.13, z - 0.19), (0.082, y + 0.13, z - 0.19), (0.082, y + 0.37, z - 0.19),
                (-0.082, y + 0.37, z - 0.19)], PAINT, toward=(0, 0, 1))
        tint(P, s0, BUTTON)
        P.face([(-0.075, y + 0.14, z - 0.203), (0.075, y + 0.14, z - 0.203), (0.075, y + 0.36, z - 0.203),
                (-0.075, y + 0.36, z - 0.203)], 'SignFace', lambda p: ((0.075 - p[0]) / 0.15, (p[1] - y - 0.14) / 0.22),
               toward=(0, 0, -1))
        return
    if not P.near:
        blk(P, (-0.025, y - 0.025, z - 0.14), (0.025, y + 0.025, z - 0.07), PAINT, True)
        s0 = len(P.faces)
        P.box((-0.055, y - 0.085, z - 0.275), (0.055, y + 0.085, z - 0.14), PAINT)
        blk(P, (-0.02, y + 0.085, z - 0.215), (0.02, y + 0.15, z - 0.185), PAINT)                # sign stem
        P.box((-0.082, y + 0.13, z - 0.199), (0.082, y + 0.37, z - 0.191), PAINT, caps=(True, True))  # sign frame
        tint(P, s0, BUTTON)
        P.tube((0, y, z - 0.275), (0, y, z - 0.29), 0.026, GALV, n=8)
        return sign_plate_back(P, 0.15, 0.22, (0, y + 0.25, z - 0.2), t=0.006)
    s0 = len(P.faces)
    P.loft([[(-0.04, y - 0.05, z - 0.07), (0.04, y - 0.05, z - 0.07), (0.04, y + 0.05, z - 0.07), (-0.04, y + 0.05, z - 0.07)],
            [(-0.03, y - 0.04, z - 0.145), (0.03, y - 0.04, z - 0.145), (0.03, y + 0.04, z - 0.145), (-0.03, y + 0.04, z - 0.145)]],
           PAINT, caps=(True, False), smooth=40)                                                           # saddle
    cbox(P, (-0.055, y - 0.085, z - 0.268), (0.055, y + 0.085, z - 0.14), PAINT, r=0.012, bottom=True)        # housing
    cbox(P, (-0.047, y - 0.077, z - 0.276), (0.047, y + 0.077, z - 0.26), PAINT, r=0.006, bottom=True)        # face plate
    for sx in (-0.038, 0.038):
        for sy in (-0.068, 0.068):
            screw(P, (sx, y + sy, z - 0.276), (0, 0, -1), 0.004, GALV)
    tint(P, s0, BUTTON)
    s0 = len(P.faces)
    P.tube((0, y, z - 0.276), (0, y, z - 0.284), 0.036, GALV, n=20, r1=0.028, caps=(False, False))          # bezel
    P.tube((0, y, z - 0.284), (0, y, z - 0.29), 0.026, GALV, n=20, r1=0.024, caps=(False, True))              # button
    P.prism([(-0.012, y - 0.004), (0.006, y - 0.004), (0.006, y - 0.01), (0.016, y), (0.006, y + 0.01),
             (0.006, y + 0.004), (-0.012, y + 0.004)], z - 0.29, z - 0.294, GALV, caps=(False, True))     # tactile arrow
    s0 = len(P.faces)
    P.face([(-0.012, y + 0.052, z - 0.2765), (0.012, y + 0.052, z - 0.2765), (0.012, y + 0.064, z - 0.2765),
            (-0.012, y + 0.064, z - 0.2765)], LENS, toward=(0, 0, -1))                                   # indicator
    tint(P, s0, (0.9, 0.2, 0.1))
    s0 = len(P.faces)
    cbox(P, (-0.02, y + 0.085, z - 0.215), (0.02, y + 0.15, z - 0.185), PAINT, r=0.006)                 # sign stem
    cbox(P, (-0.082, y + 0.13, z - 0.199), (0.082, y + 0.37, z - 0.191), PAINT, r=0.003, bottom=True)  # sign frame
    tint(P, s0, BUTTON)
    sign_plate_back(P, 0.15, 0.22, (0, y + 0.25, z - 0.2), t=0.006)


@piece('pedHead', 'signals', (300, 64), 2500, 'pedHead', place='on a signal pole; faces -Z, across the crosswalk',
       kind='mounted', at='the pole axis at the sidewalk top (head at 2.75 m, button at 1.05 m)')
def ped_head(P):
    if P.far:                                      # arms, housing, the hood's top and sides, the lens: 32 + the button's
        s0 = len(P.faces)
        P.box((-0.025, 2.64, -0.32), (0.025, 2.86, -0.07), PAINT, caps=(False, True))
        P.box((-0.2, 2.53, -0.6), (0.2, 2.97, -0.32), PAINT, caps=(True, True))
        card(P, [(-0.21, 2.983, -0.69), (0.21, 2.983, -0.69), (0.21, 2.983, -0.6), (-0.21, 2.983, -0.6)], PAINT)
        for s in (-1, 1):
            P.face([(0.2 * s, 2.75, -0.69), (0.2 * s, 2.983, -0.69), (0.2 * s, 2.983, -0.6), (0.2 * s, 2.75, -0.6)], PAINT,
                   toward=(s, 0, 0))
        tint(P, s0, (0.05, 0.055, 0.05))
        P.face([(-0.155, 2.5725, -0.601), (0.155, 2.5725, -0.601), (0.155, 2.9225, -0.601), (-0.155, 2.9225, -0.601)],
               LENS, toward=(0, 0, -1))                # as much lens as the near level's louvres leave seen
        return push_button(P)
    if not P.near:
        for yy in (2.66, 2.84):                                            # the clamshell's two arms
            blk(P, (-0.025, yy - 0.02, -0.33), (0.025, yy + 0.02, -0.08), PAINT, True)
        P.box((-0.2, 2.53, -0.52), (0.2, 2.97, -0.32), PAINT)
        P.prism([(-0.17, 2.555), (0.17, 2.555), (0.17, 2.94), (-0.17, 2.94)], -0.52, -0.6, PAINT, caps=(False, False))
        P.face([(-0.155, 2.5725, -0.53), (0.155, 2.5725, -0.53), (0.155, 2.9225, -0.53), (-0.155, 2.9225, -0.53)],
               LENS, toward=(0, 0, -1))
        P.box((-0.21, 2.968, -0.69), (0.21, 2.983, -0.52), PAINT)                     # hood
        for s in (-1, 1):
            P.box((0.2 * s - 0.008, 2.75, -0.69), (0.2 * s + 0.008, 2.97, -0.52), PAINT)
        return push_button(P)
    s0 = len(P.faces)
    for yy in (2.66, 2.84):                                                # clamshell mount: two arms to a band
        cbox(P, (-0.025, yy - 0.02, -0.33), (0.025, yy + 0.02, -0.085), PAINT, r=0.006)
        P.tube((0, yy, -0.085), (0, yy, -0.07), 0.05, PAINT, n=12, caps=(False, False))
    P.tube((0, 2.62, -0.325), (0, 2.88, -0.325), 0.03, PAINT, n=12)
    cbox(P, (-0.2, 2.53, -0.52), (0.2, 2.97, -0.32), PAINT, r=0.012, bottom=True)                       # housing
    cbox(P, (-0.19, 2.54, -0.528), (0.19, 2.96, -0.512), PAINT, r=0.005, bottom=True)                    # door
    for yy in (2.6, 2.9):
        P.tube((-0.195, yy - 0.025, -0.524), (-0.195, yy + 0.025, -0.524), 0.007, PAINT, n=8)
    cbox(P, (-0.21, 2.968, -0.69), (0.21, 2.983, -0.52), PAINT, r=0.003, bottom=True)                   # hood
    for sx in (-1, 1):
        cbox(P, (0.2 * sx - 0.008, 2.75, -0.69), (0.2 * sx + 0.008, 2.97, -0.52), PAINT, r=0.003, bottom=True)
    for i in range(1, 7):                                                  # egg-crate louvres over the lens
        yy = 2.555 + 0.385 * i / 7
        P.box((-0.17, yy - 0.0015, -0.6), (0.17, yy + 0.0015, -0.53), PAINT, caps=(True, True))
        xx = -0.17 + 0.34 * i / 7
        P.box((xx - 0.0015, 2.555, -0.6), (xx + 0.0015, 2.94, -0.53), PAINT, caps=(False, False))
    tint(P, s0, (0.05, 0.055, 0.05))
    P.face([(-0.17, 2.555, -0.53), (0.17, 2.555, -0.53), (0.17, 2.94, -0.53), (-0.17, 2.94, -0.53)], LENS,
           toward=(0, 0, -1))
    push_button(P)


@piece('pushButton', 'signals', (120, 32), 600, place='on any pole; faces -Z', kind='mounted',
       at='the pole axis at the sidewalk top (button at 1.05 m); a 0.07 m bracket reaches -Z to the pole face')
def push_button_piece(P):
    push_button(P)


# ---------------------------------------------------------------- signs
def sign_clamp(P, y, r, z=0.045, h=0.012):
    """A sign's band clamp on a round post of radius r at height y: the stainless band, its buckle behind the post, a
    cast saddle out to the back of a plate centred at z (4 mm thick) and the carriage bolt's domed head on its face."""
    P.lathe([(r + 0.0005, y - h), (r + 0.003, y - h), (r + 0.003, y + h), (r + 0.0005, y + h)], GALV, 12,
            caps=(False, False))
    blk(P, (-0.007, y - h + 0.001, -r - 0.011), (0.007, y + h - 0.001, -r + 0.002), GALV, True)
    blk(P, (-0.02, y - h - 0.004, r - 0.004), (0.02, y + h + 0.004, z - 0.002), GALV, True)
    screw(P, (0, y, z + 0.002), (0, 0, 1), 0.009, GALV)


def post_cap(r, y):
    """Lathe points of a push-on pipe cap over a round post's top at y (its top a little above y)."""
    return [(r, y - 0.016), (r + 0.0035, y - 0.015), (r + 0.0035, y - 0.003), (r - 0.002, y), (r * 0.7, y + 0.002)]


@piece('signPost', 'signs', (34, 10), 200, 'signPost', place='sidewalk, 0.6 m behind the kerb; scale Y to its height',
       kind='unit', axis='y')
def sign_post(P):
    if P.near:                                     # a ring every third (the wear stays local), the pipe cap on top
        P.lathe([(0.032, 0.0), (0.031, 0.5), (0.03, 0.984), (0.0335, 0.985), (0.0335, 0.996), (0.029, 0.9995),
                 (0.021, 1.0)], GALV, 14)
        return
    P.lathe([(0.032, 0.0), (0.03, 1.0)], GALV, seg(P, 8))


@piece('signPostSquare', 'signs', (12, 0), 500, place='as signPost (the common modern post); scale Y', kind='unit',
       axis='y')
def sign_post_square(P):
    if not P.near:
        return P.box((-0.0255, 0, -0.0255), (0.0255, 1.0, 0.0255), GALV, caps=(False, True))
    q = crect(-0.0255, -0.0255, 0.0255, 0.0255, 0.004)              # rounded corners, an open top (the tube's wall)
    rim = inset(q, 0.0025)
    P.loft([[(x, y, z) for x, z in q] for y in (0.0, 0.5, 1.0)] + [[(x, y, z) for x, z in rim] for y in (1.0, 0.985)],
           GALV, caps=(False, True), smooth=60)
    s0 = len(P.faces)                              # the rows of 11 mm holes down every face (a unit post: 48 a face)
    e, w, k = 0.0263, 0.0055, 48
    for i in range(k):
        y0 = (i + 0.5) / k - 0.002
        y1 = y0 + 0.004
        for ax, sg in (('x', 1), ('x', -1), ('z', 1), ('z', -1)):
            pts = [(sg * e, y0, -w), (sg * e, y0, w), (sg * e, y1, w), (sg * e, y1, -w)] if ax == 'x' else \
                  [(-w, y0, sg * e), (w, y0, sg * e), (w, y1, sg * e), (-w, y1, sg * e)]
            P.face(pts, 'Street Rubber', toward=(sg, 0, 0) if ax == 'x' else (0, 0, sg))
    tint(P, s0, (0.012, 0.012, 0.012))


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


@piece('signBracket', 'signs', (110, 0), 300, place='on a post at the plate centre; the plate is at z +0.045',
       kind='mounted', at='the post axis at the plate centre height')
def sign_bracket(P):
    if P.near:
        for y in (-0.15, 0.15):
            sign_clamp(P, y, 0.032)
        return
    for y in (-0.15, 0.15):
        P.lathe([(0.035, y - 0.012), (0.035, y + 0.012)], GALV, 8, caps=(True, True))
        blk(P, (-0.02, y - 0.016, 0.03), (0.02, y + 0.016, 0.043), GALV, True)
        blk(P, (-0.007, y - 0.011, -0.043), (0.007, y + 0.011, -0.03), GALV, True)                      # buckle


def blade_holder(P, y, along):
    """One blade's holder on the post-top fitting: two channel halves 0.25 m long either side of an 8 mm slot, two
    through bolts (heads one side, nuts the other)."""
    for s in (-1, 1):
        lo, hi = (-0.125, y - 0.09, s * 0.008 - 0.004), (0.125, y + 0.09, s * 0.008 + 0.004)
        if along == 'z':
            lo, hi = (lo[2], lo[1], lo[0]), (hi[2], hi[1], hi[0])
        cbox(P, lo, hi, GALV, r=0.0025, bottom=True)
        for u in (-0.1, 0.1):
            p = (u, y, s * 0.012) if along == 'x' else (s * 0.012, y, u)
            d = (0, 0, s) if along == 'x' else (s, 0, 0)
            bolt(P, p, d, 0.008, GALV, h=0.006)


@piece('signBladeBracket', 'signs', (120, 0), 600, place='on a post top: blades along X (y -0.30) and Z (y -0.08)',
       kind='mounted', at='the post axis at the post top')
def sign_blade_bracket(P):
    if P.near:                                     # the cast sleeve over the post top, its set screws, a domed top
        P.lathe([(0.0425, -0.42), (0.0465, -0.416), (0.0465, -0.384), (0.042, -0.378), (0.042, 0.0), (0.036, 0.012),
                 (0.02, 0.02)], GALV, 14, caps=(True, True))
        for a in (math.pi / 4, 5 * math.pi / 4):
            bolt(P, (0.0465 * math.cos(a), -0.4, 0.0465 * math.sin(a)), (math.cos(a), 0, math.sin(a)), 0.006, GALV,
                 h=0.005)
        blade_holder(P, -0.30, 'x')
        blade_holder(P, -0.08, 'z')
        return
    P.lathe([(0.042, -0.42), (0.042, 0.0), (0.03, 0.02)], GALV, 8, caps=(True, True))
    for y, along in ((-0.30, 'x'), (-0.08, 'z')):
        for s in (-1, 1):                          # a U channel each side of the blade, 0.25 m long
            if along == 'x':
                blk(P, (-0.125, y - 0.09, s * 0.008 - 0.004), (0.125, y + 0.09, s * 0.008 + 0.004), GALV, True)
            else:
                blk(P, (s * 0.008 - 0.004, y - 0.09, -0.125), (s * 0.008 + 0.004, y + 0.09, 0.125), GALV, True)


def bus_stop_near(P):
    """The bus stop pole, near: a sleeve collar at the sidewalk, the pole with its cap, the flag on two band clamps
    and an edge channel inside a thin frame, the timetable case on two straps with a bezel, a drip hood and screws."""
    r = taper(0.04, 0.038, 0.0, 3.0)
    P.lathe([(0.052, 0.0), (0.052, 0.012), (0.044, 0.02)] + shaft(r, 0.024, 2.984, step=0.6) + post_cap(0.038, 3.0)[1:],
            GALV, 16)
    for y in (2.44, 2.92):                                               # flag clamps: band, arm, edge channel
        P.lathe([(0.0385, y - 0.014), (0.042, y - 0.014), (0.042, y + 0.014), (0.0385, y + 0.014)], GALV, 12,
                caps=(False, False))
        cbox(P, (0.038, y - 0.016, -0.011), (0.058, y + 0.016, 0.011), GALV, r=0.003)
        bolt(P, (0.05, y, 0.011), (0, 0, 1), 0.007, GALV, h=0.005)
    cbox(P, (0.054, 2.38, -0.01), (0.066, 2.98, 0.01), GALV, r=0.003, bottom=True)
    plate(P, 0.45, 0.6, (0.285, 2.68, 0.0), t=0.006)
    for lo, hi in (((0.066, 2.372, -0.006), (0.514, 2.384, 0.006)), ((0.066, 2.976, -0.006), (0.514, 2.988, 0.006)),
                   ((0.502, 2.384, -0.006), (0.514, 2.976, 0.006))):
        P.box(lo, hi, GALV, caps=(True, True))                          # the flag's frame (its pole edge: the channel)
    for y in (1.28, 1.62):                                               # timetable case straps
        P.lathe([(0.0385, y - 0.012), (0.042, y - 0.012), (0.042, y + 0.012), (0.0385, y + 0.012)], GALV, 12,
                caps=(False, False))
        blk(P, (-0.03, y - 0.014, 0.036), (0.03, y + 0.014, 0.047), GALV, True)
    cbox(P, (-0.125, 1.2, 0.045), (0.125, 1.7, 0.098), GALV, r=0.008, bottom=True)
    s0 = len(P.faces)                                                    # the bezel round the window
    ring = lambda x, y0, y1, z: [(-x, y0, z), (x, y0, z), (x, y1, z), (-x, y1, z)]
    P.loft([ring(0.123, 1.202, 1.698, 0.098), ring(0.121, 1.204, 1.696, 0.106), ring(0.107, 1.227, 1.673, 0.106),
            ring(0.105, 1.225, 1.675, 0.098)], GALV, caps=(False, False), smooth=40)
    for x, y in ((-0.115, 1.212), (0.115, 1.212), (-0.115, 1.688), (0.115, 1.688)):
        screw(P, (x, y, 0.106), (0, 0, 1), 0.0045, GALV)
    tint(P, s0, (0.62, 0.63, 0.63))
    cbox(P, (-0.132, 1.7, 0.04), (0.132, 1.712, 0.114), GALV, r=0.003, bottom=True)                 # drip hood
    plate(P, 0.21, 0.44, (0, 1.45, 0.099), t=0.002, back_sign=False)


@piece('busStopPole', 'signs', (160, 16), 1200, place='sidewalk at the stop, 0.6 m behind the kerb; flag faces +-Z')
def bus_stop_pole(P):
    if P.near:
        return bus_stop_near(P)
    if P.far:                                      # the post, the flag's two faces: 12 triangles
        P.lathe([(0.04, 0.0), (0.04, 3.0)], GALV, 4, caps=(False, False))
        return sign_faces(P, 0.45, 0.6, (0.285, 2.68, 0.0))
    P.lathe([(0.04, 0.0), (0.04, 3.0)], GALV, seg(P, 8))
    blk(P, (0.04, 2.6, -0.012), (0.06, 2.9, 0.012), GALV, True)
    plate(P, 0.45, 0.6, (0.285, 2.68, 0.0), t=0.006)
    P.box((-0.125, 1.2, 0.045), (0.125, 1.7, 0.105), 'Street Galv', caps=(True, True))   # timetable case, faces +Z
    plate(P, 0.21, 0.44, (0, 1.45, 0.106), t=0.002, back_sign=False)


@piece('loadingZonePole', 'signs', (90, 16), 600, place='sidewalk, 0.6 m behind the kerb; plate faces +Z')
def loading_zone_pole(P):
    if P.near:
        P.lathe([(0.032, 0.0), (0.031, 0.9), (0.0305, 1.8)] + post_cap(0.03, 2.75), GALV, 14)
        for y in (2.22, 2.58, 2.0):
            sign_clamp(P, y, 0.0305)
        plate(P, 0.45, 0.6, (0, 2.4, 0.045), t=0.004)
        plate(P, 0.3, 0.15, (0, 2.0, 0.045), t=0.004)
        return
    if P.far:                                      # the post, the plate's two faces: 12 triangles
        P.lathe([(0.032, 0.0), (0.03, 2.75)], GALV, 4, caps=(False, False))
        return sign_faces(P, 0.45, 0.6, (0, 2.4, 0.045))
    P.lathe([(0.032, 0.0), (0.03, 2.75)], GALV, seg(P, 8))
    plate(P, 0.45, 0.6, (0, 2.4, 0.045), t=0.004)
    plate(P, 0.3, 0.15, (0, 2.0, 0.045), t=0.004)


# ---------------------------------------------------------------- utility poles
WEATHERED, CREOSOTE = (0.15, 0.125, 0.10), (0.05, 0.037, 0.026)      # silvered timber; the preservative-dark butt
ARM_WOOD, PORCELAIN = (0.17, 0.15, 0.12), (0.42, 0.4, 0.36)
COPPER, CABLE, DULL = (0.16, 0.11, 0.07), (0.018, 0.018, 0.02), (0.42, 0.42, 0.41)
CHECKS = ((0.2, 0.6, 9.4), (2.55, 1.6, 7.9), (4.5, 3.4, 10.4))     # drying cracks: angle, from, to (m)
pole_r = taper(0.135, 0.085, 0.0, 11.0)


def check_depth(y, y0, y1):
    return math.sin(math.pi * (y - y0) / (y1 - y0)) if y0 < y < y1 else 0.0


def log_ring(y, n, k=1.0):
    """One ring of the timber pole at y: a little out of round, the checks as narrow grooves (k scales it)."""
    pts = [(2 * math.pi * i / n, 1.0) for i in range(n)]
    for a0, y0, y1 in CHECKS:
        d = 0.12 * check_depth(y, y0, y1)
        pts += [(a0 - 0.035, 1.0), (a0, 1 - d), (a0 + 0.035, 1.0)]
    out = []
    for a, f in sorted(pts):
        rr = pole_r(y) * k * f * (1 + 0.02 * math.sin(2 * a + 0.7) + 0.012 * math.sin(3 * a + 2.1))
        out.append((rr * math.cos(a), y, rr * math.sin(a)))
    return out


def pole_tone(p):
    """Timber pole colour: preservative-dark at the foot, silvered above, vertical streaks, the checks dark."""
    a = math.atan2(p.z, p.x) % (2 * math.pi)
    g = min(1.0, max(0.0, (p.y - 0.3) / 2.4))
    g = g * g * (3 - 2 * g)
    st = 0.85 + 0.15 * math.sin(5 * a + 1.3) * math.sin(3 * a + 0.4 + p.y * 0.4)
    for a0, y0, y1 in CHECKS:
        if abs(a - a0) < 0.005:
            st *= 1 - 0.65 * check_depth(p.y, y0, y1)
    return tuple((c0 + (c1 - c0) * g) * st for c0, c1 in zip(CREOSOTE, WEATHERED))


def pin_insulator(P, x):
    """A porcelain pin insulator on the crossarm top: the steel pin and its nut, two skirts, the wire groove."""
    bolt(P, (x, 10.255, 0), (0, 1, 0), 0.02, GALV, h=0.008)
    P.tube((x, 10.262, 0), (x, 10.282, 0), 0.011, GALV, n=8, caps=(False, False))
    s0 = len(P.faces)
    P.lathe([(0.016, 10.272), (0.058, 10.288), (0.061, 10.296), (0.04, 10.302), (0.034, 10.328), (0.052, 10.338),
             (0.054, 10.346), (0.034, 10.356), (0.032, 10.388), (0.025, 10.393), (0.025, 10.405), (0.033, 10.41),
             (0.03, 10.42), (0.014, 10.425)], 'Street Concrete', 10, c=(x, 0), caps=(True, True))
    tint(P, s0, PORCELAIN)


def middle_wire(P):
    """Where the middle wire (FURNITURE_META.utilityPole, y 10.4 on the pole's axis) meets the pole: a clamp band and a
    post insulator out of each face along Z, so the wire runs into their tips."""
    r, near = pole_r(10.4), P.near
    P.lathe([(r * 1.04, 10.36), (r * 1.04, 10.44)], GALV, 14 if near else 8, caps=(False, False))
    for f in (-1, 1):
        P.box((-0.025, 10.38, min(f * r, f * (r + 0.05))), (0.025, 10.42, max(f * r, f * (r + 0.05))), GALV,
              caps=(True, True))
        s0 = len(P.faces)
        turned(P, [(0.022, 0.0), (0.04, 0.02), (0.026, 0.045), (0.04, 0.07), (0.026, 0.095), (0.016, 0.11)] if near else
               [(0.03, 0.0), (0.035, 0.05), (0.016, 0.11)], (0.0, 10.4, f * (r + 0.05)), (0, 0, f), 'Street Concrete',
               10 if near else 6)
        tint(P, s0, PORCELAIN)


def transformer_near(P):
    """The pole-top can, near: domed lid on a clamped rim, lifting lugs, a blank rating plate, the hanger channel
    bolted through the pole, two primary bushings on the lid and three secondaries on the side; on the arm a fuse
    cutout and an arrester, the primary lead from the line down through the fuse to the bushing."""
    s0 = len(P.faces)
    P.lathe([(0.255, 8.175), (0.28, 8.2), (0.28, 8.94), (0.29, 8.945), (0.29, 8.975), (0.276, 8.98), (0.262, 9.02),
             (0.2, 9.05), (0.12, 9.06)], GALV, 16, c=(0, 0.42), caps=(True, True))
    for a in (0.0, math.pi):                                             # lifting lugs, the rim's clamp lug
        c = math.cos(a)
        cbox(P, (0.27 * c - 0.012, 8.86, 0.4), (0.27 * c + 0.012 + 0.018 * c, 8.92, 0.44), GALV, r=0.003, bottom=True)
    cbox(P, (-0.02, 8.93, 0.69), (0.02, 8.99, 0.708), GALV, r=0.003, bottom=True)
    bolt(P, (0, 8.96, 0.708), (0, 0, 1), 0.007, GALV, h=0.004)
    tint(P, s0, GREY)
    s0 = len(P.faces)
    cbox(P, (-0.05, 8.48, 0.694), (0.05, 8.56, 0.703), GALV, r=0.002)                # the blank rating plate
    tint(P, s0, DULL)
    cbox(P, (-0.055, 8.3, 0.095), (0.055, 9.0, 0.142), GALV, r=0.004, bottom=True)   # hanger channel and its lugs
    for y in (8.4, 8.88):
        cbox(P, (-0.07, y, 0.1), (0.07, y + 0.05, 0.16), GALV, r=0.004, bottom=True)
        bolt(P, (0, y + 0.025, -pole_r(y) * 1.03), (0, 0, -1), 0.014, GALV, h=0.01)
    s0 = len(P.faces)
    for x in (-0.1, 0.1):                                                # primary bushings on the lid
        P.lathe([(0.03, 9.055), (0.048, 9.08), (0.03, 9.095), (0.044, 9.12), (0.026, 9.135), (0.013, 9.165),
                 (0.013, 9.2)], 'Street Concrete', 8, c=(x, 0.42), caps=(False, True))
    for z in (0.3, 0.42, 0.54):                                          # secondary bushings on +X
        turned(P, [(0.022, 0.0), (0.022, 0.02), (0.03, 0.026), (0.02, 0.034), (0.02, 0.05), (0.01, 0.06)],
               (0.272, 8.84, z), (1, 0, 0), 'Street Concrete', 6)
    tint(P, s0, (0.2, 0.19, 0.18))
    # fuse cutout and arrester on brackets under the arm's +Z face
    cbox(P, (-0.64, 9.98, 0.045), (-0.6, 10.24, 0.062), GALV, r=0.003, bottom=True)
    beam(P, (-0.62, 10.04, 0.06), (-0.62, 9.98, 0.1), 0.03, 0.008, GALV, up=(1, 0, 0))
    s0 = len(P.faces)
    turned(P, [(0.02, 0.0), (0.035, 0.02), (0.024, 0.04), (0.035, 0.1), (0.023, 0.12), (0.034, 0.18), (0.022, 0.2),
               (0.02, 0.24)], (-0.62, 9.76, 0.13), (0, 1, -0.2), 'Street Concrete', 8,
           caps=(True, True))
    cbox(P, (-0.6, 10.0, 0.06), (-0.44, 10.24, 0.077), GALV, r=0.003, bottom=True)
    P.lathe([(0.03, 9.9), (0.045, 9.92), (0.03, 9.96), (0.045, 10.0), (0.03, 10.04), (0.045, 10.08), (0.02, 10.11)], 'Street Plastic', 8, c=(-0.46, 0.12), caps=(True, True))
    tint(P, s0, (0.2, 0.19, 0.18))
    s0 = len(P.faces)
    P.tube((-0.62, 9.79, 0.19), (-0.62, 10.08, 0.13), 0.016, 'Street Plastic', n=8, caps=(True, True))   # fuse tube
    tint(P, s0, (0.16, 0.07, 0.03))
    for y, z in ((9.77, 0.165), (10.1, 0.125)):                          # its contacts
        cbox(P, (-0.64, y - 0.015, z - 0.035), (-0.6, y + 0.015, z + 0.035), GALV, r=0.003, bottom=True)
    s0 = len(P.faces)
    for pts in ([(-0.95, 10.41, 0.02), (-0.86, 10.43, 0.07), (-0.72, 10.3, 0.12), (-0.63, 10.13, 0.13)],
                [(-0.63, 9.76, 0.18), (-0.55, 9.6, 0.3), (-0.3, 9.4, 0.4), (-0.1, 9.21, 0.42)],
                [(-0.46, 9.9, 0.12), (-0.4, 9.6, 0.2), (-0.2, 9.35, 0.25), (0.0, 9.07, 0.2)]):
        P.sweep(spline(pts, 2), 0.006, 'Street Plastic', n=5, caps=(False, False))
    tint(P, s0, CABLE)


def utility_pole_near(P, tx):
    """The wood pole, near: an out-of-round shaft with drying checks, preservative-dark at the foot, a bevelled top;
    the crossarm on V-braces bolted through the pole, pin insulators; step bolts from 2.7 m, two blank tags, the ground
    wire in its guard, a telecom riser and its cable up to the strand clamp at 7.6 m."""
    n = 14
    ys = [0.0, 0.25, 0.6, 1.2, 1.9, 2.6, 3.4, 4.3, 5.2, 6.1, 7.0, 7.8, 8.6, 9.4, 10.0, 10.6, 10.97]
    s0 = len(P.faces)
    P.loft([log_ring(y, n) for y in ys] + [log_ring(11.0, n, 0.78)], TIMBER, caps=(False, True), smooth=60)
    P.shade(s0, pole_tone, down=False)
    s0 = len(P.faces)
    slat(P, -1.22, 1.22, (0.0, 10.2), 0.09, 0.11, TIMBER, axis='x', r=0.006, e=0.006)           # crossarm
    tint(P, s0, ARM_WOOD)
    for f in (-1, 1):                                                    # V-braces, one bolt through the pole
        zf = f * (pole_r(9.55) * 1.035 + 0.0035)
        for s in (-1, 1):
            beam(P, (0.62 * s, 10.185, f * 0.0485), (0.0, 9.55, zf), 0.038, 0.007, GALV, up=(0, 0, f), r=0.002)
            bolt(P, (0.62 * s, 10.185, f * 0.052), (0, 0, f), 0.009, GALV, h=0.007)
        bolt(P, (0.0, 9.55, zf + f * 0.0035), (0, 0, f), 0.011, GALV, h=0.008)
    for x in (-0.95, 0.95):
        pin_insulator(P, x)
    middle_wire(P)
    for i in range(9):                                                   # step bolts, alternate sides
        y, a = 2.7 + 0.6 * i, (0.35 if i % 2 else math.pi - 0.35)
        d = (math.cos(a), 0.0, math.sin(a))
        p0 = tuple(c * pole_r(y) * 0.95 for c in d)
        p0 = (p0[0], y, p0[2])
        p1 = (d[0] * (pole_r(y) + 0.12), y, d[2] * (pole_r(y) + 0.12))
        P.tube(p0, p1, 0.008, GALV, n=5, caps=(False, False))
        P.tube((p1[0] - d[0] * 0.006, y - 0.004, p1[2] - d[2] * 0.006), (p1[0], y + 0.035, p1[2]), 0.008, GALV, n=5)
    s0 = len(P.faces)                                                    # two blank tags on the -Z face
    for y in (1.72, 1.84):
        r = pole_r(y)
        cbox(P, (-0.035, y - 0.025, -r - 0.004), (0.035, y + 0.025, -r + 0.006), GALV, r=0.002)
        for x in (-0.025, 0.025):
            screw(P, (x, y, -r - 0.004), (0, 0, -1), 0.004, GALV)
    tint(P, s0, DULL)
    aw = 1.2                                                             # the ground wire's guard, then the wire
    nw, tw = (math.cos(aw), math.sin(aw)), (-math.sin(aw), math.cos(aw))
    s0 = len(P.faces)
    guard = lambda y: [(nw[0] * pole_r(y) + 0.016 * (math.cos(t) * nw[0] + math.sin(t) * tw[0]), y,
                        nw[1] * pole_r(y) + 0.016 * (math.cos(t) * nw[1] + math.sin(t) * tw[1]))
                       for t in (math.radians(v) for v in (-100, -60, -30, 0, 30, 60, 100))]
    P.loft([guard(0.0), guard(2.6)], PLASTIC, caps=(False, True), smooth=70)
    tint(P, s0, (0.3, 0.29, 0.26))
    s0 = len(P.faces)
    top = 8.2 if tx else 10.13
    P.sweep([(nw[0] * (pole_r(y) + 0.005), y, nw[1] * (pole_r(y) + 0.005)) for y in (2.55, 4.5, 6.5, top)], 0.005,
            GALV, n=4, caps=(False, True))
    tint(P, s0, COPPER)
    ar = -0.5                                                            # the telecom riser and its cable
    nr = (math.cos(ar), math.sin(ar))
    c = lambda y, o: (nr[0] * (pole_r(y) + o), y, nr[1] * (pole_r(y) + o))
    cx, cz = nr[0] * (pole_r(1.4) + 0.034), nr[1] * (pole_r(1.4) + 0.034)
    s0 = len(P.faces)
    P.tube((cx, 0.0, cz), (cx, 2.8, cz), 0.032, PLASTIC, n=10, caps=(False, False))
    P.sweep([(cx, 2.8, cz), (cx, 2.88, cz), (cx * 1.25, 2.95, cz * 1.25)], 0.032, PLASTIC, n=10, caps=(False, True))
    tint(P, s0, (0.2, 0.2, 0.19))
    for y in (0.5, 1.5, 2.5):
        P.lathe([(0.035, y - 0.012), (0.035, y + 0.012)], GALV, 10, c=(cx, cz), caps=(False, False))
    s0 = len(P.faces)
    P.sweep(spline([c(2.9, 0.03), c(4.5, 0.012), c(6.2, 0.012), c(7.25, 0.014), (0.22, 7.5, 0.0), (0.32, 7.6, 0.0)],
                   2), 0.011, PLASTIC, n=5, caps=(False, False))
    tint(P, s0, CABLE)
    r = pole_r(7.6)                                                      # strand clamp on a through bolt
    P.tube((-r - 0.01, 7.6, 0), (0.3, 7.6, 0), 0.009, GALV, n=6, caps=(False, False))
    bolt(P, (-r * 1.03, 7.6, 0), (-1, 0, 0), 0.015, GALV, h=0.011)
    bolt(P, (r * 1.03, 7.6, 0), (1, 0, 0), 0.015, GALV, h=0.011)
    cbox(P, (0.27, 7.572, -0.024), (0.34, 7.628, 0.024), GALV, r=0.006, bottom=True)
    if tx:
        transformer_near(P)


def utility_pole(P, tx):
    if P.near:
        return utility_pole_near(P, tx)
    n = seg(P, 10)
    s0 = len(P.faces)
    P.lathe([(pole_r(0.0), 0.0), (pole_r(2.7), 2.7), (pole_r(11.0), 11.0)] if P.far else shaft(pole_r, 0.0, 11.0, step=2.75),
            TIMBER, n)
    P.shade(s0, pole_tone, down=False)
    s0 = len(P.faces)
    P.box((-1.22, 10.145, -0.045), (1.22, 10.255, 0.045), TIMBER, caps=(True, True))        # crossarm
    tint(P, s0, ARM_WOOD)
    if P.far:                                      # the V-braces as one card each, seen from both faces, the pin
        for s in (-1, 1):                          # insulators
            card(P, [(0.0, 9.53, -0.06), (0.0, 9.57, -0.06), (0.62 * s, 10.205, -0.06), (0.62 * s, 10.165, -0.06)][::s], GALV)
        s0 = len(P.faces)
        for x in (-0.95, 0.95):
            P.lathe([(0.055, 10.255), (0.03, 10.425)], 'Street Concrete', 3, c=(x, 0))
        tint(P, s0, PORCELAIN)
    else:
        for s in (-1, 1):                          # braces: foot on the pole, top under the arm
            obox(P, (0.36 * s, 9.88, 0.06), (0.04, 0.78, 0.012), GALV, rz=-s * 0.75)
            obox(P, (0.36 * s, 9.88, -0.06), (0.04, 0.78, 0.012), GALV, rz=-s * 0.75)
        s0 = len(P.faces)
        for x in (-0.95, 0.95):
            P.lathe([(0.05, 10.255), (0.06, 10.31), (0.04, 10.35), (0.055, 10.38), (0.02, 10.425)], 'Street Concrete',
                    6, c=(x, 0))
        tint(P, s0, PORCELAIN)
        middle_wire(P)
        P.box((0.04, 7.57, -0.03), (0.32, 7.63, 0.03), GALV, caps=(True, True))                       # comms bracket
    nr = (math.cos(-0.5), math.sin(-0.5))                                  # the telecom riser (and its cable)
    cx, cz = nr[0] * (pole_r(1.4) + 0.034), nr[1] * (pole_r(1.4) + 0.034)
    s0 = len(P.faces)
    P.tube((cx, 0.0, cz), (cx, 2.9, cz), 0.032, PLASTIC, n=3 if P.far else 6, caps=(False, True))
    tint(P, s0, (0.2, 0.2, 0.19))
    s0 = len(P.faces)                              # the ground wire (it is most of what the near level's Galv shows
    aw = 1.2                                       # from the side: without it the braces would be matched darker)
    P.sweep([(math.cos(aw) * (pole_r(y) + 0.005), y, math.sin(aw) * (pole_r(y) + 0.005))
             for y in (2.55,) + ((6.5,) if P.far else (4.5, 6.5)) + (8.2 if tx else 10.13,)], 0.005, GALV, n=3,
            caps=(False, False))
    tint(P, s0, COPPER)
    if not P.far:
        c = lambda y, o: (nr[0] * (pole_r(y) + o), y, nr[1] * (pole_r(y) + o))
        s0 = len(P.faces)
        P.sweep([c(2.9, 0.03), c(4.5, 0.012), c(6.2, 0.012), c(7.25, 0.014), (0.22, 7.5, 0.0), (0.32, 7.6, 0.0)], 0.011,
                PLASTIC, n=3, caps=(False, False))
        tint(P, s0, CABLE)
    if tx:
        k = 4 if P.far else seg(P, 10)
        s0 = len(P.faces)
        P.lathe([(0.28, 8.175), (0.28, 9.025), (0.24, 9.06)], GALV, k, c=(0, 0.42), caps=(True, True))
        tint(P, s0, GREY)
        if not P.far:
            P.box((-0.05, 8.5, 0.08), (0.05, 9.0, 0.16), GALV, caps=(True, True))
        if not P.far:
            for x in (-0.1, 0.1):                  # bushings
                P.lathe([(0.03, 9.06), (0.03, 9.2)], 'Street Concrete', 6, c=(x, 0.42))


@piece('utilityPole', 'utility', (450, 80), 3000, 'utilityPole', place='verge or sidewalk back; crossarm along X '
       '(across the line); wires: FURNITURE_META.utilityPole')
def utility_pole_plain(P):
    utility_pole(P, False)


@piece('utilityPoleTx', 'utility', (560, 100), 4600, 'utilityPoleTx', place='as utilityPole; transformer on +Z')
def utility_pole_tx(P):
    utility_pole(P, True)
