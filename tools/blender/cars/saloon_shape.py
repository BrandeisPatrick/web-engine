"""saloon_shape: the executive saloon's numbers. Dimensions, profile tables and the functions that turn them
into cross-sections (no Blender calls: saloon.py lofts them, saloon_detail.py places parts from them).

Blender frame: x to the car's right, y forward, z up; the origin on the ground at mid-wheelbase.
Each section is ROWS points (x, z) from the bottom edge up to the roof centre:
  0 bottom edge, 1-2 sill, 3 light-catcher, 4-6 door, 7 undercut, 8 shoulder crease, 9 shoulder, 10 beltline
  (bonnet / boot edge), 11 side glass, 12 top of the side glass (bonnet ridge), 13 pillar crown,
  14 roof edge (edge of the screens), 15-16 roof, 17 centre.
"""
import math

from lib.loft import Curve, lerp, smoothstep

NAME = 'saloon'

# ---------------------------------------------------------------- dimensions (metres)
LENGTH, WIDTH, HEIGHT = 4.71, 1.83, 1.44
WHEELBASE, TRACK = 2.85, 1.58
OH_F, OH_R = 0.78, 1.08
CLEARANCE = 0.14
TYRE_R, TYRE_W = 0.335, 0.235
Y_FA, Y_RA = WHEELBASE / 2, -WHEELBASE / 2             # axles
Y_NOSE, Y_TAIL = Y_FA + OH_F, Y_RA - OH_R
ARCH_R, ARCH_LEG = 0.375, 0.05                         # arch opening radius about the wheel centre; foot run-out
FLARE, FLARE_W = 0.014, 0.085                          # arch lip: how far it stands out, and over what distance

# ---------------------------------------------------------------- profile tables: (y, value)
Y_F_END, Y_R_END = 1.86, -2.27                         # where the loft ends and the nose / tail rings begin
# plan view: half width of the body side (the arch lips add FLARE: the widest point of the car)
W_HALF = Curve([(1.86, 0.868), (1.65, 0.895), (1.425, 0.906), (1.0, 0.901), (0.0, 0.897), (-0.9, 0.901),
                (-1.425, 0.906), (-1.80, 0.901), (-2.05, 0.885), (-2.27, 0.852)])
# side view: shoulder crease, beltline (deck edge), bonnet / boot centre (deck centre), bottom edge
Z_CREASE = Curve([(1.86, 0.760), (1.425, 0.792), (0.0, 0.838), (-1.425, 0.884), (-2.27, 0.908)])
DECK_E = Curve([(1.86, 0.790), (1.425, 0.842), (0.8, 0.905), (0.5, 0.930), (-0.5, 0.972), (-1.5, 1.012),
                (-1.9, 1.028), (-2.27, 1.036)])
# (beyond the loft's ends this is the centreline of the bonnet's leading edge and of the boot lid's lip)
DECK_C = Curve([(2.108, 0.750), (2.07, 0.785), (2.02, 0.808), (1.95, 0.828), (1.86, 0.842), (1.425, 0.905),
                (1.0, 0.938), (0.7, 0.958), (0.0, 0.975), (-1.0, 0.990), (-1.75, 1.045), (-2.1, 1.058),
                (-2.27, 1.062), (-2.40, 1.065), (-2.47, 1.068), (-2.492, 1.054)])
Z_SILL = Curve([(1.86, 0.215), (1.6, 0.200), (1.0, 0.175), (-1.0, 0.175), (-1.6, 0.215), (-2.27, 0.290)])
BUMPER_TOP_R = 0.705                # the rear bumper's top edge on the body side
TUCK = 0.045                                                                        # sill bottom edge tucked under
BELT_IN = Curve([(1.86, 0.095), (0.6, 0.080), (0.3, 0.058), (-1.8, 0.058), (-2.0, 0.075), (-2.27, 0.090)])
DOME = 0.006                        # bonnet / boot crown between the ridges
# greenhouse ("tent"): centreline (windscreen, roof, rear screen) and the roof rail (top of the side glass)
TENT_C = Curve([(2.5, 0.20), (1.30, 0.745), (0.92, 0.945), (0.60, 1.115), (0.30, 1.272), (0.10, 1.372),
                (-0.10, 1.420), (-0.40, 1.4425), (-0.80, 1.434), (-1.25, 1.385), (-1.45, 1.305), (-1.70, 1.170),
                (-1.92, 1.050), (-2.15, 0.925), (-2.6, 0.60)])
TENT_RO = Curve([(2.5, 0.20), (1.20, 0.62), (0.75, 0.86), (0.60, 0.945), (0.30, 1.115), (0.05, 1.250),
                 (-0.15, 1.325), (-0.45, 1.368), (-0.85, 1.366), (-1.25, 1.305), (-1.50, 1.168), (-1.75, 1.013),
                 (-1.95, 0.90), (-2.15, 0.80), (-2.6, 0.60)])
# plan x of that rail; ahead of the cowl the same row is the bonnet ridge, behind the rear screen the boot shoulder
X_RO = Curve([(1.86, 0.40), (1.425, 0.50), (0.95, 0.62), (0.75, 0.72), (0.60, 0.795), (0.30, 0.770),
              (0.05, 0.735), (-0.15, 0.712), (-0.45, 0.698), (-0.85, 0.700), (-1.25, 0.722), (-1.5, 0.790),
              (-1.75, 0.842), (-1.92, 0.80), (-2.27, 0.70)])
# the pillar band between the top of the side glass and the edge of the roof / screens: rise and inboard run
RAIL_RISE = Curve([(0.6, 0.040), (-0.1, 0.035), (-1.2, 0.040), (-1.5, 0.085), (-1.75, 0.100), (-1.95, 0.09)])
RAIL_IN = Curve([(0.6, 0.060), (-0.1, 0.055), (-1.2, 0.060), (-1.5, 0.150), (-1.75, 0.200), (-1.95, 0.19)])
VALLEY = 0.012                      # fillet where the screens meet the bonnet and the boot
GLASS_BOW = 0.010                   # side glass curvature

# nose and tail: per row, the height at which it lands on the centreline and how far it reaches beyond the
# loft's end. Rows from the belt up land on the bonnet / boot centreline (DECK_C gives their height).
NOSE_FACE = [(0.195, 0.316), (0.232, 0.335), (0.310, 0.340), (0.375, 0.343), (0.445, 0.345), (0.530, 0.338),
             (0.620, 0.322), (0.675, 0.306), (0.705, 0.290), (0.728, 0.270)]
NOSE_TOP = [0.248, 0.225, 0.202, 0.180, 0.158, 0.136, 0.112, 0.088]
TAIL_FACE = [(0.290, 0.150), (0.330, 0.185), (0.400, 0.215), (0.470, 0.230), (0.550, 0.235), (0.632, 0.235),
             (0.705, 0.232), (0.740, 0.212), (0.895, 0.197), (0.965, 0.198), (1.025, 0.208)]
TAIL_TOP = [0.222, 0.198, 0.172, 0.146, 0.120, 0.092, 0.064]
SUPER_F, SUPER_R = 2.5, 2.8        # superellipse exponents of the nose / tail corners in plan (2 = round)
END_STEPS = 7
END_EASE = 1.5                      # > 1 puts the end rings closer together towards the centre plane

STATION_STEP = 0.16
DENSE = ((0.55, 1.00), (-2.02, -1.78))   # the cowl and the rear screen base: valleys that need closer stations
DENSE_STEP = 0.09

ROWS = 18
R_SILL, R_CATCH, R_CREASE, R_BELT, R_RO, R_PIL, R_RI, R_TOP = 2, 3, 8, 10, 12, 13, 14, 17


# ---------------------------------------------------------------- the section at a station
def bottom(y):
    """Bottom edge z and how much of an arch this station is (0..1)."""
    zs = Z_SILL(y)
    z, arch = zs, 0.0
    for ya in (Y_FA, Y_RA):
        dy = abs(y - ya)
        if dy <= ARCH_R:
            z = max(z, TYRE_R + math.sqrt(ARCH_R ** 2 - dy ** 2))
            arch = 1.0
        elif dy <= ARCH_R + ARCH_LEG:
            u = (dy - ARCH_R) / ARCH_LEG
            z = max(z, lerp(TYRE_R, zs, u))
            arch = max(arch, 1 - u)
    return z, arch


def side_rows(y):
    """Rows 0..R_CREASE of the body side away from the arches: (height, inset from the half width).
    Between the arches: a sill that stands proud, a light-catcher step above it, the door's fullness, an undercut
    and the shoulder crease. Towards the bumpers the sill and the undercut fade out; the rear bumper keeps a
    level top edge (rows 6 and 7) that runs round the tail as the bumper's shelf."""
    zs, zc = Z_SILL(y), Z_CREASE(y)
    h = zc - zs
    k = smoothstep(1.80, 1.05, abs(y))
    sill = ((0.0, TUCK), (0.022, 0.013), (0.105, 0.006), (0.140, 0.026), (0.24, 0.014), (0.55 * h, 0.002),
            (h - 0.075, 0.009), (h - 0.022, 0.017), (h, 0.004))
    if y > 0:
        bump = ((0.0, 0.030), (0.05 * h, 0.008), (0.16 * h, 0.003), (0.27 * h, 0.002), (0.40 * h, 0.002),
                (0.56 * h, 0.003), (0.80 * h, 0.007), (0.95 * h, 0.011), (h, 0.004))
    else:
        t = BUMPER_TOP_R - zs
        bump = ((0.0, 0.030), (0.035, 0.008), (0.25 * t, 0.003), (0.42 * t, 0.002), (0.62 * t, 0.002),
                (0.82 * t, 0.002), (t, 0.003), (t + 0.035, 0.008), (h, 0.004))
    return [(zs + lerp(b[0], s[0], k), lerp(b[1], s[1], k)) for b, s in zip(bump, sill)]


def flare(y, z):
    """How far the arch lip pushes the skin out at (y, z)."""
    f = 0.0
    for ya in (Y_FA, Y_RA):
        d = max(0.0, math.hypot(y - ya, z - TYRE_R) - ARCH_R)
        f = max(f, FLARE * smoothstep(FLARE_W, 0.0, d))
    return f


def deck_z(x, y):
    """The deck (bonnet, shoulder under the glass, boot) at plan point (x, y): a low dome between the ridges that
    run along X_RO, falling away to the edge outboard of them."""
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
    lo, hi = (0.2, 1.3) if front else (-2.3, -1.4)       # the tent is above the deck at lo (front) / hi (rear)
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
    must = {Y_F_END, Y_R_END}
    for ya in (Y_FA, Y_RA):
        for k in range(-4, 5):
            must.add(ya + ARCH_R * math.sin(k * math.pi / 8))
        must.add(ya + ARCH_R + ARCH_LEG)
        must.add(ya - ARCH_R - ARCH_LEG)
    for lo, hi in DENSE:
        n = round((hi - lo) / DENSE_STEP)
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
