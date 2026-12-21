"""van_shape: the high-roof panel van's numbers. Dimensions, profile tables and the functions that turn them into
cross-sections (no Blender calls: van.py lofts them, van_detail.py places parts from them).

Blender frame: x to the van's right, y forward, z up; the origin on the ground at mid-wheelbase.
Each section is ROWS points (x, z) from the bottom edge up to the roof centre:
  0 bottom edge, 1 sill, 2 bumper top (at the tail), 3 lower side, 4-5 below the waist, 6 waist crease (the widest
  row), 7 the step in above it, 8 belt (bonnet edge at the front), 9-10 upper side (leaning in), 11 roof rail,
  12 roof corner, 13 roof edge, 14-15 roof, 16 centre.
The body is the greenhouse over the deck, as on the saloon: the deck is the bonnet and the belt (DECK_E, DECK_C),
the "tent" the windscreen, the cab and cargo walls above the belt and the domed roof (TENT_C, TENT_RO, X_RO).
"""
import math

from lib.loft import Curve, lerp, smoothstep

NAME = 'van'

# ---------------------------------------------------------------- the family
# Every variant shares the nose and the cab (tables relative to the front axle); length, wheelbase and roof
# height set the rest. `header`: how far below the roof the windscreen's header starts (the high roof's cap);
# `windows`: a row of side windows and rear-door windows (a passenger shuttle).
VARIANTS = {
    'cargo-high': dict(length=5.93, height=2.62, wheelbase=3.66, header=0.44, windows=False),
    'cargo-low': dict(length=5.34, height=2.05, wheelbase=3.30, header=0.20, windows=False),
    'shuttle': dict(length=5.93, height=2.62, wheelbase=3.66, header=0.44, windows=True),
}
WIDTH, TRACK = 2.02, 1.72
OH_F = 1.00
CLEARANCE = 0.18
TYRE_R, TYRE_W = 0.356, 0.225
ARCH_R, ARCH_LEG = 0.425, 0.05                         # arch opening radius about the wheel centre; foot run-out
FLARE, FLARE_W = 0.008, 0.08                           # arch lip
BELT_IN = 0.040                     # the belt row inboard of the crease
DOME = 0.020                        # bonnet crown between the ridges
TUCK = 0.045                        # bottom edge tucked under
VALLEY = 0.015                      # fillet where the windscreen meets the bonnet
BOW = 0.006                         # upper side wall curvature
WS_SLOPE = 1.42                     # windscreen and A-pillar: rise per metre run (about 55 degrees)
# nose: rows 0..7 keep their height and reach this far beyond the loft's end; rows 9.. land on the bonnet centreline
NOSE_REACH = [0.270, 0.285, 0.285, 0.265, 0.245, 0.235, 0.225, 0.210]
NOSE_TOP = [0.190, 0.170, 0.150, 0.130, 0.115, 0.100, 0.085, 0.070, 0.055]
# tail: rows 0..10 keep their height, the doors' face well ahead of the bumper (a step bumper: towards the tail
# row 3 comes down to STEP_Z above the bumper's top edge and is the back of the step's tread); rows 12.. round
# over onto the rear face: (depth below the roof at the centre plane, reach)
TAIL_REACH = [0.148, 0.152, 0.152, 0.072, 0.070, 0.070, 0.070, 0.070, 0.070, 0.070, 0.070]
TAIL_TOP = [(0.17, 0.070), (0.13, 0.067), (0.11, 0.063), (0.09, 0.059), (0.08, 0.055), (0.07, 0.051)]
STEP_Z = 0.022
SUPER_F, SUPER_R = 2.6, 9.0         # superellipse exponents of the nose / tail corners (2 = round, high = square)
END_STEPS = 6
END_EASE = 1.4
STATION_STEP = 0.46
DENSE_STEP = 0.15


def _line(pts, z_end):
    """Points of a rising line (y falling, z rising) up to z_end, then the point where its last slope reaches it."""
    keep = [p for p in pts if p[1] < z_end - 0.05]
    y, z = keep[-1]
    return keep, y - (z_end - z) / WS_SLOPE


def configure(variant='cargo-high'):
    """Set the module's tables for one variant (call before anything else)."""
    v = VARIANTS[variant]
    g = globals()
    L, H, WB = v['length'], v['height'], v['wheelbase']
    fa, ra = WB / 2, -WB / 2
    tail = ra - (L - WB - OH_F)
    yr = tail + TAIL_REACH[1]                               # the loft's rear end
    f = lambda pts: [(fa + d, val) for d, val in pts]   # noqa: E731  (front tables: y relative to the front axle)
    # windscreen centreline and A-pillar up to the header, then the header's curve into the roof
    hd = v['header']
    ws, d_h = _line([(0.77, 0.30), (0.47, 0.72), (0.05, 1.30), (-0.28, 1.77)], H - hd)
    k = hd / 0.44
    tent_c = ws + [(d_h - k * dy, H - hd * dz) for dy, dz in ((0, 1), (0.20, 0.455), (0.40, 0.18), (0.65, 0.045),
                                                               (0.95, 0))]
    rail, rd = H - 0.14, hd - 0.04
    ap, d_r = _line([(0.77, 0.20), (0.47, 0.60), (-0.01, 1.24), (-0.31, 1.66)], rail - rd)
    k = rd / 0.40
    tent_ro = ap + [(d_r - k * dy, rail - rd * dz) for dy, dz in ((0, 1), (0.20, 0.40), (0.40, 0.125), (0.67, 0))]
    g.update(
        VARIANT=variant, WINDOWS=v['windows'], LENGTH=L, HEIGHT=H, WHEELBASE=WB, OH_R=L - WB - OH_F,
        Y_FA=fa, Y_RA=ra, Y_NOSE=fa + OH_F, Y_TAIL=tail, Y_F_END=fa + 0.72, Y_R_END=yr,
        Y_B=fa - 1.41,                                      # B-pillar: where the cab ends
        SLIDE_DOOR=(fa - 1.47, fa - 2.81),                  # the sliding door's opening (right side), for the detailer
        Z_RAIL=rail,
        W_HALF=Curve(f([(0.72, 0.955), (0.52, 0.987), (0.27, 1.001), (0.0, 1.005)]) + [(yr + 0.25, 1.005), (yr, 1.001)]),
        Z_SILL=Curve(f([(0.72, 0.300), (0.42, 0.310), (-0.43, 0.365)]) + [(ra + 0.43, 0.375), (ra - 0.47, 0.400), (yr, 0.400)]),
        Z_CREASE=Curve(f([(0.72, 0.965), (0.42, 1.045), (0.07, 1.150), (-0.43, 1.180), (-1.23, 1.190)]) + [(yr, 1.195)]),
        DECK_E=Curve(f([(0.72, 1.020), (0.42, 1.100), (0.07, 1.200), (-0.43, 1.235), (-1.23, 1.240)]) + [(yr, 1.245)]),
        # bonnet centreline (beyond the loft's end: the bonnet's leading edge)
        DECK_C=Curve(f([(0.93, 1.000), (0.87, 1.040), (0.79, 1.065), (0.72, 1.080), (0.37, 1.230), (0.02, 1.360),
                        (-0.23, 1.400), (-0.63, 1.420)]) + [(yr, 1.420)]),
        TENT_C=Curve(f(tent_c) + [(yr, H)]),
        TENT_RO=Curve(f(tent_ro) + [(yr, rail)]),
        # plan x of the rail (the sides lean in above the waist); ahead of the windscreen it spreads the bonnet rows
        X_RO=Curve(f([(0.72, 0.64), (0.37, 0.76), (0.02, 0.87), (-0.33, 0.885), (-0.83, 0.905), (-1.23, 0.915)])
                   + [(yr, 0.912)]),
        RAIL_RISE=Curve(f([(-0.03, 0.040), (-0.63, 0.050), (-1.03, 0.075), (-1.43, 0.080)])),
        RAIL_IN=Curve(f([(-0.03, 0.050), (-0.63, 0.070), (-1.03, 0.100), (-1.43, 0.110)])),
        DENSE=((fa - 0.38, fa + 0.27), (fa + d_h - 0.56, fa + d_h + 0.04)),   # windscreen base, header
    )


ROWS = 17
R_BUMPER, R_CREASE, R_STEP, R_BELT, R_RAIL, R_CROWN, R_RI, R_TOP = 2, 6, 7, 8, 11, 12, 13, 16


# ---------------------------------------------------------------- doors and bays (what van.py cuts, van_detail.py dresses)
Z_BUMPER, Z_BUMPER_R = 0.62, 0.665      # top of the black bumpers: front; rear (just above the step's tread)
X_REAR_DOOR = 0.850                     # outer edge of the twin rear doors
TRACK_H = 0.036                         # the sliding door's track: height of the slot under the waist crease


def z_header():
    """Top of the windscreen glass and of the door glass."""
    return HEIGHT - VARIANTS[VARIANT]['header'] - 0.06


def door_y():
    """The cab door's trailing edge: the Livery zone starts behind it."""
    return Y_B - 0.02


def door_z():
    """Bottom edge of the side doors, top edge of the sliding door and of the rear doors."""
    return Z_SILL(Y_FA - 0.5) + 0.075, z_header() + 0.05, HEIGHT - 0.20


def slide_door():
    """The sliding door (kerb side only), front and rear edge; it stops clear of the rear arch."""
    return SLIDE_DOOR[0], max(SLIDE_DOOR[1], Y_RA + ARCH_R + ARCH_LEG + 0.10)


def bays():
    """The side bays behind the cab, front to rear, as (front, rear): the first inside the sliding door. The
    shuttle has a window in each, the cargo vans a shallow pressing; (bottom, top) is bay_z()."""
    yf, yr = slide_door()
    out = [(yf - 0.09, yr + 0.09)]
    y0, y1, gap = yr - 0.09, Y_R_END + 0.20, 0.10
    n = max(1, round((y0 - y1) / 0.85))
    span = (y0 - y1 - gap * (n - 1)) / n
    return out + [(y0 - k * (span + gap), y0 - k * (span + gap) - span) for k in range(n)]


def bay_z():
    """Bottom and top of the bays: the shuttle's windows reach the header, a cargo van's pressings stop short."""
    zb = DECK_E(0.0) + 0.08
    return zb, (z_header() - 0.03 if WINDOWS else min(z_header() - 0.05, zb + 0.60))


def handle_z(y):
    """Height of the side door handles: on the flat of the lower panel under the waist crease."""
    return Z_CREASE(y) - 0.125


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
    """Rows 0..7: (height, inset from the half width). A plain, slightly full panel up to the waist crease, then a
    step in to the belt."""
    zs, zc = Z_SILL(y), Z_CREASE(y)
    h = zc - zs
    z3 = lerp(zs + 0.60 * h, zs + 0.28 * h + STEP_Z, smoothstep(Y_R_END + 0.30, Y_R_END, y))
    return [(zs, TUCK), (zs + 0.035, 0.012), (zs + 0.28 * h, 0.004), (z3, 0.002), (zc - 0.060, 0.003), (zc - 0.025, 0.001),
            (zc, 0.0), (zc + 0.016, 0.032)]


def flare(y, z):
    f = 0.0
    for ya in (Y_FA, Y_RA):
        d = max(0.0, math.hypot(y - ya, z - TYRE_R) - ARCH_R)
        f = max(f, FLARE * smoothstep(FLARE_W, 0.0, d))
    return f


def deck_z(x, y):
    """The deck (bonnet; under the walls further back) at plan point (x, y): a low dome falling to the edge."""
    de, dc = DECK_E(y), DECK_C(y)
    xb = W_HALF(y) - BELT_IN
    xc = min(X_RO(y), xb - 0.05)
    if x <= xc:
        return dc - DOME * (x / xc) ** 2
    u = min(1.0, (x - xc) / (xb - xc))
    return (dc - DOME) - (dc - DOME - de) * (1.15 * u - 0.15 * u * u)


def roof_edge_x(y):
    return X_RO(y) - RAIL_IN(y)


def tent_z(x, y):
    """Windscreen, header and roof at plan point (x, y) inboard of the roof edge."""
    tc, tri = TENT_C(y), TENT_RO(y) + RAIL_RISE(y)
    return tc - (tc - tri) * (x / roof_edge_x(y)) ** 2


def over(tent, deck):
    """The tent over the deck, the valley between them filleted a little."""
    return 0.5 * (tent + deck + math.sqrt((tent - deck) ** 2 + VALLEY ** 2))


def valley_y(x):
    """Where the windscreen meets the bonnet, at plan x."""
    lo, hi = 1.2, 2.4
    for _ in range(40):
        mid = (lo + hi) / 2
        if tent_z(x, mid) > deck_z(x, mid):
            lo = mid
        else:
            hi = mid
    return (lo + hi) / 2


def section(y):
    w, zc, de, zs = W_HALF(y), Z_CREASE(y), DECK_E(y), Z_SILL(y)
    zb, arch = bottom(y)
    xb = w - BELT_IN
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
    p.append((xb, de))                                                # belt / bonnet edge
    wall = smoothstep(0.0, 0.05, tro - de)
    for t in (1 / 3, 2 / 3):                                          # upper side wall (or bonnet)
        x = lerp(xb, xro, t) + BOW * wall
        p.append((x, over(lerp(de, tro, t), deck_z(x, y))))
    p.append((xro, over(tro, deck_z(xro, y))))                        # roof rail
    cx, cz = xro - 0.293 * rin, tri - 0.293 * rise                    # roof corner
    p.append((cx, over(cz, deck_z(cx, y))))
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
    n = SUPER_F if front else SUPER_R
    th = a * math.pi / 2
    X = math.cos(th) ** (2 / n) if a < 1 else 0.0
    Y = math.sin(th) ** (2 / n)
    z_top = sec[R_TOP][1]
    out = []
    for i, (x0, z0) in enumerate(sec):
        if front:
            if i < len(NOSE_REACH):
                yy, z = y0 + NOSE_REACH[i] * Y, z0
            else:
                yy = y0 + NOSE_TOP[i - len(NOSE_REACH)] * Y
                z = DECK_C(yy) + (z0 - z_top) * X
        elif i < len(TAIL_REACH):
            yy, z = y0 - TAIL_REACH[i] * Y, z0
        else:
            dz, r = TAIL_TOP[i - len(TAIL_REACH)]
            zc = HEIGHT - dz
            yy, z = y0 - r * Y, zc + (z0 - zc) * X
        out.append((x0 * X, yy, z))
    return out


def stations():
    must = {Y_F_END, Y_R_END, Y_B}
    for ya in (Y_FA, Y_RA):
        for k in range(-3, 4):
            must.add(ya + ARCH_R * math.sin(k * math.pi / 6))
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
        if y - merged[-1] > 0.03:
            merged.append(y)
        elif y in must:
            merged[-1] = y
    return merged
