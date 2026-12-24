"""Family 7, glass towers and tall-slot office fronts: what stands proud of the engine's glass. The pane stays the engine's
(its rooms, shades and reflections), so no piece here has a Glass face, but for the lobby's doors.

A curtain wall's panel is one bay by one floor (nominal 1.5 x 3.9), its origin on the glass plane at the panel's bottom left
at the slab line; the spandrel is the shader's own share of the floor (0.23, `-deep` 0.33, `-clear` none), so everything
scales with the floor (sy 0, 0). `<piece>-tall` is the same wall two bays by four floors for the storeys over the detailed
ones: an eighth of the instances.

  cw-cap       stepped aluminium caps on every mullion and transom, a ribbed metal panel in the spandrel
  cw-fin       a deep blade on every mullion, slim transoms
  cw-ibeam     steel I sections on the mullions, dark ribbed spandrels: the tower of the 1960s
  cw-shade     three sunshade blades on brackets at every slab
  cw-box       each panel in a deep metal frame, the wall an egg-crate
  cw-baguette  a screen of slender square rods before the spandrel and one side of the glass
  slot-*       one floor of a tall slot between piers: the metal or stone spandrel at the slab, the sash bars over it
  band-*       three metres of the band between ribbon windows: precast panels, fluted concrete, ribbed metal
  tower-crown  blades, a cap rail and two girts before a tower's louvred top
  lobby-bay, lobby-doors, lobby-column   the recessed lobby under a tower
"""
from frontage import bead, pull, threshold
from kit import Parts, pane

BACK = ('z-',)
A, C, E, F, M, S = 'Aluminium', 'Concrete', 'Emissive', 'PaintedMetal', 'DarkMetal', 'Stone'
W0, H0, SP = 1.5, 3.9, 0.23


def ex(near, W=W0, H=H0, Wr=(1.0, 2.2), Hr=(2.8, 6.0), out=0.0, kind='panel', sx=(0.05, 0.05), sy=(0.0, 0.0), **kw):
    e = dict(kind=kind, replaces='the curtain-wall shader near the car (what stands proud of it)', nearTris=near, W=W, H=H,
             sx=list(sx), sy=list(sy), Wr=list(Wr), Hr=list(Hr))
    if out:
        e['out'] = out
    e.update(kw)
    return e


def cap_y(P, x, y0, y1, w, d, mat=A):
    """A mullion cap centred on x, w wide, d out: near a stepped snap-on section, else a plain one."""
    if P.near:
        h = w / 2
        return P.ext_y([(x - h, 0), (x + h, 0), (x + h, d * 0.3), (x + h * 0.72, d * 0.42), (x + h * 0.72, d * 0.88), (x + h * 0.5, d), (x - h * 0.5, d),
                        (x - h * 0.72, d * 0.88), (x - h * 0.72, d * 0.42), (x - h, d * 0.3)], y0, y1, mat, caps=(False, False))
    return P.box((x - w / 2, y0, 0), (x + w / 2, y1, d), mat, ('z-', 'y-', 'y+'), bev=0)


def rail_x(P, y, x0, x1, h, d, mat=A):
    return P.box((x0, y - h / 2, 0), (x1, y + h / 2, d), mat, ('z-', 'x-', 'x+'), bev=0.006 if P.near else 0)


def ribs(P, x0, x1, y0, y1, n, mat, z=0.012, d=0.03):
    """A metal panel with n flat ribs across it (upright)."""
    P.face([(x0, y0, z), (x1, y0, z), (x1, y1, z), (x0, y1, z)], mat, (0, 0, 1))
    for i in range(n):
        c, w = x0 + (x1 - x0) * (i + 0.5) / n, (x1 - x0) / n * 0.28
        P.box((c - w, y0, z), (c + w, y1, z + d), mat, BACK + ('y-', 'y+'), bev=0)


def panel(P, kind, x0, y0, W, H, sp, last_x, detail):
    """One panel at (x0, y0); last_x: the wall's right edge is this panel's (its mullion is drawn too)."""
    s, near = sp * H, P.near and detail
    xs = [x0] + ([x0 + W] if last_x else [])
    x1, y1 = x0 + W, y0 + H
    if kind == 'cap':
        for x in xs:
            cap_y(P, x, y0, y1, 0.07, 0.09)
        rail_x(P, y0, x0, x1, 0.06, 0.07)
        if s:
            rail_x(P, y0 + s, x0, x1, 0.06, 0.07)
            if detail:
                ribs(P, x0 + 0.05, x1 - 0.05, y0 + 0.05, y0 + s - 0.05, 7 if near else 0, F)
        if near:
            P.frame(x0 + 0.04, y0 + s + 0.035, x1 - 0.04, y1 - 0.035, 0.014, 0.0, 0.012, M, skip=BACK)
            for x in (x0 + 0.3, x1 - 0.3):
                P.box((x - 0.03, y0 - 0.034, 0.02), (x + 0.03, y0 - 0.03, 0.05), M, bev=0)
    elif kind == 'fin':
        for x in xs:
            if near:
                P.ext_y([(x - 0.035, 0), (x + 0.035, 0), (x + 0.03, 0.06), (x + 0.02, 0.07), (x + 0.02, 0.36), (x + 0.01, 0.38), (x - 0.01, 0.38), (x - 0.02, 0.36), (x - 0.02, 0.07), (x - 0.03, 0.06)],
                        y0 + 0.012, y1 - 0.012, F, caps=(True, True))
                for y in (y0 + 0.25, y1 - 0.35):
                    P.box((x - 0.045, y, 0), (x + 0.045, y + 0.1, 0.13), M, BACK, bev=0)
            else:
                P.box((x - 0.03, y0, 0), (x + 0.03, y1, 0.38), F, ('z-', 'y-', 'y+'), bev=0)
        rail_x(P, y0, x0, x1, 0.05, 0.05)
        if s:
            rail_x(P, y0 + s, x0, x1, 0.05, 0.05)
            if near:
                P.frame(x0 + 0.05, y0 + 0.05, x1 - 0.05, y0 + s - 0.05, 0.025, 0, 0.02, A, skip=BACK)
    elif kind == 'ibeam':
        for x in xs:
            if near:
                P.box((x - 0.075, y0, 0.0), (x + 0.075, y1, 0.02), M, ('z-', 'y-', 'y+'), bev=0)
                P.box((x - 0.012, y0, 0.02), (x + 0.012, y1, 0.17), M, ('z-', 'z+', 'y-', 'y+'), bev=0)
                P.box((x - 0.075, y0, 0.17), (x + 0.075, y1, 0.19), M, ('y-', 'y+'), bev=0)
            else:
                P.box((x - 0.05, y0, 0), (x + 0.05, y1, 0.19), M, ('z-', 'y-', 'y+'), bev=0)
        for y in (y0, y0 + s) if s else (y0,):
            rail_x(P, y, x0, x1, 0.09, 0.05, M)
        if s and detail:
            ribs(P, x0 + 0.08, x1 - 0.08, y0 + 0.045, y0 + s - 0.045, 9 if near else 0, M, d=0.02)
        if near:
            P.frame(x0 + 0.08, y0 + s + 0.045, x1 - 0.08, y1 - 0.045, 0.03, 0, 0.025, M, skip=BACK)
    elif kind == 'shade':
        for x in xs:
            cap_y(P, x, y0, y1, 0.05, 0.05)
        rail_x(P, y0, x0, x1, 0.05, 0.05)
        y = y0 + (s or 0.3)
        rail_x(P, y, x0, x1, 0.06, 0.06)
        if detail:
            for k in range(4):
                z = 0.16 + 0.17 * k
                if near:
                    P.ext_x([(z - 0.07, y + 0.05), (z, y + 0.03), (z + 0.07, y - 0.02), (z + 0.072, y - 0.005), (z, y + 0.052), (z - 0.068, y + 0.068)], x0, x1, F, caps=(False, False))
                else:
                    P.box((x0, y, z - 0.06), (x1, y + 0.04, z + 0.06), F, ('x-', 'x+'), bev=0)
            for x in xs:                                                                           # the bracket
                P.ext_x([(0, y - 0.12), (0.06, y - 0.1), (0.74, y - 0.05), (0.74, y + 0.08), (0, y + 0.1)], x - 0.012, x + 0.012, F)
        else:
            P.box((x0, y, 0), (x1, y + 0.06, 0.72), F, ('z-', 'x-', 'x+'), bev=0)
        if near and s:
            P.frame(x0 + 0.05, y0 + 0.05, x1 - 0.05, y0 + s - 0.05, 0.03, 0, 0.02, A, skip=BACK)
    elif kind == 'box':
        t, d = 0.07, 0.28
        P.box((x0, y0, 0), (x0 + t, y1, d), F, ('z-', 'y-', 'y+'), bev=0.008 if near else 0)
        P.box((x1 - t, y0, 0), (x1, y1, d), F, ('z-', 'y-', 'y+'), bev=0.008 if near else 0)
        P.box((x0 + t, y0, 0), (x1 - t, y0 + t * 1.6, d), F, ('z-', 'x-', 'x+', 'y-'), bev=0)
        P.box((x0 + t, y1 - t, 0), (x1 - t, y1, d), F, ('z-', 'x-', 'x+', 'y+'), bev=0)
        if s and detail:
            P.box((x0 + t, y0 + t, 0), (x1 - t, y0 + s, 0.09), F, BACK + ('x-', 'x+', 'y-'), bev=0)
        if near:                                                                                   # a shadow gap, a slim vent light
            P.frame(x0 + t, y0 + s, x1 - t, y1 - t, 0.022, 0, 0.03, M, skip=BACK)
            x = x0 + W * 0.66
            P.box((x - 0.02, y0 + s, 0), (x + 0.02, y1 - t, 0.05), A, BACK, bev=0)
            P.box((x + 0.02, y0 + s + 0.9, 0), (x1 - t, y0 + s + 0.94, 0.05), A, BACK, bev=0)
    elif kind == 'baguette':
        for x in xs:
            cap_y(P, x, y0, y1, 0.05, 0.05)
        rail_x(P, y0, x0, x1, 0.05, 0.05)
        if s:
            rail_x(P, y0 + s, x0, x1, 0.05, 0.05)
        n = (8 if near else 4) if detail else 2
        r = 0.022 if near else 0.045
        for i in range(n):                                                                         # half the bay full height, the rest over the spandrel
            x = x0 + W * (i + 0.5) / n
            top = y1 if i < n / 2 else y0 + (s or 0.9) + 0.25
            P.box((x - r, y0, 0.1), (x + r, top, 0.1 + 2 * r), C, ('y-', 'y+') if i < n / 2 else ('y-',), bev=0)
        if detail:
            for y in (y0 + 0.25, y0 + (s or 0.9) + 0.05, y1 - 0.5):
                P.box((x0, y, 0.05), (x1 if y < y1 - 0.6 else x0 + W / 2, y + 0.05, 0.1), A, ('x-', 'x+', 'z-'), bev=0)
    return P


DEPTH = dict(cap=0.09, fin=0.38, ibeam=0.19, shade=0.74, box=0.28, baguette=0.15)
NEAR = dict(cap=420, fin=320, ibeam=320, shade=380, box=330, baguette=340)


def wall(kind, sp=SP):
    def build(lod):
        e = ex(NEAR[kind], out=DEPTH[kind])
        P = Parts(lod)
        if P.far:
            return strips(P, kind, 1, 1, sp), e
        panel(P, kind, 0, 0, W0, H0, sp, False, True)
        return P, e
    build.__doc__ = f'One bay by one floor of the {kind} curtain wall, its spandrel {sp} of the floor.'
    return build


# (mullion's width, its depth, material; the slab line's height, depth, material; whether its underside shows)
STRIP = dict(cap=(0.07, 0.09, A, 0.06, 0.07, A, 0), fin=(0.05, 0.38, F, 0.05, 0.05, A, 0), ibeam=(0.1, 0.19, M, 0.09, 0.05, M, 0),
             shade=(0.05, 0.05, A, 0.07, 0.72, F, 1), box=(0.14, 0.28, F, 0.19, 0.28, F, 1), baguette=(0.05, 0.05, A, 0.05, 0.05, A, 0))


def strips(P, kind, nx, ny, sp):
    """nx bays by ny floors as whole strips: a mullion a bay its full height, a face a slab (and a spandrel's top on mid)."""
    w, d, mat, h, e, hm, under = STRIP[kind]
    X, Y = nx * W0, ny * H0
    for i in range(nx):
        x = i * W0 + (0 if kind != 'box' else w / 2)
        P.box((x - w / 2, 0, 0), (x + w / 2, Y, d), mat, ('z-', 'y-', 'y+'), bev=0)
    for j in range(ny):
        y = j * H0 + (sp * H0 if kind == 'shade' else 0)
        P.face([(0, y - h / 2, e), (X, y - h / 2, e), (X, y + h / 2, e), (0, y + h / 2, e)], hm, (0, 0, 1))
        if under:
            P.face([(0, y - h / 2, 0), (X, y - h / 2, 0), (X, y - h / 2, e), (0, y - h / 2, e)], hm, (0, -1, 0))
        if kind == 'baguette':                                                                      # its rods as one band before the spandrel
            P.face([(0, y + 0.05, 0.12), (X, y + 0.05, 0.12), (X, y + sp * H0, 0.12), (0, y + sp * H0, 0.12)], C, (0, 0, 1))
        elif not P.far and kind != 'shade' and sp:
            y += sp * H0
            P.face([(0, y - h / 2, e), (X, y - h / 2, e), (X, y + h / 2, e), (0, y + h / 2, e)], hm, (0, 0, 1))
    return P


def tall(kind, sp=SP):
    def build(lod):
        nx, ny = 2, 4
        e = ex(NEAR[kind], W0 * nx, H0 * ny, (2.0, 4.4), (11.0, 24.0), out=DEPTH[kind], note='two bays by four floors, for the storeys over the detailed ones')
        return strips(Parts('mid' if lod == 'near' else lod), kind, nx, ny, sp), e
    build.__doc__ = f'Eight panels of the {kind} curtain wall in one, plain.'
    return build


# ------------------------------------------------------------------ tall slots between piers (FACADE.VERTICAL)
def slot(kind):
    """One floor of a tall slot 1.3 wide: the spandrel at the slab 0.1 behind the face, its frame, the bars over it."""
    W, H, sp = 1.3, 3.8, 1.15

    def build(lod):
        e = ex(620, W, H, (0.7, 2.4), (2.6, 5.4), sx=(0.12, 0.12), sy=(sp + 0.05, 0.05), replaces='a floor of a FACADE.VERTICAL slot (new)')
        P = Parts(lod)
        mat, zb = {'fluted': (F, -0.12), 'deco': (S, -0.06), 'grid': (M, -0.16)}[kind]
        if P.far:
            P.box((0, 0, -0.3), (W, sp, zb), mat, ('z-', 'x-', 'x+'))
            return P, e
        P.box((0, 0, -0.3), (W, sp, zb), mat, ('z-', 'x-', 'x+'))
        fm = M if kind == 'grid' else A
        for x in (0, W - 0.05):
            P.box((x, sp, -0.3), (x + 0.05, H, -0.18), fm, ('z-', 'y-', 'y+', 'x-' if x == 0 else 'x+'), bev=0)
        n = {'fluted': 2, 'deco': 2, 'grid': 3}[kind]
        for i in range(1, n):
            P.box((W * i / n - 0.025, sp, -0.31), (W * i / n + 0.025, H, -0.2), fm, ('z-', 'y-', 'y+'), bev=0)
        P.box((0, H - 0.06, -0.31), (W, H, -0.18), fm, ('z-', 'x-', 'x+'), bev=0)
        P.box((0, sp, -0.31), (W, sp + 0.06, zb + 0.05), fm, ('z-', 'x-', 'x+'))                   # the sill over the spandrel
        if kind == 'fluted':
            k = 9 if P.near else 4
            for i in range(k):
                c, w = W * (i + 0.5) / k, W / k * (0.3 if P.near else 0.25)
                if P.near:
                    P.ext_y([(c - w, zb), (c - w * 0.6, zb + 0.035), (c + w * 0.6, zb + 0.035), (c + w, zb)], 0.1, sp - 0.1, mat)
                else:
                    P.box((c - w, 0.1, zb), (c + w, sp - 0.1, zb + 0.035), mat, BACK)
            for y in (0.0, sp - 0.07):
                P.box((0, y, zb), (W, y + 0.07, zb + 0.045), mat, ('z-', 'x-', 'x+'))
        elif kind == 'deco':                                                                       # chevrons, a stepped centre
            k = 5 if P.near else 2
            for i in range(k):
                y, d = 0.12 + (sp - 0.55) * i / k, 0.03 + 0.008 * (i % 2)
                for q in (-1, 1):
                    a, b, h = W / 2, W / 2 + q * (W / 2 - 0.14), 0.09 if P.near else 0.16
                    pts = [(a, y + 0.32), (b, y), (b, y + h), (a, y + 0.32 + h)]
                    P.loft([[(px, py, zb) for px, py in pts], [(px, py, zb + d) for px, py in pts]], mat, caps=(False, True))
            for i, w in enumerate((0.13, 0.08, 0.04) if P.near else (0.12,)):
                P.box((W / 2 - w, 0.03, zb), (W / 2 + w, sp - 0.03, zb + 0.025 * (i + 2)), mat, BACK)
            for x in (0.0, W - 0.11):
                P.box((x, 0, zb), (x + 0.11, sp, zb + 0.03), mat, BACK)
        else:                                                                                      # framed plates, bolts
            for i in range(3):
                a, b = W * i / 3 + 0.03, W * (i + 1) / 3 - 0.03
                P.box((a, 0.08, zb), (b, sp - 0.08, zb + 0.02), mat, BACK)
                if P.near:
                    P.frame(a + 0.05, 0.14, b - 0.05, sp - 0.14, 0.03, zb + 0.02, zb + 0.035, mat, skip=BACK)
            P.box((0, sp + 1.6, -0.31), (W, sp + 1.64, -0.21), fm, ('z-', 'x-', 'x+'), bev=0)
            P.box((0, 0, zb), (W, 0.08, zb + 0.06), mat, ('z-', 'x-', 'x+'))
        if P.near:
            for i in range(n):
                a, b = W * i / n + (0.05 if i == 0 else 0.025), W * (i + 1) / n - (0.05 if i == n - 1 else 0.025)
                bead(P, a, sp + 0.06, b, H - 0.06, -0.3, w=0.02, d=0.04, mat=fm)
        return P, e
    build.__doc__ = f'A floor of a tall slot, {kind}.'
    return build


# ------------------------------------------------------------------ the top and the foot of a tower
def tower_crown(lod):
    """A tower's top, 3.0 x 7.0 (stretch y 3 to 16): blades 0.35 out every 0.75, a cap rail, two girts behind them."""
    W, H = 3.0, 7.0
    e = ex(420, W, H, (2.0, 4.5), (3.0, 16.0), out=0.42, sy=(0.3, 0.5), replaces="the louvred crown band's face (new)")
    P = Parts(lod)
    for i in range(4 if not P.far else 2):
        x = W * (i + 0.5) / (4 if not P.far else 2)
        w = 0.05 if not P.far else 0.09
        P.box((x - w, 0, 0.06), (x + w, H - 0.1, 0.36), F, ('y+', 'z-'), bev=0.01 if P.near else 0)
        if P.near:
            P.box((x - 0.08, 0.35, 0), (x + 0.08, 0.5, 0.1), M, BACK, bev=0)
            P.box((x - 0.08, H - 0.9, 0), (x + 0.08, H - 0.75, 0.1), M, BACK, bev=0)
    P.box((0, H - 0.12, 0), (W, H + 0.14, 0.42), F, ('x-', 'x+', 'z-'))
    P.box((0, -0.06, 0), (W, 0.1, 0.42), F, ('x-', 'x+', 'z-'))
    if not P.far:
        for y in (H * 0.36, H * 0.68):
            P.box((0, y, 0), (W, y + 0.09, 0.08), A, ('x-', 'x+', 'z-'), bev=0)
    return P, e


LH = 5.4


def lobby_bay(lod):
    """Three metres of a tower's lobby wall, 5.4 high, before the engine's glass: a stone kerb, glass-fin posts, two rails,
    a deep head with a lit slot."""
    W = 3.0
    e = ex(420, W, LH, (2.0, 4.4), (4.2, 6.8), sy=(1.2, 0.5), replaces="massing() lobby glass (new)")
    P = Parts(lod)
    if P.far:
        return None, e
    P.box((0, 0, 0), (W, 0.22, 0.14), S, ('x-', 'x+', 'z-'))
    for x in (0.0, W / 2):
        P.box((x - 0.03 if x else 0, 0.22, 0), (x + 0.03, LH - 0.42, 0.24 if x else 0.12), A, ('z-', 'y-', 'y+'))
        if P.near:
            for y in (1.1, 2.9, 4.3):
                P.box((x - 0.05 if x else 0, y - 0.05, 0), (x + 0.05, y + 0.05, 0.1), M, BACK, bev=0)
    for y in (1.05, 2.75):
        P.box((0, y - 0.03, 0), (W, y + 0.03, 0.07), A, ('x-', 'x+', 'z-'), bev=0)
    P.box((0, LH - 0.42, 0), (W, LH, 0.3), F, ('x-', 'x+', 'z-', 'y+'))
    P.box((0.15, LH - 0.428, 0.14), (W - 0.15, LH - 0.42, 0.22), E, ('y+',), bev=0)
    if P.near:
        P.box((0, 0.22, 0), (W, 0.27, 0.06), A, ('x-', 'x+', 'z-'), bev=0)
        for a, b in ((0.04, W / 2 - 0.04), (W / 2 + 0.04, W - 0.01)):
            P.frame(a, 1.09, b, 2.71, 0.018, 0, 0.02, M, skip=BACK)
    return P, e


def lobby_doors(lod):
    """A lobby's way in, 6.0 x 5.4: a revolving door in its drum between two pairs of swing doors, a deep portal in stone,
    a metal canopy with a lit edge, mats."""
    W = 6.0
    e = ex(3600, W, LH, (4.4, 8.0), (4.2, 6.8), sx=(1.6, 1.6), sy=(3.2, 0.3), out=1.9, replaces="massing() lobby glass (new)")
    P = Parts(lod)
    if P.far:
        P.box((0.3, 3.0, 0), (W - 0.3, 3.24, 1.75), F, BACK)
        return P, e
    c, h = W / 2, 2.6
    for a, b in ((0.0, 0.5), (W - 0.5, W)):                                                       # the portal
        P.box((a, 0, 0), (b, LH - 0.42, 0.5), S, BACK)
    P.box((0.5, 3.4, 0), (W - 0.5, LH - 0.42, 0.42), S, BACK + ('x-', 'x+'))
    P.box((0, LH - 0.42, 0), (W, LH, 0.3), F, ('z-', 'y+'))
    if P.near:
        for y in (1.2, 2.4, 3.6):
            for a, b in ((0.0, 0.5), (W - 0.5, W)):
                P.box((a - 0.001, y - 0.006, 0.02), (b + 0.001, y + 0.006, 0.502), M, BACK, bev=0)
        for x in (1.75, 3.0, 4.25):
            P.box((x - 0.006, 3.42, 0.41), (x + 0.006, LH - 0.44, 0.424), M, BACK, bev=0)
    P.box((0.3, 3.0, 0), (W - 0.3, 3.24, 1.75), F, BACK)                                            # canopy
    P.box((0.5, 2.99, 0.2), (W - 0.5, 3.0, 1.6), A, ('y+',), bev=0)
    for x in (1.2, 2.4, 3.6, 4.8):
        P.box((x - 0.09, 2.98, 0.8), (x + 0.09, 2.99, 0.98), E, ('y+',), bev=0)
    P.box((0.3, 3.06, 1.75), (W - 0.3, 3.1, 1.762), E, BACK, bev=0)
    R, n, z0 = 1.05, 14 if P.near else 8, 0.62                                                     # the drum
    import math
    ring = lambda r, y: [(c + r * math.cos(2 * math.pi * i / n), y, z0 + r * math.sin(2 * math.pi * i / n)) for i in range(n)]
    P.loft([ring(R + 0.05, h - 0.02), ring(R + 0.05, h + 0.32)], A, caps=(True, True))
    P.loft([ring(R + 0.05, 0.0), ring(R + 0.05, 0.05)], M, caps=(False, True))
    for i in range(n):
        q = (i + 0.5) / n * 360
        if 60 < q < 120 or 240 < q < 300:                                                         # its two mouths
            continue
        a, b = ring(R, 0)[i], ring(R, 0)[(i + 1) % n]
        P.plate([(a[0], 0.05, a[2]), (b[0], 0.05, b[2]), (b[0], h, b[2]), (a[0], h, a[2])], 'Glass', (a[0] - c, 0, a[2] - z0))
        P.tube((a[0], 0.05, a[2]), (a[0], h, a[2]), 0.02 if P.near else 0.03, A, 4, caps=(False, False))
    for k in range(4):                                                                             # the leaves on their post
        t = math.radians(25 + 90 * k)
        u, v = math.cos(t), math.sin(t)
        P.tube((c + u * (R - 0.05), 0.06, z0 + v * (R - 0.05)), (c + u * (R - 0.05), h, z0 + v * (R - 0.05)), 0.025, A, 4, caps=(False, False))
        for y in (0.12, 1.05, h - 0.06):
            P.tube((c, y, z0), (c + u * (R - 0.05), y, z0 + v * (R - 0.05)), 0.03 if y < 1 or y > 2 else 0.018, A, 4, caps=(False, False))
    P.tube((c, 0.05, z0), (c, h, z0), 0.045, A, 6, caps=(False, False))
    for x0, x1 in ((0.5, 1.75), (4.25, W - 0.5)):                                                   # the swing doors
        P.frame(x0, 0, x1, 2.98, 0.06, 0.02, 0.12, A, bars=(False, True, True, True), skip=BACK)
        P.box((x0 + 0.06, 2.3, 0.02), (x1 - 0.06, 2.36, 0.12), A, BACK)
        m = (x0 + x1) / 2
        for a, b, s in ((x0 + 0.06, m - 0.005, 1), (m + 0.005, x1 - 0.06, -1)):
            P.frame(a, 0.02, b, 2.3, 0.05, 0.03, 0.08, A, skip=BACK)
            pane(P, a + 0.05, 0.07, b - 0.05, 2.25, 0.035)
            if P.near:
                pull(P, (b - 0.1) if s > 0 else (a + 0.1), 0.8, 1.6, 0.08)
        if P.near:
            threshold(P, x0, x1, 0.0, 0.16)
            P.box((x0 + 0.05, 0, 0.55), (x1 - 0.05, 0.015, 1.35), M, ('y-',), bev=0)
    return P, e


def lobby_column(lod):
    """A tower's column at the sidewalk, 0.96 square: stone panels with open joints on a steel shoe, a recessed neck."""
    e = dict(kind='wall', replaces="massing() lobby columns (over their boxes)", nearTris=420, W=0.96, H=LH, sx=[0.2, 0.2], sy=[0.4, 0.5], Hr=[4.0, 6.8],
             note='centred: x -0.48 .. 0.48, its face at z 0, 0.96 deep behind it')
    P = Parts(lod)
    if P.far:
        return None, e
    q, n = 0.48, 4 if P.near else 1
    P.box((-q - 0.02, 0, -2 * q - 0.02), (q + 0.02, 0.16, 0.02), M, ('y-',))
    for k in range(n):
        a, b = 0.16 + (LH - 0.41) * k / n, 0.16 + (LH - 0.41) * (k + 1) / n
        P.box((-q, a + 0.008, -2 * q), (q, b - 0.008, 0), S, ('y-', 'y+') if not P.near else (), bev=0.012 if P.near else 0)
    P.box((-q + 0.05, 0.16, -2 * q + 0.05), (q - 0.05, LH, -0.05), M, ('y-', 'y+'), bev=0)
    return P, e


# ------------------------------------------------------------------ the bands between ribbon windows
def band(kind):
    """Three metres of the wall band under a ribbon of windows, 1.9 high, on its face: precast panels with open joints and a
    drip, fluted concrete between two rails, or ribbed metal sheet."""
    W, H = 3.0, 1.9

    def build(lod):
        e = ex(420, W, H, (2.0, 4.4), (1.2, 2.6), sx=(0.1, 0.1), sy=(0.3, 0.3), replaces="relief() 'ribbon' ledges' faces (new)")
        P = Parts(lod)
        E = ('x-', 'x+', 'z-')
        if P.far:
            P.face([(0, 0.05, 0.05), (W, 0.05, 0.05), (W, H - 0.05, 0.05), (0, H - 0.05, 0.05)], F if kind == 'metal' else C, (0, 0, 1))
            return P, e
        if kind == 'panel':
            P.box((0.012, 0.02, 0), (W - 0.012, H - 0.02, 0.06), C, BACK, bev=0.025 if P.near else 0)
            if P.near:
                P.frame(0.16, 0.2, W - 0.16, H - 0.2, 0.05, 0.06, 0.085, C, skip=BACK)
                for x in (0.4, W - 0.4):
                    P.tube((x, H - 0.11, 0.06), (x, H - 0.11, 0.064), 0.03, M, 7, caps=(False, True))
            P.box((0, H - 0.06, 0), (W, H, 0.1), C, E)
        elif kind == 'fluted':
            n = 15 if P.near else 6
            P.face([(0, 0, 0.02), (W, 0, 0.02), (W, H, 0.02), (0, H, 0.02)], C, (0, 0, 1))
            for i in range(n):
                c, w = W * (i + 0.5) / n, W / n * 0.34
                if P.near:
                    P.ext_y([(c - w, 0.02), (c - w * 0.55, 0.09), (c + w * 0.55, 0.09), (c + w, 0.02)], 0.18, H - 0.18, C)
                else:
                    P.box((c - w, 0.18, 0.02), (c + w, H - 0.18, 0.08), C, BACK)
            for y in (0.0, H - 0.18):
                P.box((0, y, 0), (W, y + 0.18, 0.1), C, E)
        else:
            n = 20 if P.near else 8
            P.face([(0, 0, 0.02), (W, 0, 0.02), (W, H, 0.02), (0, H, 0.02)], F, (0, 0, 1))
            for i in range(n):
                c, w = W * (i + 0.5) / n, W / n * 0.25
                P.box((c - w, 0.07, 0.02), (c + w, H - 0.07, 0.06), F, BACK + ('y-', 'y+'), bev=0)
            for y in (0.0, H * 0.5 - 0.035, H - 0.07):
                P.box((0, y, 0), (W, y + 0.07, 0.085), F, E)
        return P, e
    build.__doc__ = f'Three metres of the band between ribbon windows, {kind}.'
    return build


PIECES = []
for _k, _b in (('cap', (70, 20)), ('fin', (40, 20)), ('ibeam', (50, 24)), ('shade', (90, 30)), ('box', (90, 40)), ('baguette', (120, 60))):
    PIECES.append((f'cw-{_k}', wall(_k), _b))
    if _k in ('cap', 'ibeam', 'fin'):
        PIECES.append((f'cw-{_k}-deep', wall(_k, 0.33), _b))
        PIECES.append((f'cw-{_k}-deep-tall', tall(_k, 0.33), (40, 24)))
    PIECES.append((f'cw-{_k}-tall', tall(_k), (50, 32)))
PIECES += [
    ('slot-fluted', slot('fluted'), (150, 8)),
    ('slot-deco', slot('deco'), (150, 8)),
    ('slot-grid', slot('grid'), (150, 8)),
    ('band-panel', band('panel'), (40, 2)),
    ('band-fluted', band('fluted'), (110, 2)),
    ('band-metal', band('metal'), (130, 2)),
    ('tower-crown', tower_crown, (90, 40)),
    ('lobby-bay', lobby_bay, (110, 0)),
    ('lobby-doors', lobby_doors, (900, 12)),
    ('lobby-column', lobby_column, (40, 0)),
]
