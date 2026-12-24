"""hair: hair styles, beards, hats and glasses, grown from the common skull (head.py), in the head's local frame."""
import numpy as np

import head
from head import O, EYE, local, ln2
from sdf import F, bump, capsule, chain, ellipsoid, mirror, noise, ridge, smax, smin, smooth, sphere

_LINE = np.array([(0, .1790), (22, .1800), (42, .1640), (56, .1480), (66, .1180), (76, .0920), (84, .0960), (92, .1290), (112, .1230), (128, .0740), (150, .0500), (180, .0460)])
_RECEDE = np.array([(0, .2100), (22, .2080), (42, .1900), (56, .1600), (66, .1240), (76, .0980), (84, .0980), (92, .1290), (112, .1230), (128, .0740), (150, .0500), (180, .0460)])


def margin(q, line=_LINE):
    """How far inside the hairline a point is (m)."""
    phi = np.degrees(np.arctan2(np.abs(q[:, 0]), -(q[:, 1] - .004)))
    return (q[:, 2] - np.interp(phi, line[:, 0], line[:, 1])).astype(F)


def _skull(q):
    return head.skull(q, dict(wide=1.015))


def _cap(q, thick, m):
    """A coat of hair on the skull: `thick` (m) inside the hairline, under the skin outside it."""
    t = thick * smooth(-.001, .013, m) - .005 * (1 - smooth(-.006, .003, m))
    return _skull(q) - t


def strands(p, amp, s=(420, 160, 90), seed=1):
    return amp * noise(p, s, seed)


def crop(p):
    l = local(p); q = mirror(l)
    top = smooth(.150, .200, q[:, 2])
    return _cap(q, .0045 + .0075 * top, margin(q)) - strands(l, .0012, 330)


def shaved(p):
    l = local(p); q = mirror(l)
    return _cap(q, .0022, margin(q))


def receding(p):
    l = local(p); q = mirror(l)
    side = 1 - smooth(.160, .205, q[:, 2])
    return _cap(q, .0030 + .0085 * side, margin(q, _RECEDE)) - strands(l, .0011, (160, 260, 260))


def parted(p):
    """Short sides, a longer top brushed over from a parting."""
    l = local(p); q = mirror(l)
    top = smooth(.140, .205, q[:, 2])
    x = l[:, 0]
    sweep = smooth(.036, .020, x) * top
    d = _cap(q, .0060 + .0080 * top + .0120 * sweep, margin(q))
    d = smin(d, ellipsoid(l, (-.006, -.062, .2100), (.050, .040, .0200)), .018)
    d = d + .0035 * bump(x, .034, .0028) * top
    return d - .0022 * np.sin(l[:, 1] * 420 + 4 * np.sin(x * 40)) * top * .6 - strands(l, .0016, (90, 330, 150))


def curly(p):
    l = local(p); q = mirror(l)
    top = smooth(.110, .200, q[:, 2])
    n = noise(l, 95, 2)
    return _cap(q, .010 + .020 * top, margin(q)) - .0065 * n - .0025 * noise(l, 240, 3)


def afro(p):
    l = local(p); q = mirror(l)
    m = margin(q)
    d = ellipsoid(l, (0, .020, .158), (.118, .122, .112))
    d = smax(d, -(m + .010), .02)
    return np.minimum(d, _cap(q, .015, m)) - .0045 * noise(l, 150, 2) - .002 * noise(l, 320, 5)


def _curtain(l, q, bottom, thick, back, open_, wave=0.0, seed=1):
    """Hair that hangs: a coat on the skull and, below it, a sheath round the neck open at the face."""
    x, y, z = q.T
    m = margin(q)
    d = _cap(q, thick, m)
    r = np.array([.0775 + thick, .092 + thick], F)
    v = (y - .012)
    k = np.sqrt((x / r[0]) ** 2 + (v / r[1]) ** 2)
    sheath = ln2(x, v) * (1 - 1 / np.maximum(k, .2))
    sheath = np.maximum(sheath, -(sheath + .024 + .06 * smooth(.02, .06, y)))
    edge = np.interp(z, [-.2, .02, .08, .13, .17, .20], np.array([open_ - .004, open_ - .004, open_, open_ + .004, open_ - .020, -.06]))
    sheath = smax(sheath, edge - y, .012)
    sheath = smax(sheath, z - .150, .03)
    low = bottom + back * smooth(-.02, .07, y)
    sheath = smax(sheath, low - z + .006 * noise(l, (60, 60, 1), seed), .012)
    d = smin(d, sheath, .020)
    a = np.arctan2(l[:, 0], l[:, 1])
    w = wave * np.sin(z * 150 + 3 * a) if wave else 0
    on = smooth(.002, .016, np.maximum(m, np.minimum(y - open_, .150 - z)))      # (nothing pressed out through the forehead)
    return d - on * (.0022 * np.sin(a * 46 + 5 * noise(l, 22, seed)) * smooth(.21, .15, z) + strands(l, .0016, (230, 230, 40), seed) + w)


def bob(p):
    l = local(p); q = mirror(l)
    return _curtain(l, q, .012, .016, .010, -.020, 0, 3)


def fringe(p):
    l = local(p); q = mirror(l)
    d = _curtain(l, q, .030, .017, -.004, -.024, 0, 4)
    f = _skull(q) - .010 - .0012 * np.sin(l[:, 0] * 900)
    f = np.maximum(np.maximum(f, -f - .014), np.maximum(.1420 - q[:, 2], np.maximum(q[:, 0] - .058, q[:, 1] + .02)))
    return smin(d, f, .006)


def long(p):
    l = local(p); q = mirror(l)
    return _curtain(l, q, -.055, .015, -.085, -.012, 0, 5)


def wavy(p):
    l = local(p); q = mirror(l)
    return _curtain(l, q, -.050, .021, -.060, -.016, .0042, 6)


def locs(p):
    l = local(p); q = mirror(l)
    a = np.arctan2(l[:, 0], l[:, 1])
    d = _curtain(l, q, -.045, .014, -.050, -.012, 0, 7)
    return d - .0040 * np.abs(np.sin(a * 17 + .8 * np.sin(l[:, 2] * 60))) * smooth(.23, .19, q[:, 2]) + .0020 - .0012 * np.sin(l[:, 2] * 700)


def _drawn(l, q):
    """Hair drawn back tight."""
    return _cap(q, .0075, margin(q)) - .0011 * np.sin(np.arctan2(l[:, 0], l[:, 2] - .12) * 60 + 3 * noise(l, 30, 2)) - strands(l, .0006, (300, 60, 300))


def ponytail(p):
    l = local(p); q = mirror(l)
    d = _drawn(l, q)
    s = l[:, 0]
    t = chain(l, [(0, .098, .172), (0, .128, .166), (.004, .136, .110), (.006, .118, .040), (.004, .104, -.030)], [.012, .017, .024, .021, .006], .02)
    t = t - .0022 * np.sin(s * 700 + 3 * noise(l, 30, 3))
    return smin(d, t, .008)


def bun(p):
    l = local(p); q = mirror(l)
    b = sphere(l, (0, .104, .176), .031)
    b = b - .0028 * np.sin(np.arctan2(l[:, 0], l[:, 2] - .176) * 5 + ln2(l[:, 0], l[:, 2] - .176) * 420)
    return smin(_drawn(l, q), b, .006)


def setwave(p):
    """Short set waves (an older cut)."""
    l = local(p); q = mirror(l)
    top = smooth(.080, .190, q[:, 2])
    d = _cap(q, .014 + .012 * top, margin(q) + .004)
    return d - .0042 * np.sin(l[:, 2] * 210 + 5 * noise(l, 28, 8)) - .0024 * noise(l, 160, 3)


def scarf(p):
    """A headscarf: close round the face, folded over the shoulders."""
    l = local(p); q = mirror(l)
    x, y, z = q.T
    d = _skull(q) - .0125
    d = smin(d, chain(q, [(0, .006, .09), (0, .006, .02), (0, .012, -.060)], [.072, .073, .088], .03), .035)
    d = smin(d, ellipsoid(q, (0, .008, -.085), (.150, .092, .052)), .05)
    face = ln2(x / .0585, (z - .098) / .0790) - 1
    d = smax(d, -np.maximum(face * .058, y + .030), .008)
    f = .0055 * ridge(noise(l, (10, 14, 34), 9)) * smooth(.06, -.02, z) + .0022 * ridge(noise(l, (14, 20, 40), 4)) + .0025 * bump(np.abs(face * .058), .006, .004)
    return smax(d - f, -.118 - z, .012)


# ------------------------------------------------------------------ beards
def _jawhair(p, name, thick, low):
    l = local(p); q = mirror(l)
    x, y, z = q.T
    o = head.opts(name)
    lipd = head.lip_distance(q, o)
    top = np.interp(x, [0, .012, .026, .040, .056, .070], [.0620, .0605, .0600, .0520, .0700, .0980])   # the moustache's top, the cheek's line up to the sideburn
    m = np.minimum(top - z, z - low - .20 * np.maximum(0, y + .05))
    m = np.minimum(m, lipd - .0010)
    m = np.minimum(m, .004 - y)
    cut = np.where((x < .016) & (z > .024) & (z < .0400), np.abs(x) - .009, .02)                           # bare beside the lower lip's tuft
    m = np.minimum(m, np.maximum(cut, .001 - .02 * (x > .016)))
    t = thick * smooth(-.0005, .0060, m) - .003 * (1 - smooth(-.0030, .0005, m))
    return head.head(p, name) - t - .0009 * noise(l, 420, 5) * (m > 0)


def stubble_beard(p):
    return _jawhair(p, 'm1', .0045, -.004)


def full_beard(p):
    l = local(p); q = mirror(l)
    d = _jawhair(p, 'm1', .0100, -.010)
    return smin(d, ellipsoid(q, (0, -.070, .010), (.030, .024, .024)) - .0015 * noise(l, 260, 4), .012)


# ------------------------------------------------------------------ hats and glasses
def cap_dome(p):
    l = local(p); q = mirror(l)
    tilt = q[:, 2] - .150 - .10 * q[:, 1]
    d = _skull(q) - .0175 - .003 * bump(q[:, 2], .185, .03)
    a = np.arctan2(l[:, 0], l[:, 1])
    d = d + .0012 * bump(np.abs(np.sin(a * 3)), 0, .05)
    d = smin(d, sphere(l, (0, .012, .2465), .006), .003)
    return smax(d, -tilt, .004)


def cap_brim(p):
    q = mirror(local(p))
    x, y, z = q.T
    c = .1455 - .30 * x * x / .06 + .22 * (y + .085) - .7 * np.maximum(0, -(y + .11)) ** 2 / .06
    out = np.sqrt((x / .070) ** 2 + ((y + .072) / .088) ** 2) - 1
    return np.maximum(np.maximum(np.abs(z - c) - .0018, out * .070), y + .066)


def beanie(p):
    l = local(p); q = mirror(l)
    a = np.arctan2(l[:, 0], l[:, 1])
    lo = .128 - .10 * q[:, 1] - .010
    d = smin(_skull(q) - .0200, ellipsoid(q, (0, .030, .207), (.062, .066, .048)), .03)
    rib = .0014 * np.abs(np.sin(a * 34))
    fold = .0060 * smooth(lo + .047, lo + .042, q[:, 2])
    return smax(d - rib - fold, lo - q[:, 2], .006)


def sunhat(p):
    l = local(p); q = mirror(l)
    x, y, z = q.T
    lo = .158 - .06 * y
    d = smax(_skull(q) - .0250 - .004 * bump(z, .215, .02), lo - .004 - z, .006)
    r = ln2(x, y - .010)
    b = np.maximum(np.abs(z - lo + .10 * np.maximum(0, r - .10) - .006 * np.sin(np.arctan2(l[:, 0], l[:, 1]) * 3)) - .0020, r - .190)
    return smin(d, b, .008)


def sunhat_band(p):
    q = mirror(local(p))
    lo = .158 - .06 * q[:, 1]
    d = _skull(q) - .0275
    return np.maximum(np.maximum(d, -(d + .006)), np.abs(q[:, 2] - lo - .013) - .010)


def helmet(p):
    """A hard hat: a shell with three ribs, a short peak in front and a rim all round."""
    l = local(p); q = mirror(l)
    x, y, z = q.T
    lo = .152 - .05 * y
    d = ellipsoid(q, (0, .008, .158), (.105, .130, .112))
    d = d - .0045 * bump(x, 0, .012) * smooth(.20, .23, z) - .0030 * bump(x, .040, .008) * smooth(.19, .22, z)
    d = smax(d, lo - z, .003)
    r = np.sqrt((x / .112) ** 2 + ((y - np.where(y < 0, -.002, .008)) / np.where(y < 0, .166, .140)) ** 2) - 1
    rim = np.maximum(np.abs(z - lo + .12 * np.maximum(0, -y - .10)) - .0025, r * .112)
    return smin(d, rim, .006)


def glasses(p):
    q = mirror(local(p))
    c = (EYE[0] + .001, -.1030, EYE[2] - .002)
    x, y, z = q[:, 0] - c[0], q[:, 1] - c[1] - .30 * np.maximum(0, q[:, 0] - c[0]), q[:, 2] - c[2]
    ring = ln2((np.abs(x) ** 3 / .0215 ** 3 + np.abs(z) ** 3 / .0175 ** 3) ** (1 / 3) * .0190 - .0190, y) - .0014
    br = capsule(q, (0, -.1045, c[2] + .006), (.0110, -.1035, c[2] + .006), .0013)
    arm = chain(q, [(.0545, -.0950, c[2] + .006), (.0775, -.0560, c[2] + .006), (.0800, .006, c[2] + .004)], [.0014, .0014, .0016])
    return np.minimum(np.minimum(ring, br), arm)


def lenses(p):
    q = mirror(local(p))
    c = (EYE[0] + .001, -.1030, EYE[2] - .002)
    x, y, z = q[:, 0] - c[0], q[:, 1] - c[1] - .30 * np.maximum(0, q[:, 0] - c[0]), q[:, 2] - c[2]
    k = (np.abs(x) ** 3 / .0215 ** 3 + np.abs(z) ** 3 / .0175 ** 3) ** (1 / 3) * .0190 - .0190
    return np.maximum(k, np.abs(y) - .0008)
