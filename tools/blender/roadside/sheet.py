"""The roadside kit's one texture sheet, painted with numpy (nothing scanned, nothing procedural at run time).

paint(out_dir) writes three JPEGs and returns their paths:
  sheet_diff.jpg   base colour (sRGB), weathering baked in
  sheet_nor.jpg    tangent-space normals, +Y up (OpenGL / glTF), from each region's height field
  sheet_arm.jpg    R ambient occlusion, G roughness, B metalness (the glTF packing)
The layout is geo.REGIONS: strips that span the sheet and repeat along u, then a row of tiles. Each painter below
works in metres on its own region (X along u, Y up), with the features the geometry also has (drain slots, splice
bolts, grate bars) read from the builders' numbers, so paint and mesh agree at every level.
"""
import math
import os

import bpy
import numpy as np

import freeway as F
import street as St
from geo import GUTTER, REGIONS, S

SCALE = 1                       # sheet pixels per reference pixel
QUALITY = dict(diff=88, nor=90, arm=85)
ZINC, CONCRETE, IRON = (0.60, 0.62, 0.63), (0.61, 0.60, 0.57), (0.17, 0.155, 0.14)
GRIME, RUST, RUBBER = (0.31, 0.29, 0.26), (0.40, 0.22, 0.11), (0.07, 0.07, 0.07)


def ramp(a, lo, hi):
    return np.clip((a - lo) / (hi - lo), 0.0, 1.0)


class Canvas:
    def __init__(self, reg):
        _, _, w, h = (v * SCALE for v in reg.px)
        self.w, self.h, self.um, self.vm, self.wrap = w, h, reg.um, reg.vm, reg.tile
        self.pu, self.pv = reg.um / w, reg.vm / h                # metres per pixel
        self.px = math.sqrt(self.pu * self.pv)
        self.X, self.Y = np.meshgrid((np.arange(w) + 0.5) * self.pu, (h - np.arange(h) - 0.5) * self.pv)
        self.col = np.zeros((h, w, 3), np.float32)
        self.hgt, self.rough, self.metal, self.ao = (np.full((h, w), v, np.float32) for v in (0.0, 0.6, 0.0, 1.0))

    def noise(self, size, seed, beta=2.4, sx=1.0, sy=1.0):
        """Fractal noise that repeats over the region, unit variance; features about `size` metres, drawn out
        along u by sx or along v by sy."""
        fx = np.fft.fftfreq(self.w, self.pu)[None, :] * sx
        fy = np.fft.fftfreq(self.h, self.pv)[:, None] * sy
        f = np.maximum(np.hypot(fx, fy) * size, 1e-9)
        amp = np.where(f < 1, f * f, f ** (-beta / 2))
        n = np.fft.ifft2(amp * np.exp(2j * np.pi * np.random.default_rng(seed).random((self.h, self.w)))).real
        return (n / n.std()).astype(np.float32)

    def dx(self, cx):
        d = self.X - cx
        return (d + self.um / 2) % self.um - self.um / 2 if self.wrap else d

    def disc(self, cx, cy, r, soft=None):
        return np.clip((r - np.hypot(self.dx(cx), self.Y - cy)) / (soft or self.px) + 0.5, 0, 1)

    def box(self, cx, cy, hx, hy, soft=None):
        d = np.maximum(np.abs(self.dx(cx)) - hx, np.abs(self.Y - cy) - hy)
        return np.clip(-d / (soft or self.px) + 0.5, 0, 1)

    def dome(self, cx, cy, r, height):
        return height * np.sqrt(np.clip(1 - (np.hypot(self.dx(cx), self.Y - cy) / r) ** 2, 0, 1))

    def fill(self, rgb, rough, metal=0.0):
        self.col[:], self.rough[:], self.metal[:] = rgb, rough, metal

    def shade(self, k):
        self.col *= k[..., None]

    def lay(self, mask, rgb=None, k=1.0, rough=None, metal=None, ao=None, height=None):
        """Blend towards a colour and surface where the mask is set; `height` adds (metres)."""
        m = np.clip(mask * k, 0, 1)
        if rgb is not None:
            self.col += (np.asarray(rgb, np.float32) - self.col) * m[..., None]
        for name, v in (('rough', rough), ('metal', metal), ('ao', ao)):
            if v is not None:
                a = getattr(self, name)
                a += (v - a) * m
        if height is not None:
            self.hgt += height * m

    def normal(self, periodic):
        """Tangent-space normal colours from the height field (u wraps for strips, v for repeating ones)."""
        h = np.pad(self.hgt, ((1, 1), (0, 0)), 'wrap' if periodic else 'edge')
        h = np.pad(h, ((0, 0), (1, 1)), 'wrap' if (self.wrap or periodic) else 'edge')
        du = (h[1:-1, 2:] - h[1:-1, :-2]) / (2 * self.pu)
        dv = (h[:-2, 1:-1] - h[2:, 1:-1]) / (2 * self.pv)
        n = np.dstack([-du, -dv, np.ones_like(du)])
        return n / np.linalg.norm(n, axis=2, keepdims=True) * 0.5 + 0.5


# ---------------------------------------------------------------- strips
def _concrete(c, seed, rgb=CONCRETE):
    c.fill(rgb, 0.86)
    fine = c.noise(0.02, seed + 1, beta=1.2)
    c.shade(1 + 0.06 * c.noise(0.5, seed) + 0.035 * fine)
    c.hgt += 0.0004 * fine
    c.lay(c.noise(0.012, seed + 2, beta=0.6) > 2.7, (0.36, 0.35, 0.33), ao=0.6, height=-0.0015)     # bug holes


def barrier(c):
    """The safety shape developed: reveal, lower slope, upper face, then the top (F.NJ_DEV, F.NJ_TOP_V)."""
    reveal, brk, edge = F.NJ_DEV[1:]
    face = c.Y < edge
    _concrete(c, 100)
    c.shade(1 + 0.03 * c.noise(0.03, 104, sx=25))                                 # the form's long drag marks
    c.lay((1 - ramp(c.Y, 0.0, 0.32)) ** 1.5 * (0.6 + 0.2 * c.noise(0.3, 105)), GRIME, 0.6)       # road spray
    run = c.noise(0.05, 106, sy=14)
    c.lay(ramp(run, 0.3, 1.7) * ramp(c.Y, 0.2, edge) * face, (0.33, 0.31, 0.28), 0.55, rough=0.92)   # rain streaks
    c.lay(ramp(c.noise(0.07, 107, sy=10), 1.1, 2.1) * ramp(c.Y, 0.45, edge) * face, (0.74, 0.73, 0.70), 0.4)
    rub = ramp(c.noise(0.25, 108, sx=8), 0.8, 1.8) * ramp(c.Y, 0.06, 0.16) * (1 - ramp(c.Y, 0.36, 0.56))
    c.lay(rub, RUBBER, 0.8, rough=0.6)                                            # tyre scuffs up the slope
    c.lay(ramp(c.noise(0.012, 109, beta=1.0, sx=70), 2.0, 2.6) * ramp(c.Y, 0.25, 0.4) * (1 - ramp(c.Y, 0.55, 0.7)),
          (0.72, 0.71, 0.68), 0.7, height=-0.0008)                                # scrapes at bumper height
    for y in (reveal, brk):                                                       # worn, lighter breaks
        c.shade(1 + 0.07 * c.box(0, y, 9, 0.004, 0.006))
    c.shade(1 - 0.25 * (1 - ramp(c.Y, 0.0, 0.035)))
    seam = c.box(F.BARRIER_L / 2, 0, 0.003, edge, 0.004)                          # where two form panels met
    c.lay(seam, (0.45, 0.44, 0.42), 0.5, height=0.001)
    c.lay(1 - ramp(np.abs(c.dx(0)), 0.0, 0.05), (0.27, 0.26, 0.24), 0.7, ao=0.6)  # the joint between modules
    for s, half in F.DRAINS:
        c.lay(c.box(s, 0, half + 0.03, reveal + 0.05, 0.05), GRIME, 0.5)
        c.lay(c.box(s, 0, half, reveal), (0.02, 0.02, 0.02), rough=0.95, ao=0.1)
    for s, y in F.LIFTS:
        v = F.nj_dev(y)
        c.lay(c.box(s, v - 0.13, 0.012, 0.12, 0.012) * (0.5 + 0.3 * run), RUST, 0.55)
        c.lay(c.disc(s, v, 0.022), (0.03, 0.03, 0.03), ao=0.15, height=-0.012)
    top = ramp(c.Y, edge - 0.004, edge + 0.004)                                   # the top: bleached, speckled
    c.shade(1 + 0.06 * top)
    c.lay(top * (c.noise(0.02, 110, beta=1.0) > 1.9), (0.30, 0.29, 0.27), 0.6)


def _zinc(c, seed, k=1.0):
    """Galvanized steel; k scales the large patches (the plain strip is seen enlarged on thick members)."""
    c.fill(ZINC, 0.52, 0.8)
    patch = c.noise(0.35, seed)
    c.shade(1 + 0.035 * c.noise(0.012, seed + 1, beta=1.0) + 0.07 * k * patch)   # spangle, duller patches
    c.rough += 0.06 * patch
    c.lay(ramp(c.noise(0.12, seed + 2), 1.0, 2.1), (0.74, 0.75, 0.75), 0.5 * k, rough=0.72, metal=0.5)   # white bloom
    c.lay(c.noise(0.01, seed + 3, beta=0.8) > 2.9, RUST, 0.7, rough=0.8, metal=0.2)                  # rust specks


def rail(c):
    """The W beam developed edge to edge, one module long: splice bolts at the ends, the post bolt in the middle."""
    v, L = F.rail_v, F.GR_SPACING
    _zinc(c, 200)
    dirt = 0.45 + 0.55 * ramp(c.noise(0.2, 204, sx=4), -1.0, 1.5)
    valley = c.box(0, v(0.0), 9, 0.022, 0.02)
    c.lay(valley * dirt, GRIME, 0.6, rough=0.85, metal=0.3, ao=0.75)              # dirt lies in the valley
    c.lay((1 - ramp(c.Y, v(-0.150), v(-0.100))) * dirt, GRIME, 0.55, rough=0.85, metal=0.35)   # and under the rail
    for y, seed in ((-0.097, 205), (0.097, 207)):                                 # scrapes along the crowns
        on = c.box(0, v(y), 9, 0.02, 0.02)
        c.lay(ramp(c.noise(0.3, seed, sx=30), 1.1, 1.9) * on, (0.19, 0.19, 0.19), 0.65, rough=0.6, metal=0.4)
        c.lay(ramp(c.noise(0.2, seed + 1, sx=45), 1.7, 2.3) * on, (0.82, 0.83, 0.84), 0.7, rough=0.34, metal=0.95)
    c.hgt += 0.0027 * c.box(0, 0, F.LAP, 9, 0.002)                                # the lapped rail stands proud
    c.shade(1 - 0.3 * c.box(F.LAP, 0, 0.002, 9, 0.003))

    def bolt(s, y, r, slot):
        c.lay(c.box(s, y - 0.03, 0.003, 0.022, 0.005), RUST, 0.25, rough=0.8)
        c.lay(c.box(s, y, *slot), (0.10, 0.10, 0.10), ao=0.4, metal=0.2)
        c.lay(c.disc(s, y, r), (0.66, 0.68, 0.69), rough=0.45, metal=0.85)
        c.hgt += c.dome(s, y, r, 0.006)
    for s in (F.SPLICE_S, L - F.SPLICE_S):
        for y in F.SPLICE_Y:
            bolt(s, v(y), 0.016, (0.020, 0.014))
    bolt(L / 2, v(0.0), 0.018, (0.034, 0.011))
    for y in (0.0, c.vm):                                                         # the cut edges rust first
        c.lay(c.box(0, y, 9, 0.005, 0.006), RUST, 0.45, rough=0.8, metal=0.3)


def galvanized(c):
    _zinc(c, 300, 0.5)


def concrete(c):
    _concrete(c, 400)
    c.lay(ramp(c.noise(0.05, 404, sy=6), 0.6, 2.0), (0.36, 0.34, 0.31), 0.35)


def wall(c):
    """One precast panel: a fluted face inside a plain margin, streaked from the joint above."""
    _concrete(c, 500, (0.63, 0.60, 0.55))
    t = c.X / (c.um / 60) % 1.0                                                   # 60 flutes between the posts
    rib = np.clip((0.5 - np.abs(t - 0.5)) * 4 - 0.5, 0, 1)
    rib *= c.box(c.um / 2, c.vm / 2, c.um / 2 - 0.10, c.vm / 2 - 0.07, 0.02)
    c.hgt += 0.016 * rib
    c.shade(0.80 + 0.20 * rib)
    c.ao[:] = 0.55 + 0.45 * rib
    c.lay(ramp(c.noise(0.06, 504, sy=20), 0.4, 1.8) * ramp(c.Y, 0.15, c.vm) ** 1.5, (0.30, 0.28, 0.25), 0.55)
    c.lay(ramp(c.noise(0.4, 505), 1.2, 2.2), (0.80, 0.79, 0.76), 0.3)             # efflorescence
    c.lay(1 - ramp(np.minimum(c.Y, c.vm - c.Y), 0.0, 0.012), (0.20, 0.19, 0.18), 0.8, ao=0.5)    # the joints


def wood(c):
    c.fill((0.34, 0.29, 0.24), 0.88)
    grain = c.noise(0.004, 600, beta=1.0, sx=40)
    c.shade(1 + 0.12 * grain + 0.10 * c.noise(0.1, 601, sx=10))
    c.hgt += 0.0005 * grain
    c.lay(ramp(c.noise(0.15, 602, sx=6), 0.0, 1.5), (0.43, 0.42, 0.39), 0.5)      # weathered grey
    c.lay(ramp(c.noise(0.006, 603, beta=0.8, sx=80), 2.0, 2.6), (0.10, 0.08, 0.07), ao=0.5, height=-0.002)   # checks


def sign_back(c):
    """One aluminium extrusion: mill finish drawn along it, a seam at each edge, a clip bolt now and then."""
    c.fill((0.66, 0.67, 0.68), 0.42, 0.9)
    brush = c.noise(0.003, 700, beta=0.6, sx=80)
    c.shade(1 + 0.04 * brush)
    c.rough += 0.05 * brush
    c.lay(ramp(c.noise(0.3, 701), 0.8, 2.0), (0.55, 0.56, 0.56), 0.35, rough=0.6)
    c.lay(1 - ramp(np.minimum(c.Y, c.vm - c.Y), 0.0, 0.012), (0.33, 0.34, 0.35), 0.8, ao=0.5, height=-0.003)
    for k in range(10):
        x = (k + 0.5) * c.um / 10
        c.lay(c.disc(x, 0.04, 0.010), (0.5, 0.51, 0.52), ao=0.8)
        c.hgt += c.dome(x, 0.04, 0.010, 0.004)


def post(c):
    """One face of a perforated square post: a hole every inch."""
    _zinc(c, 800)
    d = np.hypot((c.X / 0.0254 % 1.0 - 0.5) * 0.0254, c.Y - c.vm / 2)
    c.lay(np.clip((0.0055 - d) / c.px + 0.5, 0, 1), (0.03, 0.03, 0.03), rough=1.0, metal=0.0, ao=0.15, height=-0.004)
    c.shade(1 + 0.08 * (1 - ramp(np.minimum(c.Y, c.vm - c.Y), 0.0, 0.006)))       # the rounded corners catch light


def barrel(c):
    """Round the sand barrel once, ground to rim: moulded yellow plastic, scuffed and splashed."""
    c.fill((0.95, 0.70, 0.03), 0.5)
    fade = c.noise(0.5, 900)
    c.shade(1 + 0.04 * fade + 0.015 * c.noise(0.01, 901, beta=1.0))
    c.lay(ramp(fade, 1.0, 2.2), (0.96, 0.80, 0.30), 0.3)                          # sun-bleached
    for y in F.BARREL_RIBS:
        g = c.box(0, y, 9, 0.012, 0.012)
        c.lay(g, (0.55, 0.38, 0.05), 0.5, ao=0.6, height=-0.006)
    c.shade(1 - 0.3 * ramp(c.Y, 0.80, 0.85))                                      # under the lid's skirt
    c.lay((1 - ramp(c.Y, 0.0, 0.16)) ** 1.5 * (0.7 + 0.2 * c.noise(0.2, 902)), (0.40, 0.36, 0.30), 0.55, rough=0.85)
    scuff = ramp(c.noise(0.3, 903, sx=6), 1.3, 2.1) * ramp(c.Y, 0.1, 0.2) * (1 - ramp(c.Y, 0.6, 0.75))
    c.lay(scuff, RUBBER, 0.55, rough=0.65)
    c.lay(ramp(c.noise(0.01, 904, beta=1.0, sx=50), 2.1, 2.6), (0.97, 0.88, 0.60), 0.7, height=-0.0006)   # scratches
    c.shade(1 - 0.2 * c.box(0, 0, 0.004, 9, 0.005))                               # the mould's seam


# ---------------------------------------------------------------- tiles
def _iron(c, seed):
    c.fill(IRON, 0.62, 0.7)
    c.shade(1 + 0.10 * c.noise(0.05, seed) + 0.05 * c.noise(0.008, seed + 1, beta=1.0))
    c.lay(ramp(c.noise(0.12, seed + 2), 0.6, 2.0), (0.30, 0.17, 0.09), 0.3, rough=0.8, metal=0.3)


def _worn(c, raised, seed):
    """Cast iron in use: dust packed into what is low, the raised pattern polished by tyres."""
    c.hgt += 0.004 * raised
    c.lay(1 - raised, (0.31, 0.29, 0.26), 0.8, rough=0.93, metal=0.05, ao=0.7)
    c.lay(raised * (0.5 + 0.3 * c.noise(0.15, seed)), (0.36, 0.35, 0.34), 0.7, rough=0.36, metal=0.9)


def manhole(c):
    """A cover in its frame: square studs, a ribbed ring, two pick holes (no lettering)."""
    x, y = c.X - St.MH_R, c.Y - St.MH_R
    r, cover = np.hypot(x, y), St.MH_COVER
    _iron(c, 1000)
    edge = lambda a, lo, hi: np.clip((a - lo) / c.px + 0.5, 0, 1) * np.clip((hi - a) / c.px + 0.5, 0, 1)
    stud = lambda a: np.clip((0.013 - np.abs((a / 0.045 + 0.5) % 1.0 - 0.5) * 0.045) / c.px + 0.5, 0, 1)
    raised = stud(x) * stud(y) * edge(r, 0.085, cover - 0.065)
    raised += (np.cos(36 * np.arctan2(y, x)) > 0.2) * edge(r, cover - 0.05, cover - 0.012)
    raised += edge(r, -1, 0.06) + edge(r, cover + 0.012, 1)                       # the boss, the frame
    _worn(c, np.clip(raised, 0, 1), 1003)
    c.lay(edge(r, cover - 0.004, cover + 0.004), (0.02, 0.02, 0.02), ao=0.1, rough=1.0, metal=0.0, height=-0.006)
    for sx in (-1, 1):
        c.lay(c.box(St.MH_R + sx * 0.25, St.MH_R, 0.016, 0.008), (0.02, 0.02, 0.02), ao=0.1, metal=0.0, height=-0.008)


def grate(c):
    """An inlet grate from above: frame, bars across the travel direction, two cross ribs, the dark below."""
    w, l, f = St.GRATE_W, St.GRATE_L, St.GRATE_FRAME
    _iron(c, 1100)
    bars = sum(c.box(w, l - St.grate_bar_z(k), w, St.GRATE_BAR) for k in range(St.GRATE_BARS))
    ribs = sum(c.box(w + x, l, 0.006, l) for x in (-0.085, 0.085))
    frame = 1 - c.box(w, l, w - f, l - f)
    solid = np.clip(bars + ribs + frame, 0, 1)
    c.hgt += 0.03 * solid - 0.004 * ribs * (1 - np.clip(bars + frame, 0, 1))
    c.lay(solid * (0.4 + 0.3 * c.noise(0.15, 1103)), (0.36, 0.35, 0.34), 0.7, rough=0.38, metal=0.9)   # worn tops
    c.lay(1 - solid, (0.012, 0.012, 0.012), rough=1.0, metal=0.0, ao=0.05)
    c.lay((1 - solid) * ramp(c.noise(0.08, 1104), 0.9, 1.5), (0.20, 0.16, 0.10), 0.85, ao=0.5)          # caught leaves
    c.lay(frame * (1 - ramp(np.minimum(np.minimum(c.X, 2 * w - c.X), np.minimum(c.Y, 2 * l - c.Y)), 0.0, 0.02)),
          (0.28, 0.26, 0.23), 0.7, rough=0.9, metal=0.1)                          # grit against the frame


def cabinet(c):
    """The controller cabinet's front: bare aluminium, the door's edge, the louvres, drips and old tape marks."""
    c.fill((0.63, 0.64, 0.65), 0.45, 0.85)
    brush = c.noise(0.004, 1200, beta=0.6, sy=60)
    c.shade(1 + 0.03 * brush + 0.05 * c.noise(0.4, 1201))
    c.rough += 0.05 * brush
    w, y0, y1 = St.CAB_DOOR
    cx, cy, hx, hy = St.CAB_W, (y0 + y1) / 2 - St.CAB_Y0, w, (y1 - y0) / 2
    seam = c.box(cx, cy, hx + 0.004, hy + 0.004) - c.box(cx, cy, hx - 0.004, hy - 0.004)
    c.lay(seam, (0.10, 0.10, 0.11), 0.9, ao=0.4, height=-0.003)
    vw, v0, v1 = St.CAB_VENT
    slat = (c.Y - (v0 - St.CAB_Y0)) / ((v1 - v0) / St.SLATS) % 1.0
    vent = c.box(cx, (v0 + v1) / 2 - St.CAB_Y0, vw, (v1 - v0) / 2)
    c.lay(vent, (0.52, 0.53, 0.54), 0.5 * (1 - slat))
    c.lay(vent * (slat > 0.8), (0.03, 0.03, 0.03), ao=0.2, metal=0.0, rough=0.9)
    c.hgt += 0.018 * vent * (1 - slat) * (slat <= 0.8)
    c.lay(ramp(c.noise(0.05, 1202, sy=14), 0.5, 1.9) * ramp(c.Y, 0.5, c.vm), (0.36, 0.35, 0.33), 0.4, rough=0.7,
          metal=0.4)                                                              # drips from the hood
    c.lay((1 - ramp(c.Y, 0.0, 0.3)) ** 1.5 * (0.6 + 0.2 * c.noise(0.2, 1203)), GRIME, 0.6, rough=0.85, metal=0.2)
    c.lay(c.box(0.30, 1.02, 0.09, 0.06) * (0.6 + 0.2 * c.noise(0.03, 1204)), (0.72, 0.71, 0.68), 0.6, rough=0.8,
          metal=0.1)                                                              # where a notice was taped
    c.lay(c.box(0.74, 0.60, 0.05, 0.035) * (0.6 + 0.2 * c.noise(0.03, 1205)), (0.70, 0.69, 0.66), 0.5, rough=0.8,
          metal=0.1)


def hazard(c):
    """The terminal's face: yellow and black stripes falling towards the traffic side (-x, the tile's left)."""
    stripe = (c.Y - c.X) / (0.076 * math.sqrt(2) * 2) % 1.0
    black = np.clip((np.abs(stripe - 0.5) - 0.25) / (c.px / 0.215) + 0.5, 0, 1)
    c.fill((0.92, 0.72, 0.05), 0.38)
    c.lay(black, (0.045, 0.045, 0.05))
    c.shade(1 + 0.04 * c.noise(0.1, 1300))
    c.lay((1 - ramp(c.Y, 0.0, 0.2)) ** 1.5 * (0.6 + 0.2 * c.noise(0.1, 1301)), GRIME, 0.55, rough=0.8)
    c.lay(ramp(c.noise(0.008, 1302, beta=1.0, sx=6), 2.7, 3.1), (0.62, 0.60, 0.54), 0.7, rough=0.6)    # chips
    for x in (0.035, c.um - 0.035):
        for y in (0.04, c.vm - 0.04):
            c.lay(c.disc(x, y, 0.012), (0.6, 0.62, 0.63), rough=0.5, metal=0.8)
            c.hgt += c.dome(x, y, 0.012, 0.004)


def plain(rgb, rough, metal=0.0, dirt=0.2):
    def paint(c):
        c.fill(rgb, rough, metal)
        c.shade(1 + 0.05 * c.noise(0.08, 1400) + 0.03 * c.noise(0.006, 1401, beta=1.0))
        c.lay(ramp(c.noise(0.05, 1402), 0.8, 2.0), GRIME, dirt, rough=0.8)
    return paint


def reflector(rgb):
    def paint(c):
        k = 2 * math.pi / 0.012                                                   # the sheeting's cells
        cells = sum(np.cos(k * (c.X * math.cos(a) + c.Y * math.sin(a))) for a in (0.0, math.pi / 3, 2 * math.pi / 3))
        c.fill(rgb, 0.22)
        c.shade(0.93 + 0.035 * cells)
        c.hgt += 0.0003 * cells
    return paint


PAINTERS = dict(Barrier=barrier, Rail=rail, Galvanized=galvanized, Concrete=concrete, Wall=wall, Wood=wood,
                SignBack=sign_back, Post=post, Barrel=barrel, Manhole=manhole, Grate=grate, Cabinet=cabinet,
                Hazard=hazard, SteelDark=plain((0.05, 0.052, 0.055), 0.55, 0.2), Plastic=plain((0.84, 0.84, 0.81), 0.5),
                PaintYellow=plain((0.86, 0.64, 0.06), 0.5), Reflector=reflector((0.94, 0.94, 0.91)),
                ReflectorAmber=reflector((0.98, 0.66, 0.08)))


def _save(arr, path, quality):
    h, w, _ = arr.shape
    img = bpy.data.images.new('sheet', w, h, alpha=False)
    rgba = np.ones((h, w, 4), np.float32)
    rgba[..., :3] = np.clip(arr[::-1], 0, 1)
    img.pixels.foreach_set(rgba.ravel())
    img.filepath_raw, img.file_format = path, 'JPEG'
    img.save(quality=quality)
    bpy.data.images.remove(img)


def paint(out_dir, painters=None, stem='sheet', quality=QUALITY):
    """The sheet of `painters` (region name -> painter; default: the roadside kit's) as <stem>_diff / _nor / _arm.jpg."""
    painters = painters or PAINTERS
    n = S * SCALE
    maps = dict(diff=np.full((n, n, 3), 0.5, np.float32), nor=np.full((n, n, 3), (0.5, 0.5, 1.0), np.float32),
                arm=np.full((n, n, 3), (1.0, 0.6, 0.0), np.float32))
    for name, fn in painters.items():
        reg = REGIONS[name]
        c = Canvas(reg)
        fn(c)
        x, y, pad = reg.px[0] * SCALE, reg.px[1] * SCALE, reg.pad * SCALE
        layers = dict(diff=c.col, nor=c.normal(reg.periodic),
                      arm=np.dstack([c.ao, np.clip(c.rough, 0.05, 1), np.clip(c.metal, 0, 1)]))
        for k, a in layers.items():              # bleed into the gutter: what repeats wraps, the rest runs on
            a = np.pad(a, ((pad, pad), (0, 0), (0, 0)), 'wrap' if reg.periodic else 'edge')
            if not reg.tile:
                a = np.pad(a, ((0, 0), (pad, pad), (0, 0)), 'wrap' if reg.periodic else 'edge')
            x0 = x - (0 if reg.tile else pad)
            maps[k][y - pad:y - pad + a.shape[0], x0:x0 + a.shape[1]] = a
    paths = {}
    for k, a in maps.items():
        paths[k] = os.path.join(out_dir, f'{stem}_{k}.jpg')
        _save(a, paths[k], quality[k])
    return paths
