"""shops: what a shop window shows, painted from small modelled shops.

  blender -b --factory-startup -P tools/blender/buildings/shops.py -- [--only cafe,books] [--samples 96] [--out dir]

Builds twelve small shops from code (KINDS below: a clothes shop, a grocer, a bakery, a cafe, a book shop, a florist, a
barber, a diner, a bank or phone shop, a hardware shop, a bar, an empty shop with paper on its glass), renders each twice
in Cycles under its own lamps and packs the pictures into one atlas:

  samples/public/buildings/shops.webp   2048 x 2048, RGBA: 4 columns x 3 rows of cells 512 x 672 px (row 0 at the top);
                                        in a cell, the room (512 x 384) over the window display (512 x 288)

  room     the shop's box, 3.2 m wide, 3.0 m high and 3.6 m deep behind the glass, from a point 4.2 m in front of the
           middle of the glass whose view is exactly the glass: any point (x, y, depth d) of the box is at
           0.5 + (x / 3.2 - 0.5) s, 0.5 + (y / 3.0 - 0.5) s with s = 4.2 / (4.2 + d) (world/ShopWindows.js casts the
           view ray into the box and looks the point up: walls, floor and ceiling with their light, from one read)
  display  what stands in the window, 0.45 m behind the glass, seen square on: 3.2 m wide, from 0.45 to 2.25 m over the
           floor (160 px a metre); alpha: 24 / 255 where there is nothing (so WebP and a premultiplying decoder keep the
           colour spread under it, and the mips have no dark rims), 1 where there is something

  cards    the 32 px left at the foot: four "OPEN" cards (64 x 32 px, 0.36 m wide on a door) and four plates of opening
           hours (32 x 32 px, 0.24 m), side by side from the left

Everything is modelled or drawn here: no brand, no lettering but OPEN (scribbled menu lines, colour-block posters).
The numbers above are shared with src/world/ShopWindows.js (SHOP_ATLAS); test/building-kit.mjs holds the two together.
"""
import math
import os
import random
import sys

import bpy
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(HERE))
import export_game  # noqa: E402

W, H, D, EYE = 3.2, 3.0, 3.6, 4.2                 # the room, and how far in front of the glass its picture is taken
SHOW_Y0, SHOW_Y1 = 0.45, 2.25                     # the display picture's heights
ROOM_PX, SHOW_PX = (512, 384), (512, 288)
COLS, SIZE, FLOOR = 4, 2048, 24 / 255
QUALITY = 74


# ------------------------------------------------------------------ building
class Shop:
    """Faces by material: boxes, lathes, tubes, balls and cards in the room's frame (x right, y in from the glass, z up)."""

    def __init__(self, seed):
        self.m, self.r = {}, random.Random(seed)

    def _add(self, mat, V, F, smooth=False):
        v, f, s = self.m.setdefault(mat, ([], [], []))
        n = len(v)
        v += V
        f += [tuple(i + n for i in q) for q in F]
        s += [smooth] * len(F)

    def box(self, a, b, mat, rot=0.0):
        (x0, y0, z0), (x1, y1, z1) = a, b
        V = [(x, y, z) for z in (z0, z1) for y in (y0, y1) for x in (x0, x1)]
        if rot:
            cx, cy, c, s = (x0 + x1) / 2, (y0 + y1) / 2, math.cos(rot), math.sin(rot)
            V = [(cx + (x - cx) * c - (y - cy) * s, cy + (x - cx) * s + (y - cy) * c, z) for x, y, z in V]
        self._add(mat, V, [(0, 2, 3, 1), (4, 5, 7, 6), (0, 1, 5, 4), (2, 6, 7, 3), (0, 4, 6, 2), (1, 3, 7, 5)])

    def lathe(self, prof, c, mat, n=20, sy=1.0, sx=1.0):
        """prof: (radius, height) from the foot up, round the vertical through c (x, y, z)."""
        V, F = [], []
        for r, z in prof:
            for k in range(n):
                t = 2 * math.pi * k / n
                V.append((c[0] + r * sx * math.cos(t), c[1] + r * sy * math.sin(t), c[2] + z))
        for i in range(len(prof) - 1):
            for k in range(n):
                a, b = i * n + k, i * n + (k + 1) % n
                F.append((a, b, b + n, a + n))
        F.append(tuple(range(n))[::-1])
        F.append(tuple(range((len(prof) - 1) * n, len(prof) * n)))
        self._add(mat, V, F, True)

    def cyl(self, x, y, z0, z1, r, mat, n=16):
        self.lathe([(r, 0), (r, z1 - z0)], (x, y, z0), mat, n)

    def ball(self, c, r, mat, n=14, sz=1.0, sx=1.0, sy=1.0):
        self.lathe([(max(1e-4, r * math.cos(a)), r * sz * math.sin(a)) for a in [(-0.5 + k / 9) * math.pi for k in range(10)]], c, mat, n, sy, sx)

    def tube(self, a, b, r, mat, n=8):
        a, b = np.array(a, float), np.array(b, float)
        d = (b - a) / np.linalg.norm(b - a)
        u = np.cross(d, (0, 0, 1) if abs(d[2]) < 0.9 else (1, 0, 0))
        u /= np.linalg.norm(u)
        v = np.cross(d, u)
        V = [tuple(p + r * (math.cos(2 * math.pi * k / n) * u + math.sin(2 * math.pi * k / n) * v)) for p in (a, b) for k in range(n)]
        self._add(mat, V, [(k, (k + 1) % n, (k + 1) % n + n, k + n) for k in range(n)] + [tuple(range(n))[::-1], tuple(range(n, 2 * n))], True)

    def ring(self, c, R, r, mat, axis='z', n=22, m=8):
        """A torus about an axis through c: a tyre, a doughnut, a wheel rim."""
        V, F = [], []
        for i in range(n):
            t = 2 * math.pi * i / n
            for j in range(m):
                p = 2 * math.pi * j / m
                q, h = R + r * math.cos(p), r * math.sin(p)
                e = (q * math.cos(t), q * math.sin(t), h)
                e = e if axis == 'z' else (e[0], e[2], e[1]) if axis == 'y' else (e[2], e[0], e[1])
                V.append(tuple(c[k] + e[k] for k in range(3)))
        for i in range(n):
            for j in range(m):
                F.append((i * m + j, ((i + 1) % n) * m + j, ((i + 1) % n) * m + (j + 1) % m, i * m + (j + 1) % m))
        self._add(mat, V, F, True)

    def card(self, x0, x1, z0, z1, y, mat, lean=0.0):
        self._add(mat, [(x0, y, z0), (x1, y, z0), (x1, y + lean, z1), (x0, y + lean, z1)], [(0, 1, 2, 3)])

    # ---- things
    def pick(self, *a):
        return self.r.choice(a)

    def goods(self, x0, x1, y0, y1, z, h, what):
        """A row of goods on a shelf z, up to h high, from x0 to x1."""
        R, x = self.r, x0
        at = None
        while x < x1 - 0.04 and x != at:                                # (x stays: nothing more fits)
            at = x
            if what == 'books':
                w, t = R.uniform(0.018, 0.05), h * R.uniform(0.66, 0.96)
                if R.random() < 0.06:
                    x += R.uniform(0.04, 0.12)
                    continue
                self.box((x, y0 + R.uniform(0, 0.03), z), (min(x + w, x1), y1, z + t), R.choice(SPINES))
                x += w + 0.002
            elif what == 'boxes':
                w, t = R.uniform(0.07, 0.17), h * R.uniform(0.5, 0.95)
                c = R.choice(PACKS)
                for _ in range(R.randint(1, 3)):
                    if x + w > x1:
                        break
                    self.box((x, y0 + 0.01, z), (x + w - 0.006, y1, z + t), c)
                    self.card(x + w * 0.12, x + w * 0.82, z + t * 0.35, z + t * 0.72, y0 + 0.006, R.choice(LABELS))
                    x += w
            elif what == 'jars':
                r, t = R.uniform(0.035, 0.05), h * R.uniform(0.5, 0.8)
                c = R.choice(JAMS)
                for _ in range(R.randint(2, 4)):
                    if x + 2 * r > x1:
                        break
                    self.lathe([(r * 0.9, 0), (r, 0.01), (r, t * 0.8), (r * 0.75, t * 0.86)], (x + r, y0 + r + 0.01, z), c, 12)
                    self.cyl(x + r, y0 + r + 0.01, z + t * 0.86, z + t, r * 0.8, R.choice(LIDS), 12)
                    x += 2 * r + 0.008
            elif what == 'bottles':
                r, t = R.uniform(0.032, 0.042), h * R.uniform(0.78, 0.97)
                c = R.choice(GLASSES)
                for _ in range(R.randint(1, 4)):
                    if x + 2 * r > x1:
                        break
                    self.bottle(x + r, y0 + r + 0.01, z, r, t, c)
                    x += 2 * r + 0.012
            elif what == 'folded':
                w = R.uniform(0.24, 0.3)
                if x + w > x1:
                    break
                n = R.randint(3, 6)
                for k in range(n):
                    q = h * 0.8 / 6
                    self.box((x + R.uniform(0, 0.012), y0 + 0.01, z + k * q), (x + w - R.uniform(0, 0.012), y1, z + (k + 0.86) * q), R.choice(CLOTHS))
                x += w + 0.05
            elif what == 'bread':
                w = R.uniform(0.16, 0.26)
                if x + w > x1:
                    break
                self.ball((x + w / 2, (y0 + y1) / 2, z + 0.055), 0.07, R.choice(CRUSTS), 12, 0.85, w / 0.14, 1.2)
                x += w + 0.03
            else:                                                       # tins of paint
                r = R.uniform(0.07, 0.085)
                if x + 2 * r > x1:
                    break
                self.cyl(x + r, y0 + r + 0.01, z, z + 0.19, r, 'tin')
                self.cyl(x + r, y0 + r + 0.01, z + 0.03, z + 0.15, r * 1.02, R.choice(PACKS))
                x += 2 * r + 0.02

    def bottle(self, x, y, z, r, t, c):
        self.lathe([(r * 0.95, 0), (r, 0.01), (r, t * 0.58), (r * 0.4, t * 0.74), (r * 0.36, t * 0.95)], (x, y, z), c, 12)
        self.cyl(x, y, z + t * 0.93, z + t, r * 0.42, self.pick('gold', 'black', 'red'), 10)
        self.lathe([(r * 1.02, t * 0.2), (r * 1.02, t * 0.46)], (x, y, z), self.pick('cream', 'white', 'red', 'black'), 12)

    def shelves(self, x0, x1, y0, y1, zs, what, frame='wood', back=None, side=False):
        """A shelf unit from y0 (front) to y1, boards at the heights zs, its goods; side: it stands along a side wall."""
        t = 0.025
        if side:                                                        # along y at x0 .. x1: goods as boxes seen end on
            for z, zn in zip(zs, zs[1:]):
                self.box((x0, y0, z - t), (x1, y1, z), frame)
                y = y0 + 0.02
                while y < y1 - 0.06:
                    w = self.r.uniform(0.03, 0.05) if what == 'books' else self.r.uniform(0.07, 0.2)
                    c = self.r.choice(dict(books=SPINES, bottles=GLASSES, folded=CLOTHS, jars=JAMS).get(what, PACKS))
                    h = (zn - z - t) * self.r.uniform(0.55, 0.92)
                    if what == 'bread':
                        self.ball(((x0 + x1) / 2, y + 0.1, z + 0.06), 0.075, self.r.choice(CRUSTS), 10, 0.85, 1.3, 1.2)
                        w = 0.21
                    elif what == 'jars':                                # rows of three from the front of the shelf
                        w = 0.1
                        for q in range(3):
                            self.cyl(x0 + 0.07 + 0.1 * q, y + 0.045, z, z + h * 0.8, 0.042, c, 10)
                            self.cyl(x0 + 0.07 + 0.1 * q, y + 0.045, z + h * 0.8, z + h * 0.92, 0.036, self.r.choice(LIDS), 10)
                    elif what == 'boxes':
                        w = self.r.uniform(0.14, 0.26)
                        self.box((x0 + 0.03, y, z), (x1 - 0.02, min(y + w - 0.012, y1), z + h), c)
                        for sx in (x0 + 0.028, x1 - 0.018):              # a label on the side that shows
                            self._add(self.r.choice(LABELS), [(sx, y + w * 0.2, z + h * 0.3), (sx, y + w * 0.72, z + h * 0.3), (sx, y + w * 0.72, z + h * 0.7), (sx, y + w * 0.2, z + h * 0.7)], [(0, 1, 2, 3)])
                    elif self.r.random() > 0.06:
                        self.box((x0 + 0.03, y, z), (x1 - 0.02, min(y + w - 0.008, y1), z + h), c)
                    y += w
            self.box((x0, y0, zs[-1] - t), (x1, y1, zs[-1]), frame)
            for y in (y0, y1 - 0.03):
                self.box((x0, y, 0 if zs[0] < 0.6 else zs[0] - t), (x1, y + 0.03, zs[-1]), frame)
            return
        for z, zn in zip(zs, zs[1:]):
            self.box((x0, y0, z - t), (x1, y1, z), frame)
            self.goods(x0 + 0.03, x1 - 0.03, y0 + 0.02, y1 - 0.02, z, zn - z - t, what)
        self.box((x0, y0, zs[-1] - t), (x1, y1, zs[-1]), frame)
        for x in (x0, x1 - 0.03):
            self.box((x, y0, 0 if zs[0] < 0.6 else zs[0] - t), (x + 0.03, y1, zs[-1]), frame)
        if back:
            self.card(x0, x1, zs[0], zs[-1], y1 - 0.005, back)

    def pendant(self, x, y, z, r=0.15, shade='black', drop=None):
        self.tube((x, y, z + r * 0.8), (x, y, drop or H), 0.006, 'black', 6)
        self.lathe([(r, 0), (r * 0.82, r * 0.42), (r * 0.3, r * 0.75), (r * 0.12, r * 0.95)], (x, y, z), shade, 20)
        self.ball((x, y, z + 0.02), r * 0.42, 'bulb', 12)

    def stool(self, x, y, h=0.72, seat='wood'):
        self.cyl(x, y, h - 0.05, h, 0.17, seat)
        for a in range(4):
            c, s = math.cos(a * math.pi / 2 + 0.6), math.sin(a * math.pi / 2 + 0.6)
            self.tube((x + 0.1 * c, y + 0.1 * s, h - 0.05), (x + 0.19 * c, y + 0.19 * s, 0), 0.013, 'black', 6)
        self.ring((x, y, h * 0.38), 0.15, 0.01, 'black', 'z', 16, 6)

    def chair(self, x, y, face=1, mat='wood', seat='red'):
        for a in (-0.18, 0.18):
            for b in (-0.18, 0.18):
                self.tube((x + a, y + b, 0), (x + a, y + b, 0.46), 0.016, mat, 6)
            self.tube((x + face * -0.18, y + a, 0.46), (x + face * -0.23, y + a, 0.95), 0.016, mat, 6)
        self.box((x - 0.21, y - 0.21, 0.44), (x + 0.21, y + 0.21, 0.49), seat)
        self.box((x + face * -0.225 - 0.012, y - 0.2, 0.72), (x + face * -0.225 + 0.012, y + 0.2, 0.96), mat)

    def table(self, x, y, r=0.34, h=0.75, top='wood', cloth=None):
        self.cyl(x, y, h - 0.03, h, r, top, 24)
        self.cyl(x, y, 0.02, h - 0.03, 0.03, 'black')
        self.cyl(x, y, 0, 0.025, r * 0.6, 'black', 20)
        if cloth:
            self.lathe([(r * 1.06, -0.24), (r * 1.03, 0.004), (0.01, 0.005)], (x, y, h), cloth, 26)

    def cup(self, x, y, z, c='white'):
        self.cyl(x, y, z, z + 0.008, 0.07, c)
        self.lathe([(0.026, 0.008), (0.042, 0.07), (0.036, 0.068)], (x, y, z), c, 12)

    def plant(self, x, y, z, s=0.5, pot='terracotta', leaf='leaf', kind='bush', flower=None):
        R, r = self.r, 0.16 * s ** 0.5 * 1.15
        self.lathe([(r * 0.7, 0), (r, r * 1.35), (r * 1.08, r * 1.36), (r * 1.08, r * 1.6), (r * 0.9, r * 1.6)], (x, y, z), pot, 18)
        z0 = z + r * 1.5
        n = 90 if kind == 'bush' else 26
        for _ in range(n):
            a, e = R.uniform(0, 2 * math.pi), R.uniform(0.15, 1.45)
            if kind == 'bush':                                          # leaves in a ball over the pot
                q = s * R.uniform(0.25, 0.52)
                p = np.array((x + q * math.cos(a) * math.cos(e * 0.9), y + q * math.sin(a) * math.cos(e * 0.9) * 0.6, z0 + s * 0.28 + q * math.sin(e * 1.4 - 0.35)))
                w, L = s * 0.085, s * 0.2
            else:                                                       # blades from the pot: a palm, a snake plant
                p, w, L = np.array((x, y, z0 - 0.03)), s * 0.055, s * R.uniform(0.7, 1.15)
                e = R.uniform(0.75, 1.5)
            d = np.array((math.cos(a) * math.cos(e), math.sin(a) * math.cos(e) * 0.7, math.sin(e)))
            u = np.cross(d, (R.uniform(-0.4, 0.4), 1, 0.3))
            u *= w / np.linalg.norm(u)
            bend = np.array((0, 0, -0.25 * L if kind != 'bush' else -0.1 * L))
            m1, tip = p + d * L * 0.5 + bend * 0.1, p + d * L + bend
            self._add(R.choice((leaf, leaf, 'leafdark' if leaf == 'leaf' else leaf)), [tuple(p), tuple(m1 + u), tuple(tip), tuple(m1 - u)], [(0, 1, 2, 3)])
        if flower:
            for _ in range(16):
                a, e = R.uniform(0, 2 * math.pi), R.uniform(0.2, 1.3)
                q = s * R.uniform(0.42, 0.58)
                self.ball((x + q * math.cos(a) * math.cos(e), y - abs(q * math.sin(a) * math.cos(e)) * 0.7, z0 + s * 0.24 + q * math.sin(e)), s * 0.05, flower, 8, 0.7)

    def bust(self, x, y, z, cloth, skirt=None, stand=0.62, scale=1.0, lean=0.0):
        """A dressmaker's bust on a turned stand; skirt: a dress to its hem."""
        k, s0 = scale, stand
        self.cyl(x, y, z, z + 0.03, 0.15 * k, 'brass', 20)
        self.cyl(x, y, z + 0.03, z + s0 + 0.05, 0.016, 'brass')
        body = [(0.135, 0), (0.17, 0.06), (0.165, 0.14), (0.118, 0.27), (0.135, 0.38), (0.168, 0.47), (0.172, 0.53), (0.13, 0.6), (0.06, 0.64)]
        self.lathe([(r * k, h * k) for r, h in body], (x, y, z + s0), cloth, 24, 0.68)
        self.lathe([(0.055 * k, 0.63 * k), (0.047 * k, 0.72 * k), (0.03 * k, 0.735 * k)], (x, y, z + s0), 'linen', 16)
        self.ball((x, y, z + s0 + 0.75 * k), 0.022, 'brass', 10)
        for q in (-1, 1):                                               # sleeves
            self.tube((x + q * 0.155 * k, y, z + s0 + 0.55 * k), (x + q * 0.235 * k, y - 0.02, z + s0 + 0.32 * k), 0.05 * k, cloth, 12)
        if skirt:
            self.lathe([(0.3 * k, -s0 * 0.72), (0.25 * k, -s0 * 0.35), (0.17 * k, 0.05), (0.125 * k, 0.24 * k)], (x, y, z + s0), skirt, 28, 0.72)

    def rail(self, x0, x1, y, z, along='x'):
        """Clothes on hangers along a rail."""
        R = self.r
        a, b = ((x0, y, z), (x1, y, z)) if along == 'x' else ((y, x0, z), (y, x1, z))
        self.tube(a, b, 0.013, 'brass', 8)
        p = x0 + 0.05
        while p < x1 - 0.05:
            c, L = R.choice(CLOTHS), R.uniform(0.62, 0.95)
            if along == 'x':
                self.box((p, y - 0.2, z - 0.06 - L), (p + 0.026, y + 0.2, z - 0.06), c)
            else:
                self.box((y - 0.2, p, z - 0.06 - L), (y + 0.2, p + 0.026, z - 0.06), c)
            p += R.uniform(0.045, 0.075)

    def poster(self, x0, x1, z0, z1, y, cols=None, frame='black'):
        R = self.r
        cols = cols or [R.choice(('red', 'teal', 'mustard', 'navy', 'cream', 'orange')) for _ in range(3)]
        self.box((x0 - 0.02, y, z0 - 0.02), (x1 + 0.02, y + 0.02, z1 + 0.02), frame)
        self.card(x0, x1, z0, z1, y - 0.002, cols[0])
        w, h = x1 - x0, z1 - z0
        self.card(x0 + w * 0.12, x0 + w * 0.88, z0 + h * 0.34, z0 + h * 0.86, y - 0.004, cols[1])
        self.ball((x0 + w * 0.5, y, z0 + h * 0.6), min(w, h) * 0.2, cols[2], 16, 1, 1, 0.05)
        for k in range(3):
            self.card(x0 + w * 0.12, x0 + w * (0.88 - 0.16 * k), z0 + h * (0.24 - 0.07 * k), z0 + h * (0.275 - 0.07 * k), y - 0.004, 'cream' if cols[0] != 'cream' else 'black')

    def side(self, x, y0, y1, z0, z1, mat, t=0.03):
        """Something flat on a side wall (x: 0 the left one, 1 the right), y0..y1 along it: a driver, who looks along the
        street, sees that wall first."""
        a = W - t if x else 0.0
        self.box((a, y0, z0), (a + t, y1, z1), mat)

    def pictures(self, x, ys, z=1.65, frame='dark', w=0.42, h=0.56):
        for y in ys:
            self.side(x, y, y + w, z - h / 2, z + h / 2, frame)
            self.side(x, y + 0.03, y + w - 0.03, z - h / 2 + 0.03, z + h / 2 - 0.03, 'cream', 0.034)
            k = self.r.choice(('red', 'teal', 'mustard', 'navy', 'orange', 'green'))
            self.side(x, y + 0.08, y + w - 0.08, z - h * 0.1, z + h * 0.34, k, 0.038)
            self.side(x, y + 0.08, y + w * 0.6, z - h * 0.3, z - h * 0.18, self.r.choice(('black', 'red', 'navy')), 0.038)

    def wainscot(self, x, mat, h=0.95, rail='dark'):
        self.side(x, 0, D, 0, h, mat, 0.02)
        self.side(x, 0, D, h, h + 0.05, rail, 0.045)
        for k in range(9):
            self.side(x, 0.4 * k + 0.05, 0.4 * k + 0.35, 0.16, h - 0.1, mat, 0.032)

    def menu(self, x0, x1, z0, z1, y):
        """A chalk board: columns of scribbled lines."""
        self.box((x0 - 0.03, y, z0 - 0.03), (x1 + 0.03, y + 0.03, z1 + 0.03), 'wood')
        self.card(x0, x1, z0, z1, y - 0.002, 'slate')
        n = max(1, round((x1 - x0) / 0.5))
        for c in range(n):
            a, w = x0 + (x1 - x0) * c / n + 0.05, (x1 - x0) / n - 0.1
            self.card(a, a + w * 0.6, z1 - 0.09, z1 - 0.05, y - 0.004, 'mustard')
            z = z1 - 0.15
            while z > z0 + 0.05:
                self.card(a, a + w * self.r.uniform(0.4, 0.68), z, z + 0.016, y - 0.004, 'chalk')
                self.card(a + w * 0.84, a + w, z, z + 0.016, y - 0.004, 'chalk')
                z -= 0.05

    def counter(self, x0, x1, y0, y1, h=1.05, front='wood', top='marble'):
        self.box((x0, y0, 0), (x1, y1, h - 0.04), front)
        self.box((x0 - 0.03, y0 - 0.04, h - 0.04), (x1 + 0.03, y1, h), top)
        n = max(2, round((x1 - x0) / 0.3))
        for k in range(n):                                              # its panelled face
            a = x0 + (x1 - x0) * k / n
            self.box((a + 0.012, y0 - 0.012, 0.1), (a + (x1 - x0) / n - 0.012, y0, h - 0.1), front)

    def platform(self, top='wood', front='wood'):
        self.box((0, 0.02, 0), (W, 0.95, 0.5), front)
        self.box((-0.01, 0.0, 0.5), (W + 0.01, 0.96, 0.53), top)


# ------------------------------------------------------------------ colours: sRGB, roughness, metalness, glow
C = dict(
    white=(0.93, 0.92, 0.88), cream=(0.93, 0.87, 0.74), linen=(0.8, 0.73, 0.6), black=(0.07, 0.07, 0.08), slate=(0.13, 0.15, 0.15),
    red=(0.72, 0.13, 0.11), orange=(0.86, 0.42, 0.12), mustard=(0.88, 0.67, 0.2), teal=(0.13, 0.45, 0.45), navy=(0.12, 0.18, 0.36),
    green=(0.2, 0.42, 0.24), sage=(0.55, 0.64, 0.5), pink=(0.9, 0.6, 0.62), plum=(0.38, 0.16, 0.3), sky=(0.5, 0.68, 0.8), grey=(0.5, 0.5, 0.5),
    wood=(0.5, 0.32, 0.18), oak=(0.68, 0.5, 0.32), dark=(0.22, 0.14, 0.1), terracotta=(0.72, 0.38, 0.24), kraft=(0.72, 0.56, 0.37),
    leaf=(0.24, 0.46, 0.17), leafdark=(0.13, 0.31, 0.13), leafpale=(0.52, 0.66, 0.42), crust=(0.72, 0.45, 0.2), crust2=(0.58, 0.32, 0.13), icing=(0.95, 0.72, 0.76),
    choc=(0.25, 0.13, 0.08), chalk=(0.78, 0.8, 0.77), jam=(0.62, 0.1, 0.1), honey=(0.85, 0.52, 0.12), olive=(0.42, 0.44, 0.16), rubber=(0.09, 0.09, 0.1),
)
M = dict(brass=((0.75, 0.56, 0.28), 0.3, 0.9), gold=((0.85, 0.65, 0.3), 0.3, 0.9), steel=((0.72, 0.73, 0.75), 0.28, 0.9), tin=((0.75, 0.76, 0.78), 0.35, 0.8),
         marble=((0.9, 0.89, 0.87), 0.2, 0), mirror=((0.8, 0.84, 0.86), 0.04, 1.0), bottlegreen=((0.12, 0.3, 0.16), 0.12, 0), amber=((0.55, 0.26, 0.06), 0.12, 0),
         clear=((0.72, 0.8, 0.82), 0.1, 0), leather=((0.45, 0.1, 0.08), 0.35, 0), hide=((0.3, 0.17, 0.1), 0.4, 0))
GLOW = dict(bulb=((1.0, 0.78, 0.5), 9), tube=((1.0, 0.95, 0.86), 6), screen=((0.35, 0.6, 0.95), 1.4), screen2=((0.95, 0.55, 0.35), 1.2), backlit=((1.0, 0.72, 0.4), 1.6), fridge=((0.85, 0.94, 1.0), 1.8), neon=((1.0, 0.25, 0.3), 5))
SPINES = ['red', 'navy', 'green', 'cream', 'mustard', 'teal', 'plum', 'black', 'white', 'orange', 'kraft', 'sky', 'dark']
PACKS = ['red', 'orange', 'mustard', 'teal', 'navy', 'green', 'white', 'cream', 'pink', 'sky', 'kraft', 'plum']
LABELS = ['white', 'cream', 'mustard', 'black', 'red', 'sky']
JAMS, LIDS = ['jam', 'honey', 'olive', 'cream', 'crust2', 'orange'], ['red', 'gold', 'white', 'black', 'green']
GLASSES = ['bottlegreen', 'amber', 'clear', 'bottlegreen', 'amber', 'jam', 'black']
CLOTHS = ['navy', 'cream', 'sage', 'linen', 'mustard', 'plum', 'sky', 'grey', 'terracotta', 'white', 'black', 'red', 'teal', 'pink']
CRUSTS = ['crust', 'crust2', 'crust']


def material(name):
    m = bpy.data.materials.get(name)
    if m:
        return m
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    lin = lambda c: tuple((v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4) for v in c) + (1,)
    if name in GLOW:
        c, k = GLOW[name]
        b.inputs['Base Color'].default_value = (0, 0, 0, 1)
        b.inputs['Emission Color'].default_value = lin(c)
        b.inputs['Emission Strength'].default_value = k
        return m
    c, r, mt = M.get(name) or (C[name], 0.65, 0.0)
    b.inputs['Base Color'].default_value = lin(c)
    b.inputs['Roughness'].default_value = r
    b.inputs['Metallic'].default_value = mt
    return m


def surface(name, c0, c1, kind):
    """A floor or wall finish: boards, tiles, bricks, stripes."""
    m = bpy.data.materials.new(name + kind)
    m.use_nodes = True
    nt = m.node_tree
    b = nt.nodes['Principled BSDF']
    lin = lambda c: tuple((v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4) for v in C[c]) + (1,)
    geo, vec = nt.nodes.new('ShaderNodeNewGeometry'), nt.nodes.new('ShaderNodeMapping')
    nt.links.new(geo.outputs['Position'], vec.inputs['Vector'])
    if kind in ('boards', 'bricks'):
        t = nt.nodes.new('ShaderNodeTexBrick')
        t.inputs['Color1'].default_value, t.inputs['Color2'].default_value = lin(c0), lin(c1)
        t.inputs['Mortar'].default_value = tuple(0.35 * v for v in lin(c0)[:3]) + (1,) if kind == 'boards' else lin('cream')
        t.inputs['Scale'].default_value = 1.0
        t.inputs['Brick Width'].default_value, t.inputs['Row Height'].default_value = (1.3, 0.13) if kind == 'boards' else (0.22, 0.075)
        t.inputs['Mortar Size'].default_value = 0.004 if kind == 'boards' else 0.008
        if kind == 'bricks':
            vec.inputs['Rotation'].default_value = (math.pi / 2, 0, 0)
        else:
            vec.inputs['Rotation'].default_value = (0, 0, math.pi / 2)
    else:
        t = nt.nodes.new('ShaderNodeTexChecker')
        t.inputs['Color1'].default_value, t.inputs['Color2'].default_value = lin(c0), lin(c1)
        t.inputs['Scale'].default_value = 1 / 0.32
    nt.links.new(vec.outputs['Vector'], t.inputs['Vector'])
    nt.links.new(t.outputs['Color'], b.inputs['Base Color'])
    b.inputs['Roughness'].default_value = 0.35 if kind == 'tiles' else 0.55
    return m


# ------------------------------------------------------------------ the shops: room(S) and show(S) each
def clothing_room(S):
    S.rail(0.35, 1.5, 3.2, 1.75)
    S.rail(1.75, 2.9, 3.2, 1.75)
    S.shelves(0.3, 1.5, 3.25, 3.55, [1.95, 2.2, 2.45], 'folded', 'oak')
    S.shelves(1.75, 2.9, 3.25, 3.55, [1.95, 2.2, 2.45], 'folded', 'oak')
    S.rail(0.9, 2.9, 0.32, 1.65, 'y')
    S.rail(0.9, 2.9, 2.88, 1.65, 'y')
    S.box((1.05, 1.7, 0), (2.15, 2.3, 0.8), 'oak')
    S.goods(1.1, 2.1, 1.75, 2.1, 0.8, 0.3, 'folded')
    S.bust(1.6, 2.7, 0, 'cream', 'cream', 0.8)
    S.shelves(0.02, 0.32, 0.5, 2.9, [1.98, 2.24, 2.5], 'folded', 'oak', side=True)
    S.shelves(2.88, 3.18, 0.5, 2.9, [1.98, 2.24, 2.5], 'folded', 'oak', side=True)
    for x in (0.8, 1.6, 2.4):
        S.pendant(x, 1.8, 2.25, 0.16, 'brass')


def clothing_show(S):
    S.platform('oak', 'white')
    S.bust(0.55, 0.45, 0.53, 'navy', None, 0.72)
    S.bust(1.32, 0.5, 0.53, 'terracotta', 'terracotta', 0.78)
    S.bust(2.68, 0.45, 0.53, 'mustard', None, 0.72)
    S.box((1.75, 0.25, 0.53), (2.3, 0.7, 0.85), 'white')
    S.goods(1.78, 2.28, 0.3, 0.6, 0.85, 0.24, 'folded')
    S.lathe([(0.05, 0), (0.11, 0.02), (0.12, 0.08), (0.07, 0.17), (0.045, 0.2)], (0.93, 0.3, 0.53), 'hide', 18, 0.7)   # a hand bag
    S.ring((0.93, 0.3, 0.76), 0.07, 0.008, 'hide', 'y', 18, 6)


def grocer_room(S):
    S.shelves(0.2, 3.0, 3.2, 3.55, [0.15, 0.55, 0.92, 1.28, 1.62, 1.95, 2.3], 'boxes', 'white')
    S.shelves(0.02, 0.36, 0.7, 3.15, [0.15, 0.55, 0.95, 1.35, 1.75, 2.15], 'jars', 'white', side=True)
    S.shelves(2.84, 3.18, 0.7, 3.15, [0.15, 0.55, 0.95, 1.35, 1.75, 2.15], 'boxes', 'white', side=True)
    S.shelves(1.05, 2.15, 1.7, 2.1, [0.12, 0.45, 0.78, 1.1, 1.4], 'boxes', 'white')
    for y in (1.0, 2.4):
        S.box((0.6, y, 2.9), (2.6, y + 0.12, 2.94), 'tube')


def grocer_show(S):
    S.platform('white', 'green')
    for k, n in enumerate((6, 5, 4, 3, 2, 1)):                          # a pyramid of tins
        for i in range(n):
            x = 0.24 + 0.15 * (i + k / 2)
            S.cyl(x + 0.07, 0.45, 0.53 + k * 0.16, 0.53 + k * 0.16 + 0.152, 0.068, 'red' if (i + k) % 2 else 'mustard')
            S.cyl(x + 0.07, 0.45, 0.53 + k * 0.16 + 0.145, 0.53 + k * 0.16 + 0.158, 0.069, 'tin')
    S.shelves(1.4, 2.9, 0.35, 0.62, [0.56, 0.86, 1.14, 1.4], 'jars', 'oak')
    S.goods(1.5, 2.8, 0.38, 0.58, 1.4, 0.26, 'boxes')
    for x, c in ((1.55, 'orange'), (2.1, 'olive'), (2.6, 'red')):       # crates of fruit
        for i in range(12):
            S.ball((x - 0.17 + 0.11 * (i % 4), 0.14 + 0.07 * (i // 4), 0.62 + 0.03 * (i // 4)), 0.055, c, 10)


def bakery_room(S):
    S.counter(0.5, 2.9, 2.2, 2.75, 1.0, 'sage')
    S.box((0.55, 2.22, 1.0), (2.2, 2.26, 1.36), 'clear')
    S.goods(0.6, 2.15, 2.32, 2.6, 1.02, 0.2, 'bread')
    S.shelves(0.35, 2.85, 3.3, 3.55, [1.05, 1.4, 1.75, 2.1], 'bread', 'oak')
    S.menu(0.75, 2.45, 2.2, 2.75, 3.5)
    S.shelves(0.02, 0.3, 0.8, 3.0, [0.2, 0.6, 1.0, 1.4, 1.8], 'bread', 'oak', side=True)
    S.box((2.4, 2.35, 1.0), (2.75, 2.6, 1.32), 'steel')
    for x in (0.85, 1.6, 2.35):
        S.pendant(x, 2.3, 1.98, 0.17, 'sage')
    S.table(2.55, 1.2, 0.3)
    S.chair(2.15, 1.2, 1)


def bakery_show(S):
    S.platform('marble', 'sage')
    for x, h, r in ((0.45, 0.42, 0.2), (1.2, 0.28, 0.22), (2.05, 0.46, 0.19), (2.8, 0.3, 0.21)):   # cakes on stands
        S.cyl(x, 0.42, 0.53, 0.55, 0.1, 'white')
        S.cyl(x, 0.42, 0.55, 0.53 + h, 0.022, 'white')
        S.lathe([(r * 0.95, 0), (r * 1.1, 0.012), (r * 1.1, 0.02)], (x, 0.42, 0.53 + h), 'white', 24)
    S.cyl(0.45, 0.42, 0.97, 1.1, 0.155, 'choc', 24)
    S.lathe([(0.16, 0), (0.162, 0.04), (0.14, 0.05)], (0.45, 0.42, 1.07), 'icing', 24)
    for k in range(6):
        S.ball((0.45 + 0.11 * math.cos(k), 0.42 + 0.11 * math.sin(k), 1.135), 0.022, 'jam', 8)
    for k in range(9):
        t = k * 0.7
        S.ring((1.2 + (0.13 if k < 6 else 0.05) * math.cos(t), 0.42 + 0.1 * math.sin(t), 0.855 + (0.05 if k >= 6 else 0)), 0.045, 0.024, ('icing', 'choc', 'crust')[k % 3], 'z', 16, 8)
    S.cyl(2.05, 0.42, 1.01, 1.1, 0.15, 'cream', 24)
    S.cyl(2.05, 0.42, 1.1, 1.18, 0.1, 'cream', 24)
    S.cyl(2.05, 0.42, 1.18, 1.25, 0.06, 'icing', 20)
    for k in range(5):
        S.ball((2.68 + 0.06 * k, 0.4 + 0.03 * (k % 2), 0.9), 0.055, CRUSTS[k % 2], 10, 0.8, 1.2)
    S.goods(1.45, 1.85, 0.3, 0.5, 0.53, 0.2, 'bread')
    S.goods(2.25, 2.6, 0.2, 0.4, 0.53, 0.2, 'bread')
    S.goods(0.68, 1.0, 0.2, 0.4, 0.53, 0.2, 'bread')
    for x in (0.8, 2.4):                                                # baguettes in a basket
        S.lathe([(0.09, 0), (0.12, 0.26), (0.125, 0.27)], (x, 0.62, 0.53), 'kraft', 16)
        for k in range(5):
            S.tube((x + 0.03 * (k - 2), 0.62, 0.6), (x + 0.075 * (k - 2), 0.62, 1.22 + 0.03 * (k % 2)), 0.032, CRUSTS[k % 2], 8)


def cafe_room(S):
    S.counter(0.55, 3.0, 2.3, 2.8, 1.08, 'dark', 'oak')
    S.box((1.0, 2.42, 1.08), (1.7, 2.75, 1.42), 'steel')                # the machine
    S.box((1.04, 2.38, 1.36), (1.66, 2.42, 1.42), 'red')
    for x in (1.15, 1.35, 1.55):
        S.cyl(x, 2.38, 1.2, 1.26, 0.03, 'black')
        S.cup(x, 2.38, 1.09)
    S.menu(0.7, 2.6, 1.95, 2.6, 3.52)
    S.shelves(0.6, 2.7, 3.35, 3.56, [1.35, 1.62, 1.88], 'jars', 'oak')
    S.goods(2.0, 2.9, 2.45, 2.65, 1.08, 0.24, 'bread')
    S.table(0.55, 1.2, 0.28)
    S.chair(0.98, 1.2, -1, 'black', 'oak')
    S.table(2.65, 1.25, 0.28)
    S.chair(2.22, 1.25, 1, 'black', 'oak')
    for x in (0, 1):
        S.wainscot(x, 'sage')
        S.pictures(x, (0.35, 0.95, 1.55, 2.15) if x else (0.35, 0.95, 1.9))
    for x in (0.85, 1.6, 2.35):
        S.pendant(x, 2.35, 1.95, 0.17, 'black')
    S.pendant(1.6, 1.1, 2.15, 0.2, 'red')


def cafe_show(S):
    S.box((0, 0.1, 0.96), (W, 0.42, 1.01), 'oak')                       # a bar along the glass
    for x in (0.12, 3.05):
        S.box((x, 0.14, 0.4), (x + 0.04, 0.4, 0.96), 'black')
    S.box((0, 0.0, 0.3), (W, 0.03, 0.47), 'dark')
    for x in (0.5, 1.15, 1.95, 2.65):
        S.stool(x, 0.72, 0.74, 'wood')
    for x, c in ((0.42, 'white'), (0.7, 'teal'), (1.85, 'white'), (2.72, 'red')):
        S.cup(x, 0.25, 1.01, c)
    S.plant(1.42, 0.26, 1.01, 0.26, 'white', 'leaf')
    S.goods(2.15, 2.45, 0.2, 0.34, 1.01, 0.2, 'books')
    S.pendant(0.8, 0.45, 1.86, 0.17, 'black', 2.6)
    S.pendant(2.35, 0.45, 1.86, 0.17, 'black', 2.6)


def books_room(S):
    zs = [0.12, 0.45, 0.78, 1.1, 1.42, 1.74, 2.05, 2.36]
    S.shelves(0.32, 1.62, 3.3, 3.56, zs, 'books', 'wood', 'dark')
    S.shelves(1.66, 2.96, 3.3, 3.56, zs, 'books', 'wood', 'dark')
    S.shelves(0.02, 0.3, 0.6, 3.2, zs, 'books', 'wood', side=True)
    S.shelves(2.9, 3.18, 0.6, 3.2, zs, 'books', 'wood', side=True)
    S.box((1.0, 1.75, 0), (2.2, 2.4, 0.72), 'wood')
    for i in range(6):
        for k in range(S.r.randint(2, 6)):
            x, y = 1.05 + 0.19 * i, 1.8 + 0.3 * (i % 2)
            S.box((x, y, 0.72 + 0.03 * k), (x + 0.15, y + 0.2, 0.747 + 0.03 * k), S.r.choice(SPINES), S.r.uniform(-0.1, 0.1))
    S.tube((2.35, 3.28, 0), (2.35, 3.28, 2.4), 0.014, 'brass')
    S.pendant(1.6, 2.0, 2.05, 0.24, 'green')
    S.pendant(1.6, 0.9, 2.3, 0.2, 'green')


def books_show(S):
    S.platform('wood', 'dark')
    for x in [0.2 + 0.36 * i for i in range(8)]:                        # face-out on stands
        h, c = S.r.uniform(0.25, 0.33), S.r.choice(SPINES)
        S._add(c, [(x, 0.3, 0.55), (x + 0.21, 0.3, 0.55), (x + 0.21, 0.4, 0.55 + h), (x, 0.4, 0.55 + h)], [(0, 1, 2, 3)])
        S._add(S.r.choice(LABELS), [(x + 0.03, 0.335, 0.55 + h * 0.6), (x + 0.18, 0.335, 0.55 + h * 0.6), (x + 0.18, 0.362, 0.55 + h * 0.85), (x + 0.03, 0.362, 0.55 + h * 0.85)], [(0, 1, 2, 3)])
        S.box((x, 0.32, 0.55), (x + 0.215, 0.45, 0.552 + h * 0.2), 'black')
    S.shelves(0.25, 1.35, 0.6, 0.8, [0.92, 1.2, 1.48], 'books', 'oak')
    S.shelves(1.95, 2.95, 0.6, 0.8, [0.92, 1.2, 1.48], 'books', 'oak')
    S.ball((1.65, 0.62, 1.26), 0.17, 'sky', 24)                         # a globe
    S.ring((1.65, 0.62, 1.26), 0.19, 0.01, 'brass', 'y', 28, 6)
    S.lathe([(0.12, 0), (0.05, 0.03), (0.02, 0.08), (0.02, 0.2)], (1.65, 0.62, 0.88), 'brass')
    S.box((1.45, 0.5, 0.53), (1.85, 0.8, 0.88), 'oak')
    S.plant(0.55, 0.68, 1.48, 0.28, 'terracotta', 'leaf')
    S.goods(2.1, 2.7, 0.62, 0.75, 1.48, 0.25, 'books')


def flowers_room(S):
    for z in (0.45, 0.95, 1.45, 1.95):
        S.box((0.3, 3.1, z - 0.04), (2.9, 3.45, z), 'oak')
        x = 0.5
        while x < 2.8:
            S.plant(x, 3.25, z, S.r.uniform(0.3, 0.42), S.pick('terracotta', 'white', 'teal'), S.pick('leaf', 'leafpale'), S.pick('bush', 'bush', 'blade'), S.pick(None, 'pink', 'red', 'mustard'))
            x += S.r.uniform(0.3, 0.42)
    S.counter(1.9, 2.9, 1.9, 2.4, 0.95, 'white', 'oak')
    for x, y, s in ((0.45, 1.3, 1.2), (0.5, 2.4, 1.0), (2.8, 1.1, 1.1)):
        S.plant(x, y, 0, s, 'terracotta', 'leaf', 'blade')
    for x in (0.8, 1.7, 2.6):
        S.plant(x, 1.7, 2.2, 0.4, 'kraft', 'leafpale')
        S.tube((x, 1.7, 2.4), (x, 1.7, 3.0), 0.005, 'black')
    S.pendant(1.6, 2.2, 2.1, 0.2, 'white')
    for x in (0.16, W - 0.16):                                          # shelves of pots along the walls
        for z in (1.15, 1.75):
            S.box((x - 0.16, 0.4, z - 0.03), (x + 0.16, 2.9, z), 'oak')
            for k in range(6):
                S.plant(x, 0.6 + 0.42 * k, z, S.r.uniform(0.3, 0.42), S.pick('terracotta', 'white', 'teal'), S.pick('leaf', 'leafpale'), 'bush', S.pick(None, 'pink', 'red', 'mustard'))


def flowers_show(S):
    S.platform('oak', 'dark')
    S.plant(0.4, 0.5, 0.53, 0.95, 'white', 'leaf', 'blade')
    S.plant(0.95, 0.35, 0.53, 0.45, 'terracotta', 'leaf', 'bush', 'pink')
    S.box((1.25, 0.4, 0.53), (1.95, 0.75, 0.88), 'oak')
    S.plant(1.42, 0.5, 0.88, 0.42, 'teal', 'leafpale')
    S.plant(1.8, 0.52, 0.88, 0.48, 'white', 'leaf', 'bush', 'red')
    S.plant(1.6, 0.25, 0.53, 0.3, 'terracotta', 'leaf', 'bush', 'mustard')
    for x, c in ((2.2, 'mustard'), (2.45, 'pink'), (2.7, 'white')):     # buckets of cut flowers
        S.lathe([(0.075, 0), (0.1, 0.24)], (x, 0.4, 0.53), 'tin')
        for k in range(12):
            a, q = k * 2.4, 0.03 + 0.09 * (k % 4) / 3
            S.tube((x, 0.4, 0.7), (x + q * math.cos(a), 0.4 + q * math.sin(a), 1.0 + 0.03 * (k % 3)), 0.004, 'leaf', 5)
            S.ball((x + q * math.cos(a), 0.4 + q * math.sin(a), 1.03 + 0.03 * (k % 3)), 0.042, c, 10, 0.7)
    S.plant(2.95, 0.6, 0.53, 0.8, 'terracotta', 'leaf')
    for x in (0.9, 2.3):
        S.plant(x, 0.5, 1.72, 0.36, 'kraft', 'leafpale')
        for a in (-0.09, 0.09):
            S.tube((x + a, 0.5, 1.86), (x, 0.5, 2.6), 0.004, 'black')


def barber_chair(S, x, y, z=0.0, f=1):
    """A barber's chair from its side: foot, pump, seat, back with a head rest, arms, foot rest (f: which way it faces)."""
    S.cyl(x, y, z, z + 0.04, 0.27, 'steel', 26)
    S.cyl(x, y, z + 0.04, z + 0.4, 0.055, 'steel')
    S.box((x - 0.26, y - 0.25, z + 0.4), (x + 0.26, y + 0.25, z + 0.54), 'leather')
    S.box((x - 0.27, y - 0.26, z + 0.37), (x + 0.27, y + 0.26, z + 0.41), 'steel')
    for k in range(5):
        a, b = z + 0.54 + 0.12 * k, -f * (0.24 + 0.028 * k)
        S.box((x + b - 0.05, y - 0.22, a), (x + b + 0.05, y + 0.22, a + 0.115), 'leather')
    S.box((x - f * 0.42 - 0.045, y - 0.11, z + 1.2), (x - f * 0.42 + 0.045, y + 0.11, z + 1.34), 'leather')
    S.tube((x - f * 0.37, y, z + 1.1), (x - f * 0.42, y, z + 1.22), 0.014, 'steel')
    for s in (-0.27, 0.27):
        S.box((x - 0.22, y + s - 0.035, z + 0.7), (x + 0.2, y + s + 0.035, z + 0.76), 'leather')
        S.tube((x + f * 0.14, y + s, z + 0.52), (x + f * 0.14, y + s, z + 0.7), 0.014, 'steel')
    S.tube((x + f * 0.24, y, z + 0.42), (x + f * 0.46, y, z + 0.14), 0.02, 'steel')
    S.box((x + f * 0.46 - 0.1, y - 0.17, z + 0.11), (x + f * 0.46 + 0.1, y + 0.17, z + 0.14), 'steel')


def barber_room(S):
    S.box((0.3, 3.2, 0.82), (2.9, 3.55, 0.88), 'marble')
    S.box((0.3, 3.25, 0.4), (2.9, 3.55, 0.82), 'dark')
    for x in (0.45, 1.3, 2.15):
        S.box((x - 0.03, 3.5, 1.02), (x + 0.63, 3.54, 1.98), 'brass')
        S.card(x, x + 0.6, 1.05, 1.95, 3.495, 'mirror')
        S.goods(x, x + 0.5, 3.32, 3.45, 0.88, 0.2, 'bottles')
        S.ball((x - 0.12, 3.45, 1.75), 0.06, 'bulb', 12)
    S.ball((2.9, 3.45, 1.75), 0.06, 'bulb', 12)
    barber_chair(S, 0.85, 2.5, 0, 1)
    barber_chair(S, 2.1, 2.5, 0, 1)
    S.poster(1.0, 1.4, 2.15, 2.65, 3.55)
    S.poster(1.8, 2.2, 2.15, 2.65, 3.55)
    for y in (1.2, 1.75):
        S.chair(0.3, y, 1, 'black', 'leather')
    S.wainscot(0, 'navy', rail='white')
    S.wainscot(1, 'navy', rail='white')
    S.pictures(0, (0.3, 0.85, 1.4, 1.95, 2.5))
    S.shelves(2.94, 3.18, 0.5, 2.6, [1.25, 1.6, 1.95], 'jars', 'wood', side=True)
    S.pendant(1.6, 1.6, 2.2, 0.2, 'white')


def barber_show(S):
    S.box((0, 0.0, 0.3), (W, 0.03, 0.47), 'dark')
    barber_chair(S, 1.05, 0.6, 0.15, 1)
    x = 2.8                                                             # the pole
    S.cyl(x, 0.35, 0.95, 1.0, 0.085, 'steel', 20)
    for k in range(18):
        z = 1.0 + 0.032 * k
        S.cyl(x, 0.35, z, z + 0.032, 0.065, ('red', 'white', 'navy', 'white')[k % 4], 20)
    S.cyl(x, 0.35, 1.576, 1.62, 0.085, 'steel', 20)
    S.ball((x, 0.35, 1.68), 0.075, 'white', 16)
    S.box((x - 0.04, 0.35, 0.4), (x + 0.04, 0.42, 0.95), 'steel')
    S.plant(2.15, 0.55, 0.42, 0.75, 'white', 'leaf', 'blade')
    S.box((0, 0.02, 0.4), (W, 0.9, 0.46), 'dark')


def diner_room(S):
    S.counter(0.3, 2.9, 2.6, 3.0, 1.08, 'red', 'steel')
    for x in (0.6, 1.1, 1.6, 2.1, 2.6):
        S.cyl(x, 2.25, 0, 0.7, 0.03, 'steel')
        S.cyl(x, 2.25, 0.7, 0.77, 0.17, 'red', 20)
    S.menu(0.5, 2.7, 1.95, 2.55, 3.52)
    S.shelves(0.5, 2.7, 3.35, 3.55, [1.25, 1.55, 1.85], 'bottles', 'steel')
    S.box((1.9, 3.0, 1.08), (2.5, 3.3, 1.5), 'steel')
    for x in (0, 1):
        S.wainscot(x, 'cream', rail='steel')
        S.pictures(x, (0.3, 0.85, 1.4, 1.95, 2.5), 1.75, 'black')
    for y in (0.9, 1.7):                                                # tables along the walls
        S.table(0.5, y, 0.28, top='white')
        S.table(2.7, y, 0.28, top='white')
        S.chair(0.92, y, -1, 'steel', 'red')
        S.chair(2.28, y, 1, 'steel', 'red')
    for x in (0.7, 1.6, 2.5):
        S.pendant(x, 2.5, 1.95, 0.18, 'red')


def diner_show(S):
    S.box((0, 0.0, 0.3), (W, 0.03, 0.47), 'red')
    for x in (0.85, 2.4):                                               # a table for two on each side
        S.table(x, 0.5, 0.33, 0.78, 'wood', 'white')
        S.chair(x - 0.52, 0.5, 1, 'black', 'red')
        S.chair(x + 0.52, 0.5, -1, 'black', 'red')
        S.lathe([(0.03, 0), (0.035, 0.12), (0.014, 0.17), (0.014, 0.2)], (x, 0.45, 0.785), 'bottlegreen')
        for k in range(3):
            S.tube((x, 0.45, 0.95), (x + 0.05 * (k - 1), 0.45, 1.12 + 0.02 * k), 0.004, 'leaf', 5)
            S.ball((x + 0.05 * (k - 1), 0.45, 1.13 + 0.02 * k), 0.032, 'red', 8)
        for s in (-1, 1):
            S.cyl(x + s * 0.18, 0.42, 0.787, 0.795, 0.1, 'white', 20)
            S.lathe([(0.03, 0), (0.005, 0.01), (0.005, 0.07), (0.035, 0.11), (0.03, 0.17)], (x + s * 0.07, 0.34, 0.787), 'clear')
        S.pendant(x, 0.5, 1.72, 0.2, 'red', 2.6)


def office_room(S):
    S.counter(0.7, 2.5, 2.7, 3.1, 1.05, 'navy', 'white')
    S.card(0.5, 2.7, 1.45, 2.35, 3.55, 'navy')
    S.ball((1.6, 3.55, 1.92), 0.26, 'white', 28, 1, 1, 0.05)
    S.card(1.0, 2.2, 1.55, 1.6, 3.54, 'mustard')
    for x in (0.95, 2.05):
        S.box((x, 2.85, 1.05), (x + 0.4, 2.88, 1.34), 'black')
    S.box((0.35, 1.5, 0.7), (1.15, 1.95, 0.74), 'oak')
    S.box((0.4, 1.55, 0), (0.44, 1.9, 0.7), 'steel')
    S.box((1.05, 1.55, 0), (1.09, 1.9, 0.7), 'steel')
    S.box((0.55, 1.75, 0.8), (0.95, 1.77, 1.06), 'screen')
    S.chair(2.6, 1.5, -1, 'steel', 'navy')
    S.chair(2.6, 2.0, -1, 'steel', 'navy')
    S.plant(2.9, 2.7, 0, 1.0, 'white', 'leaf', 'blade')
    for x in (0, 1):                                                    # lit panels along the walls
        for k, c in enumerate(('screen', 'screen2', 'screen')):
            S.side(x, 0.45 + 0.95 * k, 1.15 + 0.95 * k, 0.95, 2.05, 'navy' if k % 2 else 'teal')
            S.side(x, 0.52 + 0.95 * k, 1.08 + 0.95 * k, 1.35, 1.97, c, 0.034)
            S.side(x, 0.52 + 0.95 * k, 0.9 + 0.95 * k, 1.17, 1.22, 'white', 0.034)
            S.side(x, 0.52 + 0.95 * k, 0.8 + 0.95 * k, 1.07, 1.12, 'white', 0.034)
        S.side(x, 0, D, 0, 0.12, 'grey')
    for y in (0.7, 1.7, 2.7):
        S.box((0.5, y, 2.93), (2.7, y + 0.1, 2.96), 'tube')


def office_show(S):
    S.platform('white', 'grey')
    for x, a, b in ((0.3, 'navy', 'screen'), (2.28, 'teal', 'screen2')):  # lit poster stands
        S.box((x - 0.03, 0.45, 0.53), (x + 0.65, 0.5, 1.72), 'steel')
        S.card(x, x + 0.62, 0.62, 1.68, 0.445, a)
        S.card(x + 0.06, x + 0.56, 1.0, 1.6, 0.443, b)
        S.ball((x + 0.31, 0.443, 1.3), 0.13, 'white', 22, 1, 1, 0.02)
        for k in range(3):
            S.card(x + 0.06, x + 0.5 - 0.12 * k, 0.88 - 0.08 * k, 0.91 - 0.08 * k, 0.443, 'white')
    S.box((1.2, 0.3, 0.53), (2.0, 0.6, 0.86), 'white')                  # phones on a plinth
    for k in range(4):
        x = 1.29 + 0.17 * k
        S._add('black', [(x, 0.36, 0.88), (x + 0.085, 0.36, 0.88), (x + 0.085, 0.42, 1.05), (x, 0.42, 1.05)], [(0, 1, 2, 3)])
        S._add(('screen', 'screen2')[k % 2], [(x + 0.008, 0.358, 0.89), (x + 0.077, 0.358, 0.89), (x + 0.077, 0.414, 1.04), (x + 0.008, 0.414, 1.04)], [(0, 1, 2, 3)])
    S.plant(1.08, 0.6, 0.53, 0.5, 'white', 'leaf')


def hardware_room(S):
    S.shelves(0.25, 1.6, 3.2, 3.55, [0.15, 0.55, 0.9], 'tins', 'steel')
    S.shelves(1.65, 2.95, 3.2, 3.55, [0.15, 0.5, 0.85], 'boxes', 'steel')
    S.card(0.25, 2.95, 1.05, 2.45, 3.56, 'kraft')                       # the peg board
    for i in range(16):
        x, z = 0.4 + 0.33 * (i % 8), 1.35 if i < 8 else 1.95
        if i % 3 == 0:
            S.box((x, 3.5, z - 0.2), (x + 0.03, 3.53, z + 0.18), 'wood')
            S.box((x - 0.06, 3.49, z + 0.16), (x + 0.09, 3.54, z + 0.21), 'steel')
        elif i % 3 == 1:
            S.ring((x, 3.52, z), 0.1, 0.014, 'steel', 'y', 18, 6)
        else:
            S.box((x, 3.5, z - 0.18), (x + 0.045, 3.53, z), 'red')
            S.box((x + 0.012, 3.505, z), (x + 0.03, 3.525, z + 0.2), 'steel')
    S.shelves(0.02, 0.34, 0.7, 3.0, [0.15, 0.6, 1.05, 1.5, 1.95], 'boxes', 'steel', side=True)
    for z in (0.12, 0.34, 0.56, 0.78):
        S.ring((2.75, 1.6, z), 0.24, 0.1, 'rubber')
    S.counter(1.2, 2.2, 1.9, 2.4, 0.95, 'wood', 'steel')
    S.side(1, 0.3, 3.0, 1.0, 2.3, 'kraft')                              # tools on the other wall
    for k in range(8):
        S.side(1, 0.45 + 0.32 * k, 0.49 + 0.32 * k, 1.25, 1.75, 'red' if k % 2 else 'wood', 0.06)
        S.side(1, 0.4 + 0.32 * k, 0.56 + 0.32 * k, 1.72, 1.8, 'steel', 0.07)
    for y in (1.0, 2.4):
        S.box((0.6, y, 2.9), (2.6, y + 0.1, 2.93), 'tube')


def hardware_show(S):
    S.platform('wood', 'wood')
    for k in range(3):                                                  # tyres
        S.ring((0.45, 0.5, 0.63 + 0.2 * k), 0.24, 0.1, 'rubber')
    S.ring((1.05, 0.45, 0.86), 0.24, 0.1, 'rubber', 'y')
    S.cyl(1.05, 0.52, 0.86, 0.861, 0.01, 'steel')
    for a in range(6):
        t = a * math.pi / 3
        S.tube((1.05, 0.42, 0.86), (1.05 + 0.17 * math.cos(t), 0.42, 0.86 + 0.17 * math.sin(t)), 0.022, 'steel')
    S.ring((1.05, 0.42, 0.86), 0.17, 0.02, 'steel', 'y')
    for k, n in enumerate((4, 3, 2)):
        for i in range(n):
            x = 1.5 + 0.2 * (i + k / 2)
            S.cyl(x + 0.09, 0.45, 0.53 + 0.2 * k, 0.72 + 0.2 * k, 0.088, 'tin')
            S.cyl(x + 0.09, 0.45, 0.56 + 0.2 * k, 0.69 + 0.2 * k, 0.09, ('teal', 'mustard', 'red', 'white')[(i + 2 * k) % 4])
    S.box((2.42, 0.6, 0.53), (3.05, 0.64, 1.75), 'kraft')               # a board of tools
    for i, x in enumerate((2.5, 2.64, 2.78, 2.92)):
        S.box((x, 0.56, 0.95), (x + 0.035, 0.6, 1.45), 'wood' if i % 2 else 'red')
        S.box((x - 0.05, 0.55, 1.42), (x + 0.085, 0.6, 1.5), 'steel')
    S.box((2.5, 0.25, 0.53), (2.95, 0.5, 0.75), 'red')
    S.tube((2.62, 0.37, 0.82), (2.83, 0.37, 0.82), 0.015, 'black')


def bar_room(S):
    S.card(0.4, 2.8, 1.15, 2.5, 3.56, 'mirror')
    S.shelves(0.4, 2.8, 3.32, 3.54, [1.15, 1.55, 1.95, 2.35], 'bottles', 'dark')
    for z in (1.16, 1.56, 1.96):
        S.box((0.45, 3.53, z), (2.75, 3.55, z + 0.03), 'backlit')
    S.counter(0.3, 2.9, 2.4, 2.85, 1.1, 'dark', 'oak')
    for x in (0.6, 1.2, 1.8, 2.4):
        S.stool(x, 2.05, 0.76, 'hide')
    for x in (1.0, 1.12, 1.24):
        S.cyl(x, 2.6, 1.1, 1.42, 0.018, 'brass')
        S.box((x - 0.02, 2.57, 1.4), (x + 0.02, 2.62, 1.55), 'dark')
    for x in (0, 1):
        S.wainscot(x, 'wood')
        S.pictures(x, (0.3, 0.9, 1.5, 2.1), 1.6, 'brass')
        for y in (0.78, 1.98):
            S.ball((0.1 if not x else W - 0.1, y, 2.05), 0.07, 'bulb', 12)
    for y in (0.9, 1.6):
        S.table(0.5, y, 0.26, top='dark')
        S.table(2.7, y, 0.26, top='dark')
    for x in (0.7, 1.6, 2.5):
        S.pendant(x, 2.4, 1.95, 0.14, 'brass')


def bar_show(S):
    S.platform('dark', 'dark')
    S.shelves(0.2, 1.35, 0.4, 0.62, [0.56, 0.92, 1.28, 1.62], 'bottles', 'dark')
    for x, r in ((1.75, 0.21), (2.3, 0.21), (2.02, 0.21)):              # barrels
        z = 0.53 if x != 2.02 else 0.98
        for y0 in (0,):
            S.lathe([(r * 0.82, 0), (r, 0.12), (r * 1.04, 0.22), (r, 0.33), (r * 0.82, 0.45)], (x, 0.5, z), 'wood', 24)
            for h in (0.09, 0.34):
                S.lathe([(r * 1.0, 0), (r * 1.02, 0.03)], (x, 0.5, z + h), 'black', 24)
    for x in (1.93, 2.1):
        S.bottle(x, 0.45, 1.43, 0.038, 0.3, S.pick('bottlegreen', 'amber'))
    for k in range(6):
        S.bottle(2.7 + 0.085 * (k % 3), 0.35 + 0.1 * (k // 3), 0.53, 0.036, 0.32, S.r.choice(GLASSES))
    a = [(2.6, 1.62), (3.0, 1.62), (2.8, 1.3), (2.6, 1.62)]              # a glass in neon
    for p, q in zip(a, a[1:]):
        S.tube((p[0], 0.3, p[1]), (q[0], 0.3, q[1]), 0.012, 'neon')
    S.tube((2.8, 0.3, 1.3), (2.8, 0.3, 1.08), 0.012, 'neon')
    S.tube((2.68, 0.3, 1.08), (2.92, 0.3, 1.08), 0.012, 'neon')


def empty_room(S):
    S.box((0.8, 2.6, 0), (1.3, 3.0, 0.4), 'kraft')
    S.box((0.95, 2.6, 0.4), (1.35, 2.95, 0.7), 'kraft', 0.2)
    for s in (-0.22, 0.22):                                             # a step ladder
        S.tube((2.2 + s, 2.2, 0), (2.2 + s * 0.7, 2.45, 1.7), 0.02, 'oak')
        S.tube((2.2 + s, 2.9, 0), (2.2 + s * 0.7, 2.45, 1.7), 0.02, 'oak')
    for k in range(1, 6):
        S.box((1.98, 2.18 + 0.05 * k, 0.28 * k), (2.42, 2.26 + 0.05 * k, 0.28 * k + 0.025), 'oak')
    S.tube((1.6, 1.8, 2.3), (1.6, 1.8, 3.0), 0.006, 'black')
    S.ball((1.6, 1.8, 2.26), 0.05, 'bulb')


def empty_show(S):
    R, x = S.r, -0.05                                                   # brown paper taped over the glass, a sheet slipped
    while x < W:
        w = R.uniform(0.5, 0.72)
        z1 = 2.4 if R.random() < 0.75 else R.uniform(1.75, 2.0)
        y = R.uniform(0.02, 0.05)
        sag = R.uniform(-0.05, 0.05)
        S._add(S.pick('kraft', 'kraft', 'linen'), [(x, y, 0.3), (x + w + 0.06, y, 0.3), (x + w + 0.06, y, z1 + sag), (x, y, z1 - sag)], [(0, 1, 2, 3)])
        for q in (0.4, 1.2, z1 - 0.12):
            S.card(x + w - 0.05, x + w + 0.12, q, q + 0.05, y - 0.012, 'cream')
        x += w
    S.card(1.1, 2.1, 1.2, 1.85, 0.0, 'white')                           # a letting board: blocks, no words
    S.card(1.16, 2.04, 1.62, 1.79, -0.002, 'red')
    for k in range(3):
        S.card(1.2, 2.0 - 0.18 * k, 1.5 - 0.09 * k, 1.535 - 0.09 * k, -0.002, 'black')


# name: room, show, (wall, side wall, floor c0, c1, kind, ceiling), lamp colour, lamp power
KINDS = dict(
    clothing=(clothing_room, clothing_show, ('cream', 'cream', 'oak', 'wood', 'boards'), (1, 0.86, 0.68), 1.0),
    grocer=(grocer_room, grocer_show, ('white', 'white', 'white', 'grey', 'tiles'), (1, 0.95, 0.86), 1.15),
    bakery=(bakery_room, bakery_show, ('cream', 'sage', 'white', 'sage', 'tiles'), (1, 0.82, 0.6), 1.05),
    cafe=(cafe_room, cafe_show, ('terracotta', 'cream', 'wood', 'dark', 'boards', 'bricks'), (1, 0.78, 0.54), 1.05),
    books=(books_room, books_show, ('green', 'green', 'wood', 'dark', 'boards'), (1, 0.8, 0.56), 1.1),
    flowers=(flowers_room, flowers_show, ('white', 'sage', 'grey', 'white', 'tiles'), (1, 0.92, 0.78), 1.1),
    barber=(barber_room, barber_show, ('teal', 'cream', 'white', 'black', 'tiles'), (1, 0.86, 0.68), 1.05),
    diner=(diner_room, diner_show, ('cream', 'teal', 'white', 'red', 'tiles'), (1, 0.8, 0.56), 1.05),
    office=(office_room, office_show, ('white', 'sky', 'grey', 'grey', 'tiles'), (1, 0.96, 0.9), 1.1),
    hardware=(hardware_room, hardware_show, ('kraft', 'cream', 'grey', 'grey', 'tiles'), (1, 0.92, 0.8), 1.05),
    bar=(bar_room, bar_show, ('plum', 'dark', 'dark', 'wood', 'boards'), (1, 0.66, 0.38), 0.8),
    empty=(empty_room, empty_show, ('linen', 'linen', 'kraft', 'oak', 'boards'), (1, 0.86, 0.66), 0.45),
)


# ------------------------------------------------------------------ rendering
def objects(S):
    for name, (V, F, smooth) in S.m.items():
        me = bpy.data.meshes.new(name)
        me.from_pydata(V, [], F)
        me.polygons.foreach_set('use_smooth', smooth)
        me.materials.append(material(name))
        o = bpy.data.objects.new(name, me)
        bpy.context.scene.collection.objects.link(o)


def quad(P, mat):
    me = bpy.data.meshes.new('q')
    me.from_pydata(P, [], [(0, 1, 2, 3)])
    me.materials.append(mat)
    bpy.context.scene.collection.objects.link(bpy.data.objects.new('q', me))


def lamp(loc, size, power, col, aim=(0, 0, -1)):
    from mathutils import Vector
    li = bpy.data.lights.new('l', 'AREA')
    li.shape, li.size, li.size_y, li.energy, li.color = 'RECTANGLE', size[0], size[1], power, col
    o = bpy.data.objects.new('l', li)
    o.location, o.rotation_euler = loc, Vector(aim).to_track_quat('-Z', 'Y').to_euler()
    o.visible_camera = False
    bpy.context.scene.collection.objects.link(o)


def render(px, show, path, samples):
    sc = bpy.context.scene
    r = sc.render
    r.engine = 'CYCLES'
    pref = bpy.context.preferences.addons['cycles'].preferences
    try:
        pref.compute_device_type = 'METAL'
        pref.get_devices()
        for d in pref.devices:
            d.use = d.type != 'CPU'
        sc.cycles.device = 'GPU' if any(d.use for d in pref.devices) else 'CPU'
    except (TypeError, AttributeError):
        sc.cycles.device = 'CPU'
    sc.cycles.samples, sc.cycles.use_denoising, sc.cycles.max_bounces = samples, True, 6
    sc.cycles.seed = 1
    cam = bpy.data.cameras.new('c')
    o = bpy.data.objects.new('c', cam)
    sc.collection.objects.link(o)
    o.rotation_euler = (math.pi / 2, 0, 0)
    cam.sensor_fit = 'HORIZONTAL'
    r.resolution_x, r.resolution_y, r.resolution_percentage = px[0], px[1], 100
    if show:
        cam.type, cam.ortho_scale = 'ORTHO', W
        o.location = (W / 2, -5, (SHOW_Y0 + SHOW_Y1) / 2)
        r.pixel_aspect_x = r.pixel_aspect_y = 1
    else:
        cam.angle = 2 * math.atan(W / 2 / EYE)
        o.location = (W / 2, -EYE, H / 2)
        r.pixel_aspect_x, r.pixel_aspect_y = 1, (H / px[1]) / (W / px[0])
    sc.camera = o
    r.film_transparent = show
    sc.view_settings.view_transform = 'Standard'
    r.image_settings.file_format, r.image_settings.color_mode = 'PNG', 'RGBA'
    r.filepath = path
    bpy.ops.render.render(write_still=True)


def picture(name, show, path, samples):
    room, disp, fin, col, power = KINDS[name]
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    sc.world = bpy.data.worlds.new('w')
    sc.world.use_nodes = True
    bg = sc.world.node_tree.nodes['Background']
    S = Shop(sum(map(ord, name)) + 7 * show)
    (disp if show else room)(S)
    objects(S)
    if show:                                                            # the window's own spots, and the day from the street
        bg.inputs[0].default_value, bg.inputs[1].default_value = (0.85, 0.92, 1, 1), 0.5
        lamp((W / 2, -0.6, 2.9), (3.4, 0.3), 58 * power, col, (0, 0.75, -1))
        lamp((-0.4, -1.2, 2.2), (0.6, 0.6), 22, (1, 0.94, 0.85), (1, 0.9, -0.6))
    else:
        bg.inputs[0].default_value, bg.inputs[1].default_value = (0.85, 0.92, 1, 1), 0.12
        floor = surface('floor', fin[2], fin[3], fin[4])
        wall = surface('wall', fin[0], 'wood', 'bricks') if len(fin) > 5 else material(fin[0])
        side = material(fin[1])
        quad([(0, 0, 0), (W, 0, 0), (W, D, 0), (0, D, 0)], floor)
        quad([(0, D, 0), (W, D, 0), (W, D, H), (0, D, H)], wall)
        quad([(0, 0, 0), (0, D, 0), (0, D, H), (0, 0, H)], side)
        quad([(W, 0, 0), (W, 0, H), (W, D, H), (W, D, 0)], side)
        quad([(0, 0, H), (0, D, H), (W, D, H), (W, 0, H)], material('white'))
        lamp((W / 2, 1.2, 2.88), (2.4, 0.5), 62 * power, col)
        lamp((W / 2, 2.7, 2.88), (2.4, 0.5), 62 * power, col)
    render(SHOW_PX if show else ROOM_PX, show, path, samples)


# ------------------------------------------------------------------ the atlas
def load(path):
    im = bpy.data.images.load(path)
    im.colorspace_settings.name = 'Non-Color'                           # the bytes as they are
    w, h = im.size
    a = np.empty(w * h * 4, np.float32)
    im.pixels.foreach_get(a)
    bpy.data.images.remove(im)
    return a.reshape(h, w, 4)                                           # rows from the bottom


def blur(a, r):
    for ax in (0, 1):
        p = np.pad(a, [(r + 1, r) if k == ax else (0, 0) for k in range(a.ndim)], 'edge').cumsum(ax)
        n = a.shape[ax]
        a = (np.take(p, range(2 * r + 1, 2 * r + 1 + n), ax) - np.take(p, range(0, n), ax)) / (2 * r + 1)
    return a


def spread(a):
    """The display's colours carried out under its transparent texels (nearest first), its alpha over FLOOR."""
    al, col = a[..., 3:], a[..., :3]
    out, known = col * (al > 0.5), (al > 0.5).astype(np.float32)
    for r in (1, 2, 4, 9, 20, 60, 200):
        w = blur(known, min(r, min(a.shape[:2]) - 2))
        c = blur(out * known, min(r, min(a.shape[:2]) - 2)) / np.maximum(w, 1e-6)
        new = (known < 0.5) & (w > 1e-4)
        out, known = np.where(new, c, out), np.where(new, 1, known)
    out = np.where(al > 0.5, col, out * (1 - al * 2) + col * al * 2)
    return np.concatenate([out, FLOOR + (1 - FLOOR) * al], 2)


GLYPHS = dict(O='01110 10001 10001 10001 10001 10001 01110', P='11110 10001 10001 11110 10000 10000 10000', E='11111 10000 10000 11110 10000 10000 11111', N='10001 11001 10101 10101 10011 10001 10001')


def cards(A, y):
    """The door cards in the 32 rows from y: OPEN in four paints (the third a tube sign on black), four hours plates."""
    rgb = lambda c: np.array(C[c], np.float32)
    for i, (field, ink) in enumerate((('red', 'white'), ('white', 'navy'), ('black', None), ('green', 'cream'))):
        T = np.empty((32, 64, 3), np.float32)
        T[:] = rgb(field)
        edge = rgb(ink) if ink else np.array((0.2, 0.55, 1.0), np.float32)
        T[2:4, 2:62] = T[28:30, 2:62] = T[2:30, 2:4] = T[2:30, 60:62] = edge
        for k, ch in enumerate('OPEN'):
            for r, row in enumerate(GLYPHS[ch].split()):
                for q, on in enumerate(row):
                    if on == '1':
                        T[9 + 2 * r:11 + 2 * r, 8 + 12 * k + 2 * q:10 + 12 * k + 2 * q] = rgb(ink) if ink else (1.0, 0.3, 0.25)
        A[y:y + 32, 64 * i:64 * i + 64, :3] = T
    for i, (field, ink) in enumerate((('white', 'black'), ('black', 'white'), ('cream', 'red'), ('navy', 'cream'))):
        T = np.empty((32, 32, 3), np.float32)
        T[:] = rgb(field)
        T[4:6, 6:26] = rgb(ink)                                         # seven days: a day, its hours
        for d in range(7):
            T[9 + 3 * d, 5:12] = T[9 + 3 * d, 17:27 - (d == 6) * 4] = rgb(ink)
        A[y:y + 32, 256 + 32 * i:288 + 32 * i, :3] = T


def main():
    argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    arg = lambda k, d: argv[argv.index(k) + 1] if k in argv else d
    out = os.path.abspath(arg('--out', os.path.join(HERE, '..', 'out', 'shops')))
    os.makedirs(out, exist_ok=True)
    only, samples = arg('--only', ''), int(arg('--samples', 96))
    if '--pack' not in argv:
        for name in KINDS:
            if only and name not in only.split(','):
                continue
            for show in (False, True):
                picture(name, show, os.path.join(out, f'{name}-{"show" if show else "room"}.png'), samples)
                print('rendered', name, 'show' if show else 'room', flush=True)
    A = np.zeros((SIZE, SIZE, 4), np.float32)                           # rows from the top
    A[..., 3] = 1
    for i, name in enumerate(KINDS):
        x, y = i % COLS * ROOM_PX[0], i // COLS * (ROOM_PX[1] + SHOW_PX[1])
        room, show = load(os.path.join(out, f'{name}-room.png')), spread(load(os.path.join(out, f'{name}-show.png')))
        room[..., 3] = 1
        A[y:y + ROOM_PX[1], x:x + ROOM_PX[0]] = room[::-1]
        A[y + ROOM_PX[1]:y + ROOM_PX[1] + SHOW_PX[1], x:x + SHOW_PX[0]] = show[::-1]
    cards(A, 3 * (ROOM_PX[1] + SHOW_PX[1]))
    im = bpy.data.images.new('shops', SIZE, SIZE, alpha=True)
    im.colorspace_settings.name = 'sRGB'
    im.alpha_mode = 'STRAIGHT'
    im.pixels.foreach_set(np.clip(A[::-1], 0, 1).ravel())
    path = os.path.join(export_game.REPO, 'samples', 'public', 'buildings', 'shops.webp')
    im.filepath_raw, im.file_format = path, 'WEBP'
    im.save(quality=QUALITY)
    im.filepath_raw, im.file_format = os.path.join(out, 'shops.png'), 'PNG'
    im.save()
    print('atlas', path, os.path.getsize(path), 'bytes')


if __name__ == '__main__':
    main()
