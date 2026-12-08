"""The building kit's one texture sheet, painted with numpy in Blender (nothing scanned or downloaded), as the roadside
kit paints its own (roadside/sheet.py).

paint(out_dir) writes three JPEGs (2048 x 2048) and returns {'diff', 'nor', 'arm'} -> path:
  sheet_diff.jpg   colour (sRGB) as a NEUTRAL multiplier, about 0.9: the material's factor (which the engine tints)
                   carries the hue, the sheet the wear: mottling, pores, chips, rain streaks, brick courses, grain
  sheet_nor.jpg    tangent-space normals, +Y up (OpenGL / glTF), from each region's height field
  sheet_arm.jpg    R occlusion (cavities: joints, pores, louvre gaps), G roughness, B metalness, both absolute (they
                   replace the material's factors, not multiply them)
The layout is kit.REGIONS: one strip per material that spans the sheet (8 m along u at 256 px a metre; it repeats
along u, so each painter's noise wraps there; the bottom half metre of Stone, Concrete and PaintedMetal repeats every
metre, for the trim's 1 m run modules), then a row of tiles (the cards 'Grille' and 'Grate', the white 'Flat'
under glass and lamp lenses). Each painter works in metres on its region (X along u, Y up the region).
"""
import os

import bpy
import numpy as np

from kit import GUTTER, PX_M, REGIONS, RUN_BAND, RUN_MATS, SHEET

QUALITY = dict(diff=88, nor=90, arm=85)


class Canvas:
    def __init__(self, reg):
        _, _, w, h = reg.px
        self.w, self.h, self.um, self.vm = w, h, reg.um, reg.vm
        self.pu = reg.um / w
        self.X, self.Y = np.meshgrid((np.arange(w) + 0.5) * self.pu, (h - np.arange(h) - 0.5) * self.pu)
        self.col = np.ones((h, w), np.float32)                 # value; hue below
        self.hue = np.zeros((h, w, 3), np.float32)
        self.hgt = np.zeros((h, w), np.float32)
        self.rough = np.full((h, w), 0.8, np.float32)
        self.metal = np.zeros((h, w), np.float32)
        self.ao = np.ones((h, w), np.float32)

    def noise(self, size, seed, beta=2.6, sx=1.0, sy=1.0):
        """Fractal noise that repeats over the region, unit variance: features about `size` metres; sx < 1 draws them
        out along u (grain, brushing), sy < 1 up v (rain streaks)."""
        fx = np.fft.fftfreq(self.w, self.pu)[None, :] * sx
        fy = np.fft.fftfreq(self.h, self.pu)[:, None] * sy
        f = np.maximum(np.hypot(fx, fy) * size, 1e-9)
        amp = np.where(f < 1, f * f, f ** (-beta / 2))
        amp[0, 0] = 0
        n = np.fft.ifft2(amp * np.exp(2j * np.pi * np.random.default_rng(seed).random((self.h, self.w)))).real
        return (n / max(n.std(), 1e-9)).astype(np.float32)

    def spots(self, density, r0, r1, seed):
        """Round spots (pores, chips, bug holes): a mask 0..1, `density` a square metre, radius r0..r1 metres."""
        g = np.random.default_rng(seed)
        m = np.zeros((self.h, self.w), np.float32)
        n = int(density * self.um * self.vm)
        for x, y, r in zip(g.random(n) * self.um, g.random(n) * self.vm, r0 + (r1 - r0) * g.random(n) ** 2):
            rp = r / self.pu
            i0, i1 = int((self.vm - y) / self.pu - rp - 2), int((self.vm - y) / self.pu + rp + 3)
            j0, j1 = int(x / self.pu - rp - 2), int(x / self.pu + rp + 3)
            ii = np.arange(max(0, i0), min(self.h, i1))
            jj = np.arange(j0, j1) % self.w                                   # wraps along u
            if not len(ii):
                continue
            d = np.hypot(self.X[np.ix_(ii, jj)] - x, self.Y[np.ix_(ii, jj)] - y)
            d = np.minimum(d, np.hypot(self.X[np.ix_(ii, jj)] - x - np.sign(x - self.um / 2) * self.um, self.Y[np.ix_(ii, jj)] - y))
            m[np.ix_(ii, jj)] = np.maximum(m[np.ix_(ii, jj)], np.clip((r - d) / self.pu + 0.5, 0, 1))
        return m

    def periodic_band(self):
        """The strip's bottom RUN_BAND metres made to repeat every metre along u (run modules of trim meet seamlessly):
        each metre is this metre and the one before it cross-faded, keeping the mean and the contrast."""
        r, p = int(RUN_BAND * PX_M), PX_M
        t = (np.arange(p) + 0.5)[None, :] / p * np.pi / 2
        for k in ('col', 'hgt', 'rough', 'metal', 'ao', 'hue'):
            a = getattr(self, k)
            sub = a[self.h - r:]
            m = sub.mean(axis=(0, 1), keepdims=True)
            w0, w1 = (np.cos(t), np.sin(t)) if a.ndim == 2 else (np.cos(t)[..., None], np.sin(t)[..., None])
            tile = m + (sub[:, :p] - m) * w0 + (sub[:, -p:] - m) * w1
            a[self.h - r:] = np.tile(tile, (1, self.w // p) + ((1,) if a.ndim == 3 else ()))

    def tint(self, rgb, amount):
        """A hue shift where `amount` (an array) is positive: rgb is the multiplier at amount 1."""
        self.hue += np.asarray(rgb, np.float32)[None, None, :] * amount[..., None]

    def colour(self):
        return np.clip(self.col[..., None] * (1 + self.hue), 0, 1)

    def normal(self, wrap_u, strength=1.0):
        h = self.hgt
        gx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) / (2 * self.pu) if wrap_u else np.gradient(h, self.pu, axis=1)
        gy = -np.gradient(h, self.pu, axis=0)                    # rows run down: Y grows upward
        n = np.dstack([-gx * strength, -gy * strength, np.ones_like(h)])
        n /= np.linalg.norm(n, axis=2, keepdims=True)
        return n * 0.5 + 0.5


def ramp(a, lo, hi):
    return np.clip((a - lo) / (hi - lo), 0.0, 1.0)


def streaks(c, seed, amount):
    """Rain streaks running down (long up v), darkest under where water gathers."""
    s = ramp(c.noise(0.5, seed, sx=1.0, sy=0.12), 0.6, 2.6)
    c.col -= amount * s
    c.rough += 0.04 * s


# ------------------------------------------------------------------ painters, one per region
def stone(c):
    m = c.noise(0.8, 1)
    c.col = 0.93 + 0.03 * m + 0.015 * c.noise(0.12, 2)
    pores = c.spots(900, 0.0008, 0.0022, 3)
    c.col -= 0.18 * pores
    c.hgt = 0.0004 * c.noise(0.03, 4) - 0.0015 * pores
    c.ao -= 0.35 * pores
    c.tint((0.02, 0.005, -0.02), 0.5 + 0.5 * np.tanh(m))
    streaks(c, 5, 0.07)
    c.col -= 0.06 * ramp(c.noise(0.6, 6), 1.0, 2.5)                 # soot in patches
    c.rough = 0.8 + 0.06 * c.noise(0.3, 7) + 0.1 * pores


def concrete(c):
    m = c.noise(0.6, 11)
    c.col = 0.91 + 0.045 * m + 0.02 * c.noise(0.1, 12)
    holes = c.spots(220, 0.0015, 0.005, 13)
    c.col -= 0.3 * holes
    c.hgt = 0.0005 * c.noise(0.02, 14) + 0.0003 * m - 0.003 * holes
    c.ao -= 0.5 * holes
    streaks(c, 15, 0.09)
    c.col -= 0.08 * ramp(c.noise(0.9, 16), 1.2, 2.8)
    c.tint((-0.01, 0.0, 0.015), 0.5 + 0.5 * np.tanh(c.noise(1.2, 17)))
    c.rough = 0.88 + 0.05 * c.noise(0.4, 18)


def brick(c):
    course, joint = 0.075, 0.01
    n = round(c.um / 0.21)
    L = c.um / n
    row = np.floor(c.Y / course)
    xs = c.X + (row % 2) * L / 2
    k = np.floor(xs / L) % n
    jx = np.abs(((xs + L / 2) % L) - L / 2)                      # distance to the head joint
    jy = np.abs(((c.Y + course / 2) % course) - course / 2)    # to the bed joint
    mortar = np.clip(1.5 - np.minimum(jx, jy) / (joint / 2), 0, 1)
    g = np.random.default_rng(21)
    val = g.normal(0, 1, (int(row.max()) + 2, n)).astype(np.float32)
    hue = g.normal(0, 1, (int(row.max()) + 2, n, 3)).astype(np.float32)
    ri, ki = row.astype(int), k.astype(int)
    b = 0.74 + 0.07 * val[ri, ki] + 0.03 * c.noise(0.05, 22)
    c.col = b * (1 - mortar) + 0.95 * mortar
    c.hue = 0.035 * hue[ri, ki] * (1 - mortar[..., None])
    c.hgt = -0.006 * mortar + 0.0004 * c.noise(0.02, 23)
    c.ao = 1 - 0.3 * mortar
    streaks(c, 24, 0.06)
    c.rough = 0.86 + 0.06 * mortar


def timber(c):
    grain = c.noise(0.05, 31, sx=0.06)
    c.col = 0.9 + 0.025 * grain + 0.02 * c.noise(0.5, 32)
    chips = c.spots(60, 0.002, 0.008, 33)
    c.col += 0.08 * chips
    c.hgt = 0.00035 * grain - 0.0006 * chips
    c.tint((0.03, 0.0, -0.04), chips)
    streaks(c, 34, 0.05)
    c.rough = 0.55 + 0.04 * grain + 0.2 * chips


def painted(c):
    c.col = 0.94 + 0.02 * c.noise(0.4, 41)
    chips = c.spots(120, 0.0015, 0.006, 42)
    c.col -= 0.35 * chips
    c.tint((0.18, 0.0, -0.2), chips)                           # rust under the chipped paint
    c.hgt = 0.00012 * c.noise(0.006, 43) - 0.0004 * chips
    streaks(c, 44, 0.06)
    c.rough = 0.45 + 0.04 * c.noise(0.2, 45) + 0.3 * chips
    c.metal = 0.0 + 0.2 * chips


def iron(c):
    m = c.noise(0.3, 51)
    c.col = 0.82 + 0.05 * m
    wear = ramp(c.noise(0.08, 52), 1.0, 2.2) + c.spots(150, 0.002, 0.007, 53)
    c.col += 0.18 * np.clip(wear, 0, 1)
    c.hgt = 0.0002 * c.noise(0.01, 54) - 0.0004 * np.clip(wear, 0, 1)
    c.rough = 0.6 + 0.08 * m + 0.15 * np.clip(wear, 0, 1)
    c.metal = 0.25 + 0.35 * np.clip(wear, 0, 1)


def aluminium(c):
    brush = c.noise(0.02, 61, sx=0.03)
    c.col = 0.93 + 0.025 * brush + 0.02 * c.noise(0.5, 62)
    ox = c.spots(80, 0.002, 0.01, 63)
    c.col -= 0.12 * ox
    c.hgt = 0.00008 * brush
    streaks(c, 64, 0.05)
    c.rough = 0.34 + 0.05 * brush + 0.2 * ox
    c.metal = 1.0 - 0.3 * ox


def canvas(c):
    seam = np.clip(1 - np.abs(((c.X + 0.45) % 0.9) - 0.45) / 0.004, 0, 1)
    c.col = 0.93 + 0.02 * c.noise(0.3, 71) + 0.015 * c.noise(0.004, 72) - 0.05 * seam
    c.hgt = 0.0003 * c.noise(0.004, 73) - 0.0008 * seam
    streaks(c, 74, 0.08)
    c.col -= 0.05 * ramp(c.noise(0.4, 75), 1.0, 2.6)
    c.rough = 0.9 + 0.03 * c.noise(0.2, 76)


def grille(c):
    """Louvre blades 40 mm apart in a 20 mm rim, seen square on: the card for vents and fan grilles away from the car."""
    p = 0.04375
    t = (c.Y % p) / p                                           # 0 at a blade's foot, 1 at the next
    blade = np.clip((t - 0.25) / 0.65, 0, 1)
    c.col = np.where(t < 0.25, 0.18, 0.65 + 0.35 * blade)
    c.hgt = np.where(t < 0.25, -0.01, -0.01 + 0.012 * blade)
    c.ao = np.where(t < 0.25, 0.35, 0.75 + 0.25 * blade)
    rim = (np.minimum.reduce([c.X, c.um - c.X, c.Y, c.vm - c.Y]) < 0.02).astype(np.float32)
    c.col, c.hgt, c.ao = c.col * (1 - rim) + 0.95 * rim, c.hgt * (1 - rim) + 0.004 * rim, c.ao * (1 - rim) + rim
    c.rough, c.metal = 0.45 + 0.1 * (1 - blade), 0.5 + 0 * blade


def grate(c):
    """Bar grating seen from above: bearing bars 30 mm apart along v, cross rods every 100 mm."""
    bar = (np.abs(((c.X + 0.015) % 0.03) - 0.015) < 0.0035).astype(np.float32)
    rod = (np.abs(((c.Y + 0.05) % 0.1) - 0.05) < 0.004).astype(np.float32)
    solid = np.maximum(bar, rod)
    c.col = 0.22 + 0.78 * solid
    c.hgt = -0.02 * (1 - solid)
    c.ao = 0.3 + 0.7 * solid
    c.rough, c.metal = 0.6 + 0 * solid, 0.4 + 0 * solid


def flat(c):
    c.rough, c.metal = c.rough * 0 + 0.5, c.metal * 0


PAINTERS = dict(Stone=stone, Concrete=concrete, BrickTrim=brick, Timber=timber, PaintedMetal=painted, DarkMetal=iron,
                Aluminium=aluminium, Canvas=canvas, Grille=grille, Grate=grate, Flat=flat)


def _save(arr, path, quality):
    h, w, _ = arr.shape
    img = bpy.data.images.new('sheet', w, h, alpha=False)
    rgba = np.ones((h, w, 4), np.float32)
    rgba[..., :3] = np.clip(arr[::-1], 0, 1)
    img.pixels.foreach_set(rgba.ravel())
    img.filepath_raw, img.file_format = path, 'JPEG'
    img.save(quality=quality)
    bpy.data.images.remove(img)


def paint(out_dir, stem='sheet'):
    n, g = SHEET, GUTTER // 2
    maps = dict(diff=np.ones((n, n, 3), np.float32), nor=np.tile(np.float32((0.5, 0.5, 1.0)), (n, n, 1)),
                arm=np.tile(np.float32((1.0, 0.6, 0.0)), (n, n, 1)))
    for name, fn in PAINTERS.items():
        reg = REGIONS[name]
        c = Canvas(reg)
        fn(c)
        if name in RUN_MATS:
            c.periodic_band()
        x, y, w, h = reg.px
        layers = dict(diff=c.colour(), nor=c.normal(reg.strip),
                      arm=np.dstack([np.clip(c.ao, 0, 1), np.clip(c.rough, 0.04, 1), np.clip(c.metal, 0, 1)]))
        for k, a in layers.items():               # bleed half the gutter round it (the strips wrap along u by themselves)
            a = np.pad(a, ((g, g), (0, 0) if reg.strip else (g, g), (0, 0)), 'edge')
            maps[k][y - g:y + h + g, (x if reg.strip else x - g):x + w + (0 if reg.strip else g)] = a
    os.makedirs(out_dir, exist_ok=True)
    paths = {k: os.path.join(out_dir, f'{stem}_{k}.jpg') for k in maps}
    for k, a in maps.items():
        _save(a, paths[k], QUALITY[k])
    return paths
