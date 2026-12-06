"""coupe_shape: the fastback muscle coupe's numbers. Dimensions, profile tables and the functions that turn them
into cross-sections (no Blender calls: coupe.py lofts them and places parts from them).

The same scheme as saloon_shape.py (read its header): a deck (bonnet, beltline, short rear deck) under a tent
(windscreen, roof and the fastback, which runs from the roof peak to the tail in one sweep). What makes it a muscle
coupe is in the tables: a long bonnet with the cowl far back, a forward-leaning nose (NOSE_FACE reaches furthest
at grille-top height), a narrow greenhouse on wide hips (BELT_IN grows towards the back), a shoulder crease that
kicks up over the rear arch, a bigger flare on the rear arch and a ducktail lip on the deck (DECK_C past the tail).

Blender frame: x to the car's right, y forward, z up; the origin on the ground at mid-wheelbase.
Each section is ROWS points (x, z) from the bottom edge up to the roof centre:
  0 bottom edge, 1-2 sill, 3 light-catcher, 4-6 door, 7 undercut, 8 shoulder crease, 9 shoulder, 10 beltline
  (bonnet / deck edge), 11 side glass, 12 top of the side glass (bonnet ridge), 13 pillar crown,
  14 roof edge (edge of the screens; on the bonnet the power dome's foot), 15-16 roof (on the bonnet 15 is the
  dome's top edge), 17 centre.
"""
import math

from lib.loft import Curve, lerp, smoothstep

NAME = 'coupe'

# ---------------------------------------------------------------- dimensions (metres)
LENGTH, WIDTH, HEIGHT = 4.79, 1.92, 1.38
WHEELBASE, TRACK = 2.72, 1.60
OH_F, OH_R = 0.90, 1.17
CLEARANCE = 0.135
TYRE_R, TYRE_W = 0.345, 0.255
Y_FA, Y_RA = WHEELBASE / 2, -WHEELBASE / 2             # axles
Y_NOSE, Y_TAIL = Y_FA + OH_F, Y_RA - OH_R
ARCH_R, ARCH_LEG = 0.392, 0.05                         # arch opening radius about the wheel centre; foot run-out
FLARE = {Y_FA: 0.012, Y_RA: 0.024}                     # arch lip: how far it stands out (the rear hips are wider)
FLARE_W = 0.11

# ---------------------------------------------------------------- profile tables: (y, value)
Y_F_END, Y_R_END = 1.90, -2.36                         # where the loft ends and the nose / tail rings begin
# plan view: half width of the body side (the arch lips add FLARE: the widest point of the car is the rear hip)
W_HALF = Curve([(1.90, 0.900), (1.65, 0.924), (1.36, 0.929), (0.9, 0.926), (0.0, 0.918), (-0.6, 0.926),
                (-1.0, 0.938), (-1.36, 0.942), (-1.75, 0.937), (-2.05, 0.924), (-2.36, 0.898)])
# side view: shoulder crease (kicks up over the rear arch), beltline (deck edge), deck centre, bottom edge
Z_CREASE = Curve([(1.90, 0.735), (1.36, 0.765), (0.4, 0.780), (-0.3, 0.800), (-0.8, 0.858), (-1.2, 0.912),
                  (-1.7, 0.925), (-2.36, 0.905)])
DECK_E = Curve([(1.90, 0.790), (1.36, 0.850), (0.9, 0.915), (0.5, 0.955), (-0.4, 0.985), (-1.2, 1.020),
                (-1.8, 1.045), (-2.28, 1.055)])
# (beyond the loft's ends this is the centreline of the bonnet's leading edge and of the ducktail lip)
DECK_C = Curve([(2.215, 0.760), (2.18, 0.790), (2.11, 0.812), (2.00, 0.828), (1.90, 0.838), (1.36, 0.895),
                (0.9, 0.948), (0.6, 0.968), (0.0, 0.985), (-1.5, 1.040), (-2.1, 1.060), (-2.28, 1.068),
                (-2.36, 1.074), (-2.44, 1.084), (-2.50, 1.094), (-2.528, 1.078)])
# (the tail's lower edge is tucked up behind the rear wheel: the black diffuser hangs below it)
Z_SILL = Curve([(1.90, 0.195), (1.6, 0.190), (1.0, 0.165), (-1.05, 0.165), (-1.75, 0.300), (-2.36, 0.385)])
# the lower door's sculpted hollow: depth over y; its centre rises towards the rear haunch
SCALLOP = Curve([(1.00, 0.0), (0.70, 0.010), (-0.30, 0.016), (-0.80, 0.010), (-1.00, 0.0)])
BUMPER_TOP_R = 0.700                # the rear bumper's top edge on the body side
TUCK = 0.045                                                                        # sill bottom edge tucked under
BELT_IN = Curve([(1.90, 0.095), (0.6, 0.082), (0.0, 0.078), (-0.7, 0.095), (-1.3, 0.130), (-1.9, 0.128),
                 (-2.28, 0.115)])
DOME = 0.018                        # bonnet / deck crown between the ridges
# the bonnet's power dome: a raised centre panel with crisp flanks that rises out of the cowl and runs out before
# the nose. Height over y, half width of its top, width of its flank. Ahead of the cowl (COWL: from, to) rows
# 13..16 leave the screen's layout for the dome's: row 15 is the dome's top edge, row 14 its foot.
DOME_H = Curve([(0.62, 0.0), (0.95, 0.024), (1.45, 0.021), (1.75, 0.009), (1.90, 0.0)])
DOME_X = Curve([(0.92, 0.400), (1.90, 0.290)])
DOME_FLANK = 0.05
COWL = (0.62, 0.92)
# greenhouse ("tent"): centreline (windscreen, roof, fastback) and the roof rail (top of the side glass)
TENT_C = Curve([(2.5, 0.15), (1.20, 0.700), (0.62, 0.972), (0.35, 1.110), (0.10, 1.238), (-0.10, 1.325),
                (-0.25, 1.365), (-0.42, 1.380), (-0.70, 1.368), (-1.00, 1.325), (-1.30, 1.255), (-1.60, 1.172),
                (-1.85, 1.105), (-2.05, 1.062), (-2.6, 0.85)])
TENT_RO = Curve([(2.5, 0.10), (1.10, 0.620), (0.62, 0.878), (0.40, 0.985), (0.15, 1.120), (-0.10, 1.232),
                 (-0.35, 1.287), (-0.65, 1.296), (-0.95, 1.262), (-1.25, 1.195), (-1.55, 1.118), (-1.80, 1.058),
                 (-2.05, 0.990), (-2.6, 0.70)])
# plan x of that rail; ahead of the cowl the same row is the bonnet ridge, behind the fastback the deck shoulder
X_RO = Curve([(1.90, 0.42), (1.36, 0.52), (0.9, 0.62), (0.6, 0.72), (0.40, 0.760), (0.10, 0.735), (-0.3, 0.705),
              (-0.8, 0.692), (-1.2, 0.680), (-1.6, 0.660), (-1.9, 0.630), (-2.28, 0.570)])
# the pillar band between the top of the side glass and the edge of the roof / screens: rise and inboard run
RAIL_RISE = Curve([(0.6, 0.035), (-0.1, 0.030), (-0.9, 0.035), (-1.3, 0.060), (-1.7, 0.070), (-2.0, 0.060)])
RAIL_IN = Curve([(0.6, 0.055), (-0.1, 0.050), (-0.9, 0.060), (-1.3, 0.120), (-1.7, 0.160), (-2.0, 0.160)])
VALLEY = 0.012                      # fillet where the screens meet the bonnet and the deck
GLASS_BOW = 0.010                   # side glass curvature

# nose and tail: per row, the height at which it lands on the centreline and how far it reaches beyond the
# loft's end. Rows from the belt up land on the bonnet / deck centreline (DECK_C gives their height).
# The nose leans forward: the face reaches furthest at grille-top height and tucks back towards the chin.
NOSE_FACE = [(0.190, 0.215), (0.218, 0.246), (0.285, 0.274), (0.360, 0.297), (0.440, 0.319), (0.530, 0.341),
             (0.615, 0.360), (0.665, 0.370), (0.710, 0.358), (0.740, 0.335)]
NOSE_TOP = (0.300, 0.138)           # reach of the deck rows: the outermost (the belt), the centre
TAIL_FACE = [(0.385, 0.070), (0.420, 0.112), (0.465, 0.140), (0.520, 0.152), (0.580, 0.158), (0.643, 0.162),
             (0.705, 0.162), (0.745, 0.150), (0.895, 0.150), (0.985, 0.158), (1.055, 0.172)]
TAIL_TOP = (0.166, 0.036)
SUPER_F, SUPER_R = 3.4, 3.6        # superellipse exponents of the nose / tail corners in plan (2 = round)
END_STEPS = 7
END_EASE = 1.5                      # > 1 puts the end rings closer together towards the centre plane

STATION_STEP = 0.21
DENSE = ((0.45, 0.85), (-2.15, -1.80))   # the cowl and the fastback's base: valleys that need closer stations
DENSE_STEP = 0.10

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
    A sill, a light-catcher step, the door's fullness, an undercut and the shoulder crease; towards the bumpers the
    sill fades out and the rear bumper keeps a level top edge that runs round the tail."""
    zs, zc = Z_SILL(y), Z_CREASE(y)
    h = zc - zs
    k = smoothstep(1.80, 1.05, abs(y))
    r = 0.100 + 0.070 * smoothstep(0.9, -0.9, y)         # the rocker: a proud sill whose top edge rises to the rear
    sill = ((0.0, TUCK), (0.022, 0.010), (r, 0.004), (r + 0.030, 0.030), (r + 0.11, 0.020), (0.55 * h, 0.003),
            (h - 0.090, 0.012), (h - 0.022, 0.036), (h, 0.003))
    if y > 0:
        bump = ((0.0, 0.030), (0.05 * h, 0.008), (0.16 * h, 0.003), (0.27 * h, 0.002), (0.40 * h, 0.002),
                (0.56 * h, 0.003), (0.80 * h, 0.007), (0.95 * h, 0.011), (h, 0.004))
    else:
        t = BUMPER_TOP_R - zs
        bump = ((0.0, 0.030), (0.035, 0.008), (0.25 * t, 0.003), (0.42 * t, 0.002), (0.62 * t, 0.002),
                (0.82 * t, 0.002), (t, 0.003), (t + 0.035, 0.008), (h, 0.004))
    rows = [(zs + lerp(b[0], s[0], k), lerp(b[1], s[1], k)) for b, s in zip(bump, sill)]
    zpk, depth = 0.36 + 0.16 * smoothstep(0.7, -0.9, y), SCALLOP(y)
    return [(z, ins + depth * math.exp(-((z - zpk) / 0.11) ** 2)) for z, ins in rows]


def flare(y, z):
    """How far the arch lip pushes the skin out at (y, z)."""
    f = 0.0
    for ya, amount in FLARE.items():
        d = max(0.0, math.hypot(y - ya, z - TYRE_R) - ARCH_R)
        f = max(f, amount * smoothstep(FLARE_W, 0.0, d))
    return f


def deck_z(x, y):
    """The deck (bonnet, shoulder under the glass, rear deck) at plan point (x, y): a dome between the ridges that
    run along X_RO, falling away to the edge outboard of them."""
    de, dc = DECK_E(y), DECK_C(y)
    xb = W_HALF(y) - BELT_IN(y)
    xc = min(X_RO(y), xb - 0.05)
    if x <= xc:
        z = dc - DOME * (x / xc) ** 2
        if DOME_H(y) > 0:
            top, foot = dome_edge(y)
            z += DOME_H(y) * min(1.0, max(0.0, (foot - x) / (foot - top)))
        return z
    u = min(1.0, (x - xc) / (xb - xc))
    return (dc - DOME) - (dc - DOME - de) * (1.15 * u - 0.15 * u * u)


def roof_edge_x(y):
    return X_RO(y) - RAIL_IN(y)


def dome_edge(y):
    """Plan x of rows 15 and 14: on the roof two thirds of the way to the roof edge and the roof edge itself, on
    the bonnet the power dome's top edge and its foot."""
    t = smoothstep(COWL[0], COWL[1], y)
    xri, b = roof_edge_x(y), DOME_X(y)
    return lerp(xri * 2 / 3, b, t), lerp(xri, b + DOME_FLANK, t)


def tent_z(x, y):
    """The greenhouse (windscreen, roof, fastback) at plan point (x, y) inboard of the roof edge."""
    tc, tri = TENT_C(y), TENT_RO(y) + RAIL_RISE(y)
    return tc - (tc - tri) * (x / roof_edge_x(y)) ** 2


def valley_y(x, front):
    """Where the windscreen (front) or the fastback glass meets the deck, at plan x."""
    lo, hi = (0.2, 1.3) if front else (-2.4, -1.4)       # the tent is above the deck at lo (front) / hi (rear)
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
    top, foot = dome_edge(y)
    for x, x0, zt in ((lerp(xm, (foot + xro) / 2, smoothstep(COWL[0], COWL[1], y)), xm, zm),      # pillar crown
                      (foot, xri, tri),                                                           # roof edge
                      (top, xri * 2 / 3, None), (top / 2, xri / 3, None)):
        p.append((x, over(tent_z(x0, y) if zt is None else zt, deck_z(x, y))))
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
    z_top, x_out = sec[R_TOP][1], sec[len(face)][0]
    out = []
    for i, (x0, z0) in enumerate(sec):
        if i < len(face):
            zc, reach = face[i]
            z = zc + (z0 - zc) * X
            yy = y0 + sgn * reach * Y
        else:
            # a deck row's reach goes with its plan x, so each ring is a fair curve across the deck; towards the
            # centre the rings step evenly along the centreline instead of bunching in a pole; the crown keeps
            # its parabola as the section narrows (X squared), so the centreline is not a ridge
            u = x0 / x_out
            yy = y0 + sgn * lerp(top[1], top[0], u) * lerp(a, Y, u)
            z = DECK_C(yy) + (z0 - z_top) * X * X
        out.append((x0 * X, yy, z))
    return out


def stations():
    must = {Y_F_END, Y_R_END}
    for ya in (Y_FA, Y_RA):
        for deg in (0, 15, 30, 45, 58, 70, 90):          # round arches: close stations
            must.update(ya + s * ARCH_R * math.sin(math.radians(deg)) for s in (-1, 1))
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
