# triangle counts of one landmark's levels, in plain Python (Blender's interpreter, no Blender)
import os
import sys, collections
R = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'blender'))
sys.path[:0] = [R + '/landmarks', R, R + '/roadside']
import models
mod = models.use('atlanta')
name = sys.argv[1] if len(sys.argv) > 1 else 'tower-twin'
L = mod.LANDMARKS[name]
for lod in (sys.argv[2].split(',') if len(sys.argv) > 2 else ('near', 'mid', 'far')):
    m = L['build'](lod)
    lo, hi = m.bounds()
    by = collections.Counter()
    for f in m.faces:
        by[f[1]] += len(f[0]) - 2
    print(lod, m.triangles, 'roofs down', m.roofs_down(), 'y', round(lo[1], 3), round(hi[1], 3), 'x', round(lo[0], 2), round(hi[0], 2), 'z', round(lo[2], 2), round(hi[2], 2))
    print('   ', dict(by.most_common()))
