"""parts: every part of the kit by name, and a part's pieces turned into meshes at four levels.

A part's level is one mesh: position, normal, up to four bones and weights, and a colour of four bytes that is no colour:
  r  shade: how open the point is (1 open, 0.3 deep in a fold), baked from the field
  g  slot * 8: which of the person's colours the triangle takes (SLOTS)
  b  the build weight (body.build): how far a fuller build pushes it out; on the face (slot 'face'): the blush
  a  metres to the nearest seam, 0.5 + d / 0.06; on the face: to the edge of the lips; the shader draws a crisp line of it
"""
import hashlib
import os
import pickle

import numpy as np

import body as B
import carried
import clothes as C
import hair as H
import head
import sdf
from sdf import F

HERE = os.path.dirname(os.path.abspath(__file__))
SLOTS = ['skin', 'face', 'hair', 'top', 'top2', 'bottom', 'shoe', 'accent', 'iris', 'white', 'dark', 'sole', 'leather', 'metal', 'button', 'hivis', 'reflect', 'sock', 'tights', 'screen']
SI = {n: i for i, n in enumerate(SLOTS)}
LEVELS = ('near', 'mid', 'low', 'far')


# ------------------------------------------------------------------ heads, hands, hair
def _head(name):
    box = dict(lo=(-.105, -.140, 1.445), hi=(.105, .120, 1.800))
    d = lambda p: head.lip_distance(sdf.mirror(head.local(p)), head.opts(name))

    def keep(v):
        q = sdf.mirror(head.local(v))
        x, y, z = q.T
        eye = (np.abs(x - .031) < .020) & (np.abs(z - .1125) < .012)
        lip = (x < .031) & (z > .032) & (z < .056)
        nose = (x < .022) & (z > .058) & (z < .084)
        return np.where(y < -.050, np.where(eye | lip, 1.0, np.where(nose, .9, .45 * ((z > .010) & (z < .140)))), .5 * (x > .069))
    fine = dict(lo=(-.062, -.125, 1.640), hi=(.062, -.040, 1.705), h=.0008, kind='head')
    return [dict(slot='face', f=lambda p: head.head(p, name), h=.0019, n=(3600, 600, 100, 14), seam=d, b=lambda p: head.blush(p, name), weight=keep, kind='head', ao=(.004, .010, .024), **box),
            dict(slot='hair', f=lambda p: head.brows(p, name), n=(190, 40, 0, 0), **fine), dict(slot='dark', f=lambda p: head.lashes(p, name), n=(220, 0, 0, 0), **fine),
            dict(eyes=name, kind='head')]


def _hair(fn, n, h=.0036, slot='hair', lo=(-.17, -.20, 1.40), hi=(.17, .20, 1.86), kind='head', **k):
    return dict(slot=slot, f=fn, n=n, h=h, lo=lo, hi=hi, kind=kind, ao=(.006, .014, .030), **k)


def _hands(b):
    f = lambda p: sdf.smax(B.hand(sdf.mirror(p), b), B.UPPER + B.FORE - .012 - B.arm_frame(sdf.mirror(p))[0], .003)
    s = 1.0 if b == 'm' else .92
    box = dict(lo=(-.66, -.09, .72), hi=(.66, .08, 1.05), h=.0026)
    return [dict(slot='skin', f=f, n=(1500, 260, 44, 0), b=lambda p: np.zeros(len(p), F), seam=lambda p: .02 - .03 * B.nails(sdf.mirror(p), s), ao=(.004, .010, .02), **box)]


HATN = (900, 170, 34, 10)
HAIRN = (1300, 240, 46, 12)
PARTS = {}
for _n in head.FACES:
    PARTS['head_' + _n] = lambda n=_n: _head(n)
for _b in 'mf':
    PARTS['hands_' + _b] = lambda b=_b: _hands(b)
for _n, _f, _k in (('crop', H.crop, HAIRN), ('shaved', H.shaved, (700, 150, 40, 10)), ('receding', H.receding, HAIRN), ('parted', H.parted, HAIRN), ('curly', H.curly, (1700, 300, 50, 12)),
                   ('afro', H.afro, (1800, 300, 52, 14)), ('bob', H.bob, (1700, 300, 50, 14)), ('fringe', H.fringe, (1700, 300, 50, 14)), ('long', H.long, (1900, 320, 54, 16)),
                   ('wavy', H.wavy, (2100, 340, 54, 16)), ('locs', H.locs, (2300, 340, 54, 16)), ('ponytail', H.ponytail, (1700, 300, 50, 14)), ('bun', H.bun, (1600, 280, 48, 14)), ('setwave', H.setwave, (1700, 300, 50, 12))):
    PARTS['hair_' + _n] = lambda f=_f, k=_k: [_hair(f, k)]
PARTS['hair_scarf'] = lambda: [_hair(H.scarf, (2400, 420, 70, 18), slot='accent', h=.0042)]
PARTS['beard_short'] = lambda: [_hair(H.stubble_beard, (900, 160, 24, 0), h=.0026, hi=(.10, .03, 1.68), lo=(-.10, -.14, 1.50))]
PARTS['beard_full'] = lambda: [_hair(H.full_beard, (1100, 200, 28, 0), h=.0028, hi=(.10, .03, 1.68), lo=(-.10, -.14, 1.48))]
PARTS['hat_cap'] = lambda: [_hair(H.cap_dome, (800, 160, 30, 8), slot='accent'), _hair(H.cap_brim, (360, 80, 14, 4), slot='accent', h=.0022, lo=(-.09, -.19, 1.62), hi=(.09, -.04, 1.76))]
PARTS['hat_beanie'] = lambda: [_hair(H.beanie, (1500, 220, 34, 10), slot='accent')]
PARTS['hat_sun'] = lambda: [_hair(H.sunhat, (1300, 260, 50, 16), slot='accent', h=.004, lo=(-.24, -.24, 1.6), hi=(.24, .24, 1.86)), _hair(H.sunhat_band, (260, 60, 0, 0), slot='leather', h=.004)]
PARTS['hat_helmet'] = lambda: [_hair(H.helmet, (1500, 280, 50, 14), slot='accent', h=.004, lo=(-.16, -.22, 1.6), hi=(.16, .20, 1.86))]
PARTS['glasses'] = lambda: [_hair(H.glasses, (520, 90, 0, 0), slot='dark', h=.0017, lo=(-.09, -.12, 1.62), hi=(.09, .03, 1.70))]
PARTS['sunglasses'] = lambda: PARTS['glasses']() + [_hair(H.lenses, (160, 40, 12, 0), slot='dark', h=.0016, lo=(-.07, -.12, 1.62), hi=(.07, -.08, 1.70))]
for _b in 'mf':
    for _n in ('tee', 'tank', 'shirt', 'sweater', 'hoodie', 'suit', 'coat', 'puffer', 'bomber', 'vest', 'trousers', 'jeans', 'joggers', 'cargo', 'shorts', 'oxford', 'trainer', 'boot', 'sandal', 'backpack', 'tote', 'crossbody',
               'neckscarf'):
        PARTS[f'{_n}_{_b}'] = lambda n=_n, b=_b: getattr(C, n)(b)
for _n in ('dress', 'maxidress', 'leggings', 'skirt', 'pleated', 'legs', 'tights', 'flat'):
    PARTS[_n + '_f'] = lambda n=_n: getattr(C, n)('f')
PARTS['polo_m'] = lambda: C.shirt('m', False, False, 13)
PARTS['shirtout_m'] = lambda: C.shirt('m', True, False, 15)
PARTS['blouse_f'] = lambda: C.shirt('f', True, False, 19)
PARTS['briefcase'] = lambda: C.briefcase('m')
PARTS['shopper'] = lambda: C.shopper('m')
PARTS['workboot_m'] = lambda: C.boot('m', True)
PARTS['workboot_f'] = lambda: C.boot('f', True)
for _n in ('phone', 'cup', 'umbrella', 'stroller', 'dog'):
    PARTS[_n] = lambda n=_n: getattr(carried, n)('m')


def body_of(name):
    return 'f' if name.endswith('_f') else 'm'


# ------------------------------------------------------------------ building
def shade(f, v, n, reach):
    """How open each point is: the field sampled out along the normal (1 open .. 0)."""
    occ = np.zeros(len(v), F)
    for d, w in zip(reach, (.45, .35, .30)):
        occ += w * np.clip((d - f((v + n * d).astype(F))) / d, 0, 1)
    return np.clip(1 - occ, 0, 1)


def _weights(piece, v, name):
    if piece.get('k') == 'dog':
        return carried.dog_weights(v)
    kind = piece.get('kind') or piece.get('k') or 'body'
    return B.weights(v, body_of(name), kind)


def _eyes(name, i):
    """The eyeballs at a level (near: iris and pupil turned finely)."""
    if i > 1:
        return None
    rings = [(0, .17, 'dark'), (.17, .47, 'iris'), (.47, 1.45, 'white')] if i == 0 else [(0, .42, 'dark'), (.42, 1.3, 'white')]
    V, T, S, N = head.eyeballs(name, rings, 14 if i == 0 else 6)
    return V, T, N, np.array([SI[s] for s in S])


def build(name):
    """name -> [level: dict(v, t, n, col, w) or None]."""
    out = [[] for _ in LEVELS]
    for pc in PARTS[name]():
        if 'eyes' in pc:
            for i in range(4):
                e = _eyes(pc['eyes'], i)
                if e:
                    V, T, N, S = e
                    col = np.stack([np.where(S == SI['white'], .80, 1.0), S * 8 / 255, np.zeros(len(V)), np.ones(len(V))], 1)
                    out[i].append((V, T, N, col, _weights(pc, V, name)))
            continue
        if 'raw' in pc:                                   # a sheet made of its own grid (the umbrella's canopy)
            for i in range(4):
                v, t, n = (np.asarray(x) for x in pc['raw'](i))
                out[i].append((v.astype(F), t, n.astype(F), np.stack([np.ones(len(v)), np.full(len(v), SI[pc['slot']] * 8 / 255), np.zeros(len(v)), np.ones(len(v))], 1), _weights(pc, v, name)))
            continue
        f, slot = pc['f'], pc['slot']
        lv = sdf.levels(f, pc['lo'], pc['hi'], pc['h'], pc['n'], pc.get('weight'))
        for i, m in enumerate(lv):
            if m is None or not len(m[1]):
                continue
            v, t, n = m
            r = shade(f, v, n, pc.get('ao') or ((.012, .030, .070) if i < 2 else (.03, .07, .12)))
            b = pc['b'](v) if pc.get('b') else (B.build(v) if (pc.get('kind') in (None, 'loose', 'hips', 'body') and pc.get('k') is None) else np.zeros(len(v), F))
            s = pc['seam'](v) if pc.get('seam') else np.full(len(v), .03, F)
            a = np.clip(.5 + s / .06, 0, 1)
            if i > 1 and slot != 'hivis':
                a = np.ones(len(v))
            out[i].append((v, t, n, np.stack([r, np.full(len(v), SI[slot] * 8 / 255), np.clip(b, 0, 1), a], 1), _weights(pc, v, name)))
    levels = []
    for L in out:
        if not L:
            levels.append(None)
            continue
        off = np.cumsum([0] + [len(x[0]) for x in L[:-1]])
        levels.append(dict(v=np.concatenate([x[0] for x in L]), t=np.concatenate([x[1] + o for x, o in zip(L, off)]), n=np.concatenate([x[2] for x in L]),
                           col=np.concatenate([x[3] for x in L]).astype(F), w=np.concatenate([x[4] for x in L]).astype(F)))
    return levels


_SRC = None


def source():
    global _SRC
    if _SRC is None:
        h = hashlib.sha1()
        for f in ('sdf.py', 'body.py', 'head.py', 'hair.py', 'clothes.py', 'carried.py', 'parts.py'):
            h.update(open(os.path.join(HERE, f), 'rb').read())
        _SRC = h.hexdigest()[:12]
    return _SRC


def cached(name, folder):
    """build(name), kept in folder until a source file changes."""
    os.makedirs(folder, exist_ok=True)
    p = os.path.join(folder, f'{name}-{source()}.pkl')
    if os.path.exists(p):
        return pickle.load(open(p, 'rb'))
    lv = build(name)
    for old in os.listdir(folder):
        if old.startswith(name + '-'):
            os.remove(os.path.join(folder, old))
    pickle.dump(lv, open(p, 'wb'))
    return lv


if __name__ == '__main__':                                # one worker: python parts.py <folder> <name> ...
    import sys
    import time
    for nm in sys.argv[2:]:
        t0 = time.time()
        r = cached(nm, sys.argv[1])
        print(nm, [len(x['t']) if x else 0 for x in r], f'{time.time() - t0:.1f}s', flush=True)
