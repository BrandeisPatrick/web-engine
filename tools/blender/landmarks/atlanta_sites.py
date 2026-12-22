"""Atlanta's second set of landmarks, beside the six of atlanta.py (which merges this module's tables into its own):
the midtown tower with the copper pyramid, the theatre with the onion dome, the mail-order warehouse, the wheel by the
park, the pair of office towers in the north, the wedge at the five-way corner and the white museum.

How they differ from the six:
- Their walls run DEEP (6 m) below the ground: the map's ground has real relief, and some of them stand on a slope.
  What stands at the street (doors, steps, shop windows) starts from a plinth or a riser that runs into the ground, and
  a door's steps go on down below it, so a frontage that falls by up to 0.4 m still meets the pavement.
- Several stand where the map has no building, or only a part of one (the warehouse: the roof of its tower). Those give
  a `site`: the ring whose generated buildings they stand in for, and what the car hits (landmarks.py).
- Each has four levels (LV): far, mid, near and `detail`. Near is the phone's (the game builds its cluster hierarchy
  from it); detail is the desktop's (`<id>-dense.clod.glb`): the same building with what a driver sees from the street
  and against the sky, listed at each builder under "The detail pass".

Sources. Everything is drawn in shapes of our own from words and from the map's outlines: nothing is traced, and no
model carries a name, a logo or lettering (signs and boards are blank). Read: Wikipedia's articles on each building
(floors, heights, years, materials). Looked at in the browser, not downloaded: photographs on Wikimedia Commons released
to the public domain or under Creative Commons licences. Outlines: OpenStreetMap, through map/city.json, and for the
parts that file leaves out the same data's Georgia extract. What was taken from each is said at its builder.
"""
import math

from materials import BANDS, MILL
from mesh import Front, Mesh, area, circle, offset, opening, outline, outward, rect, scale, simplify, tile, cells, RECESS, SOFFIT
from models import GROUND, bbox_centre, edges, inside, local, records, turned
from shapes import facing, loft, massing, side, up_poly

DEEP = -6.0
LV = dict(far=0, mid=1, near=2, detail=3)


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


def diamonds(m, c, prof, segs, rows, mat, a0=0.0):
    """A turned shape faced in diamonds: `rows` rings spaced evenly along the profile, every other one turned by half
    a segment; each ring edge is the level diagonal of one diamond, whose material is mat(ring, segment)."""
    ln = [0.0]
    for (r0, y0), (r1, y1) in zip(prof, prof[1:]):
        ln.append(ln[-1] + math.hypot(r1 - r0, y1 - y0))

    def ring(i):
        t = ln[-1] * i / rows
        j = max(k for k in range(len(prof) - 1) if ln[k] <= t + 1e-9)
        f = (t - ln[j]) / ((ln[j + 1] - ln[j]) or 1.0)
        return prof[j][0] + (prof[j + 1][0] - prof[j][0]) * f, prof[j][1] + (prof[j + 1][1] - prof[j][1]) * f

    def pt(i, k):
        r, y = ring(i)
        t = a0 + 2 * math.pi * (k + 0.5 * (i % 2)) / segs
        return (c[0] + r * math.cos(t), y, c[1] + r * math.sin(t))
    for i in range(rows + 1):
        for k in range(segs):
            j = k + i % 2
            f = ([pt(i - 1, j)] if i else []) + [pt(i, k)] + ([pt(i + 1, j)] if i < rows else []) + [pt(i, k + 1)]
            m.face(f, mat(i, k), [(0.0, 0.0)] * len(f), False)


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


def piers_of(m, ring, pitch, pier, min_len=2.5, skip=()):
    """Where Mesh.arcade stands its piers: (edge index, its Front, where each pier starts) for every edge it builds."""
    out = []
    for i, (a, b, L, mid, o) in enumerate(edges(ring)):
        if i in skip or L < min_len:
            continue
        n = max(1, round(L / pitch))
        out.append((i, Front(m, a, b), [min(max(k * L / n - pier / 2, 0.0), L - pier) for k in range(n + 1)]))
    return out


def railing(m, pts, h, mat, w=0.07, rails=(1.0, 0.5), every=1.8, posts=True):
    """A rail along the line of 3D points (each on the floor it guards): level rails at the shares of h, posts."""
    for a, b in zip(pts, pts[1:]):
        for r in rails:
            rod(m, (a[0], a[1] + h * r, a[2]), (b[0], b[1] + h * r, b[2]), w * 0.8, mat)
        n = max(1, round(math.dist(a, b) / every))
        for k in range(n + (b is pts[-1]) if posts else 0):
            p = [a[i] + (b[i] - a[i]) * k / n for i in range(3)]
            rod(m, p, (p[0], p[1] + h, p[2]), w, mat)


def steps(F, s0, s1, y, d, n=3, mat='StoneTrim', rise=0.16, tread=0.32):
    """Steps down from a threshold at height y out from depth d, each wider than the one above; they run on into
    the ground (the frontage may fall away under them)."""
    for k in range(n):
        F.slab(s0 - 0.25 * k, s1 + 0.25 * k, y - 1.6, y - k * rise, d - (k + 1) * tread, d - k * tread, mat, 'fltr')


def shop(F, s0, s1, y0, y1, d, q, door=False, sash='BronzeDark', riser='BronzeDark', n=None):
    """What stands in a shop bay between two piers in front of the glass at depth d: a riser from below the ground
    to y0, a transom 0.8 m under the head y1, and at the detail level the sill rail, mullions, and with `door` a pair
    of doors on a step in the middle of the bay."""
    fine, t, yt, c = q == 3, 0.1, y1 - 0.8, (s0 + s1) / 2
    for a, b in ((s0, c - 1.0), (c + 1.0, s1)) if door and fine else ((s0, s1),):
        F.slab(a, b, DEEP, y0, d - 0.14, d, riser, 'ft')
    F.slab(s0, s1, yt - 0.06, yt + 0.06, d - t, d, sash, 'ftb' if fine else 'f')
    if not fine:
        return
    cs = [c - 1.0, c + 1.0] if door else [s0 + (s1 - s0) * k / (n or max(2, round((s1 - s0) / 1.7))) for k in range(1, n or max(2, round((s1 - s0) / 1.7)))]
    for s in cs:
        F.slab(s - 0.04, s + 0.04, y0 if not door else 0.12, y1, d - t, d, sash, 'flr')
    if door:
        F.slab(c - 1.0, c + 1.0, DEEP, 0.12, d - 0.45, d, 'StoneTrim', 'flrt')
        leaves(F, 3, c, 1, 0.12, d - 0.02, 1.84, min(2.3, yt - 0.2))


def leaves(F, q, c, n, y0, d, w=2.0, h=2.5):
    """atlanta.doors with a lighter pull on every leaf (a bar with two sides, no standoffs): these buildings have
    many doors, and a pull is a few centimetres."""
    from atlanta import doors
    k = len(F.m.faces)
    doors(F, q, c, n, y0, d, w, h)
    if q < 3:
        return
    F.m.faces[k:] = [f for f in F.m.faces[k:] if f[1] != 'Brass']
    for i in range(n):
        for sg in (-1, 1):
            hx = c - n * w / 2 + (i + 0.5) * w + sg * 0.16
            F.slab(hx - 0.025, hx + 0.025, y0 + 0.85, y0 + 1.75, d - 0.2, d - 0.12, 'Brass', 'flr')


def awning(F, s0, s1, y, out, drop, mat, valance=0.24):
    """A canvas awning from the wall at height y, `out` metres out and `drop` lower at its front, with a valance."""
    F.poly([(s0, -out, y - drop), (s1, -out, y - drop), (s1, 0, y), (s0, 0, y)], mat)
    F.poly([(s0, 0, y), (s1, 0, y), (s1, -out, y - drop), (s0, -out, y - drop)], mat, SOFFIT)
    F.poly([(s0, 0, y - drop), (s0, -out, y - drop), (s0, 0, y)], mat, 0.8)
    F.poly([(s1, -out, y - drop), (s1, 0, y - drop), (s1, 0, y)], mat, 0.8)
    F.slab(s0, s1, y - drop - valance, y - drop, -out, -out + 0.02, mat, 'fk', 0.9)


def hung(F, s0, s1, y, out, mat='SteelSash', t=0.22, rods=1.5, soffit=None):
    """A flat canopy over a door, `out` metres out, hung from the wall by a rod near each end (rods: how far up);
    soffit: the material of its underside (a lit one)."""
    F.slab(s0, s1, y, y + t, -out, 0.0, mat, 'flrt')
    F.slab(s0, s1, y, y + t, -out, 0.0, soffit or mat, 'b')
    for s in (s0 + 0.25, s1 - 0.25) if rods else ():
        rod(F.m, F.P(s, -out + 0.25, y + t), F.P(s, 0.0, y + t + rods), 0.06, mat)


def down_poly(m, pts, mat):
    """A flat face that looks down whatever order its corners come in, in the shade of what it is under."""
    n = sum((a[2] - b[2]) * (a[0] + b[0]) for a, b in zip(pts, pts[1:] + pts[:1]))
    with m.shaded(SOFFIT):
        m.poly(pts if n < 0 else pts[::-1], mat)


def fascia(F, a, b, y0, y1, face, frame='SteelSash'):
    """A blank board between two piers, flush with their fronts (a shop's sign with nothing on it)."""
    F.slab(a, b, y0, y1, 0.0, 0.1, frame, 'fb')
    F.slab(a + 0.08, b - 0.08, y0 + 0.08, y1 - 0.08, -0.025, 0.0, face, 'f')


def board(F, s0, s1, y0, y1, face, frame='GoldTrim', proud=0.07, w=0.09):
    """A blank board on the wall in a slim frame (a sign, a poster case, a notice: nothing is written on any)."""
    F.slab(s0, s1, y0, y1, -proud, 0.0, frame, 'fltrb')
    F.slab(s0 + w, s1 - w, y0 + w, y1 - w, -proud - 0.02, -proud, face, 'f')


# ---------------------------------------------------------------- 1. the tower with the copper pyramid
# From words (Wikipedia): 250 m, 50 floors, finished in 1987, a slender shaft of pink granite under a steep copper
# pyramid with a gold pinnacle, in the manner of the gothic towers of the twenties. From photographs (Commons): pairs of
# windows between wide granite piers with a thin one in the middle of each pair, a stone band about every four floors,
# corners cut back in steps, a set-back tier with round-headed windows and small pinnacles at its corners, the blue-green
# roof with gold on its hips. Map: three records of 196.7 m, whose joined outline is the ring below (52 m square, faces
# 30 m wide standing 2 m proud) and whose third is the octagon under the roof.
# The detail pass. Near: the thin pier in every pair of windows, a polished plinth under each pier of the foot, an
# entrance in the middle of each wide face (a landing that runs into the ground, doors, a hung canopy), gables over the
# tier's windows, beads on the roof's hips. Detail: bronze sashes in the foot's glass, an impost on every pier, lanterns
# and steps at the doors, the tier's windows framed and barred, raking cornices on the gables, twice the beads.
def tower_copper(lod):
    q = LV[lod]
    near, far, fine = q >= 2, q == 0, q == 3
    G, S, FL = 'GranitePink', 'GranitePinkStone', 3.93
    FOOT, SHAFT, TIER, NECK, ROOF, TOP = 12.6, 196.5, 206.0, 209.4, 239.0, 250.0
    m = Mesh()
    m.grade = GROUND
    shaft = octagon(25.4, 6.0) if far else cross(26.1, 15.0, 2.0, 4.6)
    tier, neck = octagon(19.4, 6.2), octagon(17.4, 5.6)
    if near:
        m.arcade(shaft, DEEP, 9.8, FOOT, S, 'GlassDark', 5.0, 1.6, 1.6, min_len=4.6)
        m.ledge(shaft, FOOT - 0.5, FOOT + 0.5, 0.35, S)
        copper_foot(m, shaft, q)
    else:
        m.wall(shaft, DEEP, FOOT, S if far else 'GlassDark', fit=True)
    bays(m, shaft, FOOT, SHAFT, G, S, 5.0, 0.6 if near else 0.0)
    if near:
        for k in range(8, 49, 4):                   # the stone bands
            m.ledge(shaft, k * FL - 0.55, k * FL + 0.55, 0.22, S, over=False)
        for a, b, L, mid, o in edges(shaft):        # the thin pier in the middle of each pair of windows
            n = max(1, round(L / 5.0))
            for k in range(n if L >= 3.0 else 0):
                Front(m, a, b).slab((k + 0.5) * L / n - 0.19, (k + 0.5) * L / n + 0.19, FOOT + 0.5, SHAFT - 1.6, 0.26, 0.6, S, 'flr')
    if not far:
        m.ledge(shaft, SHAFT - 1.6, SHAFT, 0.6, S)
    m.cap(shaft, SHAFT, 'Roof')
    # the set-back tier: tall round-headed windows under gables, then the neck the roof stands on
    if near:
        for a, b, L, mid, o in edges(tier):
            F, n = Front(m, a, b), 3 if L > 15 else 1
            holes = [opening(L * (k + 0.5) / n - 1.7, L * (k + 0.5) / n + 1.7, SHAFT + 1.6, TIER - 1.7, True, 8 if fine else 6) for k in range(n)]
            F.wall(SHAFT, TIER, S, holes)
            for k, h in enumerate(holes):
                c = L * (k + 0.5) / n
                if fine:
                    F.frame(h, 0.32, 0.14, S)
                    F.bars(h, 0.7, S, [c], [SHAFT + 4.3, TIER - 3.4], 0.16, 0.25)
                F.reveal(h, -0.14 if fine else 0.0, 0.7, S, 'GlassDark')
                m.gable(F.at(c - 2.35), F.at(c + 2.35), TIER, 2.9, 1.3, S, 'CopperGreen', frame=0.34 if fine else 0.0)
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
    # the roof: eight slopes of copper, gold along the hips with beads on them, a gold lantern and its point
    lo, hi = octagon(16.8, 5.4), octagon(1.7, 0.55)
    for i in range(8):
        a0, a1, b0, b1 = lo[i], lo[(i + 1) % 8], hi[i], hi[(i + 1) % 8]
        m.quad((a0[0], NECK, a0[1]), (a1[0], NECK, a1[1]), (b1[0], ROOF, b1[1]), (b0[0], ROOF, b0[1]), 'CopperSeam')
        if not far:
            m.beam((a0[0], NECK, a0[1]), (b0[0], ROOF, b0[1]), 0.42 if near else 0.6, 'GoldTrim')
        for k in range(8 if fine else 2 if near else 0):
            f = (k + 0.6) / (8.4 if fine else 2.4)
            c, y, r = (a0[0] + (b0[0] - a0[0]) * f, a0[1] + (b0[1] - a0[1]) * f), NECK + (ROOF - NECK) * f + 0.25, 0.5 - 0.2 * f
            m.lathe([(0.0, y - r), (r, y), (0.0, y + r * 1.5)], c, 4, 'GoldTrim', smooth=False)
    if fine:                                        # a low cresting where the copper meets the neck
        m.ledge(lo, NECK, NECK + 0.5, 0.12, 'GoldTrim')
    if far:
        m.lathe([(1.9, ROOF - 0.4), (1.5, ROOF + 4.0), (0.0, TOP)], (0, 0), 6, 'GoldTrim', smooth=False)
    else:
        m.lathe([(1.8, ROOF - 0.4), (2.3, ROOF), (2.3, ROOF + 0.6), (1.4, ROOF + 0.9), (1.4, ROOF + 3.4), (1.9, ROOF + 3.8),
                 (1.0, ROOF + 5.4), (0.4, ROOF + 6.6), (0.0, TOP)], (0, 0), 8, 'GoldTrim', smooth=False)
    return m


def copper_foot(m, shaft, q):
    """The foot of the copper-roofed tower at the street: a polished plinth and an impost on every pier, bronze sashes
    in the glass, and in the middle of each wide face an entrance: the two bays beside the middle pier under one hung
    canopy, on a landing whose steps run into the ground."""
    from atlanta import lantern
    fine, S, PL = q == 3, 'GranitePinkStone', 'GranitePinkPlinth'
    for i, F, ss in piers_of(m, shaft, 5.0, 1.6, 4.6):
        for s in ss:
            F.slab(s - 0.1, s + 1.7, DEEP, 0.9, -0.12, 0.0, PL, 'fltr' if fine else 'ft')
            if fine:
                F.slab(s - 0.07, s + 1.67, 8.7, 9.1, -0.1, 0.0, S, 'ftb')
        mid = len(ss) // 2 if F.L > 25 else None
        for k in range(len(ss) - 1):
            a, b = ss[k] + 1.6, ss[k + 1]
            way = mid is not None and k in (mid - 1, mid)
            if way:
                F.slab(a, b, 3.3, 3.44, 1.5, 1.6, 'BronzeDark', 'ftb')
                leaves(F, q, (a + b) / 2, 1, 0.3, 1.56, 2.0, 2.5)
            elif fine:
                shop(F, a, b, 0.5, 9.8, 1.6, q, riser=PL, n=2)
            if fine:
                F.slab(a, b, 5.6, 5.72, 1.5, 1.6, 'BronzeDark', 'ftb')
        if mid is not None:
            a, b = ss[mid - 1] + 1.6, ss[mid + 1]
            F.slab(a - 0.2, b + 0.2, DEEP, 0.3, -0.9, 1.6, PL, 'fltr')
            F.slab(a - 0.6, b + 0.6, DEEP, 0.14, -1.3, -0.9, PL, 'fltr')
            hung(F, a - 0.3, b + 0.3, 4.3, 2.6, 'BronzeDark', 0.3, 2.4 if fine else 0, 'GlowWarm')
            if fine:
                F.slab(a - 0.6 - 0.35, b + 0.6 + 0.35, DEEP, 0.0, -1.7, -1.3, PL, 'fltr')
                for s in (ss[mid - 1] + 0.8, ss[mid] + 0.8, ss[mid + 1] + 0.8):
                    lantern(F, 3, s, 2.6, 0.0)


# ---------------------------------------------------------------- 2. the theatre
# From words (Wikipedia): opened in 1929, a mosque-like design in the Moorish manner with Egyptian rooms, minarets,
# onion domes, a long arcade in from the avenue. From photographs (Commons): walls of cream and brown brick in level
# bands; on the south street a pavilion with one great arched portal, a small ribbed blue-green dome at each corner and
# the big pale onion dome with a lattice of coloured diamonds behind; west of it the auditorium's long windowless wall
# under a stepped parapet, ending in a minaret; east of it a low range of shops with wide windows between piers; on the
# avenue the entrance under a crenellated wall between two minarets, a red and gold canopy with lit panels and an upright
# sign (blank here). Map: ten records (the parts, the domes, the canopy) used by their outlines; the shops' range is
# only in the building's whole outline, so its ring is written here. Heights above the roofs are judged by eye.
# The detail pass (the one a driver passes at arm's length). Near: the brick's courses in its tile; shop bays with a
# riser, a transom, a blank fascia board and an awning; the canopy as a marquee (blank ivory boards in gold frames
# between two lines of light, a dark soffit with lit coffers, no glowing panels); the portal with a tiled inner order,
# a balcony on corbels and doors behind a flight of steps; the big dome in true diamonds; a gallery round every
# minaret; cream string courses. Detail: the shops' sashes, doors and steps; bulbs round the marquee and its hanging
# rods; a ticket kiosk, doors and poster cases in the entrance; the portal's tracery, balustrade and lanterns; stepped
# merlons; the minarets' openings as real ones with a railing; blind niches on the long wall; plinths.
def theatre(lod):
    O = ORIGINS['theatre']
    q = LV[lod]
    near, far, fine = q >= 2, q == 0, q == 3
    B, C, TOP = 'BrickBand', 'TileCream', 36.0
    P = lambda x, z: (x - O[0], z - O[1])
    m = Mesh()
    m.grade = (0.0, 0.86, 18.0, 1.0)
    part = lambda ring, h: dict(ring=ring, h=h, lo=0.0, top=lambda p, h=h: h, m=None, r=None)
    mine = lambda lo, hi: [outward(local(b['p'], O)) for b in records('Fox Theatre') if not b.get('mh') and lo <= b['h'] <= hi and len(b['p']) > 9]
    hall, stage = mine(20, 21)[0], mine(16, 18)[0]
    shops = outward([P(*p) for p in ((473.8, -1306.9), (507.6, -1307.2), (509.9, -1334.7), (493.2, -1336.0), (491.7, -1315.5),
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
    massing(m, parts, lambda p, y0, y1: B, skirt=DEEP, skip=lambda p, a, b: (a, b) in own)
    if near:
        # the shops: wide windows between brick piers under a banded wall
        rest = {i for i, e in enumerate(edges(shops)) if (e[0], e[1]) not in (south, avenue)}
        m.arcade(shops, DEEP, 4.4, H['shops'], B, 'GlassDark', 5.6, 1.1, 0.9, skip=rest)
        m.ledge(shops, H['shops'] - 0.4, H['shops'], 0.2, 'BrickBuff', skip=rest)
        m.ledge(shops, 4.32, 4.52, 0.1, C, skip=rest, over=False)
        cloth = ('CanvasRed', 'CanvasGreen', 'CanvasSand')
        for i, F, ss in piers_of(m, shops, 5.6, 1.1, skip=rest):
            for k in range(len(ss) - 1):
                a, b, n = ss[k] + 1.1, ss[k + 1], i * 3 + k
                shop(F, a, b, 0.55, 4.4, 0.9, q, door=n % 2 == 0)
                board(F, a + 0.3, b - 0.3, 4.85, 5.6, ('PaintBlack', 'BoardIvory', 'CanvasGreen')[n % 3], 'GoldTrim' if fine else 'BronzeDark')
                if n % 3 != 1:
                    awning(F, a - 0.1, b + 0.1, 4.2, 1.5, 0.9, cloth[n % 3])
            for s in ss if fine else ():
                F.slab(s - 0.06, s + 1.16, DEEP, 0.55, -0.08, 0.0, 'StoneTrim', 'fltr')
            if fine:
                merlons(F, 0.4, F.L - 0.4, H['shops'], 0.9, 1.0, 0.9, B, 0.4, True)
    # the portal pavilion: one great arch between narrow windows, corner turrets, the onion dome behind
    F = Front(m, *portal)
    c, y = F.L / 2, H['stage']
    if near:
        from atlanta import lantern
        segs = 16 if fine else 12
        arch = opening(c - 4.6, c + 4.6, 0.3, 13.4, True, segs)
        inner = opening(c - 4.0, c + 4.0, 0.3, 12.8, True, segs)
        slits = [opening(s - 0.6, s + 0.6, 6.0, 11.0, True, 4) for s in (2.0, 4.2, F.L - 4.2, F.L - 2.0)]
        F.wall(DEEP, y, B, [arch] + slits)
        F.frame(arch, 0.9, 0.18, C)
        F.reveal(arch, -0.18, 0.6, C, sill=False)
        F.ring(arch, inner, 0.6, 'TileTurquoise')
        F.reveal(inner, 0.6, 1.7, C, sill=False)
        for h in slits:
            if fine:
                F.frame(h, 0.22, 0.08, C, sill=True)
            F.reveal(h, -0.08 if fine else 0.0, 0.4, 'BrickBuff', 'GlassDark')
        with m.shaded(RECESS):
            F.sheet([(c - 4.0, 0.3), (c + 4.0, 0.3), (c + 4.0, 4.6), (c - 4.0, 4.6)], 1.7, 'GlassDark')
            F.sheet(outline(opening(c - 4.0, c + 4.0, 5.8, 12.8, True, segs)), 1.7, 'GlassDark')
        F.poly([(c - 4.6, 0.0, 0.3), (c + 4.6, 0.0, 0.3), (c + 4.6, 1.7, 0.3), (c - 4.6, 1.7, 0.3)], 'Terrazzo', 0.8)
        steps(F, c - 4.6, c + 4.6, 0.3, 0.0, 3)
        leaves(F, q, c, 3, 0.3, 1.66, 2.2, 2.7)
        # the balcony over the doors: a slab on corbels, a tiled parapet between posts
        F.slab(c - 4.0, c + 4.0, 4.6, 5.8, 0.9, 1.7, B, 'ftb')
        F.slab(c - 5.7, c + 5.7, 4.62, 4.9, -0.95, 1.0, C, 'fltrb')
        F.slab(c - 5.7, c + 5.7, 4.9, 5.85, -0.95, -0.8, 'TileTurquoise', 'flrtk')
        for sg in (-1, 1):
            F.slab(c + sg * 5.62 - 0.08, c + sg * 5.62 + 0.08, 4.9, 5.85, -0.8, 0.0, 'TileTurquoise', 'flrt')
            F.slab(c + sg * 5.3 - 0.3, c + sg * 5.3 + 0.3, 3.7, 4.62, -0.85, -0.18, C, 'flrb')      # a corbel on the wall each side
        for k in range(6 if fine else 0):
            s = c - 5.5 + 11.0 * k / 5
            F.slab(s - 0.16, s + 0.16, 4.9, 6.1, -1.0, -0.76, C, 'flrtk')
        for k in range(1, 6):                       # the mullions of the great window, and in the detail its tracery
            s = c - 4.0 + 8.0 * k / 6
            F.slab(s - 0.12, s + 0.12, 5.8, 8.8 + 4.0 * math.sqrt(max(0.0, 1 - ((s - c) / 4.0) ** 2)), 1.45, 1.7, C, 'flr')
        if fine:
            F.bars(opening(c - 4.0, c + 4.0, 5.8, 12.8, True, segs), 1.7, C, [c - 4.0 + 8.0 * (k + 0.5) / 6 for k in range(6)], [7.3, 8.8, 10.2, 11.4], 0.09, 0.16)
            F.slab(0.0, c - 5.5, DEEP, 0.8, -0.1, 0.0, 'StoneTrim', 'ftr')
            F.slab(c + 5.5, F.L, DEEP, 0.8, -0.1, 0.0, 'StoneTrim', 'ftl')
            for sg in (-1, 1):
                lantern(F, 3, c + sg * 6.6, 2.9, 0.0)
        F.slab(0.0, F.L, y - 0.55, y - 0.2, -0.14, 0.0, C, 'ftb')
        merlons(F, 0.0, F.L, y, 1.3, 1.0, 0.9, B, steps=fine)
        F2 = Front(m, *edge_at(hall, P(432.2, -1311.8)))
        merlons(F2, 4.0, F2.L - 1.0, H['hall'], 1.2, 1.6, 1.5, B, steps=fine)
        F2.slab(0.0, F2.L, H['hall'] - 0.55, H['hall'] - 0.2, -0.14, 0.0, C, 'ftb')
        F2.slab(0.0, F2.L, 5.9, 6.2, -0.1, 0.0, C, 'ftb')
        for k in range(7):                          # shallow niches on the long blank wall
            s = F2.L * (k + 0.75) / 7.5
            h = opening(s - 1.1, s + 1.1, 8.0, 15.0, True, 6)
            F2.frame(h, 0.35, 0.14, C, sill=True)
            if fine:
                with m.shaded(0.8):
                    F2.sheet(outline(h), -0.03, 'BrickBuff')
                F2.slab(s - 0.1, s + 0.1, 8.0, 14.0, -0.09, -0.03, C, 'flr')
        if fine:
            F2.slab(0.0, F2.L, DEEP, 0.8, -0.1, 0.0, 'StoneTrim', 'ft')
    elif not far:
        with m.shaded(0.6):
            F.sheet(outline(opening(c - 4.6, c + 4.6, 0.4, 13.4, True, 8)), -0.06, 'GlassDark')
    a, b, big = [p[:2] for p in sorted((bbox(b, O) for b in records('Fox Theatre') if b.get('r') == 'dome'), key=lambda p: p[2])]
    small = [a, b]
    for p in small:
        r8 = outward(circle(p, 2.5, 5 if far else 8, math.pi / 8))
        m.wall(r8, y, y + 4.4, B)
        if not far:
            m.ledge(r8, y + 3.9, y + 4.5, 0.35, C)
        cupola(m, p, 2.45, y + 4.4, 5.0, 12 if near else 8 if not far else 5, 'TileTurquoise', 1.6, far)
    n = 28 if fine else 20 if near else 12 if not far else 8
    m.lathe([(4.6, y), (4.6, y + 3.6)], big, n, B, smooth=True, close_top=False)
    if not far:
        m.lathe([(4.6, y + 3.0), (5.1, y + 3.2), (5.1, y + 3.7), (4.4, y + 3.8)], big, n, C, close_top=False)
    prof = [(4.4, y + 3.6), (5.2, y + 5.4), (5.4, y + 7.0), (5.0, y + 8.8), (4.0, y + 10.6), (2.6, y + 12.2), (1.3, y + 13.6), (0.45, y + 14.9)]
    if near:                                        # true diamonds: rows of blue-green and of brown ones in a cream field
        diamonds(m, big, prof, n, 15 if fine else 11,
                 lambda i, k: ('TileTurquoise' if k % 2 == 0 else C) if i % 3 == 1 else ('TileBrown' if k % 2 else C) if i % 3 == 2 else C)
    else:
        if far:
            prof = prof[::3] + [prof[-1]]
        turned_shape(m, big, prof, n, lambda j, k: 'TileTurquoise' if (j + k) % 6 == 0 else 'TileBrown' if (k - j) % 6 == 3 else C)
    m.lathe([(0.45, y + 14.9), (0.6, y + 15.4), (0.12, y + 16.0), (0.0, TOP)] if not far else [(0.45, y + 14.9), (0.0, TOP)], big, 6, 'GoldTrim')
    # the minaret at the west end of the long wall
    sq = outward(local([b for b in records('Fox Theatre') if b.get('r') == 'onion'][0]['p'], O))
    minaret(m, sq, H['hall'] - 0.1, 23.4, 1.75, 5.0, 3.6, B, q)
    # the avenue: the entrance wall between two minarets, the marquee and the upright sign
    F = Front(m, *door)
    c = F.L / 2
    if near:
        gate = opening(c - 2.6, c + 2.6, 0.12, 4.2)
        wins = [opening(c + s - 0.6, c + s + 0.6, 7.6, 10.4, True, 4) for s in (-2.0, 0.0, 2.0)]
        F.wall(DEEP, 12.0, B, [gate, *wins])
        F.reveal(gate, 0.0, 2.4, 'LobbyWall', 'LobbyWall', sill=False)
        F.poly([(c - 2.6, 0.0, 0.12), (c + 2.6, 0.0, 0.12), (c + 2.6, 2.4, 0.12), (c - 2.6, 2.4, 0.12)], 'Terrazzo', 0.9)
        F.slab(c - 2.9, c + 2.9, -1.4, 0.12, -0.4, 0.0, 'Terrazzo', 'fltr')
        for h in wins:
            if fine:
                F.frame(h, 0.2, 0.08, C, sill=True)
            F.reveal(h, -0.08 if fine else 0.0, 0.4, 'BrickBuff', 'GlassDark')
        F.slab(3.0, F.L - 3.0, 11.45, 11.8, -0.14, 0.0, C, 'ftb')
        merlons(F, 3.0, F.L - 3.0, 12.0, 1.2, 0.8, 0.7, B, steps=fine)
        for sg in (-1, 1):                          # two pairs of doors at the back, a kiosk between them in the detail
            leaves(F, q, c + sg * 1.55, 1, 0.12, 2.36, 1.8, 2.5)
        if fine:
            k8 = outward(circle(F.at(c, 1.15), 0.72, 8, math.pi / 8))
            m.wall(k8, 0.1, 1.05, 'TileTurquoise')
            with m.shaded(RECESS):
                m.wall(offset(k8, -0.05), 1.05, 2.15, 'GlassDark')
            m.ledge(k8, 1.0, 1.1, 0.06, 'GoldTrim')
            m.prism(offset(k8, 0.1), 2.15, 2.4, 'GoldTrim', bottom=True)
            pointed(m, offset(k8, 0.1), 2.4, 2.9, 'CanopyRed')
            G = Front(m, F.at(0.0, -0.75), F.at(F.L, -0.75))            # poster cases on the minarets' feet: blank boards
            for s in (0.85, F.L - 2.05):
                board(G, s, s + 1.2, 1.3, 3.1, 'BoardIvory')
    F.slab(0.0, F.L, H['shops'], 12.0, 0.0, 2.0, B, 'tlrk' if near else 'ftlrk')
    for s in (1.45, F.L - 1.45):
        p = F.at(s, 0.7)
        e, w = F.e, 1.45
        base = outward([(p[0] + (i * e[0] - j * e[1]) * w, p[1] + (i * e[1] + j * e[0]) * w) for i, j in ((-1, -1), (1, -1), (1, 1), (-1, 1))])
        minaret(m, base, DEEP, 13.4, 1.35, 3.6, 2.8, B, q)
    marquee(m, F, q)
    F.slab(c - 0.3, c + 0.3, 7.4, 17.4, -2.6, -0.5, 'CanopyRed', 'flrtbk')
    if near:
        for s, c0 in ((c - 0.34, 'l'), (c + 0.34, 'r')):  # a line of light round each face of the blank sign
            for d0, d1, y0, y1 in ((-2.6, -2.45, 7.4, 17.4), (-0.65, -0.5, 7.4, 17.4), (-2.6, -0.5, 7.4, 7.55), (-2.6, -0.5, 17.25, 17.4)):
                F.slab(min(s, c), max(s, c), y0, y1, d0, d1, 'GlowWarm', c0)
            if fine:                                # its two blank faces, ivory in the light's frame
                F.slab(min(s, c) - 0.02 * (c0 == 'l'), max(s, c) + 0.02 * (c0 == 'r'), 7.75, 17.05, -2.3, -0.8, 'BoardIvory', c0)
        if fine:
            F.slab(c - 0.4, c + 0.4, 17.4, 17.6, -2.7, -0.4, 'GoldTrim', 'flrtbk')
            for d in (-2.3, -0.8):
                rod(m, F.P(c, d, 6.3), F.P(c, d, 7.4), 0.12, 'BronzeDark')
    return m


def marquee(m, F, q):
    """The canopy over the avenue's pavement as a marquee: a red box whose three faces carry blank ivory boards in
    gold frames between two lines of light (bulbs in the detail), under it a dark soffit with lit coffers."""
    near, far, fine = q >= 2, q == 0, q == 3
    OUT, Y0, Y1 = 3.7, 4.3, 6.7
    canopy = outward([F.at(0.0, 0.0), F.at(F.L, 0.0), F.at(F.L, -OUT), F.at(0.0, -OUT)])
    m.prism(canopy, Y0, Y1, 'CanopyRed')
    if not near:
        with m.shaded(0.8):
            m.face([(x, Y0, z) for x, z in canopy[::-1]], 'GlowWarm', [(0, 0)] * 4)
        for a, b, L, mid, o in edges(canopy) if not far else ():
            if L > 3.0 and math.dist(mid, F.at(F.L / 2)) > 0.5:
                Front(m, a, b).slab(0.35, L - 0.35, 4.85, 6.2, -0.08, 0.0, 'BoardIvory', 'f')
        return
    with m.shaded(SOFFIT):
        m.face([(x, Y0, z) for x, z in canopy[::-1]], 'BronzeDark', [(0, 0)] * 4)
    nx, nd = max(3, round(F.L / (1.3 if fine else 2.0))), 3 if fine else 2
    for i in range(nx):                             # the coffers of light
        for j in range(nd):
            s0, s1 = 0.3 + (F.L - 0.6) * i / nx + 0.12, 0.3 + (F.L - 0.6) * (i + 1) / nx - 0.12
            d0, d1 = -OUT + 0.3 + (OUT - 0.5) * j / nd + 0.12, -OUT + 0.3 + (OUT - 0.5) * (j + 1) / nd - 0.12
            F.poly([(s0, d1, Y0 - 0.06), (s1, d1, Y0 - 0.06), (s1, d0, Y0 - 0.06), (s0, d0, Y0 - 0.06)], 'GlowWarm')
    m.ledge(canopy, Y1 - 0.25, Y1 + 0.1, 0.14, 'GoldTrim')
    m.ledge(canopy, Y0 - 0.1, Y0 + 0.2, 0.14, 'GoldTrim')
    for a, b, L, mid, o in edges(canopy):
        if L < 3.0 or math.dist(mid, F.at(F.L / 2)) < 0.5:          # not the side against the wall
            continue
        G = Front(m, a, b)
        board(G, 0.4, L - 0.4, Y0 + 0.62, Y1 - 0.62, 'BoardIvory', 'GoldTrim', 0.08, 0.1)
        for yb in (Y0 + 0.4, Y1 - 0.42):
            if fine:                                # a row of bulbs
                nb = round((L - 0.6) / 0.42)
                for k in range(nb + 1):
                    s = 0.3 + (L - 0.6) * k / nb
                    G.slab(s - 0.07, s + 0.07, yb - 0.07, yb + 0.07, -0.1, 0.0, 'GlowWarm', 'f')
            else:
                G.slab(0.3, L - 0.3, yb - 0.05, yb + 0.05, -0.05, 0.0, 'GlowWarm', 'f')
    if fine:                                        # the rods it hangs by, and a crest over the middle of its front
        for s in (1.2, F.L - 1.2):
            rod(m, F.P(s, -OUT + 0.4, Y1 + 0.1), F.P(s, -0.1, Y1 + 3.6), 0.08, 'BronzeDark')
        c = F.L / 2
        F.slab(c - 2.2, c + 2.2, Y1 + 0.1, Y1 + 0.75, -OUT - 0.1, -OUT + 0.25, 'CanopyRed', 'flrtk')
        F.slab(c - 1.2, c + 1.2, Y1 + 0.75, Y1 + 1.25, -OUT - 0.1, -OUT + 0.25, 'CanopyRed', 'flrtk')
        F.slab(c - 2.3, c + 2.3, Y1 + 0.7, Y1 + 0.8, -OUT - 0.16, -OUT + 0.3, 'GoldTrim', 'flr')
        F.slab(c - 1.3, c + 1.3, Y1 + 1.25, Y1 + 1.36, -OUT - 0.16, -OUT + 0.3, 'GoldTrim', 'flrt')


def bbox(b, O):
    xs, zs = [p[0] for p in b['p']], [p[1] for p in b['p']]
    return ((min(xs) + max(xs)) / 2 - O[0], (min(zs) + max(zs)) / 2 - O[1], max(xs) - min(xs))


def merlons(F, s0, s1, y, h, w, gap, mat, t=0.5, steps=False):
    """A crenellated parapet along a front: blocks w wide with gaps between them; steps: each block in two steps."""
    n = max(1, round((s1 - s0 + gap) / (w + gap)))
    p = (s1 - s0 + gap) / n
    for k in range(n):
        a, b = s0 + k * p, s0 + k * p + p - gap
        if steps:
            F.slab(a, b, y, y + h * 0.55, 0.0, t, mat, 'fltrk')
            F.slab(a + (b - a) * 0.28, b - (b - a) * 0.28, y + h * 0.55, y + h, 0.0, t, mat, 'fltrk')
        else:
            F.slab(a, b, y, y + h, 0.0, t, mat, 'fltrk')


def cupola(m, c, r, y, h, segs, mat, finial, far=False):
    """A small pointed dome of height h on radius r, with a finial."""
    prof = [(r, y), (r * 1.08, y + h * 0.24), (r * 0.92, y + h * 0.52), (r * 0.55, y + h * 0.78), (r * 0.12, y + h)]
    if far:
        prof = [prof[0], prof[2], prof[4]]
    turned_shape(m, c, prof, segs, mat)
    if not far:
        m.lathe([(r * 0.12, y + h), (0.0, y + h + finial)], c, 4, 'GoldTrim')


def minaret(m, base, y0, y1, r, up, dome, mat, q):
    """A square stem (its ring) from y0 to y1, an octagonal stage of radius r and height `up` on it, a small dome.
    Near: a gallery round the foot of the stage; detail: the stage's openings are real, the gallery has its parapet."""
    near, far, fine = q >= 2, q == 0, q == 3
    c = (sum(p[0] for p in base) / 4, sum(p[1] for p in base) / 4)
    m.prism(base, y0, y1, mat, top='BrickBuff')
    if far:                                         # the stage and the dome as one point
        pointed(m, outward(circle(c, r * 1.3, 4, math.pi / 4)), y1, y1 + up + dome, 'TileTurquoise')
        return
    r8 = outward(circle(c, r, 8, math.pi / 8))
    m.ledge(base, y1 - 0.4, y1 + 0.2, 0.35, 'TileCream')
    m.ledge(r8, y1 + up - 0.5, y1 + up, 0.4, 'TileCream')
    if not fine:
        m.wall(r8, y1, y1 + up, mat)
    for a, b, L, mid, o in edges(r8) if near else ():           # an opening a side
        F = Front(m, a, b)
        h = opening(L * 0.22, L * 0.78, y1 + up * 0.24, y1 + up * 0.8, True, 4)
        if fine:
            F.wall(y1, y1 + up, mat, [h])
            F.reveal(h, 0.0, 0.3, 'TileCream', 'GlassDark')
        else:
            with m.shaded(0.8):
                F.sheet(outline(h), -0.02, 'GlassDark')
    if near:
        m.ledge(r8, y1 + up * 0.12, y1 + up * 0.2, 0.5, 'TileCream')
    if fine:
        g8 = offset(r8, 0.5)
        m.wall(g8, y1 + up * 0.2, y1 + up * 0.2 + 0.7, 'TileTurquoise')
        m.ledge(g8, y1 + up * 0.2 + 0.7, y1 + up * 0.2 + 0.8, 0.05, 'TileCream')
    cupola(m, c, r * 0.98, y1 + up, dome, 12 if fine else 8 if near else 6, 'TileTurquoise', 1.2)


# ---------------------------------------------------------------- 3. the mail-order warehouse
# From words (Wikipedia): built in 1926 as a mail-order house, about 2.1 million square feet, one of the largest brick
# buildings in the south, now shops, flats and offices. From photographs (Commons): nine floors of red brick piers and
# wide steel windows, pale stone caps where the piers end, a square tower in the middle of the avenue's front that goes
# up five floors more to a white arcaded storey under a shallow pale green roof, stair towers that stand above the
# parapets, a long wing to the south beside a court, timber water tanks on the roof. Map: only the tower's roof is in
# map/city.json; the outline below is the building's in the same data's extract (ten levels, the tower's eaves at 70 m).
# The detail pass. Near: the street floor's piers and lintels in coursed brick (the brick tile's own pier and spandrel,
# bricks()), a riser and a transom in every shop bay, hung steel canopies along the avenue, the tower's doorway, a
# pilaster between the white storey's arches, two water tanks. Detail: sashes, doors and steps in the shop bays, a
# loading dock on the east street, stone sills and brick spandrels with depth on the floor over the street,
# frames, keystones, a balustrade and eaves brackets on the white storey, the tanks' hoops and legs, the bare steel
# frame of the roof sign (no letters).
MILL_RING = [(2194.3, -1306.9), (2230.1, -1304.4), (2233.9, -1358.4), (2308.3, -1353.1), (2299.5, -1230.6), (2360.6, -1226.3),
             (2361.4, -1237.9), (2370.8, -1237.2), (2377.4, -1329.0), (2367.4, -1329.8), (2371.8, -1391.5), (2318.5, -1395.3),
             (2301.6, -1396.6), (2201.2, -1403.8)]


def bricks(F, s0, s1, y0, y1, d0, d1, sides='flr', band=False, k=1.0):
    """A box of the warehouse's brick, as Front.slab, laid on the brick tile: a pier (to 1 m across a face) on the
    tile's pier with its courses at their true heights, or with `band` a level strip (to 1 m high) on its spandrel."""
    m, tu, tv = F.m, 12.0, 8.4

    def uv(a, y, w, h):                             # a metres across the face (w wide), y up it (h high)
        if band:
            return (a / tu, (0.945 * tv / 2 + (y - y0) * min(1.0, 1.0 / max(h, 1e-6))) / tv)
        return ((a - w / 2) * min(1.0, 1.0 / max(w, 1e-6)) / tu, y / tv)
    for c in sides:
        if c in 'flrk':
            (sa, da), (sb, db), sh = {'f': ((s0, d0), (s1, d0), 1.0), 'l': ((s0, d1), (s0, d0), 0.85),
                                      'r': ((s1, d0), (s1, d1), 0.85), 'k': ((s1, d1), (s0, d1), 0.7)}[c]
            w, a0 = math.hypot(sb - sa, db - da), sa if c == 'f' and band else 0.0
            with m.shaded(k * sh):
                m.face([F.P(sa, da, y0), F.P(sb, db, y0), F.P(sb, db, y1), F.P(sa, da, y1)], 'BrickPier',
                       [uv(a0, y0, w, y1 - y0), uv(a0 + w, y0, w, y1 - y0), uv(a0 + w, y1, w, y1 - y0), uv(a0, y1, w, y1 - y0)])
        else:
            y, pts = (y1, ((s0, d0), (s1, d0), (s1, d1), (s0, d1))) if c == 't' else (y0, ((s0, d1), (s1, d1), (s1, d0), (s0, d0)))
            with m.shaded(k * (1.0 if c == 't' else SOFFIT)):
                m.face([F.P(s, d, y) for s, d in pts], 'BrickPier', [(s / tu, (0.945 * tv / 2 + min(d - d0, 1.0)) / tv) for s, d in pts])


def mill_foot(m, F, y1, y2, depth, cell, q, kind=None, skirt=True):
    """The street floor of one front of the warehouse: glass `depth` behind brick piers that stand under the piers of
    the floors above (MILL of a bay wide), a brick lintel from y1 to y2. kind(k) says what stands in bay k: 'shop',
    'door', 'dock' (a loading dock: a shutter over a platform), None (plain glass over a riser)."""
    n, fine = max(1, round(F.L / cell)), q == 3
    cell = F.L / n
    w = MILL * cell
    with m.shaded(RECESS):
        F.sheet([(0.0, DEEP), (F.L, DEEP), (F.L, y1), (0.0, y1)], depth, 'GlassDark')
    ss = [min(max(k * cell - w / 2, 0.0), F.L - w) for k in range(n + 1)]
    for s in ss:
        bricks(F, s, s + w, DEEP, y1, 0.0, depth)
        if fine:                                    # a stone base block, a soldier course under the lintel
            F.slab(s - 0.05, s + w + 0.05, DEEP, 0.5, -0.06, 0.0, 'StoneTrim', 'ft')
    lo = y1
    while lo < y2 - 1e-6:                           # the lintel, in strips the spandrel of the tile can carry
        hi = min(y2, lo + 1.0)
        bricks(F, 0.0, F.L, lo, hi, 0.0, depth, 'fb' if lo == y1 else 'f', band=True)
        lo = hi
    for k in range(n):
        a, b, what = ss[k] + w, ss[k + 1], kind(k) if kind else None
        if what == 'dock':
            F.slab(a, b, DEEP, 1.1, -1.6 if fine else depth - 0.2, depth, 'Concrete2', 'fltr')
            F.slab(a + 0.2, b - 0.2, 1.1, y1 - 0.5, depth - 0.12, depth, 'ScreenSteel', 'f')
            if fine:
                F.slab(a, b, 0.75, 0.95, -1.72, -1.6, 'PaintBlack', 'flr')
        else:
            shop(F, a, b, 0.55, y1, depth, q, door=what == 'door', sash='SteelSash', riser='SteelSash')
    return ss, w


def tank(m, c, r, y0, h, q):
    """A timber water tank on a steel stand: staves under a low cone; in the detail its hoops and the stand's legs."""
    fine, segs = q == 3, 14 if q == 3 else 8 if q == 2 else 6
    yb = y0 + 2.4
    for i, j in ((-1, -1), (1, -1), (1, 1), (-1, 1)) if q >= 2 else ():
        p = (c[0] + i * r * 0.6, c[1] + j * r * 0.6)
        m.beam((p[0], y0, p[1]), (p[0], yb, p[1]), 0.22, 'SteelSash')
    if q >= 2:
        m.cap(outward(circle(c, r, segs)), yb, 'TankWood', up=False)
    m.lathe([(r, yb if q >= 2 else y0), (r, yb + h)], c, segs, 'TankWood', smooth=q >= 2, close_top=False)
    m.lathe([(r * 1.06, yb + h), (0.0, yb + h + r * 0.55)], c, segs, 'SteelSash', smooth=False)
    for f in (0.12, 0.38, 0.64, 0.9) if fine else ():
        y = yb + h * f
        m.lathe([(r + 0.03, y), (r + 0.03, y + 0.1)], c, segs, 'SteelSash', close_top=False)
    if fine:
        rod(m, (c[0] + r + 0.1, yb - 2.2, c[1]), (c[0] + r + 0.1, yb + h, c[1]), 0.07, 'SteelSash')
        rod(m, (c[0] + r + 0.1, yb - 2.2, c[1] + 0.45), (c[0] + r + 0.1, yb + h, c[1] + 0.45), 0.07, 'SteelSash')


def warehouse(lod):
    O = ORIGINS['warehouse']
    q = LV[lod]
    near, far, fine = q >= 2, q == 0, q == 3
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
        m.wall(ring, DEEP, 0.0, R, mats=[None if i in street | behind else R for i in range(len(E))])
        bays(m, ring, 0.0, FOOT, M, R, 6.1, 0.35, skip=street | behind, **kw)
        bays(m, ring, FOOT, WALL, M, R, 6.1, 0.35, skip=behind, **kw)
        m.ledge(ring, FOOT - 0.25, FOOT + 0.25, 0.2, 'StoneTrim', skip=behind)
        for i in sorted(street):
            F, north = Front(m, E[i][0], E[i][1]), E[i][4][1] < -0.7
            long = F.L > 30
            kind = (lambda k: 'door' if k % 3 == 1 else 'shop') if north else (lambda k: 'dock' if long and 3 <= k % 8 <= 5 else 'shop')
            ss, w = mill_foot(m, F, FOOT - 0.7, FOOT - 0.25, 0.8, 6.1, q, kind)
            n = len(ss) - 1
            for k in range(n):
                a, b = ss[k] + w, ss[k + 1]
                if north and long and k % 3 == 1:   # a hung canopy over every door on the avenue
                    hung(F, a - 0.5, b + 0.5, FOOT - 0.9, 1.9, 'SteelSash', 0.2, 1.7 if fine else 0)
                elif not north and long and k % 8 == 4 and k + 2 <= n:
                    hung(F, ss[k - 1] + w - 0.3, ss[k + 2] + 0.3, FOOT - 0.3, 2.6, 'SteelSash', 0.22, 2.2 if fine else 0)
                elif fine and north and k % 3 != 1:
                    fascia(F, a, b, FOOT - 1.45, FOOT - 0.7, ('PaintBlack', 'BoardIvory', 'CanvasGreen')[k % 3])
                if fine:                            # the floor over the street: a stone sill, the spandrel proud of the glass
                    bricks(F, a, b, FOOT + 0.25, FL + 0.945, 0.17, 0.35, 'f', band=True)
                    F.slab(a - 0.04, b + 0.04, FL + 0.945, FL + 1.1, 0.08, 0.35, 'StoneTrim', 'ftb')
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
    # stair and lift towers above the parapet, the water tanks, the bare frame of the roof sign
    T = turned(math.atan2(12.3, 170.6))
    for x, z, hx, hz, h in ((-88.0, 6.0, 4.6, 4.0, 45.6), (-38.0, 6.0, 4.6, 4.0, 46.4), (38.0, 7.0, 4.6, 5.0, 45.6), (54.0, 58.0, 5.2, 4.4, 46.4),
                            (30.0, 140.0, 6.0, 4.4, 45.4), (-92.0, 74.0, 4.4, 5.0, 44.6), (-60.0, 26.0, 8.0, 4.0, 42.6), (28.0, 90.0, 5.0, 11.0, 42.4)):
        b = outward([T(x + i * hx, z + j * hz) for i, j in ((-1, -1), (1, -1), (1, 1), (-1, 1))])
        m.prism(b, ROOF, h, R, top='Roof')
        if near:
            m.ledge(b, h - 0.4, h, 0.15, 'StoneTrim')
    for x, z, r, h in ((-66.0, 12.0, 2.6, 4.6), (58.0, 16.0, 2.3, 4.0)) if not far else ():
        tank(m, T(x, z), r, ROOF, h, q)
    if fine:
        a, b = T(-30.0, -7.6), T(-74.0, -7.6)
        for f in range(12):
            p = (a[0] + (b[0] - a[0]) * f / 11, a[1] + (b[1] - a[1]) * f / 11)
            rod(m, (p[0], ROOF, p[1]), (p[0], ROOF + 6.4, p[1]), 0.14, 'SteelSash')
            p2 = T(-30.0 - 44.0 * f / 11, -4.0)
            rod(m, (p2[0], ROOF, p2[1]), (p[0], ROOF + 4.6, p[1]), 0.1, 'SteelSash')
        for y in (ROOF + 2.0, ROOF + 4.2, ROOF + 6.4):
            rod(m, (a[0], y, a[1]), (b[0], y, b[1]), 0.12, 'SteelSash')
    # the tower: brick to 63.8 m, the white arcade, the shallow roof
    ARC, WH = 15.2 * FL, 'GlazedWhite'
    if near:
        for a, b, L, mid, o in edges(tower):
            F = Front(m, a, b)
            front = o[1] < -0.7
            ss, w = mill_foot(m, F, 2 * FL - 1.6, 2 * FL, 1.0, 5.8, q, (lambda k: 'door') if front else None)
            if front:                               # the doorway: steps that run into the ground, a canopy, a blank board over it
                c = F.L / 2
                steps(F, c - 1.6, c + 1.6, 0.12, 0.55, 2)
                hung(F, c - 2.6, c + 2.6, 3.9, 2.4, 'SteelSash', 0.24, 2.0 if fine else 0)
                if fine:
                    fascia(F, ss[1] + w, ss[2], 4.6, 5.7, 'PaintBlack')
        m.pier_wall(tower, 2 * FL, ARC, M, 5.8, 0.35, **kw)
        m.ledge(tower, ARC - 0.5, ARC + 0.4, 0.45, 'StoneTrim')
        for a, b, L, mid, o in edges(tower):
            F = Front(m, a, b)
            holes = [opening(L * (k + 0.5) / 5 - 1.1, L * (k + 0.5) / 5 + 1.1, ARC + 1.0, EAVES - 1.2, True, 8 if fine else 6) for k in range(5)]
            F.wall(ARC, EAVES, WH, holes)
            for k, h in enumerate(holes):
                c = L * (k + 0.5) / 5
                if fine:
                    F.frame(h, 0.24, 0.1, WH)
                    F.slab(c - 0.2, c + 0.2, EAVES - 1.5, EAVES - 0.8, -0.2, 0.0, WH, 'flrtb')
                    F.slab(c - 1.2, c + 1.2, ARC + 1.0, ARC + 1.75, 0.3, 0.42, WH, 'ft')
                    F.bars(h, 0.6, 'SteelSash', [c], [ARC + 2.6, EAVES - 2.4], 0.08, 0.1)
                F.reveal(h, -0.1 if fine else 0.0, 0.6, WH, 'GlassDark')
            for k in range(6):                      # a pilaster between the arches and at the corners
                s = min(max(L * k / 5, 0.3), L - 0.3)
                F.slab(s - 0.3, s + 0.3, ARC + 0.4, EAVES - 0.5, -0.16, 0.0, WH, 'flr')
                if fine:
                    F.slab(s - 0.36, s + 0.36, EAVES - 0.5, EAVES, -0.5, 0.0, WH, 'flrb')
            F.slab(0.0, L, EAVES - 0.5, EAVES - 0.3, -0.2, 0.0, WH, 'fb')
    else:
        m.wall(tower, DEEP, 2 * FL, R)
        m.pier_wall(tower, 2 * FL, ARC, M, 5.8, **kw)
        m.wall(tower, ARC, EAVES, WH)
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
# a pair of raking legs on each side that meet at the axle, gondolas hung outside the rims, a low deck on the ground
# with a boarding platform under the wheel, ticket booths and railings. Map: one record, the rectangle under the wheel,
# 50 m long, from 5 to 61 m; it gives the direction it faces.
# The detail pass. Near: a post from the inner ring to each tie of the rims, the boarding platform on legs with a ramp
# from each end of the deck, the booths with a window band under an oversailing roof, steps up to the deck, feet under
# the legs, the hub's light. Detail: the rims laced to the inner ring on both sides, every gondola with corner posts, a
# head band and the arms it hangs by, rails round the deck, the platform and along the ramps, a blank
# board on each booth.
def wheel(lod):
    q = LV[lod]
    near, far, fine = q >= 2, q == 0, q == 3
    p = local(records('SkyView Atlanta')[0]['p'], ORIGINS['wheel'])
    k = max(range(4), key=lambda i: math.dist(p[i], p[(i + 1) % 4]))
    a, b = p[k], p[(k + 1) % 4]
    L = math.dist(a, b)
    u = ((b[0] - a[0]) / L, (b[1] - a[1]) / L)
    n = (-u[1], u[0])
    W, N, R, HANG, Y, TOP = 'WheelWhite', 42, 25.3, 26.6, 33.3, 61.0
    at = lambda s, d, y: (u[0] * s + n[0] * d, y, u[1] * s + n[1] * d)
    on = lambda r, t, d: at(r * math.cos(t), d, Y + r * math.sin(t))
    ang = lambda k, c: 2 * math.pi * k / c + math.pi / N
    m = Mesh()
    sq = lambda s, d, hs, hd: outward([at(s + i * hs, d + j * hd, 0)[::2] for i, j in ((-1, -1), (1, -1), (1, 1), (-1, 1))])
    # the deck, on a base that runs into the ground; the boarding platform under the wheel; the booths
    m.prism(sq(0.0, 0.0, 14.0, 6.4), DEEP, 1.0, 'Concrete2', top='SteelGrey')
    PLAT = 5.0
    if not far:
        m.prism(sq(0.0, 0.0, 4.6, 1.5), PLAT - 0.3, PLAT, 'SteelGrey', bottom=True)
        for s in (-1, 1):
            for d in (-1, 1):
                m.beam(at(s * 4.2, d * 1.2, 1.0), at(s * 4.2, d * 1.2, PLAT - 0.3), 0.3, W)
            lo, hi = [at(s * 11.6, d, 1.0) for d in (-0.9, 0.9)], [at(s * 4.6, d, PLAT) for d in (-0.9, 0.9)]
            up_poly(m, [lo[0], lo[1], hi[1], hi[0]], 'SteelGrey')
            if near:
                down_poly(m, [(x, y - 0.02, z) for x, y, z in (lo[0], lo[1], hi[1], hi[0])], 'SteelGrey')
                for d in (-0.9, 0.9):
                    m.beam(at(s * 11.6, d, 0.88), at(s * 4.6, d, PLAT - 0.12), 0.1, W, d=0.3)
            if fine:
                for d in (-0.9, 0.9):
                    railing(m, [at(s * 11.6, d, 1.0), at(s * 4.6, d, PLAT), at(s * 0.9, d, PLAT)], 1.05, W, every=1.7)
        for s, d, hs, hd, top in ((-6.8, 4.7, 2.2, 1.3, 3.8), (7.2, 4.7, 1.8, 1.3, 3.6)):       # the booths
            box = sq(s, d, hs, hd)
            if near:
                m.wall(box, 1.0, 2.0, W)
                with m.shaded(RECESS):
                    m.wall(offset(box, -0.04), 2.0, top - 0.5, 'GlassDark')
                m.wall(box, top - 0.5, top - 0.15, 'PaintBlack' if fine else W)
                m.prism(offset(box, 0.35), top - 0.15, top, 'SteelGrey', bottom=True)
                for x, z in box if fine else ():
                    rod(m, (x, 2.0, z), (x, top - 0.5, z), 0.12, W, 4)
            else:
                m.prism(box, 1.0, top, W)
        if near:                                    # steps up to the deck on its long side, feet under the legs
            for k in range(5):
                m.prism(sq(0.0, -6.4 - 0.3 * (k + 0.5), 2.2 + 0.1 * k, 0.15), DEEP, 1.0 - 0.18 * (k + 1), 'Concrete2')
            for s in (-1, 1):
                for d in (-1, 1):
                    m.prism(sq(s * 12.6, d * 5.4, 0.9, 0.9), 1.0, 1.5, 'Concrete2')
        if fine:
            c = [at(i * 13.9, j * 6.3, 1.0) for i, j in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
            gap = [at(-2.4, -6.3, 1.0), at(2.4, -6.3, 1.0)]
            railing(m, [gap[1], c[1], c[2], c[3], c[0], gap[0]], 1.05, W, every=2.3)
            railing(m, [at(-4.6, -1.5, PLAT), at(4.6, -1.5, PLAT)], 1.05, W)
            railing(m, [at(-4.6, 1.5, PLAT), at(4.6, 1.5, PLAT)], 1.05, W)
    # the legs: a raking pair on each side of the wheel, tied half way up
    for d in (-1, 1):
        top = at(0.0, d * 2.3, Y)
        for s in (-1, 1):
            m.beam(at(s * 12.6, d * 5.4, 0.9), top, 1.0 if not far else 1.4, W)
        if not far:
            g = lambda s, f: tuple(p + (q_ - p) * f for p, q_ in zip(at(s * 12.6, d * 5.4, 0.9), top))
            for f in (0.34, 0.66):
                m.beam(g(-1, f), g(1, f), 0.5, W)
            if near:
                rod(m, g(-1, 0.0), g(1, 0.34), 0.28, W)
                rod(m, g(1, 0.0), g(-1, 0.34), 0.28, W)
            if fine:
                rod(m, g(-1, 0.34), g(1, 0.66), 0.24, W)
                rod(m, g(1, 0.34), g(-1, 0.66), 0.24, W)
    # the axle and hub (a turned shape about a level axis), a light on each end of it
    seg = 16 if fine else 12 if near else 6
    for (r0, d0), (r1, d1) in zip(((0.0, -3.0), (0.9, -3.0), (0.9, -1.7), (2.0, -1.5), (2.0, 1.5), (0.9, 1.7), (0.9, 3.0)),
                                  ((0.9, -3.0), (0.9, -1.7), (2.0, -1.5), (2.0, 1.5), (0.9, 1.7), (0.9, 3.0), (0.0, 3.0))):
        for k in range(seg):
            t0, t1 = 2 * math.pi * k / seg, 2 * math.pi * (k + 1) / seg
            f = [on(r0, t0, d0), on(r0, t1, d0), on(r1, t1, d1), on(r1, t0, d1)]
            f = f[1:] if r0 == 0 else f[:3] if r1 == 0 else f
            m.face(f, 'GlowWhite' if near and 0 in (r0, r1) else W, [(0.0, 0.0)] * len(f), True)
    # rims, ties, spokes, and the lacing between the rims and the inner ring
    c = N if near else 28 if not far else 20
    w = 0.34 if near else 0.5 if not far else 0.9
    for k in range(c):
        t0, t1 = ang(k, c), ang(k + 1, c)
        for d in ((-1.15, 1.15) if not far else (0.0,)):
            rod(m, on(R, t0, d), on(R, t1, d), w, W)
        if near:
            rod(m, on(R - 2.2, t0, 0.0), on(R - 2.2, t1, 0.0), 0.26, W)
            rod(m, on(R, t0, -1.15), on(R, t0, 1.15), 0.24, W)
        if fine:
            for d in (-1.15, 1.15):
                rod(m, on(R - 2.2, t0, 0.0), on(R, t0, d), 0.16, W)
                rod(m, on(R - 2.2, t0, 0.0), on(R, t1, d), 0.14, W)
        elif near:
            rod(m, on(R - 2.2, t0, 0.0), on(R, t0, 0.0), 0.2, W)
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
            pts = [(p[0], y + 0.75, p[1]) for p in box]
            up = (at(s, 0.0, 0)[0], y + 1.1, at(s, 0.0, 0)[2])
            for i in range(4):
                up_poly(m, [pts[i], pts[(i + 1) % 4], up], W)
        else:
            m.cap(box, y + 0.75, W)
            m.cap(box, y - 0.45, W, up=False)
        if fine:
            m.wall(offset(box, 0.03), y + 0.58, y + 0.75, W)
            for x, z in offset(box, 0.02):
                rod(m, (x, y - 0.45, z), (x, y + 0.6, z), 0.09, W)
            for d in (-1.18, 1.18):                 # the arm from the rim to the gondola's side
                rod(m, on(R, t, d * 0.975), at(s, d * 1.02, y + 0.2), 0.12, W)
    if not near:                                    # the highest gondola's roof, for the height
        pointed(m, outward(rect(*at(0.0, 0.0, 0)[::2], 0.7, 0.7)), Y + R, TOP, W)
    return m


# ---------------------------------------------------------------- 5. the pair in the north
# From words (Wikipedia): two office towers of 34 floors by the ring road, finished in 1988 and 1991, known for the white
# lattices on their heads, one squared and one of round arches. From photographs (Commons): white bands and strips of
# blue glass, a square body cut back at the corners, two set-backs near the top, then a round open ring of white posts
# and on it the cage; a low parking deck between the two. Map: neither is in map/city.json; the outlines in the same
# data's extract are squares of 50 m set at 45 degrees to the compass, 116.7 m apart, 168.6 m (west, squared) and
# 173.7 m (east, round) high. The map draws the suburbs closer together than they are (tools/atlanta-metro/routes.py
# project): the towers stand where that puts the middle of the pair, at their own size and spacing, moved to clear the
# parkway round them.
# The detail pass. Every level: the walls on a tile of their own (materials.bands: a matte precast spandrel a floor
# over a ribbon of dark glass), a whole number of bays an edge; the whites at an albedo of two thirds. Near: a dark
# plinth under every pier of the foot, an entrance in the middle of each wide face (a white portal frame, doors, a
# landing), braces in the cage, the low garage between the two (the west tower's file: three decks behind white
# spandrels, a stair tower). Detail: the first four floors' bands stand proud of their glass, sashes in the foot's
# glass, the ring laced between its posts, more ribs and hoops in the round cage, rails and lamp posts on the garage.
GARAGE = (58.0, 1.5, 13.0, 22.0, 10.7)            # the garage in the west tower's frame: centre x, z, half sizes, height


def banded(m, ring, y0, y1, mat, floor, pitch, proud=0.0):
    """Walls in level bands on the bands tile: a floor a row, a whole number of bays an edge. proud > 0 (the detail's
    lowest floors): each floor's spandrel stands that far in front of its glass, with a top and a soffit."""
    for a, b, L, mid, o in edges(ring):
        F, n = Front(m, a, b), max(1, round(L / pitch))
        fit = (0.0, 0.0, L / n, floor)
        if not proud:
            F.sheet([(0.0, y0), (L, y0), (L, y1), (0.0, y1)], 0.0, mat, fit)
            continue
        y = y0
        while y < y1 - 1e-6:
            ys = y + BANDS * floor
            F.sheet([(0.0, y), (L, y), (L, ys), (0.0, ys)], 0.0, mat, fit)
            with m.shaded(0.86):
                F.sheet([(0.0, ys), (L, ys), (L, y + floor), (0.0, y + floor)], proud, mat, fit)
            F.poly([(0.0, 0.0, ys), (L, 0.0, ys), (L, proud, ys), (0.0, proud, ys)], 'BandTrim')
            F.poly([(0.0, proud, y), (L, proud, y), (L, 0.0, y), (0.0, 0.0, y)], 'BandTrim', SOFFIT)
            y += floor


def garage(m, q):
    """The low parking deck between the pair, in the west tower's frame: far and mid a block on the bands tile (a
    spandrel and a dark strip a deck), as near; detail: three decks behind white spandrels on columns, the dark of
    the decks behind, a stair tower, rails on the top deck, lamp posts."""
    x, z, hx, hz, H = GARAGE
    FLG, ring = 3.2, outward(rect(x, z, hx, hz))
    if q < 3:
        if q:
            m.wall(ring, DEEP, 0.0, 'BandTrim')
            m.wall(ring, 3 * FLG, H, 'BandTrim')
        for a, b, L, mid, o in edges(ring):
            y0, y1 = (0.0, 3 * FLG) if q else (DEEP, H)
            Front(m, a, b).sheet([(0.0, y0), (L, y0), (L, y1), (0.0, y1)], 0.0, 'BandWhite', (0.0, 0.0, L / max(1, round(L / 6.5)), FLG))
        m.cap(ring, H, 'Roof')
        return
    fine = q == 3
    m.wall(ring, DEEP, 0.9, 'BandTrim')
    with m.shaded(0.75):
        m.wall(offset(ring, -0.7), 0.9, 3 * FLG, 'DeckDark')
    for k in (1, 2, 3):                             # each deck's spandrel, its top and its soffit
        m.ledge(offset(ring, -0.7), k * FLG - 0.25, k * FLG + 1.1, 0.7, 'BandTrim')
    m.cap(offset(ring, -0.7), H - 1.1, 'Roof')
    for a, b, L, mid, o in edges(ring):
        F, n = Front(m, a, b), max(1, round(L / 6.5))
        for k in range(n + 1):
            s = min(max(L * k / n, 0.3), L - 0.3)
            F.slab(s - 0.3, s + 0.3, 0.9, 3 * FLG, -0.04, 0.5, 'BandTrim', 'flr')
        if fine:
            for k in (1, 2):
                rod(m, F.P(0.3, 0.1, k * FLG + 1.5), F.P(L - 0.3, 0.1, k * FLG + 1.5), 0.06, 'SteelGrey')
    st = outward(rect(x - hx + 2.6, z - hz - 1.2, 2.6, 2.4))            # the stair tower, a strip of glass up its face
    m.prism(st, DEEP, H + 2.6, 'BandTrim', top='Roof')
    F = Front(m, *edge_at(st, (x - hx + 2.6, z - hz - 3.6)))
    F.slab(F.L / 2 - 0.7, F.L / 2 + 0.7, 0.3, H + 1.6, -0.03, 0.0, 'GlassDark', 'f')
    if fine:
        top = offset(ring, -0.35)
        railing(m, [(p[0], H, p[1]) for p in top + top[:1]], 0.5, 'SteelGrey', every=4.0)
        for i in (-1, 1):
            for j in (-1, 0, 1):
                c = (x + i * hx * 0.45, z + j * hz * 0.6)
                rod(m, (c[0], H - 1.1, c[1]), (c[0], H + 4.2, c[1]), 0.14, 'SteelGrey')
                rod(m, (c[0] - 0.7, H + 4.2, c[1]), (c[0] + 0.7, H + 4.2, c[1]), 0.12, 'SteelGrey')


def twin_of_the_north(lod, squared):
    q = LV[lod]
    near, far, fine = q >= 2, q == 0, q == 3
    B, W, FL = 'BandWhite', 'CageWhite', 3.9
    HEIGHT = 168.6 if squared else 173.7
    turn = turned(math.pi / 4)
    spin = lambda ring: outward([turn(*p) for p in ring])
    body = spin(octagon(25.0, 4.0) if far else cross(25.0, 17.0, 2.2, 3.4))
    second, third = spin(octagon(20.4, 5.2)), spin(octagon(17.4, 5.6))
    FOOT, A, S2, S3, RING = 2 * FL, 29 * FL, 33 * FL, 36 * FL, 36 * FL + 10.6
    m = Mesh()
    m.grade = GROUND
    if near:
        m.arcade(body, DEEP, FOOT - 1.2, FOOT, 'PrecastFoot', 'GlassDark', 5.6, 1.4, 1.4, min_len=4.5)
        m.ledge(body, FOOT - 0.3, FOOT + 0.25, 0.3, 'BandTrim')
        for i, F, ss in piers_of(m, body, 5.6, 1.4, 4.5):
            for s in ss:
                F.slab(s - 0.08, s + 1.48, DEEP, 0.7, -0.1, 0.0, 'Granite', 'fltr' if fine else 'ft')
            mid = len(ss) // 2 if F.L > 30 else None
            for k in range(len(ss) - 1):
                a, b = ss[k] + 1.4, ss[k + 1]
                if mid is not None and k in (mid - 1, mid):
                    F.slab(a, b, 3.0, 3.14, 1.3, 1.4, 'SteelGrey', 'ftb')
                    leaves(F, q, (a + b) / 2, 1, 0.25, 1.36, 2.0, 2.5)
                elif fine:
                    shop(F, a, b, 0.45, FOOT - 1.2, 1.4, q, sash='SteelGrey', riser='Granite', n=2)
                    F.slab(a, b, 3.0, 3.1, 1.32, 1.4, 'SteelGrey', 'ftb')
            if mid is not None:                     # the entrance: a white portal frame over a landing
                a, b = ss[mid - 1] + 1.4, ss[mid + 1]
                F.slab(a - 0.3, b + 0.3, DEEP, 0.25, -1.2, 1.4, 'Granite', 'fltr')
                F.slab(a - 0.7, b + 0.7, DEEP, 0.1, -1.6, -1.2, 'Granite', 'fltr')
                for s in (a - 0.25, b + 0.25):
                    F.slab(s - 0.25, s + 0.25, 0.25, 4.6, -3.2, -2.7, W, 'flrk')
                F.slab(a - 0.6, b + 0.6, 4.6, 5.1, -3.3, 0.0, W, 'flrtb')
                F.slab(a + 0.1, b - 0.1, 4.52, 4.6, -3.0, -0.2, 'GlowWhite', 'b')
    else:
        m.wall(body, DEEP, FOOT, 'GlassDark', fit=True)
    LOW = FOOT + 4 * FL
    for ring, y0, y1 in ((body, FOOT, A), (second, A, S2), (third, S2, S3)):
        if fine and y0 == FOOT:
            banded(m, ring, y0, LOW, B, FL, 3.0, 0.28)
            y0 = LOW
        banded(m, ring, y0, y1, B, FL, 3.0)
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
            p = (12.95 * math.cos(t), 12.95 * math.sin(t))
            m.beam((p[0], S3, p[1]), (p[0], RING - 1.0, p[1]), 0.8, W)
            if fine:                                # the ring's lacing: a cross between each pair of posts, above the middle hoop
                t1 = 2 * math.pi * (k + 1) / n
                p1 = (12.95 * math.cos(t1), 12.95 * math.sin(t1))
                rod(m, (p[0], S3 + 5.8, p[1]), (p1[0], RING - 1.5, p1[1]), 0.2, W)
                rod(m, (p1[0], S3 + 5.8, p1[1]), (p[0], RING - 1.5, p[1]), 0.2, W)
    # the cage
    if squared:
        steps_ = ((9.2, RING, RING + 6.6), (5.6, RING + 6.6, RING + 11.8))
        for h, y0, y1 in steps_:
            c = [turn(i * h, j * h) for i, j in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
            for i in range(4):
                p, p1 = c[i], c[(i + 1) % 4]
                w = 0.95 if not far else 1.4
                m.beam((p[0], y0 - 0.2, p[1]), (p[0], y1, p[1]), w, W, ends=not far)
                m.beam((p[0], y1 - 0.45, p[1]), (p1[0], y1 - 0.45, p1[1]), w, W, ends=not far)
                if not far:
                    m.beam((p[0], (y0 + y1) / 2, p[1]), (p1[0], (y0 + y1) / 2, p1[1]), 0.6, W)
                    for f in ((1 / 3, 2 / 3) if near else (0.5,)):
                        g = (p[0] + (p1[0] - p[0]) * f, p[1] + (p1[1] - p[1]) * f)
                        m.beam((g[0], y0 - 0.2, g[1]), (g[0], y1, g[1]), 0.6, W)
                if near:                            # a brace across each half of the face
                    ym = (y0 + y1) / 2
                    rod(m, (p[0], y0, p[1]), (p1[0], ym, p1[1]), 0.3, W)
                    rod(m, (p1[0], ym, p1[1]), (p[0], y1 - 0.45, p[1]), 0.3, W)
                if fine:
                    rod(m, (p1[0], y0, p1[1]), (p[0], (y0 + y1) / 2, p[1]), 0.3, W)
                    rod(m, (p[0], (y0 + y1) / 2, p[1]), (p1[0], y1 - 0.45, p1[1]), 0.3, W)
        y = RING + 11.8
        c = [turn(i * 5.6, j * 5.6) for i, j in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
        for p in c:                                 # the four raking bars that carry the mast
            m.beam((p[0], y - 0.4, p[1]), (0.0, y + 3.0, 0.0), 0.7, W)
    else:
        r, segs = 10.2, 16 if fine else 12 if near else 8 if not far else 5
        ribs = 8 if fine else 4 if not far else 2
        for k in range(ribs):
            t = math.pi * k / ribs + math.pi / 8
            d = (math.cos(t), math.sin(t))
            pts = [(d[0] * r * math.cos(math.pi * i / segs), RING - 0.2 + 14.0 * math.sin(math.pi * i / segs), d[1] * r * math.cos(math.pi * i / segs)) for i in range(segs + 1)]
            for p, p1 in zip(pts, pts[1:]):
                m.beam(p, p1, (0.9 if k % 2 == 0 or not fine else 0.5) if not far else 1.4, W, ref=(-d[1], 0.0, d[0]))
        if not far:
            for f in (0.42, 0.8) if not fine else (0.22, 0.42, 0.62, 0.8, 0.93):     # level hoops through the arches
                ry = RING - 0.2 + 14.0 * f
                rr = r * math.sqrt(1 - f * f)
                m.lathe([(rr - 0.3, ry), (rr + 0.3, ry), (rr + 0.3, ry + 0.6), (rr - 0.3, ry + 0.6)], (0, 0), 16 if near else 8, W, close_top=False)
        y = RING + 11.2
    m.lathe([(0.8, y + 1.4), (0.8, y + 3.2), (0.3, y + 4.0), (0.12, HEIGHT - 0.6), (0.0, HEIGHT)] if not far else [(0.8, y + 1.4), (0.0, HEIGHT)], (0, 0), 6, W)
    if squared:
        garage(m, q)
    return m


# ---------------------------------------------------------------- 6. the wedge
# From words (Wikipedia): finished in 1897, eleven floors, the city's oldest standing tall building, a wedge between two
# streets that meet, five years older than its namesake in New York. From photographs (Commons): pale stone and glazed
# brick; a tall ground storey and a mezzanine with shop windows under a first cornice; seven floors with flat windows
# near the point and five shallow bay windows side by side in the middle of each long side; a bold cornice; two more
# floors, the bays going on through them; a second cornice and a parapet; a rounded point. Map: one record of 44 m; the
# public figure for the roof is about 50 m.
# The detail pass. Near: at the point an arched doorway on steps between two windows, with mezzanine windows over them,
# in place of blank stone; a plinth under every pier, the mezzanine's spandrel across every shop bay, a riser and a
# transom in each, a few awnings. Detail: sashes and doors in the shop bays, the two floors over the first cornice with
# real windows (reveals, a sill and a head each), brackets under both great cornices, a lantern each side of the door.
def wedge(lod):
    q = LV[lod]
    near, far, fine = q >= 2, q == 0, q == 3
    W, S, A, FL = 'WedgeStone', 'WedgeTrim', 'WedgeAshlar', 4.1
    FOOT, BELT, CORN, TOP = 2 * FL + 0.9, 9 * FL + 0.9, 11 * FL + 0.9, 50.0
    ring = outward(local(records('FlatironCity')[0]['p'], ORIGINS['wedge']))
    m = Mesh()
    m.grade = (0.0, 0.78, 45.0, 1.0)
    # the point rounded, the far corner as the map has it
    i = min((i for i, e in enumerate(edges(ring)) if e[2] > 3.5), key=lambda i: edges(ring)[i][3][1])
    a, b, L, mid, o = edges(ring)[i]
    bulge = lambda k: [(a[0] + (b[0] - a[0]) * t / k + o[0] * 1.3 * math.sin(math.pi * t / k), a[1] + (b[1] - a[1]) * t / k + o[1] * 1.3 * math.sin(math.pi * t / k)) for t in range(1, k)]
    round_ = outward(simplify(ring, 1.0) if far else ring[:i + 1] + bulge(5 if near else 3) + ring[i + 1:])
    E = edges(round_)
    if near:
        foot = outward(ring[:i + 1] + bulge(3) + ring[i + 1:])      # the street storey: the point in three faces
        point = {i, i + 1, i + 2}
        m.arcade(foot, DEEP, FOOT - 1.4, FOOT, A, 'GlassDark', 4.2, 1.0, 0.7, min_len=6.0, skip=point)
        wedge_foot(m, foot, point, FOOT, q)
    else:
        m.wall(round_, DEEP, FOOT, A if far else 'GlassDark', fit=True)
    if fine:                                        # the two floors over the first cornice: real windows
        for a_, b_, L_, mid_, o_ in E:
            n, F = max(1, round(L_ / 2.5)), Front(m, a_, b_)
            F.tu = {W: 2 * L_ / n}
            real = [(k, j) for k in range(n) for j in (2, 3) if L_ >= 2.2 and not (L_ > 30 and abs((k + 0.5) * L_ / n - L_ / 2) < 9.6)]
            holes = [opening((k + 0.19) * L_ / n, (k + 0.81) * L_ / n, (j + 0.33) * FL, (j + 0.93) * FL) for k, j in real]
            F.wall(FOOT, 4 * FL, W, holes)
            for h in holes:
                F.reveal(h, 0.0, 0.3, S, k=0.75)
                with m.shaded(0.85):
                    F.sheet(outline(h), 0.3, W)
                s0, s1, y0, y1 = h[0][0][0], h[0][-1][0], h[0][0][1], h[1][0][1]
                F.slab(s0 - 0.14, s1 + 0.14, y0 - 0.2, y0, -0.12, 0.0, S, 'fltrb')
                F.slab(s0 - 0.1, s1 + 0.1, y1, y1 + 0.3, -0.08, 0.0, S, 'flrb')
        m.wall(round_, 4 * FL, CORN, W, fit=True)
    else:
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
        for a_, b_, L_, mid_, o_ in E:
            F = Front(m, a_, b_)
            for y, out in ((BELT - 0.3, 1.2), (CORN + 0.3, 1.1)) if fine and L_ > 6 else ():     # the cornices' brackets
                n = max(1, round(L_ / 1.6))
                for k in range(n + 1):
                    s = min(max(k * L_ / n, 0.14), L_ - 0.14)
                    F.slab(s - 0.14, s + 0.14, y - 0.62, y, -out + 0.25, -0.55, S, 'flrb')
            if L_ < 30:
                continue
            pitch = 3.7
            for j in range(5):
                s = L_ / 2 + (j - 2) * pitch
                bay = [F.at(s - 1.65, 0.0), F.at(s - 0.95, -0.85), F.at(s + 0.95, -0.85), F.at(s + 1.65, 0.0)]
                for y0, y1 in ((FOOT + 0.4, BELT - 0.9), (BELT + 0.4, CORN - 0.3)):
                    m.wall(bay, y0, y1, W, closed=False, fit=True)
                    if near and y0 < BELT:
                        m.cap(outward(bay), y0, S, up=False)
    m.box(0.0, 0.0, 3.0, 2.2, TOP - 1.4, TOP, S, top='Roof')
    return m


def wedge_foot(m, foot, point, FOOT, q):
    """The wedge's street storey: the shop bays (a plinth under each pier, the mezzanine's spandrel, a riser, a
    transom, awnings; sashes and doors in the detail) and the three faces of the point (a doorway, two windows)."""
    from atlanta import lantern
    fine, S, A = q == 3, 'WedgeTrim', 'WedgeAshlar'
    E, HEAD, MEZ = edges(foot), FOOT - 1.4, 4.1
    for i, F, ss in piers_of(m, foot, 4.2, 1.0, 6.0, point):
        for s in ss:
            F.slab(s - 0.07, s + 1.07, DEEP, 0.6, -0.09, 0.0, 'GraniteFoot', 'fltr' if fine else 'ft')
        for k in range(len(ss) - 1):
            a, b = ss[k] + 1.0, ss[k + 1]
            F.slab(a, b, MEZ - 0.45, MEZ + 0.35, 0.3, 0.7, S, 'ftb')
            shop(F, a, b, 0.6, MEZ - 0.45, 0.7, q, door=k % 3 == 1, n=2)
            if fine:
                for s in (a + (b - a) / 3, a + 2 * (b - a) / 3):
                    F.slab(s - 0.04, s + 0.04, MEZ + 0.35, HEAD, 0.6, 0.7, 'BronzeDark', 'flr')
            if (i + k) % 4 == 1:
                awning(F, a - 0.05, b + 0.05, MEZ - 0.5, 1.2, 0.75, ('CanvasGreen', 'CanvasSand')[k % 2])
    for j in sorted(point):
        a, b = E[j][0], E[j][1]
        F = Front(m, a, b)
        c, door = F.L / 2, j == sorted(point)[1]
        hw = min(0.75, c - 0.3) if door else min(0.55, c - 0.3)
        low = opening(c - hw, c + hw, 0.3, 3.25, True, 6) if door else opening(c - hw, c + hw, 1.1, 3.3)
        up = opening(c - hw, c + hw, MEZ + 0.55, HEAD - 0.1)
        F.wall(DEEP, FOOT, A, [low, up])
        F.reveal(up, 0.0, 0.3, S, 'GlassDark')
        F.slab(0.0, F.L, MEZ - 0.1, MEZ + 0.2, -0.1, 0.0, S, 'ftb')
        F.slab(0.0, F.L, DEEP, 0.6, -0.09, 0.0, 'GraniteFoot', 'ft')
        if door:
            F.frame(low, 0.28, 0.12, S)
            F.reveal(low, -0.12, 0.5, S, 'BronzeDark', sill=False)
            F.poly([(c - hw, 0.0, 0.3), (c + hw, 0.0, 0.3), (c + hw, 0.5, 0.3), (c - hw, 0.5, 0.3)], S, 0.8)
            steps(F, c - hw - 0.15, c + hw + 0.15, 0.3, -0.12, 2, 'GraniteFoot')
            F.slab(c - 0.03, c + 0.03, 0.3, 2.5, 0.44, 0.5, 'Brass', 'f')
            F.slab(c - hw, c + hw, 2.5, 2.58, 0.42, 0.5, 'Brass', 'ftb')
            if fine:
                for sg in (-1, 1):
                    lantern(F, 3, c + sg * (hw + 0.55), 2.3, 0.0)
        else:
            F.reveal(low, 0.0, 0.3, S, 'GlassDark')
            F.slab(c - hw - 0.12, c + hw + 0.12, 0.95, 1.1, -0.1, 0.0, S, 'fltrb')


# ---------------------------------------------------------------- 7. the museum
# From words (Wikipedia): a building of white enamelled steel panels finished in 1983 whose galleries wrap round a
# four-storey atrium, a quarter of a cylinder, with a long ramp up to it from the avenue; three more pavilions of white
# aluminium panels in 2005 with a thousand light scoops on the roofs. From photographs (Commons): square panels with
# thin joints; the curved front glazed between white posts below and a blank white drum set back above; to its left a hall
# with a round-shouldered top on grey stone walls; to its right a tall thin slab, a small round-ended room on posts with a
# ribbon window, and a cube on two grey floors of square windows; a white gateway over the ramp. Map: the parts' own
# records; the quarter circle is fitted to the main record's outline.
# The detail pass. Every level: the walls on a tile of their own (materials.enamel: matte white panels a metre square
# with open joints, a tone a panel) at an albedo of two thirds, not the stadium's metal. Near: a shadow gap where the
# panels meet the stone base, which stands proud; the atrium's glass in a grid of white bars; on the back
# walls a dock shutter, service doors, a louvre band and ribbon windows; frames round the cube's windows. Detail: a
# finer atrium (more posts, every transom), copings, a rail on its terrace and three along the ramp, real light scoops on
# the two pavilions' roofs, a canopy over the dock.
def museum(lod):
    O = ORIGINS['museum']
    q = LV[lod]
    near, far, fine = q >= 2, q == 0, q == 3
    W, G, T = 'EnamelWhite', 'GraniteFoot', 'EnamelTrim'
    P = lambda x, z: (x - O[0], z - O[1])
    m = Mesh()
    m.grade = (0.0, 0.88, 14.0, 1.0)
    TOP, GAL, SILL = 22.6, 18.6, 1.3

    def clad(ring, base, top, mats=None):
        """Stone to `base` standing 8 cm proud, a shadow gap, then the white panels to `top` under a coping."""
        if not near:
            m.wall(ring, DEEP, base, G)
            m.wall(ring, base, top, W, mats=mats)
            return
        m.ledge(ring, DEEP, base, 0.08, G, under=False)
        with m.shaded(0.6):
            m.wall(offset(ring, -0.05), base, base + 0.1, 'ShadowGap')
        m.wall(ring, base + 0.1, top, W, mats=mats)
        if fine:
            m.ledge(ring, top - 0.12, top, 0.05, T, under=False)

    # the galleries round the quarter cylinder: glass on the curve below, a white drum set back above
    C, R = P(436.1, -3283.0), 30.9
    arc = lambda r, n: [(C[0] + r * math.cos(math.radians(48 - 53 * k / n)), C[1] + r * math.sin(math.radians(48 - 53 * k / n))) for k in range(n + 1)]
    n = 16 if fine else 8 if near else 6 if not far else 3
    west = [P(*p) for p in ((467.7, -3295.0), (457.7, -3312.9), (434.0, -3299.7), (435.8, -3296.5), (431.2, -3294.0), (429.5, -3297.1),
                            (417.3, -3290.3), (424.0, -3278.0), (427.5, -3279.9), (428.2, -3278.5), (419.0, -3273.5), (421.5, -3269.2),
                            (427.1, -3272.4), (439.2, -3249.8))]
    if far:
        west = [west[i] for i in (0, 1, 2, 6, 10, 13)]
    curve = arc(R, n)
    lower = outward(curve + west)
    on = lambda e: abs(math.dist(e[3], C) - R) < 0.8 and e[2] < 14
    mats = ['GlassClear' if on(e) else W for e in edges(lower)]
    clad(lower, SILL, 10.8, mats)
    m.cap(lower, 10.8, 'Roof')
    upper = outward(arc(R - 3.2, n) + west)
    m.wall(upper, 10.8, GAL, W)
    if fine:
        m.ledge(upper, GAL - 0.12, GAL, 0.05, T, under=False)
    m.cap(upper, GAL, 'Roof')
    if not far:
        hoops = ((1.3, 1.6), (5.3, 6.1), (10.0, 11.6)) if fine else ((5.3, 6.1), (10.0, 11.6))
        for e in edges(lower):
            if not on(e):
                continue
            F = Front(m, e[0], e[1])
            for y0, y1 in hoops:                    # the floors' edges across the glass, and the parapet over it
                F.slab(-0.02, e[2] + 0.02, y0, y1, -0.35, 0.0, T, 'ftb')
            if near:                                # the grid of the glazing: a bar on each joint, transoms between the floors
                F.slab(-0.05, 0.05, 1.6, 10.0, -0.1, 0.0, T, 'flr')
                for y in (2.85, 4.1, 7.4, 8.7) if fine else (3.45, 8.05):
                    F.slab(0.05, e[2] - 0.05, y - 0.04, y + 0.04, -0.07, 0.0, T, 'ftb' if fine else 'f')
        for p in curve[::2] if near else curve[::3]:             # the white posts
            d = math.dist(p, C)
            u = ((p[0] - C[0]) / d, (p[1] - C[1]) / d)
            p2 = (C[0] + u[0] * (R + 0.5), C[1] + u[1] * (R + 0.5))
            m.beam((p2[0], DEEP, p2[1]), (p2[0], 13.4, p2[1]), 0.7, T, ref=(u[0], 0.0, u[1]), ends=True)
            if near:                                # the fin that ties it back to the drum
                g = (C[0] + u[0] * (R - 3.2), C[1] + u[1] * (R - 3.2))
                m.beam((p2[0], 13.0, p2[1]), (g[0], 13.0, g[1]), 0.45, T, d=0.8)
        if fine:
            railing(m, [(p[0], 11.6, p[1]) for p in arc(R - 0.5, n)], 0.9, T, every=2.0)
    # the cube on its grey floors
    e = [P(*p) for p in ((467.7, -3295.0), (457.7, -3312.9), (434.0, -3299.7), (444.0, -3281.8))]
    cube = outward([(p[0] + (p[0] - sum(v[0] for v in e) / 4) * 0.012, p[1] + (p[1] - sum(v[1] for v in e) / 4) * 0.012) for p in e])
    clad(cube, 7.2, 19.6)
    m.cap(cube, 19.6, 'Roof')
    if not far:
        for a, b, L, mid, o in edges(cube)[:]:
            if math.dist(mid, P(462.7, -3304.0)) < 3 or math.dist(mid, P(445.8, -3306.3)) < 3:
                F, k = Front(m, a, b), max(1, round(L / 4.4))
                for y in (0.9, 4.2):
                    for i in range(k):
                        s = L * (i + 0.5) / k
                        if near:
                            F.slab(s - 1.27, s + 1.27, y - 0.12, y + 2.22, -0.2, 0.0, T, 'fltrb')
                        with m.shaded(0.75):
                            F.sheet([(s - 1.15, y), (s + 1.15, y), (s + 1.15, y + 2.1), (s - 1.15, y + 2.1)], -0.21 if near else -0.03, 'GlassDark')
    # the tall slab, and the round-ended room on posts
    slab = outward([P(*p) for p in ((467.4, -3294.6), (471.4, -3295.8), (473.6, -3283.0), (469.4, -3286.2))])
    m.prism(slab, DEEP, TOP, W, top='Roof')
    room = outward([P(*p) for p in ((471.6, -3281.5), (474.5, -3280.3), (477.4, -3281.4), (479.4, -3283.4), (480.4, -3286.3), (479.9, -3289.4),
                                    (478.0, -3291.9), (475.2, -3293.4), (471.6, -3294.4))])
    if far:
        m.prism(room, DEEP, 11.0, W, top='Roof')
    else:
        with m.shaded(0.55):
            m.wall(offset(room, -1.2), DEEP, 1.8, 'GlassDark')
        m.wall(room, 1.8, 4.2, W)
        m.cap(room, 1.8, W, up=False)
        with m.shaded(RECESS):
            m.wall(offset(room, -0.15) if near else room, 4.2, 6.2, 'GlassDark')
        m.wall(room, 6.2, 11.0, W)
        m.cap(room, 11.0, 'Roof')
        if near:
            with m.shaded(SOFFIT):
                m.ledge(offset(room, -0.15), 6.19, 6.2, 0.15, T, over=False)
            m.ledge(offset(room, -0.15), 4.2, 4.21, 0.15, T, under=False)
            rc = (sum(p[0] for p in room) / len(room), sum(p[1] for p in room) / len(room))
            for x, z in room[1:-1:2]:               # the posts it stands on
                x, z = rc[0] + (x - rc[0]) * 0.86, rc[1] + (z - rc[1]) * 0.86
                m.beam((x, DEEP, z), (x, 1.8, z), 0.4, T)
    # the hall: grey walls, white above, its shoulders rounded
    hall = outward(simplify(local(records('Hill Auditorium')[0]['p'], O), 2.6))
    clad(hall, 4.6, 10.2)
    if far:
        m.wall(hall, 10.2, 13.0, W)
        m.cap(hall, 13.0, 'Roof')
    else:
        steps_ = [(0.0, 10.2)] + [(3.4 * (1 - math.cos(math.radians(t))), 10.2 + 3.6 * math.sin(math.radians(t))) for t in ((22.5, 45, 67.5, 90) if fine else (30, 60, 90) if near else (45, 90))]
        for (d0, y0), (d1, y1) in zip(steps_, steps_[1:]):
            loft(m, offset(hall, -d0), y0, offset(hall, -d1), y1, W)
        m.cap(offset(hall, -3.4), 13.8, 'Roof')
    # the pavilions of 2005, and what links them
    for name, h in (('Wieland Pavilion', 18.4), ('Anne Cox Chambers Wing', 17.2)):
        r = outward(simplify(local(records(name)[0]['p'], O), 3.5 if far else 1.0))
        if far:
            m.wall(r, DEEP, DEEP + 0.1, G)
            m.wall(r, DEEP + 0.1, h, W)
        else:
            clad(r, 0.6, h)
        m.cap(r, h, 'ScoopRoof')
        if near:
            back_wall(m, r, h, q)
        if fine:
            scoops(m, r, h)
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
        for p, p1 in ((l0, l1), (r0, r1)):
            f = [(p[0], DEEP, p[1]), (p1[0], DEEP, p1[1]), (p1[0], SILL, p1[1]), (p[0], 0.05, p[1])]
            m.poly(f if (p == r0) == (v[0] * (p1[1] - p[1]) - v[1] * (p1[0] - p[0]) < 0) else f[::-1], G)
            if fine:
                railing(m, [(p[0], 0.05, p[1]), (p1[0], SILL, p1[1])], 1.0, T, 0.08, (1.0, 0.66, 0.33), 1.5)
            elif near:
                m.beam((p[0], 1.0, p[1]), (p1[0], SILL + 1.0, p1[1]), 0.1, T)
                m.beam((p[0], 0.55, p[1]), (p1[0], SILL + 0.55, p1[1]), 0.07, T)
                for k in range(9):
                    f = k / 8
                    c = (p[0] + (p1[0] - p[0]) * f, p[1] + (p1[1] - p[1]) * f)
                    rod(m, (c[0], SILL * f, c[1]), (c[0], SILL * f + 1.0, c[1]), 0.1, T)
        s = L * 0.52
        for d in (-2.6, 2.6):
            p = at(s, d)
            m.beam((p[0], DEEP, p[1]), (p[0], 7.4, p[1]), 0.8, W, ref=(u[0], 0.0, u[1]))
        beam = outward([at(s - 0.7, -3.0), at(s + 0.7, -3.0), at(s + 0.7, 3.0), at(s - 0.7, 3.0)])
        m.prism(beam, 5.4, 7.6, W, bottom=True)
    return m


def back_wall(m, ring, h, q):
    """What a pavilion's long walls away from the avenue carry in place of plain panels: a dock shutter on a
    platform, service doors, a louvre band under the coping, ribbon windows."""
    fine, T = q == 3, 'EnamelTrim'
    k = 0
    for a, b, L, mid, o in edges(ring):
        if L < 17 or o[0] > -0.4:
            continue
        F = Front(m, a, b)
        F.slab(L * 0.1, L * 0.9, h - 2.5, h - 1.3, -0.05, 0.0, 'LouverRib', 'f')
        F.slab(L * 0.1 - 0.08, L * 0.9 + 0.08, h - 2.62, h - 2.5, -0.1, 0.0, T, 'ftb')
        with m.shaded(RECESS):
            F.slab(L * 0.42, L * 0.94, 6.3, 7.9, -0.06, 0.0, 'GlassDark', 'f')
        F.slab(L * 0.42 - 0.1, L * 0.94 + 0.1, 6.16, 6.3, -0.12, 0.0, T, 'ftb')
        if k % 2 == 0:                              # the dock
            F.slab(L * 0.12, L * 0.12 + 4.6, DEEP, 1.1, -1.4 if fine else -0.3, 0.0, 'Concrete2', 'fltr')
            F.slab(L * 0.12 + 0.3, L * 0.12 + 4.3, 1.1, 5.0, -0.06, 0.0, 'ScreenSteel', 'fltr')
            if fine:
                hung(F, L * 0.12 - 0.3, L * 0.12 + 4.9, 5.3, 2.2, T, 0.2, 1.6)
        for s in (L * 0.34, L * 0.38 + 1.4) if k % 2 == 0 else (L * 0.2,):
            F.slab(s, s + 1.1, 0.1, 2.5, -0.05, 0.0, 'SteelGrey', 'fltr')
            F.slab(s - 0.2, s + 1.3, DEEP, 0.1, -0.7, 0.0, 'Concrete2', 'fltr')
            if fine:
                F.slab(s + 0.9, s + 0.98, 1.05, 1.25, -0.11, -0.05, 'PaintBlack', 'flrtb')
                F.slab(s - 0.1, s + 1.2, 2.6, 2.7, -0.6, 0.0, T, 'flrtb')
        k += 1


def scoops(m, ring, y, pitch=4.0, most=200):
    """Light scoops on a pavilion's roof: rows of small hoods, each a sloped back over an upright glazed face that
    looks north, on a grid along the roof's longest edge (the ScoopRoof tile paints them for the other levels)."""
    a, b, L, mid, o = max(edges(ring), key=lambda e: e[2])
    u, v = ((b[0] - a[0]) / L, (b[1] - a[1]) / L), (-o[0], -o[1])
    at = lambda s, t: (a[0] + u[0] * s + v[0] * t, a[1] + u[1] * s + v[1] * t)
    top, flat, made = lambda p: (p[0], y + 1.15, p[1]), lambda p: (p[0], y, p[1]), 0
    for i in range(int(L / pitch) + 1):
        for j in range(60):
            c = at(pitch * (i + 0.5), pitch * (j + 0.5))
            n0, n1, s1, s0 = [(c[0] + u[0] * du + v[0] * dw, c[1] + u[1] * du + v[1] * dw) for du, dw in ((-1.2, -1.0), (1.2, -1.0), (1.2, 1.0), (-1.2, 1.0))]
            if made >= most or not all(inside(p, ring) for p in (n0, n1, s1, s0)):
                continue
            made += 1
            if n0[1] + n1[1] > s0[1] + s1[1]:       # n: the side nearer the north (the glazed face), s: the foot of the slope
                n0, n1, s1, s0 = s0, s1, n1, n0
            up_poly(m, [top(n0), top(n1), flat(s1), flat(s0)], 'EnamelTrim')
            with m.shaded(RECESS):
                facing(m, [flat(n0), flat(n1), top(n1), top(n0)], (n0[0] + n1[0] - s0[0] - s1[0], n0[1] + n1[1] - s0[1] - s1[1]), 'GlassDark')
            for p, p2 in ((n0, s0), (n1, s1)):
                with m.shaded(0.85):
                    facing(m, [flat(p), flat(p2), top(p)], (p[0] + p2[0] - 2 * c[0], p[1] + p2[1] - 2 * c[1]), 'EnamelTrim')


# ---------------------------------------------------------------- the tables atlanta.py merges
KING, QUEEN = (1760.0, -9720.0), (1876.0, -9717.0)  # north of Hammond Drive, clear of the interchange's ramps


def _garage_ring():
    x, z, hx, hz, h = GARAGE
    return [(KING[0] + x + i * hx, KING[1] + z + j * hz) for i, j in ((-1, -1), (1, -1), (1, 1), (-1, 1))]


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
    'tower-copper': dict(replaces='One Atlantic Center', height=250.0, kind='tower', build=tower_copper, skirt=DEEP, detail=9000,
                         origin_is='centre of the footprint\'s bounding box'),
    'theatre': dict(replaces='Fox Theatre', height=36.0, kind='large', build=theatre, skirt=DEEP, detail=16000,
                    origin_is='centre of the bounding box of its parts'),
    'warehouse': dict(replaces='Ponce City Market', height=77.0, kind='large', build=warehouse, skirt=DEEP, detail=14000,
                      site=dict(ring=MILL_RING, solid=[dict(p=MILL_RING, h=39.4), dict(p=records('Ponce City Market')[0]['p'], h=70.0)]),
                      origin_is='centre of the tower on the avenue'),
    'wheel': dict(replaces='SkyView Atlanta', height=61.0, kind='tower', build=wheel, skirt=DEEP, detail=9000,
                  site=dict(ring=None, solid=None), origin_is='under the hub'),
    'tower-squares': dict(replaces=[], height=168.6, kind='tower', build=lambda lod: twin_of_the_north(lod, True), skirt=DEEP, detail=6500,
                          site=dict(ring=diamond(KING, 50.0), solid=[dict(p=diamond(KING, 35.3), h=168.6), dict(p=_garage_ring(), h=GARAGE[4])]),
                          origin_is='the middle of the tower, placed by the map\'s compression of the suburbs'),
    'tower-arches': dict(replaces=[], height=173.7, kind='tower', build=lambda lod: twin_of_the_north(lod, False), skirt=DEEP, detail=6500,
                         site=dict(ring=diamond(QUEEN, 50.0), solid=[dict(p=diamond(QUEEN, 35.3), h=173.7)]),
                         origin_is='the middle of the tower, placed by the map\'s compression of the suburbs'),
    'wedge': dict(replaces='FlatironCity', height=50.0, kind='tower', build=wedge, skirt=DEEP, detail=7000,
                  origin_is='centre of the footprint\'s bounding box'),
    'museum': dict(replaces=['High Museum of Art', 'Hill Auditorium', 'Wieland Pavilion', 'Anne Cox Chambers Wing'], height=22.6,
                   kind='large', build=museum, skirt=DEEP, detail=7000, origin_is='between the building of 1983 and the pavilions of 2005'),
}
PICTURES = {'theatre': (0.25, -0.97), 'warehouse': (-0.35, 0.94), 'wheel': (-0.85, 0.53), 'wedge': (0.95, -0.1), 'museum': (0.95, 0.25)}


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
