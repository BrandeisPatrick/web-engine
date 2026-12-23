"""Pieces the later landmark sets share (chicago_sites.py, newyork_sites.py, miami_sites.py), on mesh.Mesh and the plan
helpers of models.py: a building's own frame laid along its map outline, notched and stepped plans, parapets, gabled
tiers, pinnacles, roof plant, canopies. Every helper takes the level (`lod`) where a level changes what it builds.
"""
import math

from mesh import SOFFIT, cells, min_rect, offset, outward, tile
from models import turned


def frame(ring):
    """The outline's own frame: (T, hx, hz, c) with T(a, b) -> (x, z), a along the axis nearer east, b nearer south;
    hx, hz half the outline's size along them; c its middle."""
    ang, u, w, (u0, u1), (w0, w1) = min_rect(ring)
    c = tuple(u[i] * (u0 + u1) / 2 + w[i] * (w0 + w1) / 2 for i in (0, 1))
    hx, hz = (u1 - u0) / 2, (w1 - w0) / 2
    while ang > math.pi / 4 + 1e-6:
        ang, hx, hz = ang - math.pi / 2, hz, hx
    while ang < -math.pi / 4 - 1e-6:
        ang, hx, hz = ang + math.pi / 2, hz, hx
    return turned(ang, c), hx, hz, c


def box(T, hx, hz, ca=0.0, cb=0.0):
    """A rectangle of the frame T, half sizes hx, hz, round (ca, cb): an outward ring."""
    return outward([T(ca - hx, cb - hz), T(ca + hx, cb - hz), T(ca + hx, cb + hz), T(ca - hx, cb + hz)])


def notched(T, hx, hz, nx, nz=None):
    """A rectangle whose four corners are cut back by a square notch nx by nz: a plan of twelve corners."""
    nz = nx if nz is None else nz
    q = [(-hx + nx, -hz), (hx - nx, -hz), (hx - nx, -hz + nz), (hx, -hz + nz), (hx, hz - nz), (hx - nx, hz - nz),
         (hx - nx, hz), (-hx + nx, hz), (-hx + nx, hz - nz), (-hx, hz - nz), (-hx, -hz + nz), (-hx + nx, -hz + nz)]
    return outward([T(*p) for p in q])


def chamfered(T, hx, hz, c):
    """A rectangle with its corners cut at 45 degrees, c metres back."""
    q = [(-hx + c, -hz), (hx - c, -hz), (hx, -hz + c), (hx, hz - c), (hx - c, hz), (-hx + c, hz), (-hx, hz - c), (-hx, -hz + c)]
    return outward([T(*p) for p in q])


def parapet(m, ring, roof, top, mat, t=0.7, lod='near'):
    """The roof behind a parapet whose outer face the caller has built up to `top`: its coping, its inner face, the
    roof `roof` metres up. far: a flat top."""
    if lod == 'far':
        m.cap(ring, top, 'Roof')
        return
    inner = offset(ring, -t)
    for k in range(len(ring)):
        a, b, c, d = ring[k], ring[(k + 1) % len(ring)], inner[(k + 1) % len(ring)], inner[k]
        m.poly([(a[0], top, a[1]), (b[0], top, b[1]), (c[0], top, c[1]), (d[0], top, d[1])], mat)
        with m.shaded(0.7):
            m.poly([(c[0], roof, c[1]), (d[0], roof, d[1]), (d[0], top, d[1]), (c[0], top, c[1])], mat)
    m.cap(inner, roof, 'Roof')


def terrace(m, ring, y, mat, lod, h=1.1):
    """A setback's roof: flat, near with a low coping round it."""
    if lod == 'near':
        m.wall(ring, y, y + h, mat)
        parapet(m, ring, y, y + h, mat, 0.45)
    else:
        m.cap(ring, y, 'Roof')


def house(m, a, b, y0, eave, peak, mat, trim=None, w=0.6, d=0.3):
    """The wall a -> b (an edge of an outward ring) from y0 up to a point: eave at both ends, peak over the middle.
    trim: a band w wide down both slopes, d proud of the wall."""
    L = math.dist(a, b)
    cx, (tu, tv) = cells(mat)[0], tile(mat)
    tu = L / max(1, round(L / (tu / cx))) * cx
    ex, ez = (b[0] - a[0]) / L, (b[1] - a[1]) / L
    P = lambda s, dd, y: (a[0] + ex * s - ez * dd, y, a[1] + ez * s + ex * dd)
    pts = [(0, y0), (L, y0), (L, eave), (L / 2, peak), (0, eave)]
    m.face([P(s, 0, y) for s, y in pts], mat, [(s / tu, y / tv) for s, y in pts])
    if trim:
        k = w * math.hypot(L / 2, peak - eave) / (L / 2)            # the band's height on the wall
        for s0, s1, y1, y2 in ((0, L / 2, eave, peak), (L / 2, L, peak, eave)):
            m.poly([P(s0, d, y1 - k), P(s1, d, y2 - k), P(s1, d, y2), P(s0, d, y1)], trim)
            m.poly([P(s0, d, y1), P(s1, d, y2), P(s1, 0, y2), P(s0, 0, y1)], trim)
            with m.shaded(SOFFIT):
                m.poly([P(s0, 0, y1 - k), P(s1, 0, y2 - k), P(s1, d, y2 - k), P(s0, d, y1 - k)], trim)


def cross_gable(m, ring, y0, eave, peak, mat, roof, trim=None, w=0.6):
    """A tier on a four-cornered ring whose four walls each rise to a point, under the two crossing roofs they make."""
    c = (sum(p[0] for p in ring) / 4, sum(p[1] for p in ring) / 4)
    for a, b in zip(ring, ring[1:] + ring[:1]):
        house(m, a, b, y0, eave, peak, mat, trim, w)
        q = ((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)
        for tri in ([(a[0], eave, a[1]), (q[0], peak, q[1]), (c[0], peak, c[1])],
                    [(q[0], peak, q[1]), (b[0], eave, b[1]), (c[0], peak, c[1])]):
            up(m, tri, roof)


def up(m, pts, mat):
    """A flat face that looks up whatever order its corners come in."""
    n = sum((a[2] - b[2]) * (a[0] + b[0]) for a, b in zip(pts, pts[1:] + pts[:1]))   # Newell's y
    m.poly(pts if n > 0 else pts[::-1], mat)


def pyramid(m, ring, y0, y1, mat):
    """A point over the outward ring, its foot at y0 and its tip at y1."""
    c = (sum(p[0] for p in ring) / len(ring), sum(p[1] for p in ring) / len(ring))
    for a, b in zip(ring, ring[1:] + ring[:1]):
        m.tri((a[0], y0, a[1]), (b[0], y0, b[1]), (c[0], y1, c[1]), mat)


def pinnacle(m, T, a, b, r, y0, y1, y2, mat, tip=None):
    """A square turret round (a, b) of the frame from y0 to y1 with a steep point to y2."""
    ring = box(T, r, r, a, b)
    m.wall(ring, y0, y1, mat)
    pyramid(m, ring, y1, y2, tip or mat)


def plant(m, T, hx, hz, y, h, mat='LouverRib', ca=0.0, cb=0.0):
    """The machine house on a roof: a louvred box."""
    ring = box(T, hx, hz, ca, cb)
    m.wall(ring, y, y + h, mat)
    m.cap(ring, y + h, 'Roof')


def canopy(m, e, w, out, y, mat, t=0.35, s=None, back=0.4):
    """A flat canopy w wide over the middle of an edge (or round s metres along it), `out` metres past the wall."""
    a, b, L, mid, o = e
    s = L / 2 if s is None else s
    ex, ez = (b[0] - a[0]) / L, (b[1] - a[1]) / L
    P = lambda q, d: (a[0] + ex * q + o[0] * d, a[1] + ez * q + o[1] * d)
    ring = outward([P(s - w / 2, out), P(s + w / 2, out), P(s + w / 2, -back), P(s - w / 2, -back)])
    m.wall(ring, y, y + t, mat)
    m.cap(ring, y + t, mat)
    m.cap(ring, y, mat, up=False)


def walls(m, ring, y0, y1, mat, lod, pitch, depth, skip=()):
    """Walls on a tile that paints piers: near, real piers over the painted ones; else the paint."""
    m.pier_wall(ring, y0, y1, mat, pitch, depth if lod == 'near' else 0.0, skip=skip)


def curve(pts, n):
    """A smooth line through the points (Catmull-Rom), n steps between two of them."""
    out = []
    for i in range(len(pts) - 1):
        p0, p1, p2, p3 = pts[max(0, i - 1)], pts[i], pts[i + 1], pts[min(len(pts) - 1, i + 2)]
        for k in range(n):
            t = k / n
            out.append(tuple(0.5 * (2 * p1[j] + (p2[j] - p0[j]) * t + (2 * p0[j] - 5 * p1[j] + 4 * p2[j] - p3[j]) * t * t
                                    + (3 * p1[j] - p0[j] - 3 * p2[j] + p3[j]) * t ** 3) for j in (0, 1)))
    return out + [tuple(pts[-1])]


def rings_between(ring, y0, y1, step):
    """Heights from y0 to y1 about `step` apart, both ends left out."""
    n = max(1, round((y1 - y0) / step))
    return [y0 + (y1 - y0) * k / n for k in range(1, n)]
