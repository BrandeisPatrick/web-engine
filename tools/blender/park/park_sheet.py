"""The park kit's one picture sheet, painted from noise (numpy): colour and tangent-space normal (+Y up), 1024 px, the
same layout in both. Everything here is computed; nothing is downloaded or traced.

The colour picture is a multiplier: every surface is scaled to a mean of MEAN (linear) in each channel, and the piece's
own colour is in its vertex colours (base / MEAN), so one timber band serves oiled slats and silver-grey fence rails.

  band / tile   rows (px)    what                                                   scale
  Planed        4 .. 244     planed timber: two 80 px face lanes, two 40 px edges   WOOD m a pixel, repeats in u
  Rough         252 .. 532   split and rough-sawn timber: two 122 px faces, 2 x 18  WOOD m a pixel, repeats in u
  Stone         540 .. 908   field stone: grains, pits, cracks, lichen              STONE m a pixel, repeats in u
  tiles         916 .. 1020  104 px squares, 112 apart: EndP, EndR (end grain), Leaf0..2 (veins), Gill, Moss
"""
import os

import numpy as np

S = 1024
WOOD, STONE = 0.00115, 0.0019
MEAN = 0.6
BANDS = {'Planed': (4, 240), 'Rough': (252, 280), 'Stone': (540, 368)}           # first row, rows
LANES = {'Planed': ((0, 80), (80, 80), (160, 40), (200, 40)), 'Rough': ((0, 122), (122, 122), (244, 18), (262, 18))}
TILES = ('EndP', 'EndR', 'Leaf0', 'Leaf1', 'Leaf2', 'Gill', 'Moss')
TILE_Y, TILE, STEP = 916, 104, 112
PAD = 4


def tile_px(name):
    return 4 + STEP * TILES.index(name), TILE_Y


def tile_uv(name, a, b, margin=0.02):
    """(a, b) in 0..1 over a tile, b up -> uv."""
    x, y = tile_px(name)
    k = lambda t: margin + (1 - 2 * margin) * t
    return ((x + TILE * k(a)) / S, 1 - (y + TILE * (1 - k(b))) / S)


# ---------------------------------------------------------------- noise
def noise(h, w, lu, lv, seed):
    """Gaussian noise with correlation lengths lu, lv (pixels along u and v), periodic in u; mean 0, deviation 1."""
    extra = int(min(4 * lv + 8, 256))
    H = h + extra
    n = np.random.default_rng(seed).standard_normal((H, w))
    fu, fv = np.fft.rfftfreq(w), np.fft.fftfreq(H)[:, None]
    k = np.exp(-2 * (np.pi * np.minimum(lu, 1e4) * 0.42 * fu) ** 2 - 2 * (np.pi * lv * 0.42 * fv) ** 2)
    out = np.fft.irfft2(np.fft.rfft2(n) * k, s=(H, w))[:h]
    return (out - out.mean()) / (out.std() + 1e-9)


def fbm(h, w, l, seed, octaves=5, gain=0.55, aspect=1.0):
    out, a = np.zeros((h, w)), 1.0
    for o in range(octaves):
        out += a * noise(h, w, max(l * aspect, 0.6), max(l, 0.6), seed + 31 * o)
        a, l = a * gain, l / 2
    return out / out.std()


def step(x, a, b):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def mix(a, b, t):
    return a + (np.asarray(b) - a) * t[..., None]


# ---------------------------------------------------------------- timber
def timber(h, seed, spacing, knots, rough):
    """One lane h pixels high: colour (h, S, 3) linear and height (mm). Growth rings of a log cut lengthwise: the ring
    radius behind the point (u, v), bent round the knots like water round a stone."""
    pad = 2
    vv, uu = np.mgrid[-pad:h + pad, 0:S].astype(float)
    H = h + 2 * pad
    mm = WOOD * 1000
    v, u = vv * mm, uu * mm
    rng = np.random.default_rng(seed)
    lane = h * mm
    inside, ring_k, halo = np.zeros((H, S)), np.zeros((H, S)), np.zeros((H, S))
    for (ku, kv, kr) in knots:                                   # ku, kv: 0..1 over the lane; kr mm
        du = (u - ku * S * mm + S * mm / 2) % (S * mm) - S * mm / 2
        dv = v - kv * lane
        d2 = (du / 2.1) ** 2 + dv ** 2 + 1e-6
        v = kv * lane + dv * np.clip(1 - 2.0 * kr * kr / d2, 0, 1)
        q = np.sqrt(d2) * (1 + 0.10 * noise(H, S, 9, 9, seed + 60))
        t = step(q / kr, 1.12, 0.86)
        halo = np.maximum(halo, step(q / kr, 2.3, 0.9))
        inside, ring_k = np.maximum(inside, t), np.where(t > 0, q, ring_k)
    vc = lane * rng.uniform(0.2, 0.8) + 0.12 * lane * noise(1, S, 260, 1, seed + 1)
    d0 = 30 + 9 * noise(1, S, 230, 1, seed + 2)
    r = np.sqrt((v - vc) ** 2 + d0 ** 2) + 0.55 * noise(H, S, 90, 6, seed + 3) + 0.16 * noise(H, S, 26, 2, seed + 4)
    ph = r / (spacing * (1 + 0.25 * noise(1, S, 1e4, 1, seed + 5)[0, 0] * 0.3))
    year = np.floor(ph)
    f = ph - year
    width = 0.7 + 0.6 * np.modf(np.abs(np.sin(year * 12.9898) * 43758.5453))[0]  # good and bad years
    late = step(f, 0.35, 0.93) * (1 - step(f, 0.965, 1.0)) * width               # dense late wood, a sharp edge
    fibre = noise(H, S, 60, 0.7, seed + 6)
    fibre2 = noise(H, S, 16, 0.6, seed + 7)
    grey = step(fbm(H, S, 60, seed + 8, 4, aspect=3.5), -0.6, 1.5)                # silvered patches
    blot = fbm(H, S, 40, seed + 9, 4, aspect=2.2)
    check = np.zeros((H, S))                                                       # drying cracks along the grain
    for o, (lu, lv, cut, amp) in enumerate(((150, 1.0, 2.35, 1.0), (60, 0.75, 2.2, 0.7), (260, 1.3, 2.5, 1.0)) if rough
                                           else ((90, 0.75, 2.5, 0.7), (40, 0.65, 2.6, 0.5))):
        check = np.maximum(check, amp * step(noise(H, S, lu, lv, seed + 20 + o), cut, cut + 0.5))
    pores = step(noise(H, S, 7, 0.55, seed + 12), 1.7, 2.5) * (1 - late * 0.6)

    c = np.ones((H, S, 3)) * (0.66, 0.60, 0.52)
    c = mix(c, (0.40, 0.31, 0.23), late * (0.62 if rough else 0.7))
    c = mix(c, c.mean(-1, keepdims=True) * (1.05, 1.03, 1.0), grey * (0.75 if rough else 0.5))
    c *= (1 + 0.10 * fibre + 0.05 * fibre2 + 0.07 * blot)[..., None]
    c *= (1 - 0.32 * pores)[..., None]
    height = -(0.38 if rough else 0.10) * late * -1 + (0.09 if rough else 0.035) * fibre + 0.03 * fibre2 - 0.10 * pores
    if inside.any():                                                                # knots: dark rings, a black rim
        kr = 0.5 + 0.5 * np.sin(ring_k * 2.2 + 0.9 * fibre)
        kc = mix(np.ones((H, S, 3)) * (0.40, 0.29, 0.21), (0.25, 0.17, 0.12), kr)
        kc = mix(kc, (0.42, 0.39, 0.36), grey * 0.45) * (1 + 0.08 * fibre2)[..., None]
        rim = np.clip(1 - np.abs(inside - 0.4) / 0.4, 0, 1)
        c = c * mix(np.ones((H, S, 3)), (0.70, 0.60, 0.52), halo * 0.7)
        c = c * (1 - inside[..., None]) + kc * inside[..., None]
        c *= (1 - 0.38 * rim)[..., None]
        height += 0.35 * inside - 0.5 * rim
        check = np.maximum(check, inside * step(noise(H, S, 9, 0.8, seed + 40), 1.6, 2.2))
    c = mix(c, (0.055, 0.045, 0.04), np.clip(check, 0, 1) * 0.88)
    height -= check * (1.5 if rough else 0.6)
    if rough:
        saw = np.sin((u + 0.16 * v + 1.2 * noise(H, S, 120, 60, seed + 13)) * 2 * np.pi / 6.1)   # the saw's marks
        saw *= step(noise(H, S, 200, 30, seed + 14), -0.4, 0.8)
        height += 0.10 * saw
        c *= (1 + 0.045 * saw)[..., None]
        green = step(fbm(H, S, 34, seed + 15, 4, aspect=1.8), 0.7, 2.2)                         # algae
        c = mix(c, c * (0.80, 0.95, 0.62), green * 0.7)
        spots = fbm(H, S, 11, seed + 16, 4)
        lich = step(spots + 0.5 * fbm(H, S, 60, seed + 17, 2), 2.0, 2.5) * step(noise(H, S, 1.2, 1.2, seed + 18), -1.6, -0.5)
        c = mix(c, (0.66, 0.70, 0.60), lich * 0.75)
        height += 0.5 * lich
    return c[pad:-pad], height[pad:-pad]


def end_grain(n, seed, rough):
    """A square of end grain: rings about a heart off to one side, cracks that run out from it."""
    y, x = np.mgrid[0:n, 0:n] / n
    cx, cy = (0.42, 0.56) if rough else (0.5, -0.55)
    dx, dy = x - cx, y - cy
    a, r = np.arctan2(dy, dx), np.hypot(dx, dy)
    wob = noise(n, n, 26, 26, seed) * 0.018
    ph = (r + wob) * (15 if rough else 13)
    f = ph % 1
    late = step(f, 0.3, 0.92) * (1 - step(f, 0.95, 1))
    c = np.ones((n, n, 3)) * (0.60, 0.53, 0.44)
    c = mix(c, (0.34, 0.25, 0.18), late * 0.75)
    c *= (1 + 0.14 * noise(n, n, 1.2, 1.2, seed + 1) + 0.12 * noise(n, n, 18, 18, seed + 2))[..., None]
    rng = np.random.default_rng(seed + 3)
    crack = np.zeros((n, n))
    for _ in range(9 if rough else 5):
        a0, w = rng.uniform(-np.pi, np.pi), rng.uniform(0.006, 0.016) * (1.3 if rough else 0.7)
        r0, r1 = rng.uniform(0.0, 0.25) + (0 if rough else 0.7), rng.uniform(0.35, 0.8) + (0 if rough else 0.6)
        off = np.angle(np.exp(1j * (a - a0 - 0.35 * wob * 40 * r))) * r
        crack = np.maximum(crack, step(np.abs(off), w, w * 0.35) * step(r, r0, r0 + 0.05) * step(r, r1, r1 - 0.2))
    c = mix(c, (0.05, 0.04, 0.035), crack * 0.9)
    return c, 0.25 * late - 1.4 * crack + 0.05 * noise(n, n, 1.5, 1.5, seed + 4)


# ---------------------------------------------------------------- stone
def cells(h, w, n, seed):
    """Distance to the nearest and the second nearest of n scattered points (pixels), periodic in u."""
    rng = np.random.default_rng(seed)
    pts = np.stack([rng.uniform(0, w, n), rng.uniform(-20, h + 20, n)], 1)
    y, x = np.mgrid[0:h, 0:w].astype(float)
    d1, d2 = np.full((h, w), 1e9), np.full((h, w), 1e9)
    for px, py in pts:
        dx = np.abs(x - px)
        d = np.hypot(np.minimum(dx, w - dx), y - py)
        d2 = np.minimum(d2, np.maximum(d, d1))
        d1 = np.minimum(d1, d)
    return d1, d2


def warp(a, du, dv):
    """a (h, w) sampled at (row + dv, column + du), periodic in u (nearest)."""
    h, w = a.shape[:2]
    y, x = np.mgrid[0:h, 0:w]
    return a[np.clip(np.rint(y + dv).astype(int), 0, h - 1), np.rint(x + du).astype(int) % w]


def stone(h):
    w = S
    big, mid, fine = fbm(h, w, 130, 100, 5), fbm(h, w, 34, 110, 5), noise(h, w, 1.6, 1.6, 120)
    grain = noise(h, w, 1.0, 1.0, 121)
    c = np.ones((h, w, 3)) * (0.40, 0.385, 0.36)
    c = mix(c, (0.50, 0.44, 0.35), step(big, -0.2, 1.8) * 0.75)                   # iron-stained warm patches
    c = mix(c, (0.28, 0.29, 0.30), step(-mid, 0.2, 2.2) * 0.6)
    c *= (1 + 0.10 * mid + 0.09 * fine + 0.05 * grain)[..., None]
    c = mix(c, (0.74, 0.72, 0.68), step(fine, 1.5, 2.4) * 0.55)                     # pale and dark crystals
    c = mix(c, (0.10, 0.10, 0.11), step(-grain, 1.7, 2.6) * 0.55)
    height = 1.0 * mid + 1.6 * big + 0.28 * fine + 0.12 * grain
    pit = step(noise(h, w, 4.5, 4.5, 130) + 0.35 * mid, 1.65, 2.5)
    pit = np.maximum(pit, 0.8 * step(noise(h, w, 2.2, 2.2, 131), 2.0, 2.8))
    height -= 2.2 * pit
    c *= (1 - 0.45 * pit)[..., None]
    d1, d2 = cells(h, w, 26, 7)
    e = warp(d2 - d1, 9 * noise(h, w, 30, 30, 140) + 3 * noise(h, w, 7, 7, 141), 9 * noise(h, w, 30, 30, 142) + 3 * noise(h, w, 7, 7, 143))
    open_ = step(noise(h, w, 90, 90, 144), 0.0, 0.9)                               # only some of the joints have opened
    crack = step(e, 2.6, 0.5) * open_
    height -= 2.6 * crack + 1.2 * step(e, 9, 1) * open_
    c = mix(c, (0.07, 0.065, 0.06), crack * 0.8)
    c *= (1 - 0.18 * step(e, 14, 2) * open_)[..., None]
    # lichen: crusts of two or three kinds, ragged discs that have grown together, paler at their edge
    rng = np.random.default_rng(9)
    y, x = np.mgrid[0:h, 0:w].astype(float)
    ragged = 0.16 * noise(h, w, 9, 9, 150) + 0.12 * noise(h, w, 3.5, 3.5, 151) + 0.05 * grain
    for kind, (n, r0, r1, col, amt) in enumerate(((46, 5, 26, (0.60, 0.64, 0.53), 0.85), (34, 3, 12, (0.72, 0.71, 0.64), 0.8),
                                                 (26, 2, 9, (0.66, 0.42, 0.12), 0.75), (22, 6, 20, (0.17, 0.18, 0.15), 0.5))):
        f = np.zeros((h, w))
        hubs = [(rng.uniform(0, w), rng.uniform(0, h)) for _ in range(7)]
        for _ in range(n):
            hx, hy = hubs[rng.integers(len(hubs))]
            px, py, r = hx + rng.normal(0, 60), hy + rng.normal(0, 45), rng.uniform(0, 1) ** 2 * (r1 - r0) + r0
            dx = np.abs(x - px % w)
            d = np.hypot(np.minimum(dx, w - dx), y - py) / r + ragged * min(1.6, 14 / r)
            f = np.maximum(f, step(d, 1.0, 0.82) * (0.62 + 0.38 * step(d, 0.45, 0.9)))
        f *= step(noise(h, w, 1.8, 1.8, 160 + kind), -1.9, -0.6)                   # eaten through here and there
        c = mix(c, np.array(col) * (1 + 0.12 * fine[..., None]), f * amt)
        height += 0.5 * f + 0.25 * f * noise(h, w, 1.6, 1.6, 170 + kind)
    return c, height


# ---------------------------------------------------------------- the tiles
def leaf(n, kind):
    """The veins and blotches of a leaf: a runs across (0..1), b from the stalk (0) to the tip (1)."""
    y, x = np.mgrid[0:n, 0:n] / (n - 1)
    a, b = x - 0.5, 1 - y
    w = noise(n, n, 14, 14, 200 + kind) * 0.012
    vein = step(np.abs(a + w), 0.022, 0.006)
    if kind == 1:                                                                  # five veins from the stalk
        r, t = np.hypot(a, b - 0.12), np.arctan2(a, b - 0.12)
        for t0 in (-1.95, -0.95, 0.0, 0.95, 1.95):
            vein = np.maximum(vein, step(np.abs(np.angle(np.exp(1j * (t - t0))) * r + w), 0.018, 0.005))
        s = (r * 9 + 0.6 * np.abs(np.sin(t * 3.2))) % 1
        vein = np.maximum(vein, 0.5 * step(np.abs(s - 0.5), 0.09, 0.02))
    else:
        q = (b * (8 if kind == 0 else 5.5) - np.abs(a) * (7 if kind == 0 else 5) + 0.3 * w * 40) % 1
        vein = np.maximum(vein, 0.75 * step(np.abs(q - 0.5), 0.12, 0.03) * step(np.abs(a), 0.5, 0.4))
    blot = fbm(n, n, 22, 210 + kind, 4)
    spots = step(noise(n, n, 5, 5, 220 + kind), 1.3, 2.0)
    c = np.ones((n, n, 3)) * (0.56, 0.52, 0.45)
    c *= (1 + 0.17 * blot + 0.06 * noise(n, n, 1.2, 1.2, 230 + kind))[..., None]
    c = mix(c, (0.80, 0.72, 0.52), vein * 0.55)
    c = mix(c, (0.20, 0.13, 0.09), spots * 0.65)
    c *= (1 - 0.35 * step(np.hypot(a * 1.05, b - 0.5), 0.36, 0.56))[..., None]     # browned from the edge in
    return c, 0.8 * vein + 0.2 * blot


def gill(n):
    y, x = np.mgrid[0:n, 0:n] / n
    s = 0.5 + 0.5 * np.cos(2 * np.pi * x * 26)
    c = np.ones((n, n, 3)) * (0.6, 0.55, 0.47) * (0.55 + 0.6 * s)[..., None]
    return c, 0.9 * s


def moss(n):
    f = fbm(n, n, 7, 300, 3)
    c = np.ones((n, n, 3)) * (0.5, 0.6, 0.35) * np.clip(0.95 + 0.35 * f, 0.25, 2)[..., None]
    return c, 0.9 * f


# ---------------------------------------------------------------- the sheet
def normal(height, mm):
    """Heights (mm, rows from the top) -> a tangent-space normal picture, u right, v up; periodic in u."""
    du = (np.roll(height, -1, 1) - np.roll(height, 1, 1)) / (2 * mm)
    dv = -np.gradient(height, axis=0) / mm
    n = np.stack([-du, -dv, np.ones_like(du)], -1)
    return n / np.linalg.norm(n, axis=-1, keepdims=True)


def paint():
    """(colour as sRGB, normal), float arrays 0..1 of S x S x 3, rows from the top."""
    col, nor = np.full((S, S, 3), MEAN), np.zeros((S, S, 3))
    nor[..., 2] = 1

    def put(y, x, c, h, mm):
        """c, h with PAD more rows and columns of their own picture on every side (bands: rows only)."""
        c = np.clip(c * (MEAN / c.mean((0, 1))), 0, 1)
        n = normal(h, mm)
        if c.shape[1] < S:                              # not periodic: no slope across the wrap
            n[:, [0, -1]] = (0, 0, 1)
        col[y:y + c.shape[0], x:x + c.shape[1]], nor[y:y + c.shape[0], x:x + c.shape[1]] = c, n

    planed = [timber(80, 11, 4.6, [(0.71, 0.62, 5.0)], False), timber(80, 27, 3.8, [], False),
              timber(40, 43, 3.0, [], False), timber(40, 57, 2.6, [], False)]
    rough = [timber(122, 71, 5.2, [(0.18, 0.42, 11), (0.64, 0.7, 7)], True), timber(122, 88, 4.4, [(0.47, 0.3, 9)], True),
             timber(18, 95, 3.4, [], True), timber(18, 99, 3.0, [], True)]
    grow = lambda a: np.concatenate([a[:PAD][::-1], a, a[-PAD:][::-1]])
    for name, lanes in (('Planed', planed), ('Rough', rough)):
        put(BANDS[name][0] - PAD, 0, grow(np.concatenate([l[0] for l in lanes])), grow(np.concatenate([l[1] for l in lanes])),
            WOOD * 1000)
    c, h = stone(BANDS['Stone'][1] + 2 * PAD)
    put(BANDS['Stone'][0] - PAD, 0, c, h, STONE * 1000)
    n = TILE + 2 * PAD
    for name, (c, h) in (('EndP', end_grain(n, 400, False)), ('EndR', end_grain(n, 420, True)), ('Leaf0', leaf(n, 0)),
                         ('Leaf1', leaf(n, 1)), ('Leaf2', leaf(n, 2)), ('Gill', gill(n)), ('Moss', moss(n))):
        x, y = tile_px(name)
        put(y - PAD, x - PAD, c, h, 1.3)
    srgb = np.where(col <= 0.0031308, col * 12.92, 1.055 * np.clip(col, 1e-6, 1) ** (1 / 2.4) - 0.055)
    return np.clip(srgb, 0, 1), np.clip(nor * 0.5 + 0.5, 0, 1)


def save(out, quality=(80, 80)):
    """Paints the sheet into out/park_diff.webp and out/park_nor.webp; their paths."""
    import bpy
    paths = {}
    for (key, px), q in zip(zip(('diff', 'nor'), paint()), quality):
        img = bpy.data.images.new('park_' + key + '_src', S, S)
        img.colorspace_settings.name = 'sRGB' if key == 'diff' else 'Non-Color'
        rgba = np.ones((S, S, 4), np.float32)
        rgba[..., :3] = px[::-1]
        img.pixels.foreach_set(rgba.ravel())             # an 8-bit image keeps the values as given
        path = paths[key] = os.path.join(out, f'park_{key}.webp')
        img.file_format = 'WEBP'
        img.save(filepath=path, quality=q)
        bpy.data.images.remove(img)
    return paths
