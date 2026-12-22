#!/usr/bin/env python3
"""Pack the naked-eye stars of the Bright Star Catalogue (5th revised ed., Hoffleit & Warren 1991) into data/stars.js.

Usage: python tools/make_stars.py bsc5.dat.gz   (from http://tdc-www.harvard.edu/catalogs/bsc5.html)
"""
import base64, gzip, struct, sys
from pathlib import Path

rows = []
for l in gzip.open(sys.argv[1], 'rt', encoding='latin-1'):
    if not l[75:83].strip() or not l[102:107].strip():
        continue
    ra = 15 * (int(l[75:77]) + int(l[77:79]) / 60 + float(l[79:83]) / 3600)
    dec = (int(l[84:86]) + int(l[86:88]) / 60 + int(l[88:90]) / 3600) * (-1 if l[83] == '-' else 1)
    mag, bv = float(l[102:107]), float(l[109:114]) if l[109:114].strip() else 0.4
    if mag <= 6.0:
        rows.append((mag, ra, dec, bv))
rows.sort()
raw = b''.join(struct.pack('<Hhhh', round(ra / 360 * 65536) % 65536, round(dec / 90 * 32767), round(mag * 1000), round(bv * 1000)) for mag, ra, dec, bv in rows)
Path(__file__).resolve().parent.parent.joinpath('data/stars.js').write_text(
    f'// {len(rows)} stars down to magnitude 6.0, from the Bright Star Catalogue, 5th revised edition (Hoffleit & Warren 1991).\n'
    '// Made by tools/make_stars.py. Per star, little-endian 16-bit: right ascension, declination (J2000), V magnitude, B-V.\n'
    f'const STARS = "{base64.b64encode(raw).decode()}";\n')
print(len(rows), 'stars', rows[:3])
