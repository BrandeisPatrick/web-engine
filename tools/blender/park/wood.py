"""The park kit's rough timber: fence post, fence rails, fingerpost. `hewn` is the member they share: a squared trunk with
worn arrises, a wandering surface, drying cracks cut into it, mortises, and the sheet's rough band as its skin."""
import math

from mathutils import Matrix, Vector

import geo
import kit
import park_sheet as sheet
from shapes import IRON, MEAN, STEEL, TAU, board, dome_head, lerp, loft, mul, piece, smooth1, value_noise

GREYED = (0.235, 0.195, 0.150)                  # split oak, silvered
MOSS = (0.085, 0.115, 0.030)
RAILS = (0.45, 0.98)                            # the heights of the two rails' centre lines on the post
NOMINAL = 2.4                                   # the bay the rails are drawn for: 1 unit of x stands for this many metres


def hewn(P, place, L, w, t, *, r, rows, cracks=(), base=(3, 1), rough=0.002, bow=0.0, colour=GREYED, colfn=None, holes=(), taper=0.0,
         twist=0.0, end=None, foot=False, bulges=(), stretch=1.0, top=None, end_jag=0.0):
    """A member of length L along local x, w across local z, t thick (local y); sides 0 top (+y), 1 front (-z), 2 bottom,
    3 back. rows: x positions. cracks: (side, across -1..1, x0, x1, depth, half width) in metres; base: columns on the
    wide and narrow sides; holes: (sides, x0, x1, half width, depth) mortises (rows and columns are added to fit);
    bulges: (side, across, x, height, radius) knots standing proud. top(z, y) -> x of the sawn end; colfn(x, z, y, colour)."""
    rng = P.rng
    hz, hy = w / 2, t / 2
    cols = []                                                             # (side, across, crack or None, part)
    for side in range(4):
        half = hz if side in (0, 2) else hy
        lim = 1 - r / half
        k = base[0] if side in (0, 2) else base[1]
        at = {round(-lim + 2 * lim * i / (k + 1), 4): None for i in range(k + 2)}
        for h in holes:
            if side in h[0]:
                at[round(-h[3] / half, 4)] = at[round(h[3] / half, 4)] = None
        for c in cracks:
            if c[0] == side:
                e = c[5] / half
                at = {a: v for a, v in at.items() if abs(a - c[1]) > e * 1.6 or abs(a) >= lim - 1e-3}
                at.update({c[1] - e: (c, -1), c[1]: (c, 0), c[1] + e: (c, 1)})
        for a in sorted(at, reverse=side in (0, 1)):
            cols.append((side, a, at[a]))
    # corners: one point between two sides on the round (both sides' end columns are the arris's shoulders)
    ring = []
    for i, c in enumerate(cols):
        ring.append(c)
        n = cols[(i + 1) % len(cols)]
        if n[0] != c[0]:
            ring.append((c[0], None, n[0]))

    def flat(side, a):
        return {0: (a * hz, hy), 1: (-hz, a * hy), 2: (a * hz, -hy), 3: (hz, a * hy)}[side]
    xs = sorted(set([round(x, 5) for x in rows] + [round(x, 5) for h in holes for x in h[1:3]]))
    n = len(ring)
    wob = [smooth1(rng, 3, rough, L / 0.35) for _ in range(n)]
    shift = [rng.uniform(-rough, rough) * 0.8 for _ in range(n)]
    by, bz, wander = smooth1(rng, 3, bow, 1.5), smooth1(rng, 3, bow, 1.5), smooth1(rng, 3, 0.004, L / 0.3)
    jag = [rng.uniform(-1, 0) * end_jag for _ in range(n)]
    pts, colr = [], []
    tone = tuple(c / MEAN for c in mul(colour, rng.uniform(0.92, 1.08)))
    along, u0 = smooth1(rng, 4, 0.09, L / 0.3), rng.uniform(0, sheet.S)
    for k, x in enumerate(xs):
        s = x / L
        shrink = 1 - taper * s
        ang = twist * (s - 0.5)
        ca, sa = math.cos(ang), math.sin(ang)
        for j, (side, a, mark) in enumerate(ring):
            dark = 0.0
            if a is None:                                                 # the worn arris
                z0, y0 = flat(side, 1 if side in (2, 3) else -1)
                k_ = r * 0.32
                z, y = math.copysign(hz - k_, z0), math.copysign(hy - k_, y0)
            else:
                z, y = flat(side, a)
            d = wob[j](s) + shift[j]
            if mark and a is not None:
                c, part = mark
                m, half = (c[2] + c[3]) / 2, (c[3] - c[2]) / 2
                f = max(0.0, 1 - abs((x - m) / half) ** 2.5) if half > 0 else 0
                dz = wander(s) * (0.4 + 0.6 * f)
                w_ = c[5] * (part * max(0.18, f) - part)
                if side in (0, 2):
                    z += dz + w_
                else:
                    y += dz + w_
                if part == 0:
                    d -= c[4] * f
                    dark = 0.93 * f ** 0.5
            for b in bulges:
                if a is not None and b[0] == side:
                    half = hz if side in (0, 2) else hy
                    d += b[3] * math.exp(-(((a - b[1]) * half) ** 2 + ((x - b[2]) / 1.6) ** 2) / b[4] ** 2)
            if side == 0:
                y += d
            elif side == 2:
                y -= d
            elif side == 1:
                z -= d
            else:
                z += d
            z, y = z * shrink, y * shrink
            zz, yy = z * ca - y * sa + bz(s), z * sa + y * ca + by(s)
            xx = x
            if k == len(xs) - 1:
                xx = (top(zz, yy) if top else x) + jag[j]
            elif k == 0:
                xx = x - jag[j]
            pts.append(place((xx, zz, yy)))
            c = mul(tone, 1 + along(s))
            c = colfn(xx, zz, yy, c) if colfn else c
            colr.append(lerp(c, (0.02, 0.016, 0.012), dark))
    lane = {0: 0, 2: 1, 1: 1, 3: 0} if t > 0.07 else {0: 0, 2: 1, 1: 2, 3: 3}
    polys, uvs, kinds = [], [], []
    along_u = lambda x, sd: u0 + x * stretch / sheet.WOOD + (sd * 251.0 if t > 0.07 else sd * 97.0)
    skip = set()
    for h in holes:
        for side in h[0]:
            half = hz if side in (0, 2) else hy
            js = [j for j, (sd, a, _) in enumerate(ring) if sd == side and a is not None and abs(a) <= h[3] / half + 1e-3]
            ks = [k for k, x in enumerate(xs) if h[1] - 1e-4 <= x <= h[2] + 1e-4]
            j0, j1, k0, k1 = min(js), max(js), min(ks), max(ks)
            skip |= {(k, j) for k in range(k0, k1) for j in range(j0, j1)}
            rim = [(k0, j) for j in range(j0, j1)] + [(k, j1) for k in range(k0, k1)] + [(k1, j) for j in range(j1, j0, -1)] + \
                [(k, j0) for k in range(k1, k0, -1)]
            deep = {0: (0, -h[4]), 2: (0, h[4]), 1: (h[4], 0), 3: (-h[4], 0)}[side]
            P.pocket = getattr(P, 'pocket', []) + [(rim, deep)]
    for k in range(len(xs) - 1):
        for j in range(n):
            if (k, j) in skip:
                continue
            j2 = (j + 1) % n
            a, b = ring[j], ring[j2]
            sd = b[0] if a[1] is None and b[1] is not None and a[2] == b[0] else a[0]
            horizontal = sd in (0, 2)
            width = w if horizontal else t

            def across(q, sd=sd, horizontal=horizontal):
                if q[1] is None:
                    o = q[0] if q[2] == sd else q[2]
                    return ({1: -1, 3: 1}[o] * hz) if horizontal else ({0: 1, 2: -1}[o] * hy)
                return q[1] * (hz if horizontal else hy)
            quad = (k * n + j, k * n + j2, (k + 1) * n + j2, (k + 1) * n + j)
            uv = [sheet_uv(lane[sd], along_u(xs[kk], sd), across(q), width) for kk, q in ((k, a), (k, b), (k + 1, b), (k + 1, a))]
            polys.append(quad)
            uvs.append(uv)
    start = len(P.faces)
    base_v = len(P.verts)
    P.add(pts, polys, 'Rough', uvs, 50)
    for i, poly in enumerate(polys):
        P.cols[start + i] = [colr[v] for v in poly]
    for rim, deep in getattr(P, 'pocket', []):                            # mortises: four walls and a dark back
        mv = Vector(place((0, deep[0], deep[1]))) - Vector(place((0, 0, 0)))
        ids = [k * n + j for k, j in rim]
        inner = [Vector(pts[i]) + mv for i in ids]
        m = len(ids)
        s1 = len(P.faces)
        P.add([pts[i] for i in ids] + inner, [(i, i + m, (i + 1) % m + m, (i + 1) % m) for i in range(m)] + [tuple(range(m, 2 * m))], 'Rough',
              [[sheet_uv(0, u0 + q * 9, 0, 1)] * 4 for q in range(m)] + [[sheet_uv(0, u0, 0, 1)] * m], 20)
        for i in range(s1, len(P.faces)):
            P.cols[i] = [mul(tone, 0.55 if v < base_v + len(pts) + 10 ** 9 and P.verts[v] in [Vector(pts[q]) for q in ids] else 0.10) for v in P.faces[i][0]]
    P.pocket = []
    span = max(w, t) * 1.12
    for k, on in ((0, not foot), (len(xs) - 1, True)):
        if not on:
            continue
        ids = [k * n + j for j in range(n)]
        poly = tuple(range(n))
        off = (rng.uniform(-0.04, 0.04), rng.uniform(-0.04, 0.04))
        loc = [(flat(a[0], a[1]) if a[1] is not None else (math.copysign(hz, flat(a[0], 1 if a[0] in (2, 3) else -1)[0]), math.copysign(hy, flat(a[0], 1 if a[0] in (2, 3) else -1)[1])))
               for a in ring]
        uv = [sheet.tile_uv('EndR', 0.5 + off[0] + z / span, 0.5 + off[1] + y / span) for z, y in loc]
        s1 = len(P.faces)
        P.add([pts[i] for i in ids], [poly if k else poly[::-1]], 'EndR', [uv if k else uv[::-1]], 30)
        order = ids if k else ids[::-1]
        P.cols[s1] = [mul(lerp(colr[i], tone, 0.6), (0.98, 0.95, 0.90)) for i in order]
    # outward winding: test one wall face against the axis
    mid_k = len(xs) // 2
    c = sum((Vector(pts[mid_k * n + j]) for j in range(n)), Vector()) / n
    i = next(i for i, p in enumerate(polys) if p[0] // n == mid_k or p[0] // n == mid_k - 1)
    f = [Vector(pts[v]) for v in polys[i]]
    if geo._newell(f).dot(sum(f, Vector()) / 4 - c) < 0:
        for i in range(start, len(P.faces)):
            f, m_, uv, sm = P.faces[i]
            P.faces[i] = (f[::-1], m_, uv[::-1], sm)
            P.cols[i] = P.cols[i][::-1]
    return P


def sheet_uv(lane, u_px, across, width):
    from shapes import lane_uv
    return lane_uv('Rough', lane, u_px, across, width)


def mossy(seed, height, amount=1.0, wet=0.6):
    """colfn for a standing post: green and dark at the foot, ragged, more on the side away from the sun (+z)."""
    def f(x, z, y, c):
        n = float(value_noise([(x * 0.6, z, y)], 0.045, seed)[0]) * 0.5 + float(value_noise([(x * 0.6, z, y)], 0.02, seed + 1)[0]) * 0.3
        t = 1 - x / (height * (1 + 0.5 * n + 1.4 * max(0, z + y)))
        t = min(1.0, max(0.0, t * 1.5)) * amount
        c = lerp(c, tuple(v / MEAN * (1 + 0.7 * n) for v in MOSS), t * 0.85)
        return mul(c, 1 - wet * 0.55 * max(0.0, 1 - x / 0.10))
    return f


def cushions(P, half, n, seed):
    """Small moss cushions against a post's foot."""
    s1 = len(P.faces)
    for i in range(n):
        a = TAU * (i + P.rng.uniform(-0.3, 0.3)) / n + 0.4
        k = half / max(abs(math.cos(a)), abs(math.sin(a)))
        r = P.rng.uniform(0.018, 0.040)
        x, z = k * math.cos(a) * 1.02, k * math.sin(a) * 1.02
        wob = [P.rng.uniform(0.75, 1.2) for _ in range(7)]
        loft(P, [[(x + r * t * w * math.cos(TAU * j / 7), r * h, z + r * t * w * math.sin(TAU * j / 7)) for j, w in enumerate(wob)]
                 for t, h in ((1.0, 0.0), (0.90, 0.22), (0.50, 0.40))], 'Moss', (False, True), 180)
    P.tint(s1, lambda p: tuple(v / MEAN * (0.55 + 18 * p.y) for v in MOSS))


@piece('fencePost', 1600, 320, rails=list(RAILS), rail_half=[0.055, 0.0225], reach=0.2)
def fence_post(P):
    q = P.q
    half = 0.07
    up = lambda p: (p[1], p[0], p[2])                                   # local x is up; z across is the game's x, y its z
    top = lambda z, y: 1.246 - 0.16 * (y + half) + 0.05 * z
    if P.near:
        cracks = [(0, -0.28, 0.62, 1.34, 0.016, 0.0034), (0, 0.42, 0.10, 0.52, 0.010, 0.0024), (2, 0.15, 0.40, 1.35, 0.014, 0.0030),
                  (2, -0.50, -0.05, 0.60, 0.011, 0.0026), (1, 0.62, 0.60, 1.33, 0.010, 0.0024), (3, -0.66, 0.70, 1.34, 0.012, 0.0028)]
        rows = [0, 0.04, 0.11, 0.24, 0.33, 0.62, 0.76, 1.12, 1.215]
        holes = [((1, 3), h - 0.064, h + 0.064, 0.029, 0.040) for h in RAILS]
        hewn(P, up, 1.23, 2 * half, 2 * half, r=0.010, rows=rows + [1.23], cracks=cracks, base=(2, 1), rough=0.0022, bow=0.004, taper=0.035,
             holes=holes, foot=True, top=top, colfn=mossy(3, 0.20), bulges=[(0, 0.35, 0.80, 0.006, 0.022)])
    else:
        hewn(P, up, 1.23, 2 * half, 2 * half, r=0.012, rows=[0, 0.10, 0.45, 0.85, 1.215, 1.23], base=(1, 1), rough=0.002, bow=0.004, taper=0.035,
             foot=True, top=top, colfn=mossy(3, 0.20))
    # pegs that pin the rails: two on each face, one gone
    s1 = len(P.faces)
    if P.near:
        for z, sides in ((-1, (0.45, 0.98)), (1, (0.45,))):
            for y in sides:
                dome_head(P, (0.012 * z + 0.01, y + 0.004, z * (half - 0.004)), (0.1, 0.05, z), 0.0085, 'Planed', 8, 0.5)
        P.tint(s1, tuple(v / MEAN * 0.55 for v in GREYED))
        cushions(P, half, 7, 5)


def rail(P, seed, cracks, twist, bow, bulges):
    q = P.q
    L = NOMINAL
    lay = lambda p: (p[0] / L, p[1], p[2])
    f = smooth1(P.rng, 5, 1, 6)

    def paint(x, z, y, c):
        n = float(value_noise([(x * 0.25, z, y)], 0.06, seed)[0])
        top = max(0.0, z / 0.055)                                      # the upper edge is bleached, the lower one green
        c = lerp(c, (0.30 / MEAN, 0.27 / MEAN, 0.22 / MEAN), min(1, max(0, 0.30 * top + 0.22 * f(x / L))))
        c = lerp(c, tuple(v / MEAN for v in MOSS), min(0.45, max(0, 0.22 * -z / 0.055 + 0.3 * n - 0.12)))
        return mul(c, 1 - 0.35 * max(0, 1 - min(x, L - x) / 0.10))
    if P.near:
        rows = [0, 0.02, 0.10, 0.24, 0.42, 0.62, 0.84, 1.06, 1.28, 1.50, 1.72, 1.94, 2.12, 2.28, 2.38, L]
        hewn(P, lay, L, 0.11, 0.045, r=0.0075, rows=rows, cracks=cracks, base=(2, 0), rough=0.0026, bow=bow, twist=twist, colfn=paint,
             bulges=bulges, end_jag=0.0)
    else:
        hewn(P, lay, L, 0.11, 0.045, r=0.009, rows=[0, 0.5, 1.0, 1.5, 2.0, L], base=(0, 0), rough=0.002, bow=bow, twist=twist, colfn=paint)


@piece('fenceRailA', 900, 180, kind='unit', axis='x', nominal=NOMINAL, reach=0.12)
def fence_rail_a(P):
    rail(P, 11, [(0, 0.10, -0.5, 0.62, 0.012, 0.0028), (0, -0.45, 1.30, 2.9, 0.010, 0.0024), (2, 0.30, 0.45, 1.70, 0.011, 0.0026),
                 (2, -0.35, 1.75, 2.9, 0.012, 0.0028)], 0.16, 0.007, [(0, 0.25, 0.95, 0.006, 0.026), (2, -0.2, 1.50, 0.005, 0.024)])


@piece('fenceRailB', 900, 180, kind='unit', axis='x', nominal=NOMINAL, reach=0.12)
def fence_rail_b(P):
    rail(P, 23, [(0, -0.20, 0.55, 1.95, 0.012, 0.0028), (0, 0.50, 1.90, 2.9, 0.011, 0.0026), (2, 0.05, -0.5, 0.80, 0.012, 0.0028),
                 (2, -0.50, 1.10, 2.05, 0.009, 0.0022)], -0.21, 0.010, [(0, -0.4, 1.62, 0.007, 0.028), (2, 0.35, 0.55, 0.005, 0.022)])


@piece('signpost', 2500, 0, reach=0.2)
def signpost(P):
    half = 0.05
    up = lambda p: (p[1], p[0], p[2])
    cracks = [(0, 0.25, 0.9, 2.4, 0.012, 0.0028), (0, -0.45, 0.05, 0.95, 0.009, 0.0022), (2, -0.10, 0.5, 1.75, 0.012, 0.0028), (1, 0.3, 0.2, 1.3, 0.009, 0.0022),
              (3, -0.2, 1.1, 2.4, 0.010, 0.0024)]
    rows = [0, 0.05, 0.15, 0.32, 0.62, 0.95, 1.25, 1.55, 1.80, 2.05, 2.23]
    hewn(P, up, 2.23, 2 * half, 2 * half, r=0.009, rows=rows, cracks=cracks, base=(1, 1), rough=0.0014, bow=0.003, taper=0.03, foot=True,
         colour=(0.215, 0.165, 0.115), colfn=mossy(7, 0.16, 0.9))
    s1 = len(P.faces)                                                    # a low four-sided cap over the end grain
    w = 0.066
    ring = lambda h, y, r=0.006: [(a, y, b) for a, b in kit.crect(-h, -h, h, h, r)]
    loft(P, [ring(w - 0.004, 2.226), ring(w, 2.231), ring(w, 2.244), ring(w - 0.006, 2.250), ring(0.030, 2.281), ring(0.008, 2.300, 0.003)], 'Planed', (True, True), 40)
    P.tint(s1, tuple(v / MEAN for v in (0.19, 0.145, 0.10)))
    # two fingers let into the post, each pinned by two bolts, their ends cut to a point
    for y, yaw, L, sgn in ((2.085, 0.20, 0.78, 1), (1.905, -0.33, 0.70, -1)):
        m = Matrix.Translation((0, y, 0)) @ Matrix.Rotation(yaw, 4, 'Y') @ Matrix.Rotation(P.rng.uniform(-0.012, 0.012), 4, 'Z')
        back, point = 0.105, 0.085
        W = 0.140

        def place(p, m=m, sgn=sgn):
            return tuple(m @ Vector((sgn * (p[0] - back), p[1], p[2])))

        def cut(x, z, yy, L=L):
            t = max(0.0, (x - (L - point)) / point)
            return (x, z * (1 - 0.93 * t), yy)

        def paint(x, z, yy, c, f=smooth1(P.rng, 4, 1, 3)):
            t = min(1, max(0, 0.35 + 0.45 * f(x / L) + 2.2 * z))
            return lerp(c, (0.31 / MEAN, 0.27 / MEAN, 0.215 / MEAN), t * 0.7)
        rings = [0, 0.14, 0.30, 0.48, L - point - 0.012, L - point, L - point * 0.5, L]
        rings = sorted(x for x in rings if x <= L)
        board(P, place, L, W, 0.028, r=0.006, rings=rings, arc=2, mids=(3, 0), bow=0.003, colour=(0.255, 0.18, 0.115), band='Rough', end='EndP', shape=cut,
              colfn=paint, dirty_ends=0.3)
        s1 = len(P.faces)
        for face in (-1, 1):
            for dy in (-0.036, 0.036):
                dome_head(P, (0.012 * (1 if dy > 0 else -1), y + dy, face * (half * 0.975)), (0, 0, face), 0.0095, STEEL, 9, 0.55, washer=True)
        P.tint(s1, (0.45, 0.36, 0.30))
    cushions(P, half, 6, 31)
