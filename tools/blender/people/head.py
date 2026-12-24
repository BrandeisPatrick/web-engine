"""head: the faces. One sculpt with the numbers of a face as its options; eight faces made from it, nobody's portrait.

The head stands on the neck joint: chin at z = 1.552, crown at 1.780 before the hair, the eyes at 1.664. Fields for the
head with its neck and ears, the brows and the lashes; the eyeballs are turned rings (white, iris, pupil).
"""
import numpy as np

from sdf import F, bump, capsule, chain, ellipsoid, mirror, noise, rot, smax, smin, smooth, sphere

O = np.array([0, 0.004, 1.552], F)            # the chin's level on the head's axis
EYE = np.array([.0315, -.0770, .1125], F)      # the left eyeball's centre in the head's frame
BALL = .0121

BASE = dict(wide=1.0, jaw=1.0, chin=1.0, chinw=1.0, nose=1.0, nosew=1.0, bridge=1.0, brow=1.0, lips=1.0, mouth=1.0, cheek=1.0, eye=1.0, tilt=0.0, neck=1.0,
            age=0.0, ear=1.0, deep=0.0, adam=1.0, cheeks=0.0)
FACES = {
    'm1': dict(),
    'm2': dict(wide=1.02, jaw=1.08, chin=1.06, nose=1.0, nosew=1.32, bridge=.72, lips=1.45, mouth=1.07, brow=.95, cheek=1.05),
    'm3': dict(wide=1.03, jaw=1.0, chin=.92, nose=.9, nosew=1.1, bridge=.62, brow=.6, lips=1.1, cheek=1.3, eye=.86, tilt=5, neck=.97),
    'm4': dict(wide=1.0, jaw=1.02, chin=1.0, nose=1.14, nosew=1.12, bridge=1.08, brow=1.15, lips=.72, cheek=.95, eye=.92, age=1.0, ear=1.12, deep=.4, cheeks=.25),
    'f1': dict(wide=.97, jaw=.84, chin=.86, chinw=.82, nose=.86, nosew=.86, bridge=.8, brow=.35, lips=1.35, mouth=.96, cheek=1.1, eye=1.09, tilt=2, neck=.83, ear=.92, adam=0),
    'f2': dict(wide=.99, jaw=.87, chin=.9, chinw=.86, nose=.88, nosew=1.2, bridge=.6, brow=.4, lips=1.75, mouth=1.03, cheek=1.18, eye=1.07, tilt=2, neck=.83, ear=.9, adam=0),
    'f3': dict(wide=1.0, jaw=.85, chin=.84, chinw=.82, nose=.78, nosew=.98, bridge=.5, brow=.25, lips=1.25, mouth=.93, cheek=1.35, eye=.92, tilt=6, neck=.82, ear=.92, adam=0, cheeks=.15),
    'f4': dict(wide=.98, jaw=.9, chin=.9, chinw=.9, nose=1.0, nosew=1.0, bridge=.9, brow=.5, lips=.8, mouth=.98, cheek=1.05, eye=.92, tilt=0, neck=.84, ear=1.0, age=.85, adam=0, cheeks=.2),
}


def opts(name):
    return {**BASE, **FACES[name]}


def local(p):
    return (p - O).astype(F)


def skull(q, o):
    """The cranium and the block of the face without its features (the hair grows from it). q: local, mirrored."""
    w = o['wide']
    d = ellipsoid(q, (0, .012, .150), (.0755 * w, .0955, .0790))
    d = smin(d, ellipsoid(q, (0, -.026, .118), (.0655 * w, .0655, .080)), .03)
    return d


def mouth_curves(q, o):
    """(x, the mouth line's z, the upper lip's edge, the lower lip's edge)."""
    x = np.abs(q[:, 0])
    m = .0262 * o['mouth']
    u = np.clip(x / m, 0, 1)
    line = .0455 - .0018 * bump(x, 0, .006) + .0010 * bump(x, .010, .006) + .0032 * smooth(.4, 1.0, u)
    k = o['lips']
    top = line + (.0058 * k) * (1 - u ** 2.0) * (1 - .20 * bump(x, 0, .0035)) + .0002
    low = line - (.0076 * k) * np.maximum(0, 1 - u ** 2.0) ** .8
    return x, m, line, top, low


def lip_distance(q, o):
    """Metres outside (+) or inside (-) the lips' outline, on the front of the face."""
    x, m, line, top, low = mouth_curves(q, o)
    z = q[:, 2]
    d = np.maximum(z - top, low - z)
    d = np.maximum(d, (x - m) * .8)
    return np.where(q[:, 1] < -.060, d, .02).astype(F)


def opening(q, o, grow=0.0):
    """The eye's almond, as distance in x, z round the eye's centre (negative: between the lids)."""
    e = o['eye']
    a = np.radians(o['tilt'] + 3)
    x, z = q[:, 0] - EYE[0], q[:, 2] - EYE[2]
    x, z = np.cos(a) * x + np.sin(a) * z, -np.sin(a) * x + np.cos(a) * z
    u = np.clip(x / .0148, -1, 1)
    up = .0056 * e * (1 - np.abs(u) ** 2.3) + .0002
    dn = -.0044 * e * (1 - np.abs(u) ** 2.0)
    return np.maximum(np.maximum(z - up, dn - z), np.abs(x) - .0146) - grow


def head(p, name):
    """The head with ears and neck."""
    o = opts(name)
    full = local(p)
    q = mirror(full)
    x, y, z = q[:, 0], q[:, 1], q[:, 2]
    w, j, c = o['wide'], o['jaw'], o['chin']
    d = skull(q, o)
    # jaw, chin, cheeks
    d = smin(d, ellipsoid(q, (0, -.036, .052), (.0510 * j, .0520, .0440)), .030)
    d = smin(d, capsule(q, (.0525 * j, .004, .062), (.022 * j, -.066, .016), .0135, .0125), .030)
    d = smin(d, ellipsoid(q, (0, -.0785 - .003 * (c - 1), .0165), (.0185 * o['chinw'], .0145 * c, .0135)), .020)
    d = smin(d, ellipsoid(q, (.0440 * w, -.0610 - .002 * o['cheek'], .0900), (.0200, .0170 * o['cheek'], .0150)), .024)
    d = smin(d, ellipsoid(q, (.0330, -.0650, .062), (.0190, .0150 + .004 * o['cheeks'], .0200)), .024)
    d = smin(d, ellipsoid(q, (0, -.0750, .0490), (.0300, .0215, .0230)), .020)                       # the muzzle
    # brow and eye sockets
    d = smin(d, chain(q, [(0, -.0850, .1270), (.0200, -.0850, .1290), (.0440, -.0700, .1290)], [.0070, .0078 + .0014 * o['brow'], .0060]), .020)
    d = smax(d, -ellipsoid(q, (.0325, -.1010, .1115), (.0215, .0200 + .003 * o['deep'], .0125)), .016)
    # nose: bridge, tip, wings, nostrils
    n, nw, br = o['nose'], o['nosew'], o['bridge']
    ty = -.0975 - .0115 * n
    nose = chain(q, [(0, -.0800 - .0050 * br, .1220), (0, -.0895 - .0070 * br, .1000), (0, ty + .0015, .0760)], [.0060, .0066 + .0012 * (nw - 1), .0080 + .0022 * (nw - 1)], .006)
    nose = smin(nose, sphere(q, (.0035 * nw, ty + .0010, .0735), .0076 + .0012 * nw), .006)
    nose = smin(nose, ellipsoid(q, (.0112 * nw, -.0940, .0712), (.0078, .0125, .0080)), .008)
    d = smin(d, nose, .011)
    d = smax(d, -ellipsoid(q, (.0062 * nw, ty + .0090, .0640), (.0032 * nw, .0052, .0036)), .003)
    d = groove(d, q, [(.0185 * nw, -.0890, .0670), (.0200 * nw, -.0880, .0730), (.0165 * nw, -.0920, .0790)], .0012, .0022)   # the crease behind the wing
    # lips and the line between them
    ax, m, line, top, low = mouth_curves(q, o)
    u = np.clip(ax / m, 0, 1)
    face = -.0968 + .26 * ax * u                                                                      # the lips' depth along the mouth
    k = o['lips']
    up = ln2(y - face - .0062, (z - (line + top) / 2) * 1.2) - (.0058 + .0012 * k) * (1 - .60 * u ** 2)
    dn = ln2(y - face - .0078, (z - (line * .45 + low * .55)) * 1.1) - (.0062 + .0014 * k) * (1 - .62 * u ** 2)
    side = (ax - m * 1.02)
    d = smin(d, np.maximum(up, side), .0055)
    d = smin(d, np.maximum(dn, side), .0055)
    d = smax(d, -np.maximum(ln2(y - face + .0040, (z - line) * 1.6) - .0050 * (1 - .4 * u), ax - m * 1.05), .0022)
    d = groove(d, q, [(0, -.1040, .0555), (0, -.1010, .0640)], .0010, .0028)                            # philtrum
    d = smax(d, -ellipsoid(q, (0, -.1010, .0300), (.0190, .0060, .0040)), .010)                         # under the lower lip
    d = groove(d, q, [(m * 1.00, -.0900, .0450), (m * 1.12, -.0870, .0430)], .0012, .0035)              # the corners
    # the lids: a shell over the eyeball, open in the almond
    e = q - EYE
    r = np.sqrt((e * e).sum(1))
    lids = smax(r - (BALL + .0021), y - (EYE[1] + .003), .004)
    d = smin(d, lids, .0055)
    front = y - (EYE[1] - .001)
    crease = np.abs(opening(q, o, .0036)) - .0004
    d = smax(d, -np.maximum(np.maximum(crease, -(z - EYE[2]) + .001), r - (BALL + .0045)), .0028)
    d = smax(d, -np.maximum(np.maximum(opening(q, o), front), .0085 - r), .0012)
    # ears
    s = o['ear'] * .9
    ec = np.array([.0715 * w, .0120, .0990], F)
    g = rot(rot(q, ec, 'z', -20), ec, 'x', -10) - ec
    disc = ellipsoid(g, (.004, .002, 0), (.0062, .0175 * s, .0315 * s))
    th = np.arctan2(g[:, 2], g[:, 1])
    rr = np.sqrt((g[:, 1] / .0165) ** 2 + (g[:, 2] / .0300) ** 2) / s
    helix = ln2((rr - .93) * .021, g[:, 0] - .0085) - .0030 * (1 - .75 * bump(th, np.pi, .9) - .75 * bump(th, -np.pi, .9))
    disc = smin(disc, helix, .003)
    disc = smax(disc, -ellipsoid(g, (.0120, -.0010, .0020), (.0085, .0085 * s, .0150 * s)), .004)
    disc = smin(disc, ellipsoid(g, (.0060, -.0130, .0000), (.0040, .0040, .0060)), .003)              # tragus
    d = smin(d, disc, .005)
    # neck
    nk = o['neck']
    neck = chain(q, [(0, .018, .060), (0, .014, .000), (0, .020, -.105)], [.049 * nk, .0515 * nk, .061 * nk], .02)
    d = smin(d, neck, .022)
    d = smin(d, capsule(q, (.050 * nk, .012, .040), (.012, -.036 * nk, -.085), .0095, .0085), .022)      # the neck's two cords
    if o['adam']:
        d = smin(d, ellipsoid(q, (0, -.0430 * nk, -.030), (.0085, .0090, .0120)), .014)
    # age: folds beside the mouth, under the eyes, across the forehead, a looser jaw
    a = o['age']
    if a:
        d = groove(d, q, [(.0200, -.0930, .0760), (.0310, -.0850, .0560), (.0335, -.0760, .0360)], .0026 * a, .0032)
        d = groove(d, q, [(.0170, -.0880, .1010), (.0310, -.0850, .0955), (.0440, -.0740, .1000)], .0014 * a, .0022)
        d = smin(d, ellipsoid(q, (.0360 * j, -.0400, .0260), (.0150, .0220, .0120)), .018)
        for i, zz in enumerate((.146, .156, .165)):
            wob = .0015 * np.sin(x * 90 + i)
            d = d + .0009 * a * bump(z, zz + wob, .0016) * smooth(.052, .035, x) * (y < 0)
        d = d + .0007 * a * np.sin((z - .11) * 1400 + 260 * x) * bump(x, .0560, .007) * bump(z, .113, .010) * (y < -.03)
    else:                                                                                             # the soft fold every face has
        d = groove(d, q, [(.0200, -.0930, .0760), (.0300, -.0860, .0570)], .0009, .0045)
    d = d + .0005 * noise(full, 60, 3)                                                                  # no face is a mirror of itself
    return smax(d, -.105 - z, .01)


def groove(d, q, pts, deep, wide):
    """A soft fold pressed into d along the line pts."""
    return d + deep * np.exp(-(np.maximum(chain(q, pts, [0.0] * len(pts)), 0) / wide) ** 2)


def ln2(a, b):
    return np.sqrt(a * a + b * b)


def blush(p, name):
    """0 .. 1: where blood shows (cheeks, nose, ears, chin, knuckles of the face), and in the eyes' hollows less."""
    o = opts(name)
    q = mirror(local(p))
    x, y, z = q.T
    fr = y < -.02
    b = .55 * bump(x, .040, .018) * bump(z, .076, .018) * fr + .55 * bump(x, 0, .014) * bump(z, .076, .012) * (y < -.085)
    b = b + .50 * smooth(.071 * o['wide'], .078 * o['wide'], x) * bump(z, .100, .040) + .2 * bump(x, 0, .02) * bump(z, .016, .012) * fr
    b = b + .35 * bump(ln2(x - EYE[0], (z - EYE[2]) * 1.3), .012, .006) * fr
    return np.clip(b, 0, 1).astype(F)


def brows(p, name):
    """The eyebrows: strips lying on the brow, thick inside, thin outside."""
    o = opts(name)
    q = mirror(local(p))
    man = name[0] == 'm'
    lift = .0005 if man else .0030
    pts = [(.0130, .1265 + lift * .4), (.0240, .1300 + lift), (.0370, .1305 + lift), (.0480, .1255 + lift)]
    x, z = q[:, 0], q[:, 2]
    c = np.interp(x, [a for a, _ in pts], [b for _, b in pts])
    hw = np.interp(x, [.0115, .0150, .0300, .0420, .0490], [.0010, .0032, .0030, .0019, .0004]) * (1.0 if man else .62) * (1 + .15 * o['age'])
    e = np.maximum(np.maximum(np.abs(z - c) - hw, .0120 - x), x - .0490)
    skin = head(p, name)
    hair = .0008 + .0006 * noise(p, (260, 200, 700), 4)
    return smax(np.maximum(skin - hair, -skin - .0015), np.where(q[:, 1] < -.03, e, .02), .0010)


def lashes(p, name):
    """A dark rim along the upper lid."""
    o = opts(name)
    q = mirror(local(p))
    e = q - EYE
    r = np.sqrt((e * e).sum(1))
    w = .0007 if name[0] == 'm' else .0011
    d = np.maximum(np.abs(opening(q, o)) - w, np.abs(r - (BALL + .0022 + (.0006 if name[0] == 'f' else 0))) - .0011)
    return np.maximum(np.maximum(d, -(e[:, 2]) + .0008), e[:, 1] + .002)


def eyeballs(o_name, rings, seg):
    """Both eyeballs' front caps: rings of (angle from the axis, slot). -> verts, tris, slots, normals"""
    V, T, S, N = [], [], [], []
    for sg in (1, -1):
        c = O + EYE * np.array([sg, 1, 1], F)
        axis = np.array([sg * .02, -1, -.03])
        axis /= np.linalg.norm(axis)
        side = np.cross(axis, (0, 0, 1))
        side /= np.linalg.norm(side)
        up = np.cross(side, axis)
        for (a0, a1, slot) in rings:
            base = len(V)
            for a in (a0, a1):
                for i in range(seg):
                    f = 2 * np.pi * i / seg
                    n = np.cos(a) * axis + np.sin(a) * (np.cos(f) * side + np.sin(f) * up)
                    bulge = .0004 if slot != 'white' else 0
                    V.append(c + n * (BALL + bulge)); N.append(n); S.append(slot)
            for i in range(seg):
                k = (i + 1) % seg
                a, b, d, e = base + i, base + k, base + seg + i, base + seg + k
                T += [(a, e, b), (a, d, e)] if a0 > 1e-6 else [(a, d, e)]
    V, T, N = np.array(V, F), np.array(T, np.int32), np.array(N, F)
    fn = np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]])
    flip = np.einsum('ij,ij->i', fn, N[T[:, 0]]) < 0
    T[flip] = T[flip][:, ::-1]
    return V, T, S, N
