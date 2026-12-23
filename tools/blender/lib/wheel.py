"""A road wheel: tyre with a rim-protector edge and tread grooves, a twin-spoke alloy with a machined face, hub,
bolts and a plain centre cap, brake disc and caliper.

build_wheel(key, centre, spec=ALLOY_19, caliper_at=200) -> the wheel's root empty at `centre`
  children (contract of tools/blender/README.md): <key>_Tyre, <key>_Rim, <key>_Disc spin with the wheel;
  <key>_BrakePad (the caliper) steers but does not spin. Axle along local X; built for the right side (outer
  face +x) and mirrored when centre.x < 0. caliper_at: degrees about the axle, 0 = forward, 90 = up.
build_level(root, 'mid' | 'far')  replaces a built wheel's parts by that game level's (export_game.py): the same
  outline in far fewer triangles, made from the spec the root remembers (never a decimated hero wheel: a collapsed
  tyre is out of round and a collapsed spoke is a shard). mid: a 24-sided tyre and rim, flat-faced spokes, a plain
  disc and caliper (about 850 triangles); far: a 10-sided tyre and a rim face of bright and dark wedges (about 110).
  A spec with `steel` (a pressed wheel's profile from the barrel in to the hub's centre, van_detail /
  stepvan_detail) gets that dish in place of spokes: `steel_hub` = (the profile index where the hub or its cap
  starts, its material), `holes` = dict(n, band, at, half, inset): n dark holes in the profile's band `band`, the
  first centred `at` degrees, each `half` degrees to either side, `inset` of the band's width in from its edges.
  `no_brake` leaves disc and caliper out.
fine_spec(spec)  the spec for the driven car's level (`fine`): build_wheel then makes a rounder tyre with a ridged
  sidewall and lugs over its shoulder (lugs(), which the pickup calls with its own rows), spokes with rounded edges
  and a dark channel down their face, sunk bolts, a ringed cap, a valve, a vented and drilled disc, a caliper with
  pistons and pads
Materials by name from kit.M: Tyre (tread), Tyre Wall (sidewalls), Rim (bright face), Rim Dark (pockets and
barrel), Brake, Caliper, Chrome.
UVs (layer UVMap) address the engine's shared vehicle atlas (src/world/Vehicles.js getVehicleAtlas), as the engine's
own wheels do: the tread 30 blocks round (u) by the tyre's width (v), the sidewall's lettering twice round with v
from the tread's edge (0) to the bead (1), the disc's machining rings by radius. Hero and mid carry them.
"""
import json
import math

import bpy

from . import kit
from .kit import M
from .loft import Curve

# everything as (radius, axial) with axial +x = outboard
ALLOY_19 = dict(
    tyre_r=0.335, tyre_w=0.235,
    # outboard half of the tyre, bead to the tread's centre; the inboard half is its mirror, without the grooves
    tyre=[(0.2485, 0.1050), (0.2560, 0.1170), (0.2680, 0.1225), (0.2800, 0.1215), (0.3020, 0.1190),
          (0.3200, 0.1120), (0.3300, 0.1000), (0.3342, 0.0880), (0.3350, 0.0700),
          (0.3350, 0.0560), (0.3290, 0.0510), (0.3350, 0.0460),            # groove
          (0.3350, 0.0100), (0.3290, 0.0000)],                             # half of the centre groove
    grooves_inboard=[(0.3350, -0.0100), (0.3350, -0.0460), (0.3290, -0.0510), (0.3350, -0.0560)],
    segments=48,
    # rim: lip (bright) then barrel (dark), outboard to inboard
    lip=[(0.2495, 0.1030), (0.2480, 0.1100), (0.2400, 0.1125), (0.2330, 0.1090)],
    barrel=[(0.2330, 0.1090), (0.2270, 0.0900), (0.2240, 0.0200), (0.2250, -0.0900), (0.2420, -0.1060)],
    rim_segments=40,
    spokes=5, twin_hub=9.0, twin_rim=16.5,          # twin spokes: half angle between the pair at the hub / rim (deg)
    spoke_r=[0.058, 0.095, 0.135, 0.175, 0.210, 0.2345],
    spoke_face=[0.0690, 0.0700, 0.0760, 0.0880, 0.1010, 0.1100],   # axial position of the spoke's face along it
    spoke_w=[0.036, 0.029, 0.026, 0.025, 0.027, 0.034],
    spoke_d=[0.034, 0.022, 0.018, 0.018, 0.018, 0.020],
    hub=[(0.0005, 0.0800), (0.0260, 0.0795), (0.0300, 0.0760), (0.0320, 0.0715), (0.0600, 0.0705), (0.0680, 0.0640),
         (0.0700, 0.0350)],
    cap_rows=3,                                     # the first hub rows are the centre cap
    bolts=5, bolt_r=0.046, bolt_size=0.0085,
    disc=[(0.0700, 0.0500), (0.0880, 0.0500), (0.0880, 0.0280), (0.1740, 0.0280), (0.1740, 0.0020), (0.0880, 0.0020)],
    caliper=dict(r0=0.105, r1=0.190, x0=-0.012, x1=0.048, arc=56),
)


class _Mesh:
    def __init__(self, names):
        self.v, self.f, self.m, self.uv, self.names = [], [], [], [], names

    def lathe(self, profile, segments, mat, uv=None):
        """Revolve a (radius, axial) profile about X. mat: a name, or one name per band of the profile.
        uv(j, turn) -> (u, v) of profile point j at `turn` (0..1 round the axle), or None for no mapping there."""
        base, n = len(self.v), len(profile)
        for k in range(segments):
            a = 2 * math.pi * k / segments
            c, s = math.cos(a), math.sin(a)
            self.v += [(x, r * c, r * s) for r, x in profile]
        for k in range(segments):
            k1 = (k + 1) % segments
            for j in range(n - 1):
                self.f.append((base + k * n + j, base + k1 * n + j, base + k1 * n + j + 1, base + k * n + j + 1))
                self.m.append(self.names.index(mat if isinstance(mat, str) else mat[j]))
                t0, t1 = k / segments, (k + 1) / segments
                q = uv and [uv(j, t0), uv(j, t1), uv(j + 1, t1), uv(j + 1, t0)]
                self.uv.append(q if q and all(q) else None)

    def quad(self, pts, mat):
        base = len(self.v)
        self.v += pts
        self.f.append(tuple(range(base, base + len(pts))))
        self.m.append(self.names.index(mat))
        self.uv.append(None)

    def grid(self, rows, mats):
        """Quads between consecutive rows of points; mats: one material per column of quads."""
        base, n = len(self.v), len(rows[0])
        for r in rows:
            self.v += r
        for i in range(len(rows) - 1):
            for j in range(n - 1):
                self.f.append((base + i * n + j, base + i * n + j + 1, base + (i + 1) * n + j + 1, base + (i + 1) * n + j))
                self.m.append(self.names.index(mats[j]))
                self.uv.append(None)

    def build(self, name, sharp=30):
        me = bpy.data.meshes.new(name)
        me.from_pydata(self.v, [], self.f)
        for n in self.names:
            me.materials.append(M.get(n) or bpy.data.materials[n])      # (a reopened .blend: build_level)
        for p, m in zip(me.polygons, self.m):
            p.material_index = m
        if any(self.uv):                     # corner by corner (the faces keep their order and their first corner)
            layer = me.uv_layers.new(name='UVMap')
            for p, q in zip(me.polygons, self.uv):
                for li, w in zip(p.loop_indices, q or ()):
                    layer.data[li].uv = w
        ob = kit.add_object(name, me)
        kit.recalc(ob, merge=1e-5)
        kit.sharp_by_angle(ob, sharp)
        return ob


def _rot(p, deg):
    """Rotate (x, y, z) about X by deg."""
    a = math.radians(deg)
    c, s = math.cos(a), math.sin(a)
    x, y, z = p
    return (x, y * c - z * s, y * s + z * c)


TREAD_BLOCKS = 30          # the atlas tread tile repeats this often round the tyre (as the engine's own wheels)


def _tyre_uv(profile, spec, side):
    """uv(j, turn) for a tyre profile: bands that end on the tread's radius are tread, the others sidewall."""
    r, w, bead = spec['tyre_r'], spec['tyre_w'], spec['tyre'][0][0]
    tread = [min(a[0], b[0]) > r - 0.012 for a, b in zip(profile, profile[1:])]

    def uv(band):
        def f(j, turn):
            rad, x = profile[j]
            if tread[band]:
                return (turn * TREAD_BLOCKS, x / w + 0.5)
            return (-side * turn * 2, 1 - min(1.0, max(0.0, (rad - bead) / (r - bead))))
        return f
    return tread, uv


def _lathe_tyre(mesh, profile, segments, spec, side):
    tread, uv = _tyre_uv(profile, spec, side)
    for band in range(len(profile) - 1):                 # band by band: each corner takes its own band's mapping
        mesh.lathe(profile[band:band + 2], segments, 'Tyre Tread' if tread[band] else 'Tyre Wall',
                   uv=lambda j, turn, band=band: uv(band)(band + j, turn))


def _disc_uv(profile):
    return lambda j, turn: (turn * 6, profile[j][0] * 12)


def _caliper(key, spec, caliper_at, steps=5):
    """A block that wraps the disc's outer edge over an arc."""
    c = spec['caliper']
    if spec.get('fine'):
        return _fine_caliper(key, spec, caliper_at)
    cm = _Mesh(['Caliper'])
    rows = []
    for i in range(steps + 1):
        ang = caliper_at + c['arc'] * (i / steps - 0.5)
        edge = 0.012 if i in (0, steps) else 0.0
        sec = [(c['x0'], c['r0'] + edge, 0), (c['x0'], c['r1'] - 0.010 - edge, 0), (c['x0'] + 0.012, c['r1'] - edge, 0),
               (c['x1'] - 0.010, c['r1'] - edge, 0), (c['x1'], c['r1'] - 0.012 - edge, 0), (c['x1'], c['r0'] + edge, 0)]
        rows.append([_rot((x, 0.0, rad), ang - 90.0) for x, rad, _ in sec])
    cm.grid(rows, ['Caliper'] * 5)
    cm.quad(rows[0][::-1], 'Caliper')
    cm.quad(rows[-1], 'Caliper')
    return cm.build(key + '_BrakePad', sharp=30)


# ---------------------------------------------------------------- the driven car's level
def fine_spec(spec, segments=64, rim_segments=48, lugs=60):
    """The same wheel for the driven car (see the header); lugs: how many round the shoulder (0: none)."""
    return dict(spec, segments=segments, rim_segments=rim_segments, fine=dict(lugs=lugs))


def lugs(name, side, rows, n, half=(0.38, 0.31), drop=0.012, material='Tyre'):
    """n rubber lugs round a tyre's shoulder: rows [(axial, radius, skew, more on every second lug)] from the tread's
    edge down the sidewall, half: half widths (foot, top) in pitches, drop: how far the feet sink. The side they
    face out to: +1 or -1."""
    verts, faces = [], []
    m = len(rows)
    for k in range(n):
        start = len(verts)
        for x, r, skew, alt in rows:
            for dr, da in ((-drop, -half[0]), (0, -half[1]), (0, half[1]), (-drop, half[0])):
                a, rad = (k + skew + da) * math.tau / n, r + alt * (k % 2) + dr
                verts.append((side * x, rad * math.cos(a), rad * math.sin(a)))
        for i in range(m - 1):
            for j in range(3):
                a = start + 4 * i + j
                faces.append((a, a + 1, a + 5, a + 4))
        e = start + 4 * (m - 1)
        faces.extend([(start + 3, start + 2, start + 1, start), (e, e + 1, e + 2, e + 3)])
    ob = kit.mesh(name, verts, faces, M[material], smooth=False)
    if ob.data.polygons[1].normal.y < 0:                 # the top of the first lug faces out along +y
        ob.data.flip_normals()
    return ob


def _between(pts, n):
    """A smooth line through profile points (Catmull-Rom), n steps between every two."""
    out = []
    for i in range(len(pts) - 1):
        p0, p1, p2, p3 = pts[max(i - 1, 0)], pts[i], pts[i + 1], pts[min(i + 2, len(pts) - 1)]
        for k in range(n):
            t = k / n
            out.append(tuple(0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3)
                             for a, b, c, d in zip(p0, p1, p2, p3)))
    return out + [tuple(pts[-1])]


def _fine_tyre(spec):
    """The tyre's profile: a smooth sidewall with two fine ridges, the hero's tread, a plain inboard side."""
    out = [tuple(p) for p in spec['tyre']]
    side = _between(out[:9], 2)
    for at, up in ((0.40, 0.0009), (0.62, 0.0007)):      # a ridge: up, along and down again, square to the wall
        r = out[0][0] + (out[8][0] - out[0][0]) * at
        i = next(k for k, q in enumerate(side) if k > 4 and q[0] > r)
        (ra, xa), (rb, xb) = side[i - 1], side[i]
        x = lambda q: xa + (xb - xa) * (q - ra) / (rb - ra)  # noqa: E731
        side[i:i] = [(r - 0.0012, x(r - 0.0012)), (r - 0.0006, x(r) + up), (r + 0.0006, x(r) + up), (r + 0.0012, x(r + 0.0012))]
        side = [side[0]] + [q for p, q in zip(side, side[1:]) if q[0] - p[0] > 1e-4 or q[0] < out[2][0] or q[0] > out[6][0]]
    back = [(r, -x) for r, x in (out[k] for k in (8, 7, 6, 4, 2, 0))]
    return side + out[9:] + [tuple(p) for p in spec['grooves_inboard']] + back


def _fine_spokes(mesh, spec, dished=0.0032):
    """Twin spokes with rounded edges and a dark channel that runs out before the hub and the lip."""
    n, rr = spec['spokes'], spec['spoke_r']
    face, ww, dd = (Curve(list(zip(rr, spec[k]))) for k in ('spoke_face', 'spoke_w', 'spoke_d'))
    steps, ch = 12, 0.0048
    for k in range(n):
        for sgn in (-1, 1):
            rows = []
            for i in range(steps + 1):
                u = i / steps
                rad = rr[0] + (rr[-1] - rr[0]) * u
                ang = 360.0 * k / n + sgn * (spec['twin_hub'] + (spec['twin_rim'] - spec['twin_hub']) * u)
                w, d, x = ww(rad) / 2, dd(rad), face(rad)
                g = w * 0.40 * max(0.0, min(1.0, (u - 0.14) / 0.12, (0.93 - u) / 0.10))     # half the channel
                deep = dished * min(1.0, g / (w * 0.40) * 2) if g > 0 else 0.0
                half = [(x - d, w * 0.80), (x - d * 0.55, w), (x - ch, w), (x - ch * 0.35, w - ch * 0.30), (x, w - ch),
                        (x, g + 0.0008), (x - deep, g * 0.72 + 0.0004)]
                sec = [(a, rad, -b) for a, b in half] + [(a, rad, b) for a, b in reversed(half)]
                rows.append([_rot(p, ang) for p in sec])
            mesh.grid(rows, ['Rim Dark', 'Rim Dark', 'Rim', 'Rim', 'Rim', 'Rim Dark', 'Rim Dark', 'Rim Dark', 'Rim', 'Rim', 'Rim', 'Rim Dark',
                             'Rim Dark'])


def _turned(mesh, at_r, ang, profile, segments, mat, start=0.0):
    """A small (radius, axial) profile turned about an axle-parallel axis at radius at_r, ang degrees round the wheel."""
    rings = [[_rot((x, at_r + r * math.cos(math.tau * j / segments + start), r * math.sin(math.tau * j / segments + start)), ang)
              for j in range(segments + 1)] for r, x in profile]
    mesh.grid(rings, [mat] * segments)


def _fine_rim(mesh, spec):
    seg = spec['rim_segments']
    mesh.lathe(_between([tuple(p) for p in spec['lip']], 3), seg, 'Rim')
    b = [tuple(p) for p in spec['barrel']]
    (r0, x0), (r1, x1) = b[0], b[1]
    step = [(r0, x0), (r0 - 0.0010, x0 - 0.004), (r0 - 0.0046, x0 - 0.005), (r1 + 0.0010, x0 - 0.007)]    # a machined step inside the lip
    mesh.lathe(step, seg, ['Rim', 'Rim', 'Rim Dark'])
    mesh.lathe([step[-1]] + b[1:], seg, 'Rim Dark')
    hub, cap = [tuple(p) for p in spec['hub']], spec['cap_rows']
    top = hub[:cap + 1]
    rc = top[-1][0]
    ring = [(top[0][0], top[0][1]), (rc * 0.62, top[0][1] - 0.0003), (rc * 0.66, top[0][1] - 0.0014), (rc * 0.70, top[0][1] - 0.0014),
            (rc * 0.74, top[0][1] - 0.0004)] + top[1:]
    mesh.lathe(ring, 40, ['Rim Dark', 'Chrome', 'Chrome', 'Chrome'] + ['Rim Dark'] * (len(ring) - 5))
    mesh.lathe(hub[cap:], 40, 'Rim')
    # ---- bolts: a dark well sunk in the hub's face, a chamfered hexagon in it
    x, s = hub[cap + 1][1], spec['bolt_size']
    for k in range(spec['bolts']):
        ang = 360.0 * (k + 0.5) / spec['bolts']
        _turned(mesh, spec['bolt_r'], ang, [(s * 1.62, x - 0.002), (s * 1.55, x + 0.0009), (s * 1.38, x + 0.0009), (s * 1.30, x - 0.0010),
                                            (0.0002, x - 0.0010)], 16, 'Rim Dark')
        _turned(mesh, spec['bolt_r'], ang, [(s, x - 0.002), (s, x + 0.0062), (s * 0.86, x + 0.0080), (s * 0.40, x + 0.0080), (s * 0.34, x + 0.0068),
                                            (0.0002, x + 0.0068)], 6, 'Chrome')
    # ---- the valve, between two pairs of spokes just inside the lip
    ang, r_v = 180.0 / spec['spokes'], spec['spoke_r'][-1] - 0.012
    xv = spec['spoke_face'][-1] - 0.022
    _turned(mesh, r_v, ang, [(0.0050, xv - 0.024), (0.0046, xv - 0.006), (0.0034, xv - 0.004), (0.0034, xv + 0.007), (0.0028, xv + 0.009),
                             (0.0002, xv + 0.009)], 10, 'Rim Dark')


def _fine_disc(mesh, spec, seg=48):
    """The disc with its bell: two faces and the vent between them, a ring of drillings drawn just off the outer face."""
    (ri, xb), (rh, _), (_, xo), (ro, _), (_, xi), _ = (tuple(p) for p in spec['disc'])
    t = xo - xi
    prof = [(ri, xb), (rh - 0.0015, xb), (rh, xb - 0.0015), (rh, xo + 0.0004), (rh + 0.004, xo), (ro - 0.0012, xo), (ro, xo - 0.0012),
            (ro, xo - 0.34 * t), (ro - 0.007, xo - 0.36 * t), (ro - 0.007, xi + 0.36 * t), (ro, xi + 0.34 * t), (ro, xi + 0.0012),
            (ro - 0.0012, xi), (rh, xi)]
    mats = ['Brake Disc'] * 7 + ['Rim Dark'] * 3 + ['Brake Disc'] * 3
    for band, mat in enumerate(mats):
        mesh.lathe(prof[band:band + 2], seg, mat, uv=(lambda j, turn, band=band: _disc_uv(prof)(band + j, turn)) if mat == 'Brake Disc' else None)
    for k in range(18):                                  # slanted rows of three
        for i in range(3):
            r = rh + 0.016 + (ro - rh - 0.028) * i / 2
            a = 360.0 * (k + 0.24 * i) / 18
            mesh.quad([_rot((xo + 0.0004, r + 0.0032 * math.cos(math.tau * j / 7), 0.0032 * math.sin(math.tau * j / 7)), a) for j in range(7)],
                      'Rim Dark')


def _fine_caliper(key, spec, caliper_at, steps=12):
    """The caliper with rounded shoulders and a waist, two pistons' caps on its outer face, the pads and their pins."""
    c = spec['caliper']
    cm = _Mesh(['Caliper', 'Rim Dark', 'Chrome'])
    rows = []
    for i in range(steps + 1):
        t = 2 * i / steps - 1
        ang = caliper_at + c['arc'] * t / 2
        edge = 0.011 * max(0.0, (abs(t) - 0.80) / 0.20) ** 2
        waist = 0.0035 * (1 - min(1.0, abs(t) / 0.22) ** 2) if abs(t) < 0.22 else 0.0
        r0, r1, x0, x1 = c['r0'] + edge, c['r1'] - edge - waist, c['x0'], c['x1'] - edge * 0.5 - waist
        sec = [(x0, r0), (x0, r1 - 0.010), (x0 + 0.004, r1 - 0.003), (x0 + 0.012, r1), (x1 - 0.014, r1), (x1 - 0.006, r1 - 0.0025),
               (x1 - 0.0015, r1 - 0.009), (x1, r1 - 0.017), (x1, r0 + 0.010), (x1 - 0.003, r0 + 0.003), (x1 - 0.010, r0)]
        rows.append([_rot((x, 0.0, r), ang - 90.0) for x, r in sec])
    cm.grid(rows, ['Caliper'] * 10)
    cm.quad(rows[0][::-1], 'Caliper')
    cm.quad(rows[-1], 'Caliper')
    rm, x1 = (c['r0'] + c['r1']) / 2 - 0.004, c['x1']
    for sgn in (-1, 1):
        a = caliper_at + sgn * c['arc'] * 0.25
        _turned(cm, rm, a, [(0.0170, x1 - 0.002), (0.0165, x1 + 0.0016), (0.0145, x1 + 0.0026), (0.0112, x1 + 0.0026), (0.0105, x1 + 0.0014),
                            (0.0002, x1 + 0.0014)], 18, 'Caliper')
        _turned(cm, c['r1'] - 0.012, caliper_at + sgn * c['arc'] * 0.10, [(0.0036, x1 - 0.004), (0.0036, x1 + 0.0022), (0.0002, x1 + 0.0026)], 8, 'Chrome')
    return cm.build(key + '_BrakePad', sharp=38)


def _finish(root, parts, side):
    for p in parts:
        if side < 0:
            for v in p.data.vertices:
                v.co.x = -v.co.x
            p.data.flip_normals()
        p.parent = root
    return root


def build_wheel(key, centre, spec=ALLOY_19, caliper_at=200.0):
    side = 1 if centre[0] > 0 else -1
    root = bpy.data.objects.new(key, None)
    root.empty_display_size = 0.3
    bpy.context.scene.collection.objects.link(root)
    root.location = centre
    root['wheel'] = json.dumps({'spec': spec, 'caliper_at': caliper_at, 'side': side})      # for build_level
    parts, fine = [], spec.get('fine')

    # ---- tyre
    t = _Mesh(['Tyre Tread', 'Tyre Wall'])
    out = spec['tyre']
    mirrored = [(r, -x) for r, x in out[:9]]
    _lathe_tyre(t, _fine_tyre(spec) if fine else out + spec['grooves_inboard'] + mirrored[::-1], spec['segments'], spec, side)
    parts.append(t.build(key + '_Tyre', sharp=38))
    if fine and fine['lugs']:                            # over the shoulder: on the profile's own points, a little proud
        rows = [(out[k][1] + 0.0012, min(out[k][0] + up, spec['tyre_r'] - 0.0002), skew, alt)
                for k, up, skew, alt in ((8, 0.0, 0.0, 0.0), (7, 0.0004, 0.05, 0.0), (6, 0.0010, 0.12, 0.0), (5, 0.0008, 0.18, 0.004))]
        parts.append(lugs(key + '_Lugs', 1, rows, fine['lugs'], half=(0.43, 0.38), drop=0.004))

    # ---- rim: lip, barrel, spokes, hub, cap, bolts
    r = _Mesh(['Rim', 'Rim Dark', 'Chrome'])
    if fine:
        _fine_rim(r, spec)
        _fine_spokes(r, spec)
        parts.append(r.build(key + '_Rim', sharp=42))
        d = _Mesh(['Brake Disc', 'Rim Dark'])
        _fine_disc(d, spec)
        parts += [d.build(key + '_Disc', sharp=40), _caliper(key, spec, caliper_at)]
        return _finish(root, parts, side)
    r.lathe(spec['lip'], spec['rim_segments'], 'Rim')
    r.lathe(spec['barrel'], spec['rim_segments'], 'Rim Dark')
    hub = spec['hub']
    cap = spec['cap_rows']
    r.lathe(hub[:cap + 1], 20, 'Rim Dark')
    r.lathe(hub[cap:], 20, 'Rim')
    n = spec['spokes']
    rr, face, ww, dd = spec['spoke_r'], spec['spoke_face'], spec['spoke_w'], spec['spoke_d']
    for k in range(n):
        for sgn in (-1, 1):
            rows = []
            for i, rad in enumerate(rr):
                u = (rad - rr[0]) / (rr[-1] - rr[0])
                ang = 360.0 * k / n + sgn * (spec['twin_hub'] + (spec['twin_rim'] - spec['twin_hub']) * u)
                w, d, x = ww[i] / 2, dd[i], face[i]
                ch = 0.005
                sec = [(x - d, rad, -w), (x - ch, rad, -w), (x, rad, -w + ch), (x, rad, w - ch), (x - ch, rad, w), (x - d, rad, w)]
                rows.append([_rot(p, ang) for p in sec])
            r.grid(rows, ['Rim Dark', 'Rim Dark', 'Rim', 'Rim Dark', 'Rim Dark'])
    for k in range(spec['bolts']):
        ang = 360.0 * (k + 0.5) / spec['bolts']
        s, x0, x1 = spec['bolt_size'], hub[cap + 1][1] - 0.004, hub[cap + 1][1] + 0.007
        ring = [(s * math.cos(math.pi * j / 3), s * math.sin(math.pi * j / 3)) for j in range(6)]
        lo = [_rot((x0, spec['bolt_r'] + a, b), ang) for a, b in ring]
        hi = [_rot((x1, spec['bolt_r'] + a * 0.85, b * 0.85), ang) for a, b in ring]
        for j in range(6):
            j1 = (j + 1) % 6
            r.quad([lo[j], lo[j1], hi[j1], hi[j]], 'Chrome')
        r.quad(hi, 'Chrome')
    parts.append(r.build(key + '_Rim', sharp=28))

    # ---- brake disc
    d = _Mesh(['Brake Disc'])
    d.lathe(spec['disc'], 28, 'Brake Disc', uv=_disc_uv(spec['disc']))
    parts.append(d.build(key + '_Disc', sharp=40))

    parts.append(_caliper(key, spec, caliper_at))
    return _finish(root, parts, side)


# ---------------------------------------------------------------- the game's lower levels
def _thin(profile, tol, keep=()):
    """The indices of a profile's points that shape it to within tol (Douglas-Peucker); `keep` always among them."""
    def between(a, b):
        (r0, x0), (r1, x1) = profile[a], profile[b]
        dr, dx = r1 - r0, x1 - x0
        far, at = tol, None
        for i in range(a + 1, b):
            d = abs((profile[i][0] - r0) * dx - (profile[i][1] - x0) * dr) / (math.hypot(dr, dx) or 1e-9)
            if d > far:
                far, at = d, i
        return [] if at is None else between(a, at) + [at] + between(at, b)
    marks = sorted({0, len(profile) - 1, *keep})
    return [i for a, b in zip(marks, marks[1:]) for i in [a] + between(a, b)] + [marks[-1]]


def _outboard(ob):
    """Faces that look along the axle look outboard (+x): a flat face has no inside for kit.recalc to find."""
    for p in ob.data.polygons:
        if p.normal.x < -0.3:
            p.flip()
    return ob


def build_level(root, level):
    """Replace the parts of a wheel built by build_wheel with those of game level 'mid' or 'far' (see the header)."""
    info = json.loads(root['wheel'])
    spec, side, key, far = info['spec'], info['side'], root.name, level == 'far'
    for o in list(root.children):
        if o.type == 'MESH':
            bpy.data.meshes.remove(o.data)
    seg = 10 if far else 24
    r, hw = spec['tyre_r'], spec['tyre_w'] / 2
    out = [tuple(p) for p in spec['tyre'][:9]]           # bead to the tread's edge, outboard
    lip, barrel, hub = spec['lip'], spec['barrel'], spec['hub']
    parts = []

    # ---- tyre: the hero's outline, without its grooves
    t = _Mesh(['Tyre Tread', 'Tyre Wall'])
    if far:
        prof = [out[0], out[4], out[8], (r, -out[8][1]), (out[0][0], -out[0][1])]
    else:
        prof = [out[0], out[2], out[4], out[6], out[8], (r, -out[8][1]), (out[6][0], -out[6][1]), (out[3][0], -out[3][1]),
                (out[0][0], -out[0][1])]
    _lathe_tyre(t, prof, seg, spec, side)
    parts.append(t.build(key + '_Tyre', sharp=38))

    # ---- rim
    m = _Mesh(['Rim', 'Rim Dark', 'Chrome'])
    steel = [tuple(p) for p in spec.get('steel') or ()]
    if far:
        # one face inside the bead: bright and dark wedges for the spokes and the gaps between them; a pressed
        # wheel keeps its dish in three bands
        x, rim_r = lip[1][1] - 0.02, lip[0][0]
        if steel:
            m.lathe([(rim_r, x), steel[len(steel) // 3], steel[2 * len(steel) // 3], (0.0, steel[-1][1])], seg, 'Rim')
        else:
            n = spec['spokes']
            hub_r = hub[-2][0]
            for k in range(2 * n):
                a0, a1 = 360.0 * (k - 0.5) / (2 * n), 360.0 * (k + 0.5) / (2 * n)
                m.quad([_rot((x, hub_r, 0), a0), _rot((x, rim_r, 0), a0), _rot((x, rim_r, 0), a1), _rot((x, hub_r, 0), a1)],
                       'Rim Dark' if k % 2 else 'Rim')
                m.quad([(x + 0.004, 0, 0), _rot((x, hub_r, 0), a0), _rot((x, hub_r, 0), a1)], 'Rim')
    else:
        m.lathe([tuple(lip[0]), tuple(lip[2]), tuple(lip[3])], seg, 'Rim')
        m.lathe([tuple(barrel[0]), tuple(barrel[1]), tuple(barrel[3])], seg, 'Rim Dark')
        if steel:
            hub_at, hub_mat = spec['steel_hub']
            holes = spec.get('holes')
            keep = _thin(steel, 0.004, [hub_at] + ([holes['band'], holes['band'] + 1] if holes else []))
            m.lathe([steel[i] for i in keep[:-1]] + [(0.0, steel[-1][1])], seg,
                    ['Rim' if i < hub_at else hub_mat for i in keep[:-1]])
            if holes:                                    # dark patches just off the dish: they show the wheel turning
                (r0, x0), (r1, x1) = steel[holes['band']], steel[holes['band'] + 1]
                (ra, xa), (rb, xb) = ((r0 + (r1 - r0) * t, x0 + (x1 - x0) * t + 0.002)
                                      for t in (holes['inset'], 1 - holes['inset']))
                for k in range(holes['n']):
                    a0, a1 = (360.0 * k / holes['n'] + holes['at'] + d for d in (-holes['half'], holes['half']))
                    m.quad([_rot((xa, ra, 0), a0), _rot((xa, ra, 0), a1), _rot((xb, rb, 0), a1), _rot((xb, rb, 0), a0)],
                           'Rim Dark')
        else:
            n = spec['spokes']
            rr, face, ww, dd = spec['spoke_r'], spec['spoke_face'], spec['spoke_w'], spec['spoke_d']
            for k in range(n):
                for sgn in (-1, 1):
                    rows = []
                    for i in (0, 2, 5):
                        rad = rr[i]
                        u = (rad - rr[0]) / (rr[-1] - rr[0])
                        ang = 360.0 * k / n + sgn * (spec['twin_hub'] + (spec['twin_rim'] - spec['twin_hub']) * u)
                        w, d, x = ww[i] / 2, dd[i], face[i]
                        rows.append([_rot(q, ang) for q in ((x - d, rad, -w), (x, rad, -w), (x, rad, w), (x - d, rad, w))])
                    m.grid(rows, ['Rim Dark', 'Rim', 'Rim Dark'])
            cap = spec['cap_rows']
            m.lathe([(0.0, hub[0][1]), tuple(hub[cap])], 12, 'Rim Dark')
            m.lathe([tuple(hub[cap]), tuple(hub[cap + 1]), tuple(hub[-1])], 12, 'Rim')
    parts.append(_outboard(m.build(key + '_Rim', sharp=28)))

    # ---- brake: the disc's outboard face and edge, the caliper as a wedge
    if not far and not spec.get('no_brake'):
        prof = [tuple(q) for q in spec['disc'][2:5]]
        d = _Mesh(['Brake Disc'])
        d.lathe(prof, 16, 'Brake Disc', uv=_disc_uv(prof))
        parts.append(d.build(key + '_Disc', sharp=40))
        parts.append(_caliper(key, spec, info['caliper_at'], steps=2))
    return _finish(root, parts, side)
