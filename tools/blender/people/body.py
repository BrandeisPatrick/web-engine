"""body: the skeleton, the bare figure as fields (torso, arms, hands, legs, feet) and the skin weights every part uses.

The frame: metres, z up, the figure faces -y, its left is +x, feet on z = 0. One skeleton for everyone (1.78 m tall in
its rest pose, arms 35 degrees out); a shorter person is the same figure scaled. Bodies 'm' and 'f' share its joints.
"""
import numpy as np

from sdf import F, Table, bump, capsule, chain, ellipsoid, box, mirror, oval, smax, smin, smooth, sphere

A = np.radians(35)
ARM = np.array([np.sin(A), 0, -np.cos(A)], F)              # along the left arm
PALM = np.array([-np.cos(A), 0, -np.sin(A)], F)            # out of the left palm, toward the thigh
SHOULDER = np.array([0.172, 0.010, 1.432], F)
UPPER, FORE = 0.282, 0.252
ELBOW, WRIST = SHOULDER + UPPER * ARM, SHOULDER + (UPPER + FORE) * ARM
HIP, KNEE, ANKLE, BALL = (np.array(v, F) for v in ((0.092, 0.010, 0.925), (0.097, 0.000, 0.500), (0.100, 0.022, 0.085), (0.104, -0.120, 0.025)))
GRIP = WRIST + 0.088 * ARM + 0.022 * PALM                  # what the hand holds goes through here

# bone: (parent, head); L bones are mirrored to R
_SIDE = dict(clav=('chest', (0.025, 0.0, 1.450)), arm=('clav', SHOULDER), fore=('arm', ELBOW), hand=('fore', WRIST),
             fing=('hand', WRIST + 0.092 * ARM), tip=('fing', WRIST + 0.130 * ARM), thumb=('hand', WRIST + 0.030 * ARM + np.array([0, -0.030, 0], F)),
             thigh=('hips', HIP), shin=('thigh', KNEE), foot=('shin', ANKLE), toe=('foot', BALL), prop=('root', GRIP))
BONES = [('root', None, (0, 0, 0)), ('hips', 'root', (0, 0.012, 0.955)), ('spine', 'hips', (0, 0.012, 1.075)), ('chest', 'spine', (0, 0.012, 1.245)),
         ('neck', 'chest', (0, 0.022, 1.490)), ('head', 'neck', (0, 0.012, 1.580))]
for s, sg in (('L', 1), ('R', -1)):
    for k, (par, h) in _SIDE.items():
        BONES.append((k + s, par + s if par in _SIDE else par, (sg * float(h[0]), float(h[1]), float(h[2]))))
INDEX = {n: i for i, (n, _, _) in enumerate(BONES)}
REST = np.array([h for _, _, h in BONES], float)

# ------------------------------------------------------------------ the bare torso: z, half width, front, back, centre y, squareness
TORSO = dict(
    m=[(0.80, .150, .090, .090, .012, 2.2), (0.86, .168, .098, .112, .014, 2.3), (0.92, .172, .104, .118, .014, 2.4), (1.00, .160, .104, .100, .010, 2.5),
       (1.08, .147, .104, .090, .006, 2.5), (1.16, .149, .106, .092, .004, 2.5), (1.26, .163, .114, .104, .004, 2.5), (1.35, .172, .118, .112, .006, 2.5),
       (1.42, .160, .102, .104, .012, 2.4), (1.465, .118, .078, .082, .018, 2.2), (1.50, .070, .060, .062, .020, 2.0), (1.54, .058, .056, .056, .020, 2.0)],
    f=[(0.80, .150, .090, .096, .012, 2.2), (0.86, .174, .098, .122, .014, 2.3), (0.92, .177, .102, .124, .014, 2.3), (1.00, .158, .100, .098, .010, 2.4),
       (1.08, .130, .092, .078, .004, 2.4), (1.14, .126, .090, .078, .002, 2.4), (1.24, .140, .094, .092, .002, 2.4), (1.34, .150, .100, .100, .006, 2.4),
       (1.42, .142, .086, .094, .012, 2.3), (1.462, .104, .066, .074, .018, 2.2), (1.50, .058, .050, .054, .020, 2.0), (1.54, .049, .048, .050, .020, 2.0)])
LEG = dict(  # z, centre x, centre y, half width, half depth
    m=[(0.02, .100, .020, .034, .044), (0.07, .100, .020, .036, .046), (0.12, .100, .019, .035, .043), (0.20, .100, .016, .039, .045), (0.30, .099, .014, .051, .058),
       (0.37, .099, .011, .056, .064), (0.45, .098, .002, .054, .059), (0.50, .098, -.004, .057, .062), (0.60, .098, .000, .066, .071), (0.70, .096, .004, .076, .082),
       (0.80, .092, .009, .085, .092), (0.90, .088, .012, .088, .098)],
    f=[(0.02, .098, .020, .030, .040), (0.07, .098, .020, .032, .041), (0.12, .098, .019, .031, .038), (0.20, .098, .016, .036, .041), (0.30, .097, .014, .048, .054),
       (0.37, .097, .011, .053, .059), (0.45, .096, .002, .050, .054), (0.50, .095, -.004, .053, .057), (0.60, .095, .000, .066, .069), (0.70, .093, .004, .078, .082),
       (0.80, .090, .010, .088, .094), (0.90, .088, .013, .090, .100)])
LIMB = dict(  # along the arm: half width (across the palm's normal), half depth (y)
    m=[(-.03, .047, .052), (.04, .049, .055), (.12, .043, .050), (.20, .039, .044), (.282, .037, .041), (.34, .039, .043), (.42, .033, .035), (.50, .023, .029), (.56, .021, .029)],
    f=[(-.03, .039, .044), (.04, .040, .046), (.12, .036, .041), (.20, .034, .038), (.282, .031, .034), (.34, .033, .036), (.42, .028, .030), (.50, .020, .025), (.56, .018, .025)])
TORSO = {k: Table(v) for k, v in TORSO.items()}
LEG = {k: Table(v) for k, v in LEG.items()}
LIMB = {k: Table(v) for k, v in LIMB.items()}


def tube(p, table):
    """A trunk of (z, half width, front, back, centre y, squareness) rows."""
    a, fr, bk, yc, n = table(p[:, 2])
    v = p[:, 1] - yc
    b = np.where(v < 0, fr, bk)
    au, av = np.abs(p[:, 0]) / a, np.abs(v) / b
    k = (au ** n + av ** n) ** (1 / n)
    r = np.sqrt(p[:, 0] ** 2 + v * v)
    return np.where(k > 0.15, r * (1 - 1 / np.maximum(k, 0.15)), (k - 1) * np.minimum(a, b)).astype(F)


def arm_frame(q):
    """Mirrored points -> (t along the arm from the shoulder, u out of the back of the hand, y)."""
    d = q - SHOULDER
    return d @ ARM, -(d @ PALM), d[:, 1]


def leg(q, table, grow=0.0):
    cx, cy, a, b = table(q[:, 2])
    return oval(q[:, 0] - cx, q[:, 1] - cy, a + grow, b + grow, 2.1)


def torso(p, b):
    q = mirror(p)
    d = tube(p, TORSO[b])
    if b == 'm':                                             # chest, shoulder blades
        d = smin(d, ellipsoid(q, (.075, -.070, 1.345), (.075, .046, .052)), .05)
    else:
        d = smin(d, ellipsoid(q, (.070, -.082, 1.305), (.056, .052, .056)), .035)
    d = smin(d, ellipsoid(q, (.080, .078, 1.345), (.070, .040, .085)), .05)
    d = smin(d, ellipsoid(q, (.075, .085, .905), (.078, .058, .075)), .05)         # seat
    k = 1.0 if b == 'm' else .85
    d = smin(d, capsule(q, (.03, .022, 1.500), (.150 * k + .01, .016, 1.445), .034, .040 * k), .06)  # the slope of the shoulders
    return smax(d, .80 - p[:, 2], .01)


def arm(q, b, grow=0.0):
    t, u, v = arm_frame(q)
    ru, rv = LIMB[b](t)
    d = oval(u, v, ru + grow, rv + grow)
    d = np.maximum(d, t - (UPPER + FORE + .012))
    d = smax(d, -.03 - t, .04)
    return smin(d, sphere(q, SHOULDER + np.array([-.004 if b == 'm' else -.012, 0, -.004], F), (.057 if b == 'm' else .047) + grow), .03)


FINGERS = [(-.0305, .070, .0088), (-.0105, .079, .0092), (.0095, .073, .0089), (.0285, .057, .0078)]   # y at the knuckle, length, radius


def hand(q, b='m'):
    """The left hand, slightly closed: palm, four fingers of three joints, the thumb. q: mirrored points."""
    d = q - WRIST
    t, n, y = d @ ARM, d @ PALM, d[:, 1]
    s = 1.0 if b == 'm' else .92
    o = np.stack([t, y, n], 1).astype(F) / s                      # along, across (thumb at -y), out of the palm
    palm = box(o, (.048, .000, .000), (.052, .039, .0135), .013)
    palm = smin(palm, ellipsoid(o, (.036, -.024, .010), (.036, .017, .014)), .016)     # the ball of the thumb
    palm = smin(palm, ellipsoid(o, (.045, .026, .007), (.040, .013, .012)), .014)
    palm = smin(palm, capsule(o, (-.03, 0, 0), (.02, 0, 0), .0215, .024), .025)
    fing = None
    for i, (fy, L, r) in enumerate(FINGERS):
        k = (.093 - .006 * abs(i - 1) - (.004 if i == 3 else 0), fy, -.002)
        sp = (fy * .12)
        a = (k[0] + L * .46, fy + sp * .5, .004)
        c = (k[0] + L * .76, fy + sp * .8, .013)
        e = (k[0] + L * .97, fy + sp, .024)
        g = chain(o, [k, a, c, e], [r * 1.04, r * .98, r * .9, r * .78], .004)
        g = np.minimum(g, sphere(o, (a[0], a[1], a[2] - .0012), r * 1.03))
        fing = g if fing is None else smin(fing, g, .0025)
    d = smin(palm, fing, .009)
    th = chain(o, [(.018, -.026, .008), (.052, -.050, .014), (.080, -.058, .018), (.101, -.058, .021)], [.0135, .0112, .0102, .0078], .005)
    return smin(d, th, .010) * s


def nails(q, s):
    """1 on the finger nails (a paler patch), 0 elsewhere."""
    d = (q - WRIST)
    o = np.stack([d @ ARM, d[:, 1], d @ PALM], 1) / s
    out = np.zeros(len(q), F)
    for i, (fy, L, r) in enumerate(FINGERS):
        k = .093 - .006 * abs(i - 1) - (.004 if i == 3 else 0)
        out = np.maximum(out, bump(o[:, 0], k + L * .97, .006) * bump(o[:, 1], fy * 1.12, .005) * (o[:, 2] < .022))
    return np.maximum(out, bump(o[:, 0], .100, .007) * bump(o[:, 1], -.064, .005))


FOOT = Table([(-.215, .010, .014), (-.205, .026, .024), (-.185, .037, .032), (-.150, .044, .042), (-.110, .044, .053), (-.060, .039, .070), (-.020, .035, .088),
              (.030, .033, .096), (.058, .029, .088), (.074, .018, .060), (.080, .008, .040)])


def foot(q, grow=0.0, tall=0.0):
    """The bare foot (y -0.21 .. 0.08): a dome over the ground, straighter inside than outside."""
    w, h = FOOT(q[:, 1])
    cx = .101 - .010 * smooth(-.05, -.20, q[:, 1])
    d = oval(q[:, 0] - cx, np.maximum(q[:, 2], 0), w + grow, h + grow + tall, 2.4)
    return smax(np.maximum(d, -q[:, 2]), np.maximum(-.214 - grow - q[:, 1], q[:, 1] - .080 - grow), .02)


def yoke(q, b, ease=0.0):
    """The slope from the neck to the shoulder, for a garment `ease` off the body."""
    k = 1.0 if b == 'm' else .85
    d = capsule(q, (.03, .022, 1.500), (.150 * k + .012, .014, 1.446), .034 + ease, .039 * (.5 + .5 * k) + ease)
    return d if b == 'm' else smin(d, ellipsoid(q, (.062, -.080, 1.305), (.064 + ease, .056 + ease, .066 + ease)), .07)


def nude(p, b):
    q = mirror(p)
    d = smin(torso(p, b), arm(q, b), .035)
    d = smin(d, smax(leg(q, LEG[b]), q[:, 2] - .93, .03), .03)
    return np.minimum(d, np.minimum(hand(q, b), foot(q)))


# ------------------------------------------------------------------ weights
def weights(p, b, kind='body'):
    """(n, bones) weights. kind: 'body'; 'loose' the skirts and coat tails below the hip (hips and both thighs share them);
    'head' the head and neck; or the name of a bone: all of it on that bone."""
    n = len(p)
    W = np.zeros((n, len(BONES)), F)
    if kind in INDEX:
        W[:, INDEX[kind]] = 1
        return W
    z, x, q = p[:, 2], p[:, 0], mirror(p)
    if kind == 'head':
        h = smooth(1.530, 1.585, z - .25 * np.maximum(0, -p[:, 1]))
        c = smooth(1.500, 1.455, z)
        W[:, INDEX['head']] = h
        W[:, INDEX['chest']] = c
        W[:, INDEX['neck']] = np.maximum(0, 1 - h - c)
        return W
    # the trunk: hips, spine, chest, neck
    s1, s2, s3 = smooth(.99, 1.13, z), smooth(1.15, 1.30, z), smooth(1.475, 1.53, z)
    trunk = {'hips': 1 - s1, 'spine': s1 * (1 - s2), 'chest': s2 * (1 - s3), 'neck': s3}
    # the arms: nearer the arm than the ribs, and past the shoulder along it
    t, u, v = arm_frame(q)
    dt, da = tube(p, TORSO[b]), arm(q, b)
    a = smooth(-.035, .045, dt - da) * smooth(-.055, .055, t)
    a = np.maximum(a, smooth(.05, .10, t) * smooth(.0, .03, dt)) * (np.sqrt(u * u + v * v) < .135)
    cl = (1 - a) * .6 * smooth(.05, .14, q[:, 0]) * smooth(1.34, 1.42, z)
    fo = smooth(-.035, .035, t - UPPER)
    ha = smooth(-.020, .020, t - UPPER - FORE)
    o = q - WRIST
    al, th = o @ ARM, -o[:, 1]
    tb = smooth(.036, .052, th + .35 * np.maximum(0, .02 - o @ PALM) - .012 * smooth(.05, .02, al)) * smooth(.010, .040, al) * (al < .125)
    fg, tp = smooth(.080, .104, al) * (1 - tb), smooth(.120, .142, al)
    legs = smooth(1.00, .86, z - .10 * smooth(.02, .10, q[:, 0])) if kind == 'body' else .85 * smooth(1.00, .70, z)
    if kind == 'body':
        legs = np.maximum(legs, smooth(.90, .84, z))
    sh = smooth(.055, -.055, z - KNEE[2]) if kind == 'body' else .35 * smooth(.62, .40, z)
    ft = smooth(.030, -.030, z - ANKLE[2] - .1 * np.minimum(0, p[:, 1])) if kind == 'body' else np.zeros(n, F)
    to = smooth(-.100, -.140, p[:, 1])
    blend = .012 if kind == 'body' else .09
    left = smooth(-blend, blend, x)
    for k, w in trunk.items():
        W[:, INDEX[k]] = w * (1 - a - cl)
    W[:, INDEX['hips']] *= 1 - legs
    for sd, m in (('L', left), ('R', 1 - left)):
        up = (x > 0) if sd == 'L' else (x <= 0)
        W[:, INDEX['clav' + sd]] = cl * up
        W[:, INDEX['arm' + sd]] = a * (1 - fo) * up
        W[:, INDEX['fore' + sd]] = a * fo * (1 - ha) * up
        h = a * fo * ha * up
        W[:, INDEX['hand' + sd]] = h * (1 - tb) * (1 - fg)
        W[:, INDEX['thumb' + sd]] = h * tb
        W[:, INDEX['fing' + sd]] = h * fg * (1 - tp)
        W[:, INDEX['tip' + sd]] = h * fg * tp
        g = legs * m * (1 - a - cl)
        W[:, INDEX['thigh' + sd]] = g * (1 - sh)
        W[:, INDEX['shin' + sd]] = g * sh * (1 - ft)
        W[:, INDEX['foot' + sd]] = g * sh * ft * (1 - to)
        W[:, INDEX['toe' + sd]] = g * sh * ft * to
    return W / np.maximum(W.sum(1, keepdims=True), 1e-6)


def build(p):
    """How much a fuller build pushes a point of the bare or dressed trunk and limbs out along its normal (0 .. 1)."""
    z, q = p[:, 2], mirror(p)
    t, _, _ = arm_frame(q)
    belly = bump(z, 1.08, .17) * (1 - .45 * smooth(-.02, .08, p[:, 1]))
    seat = .55 * bump(z, .90, .13)
    legs = .40 * smooth(.45, .80, z) * smooth(1.0, .85, z)
    chest = .45 * bump(z, 1.32, .10)
    out = np.maximum.reduce([belly, seat, legs, chest])
    arm_ = .32 * smooth(.50, .20, t) * smooth(-.02, .08, t)
    far = smooth(.17, .23, q[:, 0]) * (z > .95)
    return (out * (1 - far) + arm_ * far).astype(F)
