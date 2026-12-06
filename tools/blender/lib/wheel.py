"""A road wheel: tyre with a rim-protector edge and tread grooves, a twin-spoke alloy with a machined face, hub,
bolts and a plain centre cap, brake disc and caliper.

build_wheel(key, centre, spec=ALLOY_19, caliper_at=200) -> the wheel's root empty at `centre`
  children (contract of tools/blender/README.md): <key>_Tyre, <key>_Rim, <key>_Disc spin with the wheel;
  <key>_BrakePad (the caliper) steers but does not spin. Axle along local X; built for the right side (outer
  face +x) and mirrored when centre.x < 0. caliper_at: degrees about the axle, 0 = forward, 90 = up.
Materials by name from kit.M: Tyre, Rim (bright face), Rim Dark (pockets and barrel), Brake, Caliper, Chrome.
"""
import math

import bpy

from . import kit
from .kit import M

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
        self.v, self.f, self.m, self.names = [], [], [], names

    def lathe(self, profile, segments, mat, close=False):
        """Revolve a (radius, axial) profile about X."""
        base, n = len(self.v), len(profile)
        for k in range(segments):
            a = 2 * math.pi * k / segments
            c, s = math.cos(a), math.sin(a)
            self.v += [(x, r * c, r * s) for r, x in profile]
        for k in range(segments):
            k1 = (k + 1) % segments
            for j in range(n - 1):
                self.f.append((base + k * n + j, base + k1 * n + j, base + k1 * n + j + 1, base + k * n + j + 1))
                self.m.append(self.names.index(mat))

    def quad(self, pts, mat):
        base = len(self.v)
        self.v += pts
        self.f.append(tuple(range(base, base + len(pts))))
        self.m.append(self.names.index(mat))

    def grid(self, rows, mats):
        """Quads between consecutive rows of points; mats: one material per column of quads."""
        base, n = len(self.v), len(rows[0])
        for r in rows:
            self.v += r
        for i in range(len(rows) - 1):
            for j in range(n - 1):
                self.f.append((base + i * n + j, base + i * n + j + 1, base + (i + 1) * n + j + 1, base + (i + 1) * n + j))
                self.m.append(self.names.index(mats[j]))

    def build(self, name, sharp=30, flip_check=True):
        me = bpy.data.meshes.new(name)
        me.from_pydata(self.v, [], self.f)
        for n in self.names:
            me.materials.append(M[n])
        for p, m in zip(me.polygons, self.m):
            p.material_index = m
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


def build_wheel(key, centre, spec=ALLOY_19, caliper_at=200.0):
    side = 1 if centre[0] > 0 else -1
    root = bpy.data.objects.new(key, None)
    root.empty_display_size = 0.3
    bpy.context.scene.collection.objects.link(root)
    root.location = centre
    parts = []

    # ---- tyre
    t = _Mesh(['Tyre'])
    out = spec['tyre']
    mirrored = [(r, -x) for r, x in out[:9]]
    profile = out + spec['grooves_inboard'] + mirrored[::-1]
    t.lathe(profile, spec['segments'], 'Tyre')
    parts.append(t.build(key + '_Tyre', sharp=38))

    # ---- rim: lip, barrel, spokes, hub, cap, bolts
    r = _Mesh(['Rim', 'Rim Dark', 'Chrome'])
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
    d = _Mesh(['Brake'])
    disc = spec['disc']
    d.lathe(disc, 28, 'Brake')
    parts.append(d.build(key + '_Disc', sharp=40))

    # ---- caliper: a block that wraps the disc's outer edge over an arc
    c = spec['caliper']
    cm = _Mesh(['Caliper'])
    steps = 5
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
    parts.append(cm.build(key + '_BrakePad', sharp=30))

    for p in parts:
        if side < 0:
            for v in p.data.vertices:
                v.co.x = -v.co.x
            p.data.flip_normals()
        p.parent = root
    return root
