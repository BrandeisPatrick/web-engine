"""motion: the clips, written as poses of the one skeleton (body.BONES).

A pose is, per bone, the matrix its skin follows: a turn R (from the rest pose) and the place of its joint. The rest frames
are all the world's (z up, the figure faces -y), so a bone's own turn is relative to its parent in plain axes:
  turn about x: + leans forward (a hanging limb swings back);  about y: + lowers the left arm;  about z: + turns left
Legs are placed by where the feet stand (two-bone reach), so a standing foot does not slide: a walk's clip carries the
speed it was made for (SPEED), and the game plays it at speed / SPEED.
"""
import numpy as np

import body as B
from body import BONES, INDEX, REST
from carried import DOG

FPS = 30
N = len(BONES)
PARENT = [INDEX[p] if p else -1 for _, p, _ in BONES]
EX, EY, EZ = np.eye(3)


def rx(d):
    return axis(EX, d)


def ry(d):
    return axis(EY, d)


def rz(d):
    return axis(EZ, d)


def axis(a, deg):
    a = np.asarray(a, float) / np.linalg.norm(a)
    t = np.radians(deg)
    K = np.array([[0, -a[2], a[1]], [a[2], 0, -a[0]], [-a[1], a[0], 0]])
    return np.eye(3) + np.sin(t) * K + (1 - np.cos(t)) * K @ K


def sgn(s):
    return 1 if s == 'L' else -1


def armdir(s):
    return B.ARM.astype(float) * (sgn(s), 1, 1)


def palm(s):
    return B.PALM.astype(float) * (sgn(s), 1, 1)


def flex(s, deg):
    """The elbow: the forearm brought forward (-y)."""
    return axis(np.cross(armdir(s), -EY), deg)


def curl(s, deg):
    """Fingers toward the palm."""
    return axis(np.cross(armdir(s), palm(s)), deg)


def twist(s, deg):
    """The forearm turned about itself: + the palm toward the front."""
    return axis(armdir(s), deg * -sgn(s))


def hang(s, out=7, fwd=0):
    """The upper arm lowered to `out` degrees from the side, swung `fwd` degrees forward."""
    return rx(-fwd) @ ry(sgn(s) * (35 - out))


class Pose:
    def __init__(self):
        self.L = {}                                       # bone -> its own turn
        self.hips = np.zeros(3)                           # the hips' move from rest
        self.feet = {}                                    # side -> (ankle place, foot turn, toe turn, knee's direction)

    def set(self, **k):
        self.L.update(k)
        return self

    def solve(self):
        R, P = np.zeros((N, 3, 3)), np.zeros((N, 3))
        for i, (nm, par, _) in enumerate(BONES):
            if par is None:
                R[i], P[i] = np.eye(3), REST[i]
                continue
            j = PARENT[i]
            if nm[:-1] == 'prop':
                continue
            P[i] = P[j] + R[j] @ (REST[i] - REST[j]) + (self.hips if nm == 'hips' else 0)
            R[i] = R[j] @ self.L.get(nm, np.eye(3))
            s = nm[-1]
            if nm[:-1] == 'thigh' and s in self.feet:
                self._leg(s, R, P)
            elif nm[:-1] in ('shin', 'foot', 'toe') and s in self.feet:
                R[i] = self._leg_r[s][nm[:-1]]
        for s in 'LR':                                    # what is held stays upright at the grip
            h, k = INDEX['hand' + s], INDEX['prop' + s]
            P[k] = P[h] + R[h] @ (REST[k] - REST[h])
            R[k] = self.L.get('prop' + s, np.eye(3))
        return R, P

    def _leg(self, s, R, P):
        a, foot, toe, pole = self.feet[s]
        th, sh, ft = INDEX['thigh' + s], INDEX['shin' + s], INDEX['foot' + s]
        h = P[th]
        v1, v2 = REST[sh] - REST[th], REST[ft] - REST[sh]
        l1, l2 = np.linalg.norm(v1), np.linalg.norm(v2)
        d = a - h
        L = np.linalg.norm(d)
        if L > (l1 + l2) * .9985:
            d = d * (l1 + l2) * .9985 / L
            L = np.linalg.norm(d)
        u = d / L
        c = (l1 * l1 + L * L - l2 * l2) / (2 * l1 * L)
        f = np.asarray(pole, float)
        f = f - u * (f @ u)
        f /= np.linalg.norm(f)
        k = h + u * c * l1 + f * np.sqrt(max(0, 1 - c * c)) * l1
        self._leg_r = getattr(self, '_leg_r', {})
        side = np.cross(u, f)
        rs = lambda v: np.stack([v / np.linalg.norm(v), np.cross(EX, v / np.linalg.norm(v)), EX], 1)

        def basis(v):
            v = v / np.linalg.norm(v)
            x = -side - v * (-side @ v)
            x /= np.linalg.norm(x)
            return np.stack([v, np.cross(x, v), x], 1)

        def rest(v):
            v = v / np.linalg.norm(v)
            x = EX - v * (EX @ v)
            x /= np.linalg.norm(x)
            return np.stack([v, np.cross(x, v), x], 1)
        R[th] = basis(k - h) @ rest(v1).T
        self._leg_r[s] = dict(shin=basis(h + d - k) @ rest(v2).T, foot=foot, toe=foot @ toe)


def skin(R, P, rest=REST):
    """Per bone (R, t): v' = R v + t."""
    return R, P - np.einsum('ijk,ik->ij', R, rest)


# ------------------------------------------------------------------ people
def relax_hands(p, c=22):
    for s in 'LR':
        p.L.setdefault('fing' + s, curl(s, c))
        p.L.setdefault('tip' + s, curl(s, c * 1.1))
        p.L.setdefault('thumb' + s, curl(s, 6))
    return p


def grip(p, s, c=62):
    p.L['fing' + s], p.L['tip' + s] = curl(s, c), curl(s, c * 1.05)
    p.L['thumb' + s] = curl(s, 30)


def wave(t, k=1, ph=0.0):
    return np.cos(2 * np.pi * (k * t + ph))


def foot_flat(s, x, y, out=8, z=0.0, pitch=0.0):
    a = B.ANKLE.astype(float) * (sgn(s), 1, 1)
    return np.array([sgn(s) * x, y + .022, a[2] + z]), rz(sgn(s) * out) @ rx(pitch), np.eye(3), rz(sgn(s) * out) @ -EY


def stand(p, sway=0.0, x=.105, out=9, yl=-.02, yr=.02, drop=.012):
    p.feet = dict(L=foot_flat('L', x, yl, out), R=foot_flat('R', x, yr, out))
    p.hips = np.array([sway, .0, -drop])


def walk(t, v, T, *, arm=22, lean=3, stance=.62, width=.075, bob=.015, sway=.018, list_=3.0, yaw=5, flexk=1.0, out=6, elbow=16, head=0, lift=.030, drop=.020, strike=17, push=48):
    """A walk at v m/s with a cycle of T seconds. Left heel strikes at t = 0."""
    p = Pose()
    S = v * T
    y0 = -.5 * stance * S - .015

    def foot(s, f):
        tl = rz(sgn(s) * out)
        ank = B.ANKLE.astype(float)
        ank[0] = 0
        ball = B.BALL.astype(float) - B.ANKLE
        ball[0] = 0
        heel = np.array([0, .045, -B.ANKLE[2]], float)

        def stance_at(g):
            y = y0 + S * g
            base = np.array([sgn(s) * width, y + .022, ank[2]])
            hp = strike * (1 - np.clip(g / .09, 0, 1)) ** 1.3
            tp = push * np.clip((g - .58 * stance) / (.42 * stance), 0, 1) ** 1.7
            if hp > 0:
                R = rx(-hp)
                return base + tl @ (heel - R @ heel), tl @ R, np.eye(3)
            R = rx(tp)
            return base + tl @ (ball - R @ ball), tl @ R, rx(-tp * .92)
        if f < stance:
            a, R, toe = stance_at(f)
        else:
            e = 1e-3
            a0, _, _ = stance_at(stance - e)
            a1, _, _ = stance_at(1e-9)
            u = (f - stance) / (1 - stance)
            w = u * u * (3 - 2 * u)
            m = (1 - stance) * S                              # leaves and lands at the ground's speed: no snap
            hy = a0[1] * (1 + 2 * u) * (1 - u) ** 2 + m * .8 * u * (1 - u) ** 2 + a1[1] * u * u * (3 - 2 * u) + m * .45 * u * u * (u - 1)
            z = a0[2] * (1 - w) + a1[2] * w + lift * np.sin(np.pi * u) * (1 - .35 * u)
            pt = push * (1 - np.clip(u / .62, 0, 1)) ** 1.6 - strike * np.clip((u - .35) / .5, 0, 1)
            a, R, toe = np.array([a0[0] * (1 - w) + a1[0] * w, hy, z]), tl @ rx(pt), rx(-.92 * push * max(0, 1 - u * 5))
        return a, R, toe, tl @ -EY
    p.feet = dict(L=foot('L', t % 1), R=foot('R', (t + .5) % 1))
    c, s_ = wave(t), np.sin(2 * np.pi * (t - .06))
    p.hips = np.array([sway * s_, -.005, -drop - bob * wave(t, 2, .04)])
    p.set(hips=rz(-yaw * c) @ ry(-list_ * s_) @ rx(lean * .3), spine=rx(lean * .5) @ rz(yaw * .9 * c) @ ry(list_ * .6 * s_), chest=rx(lean * .5) @ rz(yaw * 1.1 * c) @ ry(list_ * .4 * s_),
          neck=rz(-yaw * .6 * c) @ rx(-lean * .5 + head * .5), head=rz(-yaw * .5 * c) @ rx(-lean * .4 + head * .5 + .8 * wave(t, 2, .1)))
    for sd in 'LR':
        w = sgn(sd) * c
        p.L['arm' + sd] = hang(sd, 8, -arm * w * .9 + 2)
        p.L['fore' + sd] = flex(sd, elbow + arm * .55 * max(0, .4 - w))
        p.L['hand' + sd] = curl(sd, 4)
    return relax_hands(p)


def carry_phone(p, s='R', look=True):
    g = sgn(s)
    p.L['arm' + s] = hang(s, 9, 26)
    p.L['fore' + s] = rz(g * 24) @ flex(s, 104) @ twist(s, 58)
    p.L['hand' + s] = curl(s, 8)
    grip(p, s, 38)
    p.L['prop' + s] = rz(g * 14)
    if look:
        p.L['neck'] = p.L.get('neck', np.eye(3)) @ rx(16)
        p.L['head'] = p.L.get('head', np.eye(3)) @ rx(17)


def carry_umbrella(p, s='R'):
    p.L['arm' + s] = hang(s, 12, 24)
    p.L['fore' + s] = rz(sgn(s) * 10) @ flex(s, 98)
    p.L['hand' + s] = np.eye(3)
    grip(p, s, 70)


def idle(t, sway=.022, turn=6, breath=1.0):
    p = Pose()
    c = wave(t)
    stand(p, sway * c, yl=-.03, yr=.02)
    br = wave(t, 3)
    p.set(hips=ry(-2.4 * c) @ rz(2 * c), spine=ry(1.6 * c) @ rx(1 + .4 * br * breath), chest=ry(1.6 * c) @ rx(1 - .6 * br * breath), neck=rx(1) @ rz(turn * .4 * wave(t, 1, .2)),
          head=rz(turn * wave(t, 1, .2)) @ rx(1.5 * wave(t, 2, .1)))
    for s in 'LR':
        p.L['arm' + s] = hang(s, 8 + br * .4, 1 + 1.5 * c * sgn(s))
        p.L['fore' + s] = flex(s, 14 + 2 * c * sgn(s))
    return relax_hands(p, 26)


def wait(t):
    """At a kerb: looks up the street and back, one hand in the other before the body."""
    p = idle(t, .016, 0)
    look = 46 * np.tanh(2.6 * np.sin(2 * np.pi * t)) * (.6 + .4 * np.sin(2 * np.pi * t) ** 2)
    p.L['neck'] = rz(look * .35)
    p.L['head'] = rz(look * .60) @ rx(1)
    p.L['chest'] = p.L['chest'] @ rz(look * .10)
    for s in 'LR':
        p.L['arm' + s] = hang(s, 9, 14)
        p.L['fore' + s] = rz(-sgn(s) * 30) @ flex(s, 40)
        p.L['fing' + s] = curl(s, 30)
    return p


def arms_folded(t):
    p = idle(t, .018, 14)
    for s, (f, tw, z) in dict(L=(97, 26, 50), R=(88, 26, 58)).items():
        p.L['arm' + s] = rz(-sgn(s) * 6) @ hang(s, 13, 26 if s == 'L' else 20)
        p.L['fore' + s] = rz(-sgn(s) * z) @ flex(s, f) @ twist(s, tw)
        p.L['fing' + s] = curl(s, 18)
        p.L['tip' + s] = curl(s, 14)
    return p


def look_phone(t):
    p = idle(t, .014, 2)
    carry_phone(p)
    p.L['fingR'] = curl('R', 38 + 2 * wave(t, 5))
    p.L['thumbR'] = curl('R', 30 + 9 * wave(t, 8))
    return p


def talk(t, big=1.0):
    """Telling something: the hands open and close with it, the head nods."""
    p = idle(t, .018, 5)
    for s, ph in (('L', .0), ('R', .23)):
        a = .5 - .5 * wave(t, 2, ph)
        b = .5 - .5 * wave(t, 3, ph + .3)
        on = big * (.35 + .65 * a) if s == 'R' else big * a * .8
        p.L['arm' + s] = hang(s, 9 + 5 * on, 4 + 20 * on)
        p.L['fore' + s] = rz(sgn(s) * (4 + 14 * b * on)) @ flex(s, 20 + 66 * on) @ twist(s, 40 * on)
        p.L['fing' + s] = curl(s, 24 - 16 * b * on)
        p.L['tip' + s] = curl(s, 24 - 16 * b * on)
    p.L['head'] = rx(3.5 * wave(t, 4, .1) * big) @ rz(5 * wave(t, 1, .4)) @ ry(2 * wave(t, 2))
    return p


def listen(t):
    p = idle(t, .024, 3)
    nod = max(0, np.sin(2 * np.pi * (t * 2 + .1))) ** 3
    p.L['head'] = rx(2 + 7 * nod * wave(t, 8)) @ ry(4) @ rz(3 * wave(t))
    p.L['armL'], p.L['foreL'] = hang('L', 10, 16), rz(-30) @ flex('L', 76)
    p.L['armR'], p.L['foreR'] = hang('R', 8, 4), flex('R', 24)
    return p


SEAT = .46                                               # the seat height the sitting clips are made for


def sit(t, phone=False):
    """On a bench: the feet stand before it, the origin is under the hips."""
    p = Pose()
    c = wave(t)
    p.hips = np.array([0, 0, SEAT + .095 - .955])
    p.set(hips=rx(-9), spine=rx(5 + .5 * wave(t, 3)), chest=rx(5 - .8 * wave(t, 3)), neck=rx(2) @ rz(6 * c), head=rx(2) @ rz(13 * wave(t, 1, .15)))
    p.feet = dict(L=foot_flat('L', .125, -.47, 9), R=foot_flat('R', .115, -.40, 6))
    for s in 'LR':
        p.L['arm' + s] = hang(s, 9, 24)
        p.L['fore' + s] = rz(-sgn(s) * 10) @ flex(s, 46) @ twist(s, -30)
        p.L['hand' + s] = curl(s, -14)
    relax_hands(p, 14)
    if phone:
        p.L['neck'], p.L['head'] = rx(3), rx(2) @ rz(2 * c)
        carry_phone(p)
    return p


def push(t, moving):
    p = walk(t, 1.15, 1.1, arm=0, lean=5) if moving else idle(t, .010, 10)
    for s in 'LR':
        p.L['arm' + s] = hang(s, 9, 26)
        p.L['fore' + s] = rz(-sgn(s) * 2) @ flex(s, 40) @ twist(s, -40)
        grip(p, s, 64)
    return p


def lead(t, moving):
    p = walk(t, 1.15, 1.1, arm=18) if moving else idle(t, .02, 8)
    p.L['armR'] = hang('R', 10, 12 + 2 * wave(t, 2))
    p.L['foreR'] = flex('R', 52)
    grip(p, 'R', 72)
    return p


def shuffle(t):
    """Small steps on the spot: turning round, giving way."""
    p = idle(0, 0, 0)
    out = {}
    for s, ph in (('L', 0), ('R', .5)):
        u = (t + ph) % 1
        k = np.sin(np.pi * min(1, u / .5)) if u < .5 else 0
        out[s] = foot_flat(s, .105, .0, 9, .050 * k, 14 * k)
    p.feet = out
    p.hips = np.array([-.022 * np.sin(2 * np.pi * t), 0, -.018 - .006 * wave(t, 2)])
    for s in 'LR':
        p.L['arm' + s] = hang(s, 11, 4 + 5 * sgn(s) * np.sin(2 * np.pi * t))
        p.L['fore' + s] = flex(s, 26)
    return p


def aside(t):
    """Quick side steps to the left (the game mirrors nothing: to the right it is played backwards)."""
    p = idle(0, 0, 0)
    f, W = {}, .30
    for s, ph in (('L', .0), ('R', .5)):
        u = (t + ph) % 1
        if u < .5:                                        # on the ground: carried right under the body
            x, z = W * (.5 - u / .5), 0
        else:
            k = (u - .5) / .5
            x, z = W * (-.5 + k * k * (3 - 2 * k)), .055 * np.sin(np.pi * k)
        a, R, toe, pole = foot_flat(s, .12, 0, 5, z)
        a[0] += x * .5
        f[s] = (a, R, toe, pole)
    p.feet = f
    p.hips = np.array([0, 0, -.045 - .012 * wave(t, 2)])
    p.L['spine'] = ry(-4)
    p.L['head'] = rz(-16)
    for s in 'LR':
        p.L['arm' + s] = hang(s, 20, 14)
        p.L['fore' + s] = flex(s, 48)
    return p


def jog(t):
    """A run at 2.7 m/s: both feet off the ground twice a cycle."""
    p = walk(t, 2.7, .72, stance=.36, lean=8, arm=30, bob=-.030, sway=.008, drop=.050, strike=6, push=52, lift=.17, width=.055, elbow=78, yaw=7, out=3)
    p.hips[1] = -.02
    return p


# ------------------------------------------------------------------ the dog
DREST = np.array([(np.array(DOG[n[:-1]], float) * (sgn(n[-1]), 1, 1)) if n[:-1] in DOG else np.array(DOG.get(n, (0, 0, 0)), float) for n, _, _ in BONES])
DREST[INDEX['propL']] = DOG['prop']


def dog(t, kind):
    """(R, P) of the dog's bones: a four-beat walk, standing, sitting."""
    R, P = np.tile(np.eye(3), (N, 1, 1)), DREST.copy()
    ix = INDEX
    walkk = kind == 'walk'
    c1 = wave(t)
    drop = np.array([0, 0, -.004 * wave(t, 2) if walkk else 0])
    body_ = rz(2.5 * c1 if walkk else 0) @ (rx(-24) if kind == 'sit' else np.eye(3))
    piv = np.array([0, -.15, .12]) if kind == 'sit' else DREST[ix['hips']]
    for nm in ('hips', 'chest'):
        R[ix[nm]] = body_ if nm == 'hips' or kind == 'sit' else rz(-2.5 * c1 if walkk else 0)
        P[ix[nm]] = (body_ @ (DREST[ix[nm]] - piv) + piv if kind == 'sit' else DREST[ix[nm]]) + drop
    if kind == 'sit':
        for nm in ('hips', 'chest'):
            P[ix[nm]] += np.array([0, .015, .0])
    ch, hp = ix['chest'], ix['hips']
    look = {'walk': 4 * wave(t, 2, .1), 'stand': 10 * wave(t, 1, .2), 'sit': 16 * wave(t, 1, .2)}[kind]
    nk = ix['neck']
    P[nk] = P[ch] + R[ch] @ (DREST[nk] - DREST[ch])
    R[nk] = rx(look * .4 if walkk else 0) @ rz(0 if walkk else look * .5) @ (rx(8) if kind == 'sit' else np.eye(3))
    hd = ix['head']
    P[hd] = P[nk] + R[nk] @ (DREST[hd] - DREST[nk])
    R[hd] = rx(-look * .3 if walkk else 0) @ rz(0 if walkk else look)
    tl = ix['propL']
    P[tl] = P[hp] + R[hp] @ (DREST[tl] - DREST[hp])
    R[tl] = rz((14 if walkk else 22) * wave(t, 2 if walkk else 6)) @ rx(-10 if kind != 'sit' else 34)

    def leg(a, b, c, foot, pole, up):
        l1, l2 = (np.linalg.norm(DREST[ix[y]] - DREST[ix[x]]) for x, y in ((a, b), (b, c)))
        h = P[ix[up]] + R[ix[up]] @ (DREST[ix[a]] - DREST[ix[up]])
        d = foot - h
        L = min(np.linalg.norm(d), (l1 + l2) * .998)
        u = d / np.linalg.norm(d)
        q = np.array(pole, float)
        q = q - u * (q @ u)
        q /= np.linalg.norm(q)
        k = (l1 * l1 + L * L - l2 * l2) / (2 * l1 * L)
        kn = h + u * k * l1 + q * np.sqrt(max(0, 1 - k * k)) * l1
        an = h + u * L

        def al(v, w):
            v, w = v / np.linalg.norm(v), w / np.linalg.norm(w)
            x = np.cross(v, w)
            s = np.linalg.norm(x)
            return np.eye(3) if s < 1e-6 else axis(x, np.degrees(np.arctan2(s, v @ w)))
        P[ix[a]], P[ix[b]], P[ix[c]] = h, kn, an
        R[ix[a]], R[ix[b]] = al(DREST[ix[b]] - DREST[ix[a]], kn - h), al(DREST[ix[c]] - DREST[ix[b]], an - kn)
        return an
    S = .62
    for s, g in (('L', 0), ('R', .5)):
        for kindleg, ph, a, b, c, pole, up in (('hind', g, 'thigh', 'shin', 'foot', (0, -1, 0), 'hips'), ('front', g + .25, 'arm', 'fore', 'hand', (0, 1, 0), 'chest')):
            f = DREST[ix[c + s]].copy()
            pitch = 0
            if walkk:
                u = (t + ph) % 1
                if u < .64:
                    f[1] += S * (u - .32)
                    pitch = 26 * max(0, (u - .46) / .18) ** 1.5
                    f[2] += .030 * max(0, (u - .46) / .18) ** 1.5
                else:
                    k = (u - .64) / .36
                    f[1] += S * (.32 - .64 * k * k * (3 - 2 * k))
                    f[2] += .030 * (1 - k) ** 2 + .070 * np.sin(np.pi * k)
                    pitch = 26 * (1 - k) + 30 * np.sin(np.pi * k)
            elif kind == 'sit' and kindleg == 'hind':
                f = np.array([sgn(s) * .115, .10, .058])
            leg(a + s, b + s, c + s, f, pole, up)
            R[ix[c + s]] = rx(pitch) if not (kind == 'sit' and kindleg == 'hind') else rx(-56)
    return R, P


# name: (seconds, function of 0 .. 1, speed it walks at)
def umb(p):
    carry_umbrella(p)
    return p


def phoned(p):
    carry_phone(p)
    return p


CLIPS = {
    'walk': (1.07, lambda t: walk(t, 1.35, 1.07), 1.35),
    'stroll': (1.13, lambda t: walk(t, 1.15, 1.13, arm=17, width=.050, sway=.024, list_=4.6, yaw=6.5, lean=2, out=4, elbow=20), 1.15),
    'brisk': (.97, lambda t: walk(t, 1.65, .97, arm=30, lean=5, yaw=6, elbow=26, push=52), 1.65),
    'senior': (1.20, lambda t: walk(t, .80, 1.20, arm=11, lean=13, stance=.66, width=.090, sway=.026, push=30, strike=9, drop=.040, elbow=30, head=4, out=11, lift=.018), .80),
    'jog': (.72, jog, 2.70),
    'walk_phone': (1.13, lambda t: phoned(walk(t, 1.10, 1.13, arm=12)), 1.10),
    'walk_umbrella': (1.07, lambda t: umb(walk(t, 1.30, 1.07, arm=18)), 1.30),
    'walk_push': (1.10, lambda t: push(t, True), 1.15),
    'walk_lead': (1.10, lambda t: lead(t, True), 1.15),
    'idle': (6.0, idle, 0),
    'wait': (7.0, wait, 0),
    'folded': (6.0, arms_folded, 0),
    'phone': (6.0, look_phone, 0),
    'talk': (5.0, talk, 0),
    'listen': (5.0, listen, 0),
    'sit': (7.0, sit, 0),
    'sit_phone': (6.0, lambda t: sit(t, True), 0),
    'stand_umbrella': (6.0, lambda t: umb(idle(t, .016, 9)), 0),
    'stand_push': (6.0, lambda t: push(t, False), 0),
    'stand_lead': (6.0, lambda t: lead(t, False), 0),
    'shuffle': (.80, shuffle, 0),
    'aside': (.60, aside, .50),
    'dog_walk': (.74, lambda t: dog(t, 'walk'), .84),
    'dog_stand': (5.0, lambda t: dog(t, 'stand'), 0),
    'dog_sit': (5.0, lambda t: dog(t, 'sit'), 0),
}


def sample(name, t):
    """The clip at t (0 .. 1): per bone (R, t) of the skin."""
    r = CLIPS[name][1](t)
    if isinstance(r, Pose):
        return skin(*r.solve())
    return skin(*r, DREST)
