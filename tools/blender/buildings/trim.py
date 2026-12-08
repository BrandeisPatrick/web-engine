"""Family 3, trim by the metre and wall clutter. Kit frame as kit.py.

RUN pieces are a 1 m module of a profile swept along x from x = 0 to 1, origin on the wall face at the profile's
bottom (the reference line in extras `line`), open at both ends (nothing at the joints; a run ends at a corner piece
or in a wall), its texture on the sheet's 1 m band so modules meet without a seam. A wall's run is
n = round(L) modules, each scaled in x to L / n (the profile does not change; modillions and brackets keep two per
module). CORNER pieces join two runs round a building's outside corner with a mitre. CORNER frame (all kit corners):
origin at the corner on the reference line; wall A is the face z = 0 for x <= 0 (looking +z), wall B is the face
x = 0 for z <= 0 (looking +x); A's last module ends at x = 0, B's first starts at z = 0. A corner of another angle:
the engine turns B's arm (the mitre is a quarter turn here; the detail pass may add 120 and 135 degree corners).
Inside corners need no piece: the runs stop at the inner face line.
Profiles are (z out, y up) from the bottom at the wall round to the top at the wall.
"""
import math

from kit import Parts

# ------------------------------------------------------------------ profiles (z out, y up), with their sources
CORNICE_CLASSIC = [(0, 0), (0.06, 0.01), (0.1, 0.06), (0.13, 0.14), (0.19, 0.17), (0.19, 0.25), (0.26, 0.26),
                   (0.26, 0.32), (0.72, 0.35), (0.72, 0.52), (0.76, 0.55), (0.8, 0.63), (0.8, 0.72), (0, 0.72)]
"""Beaux-Arts cornice, projection 0.8 = height 0.72 / 0.9 (Buildings.js: H = 0.9 P): bed mould, dentil band (the
0.19 to 0.26 step: the dentils are the detail pass's), soffit with modillions, corona, cymatium. Scale it uniformly by
P / 0.8 (P = clamp(0.35 + 0.008 h, 0.4, 1.1))."""
CORNICE_BRACKETED = [(0, 0), (0.05, 0), (0.05, 0.48), (0.1, 0.5), (0.9, 0.56), (0.9, 0.82), (0.95, 0.86), (0.95, 1.0), (0, 1.0)]
"""Italianate pressed-metal cornice of row houses and lofts: a 0.5 frieze, a 0.9 soffit on scroll brackets every 0.5 m,
fascia and cap; 1.0 tall."""
CORNICE_MODERN = [(0, 0), (0.6, 0.0), (0.6, 0.3), (0.62, 0.3), (0.62, 0.35), (0, 0.35)]
"""A modern slab cap: a 0.6 projection, 0.3 fascia with a metal drip edge (1950s-70s offices and flats)."""
STRING_COURSE = [(0, 0), (0.05, -0.01), (0.09, 0.02), (0.09, 0.2), (0.07, 0.26), (0, 0.26)]
"""Buildings.js ledge: 0.26 tall, 0.09 out; a drip under, a wash on top."""
COPING = [(0.0, -0.06), (0.06, -0.06), (0.06, 0.03), (0.035, 0.04), (-0.175, 0.1), (-0.385, 0.04), (-0.41, 0.03),
          (-0.41, -0.06), (-0.35, -0.06), (-0.35, 0.0), (0.0, 0.0)]
"""Parapet coping: covers Buildings.js's 0.35 m parapet (its inner face at inset 0.35) with a lip 0.06 past each face
and 0.06 down it, a 0.1 slab weathered to a 0.06 ridge (the wash); the reference line is the parapet's top (y = 0).
A simple ring (the first models' visited its wall corner twice, which split its end caps into slivers)."""
WATER_TABLE = [(0, 0), (0.07, 0), (0.07, 0.45), (0.0, 0.52)]
"""A plinth course 0.07 proud with a 45 degree wash: Buildings.js's base course (0.07 proud, 0.5 tall)."""

PROFILES = dict(classic=CORNICE_CLASSIC, bracketed=CORNICE_BRACKETED, modern=CORNICE_MODERN, string=STRING_COURSE,
                coping=COPING, water=WATER_TABLE)


def _closed(prof):
    """A profile as a closed ring that leaves the wall plane (z = 0) open: drop repeated wall points."""
    out = []
    for p in prof:
        if not out or p != out[-1]:
            out.append(p)
    return out


def run(prof, lod, mat, x0=0.0, x1=1.0, P=None):
    P = P or Parts(lod)
    P.run = True
    pr = _closed(prof)
    if lod == 'far':
        lo, hi = min(y for _, y in pr), max(y for _, y in pr)
        o = max(z for z, _ in pr)
        P.box((x0, lo, 0), (x1, hi, o), mat, skip=('z-', 'x-', 'x+'))
        return P
    return P.ext_x(pr, x0, x1, mat, caps=(False, False))


def corner(prof, lod, mat):
    """Outside corner: A's profile at x = 0, the mitre at (z, y, z), B's profile at z = 0."""
    P = Parts(lod)
    pr = _closed(prof)
    if lod == 'far':
        lo, hi = min(y for _, y in pr), max(y for _, y in pr)
        o = max(z for z, _ in pr)
        P.box((0, lo, 0), (o, hi, o), mat, skip=('z-', 'x-'))
        return P
    rings = [[(0, y, z) for z, y in pr], [(z, y, z) for z, y in pr], [(z, y, 0) for z, y in pr]]   # z < 0 (coping): inner mitre
    return P.loft(rings, mat, caps=(False, False))


def _ex(kind, replaces, near, line, **kw):
    return dict(kind=kind, replaces=replaces, nearTris=near, L=1.0, line=line, **kw)


# ------------------------------------------------------------------ cornices, courses, coping, water table
def cornice_classic(lod):
    e = _ex('run', 'cornice() (bed mould, soffit, fascia, top quads)', 250, 'the cornice\'s bottom on the face',
            P=0.8, H=0.72, scale='uniform by P / 0.8')
    P = run(CORNICE_CLASSIC, lod, 'Stone')
    if lod != 'far':
        for x in (0.25, 0.75):                                               # modillions under the soffit
            P.loft([[(x - 0.06, 0.32, 0.26), (x + 0.06, 0.32, 0.26), (x + 0.06, 0.32, 0.66), (x - 0.06, 0.32, 0.66)],
                    [(x - 0.06, 0.22, 0.26), (x + 0.06, 0.22, 0.26), (x + 0.06, 0.28, 0.62), (x - 0.06, 0.28, 0.62)]], 'Stone')
    return P, e


def cornice_bracketed(lod):
    e = _ex('run', 'cornice() on pre-war row houses and lofts', 300, 'the frieze\'s bottom on the face', P=0.95, H=1.0)
    P = run(CORNICE_BRACKETED, lod, 'PaintedMetal')
    if lod != 'far':
        br = [(0.05, 0.12), (0.12, 0.1), (0.16, 0.22), (0.3, 0.38), (0.6, 0.47), (0.86, 0.5), (0.86, 0.56), (0.05, 0.5)]
        for x in (0.25, 0.75):
            P.ext_x(br, x - 0.05, x + 0.05, 'PaintedMetal')
    return P, e


def cornice_modern(lod):
    return run(CORNICE_MODERN, lod, 'Concrete'), _ex('run', 'cornice() / ledge() on modern flats and offices', 60,
                                                     'the slab\'s underside on the face', P=0.62, H=0.35)


def string_course(lod):
    return run(STRING_COURSE, lod, 'Stone'), _ex('run', 'ledge() string courses (0.26 x 0.09)', 60, 'the course\'s bottom', P=0.09, H=0.26)


def parapet_coping(lod):
    return run(COPING, lod, 'Stone'), _ex('run', 'parapet() coping quads', 60, 'the parapet\'s top on the face', P=0.06,
                                          H=0.1, back=0.41)


def water_table(lod):
    return run(WATER_TABLE, lod, 'Stone'), _ex('run', 'massing() base course quads', 40, 'grade (the wall\'s foot)', P=0.07, H=0.52)


def _corner_piece(prof, mat, near, replaces):
    def f(lod):
        return corner(prof, lod, mat), dict(kind='corner', replaces=replaces, nearTris=near)
    return f


def quoins(lod):
    """A storey of quoins at an outside corner: courses 0.36 tall, alternately 0.45 and 0.3 long on each face,
    0.04 proud, 15 mm joints. Corner frame; stacks floor on floor (stretch y: the courses re-space)."""
    H, n = 3.6, 10
    e = dict(kind='corner', replaces='new (Buildings.js corners are plain; massing corner piers on towers)', nearTris=600,
             H=H, sy=[0.0, 0.0], Hr=[2.8, 4.5])
    P = Parts(lod)
    if lod == 'far':
        P.box((-0.38, 0, 0), (0.04, H, 0.04), 'Stone', skip=('z-',))
        P.box((0, 0, -0.38), (0.04, H, 0.0), 'Stone', skip=('x-', 'z+'))
        return P, e
    for k in range(n):
        y0, y1 = H * k / n + 0.0075, H * (k + 1) / n - 0.0075
        la, lb = (0.45, 0.3) if k % 2 == 0 else (0.3, 0.45)
        P.box((-la, y0, 0), (0.04, y1, 0.04), 'Stone', skip=('z-',))
        P.box((0, y0, -lb), (0.04, y1, 0), 'Stone', skip=('x-', 'z+'))
    return P, e


def pilaster(lod):
    """A pilaster shaft 0.5 wide, 0.12 proud, one storey (stretch y), with a fillet each side. Origin at its bottom-left."""
    W, H = 0.5, 3.6
    e = dict(kind='wall', replaces="relief() 'piers' boxes (pre-war masonry)", nearTris=150, W=W, H=H, sy=[0.0, 0.0],
             Hr=[2.0, 6.0], sx=[0.05, 0.05], Wr=[0.4, 0.9])
    P = Parts(lod)
    if lod == 'far':
        P.box((0, 0, 0), (W, H, 0.12), 'Stone', skip=('z-', 'y-', 'y+'))
        return P, e
    P.ext_y([(0, 0), (0, 0.09), (0.03, 0.12), (W - 0.03, 0.12), (W, 0.09), (W, 0)], 0, H, 'Stone')
    for x in (0.12, 0.25, 0.38):                                             # flutes as raised fillets (mid)
        P.box((x - 0.01, 0.2, 0.12), (x + 0.01, H - 0.2, 0.125), 'Stone', skip=('z-',))
    return P, e


def pilaster_base(lod):
    W = 0.64
    e = dict(kind='wall', replaces='new', nearTris=200, W=W, H=0.45, note='origin at its bottom-left; centre it under the shaft (x - 0.07)')
    P = Parts(lod)
    if lod == 'far':
        return None, e
    P.box((0, 0, 0), (W, 0.25, 0.2), 'Stone', skip=('z-', 'y-'))
    P.loft([[(0.03, 0.25, 0), (W - 0.03, 0.25, 0), (W - 0.03, 0.25, 0.17), (0.03, 0.25, 0.17)],
            [(0.05, 0.35, 0), (W - 0.05, 0.35, 0), (W - 0.05, 0.35, 0.16), (0.05, 0.35, 0.16)],
            [(0.07, 0.45, 0), (W - 0.07, 0.45, 0), (W - 0.07, 0.45, 0.12), (0.07, 0.45, 0.12)]], 'Stone', caps=(False, False))
    return P, e


def pilaster_capital(lod):
    W = 0.7
    e = dict(kind='wall', replaces='new', nearTris=600, W=W, H=0.5, note='origin at its bottom-left; centre it on the shaft (x - 0.1)')
    P = Parts(lod)
    if lod == 'far':
        return None, e
    P.loft([[(0.1, 0, 0), (W - 0.1, 0, 0), (W - 0.1, 0, 0.12), (0.1, 0, 0.12)],
            [(0.08, 0.06, 0), (W - 0.08, 0.06, 0), (W - 0.08, 0.06, 0.15), (0.08, 0.06, 0.15)],
            [(0.02, 0.36, 0), (W - 0.02, 0.36, 0), (W - 0.02, 0.36, 0.2), (0.02, 0.36, 0.2)]], 'Stone', caps=(False, False))
    P.box((0, 0.36, 0), (W, 0.5, 0.22), 'Stone', skip=('z-',))                 # abacus
    for x in (0.06, W - 0.06):                                               # volutes as discs
        P.tube((x, 0.28, 0.16), (x, 0.28, 0.24), 0.07, 'Stone', 8)
    return P, e


# ------------------------------------------------------------------ wall clutter
def pipe_parts(P, x, y0, y1, r, off, every=1.8):
    P.tube((x, y0, off), (x, y1, off), r, 'PaintedMetal', 6)
    k = max(1, round((y1 - y0) / every))
    for i in range(k):
        y = y0 + (y1 - y0) * (i + 0.5) / k
        P.box((x - r - 0.01, y - 0.02, 0), (x + r + 0.01, y + 0.02, off + r * 0.3), 'DarkMetal')
    return P


def meter_bank_parts(P, x, y, n=3):
    """Gas meters on a riser and a manifold: centred at x, the manifold at y."""
    w = 0.42
    P.tube((x - w * n / 2, y, 0.08), (x + w * n / 2, y, 0.08), 0.03, 'PaintedMetal', 6)
    P.tube((x - w * n / 2 - 0.1, 0.0, 0.08), (x - w * n / 2 - 0.1, y + 0.03, 0.08), 0.03, 'PaintedMetal', 6)
    for i in range(n):
        cx = x - w * n / 2 + w * (i + 0.5)
        P.tube((cx, y, 0.08), (cx, y + 0.12, 0.08), 0.02, 'PaintedMetal', 6)
        P.box((cx - 0.17, y + 0.12, 0.02), (cx + 0.17, y + 0.57, 0.27), 'Aluminium', skip=('z-',))
        P.box((cx - 0.07, y + 0.4, 0.27), (cx + 0.07, y + 0.5, 0.29), 'Glass')                # the dial window
    return P


def downpipe(lod):
    e = dict(kind='run-y', replaces='new', nearTris=120, L=1.0, r=0.05, off=0.08,
             note='a vertical 1 m module (y 0..1) centred on x = 0, 0.08 off the wall; one bracket a module; modules stack')
    P = Parts(lod)
    if lod == 'far':
        return None, e
    P.tube((0, 0, 0.08), (0, 1, 0.08), 0.05, 'PaintedMetal', 6, caps=(False, False))
    P.box((-0.06, 0.48, 0), (0.06, 0.52, 0.1), 'DarkMetal')
    return P, e


def downpipe_hopper(lod):
    e = dict(kind='wall', replaces='new', nearTris=300, W=0.3, H=0.6, note='origin at the pipe top on its axis line at the wall')
    P = Parts(lod)
    if lod == 'far':
        return None, e
    P.loft([[(-0.04, 0, 0.04), (0.04, 0, 0.04), (0.04, 0, 0.12), (-0.04, 0, 0.12)],
            [(-0.15, 0.3, 0.0), (0.15, 0.3, 0.0), (0.15, 0.3, 0.25), (-0.15, 0.3, 0.25)],
            [(-0.15, 0.45, 0.0), (0.15, 0.45, 0.0), (0.15, 0.45, 0.25), (-0.15, 0.45, 0.25)]], 'PaintedMetal', caps=(True, False))
    P.tube((0, 0.45, 0.08), (0, 0.6, 0.08), 0.04, 'PaintedMetal', 6)
    return P, e


def downpipe_shoe(lod):
    e = dict(kind='wall', replaces='new', nearTris=100, W=0.1, H=0.3, note='origin at grade under the pipe at the wall')
    P = Parts(lod)
    if lod == 'far':
        return None, e
    P.sweep([(0, 0.35, 0.08), (0, 0.12, 0.08), (0, 0.05, 0.2)], 0.05, 'PaintedMetal', 6)
    return P, e


def wall_vent(lod):
    e = dict(kind='wall', replaces='new', nearTris=150, W=0.4, H=0.3, note='origin at its bottom-left on the wall')
    P = Parts(lod)
    if lod == 'far':
        return None, e
    P.box((0, 0, 0), (0.4, 0.3, 0.03), 'Aluminium', skip=('z-',))
    for k in range(4):
        y = 0.04 + k * 0.065
        P.loft([[(0.03, y, 0.03), (0.37, y, 0.03)], [(0.03, y + 0.05, 0.06), (0.37, y + 0.05, 0.06)]], 'Aluminium', caps=(False, False))
    P.loft([[(0, 0.3, 0), (0.4, 0.3, 0)], [(0, 0.34, 0.1), (0.4, 0.34, 0.1)]], 'Aluminium', caps=(False, False))
    return P, e


def meter_bank(lod):
    e = dict(kind='wall', replaces='new', nearTris=800, W=1.4, H=1.1, note='origin at grade at the bank\'s centre on the wall')
    P = Parts(lod)
    if lod == 'far':
        return None, e
    return meter_bank_parts(P, 0.0, 0.5), e


def wall_lamp(lod):
    e = dict(kind='wall', replaces='new', nearTris=300, W=0.2, H=0.3, note='origin at its middle on the wall; lens is Emissive')
    P = Parts(lod)
    if lod == 'far':
        return None, e
    P.box((-0.1, -0.15, 0), (0.1, 0.15, 0.04), 'DarkMetal', skip=('z-',))
    P.loft([[(-0.08, -0.1, 0.04), (0.08, -0.1, 0.04), (0.08, 0.1, 0.04), (-0.08, 0.1, 0.04)],
            [(-0.07, -0.08, 0.12), (0.07, -0.08, 0.12), (0.07, 0.08, 0.12), (-0.07, 0.08, 0.12)]], 'Emissive', caps=(False, True))
    P.box((-0.09, 0.1, 0.04), (0.09, 0.13, 0.15), 'DarkMetal')
    return P, e


def camera_dome(lod):
    e = dict(kind='wall', replaces='new', nearTris=250, W=0.15, H=0.2, note='origin at its wall plate\'s middle')
    P = Parts(lod)
    if lod == 'far':
        return None, e
    P.box((-0.06, -0.06, 0), (0.06, 0.06, 0.02), 'Aluminium', skip=('z-',))
    P.box((-0.025, -0.02, 0.02), (0.025, 0.02, 0.25), 'Aluminium')
    P.lathe([(0.0, -0.02), (0.08, 0.0), (0.09, 0.02)], 'Aluminium', 10, c=(0, 0.25), caps=(False, True))
    P.lathe([(0.0, -0.09), (0.05, -0.08), (0.075, -0.04), (0.08, -0.02)], 'Glass', 10, c=(0, 0.25), caps=(False, False))
    return P, e


def conduit_run(lod):
    e = dict(kind='run', replaces='new', nearTris=100, L=1.0, line='the conduit\'s axis height; 0.03 off the wall')
    P = Parts(lod)
    if lod == 'far':
        return None, e
    P.tube((0, 0, 0.03), (1, 0, 0.03), 0.013, 'PaintedMetal', 4, caps=(False, False))
    P.box((0.48, -0.02, 0), (0.52, 0.02, 0.05), 'DarkMetal')
    return P, e


def standpipe(lod):
    """A fire department connection: a wall plate, a body 0.15 across, two 65 mm inlets angled down 45 degrees with
    caps. Origin at its plate's middle on the wall, 0.45 to 1.2 m above grade."""
    e = dict(kind='wall', replaces='new', nearTris=600, W=0.5, H=0.3)
    P = Parts(lod)
    if lod == 'far':
        return None, e
    P.box((-0.25, -0.15, 0), (0.25, 0.15, 0.02), 'PaintedMetal', skip=('z-',))
    P.tube((0, 0, 0.02), (0, 0, 0.18), 0.075, 'PaintedMetal', 8)
    for s in (-1, 1):
        a, b = (s * 0.05, 0, 0.15), (s * 0.15, -0.08, 0.28)
        P.tube(a, b, 0.04, 'PaintedMetal', 8)
        P.tube(b, (s * 0.17, -0.095, 0.30), 0.05, 'PaintedMetal', 8)
    return P, e


PIECES = [
    ('cornice-classic', cornice_classic, (120, 6)),
    ('cornice-classic-corner', _corner_piece(CORNICE_CLASSIC, 'Stone', 300, 'cornice() at a corner'), (60, 8)),
    ('cornice-bracketed', cornice_bracketed, (120, 6)),
    ('cornice-bracketed-corner', _corner_piece(CORNICE_BRACKETED, 'PaintedMetal', 300, 'cornice() at a corner'), (60, 8)),
    ('cornice-modern', cornice_modern, (30, 6)),
    ('cornice-modern-corner', _corner_piece(CORNICE_MODERN, 'Concrete', 60, 'cornice() at a corner'), (30, 8)),
    ('string-course', string_course, (30, 6)),
    ('string-course-corner', _corner_piece(STRING_COURSE, 'Stone', 60, 'ledge() at a corner'), (30, 8)),
    ('parapet-coping', parapet_coping, (40, 6)),
    ('parapet-coping-corner', _corner_piece(COPING, 'Stone', 60, 'parapet() coping at a corner'), (40, 8)),
    ('water-table', water_table, (20, 6)),
    ('water-table-corner', _corner_piece(WATER_TABLE, 'Stone', 40, 'base course at a corner'), (20, 8)),
    ('quoins', quoins, (250, 20)),
    ('pilaster', pilaster, (60, 6)),
    ('pilaster-base', pilaster_base, (60, 0)),
    ('pilaster-capital', pilaster_capital, (120, 0)),
    ('downpipe', downpipe, (40, 0)),
    ('downpipe-hopper', downpipe_hopper, (60, 0)),
    ('downpipe-shoe', downpipe_shoe, (40, 0)),
    ('wall-vent', wall_vent, (60, 0)),
    ('meter-bank', meter_bank, (250, 0)),
    ('wall-lamp', wall_lamp, (60, 0)),
    ('camera-dome', camera_dome, (120, 0)),
    ('conduit-run', conduit_run, (40, 0)),
    ('standpipe', standpipe, (200, 0)),
]
