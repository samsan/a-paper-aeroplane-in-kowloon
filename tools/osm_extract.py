#!/usr/bin/env python3
"""Footprints of the Tung Tau Estate towers that already stood in the 1980s -> data/osm.json (metres).

usage: osm_extract.py data MAP.json...     (api.openstreetmap.org/api/0.6/map.json, bbox 114.184,22.327,114.1965,22.3385 in four parts)
Map data (c) OpenStreetMap contributors, ODbL.
"""
import json, sys
nodes, ways = {}, {}
for f in sys.argv[2:]:
    for e in json.load(open(f))['elements']: {'node': nodes, 'way': ways}.get(e['type'], {})[e['id']] = e
def world(lat, lon):          # fromEN/geo in src/collision.js
    e, n = (lon-114.19082)*102972, (lat-22.33182)*110740
    return round(e*.88916+n*.4576+27.55, 1), round(e*.4576-n*.88916+65.83, 1)
towers = []
for w in ways.values():
    t = w.get('tags', {}); name = t.get('name:en', '')
    if 'building' in t and name.endswith('Tung House') and int(t.get('building:levels', 99)) <= 26:
        towers.append({'name': name, 'floors': int(t['building:levels']), 'poly': [world(nodes[i]['lat'], nodes[i]['lon']) for i in w['nodes'][:-1]]})
json.dump({'towers': towers}, open(sys.argv[1]+'/osm.json', 'w'), separators=(',', ':'))
print(len(towers), [(t['name'], t['floors']) for t in towers])
