"""The six Atlanta landmarks, each built from code at three levels from its baked footprint in
samples/public/atlanta/map/city.json. Everything here is in the game frame (mesh.py) relative to the landmark's
ORIGIN: a point of its footprint in the bake frame (x east, z south), at ground level. The model is not rotated:
the engine places it at (origin.x, ground, origin.z) with no turn, so footprint points keep their bake coordinates
minus the origin.

LANDMARKS: name -> dict(replaces = the map name whose records the model stands for, origin, height = the real
height to the highest point, build = fn(lod) -> Mesh). Levels: 'near' (up to 6,000 triangles for a tower, 12,000
for the capitol and the stadium), 'mid' (about 1,500), 'far' (about 300).

Heights (public figures; the map's heights are OpenStreetMap's and often differ):
  tower-spire     312 m to the tip, roof 284 m, 55 floors; an open steel pyramid and a 27 m gilded obelisk on top
  tower-stepped   265.5 m to the crown (the map has 237 m: its part heights are scaled by 265.5 / 237.2), 60
                  floors, a 9.4 m mast to 275 m
  tower-twin      234.7 m, 50 floors; two square shafts joined, each topped with a columned crown
  tower-cylinder  220.4 m roof, 73 floors, a mast to 269 m; a glass cylinder with a lift tube up one side
  capitol         about 83 m to the top of the statue on the gilded dome (the map's 14 and 23 m are the body and
                  the drum base); faces west
  stadium         93 m; eight roof panels round a round opening; the east end is one large glass wall
"""
import json
import math
import os

from mesh import Mesh, area, circle, min_rect, outward, scale, simplify, SKIRT

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.abspath(os.path.join(HERE, '..', '..', '..'))
MAP = os.path.join(REPO, 'samples', 'public', 'atlanta', 'map', 'city.json')
_records = None


def all_records():
    global _records
    if _records is None:
        _records = json.load(open(MAP))['buildings']
    return _records


def records(name):
    return [b for b in all_records() if b.get('n') == name]


def local(ring, origin):
    return [(x - origin[0], z - origin[1]) for x, z in ring]


def podium(m, name, origin, below, mat='Concrete', min_area=0.0):
    """The low records of a name (h < below) as plain blocks at their map heights (entrances, lobbies, atria)."""
    for b in records(name):
        if b['h'] < below:
            ring = outward(local(b['p'], origin))
            if abs(area(ring)) >= min_area:
                m.prism(ring, SKIRT if not b.get('mh') else b['mh'], b['h'], mat, top='Roof')


def pyramid_lattice(m, c, half, y0, y1, rings, w, mat, diagonals=True, rot=0.0):
    """An open steel pyramid: four corner members, horizontal rings, X bracing in each band."""
    cs, sn = math.cos(rot), math.sin(rot)

    def at(t, i):
        h = half * (1 - t)
        x, z = ((-h, -h), (h, -h), (h, h), (-h, h))[i % 4]
        return (c[0] + x * cs - z * sn, y0 + (y1 - y0) * t, c[1] + x * sn + z * cs)
    apex = (c[0], y1, c[1])
    for i in range(4):
        m.beam(at(0, i), apex, w * 1.4, mat)
    ts = [k / rings for k in range(rings)]
    for j, t in enumerate(ts):
        for i in range(4):
            m.beam(at(t, i), at(t, i + 1), w, mat)
            if diagonals and j + 1 < len(ts):
                m.beam(at(t, i), at(ts[j + 1], i + 1), w * 0.7, mat)
                m.beam(at(t, i + 1), at(ts[j + 1], i), w * 0.7, mat)


def obelisk(m, c, b, y0, y1, tip, mat, rot):
    """A square shaft tapering from half-width b to 0.7 b, then a pyramidion of height `tip`."""
    cs, sn = math.cos(rot), math.sin(rot)
    sq = lambda h: [(c[0] + x * cs - z * sn, c[1] + x * sn + z * cs) for x, z in ((-h, -h), (h, -h), (h, h), (-h, h))]
    lo, hi = outward(sq(b)), outward(sq(0.7 * b))
    for i in range(4):
        a0, a1, b0, b1 = lo[i], lo[(i + 1) % 4], hi[i], hi[(i + 1) % 4]
        m.quad((a0[0], y0, a0[1]), (a1[0], y0, a1[1]), (b1[0], y1 - tip, b1[1]), (b0[0], y1 - tip, b0[1]), mat)
        m.tri((b0[0], y1 - tip, b0[1]), (b1[0], y1 - tip, b1[1]), (c[0], y1, c[1]), mat)


# ---------------------------------------------------------------- 1. the spire tower
def tower_spire(lod):
    name = 'Bank of America Plaza'
    rec = records(name)[0]
    O = ORIGINS['tower-spire']
    fp = outward(local(rec['p'], O))
    rot = min_rect(fp)[0]                         # the square's own axes, 45 degrees to the street grid
    m = Mesh()
    if lod == 'far':
        fp = outward(simplify(fp, 2.5))
    # shaft, then three setbacks to the roof at 284 m
    tiers = [(1.0, SKIRT, 250.0), (0.86, 250.0, 263.0), (0.72, 263.0, 274.0), (0.58, 274.0, 284.0)]
    for k, y0, y1 in tiers:
        ring = scale(fp, k)
        m.prism(ring, y0, y1, 'GraniteRed', top='Roof')
        if lod == 'near':                         # a projecting band at each setback
            m.prism(scale(fp, k + 0.015), y1 - 1.2, y1, 'StoneTrim', top='Roof')
    if lod == 'near':                             # glazed lobby recessed under the shaft
        m.prism(scale(fp, 1.012), SKIRT, 0.6, 'StoneTrim')
    half = 0.58 * 18.6 * 0.92                     # the lattice pyramid stands on the top tier
    if lod == 'far':
        cs, sn = math.cos(rot), math.sin(rot)
        sq = outward([(x * cs - z * sn, x * sn + z * cs) for x, z in ((-half, -half), (half, -half), (half, half), (-half, half))])
        for i in range(4):
            a, b = sq[i], sq[(i + 1) % 4]
            m.tri((a[0], 284.0, a[1]), (b[0], 284.0, b[1]), (0.0, 301.0, 0.0), 'Gold')
    else:
        pyramid_lattice(m, (0, 0), half, 284.0, 301.0, 5 if lod == 'near' else 2, 0.5 if lod == 'near' else 0.8, 'Gold',
                        diagonals=lod == 'near', rot=rot)
    obelisk(m, (0, 0), 1.7, 284.0, 312.0, 3.5, 'Gold', rot)
    return m


# ---------------------------------------------------------------- 2. the stepped tower
K_STEP = 265.5 / 237.2                            # the map's part heights, scaled to the real crown height


def tower_stepped(lod):
    m = Mesh()
    k = K_STEP
    near, far = lod == 'near', lod == 'far'
    B = lambda hx, hz, y0, y1, mat='GraniteDark', cx=0.0, cz=0.0: m.box(cx, cz, hx, hz, y0, y1, mat, top='Roof')
    # the shaft: a core that narrows in steps (map: faces at 27.5, 25.5, 23.2, 21 m from the centre)
    B(21.0, 21.0, SKIRT, 172.4 * k)
    for s in (-1, 1):
        for along in (False, True):              # projecting middle bays on all four faces, stepping back
            for out, top in ((27.6, 75.2), (25.6, 131.9), (22.7, 160.3)) if not far else ((25.6, 131.9),):
                hx, hz, cx, cz = ((out - 21.0) / 2 + 0.01, 4.6, s * (21.0 + out) / 2, 0.0)
                if along:
                    hx, hz, cx, cz = hz, hx, cz, cx
                B(hx, hz, SKIRT, top * k, cx=cx, cz=cz)
            if not far:                           # side bays between the middle bay and the corners
                for off in (-10.0, 10.0):
                    for out, top in ((25.5, 38.8), (23.2, 95.5)):
                        hx, hz, cx, cz = ((out - 21.0) / 2 + 0.01, 3.7, s * (21.0 + out) / 2, off)
                        if along:
                            hx, hz, cx, cz = hz, hx, cz, cx
                        B(hx, hz, SKIRT, top * k, cx=cx, cz=cz)
    for sx in (-1, 1):                            # the corner piers run up past the shaft to 180.5
        for sz in (-1, 1):
            B(4.8, 4.8, SKIRT, 180.5 * k, cx=sx * 20.5, cz=sz * 20.4)
    # the crown: square, a cross, four turrets, then the top block and its finial
    B(19.0, 19.0, 172.4 * k, 188.6 * k)
    B(18.4, 6.4, 188.6 * k, 204.8 * k)
    B(6.4, 18.4, 188.6 * k, 204.8 * k)
    B(11.8, 11.8, 188.6 * k, 204.8 * k)
    for sx in (-1, 1):
        for sz in (-1, 1):
            B(4.6, 4.6, 204.8 * k, 212.9 * k, cx=sx * 9.3, cz=sz * 9.0)
    B(9.0, 9.0, 204.8 * k, 221.0 * k)
    B(4.5, 4.5, 221.0 * k, 237.2 * k - 4.0)
    if far:
        B(3.5, 3.5, 237.2 * k - 4.0, 237.2 * k, 'Steel')
        B(0.6, 0.6, 237.2 * k, 275.0, 'Steel')
    else:
        m.lathe([(3.5, 237.2 * k - 4.0), (3.5, 237.2 * k - 1.5), (1.2, 237.2 * k)], (0, 0), 12, 'Steel', smooth=False)
        m.beam((0, 237.2 * k - 1, 0), (0, 275.0, 0), 0.9 if near else 1.2, 'Steel', ends=True)
    if near:                                      # cornices on the crown's steps
        for h, y in ((19.4, 188.6), (12.2, 204.8), (9.4, 221.0)):
            B(h, h, y * k - 0.8, y * k + 0.01, 'StoneTrim')
    return m


# ---------------------------------------------------------------- 3. the twin tower
def tower_twin(lod):
    name = '191 Peachtree Tower'
    O = ORIGINS['tower-twin']
    parts = [b for b in records(name) if b['h'] > 200]
    body = max(parts, key=lambda b: len(b['p']))
    shafts = [b for b in parts if b is not body]
    near, far = lod == 'near', lod == 'far'
    m = Mesh()
    TOP = 234.7
    BODY = 203.0
    m.prism(local(body['p'], O), SKIRT, BODY, 'GraniteRose', top='Roof')
    for s in shafts:
        ring = outward(local(s['p'], O))
        cx = sum(p[0] for p in ring) / 4
        cz = sum(p[1] for p in ring) / 4
        h = max(abs(p[0] - cx) for p in ring)
        if near:
            m.prism(scale(ring, 1.04, (cx, cz)), BODY - 1.5, BODY, 'StoneTrim', top='Roof')
        # the crown: a glass core inside a colonnade, an entablature, an attic
        m.box(cx, cz, h * 0.72, h * 0.72, BODY, 228.0, 'GlassClear' if not far else 'GraniteRose', top='Roof')
        if not far:
            n = 6 if near else 4
            for i in range(n):
                t = -h * 0.88 + 2 * h * 0.88 * i / (n - 1)
                for x, z in ((t, -h * 0.88), (t, h * 0.88), (-h * 0.88, t), (h * 0.88, t)):
                    if near:
                        m.cylinder((cx + x, cz + z), 0.85, BODY, 225.0, 8, 'GraniteRose')
                    else:
                        m.box(cx + x, cz + z, 0.85, 0.85, BODY, 225.0, 'GraniteRose')
        else:
            m.box(cx, cz, h * 0.9, h * 0.9, BODY, 205.0, 'GraniteRose', top='Roof')
        m.box(cx, cz, h * 0.98, h * 0.98, 225.0, 230.5, 'GraniteRose', top='Roof')
        if near:
            m.box(cx, cz, h * 1.01, h * 1.01, 229.3, 230.5, 'StoneTrim', top='Roof')
        m.box(cx, cz, h * 0.78, h * 0.78, 230.5, TOP, 'GraniteRose', top='Roof')
    if not far:
        podium(m, name, O, 20.0)
    return m


# ---------------------------------------------------------------- 4. the round hotel
def tower_cylinder(lod):
    name = 'The Westin Peachtree Plaza, Atlanta'
    O = ORIGINS['tower-cylinder']
    rec = [b for b in records(name) if b['h'] > 200][0]
    pts = local(rec['p'], O)
    body = [p for p in pts if math.hypot(*p) < 21.0]
    tube = [p for p in pts if math.hypot(*p) >= 21.0]
    R = sum(math.hypot(*p) for p in body) / len(body)
    ta = math.atan2(sum(p[1] for p in tube), sum(p[0] for p in tube))
    tc = ((R + 1.2) * math.cos(ta), (R + 1.2) * math.sin(ta))
    near, far = lod == 'near', lod == 'far'
    segs = {'near': 64, 'mid': 28, 'far': 12}[lod]
    m = Mesh()
    G = 'GlassBronze'
    if far:
        m.cylinder((0, 0), R, SKIRT, 220.4, segs, G, top='Roof')
        m.box(tc[0], tc[1], 2.8, 2.8, SKIRT, 212.0, 'Steel')
        m.box(0, 0, 0.8, 0.8, 220.4, 269.0, 'Steel')
        podium(m, name, O, 100.0)
        return m
    m.lathe([(R, SKIRT), (R, 203.5)], (0, 0), segs, G, close_top=False)
    m.lathe([(R, 203.5), (R + 0.8, 204.5), (R + 0.8, 206.0)], (0, 0), segs, 'Steel', close_top=False)
    m.lathe([(R + 0.8, 206.0), (R + 0.8, 215.0)], (0, 0), segs, G, close_top=False)      # the top floors (restaurant)
    m.lathe([(R + 0.8, 215.0), (R + 0.8, 216.5), (R - 1.0, 217.5), (R - 1.0, 220.4)], (0, 0), segs, 'Steel')
    m.cylinder((0, 0), 4.0, 220.4, 226.0, 12 if near else 8, 'Steel')
    m.lathe([(0.9, 226.0), (0.35, 269.0), (0.0, 269.0)], (0, 0), 6, 'Steel', smooth=False)
    # the lift tube: a glass cylinder up the side, closed at the top
    m.cylinder(tc, 3.0, SKIRT, 212.0, 16 if near else 8, 'GlassClear', top='Steel')
    if near:
        for y in range(10, 212, 30):                 # steel bands round the tube
            m.lathe([(3.15, y), (3.15, y + 0.6)], tc, 16, 'Steel', close_top=False)
    podium(m, name, O, 100.0)
    return m


# ---------------------------------------------------------------- 5. the capitol
def capitol(lod):
    name = 'The Georgia State Capitol'
    O = ORIGINS['capitol']
    body_rec = max(records(name), key=lambda b: len(b['p']))
    fp = local(body_rec['p'], O)
    ang, u, w, U, W = min_rect(fp)
    # w runs across the building; the west front (the portico) is the end of w that points west (-x)
    if w[0] > 0:
        w = (-w[0], -w[1])
    to_xz = lambda a, b: (a * u[0] + b * w[0], a * u[1] + b * w[1])
    near, far = lod == 'near', lod == 'far'
    PORCH = 42.3                                       # the body ends here; the portico stands in front of it
    body = []
    for p in fp:
        a, b = p[0] * u[0] + p[1] * u[1], p[0] * w[0] + p[1] * w[1]
        body.append(to_xz(a, min(b, PORCH)))
    body = outward(simplify(body, 4.0) if far else simplify(body, 0.4))
    m = Mesh()
    m.prism(body, SKIRT, 19.5, 'Limestone', top='Roof')
    m.prism(body, 19.5, 22.5, 'StoneTrim', top='Roof')
    if near:
        m.prism(outward(scale(body, 1.006)), SKIRT, 1.2, 'StoneTrim', top='Roof')     # plinth
        m.prism(outward(scale(body, 1.008)), 19.3, 20.6, 'StoneTrim', top='Roof')     # cornice
    # portico: piers, six columns, entablature, pediment
    pb = lambda a, b, y: (to_xz(a, b)[0], y, to_xz(a, b)[1])
    if not far:
        for i in range(6):
            a = -10.0 + 4.0 * i
            c = to_xz(a, 46.0)
            if near:
                m.prism(outward([to_xz(a - 1.1, 44.9), to_xz(a + 1.1, 44.9), to_xz(a + 1.1, 47.1), to_xz(a - 1.1, 47.1)]),
                        SKIRT, 7.0, 'StoneTrim', top='StoneTrim')
                m.lathe([(0.85, 7.0), (0.75, 18.6), (0.95, 19.5)], c, 10, 'StoneTrim', close_top=False)
            else:
                m.box(c[0], c[1], 0.9, 0.9, SKIRT, 19.5, 'StoneTrim')
    else:
        m.prism(outward([to_xz(-11, PORCH), to_xz(11, PORCH), to_xz(11, 47.0), to_xz(-11, 47.0)]), SKIRT, 19.5, 'StoneTrim')
    ent = outward([to_xz(-11.5, PORCH - 1), to_xz(11.5, PORCH - 1), to_xz(11.5, 47.5), to_xz(-11.5, 47.5)])
    m.prism(ent, 19.5, 22.5, 'StoneTrim', top='Roof')
    ridge = 29.0                                       # the pediment: a gable roof over the portico
    for b0, b1 in ((47.5, PORCH - 6), ):
        L0, R0, L1, R1 = pb(-11.5, b0, 22.5), pb(11.5, b0, 22.5), pb(-11.5, b1, 22.5), pb(11.5, b1, 22.5)
        T0, T1 = pb(0, b0, ridge), pb(0, b1, ridge)
        m.tri(R0, L0, T0, 'StoneTrim')              # the front gable faces west
        m.quad(L0, L1, T1, T0, 'Roof')
        m.quad(R1, R0, T0, T1, 'Roof')
    # the dome: drum, colonnade, attic, gilded dome, lantern, statue
    segs = {'near': 40, 'mid': 20, 'far': 8}[lod]
    if near:
        m.prism(outward(circle((0, 0), 14.0, 4, ang + math.pi / 4)), 22.5, 26.0, 'StoneTrim', top='Roof')
    if far:
        m.lathe([(12.5, 22.5), (12.5, 43.0), (11.0, 43.0), (11.0, 47.0)], (0, 0), segs, 'StoneTrim', close_top=False)
    else:
        m.cylinder((0, 0), 12.5, 22.5, 30.0, segs, 'StoneTrim', top='Roof')
        m.cylinder((0, 0), 10.5, 30.0, 42.0, segs, 'Limestone')
        n = 16 if near else 8
        for i in range(n):
            a = 2 * math.pi * (i + 0.5) / n
            c = (12.0 * math.cos(a), 12.0 * math.sin(a))
            if near:
                m.cylinder(c, 0.55, 30.0, 41.0, 8, 'StoneTrim')
            else:
                m.box(c[0], c[1], 0.6, 0.6, 30.0, 41.0, 'StoneTrim')
        m.lathe([(12.6, 41.0), (12.6, 43.0), (11.0, 43.0), (11.0, 47.0)], (0, 0), segs, 'StoneTrim', close_top=False)
    rings = {'near': 10, 'mid': 5, 'far': 2}[lod]
    t1 = math.acos(2.6 / 11.0)
    prof = [(11.0 * math.cos(t1 * j / rings), 47.0 + 17.0 * math.sin(t1 * j / rings)) for j in range(rings + 1)]
    m.lathe(prof, (0, 0), segs, 'Gold', close_top=False)
    top = prof[-1][1]
    ls = {'near': 12, 'mid': 8, 'far': 4}[lod]
    m.cylinder((0, 0), 2.6, top, top + 6.0, ls, 'StoneTrim' if not near else 'Limestone', top='Gold')
    m.lathe([(2.9, top + 6.0), (2.9, top + 6.6), (2.0, top + 8.0), (0.8, top + 9.0), (0.8, top + 10.0)], (0, 0), ls, 'Gold')
    # the statue: a standing figure on its base (a turned shape; the detailing pass makes the figure)
    y = top + 10.0
    m.lathe([(0.55, y), (0.75, y + 1.0), (0.55, y + 3.6), (0.35, y + 4.2), (0.3, y + 4.6), (0.0, 83.0)], (0, 0),
            8 if not far else 4, 'Steel', smooth=near)
    return m


# ---------------------------------------------------------------- 6. the stadium
def stadium(lod):
    name = 'Mercedes-Benz Stadium'
    O = ORIGINS['stadium']
    fp = outward(local(records(name)[0]['p'], O))
    near, far = lod == 'near', lod == 'far'
    if near:                                           # one more facet between each pair of map points
        ring = []
        for i, a in enumerate(fp):
            b = fp[(i + 1) % len(fp)]
            ring += [a, ((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)]
        fp = ring
    n = len(fp)

    def twist(ring, k, deg, bulge=0.0):
        out = []
        for i, (x, z) in enumerate(ring):
            a = math.radians(deg)
            x, z = x * k, z * k
            x, z = x * math.cos(a) - z * math.sin(a), x * math.sin(a) + z * math.cos(a)
            if bulge:
                r = math.hypot(x, z)
                f = (r + (bulge if i % 2 else -bulge)) / r
                x, z = x * f, z * f
            out.append((x, z))
        return out
    # rings of the faceted shell, bottom to top: (ring, y)
    rings = [(scale(fp, 0.94), SKIRT), (scale(fp, 0.94), 9.0), (fp, 14.0)]
    if not far:
        rings.append((twist(fp, 1.0, 3.0, 4.0), 50.0))
    rings.append((twist(fp, 0.97, 6.0), 86.0))
    rings.append((twist(fp, 0.95, 7.0), 93.0))
    m = Mesh()

    def facet_mat(a, b, y0):
        nx, nz = (b[1] - a[1]), -(b[0] - a[0])            # outward normal (outward-ordered ring)
        L = math.hypot(nx, nz) or 1
        if nx / L > 0.55 and y0 >= 9.0:
            return 'GlassClear'                            # the east end: one large glass wall facing downtown
        return None
    for j in range(len(rings) - 1):
        (A, y0), (B, y1) = rings[j], rings[j + 1]
        for i in range(n):
            a0, a1, b0, b1 = A[i], A[(i + 1) % n], B[i], B[(i + 1) % n]
            mat = facet_mat(a0, a1, y0)
            if j == 0:
                mat = 'GlassClear'                         # the glazed ground floor under the shell
            p = [(a0[0], y0, a0[1]), (a1[0], y0, a1[1]), (b1[0], y1, b1[1]), (b0[0], y1, b0[1])]
            if mat or j == len(rings) - 2:
                m.quad(*p, mat or 'PanelMetal')
            elif (i + j) % 2:                              # triangular facets, metal and translucent film
                m.tri(p[0], p[1], p[2], 'PanelMetal')
                m.tri(p[0], p[2], p[3], 'Etfe')
            else:
                m.tri(p[0], p[1], p[3], 'Etfe')
                m.tri(p[1], p[2], p[3], 'PanelMetal')
    # the roof: eight panels from the rim down to the round opening, twisted into a pinwheel
    rim, yr = rings[-1]
    RI, YI = 34.0, 84.0
    per = {'near': 8, 'mid': 4, 'far': 2}[lod]
    rim_at = lambda t: _ring_at(rim, t)
    for k in range(8):
        for s in range(per):
            t0, t1 = (k + s / per) / 8, (k + (s + 1) / per) / 8
            a0, a1 = rim_at(t0), rim_at(t1)
            i0 = (RI * math.cos(2 * math.pi * t0 + 0.6), RI * math.sin(2 * math.pi * t0 + 0.6))
            i1 = (RI * math.cos(2 * math.pi * t1 + 0.6), RI * math.sin(2 * math.pi * t1 + 0.6))
            m.quad((a1[0], yr, a1[1]), (a0[0], yr, a0[1]), (i0[0], YI, i0[1]), (i1[0], YI, i1[1]), 'Etfe' if k % 2 else 'PanelMetal')
        if not far:                                        # the panel's leading edge, a steel ridge
            a, i = rim_at(k / 8), (RI * math.cos(2 * math.pi * k / 8 + 0.6), RI * math.sin(2 * math.pi * k / 8 + 0.6))
            a = (a[0] + (i[0] - a[0]) * 0.1, yr - 0.1 * (yr - YI) - 0.4, a[1] + (i[1] - a[1]) * 0.1)
            m.beam(a, (i[0], YI - 0.4, i[1]), 1.6 if near else 2.2, 'Steel')
    # inside the opening: the drum of the bowl and the field
    m.lathe([(RI, YI), (RI, 40.0)], (0, 0), 16 if not far else 8, 'Steel', close_top=False)
    m.cap(outward(circle((0, 0), RI, 16 if not far else 8)), 40.0, 'Field')
    if near:                                           # mullions on the glass wall: steel ribs at each map point
        for i in range(n):
            a, b = rings[2][0][i], rings[-2][0][i]
            if facet_mat(rings[2][0][i - 1], a, 14.0) or facet_mat(a, rings[2][0][(i + 1) % n], 14.0):
                m.beam((a[0], 14.0, a[1]), (b[0], 86.0, b[1]), 1.2, 'Steel')
    return m


def _ring_at(ring, t):
    """The point at angle 2 pi t (from +x towards +z) on a star-shaped ring round the origin."""
    a = 2 * math.pi * t
    d = (math.cos(a), math.sin(a))
    n = len(ring)
    best = None
    for i in range(n):
        p, q = ring[i], ring[(i + 1) % n]
        ex, ez = q[0] - p[0], q[1] - p[1]
        den = d[0] * ez - d[1] * ex
        if abs(den) < 1e-12:
            continue
        s = (p[0] * ez - p[1] * ex) / den
        u = (p[0] * d[1] - p[1] * d[0]) / den
        if s > 0 and -1e-9 <= u <= 1 + 1e-9 and (best is None or s < best):
            best = s
    return (d[0] * best, d[1] * best)


# ---------------------------------------------------------------- the table
def _bbox_centre(name, pred=lambda b: True):
    pts = [p for b in records(name) if pred(b) for p in b['p']]
    return (round((min(p[0] for p in pts) + max(p[0] for p in pts)) / 2, 1),
            round((min(p[1] for p in pts) + max(p[1] for p in pts)) / 2, 1))


ORIGINS = {
    'tower-spire': _bbox_centre('Bank of America Plaza'),
    'tower-stepped': _bbox_centre('Truist Plaza Building', lambda b: b['h'] > 100),
    'tower-twin': _bbox_centre('191 Peachtree Tower', lambda b: b['h'] > 200),
    'stadium': _bbox_centre('Mercedes-Benz Stadium'),
}


def _circle_centre(name):
    rec = [b for b in records(name) if b['h'] > 200][0]
    c = _bbox_centre(name, lambda b: b['h'] > 200)
    pts = [p for p in rec['p'] if math.hypot(p[0] - c[0], p[1] - c[1]) < 21.0]
    for _ in range(20):                               # the centre of the round part, without the lift's bulge
        c = (sum(p[0] for p in pts) / len(pts), sum(p[1] for p in pts) / len(pts))
        pts = [p for p in rec['p'] if math.hypot(p[0] - c[0], p[1] - c[1]) < 21.5]
    return (round(c[0], 1), round(c[1], 1))


ORIGINS['tower-cylinder'] = _circle_centre('The Westin Peachtree Plaza, Atlanta')
ORIGINS['capitol'] = _bbox_centre('The Georgia State Capitol', lambda b: b.get('r') == 'dome')

LANDMARKS = {
    'tower-spire': dict(replaces='Bank of America Plaza', height=312.0, kind='tower', build=tower_spire,
                        origin_is='centre of the footprint\'s bounding box'),
    'tower-stepped': dict(replaces='Truist Plaza Building', height=275.0, kind='tower', build=tower_stepped,
                          origin_is='centre of the bounding box of the parts over 100 m (the shaft)'),
    'tower-twin': dict(replaces='191 Peachtree Tower', height=234.7, kind='tower', build=tower_twin,
                       origin_is='centre of the bounding box of the parts over 200 m'),
    'tower-cylinder': dict(replaces='The Westin Peachtree Plaza, Atlanta', height=269.0, kind='tower', build=tower_cylinder,
                           origin_is='centre of the round tower (fitted to its outline, the lift tube left out)'),
    'capitol': dict(replaces='The Georgia State Capitol', height=83.0, kind='large', build=capitol,
                    origin_is='centre of the dome (the map\'s dome part)'),
    'stadium': dict(replaces='Mercedes-Benz Stadium', height=93.0, kind='large', build=stadium,
                    origin_is='centre of the footprint\'s bounding box'),
}
BUDGETS = {'tower': {'near': 6000, 'mid': 1500, 'far': 300}, 'large': {'near': 12000, 'mid': 1500, 'far': 300}}
