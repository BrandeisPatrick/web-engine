#!/usr/bin/env python3
"""Cut a box out of an OpenStreetMap extract (.osm.pbf) for the map tools, in place of the Overpass servers.

    python3 -m venv <scratch>/osm && <scratch>/osm/bin/pip install osmium
    curl -o <scratch>/Chicago.osm.pbf https://download.bbbike.org/osm/bbbike/Chicago/Chicago.osm.pbf     (or a Geofabrik state)
    <scratch>/osm/bin/python tools/osm-extract.py <scratch>/Chicago.osm.pbf <scratch>/chicago.ndjson.gz --bbox south,west,north,east
    OSM_EXTRACT=<scratch>/chicago.ndjson.gz node tools/bake-map.mjs ...        (every tool that asks Overpass: tools/osm-local.mjs)

Out: one element a line, in the form of an Overpass `out body geom` answer: every tagged node in the box, every tagged
way touching it with its whole geometry, every relation of an area (building, water, park, land use, facility) with a
member way touching it. The box must hold the map's `outer` square (the coast), or the coast is cut short.
The data is OpenStreetMap contributors' (ODbL): the city's CREDITS.md keeps its credit. Keep the files out of the repository.
"""
import argparse
import gzip
import json

import osmium

AREA_KEYS = ('building', 'building:part', 'natural', 'man_made', 'leisure', 'amenity', 'landuse', 'place', 'area:highway', 'railway',
             'public_transport', 'shop', 'tourism', 'healthcare', 'office', 'advertising', 'waterway')

ap = argparse.ArgumentParser()
ap.add_argument('pbf'); ap.add_argument('out'); ap.add_argument('--bbox', required=True, help='south,west,north,east (degrees)')
a = ap.parse_args()
S, W, N, E = map(float, a.bbox.split(','))


def touches(g):
    return min(p[0] for p in g) <= N and max(p[0] for p in g) >= S and min(p[1] for p in g) <= E and max(p[1] for p in g) >= W


rels, members = [], {}
for r in osmium.FileProcessor(a.pbf, osmium.osm.RELATION):
    if any(k in r.tags for k in AREA_KEYS) and r.tags.get('type') in (None, 'multipolygon', 'building', 'site'):
        m = [(x.type, x.ref, x.role) for x in r.members]
        rels.append((r.id, dict(r.tags), m))
        for t, ref, _ in m:
            if t == 'w':
                members[ref] = None

n = dict(node=0, way=0, relation=0)
with gzip.open(a.out, 'wt', compresslevel=4) as f:
    def put(e):
        f.write(json.dumps(e, separators=(',', ':')) + '\n')
        n[e['type']] += 1

    for o in osmium.FileProcessor(a.pbf, osmium.osm.NODE | osmium.osm.WAY).with_locations():
        if o.is_node():
            if len(o.tags) and S <= o.lat <= N and W <= o.lon <= E:
                put(dict(type='node', id=o.id, lat=round(o.lat, 7), lon=round(o.lon, 7), tags=dict(o.tags)))
            continue
        want = o.id in members
        if not want and not len(o.tags):
            continue
        ns = [(x.ref, x.location) for x in o.nodes]
        g = [(round(p.lat, 7), round(p.lon, 7)) for _, p in ns if p.valid()]
        if len(g) < 2:
            continue
        near = touches(g)
        if want:
            members[o.id] = (g, near)
        if near and len(o.tags):
            put(dict(type='way', id=o.id, nodes=[i for i, p in ns if p.valid()], tags=dict(o.tags), geometry=[dict(lat=y, lon=x) for y, x in g]))
    for i, tags, m in rels:
        if not any(t == 'w' and members[ref] and members[ref][1] for t, ref, _ in m):
            continue
        put(dict(type='relation', id=i, tags=tags, members=[
            dict(type='way', ref=ref, role=role, geometry=[dict(lat=y, lon=x) for y, x in members[ref][0]]) if t == 'w' and members[ref]
            else dict(type={'n': 'node', 'w': 'way', 'r': 'relation'}[t], ref=ref, role=role) for t, ref, role in m]))
print(a.out, n)
