"""The wall kit's textures (wall_kit.py calls them; each starts from an empty Blender file).

  bake_wall(out)      the fluted retaining-wall face: a high-poly tile (height_field() as a 4 mm displaced grid,
                      2.1 M triangles) baked in Cycles onto a 6 x 3 m plane: tangent-space normals (OpenGL, +Y up) and
                      ambient occlusion; returns them as arrays (rows top-down)
  paint_wall(out, nor, ao)   wall-face_diff / _nor / _arm.jpg, 1024 x 512, ONE tile that repeats both ways
  paint_paving(out)   wall-paving_diff / _nor / _arm.jpg, 512 x 512, one 3 x 3 m tile of slope paving, repeats both ways
  chainlink(out)      chainlink.png, 128 x 128 RGBA: one diamond of black vinyl-coated 50 mm chain link, repeats
  stain()             the water streak (RGBA array, 0.6 x 4 m) for the cards atlas (wall_vines.py writes the atlas)

The wall tile, in metres (u along the wall, v up; both wrap):
  plain band      v 0.0125 .. 0.70, all along: the pour line (a 25 x 15 mm reveal) runs at v = 0, under it
  flutes          u 0.35 .. 5.65, v 0.70 .. 2.96: 53 flutes at 100 mm, 40 mm deep (35 mm rib top, 20 mm flanks,
                  25 mm valley floor), running out at 45 degrees at their ends
  plain column    u -0.35 .. 0.35 (wrapping), the full height: where a pilaster stands; the panel joint (a 16 x 12 mm
                  V) is at u = 0, hidden by the pilaster where there is one
  BAND            the rectangle the plain pieces (pilaster, coping, parapet, drain apron) take their concrete from
ARM packing as the roadside sheet: R occlusion, G roughness, B metalness.
"""
import math
import os

import bpy
import numpy as np

from geo import Region
import sheet as SH

TILE = (6.0, 3.0)
FLUTE = dict(u0=0.35, u1=5.65, v0=0.70, v1=2.96, pitch=0.10, depth=0.040, valley=0.025, flank=0.020)
POUR = dict(half=0.0125, depth=0.015, slope=0.006)
JOINT = dict(half=0.008, depth=0.012)
BAND = (0.03, 0.68)                     # plain concrete, v metres in the tile (above the pour line, below the flutes)
WALL_PX = (1024, 512)
PAVE_M, PAVE_PX = 3.0, 512
PAVE_JOINT = 1.5                        # tooled joints in a 1.5 m grid
LINK = dict(d=0.0707, wire=0.0038, px=128)   # one diamond (50 mm mesh: the diagonal is 50 * sqrt 2), 9 gauge wire
STAIN_M, STAIN_PX = (0.6, 4.0), (64, 512)
STEP = 0.004                            # the high-poly grid


def height_field(U, V):
    """The wall face's relief in metres (0 = the face plane, negative = recessed) at U, V metres (any range)."""
    u, v = U % TILE[0], V % TILE[1]
    f = FLUTE
    t = ((u - f['u0']) / f['pitch']) % 1.0
    r = np.abs(t - 0.5) * f['pitch']                                       # from the valley's middle
    prof = np.clip((f['valley'] / 2 + f['flank'] - r) / f['flank'], 0, 1)
    edge = np.minimum(np.minimum(u - f['u0'], f['u1'] - u), np.minimum(v - f['v0'], f['v1'] - v))
    flutes = -f['depth'] * np.minimum(prof, np.clip(edge / f['depth'], 0, 1))
    dv = np.minimum(v, TILE[1] - v)
    pour = -POUR['depth'] * np.clip((POUR['half'] - dv) / POUR['slope'], 0, 1)
    du = np.minimum(u, TILE[0] - u)
    joint = -JOINT['depth'] * np.clip((JOINT['half'] - du) / JOINT['half'], 0, 1)
    return np.minimum(np.minimum(flutes, pour), joint)


# ---------------------------------------------------------------- the bake
def _grid_mesh(name, X, Y, Z, uv=None):
    ny, nx = X.shape
    verts = np.stack([X, Y, Z], -1).reshape(-1, 3).astype(np.float32)
    a = (np.arange(ny - 1)[:, None] * nx + np.arange(nx - 1)[None, :]).ravel()
    quads = np.stack([a, a + 1, a + 1 + nx, a + nx], -1).astype(np.int32)
    me = bpy.data.meshes.new(name)
    me.vertices.add(len(verts))
    me.vertices.foreach_set('co', verts.ravel())
    me.loops.add(quads.size)
    me.loops.foreach_set('vertex_index', quads.ravel())
    me.polygons.add(len(quads))
    me.polygons.foreach_set('loop_start', np.arange(0, quads.size, 4, dtype=np.int32))
    me.update(calc_edges=True)
    if uv is not None:
        lay = me.uv_layers.new(name='UVMap')
        lay.data.foreach_set('uv', uv(verts[quads.ravel()]).astype(np.float32).ravel())
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    return ob


def _bake_target(ob, img):
    m = bpy.data.materials.new('bake')
    n = m.node_tree.nodes.new('ShaderNodeTexImage')
    n.image = img
    m.node_tree.nodes.active = n
    ob.data.materials.append(m)


def _pixels(img):
    w, h = img.size
    a = np.empty(w * h * 4, np.float32)
    img.pixels.foreach_get(a)
    return a.reshape(h, w, 4)[::-1, :, :3]                  # rows top-down


def bake_wall(out, samples=48):
    """The high-poly tile (with 0.2 m of its neighbours round it, so occlusion wraps) baked onto the tile's plane."""
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'
    sc.cycles.device = 'CPU'
    sc.cycles.samples = samples
    sc.world = bpy.data.worlds.new('w')
    sc.world.light_settings.distance = 0.10                  # occlusion within 10 cm: the flutes, grooves, joints
    xs = np.arange(-0.2, TILE[0] + 0.2 + 1e-9, STEP)
    ys = np.arange(-0.2, TILE[1] + 0.2 + 1e-9, STEP)
    X, Y = np.meshgrid(xs, ys)
    high = _grid_mesh('wall_high', X, Y, height_field(X, Y), uv=lambda p: p[:, :2] / np.array(TILE))
    high.data.shade_smooth()
    low = _grid_mesh('wall_low', *np.meshgrid([0.0, TILE[0]], [0.0, TILE[1]]), np.zeros((2, 2)),
                     uv=lambda p: p[:, :2] / np.array(TILE))
    imgs = {}
    for k in ('nor', 'ao'):
        imgs[k] = bpy.data.images.new(f'wall_{k}', *WALL_PX, float_buffer=True)
        imgs[k].colorspace_settings.name = 'Non-Color'
    _bake_target(low, imgs['nor'])
    _bake_target(high, imgs['ao'])
    for o in sc.objects:
        o.select_set(o is high)
    bpy.context.view_layer.objects.active = low
    high.select_set(True)
    bpy.ops.object.bake(type='NORMAL', normal_space='TANGENT', use_selected_to_active=True, cage_extrusion=0.06,
                        max_ray_distance=0.2, margin=0)
    bpy.data.objects.remove(low)                             # it lies on the face: it would occlude everything
    high.select_set(True)
    bpy.context.view_layer.objects.active = high
    bpy.ops.object.bake(type='AO', margin=0)                 # on the high mesh itself, with its own uvs
    nor, ao = _pixels(imgs['nor']), _pixels(imgs['ao'])[..., 0]
    bpy.context.preferences.filepaths.save_version = 0
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(out, 'wall-face-high.blend'), compress=True)
    return nor, ao


# ---------------------------------------------------------------- painting
def ramp(a, lo, hi):
    return np.clip((a - lo) / (hi - lo), 0.0, 1.0)


def _canvas(w, h, um, vm):
    reg = Region(0, 0, w, h, um, vm, periodic=True)
    reg.tile = True                                          # wrap along u too (the region is the whole picture)
    return SH.Canvas(reg)


def _blend_normals(base, c):
    """The baked normals with the canvas's fine relief (pores, bug holes) added on (both as 0..1 colours)."""
    a, b = base * 2 - 1, c.normal(True) * 2 - 1
    n = np.dstack([a[..., 0] + b[..., 0], a[..., 1] + b[..., 1], a[..., 2] * b[..., 2]])
    return n / np.linalg.norm(n, axis=2, keepdims=True) * 0.5 + 0.5


def _write(out, stem, c, nor, q=SH.QUALITY):
    paths = {}
    arm = np.dstack([c.ao, np.clip(c.rough, 0.05, 1), np.clip(c.metal, 0, 1)])
    for k, a in (('diff', c.col), ('nor', nor), ('arm', arm)):
        paths[k] = os.path.join(out, f'{stem}_{k}.jpg')
        SH._save(a, paths[k], q[k])
    return paths


def paint_wall(out, nor, ao):
    """Base colour and roughness over the baked relief: cast concrete, warm grey, the flutes darker in their valleys,
    water run down the valleys, lime leached under the pour line, the plain band smoother than the liner."""
    c = _canvas(*WALL_PX, *TILE)
    SH._concrete(c, 1500, (0.64, 0.61, 0.56))
    h = height_field(c.X, c.Y)
    flute = ramp(-h, 0.004, 0.03) * (c.Y > 0.6)               # in a valley or on a flank
    liner = (c.X % TILE[0] > FLUTE['u0']) & (c.X % TILE[0] < FLUTE['u1']) & (c.Y > FLUTE['v0']) & (c.Y < FLUTE['v1'])
    c.shade(1 + 0.03 * c.noise(1.2, 1501))                   # pour-to-pour tone, kept low (no blotches)
    c.shade(0.74 + 0.26 * ao ** 1.4)
    c.lay(flute * ramp(c.noise(0.05, 1502, sy=18), -0.2, 1.6), (0.40, 0.38, 0.34), 0.45, rough=0.93)     # runs
    c.lay(liner * ramp(c.noise(0.4, 1503), 1.0, 2.2), (0.76, 0.75, 0.71), 0.25)                          # bloom
    below = TILE[1] - c.Y                                                                                  # under v = 3
    under = ramp(below, 0.0125, 0.03) * (1 - ramp(below, 0.03, 0.42))                                     # leach
    c.lay(under * ramp(c.noise(0.03, 1504, sy=14), 0.4, 1.8), (0.80, 0.79, 0.75), 0.5, rough=0.95)
    c.lay(ramp(-h, 0.006, 0.013) * (np.minimum(c.Y, TILE[1] - c.Y) < 0.02), (0.30, 0.29, 0.27), 0.6)   # pour reveal
    c.rough[:] = np.where(liner, 0.90, 0.82) + 0.04 * c.noise(0.3, 1505)
    c.ao[:] = 0.35 + 0.65 * ao
    return _write(out, 'wall-face', c, _blend_normals(nor, c))


def paint_paving(out):
    """Slope paving: cast concrete in 1.5 m bays with tooled joints, a broom finish across the slope, red clay
    washed down from above and collected along the joints, a few hairline cracks."""
    c = _canvas(PAVE_PX, PAVE_PX, PAVE_M, PAVE_M)
    SH._concrete(c, 1600, (0.58, 0.56, 0.52))
    broom = c.noise(0.004, 1601, beta=0.8, sx=40)
    c.shade(1 + 0.05 * broom)
    c.hgt += 0.0006 * broom
    d = np.minimum(np.abs((c.X + PAVE_JOINT / 2) % PAVE_JOINT - PAVE_JOINT / 2),
                   np.abs((c.Y + PAVE_JOINT / 2) % PAVE_JOINT - PAVE_JOINT / 2))
    joint = 1 - ramp(d, 0.004, 0.009)
    c.lay(joint, (0.25, 0.23, 0.21), 0.8, ao=0.45, height=-0.008)
    c.lay((1 - ramp(d, 0.0, 0.06)) * ramp(c.noise(0.1, 1602), -0.5, 1.5), (0.48, 0.33, 0.23), 0.55)   # clay in joints
    c.lay(ramp(c.noise(0.06, 1603, sy=8), 0.5, 2.0), (0.52, 0.38, 0.28), 0.35, rough=0.9)               # clay wash
    c.lay(ramp(c.noise(0.6, 1604), 0.8, 2.0), (0.40, 0.39, 0.35), 0.3)                                  # damp patches
    crack = np.abs(c.noise(0.25, 1605, beta=2.8)) < 0.025
    c.lay(crack * (c.noise(0.8, 1606) > 0.6), (0.20, 0.19, 0.18), 0.8, height=-0.002, ao=0.6)
    c.rough[:] = 0.88 + 0.04 * c.noise(0.2, 1607)
    return _write(out, 'wall-paving', c, c.normal(True))


def _save_rgba(a, path, quality=90):
    """a: rows top-down, RGBA 0..1, straight alpha."""
    h, w, _ = a.shape
    img = bpy.data.images.new(os.path.basename(path), w, h, alpha=True)
    img.pixels.foreach_set(np.clip(a[::-1], 0, 1).astype(np.float32).ravel())
    img.filepath_raw = path
    img.file_format = 'WEBP' if path.endswith('.webp') else 'PNG'
    img.save(quality=quality)
    bpy.data.images.remove(img)


def chainlink(out):
    """One diamond of the mesh: two families of round wires on the diagonals, black vinyl over steel, the crossing
    wire passing over. The alpha is the wire's cover, so the mip chain averages to an even 15 % tint."""
    n, d, wr = LINK['px'], LINK['d'], LINK['wire'] / 2
    s = (np.arange(n) + 0.5) / n * d
    X, Y = np.meshgrid(s, s[::-1])
    fam = []
    for sgn in (1, -1):
        r = np.abs(((X + sgn * Y) / math.sqrt(2)) % (d / math.sqrt(2)) - d / math.sqrt(2) / 2)   # across the family
        fam.append((np.clip((wr - r) / (d / n) + 0.5, 0, 1), np.sqrt(np.clip(1 - (r / wr) ** 2, 0, 1))))
    (c0, l0), (c1, l1) = fam
    first_up = (np.floor(X / d) + np.floor(Y / d)) % 2 == 0        # which wire is over at a crossing, alternating
    cover = np.maximum(c0, c1)
    shade = np.where(first_up, np.where(c0 > 0, l0, l1), np.where(c1 > 0, l1, l0))
    rgb = (0.035 + 0.10 * shade)[..., None] * np.array([1.0, 1.04, 1.0])
    a = np.dstack([rgb, cover])
    path = os.path.join(out, 'chainlink.png')
    _save_rgba(a, path)
    return path, float(cover.mean())


def stain():
    """A water streak down the face (0.6 m across, 4 m down; RGBA rows top-down): dark at the source, fingers of
    different lengths, a green tinge where it stays damp."""
    w, h = STAIN_PX
    c = _canvas(w, h, *STAIN_M)
    x = c.X - STAIN_M[0] / 2
    down = STAIN_M[1] - c.Y                                  # metres below the source
    fingers = c.noise(0.05, 1700, sy=30)
    reach = 1.2 + 2.6 * ramp(c.noise(0.15, 1701, sy=40), -1.5, 1.5)   # how far each finger runs
    across = np.exp(-(x / (0.10 + 0.05 * down / STAIN_M[1])) ** 2)
    a = across * ramp(fingers, -0.8, 0.9) * (1 - ramp(down, 0.2, 1) * ramp(down / reach, 0.6, 1.0))
    a = np.clip(a * (0.85 - 0.25 * down / STAIN_M[1]), 0, 0.8)
    a *= ramp(down, 0.0, 0.05) * ramp(STAIN_M[0] / 2 - np.abs(x), 0.0, 0.05) * ramp(c.Y, 0.0, 0.2)
    damp = ramp(1.2 - down, 0, 1.2)
    rgb = np.array([0.13, 0.12, 0.10]) * (1 - damp[..., None]) + np.array([0.12, 0.15, 0.08]) * damp[..., None]
    rgb = rgb * (1 + 0.15 * c.noise(0.03, 1702))[..., None]
    return np.dstack([rgb, a])
