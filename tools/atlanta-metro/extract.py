"""Read the public Georgia OSM extract once. Keep this intermediate out of the build.
Run with Python 3, osmium, shapely and networkx installed. See docs/ATLANTA_METRO.md.
"""
import json
import math
import sys
from collections import Counter
from pathlib import Path

import osmium

HERE = Path(__file__).resolve().parents[2]
FRAME = json.loads((HERE / 'samples/atlanta-drive/city.manifest.json').read_text())['frame']
M = math.pi / 180 * 6378137
X = M * math.cos(math.radians(FRAME['lat']))
# The Perimeter with room for the interchanges on it, and Stone Mountain in the east: what bake.py reads. With --wide
# also what the map has outside the Perimeter (grow.py): Marietta, Roswell, Norcross, Lithonia, Forest Park, Six Flags.
SOUTH, NORTH, WEST, EAST = (33.52, 34.06, -84.68, -84.05) if '--wide' in sys.argv else (33.58, 34.0, -84.56, -84.11)
KEYS = ('highway', 'building', 'natural', 'leisure', 'landuse', 'railway', 'amenity', 'water')
TAGS = set(KEYS) | set('building:levels height name ref bridge layer lanes oneway junction cycleway cycleway:both cycleway:left cycleway:right sidewalk surface route maxspeed bicycle destination'.split())
# What a freeway's signs and lanes say (tools/atlanta-metro/details.py).
SIGNS = set('hov hov:lanes lanes:hov toll toll:hgv access:lanes destination:ref destination:street destination:lanes destination:ref:lanes destination:street:lanes turn:lanes junction:ref exit_to'.split())
WALLS = {'wall', 'retaining_wall', 'guard_rail', 'jersey_barrier', 'noise_barrier'}


def project(p):
    return [round((p.lon - FRAME['lon']) * X, 1), round((FRAME['lat'] - p.lat) * M, 1)]


def extract(pbf, dest):
    counts = Counter()
    here = lambda p: p.valid() and SOUTH < p.lat < NORTH and WEST < p.lon < EAST
    exits = osmium.FileProcessor(pbf, osmium.osm.NODE).with_filter(osmium.filter.TagFilter(('highway', 'motorway_junction')))
    # Statewide node IDs are sparse. Osmium resolves way coordinates before the tag filter.
    stream = osmium.FileProcessor(pbf, osmium.osm.NODE | osmium.osm.WAY).with_locations('flex_mem')
    stream = stream.with_filter(osmium.filter.EntityFilter(osmium.osm.WAY)).with_filter(osmium.filter.KeyFilter(*KEYS, 'barrier'))
    with open(dest, 'w', encoding='utf8') as out:
        for n in exits:
            if here(n.location):
                counts['exit'] += 1
                tags = {k: n.tags[k] for k in ('ref', 'name', 'exit_to', 'destination') if k in n.tags}
                print(json.dumps([n.id, dict(tags, exit=1), [project(n.location)]], separators=(',', ':')), file=out)
        for w in stream:
            if len(w.nodes) < 2 or not here(w.nodes[0].location):
                continue
            tags = {t.k: t.v for t in w.tags if t.k in TAGS}
            if tags.get('highway', '').startswith('motorway'):
                tags.update((t.k, t.v) for t in w.tags if t.k in SIGNS)
            if not tags.keys() & set(KEYS):
                if w.tags.get('barrier') not in WALLS:
                    continue
                tags = {'barrier': 'noise_barrier' if w.tags.get('wall') == 'noise_barrier' else w.tags['barrier']}
            # No addresses, individual occupants or other private tags. Only public approach roads.
            if 'highway' in tags and (tags['highway'] in ('service', 'steps', 'construction', 'footway', 'track')
                                      or w.tags.get('access') in ('private', 'no')):
                continue
            # Include covered freeway sections (notably GA 400 through Buckhead). Their
            # crossings are separated by the game's deck profiles even on this flat map.
            if w.tags.get('tunnel') == 'yes' and tags.get('highway') != 'motorway':
                continue
            if tags.get('building') in ('house', 'apartments', 'residential', 'detached', 'yes'):
                tags.pop('name', None)
            points = [project(n.location) for n in w.nodes if n.location.valid()]
            if len(points) > 1:
                counts[next((k for k in KEYS if k in tags), 'barrier')] += 1
                print(json.dumps([w.id, tags, points], separators=(',', ':')), file=out)
    print(dict(counts))


if __name__ == '__main__':
    extract(*[a for a in sys.argv[1:] if a != '--wide'])
