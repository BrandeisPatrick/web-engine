"""Six Midtown landmarks for the New York drive, each built from code at three levels from its baked records in
samples/public/nyc/map/city.json (models.use('nyc'); the shared helpers: models.py, shapes.py). First models:
massing, setbacks and tapers from the map's parts, crowns and masts, the facade rhythm from the tiles; no lettering,
logos or screen content. The names are neutral; the map names they replace are data (NAMES), as the game matches
records by name.

Chosen by what a driver sees on the skyline from the avenues and at the ends of the cross streets round Times Square
(the map is 1.5 km square round it):
  tower-tapered-spire   the tallest: a glass tower whose faces lean in as it rises, a faceted crown and a spire,
                        seen down every cross street east of Fifth
  tower-crystal-spire   the faceted glass tower on the park, its sloped facets and its spire
  tower-lattice-mast    the square tower at the north-east corner of the square: its crown of square frames and
                        a steel lattice mast
  tower-wedge-screens   the narrow wedge at the south end of the square, wrapped in screens, a mast with a ball on
                        top: the view up the square from every car on Seventh Avenue and Broadway
  tower-rod-mast        the glass tower in a pale screen with a thin mast, at the west end of the street
  tower-deco-slab       the limestone slab with its setbacks that closes the centre of the plaza block, the
                        city's deco skyline

Left out because the map does not hold them (they are outside its square): the Empire State Building, the
Chrysler Building, the Hearst Tower, Central Park Tower, Grand Central and the MetLife building.

Heights (public figures where they are known; the map's parts give the setbacks):
  tower-tapered-spire   427 m to the spire's tip; the crown's facets to 397 m (the map's)
  tower-crystal-spire   366 m to the spire's tip; the sloped facets to 279 m
  tower-lattice-mast    351 m to the mast's tip; the roof frames 200-225 m, the mast's foot 252 m
  tower-wedge-screens   119 m to the ball; the roof at 110.6 m
  tower-rod-mast        319 m to the mast's tip; the screen to 244 m
  tower-deco-slab       260 m to the roof (the map's), setbacks from the map's parts
"""
import math

from mesh import Mesh
from models import GROUND, bbox_centre, edges, records, local
from shapes import far_taper, massing, panel, parts, spire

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


def _c(ring):
    return (sum(p[0] for p in ring) / len(ring), sum(p[1] for p in ring) / len(ring))


def _pin(name, pred):
    """The plan point (local) of the map's thin part that marks a spire or a mast."""
    b = next(b for b in records(NAMES[name]) if pred(b))
    return _c(local(b['p'], ORIGINS[name]))


# ---------------------------------------------------------------- 1. the tapering tower with the spire
def tower_tapered_spire(lod):
    name = 'tower-tapered-spire'
    lobby = lambda q, y0, y1: [(14.0, 'GlassDark'), (1e9, 'GlassPale')] if q['h'] < 100 or lod == 'near' else 'GlassPale'
    m = Mesh()
    m.grade = GROUND
    pin = _pin(name, lambda b: b.get('r') == 'pyramidal')
    if lod == 'far':
        P = parts(NAMES[name], ORIGINS[name], lambda b: b['h'] > 300)
        B = far_taper(m, [p for q in P for p in q['ring']], 12.0, 330.0, 0.78, 397.0, 'GlassPale', 'GlassPale')
        spire(m, pin, 380.0, HEIGHTS[name], 1.6, 4, 'SteelGrey')
        return m
    P = parts(NAMES[name], ORIGINS[name], lambda b: b.get('r') != 'pyramidal', centre=pin, tol=TOL[lod])
    massing(m, P, lobby)
    spire(m, pin, 395.0, HEIGHTS[name], 1.4, SEGS[lod], 'SteelGrey', rings=(405.0,) if lod == 'near' else (),
          beacon='GlowRed' if lod == 'near' else None)
    if lod == 'near':                              # the crown lit from inside: a band of light under its facets
        for q in P:
            if q['h'] >= 397:
                for e in edges(q['ring']):
                    if e[2] > 4:
                        panel(m, e, 0.5, e[2] - 0.5, 332.0, 334.0, 0.15, 'GlowWhite', sides=False)
    return m


# ---------------------------------------------------------------- 2. the faceted glass tower on the park
def tower_crystal_spire(lod):
    name = 'tower-crystal-spire'
    pin = _pin(name, lambda b: b.get('r') == 'pyramidal')
    mats = lambda q, y0, y1: [(16.0, 'GlassDark'), (1e9, 'GlassCrystal')] if q['h'] < 60 or lod == 'near' else 'GlassCrystal'
    m = Mesh()
    m.grade = GROUND
    if lod == 'far':
        P = parts(NAMES[name], ORIGINS[name], lambda b: b['h'] > 200)
        far_taper(m, [p for q in P for p in q['ring']], 40.0, 240.0, 0.85, 279.0, 'GlassCrystal', 'GlassCrystal')
        spire(m, pin, 270.0, HEIGHTS[name], 1.8, 4, 'SteelGrey')
        return m
    P = parts(NAMES[name], ORIGINS[name], lambda b: b.get('r') != 'pyramidal', centre=pin, tol=TOL[lod])
    massing(m, P, mats)
    spire(m, pin, 276.0, HEIGHTS[name], 2.4, SEGS[lod], 'SteelGrey', rings=(300.0, 330.0) if lod == 'near' else (),
          beacon='GlowWhite' if lod == 'near' else None)
    return m


# ---------------------------------------------------------------- 3. the square tower with the frames and the mast
def tower_lattice_mast(lod):
    name = 'tower-lattice-mast'
    pin = _pin(name, lambda b: b.get('r') == 'pyramidal')

    def mats(q, y0, y1):
        if q['m'] == 'concrete':
            return 'LimestoneSlab'
        if q['h'] < 50:
            return 'GlassDark'
        return 'SteelGrey' if q['h'] > 240 else 'GlassBlueGrey'
    m = Mesh()
    m.grade = GROUND
    if lod == 'far':
        P = parts(NAMES[name], ORIGINS[name], lambda b: 150 < b['h'] < 230 and not b.get('mh'))
        far_taper(m, [p for q in P for p in q['ring']], 12.0, 220.0, 0.95, None, 'GlassBlueGrey')
        m.box(pin[0], pin[1], 6.0, 6.0, 220.0, 252.0, 'SteelGrey')
        spire(m, pin, 252.0, HEIGHTS[name], 4.0, 4, 'SteelGrey')
        return m
    P = parts(NAMES[name], ORIGINS[name], lambda b: b.get('r') != 'pyramidal', tol=TOL[lod])
    massing(m, [q for q in P if q['lo'] == 0], mats)
    # the crown's four square frames (the map's parts that start at 200 m): open squares of steel on each face
    for q in P:
        if q['lo'] <= 0:
            continue
        if lod == 'mid':
            m.prism(q['ring'], q['lo'], q['h'], 'SteelGrey')
            continue
        for e in edges(q['ring']):
            a, b, L, mid, o = e
            panel(m, e, 0.0, L, q['lo'], q['lo'] + 1.2, 0.8, 'SteelGrey')
            panel(m, e, 0.0, L, q['h'] - 1.2, q['h'], 0.8, 'SteelGrey')
            panel(m, e, 0.0, 1.2, q['lo'] + 1.2, q['h'] - 1.2, 0.8, 'SteelGrey')
            panel(m, e, L - 1.2, L, q['lo'] + 1.2, q['h'] - 1.2, 0.8, 'SteelGrey')
            panel(m, e, 2.0, L - 2.0, q['lo'] + 2.0, q['h'] - 2.0, 0.1, 'GlowWhite', sides=False)
    # the mast: a square lattice that narrows, platforms near
    tip = HEIGHTS[name]
    if lod == 'near':
        for k, (y0, y1, r0, r1) in enumerate(((252.0, 290.0, 3.2, 2.4), (290.0, 320.0, 2.4, 1.6), (320.0, 345.0, 1.6, 0.8))):
            for sx, sz in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
                m.beam((pin[0] + sx * r0, y0, pin[1] + sz * r0), (pin[0] + sx * r1, y1, pin[1] + sz * r1), 0.35, 'SteelGrey')
            for y, r in ((y0 + (y1 - y0) * 0.33, r0 * 0.67 + r1 * 0.33), (y0 + (y1 - y0) * 0.67, r0 * 0.33 + r1 * 0.67), (y1, r1)):
                for (ax, az), (bx, bz) in (((-1, -1), (1, -1)), ((1, -1), (1, 1)), ((1, 1), (-1, 1)), ((-1, 1), (-1, -1))):
                    m.beam((pin[0] + ax * r, y, pin[1] + az * r), (pin[0] + bx * r, y, pin[1] + bz * r), 0.25, 'SteelGrey')
        spire(m, pin, 345.0, tip, 0.5, 6, 'SteelGrey', beacon='GlowRed')
    else:
        m.lathe([(4.2, 252.0), (2.2, 320.0), (1.0, 345.0), (0.0, tip)], pin, 4, 'SteelGrey', a0=math.pi / 4, smooth=False)
    return m


# ---------------------------------------------------------------- 4. the narrow wedge in screens
def tower_wedge_screens(lod):
    name = 'tower-wedge-screens'
    m = Mesh()
    m.grade = GROUND
    P = parts(NAMES[name], ORIGINS[name], tol=TOL[lod] * 0.5)
    massing(m, P, lambda q, y0, y1: 'StoneTrim')
    roof = max(q['h'] for q in P)
    # screens on every face more than 6 m wide, stacked from the shop fronts to under the roof; a mix of colours
    screens = ('ScreenA', 'ScreenB', 'ScreenC', 'ScreenD')
    k = 0
    for q in P:
        for e in edges(q['ring']):
            a, b, L, mid, o = e
            if L < 6.0:
                continue
            ys = [6.0, 20.0, 34.0, 50.0, 66.0] if lod != 'far' else [6.0, 66.0]
            for y0, y1 in zip(ys, ys[1:] + [min(q['h'] - 6.0, 80.0)]):
                if y1 <= y0 + 2:
                    continue
                if lod == 'far':
                    panel(m, e, 0.3, L - 0.3, y0, y1, 0.4, screens[k % 4], sides=False)
                else:
                    panel(m, e, 0.4, L - 0.4, y0 + 0.4, y1 - 0.4, 0.9, screens[k % 4], sides=lod == 'near')
                k += 1
    # the mast with the ball on the roof
    top = next(q for q in P if q['h'] == roof)
    c = _c(top['ring'])
    if lod == 'far':
        m.box(c[0], c[1], 0.8, 0.8, roof, HEIGHTS[name], 'SteelGrey')
        return m
    m.box(c[0], c[1], 1.6, 1.6, roof, roof + 3.0, 'SteelGrey')
    m.lathe([(0.35, roof + 3.0), (0.35, HEIGHTS[name] - 3.6)], c, 6, 'SteelGrey', close_top=False)
    ball = [(1.8 * math.sin(t * math.pi), HEIGHTS[name] - 1.8 - 1.8 * math.cos(t * math.pi)) for t in (0.0, 0.2, 0.4, 0.6, 0.8, 1.0)]
    ball[0], ball[-1] = (0.0, ball[0][1]), (0.0, HEIGHTS[name])
    m.lathe(ball, c, SEGS[lod] + 2, 'GlowWhite', smooth=lod == 'near')
    return m


# ---------------------------------------------------------------- 5. the tower in a pale screen with a mast
def tower_rod_mast(lod):
    name = 'tower-rod-mast'
    m = Mesh()
    m.grade = GROUND
    core = next(b for b in records(NAMES[name]) if b.get('m') == 'concrete')
    c = _c(local(core['p'], ORIGINS[name]))
    if lod == 'far':
        P = parts(NAMES[name], ORIGINS[name], lambda b: b['h'] > 200)
        far_taper(m, [p for q in P for p in q['ring']], 12.0, 244.0, 1.0, None, 'GlassRodScreen')
        spire(m, c, 244.0, HEIGHTS[name], 1.4, 4, 'SteelGrey')
        return m
    mats = lambda q, y0, y1: (('GlassDark' if q['h'] < 50 else [(12.0, 'GlassDark'), (1e9, 'GlassRodScreen')])
                              if q['m'] != 'concrete' else 'SteelGrey')
    P = parts(NAMES[name], ORIGINS[name], tol=TOL[lod])
    massing(m, [q for q in P if q['lo'] == 0], mats)
    for q in P:                                    # the screen's corner panels that stand off the ground
        if q['lo'] > 0:
            m.prism(q['ring'], q['lo'], q['h'], 'GlassRodScreen', bottom=True)
    spire(m, c, 232.0, HEIGHTS[name], 1.3, SEGS[lod], 'SteelGrey', rings=(250.0, 270.0) if lod == 'near' else (),
          beacon='GlowRed' if lod == 'near' else None)
    return m


# ---------------------------------------------------------------- 6. the deco slab with setbacks
def tower_deco_slab(lod):
    name = 'tower-deco-slab'
    m = Mesh()
    m.grade = GROUND
    mats = lambda q, y0, y1: [(9.0, 'GlassDark'), (1e9, 'LimestoneSlab')] if lod != 'far' else 'LimestoneSlab'
    if lod == 'far':
        P = parts(NAMES[name], ORIGINS[name], lambda b: b['h'] in (260, 245, 220, 175, 125), tol=3.0)
    else:
        P = parts(NAMES[name], ORIGINS[name], tol=TOL[lod])
    massing(m, [q for q in P if q['lo'] == 0], mats)
    for q in P:
        if q['lo'] > 0:
            m.prism(q['ring'], q['lo'], q['h'], 'LimestoneSlab', top='Roof', bottom=True)
    top = next(q for q in P if q['h'] == HEIGHTS[name])
    if lod != 'far':                               # the lit top: a band of warm light under the roof's parapet
        for e in edges(top['ring']):
            if e[2] > 8:
                panel(m, e, 1.0, e[2] - 1.0, HEIGHTS[name] - 6.0, HEIGHTS[name] - 4.5, 0.12, 'GlowWarm', sides=False)
    if lod == 'near':
        m.ledge(top['ring'], HEIGHTS[name] - 1.0, HEIGHTS[name], 0.3, 'StoneTrim', over=False)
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
# the night layer (landmarks.night_layer): windows lit by the city's night factor; `frac` scales its lit share
LIT = dict(frac=0.85, gain=0.6)
DOWNLOAD = 1_000_000
# the pictures: the skyline from the west end of 42nd Street at eye height looking east; near views from the south
PICTURES = dict(skyline=dict(eye=(-740.0, 420.0), look=(700.0, -100.0), lens=24), near_from={})
