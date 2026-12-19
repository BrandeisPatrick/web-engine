# how far the tower's geometry stands outside the colliders (the claimed map records' outlines, each to its map
# height), by height band; and four probe points. Plain Python (Blender's interpreter).
import os
import sys, math
R = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'blender'))
sys.path[:0] = [R + '/landmarks', R, R + '/roadside']
import models
mod = models.use('atlanta')
O = mod.ORIGINS['tower-twin']
recs = [([(x - O[0], z - O[1]) for x, z in b['p']], b['h']) for b in models.records('191 Peachtree Tower')]
def seg_d(p, a, b):
    vx, vz = b[0] - a[0], b[1] - a[1]
    t = max(0.0, min(1.0, ((p[0] - a[0]) * vx + (p[1] - a[1]) * vz) / (vx * vx + vz * vz or 1)))
    return math.hypot(p[0] - a[0] - vx * t, p[1] - a[1] - vz * t)
def outside(p, y):
    """Distance of the ground point outside every collider that reaches height y (0: inside one)."""
    best = 1e9
    for ring, h in recs:
        if y > h:
            continue
        if models.inside(p, ring):
            return 0.0
        best = min(best, min(seg_d(p, a, b) for a, b in zip(ring, ring[1:] + ring[:1])))
    return best
for lod in sys.argv[1:] or ['detail', 'near']:
    m = mod.LANDMARKS['tower-twin']['build'](lod)
    bands = {(0, 0.6): 0, (0.6, 2.2): 0, (2.2, 4.5): 0, (4.5, 10.6): 0}
    worst = {}
    for x, y, z in m.verts:
        for (y0, y1) in bands:
            if y0 <= y < y1:
                d = outside((x, z), y)
                if d > bands[(y0, y1)]:
                    bands[(y0, y1)], worst[(y0, y1)] = d, (round(x + O[0], 2), round(y, 2), round(z + O[1], 2))
    print(lod, {f'{a}-{b} m': (round(d, 2), worst.get((a, b))) for (a, b), d in bands.items()})
for name, p in (('porch, 2 m inside the arch', (286.5, 177.3)), ('forecourt between the wings', (283.0, 177.3)), ('loggia, behind the piers', (389.0, 178.0)), ('avenue sidewalk in front of the loggia', (391.3, 178.0))):
    q = (p[0] - O[0], p[1] - O[1])
    print(name, p, 'blocked' if outside(q, 1.0) == 0 else f'open ({outside(q, 1.0):.2f} m outside)')
