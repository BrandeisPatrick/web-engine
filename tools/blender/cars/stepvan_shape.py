"""stepvan_shape: the walk-in step van's numbers and the geometry they make (no Blender calls: stepvan.py builds the
mesh from them, stepvan_detail.py places parts from them).

Blender frame: x to the van's right, y forward, z up; the origin on the ground at mid-wheelbase.

The body is one rounded extrusion: a side profile (PROFILE: nose, snub bonnet, windscreen, roof, tail, open at the
bottom) swept across the width, every edge of it rounded with one radius (EDGE_R), the roof crowned. Each profile
point gives one row of the half shell (`shell_row`): face points from the centre plane out to the rounding, the
rounding's arc down onto the flat side. The flat side fills the profile inside the rounding, its bottom edge
(`side_bottom`) notched by the square wheel arches.
"""
import math

from lib.cut import fillet

NAME = 'stepvan'

# ---------------------------------------------------------------- dimensions (metres)
LENGTH, WIDTH, HEIGHT = 6.60, 2.20, 2.85
WHEELBASE, TRACK, TRACK_R = 3.85, 1.80, 1.72          # TRACK_R: between the centres of the rear dual pairs
TYRE_R, TYRE_W, DUAL = 0.39, 0.225, 0.25               # DUAL: centre spacing of the two rear tyres on a side
CLEARANCE = 0.24
OH_F = 1.00                                             # front axle to the front bumper's face
Y_FA, Y_RA = WHEELBASE / 2, -WHEELBASE / 2
Y_NOSE = Y_FA + OH_F                                    # front bumper face
Y_TAIL = Y_NOSE - LENGTH                                # rear step bumper face

HALF = WIDTH / 2
EDGE_R = 0.11                                           # every body edge's rounding
XH = HALF - EDGE_R                                      # where the flat faces end and the rounding starts
CROWN = 0.03                                            # roof crown at the centre line
SUPPORT = 0.004                                         # support loops either side of the rounding: crisp edges

# side profile (y, z) from the nose's bottom edge, up the front, over the roof, down the tail; corner radii
Y_BODY_F, Y_BODY_R = 2.76, -3.50                        # body faces (bumpers stand out of them)
Z_BODY = 0.50                                           # the body's bottom edge
Z_EAVE = HEIGHT - CROWN                                 # roof height at the side
PROFILE = [((Y_BODY_F, Z_BODY), 0.0),
           ((Y_BODY_F, 1.16), 0.15),                    # top of the flat front panel (convex radii > EDGE_R)
           ((2.47, 1.36), 0.20),                        # snub bonnet meets the windscreen
           ((2.33, Z_EAVE), 0.24),                      # windscreen and header into the roof
           ((Y_BODY_R, Z_EAVE), 0.14),                  # roof into the tail
           ((Y_BODY_R, Z_BODY), 0.0)]
STEP = 0.32                                             # longest profile segment

# square wheel arches: half length, top, corner radius
ARCH_HALF, ARCH_TOP, ARCH_FILLET = 0.53, 0.98, 0.10

# cab and body (y): windscreen line, the cab's back (B-pillar), livery zone
Y_CAB_BACK = 0.48
Z_GLASS_TOP = 2.42


def ws_y(z):
    """y of the windscreen face at height z (between the bonnet's back and the roof)."""
    (y0, z0), (y1, z1) = PROFILE[2][0], PROFILE[3][0]
    return y0 + (z - z0) * (y1 - y0) / (z1 - z0)


# ---------------------------------------------------------------- the profile and the shell
SIDE_F, SIDE_R = Y_BODY_F - EDGE_R, Y_BODY_R + EDGE_R  # the flat side's front and rear edges
LEAN = 0.01                                             # arch sides lean this much: the side stays a y-function


def side_bottom():
    """The flat side's bottom edge [(y, z)] from its rear edge to its front edge, the wheel arches notched in."""
    pts = [(SIDE_R, Z_BODY)]
    for ya in (Y_RA, Y_FA):
        a0, a1 = ya - ARCH_HALF, ya + ARCH_HALF
        pts += fillet([(a0 - LEAN, Z_BODY), (a0, ARCH_TOP), (a1, ARCH_TOP), (a1 + LEAN, Z_BODY)],
                      [0, ARCH_FILLET, ARCH_FILLET, 0], 4)
    return pts + [(SIDE_F, Z_BODY)]


def bottom_z(y):
    pts = side_bottom()
    for (y0, z0), (y1, z1) in zip(pts, pts[1:]):
        if y0 <= y <= y1:
            return z0 + (z1 - z0) * (y - y0) / (y1 - y0) if y1 > y0 else max(z0, z1)
    return Z_BODY


def profile():
    """[(y, z, ny, nz)]: the profile sampled with its outward normal (in the side plane). A point is kept every
    STEP along it, every 12 degrees of turn, and wherever its rounding meets the flat side (y - ny * EDGE_R) at a
    corner of the side's bottom edge, so the side can be built in columns that end on the shell's vertices."""
    pts = fillet([p for p, _ in PROFILE], [r for _, r in PROFILE], 6)
    dense = [pts[0]]
    for p in pts[1:]:
        q = dense[-1]
        n = max(1, math.ceil(math.dist(p, q) / 0.002))
        dense += [(q[0] + (p[0] - q[0]) * k / n, q[1] + (p[1] - q[1]) * k / n) for k in range(1, n + 1)]
    nrm = []
    for i in range(len(dense)):
        a, b = dense[max(0, i - 1)], dense[min(len(dense) - 1, i + 1)]
        ln = math.dist(a, b)
        nrm.append(((b[1] - a[1]) / ln, -(b[0] - a[0]) / ln))
    ring = [y - ny * EDGE_R for (y, _), (ny, _) in zip(dense, nrm)]
    targets = [y for y, _ in side_bottom()[1:-1]]
    keep, run = [0], 0.0
    for i in range(1, len(dense)):
        run += math.dist(dense[i], dense[i - 1])
        j = keep[-1]
        turn = math.degrees(math.acos(max(-1.0, min(1.0, nrm[i][0] * nrm[j][0] + nrm[i][1] * nrm[j][1]))))
        cross = ring[i] != ring[i - 1] and any((ring[i - 1] - t) * (ring[i] - t) <= 0 for t in targets)
        if run >= STEP or turn > 12 or cross or i == len(dense) - 1:
            keep.append(i)
            run = 0.0
    return [(*dense[i], *nrm[i]) for i in keep]


ARC = 8
FACE_X = (0.0, 0.3, 0.6, 0.85)


def shell_row(y, z, ny, nz):
    """One row of the right half shell at a profile point: centre plane -> face -> rounding -> flat side."""
    roof = min(1.0, max(0.0, (nz - 0.7) / 0.28))
    row = []
    for x in [k * XH for k in FACE_X] + [XH - SUPPORT, XH]:
        row.append((x, y, z + CROWN * (1 - (x / XH) ** 2) * roof))
    for k in range(1, ARC + 1):
        t = math.pi / 2 * k / ARC
        d = EDGE_R * (1 - math.cos(t))
        row.append((XH + EDGE_R * math.sin(t), y - ny * d, z - nz * d))
    return row
