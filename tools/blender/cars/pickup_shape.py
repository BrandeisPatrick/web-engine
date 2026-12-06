"""pickup_shape: the full-size crew-cab pickup's numbers. Dimensions, profile tables and the functions that turn
them into cross-sections (no Blender calls: pickup.py lofts them and places parts from them).

Two lofts share one body side:
  the cab skin   nose, bonnet and the four-door cab: the greenhouse over the deck, as on the saloon and coupe
                 (read saloon_shape.py's header). The nose closes by sliding the end section around a squarish
                 superellipse onto the centre plane (`nose_ring`); the cab's back wall closes the same way but
                 every row keeps its height (`back_ring`), so the back is an upright wall with rounded corners.
  the bed        an open box behind a small gap: the same body side (rows 0..R_BELT of `side_part`) up to the
                 bed rail, then the rail cap, the inner wall and the floor (`bed_section`).
The body side is one function of y for both, so it reads as one surface from the front wing to the tail lamp.

Blender frame: x to the truck's right, y forward, z up; the origin on the ground at mid-wheelbase.
Cab section, ROWS points (x, z) from the bottom edge up to the roof centre:
  0 bottom edge, 1 sill, 2 lower side, 3 mid side, 4 below the crease, 5 shoulder crease, 6 shoulder,
  7 beltline (bonnet edge), 8 side glass, 9 top of the side glass (bonnet ridge ahead of the cab), 10 pillar crown,
  11 roof edge (edge of the windscreen), 12-13 roof, 14 centre.
Bed section, BED_ROWS points: rows 0..7 as above (7 is the rail's outer edge), 8 rail cap, 9 the rail's inner edge,
  10-12 inner wall, 13 floor corner, 14 floor, 15 centre.
"""
import math

from lib.loft import Curve, lerp, smoothstep

NAME = 'pickup'

# ---------------------------------------------------------------- dimensions (metres)
LENGTH, WIDTH, HEIGHT = 5.89, 2.03, 1.96
WHEELBASE, TRACK = 3.69, 1.72
OH_F = 0.95
CLEARANCE = 0.24
TYRE_R, TYRE_W = 0.42, 0.275
Y_FA, Y_RA = WHEELBASE / 2, -WHEELBASE / 2             # axles
Y_NOSE, Y_TAIL = Y_FA + OH_F, Y_FA + OH_F - LENGTH     # the bumpers' extremes
# squared wheel arches: a superellipse about the wheel centre, ARCH_A wide at the foot (half), ARCH_H tall
ARCH_A, ARCH_H, ARCH_P = 0.530, 0.49, 4.5
FLARE, FLARE_W = 0.020, 0.075                          # the arch lip: how far it stands out, over what distance

# ---------------------------------------------------------------- cab and bed lengths
Y_BACK = -1.165                                        # the cab's back wall
Y_F_END, Y_R_END = 2.45, Y_BACK + 0.05                 # where the cab loft ends and the nose / back rings begin
BED_F = Y_BACK - 0.04                                  # the bed's front face (a 4 cm gap behind the cab)
BED_R = Y_TAIL + 0.13                                  # the bed's rear face and the tailgate (the bumper stands 13 cm)
BED_RAIL, BED_FLOOR = 1.275, 0.80                      # rail top, floor (the wheel wells rise through it)
RAIL_W = 0.095                                         # the rail cap, outer to inner edge
CORNER = ((0.045, 0.0), (0.018, 0.010), (0.0, 0.030))  # the bed's rear corner in plan: (distance, inset)

# ---------------------------------------------------------------- profile tables: (y, value)
# plan view: half width of the body side (the arch lips add FLARE: the widest point)
W_HALF = Curve([(2.45, 0.982), (2.2, 0.990), (1.8, 0.995), (-3.0, 0.995)])
# side view: shoulder crease, beltline (bonnet edge), bonnet centre, bottom edge of the side
Z_CREASE = Curve([(2.45, 1.165), (1.6, 1.172), (0.8, 1.180), (-1.2, 1.190), (-3.0, 1.190)])
DECK_E = Curve([(2.45, 1.240), (1.6, 1.252), (0.95, 1.265), (0.6, 1.285), (-1.2, 1.295)])
# (beyond the loft's front end this is the centreline of the bonnet's leading edge)
DECK_C = Curve([(2.80, 1.238), (2.76, 1.262), (2.68, 1.274), (2.45, 1.280), (1.6, 1.292), (0.95, 1.302),
                (0.6, 1.310), (-1.2, 1.310)])
Z_SILL = Curve([(2.45, 0.470), (2.0, 0.490), (1.2, 0.500), (-1.2, 0.500), (-1.5, 0.560), (-2.4, 0.600),
                (-3.0, 0.620)])
TUCK = 0.040                        # bottom edge tucked under
BELT_IN = 0.055                     # the beltline inboard of the crease
DOME = 0.016                        # bonnet crown between the ridges
# greenhouse ("tent"): centreline (windscreen, roof) and the top of the side glass; the windscreen rises 1.03 m
# per metre (about 46 degrees), the roof is nearly flat
TENT_C = Curve([(2.2, 0.03), (1.6, 0.65), (0.98, 1.29), (0.60, 1.68), (0.42, 1.862), (0.30, 1.920), (0.15, 1.948),
                (-0.1, 1.960), (-0.6, 1.962), (-1.2, 1.956)])
TENT_RO = Curve([(2.2, -0.05), (1.6, 0.57), (0.98, 1.21), (0.60, 1.600), (0.40, 1.770), (0.25, 1.830),
                 (0.05, 1.852), (-0.5, 1.858), (-1.2, 1.852)])
# plan x of that rail; ahead of the cowl the same row is the bonnet ridge
X_RO = Curve([(2.45, 0.70), (1.6, 0.72), (1.1, 0.80), (0.85, 0.842), (0.0, 0.845), (-1.2, 0.840)])
RAIL_RISE, RAIL_IN = 0.050, 0.050   # the band between the top of the side glass and the roof edge: rise, inboard
VALLEY = 0.014                      # fillet where the windscreen meets the bonnet
GLASS_BOW = 0.008                   # side glass curvature

# nose: rows 0..R_BELT (the face): the height they land at on the centre plane and how far they reach beyond the
# loft's end (the bumper rows reach furthest); the rows above land on the bonnet centreline (DECK_C)
NOSE_FACE = [(0.385, 0.290), (0.430, 0.300), (None, 0.305), (None, 0.305), (None, 0.305), (None, 0.302),
             (None, 0.296), (None, 0.288)]
NOSE_TOP = [0.280, 0.272, 0.262, 0.250, 0.236, 0.222, 0.208]
R_BUMPER = 2                        # the front bumper is swept along this row's line round the nose
BACK_REACH = 0.05                   # the cab's back wall: every row keeps its height and reaches this far back
SUPER_F, SUPER_R = 5.5, 3.2         # superellipse exponents of the nose / back corners in plan (2 = round)
NOSE_STEPS, BACK_STEPS = 6, 4
END_EASE = 1.5                      # > 1 puts the end rings closer together towards the centre plane

STATION_STEP = 0.22
DENSE = ((0.80, 1.10), (0.18, 0.48))   # the cowl valley and the roof's front curve
DENSE_STEP = 0.09

ROWS, BED_ROWS = 15, 16
R_SILL, R_CREASE, R_SHOULDER, R_BELT, R_RO, R_RI, R_TOP = 1, 5, 6, 7, 9, 11, 14
R_INNER = 10                        # bed: the first row of the inner wall (faces from here on are the bed liner)
R_FLOOR = 13                        # bed: the floor corner


# ---------------------------------------------------------------- the arches
def arch_z(dy, grow=0.0):
    """Height of the squared arch opening dy from the axle (None outside it); grow enlarges it all round."""
    a, h = ARCH_A + grow, ARCH_H + grow
    u = abs(dy) / a
    if u >= 1:
        return None
    return TYRE_R + h * (1 - u ** ARCH_P) ** (1 / ARCH_P)


def arch_radius(dy, z):
    """Normalised superellipse radius of (dy, z) about the wheel centre (1 on the arch edge)."""
    dz = max(0.0, z - TYRE_R)
    return ((abs(dy) / ARCH_A) ** ARCH_P + (dz / ARCH_H) ** ARCH_P) ** (1 / ARCH_P)


def bottom(y):
    """Bottom edge z and how much of an arch this station is (0..1)."""
    zs = Z_SILL(y)
    z, arch = zs, 0.0
    for ya in (Y_FA, Y_RA):
        za = arch_z(y - ya)
        if za is not None and za > zs:
            z, arch = za, 1.0
    return z, arch


def foot(ya, sign):
    """The station where an arch meets the bottom edge (sign -1 behind the axle, +1 ahead)."""
    lo, hi = 0.0, ARCH_A
    for _ in range(40):
        mid = (lo + hi) / 2
        if (arch_z(mid) or 0) > Z_SILL(ya + sign * mid):
            lo = mid
        else:
            hi = mid
    return ya + sign * hi


def flare(y, z):
    """How far the arch lip pushes the skin out at (y, z)."""
    f = 0.0
    for ya in (Y_FA, Y_RA):
        d = max(0.0, arch_radius(y - ya, z) - 1.0) * 0.5
        f = max(f, FLARE * smoothstep(FLARE_W, 0.0, d))
    return f


# ---------------------------------------------------------------- the body side (shared by cab and bed)
def side_part(y, de):
    """Rows 0..R_BELT: bottom edge, sill, the flat side, shoulder crease, shoulder and the belt at height de."""
    w, zc, zs = W_HALF(y), Z_CREASE(y), Z_SILL(y)
    zb, arch = bottom(y)
    h = zc - zs
    rows = [(0.0, TUCK), (0.028, 0.010), (0.10, 0.002), (0.5 * h, 0.0), (h - 0.075, 0.002), (h, 0.0)]
    rows = [(zs + dz, ins) for dz, ins in rows]
    prof = Curve(rows)
    p = []
    for i, (z, ins) in enumerate(rows):
        if zb > zs + 1e-6:          # over an arch the rows close up between the arch edge and the crease
            z = zb + (z - zs) * (zc - zb) / (zc - zs)
            ins = lerp(ins, prof(z), arch) if i == 0 else prof(z)
        p.append((w - ins + flare(y, z), z))
    p.append((w - 0.020, lerp(zc, de, 0.55)))                          # shoulder
    p.append((w - BELT_IN, de))                                        # beltline / bonnet edge / bed rail edge
    return p


# ---------------------------------------------------------------- the cab skin
def deck_z(x, y):
    """The deck (bonnet, shoulder under the glass) at plan point (x, y): a low dome between the ridges along
    X_RO, falling away to the edge outboard of them."""
    de, dc = DECK_E(y), DECK_C(y)
    xb = W_HALF(y) - BELT_IN
    xc = min(X_RO(y), xb - 0.05)
    if x <= xc:
        return dc - DOME * (x / xc) ** 2
    u = min(1.0, (x - xc) / (xb - xc))
    return (dc - DOME) - (dc - DOME - de) * (1.15 * u - 0.15 * u * u)


def roof_edge_x(y):
    return X_RO(y) - RAIL_IN


def tent_z(x, y):
    """The greenhouse (windscreen, roof) at plan point (x, y) inboard of the roof edge."""
    tc, tri = TENT_C(y), TENT_RO(y) + RAIL_RISE
    return tc - (tc - tri) * (x / roof_edge_x(y)) ** 2


def valley_y(x):
    """Where the windscreen meets the bonnet, at plan x."""
    lo, hi = 0.3, 1.5                                    # the tent is above the deck at lo, below it at hi
    for _ in range(40):
        mid = (lo + hi) / 2
        if tent_z(x, mid) > deck_z(x, mid):
            lo = mid
        else:
            hi = mid
    return (lo + hi) / 2


def over(tent, deck):
    """The greenhouse over the deck, the valley between them filleted a little."""
    return 0.5 * (tent + deck + math.sqrt((tent - deck) ** 2 + VALLEY ** 2))


def section(y):
    de = DECK_E(y)
    p = side_part(y, de)
    xb = p[R_BELT][0]
    tro, tc = TENT_RO(y), TENT_C(y)
    tri = tro + RAIL_RISE
    xro = X_RO(y)
    xri = xro - RAIL_IN
    cab = smoothstep(0.0, 0.05, tro - de)
    x = lerp(xb, xro, 0.5) + GLASS_BOW * cab                          # side glass (or bonnet)
    p.append((x, over(lerp(de, tro, 0.5), deck_z(x, y))))
    p.append((xro, over(tro, deck_z(xro, y))))                        # top of the side glass
    # the pillar band's crown: leaves the side glass in its plane and arrives in the roof's
    slope = 2 * (tc - tri) / xri
    t = max(0.0, (RAIL_RISE - slope * RAIL_IN) / (0.94 + 0.34 * slope))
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


def _super(a, n):
    th = a * math.pi / 2
    return (math.cos(th) ** (2 / n) if a < 1 else 0.0), math.sin(th) ** (2 / n)


def nose_ring(a):
    """The section at the loft's front end slid a (0..1) of the way around the nose onto x = 0."""
    y0 = Y_F_END
    sec = section(y0)
    X, Y = _super(a, SUPER_F)
    z_top = sec[R_TOP][1]
    out = []
    for i, (x0, z0) in enumerate(sec):
        if i < len(NOSE_FACE):
            zc, reach = NOSE_FACE[i]
            z = z0 if zc is None else zc + (z0 - zc) * X
            yy = y0 + reach * Y
        else:
            yy = y0 + NOSE_TOP[i - len(NOSE_FACE)] * Y
            z = DECK_C(yy) + (z0 - z_top) * X
        out.append((x0 * X, yy, z))
    return out


def back_ring(a):
    """The section at the loft's rear end slid a of the way around the cab's back corner: rows keep their height."""
    X, Y = _super(a, SUPER_R)
    return [(x0 * X, Y_R_END - BACK_REACH * Y, z0) for x0, z0 in section(Y_R_END)]


# ---------------------------------------------------------------- the bed
def bed_section(y):
    p = side_part(y, BED_RAIL)
    xb = p[R_BELT][0]
    xi = xb - RAIL_W
    p += [(xb - 0.035, BED_RAIL + 0.004), (xi + 0.012, BED_RAIL), (xi, BED_RAIL - 0.025),
          (xi - 0.008, lerp(BED_FLOOR, BED_RAIL, 0.55)), (xi - 0.016, BED_FLOOR + 0.03), (xi - 0.03, BED_FLOOR),
          (0.45 * xi, BED_FLOOR), (0.0, BED_FLOOR)]
    assert len(p) == BED_ROWS
    return p


def bed_inner_x(y):
    return W_HALF(y) - BELT_IN - RAIL_W


# ---------------------------------------------------------------- stations
def _arch_stations(ya):
    out = set()
    for sign in (-1, 1):
        out.add(foot(ya, sign))
        for d in (0.12, 0.25, 0.36, 0.44, 0.49, 0.515):
            out.add(ya + sign * d)
    out.add(ya)
    return out


def stations(lo, hi, extra=()):
    """Stations from lo to hi: the arch points, the dense zones, and at most STATION_STEP apart elsewhere."""
    must = {lo, hi, *extra}
    for ya in (Y_FA, Y_RA):
        must.update(y for y in _arch_stations(ya) if lo < y < hi)
    for a, b in DENSE:
        if lo < a and b < hi:
            n = round((b - a) / DENSE_STEP)
            must.update(a + (b - a) * k / n for k in range(n + 1))
    ys = sorted(must)
    out = [ys[0]]
    for y in ys[1:]:
        gap = y - out[-1]
        steps = max(1, math.ceil(gap / STATION_STEP - 0.15))
        out += [out[-1] + gap * k / steps for k in range(1, steps + 1)]
    merged = [out[0]]
    for y in out[1:]:
        if y - merged[-1] > 0.008:
            merged.append(y)
        elif y in must:
            merged[-1] = y
    return merged
