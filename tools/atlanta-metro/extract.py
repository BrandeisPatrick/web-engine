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
KEYS = ('highway', 'building', 'natural', 'leisure', 'landuse', 'railway', 'amenity', 'water')
TAGS = set(KEYS) | set('building:levels height name ref bridge layer lanes oneway junction cycleway cycleway:both cycleway:left cycleway:right sidewalk surface route maxspeed bicycle destination'.split())


def project(p):
    return [round((p.lon - FRAME['lon']) * X, 1), round((FRAME['lat'] - p.lat) * M, 1)]


def extract(pbf, dest):
    counts = Counter()
    # Statewide node IDs are sparse. Osmium resolves way coordinates before the tag filter.
    stream = osmium.FileProcessor(pbf, osmium.osm.NODE | osmium.osm.WAY).with_locations('flex_mem')
    stream = stream.with_filter(osmium.filter.EntityFilter(osmium.osm.WAY)).with_filter(osmium.filter.KeyFilter(*KEYS))
    with open(dest, 'w', encoding='utf8') as out:
        for w in stream:
            if len(w.nodes) < 2:
                continue
            p0 = w.nodes[0].location
            if not p0.valid() or not (33.66 < p0.lat < 33.98 and -84.49 < p0.lon < -84.11):
                continue
            tags = {t.k: t.v for t in w.tags if t.k in TAGS}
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
                counts[next(k for k in KEYS if k in tags)] += 1
                print(json.dumps([w.id, tags, points], separators=(',', ':')), file=out)
    print(dict(counts))


if __name__ == '__main__':
    extract(*sys.argv[1:])
