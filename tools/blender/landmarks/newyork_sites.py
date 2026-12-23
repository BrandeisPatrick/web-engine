"""New York's second set of landmarks: eight more Midtown buildings a driver meets on the way round Times Square, built
like the first six (newyork.py: the map's parts, a lit lobby behind posts, crowns that light at night; its kit is this
file's too), on the shared pieces of towers.py. No lettering, logos or screen content.

  tower-arched-tiers   the pale slender tower on Fifth Avenue: a stack of terraced tiers, each ending in a row of tall
                       arched windows that light at night (305.1 m, the map's 23 parts)
  tower-braced-wedge   the glass wedges north of the radio hall: leaning faces behind a net of steel that carries them,
                       two peaks of different heights (320 m; the public figure)
  tower-sweep          the white slab over 42nd Street whose two long faces sweep out to the pavement in one curve, bronze
                       glass between travertine ribs (192 m)
  tower-green-tiers    the sea-green deco slab at the west end of 42nd Street: ribbon windows between terracotta bands,
                       steps on its narrow faces, a finned crown (148 m)
  tower-four-blades    the tower on the west side of the square: glass between stone piers, four stone blades that rise
                       past the roof at its corners (227 m)
  tower-dark-gold      the black brick tower on the park at 40th Street, its stepped crown and pinnacles gilded and lit
                       from below (103 m)
  tower-slim-gothic    the slim brick tower one house wide on 42nd Street: piers the whole height, a lantern of pointed
                       windows under a steep green roof between pinnacles (132 m; the block behind it 45 m, where the
                       map gives the whole outline the tower's height)
  low-marquee-hall     the radio hall on Sixth Avenue: a limestone block, a marquee round its corner with lines of neon,
                       two upright blades of light (30 m)

Every street front stands on the map's line to SHOP (newyork.py), where the game hangs its shop fronts round the square.
"""
import math

import newyork as ny
from mesh import SKIRT, Mesh, area, offset, outward, simplify
from models import GROUND, bbox_centre, edges, local, records
from shapes import loft, panel, parts, spire
from towers import box, chamfered, frame, parapet, plant, pyramid, up

NAMES = {
    'tower-arched-tiers': '520 5th Avenue',
    'tower-braced-wedge': '53 West 53',
    'tower-sweep': 'W. R. Grace Building',
    'tower-green-tiers': 'McGraw-Hill Building',
    'tower-four-blades': 'One Astor Place',
    'tower-dark-gold': 'Bryant Park Hotel',
    'tower-slim-gothic': 'Bush Tower',
    'low-marquee-hall': 'Radio City Music Hall',
}


def start():
    m = Mesh()
    m.grade = GROUND
    return m


def lit(k, hue='GlowWarm'):
    return (hue, k)


def plan(name, *pts):
    """Points of the bake frame in the landmark's own frame."""
    return [tuple(p) for p in local(pts, ORIGINS[name])]


def arched(m, e, s0, s1, y0, y1, d, mat, k0, k1, segs):
    """A lit window with a round head on edge e, d proud of it: its light k0 at the foot, k1 at the head."""
    r, c = (s1 - s0) / 2, (s0 + s1) / 2
    pts = [(s0, y0), (s1, y0)] + [(c + r * math.cos(math.pi * i / segs), y1 - r + r * math.sin(math.pi * i / segs)) for i in range(segs + 1)]
    for (sa, ya), (sb, yb), (sc, yc) in ((pts[0], pts[i], pts[i + 1]) for i in range(1, len(pts) - 1)):
        with m.shaded((k0 + k1) / 2):
            m.poly([ny.at(e, sa, d, ya), ny.at(e, sb, d, yb), ny.at(e, sc, d, yc)], mat)


# ---------------------------------------------------------------- the tiers with arched heads
def tower_arched_tiers(lod):
    """Near: a coping on every tier, arched windows a storey and a half high under it, ribs between them."""
    N, S, W, BASE = 'tower-arched-tiers', 'BrickIvory', 'TrimIvory', 9.0
    near, far = lod == 'near', lod == 'far'
    m = start()

    def mats(q, e, y0, *top):
        H = q['h']
        body = [(H - 9.4, S), (1e9, W)] if H > 60 and not far else [(H - 1.2, S), (1e9, W)]
        return ny.bands(lod, H, *ny.front(lod, e, y0, top, BASE, W), *body)

    P = parts(NAMES[N], ORIGINS[N], tol=ny.TOL[lod])
    pieces = ny.walls(m, P, mats, lod)
    ny.lobbies(m, pieces, BASE, lod, W, S, pitch=5.0)
    for q, e, y0, ta, tb in pieces:
        H = q['h']
        if far or H < 60 or e[2] < 3.5 or H - y0 < 11:
            continue
        n = max(1, round(e[2] / 4.6))
        w = e[2] / n
        for k in range(n):
            arched(m, e, k * w + w * 0.2, (k + 1) * w - w * 0.2, H - 8.6, H - 1.9, ny.LIFT[lod] * (1.0 if near else 0.4), 'GlowWarm',
                   0.5, 0.18, 8 if near else 3)
        if near:
            for k in range(n + 1):
                s = min(max(k * w, 0.35), e[2] - 0.35)
                ny.post(m, e, s - 0.35, s + 0.35, H - 9.4, H - 1.0, 0.0, 0.3, W)
            ny.coping(m, e, H - 1.0, H, W, 0.35)
    top = max(P, key=lambda q: q['h'])                 # the machine house on the top tier
    T, hx, hz, c = frame(top['ring'])
    r = box(T, hx - 1.6, hz - 1.4)
    m.wall(r, top['h'], HEIGHTS[N], W)
    m.cap(r, HEIGHTS[N], 'Roof')
    return m


# ---------------------------------------------------------------- the braced wedges
def tower_braced_wedge(lod):
    """Two wedges back to back, each a tapering box with a leaning top edge; near and mid, the net of steel on them."""
    N, G, BASE = 'tower-braced-wedge', 'GlassSmoke', 14.0
    near, far = lod == 'near', lod == 'far'
    m = start()
    ring = outward(local(records(NAMES[N])[0]['p'], ORIGINS[N]))
    low = outward(simplify(ring, ny.TOL[lod])) if far else ring
    front, back = (outward(plan(N, *p)) for p in (
        [(689.6, -604.7), (672.1, -572.7), (706.5, -554.2), (723.8, -586.0)],
        [(706.5, -623.1), (694.6, -601.9), (723.4, -585.3), (735.6, -607.3)]))
    if far:
        m.wall(low, SKIRT, BASE, 'SteelGrey')
    else:
        m.wall(low, BASE - 1.4, BASE, 'SteelGrey')
        for e in edges(low):
            if e[2] > 5:
                ny.foot(m, e, 0.0, e[2], BASE - 1.4, lod, 'SteelGrey', door=e[2] > 26, pitch=7.0)
            else:
                m.wall([e[0], e[1]], SKIRT, BASE - 1.4, 'SteelGrey', closed=False)
    m.cap(low, BASE, 'Roof')

    def wedge(ring0, top, kx, kz, ridge, shift, floors):
        """A box from BASE to `top` that shrinks to kx, kz of its plan, its top falling by `ridge` along b."""
        T, hx, hz, c = frame(ring0)
        A = [T(a * hx, b * hz) for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
        B = [T(a * hx * kx + shift[0], b * hz * kz + shift[1]) for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
        hB = [top + min(ridge, 0) if b < 0 else top - max(ridge, 0) for b in (-1, -1, 1, 1)]
        if area(A) > 0:                                # the ring runs outward (mesh.outward), whatever the frame's hand
            A, B, hB = A[::-1], B[::-1], hB[::-1]
        faces = []
        for i in range(4):
            j = (i + 1) % 4
            a, b, d, e = (A[i][0], BASE, A[i][1]), (A[j][0], BASE, A[j][1]), (B[j][0], hB[j], B[j][1]), (B[i][0], hB[i], B[i][1])
            w0, w1 = math.dist(a, b), math.dist(e, d)
            n = max(1, round(w0 / 1.5))
            u = lambda s: s / 1.5 / 8
            off = (w0 - w1) / 2
            m.face([a, b, d, e], G, [(0, BASE / 16.8), (u(n * 1.5), BASE / 16.8), (u(n * 1.5 * (off + w1) / w0), hB[j] / 16.8), (u(n * 1.5 * off / w0), hB[i] / 16.8)])
            faces.append((a, b, d, e))
        up(m, [(B[i][0], hB[i], B[i][1]) for i in range(4)], 'SteelGrey')
        if far:
            return
        for a, b, d, e in faces:                       # the net: rising diagonals both ways, and the four corners
            at3 = lambda u, v: tuple((a[k] * (1 - u) + b[k] * u) * (1 - v) + (e[k] * (1 - u) + d[k] * u) * v for k in range(3))
            nx, nz = b[2] - a[2], -(b[0] - a[0])
            L = math.hypot(nx, nz)
            g = 0.25 if near else 0.6
            mid3 = at3(0.5, 0.5)
            sgn = 1 if (mid3[0] - c[0]) * nx + (mid3[2] - c[1]) * nz > 0 else -1
            lift = lambda p: (p[0] + sgn * nx / L * g, p[1], p[2] + sgn * nz / L * g)
            width = 1.1 if near else 1.5
            def member(p, q):
                p, q = lift(p), lift(q)
                if near:
                    m.beam(p, q, width, 'SteelGrey', d=0.5)
                else:                                  # one flat strip that faces out
                    dx, dy, dz = (q[i] - p[i] for i in range(3))
                    LL = math.sqrt(dx * dx + dy * dy + dz * dz)
                    ex, ez = (b[0] - a[0]) / L, (b[2] - a[2]) / L
                    along = (dx * ex + dz * ez) / LL
                    sx, sy = dy / LL * width / 2, -along * width / 2
                    quad = [(p[0] - ex * sx, p[1] - sy, p[2] - ez * sx), (p[0] + ex * sx, p[1] + sy, p[2] + ez * sx),
                            (q[0] + ex * sx, q[1] + sy, q[2] + ez * sx), (q[0] - ex * sx, q[1] - sy, q[2] - ez * sx)]
                    (ax, ay, az), (bx, by, bz) = ([quad[1][i] - quad[0][i] for i in range(3)], [quad[2][i] - quad[0][i] for i in range(3)])
                    cx, cz = ay * bz - az * by, ax * by - ay * bx
                    m.poly(quad if cx * sgn * nx + cz * sgn * nz > 0 else quad[::-1], 'SteelGrey')
            rows = floors if near else floors // 2
            for k in range(rows):
                v0, v1 = k / rows, (k + 1) / rows
                member(at3(0.0, v0), at3(1.0, v1))
                member(at3(1.0, v0), at3(0.0, v1))
                if near:
                    member(at3(0.0, (v0 + v1) / 2), at3(0.5, v1))
                    member(at3(0.5, v0), at3(1.0, (v0 + v1) / 2))
        for i in range(4):
            j = (i + 1) % 4
            m.beam((A[i][0], BASE, A[i][1]), (B[i][0], hB[i], B[i][1]), 1.4, 'SteelGrey')
            p, q = (B[i][0], hB[i], B[i][1]), (B[j][0], hB[j], B[j][1])
            with m.shaded(0.6):                        # the peak's edge of light
                m.beam(p, q, 0.9, 'GlowWhite')

    wedge(back, 236.0, 0.5, 0.42, 34.0, (2.0, 4.0), 6)
    wedge(front, HEIGHTS[N] - (0.0 if far else 0.45), 0.2, 0.26, 26.0, (0.0, -6.0), 8)
    return m


# ---------------------------------------------------------------- the sweeping slab
def tower_sweep(lod):
    """Both long faces are one curve from the pavement to the shaft; near, ribs of travertine stand on it."""
    N, S, W, BASE = 'tower-sweep', 'TravertineRib', 'Travertine', 7.2
    near, far = lod == 'near', lod == 'far'
    m = start()
    whole = next(b for b in records(NAMES[N]) if b['h'] < 40)
    shaft = next(b for b in records(NAMES[N]) if b['h'] > 100)
    T, hx, hz, c = frame(local(whole['p'], ORIGINS[N]))
    _, _, sz, _ = frame(local(shaft['p'], ORIGINS[N]))
    H, TOP = HEIGHTS[N], 84.0
    out = lambda y: (hz - sz) * max(0.0, 1 - (y - BASE) / (TOP - BASE)) ** 2.3
    n = {'near': 14, 'mid': 6, 'far': 3}[lod]
    ys = [BASE + (TOP - BASE) * (k / n) ** 1.35 for k in range(n + 1)] + [H - 9.0]
    hx = hx - 1.6                                     # the ends stand in from the sweep's edge fins
    bays = round(2 * hx / 2.9)
    pitch = 2 * hx / bays
    tu, tv = pitch * 8, 16.0
    for sgn in (-1, 1):
        P = lambda a, y, d=0.0: (*(lambda p: (p[0], y, p[1]))(T(a, sgn * (sz + out(y) + d))),)
        v = 0.0
        for y0, y1 in zip(ys, ys[1:]):
            dv = math.hypot(y1 - y0, out(y0) - out(y1))
            a0, a1 = (-hx, hx) if sgn > 0 else (hx, -hx)
            m.face([P(a0, y0), P(a1, y0), P(a1, y1), P(a0, y1)], S,
                   [((a0 + hx) / tu, (BASE + v) / tv), ((a1 + hx) / tu, (BASE + v) / tv), ((a1 + hx) / tu, (BASE + v + dv) / tv), ((a0 + hx) / tu, (BASE + v + dv) / tv)])
            v += dv
        if near:                                       # the ribs: every second pier, 0.5 m proud, in the curve
            for k in range(0, bays + 1, 2):
                a = -hx + k * pitch
                a = min(max(a, -hx + 0.45), hx - 0.45)
                for y0, y1 in zip(ys, ys[1:]):
                    l, r = (a - 0.45, a + 0.45) if sgn > 0 else (a + 0.45, a - 0.45)
                    m.poly([P(l, y0, 0.5), P(r, y0, 0.5), P(r, y1, 0.5), P(l, y1, 0.5)], W)
                    with m.shaded(0.8):
                        m.poly([P(l, y0, -0.1), P(l, y0, 0.5), P(l, y1, 0.5), P(l, y1, -0.1)], W)
                        m.poly([P(r, y0, 0.5), P(r, y0, -0.1), P(r, y1, -0.1), P(r, y1, 0.5)], W)
        # the ends: a wall in the outline of the two curves, its edge a broad band of stone
    for sgn in (-1, 1):
        a, b = sgn * hx, sgn * (hx + 1.6)
        for y0, y1 in zip(ys, ys[1:]):
            z0, z1 = sz + out(y0), sz + out(y1)
            q = lambda aa, z, y: (lambda p: (p[0], y, p[1]))(T(aa, z))
            face = [q(b, -z0 - 0.6, y0), q(b, z0 + 0.6, y0), q(b, z1 + 0.6, y1), q(b, -z1 - 0.6, y1)]
            m.poly(face[::-1] if sgn > 0 else face, W)
            for s in (-1, 1):                          # the band's edges, that stand proud of the ribs
                f = [q(a, s * (z0 + 0.6), y0), q(b, s * (z0 + 0.6), y0), q(b, s * (z1 + 0.6), y1), q(a, s * (z1 + 0.6), y1)]
                m.poly(f if s * sgn > 0 else f[::-1], W)
                if near:
                    f = [q(a, s * (z0 + 0.6), y0), q(a, s * z0, y0), q(a, s * z1, y1), q(a, s * (z1 + 0.6), y1)]
                    with m.shaded(0.75):
                        m.poly(f if s * sgn < 0 else f[::-1], W)
        if near:                                       # a tall slot of glass down the middle of each end
            e = (T(b, 3.0), T(b, -3.0)) if sgn > 0 else (T(b, -3.0), T(b, 3.0))
            r = outward([T(b + sgn * 0.12, -3.0), T(b + sgn * 0.12, 3.0), T(b - sgn, 3.0), T(b - sgn, -3.0)])
            m.wall(r, BASE + 4, H - 14.0, 'GlassSmoke')
    top = box(T, hx + 1.6, sz + 0.6)
    m.wall(top, H - 9.0, H, W)
    if not far:
        m.wall(offset(top, ny.LIFT[lod]), H - 7.6, H - 6.4, 'SteelBlack')
        parapet(m, top, H - 2.0, H, W, 0.9, lod)
        plant(m, T, hx - 14.0, sz - 5.0, H - 2.0, 1.8, 'SteelGrey')
    else:
        m.cap(top, H, 'Roof')
    base = box(T, hx + 1.6, hz)
    es = edges(base)
    if far:
        m.wall(base, SKIRT, BASE, W)
    else:
        for e in es:
            ny.foot(m, e, 0.0, e[2], BASE, lod, W, door=e[2] > 45, pitch=pitch * 3, light=0.3)
    m.cap(base, BASE, 'Roof')
    return m


# ---------------------------------------------------------------- the sea-green tiers
def tower_green_tiers(lod):
    N, G, W, BASE = 'tower-green-tiers', 'TerracottaSea', 'TrimSea', 7.0
    near, far = lod == 'near', lod == 'far'
    m = start()
    TOP = 148.0

    def mats(q, e, y0, *top):
        H = q['h']
        if H >= TOP - 11:                              # the crown: bands of green with a line of light between them
            body = [(TOP - 12.0, G), (TOP - 9.0, W), (TOP - 8.0, lit(0.35)), (TOP - 5.0, W), (TOP - 4.0, lit(0.35)), (1e9, W)] if H >= TOP \
                else [(H - 2.0, G), (H - 1.2, lit(0.4)), (1e9, W)]
        else:
            body = [(H - 1.4, G), (1e9, W)]
        return ny.bands(lod, H, *ny.front(lod, e, y0, top, BASE, 'SteelBlack'), *body)

    P = parts(NAMES[N], ORIGINS[N], tol=ny.TOL[lod])
    pieces = ny.walls(m, P, mats, lod)
    ny.lobbies(m, pieces, BASE, lod, 'SteelBlack', G, pitch=6.0, light=0.3)
    for q, e, y0, ta, tb in pieces if near else ():
        H = q['h']
        if e[2] < 2.5 or H - max(y0, 0) < 3:
            continue
        ny.coping(m, e, H - 1.4 if H < TOP else H - 1.0, H, W, 0.3)
        y = 30.4                                       # a fine course of stone every eighth floor
        while y < H - 12 and e[2] > 8:
            if y > y0 + 2:
                ny.post(m, e, 0.0, e[2], y, y + 0.35, 0.0, 0.25, W, top=True, under=True)
            y += 30.4
        if H >= TOP - 1:                               # the crown's upright fins
            k = max(2, round(e[2] / 3.2))
            for i in range(1, k):
                s = e[2] * i / k
                ny.post(m, e, s - 0.2, s + 0.2, TOP - 12.0, TOP - 1.0, 0.0, 0.5, W, top=True)
    q = max(P, key=lambda p: p['h'])                   # the machine house, a slab of the same green
    T, hx, hz, c = frame(q['ring'])
    r = box(T, hx * 0.55, hz * 0.6)
    m.wall(r, TOP, HEIGHTS[N], W)
    m.cap(r, HEIGHTS[N], 'Roof')
    return m


# ---------------------------------------------------------------- the four blades
def tower_four_blades(lod):
    N, G, S, W, BASE = 'tower-four-blades', 'GlassSmoke', 'StonePier', 'StonePierTrim', 9.0
    near, far = lod == 'near', lod == 'far'
    m = start()

    def mats(q, e, y0, *top):
        H = q['h']
        if q['r'] == 'skillion':                       # a blade: stone, its slanting edge lit
            body = [(1e9, W)]
        elif H > 210:                                  # the core and the ring round the crown
            body = [(H - 6.0, S), (H - 5.0, lit(0.45, 'GlowWhite')), (1e9, W)]
        elif H > 100:                                  # the shaft: glass on its broad faces, stone on its corners' returns
            body = [(H - 3.0, G if e and e[2] > 12 else S), (1e9, W)]
        else:
            body = [(H - 1.4, S), (1e9, W)]
        return ny.bands(lod, H, *ny.front(lod, e, y0, top, BASE, W), *body)

    P = parts(NAMES[N], ORIGINS[N], lambda b: not (far and 24 < b['h'] < 30), tol=ny.TOL[lod])
    pieces = ny.walls(m, P, mats, lod)
    ny.lobbies(m, pieces, BASE, lod, W, S, pitch=8.0)
    for q, e, y0, ta, tb in pieces:
        H = q['h']
        if near and e[2] > 5 and q['r'] != 'skillion' and H - max(y0, 0) > 2:
            ny.coping(m, e, H - 1.2, H, W, 0.3)
            if H > 100 and e[2] > 12:                  # stone piers up the glass
                lo = max(y0, BASE)
                k = max(2, round(e[2] / 6.0))
                for i in range(1, k):
                    s = e[2] * i / k
                    if H - 4 - lo > 20:
                        ny.post(m, e, s - 0.7, s + 0.7, lo, H - 3.0, 0.0, 0.6, W, top=True)
        elif lod == 'mid' and 100 < H < 210 and e[2] > 12 and H - max(y0, BASE) > 24:
            k = max(2, round(e[2] / 9.0))
            for i in range(1, k):
                s = e[2] * i / k
                panel(m, e, s - 0.8, s + 0.8, max(y0, BASE), H - 3.0, ny.LIFT[lod], W, sides=False)
    if not far:                                        # the mast of lamps between the blades
        core = next(q for q in P if q['h'] == 216.0 and q['lo'] == 0)
        T, hx, hz, c = frame(core['ring'])
        plant(m, T, hx * 0.5, hz * 0.4, 216.0, 5.0, 'SteelGrey')
    return m


# ---------------------------------------------------------------- the black and gold tower
def tower_dark_gold(lod):
    N, S, W, AU, BASE = 'tower-dark-gold', 'BrickBlack', 'TrimBlack', 'GiltTrim', 7.0
    near, far = lod == 'near', lod == 'far'
    m = start()
    SHOULDER = 84.0
    P = parts(NAMES[N], ORIGINS[N], tol=ny.TOL[lod])
    P = [q for q in P if q['h'] - q['lo'] > 2]         # the thin gilt strips are courses here
    main = max(P, key=lambda q: q['h'])
    main['h'], main['top'] = SHOULDER, lambda p: SHOULDER

    def mats(q, e, y0, *top):
        H = q['h']
        body = [(H - 2.2, S), (H - 1.2, lit(0.5)), (1e9, AU)] if H > 60 else [(H - 1.0, S), (1e9, AU if H < 28 else W)]
        return ny.bands(lod, H, *ny.front(lod, e, y0, top, BASE, 'TrimBlack'), *body)

    pieces = ny.walls(m, P, mats, lod)
    ny.lobbies(m, pieces, BASE, lod, W, S, pitch=5.0, light=0.32)
    for q, e, y0, ta, tb in pieces if near else ():
        H = q['h']
        if e[2] < 1.2 or H - max(y0, 0) < 2:
            continue
        ny.coping(m, e, H - 1.2 if H > 60 else H - 1.0, H, AU if H > 60 or H < 28 else W, 0.3)
        lo = max(y0, BASE if y0 <= 0 else y0)
        if e[2] > 3 and H - 2.2 - lo > 6:
            ny.piers(m, e, lo, H - 2.2, S, d=0.3)
    T, hx, hz, c = frame(main['ring'])
    tiers = [(hx - 1.5, hz - 1.0, SHOULDER, 91.0), (hx - 3.4, hz - 2.2, 91.0, 96.5), (hx - 5.2, hz - 3.4, 96.5, 100.0)]
    for i, (ax, az, y0, y1) in enumerate(tiers if not far else [tiers[0], (hx - 4.2, hz - 2.8, 91.0, 100.0)]):
        r = box(T, ax, az) if far else chamfered(T, ax, az, 1.2)
        m.wall(r, y0, y1 - 1.6, S if i == 0 else W)
        with m.shaded(0.42):
            m.wall(r, y1 - 1.6, y1 - 0.8, 'GlowWarm')
        m.wall(r, y1 - 0.8, y1, AU)
        m.cap(r, y1, 'Roof')
        if near:
            m.ledge(r, y1 - 0.8, y1, 0.3, AU)
        if not far:                                    # gilt pinnacles on every side of the tier, floodlit
            for sa, sb in ((-1, -1), (1, -1), (1, 1), (-1, 1)) + (((-0.33, -1), (0.33, -1), (0.33, 1), (-0.33, 1), (-1, 0), (1, 0)) if near else ()):
                p = 0.55 if near else 0.8
                a, b = sa * (ax - p * (1 if abs(sa) == 1 else 0)), sb * (az - p)
                if abs(sa) == 1 and abs(sb) == 1:
                    a, b = sa * (ax - 1.0), sb * (az - 1.0)
                rr = box(T, p, p, a, b)
                m.wall(rr, y1 - 3.2, y1 + 1.0, AU)
                pyramid(m, rr, y1 + 1.0, y1 + 3.0, AU)
    r = box(T, hx - 7.0, hz - 4.6)
    m.wall(r, 100.0, HEIGHTS[N] - 0.8, W)
    m.wall(r, HEIGHTS[N] - 0.8, HEIGHTS[N], AU)
    m.cap(r, HEIGHTS[N], 'Roof')
    return m


# ---------------------------------------------------------------- the slim gothic tower
def tower_slim_gothic(lod):
    N, S, W, BASE = 'tower-slim-gothic', 'BrickBuff', 'TrimBuff', 8.0
    near, far = lod == 'near', lod == 'far'
    m = start()
    shaft = outward(plan(N, (88.6, 138.6), (101.8, 145.9), (87.8, 171.2), (74.6, 163.9)))
    rear = outward(plan(N, (87.8, 171.2), (72.3, 199.0), (46.0, 184.3), (54.4, 169.0), (56.9, 170.4), (62.7, 159.9), (66.8, 162.2),
                        (67.9, 160.2), (74.6, 163.9)))
    flat = lambda h: (lambda p, h=h: h)
    P = [dict(ring=shaft, h=108.0, lo=0.0, top=flat(108.0), m=None, r=None), dict(ring=rear, h=45.0, lo=0.0, top=flat(45.0), m=None, r=None)]
    for q in P if ny.TOL[lod] else ():
        q['ring'] = outward(simplify(q['ring'], ny.TOL[lod]))

    def mats(q, e, y0, *top):
        H = q['h']
        body = [(H - 8.0, S), (H - 7.0, W), (H - 2.0, S), (1e9, W)] if H > 100 and not far else [(H - 1.4, S), (1e9, W)]
        return ny.bands(lod, H, *ny.front(lod, e, y0, top, BASE, W), *body)

    pieces = ny.walls(m, P, mats, lod)
    ny.lobbies(m, pieces, BASE, lod, W, S, pitch=5.0, light=0.28)
    for q, e, y0, ta, tb in pieces if near else ():
        H, lo = q['h'], max(y0, BASE if y0 <= 0 else y0)
        if e[2] < 3:
            continue
        ny.coping(m, e, H - 1.4, H, W, 0.35)
        if H > 100:                                    # the piers run the whole height, the corners' broader
            ny.piers(m, e, lo, H - 2.0, S, d=0.45)
            for s in (0.0, e[2] - 1.2):
                ny.post(m, e, s, s + 1.2, lo, H + 1.0, 0.0, 0.7, W, top=True)
    T, hx, hz, c = frame(shaft)
    if hx > hz:                                        # the lantern: set in, tall pointed windows lit from inside
        ax, az = hx - 2.6, hz - 1.6
    else:
        ax, az = hx - 1.6, hz - 2.6
    r = box(T, ax, az) if far else chamfered(T, ax, az, 1.6)
    m.wall(r, 108.0, 119.0, W)
    for e in edges(r):
        if e[2] < 3:
            continue
        n = max(1, round(e[2] / 3.2))
        w = e[2] / n
        if far:
            ny.glow(m, e, w * 0.2, e[2] - w * 0.2, 109.5, 116.5, ny.LIFT['near'], 'GlowWarm', 0.4, 0.2)
            continue
        for k in range(n):
            s0, s1 = k * w + w * 0.18, (k + 1) * w - w * 0.18
            for sa, ya, sb, yb, sc, yc in ((s0, 109.4, s1, 109.4, s1, 114.6), (s0, 109.4, s1, 114.6, s0, 114.6), (s0, 114.6, s1, 114.6, (s0 + s1) / 2, 117.4)):
                with m.shaded(0.45 if ya < 114 else 0.25):
                    m.poly([ny.at(e, sa, 0.12, ya), ny.at(e, sb, 0.12, yb), ny.at(e, sc, 0.12, yc)], 'GlowWarm')
        if near:
            for k in range(n + 1):
                s = min(max(k * w, 0.3), e[2] - 0.3)
                ny.post(m, e, s - 0.3, s + 0.3, 108.0, 119.0, 0.0, 0.4, W, top=True)
            ny.coping(m, e, 118.2, 119.0, W, 0.3)
    ridge = box(T, max(0.4, ax - 3.4), max(0.4, az - 3.4))
    foot = box(T, ax, az)
    loft(m, foot, 119.0, ridge, 129.0, 'RoofVerdigris')
    m.cap(ridge, 129.0, 'Roof')
    if not far:
        m.cap(r, 119.0, 'Roof')
        for sa in (-1, 1):                             # a pinnacle on every corner of the shaft
            for sb in (-1, 1):
                rr = box(T, 0.75, 0.75, sa * (hx - 0.9), sb * (hz - 0.9))
                m.wall(rr, 108.0, 115.0, W)
                pyramid(m, rr, 115.0, 121.0, W)
    spire(m, c, 129.0, HEIGHTS[N], 0.35, 4, 'SteelGrey')
    return m


# ---------------------------------------------------------------- the radio hall
def low_marquee_hall(lod):
    """The avenue's front is the edge that looks west; the marquee runs along it and round the corner into 50th Street."""
    N, S, W = 'low-marquee-hall', 'LimestoneSlab', 'LimestoneTrimNY'
    near, far = lod == 'near', lod == 'far'
    m = start()
    ring = outward(local(records(NAMES[N])[0]['p'], ORIGINS[N]))
    H, BASE, MQ = 28.0, 7.2, (6.9, 9.3)
    west = min(edges(ring), key=lambda e: e[4][0])
    south = max(edges(ring), key=lambda e: e[4][1])
    corner_at_end = math.dist(west[1], south[0]) < 1.0      # which end of the west front the south front starts from
    for e in edges(ring):
        if far:
            m.wall([e[0], e[1]], SKIRT, BASE, W, closed=False)
        else:
            ny.foot(m, e, 0.0, e[2], BASE, lod, W, door=False, pitch=6.0, light=0.42 if e in (west, south) else 0.1)
        flank = e not in (west, south)
        m.wall([e[0], e[1]], BASE, 10.0, W, closed=False)
        m.wall([e[0], e[1]], 10.0, H - 3.0, W if flank else S, closed=False)
        m.wall([e[0], e[1]], H - 3.0, H, W, closed=False)
        if near:
            ny.coping(m, e, H - 0.8, H, W, 0.3)
            if not flank:
                ny.piers(m, e, 10.0, H - 3.0, S, d=0.3)
    m.cap(ring, H, 'Roof')
    T, hx, hz, c = frame(ring)
    plant(m, T, hx * 0.62, hz * 0.55, H, HEIGHTS[N] - H, W)                    # the stage house

    def marquee(e, s0, s1):
        d = 3.4
        if far:
            ny.post(m, e, s0, s1, *MQ, 0.0, d, 'SteelBlack', top=True)
            ny.glow(m, e, s0, s1, *MQ, d + 0.05, 'ScreenA', 0.4)
            return
        ny.post(m, e, s0, s1, *MQ, 0.0, d, 'SteelBlack', top=True)
        with m.shaded(0.4):                            # the lamps under it
            m.poly([ny.at(e, s0, 0.0, MQ[0]), ny.at(e, s1, 0.0, MQ[0]), ny.at(e, s1, d, MQ[0]), ny.at(e, s0, d, MQ[0])], 'GlowWarm')
        for i, (hue, y0, y1) in enumerate((('ScreenA', 0.15, 0.45), ('ScreenB', 0.65, 0.85), ('GlowWarm', 1.05, 1.75), ('ScreenB', 1.95, 2.1), ('ScreenA', 2.15, 2.35))):
            if near or i in (0, 2, 4):
                ny.glow(m, e, s0, s1, MQ[0] + y0, MQ[0] + y1, d + ny.LIFT[lod] * (1.0 if near else 0.3), hue, 0.5)

    k = 16.0                                           # how far it runs along 50th Street
    marquee(west, 0.0, west[2])
    marquee(south, *((0.0, k) if corner_at_end else (south[2] - k, south[2])))
    if corner_at_end:
        square = [ny.at(west, west[2], d) for d in (0.0, 3.4)] + [ny.at(south, 0.0, 3.4)]
        turn = [ny.at(west, west[2] + 3.4, 3.4)]
    else:
        square = [ny.at(west, 0.0, d) for d in (0.0, 3.4)] + [ny.at(south, south[2], 3.4)]
        turn = [ny.at(west, -3.4, 3.4)]
    r = outward([(p[0], p[2]) for p in (square[0], square[1], turn[0], square[2])])
    with m.shaded(0.45):
        m.wall(r, MQ[0], MQ[1], 'ScreenA')
    m.cap(r, MQ[1], 'SteelBlack')
    with m.shaded(0.4):
        m.cap(r, MQ[0], 'GlowWarm', up=False)

    def blade(e, s, y0, y1, d1):
        """An upright sign that stands out from the wall: dark metal, three lines of neon down each side."""
        a, b, L, mid, o = e
        ex, ez = (b[0] - a[0]) / L, (b[1] - a[1]) / L
        ny.post(m, e, s - 0.6, s + 0.6, y0, y1, 0.0, d1, 'SteelBlack', top=True, under=True)
        ny.glow(m, e, s - 0.4, s + 0.4, y0 + 0.3, y1 - 0.3, d1 + 0.06, 'ScreenA', 0.55)
        for sgn in (-1, 1):
            f = lambda d, y, g: tuple(x + sgn * g * w for x, w in zip(ny.at(e, s + sgn * 0.6, d, y), (ex, 0.0, ez)))
            lines = ((0.4, 0.75, 'ScreenB'), (1.0, d1 - 1.0, 'GlowWarm'), (d1 - 0.7, d1 - 0.35, 'ScreenA')) if not far else ((0.4, d1 - 0.3, 'ScreenA'),)
            for d0, d2, hue in lines:
                q = [f(d0, y0 + 0.5, 0.06), f(d2, y0 + 0.5, 0.06), f(d2, y1 - 0.5, 0.06), f(d0, y1 - 0.5, 0.06)]
                with m.shaded(0.45):
                    m.poly(q[::-1] if sgn > 0 else q, hue)

    for s in (3.0, west[2] - 3.0):
        blade(west, s, 10.2, 27.4, 3.0)
    if near:                                           # tall windows over the marquee, lit; three round plaques on the flank
        n = 5
        for i in range(n):
            s = west[2] * (i + 1.5) / (n + 2)
            ny.glow(m, west, s - 1.6, s + 1.6, 12.0, 23.0, 0.42, 'GlowWarm', 0.3, 0.12)
            for x in (s - 1.7, s, s + 1.7):
                panel(m, west, x - 0.12, x + 0.12, 12.0, 23.0, 0.55, 'SteelBlack', sides=False)
    elif not far:
        ny.glow(m, west, west[2] * 0.2, west[2] * 0.8, 12.0, 23.0, 0.3, 'GlowWarm', 0.2, 0.08)
    return m


# ---------------------------------------------------------------- the table
HEIGHTS = {'tower-arched-tiers': 309.5, 'tower-braced-wedge': 320.0, 'tower-sweep': 192.0, 'tower-green-tiers': 152.0,
           'tower-four-blades': 227.0, 'tower-dark-gold': 103.0, 'tower-slim-gothic': 132.0, 'low-marquee-hall': 30.0}
ORIGINS = {
    'tower-arched-tiers': bbox_centre(NAMES['tower-arched-tiers'], lambda b: b['h'] > 60),
    'tower-braced-wedge': bbox_centre(NAMES['tower-braced-wedge']),
    'tower-sweep': bbox_centre(NAMES['tower-sweep']),
    'tower-green-tiers': bbox_centre(NAMES['tower-green-tiers'], lambda b: b['h'] > 100),
    'tower-four-blades': bbox_centre(NAMES['tower-four-blades'], lambda b: b['h'] > 200),
    'tower-dark-gold': bbox_centre(NAMES['tower-dark-gold'], lambda b: b['h'] > 100),
    'tower-slim-gothic': bbox_centre(NAMES['tower-slim-gothic']),
    'low-marquee-hall': bbox_centre(NAMES['low-marquee-hall']),
}
_BUILD = {'tower-arched-tiers': tower_arched_tiers, 'tower-braced-wedge': tower_braced_wedge, 'tower-sweep': tower_sweep,
          'tower-green-tiers': tower_green_tiers, 'tower-four-blades': tower_four_blades, 'tower-dark-gold': tower_dark_gold,
          'tower-slim-gothic': tower_slim_gothic, 'low-marquee-hall': low_marquee_hall}
_TALL = ('tower-arched-tiers', 'tower-green-tiers', 'tower-four-blades', 'tower-dark-gold')
LANDMARKS = {n: dict(replaces=NAMES[n], height=HEIGHTS[n], kind='tower', build=_BUILD[n],
                     origin_is="centre of the bounding box of the tower's tall parts" if n in _TALL else "centre of the footprint's bounding box")
             for n in NAMES}
PICTURES = {'tower-sweep': (0.4, 0.9), 'low-marquee-hall': (-0.95, -0.3)}
