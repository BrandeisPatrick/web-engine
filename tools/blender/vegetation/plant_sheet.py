# A city's plant sheet: every leaf, frond, flower and bark strip its trees and planting wear, modelled and rendered in
# Blender (one command rebuilds the picture from nothing; a minute or two of Cycles on four cores):
#
#   python -m venv venv && venv/bin/pip install bpy==5.3.1
#   venv/bin/python tools/blender/vegetation/plant_sheet.py -- --set miami [--out samples/public/miami/plants/sheet.webp] [--spp 16]
#   venv/bin/python tools/blender/vegetation/plant_sheet.py -- --set north        (Chicago and New York)
#
# One 2048 x 2048 sheet is the engine's whole vegetation atlas, texel for texel (src/world/VegTextures.js SHEET_REGIONS,
# the same rectangles as RECT below: change both):
#   t0 .. t5  560 px  six branches. A branch's stem enters at the bottom centre and runs straight up; its seven sprays each
#                     stay inside a kite of their own (SPRAYS, the same table as LEAF_SPRAYS in VegTextures.js), so the
#                     far level draws the tile as one card and the near level each spray as a card of its own. A fan palm's
#                     tile is one leaf
#   frond     1560 x 420  a palm's feather frond, its foot on the left
#   leaflet   128 x 420   four opaque strips of 32 px: a fresh leaflet, a deep one, a dead one, a royal palm's green shaft
#   s0 .. s3  420 px  planting: s0 and s1 flowering shrubs, s2 a clipped hedge's face, s3 grass
#   b0 .. b3  136 x 1000  bark, unrolled: the left edge continues the right one, the top is the trunk's foot
#
# Colour is close to albedo (the engine lights the card again): a white sky and a soft sun from above bake only the
# shading inside a cluster, leaf over leaf. A leaf is a mesh with its species' outline, a fold along the midrib, a droop
# and its own tint; its veins are a texture along it. Compound leaves (locust, gumbo limbo, poinciana) are built leaflet
# by leaflet. Barks are height fields shaded by their own relief, since no sun suits every side of a trunk.
import bpy, math, random, sys, os, tempfile
import numpy as np

argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
arg = lambda k, d: argv[argv.index(k) + 1] if k in argv else d
SET = arg('--set', 'miami')
HERE = os.path.dirname(os.path.abspath(__file__))
OUT = arg('--out', os.path.normpath(os.path.join(HERE, '../../../samples/public', {'miami': 'miami', 'north': 'nyc'}[SET], 'plants/sheet.webp')))
PX = 2048
RECT = {**{f't{i}': (12 + 572 * (i % 3), 12 + 572 * (i // 3), 560, 560) for i in range(6)}, 'frond': (12, 1160, 1560, 420), 'leaflet': (1588, 1160, 128, 420),
        **{f's{i}': (12 + 428 * i, 1596, 420, 420) for i in range(4)}, **{f'b{i}': (1740 + 152 * (i % 2), 12 + 1024 * (i // 2), 136, 1000) for i in range(4)}}
KITE = .52
SPRAYS = [(.523, -.011, .456, .15), (.495, 1.102, .538, .18), (.456, -1.04, .55, .179), (.304, 1.069, .32, .098),
          (.265, -1.192, .393, .125), (.134, 1.386, .487, .157), (.152, -1.687, .332, .106)]
lin = lambda c: np.asarray(c, float) ** 2.2
hv = lambda a: np.array((-math.sin(a), math.cos(a), 0.))   # heading a in the sheet's plane: 0 up, positive turns left
Z = np.array((0., 0., 1.))
unit = lambda v: v / (np.linalg.norm(v) + 1e-12)

# ------------------------------------------------------------------ one mesh for the whole sheet
V, F, UV, T = [], [], [], []  # vertices, faces, a uv and a tint a vertex
N = [0]
def grid(rows, uvs, tint):
    """rows: a list of (k, 3) arrays, joined as a strip of quads; uvs: the same with (k, 2)."""
    k = len(rows[0]); b = N[0]
    V.append(np.concatenate(rows)); UV.append(np.concatenate(uvs)); T.append(np.broadcast_to(np.asarray(tint, float), (k * len(rows), 3)))
    i = (b + np.arange(len(rows) - 1)[:, None] * k + np.arange(k - 1)[None, :]).ravel()
    F.append(np.stack([i, i + 1, i + k + 1, i + k], 1)); N[0] += k * len(rows)

# the texture's columns: 0 a feather-veined leaf, 1 a palm leaflet (parallel veins), 2 plain
def blade(base, d, up, L, out, tint, col=0, fold=.3, droop=.15, sway=0., wmax=None):
    """A leaf from `base` along d (unit), its face to `up`; out: rows of (s along it, half-width, s of the midrib)."""
    side = np.cross(d, up); out = np.asarray(out, float); s, w, m = out[:, 0], out[:, 1], out[:, 2]
    at = lambda q: base + d * (L * q)[:, None] - Z * (droop * L * q * q)[:, None] + side * (sway * L * q * q)[:, None]
    mid, edge, wm = at(m), at(s), wmax or w.max() + 1e-6
    lf = edge - side * (w * L)[:, None] + up * (fold * w * L)[:, None]; rt = edge + side * (w * L)[:, None] + up * (fold * w * L)[:, None]
    P = np.stack([lf, mid, mid, rt], 1); x = np.stack([-w / wm, 0 * w, 0 * w, w / wm], 1)
    uv = np.stack([(col + .5 + .47 * x) / 3, np.stack([s, m, m, s], 1) * .98 + .01], 2)
    k, b = len(s), N[0]
    V.append(P.reshape(-1, 3)); UV.append(uv.reshape(-1, 2)); T.append(np.broadcast_to(np.maximum(np.asarray(tint, float), 0), (4 * k, 3)))
    i = b + 4 * np.arange(k - 1)
    F.append(np.concatenate([np.stack([i + j, i + j + 1, i + j + 5, i + j + 4], 1) for j in (0, 2)])); N[0] += 4 * k

def twig(p, a, length, r0, r1, tint, rnd, rise=0., wander=1., sides=5):
    """A shoot from p along heading a, kinked at its nodes; returns its points and headings."""
    n = max(2, round(length / 14)); bend = rnd.uniform(-.3, .3) * wander / n; pts, hs = [p], [a]
    for i in range(n):
        a += bend + .08 * wander * (1 if i % 2 else -1) * rnd.uniform(.3, 1)
        p = p + hv(a) * (length / n) + Z * (rise / n); pts.append(p); hs.append(a)
    ang = np.linspace(0, 2 * math.pi, sides + 1); rows, uvs = [], []
    for k, q in enumerate(pts):
        s, r = np.cross(hv(hs[k]), Z), r0 + (r1 - r0) * k / n
        rows.append(q + (np.cos(ang)[:, None] * s + np.sin(ang)[:, None] * Z) * r); uvs.append(np.stack([np.full(sides + 1, 2.5 / 3), np.full(sides + 1, .5)], 1))
    grid(rows, uvs, lin(tint) * rnd.uniform(.8, 1.2))
    return pts, hs

def along(sh, t):
    pts, hs = sh; f = min(max(t, 0), 1) * (len(pts) - 1); i = min(len(pts) - 2, int(f))
    return pts[i] + (pts[i + 1] - pts[i]) * (f - i), hs[i + 1]

def turned(a, e, roll):
    """Direction at heading a, e out of the plane, and the face's normal rolled about it."""
    d = hv(a) * math.cos(e) + Z * math.sin(e); u = Z * math.cos(e) - hv(a) * math.sin(e)
    return d, u * math.cos(roll) + np.cross(d, u) * math.sin(roll)

# ------------------------------------------------------------------ leaf outlines: (s, half-width, s of the midrib), of the leaf's length
O = lambda *r: [(q[0], q[1], q[2] if len(q) > 2 else q[0]) for q in r]
OVAL = O((0, .012), (.07, .014), (.14, .07), (.28, .15), (.46, .19), (.64, .175), (.8, .12), (.92, .055), (1, .006))
LONG = O((0, .012), (.06, .013), (.14, .055), (.3, .11), (.5, .135), (.68, .125), (.84, .085), (.95, .035), (1, .005))
ROUND = O((0, .02), (.05, .06), (.08, .26), (.18, .43), (.34, .52), (.52, .53), (.7, .47), (.85, .33), (.95, .16), (1, .03))
HEART = O((0, .012), (.18, .012), (.13, .16, .18), (.16, .33, .2), (.3, .42), (.48, .4), (.66, .29), (.82, .15), (.93, .05), (1, .006))
ELM = O((0, .012), (.08, .014), (.12, .1), (.2, .17), (.24, .16), (.34, .23), (.38, .215), (.5, .245), (.54, .225), (.66, .2), (.7, .17), (.82, .11), (.92, .05), (1, .005))
PINOAK = O((0, .01), (.14, .011), (.2, .06), (.24, .25, .2), (.27, .22, .23), (.31, .05), (.42, .06), (.52, .37, .44), (.56, .32, .47), (.52, .06), (.64, .055), (.76, .3, .67), (.79, .24, .69), (.75, .06), (.84, .06), (.92, .13, .86), (.91, .04), (1, .006))
PLANE = O((0, .012), (.2, .013), (.15, .11, .2), (.17, .3, .21), (.26, .34, .24), (.29, .29, .27), (.36, .33, .3), (.52, .55, .36), (.58, .49, .4), (.55, .3, .45), (.52, .16, .5), (.63, .2, .58), (.74, .19, .68), (.86, .1, .82), (1, .006))
FAN = O((0, .01), (.42, .012), (.55, .16, .46), (.68, .36, .5), (.8, .5, .56), (.9, .5, .66), (.94, .38, .74), (.98, .2, .82), (.99, .06, .86), (.9, .008, .9))
PETAL = O((0, .06), (.2, .16), (.45, .34), (.7, .42), (.88, .34), (1, .1))
BRACT = O((0, .03), (.12, .24), (.35, .38), (.6, .32), (.82, .17), (1, .01))
LEAFLET = O((0, .02), (.12, .035), (.4, .05), (.7, .04), (.9, .018), (1, .002))

# a branch tile's species: L the leaf's length (px of the tile's 560), out its outlines, col / back the blade and its underside
# (sRGB), inter the spacing of leaves along a shoot (px), spread the angles they stand off it at, every the spacing of side
# shoots; compound: pairs of leaflets on a leaf's rachis, twice: the rachis carries smaller rachises
TREES = {
    'miami': [
        dict(name='live oak', L=21, out=[LONG, OVAL], col=(.27, .40, .17), back=(.50, .56, .42), twig=(.33, .29, .25), inter=4.6, every=20, fold=.35, droop=.1, tip=4, young=(.40, .52, .22)),
        dict(name='gumbo limbo', compound=3, L=62, leaflet=28, out=[OVAL], col=(.31, .48, .17), back=(.45, .58, .33), twig=(.46, .30, .20), inter=15, every=48, fold=.25, droop=.18, tip=3, young=(.45, .6, .24)),
        dict(name='laurel fig', L=27, out=[OVAL], col=(.20, .37, .14), back=(.42, .54, .30), twig=(.44, .40, .33), inter=5.6, every=25, fold=.18, droop=.14, tip=4, young=(.42, .58, .2)),
        dict(name='sea grape', L=52, out=[ROUND], col=(.32, .46, .21), back=(.45, .55, .33), vein=(.62, .24, .18), twig=(.45, .36, .28), inter=17, every=66, fold=.1, droop=.05, tip=3, young=(.55, .38, .22)),
        dict(name='royal poinciana', compound=11, twice=True, L=92, leaflet=8, out=[OVAL], col=(.34, .53, .18), back=(.45, .6, .3), twig=(.40, .35, .29), inter=20, every=70, fold=.1, droop=.1, tip=3, young=(.45, .62, .24), bloom=(.86, .16, .06)),
        dict(name='cabbage palm', fan=True, col=(.30, .44, .20), back=(.44, .55, .34)),
    ],
    'north': [
        dict(name='honey locust', compound=11, L=62, leaflet=11, out=[OVAL], col=(.37, .53, .18), back=(.5, .62, .33), twig=(.33, .28, .22), inter=9, every=34, fold=.1, droop=.12, tip=3, young=(.52, .64, .24)),
        dict(name='London plane', L=50, out=[PLANE], col=(.33, .49, .18), back=(.50, .59, .37), twig=(.40, .35, .26), inter=13, every=48, fold=.14, droop=.12, tip=3, young=(.45, .58, .25)),
        dict(name='pin oak', L=42, out=[PINOAK], col=(.24, .42, .15), back=(.42, .55, .28), twig=(.30, .25, .20), inter=7.5, every=34, fold=.14, droop=.14, tip=4, young=(.38, .53, .2)),
        dict(name='linden', L=32, out=[HEART], col=(.26, .45, .17), back=(.46, .59, .36), twig=(.33, .28, .22), inter=9, every=31, fold=.16, droop=.2, tip=3, young=(.42, .57, .24)),
        dict(name='ginkgo', L=27, out=[FAN], col=(.38, .55, .20), back=(.48, .62, .30), twig=(.42, .38, .32), inter=5.5, every=36, fold=.05, droop=.1, tip=6, young=(.48, .63, .25), wide=2.2),
        dict(name='elm', L=30, out=[ELM], col=(.26, .43, .17), back=(.44, .55, .32), twig=(.31, .26, .21), inter=7, every=27, fold=.25, droop=.14, tip=3, young=(.4, .55, .22), flat=.2),
    ],
}[SET]
SHRUBS = {
    'miami': [
        dict(name='hibiscus', L=44, out=[ELM], col=(.19, .37, .13), back=(.36, .5, .25), twig=(.4, .34, .26), n=520, flower='hibiscus', fcol=[(.80, .07, .07), (.84, .14, .09), (.88, .34, .27)], flowers=8),
        dict(name='bougainvillea', L=26, out=[HEART], col=(.25, .43, .16), back=(.4, .53, .28), twig=(.42, .34, .26), n=420, flower='bract', fcol=[(.78, .08, .42), (.86, .14, .5), (.70, .06, .40)], flowers=72),
        dict(name='cocoplum hedge', L=26, out=[ROUND, OVAL], col=(.21, .39, .14), back=(.38, .5, .24), twig=(.4, .32, .24), n=1700, face=True, young=(.52, .36, .2)),
        dict(name='fountain grass', grass=True, col=(.36, .48, .18), dry=(.68, .58, .36), n=210, plume=(.66, .42, .44), plumes=16),
    ],
    'north': [
        dict(name='hydrangea', L=46, out=[ELM], col=(.25, .43, .17), back=(.42, .55, .3), twig=(.42, .36, .27), n=430, flower='head', fcol=[(.62, .68, .86), (.86, .84, .9), (.78, .62, .82)], flowers=9),
        dict(name='bed of salvia and coneflowers', bed=True, L=30, out=[LONG], col=(.28, .44, .19), back=(.42, .54, .3), twig=(.33, .42, .2), n=600, fcol=[(.36, .2, .62), (.92, .66, .1), (.42, .26, .68), (.8, .3, .5)], flowers=34),
        dict(name='privet hedge', L=20, out=[OVAL], col=(.24, .41, .16), back=(.42, .54, .28), twig=(.38, .32, .25), n=2600, face=True, young=(.45, .58, .22)),
        dict(name='feather reed grass', grass=True, col=(.35, .47, .2), dry=(.74, .64, .42), n=230, plume=(.76, .64, .44), plumes=22),
    ],
}[SET]

def tint_of(S, z, rnd, young=0.):
    """A leaf's colour (linear): deep ones darker, a few worn, its own value and hue."""
    c = lin(S['back'] if z == 'back' else S['col']); c = c + (lin(S.get('young', S['col'])) - c) * young
    h = rnd.gauss(0, 1); c = c * math.exp(rnd.gauss(0, .2)) * np.array((1 + .09 * h, 1 + .02 * h, 1 - .12 * h)); q = rnd.random()
    return c * (2.0, 1.45, .5) if q < .008 else c * (1.7, .85, .5) if q < .014 else c

def leaf(S, base, a, rnd, inside, shade=1., young=0.):
    L = S['L'] * rnd.uniform(.72, 1.15)
    if not all(inside(base + hv(a + b) * L * f) for b, f in ((0, 1), (.3, .62), (-.3, .62))): return
    if S.get('compound'): return compound(S, base, a, L, rnd, shade, young)
    fl = S.get('flat', .36); d, up = turned(a, rnd.gauss(0, fl), rnd.gauss(0, fl * 1.25) + (math.pi if rnd.random() < .06 else 0))
    back = up[2] < 0
    blade(base + Z * rnd.uniform(-3, 3), d, up, L, rnd.choice(S['out']), tint_of(S, 'back' if back else '', rnd, young) * shade, fold=S['fold'] * rnd.uniform(.3, 1.4) if 'fold' in S else .2, droop=S.get('droop', .1) * rnd.uniform(.2, 1.8), sway=rnd.gauss(0, .06))

def compound(S, base, a, L, rnd, shade, young):
    """A rachis with pairs of leaflets (twice: with pairs of smaller such leaves)."""
    n, e, c0 = S['compound'], rnd.gauss(0, .22), tint_of(S, '', rnd, young) * shade
    tw = lin(S['col']) * .8 * shade
    def rachis(p, h, ln, pairs, l, w):
        bend = rnd.uniform(-.25, .25)
        P = [p + hv(h + bend * t) * (ln * t) + Z * (math.sin(e) * ln * t - .1 * ln * t * t) for t in np.linspace(0, 1, 5)]
        s = np.cross(hv(h), Z); grid([np.stack([q - s * w, q + s * w]) for q in P], [np.full((2, 2), (2.5 / 3, .5))] * 5, tw)
        for i in range(pairs):
            t = .16 + .84 * i / max(1, pairs - 1); q = p + hv(h + bend * t) * (ln * t) + Z * (math.sin(e) * ln * t - .1 * ln * t * t + 1.5)
            for sd in (-1, 1):
                size = l * (.6 + .4 * math.sin(math.pi * min(1, t * .8 + .15)))
                yield q, h + bend * t + sd * (1.25 - .35 * t) + rnd.gauss(0, .08), size
        yield p + hv(h + bend) * ln, h + bend, l
    lf = lambda q, h, l: blade(q, *turned(h, rnd.gauss(0, .25) + e, rnd.gauss(0, .35)), l * rnd.uniform(.85, 1.15), S['out'][0], c0 * math.exp(rnd.gauss(0, .1)), fold=.2, droop=.12)
    if S.get('twice'):
        for q, h, l in list(rachis(base, a, L, S['compound'] // 2 + 1, L * .34, .7)):
            for r in rachis(q, h, l, S['compound'] - 2, S['leaflet'], .35): lf(*r)
    else:
        for r in rachis(base, a, L, n, S['leaflet'], .8): lf(*r)

def branch(rect, S, seed):
    """A tree's tile: the stem and seven sprays, each inside its kite."""
    rnd = random.Random(seed); x0, y0, w, _ = rect; org = np.array((x0, PX - y0 - w, 0.)); U = float(w)
    P = lambda x, y, z=0.: org + np.array((x * U, y * U, z))
    r = U * .0072
    stem = twig(P(.5, .012, -12), 0, (SPRAYS[0][0] - .012) * U, r * 1.3, r * .65, S['twig'], rnd, wander=.1)
    for y, head, ln, hw in SPRAYS:
        q0 = P(.5, y); axis_d, axis_s = hv(head), hv(head - math.pi / 2)
        def inside(p, room=1.):
            d = p - q0; s, t = d @ axis_d / U, abs(d @ axis_s) / U
            return min((s * hw - t * KITE * ln) / math.hypot(hw, KITE * ln), ((ln - s) * hw - t * (1 - KITE) * ln) / math.hypot(hw, (1 - KITE) * ln)) * U > room
        def reach(p, a, want, room):
            while want > 6 and not inside(p + hv(a) * want, room): want -= 3
            return want
        for back in (1, 0):  # a thinner layer behind the first, in its shade: depth
            sh = .62 if back else 1.
            q, _ = along(stem, (y - .012) / (SPRAYS[0][0] - .012)); q = q * (1, 1, 0) + Z * (-16 * back)
            axis = twig(q, head + rnd.uniform(-.1, .1), reach(q, head, ln * U * rnd.uniform(.74, .86) * (1 - .15 * back), S['L'] * .55), r * .62, r * .25, S['twig'], rnd, rise=rnd.uniform(-4, 6))
            leafy, n = [(axis, .16)], max(3, round(ln * U * .85 / S['every']))
            for k in range(n):
                t = .1 + .84 * (k + rnd.uniform(.15, .85)) / n; p, h = along(axis, t)
                a = h + (1 if (k + back) % 2 else -1) * (1.0 - .35 * t + rnd.uniform(-.2, .2)); l = reach(p, a, hw * U * rnd.uniform(.4, 1.3), S['L'] * .5)
                if l > 7: leafy.append((twig(p, a, l, r * .34, r * .18, S['twig'], rnd, rise=rnd.uniform(-9, 9)), .05))
            for s2, t0 in leafy:
                length = sum(np.linalg.norm(b - a) for a, b in zip(s2[0], s2[0][1:])); m = max(1, int(length * (1 - t0) / S['inter']))
                for i in range(m):
                    p, h = along(s2, t0 + (1 - t0) * (i + .6 * rnd.random()) / m)
                    leaf(S, p, h + (1 if i % 2 else -1) * rnd.uniform(.4, 1.15), rnd, inside, sh * rnd.uniform(.8, 1.1), max(0, i / m - .6) * .8)
                p, h = s2[0][-1], s2[1][-1]
                for i in range(S['tip']): leaf(S, p, h + (i - (S['tip'] - 1) / 2) * .5 + rnd.gauss(0, .15), rnd, inside, sh * 1.08, .45 * rnd.random())
            if S.get('bloom') and not back:  # a poinciana's flowers: heads of five-petalled scarlet over the leaves
                for _ in range(5):
                    p, h = along(rnd.choice(leafy)[0], rnd.uniform(.5, 1))
                    for _ in range(5):
                        c = p + np.array((rnd.gauss(0, 9), rnd.gauss(0, 9), rnd.uniform(8, 16)))
                        if inside(c, 11): flower(c, 10.5, S['bloom'], rnd)

def flower(c, r, col, rnd, petals=5, outline=PETAL, eye=(.9, .75, .2)):
    a0, tl = rnd.uniform(0, 6.3), rnd.gauss(0, .3)
    for i in range(petals):
        d, up = turned(a0 + i * 2 * math.pi / petals, .3 + tl * math.cos(i * 1.3), rnd.gauss(0, .25))
        blade(c, d, up, r * rnd.uniform(.9, 1.1), outline, lin(col) * math.exp(rnd.gauss(0, .12)), col=2, fold=.15, droop=.2)
    if eye:
        for i in range(3): blade(c + Z * 2, *turned(rnd.uniform(0, 6.3), .9, 0), r * .5, LEAFLET, lin(eye), col=2)

def fan(rect, S, seed):
    """A cabbage palm's leaf: a stalk that runs on into the blade as its rib, some fifty segments off it, joined for their
    first half and split and hanging past it."""
    rnd = random.Random(seed); x0, y0, w, _ = rect; org = np.array((x0 + w / 2, PX - y0 - w, 0.))
    P = [org + np.array((0, y, 0.)) for y in np.linspace(4, w * .62, 9)]
    grid([np.stack([p - (lerp, 0, 0), p + (0, 0, 5), p + (lerp, 0, 0)]) for p, lerp in zip(P, np.linspace(6, 1.2, 9))], [np.full((3, 2), (2.5 / 3, .5))] * 9, lin((.50, .58, .30)))
    n = 54
    for i in range(n):
        f = i / (n - 1) * 2 - 1; a = -f * 2.35; hub = org + np.array((0, w * (.30 + .30 * (1 - abs(f)) ** 1.1), 0.))
        L = w * (.47 - .1 * abs(f) ** 2 + .015 * rnd.random()) * (1 if abs(f) < .75 else .92)
        edge = min((w / 2 - 6) / max(1e-3, abs(math.sin(a))), (w * .985 - (hub - org)[1]) / max(1e-3, math.cos(a)) if math.cos(a) > 0 else 1e9, ((hub - org)[1] - 6) / max(1e-3, -math.cos(a)) if math.cos(a) < 0 else 1e9)
        L = min(L, edge); half = L * math.tan(4.7 / n) * .62
        c = lin(S['col']) * math.exp(rnd.gauss(0, .1)) * (1 + .22 * (i % 2)); d, up = turned(a, .06, rnd.gauss(0, .1))
        w1 = half / L
        blade(hub + Z * (i % 3), d, up, L, [(0, .004, 0), (.25, w1 * .52, .25), (.5, w1 * 1.0, .5), (.62, w1 * .9, .62), (.8, w1 * .55, .8), (.93, w1 * .22, .93), (1, .002, 1)], c, col=1, fold=.55, droop=.05, sway=rnd.gauss(0, .035))

def frond(rect, seed):
    """A feather palm's frond from above, its foot on the left: the stalk, then leaflets on both sides that lean to the tip."""
    rnd = random.Random(seed); x0, y0, w, h = rect; cy = PX - y0 - h / 2; X = np.array((1., 0., 0.))
    xs = np.linspace(x0 + 3, x0 + w - 8, 30)
    grid([np.stack([np.array((x, cy - r, 0)), np.array((x, cy, r * .8)), np.array((x, cy + r, 0))]) for x, r in zip(xs, np.linspace(8, 1.2, 30))], [np.full((3, 2), (2.5 / 3, .5))] * 30, lin((.50, .56, .28)))
    n = 92
    for sd in (-1, 1):
        for i in range(n):
            t = .115 + .875 * (i + rnd.uniform(-.2, .2)) / n; lean = 1.02 - .52 * t + rnd.gauss(0, .035); prof = .42 + .58 * math.sin(math.pi * min(1, max(0, (t - .06) * .98 + .06))) ** .6
            L = min((h / 2 - 4) / math.sin(lean), h * .62) * prof * rnd.uniform(.93, 1.0); L = min(L, (x0 + w - 4 - (x0 + w * t)) / max(.05, math.cos(lean)))
            if L < 12: continue
            d = np.array((math.cos(lean), sd * math.sin(lean), rnd.gauss(0, .05))); up = unit(Z + np.array((rnd.gauss(0, .3), rnd.gauss(0, .3), 0)))
            up = unit(up - d * (up @ d)); hw = 5.4 / L
            blade(np.array((x0 + w * t, cy, rnd.uniform(1, 5))), d, up, L, [(0, hw * .5, 0), (.1, hw, .1), (.45, hw * .98, .45), (.75, hw * .62, .75), (.93, hw * .25, .93), (1, .001, 1)],
                  lin((.29, .44, .17)) * math.exp(rnd.gauss(0, .16)) * (1.0, 1.0, 1 + rnd.gauss(0, .1)), col=1, fold=.5, droop=.03, sway=.05 * sd * -1 + rnd.gauss(0, .03))

def shrub(rect, S, seed):
    """Planting: a spray that fills its tile from the bottom centre (or, a hedge, the whole square), flowers on it."""
    rnd = random.Random(seed); x0, y0, w, _ = rect; org = np.array((x0, PX - y0 - w, 0.)); U = float(w); foot = org + np.array((U / 2, 2., -10.))
    ph = [rnd.uniform(0, 6.3) for _ in range(3)]
    def inside(p, room=3.):
        x, y = (p - org)[:2]
        if S.get('face'): return room < x < U - room and room < y < U - room - 14 * (1 + math.sin(x * .09 + ph[0]) * math.sin(x * .031 + ph[1]))
        dx, dy = x / U - .5, y / U - .47; a = math.atan2(dy, dx); r = .455 * (1 + .05 * math.sin(3 * a + ph[0]) + .045 * math.sin(5 * a + ph[1]) + .03 * math.sin(9 * a + ph[2]))
        return math.hypot(dx, dy * .97) * U < r * U - room and y > room
    if S.get('grass'):
        for i in range(S['n'] + S['plumes']):
            pl = i >= S['n']; x = rnd.gauss(0, .1) * U; h = U * (rnd.uniform(.8, .95) if pl else rnd.uniform(.4, .84)); lean = (x / U * 2.4 + rnd.gauss(0, .2)) * (.5 if pl else 1)
            base = foot + np.array((x, 0, rnd.uniform(-20, 10))); dry = rnd.random() < .16
            pts = [base + np.array((math.sin(lean * t * 1.2) * h * t, h * t * math.cos(lean * t), 0)) for t in np.linspace(0, 1, 7)]
            if not all(x0 + 5 < p[0] < x0 + U - 5 and p[1] < org[1] + U - 5 for p in pts): continue
            hw = 1.1 if pl else rnd.uniform(1.7, 3.0); c = lin(S['dry'] if dry or pl else S['col']) * math.exp(rnd.gauss(0, .22))
            rows = [np.stack([p - (hw * (1 - t ** 3) + .2, 0, 0), p + (hw * (1 - t ** 3) + .2, 0, 0)]) for p, t in zip(pts, np.linspace(0, 1, 7))]
            for a, b, t in zip(rows, rows[1:], np.linspace(0, 1, 6)): grid([a, b], [np.full((2, 2), (2.5 / 3, .5))] * 2, c * (.45 + .6 * t))
            if pl:
                for _ in range(80):
                    t = rnd.uniform(.74, 1); f = t * 6; k = min(5, int(f)); p = pts[k] + (pts[k + 1] - pts[k]) * (f - k); a = rnd.gauss(0, .5) - lean
                    blade(p, *turned(a, .2, 0), min(13, org[1] + U - 3 - p[1]) * rnd.uniform(.5, 1), LEAFLET, lin(S['plume']) * math.exp(rnd.gauss(0, .2)), col=2)
        return
    shoots = []
    for i in range(16 if S.get('face') else 13):
        a = 0 if S.get('face') else (i / 12 - .5) * 2.5; p = org + np.array((U * (i + .5) / 16, rnd.uniform(0, .6) * U, -14)) if S.get('face') else foot
        l = U * rnd.uniform(.35, .8)
        while l > 20 and not inside(p + hv(a) * l, 34): l -= 6
        if l > 20: shoots.append(twig(p, a + rnd.uniform(-.1, .1), l, 2.4, 1, S['twig'], rnd, rise=rnd.uniform(0, 12)))
    tips, done, tries = [], 0, 0
    while done < S['n'] and tries < S['n'] * 12:
        tries += 1; p = org + np.array((rnd.uniform(0, U), rnd.uniform(0, U), 0.))
        if not inside(p, S['L'] * .3): continue
        dep = (done / S['n']); q = p + Z * (dep * 22 - 8); c = p - (org + np.array((U / 2, U * .1, 0)))
        a = rnd.gauss(0, 1.1) if S.get('face') else -math.atan2(c[0], c[1] + 1) + rnd.gauss(0, .75)
        if not inside(p + hv(a) * S['L'], 2): continue
        k = 1 if S.get('face') else 3
        for j in range(k): leaf({**S, 'droop': .14, 'fold': .22}, q, a + (j - (k - 1) / 2) * .8 + rnd.gauss(0, .15), rnd, lambda p: inside(p, 2), .42 + .62 * dep, .5 * rnd.random() * (dep > .72))
        done += k; tips.append((q, a))
    for i in range(S.get('flowers', 0)):
        for _ in range(40):
            p = org + np.array((rnd.uniform(.08, .92) * U, rnd.uniform(.25, .95) * U, 26.))
            if inside(p, 30 if S.get('flower') in ('hibiscus', 'head') else 16): break
        else: continue
        col = rnd.choice(S['fcol'])
        if S.get('bed'):
            top = min(p[1], org[1] + U - 12); twig(np.array((p[0], org[1] + U * .3, 4)), 0, max(20, top - org[1] - U * .3), 1.3, .9, S['twig'], rnd, wander=.3)
            if col[2] > .5 and col[0] < .5:  # salvia: a spike
                for j in range(34): blade(np.array((p[0] + rnd.gauss(0, 1.5), top - j * 2.1, 28)), *turned(rnd.choice((-1, 1)) * rnd.uniform(.5, 1.5), .3, 0), 8.5 * (.45 + .55 * min(1, j / 14)), BRACT, lin(col) * math.exp(rnd.gauss(0, .2)), col=2)
            else: flower(np.array((p[0], top - 8, 30)), 15, col, rnd, petals=11, outline=LEAFLET2, eye=(.2, .1, .04))
        elif S['flower'] == 'hibiscus': flower(p, 31, col, rnd); blade(p + Z * 6, *turned(rnd.uniform(-1, 1), .8, 0), 26, LEAFLET, lin((.95, .75, .3)), col=2)
        elif S['flower'] == 'bract':
            for _ in range(6): flower(p + np.array((rnd.gauss(0, 8), rnd.gauss(0, 8), rnd.uniform(0, 8))), 12.5, col, rnd, petals=3, outline=BRACT, eye=(.95, .92, .8) if rnd.random() < .4 else None)
        else:
            for _ in range(95):
                u, v = rnd.uniform(0, 6.3), math.sqrt(rnd.random()); flower(p + np.array((math.cos(u) * v * 25, math.sin(u) * v * 21, 14 * math.sqrt(1 - v * v))), 6.2, np.array(col) * (.86 + .16 * math.sqrt(1 - v * v)), rnd, petals=4, outline=BRACT, eye=None)

LEAFLET2 = O((0, .05), (.3, .13), (.7, .15), (.92, .1), (1, .03))

def leaflets(rect):
    """Four opaque strips, drawn as flat colours along their length (numpy, no render)."""
    rs = np.random.RandomState(3); _, _, w, h = rect; y = np.linspace(0, 1, h)[:, None]; k = w // 4; x = np.abs(np.linspace(-1, 1, k))[None, :]
    out = []
    for c, tipc in (((.34, .50, .19), (.40, .52, .22)), ((.24, .39, .15), (.33, .46, .2)), ((.50, .37, .20), (.42, .30, .17)), ((.42, .55, .26), (.36, .50, .22))):
        a = lin(c) + (lin(tipc) - lin(c)) * (y ** 2)[..., None] * np.ones((1, k, 1))
        vein = 1 + .09 * np.sin(np.linspace(-1, 1, k) * 21)[None, :] + .28 * np.exp(-(x / .1) ** 2) - .12 * x
        a = a * vein[..., None] * (1 + .05 * rs.standard_normal((1, k, 1))) * (1 + .05 * np.cumsum(rs.standard_normal((h, 1, 1)), 0) / 20); out.append(a)
    return np.clip(np.concatenate(out, 1), 0, 1) ** (1 / 2.2)

# ------------------------------------------------------------------ barks (numpy height fields; row 0 is the trunk's foot)
def pnoise(rs, shape, fx, fy):
    h, w = shape; f = np.fft.rfft2(rs.standard_normal(shape)); f *= np.exp(-(np.fft.rfftfreq(w)[None, :] * w / fx) ** 2 - (np.fft.fftfreq(h)[:, None] * h / fy) ** 2)
    n = np.fft.irfft2(f, s=shape); return (n - n.mean()) / n.std()
mix = lambda a, b, t: a + (np.asarray(b) - a) * t[..., None]
st = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))

def bark(kind, seed):
    rs = np.random.RandomState(seed); w, h = 272, 2000; N = lambda *a: pnoise(rs, (h, w), *a); Y, X = np.mgrid[0:h, 0:w].astype(np.float32); one = np.ones((h, w, 3))
    if kind in ('furrowed', 'plates', 'fissured'):  # ridges between furrows: the cells of a stretched, warped Voronoi pattern
        nx, ny, stretch = {'furrowed': (14, 13, 8), 'plates': (8, 7, 11), 'fissured': (17, 26, 5)}[kind]
        xw, yw = X + 9 * N(4, 9) + 1.5 * N(26, 60), Y + 70 * N(3, 8) + 6 * N(20, 70); f1 = np.full((h, w), 1e9, np.float32); f2 = f1.copy(); cell = np.zeros((h, w), int)
        qx = ((np.arange(nx)[None] + rs.uniform(0, 1, (ny, nx))) * w / nx).ravel(); qy = ((np.arange(ny)[:, None] + rs.uniform(0, 1, (ny, nx))) * h / ny).ravel()
        for k in range(nx * ny):
            d = np.hypot((xw - qx[k] + w / 2) % w - w / 2, ((yw - qy[k] + h / 2) % h - h / 2) / stretch); near = d < f1
            f2 = np.where(near, f1, np.minimum(f2, d)); cell[near] = k; f1 = np.where(near, d, f1)
        cv, e = rs.uniform(0, 1, nx * ny)[cell], f2 - f1; r = np.clip(e / (7 * np.clip(1 + .9 * N(5, 9), .6, 2.4)), 0, 1); r = r * r * (3 - 2 * r)
        H = r * (.7 + .3 * np.tanh(e / 16)) * (.8 + .3 * cv) + r * (.1 * N(50, 350) + .1 * N(45, 12))
        hi, lo = {'furrowed': ((.42, .39, .35), (.27, .23, .195)), 'plates': ((.45, .41, .36), (.25, .21, .18)), 'fissured': ((.50, .47, .42), (.30, .27, .24))}[kind]
        alb = mix(one * lin(lo), lin(hi) * (.88 + .24 * cv[..., None]), np.clip(H / .55, 0, 1))
        alb = mix(alb, lin((.56, .60, .51)), .45 * np.clip((N(9, 36) - .95) / .3, 0, 1) * np.clip((H - .45) / .25, 0, 1)); k = 3.2
    elif kind == 'plane':  # the plane's camouflage: grey-brown scales off a cream and olive under-bark
        H = .15 * N(40, 200) * .3; alb = one * lin((.70, .67, .52))
        for c, t, fr in (((.58, .60, .42), .1, (6, 30)), ((.62, .55, .42), .55, (7, 34)), ((.47, .44, .36), .35, (8, 40)), ((.38, .34, .28), .75, (10, 46))):
            n = N(*fr) + .35 * N(26, 110); m = st(t, t + .07, n); alb = mix(alb, lin(c), m); H = H + .3 * m
        foot = st(.35, .05, Y / h + .06 * N(6, 12)); alb = mix(alb, lin((.40, .36, .30)) * (1 + .15 * N(30, 160))[..., None], .75 * foot); k = 2.2
    elif kind == 'gumbo':  # the gumbo limbo's: glossy copper that peels in papery curls over green
        n = N(5, 14) + .4 * N(18, 60); alb = mix(one * lin((.50, .335, .235)), lin((.43, .42, .29)), .7 * st(.6, 1.5, n)); H = .12 * N(20, 60) * .4
        p = N(9, 34) + .5 * N(30, 120); m = st(.75, .85, p); alb = mix(alb, lin((.74, .52, .36)), .55 * m); H = H + .35 * m; alb = mix(alb, lin((.34, .22, .16)), .8 * (st(.68, .75, p) - st(.75, .8, p)).clip(0)); k = 2.4
    elif kind == 'smooth':  # a fig's and a royal palm's: pale grey, faint rings, lichen
        ring = np.abs(((Y + 7 * N(3, 5)) / 62) % 1 - .5) * 2; H = .25 * st(.0, .12, ring) + .05 * N(60, 220) + .06 * N(12, 40)
        alb = one * lin((.52, .505, .47)) * (1 + .07 * N(4, 14) + .04 * N(40, 160))[..., None]; alb = mix(alb, lin((.38, .37, .34)), .55 * (1 - st(.0, .14, ring)))
        alb = mix(alb, lin((.59, .61, .53)), .5 * st(.9, 1.3, N(8, 30))); alb = mix(alb, lin((.40, .41, .35)), .45 * st(.8, 1.6, N(5, 20))); k = 1.6
    else:  # 'ringed': a coconut's and a cabbage palm's: leaf scars round the trunk, fibres, cracks
        yy = Y + 9 * np.sin(X / w * 2 * math.pi + 1) + 6 * N(3, 9); c = yy / 52 % 1; H = .55 * st(0, .3, c) * st(1, .82, c) + .1 * N(60, 60) + .08 * N(70, 500)
        alb = one * lin((.47, .42, .36)) * (1 + .1 * N(5, 20) + .07 * N(70, 500))[..., None]; alb = mix(alb, lin((.29, .25, .21)), .6 * (1 - st(0, .16, c)) + .3 * st(1.2, 1.8, N(30, 260))); k = 2.4
    gx, gy = (np.roll(H, -1, 1) - np.roll(H, 1, 1)) * k, (np.roll(H, -1, 0) - np.roll(H, 1, 0)) * k
    L = np.clip((1 - .4 * gy) / np.sqrt(1 + gx * gx + gy * gy), .6, 1.14) * (1 - .15 * np.clip(1 - Y / (.07 * h), 0, 1))
    alb = mix(alb, lin((.26, .31, .17)), .4 * np.clip(1 - Y / (.14 * h), 0, 1) * np.clip(.5 + .5 * N(6, 20), 0, 1))
    return np.clip((alb * L[..., None]).reshape(h // 2, 2, w // 2, 2, 3).mean((1, 3)), 0, 1) ** (1 / 2.2)
BARKS = {'miami': ('furrowed', 'smooth', 'gumbo', 'ringed'), 'north': ('furrowed', 'plane', 'plates', 'fissured')}[SET]

# ------------------------------------------------------------------ the scene: one mesh, a sun and a white sky, seen from above
for i, S in enumerate(TREES): (fan if S.get('fan') else branch)(RECT[f't{i}'], S, 101 + 17 * i)
if SET == 'miami': frond(RECT['frond'], 7)
for i, S in enumerate(SHRUBS): shrub(RECT[f's{i}'], S, 301 + 13 * i)
v, f, uv, t = np.concatenate(V), np.concatenate(F), np.concatenate(UV), np.concatenate(T)
print('plant_sheet:', len(v), 'vertices', len(f), 'faces')
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene; me = bpy.data.meshes.new('plants')
me.vertices.add(len(v)); me.vertices.foreach_set('co', (v / 1024).astype(np.float32).ravel())
me.loops.add(4 * len(f)); me.loops.foreach_set('vertex_index', f.astype(np.int32).ravel())
me.polygons.add(len(f)); me.polygons.foreach_set('loop_start', np.arange(0, 4 * len(f), 4, dtype=np.int32))
me.uv_layers.new(name='UVMap').data.foreach_set('uv', uv[f.ravel()].astype(np.float32).ravel())
at = me.color_attributes.new('tint', 'FLOAT_COLOR', 'POINT'); at.data.foreach_set('color', np.concatenate([t, np.ones((len(t), 1))], 1).astype(np.float32).ravel())
me.update(calc_edges=True); me.polygons.foreach_set('use_smooth', np.ones(len(f), bool))
ob = bpy.data.objects.new('plants', me); sc.collection.objects.link(ob)
# the veins, a factor on the tint: a feather-veined leaf, a leaflet with parallel veins, plain
TW, TH = 96, 256; y, x = np.mgrid[0:TH, 0:TW]; y, x = (y + .5) / TH, (x + .5) / TW * 2 - 1
vein = 1 + .16 * np.exp(-((((y - .17 * np.abs(x)) * 7) % 1 - .5) / .15) ** 2) * (1 - .5 * np.abs(x)) + .75 * np.exp(-(x / (.085 * (1.2 - .8 * y))) ** 2)
par = 1 + .1 * np.sin(x * 17) + .5 * np.exp(-(x / .1) ** 2)
tex = np.dstack([np.concatenate([q * k for q in (vein, par, np.ones_like(vein))], 1) * .5 for k in (1, .96, .9)] + [np.ones((TH, 3 * TW))])
img = bpy.data.images.new('veins', 3 * TW, TH, float_buffer=True); img.colorspace_settings.name = 'Non-Color'; img.pixels.foreach_set(tex.astype(np.float32).ravel())
m = bpy.data.materials.new('leaf'); m.use_nodes = True; nt = m.node_tree; p = nt.nodes['Principled BSDF']; p.inputs['Roughness'].default_value = .62; p.inputs['Specular IOR Level'].default_value = .22
ti = nt.nodes.new('ShaderNodeTexImage'); ti.image = img; ti.extension = 'EXTEND'; ta = nt.nodes.new('ShaderNodeAttribute'); ta.attribute_name = 'tint'
mu, s2 = nt.nodes.new('ShaderNodeVectorMath'), nt.nodes.new('ShaderNodeVectorMath'); mu.operation = 'MULTIPLY'; s2.operation = 'SCALE'; s2.inputs['Scale'].default_value = 2
nt.links.new(ti.outputs['Color'], mu.inputs[0]); nt.links.new(ta.outputs['Color'], mu.inputs[1]); nt.links.new(mu.outputs[0], s2.inputs[0]); nt.links.new(s2.outputs[0], p.inputs['Base Color'])
me.materials.append(m)
sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.samples = int(arg('--spp', 16)); sc.cycles.use_denoising = False; sc.cycles.max_bounces = 3; sc.cycles.pixel_filter_type = 'BLACKMAN_HARRIS'; sc.cycles.filter_width = 1.2
sc.render.resolution_x = sc.render.resolution_y = PX; sc.render.film_transparent = True; sc.render.dither_intensity = 0
sc.view_settings.view_transform = 'Standard'; sc.view_settings.look = 'None'
world = bpy.data.worlds.new('sky'); sc.world = world; world.use_nodes = True; bg = world.node_tree.nodes['Background']; bg.inputs['Color'].default_value = (1, 1, 1, 1); bg.inputs['Strength'].default_value = .55
cd = bpy.data.cameras.new('cam'); cd.type = 'ORTHO'; cd.ortho_scale = 2.; cam = bpy.data.objects.new('cam', cd); cam.location = (1, 1, 4); sc.collection.objects.link(cam); sc.camera = cam
sd = bpy.data.lights.new('sun', 'SUN'); sd.energy = 2.6; sd.angle = math.radians(12); sun = bpy.data.objects.new('sun', sd); sun.rotation_euler = (math.radians(34), math.radians(-18), 0); sc.collection.objects.link(sun)
fmt = sc.render.image_settings; fmt.file_format = 'PNG'; fmt.color_mode = 'RGBA'
tmp = os.path.join(tempfile.mkdtemp(), 'sheet.png'); sc.render.filepath = tmp; bpy.ops.render.render(write_still=True)
im = bpy.data.images.load(tmp); a = np.empty(4 * PX * PX, np.float32); im.pixels.foreach_get(a); a = a.reshape(PX, PX, 4)[::-1].copy()  # top row first
clear = np.ones((PX, PX), bool)
for k, (x0, y0, w, h) in RECT.items(): clear[y0 + 2:y0 + h - 2, x0 + 2:x0 + w - 2] = False
a[clear] = 0; grey = (a[..., :3] * (.3, .59, .11)).sum(-1, keepdims=True); a[..., :3] = grey + (a[..., :3] - grey) * .88  # (leaves under a white sky come out a little too green)
for i, k in enumerate(BARKS): x0, y0, w, h = RECT[f'b{i}']; a[y0:y0 + h, x0:x0 + w, :3] = bark(k, 11 + i); a[y0:y0 + h, x0:x0 + w, 3] = 1
x0, y0, w, h = RECT['leaflet']; a[y0:y0 + h, x0:x0 + w, :3] = leaflets(RECT['leaflet']); a[y0:y0 + h, x0:x0 + w, 3] = 1
for k, (x0, y0, w, h) in RECT.items():
    q = a[y0:y0 + h, x0:x0 + w]; al = q[..., 3:]; print(f"plant_sheet: {k:8s} covers {(al > .5).mean():.2f}, mean colour {np.round(255 * (q[..., :3] * al).sum((0, 1)) / max(1, al.sum())).astype(int)}")
out = bpy.data.images.new('sheet', PX, PX, alpha=True); out.pixels.foreach_set(a[::-1].ravel().astype(np.float32))
os.makedirs(os.path.dirname(OUT), exist_ok=True); fmt.file_format = 'WEBP' if OUT.endswith('.webp') else 'PNG'; fmt.quality = 82; out.save_render(OUT, scene=sc)
os.remove(tmp); os.rmdir(os.path.dirname(tmp)); print('plant_sheet: wrote', OUT, os.path.getsize(OUT), 'bytes')
