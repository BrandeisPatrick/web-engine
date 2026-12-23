"""Six South Beach landmarks for the Miami drive, each built from code at three levels from its baked footprint in
samples/public/miami/map/city.json (models.use('miami'); the shared helpers: models.py, shapes.py). No lettering,
logos or signs (the deco hotel's fin carries plain bands and neon edge lines). The names are neutral; the map names
they replace are data (NAMES).

The map is South Beach, 2.6 km square from South Pointe to 16th Street; its skyline is a few condo towers at the
south tip and on the bay, and the deco district between them. Chosen by what a driver sees from Ocean Drive,
Washington and Alton and at the ends of the streets:
  tower-tiered-crown   the tallest at the south tip: a sand-coloured tower of three wings, balconies between piers
                       and glazed bays at the wing ends, a loggia under a tiled roof on top and a round lantern on
                       columns under a tiled cone, lit at night
  tower-oval-glass     the white tower on the beach at the tip: balconies with glass railings wrap its curves, a
                       plain core on the land side; an open white ring on columns over the glass penthouse
  tower-curved-glass   the bent glass slab on the bay: glass-railed balconies between two broad white end walls
                       that carry a curved roof plane
  slab-trio            the bayfront slabs round a taller curved tower in the north-west: balcony bands between
                       plain end walls and cores with a dark joint at each side, three open parking decks at the
                       foot, the tower's lobby behind piers under a canopy
  tower-deco-hall      the old hall on Washington Avenue: a stucco block of round-headed and sash windows under a
                       tiled eave, a tower that steps in twice (a loggia of arches, a lit cupola) under tiled roofs
  low-deco-fin         the deco hotel on Ocean Drive, the street's postcard: a porch behind pylons under a canopy
                       with a neon edge, steel windows under eyebrows that run round two rounded corners, a stepped
                       parapet and the blue fin that rises through it with neon edge lines

Left out because the map does not hold them (outside its square: north of 16th Street or across the bay): the big
hotels up Collins Avenue, the downtown and Brickell towers, the causeways.

Walls stand on the map's outlines at every level, and a model has one outline at all three (the slabs' far level
alone is simplified, to 2 m), so its walls, their uvs and with them the windows that light are the same on both sides
of a switch. The near level adds depth behind the outline (the balconies' glass wall behind real slab edges and
railings, windows in reveals, a porch) and, above head height only, eyebrows, cornices and the fin up to 1.2 m in
front of it; a wall that is set back keeps the uvs it has on the flat levels.

The game's depth buffer tells two faces apart only when they are 0.1 m apart at 400 m, 0.9 m at 1200 m and 2.6 m at
the map's far corner (24 bits, near plane 0.1 m). So a light or a frame in front of a wall stands LIFT off it at the
near level, and at the lower levels it is laid in the wall's plane, side by side with the wall (the cupola's
openings, the fin's neon; the far level's fin is flush with the front).

Heights (the map's, where it has the tower; the fin and the crowns are drawn to known proportions):
  tower-tiered-crown 151.2 m; tower-oval-glass 149.1 m; tower-curved-glass 129 m; slab-trio 103.4 m (wings 49 m);
  tower-deco-hall 42.9 m; low-deco-fin 21 m to the fin's top (the block 12.4 m)
"""
import math

from materials import ARCH, BALCONY, STUCCO
from mesh import Mesh, RECESS, SKIRT, SOFFIT, circle, hull, min_rect, offset, outward, simplify
from models import GROUND, bbox_centre, edges, inside, local, records, turned
from shapes import facing, parts, scaled, side, up_poly

NAMES = {
    'tower-tiered-crown': 'Portofino Tower',
    'tower-oval-glass': 'Continuum on South Beach I',
    'tower-curved-glass': 'ICON at South Beach',
    'slab-trio': 'Flamingo Point',
    'tower-deco-hall': 'Old City Hall',
    'low-deco-fin': 'Hotel Breakwater South Beach',
}
LOBBY = 6.2          # a tower's foot: two floors of glass
PANE = 1.5           # a pane of the glazing tile
JOIN = 0.77          # two balcony edges that turn less than 40 degrees run on round their corner
LIFT = 0.12          # a face in front of another stands this far off it at the near level (see above)


def ring_of(name):
    return outward(simplify(outward(local(records(NAMES[name])[0]['p'], ORIGINS[name])), 0.2))


def middle(ring):
    return sum(p[0] for p in ring) / len(ring), sum(p[1] for p in ring) / len(ring)


def at(e, s, d=0.0, y=None):
    """The point s metres along the edge e and d behind it (in front of it: d < 0), at height y if given."""
    a, b, L, mid, o = e
    x, z = a[0] + (b[0] - a[0]) * s / L - o[0] * d, a[1] + (b[1] - a[1]) * s / L - o[1] * d
    return (x, z) if y is None else (x, y, z)


def quad(m, e, s0, s1, y0, y1, mat, d=0.0, uv=None):
    """An upright face over the edge from s0 to s1, y0 to y1, d behind it; uv(s, y) for a tile's material."""
    pts = [at(e, s0, d, y0), at(e, s1, d, y0), at(e, s1, d, y1), at(e, s0, d, y1)]
    if uv:
        m.face(pts, mat, [uv(s0, y0), uv(s1, y0), uv(s1, y1), uv(s0, y1)])
    else:
        m.poly(pts, mat)


def lid(m, e, s0, s1, y, d0, d1, mat, up=False, shade=0.55):
    """A level face over the edge from d0 to d1 behind it: a soffit, or with up a floor."""
    pts = [at(e, s0, d0, y), at(e, s0, d1, y), at(e, s1, d1, y), at(e, s1, d0, y)]
    with m.shaded(1.0 if up else shade):
        m.poly(pts[::-1] if up else pts, mat)


def level(m, pts, mat, up=True):
    """A face that looks up (or down) whatever order its corners come in."""
    n = sum((a[2] - b[2]) * (a[0] + b[0]) for a, b in zip(pts, pts[1:] + pts[:1]))
    m.poly(pts if (n > 0) == up else pts[::-1], mat)


def wrap_uv(s0, s1, n, y0, floor, e=None):
    """uvs of a tile that wraps both ways (four bays and four floors a tile): n bays from s0 to s1, floors from y0.
    With the edge e the wall starts some whole tiles along, by where the edge stands: the same picture, but the night
    layer numbers a tile's repeats, and walls that shared the numbers would light the same windows."""
    shift = int(abs(e[0][0]) * 0.71 + abs(e[0][1]) * 1.37) % 8 if e else 0
    return lambda s, y: ((s - s0) / (s1 - s0) * n / 4 + shift, (y - y0) / floor / 4)


def row_uv(s0, s1, n, row, ya, yb):
    """uvs of one row of the stucco tile: n bays from s0 to s1, the floor ya..yb. Every floor starts some whole
    tiles further along: the same picture, but the night layer numbers a tile's repeats, and floors that shared
    the numbers would light the same windows one above the other."""
    return lambda s, y: ((s - s0) / (s1 - s0) * n / 4 + int(ya * 3), (row + 0.006 + 0.988 * (y - ya) / (yb - ya)) / 4)


def floors(m, ring, kinds, y0, n, floor, lod, mat, trim, glaze='GlazeAqua', depth=1.5, pier=0.7, bay=3.6):
    """n floors from y0 on the outward ring, an edge a kind: 'b' balconies (the tile material mat) between two piers,
    or on round a corner that turns little to the next 'b' edge; 'g' a glazed bay; 's' a plain wall with a glazed
    slot up its middle; 'j' a plain core between two wings, a dark joint at each side; 'p' plain; None no wall.
    The lower levels are flat on the outline; the far level's walls start at the ground (it has no lobby or decks
    under them) and it has no piers under 2 m. The near level sets the balconies' glass wall back by depth behind
    the slab edges and railings, which stay on the outline as the tile's own share of a floor (so the wall keeps its
    uvs, its painted shade and its lit windows), with a soffit a floor. Returns the piers [(edge, s0, s1)]."""
    y1, yb = y0 + n * floor, SKIRT if lod == 'far' else y0
    E, N, inner, piers, kinds = edges(ring), len(ring), offset(ring, -depth), [], list(kinds)
    runs = lambda i: kinds[i % N] == 'b' and kinds[(i - 1) % N] == 'b' and \
        E[i % N][4][0] * E[(i - 1) % N][4][0] + E[i % N][4][1] * E[(i - 1) % N][4][1] > JOIN
    span = lambda i: (0.0 if runs(i) else pier, E[i][2] if runs(i + 1) else E[i][2] - pier)
    short = lambda i: kinds[i] == 'b' and span(i)[1] - span(i)[0] < 1.2
    while any(short(i) for i in range(N)):                                  # an edge too short for a balcony is plain
        kinds[next(i for i in range(N) if short(i))] = 'p'
    V = lambda p, y: (p[0], y, p[1])
    for i, e in enumerate(E):
        k, L = kinds[i], e[2]
        if k is None:
            continue
        if k == 'p' or (k == 'j' and lod == 'far'):
            quad(m, e, 0, L, yb, y1, trim)
        elif k == 'g':
            quad(m, e, 0, L, yb, y1, glaze, uv=wrap_uv(0, L, max(1, round(L / PANE)), y0, floor, e))
        elif k == 's':
            a, b = L / 2 - 1.5 * PANE, L / 2 + 1.5 * PANE
            quad(m, e, 0, a, yb, y1, trim)
            quad(m, e, a, b, yb, y1, glaze, uv=wrap_uv(a, b, 3, y0, floor, e))
            quad(m, e, b, L, yb, y1, trim)
        elif k == 'j':
            w = min(0.6, L / 4)
            quad(m, e, 0, w, y0, y1, 'ConcreteDark')
            quad(m, e, w, L - w, y0, y1, trim)
            quad(m, e, L - w, L, y0, y1, 'ConcreteDark')
        else:
            j0, j1, (s0, s1) = runs(i), runs(i + 1), span(i)
            nb = max(1, round((s1 - s0) / bay))
            if nb > 1 and bay > 2 * PANE:
                nb = 2 * max(1, round((s1 - s0) / bay / 2))              # whole homes of two bays
            uv = wrap_uv(s0, s1, nb, y0, floor, e)
            if lod == 'far' and pier < 2.0:
                quad(m, e, 0, L, yb, y1, mat, uv=wrap_uv(0, L, nb, y0, floor, e))
                continue
            for a, b in ((0.0, s0), (s1, L)):
                if b - a > 1e-6:
                    quad(m, e, a, b, yb, y1, trim)
                    piers.append((e, a, b))
            if lod != 'near':
                quad(m, e, s0, s1, yb, y1, mat, uv=uv)
                continue
            a0, b0 = at(e, s0), at(e, s1)
            A, B = inner[i] if j0 else at(e, s0, depth), inner[(i + 1) % N] if j1 else at(e, s1, depth)
            m.face([V(A, y0), V(B, y0), V(B, y1), V(A, y1)], mat, [uv(s0, y0), uv(s1, y0), uv(s1, y1), uv(s0, y1)])
            with m.shaded(0.8):
                if not j0:
                    m.poly([V(a0, y0), V(A, y0), V(A, y1), V(a0, y1)], trim)
                if not j1:
                    m.poly([V(B, y0), V(b0, y0), V(b0, y1), V(B, y1)], trim)
            for f in range(n + 1):
                y = y0 + f * floor
                with m.shaded(0.55):
                    m.poly([V(a0, y), V(A, y), V(B, y), V(b0, y)], trim)
                if f < n:
                    quad(m, e, s0, s1, y, y + BALCONY['rail'] * floor, mat, uv=uv)
    return piers


def lobby(m, ring, y, lod, trim, skip=()):
    """A tower's foot up to y: lit glass under a lintel; the near level sets the glass back between piers, in a
    steel frame (the mid level's is as much darker as they hide), the far level has none (floors)."""
    if lod == 'near':
        m.arcade(ring, SKIRT, y - 1.0, y, trim, 'LobbyWarm', 5.0, 0.8, 1.2, skip=skip)
        for i, e in enumerate(edges(ring)):                                 # the frame: a transom, a mullion every 1.5 m
            if i in skip or e[2] < 2.5:
                continue
            bays = max(1, round(e[2] / 5.0))
            quad(m, e, 0.8, e[2] - 0.8, 2.7, 2.85, 'Steel', d=1.05)
            for k in range(bays):
                a, b = max(k * e[2] / bays + 0.4, 0.8), min((k + 1) * e[2] / bays - 0.4, e[2] - 0.8)
                panes = round((b - a) / 1.5)
                for j in range(1, panes):
                    quad(m, e, a + (b - a) * j / panes - 0.05, a + (b - a) * j / panes + 0.05, SKIRT, y - 1.0, 'Steel', d=1.05)
    elif lod == 'mid':
        with m.shaded(RECESS * 0.7):
            m.wall(ring, SKIRT, y - 1.0, 'LobbyWarm', mats=[None if i in skip else 'LobbyWarm' for i in range(len(ring))])
        m.wall(ring, y - 1.0, y, trim, mats=[None if i in skip else trim for i in range(len(ring))])


def tiles(m, pts):
    """A roof slope in barrel tiles: pts[0] -> pts[1] is the eaves, six courses from there to the highest point."""
    a, b = pts[0], pts[1]
    L = math.dist(a, b) or 1.0
    t = [(b[i] - a[i]) / L for i in range(3)]
    rel = [[p[i] - a[i] for i in range(3)] for p in pts]
    along = [sum(r[i] * t[i] for i in range(3)) for r in rel]
    up = [math.sqrt(max(0.0, sum(x * x for x in r) - s * s)) for r, s in zip(rel, along)]
    uvs = [(s / 6.0, (STUCCO['roof'] + 0.006 + 0.988 * h / (max(up) or 1.0)) / 4) for s, h in zip(along, up)]
    if sum((p[2] - q[2]) * (p[0] + q[0]) for p, q in zip(pts, pts[1:] + pts[:1])) < 0:       # it looks down: turn it
        pts, uvs = pts[::-1], uvs[::-1]
    m.face(pts, 'RoofTile', uvs)


def hip(m, A, ya, B, yb):
    """Tiled slopes from the outward ring A at ya up to the ring B at yb (as many points, or one: the apex)."""
    for k in range(len(A)):
        a0, a1, b0, b1 = A[k], A[(k + 1) % len(A)], B[k % len(B)], B[(k + 1) % len(B)]
        pts = [(a0[0], ya, a0[1]), (a1[0], ya, a1[1]), (b1[0], yb, b1[1]), (b0[0], yb, b0[1])]
        tiles(m, pts[:3] if math.dist(b0, b1) < 1e-6 else pts)


def reveal(m, e, s0, s1, y0, y1, d, mat, sill=False):
    """The sides of an opening set back by d: its jambs and head, the sill where it is seen from above."""
    with m.shaded(0.8):
        m.poly([at(e, s0, 0, y0), at(e, s0, d, y0), at(e, s0, d, y1), at(e, s0, 0, y1)], mat)
        m.poly([at(e, s1, d, y0), at(e, s1, 0, y0), at(e, s1, 0, y1), at(e, s1, d, y1)], mat)
        if sill:
            m.poly([at(e, s0, d, y0), at(e, s0, 0, y0), at(e, s1, 0, y0), at(e, s1, d, y0)], mat)
    lid(m, e, s0, s1, y1, 0, d, mat, shade=SOFFIT)


def arches(m, e, s0, s1, ya, yb, mat, trim, n, depth):
    """n round-headed openings of the stucco tile's arched row from s0 to s1 on the floor ya..yb, opened: the wall
    round each, the tile's window set back by depth, the reveal."""
    row, x0, x1, wy0, wy1 = STUCCO['arched']
    sp, ry = ARCH
    uv = row_uv(s0, s1, n, row, ya, yb)
    w, h, segs = (s1 - s0) / n, yb - ya, 6
    yw = ya + wy0 * h
    quad(m, e, s0, s1, ya, yw, mat, uv=uv)
    for k in range(n):
        c, rx = s0 + (k + 0.5) * w, (x1 - x0) / 2 * w
        hole = [(c - rx, yw), (c - rx, ya + sp * h)]
        hole += [(c - rx * math.cos(math.pi * j / segs), ya + (sp + ry * math.sin(math.pi * j / segs)) * h) for j in range(1, segs)]
        hole += [(c + rx, ya + sp * h), (c + rx, yw)]
        wall = [(s0 + k * w, yw)] + hole + [(s0 + (k + 1) * w, yw), (s0 + (k + 1) * w, yb), (s0 + k * w, yb)]
        m.face([at(e, s, 0, y) for s, y in wall], mat, [uv(s, y) for s, y in wall])
        with m.shaded(RECESS):
            m.face([at(e, s, depth, y) for s, y in hole[::-1]], mat, [uv(s, y) for s, y in hole[::-1]])
        with m.shaded(0.62):
            for (sa, y_a), (sb, y_b) in zip(hole, hole[1:]):
                m.poly([at(e, sa, 0, y_a), at(e, sa, depth, y_a), at(e, sb, depth, y_b), at(e, sb, 0, y_b)], trim)
            if yw < 2.5:
                m.poly([at(e, c - rx, depth, yw), at(e, c - rx, 0, yw), at(e, c + rx, 0, yw), at(e, c + rx, depth, yw)], trim)


def storeys(m, e, levels, mat, trim, kind, lod, s0=0.0, s1=None, bay=4.0, depth=0.3):
    """Floors of the stucco tile over the edge from s0 to s1: levels = [(ya, yb)], a face a floor in the row `kind`
    (materials.STUCCO), whole bays near `bay`. The near level opens the windows the tile paints: the same tile set
    back by depth behind real jambs and heads, so only the depth changes at the switch."""
    s1 = e[2] if s1 is None else s1
    n = max(1, round((s1 - s0) / bay))
    w = (s1 - s0) / n
    row, x0, x1, wy0, wy1 = STUCCO[kind]
    x0, x1, wy0, wy1 = x0 - 0.025, x1 + 0.025, wy0 - 0.02, wy1 + 0.03       # with the frame the tile paints round the glass
    for ya, yb in levels:
        uv = row_uv(s0, s1, n, row, ya, yb)
        if lod != 'near':
            quad(m, e, s0, s1, ya, yb, mat, uv=uv)
        elif kind == 'arched':
            arches(m, e, s0, s1, ya, yb, mat, trim, n, depth)
        else:
            lo, hi = ya + wy0 * (yb - ya), ya + wy1 * (yb - ya)
            quad(m, e, s0, s1, ya, lo, mat, uv=uv)
            quad(m, e, s0, s1, hi, yb, mat, uv=uv)
            for k in range(n + 1):
                quad(m, e, s0 + (k - 1 + x1) * w if k else s0, s0 + (k + x0) * w if k < n else s1, lo, hi, mat, uv=uv)
            for k in range(n):
                a, b = s0 + (k + x0) * w, s0 + (k + x1) * w
                with m.shaded(0.8):
                    quad(m, e, a, b, lo, hi, mat, d=depth, uv=uv)
                reveal(m, e, a, b, lo, hi, depth, trim, sill=lo < 2.5)


def walk(ring, n):
    """n points evenly spaced along the ring."""
    E = edges(ring)
    total, out, k, acc = sum(e[2] for e in E), [], 0, 0.0
    for j in range(n):
        s = total * j / n
        while acc + E[k][2] < s:
            acc += E[k][2]
            k += 1
        out.append(at(E[k], s - acc))
    return out


# ---------------------------------------------------------------- 1. the sand tower under a loggia and a lantern
def tower_tiered_crown(lod):
    name, H = 'tower-tiered-crown', HEIGHTS['tower-tiered-crown']
    m = Mesh()
    m.grade = GROUND
    ring = ring_of(name)
    c = middle(ring)
    # three wings: balconies along their sides and round the curves between them, glazed bays on the stepped ends
    tip = lambda e: math.dist(e[3], c) > 28.0 and e[2] < 13.0
    kinds = [('g' if e[2] >= 3.2 else 'p') if tip(e) else 'b' for e in edges(ring)]
    TOP, N, sand = 130.2, 40, 'TrimSand'
    lobby(m, ring, LOBBY, lod, sand)
    floors(m, ring, kinds, LOBBY, N, (TOP - LOBBY) / N, lod, 'BalconySand', sand, 'GlazeSand')
    m.cap(ring, TOP, 'Roof')
    # the crown sits on the shaft: a lit loggia a step in, a tiled roof up to the lantern's floor
    t1 = scaled(outward(simplify(ring, 1.5)), 0.84, c)
    Y1, Y2, Y3 = TOP + 6.2, TOP + 7.2, 141.4
    if lod == 'near':
        m.ledge(ring, TOP - 0.7, TOP + 0.5, 0.5, sand, over=False)
        m.arcade(t1, TOP, Y1, Y2, sand, 'LobbyWarm', 3.4, 0.55, 0.9)
    else:
        with m.shaded(RECESS * 0.6):                                        # as much as the columns and the lintel hide
            m.wall(t1, TOP, Y1 if lod == 'mid' else Y2, 'LobbyWarm')
        if lod == 'mid':
            m.wall(t1, Y1, Y2, sand)
    top = scaled(t1, 0.5, c)
    hip(m, offset(t1, 0.6) if lod == 'near' else t1, Y2, top, Y3)
    m.cap(top, Y3, 'Roof')
    # the lantern: a lit drum behind columns, a ring beam, a tiled cone and a finial
    segs = {'near': 12, 'mid': 12, 'far': 6}[lod]
    Y4, Y5 = 145.6, 146.5
    m.lathe([(6.0, Y3), (6.0, Y4)], c, segs, 'GlowWarm', close_top=False)
    if lod == 'near':
        for p in circle(c, 7.4, 12, math.pi / 12):
            m.lathe([(0.48, Y3), (0.42, Y4)], p, 6, sand, close_top=False)
    elif lod == 'mid':
        for k in range(12):
            a = (k + 0.5) * math.pi / 6
            p, t = (c[0] + 7.4 * math.cos(a), c[1] + 7.4 * math.sin(a)), (-0.55 * math.sin(a), 0.55 * math.cos(a))
            m.poly([(p[0] + t[0], Y3, p[1] + t[1]), (p[0] - t[0], Y3, p[1] - t[1]), (p[0] - t[0], Y4, p[1] - t[1]), (p[0] + t[0], Y4, p[1] + t[1])], sand)
    m.lathe([(7.9, Y4), (7.9, Y5)], c, segs, sand, close_top=False, smooth=False)
    if lod != 'far':
        m.cap(outward(circle(c, 7.9, segs)), Y4, sand, up=False)
    m.cap(outward(circle(c, 8.6, segs)), Y5, sand, up=False)
    hip(m, outward(circle(c, 8.6, segs)), Y5, [c], H - 0.8)
    m.lathe([(0.35, H - 1.0), (0.22, H - 0.4), (0.0, H)], c, 4, sand, smooth=False)
    return m


# ---------------------------------------------------------------- 2. the white tower under an open ring
def tower_oval_glass(lod):
    name, H = 'tower-oval-glass', HEIGHTS['tower-oval-glass']
    m = Mesh()
    m.grade = GROUND
    ring = ring_of(name)
    c = middle(ring)
    # balconies wrap the curves; the block on the land side is the core: plain, glass up its faces
    core = lambda e: e[3][0] < 0 and e[3][1] < -14
    kinds = [('g' if e[2] > 10 else 's' if e[2] > 6 else 'p') if core(e) else 'b' if e[2] > 2.6 else 'p' for e in edges(ring)]
    TOP, N, white = 139.5, 43, 'TrimWhite'
    lobby(m, ring, LOBBY, lod, white)
    floors(m, ring, kinds, LOBBY, N, (TOP - LOBBY) / N, lod, 'BalconyWhite', white)
    m.cap(ring, TOP, 'Roof')
    if lod == 'near':
        m.ledge(ring, TOP - 0.5, TOP + 0.4, 0.4, white, over=False)
    # the crown: a glass penthouse, and round it an open ring on columns that stand on the roof's edge
    halo = outward(simplify(scaled(hull(ring), 0.92, c), {'near': 0.5, 'mid': 1.2, 'far': 2.5}[lod]))
    Y1, Y2 = TOP + 4.2, H - 2.8
    pent = scaled(halo, 0.72, c)
    m.wall(pent, TOP, Y1, 'GlazeAqua', fit=True)
    m.cap(pent, Y1, 'Roof')
    cols, r = {'near': (16, 0.45), 'mid': (16, 0.5), 'far': (8, 0.8)}[lod]
    for p in walk(scaled(halo, 0.95, c), cols):
        if not inside(p, ring):
            continue
        if lod == 'near':
            m.lathe([(r, TOP), (r, Y2)], p, 6, white, close_top=False)
        else:
            m.beam((p[0], TOP, p[1]), (p[0], Y2, p[1]), 2 * r, white)
    inner = offset(halo, -2.0)
    m.wall(halo, Y2, H, white)
    m.wall(inner[::-1], Y2, H, 'GlowWhite' if lod != 'far' else white)      # the ring's inside, lit
    for k in range(len(halo)):
        a, b, a1, b1 = halo[k], halo[(k + 1) % len(halo)], inner[k], inner[(k + 1) % len(halo)]
        with m.shaded(0.6):
            m.poly([(a[0], Y2, a[1]), (a1[0], Y2, a1[1]), (b1[0], Y2, b1[1]), (b[0], Y2, b[1])], white)
        m.poly([(a[0], H, a[1]), (b[0], H, b[1]), (b1[0], H, b1[1]), (a1[0], H, a1[1])], 'Roof')
    return m


# ---------------------------------------------------------------- 3. the bent glass slab between two white ends
def tower_curved_glass(lod):
    name, H = 'tower-curved-glass', HEIGHTS['tower-curved-glass']
    m = Mesh()
    m.grade = GROUND
    ring = ring_of(name)
    rot, u, w, (u0, u1), (w0, w1) = min_rect(ring)
    if u1 - u0 < w1 - w0:
        u, w, u0, u1, w0, w1 = w, u, w0, w1, u0, u1
    # glass-railed balconies along the two long faces, a broad white wall at each end (glass up its middle)
    kinds = ['s' if abs(e[4][0] * u[0] + e[4][1] * u[1]) > 0.7 else 'b' for e in edges(ring)]
    TOP, N, white = 120.9, 37, 'TrimWhite'
    uc, hu = (u0 + u1) / 2, (u1 - u0) / 2 + 0.8
    along = lambda p: p[0] * u[0] + p[1] * u[1] - uc
    arc = lambda p: H - 5.5 * (along(p) / hu) ** 2                          # the roof plane's top over a plan point
    lobby(m, ring, LOBBY, lod, white)
    piers = floors(m, ring, kinds, LOBBY, N, (TOP - LOBBY) / N, lod, 'BalconyAqua', white, depth=1.3, pier=4.0)
    m.cap(ring, TOP, 'Roof')
    # the ends stand on above the roof and carry the plane: a shell that rises to the middle, a little past the walls
    FIN = arc((u[0] * (uc + hu), u[1] * (uc + hu))) - 0.45
    for e, k in zip(edges(ring), kinds):
        if k == 's':
            quad(m, e, 0, e[2], TOP, FIN, white)
    for e, a, b in piers:
        quad(m, e, a, b, TOP, FIN, white)
    plate = offset(ring, 0.8)
    cuts = {'near': 10, 'mid': 6, 'far': 4}[lod]

    def chord(k):
        """The plate's two edges where the long axis is at station k: plan points on its low and high side."""
        v = uc + (hu - 0.4) * (2 * k / cuts - 1)
        hits = []
        for a, b in zip(plate, plate[1:] + plate[:1]):
            ua, ub = a[0] * u[0] + a[1] * u[1], b[0] * u[0] + b[1] * u[1]
            if (ua - v) * (ub - v) <= 0 and abs(ub - ua) > 1e-9:
                t = (v - ua) / (ub - ua)
                hits.append((a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t))
        hits.sort(key=lambda p: p[0] * w[0] + p[1] * w[1])
        return hits[0], hits[-1]
    C = [chord(k) for k in range(cuts + 1)]
    T = lambda p, dy=0.0: (p[0], arc(p) + dy, p[1])
    for (a0, a1), (b0, b1) in zip(C, C[1:]):
        up_poly(m, [T(a0), T(a1), T(b1), T(b0)], 'Roof')
        with m.shaded(0.85):
            level(m, [T(a0, -0.45), T(a1, -0.45), T(b1, -0.45), T(b0, -0.45)], white, up=False)
        facing(m, [T(a0, -0.45), T(b0, -0.45), T(b0), T(a0)], (-w[0], -w[1]), white)       # its two long edges
        facing(m, [T(a1, -0.45), T(b1, -0.45), T(b1), T(a1)], w, white)
    for (a0, a1), sgn in ((C[0], -1), (C[-1], 1)):
        facing(m, [T(a0, -0.45), T(a1, -0.45), T(a1), T(a0)], (u[0] * sgn, u[1] * sgn), white)
    # under it a glass penthouse
    pent = scaled(ring, 0.7, (u[0] * uc + w[0] * (w0 + w1) / 2, u[1] * uc + w[1] * (w0 + w1) / 2))
    for a, b in zip(pent, pent[1:] + pent[:1]):
        side(m, a, b, TOP, TOP, arc(a) - 0.45, arc(b) - 0.45, 'GlazeAqua')
    return m


# ---------------------------------------------------------------- 4. three bayfront slabs round a curved tower
def feet(P, i):
    """Per edge of part i: the height its wall starts at (what stands outside it), or None where a part hides it."""
    q, out = P[i], []
    others = [r for j, r in enumerate(P) if j != i]
    for a, b, L, mid, o in edges(q['ring']):
        if any(inside((mid[0] - o[0] * 0.3, mid[1] - o[1] * 0.3), r['ring']) and r['h'] > q['h'] for r in others):
            out.append(None)
            continue
        low = min(max((r['h'] for r in others if inside((a[0] + (b[0] - a[0]) * f + o[0] * 0.3, a[1] + (b[1] - a[1]) * f + o[1] * 0.3), r['ring'])),
                      default=0.0) for f in (1 / 6, 1 / 2, 5 / 6))
        out.append(None if low >= q['h'] else low)
    return out


def decks(m, e, s0, s1, y1, n, lod, trim):
    """n open parking decks up to y1 from s0 to s1 on the edge: a parapet, the dark of the deck, the slab's edge.
    The near level sets the dark back behind columns, under a soffit and a strip of light."""
    h, D = y1 / n, 2.0
    for k in range(n + 1):
        y = k * h
        quad(m, e, s0, s1, y - 0.35 if k else SKIRT, min(y + 1.1, y1), trim)
        if k == n:
            break
        if lod != 'near':
            quad(m, e, s0, s1, y + 1.1, y + h - 0.35, 'ConcreteDark')
            continue
        with m.shaded(0.75):
            quad(m, e, s0, s1, y + 1.1, y + h - 0.35, 'ConcreteDark', d=D)
        quad(m, e, s0, s1, y + h - 0.75, y + h - 0.6, 'GlowDeck', d=D - LIFT)
        lid(m, e, s0, s1, y + h - 0.35, 0, D, trim, shade=SOFFIT)
        if k == 0:
            lid(m, e, s0, s1, y + 1.1, 0, D, trim, up=True)
    if lod == 'near':
        cols = max(1, round((s1 - s0) / 9.0))
        for k in range(cols + 1):
            c = min(max(s0 + (s1 - s0) * k / cols, s0 + 0.3), s1 - 0.3)
            quad(m, e, c - 0.3, c + 0.3, 1.1, y1 - 0.35, trim, d=0.3)
            with m.shaded(0.8):
                m.poly([at(e, c - 0.3, D, 1.1), at(e, c - 0.3, 0.3, 1.1), at(e, c - 0.3, 0.3, y1 - 0.35), at(e, c - 0.3, D, y1 - 0.35)], trim)
                m.poly([at(e, c + 0.3, 0.3, 1.1), at(e, c + 0.3, D, 1.1), at(e, c + 0.3, D, y1 - 0.35), at(e, c + 0.3, 0.3, y1 - 0.35)], trim)


def slab_trio(lod):
    name, H = 'slab-trio', HEIGHTS['slab-trio']
    m = Mesh()
    m.grade = GROUND
    P = parts(NAMES[name], ORIGINS[name], tol=2.0 if lod == 'far' else 0.2)
    BASE, TOP, white = 10.4, 100.4, 'TrimWhite'
    for i, q in enumerate(P):
        ring, ft = q['ring'], feet(P, i)
        E = edges(ring)
        if q['h'] > 60:
            # the tower: balconies all round over a lobby; where a slab stands against it, a plain wall above its roof
            kinds = [None if f is None or f > 0 else 'b' for f in ft]
            for e, f in zip(E, ft):
                if f:
                    quad(m, e, 0, e[2], f, TOP, white)
            lobby(m, ring, LOBBY, lod, white, skip=[k for k, v in enumerate(kinds) if v is None])
            floors(m, ring, kinds, LOBBY, 30, (TOP - LOBBY) / 30, lod, 'BalconyWhite', white)
            m.cap(ring, TOP, 'Roof')
            plant = scaled(ring, 0.55)
            for y0, y1, mat in ((TOP, H - 1.5, white), (H - 1.5, H - 1.1, white if lod == 'far' else 'GlowWhite'), (H - 1.1, H, white)):
                m.wall(plant, y0, y1, mat)
            m.cap(plant, H, 'Roof')
            if lod == 'near':                                               # the entrance: a canopy on the street side
                street = [k for k, e in enumerate(E) if kinds[k] and e[4][0] > 0.75]
                skip = [k for k in range(len(E)) if k not in street]
                m.ledge(ring, 4.4, 4.75, 1.0, white, skip=skip)
                m.wall(offset(ring, 1.0 + LIFT), 4.42, 4.5, 'GlowWarm', mats=[None if k in skip else 'GlowWarm' for k in range(len(E))])
            continue
        # a slab: balcony floors on its long faces over the parking decks, plain ends and cores
        kinds = [None if f is None else 'b' if e[2] > 30 else 's' if e[2] > 9.5 else 'j' for e, f in zip(E, ft)]
        n, top = 12, q['h']
        floors(m, ring, kinds, BASE, n, (top - 1.0 - BASE) / n, lod, 'BalconyWhite', white, pier=1.2)
        m.wall(ring, top - 1.0, top, white, mats=[k and white for k in kinds])
        m.cap(ring, top, 'Roof')
        for e, k in zip(E, kinds):
            if k == 'b' and lod != 'far':
                quad(m, e, 0, 1.2, SKIRT, BASE, white)
                quad(m, e, e[2] - 1.2, e[2], SKIRT, BASE, white)
                decks(m, e, 1.2, e[2] - 1.2, BASE, 3, lod, white)
            elif k and lod != 'far':
                quad(m, e, 0, e[2], SKIRT, BASE, white)
    return m


# ---------------------------------------------------------------- 5. the old hall with the stepped tower
def tower_deco_hall(lod):
    name, H = 'tower-deco-hall', HEIGHTS['tower-deco-hall']
    m = Mesh()
    m.grade = GROUND
    ring = ring_of(name)
    rot, u, w, (u0, u1), (w0, w1) = min_rect(ring)
    T = turned(rot)
    cu, cw = (u0 + u1) / 2, (w0 + w1) / 2
    c = T(cu, cw)
    sq = lambda h: outward([T(cu - h, cw - h), T(cu + h, cw - h), T(cu + h, cw + h), T(cu - h, cw + h)])
    cream, trim, near = 'StuccoCream', 'StuccoTrim', lod == 'near'
    # the block: round-headed windows at the street, two floors of sash windows, a cornice under a tiled eave
    G, F, B1 = 5.0, 3.6, 12.2
    m.wall(ring, SKIRT, 0.0, trim)
    for e in edges(ring):
        storeys(m, e, [(0.0, G)], cream, trim, 'arched', lod, bay=4.0, depth=0.45)
        storeys(m, e, [(G, G + F), (G + F, B1)], cream, trim, 'sash', lod, bay=4.0)
    if near:
        m.ledge(ring, B1 - 0.35, B1 + 0.15, 0.45, trim)
        for e in edges(ring):                                               # the entrances: a balcony over three arches
            if e[2] > 30:
                a, b = e[2] / 2 - 6.0, e[2] / 2 + 6.0
                m.prism([at(e, a, -0.9), at(e, b, -0.9), at(e, b, 0), at(e, a, 0)], G - 0.25, G + 0.95, trim, bottom=True)
                lid(m, e, a + 0.5, b - 0.5, G - 0.25 - LIFT, -0.6, -0.3, 'GlowWarm', shade=1.0)
    deck = offset(ring, -1.0)
    hip(m, offset(ring, 0.45) if near else ring, B1 + 0.15 if near else B1, deck, B1 + 1.1)
    m.cap(deck, B1 + 1.1, 'Roof')
    # the tower on the block's middle: five floors, a cornice and a tiled step in
    S1, Y1 = sq(6.8), 13.0 + 5 * F
    m.wall(S1, B1, 13.0, trim)
    for e in edges(S1):
        storeys(m, e, [(13.0 + k * F, 13.0 + (k + 1) * F) for k in range(5)], cream, trim, 'sash', lod, bay=4.5)
    if near:
        m.ledge(S1, Y1 - 0.4, Y1 + 0.2, 0.5, trim, over=False)
    hip(m, sq(7.3 if near else 6.8), Y1 + 0.2 if near else Y1, sq(5.5), Y1 + 1.8)
    # a loggia of three arches a side, a cornice and a tiled step in
    S2, Y2 = sq(5.4), Y1 + 1.8 + 4.6
    for e in edges(S2):
        storeys(m, e, [(Y1 + 1.8, Y2)], cream, trim, 'arched', lod, bay=3.6, depth=0.6)
    if near:
        m.ledge(S2, Y2 - 0.35, Y2 + 0.15, 0.45, trim, over=False)
    hip(m, sq(5.85 if near else 5.4), Y2 + 0.15 if near else Y2, sq(3.5), Y2 + 1.4)
    # the cupola: a lit opening a side under a tiled pyramid and a finial
    S3, Y3 = sq(3.3), Y2 + 1.4 + 2.0
    for a, b, L, mid, o in edges(S3):
        if near:
            m.arch(a, b, Y2 + 1.4, Y3, trim, 1.2, Y2 + 1.9, 0.35, 'GlowWarm', segs=6)
        else:
            e, lo, hi = (a, b, L, mid, o), Y2 + 1.5, Y3 - 0.4
            for s0, s1, y0, y1, mat in ((0, L, Y2 + 1.4, lo, trim), (0, L / 2 - 1.2, lo, hi, trim), (L / 2 - 1.2, L / 2 + 1.2, lo, hi, 'GlowWarm'),
                                        (L / 2 + 1.2, L, lo, hi, trim), (0, L, hi, Y3, trim)):
                quad(m, e, s0, s1, y0, y1, mat)
    m.cap(sq(3.9), Y3, trim, up=False)
    hip(m, sq(3.9), Y3, [c], H - 0.5)
    m.lathe([(0.22, H - 0.7), (0.15, H - 0.3), (0.0, H)], c, 4, trim, smooth=False)
    return m


# ---------------------------------------------------------------- 6. the deco hotel with the fin
def fillet(ring, i, r, segs):
    """The ring with corner i rounded to the radius r in segs pieces."""
    p, unit = ring[i], lambda v: (v[0] / math.hypot(*v), v[1] / math.hypot(*v))
    d0 = unit((ring[i - 1][0] - p[0], ring[i - 1][1] - p[1]))
    d1 = unit((ring[(i + 1) % len(ring)][0] - p[0], ring[(i + 1) % len(ring)][1] - p[1]))
    half = math.acos(d0[0] * d1[0] + d0[1] * d1[1]) / 2
    t, b = r / math.tan(half), unit((d0[0] + d1[0], d0[1] + d1[1]))
    c = (p[0] + b[0] * r / math.sin(half), p[1] + b[1] * r / math.sin(half))
    a0 = math.atan2(p[1] + d0[1] * t - c[1], p[0] + d0[0] * t - c[0])
    a1 = math.atan2(p[1] + d1[1] * t - c[1], p[0] + d1[0] * t - c[0])
    da = (a1 - a0 + math.pi) % (2 * math.pi) - math.pi
    return ring[:i] + [(c[0] + r * math.cos(a0 + da * k / segs), c[1] + r * math.sin(a0 + da * k / segs)) for k in range(segs + 1)] + ring[i + 1:]


def low_deco_fin(lod):
    name, H = 'low-deco-fin', HEIGHTS['low-deco-fin']
    m = Mesh()
    m.grade = (0.0, 0.9, 12.0, 1.0)
    near, far = lod == 'near', lod == 'far'
    ring = ring_of(name)
    front = lambda r: max(range(len(r)), key=lambda k: edges(r)[k][4][0] * min(edges(r)[k][2], 30.0))   # it looks east, to the drive
    segs = {'near': 5, 'mid': 2, 'far': 0}[lod]
    if segs:                                                                # the two street corners are rounded
        i = front(ring)
        for j in sorted((i, (i + 1) % len(ring)), reverse=True):
            ring = fillet(ring, j, 2.4, segs)
    E, N, fi = edges(ring), len(ring), front(ring)
    F = E[fi]
    curve = [[(fi + s * (k + 1)) % N for k in range(segs)] for s in (-1, 1)]         # the two corners' edges, from the front
    sides = [(fi - segs - 1) % N, (fi + segs + 1) % N]                      # the faces a driver passes
    street = [fi] + curve[0] + curve[1] + sides
    white, trim = 'StuccoWhite', 'TrimWhite'
    G, F1, ROOF, PAR = 4.4, 3.5, 11.4, 12.4
    levels = [(0.0, G), (G, G + F1), (G + F1, ROOF)]
    L = F[2]
    w = L / 5                                                               # five bays; the fin stands on the middle one
    m.wall(ring, SKIRT, 0.0, trim, mats=[trim if k != fi or not near else None for k in range(N)])
    for k, e in enumerate(E):
        if k == fi:
            continue
        if k in curve[0] or k in curve[1]:                                  # one window round the corner
            side_ = curve[0] if k in curve[0] else curve[1]
            total, acc = sum(E[j][2] for j in side_), sum(E[j][2] for j in side_[:side_.index(k)])
            a, b = (-(total - acc - e[2]), acc + e[2]) if side_ is curve[0] else (-acc, total - acc)
            quad(m, e, 0, e[2], 0.0, G, trim)
            for ya, yb in levels[1:]:
                quad(m, e, 0, e[2], ya, yb, white, uv=row_uv(a, b, 1, STUCCO['deco'][0], ya, yb))
        else:
            storeys(m, e, levels, white, trim, 'deco', lod if k in sides else 'mid', bay=4.2)
    # the front: a porch behind pylons under the upper floors, a terrace wall between them but in the middle bay
    PY, D = 3.9, 2.4
    da, db = L / 2 - 1.2, L / 2 + 1.2                                       # the door
    quad(m, F, 0, L, PY, G, trim)

    def lobby_wall(d, yf):
        """The lobby's wall d behind the front, from the floor yf: a lit window a bay (some rooms brighter than
        others), in the middle one the door's glass under a lit transom; the near level has the mullions."""
        quad(m, F, 0, L, 3.0, PY, trim, d=d)
        edge = 0.0
        for k in range(5):
            a, b, sill = (da, db, yf) if k == 2 else (k * w + 0.9, (k + 1) * w - 0.9, 0.9)
            quad(m, F, edge, a, yf, 3.0, trim, d=d)
            if sill > yf:
                quad(m, F, a, b, yf, sill, trim, d=d)
            top, n = 2.55 if k == 2 else 3.0, (2 if k == 2 else 3) if near else 1
            for j in range(n):
                s0, s1 = a + (b - a) * j / n, a + (b - a) * (j + 1) / n
                if j:
                    quad(m, F, s0 - 0.05, s0 + 0.05, sill, top, trim, d=d)
                with m.shaded((1.0, 0.7, 1.0, 0.85, 0.6)[k]):
                    quad(m, F, s0 + 0.05 * (j > 0), s1 - 0.05 * (j < n - 1), sill, top, 'LobbyWarm', d=d)
            edge = b
        quad(m, F, edge, L, yf, 3.0, trim, d=d)
        quad(m, F, da, db, 2.55, 3.0, 'GlowWarm', d=d)
    if near:
        for k in range(6):
            s = min(max(k * w - 0.275, 0.0), L - 0.55)
            quad(m, F, s, s + 0.55, SKIRT, PY, trim)
            with m.shaded(0.8):
                m.poly([at(F, s, 0.55, SKIRT), at(F, s, 0, SKIRT), at(F, s, 0, PY), at(F, s, 0.55, PY)], trim)
                m.poly([at(F, s + 0.55, 0, SKIRT), at(F, s + 0.55, 0.55, SKIRT), at(F, s + 0.55, 0.55, PY), at(F, s + 0.55, 0, PY)], trim)
            if k < 5 and k != 2:
                end = min((k + 1) * w - 0.275, L - 0.55)
                for y0, y1, mat in ((SKIRT, 0.58, trim), (0.58, 0.72, 'DecoBlue'), (0.72, 0.85, trim)):
                    quad(m, F, s + 0.55, end, y0, y1, mat)
                lid(m, F, s + 0.55, end, 0.85, 0, 0.25, trim, up=True)
        lid(m, F, 0, L, 0.15, 0, D, 'Concrete2', up=True)
        quad(m, F, 2 * w + 0.275, 3 * w - 0.275, SKIRT, 0.15, 'Concrete2')          # the step at the entrance
        with m.shaded(RECESS):
            lobby_wall(D, 0.15)
            m.poly([at(F, 0, 0, 0.15), at(F, 0, D, 0.15), at(F, 0, D, PY), at(F, 0, 0, PY)], trim)
            m.poly([at(F, L, D, 0.15), at(F, L, 0, 0.15), at(F, L, 0, PY), at(F, L, D, PY)], trim)
        lid(m, F, 0, L, PY, 0, D, trim, shade=0.7)
        lid(m, F, 0.6, L - 0.6, PY - LIFT, 1.0, 1.4, 'GlowWarm', shade=1.0)   # the porch's light
        for a, b, y0, y1 in ((da - 0.18, da, 0.15, 3.0), (db, db + 0.18, 0.15, 3.0), (da - 0.18, db + 0.18, 3.0, 3.18)):
            m.prism([at(F, a, D - 0.2), at(F, b, D - 0.2), at(F, b, D), at(F, a, D)], y0, y1, 'DecoBlue', bottom=True)   # its blue frame
    else:
        with m.shaded(RECESS):
            lobby_wall(0.0, SKIRT)
    for a, b in ((0, 2), (3, 5)):
        storeys(m, F, levels[1:], white, trim, 'deco', lod, s0=a * w, s1=b * w, bay=w)
    sa, sb, FR = L / 2 - 0.7, L / 2 + 0.7, 0.0 if far else -1.15            # the fin on the middle bay, its front
    for a, b in ((2 * w, sa), (sb, 3 * w)) if far else ((2 * w, 3 * w),):
        quad(m, F, a, b, G, ROOF, trim)
    if not far:
        # a canopy over the pavement with a neon edge; eyebrows over every row of windows, round the corners
        awning = [k for k in range(N) if k not in [fi] + curve[0] + curve[1]]
        m.ledge(ring, G - 0.38, G - 0.08, 1.0, trim, skip=awning)
        if near:
            m.wall(offset(ring, 1.0 + LIFT), G - 0.36, G - 0.28, 'NeonPink', mats=[None if k in awning else 'NeonPink' for k in range(N)])
            for k, (ya, yb) in enumerate(levels):
                h = yb - ya
                m.ledge(ring, ya + 0.84 * h, ya + 0.90 * h, 0.7, trim, skip=[j for j in range(N) if j not in (sides if k == 0 else street)])
    # the parapet with its blue band, stepped up to the fin
    bands = ((ROOF, PAR, trim),) if far else ((ROOF, PAR - 0.6, trim), (PAR - 0.6, PAR - 0.25, 'DecoBlue'), (PAR - 0.25, PAR, trim))
    for y0, y1, mat in bands:
        m.wall(ring, y0, y1, mat, mats=[None if far and k == fi else mat for k in range(N)])
    m.cap(ring, PAR, 'Roof')
    if far:
        quad(m, F, 0, sa, ROOF, PAR, trim)
        quad(m, F, sb, L, ROOF, PAR, trim)
    else:
        for a, b, y0, y1 in ((1.5, 3.5, PAR, 13.0), (2.0, 3.0, 13.0, 13.6)):
            m.prism([at(F, a * w, 0), at(F, b * w, 0), at(F, b * w, 1.2), at(F, a * w, 1.2)], y0, y1, trim, top='Roof')
    # the fin: a blade on the canopy over the entrance, through the parapet, stepping back to its top; neon up the
    # middle of its front and in two lines along each side, laid in its faces
    nw = {'near': 0.07, 'mid': 0.16, 'far': 0.3}[lod]
    front = ((sa, sa + 0.25, trim), (sa + 0.25, L / 2 - nw, 'DecoBlue'), (L / 2 - nw, L / 2 + nw, 'NeonPink'),
             (L / 2 + nw, sb - 0.25, 'DecoBlue'), (sb - 0.25, sb, trim))
    flank = [(FR, 'DecoBlue')] + ([] if far else [(FR + 0.12, 'NeonPink'), (FR + 0.12 + 2 * nw, 'DecoBlue'),
                                                  (FR + 0.5, 'NeonBlue'), (FR + 0.5 + 2 * nw, 'DecoBlue')])
    steps = ((G - 0.08, 15.2, 3.0), (15.2, 18.4, 1.7), (18.4, H, 0.5)) if not far else ((G, 16.8, 3.0), (16.8, H, 1.0))
    for y0, y1, back in steps:
        for a, b, mat in front:
            quad(m, F, a, b, y0, y1, mat, d=FR)
        for (d0, mat), d1 in zip(flank, [d for d, _ in flank[1:]] + [back]):
            m.poly([at(F, sa, d1, y0), at(F, sa, d0, y0), at(F, sa, d0, y1), at(F, sa, d1, y1)], mat)
            m.poly([at(F, sb, d0, y0), at(F, sb, d1, y0), at(F, sb, d1, y1), at(F, sb, d0, y1)], mat)
        m.poly([at(F, sb, back, y0), at(F, sa, back, y0), at(F, sa, back, y1), at(F, sb, back, y1)], 'DecoBlue')
        lid(m, F, sa, sb, y1, FR, back, trim, up=True)
    if not far:
        lid(m, F, sa, sb, steps[0][0], FR, 0, trim)
    if near:                                                                # plain bands at its steps
        for y, out, back in ((15.2, LIFT, 0.4), (16.3, 0.9, -0.5), (17.2, 0.9, -0.5), (18.4, LIFT, 0.4), (H - 0.6, LIFT, 0.4)):
            m.prism([at(F, sa - out, FR - LIFT), at(F, sb + out, FR - LIFT), at(F, sb + out, back), at(F, sa - out, back)], y - 0.22, y, trim, bottom=True)
        for k in (2, 3):                                                    # a line of light up the two pylons at the door
            s = k * w
            quad(m, F, s - 0.05, s + 0.05, 0.6, PY - 0.3, 'NeonBlue', d=-LIFT)
    return m


# ---------------------------------------------------------------- the table
HEIGHTS = {'tower-tiered-crown': 151.2, 'tower-oval-glass': 149.1, 'tower-curved-glass': 129.0, 'slab-trio': 103.4,
           'tower-deco-hall': 42.9, 'low-deco-fin': 21.0}
ORIGINS = {n: bbox_centre(NAMES[n]) for n in NAMES}
_BUILD = {'tower-tiered-crown': tower_tiered_crown, 'tower-oval-glass': tower_oval_glass,
          'tower-curved-glass': tower_curved_glass, 'slab-trio': slab_trio, 'tower-deco-hall': tower_deco_hall,
          'low-deco-fin': low_deco_fin}
LANDMARKS = {n: dict(replaces=NAMES[n], height=HEIGHTS[n], kind='tower', build=_BUILD[n],
                     origin_is='centre of the footprint\'s bounding box' if n != 'slab-trio' else
                     'centre of the bounding box of the four parts') for n in NAMES}
import miami_sites                                      # noqa: E402  (its walls are this file's helpers)
ORIGINS.update(miami_sites.ORIGINS)
LANDMARKS.update(miami_sites.LANDMARKS)
# the night layer: the share of the generated buildings' lit share that the landmarks' windows take (a home's windows
# light together, materials._lit_homes, and a quarter of the homes never do), and their brightness
LIT = dict(frac=0.8, gain=0.6)
DOWNLOAD = 1_600_000
PHONE = True            # phones load the mid and far levels only (landmarks.phone_file)
# the pictures: the skyline from the bay west of the island at eye height looking east; near views from the south
# west but the two deco buildings, seen from their street
PICTURES = dict(skyline=dict(eye=(-1250.0, 300.0), look=(800.0, 0.0), lens=24),
                near_from={'low-deco-fin': (0.92, 0.38), 'tower-deco-hall': (0.9, -0.44), **miami_sites.PICTURES})
