"""carried: what people hold or push (phone, cup, umbrella, stroller) and the dog. Hand-held things sit in the bind pose
at the grips (bones propL, propR: upright in every clip); the stroller stands before the figure on the root bone; the dog
borrows bones of the one skeleton (DOG below) and has clips of its own (motion.py)."""
import numpy as np

import body as B
from clothes import P, ln2
from sdf import F, box, bump, capsule, chain, ellipsoid, mirror, noise, ridge, smax, smin, smooth, sphere

GR = B.GRIP * np.array([-1, 1, 1], F)
GL = B.GRIP


def around(g, a, b):
    return dict(lo=np.array(g) + np.array(a), hi=np.array(g) + np.array(b))


def phone(b):
    """Held upright before the figure: the screen faces it (toward +y)."""
    c = GR + np.array([0, -.004, .045], F)
    tilt = lambda p: np.stack([p[:, 0] - c[0], (p[:, 1] - c[1]) * .82 + (p[:, 2] - c[2]) * .57, (p[:, 2] - c[2]) * .82 - (p[:, 1] - c[1]) * .57], 1).astype(F)
    body_ = lambda p: box(tilt(p), (0, 0, 0), (.0365, .0045, .076), .004)
    scr = lambda p: box(tilt(p), (0, .0046, 0), (.0335, .0006, .072), .0004)
    bx = around(c, (-.05, -.07, -.08), (.05, .07, .08))
    return [P('dark', body_, (84, 28, 0, 0), h=.004, kind='propR', **bx), P('screen', scr, (12, 12, 0, 0), h=.0025, kind='propR', **bx)]


def cup(b):
    c = GR
    r = lambda z: .036 + .10 * (z - c[2])
    cone = lambda p: np.maximum(ln2(p[:, 0] - c[0], p[:, 1] - c[1]) - r(p[:, 2]), np.abs(p[:, 2] - c[2] - .012) - .062)
    lid = lambda p: np.minimum(np.maximum(ln2(p[:, 0] - c[0], p[:, 1] - c[1]) - .0440, np.abs(p[:, 2] - c[2] - .077) - .004), np.maximum(ln2(p[:, 0] - c[0], p[:, 1] - c[1]) - .0390, np.abs(p[:, 2] - c[2] - .084) - .005))
    bx = around(c, (-.06, -.06, -.07), (.06, .06, .11))
    return [P('sock', cone, (150, 36, 0, 0), h=.0045, kind='propR', **bx), P('dark', lid, (150, 24, 0, 0), h=.004, kind='propR', **bx)]


def umbrella(b):
    """Open, over the head: eight panels scalloped at the rim, ribs under them, shaft and crook."""
    c = GR
    top, R = c[2] + .86, .56
    ax = c + np.array([.0, .02, 0], F)

    def canopy(level):                                    # both faces of the cloth: panels sagging between eight ribs
        rings, seg = ((7, 32), (4, 16), (2, 8), (1, 8))[level]
        V, T, N = [], [], []
        for side in (1, -1):
            base = len(V)
            for i in range(rings + 1):
                for k in range(seg):
                    a = 2 * np.pi * k / seg
                    s = abs(np.sin(a * 4)) if seg > 8 else 0
                    r = R * i / rings * (1 - .055 * s * (i / rings) ** 3)
                    z = top - .60 * r * r - .44 * r ** 4 - .016 * s * (r / R) ** 2 - (.0025 if side < 0 else 0)
                    V.append((ax[0] + r * np.cos(a), ax[1] + r * np.sin(a), z))
                    sl = 1.20 * r + 1.76 * r ** 3
                    n = np.array([sl * np.cos(a) + .25 * np.cos(a * 8) * np.sin(a) * (r / R), sl * np.sin(a) - .25 * np.cos(a * 8) * np.cos(a) * (r / R), 1.0])
                    N.append(side * n / np.linalg.norm(n))
            for i in range(rings):
                for k in range(seg):
                    a, b_, c_, d = (base + i * seg + k, base + i * seg + (k + 1) % seg, base + (i + 1) * seg + k, base + (i + 1) * seg + (k + 1) % seg)
                    for t in ((a, c_, d), (a, d, b_)):
                        if i == 0 and t == (a, d, b_):
                            continue
                        T.append(t if side > 0 else t[::-1])
        return V, np.array(T, np.int32), N
    pole = lambda p: np.minimum(capsule(p, ax + np.array([0, 0, -.10], F), (ax[0], ax[1], top + .05), .0062), chain(p, [ax + np.array([0, 0, -.10], F), ax + np.array([0, -.004, -.15], F), ax + np.array([0, -.028, -.165], F), ax + np.array([0, -.050, -.145], F)], [.0105] * 4))

    return [dict(slot='accent', raw=canopy, kind='propR'), P('metal', pole, (240, 60, 10, 0), h=.005, kind='propR', lo=ax + np.array([-.04, -.08, -.2]), hi=np.array([ax[0] + .04, ax[1] + .04, top + .07]))]


def stroller(b):
    """A pushchair with its hood up and a blanket, the handle at the hands."""
    y0 = -.74
    f = dict(lo=(-.34, y0 - .52, -.01), hi=(.34, y0 + .46, 1.12), h=.0095, kind='root')

    def seat(p):
        q = p.copy(); q[:, 1] -= y0
        d = chain(np.stack([np.zeros(len(p), F), q[:, 1], q[:, 2]], 1), [(0, .14, .86), (0, .06, .52), (0, -.24, .46)], [.030, .045, .040], .05)
        d = smax(d, np.abs(q[:, 0]) - .175, .02)
        side = np.maximum(box(q, (0, -.03, .56), (.195, .20, .10), .04), -box(q, (0, -.03, .62), (.170, .18, .14), .04))
        return smin(d, side, .02)

    def hood(p):
        q = p - np.array([0, y0 + .02, .72], F)
        r = ellipsoid(q, (0, 0, 0), (.215, .27, .30))
        d = np.abs(r + .006) - .006 - .003 * bump(np.abs(np.sin(np.arctan2(q[:, 2], -q[:, 1]) * 3)), 0, .10)
        return np.maximum(np.maximum(d, -q[:, 2] + .02), -q[:, 1] * .8 - q[:, 2] * .35 - .06)
    blanket = lambda p: smax(ellipsoid(p, (0, y0 - .12, .60), (.165, .20, .085)) - .010 * ridge(noise(p, 14, 3)), .52 - p[:, 2], .02)

    def frame(p):
        q = mirror(p) - np.array([0, y0, 0], F)
        d = chain(q, [(0, .44, 1.04), (.22, .44, 1.04), (.235, .36, .98), (.235, -.02, .46), (.235, -.36, .13)], [.013, .013, .011, .011, .011])
        d = np.minimum(d, capsule(q, (.235, .20, .42), (.235, .30, .13), .010))
        d = np.minimum(d, capsule(q, (.235, .30, .13), (.235, -.18, .30), .009))
        d = np.minimum(d, capsule(q, (0, .30, .13), (.235, .30, .13), .009))
        basket = np.maximum(box(q, (0, .04, .25), (.19, .20, .07), .02), -box(q, (0, .04, .28), (.182, .192, .08), .02))
        return np.minimum(d, basket)

    def wheels(p):
        q = mirror(p) - np.array([0, y0, 0], F)
        d = None
        for y, r, x in ((.30, .130, .255), (-.36, .095, .250)):
            rr = ln2(q[:, 1] - y, q[:, 2] - r)
            t = np.minimum(ln2(rr - r + .016, q[:, 0] - x) - .016, np.maximum(rr - .024, np.abs(q[:, 0] - x) - .018))
            a = np.arctan2(q[:, 2] - r, q[:, 1] - y)
            t = np.minimum(t, np.maximum(np.maximum(np.abs(np.sin(a * 2.5)) * rr - .008, np.abs(q[:, 0] - x) - .006), rr - r + .02))
            d = t if d is None else np.minimum(d, t)
        return d
    return [P('accent', seat, (900, 200, 40, 10), **f), P('accent', hood, (900, 200, 40, 12), **f), P('sock', blanket, (300, 70, 14, 0), **f),
            P('metal', frame, (1300, 300, 50, 8), **dict(f, h=.0075)), P('dark', wheels, (1300, 320, 48, 12), **dict(f, h=.0075))]


# ------------------------------------------------------------------ the dog (a medium, short-haired mixed breed)
# its joints, and the bone of the one skeleton each uses: trunk hips/spine/chest, neck, head, tail = toeL... (motion.py)
DOG = dict(hips=(0, .27, .50), chest=(0, -.12, .52), neck=(0, -.27, .58), head=(0, -.40, .72), prop=(0, .33, .54),
           thigh=(.070, .25, .47), shin=(.075, .19, .29), foot=(.075, .27, .13), arm=(.075, -.17, .45), fore=(.075, -.13, .27), hand=(.075, -.15, .06))


def _dog(p):
    q = mirror(p)
    d = chain(q, [(0, .25, .50), (0, .10, .505), (0, -.08, .485), (0, -.19, .50)], [.088, .083, .112, .098], .08)
    d = smax(d, -ellipsoid(q, (0, .10, .355), (.10, .13, .055)), .05)
    d = smin(d, chain(q, [(0, -.21, .54), (0, -.31, .64), (0, -.37, .72)], [.078, .062, .058], .04), .05)
    d = smin(d, ellipsoid(q, (0, -.405, .745), (.060, .075, .058)), .03)
    d = smin(d, chain(q, [(0, -.45, .730), (0, -.545, .712)], [.036, .025], .02), .025)
    d = smin(d, chain(q, [(.070, .24, .47), (.078, .185, .30), (.075, .265, .14), (.075, .235, .045)], [.070, .040, .021, .021], .03), .04)
    d = smin(d, chain(q, [(.062, -.18, .46), (.075, -.130, .28), (.075, -.150, .06)], [.052, .030, .021], .03), .04)
    d = smin(d, np.minimum(ellipsoid(q, (.075, .215, .022), (.026, .042, .024)), ellipsoid(q, (.075, -.175, .022), (.027, .042, .024))), .015)
    d = smin(d, chain(p, [(0, .325, .54), (0, .42, .58), (.01, .49, .68)], [.024, .017, .008], .02), .02)
    ear = np.maximum(ellipsoid(q, (.054, -.385, .765), (.012, .036, .052)), -.02 - q[:, 2])
    d = smin(d, ear, .010)
    return d - .0014 * noise(p, (160, 60, 160), 5)


def dog(b):
    box_ = dict(lo=(-.16, -.60, -.005), hi=(.16, .54, .86), h=.0060, k='dog')
    eye = lambda p: sphere(mirror(p), (.034, -.458, .762), .0085)
    nose = lambda p: ellipsoid(p, (0, -.567, .720), (.013, .010, .010))
    collar = lambda p: np.maximum(np.maximum(_dog(p) - .006, -(_dog(p) + .003)), np.abs((p[:, 1] + .315) * .70 - (p[:, 2] - .640) * .71) - .010)
    return [P('hair', _dog, (4200, 800, 130, 30), **box_), P('dark', lambda p: np.minimum(eye(p), nose(p)), (150, 24, 0, 0), **dict(box_, h=.0035)), P('accent', collar, (260, 50, 0, 0), **dict(box_, h=.005))]


def dog_weights(p):
    q, n = mirror(p), len(p)
    W = np.zeros((n, len(B.BONES)), F)
    ix = B.INDEX
    x, y, z = p.T
    ch = smooth(.12, -.06, y)
    hd = smooth(-.315, -.375, y - .25 * (z - .70)) * smooth(.60, .66, z)
    nk = smooth(-.20, -.28, y) * smooth(.52, .60, z) * (1 - hd)
    tail = smooth(.325, .365, y) * smooth(.44, .52, z)
    core = 1 - hd - nk - tail
    core = np.maximum(core, 0)
    hind = smooth(.03, .10, y) * smooth(.52, .40, z) * smooth(.020, .055, q[:, 0])
    front = smooth(-.02, -.10, y) * smooth(.50, .40, z) * smooth(.020, .050, q[:, 0]) * (y > -.26)
    hind = np.maximum(hind, (z < .36) * (y > .05)); front = np.maximum(front, (z < .34) * (y < -.0) * (z < .5))
    W[:, ix['hips']] = core * (1 - ch) * (1 - hind)
    W[:, ix['chest']] = core * ch * (1 - front)
    W[:, ix['neck']], W[:, ix['head']], W[:, ix['propL']] = nk, hd, tail
    for s, up in (('L', x > 0), ('R', x <= 0)):
        k = smooth(.325, .265, z)
        f = smooth(.155, .105, z)
        W[:, ix['thigh' + s]] = core * (1 - ch) * hind * (1 - k) * up
        W[:, ix['shin' + s]] = core * (1 - ch) * hind * k * (1 - f) * up
        W[:, ix['foot' + s]] = core * (1 - ch) * hind * k * f * up
        k = smooth(.31, .23, z)
        f = smooth(.09, .04, z)
        W[:, ix['arm' + s]] = core * ch * front * (1 - k) * up
        W[:, ix['fore' + s]] = core * ch * front * k * (1 - f) * up
        W[:, ix['hand' + s]] = core * ch * front * k * f * up
    return W / np.maximum(W.sum(1, keepdims=True), 1e-6)
