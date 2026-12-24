"""Grow the baked metro map in place: neighbourhood streets in the gaps between its corridors (fill.py).

Reads the map that bake.py wrote (unpacked: tools/pack-map.mjs --unpack) and the same extract. Every road and every
building of that map stays where it is, but for lots that a new street needs; new lots go along the new streets only.

  python tools/atlanta-metro/grow.py ../atlanta.ndjson ../base.json samples/public/atlanta/map/metro.json.gz
"""
import gzip
import json
import math
import sys
from collections import Counter
from pathlib import Path

import shapely as sh
from shapely import STRtree, unary_union
from shapely.geometry import LineString, Point, Polygon

from bake import ease_turns, entries, extent, road_data
from corridors import network
from details import details
from fill import fill
from frontages import context, street_lots
from highways import Highways
from lots import box, parcels
from neighborhoods import neighborhoods
from roadside import roadside
from routes import CITY, Network, surface

ROOT = Path(__file__).resolve().parents[2]


def roads_of(file):
    """The roads bake.py lays, before their levels are settled."""
    net = Network(file)
    streets = network(net, list(surface(net)))
    highways = Highways(net, file, streets)
    return net, highways, neighborhoods(file, net, streets, highways)


def shape_of(data):
    return Polygon(data['charted'][0], data['chartHoles'])


def lot(row):
    return box(*row[:5])


def merged(old, new, types, own):
    """Lots of a pass that counts its types in its own order."""
    for row in new: yield [*row[:6], types.index(own[row[6]])]


def grow(file, base, dest, stage=None):
    net, highways, lines = stage or roads_of(file)
    ring = Polygon(highways.medians['I-285'].coords).buffer(-20)
    lines = fill(file, net, lines, highways, ring, ROOT)
    lines = [(l, dict(t, w=6) if t['c']=='residential' and l.length<=32 and l.coords[0] in ((-1418.1,-1382.4),(-998.4,1400.0)) else t) for l, t in lines]
    lines = highways.grade([(ease_turns(l, t), t) for l, t in lines])
    lines = [(ease_turns(l, t) if t['c'].startswith('motorway') else l, t) for l, t in lines]
    joins = {tuple(e['p']) for e in CITY['ends']} & {p for l, _ in lines for p in (l.coords[0], l.coords[-1])}
    roads, signals = road_data(lines, joins)
    fresh = [bool(r.pop('fresh', 0)) for r in roads]
    lines = [(l, {k: v for k, v in t.items() if k != 'fresh'}) for l, t in lines]
    poly, bounds = extent(lines, base['starts'])
    data = {**base, **bounds, 'joins': sorted(joins), 'roads': roads, 'signals': signals,
            'entries': entries(roads), **details(file, roads)}
    print('Roads', len(base['roads']), '->', len(roads), 'km', round(sum(l.length for l, _ in lines)/1000, 1),
          'area', round(poly.area/1e6, 1), 'holes', len(bounds['chartHoles']))
    lots(file, base, data, lines, fresh, poly)
    raw = json.dumps(data, separators=(',', ':')).encode()
    Path(dest).write_bytes(gzip.compress(raw, compresslevel=9, mtime=0) if dest.endswith('.gz') else raw)
    return data


def lots(file, base, data, lines, fresh, poly):
    types = data['types'] = list(base['types'])
    scene = context(data)
    first = scene['split']
    only = {first+i for i, new in enumerate(fresh) if new}
    # What a new street and its sidewalks take.
    ways = [LineString(scene['roads'][i]['p']).buffer(scene['roads'][i]['edge']+1.45, quad_segs=3) for i in sorted(only)]
    street = STRtree(ways)
    pool = parcels(file, lines, poly)
    for t in pool['types']:
        if t not in types: types.append(t)
    data['parks'], data['water'] = pool['parks'], pool['water']
    wet = STRtree([Polygon(w['p']) for w in pool['water']])
    clear = lambda row: not len(street.query(p := lot(row), predicate='intersects')) and not len(wet.query(p, predicate='intersects'))
    for key in ('plots', 'infill', 'edgeLots'):
        data[key] = [row for row in base[key] if clear(row)]
        print(key, len(base[key]), 'before,', len(base[key])-len(data[key]), 'under the new streets')
    standing = [lot(r) for key in ('plots', 'infill', 'edgeLots') for r in data[key]]
    walls = STRtree(standing)
    apron = lambda x, z, deg, bays, span, depth, *_: box(x-math.sin(math.radians(deg))*depth/2, z+math.cos(math.radians(deg))*depth/2, bays*span, depth, deg)
    data['shopfronts'] = [f for f in base['shopfronts'] if len(walls.query(Point(f[:2]), predicate='dwithin', distance=.05))
                          and not len(street.query(apron(*f), predicate='intersects'))]
    data['vergeBeds'] = [b for b in base['vergeBeds'] if not len(street.query(box(b[0], b[1], 6.3, 2.45, b[2]), predicate='intersects'))]
    # Mapped houses and shops: past the old outline, or along a new street.
    before = shape_of(base)
    sh.prepare(before)
    beside = STRtree([lines[i][0] for i, new in enumerate(fresh) if new])
    plots = []
    for row in merged(None, pool['plots'], types, pool['types']):
        p = lot(row)
        if before.contains(p) and not len(beside.query(p, predicate='dwithin', distance=38)): continue
        if len(walls.query(p, predicate='dwithin', distance=3)): continue
        plots.append(row)
    order = lambda r: (r[0]//250, r[1]//250, r[0], r[1])
    data['plots'] = sorted(data['plots']+plots, key=order)
    print('New mapped lots', len(plots), dict(Counter(types[r[6]] for r in plots)))
    made = street_lots(file, data, only=only, gap=(10, 26))
    data['infill'] = sorted(data['infill']+made, key=order)
    kept = data['edgeLots']
    more = roadside(file, data, only=only)
    # (the pass hands back every lot the game admits, the old ones with them)
    old = {tuple(r) for r in kept}
    data['edgeLots'] = kept+[r for r in more['edgeLots'] if tuple(r) not in old]
    data['shopfronts'] += more['shopfronts']
    data['vergeBeds'] += more['vergeBeds']
    print('Lots', sum(len(base[k]) for k in ('plots', 'infill', 'edgeLots')), '->', sum(len(data[k]) for k in ('plots', 'infill', 'edgeLots')),
          'shop fronts', len(base['shopfronts']), '->', len(data['shopfronts']))


if __name__ == '__main__':
    grow(sys.argv[1], json.load(open(sys.argv[2])), sys.argv[3])
