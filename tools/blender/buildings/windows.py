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
from frontage import bolts
import dims as D

FR_W = 0.06


def ex(kind, replaces, near, W, H, sx, sy, Wr, Hr, reveal_d=0.14, **kw):
    e = dict(kind=kind, replaces=replaces, nearTris=near, W=W, H=H, sx=list(sx), sy=list(sy), Wr=list(Wr), Hr=list(Hr),
             reveal=reveal_d)
    e.update(kw)
    return e


def sill_lintel(P, W, H, sill='Stone', lintel='Stone', lh=0.2, lug=D.SILL_LUG, hood=False):
    """A stone sill (slopes out, lugs past the jambs) and a flat lintel over the head (the unitWindow's numbers).
    Near: the sill's weathered top, rounded nose and the throat under it that drips the rain clear of the wall; the
    lintel's moulded cap with its drip."""
    o, sh = D.SILL_OUT, D.SILL_H
    if P.near:
        P.ext_x([(-0.02, -sh), (o - 0.045, -sh), (o - 0.045, -sh + 0.012), (o - 0.03, -sh + 0.012), (o - 0.03, -sh),
                 (o - 0.006, -sh), (o, -sh + 0.008), (o, -0.034), (o - 0.012, -0.024), (0.0, -0.004), (-0.02, 0.0)],
                -lug, W + lug, sill)
    else:
        P.loft([[(-lug, -sh, -0.02), (W + lug, -sh, -0.02), (W + lug, -sh, o), (-lug, -sh, o)],
                [(-lug, 0.0, -0.02), (W + lug, 0.0, -0.02), (W + lug, -0.025, o), (-lug, -0.025, o)]], sill)
    if lintel:
        t = 0.055 if not hood else 0.12
        if P.near and not hood:
            c = H + lh - 0.045
            P.box((-0.06, H, 0), (W + 0.06, c, t), lintel, skip=('z-',))
            P.ext_x([(0, c), (t + 0.008, c), (t + 0.008, c + 0.012), (t + 0.03, c + 0.03), (t + 0.03, H + lh),
                     (0, H + lh)], -0.085, W + 0.085, lintel)                                          # cap and drip
        else:
            P.box((-0.06, H, 0), (W + 0.06, H + lh, t), lintel)
        if hood:
            P.box((-0.12, H + lh, 0), (W + 0.12, H + lh + 0.06, 0.18), lintel)
    return P


def putty(P, x0, y0, x1, y1, zg, zf, mat, d=0.012):
    """The bevel round a light (near): from the sash's face at the light's edge (zf) in to the glass (zg), facing in."""
    o = ((x0, y0), (x1, y0), (x1, y1), (x0, y1))
    i = ((x0 + d, y0 + d), (x1 - d, y0 + d), (x1 - d, y1 - d), (x0 + d, y1 - d))
    cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
    for k in range(4):
        a, b, c, e = o[k], o[(k + 1) % 4], i[(k + 1) % 4], i[k]
        P.face([(*a, zf), (*b, zf), (*c, zg), (*e, zg)], mat, (cx - (a[0] + b[0]) / 2, cy - (a[1] + b[1]) / 2, 0.02))
    return P


def sash(P, x0, y0, x1, y1, z, w=0.055, mat='Timber', nx=1, ny=1, b=None, horns=False):
    """A sash: a frame of w round the glass, glazing bars for nx x ny lights. Near: a deeper bottom rail (b), glazing
    bars 2.2 cm, the putty bevel round each light, and horns (the stiles run on under the bottom rail: an upper
    sash); mid keeps its bars 5.5 cm and one light."""
    if not P.near:
        bars(P, x0, y0, x1, y1, 1, 1, w, z - 0.025, z + 0.025, mat)
        return pane(P, x0 + w, y0 + w, x1 - w, y1 - w, z - 0.01)
    b, z0, z1, s = b or w, z - 0.025, z + 0.025, ('z-',)
    P.box((x0, y0, z0), (x1, y0 + b, z1), mat, s)
    P.box((x0, y1 - w, z0), (x1, y1, z1), mat, s)
    P.box((x0, y0 + b, z0), (x0 + w, y1 - w, z1), mat, s)
    P.box((x1 - w, y0 + b, z0), (x1, y1 - w, z1), mat, s)
    gx0, gy0, gx1, gy1, g = x0 + w, y0 + b, x1 - w, y1 - w, 0.011
    xs = [gx0 + (gx1 - gx0) * i / nx for i in range(nx + 1)]
    ys = [gy0 + (gy1 - gy0) * j / ny for j in range(ny + 1)]
    for x in xs[1:-1]:
        P.box((x - g, gy0, z - 0.015), (x + g, gy1, z + 0.015), mat, s)
    for y in ys[1:-1]:
        P.box((gx0, y - g, z - 0.015), (gx1, y + g, z + 0.015), mat, s)
    pane(P, gx0, gy0, gx1, gy1, z - 0.01)
    for i in range(nx):
        for j in range(ny):
            putty(P, xs[i] + g * (i > 0), ys[j] + g * (j > 0), xs[i + 1] - g * (i < nx - 1), ys[j + 1] - g * (j < ny - 1),
                  z - 0.01, z + 0.012, mat)
    if horns:
        for a, k in ((x0, 1), (x1, -1)):
            P.ext_z([(a, y0), (a + k * w, y0), (a + k * w, y0 - 0.03), (a + k * w * 0.45, y0 - 0.075), (a, y0 - 0.075)],
                    z0, z1, mat, caps=(False, True))
    return P


def hung(P, W, H, r, mat='Timber', nx=1, ny=1, brickmould=True):
    """A double-hung pair in its box frame in an opening W x H at reveal r: the upper sash outside the lower, the
    meeting rails at half. Near: the frame as deep as both sashes on a sloped sub-sill, a deeper bottom rail on the
    lower sash, horns on the upper, nx x ny lights a sash, and the brickmould round the front."""
    z, m = -r + 0.06, H / 2
    if not P.near:
        P.frame(0, 0, W, H, FR_W, -r, z, mat)
        sash(P, FR_W, FR_W, W - FR_W, m + 0.03, z, mat=mat)
        return sash(P, FR_W, m - 0.03, W - FR_W, H - FR_W, z + 0.05, mat=mat)
    f, s = z + 0.085, ('z-',)
    P.box((0, 0.03, -r), (FR_W, H - FR_W, f), mat, s)                                         # jambs, head
    P.box((W - FR_W, 0.03, -r), (W, H - FR_W, f), mat, s)
    P.box((0, H - FR_W, -r), (W, H, f), mat, s)
    P.ext_x([(-r, 0.0), (f + 0.015, 0.0), (f + 0.015, 0.03), (z + 0.03, FR_W), (-r, FR_W)], 0, W, mat)   # sub-sill
    if brickmould:
        P.frame(0, 0.03, W, H, 0.045, f, f + 0.02, mat, (False, True, True, True), s)
    sash(P, FR_W, FR_W, W - FR_W, m + 0.03, z, mat=mat, nx=nx, ny=ny, b=0.09)
    return sash(P, FR_W, m - 0.03, W - FR_W, H - FR_W, z + 0.05, mat=mat, nx=nx, ny=ny, horns=True)


# ------------------------------------------------------------------ window units
def double_hung(lod):
    """A one-over-one double-hung window in a timber frame: the upper sash proud of the lower, a meeting rail at half,
    a stone sill and lintel (FACADE.PAIR and SMALL; most flats and older offices)."""
    W, H, r = 1.0, 1.8, 0.16
    e = ex('window', 'unitWindow in FACADE.PAIR / SMALL / PUNCHED (pre-war) openings', 800, W, H, (0.12, 0.12),
           (0.2, 0.25), (0.7, 1.4), (1.3, 2.6), r)
    P = Parts(lod)
    if lod == 'far':
        return None, e
    reveal(P, 0, 0, W, H, r, 'Stone')
    hung(P, W, H, r)
    sill_lintel(P, W, H)
    return P, e


def arched_glazing(P, W, H, r, n, jamb='BrickTrim'):
    """A round-arched opening W x H (radius W / 2) at reveal r: its jambs, sill and the soffit round the arch in n steps
    (of `jamb`), a pair of casements under a fanlight. Returns the arch's points, left to right."""
    R = W / 2
    yc = H - R
    pts = arc(R, yc, R, 180, 0, n)                                  # the arched head, left to right
    # reveal: jambs, sill, and the soffit round the arch
    P.face([(0, 0, 0), (0, yc, 0), (0, yc, -r), (0, 0, -r)], jamb, (1, 0, 0))
    P.face([(W, 0, 0), (W, yc, 0), (W, yc, -r), (W, 0, -r)], jamb, (-1, 0, 0))
    P.face([(0, 0, 0), (W, 0, 0), (W, 0, -r), (0, 0, -r)], 'Stone', (0, 1, 0))
    for (x0, y0), (x1, y1) in zip(pts, pts[1:]):
        P.face([(x0, y0, 0), (x1, y1, 0), (x1, y1, -r), (x0, y0, -r)], jamb, (R - (x0 + x1) / 2, yc - (y0 + y1) / 2, 0))
    z = -r + 0.06
    P.face([(R, yc, z - 0.02)] + [(x, y, z - 0.02) for x, y in pts], 'Glass', (0, 0, 1))
    fan = (45, 90, 135)
    if P.near:
        # frame: jambs on a sub-sill, the springing transom, the arched head as a band; a pair of casements, two
        # lights each; the fanlight's radial bars from a half-round hub
        f, s = z + 0.06, ('z-',)
        P.box((0, 0.03, -r), (FR_W, yc, f), 'Timber', s)
        P.box((W - FR_W, 0.03, -r), (W, yc, f), 'Timber', s)
        P.ext_x([(-r, 0.0), (f + 0.015, 0.0), (f + 0.015, 0.03), (z + 0.03, FR_W), (-r, FR_W)], 0, W, 'Timber')
        P.box((0, yc - 0.035, z - 0.03), (W, yc + 0.035, f), 'Timber', s)
        sash(P, FR_W, FR_W, R, yc - 0.035, z, ny=2, b=0.09)
        sash(P, R, FR_W, W - FR_W, yc - 0.035, z, ny=2, b=0.09)
        for rr, ri, za, zb in ((R, R - FR_W, z - 0.03, f), (0.15, 0.11, z - 0.02, z + 0.025)):
            ring = list(zip(arc(R, yc, rr, 180, 0, n), arc(R, yc, ri, 180, 0, n)))
            for (o0, i0), (o1, i1) in zip(ring, ring[1:]):
                P.face([(*o0, zb), (*o1, zb), (*i1, zb), (*i0, zb)], 'Timber', (0, 0, 1))
                P.face([(*i0, za), (*i1, za), (*i1, zb), (*i0, zb)], 'Timber', (R - i0[0], yc - i0[1], 0))
                if rr < R:
                    P.face([(*o0, za), (*o1, za), (*o1, zb), (*o0, zb)], 'Timber', (o0[0] - R, o0[1] - yc, 0))
        fan, r0 = (30, 60, 90, 120, 150), 0.15
    else:
        pane(P, 0, 0, W, yc, z - 0.02)
        P.frame(0, 0, W, yc, FR_W, z - 0.03, z + 0.03, 'Timber', bars=(True, False, True, True))
        P.box((0, yc - 0.03, z - 0.03), (W, yc + 0.03, z + 0.03), 'Timber')                     # springing transom
        P.box((R - 0.03, FR_W, z - 0.03), (R + 0.03, yc, z + 0.03), 'Timber')                   # casement meeting
        r0 = 0.0
    for a in fan:                                                                                 # fanlight bars
        c, sn, g = math.cos(math.radians(a)), math.sin(math.radians(a)), 0.012 if P.near else 0.02
        r1 = R - (FR_W if P.near else 0.0)
        P.loft([[(R + r0 * c - g * sn, yc + r0 * sn + g * c, z - g), (R + r0 * c + g * sn, yc + r0 * sn - g * c, z - g),
                 (R + r0 * c + g * sn, yc + r0 * sn - g * c, z + g), (R + r0 * c - g * sn, yc + r0 * sn + g * c, z + g)],
                [(R + r1 * c - g * sn, yc + r1 * sn + g * c, z - g), (R + r1 * c + g * sn, yc + r1 * sn - g * c, z - g),
                 (R + r1 * c + g * sn, yc + r1 * sn - g * c, z + g), (R + r1 * c - g * sn, yc + r1 * sn + g * c, z + g)]],
               'Timber', caps=(not P.near, not P.near))
    return pts


def arched(lod):
    """A round-arched window with a keystone: brick voussoir ring proud of the wall, a fanlight over a pair of
    casements, stone sill (FACADE.CLASSIC on pre-war masonry)."""
    W, H, r = 1.2, 2.4, 0.22
    R = W / 2
    e = ex('window', 'unitWindow in FACADE.CLASSIC openings (pre-war)', 900, W, H, (0.15, 0.15), (0.2, R + 0.25),
           (1.0, 1.5), (1.8, 3.2), r, note='the arch keeps its rise W / 2 in y; x stretches it to an ellipse within Wr')
    P = Parts(lod)
    if lod == 'far':
        return None, e
    n = 15 if P.near else 8                                         # near: odd, so a voussoir sits under the keystone
    yc = H - R
    pts = arched_glazing(P, W, H, r, n)
    # voussoir ring 0.22 wide, 0.04 proud, and the keystone. Near: each voussoir its own stone with a bevelled face
    # and a joint round it; stone imposts under the springing
    outer = arc(R, yc, R + 0.22, 180, 0, n)
    for k, ((a0, a1), (b0, b1)) in enumerate(zip(zip(pts, pts[1:]), zip(outer, outer[1:]))):
        if not P.near:
            P.loft([[(a0[0], a0[1], 0), (b0[0], b0[1], 0), (b1[0], b1[1], 0), (a1[0], a1[1], 0)],
                    [(a0[0], a0[1], 0.04), (b0[0], b0[1], 0.04), (b1[0], b1[1], 0.04), (a1[0], a1[1], 0.04)]], 'BrickTrim',
                   caps=(False, True))
            continue
        if k == n // 2:
            continue                                                                              # under the keystone
        q = (a0, b0, b1, a1)
        cx, cy = sum(p[0] for p in q) / 4, sum(p[1] for p in q) / 4
        ins = lambda p, d, zz: (p[0] + (cx - p[0]) * d / math.hypot(cx - p[0], cy - p[1]),
                                p[1] + (cy - p[1]) * d / math.hypot(cx - p[0], cy - p[1]), zz)
        P.loft([[ins(p, 0.004, 0) for p in q], [ins(p, 0.004, 0.03) for p in q], [ins(p, 0.014, 0.04) for p in q]],
               'BrickTrim', caps=(False, True))
    key = [(R - 0.1, H - 0.02), (R + 0.1, H - 0.02), (R + 0.15, H + 0.3), (R - 0.15, H + 0.3)]
    if P.near:
        kc = (R, H + 0.14)
        kin = lambda d, zz: [(x + (kc[0] - x) * d * 4, y + (kc[1] - y) * d * 4, zz) for x, y in key]
        P.loft([kin(0, 0), kin(0, 0.065), kin(0.012, 0.08)], 'Stone', caps=(False, True))
        for x0 in (-0.25, W + 0.01):
            P.box((x0, yc - 0.13, 0), (x0 + 0.24, yc, 0.05), 'Stone', skip=('z-',))              # imposts
    else:
        P.ext_z(key, 0, 0.08, 'Stone')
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
    bars(P, 0, 0, W, H, 10, 4, 0.022 if P.near else 0.03, z - 0.015, z + 0.015, 'DarkMetal', rim=not P.near)
    if P.near:                                                       # a heavier steel frame round the grid, its sill drip
        P.frame(0, 0, W, H, 0.045, z - 0.03, z + 0.03, 'DarkMetal', skip=('z-',))
        P.ext_x([(z + 0.03, 0.0), (z + 0.07, -0.01), (z + 0.07, 0.005), (z + 0.03, 0.03)], 0, W, 'DarkMetal')
    # an open hopper: the middle lights of the second row tilted in
    x0, x1, y0, y1 = W * 0.4, W * 0.6, H * 0.5, H * 0.75
    P.loft([[(x0, y0, z), (x1, y0, z), (x1, y0, z - 0.03), (x0, y0, z - 0.03)],
            [(x0, y1, z - 0.15), (x1, y1, z - 0.15), (x1, y1, z - 0.18), (x0, y1, z - 0.18)]], 'DarkMetal')
    P.box((-0.05, -0.15, -0.02), (W + 0.05, 0.0, 0.05), 'Concrete')
    P.box((-0.05, H, 0), (W + 0.05, H + 0.25, 0.02), 'Concrete')
    return P, e


def industrial_door(lod):
    """A loft door: a pair of glazed steel doors under a fixed transom, the steel grid of the industrial sash (lights
    about 0.3 x 0.4) over a solid panel, a steel threshold and a concrete lintel. For FACADE.INDUSTRIAL openings that
    reach the floor (an upper floor's loft doors, a Juliet rail on them) and a converted loft's entrance."""
    W, H, r = 1.8, 2.7, 0.2
    e = ex('window', 'new: unitWindow in FACADE.INDUSTRIAL openings that reach the floor (loft doors)', 1000, W, H,
           (0.06, 0.06), (0.5, 0.75), (1.2, 2.8), (2.2, 3.4), r,
           note='door pair; the panel (y < 0.5) and transom (top 0.75) keep their size, the lights between stretch')
    P = Parts(lod)
    if lod == 'far':
        return None, e
    M, z, f = 'DarkMetal', -r + 0.05, 0.05
    reveal(P, 0, 0, W, H, r, 'Concrete')
    T = H - 0.7                                                       # the transom bar's foot
    P.frame(0, 0, W, H, f, z - 0.03, z + 0.03, M, bars=(False, True, True, True), skip=('z-',))
    P.box((f, T, z - 0.03), (W - f, T + 0.06, z + 0.03), M, skip=('z-',))                    # transom bar
    pane(P, f, T + 0.06, W - f, H - f, z - 0.01)
    bars(P, f, T + 0.06, W - f, H - f, max(2, round((W - 2 * f) / 0.3)), 1, 0.022 if P.near else 0.03, z - 0.015,
         z + 0.015, M, rim=False)
    for x0, x1 in ((f, W / 2), (W / 2, W - f)):                      # the two leaves
        P.frame(x0, 0.02, x1, T, 0.045, z - 0.02, z + 0.02, M, skip=('z-',))
        P.box((x0 + 0.045, 0.065, z - 0.012), (x1 - 0.045, 0.5, z + 0.012), M, skip=('z-',))   # the panel
        P.box((x0 + 0.045, 0.5, z - 0.02), (x1 - 0.045, 0.54, z + 0.02), M, skip=('z-',))        # lock rail
        g0, g1 = 0.54, T - 0.045
        pane(P, x0 + 0.045, g0, x1 - 0.045, g1, z - 0.01)
        nx, ny = max(1, round((x1 - x0) / 0.32)), max(2, round((g1 - g0) / 0.4))
        bars(P, x0 + 0.045, g0, x1 - 0.045, g1, nx, ny, 0.022 if P.near else 0.03, z - 0.015, z + 0.015, M, rim=False)
        if P.near:
            P.frame(x0 + 0.09, 0.11, x1 - 0.09, 0.455, 0.018, z + 0.012, z + 0.02, M)      # the panel's raised edge
            hx = x0 + 0.03 if x0 < W / 2 - 0.1 else x1 - 0.03
            for y in (0.3, T - 0.3):                                 # hinge knuckles on the jamb sides
                P.tube((hx, y, z + 0.03), (hx, y + 0.1, z + 0.03), 0.012, M, 6)
            px = x1 - 0.1 if x0 < W / 2 - 0.1 else x0 + 0.1          # pull handles at the meeting stiles
            P.tube((px, 0.95, z + 0.075), (px, 1.35, z + 0.075), 0.014, M, 6)
            for y in (1.0, 1.3):
                P.tube((px, y, z + 0.02), (px, y, z + 0.075), 0.01, M, 6)
    if P.near:
        P.box((0, -0.01, z - 0.04), (W, 0.02, 0.0), M, bev=0.004)                          # steel threshold
        P.box((-0.05, H, 0), (W + 0.05, H + 0.25, 0.02), 'Concrete', skip=('z-',))
        P.box((-0.07, H + 0.215, 0.02), (W + 0.07, H + 0.25, 0.045), 'Concrete')           # lintel's drip
    else:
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
    P.face([(0, 0, -0.02), (W, 0, -0.02), (W, sp, -0.02), (0, sp, -0.02)], 'DarkMetal', (0, 0, 1))    # spandrel (shadow box)
    pane(P, 0, sp, W, H, 0)
    if P.near:
        # mullion caps with a stepped face, the vision glass's black gaskets, the spandrel's shadow-box frame
        for x0, q in ((0, 1), (W, -1)):
            P.ext_y([(x0, 0), (x0 + q * 0.035, 0), (x0 + q * 0.035, 0.012), (x0 + q * 0.028, 0.02), (x0 + q * 0.028, 0.052),
                     (x0 + q * 0.02, 0.06), (x0, 0.06)], 0, H, 'Aluminium', caps=(False, False))
        P.frame(0.035, sp + 0.04, W - 0.035, H - 0.035, 0.008, 0, 0.004, 'DarkMetal')
        P.frame(0.035, 0.035, W - 0.035, sp - 0.04, 0.03, -0.02, 0.0, 'Aluminium', skip=('z-',))
    else:
        for x0, x1 in ((0, 0.035), (W - 0.035, W)):                                        # half mullion caps
            P.box((x0, 0, 0), (x1, H, 0.06), 'Aluminium', skip=('x-',) if x0 == 0 else ('x+',))
    P.box((0.035, sp - 0.04, 0), (W - 0.035, sp + 0.04, 0.05), 'Aluminium')                # transom cap
    P.box((0.035, 0, 0), (W - 0.035, 0.035, 0.05), 'Aluminium')
    P.box((0.035, H - 0.035, 0), (W - 0.035, H, 0.05), 'Aluminium')
    return P, e


def bay_faces(P, pts, face):
    """Build each side of a projecting bay flat, with face(P, length, index), and turn it onto the plan points pts (x, z)."""
    for i, ((x0, z0), (x1, z1)) in enumerate(zip(pts, pts[1:])):
        L = math.hypot(x1 - x0, z1 - z0)
        first = len(P.verts)
        face(P, L, i)
        P.turn(first, x0, z0, (x1 - x0) / L, (z1 - z0) / L)
    return P


def bay_projecting(lod):
    """One storey of a three-sided bay window, 3.8 wide and 0.75 out with 45 degree sides: double-hung sashes in each
    face (a pair in front) over a panelled apron, an entablature on dentils, turned corner posts. Stacks floor on floor;
    bay-window-cap on top (Buildings.js bayWindow). Far: the three faces with their glass."""
    W, H, Pj = 3.8, 3.3, 0.75
    e = dict(kind='stack', replaces='bayWindow() faces (one storey)', nearTris=4000, W=W, H=H, out=Pj,
             sy=[1.0, 0.4], Hr=[2.8, 4.0], note='fixed width (bayWindow uses min(3.8, L / 2): scale x uniformly below 3.8)')
    P = Parts(lod)
    T, ya, yh = 'Timber', 0.92, H - 0.42

    def face(P, L, i):
        m = 0.2 if L > 1.5 else 0.12
        if P.far:
            P.face([(0, 0, 0), (L, 0, 0), (L, H, 0), (0, H, 0)], T, (0, 0, 1))
            return pane(P, m, ya, L - m, yh, 0.015)
        n = 2 if L > 1.5 else 1                                                                   # sashes across the face
        w = (L - 2 * m) / n
        P.face([(0, 0, 0), (L, 0, 0), (L, ya, 0), (0, ya, 0)], T, (0, 0, 1))
        P.face([(0, yh, 0), (L, yh, 0), (L, H, 0), (0, H, 0)], T, (0, 0, 1))
        for x0, x1 in [(0, m), (L - m, L)]:
            P.face([(x0, ya, 0), (x1, ya, 0), (x1, yh, 0), (x0, yh, 0)], T, (0, 0, 1))
        first = len(P.verts)
        reveal(P, m, ya, L - m, yh, 0.12, T)
        for v in P.verts[first:]:
            v.z = min(0.0, v.z)
        for k in range(n):
            a, b = m + w * k, m + w * (k + 1)
            if P.near:
                sash(P, a + 0.045, ya + 0.02, b - 0.045, (ya + yh) / 2 + 0.03, -0.08, w=0.045, b=0.07)
                sash(P, a + 0.045, (ya + yh) / 2 - 0.03, b - 0.045, yh - 0.04, -0.05, w=0.045, nx=3 if L > 1.5 else 2)
                P.frame(a, ya, b, yh, 0.045, -0.12, -0.015, T, skip=('z-',))
                P.box((a + 0.08, 0.17, 0), (b - 0.08, 0.72, 0.012), T, ('z-',))                   # raised apron panels
                P.frame(a + 0.05, 0.13, b - 0.05, 0.76, 0.025, 0, 0.022, T, skip=('z-',))
            else:
                pane(P, a, ya, b, yh, -0.08)
                P.box((a, (ya + yh) / 2 - 0.03, -0.08), (b, (ya + yh) / 2 + 0.03, -0.03), T, ('z-',))
                if k:
                    P.box((a - 0.05, ya, -0.08), (a + 0.05, yh, 0.0), T, ('z-',))
        if P.near:                                                                                 # base, sill, frieze, dentils, crown
            P.ext_x([(0, 0), (0.05, 0), (0.05, 0.08), (0.03, 0.1), (0, 0.11)], 0, L, T, caps=(False, False))
            P.ext_x([(0, 0.82), (0.03, 0.83), (0.05, 0.86), (0.085, 0.87), (0.085, 0.905), (0, 0.935)], 0, L, T, caps=(False, False))
            P.ext_x([(0, yh + 0.02), (0.025, yh + 0.02), (0.025, yh + 0.06), (0, yh + 0.07)], 0, L, T, caps=(False, False))
            P.ext_x([(0, H - 0.12), (0.06, H - 0.11), (0.1, H - 0.07), (0.1, H - 0.035), (0.12, H - 0.02), (0.12, H), (0, H)], 0, L, T, caps=(False, False))
            k = max(3, round(L / 0.13))
            for j in range(k):
                x = L * (j + 0.5) / k
                P.box((x - 0.03, H - 0.19, 0), (x + 0.03, H - 0.115, 0.045), T, ('z-', 'y+'), bev=0)
        else:
            P.box((0, 0.84, 0), (L, ya, 0.07), T, ('z-', 'x-', 'x+'))
            P.box((0, H - 0.1, 0), (L, H, 0.1), T, ('z-', 'x-', 'x+', 'y+'))
    pts = [(0, 0), (Pj, Pj), (W - Pj, Pj), (W, 0)]
    bay_faces(P, pts, face)
    if P.far:
        return P, e
    for (x, z) in pts[1:3]:                                                                       # corner posts
        if P.near:
            P.lathe([(0.075, 0.0), (0.075, 0.82), (0.095, 0.86), (0.095, 0.92), (0.06, 0.97), (0.075, 1.1), (0.05, 1.25), (0.055, H - 0.75), (0.075, H - 0.66),
                     (0.055, H - 0.6), (0.09, H - 0.48), (0.08, H - 0.42), (0.08, H - 0.12), (0.11, H - 0.05), (0.11, H)], T, 6, c=(x, z), caps=(False, False))
        else:
            P.tube((x, 0, z), (x, H, z), 0.07, T, 6)
    return P, e


def bay_cap(lod):
    """The bay window's top: a slab over the three faces with a small cornice and a sloped roof back to the wall, at near
    a moulded edge, a gutter lip and standing seams. Used flipped in y (winding reversed) as the bay's corbelled base."""
    W, Pj = 3.8, 0.75
    e = dict(kind='stack', replaces='bayWindow() caps (soffit, top, cornice)', nearTris=1200, W=W, H=0.5, out=Pj + 0.15)
    P = Parts(lod)
    ring = lambda o: [(-o, 0), (Pj - o * 0.4, Pj + o), (W - Pj + o * 0.4, Pj + o), (W + o, 0)]
    if not P.near:
        P.ext_y(ring(0.15), 0, 0.3, 'Stone', caps=(True, False))
        P.loft([[(x, 0.3, z) for x, z in ring(0.15)], [(x * 0.96 + W * 0.02, 0.5, z * 0.2) for x, z in ring(0.15)]], 'Concrete',
               caps=(False, True))
        return P, e
    steps = [(0.02, 0.0), (0.02, 0.07), (0.05, 0.085), (0.07, 0.13), (0.07, 0.16), (0.12, 0.175), (0.12, 0.24), (0.135, 0.25), (0.15, 0.285), (0.15, 0.3)]
    P.loft([[(x, y, z) for x, z in ring(o)] for o, y in steps], 'Stone', caps=(True, False))
    lo, hi = [(x, 0.3, z) for x, z in ring(0.15)], [(x * 0.96 + W * 0.02, 0.5, z * 0.2) for x, z in ring(0.15)]
    P.loft([lo, hi], 'Concrete', caps=(False, True))
    for (a, b), (c, d) in zip(zip(lo, lo[1:]), zip(hi, hi[1:])):                                   # seams from the eave to the wall
        n = max(2, round(math.dist(a, b) / 0.45))
        for i in range(n + 1):
            t = i / n
            p, q = [tuple(u[k] + (v[k] - u[k]) * t for k in range(3)) for u, v in ((a, b), (c, d))]
            P.tube((p[0], p[1] + 0.004, p[2]), (q[0], q[1] + 0.004, q[2]), 0.011, 'Concrete', 4, caps=(False, False))
    return P, e


def victorian(lod):
    """A tall narrow one-over-one sash under a hood moulding on two brackets (FACADE.VICTORIAN)."""
    W, H, r = 0.9, 2.2, 0.12
    e = ex('window', 'unitWindow in FACADE.VICTORIAN openings', 800, W, H, (0.1, 0.1), (0.2, 0.3), (0.7, 1.2), (1.8, 2.6), r)
    P = Parts(lod)
    if lod == 'far':
        return None, e
    reveal(P, 0, 0, W, H, r, 'Timber')
    hung(P, W, H, r + 0.01, nx=2, brickmould=False)                  # near: two over two
    P.frame(-0.1, -0.05, W + 0.1, H + 0.05, 0.1, 0, 0.04, 'Timber', bars=(False, False, True, True))   # casing
    if P.near:
        # the casing's beads and plinth blocks, a moulded hood on two scrolled brackets
        for x in (-0.1, -0.02, W, W + 0.08):
            P.box((x, 0.12, 0.04), (x + 0.02, H + 0.05, 0.052), 'Timber')
        for x in (-0.11, W - 0.01):
            P.box((x, -0.05, 0), (x + 0.12, 0.12, 0.055), 'Timber', skip=('z-',))
        P.ext_x([(0, H + 0.05), (0.1, H + 0.05), (0.1, H + 0.07), (0.125, H + 0.09), (0.15, H + 0.15), (0.16, H + 0.2),
                 (0.18, H + 0.21), (0.18, H + 0.28), (0.16, H + 0.3), (0.16, H + 0.32), (0, H + 0.32)], -0.25, W + 0.25,
                'Timber')
        for x in (-0.18, W + 0.1):
            P.ext_x([(0, H + 0.05), (0.13, H + 0.05), (0.13, H + 0.01), (0.1, H - 0.03), (0.065, H - 0.06),
                     (0.05, H - 0.11), (0.06, H - 0.16), (0.045, H - 0.21), (0.0, H - 0.25)], x, x + 0.08, 'Timber')
    else:
        P.ext_x([(0, H + 0.05), (0.1, H + 0.05), (0.16, H + 0.2), (0.16, H + 0.32), (0, H + 0.32)], -0.25, W + 0.25, 'Timber')
        for x in (-0.18, W + 0.1):
            P.box((x, H - 0.25, 0), (x + 0.08, H + 0.05, 0.12), 'Timber')
    sill_lintel(P, W, H, sill='Timber', lintel=None)
    return P, e


def sliding_door(lod):
    """A floor-to-ceiling sliding glass door for a balcony: two fixed and two sliding leaves in a slim aluminium
    frame, a threshold (FACADE.MODERN_RES)."""
    W, H, r = 3.0, 2.6, 0.12
    e = ex('window', 'unitWindow in FACADE.MODERN_RES openings', 900, W, H, (0.05, 0.05), (0.05, 0.05), (2.0, 3.4),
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
        if not P.near:
            P.box((x0, 0, 0.01), (x1, H, 0.04), 'Timber')
            for k in (1, 2):
                P.box((x0 + 0.05, H * k / 3 - 0.03, 0.04), (x1 - 0.05, H * k / 3 + 0.03, 0.05), 'Timber')
            continue
        # stiles and rails, a lock rail at half, two panels of sloped louvres; strap hinges on the jamb side and the
        # shutter dog that holds the leaf back
        s = ('z-',)
        P.frame(x0, 0, x1, H, 0.06, 0.01, 0.045, 'Timber', skip=s)
        P.box((x0 + 0.06, H / 2 - 0.045, 0.01), (x1 - 0.06, H / 2 + 0.045, 0.045), 'Timber', skip=s)
        P.face([(x0, 0, 0.012), (x1, 0, 0.012), (x1, H, 0.012), (x0, H, 0.012)], 'Timber', (0, 0, 1))   # backing
        for ya, yb in ((0.06, H / 2 - 0.045), (H / 2 + 0.045, H - 0.06)):
            k = round((yb - ya) / 0.05)
            for i in range(k):
                y = ya + (yb - ya) * (i + 0.5) / k
                P.ext_x([(0.014, y + 0.02), (0.022, y + 0.024), (0.04, y - 0.016), (0.032, y - 0.02)], x0 + 0.06, x1 - 0.06,
                        'Timber', caps=(False, False))
        jamb = x1 if x0 < 0 else x0
        for y in (0.25, H - 0.25):
            P.box((jamb - 0.16 if x0 < 0 else jamb, y - 0.012, 0.045), (jamb if x0 < 0 else jamb + 0.16, y + 0.012, 0.051), 'DarkMetal')
        xd = x0 - 0.06 if x0 < 0 else x1 + 0.06
        q = 1 if x0 < 0 else -1
        P.sweep([(xd, 0.45, 0.0), (xd, 0.45, 0.04), (xd + q * 0.03, 0.47, 0.055), (xd + q * 0.08, 0.44, 0.05)], 0.008, 'DarkMetal', 4)
    return P, e


def window_ac(lod):
    """A window air conditioner sitting on the sill: 0.48 x 0.33, half out of the window, a bracket under it.
    Origin at its bottom-centre on the wall face at the sill line."""
    e = dict(kind='wall', replaces='new (samples/nyc-night/windowkit.js draws its own)', nearTris=500, W=0.48, H=0.33, out=0.3)
    P = Parts(lod)
    if lod == 'far':
        return None, e
    P.box((-0.24, 0.0, -0.26), (0.24, 0.33, 0.30), 'Aluminium')
    if P.near:
        # the front grille's louvres in a frame, a control strip, louvred sides, a drip tray under the back, the
        # support bracket's two legs and its cross bar
        P.frame(-0.22, 0.02, 0.22, 0.31, 0.02, 0.30, 0.312, 'Aluminium')
        for k in range(10):
            y = 0.05 + k * 0.025
            P.ext_x([(0.3, y), (0.312, y - 0.012), (0.312, y - 0.006), (0.3, y + 0.006)], -0.2, 0.12, 'DarkMetal', caps=(False, False))
        P.box((0.13, 0.04, 0.3), (0.2, 0.29, 0.31), 'Aluminium', bev=0.002)
        for x in (-0.241, 0.241):
            for k in range(4):
                y = 0.08 + k * 0.05
                P.box((x - 0.002, y, 0.02), (x + 0.002, y + 0.02, 0.24), 'DarkMetal')
        P.box((-0.2, -0.02, 0.0), (0.2, 0.0, 0.28), 'Aluminium', bev=0.004)
    else:
        for k in range(5):
            P.box((-0.2, 0.05 + k * 0.05, 0.30), (0.2, 0.07 + k * 0.05, 0.31), 'DarkMetal')
    P.tube((-0.2, 0.0, 0.28), (-0.2, -0.25, 0.0), 0.01, 'DarkMetal', 4)
    P.tube((0.2, 0.0, 0.28), (0.2, -0.25, 0.0), 0.01, 'DarkMetal', 4)
    if P.near:
        P.tube((-0.21, -0.12, 0.14), (0.21, -0.12, 0.14), 0.008, 'DarkMetal', 4)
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
    if not P.near:
        P.loft([[(0.05, 0.2, 0.08), (W - 0.05, 0.2, 0.08), (W - 0.05, 0.2, 0.24), (0.05, 0.2, 0.24)],
                [(0.15, 0.36, 0.13), (W - 0.15, 0.36, 0.13), (W - 0.15, 0.36, 0.19), (0.15, 0.36, 0.19)]], 'Canvas')
        return P, e
    # near: a capping rail and a board joint on the front, two iron brackets, soil, and the planting in clumps
    # (Canvas, so code tints it)
    for lo, hi in (((-0.01, 0.2, 0.25), (W + 0.01, 0.225, 0.28)), ((-0.01, 0.2, 0.04), (W + 0.01, 0.225, 0.07)),
                   ((-0.01, 0.2, 0.07), (0.02, 0.225, 0.25)), ((W - 0.02, 0.2, 0.07), (W + 0.01, 0.225, 0.25))):
        P.box(lo, hi, 'Timber', skip=('y-',))                                                   # capping rail
    P.box((0.0, 0.098, 0.27), (W, 0.102, 0.274), 'Timber')
    for x in (0.12, W - 0.15):
        P.box((x, -0.12, 0.0), (x + 0.03, 0.0, 0.012), 'DarkMetal')
        P.box((x, -0.006, 0.0), (x + 0.03, 0.0, 0.24), 'DarkMetal')
        P.tube((x + 0.015, -0.1, 0.006), (x + 0.015, -0.003, 0.2), 0.006, 'DarkMetal', 4)
    P.face([(0.02, 0.21, 0.07), (W - 0.02, 0.21, 0.07), (W - 0.02, 0.21, 0.25), (0.02, 0.21, 0.25)], 'Concrete', (0, 1, 0))
    k = max(3, round(W / 0.2))
    for i in range(k):
        x = (i + 0.5) * W / k
        h = 0.12 + 0.06 * ((i * 7) % 3) / 2
        rr = W / k * 0.62
        P.lathe([(rr * 0.7, 0.2), (rr, 0.21 + h * 0.35), (rr * 0.8, 0.21 + h * 0.75), (0.02, 0.21 + h)], 'Canvas', 5,
                (x, 0.16 + 0.02 * (i % 2)), caps=(False, True))
    return P, e


def juliet_rail(lod):
    """A Juliet rail across an opening: 1.07 tall, flat bars, fixed to the jambs. Origin at the opening's bottom-left."""
    W = 1.0
    e = dict(kind='window', replaces='new', nearTris=400, W=W, H=D.GUARD, sx=[0.05, 0.05], Wr=[0.7, 3.2])
    P = Parts(lod)
    if lod == 'far':
        return None, e
    rail(P, [(0.02, 0, 0.06), (W - 0.02, 0, 0.06)], D.GUARD, 'DarkMetal', post_every=W, balusters=0.12)
    if P.near:
        # two flat bars across the pickets under the top rail; fixing plates on the jambs
        for y in (D.GUARD - 0.2, D.GUARD - 0.08, 0.2):
            P.box((0.02, y, 0.05), (W - 0.02, y + 0.012, 0.07), 'DarkMetal')
        for x, y in ((0.0, 0.08), (0.0, D.GUARD - 0.1), (W - 0.04, 0.08), (W - 0.04, D.GUARD - 0.1)):
            P.box((x, y, 0.0), (x + 0.04, y + 0.08, 0.06), 'DarkMetal', skip=('z-',), bev=0)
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
    if P.near:                                                       # the slab's drip nosing
        P.ext_x([(Dp, 0.0), (Dp + 0.02, 0.0), (Dp + 0.02, -0.06), (Dp + 0.008, -0.07), (Dp, -0.07)], 0, W, 'Concrete')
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
    if P.near:                                                       # joints and clamps of the glass, a drip nosing, a floor finish
        for i in (1, 2):
            x = W * i / 3
            P.box((x - 0.006, 0.1, Dp - 0.045), (x + 0.006, D.GUARD - 0.03, Dp - 0.018), 'Aluminium')
            for y in (0.28, 0.82):
                for q in (-0.05, 0.05):
                    P.box((x + q - 0.025, y, Dp - 0.05), (x + q + 0.025, y + 0.05, Dp - 0.012), 'Aluminium', bev=0.004)
        P.ext_x([(Dp, -0.02), (Dp + 0.015, -0.02), (Dp + 0.015, -0.19), (Dp + 0.005, -0.2), (Dp, -0.2)], 0, W, 'Aluminium')
        k = 9
        for i in range(k):
            z0, z1 = 0.02 + (Dp - 0.12) * i / k, 0.02 + (Dp - 0.12) * (i + 1) / k - 0.008
            P.box((0.05, 0.0, z0), (W - 0.05, 0.022, z1), 'Timber', ('y-',), bev=0)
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
    M = 'DarkMetal'
    if P.near:
        # the wall angle bolted to the wall, channels round the deck (open to the inside), flat bars on edge every
        # 5 cm along the wall on bearers every metre; braces on wall plates
        P.box((0, -0.1, 0), (W, 0, 0.012), M)
        P.box((0, -0.012, 0.012), (W, 0, 0.07), M)
        bolts(P, [(x, -0.07) for x in [0.3 + 0.75 * i for i in range(int((W - 0.4) / 0.75) + 1)]], 0.012)
        P.ext_x([(Dp - 0.065, 0), (Dp, 0), (Dp, -0.12), (Dp - 0.065, -0.12), (Dp - 0.065, -0.11), (Dp - 0.01, -0.11),
                 (Dp - 0.01, -0.01), (Dp - 0.065, -0.01)], 0, W, M)
        for x0, q in ((0, 1), (W, -1)):
            P.ext_z([(x0, 0), (x0 + q * 0.06, 0), (x0 + q * 0.06, -0.01), (x0 + q * 0.01, -0.01), (x0 + q * 0.01, -0.11),
                     (x0 + q * 0.06, -0.11), (x0 + q * 0.06, -0.12), (x0, -0.12)], 0.0, Dp - 0.065, M)
        k = round((Dp - 0.14) / 0.05)
        for i in range(k + 1):
            z = 0.075 + (Dp - 0.15) * i / k
            P.box((0.06, -0.04, z - 0.006), (W - 0.06, 0, z + 0.006), M, skip=('x-', 'x+'))
        nb = round(W)
        for i in range(1, nb):
            x = W * i / nb
            P.box((x - 0.02, -0.07, 0.012), (x + 0.02, -0.04, Dp - 0.065), M, skip=('z-', 'z+'), bev=0)
        for x in (0.6, W - 0.6):
            P.tube((x, -0.12, Dp - 0.1), (x, -0.88, 0.012), 0.022, M, 4)
            P.box((x - 0.06, -0.98, 0), (x + 0.06, -0.8, 0.012), M)
            bolts(P, [(x, -0.94), (x, -0.84)], 0.012)
    else:
        P.box((0, -0.08, 0), (W, 0, 0.06), M)                                                # wall angle
        P.box((0, -0.1, Dp - 0.06), (W, 0, Dp), M)                                           # outer channel
        for x0 in (0, W - 0.05):
            P.box((x0, -0.1, 0), (x0 + 0.05, 0, Dp), M)
        k = round((Dp - 0.12) / 0.1)                                                         # deck bars along the wall
        for i in range(k + 1):
            z = 0.075 + (Dp - 0.15) * i / k
            P.box((0.05, -0.03, z - 0.015), (W - 0.05, 0, z + 0.015), M, skip=('x-', 'x+'))
        for x in (0.6, W - 0.6):                                                             # brackets
            P.tube((x, -0.1, Dp - 0.1), (x, -0.9, 0.02), 0.025, M, 4)
    rail(P, [(0.03, 0, 0.03), (0.03, 0, Dp - 0.03), (W - 0.03, 0, Dp - 0.03), (W - 0.03, 0, 0.03)], D.FE_RAIL,
         M, post_every=1.5, r=0.015, top=0.02, balusters=0.11 if P.near else 0.3, n=4)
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
    M = 'DarkMetal'
    for z, q in ((z0, 1), (z1, -1)):
        P.loft([[(0, -0.15, z - 0.01), (0, 0, z - 0.01), (0, 0, z + 0.01), (0, -0.15, z + 0.01)],
                [(run, rise - 0.15, z - 0.01), (run, rise, z - 0.01), (run, rise, z + 0.01), (run, rise - 0.15, z + 0.01)]], M)
        if P.near:                                                   # the stringer's flanges (a channel)
            for y in (0.0, -0.138):
                P.loft([[(0, y, z), (0, y, z + q * 0.05), (0, y - 0.012, z + q * 0.05), (0, y - 0.012, z)],
                        [(run, rise + y, z), (run, rise + y, z + q * 0.05), (run, rise + y - 0.012, z + q * 0.05),
                         (run, rise + y - 0.012, z)]], M)
        P.sweep([(0, 0.85, z), (run, rise + 0.85, z)], 0.02, M, 4)
        for s in ([i / 8 for i in range(1, 8)] if P.near else (0.1, 0.5, 0.9)):
            P.tube((run * s, rise * s, z), (run * s, rise * s + 0.85, z), 0.012, M, 4)
    n = round(rise / 0.2)
    for k in range(1, n):
        x, y = run * k / n, rise * k / n
        if P.near:                                                   # a tread of flat bars and a nosing angle
            for i in range(3):
                xx = x - 0.11 + 0.05 * i
                P.box((xx - 0.005, y - 0.03, z0 + 0.01), (xx + 0.005, y, z1 - 0.01), M, skip=('z-', 'z+'))
            P.box((x + 0.03, y - 0.03, z0 + 0.01), (x + 0.06, y, z1 - 0.01), M, skip=('z-', 'z+'), bev=0.003)
        else:
            P.box((x - 0.12, y - 0.03, z0), (x + 0.06, y, z1), M, skip=('z-', 'z+'))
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
            if P.near:                                               # the standoff's wall plate and bolts
                P.box((x - 0.05, y - 0.04, 0), (x + 0.05, y + 0.09, 0.01), 'DarkMetal')
                bolts(P, [(x, y - 0.015)], 0.01)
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
        if P.near:                                                   # its guides on the platform's channel
            for y in (-0.12, 0.6):
                P.box((x - 0.045, y, -0.12), (x + 0.045, y + 0.06, -0.04), 'DarkMetal', skip=('z-',))
    for k in range(1, int(L / 0.3) + 1):
        P.tube((0.02, -L + k * 0.3, -0.08), (0.43, -L + k * 0.3, -0.08), 0.011, 'DarkMetal', 4)
    P.tube((-0.05, 0.9, -0.08), (-0.6, 1.0, -0.08), 0.02, 'DarkMetal', 4)                     # counterweight arm
    P.box((-0.7, 0.85, -0.13), (-0.5, 1.1, -0.03), 'DarkMetal')
    return P, e


PIECES = [
    ('win-double-hung', double_hung, (300, 0)),
    ('win-arched', arched, (500, 0)),
    ('win-industrial', industrial, (500, 0)),
    ('win-industrial-door', industrial_door, (450, 0)),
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
