"""Geometry for the landmarks, written in the GAME frame (metres; x east, y up, z south: the bake frame of
city.json, so a footprint point (x, z) is used as it is) and turned into Blender's frame (x, -z, y) only when a model
becomes an object. No Blender calls except in Mesh.to_object.

Mesh collects faces with a material, UVs and a vertex colour:
  .wall(ring, y0, y1, mat)      the sides of an extruded outline (ring of (x, z)); u runs along the outline
  .cap(ring, y, mat)            a flat polygon (any simple outline; Blender triangulates it), facing up or down
  .prism(ring, y0, y1, mat)     wall + top cap
  .box(cx, cz, hx, hz, y0, y1)  an axis-aligned block, as a prism
  .lathe(profile, c, segs)      a turned shape about a vertical axis through c = (x, z)
  .beam(a, b, w)                a square member from point a to point b (steel, columns)
  .tri / .quad                  single faces
  .pier_wall(ring, y0, y1, mat, pitch, depth)   walls in bays with a pier on every bay line, real or painted
  .ledge(ring, y0, y1, out, mat)                a projecting course (cornice, belt) round an outline
  .column(c, r, y0, y1, segs, mat)              a classical column: base, tapered shaft, capital, abacus
  .gable(a, b, y, rise, depth, mat)             a pediment: tympanum, raking cornice, a roof behind it
  .arcade(ring, y0, y1, y2, stone, glass, ...)  the foot of a building: piers in front of glass under a lintel
  .punch(a, b, y0, y1, mat, holes, depth, glass)  a wall with rectangular openings set back
  .arch(a, b, y0, y1, mat, half, spring, ...)   a wall with one round-headed opening

UVs are metres divided by the material's tile size (materials.MATS): every repeating texture is a small tile that
wraps (the sampler repeats in u and v), and one tile stands for a whole number of bays and floors, so windows line
up with the floors on every face. Walls: u = distance along the outline, v = height; caps: plan x, z.

Vertex colours are the baked shade (glTF COLOR_0, multiplied into the base colour by the engine): 1 in the open,
darker in a recess, under a cornice, between columns. Half of every building stands in flat shade at Atlanta's hour,
where a normal map does nothing; this is what still shows depth there. `mesh.shade` multiplies the colour of the
faces added while it is set (`with mesh.shaded(0.7): ...`); `mesh.grade = (y0, k0, y1, k1)` adds a ramp by height.
"""
import math
from contextlib import contextmanager

from materials import MATS, PIER, TILES, tile_of, tint

SKIRT = -2.0        # walls that start at the ground run on this far below it, over uneven ground
RECESS = 0.72       # shade of a wall set back between piers
SOFFIT = 0.5        # shade of a face that looks down


def tile(mat):
    m = MATS[mat]
    return m.get('tu', 4.0), m.get('tv', 4.0)


def cells(mat):
    """Bays across and floors up that one tile of the material stands for."""
    return TILES[MATS[mat]['tile']]['cells'] if 'tile' in MATS[mat] else (1, 1)


def area(ring):
    return sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(ring, ring[1:] + ring[:1])) / 2


def outward(ring):
    """The ring ordered so wall faces built along it point outwards (clockwise in x, z drawn x right, z up)."""
    ring = [tuple(p) for p in ring]
    if len(ring) > 2 and ring[0] == ring[-1]:
        ring = ring[:-1]
    return ring[::-1] if area(ring) > 0 else ring


def circle(c, r, n, a0=0.0):
    return [(c[0] + r * math.cos(a0 + 2 * math.pi * k / n), c[1] + r * math.sin(a0 + 2 * math.pi * k / n))
            for k in range(n)]


def rect(cx, cz, hx, hz):
    return [(cx - hx, cz - hz), (cx + hx, cz - hz), (cx + hx, cz + hz), (cx - hx, cz + hz)]


def scale(ring, k, c=(0.0, 0.0)):
    return [(c[0] + (x - c[0]) * k, c[1] + (z - c[1]) * k) for x, z in ring]


def offset(ring, d):
    """Mitred offset of an outward-ordered ring by d metres (d > 0 outwards); mitres clamped at 2 d."""
    n, out = len(ring), []
    for i in range(n):
        p0, p1, p2 = ring[i - 1], ring[i], ring[(i + 1) % n]
        ns = []
        for a, b in ((p0, p1), (p1, p2)):
            dx, dz = b[0] - a[0], b[1] - a[1]
            L = math.hypot(dx, dz) or 1.0
            ns.append((-dz / L, dx / L))
        mx, mz = ns[0][0] + ns[1][0], ns[0][1] + ns[1][1]
        k = 1 + ns[0][0] * ns[1][0] + ns[0][1] * ns[1][1]
        f = d / k if k > 0.25 else d / 0.25
        out.append((p1[0] + mx * f, p1[1] + mz * f))
    return out


def simplify(ring, tol):
    """Douglas-Peucker on a closed ring (the far levels)."""
    def dp(pts):
        if len(pts) < 3:
            return pts
        a, b = pts[0], pts[-1]
        dx, dz = b[0] - a[0], b[1] - a[1]
        L = math.hypot(dx, dz) or 1e-9
        dist = [abs((p[0] - a[0]) * dz - (p[1] - a[1]) * dx) / L for p in pts[1:-1]]
        i = max(range(len(dist)), key=dist.__getitem__)
        if dist[i] < tol:
            return [a, b]
        return dp(pts[:i + 2])[:-1] + dp(pts[i + 1:])
    far = max(range(len(ring)), key=lambda i: math.dist(ring[0], ring[i]))
    out = dp(ring[:far + 1])[:-1] + dp(ring[far:] + ring[:1])[:-1]
    return out if len(out) >= 3 else ring


def hull(pts):
    pts = sorted(set(map(tuple, pts)))

    def half(ps):
        h = []
        for p in ps:
            while len(h) > 1 and (h[-1][0] - h[-2][0]) * (p[1] - h[-2][1]) - (h[-1][1] - h[-2][1]) * (p[0] - h[-2][0]) <= 0:
                h.pop()
            h.append(p)
        return h[:-1]
    return half(pts) + half(pts[::-1])


def min_rect(pts):
    """The smallest rectangle round the points: (angle of its u axis, u axis, w axis, (u0, u1), (w0, w1))."""
    best = None
    h = hull(pts)
    for a, b in zip(h, h[1:] + h[:1]):
        ang = math.atan2(b[1] - a[1], b[0] - a[0])
        u, w = (math.cos(ang), math.sin(ang)), (-math.sin(ang), math.cos(ang))
        us = [p[0] * u[0] + p[1] * u[1] for p in pts]
        ws = [p[0] * w[0] + p[1] * w[1] for p in pts]
        A = (max(us) - min(us)) * (max(ws) - min(ws))
        if not best or A < best[0]:
            best = (A, ang, u, w, (min(us), max(us)), (min(ws), max(ws)))
    return best[1:]


def ring_at(ring, t):
    """The point at angle 2 pi t (from +x towards +z) on a star-shaped ring round the origin."""
    a = 2 * math.pi * t
    d = (math.cos(a), math.sin(a))
    best = None
    for p, q in zip(ring, ring[1:] + ring[:1]):
        ex, ez = q[0] - p[0], q[1] - p[1]
        den = d[0] * ez - d[1] * ex
        if abs(den) < 1e-12:
            continue
        s = (p[0] * ez - p[1] * ex) / den
        u = (p[0] * d[1] - p[1] * d[0]) / den
        if s > 0 and -1e-9 <= u <= 1 + 1e-9 and (best is None or s < best):
            best = s
    return (d[0] * best, d[1] * best)


class Mesh:
    def __init__(self):
        self.verts, self.faces = [], []          # faces: (vertex indices, material, uvs, smooth, shades)
        self.shade, self.grade = 1.0, None

    @property
    def triangles(self):
        return sum(len(f[0]) - 2 for f in self.faces)

    @contextmanager
    def shaded(self, k):
        old, self.shade = self.shade, self.shade * k
        try:
            yield self
        finally:
            self.shade = old

    def _lit(self, p):
        k = self.shade
        if self.grade:
            y0, k0, y1, k1 = self.grade
            k *= k0 + (k1 - k0) * min(1.0, max(0.0, (p[1] - y0) / (y1 - y0)))
        return k

    def _v(self, p):
        self.verts.append(tuple(p))
        return len(self.verts) - 1

    def face(self, pts, mat, uvs, smooth=False):
        self.faces.append(([self._v(p) for p in pts], mat, list(uvs), smooth, [self._lit(p) for p in pts]))

    def tri(self, a, b, c, mat, uvs=None):
        self.face((a, b, c), mat, uvs or self.planar((a, b, c), mat))

    def quad(self, a, b, c, d, mat, uvs=None):
        self.face((a, b, c, d), mat, uvs or self.planar((a, b, c, d), mat))

    def poly(self, pts, mat):
        """A flat face of any outline, uvs projected on its own plane."""
        self.face(pts, mat, self.planar(pts, mat))

    def planar(self, pts, mat):
        """UVs for a flat face: projected on its own plane (u horizontal where it can be, v up the slope)."""
        tu, tv = tile(mat)
        n = [0.0, 0.0, 0.0]
        for a, b in zip(pts, list(pts[1:]) + [pts[0]]):          # Newell: any outline, any first corner
            n[0] += (a[1] - b[1]) * (a[2] + b[2])
            n[1] += (a[2] - b[2]) * (a[0] + b[0])
            n[2] += (a[0] - b[0]) * (a[1] + b[1])
        L = math.sqrt(sum(x * x for x in n)) or 1.0
        n = [x / L for x in n]
        if abs(n[1]) > 0.97:                       # flat: plan coordinates
            return [(p[0] / tu, p[2] / tv) for p in pts]
        h = (n[2], 0.0, -n[0])                     # horizontal, in the face
        hl = math.hypot(h[0], h[2]) or 1.0
        h = (h[0] / hl, 0.0, h[2] / hl)
        up = (n[1] * h[2] - n[2] * h[1], n[2] * h[0] - n[0] * h[2], n[0] * h[1] - n[1] * h[0])
        if up[1] < 0:
            up = tuple(-x for x in up)
        return [(sum(p[i] * h[i] for i in range(3)) / tu, sum(p[i] * up[i] for i in range(3)) / tv) for p in pts]

    def wall(self, ring, y0, y1, mat, smooth=False, mats=None, fit=False, closed=True):
        """Sides of the outward-ordered ring between heights y0 and y1. mats: one material per edge (None leaves
        the edge open). fit: each edge takes a whole number of the tile's bays, so a bay line falls on every corner.
        closed False: a line of walls, not a ring."""
        n = len(ring)
        s = 0.0
        for i in range(n if closed else n - 1):
            a, b = ring[i], ring[(i + 1) % n]
            L = math.dist(a, b)
            m = mats[i] if mats else mat
            if m is None or L < 1e-6:
                continue
            tu, tv = tile(m)
            if fit:
                cx = cells(m)[0]
                s, tu = 0.0, L / max(1, round(L / (tu / cx))) * cx
            self.face(((a[0], y0, a[1]), (b[0], y0, b[1]), (b[0], y1, b[1]), (a[0], y1, a[1])), m,
                      ((s / tu, y0 / tv), ((s + L) / tu, y0 / tv), ((s + L) / tu, y1 / tv), (s / tu, y1 / tv)), smooth)
            s += L

    def cap(self, ring, y, mat, up=True):
        """A flat polygon over an outward-ordered ring. An outward ring runs anticlockwise seen from above (x right,
        z towards the viewer), which is the order of a face that looks up."""
        tu, tv = tile(mat)
        pts = [(x, y, z) for x, z in (ring if up else ring[::-1])]
        if up:
            self.face(pts, mat, [(p[0] / tu, p[2] / tv) for p in pts])
        else:
            with self.shaded(SOFFIT):
                self.face(pts, mat, [(p[0] / tu, p[2] / tv) for p in pts])

    def prism(self, ring, y0, y1, mat, top=None, smooth=False, bottom=False, mats=None, fit=False):
        ring = outward(ring)
        self.wall(ring, y0, y1, mat, smooth, mats, fit)
        self.cap(ring, y1, top or mat)
        if bottom:
            self.cap(ring, y0, mat, up=False)

    def box(self, cx, cz, hx, hz, y0, y1, mat, top=None, bottom=False, fit=False):
        self.prism(rect(cx, cz, hx, hz), y0, y1, mat, top, bottom=bottom, fit=fit)

    def lathe(self, profile, c, segs, mat, a0=0.0, smooth=True, close_top=True, arc=1.0, reps=None, inward=False):
        """profile: (r, y) from the bottom up. A point with r = 0 closes the shape there. arc < 1 turns only that
        share of the circle. reps: tiles round (default: the whole number nearest the widest ring). inward: the
        faces look at the axis (the inside of a drum or a bowl)."""
        tu, tv = tile(mat)
        rmax = max(r for r, _ in profile)
        if reps is None:
            reps = max(1, round(2 * math.pi * rmax * arc / tu))   # whole number of tiles round, no seam
        vs = [0.0]
        for (r0, y0), (r1, y1) in zip(profile, profile[1:]):
            vs.append(vs[-1] + math.hypot(r1 - r0, y1 - y0))
        ang = lambda k: a0 + 2 * math.pi * arc * k / segs
        ring = lambda r, y: [(c[0] + r * math.cos(ang(k)), y, c[1] + r * math.sin(ang(k))) for k in range(segs + 1)]
        rings = [ring(r, y) for r, y in profile]
        for j in range(len(profile) - 1):
            A, B = rings[j], rings[j + 1]
            upright = profile[j][0] == profile[j + 1][0]
            for k in range(segs):
                u0, u1 = reps * k / segs, reps * (k + 1) / segs
                v0, v1 = (profile[j][1] if upright else vs[j]) / tv, (profile[j + 1][1] if upright else vs[j + 1]) / tv
                # clockwise seen from outside in this frame: a0 -> b0 goes round towards +z from +x
                pa, pb, pc, pd = A[k + 1], A[k], B[k], B[k + 1]
                if profile[j + 1][0] == 0:
                    f, uv = (pa, pb, pc), ((u1, v0), (u0, v0), ((u0 + u1) / 2, v1))
                elif profile[j][0] == 0:
                    f, uv = (pa, pc, pd), (((u0 + u1) / 2, v0), (u0, v1), (u1, v1))
                else:
                    f, uv = (pa, pb, pc, pd), ((u1, v0), (u0, v0), (u0, v1), (u1, v1))
                self.face(f[::-1] if inward else f, mat, uv[::-1] if inward else uv, smooth)
        if close_top and profile[-1][0] > 0 and arc == 1.0:
            self.cap(outward([(p[0], p[2]) for p in rings[-1][:-1]]), profile[-1][1], mat)

    def cylinder(self, c, r, y0, y1, segs, mat, top=None, smooth=True, a0=0.0):
        self.lathe([(r, y0), (r, y1)], c, segs, mat, a0, smooth, close_top=False)
        self.cap(outward(circle(c, r, segs, a0)), y1, top or mat)

    def beam(self, a, b, w, mat, ends=False, d=None, ref=None):
        """A member of width w (and depth d, default w) from a to b (3D points), its sides facing the horizontal
        where it can. ref: a direction the depth should lie along (default: up, or x for an upright member)."""
        dr = [b[i] - a[i] for i in range(3)]
        L = math.sqrt(sum(x * x for x in dr)) or 1.0
        dr = [x / L for x in dr]
        if ref is None:
            ref = (0.0, 1.0, 0.0) if abs(dr[1]) < 0.9 else (1.0, 0.0, 0.0)
        s = (dr[1] * ref[2] - dr[2] * ref[1], dr[2] * ref[0] - dr[0] * ref[2], dr[0] * ref[1] - dr[1] * ref[0])
        sl = math.sqrt(sum(x * x for x in s))
        s = [x / sl for x in s]
        t = (dr[1] * s[2] - dr[2] * s[1], dr[2] * s[0] - dr[0] * s[2], dr[0] * s[1] - dr[1] * s[0])
        hs, ht = w / 2, (d or w) / 2
        corner = lambda p, i, j: tuple(p[k] + i * hs * s[k] + j * ht * t[k] for k in range(3))
        sq = ((1, 1), (-1, 1), (-1, -1), (1, -1))
        A = [corner(a, i, j) for i, j in sq]
        B = [corner(b, i, j) for i, j in sq]
        for k in range(4):
            self.quad(A[k], A[(k + 1) % 4], B[(k + 1) % 4], B[k], mat)
        if ends:
            self.quad(*B, mat)
            self.quad(*A[::-1], mat)

    # ------------------------------------------------------------------ architecture
    def pier_wall(self, ring, y0, y1, mat, pitch, depth=0.0, cap=False, skip=(), ends=False, closed=True):
        """Walls of the outward ring in a material whose tile paints a pier on every bay line (materials.PIER of a
        bay wide). Every edge takes a whole number of bays near `pitch` metres. depth > 0 sets the glass back by
        that much and stands a real pier of the painted width on every bay line, front face on the outline, so the
        built and the painted piers coincide; depth 0 is the flat wall of the lower levels. skip: edges left open.
        ends: also the outer sides of each edge's first and last pier (an edge whose neighbour was skipped).
        closed False: a line of walls, not a ring."""
        cx, tv = cells(mat)[0], tile(mat)[1]
        n = len(ring)
        for i in range(n if closed else n - 1):
            a, b = ring[i], ring[(i + 1) % n]
            L = math.dist(a, b)
            if i in skip or L < 0.05:
                continue
            ex, ez = (b[0] - a[0]) / L, (b[1] - a[1]) / L
            ox, oz = -ez, ex                                     # outward
            bays = max(1, round(L / pitch))
            cell = L / bays

            def panel(s0, d0, s1, d1, u0, u1):                    # upright quad from (s0, d0 behind the line) to (s1, d1)
                p = (a[0] + ex * s0 - ox * d0, a[1] + ez * s0 - oz * d0)
                q = (a[0] + ex * s1 - ox * d1, a[1] + ez * s1 - oz * d1)
                self.face(((p[0], y0, p[1]), (q[0], y0, q[1]), (q[0], y1, q[1]), (p[0], y1, p[1])), mat,
                          ((u0, y0 / tv), (u1, y0 / tv), (u1, y1 / tv), (u0, y1 / tv)))
            if depth <= 0:
                panel(0, 0, L, 0, 0, bays / cx)
                continue
            w = PIER * cell
            if L > 2 * w + 0.05:                                  # the glass, between the two end piers
                with self.shaded(RECESS):
                    panel(w, depth, L - w, depth, w / cell / cx, (bays - w / cell) / cx)
            for k in range(bays + 1):
                s0 = min(max(k * cell - w / 2, 0.0), L - w)
                u0, u1 = (k - PIER / 2) / cx, (k + PIER / 2) / cx
                us = u0 + min(depth / cell, PIER) / cx
                panel(s0, 0, s0 + w, 0, u0, u1)
                if k > 0 or ends:
                    panel(s0, depth, s0, 0, u0, us)
                if k < bays or ends:
                    panel(s0 + w, 0, s0 + w, depth, us, u0)
                if cap:
                    q = [(a[0] + ex * s - ox * d, y1, a[1] + ez * s - oz * d) for s, d in
                         ((s0, 0), (s0 + w, 0), (s0 + w, depth), (s0, depth))]
                    self.poly(q, mat)

    def ledge(self, ring, y0, y1, out, mat, top=None, under=True, skip=(), over=True):
        """A course that stands `out` metres proud of the outward ring between y0 and y1: its face, the strip on
        top (over) and the soffit under it (no faces inside the wall it runs round). skip: edges left without it.
        A course high on a tower is only ever seen from below: over=False."""
        o = offset(ring, out)
        n = len(ring)
        self.wall(o, y0, y1, mat, mats=[None if i in skip else mat for i in range(n)])
        for i in range(n):
            if i in skip:
                continue
            a, b, c, d = ring[i], ring[(i + 1) % n], o[(i + 1) % n], o[i]
            if over:
                self.poly([(d[0], y1, d[1]), (c[0], y1, c[1]), (b[0], y1, b[1]), (a[0], y1, a[1])], top or mat)
            if under:
                with self.shaded(SOFFIT):
                    self.poly([(a[0], y0, a[1]), (b[0], y0, b[1]), (c[0], y0, c[1]), (d[0], y0, d[1])], mat)

    def column(self, c, r, y0, y1, segs, mat, base=0.0, capital=0.0, taper=0.86, square=None, a0=0.0, foot=False):
        """A classical column on the ground point c: a square plinth of height `base`, a shaft that tapers to
        `taper` r, a flared capital of height `capital` under a square abacus. square: a (ux, uz) unit vector the
        plinth and abacus are squared to (default: the axes). foot: the plinth oversails what carries it and
        needs its underside."""
        ux, uz = square or (1.0, 0.0)
        sq = lambda h: outward([(c[0] + (i * ux - j * uz) * h, c[1] + (i * uz + j * ux) * h)
                                for i, j in ((-1, -1), (1, -1), (1, 1), (-1, 1))])
        ys = y0
        if base:
            self.prism(sq(r * 1.3), y0, y0 + base, mat, bottom=foot)
            ys = y0 + base
        yc = y1 - capital
        if capital:
            ab = capital * 0.3
            self.lathe([(r, ys), (r * taper, yc), (r * taper * 1.12, yc + (capital - ab) * 0.35),
                        (r * taper * 1.5, y1 - ab)], c, segs, mat, a0, close_top=False, reps=1)
            self.cap(sq(r * 1.45), y1 - ab, mat, up=False)
            self.prism(sq(r * 1.45), y1 - ab, y1, mat)
        else:
            self.lathe([(r, ys), (r * taper, y1)], c, segs, mat, a0, close_top=False, reps=1)

    def gable(self, a, b, y, rise, depth, mat, roof, frame=0.0, back=True):
        """A pediment over the wall line a -> b (ground points, the front seen with a on its left): the triangular
        tympanum at height y rising `rise` at the middle, a roof of two slopes running `depth` back, and with
        frame > 0 a raking cornice of that width standing 0.4 m proud while the tympanum is shaded as a recess."""
        ex, ez = b[0] - a[0], b[1] - a[1]
        L = math.hypot(ex, ez)
        ex, ez = ex / L, ez / L
        ox, oz = -ez, ex                                         # towards the viewer of the front (a on the left)
        P = lambda s, h, d=0.0: (a[0] + ex * s + ox * d, y + h, a[1] + ez * s + oz * d)
        with self.shaded(RECESS if frame else 1.0):
            self.poly([P(0, 0), P(L, 0), P(L / 2, rise)], mat)
        if frame:
            k = frame / math.hypot(L / 2, rise)                  # the cornice as a strip along each slope
            for s0, s1 in ((0.0, L / 2), (L, L / 2)):
                lo, hi = P(s0, 0, 0.4), P(s1, rise, 0.4)
                ins = (s1 - s0) * k * 1.6
                q = [lo, hi, P(s1, rise - frame * 1.2, 0.4), P(s0 + ins, 0, 0.4)]
                self.poly(q[::-1] if s0 == 0.0 else q, mat)
                with self.shaded(SOFFIT):                        # its back (seen past the wall's end), its underside
                    self.poly(q if s0 == 0.0 else q[::-1], mat)
                    r = [P(s0 + ins, 0, 0.4), P(s1, rise - frame * 1.2, 0.4), P(s1, rise - frame * 1.2), P(s0 + ins, 0)]
                    self.poly(r[::-1] if s0 == 0.0 else r, mat)
            f = 0.4
        else:
            f = 0.0
        slopes = [[P(0, 0, f), P(L / 2, rise, f), P(L / 2, rise, -depth), P(0, 0, -depth)],
                  [P(L / 2, rise, f), P(L, 0, f), P(L, 0, -depth), P(L / 2, rise, -depth)]]
        for q in slopes:
            self.poly(q, roof)
            with self.shaded(SOFFIT):                            # the eaves from below
                self.poly(q[::-1], mat)
        if back:
            self.poly([P(L, 0, -depth), P(0, 0, -depth), P(L / 2, rise, -depth)], mat)

    def arcade(self, ring, y0, y1, y2, stone, glass, pitch, pier, depth, pier_d=None, skip=(), min_len=2.5):
        """The foot of a building as a row of piers in front of glass: along every edge of the outward ring a pier
        `pier` wide and pier_d deep (default: back to the glass) on every bay line near `pitch`, the glass `depth`
        behind the outline from y0 to y1, and a lintel from y1 to y2 with its soffit. Edges under min_len are plain
        wall."""
        n = len(ring)
        pd = depth if pier_d is None else pier_d
        (tus, tvs), (tug, tvg) = tile(stone), tile(glass)
        inner = offset(ring, -depth)                              # the glass line: mitred, so it closes at corners
        way = [(ring[(i + 1) % n][0] - ring[i][0], ring[(i + 1) % n][1] - ring[i][1]) for i in range(n)]
        long = [math.hypot(*w) or 1.0 for w in way]
        way = [(w[0] / l, w[1] / l) for w, l in zip(way, long)]

        def square(c, other):
            """Corner c as a convex right angle whose other edge is built: 2 when that edge has piers (the two end
            piers are then one), 1 when it is a plain wall that covers the pier's outer side, else 0."""
            j, k, other = (c - 1) % n, c % n, other % n           # the edges into and out of the corner
            (ax, az), (bx, bz) = way[j], way[k]
            if other in skip or abs(ax * bx + az * bz) > 0.1 or -az * bx + ax * bz > 0:
                return 0
            return 2 if long[other] >= min_len else 1 if long[other] >= max(pier, pd) else 0
        for i in range(n):
            a, b = ring[i], ring[(i + 1) % n]
            L = math.dist(a, b)
            if i in skip or L < 0.05:
                continue
            ga, gb = inner[i], inner[(i + 1) % n]
            ex, ez = (b[0] - a[0]) / L, (b[1] - a[1]) / L
            ox, oz = -ez, ex
            P = lambda s, d, y: (a[0] + ex * s - ox * d, y, a[1] + ez * s - oz * d)

            def up(s0, d0, s1, d1, ya, yb, mat, tu, tv, u0):          # upright quad, u running on from u0 metres
                w = math.hypot(s1 - s0, d1 - d0)
                self.face((P(s0, d0, ya), P(s1, d1, ya), P(s1, d1, yb), P(s0, d0, yb)), mat,
                          ((u0 / tu, ya / tv), ((u0 + w) / tu, ya / tv), ((u0 + w) / tu, yb / tv), (u0 / tu, yb / tv)))
            if L < min_len:
                up(0, 0, L, 0, y0, y2, stone, tus, tvs, 0)
                continue
            bays = max(1, round(L / pitch))
            cell = L / bays
            gl, gc = math.dist(ga, gb), cells(glass)[0]
            gu = gl / (max(1, round(gl / (tug / gc))) * gc)       # metres a tile: whole panes along the glass
            with self.shaded(RECESS):
                self.face(((ga[0], y0, ga[1]), (gb[0], y0, gb[1]), (gb[0], y1, gb[1]), (ga[0], y1, ga[1])), glass,
                          ((0, y0 / tvg), (gl / gu, y0 / tvg), (gl / gu, y1 / tvg), (0, y1 / tvg)))
            for k in range(bays + 1):
                s0 = min(max(k * cell - pier / 2, 0.0), L - pier)
                sq0, sq1 = k == 0 and square(i, i - 1), k == bays and square(i + 1, i + 1)
                up(s0, 0, s0 + pier, 0, y0, y1, stone, tus, tvs, s0)
                if 2 in (sq0, sq1):                               # one square pier with the other edge's: its inner
                    px, pz = way[i - 1] if sq0 else way[(i + 1) % n]      # side, to the corner both share
                    t, o = (px * ex + pz * ez) * pier, (px * ox + pz * oz) * pier
                    with self.shaded(0.85):
                        if sq0:
                            up(pier, 0, pier - t, o, y0, y1, stone, tus, tvs, pier)
                        else:
                            up(L - pier + t, -o, L - pier, 0, y0, y1, stone, tus, tvs, L - pier * 2)
                    continue
                with self.shaded(0.85):                           # the sides; not one a plain wall round the corner covers
                    if not sq0:
                        up(s0, pd, s0, 0, y0, y1, stone, tus, tvs, s0 - pd)
                    if not sq1:
                        up(s0 + pier, 0, s0 + pier, pd, y0, y1, stone, tus, tvs, s0 + pier)
                if pd < depth - 0.05:                             # a free-standing pier: its back, seen through the corner
                    with self.shaded(0.7):
                        up(s0 + pier, pd, s0, pd, y0, y1, stone, tus, tvs, s0)
            up(0, 0, L, 0, y1, y2, stone, tus, tvs, 0)
            with self.shaded(SOFFIT):
                self.poly([P(0, 0, y1), (ga[0], y1, ga[1]), (gb[0], y1, gb[1]), P(L, 0, y1)], stone)

    def punch(self, a, b, y0, y1, mat, holes, depth, glass):
        """The wall a -> b (ground points, facing as an edge of an outward ring does) between y0 and y1 with
        rectangular openings: holes = [(s0, s1, ya, yb)], metres along the wall and heights, not overlapping in s
        unless one stands above the other; each is set back by `depth` with its jambs, head and sill and filled
        with `glass`."""
        L = math.dist(a, b)
        ex, ez = (b[0] - a[0]) / L, (b[1] - a[1]) / L
        ox, oz = -ez, ex
        P = lambda s, d, y: (a[0] + ex * s - ox * d, y, a[1] + ez * s - oz * d)
        (tu, tv), (tug, tvg) = tile(mat), tile(glass)

        def front(s0, s1, ya, yb):
            self.face((P(s0, 0, ya), P(s1, 0, ya), P(s1, 0, yb), P(s0, 0, yb)), mat,
                      ((s0 / tu, ya / tv), (s1 / tu, ya / tv), (s1 / tu, yb / tv), (s0 / tu, yb / tv)))
        xs = sorted({0.0, L} | {h[0] for h in holes} | {h[1] for h in holes})
        for s0, s1 in zip(xs, xs[1:]):
            mine = sorted((h for h in holes if h[0] <= s0 and h[1] >= s1), key=lambda h: h[2])
            y = y0
            for h in mine:
                if h[2] > y:
                    front(s0, s1, y, h[2])
                y = h[3]
            if y < y1:
                front(s0, s1, y, y1)
        for s0, s1, ya, yb in holes:
            with self.shaded(RECESS):
                self.face((P(s0, depth, ya), P(s1, depth, ya), P(s1, depth, yb), P(s0, depth, yb)), glass,
                          ((s0 / tug, ya / tvg), (s1 / tug, ya / tvg), (s1 / tug, yb / tvg), (s0 / tug, yb / tvg)))
            with self.shaded(0.8):
                self.poly([P(s0, 0, ya), P(s0, depth, ya), P(s0, depth, yb), P(s0, 0, yb)], mat)
                self.poly([P(s1, depth, ya), P(s1, 0, ya), P(s1, 0, yb), P(s1, depth, yb)], mat)
                self.poly([P(s0, depth, ya), P(s0, 0, ya), P(s1, 0, ya), P(s1, depth, ya)], mat)
            with self.shaded(SOFFIT):
                self.poly([P(s0, 0, yb), P(s0, depth, yb), P(s1, depth, yb), P(s1, 0, yb)], mat)

    def arch(self, a, b, y0, y1, mat, half, spring, depth, glass, segs=10):
        """The wall a -> b between y0 and y1 with one round-headed opening in the middle: `half` its half width,
        `spring` the height where the semicircle starts; the glass stands `depth` behind, the reveal is shaded."""
        L = math.dist(a, b)
        ex, ez = (b[0] - a[0]) / L, (b[1] - a[1]) / L
        ox, oz = -ez, ex
        P = lambda s, d, y: (a[0] + ex * s - ox * d, y, a[1] + ez * s - oz * d)
        edge = [(L / 2 - half, y0), (L / 2 - half, spring)]
        edge += [(L / 2 - half * math.cos(math.pi * k / segs), spring + half * math.sin(math.pi * k / segs)) for k in range(1, segs)]
        edge += [(L / 2 + half, spring), (L / 2 + half, y0)]
        self.poly([P(0, 0, y0)] + [P(s, 0, y) for s, y in edge] + [P(L, 0, y0), P(L, 0, y1), P(0, 0, y1)], mat)
        with self.shaded(RECESS):
            self.poly([P(s, depth, y) for s, y in edge[::-1]], glass)
        with self.shaded(0.62):
            for (s0, ya), (s1, yb) in zip(edge, edge[1:]):
                self.poly([P(s0, 0, ya), P(s0, depth, ya), P(s1, depth, yb), P(s1, 0, yb)], mat)

    def merge(self, other, dx=0.0, dy=0.0, dz=0.0):
        base = len(self.verts)
        self.verts += [(x + dx, y + dy, z + dz) for x, y, z in other.verts]
        self.faces += [([i + base for i in f[0]], *f[1:]) for f in other.faces]
        return self

    def bounds(self):
        return [min(v[i] for v in self.verts) for i in range(3)], [max(v[i] for v in self.verts) for i in range(3)]

    def roofs_down(self):
        """How many faces of the Roof material do not look up (culled in the game: a hole in the roof)."""
        ring = lambda f: [self.verts[i] for i in f[0]]
        return sum(1 for f in self.faces if f[1] == 'Roof'
                   and sum(a[2] * b[0] - a[0] * b[2] for a, b in zip(ring(f), ring(f)[1:] + ring(f)[:1])) <= 0)

    def to_object(self, name, materials, extras=None):
        """A Blender object (frame (x, -z, y)): a material for every tile its faces use (materials: tile -> bpy
        material), one UV layer (a plain material's faces at the middle of its cell of the plain tile) and the
        material's colour times the shade as the active colour attribute; extras as custom props."""
        import bpy
        me = bpy.data.meshes.new(name)
        me.from_pydata([(x, -z, y) for x, y, z in self.verts], [], [f[0] for f in self.faces])
        tiles = [tile_of(f[1]) for f in self.faces]
        used = list(dict.fromkeys(tiles))
        for t in used:
            me.materials.append(materials[t])
        me.polygons.foreach_set('material_index', [used.index(t) for t in tiles])
        me.polygons.foreach_set('use_smooth', [f[3] for f in self.faces])
        uv = me.uv_layers.new(name='UVMap')
        flat = lambda f: [((MATS[f[1]]['cell'][0] + 0.5) / 2, (MATS[f[1]]['cell'][1] + 0.5) / 2)] * len(f[0])
        uv.data.foreach_set('uv', [x for f in self.faces for c in (flat(f) if 'cell' in MATS[f[1]] else f[2]) for x in c])
        col = me.color_attributes.new('Color', 'FLOAT_COLOR', 'CORNER')
        col.data.foreach_set('color', [x for f in self.faces for k in f[4] for x in (*tint(f[1], k), 1.0)])
        me.color_attributes.active_color = col
        me.color_attributes.render_color_index = 0
        me.validate()
        me.update()
        ob = bpy.data.objects.new(name, me)
        bpy.context.scene.collection.objects.link(ob)
        for k, v in (extras or {}).items():
            ob[k] = v
        return ob
