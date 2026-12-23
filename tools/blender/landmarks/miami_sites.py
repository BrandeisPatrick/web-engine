"""Miami's second set of landmarks (miami.py merges its tables): five towers of the island's south and west shores, two
more hotels of Ocean Drive and its villa, each built from code at three levels inside its baked footprint
(samples/public/miami/map/city.json), on miami.py's walls (floors: balconies behind real rails; storeys: the stucco
tile's windows opened) and rules (nothing within LIFT of what it stands before; no lettering, only bands and tubes).

  tower-sail          the slim white tower beside the oval one on the beach: two white walls rise past its roof as sails
  tower-steps         the wide curved tower on the bay in three heights, highest in the middle, under flat white crowns
  tower-disc          the curved bay tower with a broad flat disc on columns over its glass penthouse
  tower-gateway       two towers on one long foot of parking decks in the north-west, a lower glass link between them
  tower-coral         the coral-coloured slab on the marina, its middle raised through the roof between two fins
  low-deco-trio       Ocean Drive's hotel of three fluted piers: rounded corners, eyebrows, a green neon line up each
  low-deco-tee        the small hotel whose sign is an upright and a crossbar in blue neon over the porch
  low-villa           the Mediterranean villa behind its wall: arches, tiled roofs, a round lookout with a copper dome

Heights are the map's but for the villa, whose record gives 27 m; its house has three floors.
"""
import math

from materials import STUCCO
from mesh import Mesh, RECESS, SKIRT, SOFFIT, hull, offset, outward, simplify
from miami import (LIFT, LOBBY, at, decks, fillet, floors, hip, lid, lobby, middle, quad, row_uv, storeys, walk)
from models import GROUND, bbox_centre, edges, inside, local, records
from shapes import scaled
from towers import box, canopy, frame, parapet, plant

NAMES = {
    'tower-sail': 'Continuum at South Beach II',
    'tower-steps': 'Murano Grande at Portofino',
    'tower-disc': 'Murano',
    'tower-gateway': 'The Waverly',
    'tower-coral': 'The Yacht Club',
    'low-deco-trio': 'The Carlyle',
    'low-deco-tee': 'The Colony Hotel',
    'low-villa': 'The Villa Casa Casuarina',
}
ORIGINS = {n: bbox_centre(NAMES[n]) for n in NAMES}
WHITE = 'TrimWhite'


def ring_of(name, tol=0.2):
    return outward(simplify(outward(local(records(NAMES[name])[0]['p'], ORIGINS[name])), tol))


def start(grade=GROUND):
    m = Mesh()
    m.grade = grade
    return m


def clip(ring, p, n):
    """The part of the ring on the side of the line through p that n points to (one line, one piece)."""
    out, f = [], lambda q: (q[0] - p[0]) * n[0] + (q[1] - p[1]) * n[1]
    for a, b in zip(ring, ring[1:] + ring[:1]):
        fa, fb = f(a), f(b)
        if fa >= 0:
            out.append(a)
        if fa * fb < 0:
            t = fa / (fa - fb)
            out.append((a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t))
    return outward([q for q, r in zip(out, out[1:] + out[:1]) if math.dist(q, r) > 0.05])


def disc(m, ring, y0, y1, mat, under=0.6):
    """A flat plate over the ring: its edge, its top, its underside."""
    m.wall(ring, y0, y1, mat)
    m.cap(ring, y1, 'Roof')
    with m.shaded(under):
        m.cap(ring, y0, mat, up=False)


# ---------------------------------------------------------------- the towers
def tower_sail(lod):
    near, far = lod == 'near', lod == 'far'
    m, H = start(), HEIGHTS['tower-sail']
    ring = ring_of('tower-sail')
    E = edges(ring)
    long = sorted(range(len(E)), key=lambda k: -E[k][2])[:2]
    kinds = ['b' if e[2] > 6 else 'g' if e[2] > 2.5 else 'p' for e in E]
    TOP, N = 121.6, 37
    lobby(m, ring, LOBBY, lod, WHITE)
    floors(m, ring, kinds, LOBBY, N, (TOP - LOBBY) / N, lod, 'BalconyWhite', WHITE, pier=0.9)
    m.cap(ring, TOP, 'Roof')
    for k in long:                                             # the sails: a wall on past the roof over each long side
        a, b = at(E[k], 0), at(E[k], E[k][2])
        r = outward([a, b, at(E[k], E[k][2], 0.6), at(E[k], 0, 0.6)])
        m.wall(r, TOP, H, WHITE)
        m.cap(r, H, WHITE)
        if near:                                               # held by ribs from the penthouse
            for j in range(1, 6):
                s = E[k][2] * j / 6
                p, q = at(E[k], s, 0.6), at(E[k], s, 5.0)
                m.poly([(p[0], TOP, p[1]), (q[0], TOP, q[1]), (p[0], H - 1.0, p[1])], WHITE)
                m.poly([(q[0], TOP, q[1]), (p[0], TOP, p[1]), (p[0], H - 1.0, p[1])], WHITE)
    c = middle(ring)
    pent = outward(simplify(scaled(ring, 0.66, c), 1.5))
    m.wall(pent, TOP, TOP + 4.4, 'GlazeAqua', fit=True)
    disc(m, outward(simplify(scaled(ring, 0.8, c), 1.0 if near else 3.0)), TOP + 4.4, TOP + 5.0, WHITE)
    return m


def tower_steps(lod):
    near, far = lod == 'near', lod == 'far'
    m, H = start(), HEIGHTS['tower-steps']
    ring = ring_of('tower-steps', 3.0 if far else 0.9)
    T, hx, hz, c = frame(ring)
    u = (T(1, 0)[0] - T(0, 0)[0], T(1, 0)[1] - T(0, 0)[1])     # along the tower
    F, tops = 3.2, (92.0, 121.0, 104.8)
    cut = (T(-hx * 0.36, 0), T(hx * 0.36, 0))
    back = (-u[0], -u[1])
    W, M_, X = clip(ring, cut[0], back), clip(clip(ring, cut[0], u), cut[1], back), clip(ring, cut[1], u)
    lobby(m, ring, LOBBY, lod, WHITE)
    for r, top in ((W, tops[0]), (M_, tops[1]), (X, tops[2])):
        n = round((top - LOBBY - 2.6) / F)
        y1 = LOBBY + n * F
        kinds = []
        for e in edges(r):
            joint = min(abs((e[3][0] - q[0]) * u[0] + (e[3][1] - q[1]) * u[1]) for q in cut) < 0.3 and abs(e[4][0] * u[0] + e[4][1] * u[1]) > 0.9
            kinds.append(None if joint else 'b' if e[2] > 2.4 else 'p')
        floors(m, r, kinds, LOBBY, n, F, lod, 'BalconyWhite', WHITE)
        m.wall(r, y1, top, WHITE)                              # its crown: a plain band, the roof behind it
        parapet(m, r, top - 1.6, top, WHITE, 0.6, lod)
        if near:
            m.ledge(r, y1 - 0.15, y1 + 0.35, 0.3, WHITE, over=False)
    for q, side_, top in ((cut[0], back, tops[0]), (cut[1], u, tops[2])):    # the middle's flanks over its neighbours
        e = next(e for e in edges(M_) if e[4][0] * side_[0] + e[4][1] * side_[1] > 0.9 and
                 abs((e[3][0] - q[0]) * u[0] + (e[3][1] - q[1]) * u[1]) < 0.3)
        quad(m, e, 0, e[2], top - 1.6, tops[1] - 2.0, WHITE)
    mid = middle(M_)
    pent = outward(simplify(scaled(M_, 0.6, mid), 1.5))
    m.wall(pent, tops[1] - 1.6, H - 0.7, 'GlazeAqua', fit=True)
    disc(m, outward(simplify(scaled(M_, 0.78, mid), 1.0 if near else 3.0)), H - 0.7, H, WHITE)
    if near:
        for r, y in ((W, tops[0]), (X, tops[2])):
            q = middle(r)
            m.box(q[0], q[1], 12.0, 9.0, y - 1.6, y + 2.4, WHITE, top='Roof')
    return m


def tower_disc(lod):
    near, far = lod == 'near', lod == 'far'
    m, H = start(), HEIGHTS['tower-disc']
    ring = ring_of('tower-disc', 2.5 if far else 0.7)
    c = middle(ring)
    TOP, N, BAND = 110.6, 32, 4.6
    kinds = ['b' if e[2] > 2.6 else 'p' for e in edges(ring)]
    lobby(m, ring, LOBBY, lod, WHITE)
    floors(m, ring, kinds, LOBBY, N, (TOP - BAND - LOBBY) / N, lod, 'BalconyAqua', WHITE)
    m.wall(ring, TOP - BAND, TOP, WHITE)
    parapet(m, ring, TOP - 1.2, TOP, WHITE, 0.6, lod)
    if near:
        m.ledge(ring, TOP - BAND - 0.15, TOP - BAND + 0.4, 0.35, WHITE, over=False)
    pent = outward(simplify(scaled(hull(ring), 0.62, c), 1.0 if near else 3.0))
    m.wall(pent, TOP - 1.2, H - 1.1, 'GlazeAqua', fit=True)
    plate = outward(simplify(scaled(hull(ring), 0.9, c), 0.6 if near else 1.5 if not far else 4.0))
    disc(m, plate, H - 1.1, H, WHITE)
    if not far:
        for p in walk(scaled(plate, 0.93, c), 14 if near else 10):
            if inside(p, ring):
                m.beam((p[0], TOP - 1.2, p[1]), (p[0], H - 1.1, p[1]), 0.7, WHITE)
        rim = offset(plate, -0.8)                              # lit from below along its edge
        for k in range(len(plate)):
            a, b, a1, b1 = plate[k], plate[(k + 1) % len(plate)], rim[k], rim[(k + 1) % len(plate)]
            y = H - 1.1 - LIFT
            m.poly([(a[0], y, a[1]), (a1[0], y, a1[1]), (b1[0], y, b1[1]), (b[0], y, b[1])], 'GlowWhite')
    return m


def tower_gateway(lod):
    near, far = lod == 'near', lod == 'far'
    m, H = start(), HEIGHTS['tower-gateway']
    ring = ring_of('tower-gateway')
    T, hx, hz, c = frame(ring)
    x0 = hx - 0.2
    FOOT, BAND = 13.0, 20.0
    # the foot: parking decks between solid corners, a planted roof
    for e in edges(ring):
        if far or e[2] < 25:
            quad(m, e, 0, e[2], SKIRT, FOOT, 'ConcreteDark' if far and e[2] > 25 else WHITE)
        else:
            quad(m, e, 0, 6.0, SKIRT, FOOT, WHITE)
            quad(m, e, e[2] - 6.0, e[2], SKIRT, FOOT, WHITE)
            decks(m, e, 6.0, e[2] - 6.0, FOOT, 4, lod, WHITE)
    m.wall(ring, FOOT, BAND, WHITE)
    parapet(m, ring, BAND - 1.2, BAND, WHITE, 0.6, lod)
    y0, F = BAND - 1.2, 3.08
    w, d = 21.0, hz - 2.6                                      # half sizes of the two towers
    top = H - 4.0
    for sgn in (-1, 1):
        r = box(T, w, d, sgn * (x0 - w - 3.4), 0.0)
        n = round((top - y0) / F)
        ends = lambda e: abs(e[4][0] * (T(1, 0)[0] - T(0, 0)[0]) + e[4][1] * (T(1, 0)[1] - T(0, 0)[1])) > 0.9
        kinds = ['g' if ends(e) else 'b' for e in edges(r)]    # the sides that face east and west are glazed
        floors(m, r, kinds, y0, n, (top - y0) / n, lod if lod != 'far' else 'mid', 'BalconyWhite', WHITE, pier=2.4)
        m.wall(r, top, top + 1.4, WHITE)
        parapet(m, r, top, top + 1.4, WHITE, 0.6, lod)
        cx = sgn * (x0 - w - 3.4)
        crown = box(T, w * 0.62, d * 0.55, cx, 0.0)            # the plant behind a white frame
        m.wall(crown, top, H - 0.8, 'GlazeSand' if not far else WHITE, fit=True)
        disc(m, box(T, w * 0.72, d * 0.65, cx, 0.0), H - 0.8, H, WHITE)
        if near:
            m.ledge(r, top - 0.2, top + 0.3, 0.3, WHITE, over=False)
    link = box(T, x0 - 2 * w - 3.4, d * 0.5)                   # the link: glass, lower, set back
    m.wall(link, y0, 84.0, 'GlazeAqua', fit=True)
    m.cap(link, 84.0, 'Roof')
    if near:
        for y in range(31, 84, 11):
            m.ledge(link, y, y + 0.5, 0.35, WHITE)
        plant(m, T, 5.0, 4.0, 84.0, 3.0, WHITE)
        for sgn in (-1, 1):                                    # the pool deck's pergolas
            r = box(T, 9.0, 3.0, sgn * 14.0, -hz + 6.0)
            disc(m, r, y0 + 2.9, y0 + 3.15, WHITE)
            for p in r:
                m.beam((p[0] * 0.98, y0, p[1] * 0.98), (p[0] * 0.98, y0 + 2.9, p[1] * 0.98), 0.3, WHITE)
    return m


def tower_coral(lod):
    near, far = lod == 'near', lod == 'far'
    m, H = start(), HEIGHTS['tower-coral']
    ring = ring_of('tower-coral')
    E = edges(ring)
    C = 'TrimCoral'
    TOP, N = 96.8, 29
    kinds = ['b' if e[2] > 30 else 's' for e in E]
    lobby(m, ring, LOBBY, lod, C)
    floors(m, ring, kinds, LOBBY, N, (TOP - LOBBY) / N, lod, 'BalconyCoral', C, pier=3.2)
    m.wall(ring, TOP, TOP + 1.2, C)
    parapet(m, ring, TOP, TOP + 1.2, C, 0.6, lod)
    long = [e for e in E if e[2] > 30]
    # the middle third raised through the roof, flush with both long sides, a white frame round its glass
    a, b = long[0], long[1]
    L = a[2]
    r = outward([at(a, L / 3), at(a, L * 2 / 3), at(b, b[2] / 3), at(b, b[2] * 2 / 3)])
    m.wall(r, TOP, H, C)
    m.cap(r, H, 'Roof')
    if near:
        for e in long:                                         # two fins up each long side and past the roof's edge
            for s in (e[2] / 3, e[2] * 2 / 3):
                f = outward([at(e, s - 0.5, 0.1), at(e, s + 0.5, 0.1), at(e, s + 0.5, -0.3), at(e, s - 0.5, -0.3)])
                m.wall(f, LOBBY, H - 0.4, WHITE)
                m.cap(f, H - 0.4, WHITE)
                with m.shaded(SOFFIT):
                    m.cap(f, LOBBY, WHITE, up=False)
        m.ledge(ring, TOP - 0.2, TOP + 0.4, 0.35, WHITE, over=False)
        m.ledge(r, H - 0.9, H - 0.3, 0.3, WHITE, over=False)
        for e in E:
            if e[2] < 30:
                canopy(m, e, 9.0, 1.1, 4.4, WHITE)
    if not far:
        for k in (1 / 6, 5 / 6):                               # the plant rooms on the two lower roofs
            p, q = at(a, L * k, 5.0), at(b, b[2] * (1 - k), 5.0)
            c = ((p[0] + q[0]) / 2, (p[1] + q[1]) / 2)
            T, hx, hz, _ = frame(ring)
            T2 = lambda x, z, c=c, T=T: (T(x, z)[0] - T(0, 0)[0] + c[0], T(x, z)[1] - T(0, 0)[1] + c[1])
            plant(m, T2, 4.0 if hx < hz else 6.0, 6.0 if hx < hz else 4.0, TOP, 3.4, WHITE)
    return m


# ---------------------------------------------------------------- the two hotels
def hotel(m, name, lod, wall, trim, levels, roof, par, corners, bay=4.2):
    """What the two hotels share: the block on the outline with its rounded front corners, the stucco tile's deco
    windows on the sides, eyebrows over them, the parapet. Leaves the front's walls to the caller; returns the front
    edge, the ring and the rounded corners' edges."""
    ring = ring_of(name)
    front = lambda r: max(range(len(r)), key=lambda k: edges(r)[k][4][0] * min(edges(r)[k][2], 30.0))      # it looks east
    segs = {'near': 5, 'mid': 2, 'far': 0}[lod] if corners else 0
    if segs:
        i = front(ring)
        for j in sorted((i, (i + 1) % len(ring)), reverse=True):
            ring = fillet(ring, j, corners, segs)
    E, N, fi = edges(ring), len(ring), front(ring)
    curve = [(fi + s * (k + 1)) % N for s in (-1, 1) for k in range(segs)]
    m.wall(ring, SKIRT, 0.0, trim, mats=[None if k == fi else trim for k in range(N)])
    for k, e in enumerate(E):
        if k == fi:
            continue
        if k in curve:
            quad(m, e, 0, e[2], 0.0, levels[0][1], trim)
            side_ = [j for j in curve if (j in curve[:segs]) == (k in curve[:segs])]
            total, acc = sum(E[j][2] for j in side_), sum(E[j][2] for j in side_[:side_.index(k)])
            a, b = (-(total - acc - e[2]), acc + e[2]) if k in curve[:segs] else (-acc, total - acc)
            for ya, yb in levels[1:]:
                quad(m, e, 0, e[2], ya, yb, wall, uv=row_uv(a, b, 1, STUCCO['deco'][0], ya, yb))
        elif e[2] < 2.4:
            quad(m, e, 0, e[2], 0.0, roof, trim)
        else:
            storeys(m, e, levels, wall, trim, 'deco', lod if abs(e[4][1]) > 0.5 and e[2] > 12 else 'mid', bay=bay)
    m.wall(ring, roof, par, trim, mats=[None if k == fi else trim for k in range(N)])
    m.cap(ring, par, 'Roof')
    return E[fi], ring, curve, fi


def porch(m, F, lod, G, PY, D, trim, posts, floor=0.45):
    """An open porch the width of the front: its floor and steps, posts, the lit lobby behind, its ceiling's light."""
    L = F[2]
    n = posts
    quad(m, F, 0, L, PY, G, trim)
    if lod != 'near':
        with m.shaded(RECESS):
            quad(m, F, 0, L, SKIRT, 0.9, trim)
            quad(m, F, 0, L, 0.9, PY, 'LobbyWarm')
        return
    quad(m, F, 0, L, SKIRT, floor, trim)
    lid(m, F, 0, L, floor, 0, D, 'Concrete2', up=True)
    lid(m, F, 0, L, PY, 0, D, trim, shade=0.7)
    lid(m, F, 0.8, L - 0.8, PY - LIFT, D * 0.4, D * 0.4 + 0.35, 'GlowWarm', shade=1.0)
    with m.shaded(RECESS):
        m.poly([at(F, 0, 0, floor), at(F, 0, D, floor), at(F, 0, D, PY), at(F, 0, 0, PY)], trim)
        m.poly([at(F, L, D, floor), at(F, L, 0, floor), at(F, L, 0, PY), at(F, L, D, PY)], trim)
        quad(m, F, 0, L, PY - 0.5, PY, trim, d=D)
        w = L / n
        for k in range(n):
            door = k == n // 2
            a, b = k * w + 0.5, (k + 1) * w - 0.5
            quad(m, F, k * w, a, floor, PY - 0.5, trim, d=D)
            quad(m, F, b, (k + 1) * w, floor, PY - 0.5, trim, d=D)
            sill = floor if door else floor + 0.7
            if not door:
                quad(m, F, a, b, floor, sill, trim, d=D)
            for j in range(3):
                s0, s1 = a + (b - a) * j / 3, a + (b - a) * (j + 1) / 3
                with m.shaded((1.0, 0.75, 0.9, 0.65)[k % 4]):
                    quad(m, F, s0 + 0.04, s1 - 0.04, sill, PY - 0.5, 'LobbyWarm', d=D)
                quad(m, F, s1 - 0.04, s1 + 0.04 if j < 2 else s1, sill, PY - 0.5, trim, d=D)
    for k in range(n + 1):                                     # the posts on the front line, a low wall between them
        s = min(max(k * L / n - 0.2, 0.0), L - 0.4)
        p = outward([at(F, s, 0.0), at(F, s + 0.4, 0.0), at(F, s + 0.4, 0.4), at(F, s, 0.4)])
        m.wall(p, floor, PY, trim)
        if k < n and k != n // 2:
            r = outward([at(F, s + 0.4, 0.08), at(F, (k + 1) * L / n - 0.2, 0.08), at(F, (k + 1) * L / n - 0.2, 0.24), at(F, s + 0.4, 0.24)])
            m.wall(r, floor, floor + 0.75, trim)
            m.cap(r, floor + 0.75, trim)
    quad(m, F, (n // 2) * L / n + 0.2, (n // 2 + 1) * L / n - 0.2, floor * 0.5 - 0.02, floor * 0.5, trim, d=-LIFT)


def low_deco_trio(lod):
    near, far = lod == 'near', lod == 'far'
    m, H = start((0.0, 0.9, 12.0, 1.0)), HEIGHTS['low-deco-trio']
    wall, trim = 'StuccoWhite', WHITE
    G, F1, ROOF, PAR = 4.5, 3.6, 15.3, 16.3
    levels = [(0.0, G), (G, G + F1), (G + F1, G + 2 * F1), (G + 2 * F1, ROOF)]
    F, ring, curve, fi = hotel(m, 'low-deco-trio', lod, wall, trim, levels, ROOF, PAR, 2.6)
    L = F[2]
    porch(m, F, lod, G, 3.9, 2.6, trim, 5)
    # three piers rise from the porch's roof through the parapet, windows between and beside them
    c, pw = [L * 0.5 - 4.4, L * 0.5, L * 0.5 + 4.4], 0.75
    gaps = [(0.0, c[0] - pw), (c[0] + pw, c[1] - pw), (c[1] + pw, c[2] - pw), (c[2] + pw, L)]
    for a, b in gaps:
        storeys(m, F, levels[1:], wall, trim, 'deco', lod, s0=a, s1=b, bay=max(2.9, b - a) if b - a < 6 else 3.6)
        quad(m, F, a, b, ROOF, PAR, trim)
    out = 0.0 if far else 0.9
    for k, s in enumerate(c):
        top = H if k == 1 else H - 0.9
        r = outward([at(F, s - pw, -out), at(F, s + pw, -out), at(F, s + pw, 1.0), at(F, s - pw, 1.0)])
        m.wall(r, G, top, 'DecoMint')
        m.cap(r, top, trim)
        if not far:
            with m.shaded(SOFFIT):
                m.cap(r, G, trim, up=False)
            nw = 0.07 if near else 0.14                        # the neon line up its front
            quad(m, F, s - nw, s + nw, G + 0.6, top - 0.5, 'NeonGreen', d=-out - LIFT)
        if near:
            for q in (-0.5, 0.5):                              # flutes
                quad(m, F, s + q * pw - 0.09, s + q * pw + 0.09, G + 0.6, top - 0.5, trim, d=-out - LIFT)
            for y in (top - 0.35, top - 1.0):
                b = outward([at(F, s - pw - 0.15, -out - 0.15), at(F, s + pw + 0.15, -out - 0.15), at(F, s + pw + 0.15, 1.1), at(F, s - pw - 0.15, 1.1)])
                m.prism(b, y - 0.2, y, trim, bottom=True)
    if not far:
        skip = [k for k in range(len(ring)) if k not in curve + [fi]]
        m.ledge(ring, G - 0.35, G - 0.05, 1.0, trim, skip=skip)
        if near:
            for ya, yb in levels[1:]:
                h = yb - ya
                m.ledge(ring, ya + 0.84 * h, ya + 0.9 * h, 0.7, 'DecoMint', skip=skip)
    return m


def low_deco_tee(lod):
    near, far = lod == 'near', lod == 'far'
    m, H = start((0.0, 0.9, 12.0, 1.0)), HEIGHTS['low-deco-tee']
    wall, trim = 'StuccoWhite', WHITE
    G, F1, ROOF, PAR = 4.2, 3.4, 11.0, 12.0
    levels = [(0.0, G), (G, G + F1), (G + F1, ROOF)]
    F = hotel(m, 'low-deco-tee', lod, wall, trim, levels, ROOF, PAR, 0.0)[0]
    L = F[2]
    c, w = L / 2, 0.85
    porch(m, F, lod, G, 3.7, 2.2, trim, 3)
    for a, b in ((0.0, c - w), (c + w, L)):
        storeys(m, F, levels[1:], wall, trim, 'deco', lod, s0=a, s1=b, bay=b - a)
        quad(m, F, a, b, ROOF, PAR, trim)
    out = 0.0 if far else 0.8
    blade = outward([at(F, c - w, -out), at(F, c + w, -out), at(F, c + w, 0.8), at(F, c - w, 0.8)])
    m.wall(blade, G, H, 'DecoBlue')                            # the upright, stepped at its top
    m.cap(blade, H, trim)
    if far:
        quad(m, F, 0.0, L, G - 0.9, G, 'DecoBlue', d=-0.02)
        return m
    bar = outward([at(F, 0.3, -1.0), at(F, L - 0.3, -1.0), at(F, L - 0.3, 0.0), at(F, 0.3, 0.0)])      # the crossbar on the porch's edge
    m.prism(bar, G - 1.0, G + 0.25, 'DecoBlue', top=trim, bottom=True)
    nw = 0.07 if near else 0.13
    d = -1.0 - LIFT
    for y in (G - 0.85, G - 0.05):                             # tubes: round the bar and up the blade
        quad(m, F, 0.45, L - 0.45, y, y + 2 * nw, 'NeonBlue', d=d)
    for s in (c - w + 0.15, c + w - 0.15 - 2 * nw):
        quad(m, F, s, s + 2 * nw, G + 0.4, H - 0.4, 'NeonBlue', d=-out - LIFT)
    if near:
        quad(m, F, c - w + 0.15, c + w - 0.15, H - 0.45, H - 0.45 + 2 * nw, 'NeonBlue', d=-out - LIFT)
        for k in range(5):                                     # five plain plates where a name would stand
            y = G + 1.1 + k * (H - G - 2.4) / 5
            quad(m, F, c - 0.42, c + 0.42, y, y + 0.9, trim, d=-out - LIFT)
        for k in range(7):
            s = 1.0 + (L - 2.0) * (k + 0.5) / 7
            quad(m, F, s - 0.34, s + 0.34, G - 0.6, G - 0.12, trim, d=d)
        for ya, yb in levels[1:]:
            h = yb - ya
            for a, b in ((0.0, c - w), (c + w, L)):
                r = outward([at(F, a, -0.7), at(F, b, -0.7), at(F, b, 0.0), at(F, a, 0.0)])
                m.prism(r, ya + 0.84 * h, ya + 0.9 * h, trim, bottom=True)
        r = outward([at(F, c - 2.2, 0), at(F, c + 2.2, 0), at(F, c + 2.2, 0.9), at(F, c - 2.2, 0.9)])
        m.prism(r, PAR, PAR + 0.6, trim)
    return m


# ---------------------------------------------------------------- the villa
def low_villa(lod):
    near, far = lod == 'near', lod == 'far'
    m, H = start((0.0, 0.9, 12.0, 1.0)), HEIGHTS['low-villa']
    ring = ring_of('low-villa')
    wall, trim = 'StuccoCream', 'StuccoTrim'
    levels = [(0.0, 4.4), (4.4, 8.4), (8.4, 11.6)]
    EAVE = 11.6
    E = edges(ring)
    m.wall(ring, SKIRT, 0.0, trim)
    for e in E:
        street = e[4][0] > 0.8 or (abs(e[4][1]) > 0.8 and e[2] > 15)
        if e[2] < 3.0:
            quad(m, e, 0, e[2], 0.0, EAVE, trim)
            continue
        for lv, kind in zip(levels, ('arched', 'arched' if e[4][0] > 0.8 else 'sash', 'sash')):
            storeys(m, e, [lv], wall, trim, kind, lod if street else 'mid', bay=4.0)
    if not far:
        m.ledge(ring, levels[0][1] - 0.15, levels[0][1] + 0.2, 0.25, trim)
        m.ledge(ring, EAVE - 0.3, EAVE, 0.6, trim)
    # the tiled roof: slopes round a flat court of its own
    eave = offset(ring, 0.0 if far else 0.65)
    c = middle(ring)
    top = outward(simplify(scaled(ring, 0.62, c), 0.1))
    if len(top) == len(eave):
        hip(m, eave, EAVE, scaled(ring, 0.62, c), EAVE + 2.6)
        m.cap(top, EAVE + 2.6, 'Roof')
    else:
        hip(m, eave, EAVE, [c], EAVE + 3.4)
    # the lookout on the street corner: a round drum of arches under a copper dome
    front = max(E, key=lambda e: e[4][0] * min(e[2], 30.0))
    q = at(front, front[2] - 4.6, 4.4)
    segs = {'near': 16, 'mid': 10, 'far': 6}[lod]
    m.lathe([(2.5, EAVE - 0.4), (2.5, 14.6)], q, segs, trim, close_top=False)
    m.lathe([(2.85, 14.4), (2.85, 14.75), (2.45, 14.75)], q, segs, trim, smooth=False, close_top=False)
    m.lathe([(2.45, 14.75), (2.2, 15.7), (1.55, 16.5), (0.7, 17.0), (0.0, H)], q, segs, 'CopperGreen')
    if not far:
        for k in range(8):                                     # its lit openings
            a = 2 * math.pi * (k + 0.5) / 8
            u = (-math.sin(a), math.cos(a))
            o = (math.cos(a), math.sin(a))
            p = lambda s, y: (q[0] + o[0] * 2.62 + u[0] * s, y, q[1] + o[1] * 2.62 + u[1] * s)
            f = [p(0.45, 12.6), p(-0.45, 12.6), p(-0.45, 13.7), p(-0.2, 14.1), p(0.2, 14.1), p(0.45, 13.7)]
            m.poly(f, 'LobbyWarm')
    if near:                                                   # the street wall with its gate, a balcony over it
        L, g = front[2], front[2] / 2
        for s0, s1 in ((0.0, g - 2.0), (g + 2.0, L)):
            r = outward([at(front, s0, -1.0), at(front, s1, -1.0), at(front, s1, -0.7), at(front, s0, -0.7)])
            m.prism(r, SKIRT, 1.5, trim)
        for s in (0.25, g - 2.0, g + 2.0, L - 0.25):
            r = outward([at(front, s - 0.3, -1.15), at(front, s + 0.3, -1.15), at(front, s + 0.3, -0.55), at(front, s - 0.3, -0.55)])
            m.prism(r, SKIRT, 2.3, trim)
            m.prism(offset(r, 0.1), 2.3, 2.45, trim, bottom=True)
        r = outward([at(front, g - 3.0, -0.95), at(front, g + 3.0, -0.95), at(front, g + 3.0, 0), at(front, g - 3.0, 0)])
        m.prism(r, 4.4, 4.65, trim, bottom=True)
        for k in range(13):
            s = g - 2.95 + 5.9 * k / 12
            m.beam(at(front, s, -0.88, 4.65), at(front, s, -0.88, 5.6), 0.06, 'BronzeDark')
        m.beam(at(front, g - 3.0, -0.88, 5.6), at(front, g + 3.0, -0.88, 5.6), 0.09, 'BronzeDark')
        chim = at(E[(E.index(front) + 2) % len(E)], 3.0, 2.0)
        m.box(chim[0], chim[1], 1.2, 1.2, EAVE, EAVE + 3.6, trim)
    return m


# ---------------------------------------------------------------- the tables
HEIGHTS = {'tower-sail': 130.0, 'tower-steps': 127.0, 'tower-disc': 119.4, 'tower-gateway': 116.2, 'tower-coral': 105.1,
           'low-deco-trio': 18.4, 'low-deco-tee': 16.1, 'low-villa': 17.4}
_BUILD = {'tower-sail': tower_sail, 'tower-steps': tower_steps, 'tower-disc': tower_disc, 'tower-gateway': tower_gateway,
          'tower-coral': tower_coral, 'low-deco-trio': low_deco_trio, 'low-deco-tee': low_deco_tee, 'low-villa': low_villa}
LANDMARKS = {n: dict(replaces=NAMES[n], height=HEIGHTS[n], kind='tower' if n not in ('tower-steps', 'tower-disc') else 'large',
                     build=_BUILD[n], origin_is="centre of the footprint's bounding box") for n in NAMES}
PICTURES = {'low-deco-trio': (0.92, 0.38), 'low-deco-tee': (0.92, 0.38), 'low-villa': (0.9, 0.44)}
