"""The park kit's stones, mushrooms and leaves. A stone is a dense sphere cut back to a handful of broken planes, given
ledges, cracks, pits and lumps by displacement, then collapsed to its budget."""
import math

import bmesh
import bpy
import numpy as np
from mathutils import Vector

import park_sheet as sheet
from shapes import LEAF, MEAN, PLAIN, TAU, lathe, lerp, loft, mul, piece, smooth1, value_noise

STONE = (0.150, 0.138, 0.120)


def fbm(p, scale, seed, octaves=4, gain=0.5):
    out, a, s = np.zeros(len(p)), 1.0, 0.0
    for o in range(octaves):
        out += a * value_noise(p, scale, seed + o * 3)
        s, a, scale = s + a, a * gain, scale / 2.03
    return out / s


def ridge(p, scale, seed):
    return 1 - np.abs(value_noise(p, scale, seed))


def sculpt(size, seed, planes, tris, *, soft=0.05, lump=0.05, ledge=0.0, tilt=(0.1, 1.0, 0.05), crack=0.02, detail=0.012, subdiv=6):
    """A stone of size (x, y, z) metres: vertices, triangles and per vertex how deep it lies in a crack or pit (0..1).
    planes: how many broken faces; ledge: depth of the strata steps across `tilt`."""
    rng = np.random.default_rng(seed)
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=subdiv, radius=1.0)
    d = np.array([v.co[:] for v in bm.verts])
    d /= np.linalg.norm(d, axis=1, keepdims=True)
    bend = d + 0.18 * np.stack([value_noise(d, 0.9, seed + k) for k in (1, 2, 3)], 1)     # planes that are not quite flat
    r = np.full(len(d), 1.12)
    n = rng.normal(size=(planes, 3))
    n[0] = (0.12, 1, -0.1)                                                                 # a broad top, slightly tipped
    n[1:, 1] = np.abs(n[1:, 1]) * 0.6 - 0.10                                              # widest near the ground
    n /= np.linalg.norm(n, axis=1, keepdims=True)
    off = rng.uniform(0.66, 0.96, planes)
    for k in range(planes):                                                                # a smooth minimum over the half-spaces
        c = np.maximum(bend @ n[k], 1e-3)
        q = np.minimum(off[k] / c, 5.0)
        h = np.clip(0.5 + 0.5 * (r - q) / soft, 0, 1)
        r = r * (1 - h) + q * h - soft * h * (1 - h)
    p = d * r[:, None]
    p += d * (lump * fbm(p, 0.55, seed + 11, 3))[:, None]
    p *= np.array(size) / 2 / np.abs(p).max(0)
    t = np.array(tilt) / np.linalg.norm(tilt)
    deep = np.zeros(len(p))
    side = 1 - np.abs(d @ t) ** 2
    if ledge:                                                                              # strata: stepped sides, open bedding cracks
        h = (p + 0.05 * np.stack([value_noise(p, 0.3, seed + 21)] * 3, 1)) @ t / 0.105 + 3.3
        f = h - np.floor(h)
        band = np.sin(np.floor(h) * 12.99) * 0.5 + 0.5
        step = np.clip((f - 0.80) / 0.14, 0, 1) - np.clip((f - 0.94) / 0.06, 0, 1)
        some = np.clip(value_noise(p, 0.33, seed + 22) + 0.45, 0, 1)
        p -= d * (side * (ledge * band * 0.8 + ledge * 1.3 * step * some))[:, None]
        deep = np.maximum(deep, step * some * side)
    c = ridge(p + 0.05 * fbm(p, 0.12, seed + 31, 2)[:, None], 0.42, seed + 30)               # a few cracks right across
    c = np.clip((c - 0.955) / 0.04, 0, 1) * np.clip(value_noise(p, 0.5, seed + 33) + 0.35, 0, 1)
    p -= d * (crack * c)[:, None]
    deep = np.maximum(deep, c)
    chip = np.clip(value_noise(p, 0.16, seed + 41) - 0.35, 0, 1) / 0.65                     # conchoidal bites
    p -= d * (detail * 1.8 * chip)[:, None]
    p += d * (detail * fbm(p, 0.13, seed + 51, 4, 0.6))[:, None]
    deep = np.maximum(deep, 0.35 * chip)
    for v, co in zip(bm.verts, p):
        v.co = Vector(co)
    layer = bm.verts.layers.float.new('deep')
    for v, k in zip(bm.verts, deep):
        v[layer] = float(k)
    low = p[:, 1].min() + 0.10 * np.ptp(p[:, 1])                                            # its underside is never seen: open
    bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=(0, low, 0), plane_no=(0, 1, 0), clear_inner=True)
    me = bpy.data.meshes.new('stone')
    bmesh.ops.triangulate(bm, faces=bm.faces)
    bm.to_mesh(me)
    bm.free()
    ob = bpy.data.objects.new('stone', me)
    bpy.context.scene.collection.objects.link(ob)
    m = ob.modifiers.new('d', 'DECIMATE')
    m.ratio = min(1.0, tris / len(me.polygons))
    dg = bpy.context.evaluated_depsgraph_get()
    e = ob.evaluated_get(dg).data
    v = np.array([x.co[:] for x in e.vertices])
    f = [tuple(t.vertices) for t in e.polygons]
    k = np.array([a.value for a in e.attributes['deep'].data])
    bpy.data.objects.remove(ob)
    bpy.data.meshes.remove(me)
    v[:, 1] -= v[:, 1].min()
    return v, f, k, n


def chart_uv(v, f, seed, dirs, fine=0.0014):
    """UVs of a stone on the sheet's stone band: a flat chart for each of its broken faces (dirs: their normals), so the
    seams run along the stone's own edges. A chart lies with its long side along u (the band repeats there); its scale is
    `fine` metres a pixel or as much coarser as it takes to fit the band's height."""
    y0, rows = sheet.BANDS['Stone']
    f = np.array(f)
    n = np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]])
    near = [[] for _ in v]
    for i, q in enumerate(f):
        for j in q:
            near[j].append(i)
    ring = [sorted({k for j in q for k in near[j]}) for q in f]
    for _ in range(3):                                                                     # the lie of the land, not of a ledge
        n = np.stack([n[k].sum(0) for k in ring])
        n /= np.linalg.norm(n, axis=1, keepdims=True) + 1e-12
    side = np.argmax(n @ dirs.T, 1)
    for _ in range(4):                                                                     # no islands of two or three triangles
        side = np.array([np.bincount(side[k]).argmax() for k in ring])
    rng = np.random.default_rng(seed + 900)
    out = np.zeros((len(f), 3, 2))
    for k in np.unique(side):
        faces = side == k
        d = n[faces].mean(0)
        d /= np.linalg.norm(d)
        pts = v[np.unique(f[faces])]
        e1 = np.cross(d, (0.0, 1.0, 0.0) if abs(d[1]) < 0.9 else (1.0, 0.0, 0.0))
        e1 /= np.linalg.norm(e1)
        e2 = np.cross(d, e1)
        q = np.stack([pts @ e1, pts @ e2], 1)
        best = min((np.ptp(q @ (-math.sin(t), math.cos(t))), t) for t in np.linspace(0, math.pi, 13)[:-1])
        t = best[1]
        a, b = e1 * math.cos(t) + e2 * math.sin(t), -e1 * math.sin(t) + e2 * math.cos(t)
        mpp = max(fine, best[0] / (rows - 6))
        slack = rows - 6 - best[0] / mpp
        u0, v0 = rng.uniform(0, sheet.S), 3 + rng.uniform(0, 1) * slack - (pts @ b).min() / mpp
        out[faces, :, 0] = ((v[f[faces]] @ a) / mpp + u0) / sheet.S
        out[faces, :, 1] = 1 - (y0 + rows - ((v[f[faces]] @ b) / mpp + v0)) / sheet.S
    return [[tuple(c) for c in t] for t in out]


def stone_piece(P, v, f, deep, dirs, seed, colour=STONE, foot=0.30, moss=0.5):
    """Puts a sculpted stone into the parts with its colours: warm and cool patches, dark cracks, a damp dark foot, moss in
    the hollows of the top."""
    nrm = np.zeros_like(v)
    for q in f:
        n = np.cross(v[q[1]] - v[q[0]], v[q[2]] - v[q[0]])
        for i in q:
            nrm[i] += n
    nrm /= np.linalg.norm(nrm, axis=1, keepdims=True) + 1e-12
    H = v[:, 1].max()
    n1, n2, n3 = fbm(v, 0.40, seed + 60, 3), fbm(v, 0.10, seed + 63, 3), fbm(v, 0.22, seed + 67, 4)
    c = np.array(colour)[None] * (1 + 0.42 * n1 + 0.30 * n2)[:, None]
    c = c * (1 + np.clip(n3, 0, 1)[:, None] * np.array((0.30, 0.10, -0.12)))
    up = np.clip((nrm[:, 1] - 0.15) / 0.7, 0, 1)
    c *= (0.86 + 0.24 * up)[:, None]                                                      # rain-washed tops are paler
    c *= (1 - 0.62 * np.clip(deep, 0, 1))[:, None]
    wet = np.clip(1 - (v[:, 1] / H + 0.18 * n2) / max(foot, 1e-3), 0, 1)[:, None]
    c = c * (1 - 0.62 * wet) + np.array((0.055, 0.042, 0.028)) * 0.45 * wet
    m = np.clip((n3 + 0.55 * np.clip(deep, 0, 1) + 0.35 * up - 0.42) * 2.6, 0, 1) * moss * np.clip(1.4 - v[:, 1] / H * 0.8, 0.3, 1)
    c = c * (1 - m[:, None]) + np.array((0.062, 0.080, 0.020)) * (1 + 0.5 * n2[:, None]) * m[:, None]
    c = np.clip(c / MEAN, 0.004, 1)
    s1 = len(P.faces)
    P.add(v, f, 'Stone', chart_uv(v, f, seed, dirs), 58)
    for i, q in enumerate(f):
        P.cols[s1 + i] = [tuple(c[k]) for k in q]


BOULDER = dict(sink=[0.15, 0.30], reach=0.3)


@piece('boulderA', 2500, 500, **BOULDER)
def boulder_a(P):
    v, f, k, n = sculpt((1.08, 0.66, 0.86), 4, 11, P.q(2440, 490), ledge=0.022, tilt=(0.22, 1.0, 0.12), crack=0.028, detail=0.012, lump=0.05)
    stone_piece(P, v, f, k, n, 4)


@piece('boulderB', 2500, 500, **BOULDER)
def boulder_b(P):
    v, f, k, n = sculpt((0.94, 0.78, 0.98), 15, 9, P.q(2440, 490), ledge=0.0, crack=0.032, detail=0.016, lump=0.07, soft=0.07)
    stone_piece(P, v, f, k, n, 15, (0.165, 0.142, 0.112), moss=0.75)


@piece('boulderC', 2500, 500, **BOULDER)
def boulder_c(P):
    v, f, k, n = sculpt((1.22, 0.50, 0.80), 28, 12, P.q(2440, 490), ledge=0.032, tilt=(-0.12, 1.0, 0.2), crack=0.022, detail=0.010, lump=0.04)
    stone_piece(P, v, f, k, n, 28, (0.130, 0.126, 0.118), moss=0.5)


def edging(name, seed, size, colour):
    @piece(name, 250, 0, reach=0.1)
    def fn(P):
        v, f, k, n = sculpt(size, seed, 9, 244, soft=0.09, lump=0.03, crack=0.004, detail=0.004, subdiv=4)
        stone_piece(P, v, f, k * 0.5, n, seed, colour, foot=0.42, moss=0.45)
    return fn


edging('edgeA', 51, (0.26, 0.15, 0.125), (0.175, 0.160, 0.135))
edging('edgeB', 57, (0.235, 0.145, 0.12), (0.145, 0.142, 0.135))
edging('edgeC', 66, (0.275, 0.155, 0.135), (0.180, 0.148, 0.115))


@piece('pebbles', 1500, 0, reach=0.03)
def pebbles(P):
    rng = P.rng
    put = []
    for i in range(41):
        for _ in range(60):
            big = i < 7
            r = rng.uniform(0.017, 0.030) if big else rng.uniform(0.006, 0.016)
            a, d = rng.uniform(0, TAU), 0.30 * math.sqrt(rng.random()) * (0.92 if big else 1)
            x, z = d * math.cos(a), d * math.sin(a)
            if d + r < 0.302 and all(math.hypot(x - q[0], z - q[1]) > 0.86 * (r + q[2]) for q in put):
                break
        put.append((x, z, r))
        tone = rng.choice(((0.24, 0.23, 0.21), (0.30, 0.27, 0.22), (0.16, 0.16, 0.165), (0.33, 0.31, 0.28), (0.24, 0.175, 0.125), (0.27, 0.26, 0.25)))
        tone = tuple(c / MEAN * rng.uniform(0.85, 1.15) for c in tone)
        ax, az, h, yaw = r * rng.uniform(1.0, 1.35), r * rng.uniform(0.75, 1.0), r * rng.uniform(0.55, 0.85), rng.uniform(0, TAU)
        n = 8 if big else 7
        ca, sa = math.cos(yaw), math.sin(yaw)
        wob = [rng.uniform(0.90, 1.10) for _ in range(n)]
        tip = (rng.uniform(-0.18, 0.18), rng.uniform(-0.18, 0.18))
        rings = []
        for t, y in ((1.0, 0.0), (0.985, 0.42), (0.70, 0.86)):
            ring = []
            for j in range(n):
                q = TAU * j / n
                px, pz = ax * t * wob[j] * math.cos(q) + tip[0] * r * y, az * t * wob[j] * math.sin(q) + tip[1] * r * y
                ring.append((x + px * ca - pz * sa, y * h * (1 + 0.12 * tip[0] * math.cos(q)), z + px * sa + pz * ca))
            rings.append(ring)
        s1, v1 = len(P.faces), len(P.verts)
        loft(P, rings, 'Stone', (False, False), 180)
        top = P.verts[v1 + 2 * n:v1 + 3 * n]
        c = sum((Vector(p) for p in top), Vector()) / n + Vector((0, h * 0.13, 0))
        P.add(list(top) + [c], [((j + 1) % n, j, n) for j in range(n)], 'Stone', [[(0, 0)] * 3] * n, 180)
        u0, v0 = rng.uniform(0, 1), sheet.BANDS['Stone'][0] + 25 + rng.uniform(0, 300)
        k = 0.42 / sheet.STONE / sheet.S                                        # drawn finer than a boulder
        for i in range(s1, len(P.faces)):
            fc, m, _, sm = P.faces[i]
            P.faces[i] = (fc, m, [(u0 + (P.verts[j].x - x) * k, 1 - v0 / sheet.S + (P.verts[j].z - z + P.verts[j].y * 0.7) * k) for j in fc], sm)
        P.tint(s1, lambda p: mul(tone, 0.50 + 0.55 * min(1, p.y / h)))


# ---------------------------------------------------------------- mushrooms, leaves
@piece('mushrooms', 1500, 0, reach=0.05, weighted=False)
def mushrooms(P):
    rng = P.rng
    spots = [(0.000, 0.000, 0.080, 0.037), (0.046, 0.018, 0.062, 0.028), (-0.036, 0.034, 0.055, 0.026), (0.012, -0.045, 0.046, 0.021),
             (-0.048, -0.018, 0.036, 0.015), (0.058, -0.030, 0.028, 0.011), (-0.010, 0.062, 0.024, 0.009)]
    for i, (x, z, h, r) in enumerate(spots):
        n = 16 if i < 2 else 12 if r > 0.02 else 8
        d = math.hypot(x, z) or 1
        lean = (x / d * 0.22 * (d > 0.01) + rng.uniform(-0.06, 0.06), z / d * 0.22 * (d > 0.01) + rng.uniform(-0.06, 0.06))
        cx, cz = lambda y: x + lean[0] * y ** 1.3 / h ** 0.3, lambda y: z + lean[1] * y ** 1.3 / h ** 0.3
        turn = lambda prof, wob=0.0, ph=rng.uniform(0, 6): [[(cx(y) + rr * (1 + wob * math.sin(3 * a + ph) + wob * 0.6 * math.sin(5 * a + 2 * ph)) * math.cos(a),
                                                               y + wob * rr * 0.9 * math.sin(2 * a + ph) - lean[0] * rr * math.cos(a) * 0.8 - lean[1] * rr * math.sin(a) * 0.8,
                                                               cz(y) + rr * (1 + wob * math.sin(3 * a + ph) + wob * 0.6 * math.sin(5 * a + 2 * ph)) * math.sin(a))
                                                              for a in (TAU * j / n for j in range(n))] for rr, y in prof]
        s, cap_h = r * 0.24, r * (0.62 if i % 3 else 0.50)
        yc = h - cap_h
        # the stalk, a little swollen at its foot
        s1 = len(P.faces)
        loft(P, turn([(s * 1.5, 0.0), (s, h * 0.35), (s * 0.95, yc + cap_h * 0.18)]), PLAIN, (False, False), 180)
        P.tint(s1, lambda p, h=h: lerp((0.20, 0.14, 0.085), (0.52, 0.43, 0.30), min(1, p.y / h * 1.7)))
        # the cap: a rolled rim, a low boss; paler towards the edge, its centre dark
        prof = [(0.90, -0.02), (0.985, 0.03), (1.0, 0.13), (0.93, 0.34), (0.76, 0.60), (0.50, 0.82), (0.24, 0.94), (0.07, 1.0)]
        if i:
            prof = [prof[k] for k in ((0, 2, 4, 5, 6) if n > 8 else (0, 2, 4, 6))]
        s1 = len(P.faces)
        old = i in (1, 4)
        c0, c1, c2 = ((0.20, 0.075, 0.028), (0.36, 0.165, 0.060), (0.55, 0.36, 0.19)) if not old else ((0.17, 0.07, 0.03), (0.30, 0.15, 0.065), (0.42, 0.28, 0.16))
        loft(P, turn([(a * r, yc + b * cap_h) for a, b in prof], 0.035), PLAIN, (False, True), 180)
        ax, az = cx(h), cz(h)

        def tone(p, ax=ax, az=az, r=r):
            t = min(1, math.hypot(p.x - ax, p.z - az) / r)
            k = 1 + 0.12 * math.sin(p.x * 900 + p.z * 700)
            return mul(lerp(c0, c1, t / 0.6) if t < 0.6 else lerp(c1, c2, ((t - 0.6) / 0.4) ** 2), k)
        P.tint(s1, tone)
        # the gills underneath: a shallow cone up to the stalk, seen from below
        s1 = len(P.faces)
        rings = turn([(0.90 * r, yc - 0.02 * cap_h), (s * 0.9, yc + 0.22 * cap_h)], 0.035)
        base = [p for q in rings for p in q]
        polys = [(j, (j + 1) % n, n + (j + 1) % n, n + j) for j in range(n)]
        P.add(base, polys, PLAIN, [[(0, 0)] * 4] * n, 180)
        for k in range(s1, len(P.faces)):
            fc, m, uv, sm = P.faces[k]
            if (P.verts[fc[1]] - P.verts[fc[0]]).cross(P.verts[fc[2]] - P.verts[fc[1]]).y > 0:
                P.faces[k] = (fc[::-1], m, uv, sm)
        P.tint(s1, lambda p, x=x, z=z, r=r: mul((0.42, 0.31, 0.20), 0.45 + 0.55 * min(1, math.hypot(p.x - x, p.z - z) / r)))


def outline(kind):
    """Half a leaf's edge from the stalk to the tip: (across, along) in leaf lengths, and the midrib's points; right half."""
    if kind == 0:                                                              # beech: a plain oval
        return [(0.13, 0.10), (0.27, 0.28), (0.30, 0.50), (0.22, 0.74), (0.09, 0.92)], [0.0, 0.33, 0.66, 1.0]
    if kind == 1:                                                              # maple: lobes from the stalk
        return [(0.17, 0.02), (0.36, 0.07), (0.27, 0.27), (0.50, 0.55), (0.22, 0.52), (0.18, 0.72)], [0.0, 0.30, 0.62, 1.0]
    return [(0.09, 0.14), (0.20, 0.27), (0.12, 0.36), (0.27, 0.52), (0.15, 0.62), (0.21, 0.82)], [0.0, 0.33, 0.66, 1.0]    # oak: round lobes


@piece('leaves', 600, 0, reach=0.03, weighted=False)
def leaves(P):
    rng = P.rng
    tones = [(0.30, 0.13, 0.035), (0.42, 0.20, 0.04), (0.24, 0.105, 0.045), (0.36, 0.25, 0.07), (0.20, 0.10, 0.05), (0.40, 0.11, 0.03),
             (0.45, 0.30, 0.07), (0.27, 0.17, 0.09)]
    for i in range(36):
        kind = rng.choice((0, 0, 1, 1, 2))
        size = rng.uniform(0.050, 0.075) if kind != 1 else rng.uniform(0.062, 0.092)
        edge, rib = outline(kind)
        d, a = 0.37 * math.sqrt((i + 0.5) / 36), i * 2.399963 + rng.uniform(-0.4, 0.4)
        x0, z0 = d * math.cos(a), d * math.sin(a)
        yaw, curl, fold = rng.uniform(0, TAU), rng.uniform(0.1, 1.1) * rng.choice((1, 1, -1)), rng.uniform(0.06, 0.40)
        roll, pitch = rng.gauss(0, 0.10), rng.gauss(0, 0.09)
        ca, sa, cp, sp, cr, sr = math.cos(yaw), math.sin(yaw), math.cos(pitch), math.sin(pitch), math.cos(roll), math.sin(roll)

        def bend(u, b, k=curl, f=fold):
            y = f * abs(u) * (0.6 + 0.8 * abs(u)) + 0.22 * k * ((b - 0.5) ** 2) + 0.05 * math.sin(9 * b + 7 * u + i)
            return u * (1 - 0.25 * abs(k) * abs(u)), y, b - 0.5
        loc = [bend(0, b) for b in rib] + [bend(u, b) for u, b in edge] + [bend(-u * rng.uniform(0.85, 1.08), b + rng.uniform(-0.02, 0.02)) for u, b in edge]
        tile = [(0.5, b) for b in rib] + [(0.5 + u, b) for u, b in edge] + [(0.5 - u, b) for u, b in edge]
        pts = []
        for u, y, b in loc:
            u, y, b = u * size, y * size, b * size
            u, y = u * cr - y * sr, u * sr + y * cr
            y, b = y * cp - b * sp, y * sp + b * cp
            pts.append([u * ca - b * sa, y, u * sa + b * ca])
        low = min(p[1] for p in pts)
        lift = rng.uniform(0.0005, 0.004)
        pts = [(x0 + p[0], p[1] - low + lift, z0 + p[2]) for p in pts]
        m, polys = len(edge), []
        for side in (0, 1):                                                    # a strip between the midrib and the edge
            e = [len(rib) + side * m + j for j in range(m)]
            r_, j = 0, 0
            tri = []
            while r_ < len(rib) - 1 or j < m - 1:
                nr = rib[r_ + 1] if r_ < len(rib) - 1 else 9
                ne = edge[j + 1][1] if j < m - 1 else 9
                if nr <= ne:
                    tri.append((r_, r_ + 1, e[j]))
                    r_ += 1
                else:
                    tri.append((r_, e[j + 1], e[j]))
                    j += 1
            polys += [t if side else t[::-1] for t in tri]
        fix = []
        for t in polys:                                                        # all face up (the material shows both sides)
            q = [Vector(pts[j]) for j in t]
            loc2 = [tile[j] for j in t]
            area = (loc2[1][0] - loc2[0][0]) * (loc2[2][1] - loc2[0][1]) - (loc2[2][0] - loc2[0][0]) * (loc2[1][1] - loc2[0][1])
            fix.append(t if area < 0 else t[::-1])
        tone = tuple(c / MEAN * rng.uniform(0.8, 1.15) for c in rng.choice(tones))
        s1 = len(P.faces)
        P.add(pts, fix, LEAF, [[sheet.tile_uv(f'Leaf{kind}', *tile[j]) for j in t] for t in fix], 180)
        for k, t in enumerate(fix):
            P.cols[s1 + k] = [mul(tone, 1.0 if j < len(rib) else 0.72) for j in t]
