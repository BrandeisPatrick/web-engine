"""Plan-and-section helpers the New York and Miami sets share (newyork.py, miami.py), on mesh.Mesh and the map
records of models.py. A building is a list of parts: (outward ring local to the origin, top) where top(p) is the
height of the part's roof over plan point p: flat (a number) or a skillion, a plane that falls from the part's side
nearest a centre to its far side (the map gives a tapering face as a skillion: `rh` is how far it falls).
"""
import math

from mesh import SKIRT, outward, simplify, tile, cells
from models import edges, inside, local, records


def part(b, origin, centre=(0.0, 0.0), tol=0.0):
    """A map record as {ring, h, lo (where it starts: mh), top (fn of a plan point), m}; a skillion falls by rh from
    the edge nearest the centre outwards."""
    ring = outward(local(b['p'], origin))
    if tol:
        ring = outward(simplify(ring, tol))
    h, rh, lo = float(b['h']), float(b.get('rh') or 0.0), float(b.get('mh') or 0.0)
    top = lambda p, h=h: h
    if b.get('r') == 'skillion' and rh > 0.5:
        c = (sum(p[0] for p in ring) / len(ring), sum(p[1] for p in ring) / len(ring))
        d = (c[0] - centre[0], c[1] - centre[1])
        L = math.hypot(*d) or 1.0
        d = (d[0] / L, d[1] / L)
        s = [p[0] * d[0] + p[1] * d[1] for p in ring]
        s0, s1 = min(s), max(s)
        fall = min(rh, h - lo - 1.0)
        top = lambda p, h=h, s0=s0, s1=s1, d=d, fall=fall: h - fall * ((p[0] * d[0] + p[1] * d[1]) - s0) / ((s1 - s0) or 1.0)
    return dict(ring=ring, h=h, lo=lo, top=top, m=b.get('m'), r=b.get('r'))


def parts(names, origin, pred=lambda b: True, centre=(0.0, 0.0), tol=0.0):
    return [part(b, origin, centre, tol) for b in records(names) if pred(b)]


def up_poly(m, pts, mat):
    """A flat face that looks up whatever order its corners come in."""
    n = sum((a[2] - b[2]) * (a[0] + b[0]) for a, b in zip(pts, pts[1:] + pts[:1]))   # Newell's y
    m.poly(pts if n > 0 else pts[::-1], mat)


def side(m, a, b, y0a, y0b, y1a, y1b, mat, fit=True):
    """An upright wall piece over the plan edge a -> b, bottom y0a..y0b, top y1a..y1b (a sloped top is fine); u
    along the edge (a whole number of bays with fit), v the height."""
    L = math.dist(a, b)
    if L < 1e-6:
        return
    tu, tv = tile(mat)
    if fit:
        cx = cells(mat)[0]
        tu = L / max(1, round(L / (tu / cx))) * cx
    pts = [(a[0], y0a, a[1]), (b[0], y0b, b[1]), (b[0], y1b, b[1]), (a[0], y1a, a[1])]
    uvs = [(0.0, y0a / tv), (L / tu, y0b / tv), (L / tu, y1b / tv), (0.0, y1a / tv)]
    if abs(y1a - y0a) < 1e-3:
        pts, uvs = pts[1:], uvs[1:]
    elif abs(y1b - y0b) < 1e-3:
        pts, uvs = pts[:2] + pts[3:], uvs[:2] + uvs[3:]
    m.face(pts, mat, uvs)


def massing(m, P, mat_of, lobby=None, skirt=SKIRT, skip=lambda part, a, b: False):
    """Walls of the parts that stand on the ground (lo 0) side by side, without the faces another part hides: an
    edge a part at least as high holds is left to it, an edge's foot starts at what stands outside it. mat_of(part,
    y0, y1) -> material, or a list [(y_end, material), ...] from the bottom up. Caps every part's top (flat: Roof,
    sloped: the wall's material). Parts that start in the air (lo > 0) get their walls and a soffit. skirt: how deep
    the walls run below the ground; skip(part, a, b): edges left open, for a front the model builds itself."""
    for i, q in enumerate(P):
        for e in edges(q['ring']):
            a, b, L, mid, o = e
            if skip(q, a, b):
                continue
            pin = (mid[0] - o[0] * 0.3, mid[1] - o[1] * 0.3)
            hi = q['top'](mid)
            if any(j != i and r['lo'] <= q['lo'] + 0.1 and inside(pin, r['ring']) and (r['top'](mid) > hi + 0.05 or (abs(r['top'](mid) - hi) <= 0.05 and j < i))
                   for j, r in enumerate(P)):
                continue
            y0 = q['lo'] if q['lo'] > 0 else skirt
            low = 1e9
            for f in (1 / 6, 1 / 2, 5 / 6):
                p = (a[0] + (b[0] - a[0]) * f + o[0] * 0.3, a[1] + (b[1] - a[1]) * f + o[1] * 0.3)
                low = min(low, max((r['top'](p) for j, r in enumerate(P) if j != i and r['lo'] <= max(0.0, y0) + 0.1 and inside(p, r['ring'])), default=y0))
            y0 = max(y0, low)
            ta, tb = q['top'](a), q['top'](b)
            if max(ta, tb) < y0 + 0.05:
                continue
            ta, tb = max(ta, y0), max(tb, y0)
            bands = mat_of(q, y0, max(ta, tb))
            if isinstance(bands, str):
                bands = [(1e9, bands)]
            ya = yb = y0
            for y_end, mt in bands:
                if y_end <= y0:
                    continue
                ea, eb = min(ta, y_end), min(tb, y_end)
                if max(ea, eb) > max(ya, yb) + 0.01:
                    side(m, a, b, ya, yb, max(ea, ya), max(eb, yb), mt)
                ya, yb = max(ya, ea), max(yb, eb)
                if ya >= ta - 0.01 and yb >= tb - 0.01:
                    break
        top_mat = mat_of(q, q['h'], q['h'])
        top_mat = top_mat if isinstance(top_mat, str) else top_mat[-1][1]
        if q['r'] == 'skillion':
            up_poly(m, [(p[0], q['top'](p), p[1]) for p in q['ring']], top_mat)
        else:
            m.cap(q['ring'], q['h'], 'Roof')
        if q['lo'] > 0:
            m.cap(q['ring'], q['lo'], top_mat, up=False)


def loft(m, A, ya, B, yb, mat):
    """Faces between two outward rings of the same length at heights ya (below) and yb: a taper. u along ring A."""
    tu, tv = tile(mat)
    s = 0.0
    for k in range(len(A)):
        a0, a1, b0, b1 = A[k], A[(k + 1) % len(A)], B[k], B[(k + 1) % len(B)]
        L = math.dist(a0, a1)
        slant = math.hypot(math.dist(((a0[0] + a1[0]) / 2, (a0[1] + a1[1]) / 2), ((b0[0] + b1[0]) / 2, (b0[1] + b1[1]) / 2)), yb - ya)
        Lb = math.dist(b0, b1)
        off = (L - Lb) / 2
        m.face([(a0[0], ya, a0[1]), (a1[0], ya, a1[1]), (b1[0], yb, b1[1]), (b0[0], yb, b0[1])], mat,
               [(s / tu, ya / tv), ((s + L) / tu, ya / tv), ((s + off + Lb) / tu, (ya + slant) / tv), ((s + off) / tu, (ya + slant) / tv)])
        s += L


def scaled(ring, k, c=None):
    c = c or (sum(p[0] for p in ring) / len(ring), sum(p[1] for p in ring) / len(ring))
    return [(c[0] + (p[0] - c[0]) * k, c[1] + (p[1] - c[1]) * k) for p in ring]


def far_taper(m, pts, y0, y1, k, apex, mat, top_mat='Roof'):
    """The far level of a tapering tower: the hull of pts from y0 to y1, shrinking by k, then (apex = height) a
    pyramid on its top, else a flat roof."""
    from mesh import hull
    A = outward(hull(pts))
    B = scaled(A, k)
    m.wall(A, SKIRT, y0, mat, fit=True)
    loft(m, A, y0, B, y1, mat)
    if apex:
        c = (sum(p[0] for p in B) / len(B), sum(p[1] for p in B) / len(B))
        for a, b in zip(B, B[1:] + B[:1]):
            up_poly(m, [(a[0], y1, a[1]), (b[0], y1, b[1]), (c[0], apex, c[1])], top_mat)
    else:
        m.cap(B, y1, top_mat)
    return B


def spire(m, c, y0, y1, r0, segs, mat, rings=(), beacon=None):
    """A mast from y0 to its tip at y1, r0 at the foot; rings: heights of platforms (near); beacon: a lit tip."""
    tip = y1 - (1.2 if beacon else 0.0)
    m.lathe([(r0, y0), (r0 * 0.7, y0 + (tip - y0) * 0.45), (r0 * 0.35, y0 + (tip - y0) * 0.85), (0.0, tip)], c, segs, mat, smooth=False)
    for y in rings:
        m.lathe([(r0 * 0.5, y), (r0 * 1.6, y), (r0 * 1.6, y + 0.6), (r0 * 0.5, y + 0.6)], c, segs, mat, close_top=False)
    if beacon:
        m.lathe([(0.0, tip - 0.6), (0.45, tip - 0.3), (0.45, y1 - 0.3), (0.0, y1)], c, max(4, segs // 2), beacon, smooth=False)


def fins(m, e, y0, y1, pitch, w, d, mat, corners=False):
    """Upright fins w wide standing d proud of the edge, about `pitch` apart (not on the corners unless asked)."""
    a, b, L, mid, o = e
    n = max(1, round(L / pitch))
    ex, ez = (b[0] - a[0]) / L, (b[1] - a[1]) / L
    for k in range(0 if corners else 1, n + 1 if corners else n):
        s = k * L / n
        s0, s1 = max(0.0, s - w / 2), min(L, s + w / 2)
        P = lambda s, dd, y: (a[0] + ex * s + o[0] * dd, y, a[1] + ez * s + o[1] * dd)
        m.poly([P(s0, d, y0), P(s1, d, y0), P(s1, d, y1), P(s0, d, y1)], mat)
        with m.shaded(0.8):
            m.poly([P(s0, 0, y0), P(s0, d, y0), P(s0, d, y1), P(s0, 0, y1)], mat)
            m.poly([P(s1, d, y0), P(s1, 0, y0), P(s1, 0, y1), P(s1, d, y1)], mat)
        m.poly([P(s0, d, y1), P(s1, d, y1), P(s1, 0, y1), P(s0, 0, y1)], mat)


def panel(m, e, s0, s1, y0, y1, d, mat, sides=True):
    """A flat board d proud of the edge e from s0 to s1 metres along it, y0 to y1 (a screen, a sign-free panel)."""
    a, b, L, mid, o = e
    ex, ez = (b[0] - a[0]) / L, (b[1] - a[1]) / L
    P = lambda s, dd, y: (a[0] + ex * s + o[0] * dd, y, a[1] + ez * s + o[1] * dd)
    m.poly([P(s0, d, y0), P(s1, d, y0), P(s1, d, y1), P(s0, d, y1)], mat)
    if sides:
        with m.shaded(0.6):
            m.poly([P(s0, 0, y0), P(s0, d, y0), P(s0, d, y1), P(s0, 0, y1)], 'SteelBlack')
            m.poly([P(s1, d, y0), P(s1, 0, y0), P(s1, 0, y1), P(s1, d, y1)], 'SteelBlack')
            m.poly([P(s0, d, y1), P(s1, d, y1), P(s1, 0, y1), P(s0, 0, y1)], 'SteelBlack')


def facing(m, pts, n, mat):
    """A flat face that looks along the horizontal n whatever order its corners come in."""
    a = [pts[1][i] - pts[0][i] for i in range(3)]
    b = [pts[2][i] - pts[0][i] for i in range(3)]
    cr = (a[1] * b[2] - a[2] * b[1], a[0] * b[1] - a[1] * b[0])        # x and z of (b - a) x (c - a)
    m.poly(pts if cr[0] * n[0] + cr[1] * n[1] > 0 else pts[::-1], mat)
