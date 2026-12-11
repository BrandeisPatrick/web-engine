"""Wear baked into the vertex colours (COLOR_0) of the near and mid levels: what the kit has instead of a texture
sheet. Per vertex, multiplied into the colour each builder gave the faces:

  occlusion   rays over the vertex's hemisphere (REACH m): parts that shade each other, the ground under a piece that
              stands on it, the wall behind a wall piece
  cavity      concave corners darker (dirt settles there)
  edge wear   convex edges and corners paler on paint, iron, timber and concrete (chipped, rubbed, sun-bleached)
  ground dirt the first 0.3 m of a piece that stands on the sidewalk darker and browner, ragged

A vertex's colour spreads over every face it bounds, so occlusion and dirt are scaled down at vertices on long edges
(a 3 m post with rings only at its ends would otherwise darken all the way up from its foot), and edge wear where the
vertex's shortest edge is longer than BAND (the corner of a plain box would otherwise turn whole faces pale and grey).

Everything is deterministic (no random state), so a rebuild gives the same file. Lenses, glass, sign faces and wire
cards are left as they are (the engine lights or paints them). The engine's `weathering` patch (MaterialPatches.js)
can add world-space breakup on top: macro mottling, chips near the camera, roughness variation.
"""
import math

import bmesh
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

SKIP = {'Street Lens', 'Street Glass', 'SignFace', 'Street Wire'}
# material: (edge colour the edge wear moves towards (linear), how far at a sharp edge)
EDGE = {'Street Paint': ((0.30, 0.29, 0.27), 0.2), 'Street Iron': ((0.10, 0.095, 0.09), 0.45),
        'Street Timber': ((0.45, 0.38, 0.28), 0.2), 'Street Concrete': ((0.62, 0.60, 0.56), 0.2),
        'Street Masonry': ((0.55, 0.48, 0.40), 0.15), 'Street Plastic': ((0.32, 0.32, 0.31), 0.1),
        'Street Galv': ((0.62, 0.63, 0.63), 0.1)}
GRIME = np.array((0.55, 0.50, 0.42))
REACH, RAYS, STRENGTH, BAND = 0.35, 24, 0.85, 0.04


def _dirs(n):
    """Cosine-weighted directions over the +z hemisphere (a golden-angle spiral: even, fixed)."""
    out = []
    for i in range(n):
        u = (i + 0.5) / n
        r, a = math.sqrt(u), i * 2.399963
        out.append((r * math.cos(a), r * math.sin(a), math.sqrt(1 - u)))
    return out


DIRS = _dirs(RAYS)


def _hash(x, y, z):
    v = math.sin(x * 12.9898 + y * 78.233 + z * 37.719) * 43758.5453
    return v - math.floor(v)


def _noise(p):
    """Smooth value noise, about 0.15 m blotches (enough for a ragged dirt line)."""
    q = [c / 0.15 for c in p]
    i = [math.floor(c) for c in q]
    f = [c - k for c, k in zip(q, i)]
    f = [t * t * (3 - 2 * t) for t in f]
    acc = 0.0
    for dx in (0, 1):
        for dy in (0, 1):
            for dz in (0, 1):
                w = (f[0] if dx else 1 - f[0]) * (f[1] if dy else 1 - f[1]) * (f[2] if dz else 1 - f[2])
                acc += w * _hash(i[0] + dx, i[1] + dy, i[2] + dz)
    return acc


def lum(c):
    return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]


def match(ob, k):
    """Scale ob's colours per material by k[material] (a number or per channel; levels.match)."""
    me = ob.data
    col = me.color_attributes['Color']
    rgba = np.empty(len(me.loops) * 4, np.float32)
    col.data.foreach_get('color', rgba)
    rgba = rgba.reshape(-1, 4)
    mats = [m.name for m in me.materials]
    for poly in me.polygons:
        f = k.get(mats[poly.material_index])
        if f is not None:
            rgba[poly.loop_start:poly.loop_start + poly.loop_total, :3] *= f
    col.data.foreach_set('color', rgba.ravel())
    me.update()


def apply(ob, kind, reach=REACH):
    """Bake occlusion, cavity, edge wear and ground dirt into ob's 'Color' attribute (Blender frame: z up; the
    ground is z = 0 for pieces that stand on it, a wall piece's wall the half-space y < 0)."""
    me = ob.data
    bm = bmesh.new()
    bm.from_mesh(me)
    bm.verts.ensure_lookup_table()
    bvh = BVHTree.FromBMesh(bm)
    ground, wall = kind in ('free', 'module', 'wall'), kind == 'wall'
    n = len(bm.verts)
    occ, edge, cav, dirt = np.zeros(n), np.zeros(n), np.zeros(n), np.zeros(n)
    for v in bm.verts:
        co, nr = v.co, v.normal
        if nr.length < 0.5:
            continue
        t = nr.orthogonal().normalized()
        b = nr.cross(t)
        o, hits = co + nr * 0.002, 0.0
        for dx, dy, dz in DIRS:
            w = t * dx + b * dy + nr * dz
            h = bvh.ray_cast(o, w, reach)
            d = h[3] if h[0] is not None and h[1].dot(w) < 0 else reach       # a back face: the vertex is buried
            if ground and w.z < -1e-4 and o.z >= -1e-4:
                d = min(d, o.z / -w.z)
            if wall and w.y < -1e-4 and o.y >= -1e-4:
                d = min(d, o.y / -w.y)
            if d < reach:
                hits += 1 - d / reach
        span = max((e.calc_length() for e in v.link_edges), default=0.0)
        f = min(1.0, max(0.25, 0.6 / span)) if span > 0 else 1.0
        occ[v.index] = hits / len(DIRS) * f
        if v.link_edges:
            c = sum((e.other_vert(v).co - co).normalized().dot(nr) for e in v.link_edges) / len(v.link_edges)
            short = min(e.calc_length() for e in v.link_edges)
            edge[v.index] = min(1.0, max(0.0, (-c - 0.15) / 0.45)) * min(1.0, max(0.1, BAND / max(short, 1e-6)))
            cav[v.index] = min(1.0, max(0.0, (c - 0.05) / 0.4))
        if ground:
            g = 1 - min(1.0, max(0.0, co.z / 0.32)) ** 0.7
            dirt[v.index] = g * (0.55 + 0.45 * _noise(co)) * f
    bm.free()
    shade = 1 - STRENGTH * np.clip(occ * 1.6, 0, 1) ** 1.2 * 0.75 - 0.18 * cav
    col = me.color_attributes['Color']
    nl = len(me.loops)
    rgba = np.empty(nl * 4, np.float32)
    col.data.foreach_get('color', rgba)
    rgba = rgba.reshape(nl, 4)
    lv = np.empty(nl, np.int64)
    me.loops.foreach_get('vertex_index', lv)
    mats = [m.name for m in me.materials]
    for poly in me.polygons:
        m = mats[poly.material_index]
        if m in SKIP:
            continue
        ec, ek = EDGE.get(m, (None, 0.0))
        for li in poly.loop_indices:
            vi = lv[li]
            c = rgba[li, :3]
            if ec is not None and edge[vi] > 0:
                c = c + (np.array(ec) - c) * ek * edge[vi]
            c = c * (1 + (GRIME - 1) * 0.45 * dirt[vi]) * shade[vi]
            rgba[li, :3] = c
    col.data.foreach_set('color', rgba.ravel())
    me.update()
