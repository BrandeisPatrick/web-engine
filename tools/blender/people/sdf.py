"""sdf: solids as distance fields in numpy, and the way from a field to a mesh.

A field is a function f(p) -> d: p is an (n, 3) float32 array of points in metres (x to the figure's left, -y its front,
z up), d the signed distance (negative inside). mesh(f, ...) samples it on a grid that is dense only near the surface, takes
the surface nets of the samples, collapses them to a number of triangles (Blender's Decimate) and puts every vertex back on
the field; the normals are the field's own gradient, so a coarse level shades like the fine one.
"""
import bpy
import numpy as np

F = np.float32


# ------------------------------------------------------------------ shapes
def ln(v):
    return np.sqrt(np.einsum('ij,ij->i', v, v))


def sphere(p, c, r):
    return ln(p - np.asarray(c, F)) - r


def ellipsoid(p, c, r):
    r = np.asarray(r, F)
    q = p - np.asarray(c, F)
    k0, k1 = ln(q / r), ln(q / (r * r))
    return k0 * (k0 - 1.0) / np.maximum(k1, 1e-6)


def capsule(p, a, b, ra, rb=None):
    """A round cone from a to b (the radius runs from ra to rb)."""
    a, b = np.asarray(a, F), np.asarray(b, F)
    rb = ra if rb is None else rb
    ab = b - a
    t = np.clip(((p - a) @ ab) / float(ab @ ab), 0, 1)
    return ln(p - a - t[:, None] * ab) - (ra + (rb - ra) * t)


def chain(p, pts, rs, k=0.0):
    d = None
    for i in range(len(pts) - 1):
        e = capsule(p, pts[i], pts[i + 1], rs[i], rs[i + 1])
        d = e if d is None else (smin(d, e, k) if k else np.minimum(d, e))
    return d


def box(p, c, h, r=0.0):
    q = np.abs(p - np.asarray(c, F)) - (np.asarray(h, F) - r)
    return ln(np.maximum(q, 0)) + np.minimum(q.max(1), 0) - r


def smin(a, b, k):
    h = np.maximum(k - np.abs(a - b), 0) / k
    return np.minimum(a, b) - h * h * k * 0.25


def smax(a, b, k):
    return -smin(-a, -b, k)


def smooth(e0, e1, x):
    t = np.clip((x - e0) / (e1 - e0), 0, 1)
    return t * t * (3 - 2 * t)


def bump(x, c, w):
    return np.exp(-((x - c) / w) ** 2)


def rot(p, c, axis, deg):
    """The points turned round axis ('x', 'y', 'z') at c by -deg: a shape drawn in them is turned by +deg."""
    a = np.radians(-deg)
    i, j = {'x': (1, 2), 'y': (2, 0), 'z': (0, 1)}[axis]
    q = p - np.asarray(c, F)
    o = q.copy()
    o[:, i] = np.cos(a) * q[:, i] - np.sin(a) * q[:, j]
    o[:, j] = np.sin(a) * q[:, i] + np.cos(a) * q[:, j]
    return o + np.asarray(c, F)


def mirror(p):
    q = p.copy()
    q[:, 0] = np.abs(q[:, 0])
    return q


class Table:
    """Rows (t, v1, v2, ...) -> smooth curves of t (monotone cubic), sampled finely."""

    def __init__(self, rows, n=400):
        a = np.array(sorted(rows), dtype=float)
        t, v = a[:, 0], a[:, 1:]
        self.t = np.linspace(t[0], t[-1], n)
        h = np.diff(t)[:, None]
        dl = np.diff(v, axis=0) / h
        m = np.zeros_like(v)
        m[0], m[-1] = dl[0], dl[-1]
        for i in range(1, len(t) - 1):
            same = dl[i - 1] * dl[i] > 0
            m[i] = np.where(same, 2 * dl[i - 1] * dl[i] / np.where(same, dl[i - 1] + dl[i], 1), 0)
        k = np.clip(np.searchsorted(t, self.t, 'right') - 1, 0, len(t) - 2)
        s = ((self.t - t[k]) / h[k, 0])[:, None]
        self.v = ((1 + 2 * s) * (1 - s) ** 2 * v[k] + s * (1 - s) ** 2 * h[k] * m[k]
                  + s * s * (3 - 2 * s) * v[k + 1] + s * s * (s - 1) * h[k] * m[k + 1])

    def __call__(self, x):
        return [np.interp(x, self.t, self.v[:, i]).astype(F) for i in range(self.v.shape[1])]


def oval(u, v, a, b, n=2.0):
    """Distance along the ray from the centre of a superellipse of half axes a, b."""
    au, av = np.abs(u) / a, np.abs(v) / b
    k = np.sqrt(au * au + av * av) if n == 2.0 else (au ** n + av ** n) ** (1.0 / n)
    r = np.sqrt(u * u + v * v)
    small = np.minimum(a, b)
    return np.where(k > 0.15, r * (1 - 1 / np.maximum(k, 0.15)), (k - 1) * small).astype(F)


# ------------------------------------------------------------------ noise
_rng = np.random.default_rng(5)
_PERM = _rng.permutation(4096).astype(np.int64)
_VAL = _rng.uniform(-1, 1, 4096).astype(F)


def noise(p, s=1.0, seed=0):
    """Smooth value noise, -1 .. 1; s: cells per metre (a number or one per axis)."""
    q = p * np.asarray(s, F) + seed * 17.31
    i = np.floor(q).astype(np.int64)
    f = (q - i).astype(F)
    f = f * f * (3 - 2 * f)
    out = np.zeros(len(p), F)
    for dx in (0, 1):
        for dy in (0, 1):
            for dz in (0, 1):
                h = _PERM[(i[:, 0] + dx) & 4095]
                h = _PERM[(h + i[:, 1] + dy) & 4095]
                h = _VAL[_PERM[(h + i[:, 2] + dz) & 4095]]
                w = (f[:, 0] if dx else 1 - f[:, 0]) * (f[:, 1] if dy else 1 - f[:, 1]) * (f[:, 2] if dz else 1 - f[:, 2])
                out += h * w
    return out


def ridge(n):
    """Noise to cloth: broad valleys, rounded crests (-0.4 .. 0.6)."""
    return (1 - np.abs(n)) ** 2 - 0.4


# ------------------------------------------------------------------ field -> mesh
def grad(f, p, e):
    """Gradient by four samples on a tetrahedron."""
    g = np.zeros((len(p), 3), F)
    for k in ((1, -1, -1), (-1, -1, 1), (-1, 1, -1), (1, 1, 1)):
        k = np.array(k, F)
        g += k * f(p + k * e)[:, None]
    return g / (4 * e)


def nets(f, lo, hi, h, chunk=400000):
    """Surface nets of f = 0 in the box lo .. hi at cell size h: (verts, tris)."""
    lo, hi = np.array(lo, float), np.array(hi, float)
    B = 6
    nb = np.maximum(1, np.ceil((hi - lo) / (h * B)).astype(int))
    c = [lo[i] + (np.arange(nb[i]) + 0.5) * h * B for i in range(3)]
    C = np.stack(np.meshgrid(*c, indexing='ij'), -1).reshape(-1, 3).astype(F)
    dc = np.concatenate([f(C[i:i + chunk]) for i in range(0, len(C), chunk)]).reshape(nb)
    keep = np.abs(dc) < h * B * 1.6
    n = nb * B + 1
    V = np.where(dc < 0, -1.0, 1.0).astype(F).repeat(B, 0).repeat(B, 1).repeat(B, 2)
    V = np.pad(V, ((0, 1),) * 3, mode='edge')
    M = np.zeros(n, bool)
    kb = keep.repeat(B, 0).repeat(B, 1).repeat(B, 2)
    for a in (0, 1):
        for b in (0, 1):
            for d in (0, 1):
                M[a:a + kb.shape[0], b:b + kb.shape[1], d:d + kb.shape[2]] |= kb
    I = np.argwhere(M)
    P = (lo + I * h).astype(F)
    V[M] = np.concatenate([f(P[i:i + chunk]) for i in range(0, len(P), chunk)])
    V[0], V[-1], V[:, 0], V[:, -1], V[:, :, 0], V[:, :, -1] = (np.maximum(x, h * 0.3) for x in (V[0], V[-1], V[:, 0], V[:, -1], V[:, :, 0], V[:, :, -1]))
    S = V < 0
    cs = np.zeros(np.array(S.shape) - 1, np.int8)
    for a in (0, 1):
        for b in (0, 1):
            for d in (0, 1):
                cs += S[a:S.shape[0] - 1 + a, b:S.shape[1] - 1 + b, d:S.shape[2] - 1 + d]
    act = (cs > 0) & (cs < 8)
    A = np.argwhere(act)
    ids = np.full(act.shape, -1, np.int64)
    ids[act] = np.arange(len(A))
    corner = np.array([(a, b, d) for a in (0, 1) for b in (0, 1) for d in (0, 1)])
    val = np.stack([V[tuple((A + k).T)] for k in corner], 1)
    acc, cnt = np.zeros((len(A), 3)), np.zeros(len(A))
    for i in range(8):
        for j in range(i + 1, 8):
            if np.abs(corner[i] - corner[j]).sum() != 1:
                continue
            x = (val[:, i] < 0) != (val[:, j] < 0)
            t = np.where(x, val[:, i] / np.where(x, val[:, i] - val[:, j], 1), 0)
            acc += np.where(x[:, None], corner[i] + t[:, None] * (corner[j] - corner[i]), 0)
            cnt += x
    verts = lo + (A + acc / cnt[:, None]) * h
    quads = []
    for ax in range(3):
        u, w = (ax + 1) % 3, (ax + 2) % 3
        s0 = [slice(None)] * 3
        s1 = [slice(None)] * 3
        s0[ax], s1[ax] = slice(0, -1), slice(1, None)
        E = np.argwhere(S[tuple(s0)] != S[tuple(s1)])
        E = E[(E[:, u] > 0) & (E[:, w] > 0) & (E[:, u] < S.shape[u] - 1) & (E[:, w] < S.shape[w] - 1)]
        inside = S[tuple(E.T)]
        q = []
        for du, dw in ((-1, -1), (0, -1), (0, 0), (-1, 0)):
            e = E.copy()
            e[:, u] += du
            e[:, w] += dw
            q.append(ids[tuple(e.T)])
        q = np.stack(q, 1)
        q[~inside] = q[~inside][:, ::-1]
        quads.append(q)
    q = np.concatenate(quads)
    q = q[(q >= 0).all(1)]
    return verts.astype(F), np.concatenate([q[:, [0, 1, 2]], q[:, [0, 2, 3]]])


def decimate(v, t, target, weight=None):
    """Blender's collapse to about `target` triangles; weight (0 .. 1 per vertex): where triangles are kept."""
    if len(t) <= target:
        return v, t
    me = bpy.data.meshes.new('dec')
    me.from_pydata(v.tolist(), [], t.tolist())
    ob = bpy.data.objects.new('dec', me)
    bpy.context.scene.collection.objects.link(ob)
    m = ob.modifiers.new('d', 'DECIMATE')
    m.ratio = target / len(t)
    m.use_collapse_triangulate = True
    if weight is not None:
        g = ob.vertex_groups.new(name='w')
        W = np.round((1 - .85 * np.clip(weight, 0, 1)) * 20) / 20
        for x in np.unique(W):
            g.add(np.nonzero(W == x)[0].tolist(), float(x), 'REPLACE')
        m.vertex_group = 'w'
        m.vertex_group_factor = 1.0
    ev = ob.evaluated_get(bpy.context.evaluated_depsgraph_get())
    e = ev.to_mesh()
    e.calc_loop_triangles()
    V = np.empty(len(e.vertices) * 3, F)
    e.vertices.foreach_get('co', V)
    T = np.empty(len(e.loop_triangles) * 3, np.int32)
    e.loop_triangles.foreach_get('vertices', T)
    ev.to_mesh_clear()
    bpy.data.objects.remove(ob)
    bpy.data.meshes.remove(me)
    return V.reshape(-1, 3), T.reshape(-1, 3)


def main_part(v, t, least=.03):
    """The mesh without its crumbs: loose pieces of less than `least` of the triangles."""
    lab = np.arange(len(v))
    while True:
        m = lab[t].min(1)
        new = lab.copy()
        for k in range(3):
            np.minimum.at(new, t[:, k], m)
        new = new[new]
        if (new == lab).all():
            break
        lab = new
    c = lab[t[:, 0]]
    ids, cnt = np.unique(c, return_counts=True)
    t = t[np.isin(c, ids[cnt >= least * len(t)])]
    used, inv = np.unique(t, return_inverse=True)
    return v[used], inv.reshape(-1, 3)


def project(f, v, e, most, n=3):
    """v moved onto f = 0 along the gradient, at most `most` metres in all."""
    o = v.copy()
    for _ in range(n):
        g = grad(f, v, e)
        v = v - g * (f(v) / np.maximum(np.einsum('ij,ij->i', g, g), 0.2))[:, None]
    m = v - o
    l = np.maximum(ln(m), 1e-9)
    return (o + m * np.minimum(1, most / l)[:, None]).astype(F)


def normals(f, v, e):
    g = grad(f, v, e)
    return g / np.maximum(ln(g), 1e-9)[:, None]


def levels(f, lo, hi, h, targets, weight=None, eps=None):
    """The field's mesh at each triangle target: [(verts, tris, normals)]; h: the grid of the first."""
    v, t = nets(f, lo, hi, h)
    v = project(f, v, h * 0.5, h)
    out = []
    eps = eps or [h * 0.8, h * 2, h * 5, h * 8]
    fine = (v, t)
    for i, n in enumerate(targets):
        if not n:
            out.append(None)
            continue
        dv, dt = decimate(*fine, n, None if weight is None or i > 1 else weight(fine[0]))
        g = h
        while len(dt) > n * 1.15 and g < .045:            # the collapse is stuck (sheets that touch): from a coarser net
            g *= 1.6
            cv, ct = nets(f, lo, hi, g)
            if len(ct) < 8:
                break
            cv, ct = decimate(*main_part(project(f, cv, g * .5, g), ct), n)
            if len(ct) < len(dt):
                dv, dt = cv, ct
        edge = np.sqrt(max(1e-9, tri_area(dv, dt) / max(1, len(dt)))) if len(dt) else h
        dv = project(f, dv, h, min(edge * 0.25, 0.02))
        out.append((dv, dt, normals(f, dv, eps[min(i, len(eps) - 1)])))
    return out


def tri_area(v, t):
    return float(ln(np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]])).sum() / 2)
