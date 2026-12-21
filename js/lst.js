// CTAO Large-Sized Telescope (LST) model. See LST_summary.md for the numbers and what is estimated.
// buildLST(M) returns { root, az, el, ... }; root sits at ground level on the azimuth axis,
// north is -Z, the dish faces local -Z at elevation 0. Needs common.js, lstcam.js and parts.js.

const LST_INFO = {
  mirrors: ['Mirror facets (198)', 'Hexagonal glass-and-honeycomb panels, 1.5 m across, 386 m² in all, on a 23 m paraboloid with 28 m focal length. A parabola keeps all light paths to the focus the same length, so the nanosecond Cherenkov flash stays short. Active Mirror Control re-aligns the facets as the dish bends.'],
  frame: ['Dish space frame', 'About 2500 carbon-fibre struts, painted white and joined at ball nodes. The whole dish structure weighs only 18 tonnes, which is what lets the telescope turn so fast.'],
  arch: ['Camera support arch', 'A slim carbon-fibre arch holds the camera 28 m from the mirror. 26 carbon-fibre ropes, 13 on each side, run from the arch to the ends of the elevation axis and keep it stiff.'],
  camera: ['LST camera', '1855 photomultiplier pixels in 265 modules of 7, GHz-sampling readout, 4.5° field of view. It weighs about 2.5 tonnes.'],
  calibox: ['CaliBox', 'Calibration light source at the centre of the dish that flashes the camera.'],
  elev: ['Rear arch and elevation drive', 'A steel arch behind the dish, centred on the elevation axis and braced with aluminium struts. A chain runs along it: the drive at the bottom pulls on the chain to tilt the telescope. The arch also carries the counterweights that balance the camera.'],
  towers: ['Azimuth structure', '390 galvanised-steel struts form a base and two towers. The elevation bearings sit at the top of the towers, with maintenance platforms around them.'],
  base: ['Bogies and azimuth rail', 'The telescope rolls on a circular rail on six bogies, two of them driven. About 110 tonnes turn by 180° in less than 20 s, to catch gamma-ray bursts.'],
  access: ['Camera access tower', 'When the telescope is parked, the camera rests at the top of this fixed tower. Technicians reach it by the stairs, and the arch passes through a slot in the floors.'],
};

function buildLST(M) {
  const F = 28, N_FACETS = 198, FACET = 1.51;
  const PIVOT_H = 16.5, DISH_Z = 0, CAM_Z = DISH_Z - F;   // the mirror vertex lies on the elevation axis
  const BEAR_X = 12.9, ARC_R = 12.9, RAIL_R = 12, ARCH_Y = 11.9;
  const surfZ = (x, y) => DISH_Z - (x * x + y * y) / (4 * F);
  const backN = (x, y) => v(x / (2 * F), y / (2 * F), 1).normalize();

  const root = new THREE.Group(), az = new THREE.Group(), el = new THREE.Group();
  el.position.y = PIVOT_H;
  az.add(el); root.add(az);
  const nearest = (list, p, k) => list.map(q => [q.distanceToSquared(p), q]).sort((a, b) => a[0] - b[0]).slice(0, k).map(e => e[1]);

  // ---- Mirrors (centre position left open) ----
  const facetPts = hexGrid(FACET, N_FACETS, true), focus = v(0, 0, CAM_Z);
  const mirrors = tagged(new THREE.Group(), 'mirrors');
  mirrors.add(facetMesh(M, facetPts, (x, y) => {
    const p = v(x, y, surfZ(x, y));
    return { p, n: v(0, 0, -1).add(focus.clone().sub(p).normalize()).normalize() };
  }, FACET * 0.985, 0.065, 2 * F));
  el.add(mirrors);

  // ---- Dish: two layers of nodes under the facet corners, tied together (octet truss) ----
  const frame = tagged(new THREE.Group(), 'frame');
  const front = [], back = [];
  {
    const h = FACET / Math.sqrt(3);
    for (let j = -9; j <= 9; j++) for (let i = -14; i <= 14; i++) {
      const x = FACET * (i + j / 2), y0 = FACET * j * Math.sqrt(3) / 2;
      for (const [list, y, off, lim] of [[front, y0 - h, 0.34, 12.1], [back, y0 + h, 2.1, 11.9]])
        if (Math.hypot(x, y) < lim) list.push(v(x, y, surfZ(x, y)).addScaledVector(backN(x, y), off));
    }
    const flat = (a, b) => Math.hypot(a.x - b.x, a.y - b.y), segs = [];
    for (const list of [front, back])
      for (let i = 0; i < list.length; i++) for (let k = i + 1; k < list.length; k++) if (flat(list[i], list[k]) < FACET * 1.2) segs.push([list[i], list[k]]);
    for (const b of back) for (const f of front) if (flat(b, f) < h * 1.25) segs.push([f, b]);
    frame.add(struts(M, segs, 0.045, M.white), nodes(M, front.concat(back), 0.075, M.white));
    if (M.hi) { // star brackets of the mirror actuators, one per node
      const plate = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.2, 0.2, 0.03, 3), M.alu, front.length);
      const m = new THREE.Matrix4(), q = new THREE.Quaternion(), one = v(1, 1, 1);
      front.forEach((p, i) => { const n = backN(p.x, p.y); plate.setMatrixAt(i, m.compose(p.clone().addScaledVector(n, -0.13), q.setFromUnitVectors(UP, n), one)); });
      frame.add(plate);
    }
    // steel struts from the elevation bearings into the rim
    const g = [];
    for (const s of [-1, 1]) {
      const B = v(s * (BEAR_X - 0.55), 0, 0.7);
      for (const p of nearest(front, B, 7).concat(nearest(back, B, 7))) g.push([B, p]);
      frame.add(cylX(0.3, 0.9, M.galv, s * (BEAR_X - 0.45), 0, 0.7));
      if (M.hi) frame.add(cylX(0.46, 0.12, M.alu, s * (BEAR_X - 0.8), 0, 0.7));
    }
    frame.add(struts(M, g, 0.08, M.galv));
  }
  el.add(bake(frame));

  // ---- Rear arch: steel half circle about the elevation axis, aluminium struts to the dish ----
  const elevArc = tagged(new THREE.Group(), 'elev');
  {
    const P = (deg, x = 0, r = ARC_R) => { const a = deg * Math.PI / 180; return v(x, r * Math.sin(a), r * Math.cos(a)); };
    class Arc extends THREE.Curve { constructor(x, r) { super(); this.x = x; this.r = r; } getPoint(t) { return P(-93 + 186 * t, this.x, this.r); } }
    const seg = M.hi ? 120 : 48;
    for (const x of [-0.42, 0.42]) elevArc.add(solid(new THREE.TubeGeometry(new Arc(x, ARC_R), seg, 0.13, M.hi ? 10 : 5), M.steelDark));
    elevArc.add(solid(new THREE.TubeGeometry(new Arc(0, ARC_R + 0.12), seg, 0.07, 6), M.dark));      // drive chain
    const rungs = [], spokes = [], hubs = [], N = 18;
    for (let i = 0; i <= N * 3; i++) { const a = -92 + 184 * i / (N * 3); rungs.push([P(a, -0.42), P(a, 0.42)]); }
    for (let i = 0; i <= N; i++) {
      const a = -90 + 180 * i / N, hub = P(a, 0, ARC_R - 0.12);
      hubs.push(hub);
      const y = 11.4 * Math.sin(a * Math.PI / 180), reach = i % 2 ? [-5.3, -2.2, 2.2, 5.3] : [-3.8, -0.7, 0.7, 3.8];
      for (const x of reach) for (const dy of [-1.5, 1.5]) spokes.push([hub, nearest(back, v(x, y + dy, 2), 1)[0]]);
    }
    elevArc.add(girders(rungs, 0.12, 0.08, M.steelDark, UP), struts(M, spokes, 0.05, M.alu), nodes(M, hubs, 0.13, M.galv));
    // counterweights and the steel cables that brace the arch
    for (const a of [-34, -20, 20, 34]) for (const s of [-1, 1]) { const b = roundBox(M, 0.5, 1.5, 0.6, M.steelDark, 0, 0, 0); b.position.copy(P(a, s * 0.85)); b.rotation.x = -a * Math.PI / 180; elevArc.add(b); }
    const cab = [];
    for (const s of [-1, 1]) for (const a of [-62, -26, 26, 62]) cab.push([P(a, s * 0.4), v(s * (BEAR_X - 0.8), 0, 0.8)]);
    elevArc.add(ropes(M, cab, 0.025));
  }
  el.add(bake(elevArc));

  const calibox = tagged(new THREE.Group(), 'calibox');
  calibox.add(cylZ(0.42, 0.5, M.alu, 0, 0, DISH_Z + 0.05, 6), cylZ(0.12, 0.2, M.dark, 0, 0, DISH_Z - 0.25, 20));
  el.add(bake(calibox));

  // ---- Camera support: elliptical arch in the vertical plane, 26 ropes to the bearings ----
  const arch = tagged(new THREE.Group(), 'arch');
  const CAM_HALF = 1.45, RIM_Z = surfZ(0, ARCH_Y) + 0.2, SPAN = CAM_Z - 0.75 - RIM_Z;
  {
    // t: 0 at the rim, 1 at the camera
    const at = (t, s) => { const c = Math.min(0.9915, t); return v(0, s * ARCH_Y * Math.sqrt(1 - c * c), RIM_Z + SPAN * c / 0.9915); };
    const joints = [0.24, 0.4, 0.56, 0.72, 0.87, 0.965], pairs = [];
    for (const s of [-1, 1]) {
      const pts = [];
      for (let i = 0; i <= 40; i++) pts.push(at(0.9915 * Math.sin(i / 40 * Math.PI / 2), s));
      const curve = new THREE.CatmullRomCurve3(pts);
      arch.add(solid(new THREE.TubeGeometry(curve, M.hi ? 160 : 48, 0.21, M.hi ? 18 : 8), M.white));
      joints.forEach((t, k) => {
        const p = at(t, s);
        for (const sx of [-1, 1]) pairs.push([p, v(sx * (BEAR_X - 0.75), s * (0.95 - 0.14 * k), RIM_Z - 0.15)]);
        const ring = cyl(0.25, 0.25, 0.3, M.alu, p.x, p.y, p.z, 18);
        ring.quaternion.setFromUnitVectors(UP, at(t + 0.01, s).sub(at(t - 0.01, s)).normalize());
        arch.add(ring);
      });
      // feet: struts from the end of the arch into the rim
      const foot = at(0, s), legs = nearest(front, foot, 4).map(p => [foot, p]);
      arch.add(struts(M, legs, 0.07, M.white), solid(new THREE.SphereGeometry(0.26, 16, 12), M.alu, foot.x, foot.y, foot.z));
    }
    for (const sx of [-1, 1]) pairs.push([v(sx * (CAM_HALF + 0.1), 0, CAM_Z - 0.6), v(sx * (BEAR_X - 0.75), 0, RIM_Z - 0.15)]);
    arch.add(ropes(M, pairs, 0.02));
    if (M.hi) { // brackets where the ropes meet the rim
      for (const sx of [-1, 1]) arch.add(roundBox(M, 0.12, 2.3, 0.35, M.galv, sx * (BEAR_X - 0.72), 0, RIM_Z - 0.05));
    }
    const br = [];
    for (const sx of [-1, 1]) br.push([v(sx * (BEAR_X - 0.72), 0, RIM_Z), v(sx * (BEAR_X - 0.6), 0, 0.7)]);
    arch.add(pipes(M, br, 0.12, M.galv));
  }
  el.add(bake(arch));

  // ---- Camera ----
  const camera = tagged(new THREE.Group(), 'camera');
  {
    const H = CAM_HALF, zc = CAM_Z - 0.7;
    camera.add(roundBox(M, 2 * H, 2 * H, 1.25, M.camera, 0, 0, zc, 0.16));
    // frame holding the camera in the arch
    const c = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y]) => v(x * (H + 0.09), y * (H + 0.09), zc));
    camera.add(girders(c.map((p, i) => [p, c[(i + 1) % 4]]), 0.16, 0.5, M.white));
    camera.add(box(2.62, 2.62, 0.04, M.dark, 0, 0, CAM_Z - 0.07));
    if (M.hi) {
      // rear doors, vents and handles
      const zb = zc - 0.63;
      camera.add(box(0.03, 2.5, 0.02, M.dark, 0, 0, zb), box(2.5, 0.03, 0.02, M.dark, 0, -0.75, zb));
      for (const sx of [-1, 1]) {
        camera.add(roundBox(M, 1.1, 1.7, 0.05, M.camera, sx * 0.64, 0.35, zb, 0.02), box(0.05, 0.3, 0.06, M.steelDark, sx * 0.12, 0.3, zb - 0.05));
        for (let k = 0; k < 6; k++) camera.add(box(0.8, 0.035, 0.03, M.steelDark, sx * 0.64, -0.85 - k * 0.075, zb));
        for (let k = 0; k < 5; k++) camera.add(box(0.02, 0.9, 0.05, M.steelDark, sx * (H + 0.005), 0.6, zc - 0.35 + k * 0.12));
      }
    }
  }
  const pixels = addCameraFace(camera, CAM_Z, M);
  el.add(bake(camera));

  // ---- Azimuth structure: galvanised space frame ----
  const towers = tagged(new THREE.Group(), 'towers');
  const Y0 = 1.62, C = [[RAIL_R, 0], [8, 8.94], [-8, 8.94], [-RAIL_R, 0], [-8, -8.94], [8, -8.94]]; // bogie corners (x, z)
  {
    const heavy = [], mid = [], light = [], pts = [];
    const cr = C.map(([x, z]) => v(x, Y0, z)), hub = v(0, Y0, 0);
    cr.forEach((p, i) => heavy.push([p, cr[(i + 1) % 6]], [p, hub]));
    // front and back trusses between the towers
    for (const z of [-8.94, 8.94]) {
      const n = 6, top = (i) => v(-8.4 + 16.8 * i / n, 3.75, z * 0.965), bot = (i) => v(-8 + 16 * (i + 0.5) / n, Y0, z);
      for (let i = 0; i < n; i++) { mid.push([top(i), top(i + 1)]); light.push([top(i), bot(i)], [bot(i), top(i + 1)]); }
      for (let i = 0; i <= n; i++) pts.push(top(i));
      for (let i = 0; i < n; i++) light.push([bot(i), v((i < 3 ? -1 : 1) * 4, Y0, 0)]);
    }
    heavy.push([v(-RAIL_R, Y0, 0), v(RAIL_R, Y0, 0)]);
    // towers: rings of five points, narrowing towards the bearings
    const lev = [0, 0.17, 0.37, 0.57, 0.77, 0.93], Yt = 15.3;
    for (const s of [-1, 1]) {
      const base = [[8, -8.94], [9.3, 0], [8, 8.94], [13.3, 3.2], [13.3, -3.2]], top = [[12.35, -1.5], [12.35, 0], [12.35, 1.5], [15.3, 1.5], [15.3, -1.5]];
      const ring = (t) => base.map(([x, z], i) => v(s * (x + (top[i][0] - x) * Math.pow(t, i < 3 ? 0.8 : 1)), Y0 + (Yt - Y0) * t, z + (top[i][1] - z) * t));
      const R = lev.concat([1]).map(ring);
      R.forEach((r, k) => {
        pts.push(...r);
        for (let i = 0; i < 5; i++) {
          const j = (i + 1) % 5;
          (k ? light : mid).push([r[i], r[j]]);
          if (!k) continue;
          const p = R[k - 1];
          (i === 1 ? light : k < 4 ? heavy : mid).push([p[i], r[i]]);
          if ((k + i) % 2) light.push([p[i], r[j]]); else light.push([p[j], r[i]]);
        }
        if (k && k < R.length - 1) light.push([r[1], r[3]], [r[1], r[4]]);
      });
      // bearing pedestal: struts converge on the bearing block
      const B = v(s * (BEAR_X + 0.75), PIVOT_H - 0.75, 0.7);
      for (const p of R[R.length - 1]) mid.push([p, B]);
    }
    towers.add(struts(M, heavy, 0.15, M.galv), struts(M, mid, 0.105, M.galv), struts(M, light, 0.07, M.galv), nodes(M, pts, 0.17, M.galv));

    for (const s of [-1, 1]) {
      // elevation bearing
      const bx = s * (BEAR_X + 0.75);
      towers.add(roundBox(M, 0.9, 1.1, 1.3, M.camera, bx, PIVOT_H - 0.2, 0.7), cylX(0.42, 1.1, M.alu, bx, PIVOT_H, 0.7));
      // platforms and stairs on the outside
      const plat = (x0, x1, z0, z1, y) => {
        towers.add(...grate(x1 - x0, z1 - z0, M, s * (x0 + x1) / 2, y, (z0 + z1) / 2));
        towers.add(handrail(M, [v(s * x0, y, z1), v(s * x1, y, z1), v(s * x1, y, z0), v(s * x0, y, z0)]));
      };
      plat(12.6, 16.2, -2.3, 2.6, 15.35); plat(13.3, 16.6, -2.6, 2.9, 11.9); plat(13.6, 17, -3, 3.2, 8.2); plat(13.6, 17, -3.2, 3.4, 4.6);
      const w = v(1, 0, 0), sx = s * 15.7;
      if (M.hi) {
        towers.add(...stairs(M, v(sx, 11.95, -2.2), v(sx, 15.3, 0.9), 0.75, w), ...stairs(M, v(sx + s * 0.5, 8.25, 2.7), v(sx + s * 0.5, 11.85, -0.9), 0.75, w),
          ...stairs(M, v(sx + s * 0.5, 4.65, -2.8), v(sx + s * 0.5, 8.15, 0.7), 0.75, w), ...stairs(M, v(sx + s * 0.5, 0.6, 3), v(sx + s * 0.5, 4.55, -0.9), 0.75, w));
      }
    }
    // service deck round the elevation drive
    towers.add(...grate(6.4, 5, M, 0, 2.1, 1.2), handrail(M, rect(-3.2, 3.2, -1.3, 3.7, 2.1)));
    for (const [x, h] of [[-2.6, 1.7], [-1.7, 1.4], [2.5, 1.9]]) towers.add(roundBox(M, 0.8, h, 0.55, M.camera, x, 2.1 + h / 2, 3.2, 0.02));
  }
  az.add(bake(towers));

  // ---- Drives and bogies ----
  const base = tagged(new THREE.Group(), 'base');
  {
    base.add(roundBox(M, 1.7, 0.75, 1.1, M.lstRed, 0, 2.85, 0.9), cylX(0.28, 1.5, M.steelDark, 0, 3.15, 1.6), cylX(0.34, 0.5, M.steelDark, 0, 3.2, 0.1));
    base.add(pipes(M, [[v(0, 2.8, 1.4), v(0, Y0, 5.5)]], 0.1, M.galv));
    C.forEach(([x, z], i) => {
      const g = new THREE.Group(), driven = i === 1 || i === 4;
      g.add(roundBox(M, 1.0, 0.85, 1.15, M.lstRed, 0, 1.62, 0, 0.08), cyl(0.26, 0.26, 0.3, M.lstRed, 0, 1.12, 0));
      for (const s of [-1, 1]) {
        g.add(roundBox(M, 0.13, 0.42, 2.7, M.lstRed, s * 0.42, 0.9, 0, 0.03));
        for (const t of [-0.85, 0.85]) g.add(cylX(0.24, 0.1, M.steelDark, s * 0.24, 0.94, t, 24), cylX(0.09, 0.12, M.alu, s * 0.52, 0.94, t, 12));
      }
      g.add(roundBox(M, 0.95, 0.14, 2.0, M.lstRed, 0, 1.06, 0, 0.03));
      if (driven) g.add(cylX(0.22, 0.9, M.steelDark, 1.05, 1.1, 0.5), cylX(0.22, 0.9, M.steelDark, 1.05, 1.1, -0.5));
      g.position.set(x, 0, z); g.rotation.y = -Math.atan2(z, x);
      base.add(bake(g));
    });
  }
  az.add(bake(base));

  // ---- Fixed parts: foundation, rail, central pin ----
  const fixed = tagged(new THREE.Group(), 'base');
  {
    const seg = M.hi ? 160 : 72, R = RAIL_R;
    fixed.add(cyl(R + 1.5, R + 1.5, 0.62, M.concrete, 0, -0.28, 0, seg));
    fixed.add(...revolve([[R - 0.75, 0], [R + 0.75, 0], [R + 0.75, 0.3], [R - 0.75, 0.3]], M.concrete, seg));
    // I-section rail
    fixed.add(...revolve([[R - 0.24, 0.3], [R + 0.24, 0.3], [R + 0.24, 0.36], [R + 0.05, 0.36], [R + 0.05, 0.62], [R + 0.17, 0.62], [R + 0.17, 0.7], [R - 0.17, 0.7], [R - 0.17, 0.62], [R - 0.05, 0.62], [R - 0.05, 0.36], [R - 0.24, 0.36]], M.lstRed, seg));
    if (M.hi) {
      const fins = [];
      for (let i = 0; i < 120; i++) { const a = i / 120 * Math.PI * 2; fins.push([v((R - 0.2) * Math.cos(a), 0.48, (R - 0.2) * Math.sin(a)), v((R + 0.2) * Math.cos(a), 0.48, (R + 0.2) * Math.sin(a))]); }
      fixed.add(girders(fins, 0.02, 0.26, M.lstRed, UP));
      fixed.add(boltCircle(M, R + 0.21, 180, 0.03, 0.06, M.alu, 0.38));
    }
    fixed.add(cyl(1.7, 1.7, 0.3, M.concrete, 0, 0.15, 0), cyl(1.25, 0.95, 1.1, M.lstRed, 0, 0.8, 0), cyl(1.35, 1.35, 0.1, M.lstRed, 0, 0.32, 0));
  }
  root.add(bake(fixed));

  // ---- Camera access tower, north of the telescope: the parked camera (5° below the horizon) rests on top ----
  const access = tagged(new THREE.Group(), 'access');
  const TZ0 = -34.6, TZ1 = -26.6, TX = 4.2, TOP = 12.3, LOW = 9.0;
  {
    const cols = [], beams = [], brace = [], X = [-TX, -1.95, 1.95, TX], Z = [TZ0, (TZ0 + TZ1) / 2, TZ1];
    for (const x of X) for (const z of Z) {
      if (z === Z[1] && Math.abs(x) < TX) continue;
      cols.push([v(x, 0, z), v(x, TOP - 0.1, z)]);
    }
    const slotted = (y, zs) => { // floor with a slot for the arch and the camera
      beams.push([v(-TX, y, TZ0), v(TX, y, TZ0)], [v(-TX, y, TZ0), v(-TX, y, TZ1)], [v(TX, y, TZ0), v(TX, y, TZ1)], [v(-TX, y, TZ1), v(-1.95, y, TZ1)], [v(1.95, y, TZ1), v(TX, y, TZ1)],
        [v(-1.95, y, zs), v(-1.95, y, TZ1)], [v(1.95, y, zs), v(1.95, y, TZ1)], [v(-TX, y, zs), v(TX, y, zs)]);
      access.add(...grate(2 * TX, zs - TZ0, M, 0, y + 0.12, (zs + TZ0) / 2));
      for (const s of [-1, 1]) access.add(...grate(TX - 1.95, TZ1 - zs, M, s * (TX + 1.95) / 2, y + 0.12, (zs + TZ1) / 2));
      access.add(handrail(M, [v(1.95, y + 0.12, zs), v(1.95, y + 0.12, TZ1), v(TX, y + 0.12, TZ1), v(TX, y + 0.12, TZ0 + 1.4)]),
        handrail(M, [v(TX, y + 0.12, TZ0), v(-TX, y + 0.12, TZ0), v(-TX, y + 0.12, TZ1), v(-1.95, y + 0.12, TZ1), v(-1.95, y + 0.12, zs), v(1.95, y + 0.12, zs)]));
    };
    slotted(TOP, -30.4); slotted(LOW, -30.4);
    for (const y of [4.4]) beams.push([v(-TX, y, TZ0), v(TX, y, TZ0)], [v(-TX, y, TZ0), v(-TX, y, TZ1)], [v(TX, y, TZ0), v(TX, y, TZ1)]);
    for (const [a, b] of [[0.2, 4.4], [4.4, LOW]]) {
      for (const [z0, z1] of [[Z[0], Z[1]], [Z[1], Z[2]]]) brace.push([v(-TX, a, z0), v(-TX, b, z1)], [v(-TX, a, z1), v(-TX, b, z0)]);
      brace.push([v(-1.95, a, TZ0), v(-TX, b, TZ0)], [v(-TX, a, TZ0), v(-1.95, b, TZ0)], [v(1.95, a, TZ0), v(TX, b, TZ0)], [v(TX, a, TZ0), v(1.95, b, TZ0)]);
    }
    access.add(girders(cols, 0.24, 0.24, M.steelDark), girders(beams, 0.16, 0.26, M.steelDark, UP), pipes(M, brace, 0.04, M.galv));
    // cabin on the lower deck
    access.add(roundBox(M, 6.6, 2.5, 3.4, M.camera, -0.6, LOW + 1.4, -32.6, 0.04));
    for (const x of [-2.6, 0.2]) access.add(box(0.9, 0.45, 0.06, M.dark, x, LOW + 1.95, -34.31));
    // stairs up the east side
    const w = v(1, 0, 0), sx = TX + 0.75, fl = [0, 3.0, 6.0, LOW + 0.12, TOP + 0.12];
    for (let i = 0; i < 4; i++) {
      const za = i % 2 ? TZ1 + 0.2 - 1.4 : TZ0 + 1.6, zb = i % 2 ? TZ0 + 1.6 : TZ1 - 1.2;
      access.add(...stairs(M, v(sx, fl[i], za), v(sx, fl[i + 1], zb), 0.9, w, M.steelDark));
      access.add(...grate(1.4, 1.5, M, sx, fl[i + 1], zb + (i % 2 ? -0.75 : 0.75), M.steelDark));
      if (fl[i + 1] < TOP) access.add(girders([[v(sx + 0.65, 0, zb + (i % 2 ? -1.4 : 1.4)), v(sx + 0.65, fl[i + 1], zb + (i % 2 ? -1.4 : 1.4))]], 0.14, 0.14, M.steelDark));
    }
    access.add(box(11.5, 0.4, 9.6, M.concrete, 0.6, -0.14, (TZ0 + TZ1) / 2));
    const c = container(M); c.position.set(-0.6, 0.06, -32.2); access.add(c);
  }
  root.add(bake(access));

  return {
    kind: 'LST', info: LST_INFO, root, az, el, pixels, pixPts: cameraFace.pts, camR: 1.2, pixPitch: CAM_PIX_PITCH, F, camZ: CAM_Z, dishZ: DISH_Z, pivotH: PIVOT_H,
    labelHeight: 48, slewRate: 10, // deg/s in azimuth: 180° in 18 s
    clearEl: 8,                    // the camera must be lifted off the access tower before turning
    parts: { mirrors, frame: [frame, elevArc], arch },
    facetPts, surfZ, focus,
    // ground footprints to flatten in the terrain: [x, z, radius] in root coordinates
    pads: [[0, 0, RAIL_R + 2.5], [0, (TZ0 + TZ1) / 2, 7.5]],
  };
}
