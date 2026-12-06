# Leaf-cluster cards for the engine's trees, modelled and baked in Blender (one command rebuilds the image from nothing):
#
#   blender -b --factory-startup -P tools/blender/vegetation/leaf_cards.py -- [--out samples/public/atlanta/trees/leaf-cards.webp] [--png]
#
# Four twig clusters of the trees of the American South-East, each a real twig with its leaves (or needles) as
# geometry, rendered from above (orthographic, EEVEE, transparent film) into one 1280 x 1120 image: 2 x 2 tiles of
# 560 px on the left, and on the right a 160 px strip of furrowed oak / pine bark (a displaced mesh, lit across):
#
#   top-left  willow oak   (narrow lanceolate leaves on fine twigs)     -> the engine's 'plane' region
#   top-right water oak    (small spatulate leaves, some 3-lobed tips)  -> 'small'
#   bot-left  magnolia     (large glossy elliptic leaves, rusty backs)  -> 'cypress'
#   bot-right loblolly     (needles in threes, brush tufts)             -> 'pine'
#   right strip bark       (ridges and furrows, vertical)               -> 'barkDark'
#
# The tile contract (src/world/VegTextures.js, makeVegAtlas(seed, leaves)): each tile is one card; the twig enters at
# the bottom centre (the card's stem end) and the cluster fills an envelope of about 0.9 x 0.9 of the tile, with a
# clear margin so mip levels do not bleed. Colour is lit colour, not albedo: soft sky light plus a sun from above
# bakes the self-shadowing inside the cluster (the engine lights the card again with its crown normals, so keep the
# contrast moderate). Alpha is the film's.
#
# This is the INITIAL MODELLING pass (blockout of twig and leaf shapes, proportions, counts, a first bake). The
# detailing pass works on the hooks marked DETAIL below: leaf outlines (serration, lobes), leaf colour variation
# and wear, a vein / gloss treatment, petioles, needle sheaths, the bark (plates, lichen, a seamless left-right
# wrap: the strip wraps round the trunk), and a normal pass if the engine ever reads one.
import bpy, bmesh, math, random, sys, os
from mathutils import Vector, Matrix

argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
def arg(name, default=None):
    return argv[argv.index(name) + 1] if name in argv else default
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.normpath(os.path.join(HERE, '..', '..', '..'))
OUT = arg('--out', os.path.join(ROOT, 'samples/public/atlanta/trees/leaf-cards.webp'))
PX, TILE = 1280, 560  # the owner's render limit; 560 px per tile (the engine scales a tile into a 736 px region)

# ------------------------------------------------------------------ species table (tile units: a tile is 1 x 1)
# leaf: length, half-width outline w(t) (t = 0 petiole .. 1 tip), fold (V-fold of the midrib), curl (droop along the
# length), count (leaves on the cluster), colour (sRGB base), spread (hue/value jitter)
def lanceolate(t):  # willow oak: narrow, widest a little below the middle  DETAIL: slight bristle tip
    return 0.13 * math.sin(math.pi * t) ** 0.9 * (1.0 - 0.15 * t)
def spatulate(t):   # water oak: narrow base, wide rounded tip, sometimes three shallow lobes  DETAIL: lobe shapes
    return 0.30 * (t ** 0.9) * (1.0 - t) ** 0.32
def elliptic(t):    # magnolia: broad, thick, a blunt tip  DETAIL: wavy margin
    return 0.27 * math.sin(math.pi * t) ** 0.7

SPECIES = {
    'willow':  dict(tile=(0, 1), leaf=lanceolate, L=0.085, fold=0.25, curl=0.15, count=1500, twigs=12, twigR=0.010,
                    col=(0.27, 0.40, 0.10), spread=0.16, rough=0.65),
    'water':   dict(tile=(1, 1), leaf=spatulate, L=0.075, fold=0.2, curl=0.1, count=1150, twigs=11, twigR=0.011,
                    col=(0.21, 0.35, 0.085), spread=0.14, rough=0.55, lobes=0.35),
    'magnolia': dict(tile=(0, 0), leaf=elliptic, L=0.21, fold=0.18, curl=0.22, count=165, twigs=9, twigR=0.018,
                     col=(0.12, 0.24, 0.07), spread=0.12, rough=0.45, back=(0.27, 0.18, 0.09), backFrac=0.12),
    'loblolly': dict(tile=(1, 0), needles=True, L=0.16, count=1300, twigs=9, twigR=0.016,
                     col=(0.27, 0.37, 0.11), spread=0.15, rough=0.6),
}

# ------------------------------------------------------------------ scene
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
for eng in ('BLENDER_EEVEE', 'BLENDER_EEVEE_NEXT'):
    try:
        sc.render.engine = eng; break
    except TypeError:
        pass
sc.render.resolution_x, sc.render.resolution_y = PX, 2 * TILE
sc.render.film_transparent = True
sc.view_settings.view_transform = 'Standard'
sc.view_settings.look = 'None'
try:
    sc.eevee.taa_render_samples = 32
except AttributeError:
    pass
world = bpy.data.worlds.new('sky'); sc.world = world
world.use_nodes = True
bg = world.node_tree.nodes['Background']; bg.inputs['Color'].default_value = (0.62, 0.68, 0.75, 1); bg.inputs['Strength'].default_value = 0.85

cam_data = bpy.data.cameras.new('cam'); cam_data.type = 'ORTHO'; cam_data.ortho_scale = 2.0 * PX / (2 * TILE)  # the wider side: x 0 .. 2 + strip, y 0 .. 2
cam = bpy.data.objects.new('cam', cam_data); cam.location = (PX / (2 * TILE), 1.0, 5.0); sc.collection.objects.link(cam); sc.camera = cam
sun_data = bpy.data.lights.new('sun', 'SUN'); sun_data.energy = 2.8; sun_data.angle = math.radians(8)
sun = bpy.data.objects.new('sun', sun_data); sun.rotation_euler = (math.radians(28), math.radians(-18), 0); sc.collection.objects.link(sun)

def material(name, col, rough, spec=0.5):
    m = bpy.data.materials.new(name); m.use_nodes = True
    p = m.node_tree.nodes['Principled BSDF']
    p.inputs['Base Color'].default_value = (*[c ** 2.2 for c in col], 1)  # sRGB -> linear
    p.inputs['Roughness'].default_value = rough
    if 'Specular IOR Level' in p.inputs: p.inputs['Specular IOR Level'].default_value = spec * (1 - rough)
    return m

BARK = material('twig', (0.22, 0.17, 0.12), 0.9, 0.2)

# ------------------------------------------------------------------ builders
def twig_curve(name, pts, r0, r1):
    cu = bpy.data.curves.new(name, 'CURVE'); cu.dimensions = '3D'; cu.bevel_depth = 1.0; cu.bevel_resolution = 2
    sp = cu.splines.new('POLY'); sp.points.add(len(pts) - 1)
    for k, p in enumerate(pts):
        sp.points[k].co = (p.x, p.y, p.z, 1); sp.points[k].radius = r0 + (r1 - r0) * k / (len(pts) - 1)
    ob = bpy.data.objects.new(name, cu); ob.data.materials.append(BARK); sc.collection.objects.link(ob)

def leaf_into(bm, base, d, side, S, rnd, mats):
    """One leaf: petiole at `base`, along unit `d`, blade width along `side`; V-folded and curled."""
    nrm = d.cross(side).normalized()
    L = S['L'] * (0.75 + 0.5 * rnd.random())
    lobes = S.get('lobes', 0) and rnd.random() < S['lobes']
    N, rows = 8, []
    for i in range(N + 1):
        t = i / N
        w = S['leaf'](t) * L
        if lobes and t > 0.6: w *= 1.0 + 0.35 * math.sin((t - 0.6) / 0.4 * math.pi * 3) ** 2  # DETAIL: real lobes
        c = base + d * (L * t) - nrm * (S['curl'] * L * t * t)
        rows.append((c + side * w + nrm * 0, c + nrm * (S['fold'] * w), c - side * w))
    vs = [[bm.verts.new(p) for p in r] for r in rows]
    mi = 1 if (S.get('back') and rnd.random() < S.get('backFrac', 0)) else 0
    mi += 2 * rnd.randrange(3)  # three colour variants per side
    for i in range(N):
        for j in range(2):
            f = bm.faces.new((vs[i][j], vs[i][j + 1], vs[i + 1][j + 1], vs[i + 1][j]))
            f.material_index = mi; f.smooth = True

def needle_fascicle_into(bm, base, d, S, rnd, mats):
    """Three needles from one point, fanned; thin flat strips (DETAIL: the papery sheath at the base)."""
    for k in range(3):
        a = d.copy(); a.rotate(Matrix.Rotation((rnd.random() - 0.5) * 0.7, 3, Vector((0, 0, 1))))
        a = (a + Vector((0, 0, (rnd.random() - 0.3) * 0.6))).normalized()
        L = S['L'] * (0.7 + 0.45 * rnd.random())
        side = a.cross(Vector((0, 0, 1))).normalized() * 0.0028
        tip = base + a * L - Vector((0, 0, 0.02 * L))
        mid = base.lerp(tip, 0.5) + Vector((0, 0, 0.04 * L))
        v = [bm.verts.new(p) for p in (base + side, base - side, mid - side * 0.8, mid + side * 0.8, tip)]
        f1 = bm.faces.new((v[0], v[1], v[2], v[3])); f2 = bm.faces.new((v[3], v[2], v[4]))
        f1.material_index = f2.material_index = 2 * rnd.randrange(3)

def cluster(name, S, seed):
    rnd = random.Random(seed)
    ox, oy = S['tile']
    O = Vector((ox, oy, 0))
    stem0 = O + Vector((0.5, 0.012, 0))
    C = O + Vector((0.5, 0.5, 0))  # envelope centre
    R = 0.43
    # materials: variants (2 per colour: front, back)
    mats = []
    for k in range(3):
        j = (k - 1) * S['spread']
        col = tuple(max(0.0, min(1.0, c * (1 + j) + (0.02 * (k - 1) if i == 0 else 0))) for i, c in enumerate(S['col']))
        mats.append(material(f'{name}-f{k}', col, S['rough']))
        mats.append(material(f'{name}-b{k}', S.get('back', tuple(c * 1.25 for c in col)), min(1.0, S['rough'] + 0.3)))
    # main stem and side twigs (the twigs carry the leaves; DETAIL: buds, knots, a second branching order)
    top = C + Vector(((rnd.random() - 0.5) * 0.12, 0.30, 0.02))
    main = [stem0.lerp(top, t) + Vector((math.sin(t * 3 + seed) * 0.02, 0, 0.03 * t)) for t in (0, 0.25, 0.5, 0.75, 1)]
    twig_curve(f'{name}-stem', main, S['twigR'], S['twigR'] * 0.45)
    tips = []
    for k in range(S['twigs']):
        t = 0.2 + 0.75 * k / max(1, S['twigs'] - 1)
        p0 = main[0].lerp(main[-1], t)
        ang = (1 if k % 2 else -1) * (1.45 - 0.75 * t + 0.25 * rnd.random())
        d = Vector((math.sin(ang), math.cos(ang), 0))
        reach = R * (0.8 + 0.25 * rnd.random()) * (1.0 - 0.3 * t)
        p1 = p0 + d * reach * 0.5 + Vector((0, 0.03, 0.02)); p2 = p0 + d * reach + Vector((0, 0.06, 0.04 * rnd.random()))
        if (p2 - C).length > R: p2 = C + (p2 - C).normalized() * R
        twig_curve(f'{name}-twig{k}', [p0, p1, p2], S['twigR'] * 0.6, S['twigR'] * 0.25)
        tips.append((p0, p1, p2))
        for m in (-1, 1):  # second order: two shoots off each twig, so the leaves fill a clump, not a fan
            q0 = p0.lerp(p2, 0.35 + 0.3 * rnd.random()); e = (p2 - p0).normalized()
            e.rotate(Matrix.Rotation(m * (0.5 + 0.4 * rnd.random()), 3, Vector((0, 0, 1))))
            q2 = q0 + e * reach * (0.3 + 0.2 * rnd.random()) + Vector((0, 0, 0.03))
            if (q2 - C).length > R: q2 = C + (q2 - C).normalized() * R
            twig_curve(f'{name}-shoot{k}{m}', [q0, q2], S['twigR'] * 0.35, S['twigR'] * 0.18)
            tips.append((q0, q0.lerp(q2, 0.5), q2))
    # leaves along the twigs, denser toward the tips; leaves point outward from the envelope centre and forward
    me = bpy.data.meshes.new(name); bm = bmesh.new()
    n = 0
    while n < S['count']:
        p0, p1, p2 = tips[rnd.randrange(len(tips))] if rnd.random() < 0.85 else (main[1], main[2], main[4])
        t = rnd.random() ** 0.6
        base = p0.lerp(p1, t * 2) if t < 0.5 else p1.lerp(p2, t * 2 - 1)
        base = base + Vector(((rnd.random() - 0.5) * 0.07, (rnd.random() - 0.5) * 0.07, (rnd.random() - 0.5) * 0.08))
        out = (base - C); out.z = 0
        out = out.normalized() if out.length > 1e-4 else Vector((0, 1, 0))
        ang = (rnd.random() - 0.5) * 3.2
        d = (out + Vector((math.sin(ang), math.cos(ang), 0)) * 0.9).normalized()
        d = (d + Vector((0, 0, (rnd.random() - 0.35) * 1.4))).normalized()   # out of the card plane: foreshortened leaves
        if (base + d * S['L'] - C).length > R + 0.03: continue                 # keep inside the envelope
        if S.get('needles'):
            needle_fascicle_into(bm, base, d, S, rnd, mats)
        else:
            side = d.cross(Vector((0, 0, 1)));
            side = side.normalized() if side.length > 1e-4 else Vector((1, 0, 0))
            roll = (rnd.random() - 0.5) * 1.6
            side.rotate(Matrix.Rotation(roll, 3, d))
            leaf_into(bm, base, d, side, S, rnd, mats)
        n += 1
    bm.to_mesh(me); bm.free()
    for m in mats: me.materials.append(m)
    ob = bpy.data.objects.new(name, me); sc.collection.objects.link(ob)

for i, (name, S) in enumerate(SPECIES.items()):
    cluster(name, S, 101 + 17 * i)

def bark_strip():
    """Furrowed bark: a grid displaced by a cracked (F2 - F1) Voronoi, built five times as wide and squeezed back, so
    the ridges run up the trunk. DETAIL: plates and their edges, colour variation, lichen, a seamless wrap."""
    W, H, K = (PX - 2 * TILE) / TILE, 2.0, 5.0
    bpy.ops.mesh.primitive_grid_add(x_subdivisions=120, y_subdivisions=600, size=1)
    ob = bpy.context.active_object; ob.name = 'bark'
    ob.scale = (W * K * 1.04, H * 1.04, 1); bpy.ops.object.transform_apply(scale=True)  # overfill: displaced edges leave no gap
    for k, (scale, strength, w1) in enumerate([(0.3, 0.16, -1.0), (0.07, 0.03, -1.0)]):
        tx = bpy.data.textures.new(f'bark{k}', 'VORONOI'); tx.noise_scale = scale; tx.weight_1 = w1; tx.weight_2 = 1.0
        md = ob.modifiers.new(f'bark{k}', 'DISPLACE'); md.texture = tx; md.texture_coords = 'LOCAL'; md.strength = strength
    ob.scale = (1 / K, 1, 1); ob.location = (2 + W / 2, 1.0, 0)
    ob.data.materials.append(material('bark', (0.33, 0.27, 0.22), 0.95, 0.1))
bark_strip()

# ------------------------------------------------------------------ render
os.makedirs(os.path.dirname(OUT), exist_ok=True)
png = '--png' in argv or not OUT.endswith('.webp')
fmt = sc.render.image_settings
fmt.file_format = 'PNG' if png else 'WEBP'
fmt.color_mode = 'RGBA'
if not png: fmt.quality = 88
sc.render.filepath = OUT
bpy.ops.render.render(write_still=True)
print('leaf_cards: wrote', OUT, os.path.getsize(OUT), 'bytes')
