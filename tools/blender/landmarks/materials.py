"""The landmarks' materials and their three repeating tiles.

A 300 m tower cannot give every floor its own texture space, so every textured material uses one of three small
tiles that WRAP (sampler repeat in u and v; uvs run far past 0..1). A tile stands for 2 bays x 2 floors of a facade;
each material says how many metres one tile covers (tu across, tv up), so the same tile gives each building its own
bay width and floor height and the windows land on the floors. The tile is near white where the material's colour
shows: glTF multiplies it by the material's baseColorFactor, so one tile serves granites, limestone and concrete.

  punched   stone wall with a window in each bay and floor (granite towers, the capitol, podiums)
  curtain   glass curtain wall: mullions, a spandrel band at each floor (the round hotel, the stadium's glass wall)
  panel     metal cladding: 2 x 2 panels with open joints (the stadium)

paint(out_dir) writes tile_<name>_{diff,nor,arm}.jpg (512 px; arm = R occlusion, G roughness, B metalness, the glTF
packing; nor = tangent-space normals, OpenGL / glTF +Y). Materials without a tile are plain factors.
"""
import os

import numpy as np

N = 512
QUALITY = dict(diff=86, nor=88, arm=84)
TILES = ('punched', 'curtain', 'panel')

# tu, tv: metres covered by one tile across and up. color: the factor the tile is multiplied by (linear).
MATS = {
    'GraniteRed':   dict(tile='punched', tu=6.0, tv=7.8, color=(0.40, 0.25, 0.21)),    # tall spire tower: 3 m bays, 3.9 m floors
    'GraniteDark':  dict(tile='punched', tu=6.4, tv=8.4, color=(0.28, 0.17, 0.15)),    # stepped tower
    'GraniteRose':  dict(tile='punched', tu=6.0, tv=8.0, color=(0.62, 0.46, 0.40)),    # twin tower, rose granite
    'Limestone':    dict(tile='punched', tu=9.0, tv=10.0, color=(0.70, 0.66, 0.58)),   # capitol: 4.5 m bays, 5 m floors
    'Concrete':     dict(tile='punched', tu=8.0, tv=9.0, color=(0.55, 0.53, 0.50)),    # podiums
    'GlassBronze':  dict(tile='curtain', tu=3.0, tv=6.0, color=(0.62, 0.55, 0.46)),    # round hotel: 1.5 m mullions, 3 m floors
    'GlassClear':   dict(tile='curtain', tu=6.0, tv=9.0, color=(0.55, 0.64, 0.70)),    # stadium glass wall
    'PanelMetal':   dict(tile='panel', tu=8.0, tv=8.0, color=(0.72, 0.73, 0.75)),      # stadium cladding, 4 m panels
    'StoneTrim':    dict(color=(0.66, 0.62, 0.55), rough=0.7, metal=0.0, tu=4.0, tv=4.0),
    'Etfe':         dict(color=(0.80, 0.82, 0.84), rough=0.3, metal=0.0, tu=8.0, tv=8.0),
    'Gold':         dict(color=(1.00, 0.72, 0.30), rough=0.28, metal=1.0, tu=4.0, tv=4.0),
    'Steel':        dict(color=(0.30, 0.31, 0.32), rough=0.45, metal=1.0, tu=4.0, tv=4.0),
    'Roof':         dict(color=(0.30, 0.30, 0.29), rough=0.9, metal=0.0, tu=8.0, tv=8.0),
    'Field':        dict(color=(0.08, 0.22, 0.06), rough=0.9, metal=0.0, tu=8.0, tv=8.0),
}


class Canvas:
    """One tile in units of its cells: X across 0..2 (two bays), Y up 0..2 (two floors), wrapping."""

    def __init__(self):
        c = (np.arange(N) + 0.5) / N * 2
        self.X, self.Y = np.meshgrid(c, c[::-1])
        self.fx, self.fy = self.X % 1, self.Y % 1
        self.col = np.ones((N, N, 3), np.float32)
        self.hgt = np.zeros((N, N), np.float32)
        self.rough = np.full((N, N), 0.6, np.float32)
        self.metal = np.zeros((N, N), np.float32)
        self.ao = np.ones((N, N), np.float32)
        self.px = 2 / N

    def noise(self, k, seed, amp):
        """Periodic noise: a few random waves of whole periods."""
        rng = np.random.default_rng(seed)
        n = np.zeros((N, N), np.float32)
        for _ in range(24):
            a, b = rng.integers(-k, k + 1, 2)
            n += np.sin(np.pi * (a * self.X + b * self.Y) + rng.random() * 6.283)
        return n / n.std() * amp

    def rect(self, x0, x1, y0, y1):
        """Soft mask of the rectangle x0..x1, y0..y1 inside every cell."""
        s = self.px * 0.7
        return (np.clip((self.fx - x0) / s + 0.5, 0, 1) * np.clip((x1 - self.fx) / s + 0.5, 0, 1) *
                np.clip((self.fy - y0) / s + 0.5, 0, 1) * np.clip((y1 - self.fy) / s + 0.5, 0, 1))

    def lay(self, mask, rgb=None, rough=None, metal=None, hgt=None, ao=None):
        m = mask[..., None]
        if rgb is not None:
            self.col = self.col * (1 - m) + np.array(rgb, np.float32) * m
        for attr, v in (('rough', rough), ('metal', metal), ('hgt', hgt), ('ao', ao)):
            if v is not None:
                setattr(self, attr, getattr(self, attr) * (1 - mask) + v * mask)

    def normal(self, depth):
        gx = (np.roll(self.hgt, -1, 1) - np.roll(self.hgt, 1, 1)) / 2 * depth
        gy = (np.roll(self.hgt, 1, 0) - np.roll(self.hgt, -1, 0)) / 2 * depth
        n = np.dstack([-gx, -gy, np.ones_like(gx)])
        n /= np.linalg.norm(n, axis=2, keepdims=True)
        return n * 0.5 + 0.5


def punched(c):
    c.col *= (0.92 + c.noise(6, 1, 0.035))[..., None]
    c.rough[:] = 0.62 + c.noise(5, 2, 0.04)
    win = c.rect(0.2, 0.8, 0.27, 0.9)
    reveal = c.rect(0.17, 0.83, 0.24, 0.93) - win
    c.lay(reveal, (0.55, 0.55, 0.55), hgt=-0.5, ao=0.6)
    c.lay(win, (0.06, 0.075, 0.09), rough=0.07, metal=0.4, hgt=-1.0, ao=0.85)
    mull = c.rect(0.495, 0.505, 0.27, 0.9) + c.rect(0.2, 0.8, 0.70, 0.71)
    c.lay(np.clip(mull, 0, 1), (0.12, 0.12, 0.12), rough=0.4, metal=0.8, hgt=-0.8)
    c.lay(c.rect(0.0, 1.0, 0.0, 0.04), (0.8, 0.8, 0.8), hgt=0.3)           # string course at the floor line
    return 6.0


def curtain(c):
    shade = 0.85 + 0.15 * (np.floor(c.X) + 2 * np.floor(c.Y)) % 3 / 2      # panes differ a little
    c.col[:] = (0.42 * shade)[..., None]
    c.rough[:], c.metal[:] = 0.05, 0.9
    c.lay(c.rect(0.0, 1.0, 0.0, 0.2), (0.22, 0.22, 0.23), rough=0.12, metal=0.85, hgt=-0.2)   # spandrel band
    frame = 1 - c.rect(0.025, 0.975, 0.015, 0.985)
    c.lay(frame, (0.25, 0.25, 0.26), rough=0.35, metal=1.0, hgt=0.6, ao=0.8)
    return 3.0


def panel(c):
    k = (np.floor(c.X) * 3 + np.floor(c.Y) * 7) % 4
    c.col *= (0.9 + 0.035 * k + c.noise(8, 3, 0.015))[..., None]
    c.rough[:], c.metal[:] = 0.35 + 0.03 * k, 0.85
    joint = 1 - c.rect(0.012, 0.988, 0.012, 0.988)
    c.lay(joint, (0.08, 0.08, 0.08), rough=0.8, metal=0.2, hgt=-1.0, ao=0.5)
    return 4.0


PAINTERS = dict(punched=punched, curtain=curtain, panel=panel)


def _save(arr, path, quality):
    import bpy
    img = bpy.data.images.new('tile', N, N, alpha=False)
    rgba = np.ones((N, N, 4), np.float32)
    rgba[..., :3] = np.clip(arr[::-1], 0, 1)
    img.pixels.foreach_set(rgba.ravel())
    img.filepath_raw, img.file_format = path, 'JPEG'
    img.save(quality=quality)
    bpy.data.images.remove(img)


def tile_files(name):
    return {k: f'tile_{name}_{k}.jpg' for k in QUALITY}


def paint(out_dir):
    """Writes every tile's three maps; returns {tile: {map: path}}."""
    out = {}
    for name, fn in PAINTERS.items():
        c = Canvas()
        depth = fn(c)
        maps = dict(diff=np.clip(c.col, 0, 1) ** (1 / 2.2), nor=c.normal(depth),
                    arm=np.dstack([c.ao, np.clip(c.rough, 0.04, 1), np.clip(c.metal, 0, 1)]))
        out[name] = {}
        for k, f in tile_files(name).items():
            out[name][k] = os.path.join(out_dir, f)
            _save(maps[k], out[name][k], QUALITY[k])
    return out


def blender_materials(tiles):
    """name -> bpy material: Principled with the tile (repeating) times the colour, for the renders."""
    import bpy
    mats = {}
    images = {}
    for name, spec in MATS.items():
        m = bpy.data.materials.new(name)
        nt = m.node_tree
        b = nt.nodes['Principled BSDF']
        if 'tile' in spec:
            t = spec['tile']
            for k in ('diff', 'nor', 'arm'):
                if (t, k) not in images:
                    images[t, k] = bpy.data.images.load(tiles[t][k])
                    if k != 'diff':
                        images[t, k].colorspace_settings.name = 'Non-Color'
            tex = {k: nt.nodes.new('ShaderNodeTexImage') for k in ('diff', 'nor', 'arm')}
            for k, n in tex.items():
                n.image = images[t, k]
                n.extension = 'REPEAT'
            mul = nt.nodes.new('ShaderNodeMix')
            mul.data_type, mul.blend_type = 'RGBA', 'MULTIPLY'
            mul.inputs['Factor'].default_value = 1.0
            mul.inputs['B'].default_value = (*spec['color'], 1)
            nt.links.new(tex['diff'].outputs['Color'], mul.inputs['A'])
            nt.links.new(mul.outputs['Result'], b.inputs['Base Color'])
            sep = nt.nodes.new('ShaderNodeSeparateColor')
            nt.links.new(tex['arm'].outputs['Color'], sep.inputs['Color'])
            nt.links.new(sep.outputs['Green'], b.inputs['Roughness'])
            nt.links.new(sep.outputs['Blue'], b.inputs['Metallic'])
            nm = nt.nodes.new('ShaderNodeNormalMap')
            nt.links.new(tex['nor'].outputs['Color'], nm.inputs['Color'])
            nt.links.new(nm.outputs['Normal'], b.inputs['Normal'])
        else:
            b.inputs['Base Color'].default_value = (*spec['color'], 1)
            b.inputs['Roughness'].default_value = spec['rough']
            b.inputs['Metallic'].default_value = spec['metal']
        mats[name] = m
    return mats


def gltf_material(name, tex_index):
    """The glTF material for a name; tex_index(tile, map) -> texture index in the file."""
    s = MATS[name]
    if 'tile' not in s:
        return dict(name=name, pbrMetallicRoughness=dict(baseColorFactor=[*s['color'], 1.0], metallicFactor=s['metal'],
                                                         roughnessFactor=s['rough']))
    t = s['tile']
    return dict(name=name,
                pbrMetallicRoughness=dict(baseColorFactor=[*s['color'], 1.0], baseColorTexture={'index': tex_index(t, 'diff')},
                                          metallicRoughnessTexture={'index': tex_index(t, 'arm')}),
                normalTexture={'index': tex_index(t, 'nor')}, occlusionTexture={'index': tex_index(t, 'arm')})
