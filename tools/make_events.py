#!/usr/bin/env python3
"""Extract the events shown on the site from the public CTAO simulations.

Input: files of "CTAO Monte Carlo Simulations - Eventlists on DL2 data level - prod5"
(https://doi.org/10.5281/zenodo.7298569, CC BY 4.0), as downloaded:
  gamma-diffuse_with_images_00.dl2.h5  proton_with_images_00.dl2.h5
  gamma-diffuse.dl2.h5                 proton.dl2.h5
Output: data/events.js (hero event of the tour), data/quiz.js (game), data/skymap.js.

Usage: python tools/make_events.py /path/to/CTAO_public_data
Needs numpy, scipy, pytables.
"""
import base64, json, sys
from pathlib import Path
import numpy as np
import tables
from scipy.spatial import cKDTree

SRC, OUT = Path(sys.argv[1]), Path(__file__).resolve().parent.parent / 'data'
HERO = (5737, 812606)                       # obs_id, event_id: 1.08 TeV, all 13 telescopes
SOURCE = (69.33, 0.0)                       # altitude and azimuth of 1ES 1011+496 when it culminates over La Palma
POINTING_ALT = 70.0
TELS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 35, 19]
NAMES = dict(zip(TELS, ['LSTN-01', 'LSTN-02', 'LSTN-03', 'LSTN-04', 'MSTN-01', 'MSTN-02', 'MSTN-03', 'MSTN-04', 'MSTN-05',
                        'MSTN-06', 'MSTN-07', 'MSTN-10', 'MSTN-15']))
HEAD = ('// Made by tools/make_events.py from "CTAO Monte Carlo Simulations - Eventlists on DL2 data level - prod5",\n'
        '// Cherenkov Telescope Array Observatory and Consortium, https://doi.org/10.5281/zenodo.7298569, CC BY 4.0.\n'
        '// Changes: a selection of events; pixel charges rounded on a log scale; MST pixels renumbered in LSTCam order.\n')
rng = np.random.default_rng(1011)
b64 = lambda a: base64.b64encode(np.ascontiguousarray(a).tobytes()).decode()


def offsets(alt, az):
    """Sky offsets from the pointing direction (tangent plane, degrees): lon towards east, lat upwards."""
    A, Z, a0 = np.radians(alt), np.radians(az), np.radians(POINTING_ALT)
    c = np.sin(a0) * np.sin(A) + np.cos(a0) * np.cos(A) * np.cos(Z)
    return np.degrees(np.cos(A) * np.sin(Z) / c), np.degrees((np.cos(a0) * np.sin(A) - np.sin(a0) * np.cos(A) * np.cos(Z)) / c)


class File:
    def __init__(self, name):
        self.f = tables.open_file(str(SRC / name))
        self.shower = self.f.root.simulation.event.subarray.shower[:]
        self.geom = self.f.root.dl2.event.subarray.geometry.HillasReconstructor[:]
        assert (self.shower['event_id'] == self.geom['event_id']).all() and (self.shower['obs_id'] == self.geom['obs_id']).all()
        self.mult = self.geom['HillasReconstructor_telescopes'].sum(1)
        self.valid = self.geom['HillasReconstructor_is_valid']

    def node(self, path):
        return self.f.get_node(path)

    def cameras(self):
        cam = '/configuration/instrument/telescope/camera/geometry_%d'
        lst, nec = self.node(cam % 0)[:], self.node(cam % 1)[:]
        self.xy = np.c_[lst['pix_x'], lst['pix_y']]
        d, self.nec2lst = cKDTree(np.c_[nec['pix_x'], nec['pix_y']]).query(self.xy)
        assert d.max() < 2e-3 and len(set(self.nec2lst)) == 1855
        opt = self.node('/configuration/instrument/telescope/optics')[:]
        self.F = {bytes(r['optics_name']).decode(): float(r['effective_focal_length']) for r in opt}

    def order(self, tel, a):
        return a if tel < 5 else a[..., self.nec2lst]


def charge_level(pe):
    return np.log10(1 + np.clip(pe, 0, None)) / 2.5


def hero(g):
    o, e = HERO
    i = np.where((g.shower['obs_id'] == o) & (g.shower['event_id'] == e))[0][0]
    s, r = g.shower[i], g.geom[i]
    lon, lat = offsets(s['true_alt'], s['true_az'])
    rlon, rlat = offsets(r['HillasReconstructor_alt'], r['HillasReconstructor_az'])
    slon, slat = offsets(*SOURCE)
    layout = {int(t['tel_id']): t for t in g.node('/configuration/instrument/subarray/layout')[:]}
    tels = []
    for t in TELS:
        w = g.node(f'/dl1/event/telescope/images/tel_{t:03d}').read_where(f'(obs_id=={o})&(event_id=={e})')[0]
        q, tm, mask = (g.order(t, w[k]) for k in ('image', 'peak_time', 'image_mask'))
        q, tm = q / 10.0, tm / 100.0                       # fixed-point columns: p.e. and ns
        F = g.F['LST' if t < 5 else 'MST']
        L, B = np.degrees(g.xy[:, 1] / F), np.degrees(g.xy[:, 0] / F)   # camera frame: x is altitude, y is azimuth
        qc = np.clip(q * mask, 0, None)
        ml, mb = (qc * L).sum() / qc.sum(), (qc * B).sum() / qc.sum()
        val, vec = np.linalg.eigh(np.cov(np.c_[L, B].T, aweights=qc))
        ax = vec[:, 1]
        miss = abs((lon - ml) * ax[1] - (lat - mb) * ax[0])
        t0, t1 = np.percentile(np.repeat(tm[mask], np.maximum(1, q[mask].astype(int))), [1, 99])
        print(f'  {NAMES[t]}: {qc.sum():7.0f} p.e., light arrives over {t1 - t0:.1f} ns, axis passes {miss:.3f} deg from the true direction')
        p = layout[t]
        tels.append(dict(name=NAMES[t], kind='LST' if t < 5 else 'MST', E=round(-float(p['pos_y']), 2), N=round(float(p['pos_x']), 2),
                         z=round(float(p['pos_z']), 2), size=round(float(qc.sum())), cog=[round(float(ml), 4), round(float(mb), 4)],
                         axis=[round(float(ax[0]), 5), round(float(ax[1]), 5)], length=round(float(np.sqrt(val[1])), 4), t0=round(float(t0), 2), t1=round(float(t1), 2),
                         q=b64(np.clip(np.round(250 * charge_level(q)), 0, 255).astype(np.uint8)),
                         t=b64(np.clip(np.round(tm * 5), 0, 255).astype(np.uint8)),
                         m=b64(np.packbits(mask, bitorder='little'))))
    ev = dict(obs=o, event=e, energy=round(float(s['true_energy']), 3), alt=round(float(s['true_alt']), 3), az=round(float(s['true_az']), 3),
              dir=[round(float(lon), 4), round(float(lat), 4)], reco=[round(float(rlon), 4), round(float(rlat), 4)], source=[round(float(slon), 4), round(float(slat), 4)],
              core=[round(-float(s['true_core_y']), 1), round(float(s['true_core_x']), 1)],
              hFirst=round(float(s['true_h_first_int'])), xMax=round(float(s['true_x_max'])), focal={k: round(v, 3) for k, v in g.F.items()}, tels=tels)
    (OUT / 'events.js').write_text(HEAD + '// q: 250 x log10(1 + p.e.) / 2.5 per pixel; t: 5 x arrival time in the readout, in ns, for every pixel; m: pixels kept by the image cleaning.\n'
                                   'const HERO_EVENT = ' + json.dumps(ev, separators=(',', ':')) + ';\n')


def image_table(f):
    """Bright, well contained images: event index, telescope, row in the image table, brightness (p.e.)."""
    rows = []
    index = {(int(o), int(e)): i for i, (o, e) in enumerate(zip(f.shower['obs_id'], f.shower['event_id']))}
    for t in TELS:
        p = f.node(f'/dl1/event/telescope/parameters/tel_{t:03d}')[:]
        size, r, leak = (p[c].astype(float) for c in ('hillas_intensity', 'hillas_r', 'leakage_intensity_width_2'))
        with np.errstate(invalid='ignore'):
            ok = (size > 400) & (leak < 0.1) & (r < (1.75 if t < 5 else 3.2))
        ev = np.array([index[(int(o), int(e))] for o, e in zip(p['obs_id'][ok], p['event_id'][ok])])
        rows.append(np.c_[ev, np.full(ok.sum(), t), np.where(ok)[0], size[ok]])
    return np.vstack(rows)


def quiz(g, p, n_each=60):
    """Random gammas and protons with at least 4 bright images and the same spread of brightness."""
    tables_ = {1: (g, image_table(g)), 0: (p, image_table(p))}
    events = {}
    for label, (f, T) in tables_.items():
        ids, count = np.unique(T[:, 0], return_counts=True); ids = ids[count >= 4].astype(int)
        total = np.bincount(T[:, 0].astype(int), T[:, 3]); events[label] = ids, np.log10(total[ids])
    print(f'  events with at least 4 bright images: {len(events[1][0])} gammas, {len(events[0][0])} protons')
    bins = np.linspace(3.2, 5.0, 10); pick = {0: [], 1: []}
    B = {k: np.digitize(l, bins) for k, (_, l) in events.items()}
    for b in range(1, len(bins)):
        c = {k: np.where(B[k] == b)[0] for k in B}; n = min(len(c[0]), len(c[1]))
        for k in c: pick[k] += list(rng.choice(events[k][0][c[k]], n, replace=False))
    items = []
    for label, (f, T) in tables_.items():
        used, n = set(), 0
        for ev in rng.permutation(pick[label]):            # random order: no cherry-picking
            s = f.shower[ev]; shower = (int(s['obs_id']), int(s['event_id']) // 100)   # the simulation uses each shower several times
            if n == n_each: break
            if shower in used: continue
            used.add(shower)
            q = T[T[:, 0] == ev]; q = q[np.argsort(-q[:, 3])]
            top = np.vstack([q[q[:, 1] < 5][:2], q[q[:, 1] >= 5]])[:4]   # at most two LSTs if there are enough MSTs
            if len(top) < 4: top = np.vstack([top, [r for r in q if r[1] not in top[:, 1]]])[:4]
            tels, late = [], 0
            for r in top:
                t = int(r[1]); w = f.node(f'/dl1/event/telescope/images/tel_{t:03d}')[int(r[2])]
                assert (w['obs_id'], w['event_id']) == (s['obs_id'], s['event_id'])
                q4, tm, mask = (g.order(t, w[k]) for k in ('image', 'peak_time', 'image_mask'))
                n4 = np.append(np.clip(np.round(15 * charge_level(q4 / 10.0)), 0, 15), 0).astype(np.uint8).reshape(-1, 2)
                tm = tm / 100.0; shown = mask | (np.minimum(n4.reshape(-1)[:1855], 15) >= 4)   # the shower, and the noise bright enough to see
                late = max(late, q4[mask & (tm > 38)].sum() / q4[mask].sum())
                tels.append([NAMES[t], b64(n4[:, 0] | n4[:, 1] << 4), b64(np.packbits(mask, bitorder='little')),
                             b64(np.clip(np.round(tm[shown] * 5), 0, 255).astype(np.uint8))])
            if late > 0.02: continue                           # the site plays 40 ns; the MSTs record for 60
            n += 1
            items.append(dict(g=label, E=float(f"{s['true_energy']:.3g}"), n=int(f.mult[ev]), id=[int(s['obs_id']), int(s['event_id'])], tels=tels))
    items = [items[i] for i in rng.permutation(len(items))]
    print(f'  game: {len(items)} events')
    (OUT / 'quiz.js').write_text(HEAD + '// g: 1 gamma, 0 proton; E: TeV; n: telescopes used. tels: name; 1855 pixels, 4 bits each: 15 x log10(1 + p.e.) / 2.5;\n'
                                 '// pixels kept by the image cleaning; arrival times in the readout, 5 x t in ns, of these pixels and of all others at level 4 or more.\n'
                                 'const QUIZ = ' + json.dumps(items, separators=(',', ':')) + ';\n')


def skymap(gname, pname, n_gamma=1500, n_proton=9000):
    g, p = File(gname), File(pname)
    slon, slat = offsets(*SOURCE)
    s, r = g.shower, g.geom
    lon, lat = offsets(s['true_alt'], s['true_az']); rl, rb = offsets(r['HillasReconstructor_alt'], r['HillasReconstructor_az'])
    ok = g.valid & (g.mult >= 4) & (np.hypot(lon - slon, lat - slat) < 1.5) & np.isfinite(rl)
    i = rng.choice(np.where(ok)[0], n_gamma, replace=False)
    gx, gy = slon + rl[i] - lon[i], slat + rb[i] - lat[i]  # reconstruction error of each event, moved onto the source
    print(f'  {ok.sum()} gammas within 1.5 deg of the source, 68 % reconstructed within {np.percentile(np.hypot(rl - lon, rb - lat)[ok], 68):.3f} deg')
    r = p.geom; bl, bb = offsets(r['HillasReconstructor_alt'], r['HillasReconstructor_az'])
    ok = p.valid & (p.mult >= 4) & np.isfinite(bl) & (np.hypot(bl, bb) < 3.2)
    j = rng.choice(np.where(ok)[0], min(n_proton, ok.sum()), replace=False)
    print(f'  {ok.sum()} protons available, {len(j)} kept')
    q = lambda x, y: b64(np.round(np.c_[x, y] * 5000).astype('<i2'))
    (OUT / 'skymap.js').write_text(HEAD + '// Reconstructed directions (east, up) in units of 1/5000 deg from the pointing direction, as int16 pairs.\n'
                                   '// Gammas: simulated over a wide cone; each keeps its own reconstruction error, moved onto the source position.\n'
                                   f'const SKYMAP = {{ gamma: "{q(gx, gy)}", proton: "{q(bl[j], bb[j])}" }};\n')


g, p = File('gamma-diffuse_with_images_00.dl2.h5'), File('proton_with_images_00.dl2.h5')
g.cameras()
print('Hero event'); hero(g)
print('Game'); quiz(g, p)
print('Sky map'); skymap('gamma-diffuse.dl2.h5', 'proton.dl2.h5')
for f in sorted(OUT.glob('*.js')): print(f.name, f.stat().st_size)
tables.file._open_files.close_all()
