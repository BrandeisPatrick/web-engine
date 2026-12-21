"""Profile curves and quad-grid helpers shared by the car scripts.

Curve(points): a monotone cubic (PCHIP) through (y, value) pairs: smooth, never overshoots between
points, flat beyond the ends. Profiles are tables of these at the top of a car script.

grid_mesh(name, rows): a Blender mesh from a 2D list of (x, y, z) points (rows x cols), quads between
neighbours. Returns the object; face (i, j) is the quad from rows[i][j] to rows[i+1][j+1].
"""
import bisect
import math

import bpy


class Curve:
    def __init__(self, points):
        pts = sorted(points)
        self.x = [p[0] for p in pts]
        self.y = [p[1] for p in pts]
        n = len(pts)
        h = [self.x[i + 1] - self.x[i] for i in range(n - 1)]
        d = [(self.y[i + 1] - self.y[i]) / h[i] for i in range(n - 1)]
        m = [0.0] * n
        if n == 2:
            m = [d[0], d[0]]
        else:
            for i in range(1, n - 1):
                if d[i - 1] * d[i] <= 0:
                    m[i] = 0.0
                else:
                    w1, w2 = 2 * h[i] + h[i - 1], h[i] + 2 * h[i - 1]
                    m[i] = (w1 + w2) / (w1 / d[i - 1] + w2 / d[i])
            m[0] = _end_slope(h[0], h[1], d[0], d[1])
            m[-1] = _end_slope(h[-1], h[-2], d[-1], d[-2])
        self.m, self.h = m, h

    def __call__(self, t):
        x, y, m = self.x, self.y, self.m
        if t <= x[0]:
            return y[0]
        if t >= x[-1]:
            return y[-1]
        i = min(bisect.bisect_right(x, t) - 1, len(x) - 2)
        h = self.h[i]
        s = (t - x[i]) / h
        s2, s3 = s * s, s * s * s
        return ((2 * s3 - 3 * s2 + 1) * y[i] + (s3 - 2 * s2 + s) * h * m[i]
                + (-2 * s3 + 3 * s2) * y[i + 1] + (s3 - s2) * h * m[i + 1])


def _end_slope(h0, h1, d0, d1):
    m = ((2 * h0 + h1) * d0 - h0 * d1) / (h0 + h1)
    if m * d0 <= 0:
        return 0.0
    if d0 * d1 <= 0 and abs(m) > abs(3 * d0):
        return 3 * d0
    return m


def smoothstep(a, b, t):
    if a == b:
        return 1.0 if t >= b else 0.0
    u = min(1.0, max(0.0, (t - a) / (b - a)))
    return u * u * (3 - 2 * u)


def lerp(a, b, t):
    return a + (b - a) * t


def grid_mesh(name, rows, close_cols=False, material=None):
    """Quads over a rows x cols grid of points; close_cols wraps the last column to the first."""
    nr, nc = len(rows), len(rows[0])
    verts = [p for r in rows for p in r]
    faces = []
    for i in range(nr - 1):
        for j in range(nc if close_cols else nc - 1):
            j1 = (j + 1) % nc
            faces.append((i * nc + j, i * nc + j1, (i + 1) * nc + j1, (i + 1) * nc + j))
    me = bpy.data.meshes.new(name)
    me.from_pydata(verts, [], faces)
    me.update()
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    if material is not None:
        me.materials.append(material)
    for p in me.polygons:
        p.use_smooth = True
    return ob


def lathe(name, profile, segments, axis='X', material=None):
    """Revolve a (radius, axial) profile about an axis through the origin. Profile runs open-ended."""
    rows = []
    for k in range(segments):
        a = 2 * math.pi * k / segments
        c, s = math.cos(a), math.sin(a)
        ring = []
        for r, ax in profile:
            if axis == 'X':
                ring.append((ax, r * c, r * s))
            else:
                ring.append((r * c, r * s, ax))
        rows.append(ring)
    # rows = angle, cols = profile: transpose so the wrap is over the angle
    grid = [[rows[k][j] for k in range(segments)] for j in range(len(profile))]
    return grid_mesh(name, grid, close_cols=True, material=material)
