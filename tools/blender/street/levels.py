"""Levels that match: a piece must not change colour or shape when the engine switches it from near to mid to far.

What is compared is what a camera sees: each level is drawn (a depth-buffered raster over the near level's box) from
the front, the back, both sides and above. Hidden faces count for nothing (the soil under a shrub, the inside of a
box); what is seen counts by its area, as five cameras at the same distance would see it. A view has SAMPLES across
the box's longer side (finer samples than a far level is ever seen at, so a 16 mm picket is never lost between them).

  match(near, ob)      at build time, scales a mid or far level's colours per material (per channel) so that each
                       material's seen mean colour is the near level's. It evens out what the levels cannot share
                       (the bake darkens many small near parts more than a few big mid faces; a far level has no bake),
                       and only that: a gap past MATCH (another tint, a missing part) is left for compare() to report,
                       so a real difference is fixed in the builder, not painted over.
  figures(js, acc, nd) the triangles, their colours and materials of a node read back from its file
  compare(near, lv)    what differs between the near level and another, past the limits: the seen mean colour of
                       every material that covers SHARE of what is seen (lightness within LUM, hue within HUE), a
                       material one level shows and the other does not, the piece's seen mean colour (MEAN_LUM, HUE),
                       and the silhouette from the front and the side: the outline (the coverage with gaps under
                       2 x CLOSE m filled, at most SAMPLES / 8 samples: a railing's outline is its panel) must overlap
                       the near level's by OUTLINE, and the covered area (a Street Wire sample counts WIRE) stay within
                       DENSITY of it, so bars may thin out but the shape may not move. A view in which the near level
                       is a sliver (under 5 % of the area of its largest view: a sign plate edge on) is left out.

Colours are the vertex colours (COLOR_0, linear). SignFace (the engine paints it) and Street Wire (the engine's
chain-link picture, an alpha card) are left out of the colours.
"""
import numpy as np

import wear

LEAVE = {'SignFace', 'Street Wire'}
SHARE, LUM, HUE = 0.08, 0.06, 0.03
MEAN_LUM = {'mid': 0.06, 'far': 0.08}             # the piece's seen mean colour (a far level has no bake)
MATCH = (0.45, 2.2, 0.09)                         # match() evens out lightness x0.45 .. x2.2 and hue up to 0.09
OUTLINE, DENSITY = {'mid': 0.85, 'far': 0.75}, {'mid': 1.3, 'far': 1.45}
SAMPLES, CLOSE, WIRE = 256, 0.2, 0.15
# view: (the two axes on the picture, the depth axis, its sign: the camera looks along +sign * axis)
VIEWS = {'front': ((0, 1), 2, 1), 'back': ((0, 1), 2, -1), 'left': ((2, 1), 0, 1), 'right': ((2, 1), 0, -1),
         'top': ((0, 2), 1, -1)}


def _hue(c):
    return np.asarray(c, np.float64) / max(1e-6, float(np.sum(c)))


def from_object(ob):
    """(triangles in the game frame, their colours, their materials) of a Blender object of the kit."""
    me = ob.data
    me.calc_loop_triangles()
    n = len(me.loop_triangles)
    co = np.empty(len(me.vertices) * 3)
    me.vertices.foreach_get('co', co)
    co = co.reshape(-1, 3)[:, [0, 2, 1]] * (1, 1, -1)              # Blender (x, -z, y) -> game (x, y, z)
    vi, li, mi = np.empty(n * 3, np.int64), np.empty(n * 3, np.int64), np.empty(n, np.int64)
    me.loop_triangles.foreach_get('vertices', vi)
    me.loop_triangles.foreach_get('loops', li)
    me.loop_triangles.foreach_get('material_index', mi)
    rgba = np.empty(len(me.loops) * 4, np.float32)
    me.color_attributes['Color'].data.foreach_get('color', rgba)
    col = rgba.reshape(-1, 4)[:, :3][li.reshape(-1, 3)].mean(axis=1)
    names = [m.name for m in me.materials]
    return dict(tris=co[vi.reshape(-1, 3)], cols=col, mats=np.array([names[i] for i in mi], object))


def figures(js, acc, nd):
    tris, cols, mats = [], [], []
    for p in js['meshes'][nd['mesh']]['primitives']:
        m = js['materials'][p['material']]['name']
        pos = np.array(acc(p['attributes']['POSITION']), np.float64)
        idx = np.array(acc(p['indices']), np.int64).reshape(-1, 3)
        a = js['accessors'][p['attributes']['COLOR_0']]
        col = np.array(acc(p['attributes']['COLOR_0']), np.float64)[:, :3]
        if a.get('normalized'):
            col /= {5121: 255.0, 5123: 65535.0}[a['componentType']]
        tris.append(pos[idx])
        cols.append(col[idx].mean(axis=1))
        mats += [m] * len(idx)
    return dict(tris=np.concatenate(tris), cols=np.concatenate(cols), mats=np.array(mats, object))


def _draw(lv, box, view):
    """One view of a level: per sample the index of the nearest triangle (-1: nothing), and the sample's size (m)."""
    (ax, ay), az, sign = VIEWS[view]
    lo, hi = box
    span = np.maximum(hi - lo, 1e-3)
    step = max(span[ax], span[ay]) / SAMPLES
    w, h = int(np.ceil(span[ax] / step)) + 1, int(np.ceil(span[ay] / step)) + 1
    depth = np.full((h, w), np.inf)
    which = np.full((h, w), -1)
    t = lv['tris']
    q = np.stack(((t[:, :, ax] - lo[ax]) / step, (t[:, :, ay] - lo[ay]) / step, sign * t[:, :, az]), axis=2)
    for k, p in enumerate(q):
        x0, x1 = max(int(np.ceil(p[:, 0].min() - 0.5)), 0), min(int(np.floor(p[:, 0].max() - 0.5)), w - 1)
        y0, y1 = max(int(np.ceil(p[:, 1].min() - 0.5)), 0), min(int(np.floor(p[:, 1].max() - 0.5)), h - 1)
        if x1 < x0 or y1 < y0:
            continue
        e1, e2 = p[1] - p[0], p[2] - p[0]
        d = e1[0] * e2[1] - e1[1] * e2[0]
        if abs(d) < 1e-9:
            continue
        X, Y = np.meshgrid(np.arange(x0, x1 + 1) + 0.5 - p[0, 0], np.arange(y0, y1 + 1) + 0.5 - p[0, 1])
        u = (X * e2[1] - Y * e2[0]) / d
        v = (Y * e1[0] - X * e1[1]) / d
        z = p[0, 2] + u * e1[2] + v * e2[2]
        win = (u >= -1e-9) & (v >= -1e-9) & (u + v <= 1 + 1e-9) & (z < depth[y0:y1 + 1, x0:x1 + 1])
        depth[y0:y1 + 1, x0:x1 + 1][win] = z[win]
        which[y0:y1 + 1, x0:x1 + 1][win] = k
    return which, step


def _box(near):
    pts = near['tris'].reshape(-1, 3)
    return pts.min(axis=0), pts.max(axis=0)


def seen(lv, box):
    """What the five views see of a level: per material (seen area, mean colour), the mean colour of everything seen
    (materials of LEAVE apart), the front and side coverage (and its sample size)."""
    keep = np.array([m != 'Street Wire' for m in lv['mats']], bool)
    solid = dict(tris=lv['tris'][keep], cols=lv['cols'][keep], mats=lv['mats'][keep])
    acc, cover = {}, {}
    for view in VIEWS:
        which, step = _draw(solid, box, view)
        if view in ('front', 'left'):
            wire = _draw(dict(tris=lv['tris'][~keep]), box, view)[0] >= 0
            cover[view] = (np.where(which >= 0, 1.0, WIRE * wire), step)
        hit = which[which >= 0]
        for m in set(solid['mats'][hit]):
            sel = hit[solid['mats'][hit] == m]
            s = acc.setdefault(m, [0.0, np.zeros(3)])
            s[0] += len(sel) * step * step                         # seen area: each view counts as a camera sees it
            s[1] += solid['cols'][sel].sum(axis=0) * step * step
    mats = {m: (n, c / max(n, 1e-12)) for m, (n, c) in acc.items()}
    n = sum(v[0] for m, v in mats.items() if m not in LEAVE)
    mean = sum((v[0] * v[1] for m, v in mats.items() if m not in LEAVE), np.zeros(3)) / max(n, 1e-12)
    return dict(mats=mats, n=n, all=sum(v[0] for v in mats.values()), mean=mean, cover=cover)


def match(near, ob):
    if near is None or ob is None:
        return
    a, b = from_object(near), from_object(ob)
    box = _box(a)
    want, have, k = seen(a, box)['mats'], seen(b, box)['mats'], {}
    for m, (_, c) in have.items():
        if m in LEAVE or m not in want:
            continue
        t = want[m][1]
        r = wear.lum(t) / max(1e-6, wear.lum(c))
        if MATCH[0] <= r <= MATCH[1] and np.max(np.abs(_hue(t) - _hue(c))) <= MATCH[2]:
            k[m] = np.asarray(t) / np.maximum(np.asarray(c), 1e-6)
    wear.match(ob, k)


def _closed(f, r):
    """The covered samples with gaps under 2 r samples filled (a dilation then an erosion, r steps each)."""
    g = np.pad(f > 0, r + 1)
    for op in (np.logical_or, np.logical_and):
        for _ in range(r):
            p = np.pad(g, 1, constant_values=op is np.logical_and)
            n = g.copy()
            for i in range(3):
                for j in range(3):
                    n = op(n, p[i:i + g.shape[0], j:j + g.shape[1]])
            g = n
    return g[r + 1:-r - 1, r + 1:-r - 1]


def compare(near, lv, lod, skip=()):
    """The differences past the limits, and the figures: (problems, {lum, hue, sil}). skip: silhouette views to leave
    out (a unit piece's view along the axis code scales it on)."""
    box = _box(near)
    a, b = seen(near, box), seen(lv, box)
    bad = []
    for m in sorted((set(a['mats']) | set(b['mats'])) - LEAVE):
        sn, sl = a['mats'].get(m, (0,))[0] / max(a['all'], 1e-12), b['mats'].get(m, (0,))[0] / max(b['all'], 1e-12)
        if max(sn, sl) < SHARE:
            continue
        if min(sn, sl) < SHARE / 4:
            bad.append(f'{m}: {sn:.0%} of what the near level shows, {sl:.0%} of the {lod} level')
            continue
        r = wear.lum(b['mats'][m][1]) / max(1e-6, wear.lum(a['mats'][m][1]))
        h = float(np.max(np.abs(_hue(b['mats'][m][1]) - _hue(a['mats'][m][1]))))
        if abs(r - 1) > LUM or h > HUE:
            bad.append(f'{m}: lightness x{r:.2f}, hue {h:.3f} against the near level')
    r = wear.lum(b['mean']) / max(1e-6, wear.lum(a['mean']))
    h = float(np.max(np.abs(_hue(b['mean']) - _hue(a['mean']))))
    if min(a['n'], b['n']) > 0 and (abs(r - 1) > MEAN_LUM[lod] or h > HUE):
        bad.append(f'mean colour: lightness x{r:.2f}, hue {h:.3f} against the near level')
    sil, big = {}, max(c.sum() * step ** 2 for c, step in a['cover'].values())
    for view in ('front', 'left'):
        (p, step), (q, _) = a['cover'][view], b['cover'][view]
        if view in skip or p.sum() * step ** 2 < 0.05 * big:
            continue
        k = max(1, min(SAMPLES // 8, round(CLOSE / step)))
        op, oq = _closed(p, k), _closed(q, k)
        sil[view] = (float((op & oq).sum() / max(1, (op | oq).sum())), float(q.sum() / max(1e-9, p.sum())))
    for view, (o, d) in sil.items():
        if o < OUTLINE[lod] or not 1 / DENSITY[lod] <= d <= DENSITY[lod]:
            bad.append(f'{view} silhouette: outline overlap {o:.2f} (at least {OUTLINE[lod]}), covered area x{d:.2f} '
                       f'(within x{DENSITY[lod]})')
    return bad, dict(lum=round(r, 3), hue=round(h, 3), sil={v: [round(o, 2), round(d, 2)] for v, (o, d) in sil.items()})
