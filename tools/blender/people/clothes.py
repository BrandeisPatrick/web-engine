"""clothes: what people wear, cut on the two bodies of body.py. Each function returns the pieces of one part:
dict(slot, f, lo, hi, h, n=(near, mid, low, far triangles), seam=f(p) -> metres from the nearest seam (signed), kind=weights).

A garment is a trunk (a table eased off the body and hung from the chest), sleeves along the arms, cut at a hem and a
neckline, with folds pressed in where cloth folds: across the elbow, over the shoe, round the waist, down a skirt.
"""
import numpy as np

import body as B
from body import LEG, LIMB, TORSO, arm_frame, leg, tube
from sdf import F, Table, box, bump, capsule, chain, ellipsoid, mirror, noise, oval, ridge, smax, smin, smooth, sphere

UP, FULL = B.UPPER, B.UPPER + B.FORE


def ln2(a, b):
    return np.sqrt(a * a + b * b)


def P(slot, f, n, lo=(-.62, -.24, .84), hi=(.62, .24, 1.56), h=.0065, **k):
    return dict(slot=slot, f=f, n=n, lo=lo, hi=hi, h=h, **k)


# ------------------------------------------------------------------ cutting
def cloth(b, ease, hang, lo, waist=0.0, flare=(), top=1.54):
    """A trunk's table: the body and `ease`, below the chest hung `hang` (0 .. 1) of the way from its widest above.
    waist: pulled in there (m); flare: (z, added half width, added depth) rows below the hip."""
    T = TORSO[b]
    z = np.linspace(top, max(lo, .90 if flare else .80), 40)
    a, fr, bk, yc, n = T(z)
    fr = fr + (.012 if b == 'm' else .030) * bump(z, 1.305, .07)
    bk = bk + .004
    rows, ma, mf, mb = [], 0, 0, 0
    for i, zz in enumerate(z):
        e = ease * float(smooth(1.50, 1.40, np.array([zz]))[0]) + .003
        ia, jf, jb = a[i] + e, fr[i] + e * .8, bk[i] + e * .8
        if zz < 1.40:
            ma, mf, mb = max(ma, ia), max(mf, jf), max(mb, jb)
            ia, jf, jb = ia + hang * (ma - ia), jf + hang * (mf - jf), jb + hang * (mb - jb)
        w = waist * float(bump(zz, 1.09, .10))
        if top > 1.2 and not flare:                       # a top hangs clear of the trousers under it
            h = .015 * float(smooth(1.06, .97, np.array([zz]))[0])
            ia, jf, jb = ia + h, jf + h, jb + h
        rows.append((zz, ia - w, jf - w * .7, jb - w * .7, yc[i], n[i]))
    if flare:
        z0, a0, f0, b0, y0, n0 = rows[-1]
        for zz, da, dd in flare:
            rows.append((zz, a0 + da, f0 + dd, b0 + dd, y0 * .7, 2.2))
    return Table(rows)


def collar_cut(p, front=1.447, back=1.512, side=1.490):
    """The neckline: how far over it a point is."""
    y = p[:, 1] - .015
    a = np.arctan2(np.abs(p[:, 0]), -y)
    c = np.interp(a, [0, .9, 1.7, np.pi], [front, (front + side) / 2 + .008, side, back])
    return p[:, 2] - c


def sleeve(q, b, ease, end, taper=0.0, cuff=None):
    t, u, v = arm_frame(q)
    ru, rv = LIMB[b](np.minimum(t, .54))
    e = ease * smooth(-.04, .06, t) + .004
    k = smooth(UP + .02, FULL, t) * taper
    d = oval(u, v - .004 * bump(t, UP, .05), ru + e - k, rv + e - k)
    if cuff:
        d = d - cuff * smooth(end - .050, end - .044, t)
    d = smax(d, -.05 - t, .05)
    d = smin(d, sphere(q, B.SHOULDER + np.array([-.012 if b == 'm' else -.020, .002, -.010], F), (.053 if b == 'm' else .043) + ease * .5), .03)
    return smax(d, t - end, .004), t


def drape(p, q, b, amp, seed, hem=.90, sleeves=True):
    """Folds of a top: pulled from the armpits, slack round the waist, falling at the hem; rings on the sleeves."""
    z, x = p[:, 2], q[:, 0]
    t, u, v = arm_frame(q)
    on = smooth(.0, .035, tube(p, TORSO[b]) - .012) * (t > .03) if sleeves else 0
    w = p + .02 * np.stack([noise(p, 7, seed + 1), noise(p, 7, seed + 2), noise(p, 7, seed + 3)], 1)
    waist = ridge(noise(w, (5, 5, 21), seed)) * (bump(z, 1.07, .10) + .30)
    fall = ridge(noise(w, (19, 13, 3.2), seed + 5)) * smooth(1.20, hem, z)
    pull = ridge(noise(np.stack([x * .7 + z * .7, p[:, 1], (z - x) * .7], 1), (30, 9, 6), seed + 7)) * bump(z, 1.30, .09) * bump(x, .15, .07)
    trunk = .8 * waist + .8 * fall + .9 * pull
    if not sleeves:
        return amp * trunk
    s = np.stack([t + .25 * v * np.sign(noise(p, 2, 9)), u, v], 1)
    rings = ridge(noise(s, (30, 9, 9), seed + 9)) * (1.15 * bump(t, UP + .005, .075) + .85 * bump(t, FULL - .045, .05) + .40 + .7 * bump(t, .04, .05))
    return amp * (trunk * (1 - on) + 1.15 * rings * on)


def top_field(b, table, ease, end, amp, seed, hem, neck=None, taper=0.0, cuff=None, long_=False):
    neck = neck or {}

    def f(p):
        q = mirror(p)
        s, t = sleeve(q, b, ease, end, taper, cuff)
        dr = drape(p, q, b, amp, seed, hem)
        low = smax(smin(tube(p, table), B.yoke(q, b, ease * .6), .055) - dr, hem + .006 * noise(p, (9, 9, 0), seed) - p[:, 2], .005)
        d = smin(low, smax(s - dr, t - end, .004), .035)
        return smax(d, collar_cut(p, **neck), .005)
    return f


def seam_top(b, end, hem, cuffs=.05, extra=None, hemw=.022):
    """Hem and cuff stitching, the armhole, and the garment's own outlines."""
    def g(p):
        q = mirror(p)
        t, u, v = arm_frame(q)
        d = np.minimum(np.abs(p[:, 2] - hem - hemw) + .0, .03)
        arm = np.where(t > .05, end - cuffs - t, .03)
        body_ = np.where(q[:, 0] < .20, p[:, 2] - hem - hemw, .03)
        s = np.where(t > .10, np.where(q[:, 0] > .20, arm, body_), body_)
        s = np.where((p[:, 2] > 1.30) & (q[:, 0] < .26), t + .012 - .03 * (p[:, 1] ** 2) / .01, s)
        return s if extra is None else np.where(np.abs(extra(p)) < np.abs(s), extra(p), s)
    return g


def skin_arms(b, frm, n=(700, 160, 28, 0), under=None):
    """Bare arms from `frm` along the arm; nothing of them inside the garment `under`."""
    def f(p):
        q = mirror(p)
        t, _, _ = arm_frame(q)
        d = smax(smax(B.arm(q, b), frm - t, .003), t - FULL - .008, .004)
        return d if under is None else np.maximum(d, -(under(p) + .006))
    return P('skin', f, n, h=.005)


def band(table, z0, z1, out, r=.002):
    """A strip round the trunk between two heights, `out` over it."""
    def f(p):
        d = tube(p, table) - out
        return smax(smax(d, -(d + .010), .001), np.maximum(z0 - p[:, 2], p[:, 2] - z1), r)
    return f


def buttons(pts, r=.0055):
    return lambda p: np.minimum.reduce([ellipsoid(p, c, (r, .0030, r)) for c in pts])


def front_y(table, z, x=0.0):
    """y of the trunk's front at a height."""
    a, fr, bk, yc, n = (float(v[0]) for v in table(np.array([z])))
    return yc - fr * (1 - (abs(x) / a) ** n) ** (1 / n)


# ------------------------------------------------------------------ tops
N3 = (2400, 520, 104, 24)


def tee(b, ease=.012, seed=3):
    T = cloth(b, ease, .85 if b == 'm' else .45, .88)
    hem = .905 if b == 'm' else .935
    end = .205 if b == 'm' else .150
    f = top_field(b, T, ease + .006, end, .0052, seed, hem, dict(front=1.452, side=1.492, back=1.512))
    neck = lambda p: collar_cut(p, 1.452, 1.512, 1.492) + .016
    return [P('top', f, N3, seam=seam_top(b, end, hem, .018, neck)), skin_arms(b, end - .03)]


def tank(b, seed=5, under=None):
    T = cloth(b, .008, .7 if b == 'm' else .35, .90)
    hem = .925

    def f(p):
        q = mirror(p)
        d = tube(p, T) - drape(p, q, b, .0045, seed, hem, False)
        d = smin(d, B.yoke(q, b, .003), .05)
        t, _, _ = arm_frame(q)
        d = smax(d, -(ln2((q[:, 0] - .208) / .062, (p[:, 2] - 1.390) / .105) - 1) * .06, .006)
        d = smax(d, hem - p[:, 2], .005)
        return smax(d, collar_cut(p, 1.392, 1.462, 1.478), .006)

    def arms(p):
        q = mirror(p)
        t, _, _ = arm_frame(q)
        d = smax(smax(smin(B.torso(p, b), B.arm(q, b), .035), np.minimum(1.24 - p[:, 2], .16 - q[:, 0]), .01), t - FULL - .008, .004)
        return np.maximum(d, -((under or f)(p) + .006))
    return [P('top', f, (2200, 400, 90, 20), seam=lambda p: collar_cut(p, 1.392, 1.462, 1.478) + .013), P('skin', arms, (1500, 300, 60, 8))]


def _collar(b, r0=.0600, lean=.020, drop=.030, front=.010, y0=.014, zt=1.527, thick=.0034):
    """A turned-down shirt collar: a band round the neck and two leaves with points."""
    k = 1.0 if b == 'm' else .90

    def f(p):
        x, y, z = np.abs(p[:, 0]), p[:, 1] - y0, p[:, 2]
        a = np.arctan2(x, -y)
        ztop = zt - .016 * bump(a, 0, .7) + .004 * smooth(1.5, 3.1, a)
        r = ln2(x, y / 1.04)
        g = ztop - z
        out = r0 * k + lean * np.clip(g / .035, 0, 1.6)
        zlow = ztop - drop - .030 * bump(a, .52, .24)
        leaf = np.maximum(np.maximum(np.abs(r - out) - thick, z - ztop), zlow - z)
        stand = np.maximum(np.maximum(np.abs(r - r0 * k - .002) - thick, z - ztop), ztop - .060 - z)
        gap = front + .55 * np.maximum(0, g) - x
        leaf = smax(leaf, np.where(y < 0, gap, -.02), .002)
        return smin(leaf, stand, .004)
    return f


def shirt(b, long_=True, tucked=True, seed=11):
    ease = .013
    T = cloth(b, ease, .55 if b == 'm' else .25, .86, waist=.0)
    hem = 1.040 if tucked else .885
    end = FULL - .008 if long_ else .215
    f = top_field(b, T, ease + .004, end, .0056, seed, hem, dict(front=1.462, side=1.500, back=1.515), taper=.010, cuff=.0022 if long_ else None)

    def lines(p):
        front = p[:, 1] < 0
        place = np.where(front, np.abs(p[:, 0]) - .016, .03)
        pk = np.maximum(np.abs(p[:, 0] - .078) - .046, np.abs(p[:, 2] - 1.325) - .054)
        yoke = np.where(p[:, 1] > .03, p[:, 2] - 1.415, .03)
        return np.minimum(np.minimum(place, np.where(front, pk, .03)), np.where(np.abs(yoke) < .02, yoke, .03))
    out = [P('top', f, N3, seam=seam_top(b, end, hem, .058 if long_ else .02, lines)),
           P('top', _collar(b), (760, 120, 0, 0), lo=(-.11, -.10, 1.40), hi=(.11, .11, 1.56), h=.0024, k='chest')]
    zs = [1.455 - .085 * i for i in range(1, 7)]
    out.append(P('button', buttons([(0, front_y(T, z) - .0040, z) for z in zs if z > hem + .02]), (90, 0, 0, 0), lo=(-.01, -.19, .9), hi=(.01, -.05, 1.5), h=.0022))
    if not long_:
        out.append(skin_arms(b, end - .03))
    return out


def sweater(b, seed=17):
    ease = .018
    T = cloth(b, ease, .8 if b == 'm' else .5, .88)
    hem, end = .915, FULL - .004
    f0 = top_field(b, T, ease, end, .0062, seed, hem, dict(front=1.480, side=1.508, back=1.520), taper=.012)

    def f(p):                                             # the ribbed hem and cuffs draw in
        q = mirror(p)
        t, _, _ = arm_frame(q)
        return f0(p) + .007 * smooth(hem + .055, hem + .035, p[:, 2]) * (q[:, 0] < .21) + .004 * smooth(end - .060, end - .045, t)
    neck = lambda p: collar_cut(p, 1.480, 1.520, 1.508) + .018
    ring = P('top', lambda p: np.maximum(np.abs(ln2(np.abs(p[:, 0]), (p[:, 1] - .014) / 1.05) - (.066 if b == 'm' else .058)) - .0055, np.abs(p[:, 2] - 1.499 - .15 * (p[:, 1] - .014)) - .012) - .002,
             (260, 60, 0, 0), lo=(-.10, -.10, 1.44), hi=(.10, .11, 1.56), h=.003, k='chest')
    return [P('top', f, N3, seam=seam_top(b, end, hem, .052, neck, .045)), ring]


def hoodie(b, seed=23):
    ease = .026
    T = cloth(b, ease, .85 if b == 'm' else .65, .88)
    hem, end = .905, FULL
    f0 = top_field(b, T, ease, end, .0080, seed, hem, dict(front=1.485, side=1.520, back=1.530), taper=.018)
    pocket = lambda p: np.where(p[:, 1] < 0, np.maximum(np.maximum(np.abs(p[:, 2] - 1.025) - .075, np.abs(p[:, 0]) - .125 + .55 * np.maximum(0, p[:, 2] - 1.02)), -.03), .03)

    def f(p):
        q = mirror(p)
        t, _, _ = arm_frame(q)
        d = f0(p) + .012 * smooth(hem + .070, hem + .045, p[:, 2]) * (q[:, 0] < .23) + .007 * smooth(end - .070, end - .050, t)
        return d - .006 * smooth(.002, -.006, pocket(p))

    def hood(p):                                          # the hood lies folded on the back and round the neck
        q = mirror(p)
        d = chain(q, [(0, -.076, 1.476), (.052, -.050, 1.492), (.082, .020, 1.510), (.066, .085, 1.512), (0, .108, 1.500)], [.014, .019, .024, .027, .030], .02)
        d = smin(d, ellipsoid(q, (0, .112, 1.425), (.085, .034, .072)), .04)
        return d - .0060 * ridge(noise(p, (12, 16, 26), seed + 3))
    cords = lambda p: np.minimum(chain(mirror(p), [(.024, front_y(T, 1.45) + .004, 1.468), (.027, front_y(T, 1.38) - .008, 1.38), (.026, front_y(T, 1.30) - .010, 1.315)], [.0026] * 3), .05)
    return [P('top', f, N3, seam=seam_top(b, end, hem, .060, pocket, .060)), P('top', hood, (900, 160, 24, 0), lo=(-.15, -.12, 1.32), hi=(.15, .18, 1.57), h=.005, k='chest'),
            P('top2', cords, (120, 0, 0, 0), lo=(-.05, -.20, 1.29), hi=(.05, -.05, 1.49), h=.0025)]


def _open_front(T, z0, z1, x1):
    """The V a jacket leaves: half width at a height (0 at the button z0, x1 at z1)."""
    return lambda z: x1 * np.clip((z - z0) / (z1 - z0), -1, 1.15)


def _jacket(b, ease, hang, hem, button, seed, amp, lapel=.052, shirt_slot='top2', waist=0.0, flare=(), tie=False, n=(2400, 520, 104, 24), kind=None, coat=False):
    T = cloth(b, ease, hang, hem, waist, flare)
    end = FULL - .004
    vee = _open_front(T, button, 1.485, .062 if b == 'm' else .055)
    core = top_field(b, T, ease + .004, end, amp, seed, hem, dict(front=1.50, side=1.512, back=1.516), taper=.006)
    tail = hem < .84

    def f(p):
        d = core(p)
        if tail:                                          # the tails' long folds
            d = d - .010 * ridge(noise(p, (13, 9, 1.6), seed + 2)) * smooth(.95, .60, p[:, 2])
        fr = p[:, 1] < .0
        d = smax(d, np.where(fr & (p[:, 2] > button), vee(p[:, 2]) - np.abs(p[:, 0]), -.03), .004)
        slit = np.where(fr & (p[:, 2] <= button), np.abs(p[:, 0] - (.0 if not tail else .035) - .10 * (button - p[:, 2]) * (0 if tail else 1)), .03)
        d = d + .0050 * np.exp(-(slit / .004) ** 2)
        if not tail:                                      # the skirts of a jacket part below the button
            d = smax(d, np.where(fr, (button - .06 - p[:, 2]) * .20 - np.abs(p[:, 0]), -.03), .008)
        return d

    def lap(p):                                           # collar and lapels: one more layer, rolled along the V
        q = mirror(p)
        z = p[:, 2]
        d = core(p) - .0055
        out = vee(z) + np.interp(z, [button, button + .05, 1.375, 1.392, 1.400, 1.48], [.004, .030, lapel * 1.35, lapel * 1.25, lapel * .60, lapel * .62])
        r = np.maximum(np.maximum(vee(z) - .002 - q[:, 0], q[:, 0] - out), button - z)
        d = smax(smax(d, -(d + .012), .002), np.where(p[:, 1] < .01, r, .03), .0025)
        neck = ln2(q[:, 0], (p[:, 1] - .014) / 1.05)
        k = 1 if b == 'm' else .92
        back = np.maximum(np.abs(neck - .0700 * k - .50 * np.maximum(0, 1.520 - z)) - .0035, np.maximum(1.478 - z, z - 1.520))
        return smin(d, np.where(p[:, 1] > -.045, back, .03), .006)

    def lines(p):
        q = mirror(p)
        fr = p[:, 1] < .03
        pz = 1.02 if not tail else .98
        flap = np.maximum(np.abs(q[:, 0] - .105) - .062, np.abs(p[:, 2] - pz) - .022)
        chest = np.maximum(np.abs(p[:, 0] - .088) - .042, np.abs(p[:, 2] - 1.315) - .009)
        back = np.where(p[:, 1] > .06, p[:, 0], .03)
        s = np.where(fr, np.minimum(flap, chest), .03)
        return np.where(np.abs(back) < np.abs(s), back, s)
    out = [P('top', f, n, lo=(-.62, -.26, hem - .02), seam=seam_top(b, end, hem, .11, lines, .0), kind=kind),
           P('top', lap, (1100, 180, 0, 0), lo=(-.17, -.22, button - .02), hi=(.17, .12, 1.56), h=.0042)]
    U = cloth(b, .004, .1, 1.05)

    def under(p):
        q = mirror(p)
        d = smax(tube(p, U), collar_cut(p, 1.468, 1.500, 1.492), .004)
        return np.maximum(np.maximum(d, button - .01 - p[:, 2]), np.maximum(q[:, 0] - .10, p[:, 1] - .02)) - .0016 * ridge(noise(p, (18, 9, 14), seed + 4))
    if shirt_slot:
        out.append(P(shirt_slot, under, (420, 90, 0, 0), lo=(-.11, -.20, button - .08), hi=(.11, .03, 1.52), h=.006, seam=lambda p: np.abs(p[:, 0]) - .015))
    if tie or shirt_slot and coat is False:
        out.append(P(shirt_slot, _collar(b, .0585, .015, .024), (560, 90, 0, 0), lo=(-.10, -.10, 1.41), hi=(.10, .10, 1.56), h=.0024, k='chest'))
    if tie:
        def t(p):
            z = p[:, 2]
            y = np.interp(z, np.linspace(1.10, 1.46, 13), [front_y(U, v) for v in np.linspace(1.10, 1.46, 13)])
            w = np.interp(z, [1.10, 1.20, 1.44], [.040, .036, .017])
            blade = np.maximum(np.maximum(np.abs(p[:, 0]) - w, np.abs(p[:, 1] - y + .006) - .0045), np.maximum(button + .002 - z, z - 1.445))
            knot = ellipsoid(p, (0, front_y(U, 1.455) - .009, 1.459), (.0185, .012, .019))
            return smin(blade, knot, .004)
        out.append(P('accent', t, (240, 50, 0, 0), lo=(-.05, -.20, button - .06), hi=(.05, -.03, 1.49), h=.004))
    pts = [(.0, front_y(T, z) - .005, z) for z in ((button - .012, button - .11) if not tail else tuple(button - .012 - .12 * i for i in range(4)))]
    if tail:
        pts += [(.075, front_y(T, z, .075) - .006, z) for _, _, z in pts]
    out.append(P('button', buttons(pts, .0085), (110, 0, 0, 0), lo=(-.02, -.24, hem), hi=(.09, -.05, 1.5), h=.0032, kind=kind))
    return out


def suit(b, tie=True):
    return _jacket(b, .018, .55, .850 if b == 'm' else .90, 1.150 if b == 'm' else 1.16, 31, .0040, waist=.006 if b == 'm' else .010, tie=tie)


def coat(b):
    return _jacket(b, .032, .55, .46 if b == 'm' else .44, 1.260, 37, .0060, lapel=.066, waist=.012 if b == 'm' else .022, shirt_slot='top2',
                   flare=((.70, .014, .014), (.55, .026, .028), (.43, .034, .038)), n=(3600, 660, 120, 28), kind='loose', coat=True)


def puffer(b, seed=41):
    ease = .034
    T = cloth(b, ease, .8 if b == 'm' else .6, .90)
    hem, end = .93, FULL - .002

    def f(p):
        q = mirror(p)
        s, t = sleeve(q, b, ease, end, .010)
        on = smooth(-.006, .012, tube(p, T) - .000)
        d = smin(smax(smin(tube(p, T), B.yoke(q, b, ease * .6), .055), hem - p[:, 2], .008), s, .035)
        n = .012 * noise(p, 16, seed)
        quilt = np.abs(np.sin((np.where(on > .5, t * 1.05, p[:, 2]) + n) * np.pi / .062)) ** .6
        d = d - .013 * quilt + .010 - .0030 * ridge(noise(p, (22, 22, 30), seed))
        d = d + .010 * smooth(hem + .030, hem + .015, p[:, 2]) * (q[:, 0] < .24)
        zipper = np.where(p[:, 1] < 0, np.abs(p[:, 0]), .03)
        d = d + .010 * np.exp(-(zipper / .006) ** 2)
        return smax(d, collar_cut(p, 1.500, 1.520, 1.515), .008)

    def neck(p):
        r = ln2(p[:, 0], (p[:, 1] - .012) / 1.06)
        z = p[:, 2]
        d = np.abs(r - (.079 if b == 'm' else .072)) - .010 - .006 * np.abs(np.sin((z - 1.48) * np.pi / .036))
        d = smax(d, np.maximum(1.475 - z, z - 1.552 - .10 * (p[:, 1])), .008)
        return smax(d, np.where(p[:, 1] < 0, .006 + .35 * np.maximum(0, z - 1.51) - np.abs(p[:, 0]), -.03), .004)
    zz = lambda p: np.maximum(np.maximum(np.abs(p[:, 0]) - .004, np.abs(p[:, 1] - np.interp(p[:, 2], np.linspace(.94, 1.5, 12), [front_y(T, v) for v in np.linspace(.94, 1.5, 12)])) - .004), np.abs(p[:, 2] - 1.215) - .275)
    return [P('top', f, N3, seam=lambda p: np.full(len(p), .03, F)), P('top', neck, (620, 120, 20, 0), lo=(-.12, -.12, 1.45), hi=(.12, .13, 1.58), h=.0045, k='chest'),
            P('metal', zz, (80, 0, 0, 0), lo=(-.01, -.2, .92), hi=(.01, -.05, 1.51), h=.004)]


def bomber(b, seed=47):
    out = sweater(b, seed)
    T = cloth(b, .018, .8 if b == 'm' else .5, .88)
    f0 = out[0]['f']
    zipper = lambda p: np.where(p[:, 1] < 0, p[:, 0], .03)
    out[0]['f'] = lambda p: f0(p) + .004 * np.exp(-(zipper(p) / .005) ** 2)
    s0 = out[0]['seam']
    out[0]['seam'] = lambda p: np.where(np.abs(zipper(p)) < np.abs(s0(p)), zipper(p), s0(p))
    slant = lambda p: np.minimum(capsule(mirror(p), (.135, front_y(T, 1.0, .13) - .002, .99), (.095, front_y(T, 1.1, .09) - .004, 1.10), .0035), .05)
    out.append(P('metal', slant, (100, 0, 0, 0), lo=(-.16, -.2, .97), hi=(.16, -.03, 1.12), h=.003))
    return out


def vest(b, seed=53):
    """A long-sleeved shirt under a high-visibility vest with its reflective bands: road and building workers."""
    out = tee(b, .010, seed) if False else sweater(b, seed)
    T = cloth(b, .030, .9 if b == 'm' else .7, .86)
    hem = .895

    def v(p, grow=0.0):
        q = mirror(p)
        d = tube(p, T) - grow - .0050 * ridge(noise(p, (9, 9, 12), seed)) * smooth(1.40, 1.0, p[:, 2]) - .004 * ridge(noise(p, (15, 9, 3), seed))
        d = smin(d, capsule(q, (.03, .020, 1.508), (.165, .012, 1.462), .046), .05)
        d = smax(d, -(ln2((q[:, 0] - .245) / .072, (p[:, 2] - 1.385) / .125) - 1) * .07, .006)
        d = smax(d, hem - p[:, 2], .005)
        cut = np.where(p[:, 1] < .02, .095 * np.clip((p[:, 2] - 1.27) / .22, 0, 1.2) + .003 - q[:, 0], -.03)
        return smax(smax(d, cut, .004), collar_cut(p, 1.50, 1.520, 1.520), .005)

    def bands(p):
        q = mirror(p)
        z = p[:, 2]
        r = np.minimum(np.minimum(np.abs(z - 1.165) - .025, np.abs(z - 1.020) - .025), np.maximum(np.abs(q[:, 0] - .118) - .025, 1.165 - z))
        return np.maximum(v(p, .0024), r)
    return out + [P('hivis', v, (2000, 420, 90, 20)), P('reflect', bands, (1500, 320, 50, 0), h=.0055)]


def _skirt(b, zt, hem, flare, seed, fold=.012, pleats=0, waist=.0, n=(2400, 420, 84, 24), slot='bottom'):
    T = cloth(b, .010, .0, .80, waist, flare, top=max(1.12, zt + .02))

    def f(p):
        d = tube(p, T)
        k = smooth(.98, hem + .05, p[:, 2])
        a = np.arctan2(p[:, 0], p[:, 1] - .012)
        w = np.stack([np.cos(a) * .22, np.sin(a) * .22, p[:, 2] * .10], 1)
        d = d - fold * (1.5 * ridge(noise(w, 26, seed)) * k + .35 * ridge(noise(p, (8, 8, 24), seed)) * bump(p[:, 2], 1.0, .07))
        if pleats:
            d = d - fold * .55 * np.abs(np.sin(a * pleats)) * k
        d = smax(d, hem + .004 * noise(p, (12, 12, 0), seed) - p[:, 2], .004)
        d = smax(d, p[:, 2] - zt, .004)
        return smax(d, -(tube(p, T) + .020 + .5 * np.maximum(0, p[:, 2] - hem - .02)), .003)     # hollow at the hem
    return P(slot, f, n, lo=(-.34, -.30, hem - .02), hi=(.34, .32, zt + .02), h=.0065, kind='loose', seam=lambda p: np.where(p[:, 2] > hem + .10, zt - .032 - p[:, 2], p[:, 2] - hem - .018))


def dress(b='f', seed=61, sleeves=True):
    T = cloth(b, .007, .0, .98, .004)
    end = .125

    def f(p):
        q = mirror(p)
        d = tube(p, T)
        if sleeves:
            s, t = sleeve(q, b, .008, end)
            d = smin(smin(d, B.yoke(q, b, .004), .055), s, .03)
        d = d - drape(p, q, b, .0038, seed, .98, sleeves)
        if not sleeves:
            d = smin(d, B.yoke(q, b, .003), .05)
            d = smax(d, -(ln2((q[:, 0] - .198) / .060, (p[:, 2] - 1.395) / .100) - 1) * .06, .006)
        d = smax(d, 1.055 - p[:, 2], .004)
        return smax(d, collar_cut(p, 1.405, 1.505, 1.485), .005)
    out = [P('top', f, (2200, 400, 80, 18), seam=lambda p: collar_cut(p, 1.405, 1.505, 1.485) + .014),
           _skirt(b, 1.075, .50, ((.70, .030, .026), (.49, .066, .064)), seed + 3, .013, slot='top')]

    def chest(p):
        return smax(smax(B.torso(p, b), 1.36 - p[:, 2], .01), collar_cut(p, 1.500, 1.520, 1.510), .004)
    out.append(P('skin', chest, (260, 50, 0, 0), h=.007))
    if sleeves:
        out.append(skin_arms(b, end - .03))
    else:
        out[-1] = tank(b, under=f)[1]
    return out


def maxidress(b='f'):
    out = dress(b, 67, False)
    out[1] = _skirt(b, 1.075, .16, ((.70, .024, .024), (.40, .060, .062), (.15, .095, .098)), 71, .015, slot='top', n=(2800, 480, 90, 24))
    return out


# ------------------------------------------------------------------ bottoms
def _hips(b, ease):
    return cloth(b, ease, .0, .80, top=1.10)


def _legs(b, ease, end, amp, seed, wide=0.0, stack=1.0, zt=1.048, taper=0.0):
    """Trousers: hips and two legs, creased at the crotch, the knee and over the shoe."""
    H = _hips(b, ease)

    def f(p):
        q = mirror(p)
        z = p[:, 2]
        cx, cy, a, bb = LEG[b](z)
        e = ease + wide * smooth(.75, .10, z) - taper * smooth(.60, .15, z) + .006 * smooth(.45, .15, z)
        front = .010 * smooth(.62, .30, z)
        w = np.stack([p[:, 0] * 1.0, p[:, 1] + .5 * p[:, 2] * np.sign(p[:, 0]), z], 1) + .015 * noise(p, 9, seed)[:, None]
        r = ridge(noise(w, (9, 9, 26), seed))
        fold = amp * (.9 * bump(z, .50, .075) + 1.3 * stack * bump(z, end + .045, .055) + .40 + .9 * bump(z, .84, .05)) * r
        whisk = amp * 1.0 * ridge(noise(np.stack([q[:, 0] - z, p[:, 1], q[:, 0] + z], 1), (9, 9, 30), seed + 3)) * bump(z, .90, .06) * (p[:, 1] < 0)
        lg = oval(q[:, 0] - cx, q[:, 1] - cy + front * .5, a + e, bb + e + front * .5, 2.2) - fold
        lg = smax(lg, z - .93, .05)
        hp = smax(tube(p, H), .845 - z, .05)
        d = smin(lg, hp, .045) - whisk
        gap = .0035 * smooth(.86, .78, z)
        d = smax(d, gap - q[:, 0], .010 + 1e-4)
        d = smax(d, end - z - .012 * smooth(-.02, .04, p[:, 1]) * stack, .004)
        return smax(d, z - zt, .004)
    return f


def _trouser_lines(end, jeans=False, zt=1.048):
    def g(p):
        q = mirror(p)
        z, fr = p[:, 2], p[:, 1] < 0
        belt = zt - .036 - z
        fly = np.where(fr & (z > .90), np.abs(p[:, 0] - .002) - (.020 if jeans else .0) if jeans else p[:, 0], .03)
        pocket = np.where(fr, (q[:, 0] - .115) + .6 * (z - .985), .03)
        pocket = np.where((z > .915) & (z < 1.01), pocket, .03)
        back = np.where(~fr & (z < 1.0), np.maximum(np.abs(q[:, 0] - .078) - .058, np.maximum(np.abs(z - .930) - .068, -.03)), .03)
        side = np.where(z < .88, p[:, 1] - .012, .03)
        side = np.where(q[:, 0] > .10, side, .03)
        s = belt
        for k in (fly, pocket, back, side):
            s = np.where(np.abs(k) < np.abs(s), k, s)
        return np.where(z < end + .05, np.where(np.abs(z - end - .025) < np.abs(s), z - end - .025, s), s)
    return g


LEGBOX = dict(lo=(-.26, -.22, .0), hi=(.26, .24, 1.08), h=.0065)


def trousers(b, seed=73):
    H = _hips(b, .012)
    belt = P('leather', band(H, 1.010, 1.046, .0022), (260, 56, 0, 0), lo=(-.24, -.2, .99), hi=(.24, .2, 1.07), h=.005, kind='hips')
    buckle = P('metal', lambda p: np.maximum(box(p, (0, front_y(H, 1.028) - .005, 1.028), (.021, .004, .017), .002), -box(p, (0, front_y(H, 1.028) - .005, 1.028), (.014, .01, .010))), (120, 0, 0, 0),
               lo=(-.04, -.2, .99), hi=(.04, -.05, 1.06), h=.003, kind='hips')
    return [P('bottom', _legs(b, .009, .034, .0050, seed, .000, taper=.004), (2200, 440, 90, 20), seam=_trouser_lines(.034), **LEGBOX), belt, buckle]


def jeans(b, seed=79):
    return [P('bottom', _legs(b, .008 if b == 'm' else .005, .040, .0062, seed, taper=.0 if b == 'm' else .006, stack=1.3), (2200, 440, 90, 20), seam=_trouser_lines(.040, True), **LEGBOX)]


def joggers(b, seed=83):
    f0 = _legs(b, .020, .085, .0085, seed, stack=1.5)
    f = lambda p: f0(p) + .012 * smooth(.140, .115, p[:, 2])
    return [P('bottom', f, (2200, 440, 90, 20), seam=lambda p: p[:, 2] - .130, **LEGBOX)] + [_ankles(b)]


def _ankles(b, top=.20):
    return P('skin', lambda p: smax(leg(mirror(p), LEG[b]), np.maximum(p[:, 2] - top, .03 - p[:, 2]), .004), (240, 50, 0, 0), lo=(-.18, -.06, .02), hi=(.18, .10, top + .02), h=.006)


def leggings(b='f', seed=89):
    return [P('bottom', _legs(b, .0015, .115, .0012, seed, stack=.2), (2300, 440, 90, 20), seam=lambda p: np.minimum(1.0 - p[:, 2], .03), **LEGBOX), _ankles(b)]


def cargo(b, seed=97):
    out = trousers(b, seed)
    f0 = _legs(b, .018, .034, .0070, seed, .006, 1.4)
    pk = lambda p: np.maximum(np.abs(p[:, 2] - .640) - .085, np.maximum(np.abs(p[:, 1] - .005) - .065, .115 - np.abs(p[:, 0])))
    out[0]['f'] = lambda p: f0(p) - .010 * smooth(.004, -.006, pk(p))
    s0 = out[0]['seam']
    out[0]['seam'] = lambda p: np.where(np.abs(pk(p)) < np.abs(s0(p)), pk(p), s0(p))
    return out


def bare_legs(b, top=.90, slot='skin', n=(1500, 300, 60, 12), grow=0.0):
    f = lambda p: smax(smax(leg(mirror(p), LEG[b]), .03 - p[:, 2], .004), np.maximum(p[:, 2] - top, .001 - np.abs(p[:, 0])), .004) - grow
    return P(slot, f, n, lo=(-.22, -.16, .02), hi=(.22, .16, top + .02), h=.0065)


def shorts(b, seed=101, end=.565):
    f = _legs(b, .020, end, .0060, seed, .012, .5)
    return [P('bottom', f, (1700, 320, 70, 14), seam=_trouser_lines(end), lo=(-.26, -.22, end - .03), hi=(.26, .24, 1.08), h=.0065), bare_legs(b, end + .12, n=(1300, 260, 50, 10))]


def skirt(b='f', seed=107):
    return [_skirt(b, 1.060, .50, ((.70, .004, .004), (.49, .012, .012)), seed, .008), bare_legs(b, .62, 'tights', (1000, 200, 44, 10), .001)]


def pleated(b='f', seed=109):
    return [_skirt(b, 1.060, .36, ((.70, .030, .030), (.35, .080, .080)), seed, .012, 15, n=(3000, 480, 90, 24)), bare_legs(b, .50, 'skin', (800, 170, 40, 8))]


def legs(b):
    return [bare_legs(b, .72)]


def tights(b='f'):
    return [bare_legs(b, .72, 'tights', grow=.001)]


# ------------------------------------------------------------------ shoes
FB = dict(lo=(-.20, -.26, -.012), hi=(.20, .13, .22), h=.0045)


def _shoe(p, b, grow, sole, heel=0.0, tall=0.0, welt=.004):
    """(upper, sole) of a shoe round the foot."""
    q = mirror(p)
    k = 1.0 if b == 'm' else .93
    r = np.stack([.101 + (q[:, 0] - .101) / k, .02 + (q[:, 1] - .02) / k, q[:, 2]], 1).astype(F)
    up = B.foot(r, grow)
    w, h = B.FOOT(r[:, 1])
    cx = .101 - .010 * smooth(-.05, -.20, r[:, 1])
    rim = oval(r[:, 0] - cx, np.zeros(len(p), F), w + grow + welt, np.full(len(p), .05, F), 2.4)
    rim = smax(np.abs(r[:, 0] - cx) - (w + grow + welt), np.maximum(-.216 - grow - welt - r[:, 1], r[:, 1] - .080 - grow - welt), .02)
    arch = heel * smooth(-.035, -.015, r[:, 1])
    under = np.where(heel > 0, .0, 0)
    bottom = -q[:, 2] + (heel - arch) * 0
    s = np.maximum(np.maximum(rim, q[:, 2] - sole - .004 * smooth(-.15, -.22, r[:, 1])), bottom)
    if heel:
        s = np.maximum(s, -np.maximum(np.maximum(q[:, 2] - heel, r[:, 1] - .022), -.105 - r[:, 1]))
    return up, s, r


def oxford(b):
    up = lambda p: smax(smax(_shoe(p, b, .0045, .012)[0], p[:, 2] - .083 + .25 * np.maximum(0, -(p[:, 1] - .01)) - .2 * np.maximum(0, p[:, 1] - .03), .004), .004 - p[:, 2], .002)
    lines = lambda p: np.where(p[:, 1] < -.03, np.abs(p[:, 1] + .150 + 1.2 * (np.abs(p[:, 0]) - .098) ** 2 / .05) - .001, .03)
    lace = lambda p: np.minimum.reduce([capsule(mirror(p), (.084, y, .080 + (-.052 - y) * -.42), (.118, y - .004, .080 + (-.052 - y) * -.42), .0024) for y in (-.052, -.068, -.084, -.100)])
    return [P('shoe', up, (900, 200, 34, 0), seam=lines, **FB), P('sole', lambda p: _shoe(p, b, .0045, .013, .010)[1], (420, 90, 0, 0), **FB),
            P('shoe', lambda p: smax(leg(mirror(p), LEG[b], .003), np.maximum(p[:, 2] - .16, .05 - p[:, 2]), .004), (160, 40, 0, 0), **FB), P('sole', lace, (120, 0, 0, 0), h=.0024, lo=(-.13, -.12, .05), hi=(.13, -.03, .12))]


def trainer(b):
    up = lambda p: smax(smax(_shoe(p, b, .0085, .02)[0], p[:, 2] - .092 + .22 * np.maximum(0, -(p[:, 1] - .01)) - .25 * np.maximum(0, p[:, 1] - .04), .008), .006 - p[:, 2], .002)
    lines = lambda p: np.where(np.abs(p[:, 1] + .02) < .10, (p[:, 2] - .045) + .35 * (p[:, 1] + .02), .03)
    lace = lambda p: np.minimum.reduce([capsule(mirror(p), (.080, y, .088 + (-.050 - y) * -.44), (.120, y - .005, .088 + (-.050 - y) * -.44), .0034) for y in (-.050, -.068, -.086, -.104)])
    sock = P('sock', lambda p: smax(leg(mirror(p), LEG[b], .004), np.maximum(p[:, 2] - .155, .05 - p[:, 2]), .006), (200, 44, 0, 0), **FB)
    return [P('shoe', up, (900, 200, 34, 0), seam=lines, **FB), P('sock', lambda p: _shoe(p, b, .0085, .026)[1] - .001, (460, 100, 0, 0), **FB), sock, P('sock', lace, (130, 0, 0, 0), h=.0026, lo=(-.13, -.12, .05), hi=(.13, -.03, .12))]


def boot(b, work=False):
    top = .195 if work else .165

    def up(p):
        q = mirror(p)
        d = smin(_shoe(p, b, .0095, .02)[0], smax(leg(q, LEG[b], .013), np.maximum(p[:, 2] - top, .05 - p[:, 2]), .008), .025)
        return smax(d - .0022 * ridge(noise(p, (20, 20, 45), 4)) * bump(p[:, 2], .105, .035), .004 - p[:, 2], .002)
    lines = lambda p: np.where(p[:, 1] < -.10, p[:, 1] + .150, np.where(p[:, 2] > .10, p[:, 2] - top + .02, .03))
    return [P('shoe', up, (1100, 230, 40, 0), seam=lines, **dict(FB, hi=(.20, .13, .23))), P('sole', lambda p: _shoe(p, b, .0095, .026 if work else .022, .010, 0, .005)[1], (440, 96, 0, 0), **FB)]


def sandal(b):
    k = 1.0 if b == 'm' else .93
    foot_ = lambda p: smax(B.foot(np.stack([.101 + (np.abs(p[:, 0]) - .101) / k, .02 + (p[:, 1] - .02) / k, p[:, 2] - .014], 1).astype(F)), .012 - p[:, 2], .002)

    def toes(p):                                          # the toes' gaps
        q = mirror(p)
        g = np.abs(np.sin((q[:, 0] - .060) * np.pi / .0165))
        return foot_(p) + .0040 * np.exp(-(g / .28) ** 2) * smooth(-.165, -.180, p[:, 1])
    strap = lambda p: np.minimum(np.maximum(np.abs(foot_(p) - .002) - .002, np.abs(p[:, 1] + .110 + .1 * (np.abs(p[:, 0]) - .1)) - .016), np.maximum(np.abs(foot_(p) - .002) - .002, np.abs(p[:, 1] - .030 + .35 * (p[:, 2] - .06)) - .006))
    return [P('skin', toes, (900, 180, 34, 0), **FB), P('sole', lambda p: _shoe(p, b, .001, .014)[1], (300, 70, 0, 0), **FB), P('shoe', strap, (320, 60, 0, 0), h=.003, lo=(-.16, -.16, .0), hi=(.16, .11, .14))]


def flat(b='f'):
    skin = P('skin', lambda p: smax(B.foot(np.stack([.101 + (np.abs(p[:, 0]) - .101) / .93, .02 + (p[:, 1] - .02) / .93, p[:, 2] - .004], 1).astype(F)), .012 - p[:, 2], .002), (460, 100, 24, 0), **FB)
    top = lambda p: .046 - .030 * bump(p[:, 1], -.060, .055) + .010 * smooth(.02, .07, p[:, 1])
    up = lambda p: smax(smax(_shoe(p, b, .0050, .01)[0], p[:, 2] - top(p), .002), .004 - p[:, 2], .002)
    return [skin, P('shoe', up, (620, 130, 26, 0), **FB), P('sole', lambda p: _shoe(p, b, .003, .009, 0)[1], (240, 60, 0, 0), **FB)]


# ------------------------------------------------------------------ bags, scarves
def backpack(b, seed=113):
    y = .108 if b == 'm' else .098

    def f(p):
        d = box(p, (0, y + .072, 1.255), (.135, .062, .195), .050)
        d = smin(d, box(p, (0, y + .135, 1.170), (.105, .028, .090), .026), .012)
        return d - .0050 * ridge(noise(p, (11, 11, 11), seed))
    lines = lambda p: np.where(p[:, 1] > y + .1, np.maximum(np.abs(p[:, 0]) - .092, np.abs(p[:, 2] - 1.175) - .070), np.abs(p[:, 1] - y - .07) - .003)

    def straps(p):
        q = mirror(p)
        w = 1.0 if b == 'm' else .9
        line = [(.075 * w, y + .02, 1.42), (.088 * w, .03, 1.492), (.098 * w, -.070, 1.445), (.110 * w, -.122 - (.02 if b == 'f' else 0), 1.33), (.140 * w, -.075, 1.18), (.120 * w, y + .01, 1.10)]
        d = chain(q, line, [.013] * 6, .02)
        T = cloth(b, .030, .7, .95)
        s = tube(p, T)
        s = smin(s, capsule(q, (.03, .020, 1.508), (.165, .012, 1.458), .046), .05)
        return np.maximum(np.maximum(d - .006, s - .015), -(s + .004))
    return [P('accent', f, (1300, 240, 40, 8), lo=(-.17, .06, 1.02), hi=(.17, .32, 1.49), h=.007, seam=lines, k='chest'), P('leather', straps, (700, 130, 0, 0), lo=(-.2, -.2, 1.05), hi=(.2, .2, 1.56), h=.005)]


def tote(b, seed=127):
    """A cloth shopper on the left shoulder."""
    x = .235

    def f(p):
        d = box(p, (x + .015, .02, .985), (.030, .165, .165), .022)
        d = d + .010 * smooth(1.06, 1.15, p[:, 2]) * (np.abs(p[:, 1] - .02) < .2)
        return smax(d, -(box(p, (x + .015, .02, 1.05), (.018, .150, .130), .01)), .004) - .0060 * ridge(noise(p, (9, 9, 9), seed))
    h_ = lambda p: np.minimum(chain(p, [(x + .035, -.07, 1.14), (.205, -.035, 1.36), (.150, .005, 1.505), (.205, .06, 1.36), (x + .035, .11, 1.14)], [.0065] * 5), chain(p, [(x - .005, -.07, 1.14), (.180, -.03, 1.40), (.150, .01, 1.505), (.180, .055, 1.40), (x - .005, .11, 1.14)], [.0065] * 5))
    return [P('accent', f, (900, 170, 30, 6), lo=(.17, -.18, .79), hi=(.33, .22, 1.17), h=.007, kind='spine'), P('accent', h_, (260, 60, 0, 0), lo=(.10, -.12, 1.1), hi=(.30, .16, 1.53), h=.006, kind='chest')]


def crossbody(b, seed=131):
    f = lambda p: smin(box(p, (-.205, -.030, .985), (.034, .095, .065), .018), box(p, (-.222, -.030, 1.005), (.026, .097, .040), .012), .004) - .002 * ridge(noise(p, 14, seed))
    T = cloth(b, .030, .8, .85)

    def strap(p):
        c = (p[:, 0] * .80 - (p[:, 2] - 1.23) * .60)
        s = tube(p, T)
        s = smin(s, capsule(mirror(p), (.03, .020, 1.508), (.150, .012, 1.460), .046), .05)
        return np.maximum(np.maximum(np.maximum(np.abs(c + .01) - .012, s - .008), -(s + .006)), np.maximum(.99 - p[:, 2], p[:, 2] - 1.56))
    return [P('accent', f, (520, 110, 20, 0), lo=(-.28, -.15, .89), hi=(-.15, .09, 1.07), h=.006, kind='hips', seam=lambda p: p[:, 2] - .965), P('accent', strap, (420, 90, 0, 0), lo=(-.26, -.22, .95), hi=(.24, .2, 1.56), h=.0050)]


def briefcase(b):
    """Hangs from the left grip (bone propL)."""
    g = B.GRIP
    f = lambda p: box(p, g + np.array([0, 0, -.205], F), (.040, .190, .140), .018)
    h_ = lambda p: chain(p, [g + np.array([0, -.060, -.070], F), g + np.array([0, -.050, -.004], F), g + np.array([0, .050, -.004], F), g + np.array([0, .060, -.070], F)], [.0085] * 4, .01)
    lines = lambda p: np.maximum(p[:, 2] - g[2] + .175, -.03)
    return [P('leather', f, (420, 90, 20, 6), lo=g - np.array([.06, .22, .37]), hi=g + np.array([.06, .22, -.03]), h=.007, kind='propL', seam=lines), P('leather', h_, (200, 40, 0, 0), lo=g - np.array([.03, .1, .1]), hi=g + np.array([.03, .1, .03]), h=.005, kind='propL')]


def shopper(b):
    """A paper bag from the left grip."""
    g = B.GRIP
    f = lambda p: np.maximum(box(p, g + np.array([0, 0, -.260], F), (.055, .125, .150), .003), -box(p, g + np.array([0, 0, -.235], F), (.051, .121, .150), .002))
    h_ = lambda p: np.minimum.reduce([chain(p, [g + np.array([s, -.050, -.115], F), g + np.array([s * .2, -.030, -.004], F), g + np.array([s * .2, .030, -.004], F), g + np.array([s, .050, -.115], F)], [.0032] * 4) for s in (-.050, .050)])
    return [P('accent', f, (260, 60, 12, 4), lo=g - np.array([.07, .15, .43]), hi=g + np.array([.07, .15, -.09]), h=.006, kind='propL'), P('leather', h_, (160, 0, 0, 0), lo=g - np.array([.07, .08, .13]), hi=g + np.array([.07, .08, .02]), h=.0035, kind='propL')]


def neckscarf(b, seed=137):
    def f(p):
        q = mirror(p)
        d = chain(q, [(0, -.080, 1.482), (.056, -.050, 1.496), (.076, .015, 1.512), (.056, .078, 1.520), (0, .096, 1.520)], [.024, .025, .026, .025, .025], .02)
        T = cloth(b, .036, .8, .95)
        tail = np.maximum(np.maximum(np.abs(p[:, 0] + .040 + .10 * (1.47 - p[:, 2])) - .042, np.abs(tube(p, T) - .004) - .009), np.maximum(np.maximum(1.20 - p[:, 2], p[:, 2] - 1.48), p[:, 1]))
        return smin(d, tail, .02) - .0065 * ridge(noise(p, (18, 18, 30), seed)) * smooth(1.44, 1.47, p[:, 2]) - .0045 * ridge(noise(p, (40, 9, 3), seed)) * smooth(1.47, 1.43, p[:, 2])
    return [P('accent', f, (1300, 240, 40, 6), lo=(-.16, -.22, 1.18), hi=(.13, .15, 1.57), h=.0055, k='chest')]
