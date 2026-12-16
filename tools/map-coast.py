#!/usr/bin/env python3
"""One-off: build app/data/map/coast-indo.json and coast-med.json from Natural Earth 10m land.

Not part of the data workflow (the coastline never changes). Needs pyshp and shapely
(pip install pyshp shapely) and the public-domain file ne_10m_land.zip, which you
download yourself from naturalearthdata.com (this script makes no network request).

Usage: python3 tools/map-coast.py PATH/ne_10m_land.zip [--out DIR]
Output: { "unit": 0.002, "rings": [[x0, y0, dx1, dy1, ...], ...] } per the map contract:
land polygons clipped to the box plus 0.5 deg, simplified (0.003 deg, about 300 m), each
ring closed, coordinates in units of 0.002 deg as integers, first point absolute, the rest
deltas. Interior rings (holes) are not emitted.
"""
import argparse, io, json, os, sys, zipfile
import shapefile
from shapely.geometry import shape, box
from shapely import make_valid

HERE = os.path.dirname(os.path.abspath(__file__))
UNIT, MARGIN, TOL = 0.002, 0.5, 0.003
# name: (south, north, west, east) of the grid in map-prep.py (meta.json boxes)
BOXES = {'indo': (-15, -5, 110, 122), 'med': (30, 37, 29, 36)}


def rings(g):
    if g.is_empty: return
    if g.geom_type == 'Polygon': yield g.exterior
    elif hasattr(g, 'geoms'):
        for x in g.geoms: yield from rings(x)


def build(geoms, b):
    s, n, w, e = b
    bx = box(w - MARGIN, s - MARGIN, e + MARGIN, n + MARGIN)
    out = []
    for g in geoms:
        if not g.intersects(bx): continue
        c = g.intersection(bx).simplify(TOL, preserve_topology=True)
        for rg in rings(c):
            pts = [(round(x / UNIT), round(y / UNIT)) for x, y in rg.coords]
            ded = [pts[0]]
            for p in pts[1:]:
                if p != ded[-1]: ded.append(p)
            if len(ded) < 4 or ded[0] != ded[-1]: continue  # need a real closed ring
            d = [ded[0]] + [(ded[i][0] - ded[i - 1][0], ded[i][1] - ded[i - 1][1]) for i in range(1, len(ded))]
            out.append([v for p in d for v in p])
    return {'unit': UNIT, 'rings': out}


def main():
    ap = argparse.ArgumentParser(); ap.add_argument('zip'); ap.add_argument('--out', default=os.path.join(HERE, '..', 'app', 'data', 'map'))
    a = ap.parse_args()
    z = zipfile.ZipFile(a.zip)
    get = lambda ext: io.BytesIO(z.read([n for n in z.namelist() if n.endswith(ext)][0]))
    r = shapefile.Reader(shp=get('.shp'), shx=get('.shx'), dbf=get('.dbf'))
    geoms = [make_valid(shape(s.__geo_interface__)) for s in r.shapes()]
    os.makedirs(a.out, exist_ok=True)
    for name, b in BOXES.items():
        j = build(geoms, b)
        p = os.path.join(a.out, 'coast-%s.json' % name)
        with open(p, 'w') as f: json.dump(j, f, separators=(',', ':'))
        print(p, len(j['rings']), 'rings', os.path.getsize(p), 'bytes')


if __name__ == '__main__':
    sys.exit(main())
