"""Six Chicago landmarks, each built from code at three levels from its baked footprints in
samples/public/chicago/map/city.json (models.use('chicago'); the shared helpers and the frame: models.py). The
names are neutral; the map names they replace are data (LANDMARKS replaces), as the game matches records by name.

Chosen by what a driver sees from the Loop's streets, the river bridges and the lake shore:
  tower-antennas      the skyline's anchor from every approach: nine square tubes bundled three by three that stop at
                      four heights, black, with louvred plant bands, and two white masts on the top
  tower-setback-spire the tall one at the river: glass that steps back three times to a slim shaft and a spire, seen
                      down the river from every bridge and from the lake
  tower-round-twins   the pair of round towers on the river's north bank: scalloped balconies over a spiral garage,
                      the shape no other city has, beside the Clark, Dearborn and State bridges
  tower-deco-pyramid  the stone tower with a steep pyramid roof and a figure on top that closes the street canyon south
                      of the river (seen straight ahead for a kilometre of one street)
  tower-clock         the white tower with a clock on each face at the river's main bridge, and the block north of it
                      that two bridges join to it: from the street, the postcard view
  tower-diamond       the tower whose top is cut by one steep plane into a diamond with a cleft, seen up the avenue
                      from the river and across the park

Every model stays inside the map outlines the game claims for it (its colliders): walls stand on them, and only
fins, cornices and canopies above head height reach up to 1.2 m past them. A level keeps the outline of the level
above it; what the nearer level adds is depth in the wall (fins, piers, railings, relief) and small parts.

Heights (public figures where they are known; the map's are OpenStreetMap's):
  tower-antennas      442 m roof, 108 floors; tubes stop at 50, 66, 90 and 108 floors (the map's 200, 260, 355, 442 m);
                      two masts to 527 m; louvred bands where the belt trusses are (floors 29-31, 64-65, 88-89,
                      104-106); glass boxes stand out of the west face under the top band; at the foot the lower
                      buildings the map has round it, a plaza wall and the entrance hall under a glass vault
  tower-setback-spire 423 m to the spire's tip, 98 floors; setbacks at the map's 60, 120 and 200 m (the heights of
                      neighbours' cornices), each under a 5 m plant screen; the shaft to 345 m, a crown screen to
                      357 m, then the spire in five lengths; two floors of glass over a terrace on the river side
  tower-round-twins   179 m to the top of the plant, 65 floors: 17 turns of open garage ramp (to 55 m), a dark
                      recessed floor, 40 floors of flats in 16 rounded balconies with railings, the roof at 167.5 m
  tower-deco-pyramid  184 m to the top of the figure; wings that step at 35, 51 and 62 m, the flanks at 79 m, the
                      shaft to 128 m, an eight-sided tier to the roof at 141 m, a pyramid of standing-seam metal to
                      174.6 m and a 9.4 m figure on it (the map has the shaft at 172.4 m: its roof parts are folded
                      into it); a clock over the tall windows of the street front
  tower-clock         133.5 m to the finial; the main block 67 m and the north block 90 m (the map's); the tower in
                      stages: a shaft to a balustrade at 95 m, the clock stage (dials 5.5 m across, tick marks and
                      hands only), a round colonnade, a ribbed dome and a lantern
  tower-diamond       177.4 m along the cut north-west corner, 41 floors; the top plane falls 73 m (the map's roof
                      height) from there to the south-east tip, a cleft down its middle
"""
import math

import chicago_sites
from mesh import Mesh, area, cells, circle, min_rect, outward, rect, simplify, tile, RECESS, SOFFIT, SKIRT
from materials import PIER
from models import GROUND, bbox_centre, edges, inside, local, records, turned

NAMES = {
    'tower-antennas': 'Willis Tower',
    'tower-setback-spire': 'Trump International Hotel & Tower Chicago',
    'tower-round-twins': ['Marina City 1', 'Marina City 2'],
    'tower-deco-pyramid': 'Chicago Board of Trade Building',
    'tower-clock': ['Wrigley Building', 'Wrigley Building North Addition'],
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


def fitted(rings, d):
    """Outlines that shared sides before each was simplified, sharing them again (or massing draws such a side
    twice, one face before the other). Each outline after the first follows the earlier ones where it runs within
    d of them: its corners there are moved onto the earlier outline, and the earlier outline's corners beside one
    of its edges become corners of it."""
    out = []
    for ring in rings:
        for onto in out:
            moved = []
            for p in ring:
                best = p
                for a, b in zip(onto, onto[1:] + onto[:1]):
                    t = max(0.0, min(1.0, ((p[0] - a[0]) * (b[0] - a[0]) + (p[1] - a[1]) * (b[1] - a[1])) / math.dist(a, b) ** 2))
                    q = (a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t)
                    if math.dist(p, q) < (d if best is p else math.dist(p, best)):
                        best = q
                if not moved or math.dist(best, moved[-1]) > 0.05:
                    moved.append(best)
            if math.dist(moved[0], moved[-1]) < 0.05:
                moved.pop()
            ring = []
            for a, b in zip(moved, moved[1:] + moved[:1]):
                L = math.dist(a, b)
                ex, ez = (b[0] - a[0]) / L, (b[1] - a[1]) / L
                ring.append(a)
                ring += sorted((q for q in onto if abs((q[0] - a[0]) * ez - (q[1] - a[1]) * ex) < d
                                and 0.5 < (q[0] - a[0]) * ex + (q[1] - a[1]) * ez < L - 0.5),
                               key=lambda q: (q[0] - a[0]) * ex + (q[1] - a[1]) * ez)
        out.append(outward(ring))
    return out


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


def figure(m, c, y0, y1, segs, mat, plain=False):
    """A robed figure standing on c from y0 to y1 (a lathe: robe, shoulders, head). plain (the far level): the robe
    and the shoulders alone, half as wide again so it stays a pixel."""
    k = (y1 - y0) / 9.4
    prof = [(1.25, 0.0), (1.0, 2.0), (0.78, 5.0), (0.92, 6.4), (0.62, 7.3), (0.3, 7.6), (0.42, 8.0), (0.42, 8.7), (0.0, 9.4)]
    if plain:
        prof = [(1.8, 0.0), (1.2, 5.0), (1.35, 6.6), (0.0, 9.4)]
    m.lathe([(r * k, y0 + y * k) for r, y in prof], c, segs, mat)


def unit(a, b):
    """The unit vector from a to b (plan points)."""
    L = math.dist(a, b) or 1e-9
    return ((b[0] - a[0]) / L, (b[1] - a[1]) / L)


def along(a, b, s, d=0.0):
    """The plan point s metres from a towards b, d metres outside the edge a -> b of an outward ring."""
    e = unit(a, b)
    return (a[0] + e[0] * s - e[1] * d, a[1] + e[1] * s + e[0] * d)


def cross(a, b, c, d):
    """Where the line through a and b meets the line through c and d (plan points)."""
    rx, rz, sx, sz = b[0] - a[0], b[1] - a[1], d[0] - c[0], d[1] - c[1]
    k = ((c[0] - a[0]) * sz - (c[1] - a[1]) * sx) / (rx * sz - rz * sx)
    return (a[0] + rx * k, a[1] + rz * k)


def facing(a, b, n):
    """The two plan points in the order whose wall (as an edge of an outward ring) looks along n."""
    return (a, b) if -(b[1] - a[1]) * n[0] + (b[0] - a[0]) * n[1] > 0 else (b, a)


def raked_wall(m, a, b, y0, ya, yb, mat, pitch=0.0, depth=0.0, run=0.0):
    """The wall a -> b (an edge of an outward ring) from y0 to a top that runs straight from ya over a to yb over b.
    depth 0: one face, its bays counted on from `run` metres (the start of the edge this is a piece of). depth > 0,
    for a material on the piers tile: the glass set back that far and a real pier on every bay line near `pitch`,
    as Mesh.pier_wall, each cut to the top's slope."""
    L = math.dist(a, b)
    if L < 0.05 or max(ya, yb) < y0 + 0.02:
        return
    cx, (tu, tv) = cells(mat)[0], tile(mat)
    top = lambda s: ya + (yb - ya) * s / L

    def panel(s0, d0, s1, d1, u0, u1):
        p, q = along(a, b, s0, -d0), along(a, b, s1, -d1)
        pts = [(p[0], y0, p[1]), (q[0], y0, q[1]), (q[0], top(s1), q[1]), (p[0], top(s0), p[1])]
        uvs = [(u0, y0 / tv), (u1, y0 / tv), (u1, top(s1) / tv), (u0, top(s0) / tv)]
        keep = [i for i in range(4) if not (i == 2 and top(s1) < y0 + 0.02) and not (i == 3 and top(s0) < y0 + 0.02)]
        if len(keep) > 2:
            m.face([pts[i] for i in keep], mat, [uvs[i] for i in keep])
    if depth <= 0:
        bay = tu / cx
        panel(0, 0, L, 0, run / bay / cx, (run + L) / bay / cx)
        return
    bays = max(1, round(L / pitch))
    cell = L / bays
    w = PIER * cell
    with m.shaded(RECESS):
        panel(0, depth, L, depth, 0, bays / cx)
    for k in range(bays + 1):
        s0 = min(max(k * cell - w / 2, 0.0), L - w)
        u0, u1 = (k - PIER / 2) / cx, (k + PIER / 2) / cx
        us = u0 + min(depth / cell, PIER) / cx
        panel(s0, 0, s0 + w, 0, u0, u1)
        with m.shaded(0.85):
            panel(s0, depth, s0, 0, u0, us)
            panel(s0 + w, 0, s0 + w, depth, us, u0)


def foot(m, e, y0, y1, y2, stone, glass, pitch, pier, depth, full=True):
    """The foot of one wall (an edge as models.edges gives it): a pier on every bay line near `pitch` before glass
    set back by `depth`, from y0 to y1, and a lintel to y2 with its soffit (Mesh.arcade, for one edge). full=False
    (the mid level): the piers' faces alone before the glass, which keeps the foot's look and tone at the switch."""
    a, b, L = e[:3]
    P = lambda s, d, y: (lambda q: (q[0], y, q[1]))(along(a, b, s, -d))
    back = depth if full else 0.15
    with m.shaded(RECESS):
        m.wall([along(a, b, 0, -back), along(a, b, L, -back)], y0, y1, glass, fit=True, closed=False)
    n = max(1, round(L / pitch))
    for k in range(n + 1):
        s0 = min(max(k * L / n - pier / 2, 0.0), L - pier)
        m.poly([P(s0, 0, y0), P(s0 + pier, 0, y0), P(s0 + pier, 0, y1), P(s0, 0, y1)], stone)
        with m.shaded(0.85):
            if k and full:
                m.poly([P(s0, depth, y0), P(s0, 0, y0), P(s0, 0, y1), P(s0, depth, y1)], stone)
            if k < n and full:
                m.poly([P(s0 + pier, 0, y0), P(s0 + pier, depth, y0), P(s0 + pier, depth, y1), P(s0 + pier, 0, y1)], stone)
    m.wall([a, b], y1, y2, stone, closed=False)
    if full:
        with m.shaded(SOFFIT):
            m.poly([P(0, 0, y1), P(0, depth, y1), P(L, depth, y1), P(L, 0, y1)], stone)


def balustrade(m, ring, y0, y1, mat, skip=()):
    """A balustrade on the outward ring: the ribbed tile's ribs as its balusters, from the tile's foot."""
    tu, tv = tile(mat)
    for i, (a, b, L, mid, o) in enumerate(edges(ring)):
        if i not in skip:
            m.face(((a[0], y0, a[1]), (b[0], y0, b[1]), (b[0], y1, b[1]), (a[0], y1, a[1])), mat,
                   ((0, 0.02), (L / tu, 0.02), (L / tu, 0.02 + (y1 - y0) / tv), (0, 0.02 + (y1 - y0) / tv)))


def obelisk(m, ring, y0, y1, y2, mat):
    """A pedestal on the outward ring from y0 to y1 and a point on it at y2."""
    m.wall(ring, y0, y1, mat)
    c = centre_of(ring)
    for a, b in zip(ring, ring[1:] + ring[:1]):
        m.tri((a[0], y1, a[1]), (b[0], y1, b[1]), (c[0], y2, c[1]), mat)


def inset(ring, d):
    """The outward ring with every edge moved inwards by d(edge) metres (an edge as models.edges gives it); a corner
    is where the two new lines meet."""
    lines = [((a[0] - o[0] * d(e), a[1] - o[1] * d(e)), (b[0] - o[0] * d(e), b[1] - o[1] * d(e)))
             for e in edges(ring) for a, b, o in [(e[0], e[1], e[4])]]
    return [cross(*lines[i - 1], *lines[i]) for i in range(len(ring))]


def crest(m, ring, which, y, lod, mat, pitch=6.0):
    """The top of a wall of piers along the edges `which` of the outward ring: a parapet (far: on the long edges)
    and, near, every other pier carried up through it."""
    for i, (a, b, L, mid, o) in enumerate(edges(ring)):
        if i not in which or (lod == 'far' and L < 6.0):
            continue
        m.wall([a, b], y, y + (1.0 if lod == 'near' else 1.4), mat, closed=False)
        if lod == 'near' and L > 4.0:
            n = max(1, round(L / pitch))
            P = lambda s, d, yy: (lambda q: (q[0], yy, q[1]))(along(a, b, s, -d))
            for k in range(n + 1):
                s0 = min(max(k * L / n - 0.45, 0.0), L - 0.9)
                m.poly([P(s0, 0, y + 1.0), P(s0 + 0.9, 0, y + 1.0), P(s0 + 0.9, 0, y + 2.0), P(s0, 0, y + 2.0)], mat)
                with m.shaded(0.85):
                    m.poly([P(s0, 0.6, y + 1.0), P(s0, 0, y + 1.0), P(s0, 0, y + 2.0), P(s0, 0.6, y + 2.0)], mat)
                    m.poly([P(s0 + 0.9, 0, y + 1.0), P(s0 + 0.9, 0.6, y + 1.0), P(s0 + 0.9, 0.6, y + 2.0), P(s0 + 0.9, 0, y + 2.0)], mat)


def dial(m, c, y, n, r, lod, trim):
    """A clock on a wall: c the plan point on the wall under its middle, y its height, n the wall's outward normal,
    r the dial's radius. Near: a raised rim, twelve tick marks (the quarters heavier) and two hands at ten past
    ten; no numerals. Mid: the dial on a disc for the rim. Far: the dial."""
    t = (-n[1], n[0])
    F = lambda x, yy, d: (c[0] + n[0] * d + t[0] * x, y + yy, c[1] + n[1] * d + t[1] * x)
    disc = lambda q, d, k: [F(q * r * math.cos(2 * math.pi * j / k), q * r * math.sin(2 * math.pi * j / k), d) for j in range(k)]
    if lod == 'far':
        up_face(m, disc(1.1, 0.15, 8), n, 'ClockFace')
        return
    if lod == 'mid':
        up_face(m, disc(1.16, 0.1, 12), n, trim)
        up_face(m, disc(1.0, 0.2, 12), n, 'ClockFace')
        return
    up_face(m, disc(1.0, 0.12, 24), n, 'ClockFace')
    ri, ro, inn, out = disc(1.0, 0.4, 24), disc(1.16, 0.4, 24), disc(1.0, 0.12, 24), disc(1.16, 0.0, 24)
    for j in range(24):                                          # the raised rim: its face, its outer and inner side
        k = (j + 1) % 24
        up_face(m, [ri[j], ro[j], ro[k], ri[k]], n, trim)
        with m.shaded(0.85):
            m.poly([out[j], out[k], ro[k], ro[j]], trim)
        with m.shaded(0.7):
            m.poly([inn[k], inn[j], ri[j], ri[k]], trim)

    def bar(ang, r0, r1, wd, d):                                 # a mark or a hand along the angle from 12 o'clock
        dx, dy = math.sin(ang), math.cos(ang)
        q = lambda rr, sd: F((dx * rr + dy * sd) * r, (dy * rr - dx * sd) * r, d)
        up_face(m, [q(r0, -wd / 2), q(r1, -wd / 2), q(r1, wd / 2), q(r0, wd / 2)], n, 'Ink')
    for j in range(12):
        bar(2 * math.pi * j / 12, 0.71 if j % 3 == 0 else 0.78, 0.945, 0.11 if j % 3 == 0 else 0.06, 0.14)
    bar(math.radians(-55), -0.13, 0.56, 0.11, 0.17)
    bar(math.radians(60), -0.16, 0.84, 0.075, 0.2)
    up_face(m, disc(0.1, 0.22, 8), n, 'Ink')


def slab(m, ring, y0, y1, mat, top=None):
    """A thin slab over the outward ring that is seen from every side: its edge, its top and its underside."""
    m.wall(ring, y0, y1, mat)
    m.cap(ring, y1, top or mat)
    m.cap(ring, y0, mat, up=False)


# ---------------------------------------------------------------- 1. the bundled tower with two masts
BANDS = ((114.0, 126.0), (250.0, 258.0), (343.0, 351.0), (414.0, 426.0))     # the belt-truss floors, dark louvres
LEDGE = (409.2, 413.2)             # the floor whose glass boxes stand out of the west face, under the top band
TOP_ANTENNA = 527.3
COLUMN = 4.6                       # its column lines: a fin on each, three panes between two
FRAMED = 0.76                      # the lower buildings' glass without the near level's steel frames before it


def bay_wall(m, a, b, y0, y1, mat, bays):
    """The wall a -> b (an edge of an outward ring) with exactly `bays` of the material's bays along it."""
    tv, cx = tile(mat)[1], cells(mat)[0]
    m.face(((a[0], y0, a[1]), (b[0], y0, b[1]), (b[0], y1, b[1]), (a[0], y1, a[1])), mat,
           ((0, y0 / tv), (bays / cx, y0 / tv), (bays / cx, y1 / tv), (0, y1 / tv)))


def louvres(m, a, b, y0, y1, bays):
    """A band of louvres on the wall a -> b: the ribbed tile laid on its side, a blade every 0.75 m and its joint
    line on each of the `bays` column lines."""
    m.face(((a[0], y0, a[1]), (b[0], y0, b[1]), (b[0], y1, b[1]), (a[0], y1, a[1])), 'LouverRib',
           ((-y0 / 9.0, 0), (-y0 / 9.0, bays / 2), (-y1 / 9.0, bays / 2), (-y1 / 9.0, 0)))


def merged(lines):
    """Wall lines (a, b) with those that run straight on from one another joined into one."""
    lines = list(lines)
    k = 0
    while k < len(lines):
        a, b = lines[k]
        j = next((j for j, (c, d) in enumerate(lines) if j != k and math.dist(b, c) < 0.01 and abs(
            (b[0] - a[0]) * (d[1] - c[1]) - (b[1] - a[1]) * (d[0] - c[0])) < 0.01 * math.dist(a, b) * math.dist(c, d)), None)
        if j is None:
            k += 1
        else:
            lines[k] = (a, lines[j][1])
            del lines[j]
            k = 0
    return lines


def vault(m, a, b, depth, spring, top, segs, glass, rim=None):
    """A glass barrel vault over the edge a -> b of an outward ring and the `depth` metres behind it: the arched end
    wall over the edge, from `spring` at both ends to `top` in the middle, and the roof. rim: a steel arch round the
    end wall and a mullion on every fifth of it."""
    L, rise = math.dist(a, b), top - spring
    R = (L * L / 4 + rise * rise) / (2 * rise)
    at = lambda s: top - R + math.sqrt(max(0.0, R * R - (s - L / 2) ** 2))
    arc = [(L * k / segs, at(L * k / segs)) for k in range(segs + 1)]
    P = lambda s, d, y: (lambda q: (q[0], y, q[1]))(along(a, b, s, d))
    m.poly([P(0, 0, spring), P(L, 0, spring)] + [P(s, 0, y) for s, y in arc[-2:0:-1]], glass)
    tu, tv = tile(glass)
    run = 0.0
    for (s0, y0), (s1, y1) in zip(arc, arc[1:]):
        step = math.hypot(s1 - s0, y1 - y0)
        m.face([P(s0, 0, y0), P(s1, 0, y1), P(s1, -depth, y1), P(s0, -depth, y0)], glass,
               [(run / tu, 0), ((run + step) / tu, 0), ((run + step) / tu, depth / tv), (run / tu, depth / tv)])
        if rim:
            m.poly([P(s0, 0.15, y0 - 0.5), P(s1, 0.15, y1 - 0.5), P(s1, 0.15, y1), P(s0, 0.15, y0)], rim)
            m.poly([P(s0, 0.15, y0), P(s1, 0.15, y1), P(s1, 0, y1), P(s0, 0, y0)], rim)
        run += step
    if rim:
        for k in range(1, 5):
            s = L * k / 5
            m.poly([P(s - 0.15, 0.1, spring), P(s + 0.15, 0.1, spring), P(s + 0.15, 0.1, at(s) - 0.4), P(s - 0.15, 0.1, at(s) - 0.4)], rim)


def tower_antennas(lod):
    """Nine black tubes, three by three on the map's parts, that stop at four heights, and two white masts. Every
    level has the tubes, the four louvred bands, the masts and the lower buildings round the foot. Mid adds the
    lobby glass, the plant rooms on the lower roofs, the hall's vault and the masts' collars. Near: a deep fin on
    every column line from the lobby up, columns before the lobby glass on a granite kerb, the row of glass boxes
    that stand out of a recessed floor under the top band, ring platforms and dishes on the masts; at the foot
    black steel frames before the lower buildings' glass, the plaza's granite wall with a pale coping, and on the
    west side the entrance hall under a glass vault with a canopy over its doors."""
    near, far = lod == 'near', lod == 'far'
    name = 'tower-antennas'
    recs = [(b, outward(local(b['p'], ORIGINS[name]))) for b in records(NAMES[name])]
    tubes = [(r, float(b['h'])) for b, r in recs if b['h'] >= 200 and b.get('m') == 'glass']
    # the tubes on a regular grid laid along the map's parts (they stand a degree off the axes), each as tall as
    # the part over its middle
    _, u, w, (u0, u1), (w0, w1) = min_rect([p for r, _ in tubes for p in r])
    at = lambda s, t: (u[0] * s + w[0] * t, u[1] * s + w[1] * t)
    us, ws = [u0 + (u1 - u0) * k / 3 for k in range(4)], [w0 + (w1 - w0) * k / 3 for k in range(4)]
    shafts = []
    for i in range(3):
        for j in range(3):
            ring = outward([at(us[i], ws[j]), at(us[i + 1], ws[j]), at(us[i + 1], ws[j + 1]), at(us[i], ws[j + 1])])
            shafts.append((ring, max(h for r, h in tubes if inside(centre_of(ring), r))))
    roof = max(h for _, h in shafts)
    west = min((k for k, (r, h) in enumerate(shafts) if h == roof), key=lambda k: centre_of(shafts[k][0])[0])
    # the lower buildings at the foot (the two further out stay the city's); the hall stands on the west side
    low = [(outward(simplify(r, 0.3)), float(b['h']), b.get('m')) for b, r in recs
           if b['h'] < 30 and math.hypot(*centre_of(r)) < 75]
    hall = next(k for k, (r, h, _) in enumerate(low) if h == 18 and centre_of(r)[0] < -30 and abs(centre_of(r)[1]) < 10)
    LOBBY, HEAD, SPRING = 9.5, 1.4, 11.0
    m = Mesh()
    m.grade = GROUND

    def banded(a, b, y0, y1, n):
        """A wall of the tubes over n column bays: black glass, the louvred bands."""
        y = y0
        for lo, hi in BANDS:
            lo, hi = max(lo, y0), min(hi, y1)
            if hi > lo:
                if lo > y:
                    bay_wall(m, a, b, y, lo, 'GlassBlack', 3 * n)
                louvres(m, a, b, lo, hi, n)
                y = hi
        if y < y1:
            bay_wall(m, a, b, y, y1, 'GlassBlack', 3 * n)

    for ring, h in shafts:
        m.cap(ring, h, 'Roof')
    for b, r in recs:
        c = centre_of(r)
        if b.get('m') == 'metal' and not far:      # the plant rooms on the lower tubes' roofs
            m.prism(outward(simplify(r, 0.8)), max(h for rr, h in shafts if inside(c, rr)), b['h'], 'LouverRib', top='Roof')
        if b.get('r') != 'pyramidal':
            continue
        # a mast: a white base on the roof, then stacked tubes that narrow; far: the same width, square
        if far:
            m.lathe([(2.0, roof), (2.0, 471.0), (1.25, 492.0), (0.0, TOP_ANTENNA)], c, 4, 'SteelWhite', math.pi / 4, smooth=False)
            continue
        segs = 10 if near else 6
        m.box(c[0], c[1], 3.0, 3.0, roof, roof + 5.0, 'SteelWhite')
        m.lathe([(2.0, roof + 5.0), (2.0, 470.0), (1.5, 472.0), (1.5, 492.0), (1.05, 494.0), (1.05, 512.0),
                 (0.55, 514.0), (0.45, 526.0), (0.0, TOP_ANTENNA)], c, segs, 'SteelWhite', smooth=False)
        m.lathe([(1.5, 476.0), (2.3, 476.0), (2.3, 488.0), (1.5, 488.0)], c, segs, 'SteelWhite', smooth=False, close_top=False)
        if near:
            for r0, r1, y in ((2.0, 3.1, 462.0), (1.05, 2.2, 497.0), (0.5, 1.6, 515.0)):      # ring platforms
                m.lathe([(r0, y), (r1, y), (r1, y + 0.5), (r0, y + 0.5)], c, segs, 'SteelWhite', close_top=False)
            for n in ((0.0, -1.0), (0.0, 1.0)):                                          # a dish on two sides of the base
                t = (-n[1], n[0])
                disc = [(c[0] + n[0] * 3.6 + t[0] * 1.6 * math.cos(k * math.pi / 5), roof + 3.0 + 1.6 * math.sin(k * math.pi / 5),
                         c[1] + n[1] * 3.6 + t[1] * 1.6 * math.cos(k * math.pi / 5)) for k in range(10)]
                up_face(m, disc, n, 'SteelWhite')
                up_face(m, disc, (-n[0], -n[1]), 'Steel')
    if not far:                                    # thin aerials on the top roof's corners
        tops = [ring for ring, h in shafts if h == roof]
        for k, hgt in enumerate((13.0, 17.0, 11.0, 15.0)):
            ring = tops[k % len(tops)]
            c, p = centre_of(ring), ring[(k // len(tops) * 2 + k % len(tops)) % 4]
            d = 3.5 / math.dist(p, c)
            m.lathe([(0.35, roof), (0.25, roof + hgt), (0.0, roof + hgt + 0.6)],
                    (p[0] + (c[0] - p[0]) * d, p[1] + (c[1] - p[1]) * d), 4 if near else 3, 'SteelWhite', smooth=False)

    if far:
        # the tubes as the outline of those that reach each height, and the larger buildings at the foot as blocks
        y = SKIRT
        for top in sorted({h for _, h in shafts}):
            for a, b in merged((e[0], e[1]) for ring, h in shafts if h >= top for e in edges(ring) if not any(
                    hh >= top and inside((e[3][0] + e[4][0] * 0.3, e[3][1] + e[4][1] * 0.3), rr) for rr, hh in shafts)):
                banded(a, b, y, top, max(1, round(math.dist(a, b) / COLUMN)))
            y = top
        with m.shaded(FRAMED):
            for r, h, kind in low:
                if h >= 18 and abs(area(r)) > 300:
                    m.prism(outward(simplify(r, 3.0)), SKIRT, h, 'GlassDark', top='Roof')
        return m

    parts = shafts + [(r, SPRING if k == hall else h) for k, (r, h, _) in enumerate(low)]

    def face(i, e, y0, y1):
        a, b, L, mid, o = e
        n = max(1, round(L / COLUMN))
        if i >= len(shafts):                       # a lower building
            head = y1 - HEAD
            if low[i - len(shafts)][2] == 'marble':    # the plaza's wall: granite panels between piers
                if near and L > 2.0:
                    foot(m, e, y0, y1 - 0.9, y1, 'Granite', 'Granite', COLUMN, 1.0, 0.3)
                else:
                    line_wall(m, e, y0, y1, 'Granite')
            elif head < y0 + 0.5 or L < 2.0:
                line_wall(m, e, y0, y1, 'SteelBlack')
            elif near:                             # black steel frames before the glass
                foot(m, e, y0, head, y1, 'SteelBlack', 'GlassDark', COLUMN, 0.45, 0.5)
            else:
                with m.shaded(FRAMED):
                    bay_wall(m, a, b, y0, head, 'GlassDark', 2 * n)
                line_wall(m, e, head, y1, 'SteelBlack')
            return
        if y0 < LOBBY:                             # the lobby: tall glass, near behind black columns on a kerb
            if near:
                foot(m, e, y0, LOBBY - 1.5, LOBBY, 'SteelBlack', 'GlassDark', COLUMN, 0.9, 2.4)
                if y0 < 0:
                    m.wall([along(a, b, 0, -0.9), along(a, b, L, -0.9)], y0, 0.6, 'Granite', closed=False)
                    m.poly([(q[0], 0.6, q[1]) for q in (along(a, b, 0, -0.9), along(a, b, L, -0.9), along(a, b, L, -2.4),
                                                         along(a, b, 0, -2.4))], 'Granite')
            else:
                bay_wall(m, a, b, y0, LOBBY, 'GlassDark', 2 * n)
            y0 = LOBBY
        if i == west and o[0] < -0.9:              # the west face of the tallest tube: the glass boxes
            cell = L / n
            if near:
                banded(a, b, y0, LEDGE[0], n)
                holes = [(k * cell + 0.3, (k + 1) * cell - 0.3, LEDGE[0] + 0.3, LEDGE[1] - 0.3) for k in range(4)]
                m.punch(a, b, LEDGE[0], LEDGE[1], 'GlassBlack', holes, 0.8, 'GlassDark')
                for s0, s1, ya, yb in holes:
                    slab(m, outward([along(a, b, s0 + 0.2, -0.8), along(a, b, s1 - 0.2, -0.8), along(a, b, s1 - 0.2, 1.25),
                                     along(a, b, s0 + 0.2, 1.25)]), ya, yb, 'GlassSilver')
                banded(a, b, LEDGE[1], y1, n)
            else:
                banded(a, b, y0, y1, n)
                slab(m, outward([along(a, b, 0.5, 0), along(a, b, 4 * cell - 0.5, 0), along(a, b, 4 * cell - 0.5, 1.25),
                                 along(a, b, 0.5, 1.25)]), LEDGE[0] + 0.3, LEDGE[1] - 0.3, 'GlassSilver')
        else:
            banded(a, b, y0, y1, n)
        if near:
            with m.shaded(0.5):                    # black fins: in the sun the steel is paler than the glass behind it
                fins(m, e, y0, y1, COLUMN, 0.6, 0.9, 'SteelBlack', corners=True)
    massing(parts, face)
    for k, (r, h, kind) in enumerate(low):
        if k == hall:
            continue
        m.cap(r, h, 'Roof')
        if near and kind == 'marble':              # the plaza wall's coping, where the wall is seen
            m.ledge(r, h - 0.45, h, 0.2, 'GranitePaleTrim', skip=[j for j, e in enumerate(edges(r)) if cover(
                e, parts, 0.3, len(shafts) + k) >= h])
    # the entrance hall: a glass vault from its side walls' heads to its top, and a canopy over the doors
    r, h, _ = low[hall]
    a, b, L, mid, o = next(e for e in edges(r) if e[4][0] < -0.9)
    depth = max((a[0] - p[0]) * o[0] + (a[1] - p[1]) * o[1] for p in r) + 0.5
    vault(m, a, b, depth, SPRING, h, 10 if near else 5, 'GlassDark', 'SteelBlack' if near else None)
    if near:
        slab(m, [along(a, b, L / 2 - 6, 1.2), along(a, b, L / 2 + 6, 1.2), along(a, b, L / 2 + 6, -0.5),
                 along(a, b, L / 2 - 6, -0.5)], 4.5, 4.85, 'SteelBright')
    return m


# ---------------------------------------------------------------- 2. the setback tower with the spire
def tower_setback_spire(lod):
    """Pale glass in four steps and a crown. Every step ends in a band of upright steel blades (the plant floors'
    screen: all levels, it is what marks the setbacks from afar). Near and mid: steel columns before the lobby
    glass (mid: their faces), two floors of it on the river (south) side. Near: a deep stainless fin on every
    column line, a steel edge on each step, and on the river side a planter wall with a hedge under a canopy. The
    spire stands on a ribbed drum and narrows in segments with a collar at every joint."""
    near, far = lod == 'near', lod == 'far'
    parts = sorted(parts_of('tower-setback-spire', lambda b: b['h'] < 370), key=lambda p: p[1])
    if far:                                        # mid keeps every facet: a facet that turns flashes in the sun
        rings = fitted([outward(simplify(r, 2.5)) for r, h in parts[::-1]], 2.6)      # from the top down
        parts = [(r, h) for r, (_, h) in zip(rings[::-1], parts)]
    LOBBY, RIVER, SCREEN = 7.0, 12.0, 5.0
    m = Mesh()
    m.grade = GROUND

    def face(i, e, y0, y1):
        if i == len(parts) - 1:                    # the crown: all screen
            line_wall(m, e, y0, y1, 'ScreenSteel', fit=False)
            return
        if not far and y0 < LOBBY:                 # the foot: dark glass, near behind steel columns
            river = e[4][1] > 0.6 and e[2] > 6.0   # the river side: two floors of glass
            top = RIVER if river else LOBBY
            if e[2] > 3.0:
                foot(m, e, y0, top - 1.2, top, 'SteelBright', 'GlassDark', 4.5, 0.7, 1.6, near)
                if near and river:                 # a planter wall with a hedge before the glass, a canopy over the terrace
                    a, b, L = e[:3]
                    for d0, d1, ya, yb, mat in ((0.5, 0.8, y0, 1.0, 'GranitePaleTrim'), (0.8, 1.6, 1.0, 1.6, 'Field')):
                        m.wall([along(a, b, 0, -d0), along(a, b, L, -d0)], ya, yb, mat, closed=False)
                        m.poly([(q[0], yb, q[1]) for q in (along(a, b, 0, -d0), along(a, b, L, -d0), along(a, b, L, -d1),
                                                            along(a, b, 0, -d1))], mat)
                    slab(m, [along(a, b, 0, 1.2), along(a, b, L, 1.2), along(a, b, L, -1.6), along(a, b, 0, -1.6)], 4.6, 5.05, 'SteelBright')
            else:
                line_wall(m, e, y0, top, 'SteelBright')
            y0 = top
        band = max(y0, y1 - SCREEN)
        if band > y0:
            line_wall(m, e, y0, band, 'GlassSilver')
            if near and e[2] > 3.0:
                fins(m, e, y0, band, 4.5, 0.3, 0.8, 'SteelBright')
        line_wall(m, e, band, y1, 'ScreenSteel', fit=False)
    massing(parts, face)
    for i, (ring, h) in enumerate(parts):
        m.cap(ring, h, 'Roof')
        if near:                                   # a steel edge on each step, where it is a step
            m.ledge(ring, h - 0.6, h + 0.4, 0.35, 'SteelBright', over=False,
                    skip=[j for j, e in enumerate(edges(ring)) if cover(e, parts, -0.3, i) > h])
    # the spire, on the crown's middle (the map's thin part): a ribbed drum, then steel tubes that narrow in steps
    sp = [local(b['p'], ORIGINS['tower-setback-spire']) for b in records(NAMES['tower-setback-spire']) if b['h'] >= 370][0]
    c = centre_of(sp)
    crown = max(h for _, h in parts)
    segs = 10 if near else 6                       # far as mid: the faces of bright steel take the light by where they look
    m.lathe([(2.8, crown), (2.8, crown + 5.0)], c, segs, 'ScreenSteel', close_top=False, smooth=False)
    m.lathe([(2.8, crown + 5.0), (2.0, crown + 5.0), (1.85, 374.0), (1.3, 390.0), (0.8, 404.0), (0.4, 415.0), (0.0, 423.2)] if far else
            [(2.8, crown + 5.0), (2.0, crown + 5.0), (1.85, 374.0), (1.45, 374.0), (1.3, 390.0), (0.95, 390.0),
             (0.8, 404.0), (0.5, 404.0), (0.4, 415.0), (0.2, 415.0), (0.12, 421.5), (0.0, 423.2)],
            c, segs, 'SteelBright', smooth=False)
    if near:
        for r, y in ((2.5, 374.0), (1.9, 390.0), (1.35, 404.0), (0.85, 415.0)):
            m.lathe([(r - 0.6, y - 0.3), (r, y - 0.3), (r, y + 0.3), (r - 0.6, y + 0.3)], c, segs, 'SteelBright', close_top=False, smooth=False)
    return m


# ---------------------------------------------------------------- 3. the round twins
def petals(c, r_in, r_out, lobes, ts, phase):
    """The outline of `lobes` rounded balconies round c as [(x, z, angle from the first notch, lobe, t)], the angle
    rising: r_in in the notches (t = 0), r_out on the tips (t = 0.5), a point at every t of ts in every lobe."""
    out = []
    for k in range(lobes):
        for t in ts:
            a = 2 * math.pi * (k + t) / lobes
            r = r_in + (r_out - r_in) * math.sqrt(max(0.0, math.sin(math.pi * t)))
            out.append((c[0] + r * math.cos(phase + a), c[1] + r * math.sin(phase + a), a, k, t))
    return out


def deck_wall(m, pts, y0, y1, mat, first, v, smooth=False):
    """The wall round a tower's petals (petals(), or one point a lobe for a plain polygon) on the decks tile: every
    lobe takes one of the tile's four columns (`first` and the one after it, in turn), so its notches fall on the
    painted piers; v(y, angle) is the tile's height there (a floor a quarter)."""
    n = len(pts)
    for i, p in enumerate(pts):
        q = pts[(i + 1) % n]
        col = first + p[3] % 2
        ua, ub = (col + p[4]) / 4, (col + (q[4] if q[3] == p[3] else 1.0)) / 4
        aq = q[2] if i + 1 < n else 2 * math.pi
        m.face(((q[0], y0, q[1]), (p[0], y0, p[1]), (p[0], y1, p[1]), (q[0], y1, q[1])), mat,
               ((ub, v(y0, aq)), (ua, v(y0, p[2])), (ua, v(y1, p[2])), (ub, v(y1, aq))), smooth)


def tower_round_twins(lod):
    """Two round towers of sixteen balconies a floor. The lower third is the open garage, one ramp that winds up
    as a spiral: near, the slab itself (its edge and its underside) before the decks tile with the parked cars'
    backs; further off, that tile alone, laid on the slant. Then a recessed floor in shade, forty floors of flats
    (a balcony a tile column: slab edge, railing, glass), the roof and its plant."""
    near, far = lod == 'near', lod == 'far'
    O = ORIGINS['tower-round-twins']
    FOOT, GARAGE, GAP, FLATS, ROOF, TOP = 5.8, 55.0, 58.4, 167.5, 169.0, 179.2
    TURNS, N = 17, 16
    pitch = (GARAGE - FOOT) / TURNS
    segs = {'near': 32, 'mid': 16, 'far': 8}[lod]
    m = Mesh()
    m.grade = GROUND
    for nm in NAMES['tower-round-twins']:
        recs = [b for b in records(nm)]
        flats = local(next(b for b in recs if b.get('mh'))['p'], O)
        A = sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(flats, flats[1:] + flats[:1])) * 3
        c = tuple(sum((a[i] + b[i]) * (a[0] * b[1] - b[0] * a[1]) for a, b in zip(flats, flats[1:] + flats[:1])) / A
                  for i in (0, 1))                               # the middle of the balconies' outline
        ang = lambda p: math.atan2(p[1] - c[1], p[0] - c[0])
        # the phase that puts the notches on the outline's: the radius about its mean, folded to a lobe, peaks on the
        # tips (the mean must go: the map has more points round a notch, and their weight would turn the fit)
        mean = sum(math.dist(p, c) for p in flats) / len(flats)
        s = sum((math.dist(p, c) - mean) * complex(math.cos(N * ang(p)), math.sin(N * ang(p))) for p in flats)
        phase = (math.atan2(s.imag, s.real) + math.pi) / N          # a notch: half a lobe on from a tip
        # inside the map's outline (the collider): the notches at its least radius, the tips at its shortest lobe's
        lobe = lambda p: int(((ang(p) - phase) % (2 * math.pi)) / (2 * math.pi / N))
        r_in = min(math.dist(p, c) for p in flats) - 0.15
        r_out = min(max(math.dist(p, c) for p in flats if lobe(p) == k) for k in range(N)) - 0.3
        rc = min(r_in - 0.4, sum(math.dist(p, c) for p in local(next(b for b in recs if 168 < b['h'] < 170)['p'], O)) / 31)
        top = local(next(b for b in recs if b['h'] > 175)['p'], O)
        rt = sum(math.dist(p, c) for p in top) / len(top)
        ring_of = lambda pts: [(p[0], p[1]) for p in pts[::-1]]      # outward order: the angle falling
        v_flat = lambda y, a: (y - GAP) / (FLATS - GAP) * 10         # forty floors, four a tile
        v_ramp = lambda y, a: ((y - FOOT) / pitch - a / (2 * math.pi)) / 4     # a floor a turn
        if far:                                    # a polygon through the balconies' tips: the same outline from afar
            tips = [(c[0] + (r_out - 0.2) * math.cos(phase + 2 * math.pi * (k + 0.5) / N),
                     c[1] + (r_out - 0.2) * math.sin(phase + 2 * math.pi * (k + 0.5) / N), 2 * math.pi * (k + 0.5) / N, k, 0.0)
                    for k in range(N)]
            deck_wall(m, tips, SKIRT, GARAGE, 'DeckGarage', 2, v_ramp)
            with m.shaded(0.5):                    # the recessed floor and the plant's louvres: dark from afar, as mid
                m.wall(ring_of(tips), GARAGE, GAP, 'ConcreteDark')
            deck_wall(m, tips, GAP, FLATS, 'DeckFlats', 0, v_flat)
            m.cap(ring_of(tips), FLATS, 'Roof')
            m.wall(outward(circle(c, rt, 6)), FLATS, ROOF + 2.6, 'Concrete2')
            with m.shaded(0.5):
                m.wall(outward(circle(c, rt, 6)), ROOF + 2.6, TOP, 'ConcreteDark')
            m.cap(outward(circle(c, rt, 6)), TOP, 'Roof')
            continue
        P = petals(c, r_in, r_out, N, [k / 6 for k in range(6)] if near else (0.0, 1 / 3, 2 / 3), phase)
        ring = ring_of(P)
        # the garage
        if near:
            G = petals(c, r_in, r_out, N, (0.0, 1 / 3, 2 / 3), phase)
            m.wall(ring_of(G), SKIRT, FOOT, 'GlassDark', fit=True)             # the shops at the foot
            back = petals(c, r_in - 0.8, r_out - 0.8, N, (0.0, 1 / 3, 2 / 3), phase)       # the cars' backs, just inside
            with m.shaded(0.8):
                deck_wall(m, back, FOOT, GARAGE, 'DeckGarage', 2, v_ramp)
            for j in range(TURNS):                 # the ramp: its edge, and its underside from the edge to the cars
                for k in range(len(G)):
                    p, q, pb, qb = G[k], G[(k + 1) % len(G)], back[k], back[(k + 1) % len(G)]
                    ya = FOOT + pitch * (j + p[2] / (2 * math.pi))
                    yb = FOOT + pitch * (j + (q[2] if k + 1 < len(G) else 2 * math.pi) / (2 * math.pi))
                    m.poly([(q[0], yb - 0.45, q[1]), (p[0], ya - 0.45, p[1]), (p[0], ya + 0.15, p[1]), (q[0], yb + 0.15, q[1])], 'Concrete2')
                    with m.shaded(0.62):
                        m.poly([(p[0], ya - 0.45, p[1]), (q[0], yb - 0.45, q[1]), (qb[0], yb - 0.45, qb[1]), (pb[0], ya - 0.45, pb[1])], 'Concrete2')
                    m.faces[-1][4][2:] = [k * 0.45 for k in m.faces[-1][4][2:]]     # darker under the slab
            m.cap(ring, GARAGE, 'Concrete2')
        else:
            m.wall(ring, SKIRT, FOOT, 'GlassDark', fit=True)
            deck_wall(m, P, FOOT, GARAGE, 'DeckGarage', 2, v_ramp)
        # the recessed floor: a dark drum behind the columns that carry the flats
        inner = outward(circle(c, rc - 0.8, segs))
        with m.shaded(0.6):
            m.wall(inner, GARAGE, GAP, 'ConcreteDark')
        m.cap(ring, GAP, 'Concrete2', up=False)
        if near:
            for k in range(N):
                a = phase + 2 * math.pi * k / N
                m.lathe([(0.5, GARAGE), (0.5, GAP)], (c[0] + (r_in - 1.2) * math.cos(a), c[1] + (r_in - 1.2) * math.sin(a)),
                        6, 'Concrete2', close_top=False)
        # the flats, the roof, the plant: a drum with a louvred band, near with its cornice and the cooling units
        deck_wall(m, P, GAP, FLATS, 'DeckFlats', 0, v_flat, smooth=near)
        m.cap(ring, FLATS, 'Roof')
        rr = outward(circle(c, rc, segs))
        m.wall(rr, FLATS, ROOF, 'Concrete2')
        m.cap(rr, ROOF, 'Roof')
        ps = max(8, segs // 2)
        m.lathe([(rt, ROOF), (rt, ROOF + 2.6)], c, ps, 'Concrete2', close_top=False, smooth=near)
        m.lathe([(rt, ROOF + 2.6), (rt, TOP - 2.4)], c, ps, 'LouverRib', close_top=False, smooth=near)
        m.lathe([(rt, TOP - 2.4), (rt, TOP)], c, ps, 'Concrete2', close_top=False, smooth=near)
        m.cap(outward(circle(c, rt, ps)), TOP, 'Roof')
        if near:
            m.ledge(outward(circle(c, rt, ps)), TOP - 0.7, TOP, 0.3, 'Concrete2', over=False)
        for k in range(6):
            a = phase + 2 * math.pi * (k + 0.5) / 6
            m.box(c[0] + (rc + rt) / 2 * math.cos(a), c[1] + (rc + rt) / 2 * math.sin(a), 1.3, 1.3, ROOF, ROOF + 2.4, 'Steel', top='Roof')
    return m


# ---------------------------------------------------------------- 4. the deco tower with the pyramid
def tower_deco_pyramid(lod):
    """Limestone piers in steps: two wings before the shaft that step back twice (the map has them as high as the
    flanks; here they are lower and slimmer, inside its outline), the flanks, the shaft, a
    storey with cut corners, a crown block, the seamed pyramid and the figure. Over the entrance between the wings
    the tall windows of a hall and a clock."""
    near, far = lod == 'near', lod == 'far'
    name = 'tower-deco-pyramid'
    recs = records(NAMES[name])
    R = lambda b: outward(local(b['p'], ORIGINS[name]))
    shaft = R(next(b for b in recs if 170 < b['h'] < 175))
    tier = R(next(b for b in recs if b['h'] > 180))
    base = R(next(b for b in recs if b['h'] == 79.3 and len(b['p']) > 10))
    annex = R(next(b for b in recs if b['h'] == 79.3 and len(b['p']) == 4))
    porch = R(next(b for b in recs if b['h'] < 15))
    FLANK, SHAFT, ROOF, CROWN, PEAK, TOP = 79.3, 128.0, 141.0, 150.0, 174.6, 184.0
    FOOT = 7.8
    FLAT = 0.92                                    # a wall without the near level's piers, which shade the glass
    S, T = 'LimestoneDeco', 'LimestoneTrim'
    # the base without its wings: each wing is the base north of the shaft's north face, a quad from its two tips
    # (far north of that line) back to the line; what is left is the flanks and the block behind
    n0, n1 = sorted(shaft, key=lambda p: p[1])[:2]
    off = lambda p: abs((p[0] - n0[0]) * (n1[1] - n0[1]) - (p[1] - n0[1]) * (n1[0] - n0[0])) / math.dist(n0, n1)
    N = len(base)
    wings, drop, put = [], set(), {}
    for side in (-1, 1):
        k = next(i for i in range(N) if all(base[j % N][1] < min(n0[1], n1[1]) - 5 and base[j % N][0] * side > 0 for j in (i, i + 1)))
        A, B, C, D = (base[(k + j) % N] for j in (-1, 0, 1, 2))
        wings.append((side, outward([cross(A, B, n0, n1), B, C, cross(C, D, n0, n1)])))
        gone = (k - 1, k, k + 1) if off(A) < 0.4 else (k, k + 1, k + 2)       # the tips and the root on the shaft
        drop |= {j % N for j in gone}
        put[gone[0] % N] = cross(C, D, n0, n1) if off(A) < 0.4 else cross(A, B, n0, n1)
    rest = outward([q for i, p in enumerate(base) for q in ([put[i]] if i in put else [] if i in drop else [p])])
    if far:
        rest = outward(simplify(rest, 3.0))
    parts = [(rest, FLANK), (shaft, SHAFT), (porch, 13.8)]
    for side, ring in wings:                                     # three steps: the outer side and the front set in
        step = lambda do, dn, dc: inset(ring, lambda e: dn if e[4][1] < -0.7 else 0.0 if e[4][1] > 0.7 else
                                        do if e[4][0] * side > 0 else dc)
        parts += [(ring, 35.1), (step(3.5, 2.5, 0.0), 50.7), (step(7.0, 6.0, 1.2), 62.4)]
    m = Mesh()
    m.grade = GROUND
    tops = [set() for _ in parts]

    def face(i, e, y0, y1):
        tops[i].add(edges(parts[i][0]).index(e))
        if far:
            with m.shaded(FLAT):
                line_wall(m, e, y0, y1, S)
            return
        if i == 2:                                 # the entrance between the wings: tall glass between piers
            foot(m, e, y0, 10.5, y1, T, 'GlassDark', 4.0, 1.0, 0.9, near)
            return
        if y0 < 0:                                 # the street: glass between heavy piers under a stone band
            if e[2] > 4.0:
                foot(m, e, y0, FOOT - 1.5, FOOT, T, 'GlassDark', 6.0, 1.6, 0.9, near)
            else:
                line_wall(m, e, y0, FOOT, T, fit=False)
            y0 = FOOT
        if near and e[2] > 2.5:
            m.pier_wall([e[0], e[1]], y0, y1, S, 3.0, 0.5, closed=False)
        else:
            with m.shaded(1.0 if near else FLAT):
                line_wall(m, e, y0, y1, S)
    massing(parts, face)
    for i, (ring, h) in enumerate(parts):
        m.cap(ring, h, 'Roof')
        if i != 2 and not (far and i > 2):         # far: the parapets seen over the roofs round it
            crest(m, ring, tops[i], h, lod, T)
    if near:
        m.ledge(porch, 12.8, 13.8, 0.3, T)
    # over the entrance, on the shaft's north face: the tall windows of a hall and a clock over them
    if not far:
        a, b, L, mid, o = next(e for e in edges(shaft) if e[4][1] < -0.7)
        pa, pb = along(a, b, L / 2 - 6.5, 0.6), along(a, b, L / 2 + 6.5, 0.6)
        if near:
            m.punch(pa, pb, 13.8, 47.0, T, [(1.0, 4.2, 17.0, 36.0), (4.9, 8.1, 17.0, 36.0), (8.8, 12.0, 17.0, 36.0)], 0.5, 'GlassDark')
            m.wall([along(a, b, L / 2 - 6.5), pa], 13.8, 47.0, T, closed=False)
            m.wall([pb, along(a, b, L / 2 + 6.5)], 13.8, 47.0, T, closed=False)
            m.ledge([pa, pb], 46.2, 47.0, 0.3, T, skip=(1,))
        else:
            m.wall([pa, pb], 13.8, 47.0, T, closed=False)
        m.poly([(pa[0], 47.0, pa[1]), (pb[0], 47.0, pb[1])] + [(q[0], 47.0, q[1]) for q in (along(a, b, L / 2 + 6.5), along(a, b, L / 2 - 6.5))], T)
        dial(m, along(a, b, L / 2, 0.6), 41.3, o, 2.5, lod, T)
    # the top: a storey with cut corners, a crown block, the pyramid with a seam every 1.2 m, the figure
    xs, zs = [p[0] for p in tier], [p[1] for p in tier]
    cx, cz = (max(xs) + min(xs)) / 2, (max(zs) + min(zs)) / 2
    crown = outward(rect(cx, cz, (max(xs) - min(xs)) / 2 - 5.5, (max(zs) - min(zs)) / 2 - 0.8))
    for ring, y0, y1 in ((tier, SHAFT, ROOF), (crown, ROOF, CROWN)):
        if near:
            m.pier_wall(ring, y0, y1, S, 3.0, 0.4)
            m.ledge(ring, y1 - 1.0, y1, 0.35, T, over=False)
        else:
            with m.shaded(FLAT):
                m.wall(ring, y0, y1, S, fit=True)
        m.cap(ring, y1, 'Roof')
    crest(m, tier, range(len(tier)), ROOF, lod, T)
    hx, hz = (max(xs) - min(xs)) / 2 - 5.2, (max(zs) - min(zs)) / 2 - 0.5
    lo, hi = rect(cx, cz, hx, hz), rect(cx, cz, 0.9, 0.9)
    for (a, b), (c, d) in zip(zip(lo, lo[1:] + lo[:1]), zip(hi, hi[1:] + hi[:1])):
        up_poly(m, [(a[0], CROWN, a[1]), (b[0], CROWN, b[1]), (d[0], PEAK - 0.6, d[1]), (c[0], PEAK - 0.6, c[1])], 'RoofSeam')
        if near:
            m.beam((a[0], CROWN, a[1]), (c[0], PEAK - 0.6, c[1]), 0.5, 'MetalRoof')
    m.cap(outward(lo), CROWN, 'MetalRoof', up=False)
    m.box(cx, cz, 1.1, 1.1, PEAK - 0.6, PEAK + 0.6, T)
    figure(m, (cx, cz), PEAK + 0.6, TOP, {'near': 8, 'mid': 6, 'far': 5}[lod], 'SteelBright', far)
    # the later block behind: its own hipped glass top over the base
    xs, zs = [p[0] for p in annex], [p[1] for p in annex]
    hip(m, (max(xs) + min(xs)) / 2, (max(zs) + min(zs)) / 2, (max(xs) - min(xs)) / 2 - 3.0, (max(zs) - min(zs)) / 2 - 3.0,
        FLANK, FLANK + 13.0, 'GlassDark')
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
BASE = 8.0          # the shop floors of the terracotta blocks


def terracotta_block(m, ring, top, lod, front=()):
    """A block of white glazed terracotta on the outward ring: shop fronts between piers, floors of windows with a
    pilaster on every bay line, a cornice over them, an attic and a balustrade. front: edges the tower stands on
    (no balustrade). The body ends on a floor line, at least 5 m under the top."""
    near, far = lod == 'near', lod == 'far'
    S, TR = 'Terracotta', 'TerracottaTrim'
    body = 4.0 * math.floor((top - 5.0) / 4.0)
    for i, e in enumerate(edges(ring)):
        if far:                                    # the windows, and the attic as a plain band
            line_wall(m, e, SKIRT, body, S)
            line_wall(m, e, body, top, TR, fit=False)
            continue
        if e[2] > 3.0:
            foot(m, e, SKIRT, BASE - 1.5, BASE, TR, 'GlassDark', 3.6, 1.2, 0.7, near)
            if near:
                fins(m, e, BASE, body, 3.6, 0.5, 0.3, TR, corners=True)
        else:
            line_wall(m, e, SKIRT, BASE, S)
        line_wall(m, e, BASE, body, S)
        line_wall(m, e, body, top if i in front else top - 1.1, TR, fit=False)
    m.cap(ring, top, 'Roof')
    if far:
        return
    m.ledge(ring, body, body + 1.5, 0.9, TR, over=False)
    balustrade(m, ring, top - 1.1, top, 'TerracottaRib', front)
    if near:
        m.ledge(ring, BASE - 0.35, BASE + 0.25, 0.25, TR)
        m.ledge(ring, top - 0.22, top, 0.12, TR, skip=front, under=False)


def tower_clock(lod):
    """Two blocks of white terracotta and the clock tower on the southern one's long front; bridges join the blocks
    over the court between them (above head height: the court stays open to the car)."""
    near, far = lod == 'near', lod == 'far'
    name = 'tower-clock'
    R = lambda b: outward(local(b['p'], ORIGINS[name]))
    south = records(NAMES[name][0])
    tw = R(next(b for b in south if b['h'] > 100))
    main = R(next(b for b in south if b['h'] < 100))
    nrec = records(NAMES[name][1])[0]
    north, NORTH = R(nrec), float(nrec['h'])
    rot, u, w, (u0, u1), (w0, w1) = min_rect(tw)
    T = turned(rot)
    half = min(u1 - u0, w1 - w0) / 2
    sq = lambda h: outward([T(-h, -h), T(h, -h), T(h, h), T(-h, h)])
    S, TR, RIB = 'Terracotta', 'TerracottaTrim', 'TerracottaRib'
    CORN, SH1, SH2, CLK, DRUM, DOME, LANT, TOP = 67.1, 95.0, 109.0, 102.0, 118.5, 123.0, 130.0, 133.5
    m = Mesh()
    m.grade = GROUND
    # the southern block: the map's main part wraps the tower on three sides; without the tower's two inner
    # corners it is the whole block, the tower's street face a piece of its long front
    street = next(e for e in edges(tw) if not inside((e[3][0] + e[4][0] * 0.5, e[3][1] + e[4][1] * 0.5), main))
    block = outward([p for p in main if all(math.dist(p, q) > 0.05 for q in tw if q not in street[:2])])
    front = [i for i, e in enumerate(edges(block)) if {e[0], e[1]} == {street[0], street[1]}]
    terracotta_block(m, block, CORN, lod, front)
    terracotta_block(m, north, NORTH, lod)
    # two bridges over the court, each a floor of windows: low at the avenue end, high in the middle
    for xa, xb, y0 in ((5.0, 10.0, 8.0), (-21.0, -17.0, 52.0)):
        at = lambda ring, x, pick: pick(a[1] + (b[1] - a[1]) * (x - a[0]) / (b[0] - a[0]) for a, b in
                                        zip(ring, ring[1:] + ring[:1]) if (a[0] - x) * (b[0] - x) < 0)
        ring = outward([(xa, at(block, xa, min) + 0.3), (xb, at(block, xb, min) + 0.3),
                        (xb, at(north, xb, max) - 0.3), (xa, at(north, xa, max) - 0.3)])
        open_ = [None if inside(e[3], block) or inside(e[3], north) else (TR if far else S) for e in edges(ring)]
        m.wall(ring, y0, y0 + 4.0, S, mats=open_, fit=True)
        m.cap(ring, y0 + 4.0, 'Roof')
        m.cap(ring, y0, TR, up=False)
        if near:
            m.ledge(ring, y0 + 3.6, y0 + 4.0, 0.2, TR, skip=[i for i, k in enumerate(open_) if k is None], over=False)
    # the tower's shaft above the block: three bays a face, piers on its corners, a cornice and a balustrade
    shaft = sq(half)
    if far:
        m.wall(shaft, CORN, SH1, S, fit=True)
    else:
        m.wall(shaft, CORN, 68.0, TR)
        m.wall(shaft, 68.0, 92.0, S, fit=True)
        m.wall(shaft, 92.0, SH1, TR)
        m.ledge(shaft, SH1 - 1.4, SH1, 0.6, TR, over=False)
        balustrade(m, shaft, SH1, SH1 + 1.1, RIB)
        for sa, sb in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
            c = lambda d0, d1: outward([T(sa * d0, sb * d0), T(sa * d1, sb * d0), T(sa * d1, sb * d1), T(sa * d0, sb * d1)])
            if near:                                             # the corner pier, proud of the shaft
                m.wall(c(half - 1.0, half + 0.3), CORN, SH1 - 1.4, TR)
            obelisk(m, c(half - 1.0, half), SH1, SH1 + 1.6, SH1 + 4.6, TR)
        if near:
            for e in edges(shaft):
                fins(m, e, 68.0, 92.0, e[2] / 3, 0.5, 0.3, TR)
            m.ledge(shaft, 91.7, 92.3, 0.25, TR)
            fins(m, street, BASE, CORN, street[2], 1.3, 0.3, TR, corners=True)      # the tower's corners down the front
    m.cap(shaft, SH1, 'Roof')
    # the clock stage: narrower, a dial on each face, a pier on each corner that ends in a point
    k2 = half * 0.86
    stage = sq(k2)
    m.wall(stage, SH1, SH2, S if far else TR)
    m.cap(stage, SH2, 'Roof')
    if not far:
        m.ledge(stage, SH2 - 1.1, SH2, 0.5, TR, over=False)
        for sa, sb in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
            a, b = sa * (k2 - 0.5), sb * (k2 - 0.5)
            obelisk(m, outward([T(a - 1.0, b - 1.0), T(a + 1.0, b - 1.0), T(a + 1.0, b + 1.0), T(a - 1.0, b + 1.0)]),
                    SH1, SH2 + 2.2, SH2 + 4.2, TR)
    for i in range(4):
        n = (math.cos(rot + i * math.pi / 2), math.sin(rot + i * math.pi / 2))      # a face's outward normal
        dial(m, (n[0] * k2, n[1] * k2), CLK, n, 2.75, lod, TR)
    # the round stages: a colonnade, a fluted drum, a ribbed dome, the lantern and the finial
    segs = {'near': 16, 'mid': 12, 'far': 6}[lod]
    rd = k2 * 0.82
    if near:
        with m.shaded(RECESS):
            m.lathe([(rd - 1.3, SH2), (rd - 1.3, DRUM - 1.0)], (0, 0), segs, 'GlassDark', close_top=False)
        for j in range(8):
            a = rot + (j + 0.5) * math.pi / 4
            m.column((rd * 0.9 * math.cos(a), rd * 0.9 * math.sin(a)), 0.42, SH2, DRUM - 1.0, 8, TR, base=0.5, capital=0.7,
                     square=(math.cos(a), math.sin(a)))
        m.lathe([(rd + 0.3, DRUM - 1.0), (rd + 0.3, DRUM), (rd - 0.8, DRUM)], (0, 0), segs, TR, close_top=False)
        with m.shaded(SOFFIT):
            m.lathe([(rd - 1.3, DRUM - 1.0), (rd + 0.3, DRUM - 1.0)], (0, 0), segs, TR, close_top=False)
    else:                                                        # the columns as the tile's ribs, the dark behind them
        with m.shaded(0.62):
            m.lathe([(rd, SH2), (rd, DRUM - 1.0)], (0, 0), segs, TR if far else RIB, close_top=False, smooth=False, reps=1)
        m.lathe([(rd + 0.3, DRUM - 1.0), (rd + 0.3, DRUM), (rd - 0.8, DRUM)], (0, 0), segs, TR, close_top=False, smooth=False)
    r2 = rd * 0.78
    m.lathe([(r2, DRUM), (r2, DOME)], (0, 0), segs, TR if far else RIB, close_top=False, smooth=near, reps=3)
    dome = [(r2 * math.cos(q * math.pi / 2), DOME + (LANT - DOME) * math.sin(q * math.pi / 2)) for q in (0, 0.3, 0.55, 0.78, 0.92)]
    if not far:
        m.lathe([(r2, DOME - 0.5), (r2 + 0.3, DOME - 0.5), (r2 + 0.3, DOME), (r2, DOME)], (0, 0), segs, TR, close_top=False)
    m.lathe(dome + [(0.9, LANT)], (0, 0), segs, TR if far else RIB, close_top=False, smooth=near, reps=2)
    if near:
        for j in range(8):                                       # the dome's ribs
            th = rot + j * math.pi / 4
            P = lambda r, y, sd: (r * math.cos(th + sd * 0.16 / max(r, 1.0)), y, r * math.sin(th + sd * 0.16 / max(r, 1.0)))
            for (ra, ya), (rb, yb) in zip(dome, dome[1:] + [(0.9, LANT)]):
                m.poly([P(ra + 0.18, ya, 1), P(ra + 0.18, ya, -1), P(rb + 0.18, yb, -1), P(rb + 0.18, yb, 1)], TR)
                with m.shaded(0.8):
                    m.poly([P(ra + 0.18, ya, -1), P(ra, ya, -1), P(rb, yb, -1), P(rb + 0.18, yb, -1)], TR)
                    m.poly([P(ra, ya, 1), P(ra + 0.18, ya, 1), P(rb + 0.18, yb, 1), P(rb, yb, 1)], TR)
    lant = [(0.9, LANT), (0.9, LANT + 1.0), (1.15, LANT + 1.0), (1.15, LANT + 1.3), (0.5, LANT + 1.7), (0.5, LANT + 2.2),
            (0.16, LANT + 2.5), (0.0, TOP)] if not far else [(1.2, LANT), (1.2, LANT + 1.3), (0.0, TOP)]
    m.lathe(lant, (0, 0), max(6, segs // 2), TR, smooth=False)
    return m


def up_face(m, pts, n, mat):
    """A flat face that looks along the horizontal n whatever order its corners come in."""
    a = [pts[1][i] - pts[0][i] for i in range(3)]
    b = [pts[2][i] - pts[0][i] for i in range(3)]
    cr = (a[1] * b[2] - a[2] * b[1], a[0] * b[1] - a[1] * b[0])        # x and z of (b - a) x (c - a): along n
    m.poly(pts if cr[0] * n[0] + cr[1] * n[1] > 0 else pts[::-1], mat)


# ---------------------------------------------------------------- 6. the tower with the diamond top
def tower_diamond(lod):
    """A granite and glass shaft whose top is one steep plane, a diamond that looks south-east over the park, split
    by a cleft: a slot through the peak (the map's flat strip at the north-west corner), a groove down the diamond
    and a strip of glass down the cut south-east corner under it. Every level has the same outline (the map's:
    both corners on the diagonal cut, the south one notched), the slot, the plane and the dark line of the groove;
    near and mid stand on columns before a glass base (far: a band of glass), the near level adds the piers, the
    groove's depth and the edge lines."""
    near, far = lod == 'near', lod == 'far'
    name = 'tower-diamond'
    R = lambda b: local(b['p'], ORIGINS[name])
    recs = records(NAMES[name])
    strip = R(next(b for b in recs if b['h'] < 160))               # the slot's floor, at the high corner
    sw = R(next(b for b in recs if 160 < b['h'] < 175))            # the half south-west of the cleft
    ne = R(next(b for b in recs if b['h'] > 175))                  # the half north-east of it
    pts = strip + sw + ne
    NW, SE = min(pts, key=lambda p: p[0] + p[1]), max(pts, key=lambda p: p[0] + p[1])
    SW, NE = min(pts, key=lambda p: p[0] - p[1]), max(pts, key=lambda p: p[0] - p[1])
    # the outline the three parts make together: the north-west corner is cut off along the strip's outer end
    # (PW on the west side, PN where that line meets the north side), the south-east one is notched (E1, VC, V)
    PW = min(sw, key=lambda p: p[0] + p[1])
    PN = cross(PW, min((p for p in strip if p != PW), key=lambda p: p[0] + p[1]), NW, NE)
    V = next(p for p in sw if p not in (SW, SE, PW))
    E1 = max((p for p in ne if p != NE), key=lambda p: p[0] - p[1])
    VC = min((p for p in ne if p != E1), key=lambda p: math.dist(p, V))
    S1, S2 = along(SE, V, 2.0), along(SE, SW, 2.0)                 # the sharp south-east tip, blunted
    ring = [PW, SW, S2, S1, V, VC, E1, NE, PN]                     # in outward order
    TOP, FALL, LOBBY, SLOT, GROOVE, HALF, SLIT = 177.4, 73.0, 11.7, 152.5, 1.6, 1.9, 14.0
    # the plane: level along the cut corner (the top), falling to the south-east tip
    cut = unit(PW, PN)
    fall = (-cut[1], cut[0]) if (SE[0] - PW[0]) * -cut[1] + (SE[1] - PW[1]) * cut[0] > 0 else (cut[1], -cut[0])
    t = lambda p: (p[0] - PW[0]) * fall[0] + (p[1] - PW[1]) * fall[1]
    plane = lambda p: TOP - FALL * max(0.0, t(p)) / max(t(S1), t(S2))
    P3 = lambda p, dy=0.0: (p[0], plane(p) + dy, p[1])
    # the cleft: from the middle of the north-west cut along the diagonal to the south-east cut, HALF wide each side
    M0, way = ((PW[0] + PN[0]) / 2, (PW[1] + PN[1]) / 2), unit(PW, V)
    TL, TR = along(M0, PW, HALF), along(M0, PN, HALF)
    IL, IR = (TL[0] + way[0] * SLIT, TL[1] + way[1] * SLIT), (TR[0] + way[0] * SLIT, TR[1] + way[1] * SLIT)
    BL, BR = cross(TL, IL, VC, E1), cross(TR, IR, VC, E1)
    G, GT = 'GranitePale', 'GranitePaleTrim'
    m = Mesh()
    m.grade = GROUND
    # the glass base: slim columns before tall glass, a canopy on the avenue (east) side
    if far:
        with m.shaded(RECESS):
            m.wall(ring, SKIRT, LOBBY - 1.3, 'GlassDark', fit=True)
    else:
        m.arcade(ring, SKIRT, LOBBY - 1.3, LOBBY, GT, 'GlassDark', 6.0, 0.8, 1.8, 0.8)
    if near:
        m.ledge(ring, LOBBY - 0.2, LOBBY + 0.5, 0.25, GT)
        a, b = E1, NE
        L = math.dist(a, b)
        slab(m, [along(a, b, L / 2 - 7, 1.2), along(a, b, L / 2 + 7, 1.2), along(a, b, L / 2 + 7, -1.8),
                 along(a, b, L / 2 - 7, -1.8)], 4.5, 4.85, 'SteelBright')
    # the walls: each edge in pieces whose tops run straight (the slot in the cut corner, the groove at the notch)
    d = 0.0 if far else GROOVE
    pieces = {8: [(PN, TR, TOP, TOP), (TR, TL, SLOT, SLOT), (TL, PW, TOP, TOP)],
              5: [(VC, BL, plane(VC), plane(BL)), (BL, BR, plane(BL) - d, plane(BR) - d), (BR, E1, plane(BR), plane(E1))]}
    y0 = LOBBY - 1.3 if far else LOBBY
    for i, (a, b, L, mid, o) in enumerate(edges(ring)):
        for pa, pb, ya, yb in pieces.get(i, [(a, b, plane(a), plane(b))]):
            glass = (pa, pb) == (BL, BR)                   # the cleft's foot: a strip of dark glass down the cut corner
            if near and not glass:
                raked_wall(m, pa, pb, y0, ya, yb, G, 3.0, 0.45)
            else:
                raked_wall(m, pa, pb, y0, ya, yb, 'GlassDark' if glass else G, run=math.dist(a, pa))
    # the slot through the peak: its two sides, its inner end, its floor
    with m.shaded(0.75):
        for a, b, n in ((TL, IL, (TR[0] - TL[0], TR[1] - TL[1])), (TR, IR, (TL[0] - TR[0], TL[1] - TR[1])),
                        (IL, IR, (-way[0], -way[1]))):
            a, b = facing(a, b, n)
            dy = -d if (a, b) in ((IL, IR), (IR, IL)) else 0.0
            raked_wall(m, a, b, SLOT, plane(a) + dy, plane(b) + dy, 'GlassDark')
    up_poly(m, [(p[0], SLOT, p[1]) for p in (TL, TR, IR, IL)], 'Roof')
    # the diamond: panes set on its own upper edges (u along the north wall's top, v along the west wall's)
    r1, r2 = [P3(NE)[i] - P3(PN)[i] for i in range(3)], [P3(SW)[i] - P3(PW)[i] for i in range(3)]
    l1, l2 = math.sqrt(sum(x * x for x in r1)), math.sqrt(sum(x * x for x in r2))
    det = r1[0] * r2[2] - r1[2] * r2[0]
    tu, tv = tile('GlassFacet')

    def facet(ps, dy=0.0, mat='GlassFacet'):
        uvs = []
        for p in ps:
            dx, dz = p[0] - PW[0], p[1] - PW[1]
            uvs.append(((dx * r2[2] - dz * r2[0]) / det * l1 / tu, (r1[0] * dz - r1[2] * dx) / det * l2 / tv))
        f = [P3(p, dy) for p in ps]
        if sum((a[2] - b[2]) * (a[0] + b[0]) for a, b in zip(f, f[1:] + f[:1])) < 0:      # Newell's y: look up
            f, uvs = f[::-1], uvs[::-1]
        m.face(f, mat, uvs)
    facet([PW, TL, IL, BL, VC, V, S1, S2, SW])
    facet([TR, PN, NE, E1, BR, IR])
    # the groove down the diamond from the slot to the cut corner: a dark floor between two low sides (far: a dark
    # strip in the plane)
    with m.shaded(0.7):
        facet([IL, IR, BR, BL], -d, 'GlassDark')
        if far:
            return m
        for a, b, n in ((IL, BL, (TR[0] - TL[0], TR[1] - TL[1])), (IR, BR, (TL[0] - TR[0], TL[1] - TR[1]))):
            a, b = facing(a, b, n)
            m.face([P3(a, -GROOVE), P3(b, -GROOVE), P3(b), P3(a)], 'GlassDark', [(0, 0), (1, 0), (1, 0.1), (0, 0.1)])
    if near:
        # bright edge lines: along both sides of the cleft and round the diamond's rim, a hand above the glass
        def line(a, b, w):                         # a strip w wide inside the edge a -> b (in the ring's order)
            up_poly(m, [P3(p, 0.04) for p in (a, b, along(a, b, math.dist(a, b), -w), along(a, b, 0, -w))], 'SteelBright')
        line(BL, TL, 0.45)
        line(TR, BR, 0.45)
        for a, b in ((PW, SW), (SW, S2), (S1, V), (VC, BL), (BR, E1), (E1, NE), (NE, PN), (PN, TR), (TL, PW)):
            line(a, b, 0.6)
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
    'tower-round-twins': dict(replaces=NAMES['tower-round-twins'], height=179.2, kind='large', build=tower_round_twins,
                              origin_is='centre of the bounding box of the two towers\' scalloped parts'),
    'tower-deco-pyramid': dict(replaces=NAMES['tower-deco-pyramid'], height=184.0, kind='tower',
                               build=tower_deco_pyramid, origin_is='centre of the shaft (the map\'s part over 100 m)'),
    'tower-clock': dict(replaces=NAMES['tower-clock'], height=133.5, kind='tower', build=tower_clock,
                        origin_is='centre of the clock tower (the map\'s part over 100 m)'),
    'tower-diamond': dict(replaces=NAMES['tower-diamond'], height=177.4, kind='tower', build=tower_diamond,
                          origin_is='centre of the footprint\'s bounding box'),
}
ORIGINS.update(chicago_sites.ORIGINS)
LANDMARKS.update(chicago_sites.LANDMARKS)
PHONE = True            # phones load the mid and far levels only (landmarks.phone_file)
# the pictures (pictures.py): the skyline from the lake, 1.1 km out from the shore at eye height, looking west; where
# each near view's camera stands (x east, y north; else south-south-west)
PICTURES = dict(skyline=dict(eye=(2600.0, -250.0), look=(-1000.0, 0.0), lens=24),
                near_from={'tower-clock': (0.6, -0.8), 'tower-diamond': (0.7, -0.7), 'tower-deco-pyramid': (0.0, 1.0),
                           **chicago_sites.PICTURES})
