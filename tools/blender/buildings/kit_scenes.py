"""Pictures of the building kit (EEVEE), with the roadside kit's studio helpers (roadside/scenes.py).

sheets(levels, stats, families, out)   sheet_<family>.png: one cell per piece, near, mid and far side by side beside
                                       a 1.8 m figure, with its triangles near / mid / far (480 x 320 cells, 4 across)
streets(levels, out, lod)              two 30 m five-storey street walls built only from kit pieces (at lod) on plain
                                       wall boxes, placed by the contract's rules (README.md): stretch, frames
                                       street_<name>_driver.png (1.2 m up across the street), street_<name>_34.png;
                                       with lod 'near' also the close-ups closeup_<what>.png (a shop door from 3 m, a
                                       window from 5 m, the cornice corner, the fire escape, the roof plant)
Blender frame: kit (x, y, z) -> Blender (x, -z, y); a wall's face looks -y here, the street is at -y.
"""
import math
import os

import bpy
from mathutils import Matrix, Vector

import scenes as RS
import kit

CELL = (480, 320)
VIEW = Vector((-0.42, 0.82, -0.38)).normalized()       # the cells' camera: in front, from the right, a little above


def _person(x, y, z=0.0):
    m = RS._mat('Person', (0.85, 0.35, 0.08), 0.6)
    RS._box('person', (x - 0.22, y - 0.13, z), (x + 0.22, y + 0.13, z + 1.56), m)
    RS._box('person', (x - 0.10, y - 0.11, z + 1.58), (x + 0.10, y + 0.11, z + 1.80), m)


def _inst(me, loc=(0, 0, 0), rot=0.0, name='i'):
    ob = bpy.data.objects.new(name, me)
    ob.location = loc
    ob.rotation_euler = (0, 0, rot)
    bpy.context.scene.collection.objects.link(ob)
    return ob


def sheets(levels, stats, families, out, only=None):
    sc = bpy.context.scene
    quat = VIEW.to_track_quat('-Z', 'Y')
    right, up = quat @ Vector((1, 0, 0)), quat @ Vector((0, 1, 0))
    for fam, ps in families:
        if only and fam not in only:
            continue
        cells = []
        for name, _, _ in ps:
            RS._clear()
            RS._setup(sun=(50, -30))
            sc.render.resolution_x, sc.render.resolution_y = CELL
            sc.eevee.taa_render_samples = 16
            lv = levels[name]
            pts, x = [], 0.0
            for lod in ('near', 'mid', 'far'):
                ob = lv.get(lod)
                if not ob:
                    continue
                vs = [Vector(v.co) for v in ob.data.vertices]
                x0 = min(v.x for v in vs)
                at = Vector((x - x0, 0, 0))
                _inst(ob.data, at)
                pts += [v + at for v in vs]
                x += max(v.x for v in vs) - x0 + 0.6
            lo = Vector((min(p.x for p in pts), min(p.y for p in pts), min(p.z for p in pts)))
            hi = Vector((max(p.x for p in pts), max(p.y for p in pts), max(p.z for p in pts)))
            _person(lo.x - 0.6, max(hi.y, 0.4) + 0.3 if stats[name]['extras']['kind'] == 'free' else -0.5, lo.z)
            pts += [Vector((lo.x - 0.9, -0.5, lo.z)), Vector((lo.x - 0.3, -0.5, lo.z + 1.8))]
            RS._box('ground', (-200, -200, lo.z - 0.02), (200, 200, lo.z), RS._mat('Ground', (0.32, 0.32, 0.31)))
            back = max(hi.y, 0.4) + 0.8 if stats[name]['extras']['kind'] == 'free' else max(hi.y, 0.0) + 0.05  # behind the deepest recess (Blender +y is into the wall)
            RS._box('wall', (-200, back, lo.z - 0.02), (200, back + 0.3, max(hi.z, lo.z + 2) + 50), RS._mat('Wallgrey', (0.55, 0.53, 0.5)))
            a, b = [p.dot(right) for p in pts], [p.dot(up) for p in pts]
            w, h = max(a) - min(a), max(b) - min(b)
            scale = max(w, h * 1.25 * CELL[0] / CELL[1]) * 1.08
            mid = right * (min(a) + max(a)) / 2 + up * ((min(b) + max(b)) / 2 - scale * CELL[1] / CELL[0] * 0.07)
            t = stats[name]
            RS._label(f"{name}   {t['near']['triangles']} / {t['mid']['triangles']} / {t.get('far', {}).get('triangles', '-')}",
                      mid - up * scale * CELL[1] / CELL[0] * 0.43 - VIEW * 30, scale * 0.04, quat)
            cells.append(os.path.join(out, f'cell_{name}.png'))
            RS._shoot(cells[-1], mid - VIEW * 60, mid, 50, ortho=scale)
        RS.stitch(cells, os.path.join(out, f'sheet_{fam}.png'), 4)
        for p in cells:
            os.remove(p)


# ------------------------------------------------------------------ assembled street walls
class Wall:
    """A street wall along Blender +x with its face on y = 0 looking -y (the street), built of kit pieces: a kit
    point (x, y, z) at (X, Y) on the face goes to Blender (X + x, -z, Y + y)."""

    def __init__(self, levels, lod='mid'):
        self.levels, self.cache, self.holes, self.lod = levels, {}, [], lod

    def mesh(self, name, W=None, H=None):
        lod = self.lod
        ob = self.levels[name][lod]
        if W is None and H is None:
            return ob.data
        key = (name, lod, round(W or 0, 3), round(H or 0, 3))
        if key not in self.cache:
            self.cache[key] = kit.stretch(ob, W, H, ob)
        return self.cache[key]

    def put(self, name, X, Y, W=None, H=None, mirror=False, opening=True, rot=0.0, z=0.0, scale=None):
        ob = _inst(self.mesh(name, W, H), (X, -z, Y), rot, name)
        if scale:
            ob.scale = scale
        if mirror:
            ob.scale = (-1, 1, 1)
            ob.location.x = X + W
        if opening:
            ex = self.levels[name]['mid']
            o = list(ex['opening']) if 'opening' in ex.keys() else ([0, 0, ex['W'], ex['H']] if ex['kind'] == 'window' else None)
            if o:
                o = [kit.stretch_x(o[0], ex, W), kit.stretch_y(o[1], ex, H), kit.stretch_x(o[2], ex, W), kit.stretch_y(o[3], ex, H)]
                if mirror:
                    o = [W - o[2], o[1], W - o[0], o[3]]
                self.holes.append((X + o[0], Y + o[1], X + o[2], Y + o[3]))
        return ob

    def face(self, x0, x1, y0, y1, mat, depth=12.0):
        """The wall's face from x0 to x1, y0 to y1 with the holes cut, and the block behind it (sides and roof)."""
        hs = [h for h in self.holes if h[0] < x1 and h[2] > x0 and h[1] < y1 and h[3] > y0]
        ys = sorted({y0, y1, *[h[1] for h in hs], *[h[3] for h in hs]})
        verts, faces = [], []

        def quad(a, b, c, d):
            k = len(verts)
            verts.extend([a, b, c, d])
            faces.append((k, k + 1, k + 2, k + 3))
        for ya, yb in zip(ys, ys[1:]):
            ym = (ya + yb) / 2
            spans = sorted((h[0], h[2]) for h in hs if h[1] < ym < h[3])
            x = x0
            for a, b in spans + [(x1, x1)]:
                if a > x + 1e-4:
                    quad((x, 0, ya), (a, 0, ya), (a, 0, yb), (x, 0, yb))
                x = max(x, b)
        for a, b, c, d in (((x0, depth, y0), (x0, 0, y0), (x0, 0, y1), (x0, depth, y1)),
                           ((x1, 0, y0), (x1, depth, y0), (x1, depth, y1), (x1, 0, y1)),
                           ((x0, 0, y1), (x1, 0, y1), (x1, depth, y1), (x0, depth, y1))):
            quad(a, b, c, d)
        me = bpy.data.meshes.new('wall')
        me.from_pydata(verts, [], faces)
        me.materials.append(mat)
        ob = bpy.data.objects.new('wall', me)
        bpy.context.scene.collection.objects.link(ob)
        # the dark inside behind the openings
        RS._box('inside', (x0 + 0.1, 0.35, y0), (x1 - 0.1, depth - 0.1, y1), RS._mat('Inside', (0.03, 0.03, 0.035)))
        return ob


def _street(x0, x1):
    g = RS._mat('Asphalt', (0.06, 0.06, 0.065), 0.9)
    RS._box('road', (x0 - 60, -40, -0.17), (x1 + 60, -3.4, -0.15), g)
    RS._box('walk', (x0 - 60, -3.4, -0.15), (x1 + 60, 0.0, 0.0), RS._mat('Walk', (0.5, 0.49, 0.47), 0.9))
    RS._box('curb', (x0 - 60, -3.55, -0.17), (x1 + 60, -3.4, 0.0), RS._mat('Curb', (0.6, 0.6, 0.58), 0.9))
    RS._box('far_walk', (x0 - 60, -40, -0.17), (x1 + 60, -21, 0.0), RS._mat('Walk', (0.5, 0.49, 0.47), 0.9))
    RS._box('lane', (x0 - 60, -12.3, -0.15), (x1 + 60, -12.2, -0.149), RS._mat('Line', (0.8, 0.6, 0.1), 0.6))


def mixed(levels, lod):
    """A 30 m five-storey brick wall: ten 3.0 m bays; shops, a flat entrance and a restaurant below, flats above
    (double-hung windows, arched on the top floor), a fire escape, string course, cornice, coping, quoins, roof plant."""
    w = Wall(levels, lod)
    B, G, F, n = 3.0, 4.0, 3.3, 10
    top = G + 4 * F
    # ground floor (one shop of three bays, a stoop, a restaurant of two, a shutter, a blank bay, a shop of two)
    plan = ['shop-bay-door', 'display-bay', 'display-bay', 'stoop-door', 'restaurant-bay', 'restaurant-bay', 'roller-shutter',
            'blank-bay', 'display-bay', 'shop-bay-door']
    for i, p in enumerate(plan):
        w.put(p, i * B, 0, B, G if p not in ('stoop-door', 'blank-bay') else None, mirror=(i == 9))
    for x0, k in ((0, 3), (4 * B, 2), (8 * B, 2)):                     # sign bands over the shops
        w.put('sign-fascia', x0 + 0.15, G - 0.6 + 0.08, k * B - 0.3, None, opening=False)
    w.put('awning-shed', 0.15, G - 0.6 + 0.02, 3 * B - 0.3, None, opening=False)
    for i in (4, 5):
        w.put('awning-dome', i * B + 0.5, G - 0.55, 2.0, None, opening=False)
    w.put('blade-sign', 4 * B, G + 1.6, opening=False)
    for x in (0.9, 4.5, 7.9):
        w.put('gooseneck-lamp', x, G + 0.35, opening=False)
    # upper floors: a double-hung window centred in each bay, sill 0.9 over the floor; the top floor arched
    for f in range(4):
        y = G + f * F
        for i in range(n):
            if f == 3:
                w.put('win-arched', i * B + 0.9, y + 0.5, 1.2, 1.8)          # keystone under the cornice
            else:
                w.put('win-double-hung', i * B + 1.0, y + 0.9, 1.0, 1.85)
        for i in (1, 8):
            if f < 3:
                w.put('flower-box', i * B + 1.0, y + 0.9 - 0.12, 1.0, None, opening=False)
        if f == 1:
            w.put('window-ac', 2 * B + 1.5, y + 0.9, opening=False)
            w.put('window-ac', 9 * B + 1.5, y + 0.9, opening=False)
        if f < 3:
            w.put('shutters', 3 * B + 1.0, y + 0.9, 1.0, 1.85, opening=False)
    # the fire escape over bays 5 and 6: a platform a floor, stairs between, the drop ladder under the lowest
    fx, fw = 5 * B + 0.15, 2 * B - 0.3
    for f in range(4):
        y = G + f * F + 0.05
        w.put('fe-platform', fx, y, fw, None, opening=False)
        if f < 3:
            left = f % 2 == 0
            ob = w.put('fe-stair', fx + 0.3 if left else fx + fw - 0.3, y, None, F, opening=False)
            ob.scale = (2.4 / 3.0 * (1 if left else -1), 1, 1)
    w.put('fe-drop-ladder', fx + 0.5, G + 0.05, opening=False, z=1.0)
    # trim
    w.put('string-course', 0, G + 0.02, opening=False, scale=(30, 1, 1))
    P = min(1.1, max(0.4, 0.35 + 0.008 * top)) / 0.8
    for k in range(30):
        w.put('cornice-classic', k, top - 0.25 - 0.72 * P, opening=False, scale=(1, P, P))
    w.put('cornice-classic-corner', 0, top - 0.25 - 0.72 * P, opening=False, rot=-math.pi / 2, scale=(P, P, P))
    w.put('parapet-coping', 0, top + 1.0, opening=False, scale=(30, 1, 1))
    for f in range(5):
        h = G if f == 0 else F
        ob = w.put('quoins', 0, G + (f - 1) * F if f else 0, opening=False, rot=-math.pi / 2)
        ob.scale = (1, 1, h / 3.6)
    for k in range(int(top)):
        w.put('downpipe', 29.7, k, opening=False)
    w.face(0, 30, 0, top + 1.0, RS._mat('Brick', (0.40, 0.19, 0.13), 0.85))
    # roof plant: a water tank, a bulkhead, condensers, vents
    roof = [('roof-water-tank', 20, 6, 0), ('roof-stair-bulkhead', 8, 5, 0), ('roof-condenser', 13, 3, 0),
            ('roof-condenser', 14.4, 3, 0), ('roof-vent', 4, 3, 0), ('roof-vent', 25, 9, 0), ('roof-hatch', 16, 8, 0)]
    for name, x, y, r in roof:
        _inst(levels[name][lod].data, (x, y, top), r)
    return w


def commercial(levels, lod):
    """A 30 m five-storey office: a 4.5 m ground floor of shopfronts round a lobby with a glass canopy, four floors of
    curtain wall in 1.5 m panels, a modern cornice, plant screen, cooling towers and an air handler on the roof."""
    w = Wall(levels, lod)
    G, F = 4.5, 3.9
    top = G + 4 * F
    xs = [0, 3.15, 6.3, 9.45]                                          # four shop bays, the lobby, four shop bays
    for x in xs:
        w.put('display-bay', x, 0, 3.15, G)
    w.put('lobby-entrance', 12.6, 0, 4.8, G)
    for x in xs:
        w.put('display-bay', 17.4 + x, 0, 3.15, G)
    w.put('atl-glass-canopy', 12.6 + 0.4, G - 0.2, 4.0, None, opening=False)
    for x0 in (0, 17.4):
        w.put('sign-fascia', x0 + 0.15, G - 0.6 + 0.05, 12.3, 0.55, opening=False)
    w.put('water-table', 0, 0, opening=False, scale=(30, 1, 1))
    for f in range(4):
        y = G + f * F
        for i in range(20):
            w.put('curtain-panel', i * 1.5, y, 1.5, F, opening=False)
    w.put('cornice-modern', 0, top, opening=False, scale=(30, 1, 1))
    w.face(0, 30, 0, G, RS._mat('Granite', (0.32, 0.31, 0.3), 0.6))
    w.holes = []                                                       # above the ground floor the panels are the face
    w.face(0, 30, top, top + 0.35, RS._mat('Granite', (0.32, 0.31, 0.3), 0.6))
    RS._box('core', (0.2, 0.5, G), (29.8, 11.8, top), RS._mat('Inside', (0.03, 0.03, 0.035)))
    RS._box('side', (0.0, 0.05, G), (0.05, 12, top), RS._mat('Granite', (0.32, 0.31, 0.3), 0.6))
    RS._box('roof', (0.0, 0.0, top - 0.05), (30, 12, top + 0.02), RS._mat('Tar', (0.15, 0.15, 0.16), 0.9))
    for k in range(4):                                                  # a plant screen round the middle of the roof
        _inst(levels['roof-plant-screen'][lod].data, (9 + 3 * k, 3, top))
    roof = [('roof-cooling-tower', 12, 7, 0), ('roof-cooling-tower', 16, 7, 0), ('roof-air-handler', 24, 5, 0),
            ('roof-lift-overrun', 4, 7, 0), ('roof-antenna-mast', 27, 9, 0), ('roof-dish', 3, 3, 0), ('roof-duct-run', 20, 5, 0)]
    for name, x, y, r in roof:
        _inst(levels[name][lod].data, (x, y, top), r)
    return w


CLOSEUPS = [   # (name, camera, target, lens): the mixed wall (G 4.0, floors 3.3, bays 3.0; Blender: the street is -y)
    ('shop-door', (26.9, -2.7, 1.6), (28.9, 0.6, 1.3), 26),
    ('window', (10.0, -4.2, 6.6), (10.5, 0, 5.9), 30),
    ('cornice-corner', (-3.0, -4.5, 14.2), (0.6, 0, 16.6), 24),
    ('fire-escape', (14.0, -6.0, 6.5), (18.0, 0, 9.0), 24),
    ('roof-plant', (6.0, -9.0, 22.5), (16.0, 6.0, 18.0), 30),
]


def streets(levels, out, lod='mid', closeups=False, cycles=False):
    sc = bpy.context.scene
    for name, fn in (('mixed', mixed), ('commercial', commercial)):
        RS._clear()
        RS._setup(sun=(38, -50))
        sc.render.resolution_x, sc.render.resolution_y = 1280, 720
        sc.eevee.taa_render_samples = 32
        if cycles:
            sc.render.engine, sc.cycles.samples, sc.cycles.use_denoising = 'CYCLES', 64, True
        fn(levels, lod)
        _street(0, 30)
        _person(6, -1.5)
        tag = '_cycles' if cycles else ''
        RS._shoot(os.path.join(out, f'street_{name}_driver{tag}.png'), (-4, -14.5, 1.2), (18, 0, 6.5), 22)
        if not cycles:
            RS._shoot(os.path.join(out, f'street_{name}_34.png'), (-16, -38, 17), (14, 0, 10), 30)
        if closeups and name == 'mixed' and not cycles:
            for what, cam, at, lens in CLOSEUPS:
                RS._shoot(os.path.join(out, f'closeup_{what}.png'), cam, at, lens)


def before_after(before, after, out):
    """One picture for the owner: the first models' street wall on the left, this build's on the right."""
    RS.stitch([before, after], out, 2)
