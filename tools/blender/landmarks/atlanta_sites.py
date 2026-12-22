"""Atlanta's second set of landmarks, beside the six of atlanta.py (which merges this module's tables into its own):
the midtown tower with the copper pyramid, the theatre with the onion dome, the mail-order warehouse, the wheel by the
park, the pair of office towers in the north, and the wedge at the five-way corner.

How they differ from the six:
- Their walls run DEEP (6 m) below the ground: the map's ground has real relief, and some of them stand on a slope.
- Several stand where the map has no building, or only a part of one (the warehouse: the roof of its tower). Those give
  a `site`: the ring whose generated buildings they stand in for, and what the car hits (landmarks.py).
- They are the first pass: masses, proportions, places and materials. What is painted by a tile and could be built, or is
  left out, is listed at each builder under "Left for the detail".

Sources. Everything is drawn in shapes of our own from words and from the map's outlines: nothing is traced, and no
model carries a name, a logo or lettering (signs are blank). Read: Wikipedia's articles on each building (floors,
heights, years, materials). Looked at in the browser, not downloaded: photographs on Wikimedia Commons released to the
public domain or under Creative Commons licences. Outlines: OpenStreetMap, through map/city.json, and for the parts
that file leaves out the same data's Georgia extract. What was taken from each is said at its builder.
"""
import math

from materials import MILL
from mesh import Front, Mesh, area, circle, offset, opening, outline, outward, rect, scale, simplify, tile, cells, RECESS, SOFFIT
from models import GROUND, bbox_centre, edges, local, records, turned
from shapes import loft, massing, side, up_poly

DEEP = -6.0


# ---------------------------------------------------------------- what they share
def quarters(points):
    """A ring of four equal quarters: points from the +x side round towards the +z side, turned by 90 degrees."""
    out = []
    for cs, sn in ((1, 0), (0, 1), (-1, 0), (0, -1)):
        out += [(x * cs - z * sn, x * sn + z * cs) for x, z in points]
    return outward(out)


def cross(h, w, s, c):
    """A square of half width h whose faces keep only 2 w of it: the rest steps back by s, the corners are cut by c."""
    return quarters([(h, w), (h - s, w), (h - s, h - s - c), (h - s - c, h - s), (w, h - s), (w, h)])


def octagon(h, c):
    """A square of half width h with its corners cut by c."""
    return quarters([(h, h - c), (h - c, h)])


def bays(m, ring, y0, y1, mat, plain, pitch, depth=0.0, least=3.0, skip=(), **kw):
    """pier_wall on the edges at least `least` long, a plain wall on the short ones."""
    short = {i for i, e in enumerate(edges(ring)) if e[2] < least}
    m.pier_wall(ring, y0, y1, mat, pitch, depth, skip=short | set(skip), **kw)
    m.wall(ring, y0, y1, plain, mats=[plain if i in short and i not in skip else None for i in range(len(ring))])


def pointed(m, ring, y, top, mat, c=None):
    """A pyramid over a ring to the point `top` above its middle (or c)."""
    c = c or (sum(p[0] for p in ring) / len(ring), sum(p[1] for p in ring) / len(ring))
    for a, b in zip(ring, ring[1:] + ring[:1]):
        up_poly(m, [(a[0], y, a[1]), (b[0], y, b[1]), (c[0], top, c[1])], mat)


def pinnacle(m, c, h, y0, y1, top, mat, tip=None):
    """A square pier of half width h from y0 to y1 under a steep point."""
    r = outward(rect(c[0], c[1], h, h))
    m.wall(r, y0, y1, mat)
    pointed(m, r, y1, top, tip or mat)


def turned_shape(m, c, prof, segs, mat, a0=0.0):
    """A lathe whose every face takes its own material: mat, a name or a function of (ring, segment), all of one tile."""
    at = lambda r, y, k: (c[0] + r * math.cos(a0 + 2 * math.pi * k / segs), y, c[1] + r * math.sin(a0 + 2 * math.pi * k / segs))
    for j, ((r0, y0), (r1, y1)) in enumerate(zip(prof, prof[1:])):
        for k in range(segs):
            f = [at(r0, y0, k + 1), at(r0, y0, k), at(r1, y1, k), at(r1, y1, k + 1)]
            f = f[:3] if r1 == 0 else f if r0 else [f[0], f[2], f[3]]
            m.face(f, mat(j, k) if callable(mat) else mat, [(0.0, 0.0)] * len(f), True)


def rod(m, a, b, w, mat, n=3):
    """A thin member with n sides from a to b, w across (three sides: 6 triangles)."""
    d = [b[i] - a[i] for i in range(3)]
    L = math.sqrt(sum(x * x for x in d)) or 1.0
    d = [x / L for x in d]
    r = (0.0, 1.0, 0.0) if abs(d[1]) < 0.9 else (1.0, 0.0, 0.0)
    s = (d[1] * r[2] - d[2] * r[1], d[2] * r[0] - d[0] * r[2], d[0] * r[1] - d[1] * r[0])
    sl = math.sqrt(sum(x * x for x in s))
    s = [x / sl for x in s]
    t = (d[1] * s[2] - d[2] * s[1], d[2] * s[0] - d[0] * s[2], d[0] * s[1] - d[1] * s[0])
    q = [(math.cos(2 * math.pi * k / n) * w / 2, math.sin(2 * math.pi * k / n) * w / 2) for k in range(n)]
    ring = lambda p: [tuple(p[i] + u * s[i] + v * t[i] for i in range(3)) for u, v in q]
    A, B = ring(a), ring(b)
    for k in range(n):
        j = (k + 1) % n
        m.face([A[j], A[k], B[k], B[j]], mat, [(0.0, 0.0)] * 4, True)


def edge_at(ring, p):
    """The edge (a, b) of an outward ring whose middle is nearest the point p."""
    e = min(edges(ring), key=lambda e: math.dist(e[3], p))
    return e[0], e[1]


# ---------------------------------------------------------------- 1. the tower with the copper pyramid
# From words (Wikipedia): 250 m, 50 floors, finished in 1987, a slender shaft of pink granite under a steep copper
# pyramid with a gold pinnacle, in the manner of the gothic towers of the twenties. From photographs (Commons): pairs of
# windows between wide granite piers with a thin one in the middle of each pair, a stone band about every four floors,
# corners cut back in steps, a set-back tier with round-headed windows and small pinnacles at its corners, the blue-green
# roof with gold on its hips. Map: three records of 196.7 m, whose joined outline is the ring below (52 m square, faces
# 30 m wide standing 2 m proud) and whose third is the octagon under the roof.
# Left for the detail: the window pairs' thin pier, tracery and gables of the tier, gold beads on the hips, the entrance.
def tower_copper(lod):
    near, far = lod == 'near', lod == 'far'
    G, S, FL = 'GranitePink', 'GranitePinkStone', 3.93
    FOOT, SHAFT, TIER, NECK, ROOF, TOP = 12.6, 196.5, 206.0, 209.4, 239.0, 250.0
    m = Mesh()
    m.grade = GROUND
    shaft = octagon(25.4, 6.0) if far else cross(26.1, 15.0, 2.0, 4.6)
    tier, neck = octagon(19.4, 6.2), octagon(17.4, 5.6)
    if near:
        m.arcade(shaft, DEEP, 9.8, FOOT, S, 'GlassDark', 5.0, 1.6, 1.6, min_len=4.6)
        m.ledge(shaft, FOOT - 0.5, FOOT + 0.5, 0.35, S)
    else:
        m.wall(shaft, DEEP, FOOT, S if far else 'GlassDark', fit=True)
    bays(m, shaft, FOOT, SHAFT, G, S, 5.0, 0.6 if near else 0.0)
    if near:
        for k in range(8, 49, 4):                   # the stone bands
            m.ledge(shaft, k * FL - 0.55, k * FL + 0.55, 0.22, S, over=False)
    if not far:
        m.ledge(shaft, SHAFT - 1.6, SHAFT, 0.6, S)
    m.cap(shaft, SHAFT, 'Roof')
    # the set-back tier: tall round-headed windows, then the neck the roof stands on
    if near:
        for a, b, L, mid, o in edges(tier):
            F, n = Front(m, a, b), 3 if L > 15 else 1
            holes = [opening(L * (k + 0.5) / n - 1.7, L * (k + 0.5) / n + 1.7, SHAFT + 1.6, TIER - 1.7, True, 6) for k in range(n)]
            F.wall(SHAFT, TIER, S, holes)
            for h in holes:
                F.reveal(h, 0.0, 0.7, S, 'GlassDark')
        m.ledge(tier, TIER - 0.8, TIER, 0.45, S)
    else:
        m.wall(tier, SHAFT, TIER, G, fit=True)
    m.cap(tier, TIER, 'Roof')
    m.wall(neck, TIER, NECK, S)
    if not far:
        m.ledge(neck, NECK - 0.7, NECK, 0.5, S)
        for x, z in shaft:
            if abs(abs(x) - abs(z)) > 3.0 and max(abs(x), abs(z)) < 25.0 and min(abs(x), abs(z)) > 18.0:
                pinnacle(m, (x * 0.965, z * 0.965), 0.9, SHAFT, SHAFT + 5.0, SHAFT + 10.0, S)
        for x, z in tier:
            pinnacle(m, (x * 0.95, z * 0.95), 0.7, TIER, TIER + 3.2, TIER + 7.0, S)
    # the roof: eight slopes of copper, gold along the hips, a gold lantern and its point
    lo, hi = octagon(16.8, 5.4), octagon(1.7, 0.55)
    for i in range(8):
        a0, a1, b0, b1 = lo[i], lo[(i + 1) % 8], hi[i], hi[(i + 1) % 8]
        m.quad((a0[0], NECK, a0[1]), (a1[0], NECK, a1[1]), (b1[0], ROOF, b1[1]), (b0[0], ROOF, b0[1]), 'CopperSeam')
        if not far:
            m.beam((a0[0], NECK, a0[1]), (b0[0], ROOF, b0[1]), 0.42 if near else 0.6, 'GoldTrim')
    if far:
        m.lathe([(1.9, ROOF - 0.4), (1.5, ROOF + 4.0), (0.0, TOP)], (0, 0), 6, 'GoldTrim', smooth=False)
    else:
        m.lathe([(1.8, ROOF - 0.4), (2.3, ROOF), (2.3, ROOF + 0.6), (1.4, ROOF + 0.9), (1.4, ROOF + 3.4), (1.9, ROOF + 3.8),
                 (1.0, ROOF + 5.4), (0.4, ROOF + 6.6), (0.0, TOP)], (0, 0), 8, 'GoldTrim', smooth=False)
    return m


# ---------------------------------------------------------------- 2. the theatre
# From words (Wikipedia): opened in 1929, a mosque-like design in the Moorish manner with Egyptian rooms, minarets,
# onion domes, a long arcade in from the avenue. From photographs (Commons): walls of cream and brown brick in level
# bands; on the south street a pavilion with one great arched portal, a small ribbed blue-green dome at each corner and
# the big pale onion dome with a lattice of coloured diamonds behind; west of it the auditorium's long windowless wall
# under a stepped parapet, ending in a minaret; east of it a low range of shops with wide windows between piers; on the
# avenue the entrance under a crenellated wall between two minarets, a red and gold canopy with lit panels and an upright
# sign (blank here). Map: ten records (the parts, the domes, the canopy) used by their outlines; the shops' range is
# only in the building's whole outline, so its ring is written here. Heights above the roofs are judged by eye.
# Left for the detail: the portal's tracery and balcony, stepped parapets, the lattice as true diamonds, the shops' fronts.
def theatre(lod):
    O = ORIGINS['theatre']
    near, far = lod == 'near', lod == 'far'
    B, TOP = 'BrickBand', 36.0
    P = lambda x, z: (x - O[0], z - O[1])
    m = Mesh()
    m.grade = (0.0, 0.86, 18.0, 1.0)
    part = lambda ring, h: dict(ring=ring, h=h, lo=0.0, top=lambda p, h=h: h, m=None, r=None)
    mine = lambda lo, hi: [outward(local(b['p'], O)) for b in records('Fox Theatre') if not b.get('mh') and lo <= b['h'] <= hi and len(b['p']) > 9]
    hall, stage = mine(20, 21)[0], mine(16, 18)[0]
    shops = outward([P(*q) for q in ((473.8, -1306.9), (507.6, -1307.2), (509.9, -1334.7), (493.2, -1336.0), (491.7, -1315.5),
                                     (481.3, -1316.3), (482.1, -1327.6), (483.9, -1327.4), (484.0, -1329.2), (474.8, -1330.0))])
    lobby = mine(7, 8)[0]
    rear = [outward(local(b['p'], O)) for b in records('Fox Theatre') if 13 < b['h'] < 14]
    H = dict(hall=20.2, stage=18.4, shops=7.4)
    if far:                                         # the masses alone
        hall, stage, shops, lobby = (outward(simplify(r, 3.0)) for r in (hall, stage, shops, lobby))
        rear = rear[:0]
    parts = [part(hall, H['hall']), part(stage, H['stage'])] + [part(r, 13.8) for r in rear] + [part(shops, H['shops']), part(lobby, H['shops'])]
    south, portal, avenue, door = (edge_at(shops, P(490.7, -1307.0)), edge_at(stage, P(462.5, -1306.8)),
                                   edge_at(shops, P(508.7, -1321.0)), edge_at(lobby, P(510.3, -1340.7)))
    own = [south, avenue, portal, door] if near else []
    massing(m, parts, lambda q, y0, y1: B, skirt=DEEP, skip=lambda q, a, b: (a, b) in own)
    if near:
        # the shops: wide windows between brick piers under a banded wall
        rest = {i for i, e in enumerate(edges(shops)) if (e[0], e[1]) not in (south, avenue)}
        m.arcade(shops, DEEP, 4.4, H['shops'], B, 'GlassDark', 5.6, 1.1, 0.9, skip=rest)
        m.ledge(shops, H['shops'] - 0.4, H['shops'], 0.2, 'BrickBuff', skip=rest)
    # the portal pavilion: one great arch between narrow windows, corner turrets, the onion dome behind
    F = Front(m, *portal)
    c, y = F.L / 2, H['stage']
    if near:
        arch = opening(c - 4.6, c + 4.6, 0.4, 13.4, True, 12)
        slits = [opening(s - 0.6, s + 0.6, 6.0, 11.0, True, 4) for s in (2.0, 4.2, F.L - 4.2, F.L - 2.0)]
        F.wall(DEEP, y, B, [arch] + slits)
        F.frame(arch, 0.9, 0.18, 'TileCream')
        F.reveal(arch, -0.18, 1.7, 'TileCream')
        for h in slits:
            F.reveal(h, 0.0, 0.4, 'BrickBuff', 'GlassDark')
        with m.shaded(RECESS):
            F.sheet([(c - 4.6, 0.4), (c + 4.6, 0.4), (c + 4.6, 4.6), (c - 4.6, 4.6)], 1.7, 'BronzeDark')
            F.sheet(outline(opening(c - 4.6, c + 4.6, 5.8, 13.4, True, 12)), 1.7, 'GlassDark')
        F.slab(c - 4.6, c + 4.6, 4.6, 5.8, 0.5, 1.7, 'TileTurquoise', 'ftb')
        for k in range(1, 6):                       # the mullions of the great window
            s = c - 4.6 + 9.2 * k / 6
            F.slab(s - 0.12, s + 0.12, 5.8, 8.8 + 4.6 * math.sqrt(max(0.0, 1 - ((s - c) / 4.6) ** 2)), 1.5, 1.7, 'TileCream', 'flr')
        merlons(F, 0.0, F.L, y, 1.3, 1.0, 0.9, B)
        F2 = Front(m, *edge_at(hall, P(432.2, -1311.8)))
        merlons(F2, 4.0, F2.L - 1.0, H['hall'], 1.2, 1.6, 1.5, B)
        for k in range(7):                          # shallow niches on the long blank wall
            s = F2.L * (k + 0.75) / 7.5
            F2.frame(opening(s - 1.1, s + 1.1, 8.0, 15.0, True, 6), 0.35, 0.14, 'TileCream', sill=True)
    elif not far:
        with m.shaded(0.6):
            F.sheet(outline(opening(c - 4.6, c + 4.6, 0.4, 13.4, True, 8)), -0.06, 'GlassDark')
    a, b, big = [q[:2] for q in sorted((bbox(b, O) for b in records('Fox Theatre') if b.get('r') == 'dome'), key=lambda q: q[2])]
    small = [a, b]
    for q in small:
        r8 = outward(circle(q, 2.5, 5 if far else 8, math.pi / 8))
        m.wall(r8, y, y + 4.4, B)
        if not far:
            m.ledge(r8, y + 3.9, y + 4.5, 0.35, 'TileCream')
        cupola(m, q, 2.45, y + 4.4, 5.0, 12 if near else 8 if not far else 5, 'TileTurquoise', 1.6, far)
    n = 24 if near else 12 if not far else 8
    m.lathe([(4.6, y), (4.6, y + 3.6)], big, n, B, smooth=True, close_top=False)
    if not far:
        m.lathe([(4.6, y + 3.0), (5.1, y + 3.2), (5.1, y + 3.7), (4.4, y + 3.8)], big, n, 'TileCream', close_top=False)
    prof = [(4.4, y + 3.6), (5.2, y + 5.4), (5.4, y + 7.0), (5.0, y + 8.8), (4.0, y + 10.6), (2.6, y + 12.2), (1.3, y + 13.6), (0.45, y + 14.9)]
    if far:
        prof = prof[::3] + [prof[-1]]
    lattice = lambda j, k: 'TileTurquoise' if (j + k) % 6 == 0 else 'TileBrown' if (k - j) % 6 == 3 else 'TileCream'
    turned_shape(m, big, prof, n, lattice)
    m.lathe([(0.45, y + 14.9), (0.6, y + 15.4), (0.12, y + 16.0), (0.0, TOP)] if not far else [(0.45, y + 14.9), (0.0, TOP)], big, 6, 'GoldTrim')
    # the minaret at the west end of the long wall
    sq = outward(local([b for b in records('Fox Theatre') if b.get('r') == 'onion'][0]['p'], O))
    minaret(m, sq, H['hall'] - 0.1, 23.4, 1.75, 5.0, 3.6, B, near, far)
    # the avenue: the entrance wall between two minarets, the canopy and the upright sign
    F = Front(m, *door)
    if near:
        gate = opening(F.L / 2 - 2.6, F.L / 2 + 2.6, 0.0, 4.2)
        F.wall(DEEP, 12.0, B, [gate, *[opening(F.L / 2 + s - 0.6, F.L / 2 + s + 0.6, 7.6, 10.4, True, 4) for s in (-2.0, 0.0, 2.0)]])
        F.reveal(gate, 0.0, 2.4, 'TileCream', 'LobbyWall', sill=False)
        for s in (-2.0, 0.0, 2.0):
            F.reveal(opening(F.L / 2 + s - 0.6, F.L / 2 + s + 0.6, 7.6, 10.4, True, 4), 0.0, 0.4, 'BrickBuff', 'GlassDark')
        merlons(F, 3.0, F.L - 3.0, 12.0, 1.2, 0.8, 0.7, B)
    F.slab(0.0, F.L, H['shops'], 12.0, 0.0, 2.0, B, 'tlrk' if near else 'ftlrk')
    for s in (1.45, F.L - 1.45):
        q = F.at(s, 0.7)
        e, w = F.e, 1.45
        base = outward([(q[0] + (i * e[0] - j * e[1]) * w, q[1] + (i * e[1] + j * e[0]) * w) for i, j in ((-1, -1), (1, -1), (1, 1), (-1, 1))])
        minaret(m, base, DEEP, 13.4, 1.35, 3.6, 2.8, B, near, far)
    canopy = outward([F.at(0.0, 0.0), F.at(F.L, 0.0), F.at(F.L, -3.7), F.at(0.0, -3.7)])
    m.prism(canopy, 4.3, 6.7, 'CanopyRed')
    with m.shaded(1.0):
        m.face([(x, 4.3, z) for x, z in canopy[::-1]], 'GlowWarm', [(0, 0)] * 4)
    if not far:
        for a, b, L, mid, o in edges(canopy):
            if L > 3.0 and math.dist(mid, F.at(F.L / 2)) > 0.5:       # the lit panels, not the side against the wall
                Front(m, a, b).slab(0.35, L - 0.35, 4.85, 6.2, -0.08, 0.0, 'GlowWhite', 'f')
        if near:
            m.ledge(canopy, 6.45, 6.8, 0.14, 'GoldTrim')
            m.ledge(canopy, 4.2, 4.5, 0.14, 'GoldTrim')
    F.slab(F.L / 2 - 0.3, F.L / 2 + 0.3, 7.4, 17.4, -2.6, -0.5, 'CanopyRed', 'flrtbk')
    if near:
        for s, c0 in ((F.L / 2 - 0.34, 'l'), (F.L / 2 + 0.34, 'r')):  # a line of light round each face of the blank sign
            for d0, d1, y0, y1 in ((-2.6, -2.45, 7.4, 17.4), (-0.65, -0.5, 7.4, 17.4), (-2.6, -0.5, 7.4, 7.55), (-2.6, -0.5, 17.25, 17.4)):
                F.slab(min(s, F.L / 2), max(s, F.L / 2), y0, y1, d0, d1, 'GlowWarm', c0)
    return m


def bbox(b, O):
    xs, zs = [p[0] for p in b['p']], [p[1] for p in b['p']]
    return ((min(xs) + max(xs)) / 2 - O[0], (min(zs) + max(zs)) / 2 - O[1], max(xs) - min(xs))


def merlons(F, s0, s1, y, h, w, gap, mat, t=0.5):
    """A crenellated parapet along a front: blocks w wide with gaps between them, over a low wall."""
    n = max(1, round((s1 - s0 + gap) / (w + gap)))
    p = (s1 - s0 + gap) / n
    for k in range(n):
        F.slab(s0 + k * p, s0 + k * p + p - gap, y, y + h, 0.0, t, mat, 'fltrk')


def cupola(m, c, r, y, h, segs, mat, finial, far=False):
    """A small pointed dome of height h on radius r, with a finial."""
    prof = [(r, y), (r * 1.08, y + h * 0.24), (r * 0.92, y + h * 0.52), (r * 0.55, y + h * 0.78), (r * 0.12, y + h)]
    if far:
        prof = [prof[0], prof[2], prof[4]]
    turned_shape(m, c, prof, segs, mat)
    if not far:
        m.lathe([(r * 0.12, y + h), (0.0, y + h + finial)], c, 4, 'GoldTrim')


def minaret(m, base, y0, y1, r, up, dome, mat, near, far):
    """A square stem (its ring) from y0 to y1, an octagonal stage of radius r and height `up` on it, a small dome."""
    c = (sum(p[0] for p in base) / 4, sum(p[1] for p in base) / 4)
    m.prism(base, y0, y1, mat, top='BrickBuff')
    if far:                                         # the stage and the dome as one point
        pointed(m, outward(circle(c, r * 1.3, 4, math.pi / 4)), y1, y1 + up + dome, 'TileTurquoise')
        return
    r8 = outward(circle(c, r, 8, math.pi / 8))
    m.wall(r8, y1, y1 + up, mat)
    if not far:
        m.ledge(base, y1 - 0.4, y1 + 0.2, 0.35, 'TileCream')
        m.ledge(r8, y1 + up - 0.5, y1 + up, 0.4, 'TileCream')
    if near:
        for a, b, L, mid, o in edges(r8):           # an opening a side, dark
            F = Front(m, a, b)
            with m.shaded(0.8):
                F.sheet(outline(opening(L * 0.22, L * 0.78, y1 + up * 0.22, y1 + up * 0.78, True, 4)), -0.02, 'GlassDark')
    cupola(m, c, r * 0.98, y1 + up, dome, 8 if near else 6, 'TileTurquoise', 1.2)


# ---------------------------------------------------------------- 3. the mail-order warehouse
# From words (Wikipedia): built in 1926 as a mail-order house, about 2.1 million square feet, one of the largest brick
# buildings in the south, now shops, flats and offices. From photographs (Commons): nine floors of red brick piers and
# wide steel windows, pale stone caps where the piers end, a square tower in the middle of the avenue's front that goes
# up five floors more to a white arcaded storey under a shallow pale green roof, stair towers that stand above the
# parapets, a long wing to the south beside a court. Map: only the tower's roof is in map/city.json; the outline below is
# the building's in the same data's extract (ten levels, the tower's eaves at 70 m).
# Left for the detail: shop fronts and canopies on the avenue, the white storey's carving, roof plant and tanks, the
# frame for the roof sign (blank or left out), window variety in the wing.
MILL_RING = [(2194.3, -1306.9), (2230.1, -1304.4), (2233.9, -1358.4), (2308.3, -1353.1), (2299.5, -1230.6), (2360.6, -1226.3),
             (2361.4, -1237.9), (2370.8, -1237.2), (2377.4, -1329.0), (2367.4, -1329.8), (2371.8, -1391.5), (2318.5, -1395.3),
             (2301.6, -1396.6), (2201.2, -1403.8)]


def warehouse(lod):
    O = ORIGINS['warehouse']
    near, far = lod == 'near', lod == 'far'
    M, R, FL = 'BrickMill', 'BrickRed', 4.2
    FOOT, WALL, ROOF, EAVES, TOP = FL, 9 * FL, 39.4, 70.0, 77.0
    m = Mesh()
    m.grade = (0.0, 0.84, 40.0, 1.0)
    ring = outward(local(MILL_RING, O))
    tower = outward(local(records('Ponce City Market')[0]['p'], O))
    E = edges(ring)
    behind = {i for i, e in enumerate(E) if math.dist(e[3], (0.0, 0.0)) < 9.0}        # the edge the tower covers
    kw = dict(share=MILL)
    # the ground floor: open shop windows between piers on the avenue and along the east
    street = {i for i, e in enumerate(E) if e[4][1] < -0.7 or e[4][0] > 0.7} - behind
    if near:
        m.arcade(ring, DEEP, FOOT - 0.7, FOOT, R, 'GlassDark', 6.1, 1.2, 0.8, skip=set(range(len(E))) - street)
        m.wall(ring, DEEP, 0.0, R, mats=[None if i in street | behind else R for i in range(len(E))])
        bays(m, ring, 0.0, FOOT, M, R, 6.1, 0.35, skip=street | behind, **kw)
        bays(m, ring, FOOT, WALL, M, R, 6.1, 0.35, skip=behind, **kw)
        m.ledge(ring, FOOT - 0.25, FOOT + 0.25, 0.2, 'StoneTrim', skip=behind)
    else:
        m.wall(ring, DEEP, 0.0, R, mats=[None if i in behind else R for i in range(len(E))])
        bays(m, ring, 0.0, WALL, M, R, 6.1, skip=behind, **kw)
    m.wall(ring, WALL, ROOF, R, mats=[None if i in behind else R for i in range(len(E))])
    m.cap(ring, ROOF, 'Roof')
    if not far:
        m.ledge(ring, ROOF - 0.35, ROOF, 0.18, 'StoneTrim', skip=behind)
    if near:                                        # pale caps on every other pier of the avenue's front and the court
        for i in street | {i for i, e in enumerate(E) if e[2] > 60}:
            if i in behind:
                continue
            F, n = Front(m, E[i][0], E[i][1]), max(1, round(E[i][2] / 6.1))
            for k in range(0, n + 1, 2):
                s = min(max(F.L * k / n, 0.7), F.L - 0.7)
                F.slab(s - 0.7, s + 0.7, ROOF - 1.7, ROOF + 0.8, -0.24, 0.5, 'StoneTrim', 'fltr')
    # stair and lift towers above the parapet
    T = turned(math.atan2(12.3, 170.6))
    for x, z, hx, hz, h in ((-88.0, 6.0, 4.6, 4.0, 45.6), (-38.0, 6.0, 4.6, 4.0, 46.4), (38.0, 7.0, 4.6, 5.0, 45.6), (54.0, 58.0, 5.2, 4.4, 46.4),
                            (30.0, 140.0, 6.0, 4.4, 45.4), (-92.0, 74.0, 4.4, 5.0, 44.6), (-60.0, 26.0, 8.0, 4.0, 42.6), (28.0, 90.0, 5.0, 11.0, 42.4)):
        b = outward([T(x + i * hx, z + j * hz) for i, j in ((-1, -1), (1, -1), (1, 1), (-1, 1))])
        m.prism(b, ROOF, h, R, top='Roof')
        if near:
            m.ledge(b, h - 0.4, h, 0.15, 'StoneTrim')
    # the tower: brick to 63.8 m, the white arcade, the shallow roof
    ARC = 15.2 * FL
    if near:
        m.arcade(tower, DEEP, 6.6, 2 * FL, R, 'GlassDark', 5.8, 1.6, 1.0)
        m.pier_wall(tower, 2 * FL, ARC, M, 5.8, 0.35, **kw)
        m.ledge(tower, ARC - 0.5, ARC + 0.4, 0.45, 'StoneTrim')
        for a, b, L, mid, o in edges(tower):
            F = Front(m, a, b)
            holes = [opening(L * (k + 0.5) / 5 - 1.1, L * (k + 0.5) / 5 + 1.1, ARC + 1.0, EAVES - 1.2, True, 6) for k in range(5)]
            F.wall(ARC, EAVES, 'Plaster', holes)
            for h in holes:
                F.reveal(h, 0.0, 0.6, 'Plaster', 'GlassDark')
    else:
        m.wall(tower, DEEP, 2 * FL, R)
        m.pier_wall(tower, 2 * FL, ARC, M, 5.8, **kw)
        m.wall(tower, ARC, EAVES, 'Plaster')
        for a, b, L, mid, o in edges(tower):
            F = Front(m, a, b)
            for k in range(0 if far else 5):
                s = L * (k + 0.5) / 5
                F.sheet(outline(opening(s - 1.1, s + 1.1, ARC + 1.0, EAVES - 1.2, True, 4)), -0.04, 'GlassDark')
    eaves = offset(tower, 0.9)
    m.prism(eaves, EAVES, EAVES + 0.6, 'StoneTrim', bottom=True)
    pointed(m, eaves, EAVES + 0.6, TOP - 1.6, 'CopperPale')
    m.lathe([(0.5, TOP - 2.2), (0.35, TOP - 1.2), (0.0, TOP)], (0.0, 0.0), 6, 'CopperGreen')
    return m


# ---------------------------------------------------------------- 4. the wheel
# From words (Wikipedia): a transportable observation wheel about 61 m high with 42 closed gondolas, by the park since
# 2013. From photographs (Commons): white steel all through; two thin rims tied together, straight spokes to a round hub,
# a pair of raking legs on each side that meet at the axle, gondolas hung outside the rims, a low deck on the ground.
# Map: one record, the rectangle under the wheel, 50 m long, from 5 to 61 m; it gives the direction it faces.
# Left for the detail: the rims' lacing, the gondolas' doors and frames, the deck's rails, stairs and booth, the hub light.
def wheel(lod):
    near, far = lod == 'near', lod == 'far'
    p = local(records('SkyView Atlanta')[0]['p'], ORIGINS['wheel'])
    k = max(range(4), key=lambda i: math.dist(p[i], p[(i + 1) % 4]))
    a, b = p[k], p[(k + 1) % 4]
    L = math.dist(a, b)
    u = ((b[0] - a[0]) / L, (b[1] - a[1]) / L)
    n = (-u[1], u[0])
    W, N, R, HANG, Y, TOP = 'CageWhite', 42, 25.3, 26.6, 33.3, 61.0
    at = lambda s, d, y: (u[0] * s + n[0] * d, y, u[1] * s + n[1] * d)
    on = lambda r, t, d: at(r * math.cos(t), d, Y + r * math.sin(t))
    ang = lambda k, c: 2 * math.pi * k / c + math.pi / N
    m = Mesh()
    sq = lambda s, d, hs, hd: outward([at(s + i * hs, d + j * hd, 0)[::2] for i, j in ((-1, -1), (1, -1), (1, 1), (-1, 1))])
    # the deck, on a base that runs into the ground
    m.prism(sq(0.0, 0.0, 14.0, 6.4), DEEP, 1.0, 'Concrete2', top='SteelGrey')
    if not far:
        for s, d, hs, hd, y0, y1 in ((0.0, 0.0, 4.6, 2.6, 1.0, 2.2), (-6.8, 4.7, 2.2, 1.3, 1.0, 3.8), (7.2, 4.7, 1.8, 1.3, 1.0, 3.6)):
            m.prism(sq(s, d, hs, hd), y0, y1, W)
    # the legs: a raking pair on each side of the wheel, tied half way up
    for d in (-1, 1):
        top = at(0.0, d * 2.3, Y)
        for s in (-1, 1):
            m.beam(at(s * 12.6, d * 5.4, 0.9), top, 1.0 if not far else 1.4, W)
        if not far:
            g = lambda s, f: tuple(p + (q - p) * f for p, q in zip(at(s * 12.6, d * 5.4, 0.9), top))
            for f in (0.34, 0.66):
                m.beam(g(-1, f), g(1, f), 0.5, W)
            if near:
                rod(m, g(-1, 0.0), g(1, 0.34), 0.28, W)
                rod(m, g(1, 0.0), g(-1, 0.34), 0.28, W)
    # the axle and hub (a turned shape about a level axis)
    seg = 12 if near else 6
    for (r0, d0), (r1, d1) in zip(((0.0, -3.0), (0.9, -3.0), (0.9, -1.7), (2.0, -1.5), (2.0, 1.5), (0.9, 1.7), (0.9, 3.0)),
                                  ((0.9, -3.0), (0.9, -1.7), (2.0, -1.5), (2.0, 1.5), (0.9, 1.7), (0.9, 3.0), (0.0, 3.0))):
        for k in range(seg):
            t0, t1 = 2 * math.pi * k / seg, 2 * math.pi * (k + 1) / seg
            f = [on(r0, t0, d0), on(r0, t1, d0), on(r1, t1, d1), on(r1, t0, d1)]
            f = f[1:] if r0 == 0 else f[:3] if r1 == 0 else f
            m.face(f, W, [(0.0, 0.0)] * len(f), True)
    # rims, ties, spokes
    c = N if near else 28 if not far else 20
    w = 0.34 if near else 0.5 if not far else 0.9
    for k in range(c):
        t0, t1 = ang(k, c), ang(k + 1, c)
        for d in ((-1.15, 1.15) if not far else (0.0,)):
            rod(m, on(R, t0, d), on(R, t1, d), w, W)
        if near:
            rod(m, on(R - 2.2, t0, 0.0), on(R - 2.2, t1, 0.0), 0.26, W)
            rod(m, on(R, t0, -1.15), on(R, t0, 1.15), 0.24, W)
        if near or k % 2 == 0:
            d = 0.0 if far else 1.15 * (-1) ** (k if near else k // 2)
            rod(m, on(1.9, t0, d * 1.2), on(R, t0, d), 0.2 if near else 0.34 if not far else 0.5, W)
    # the gondolas, upright whatever their place on the wheel
    for k in range(0 if far else N if near else 28):
        t = ang(k, N if near else 28)
        s, y = HANG * math.cos(t), Y + HANG * math.sin(t)
        box = sq(s, 0.0, 1.0, 1.15)
        m.wall(box, y - 0.45, y + 0.75, 'GlassClear')
        if near:
            m.wall(box, y - 1.1, y - 0.45, W)
            m.cap(box, y - 1.1, W, up=False)
            pts = [(q[0], y + 0.75, q[1]) for q in box]
            up = (at(s, 0.0, 0)[0], y + 1.1, at(s, 0.0, 0)[2])
            for i in range(4):
                up_poly(m, [pts[i], pts[(i + 1) % 4], up], W)
        else:
            m.cap(box, y + 0.75, W)
            m.cap(box, y - 0.45, W, up=False)
    if not near:                                    # the highest gondola's roof, for the height
        pointed(m, outward(rect(*at(0.0, 0.0, 0)[::2], 0.7, 0.7)), Y + R, TOP, W)
    return m


# ---------------------------------------------------------------- 5. the pair in the north
# From words (Wikipedia): two office towers of 34 floors by the ring road, finished in 1988 and 1991, known for the white
# lattices on their heads, one squared and one of round arches. From photographs (Commons): white bands and strips of
# blue glass, a square body cut back at the corners, two set-backs near the top, then a round open ring of white posts
# and on it the cage. Map: neither is in map/city.json; the outlines in the same data's extract are squares of 50 m set at
# 45 degrees to the compass, 116.7 m apart, 168.6 m (west, squared) and 173.7 m (east, round) high. The map draws the
# suburbs closer together than they are (tools/atlanta-metro/routes.py project): the towers stand where that puts the
# middle of the pair, at their own size and spacing, moved to clear the parkway round them.
# Left for the detail: the bands' real depth, the ring's lacing, entrances and the low garage between the two.
def banded(m, ring, y0, y1, mat, floor, pitch):
    """Walls in level bands: the piers tile laid on its side, a floor a bay of the tile, a whole number of windows an edge."""
    s = 0.0
    for a, b, L, mid, o in edges(ring):
        n = max(1, round(L / pitch))
        v0, v1 = 0.0, n / 2
        m.face([(a[0], y0, a[1]), (b[0], y0, b[1]), (b[0], y1, b[1]), (a[0], y1, a[1])], mat,
               [(y0 / floor / 2, v0), (y0 / floor / 2, v1), (y1 / floor / 2, v1), (y1 / floor / 2, v0)])


def twin_of_the_north(lod, squared):
    near, far = lod == 'near', lod == 'far'
    B, W, FL = 'BandWhite', 'CageWhite', 3.9
    HEIGHT = 168.6 if squared else 173.7
    turn = turned(math.pi / 4)
    spin = lambda ring: outward([turn(*q) for q in ring])
    body = spin(octagon(25.0, 4.0) if far else cross(25.0, 17.0, 2.2, 3.4))
    second, third = spin(octagon(20.4, 5.2)), spin(octagon(17.4, 5.6))
    FOOT, A, S2, S3, RING = 2 * FL, 29 * FL, 33 * FL, 36 * FL, 36 * FL + 10.6
    m = Mesh()
    m.grade = GROUND
    if near:
        m.arcade(body, DEEP, FOOT - 1.2, FOOT, W, 'GlassDark', 5.6, 1.4, 1.4, min_len=4.5)
    else:
        m.wall(body, DEEP, FOOT, 'GlassDark', fit=True)
    for ring, y0, y1 in ((body, FOOT, A), (second, A, S2), (third, S2, S3)):
        banded(m, ring, y0, y1, B, FL, 6.0)
        m.cap(ring, y1, 'Roof')
        if not far:
            m.ledge(ring, y1 - 0.4, y1 + 0.9, 0.35, W)
    # the open ring: a glass drum behind white posts under a rail
    n = 24 if near else 16 if not far else 8
    m.lathe([(10.6, S3), (10.6, RING - 1.0)], (0, 0), n if not far else 8, 'GlassGrey', close_top=False)
    m.cap(outward(circle((0, 0), 12.6 if not far else 13.4, n)), RING, W)
    hoop = lambda y0, y1, r, t: m.lathe([(r - t, y0), (r, y0), (r, y1), (r - t, y1)], (0, 0), n, W, close_top=False)
    if far:
        m.lathe([(13.4, RING - 3.0), (13.4, RING)], (0, 0), n, W, close_top=False)
    else:
        hoop(S3 + 0.2, S3 + 1.2, 13.4, 0.9)
        hoop(RING - 1.5, RING, 13.4, 0.9)
        hoop(S3 + 5.2, S3 + 5.8, 13.3, 0.7)
        for k in range(n):
            t = 2 * math.pi * k / n
            q = (12.95 * math.cos(t), 12.95 * math.sin(t))
            m.beam((q[0], S3, q[1]), (q[0], RING - 1.0, q[1]), 0.8, W)
    # the cage
    if squared:
        steps = ((9.2, RING, RING + 6.6), (5.6, RING + 6.6, RING + 11.8))
        for h, y0, y1 in steps:
            c = [turn(i * h, j * h) for i, j in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
            for i in range(4):
                p, q = c[i], c[(i + 1) % 4]
                w = 0.95 if not far else 1.4
                m.beam((p[0], y0 - 0.2, p[1]), (p[0], y1, p[1]), w, W, ends=not far)
                m.beam((p[0], y1 - 0.45, p[1]), (q[0], y1 - 0.45, q[1]), w, W, ends=not far)
                if not far:
                    m.beam((p[0], (y0 + y1) / 2, p[1]), (q[0], (y0 + y1) / 2, q[1]), 0.6, W)
                    for f in ((1 / 3, 2 / 3) if near else (0.5,)):
                        g = (p[0] + (q[0] - p[0]) * f, p[1] + (q[1] - p[1]) * f)
                        m.beam((g[0], y0 - 0.2, g[1]), (g[0], y1, g[1]), 0.6, W)
        y = RING + 11.8
        c = [turn(i * 5.6, j * 5.6) for i, j in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
        for q in c:                                 # the four raking bars that carry the mast
            m.beam((q[0], y - 0.4, q[1]), (0.0, y + 3.0, 0.0), 0.7, W)
    else:
        r, segs = 10.2, 12 if near else 8 if not far else 5
        for k in range(4 if not far else 2):
            t = math.pi * k / (4 if not far else 2) + math.pi / 8
            d = (math.cos(t), math.sin(t))
            pts = [(d[0] * r * math.cos(math.pi * i / segs), RING - 0.2 + 14.0 * math.sin(math.pi * i / segs), d[1] * r * math.cos(math.pi * i / segs)) for i in range(segs + 1)]
            for p, q in zip(pts, pts[1:]):
                m.beam(p, q, 0.9 if not far else 1.4, W, ref=(-d[1], 0.0, d[0]))
        if not far:
            for f in (0.42, 0.8):                   # two level hoops through the arches
                ry = RING - 0.2 + 14.0 * f
                rr = r * math.sqrt(1 - f * f)
                m.lathe([(rr - 0.3, ry), (rr + 0.3, ry), (rr + 0.3, ry + 0.6), (rr - 0.3, ry + 0.6)], (0, 0), 16 if near else 8, W, close_top=False)
        y = RING + 11.2
    m.lathe([(0.8, y + 1.4), (0.8, y + 3.2), (0.3, y + 4.0), (0.12, HEIGHT - 0.6), (0.0, HEIGHT)] if not far else [(0.8, y + 1.4), (0.0, HEIGHT)], (0, 0), 6, W)
    return m


# ---------------------------------------------------------------- 6. the wedge
# From words (Wikipedia): finished in 1897, eleven floors, the city's oldest standing tall building, a wedge between two
# streets that meet, five years older than its namesake in New York. From photographs (Commons): pale stone and glazed
# brick; a tall ground storey and a mezzanine with shop windows under a first cornice; seven floors with flat windows
# near the point and five shallow bay windows side by side in the middle of each long side; a bold cornice; two more
# floors, the bays going on through them; a second cornice and a parapet; a rounded point. Map: one record of 44 m; the
# public figure for the roof is about 50 m.
# Left for the detail: brackets and panels of the cornices, sills and window heads, the arched doorway, awnings, the pole.
def wedge(lod):
    near, far = lod == 'near', lod == 'far'
    W, S, A, FL = 'WedgeStone', 'WedgeTrim', 'WedgeAshlar', 4.1
    FOOT, BELT, CORN, TOP = 2 * FL + 0.9, 9 * FL + 0.9, 11 * FL + 0.9, 50.0
    ring = outward(local(records('FlatironCity')[0]['p'], ORIGINS['wedge']))
    m = Mesh()
    m.grade = (0.0, 0.78, 45.0, 1.0)
    # the point rounded, the far corner as the map has it
    i = min((i for i, e in enumerate(edges(ring)) if e[2] > 3.5), key=lambda i: edges(ring)[i][3][1])
    a, b, L, mid, o = edges(ring)[i]
    k = 5 if near else 3
    bulge = [(a[0] + (b[0] - a[0]) * t / k + o[0] * 1.3 * math.sin(math.pi * t / k), a[1] + (b[1] - a[1]) * t / k + o[1] * 1.3 * math.sin(math.pi * t / k)) for t in range(1, k)]
    round_ = outward(simplify(ring, 1.0) if far else ring[:i + 1] + bulge + ring[i + 1:])
    E = edges(round_)
    if near:
        m.arcade(round_, DEEP, FOOT - 1.4, FOOT, A, 'GlassDark', 4.2, 1.0, 0.7, min_len=6.0)
    else:
        m.wall(round_, DEEP, FOOT, A if far else 'GlassDark', fit=True)
    m.wall(round_, FOOT, CORN, W, fit=True)
    m.cap(round_, TOP - 1.4, 'Roof')
    m.wall(round_, CORN, TOP - 1.4, S)
    if far:
        m.ledge(round_, BELT - 0.6, BELT + 0.4, 0.9, S)
        m.ledge(round_, CORN - 0.2, CORN + 1.0, 0.9, S)
    else:
        for y0, y1, d in ((FOOT - 0.5, FOOT + 0.4, 0.5), (BELT - 0.9, BELT - 0.3, 0.6), (BELT - 0.3, BELT + 0.4, 1.35),
                          (CORN - 0.3, CORN + 0.3, 0.6), (CORN + 0.3, CORN + 1.0, 1.25)):
            m.ledge(round_, y0, y1, d, S)
        # five bay windows on each long side, through both cornices
        for a, b, L, mid, o in E:
            if L < 30:
                continue
            F, pitch = Front(m, a, b), 3.7
            for j in range(5):
                s = L / 2 + (j - 2) * pitch
                bay = [F.at(s - 1.65, 0.0), F.at(s - 0.95, -0.85), F.at(s + 0.95, -0.85), F.at(s + 1.65, 0.0)]
                for y0, y1 in ((FOOT + 0.4, BELT - 0.9), (BELT + 0.4, CORN - 0.3)):
                    m.wall(bay, y0, y1, W, closed=False, fit=True)
                    if near and y0 < BELT:
                        m.cap(outward(bay), y0, S, up=False)
    m.box(0.0, 0.0, 3.0, 2.2, TOP - 1.4, TOP, S, top='Roof')
    return m


# ---------------------------------------------------------------- 7. the museum
# From words (Wikipedia): a building of white enamelled steel panels finished in 1983 whose galleries wrap round a
# four-storey atrium, a quarter of a cylinder, with a long ramp up to it from the avenue; three more pavilions of white
# aluminium panels in 2005 with a thousand light scoops on the roofs. From photographs (Commons): square panels with
# thin joints; the curved front glazed between white posts below and a blank white drum set back above; to its left a hall
# with a round-shouldered top on grey stone walls; to its right a tall thin slab, a small round-ended room on posts with a
# ribbon window, and a cube on two grey floors of square windows; a white gateway over the ramp. Map: the parts' own
# records; the quarter circle is fitted to the main record's outline.
# Left for the detail: the atrium's posts, fins and rails, the ramp's railings, panel joints at corners, real scoops.
def museum(lod):
    O = ORIGINS['museum']
    near, far = lod == 'near', lod == 'far'
    W, G, T = 'EnamelWhite', 'GraniteFoot', 'CageWhite'
    P = lambda x, z: (x - O[0], z - O[1])
    m = Mesh()
    m.grade = (0.0, 0.88, 14.0, 1.0)
    TOP, GAL, SILL = 22.6, 18.6, 1.3
    # the galleries round the quarter cylinder: glass on the curve below, a white drum set back above
    C, R = P(436.1, -3283.0), 30.9
    arc = lambda r, n: [(C[0] + r * math.cos(math.radians(48 - 53 * k / n)), C[1] + r * math.sin(math.radians(48 - 53 * k / n))) for k in range(n + 1)]
    n = 10 if near else 6 if not far else 3
    west = [P(*q) for q in ((467.7, -3295.0), (457.7, -3312.9), (434.0, -3299.7), (435.8, -3296.5), (431.2, -3294.0), (429.5, -3297.1),
                            (417.3, -3290.3), (424.0, -3278.0), (427.5, -3279.9), (428.2, -3278.5), (419.0, -3273.5), (421.5, -3269.2),
                            (427.1, -3272.4), (439.2, -3249.8))]
    if far:
        west = [west[i] for i in (0, 1, 2, 6, 10, 13)]
    curve = arc(R, n)
    lower = outward(curve + west)
    on = lambda e: abs(math.dist(e[3], C) - R) < 0.8 and e[2] < 14
    mats = ['GlassClear' if on(e) else W for e in edges(lower)]
    m.wall(lower, DEEP, SILL, G)
    m.wall(lower, SILL, 10.8, W, mats=mats)
    m.cap(lower, 10.8, 'Roof')
    upper = outward(arc(R - 3.2, n) + west)
    m.wall(upper, 10.8, GAL, W)
    m.cap(upper, GAL, 'Roof')
    if not far:
        hoops = ((1.3, 1.6), (5.3, 6.1), (10.0, 11.6)) if near else ((5.3, 6.1), (10.0, 11.6))
        for y0, y1 in hoops:                        # the floors' edges across the glass, and the parapet over it
            for a, b, L, mid, o in edges(lower):
                if on((a, b, L, mid, o)):
                    Front(m, a, b).slab(-0.02, L + 0.02, y0, y1, -0.35, 0.0, T, 'ftb')
        for q in curve[::2] if near else curve[::3]:             # the white posts
            d = math.dist(q, C)
            u = ((q[0] - C[0]) / d, (q[1] - C[1]) / d)
            p = (C[0] + u[0] * (R + 0.5), C[1] + u[1] * (R + 0.5))
            m.beam((p[0], DEEP, p[1]), (p[0], 13.4, p[1]), 0.7, T, ref=(u[0], 0.0, u[1]), ends=True)
            if near:                                # the fin that ties it back to the drum
                g = (C[0] + u[0] * (R - 3.2), C[1] + u[1] * (R - 3.2))
                m.beam((p[0], 13.0, p[1]), (g[0], 13.0, g[1]), 0.45, T, d=0.8)
    # the cube on its grey floors
    e = [P(*q) for q in ((467.7, -3295.0), (457.7, -3312.9), (434.0, -3299.7), (444.0, -3281.8))]
    cube = outward([(q[0] + (q[0] - sum(p[0] for p in e) / 4) * 0.012, q[1] + (q[1] - sum(p[1] for p in e) / 4) * 0.012) for q in e])
    m.wall(cube, DEEP, 7.2, G)
    m.wall(cube, 7.2, 19.6, W)
    m.cap(cube, 19.6, 'Roof')
    if not far:
        for a, b, L, mid, o in edges(cube)[:]:
            if math.dist(mid, P(462.7, -3304.0)) < 3 or math.dist(mid, P(445.8, -3306.3)) < 3:
                F, k = Front(m, a, b), max(1, round(L / 4.4))
                for y in (0.9, 4.2):
                    for i in range(k):
                        s = L * (i + 0.5) / k
                        with m.shaded(0.75):
                            F.sheet([(s - 1.15, y), (s + 1.15, y), (s + 1.15, y + 2.1), (s - 1.15, y + 2.1)], -0.03, 'GlassDark')
    # the tall slab, and the round-ended room on posts
    slab = outward([P(*q) for q in ((467.4, -3294.6), (471.4, -3295.8), (473.6, -3283.0), (469.4, -3286.2))])
    m.prism(slab, DEEP, TOP, W, top='Roof')
    room = outward([P(*q) for q in ((471.6, -3281.5), (474.5, -3280.3), (477.4, -3281.4), (479.4, -3283.4), (480.4, -3286.3), (479.9, -3289.4),
                                    (478.0, -3291.9), (475.2, -3293.4), (471.6, -3294.4))])
    if far:
        m.prism(room, DEEP, 11.0, W, top='Roof')
    else:
        with m.shaded(0.55):
            m.wall(offset(room, -1.2), DEEP, 1.8, 'GlassDark')
        m.wall(room, 1.8, 4.2, W)
        m.cap(room, 1.8, W, up=False)
        with m.shaded(RECESS):
            m.wall(room, 4.2, 6.2, 'GlassDark')
        m.wall(room, 6.2, 11.0, W)
        m.cap(room, 11.0, 'Roof')
    # the hall: grey walls, white above, its shoulders rounded
    hall = outward(simplify(local(records('Hill Auditorium')[0]['p'], O), 2.6))
    m.wall(hall, DEEP, 4.6, G)
    m.wall(hall, 4.6, 10.2, W)
    if far:
        m.wall(hall, 10.2, 13.0, W)
        m.cap(hall, 13.0, 'Roof')
    else:
        steps = [(0.0, 10.2)] + [(3.4 * (1 - math.cos(math.radians(t))), 10.2 + 3.6 * math.sin(math.radians(t))) for t in ((30, 60, 90) if near else (45, 90))]
        for (d0, y0), (d1, y1) in zip(steps, steps[1:]):
            loft(m, offset(hall, -d0), y0, offset(hall, -d1), y1, W)
        m.cap(offset(hall, -3.4), 13.8, 'Roof')
    # the pavilions of 2005, and what links them
    for name, h in (('Wieland Pavilion', 18.4), ('Anne Cox Chambers Wing', 17.2)):
        r = outward(simplify(local(records(name)[0]['p'], O), 3.5 if far else 1.0))
        m.wall(r, DEEP, 0.6 if not far else DEEP + 0.1, G)
        m.wall(r, 0.6 if not far else DEEP + 0.1, h, W)
        m.cap(r, h, 'ScoopRoof')
    if not far:
        for b in records('High Museum of Art'):
            c = [sum(p[i] for p in b['p']) / len(b['p']) for i in (0, 1)]
            if c[0] < 415:
                m.prism(local(b['p'], O), DEEP, 12.0, 'GlassGrey', top='Roof')
            elif b.get('mh'):                       # the bridge between old and new
                r = outward(local(b['p'], O))
                m.prism(r, 7.4, 14.0, 'GlassGrey', top='Roof', bottom=True)
        # the ramp up from the avenue, and the gateway over it
        a, b = P(506.0, -3265.4), P(469.0, -3276.4)
        L = math.dist(a, b)
        u, v = ((b[0] - a[0]) / L, (b[1] - a[1]) / L), (-(b[1] - a[1]) / L, (b[0] - a[0]) / L)
        at = lambda s, d: (a[0] + u[0] * s + v[0] * d, a[1] + u[1] * s + v[1] * d)
        l0, r0, l1, r1 = at(0, -1.6), at(0, 1.6), at(L, -1.6), at(L, 1.6)
        up_poly(m, [(l0[0], 0.05, l0[1]), (r0[0], 0.05, r0[1]), (r1[0], SILL, r1[1]), (l1[0], SILL, l1[1])], 'Concrete2')
        for p, q in ((l0, l1), (r0, r1)):
            f = [(p[0], DEEP, p[1]), (q[0], DEEP, q[1]), (q[0], SILL, q[1]), (p[0], 0.05, p[1])]
            m.poly(f if (p == r0) == (v[0] * (q[1] - p[1]) - v[1] * (q[0] - p[0]) < 0) else f[::-1], G)
            if near:
                m.beam((p[0], 1.0, p[1]), (q[0], SILL + 1.0, q[1]), 0.1, T)
                m.beam((p[0], 0.55, p[1]), (q[0], SILL + 0.55, q[1]), 0.07, T)
                for k in range(9):
                    f = k / 8
                    c = (p[0] + (q[0] - p[0]) * f, p[1] + (q[1] - p[1]) * f)
                    rod(m, (c[0], SILL * f, c[1]), (c[0], SILL * f + 1.0, c[1]), 0.1, T)
        s = L * 0.52
        for d in (-2.6, 2.6):
            q = at(s, d)
            m.beam((q[0], DEEP, q[1]), (q[0], 7.4, q[1]), 0.8, W, ref=(u[0], 0.0, u[1]))
        beam = outward([at(s - 0.7, -3.0), at(s + 0.7, -3.0), at(s + 0.7, 3.0), at(s - 0.7, 3.0)])
        m.prism(beam, 5.4, 7.6, W, bottom=True)
    return m


# ---------------------------------------------------------------- the tables atlanta.py merges
KING, QUEEN = (1740.0, -9500.0), (1856.0, -9497.0)
diamond = lambda c, r: [(c[0], c[1] - r), (c[0] + r, c[1]), (c[0], c[1] + r), (c[0] - r, c[1])]
ORIGINS = {
    'tower-copper': bbox_centre('One Atlantic Center'),
    'theatre': bbox_centre('Fox Theatre'),
    'warehouse': bbox_centre('Ponce City Market'),
    'wheel': bbox_centre('SkyView Atlanta'),
    'tower-squares': KING,
    'tower-arches': QUEEN,
    'wedge': bbox_centre('FlatironCity'),
    'museum': (431.0, -3248.0),
}
LANDMARKS = {
    'tower-copper': dict(replaces='One Atlantic Center', height=250.0, kind='tower', build=tower_copper, skirt=DEEP,
                         origin_is='centre of the footprint\'s bounding box'),
    'theatre': dict(replaces='Fox Theatre', height=36.0, kind='large', build=theatre, skirt=DEEP,
                    origin_is='centre of the bounding box of its parts'),
    'warehouse': dict(replaces='Ponce City Market', height=77.0, kind='large', build=warehouse, skirt=DEEP,
                      site=dict(ring=MILL_RING, solid=[dict(p=MILL_RING, h=39.4), dict(p=records('Ponce City Market')[0]['p'], h=70.0)]),
                      origin_is='centre of the tower on the avenue'),
    'wheel': dict(replaces='SkyView Atlanta', height=61.0, kind='tower', build=wheel, skirt=DEEP,
                  site=dict(ring=None, solid=None), origin_is='under the hub'),
    'tower-squares': dict(replaces=[], height=168.6, kind='tower', build=lambda lod: twin_of_the_north(lod, True), skirt=DEEP,
                          site=dict(ring=diamond(KING, 50.0), solid=[dict(p=diamond(KING, 35.3), h=168.6)]),
                          origin_is='the middle of the tower, placed by the map\'s compression of the suburbs'),
    'tower-arches': dict(replaces=[], height=173.7, kind='tower', build=lambda lod: twin_of_the_north(lod, False), skirt=DEEP,
                         site=dict(ring=diamond(QUEEN, 50.0), solid=[dict(p=diamond(QUEEN, 35.3), h=173.7)]),
                         origin_is='the middle of the tower, placed by the map\'s compression of the suburbs'),
    'wedge': dict(replaces='FlatironCity', height=50.0, kind='tower', build=wedge, skirt=DEEP,
                  origin_is='centre of the footprint\'s bounding box'),
    'museum': dict(replaces=['High Museum of Art', 'Hill Auditorium', 'Wieland Pavilion', 'Anne Cox Chambers Wing'], height=22.6,
                   kind='large', build=museum, skirt=DEEP, origin_is='between the building of 1983 and the pavilions of 2005'),
}
PICTURES = {'theatre': (0.25, -0.97), 'warehouse': (-0.35, 0.94), 'wheel': (-0.85, 0.53), 'wedge': (0.62, 0.78), 'museum': (0.97, -0.25)}


def _wheel_site():
    """The wheel's site: its deck, as built (28 x 12.8 m), which is all the car can hit."""
    p, O = records('SkyView Atlanta')[0]['p'], ORIGINS['wheel']
    k = max(range(4), key=lambda i: math.dist(p[i], p[(i + 1) % 4]))
    a, b = p[k], p[(k + 1) % 4]
    L = math.dist(a, b)
    u = ((b[0] - a[0]) / L, (b[1] - a[1]) / L)
    deck = [(O[0] + u[0] * s * 14.0 - u[1] * d * 6.4, O[1] + u[1] * s * 14.0 + u[0] * d * 6.4) for s, d in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
    return dict(ring=deck, solid=[dict(p=deck, h=3.8)])


LANDMARKS['wheel']['site'] = _wheel_site()
