"""Six Chicago landmarks, each built from code at three levels from its baked footprints in
samples/public/chicago/map/city.json (models.use('chicago'); the shared helpers and the frame: models.py). The
names are neutral; the map names they replace are data (LANDMARKS replaces), as the game matches records by name.

Chosen by what a driver sees from the Loop's streets, the river bridges and the lake shore:
  tower-antennas      the skyline's anchor from every approach: nine square tubes bundled three by three that stop at
                      four heights, black, with dark plant bands, and two white masts on the top
  tower-setback-spire the tall one at the river: glass that steps back three times to a slim shaft and a spire, seen
                      down the river from every bridge and from the lake
  tower-round-twins   the pair of round towers on the river's north bank: scalloped balconies over a spiral garage,
                      the shape no other city has, beside the Clark, Dearborn and State bridges
  tower-deco-pyramid  the stone tower with a steep pyramid roof and a figure on top that closes the street canyon south
                      of the river (seen straight ahead for a kilometre of one street)
  tower-clock         the white tower with a clock on each face at the river's main bridge: from the street, the
                      postcard view
  tower-diamond       the tower whose top is cut by one steep plane into a diamond with a cleft, seen up the avenue
                      from the river and across the park

Heights (public figures where they are known; the map's are OpenStreetMap's):
  tower-antennas      442 m roof, 108 floors; tubes stop at 50, 66, 90 and 108 floors (the map's 200, 260, 355, 442 m);
                      two masts to 527 m; dark bands where the belt trusses are (floors 29-31, 64-65, 88-89, 104-106)
  tower-setback-spire 423 m to the spire's tip, 98 floors; setbacks at the map's 60, 120 and 200 m (the heights of
                      neighbours' cornices), the shaft to 345 m, a crown screen to 357 m, then the spire
  tower-round-twins   179 m to the top of the plant, 65 floors: 19 floors of garage (55 m), a recessed floor, 40
                      floors of flats in 16 rounded balconies, the roof at 167.5 m
  tower-deco-pyramid  184 m to the top of the figure; the roof at 141 m, a pyramid of weathered metal to 174.6 m and a
                      9.4 m figure on it (the map has the shaft at 172.4 m: its roof parts are folded into it)
  tower-clock         133.5 m to the finial; the main block 67 m (the map's); the tower in stages: a shaft, the clock
                      stage, a round colonnade, a dome and lantern
  tower-diamond       177.4 m to the high corner, 41 floors; the top plane falls 73 m (the map's roof height) from the
                      south-east corner to the north-west one, a cleft down its middle
"""
import math

from mesh import Mesh, circle, min_rect, outward, rect, simplify, RECESS, SOFFIT, SKIRT
from materials import MATS
from models import GROUND, bbox_centre, edges, inside, local, records, turned

NAMES = {
    'tower-antennas': 'Willis Tower',
    'tower-setback-spire': 'Trump International Hotel & Tower Chicago',
    'tower-round-twins': ['Marina City 1', 'Marina City 2'],
    'tower-deco-pyramid': 'Chicago Board of Trade Building',
    'tower-clock': 'Wrigley Building',
    'tower-diamond': 'Crain Communications Building',
}


# ---------------------------------------------------------------- shared pieces
def parts_of(name, pred=lambda b: True):
    """The records with the name that pass pred as [(outward ring local to the landmark's origin, height)]."""
    O = ORIGINS[name]
    return [(outward(local(b['p'], O)), float(b['h'])) for b in records(NAMES[name]) if pred(b)]


def cover(e, parts, d, me):
    """How high the other parts stand along the edge e, d metres outside it (d < 0: inside): the lowest of three
    points, each the tallest part (from the ground) that holds it. me: the part the edge belongs to, left out."""
    a, b, L, mid, o = e
    low = 1e9
    for f in (1 / 6, 1 / 2, 5 / 6):
        p = (a[0] + (b[0] - a[0]) * f + o[0] * d, a[1] + (b[1] - a[1]) * f + o[1] * d)
        low = min(low, max((h for i, (r, h) in enumerate(parts) if i != me and inside(p, r)), default=SKIRT))
    return low


def massing(parts, face):
    """Walls of solids that stand on the ground side by side, without the faces two of them share: each edge of
    each part from the height of what stands outside it to its own height; an edge a taller part also covers
    (inside it or on its outline) is left to that part. face(i, e, y0, y1) builds one wall piece."""
    for i, (ring, h) in enumerate(parts):
        for e in edges(ring):
            inner = [(hh, j) for j, (r, hh) in enumerate(parts) if j != i and inside(
                (e[3][0] - e[4][0] * 0.3, e[3][1] - e[4][1] * 0.3), r)]
            if any(hh > h or (hh == h and j < i) for hh, j in inner):
                continue
            y0 = max(SKIRT, cover(e, parts, 0.3, i))
            if y0 < h - 0.05:
                face(i, e, y0, h)


def line_wall(m, e, y0, y1, mat, fit=True):
    m.wall([e[0], e[1]], y0, y1, mat, fit=fit, closed=False)


def fins(m, e, y0, y1, pitch, w, d, mat, corners=False):
    """Upright fins w wide standing d proud of the edge, about `pitch` apart (not on the corners unless asked)."""
    a, b, L, mid, o = e
    n = max(1, round(L / pitch))
    ex, ez = (b[0] - a[0]) / L, (b[1] - a[1]) / L
    for k in range(0 if corners else 1, n + 1 if corners else n):
        s = k * L / n
        s0, s1 = max(0.0, s - w / 2), min(L, s + w / 2)
        P = lambda s, dd, y: (a[0] + ex * s + o[0] * dd, y, a[1] + ez * s + o[1] * dd)
        m.poly([P(s0, d, y0), P(s1, d, y0), P(s1, d, y1), P(s0, d, y1)], mat)
        with m.shaded(0.8):
            m.poly([P(s0, 0, y0), P(s0, d, y0), P(s0, d, y1), P(s0, 0, y1)], mat)
            m.poly([P(s1, d, y0), P(s1, 0, y0), P(s1, 0, y1), P(s1, d, y1)], mat)
        m.poly([P(s0, d, y1), P(s1, d, y1), P(s1, 0, y1), P(s0, 0, y1)], mat)          # its top


def centre_of(ring):
    return (sum(p[0] for p in ring) / len(ring), sum(p[1] for p in ring) / len(ring))


def up_poly(m, pts, mat):
    """A flat face that looks up whatever order its corners come in."""
    n = sum((a[2] - b[2]) * (a[0] + b[0]) for a, b in zip(pts, pts[1:] + pts[:1]))   # Newell's y
    m.poly(pts if n > 0 else pts[::-1], mat)


def lobed(c, r_in, r_out, lobes, per, phase, depth=None):
    """An outward ring of `lobes` rounded bulges round c: r_in in the notches, r_out on the bulges, `per` points a
    lobe (2: the bulge's tip and the notch)."""
    pts = []
    for k in range(lobes * per):
        t = (k / per) % 1.0                         # 0 at a notch, 0.5 at a bulge's tip
        a = phase + 2 * math.pi * k / (lobes * per)
        r = r_in + (r_out - r_in) * math.sqrt(max(0.0, math.sin(math.pi * t)))
        pts.append((c[0] + r * math.cos(a), c[1] + r * math.sin(a)))
    return outward(pts)


def figure(m, c, y0, y1, segs, mat):
    """A robed figure standing on c from y0 to y1 (a lathe: robe, shoulders, head)."""
    k = (y1 - y0) / 9.4
    prof = [(1.25, 0.0), (1.0, 2.0), (0.78, 5.0), (0.92, 6.4), (0.62, 7.3), (0.3, 7.6), (0.42, 8.0), (0.42, 8.7), (0.0, 9.4)]
    m.lathe([(r * k, y0 + y * k) for r, y in prof], c, segs, mat)


# ---------------------------------------------------------------- 1. the bundled tower with two masts
BANDS = ((114.0, 126.0), (250.0, 258.0), (343.0, 351.0), (414.0, 426.0))     # the belt-truss floors, dark louvres


def tower_antennas(lod):
    near, far = lod == 'near', lod == 'far'
    tubes = parts_of('tower-antennas', lambda b: b['h'] >= 200 and b.get('m') == 'glass')
    xs = [p[0] for r, _ in tubes for p in r]
    zs = [p[1] for r, _ in tubes for p in r]
    x0, x1, z0, z1 = min(xs), max(xs), min(zs), max(zs)
    cw, cd = (x1 - x0) / 3, (z1 - z0) / 3
    # the nine tubes on a regular grid, each as tall as the map's part over its middle
    cells = []
    for i in range(3):
        for j in range(3):
            cx, cz = x0 + (i + 0.5) * cw, z0 + (j + 0.5) * cd
            h = max(hh for r, hh in tubes if inside((cx, cz), r))
            cells.append((outward(rect(cx, cz, cw / 2, cd / 2)), h))
    LOBBY = 9.5
    m = Mesh()
    m.grade = GROUND
    outer = outward(rect((x0 + x1) / 2, (z0 + z1) / 2, (x1 - x0) / 2, (z1 - z0) / 2))
    if near:                                       # the street front: black columns before glass, a deep head
        m.arcade(outer, SKIRT, LOBBY - 1.5, LOBBY, 'SteelBlack', 'GlassDark', 4.6, 0.9, 2.4)
    elif not far:
        m.wall(outer, SKIRT, LOBBY, 'GlassDark', fit=True)

    def face(i, e, y0, y1):
        if not far and y0 < LOBBY:
            y0 = LOBBY
        cuts = [(a, b) for a, b in BANDS if a < y1 and b > y0] if not far else []
        y = y0
        for a, b in cuts:
            if a > y:
                line_wall(m, e, y, a, 'GlassBlack')
            line_wall(m, e, max(a, y0), min(b, y1), 'Louver', fit=False)      # flush: a recess opens at the corners
            y = min(b, y1)
        if y < y1:
            line_wall(m, e, y, y1, 'GlassBlack')
        if near:                                   # a black mullion fin on every column line
            fins(m, e, max(y0, LOBBY), y1, 4.6, 0.55, 0.45, 'SteelBlack')
    massing(cells, face)
    for ring, h in cells:
        m.cap(ring, h, 'Roof')
        if near:
            m.ledge(ring, h - 1.2, h, 0.25, 'SteelBlack', over=False)
    # the plant rooms on the lower tubes' roofs (the map's metal parts) and the lower buildings at the foot
    low = []
    for b in records(NAMES['tower-antennas']):
        r = outward(local(b['p'], ORIGINS['tower-antennas']))
        if b.get('m') == 'metal' and not far:
            c = (sum(p[0] for p in r) / len(r), sum(p[1] for p in r) / len(r))
            top = max(hh for rr, hh in cells if inside(c, rr))
            m.prism(r if near else outward(simplify(r, 0.8)), top, b['h'], 'Louver', top='Roof')
        elif b['h'] < 30 and not far and math.hypot(*centre_of(r)) < 75:   # the two further out stay the city's
            low.append((outward(simplify(r, 0.3)), float(b['h'])))
    if low:
        massing(cells + low, lambda i, e, y0, y1: i >= len(cells) and line_wall(m, e, y0, y1, 'GlassDark'))
        for r, h in low:
            m.cap(r, h, 'Roof')
    # the masts: a white base on the roof, then stacked tubes that narrow; far: thick enough to stay a pixel
    roof = max(h for _, h in cells)
    for b in records(NAMES['tower-antennas']):
        if b.get('r') != 'pyramidal':
            continue
        r = local(b['p'], ORIGINS['tower-antennas'])
        c = (sum(p[0] for p in r) / len(r), sum(p[1] for p in r) / len(r))
        segs = {'near': 10, 'mid': 6, 'far': 4}[lod]
        k = 1.5 if far else 1.0
        m.box(c[0], c[1], 3.0, 3.0, roof, roof + 5.0, 'SteelWhite')
        prof = [(2.0, roof + 5.0), (2.0, 470.0), (1.5, 472.0), (1.5, 492.0), (1.05, 494.0), (1.05, 512.0),
                (0.55 * k, 514.0), (0.45 * k, 526.0), (0.0, TOP_ANTENNA)]
        m.lathe(prof, c, segs, 'SteelWhite', smooth=False)
        if near:
            for y in (480.0, 503.0, 519.0):
                m.lathe([(1.0, y), (2.4, y), (2.4, y + 0.5), (1.0, y + 0.5)], c, segs, 'SteelWhite', close_top=False)
    return m


TOP_ANTENNA = 527.3


# ---------------------------------------------------------------- 2. the setback tower with the spire
def tower_setback_spire(lod):
    near, far = lod == 'near', lod == 'far'
    parts = sorted(parts_of('tower-setback-spire', lambda b: b['h'] < 370), key=lambda p: p[1])
    if far:
        parts = [(outward(simplify(r, 2.5)), h) for r, h in parts]
    elif not near:
        parts = [(outward(simplify(r, 0.6)), h) for r, h in parts]
    LOBBY = 7.0
    m = Mesh()
    m.grade = GROUND

    def face(i, e, y0, y1):
        if not far and y0 < LOBBY:                 # the foot: dark glass, near with steel columns before it
            line_wall(m, e, y0, LOBBY, 'GlassDark')
            if near and e[2] > 3.0:
                fins(m, e, y0, LOBBY, 4.5, 0.7, 0.7, 'SteelBright', corners=True)
            y0 = LOBBY
        line_wall(m, e, y0, y1, 'GlassSilver')
        if near and e[2] > 3.0:
            fins(m, e, y0, y1, 4.5, 0.35, 0.5, 'SteelBright')
    massing(parts, face)
    for ring, h in parts:
        m.cap(ring, h, 'Roof')
        if near:
            m.ledge(ring, h - 1.0, h + 0.4, 0.35, 'SteelBright', over=True)
    # the spire, on the crown's middle (the map's thin part)
    sp = [local(b['p'], ORIGINS['tower-setback-spire']) for b in records(NAMES['tower-setback-spire']) if b['h'] >= 370][0]
    c = (sum(p[0] for p in sp) / len(sp), sum(p[1] for p in sp) / len(sp))
    crown = max(h for _, h in parts)
    k = 1.6 if far else 1.0
    segs = {'near': 10, 'mid': 6, 'far': 4}[lod]
    m.lathe([(2.6, crown), (2.2, crown + 6.0), (1.6 * k, 380.0), (1.0 * k, 405.0), (0.5 * k, 418.0), (0.0, 423.2)],
            c, segs, 'SteelBright', smooth=False)
    if near:
        for y in (crown + 8.0, 392.0):
            m.lathe([(1.2, y), (2.6, y), (2.6, y + 0.6), (1.2, y + 0.6)], c, segs, 'SteelBright', close_top=False)
    return m


# ---------------------------------------------------------------- 3. the round twins
def tower_round_twins(lod):
    near, far = lod == 'near', lod == 'far'
    O = ORIGINS['tower-round-twins']
    GARAGE, GAP, FLATS, ROOF, TOP = 55.0, 58.4, 167.5, 169.0, 179.2
    per = {'near': 6, 'mid': 3, 'far': 2}[lod]
    segs = {'near': 32, 'mid': 16, 'far': 8}[lod]
    m = Mesh()
    m.grade = GROUND
    for nm in NAMES['tower-round-twins']:
        recs = [b for b in records(nm)]
        core = local(next(b for b in recs if 168 < b['h'] < 170)['p'], O)
        c = (sum(p[0] for p in core) / len(core), sum(p[1] for p in core) / len(core))
        rc = sum(math.dist(p, c) for p in core) / len(core)
        flats = local(next(b for b in recs if b.get('mh'))['p'], O)
        rs = [math.dist(p, c) for p in flats]
        r_in, r_out = min(rs) + 0.3, max(rs)
        # the phase that puts the notches on the outline's: the angle where the radius is least, folded to a lobe
        n = 16
        s = sum(math.dist(p, c) * complex(math.cos(n * math.atan2(p[1] - c[1], p[0] - c[0])),
                                           math.sin(n * math.atan2(p[1] - c[1], p[0] - c[0]))) for p in flats)
        phase = (math.atan2(s.imag, s.real) + math.pi) / n          # the bulges' tips at the fit's peaks: notches half a lobe on
        ring = lobed(c, r_in, r_out, n, per, phase)
        inner = outward(circle(c, rc - 0.8, segs))
        top = local(next(b for b in recs if b['h'] > 175)['p'], O)
        rt = sum(math.dist(p, c) for p in top) / len(top)
        smooth = near
        # the garage: the same scalloped outline, its slabs in the tile; then the recessed floor; then the flats
        if far:                                    # one wall: the garage's tint is not worth the triangles
            m.wall(ring, SKIRT, FLATS, 'SlabFlats')
        else:
            m.wall(ring, SKIRT, GARAGE, 'SlabGarage', smooth=smooth)
            m.cap(ring, GARAGE, 'Concrete2')
            with m.shaded(RECESS):
                m.wall(inner, GARAGE, GAP, 'GlassDark')
            m.cap(ring, GAP, 'Concrete2', up=False)
            m.wall(ring, GAP, FLATS, 'SlabFlats', smooth=smooth)
            if near:                               # the round columns in the recessed floor, one in each notch
                for k in range(n):
                    a = phase + 2 * math.pi * k / n
                    p = (c[0] + (r_in - 1.2) * math.cos(a), c[1] + (r_in - 1.2) * math.sin(a))
                    m.lathe([(0.45, GARAGE), (0.45, GAP)], p, 8, 'Concrete2', close_top=False)
        m.cap(ring, FLATS, 'Roof')
        rr = outward(circle(c, rc, segs))
        m.wall(rr, FLATS, ROOF, 'Concrete2')
        m.cap(rr, ROOF, 'Roof')
        m.prism(outward(circle(c, rt, max(6, segs // 2))), ROOF, TOP, 'Concrete2', top='Roof')
        if near:                                   # a parapet ring on the flats' roof, the plant's cornice
            m.ledge(ring, FLATS - 0.4, FLATS + 1.1, 0.15, 'Concrete2', over=True)
            m.ledge(outward(circle(c, rt, segs // 2)), TOP - 0.6, TOP, 0.3, 'Concrete2', over=False)
    return m


# ---------------------------------------------------------------- 4. the deco tower with the pyramid
def tower_deco_pyramid(lod):
    near, far = lod == 'near', lod == 'far'
    name = 'tower-deco-pyramid'
    recs = records(NAMES[name])
    O = ORIGINS[name]
    R = lambda b: outward(local(b['p'], O))
    shaft = R(next(b for b in recs if 170 < b['h'] < 175))
    tier = R(next(b for b in recs if b['h'] > 180))
    base = R(next(b for b in recs if b['h'] == 79.3 and len(b['p']) > 10))
    annex = R(next(b for b in recs if b['h'] == 79.3 and len(b['p']) == 4))
    porch = R(next(b for b in recs if b['h'] < 15))
    SHAFT, ROOF, PEAK, TOP, BASE = 128.0, 141.0, 174.6, 184.0, 79.3
    S, T = 'LimestoneDeco', 'LimestoneTrim'
    if far:
        base = outward(simplify(base, 3.0))
    m = Mesh()
    m.grade = GROUND
    parts = [(base, BASE), (shaft, SHAFT), (porch, 13.8)]

    def face(i, e, y0, y1):
        if i == 2:                                 # the entrance between the wings: tall glass under a stone head
            if near:
                m.wall([e[0], e[1]], y0, 10.5, 'GlassDark', closed=False, fit=True)
                line_wall(m, e, 10.5, y1, T, fit=False)
            else:
                line_wall(m, e, y0, y1, 'GlassDark' if not far else S)
            return
        if near and e[2] > 2.5:
            m.pier_wall([e[0], e[1]], y0, y1, S, 3.0, 0.5, closed=False)
        else:
            line_wall(m, e, y0, y1, S)
    massing(parts, face)
    m.cap(base, BASE, 'Roof')
    m.cap(porch, 13.8, 'Roof')
    if near:
        m.ledge(base, BASE - 1.5, BASE, 0.4, T)
        m.ledge(shaft, SHAFT - 1.5, SHAFT, 0.4, T)
        m.ledge(porch, 12.8, 13.8, 0.3, T)
    # the top: a setback storey with cut corners to the roof, the pyramid, the figure
    m.cap(shaft, SHAFT, 'Roof')
    if near:
        m.pier_wall(tier, SHAFT, ROOF, S, 3.0, 0.4)
        m.ledge(tier, ROOF - 1.0, ROOF, 0.35, T, over=False)
    else:
        m.wall(tier, SHAFT, ROOF, S, fit=True)
    xs, zs = [p[0] for p in tier], [p[1] for p in tier]
    hx, hz = (max(xs) - min(xs)) / 2 - 0.2, (max(zs) - min(zs)) / 2 - 0.2
    cx, cz = (max(xs) + min(xs)) / 2, (max(zs) + min(zs)) / 2
    hip(m, cx, cz, hx, hz, ROOF, PEAK, 'MetalRoof')
    m.box(cx, cz, 1.1, 1.1, PEAK - 0.6, PEAK + 0.6, T)
    figure(m, (cx, cz), PEAK + 0.6, TOP, {'near': 10, 'mid': 6, 'far': 4}[lod], 'SteelBright')
    # the later wing behind: its own hipped glass top over the base
    if not far:
        xs, zs = [p[0] for p in annex], [p[1] for p in annex]
        ax, az = (max(xs) + min(xs)) / 2, (max(zs) + min(zs)) / 2
        hip(m, ax, az, (max(xs) - min(xs)) / 2 - 3.0, (max(zs) - min(zs)) / 2 - 3.0, BASE, BASE + 13.0, 'GlassDark')
    return m


def hip(m, cx, cz, hx, hz, y0, y1, mat):
    """A hipped roof on the axis-aligned rectangle (centre, half sizes) from y0 to the ridge at y1, all four faces
    at one slope (the ridge runs along the long side), its underside closed."""
    if hx >= hz:
        r0, r1 = (cx - hx + hz, cz), (cx + hx - hz, cz)
    else:
        r0, r1 = (cx, cz - hz + hx), (cx, cz + hz - hx)
    A, B, C, D = (cx - hx, y0, cz - hz), (cx + hx, y0, cz - hz), (cx + hx, y0, cz + hz), (cx - hx, y0, cz + hz)
    P, Q = (r0[0], y1, r0[1]), (r1[0], y1, r1[1])
    if hx >= hz:
        faces = [[A, B, Q, P], [C, D, P, Q], [D, A, P], [B, C, Q]]
    else:
        faces = [[B, C, Q, P], [D, A, P, Q], [A, B, P], [C, D, Q]]
    for f in faces:
        up_poly(m, [p for i, p in enumerate(f) if p not in f[:i]], mat)
    m.cap(outward([(A[0], A[2]), (B[0], B[2]), (C[0], C[2]), (D[0], D[2])]), y0, mat, up=False)


# ---------------------------------------------------------------- 5. the clock tower
def tower_clock(lod):
    near, far = lod == 'near', lod == 'far'
    name = 'tower-clock'
    recs = records(NAMES[name])
    O = ORIGINS[name]
    tw = outward(local(next(b for b in recs if b['h'] > 100)['p'], O))
    main = outward(local(next(b for b in recs if b['h'] < 100)['p'], O))
    rot, u, w, (u0, u1), (w0, w1) = min_rect(tw)
    T = turned(rot)
    half = min(u1 - u0, w1 - w0) / 2
    sq = lambda h: outward([T(-h, -h), T(h, -h), T(h, h), T(-h, h)])
    S, TR = 'Terracotta', 'TerracottaTrim'
    MAIN, CORN, SH1, SH2, CLK, DRUM, DOME, LANT, TOP = 61.5, 67.1, 95.0, 109.0, 102.0, 118.5, 123.0, 130.0, 133.5
    m = Mesh()
    m.grade = GROUND
    parts = [(main, CORN), (sq(half), SH1)]

    def face(i, e, y0, y1):
        if i == 0 and not far:
            line_wall(m, e, y0, MAIN, S)
            line_wall(m, e, MAIN, y1, TR, fit=False)
        else:
            line_wall(m, e, y0, y1, S)
    massing(parts, face)
    m.cap(main, CORN, 'Roof')
    if near:
        m.ledge(main, MAIN - 0.8, MAIN + 0.4, 0.9, TR)
        m.ledge(main, CORN - 0.6, CORN, 0.3, TR, over=False)
        m.ledge(main, 6.0, 7.0, 0.3, TR)
        m.ledge(sq(half), SH1 - 1.0, SH1, 0.5, TR)
    # the clock stage: narrower, a clock on each face; corner piers near
    k2 = half * 0.86
    m.cap(sq(half), SH1, 'Roof')
    m.wall(sq(k2), SH1, SH2, S if far else TR)
    m.cap(sq(k2), SH2, 'Roof')
    if not far:
        cr = 3.0
        for i in range(4):
            a = rot + i * math.pi / 2
            n = (math.cos(a), math.sin(a))                       # a face's outward normal
            t = (-n[1], n[0])
            c = (n[0] * (k2 + 0.15), n[1] * (k2 + 0.15))
            ring = [(c[0] + t[0] * cr * math.cos(th), CLK + cr * math.sin(th), c[1] + t[1] * cr * math.cos(th))
                    for th in (2 * math.pi * j / (16 if near else 8) for j in range(16 if near else 8))]
            up_face(m, ring, n, 'ClockFace')
            if near:                                             # the hands at ten past ten, a ring round the dial
                for ang, ln in ((math.radians(60), 2.0), (math.radians(150), 2.6)):
                    d = (math.cos(ang), math.sin(ang))
                    p = lambda s, q: (c[0] + n[0] * 0.08 + t[0] * (d[0] * s - d[1] * q), CLK + d[1] * s + d[0] * q,
                                      c[1] + n[1] * 0.08 + t[1] * (d[0] * s - d[1] * q))
                    up_face(m, [p(-0.3, -0.12), p(ln, -0.12), p(ln, 0.12), p(-0.3, 0.12)], n, 'Ink')
        if near:
            for sa, sb in ((-1, -1), (1, -1), (1, 1), (-1, 1)):     # corner piers that rise past the stage
                a, b = sa * (k2 - 0.5), sb * (k2 - 0.5)
                m.prism(outward([T(a - 1.0, b - 1.0), T(a + 1.0, b - 1.0), T(a + 1.0, b + 1.0), T(a - 1.0, b + 1.0)]),
                        SH1, SH2 + 2.5, TR)
    # the round stages: a colonnade, a smaller drum, the dome, the lantern, the finial
    segs = {'near': 16, 'mid': 12, 'far': 6}[lod]
    rd = k2 * 0.82
    if near:
        with m.shaded(RECESS):
            m.lathe([(rd - 1.2, SH2), (rd - 1.2, DRUM - 1.0)], (0, 0), segs, 'GlassDark', close_top=False)
        for j in range(8):
            a = rot + (j + 0.5) * math.pi / 4
            m.lathe([(0.45, SH2), (0.38, DRUM - 1.0)], (rd * 0.92 * math.cos(a), rd * 0.92 * math.sin(a)), 8, TR, close_top=False)
        m.lathe([(rd + 0.3, DRUM - 1.0), (rd + 0.3, DRUM), (rd - 0.8, DRUM)], (0, 0), segs, TR, close_top=False)
        with m.shaded(SOFFIT):
            m.lathe([(rd - 1.2, DRUM - 1.0), (rd + 0.3, DRUM - 1.0)], (0, 0), segs, TR, close_top=False)
        y = DRUM
    else:
        m.lathe([(rd, SH2), (rd, DRUM)], (0, 0), segs, TR, close_top=False, smooth=False)
        y = DRUM
    m.lathe([(rd - 0.8 if near else rd, y), (rd * 0.78, y), (rd * 0.78, DOME)], (0, 0), segs, TR, close_top=False, smooth=False)
    dome = [(rd * 0.78 * math.cos(t * math.pi / 2), DOME + (LANT - DOME) * math.sin(t * math.pi / 2)) for t in
            (0, 0.35, 0.65, 0.85)]
    m.lathe(dome + [(0.9, LANT), (0.9, LANT + 1.2), (0.0, TOP)], (0, 0), segs, TR)
    return m


def up_face(m, pts, n, mat):
    """A flat face that looks along the horizontal n whatever order its corners come in."""
    a = [pts[1][i] - pts[0][i] for i in range(3)]
    b = [pts[2][i] - pts[0][i] for i in range(3)]
    cr = (a[1] * b[2] - a[2] * b[1], a[0] * b[1] - a[1] * b[0])        # x and z of (b - a) x (c - a): along n
    m.poly(pts if cr[0] * n[0] + cr[1] * n[1] > 0 else pts[::-1], mat)


# ---------------------------------------------------------------- 6. the tower with the diamond top
def tower_diamond(lod):
    near, far = lod == 'near', lod == 'far'
    name = 'tower-diamond'
    O = ORIGINS[name]
    pts = [p for b in records(NAMES[name]) for p in local(b['p'], O)]
    # the four corners of the outline the three parts make together
    NW = min(pts, key=lambda p: p[0] + p[1])
    SE = max(pts, key=lambda p: p[0] + p[1])
    SW = min(pts, key=lambda p: p[0] - p[1])
    NE = max(pts, key=lambda p: p[0] - p[1])
    ring = outward([NW, NE, SE, SW])
    TOP, FALL, LOBBY = 177.4, 73.0, 8.0
    D = math.dist(NW, SE)
    u = ((SE[0] - NW[0]) / D, (SE[1] - NW[1]) / D)
    plane = lambda p: TOP - FALL + FALL * ((p[0] - NW[0]) * u[0] + (p[1] - NW[1]) * u[1]) / D
    G, GT = 'GranitePale', 'GranitePaleTrim'
    m = Mesh()
    m.grade = GROUND
    if near:
        m.arcade(ring, SKIRT, LOBBY - 1.4, LOBBY, GT, 'GlassDark', 6.0, 1.2, 2.0)
    elif not far:
        m.wall(ring, SKIRT, LOBBY, 'GlassDark', fit=True)
    y0 = SKIRT if far else LOBBY
    for a, b, L, mid, o in edges(ring):
        ya, yb = plane(a), plane(b)
        flat = min(ya, yb)
        if near:
            m.pier_wall([a, b], y0, flat, G, 3.0, 0.45, closed=False)
        else:
            m.wall([a, b], y0, flat, G, fit=True, closed=False)
        if abs(ya - yb) > 0.05:                    # the sloped top of the wall, up to the plane
            tu, tv = MATS[G]['tu'], MATS[G]['tv']
            pa, pb = (a[0], flat, a[1]), (b[0], flat, b[1])
            f = [pa, pb, (b[0], yb, b[1])] if yb > ya else [pa, pb, (a[0], ya, a[1])]
            uvs = [(math.dist(a, (p[0], p[2])) / tu, p[1] / tv) for p in f]
            m.face(f, G, uvs)
    # the top: one plane from the low corner to the high one, a cleft down its middle (a shallow diamond-shaped dent)
    P3 = lambda p, dy=0.0: (p[0], plane(p) + dy, p[1])
    if far:
        up_poly(m, [P3(p) for p in ring], 'GlassDiamond')
        return m
    mid = ((NW[0] + SE[0]) / 2, (NW[1] + SE[1]) / 2)
    g, dep = 2.2, 3.0
    side = (-u[1], u[0])                           # across the cleft
    Lp, Rp = (mid[0] + side[0] * g, mid[1] + side[1] * g), (mid[0] - side[0] * g, mid[1] - side[1] * g)
    pick = lambda p: (p[0] - mid[0]) * side[0] + (p[1] - mid[1]) * side[1]
    one = [c for c in (NE, SW) if pick(c) > 0][0]
    two = [c for c in (NE, SW) if pick(c) < 0][0]
    up_poly(m, [P3(NW), P3(one), P3(SE), P3(Lp)], 'GlassDiamond')
    up_poly(m, [P3(SE), P3(two), P3(NW), P3(Rp)], 'GlassDiamond')
    B = (mid[0], plane(mid) - dep, mid[1])
    with m.shaded(0.7):
        for f in ([P3(NW), P3(Lp), B], [P3(Lp), P3(SE), B], [P3(SE), P3(Rp), B], [P3(Rp), P3(NW), B]):
            up_poly(m, f, 'GlassDark')
    return m


# ---------------------------------------------------------------- the table
ORIGINS = {
    'tower-antennas': bbox_centre(NAMES['tower-antennas'], lambda b: b['h'] >= 200 and b.get('m') == 'glass'),
    'tower-setback-spire': bbox_centre(NAMES['tower-setback-spire'], lambda b: b['h'] > 100),
    'tower-round-twins': bbox_centre(NAMES['tower-round-twins'], lambda b: bool(b.get('mh'))),
    'tower-deco-pyramid': bbox_centre(NAMES['tower-deco-pyramid'], lambda b: b['h'] > 100),
    'tower-clock': bbox_centre(NAMES['tower-clock'], lambda b: b['h'] > 100),
    'tower-diamond': bbox_centre(NAMES['tower-diamond']),
}

LANDMARKS = {
    'tower-antennas': dict(replaces=NAMES['tower-antennas'], height=TOP_ANTENNA, kind='tower', build=tower_antennas,
                           origin_is='centre of the bounding box of the nine tubes'),
    'tower-setback-spire': dict(replaces=NAMES['tower-setback-spire'], height=423.2, kind='tower',
                                build=tower_setback_spire, origin_is='centre of the bounding box of the parts over 100 m'),
    'tower-round-twins': dict(replaces=NAMES['tower-round-twins'], height=179.2, kind='tower', build=tower_round_twins,
                              origin_is='centre of the bounding box of the two towers\' scalloped parts'),
    'tower-deco-pyramid': dict(replaces=NAMES['tower-deco-pyramid'], height=184.0, kind='tower',
                               build=tower_deco_pyramid, origin_is='centre of the shaft (the map\'s part over 100 m)'),
    'tower-clock': dict(replaces=NAMES['tower-clock'], height=133.5, kind='tower', build=tower_clock,
                        origin_is='centre of the clock tower (the map\'s part over 100 m)'),
    'tower-diamond': dict(replaces=NAMES['tower-diamond'], height=177.4, kind='tower', build=tower_diamond,
                          origin_is='centre of the footprint\'s bounding box'),
}
# the pictures (pictures.py): the skyline from the lake, 1.1 km out from the shore at eye height, looking west; where
# each near view's camera stands (x east, y north; else south-south-west)
PICTURES = dict(skyline=dict(eye=(2600.0, -250.0), look=(-1000.0, 0.0), lens=24),
                near_from={'tower-clock': (0.6, -0.8), 'tower-diamond': (-0.6, 0.8), 'tower-deco-pyramid': (0.0, 1.0)})
