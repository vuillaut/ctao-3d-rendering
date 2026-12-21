// CTAO Small-Sized Telescope (SST, ASTRI-based dual-mirror design). See SST_summary.md.
// buildSST(M) returns { root, az, el, ... }; root sits at ground level on the azimuth axis.
// The dish faces local -Z at elevation 0. M1 and M2 are approximated by spheres chosen to
// reproduce the published spacings; the real surfaces are aspheric polynomials.

const SST_INFO = {
  mirrors: ['Primary mirror M1 (18 panels)', '4.3 m primary made of 18 hexagonal panels, 85 cm across, with three different aspheric profiles. The centre is left open for the camera tube.'],
  m2: ['Secondary mirror M2', 'A monolithic 1.8 m glass shell, bent to shape. It sits 3 m above M1 and reflects the light back down onto the camera. The red perforated cover protects its back and lets the wind through.'],
  dish: ['Primary dish', 'The M1 support: a large, flat hexagonal steel deck with deep edge beams. It sits above the elevation axis.'],
  mast: ['M2 support', 'A tripod of black tubes, fixed to three corners of the dish and braced to the central tube, carries the secondary mirror.'],
  tube: ['Central tube', 'Stands on the dish and holds the camera on the optical axis, between M1 and M2.'],
  camera: ['SST camera (SST-CAM)', '2048 silicon photomultiplier pixels in 32 modules of 8 × 8, each pixel 6 × 6 mm (about 0.16°). The modules follow the curved focal surface (radius about 1 m). Waveforms are sampled a billion times per second. Two light-tight doors protect it by day.'],
  counter: ['Counterweights', 'Two stacks of steel plates, each hung from the dish by three tubes. They balance the mirrors and the camera, which sit above the elevation axis.'],
  fork: ['Azimuth fork', 'Turns on the slewing ring and carries the elevation bearings, the ball-screw jack that tilts the dish, and two electrical cabinets at the back.'],
  tower: ['Base', 'Conical steel base bolted to the foundation, with an access door. The slewing ring at the top lets the telescope turn by ±270°.'],
};

// Sphere-approximated optics (local el frame, metres)
const SST_OPTICS = (() => {
  const DISH_Z = -0.75;          // M1 vertex
  const R1 = 8.0;                // M1 radius of curvature (focus 4 m)
  const M2_Z = DISH_Z - 3.0;     // M2 vertex, 3 m from M1
  const R2 = 2.17;               // concave M2
  const CAM_Z = M2_Z + 0.52;     // focal surface, 0.52 m below M2
  return { DISH_Z, R1, M2_Z, R2, CAM_Z, F_EQ: 2.15, M1_R: 2.15, M2_R: 0.9 };
})();

// Camera layout: 6 × 6 modules minus the corners = 32 modules of 8 × 8 pixels = 2048.
// Returns pixel centres in focal-plane coordinates (x, y) in metres.
const SST_PIX_PITCH = 0.0065, SST_MOD_PITCH = 0.0545;
const sstCameraLayout = (() => {
  const pts = [], mods = [];
  for (let my = 0; my < 6; my++)
    for (let mx = 0; mx < 6; mx++) {
      if ((mx === 0 || mx === 5) && (my === 0 || my === 5)) continue;
      const cx = (mx - 2.5) * SST_MOD_PITCH, cy = (my - 2.5) * SST_MOD_PITCH;
      mods.push([cx, cy]);
      for (let py = 0; py < 8; py++)
        for (let px = 0; px < 8; px++)
          pts.push([cx + (px - 3.5) * SST_PIX_PITCH, cy + (py - 3.5) * SST_PIX_PITCH, mods.length - 1]);
    }
  return { pts, mods };
})();

function buildSST(M) {
  const { DISH_Z, R1, M2_Z, R2, CAM_Z } = SST_OPTICS;
  const PIVOT_H = 3.6, BEAR_X = 1.15;
  const C1 = v(0, 0, DISH_Z - R1);                       // M1 centre of curvature
  const m1Z = (x, y) => C1.z + Math.sqrt(R1 * R1 - x * x - y * y);
  const C2 = v(0, 0, M2_Z + R2);                         // M2 centre of curvature (towards M1)
  const red = M.sstRed, black = M.black;

  const root = new THREE.Group(), az = new THREE.Group(), el = new THREE.Group();
  el.position.y = PIVOT_H;
  az.add(el); root.add(az);

  // ---- M1: 18 hexagonal panels (ring of 6 + ring of 12), centre open ----
  const PANEL = 0.85, panelPts = hexGrid(PANEL, 18, true);
  const mirrors = tagged(new THREE.Group(), 'mirrors');
  mirrors.add(facetMesh(M, panelPts, (x, y) => { const p = v(x, y, m1Z(x, y)); return { p, n: C1.clone().sub(p).normalize() }; }, PANEL - 0.009, 0.035, R1));
  el.add(mirrors);

  // ---- Dish: flat hexagonal deck with deep edge beams, corners at -90°, -30°, 30°, ... ----
  const dish = tagged(new THREE.Group(), 'dish');
  const RIM = 2.62, D0 = DISH_Z + 0.2, D1 = DISH_Z + 0.62, DM = (D0 + D1) / 2;
  const corner = (r, k, z) => { const a = -Math.PI / 2 + k * Math.PI / 3; return v(r * Math.cos(a), r * Math.sin(a), z); };
  {
    const edge = [], radial = [], inner = [];
    for (let k = 0; k < 6; k++) {
      edge.push([corner(RIM - 0.1, k, DM), corner(RIM - 0.1, k + 1, DM)]);
      radial.push([corner(0.35, k, DM), corner(RIM, k, DM)]);
      inner.push([corner(1.35, k, DM), corner(1.35, k + 1, DM)]);
    }
    dish.add(girders(edge, 0.09, D1 - D0, red), girders(radial, 0.14, D1 - D0 - 0.04, red), girders(inner, 0.08, 0.34, red));
    const deck = new THREE.CylinderGeometry(RIM - 0.06, RIM - 0.06, 0.03, 6); // vertices on ±z before the turn
    deck.rotateX(Math.PI / 2);
    dish.add(solid(deck, red, 0, 0, D0));
    for (const k of [0, 2, 4]) { // brackets for the M2 support legs
      const b = roundBox(M, 0.34, 0.34, 0.6, red, 0, 0, 0, 0.03), p = corner(RIM + 0.04, k, DM - 0.04);
      b.position.copy(p); b.rotation.z = -Math.PI / 2 + k * Math.PI / 3; dish.add(b);
    }
    // panel supports: three short legs under each segment
    const legs = [];
    for (const [x, y] of panelPts) for (let k = 0; k < 3; k++) {
      const a = Math.PI / 2 + k * Math.PI * 2 / 3, px = x + 0.24 * Math.cos(a), py = y + 0.24 * Math.sin(a);
      legs.push([v(px, py, m1Z(px, py) + 0.03), v(px * 0.985, py * 0.985, D0)]);
    }
    dish.add(pipes(M, legs, 0.02, M.steelDark));
    if (M.hi) { // perforated guard along the upper edges
      for (const k of [2, 3]) {
        const a = corner(RIM - 0.02, k, 0), b = corner(RIM - 0.02, k + 1, 0), len = a.distanceTo(b), g = new THREE.PlaneGeometry(len, 0.42), uv = g.attributes.uv;
        for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * len * 8, uv.getY(i) * 3.4);
        g.rotateX(Math.PI / 2);
        const m = solid(g, M.perfRed, (a.x + b.x) / 2, (a.y + b.y) / 2, D0 - 0.22);
        m.rotation.z = Math.atan2(b.y - a.y, b.x - a.x);
        dish.add(m);
      }
    }
    // hinge blocks on the elevation axis
    for (const s of [-1, 1]) dish.add(girders([[v(s * 0.82, 0.5, D1), v(s * 0.82, 0, 0.05)], [v(s * 0.82, -0.5, D1), v(s * 0.82, 0, 0.05)]], 0.14, 0.3, red, UP), cylX(0.2, 0.2, red, s * 0.82, 0, 0));
  }
  dish.add(box(0.05, 0.22, 0.2, red, -0.09, 1.25, D0 + 0.1), box(0.05, 0.22, 0.2, red, 0.09, 1.25, D0 + 0.1), cylX(0.03, 0.24, M.steelDark, 0, 1.25, D0 + 0.12, 14)); // jack bracket
  el.add(bake(dish));

  // ---- M2: concave shell, black skirt, red perforated cover ----
  const m2 = tagged(new THREE.Group(), 'm2');
  {
    const theta = Math.asin(SST_OPTICS.M2_R / R2);
    const geo = new THREE.SphereGeometry(R2, M.hi ? 64 : 32, M.hi ? 16 : 6, 0, Math.PI * 2, 0, theta);
    geo.rotateX(-Math.PI / 2);                       // the cap now points to -Z from its centre
    const shell = solid(geo, new THREE.MeshStandardMaterial({ color: srgb(0xe9eef4), metalness: 1, roughness: 0.05, side: THREE.BackSide }));
    shell.position.copy(C2); shell.castShadow = false;
    m2.add(shell);
    const zr = M2_Z + 0.2;                          // rim plane of the mirror
    const skirt = new THREE.CylinderGeometry(1.0, 0.98, 0.26, 48, 1, true); skirt.rotateX(-Math.PI / 2);
    m2.add(solid(skirt, new THREE.MeshStandardMaterial({ color: srgb(0x1d1f22), roughness: 0.75, side: THREE.DoubleSide }), 0, 0, zr - 0.05));
    for (const [r, t, z, mat] of [[1.0, 0.055, zr + 0.08, black], [1.05, 0.045, zr - 0.16, red]]) m2.add(solid(new THREE.TorusGeometry(r, t, 10, 60), mat, 0, 0, z));
    // six-sided pyramid of perforated sheet with red ribs
    const zb = zr - 0.18, zt = M2_Z - 0.78, rb = 1.05, rt = 0.42, ribs = [], P = (r, k, z) => { const a = k * Math.PI / 3 + Math.PI / 6; return v(r * Math.cos(a), r * Math.sin(a), z); };
    const pos = [], uv = [];
    for (let k = 0; k < 6; k++) {
      const a = P(rb, k, zb), b = P(rb, k + 1, zb), c = P(rt, k + 1, zt), d = P(rt, k, zt);
      pos.push(...a.toArray(), ...b.toArray(), ...c.toArray(), ...a.toArray(), ...c.toArray(), ...d.toArray());
      uv.push(0, 0, 8, 0, 5.6, 8, 0, 0, 5.6, 8, 2.4, 8);
      ribs.push([a, d], [d, c], [a, b]);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.computeVertexNormals();
    m2.add(solid(g, M.hi ? M.perfRed : new THREE.MeshStandardMaterial({ color: srgb(0x9c211b), roughness: 0.6, side: THREE.DoubleSide })));
    m2.add(pipes(M, ribs, 0.03, red));
    const cap = new THREE.CylinderGeometry(rt, rt, 0.05, 6); cap.rotateX(Math.PI / 2); cap.rotateZ(Math.PI / 6);
    m2.add(solid(cap, red, 0, 0, zt), cylZ(0.1, 0.22, M.steelDark, 0.12, 0.1, zt - 0.1, 16));
    if (M.hi) { // lightning rods
      const rods = []; for (let k = 0; k < 6; k++) { const p = P(rt, k, zt); rods.push([p, p.clone().multiplyScalar(1).add(v(p.x * 0.7, p.y * 0.7, -0.35))]); }
      m2.add(memberMesh(unitCyl, rods, 0.007, M.galv));
    }
  }
  el.add(bake(m2));

  // ---- M2 support: tripod with braces to the central tube ----
  const mast = tagged(new THREE.Group(), 'mast');
  {
    const legs = [], braces = [], rods = [], zc = CAM_Z + 0.95;
    for (const k of [0, 2, 4]) {
      const f = corner(RIM - 0.02, k, D0 - 0.05), t = corner(1.0, k, M2_Z + 0.26), a = f.clone().lerp(t, 0.27), b = f.clone().lerp(t, 0.93), hub = corner(0.24, k, zc);
      legs.push([f, t]); braces.push([a, hub], [b, hub]);
      if (M.hi) for (const q of [0.3, 0.5, 0.7]) { const p = f.clone().lerp(t, q); rods.push([p, p.clone().add(corner(0.22, k, -0.1))]); }
    }
    mast.add(pipes(M, legs, 0.065, black), pipes(M, braces, 0.04, black), cylZ(0.27, 0.12, black, 0, 0, zc));
    if (rods.length) mast.add(memberMesh(unitCyl, rods, 0.006, M.galv));
  }
  el.add(bake(mast));

  // ---- Central tube and camera (faces M2, i.e. towards -Z) ----
  const tube = tagged(new THREE.Group(), 'tube');
  {
    const z0 = CAM_Z + 0.5, z1 = D0;
    tube.add(cylZ(0.2, z1 - z0, black, 0, 0, (z0 + z1) / 2), cylZ(0.3, 0.05, black, 0, 0, z1 - 0.03), cylZ(0.27, 0.05, black, 0, 0, z0 + 0.03));
  }
  el.add(bake(tube));
  const camera = tagged(new THREE.Group(), 'camera');
  const oct = (r, h, mat, z) => { const g = new THREE.CylinderGeometry(r, r, h, 8); g.rotateY(Math.PI / 8); g.rotateX(Math.PI / 2); return solid(g, mat, 0, 0, z); };
  camera.add(roundBox(M, 0.55, 0.55, 0.36, M.galv, 0, 0, CAM_Z + 0.28, 0.02), oct(0.285, 0.08, M.camera, CAM_Z + 0.075), oct(0.245, 0.02, M.dark, CAM_Z + 0.035));
  if (M.hi) for (const s of [-1, 1]) { // open doors and their motors
    const d = roundBox(M, 0.46, 0.3, 0.012, M.alu, 0, s * 0.42, CAM_Z + 0.13, 0.004); d.rotation.x = s * 0.55;
    camera.add(d, cylX(0.035, 0.36, M.steelDark, 0, s * 0.29, CAM_Z + 0.06, 16));
    for (let k = 0; k < 5; k++) camera.add(box(0.02, 0.4, 0.26, M.steelDark, s * 0.28, -0.2 + 0.1 * k - 0, CAM_Z + 0.28).translateY(0).translateX(0));
  }
  const pixels = new THREE.InstancedMesh(unitBox, new THREE.MeshBasicMaterial(), sstCameraLayout.pts.length);
  {
    // modules tile the curved focal surface (radius 1.06 m, centre on the M1 side)
    const RF = 1.06, CF = v(0, 0, CAM_Z + RF);
    const m = new THREE.Matrix4(), p = new THREE.Vector3();
    const qMod = sstCameraLayout.mods.map(([x, y]) => {
      const c = v(x, y, CF.z - Math.sqrt(RF * RF - x * x - y * y));
      return { c, q: new THREE.Quaternion().setFromUnitVectors(v(0, 0, -1), c.clone().sub(CF).normalize()) };
    });
    sstCameraLayout.pts.forEach(([x, y, k], i) => {
      const md = qMod[k], [mx, my] = sstCameraLayout.mods[k];
      p.set(x - mx, y - my, -0.004).applyQuaternion(md.q).add(md.c);
      m.compose(p, md.q, v(SST_PIX_PITCH * 0.92, SST_PIX_PITCH * 0.92, 0.006));
      pixels.setMatrixAt(i, m);
    });
  }
  camera.add(pixels);
  el.add(bake(camera));

  // ---- Counterweights: plate stacks, each hung on three tubes ----
  const counter = tagged(new THREE.Group(), 'counter');
  {
    const arms = [], knots = [];
    for (const s of [-1, 1]) {
      const W = v(s * 2.12, -0.35, 1.55), up = s > 0 ? 2 : 4, lo = s > 0 ? 1 : 5;
      arms.push([corner(RIM - 0.12, up, D1), W], [corner(RIM - 0.12, lo, D1), W], [corner(RIM - 0.2, 0, D1), W]);
      knots.push(W);
      for (let k = 0; k < 4; k++) counter.add(roundBox(M, 0.62, 1.7, 0.125, red, W.x, W.y - 0.1, W.z + 0.1 + k * 0.14, 0.015));
      counter.add(roundBox(M, 0.3, 0.5, 0.16, red, W.x, W.y, W.z - 0.02, 0.02));
    }
    counter.add(pipes(M, arms, 0.085, red), nodes(M, knots, 0.14, red));
    if (M.hi) counter.add(pipes(M, arms.map(([a, b]) => [a.clone().lerp(b, 0.1), a.clone().lerp(b, 0.13)]), 0.13, red), pipes(M, arms.map(([a, b]) => [a.clone().lerp(b, 0.84), a.clone().lerp(b, 0.87)]), 0.13, red));
  }
  el.add(bake(counter));

  // ---- Azimuth fork: box head, bearing arms, jack, cabinets ----
  const fork = tagged(new THREE.Group(), 'fork');
  {
    fork.add(cyl(0.66, 0.66, 0.12, M.steelDark, 0, 2.31, 0, 48), cyl(0.6, 0.6, 0.12, red, 0, 2.43, 0, 48));
    if (M.hi) fork.add(boltCircle(M, 0.68, 60, 0.018, 0.1, M.steelDark, 2.31)); // gear teeth of the slewing ring
    fork.add(roundBox(M, 1.25, 0.6, 1.15, red, 0, 2.78, 0, 0.04));
    for (const s of [-1, 1]) {
      const sh = new THREE.Shape(); // flared side plates up to the bearings
      sh.moveTo(-0.62, 2.48); sh.lineTo(0.62, 2.48); sh.lineTo(0.62, 2.95); sh.lineTo(0.24, PIVOT_H + 0.24); sh.lineTo(-0.24, PIVOT_H + 0.24); sh.lineTo(-0.62, 2.95); sh.closePath();
      const g = new THREE.ExtrudeGeometry(sh, { depth: 0.06, bevelEnabled: false }); g.rotateY(Math.PI / 2);
      fork.add(solid(g, red, s * BEAR_X - 0.03, 0, 0), box(0.5, 0.07, 1.1, red, s * (BEAR_X - 0.3), 2.9, 0), box(0.5, 0.07, 1.1, red, s * (BEAR_X - 0.3), 2.5, 0));
      fork.add(cylX(0.24, 0.16, red, s * (BEAR_X + 0.02), PIVOT_H, 0), cylX(0.13, 0.75, M.steelDark, s * (BEAR_X - 0.2), PIVOT_H, 0));
      // electrical cabinets on a frame behind the fork
      fork.add(roundBox(M, 0.62, 1.75, 0.5, M.camera, s * 0.42, 1.75, 1.42, 0.02), box(0.1, 0.1, 0.8, red, s * 0.75, 2.62, 0.95));
      if (M.hi) fork.add(box(0.5, 1.6, 0.02, M.camera, s * 0.42, 1.75, 1.68), box(0.03, 0.14, 0.04, M.steelDark, s * 0.24, 1.8, 1.7));
    }
    fork.add(girders([[v(-0.8, 0.82, 1.42), v(0.8, 0.82, 1.42)], [v(-0.8, 2.68, 1.42), v(0.8, 2.68, 1.42)], [v(-0.78, 0.82, 1.42), v(-0.78, 2.68, 1.42)], [v(0.78, 0.82, 1.42), v(0.78, 2.68, 1.42)]], 0.08, 0.5, red, v(0, 0, 1)));
    if (M.hi) for (const s of [-1, 1]) fork.add(cyl(0.07, 0.07, 0.3, M.steelDark, s * 0.45, 2.62, -0.66, 16), cyl(0.05, 0.05, 0.16, new THREE.MeshStandardMaterial({ color: srgb(0x2456a8), roughness: 0.4 }), s * 0.45, 2.84, -0.66, 16));
  }
  az.add(bake(fork));

  // Ball-screw jack between the fork and the dish; stretches with elevation
  const jack = tagged(new THREE.Group(), 'fork'), jackA = v(0, 2.95, 0.72), jackB = v(0, 1.25, D0 + 0.12), jackEnd = v(0, 0, 0), jackDir = v(0, 0, 0);
  const jackBody = cyl(0.075, 0.075, 0.7, M.steelDark, 0, 0.35, 0, 18), jackRod = cyl(0.035, 0.035, 1, M.alu, 0, 0.5, 0, 14);
  jack.add(jackBody, jackRod); jack.position.copy(jackA); az.add(jack);
  function onElevation() {
    const a = el.rotation.x;
    jackEnd.copy(jackB).applyAxisAngle(v(1, 0, 0), a).add(el.position);
    const len = jackDir.subVectors(jackEnd, jackA).length();
    jack.quaternion.setFromUnitVectors(UP, jackDir.normalize());
    jackRod.scale.y = len; jackRod.position.y = len / 2;
    jackBody.scale.y = Math.min(1, len / 0.8); jackBody.position.y = 0.35 * jackBody.scale.y;
  }
  onElevation();

  // ---- Base: ribbed cone, access door, foundation ----
  const tower = tagged(new THREE.Group(), 'tower');
  {
    tower.add(cyl(0.98, 0.56, 2.1, red, 0, 1.2, 0, 56), cyl(1.14, 1.14, 0.06, red, 0, 0.18, 0, 56), cyl(0.64, 0.64, 0.06, red, 0, 2.23, 0, 48));
    for (let i = 0; i < 12; i++) { // stiffening ribs
      const a = (i + 0.5) / 12 * Math.PI * 2, sh = new THREE.Shape();
      sh.moveTo(0.5, 2.2); sh.lineTo(0.6, 2.2); sh.lineTo(1.1, 0.2); sh.lineTo(0.9, 0.2); sh.closePath();
      const g = new THREE.ExtrudeGeometry(sh, { depth: 0.02, bevelEnabled: false }), r = solid(g, red); r.rotation.y = -a; tower.add(r);
    }
    const door = roundBox(M, 0.5, 0.95, 0.07, red, 0, 1.02, 0.82, 0.03); door.rotation.x = -0.2;
    tower.add(door, box(0.05, 0.14, 0.05, M.steelDark, 0.16, 1.05, 0.88));
    if (M.hi) tower.add(boltCircle(M, 1.06, 24, 0.03, 0.12, M.galv, 0.24));
    tower.add(box(4.6, 0.5, 4.6, M.concrete, 0, -0.1, 0));
  }
  root.add(bake(tower));

  return {
    kind: 'SST', info: SST_INFO, root, az, el, pixels, pixPts: sstCameraLayout.pts, camR: 0.2, pixPitch: SST_PIX_PITCH, F: SST_OPTICS.F_EQ, camZ: CAM_Z, dishZ: DISH_Z, pivotH: PIVOT_H,
    labelHeight: 9, slewRate: 6, // illustrative
    onElevation,
    parts: { mirrors, dish, mast, m2 },
    pads: [[0, 0, 3.6]],
    optics: { C1, R1, C2, R2, panelPts, PANEL },
  };
}

// Ray path for the display: M1 is taken as a paraboloid (focus 4 m), so every ray heads
// exactly for M1's focus; it is intersected with the M2 sphere and then drawn to the ideal
// on-axis focus. The real aspheric surfaces do that last correction; spheres alone would not.
function sstTraceRay(x, y) {
  const { DISH_Z, M2_Z, R2, CAM_Z } = SST_OPTICS;
  const F1 = v(0, 0, DISH_Z - 4.0), C2 = v(0, 0, M2_Z + R2);
  const P1 = v(x, y, DISH_Z - (x * x + y * y) / 16);
  const d1 = F1.clone().sub(P1).normalize();
  // P1 lies inside the M2 sphere, so the ray leaves it through the cap: the positive root
  const oc = P1.clone().sub(C2), b = oc.dot(d1), c = oc.lengthSq() - R2 * R2, disc = b * b - c;
  if (disc < 0) return null;
  const P2 = P1.clone().addScaledVector(d1, -b + Math.sqrt(disc));
  return [P1, P2, v(0, 0, CAM_Z)];
}
