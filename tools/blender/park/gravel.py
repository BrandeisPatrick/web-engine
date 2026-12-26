"""gravel: a tile of plain gravel for a park path, sewn together from the stony parts of a photographed ground.

  python tools/blender/park/gravel.py      (numpy, Pillow; no Blender)

The source (samples/public/miami/roadside/coral_gravel_*.jpg, Poly Haven, CC0) has crusts of pale bare rock between its
stones: on a narrow path they read as stains and give the repeat away. Image quilting (Efros and Freeman 2001): square blocks
without any crust are laid over a torus, each chosen to agree with what is already there, and joined along the seam where the
two differ least. The normal map is cut and sewn with the colour, so the relief stays on its stones.
Writes samples/public/park/gravel_diff.webp and gravel_nor.webp (1024 px, 1.6 m).
"""
import os

import numpy as np
from PIL import Image, ImageFilter

REPO = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', '..'))
SRC, OUT = os.path.join(REPO, 'samples/public/miami/roadside'), os.path.join(REPO, 'samples/public/park')
N, STEP, LAP, TRIES = 1024, 128, 40, 500
B = STEP + LAP
rng = np.random.default_rng(11)


def crust(img):
    """Where the photograph shows bare rock (and a little round it): pale once the stones are blurred away."""
    low = np.asarray(img.convert('L').filter(ImageFilter.GaussianBlur(9)), np.float32)
    return low > np.median(low) + 14


def mean(a):
    """The mean of `a` over every B x B block, by its corner."""
    s = np.pad(np.cumsum(np.cumsum(a, 0, dtype=np.float64), 1), ((1, 0), (1, 0)))
    return (s[B:, B:] - s[:-B, B:] - s[B:, :-B] + s[:-B, :-B]) / B ** 2


def seam(e):
    """The cheapest path down a strip of differences e[y, x]: its x on every row."""
    c = e.copy()
    for y in range(1, len(c)):
        p = np.pad(c[y - 1], 1, constant_values=np.inf)
        c[y] += np.minimum(np.minimum(p[:-2], p[1:-1]), p[2:])
    x = [int(np.argmin(c[-1]))]
    for y in range(len(c) - 2, -1, -1):
        a, b = max(0, x[-1] - 1), min(c.shape[1], x[-1] + 2)
        x.append(a + int(np.argmin(c[y, a:b])))
    return np.array(x[::-1])


def feather(cut, w):
    """A strip's weights for the new block: 0 before the seam, 1 after it, over about two pixels."""
    return np.clip((np.arange(w)[None, :] - cut[:, None]) / 2.0 + 0.5, 0, 1)


def main():
    img = Image.open(os.path.join(SRC, 'coral_gravel_diff.jpg')).convert('RGB')
    diff, nor = np.asarray(img, np.float32), np.asarray(Image.open(os.path.join(SRC, 'coral_gravel_nor_gl.jpg')).convert('RGB').resize(img.size, Image.LANCZOS), np.float32)
    # the photograph's broad light and dark, taken out: blocks from anywhere match in tone
    low = np.asarray(img.filter(ImageFilter.GaussianBlur(40)), np.float32)
    flat = diff * (np.median(low, (0, 1)) / np.maximum(low, 1)) ** 0.85
    src = np.concatenate([flat, nor], -1)
    bad = crust(img)
    grey = np.asarray(img.convert('L'), np.float32)
    share, stones = mean(bad), mean((grey - np.asarray(img.convert('L').filter(ImageFilter.GaussianBlur(4)), np.float32)) ** 2 * ~bad)
    ok = share <= 0.012
    spots = np.argwhere(ok & (stones >= np.quantile(stones[ok], 0.35)))                    # (the smooth earth between the stones, seldom)
    print(f'{bad.mean():.0%} bare rock; {len(spots)} places for a stony block without it')
    used = np.zeros(len(spots))
    out, done = np.zeros((N, N, 6), np.float32), np.zeros((N, N), bool)
    ring = lambda a: np.arange(a, a + B) % N
    for by in range(0, N, STEP):
        for bx in range(0, N, STEP):
            ix = np.ix_(ring(by), ring(bx))
            old, have = out[ix], done[ix]
            free = np.flatnonzero(used == used.min()) if (used == used.min()).sum() > 200 else np.arange(len(spots))
            pick = spots[rng.choice(free, min(TRIES, len(free)), replace=False)]
            cost = np.array([(((src[y:y + B, x:x + B, :3] - old[..., :3]) ** 2).sum(-1) * have).sum() for y, x in pick]) if have.any() else rng.random(len(pick))
            y, x = pick[rng.choice(np.argsort(cost)[:6])]
            used[(np.abs(spots - (y, x)) < 44).all(1)] += 1                               # (no stone twice while there are others)
            new = src[y:y + B, x:x + B]
            e = ((new[..., :3] - old[..., :3]) ** 2).sum(-1)
            w = np.ones((B, B), np.float32)
            if have[B // 2, 2]: w[:, :LAP] *= feather(seam(e[:, :LAP]), LAP)
            if have[2, B // 2]: w[:LAP] *= feather(seam(e[:LAP].T), LAP).T
            if have[B // 2, B - 2]: w[:, STEP:] *= 1 - feather(seam(e[:, STEP:]), LAP)      # (the tile's own other edge)
            if have[B - 2, B // 2]: w[STEP:] *= 1 - feather(seam(e[STEP:].T), LAP).T
            w = np.where(have, w, 1)[..., None]
            out[ix] = old * (1 - w) + new * w
            done[ix] = True
    n = out[..., 3:] / 127.5 - 1
    n /= np.linalg.norm(n, axis=-1, keepdims=True)
    for name, a, q in (('diff', out[..., :3], 80), ('nor', n * 127.5 + 127.5, 82)):
        p = os.path.join(OUT, f'gravel_{name}.webp')
        Image.fromarray(np.clip(a + 0.5, 0, 255).astype(np.uint8)).save(p, quality=q, method=6)
        print(p, os.path.getsize(p))


if __name__ == '__main__':
    main()
