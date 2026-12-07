"""Geometry for the landmarks, written in the GAME frame (metres; x east, y up, z south: the bake frame of
city.json, so a footprint point (x, z) is used as it is) and turned into Blender's frame (x, -z, y) only when a model
becomes an object. No Blender calls except in Mesh.to_object.

Mesh collects faces with a material and UVs:
  .wall(ring, y0, y1, mat)      the sides of an extruded outline (ring of (x, z)); u runs along the outline
  .cap(ring, y, mat)            a flat polygon (any simple outline; Blender triangulates it), facing up or down
  .prism(ring, y0, y1, mat)     wall + top cap
  .box(cx, cz, hx, hz, y0, y1)  an axis-aligned block, as a prism
  .lathe(profile, c, segs)      a turned shape about a vertical axis through c = (x, z)
  .beam(a, b, w)                a square member from point a to point b (steel, columns)
  .tri / .quad                  single faces

UVs are metres divided by the material's tile size (materials.TILES): every repeating texture is a small tile that
wraps (the sampler repeats in u and v), and one tile stands for a whole number of bays and floors, so windows line
up with the floors on every face. Walls: u = distance along the outline, v = height; caps: plan x, z.
"""
import math

from materials import MATS

SKIRT = -2.0        # walls that start at the ground run on this far below it, over uneven ground


def tile(mat):
    m = MATS[mat]
    return m.get('tu', 4.0), m.get('tv', 4.0)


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


class Mesh:
    def __init__(self):
        self.verts, self.faces = [], []          # faces: (vertex indices, material, uvs, smooth)

    @property
    def triangles(self):
        return sum(len(f[0]) - 2 for f in self.faces)

    def _v(self, p):
        self.verts.append(tuple(p))
        return len(self.verts) - 1

    def face(self, pts, mat, uvs, smooth=False):
        self.faces.append(([self._v(p) for p in pts], mat, list(uvs), smooth))

    def tri(self, a, b, c, mat, uvs=None):
        self.face((a, b, c), mat, uvs or self.planar((a, b, c), mat))

    def quad(self, a, b, c, d, mat, uvs=None):
        self.face((a, b, c, d), mat, uvs or self.planar((a, b, c, d), mat))

    def planar(self, pts, mat):
        """UVs for a flat face: projected on its own plane (u horizontal where it can be, v up the slope)."""
        tu, tv = tile(mat)
        a, b, c = pts[0], pts[1], pts[2]
        e1 = [b[i] - a[i] for i in range(3)]
        e2 = [c[i] - a[i] for i in range(3)]
        n = (e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0])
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

    def wall(self, ring, y0, y1, mat, smooth=False, mats=None):
        """Sides of the outward-ordered ring between heights y0 and y1. mats: one material per edge (optional)."""
        n = len(ring)
        s = 0.0
        for i in range(n):
            a, b = ring[i], ring[(i + 1) % n]
            L = math.dist(a, b)
            m = mats[i] if mats else mat
            tu, tv = tile(m)
            self.face(((a[0], y0, a[1]), (b[0], y0, b[1]), (b[0], y1, b[1]), (a[0], y1, a[1])), m,
                      ((s / tu, y0 / tv), ((s + L) / tu, y0 / tv), ((s + L) / tu, y1 / tv), (s / tu, y1 / tv)), smooth)
            s += L

    def cap(self, ring, y, mat, up=True):
        tu, tv = tile(mat)
        pts = [(x, y, z) for x, z in (ring if up else ring[::-1])]
        # outward-ordered rings are clockwise seen from above in (x, z): reversed for an upward normal
        pts = pts[::-1]
        self.face(pts, mat, [(p[0] / tu, p[2] / tv) for p in pts])

    def prism(self, ring, y0, y1, mat, top=None, smooth=False, bottom=False, mats=None):
        ring = outward(ring)
        self.wall(ring, y0, y1, mat, smooth, mats)
        self.cap(ring, y1, top or mat)
        if bottom:
            self.cap(ring, y0, top or mat, up=False)

    def box(self, cx, cz, hx, hz, y0, y1, mat, top=None, bottom=False):
        self.prism([(cx - hx, cz - hz), (cx + hx, cz - hz), (cx + hx, cz + hz), (cx - hx, cz + hz)], y0, y1, mat, top,
                   bottom=bottom)

    def lathe(self, profile, c, segs, mat, a0=0.0, smooth=True, close_top=True):
        """profile: (r, y) from the bottom up. A point with r = 0 closes the shape there."""
        tu, tv = tile(mat)
        rmax = max(r for r, _ in profile)
        circ = 2 * math.pi * rmax
        reps = max(1, round(circ / tu))              # whole number of tiles round, no seam
        vs = [0.0]
        for (r0, y0), (r1, y1) in zip(profile, profile[1:]):
            vs.append(vs[-1] + math.hypot(r1 - r0, y1 - y0))
        ring = lambda r, y: [(c[0] + r * math.cos(a0 + 2 * math.pi * k / segs), y, c[1] + r * math.sin(a0 + 2 * math.pi * k / segs))
                             for k in range(segs + 1)]
        rings = [ring(r, y) for r, y in profile]
        for j in range(len(profile) - 1):
            A, B = rings[j], rings[j + 1]
            for k in range(segs):
                u0, u1 = reps * k / segs, reps * (k + 1) / segs
                v0, v1 = (profile[j][1] if profile[j][0] == rmax == profile[j + 1][0] else vs[j]) / tv, \
                         (profile[j + 1][1] if profile[j][0] == rmax == profile[j + 1][0] else vs[j + 1]) / tv
                # clockwise seen from outside in this frame: a0 -> b0 goes round towards +z from +x
                pa, pb, pc, pd = A[k + 1], A[k], B[k], B[k + 1]
                if profile[j + 1][0] == 0:
                    self.face((pa, pb, pc), mat, ((u1, v0), (u0, v0), ((u0 + u1) / 2, v1)), smooth)
                elif profile[j][0] == 0:
                    self.face((pa, pc, pd), mat, (((u0 + u1) / 2, v0), (u0, v1), (u1, v1)), smooth)
                else:
                    self.face((pa, pb, pc, pd), mat, ((u1, v0), (u0, v0), (u0, v1), (u1, v1)), smooth)
        if close_top and profile[-1][0] > 0:
            self.cap(outward([(p[0], p[2]) for p in rings[-1][:-1]]), profile[-1][1], mat)

    def cylinder(self, c, r, y0, y1, segs, mat, top=None, smooth=True, a0=0.0):
        self.lathe([(r, y0), (r, y1)], c, segs, mat, a0, smooth, close_top=False)
        self.cap(outward(circle(c, r, segs, a0)), y1, top or mat)

    def beam(self, a, b, w, mat, ends=False):
        """A square member of width w from a to b (3D points), its sides facing the horizontal where it can."""
        d = [b[i] - a[i] for i in range(3)]
        L = math.sqrt(sum(x * x for x in d)) or 1.0
        d = [x / L for x in d]
        ref = (0.0, 1.0, 0.0) if abs(d[1]) < 0.9 else (1.0, 0.0, 0.0)
        s = (d[1] * ref[2] - d[2] * ref[1], d[2] * ref[0] - d[0] * ref[2], d[0] * ref[1] - d[1] * ref[0])
        sl = math.sqrt(sum(x * x for x in s))
        s = [x / sl * w / 2 for x in s]
        t = (d[1] * s[2] - d[2] * s[1], d[2] * s[0] - d[0] * s[2], d[0] * s[1] - d[1] * s[0])
        corner = lambda p, i, j: tuple(p[k] + i * s[k] + j * t[k] for k in range(3))
        sq = ((1, 1), (-1, 1), (-1, -1), (1, -1))
        A = [corner(a, i, j) for i, j in sq]
        B = [corner(b, i, j) for i, j in sq]
        for k in range(4):
            self.quad(A[k], A[(k + 1) % 4], B[(k + 1) % 4], B[k], mat)
        if ends:
            self.quad(*B, mat)
            self.quad(*A[::-1], mat)

    def merge(self, other, dx=0.0, dy=0.0, dz=0.0):
        base = len(self.verts)
        self.verts += [(x + dx, y + dy, z + dz) for x, y, z in other.verts]
        self.faces += [([i + base for i in f[0]], f[1], f[2], f[3]) for f in other.faces]
        return self

    def bounds(self):
        return [min(v[i] for v in self.verts) for i in range(3)], [max(v[i] for v in self.verts) for i in range(3)]

    def to_object(self, name, materials, extras=None):
        """A Blender object (frame (x, -z, y)) with the faces' materials and one UV layer; extras as custom props."""
        import bpy
        me = bpy.data.meshes.new(name)
        me.from_pydata([(x, -z, y) for x, y, z in self.verts], [], [f[0] for f in self.faces])
        used = []
        for f in self.faces:
            if f[1] not in used:
                used.append(f[1])
        for m in used:
            me.materials.append(materials[m])
        me.polygons.foreach_set('material_index', [used.index(f[1]) for f in self.faces])
        me.polygons.foreach_set('use_smooth', [f[3] for f in self.faces])
        uv = me.uv_layers.new(name='UVMap')
        flat = [c for f in self.faces for c in f[2]]
        uv.data.foreach_set('uv', [x for c in flat for x in c])
        me.validate()
        me.update()
        ob = bpy.data.objects.new(name, me)
        bpy.context.scene.collection.objects.link(ob)
        for k, v in (extras or {}).items():
            ob[k] = v
        return ob
