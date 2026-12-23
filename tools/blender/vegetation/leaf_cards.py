# Leaf-cluster cards for the engine's trees, modelled and baked in Blender (one command rebuilds the image from nothing):
#
#   blender -b --factory-startup -P tools/blender/vegetation/leaf_cards.py -- [--out samples/public/atlanta/trees/leaf-cards.webp]
#
# Four branches of the trees of the American South-East, each a stem with seven sprays of shoots and leaves (the pine: limbs and brushes of needles)
# as geometry, rendered from above (orthographic, EEVEE, transparent film) into 2 x 2 tiles of 560 px, and to their
# right a 160 px strip of bark, 1280 x 1120 in all:
#
#   top-left  willow oak   (narrow lanceolate leaves on fine twigs)        -> the engine's 'plane' region
#   top-right water oak    (spatulate leaves, half of them three-lobed)    -> 'small' (also crape myrtle and dogwood)
#   bot-left  magnolia     (glossy leaves in whorls, a few pale backs)     -> 'cypress'
#   bot-right loblolly     (needles in sheathed threes, in brushes; cones) -> 'pine'
#   right strip bark       (ridges, furrows, lichen; wraps left to right)  -> 'barkDark'
#
# The tile contract (src/world/VegTextures.js, makeVegAtlas(seed, leaves) and LEAF_SPRAYS): a tile is one branch, whose
# stem enters at the bottom centre and runs straight up; its seven sprays each stay inside a kite of their own (SPRAYS
# below, the same table as LEAF_SPRAYS: change both), with clear gaps between them. The far level draws the whole tile as
# one card; the hero level draws each kite as a card of its own, turned out of the branch's plane (VegModels.js crown),
# so the two levels show the same leaves at the same size. Leaves and shoots end where they end: a kite's edge cuts
# none (what would cross it is left out), so no card has a drawn edge. The loblolly's tile has no kites: it is one flat
# bough with brushes of needles at its twigs' ends, inside the pentagon that both levels draw it as (pad() there: change
# both). The strip is one trunk's bark unrolled: its
# left edge continues its right edge, and its top is the trunk's foot.
#
# Colour is close to albedo (the engine lights the card again): a white sky and a soft sun from above bake only the
# shading inside the cluster, leaf over leaf. Every leaf is a mesh with its species' outline, a petiole, a fold along
# the midrib, a droop and its own tint; the midrib, the veins and the wear are painted per species (texture() below)
# and mapped along the leaf. The water oak's pale shoot tips are what the engine's flower tint (Vegetation.js) turns
# pink on a crape myrtle: it scales with a texel's brightness, so only pale texels can read as flowers.
# The bark is a height field (bark() below) shaded by its own relief, since no sun suits every side of a trunk.
import bpy, bmesh, math, random, sys, os, tempfile
import numpy as np
from mathutils import Vector

argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
HERE = os.path.dirname(os.path.abspath(__file__))
OUT = argv[argv.index('--out') + 1] if '--out' in argv else os.path.normpath(os.path.join(HERE, '../../../samples/public/atlanta/trees/leaf-cards.webp'))
PX, TILE = 1280, 560  # 560 px per tile (the engine scales a tile into a 736 px region)
STRIP = PX - 2 * TILE
Z = Vector((0, 0, 1))
# the sprays' kites: where on the stem (x = .5) the spray starts, its heading (0 up the tile, positive left), its length and
# its half-width, which it has at KITE of its length (tile units; packed by hand and a small search: 45 % of the tile)
KITE = .52
SPRAYS = [(.523, -.011, .456, .15), (.495, 1.102, .538, .18), (.456, -1.04, .55, .179), (.304, 1.069, .32, .098),
          (.265, -1.192, .393, .125), (.134, 1.386, .487, .157), (.152, -1.687, .332, .106)]
lin = lambda c: np.array(c) ** 2.2                         # sRGB -> linear
hv = lambda a: Vector((-math.sin(a), math.cos(a), 0))      # heading a in the card plane: 0 is up the tile, positive turns left

# ------------------------------------------------------------------ species table (tile units: a tile is 1 x 1)
# A leaf's outline is (s, half-width) pairs, both as fractions of its length, s = 0 at the twig: the petiole first.
WILLOW = [(0, .013), (.05, .013), (.10, .04), (.20, .078), (.33, .100), (.47, .104), (.62, .092), (.76, .068), (.88, .038), (.96, .016), (1, .004)]
WATER = [(0, .016), (.07, .016), (.14, .042), (.30, .078), (.48, .128), (.64, .188), (.76, .228), (.85, .236), (.92, .198), (.97, .12), (1, .03)]
WATER3 = [(0, .016), (.07, .016), (.14, .042), (.30, .072), (.46, .112), (.60, .172), (.70, .236), (.76, .25), (.81, .2), (.85, .145), (.90, .135), (.95, .1), (1, .03)]
MAGNOLIA = [(0, .022), (.09, .022), (.13, .05), (.22, .125), (.34, .19), (.48, .225), (.62, .22), (.75, .18), (.86, .115), (.94, .05), (1, .006)]
SHOOT_TIP = [(0, .04), (.12, .04), (.3, .22), (.55, .3), (.8, .24), (.94, .1), (1, .02)]  # a young leaf of a pale shoot tip
NEEDLE = [(0, .0026), (.09, .0023), (.5, .0018), (1, .0010)]  # (s, half-width in tile units): the sheath, then the needle

# L leaf length; wmax the widest half-width the texture spans; pet the petiole's share of the length; veins pairs of
# side veins, vang how far they sweep toward the tip, midw the midrib's width (of wmax); col / mid / back the blade,
# its midrib and its underside (sRGB); every the spacing of a spray's side shoots, inter the spacing of leaves along a
# shoot, spread the angles they stand off it at, tipN leaves at a shoot's end, flip the share of leaves seen from below; fold / droop / wave how far a blade
# folds along its midrib, hangs and ripples; twigR the stem's radius; pale the share of shoots that end in a spray of
# young leaves of colour tip; fasc fascicles to a brush. A tile is 1.8 to 3.1 m on a tree (VegModels.js SE).
SPECIES = {
    'willow': dict(tile=(0, 1), L=.054, outlines=[WILLOW], wmax=.12, pet=.07, veins=7, vang=.085, midw=.19,
                   col=(.37, .575, .19), mid=(.56, .68, .32), back=(.47, .59, .36), twig=(.30, .25, .20), rough=.55,
                   fold=.4, droop=.16, twigR=.0075, every=.042, inter=.0084, tipN=3, flip=.05, spread=(.3, .85)),
    'water': dict(tile=(1, 1), L=.052, outlines=[WATER, WATER, WATER3, WATER3, WATER3], wmax=.28, pet=.09, veins=6, vang=.235, midw=.09,
                  col=(.32, .53, .21), mid=(.50, .63, .32), back=(.42, .55, .37), tip=(.64, .75, .48), twig=(.29, .25, .21), rough=.6,
                  fold=.32, droop=.12, twigR=.0078, every=.049, inter=.0140, tipN=3, flip=.05, spread=(.4, 1.0), pale=.13),
    'magnolia': dict(tile=(0, 0), L=.056, outlines=[MAGNOLIA], wmax=.26, pet=.11, veins=10, vang=.15, midw=.06,
                     col=(.21, .39, .17), mid=(.50, .60, .27), back=(.55, .55, .40), twig=(.30, .28, .21), rough=.42,
                     fold=.2, droop=.22, wave=.012, twigR=.0100, every=.056, inter=.0135, tipN=5, flip=.08, room=.6, spread=(.45, 1.15)),
    'loblolly': dict(tile=(1, 0), needles=True, L=.066, col=(.25, .42, .235), dead=(.50, .36, .20), sheath=(.42, .34, .26),
                     twig=(.31, .24, .18), rough=.6, twigR=.0085, every=.08, fasc=64),
}
TW, TH, NCOL = 64, 256, 5  # a species' texture: columns of TW x TH px (two healthy leaves, a worn one, the underside, a shoot tip)

# ------------------------------------------------------------------ painted detail (numpy)
def pnoise(rs, shape, fx, fy, x0=0, y0=0):
    """Smooth noise that tiles both ways (white noise filtered in the Fourier domain), unit variance: detail within
    fx, fy cycles per image width and height of x0, y0 (0, 0: plain low-passed noise; x0 = 7: seven waves across)."""
    h, w = shape
    f = np.fft.rfft2(rs.standard_normal(shape))
    f *= np.exp(-((np.fft.rfftfreq(w)[None, :] * w - x0) / fx) ** 2 - ((np.abs(np.fft.fftfreq(h))[:, None] * h - y0) / fy) ** 2)
    n = np.fft.irfft2(f, s=shape)
    return (n - n.mean()) / n.std()

def blur(a, sigma):
    f = np.fft.rfft2(a)
    f *= np.exp(-2 * (np.pi * sigma) ** 2 * (np.fft.rfftfreq(a.shape[1])[None, :] ** 2 + np.fft.fftfreq(a.shape[0])[:, None] ** 2))
    return np.fft.irfft2(f, s=a.shape)

def mix(a, b, t):
    return a + (np.asarray(b) - a) * t[..., None]

def texture(name, S, seed):
    """A species' leaf (or needle) colours, sRGB: V runs along the leaf from the twig, X across it (-1 .. 1 = wmax)."""
    rs = np.random.RandomState(seed)
    V, X = np.mgrid[0:TH, 0:TW]
    V, X = (V + .5) / TH, (X + .5) / TW * 2 - 1
    cols = []
    for k in range(NCOL):
        if S.get('needles'):
            if k == 3:  # a cone's scales: a diamond lattice, each scale lighter toward its tip
                c = mix(np.ones((TH, TW, 3)) * (.25, .17, .11), (.56, .43, .29), np.abs(np.sin(np.pi * (X * 3 + V * 9)) * np.sin(np.pi * (X * 3 - V * 9))) ** .7)
            else:       # a needle: the papery sheath at its foot, then green, darker toward the tip (k = 2: a dead brown one)
                c = mix(np.ones((TH, TW, 3)) * (S['dead'] if k == 2 else S['col']) * (1.1 - .22 * V)[..., None], S['sheath'], (V < .09) * 1.0)
        else:
            c = np.ones((TH, TW, 3)) * (S['back'] if k == 3 else S.get('tip', S['col']) if k == 4 else S['col'])
            c *= (1 + .03 * pnoise(rs, (TH, TW), 3, 8))[..., None]                                   # mottling
            vein = np.exp(-((((V - S['vang'] * np.abs(X) ** 1.2) * S['veins'] + .3 * k) % 1 - .5) / .17) ** 2) * (1 - .55 * np.abs(X))
            rib = np.exp(-(X / (S['midw'] * (1.15 - .8 * V))) ** 2)                                  # the midrib, tapering
            c = mix(c, S['mid'], np.clip((.2 if k == 3 else .1) * vein + .6 * rib, 0, 1))
            if k == 2:  # wear: a few dead spots with yellow halos, and a browned tip
                spot = sum(np.exp(-(((X - x0) * S['wmax']) ** 2 + (V - v0) ** 2) / r ** 2) for x0, v0, r in zip(rs.uniform(-.7, .7, 3), rs.uniform(.25, .95, 3), rs.uniform(.02, .04, 3)))
                spot = np.maximum(spot, np.clip((V - .88) / .1, 0, 1) * (pnoise(rs, (TH, TW), 4, 6) > .2))
                c = mix(mix(c, (.62, .62, .28), np.clip(spot * 1.3, 0, 1)), (.36, .27, .17), np.clip(spot * 2.6 - 1, 0, 1))
            c = mix(c, np.array(S['mid']) * (.95, .9, .8), (V < S['pet']) * 1.0)                      # the petiole
        cols.append(c)
    px = np.clip(np.concatenate(cols, 1), 0, 1)
    img = bpy.data.images.new(name, TW * NCOL, TH, alpha=False)
    img.pixels.foreach_set(np.dstack([px, np.ones(px.shape[:2])]).astype(np.float32).ravel())  # row 0 is V = 0: Blender images start at the bottom
    return img

def bark(seed=11):
    """The bark strip, sRGB, top row first (the trunk's foot): plates that run up the trunk (the cells of a stretched,
    warped Voronoi pattern) between furrows of uneven width that show the redder inner bark; each plate domed, rough
    and of its own tone; grey-green lichen on the plates, moss and damp at the foot, dark runs. The shading is the
    relief's own: a face turned up the trunk catches the sky, a furrow is occluded. Every pattern tiles left to
    right. A pine's trunk stretches the strip 2.4 times as far up as an oak's (VegModels.js): longer plates."""
    rs = np.random.RandomState(seed)
    w, h = 2 * STRIP, 4 * TILE  # worked at twice the size, averaged down
    N = lambda *a: pnoise(rs, (h, w), *a)
    Y, X = np.mgrid[0:h, 0:w].astype(np.float32)
    xw, yw = X + 9 * N(4, 9) + 1.5 * N(26, 60), Y + 70 * N(3, 8) + 6 * N(20, 70)
    nx, ny = 15, 13             # plates round the trunk and up the strip
    qx = ((np.arange(nx)[None, :] + rs.uniform(0, 1, (ny, nx))) * w / nx).ravel()
    qy = ((np.arange(ny)[:, None] + rs.uniform(0, 1, (ny, nx))) * h / ny).ravel()
    f1 = np.full((h, w), 1e9, np.float32); f2 = f1.copy(); cell = np.zeros((h, w), np.int32)
    for k in range(nx * ny):
        d = np.hypot((xw - qx[k] + w / 2) % w - w / 2, ((yw - qy[k] + h / 2) % h - h / 2) / 8)
        near = d < f1
        f2 = np.where(near, f1, np.minimum(f2, d)); cell[near] = k; f1 = np.where(near, d, f1)
    cv, hue, e = rs.uniform(0, 1, nx * ny)[cell], rs.uniform(-1, 1, nx * ny)[cell], f2 - f1
    ridge = np.clip(e / (7 * np.clip(1 + .9 * N(5, 9), .6, 2.4)), 0, 1); ridge = ridge * ridge * (3 - 2 * ridge)
    H = ridge * (.7 + .3 * np.tanh(e / 16)) * (.8 + .3 * cv) + ridge * (.1 * N(50, 350) + .1 * N(45, 12))
    gx, gy = (np.roll(H, -1, 1) - np.roll(H, 1, 1)) * 3.2, (np.roll(H, -1, 0) - np.roll(H, 1, 0)) * 3.2
    light = np.clip((1 - .4 * gy) / np.sqrt(1 + gx * gx + gy * gy), .62, 1.12)
    light *= np.clip(1 - .5 * (blur(H, 7) - H), .7, 1.06) * np.clip(1 - .3 * (blur(H, 24) - H), .84, 1.05)
    light *= 1 - .14 * np.clip(N(3, 2.2) - .2, 0, 1) - .15 * np.clip(1 - Y / (.07 * h), 0, 1)
    alb = lin((.395, .365, .325)) * (.9 + .2 * cv[..., None]) * (1 + hue[..., None] * np.array((.05, 0, -.06)))
    alb = mix(np.ones((h, w, 3)) * lin((.285, .23, .195)), alb, np.clip(H / .55, 0, 1))
    lichen = np.clip((N(9, 36) - .95) / .3, 0, 1) * np.clip((H - .45) / .25, 0, 1) * (.75 + .25 * np.clip(N(60, 400), -1, 1))
    alb = mix(alb, lin((.56, .60, .51)), .5 * lichen)
    alb = mix(alb, lin((.26, .31, .17)), .45 * np.clip(1 - Y / (.16 * h), 0, 1) * np.clip(.5 + .5 * N(6, 20), 0, 1))
    rgb = (alb * light[..., None]).reshape(h // 2, 2, w // 2, 2, 3).mean((1, 3))
    return np.clip(rgb, 0, 1) ** (1 / 2.2)

# ------------------------------------------------------------------ scene
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
for eng in ('BLENDER_EEVEE', 'BLENDER_EEVEE_NEXT'):
    try:
        sc.render.engine = eng; break
    except TypeError:
        pass
sc.render.resolution_x = sc.render.resolution_y = 2 * TILE  # the four tiles; the strip is joined on after the render
sc.render.film_transparent = True
sc.render.dither_intensity = 0
sc.view_settings.view_transform = 'Standard'
sc.view_settings.look = 'None'
sc.eevee.taa_render_samples = 64
world = bpy.data.worlds.new('sky'); sc.world = world
world.use_nodes = True
bg = world.node_tree.nodes['Background']; bg.inputs['Color'].default_value = (1, 1, 1, 1); bg.inputs['Strength'].default_value = .38

cam_data = bpy.data.cameras.new('cam'); cam_data.type = 'ORTHO'; cam_data.ortho_scale = 2.0
cam = bpy.data.objects.new('cam', cam_data); cam.location = (1.0, 1.0, 5.0); sc.collection.objects.link(cam); sc.camera = cam
sun_data = bpy.data.lights.new('sun', 'SUN'); sun_data.energy = 2.6; sun_data.angle = math.radians(10)
sun = bpy.data.objects.new('sun', sun_data); sun.rotation_euler = (math.radians(36), math.radians(-20), 0); sc.collection.objects.link(sun)

def material(name, rough, image=None):
    """Base colour: the mesh's 'tint' colours, times the species' texture on leaves (twigs carry their colour in the tint)."""
    m = bpy.data.materials.new(name); m.use_nodes = True
    nt = m.node_tree; p = nt.nodes['Principled BSDF']
    p.inputs['Roughness'].default_value = rough
    p.inputs['Specular IOR Level'].default_value = .5 if rough < .5 else .25
    tint = nt.nodes.new('ShaderNodeAttribute'); tint.attribute_name = 'tint'
    if image:
        tex = nt.nodes.new('ShaderNodeTexImage'); tex.image = image; tex.extension = 'EXTEND'
        mul = nt.nodes.new('ShaderNodeVectorMath'); mul.operation = 'MULTIPLY'
        nt.links.new(tex.outputs['Color'], mul.inputs[0]); nt.links.new(tint.outputs['Color'], mul.inputs[1])
        nt.links.new(mul.outputs['Vector'], p.inputs['Base Color'])
    else:
        nt.links.new(tint.outputs['Color'], p.inputs['Base Color'])
    return m

TWIG = material('twig', .85)

# ------------------------------------------------------------------ builders
def cluster(name, S, seed):
    rnd = random.Random(seed)
    O = Vector((*S['tile'], 0)); kite = None  # kite: the spray being grown, (start, heading, length, half-width)
    bm = bmesh.new(); uvl = bm.loops.layers.uv.new('UVMap'); tl = bm.verts.layers.float_color.new('tint')
    twig = lin(S['twig'])
    depth = lambda z: .5 + .5 * max(0, min(1, (z + .07) / .1))  # leaves deep in the spray are darker

    def inside(p, room=0.0):
        """Whether p lies in the spray's kite (a pine: in the pad VegModels.js cuts from the tile), `room` or more from its edges."""
        if not kite:
            x, y = abs(p.x - O.x - .5), p.y - O.y; return y - .68 * x > .02 + room and y < .985 - room and x < .485 - .212 * max(0, y - .34) - room
        q, a, ln, w = kite; d = p - q; s = d.dot(hv(a)); t = abs(d.dot(hv(a - math.pi / 2)))
        return min((s * w - t * KITE * ln) / math.hypot(w, KITE * ln), ((ln - s) * w - t * (1 - KITE) * ln) / math.hypot(w, (1 - KITE) * ln)) > room

    def quad(vs, uvs=None, mat=0):
        f = bm.faces.new(vs); f.material_index = mat; f.smooth = True
        if uvs:
            for loop, uv in zip(f.loops, uvs): loop[uvl].uv = uv

    def reach(p, a, want, room):  # a shoot's length, so that its end keeps `room` for its last leaves
        while want > .01 and not inside(p + hv(a) * want, room): want -= .006
        return want

    def shoot(p, a, length, r0, r1, rise=0, shade=1.0, sides=5, wander=1.0):
        """A twig from p along heading a: it bends a little, kinks at its nodes, tapers and ends in a bud.
        Returns its points and their headings."""
        n = max(2, round(length / .022)); bend = rnd.uniform(-.35, .35) * wander / n
        pts, hs = [p.copy()], [a]
        for i in range(n):
            a += bend + .09 * wander * (1 if i % 2 else -1) * rnd.uniform(.3, 1)
            p = p + hv(a) * (length / n) + Z * (rise / n + rnd.uniform(-.002, .002))
            pts.append(p); hs.append(a)
        col = (*(twig * shade * rnd.uniform(.8, 1.2)), 1)
        rings = []
        for k, q in enumerate(pts):
            d = hv(hs[k]); s = d.cross(Z); r = r0 + (r1 - r0) * k / n
            rings.append([bm.verts.new(q + (s * math.cos(j * 2 * math.pi / sides) + Z * math.sin(j * 2 * math.pi / sides)) * r) for j in range(sides)])
        rings.append([bm.verts.new(pts[-1] + hv(a) * r1 * 2.5)] * sides)
        for ring in rings:
            for v in ring: v[tl] = col
        for ra, rb in zip(rings, rings[1:]):
            for j in range(sides):
                k = (j + 1) % sides
                quad((ra[j], ra[k], rb[k], rb[j]) if rb[j] is not rb[k] else (ra[j], ra[k], rb[j]), mat=1)
        return pts, hs

    def along(sh, t):  # the point and heading at fraction t of a shoot
        pts, hs = sh; f = t * (len(pts) - 1); i = min(len(pts) - 2, int(f))
        return pts[i].lerp(pts[i + 1], f - i), hs[i + 1]

    def leaf(base, a, young=0.0, L=None, outline=None, column=None):
        """One leaf: petiole at `base`, heading a, tilted out of the card plane, rolled about its own axis (a few
        show their underside), folded along the midrib, drooping and a little sickle-shaped, with its own tint."""
        base = base + Vector((rnd.uniform(-.002, .002), rnd.uniform(-.002, .002), rnd.uniform(-.008, .008)))
        L = (L or S['L']) * rnd.uniform(.72, 1.18)
        if not (inside(base + hv(a) * L) and inside(base + hv(a) * L * .6 + hv(a + 1.57) * L * .14) and inside(base + hv(a) * L * .6 - hv(a + 1.57) * L * .14)): return
        e = rnd.gauss(0, .42); d = hv(a) * math.cos(e) + Z * math.sin(e); up0 = Z * math.cos(e) - hv(a) * math.sin(e)
        roll = rnd.gauss(0, .55) + (math.pi if rnd.random() < S['flip'] else 0)
        up = up0 * math.cos(roll) + d.cross(up0) * math.sin(roll); side = d.cross(up)
        fold, droop, sway, asym = S['fold'] * rnd.uniform(.3, 1.4), S['droop'] * rnd.uniform(.2, 1.8), rnd.gauss(0, .07), rnd.gauss(0, .06)
        wave, ph = S.get('wave', 0) * L, rnd.uniform(0, 6.28)
        k = column if column is not None else 3 if up.z < 0 else 2 if rnd.random() < .04 else rnd.randrange(2)
        v = 1.12 * math.exp(rnd.gauss(0, .22)) * depth(base.z) * (.8 + .35 * min(1, (base - kite[0]).length / kite[2])); h = 0 if column else rnd.gauss(0, 1) + young  # value; hue: yellower above 0, bluer below
        tint = [v * (1 + .1 * h), v * (1 + .03 * h), v * (1 - .14 * h)]
        q = rnd.random()
        if column is None and q < .012: tint = [tint[0] * 2.1, tint[1] * 1.5, tint[2] * .5]      # yellowed
        elif column is None and q < .02: tint = [tint[0] * 1.9, tint[1] * .95, tint[2] * .55]    # browned
        tint = (*(max(.05, c) for c in tint), 1)
        rows = []
        for s, w in outline or rnd.choice(S['outlines']):
            c = base + d * (L * s) - Z * (droop * L * s * s) + side * (sway * L * s * s)
            wl, wr, g = w * L * (1 + asym), w * L * (1 - asym), w / S['wmax']
            P = (c - side * wl + up * (fold * wl + wave * g * math.sin(s * 9 + ph)), c, c, c + side * wr + up * (fold * wr + wave * g * math.sin(s * 11 + ph + 2)))
            vs = [bm.verts.new(p) for p in P]  # the midrib twice: each half shades as its own face, so the fold shows
            for vert in vs: vert[tl] = tint
            rows.append((vs, [((k + .5 + .48 * max(-1, min(1, x / (S['wmax'] * L)))) / NCOL, s) for x in (-wl, 0, 0, wr)]))
        for (va, ua), (vb, ub) in zip(rows, rows[1:]):
            for j in (0, 2): quad((va[j], va[j + 1], vb[j + 1], vb[j]), (ua[j], ua[j + 1], ub[j + 1], ub[j]))

    def fascicle(base, a, L, tint):
        """Three needles from one sheath: thin ribbons facing the camera, a little bowed (one fascicle in forty is dead)."""
        k = 2 if rnd.random() < .025 else rnd.randrange(2)
        col = (1, 1, 1, 1) if k == 2 else tint
        for i in range(3):
            e = rnd.uniform(-.3, .45); d = hv(a + rnd.gauss(0, .11)) * math.cos(e) + Z * math.sin(e); side = d.cross(Z).normalized(); bow = rnd.gauss(0, .05)
            rows = []
            for s, w in NEEDLE:
                c = base + d * (L * s) - Z * (.1 * L * s * s) + side * (bow * L * s * (1 - s))
                vs = [bm.verts.new(c - side * w), bm.verts.new(c + side * w)]
                for vert in vs: vert[tl] = col
                rows.append((vs, [((k + .3) / NCOL, s), ((k + .7) / NCOL, s)]))
            for (va, ua), (vb, ub) in zip(rows, rows[1:]): quad((va[0], va[1], vb[1], vb[0]), (ua[0], ua[1], ub[1], ub[0]))

    def cone(p, a, L):
        """A pine cone: an ovoid of 8 sides, its scales from the texture's cone column."""
        d = (hv(a) + Z * .3).normalized(); s = d.cross(Z).normalized(); u = s.cross(d); col = (*([rnd.uniform(.8, 1.1)] * 3), 1)
        rings = []
        for t in (0, .1, .28, .5, .72, .9, 1):
            r = L * (.02 + .3 * math.sin(math.pi * t ** .85) ** .8)
            rings.append(([bm.verts.new(p + d * (L * t) + (s * math.cos(j * math.pi / 4) + u * math.sin(j * math.pi / 4)) * r) for j in range(8)], t))
            for vert in rings[-1][0]: vert[tl] = col
        for (ra, ta), (rb, tb) in zip(rings, rings[1:]):
            for j in range(8):
                k = (j + 1) % 8; u0, u1 = (3 + j / 8) / NCOL, (3 + (j + 1) / 8) / NCOL
                quad((ra[j], ra[k], rb[k], rb[j]), ((u0, ta), (u1, ta), (u1, tb), (u0, tb)))

    if S.get('needles'):
        # a pine's tile is one flat branch seen from above, without sprays: limbs left and right of the stem, twigs on their
        # outer halves, and at every twig's end a brush of needles that all lean forward (shorter and paler where it is this
        # year's candle); bare scaly wood behind the brushes, sky between them, and nothing trimmed: the rim is needle tips
        stem = shoot(O + Vector((.5, .012, -.02)), 0, .72, S['twigR'] * 1.25, S['twigR'] * .4, shade=.85, wander=.4)
        twigs, n, r = [(stem, .84)], 10, S['twigR']
        for k in range(n):
            t = (k + rnd.uniform(.3, .7)) / n; p, h = along(stem, .15 + .77 * t); sd = 1 if k % 2 else -1
            a = h + sd * (1.22 - .6 * t + rnd.uniform(-.12, .12)); ln = reach(p, a, (.5 - .3 * t) * rnd.uniform(.72, 1.1), S['L'] * .95)
            limb = shoot(p, a, ln, r * .62, r * .32, rise=rnd.uniform(-.02, .03), shade=.95, wander=.8); twigs.append((limb, max(.2, 1 - .1 / ln)))
            m = round(ln / S['every'])
            for j in range(m):
                p2, h2 = along(limb, .34 + .58 * (j + rnd.uniform(.2, .8)) / m); a2 = h2 + (1 if (j + k) % 2 else -1) * rnd.uniform(.5, .95)
                l2 = reach(p2, a2, rnd.uniform(.06, .14), S['L'] * .9)
                if l2 > .025: twigs.append((shoot(p2, a2, l2, r * .36, r * .24, rise=rnd.uniform(-.03, .03), shade=1.1), max(.05, 1 - .075 / l2)))
            if k in (1, 4): cone(along(limb, .3)[0] + Z * .012, a + rnd.uniform(-.5, .5), rnd.uniform(.028, .033))
        for sh, t0 in twigs:
            young = rnd.random() < .16; size = rnd.uniform(.6, .75) if young else rnd.uniform(.8, 1.1)
            v = math.exp(rnd.gauss(0, .24)) * depth(sh[0][-1].z) * (1.2 if young else 1); h0 = rnd.gauss(0, 1) + (1.2 if young else 0)
            for i in range(int(S['fasc'] * size)):
                u = rnd.random() ** 1.3; p, h = along(sh, 1 - u * (1 - t0)); g = v * rnd.uniform(.7, 1.3)
                fa = h + rnd.choice((-1, 1)) * abs(rnd.gauss(.12 + .7 * u, .4)); L = S['L'] * size * rnd.uniform(.55, 1.15)
                if inside(p + hv(fa) * L): fascicle(p + Z * rnd.uniform(-.006, .01), fa, L, (g * (1 + .08 * h0), g * (1 + .03 * h0), g * (1 - .1 * h0), 1))
        SP = ()
    else: stem, SP = shoot(O + Vector((.5, .012, -.02)), 0, SPRAYS[0][0] - .012, S['twigR'] * 1.25, S['twigR'] * .62, shade=.85, wander=.12), SPRAYS
    for y, head, ln, w in SP:
        q, _ = along(stem, (y - .012) / (SPRAYS[0][0] - .012)); kite = (O + Vector((.5, y, 0)), head, ln, w)
        for back in (0, 1):
            # a broadleaf spray: side shoots left and right of the axis, some forked, each as long as chance and the kite let
            # it, so that shoots stand out at the rim and sky shows between them; leaves alternating along them (younger and
            # paler toward a shoot's end) and fanned at its tip. A second, thinner layer behind the first and in its shade: depth
            a0 = head + rnd.uniform(-.1, .1) + .12 * back; La = ln * rnd.uniform(.72, .84) * (1 - .25 * back)
            if S.get('room'): La = reach(q, a0, La, S['L'] * S['room'])  # (room for the leaves at its end: no bare tip)
            axis = shoot(q - Z * .03 * back, a0, La, S['twigR'] * (.62 - .15 * back), S['twigR'] * .24, shade=.95, rise=rnd.uniform(-.01, .02))
            n = max(3, round(ln * .8 / S['every'] * (1 - .4 * back)))
            leafy = [(axis, .3)]
            for k in range(n):
                t = .1 + .84 * (k + rnd.uniform(.15, .85)) / n; p, h = along(axis, t)
                a = h + (1 if (k + back) % 2 else -1) * (1.0 - .35 * t + rnd.uniform(-.2, .2)); Ls = reach(p, a, w * rnd.uniform(.35, 1.35), S['L'] * .55)
                if Ls < .012: continue
                b = shoot(p, a, Ls, S['twigR'] * .32, S['twigR'] * .17, rise=rnd.uniform(-.025, .025), shade=1.15); leafy.append((b, .08))
                if Ls > .07 and rnd.random() < .5:
                    p2, h2 = along(b, rnd.uniform(.3, .6)); a2 = h2 + rnd.choice((-1, 1)) * rnd.uniform(.5, .8); L2 = reach(p2, a2, rnd.uniform(.03, .07), S['L'] * .55)
                    if L2 > .012: leafy.append((shoot(p2, a2, L2, S['twigR'] * .24, S['twigR'] * .15, shade=1.2), .1))
            for sh, t0 in leafy:
                m = max(1, int(sum((b - a).length for a, b in zip(sh[0], sh[0][1:])) * (1 - t0) / S['inter']))
                for i in range(m):
                    p, h = along(sh, t0 + (1 - t0) * (i + .6 * rnd.random()) / m)
                    leaf(p, h + (1 if i % 2 else -1) * rnd.uniform(*S['spread']), .5 * i / m)
                p, h = sh[0][-1], sh[1][-1]
                for i in range(S['tipN']): leaf(p, h + (i - (S['tipN'] - 1) / 2) * .45 + rnd.gauss(0, .15), .6)
                if not back and rnd.random() < S.get('pale', 0):  # a pale shoot tip: a spray of small young leaves over the last leaves
                    Lp = rnd.uniform(.03, .045)
                    for i in range(rnd.randint(12, 17)):
                        u = rnd.random()
                        leaf(p + hv(h) * (Lp * (u - .3)) + hv(h + 1.57) * rnd.gauss(0, .012 * (1.15 - u)) + Z * rnd.uniform(.01, .03), rnd.uniform(-3.14, 3.14), L=.026, outline=SHOOT_TIP, column=4)
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    me.materials.append(material(name, S['rough'], texture(name, S, seed))); me.materials.append(TWIG)
    sc.collection.objects.link(bpy.data.objects.new(name, me))

for i, (name, S) in enumerate(SPECIES.items()):
    cluster(name, S, 101 + 17 * i)

# ------------------------------------------------------------------ render, join the strip on, write
fmt = sc.render.image_settings
fmt.file_format = 'PNG'; fmt.color_mode = 'RGBA'
tmp = os.path.join(tempfile.mkdtemp(), 'tiles.png')
sc.render.filepath = tmp
bpy.ops.render.render(write_still=True)
tiles = bpy.data.images.load(tmp)
px = np.empty(4 * TILE * TILE * 4, np.float32); tiles.pixels.foreach_get(px)
img = np.zeros((2 * TILE, PX, 4), np.float32)  # bottom row first, as Blender keeps images
img[:, :2 * TILE] = px.reshape(2 * TILE, 2 * TILE, 4)
for k in (0, TILE):  # a clear gutter round every tile
    img[k:k + 5, :2 * TILE, 3] = img[k + TILE - 5:k + TILE, :2 * TILE, 3] = img[:, k:k + 5, 3] = img[:, k + TILE - 5:k + TILE, 3] = 0
img[:, 2 * TILE:, :3] = bark()[::-1]; img[:, 2 * TILE:, 3] = 1
for name, S in SPECIES.items():
    t = img[S['tile'][1] * TILE:(S['tile'][1] + 1) * TILE, S['tile'][0] * TILE:(S['tile'][0] + 1) * TILE]
    print(f"leaf_cards: {name} covers {(t[..., 3] > .5).mean():.2f} of its tile, mean colour {np.round(255 * (t[..., :3] * t[..., 3:]).sum((0, 1)) / t[..., 3].sum()).astype(int)}")
print('leaf_cards: bark mean colour', np.round(255 * img[:, 2 * TILE:, :3].mean((0, 1))).astype(int))
out = bpy.data.images.new('leaf-cards', PX, 2 * TILE, alpha=True)
out.pixels.foreach_set(img.ravel())
os.makedirs(os.path.dirname(OUT), exist_ok=True)
fmt.file_format = 'WEBP' if OUT.endswith('.webp') else 'PNG'; fmt.quality = 84
out.save_render(OUT, scene=sc)
os.remove(tmp); os.rmdir(os.path.dirname(tmp))
print('leaf_cards: wrote', OUT, os.path.getsize(OUT), 'bytes')
