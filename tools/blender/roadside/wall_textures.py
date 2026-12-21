"""The wall kit's textures (wall_kit.py calls them; each starts from an empty Blender file).

  bake_wall(out)      the ribbed retaining-wall face: a high-poly tile (height_field() as a 4 mm displaced grid,
                      2.5 M triangles) baked in Cycles onto a 6 x 3 m plane: tangent-space normals (OpenGL, +Y up) and
                      ambient occlusion; returns them as arrays (rows top-down)
  paint_wall(out, nor, ao)   wall-face_diff.jpg (2048 x 1024), _nor.jpg and _arm.jpg (1024 x 512): ONE tile, repeats
                      both ways
  paint_trim(out)     wall-trim_diff / _nor / _arm.jpg, 1024 x 1024: a strip or a tile per trim piece (TRIM below)
  paint_paving(out)   wall-paving_diff / _nor / _arm.jpg, 512 x 512, one 3 x 3 m tile of slope paving, repeats both ways
  chainlink(out)      chainlink.png, 128 x 128 RGBA: one diamond of galvanized 50 mm chain link, repeats
  decals()            name -> RGBA array: the blended marks of DECALS for the cards atlas (wall_kit.py writes it)

The wall tile, in metres (u along the wall, v up; both wrap). Everything in it reads without sunlight: the relief's
occlusion and the weathering are in the base colour.
  plain band      v 0.02 .. 0.70, all along: five plywood form panels (lines every 1.2 m, each its own tone), a row of
                  tie holes, the drips that fall from the ribs above; the pour line (a 38 x 18 mm reveal) at v = 0
  ribs            u 0.35 .. 5.65, v 0.70 .. 2.96: 30 flat-topped ribs at 177 mm (82 mm top, 25 mm flanks, 45 mm valley,
                  38 mm deep), their arrises broken here and there, each rib its own tone and each valley its own
                  dirt; the liner's two sheets meet at v = 1.83; tie holes in the valleys; they run out at 45 degrees
  plain column    u -0.35 .. 0.35 (wrapping), the full height: where a pilaster stands (its contact shade is painted
                  beside it); the panel joint (a 16 x 12 mm V) is at u = 0
Nothing in the tile is a landmark: what differs from panel to panel is left to code (a tint per panel and lift, the
decals). ARM packing as the roadside sheet: R occlusion, G roughness, B metalness.
"""
import math
import os

import bpy
import numpy as np

from geo import GUTTER, REGIONS, Region, S
import sheet as SH
from wall_vines import ATLAS

TILE = (6.0, 3.0)
FLUTE = dict(u0=0.35, u1=5.65, v0=0.70, v1=2.96, n=30, pitch=5.3 / 30, depth=0.038, top=0.082, flank=0.025, seam=1.83)
POUR = dict(half=0.019, depth=0.018, slope=0.010)
JOINT = dict(half=0.008, depth=0.012)
FORM = 1.2                              # plywood form panels in the plain band: lines at u = 0.6 + 1.2 k
WALL_PX = (2048, 1024)
PAVE_M, PAVE_PX = 3.0, 512
PAVE_JOINT = 1.5                        # tooled joints in a 1.5 m grid
PAVE_WEEPS = ((0.75, 2.05), (2.25, 0.55))   # weep pipes (metres along, up the slope), one in every other bay
LINK = dict(d=0.0707, wire=0.0055, px=128)   # one diamond (50 mm mesh: the diagonal is 50 * sqrt 2); the wire is drawn
#                                              bolder than 9 gauge so the fabric still reads at a glance from below
STEP = 0.004                            # the high-poly grid
# sRGB values. CAST: clean cast concrete, albedo 0.36
CAST, SOOT, LIME, MOSS = (0.635, 0.62, 0.59), (0.235, 0.235, 0.21), (0.80, 0.79, 0.75), (0.24, 0.29, 0.16)
CLAY = (0.50, 0.34, 0.23)               # Georgia's red earth, washed down from the top


def _ties():
    """Form-tie holes: (u, v, open, the length of its rust weep or 0). One row in the band, two rows in valleys."""
    f, out, k = FLUTE, [], 0
    spots = [(0.9 + 0.6 * i, 0.36) for i in range(8)]
    spots += [(f['u0'] + j * f['pitch'], v) for v, js in ((1.22, (3, 8, 13, 18, 23, 28)), (2.42, (5, 10, 15, 20, 25)))
              for j in js]
    for u, v in spots:
        k = (k * 5 + 7) % 19
        out.append((u, v, k % 3 != 0, (0.0, 0.0, 0.22, 0.0, 0.45, 0.0, 0.3)[k % 7] if k % 3 else 0.0))
    return out


TIES = _ties()
_NOISE = {}


def _tile_noise(size, seed, sy=1.0):
    """Fractal noise on the STEP grid that repeats over the tile (unit variance); read it with _at()."""
    if (size, seed, sy) not in _NOISE:
        nu, nv = round(TILE[0] / STEP), round(TILE[1] / STEP)
        f = np.maximum(np.hypot(np.fft.fftfreq(nu, STEP)[None, :], np.fft.fftfreq(nv, STEP)[:, None] * sy) * size, 1e-9)
        n = np.fft.ifft2(np.where(f < 1, f * f, f ** -1.2)
                         * np.exp(2j * np.pi * np.random.default_rng(seed).random((nv, nu)))).real
        _NOISE[size, seed, sy] = (n / n.std()).astype(np.float32)
    return _NOISE[size, seed, sy]


def _at(n, u, v):
    return n[np.floor(v / STEP).astype(int) % n.shape[0], np.floor(u / STEP).astype(int) % n.shape[1]]


def ramp(a, lo, hi):
    return np.clip((a - lo) / (hi - lo), 0.0, 1.0)


def _ribs(u, v):
    """Where a point is among the ribs: t (ribs along, the valleys on whole numbers), the distance inside the
    liner's edge (negative: outside), the rib's section there (1 on its top, 0 in the valley) and how much of
    it a broken arris took away."""
    f = FLUTE
    t = (u - np.where(v > f['seam'], 0.004, 0.0) - f['u0']) / f['pitch']       # the upper sheet a little out of line
    edge = np.minimum(np.minimum(u - f['u0'], f['u1'] - u), np.minimum(v - f['v0'], f['v1'] - v))
    x = np.abs(t - np.floor(t) - 0.5) * f['pitch']                             # from the rib's middle
    bite = 0.020 * ramp(_at(_tile_noise(0.09, 21, 0.45), u, v), 1.25, 2.4)   # few breaks, each a hand long
    whole = np.clip((f['top'] / 2 + f['flank'] - x) / f['flank'], 0, 1)
    rib = np.clip((f['top'] / 2 - bite + f['flank'] - x) / f['flank'], 0, 1)
    return t, edge, rib, whole - rib


def height_field(U, V):
    """The wall face's relief in metres (0 = the face plane, negative = recessed) at U, V metres (any range)."""
    u, v = U % TILE[0], V % TILE[1]
    f = FLUTE
    _, edge, rib, _ = _ribs(u, v)
    spall = 0.005 * ramp(_at(_tile_noise(0.05, 22), u, v), 1.3, 2.4) * rib   # shallow breaks in a rib's top
    relief = -f['depth'] * np.minimum(1 - rib, np.clip(edge / f['depth'], 0, 1)) - spall * (edge > 0)
    relief -= 0.004 * np.clip(1 - np.abs(v - f['seam']) / 0.004, 0, 1) * (edge > 0)
    dv = np.minimum(v, TILE[1] - v)
    pour = -POUR['depth'] * np.clip((POUR['half'] - dv) / POUR['slope'], 0, 1)
    du = np.minimum(u, TILE[0] - u)
    joint = -JOINT['depth'] * np.clip((JOINT['half'] - du) / JOINT['half'], 0, 1)
    h = np.minimum(np.minimum(relief, pour), joint)
    for tu, tv, hole, _ in TIES:                                           # a cone hole, or its grout plug
        d = np.hypot(u - tu, v - tv)
        h -= (0.016 if hole else 0.003) * np.clip((0.014 - d) / 0.008, 0, 1)
    return h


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
    sc.world.light_settings.distance = 0.25                  # occlusion within 25 cm: the ribs, grooves, holes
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
def _canvas(w, h, um, vm):
    reg = Region(0, 0, w, h, um, vm, periodic=True)
    reg.tile = True                                          # wrap along u too (the region is the whole picture)
    return SH.Canvas(reg)


def _blend_normals(base, c):
    """The baked normals with the canvas's fine relief (pores, bug holes) added on (both as 0..1 colours)."""
    a, b = base * 2 - 1, c.normal(True) * 2 - 1
    n = np.dstack([a[..., 0] + b[..., 0], a[..., 1] + b[..., 1], a[..., 2] * b[..., 2]])
    return n / np.linalg.norm(n, axis=2, keepdims=True) * 0.5 + 0.5


def _half(a):
    h, w = a.shape[:2]
    return a.reshape(h // 2, 2, w // 2, 2, -1).mean((1, 3))


def _write(out, stem, c, nor, q=SH.QUALITY, half=False):
    """The canvas as <stem>_diff / _nor / _arm.jpg; half: the normals and the packed map at half the size."""
    arm = np.dstack([c.ao, np.clip(c.rough, 0.05, 1), np.clip(c.metal, 0, 1)])
    if half:
        nor, arm = _half(nor) * 2 - 1, _half(arm)
        nor = nor / np.linalg.norm(nor, axis=2, keepdims=True) * 0.5 + 0.5
    for k, a in (('diff', c.col), ('nor', nor), ('arm', arm)):
        SH._save(a, os.path.join(out, f'{stem}_{k}.jpg'), q[k])


def _cast(c, seed, rgb=CAST, rough=0.85):
    """Cast concrete with no cloudy blotches: sand grain and a faint mottle; the large tones come from what is
    built (form panels, ribs, pours), not from noise."""
    c.fill(rgb, rough)
    grain = c.noise(0.008, seed, beta=0.9)
    c.shade(1 + 0.035 * grain + 0.025 * c.noise(0.12, seed + 1))
    c.hgt += 0.0003 * grain


def _run(c, cx, top, width, length, seed):
    """A run of water down from (cx, top): 1 at its head, fading to its length, ragged."""
    below = top - c.Y
    m = np.exp(-(c.dx(cx) / width) ** 2) * np.clip(1 - below / length, 0, 1) ** 1.3 * (below > 0)
    return m * (0.55 + 0.45 * ramp(c.noise(0.02, seed, sy=12), -1, 1))


def paint_wall(out, nor, ao):
    """Base colour and roughness over the baked relief. Mid-grey concrete; the ribs read by their occlusion and the
    dirt in the valleys, the band by its form panels, tie holes and the drips from the ribs above."""
    c = _canvas(*WALL_PX, *TILE)
    f, n = FLUTE, FLUTE['n']
    u, v = c.X, c.Y
    h = height_field(u, v)
    t, edge, _, chip = _ribs(u, v)
    liner = edge > 0
    low = ramp(-h, 0.022, 0.034) * liner                                   # a valley's floor
    rng = np.random.default_rng(15)
    rib_tone, val_dirt = 1 + 0.06 * rng.uniform(-1, 1, n), rng.uniform(0.35, 1.0, n + 1)
    val_drip = 0.05 + 0.55 * rng.random(n + 1) ** 2.2                      # how far each valley's drip runs down the band
    rib_i, val_i = np.clip(np.floor(t), 0, n - 1).astype(int), np.clip(np.rint(t), 0, n).astype(int)
    _cast(c, 1500)
    c.rough += 0.06 * low
    # what the forms left: plywood panels in the band (tone, a fin on each line), a tone per rib
    band = v < f['v0']
    panel = np.floor(((u - FORM / 2) % TILE[0]) / FORM).astype(int)
    c.shade(np.where(band, np.array([1.04, 0.95, 1.0, 0.93, 1.05])[panel], np.where(liner, rib_tone[rib_i], 1.0)))
    fin = (1 - ramp(np.abs(u % FORM - FORM / 2), 0.002, 0.005)) * band
    c.shade(1 + 0.09 * fin)
    c.hgt += 0.0012 * fin
    c.shade(0.55 + 0.45 * ao ** 1.2)                                       # the relief, without the sun
    # dirt: it lies in the valleys, runs down them from the pour line above, and drips on the band below
    c.lay(low * val_dirt[val_i] * (0.45 + 0.55 * ramp(c.noise(0.08, 1510, sy=30), -1.0, 1.4)), SOOT, 0.55, rough=0.93)
    soot = np.exp(-(f['v1'] - v) / 0.45) * liner * (0.35 + 0.65 * ramp(c.noise(0.05, 1511, sy=20), -0.6, 1.2))
    c.lay(soot * (0.5 + 0.5 * low), SOOT, 0.5)
    c.lay(chip * liner, (0.42, 0.405, 0.38), 0.45, rough=0.95)
    below = f['v0'] - v
    drip = np.exp(-((t - val_i) * f['pitch'] / 0.017) ** 2) * np.clip(1 - below / val_drip[val_i], 0, 1) ** 1.4
    c.lay(drip * (below > -0.03) * (np.abs(u - 3.0) < 2.68) * val_dirt[val_i], SOOT, 0.6, rough=0.9)
    top = TILE[1] - POUR['half']                                           # the lower edge of the pour line above
    c.lay((1 - ramp(top - v, 0.0, 0.05)) * (v < top) * (0.4 + 0.6 * ramp(c.noise(0.1, 1513), -1, 1)), SOOT, 0.35)
    for k, (lu, w, length) in enumerate(((0.83, 0.030, 0.42), (2.31, 0.022, 0.65), (2.52, 0.040, 0.24),
                                         (4.07, 0.028, 0.50), (5.18, 0.035, 0.30))):       # lime leached from it
        c.lay(_run(c, lu, top, w, length, 1520 + k), LIME, 0.75, rough=0.95)
    for k, (lu, w, length) in enumerate(((1.45, 0.16, 1.5), (3.35, 0.24, 1.1), (4.75, 0.13, 1.9))):   # broad old runs
        c.lay(_run(c, lu, top, w, length, 1526 + k), SOOT, 0.22)
    c.lay(ramp(-h, 0.004, 0.012) * (np.minimum(v, TILE[1] - v) < 0.03), (0.27, 0.26, 0.24), 0.55)   # in the reveal
    for k, (tu, tv, hole, weep) in enumerate(TIES):                        # tie holes: open and dark, or plugged
        d = np.hypot(u - tu, v - tv)
        if hole:
            c.lay(ramp(0.013 - d, 0, 0.004), (0.10, 0.10, 0.10), 0.85)
        else:
            c.lay(ramp(0.015 - d, 0, 0.003), (0.66, 0.655, 0.63), 0.7, rough=0.8)
            c.lay(ramp(0.004 - np.abs(d - 0.015), 0, 0.003), (0.36, 0.35, 0.33), 0.45)
        if weep:
            c.lay(_run(c, tu, tv, 0.011, weep, 1540 + k), SH.RUST, 0.65)
            c.lay(_run(c, tu, tv, 0.028, weep * 0.7, 1560 + k), SH.RUST, 0.2)
    pits = (c.noise(0.006, 1530, beta=0.5) > 2.9) * (1 - low)              # bug holes, on what the form faced
    c.lay(pits, (0.36, 0.35, 0.33), ao=0.6, height=-0.0015)
    c.shade(1 - 0.22 * ramp(np.abs(c.dx(0.0)), 0.44, 0.30) ** 2)           # the pilaster's contact shade
    c.ao[:] = 0.3 + 0.7 * ao
    lum = c.col.mean(2)
    far = lum.reshape(32, 32, 64, 32).mean((1, 3))                         # what a far mip level holds
    print(f'wall face: mean {lum.mean():.3f}, band {lum[band].mean():.3f}, ribs {lum[liner].mean():.3f}, '
          f'far-level contrast {far.std() / far.mean():.3f}')
    _write(out, 'wall-face', c, _blend_normals(nor, c), dict(diff=86, nor=88, arm=84), half=True)


# ---------------------------------------------------------------- the trim sheet
def _trim_layout():
    """Strips that span the sheet (u = metres along / 6, v = the piece's section developed), then a row of tiles."""
    R, y = {}, GUTTER // 2
    for name, h, um, vm, per in (
            ('WBarrier', 204, 6.0, 1.05, False),        # the foot barrier's side, ground to top, and its top
            ('WCoping', 192, 6.0, 1.01, False),         # the coping round its section, underside to back
            ('WPilaster', 168, 6.0, 0.885, False),      # six 1 m lifts of a pilaster, round its section
            ('WParapet', 200, 6.0, 1.03, False),        # two 3 m parapet modules: face, arris, top
            ('WGalv', 44, 3.0, None, True),             # galvanized pipe: posts, rails, conduit
            ('WIron', 44, 1.5, None, True)):            # rusted cast iron: the drain's pipe and flap
        R[name] = Region(0, y, S, h, um, vm, mat='WallTrim', periodic=per)
        y += h + GUTTER
    x = GUTTER // 2
    for name, w, h, um, vm in (('WCap', 224, 72, 1.1, 0.35),   # the pilaster cap: round three sides, bottom to top
                               ('WApron', 96, 96, 0.5, 0.5),    # the drain's apron, the pipe at its middle
                               ('WBronze', 64, 96, 0.2, 0.3)):  # dark bronze paint: the wall light's housing
        R[name] = Region(x, y, w, h, um, vm, mat='WallTrim', periodic=name == 'WBronze')
        x += w + GUTTER
    # beside and under the tiles: a deck's fascia (one 3 m module, its front developed foot to top, then its top) and
    # concrete in a deck's shade (the girders and the fascia's back: flat, no relief to catch a low sun)
    R['WFascia'] = Region(x, y, S - GUTTER // 2 - x, 124, 3.0, 1.28, mat='WallTrim')
    R['WShade'] = Region(GUTTER // 2, y + 96 + GUTTER, x - GUTTER - GUTTER // 2, 25, 6.0, 1.0, mat='WallTrim')
    return R


TRIM = _trim_layout()
REGIONS.update(TRIM)
REGIONS.update(WallFace=Region(0, 0, S, S, *TILE, mat='WallFace'), Paving=Region(0, 0, S, S, PAVE_M, mat='Paving'),
               **{m: Region(0, 0, S, S, 1.0, mat=m) for m in ('ChainLink', 'Vines', 'Stain')})   # whole pictures


def _joints(c, at, depth=0.004, width=0.005, tones=None, seed=0):
    """Joints across a strip at the given metres along (dark, recessed), each unit between them its own tone."""
    if tones is not None:
        c.shade(np.asarray(tones, np.float32)[np.searchsorted(np.asarray(at[1:]), c.X[0])][None, :])
    for s in at:
        d = np.abs(c.dx(s))
        c.lay(1 - ramp(d, width * 0.5, width), (0.16, 0.155, 0.15), 0.85, ao=0.5, height=-depth)
        c.lay((1 - ramp(d, width, width * 5)) * (0.5 + 0.5 * ramp(c.noise(0.05, 1800 + seed, sy=4), -1, 1)), SOOT, 0.3)


def _barrier(c):
    """The foot barrier developed: reveal, lower slope, upper face, then the top. Slip-formed, no slots or holes."""
    import freeway as F
    reveal, brk, edge = F.NJ_DEV[1:]
    face = c.Y < edge
    _cast(c, 1900, (0.62, 0.61, 0.585))
    c.shade(1 + 0.03 * c.noise(0.03, 1902, sx=30))                                # the slip form's drag
    c.shade(np.where(c.Y < reveal, 0.86, np.where(c.Y < brk, 1.05, 1.0)))         # sky on the slope, less at the toe
    _joints(c, (0.0,), 0.006, 0.006)
    crack = np.abs(c.dx(3.05) + 0.012 * c.noise(0.08, 1903, sy=0.3)) < 0.0025     # it cracked between its joints
    c.lay(crack * face, (0.20, 0.195, 0.185), 0.8, height=-0.001)
    run = c.noise(0.05, 1904, sy=14)
    c.lay(ramp(run, 0.2, 1.6) * ramp(c.Y, 0.25, edge) * face, SOOT, 0.5, rough=0.92)          # rain streaks
    c.lay((1 - ramp(c.Y, 0.0, 0.42)) ** 1.4 * (0.55 + 0.3 * c.noise(0.25, 1905)), SH.GRIME, 0.75, rough=0.9)  # spray
    c.lay((1 - ramp(c.Y, 0.0, 0.06)) * (0.6 + 0.4 * ramp(c.noise(0.3, 1906, sx=5), -1, 1)), (0.22, 0.20, 0.17), 0.8)
    rub = ramp(c.noise(0.12, 1907, sx=30), 1.0, 2.0) * ramp(c.Y, 0.07, 0.16) * (1 - ramp(c.Y, 0.34, 0.5))
    c.lay(rub, SH.RUBBER, 0.45, rough=0.6)                                        # tyre scuffs up the slope
    scrape = ramp(c.noise(0.012, 1908, beta=1.0, sx=80), 1.9, 2.5) * ramp(c.Y, 0.3, 0.42) * (1 - ramp(c.Y, 0.6, 0.75))
    c.lay(scrape, (0.72, 0.71, 0.68), 0.7, height=-0.0008)                        # scrapes at bumper height
    for y in (reveal, brk):
        c.shade(1 + 0.06 * c.box(0, y, 9, 0.004, 0.006))                          # the breaks, worn lighter
    top = ramp(c.Y, edge - 0.004, edge + 0.004)
    c.shade(1 + 0.05 * top)
    c.lay(top * ramp(c.noise(0.04, 1909), 0.4, 1.8), SOOT, 0.45)                  # mildew where rain sits
    c.lay(top * ramp(c.Y, c.vm - 0.05, c.vm), SOOT, 0.5, ao=0.6)                  # against the wall


def _coping(c, z):
    """The coping round its section (z: the developed metres where each face starts). Precast units 1.5 m long."""
    front, arris, top, back = z
    _cast(c, 2000, (0.63, 0.62, 0.595))
    _joints(c, (0.0, 1.5, 3.0, 4.5), tones=(1.0, 0.94, 1.04, 0.97), seed=1)
    c.lay(c.Y < front, (0.36, 0.35, 0.33), 0.6, ao=0.55)                          # the underside, the drip groove
    on_front = (c.Y >= front) & (c.Y < arris)
    drips = ramp(c.noise(0.035, 2002, sy=10), 0.1, 1.5) * ramp(c.Y, front, arris)   # from the top edge down the face
    c.lay(drips * on_front, SOOT, 0.6, rough=0.9)
    for s in (0.0, 1.5, 3.0, 4.5):                                                # under each joint: the wet V
        c.lay(np.exp(-(c.dx(s) / 0.05) ** 2) * on_front, SOOT, 0.55)
    edge = (c.Y >= arris - 0.012) & (c.Y < top + 0.012)
    chip = ramp(c.noise(0.03, 2003, sx=2.5), 1.0, 1.9) * edge                     # the arris, chipped
    c.lay(chip, (0.72, 0.71, 0.68), 0.8, height=-0.004, rough=0.95)
    c.shade(1 + 0.07 * edge * (1 - chip))
    on_top = (c.Y >= top) & (c.Y < back)
    c.lay(on_top * ramp(c.noise(0.025, 2004, beta=1.4), -0.4, 1.8), SOOT, 0.5, rough=0.92)   # black algae on the flat
    c.lay(on_top * ramp(c.noise(0.3, 2005), 0.8, 2.0), MOSS, 0.3)
    c.lay(on_top * (c.noise(0.008, 2006, beta=0.6) > 2.6), (0.66, 0.67, 0.60), 0.5)   # lichen
    c.lay(c.Y >= back, SOOT, 0.3, ao=0.8)


def _pilaster(c, z):
    """Six 1 m lifts of a pilaster, round its section: a side, the chamfer, the face with its recess, and back."""
    _cast(c, 2100, (0.615, 0.60, 0.57))
    _joints(c, range(6), 0.002, 0.003, tones=(1.0, 0.95, 1.03, 0.97, 1.05, 0.93), seed=2)
    v = c.Y
    side = (v < z[1]) | (v >= z[8])
    recess = (v >= z[4]) & (v < z[5])
    arris = sum(c.box(0, y, 9, 0.006, 0.008) for y in (z[1], z[2], z[7], z[8]))
    c.shade(np.where(side, 0.84, np.where(recess, 0.80, 1.0)) * (1 + 0.08 * np.clip(arris, 0, 1)))
    c.shade(1 - 0.25 * (c.box(0, z[4], 9, 0.008, 0.01) + c.box(0, z[5], 9, 0.008, 0.01)))       # the recess's corners
    run = c.noise(0.04, 2102, sx=22)                                              # water runs down: along the strip
    c.lay(ramp(run, 0.2, 1.6) * np.where(recess, 1.0, 0.6), SOOT, 0.5, rough=0.92)
    c.lay(side * (0.5 + 0.3 * c.noise(0.2, 2103)), SOOT, 0.3, ao=0.8)
    mid = (z[4] + z[5]) / 2
    for k in range(6):                                                            # a tie in the recess of each lift
        d = np.hypot(c.dx(k + 0.5), v - mid)
        if k % 2:
            c.lay(ramp(0.014 - d, 0, 0.004), (0.10, 0.10, 0.10), 0.9, ao=0.3, height=-0.012)
            c.lay(np.exp(-((v - mid) / 0.012) ** 2) * ramp(c.dx(k + 0.5), -0.35, 0.0) * (c.dx(k + 0.5) < 0),
                  SH.RUST, 0.55)                                                  # its weep, down the wall (-u)
        else:
            c.lay(ramp(0.015 - d, 0, 0.003), (0.67, 0.66, 0.635), 0.7)


def _parapet(c, z):
    """Two 3 m parapet modules: the face (the back face uses the other module's), the arris, the top."""
    face, top = z
    _cast(c, 2200, (0.625, 0.61, 0.58))
    _joints(c, (0.0, 3.0), tones=(1.0, 0.95), seed=3)
    on_face = c.Y < face
    c.lay(ramp(c.noise(0.045, 2202, sy=12), 0.3, 1.7) * ramp(c.Y, 0.1, face) * on_face, SOOT, 0.5, rough=0.92)
    for k, s in enumerate((0.75, 2.25, 3.75, 5.25)):                              # under each rail post
        c.lay(_run(c, s, face, 0.035, (0.5, 0.75, 0.35, 0.6)[k], 2210 + k) * on_face, SH.RUST, 0.6)
        c.lay(c.disc(s, (top + c.vm) / 2, 0.085, 0.02) * (c.Y > top), SH.RUST, 0.5)
    for k in range(8):                                                            # tie holes, plugged
        c.lay(c.disc(0.375 + 0.75 * k, 0.42, 0.014), (0.67, 0.66, 0.635), 0.7)
    c.lay((1 - ramp(c.Y, 0.0, 0.10)) * (0.5 + 0.5 * ramp(c.noise(0.2, 2203, sx=4), -1, 1)), SOOT, 0.5)   # at the coping
    edge = (c.Y >= face - 0.01) & (c.Y < top + 0.01)
    c.shade(1 + 0.07 * edge)
    c.lay((c.Y >= top) * ramp(c.noise(0.06, 2204), -0.1, 1.6), SOOT, 0.45, rough=0.92)


def _cap(c):
    """The pilaster cap round three sides, bottom to top: the lower splay, the neck, the upper splay, the fascia."""
    _cast(c, 2300, (0.63, 0.615, 0.59))
    c.shade(np.where(c.Y < 0.065, 0.74, np.where(c.Y < 0.145, 0.9, np.where(c.Y < 0.215, 0.80, 1.0))))
    c.lay(ramp(c.noise(0.03, 2302, sy=9), 0.2, 1.5) * (c.Y < 0.215), SOOT, 0.55)   # drips from the fascia's edge
    c.lay(ramp(c.noise(0.05, 2303, sy=6), 0.6, 1.8) * (c.Y >= 0.215), SOOT, 0.35)
    c.shade(1 + 0.08 * c.box(0, 0.215, 9, 0.006, 0.008))
    for x in (0.2, 0.9):                                                          # the corners
        c.shade(1 + 0.06 * c.box(x, 0, 0.006, 9, 0.008))


def _apron(c):
    """The drain's apron: a cast slab round the pipe, rust and wet below it."""
    _cast(c, 2400, (0.55, 0.54, 0.515))
    x, y = c.X - 0.25, c.Y - 0.25
    c.lay(np.exp(-(x / 0.07) ** 2) * (y < 0) * (0.6 + 0.4 * ramp(c.noise(0.03, 2401, sy=8), -1, 1)), SH.RUST, 0.7)
    c.lay(np.exp(-(x / 0.035) ** 2) * (y < 0), (0.20, 0.17, 0.13), 0.6, rough=0.5)
    c.lay(ramp(0.125 - np.hypot(x, y), 0, 0.02), (0.14, 0.11, 0.09), 0.8, ao=0.5)  # round the pipe
    c.shade(1 + 0.08 * (1 - c.box(0.25, 0.25, 0.235, 0.235, 0.01)))                 # its chamfered edge
    c.lay(c.noise(0.04, 2402) > 1.6, MOSS, 0.35)


def _iron(c):
    SH._iron(c, 2500)
    c.lay(ramp(c.noise(0.06, 2503), -0.4, 1.2), (0.36, 0.20, 0.10), 0.7, rough=0.9, metal=0.1)
    c.lay(ramp(c.noise(0.02, 2504), 1.0, 2.0), (0.50, 0.30, 0.14), 0.6, rough=0.95, metal=0.0)


def _bronze(c):
    c.fill((0.17, 0.15, 0.125), 0.5, 0.3)
    c.shade(1 + 0.06 * c.noise(0.05, 2600) + 0.03 * c.noise(0.004, 2601, beta=1.0))
    c.lay(ramp(c.noise(0.06, 2602, sy=5), 0.6, 1.9), (0.34, 0.32, 0.28), 0.45, rough=0.85, metal=0.0)    # dust, runs


def _fascia(c, z):
    """A deck's fascia, one 3 m module developed foot to top (z: where the lower splay, the web, the upper splay, the
    slab's edge and the top start): cast in place against plywood, a joint at each end, an anchor plate under each
    rail post, what the rain left."""
    splay0, web, splay1, slab, top = z
    _cast(c, 2800, (0.63, 0.615, 0.59))
    v, on = c.Y, lambda a, b: (c.Y >= a) & (c.Y < b)
    # the section's own shade, for the level drawn far away as one flat face: the web set back under the slab's edge
    c.shade(np.where(v < splay0, 0.97, np.where(v < web, 1.06, np.where(v < splay1, 0.88, np.where(v < slab, 0.66, 1.0)))))
    c.shade(1 - 0.16 * (1 - ramp(splay1 - v, 0.0, 0.12)) * on(web, splay1))        # under the overhang
    for s in (0.0, 3.0):                                                          # half a joint at each end
        d = np.abs(c.X - s)
        c.lay(1 - ramp(d, 0.004, 0.009), (0.16, 0.155, 0.15), 0.85, ao=0.5, height=-0.005)
        c.lay((1 - ramp(d, 0.009, 0.06)) * (0.5 + 0.5 * ramp(c.noise(0.05, 2801, sy=4), -1, 1)), SOOT, 0.35)
    panel = np.where(c.X < 1.5, 1.0, 0.955)                                       # two form panels, a fin between
    c.shade(np.where(on(web, splay1), panel, 1.0))
    fin = (1 - ramp(np.abs(c.X - 1.5), 0.003, 0.007)) * on(web, splay1)
    c.shade(1 + 0.10 * fin)
    c.hgt += 0.0012 * fin
    c.shade(1 + 0.02 * c.noise(0.03, 2802, sx=40) * on(web, splay1))              # the boards' grain, along
    for k in range(4):                                                            # tie holes in the web, plugged
        d = np.hypot(c.X - (0.375 + 0.75 * k), v - (web + 0.30))
        c.lay(ramp(0.018 - d, 0, 0.004), (0.67, 0.66, 0.635), 0.7)
        c.lay(ramp(0.005 - np.abs(d - 0.018), 0, 0.004), (0.34, 0.33, 0.31), 0.5)
    rain = ramp(c.noise(0.04, 2803, sy=14), 0.2, 1.6)                             # from the top edge down the slab's edge
    c.lay(rain * ramp(v, slab, top) * (v < top), SOOT, 0.5, rough=0.92)
    c.lay(rain * ramp(v, web, splay1) * on(web, splay1), SOOT, 0.28)
    c.lay((1 - ramp(v, 0.0, 0.05)) * (0.55 + 0.45 * ramp(c.noise(0.15, 2804, sx=4), -1, 1)), SOOT, 0.6)   # where drops hang
    c.lay(on(splay0, web) * ramp(c.noise(0.2, 2805, sx=3), -0.2, 1.5), SOOT, 0.3)   # dust on the lower splay
    plate = (0.47, 0.49, 0.50)
    for k, s in enumerate((0.75, 2.25)):                                          # under each rail post
        py = slab + 0.20
        c.lay(_run(c, s, py - 0.07, 0.03, (0.75, 0.5)[k], 2810 + k) * (v < py), SH.RUST, 0.65)
        c.lay(_run(c, s, py - 0.07, 0.07, (0.4, 0.3)[k], 2812 + k) * (v < py), SH.RUST, 0.22)
        m = c.box(s, py, 0.10, 0.08, 0.006)
        c.lay(m, plate, 1.0, rough=0.45, metal=0.85, height=0.008)
        c.lay(m * ramp(c.noise(0.03, 2814 + k), 0.2, 1.6), SH.RUST, 0.5, rough=0.8, metal=0.2)
        c.lay(c.box(s, py - 0.085, 0.10, 0.006, 0.006), (0.2, 0.19, 0.18), 0.6)   # its shadow
        for bx in (-0.065, 0.065):
            for by in (-0.045, 0.045):
                c.lay(c.disc(s + bx, py + by, 0.016, 0.006), (0.30, 0.30, 0.30), 0.9, metal=0.6, height=0.006)
    edge = (v >= top - 0.012) & (v < top + 0.012)                                 # the top arris, then the flat top
    c.shade(1 + 0.07 * edge)
    c.lay((v >= top) * ramp(c.noise(0.05, 2806), -0.4, 1.6), SOOT, 0.5, rough=0.92)


def _shade(c):
    """Concrete in a deck's shade: steel-formed, plain. No relief at all (a low sun would pick it out on faces whose
    normals point down); the tone comes from the pieces' vertex colours."""
    c.fill((0.60, 0.60, 0.59), 0.9)
    c.shade(1 + 0.045 * c.noise(0.5, 2900, sx=3) + 0.025 * c.noise(0.06, 2901, sy=6))
    c.lay(ramp(c.noise(0.08, 2902, sy=10), 1.0, 2.2), SOOT, 0.3)                  # a run of water here and there


def paint_trim(out):
    import wall_pieces as W                              # here: wall_pieces imports this module for the regions
    painters = dict(WBarrier=_barrier, WCoping=lambda c: _coping(c, W.COPING_ZONES),
                    WPilaster=lambda c: _pilaster(c, W.PIL_DEV), WParapet=lambda c: _parapet(c, W.PARAPET_ZONES),
                    WGalv=lambda c: SH._zinc(c, 2700, 0.5), WIron=_iron, WCap=_cap, WApron=_apron, WBronze=_bronze,
                    WFascia=lambda c: _fascia(c, W.FASCIA_ZONES), WShade=_shade)
    return SH.paint(out, painters, 'wall-trim', dict(diff=86, nor=84, arm=82))


def paint_paving(out):
    """Slope paving: cast concrete in 1.5 m bays with tooled joints, a broom finish across the slope, weep pipes
    with the runs below them, red clay washed down from above and caught in the joints, hairline cracks."""
    c = _canvas(PAVE_PX, PAVE_PX, PAVE_M, PAVE_M)
    _cast(c, 1600, (0.585, 0.57, 0.54))
    bay = (np.floor(c.X / PAVE_JOINT) + 2 * np.floor(c.Y / PAVE_JOINT)).astype(int) % 4
    c.shade(np.array([1.0, 0.94, 1.05, 0.97])[bay])                              # each bay its own pour
    broom = c.noise(0.004, 1601, beta=0.8, sx=40)
    c.shade(1 + 0.05 * broom)
    c.hgt += 0.0006 * broom
    d = np.minimum(np.abs((c.X + PAVE_JOINT / 2) % PAVE_JOINT - PAVE_JOINT / 2),
                   np.abs((c.Y + PAVE_JOINT / 2) % PAVE_JOINT - PAVE_JOINT / 2))
    c.lay(1 - ramp(d, 0.006, 0.012), (0.17, 0.16, 0.15), 0.9, ao=0.4, height=-0.010)
    c.shade(1 + 0.07 * (ramp(d, 0.012, 0.02) - ramp(d, 0.02, 0.045)))            # the tooled edge beside it
    c.lay((1 - ramp(d, 0.0, 0.07)) * ramp(c.noise(0.1, 1602), -0.5, 1.5), CLAY, 0.55)   # clay in the joints
    c.lay(ramp(c.noise(0.06, 1603, sy=8), 0.5, 2.0), CLAY, 0.4, rough=0.9)       # clay wash
    c.lay(ramp(c.noise(0.5, 1604), 0.9, 2.0), SOOT, 0.3)                         # damp
    for k, (wx, wy) in enumerate(PAVE_WEEPS):
        c.lay(_run(c, wx, wy, 0.035, 1.3, 1610 + k), SOOT, 0.7, rough=0.6)
        c.lay(_run(c, wx, wy, 0.012, 0.7, 1620 + k), SH.RUST, 0.5)
        c.lay(c.disc(wx, wy, 0.038), (0.70, 0.69, 0.66), rough=0.5, height=0.002)    # the pipe's end
        c.lay(c.disc(wx, wy, 0.028), (0.03, 0.03, 0.03), ao=0.1, height=-0.02)
    crack = np.abs(c.noise(0.25, 1605, beta=2.8)) < 0.025
    c.lay(crack * (c.noise(0.8, 1606) > 0.6), (0.20, 0.19, 0.18), 0.8, height=-0.002, ao=0.6)
    c.rough[:] = np.maximum(c.rough, 0.86) + 0.04 * c.noise(0.2, 1607)
    _write(out, 'wall-paving', c, c.normal(True), dict(diff=84, nor=84, arm=80))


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
    """One diamond of the mesh: two families of round wires on the diagonals, weathered zinc, the crossing wire
    passing over. The alpha is the wire's cover, so the mip chain averages to an even grey veil."""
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
    rgb = (0.20 + 0.16 * shade)[..., None] * np.array([1.0, 1.01, 1.02])    # the clear texels carry the wire's dark
    path = os.path.join(out, 'chainlink.png')
    _save_rgba(np.dstack([rgb, cover]), path)
    return path, float(cover.mean())


# ---------------------------------------------------------------- the blended marks
# name: its cell in the cards atlas (x, y, w, h pixels from the top left), metres across and down
DECALS = {
    'stain': ((ATLAS[0] - 64, 0, 64, 512), (0.6, 4.0)),       # a long streak from the top of the wall
    'streak': ((4, 520, 48, 192), (0.36, 1.5)),               # a short one, under a coping joint
    'rust': ((60, 520, 40, 160), (0.30, 1.2)),                # a rust weep: under a drain, a light, a post
    'patch-a': ((108, 520, 168, 128), (1.3, 1.0)),            # a repair: newer mortar trowelled over a spall
    'patch-b': ((284, 520, 300, 172), (2.6, 1.5)),            # paint rolled over something, twice
    'patch-c': ((592, 520, 216, 144), (1.8, 1.2)),            # a damp bloom: moss and lime
    'grime': ((4, 724, 768, 128), (6.0, 1.0)),                # road spray above the barrier, repeats along
    'wire': ((4, 864, 384, 16), (3.0, 0.125)),                # the fence's bottom tension wire and its rings
}


def _streak(name, seed, rgb, head=None, width=0.10, strength=0.8):
    """A run of water down the face: dark at the source, fingers of different lengths, `head` its colour where it
    stays damp (near the source)."""
    (_, _, w, h), m = DECALS[name]
    c = _canvas(w, h, *m)
    x, down = c.X - m[0] / 2, m[1] - c.Y
    fingers = c.noise(0.05, seed, sy=30)
    reach = m[1] * (0.3 + 0.65 * ramp(c.noise(0.15, seed + 1, sy=40), -1.5, 1.5))     # how far each finger runs
    a = np.exp(-(x / (width + 0.5 * width * down / m[1])) ** 2) * ramp(fingers, -0.8, 0.9)
    a *= 1 - ramp(down, 0.05 * m[1], 0.25 * m[1]) * ramp(down / reach, 0.6, 1.0)
    a = np.clip(a * (1.05 - 0.3 * down / m[1]) * strength, 0, strength)
    a *= ramp(down, 0.0, 0.04) * ramp(m[0] / 2 - np.abs(x), 0.0, 0.05) * ramp(c.Y, 0.0, 0.05 * m[1])
    damp = ramp(0.3 * m[1] - down, 0, 0.3 * m[1])[..., None]
    col = (np.array(rgb) * (1 - damp) + np.array(head or rgb) * damp) * (1 + 0.15 * c.noise(0.03, seed + 2))[..., None]
    return np.dstack([col, a])


def _patch(name, seed):
    (_, _, w, h), m = DECALS[name]
    c = _canvas(w, h, *m)
    return c, c.X - m[0] / 2, c.Y - m[1] / 2, ramp(np.minimum(np.minimum(c.X, m[0] - c.X), np.minimum(c.Y, m[1] - c.Y)),
                                                   0.0, 0.04)


def decals():
    out = dict(stain=_streak('stain', 1700, (0.13, 0.12, 0.10), (0.12, 0.15, 0.08)),
               streak=_streak('streak', 1710, (0.14, 0.13, 0.11), (0.13, 0.15, 0.09), 0.06, 0.7),
               rust=_streak('rust', 1720, (0.40, 0.21, 0.09), (0.30, 0.15, 0.07), 0.035, 0.75))
    # a repair: a rounded patch of newer mortar a little paler than the wall, trowel arcs, a dark line round its edge
    c, x, y, rim = _patch('patch-a', 1730)
    d = np.maximum(np.abs(x) - 0.50, np.abs(y) - 0.36) + 0.04 * c.noise(0.5, 1730, beta=3.6)
    col = np.array((0.645, 0.635, 0.61)) * (1 + 0.035 * c.noise(0.3, 1731, beta=3.2, sx=4))[..., None]
    col = col * (1 - 0.35 * (1 - ramp(np.abs(d + 0.014), 0.0, 0.014)))[..., None]
    out['patch-a'] = np.dstack([col, ramp(-d, 0.0, 0.025) * 0.8 * rim])
    # paint rolled over something, twice: two flat greys, roller-width steps along their edges; thin, so the ribs
    # under it still show
    c, x, y, rim = _patch('patch-b', 1740)
    step = lambda k: np.random.default_rng(1741 + k).uniform(-0.05, 0.05, 32)[np.floor((x + 1.3) / 0.23).astype(int)]
    col, a = np.full((*x.shape, 3), 0.56, np.float32), np.zeros(x.shape, np.float32)
    for k, (cx, cy, hx, hy, rgb) in enumerate(((-0.28, 0.06, 0.92, 0.50, (0.55, 0.56, 0.555)),
                                               (0.52, -0.12, 0.66, 0.44, (0.63, 0.61, 0.565)))):
        d = np.maximum(np.abs(x - cx) - hx, np.abs(y - cy) - hy - step(k))
        m = ramp(-d, 0.0, 0.012) * (0.56 + 0.10 * ramp(-d, 0.0, 0.10) + 0.04 * c.noise(0.3, 1745 + k, beta=3.2, sy=6))
        col += (np.array(rgb) - col) * (m > 0)[..., None]
        a = np.where(m > 0, m, a)
    out['patch-b'] = np.dstack([col, a * rim])
    # a damp bloom: moss in the middle, soot round it, a lime crust at the rim
    c, x, y, rim = _patch('patch-c', 1750)
    r = np.hypot(x / 0.78, y / 0.50) + 0.20 * c.noise(0.6, 1750, beta=3.4)
    a = ramp(1.0 - r, 0.0, 0.45) * (0.52 + 0.12 * c.noise(0.4, 1751, beta=3.4))
    crust = ramp(0.10 - np.abs(r - 0.80), 0, 0.10) * ramp(c.noise(0.35, 1752, beta=3.2), -0.2, 1.2)
    col = np.array(SOOT) * 0.8 + (np.array(MOSS) * 0.8 - np.array(SOOT) * 0.8) * ramp(0.6 - r, 0, 0.5)[..., None]
    col = col + (np.array(LIME) * 0.9 - col) * (0.8 * crust)[..., None]
    out['patch-c'] = np.dstack([col, np.clip(np.maximum(a, 0.6 * crust), 0, 0.7) * rim])
    # road spray: thrown up from the lanes, heaviest at the barrier's top, a soft ragged upper edge
    (_, _, w, h), m = DECALS['grime']
    c = _canvas(w, h, *m)
    reach = 0.58 + 0.20 * c.noise(1.5, 1760, beta=3.4) + 0.06 * c.noise(0.4, 1761, beta=3.4)
    a = np.clip(1 - c.Y / np.maximum(reach, 0.15), 0, 1) ** 1.5 * (0.58 + 0.10 * c.noise(0.5, 1762, beta=3.4)) * 0.72
    col = np.array((0.20, 0.185, 0.16)) * (1 + 0.05 * c.noise(0.4, 1763, beta=3.2))[..., None]
    out['grime'] = np.dstack([col, np.clip(a, 0, 0.7) * ramp(m[1] - c.Y, 0.0, 0.08)])
    # the bottom tension wire, a hog ring every 0.3 m
    (_, _, w, h), m = DECALS['wire']
    c = _canvas(w, h, *m)
    y = np.abs(c.Y - 7.5 * c.pv)
    a = np.clip((0.0035 - y) / c.pv + 0.5, 0, 1)
    ring = np.clip((0.012 - np.hypot((c.X % 0.3) - 0.15, y * 0.6)) / c.pu + 0.5, 0, 1)
    out['wire'] = np.dstack([np.broadcast_to(np.array((0.36, 0.37, 0.38), np.float32), (h, w, 3)), np.maximum(a, ring)])
    return out
