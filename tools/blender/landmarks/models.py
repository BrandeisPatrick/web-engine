"""The six Atlanta landmarks, each built from code at three levels from its baked footprint in
samples/public/atlanta/map/city.json. Everything here is in the game frame (mesh.py) relative to the landmark's
ORIGIN: a point of its footprint in the bake frame (x east, z south), at ground level. The model is not rotated:
the engine places it at (origin.x, ground, origin.z) with no turn, so footprint points keep their bake coordinates
minus the origin.

LANDMARKS: name -> dict(replaces = the map name whose records the model stands for, origin, height = the real
height to the highest point, build = fn(lod) -> Mesh). Levels: 'near' (up to 6,000 triangles for a tower, 12,000
for the capitol and the stadium), 'mid' (about 1,500), 'far' (about 300).

What each level keeps. Near: real depth, for a car at the building's foot and a low sun: piers standing proud of
the glass, colonnades, cornices, columns with capitals, the open girders of the pyramid. Mid (a few hundred metres):
the same masses with the piers and windows left to the tiles, thin members thickened or dropped. Far (a kilometre
and more): the silhouette, and members under a pixel wide gone or solid.

Heights (public figures; the map's heights are OpenStreetMap's and often differ):
  tower-spire     312 m to the tip, 55 floors; the pyramid of gilded girders ends at 284 m (the listed roof height)
                  and carries a 27 m gilded obelisk; a square set at 45 degrees to the streets with stepped corners
  tower-stepped   265.5 m to the crown (the map has 237 m: its part heights are scaled by 265.5 / 237.2), 60
                  floors, a mast to 275 m; five bays a face parted by deep slots, each stepping back on its own
  tower-twin      234.7 m, 50 floors, rose granite and grey glass; two square shafts joined by a recessed strip,
                  each topped with a columned crown; a 31 m atrium with one great arch on the west
  tower-cylinder  220.4 m roof, 73 floors, a mast to 269 m; a cylinder of mirror glass with a slight bronze tint
                  (panes 1.3 m wide), a lift tube up one side, on a concrete podium
  capitol         about 83 m to the top of the statue on the gilded dome (the map's 14 and 23 m are the body and
                  the drum base); limestone; faces west with a portico of six columns on piers
  stadium         93 m; angular metal wings that lean out and lap over one another, glass between them, one great
                  window on the east; a roof of eight triangular petals round a round opening with a ring inside
"""
import json
import math
import os

from materials import MATS
from mesh import Mesh, area, circle, min_rect, offset, outward, rect, ring_at, scale, simplify, RECESS, SOFFIT, SKIRT

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.abspath(os.path.join(HERE, '..', '..', '..'))
MAP = os.path.join(REPO, 'samples', 'public', 'atlanta', 'map', 'city.json')
GROUND = (0.0, 0.8, 80.0, 1.0)      # Mesh.grade of a tower: its foot stands among other buildings, in less sky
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


def turned(rot, c=(0.0, 0.0)):
    """(a, b) in a frame turned by rot about c -> (x, z)."""
    cs, sn = math.cos(rot), math.sin(rot)
    return lambda a, b: (c[0] + a * cs - b * sn, c[1] + a * sn + b * cs)


def centre(ring):
    xs, zs = [p[0] for p in ring], [p[1] for p in ring]
    return (min(xs) + max(xs)) / 2, (min(zs) + max(zs)) / 2


def inside(p, ring):
    hit = False
    for a, b in zip(ring, ring[1:] + ring[:1]):
        if (a[1] > p[1]) != (b[1] > p[1]) and p[0] < a[0] + (p[1] - a[1]) * (b[0] - a[0]) / (b[1] - a[1]):
            hit = not hit
    return hit


def edges(ring):
    """Per edge of an outward ring: (a, b, length, midpoint, outward normal)."""
    out = []
    for a, b in zip(ring, ring[1:] + ring[:1]):
        L = math.dist(a, b) or 1e-9
        out.append((a, b, L, ((a[0] + b[0]) / 2, (a[1] + b[1]) / 2), (-(b[1] - a[1]) / L, (b[0] - a[0]) / L)))
    return out


# ---------------------------------------------------------------- 1. the spire tower
def lattice_pyramid(m, T, h0, y0, h1, y1, rings, w, mat, rafters=0):
    """An open pyramid of girders in the frame T, half width h0 at y0 to h1 at y1: four hip girders, `rings` square
    rings of level girders, and `rafters` more up each face."""
    corner = ((-1, -1), (1, -1), (1, 1), (-1, 1))

    def at(t, i, f=0.0):                            # corner i at the share t of the height, slid f towards the next
        h = h0 + (h1 - h0) * t
        (a0, b0), (a1, b1) = corner[i % 4], corner[(i + 1) % 4]
        x, z = T((a0 + (a1 - a0) * f) * h, (b0 + (b1 - b0) * f) * h)
        return (x, y0 + (y1 - y0) * t, z)
    for i in range(4):
        m.beam(at(0, i), at(1, i), w * 1.5, mat, ends=True)
        for k in range(rafters):
            f = (k + 1) / (rafters + 1)
            m.beam(at(0, i, f), at(1, i, f), w * 0.8, mat)
        for j in range(rings):
            m.beam(at(j / rings, i), at(j / rings, i + 1), w * (1.5 if j == 0 else 1.0), mat, ends=True)


def tower_spire(lod):
    fp = outward(local(records('Bank of America Plaza')[0]['p'], ORIGINS['tower-spire']))
    T = turned(min_rect(fp)[0])                    # the square's own axes, 45 degrees to the street grid
    near, far = lod == 'near', lod == 'far'
    G, S = 'GraniteRed', 'GraniteRedStone'
    LOBBY, SHAFT, PITCH = 15.0, 228.0, 3.05
    m = Mesh()
    m.grade = GROUND
    # the foot: a colonnade of granite piers, the lobby glass set back behind them
    if near:
        m.arcade(fp, SKIRT, LOBBY - 2.4, LOBBY, S, 'GlassDark', 2 * PITCH, 1.5, 3.2, 1.5)
        m.ledge(fp, LOBBY - 0.3, LOBBY + 0.6, 0.3, S)
    elif not far:
        m.wall(fp, SKIRT, LOBBY - 2.4, 'GlassDark', fit=True)
        m.wall(fp, LOBBY - 2.4, LOBBY, S)
    # the shaft and three setbacks, the stepped corners carried up; piers on every bay line
    tiers = [(1.0, SKIRT if far else LOBBY, SHAFT), (0.86, SHAFT, 240.0), (0.72, 240.0, 250.0), (0.58, 250.0, 258.0)]
    for i, (k, y0, y1) in enumerate(tiers):
        ring = scale(fp, k)
        if far and i:
            ring = outward(simplify(ring, 5.0 * k))
        m.pier_wall(ring, y0, y1, G, PITCH, 0.7 if near else 0.0)
        m.cap(ring, y1, 'Roof')
        if near:
            m.ledge(ring, y1 - 1.1, y1, 0.3, S)
    # the crown: an open pyramid of gilded girders on the top tier, to the listed roof height; then the obelisk
    hb = 0.58 * max(abs(p[0] * math.cos(-min_rect(fp)[0]) - p[1] * math.sin(-min_rect(fp)[0])) for p in fp) * 0.93
    Y0, Y1, TIP, ob = 258.0, 284.0, 312.0, 1.7
    sq = lambda h: outward([T(-h, -h), T(h, -h), T(h, h), T(-h, h)])
    if far:
        with m.shaded(0.8):                         # at a kilometre the girders are under a pixel: solid
            lo, hi = sq(hb), sq(ob)
            for i in range(4):
                a0, a1, b0, b1 = lo[i], lo[(i + 1) % 4], hi[i], hi[(i + 1) % 4]
                m.quad((a0[0], Y0, a0[1]), (a1[0], Y0, a1[1]), (b1[0], Y1, b1[1]), (b0[0], Y1, b0[1]), 'Gold')
            m.cap(lo, Y0, 'Gold', up=False)        # its corners oversail the simplified tier below
    else:
        lattice_pyramid(m, T, hb, Y0, ob, Y1, 10 if near else 5, 0.62 if near else 1.5, 'Gold', 2 if near else 0)
        with m.shaded(0.6):
            m.wall(sq(1.3), Y0, Y1, 'Steel')        # the mast inside that carries the obelisk
    lo, hi = sq(ob), sq(ob * 0.55)
    for i in range(4):
        a0, a1, b0, b1 = lo[i], lo[(i + 1) % 4], hi[i], hi[(i + 1) % 4]
        m.quad((a0[0], Y1, a0[1]), (a1[0], Y1, a1[1]), (b1[0], TIP - 5.0, b1[1]), (b0[0], TIP - 5.0, b0[1]), 'Gold')
        m.tri((b0[0], TIP - 5.0, b0[1]), (b1[0], TIP - 5.0, b1[1]), (0.0, TIP, 0.0), 'Gold')
    if near:
        m.ledge(sq(ob), Y1 - 0.5, Y1 + 0.5, 0.5, 'Gold')
    return m


# ---------------------------------------------------------------- 2. the stepped tower
K_STEP = 265.5 / 237.2                            # the map's part heights, scaled to the real crown height


def tower_stepped(lod):
    name, O, k = 'Truist Plaza Building', ORIGINS['tower-stepped'], K_STEP
    near, far = lod == 'near', lod == 'far'
    G, S = 'GraniteGrey', 'GraniteGreyStone'
    TOP, MAST, PITCH = 237.2 * k, 275.0, 3.0
    m = Mesh()
    m.grade = GROUND
    if far:                                        # the masses as blocks: shaft, corner towers, middle bays, crown
        B = lambda hx, hz, y0, y1, cx=0.0, cz=0.0, **kw: m.box(cx, cz, hx, hz, y0, y1, G, top='Roof', fit=True, **kw)
        B(21.0, 21.0, SKIRT, 172.4 * k)
        for s in (-1, 1):
            B(2.4, 4.6, SKIRT, 131.9 * k, cx=s * 23.3)
            B(4.6, 2.4, SKIRT, 131.9 * k, cz=s * 23.3)
            for t in (-1, 1):
                B(4.9, 4.9, SKIRT, 180.5 * k, cx=s * 20.4, cz=t * 20.4)
                B(4.8, 4.8, 204.8 * k, 212.9 * k, cx=s * 9.1, cz=t * 9.1, bottom=True)       # they oversail the cross
        B(19.0, 19.0, 172.4 * k, 188.6 * k)
        B(18.4, 6.4, 188.6 * k, 204.8 * k)
        B(6.4, 18.4, 188.6 * k, 204.8 * k)
        B(11.8, 11.8, 188.6 * k, 204.8 * k)
        B(9.0, 9.0, 204.8 * k, 221.0 * k)
        B(4.5, 4.5, 221.0 * k, TOP)
        m.box(0, 0, 1.1, 1.1, TOP, MAST, 'Steel')   # the mast, thick enough to stay a pixel wide
        return m
    parts = [(outward(local(b['p'], O)), b['h']) for b in records(name)]
    BASE = 13.8 * k

    def cover(ring, e, d, taller, h0):
        """How high the other parts stand along the edge e, d metres outside it (d < 0: inside it): the lowest of
        three points. taller: among the parts at least as tall as h0; else among the lower ones."""
        a, b, L, mid, o = e
        low = 1e9
        for f in (1 / 6, 1 / 2, 5 / 6):
            p = (a[0] + (b[0] - a[0]) * f + o[0] * d, a[1] + (b[1] - a[1]) * f + o[1] * d)
            low = min(low, max((h1 for r, h1 in parts if r is not ring and (h1 >= h0) == taller and h1 >= least
                                and inside(p, r)), default=0.0))
        return low
    least = 0 if near else 5                       # the low links at the ground are only built near
    for ring, h0 in parts:
        h = h0 * k
        if h0 < 5:                                 # the low pieces that close the slots at the ground
            if near:
                m.prism(ring, SKIRT, h, S, top='Roof')
            continue
        if h0 < 20:                                # the four entrance pavilions
            if near:
                m.arcade(ring, SKIRT, h - 2.6, h, S, 'GlassDark', 4.6, 1.1, 1.0)
                m.ledge(ring, h - 0.5, h + 0.3, 0.3, S)
                m.cap(ring, h + 0.3, 'Roof')
            else:
                m.prism(ring, SKIRT, h, 'GlassDark', top='Roof', fit=True)
            continue
        E = edges(ring)
        hidden = {i for i, e in enumerate(E) if cover(ring, e, 0.5, True, h0) > 0}      # a taller part stands against it
        y0 = SKIRT
        if h0 in (38.8, 75.2, 180.5):              # the parts on the outline at the ground: a recessed, glazed foot
            if near:
                m.arcade(ring, SKIRT, BASE - 2.6, BASE, S, 'GlassDark', 4.6, 1.2, 1.4, skip=hidden)
            else:
                m.wall(ring, SKIRT, BASE, 'GlassDark', mats=[None if i in hidden else 'GlassDark' for i in range(len(E))], fit=True)
            y0 = BASE
        crown = h0 >= 204                          # the top blocks: a lantern of close fins
        y1 = h - 9.0 if crown else h
        for i, e in enumerate(E):
            if i in hidden:
                continue
            ya = max(y0, cover(ring, e, -0.05, False, h0) * k or SKIRT)      # a lower part stands in front of it up to here
            line = [e[0], e[1]]
            if near and ya < BASE - 3 and cover(ring, e, 0.5, False, h0) * k < BASE - 3:      # seen in a slot at the ground: stone
                m.wall(line, ya, BASE, S, closed=False)
                ya = BASE
            if ya < y1 - 0.5:
                m.pier_wall(line, ya, y1, G, PITCH, 0.5 if near and e[2] >= 6.5 else 0.0, closed=False)
            if crown:
                m.pier_wall(line, max(ya, y1), h, G, 2.0, 0.6 if near and e[2] >= 4.0 else 0.0, closed=False)
        if near:
            m.ledge(ring, h - 0.8, h, 0.25, S, over=h0 < 60, skip=hidden)
        m.cap(ring, h, 'Roof')
    # the lantern and the mast
    m.lathe([(3.4, TOP - 0.2), (3.4, TOP + 1.6), (1.2, TOP + 3.4)], (0, 0), 12, 'Steel', smooth=False)
    m.beam((0, TOP + 3.0, 0), (0, MAST, 0), 0.9 if near else 1.4, 'Steel', ends=True)
    if near:
        for y in (TOP + 5.0, TOP + 7.2):
            m.lathe([(0.5, y), (1.1, y), (1.1, y + 0.4), (0.5, y + 0.4)], (0, 0), 8, 'Steel', close_top=False)
    return m


# ---------------------------------------------------------------- 3. the twin tower
def notched(ring, corners, d):
    """The outward ring with a square notch of side d cut into the listed corners."""
    out, n = [], len(ring)
    for i, p in enumerate(ring):
        if i not in corners:
            out.append(p)
            continue
        a, b = ring[i - 1], ring[(i + 1) % n]
        e1 = ((p[0] - a[0]) / math.dist(a, p), (p[1] - a[1]) / math.dist(a, p))
        e2 = ((b[0] - p[0]) / math.dist(b, p), (b[1] - p[1]) / math.dist(b, p))
        out += [(p[0] - e1[0] * d, p[1] - e1[1] * d), (p[0] - e1[0] * d + e2[0] * d, p[1] - e1[1] * d + e2[1] * d),
                (p[0] + e2[0] * d, p[1] + e2[1] * d)]
    return out


def bay_face(m, a, b, y0, y1, stone, glass, trim, pitch, depth, strip=12.0):
    """One face of a shaft: stone with punched windows and, on a face over 20 m, a glazed bay `strip` wide up the
    middle (four panes), set back by `depth` between stone fins when depth > 0."""
    L = math.dist(a, b)
    ex, ez = (b[0] - a[0]) / L, (b[1] - a[1]) / L
    ox, oz = -ez, ex
    P = lambda s, d, y: (a[0] + ex * s - ox * d, y, a[1] + ez * s - oz * d)

    def quad(s0, s1, d, mat, u0, u1):
        v = MATS[mat]['tv']
        m.face((P(s0, d, y0), P(s1, d, y0), P(s1, d, y1), P(s0, d, y1)), mat, ((u0, y0 / v), (u1, y0 / v), (u1, y1 / v), (u0, y1 / v)))
    if L < 20:
        quad(0, L, 0, stone, 0, max(1, int(L / pitch + 0.5)) / 2)
        return
    s1, s2 = (L - strip) / 2, (L + strip) / 2
    side = max(1, int(s1 / pitch + 0.5))           # window bays each side of the strip
    quad(0, s1, 0, stone, 0, side / 2)
    quad(s2, L, 0, stone, 0, side / 2)
    with m.shaded(RECESS if depth else 1.0):
        quad(s1, s2, depth, glass, 0, 2)
    if depth:
        with m.shaded(SOFFIT):                     # the head of the recess
            m.poly([P(s1, depth, y1 - 0.05), P(s2, depth, y1 - 0.05), P(s2, 0, y1 - 0.05), P(s1, 0, y1 - 0.05)], trim)
        for s, w in ((s1, 0.0), (s1 + strip / 4, 0.2), (s1 + strip / 2, 0.2), (s1 + 3 * strip / 4, 0.2), (s2, 0.0)):
            if w:                                  # a stone fin on each pane line
                m.poly([P(s - w, 0, y0), P(s + w, 0, y0), P(s + w, 0, y1), P(s - w, 0, y1)], trim)
            with m.shaded(0.8):
                if s < s2:
                    m.poly([P(s + w, 0, y0), P(s + w, depth, y0), P(s + w, depth, y1), P(s + w, 0, y1)], trim)
                if s > s1:
                    m.poly([P(s - w, depth, y0), P(s - w, 0, y0), P(s - w, 0, y1), P(s - w, depth, y1)], trim)


def tower_twin(lod):
    name, O = '191 Peachtree Tower', ORIGINS['tower-twin']
    tall = [b for b in records(name) if b['h'] > 200]
    body = max(tall, key=lambda b: len(b['p']))
    shafts = [outward(local(b['p'], O)) for b in tall if b is not body]
    ring = outward(local(body['p'], O))
    near, far = lod == 'near', lod == 'far'
    G, S, GL = 'GraniteRose', 'GraniteRoseStone', 'GlassGrey'
    BASE, BODY, SET, TOP, PITCH = 13.0, 196.0, 203.0, 234.7, 3.0
    m = Mesh()
    m.grade = GROUND

    def faces(rg, y0, y1, depth):
        """The body's walls: the joint between the shafts in glass, the other faces stone with a glazed bay."""
        for a, b, L, mid, o in edges(rg):
            if abs(mid[0]) < 3.0:
                with m.shaded(0.85):
                    m.wall([a, b], y0, y1, GL, fit=True, closed=False)
            elif abs(mid[0]) < 7.6 or L < 2.5:
                m.wall([a, b], y0, y1, S, closed=False)
            else:
                bay_face(m, a, b, y0, y1, G, GL, S, PITCH, depth)
    # the foot: stone piers and tall glass
    if near:
        m.arcade(ring, SKIRT, BASE - 2.8, BASE, S, 'GlassDark', 6.0, 1.7, 1.2)
        m.ledge(ring, BASE - 0.5, BASE + 0.4, 0.35, S)
    elif not far:
        m.wall(ring, SKIRT, BASE, S)
    # the two shafts as one body, its four outer corners notched near; a setback under the crowns
    outer = {i for i, p in enumerate(ring) if abs(p[0]) > 30}
    shaft = notched(ring, outer, 1.5) if near else ring
    faces(shaft, SKIRT if far else BASE, BODY, 0.9 if near else 0.0)
    m.cap(shaft, BODY, 'Roof')
    step = offset(ring, -1.6)
    faces(step, BODY, SET, 0.0)
    m.cap(step, SET, 'Roof')
    if near:
        for y in (74.0, 135.0):
            m.ledge(shaft, y, y + 0.9, 0.25, S)
        m.ledge(shaft, BODY - 1.0, BODY, 0.35, S)
        m.ledge(step, SET - 0.8, SET, 0.3, S)
    # the crowns: a ring of columns round a glazed core, an entablature and cornice, an attic
    for sq in shafts:
        (cx, cz), h = centre(sq), (max(p[0] for p in sq) - min(p[0] for p in sq)) / 2
        if far:                                    # the columns as paint: the piers tile, one bay a column
            m.box(cx, cz, h * 0.9, h * 0.9, SET, 223.3, 'GraniteRoseCrown', fit=True)
            m.box(cx, cz, h * 0.96, h * 0.96, 223.3, 228.6, S, bottom=True)
            m.box(cx, cz, h * 0.6, h * 0.6, 228.6, TOP, S, top='Roof')
            continue
        m.box(cx, cz, h, h, SET, 205.2, S, bottom=True)      # it oversails the setback at the joint
        with m.shaded(0.8):
            m.box(cx, cz, h * 0.6, h * 0.6, 205.2, 224.5, GL, fit=True)
        hh = h - 1.5
        ts = [-hh + 2 * hh * i / 5 for i in range(6)]
        for x, z in sorted({(t, s * hh) for t in ts for s in (-1, 1)} | {(s * hh, t) for t in ts for s in (-1, 1)}):
            if near:
                m.column((cx + x, cz + z), 1.0, 205.2, 224.5, 8, S, base=0.9, capital=1.7)
            else:
                m.wall(outward(rect(cx + x, cz + z, 0.9, 0.9)), 205.2, 224.5, S)
        ent = outward(rect(cx, cz, h * 0.96, h * 0.96))
        m.prism(ent, 224.5, 227.6, S, bottom=True)
        if near:
            m.ledge(ent, 227.6, 228.6, 0.9, S)
        else:
            m.box(cx, cz, h * 1.02, h * 1.02, 227.6, 228.6, S, bottom=True)
        m.box(cx, cz, h * 0.84, h * 0.84, 228.6, 231.6, S)
        if near:
            m.ledge(outward(rect(cx, cz, h * 0.84, h * 0.84)), 231.0, 231.6, 0.3, S)
        m.box(cx, cz, h * 0.5, h * 0.5, 231.6, TOP, S, top='Roof')
    # the low buildings at the foot; the atrium on the west with its arch
    for b in records(name):
        if b['h'] > 200 or far:
            continue
        r = outward(local(b['p'], O))
        if min(p[0] for p in r) > -50:
            if near:
                m.arcade(r, SKIRT, b['h'] - 2.6, b['h'], S, 'GlassDark', 6.0, 1.7, 1.2)
            else:
                m.wall(r, SKIRT, b['h'], S)
            m.cap(r, b['h'], 'Roof')
            continue
        ATR = 30.0
        for a, c, L, mid, o in edges(r):
            if mid[0] < -62 and L > 20:            # the entrance front, set back between two wings
                if near:
                    m.arch(a, c, SKIRT, ATR, S, 8.0, 12.0, 2.5, 'GlassDark', 12)
                else:
                    m.wall([a, c], SKIRT, ATR, S, closed=False)
                    p, q = ((a[0] + o[0] * 0.1, a[1] + o[1] * 0.1), (c[0] + o[0] * 0.1, c[1] + o[1] * 0.1))
                    f = lambda t: (p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t)
                    m.wall([f(0.5 - 8 / L), f(0.5 + 8 / L)], SKIRT, 19.0, 'GlassDark', closed=False)
            elif L > 5:                            # its other walls: four floors of windows over a stone foot
                m.wall([a, c], SKIRT, 11.85, S, closed=False)
                bay_face(m, a, c, 11.85, 27.65, G, GL, S, PITCH, 0.0)
                m.wall([a, c], 27.65, ATR, S, closed=False)
            else:
                m.wall([a, c], SKIRT, ATR, S, closed=False)
        m.cap(r, ATR, 'Roof')
        if near:
            m.ledge(r, ATR - 1.2, ATR, 0.4, S)
            m.ledge(r, 10.2, 11.0, 0.25, S)
    return m


# ---------------------------------------------------------------- 4. the round hotel
def tower_cylinder(lod):
    name, O = 'The Westin Peachtree Plaza, Atlanta', ORIGINS['tower-cylinder']
    rec = [b for b in records(name) if b['h'] > 200][0]
    low = [b for b in records(name) if b['h'] < 100][0]
    pts = local(rec['p'], O)
    body = [p for p in pts if math.hypot(*p) < 21.0]
    tube = [p for p in pts if math.hypot(*p) >= 21.0]
    R = sum(math.hypot(*p) for p in body) / len(body)
    ta = math.atan2(sum(p[1] for p in tube), sum(p[0] for p in tube))
    near, far = lod == 'near', lod == 'far'
    G, GD = 'GlassBronze', 'GlassBronzeDeep'
    segs = {'near': 48, 'mid': 24, 'far': 12}[lod]    # flat facets, two panes (near) or four to a facet: a mirror in strips
    TOPB, ROOF, MAST, C = 201.5, 220.4, 269.0, (0.0, 0.0)
    m = Mesh()
    m.grade = GROUND
    turn = lambda prof, mat, **kw: m.lathe(prof, C, segs, mat, smooth=far, close_top=False, **kw)
    y = SKIRT
    for by in () if far else (66.0, 110.0, 154.0):     # the plant floors: darker belts
        turn([(R, y), (R, by)], G)
        if near:
            turn([(R, by), (R + 0.3, by + 0.3), (R + 0.3, by + 2.7), (R, by + 3.0)], GD)
        else:
            turn([(R, by), (R, by + 3.0)], GD)
        y = by + 3.0
    turn([(R, y), (R, TOPB)], G)
    # the top floors: a wider drum between two steel rings, then the plant under the roof
    with m.shaded(0.6):
        turn([(R, TOPB), (R + 1.0, TOPB + 1.0)], 'Steel')
    turn([(R + 1.0, TOPB + 1.0), (R + 1.0, TOPB + 2.0)], 'Steel')
    turn([(R + 1.0, TOPB + 2.0), (R + 1.0, 214.5)], GD)
    if far:
        turn([(R + 1.0, 214.5), (R + 1.0, 216.2), (R - 1.2, ROOF)], 'Steel')
    else:
        turn([(R + 1.0, 214.5), (R + 1.3, 214.9), (R + 1.3, 216.2), (R - 1.2, 216.2), (R - 1.2, ROOF)], 'Steel')
    m.cap(outward(circle(C, R - 1.2, segs)), ROOF, 'Roof')
    m.cylinder(C, 4.2, ROOF, 225.0, 12 if near else 8, 'Steel')
    r0, r1 = {'near': (0.9, 0.35), 'mid': (1.1, 0.6), 'far': (1.4, 0.9)}[lod]      # the mast stays a pixel wide
    m.lathe([(r0, 225.0), (r1, MAST - 0.01), (0.0, MAST)], C, 6, 'Steel', smooth=False)
    if near:
        for y in (233.0, 245.0):
            m.lathe([(0.7, y), (1.6, y), (1.6, y + 0.4), (0.7, y + 0.4)], C, 8, 'Steel', close_top=False)
    # the lift tube up the side: its own glass, upright mullions and a ring every four floors
    rt, TT = 3.2, 207.0
    tc = ((R + 1.4) * math.cos(ta), (R + 1.4) * math.sin(ta))
    ts = {'near': 12, 'mid': 8, 'far': 6}[lod]
    m.lathe([(rt, SKIRT), (rt, TT)], tc, ts, 'GlassGrey', smooth=False, close_top=False, reps=ts // 2)
    m.lathe([(rt, TT), (rt * 0.72, TT + 1.5), (0.0, TT + 2.2)], tc, ts, 'Steel')
    if near:
        for i in range(ts):
            a = 2 * math.pi * i / ts
            p = (tc[0] + (rt + 0.1) * math.cos(a), tc[1] + (rt + 0.1) * math.sin(a))
            if math.hypot(*p) > R + 0.4:
                m.beam((p[0], SKIRT, p[1]), (p[0], TT, p[1]), 0.3, 'Steel', d=0.36, ref=(math.cos(a), 0, math.sin(a)))
        for i in range(1, 18):
            m.lathe([(rt + 0.14, i * 12.08 - 0.25), (rt + 0.14, i * 12.08 + 0.25)], tc, ts, 'Steel', smooth=False, close_top=False)
    # the podium: ribbed concrete with tall slots over a glazed ground floor
    pr, PH, G0 = outward(local(low['p'], O)), float(low['h']), 6.5
    if near:
        m.arcade(pr, SKIRT, G0 - 1.3, G0, 'Concrete', 'GlassDark', 8.3, 1.8, 3.0, 1.8)
        for a, b, L, mid, o in edges(pr):
            n = max(1, round(L / 8.3))
            holes = [((j + 0.5) * L / n - 0.7, (j + 0.5) * L / n + 0.7, 10.0, 23.0) for j in range(n)]
            m.punch(a, b, G0, PH, 'Concrete', holes, 0.9, 'GlassDark')
            if mid[0] > 60:                        # the street end: a canopy over the door
                c = (mid[0] + o[0] * 4.0, mid[1] + o[1] * 4.0)
                slab = outward([(c[0] + o[0] * sx * 4.0 - o[1] * sz * 12.0, c[1] + o[1] * sx * 4.0 + o[0] * sz * 12.0)
                                for sx, sz in ((-1, -1), (1, -1), (1, 1), (-1, 1))])
                m.prism(slab, 5.3, 6.1, 'Steel', bottom=True)
                for sz in (-10.0, 10.0):
                    q = (c[0] + o[0] * 3.2 - o[1] * sz, c[1] + o[1] * 3.2 + o[0] * sz)
                    m.beam((q[0], SKIRT, q[1]), (q[0], 5.3, q[1]), 0.6, 'Steel')
        m.ledge(pr, PH - 1.2, PH + 0.6, 0.5, 'Concrete')
        PH += 0.6
    elif not far:
        m.wall(pr, SKIRT, G0 - 1.3, 'GlassDark', fit=True)
        m.wall(pr, G0 - 1.3, PH, 'Concrete')
    else:
        m.wall(pr, SKIRT, PH, 'Concrete')
    m.cap(pr, PH, 'Roof')
    return m


# ---------------------------------------------------------------- 5. the capitol
def figure(m, c, y0, y1, side, lod):
    """The statue on the lantern: a robed figure on c from y0 to y1, the tip of the torch she holds aloft in her
    right hand; a sword in her lowered left. Her arms lie along `side` (a unit vector), so she faces across it."""
    k = (y1 - y0) / 7.0
    Y = lambda v: y0 + v * k
    at = lambda s, v: (c[0] + side[0] * s * k, Y(v), c[1] + side[1] * s * k)
    segs = 8 if lod == 'near' else 5
    m.lathe([(0.95 * k, y0), (0.72 * k, Y(1.4)), (0.5 * k, Y(3.0)), (0.62 * k, Y(3.9)), (0.5 * k, Y(4.5)), (0.2 * k, Y(4.8))],
            c, segs, 'Plaster', close_top=False)
    m.lathe([(0.2 * k, Y(4.75)), (0.36 * k, Y(5.0)), (0.36 * k, Y(5.3)), (0.0, Y(5.65))], c, 6 if lod == 'near' else 4, 'Plaster')
    m.beam(at(0.45, 4.4), at(1.0, 6.05), 0.4 * k, 'Plaster', ends=True)            # the raised arm (0.3 m: a pixel at 400 m)
    m.beam(at(1.0, 5.9), at(1.05, 6.55), 0.26 * k, 'Gold')                          # the torch
    m.lathe([(0.26 * k, Y(6.5)), (0.17 * k, Y(6.8)), (0.0, y1)], (at(1.05, 0)[0], at(1.05, 0)[2]), 5, 'Gold')
    if lod == 'near':
        m.beam(at(-0.45, 4.4), at(-0.78, 3.0), 0.28 * k, 'Plaster', ends=True)      # the lowered arm
        m.beam(at(-0.82, 3.2), at(-0.9, 0.9), 0.1 * k, 'Steel', ends=True)          # the sword


def dome_ribs(m, c, prof, count, half, proud, mat, a0=0.0):
    """Ribs up a turned profile [(r, y)]: `count` strips `half` wide each side of their line, standing `proud`."""
    for i in range(count):
        th = a0 + 2 * math.pi * i / count
        P = lambda r, y, s: (c[0] + r * math.cos(th + s * half / max(r, 2.0)), y, c[1] + r * math.sin(th + s * half / max(r, 2.0)))
        for (r0, y0), (r1, y1) in zip(prof, prof[1:]):
            m.poly([P(r0 + proud, y0, 1), P(r0 + proud, y0, -1), P(r1 + proud, y1, -1), P(r1 + proud, y1, 1)], mat)
            with m.shaded(0.8):
                m.poly([P(r0 + proud, y0, -1), P(r0, y0, -1), P(r1, y1, -1), P(r1 + proud, y1, -1)], mat)
                m.poly([P(r0, y0, 1), P(r0 + proud, y0, 1), P(r1 + proud, y1, 1), P(r1, y1, 1)], mat)


def capitol(lod):
    name, O = 'The Georgia State Capitol', ORIGINS['capitol']
    fp = local(max((b for b in records(name) if b.get('r') != 'dome'), key=lambda b: len(b['p']))['p'], O)
    ang, u, w, (u0, u1), (w0, w1) = min_rect(fp)
    # u runs along the building; w across it, and the west front (the portico) is the end of w that points west (-x)
    if u1 - u0 < w1 - w0:
        u, w = w, u
    if w[0] > 0:
        w = (-w[0], -w[1])
    X = lambda a, b: (a * u[0] + b * w[0], a * u[1] + b * w[1])
    near, far = lod == 'near', lod == 'far'
    L, LS = 'Limestone', 'LimestoneStone'
    PORCH, YB, YW, YE, YP = 42.3, 5.0, 20.0, 22.5, 23.8     # where the portico starts; basement, wall, entablature, parapet
    body = [X(p[0] * u[0] + p[1] * u[1], min(p[0] * w[0] + p[1] * w[1], PORCH)) for p in fp]
    body = outward(simplify(body, {'near': 0.4, 'mid': 1.6, 'far': 4.0}[lod]))
    m = Mesh()
    # the body: a rusticated basement, three floors of tall windows, an entablature and a parapet
    if not far:
        m.wall(body, SKIRT, YB, LS)
    m.wall(body, SKIRT if far else YB, YW, L, mats=[L if e[2] >= 3.2 else LS for e in edges(body)], fit=True)
    m.wall(body, YW, YP, LS)
    m.cap(body, YP, 'Roof')
    if near:
        m.ledge(body, YB - 0.6, YB, 0.25, LS)
        m.ledge(body, YE - 0.9, YE, 0.6, LS)
        E = edges(body)
        for i, (a, b, ln, mid, o) in enumerate(E):  # a pilaster wrapped round every outer corner, 0.25 m proud
            pa, pb, pl, _, po = E[i - 1]
            if ln < 3.0 or pl < 3.0 or po[0] * o[1] - po[1] * o[0] > -0.5:
                continue
            c, e = (a[0] - (o[0] + po[0]) * 0.35, a[1] - (o[1] + po[1]) * 0.35), ((b[0] - a[0]) / ln, (b[1] - a[1]) / ln)
            sq = lambda h: outward([(c[0] + (i * e[0] - j * e[1]) * h, c[1] + (i * e[1] + j * e[0]) * h) for i, j in ((-1, -1), (1, -1), (1, 1), (-1, 1))])
            m.wall(sq(0.6), YB, YW - 0.9, LS)
            m.prism(sq(0.75), YW - 0.9, YW, LS, bottom=True)

    def front(c, n, half):                         # the ends of a wall line through c that faces n, its left end first
        e = (n[1], -n[0])
        return (c[0] - e[0] * half, c[1] - e[1] * half), (c[0] + e[0] * half, c[1] + e[1] * half)
    neg = lambda v: (-v[0], -v[1])
    # the west portico: stone piers, a porch floor, six columns, entablature, pediment
    if far:
        m.wall(outward([X(-11.3, PORCH), X(11.3, PORCH), X(11.3, 47.2), X(-11.3, 47.2)]), SKIRT, YE, LS)
    else:
        for i in range(6):
            a = -10.0 + 4.0 * i
            m.prism(outward([X(a - 1.3, 44.6), X(a + 1.3, 44.6), X(a + 1.3, 47.4), X(a - 1.3, 47.4)]), SKIRT, YB, LS)
            if near:
                m.column(X(a, 46.0), 0.85, YB + 0.7, 19.3, 12, LS, base=0.6, capital=1.6, square=u)
            else:
                m.wall(outward([X(a - 0.75, 45.25), X(a + 0.75, 45.25), X(a + 0.75, 46.75), X(a - 0.75, 46.75)]), YB + 0.7, 19.3, LS)
        m.prism(outward([X(-11.8, PORCH), X(11.8, PORCH), X(11.8, 47.6), X(-11.8, 47.6)]), YB, YB + 0.7, LS, bottom=True)
        ent = outward([X(-11.5, PORCH), X(11.5, PORCH), X(11.5, 47.3), X(-11.5, 47.3)])
        m.prism(ent, 19.3, YE, LS, bottom=True)
        if near:
            m.ledge(ent, YE - 0.8, YE, 0.5, LS)
    # pediments: the portico, the east front, both fronts of each wing and the two ends
    def on_wall(c, n, half):
        """The pediment asked for near c facing n, fitted to the outline: moved out along n to the wall that stands
        furthest there, centred on that wall and no wider than it (the map's wings are not quite symmetric)."""
        e, lim = (n[1], -n[0]), half + 1.0
        al = lambda p: (p[0] - c[0]) * n[0] + (p[1] - c[1]) * n[1]
        la = lambda p: (p[0] - c[0]) * e[0] + (p[1] - c[1]) * e[1]
        d = max(al(p) for p in fp if abs(la(p)) <= lim)
        spans = [sorted((la(p), la(q))) for p, q in zip(fp, fp[1:] + fp[:1]) if min(al(p), al(q)) > d - 0.6]
        spans = [(max(a, -lim), min(b, lim)) for a, b in spans if min(b, lim) > max(a, -lim)]
        lo, hi = min(a for a, _ in spans), max(b for _, b in spans)
        mid = (lo + hi) / 2
        return (c[0] + n[0] * d + e[0] * mid, c[1] + n[1] * d + e[1] * mid), min(half, (hi - lo) / 2)
    gables = [(X(0, 47.3), w, 12.0, 5.4, 15.0)]
    if not far:
        fronts = [(X(-0.5, -30), neg(w), 7.7, 3.4, 11.0)]
        fronts += [(X(s * 42.0, t * 20), w if t > 0 else neg(w), 7.7, 3.4, 8.0) for s in (-1, 1) for t in (-1, 1)]
        fronts += [(X(s * 45, 0.0), u if s > 0 else neg(u), 7.6, 3.4, 8.0) for s in (-1, 1)]
        for c, n, half, rise, depth in fronts:
            c, half = on_wall(c, n, half)
            gables.append((c, n, half, rise, depth))
    for i, (c, n, half, rise, depth) in enumerate(gables):
        c = (c[0] + n[0] * (0.5 if near else 0.1), c[1] + n[1] * (0.5 if near else 0.1))
        p, q = front(c, n, half)
        m.gable(p, q, YE, rise, depth, LS, 'Roof', frame=0.9 if near else 0.0)
        if near and i:                             # four pilasters under each pediment (the portico has its columns)
            for t in (-0.88, -0.31, 0.31, 0.88):
                e = (q[0] - p[0], q[1] - p[1])
                k = (c[0] + e[0] * t / 2 - n[0] * 0.5, c[1] + e[1] * t / 2 - n[1] * 0.5)
                m.column(k, 0.6, YB, YW, 8, LS, base=0.5, capital=1.0, square=u, foot=True)
    if not far:                                    # the clerestories over the two atria
        for s in (-1, 1):
            r = outward([X(s * 24 - 5, -9), X(s * 24 + 5, -9), X(s * 24 + 5, 9), X(s * 24 - 5, 9)])
            m.wall(r, YP, 27.0, 'GlassDark', fit=True)
            top = (X(s * 24, 0)[0], 28.6, X(s * 24, 0)[1])
            for a, b in zip(r, r[1:] + r[:1]):
                m.tri((a[0], 27.0, a[1]), (b[0], 27.0, b[1]), top, 'Roof')
    # the dome: a square base, a drum with a ring of columns before tall windows, an attic, the gilded dome
    C = (0.0, 0.0)
    segs = {'near': 32, 'mid': 16, 'far': 8}[lod]
    turn = lambda prof, mat, **kw: m.lathe(prof, C, segs, mat, close_top=False, **kw)
    if not far:
        m.prism(outward(circle(C, 12.4 * math.sqrt(2), 4, ang + math.pi / 4)), YP, 27.0, LS, top='Roof')
    turn([(12.0, 27.0 if not far else YP), (12.0, 30.0), (10.0, 30.0)], LS)
    if near:
        with m.shaded(0.75):
            turn([(9.5, 30.0), (9.5, 41.5)], 'GlassDark', reps=8)
        turn([(10.0, 30.0), (10.0, 32.0), (9.5, 32.0)], LS)
        with m.shaded(SOFFIT):
            turn([(9.5, 39.5), (10.0, 39.5)], LS)
        turn([(10.0, 39.5), (10.0, 41.5)], LS)
        for i in range(16):                        # the piers between the sixteen windows, a column before each
            a0, a1 = (i - 0.5) * math.pi / 8 + 0.1, (i + 0.5) * math.pi / 8 - 0.1
            P = lambda r, a, y: (r * math.cos(a), y, r * math.sin(a))
            m.poly([P(10.0, a1, 32.0), P(10.0, a0, 32.0), P(10.0, a0, 39.5), P(10.0, a1, 39.5)], LS)
            with m.shaded(0.75):
                m.poly([P(10.0, a0, 32.0), P(9.5, a0, 32.0), P(9.5, a0, 39.5), P(10.0, a0, 39.5)], LS)
                m.poly([P(9.5, a1, 32.0), P(10.0, a1, 32.0), P(10.0, a1, 39.5), P(9.5, a1, 39.5)], LS)
            m.column((11.2 * math.cos(i * math.pi / 8), 11.2 * math.sin(i * math.pi / 8)), 0.55, 30.0, 40.6, 8, LS,
                     base=0.5, capital=1.0, square=(math.cos(i * math.pi / 8), math.sin(i * math.pi / 8)))
    else:
        turn([(10.0, 30.0), (10.0, 41.5)], 'LimestoneDrum', reps=8)
        if not far:
            for i in range(16):
                a = i * math.pi / 8
                m.wall(outward(circle((11.2 * math.cos(a), 11.2 * math.sin(a)), 0.7, 4, a + math.pi / 4)), 30.0, 40.6, LS)
    if far:
        turn([(10.0, 40.6), (11.9, 40.6), (11.9, 43.1), (10.6, 47.5)], LS)
    else:
        with m.shaded(SOFFIT):
            turn([(10.0, 40.6), (11.9, 40.6)], LS)
        turn([(11.9, 40.6), (11.9, 42.2), (12.5, 42.5), (12.5, 43.1), (11.0, 43.1), (11.0, 46.6), (11.4, 46.8), (11.4, 47.5), (10.6, 47.5)], LS)
    rings = {'near': 10, 'mid': 5, 'far': 3}[lod]
    t1 = math.acos(2.6 / 10.6)
    prof = [(10.6 * math.cos(t1 * j / rings), 47.5 + 18.5 * math.sin(t1 * j / rings)) for j in range(rings + 1)]
    turn(prof, 'Gold')
    if near:
        dome_ribs(m, C, prof, 16, 0.26, 0.2, 'Gold', math.pi / 16)
    # the lantern, its small gilded dome, the pedestal and the figure
    y = prof[-1][1]
    if far:                                        # the lantern as a block, its cap, the figure as a spike
        k = (83.0 - y - 12.2) / 7.0
        m.cap(outward(circle(C, prof[-1][0], segs)), y, 'Gold')
        m.lathe([(2.9, y), (2.9, y + 7.1)], C, 4, LS, close_top=False, a0=ang + math.pi / 4)
        m.lathe([(2.9, y + 7.1), (0.8, y + 10.9), (0.8, y + 12.2)], C, 4, 'Gold', close_top=False, a0=ang + math.pi / 4)
        m.lathe([(0.8 * k, y + 12.2), (0.4 * k, y + 12.2 + 4.8 * k), (0.0, 83.0)], C, 4, 'Plaster')
        return m
    ls = 8
    m.lathe([(2.6, y), (3.0, y), (3.0, y + 0.8), (1.9, y + 0.8)], C, ls, LS, close_top=False)
    if near:
        with m.shaded(0.8):
            m.lathe([(1.9, y + 0.8), (1.9, y + 6.4)], C, ls, 'GlassDark', close_top=False, reps=4)
        for i in range(8):
            a = (i + 0.5) * math.pi / 4
            m.column((2.5 * math.cos(a), 2.5 * math.sin(a)), 0.28, y + 0.8, y + 6.4, 6, LS, capital=0.5, square=(math.cos(a), math.sin(a)))
    else:                                          # the columns too thin to keep: a dark band between two stone ones
        m.lathe([(2.4, y + 0.8), (2.4, y + 6.4)], C, ls, 'GlassDark', close_top=False, reps=4)
    with m.shaded(SOFFIT):
        m.lathe([(1.9, y + 6.4), (3.1, y + 6.4)], C, ls, LS, close_top=False)
    m.lathe([(3.1, y + 6.4), (3.1, y + 7.1), (2.7, y + 7.1)], C, ls, LS, close_top=False)
    m.lathe([(2.7, y + 7.1), (2.3, y + 8.6), (1.4, y + 9.6), (0.7, y + 10.1), (0.7, y + 10.9)], C, ls, 'Gold')
    m.lathe([(0.7, y + 10.9), (0.9, y + 10.9), (0.9, y + 12.2)], C, ls, 'Plaster')
    figure(m, C, y + 12.2, 83.0, u, lod)                 # far: above
    return m


# ---------------------------------------------------------------- 6. the stadium
def stadium(lod):
    fp = outward(local(records('Mercedes-Benz Stadium')[0]['p'], ORIGINS['stadium']))
    near, far = lod == 'near', lod == 'far'
    TOP, RIM, EAVE, OC, ROOFC = 93.0, 84.0, 74.0, 50.0, 88.0     # wing tips, roof edge, glass top, opening radius, roof at it
    WIN, NW = 16 / 360, 7                          # the window's half width in turns, centred on east; the wings
    slot = (1 - 2 * WIN) / NW
    TH, PHI = 1.6, math.radians(38)                # a wing's thickness; the turn of its panel joints
    PM, GC = 'PanelMetal', 'GlassClear'
    m = Mesh()

    def polar(t, inset=0.0, y=0.0):                # the outline at angle 2 pi t, moved `inset` towards the middle
        x, z = ring_at(fp, t % 1.0)
        r = math.hypot(x, z)
        return (x * (1 - inset / r), y, z * (1 - inset / r))

    # ---- the wings: each a canted slab from the ground at its low end to a tip that laps over the next
    cols = {'near': [-0.04, 0.10, 0.24, 0.38, 0.52, 0.665, 0.81, 0.955, 1.10], 'mid': [-0.04, 0.10, 0.52, 0.81, 1.10],
            'far': [-0.04, 0.10, 0.52, 1.10]}[lod]
    yb = lambda s: 30.0 * (0.10 - s) / 0.14 if s < 0.10 else SKIRT if s <= 0.52 else 58.0 * (s - 0.52) / 0.58
    yt = lambda s: 82.0 + 11.0 * (s + 0.04) / 1.14
    folds = (0.36, 0.70) if near else ()           # each wing is folded twice: the part above stands 1.3 m further out
    for k in range(NW):
        t0 = WIN + k * slot

        def W(s, y, extra=0.0, back=0.0):
            x, _, z = polar(t0 + s * slot)
            r = math.hypot(x, z)
            out = 0.07 * max(y, 0.0) + 4.0 * min(max(s, 0.0), 1.1) - 1.0 + extra - back
            return (x * (1 + out / r), y, z * (1 + out / r))

        def uv(s, y):
            a = (t0 + s * slot) * 880.0            # metres round the outline
            return ((a * math.cos(PHI) + y * math.sin(PHI)) / 9.0, (-a * math.sin(PHI) + y * math.cos(PHI)) / 9.0)
        for s0, s1 in zip(cols, cols[1:]):
            lo0, lo1, hi0, hi1 = yb(s0), yb(s1), yt(s0), yt(s1)
            ys0 = [lo0] + [lo0 + (hi0 - lo0) * f for f in folds] + [hi0]
            ys1 = [lo1] + [lo1 + (hi1 - lo1) * f for f in folds] + [hi1]
            for j in range(len(ys0) - 1):
                e = 1.3 * j
                m.face((W(s1, ys1[j], e), W(s0, ys0[j], e), W(s0, ys0[j + 1], e), W(s1, ys1[j + 1], e)), PM,
                       (uv(s1, ys1[j]), uv(s0, ys0[j]), uv(s0, ys0[j + 1]), uv(s1, ys1[j + 1])))
                if j:                              # the riser under the fold
                    with m.shaded(0.55):
                        m.poly([W(s1, ys1[j], e - 1.3), W(s0, ys0[j], e - 1.3), W(s0, ys0[j], e), W(s1, ys1[j], e)], PM)
            e = 1.3 * len(folds)
            tip = not far or s1 == cols[-1]        # far: only what shows under the raised tip, and no thickness
            if tip:                                # the wing's back (split as its front is: the panel is twisted)
                with m.shaded(SOFFIT):
                    tb = 0.0 if far else TH
                    m.poly([W(s1, lo1, 0, tb), W(s1, hi1, e, TH), W(s0, hi0, e, TH), W(s0, lo0, 0, tb)], PM)
                    if not far and (lo0 > SKIRT or lo1 > SKIRT):  # the underside of the raking edge
                        m.poly([W(s0, lo0, 0, TH), W(s0, lo0), W(s1, lo1), W(s1, lo1, 0, TH)], PM)
            m.poly([W(s0, hi0, e, TH), W(s1, hi1, e, TH), W(s1, hi1, e), W(s0, hi0, e)], PM)       # the top edge
            ia, ib = polar(t0 + s0 * slot, 5.0, RIM), polar(t0 + s1 * slot, 5.0, RIM)
            with m.shaded(0.7):                    # the gutter behind the wing, down to the roof's edge
                m.poly([ia, ib, W(s1, hi1, e, TH), W(s0, hi0, e, TH)], 'Roof')
            if tip:                                # and its underside, seen from the foot of a raised tip
                with m.shaded(SOFFIT):
                    m.poly([W(s0, hi0, e, TH), W(s1, hi1, e, TH), ib, ia], PM)
        for s in (cols[-1], cols[0]):              # the end faces: the tip's, and the one tucked under the wing before
            for j in range(len(folds) + 1):
                f0, f1 = ([0.0] + list(folds) + [1.0])[j:j + 2]
                a, b = yb(s) + (yt(s) - yb(s)) * f0, yb(s) + (yt(s) - yb(s)) * f1
                q = [W(s, a, e * f0, TH), W(s, a, 1.3 * j), W(s, b, 1.3 * j), W(s, b, e * f1, TH)]       # back to the flat back
                with m.shaded(0.8):
                    m.poly(q if s > 0 else q[::-1], PM)
        if not far:                                # the doors under the raking edge: a canopy on posts, door frames
            tc = t0 + 0.80 * slot
            g, o = polar(tc, 5.0), polar(tc, -1.0)
            rx, rz = (o[0] - g[0]) / 6.0, (o[2] - g[2]) / 6.0
            Q = lambda along, out, y: (g[0] + rx * out - rz * along, y, g[2] + rz * out + rx * along)
            slab = outward([Q(-15, 0.2, 0)[::2], Q(15, 0.2, 0)[::2], Q(15, 7.0, 0)[::2], Q(-15, 7.0, 0)[::2]])
            m.prism(slab, 6.2, 7.0, 'Steel', bottom=True)
            if near:
                for along in (-13.5, -4.5, 4.5, 13.5):
                    m.beam(Q(along, 6.4, SKIRT), Q(along, 6.4, 6.2), 0.5, 'Steel')
                for along in (-12, -6, 0, 6, 12):
                    m.beam(Q(along, 0.3, SKIRT), Q(along, 0.3, 6.2), 0.3, 'Steel', d=0.6, ref=(rx, 0, rz))
                # raking steel in front of the glass, parallel to the wing's edge
                for f in (0.62, 0.78, 0.94):
                    a, b = polar(t0 + (f - 0.1) * slot, 3.2, 7.0), polar(t0 + (f + 0.16) * slot, 3.2, yb(f + 0.16) - 1.0)
                    if b[1] > a[1] + 4:
                        m.beam(a, b, 0.7, 'Steel')
    # ---- the glass behind the wings, from the window's one end round to its other
    ni = {'near': 44, 'mid': 22, 'far': 11}[lod]
    ts = [WIN + (1 - 2 * WIN) * i / ni for i in range(ni + 1)]
    inner = [polar(t, 5.0)[::2] for t in ts][::-1]                  # outward order: the angle falling
    m.wall(inner, SKIRT, EAVE, GC, fit=True, closed=False)
    m.wall(inner, EAVE, RIM, 'Steel', closed=False)
    # ---- the window: one flat wall of glass on the east, leaning out a little, with its grid of steel
    pa, pb = polar(WIN, 1.0), polar(-WIN, 1.0)     # its left end (seen from outside) and its right
    WL = math.dist(pa, pb)
    ex, ez = (pb[0] - pa[0]) / WL, (pb[2] - pa[2]) / WL
    nx, nz = -ez, ex
    V = lambda s, y, d=0.0: (pa[0] + ex * s + nx * (0.04 * max(y, 0.0) + d), y, pa[2] + ez * s + nz * (0.04 * max(y, 0.0) + d))
    WT = 78.0
    nc = max(2, round(WL / 7.5))
    for i in range(nc if not far else 1):
        s0, s1 = (WL * i / nc, WL * (i + 1) / nc) if not far else (0.0, WL)
        u0, u1 = (i, i + 1) if not far else (0, nc)
        m.face((V(s0, SKIRT), V(s1, SKIRT), V(s1, WT), V(s0, WT)), GC, ((u0, SKIRT / 9), (u1, SKIRT / 9), (u1, WT / 9), (u0, WT / 9)))
    m.poly([V(0, WT, 0.6), V(WL, WT, 0.6), V(WL, RIM + 2.0, 0.6), V(0, RIM + 2.0, 0.6)], PM)     # the fascia over it
    with m.shaded(SOFFIT):
        m.poly([V(0, WT), V(WL, WT), V(WL, WT, 0.6), V(0, WT, 0.6)], PM)
    for s, p in ((0.0, inner[-1]), (WL, inner[0])):                 # the returns from its ends to the glass behind
        q = [V(s, SKIRT), (p[0], SKIRT, p[1]), (p[0], RIM + 2.0, p[1]), V(s, RIM + 2.0)]
        m.poly(q[::-1] if s == 0.0 else q, PM)
    if near:
        for i in range(nc + 1):
            m.beam(V(WL * i / nc, SKIRT + 0.1, 0.45), V(WL * i / nc, WT, 0.45), 0.5, 'Steel', d=0.9, ref=(nx, 0, nz))
        for j in range(1, int(WT // 9) + 1):
            m.beam(V(0, j * 9.0, 0.4), V(WL, j * 9.0, 0.4), 0.7, 'Steel', d=0.5)
    # ---- the roof: a ring of foil cushions from the edge up to the round opening, eight petals lying on it
    rim = [(p[0], RIM, p[1]) for p in inner[::-1]] + [V(WL * (1 - i / nc), RIM + 2.0) for i in range(1, nc) if not far]
    oc = lambda p, r, y: (p[0] * r / math.hypot(p[0], p[2]), y, p[2] * r / math.hypot(p[0], p[2]))
    with m.shaded(0.84):
        for a, b in zip(rim, rim[1:] + rim[:1]):
            m.quad(b, a, oc(a, OC, ROOFC), oc(b, OC, ROOFC), 'Etfe')
    roof_y = lambda r: ROOFC - (ROOFC - RIM) * (r - OC) / 85.0
    for j in range(8):
        a = 2 * math.pi * (j + 0.5) / 8
        P = lambda da, r, lift=1.5: (r * math.cos(a + da), roof_y(r) + lift, r * math.sin(a + da))
        tri = [P(0.30, 118.0), P(-0.30, 118.0), P(0.36, OC + 1.5)]
        m.tri(*tri, 'Etfe')
        if not far:
            for p, q in zip(tri, tri[1:] + tri[:1]):
                m.poly([(p[0], p[1] - 1.5, p[2]), (q[0], q[1] - 1.5, q[2]), q, p], 'Steel')
    # ---- inside the opening: the ring of screens, the seats, the field
    ns = {'near': 32, 'mid': 16, 'far': 8}[lod]
    C = (0.0, 0.0)
    m.lathe([(OC, 80.0), (OC, ROOFC)], C, ns, 'Steel', close_top=False, inward=True)
    if far:
        m.cap(outward(circle(C, OC, ns)), 80.0, 'Steel')
        return m
    m.lathe([(OC, 80.0), (OC - 3.0, 80.0)], C, ns, 'Steel', close_top=False)
    m.lathe([(OC - 3.0, 62.0), (OC - 3.0, 80.0)], C, ns, 'Screen', close_top=False, inward=True)
    if near:
        m.lathe([(34.0, 24.0), (OC - 3.0, 62.0)], C, ns, 'Seats', close_top=False, inward=True)
        m.cap(outward(circle(C, 34.0, ns)), 24.0, 'Field')
    else:
        m.cap(outward(circle(C, OC - 3.0, ns)), 62.0, 'Seats')
    return m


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
