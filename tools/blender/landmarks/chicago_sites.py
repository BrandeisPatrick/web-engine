"""Chicago's second set of landmarks (chicago.py merges its tables): eight towers of the lake front, the river and the
Loop and the great mart on the north bank, each built from code at three levels inside its baked footprint (samples/public/chicago/map/city.json).

  tower-white-slab    the plain white shaft at the park's north end, upright granite ribs from the street to the top
  tower-chevron       its neighbour: stacked gables on all four sides under a steep point and a spire
  tower-three-stems   three glass stems of three heights by the river mouth, each a stack of tapers, wide and narrow
                      by turns, the middle one standing clear of the ground over a drive
  tower-wave          the white tower whose balconies swell and sink, no two floors alike
  tower-lantern       the rose tower south of the antennas with a glass drum and four small ones for a crown
  tower-pinnacles     the umber granite tower with a turret on every setback and two spires
  tower-swept         the slab whose two long sides sweep out to the street like a skirt
  mart                the limestone trade mart that fills two blocks of the north bank: the map has only its turrets, so
                      this one stands on a site of its own with its own colliders
  tower-river-curve   the green mirror that bends with the river where its branches meet, on a striped stone foot

Heights are the buildings' public figures where the map's differ by little; walls stand on the map's outlines, which are
the game's colliders, and only fins, slabs and canopies above head height pass them, by 1.2 m at the most.
"""
import math

from mesh import Mesh, RECESS, SKIRT, SOFFIT, offset, outward, simplify, cells, tile
from models import GROUND, bbox_centre, edges, local, records
from shapes import loft, spire
from towers import (box, canopy, chamfered, cross_gable, curve, frame, notched, parapet, pinnacle, plant, pyramid,
                    rings_between, terrace, walls)

NAMES = {
    'tower-white-slab': 'Aon Center',
    'tower-chevron': 'Two Prudential Plaza',
    'tower-three-stems': 'St. Regis Chicago',
    'tower-wave': ['Radisson Blu Aqua Hotel, Chicago', 'Aqua'],
    'tower-lantern': '311 South Wacker Drive',
    'tower-pinnacles': 'Franklin Center North Tower',
    'tower-swept': 'Chase Tower',
    'tower-river-curve': '333 Wacker Drive',
    'mart': 'Merchandise Mart',
}


def recs(name, pred=lambda b: True):
    """The landmark's map records that pass pred: [(outward ring round its origin, height, the record)]."""
    O = ORIGINS[name]
    return [(outward(local(b['p'], O)), float(b['h']), b) for b in records(NAMES[name]) if pred(b)]


def start():
    m = Mesh()
    m.grade = GROUND
    return m


# ---------------------------------------------------------------- the white slab
def tower_white_slab(lod):
    """Mid and far: the ribs painted, the dark plant band under the solid top. Near: ribs of a V in plan down the whole
    height, notched corners, a tall lobby behind square piers."""
    near, far = lod == 'near', lod == 'far'
    ring0, _, _ = recs('tower-white-slab')[0]
    T, hx, hz, _ = frame(ring0)
    m, TOP, LOBBY = start(), 346.0, 13.0
    ring = box(T, hx, hz) if far else notched(T, hx, hz, 1.8)
    G, W = 'GraniteWhite', 'GraniteWhiteTrim'
    long = [k for k, e in enumerate(edges(ring)) if e[2] > 4]
    short = [k for k in range(len(ring)) if k not in long]
    if far:
        m.wall(ring, SKIRT, TOP - 12, G, fit=True)
    else:
        m.arcade(ring, SKIRT, LOBBY - 1.4, LOBBY, W, 'GlassDark', 6.1, 1.0, 1.7, 1.0)      # (the notches: plain wall)
        walls(m, ring, LOBBY, TOP - 12, G, lod, 3.05, 0.45, skip=short)
        with m.shaded(0.6):                                    # the notches: a strip of dark glass up each corner
            m.wall(ring, LOBBY, TOP - 12, 'GlassDark', mats=['GlassDark' if k in short else None for k in range(len(ring))])
    m.wall(ring, TOP - 12, TOP - 8, 'LouverRib')
    m.wall(ring, TOP - 8, TOP, W)
    parapet(m, ring, TOP - 3.0, TOP, W, 0.8, lod)
    if near:
        for k in long:                                         # the ribs: a V in plan on every bay line
            a, b, L, mid, o = edges(ring)[k]
            n = max(1, round(L / 3.05))
            ex, ez = (b[0] - a[0]) / L, (b[1] - a[1]) / L
            P = lambda s, d, y: (a[0] + ex * s + o[0] * d, y, a[1] + ez * s + o[1] * d)
            for j in range(1, n):
                s, w, d = j * L / n, 0.46, 0.55
                for s0, d0, s1, d1, sh in ((s - w, 0, s, d, 0.92), (s, d, s + w, 0, 1.0)):
                    with m.shaded(sh):
                        m.poly([P(s0, d0, LOBBY), P(s1, d1, LOBBY), P(s1, d1, TOP - 8), P(s0, d0, TOP - 8)], W)
            canopy(m, edges(ring)[k], 14, 1.1, 5.2, 'SteelBright')
        m.ledge(ring, LOBBY - 0.4, LOBBY + 0.3, 0.3, W)
    if not far:
        plant(m, T, hx * 0.5, hz * 0.42, TOP - 3.0, 2.6)
    return m


# ---------------------------------------------------------------- the stacked gables
def tower_chevron(lod):
    """Every level: the shaft, four gabled tiers, the point and the spire. Mid and near cut the shaft's corners in a
    notch; near stands real piers and runs a bright band up every gable."""
    near, far = lod == 'near', lod == 'far'
    ring0, _, _ = recs('tower-chevron')[0]
    T, hx, hz, _ = frame(ring0)
    hx, hz = hx - 0.4, hz - 0.4
    m, LOBBY, SHAFT = start(), 11.0, 172.0
    G, W, R = 'GraniteSlate', 'GraniteSlateTrim', 'MetalRoof'
    ring = box(T, hx, hz) if far else notched(T, hx, hz, 3.0, 4.0)
    if far:
        m.wall(ring, SKIRT, SHAFT, G, fit=True)
    else:
        m.arcade(ring, SKIRT, LOBBY - 1.5, LOBBY, W, 'GlassDark', 6.0, 1.2, 1.6, 0.9)
        walls(m, ring, LOBBY, SHAFT, G, lod, 3.0, 0.4)
        if near:
            m.ledge(ring, LOBBY - 0.3, LOBBY + 0.5, 0.35, W)
            for y in (60.0, 116.0):
                m.ledge(ring, y, y + 0.8, 0.3, W)
            for e in edges(ring):
                if e[2] > 20:
                    canopy(m, e, 12, 1.1, 5.0, 'SteelBright')
    terrace(m, ring, SHAFT, W, lod)
    # (half sizes, foot, eave, peak) of the gabled tiers, each foot inside the roof below it
    tiers = [(hx - 2.6, hz - 1.6, SHAFT, 188.0, 201.0), (hx - 5.2, hz - 5.6, 186.0, 209.0, 223.0),
             (hx - 7.9, hz - 10.0, 207.0, 229.0, 243.0), (hx - 10.6, hz - 14.6, 227.0, 246.0, 259.0)]
    for ax, az, y0, eave, peak in (tiers[::2] if far else tiers):
        r4 = box(T, ax, az)
        cross_gable(m, r4, y0, eave, peak, G, R, 'SteelBright' if near else None, 0.7)
        if near:                                               # a turret on each corner of the tier
            for sa in (-1, 1):
                for sb in (-1, 1):
                    pinnacle(m, T, sa * (ax - 0.6), sb * (az - 0.6), 0.75, eave - 3, eave + 3.5, eave + 7.5, W)
    d = 9.4                                                    # the point: a square turned 45 degrees to the walls
    q = outward([T(d, 0), T(0, d), T(-d, 0), T(0, -d)])
    m.wall(q, 244.0, 252.0, W)
    pyramid(m, q, 252.0, 281.0, R)
    if near:
        for p in q:
            m.beam((p[0], 252.0, p[1]), (0, 281.0, 0), 0.35, 'SteelBright')
    spire(m, (0.0, 0.0), 276.0, 303.0, 1.1 if far else 0.9, 4 if far else 8, 'SteelBright', rings=(283.0, 288.0) if near else ())
    return m


# ---------------------------------------------------------------- the three stems
def tower_three_stems(lod):
    """Each stem is a stack of tapers one after the other, wide to narrow and back, its neighbour at the other phase; the
    wide ends pale, the narrow deep. Near: a slab's edge every third floor, mullion fins on the lowest lengths, the
    columns and the drive under the middle stem; the tall stem's open floors near its top."""
    near, far = lod == 'near', lod == 'far'
    m, N = start(), 'tower-three-stems'
    parts = sorted(recs(N, lambda b: b['h'] > 100), key=lambda r: -r[1])
    TOPS = (363.0, 262.0, 183.0)                               # the stems' built heights
    GAP = (311.0, 318.5)                                       # the floors left open to the wind
    tones = ('GlassTealDeep', 'GlassTeal', 'GlassTealPale')
    for k, (ring0, _, b) in enumerate(parts):
        T, hx, hz, _ = frame(ring0)
        top, y0 = TOPS[k], 5.0 if b.get('mh') else SKIRT
        n = max(3, round(top / (60.0 if far else 30.0)))
        if n % 2 == 0:
            n += 1
        size = lambda i: (hx - (0.1 if (i + k) % 2 else 2.3), hz - (0.1 if (i + k) % 2 else 2.3))
        ys = [y0] + [top * i / n for i in range(1, n + 1)]
        lobby = 9.0 if not far else y0
        for i in range(n):
            A, B, ya, yb = box(T, *size(i)), box(T, *size(i + 1)), ys[i], ys[i + 1]
            grow = (i + k) % 2 == 0
            mat = tones[1 if far else 2 if grow else 0]
            if i == 0 and not far:                             # the lobby: clear glass under the first taper
                m.wall(A, y0, lobby, 'GlassDark', fit=True)
                if near:
                    m.ledge(A, lobby - 0.4, lobby + 0.2, 0.3, 'SteelBright')
                ya = lobby
            cut = k == 0 and not far and ya < GAP[0] < yb
            if cut:                                            # a dark floor set back, the taper going on over it
                f = lambda y: [tuple(p[j] + (q[j] - p[j]) * (y - ya) / (yb - ya) for j in (0, 1)) for p, q in zip(A, B)]
                lo, hi = f(GAP[0]), f(GAP[1])
                loft(m, A, ya, lo, GAP[0], mat)
                m.cap(lo, GAP[0], 'Roof')
                with m.shaded(0.35):
                    m.wall(offset(lo, -2.4), GAP[0], GAP[1], 'LouverRib')
                m.cap(hi, GAP[1], 'SteelGrey', up=False)
                for p, q in zip(lo, hi):
                    m.beam((p[0] * 0.97, GAP[0], p[1] * 0.97), (q[0] * 0.97, GAP[1], q[1] * 0.97), 0.9, 'SteelGrey')
                loft(m, hi, GAP[1], B, yb, mat)
            else:
                loft(m, A, ya, B, yb, mat)
            if near:                                           # the slabs' edges, pale lines that follow the taper
                for y in rings_between(A, ya, yb, 9.6):
                    if cut and GAP[0] - 1 < y < GAP[1] + 1:
                        continue
                    t = (y - ya) / (yb - ya)
                    m.ledge([tuple(p[j] + (q[j] - p[j]) * t for j in (0, 1)) for p, q in zip(A, B)], y, y + 0.35, 0.14, 'SteelBright', over=False)
        A = box(T, *size(n))
        parapet(m, A, top - 2.0, top, 'SteelBright', 0.5, lod)
        if b.get('mh') and not far:                            # the middle stem over the drive: its underside and columns
            A0 = box(T, *size(0))
            m.cap(A0, y0, 'SteelGrey', up=False)
            for sa in (-0.8, -0.27, 0.27, 0.8):
                for sb in (-0.8, 0.8):
                    c = T(sa * (hx - 2.6), sb * (hz - 2.6))
                    m.lathe([(0.7, SKIRT), (0.7, y0)], c, 8 if near else 5, 'Concrete2', close_top=False)
            core = box(T, hx * 0.35, hz * 0.5)
            m.wall(core, SKIRT, y0, 'GlassDark')
        elif b.get('mh'):
            m.cap(box(T, *size(0)), y0, 'SteelGrey', up=False)
        if near:
            plant(m, T, hx * 0.45, hz * 0.45, top - 2.0, 1.8)
    for ring0, h, _ in recs(N, lambda b: b['h'] < 100):        # the low block east of them
        T, hx, hz, _ = frame(ring0)
        r = box(T, hx, hz)
        m.wall(r, SKIRT, h, 'GlassTeal', fit=True)
        parapet(m, r, h - 1.2, h, 'SteelBright', 0.5, lod)
        if near:
            for y in rings_between(r, 5.0, h, 9.6):
                m.ledge(r, y, y + 0.35, 0.14, 'SteelBright', over=False)
    return m


# ---------------------------------------------------------------- the wave
def tower_wave(lod):
    """Near: every floor's slab as built, its edge drawn by slow waves that lean from floor to floor, before a plain
    glass wall. Mid and far: one skin that follows the same waves, its slabs painted."""
    near, far = lod == 'near', lod == 'far'
    m, N = start(), 'tower-wave'
    ring0, _, _ = recs(N, lambda b: b['h'] > 100)[0]
    T, hx, hz, _ = frame(ring0)
    TOP, F0, FLOORS = 261.8, 12.8, 77                          # the first deck's height; decks above the podium
    H = (TOP - 2.6 - F0) / FLOORS
    gx, gz = hx - 3.2, hz - 3.2                                # the glass wall

    def out(t, y):
        """How far the slab at height y stands out at t of the way round: 0.3 to 3.4 m."""
        a = 2 * math.pi * t
        v = (math.sin(3 * a + y / 21.0) * 0.5 + math.sin(5 * a - y / 13.0 + 1.3) * 0.32 + math.sin(2 * a + y / 37.0 + 4.0) * 0.38)
        return 1.8 + 1.6 * math.tanh(2.1 * v)

    def ring_of(y, n):
        """The slab's outline: n points round the glass wall, each moved out by the wave."""
        base, per = box(T, gx, gz), 4 * (gx + gz)
        L = [math.dist(a, b) for a, b in zip(base, base[1:] + base[:1])]
        pts = []
        counts = [max(2, round(n * l / per)) for l in L]
        es = edges(base)
        for i, ((a, b, l, _, o), cnt) in enumerate(zip(es, counts)):
            q = es[i - 1][4]                                   # the corner before this side, out along both walls
            d = out(math.atan2(a[1], a[0]) / (2 * math.pi), y) * 0.8
            pts.append((a[0] + (o[0] + q[0]) * d, a[1] + (o[1] + q[1]) * d))
            for k in range(cnt):
                s = (k + 0.5) / cnt
                p = (a[0] + (b[0] - a[0]) * s, a[1] + (b[1] - a[1]) * s)
                d = out(math.atan2(p[1], p[0]) / (2 * math.pi), y)
                pts.append((p[0] + o[0] * d, p[1] + o[1] * d))
        return pts
    glass = box(T, gx, gz)
    if near:
        with m.shaded(0.75):
            m.wall(glass, 0.0, TOP - 2.6, 'GlassSilver', fit=True)
        for f in range(FLOORS + 1):
            y = F0 + f * H
            r = ring_of(y, 26)
            m.wall(r, y - 0.42, y, 'WheelWhite')
            for k in range(len(r)):                            # its underside (seen from the street) and its top
                a, b = r[k], r[(k + 1) % len(r)]
                ia, ib = [tuple(p[j] * 0.70 for j in (0, 1)) for p in (a, b)]
                with m.shaded(0.62):
                    m.poly([(ia[0], y - 0.42, ia[1]), (ib[0], y - 0.42, ib[1]), (b[0], y - 0.42, b[1]), (a[0], y - 0.42, a[1])], 'WheelWhite')
        m.cap(ring_of(TOP - 2.6, 26), TOP - 2.6, 'Roof')
    else:
        n, step = (4, 11) if far else (14, 4)
        fl = list(range(0, FLOORS, step)) + [FLOORS]
        rows = [(F0 + f * H, ring_of(F0 + f * H, n)) for f in fl]
        tu = tile('WaveDecks')[0]
        per = sum(math.dist(a, b) for a, b in zip(rows[0][1], rows[0][1][1:] + rows[0][1][:1]))
        reps, cnt = max(1, round(per / tu)), len(rows[0][1])
        for (ya, A), (yb, B), fa, fb in zip(rows, rows[1:], fl, fl[1:]):
            for k in range(cnt):
                j, u0, u1 = (k + 1) % cnt, reps * k / cnt, reps * (k + 1) / cnt
                m.face([(A[k][0], ya, A[k][1]), (A[j][0], ya, A[j][1]), (B[j][0], yb, B[j][1]), (B[k][0], yb, B[k][1])], 'WaveDecks',
                       [(u0, fa / 4), (u1, fa / 4), (u1, fb / 4), (u0, fb / 4)], smooth=True)
        m.cap(rows[-1][1], TOP - 2.6, 'Roof')
        m.wall(glass, 0.0, F0, 'GlassDark', fit=True)
    core = box(T, gx * 0.55, gz * 0.6)
    m.wall(core, TOP - 2.6, TOP, 'LouverRib')
    m.cap(core, TOP, 'Roof')
    for ring1, h, _ in recs(N, lambda b: b['h'] < 100):        # the podium: glass behind white frames, a planted roof
        r = outward(simplify(ring1, 3.0 if far else 0.5))
        if far:
            m.wall(r, SKIRT, h, 'GlassDark', fit=True)
        else:
            m.arcade(r, SKIRT, 5.2, 6.0, 'Concrete2', 'GlassDark', 7.0, 0.7, 1.4 if near else 0.4, 0.7)
            m.wall(r, 6.0, h - 1.2, 'GlassSilver', fit=True)
            m.wall(r, h - 1.2, h, 'Concrete2')
        m.cap(r, h, 'CanvasGreen')
    low = box(T, gx, gz)
    m.wall(low, SKIRT, 0.0, 'Concrete2')
    return m


# ---------------------------------------------------------------- the lantern
def tower_lantern(lod):
    """The eight-sided shaft with its two lower wings on the map's parts, the crown's glass drum among four small ones.
    Near: real piers, turrets on the shaft's shoulders, steel rings and ribs on the drums."""
    near, far = lod == 'near', lod == 'far'
    m, N = start(), 'tower-lantern'
    G, W = 'ConcreteRose', 'ConcreteRoseTrim'
    P = recs(N)
    shaft = next(r for r, h, _ in P if h == 261)
    foot = next(r for r, h, _ in P if h < 12)
    r = outward(simplify(foot, 3.5 if far else 0.4))
    T, hx, hz, c = frame(shaft)
    if far:
        m.wall(r, SKIRT, 10.6, W)
    else:
        m.arcade(r, SKIRT, 8.2, 10.6, W, 'GlassDark', 6.0, 1.1, 1.5 if near else 0.4, 0.9, min_len=4.0)
    m.cap(r, 10.6, 'Roof')
    oct8 = chamfered(T, hx, hz, 11.5)
    y0 = SKIRT if far else 10.6

    def lobby(ring, short=4.0):
        if near:
            m.arcade(ring, SKIRT, 8.6, 10.6, W, 'GlassDark', 6.0, 1.1, 1.5, 0.9, min_len=short)
        elif not far:
            m.wall(ring, SKIRT, 8.6, 'GlassDark', fit=True)
            m.wall(ring, 8.6, 10.6, W)
    lobby(oct8)
    walls(m, oct8, y0, 252.0, G, lod, 3.0, 0.45)
    m.wall(oct8, 252.0, 261.0, W)
    if near:
        for y in (59.0, 122.0, 188.0, 251.4):
            m.ledge(oct8, y, y + 0.9, 0.35, W)
    parapet(m, oct8, 259.6, 261.0, W, 0.7, lod)
    for ring1, h, b in P:                                      # the wings on the cut corners, at their own heights
        if h in (203, 188) and not (far and h == 188):
            lobby(ring1)
            walls(m, ring1, y0, h, G, lod, 3.0, 0.4)
            m.cap(ring1, h, 'Roof')
        elif h == 59 and not far:
            lobby(ring1)
            walls(m, ring1, y0, h, G, 'mid', 3.0, 0.0)
            m.cap(ring1, h, 'Roof')
    if near:
        for sa, sb in ((1, 0.42), (1, -0.42), (-1, 0.42), (-1, -0.42), (0.42, 1), (-0.42, 1), (0.42, -1), (-0.42, -1)):
            pinnacle(m, T, sa * (hx - 1.0), sb * (hz - 1.0), 0.9, 258.0, 266.0, 271.0, W)
    mains = [x for x in P if x[2].get('m') == 'glass']
    for ring1, h, b in mains:
        cc = tuple(sum(p[j] for p in ring1) / len(ring1) for j in (0, 1))
        rad = sum(math.dist(p, cc) for p in ring1) / len(ring1)
        big = h > 290
        segs = (24 if big else 12) if near else (12 if big else 8) if not far else (8 if big else 3)
        yb = 259.6 if big else 261.0
        m.lathe([(rad + 0.8, yb), (rad + 0.8, yb + 6.0)], cc, segs, W, smooth=False, close_top=False)
        m.lathe([(rad + 0.8, yb + 6.0), (rad, yb + 6.0)], cc, segs, W, smooth=False, close_top=False)
        m.lathe([(rad, yb + 6.0), (rad, h - 1.0)], cc, segs, 'GlassLantern', close_top=False)
        m.lathe([(rad + 0.35, h - 1.0), (rad + 0.35, h)], cc, segs, 'SteelBright', smooth=False)
        if near:
            for k in range(segs // 2):                         # the drum's ribs
                a = 4 * math.pi * k / segs
                p = (cc[0] + (rad + 0.2) * math.cos(a), cc[1] + (rad + 0.2) * math.sin(a))
                m.beam((p[0], yb + 6.0, p[1]), (p[0], h - 1.0, p[1]), 0.4, 'SteelBright')
            for y in rings_between(None, yb + 6.0, h - 1.0, 5.5):
                m.lathe([(rad + 0.05, y), (rad + 0.4, y), (rad + 0.4, y + 0.4), (rad + 0.05, y + 0.4)], cc, segs, 'SteelBright', smooth=False, close_top=False)
    if not far:
        for ring1, h, b in P:
            if h in (269, 275):
                m.wall(ring1, 259.6, h, W)
                m.cap(ring1, h, 'Roof')
    return m


# ---------------------------------------------------------------- the pinnacles
def tower_pinnacles(lod):
    """Five tiers of umber granite, paler with height, a turret on every shoulder of the upper ones, two spires on the
    crown. Near: real piers, belts, the tall arched entrance."""
    near, far = lod == 'near', lod == 'far'
    m, N = start(), 'tower-pinnacles'
    P = recs(N)
    main = next(r for r, h, _ in P if h > 100)
    T, hx, hz, c = frame(main)
    W, LOBBY = 'GraniteUmberTrim', 14.0
    tiers = [(hx - 0.2, hz - 0.2, 5.0, 120.0, 'GraniteUmber'), (hx - 4.0, hz - 1.6, 5.0, 190.0, 'GraniteUmber'),
             (hx - 9.0, hz - 3.0, 4.0, 234.0, 'GraniteUmberHigh'), (hx - 14.0, hz - 5.0, 3.0, 262.0, 'GraniteUmberHigh'),
             (hx - 19.0, hz - 9.0, 2.0, 272.0, 'GraniteUmberHigh')]
    y = SKIRT
    for i, (ax, az, nt, top, mat) in enumerate(tiers):
        r = box(T, ax, az) if far else notched(T, ax, az, nt, nt * 0.8)
        if i == 0 and not far:
            m.arcade(r, SKIRT, LOBBY - 2.0, LOBBY, W, 'GlassDark', 6.0, 1.5, 1.8 if near else 0.4, 1.0)
            y = LOBBY
        walls(m, r, y, top - 2.5, mat, lod, 3.0, 0.4)
        m.wall(r, top - 2.5, top, W)
        terrace(m, r, top, W, lod, 0.9)
        if near:
            m.ledge(r, top - 2.8, top - 2.2, 0.4, W)
            if i == 0:
                for yy in (LOBBY, 63.0):
                    m.ledge(r, yy, yy + 0.8, 0.4, W)
        if i in (1, 2, 3) and not far:                         # the turrets stand on the shoulders the notches leave
            for sa in (-1, 1):
                for sb in (-1, 1):
                    pinnacle(m, T, sa * (ax - nt / 2 - 0.2), sb * (az - nt * 0.4 - 0.2), nt * 0.36, top - 14.0, top + 5.0, top + 13.0, W, 'MetalRoof')
        y = top
    for sa in (-1, 1):                                         # the spires
        cc = T(sa * (hx - 24.0), 0.0)
        m.lathe([(2.4, 271.0), (2.4, 279.0), (1.5, 280.0), (1.2, 288.0), (0.6, 289.0), (0.35, 300.0), (0.0, 306.9)], cc,
                4 if far else 8, 'SteelBright' if not far else 'SteelGrey', smooth=False)
    if not far:
        plant(m, T, hx - 27.0, hz - 13.0, 272.0, 5.0)
    for ring1, h, _ in P:                                      # the low block on its south side
        if h < 100:
            r = box(*frame(ring1)[:3])
            walls(m, r, SKIRT if far else LOBBY, h, 'GraniteUmber', lod, 3.0, 0.35)
            if not far:
                m.arcade(r, SKIRT, LOBBY - 2.0, LOBBY, W, 'GlassDark', 6.0, 1.5, 1.4 if near else 0.4, 0.9)
            m.cap(r, h, 'Roof')
    return m


# ---------------------------------------------------------------- the swept slab
def tower_swept(lod):
    """The two long sides follow one curve from the street to the shaft; the short ends are solid stone between them.
    Near: ten great ribs down each long side, the glass of the lobby set back under the first floors."""
    near, far = lod == 'near', lod == 'far'
    m, N = start(), 'tower-swept'
    pts = [p for r, _, _ in recs(N, lambda b: b['h'] < 240) for p in r]
    T, hx, hz, c = frame(outward(simplify(pts, 0.1)))
    TOP, SLIM, W, G = 259.0, 11.2, 'GraniteBuffTrim', 'GraniteBuff'
    half = lambda y: SLIM + (hz - 0.4 - SLIM) * math.exp(-max(0.0, y) / 46.0)
    ys = [SKIRT, 40.0, 100.0, 250.0] if far else [SKIRT, 11.0, 20.0, 32.0, 46.0, 64.0, 86.0, 114.0, 150.0, 200.0, 250.0]
    if not far:
        ys = [SKIRT, 11.0] + ys[2:]
    tu, tv = tile(G)
    bays = round(2 * hx / (tu / cells(G)[0]))
    for sgn in (-1, 1):
        for ya, yb in zip(ys, ys[1:]):
            da, db = half(ya), half(yb)
            lob = not far and yb <= 11.0
            if lob:
                da, db = half(11.0) - 2.4, half(11.0) - 2.4
            q = [(-hx, sgn * da, ya), (hx, sgn * da, ya), (hx, sgn * db, yb), (-hx, sgn * db, yb)]
            uv = [(0, ya / tv), (bays / 2, ya / tv), (bays / 2, yb / tv), (0, yb / tv)]
            if sgn < 0:                                        # facing north: left to right is east to west
                q, uv = [q[1], q[0], q[3], q[2]], uv
            f = [(T(a, b)[0], y, T(a, b)[1]) for a, b, y in q]
            with m.shaded(RECESS if lob or near else 1.0):
                m.face(f, 'GlassDark' if lob else G, uv)
    r = box(T, hx, half(250.0))
    m.wall(r, 250.0, TOP, 'LouverRib' if not far else W)
    parapet(m, r, TOP - 1.4, TOP, W, 0.6, lod)
    for sgn in (-1, 1):                                        # the ends: solid, their outline the two curves
        for ya, yb in zip(ys, ys[1:]):
            da, db = half(ya), half(yb)
            a0, a1, b0, b1 = T(sgn * hx, -da), T(sgn * hx, da), T(sgn * hx, -db), T(sgn * hx, db)
            f = [(a0[0], ya, a0[1]), (a1[0], ya, a1[1]), (b1[0], yb, b1[1]), (b0[0], yb, b0[1])]
            m.poly(f[::-1] if sgn > 0 else f, W)
    if far:
        return m
    # the ribs: a stone fin on every fourth bay line, following the curve, 0.9 m proud of the glass
    n = 10
    for sgn in (-1, 1):
        for k in range(n + 1):
            a = -hx + 2 * hx * k / n
            w = 0.75
            a0, a1 = max(-hx, a - w), min(hx, a + w)
            for ya, yb in zip(ys, ys[1:]):
                da, db = half(ya), half(yb)
                P = lambda aa, dd, y: (T(aa, sgn * dd)[0], y, T(aa, sgn * dd)[1])
                pro = 0.35
                back = 3.0 if yb <= 11.0 else 0.2
                fr = [P(a0, da + pro, ya), P(a1, da + pro, ya), P(a1, db + pro, yb), P(a0, db + pro, yb)]
                m.poly(fr if sgn > 0 else fr[::-1], W)
                if near:
                    with m.shaded(0.8):
                        for aa, flip in ((a0, False), (a1, True)):
                            if abs(aa) > hx - 0.01:            # the end wall is there
                                continue
                            sd = [P(aa, da - back, ya), P(aa, da + pro, ya), P(aa, db + pro, yb), P(aa, db - back, yb)]
                            m.poly(sd if (sgn > 0) != flip else sd[::-1], W)
        with m.shaded(SOFFIT):                                 # over the lobby's glass
            h1, d1 = half(11.0), half(11.0) - 2.4
            q = [T(-hx, sgn * d1), T(hx, sgn * d1), T(hx, sgn * h1), T(-hx, sgn * h1)]
            q = [(p[0], 11.0, p[1]) for p in q]
            m.poly(q[::-1] if sgn > 0 else q, W)
    if near:
        for y in (86.0, 164.0):                                # the plant floors, dark bands between the ribs
            for sgn in (-1, 1):
                d = half(y + 3) + 0.12
                q = [(T(-hx, sgn * (half(y) + 0.12)), y), (T(hx, sgn * (half(y) + 0.12)), y), (T(hx, sgn * (half(y + 6) + 0.12)), y + 6), (T(-hx, sgn * (half(y + 6) + 0.12)), y + 6)]
                f = [(p[0], yy, p[1]) for p, yy in q]
                m.poly(f if sgn > 0 else f[::-1], 'LouverRib')
    plant(m, T, hx * 0.7, SLIM * 0.5, TOP - 1.4, 1.2)
    return m


# ---------------------------------------------------------------- the river's curve
def tower_river_curve(lod):
    """The curve drawn smooth through the map's corners, mirror glass on a foot of banded stone; the town side straight,
    its top cut back in two steps. Near: a steel line on every second floor and round windows in the foot's plant wall."""
    near, far = lod == 'near', lod == 'far'
    m, N = start(), 'tower-river-curve'
    ring0, _, _ = recs(N)[0]
    TOP, FOOT, W = 148.0, 15.0, 'SteelBright'
    pts = ring0
    # the straight sides are the three longest edges; the rest is the river's line
    es = sorted(range(len(pts)), key=lambda k: -edges(pts)[k][2])[:3]
    chain, k = [], (max(es) + 1) % len(pts) if sorted(es) == list(range(min(es), min(es) + 3)) else None
    if k is None:                                              # the three wrap round the list's end
        k = next((j + 1) % len(pts) for j in es if (j + 1) % len(pts) not in es)
    while k not in es:
        chain.append(pts[k])
        k = (k + 1) % len(pts)
    chain.append(pts[k])
    town = [pts[(k + j) % len(pts)] for j in range(1, 3)]
    line = chain[::3] + ([chain[-1]] if (len(chain) - 1) % 3 else []) if far else curve(chain, 2) if near else chain
    ring = [tuple(p) for p in line] + town
    G = 'GlassRiver'
    if far:
        m.wall(ring, SKIRT, FOOT, 'MarbleGreen')
    else:                                                      # the foot: green stone and pale granite in bands
        y, k = SKIRT, 0
        for yy in (1.2, 3.4, 4.2, 6.4, 7.2, 9.4, 10.2, 12.4, 13.2, FOOT):
            m.wall(ring, y, yy, 'MarbleGreen' if k % 2 else 'GranitePaleTrim')
            y, k = yy, k + 1
        m.ledge(ring, FOOT - 0.5, FOOT + 0.3, 0.45, W)
    CUT = 128.0
    m.wall(ring, FOOT, CUT, G, fit=False)
    # the top: the town side set back in two steps, the river side running on
    n = edges(ring)[len(line)][4]
    step = lambda d: outward([tuple(p) for p in line] + [tuple(town[j][i] - n[i] * d for i in (0, 1)) for j in (0, 1)])
    s1, s2 = step(7.0), step(13.0)
    m.cap(ring, CUT, 'Roof')
    m.wall(s1, CUT, TOP - 9, G)
    m.cap(s1, TOP - 9, 'Roof')
    m.wall(s2, TOP - 9, TOP - 5, 'LouverRib')
    m.wall(s2, TOP - 5, TOP, G)
    parapet(m, s2, TOP - 1.5, TOP, W, 0.5, lod)
    if near:
        for y in rings_between(None, FOOT, CUT, 8.2):
            m.ledge(ring, y, y + 0.25, 0.16, W, over=False)
        for e in edges(ring):                                  # round vents along the foot, a door canopy on the town side
            if e[2] > 25:
                canopy(m, e, 12, 1.1, 4.4, W)
        for k in range(1, len(line) - 1, 2):
            a, b, L, q, o = edges(ring)[k]
            if L < 3:
                continue
            t = ((b[0] - a[0]) / L, (b[1] - a[1]) / L)
            disc = [(q[0] + o[0] * 0.12 + t[0] * 1.1 * math.cos(j * math.pi / 5), 8.3 + 1.1 * math.sin(j * math.pi / 5),
                     q[1] + o[1] * 0.12 + t[1] * 1.1 * math.cos(j * math.pi / 5)) for j in range(10)]
            m.poly(disc, 'SteelBlack')
    return m


# ---------------------------------------------------------------- the mart
MART_AT = (-478.0, -670.0)                                     # bake frame: the middle of its site
MART_RING = [(-587.5, -720.0), (-370.5, -723.0), (-370.5, -631.0), (-377.5, -622.4), (-545.5, -619.5)]      # its walls (the south-east corner cut: the street turns there)


def mart(lod):
    """Eighteen floors of limestone piers round two blocks, a turret on each corner, two over the roof, the tall middle
    tower on the river front. Near: real piers, the shop windows of the foot in deep bays, a crest on every top."""
    near, far = lod == 'near', lod == 'far'
    m, G, W = start(), 'LimestoneMart', 'LimestoneMartTrim'
    BASE, ROOF = 11.0, 62.0
    ring = outward(local(MART_RING, MART_AT))
    P = [(outward(local(b['p'], MART_AT)), float(b['h'])) for b in records(NAMES['mart'])]
    if far:
        m.wall(ring, SKIRT, ROOF, G, fit=True)
    else:
        m.arcade(ring, SKIRT, BASE - 2.2, BASE, W, 'GlassDark', 6.0, 1.3, 1.1 if near else 0.4, 0.8)
        walls(m, ring, BASE, ROOF - 5, G, lod, 3.0, 0.45)
        m.wall(ring, ROOF - 5, ROOF, W)
    if near:
        m.ledge(ring, BASE - 0.3, BASE + 0.6, 0.4, W)
        m.ledge(ring, 50.0, 50.6, 0.25, W)
        m.ledge(ring, ROOF - 5.2, ROOF - 4.5, 0.3, W)
    parapet(m, ring, ROOF - 1.4, ROOF, W, 0.9, lod)
    oct8 = lambda r, d=0.0: chamfered(*(lambda T, hx, hz, c: (T, hx + d, hz + d, (hx + d) * 0.56))(*frame(r)))
    for r0, h in P:
        if h < 30 or (far and 80 < h < 90):
            continue
        big = h > 100
        T, hx, hz, c = frame(r0)
        t = chamfered(T, hx, hz + 1.0, 4.6) if big else oct8(r0, 0.6)      # (the tower's front stands proud of the wall)
        cap = 6.0 if big else 4.0
        if far:
            t = box(T, hx, hz)
        lo = BASE if h < 75 or big else ROOF - 1.4            # (the two inner turrets stand on the roof)
        if lo == BASE:
            if far:
                lo = ROOF
            else:                                              # the turrets' and the tower's own foot: solid, tall doors
                if big and near:
                    m.arcade(t, SKIRT, BASE - 1.6, BASE, W, 'GlassDark', 6.6, 1.8, 1.4, 1.0, min_len=8.0)
                else:
                    m.wall(t, SKIRT, BASE, W)
        walls(m, t, lo, h - cap - 4.0, G, lod if big else 'mid', 3.0, 0.45)
        m.wall(t, h - cap - 4.0, h - cap, W)
        if near:
            m.ledge(t, h - cap - 4.3, h - cap - 3.7, 0.3, W)
            m.ledge(t, h - cap - 0.5, h - cap, 0.35, W)
        pyramid(m, t, h - cap, h, 'MetalRoof')
        if big:                                                # the tower's shoulders: two steps on the roof beside it
            for k, (w, y) in enumerate(((13.0, 71.0), (6.5, 80.0))):
                if far and k:
                    continue
                r = box(T, hx + w, hz - 5.0)
                walls(m, r, ROOF - 1.4, y - 2.0, G, 'mid', 3.0, 0.0)
                m.wall(r, y - 2.0, y, W)
                parapet(m, r, y - 1.0, y, W, 0.6, 'near' if near else 'far')
            if near:
                south = max((e for e in edges(t) if e[2] > 8), key=lambda e: e[4][1])
                canopy(m, south, 16.0, 1.2, 5.4, 'BronzeDark')
    if not far:                                                # the plant on the roof
        T, hx, hz, c = frame(ring)
        for a, b, w, d in ((-0.42, -0.3, 11.0, 6.0), (0.45, -0.35, 13.0, 6.0), (0.1, -0.5, 16.0, 5.0)):
            plant(m, T, w, d, ROOF - 1.4, 5.0, 'LouverRib', a * hx, b * hz)
    return m


# ---------------------------------------------------------------- the tables
ORIGINS = {
    'tower-white-slab': bbox_centre(NAMES['tower-white-slab']),
    'tower-chevron': bbox_centre(NAMES['tower-chevron']),
    'tower-three-stems': bbox_centre(NAMES['tower-three-stems'], lambda b: b['h'] > 100),
    'tower-wave': bbox_centre(NAMES['tower-wave'], lambda b: b['h'] > 100),
    'tower-lantern': bbox_centre(NAMES['tower-lantern'], lambda b: b['h'] == 261),
    'tower-pinnacles': bbox_centre(NAMES['tower-pinnacles'], lambda b: b['h'] > 100),
    'tower-swept': bbox_centre(NAMES['tower-swept'], lambda b: b['h'] < 240),
    'tower-river-curve': bbox_centre(NAMES['tower-river-curve']),
    'mart': MART_AT,
}
_foot = "centre of the footprint's bounding box"
LANDMARKS = {
    'tower-white-slab': dict(replaces=NAMES['tower-white-slab'], height=346.0, kind='tower', build=tower_white_slab, origin_is=_foot),
    'tower-chevron': dict(replaces=NAMES['tower-chevron'], height=303.0, kind='tower', build=tower_chevron, origin_is=_foot),
    'tower-three-stems': dict(replaces=NAMES['tower-three-stems'], height=363.0, kind='tower', build=tower_three_stems,
                              origin_is='centre of the bounding box of the three stems'),
    'tower-wave': dict(replaces=NAMES['tower-wave'], height=261.8, kind='large', build=tower_wave,
                       origin_is="centre of the tower's bounding box"),
    'tower-lantern': dict(replaces=NAMES['tower-lantern'], height=292.9, kind='tower', build=tower_lantern,
                          origin_is='centre of the eight-sided shaft'),
    'tower-pinnacles': dict(replaces=NAMES['tower-pinnacles'], height=306.9, kind='tower', build=tower_pinnacles,
                            origin_is="centre of the tower's bounding box"),
    'tower-swept': dict(replaces=NAMES['tower-swept'], height=259.0, kind='tower', build=tower_swept,
                        origin_is="centre of the foot's bounding box"),
    'tower-river-curve': dict(replaces=NAMES['tower-river-curve'], height=148.0, kind='tower', build=tower_river_curve, origin_is=_foot),
    'mart': dict(replaces=NAMES['mart'], height=104.0, kind='large', build=mart, origin_is='the middle of its site',
                 site=dict(ring=MART_RING, solid=[dict(p=MART_RING, h=62.0)])),
}
PICTURES = {'tower-river-curve': (-0.75, 0.66), 'tower-wave': (0.5, -0.86), 'mart': (0.35, -0.94)}
