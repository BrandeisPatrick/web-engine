"""Atlanta's shopping streets, building by building: Virginia-Highland (the crossing of North Highland and Virginia
Avenue), Little Five Points (Euclid Avenue from the theatre to Moreland) and Inman Park (Edgewood Avenue at Elizabeth
Street). atlanta.py merges this module's tables.

A street is one landmark: ten to forty small brick buildings, each on its own footprint, at its own floor height, so
the rows step with the hill as the real ones do. What is real and what is not:
- The footprints, their order, their widths and which way they face: OpenStreetMap (ODbL, as the map itself; the ways
  read in December 2026), moved up to 1.5 m where the game's street is wider than the real one.
- The kind of building: one and two storey brick shops of the 1910s to 1930s, party walls, big shop windows, transom
  lights, corbelled or stepped parapets, tile roofs; the crossing's north-west shops of 1925; the bungalow-style fire
  station of 1925 with its arched engine door; the brick cinema of 1940 with moderne lines and a marquee. The pages
  read are named in samples/public/atlanta/map/designs.json's way in samples/public/atlanta/landmarks/CREDITS.md.
- Which building has which height, brick, awning or patio is a likeness of the type, not a survey. The fronts carry no
  names: each gives the game its sign boards (`signs`), and the game's invented brands hang there (world/Signs.js).

A building is one row of a table: Shop(key, ring, fronts, ...). Its ring's points are (x, z, ground): the bake frame, and
the ground there in the game (metres, read with world.getGroundHeight), so that floors, sills and walls follow it.
Walls on another building's wall are left out, those over a lower neighbour start at its roof. A front is one or more
shops wide; each is a pattern of w (display window) and d (door), its glass one picture of the `shops` tile.

Levels: detail (the desktop's, 15 000 triangles a street) has recessed doors, sills, mullions, corbels, railings,
tables, lights; near (phones) the same fronts flat; mid a picture a shop on plain blocks; far the blocks.
"""
import math
import random

import materials
from materials import MATS, shop_uv
from mesh import Front, Mesh, opening, outward

PAINT = {}


def tone(rgb, tile='plain', cell=(1, 0)):
    """A material of this module, made as it is asked for: a colour (linear) on the brickwork, the shops' pictures, or one
    of the plain finishes."""
    name = 'St%s_%02x%02x%02x_%d%d' % (tile, *(min(255, round(v * 255)) for v in rgb), *cell)
    if name not in MATS:
        MATS[name] = dict(color=rgb, cell=cell, tu=4.0, tv=4.0) if tile == 'plain' else dict(tile=tile, tu=1.6, tv=1.07, color=rgb)
    return name


brick = lambda r, g, b: tone((r, g, b), 'bond')
paint = lambda r, g, b: tone((r, g, b))
RED, DARK, BROWN, BUFF, ROSE = brick(0.40, 0.155, 0.105), brick(0.27, 0.115, 0.085), brick(0.30, 0.175, 0.115), brick(0.56, 0.41, 0.27), brick(0.46, 0.22, 0.16)
WHITE, CREAM, GREY, SAGE, NAVY = brick(0.72, 0.70, 0.66), brick(0.68, 0.60, 0.45), brick(0.34, 0.34, 0.34), brick(0.33, 0.40, 0.31), brick(0.085, 0.12, 0.17)
TEAL, OCHRE, PLUM, CORAL, SKY, LIME = brick(0.07, 0.31, 0.32), brick(0.66, 0.40, 0.10), brick(0.27, 0.10, 0.25), brick(0.62, 0.20, 0.14), brick(0.25, 0.44, 0.58), brick(0.42, 0.52, 0.16)
STONE, TRIMW, IRON, WOOD, BLACK = paint(0.52, 0.49, 0.43), paint(0.70, 0.68, 0.63), paint(0.045, 0.047, 0.05), paint(0.24, 0.135, 0.07), paint(0.03, 0.03, 0.033)
GREEN, OXBLOOD, INDIGO, MUSTARD, SLATE = paint(0.045, 0.14, 0.095), paint(0.24, 0.035, 0.03), paint(0.05, 0.085, 0.19), paint(0.55, 0.34, 0.07), paint(0.15, 0.17, 0.19)
PAVE, CONCRETE, TERRA = paint(0.36, 0.34, 0.31), paint(0.44, 0.43, 0.40), tone((0.42, 0.155, 0.085), 'shops')
GLASS, WARM = tone((1.0, 0.93, 0.82), 'shops'), tone((1.0, 0.84, 0.62), 'shops')
PIC = tone((1.0, 1.0, 1.0), 'shops')
BULB, NEON_R, NEON_B, NEON_Y = tone((1.0, 0.74, 0.40), cell=(1, 1)), tone((1.0, 0.12, 0.10), cell=(1, 1)), tone((0.15, 0.55, 1.0), cell=(1, 1)), tone((1.0, 0.72, 0.15), cell=(1, 1))
CANVAS = {k: tone(c, cell=(0, 0)) for k, c in dict(green=(0.045, 0.15, 0.09), red=(0.34, 0.045, 0.035), black=(0.035, 0.036, 0.04), navy=(0.05, 0.085, 0.19),
                                                  sand=(0.56, 0.47, 0.33), rust=(0.42, 0.15, 0.06), teal=(0.05, 0.27, 0.28), gold=(0.62, 0.40, 0.06), plum=(0.24, 0.07, 0.20)).items()}
STRIPES = {'stripe_green', 'stripe_red', 'stripe_blue'}


# What each invented shop shows in its windows (names.json has the shop, the `shops` tile the room). A street's list
# below gives its shops their names in the order of its table, a name a unit, no two neighbours with one room; the
# game's sign layer letters the boards from the city's atlas (landmarks.json `signs`, the last field).
SELLS = {room: ids.split() for room, ids in dict(
    clothes='thimbleberry hem-hollow twice-told paper-moth calico-jay pressline', grocer='sweetgum muscadine pecan-pine sagebrook dimewise',
    bakery='flour-finch crumbwell glazeworks scoop-street', cafe='porchlight copperpot daybreak oakroast slow-kettle', books='folio-fern dogear-alley last-groove',
    plants='petal-twine fernwhistle', barber='sharp-lines velvet-comb glow-nails', bar='hopvine night-heron barrel-bottle brass-possum idle-oar',
    folding='skillet-house smoky-hollow hickory-pit collard-co lucero sidewalk-slice basilio featherstone hot-hen smashline', hardware='ironmonger spoke-spur gearhaus treadwell').items()}
ROOM = {i: room for room, ids in SELLS.items() for i in ids}


class Shop:
    """One building. ring: [(x, z, ground)]; fronts: the directions (x, z) its fronts face; h: from the highest ground at
    its fronts to the top of its parapet; units: per front its shops, each a pattern of w and d ('wdw'), its share of the
    width by its letters; win: the picture of each shop's windows; up: windows of the upper storey a front (0: one
    storey); trim: its joinery; who: its shops' names (finish; names: how many, where its walls hold more shops than a front has units); canvas: per shop an awning ('' none); top: the parapet (flat, step, gable, clay,
    corbel); board: the sign boards' colour (None: no sign); door: the doors' colour."""

    def __init__(self, key, ring, fronts, h, wall, units, win=('books',), up=0, trim=IRON, canvas=('',), top='flat', board=BLACK, door=None,
                 side=None, sash='sash', blade=False, names=0, coping=STONE, folding=False, lintel=3.35, deep=True):
        who = ()
        self.__dict__.update(locals())


class Street:
    """One street's landmark: its buildings on their footprints, relative to an origin on the carriageway."""

    def __init__(self, name, origin, ground, shops, extra=None, stand=None, more=(), painted=(), bills=False):
        self.name, self.o, self.g, self.shops, self.extra = name, origin, ground, shops, extra
        self.more = more                                         # what `extra` builds: (ring, the height a car hits)
        self.stand = stand or origin                             # the point whose ground (`ground`) is the model's zero
        self.painted = {(k, d): who for k, d, who in painted}     # side walls with a picture: (shop, the way it faces) -> a brand's painted sign, or None: a mural
        self.bills = bills
        self.signs = []
        for s in shops:
            pts = [(x - origin[0], z - origin[1], g - ground) for x, z, g in s.ring]
            order = outward([p[:2] for p in pts])
            s.at = {(round(p[0], 3), round(p[1], 3)): p[2] for p in pts}
            s.pts = order
            s.edges = []
            for a, b in zip(order, order[1:] + order[:1]):
                L = math.dist(a, b)
                n = (-(b[1] - a[1]) / L, (b[0] - a[0]) / L)
                turn = lambda d: (d[0] * n[0] + d[1] * n[1]) / math.hypot(*d)
                near = max(s.fronts, key=turn)
                face = turn(near)
                s.edges.append([a, b, L, n, 1 + s.fronts.index(near) if face > 0.93 and L > 2.5 else 0])
        for s in shops:
            for e in s.edges:                                    # a wall another building stands against is no front
                if e[4] and self.beside(s, e[0], e[1], e[3], lambda q: 1.0) > 0:
                    e[4] = 0
            hi = [max(self.gy(s, a), self.gy(s, b)) for a, b, L, n, f in s.edges if f] or [max(s.at.values())]
            s.level = max(hi)
            s.topy = s.level + s.h
            s.roof = s.topy - (0.75 if s.h > 5 else 0.6)
        self.top = max(s.topy for s in shops)                     # every level's highest point, and its lowest
        self.skirt = round(min([min(s.at.values()) for s in shops] + [p[2] - ground for ring, _ in more for p in ring]) - 1.6, 2)

    def gy(self, s, p):
        return s.at[(round(p[0], 3), round(p[1], 3))]

    def beside(self, s, a, b, n, height=lambda q: q.roof):
        """How high another building covers the wall a-b from outside: the lowest of its neighbours' roofs along it."""
        top = 99.0
        for t in (0.08, 0.3, 0.5, 0.7, 0.92):
            p = (a[0] + (b[0] - a[0]) * t + n[0] * 0.35, a[1] + (b[1] - a[1]) * t + n[1] * 0.35)
            over = [height(q) for q in self.shops if q is not s and within(p, q.pts)]
            top = min(top, max(over) if over else -99.0)
        return top

    def build(self, lod):
        m = Mesh()
        self.signs = []
        for i, s in enumerate(self.shops):
            self.one(m, lod, s, random.Random(i * 7919 + 13))
        if self.extra:
            self.extra(self, m, lod)
        a = self.shops[0]                                        # the walls' foot, to the skirt every level keeps
        m.wall([a.pts[0], a.pts[1]], self.skirt, self.skirt + 0.5, a.wall, closed=False)
        return m

    # -------------------------------------------------------------------------------------------- a building
    def one(self, m, lod, s, rnd):
        far = lod == 'far'
        side = s.side or s.wall
        foot = min(s.at.values()) - 1.5
        self.nth = 0
        for a, b, L, n, front in s.edges:
            low = self.beside(s, a, b, n)
            if low >= s.roof - 0.05 and not front:
                continue
            y0 = max(foot, low - 0.15)
            if not front or far:
                m.wall([a, b], y0, s.topy if front else s.roof + (0.12 if not far else 0), s.wall if front else side, closed=False)
                if not (front or far) and L > 4 and low < -50 and self.open(s, a, b, n):
                    self.side(m, lod, s, a, b, L, n)
                continue
            self.front(m, lod, s, a, b, L, foot, front - 1, rnd)
        if far:
            m.cap(s.pts, s.roof, 'Roof')
            return
        m.cap(s.pts, s.roof, 'Roof')
        if lod == 'detail' and s.h > 3.5 and len(s.pts) and self.size(s) > 90:           # a unit and a hatch on the roof
            cx, cz = sum(p[0] for p in s.pts) / len(s.pts), sum(p[1] for p in s.pts) / len(s.pts)
            for k in range(1 + (self.size(s) > 200)):
                x, z = cx + (k * 4.4 - 1.5) * rnd.choice((-1, 1)), cz + rnd.uniform(-1.5, 1.5)
                m.box(x, z, 0.95, 0.65, s.roof - 0.02, min(s.roof + rnd.uniform(0.8, 1.15), self.top), CONCRETE)

    def open(self, s, a, b, n):
        """Whether the whole wall a-b stands free, with a car's width of air before it."""
        at = lambda t, d: (a[0] + (b[0] - a[0]) * t + n[0] * d, a[1] + (b[1] - a[1]) * t + n[1] * d)
        return not any(within(at(t, d), q.pts) for q in self.shops if q is not s for t in (0.03, 0.25, 0.5, 0.75, 0.97) for d in (0.3, 1.2, 2.2))

    def side(self, m, lod, s, a, b, L, n):
        """A wall that a gap or a side street leaves open: sash windows, a gutter with its pipe, the meters and their
        conduit; or, where the street has it painted, an old painted sign and no windows."""
        fine, f = lod == 'detail', Front(m, a, b)
        way = max(((k, d) for k, d in self.painted if k == s.key), key=lambda q: q[1][0] * n[0] + q[1][1] * n[1], default=None)
        mine = way is not None and way[1][0] * n[0] + way[1][1] * n[1] > 0.8 and L > 6
        floor, top = max(self.gy(s, a), self.gy(s, b)), s.roof + 0.12
        if mine and self.painted[way]:
            w = min(L - 1.8, 4.8 * (top - floor - 2.2), 8.5)
            P = f.P(L / 2, -0.012, top - 0.45 - w / 9.6)
            self.signs.append((P[0], P[1], P[2], f.o[0], f.o[1], w, w / 4.8, 'wall', self.painted[way]))
        if lod == 'mid':
            return
        rear = max(n[0] * d[0] + n[1] * d[1] for d in s.fronts) < -0.7      # to the yard behind: fewer things, nobody drives there
        rows = [] if mine else [floor + 1.35] + ([floor + 5.0] if s.h > 7 else [])
        count = min(5, int((L - 1.6) / (3.6 if not rear else 5.5)))
        for r, y in enumerate(rows):
            for i in range(count):
                x = L * (i + 0.5) / count
                if self.bills and not rear and r == i == 0:       # pasted bills in place of the first window
                    self.pic(f, x - 1.5, x + 1.5, y - 0.75, y + 0.75, -0.015, 'bills', GLASS)
                    continue
                self.pic(f, x - 0.5, x + 0.5, y, y + 1.6, -0.015, 'sash' if (i + r) % 3 else 'sash_blind', GLASS)
                if fine:
                    f.slab(x - 0.62, x + 0.62, y - 0.11, y, -0.09, 0, STONE, 'ft')
                    f.slab(x - 0.62, x + 0.62, y + 1.6, y + 1.8, -0.03, 0, STONE, 'f')
        if not fine or rear:
            return
        low = lambda x: self.gy(s, a) + (self.gy(s, b) - self.gy(s, a)) * x / L
        f.slab(0.02, L - 0.02, top - 0.16, top - 0.02, -0.15, 0, IRON, 'ftb')                       # the gutter, its pipe
        f.slab(L - 0.42, L - 0.32, low(L) - 0.2, top - 0.1, -0.11, 0, IRON, 'flr')
        x, y = 0.55, low(0.55)                                                                    # the meters
        f.slab(x - 0.03, x + 0.03, y + 1.7, top, -0.07, 0, CONCRETE, 'flr')
        f.slab(x - 0.17, x + 0.17, y + 1.15, y + 1.72, -0.2, 0, CONCRETE, 'flrtb')
        if L > 7:
            f.slab(x + 0.45, x + 0.79, y + 1.15, y + 1.72, -0.2, 0, CONCRETE, 'flrtb')
            f.slab(x + 1.15, x + 1.7, y + 0.18, y + 0.62, -0.3, 0, SLATE, 'flrtb')

    @staticmethod
    def size(s):
        return abs(sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(s.pts, s.pts[1:] + s.pts[:1]))) / 2

    def front(self, m, lod, s, a, b, L, foot, k, rnd):
        f, fine = Front(m, a, b), lod == 'detail'
        ga, gb = self.gy(s, a), self.gy(s, b)
        ground = lambda q: ga + (gb - ga) * q / L
        lin = s.level + s.lintel                                  # the underside of the wall over the shops: one line
        units = s.units[min(k, len(s.units) - 1)].split('|')
        ups = s.up[k] if isinstance(s.up, (tuple, list)) else s.up
        if lod == 'mid':                                          # a picture a shop on the plain wall
            f.wall(foot, s.topy, s.wall)
        else:
            holes = []
            if ups:
                w, y0, y1 = min(1.05, L / ups * 0.55), lin + 1.05, min(s.topy - 1.05, lin + 2.75)
                holes = [opening(L * (i + 0.5) / ups - w / 2, L * (i + 0.5) / ups + w / 2, y0, y1) for i in range(ups)]
            f.wall(lin, s.topy - (0.3 if s.top == 'clay' else 0), s.wall, holes)
            for i, h in enumerate(holes):
                x0, x1, y0, y1 = h[0][0][0], h[0][-1][0], h[0][0][1], h[1][0][1]
                if fine:
                    f.reveal(h, 0, 0.16, s.wall, sill=False)
                    f.slab(x0 - 0.12, x1 + 0.12, y0 - 0.12, y0, -0.07, 0.16, STONE, 'ftb')
                    f.slab(x0 - 0.16, x1 + 0.16, y1, y1 + 0.2, -0.025, 0, s.coping, 'fb')
                self.pic(f, x0, x1, y0, y1, 0.16 if fine else 0.04, s.sash if (i * 5 + k) % 3 else 'sash_blind', GLASS)
        total = sum(len(u) + 0.35 for u in units)
        x = 0.0
        for i, u in enumerate(units):
            w = L * (len(u) + 0.35) / total
            j = i if not s.names else self.nth                    # the shop's turn among its building's names
            self.nth += 1
            pic, cloth = s.win[j % len(s.win)], s.canvas[i % len(s.canvas)]
            self.shop(m, f, lod, s, x, x + w, u, ground, lin, foot, pic, cloth, s.who[j % len(s.who)] if s.who else None)
            x += w
        self.parapet(m, f, lod, s, L)

    def pic(self, f, x0, x1, y0, y1, d, name, mat, flip=False, span=None):
        """One face with one picture of the shops tile, a texel and a half inside its cell. span: the part of the picture
        shown, across."""
        p, q = span or (0.0, 1.0)
        (u0, v0), (u1, v1) = shop_uv(name, p, 0), shop_uv(name, q, 1)
        if flip:
            u0, u1 = u1, u0
        f.m.face([f.P(x0, d, y0), f.P(x1, d, y0), f.P(x1, d, y1), f.P(x0, d, y1)], mat, [(u0, v0), (u1, v0), (u1, v1), (u0, v1)])

    def shop(self, m, f, lod, s, x0, x1, u, ground, lin, foot, pic, cloth, who):
        """One shop between x0 and x1: brick piers, display windows over panelled bulkheads, a door set back, transom
        lights over all, an awning, a sign board."""
        fine, pier, W = lod == 'detail', 0.32, x1 - x0
        a, b = x0 + pier, x1 - pier
        floor = max(ground(x0), ground(x1)) if W < 9 else ground((x0 + x1) / 2) + 0.1
        floor = min(floor + 0.04, s.level + 0.06)
        tr = lin - (0.62 if lin - floor > 3.1 else 0.0)          # the transom bar
        warm = GLASS
        name = pic
        if lod == 'mid':
            self.pic(f, a, b, floor + 0.3, lin, -0.03, name, warm)
            if s.board:
                f.slab(a, b, lin + 0.2, lin + 0.9, -0.06, 0, s.board, 'f')
            return
        d = 0.34 if fine else 0.03
        f.wall(foot, lin, s.wall, s0=x0, s1=a)
        f.wall(foot, lin, s.wall, s0=b, s1=x1)
        if fine:                                                  # the opening's sides and head
            hole = opening(a, b, floor - 0.5, lin)
            f.reveal(hole, 0, d, s.wall, sill=False)
        # the bays: a window 2.6 parts wide to a door's 1.15
        parts = [2.6 if c == 'w' else 1.15 for c in u]
        scale = (b - a) / sum(parts)
        dw = min(1.15 * scale, 1.5) if 'd' in u else 0.0          # a door stays a door in a wide bay
        ww = ((b - a) - dw * u.count('d')) / max(1, u.count('w'))
        at = a
        sill = floor + (0.55 if not s.folding else 0.12)
        for c in u:
            w = ww if c == 'w' else dw
            p, q = at, at + w
            at = q
            if c == 'w':
                n = max(1, round(w / 3.3))                        # a picture is about three metres of window
                for i in range(n):
                    self.pic(f, p + w * i / n, p + w * (i + 1) / n, sill, tr - 0.04, d, name, warm, flip=(i + int(x0)) % 2 == 1)
                f.slab(p, q, foot, sill, d - 0.10 if fine else 0.04, d, s.trim, 'ft' if fine else 'f')
                if fine and not s.folding:
                    f.slab(p + 0.14, q - 0.14, floor + 0.14, sill - 0.12, d - 0.125, d - 0.1, s.trim, 'ft', k=0.86)
                continue
            back = 1.15 if fine and s.deep else d
            f.slab(p, q, foot, floor, 0.02, back + 0.02, PAVE, 'ft')
            if fine and s.deep:                                   # splayed returns of glass, the ceiling, the door
                t = min(0.22, w * 0.18)
                for q0, q1, e in ((p, p + t, 0), (q - t, q, 1)):
                    lo = [(q0, d, floor), (q1, back, floor)] if e == 0 else [(q0, back, floor), (q1, d, floor)]
                    self.leaf(f, lo, tr - 0.04, name, warm)
                f.poly([(p, back, tr - 0.05), (q, back, tr - 0.05), (q, d, tr - 0.05), (p, d, tr - 0.05)], TRIMW, 0.55)
                p, q = p + t, q - t
            with m.shaded(0.86 if fine else 1.0):
                self.pic(f, p, q, floor, tr - 0.04, back, 'door', s.doorpic, flip=int(x0 * 3) % 2 == 1)
        if tr < lin:
            n = max(1, round((b - a) / 4.0))
            for i in range(n):
                self.pic(f, a + (b - a) * i / n, a + (b - a) * (i + 1) / n, tr + 0.06, lin, d, 'transom', GLASS)
            f.slab(a, b, tr - 0.06, tr + 0.07, d - (0.09 if fine else 0.05), d, s.trim, 'fb' if fine else 'f')
        if fine:                                                  # the posts between window and door
            at = a
            for c in u[:-1]:
                at += ww if c == 'w' else dw
                f.slab(at - 0.05, at + 0.05, floor, tr, d - 0.09, d, s.trim, 'flr')
        c = f.P((a + b) / 2, -0.09, 0)                             # a corner shop's name once a side, not on every jog of its wall
        again = any(q[7] == 'front' and q[8] == who and q[3] * f.o[0] + q[4] * f.o[1] > 0.8 and math.dist((q[0], q[2]), (c[0], c[2])) < 24 for q in self.signs)
        if s.board and not again:
            sw, y0 = min(b - a, 6.2), lin + (0.18 if not cloth else 0.30)
            sh = min(0.72, 0.62 + 0.02 * sw)
            c = (a + b) / 2
            f.slab(c - sw / 2, c + sw / 2, y0, y0 + sh, -0.09, 0, s.board, 'flrtb' if fine else 'f')
            P = f.P(c, -0.09, y0 + sh / 2)
            self.signs.append((P[0], P[1], P[2], f.o[0], f.o[1], sw - 0.24, sh - 0.12, 'front', who))
            if fine:                                              # a lamp on a bent arm at each third
                for t in (0.22, 0.5, 0.78) if sw > 4 else (0.5,):
                    xx = c + (t - 0.5) * sw
                    f.slab(xx - 0.015, xx + 0.015, y0 + sh + 0.16, y0 + sh + 0.19, -0.44, 0, IRON, 'ftb')
                    f.slab(xx - 0.09, xx + 0.09, y0 + sh + 0.05, y0 + sh + 0.2, -0.5, -0.36, IRON, 'flr')
                    f.poly([(xx - 0.08, -0.37, y0 + sh + 0.05), (xx + 0.08, -0.37, y0 + sh + 0.05), (xx + 0.08, -0.49, y0 + sh + 0.05), (xx - 0.08, -0.49, y0 + sh + 0.05)], BULB)
        if s.blade and x0 < 0.1 and not again:                    # a plate 1.6 cm thick: the sign's faces stand 1.2 cm either side of its middle
            y = lin + 0.75
            f.slab(a - 0.228, a - 0.212, y, y + 0.95, -1.02, -0.17, IRON, 'flrtbk' if fine else 'lr')
            if fine:
                f.slab(a - 0.24, a - 0.2, y + 1.0, y + 1.04, -1.05, 0, IRON, 'lrtb')
            P = f.P(a - 0.22, -0.595, y + 0.475)
            self.signs.append((P[0], P[1], P[2], f.e[0], f.e[1], 0.74, 0.84, 'flag', who))
        if cloth:
            self.awning(f, a - 0.1, b + 0.1, tr + 0.05 if not s.folding else lin, lin + 0.22, 1.25, cloth, fine)

    def leaf(self, f, lo, top, name, mat):
        """A narrow pane between two foot points (s, d, y), the picture's edge on it."""
        (a, b) = lo
        with f.m.shaded(0.75):
            f.m.face([f.P(*a), f.P(*b), f.P(b[0], b[1], top), f.P(a[0], a[1], top)], mat, [shop_uv(name, u, v) for u, v in ((0.10, 0.02), (0.30, 0.02), (0.30, 1), (0.10, 1))])

    def awning(self, f, x0, x1, y0, y1, out, cloth, fine):
        """A canvas awning: the slope (striped ones a picture every 2 m), a valance, its ends; dark beneath."""
        def panel(p, q, a, b, k=1.0):
            pts = [f.P(p, *a), f.P(q, *a), f.P(q, *b), f.P(p, *b)]
            with f.m.shaded(k):
                if cloth in STRIPES:
                    f.m.face(pts, PIC, [shop_uv(cloth, u, v) for u, v in ((0, 0.1), (1, 0.1), (1, 0.9), (0, 0.9))])
                else:
                    f.m.poly(pts, CANVAS[cloth])
        n = max(1, round((x1 - x0) / 2.4)) if cloth in STRIPES else 1
        for i in range(n):
            p, q = x0 + (x1 - x0) * i / n, x0 + (x1 - x0) * (i + 1) / n
            panel(p, q, (-out, y0), (0, y1))
            panel(p, q, (-out, y0 - 0.24), (-out, y0), 0.86)
        plain = CANVAS['sand' if cloth in STRIPES else cloth]
        f.poly([(x0, 0, y0), (x0, -out, y0), (x0, 0, y1)], plain, 0.75)
        f.poly([(x1, -out, y0), (x1, 0, y0), (x1, 0, y1)], plain, 0.75)
        if fine:
            f.poly([(x0, 0, y1 - 0.02), (x1, 0, y1 - 0.02), (x1, -out, y0 - 0.02), (x0, -out, y0 - 0.02)], plain, 0.42)

    def parapet(self, m, f, lod, s, L):
        """The top of a front: its coping and its back over the roof, and the row's own ornament."""
        fine, T, y = lod == 'detail', 0.28, s.topy
        if lod == 'mid':
            f.poly([(L, 0, s.roof), (0, 0, s.roof), (0, 0, y), (L, 0, y)], s.wall, 0.8)
            return
        f.poly([(L, T, s.roof), (0, T, s.roof), (0, T, y), (L, T, y)], s.wall, 0.8)
        if s.top == 'clay':                                       # a pent roof of barrel tiles along the front
            n = max(1, round(L / 1.3))
            for i in range(n):
                p, q = L * i / n, L * (i + 1) / n
                m.face([f.P(p, -0.55, y - 0.85), f.P(q, -0.55, y - 0.85), f.P(q, T, y + 0.0), f.P(p, T, y + 0.0)], TERRA,
                       [shop_uv('clay', u, v) for u, v in ((0, 0), (1, 0), (1, 1), (0, 1))])
            f.poly([(0, 0, y - 0.85), (L, 0, y - 0.85), (L, -0.55, y - 0.85), (0, -0.55, y - 0.85)], WOOD, 0.5)
            f.poly([(0, 0, y - 0.85), (0, -0.55, y - 0.85), (0, T, y)], s.wall, 0.8)
            f.poly([(L, -0.55, y - 0.85), (L, 0, y - 0.85), (L, T, y)], s.wall, 0.8)
            if fine:
                for i in range(int(L / 0.8)):
                    x = (i + 0.5) * L / int(L / 0.8)
                    f.slab(x - 0.05, x + 0.05, y - 1.0, y - 0.86, -0.46, 0, WOOD, 'flrb')
            return
        f.slab(-0.03, L + 0.03, y - 0.13, y, -0.09, T + 0.03, s.coping, 'ftbk' if fine else 'ft')
        if s.top in ('corbel', 'step', 'gable') and fine:         # teeth of brick under the coping
            n = max(1, round(L / 2.6))
            for i in range(n):
                self.pic(f, L * i / n, L * (i + 1) / n, y - 0.62, y - 0.13, -0.035, 'corbel', s.wallpic)
            f.poly([(0, 0, y - 0.62), (L, 0, y - 0.62), (L, -0.035, y - 0.62), (0, -0.035, y - 0.62)], s.wall, 0.5)
        if fine:                                                  # a string course over the shops
            f.slab(0, L, s.level + s.lintel + 1.02, s.level + s.lintel + 1.12, -0.05, 0, s.coping if s.up else s.wall, 'ftb')
        if s.top in ('step', 'gable'):                            # the raised middle
            w = min(3.4, L * 0.42)
            c, r = L / 2, 0.62
            tops = [(c - w / 2, y + r), (c + w / 2, y + r)] if s.top == 'step' else [(c - w / 2, y + 0.12), (c, y + r + 0.25), (c + w / 2, y + 0.12)]
            f.sheet([(c - w / 2, y - 0.02), (c + w / 2, y - 0.02)] + tops[::-1], -0.002, s.wall)
            f.poly([(c + w / 2, T, y - 0.02), (c - w / 2, T, y - 0.02)] + [(x, T, yy) for x, yy in tops], s.wall, 0.8)
            for (xa, ya), (xb, yb) in zip([(c - w / 2, y - 0.02)] + tops, tops + [(c + w / 2, y - 0.02)]):
                f.poly([(xa, -0.05, ya), (xb, -0.05, yb), (xb, T + 0.03, yb), (xa, T + 0.03, ya)], s.coping)
            if fine and s.top == 'step':
                f.slab(c - 0.7, c + 0.7, y + 0.1, y + 0.42, -0.03, 0, STONE, 'flrtb')

    # -------------------------------------------------------------------------------------------- what stands outside
    def rail(self, m, pts, h, fine, mat=IRON, every=1.7):
        """A patio's railing along a line of (x, z, y): posts, two rails, thin bars between them."""
        for (ax, az, ay), (bx, bz, by) in zip(pts, pts[1:]):
            L = math.dist((ax, az), (bx, bz))
            n = max(1, round(L / every))
            for y, w in ((h, 0.05), (0.12, 0.035)):
                m.beam((ax, ay + y, az), (bx, by + y, bz), w, mat)
            if not fine:
                continue
            for i in range(n + 1):
                t = i / n
                p = (ax + (bx - ax) * t, ay + (by - ay) * t, az + (bz - az) * t)
                m.beam((p[0], p[1] - 0.1, p[2]), (p[0], p[1] + h, p[2]), 0.05, mat)
            for y in (0.42, 0.72):
                m.beam((ax, ay + y, az), (bx, by + y, bz), 0.018, mat)

    def table(self, m, x, z, y, cloth, fine, r=1.35, chairs=True):
        """A table under a market umbrella, four chairs."""
        n = 8 if fine else 6
        ring = [(x + r * math.cos(2 * math.pi * k / n), z + r * math.sin(2 * math.pi * k / n)) for k in range(n)]
        for a, b in zip(ring, ring[1:] + ring[:1]):
            m.tri((a[0], y + 2.12, a[1]), (x, y + 2.72, z), (b[0], y + 2.12, b[1]), CANVAS[cloth])
            with m.shaded(0.5):
                m.tri((b[0], y + 2.11, b[1]), (x, y + 2.70, z), (a[0], y + 2.11, a[1]), CANVAS[cloth])
        m.beam((x, y, z), (x, y + 2.7, z), 0.05, WOOD)
        if not fine:
            return
        top = [(x + 0.42 * math.cos(math.pi * k / 3), z + 0.42 * math.sin(math.pi * k / 3)) for k in range(6)]
        m.prism(top, y + 0.70, y + 0.74, STONE)
        for k in range(4 if chairs else 0):
            c, q = math.cos(math.pi * k / 2 + 0.6), math.sin(math.pi * k / 2 + 0.6)
            m.box(x + 0.78 * c, z + 0.78 * q, 0.19, 0.19, y + 0.40, y + 0.45, IRON)
            m.beam((x + 0.96 * c, y + 0.02, z + 0.96 * q), (x + 0.99 * c, y + 0.86, z + 0.99 * q), 0.3, IRON, d=0.03, ref=(c, 0, q))

    def strings(self, m, a, b, sag=0.45, n=9):
        """A string of bulbs between two points (x, y, z)."""
        at = lambda t: (a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - 4 * sag * t * (1 - t), a[2] + (b[2] - a[2]) * t)
        for i in range(0, n + 1, 3):
            if i < n:
                m.beam(at(i / n), at(min(1, (i + 3) / n)), 0.012, IRON)
        for i in range(n):
            x, y, z = at((i + 0.5) / n)
            r = 0.055
            t = [(x, y - 0.13, z), (x + r, y - 0.03, z - r), (x - r, y - 0.03, z - r), (x, y - 0.03, z + r)]
            for tri in ((0, 1, 2), (0, 2, 3), (0, 3, 1), (1, 3, 2)):
                m.tri(*(t[k] for k in tri), BULB)

    def flat(self, m, ring, y, mat, foot=None):
        """A paved terrace: its top and its edge down into the ground."""
        ring = outward(ring)
        m.cap(ring, y, mat)
        if foot is not None:
            m.wall(ring, foot, y, mat)

    def local(self, x, z):
        return (x - self.o[0], z - self.o[1])


def within(p, ring):
    hit = False
    for a, b in zip(ring, ring[1:] + ring[:1]):
        if (a[1] > p[1]) != (b[1] > p[1]) and p[0] < a[0] + (p[1] - a[1]) * (b[0] - a[0]) / (b[1] - a[1]):
            hit = not hit
    return hit


# ---------------------------------------------------------------- Virginia-Highland
# The crossing of North Highland and Virginia Avenue. North-west: one row of shops round the corner, the corner cut where
# the trolley turned; east of Highland the narrow row with the pub; the terrace restaurant on the south-west corner,
# set back behind its patio; the cafe and the two storey ice cream parlour on the south-east; the fire station a block north.
E_, W_ = (0.98, -0.19), (-0.98, 0.18)
P = lambda *v: [tuple(v[i:i + 3]) for i in range(0, len(v), 3)]
VAHI = [
    # west side of North Highland, from the north
    Shop('w1056', P(3314.2, -2548.1, 47.79, 3315.2, -2538.7, 47.75, 3299.9, -2538.9, 45.79, 3298.9, -2548.2, 45.91), [E_], 5.0, WHITE, ['wdw'], ('plants',), top='gable',
         trim=GREEN, canvas=('green',), board=GREEN),
    Shop('w1052', P(3290.3, -2530.9, 44.87, 3290.4, -2520.8, 44.77, 3319.7, -2520.7, 47.72, 3317.7, -2530.9, 47.8), [E_], 7.9, DARK, ['wdw'], ('clothes',), up=4,
         top='corbel', canvas=('black',), trim=BLACK),
    Shop('w1046', P(3319.7, -2520.7, 47.72, 3321.3, -2514.2, 47.82, 3299.7, -2513.7, 45.44, 3298.1, -2520.8, 45.38), [E_], 4.7, BROWN, ['wdw'], ('cafe',),
         canvas=('rust',), board=IRON, trim=WOOD, blade=True),
    Shop('w1044', P(3299.7, -2513.7, 45.44, 3301.8, -2505.7, 45.54, 3322.9, -2505.9, 47.92, 3321.3, -2514.2, 47.82), [E_], 4.9, RED, ['wdw'], ('clothes',), top='step',
         canvas=('stripe_green',), board=GREEN, trim=GREEN),
    Shop('w1042', P(3322.9, -2505.9, 47.92, 3325.6, -2490.1, 48.11, 3302.5, -2490.2, 45.55, 3302.8, -2505.7, 45.62), [E_], 8.3, RED, ['wdw|wdw'], ('bar', 'clothes'), up=6,
         top='corbel', canvas=('', 'navy'), board=INDIGO, trim=TRIMW, blade=True),
    Shop('w1034', P(3325.6, -2490.1, 48.11, 3328.6, -2474.4, 48.6, 3304.9, -2477.4, 45.86, 3302.5, -2490.2, 45.55), [E_], 5.3, BUFF, ['wdw|wdw'], ('books',), top='clay',
         canvas=('red',), board=OXBLOOD, trim=OXBLOOD),
    Shop('w1026', P(3304.9, -2477.4, 45.86, 3306.5, -2470.3, 46.15, 3316.9, -2466, 47.06, 3331.5, -2459.9, 49.08, 3328.6, -2474.4, 48.6), [E_], 5.1, DARK, ['wdw|dw'], ('bar',),
         top='step', canvas=('', 'green'), board=GREEN, trim=WOOD, blade=True),
    Shop('w1018', P(3333.6, -2451.1, 49.6, 3331.5, -2459.9, 49.08, 3316.9, -2466, 47.06, 3317.6, -2459.2, 47.36), [E_], 4.8, WHITE, ['wdw'], ('plants',), canvas=('teal',), board=SLATE,
         trim=SLATE),
    Shop('w1012', P(3335.2, -2442.4, 49.72, 3333.6, -2451.1, 49.6, 3317.6, -2459.2, 47.36, 3318.2, -2451.8, 47.78), [E_], 4.8, RED, ['wdw'], ('clothes',), canvas=('stripe_blue',),
         board=INDIGO, trim=TRIMW),
    # the cut corner and the shops along Virginia
    Shop('corner', P(3327.6, -2432.9, 49.88, 3335.2, -2442.4, 49.72, 3318.2, -2451.8, 47.78, 3315.7, -2451.6, 47.64, 3316.7, -2441.4, 48.46, 3319.6, -2441.7, 48.59, 3325.1, -2442.2, 48.92),
         [(0.78, 0.62)], 5.9, RED, ['wwdww'], ('cafe',), top='step', canvas=('stripe_red',), board=OXBLOOD, trim=TRIMW, lintel=3.6),
    Shop('v996', P(3320.3, -2431.5, 49.68, 3327.6, -2432.9, 49.88, 3325.1, -2442.2, 48.92, 3319.6, -2441.7, 48.59), [(0.19, 0.98)], 5.0, RED, ['wdw'], ('books',), canvas=('gold',),
         trim=TRIMW),
    Shop('v994', P(3311.4, -2430.7, 49.45, 3320.3, -2431.5, 49.68, 3319.6, -2441.7, 48.59, 3316.7, -2441.4, 48.46, 3315.7, -2451.6, 47.64, 3309.6, -2451.2, 47.28), [(0.09, 1)], 5.0, CREAM,
         ['wdw|dw'], ('plants', 'clothes'), canvas=('sand',), board=GREEN, trim=GREEN, top='corbel'),
    Shop('v992', P(3302.2, -2450.6, 46.91, 3309.6, -2451.2, 47.28, 3311.4, -2430.7, 49.45, 3304.2, -2430, 49.28), [(0.09, 1)], 4.8, RED, ['wdw'], ('clothes',), canvas=('black',)),
    Shop('v990', P(3297.3, -2429.3, 49.18, 3304.2, -2430, 49.28, 3302.2, -2450.6, 46.91, 3295.8, -2449.8, 46.71), [(0.09, 1)], 4.8, SAGE, ['wdw'], ('plants',), board=WOOD, trim=WOOD),
    Shop('v988', P(3289.3, -2449.4, 46.57, 3290.8, -2428.7, 49.13, 3297.3, -2429.3, 49.18, 3295.8, -2449.8, 46.71), [(0.09, 1)], 5.1, BROWN, ['wdw'], ('bar',), top='step', canvas=('plum',),
         board=IRON, trim=WOOD, blade=True, folding=True),
    # east side of North Highland, from the north: a long low front, two shops, the pub's row down to the filling station
    Shop('e1043', P(3345.1, -2512.4, 48.08, 3347.1, -2501, 48.15, 3373.3, -2501.4, 49.15, 3397.2, -2501.7, 49.05, 3394.3, -2517.7, 48.65, 3367.7, -2517.6, 48.85, 3363, -2512.8, 48.88), [W_], 4.9, ROSE,
         ['wdw|w'], ('bar',), board=OXBLOOD, trim=BLACK, folding=True),
    Shop('e1041', P(3347.1, -2501, 48.15, 3349.3, -2491, 48.43, 3375.1, -2491, 49.41, 3373.3, -2501.4, 49.15), [W_], 5.6, DARK, ['wwdw'], ('bar',), top='step', canvas=('green',), board=GREEN,
         trim=WOOD, blade=True),
    Shop('e1039', P(3349.3, -2491, 48.43, 3350.6, -2484.3, 48.61, 3376.4, -2484.5, 49.7, 3375.1, -2491, 49.41), [W_], 4.7, CREAM, ['wdw'], ('clothes',), canvas=('stripe_red',), board=OXBLOOD,
         trim=OXBLOOD),
    Shop('e1037', P(3350.6, -2484.3, 48.61, 3351.2, -2481.1, 48.73, 3376.9, -2481.4, 49.81, 3376.4, -2484.5, 49.7), [W_], 4.5, NAVY, ['dw'], ('plants',), board=WOOD, trim=TRIMW),
    Shop('e1035', P(3351.2, -2481.1, 48.73, 3351.8, -2476.6, 49.03, 3366, -2476.8, 49.86, 3377.5, -2478.6, 49.9, 3376.9, -2481.4, 49.81), [W_], 4.9, RED, ['wdw'], ('bar',), top='corbel',
         board=OXBLOOD, trim=WOOD, blade=True),
    Shop('e1033', P(3351.8, -2476.6, 49.03, 3352.9, -2471.3, 49.46, 3366, -2473.7, 49.91, 3366, -2476.8, 49.86), [W_], 4.6, BUFF, ['wdw'], ('books',), canvas=('green',), board=GREEN, trim=GREEN),
    # the south-west corner: the restaurant behind its terrace, two shops down the hill's shoulder, two more on Highland
    Shop('sw-corner', P(3286.8, -2385.8, 50.87, 3308.9, -2370.4, 51.01, 3315.6, -2380, 50.71, 3324.3, -2391.5, 50.64, 3313.5, -2398.6, 50.41, 3306.4, -2389.9, 50.59, 3295.5, -2398, 50.33),
         [(0.55, -0.83), (-0.78, -0.62)], 5.6, BROWN, ['wdw', 'w'], ('folding',), top='clay', board=GREEN, trim=GREEN, folding=True, lintel=3.3),
    Shop('sw-1002', P(3324.3, -2391.5, 50.64, 3335.4, -2383.1, 50.9, 3326.7, -2371.6, 50.83, 3315.6, -2380, 50.71), [(0.6, -0.8)], 8.0, RED, ['wdw|wdw'], ('bar', 'cafe'), up=5, top='corbel',
         canvas=('green',), board=GREEN, trim=TRIMW),
    Shop('sw-1000', P(3335.4, -2383.1, 50.9, 3343.8, -2376.3, 51.27, 3331.2, -2364.9, 50.94, 3324.9, -2370.8, 50.83, 3326.7, -2371.6, 50.83), [(0.63, -0.78)], 4.9, DARK, ['wdw'], ('bar',),
         canvas=('red',), board=OXBLOOD, trim=BLACK, blade=True),
    Shop('sw-998', P(3333, -2362.6, 50.99, 3337.4, -2354.5, 51.19, 3352.2, -2362.5, 51.94, 3347.9, -2370.6, 51.57), [(0.88, -0.47)], 5.2, ROSE, ['wdw'], ('clothes',), top='gable',
         canvas=('navy',), board=INDIGO, trim=TRIMW),
    Shop('sw-992', P(3333.3, -2352.8, 51.18, 3334.8, -2344.2, 51.42, 3358.1, -2348.7, 52.39, 3356.6, -2355.8, 52.31, 3354, -2356.4, 52.05), [(0.98, -0.2)], 8.1, BUFF, ['wdw'], ('plants',), up=3,
         top='clay', trim=BLACK),
    # the south-east corner
    Shop('se-corner', P(3383.8, -2417.5, 51.4, 3387.6, -2404, 52.14, 3389.6, -2398.1, 52.41, 3394.8, -2399.8, 52.6, 3409.3, -2405.5, 53.08, 3405.1, -2418.6, 52.1), [(-0.05, -1), (-0.96, 0.27)],
         5.4, WHITE, ['wdw|wdw|w', 'ww'], ('cafe', 'clothes', 'books'), top='corbel', canvas=('black',), trim=BLACK),
    Shop('se-1017', P(3367.8, -2397.4, 51.38, 3387.6, -2404, 52.14, 3389.6, -2398.1, 52.41, 3394.8, -2399.8, 52.6, 3396.6, -2394.5, 52.87, 3394.2, -2393.7, 52.78, 3396.8, -2385.9, 53.2, 3387.5, -2382.8, 52.82, 3383.3, -2395.6, 52.21, 3369.9, -2391.2, 51.57), [(-0.95, 0.32), (-0.32, -0.95)], 4.8, GREY, ['wd', 'www'], ('folding',),
         board=MUSTARD, trim=BLACK, folding=True),
    Shop('se-1025', P(3415, -2412.3, 52.75, 3427.8, -2410.7, 53.21, 3426.6, -2401, 53.92, 3424.5, -2401.3, 53.84, 3423.9, -2396.6, 54.02, 3413.2, -2398, 53.55), [(0.12, -1)], 8.2, CORAL,
         ['wdw|w'], ('cafe',), up=4, top='corbel', canvas=('stripe_green',), board=GREEN, trim=TRIMW),
    Shop('se-995', P(3396.7, -2379.9, 53.41, 3400.8, -2366.8, 54.07, 3387.4, -2362.5, 53.36, 3384.3, -2363.1, 52.94, 3381, -2373.6, 52.6, 3383.1, -2375.6, 52.77), [(-0.95, 0.3)], 7.6, BROWN,
         ['wdw'], ('books',), up=3, top='corbel', trim=TRIMW),
]
FIRE = P(3340.7, -2566.8, 48.71, 3340.7, -2561.1, 48.51, 3344.1, -2561.1, 48.7, 3344.1, -2553, 48.43, 3370.4, -2553, 48.75, 3370.4, -2566.9, 49.2)
RED_DOOR = tone((0.42, 0.045, 0.03), 'shops')
SHINGLE, BOARDS = paint(0.115, 0.105, 0.10), paint(0.60, 0.53, 0.40)


def fire_station(st, m, lod):
    """The station of 1925, a bungalow large enough for an engine: brown brick, two floors, a low gabled roof with deep
    bracketed eaves, one arched engine door to the avenue, a porch under its own gable beside it, a flagpole."""
    fine, far, mid = lod == 'detail', lod == 'far', lod == 'mid'
    q, wall, y = st.local, BROWN, 48.72 - st.g
    x0, x1, xr, z0, z1, zp = 3340.7, 3344.1, 3370.4, -2566.9, -2553.0, -2561.1
    foot, eave, rise, zc = y - 1.4, y + 6.4, 2.35, (z0 + z1) / 2
    half = (z1 - z0) / 2                                          # the walls' reach from the ridge; the eaves hang 0.95 m on
    e = eave - 0.95 * rise / half
    P3 = lambda x, yy, z: (x - st.o[0], yy, z - st.o[1])
    for a, b in ((q(x1, z1), q(xr, z1)), (q(xr, z1), q(xr, z0)), (q(xr, z0), q(x1, z0))):
        m.wall([a, b], foot, eave, wall, closed=False)
        L = math.dist(a, b)
        if far or mid or L < 20:
            continue
        f = Front(m, a, b)                                        # the long sides: sash windows on two floors
        for k in range(6):
            for i, yy in enumerate((y + 1.2, y + 4.2)):
                s = L * (k + 0.5) / 6
                st.pic(f, s - 0.55, s + 0.55, yy, yy + 1.65, -0.02, 'sash' if (k + i) % 3 else 'sash_blind', GLASS)
                if fine:
                    f.slab(s - 0.7, s + 0.7, yy - 0.12, yy, -0.1, 0, STONE, 'ftb')
    # the avenue's front (its left end is the north one): the engine door in the southern half, windows over it
    f = Front(m, q(x1, z0), q(x1, z1))
    c, w = f.L - 4.55, 3.9
    if far or mid:
        f.wall(foot, eave, wall)
        if mid:
            st.pic(f, c - w / 2, c + w / 2, y, y + 4.0, -0.03, 'bay', RED_DOOR)
    else:
        curve = [(c - w / 2 * math.cos(math.pi * k / 8), y + 3.45 + 0.95 * math.sin(math.pi * k / 8)) for k in range(9)]
        arch = ([(c - w / 2, y), (c + w / 2, y)], curve)
        wins = [opening(s - 0.5, s + 0.5, y + 4.8, y + 6.05) for s in (c - 1.6, c, c + 1.6)] + [opening(s - 0.5, s + 0.5, y + 4.3, y + 5.95) for s in (1.7, 4.0)]
        f.wall(foot, eave, wall, [arch] + wins)
        d = 0.45 if fine else 0.03
        st.pic(f, c - w / 2, c + w / 2, y + 0.02, y + 3.45, d, 'bay', RED_DOOR)
        f.sheet([(c - w / 2, y + 3.45), (c + w / 2, y + 3.45)] + curve[1:-1][::-1], d, SLATE)
        for i, h in enumerate(wins):
            a0, a1, b0, b1 = h[0][0][0], h[0][1][0], h[0][0][1], h[1][0][1]
            st.pic(f, a0, a1, b0, b1, 0.14 if fine else 0.03, 'sash' if i % 2 else 'sash_blind', WARM)
            if fine:
                f.reveal(h, 0, 0.14, wall, sill=False)
                f.slab(a0 - 0.12, a1 + 0.12, b0 - 0.13, b0, -0.08, 0.14, STONE, 'ftb')
        if fine:
            f.reveal(arch, -0.05, d, wall)
            f.frame(arch, 0.32, 0.05, ROSE)
            for s in (c - w / 2 - 0.68, c + w / 2 + 0.68):        # a lantern each side of the door
                f.slab(s - 0.1, s + 0.1, y + 2.6, y + 2.95, -0.3, -0.1, BULB, 'flrtb')
                f.slab(s - 0.13, s + 0.13, y + 2.95, y + 3.02, -0.33, 0, IRON, 'flrtb')
    # the roof: two slopes over the long axis, boards and studs in the avenue's gable
    xw, xe, ridge = x1 - 1.05, xr + 0.7, eave + rise
    for za, s in ((zc - half - 0.95, 1), (zc + half + 0.95, -1)):
        pts = [P3(xw, e, za), P3(xe, e, za), P3(xe, ridge, zc), P3(xw, ridge, zc)]
        m.poly(pts if s < 0 else pts[::-1], SHINGLE)
        if not far:
            with m.shaded(0.42):
                pts = [(a, b - 0.16, d) for a, b, d in pts]
                m.poly(pts[::-1] if s < 0 else pts, WOOD)
            m.beam(P3(xw, e - 0.08, za), P3(xw, ridge - 0.08, zc), 0.09, TRIMW, d=0.26)      # the barge board, the fascia
            m.beam(P3(xw, e - 0.1, za), P3(xe, e - 0.1, za), 0.08, TRIMW, d=0.2)
    west = [P3(x1, eave, z0), P3(x1, eave, z1), P3(x1, ridge - 0.05, zc)]
    m.poly(west, BOARDS)
    m.poly([(xr - x1 + a, b, d) for a, b, d in west[::-1]], wall)
    if fine:
        for t in (-0.92, -0.5, 0.0, 0.5, 0.92):                   # brackets under the gable, studs on its face
            z, yy = zc + t * half, eave + rise * (1 - abs(t)) - 0.28
            m.beam(P3(xw + 0.1, yy, z), P3(x1, yy, z), 0.12, WOOD, d=0.16)
            m.beam(P3(xw + 0.25, yy, z), P3(x1 - 0.03, yy - 0.75, z), 0.1, WOOD)
            if abs(t) < 0.9:
                m.beam(P3(x1 - 0.03, eave, z), P3(x1 - 0.03, yy + 0.1, z), 0.12, WOOD, d=0.06)
        for k in range(11):                                       # rafter ends along the eaves
            for za, s in ((z0, -1), (z1, 1)):
                m.beam(P3(x1 + 1.2 + k * 2.4, e + 0.02, za + s * 0.85), P3(x1 + 1.2 + k * 2.4, eave - 0.14, za), 0.1, WOOD, d=0.14)
    # the porch beside the door: brick piers, a gable of its own
    ph, xp, pn, ps = y + 3.1, x0 + 0.35, z0 + 0.25, zp - 0.1
    pc, pr = (pn + ps) / 2, ph + 1.35
    if far:
        m.wall(outward([q(xp, pn), q(x1, pn), q(x1, ps), q(xp, ps)]), foot, ph, wall)
    else:
        st.flat(m, [q(x0, z0 + 0.1), q(x1, z0 + 0.1), q(x1, zp), q(x0, zp)], y + 0.32, CONCRETE, foot)
        for z in (pn + 0.3, ps - 0.3):
            m.box(*q(xp + 0.3, z), 0.3, 0.3, y + 0.3, ph, wall)
        g = Front(m, q(xp, pn), q(xp, ps))
        g.slab(-0.1, g.L + 0.1, ph - 0.4, ph, 0, 0.6, TRIMW, 'flrbk' if fine else 'f')
        st.pic(f, 2.3, 3.5, y + 0.32, y + 2.75, -0.04, 'door', st.shops[0].doorpic)
        st.pic(f, 0.7, 1.8, y + 1.1, y + 2.7, -0.03, 'sash', WARM)
    for za, s in ((pn - 0.5, 1), (ps + 0.5, -1)):
        pts = [P3(xp - 0.55, ph - 0.12, za), P3(x1, ph - 0.12, za), P3(x1, pr, pc), P3(xp - 0.55, pr, pc)]
        m.poly(pts if s < 0 else pts[::-1], SHINGLE)
        if fine:
            with m.shaded(0.42):
                pts = [(a, b - 0.12, d) for a, b, d in pts]
                m.poly(pts[::-1] if s < 0 else pts, WOOD)
    m.poly([P3(xp, ph, pn), P3(xp, ph, ps), P3(xp, pr - 0.05, pc)], BOARDS)
    m.box(*q(xr - 5.0, zc + 3.4), 0.45, 0.45, eave - 0.4, ridge + 0.55, wall, STONE)         # the chimney
    if fine:
        m.cylinder(q(x0 - 1.2, zp + 1.6), 0.05, y - 0.3, y + 7.4, 6, TRIMW)


def vahi_street(st, m, lod):
    """The fire station, and what stands on the sidewalks and the terraces."""
    fire_station(st, m, lod)
    blossoms(st, m, 'e1033', (0.18, 0.98), lod)
    if lod in ('mid', 'far'):
        return
    fine = lod == 'detail'
    g = lambda v: v - st.g
    T = lambda x, z, y: (*st.local(x, z), g(y))
    # the corner restaurant's terrace: brick paving, a railing to the street, umbrellas, bulbs between posts
    deck, y = [(3299.2, -2400.4), (3306.6, -2394.6), (3313.6, -2402.6), (3327.2, -2393.6), (3330.4, -2397.9), (3315.2, -2408.6), (3303.6, -2406.4)], 50.78
    st.flat(m, [st.local(*p) for p in deck], g(y), PAVE, g(49.6))
    st.rail(m, [T(*p, y) for p in (deck[4], deck[5], deck[6], deck[0])], 1.0, fine)
    for x, z, c in ((3317.4, -2404.0, 'green'), (3321.8, -2401.0, 'sand'), (3326.2, -2398.0, 'green'), (3308.0, -2402.6, 'sand'), (3312.2, -2405.4, 'green')):
        st.table(m, *st.local(x, z), g(y), c, fine)
    # the grill's own patio on the south-east, towards the crossing
    deck, y2 = [(3363.6, -2400.6), (3366.9, -2398.4), (3386.6, -2405.0), (3383.6, -2413.6), (3366.4, -2409.6)], 51.75
    st.flat(m, [st.local(*p) for p in deck], g(y2), PAVE, g(50.4))
    st.rail(m, [T(*p, y2) for p in (deck[3], deck[4], deck[0])], 1.0, fine, BLACK)
    for x, z, c in ((3368.6, -2404.6, 'gold'), (3373.4, -2405.8, 'black'), (3378.2, -2407.4, 'gold'), (3382.4, -2409.4, 'black')):
        st.table(m, *st.local(x, z), g(y2), c, fine)
    for x, z, yy, c in ((3344.0, -2505.6, 48.2, 'green'), (3347.2, -2487.6, 48.85, 'rust'), (3348.9, -2478.9, 49.2, 'rust')):   # tables before the pub's row
        st.table(m, *st.local(x, z), g(yy), c, fine, r=1.1)
    if not fine:
        return
    at = lambda p, yy: (p[0] - st.o[0], g(yy), p[1] - st.o[1])
    post = lambda p, y0, y1, mat: m.beam(at(p, y0), at(p, y1), 0.09, mat, ends=True)
    A, B, C = (3315.6, -2408.0), (3330.0, -2397.8), (3303.8, -2406.0)
    for p in (A, B, C):
        post(p, y - 0.2, y + 3.4, WOOD)
    for a, b in ((A, (3313.7, -2398.9)), (B, (3324.1, -2391.9)), (A, B), (C, A), (A, (3319.0, -2395.4))):
        st.strings(m, at(a, y + 3.35), at(b, y + 3.4))
    for a, b in (((3367.9, -2397.7), (3366.6, -2409.4)), ((3377.0, -2400.8), (3374.6, -2411.4)), ((3386.9, -2404.1), (3383.4, -2413.2))):
        post(b, y2 - 0.3, y2 + 3.2, BLACK)
        st.strings(m, at(a, y2 + 3.1), at(b, y2 + 3.2))


# ---------------------------------------------------------------- Little Five Points
# Euclid Avenue from the cinema of 1940 to Moreland: low party-wall shops of the 1920s, painted every colour, the
# long row on the north-west turning off the street to leave the plaza. The row stands 1.3 m further back than mapped,
# all of it, because the game's street is wider.
PLUMB = paint(0.16, 0.05, 0.14)
L5P = [
    # south-east side of Euclid, from the theatre up to the crossing
    Shop('theatre', P(3639.3, -348.6, 56.71, 3670.5, -306, 55.4, 3685.7, -317.2, 55.71, 3681.6, -322.8, 55.53, 3659.7, -352.6, 56.36, 3652.3, -347.1, 56.07, 3646.3, -355, 57.17), [(-0.69, -0.725)], 9.4, BUFF, ['wddddw'], ('cafe',), board=None, trim=BLACK, door=OXBLOOD, lintel=3.5),
    Shop('s613', P(3646.3, -355, 57.17, 3652.3, -347.1, 56.07, 3659.7, -352.6, 56.36, 3652.9, -360.6, 57.39), [(-0.69, -0.725)], 5.0, TEAL, ['wdw'], ('clothes',), canvas=('gold',), board=PLUMB, trim=TRIMW),
    Shop('s1105', P(3652.6, -364.9, 57.56, 3659.6, -371.7, 57.9, 3671.7, -345.9, 56.08, 3668.1, -343.2, 55.93), [(-0.69, -0.725)], 5.3, OCHRE, ['wdw'], ('cafe',), top='step', canvas=('stripe_red',), board=OXBLOOD, trim=TRIMW),
    Shop('s1105b', P(3671.7, -345.9, 56.08, 3687.4, -327.2, 55.7, 3686.9, -334.4, 55.8, 3697.3, -343.4, 56.23, 3672.9, -371.8, 57.56, 3669.5, -369, 57.46, 3663.8, -375.6, 58.08, 3659.6, -371.7, 57.9), [(-0.69, -0.725)], 6.2, PLUM, ['wd'], ('bar',), top='corbel', board=MUSTARD, trim=BLACK, blade=True),
    Shop('s1101', P(3663.8, -375.6, 58.08, 3667.1, -378.6, 58.19, 3672.9, -371.8, 57.56, 3669.5, -369, 57.46), [(-0.69, -0.725)], 5.0, SKY, ['wd'], ('plants',), board=IRON, trim=TRIMW),
    Shop('s1111', P(3677.1, -385.1, 58.51, 3702.7, -357.3, 56.91, 3716.4, -369.9, 57.61, 3690.8, -397.7, 59.01), [(-0.69, -0.725)], 5.4, CORAL, ['wdw|wdw|dw'], ('clothes', 'books', 'cafe'), top='corbel', canvas=('teal', '', 'gold'), board=INDIGO, trim=TRIMW),
    Shop('s1123', P(3708.5, -414.1, 59.62, 3716.4, -421.3, 60.01, 3741.9, -393.4, 59.34, 3734, -386.2, 58.75), [(-0.69, -0.725)], 5.6, RED, ['wdw|dw'], ('bar', 'plants'), top='step', canvas=('', 'green'), board=GREEN, trim=GREEN, side=WHITE),
    Shop('s1117', P(3716.4, -421.3, 60.01, 3724.4, -428.9, 60.3, 3742.2, -409.8, 59.89, 3750.1, -400.7, 60, 3741.9, -393.4, 59.34), [(-0.69, -0.725)], 5.0, LIME, ['wdw|wd'], ('clothes', 'books'), canvas=('plum',), board=PLUMB, trim=BLACK),
    Shop('s1129', P(3731.8, -435.8, 60.66, 3724.4, -428.9, 60.3, 3742.2, -409.8, 59.89, 3749.6, -416.7, 60.43), [(-0.69, -0.725)], 5.2, BUFF, ['wdw|wd'], ('books', 'cafe'), top='clay', board=OXBLOOD, trim=OXBLOOD),
    Shop('s1133', P(3731.8, -435.8, 60.66, 3735.9, -439.8, 60.82, 3747.6, -426.8, 60.62, 3753.6, -420.2, 60.71, 3749.6, -416.7, 60.43), [(-0.69, -0.725)], 4.8, TEAL, ['wd'], ('clothes',), canvas=('rust',), board=IRON, trim=WOOD, blade=True),
    Shop('s612', P(3735.9, -439.8, 60.82, 3744.2, -448.1, 61.18, 3754.5, -436.7, 61.14, 3756.3, -434.8, 61.17, 3747.6, -426.8, 60.62), [(-0.69, -0.725)], 8.1, RED, ['wdw|wdw'], ('bar', 'clothes'), up=5, top='corbel', canvas=('navy', 'red'), board=INDIGO, trim=TRIMW),
    Shop('s1139', P(3747.3, -450.7, 61.32, 3757.5, -439.2, 61.35, 3762.5, -443.9, 61.94, 3752.1, -455.2, 61.52, 3744.2, -448.1, 61.18), [(-0.69, -0.725)], 4.9, CREAM, ['wdw'], ('plants',), canvas=('stripe_green',), board=GREEN, trim=GREEN),
    Shop('s603', P(3762.5, -443.9, 61.94, 3766.9, -447.9, 62.59, 3756.5, -459.2, 61.71, 3752.1, -455.2, 61.52), [(-0.69, -0.725)], 5.1, PLUM, ['wdw'], ('clothes',), top='step', board=MUSTARD, trim=MUSTARD),
    Shop('s1149', P(3756.5, -459.2, 61.71, 3761.5, -464.3, 61.96, 3771.4, -452.8, 62.83, 3766.9, -447.9, 62.59), [(-0.69, -0.725)], 4.8, SKY, ['wdw'], ('books',), canvas=('navy',), board=INDIGO, trim=TRIMW),
    Shop('s606', P(3761.5, -464.3, 61.96, 3766, -468.6, 62.17, 3771.2, -472, 62.38, 3777.3, -473.3, 62.58, 3777.2, -467.4, 62.49, 3776.9, -455.1, 62.82, 3771.4, -452.8, 62.83), [(-0.69, -0.725), (-0.55, -0.84), (-0.2, -0.98)], 5.5, DARK, ['ww', 'wdw', 'ww'], ('bar',), top='corbel', canvas=('red',), board=OXBLOOD, trim=WOOD),
    Shop('s539', P(3777.3, -473.3, 62.58, 3783.6, -473.4, 62.78, 3783.5, -467.2, 62.7, 3777.2, -467.4, 62.49), [(0, -1)], 4.7, OCHRE, ['wdw'], ('cafe',), canvas=('stripe_blue',), board=INDIGO, trim=TRIMW),
    Shop('mclendon', P(3787.5, -468.7, 62.87, 3802.4, -467.9, 63.42, 3802.3, -458.5, 63.22, 3786.6, -458.8, 62.83), [(0, -1)], 4.8, WHITE, ['wdw|dw'], ('plants', 'books'), top='step', canvas=('teal', 'gold'), board=SLATE, trim=SLATE),
    # north-west side: three small fronts, a lane, then the long row that turns away from Euclid along the plaza to Moreland
    Shop('n1122', P(3697.2, -431.7, 59.82, 3687.9, -441.5, 60.91, 3691.3, -444.8, 61.04, 3700.6, -435, 59.96), [(0.68, 0.73)], 4.6, GREY, ['dw'], ('clothes',), board=OXBLOOD, trim=BLACK),
    Shop('n1124', P(3706.6, -440.7, 60.21, 3700.6, -435, 59.96, 3694.1, -441.9, 60.69, 3700.1, -447.6, 60.9), [(0.68, 0.73)], 5.0, CORAL, ['wdw'], ('plants',), top='gable', canvas=('sand',), board=WOOD, trim=TRIMW),
    Shop('n1126', P(3711.3, -445.1, 60.39, 3706.6, -440.7, 60.21, 3700.1, -447.6, 60.9, 3704.8, -452, 61.07), [(0.68, 0.73)], 4.7, SAGE, ['wd'], ('cafe',), canvas=('green',), board=GREEN, trim=WOOD),
    Shop('n1140', P(3727.4, -459.85, 61.06, 3722.2, -455.15, 60.85, 3719.2, -454.95, 60.81, 3709.4, -466.1, 61.83, 3715.6, -472.2, 62.05), [(0.68, 0.73)], 5.2, OCHRE, ['wdw'], ('books',), top='step', canvas=('plum',), board=PLUMB, trim=BLACK),
    Shop('n1130', P(3744.1, -474.25, 61.74, 3727.4, -459.85, 61.06, 3715.6, -472.2, 62.05, 3731.8, -487.4, 62.69), [(0.68, 0.73)], 5.4, RED, ['wdw|wdw|wdw'], ('clothes', 'bar', 'books'), top='clay', canvas=('teal', '', 'red'), board=IRON, trim=TRIMW),
    Shop('n898', P(3747.6, -477.35, 62.05, 3744.1, -474.25, 61.74, 3731.8, -487.4, 62.69, 3724.2, -495.4, 63.31, 3728.2, -499, 63.47), [(0.68, 0.73)], 4.8, SKY, ['wd'], ('clothes',), board=INDIGO, trim=TRIMW),
    Shop('n1150', P(3751.2, -480.65, 62.03, 3747.6, -477.35, 62.05, 3728.2, -499, 63.47, 3731.3, -502.3, 63.62), [(0.68, 0.73)], 5.2, PLUM, ['dw'], ('books',), top='step', canvas=('gold',), board=MUSTARD, trim=MUSTARD),
    Shop('n899', P(3754.7, -483.85, 62.13, 3751.2, -480.65, 62.03, 3731.3, -502.3, 63.62, 3734.9, -505.6, 63.76), [(0.68, 0.73)], 4.7, LIME, ['wd'], ('plants',), canvas=('green',), board=GREEN, trim=TRIMW),
    Shop('n900', P(3761.9, -490.45, 62.36, 3754.7, -483.85, 62.13, 3734.9, -505.6, 63.76, 3731.5, -509.3, 64.05, 3737.8, -515, 64.29, 3738.2, -514.5, 64.25), [(0.68, 0.73)], 5.3, BUFF, ['wdw|dw'], ('cafe', 'clothes'), top='corbel', canvas=('stripe_red', 'black'), board=OXBLOOD, trim=WOOD),
    Shop('n886', P(3765.6, -494.25, 62.57, 3761.9, -490.45, 62.36, 3738.2, -514.5, 64.25, 3737.8, -515, 64.29, 3736.6, -516.1, 64.39, 3741.4, -520.2, 64.55), [(0.68, 0.73)], 4.8, TEAL, ['wd'], ('bar',), board=IRON, trim=WOOD, blade=True),
    Shop('n1152', P(3771.9, -499.55, 62.88, 3765.6, -494.25, 62.57, 3741.4, -520.2, 64.55, 3752.6, -531.4, 65, 3769.6, -513.5, 63.49, 3767, -511.1, 63.4, 3764.5, -508.2, 63.31), [(0.68, 0.73)], 5.4, CORAL, ['wdw'], ('cafe',), top='step', canvas=('sand',), board=WOOD, trim=TRIMW, folding=True),
    Shop('n893', P(3774.9, -502.25, 63, 3771.9, -499.55, 62.88, 3764.5, -508.2, 63.31, 3767, -511.1, 63.4), [(0.68, 0.73)], 4.7, NAVY, ['dw'], ('books',), board=MUSTARD, trim=MUSTARD),
    Shop('n890', P(3777.8, -504.85, 63.13, 3774.9, -502.25, 63, 3767, -511.1, 63.4, 3769.6, -513.5, 63.49), [(0.68, 0.73)], 4.9, CREAM, ['wd'], ('plants',), canvas=('stripe_green',), board=GREEN, trim=GREEN),
    Shop('n888', P(3777.2, -520.4, 63.75, 3760.3, -538.6, 65.3, 3752.6, -531.4, 65, 3769.6, -513.5, 63.49, 3777.8, -504.85, 63.13, 3781.9, -509.25, 63.3, 3774, -517.4, 63.64), [(0.68, 0.73)], 5.2, RED, ['wdw'], ('clothes',), top='corbel', canvas=('navy',), board=INDIGO, trim=TRIMW),
    Shop('n1156', P(3785, -512.05, 63.43, 3781.9, -509.25, 63.3, 3774, -517.4, 63.64, 3777.2, -520.4, 63.75), [(0.68, 0.73)], 4.7, OCHRE, ['wd'], ('cafe',), canvas=('rust',), board=OXBLOOD, trim=WOOD),
    Shop('n1160', P(3791.5, -518.05, 63.69, 3785, -512.05, 63.43, 3777.2, -520.4, 63.75, 3760.3, -538.6, 65.3, 3763.3, -541.3, 65.41, 3773.6, -530.2, 64.33, 3777.1, -533.5, 64.46), [(0.68, 0.73)], 5.6, BROWN, ['wdw|dw'], ('bar', 'books'), top='step', canvas=('green', ''), board=GREEN, trim=WOOD, folding=True),
    Shop('n887', P(3794.2, -520.55, 63.8, 3791.5, -518.05, 63.69, 3777.1, -533.5, 64.46, 3779.8, -536, 64.56), [(0.68, 0.73)], 4.6, SKY, ['wd'], ('clothes',), board=INDIGO, trim=TRIMW),
    Shop('n408', P(3797.1, -523.35, 63.91, 3794.2, -520.55, 63.8, 3779.8, -536, 64.56, 3782.8, -538.7, 64.66), [(0.68, 0.73)], 4.9, PLUM, ['dw'], ('bar',), canvas=('black',), board=IRON, trim=BLACK),
    Shop('n1166', P(3799.8, -525.95, 64.02, 3797.1, -523.35, 63.91, 3782.8, -538.7, 64.66, 3785.5, -541.3, 64.76), [(0.68, 0.73)], 4.7, LIME, ['wd'], ('plants',), board=GREEN, trim=TRIMW),
    Shop('n1168', P(3804.5, -530.45, 64.23, 3799.8, -525.95, 64.02, 3785.5, -541.3, 64.76, 3778.8, -547.9, 65.38, 3784.2, -552.9, 65.55, 3793.3, -544, 64.77), [(0.68, 0.73)], 5.3, CORAL, ['wdw'], ('books',), top='gable', canvas=('teal',), board=OXBLOOD, trim=TRIMW),
    Shop('n895', P(3807.9, -533.35, 64.35, 3804.5, -530.45, 64.23, 3793.3, -544, 64.77, 3796.3, -546.3, 64.83), [(0.68, 0.73)], 4.8, GREY, ['wd'], ('cafe',), canvas=('gold',), board=IRON, trim=BLACK),
    Shop('n892', P(3811.2, -536.85, 64.45, 3807.9, -533.35, 64.35, 3796.3, -546.3, 64.83, 3799.4, -548.6, 64.9), [(0.68, 0.73)], 5.0, TEAL, ['wd'], ('clothes',), canvas=('stripe_blue',), board=INDIGO, trim=TRIMW),
    Shop('n426', P(3811.5, -566.9, 65.21, 3813.6, -561, 64.86, 3799.4, -548.6, 64.9, 3795.5, -551.9, 65.15), [(0.94, 0.34)], 4.8, CREAM, ['wdw'], ('plants',), canvas=('stripe_green',), board=GREEN, trim=GREEN),
    Shop('n1174', P(3814.8, -541.95, 64.52, 3811.2, -536.85, 64.45, 3799.4, -548.6, 64.9, 3813.6, -561, 64.86, 3817.9, -553.8, 64.6), [(0.82, 0.57), (0.98, -0.17)], 8.3, RED, ['wdw', 'w|wdw|w'], ('bar', 'cafe'), up=(3, 6), top='corbel', canvas=('red',), board=OXBLOOD, trim=TRIMW),
]
MURAL = [paint(0.05, 0.30, 0.34), paint(0.78, 0.36, 0.05), paint(0.62, 0.09, 0.10), paint(0.80, 0.62, 0.12), paint(0.10, 0.12, 0.34), paint(0.36, 0.50, 0.14)]


def cinema(st, m, lod):
    """What makes the shop called theatre a picture house: a stucco pylon with neon down its edges, stepped shoulders,
    speed lines, a wedge of a marquee with lit letter boards and bulbs beneath, poster cases by the doors."""
    if lod == 'far':
        return
    s, fine = st.shops[0], lod == 'detail'
    a, b, L, n, _ = next(e for e in s.edges if e[4])
    f, y, c = Front(m, a, b), s.level, L / 2
    top = s.topy
    f.slab(c - 2.6, c + 2.6, y + 5.0, top + 0.55, -0.16, 0.3, CREAM_, 'flrtk')            # the shoulders, then the pylon
    f.slab(c - 1.05, c + 1.05, y + 4.8, top + 1.5, -0.55, 0.3, TRIMW, 'flrtk')
    if fine:
        for x in (c - 1.05, c + 1.05):
            f.slab(x - 0.05, x + 0.05, y + 4.85, top + 1.42, -0.63, -0.5, NEON_R, 'flr')
        for i, k in enumerate((0.55, 0.85, 1.15)):                # the speed lines either side
            for p, q in ((0.25, c - 2.7), (c + 2.7, L - 0.25)):
                f.slab(p, q, top - k, top - k + 0.1, -0.07, 0, (NEON_B, TRIMW, NEON_B)[i], 'ftb')
        for x in (c - 1.9, c + 1.9):
            f.slab(x - 0.07, x + 0.07, y + 5.1, top + 0.4, -0.26, -0.16, OXBLOOD, 'flrt')
    Q = f.P(c, -0.565, (y + 5.05 + top + 1.3) / 2)                # its name up the pylon, a letter a row in neon
    st.signs.append((Q[0], Q[1], Q[2], f.o[0], f.o[1], 1.5, top + 1.3 - y - 5.05, 'tall', 'moonvine'))
    lo, hi, out = y + 3.55, y + 4.85, 2.75                        # the marquee
    pts = [(c - 4.3, 0.0), (c - 2.3, -out), (c + 2.3, -out), (c + 4.3, 0.0)]
    P = lambda p, h: f.P(p[0], p[1], h)
    for p, q in zip(pts, pts[1:]):
        m.poly([P(p, lo), P(q, lo), P(q, hi), P(p, hi)], TRIMW)
        A, B = P(p, lo), P(q, lo)
        w = math.hypot(B[0] - A[0], B[2] - A[2])
        nx, nz = -(B[2] - A[2]) / w, (B[0] - A[0]) / w
        st.signs.append(((A[0] + B[0]) / 2 + nx * 0.03, (lo + hi) / 2, (A[2] + B[2]) / 2 + nz * 0.03, nx, nz, w - 0.3, 1.06, 'front', 'moonvine' if p[1] == q[1] else 'moonvine-bill'))
        if fine:                                                  # a line of neon over the boards, bulbs under them
            for h, mat in ((hi, NEON_R), (lo, NEON_Y)):
                m.beam((A[0] + nx * 0.04, h, A[2] + nz * 0.04), (B[0] + nx * 0.04, h, B[2] + nz * 0.04), 0.09, mat)
    m.poly([P(p, hi) for p in pts], IRON)
    f.poly([(p[0], p[1], lo) for p in pts[::-1]], BULB, 0.7)
    if fine:
        for x in (1.4, L - 1.4):                                  # poster cases
            f.slab(x - 0.42, x + 0.42, y + 0.85, y + 2.45, -0.08, 0, IRON, 'flrt')
            st.pic(f, x - 0.34, x + 0.34, y + 0.93, y + 2.37, -0.09, 'bills', GLASS, span=(0.012, 0.13) if x < 2 else (0.504, 0.622))


CREAM_ = paint(0.66, 0.57, 0.42)


def mural(st, m, key, d, lod):
    """A painted wall: hills, a sun and its rays in flat colours, over the side of a building that a gap leaves open."""
    s = next(q for q in st.shops if q.key == key)
    a, b, L, n, _ = max((e for e in s.edges if e[3][0] * d[0] + e[3][1] * d[1] > 0.9), key=lambda e: e[2])
    f, y, h = Front(m, a, b), min(st.gy(s, a), st.gy(s, b)) + 0.35, s.roof + 0.1
    L, H = L - 0.4, h - y
    if lod in ('far', 'mid'):
        return
    f.sheet([(0.4, y), (L, y), (L, h), (0.4, h)], -0.015, MURAL[4])
    c, r = L * 0.34, H * 0.62
    ray = lambda t, q: (c + q * math.cos(t), y + 0.3 + q * math.sin(t))
    for k in range(7):                                            # rays to the wall's edge
        t0, t1 = math.pi * (k + 0.22) / 7, math.pi * (k + 0.78) / 7
        reach = lambda t: min((h - y - 0.35) / max(1e-3, math.sin(t)), L * 0.3)
        f.sheet([ray(t0, r * 1.12), ray(t0, reach(t0)), ray(t1, reach(t1)), ray(t1, r * 1.12)], -0.025, MURAL[(1, 2, 3)[k % 3]])
    f.sheet([ray(math.pi * k / 14, r) for k in range(15)], -0.03, MURAL[3])
    for i, (amp, base, mat) in enumerate(((0.5, 0.42, 0), (0.42, 0.27, 5), (0.3, 0.13, 2))):
        N = 12
        ridge = [(0.4 + (L - 0.4) * k / N, y + H * base + amp * math.sin(k * 0.95 + i * 2.1)) for k in range(N + 1)]
        for p, q in zip(ridge, ridge[1:]):
            f.sheet([(p[0], y), (q[0], y), q, p], -0.04 - 0.012 * i, MURAL[mat])


def blossoms(st, m, key, d, lod):
    """The other painted wall: dogwood in flower, four notched petals to a blossom, over a flat dark ground."""
    if lod in ('far', 'mid'):
        return
    s = next(q for q in st.shops if q.key == key)
    a, b, L, n, _ = max((e for e in s.edges if e[3][0] * d[0] + e[3][1] * d[1] > 0.9), key=lambda e: e[2])
    f, y, h = Front(m, a, b), max(st.gy(s, a), st.gy(s, b)) + 0.3, s.roof - 0.1
    H, field, bough = h - y, MURAL[0], MURAL[5]
    f.sheet([(0.5, y), (L - 0.6, y), (L - 0.6, h), (0.5, h)], -0.015, field)
    count = max(3, int(L / 2.1))
    for i in range(count):
        cx, r = 0.5 + (L - 1.1) * (i + 0.5) / count, H * (0.19 + 0.05 * (i % 3))
        cy = y + H * (0.34 if i % 2 else 0.68)
        f.sheet([(cx - 0.05, y), (cx + 0.05, y), (cx + 0.05, cy), (cx - 0.05, cy)], -0.02, bough)
        for k in range(4):                                        # a petal: broad, its tip notched
            t = math.pi / 2 * k + 0.35 * i
            q = lambda u, v: (cx + r * (u * math.cos(t) - v * math.sin(t)), cy + r * (u * math.sin(t) + v * math.cos(t)))
            petal = [q(0.10, 0.0), q(0.62, -0.46), q(1.0, -0.24), q(0.86, 0.0), q(1.0, 0.24), q(0.62, 0.46)]
            f.sheet(petal[:4], -0.03, PETAL[(i + k) % 2])
            f.sheet([petal[0], *petal[3:]], -0.03, PETAL[(i + k) % 2])
        f.sheet([(cx + r * 0.2 * math.cos(math.pi * k / 3), cy + r * 0.2 * math.sin(math.pi * k / 3)) for k in range(6)], -0.04, MURAL[3])


PETAL = [paint(0.78, 0.70, 0.66), paint(0.74, 0.42, 0.44)]


def l5p_street(st, m, lod):
    """The cinema's front, two painted walls, and the plaza: planters with brick seats round them, tables, bulbs."""
    cinema(st, m, lod)
    mural(st, m, 's1123', (-0.74, 0.68), lod)
    mural(st, m, 's1111', (0.74, -0.68), lod)
    blossoms(st, m, 'mclendon', (1.0, 0.0), lod)
    if lod in ('mid', 'far'):
        return
    fine = lod == 'detail'
    for x, z, g, r in PLANTERS:
        (cx, cz), y = st.local(x, z), g - st.g
        ring = [(cx + r * math.cos(math.pi * (k + 0.5) / 4), cz + r * math.sin(math.pi * (k + 0.5) / 4)) for k in range(8)]
        ring = outward(ring)
        inner = [(cx + (p[0] - cx) * 0.78, cz + (p[1] - cz) * 0.78) for p in ring]
        m.wall(ring, y - 0.6, y + 0.5, ROSE)
        if fine:
            m.wall(inner[::-1], y + 0.3, y + 0.5, ROSE)
            for p, q, u, v in zip(ring, ring[1:] + ring[:1], inner, inner[1:] + inner[:1]):
                m.poly([(p[0], y + 0.5, p[1]), (u[0], y + 0.5, u[1]), (v[0], y + 0.5, v[1]), (q[0], y + 0.5, q[1])][::1], STONE) if up((p, u, v)) else \
                    m.poly([(q[0], y + 0.5, q[1]), (v[0], y + 0.5, v[1]), (u[0], y + 0.5, u[1]), (p[0], y + 0.5, p[1])], STONE)
            m.cap(inner, y + 0.36, HEDGE)
        else:
            m.cap(ring, y + 0.5, HEDGE)
    for x, z, g, c in L5P_TABLES:
        st.table(m, *st.local(x, z), g - st.g, c, fine)
    if not fine:
        return
    tops = [(*st.local(x, z), g - st.g) for x, z, g in L5P_POSTS]
    for x, z, y in tops:
        m.beam((x, y - 0.3, z), (x, y + 4.2, z), 0.11, IRON, ends=True)
    for p, q in ((0, 1), (1, 2), (2, 3), (3, 4), (1, 3), (0, 3)):
        (ax, az, ay), (bx, bz, by) = tops[p], tops[q]
        st.strings(m, (ax, ay + 4.1, az), (bx, by + 4.1, bz))


up = lambda t: (t[1][1] - t[0][1]) * (t[2][0] - t[0][0]) - (t[1][0] - t[0][0]) * (t[2][1] - t[0][1]) > 0
HEDGE = paint(0.045, 0.10, 0.03)
PLANTERS = [(*p, r) for p, r in zip(P(3790.4, -501.6, 63.19, 3800.6, -500.6, 63.42, 3803.6, -511.4, 63.83, 3808.6, -523.6, 64.23), (2.1, 2.4, 2.2, 1.7))]
L5P_TABLES = [(*p, c) for p, c in zip(P(3772.6, -494.2, 62.62, 3775.6, -496.8, 62.76, 3787.6, -508.6, 63.35, 3791.8, -512.2, 63.52, 3796.4, -508.6, 63.51), ('gold', 'rust', 'teal', 'plum', 'gold'))]
L5P_POSTS = P(3778.4, -498, 62.85, 3787.2, -497.4, 62.99, 3806.4, -497.6, 63.69, 3798.6, -516.6, 63.75, 3810, -528.6, 64.31)


# ---------------------------------------------------------------- Inman Park
# Where Edgewood Avenue meets Elizabeth Street: the old corner shops with their patio, the brick shops further along
# Edgewood, and across the street the car barn of the electric streetcar line of 1889, brick below and shingled above.
INMAN = [
    Shop('e990', P(3261.4, 392.9, 66.68, 3269.5, 408.8, 66.5, 3264, 411.6, 66.3, 3260.5, 404.7, 66.4, 3231.4, 419.65, 64.54, 3221.9, 400.95, 64.26, 3233, 395.2, 65.41, 3236.3, 401.6, 65.47, 3247, 396.1, 66.06, 3239.6, 381.4, 65.88, 3252.3, 374.9, 66.44),
         [(-0.89, 0.45), (0.456, 0.89)], 5.6, RED, ['wdw|wdw', 'wd|wdw'], ('cafe', 'books'), top='corbel', canvas=('green', 'stripe_green'), board=GREEN, trim=GREEN, names=6),
    Shop('e992', P(3241.1, 417.5, 65.31, 3254.8, 408.9, 66.11, 3260.5, 418, 65.93, 3246.7, 426.6, 65.32), [(0.53, 0.85), (-0.85, 0.52)], 4.7, CREAM, ['wdww', 'www'], ('folding',), top='step', board=OXBLOOD, trim=OXBLOOD, folding=True),
    Shop('h112', P(3220.7, 391.2, 64.19, 3217, 392.9, 64.1, 3211.1, 379.5, 63.8, 3216.6, 377.2, 64.16, 3222.4, 390.5, 64.43), [(-0.92, 0.4)], 4.6, SAGE, ['wdw'], ('plants',), canvas=('sand',), board=WOOD, trim=TRIMW),
    Shop('e1004', P(3269, 389.8, 66.9, 3277.8, 384.2, 67.04, 3290.4, 404.5, 66.54, 3281.6, 410, 66.43), [(0.53, 0.85)], 5.4, BUFF, ['wdw'], ('clothes',), top='step', canvas=('navy',), board=INDIGO, trim=TRIMW),
    Shop('e1014', P(3317.6, 388.5, 66.4, 3300.6, 399.4, 66.53, 3279.8, 364.7, 66.7, 3298.4, 353.4, 65.85, 3318.7, 387.6, 66.39), [(0.53, 0.85)], 8.4, RED, ['wdw|wdw|wd'], ('bar', 'books', 'clothes'), up=7, top='corbel',
         canvas=('', 'red', 'black'), board=IRON, trim=BLACK, blade=True),
    Shop('e1020', P(3319.7, 372.8, 66.2, 3314.9, 375.3, 66.34, 3310.1, 366, 66.15, 3320.5, 360.7, 65.79, 3325.3, 369.9, 66.07), [(0.46, 0.89)], 4.6, WHITE, ['wd'], ('plants',), canvas=('teal',), board=SLATE, trim=SLATE),
    Shop('e1028', P(3332.1, 363.3, 65.93, 3318.9, 355.9, 65.64, 3316.6, 352.5, 65.53, 3321, 347, 65.35, 3340, 352, 65.88), [(0.82, 0.57)], 5.0, BROWN, ['wdw|w'], ('cafe',), top='clay', canvas=('rust', ''), board=GREEN, trim=WOOD),
    Shop('e973', P(3207.6, 490.2, 64.38, 3201.5, 475.8, 63.64, 3218.4, 469.3, 64.29, 3223.9, 483.9, 65.1), [(-0.36, -0.93)], 5.2, ROSE, ['wdw|wdw'], ('books', 'cafe'), top='gable', canvas=('gold', 'green'), board=OXBLOOD, trim=TRIMW),
    Shop('e976', P(3187.6, 429.5, 62.66, 3184.7, 419.3, 62.42, 3192.3, 417.8, 62.97, 3193.1, 413.4, 63.03, 3190.6, 409.6, 62.87, 3201.5, 405.9, 64.16, 3213.3, 423.3, 64.47, 3206.3, 424.7, 64.04, 3207.3, 427.1, 64.02, 3202.8, 428.4, 63.58, 3201.7, 425, 63.52),
         [(0.83, -0.56)], 5.1, DARK, ['wdw|wd'], ('bar', 'plants'), top='step', canvas=('black', 'stripe_red'), board=OXBLOOD, trim=WOOD),
]
BARN = P(3189.7, 470.6, 62.78, 3157.7, 478.9, 61.22, 3161.1, 491.8, 61.59, 3193.1, 483.4, 63.37)          # moved 2.8 m back from the wider street


def facing(m, pts, mat, want):
    """A flat face turned so that it looks towards want (x, y, z)."""
    (ax, ay, az), (bx, by, bz), (cx, cy, cz) = pts[:3]
    u, v = (bx - ax, by - ay, bz - az), (cx - ax, cy - ay, cz - az)
    n = (u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0])
    m.poly(pts if sum(p * q for p, q in zip(n, want)) > 0 else pts[::-1], mat)


def car_barn(st, m, lod):
    """The streetcar barn: a long brick floor with three arched car doors, a shingled roof along the street, a broad
    shingled gable over the doors with a round-headed window, and a square turret at its western corner."""
    fine, far, mid = lod == 'detail', lod == 'far', lod == 'mid'
    (e, w, sw, se), g = [st.local(x, z) for x, z, _ in BARN], [p[2] - st.g for p in BARN]
    f = Front(m, e, w)
    L, D, y, foot = f.L, math.dist(w, sw), sum(g[:2]) / 2 + 0.35, min(g) - 0.9
    eave, ridge, c, hw = y + 4.7, y + 10.2, L * 0.46, 7.4
    q, back = (lambda s_, d, h: f.P(s_, d, h)), (-f.o[0], -f.o[1])
    for a, b in ((w, sw), (sw, se), (se, e)):
        m.wall([a, b], foot, eave, RED, closed=False)
    doors = [c - 4.4, c, c + 4.4]
    side = [c - 14.0, c - 10.8, c + 9.6, c + 12.4]
    side = [x for x in side if 1.4 < x < L - 4.8]
    if far or mid:
        f.wall(foot, eave, RED)
        if mid:
            for x in doors:
                st.pic(f, x - 1.7, x + 1.7, y, y + 3.7, -0.03, 'bay', BARN_DOOR)
    else:
        arches = []
        for x in doors:
            curve = [(x - 1.7 * math.cos(math.pi * k / 8), y + 2.75 + 1.25 * math.sin(math.pi * k / 8)) for k in range(9)]
            arches.append(([(x - 1.7, y), (x + 1.7, y)], curve))
        wins = [opening(x - 0.65, x + 0.65, y + 0.9, y + 3.2) for x in side]
        f.wall(foot, eave, RED, arches + wins)
        d = 0.42 if fine else 0.03
        for x, h in zip(doors, arches):
            st.pic(f, x - 1.7, x + 1.7, y, y + 2.75, d, 'folding' if x == c else 'bay', WARM if x == c else BARN_DOOR)
            f.sheet([(x - 1.7, y + 2.75), (x + 1.7, y + 2.75)] + h[1][1:-1][::-1], d, GREEN)
            if fine:
                f.reveal(h, -0.05, d, RED)
                f.frame(h, 0.3, 0.05, BUFF)
                f.slab(x - 1.7, x + 1.7, y + 2.68, y + 2.82, d - 0.08, d, TRIMW, 'ftb')
        for x, h in zip(side, wins):
            st.pic(f, x - 0.65, x + 0.65, y + 0.9, y + 3.2, 0.16 if fine else 0.03, 'sash', WARM)
            if fine:
                f.reveal(h, 0, 0.16, RED, sill=False)
                f.slab(x - 0.8, x + 0.8, y + 0.76, y + 0.9, -0.08, 0.16, STONE, 'ftb')
                f.slab(x - 0.8, x + 0.8, y + 3.2, y + 3.42, -0.03, 0, STONE, 'fb')
        for p, r in ((0, c - 6.4), (c + 6.4, L)):                 # a stone course at the floor, either side of the doors
            f.slab(p, r, y - 0.35, y + 0.3, -0.07, 0, STONE, 'ftlr' if fine else 'ft')
    # the roof along the street, its shingled ends, the broad gable, all to one ridge
    o = 0.6
    low = eave - o * (ridge - eave) / (D / 2)
    facing(m, [q(-o, -o, low), q(L + o, -o, low), q(L + o, D / 2, ridge), q(-o, D / 2, ridge)], SHINGLE, (f.o[0], 1, f.o[1]))
    facing(m, [q(-o, D + o, low), q(L + o, D + o, low), q(L + o, D / 2, ridge), q(-o, D / 2, ridge)], SHINGLE, (back[0], 1, back[1]))
    for x, k in ((0, -1), (L, 1)):
        facing(m, [q(x, 0, eave), q(x, D, eave), q(x, D / 2, ridge)], SHAKE, (f.e[0] * k, 0, f.e[1] * k))
    f.sheet([(c - hw, eave - 0.2), (c + hw, eave - 0.2), (c + hw, eave), (c, ridge - 0.06), (c - hw, eave)], -0.35, SHAKE)
    for k in (-1, 1):
        facing(m, [q(c + k * (hw + 0.5), -1.0, eave - 0.37), q(c, -1.0, ridge), q(c, D / 2, ridge), q(c + k * (hw + 0.5), -0.37, eave - 0.37)], SHINGLE, (f.e[0] * k, 1, f.e[1] * k))
        if not far:
            m.beam(q(c + k * (hw + 0.5), -1.0, eave - 0.47), q(c, -1.0, ridge - 0.1), 0.1, TRIMW, d=0.3)
    if not far:
        f.poly([(c + hw, -0.35, eave - 0.2), (c - hw, -0.35, eave - 0.2), (c - hw, 0, eave - 0.2), (c + hw, 0, eave - 0.2)], WOOD, 0.5)
        r, yy = 1.5, eave + 1.5                                   # the round-headed window in three lights
        st.pic(f, c - r, c + r, yy - 0.6, yy + 0.7, -0.38, 'folding', WARM)
        f.sheet([(c + r * math.cos(math.pi * k / 10), yy + 0.7 + r * 0.8 * math.sin(math.pi * k / 10)) for k in range(11)], -0.38, WARM_PANE)
        st.signs.append((*f.P(c, -0.45, eave + 0.32), f.o[0], f.o[1], 6.4, 0.72, 'front', 'collard-co'))
        if fine:
            for x in (c - r - 0.1, c + r + 0.1, c - r / 3, c + r / 3):
                f.slab(x - 0.06, x + 0.06, yy - 0.7, yy + (0.7 if abs(x - c) > r else 1.75), -0.46, -0.38, TRIMW, 'flr')
            f.slab(c - r - 0.25, c + r + 0.25, yy - 0.75, yy - 0.6, -0.52, -0.35, TRIMW, 'ftblr')
            for k in range(10):                                   # the hood over the arch
                t0, t1 = math.pi * k / 10, math.pi * (k + 1) / 10
                p, t = (c + r * 1.06 * math.cos(t0), yy + 0.7 + r * 0.87 * math.sin(t0)), (c + r * 1.06 * math.cos(t1), yy + 0.7 + r * 0.87 * math.sin(t1))
                m.beam(q(p[0], -0.42, p[1]), q(t[0], -0.42, t[1]), 0.12, TRIMW)
            f.slab(c - hw - 0.1, c + hw + 0.1, eave - 0.42, eave - 0.16, -0.42, 0, TRIMW, 'ftb')
            f.slab(c - 3.3, c + 3.3, eave - 0.08, eave + 0.72, -0.43, -0.35, GREEN, 'flrtb')
    # the turret
    a, b, t0, t1 = L - 4.4, L + 0.25, -0.5, 4.1
    ring, top, tip = [q(a, t0, 0), q(b, t0, 0), q(b, t1, 0), q(a, t1, 0)], y + 7.6, y + 12.4
    ring = outward([(p[0], p[2]) for p in ring])
    m.wall(ring, foot, y + 4.3, RED)
    m.wall(ring, y + 4.3, top, SHAKE)
    cx, cz = sum(p[0] for p in ring) / 4, sum(p[1] for p in ring) / 4
    wide = [(cx + (p[0] - cx) * 1.2, cz + (p[1] - cz) * 1.2) for p in ring]
    for p, r in zip(wide, wide[1:] + wide[:1]):
        facing(m, [(p[0], top - 0.12, p[1]), (r[0], top - 0.12, r[1]), (cx, tip, cz)], SHINGLE, ((p[0] + r[0]) / 2 - cx, 1, (p[1] + r[1]) / 2 - cz))
    if far:
        return
    facing(m, [(p[0], top - 0.12, p[1]) for p in wide], WOOD, (0, -1, 0))
    for p, r in zip(ring, ring[1:] + ring[:1]):
        k = Front(m, p, r)
        if k.o[0] * f.o[0] + k.o[1] * f.o[1] < -0.5:
            continue
        for x in (k.L * 0.3, k.L * 0.7):
            st.pic(k, x - 0.5, x + 0.5, y + 5.1, y + 6.8, -0.04, 'sash', WARM)
        if k.o[0] * f.o[0] + k.o[1] * f.o[1] > 0.5:
            st.pic(k, k.L / 2 - 0.65, k.L / 2 + 0.65, y - 0.1, y + 2.5, -0.04, 'door', tone(DOOR_GREEN, 'shops'))
        if fine:
            k.slab(-0.06, k.L + 0.06, y + 4.2, y + 4.42, -0.1, 0, TRIMW, 'ftb')
            k.slab(-0.06, k.L + 0.06, top - 0.35, top - 0.12, -0.08, 0, TRIMW, 'fb')
            for x in (k.L * 0.3, k.L * 0.7):
                k.slab(x - 0.62, x + 0.62, y + 4.98, y + 5.1, -0.1, 0, TRIMW, 'ftb')


SHAKE, WARM_PANE, DOOR_GREEN = paint(0.30, 0.12, 0.075), tone((1.0, 0.80, 0.50), cell=(1, 1)), (0.10, 0.27, 0.19)
BARN_DOOR = tone((0.10, 0.27, 0.19), 'shops')


def inman_street(st, m, lod):
    """The car barn, and the corner's patio: a deck before the low building, a railing, umbrellas and bulbs."""
    car_barn(st, m, lod)
    blossoms(st, m, 'e973', (-0.92, 0.39), lod)
    if lod in ('mid', 'far'):
        return
    fine = lod == 'detail'
    deck = [st.local(x, z) for x, z, _ in PATIO]
    y = max(p[2] for p in PATIO) - st.g + 0.12
    st.flat(m, deck, y, PAVE, min(p[2] for p in PATIO) - st.g - 0.4)
    st.rail(m, [(*p, y) for p in deck[1:]] , 1.0, fine, BLACK)
    for x, z, c in ((3249.4, 427.6, 'green'), (3254.2, 424.8, 'sand'), (3259.4, 421.6, 'green')):
        st.table(m, *st.local(x, z), y, c, fine)
    if not fine:
        return
    at = lambda x, z, h: (x - st.o[0], y + h, z - st.o[1])
    posts = [(3247.9, 430.0), (3256.0, 425.2), (3263.5, 420.6)]
    for x, z in posts:
        m.beam(at(x, z, -0.2), at(x, z, 3.3), 0.09, WOOD, ends=True)
    for (ax, az), (bx, bz) in (*zip(posts, posts[1:]), (posts[0], (3246.9, 426.7)), (posts[1], (3253.6, 422.3)), (posts[2], (3260.4, 418.1))):
        st.strings(m, at(ax, az, 3.2), at(bx, bz, 3.2))


PATIO = P(3246.7, 426.7, 65.32, 3248.1, 429.9, 65.31, 3264.2, 420.7, 65.9, 3260.6, 418.1, 65.93)


DOORS = {WOOD: (0.42, 0.24, 0.13), OXBLOOD: (0.42, 0.06, 0.05), GREEN: (0.10, 0.27, 0.19), BLACK: (0.12, 0.12, 0.13), IRON: (0.16, 0.165, 0.18),
         TRIMW: (0.95, 0.92, 0.86), SLATE: (0.27, 0.31, 0.34), INDIGO: (0.12, 0.2, 0.42)}


def finish(shops, names):
    """Every shop's door in its joinery's colour and its corbel table in its brick's, on the pictures; its names, a name a
    unit in the table's order, and the rooms that go with them."""
    names = names.split()
    for s in shops:
        s.doorpic, s.wallpic = tone(DOORS.get(s.door or s.trim, DOORS[WOOD]), 'shops'), tone(MATS[s.wall]['color'], 'shops')
        if s.board is None:
            continue
        n = s.names or max(len(u.split('|')) for u in s.units)
        s.who, names = tuple(names[:n]), names[n:]
        s.win = tuple(ROOM[w] for w in s.who)
    assert not names, f'names left over: {names}'
    return shops


VAHI_NAMES = """petal-twine thimbleberry porchlight glazeworks night-heron twice-told folio-fern flour-finch sharp-lines barrel-bottle fernwhistle calico-jay copperpot
    dogear-alley sweetgum velvet-comb paper-moth pecan-pine basilio idle-oar collard-co brass-possum glow-nails crumbwell hopvine last-groove
    smoky-hollow ironmonger daybreak skillet-house spoke-spur muscadine oakroast lucero sagebrook hickory-pit scoop-street slow-kettle hem-hollow"""
L5P_NAMES = """twice-told copperpot night-heron fernwhistle paper-moth last-groove oakroast idle-oar petal-twine calico-jay dogear-alley velvet-comb flour-finch folio-fern
    barrel-bottle thimbleberry sweetgum hem-hollow spoke-spur brass-possum sidewalk-slice crumbwell glow-nails
    ironmonger pecan-pine porchlight scoop-street collard-co sharp-lines skillet-house dimewise glazeworks fernwhistle daybreak gearhaus hopvine lucero pressline slow-kettle sagebrook
    glow-nails hickory-pit barrel-bottle treadwell featherstone petal-twine dogear-alley basilio paper-moth muscadine night-heron copperpot"""
INMAN_NAMES = """porchlight folio-fern daybreak sweetgum paper-moth flour-finch basilio fernwhistle hem-hollow hopvine last-groove twice-told crumbwell copperpot petal-twine ironmonger scoop-street brass-possum muscadine"""

# the open side walls with something painted on them: (shop, the way it faces, a brand's old sign or None: mural() paints it)
VAHI_WALLS = [('w1056', (0.01, -1.0), 'fizzwell'), ('e1033', (0.18, 0.98), None), ('v988', (-1.0, 0.07), 'muscadine')]
L5P_WALLS = [('s1123', (-0.74, 0.68), None), ('s1111', (0.74, -0.68), None), ('n1122', (-0.73, 0.69), 'fizzwell'), ('n1168', (0.7, -0.71), 'longleaf'), ('mclendon', (1.0, 0.0), None)]
INMAN_WALLS = [('e1014', (-0.86, 0.51), 'fizzwell'), ('e973', (-0.92, 0.39), None)]

STREETS = {'virginia-highland': Street('virginia-highland', (3338.0, -2472.0), 48.83, finish(VAHI, VAHI_NAMES), vahi_street, more=[(FIRE, 6.4)], painted=VAHI_WALLS),
           'little-five-points': Street('little-five-points', (3790.0, -484.0), 57.24, finish(L5P, L5P_NAMES), l5p_street, stand=(3634.0, -366.0), painted=L5P_WALLS, bills=True),
           'inman-park': Street('inman-park', (3262.0, 435.2), 65.7, finish(INMAN, INMAN_NAMES), inman_street, more=[(BARN, 5.0)], painted=INMAN_WALLS)}
# the sites, in the bake frame: every generic record inside is left out for the street (streets of the game's map run
# through them; samples/atlanta-drive/metro/districts.js keeps its lots, trees and shop kit off them too)
RINGS = {
    'virginia-highland': [[3286, -2553], [3337, -2553], [3338, -2568.5], [3376, -2568.5], [3376, -2550], [3341, -2548], [3342, -2515], [3362, -2524], [3399, -2519], [3400, -2499.5], [3380, -2498.5],
                          [3381, -2479], [3368, -2471.5], [3354, -2469.5], [3341, -2446], [3352, -2430], [3362, -2417], [3384, -2420], [3429, -2413], [3428, -2394.5], [3412, -2396], [3403, -2380],
                          [3402, -2364], [3380, -2360.5], [3361, -2345.5], [3333, -2342.5], [3284, -2384], [3300, -2410], [3308, -2420], [3288, -2427], [3287, -2453], [3300, -2480], [3289, -2519],
                          [3288, -2532], [3297, -2537]],
    'little-five-points': [[3636, -349], [3669, -303], [3688, -316], [3691, -326], [3699, -343], [3706, -354], [3719, -369], [3736, -384], [3753, -400], [3757, -421], [3766, -440], [3777.5, -454.5], [3785.5, -457.8], [3803.3, -457.6], [3803.5, -469], [3785, -474.5], [3792, -480], [3812, -494], [3814, -535], [3820, -553], [3815, -567], [3810, -568], [3794, -552.5], [3785, -555], [3777, -549], [3763, -543], [3735, -518], [3722, -497], [3707, -467], [3718, -454], [3704, -454], [3689, -443], [3697, -430], [3650, -380]],
    'inman-park': [[3209, 379], [3217, 376], [3224, 389], [3237, 380], [3253, 373], [3265, 391], [3278, 383], [3278.5, 364.5], [3298.5, 352], [3315, 353], [3320.5, 345.5], [3342, 351], [3333, 366], [3327, 371], [3319.5, 377], [3320, 389], [3291, 407], [3281, 412], [3264.5, 421], [3248, 431], [3230.8, 421.5], [3219.6, 400], [3214.5, 394.5], [3203.5, 404.6], [3214.5, 423.5], [3225, 440], [3222, 462], [3225, 485], [3207, 492], [3199.5, 482], [3194, 484], [3160.5, 493], [3156.5, 478], [3190, 469], [3200, 468], [3205, 440], [3203, 430], [3187, 431], [3183.5, 418.5], [3191.5, 416.5], [3189, 409]],
}


def neighbours(st):
    """The shops next door to each other (their boards within 10 m on one side of the street) that sell the same."""
    boards = [q for q in st.signs if q[7] == 'front' and q[8] in ROOM]
    return [(a[8], b[8]) for i, a in enumerate(boards) for b in boards[i + 1:]
            if a[8] != b[8] and math.dist((a[0], a[2]), (b[0], b[2])) < 10 and a[3] * b[3] + a[4] * b[4] > 0.8 and ROOM[a[8]] == ROOM[b[8]]]


def _record(name, lazy):
    """The landmark's record: its highest point as built, a solid for every building."""
    st = STREETS[name]

    def signs():
        st.build('near')
        alike = neighbours(st)
        assert not alike, f'neighbours with one window: {alike}'
        return st.signs
    return dict(replaces=[], height=round(st.build('far').bounds()[1][1], 3), kind='street', build=st.build, skirt=st.skirt, apart=True, detail=15000, lazy=lazy, entrance=list(st.stand), signs=signs,
                site=dict(ring=RINGS[name], solid=[dict(p=[[x, z] for x, z, _ in s.ring], h=round(s.topy, 2)) for s in st.shops] + [dict(p=[[x, z] for x, z, _ in p], h=h) for p, h in st.more]),
                origin_is='a point on the middle of the street; its zero is the ground at `entrance`')


ORIGINS = {n: s.o for n, s in STREETS.items()}
LANDMARKS = {'virginia-highland': _record('virginia-highland', 420), 'little-five-points': _record('little-five-points', 420),
             'inman-park': _record('inman-park', 420)}
PICTURES = {'virginia-highland': (0.6, 0.75), 'little-five-points': (-0.6, -0.75), 'inman-park': (0.5, 0.85)}
