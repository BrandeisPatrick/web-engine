"""pickup_shape: the full-size crew-cab pickup's numbers. Dimensions, profile tables and the functions that turn
them into cross-sections (no Blender calls: pickup.py lofts them, pickup_detail.py places parts from them).

Two lofts share one body side:
  the cab skin   nose, bonnet and the four-door cab: the greenhouse over the deck, as on the saloon (read
                 saloon_shape.py's header). The nose closes by sliding the end section around a squarish
                 superellipse onto the centre plane (`nose_ring`): an upright face under a high bonnet. The cab's
                 back wall closes the same way but every row keeps its height (`back_ring`).
  the bed        an open box behind a small gap: the same body side (rows 0..R_BELT of `side_part`) up to the
                 bed rail, then the rail cap and the inner wall down to the floor (`bed_section`). pickup.py closes
                 its ends with quad strips (the pillars the tail lamps sit in).
The body side is one function of y for both, and the bed rail is at the cab's beltline, so the side reads as one
surface from the front wing to the tail lamp. The wheel-arch flares are separate bands swept round the arches
(`arch_path`); the skin only swells a little under them.

Blender frame: x to the truck's right, y forward, z up; the origin on the ground at mid-wheelbase.
Cab section, ROWS points (x, z) from the bottom edge up to the roof centre:
  0 bottom edge, 1 sill, 2 rocker top, 3 light-catcher above the rocker, 4 door, 5 below the crease,
  6 shoulder crease, 7 shoulder, 8 beltline (bonnet edge), 9 side glass, 10 top of the side glass (bonnet ridge
  ahead of the cab), 11 pillar crown, 12 roof edge (edge of the windscreen), 13 the power dome's foot, 14 its
  edge, 15 centre.
Bed section, BED_ROWS points: rows 0..8 as above (8 is the rail's outer edge), 9-10 rail cap, 11 the rail's inner
  edge, 12-13 inner wall, 14 floor corner, 15 under the floor panel.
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
ARCH_A, ARCH_H, ARCH_P = 0.535, 0.555, 3.6
FLARE, FLARE_W = 0.010, 0.10                           # how far the skin swells under a flare, over what distance
FLARE_BAND, FLARE_OUT = 0.085, 0.031                   # the flare band: its width, how far it stands off the skin

# ---------------------------------------------------------------- cab and bed lengths
Y_BACK = -1.165                                        # the cab's back wall
Y_F_END, Y_R_END = 2.45, Y_BACK + 0.05                 # where the cab loft ends and the nose / back rings begin
BED_F = Y_BACK - 0.035                                 # the bed's front face (a gap behind the cab)
BED_R = Y_TAIL + 0.13                                  # the bed's rear face and the tailgate (the bumper stands 13 cm)
BED_RAIL, BED_FLOOR = 1.380, 0.86                      # rail top (the cab's beltline), floor
RAIL_W = 0.10                                          # the rail cap, outer to inner edge
GATE_T = 0.065                                         # the tailgate's thickness

# ---------------------------------------------------------------- profile tables: (y, value)
# plan view: half width of the body side (the flare bands add FLARE + FLARE_OUT: the widest point)
W_HALF = Curve([(2.45, 0.953), (2.25, 0.970), (1.9, 0.980), (-3.2, 0.980)])
# side view: shoulder crease, beltline (bonnet edge), bonnet centre, bottom edge of the side
Z_CREASE = Curve([(2.45, 1.232), (1.6, 1.246), (0.8, 1.255), (-1.2, 1.262), (-3.2, 1.265)])
DECK_E = Curve([(2.45, 1.345), (1.9, 1.364), (1.25, 1.372), (0.0, 1.378), (-1.2, 1.380)])
# (beyond the loft's front end this is the centreline of the bonnet's leading edge)
DECK_C = Curve([(2.80, 1.26), (2.738, 1.345), (2.71, 1.366), (2.66, 1.380), (2.55, 1.388), (2.45, 1.392),
                (1.9, 1.412), (1.3, 1.425), (-1.2, 1.425)])
Z_SILL = Curve([(2.45, 0.500), (2.0, 0.485), (1.2, 0.470), (-1.2, 0.470), (-1.5, 0.540), (-2.4, 0.600),
                (-3.2, 0.610)])
TUCK = 0.045                        # bottom edge tucked under
BELT_IN = 0.035                     # the beltline inboard of the crease
DOME = 0.010                        # bonnet crown between the ridges
POWER_DOME = 0.020                  # the raised centre of the bonnet (rows 14-15), fading in behind the nose
# greenhouse ("tent"): centreline (windscreen, roof) and the top of the side glass. The windscreen rises 0.84 m
# per metre (40 degrees) from the cowl at y = 1.27; in the side view the pillar's foot is at y = 1.09
# (the roof's control points are 6 mm above HEIGHT: the subdivision takes that off the crown)
TENT_C = Curve([(2.6, 0.31), (1.90, 0.896), (1.27, 1.425), (0.95, 1.694), (0.78, 1.835), (0.66, 1.907),
                (0.50, 1.947), (0.25, 1.963), (-0.3, 1.966), (-0.8, 1.961), (-1.2, 1.952)])
TENT_RO = Curve([(2.6, 0.16), (1.90, 0.72), (1.09, 1.372), (0.80, 1.605), (0.62, 1.745), (0.50, 1.815),
                 (0.36, 1.846), (0.15, 1.856), (-0.5, 1.858), (-1.2, 1.850)])
# plan x of that rail; ahead of the cowl the same row is the bonnet ridge
X_RO = Curve([(2.45, 0.775), (1.9, 0.800), (1.3, 0.815), (1.0, 0.840), (0.6, 0.858), (0.0, 0.860), (-1.2, 0.856)])
RAIL_RISE, RAIL_IN = 0.050, 0.055   # the band between the top of the side glass and the roof edge: rise, inboard
TOP_ROWS = (0.70, 0.56)             # rows 13 and 14: fractions of the roof edge's x
VALLEY = 0.014                      # fillet where the windscreen meets the bonnet
GLASS_BOW = 0.008                   # side glass curvature

# nose: rows 0..R_BELT (the face): the height they land at on the centre plane (None: they keep theirs) and how
# far they reach beyond the loft's end; the rows above land on the bonnet centreline (DECK_C)
NOSE_FACE = [(0.430, 0.285), (0.460, 0.295), (None, 0.300), (None, 0.300), (None, 0.301), (None, 0.302),
             (None, 0.302), (None, 0.298), (None, 0.288)]
NOSE_TOP = [0.280, 0.262, 0.240, 0.215, 0.185, 0.150, 0.110]
R_BUMPER = 2                        # the front bumper is swept along this row's line round the nose
BACK_REACH = 0.05                   # the cab's back wall: every row keeps its height and reaches this far back
SUPER_F, SUPER_R = 5.5, 5.0         # superellipse exponents of the nose / back corners in plan (2 = round)
NOSE_STEPS, BACK_STEPS = 6, 4
END_EASE = 1.5                      # > 1 puts the end rings closer together towards the centre plane

STATION_STEP = 0.22
DENSE = ((0.98, 1.25), (0.44, 0.80))   # the cowl valley and the roof's front curve
DENSE_STEP = 0.09

ROWS, BED_ROWS = 16, 16
R_SILL, R_CREASE, R_SHOULDER, R_BELT, R_RO, R_RI, R_DOME, R_TOP = 1, 6, 7, 8, 10, 12, 14, 15
R_INNER = 11                        # bed: the rail's inner edge (faces from here on are the bed liner)
R_FLOOR = 14                        # bed: the floor corner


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


def arch_path(ya, n=26, z_front=None):
    """The arch edge from its rear foot over the top to its front foot: n + 1 of (y, z, ny, nz), the last two
    the outward normal in the side view. z_front: the front leg starts at this height instead of at the foot."""
    def at(th):
        c, s = math.cos(th), math.sin(th)
        dy = math.copysign(ARCH_A * abs(c) ** (2 / ARCH_P), -c)          # th = 0: the rear foot's side
        dz = ARCH_H * max(s, 0.0) ** (2 / ARCH_P)
        gy = math.copysign(abs(dy) ** (ARCH_P - 1) / ARCH_A ** ARCH_P, dy)
        gz = dz ** (ARCH_P - 1) / ARCH_H ** ARCH_P
        g = math.hypot(gy, gz)
        return ya + dy, TYRE_R + dz, gy / g, gz / g

    def angle(sign, z_at):
        lo, hi = 0.0, math.pi / 2
        for _ in range(40):
            mid = (lo + hi) / 2
            y, z, _, _ = at(mid if sign < 0 else math.pi - mid)
            if z < (Z_SILL(y) if z_at is None else z_at):
                lo = mid
            else:
                hi = mid
        return hi

    t0, t1 = angle(-1, None), math.pi - angle(1, z_front)
    return [at(lerp(t0, t1, k / n)) for k in range(n + 1)]     # even in angle: closest where the edge turns


def flare(y, z):
    """How far the skin swells out under a flare band at (y, z)."""
    f = 0.0
    for ya in (Y_FA, Y_RA):
        d = max(0.0, arch_radius(y - ya, z) - 1.0) * 0.5
        f = max(f, FLARE * smoothstep(FLARE_W, 0.0, d))
    return f


# ---------------------------------------------------------------- the body side (shared by cab and bed)
def side_part(y, de):
    """Rows 0..R_BELT: bottom edge, sill, rocker, the light-catcher above it, the door's fullness, the undercut
    below the shoulder crease, the crease, the shoulder and the belt at height de."""
    w, zc, zs = W_HALF(y), Z_CREASE(y), Z_SILL(y)
    zb, arch = bottom(y)
    h = zc - zs
    rows = [(0.0, TUCK), (0.030, 0.012), (0.120, 0.004), (0.205, 0.017), (0.50 * h, 0.003), (h - 0.070, 0.010),
            (h, 0.0)]
    rows = [(zs + dz, ins) for dz, ins in rows]
    prof = Curve(rows)
    p = []
    for i, (z, ins) in enumerate(rows):
        if zb > zs + 1e-6:          # over an arch the rows close up between the arch edge and the crease
            z = zb + (z - zs) * (zc - zb) / (zc - zs)
            ins = lerp(ins, prof(z), arch) if i == 0 else prof(z)
        p.append((w - ins + flare(y, z), z))
    p.append((w - 0.012, lerp(zc, de, 0.52)))                          # shoulder
    p.append((w - BELT_IN, de))                                        # beltline / bonnet edge / bed rail edge
    return p


# ---------------------------------------------------------------- the cab skin
def power_dome(x, y):
    """The raised centre of the bonnet at plan point (x, y)."""
    xri = X_RO(y) - RAIL_IN
    return POWER_DOME * smoothstep(xri * TOP_ROWS[0], xri * TOP_ROWS[1], x) * smoothstep(2.40, 2.05, y)


def deck_z(x, y):
    """The deck (bonnet, shoulder under the glass) at plan point (x, y): nearly flat between the ridges along
    X_RO, falling away to the edge outboard of them; the power dome on top."""
    de, dc = DECK_E(y), DECK_C(y)
    xb = W_HALF(y) - BELT_IN
    xc = min(X_RO(y), xb - 0.05)
    if x <= xc:
        return dc - DOME * (x / xc) ** 2 + power_dome(x, y)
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
    lo, hi = 0.3, 1.6                                    # the tent is above the deck at lo, below it at hi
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
    for k in TOP_ROWS:
        x = xri * k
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
            # (never below the bonnet's edge: round the corner the edge would stand up as a lip)
            z = max(DECK_C(yy) + (z0 - z_top) * X, sec[R_BELT][1] + 0.004 * (i - R_BELT))
        out.append((x0 * X, yy, z))
    return out


def nose_y(x, row=R_BUMPER):
    """Plan y of the nose face at half width x, on a face row."""
    x0 = section(Y_F_END)[row][0]
    return Y_F_END + NOSE_FACE[row][1] * (1 - min(1.0, abs(x) / x0) ** SUPER_F) ** (1 / SUPER_F)


def back_ring(a):
    """The section at the loft's rear end slid a of the way around the cab's back corner: rows keep their height."""
    X, Y = _super(a, SUPER_R)
    return [(x0 * X, Y_R_END - BACK_REACH * Y, z0) for x0, z0 in section(Y_R_END)]


# ---------------------------------------------------------------- the bed
def bed_inner_x(y):
    return W_HALF(y) - BELT_IN - RAIL_W


def bed_section(y):
    p = side_part(y, BED_RAIL)
    xb = p[R_BELT][0]
    xi = xb - RAIL_W
    p += [(xb - 0.030, BED_RAIL + 0.006), (xi + 0.030, BED_RAIL + 0.006), (xi, BED_RAIL - 0.002),
          (xi - 0.006, lerp(BED_FLOOR, BED_RAIL, 0.55)), (xi - 0.012, BED_FLOOR + 0.04), (xi - 0.030, BED_FLOOR),
          (xi - 0.12, BED_FLOOR - 0.004)]
    assert len(p) == BED_ROWS
    return p


# ---------------------------------------------------------------- stations
def _arch_stations(ya):
    out = set()
    for sign in (-1, 1):
        out.add(foot(ya, sign))
        for d in (0.22, 0.45, 0.65, 0.80, 0.90, 0.96):
            out.add(ya + sign * d * ARCH_A)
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
