#!/usr/bin/env python3
"""Make data/milkyway.js, the Milky Way and the Magellanic Clouds for the night sky.

Input: milkyway_2020_4k_gal.exr from "Deep Star Maps 2020", NASA/Goddard Space Flight Center Scientific Visualization
Studio (Gaia DR2: ESA/Gaia/DPAC), https://svs.gsfc.nasa.gov/4851. Galactic coordinates, longitude 0 in the middle, growing to the left.

Usage: python tools/make_milkyway.py milkyway_2020_4k_gal.exr
Needs numpy, scipy, pillow, opencv.
"""
import base64, io, os, sys
os.environ['OPENCV_IO_ENABLE_OPENEXR'] = '1'
from pathlib import Path
import cv2, numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter, median_filter

B0, B1 = -50, 40                                 # galactic latitudes kept
a = cv2.imread(sys.argv[1], cv2.IMREAD_UNCHANGED)[..., :3][..., ::-1].astype(float)
H, W = a.shape[:2]
print(a.shape, 'percentiles', np.percentile(a.mean(2), [1, 50, 90, 99, 99.9, 100]))
a = a[round((90 - B1) / 180 * H):round((90 - B0) / 180 * H)]
# The site draws the bright stars itself: take single stars out of the map, keep the clouds of stars and dust
base = np.dstack([median_filter(a[..., k], size=9, mode='wrap') for k in range(3)])
soft = np.dstack([gaussian_filter(np.minimum(a[..., k], 1.7 * base[..., k] + 0.004), 0.6, mode=('nearest', 'wrap')) for k in range(3)])
top = np.percentile(soft.max(2), 99.95); print('white level', top)
out = Image.fromarray((255 * np.clip(soft / top, 0, 1) ** 0.5).round().astype(np.uint8))
f = io.BytesIO(); out.save(f, 'JPEG', quality=int(sys.argv[2]) if len(sys.argv) > 2 else 72); print(out.size, len(f.getvalue()) // 1024, 'kB')
if len(sys.argv) > 3: out.save(sys.argv[3])
(Path(__file__).resolve().parent.parent / 'data' / 'milkyway.js').write_text(
    '// Made by tools/make_milkyway.py from "Deep Star Maps 2020", NASA/Goddard Space Flight Center Scientific Visualization Studio\n'
    '// (Gaia DR2: ESA/Gaia/DPAC), https://svs.gsfc.nasa.gov/4851. Galactic coordinates; square root of the brightness.\n'
    f'const MILKY_WAY = {{ b0: {B0}, b1: {B1}, map: "data:image/jpeg;base64,{base64.b64encode(f.getvalue()).decode()}" }};\n')
