"""Six South Beach landmarks for the Miami drive, each built from code at three levels from its baked footprint in
samples/public/miami/map/city.json (models.use('miami'); the shared helpers: models.py, shapes.py). First models:
massing, tiers and crowns, the facade rhythm from the tiles (balcony slabs, glass, punched stucco); no lettering,
logos or signs (the deco hotel's neon is a plain lit stripe). The names are neutral; the map names they replace are
data (NAMES).

The map is South Beach, 2.6 km square from South Pointe to 16th Street; its skyline is a few condo towers at the
south tip and on the bay, and the deco district between them. Chosen by what a driver sees from Ocean Drive,
Washington and Alton and at the ends of the streets:
  tower-tiered-crown   the tallest at the south tip: a sand-coloured tower of balconies whose top steps in twice
                       to a lantern, lit at night, seen down every avenue south
  tower-oval-glass     the slim white oval tower on the beach at the tip, a glass crown
  tower-curved-glass   the curved glass slab on the bay, white fins at its ends
  slab-trio            the three bayfront slabs round a taller curved tower in the north-west, the bay's wall
  tower-deco-hall      the old hall on Washington Avenue: a stucco block with a stepped tower and a red tile roof
  low-deco-fin         the deco hotel on Ocean Drive with its blue fin and neon stripes, the street's postcard

Left out because the map does not hold them (outside its square: north of 16th Street or across the bay): the big
hotels up Collins Avenue, the downtown and Brickell towers, the causeways.

Heights (the map's, where it has the tower; the fin and the crowns are drawn to known proportions):
  tower-tiered-crown 151.2 m; tower-oval-glass 149.1 m; tower-curved-glass 129 m; slab-trio 103.4 m (wings 49 m);
  tower-deco-hall 42.9 m; low-deco-fin 21 m to the fin's top (the block 13.5 m)
"""
import math

from mesh import Mesh, hull, min_rect, outward, simplify, SKIRT
from models import GROUND, bbox_centre, edges, local, records, turned
from shapes import facing, massing, panel, parts, scaled, up_poly

NAMES = {
    'tower-tiered-crown': 'Portofino Tower',
    'tower-oval-glass': 'Continuum on South Beach I',
    'tower-curved-glass': 'ICON at South Beach',
    'slab-trio': 'Flamingo Point',
    'tower-deco-hall': 'Old City Hall',
    'low-deco-fin': 'Hotel Breakwater South Beach',
}
TOL = {'near': 0.4, 'mid': 1.2, 'far': 3.0}


def ring_of(name, lod, pred=lambda b: True):
    b = next(b for b in records(NAMES[name]) if pred(b))
    r = outward(local(b['p'], ORIGINS[name]))
    return outward(simplify(r, TOL[lod])) if lod != 'far' else outward(hull(simplify(r, TOL[lod])))


def glow_band(m, ring, y0, y1, mat, d=0.12):
    for e in edges(ring):
        if e[2] > 3.0:
            panel(m, e, 0.4, e[2] - 0.4, y0, y1, d, mat, sides=False)


def tower(m, ring, lod, body, top, lobby=6.0):
    """A tower on one outline: glass at the foot (not far), the body's material to top."""
    if lod == 'far':
        m.wall(ring, SKIRT, top, body, fit=True)
    else:
        m.wall(ring, SKIRT, lobby, 'GlassDark', fit=True)
        m.wall(ring, lobby, top, body, fit=True)


# ---------------------------------------------------------------- 1. the sand tower whose top steps in to a lantern
def tower_tiered_crown(lod):
    name, H = 'tower-tiered-crown', HEIGHTS['tower-tiered-crown']
    m = Mesh()
    m.grade = GROUND
    ring = ring_of(name, lod)
    tower(m, ring, lod, 'SlabSand', 136.0)
    m.cap(ring, 136.0, 'Roof')
    t1, t2 = scaled(ring, 0.84), scaled(ring, 0.6)
    m.wall(t1, 136.0, 143.0, 'SlabSand', fit=True)
    m.cap(t1, 143.0, 'Roof')
    m.wall(t2, 143.0, 147.0, 'StuccoTrim')
    c = (sum(p[0] for p in t2) / len(t2), sum(p[1] for p in t2) / len(t2))
    r = 0.45 * min(math.dist(c, p) for p in t2)
    m.cap(t2, 147.0, 'Roof')
    m.lathe([(r, 147.0), (r, 149.0), (0.0, H)], c, {'near': 12, 'mid': 8, 'far': 4}[lod], 'StuccoTrim', smooth=False)
    if lod != 'far':
        glow_band(m, t1, 141.2, 142.4, 'GlowWarm')
        glow_band(m, t2, 145.6, 146.4, 'GlowWarm')
    if lod == 'near':
        m.ledge(ring, 135.0, 136.4, 0.5, 'StuccoTrim')
        m.ledge(t1, 142.6, 143.4, 0.4, 'StuccoTrim')
    return m


# ---------------------------------------------------------------- 2. the white oval tower with the glass crown
def tower_oval_glass(lod):
    name, H = 'tower-oval-glass', HEIGHTS['tower-oval-glass']
    m = Mesh()
    m.grade = GROUND
    ring = ring_of(name, lod)
    tower(m, ring, lod, 'SlabWhite', 141.0, lobby=7.0)
    m.cap(ring, 141.0, 'Roof')
    crown = scaled(ring, 0.9)
    m.wall(crown, 141.0, H, 'GlassAqua', fit=True)
    m.cap(crown, H, 'Roof')
    if lod != 'far':
        glow_band(m, crown, H - 2.2, H - 1.4, 'GlowWhite')
    if lod == 'near':
        m.ledge(ring, 140.2, 141.4, 0.6, 'StuccoTrim')
    return m


# ---------------------------------------------------------------- 3. the curved glass slab with white end fins
def tower_curved_glass(lod):
    name, H = 'tower-curved-glass', HEIGHTS['tower-curved-glass']
    m = Mesh()
    m.grade = GROUND
    ring = ring_of(name, lod)
    tower(m, ring, lod, 'GlassAqua', 122.0, lobby=8.0)
    m.cap(ring, 122.0, 'Roof')
    top = scaled(ring, 0.86)
    m.wall(top, 122.0, H, 'StuccoTrim')
    m.cap(top, H, 'Roof')
    if lod == 'far':
        return m
    glow_band(m, top, H - 3.0, H - 2.2, 'GlowWhite')
    # white fins up the two shortest faces' ends: the edges of the ring's two ends along its long axis
    rot, u, w, (u0, u1), (w0, w1) = min_rect(ring)
    # (the ends are curved, so no single edge faces along the axis: take the edge furthest out at each end)
    along = lambda e: e[3][0] * u[0] + e[3][1] * u[1]
    long_ = [e for e in edges(ring) if e[2] > 1.5]
    for e in (min(long_, key=along), max(long_, key=along)):
        panel(m, e, 0.0, e[2], SKIRT, H - 0.5, 0.8, 'StuccoTrim', sides=lod == 'near')
    return m


# ---------------------------------------------------------------- 4. three bayfront slabs round a curved tower
def slab_trio(lod):
    name, H = 'slab-trio', HEIGHTS['slab-trio']
    m = Mesh()
    m.grade = GROUND
    P = parts(NAMES[name], ORIGINS[name], tol=TOL[lod])
    for q in P:
        if q['h'] > 60:
            q['h'] = 100.4
            q['top'] = lambda p: 100.4
    massing(m, P, lambda q, y0, y1: 'SlabWhite' if lod == 'far' else [(5.0, 'GlassDark'), (1e9, 'SlabWhite')])
    t = next(q for q in P if q['h'] > 60)
    plant = scaled(t['ring'], 0.55)
    m.prism(plant, 100.4, H, 'StuccoTrim', top='Roof')
    if lod != 'far':
        glow_band(m, plant, H - 1.6, H - 0.9, 'GlowWhite')
    if lod == 'near':
        for q in P:
            m.ledge(q['ring'], q['h'] - 0.8, q['h'] + 0.3, 0.4, 'StuccoTrim')
    return m


# ---------------------------------------------------------------- 5. the old hall with the stepped tower
def tower_deco_hall(lod):
    name, H = 'tower-deco-hall', HEIGHTS['tower-deco-hall']
    m = Mesh()
    m.grade = GROUND
    ring = ring_of(name, 'near')
    rot, u, w, (u0, u1), (w0, w1) = min_rect(ring)
    T = turned(rot)
    cu, cw, hu, hw = (u0 + u1) / 2, (w0 + w1) / 2, (u1 - u0) / 2, (w1 - w0) / 2
    box = lambda ku, kw: outward([T(cu - hu * ku, cw - hw * kw), T(cu + hu * ku, cw - hw * kw), T(cu + hu * ku, cw + hw * kw), T(cu - hu * ku, cw + hw * kw)])
    BODY, T1, T2 = 26.0, 34.0, 39.0
    m.wall(ring, SKIRT, BODY, 'StuccoCream', fit=True)
    m.cap(ring, BODY, 'Roof')
    side = min(hu, hw)                            # the tower: squares on the short side
    t1 = box(side * 0.82 / hu, side * 0.82 / hw)
    t2 = box(side * 0.62 / hu, side * 0.62 / hw)
    m.wall(t1, BODY, T1, 'StuccoCream', fit=True)
    m.cap(t1, T1, 'Roof')
    m.wall(t2, T1, T2, 'StuccoCream', fit=True)
    # the red tile hip roof on the top stage
    c = T(cu, cw)
    hs = side * 0.66
    pts = [T(cu - hs, cw - hs), T(cu + hs, cw - hs), T(cu + hs, cw + hs), T(cu - hs, cw + hs)]
    for a, b in zip(pts, pts[1:] + pts[:1]):
        up_poly(m, [(a[0], T2, a[1]), (b[0], T2, b[1]), (c[0], H, c[1])], 'TileRed')
    m.cap(outward(pts), T2, 'TileRed', up=False)
    if lod != 'far':
        glow_band(m, t2, T2 - 2.2, T2 - 1.0, 'GlowWarm', d=0.08)
    if lod == 'near':
        m.ledge(ring, BODY - 1.0, BODY, 0.5, 'StuccoTrim')
        m.ledge(ring, 4.6, 5.2, 0.3, 'StuccoTrim')
        m.ledge(t1, T1 - 0.8, T1, 0.4, 'StuccoTrim')
    return m


# ---------------------------------------------------------------- 6. the deco hotel with the fin
def low_deco_fin(lod):
    name, H = 'low-deco-fin', HEIGHTS['low-deco-fin']
    m = Mesh()
    m.grade = (0.0, 0.85, 14.0, 1.0)
    ring = ring_of(name, 'near' if lod != 'far' else 'far')
    BLOCK = 13.5
    m.wall(ring, SKIRT, BLOCK, 'StuccoWhite', fit=True)
    m.cap(ring, BLOCK, 'Roof')
    if lod != 'far':
        # a blue band round the parapet, eyebrows over the floors (near)
        for e in edges(ring):
            if e[2] > 2.0:
                panel(m, e, 0.0, e[2], BLOCK - 1.3, BLOCK - 0.5, 0.06, 'DecoBlue', sides=False)
        if lod == 'near':
            for y in (4.3, 7.4, 10.5):
                m.ledge(ring, y - 0.25, y, 0.6, 'StuccoTrim')
    # the fin on the street front (the face looking east, to the drive and the sea)
    e = max(edges(ring), key=lambda e: e[4][0] * min(e[2], 30.0))
    a, b, L, mid, o = e
    t = ((b[0] - a[0]) / L, (b[1] - a[1]) / L)
    P = lambda s, d: (mid[0] + t[0] * s + o[0] * d, mid[1] + t[1] * s + o[1] * d)
    fin = outward([P(-0.5, -1.0), P(0.5, -1.0), P(0.5, 2.6), P(-0.5, 2.6)])
    m.prism(fin, 6.0, H, 'DecoBlue')
    if lod != 'far':
        for s, n in ((-0.52, (-t[0], -t[1])), (0.52, t)):
            facing(m, [(P(s, 0.2)[0], 7.0, P(s, 0.2)[1]), (P(s, 2.2)[0], 7.0, P(s, 2.2)[1]), (P(s, 2.2)[0], H - 0.8, P(s, 2.2)[1]), (P(s, 0.2)[0], H - 0.8, P(s, 0.2)[1])], n, 'NeonBlue')
        facing(m, [(P(-0.4, 2.62)[0], 7.0, P(-0.4, 2.62)[1]), (P(0.4, 2.62)[0], 7.0, P(0.4, 2.62)[1]),
                   (P(0.4, 2.62)[0], H - 0.8, P(0.4, 2.62)[1]), (P(-0.4, 2.62)[0], H - 0.8, P(-0.4, 2.62)[1])], o, 'NeonPink')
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
LIT = dict(frac=1.0, gain=0.6)
DOWNLOAD = 1_000_000
# the pictures: the skyline from the bay west of the island at eye height looking east; near views from the south
PICTURES = dict(skyline=dict(eye=(-1250.0, 300.0), look=(800.0, 0.0), lens=24), near_from={})
