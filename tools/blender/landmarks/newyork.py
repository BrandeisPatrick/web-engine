"""Midtown landmarks for the New York drive: the first six (eight more in newyork_sites.py), each built from code at three levels from its baked records in
samples/public/nyc/map/city.json (models.use('nyc'); the shared helpers: models.py, shapes.py). The massing, the
setbacks and the tapers are the map's parts; on them the detail a driver sees at night: lit lobbies behind posts,
canopies, bands of plant, lit rims and crowns, masts on their bases, a rod screen standing off its glass, piers,
steel sign frames. No lettering, logos or screen content: a screen is a field of colour with a bar of light. The
names are neutral; the map names they replace are data (NAMES), as the game matches records by name.

Chosen by what a driver sees on the skyline from the avenues and at the ends of the cross streets round Times Square
(the map is 1.5 km square round it):
  tower-tapered-spire   the tallest: a glass tower whose faces lean in as it rises, three lit rims where its
                        volumes stop, a lantern of a crown and a lit spire, seen down every cross street east of Fifth
  tower-crystal-spire   the faceted glass tower on the park: sloped facets with a line of light along their top
                        edges, a lit spire on a steel base
  tower-lattice-mast    the square tower at the north-east corner of the square: masonry piers on two faces, glass
                        on two, a crown of four steel sign frames, a lattice mast, a drum of screens on its corner
  tower-wedge-screens   the narrow wedge at the south end of the square: a dark sign tower whose steel rails carry
                        the square's screens low down and its own above them, a mast with a ball on the roof: the
                        view up the square from every car on Seventh Avenue and Broadway
  tower-rod-mast        the glass tower behind a screen of pale rods, a band of them to every floor standing off
                        the glass and running on past the roof, cross braces in its notched corners, a thin mast
  tower-deco-slab       the limestone slab that closes the centre of the plaza block: piers the whole height, a
                        line of warm light under every setback, a lit loggia behind the piers at the top

Left out because the map does not hold them (they are outside its square): the Empire State Building, the
Chrysler Building, the Hearst Tower, Central Park Tower, Grand Central and the MetLife building.

Heights (public figures where they are known; the map's parts give the setbacks):
  tower-tapered-spire   427 m to the spire's tip; the crown's facets to 397 m (the map's)
  tower-crystal-spire   366 m to the spire's tip; the sloped facets to 279 m
  tower-lattice-mast    351 m to the mast's tip; the roof frames 200-225 m, the mast's foot 252 m
  tower-wedge-screens   119 m to the ball; the roof at 110.6 m
  tower-rod-mast        319 m to the mast's tip; the screen to 244 m
  tower-deco-slab       260 m to the roof (the map's), setbacks from the map's parts

The street. Within 560 m of the square the game dresses every street front itself (samples/nyc-night: shop fronts
and lobbies to 3.4 m with a fascia to SHOP, screens from 6.5 to 70 m up round the square, 0.6 to 1.3 m off the
wall) where a road runs along it and on no other face. So every tower's lobby is lit glass behind posts from the
pavement, a floor's edge across it at SHOP: the game's fronts stand in the lower storey, and where it deals none
the storey is the lobby's own; the wedge keeps a stone base and its own screens above the square's.

The levels. Near has the depth (posts, mullions, piers, rods' undersides, steel members); mid keeps the faces of
the same things on the same lines; far keeps the outline, the bands and every light. The game's depth buffer tells
two faces apart only when they are 0.1 m apart at 400 m, 0.9 m at 1200 m and 2.6 m at the map's far corner (24 bits,
near plane 0.1 m), so a face in front of another stands LIFT off it at the level's range, or the two are laid side
by side on one plane.
"""
import math

from materials import FLUTE
from mesh import SKIRT, SOFFIT, Mesh, area, cells, outward, simplify, tile
from models import GROUND, bbox_centre, edges, inside, local, records
from shapes import panel, parts, spire, up_poly

NAMES = {
    'tower-tapered-spire': 'One Vanderbilt',
    'tower-crystal-spire': 'Bank of America Tower',
    'tower-lattice-mast': '4 Times Square',
    'tower-wedge-screens': 'One Times Square',
    'tower-rod-mast': 'The New York Times Building',
    'tower-deco-slab': '30 Rockefeller Plaza',
}
SEGS = {'near': 10, 'mid': 6, 'far': 4}
TOL = {'near': 0.0, 'mid': 0.8, 'far': 2.5}
LIFT = {'near': 0.12, 'mid': 0.9, 'far': 2.6}
SHOP = 4.4          # the game's own shop fronts and lobbies cover a street front to here


def _c(ring):
    return (sum(p[0] for p in ring) / len(ring), sum(p[1] for p in ring) / len(ring))


def _pin(name, pred):
    """The plan point (local) of the map's thin part that marks a spire or a mast."""
    b = next(b for b in records(NAMES[name]) if pred(b))
    return _c(local(b['p'], ORIGINS[name]))


# ---------------------------------------------------------------- the kit
def at(e, s, d=0.0, y=0.0):
    """The point s metres along edge e, d metres proud of it (behind it: d < 0), at height y."""
    a, b, L, mid, o = e
    return (a[0] + (b[0] - a[0]) * s / L + o[0] * d, y, a[1] + (b[1] - a[1]) * s / L + o[1] * d)


def paint(m, mat, fn):
    """fn(material) for a band's material: None leaves the band out, (material, shade) shades it."""
    if isinstance(mat, tuple):
        with m.shaded(mat[1]):
            fn(mat[0])
    elif mat:
        fn(mat)


def bands(lod, H, *b):
    """The bands [(y_end, material)] of a part H high from the bottom up. The far level leaves out those under
    2.5 m: a neighbour takes their height."""
    if lod != 'far':
        return list(b)
    out, y = [], -1e9
    for y_end, mat in b:
        if min(y_end, H) - y >= 2.5:
            out.append((y_end, mat))
        y = y_end
    return out[:-1] + [(1e9, out[-1][1])]


def clip(pts, y0, y1, i=1):
    """The part of a polygon between two heights (points with the height second: 3D, or (metres along, height));
    i=0: between two distances along, for the second kind."""
    for y, keep in ((y0, lambda p: p[i] >= y0 - 1e-6), (y1, lambda p: p[i] <= y1 + 1e-6)):
        out = []
        for a, b in zip(pts, pts[1:] + pts[:1]):
            if keep(a):
                out.append(a)
            if keep(a) != keep(b):
                t = (y - a[i]) / (b[i] - a[i])
                out.append(tuple(a[i] + (b[i] - a[i]) * t for i in range(len(a))))
        pts = [p for i, p in enumerate(out) if math.dist(p, out[i - 1]) > 1e-4]
    return pts if len(pts) >= 3 else []


def cut(m, poly, B, draw):
    """draw(piece, material) for the piece of a polygon in each of the bands B."""
    y = -1e9
    for y_end, mat in B:
        piece = clip(poly, y, y_end)
        if piece:
            paint(m, mat, lambda mt: draw(piece, mt))
        y = y_end


def bay(e, mat):
    """The width of a bay of the tile of `mat` on the wall over edge e: whole bays, a bay line on both corners."""
    return e[2] / max(1, round(e[2] / (tile(mat)[0] / cells(mat)[0])))


def wall_face(m, e, poly, mat):
    """A piece of the wall over edge e, poly in (metres along it, height): u along the edge in whole bays, v the
    height."""
    tu, tv = bay(e, mat) * cells(mat)[0], tile(mat)[1]
    m.face([at(e, s, 0.0, y) for s, y in poly], mat, [(s / tu, y / tv) for s, y in poly])


LUMP = {'near': 1.0, 'mid': 3.0, 'far': 6.0}


def leaning(name, lod, pin):
    """The parts of a tower whose faces lean in towards pin, at a level: the outlines simplified to the level's TOL,
    every leaning top on the plane of its full outline, so a face does not move from level to level."""
    P = parts(NAMES[name], ORIGINS[name], lambda b: b.get('r') != 'pyramidal', centre=pin)
    for q in P if TOL[lod] else ():
        q['ring'] = outward(simplify(q['ring'], TOL[lod]))
    return P


def spans(L, of, step):
    """An edge L long cut where of(s) changes along it: [(s0, s1, of there)]. Sampled every `step`; a change between
    two samples is found to 2 cm."""
    n = max(2, math.ceil(L / step))
    S = [(k + 0.5) * L / n for k in range(n)]
    V = [of(s) for s in S]
    out, s0 = [], 0.0
    for k in range(n - 1):
        if V[k] != V[k + 1]:
            lo, hi = S[k], S[k + 1]
            while hi - lo > 0.02:
                c = (lo + hi) / 2
                lo, hi = (c, hi) if of(c) == V[k] else (lo, c)
            out.append((s0, (lo + hi) / 2, V[k]))
            s0 = (lo + hi) / 2
    return out + [(s0, L, V[-1])]


def shown(P, i, e):
    """The runs of edge e of part P[i] (edges) that no other part at least as high holds: where one does, the wall
    is left to it."""
    q, (a, b, L, mid, o) = P[i], e
    pt = lambda s: (a[0] + (b[0] - a[0]) * s / L, a[1] + (b[1] - a[1]) * s / L)

    def held(s):
        p = pt(s)
        pin, hi = (p[0] - o[0] * 0.3, p[1] - o[1] * 0.3), q['top'](p)
        return any(j != i and r['lo'] <= q['lo'] + 0.1 and inside(pin, r['ring'])
                   and (r['top'](p) > hi + 0.05 or (abs(r['top'](p) - hi) <= 0.05 and j < i)) for j, r in enumerate(P))

    S = spans(L, held, 2.0)
    if len(S) == 1:
        return [] if S[0][2] else [e]
    return [(pt(s0), pt(s1), s1 - s0, pt((s0 + s1) / 2), o) for s0, s1, h in S if not h and s1 - s0 > 0.3]


def footing(P, i, e, base):
    """Where the wall over edge e of part P[i] starts: [(s0, s1, foot at s0, foot at s1)], on the top of the highest
    part that stands just outside it there (a leaning top: a leaning foot), at `base` where none does."""
    a, b, L, mid, o = e
    pt = lambda s: (a[0] + (b[0] - a[0]) * s / L, a[1] + (b[1] - a[1]) * s / L)

    def under(s):
        p = pt(s)
        out = (p[0] + o[0] * 0.3, p[1] + o[1] * 0.3)
        return max(((r['top'](p), j) for j, r in enumerate(P) if j != i and r['lo'] <= max(0.0, base) + 0.1 and inside(out, r['ring'])),
                   default=(base, -1))[1]

    y = lambda j, s: max(base, P[j]['top'](pt(s))) if j >= 0 else base
    return [(s0, s1, y(j, s0), y(j, s1)) for s0, s1, j in spans(L, under, 0.5)]


def walls(m, P, mat_of, lod):
    """The walls and tops of the parts P side by side, as shapes.massing lays them (the run of an edge a part at
    least as high holds is left to it; a wall's foot is on what stands outside it: footing), cut level into bands:
    mat_of(part, edge, y0, top at a, top at b) -> [(y_end, material)] from the bottom up (bands), the edge None for
    the part's top; y0 is the wall's foot, the lowest of it at three points along the edge. A sloped top (the map's
    leaning faces) is cut into the same bands; a flat one is roof; a wall narrower than LUMP is all in the material
    of its tallest band, and a part thinner than the level's TOL is left out. Returns the wall pieces that show:
    (part, edge, y0, top at a, top at b)."""
    P = [q for q in P if abs(area(q['ring'])) / max(e[2] for e in edges(q['ring'])) >= TOL[lod]]
    out = []
    for i, q in enumerate(P):
        for e in (r for e in edges(q['ring']) for r in shown(P, i, e)):
            a, b, L, mid, o = e
            F = footing(P, i, e, q['lo'] if q['lo'] > 0 else SKIRT)
            foot = lambda s: next(f0 + (f1 - f0) * (s - s0) / (s1 - s0) for s0, s1, f0, f1 in F if s <= s1)
            top = lambda s, ta=q['top'](a), tb=q['top'](b): ta + (tb - ta) * s / L
            y0 = min(foot(L * f) for f in (1 / 6, 1 / 2, 5 / 6))
            ta, tb = max(top(0.0), y0), max(top(L), y0)
            B = mat_of(q, e, y0, ta, tb)
            if L < LUMP[lod]:
                ys = [y0] + [min(max(y, y0), max(ta, tb)) for y, _ in B]
                B = [(1e9, B[max((k for k in range(len(B)) if B[k][1]), key=lambda k: ys[k + 1] - ys[k])][1])]
            elif max(ta, tb) >= y0 + 0.05:
                out.append((q, e, y0, ta, tb))
            for s0, s1, f0, f1 in F:                  # the wall over each stretch of its foot, where the top is above it
                h0, h1 = top(s0) - f0, top(s1) - f1
                if max(h0, h1) < 0.05:
                    continue
                if min(h0, h1) < 0:
                    c = s0 + (s1 - s0) * h0 / (h0 - h1)
                    s0, f0, s1, f1 = (c, foot(c), s1, f1) if h0 < 0 else (s0, f0, c, foot(c))
                cut(m, [(s0, f0), (s1, f1), (s1, top(s1)), (s0, top(s0))], B, lambda piece, mt: wall_face(m, e, piece, mt))
        if q['r'] == 'skillion':
            cut(m, [(p[0], q['top'](p), p[1]) for p in q['ring']], mat_of(q, None, q['lo'], q['h'], q['h']), lambda piece, mt: up_poly(m, piece, mt))
        else:
            m.cap(q['ring'], q['h'], 'Roof')
        if q['lo'] > 0:
            m.cap(q['ring'], q['lo'], 'SteelGrey', up=False)
    return out


def post(m, e, s0, s1, y0, y1, d0, d1, mat, top=False, under=False):
    """A block on edge e from s0 to s1 that stands from d0 to d1 proud of it (d0 < d1; behind the line: negative):
    its face and two sides, its top and its underside when asked."""
    panel(m, e, s0, s1, y0, y1, d1, mat, sides=False)
    with m.shaded(0.8):
        m.poly([at(e, s0, d0, y0), at(e, s0, d1, y0), at(e, s0, d1, y1), at(e, s0, d0, y1)], mat)
        m.poly([at(e, s1, d1, y0), at(e, s1, d0, y0), at(e, s1, d0, y1), at(e, s1, d1, y1)], mat)
    if top:
        m.poly([at(e, s0, d1, y1), at(e, s1, d1, y1), at(e, s1, d0, y1), at(e, s0, d0, y1)], mat)
    if under:
        with m.shaded(SOFFIT):
            m.poly([at(e, s0, d0, y0), at(e, s1, d0, y0), at(e, s1, d1, y0), at(e, s0, d1, y0)], mat)


def glow(m, e, s0, s1, y0, y1, d, hue, k0, k1=None):
    """A lit rectangle on edge e, d proud of it: its light k0 at the foot running to k1 at the head."""
    panel(m, e, s0, s1, y0, y1, d, hue, sides=False)
    f = m.faces[-1][4]
    f[:] = [f[0] * k0, f[1] * k0, f[2] * (k0 if k1 is None else k1), f[3] * (k0 if k1 is None else k1)]


HUES = ('ScreenA', 'ScreenB', 'ScreenC', 'ScreenE', 'ScreenF', 'ScreenD')      # red, blue, amber, teal, violet, white


def screen(m, e, s0, s1, y0, y1, d, lod, k, cabinet=True):
    """An LED screen on edge e, its face d proud of the edge (near: in a dark cabinet): no picture and no letters, a
    field of one colour that brightens up or down the screen and before it, by k, bars of a second colour, two
    blocks or upright stripes (near and mid; far: the field)."""
    A, B = HUES[k % 6], HUES[(k + 2) % 6]
    w, h = s1 - s0, y1 - y0
    up = (0.1, 0.36) if k % 2 else (0.36, 0.1)
    if lod == 'near' and cabinet:
        post(m, e, s0 - 0.25, s1 + 0.25, y0 - 0.25, y1 + 0.25, 0.0, d - LIFT[lod], 'SteelBlack', top=True, under=True)
    glow(m, e, s0, s1, y0, y1, d, A, *up)
    if lod == 'far':
        return
    d += LIFT[lod]
    if k % 3 == 0:                                    # bars across the dim end
        y = y0 + h * (0.12 if k % 2 == 0 else 0.6)
        for i, t in enumerate((0.16, 0.08, 0.04)):
            glow(m, e, s0, s1, y, y + h * t, d, B, 0.44 - 0.1 * i)
            y += h * (t + 0.035)
    elif k % 3 == 1:                                  # two blocks
        glow(m, e, s0 + w * 0.08, s0 + w * 0.46, y0 + h * 0.14, y1 - h * 0.14, d, B, *up[::-1])
        glow(m, e, s0 + w * 0.54, s1 - w * 0.08, y0 + h * 0.4, y1 - h * 0.14, d, 'ScreenD', 0.3)
    else:                                             # upright stripes
        for i in range(4):
            glow(m, e, s0 + w * (0.1 + 0.22 * i), s0 + w * (0.2 + 0.22 * i), y0 + h * 0.1, y1 - h * (0.1 + 0.12 * i), d, B, 0.42, 0.16)


def canopy(m, e, s0, s1, y, out, lod):
    """A canopy over a door: a steel slab `out` metres proud of edge e from s0 to s1, its underside lit; near, hung
    on two rods from the wall."""
    post(m, e, s0, s1, y, y + 0.4, 0.0, out, 'SteelGrey', top=True)
    with m.shaded(0.22):
        m.poly([at(e, s0, 0.0, y), at(e, s1, 0.0, y), at(e, s1, out, y), at(e, s0, out, y)], 'GlowWarm')
    if lod == 'near':
        for s in (s0 + 0.5, s1 - 0.5):
            m.beam(at(e, s, out - 0.4, y + 0.4), at(e, s, 0.0, y + 0.4 + out * 0.7), 0.1, 'SteelBlack')


def run(e, ta, tb, y):
    """The run (s0, s1) of the wall over edge e, its top ta at a and tb at b, that stands at least y high."""
    if min(ta, tb) >= y - 0.1:
        return 0.0, e[2]
    if max(ta, tb) <= y:
        return 0.0, 0.0
    s = e[2] * (y - ta) / (tb - ta)
    return (s, e[2]) if tb > ta else (0.0, s)


def foot(m, e, sa, sb, y1, lod, frame, door, pitch=9.0, depth=1.5, light=0.2, upper=None):
    """The lit front of the wall over edge e from sa to sb, from the pavement to y1, where walls left its band open:
    the lobby's glass lit from inside, each storey from its ceiling; posts on the line every `pitch` under a lintel;
    the edge of a floor across them under SHOP, so the game's shop fronts stand in a storey of their own. Near, the
    glass is `depth` behind the line: the posts' sides, lit soffits, the glass's mullions; mid, the glass LIFT
    behind flat posts, the recess closed at its two ends. door: a brighter doorway in the middle bay's glass, the
    floor's edge run out over it as a canopy. upper: the storey over the fronts an office floor in this glass (the
    tower's own: its floors, spandrels and lit windows line up with the wall above) in place of the lit glass."""
    near = lod == 'near'
    L, yl, yf, d = sb - sa, y1 - 1.2, SHOP - 0.5, depth if near else LIFT[lod]
    n, w = max(1, round(L / pitch)), min(1.0, L / 4)
    c = sa + (n // 2 + 0.5) * L / n                  # the middle bay
    for s0, s1, y0 in ((sa, c - 2.6, SKIRT), (c - 2.6, c + 2.6, yf), (c + 2.6, sb, SKIRT)) if door else ((sa, sb, SKIRT),):
        if y0 < yf:                                   # each storey's glass is lit from its ceiling
            glow(m, e, s0, s1, y0, yf, -d, 'GlowWarm', 0.0, light)
        if not upper:
            glow(m, e, s0, s1, yf, yl, -d, 'GlowWarm', light * 0.25, light)
    if upper:
        tu, tv = bay(e, upper) * cells(upper)[0], tile(upper)[1]
        P = ((sa, yf), (sb, yf), (sb, yl), (sa, yl))
        m.face([at(e, s, -d, y) for s, y in P], upper, [(s / tu, y / tv) for s, y in P])
    if door:
        glow(m, e, c - 2.6, c + 2.6, SKIRT, yf, -d, 'GlowWarm', 0.3)
        canopy(m, e, c - 3.6, c + 3.6, yf, 2.8, lod)
    panel(m, e, sa, sb, yl, y1, 0.0, frame, sides=False)
    panel(m, e, sa, sb, yf, SHOP, 0.03, frame, sides=False)
    for k in range(n + 1):
        s = sa + min(max(k * L / n - w / 2, 0.0), L - w)
        if near:
            post(m, e, s, s + w, SKIRT, yl, -d, 0.0, frame)
        else:
            panel(m, e, s, s + w, SKIRT, yl, 0.0, frame, sides=False)
    if near:
        for y in (yf, yl):
            with m.shaded(0.08):
                m.poly([at(e, sa, -d, y), at(e, sb, -d, y), at(e, sb, 0.0, y), at(e, sa, 0.0, y)], 'GlowWarm')
        k = max(2, round(L / 2.4))
        for s in [sa + i * L / k for i in range(1, k)] + ([c - 0.87, c + 0.87] if door else []):
            lo, hi = (SKIRT, yl) if not door or abs(s - c) > 2.7 else (SKIRT, yf) if abs(s - c) < 1 else (yf, yl)
            hi = min(hi, yf) if upper else hi
            if hi <= lo:
                continue
            panel(m, e, s - 0.07, s + 0.07, lo, hi, LIFT[lod] - d, 'SteelBlack', sides=False)
    else:
        with m.shaded(0.8):
            m.poly([at(e, sa, 0.0, SKIRT), at(e, sa, -d, SKIRT), at(e, sa, -d, yl), at(e, sa, 0.0, yl)], frame)
            m.poly([at(e, sb, -d, SKIRT), at(e, sb, 0.0, SKIRT), at(e, sb, 0.0, yl), at(e, sb, -d, yl)], frame)


def front(lod, e, y0, top, y1, frame):
    """The start of a ground piece's bands (none at the far level): its band left open to y1 for the lit front
    (lobbies) where 5 m of it stand that high. A piece under 5 m long (a facet of a curve, a return; the game
    dresses none) is the same front flat on the wall: lit glass from a kerb to the floor's edge and from it to the
    lintel. top: the piece's top at its two ends."""
    if e is None or y0 > 0 or lod == 'far':
        return []
    s0, s1 = run(e, *top, y1)
    if e[2] < 5 and s1 - s0 == e[2]:
        return [(0.8, frame), (SHOP - 0.5, ('GlowWarm', 0.06)), (SHOP, frame), (y1 - 1.2, ('GlowWarm', 0.11)), (y1, frame)]
    return [(y1, None)] if s1 - s0 >= 5 else []


def lobbies(m, pieces, y1, lod, frame, body, **how):
    """The lit front (foot) on every ground piece whose band front left open, along the run of it that stands y1
    high, with a doorway where that is over 26 m; the rest of the band, under a top that dips below it, in the
    body's material. Near, a mullion on the corner where a short piece's flat glass starts."""
    for q, e, yb, ta, tb in pieces:
        s0, s1 = run(e, ta, tb, y1)
        if lod == 'near' and yb <= 0 and e[2] < 5 and s1 - s0 == e[2]:
            m.beam(at(e, 0.0, 0.0, 0.8), at(e, 0.0, 0.0, y1 - 1.2), 0.3, frame)
        if lod == 'far' or yb > 0 or s1 - s0 < 5:
            continue
        foot(m, e, s0, s1, y1, lod, frame, door=s1 - s0 > 26, **how)
        rest = clip(clip([(0.0, yb), (e[2], yb), (e[2], tb), (0.0, ta)], SKIRT, y1), *((0.0, s0) if s0 > 0 else (s1, e[2])), i=0)
        if rest:
            wall_face(m, e, rest, body)


def coping(m, e, y0, y1, mat, out=0.4):
    """A course from y0 to y1 that stands `out` proud of the wall over edge e and runs as far past its two ends, to
    meet the next wall's on a corner: its face, top and underside."""
    post(m, e, -out, e[2] + out, y0, y1, 0.0, out, mat, top=True, under=True)


def fins(m, e, y0, y1, glass, every, mat='SteelGrey', w=0.45, d=0.5):
    """Upright steel fins on the glass wall over edge e from y0 to y1: one on every `every`-th bay line of the
    glass's tile (not on the corners), w wide, d proud."""
    cell = bay(e, glass)
    for k in range(every, round(e[2] / cell), every):
        post(m, e, k * cell - w / 2, k * cell + w / 2, y0, y1, 0.0, d, mat, top=True)


def piers(m, e, y0, y1, mat, d=0.35, sides=True):
    """Real piers over the fluted tile's painted ones: on every bay line of the wall over edge e (wall_face's whole
    bays) a pier FLUTE of a bay wide that stands d proud from y0 to y1, face and sides in the tile's pier."""
    L, cx, tv, cell = e[2], cells(mat)[0], tile(mat)[1], bay(e, mat)
    u = lambda s: s / cell / cx
    for k in range(round(L / cell) + 1):
        s0, s1 = max(0.0, (k - FLUTE / 2) * cell), min(L, (k + FLUTE / 2) * cell)
        m.face([at(e, s0, d, y0), at(e, s1, d, y0), at(e, s1, d, y1), at(e, s0, d, y1)], mat,
               [(u(s0), y0 / tv), (u(s1), y0 / tv), (u(s1), y1 / tv), (u(s0), y1 / tv)])
        if sides:
            du = d / cell / cx
            with m.shaded(0.8):
                m.face([at(e, s0, 0.0, y0), at(e, s0, d, y0), at(e, s0, d, y1), at(e, s0, 0.0, y1)], mat,
                       [(u(s0), y0 / tv), (u(s0) + du, y0 / tv), (u(s0) + du, y1 / tv), (u(s0), y1 / tv)])
                m.face([at(e, s1, d, y0), at(e, s1, 0.0, y0), at(e, s1, 0.0, y1), at(e, s1, d, y1)], mat,
                       [(u(s1) - du, y0 / tv), (u(s1), y0 / tv), (u(s1), y1 / tv), (u(s1) - du, y1 / tv)])


def mast(m, c, y0, tip, half, r, lod, light, rings=()):
    """A lit mast on the roof at y0: a steel plinth `half` wide, the shaft from it to the tip with a red lamp
    (neither at the far level), platforms near."""
    if lod != 'far':
        m.box(c[0], c[1], half, half, y0, y0 + half * 1.2, 'SteelGrey')
        y0 += half * 1.2
    with m.shaded(light):
        spire(m, c, y0, tip, r, SEGS[lod], 'GlowWhite', rings=rings if lod == 'near' else (),
              beacon='GlowRed' if lod != 'far' else None)


# ---------------------------------------------------------------- 1. the tapering tower with the spire
def tower_tapered_spire(lod):
    name, G, LOBBY = 'tower-tapered-spire', 'GlassPale', 12.0
    lit = lambda k: ('GlowWhite', k)
    m = Mesh()
    m.grade = GROUND
    pin = _pin(name, lambda b: b.get('r') == 'pyramidal')

    def mats(q, e, y0, *top):
        H = q['h']
        plant = [(118.0, G), (126.0, 'SteelBlack'), (228.0, G), (236.0, 'SteelBlack')] if lod != 'far' else []
        if H < 100:                                   # the terrace wing and the annex
            body = [(H - 1.2, G), (1e9, 'SteelGrey')]
        elif H < 397:                                 # a volume: two bands of plant, a lit rim where it stops
            body = plant + [(H - 5.0, G), (H - 1.0, lit(0.45)), (1e9, 'SteelGrey')]
        elif lod == 'far':                            # the crown: one line of its light and the lit rim
            body = [(376.0, G), (379.0, lit(0.4)), (393.0, G), (1e9, lit(0.6))]
        else:                                         # the crown: a lantern, five lines of light that brighten upwards
            body = plant + [x for k in range(5) for x in ((362.0 + 7 * k, G), (364.0 + 7 * k, lit(0.25 + 0.08 * k)))] + [(396.0, G), (1e9, lit(0.7))]
        return bands(lod, H, *front(lod, e, y0, top, LOBBY, 'SteelGrey'), *body)

    P = leaning(name, lod, pin)
    pieces = walls(m, P, mats, lod)
    lobbies(m, pieces, LOBBY, lod, 'SteelGrey', G, upper=G)
    for q, e, y0, ta, tb in pieces if lod == 'near' else ():       # where a volume stops: a coping; fins up the glass
        if q['r'] != 'skillion' and e[2] >= 6:
            coping(m, e, q['h'] - 1.0, q['h'], 'SteelGrey')
            fins(m, e, max(y0, LOBBY), q['h'] - (5.0 if q['h'] > 100 else 1.2), G, 4)
    mast(m, pin, 397.0, HEIGHTS[name], 1.7, 1.3, lod, 0.5, rings=(408.0,))       # on the crown's roof
    return m


# ---------------------------------------------------------------- 2. the faceted glass tower on the park
def tower_crystal_spire(lod):
    name, G, LOBBY = 'tower-crystal-spire', 'GlassCrystal', 12.0
    lit = lambda k: ('GlowWhite', k)
    pin = _pin(name, lambda b: b.get('r') == 'pyramidal')
    m = Mesh()
    m.grade = GROUND

    def mats(q, e, y0, *top):
        H = q['h']
        if H < 60:
            body = [(H - 1.2, G), (1e9, 'SteelGrey')]
        elif lod == 'far':
            body = [(H - 3.0, G), (1e9, lit(0.2))]
        else:                                         # two bands of plant; a line of light along every top edge
            body = [(86.0, G), (92.0, 'SteelBlack'), (166.0, G), (172.0, 'SteelBlack'), (H - 1.5, G), (1e9, lit(0.45))]
        return bands(lod, H, *front(lod, e, y0, top, LOBBY, 'SteelGrey'), *body)

    P = leaning(name, lod, pin)
    pieces = walls(m, P, mats, lod)
    lobbies(m, pieces, LOBBY, lod, 'SteelGrey', G, depth=0.6, upper=G)
    for q, e, y0, ta, tb in pieces if lod == 'near' else ():       # the low buildings: a coping, fins up the glass
        if q['h'] < 60 and e[2] >= 6:
            coping(m, e, q['h'] - 1.2, q['h'], 'SteelGrey')
            fins(m, e, max(y0, LOBBY), q['h'] - 1.2, G, 3)
    mast(m, pin, 240.0, HEIGHTS[name], 3.0, 2.4, lod, 0.5, rings=(284.0, 306.0, 332.0))   # on the roof behind the facets
    return m


# ---------------------------------------------------------------- 3. the square tower with the frames and the mast
def sign_frame(m, q, c, lod, k):
    """One of the crown's square frames on the roof (a map part from 200 to 225 m): four steel members round a
    screen, on the part's edge that looks away from the plant box c; behind it a dark back and, near, on its two
    ends a braced truss to the box."""
    E = edges(q['ring'])
    j = max(range(len(E)), key=lambda i: math.dist(E[i][3], c))
    e, y0, y1, w = E[j], q['lo'], q['h'], 0.9
    L = e[2]
    for s0, s1, ya, yb, flat in ((0.0, L, y0, y0 + w, True), (0.0, L, y1 - w, y1, True), (0.0, w, y0 + w, y1 - w, False),
                                 (L - w, L, y0 + w, y1 - w, False)):
        if lod == 'near':
            post(m, e, s0, s1, ya, yb, -w, 0.0, 'SteelGrey', top=flat, under=flat)
        else:
            panel(m, e, s0, s1, ya, yb, 0.0, 'SteelGrey', sides=False)
    screen(m, e, w, L - w, y0 + w, y1 - w, -0.3, lod, k, cabinet=False)
    if lod == 'far':
        return
    m.poly([at(e, L, -w, y0), at(e, 0.0, -w, y0), at(e, 0.0, -w, y1), at(e, L, -w, y1)], 'SteelBlack')
    for i in ((j - 1) % len(E), (j + 1) % len(E)) if lod == 'near' else ():
        f = E[i]
        p = lambda s, y: at(f, s, -0.3, y)
        m.beam(p(0.0, y0 + 0.3), p(f[2], y1 - 0.3), 0.4, 'SteelGrey')
        m.beam(p(0.0, y1 - 0.3), p(f[2], y0 + 0.3), 0.4, 'SteelGrey')
        m.beam(p(0.0, y1 - 0.3), p(f[2], y1 - 0.3), 0.5, 'SteelGrey')


def lattice(m, c, lod, tip):
    """The mast: a square steel lattice in three sections that narrow, its legs lit; near, the platforms, cross
    braces and red lamps; mid, the legs alone, wider; the far level one dim shaft of its width."""
    if lod == 'far':
        with m.shaded(0.14):
            m.lathe([(4.2, 252.0), (2.2, 320.0), (1.0, 342.0), (0.0, tip)], c, 4, 'GlowWhite', a0=math.pi / 4, smooth=False)
        return
    corner = lambda r, y, k: (c[0] + r * (1, 1, -1, -1)[k % 4], y, c[1] + r * (-1, 1, 1, -1)[k % 4])
    for y0, y1, r0, r1 in ((252.0, 288.0, 3.2, 2.4), (288.0, 318.0, 2.4, 1.6), (318.0, 342.0, 1.6, 0.8)):
        for k in range(4):
            with m.shaded(0.3):
                m.beam(corner(r0, y0, k), corner(r1, y1, k), 0.36 if lod == 'near' else 0.6, 'GlowWhite')
            if lod == 'near':
                ym, rm = (y0 + y1) / 2, (r0 + r1) / 2
                m.beam(corner(r1, y1, k), corner(r1, y1, k + 1), 0.26, 'SteelGrey')
                m.beam(corner(rm, ym, k), corner(rm, ym, k + 1), 0.22, 'SteelGrey')
                m.beam(corner(r0, y0, k), corner(rm, ym, k + 1), 0.16, 'SteelGrey')
                m.beam(corner(rm, ym, k), corner(r1, y1, k + 1), 0.16, 'SteelGrey')
        if lod == 'near' and y1 < 330:
            for k in range(4):
                p = corner(r1 + 0.3, y1 + 0.3, k)
                m.box(p[0], p[2], 0.3, 0.3, y1 + 0.3, y1 + 0.9, 'GlowRed')
    with m.shaded(0.5):
        spire(m, c, 342.0, tip, 0.5, 6 if lod == 'near' else 4, 'GlowWhite', beacon='GlowRed')


def tower_lattice_mast(lod):
    name, G, LOBBY = 'tower-lattice-mast', 'GlassBlueGrey', 10.0
    pin = _pin(name, lambda b: b.get('r') == 'pyramidal')
    m = Mesh()
    m.grade = GROUND

    def mats(q, e, y0, *top):
        H = q['h']
        if q['m'] == 'concrete':
            body = [(H - 1.2, 'MasonryGrey'), (1e9, 'StoneTrim')]
        elif q['m'] == 'metal':                       # the plant floors: louvres under a steel rim
            body = [(H - 9.0, 'SteelGrey'), (H - 2.0, 'SteelBlack'), (1e9, 'SteelGrey')]
        else:
            body = [(H - 1.2, G), (1e9, 'SteelGrey')]
        return bands(lod, H, *front(lod, e, y0, top, LOBBY, 'SteelGrey'), *body)

    P = parts(NAMES[name], ORIGINS[name], lambda b: b.get('r') != 'pyramidal', tol=TOL[lod])
    pieces = walls(m, [q for q in P if q['lo'] == 0], mats, lod)
    lobbies(m, pieces, LOBBY, lod, 'SteelGrey', G, depth=0.6, upper=G)
    for q, e, y0, ta, tb in pieces if lod == 'near' else ():
        H = q['h']
        if e[2] > 8:                                  # a coping on every setback; real piers on the masonry, fins on the glass
            coping(m, e, H - 1.2, H, 'StoneTrim' if q['m'] == 'concrete' else 'SteelGrey')
            if q['m'] == 'concrete':
                piers(m, e, max(y0, LOBBY), H - 1.2, 'MasonryGrey')
            elif q['m'] != 'metal':
                fins(m, e, max(y0, LOBBY), H - 1.2, G, 3)
    box = _c(next(q for q in P if q['h'] == 245)['ring'])
    for k, q in enumerate(q for q in P if q['lo'] >= 200):
        sign_frame(m, q, box, lod, k + 1)
    # the drum on the corner: a round cabinet of screens, one blue field that brightens upwards, two bands across
    # it; near, the cabinet shows between the rows
    drum = next(q for q in P if 0 < q['lo'] < 200)
    c = _c(drum['ring'])
    r = sum(math.dist(p, c) for p in drum['ring']) / len(drum['ring'])
    segs, gap = {'near': 18, 'mid': 10, 'far': 6}[lod], 0.25 if lod == 'near' else 0.0
    if lod == 'near':
        m.cylinder(c, r - 0.3, drum['lo'], drum['h'], segs, 'SteelBlack', top='Roof')
    else:
        m.lathe([(r, drum['h']), (0.0, drum['h'])], c, segs, 'Roof', close_top=False)
    rows = (('ScreenB', 0.05), ('ScreenB', 0.07), ('ScreenE', 0.15), ('ScreenB', 0.09), ('ScreenD', 0.11), ('ScreenB', 0.13))[::2 if lod == 'far' else 1]
    h = (drum['h'] - drum['lo']) / len(rows)
    for i, (hue, k) in enumerate(rows):
        with m.shaded(k):
            m.lathe([(r, drum['lo'] + i * h + gap), (r, drum['lo'] + (i + 1) * h - gap)], c, segs, hue, close_top=False)
    lattice(m, pin, lod, HEIGHTS[name])
    return m


# ---------------------------------------------------------------- 4. the narrow wedge in screens
def tower_wedge_screens(lod):
    """Its screens are a grid: rows ROW high from 12 m to under each roof, one screen or two to a row by turns, on
    steel rails. Below 12 m the faces are left to the game's shop signs, with one ribbon of light; and the two bays
    at the south-west corner where the game deals its corner screen (9 m each way, somewhere from 12 to 34 m up)
    hold one tall screen that is all but dark (near; further off the bare wall), so that screen plays in the grid,
    not before another screen."""
    name, ROW, WRAP = 'tower-wedge-screens', 12.8, (-13.7, 13.7)
    D = {'near': 0.5, 'mid': 1.0, 'far': 2.6}[lod]             # the screens' faces off the wall (LIFT)
    m = Mesh()
    m.grade = GROUND
    P = parts(NAMES[name], ORIGINS[name], tol=TOL[lod] * 0.5)
    roof = max(q['h'] for q in P)
    ribbon = [(9.4, 'SteelBlack'), (10.4, ('GlowWhite', 0.45))] if lod != 'far' else []
    pieces = walls(m, P, lambda q, e, y0, *top: bands(lod, q['h'], (5.4, 'Granite'), *ribbon, (q['h'] - 1.0, 'SteelBlack'), (1e9, 'SteelGrey')), lod)
    n = 0
    for q, e, y0, ta, tb in pieces:
        L = e[2]
        for s in (0.0, L - 0.4) if lod == 'near' else ():      # the rails the cabinets hang on
            post(m, e, s, s + 0.4, max(y0, 5.4), ta - 1.0, 0.0, 0.3, 'SteelGrey')
        for r in range(int((ta - 2.5 - 12.0) / ROW)):
            ya, yb = 12.0 + r * ROW + 0.5, 12.0 + (r + 1) * ROW - 0.5
            if ya < y0:
                continue
            s0, s1 = 0.7, L - 0.7
            if r < 2 and min(math.dist(e[0], WRAP), math.dist(e[1], WRAP)) < 0.5:     # the game's corner screen's bay
                dark = (s0, 9.3) if math.dist(e[0], WRAP) < 0.5 else (L - 9.3, s1)
                s0, s1 = (10.0, s1) if dark[0] == s0 else (s0, L - 10.0)
                if r == 0 and lod == 'near':
                    post(m, e, dark[0] - 0.25, dark[1] + 0.25, ya - 0.25, yb + ROW + 0.25, 0.0, 0.3 - LIFT[lod], 'SteelBlack', top=True, under=True)
                    glow(m, e, *dark, ya, yb + ROW, 0.3, 'ScreenB', 0.03, 0.09)
            cols = [(s0, s1)] if (r + n) % 2 or s1 - s0 < 12 else [(s0, (s0 + s1) / 2 - 0.35), ((s0 + s1) / 2 + 0.35, s1)]
            for a, b in cols:
                screen(m, e, a, b, ya, yb, D, lod, n)
                n += 1
    # the mast with the ball on the roof
    c = _c(next(q for q in P if q['h'] == roof)['ring'])
    if lod == 'far':
        m.box(c[0], c[1], 0.8, 0.8, roof, HEIGHTS[name], 'GlowWhite')
        return m
    m.box(c[0], c[1], 1.6, 1.6, roof, roof + 3.0, 'SteelGrey')
    m.lathe([(0.35, roof + 3.0), (0.35, HEIGHTS[name] - 3.6)], c, 6, 'SteelGrey', close_top=False)
    ball = [(1.8 * math.sin(t * math.pi), HEIGHTS[name] - 1.8 - 1.8 * math.cos(t * math.pi)) for t in (0.0, 0.2, 0.4, 0.6, 0.8, 1.0)]
    ball[0], ball[-1] = (0.0, ball[0][1]), (0.0, HEIGHTS[name])
    with m.shaded(0.8):
        m.lathe(ball, c, SEGS[lod] + 2, 'GlowWhite', smooth=lod == 'near')
    return m


# ---------------------------------------------------------------- 5. the tower behind a screen of rods
FLOOR = 4.2


def rod_wall(m, e, y0, y1, lod):
    """The rod screen on its outer line e. Near and mid: a band of rods to every floor, centred on the floor's slab
    (the fluted tile's pier laid on its side, FLUTE of a floor high), standing free with the glass seen between two
    bands; near, the bands' undersides and the steel uprights that carry them off the glass. Far: the whole tile on
    its side, a band and a slot of glass to a floor."""
    L, (tu, tv) = e[2], tile('GlassRodScreen')
    out = {'near': 0.0, 'mid': 0.4, 'far': 2.0}[lod]          # the map has it 0.55 to 0.7 m off the glass: to LIFT
    uv = lambda s, y: (y / tu, s / tv)
    quad = lambda ya, yb: m.face([at(e, 0.0, out, ya), at(e, L, out, ya), at(e, L, out, yb), at(e, 0.0, out, yb)], 'GlassRodScreen',
                                 [uv(0.0, ya), uv(L, ya), uv(L, yb), uv(0.0, yb)])
    with m.shaded(0.5):                               # its back: seen over the roof and round a corner
        m.poly([at(e, L, out, y0), at(e, 0.0, out, y0), at(e, 0.0, out, y1), at(e, L, out, y1)], 'SteelGrey')
    if lod == 'far':
        quad(y0, y1)
        return
    h = FLUTE * FLOOR / 2
    for k in range(math.ceil((y0 + h) / FLOOR), int((y1 - h) / FLOOR) + 1):
        quad(k * FLOOR - h, k * FLOOR + h)
        if lod == 'near':
            with m.shaded(SOFFIT):
                m.poly([at(e, 0.0, -0.25, k * FLOOR - h), at(e, L, -0.25, k * FLOOR - h), at(e, L, 0.0, k * FLOOR - h),
                        at(e, 0.0, 0.0, k * FLOOR - h)], 'StoneTrim')
    if lod == 'near':
        n = max(2, round(L / 5.5))
        for i in range(n + 1):
            s = min(max(i * L / n - 0.09, 0.0), L - 0.18)
            post(m, e, s, s + 0.18, y0, y1, -0.5, -0.25, 'SteelGrey')


def tower_rod_mast(lod):
    name, G, LOBBY = 'tower-rod-mast', 'GlassSmoke', 12.0
    m = Mesh()
    m.grade = GROUND
    core = next(b for b in records(NAMES[name]) if b.get('m') == 'concrete')

    def mats(q, e, y0, *top):
        H = q['h']
        if q['m'] == 'concrete':                      # the core's head above the roof
            return [(1e9, 'SteelGrey')]
        return bands(lod, H, *front(lod, e, y0, top, LOBBY, 'SteelGrey'), (H - 1.2, G), (1e9, 'SteelGrey'))

    P = parts(NAMES[name], ORIGINS[name], tol=TOL[lod])
    thin = lambda q: q['lo'] > 0 and q['h'] > 240       # the map's four screens: slabs half a metre thick
    pieces = walls(m, [q for q in P if not thin(q)], mats, lod)
    lobbies(m, pieces, LOBBY, lod, 'SteelGrey', G, depth=0.6, upper=G)
    for q, e, y0, ta, tb in pieces if lod == 'near' else ():       # copings; fins up the low building's glass
        if q['m'] != 'concrete' and e[2] >= 6:
            coping(m, e, q['h'] - 1.2, q['h'], 'SteelGrey')
            if q['h'] < 60:
                fins(m, e, max(y0, LOBBY), q['h'] - 1.2, G, 3)
    for q in P:
        if thin(q):
            rod_wall(m, max(sorted(edges(q['ring']), key=lambda e: -e[2])[:2], key=lambda e: math.hypot(*e[3])), q['lo'], q['h'], lod)
    if lod == 'near':                                  # cross braces in the notched corners, every twelve floors
        for q, e, y0, ta, tb in pieces:
            if q['h'] == 227 and q['lo'] == 0 and 4.5 < e[2] < 10:
                for y in range(14, int(ta) - 52, 50):
                    m.beam(at(e, 0.3, 0.2, y), at(e, e[2] - 0.3, 0.2, y + 50.4), 0.3, 'SteelGrey')
                    m.beam(at(e, e[2] - 0.3, 0.2, y), at(e, 0.3, 0.2, y + 50.4), 0.3, 'SteelGrey')
    mast(m, _c(local(core['p'], ORIGINS[name])), 232.0, HEIGHTS[name], 1.5, 1.1, lod, 0.4, rings=(254.0, 274.0))   # on the core's head
    return m


# ---------------------------------------------------------------- 6. the deco slab with setbacks
def tower_deco_slab(lod):
    name, S, BASE = 'tower-deco-slab', 'LimestoneSlab', 9.0
    m = Mesh()
    m.grade = GROUND
    TOP = HEIGHTS[name]
    loggia = (TOP - 8.6, TOP - 2.2)                   # under the roof: lit behind the piers

    def mats(q, e, y0, *top):
        H = q['h']
        if H >= TOP:                                  # the loggia: mid lays piers and light side by side; far, the light the piers leave
            light = None if lod == 'mid' and e and e[2] > 3 else ('GlowWarm', 0.45 if lod != 'far' else 0.2)
            body = [(loggia[0] - 0.6, S), (loggia[0], 'StoneTrim'), (loggia[1], light), (1e9, 'StoneTrim')]
        elif H > 60:                                  # a setback: a line of warm light under its coping
            body = [(H - 2.4, S), (H - 1.6, ('GlowWarm', 0.55)), (1e9, 'StoneTrim')]
        else:
            body = [(H - 1.0, S), (1e9, 'StoneTrim')]
        return bands(lod, H, *front(lod, e, y0, top, BASE, 'StoneTrim'), *body)

    P = parts(NAMES[name], ORIGINS[name], tol=TOL[lod])
    pieces = walls(m, P, mats, lod)
    lobbies(m, pieces, BASE, lod, 'StoneTrim', S, pitch=6.0)
    for q, e, y0, ta, tb in pieces:
        H, lo = q['h'], max(y0, BASE if y0 <= 0 else y0)
        if lod == 'near' and e[2] > 3:                # real piers; a coping over every setback's line of light
            coping(m, e, loggia[1] if H >= TOP else H - 1.6 if H > 60 else H - 1.0, H, 'StoneTrim')
            if H - 2.4 - lo > 12:
                piers(m, e, lo, loggia[1] if H >= TOP else H - 2.4, S)
        elif lod == 'mid' and H >= TOP and e[2] > 3:
            piers(m, e, *loggia, S, d=0.0, sides=False)
            cell = bay(e, S)
            for k in range(round(e[2] / cell)):
                glow(m, e, (k + FLUTE / 2) * cell, (k + 1 - FLUTE / 2) * cell, *loggia, 0.0, 'GlowWarm', 0.45)
    return m


# ---------------------------------------------------------------- the table
HEIGHTS = {'tower-tapered-spire': 427.0, 'tower-crystal-spire': 366.0, 'tower-lattice-mast': 351.0,
           'tower-wedge-screens': 119.0, 'tower-rod-mast': 319.0, 'tower-deco-slab': 260.0}
ORIGINS = {
    'tower-tapered-spire': bbox_centre(NAMES['tower-tapered-spire'], lambda b: b['h'] > 300),
    'tower-crystal-spire': bbox_centre(NAMES['tower-crystal-spire'], lambda b: b['h'] > 200),
    'tower-lattice-mast': bbox_centre(NAMES['tower-lattice-mast'], lambda b: b['h'] >= 200),
    'tower-wedge-screens': bbox_centre(NAMES['tower-wedge-screens']),
    'tower-rod-mast': bbox_centre(NAMES['tower-rod-mast'], lambda b: b['h'] > 200),
    'tower-deco-slab': bbox_centre(NAMES['tower-deco-slab'], lambda b: b['h'] > 200),
}
_BUILD = {'tower-tapered-spire': tower_tapered_spire, 'tower-crystal-spire': tower_crystal_spire,
          'tower-lattice-mast': tower_lattice_mast, 'tower-wedge-screens': tower_wedge_screens,
          'tower-rod-mast': tower_rod_mast, 'tower-deco-slab': tower_deco_slab}
_ORIGIN_IS = {'tower-wedge-screens': 'centre of the bounding box of its two parts'}
LANDMARKS = {n: dict(replaces=NAMES[n], height=HEIGHTS[n], kind='tower', build=_BUILD[n],
                     origin_is=_ORIGIN_IS.get(n, 'centre of the bounding box of the tower\'s tall parts'))
             for n in NAMES}
import newyork_sites                                  # noqa: E402  (it uses this module's kit)

ORIGINS.update(newyork_sites.ORIGINS)
LANDMARKS.update(newyork_sites.LANDMARKS)
# the night layer (landmarks.night_layer): windows lit by the city's night factor; `frac` scales its lit share
LIT = dict(frac=0.85, gain=0.6)
DOWNLOAD = 1_600_000
PHONE = True            # phones load the mid and far levels only (landmarks.phone_file)
# the pictures: the skyline from the west end of 42nd Street at eye height looking east; near views from the south
PICTURES = dict(skyline=dict(eye=(-740.0, 420.0), look=(700.0, -100.0), lens=24), near_from=newyork_sites.PICTURES)
