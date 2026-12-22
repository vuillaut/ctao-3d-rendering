#!/usr/bin/env python3
"""Make data/earth.js: the Canary Islands and the Atlantic as seen from high up, for the descent in the tour.

Everything is downloaded from public services:
- clouds, sea and African coast: VIIRS true colour (Suomi NPP), NASA GIBS / Worldview, 2 August 2023
- city lights: VIIRS Black Marble 2016, NASA GIBS
- land colours: Sentinel-2 cloudless 2017 by EOX (CC BY 4.0), https://cloudless.eox.at
- elevation: Terrain Tiles on AWS (Tilezen / Mapzen)

Usage: python tools/make_earth.py [cache directory]
Needs numpy, scipy, pillow.
"""
import base64, io, json, math, sys, urllib.request
from pathlib import Path
import numpy as np
from PIL import Image
from scipy.ndimage import map_coordinates, gaussian_filter, label

OUT = Path(__file__).resolve().parent.parent / 'data' / 'earth.js'
CACHE = Path(sys.argv[1] if len(sys.argv) > 1 else '/tmp/earth-cache'); CACHE.mkdir(parents=True, exist_ok=True)
LAT0, LON0 = 28.76214, -17.8920                 # origin of the array layout
KM_LAT = 110.85; KM_LON = 111.32 * math.cos(math.radians(LAT0)) * 1.0008
GIBS = 'https://gibs.earthdata.nasa.gov/wms/epsg4326/best/wms.cgi?SERVICE=WMS&REQUEST=GetMap&VERSION=1.3.0&CRS=EPSG:4326&STYLES=&FORMAT=image/%s&LAYERS=%s&TIME=%s&BBOX=%s&WIDTH=%d&HEIGHT=%d'
EOX = 'https://tiles.maps.eox.at/wms?service=WMS&request=GetMap&version=1.1.1&layers=s2cloudless-2017&styles=&srs=EPSG:4326&bbox=%s&width=%d&height=%d&format=image/jpeg'
MOON = (150.0, 35.0)                            # azimuth and altitude of the light on the relief


def fetch(name, url):
    p = CACHE / name
    if not p.exists():
        with urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0'}), timeout=120) as r:
            p.write_bytes(r.read())
    return Image.open(p)


def lonlat(x, y):
    """Longitude and latitude of a point x km east and y km north of the origin (azimuthal equidistant)."""
    c = np.hypot(x, y) / 6371.0; az = np.arctan2(x, y); a = math.radians(LAT0)
    lat = np.arcsin(np.sin(a) * np.cos(c) + np.cos(a) * np.sin(c) * np.cos(az))
    lon = np.arctan2(np.sin(az) * np.sin(c) * np.cos(a), np.cos(c) - math.sin(a) * np.sin(lat))
    return LON0 + np.degrees(lon), np.degrees(lat)


def grid(x0, x1, y0, y1, w, h):
    return np.meshgrid(x0 + (np.arange(w) + 0.5) / w * (x1 - x0), y1 - (np.arange(h) + 0.5) / h * (y1 - y0))


def sample(img, box, lon, lat):
    """Bilinear reading of an equirectangular image; box = lon0, lat0, lon1, lat1."""
    a = np.asarray(img, float); H, W = a.shape[:2]
    r, c = (box[3] - lat) / (box[3] - box[1]) * H - 0.5, (lon - box[0]) / (box[2] - box[0]) * W - 0.5
    if a.ndim == 2: return map_coordinates(a, [r, c], order=1, mode='nearest')
    return np.dstack([map_coordinates(a[..., k], [r, c], order=1, mode='nearest') for k in range(3)])


def elevation(lon, lat, z):
    n = 2 ** z
    X = (lon + 180) / 360 * n; Y = (1 - np.arcsinh(np.tan(np.radians(lat))) / np.pi) / 2 * n
    i0, i1, j0, j1 = int(X.min()), int(X.max()), int(Y.min()), int(Y.max())
    big = np.zeros(((j1 - j0 + 1) * 256, (i1 - i0 + 1) * 256))
    for j in range(j0, j1 + 1):
        for i in range(i0, i1 + 1):
            t = np.asarray(fetch(f'terrain_{z}_{i}_{j}.png', f'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{i}/{j}.png').convert('RGB'), float)
            big[(j - j0) * 256:(j - j0 + 1) * 256, (i - i0) * 256:(i - i0 + 1) * 256] = t[..., 0] * 256 + t[..., 1] + t[..., 2] / 256 - 32768
    return map_coordinates(big, [(Y - j0) * 256 - 0.5, (X - i0) * 256 - 0.5], order=1, mode='nearest')


def uri(img, fmt, **k):
    b = io.BytesIO(); img.save(b, fmt, **k); print(f'  {fmt} {img.size}: {len(b.getvalue()) / 1024:.0f} kB')
    return f'data:image/{fmt.lower()};base64,' + base64.b64encode(b.getvalue()).decode()


# ---- Clouds and sea ----
FAR_BOX, NEAR_BOX = (-27.0, 20.6, -8.8, 36.4), (-19.9, 26.9, -15.9, 30.6)
DATE = '2023-08-02'
def sat(name, b, w, h):
    return fetch(name, GIBS % ('png', 'VIIRS_SNPP_CorrectedReflectance_TrueColor', DATE, f'{b[1]},{b[0]},{b[3]},{b[2]}', w, h)).convert('RGB')
far, near = sat('sat_far.png', FAR_BOX, 1820, 1580), sat('sat_near.png', NEAR_BOX, 1600, 1480)
lum = lambda a: a @ [0.3, 0.4, 0.3] if a.ndim == 3 else a
FAR, NEAR = 800, 180                            # half sizes, km
X, Y = grid(-FAR, FAR, -FAR, FAR, 1024, 1024); far_l = lum(sample(far, FAR_BOX, *lonlat(X, Y)))
X, Y = grid(-NEAR, NEAR, -NEAR, NEAR, 1024, 1024); near_l = lum(sample(near, NEAR_BOX, *lonlat(X, Y)))
grey = lambda a: Image.fromarray(np.clip(a, 0, 255).astype(np.uint8), 'L')
out = dict(far=dict(half=FAR, map=uri(grey(far_l), 'JPEG', quality=66)), near=dict(half=NEAR, map=uri(grey(near_l), 'JPEG', quality=66)))

# ---- Islands: heights, colours and relief ----
az, al = np.radians(MOON); sun = np.array([np.sin(az) * np.cos(al), np.cos(az) * np.cos(al), np.sin(al)])
islands = []
# name, x0, x1, y0, y1 (km from the origin), zoom of the elevation tiles, m per pixel of the colours, m per grid step of the heights
for name, x0, x1, y0, y1, z, res, step in [
        ('La Palma', -13.5, 18.5, -37.0, 13.0, 11, 25, 125), ('Tenerife', 86, 180, -90, -10, 10, 130, 330),
        ('La Gomera', 50, 80, -86, -58, 10, 130, 330), ('El Hierro', -30, 4, -130, -98, 10, 130, 330)]:
    w, h = round((x1 - x0) * 1000 / res), round((y1 - y0) * 1000 / res)
    X, Y = grid(x0, x1, y0, y1, w, h); lon, lat = lonlat(X, Y)
    H = elevation(lon, lat, z); box = (lon.min(), lat.min(), lon.max(), lat.max())
    print(f'{name}: highest point {H.max():.0f} m')
    col = sample(fetch(f's2_{name.replace(" ", "")}.jpg', EOX % (','.join(f'{b:.5f}' for b in box), min(2400, w), min(2400, h))).convert('RGB'), box, lon, lat) / 255
    gy, gx = np.gradient(gaussian_filter(H, 0.7), res); n = np.dstack([-gx, gy, np.ones_like(H)]); n /= np.linalg.norm(n, axis=2, keepdims=True)
    shade = np.clip(n @ sun, 0, None) / sun[2]
    col = np.clip(col * (0.4 + 0.62 * shade)[..., None] * 1.35, 0, 1)
    cloud = lum(sample(near, NEAR_BOX, lon, lat)) / 255; c = np.clip((cloud - 0.46) / 0.22, 0, 1)[..., None] ** 1.2 * (name != 'La Palma')   # the clouds of that day; La Palma is seen from too close for them
    col = col * (1 - c) + cloud[..., None] * c
    parts, _ = label(H > 5); land = parts == np.bincount(parts.ravel())[1:].argmax() + 1
    alpha = np.clip(gaussian_filter(land.astype(float), 1.0) * 2.2 - 0.6, 0, 1)
    rgba = Image.fromarray((np.dstack([col, alpha]) * 255).astype(np.uint8), 'RGBA')
    gw, gh = round((x1 - x0) * 1000 / step) + 1, round((y1 - y0) * 1000 / step) + 1
    gX, gY = np.meshgrid(np.linspace(x0, x1, gw), np.linspace(y1, y0, gh)); g = np.clip(elevation(*lonlat(gX, gY), z), 0, None); q = np.round(g / 3).astype(int)
    islands.append(dict(name=name, box=[x0, x1, y0, y1], n=[gw, gh], map=uri(rgba, 'WEBP', quality=74, method=6),
                        heights=uri(Image.fromarray(np.dstack([q >> 8, q & 255, q * 0]).astype(np.uint8), 'RGB'), 'PNG', optimize=True)))
out['islands'] = islands

# ---- City lights, as points ----
LB = (-19.0, 26.4, -10.6, 30.4); W, Hh = 2016, 960
bm = np.asarray(fetch('lights.png', GIBS % ('png', 'VIIRS_Black_Marble', '2016-01-01', f'{LB[1]},{LB[0]},{LB[3]},{LB[2]}', W, Hh)).convert('RGB'), float) / 255
L = bm[..., 0]; rng = np.random.default_rng(3); pts = []
for r, c in zip(*np.where(L > 0.42)):
    lon, lat = LB[0] + (c + 0.5) / W * (LB[2] - LB[0]), LB[3] - (r + 0.5) / Hh * (LB[3] - LB[1])
    x, y = (lon - LON0) * KM_LON, (lat - LAT0) * KM_LAT; d = math.hypot(x, y)
    for _ in range(rng.poisson((9 if d < 45 else 2.2 if d < 190 else 0.8) * (L[r, c] - 0.3))):
        pts.append((x + rng.normal(0, 0.16), y + rng.normal(0, 0.16), (0.35 + 0.65 * rng.random() ** 2) * L[r, c]))
P = np.array(pts); P = P[np.hypot(P[:, 0], P[:, 1]) < 640]
lon, lat = lonlat(P[:, 0], P[:, 1]); H = np.clip(np.where(np.hypot(P[:, 0], P[:, 1]) < 200, elevation(np.clip(lon, -18.3, -16.0), np.clip(lat, 27.5, 28.95), 10), 0), 0, None)
print(f'{len(P)} lights')
rec = np.zeros(len(P), dtype=[('x', '<i2'), ('y', '<i2'), ('h', 'u1'), ('b', 'u1')])
rec['x'], rec['y'], rec['h'], rec['b'] = np.round(P[:, 0] * 50), np.round(P[:, 1] * 50), np.clip(H / 15, 0, 255), np.clip(P[:, 2] * 255, 0, 255)
out['lights'] = base64.b64encode(rec.tobytes()).decode()
OUT.write_text('// Made by tools/make_earth.py. Clouds and sea: VIIRS on Suomi NPP, 2 August 2023, and city lights: Black Marble 2016, both from NASA\n'
               '// EOSDIS GIBS / Worldview. Land colours: Sentinel-2 cloudless 2017, https://cloudless.eox.at, by EOX IT Services GmbH (contains modified\n'
               '// Copernicus Sentinel data 2017), CC BY 4.0; changes: reprojected, shaded, clouds added. Elevation: Terrain Tiles on AWS (Tilezen);\n'
               '// European data produced using Copernicus data and information funded by the European Union (EU-DEM layers).\n'
               '// x east and y north of the array, km. Heights: 3 m x (256 R + G). Lights: x, y in 20 m (int16), height in 15 m, brightness (uint8).\n'
               'const EARTH = ' + json.dumps(out, separators=(',', ':')) + ';\n')
print(OUT.name, OUT.stat().st_size)
