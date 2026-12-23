"""Family 2, more window designs: what the engine mixes with windows.py's units so two buildings of one kind do not share
a window (src/world/KitMix.js KIT_MIX picks one a building). Same frame, contract and stretch rule as windows.py's
WINDOW units, and each fits the openings of the unit it stands beside (the far shell's texture draws those openings):

  narrow, about 1.0 x 1.8 to 2.4   hooded, segmental, eared, georgian        beside win-double-hung (and arch-headed ones)
  wide, about 2.0 x 2.0            tripartite, casement                      beside a pair of win-double-hung
  tall, about 1.0 x 3.0            arched-stone, pedimented                  beside win-arched
  Victorian, 0.9 x 2.2             gable                                     beside win-victorian
  modern                           box-frame, fins (punched, office); french-door, panel (flats); ribbon-shade (a run)

Mid carries the outline that reads at 35 to 50 m (hood, surround, box, fins) in plain blocks; near the mouldings, the
glazing bars and single bricks.
"""
import math

import dims as D
from kit import Parts, arc, pane, reveal
from windows import FR_W, arched_glazing, ex, hung, putty, sash, sill_lintel

BACK = ('z-',)


def console(P, x, y, w, h, d, mat='Stone'):
    """A scrolled bracket: w wide centred on x, its top at y, h tall, d out at the top; mid a tapered block."""
    if not P.near:
        return P.loft([[(x - w / 2, y - h, 0), (x + w / 2, y - h, 0), (x + w / 2, y - h, d * 0.3), (x - w / 2, y - h, d * 0.3)],
                       [(x - w / 2, y, 0), (x + w / 2, y, 0), (x + w / 2, y, d), (x - w / 2, y, d)]], mat, caps=(True, False))
    s = lambda z, t: (z * d, y - h + t * h)
    prof = [s(0, 0), s(0.22, 0.0), s(0.34, 0.06), s(0.38, 0.16), s(0.3, 0.25), s(0.26, 0.38), s(0.36, 0.55), s(0.6, 0.68),
            s(0.86, 0.75), s(0.98, 0.83), s(1.0, 0.92), s(0.94, 1.0), s(0, 1.0)]
    P.ext_x(prof, x - w / 2, x + w / 2, mat)
    return P.box((x - w / 2 - 0.012, y - 0.03, 0), (x + w / 2 + 0.012, y, d + 0.012), mat, BACK)      # its cap


def bricks(P, quads, proud=0.022, joint=0.004, mat='BrickTrim'):
    """Single bricks standing proud of the face from their four corners (x, y): near each with its joint, else the
    whole row as one strip per quad."""
    for q in quads:
        if P.near:
            cx, cy = sum(p[0] for p in q) / 4, sum(p[1] for p in q) / 4
            f = [1 - joint / max(joint * 2, math.hypot(p[0] - cx, p[1] - cy)) for p in q]
            q = [(cx + (p[0] - cx) * k, cy + (p[1] - cy) * k) for p, k in zip(q, f)]
        P.loft([[(x, y, 0) for x, y in q], [(x, y, proud) for x, y in q]], mat, caps=(False, True))
    return P


def hood_cap(P, x0, x1, y, d, mat='Stone', h=0.14):
    """A small moulded cornice (a window's hood, a surround's head) from y up h, d out; mid its outline."""
    if P.near:
        prof = [(0, y), (d * 0.35, y), (d * 0.38, y + h * 0.18), (d * 0.62, y + h * 0.36), (d * 0.66, y + h * 0.45), (d * 0.9, y + h * 0.48),
                (d * 0.9, y + h * 0.68), (d * 0.94, y + h * 0.7), (d, y + h * 0.86), (d, y + h), (0, y + h + 0.025)]
    else:
        prof = [(0, y), (d * 0.4, y), (d, y + h * 0.5), (d, y + h), (0, y + h)]
    return P.ext_x(prof, x0, x1, mat)


# ------------------------------------------------------------------ narrow: beside win-double-hung
def hooded(lod):
    """A tall two-over-two sash under a segmental cast hood on two scrolled consoles, a sill on two small blocks: the
    Italianate house and loft of the 1860s to 80s."""
    W, H, r = 1.0, 1.9, 0.18
    e = ex('window', 'a design of FACADE.PAIR / SMALL / PUNCHED (pre-war) openings', 1300, W, H, (0.14, 0.14), (0.2, 0.3),
           (0.7, 1.4), (1.3, 2.7), r)
    P = Parts(lod)
    if lod == 'far':
        return None, e
    reveal(P, 0, 0, W, H, r, 'Stone')
    hung(P, W, H, r, nx=2)
    a, b, rise, y = -0.13, W + 0.13, 0.15, H + 0.12
    c = (a + b) / 2
    P.box((-0.1, H, 0), (W + 0.1, H + 0.12, 0.05), 'Stone', BACK)                                 # the lintel under it
    for x in (-0.07, W + 0.07):
        console(P, x, y, 0.1, 0.34, 0.13)
    n = 8 if P.near else 4                                                                        # the hood: a bent moulding
    R = ((b - a) ** 2 / 4 + rise * rise) / (2 * rise)
    t = math.degrees(math.asin((b - a) / 2 / R))
    low = arc(c, y + rise - R, R, 90 + t, 90 - t, n)
    prof = [(0, 0), (0.07, 0.0), (0.09, 0.03), (0.15, 0.05), (0.15, 0.09), (0.18, 0.11), (0.18, 0.15), (0, 0.17)] if P.near \
        else [(0, 0), (0.09, 0.0), (0.18, 0.07), (0.18, 0.15), (0, 0.15)]
    P.loft([[(x, yy + dy, z) for z, dy in prof] for x, yy in low], 'Stone')
    P.face([(a, y, 0.045), (b, y, 0.045)] + [(x, yy, 0.045) for x, yy in reversed(low)], 'Stone', (0, 0, 1))   # its tympanum
    if P.near:
        for rr, z0, z1 in ((0.055, 0.045, 0.058), (0.028, 0.058, 0.072)):                         # a rosette in it
            P.tube((c, y + 0.062, z0), (c, y + 0.062, z1), rr, 'Stone', 7, caps=(False, True))
        for x in (0.02, W - 0.12):
            P.box((x, -D.SILL_H - 0.12, 0), (x + 0.1, -D.SILL_H, 0.05), 'Stone', BACK)
    sill_lintel(P, W, H, lintel=None)
    return P, e


def segmental(lod):
    """A two-over-two sash under a segmental arch of two brick rowlock courses, a stone sill: brick mills, stores and
    walk-ups. The ring covers the opening's square corners."""
    W, H, r = 1.0, 1.9, 0.2
    rise = 0.14
    e = ex('window', 'a design of FACADE.PAIR / SMALL / PUNCHED (pre-war brick) openings', 1200, W, H, (0.1, 0.1), (0.2, 0.3),
           (0.7, 1.4), (1.3, 2.7), r)
    P = Parts(lod)
    if lod == 'far':
        return None, e
    reveal(P, 0, 0, W, H, r, 'BrickTrim')
    hung(P, W, H, r, nx=2)
    R = (W * W / 4 + rise * rise) / (2 * rise)
    yc = H - R
    t = math.degrees(math.asin(W / 2 / R))
    if P.near:
        q = []
        for c in range(2):
            r0, r1 = R + c * 0.115, R + 0.105 + c * 0.115
            tt = t + c * 1.5
            k = max(7, round(2 * math.radians(tt) * r1 / 0.075))
            for i in range(k):
                a0, a1 = 90 + tt - 2 * tt * i / k, 90 + tt - 2 * tt * (i + 1) / k
                (p0, p1), (s0, s1) = arc(W / 2, yc, r0, a0, a1, 1), arc(W / 2, yc, r1, a0, a1, 1)
                q.append([p0, s0, s1, p1])
        bricks(P, q)
        for i in range(8):                                                                        # the corners' fill over the arch line
            a, b = arc(W / 2, yc, R, 90 + t - 2 * t * i / 8, 90 + t - 2 * t * (i + 1) / 8, 1)
            P.face([(a[0], a[1], -0.005), (b[0], b[1], -0.005), (b[0], H, -0.005), (a[0], H, -0.005)], 'BrickTrim', (0, 0, 1))
            P.face([(a[0], a[1], 0.022), (b[0], b[1], 0.022), (b[0], b[1], -r), (a[0], a[1], -r)], 'BrickTrim', (0, -1, 0))
    else:
        inn, out = arc(W / 2, yc, R, 90 + t, 90 - t, 4), arc(W / 2, yc, R + 0.22, 90 + t, 90 - t, 4)
        bricks(P, [[a, c, d, b] for (a, b), (c, d) in zip(zip(inn, inn[1:]), zip(out, out[1:]))])
    sill_lintel(P, W, H, lintel=None)
    return P, e


def eared(lod):
    """A one-over-one sash in a stone surround: an architrave with ears at its head, a frieze with a raised panel, a
    small cornice, a sill on two blocks. Beaux-Arts flats and banks."""
    W, H, r = 1.0, 1.9, 0.2
    e = ex('window', 'a design of FACADE.PAIR / SMALL / PUNCHED (pre-war) openings', 1100, W, H, (0.2, 0.2), (0.25, 0.35),
           (0.7, 1.75), (1.3, 2.7), r)
    P = Parts(lod)
    if lod == 'far':
        return None, e
    S, w = 'Stone', 0.11
    reveal(P, 0, 0, W, H, r, S)
    hung(P, W, H, r)
    for q, x in ((-1, 0), (1, W)):                                                                # architrave, its ears
        a, b = sorted((x, x + q * w))
        P.box((a, 0, 0), (b, H - 0.3, 0.05), S, BACK)
        a, b = sorted((x, x + q * (w + 0.03)))
        P.box((a, H - 0.3, 0), (b, H + w, 0.05), S, BACK)
        if P.near:                                                                                # an inner fillet, an outer bead
            a, b = sorted((x + q * 0.02, x + q * 0.045))
            P.box((a, 0.0, 0.05), (b, H + 0.02, 0.062), S, BACK)
            a, b = sorted((x + q * (w - 0.035), x + q * (w - 0.005)))
            P.box((a, 0.0, 0.05), (b, H - 0.33, 0.068), S, BACK)
    P.box((0, H, 0), (W, H + w, 0.05), S, BACK)
    P.box((-0.1, H + w, 0), (W + 0.1, H + w + 0.17, 0.035), S, BACK)                              # frieze
    hood_cap(P, -0.145, W + 0.145, H + w + 0.17, 0.2)
    if P.near:
        P.box((-0.02, H + 0.022, 0.05), (W + 0.02, H + 0.045, 0.062), S, BACK)
        P.box((-0.11, H + w - 0.035, 0.05), (W + 0.11, H + w - 0.005, 0.068), S, BACK)
        P.frame(0.08, H + w + 0.03, W - 0.08, H + w + 0.125, 0.018, 0.035, 0.047, S)
        k = 9                                                                                     # dentils under the cornice
        for i in range(k):
            x = -0.1 + (W + 0.2) * (i + 0.5) / k
            P.box((x - 0.03, H + w + 0.135, 0.035), (x + 0.03, H + w + 0.17, 0.075), S, ('z-', 'y+'), bev=0)
    for x in (-0.02, W - 0.1):
        P.box((x, -D.SILL_H - 0.13, 0), (x + 0.12, -D.SILL_H, 0.055), S, BACK)
    P.box((-w - 0.03, -D.SILL_H, -0.02), (W + w + 0.03, 0, 0.1), S, BACK)                          # the sill, as wide as the surround
    return P, e


def georgian(lod):
    """A six-over-six sash under a flat arch of splayed bricks with a stone keystone, a stone sill: the brick flats and
    houses of the 1910s to 30s."""
    W, H, r = 1.0, 1.8, 0.14
    e = ex('window', 'a design of FACADE.PAIR / SMALL / PUNCHED (pre-war) openings', 1500, W, H, (0.12, 0.12), (0.2, 0.25),
           (0.7, 1.4), (1.3, 2.6), r)
    P = Parts(lod)
    if lod == 'far':
        return None, e
    reveal(P, 0, 0, W, H, r, 'BrickTrim')
    hung(P, W, H, r, nx=3, ny=2)
    h, k = 0.27, 13 if P.near else 2
    low, top = lambda s: s * W, lambda s: -0.12 + s * (W + 0.24)
    q = [[(low(i / k), H), (top(i / k), H + h), (top((i + 1) / k), H + h), (low((i + 1) / k), H)] for i in range(k)
         if not (P.near and i == k // 2)]
    bricks(P, q)
    key = [(W / 2 - 0.07, H - 0.025), (W / 2 + 0.07, H - 0.025), (W / 2 + 0.11, H + h + 0.04), (W / 2 - 0.11, H + h + 0.04)]
    P.ext_z(key, 0, 0.055, 'Stone')
    if P.near:
        P.ext_z([(W / 2 + (x - W / 2) * 0.62, H + 0.13 + (y - H - 0.13) * 0.75) for x, y in key], 0.055, 0.068, 'Stone')
    sill_lintel(P, W, H, lintel=None)
    return P, e


# ------------------------------------------------------------------ wide: beside a pair of sashes
def tripartite(lod):
    """The Chicago window: one large fixed light between two narrow double-hung sashes, slender piers with small
    capitals between, a stone sill and head running across. Steel-framed offices and flats of the 1890s to 1920s."""
    W, H, r, s = 2.1, 2.1, 0.22, 0.5
    e = ex('window', 'a design of FACADE.PUNCHED (pre-war) openings: one unit, not two sashes', 1700, W, H, (0.62, 0.62),
           (0.25, 0.3), (1.6, 3.4), (1.4, 2.7), r)
    P = Parts(lod)
    if lod == 'far':
        return None, e
    S, z = 'Stone', -r + 0.06
    reveal(P, 0, 0, W, H, r, S)
    if P.near:
        for x0, x1 in ((0, s), (W - s, W)):                                                       # the side sashes
            sash(P, x0 + 0.05, 0.06, x1 - 0.03, H / 2 + 0.03, z, w=0.045, b=0.075)
            sash(P, x0 + 0.05, H / 2 - 0.03, x1 - 0.03, H - 0.05, z + 0.045, w=0.045)
            P.frame(x0, 0, x1, H, 0.05, z - 0.03, z + 0.07, 'Timber', skip=BACK)
        a, b = s + 0.12, W - s - 0.12
        P.frame(s, 0, W - s, H, 0.05, z - 0.03, z + 0.05, 'Timber', skip=BACK)
        pane(P, a, 0.05, b, H - 0.05, z)
        putty(P, s + 0.05, 0.05, W - s - 0.05, H - 0.05, z, z + 0.03, 'Timber', 0.02)
        P.box((s + 0.05, H - 0.52, z - 0.02), (W - s - 0.05, H - 0.47, z + 0.04), 'Timber', BACK)      # transom of the big light
        for i in range(1, 6):                                                                     # leaded lights over it
            x = s + 0.05 + (W - 2 * s - 0.1) * i / 6
            P.box((x - 0.008, H - 0.47, z - 0.01), (x + 0.008, H - 0.05, z + 0.015), 'DarkMetal', BACK, bev=0)
    else:
        pane(P, 0, 0, W, H, z)
        P.frame(0, 0, W, H, 0.06, z - 0.02, z + 0.04, 'Timber', skip=BACK)
        for x0, x1 in ((0.05, s), (W - s, W - 0.05)):
            P.box((x0, H / 2 - 0.03, z), (x1, H / 2 + 0.03, z + 0.06), 'Timber', BACK)
        P.box((s, H - 0.52, z), (W - s, H - 0.46, z + 0.05), 'Timber', BACK)
    for x in (s, W - s):                                                                          # the piers
        P.box((x - 0.055, 0, z), (x + 0.055, H, -0.02), S, BACK)
        if P.near:
            P.box((x - 0.075, 0, z + 0.04), (x + 0.075, 0.12, 0.0), S, BACK)
            P.box((x - 0.075, H - 0.2, z + 0.04), (x + 0.075, H - 0.15, 0.0), S, BACK)
            P.box((x - 0.085, H - 0.06, z + 0.04), (x + 0.085, H, 0.01), S, BACK)
            for q in (-0.022, 0.022):                                                             # its two reeds
                P.tube((x + q, 0.13, -0.022), (x + q, H - 0.2, -0.022), 0.014, S, 6, caps=(False, False))
    P.box((-0.1, -0.13, -0.02), (W + 0.1, 0, 0.09), S, BACK)                                       # sill course
    P.box((-0.1, H, 0), (W + 0.1, H + 0.24, 0.05), S, BACK)                                         # head
    if P.near:
        hood_cap(P, -0.13, W + 0.13, H + 0.24, 0.11, h=0.09)
        for i in range(3):                                                                        # sunk panels with a boss
            a, b = -0.02 + (W + 0.04) * i / 3 + 0.05, -0.02 + (W + 0.04) * (i + 1) / 3 - 0.05
            P.frame(a, H + 0.05, b, H + 0.19, 0.02, 0.05, 0.064, S)
            c = (a + b) / 2
            P.ext_z([(c - 0.05, H + 0.12), (c, H + 0.075), (c + 0.05, H + 0.12), (c, H + 0.165)], 0.05, 0.068, S)
    else:
        P.box((-0.13, H + 0.24, 0), (W + 0.13, H + 0.33, 0.11), S, BACK)
    return P, e


def casement(lod):
    """A steel casement of the 1920s to 40s: small lights in a slim dark frame, one leaf ajar, a brick soldier course
    over it on a steel angle, a brick sill laid on edge."""
    W, H, r = 1.6, 1.9, 0.16
    e = ex('window', 'a design of FACADE.PAIR / SMALL / PUNCHED (pre-war) openings', 1500, W, H, (0.1, 0.1), (0.15, 0.15),
           (0.9, 2.6), (1.3, 2.7), r)
    P = Parts(lod)
    if lod == 'far':
        return None, e
    M, z = 'DarkMetal', -r + 0.05
    reveal(P, 0, 0, W, H, r, 'BrickTrim')
    pane(P, 0.03, 0.03, W - 0.03, H - 0.03, z - 0.01)
    P.frame(0, 0, W, H, 0.045, z - 0.03, z + 0.03, M, skip=BACK)
    nx, ny = 4, 5
    g = 0.011 if P.near else 0.017
    xs, ys = [W * i / nx for i in range(nx + 1)], [H * j / ny for j in range(ny + 1)]
    for i in range(1, nx):
        w = 0.026 if i == nx // 2 else g
        P.box((xs[i] - w, 0.045, z - 0.015), (xs[i] + w, H - 0.045, z + 0.02), M, BACK, bev=0)
    for j in range(1, ny):
        P.box((0.045, ys[j] - g, z - 0.012), (W - 0.045, ys[j] + g, z + 0.016), M, BACK, bev=0)
    if P.near:                                                                                    # the leaf ajar, its stay and handle
        x0, x1, y0, y1, o = xs[2] + 0.03, xs[4] - 0.05, ys[1] + 0.02, ys[4] - 0.02, 0.3
        L = x1 - x0
        at = lambda s, d=0.0: (x1 - s * L * math.cos(o) + d * math.sin(o), z + 0.03 + s * L * math.sin(o) + d * math.cos(o))
        def strip(s0, s1, a, b, t=0.022):
            (xa, za), (xb, zb) = at(s0), at(s1)
            (xc, zc), (xd, zd) = at(s1, t), at(s0, t)
            P.loft([[(xa, a, za), (xb, a, zb), (xc, a, zc), (xd, a, zd)], [(xa, b, za), (xb, b, zb), (xc, b, zc), (xd, b, zd)]], M)
        for s0, s1 in ((0, 0.05), (0.95, 1.0), (0.485, 0.515)):
            strip(s0, s1, y0, y1)
        for k in range(4):
            y = y0 + (y1 - y0) * k / 3
            strip(0, 1, y - 0.014, y + 0.014)
        (xa, za), (xb, zb) = at(0.02, 0.01), at(0.98, 0.01)
        P.plate([(xa, y0, za), (xb, y0, zb), (xb, y1, zb), (xa, y1, za)], 'Glass', (math.sin(o), 0, math.cos(o)))
        P.tube((x0 + 0.2, y0 - 0.02, z + 0.02), (at(0.7)[0], y0 - 0.02, at(0.7)[1]), 0.006, M, 4)
        (xh, zh) = at(0.97, 0.03)
        P.box((xh - 0.01, (y0 + y1) / 2 - 0.06, zh - 0.01), (xh + 0.01, (y0 + y1) / 2 + 0.06, zh + 0.02), M)
    k = round((W + 0.2) / 0.075) if P.near else 1
    x = lambda i: -0.1 + (W + 0.2) * i / k
    bricks(P, [[(x(i), H + 0.01), (x(i), H + 0.225), (x(i + 1), H + 0.225), (x(i + 1), H + 0.01)] for i in range(k)], proud=0.018)
    P.box((-0.1, H - 0.004, -0.09), (W + 0.1, H + 0.01, 0.02), M, BACK, bev=0)                       # the angle
    if P.near:
        for i in range(k):                                                                        # sloped bricks on edge
            a, b = x(i) + 0.004, x(i + 1) - 0.004
            P.ext_x([(-0.1, -0.115), (0.045, -0.13), (0.055, -0.03), (-0.1, 0.0)], a, b, 'BrickTrim', caps=(i == 0, i == k - 1))
    else:
        P.ext_x([(-0.02, -0.12), (0.05, -0.12), (0.05, -0.03), (-0.02, 0.0)], -0.1, W + 0.1, 'BrickTrim')
    return P, e


# ------------------------------------------------------------------ tall: beside win-arched
def arched_stone(lod):
    """A round-arched window in dressed stone: engaged colonnettes with capitals carry a moulded archivolt with a
    scrolled keystone, a sill on blocks. Libraries, banks and the better flats."""
    W, H, r = 1.2, 2.4, 0.24
    R = W / 2
    e = ex('window', 'a design of FACADE.CLASSIC openings (pre-war)', 2200, W, H, (0.15, 0.15), (0.3, R + 0.3), (0.95, 2.15),
           (1.8, 3.4), r)
    P = Parts(lod)
    if lod == 'far':
        return None, e
    S, yc = 'Stone', H - R
    n = 14 if P.near else 8
    arched_glazing(P, W, H, r, n, S)
    steps = [(0.0, 0.05), (0.075, 0.05), (0.08, 0.075), (0.16, 0.085), (0.17, 0.11), (0.225, 0.115), (0.235, 0.0)] if P.near \
        else [(0.0, 0.05), (0.1, 0.09), (0.235, 0.11), (0.235, 0.0)]
    rings = []
    for k in range(n + 1):                                                                        # the archivolt: a moulding bent round
        a = math.pi * (1 - k / n)
        c, s = math.cos(a), math.sin(a)
        rings.append([(R + (R + d) * c, yc + (R + d) * s, z) for d, z in steps] + [(R + R * c, yc + R * s, 0)])
    P.loft(rings, S, caps=(False, False))
    key = [(R - 0.09, H - 0.03), (R + 0.09, H - 0.03), (R + 0.15, H + 0.32), (R - 0.15, H + 0.32)]
    if P.near:
        P.ext_z(key, 0, 0.12, S)
        con = [(0.12, H - 0.0), (0.15, H + 0.0), (0.175, H + 0.03), (0.17, H + 0.07), (0.145, H + 0.1), (0.15, H + 0.17), (0.18, H + 0.24),
               (0.19, H + 0.29), (0.12, H + 0.32)]
        P.ext_x(con, R - 0.065, R + 0.065, S)
    else:
        P.ext_z(key, 0, 0.16, S)
    for q, x in ((-1, 0), (1, W)):                                                                # colonnettes on plinths
        c = x + q * 0.115
        P.box((c - 0.115, 0, 0), (c + 0.115, 0.22, 0.12), S, BACK)
        P.box((c - 0.13, yc - 0.06, 0), (c + 0.13, yc, 0.14), S, BACK)                             # impost
        if P.near:
            P.lathe([(0.095, 0.22), (0.1, 0.25), (0.085, 0.28), (0.09, 0.3), (0.07, 0.33), (0.066, yc - 0.28), (0.08, yc - 0.27), (0.08, yc - 0.245),
                     (0.068, yc - 0.235), (0.08, yc - 0.17), (0.115, yc - 0.075), (0.115, yc - 0.06)], S, 7, c=(c, 0.035), caps=(False, False))
        else:
            P.tube((c, 0.22, 0.04), (c, yc - 0.06, 0.04), 0.075, S, 6, caps=(False, False))
    P.box((-0.25, -0.13, -0.02), (W + 0.25, 0, 0.15), S, BACK)
    for x in (-0.18, W + 0.02):
        P.box((x, -0.3, 0), (x + 0.16, -0.13, 0.09), S, BACK)
    return P, e


def pedimented(lod):
    """A tall French window: a pair of casements under a transom in a stone architrave with a triangular pediment on
    consoles, a shallow balustrade across its foot. The first floor of a bank, a club or a palazzo block of flats."""
    W, H, r = 1.1, 2.9, 0.24
    e = ex('window', 'a design of FACADE.CLASSIC openings (pre-war)', 2600, W, H, (0.2, 0.2), (0.85, 0.3), (0.95, 2.15),
           (1.8, 3.5), r)
    P = Parts(lod)
    if lod == 'far':
        return None, e
    S, z = 'Stone', -r + 0.06
    reveal(P, 0, 0, W, H, r, S)
    T = H - 0.62
    if P.near:
        P.frame(0, 0, W, H, FR_W, -r, z + 0.05, 'Timber', skip=BACK)
        P.box((FR_W, T, z - 0.03), (W - FR_W, T + 0.07, z + 0.06), 'Timber', BACK)
        sash(P, FR_W, FR_W, W / 2, T, z, nx=1, ny=4, b=0.2)
        sash(P, W / 2, FR_W, W - FR_W, T, z, nx=1, ny=4, b=0.2)
        sash(P, FR_W, T + 0.07, W - FR_W, H - FR_W, z, w=0.045, nx=4)
        P.tube((W / 2 + 0.05, 1.0, z + 0.05), (W / 2 + 0.05, 1.12, z + 0.05), 0.012, 'DarkMetal', 6)
    else:
        pane(P, 0, 0, W, H, z)
        P.frame(0, 0, W, H, FR_W, z - 0.02, z + 0.04, 'Timber', skip=BACK)
        P.box((W / 2 - 0.045, FR_W, z), (W / 2 + 0.045, T, z + 0.04), 'Timber', BACK)
        P.box((FR_W, T, z), (W - FR_W, T + 0.07, z + 0.05), 'Timber', BACK)
    w = 0.16
    for q, x in ((-1, 0), (1, W)):
        a, b = sorted((x, x + q * w))
        P.box((a, 0, 0), (b, H + 0.1, 0.055), S, BACK)
        if P.near:
            a, b = sorted((x + q * 0.03, x + q * (w - 0.03)))
            P.frame(a, 0.95, b, H - 0.15, 0.018, 0.055, 0.07, S)
        console(P, x + q * w / 2, H + 0.26, 0.11, 0.36, 0.17)
    P.box((0, H, 0), (W, H + 0.1, 0.055), S, BACK)
    P.box((-w, H + 0.1, 0), (W + w, H + 0.26, 0.04), S, BACK)
    x0, x1, y, d, hh = -w - 0.1, W + w + 0.1, H + 0.26, 0.24, 0.36                                    # pediment: cornice, two rakes, a field
    hood_cap(P, x0, x1, y, d, h=0.1)
    c = (x0 + x1) / 2
    P.face([(x0 + 0.05, y + 0.1, 0.05), (x1 - 0.05, y + 0.1, 0.05), (c, y + 0.1 + hh, 0.05)], S, (0, 0, 1))
    prof = [(0, 0), (d * 0.55, 0.0), (d * 0.62, 0.035), (d * 0.95, 0.045), (d, 0.075), (d, 0.1), (0, 0.115)] if P.near else [(0, 0), (d * 0.6, 0), (d, 0.05), (d, 0.1), (0, 0.1)]
    P.loft([[(x, yy + dy, zz) for zz, dy in prof] for x, yy in ((x0, y + 0.1), (c, y + 0.1 + hh), (x1, y + 0.1))], S)
    if P.near:                                                                                    # a wreath in the field
        k = 12
        ring = [(c + 0.075 * math.cos(2 * math.pi * i / k), y + 0.24 + 0.075 * math.sin(2 * math.pi * i / k), 0.06) for i in range(k + 1)]
        P.sweep(ring, 0.018, S, 5)
    b0, b1, zb = -0.1, W + 0.1, 0.19                                                              # the balustrade at its foot
    P.box((b0 - 0.05, -0.16, 0), (b1 + 0.05, 0.0, zb + 0.05), S, BACK)
    P.box((b0 - 0.05, 0.68, 0.04), (b1 + 0.05, 0.8, zb + 0.05), S)
    for x in (b0, b1 - 0.12):
        P.box((x, 0, 0.02), (x + 0.12, 0.68, zb + 0.03), S, ('y-', 'y+'))
    k = 6
    for i in range(k):
        x = b0 + 0.12 + (b1 - b0 - 0.24) * (i + 0.5) / k
        if P.near:
            P.lathe([(0.05, 0.0), (0.05, 0.05), (0.028, 0.08), (0.052, 0.22), (0.05, 0.3), (0.026, 0.46), (0.03, 0.56), (0.046, 0.6), (0.046, 0.68)], S, 5,
                    c=(x, 0.13), caps=(False, False))
        else:
            P.box((x - 0.04, 0, 0.09), (x + 0.04, 0.68, 0.17), S, ('y-', 'y+', 'z-'))
    for x in (0.05, W - 0.17):
        console(P, x + 0.06, -0.16, 0.12, 0.26, 0.2)
    return P, e


# ------------------------------------------------------------------ Victorian
def gable(lod):
    """A wooden house's window under a small gable: a shingled field with a sunburst, turned colonnettes for a casing,
    small coloured lights across the upper sash, a panelled apron under the sill (Queen Anne)."""
    W, H, r = 0.95, 2.2, 0.12
    e = ex('window', 'a design of FACADE.VICTORIAN openings', 1900, W, H, (0.12, 0.12), (0.2, 0.3), (0.7, 1.3), (1.7, 2.7), r)
    P = Parts(lod)
    if lod == 'far':
        return None, e
    T = 'Timber'
    reveal(P, 0, 0, W, H, r, T)
    hung(P, W, H, r + 0.01, brickmould=False)
    if P.near:                                                                                    # the upper sash's border of small lights
        z, y0, y1 = -r + 0.09, H - 0.36, H - 0.12
        P.box((0.11, y0 - 0.01, z), (W - 0.11, y0 + 0.01, z + 0.02), T, BACK, bev=0)
        for i in range(1, 6):
            x = 0.115 + (W - 0.23) * i / 6
            P.box((x - 0.008, y0, z), (x + 0.008, y1, z + 0.02), T, BACK, bev=0)
    for q, x in ((-1, 0), (1, W)):
        a, b = sorted((x, x + q * 0.13))
        P.box((a, -0.02, 0), (b, H + 0.08, 0.03), T, BACK)
        c = x + q * 0.065
        if P.near:
            P.box((c - 0.055, -0.02, 0.03), (c + 0.055, 0.22, 0.075), T, BACK)
            P.lathe([(0.04, 0.22), (0.045, 0.25), (0.03, 0.29), (0.042, 0.42), (0.03, 0.55), (0.03, H - 0.5), (0.042, H - 0.36), (0.03, H - 0.24),
                     (0.045, H - 0.2), (0.04, H - 0.17)], T, 5, c=(c, 0.05), caps=(False, False))
            P.box((c - 0.055, H - 0.17, 0.03), (c + 0.055, H + 0.08, 0.075), T, BACK)
        else:
            P.box((c - 0.035, -0.02, 0.03), (c + 0.035, H + 0.08, 0.07), T, BACK)
    P.box((0, H, 0), (W, H + 0.08, 0.03), T, BACK)
    x0, x1, y, hh = -0.3, W + 0.3, H + 0.08, 0.3
    c = W / 2
    hood_cap(P, x0 + 0.05, x1 - 0.05, y, 0.16, T, 0.09)
    y += 0.09
    P.face([(x0 + 0.06, y, 0.06), (x1 - 0.06, y, 0.06), (c, y + hh - 0.02, 0.06)], T, (0, 0, 1))
    prof = [(0, 0), (0.17, 0.0), (0.2, 0.03), (0.2, 0.075), (0, 0.085)]
    P.loft([[(x, yy + dy, zz) for zz, dy in prof] for x, yy in ((x0, y - 0.02), (c, y + hh), (x1, y - 0.02))], T)
    if P.near:                                                                                    # sunburst: a half boss and rays
        for i in range(9):
            a = math.pi * (i + 0.5) / 9
            u, v = (math.cos(a), math.sin(a)), (-math.sin(a), math.cos(a))
            lim = min(0.4, 0.88 / max(1e-3, abs(u[0]) / ((x1 - x0) / 2 - 0.08) + u[1] / (hh - 0.06)))
            q = [(c + u[0] * 0.09 + v[0] * 0.008, y + 0.01 + u[1] * 0.09 + v[1] * 0.008), (c + u[0] * lim + v[0] * 0.022, y + 0.01 + u[1] * lim + v[1] * 0.022),
                 (c + u[0] * lim - v[0] * 0.022, y + 0.01 + u[1] * lim - v[1] * 0.022), (c + u[0] * 0.09 - v[0] * 0.008, y + 0.01 + u[1] * 0.09 - v[1] * 0.008)]
            if min(p[1] for p in q) > y:
                P.loft([[(px, py, 0.06) for px, py in q], [(px, py, 0.078) for px, py in q]], T, caps=(False, True))
        P.ext_z([(c + 0.08, y)] + [(c + 0.08 * math.cos(math.radians(a)), y + 0.08 * math.sin(math.radians(a))) for a in range(30, 181, 30)], 0.06, 0.09, T)
    P.box((-0.16, -0.09, -0.02), (W + 0.16, 0, 0.1), T, BACK)                                       # sill, apron
    P.box((-0.1, -0.3, 0), (W + 0.1, -0.09, 0.025), T, BACK)
    if P.near:
        k = 3
        for i in range(k):
            a, b = -0.1 + (W + 0.2) * i / k + 0.04, -0.1 + (W + 0.2) * (i + 1) / k - 0.04
            P.box((a, -0.26, 0.025), (b, -0.13, 0.04), T, BACK, bev=0.008)
        P.ext_x([(0, -0.32), (0.03, -0.32), (0.055, -0.3), (0.055, -0.285), (0, -0.275)], -0.12, W + 0.12, T)
    return P, e


# ------------------------------------------------------------------ modern
def box_frame(lod):
    """A window in a deep projecting metal box, one large light and a narrow vent beside it: the punched openings of a
    contemporary block. Its box throws a shadow on the wall."""
    W, H, r, o = 2.0, 2.0, 0.14, 0.32
    e = ex('window', 'a design of FACADE.PUNCHED / OFFICE_MODERN openings (modern)', 500, W, H, (0.5, 0.1), (0.1, 0.1),
           (1.2, 3.4), (1.2, 2.8), r, out=o)
    P = Parts(lod)
    if lod == 'far':
        return None, e
    A, M, z, t = 'Aluminium', 'PaintedMetal', -r + 0.04, 0.045
    reveal(P, 0, 0, W, H, r, M)
    pane(P, 0, 0, W, H, z - 0.01)
    P.frame(0, 0, W, H, 0.05, z - 0.03, z + 0.03, 'DarkMetal', skip=BACK)
    P.box((0.45, 0.05, z - 0.03), (0.5, H - 0.05, z + 0.03), 'DarkMetal', BACK)
    a, b = (-t, -t), (W + t, H + t)
    P.box((a[0], a[1], 0), (b[0], 0, o), M, BACK)                                                  # the box: four plates
    P.box((a[0], H, 0), (b[0], b[1], o), M, BACK)
    P.box((a[0], 0, 0), (0, H, o), M, ('z-', 'y-', 'y+'))
    P.box((W, 0, 0), (b[0], H, o), M, ('z-', 'y-', 'y+'))
    if P.near:
        P.frame(0.05, 0.05, 0.45, H - 0.05, 0.035, z + 0.03, z + 0.055, 'DarkMetal', skip=BACK)     # the vent's leaf
        P.box((0.385, H * 0.45, z + 0.055), (0.41, H * 0.45 + 0.14, z + 0.09), A)                    # its handle
        P.frame(a[0] - 0.012, a[1] - 0.012, b[0] + 0.012, b[1] + 0.012, 0.012, 0, 0.012, 'DarkMetal', skip=BACK)   # the seal at the wall
        for x in (W * 0.3, W * 0.7):                                                                # drip slots
            P.box((x - 0.06, a[1] - 0.002, o - 0.06), (x + 0.06, a[1], o - 0.045), 'DarkMetal')
        P.frame(a[0], a[1], b[0], b[1], 0.008, o, o + 0.006, A, skip=BACK)
    return P, e


def fins(lod):
    """A modern office window behind vertical blades: three lights in aluminium, five 0.3 m fins on a head and a sill
    rail in front of them."""
    W, H, r, o = 3.0, 2.4, 0.14, 0.36
    e = ex('window', 'a design of FACADE.OFFICE_MODERN / PUNCHED openings (modern)', 650, W, H, (0.1, 0.1), (0.1, 0.1),
           (1.4, 3.6), (1.2, 3.0), r, out=o)
    P = Parts(lod)
    if lod == 'far':
        return None, e
    A, z = 'Aluminium', -r + 0.04
    reveal(P, 0, 0, W, H, r, 'Concrete')
    pane(P, 0, 0, W, H, z - 0.01)
    P.frame(0, 0, W, H, 0.05, z - 0.03, z + 0.04, A, skip=BACK)
    for i in (1, 2):
        x = W * i / 3
        P.box((x - 0.025, 0.05, z - 0.03), (x + 0.025, H - 0.05, z + 0.04), A, BACK)
    P.box((-0.06, H + 0.02, 0), (W + 0.06, H + 0.1, o), 'PaintedMetal', BACK)                       # head shelf, sill rail
    P.box((-0.06, -0.1, 0), (W + 0.06, -0.03, o - 0.06), 'PaintedMetal', BACK)
    k = 5
    for i in range(k):
        x = W * i / (k - 1)
        if P.near:
            P.ext_y([(x - 0.018, 0.07), (x + 0.018, 0.07), (x + 0.018, o - 0.05), (x + 0.008, o - 0.03), (x - 0.008, o - 0.03), (x - 0.018, o - 0.05)],
                    -0.03, H + 0.02, 'PaintedMetal', caps=(False, False))
            for y in (0.0, H - 0.05):
                P.box((x - 0.035, y, 0.05), (x + 0.035, y + 0.05, 0.09), 'DarkMetal')
        else:
            P.box((x - 0.025, -0.03, 0.07), (x + 0.025, H + 0.02, o - 0.03), 'PaintedMetal', ('y-', 'y+'))
    return P, e


def french_door(lod):
    """A pair of glazed doors, three lights a leaf, under a transom, a bellied iron guard across them on the wall: flats
    of the 1920s and their revivals."""
    W, H, r = 1.55, 2.6, 0.14
    e = ex('window', 'a design of FACADE.MODERN_RES openings', 2300, W, H, (0.12, 0.12), (1.1, 0.5), (1.15, 2.2), (2.1, 2.95), r, out=0.3)
    P = Parts(lod)
    if lod == 'far':
        return None, e
    T, M, z, tb = 'Timber', 'DarkMetal', -r + 0.06, H - 0.48
    reveal(P, 0, 0, W, H, r, 'Stone')
    P.frame(0, 0, W, H, FR_W, z - 0.05, z + 0.05, T, skip=BACK)
    P.box((FR_W, tb, z - 0.03), (W - FR_W, tb + 0.07, z + 0.05), T, BACK)
    if P.near:
        for x0, x1 in ((FR_W, W / 2), (W / 2, W - FR_W)):
            sash(P, x0, 0.03, x1, tb, z, w=0.075, ny=3, b=0.28)
            P.box((x0 + 0.12, 0.09, z + 0.025), (x1 - 0.12, 0.25, z + 0.036), T, BACK, bev=0.006)
        sash(P, FR_W, tb + 0.07, W - FR_W, H - FR_W, z, w=0.045, nx=4)
        P.tube((W / 2 + 0.045, 1.0, z + 0.03), (W / 2 + 0.045, 1.0, z + 0.07), 0.01, M, 6)
        P.tube((W / 2 + 0.045, 1.0, z + 0.07), (W / 2 + 0.14, 0.99, z + 0.07), 0.01, M, 6)
    else:
        pane(P, 0, 0, W, H, z)
        P.box((W / 2 - 0.07, FR_W, z), (W / 2 + 0.07, tb, z + 0.03), T, BACK)
        P.box((FR_W, FR_W, z), (W - FR_W, 0.3, z + 0.03), T, BACK)
    P.box((-0.08, H, 0), (W + 0.08, H + 0.18, 0.05), 'Stone', BACK)
    P.box((-0.1, -0.1, -0.02), (W + 0.1, 0.0, 0.1), 'Stone', BACK)
    zb = 0.12                                                                                     # the guard: a flat frame, bellied pickets
    for y in (0.08, 0.96, 1.05):
        P.box((-0.06, y, zb - 0.012), (W + 0.06, y + (0.03 if P.near or y > 1 else 0.035), zb + 0.012), M)
        for x in (-0.06, W + 0.02):
            P.box((x, y, 0), (x + 0.04, y + 0.03, zb), M, BACK)
    k = 13 if P.near else 6
    for i in range(k):
        x = (i + 0.5) * W / k
        if P.near:
            P.sweep([(x, 0.1, zb), (x, 0.2, zb + 0.05), (x, 0.34, zb + 0.125), (x, 0.48, zb + 0.12), (x, 0.66, zb + 0.04), (x, 0.82, zb), (x, 0.97, zb)], 0.0085, M, 5)
        else:
            P.loft([[(x - 0.018, y, zz - 0.01), (x + 0.018, y, zz - 0.01), (x + 0.018, y, zz + 0.012), (x - 0.018, y, zz + 0.012)]
                    for y, zz in ((0.1, zb), (0.4, zb + 0.12), (0.96, zb))], M, caps=(False, False))
    if P.near:
        for i in range(k - 1):                                                                    # rings between the top bars
            x = (i + 1) * W / k
            P.sweep([(x + 0.026 * math.cos(2 * math.pi * j / 6), 1.02 + 0.026 * math.sin(2 * math.pi * j / 6), zb) for j in range(7)], 0.006, M, 3)
    return P, e


def res_panel(lod):
    """A contemporary flat's window: one large light, a narrow opening one, a boarded timber panel beside them, a thin
    metal band round the lot."""
    W, H, r, pw = 3.0, 2.6, 0.12, 0.72
    e = ex('window', 'a design of FACADE.MODERN_RES openings', 700, W, H, (pw + 0.08, 0.7), (0.1, 0.1), (2.2, 3.5), (2.1, 2.95), r)
    P = Parts(lod)
    if lod == 'far':
        return None, e
    M, z = 'DarkMetal', -r + 0.05
    reveal(P, 0, 0, W, H, r, M)
    pane(P, pw, 0, W, H, z - 0.01)
    k = 6 if P.near else 1                                                                        # the boards, 3 cm behind the face
    for i in range(k):
        a, b = pw * i / k, pw * (i + 1) / k
        P.box((a + (0.004 if P.near else 0), 0, z - 0.04), (b - (0.004 if P.near else 0), H, -0.03), 'Timber', ('z-', 'y-', 'y+'), bev=0.004 if P.near else 0)
    if P.near:
        P.face([(0, 0, z - 0.03), (pw, 0, z - 0.03), (pw, H, z - 0.03), (0, H, z - 0.03)], M, (0, 0, 1))
    P.frame(pw, 0, W, H, 0.05, z - 0.03, z + 0.03, M, skip=BACK)
    x = W - 0.62
    P.box((x - 0.025, 0.05, z - 0.03), (x + 0.025, H - 0.05, z + 0.03), M, BACK)
    P.box((pw + 0.05, 0.62, z - 0.03), (x - 0.025, 0.66, z + 0.03), M, BACK)
    P.frame(-0.05, -0.05, W + 0.05, H + 0.05, 0.05, 0, 0.06, 'PaintedMetal', skip=BACK)
    if P.near:
        P.frame(x + 0.025, 0.05, W - 0.05, H - 0.05, 0.035, z + 0.03, z + 0.05, M, skip=BACK)
        P.box((x + 0.035, 1.0, z + 0.05), (x + 0.06, 1.16, z + 0.09), 'Aluminium')
        for y in (0.4, 0.85, 1.0):                                                               # a guard on the opening light
            P.tube((x, y, z + 0.09), (W - 0.02, y, z + 0.09), 0.009, 'Aluminium', 6)
    return P, e


def ribbon_shade(lod):
    """win-ribbon with a sunshade: four blades on brackets 0.6 out over the glass, slim caps on the mullions. Modules
    butt end to end."""
    W, H, r, o = 3.0, 1.9, 0.14, 0.62
    e = ex('run', 'a design of FACADE.RIBBON (one per floor run)', 700, W, H, (0.03, 0.03), (0.05, 0.05), (2.0, 4.0), (1.4, 2.4), r, out=o)
    P = Parts(lod)
    if lod == 'far':
        return None, e
    A, z = 'Aluminium', -r + 0.04
    P.face([(0, 0, 0), (W, 0, 0), (W, 0, -r), (0, 0, -r)], 'Concrete', (0, 1, 0))
    P.face([(0, H, 0), (W, H, 0), (W, H, -r), (0, H, -r)], 'Concrete', (0, -1, 0))
    pane(P, 0, 0, W, H, z - 0.01)
    P.box((0, 0, z - 0.03), (W, 0.06, z + 0.04), A, ('x-', 'x+', 'z-'))
    P.box((0, H - 0.06, z - 0.03), (W, H, z + 0.04), A, ('x-', 'x+', 'z-'))
    for x in (0.0, W / 3, 2 * W / 3):
        P.box((x, 0.06, z - 0.03), (x + 0.045, H - 0.06, z + 0.1), A, BACK)
    y = H + 0.06
    for k in range(4 if P.near else 3):
        zz = 0.12 + (o - 0.16) * k / (3 if P.near else 2)
        if P.near:
            P.ext_x([(zz - 0.055, y + 0.05), (zz, y + 0.012), (zz + 0.06, y - 0.02), (zz + 0.06, y - 0.005), (zz, y + 0.03), (zz - 0.05, y + 0.062)], 0, W, 'PaintedMetal', caps=(False, False))
        else:
            P.ext_x([(zz - 0.07, y + 0.05), (zz + 0.07, y - 0.02), (zz + 0.07, y + 0.012), (zz - 0.07, y + 0.08)], 0, W, 'PaintedMetal', caps=(False, False))
    for x in (0.02, W / 2):
        P.ext_x([(0, y - 0.1), (0.05, y - 0.09), (o, y - 0.02), (o, y + 0.05), (0, y + 0.09)], x, x + (0.018 if P.near else 0.03), 'PaintedMetal')
        if P.near:
            P.box((x - 0.04, y - 0.14, 0), (x + 0.058, y + 0.13, 0.012), 'PaintedMetal', BACK)
    return P, e


PIECES = [
    ('win-hooded', hooded, (300, 0)),
    ('win-segmental', segmental, (250, 0)),
    ('win-eared', eared, (330, 0)),
    ('win-georgian', georgian, (300, 0)),
    ('win-tripartite', tripartite, (330, 0)),
    ('win-casement', casement, (300, 0)),
    ('win-arched-stone', arched_stone, (600, 0)),
    ('win-pedimented', pedimented, (600, 0)),
    ('win-gable', gable, (420, 0)),
    ('win-box-frame', box_frame, (200, 0)),
    ('win-fins', fins, (300, 0)),
    ('win-french-door', french_door, (420, 0)),
    ('win-res-panel', res_panel, (250, 0)),
    ('win-ribbon-shade', ribbon_shade, (250, 0)),
]
