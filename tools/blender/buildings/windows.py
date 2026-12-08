"""Family 2, the upper floors: window units (one per FACADE style the engine has, and what a real street adds),
add-ons that hang on a window, balconies and the fire escape. Kit frame as kit.py.

A WINDOW unit: origin on the wall face at the opening's bottom-left corner (seen from the street), x 0..W, y 0..H;
it holds the reveal (from z = 0 back to the pane), the frame, sashes and glass, and what stands proud (sill, lintel,
hood). The engine cuts the opening as detailWall does now and places the unit in it instead of its instanced
unitWindow (same opening; see README for the instance matrix). Stretch by kit.stretch (sx, sy fixed margins).
The reveal depth is the style's st.depth (0.12 to 0.32): the unit is built at its `reveal` and the engine may scale
the part behind z = 0 to its depth (z' = z * depth / reveal for z < 0).

Balconies and fire escapes STACK by floor: origin on the face at the floor line (y = 0 the floor's top) at the
left end; one per floor, the drop ladder once under the lowest platform.
"""
import math

from kit import Parts, arc, bars, pane, reveal, rail
import dims as D

FR_W = 0.06


def ex(kind, replaces, near, W, H, sx, sy, Wr, Hr, reveal_d=0.14, **kw):
    e = dict(kind=kind, replaces=replaces, nearTris=near, W=W, H=H, sx=list(sx), sy=list(sy), Wr=list(Wr), Hr=list(Hr),
             reveal=reveal_d)
    e.update(kw)
    return e


def sill_lintel(P, W, H, sill='Stone', lintel='Stone', lh=0.2, lug=D.SILL_LUG, hood=False):
    """A stone sill (slopes out, lugs past the jambs) and a flat lintel over the head (the unitWindow's numbers)."""
    P.loft([[(-lug, -D.SILL_H, -0.02), (W + lug, -D.SILL_H, -0.02), (W + lug, -D.SILL_H, D.SILL_OUT), (-lug, -D.SILL_H, D.SILL_OUT)],
            [(-lug, 0.0, -0.02), (W + lug, 0.0, -0.02), (W + lug, -0.025, D.SILL_OUT), (-lug, -0.025, D.SILL_OUT)]], sill)
    if lintel:
        P.box((-0.06, H, 0), (W + 0.06, H + lh, 0.055 if not hood else 0.12), lintel)
        if hood:
            P.box((-0.12, H + lh, 0), (W + 0.12, H + lh + 0.06, 0.18), lintel)
    return P


def sash(P, x0, y0, x1, y1, z, w=0.055, mat='Timber', nx=1, ny=1):
    """A sash: a frame of w round the glass, glazing bars for nx x ny lights."""
    bars(P, x0, y0, x1, y1, nx, ny, w, z - 0.025, z + 0.025, mat)
    pane(P, x0 + w, y0 + w, x1 - w, y1 - w, z - 0.01)
    return P


# ------------------------------------------------------------------ window units
def double_hung(lod):
    """A one-over-one double-hung window in a timber frame: the upper sash proud of the lower, a meeting rail at half,
    a stone sill and lintel (FACADE.PAIR and SMALL; most flats and older offices)."""
    W, H, r = 1.0, 1.8, 0.16
    e = ex('window', 'unitWindow in FACADE.PAIR / SMALL / PUNCHED (pre-war) openings', 500, W, H, (0.12, 0.12),
           (0.2, 0.25), (0.7, 1.4), (1.3, 2.6), r)
    P = Parts(lod)
    if lod == 'far':
        return None, e
    reveal(P, 0, 0, W, H, r, 'Stone')
    z = -r + 0.06
    P.frame(0, 0, W, H, FR_W, -r, z, 'Timber')                                                  # box frame
    m = H / 2
    sash(P, FR_W, FR_W, W - FR_W, m + 0.03, z, ny=1)                                            # lower sash
    sash(P, FR_W, m - 0.03, W - FR_W, H - FR_W, z + 0.05, ny=1)                                 # upper sash
    sill_lintel(P, W, H)
    return P, e


def arched(lod):
    """A round-arched window with a keystone: brick voussoir ring proud of the wall, a fanlight over a pair of
    casements, stone sill (FACADE.CLASSIC on pre-war masonry)."""
    W, H, r = 1.2, 2.4, 0.22
    R = W / 2
    e = ex('window', 'unitWindow in FACADE.CLASSIC openings (pre-war)', 700, W, H, (0.15, 0.15), (0.2, R + 0.25),
           (1.0, 1.5), (1.8, 3.2), r, note='the arch keeps its rise W / 2 in y; x stretches it to an ellipse within Wr')
    P = Parts(lod)
    if lod == 'far':
        return None, e
    n = 8
    yc = H - R
    pts = arc(R, yc, R, 180, 0, n)                                  # the arched head, left to right
    # reveal: jambs, sill, and the soffit round the arch
    P.face([(0, 0, 0), (0, yc, 0), (0, yc, -r), (0, 0, -r)], 'BrickTrim', (1, 0, 0))
    P.face([(W, 0, 0), (W, yc, 0), (W, yc, -r), (W, 0, -r)], 'BrickTrim', (-1, 0, 0))
    P.face([(0, 0, 0), (W, 0, 0), (W, 0, -r), (0, 0, -r)], 'Stone', (0, 1, 0))
    for (x0, y0), (x1, y1) in zip(pts, pts[1:]):
        P.face([(x0, y0, 0), (x1, y1, 0), (x1, y1, -r), (x0, y0, -r)], 'BrickTrim', (R - (x0 + x1) / 2, yc - (y0 + y1) / 2, 0))
    z = -r + 0.06
    pane(P, 0, 0, W, yc, z - 0.02)
    P.face([(R, yc, z - 0.02)] + [(x, y, z - 0.02) for x, y in pts], 'Glass', (0, 0, 1))
    P.frame(0, 0, W, yc, FR_W, z - 0.03, z + 0.03, 'Timber', bars=(True, False, True, True))
    P.box((0, yc - 0.03, z - 0.03), (W, yc + 0.03, z + 0.03), 'Timber')                         # springing transom
    P.box((R - 0.03, FR_W, z - 0.03), (R + 0.03, yc, z + 0.03), 'Timber')                       # casement meeting
    for a in (45, 90, 135):                                                                       # fanlight bars
        P.loft([[(R - 0.02, yc, z - 0.02), (R + 0.02, yc, z - 0.02), (R + 0.02, yc, z + 0.02), (R - 0.02, yc, z + 0.02)],
                [(R + R * math.cos(math.radians(a)) - 0.02, yc + R * math.sin(math.radians(a)), z - 0.02),
                 (R + R * math.cos(math.radians(a)) + 0.02, yc + R * math.sin(math.radians(a)), z - 0.02),
                 (R + R * math.cos(math.radians(a)) + 0.02, yc + R * math.sin(math.radians(a)), z + 0.02),
                 (R + R * math.cos(math.radians(a)) - 0.02, yc + R * math.sin(math.radians(a)), z + 0.02)]], 'Timber')
    # voussoir ring 0.22 wide, 0.04 proud, and the keystone
    outer = arc(R, yc, R + 0.22, 180, 0, n)
    for (a0, a1), (b0, b1) in zip(zip(pts, pts[1:]), zip(outer, outer[1:])):
        P.loft([[(a0[0], a0[1], 0), (b0[0], b0[1], 0), (b1[0], b1[1], 0), (a1[0], a1[1], 0)],
                [(a0[0], a0[1], 0.04), (b0[0], b0[1], 0.04), (b1[0], b1[1], 0.04), (a1[0], a1[1], 0.04)]], 'BrickTrim',
               caps=(False, True))
    P.ext_z([(R - 0.1, H - 0.02), (R + 0.1, H - 0.02), (R + 0.15, H + 0.3), (R - 0.15, H + 0.3)], 0, 0.08, 'Stone')
    sill_lintel(P, W, H, lintel=None)
    return P, e


def industrial(lod):
    """A steel industrial sash: a grid of 0.3 x 0.4 lights, a hopper section that opens, a concrete sill
    (FACADE.INDUSTRIAL)."""
    W, H, r = 3.0, 1.8, 0.2
    e = ex('window', 'unitWindow in FACADE.INDUSTRIAL openings', 800, W, H, (0.06, 0.06), (0.06, 0.06), (2.2, 4.0),
           (1.4, 2.4), r, note='the grid stretches with the opening; past Wr use two side by side')
    P = Parts(lod)
    if lod == 'far':
        return None, e
    reveal(P, 0, 0, W, H, r, 'Concrete')
    z = -r + 0.05
    pane(P, 0, 0, W, H, z - 0.01)
    bars(P, 0, 0, W, H, 10, 4, 0.03, z - 0.015, z + 0.015, 'DarkMetal')
    # an open hopper: the middle lights of the second row tilted in
    x0, x1, y0, y1 = W * 0.4, W * 0.6, H * 0.5, H * 0.75
    P.loft([[(x0, y0, z), (x1, y0, z), (x1, y0, z - 0.03), (x0, y0, z - 0.03)],
            [(x0, y1, z - 0.15), (x1, y1, z - 0.15), (x1, y1, z - 0.18), (x0, y1, z - 0.18)]], 'DarkMetal')
    P.box((-0.05, -0.15, -0.02), (W + 0.05, 0.0, 0.05), 'Concrete')
    P.box((-0.05, H, 0), (W + 0.05, H + 0.25, 0.02), 'Concrete')
    return P, e


def punched_modern(lod):
    """A punched window in an aluminium frame: a fixed light and a narrow vent, a transom, a pressed-metal sill
    flashing (FACADE.PUNCHED, OFFICE_MODERN on modern buildings)."""
    W, H, r = 2.0, 2.0, 0.14
    e = ex('window', 'unitWindow in FACADE.PUNCHED / OFFICE_MODERN openings (modern)', 400, W, H, (0.06, 0.06),
           (0.06, 0.45), (1.0, 3.2), (1.2, 2.6), r)
    P = Parts(lod)
    if lod == 'far':
        return None, e
    reveal(P, 0, 0, W, H, r, 'Concrete')
    z = -r + 0.04
    pane(P, 0, 0, W, H, z - 0.01)
    P.frame(0, 0, W, H, 0.06, z - 0.03, z + 0.04, 'Aluminium')
    P.box((W * 0.68 - 0.025, 0.06, z - 0.03), (W * 0.68 + 0.025, H - 0.06, z + 0.04), 'Aluminium')
    P.box((0.06, H - 0.45, z - 0.03), (W - 0.06, H - 0.4, z + 0.04), 'Aluminium')
    P.loft([[(-0.02, -0.04, 0.0), (W + 0.02, -0.04, 0.0), (W + 0.02, -0.04, 0.05), (-0.02, -0.04, 0.05)],
            [(-0.02, 0.0, -0.06), (W + 0.02, 0.0, -0.06), (W + 0.02, -0.02, 0.05), (-0.02, -0.02, 0.05)]], 'Aluminium')
    return P, e


def ribbon(lod):
    """A 3 m module of ribbon window: continuous glass between spandrel bands, mullions every 1.5 m, a head and sill
    extrusion; modules butt end to end (FACADE.RIBBON; the run is the wall less 0.25 each end)."""
    W, H, r = 3.0, 1.9, 0.14
    e = ex('run', 'unitWindow of FACADE.RIBBON (one per floor run)', 600, W, H, (0.03, 0.03), (0.05, 0.05), (2.0, 4.0),
           (1.4, 2.4), r, note='one module per ~3 m of run: n = round(L / 3), stretched to L / n; the reveal ends at a run\'s ends are the engine\'s')
    P = Parts(lod)
    if lod == 'far':
        return None, e
    z = -r + 0.04
    P.face([(0, 0, 0), (W, 0, 0), (W, 0, -r), (0, 0, -r)], 'Concrete', (0, 1, 0))
    P.face([(0, H, 0), (W, H, 0), (W, H, -r), (0, H, -r)], 'Concrete', (0, -1, 0))
    pane(P, 0, 0, W, H, z - 0.01)
    P.box((0, 0, z - 0.03), (W, 0.07, z + 0.05), 'Aluminium')
    P.box((0, H - 0.07, z - 0.03), (W, H, z + 0.05), 'Aluminium')
    for x in (0.0, W / 2):
        P.box((x - (0 if x == 0 else 0.03), 0.07, z - 0.03), (x + 0.03, H - 0.07, z + 0.08), 'Aluminium')
    P.box((W - 0.03, 0.07, z - 0.03), (W, H - 0.07, z + 0.08), 'Aluminium')
    return P, e


def curtain_panel(lod):
    """A unitised curtain-wall panel 1.5 x 3.9: vision glass over a spandrel panel (opaque glass at the slab), mullions
    split at the panel edges with half caps 0.06 out, a transom cap at the slab line. Replaces the CURTAIN shader
    near the car (st.curtain: bayW 1.5, floorH 3.9)."""
    W, H = 1.5, 3.9
    e = ex('panel', 'curtain wall (MODE.CURTAIN wallPieces) and the fins / shades relief boxes, near the car', 400, W, H,
           (0.04, 0.04), (1.2, 0.04), (1.2, 1.8), (3.0, 4.5), 0.0, spandrel=1.2,
           note='origin at the panel\'s bottom-left at the slab line; the glass plane is z = 0 (the engine\'s curtain face)')
    P = Parts(lod)
    if lod == 'far':
        return None, e
    sp = 1.2
    P.face([(0, 0, -0.02), (W, 0, -0.02), (W, sp, -0.02), (0, sp, -0.02)], 'Aluminium', (0, 0, 1))   # spandrel
    pane(P, 0, sp, W, H, 0)
    for x0, x1 in ((0, 0.035), (W - 0.035, W)):                                            # half mullion caps
        P.box((x0, 0, 0), (x1, H, 0.06), 'Aluminium', skip=('x-',) if x0 == 0 else ('x+',))
    P.box((0.035, sp - 0.04, 0), (W - 0.035, sp + 0.04, 0.05), 'Aluminium')                # transom cap
    P.box((0.035, 0, 0), (W - 0.035, 0.035, 0.05), 'Aluminium')
    P.box((0.035, H - 0.035, 0), (W - 0.035, H, 0.05), 'Aluminium')
    return P, e


def bay_projecting(lod):
    """One storey of a three-sided bay window, 3.8 wide and 0.75 out with 45 degree sides: a window in each face
    over a panelled apron, corner posts. Stacks floor on floor; bay-window-cap on top (Buildings.js bayWindow)."""
    W, H, Pj = 3.8, 3.3, 0.75
    e = dict(kind='stack', replaces='bayWindow() faces (one storey)', nearTris=4000, W=W, H=H, out=Pj,
             sy=[1.0, 0.4], Hr=[2.8, 4.0], note='fixed width (bayWindow uses min(3.8, L / 2): scale x uniformly below 3.8)')
    P = Parts(lod)
    pts = [(0, 0), (Pj, Pj), (W - Pj, Pj), (W, 0)]
    if lod == 'far':
        for (x0, z0), (x1, z1) in zip(pts, pts[1:]):
            P.face([(x0, 0, z0), (x1, 0, z1), (x1, H, z1), (x0, H, z0)], 'Timber', (z0 - z1, 0, x1 - x0))
        return P, e
    for (x0, z0), (x1, z1) in zip(pts, pts[1:]):
        L = math.hypot(x1 - x0, z1 - z0)
        u = ((x1 - x0) / L, (z1 - z0) / L)
        n = (-u[1], 0, u[0])                                                                     # out of the wall
        p = lambda s, y, o=0.0: (x0 + u[0] * s + n[0] * o, y, z0 + u[1] * s + n[2] * o)
        m = 0.2 if L > 1.5 else 0.12
        P.face([p(0, 0), p(L, 0), p(L, 0.9), p(0, 0.9)], 'Timber', n)                            # apron
        P.face([p(0, 0.9), p(m, 0.9), p(m, H - 0.4), p(0, H - 0.4)], 'Timber', n)
        P.face([p(L - m, 0.9), p(L, 0.9), p(L, H - 0.4), p(L - m, H - 0.4)], 'Timber', n)
        P.face([p(0, H - 0.4), p(L, H - 0.4), p(L, H), p(0, H)], 'Timber', n)
        P.face([p(m, 0.9, -0.08), p(L - m, 0.9, -0.08), p(L - m, H - 0.4, -0.08), p(m, H - 0.4, -0.08)], 'Glass', n)
        P.face([p(m, 0.9), p(L - m, 0.9), p(L - m, 0.9, -0.08), p(m, 0.9, -0.08)], 'Timber', (0, 1, 0))
        P.face([p(m, H - 0.4), p(L - m, H - 0.4), p(L - m, H - 0.4, -0.08), p(m, H - 0.4, -0.08)], 'Timber', (0, -1, 0))
        P.face([p(m, 0.9), p(m, H - 0.4), p(m, H - 0.4, -0.08), p(m, 0.9, -0.08)], 'Timber', (u[0], 0, u[1]))
        P.face([p(L - m, 0.9), p(L - m, H - 0.4), p(L - m, H - 0.4, -0.08), p(L - m, 0.9, -0.08)], 'Timber', (-u[0], 0, -u[1]))
        P.loft([[p(0, 0.85, 0), p(L, 0.85, 0), p(L, 0.85, 0.06), p(0, 0.85, 0.06)],
                [p(0, 0.92, 0), p(L, 0.92, 0), p(L, 0.92, 0.06), p(0, 0.92, 0.06)]], 'Stone')          # sill band
        if L > 1.5:                                                                              # meeting rail
            P.face([p(m, 2.1, -0.07), p(L - m, 2.1, -0.07), p(L - m, 2.16, -0.07), p(m, 2.16, -0.07)], 'Timber', n)
    for (x, z) in pts[1:3]:
        P.tube((x, 0, z), (x, H, z), 0.07, 'Timber', 6)                                          # corner posts
    return P, e


def bay_cap(lod):
    """The bay window's top: a slab over the three faces with a small cornice and a sloped roof back to the wall.
    Used flipped in y (winding reversed) as the bay's corbelled base."""
    W, Pj = 3.8, 0.75
    e = dict(kind='stack', replaces='bayWindow() caps (soffit, top, cornice)', nearTris=1200, W=W, H=0.5, out=Pj + 0.15)
    P = Parts(lod)
    o = 0.15
    ring = [(-o, 0), (Pj - o * 0.4, Pj + o), (W - Pj + o * 0.4, Pj + o), (W + o, 0)]
    P.ext_y([(x, z) for x, z in ring], 0, 0.3, 'Stone', caps=(True, False))
    P.loft([[(x, 0.3, z) for x, z in ring], [(x * 0.96 + W * 0.02, 0.5, z * 0.2) for x, z in ring]], 'Concrete',
           caps=(False, True))
    return P, e


def victorian(lod):
    """A tall narrow one-over-one sash under a hood moulding on two brackets (FACADE.VICTORIAN)."""
    W, H, r = 0.9, 2.2, 0.12
    e = ex('window', 'unitWindow in FACADE.VICTORIAN openings', 600, W, H, (0.1, 0.1), (0.2, 0.3), (0.7, 1.2), (1.8, 2.6), r)
    P = Parts(lod)
    if lod == 'far':
        return None, e
    reveal(P, 0, 0, W, H, r, 'Timber')
    z = -r + 0.05
    P.frame(0, 0, W, H, FR_W, -r, z, 'Timber')
    sash(P, FR_W, FR_W, W - FR_W, H / 2 + 0.03, z)
    sash(P, FR_W, H / 2 - 0.03, W - FR_W, H - FR_W, z + 0.05)
    P.frame(-0.1, -0.05, W + 0.1, H + 0.05, 0.1, 0, 0.04, 'Timber', bars=(False, False, True, True))   # casing
    P.ext_x([(0, H + 0.05), (0.1, H + 0.05), (0.16, H + 0.2), (0.16, H + 0.32), (0, H + 0.32)], -0.25, W + 0.25, 'Timber')
    for x in (-0.18, W + 0.1):
        P.box((x, H - 0.25, 0), (x + 0.08, H + 0.05, 0.12), 'Timber')
    sill_lintel(P, W, H, sill='Timber', lintel=None)
    return P, e


def sliding_door(lod):
    """A floor-to-ceiling sliding glass door for a balcony: two fixed and two sliding leaves in a slim aluminium
    frame, a threshold (FACADE.MODERN_RES)."""
    W, H, r = 3.0, 2.6, 0.12
    e = ex('window', 'unitWindow in FACADE.MODERN_RES openings', 500, W, H, (0.05, 0.05), (0.05, 0.05), (2.0, 3.4),
           (2.2, 2.9), r)
    P = Parts(lod)
    if lod == 'far':
        return None, e
    reveal(P, 0, 0, W, H, r, 'Concrete')
    z = -r + 0.06
    P.frame(0, 0, W, H, 0.05, z - 0.04, z + 0.04, 'Aluminium')
    for k in range(4):
        x0, x1 = W * k / 4, W * (k + 1) / 4
        zz = z + (0.02 if k in (1, 2) else -0.02)
        P.frame(x0 + 0.02, 0.05, x1 - 0.02, H - 0.05, 0.04, zz - 0.015, zz + 0.015, 'Aluminium')
        pane(P, x0 + 0.06, 0.09, x1 - 0.06, H - 0.09, zz)
    return P, e


# ------------------------------------------------------------------ add-ons (origin as the window they hang on)
def shutters(lod):
    """A pair of louvred shutters folded back against the wall beside an opening W x H (each half of W)."""
    W, H = 1.0, 1.8
    e = dict(kind='window', replaces='new', nearTris=800, W=W, H=H, sx=[0.0, 0.0], sy=[0.0, 0.0], Wr=[0.7, 1.4],
             Hr=[1.3, 2.6], note='stretch moves each leaf with its jamb: x < W/2 is the left leaf')
    P = Parts(lod)
    if lod == 'far':
        return None, e
    for x0, x1 in ((-W / 2 - 0.02, -0.02), (W + 0.02, W + W / 2 + 0.02)):
        P.box((x0, 0, 0.01), (x1, H, 0.04), 'Timber')
        for k in range(1, 3 if lod == 'mid' else 12):
            P.box((x0 + 0.05, H * k / 3 - 0.03, 0.04), (x1 - 0.05, H * k / 3 + 0.03, 0.05), 'Timber')
    return P, e


def window_ac(lod):
    """A window air conditioner sitting on the sill: 0.48 x 0.33, half out of the window, a bracket under it.
    Origin at its bottom-centre on the wall face at the sill line."""
    e = dict(kind='wall', replaces='new (samples/nyc-night/windowkit.js draws its own)', nearTris=500, W=0.48, H=0.33, out=0.3)
    P = Parts(lod)
    if lod == 'far':
        return None, e
    P.box((-0.24, 0.0, -0.26), (0.24, 0.33, 0.30), 'Aluminium')
    for k in range(5):
        P.box((-0.2, 0.05 + k * 0.05, 0.30), (0.2, 0.07 + k * 0.05, 0.31), 'DarkMetal')
    P.tube((-0.2, 0.0, 0.28), (-0.2, -0.25, 0.0), 0.01, 'DarkMetal', 4)
    P.tube((0.2, 0.0, 0.28), (0.2, -0.25, 0.0), 0.01, 'DarkMetal', 4)
    return P, e


def flower_box(lod):
    """A flower box on the sill: 0.2 x 0.2, as wide as the opening, soil and a mound of planting (Timber / Concrete
    later on the sheet). Origin at the opening's bottom-left at the sill line."""
    W = 1.0
    e = dict(kind='window', replaces='new', nearTris=600, W=W, H=0.35, sx=[0.05, 0.05], Wr=[0.6, 2.5])
    P = Parts(lod)
    if lod == 'far':
        return None, e
    P.box((0, 0.0, 0.05), (W, 0.2, 0.27), 'Timber')
    P.loft([[(0.05, 0.2, 0.08), (W - 0.05, 0.2, 0.08), (W - 0.05, 0.2, 0.24), (0.05, 0.2, 0.24)],
            [(0.15, 0.36, 0.13), (W - 0.15, 0.36, 0.13), (W - 0.15, 0.36, 0.19), (0.15, 0.36, 0.19)]], 'Canvas')
    return P, e


def juliet_rail(lod):
    """A Juliet rail across an opening: 1.07 tall, flat bars, fixed to the jambs. Origin at the opening's bottom-left."""
    W = 1.0
    e = dict(kind='window', replaces='new', nearTris=400, W=W, H=D.GUARD, sx=[0.05, 0.05], Wr=[0.7, 3.2])
    P = Parts(lod)
    if lod == 'far':
        return None, e
    rail(P, [(0.02, 0, 0.06), (W - 0.02, 0, 0.06)], D.GUARD, 'DarkMetal', post_every=W, balusters=0.12)
    return P, e


# ------------------------------------------------------------------ balconies and the fire escape
def _slab(P, W, Dp, t, mat='Concrete'):
    P.box((0, -t, 0), (W, 0, Dp), mat, skip=('z-',))
    return P


def balcony_rail(lod):
    """A cantilevered slab balcony 1.25 deep with a metal rail of balusters (balconies(): slab + GRATE quads)."""
    W, Dp, t = 2.8, 1.25, 0.18
    e = dict(kind='stack', replaces='balconies() slab and grate rail (one bay)', nearTris=2500, W=W, H=D.GUARD, out=Dp,
             sx=[0.1, 0.1], Wr=[1.6, 6.0], note='origin at the floor line: the slab top is y = 0, at the bay less 0.2 each side')
    P = Parts(lod)
    _slab(P, W, Dp, t)
    if lod == 'far':
        P.face([(0, 0, Dp), (W, 0, Dp), (W, D.GUARD, Dp), (0, D.GUARD, Dp)], 'DarkMetal', (0, 0, 1))
        return P, e
    rail(P, [(0.05, 0, 0.02), (0.05, 0, Dp - 0.05), (W - 0.05, 0, Dp - 0.05), (W - 0.05, 0, 0.02)], D.GUARD, 'DarkMetal',
         post_every=1.4, balusters=0.12)
    return P, e


def balcony_glass(lod):
    """A slab balcony with a frameless glass guard on a base shoe and a steel top rail."""
    W, Dp, t = 2.8, 1.5, 0.2
    e = dict(kind='stack', replaces="relief() 'balcony' slab and rail boxes (one bay)", nearTris=1500, W=W, H=D.GUARD, out=Dp,
             sx=[0.1, 0.1], Wr=[1.6, 8.0])
    P = Parts(lod)
    _slab(P, W, Dp, t)
    if lod == 'far':
        P.face([(0, 0, Dp), (W, 0, Dp), (W, D.GUARD, Dp), (0, D.GUARD, Dp)], 'Glass', (0, 0, 1))
        return P, e
    rail(P, [(0.03, 0, 0.02), (0.03, 0, Dp - 0.03), (W - 0.03, 0, Dp - 0.03), (W - 0.03, 0, 0.02)], D.GUARD, 'Aluminium',
         post_every=3.0, panel='Glass')
    P.box((0, 0, Dp - 0.08), (W, 0.1, Dp), 'Aluminium')                                       # base shoe
    return P, e


def balcony_deco(lod):
    """A deco balcony: rounded ends (radius = its depth), a solid parapet with three speed lines."""
    W, Dp, t = 3.0, 1.0, 0.16
    e = dict(kind='stack', replaces='new (Miami deco flats)', nearTris=2000, W=W, H=1.0, out=Dp, sx=[Dp, Dp], Wr=[2.2, 6.0])
    P = Parts(lod)
    n = 3 if lod == 'far' else 8
    ring = [(0, 0)] + [(Dp + Dp * math.cos(math.radians(a)), Dp * math.sin(math.radians(a))) for a in [180 - 90 * i / n for i in range(n + 1)]]
    ring += [(W - Dp + Dp * math.cos(math.radians(a)), Dp * math.sin(math.radians(a))) for a in [90 - 90 * i / n for i in range(n + 1)]]
    ring += [(W, 0)]
    ring = ring[1:-1]                                               # the outer edge from the wall round to the wall
    out, cx = ring, W / 2
    inner = [(x + (0.12 if x < cx else -0.12) * (1 if z < Dp * 0.5 else 0.7), z - 0.12 * (z > 0.05)) for x, z in ring]
    # slab
    P.face([(x, 0, z) for x, z in out], 'Concrete', (0, 1, 0))
    P.face([(x, -t, z) for x, z in out], 'Concrete', (0, -1, 0))
    for (x0, z0), (x1, z1) in zip(out, out[1:]):
        P.face([(x0, -t, z0), (x1, -t, z1), (x1, 1.0, z1), (x0, 1.0, z0)], 'Concrete', ((x0 + x1) / 2 - cx, 0, (z0 + z1) / 2 + 0.01))
    if lod == 'far':
        P.face([(x, 1.0, z) for x, z in out], 'Concrete', (0, 1, 0))
        return P, e
    for (x0, z0), (x1, z1) in zip(inner, inner[1:]):
        P.face([(x0, 0, z0), (x1, 0, z1), (x1, 1.0, z1), (x0, 1.0, z0)], 'Concrete', (cx - (x0 + x1) / 2, 0, -(z0 + z1) / 2))
    for (a, b), (c, d) in zip(zip(out, out[1:]), zip(inner, inner[1:])):
        P.face([(a[0], 1.0, a[1]), (b[0], 1.0, b[1]), (d[0], 1.0, d[1]), (c[0], 1.0, c[1])], 'Concrete', (0, 1, 0))
    for y in (0.35, 0.5, 0.65):                                     # speed lines
        for (x0, z0), (x1, z1) in zip(out, out[1:]):
            nx, nz = (x0 + x1) / 2 - cx, (z0 + z1) / 2 + 0.01
            L = math.hypot(nx, nz)
            o = (0.03 * nx / L, 0.03 * nz / L)
            P.face([(x0 + o[0], y, z0 + o[1]), (x1 + o[0], y, z1 + o[1]), (x1 + o[0], y + 0.04, z1 + o[1]), (x0 + o[0], y + 0.04, z0 + o[1])],
                   'Concrete', (nx, 0, nz))
    return P, e


def fe_platform(lod):
    """A fire-escape platform: a 6.1 x 1.1 slatted deck on two angle brackets, a 0.95 rail on three sides of
    balusters (fireEscape(): slab + GRATE quads, one floor)."""
    W, Dp = 6.1, D.FE_DEPTH
    e = dict(kind='stack', replaces='fireEscape() landing and railings (one floor)', nearTris=3000, W=W, H=D.FE_RAIL, out=Dp,
             sx=[0.3, 0.3], Wr=[2.4, 7.0], note='two bays less 0.15 each end; slab top y = 0 a few cm over the floor line')
    P = Parts(lod)
    if lod == 'far':
        P.box((0, -0.06, 0), (W, 0, Dp), 'DarkMetal', skip=('z-',))
        P.face([(0, 0, Dp), (W, 0, Dp), (W, D.FE_RAIL, Dp), (0, D.FE_RAIL, Dp)], 'DarkMetal', (0, 0, 1))
        return P, e
    P.box((0, -0.08, 0), (W, 0, 0.06), 'DarkMetal')                                         # wall angle
    P.box((0, -0.1, Dp - 0.06), (W, 0, Dp), 'DarkMetal')                                    # outer channel
    for x0 in (0, W - 0.05):
        P.box((x0, -0.1, 0), (x0 + 0.05, 0, Dp), 'DarkMetal')
    n = int(W / 0.3)                                                                         # deck slats (near: 0.1 apart)
    for k in range(n):
        x = 0.05 + k * (W - 0.1) / n
        P.box((x, -0.03, 0.06), (x + 0.05, 0, Dp - 0.06), 'DarkMetal', skip=('z-', 'z+'))
    for x in (0.6, W - 0.6):                                                                 # brackets
        P.tube((x, -0.1, Dp - 0.1), (x, -0.9, 0.02), 0.025, 'DarkMetal', 4)
    rail(P, [(0.03, 0, 0.03), (0.03, 0, Dp - 0.03), (W - 0.03, 0, Dp - 0.03), (W - 0.03, 0, 0.03)], D.FE_RAIL,
         'DarkMetal', post_every=1.5, r=0.015, top=0.02, balusters=0.3, n=4)
    return P, e


def fe_stair(lod):
    """A fire-escape stair flight from one platform up to the next: 0.62 wide stringers, open treads every 0.2 rise,
    a handrail. Origin at the flight's foot on the wall face at the platform top; it climbs to the right."""
    rise, run, w = 3.6, 3.0, D.FE_STAIR
    z0, z1 = D.FE_DEPTH - w - 0.05, D.FE_DEPTH - 0.05
    e = dict(kind='stack', replaces='fireEscape() stair quad (one floor)', nearTris=2500, W=run, H=rise, out=D.FE_DEPTH,
             sy=[0.0, 0.0], Hr=[3.0, 4.5], note='scale y to the floor height (whole flight); mirror x for alternate floors')
    P = Parts(lod)
    if lod == 'far':
        P.plate([(0, 0, z0), (run, rise, z0), (run, rise, z1), (0, 0, z1)], 'DarkMetal', (-1, 1, 0))
        return P, e
    for z in (z0, z1):
        P.loft([[(0, -0.15, z - 0.01), (0, 0, z - 0.01), (0, 0, z + 0.01), (0, -0.15, z + 0.01)],
                [(run, rise - 0.15, z - 0.01), (run, rise, z - 0.01), (run, rise, z + 0.01), (run, rise - 0.15, z + 0.01)]], 'DarkMetal')
        P.sweep([(0, 0.85, z), (run, rise + 0.85, z)], 0.02, 'DarkMetal', 4)
        for s in (0.1, 0.5, 0.9):
            P.tube((run * s, rise * s, z), (run * s, rise * s + 0.85, z), 0.012, 'DarkMetal', 4)
    n = round(rise / 0.2)
    for k in range(1, n):
        x, y = run * k / n, rise * k / n
        P.box((x - 0.12, y - 0.03, z0), (x + 0.06, y, z1), 'DarkMetal', skip=('z-', 'z+'))
    return P, e


def fe_ladder(lod):
    """A fixed steel ladder 0.45 wide, rungs every 0.3, standing 0.18 off the wall: the top platform to the roof."""
    H = 3.6
    e = dict(kind='wall', replaces='new', nearTris=600, W=0.45, H=H, out=0.2, sy=[0.0, 0.0], Hr=[2.0, 6.0],
             note='origin at the bottom-left rail foot on the wall face; stretch y, the rungs space out')
    P = Parts(lod)
    if lod == 'far':
        return None, e
    for x in (0, 0.45):
        P.box((x - 0.03, 0, 0.17), (x + 0.03, H + 1.0, 0.2), 'DarkMetal')
        for y in (0.4, H - 0.2):
            P.box((x - 0.02, y, 0), (x + 0.02, y + 0.05, 0.17), 'DarkMetal')
    for k in range(1, int(H / 0.3) + 1):
        P.tube((0.03, k * 0.3, 0.185), (0.42, k * 0.3, 0.185), 0.012, 'DarkMetal', 4)
    return P, e


def fe_drop_ladder(lod):
    """The counterweighted drop ladder under the lowest platform: 3.2 long, 0.45 wide, raised, in its guides, with
    the counterweight arm. Origin at the platform's outer edge top at the ladder's left rail."""
    L = 3.2
    e = dict(kind='wall', replaces='fireEscape() drop ladder quad', nearTris=800, W=0.45, H=L, out=0.0,
             note='hangs from y = 0 down to -L; its foot stays >= 2.4 m over the sidewalk (fireEscape())')
    P = Parts(lod)
    if lod == 'far':
        P.plate([(0, -L, -0.08), (0.45, -L, -0.08), (0.45, 0, -0.08), (0, 0, -0.08)], 'DarkMetal', (0, 0, 1))
        return P, e
    for x in (0, 0.45):
        P.box((x - 0.025, -L, -0.1), (x + 0.025, 0.9, -0.06), 'DarkMetal')
    for k in range(1, int(L / 0.3) + 1):
        P.tube((0.02, -L + k * 0.3, -0.08), (0.43, -L + k * 0.3, -0.08), 0.011, 'DarkMetal', 4)
    P.tube((-0.05, 0.9, -0.08), (-0.6, 1.0, -0.08), 0.02, 'DarkMetal', 4)                     # counterweight arm
    P.box((-0.7, 0.85, -0.13), (-0.5, 1.1, -0.03), 'DarkMetal')
    return P, e


PIECES = [
    ('win-double-hung', double_hung, (300, 0)),
    ('win-arched', arched, (500, 0)),
    ('win-industrial', industrial, (500, 0)),
    ('win-punched-modern', punched_modern, (250, 0)),
    ('win-ribbon', ribbon, (250, 0)),
    ('curtain-panel', curtain_panel, (150, 0)),
    ('bay-window', bay_projecting, (500, 12)),
    ('bay-window-cap', bay_cap, (100, 100)),
    ('win-victorian', victorian, (400, 0)),
    ('win-sliding-door', sliding_door, (400, 0)),
    ('shutters', shutters, (100, 0)),
    ('window-ac', window_ac, (150, 0)),
    ('flower-box', flower_box, (50, 0)),
    ('juliet-rail', juliet_rail, (400, 0)),
    ('balcony-rail', balcony_rail, (1000, 16)),
    ('balcony-glass', balcony_glass, (500, 16)),
    ('balcony-deco', balcony_deco, (700, 120)),
    ('fe-platform', fe_platform, (1500, 16)),
    ('fe-stair', fe_stair, (700, 4)),
    ('fe-ladder', fe_ladder, (300, 0)),
    ('fe-drop-ladder', fe_drop_ladder, (300, 4)),
]
