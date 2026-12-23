"""The small parts of Atlanta's houses: columns, turned posts, knee braces, brackets, chimney tops, a granite garden wall.

Modelled from numbers, shaded with an ambient occlusion per corner (rays against the part itself) and written as whole
millimetres to samples/shared/architecture/parts.json. The houses' own code (parts.js) writes them into the near
level's shared batch, so a part costs triangles and no draw call, texture, request or shader. See README.md.

  blender -b --factory-startup -P tools/blender/houses/house_kit.py -- [--no-render] [--out <dir for pictures>]

Frame of a part: x right, y up, z towards the street, its foot at y = 0. Blender's own: x right, -y towards the street, z up.
"""
import json
import math
import os
import random
import sys

import bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, '..', '..', '..', 'samples', 'shared', 'architecture', 'parts.json')
PARTS = {}


class Part:
    """Faces as [points, slot, normals or None, shade]. A slot names the paint the house gives it."""

    def __init__(self, name, cut=None, reach=0.35, floor=False):
        self.name, self.cut, self.reach, self.floor, self.faces = name, cut, reach, floor, []
        PARTS[name] = self

    def face(self, pts, slot='trim', normals=None, shade=1.0):
        self.faces.append([[Vector(p) for p in pts], slot, normals and [Vector(n).normalized() for n in normals], shade])

    def box(self, x, y, z, w, h, d, slot='trim', sides='flrtbu', shade=1.0):
        """Foot centre and size, like Builder.box. b is the back, u the underside."""
        l, r, a, b, t = x - w / 2, x + w / 2, z - d / 2, z + d / 2, y + h
        quads = {'f': [(l, y, b), (r, y, b), (r, t, b), (l, t, b)], 'b': [(r, y, a), (l, y, a), (l, t, a), (r, t, a)],
                 'l': [(l, y, a), (l, y, b), (l, t, b), (l, t, a)], 'r': [(r, y, b), (r, y, a), (r, t, a), (r, t, b)],
                 't': [(l, t, b), (r, t, b), (r, t, a), (l, t, a)], 'u': [(l, y, a), (r, y, a), (r, y, b), (l, y, b)]}
        for s in sides:
            self.face(quads[s], slot, shade=shade)

    def stick(self, a, b, w, d, slot='trim', ends=False):
        """A squared timber from a to b in the plane of x = const, w across and d deep."""
        a, b = Vector(a), Vector(b)
        along = (b - a).normalized()
        side = Vector((1, 0, 0)) * w / 2
        up = along.cross(Vector((1, 0, 0))) * d / 2
        ring = [side + up, -side + up, -side - up, side - up]
        for i in range(4):
            p, q = ring[i], ring[(i + 1) % 4]
            self.out([a + p, a + q, b + q, b + p], (p + q), slot)
        if ends:
            self.out([a + v for v in ring], -along, slot)
            self.out([b + v for v in ring], along, slot)

    def out(self, pts, towards, slot='trim', shade=1.0):
        """A flat face, turned so that it looks along `towards`."""
        n = (pts[1] - pts[0]).cross(pts[2] - pts[0])
        self.face(pts if n.dot(towards) > 0 else pts[::-1], slot, shade=shade)

    def square(self, rings, slot='trim', top=True, x=0, z=0):
        """Four sides through (y, half width[, half depth]) rings: a moulded post, a corbelled stack."""
        rows = [(r[0], r[1], r[2] if len(r) > 2 else r[1]) for r in rings]
        for (y0, a0, b0), (y1, a1, b1) in zip(rows, rows[1:]):
            c = [(1, 1), (-1, 1), (-1, -1), (1, -1)]
            for i in range(4):
                (u, v), (s, t) = c[i], c[(i + 1) % 4]
                pts = [Vector((x + u * a0, y0, z + v * b0)), Vector((x + s * a0, y0, z + t * b0)),
                       Vector((x + s * a1, y1, z + t * b1)), Vector((x + u * a1, y1, z + v * b1))]
                mid = Vector((u + s, 0, v + t))
                if (pts[2] - pts[0]).cross(pts[1] - pts[3]).length < 1e-7:
                    continue
                if abs(y1 - y0) < 1e-6:
                    mid = Vector((0, 1 if a1 < a0 else -1, 0))
                self.out(pts, mid, slot)
        if top:
            y, a, b = rows[-1]
            self.face([(x - a, y, z + b), (x + a, y, z + b), (x + a, y, z - b), (x - a, y, z - b)], slot)

    def turned(self, rings, n, slot='trim', x=0, z=0, top=False):
        """A lathe through (y, radius) rings with smooth sides. A radius given twice at one height makes a sharp edge."""
        for (y0, r0), (y1, r1) in zip(rings, rings[1:]):
            slope = math.atan2(r0 - r1, y1 - y0) if abs(y1 - y0) > 1e-6 else (math.pi / 2 if r1 < r0 else -math.pi / 2)
            for i in range(n):
                a, b = (2 * math.pi * (i + k + 0.5) / n for k in (0, 1))
                P = lambda t, r, y: Vector((x + math.sin(t) * r, y, z + math.cos(t) * r))
                N = lambda t: Vector((math.sin(t) * math.cos(slope), math.sin(slope), math.cos(t) * math.cos(slope)))
                pts, nor = [P(a, r0, y0), P(b, r0, y0), P(b, r1, y1), P(a, r1, y1)], [N(a), N(b), N(b), N(a)]
                if r1 < 1e-6:
                    pts, nor = pts[:3], nor[:3]
                self.face(pts, slot, nor)
        if top:
            y, r = rings[-1]
            self.face([(x + math.sin(2 * math.pi * (i + 0.5) / n) * r, y, z + math.cos(2 * math.pi * (i + 0.5) / n) * r) for i in range(n)], slot)


# ---------------------------------------------------------------- the parts
def porch_posts():
    # Craftsman: a battered box column with a plinth and a stepped cap, stood on a brick pier. Stretches above 0.6 m.
    p = Part('battered', cut=0.6)
    p.square([(0, .205), (.11, .205), (.15, .178), (1.02, .137), (1.02, .16), (1.06, .16), (1.06, .142), (1.13, .142), (1.17, .185), (1.25, .185)], top=False)
    # Two slim posts side by side on one pier, tied by a rail and a block.
    p = Part('twin', cut=0.6)
    for s in (-1, 1):
        p.square([(0, .075), (1.16, .075)], top=False, x=s * .145)
    p.box(0, 0, 0, .5, .1, .24, sides='flrtb')
    p.box(0, .86, .0, .16, .09, .09, sides='fbtu')
    p.box(0, 1.16, 0, .52, .09, .26, sides='flrbtu')
    # The stone on top of a pier, weathered to all four sides.
    p = Part('coping', reach=0.2)
    p.square([(0, .31), (.065, .31), (.1, .24)], slot='stone')
    p.box(0, 0, 0, .62, .001, .62, 'stone', 'u')
    # Victorian: squared foot and head, turned between them: a vase, a ring, the shaft, a ring.
    p = Part('turned', cut=1.5)
    p.square([(0, .07), (.74, .07), (.79, .046)], top=False)
    p.turned([(.77, .055), (.83, .074), (.9, .05), (.98, .05), (1.13, .072), (1.34, .064), (1.92, .05), (1.97, .072), (2.03, .05)], 6)
    p.square([(2.01, .045), (2.05, .07), (2.6, .07)], top=False)
    # Classical: a plinth, a round base, a shaft with a slight swell, a neck ring and a square cap.
    p = Part('tuscan', cut=1.2)
    p.box(0, 0, 0, .4, .09, .4, sides='flrtb')
    p.turned([(.09, .185), (.13, .19), (.17, .15), (.8, .15), (2.28, .122), (2.3, .145), (2.34, .145), (2.36, .124), (2.44, .124), (2.51, .172)], 8)
    p.box(0, 2.51, 0, .38, .09, .38, sides='flrbu')


def timber():
    # Under a rake: an arm along the soffit, a leg on the wall and the strut between them, their ends cut back.
    p = Part('brace', reach=0.25)
    p.stick((0, -.05, .0), (0, -.05, .62), .09, .1, ends=True)
    p.stick((0, -.72, .05), (0, -.1, .05), .09, .1, ends=True)
    p.stick((0, -.58, .08), (0, -.1, .5), .075, .085)
    # A corner of a Victorian porch: a sawn quarter with a pierced drop, against the post at x = 0 and the beam at y = 0.
    p = Part('scroll', reach=0.15)
    rim = [(.03, 0), (.44, 0), (.44, -.05), (.37, -.075), (.3, -.07), (.235, -.105), (.2, -.17), (.215, -.235), (.16, -.27), (.105, -.33), (.095, -.41), (.03, -.46)]
    for s in (1, -1):
        p.face([(x, y, s * .018) for x, y in (rim if s < 0 else rim[::-1])][::1], 'trim')
    for (a, b), (c, d) in zip(rim[1:], rim[2:]):
        p.out([Vector((a, b, .018)), Vector((c, d, .018)), Vector((c, d, -.018)), Vector((a, b, -.018))], Vector((1, -1, 0)))
    # Rafter tail, hung from the soffit: z runs out, the end is cut to a curve in two facets.
    p = Part('tail', reach=0.12)
    side = [(0, 0), (0, -.12), (.4, -.12), (.46, -.075), (.48, 0)]
    for s in (1, -1):
        p.out([Vector((s * .032, y, z)) for z, y in side], Vector((s, 0, 0)))
    for (a, b), (c, d) in zip(side[1:], side[2:]):
        p.out([Vector((s * .032, y, z)) for s, z, y in ((-1, a, b), (1, a, b), (1, c, d), (-1, c, d))], Vector((0, -1, .6)))


def masonry():
    # The top of a stack: three corbelled courses, a flat stone. Its sides move out to the size of the stack below.
    p = Part('stack', reach=0.3)
    p.square([(-.36, .0), (-.36, .035), (-.29, .035), (-.29, .07), (-.2, .07), (-.2, .105), (-.07, .105), (-.07, .045), (0, .045)], 'brick', top=False)
    p.square([(0, .1), (.07, .1), (.1, .05)], 'stone')
    p = Part('pot', reach=0.15)
    p.turned([(0, .13), (.05, .13), (.08, .1), (.3, .085), (.31, .115), (.36, .115), (.36, .07)], 6, 'clay')
    p.face([(math.sin(math.pi * (i + .5) / 3) * .07, .34, math.cos(math.pi * (i + .5) / 3) * .07) for i in range(6)], 'dark')
    # Rubble granite, as along the walks of the old streetcar suburbs: 1.5 m of it. Every stone is a face of its own,
    # turned a little in its bed, over the shadow of the joints. The coping is one long stone.
    rnd = random.Random(1911)
    for k, name in enumerate(('granite', 'granite2')):
        p = Part(name, reach=0.12)
        L, H, D = 1.5, .5, .17
        p.face([(-L / 2, -.25, D - .035), (L / 2, -.25, D - .035), (L / 2, H - .09, D - .035), (-L / 2, H - .09, D - .035)], 'joint')
        ys = [-.25, .03, .15 + .04 * k, .29, H - .09]
        for row, (y0, y1) in enumerate(zip(ys, ys[1:])):
            n = 3 + (row + k) % 2
            xs = [-L / 2] + sorted(-L / 2 + L * (i + 1 + rnd.uniform(-.24, .24)) / n for i in range(n - 1)) + [L / 2]
            for x0, x1 in zip(xs, xs[1:]):
                g = .011
                a, b, c = (rnd.uniform(-.013, .013) for _ in range(3))
                q = [(x0 + g, y0 + g), (x1 - g, y0 + g + rnd.uniform(0, .02)), (x1 - g - rnd.uniform(0, .015), y1 - g), (x0 + g, y1 - g - rnd.uniform(0, .02))]
                p.face([(x, y, D - .012 + a * (1 if x > (x0 + x1) / 2 else -1) + b * (1 if y > (y0 + y1) / 2 else -1)) for x, y in q],
                       'stone', shade=rnd.uniform(.7, 1.12))
        for x0, x1 in ((-L / 2, -.06 + .2 * k), (-.06 + .2 * k, L / 2)):
            p.box((x0 + x1) / 2, H - .09 + rnd.uniform(-.006, .006), 0, x1 - x0 - .012, .09, .42, 'stone', 'ftb', shade=rnd.uniform(.94, 1.12))
    # The block that ends it at the walk and the drive.
    p = Part('block', reach=0.2)
    p.square([(-.3, .23), (.52, .23), (.52, .27), (.6, .27), (.66, .1)], 'stone')


def porch_life():
    # A rocking chair, facing the street.
    p = Part('rocker', reach=0.3, floor=True)
    for s in (-1, 1):
        for a, b in ((-.42, -.1), (-.1, .22), (.22, .44)):
            f = lambda z: .02 + .16 * (z * 1.05) ** 2
            p.stick((s * .25, f(a), a), (s * .25, f(b), b), .04, .035)
        p.stick((s * .25, .05, .22), (s * .25, .62, .24), .045, .045)
        p.stick((s * .25, .05, -.2), (s * .25, 1.12, -.36), .045, .045, ends=True)
        p.box(s * .26, .62, -.02, .085, .03, .56, sides='flrt')
    p.box(0, .38, .01, .52, .05, .5, sides='ftu')
    p.stick((0, 1.0, -.36), (0, 1.13, -.375), .5, .03, ends=True)
    for i in range(4):
        p.stick((-.165 + .11 * i, .42, -.245), (-.165 + .11 * i, 1.02, -.35), .06, .015)
    # A porch swing on its chains, y = 0 at the ceiling.
    p = Part('swing', reach=0.3)
    p.box(0, -2.05, 0, 1.45, .05, .5, sides='flrtu')
    p.stick((0, -1.62, -.29), (0, -1.45, -.32), 1.45, .025, ends=True)
    p.stick((0, -1.98, -.24), (0, -1.68, -.28), 1.3, .02)
    for s in (-1, 1):
        p.box(s * .7, -1.76, .0, .05, .04, .5, sides='flrt')
        p.box(s * .7, -2.0, .2, .045, .25, .045, sides='flr')
        p.stick((s * .7, -1.75, .22), (s * .7, 0, .02), .018, .018, 'iron')
        p.stick((s * .7, -1.6, -.28), (s * .7, -.6, .08), .018, .018, 'iron')
    # Over the turret and the tall gables.
    p = Part('finial', reach=0.1)
    p.turned([(-.1, .07), (.02, .07), (.06, .035), (.13, .085), (.21, .035), (.62, 0)], 5, 'iron')


# ---------------------------------------------------------------- shade and file
def directions(n):
    golden = math.pi * (3 - math.sqrt(5))
    return [Vector((math.cos(i * golden) * math.sqrt(1 - ((i + .5) / n) ** 2), math.sin(i * golden) * math.sqrt(1 - ((i + .5) / n) ** 2), (i + .5) / n)) for i in range(n)]


def occlusion(part, rays=directions(96)):
    """Open sky at each corner of each face, pulled in a little from its edges. 1 = open."""
    pts, polys = [], []
    for f in part.faces:
        polys.append(list(range(len(pts), len(pts) + len(f[0]))))
        pts += f[0]
    if part.floor:
        polys.append(list(range(len(pts), len(pts) + 4)))
        pts += [Vector(p) for p in ((-2, 0, 2), (2, 0, 2), (2, 0, -2), (-2, 0, -2))]
    tree = BVHTree.FromPolygons(pts, polys, all_triangles=False)
    for f in part.faces:
        mid = sum(f[0], Vector()) / len(f[0])
        flat = (f[0][1] - f[0][0]).cross(f[0][2] - f[0][0]).normalized()
        q = flat.to_track_quat('Z', 'Y')
        out = []
        for p in f[0]:
            at = p.lerp(mid, .06) + flat * .004
            open_ = weight = 0
            for d in rays:
                hit = tree.ray_cast(at, q @ d, part.reach)
                weight += d.z
                open_ += d.z * (1 if hit[0] is None else hit[3] / part.reach * .8)
            out.append(open_ / weight)
        f.append(out)


def packed(part):
    """Corners shared where place, normal, shade and paint agree. v: x, y, z in mm, the normal in 127ths, shade of 100."""
    slots, seen, v, faces = [], {}, [], []
    for pts, slot, normals, shade, sky in part.faces:
        if slot not in slots:
            slots.append(slot)
        flat = (pts[1] - pts[0]).cross(pts[2] - pts[0]).normalized()
        ring = []
        for i, p in enumerate(pts):
            n = normals[i] if normals else flat
            row = (*(round(c * 1000) for c in p), *(round(c * 127) for c in n), round(100 * shade * (.42 + .58 * sky[i])), slots.index(slot))
            if row not in seen:
                seen[row] = len(seen)
                v.append(row)
            ring.append(seen[row])
        faces.append(ring)
    size = [max(abs(r[i]) for r in v) * 2 for i in (0, 2)]
    tall = max(r[1] for r in v)
    tris = sum(len(f) - 2 for f in faces)
    out = dict(size=[size[0], tall, size[1]], slots=slots, v=[c for r in v for c in r], f=faces)
    if part.cut:
        out['cut'] = round(part.cut * 1000)
    return out, tris, len(v)


def picture(folder):
    """All parts in a row, each in its slot's paint times its shade."""
    os.makedirs(folder, exist_ok=True)
    paint = dict(trim=(.86, .82, .7), stone=(.6, .57, .52), brick=(.5, .22, .15), clay=(.62, .33, .2), dark=(.03, .03, .03), joint=(.17, .15, .13), iron=(.06, .06, .06))
    mat = bpy.data.materials.new('shade')
    mat.use_nodes = True
    node = mat.node_tree.nodes.new('ShaderNodeVertexColor')
    node.layer_name = 'c'
    mat.node_tree.links.new(node.outputs[0], mat.node_tree.nodes['Principled BSDF'].inputs['Base Color'])
    mat.node_tree.nodes['Principled BSDF'].inputs['Roughness'].default_value = .8
    x = 0
    for name, part in PARTS.items():
        me = bpy.data.meshes.new(name)
        pts, polys, cols = [], [], []
        low = min(p.y for f in part.faces for p in f[0])
        wide = max(abs(p.x) for f in part.faces for p in f[0])
        x += wide + .12
        for f in part.faces:
            polys.append(list(range(len(pts), len(pts) + len(f[0]))))
            pts += [(p.x, -p.z, p.y - low) for p in f[0]]
            cols += [tuple(c * f[3] * (.42 + .58 * s) for c in paint[f[1]]) + (1,) for s in f[4]]
        me.from_pydata(pts, [], polys)
        layer = me.color_attributes.new('c', 'FLOAT_COLOR', 'CORNER')
        for i, c in enumerate(cols):
            layer.data[i].color = c
        me.materials.append(mat)
        ob = bpy.data.objects.new(name, me)
        ob.location.x = x
        bpy.context.collection.objects.link(ob)
        x += wide + .12
    scene = bpy.context.scene
    ground = bpy.data.meshes.new('ground')
    ground.from_pydata([(-20, -20, 0), (40, -20, 0), (40, 20, 0), (-20, 20, 0)], [], [(0, 1, 2, 3)])
    bpy.context.collection.objects.link(bpy.data.objects.new('ground', ground))
    sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN'))
    sun.data.energy, sun.rotation_euler = 3.2, (.8, .15, -.6)
    bpy.context.collection.objects.link(sun)
    scene.world = bpy.data.worlds.new('sky')
    scene.world.color = (.35, .42, .5)
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
    cam.data.type, cam.data.ortho_scale = 'ORTHO', x + .4
    cam.location, cam.rotation_euler = (x / 2 - 2.2, -12, 4.4), (1.33, 0, -.17)
    bpy.context.collection.objects.link(cam)
    scene.camera = cam
    scene.render.engine = 'BLENDER_EEVEE'
    scene.render.resolution_x, scene.render.resolution_y = 1900, 620
    scene.render.filepath = os.path.join(folder, 'house_kit.png')
    bpy.ops.render.render(write_still=True)


def main():
    args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    for ob in list(bpy.data.objects):
        bpy.data.objects.remove(ob)
    porch_posts(), timber(), masonry(), porch_life()
    table = {}
    for name, part in PARTS.items():
        occlusion(part)
        table[name], tris, verts = packed(part)
        print(f'{name:10s} {tris:4d} triangles {verts:4d} corners')
    with open(OUT, 'w', encoding='utf8') as f:
        f.write('{\n' + ',\n'.join(f'"{k}":{json.dumps(v, separators=(",", ":"))}' for k, v in table.items()) + '\n}\n')
    print(os.path.normpath(OUT), os.path.getsize(OUT), 'bytes')
    if '--no-render' not in args:
        picture(args[args.index('--out') + 1] if '--out' in args else os.path.join(HERE, '..', 'out', 'houses'))


main()
