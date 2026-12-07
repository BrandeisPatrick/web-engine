"""Vines over the top of the wall, modelled as geometry and rendered into cards (as vegetation/leaf_cards.py renders
the twig cards) for the cards atlas wall-cards.webp (1024 x 1024, RGBA; wall_kit.py adds the blended marks).

  render_cards(out)   three curtains, each built in an empty scene and rendered orthographic (EEVEE, transparent
                      film, a white sky and a soft sun from above), 320 px a metre, then fitted into its cell;
                      returns the three cells as RGBA arrays (rows top-down)

A card's picture is 3.0 m across and 3.5 m down, the card unfolded: the top 0.5 m is the mass lying on the coping,
SEEN FROM ABOVE (leaves flat, turned every way, the runners crossing the coping); the card folds at CREST, and below
it the curtain hangs as far as the card's drop, seen from the front (leaves tip down). Card frame while modelling:
x across 0..3, z up with the crest at z = 0, the camera on -y looking +y.

  vine-a   kudzu, a heavy drape: a blanket of broad three-part leaves (leaflets 12 to 19 cm, the side ones lobed)
           two leaves deep over the top 1.2 to 2.2 m, runners below it to 3.0 m
  vine-b   English ivy, to 2.25 m (five-lobed leaves 4 to 7 cm, dark and glossy)
  vine-c   young kudzu runners and some ivy, sparse strands to 1.5 m
Colour is near albedo (the engine lights the card again): only leaf-over-leaf shading is baked in.
"""
import math
import os
import random

import bpy
import numpy as np
from mathutils import Matrix, Vector

ATLAS = (1024, 1024)
CELL = (320, 480)                        # a card's cell, at x = 320 * k, y = 0
CARD_M = (3.0, 3.5)
CREST = 0.5                              # metres from the cell's top to the fold over the coping's front edge
PPM = 320                                # render pixels per metre
MARGIN = dict(kudzu=0.34, ivy=0.14)     # a stem keeps this far inside its card's sides: no leaf is cut by them
TONE = 0.80                              # the cards' colours against the render's: leaves sit darker than concrete
CARDS = (
    dict(name='vine-a', drop=3.0, kinds=('kudzu',), strands=14, seed=11, drape=(1.2, 2.2), belly=0.22),
    dict(name='vine-b', drop=2.25, kinds=('ivy',), strands=26, seed=23, belly=0.09),
    dict(name='vine-c', drop=1.5, kinds=('kudzu', 'ivy', 'kudzu'), strands=11, seed=37, belly=0.12),
)
KUDZU = dict(size=(0.12, 0.19), every=0.045, colors=[(0.30, 0.45, 0.15), (0.35, 0.50, 0.17), (0.26, 0.40, 0.13),
                                                    (0.40, 0.54, 0.20)],
             odd=(0.60, 0.56, 0.22), stem=(0.33, 0.30, 0.18), stem_r=0.006, rough=0.6)
IVY = dict(size=(0.04, 0.07), every=0.05, colors=[(0.13, 0.25, 0.09), (0.16, 0.29, 0.10), (0.11, 0.21, 0.08)],
           odd=(0.36, 0.20, 0.12), stem=(0.28, 0.23, 0.17), stem_r=0.003, rough=0.38)
SPECIES = dict(kudzu=KUDZU, ivy=IVY)
lin = lambda c: tuple(x ** 2.2 for x in c)


_LOBED = [(0.24, 0.05), (0.46, 0.28), (0.50, 0.44), (0.35, 0.55), (0.33, 0.70), (0.15, 0.90)]   # a notch at 0.55
_PLAIN = [(0.20, 0.07), (0.36, 0.30), (0.34, 0.55), (0.22, 0.78), (0.09, 0.93)]


def _kudzu(side):
    """A kudzu leaflet's outline as a ring of (across, along), along 0 (base) .. 1 (tip): broad, nearly as wide as
    long. side 0: the end leaflet, lobed both sides; +1 / -1: a side leaflet, lobed on its outer side only."""
    right, left = (_LOBED if side >= 0 else _PLAIN), (_LOBED if side <= 0 else _PLAIN)
    return [(0.0, 0.0)] + right + [(0.0, 1.0)] + [(-x, y) for x, y in reversed(left)]


def _ivy(n=20):
    """An ivy leaf's outline as polar points about the petiole's end: five lobes, the middle one longest."""
    lobes = ((0.0, 1.0), (0.95, 0.78), (-0.95, 0.78), (1.85, 0.52), (-1.85, 0.52))
    out = []
    for i in range(n + 1):
        a = -2.6 + 5.2 * i / n
        r = 0.32 + max(k * math.exp(-((a - c) / 0.38) ** 2) for c, k in lobes)
        out.append((r * math.sin(a), 0.18 + r * math.cos(a)))
    return out


class Leaves:
    """Every leaf of a card in one mesh, with a colour per leaf (a colour attribute)."""

    def __init__(self):
        self.v, self.f, self.c = [], [], []

    def leaf(self, at, along, normal, size, shape, rgb):
        """A fan from the leaf's middle, cupped along its midrib; along: base to tip; normal: its face."""
        along = along.normalized()
        across = normal.cross(along).normalized()
        nrm = along.cross(across).normalized()
        if nrm.dot(normal) < 0:
            nrm = -nrm
        ring = []
        for x, y in shape:
            ring.append(at + across * (x * size) + along * (y * size) + nrm * (0.15 * size * (abs(x) * 1.6) ** 2))
        mid = at + along * (0.45 * size) - nrm * 0.02 * size
        base = len(self.v)
        self.v += [mid] + ring
        k = len(ring)
        for i in range(k - 1):
            self.f.append((base, base + 1 + i, base + 2 + i))
        self.f.append((base, base + k, base + 1))
        self.c += [tuple(c * 1.18 for c in rgb)] + [rgb] * k            # paler along the midrib

    def object(self, name, rough):
        me = bpy.data.meshes.new(name)
        me.from_pydata([tuple(p) for p in self.v], [], self.f)
        col = me.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT')
        col.data.foreach_set('color', np.array([(*lin(c), 1.0) for c in self.c], np.float32).ravel())
        m = bpy.data.materials.new(name)
        nt = m.node_tree
        b = nt.nodes['Principled BSDF']
        at = nt.nodes.new('ShaderNodeAttribute')
        at.attribute_name = 'Col'
        nt.links.new(at.outputs['Color'], b.inputs['Base Color'])
        b.inputs['Roughness'].default_value = rough
        me.materials.append(m)
        ob = bpy.data.objects.new(name, me)
        bpy.context.scene.collection.objects.link(ob)
        return ob


def _stem(points, r, rgb, name):
    cu = bpy.data.curves.new(name, 'CURVE')
    cu.dimensions, cu.bevel_depth, cu.bevel_resolution = '3D', r, 1
    sp = cu.splines.new('POLY')
    sp.points.add(len(points) - 1)
    for p, q in zip(sp.points, points):
        p.co = (*q, 1)
    m = bpy.data.materials.new(name)
    m.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (*lin(rgb), 1)
    cu.materials.append(m)
    ob = bpy.data.objects.new(name, cu)
    bpy.context.scene.collection.objects.link(ob)


def _place_leaf(L, kind, sp, rnd, at, hang, scale=1.0, shade=1.0):
    """One leaf (kudzu: three leaflets) at `at`; hang: 1 on the curtain (tips down), 0 in the mass on top (seen
    from above: turned every way). shade darkens it (the leaves underneath)."""
    size = rnd.uniform(*sp['size']) * scale
    rgb = sp['odd'] if rnd.random() < 0.05 else rnd.choice(sp['colors'])
    rgb = tuple(min(1, c * rnd.uniform(0.85, 1.15) * shade) for c in rgb)
    a = rnd.gauss(math.pi, 0.7) if hang else rnd.uniform(0, 2 * math.pi)          # pi: the tip points down
    along = Vector((math.sin(a), 0, math.cos(a)))
    normal = Vector((rnd.gauss(0, 0.35), -1, rnd.gauss(0.25, 0.3))).normalized()
    if kind == 'ivy':
        L.leaf(at, along, normal, size, _ivy(), rgb)
        return
    pet = at + along * 0.25 * size
    for turn, k, side in ((0.0, 1.0, 0), (1.25, 0.85, 1), (-1.25, 0.85, -1)):     # the end and the side leaflets
        d = along.copy()
        d.rotate(Matrix.Rotation(turn, 3, normal))
        L.leaf(pet + d * (0.22 if side == 0 else 0.05) * size, d, normal, size * k, _kudzu(side), rgb)


def _drape(leaves, card, rnd):
    """Kudzu's blanket: leaves on a jittered grid from the back of the coping down to a ragged lower edge, a dark
    layer underneath so the gaps show leaves in shade, not the wall."""
    sp, (lo, hi) = KUDZU, card['drape']
    edge = [rnd.uniform(lo, hi) for _ in range(8)]                                # the lower edge, every 0.43 m
    step = 0.115
    for layer, (shade, y) in enumerate(((0.5, 0.05), (1.0, -0.05))):
        z = CREST - 0.03
        while z > -hi:
            x = MARGIN['kudzu'] + rnd.random() * step
            while x < 3.0 - MARGIN['kudzu']:
                k = min(6, int(x / 0.43))
                bottom = edge[k] + (edge[k + 1] - edge[k]) * (x / 0.43 - k)
                ends = min(1.0, (min(x, 3.0 - x) - MARGIN['kudzu']) / 0.6)        # thin and short toward the card's ends
                if z > -bottom * (0.2 + 0.8 * ends) and rnd.random() < 0.3 + 0.7 * ends:
                    at = Vector((x + rnd.gauss(0, 0.03), y - rnd.random() * 0.06, z + rnd.gauss(0, 0.03)))
                    _place_leaf(leaves, 'kudzu', sp, rnd, at, z < 0, 1.0 if layer else 1.1, shade)
                x += step * rnd.uniform(0.8, 1.2)
            z -= step * 0.9


def build_card(card):
    rnd = random.Random(card['seed'])
    leaves = {k: Leaves() for k in SPECIES}
    drop = card['drop']
    if 'drape' in card:
        _drape(leaves['kudzu'], card, rnd)
    for i in range(card['strands']):
        kind = card['kinds'][i % len(card['kinds'])]
        sp = SPECIES[kind]
        m = MARGIN[kind]
        x = m + 0.1 + (2.8 - 2 * m) * (i + rnd.random()) / card['strands']
        length = drop * (1.0 if rnd.random() < 0.35 else rnd.uniform(0.35, 0.95)) - 0.1
        pts, z, y, dx = [], CREST - 0.05, -0.02, 0.0
        while z > -length:
            pts.append((x, y, z))
            dx = 0.7 * dx + rnd.gauss(0, 0.02)
            x = min(3.0 - m, max(m, x + dx))
            y = -0.02 - 0.03 * rnd.random()
            z -= 0.06
        _stem(pts, sp['stem_r'], sp['stem'], f'stem{i}')
        for k, (px, py, pz) in enumerate(pts):                  # leaves along it, alternate sides, fewer to the end
            if rnd.random() > sp['every'] / 0.06 * (1 - 0.35 * max(0, -pz) / drop):
                continue
            side = 1 if k % 2 else -1
            at = Vector((px + side * rnd.uniform(0.02, 0.07), py - rnd.uniform(0.0, 0.05), pz))
            _place_leaf(leaves[kind], kind, sp, rnd, at, 1, 1.0 - 0.45 * max(0.0, -pz) / length)   # young at the tip
    for k in range(0 if 'drape' in card else int(780 * (0.6 if drop < 2 else 1.0))):   # the mass over the coping
        kind = rnd.choice(card['kinds'])
        x = rnd.uniform(MARGIN[kind], 3.0 - MARGIN[kind])
        z = rnd.uniform(-0.15, CREST - 0.03) if abs(x - 1.5) < 1.3 or rnd.random() < 0.4 else rnd.uniform(0, 0.2)
        _place_leaf(leaves[kind], kind, SPECIES[kind], rnd, Vector((x, -rnd.uniform(0.0, 0.08), z)), 0)
    for k, L in leaves.items():
        if L.v:
            L.object(f'leaves_{k}', SPECIES[k]['rough'])


def _render(path):
    sc = bpy.context.scene
    sc.render.engine = 'BLENDER_EEVEE'
    sc.render.resolution_x, sc.render.resolution_y = int(CARD_M[0] * PPM), int(CARD_M[1] * PPM)
    sc.render.film_transparent = True
    sc.render.image_settings.file_format = 'PNG'
    sc.render.image_settings.color_mode = 'RGBA'
    sc.view_settings.view_transform = 'Standard'
    sc.eevee.taa_render_samples = 32
    w = bpy.data.worlds.new('sky')
    w.use_nodes = True
    bg = w.node_tree.nodes['Background']
    bg.inputs['Color'].default_value = (1, 1, 1, 1)
    bg.inputs['Strength'].default_value = 0.45
    sc.world = w
    sun = bpy.data.lights.new('sun', 'SUN')
    sun.energy, sun.angle = 2.4, math.radians(12)
    so = bpy.data.objects.new('sun', sun)
    so.rotation_euler = (math.radians(55), math.radians(-15), 0)                   # from above and in front
    sc.collection.objects.link(so)
    cd = bpy.data.cameras.new('cam')
    cd.type, cd.ortho_scale = 'ORTHO', max(CARD_M)
    cam = bpy.data.objects.new('cam', cd)
    cam.location = (CARD_M[0] / 2, -5.0, CREST - CARD_M[1] / 2)
    cam.rotation_euler = (math.pi / 2, 0, 0)
    sc.collection.objects.link(cam)
    sc.camera = cam
    sc.render.filepath = path
    bpy.ops.render.render(write_still=True)
    img = bpy.data.images.load(path)
    w_, h_ = img.size
    a = np.empty(w_ * h_ * 4, np.float32)
    img.pixels.foreach_get(a)
    return a.reshape(h_, w_, 4)[::-1]


def _area_matrix(n_out, n_in):
    """Box-filter weights taking n_in samples to n_out."""
    W = np.zeros((n_out, n_in), np.float32)
    s = n_in / n_out
    for i in range(n_out):
        a, b = i * s, (i + 1) * s
        for j in range(int(a), min(n_in, int(math.ceil(b)))):
            W[i, j] = min(b, j + 1) - max(a, j)
    return W / W.sum(1, keepdims=True)


def fit(a, w, h):
    """RGBA (straight alpha) to w x h: alpha-weighted box filter, then the colour bled into the clear texels so the
    mip levels do not darken the edges."""
    Wy, Wx = _area_matrix(h, a.shape[0]), _area_matrix(w, a.shape[1])
    rs = lambda c: Wy @ c @ Wx.T
    al = rs(a[..., 3])
    pre = np.dstack([rs(a[..., k] * a[..., 3]) for k in range(3)])
    rgb = pre / np.maximum(al, 1e-6)[..., None]
    known = al > 1e-3
    for _ in range(40):                                       # pull the colour outwards, a texel a pass
        if known.all():
            break
        s = np.zeros_like(rgb)
        n = np.zeros(known.shape, np.float32)
        for dy, dx in ((0, 1), (0, -1), (1, 0), (-1, 0)):
            s += np.roll(rgb * known[..., None], (dy, dx), (0, 1))
            n += np.roll(known, (dy, dx), (0, 1))
        grow = ~known & (n > 0)
        rgb[grow] = s[grow] / n[grow][:, None]
        known = known | grow
    return np.dstack([rgb, al])


def render_cards(out):
    cells = []
    for card in CARDS:
        bpy.ops.wm.read_factory_settings(use_empty=True)
        build_card(card)
        cells.append(fit(_render(os.path.join(out, f'card_{card["name"]}.png')), *CELL))
    return np.stack(cells)
