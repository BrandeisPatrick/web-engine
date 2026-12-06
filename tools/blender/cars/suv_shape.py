"""suv_shape: the compact crossover's numbers. Dimensions, profile tables and the functions that turn them into
cross-sections (no Blender calls: suv.py lofts them and places parts from them).

The same scheme as saloon_shape.py and coupe_shape.py (read the saloon's header): a deck (bonnet, beltline, the top
of the tailgate) under a tent (windscreen, roof, rear screen). What makes it a crossover is in the tables: a two-box
body with a short, high, almost level bonnet behind a tall upright nose, a windscreen raked less than a car's, a
long roof that stays high as far as the lip over the tailgate (suv_detail.py's spoiler carries it on past the lip),
a beltline that rises towards the back, a tall body side on a high sill (0.21 m clearance) and squared wheel arches
(a superellipse, not a circle) with room above the tyres.

Blender frame: x to the car's right, y forward, z up; the origin on the ground at mid-wheelbase.
Each section is ROWS points (x, z) from the bottom edge up to the roof centre:
  0 bottom edge, 1-2 sill, 3 light-catcher (top of the sill cladding), 4-6 door, 7 undercut, 8 shoulder crease,
  9 shoulder, 10 beltline (bonnet / deck edge), 11 side glass, 12 top of the side glass (bonnet ridge),
  13 pillar crown, 14 roof edge (edge of the screens), 15-16 roof, 17 centre.
"""
import math

from lib.loft import Curve, lerp, smoothstep

NAME = 'suv'

# ---------------------------------------------------------------- dimensions (metres)
LENGTH, WIDTH, HEIGHT = 4.60, 1.855, 1.685
WHEELBASE, TRACK = 2.69, 1.60
OH_F, OH_R = 0.92, 0.99
CLEARANCE = 0.21
TYRE_R, TYRE_W = 0.36, 0.235
Y_FA, Y_RA = WHEELBASE / 2, -WHEELBASE / 2             # axles
Y_NOSE, Y_TAIL = Y_FA + OH_F, Y_RA - OH_R
# the arch opening: a superellipse about the wheel centre, half length ARCH_W, height ARCH_H above the centre
ARCH_W, ARCH_H, ARCH_N, ARCH_LEG = 0.465, 0.425, 2.6, 0.07
FLARE, FLARE_W = 0.008, 0.10                           # arch lip: how far it stands out, how far it runs out

# ---------------------------------------------------------------- profile tables: (y, value)
Y_F_END, Y_R_END = 1.95, -2.20                         # where the loft ends and the nose / tail rings begin
# plan view: half width of the body side (the arch lips add FLARE)
W_HALF = Curve([(1.95, 0.866), (1.70, 0.900), (1.345, 0.9155), (0.8, 0.9165), (0.0, 0.9155), (-0.8, 0.9165),
                (-1.345, 0.9165), (-1.80, 0.908), (-2.20, 0.887)])
# side view: shoulder crease, beltline (deck edge), deck centre, bottom edge
Z_CREASE = Curve([(1.95, 0.935), (1.30, 0.958), (0.5, 0.975), (-0.5, 0.992), (-1.30, 1.012), (-2.20, 1.020)])
DECK_E = Curve([(1.95, 1.043), (1.60, 1.060), (1.20, 1.080), (0.9, 1.096), (0.5, 1.108), (-0.5, 1.124),
                (-1.2, 1.138), (-1.8, 1.148), (-2.20, 1.144)])
# (beyond the loft's ends this is the centreline of the bonnet's leading edge and of the tailgate's top)
DECK_C = Curve([(2.262, 0.990), (2.246, 1.022), (2.226, 1.046), (2.202, 1.062), (2.174, 1.071), (2.12, 1.078),
                (2.05, 1.082), (1.95, 1.086), (1.60, 1.100), (1.20, 1.116), (0.9, 1.128), (0.5, 1.136), (0.0, 1.140),
                (-1.5, 1.152), (-2.1, 1.158), (-2.20, 1.154), (-2.24, 1.148), (-2.268, 1.132), (-2.285, 1.108),
                (-2.296, 1.076)])
Z_SILL = Curve([(1.95, 0.340), (1.75, 0.300), (1.50, 0.262), (1.0, 0.235), (-1.0, 0.235), (-1.60, 0.270),
                (-2.20, 0.360)])
BUMPER_TOP_R = 0.640                # the rear bumper's top edge on the body side
TUCK = 0.040                                                                        # sill bottom edge tucked under
BELT_IN = Curve([(1.95, 0.062), (1.2, 0.068), (0.6, 0.084), (-0.7, 0.086), (-1.6, 0.090), (-2.20, 0.092)])
DOME = 0.010                        # bonnet crown between the ridges
# greenhouse ("tent"): centreline (windscreen, roof, rear screen) and the roof rail (top of the side glass).
# The kink at Y_LIP is the spoiler lip; behind it the rear screen drops steeply to the tailgate.
TENT_C = Curve([(2.6, 0.30), (1.20, 0.925), (1.00, 1.080), (0.80, 1.212), (0.55, 1.372), (0.35, 1.495),
                (0.18, 1.585), (0.05, 1.635), (-0.20, 1.671), (-0.60, 1.688), (-1.10, 1.683), (-1.60, 1.668),
                (-1.85, 1.658), (-1.95, 1.654), (-1.985, 1.650), (-2.01, 1.600), (-2.06, 1.485), (-2.14, 1.295), (-2.20, 1.145),
                (-2.5, 0.50)])
TENT_RO = Curve([(2.6, 0.25), (1.10, 0.965), (0.85, 1.135), (0.55, 1.315), (0.30, 1.460), (0.10, 1.545),
                 (-0.10, 1.573), (-0.60, 1.583), (-1.20, 1.578), (-1.60, 1.570), (-1.85, 1.562), (-1.985, 1.554),
                 (-2.01, 1.510), (-2.06, 1.400), (-2.14, 1.225), (-2.20, 1.090), (-2.5, 0.60)])
# plan x of that rail; ahead of the cowl the same row is the bonnet ridge, behind the tailgate the deck shoulder
X_RO = Curve([(1.95, 0.600), (1.40, 0.655), (1.00, 0.690), (0.70, 0.705), (0.30, 0.712), (-0.6, 0.712),
              (-1.5, 0.708), (-1.95, 0.700), (-2.20, 0.690)])
# the pillar band between the top of the side glass and the edge of the roof / screens: rise and inboard run
RAIL_RISE = Curve([(0.6, 0.040), (0.0, 0.045), (-1.6, 0.045), (-2.0, 0.045)])
RAIL_IN = Curve([(0.6, 0.050), (0.0, 0.055), (-1.6, 0.056), (-2.0, 0.056)])
VALLEY = 0.012                      # fillet where the screens meet the bonnet and the tailgate
GLASS_BOW = 0.012                   # side glass curvature

# nose and tail: per row, the height at which it lands on the centreline and how far it reaches beyond the
# loft's end. Rows from the belt up land on the bonnet / tailgate centreline (DECK_C gives their height).
# The nose is upright: the face reaches almost as far at the chin as at the bonnet's leading edge.
NOSE_FACE = [(0.330, 0.244), (0.362, 0.274), (0.425, 0.300), (0.510, 0.311), (0.600, 0.315), (0.700, 0.316),
             (0.815, 0.315), (0.905, 0.313), (0.965, 0.310), (1.018, 0.298)]
NOSE_TOP = [0.276, 0.252, 0.224, 0.196, 0.168, 0.140, 0.112, 0.084]
# the tail leans forward above the bumper: the tailgate's top is a short shelf under the rear screen
TAIL_FACE = [(0.370, 0.100), (0.400, 0.118), (0.460, 0.128), (0.550, 0.133), (0.640, 0.135), (0.730, 0.135),
             (0.820, 0.134), (0.910, 0.128), (0.990, 0.118), (1.045, 0.107)]
TAIL_TOP = [0.096, 0.084, 0.070, 0.058, 0.046, 0.034, 0.022, 0.010]
SUPER_F, SUPER_R = 3.5, 3.4        # superellipse exponents of the nose / tail corners in plan (2 = round)
END_STEPS = 5
END_EASE = 1.5                      # > 1 puts the end rings closer together towards the centre plane

STATION_STEP = 0.34
DENSE = ((0.75, 1.15, 0.13), (-2.20, -1.84, 0.045))   # (from, to, step): the cowl, and the lip over the tailgate
Y_LIP = -1.985                                         # the spoiler lip's station (creased)

ROWS = 18
R_SILL, R_CATCH, R_CREASE, R_BELT, R_RO, R_PIL, R_RI, R_TOP = 2, 3, 8, 10, 12, 13, 14, 17


# ---------------------------------------------------------------- the squared arch
def arch_z(dy, grow=0.0):
    """Height of the arch opening (grown by `grow` all round) at distance dy from the axle; None outside it."""
    w, h = ARCH_W + grow, ARCH_H + grow
    if abs(dy) >= w:
        return None
    return TYRE_R + h * (1 - (abs(dy) / w) ** ARCH_N) ** (1 / ARCH_N)


def arch_points(ya, grow, n=16):
    """The arch outline grown by `grow`, front foot to rear foot (side view (y, z), from +y to -y)."""
    w, h = ARCH_W + grow, ARCH_H + grow
    out = []
    for k in range(n + 1):
        phi = math.pi / 2 - math.pi * k / n
        s, c = math.sin(phi), math.cos(phi)
        out.append((ya + w * math.copysign(abs(s) ** (2 / ARCH_N), s), TYRE_R + h * abs(c) ** (2 / ARCH_N)))
    return out


# ---------------------------------------------------------------- the section at a station
def bottom(y):
    """Bottom edge z and how much of an arch this station is (0..1)."""
    zs = Z_SILL(y)
    z, arch = zs, 0.0
    for ya in (Y_FA, Y_RA):
        dy = abs(y - ya)
        za = arch_z(dy)
        if za is not None:
            z = max(z, za)
            arch = 1.0
        elif dy <= ARCH_W + ARCH_LEG:
            u = (dy - ARCH_W) / ARCH_LEG
            z = max(z, lerp(TYRE_R, zs, u))
            arch = max(arch, 1 - u)
    return z, arch


def side_rows(y):
    """Rows 0..R_CREASE of the body side away from the arches: (height, inset from the half width).
    A tall sill with a step at the cladding's top, a plain full door, an undercut and the shoulder crease; towards
    the bumpers the sill fades out and the rear bumper keeps a level top edge that runs round the tail."""
    zs, zc = Z_SILL(y), Z_CREASE(y)
    h = zc - zs
    k = smoothstep(1.85, 1.10, abs(y))
    sill = ((0.0, TUCK), (0.025, 0.012), (0.130, 0.004), (0.160, 0.020), (0.26, 0.012), (0.55 * h, 0.002),
            (h - 0.085, 0.008), (h - 0.022, 0.030), (h, 0.002))
    if y > 0:
        bump = ((0.0, 0.030), (0.05 * h, 0.008), (0.16 * h, 0.003), (0.27 * h, 0.002), (0.40 * h, 0.002),
                (0.56 * h, 0.003), (0.80 * h, 0.006), (0.95 * h, 0.010), (h, 0.003))
    else:
        t = BUMPER_TOP_R - zs
        bump = ((0.0, 0.030), (0.035, 0.008), (0.25 * t, 0.003), (0.42 * t, 0.002), (0.62 * t, 0.002),
                (0.82 * t, 0.002), (t, 0.003), (t + 0.030, 0.008), (h, 0.003))
    return [(zs + lerp(b[0], s[0], k), lerp(b[1], s[1], k)) for b, s in zip(bump, sill)]


def flare(y, z):
    """How far the arch lip pushes the skin out at (y, z): by the distance outside the squared arch."""
    f = 0.0
    for ya in (Y_FA, Y_RA):
        dy, dz = abs(y - ya) / ARCH_W, max(0.0, z - TYRE_R) / ARCH_H
        rho = (dy ** ARCH_N + dz ** ARCH_N) ** (1 / ARCH_N)
        d = max(0.0, rho - 1) * ARCH_H
        f = max(f, FLARE * smoothstep(FLARE_W, 0.0, d))
    return f


def deck_z(x, y):
    """The deck (bonnet, shoulder under the glass, tailgate top) at plan point (x, y): a dome between the ridges
    that run along X_RO, falling away to the edge outboard of them."""
    de, dc = DECK_E(y), DECK_C(y)
    xb = W_HALF(y) - BELT_IN(y)
    xc = min(X_RO(y), xb - 0.05)
    if x <= xc:
        return dc - DOME * (x / xc) ** 2
    u = min(1.0, (x - xc) / (xb - xc))
    return (dc - DOME) - (dc - DOME - de) * (1.15 * u - 0.15 * u * u)


def roof_edge_x(y):
    return X_RO(y) - RAIL_IN(y)


def tent_z(x, y):
    """The greenhouse (windscreen, roof, rear screen) at plan point (x, y) inboard of the roof edge."""
    tc, tri = TENT_C(y), TENT_RO(y) + RAIL_RISE(y)
    return tc - (tc - tri) * (x / roof_edge_x(y)) ** 2


def valley_y(x, front):
    """Where the windscreen (front) or the rear screen meets the deck, at plan x."""
    lo, hi = (0.4, 1.4) if front else (-2.4, -1.9)       # the tent is above the deck at lo (front) / hi (rear)
    for _ in range(40):
        mid = (lo + hi) / 2
        above = tent_z(x, mid) > deck_z(x, mid)
        if above == front:
            lo = mid
        else:
            hi = mid
    return (lo + hi) / 2


def over(tent, deck):
    """The greenhouse over the deck, the valley between them filleted a little."""
    return 0.5 * (tent + deck + math.sqrt((tent - deck) ** 2 + VALLEY ** 2))


def section(y):
    w, zc, de = W_HALF(y), Z_CREASE(y), DECK_E(y)
    zs = Z_SILL(y)
    zb, arch = bottom(y)
    xb = w - BELT_IN(y)
    tro, tc = TENT_RO(y), TENT_C(y)
    rise, rin = RAIL_RISE(y), RAIL_IN(y)
    tri = tro + rise
    xro = X_RO(y)
    xri = xro - rin
    rows = side_rows(y)
    prof = Curve(rows)
    p = []
    for i, (z, ins) in enumerate(rows):
        if zb > zs + 1e-6:          # over an arch the rows close up between the arch edge and the crease
            z = zb + (z - zs) * (zc - zb) / (zc - zs)
            ins = lerp(ins, prof(z), arch) if i == 0 else prof(z)
        p.append((w - ins + flare(y, z), z))
    p.append((lerp(w - 0.004, xb, 0.38), lerp(zc, de, 0.5)))          # shoulder
    p.append((xb, de))                                                # beltline / bonnet edge
    cab = smoothstep(0.0, 0.05, tro - de)
    x = lerp(xb, xro, 0.5) + GLASS_BOW * cab                          # side glass (or bonnet)
    p.append((x, over(lerp(de, tro, 0.5), deck_z(x, y))))
    p.append((xro, over(tro, deck_z(xro, y))))                        # top of the side glass
    # the pillar band's crown: a curve that leaves the side glass in its plane and arrives in the roof's
    slope = 2 * (tc - tri) / xri
    t = max(0.0, (rise - slope * rin) / (0.94 + 0.34 * slope))
    cx, cz = xro - 0.34 * t, tro + 0.94 * t
    xm, zm = 0.25 * xro + 0.5 * cx + 0.25 * xri, 0.25 * tro + 0.5 * cz + 0.25 * tri
    p.append((xm, over(zm, deck_z(xm, y))))
    p.append((xri, over(tri, deck_z(xri, y))))                        # roof edge
    for k in (1, 2):
        x = xri * (1 - k / 3)
        p.append((x, over(tent_z(x, y), deck_z(x, y))))
    p.append((0.0, over(tc, deck_z(0.0, y))))
    assert len(p) == ROWS
    return p


def end_ring(front, a):
    """The section at the loft's end slid a (0..1) of the way around the nose (front) or tail onto x = 0."""
    y0 = Y_F_END if front else Y_R_END
    sec = section(y0)
    face, top, n = (NOSE_FACE, NOSE_TOP, SUPER_F) if front else (TAIL_FACE, TAIL_TOP, SUPER_R)
    sgn = 1 if front else -1
    th = a * math.pi / 2
    X = math.cos(th) ** (2 / n) if a < 1 else 0.0
    Y = math.sin(th) ** (2 / n)
    z_top = sec[R_TOP][1]
    out = []
    for i, (x0, z0) in enumerate(sec):
        if i < len(face):
            zc, reach = face[i]
            z = zc + (z0 - zc) * X
            yy = y0 + sgn * reach * Y
        else:
            yy = y0 + sgn * top[i - len(face)] * Y
            z = DECK_C(yy) + (z0 - z_top) * X
        out.append((x0 * X, yy, z))
    return out


def stations():
    must = {Y_F_END, Y_R_END, Y_LIP}
    for ya in (Y_FA, Y_RA):
        for k in range(-3, 4):
            s = math.sin(k * math.pi / 6)
            must.add(ya + ARCH_W * math.copysign(abs(s) ** (2 / ARCH_N), s))
        must.add(ya + ARCH_W + ARCH_LEG)
        must.add(ya - ARCH_W - ARCH_LEG)
    for lo, hi, step in DENSE:
        n = round((hi - lo) / step)
        must.update(lo + (hi - lo) * k / n for k in range(n + 1))
    ys = sorted(must)
    out = [ys[0]]
    for y in ys[1:]:
        gap = y - out[-1]
        steps = max(1, math.ceil(gap / STATION_STEP - 0.15))
        out += [out[-1] + gap * k / steps for k in range(1, steps + 1)]
    merged = [out[0]]
    for y in out[1:]:
        if y - merged[-1] > 0.02:
            merged.append(y)
        elif y in must:
            merged[-1] = y
    return merged
