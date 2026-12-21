// CTAO Medium-Sized Telescope (MST) model. See MST_summary.md for the numbers and what is estimated.
// buildMST(M) returns { root, az, el, ... }; root sits at ground level on the tower axis.
// Needs common.js, lstcam.js and parts.js.

const MST_INFO = {
  mirrors: ['Mirror facets (86)', 'Hexagonal spherical facets, 1.2 m flat-to-flat, on a 12 m dish following a 19.2 m sphere (modified Davies-Cotton, f = 16 m). Each facet sits on motorised actuators, visible from behind.'],
  frame: ['Dish structure', 'Red steel box beams radiate from the hub, tied by rings of cross beams. Tubes brace the rim back to the counterweights and the hub. Gangways give access to the back of the mirrors.'],
  quad: ['Camera support structure', 'Four steel legs from the dish to the camera frame, braced with tubes and thin cables. They hold the 2.5 t camera 16 m from the dish centre while casting as little shadow as possible.'],
  camera: ['MST camera', 'NectarCAM (north) or FlashCam (south), both with a field of view of about 8°. Shown here: a NectarCAM-like face of 1855 pixels.'],
  counter: ['Counterweights', 'Two heavy boxes on ladder-shaped arms, one on each side of the tower, balance the dish and the camera around the elevation axis.'],
  head: ['Head and yokes', 'Turns on the azimuth bearing at the top of the tower. The two yokes carry the elevation bearings and drives.'],
  tower: ['Tower', 'Steel cylinder 9 m high and 2 m across, with three floors of electrical cabinets, the azimuth drive and lubrication. The whole telescope weighs about 86 t.'],
  shelter: ['Service shelter', 'Roofed area at the tower foot with electrical cabinets.'],
  stand: ['Camera maintenance stand', 'A cradle on its own foundation, used to handle the camera.'],
};

function buildMST(M) {
  const F = 16, DISH_RC = 19.2, N_FACETS = 86, FACET_FLAT = 1.2;
  const TOWER_H = 9, TOWER_R = 1.0;
  const PIVOT_H = 10.4, PIVOT_Z = -0.6, DISH_Z = -2.2, AXLE_X = 1.35;
  const CAM_Z = DISH_Z - F, CAM_HALF = 1.4;
  const surfZ = (x, y) => DISH_Z - (DISH_RC - Math.sqrt(DISH_RC * DISH_RC - x * x - y * y));

  const root = new THREE.Group(), az = new THREE.Group(), el = new THREE.Group();
  el.position.set(0, PIVOT_H, PIVOT_Z);
  az.add(el); root.add(az);

  // ---- Mirrors (centre position left open) and their actuators ----
  const facetPts = hexGrid(FACET_FLAT, N_FACETS, true), focus = v(0, 0, CAM_Z);
  const mirrors = tagged(new THREE.Group(), 'mirrors');
  {
    const place = (x, y) => { const p = v(x, y, surfZ(x, y)); return { p, n: v(0, 0, -1).add(focus.clone().sub(p).normalize()).normalize() }; };
    mirrors.add(facetMesh(M, facetPts, place, FACET_FLAT * 0.975, 0.06, 2 * F));
    // each facet: a triangular bracket with three legs
    const legs = [], plates = [];
    for (const [x, y] of facetPts) {
      const { p, n } = place(x, y), q = new THREE.Quaternion().setFromUnitVectors(v(0, 0, -1), n), c = p.clone().addScaledVector(n, -0.3);
      for (let k = 0; k < 3; k++) {
        const a = Math.PI / 6 + k * Math.PI * 2 / 3, d = v(0.33 * Math.cos(a), 0.33 * Math.sin(a), 0.06).applyQuaternion(q).add(p);
        legs.push([c, d]);
      }
      plates.push(c);
    }
    mirrors.add(struts(M, legs, 0.028, M.steelDark), nodes(M, plates, 0.07, M.dark));
  }
  el.add(mirrors);

  // ---- Dish: radial box beams, ring beams, bracing, gangways ----
  const frame = tagged(new THREE.Group(), 'frame');
  const hexNode = (r, k, dz = 0.55) => { const a = Math.PI / 6 + k * Math.PI / 3, x = r * Math.cos(a), y = r * Math.sin(a); return v(x, y, surfZ(x, y) + dz); };
  const mid = (r, k, t, dz) => { const p = hexNode(r, k, 0).lerp(hexNode(r, k + 1, 0), t); p.z = surfZ(p.x, p.y) + dz; return p; };
  const RIM = 5.9;
  {
    const main = [], ring = [], minor = [], brace = [], knots = [];
    for (let k = 0; k < 6; k++) {
      for (const [a, b] of [[0.6, 2.4], [2.4, 4.2], [4.2, RIM]]) main.push([hexNode(a, k, a < 1 ? 0.75 : 0.62), hexNode(b, k, 0.62)]);
      ring.push([hexNode(4.2, k), hexNode(4.2, k + 1)], [hexNode(2.1, k), hexNode(2.1, k + 1)], [hexNode(RIM, k), hexNode(RIM, k + 1)]);
      minor.push([hexNode(2.1, k), mid(4.2, k, 0.5, 0.55)], [hexNode(2.1, k + 1), mid(4.2, k, 0.5, 0.55)],
        [mid(4.2, k, 0.5, 0.55), mid(RIM, k, 0.32, 0.55)], [mid(4.2, k, 0.5, 0.55), mid(RIM, k, 0.68, 0.55)]);
    }
    frame.add(girders(main, 0.22, 0.42, M.mstRed), girders(ring, 0.16, 0.24, M.mstRed), girders(minor, 0.13, 0.2, M.mstRed));
    frame.add(cylZ(0.85, 0.7, M.mstRed, 0, 0, DISH_Z + 0.85, 36), cylZ(0.42, 0.5, M.black, 0, 0, DISH_Z + 0.1, 6));
    // yoke side: the hub is tied to the elevation axle
    frame.add(girders([[v(-0.75, 0.5, DISH_Z + 1), v(-0.75, 0.15, 0)], [v(0.75, 0.5, DISH_Z + 1), v(0.75, 0.15, 0)], [v(-0.75, -0.5, DISH_Z + 1), v(-0.75, -0.15, 0)], [v(0.75, -0.5, DISH_Z + 1), v(0.75, -0.15, 0)]], 0.3, 0.45, M.mstRed, UP));
    frame.add(cylX(0.3, 2 * AXLE_X + 1.1, M.steelDark, 0, 0, 0));
    // galvanised bracing: rim and ring nodes back to a node ring, then to the counterweight arms
    const back = [0, 1, 2, 3, 4, 5].map(k => hexNode(3.1, k, 2.0));
    for (let k = 0; k < 6; k++) {
      brace.push([back[k], back[(k + 1) % 6]], [back[k], hexNode(RIM, k, 0.75)], [back[k], hexNode(4.2, k, 0.7)], [back[k], hexNode(2.1, k, 0.7)],
        [back[k], hexNode(4.2, (k + 1) % 6, 0.7)], [back[(k + 1) % 6], hexNode(4.2, k, 0.7)]);
      knots.push(back[k]);
      const s = back[k].x > 0.1 ? 1 : -1;
      brace.push([back[k], v(s * 1.95, Math.sign(back[k].y) * 0.75, 3.1)]);
      if (Math.abs(back[k].x) < 0.1) brace.push([back[k], v(1.95, Math.sign(back[k].y) * 0.75, 3.1)]);
    }
    frame.add(struts(M, brace, 0.065, M.galv), nodes(M, knots, 0.13, M.galv));
    if (M.hi) {
      // gangways across the back of the dish, level when the telescope is parked
      for (const [y, hw] of [[-3.4, 2.6], [-0.6, 3.6], [2.4, 3.2]]) for (const s of [-1, 1]) {
        const x0 = s * 1.5, x1 = s * (1.5 + hw * 0.8), z = surfZ((x0 + x1) / 2, y) + 1.35;
        frame.add(...grate(Math.abs(x1 - x0), 0.7, M, (x0 + x1) / 2, y, z), handrail(M, [v(x0, y, z + 0.35), v(x1, y, z + 0.35), v(x1, y, z - 0.35)], 1.0));
      }
    }
  }
  el.add(bake(frame));

  // ---- Camera support structure ----
  const quad = tagged(new THREE.Group(), 'quad');
  {
    const feet = [30, 150, 210, 330].map(d => { const a = d * Math.PI / 180, x = RIM * Math.cos(a), y = RIM * Math.sin(a); return v(x, y, surfZ(x, y) + 0.45); });
    const top = [[1, 1], [-1, 1], [-1, -1], [1, -1]].map(([sx, sy]) => v(sx * (CAM_HALF + 0.14), sy * (CAM_HALF + 0.14), CAM_Z - 0.35));
    const at = (k, t) => feet[(k + 4) % 4].clone().lerp(top[(k + 4) % 4], t);
    const legs = [], bracing = [], cab = [], joints = [];
    const L = [0.44, 0.76];
    for (let k = 0; k < 4; k++) {
      const n = (k + 1) % 4;
      for (const [a, b] of [[0, L[0]], [L[0], L[1]], [L[1], 1]]) legs.push([at(k, a), at(k, b)]);
      joints.push(at(k, 0.02), at(k, L[0]), at(k, L[1]), at(k, 0.985));
      bracing.push([at(k, L[0]), at(n, L[0])], [at(k, L[1]), at(n, L[1])]);
      bracing.push([at(k, L[0]), at(n, L[1])], [at(n, L[0]), at(k, L[1])]);
      cab.push([at(k, 0.02), at(n, L[0])], [at(n, 0.02), at(k, L[0])], [at(k, L[1]), top[n]], [at(n, L[1]), top[k]]);
    }
    quad.add(pipes(M, legs, 0.12, M.mstRed), struts(M, bracing, 0.055, M.mstRed), ropes(M, cab, 0.014), nodes(M, joints, 0.2, M.mstRed));
    quad.add(girders(top.map((p, k) => [p, top[(k + 1) % 4]]), 0.16, 0.22, M.mstRed));
  }
  el.add(quad);

  // ---- Camera ----
  const camera = tagged(new THREE.Group(), 'camera');
  {
    const H = CAM_HALF - 0.02;
    camera.add(roundBox(M, 2 * H, 2 * H, 1.15, M.camera, 0, 0, CAM_Z - 0.68, 0.06));
    camera.add(box(2.6, 2.6, 0.04, M.dark, 0, 0, CAM_Z - 0.075));
    if (M.hi) {
      const zb = CAM_Z - 1.27;
      for (const s of [-1, 1]) {
        camera.add(roundBox(M, 1.3, 2.6, 0.06, M.camera, s * 0.67, 0, zb, 0.02), box(0.04, 0.35, 0.06, M.steelDark, s * 0.1, 0, zb - 0.05));
        // cooling units on the sides, open shutter panels
        for (let k = 0; k < 4; k++) camera.add(box(0.03, 2.3, 0.04, M.steelDark, s * (H + 0.01), 0, CAM_Z - 0.35 - k * 0.2));
        camera.add(roundBox(M, 0.05, 2.5, 1.2, M.camera, s * (H + 0.06), 0, CAM_Z + 0.62, 0.02));
      }
    }
  }
  const pixels = addCameraFace(camera, CAM_Z, M);
  el.add(bake(camera));

  // ---- Two counterweights on ladder arms, either side of the tower ----
  const counter = tagged(new THREE.Group(), 'counter');
  for (const s of [-1, 1]) {
    const X = s * 1.95, rails = [], rungs = [];
    for (const y of [-0.62, 0.62]) rails.push([v(X, y, -0.5), v(X, y, 3.2)]);
    for (const z of [0.95, 1.75, 2.55]) rungs.push([v(X, -0.6, z), v(X, 0.6, z)]);
    counter.add(girders(rails, 0.34, 0.26, M.mstRed, UP), girders(rungs, 0.26, 0.18, M.mstRed));
    counter.add(roundBox(M, 0.42, 1.5, 0.9, M.mstRed, X, 0, -0.1, 0.05), cylX(0.52, 0.5, M.mstRed, X, 0, 0), cylX(0.36, 0.58, M.steelDark, X, 0, 0));
    counter.add(roundBox(M, 0.8, 1.9, 0.35, M.mstRed, X + s * 0.1, 0, 3.3));
    counter.add(roundBox(M, 1.25, 2.3, 2.1, M.mstRed, X + s * 0.32, 0, 4.5, 0.05));
    if (M.hi) {
      for (const [y, h] of [[-1.0, 0.2], [1.0, 0.2]]) counter.add(roundBox(M, 1.33, h, 2.16, M.mstRed, X + s * 0.32, y, 4.5, 0.03));
      for (const z of [3.55, 5.45]) counter.add(roundBox(M, 1.33, 2.3, 0.2, M.mstRed, X + s * 0.32, 0, z, 0.03));
      for (let k = 0; k < 7; k++) counter.add(box(0.03, 0.03, 1.7, M.black, X + s * 0.95, -0.72 + k * 0.24, 4.5)); // stacked plates
      for (const y of [-0.6, 0, 0.6]) counter.add(cylZ(0.03, 0.4, M.galv, X + s * 0.32, y, 5.72, 8));
    }
  }
  el.add(bake(counter));

  // ---- Head and yokes (turn with azimuth) ----
  const head = tagged(new THREE.Group(), 'head');
  head.add(cyl(1.12, 1.12, 0.16, M.steelDark, 0, TOWER_H + 0.1, 0, 48), cyl(1.05, 0.95, 0.4, M.mstRed, 0, TOWER_H + 0.36, 0, 48));
  head.add(roundBox(M, 2.1, 0.55, 1.7, M.mstRed, 0, TOWER_H + 0.62, PIVOT_Z * 0.5, 0.08));
  for (const s of [-1, 1]) {
    head.add(roundBox(M, 0.32, 1.55, 1.25, M.mstRed, s * AXLE_X, PIVOT_H - 0.42, PIVOT_Z, 0.06), cylX(0.62, 0.34, M.mstRed, s * AXLE_X, PIVOT_H, PIVOT_Z), cylX(0.4, 0.4, M.steelDark, s * AXLE_X, PIVOT_H, PIVOT_Z));
    if (M.hi) head.add(cylX(0.17, 0.5, M.steelDark, s * (AXLE_X - 0.35), PIVOT_H - 0.75, PIVOT_Z + 0.75), cyl(0.12, 0.12, 0.45, M.steelDark, s * 0.75, TOWER_H + 0.55, 0.85, 16));
  }
  az.add(bake(head));

  // ---- Fixed: tower, foundation ----
  const tower = tagged(new THREE.Group(), 'tower');
  {
    tower.add(cyl(TOWER_R * 1.02, TOWER_R, TOWER_H, M.mstRed, 0, TOWER_H / 2, 0, 72));
    for (const y of [3.0, 6.1, TOWER_H - 0.06]) tower.add(cyl(TOWER_R * 1.025, TOWER_R * 1.025, y > 8 ? 0.14 : 0.035, M.mstRed, 0, y, 0, 72));
    tower.add(cyl(1.32, 1.32, 0.09, M.mstRed, 0, 0.27, 0, 72));
    tower.add(roundBox(M, 0.9, 2.0, 0.12, M.mstRed, 0, 1.5, TOWER_R + 0.02, 0.04), roundBox(M, 0.74, 1.8, 0.1, M.mstRed, 0, 1.5, TOWER_R + 0.06, 0.03), box(0.06, 0.18, 0.06, M.steelDark, 0.28, 1.45, TOWER_R + 0.14));
    tower.add(box(8, 0.7, 8, M.concrete, 0, -0.12, 0), box(1.1, 0.24, 0.7, M.galv, 0, 0.35, TOWER_R + 0.45));
    if (M.hi) tower.add(boltCircle(M, 1.22, 48, 0.035, 0.12, M.galv, 0.36), box(0.36, 0.3, 0.04, M.steelDark, 0, 0.95, TOWER_R + 0.12));
  }
  root.add(bake(tower));

  const shelter = tagged(new THREE.Group(), 'shelter');
  {
    const x0 = -7.2, x1 = -4.6, z0 = -0.6, z1 = 2.6, h = 2.9, posts = [];
    for (const [x, z] of [[x0, z0], [x1, z0], [x0, z1], [x1, z1]]) posts.push([v(x, 0, z), v(x, h + (x === x0 ? 0 : 0.25), z)]);
    shelter.add(girders(posts, 0.1, 0.1, M.mstRed));
    const roof = roundBox(M, x1 - x0 + 0.8, 0.07, z1 - z0 + 0.8, M.mstRed, (x0 + x1) / 2, h + 0.16, (z0 + z1) / 2, 0.02);
    roof.rotation.z = Math.atan2(0.25, x1 - x0);
    shelter.add(roof);
    [2.1, 1.9, 1.7, 1.4].forEach((hc, i) => {
      const z = z0 + 0.45 + i * 0.75;
      shelter.add(roundBox(M, 0.8, hc, 0.7, M.camera, -6, 0.22 + hc / 2, z, 0.02));
      if (M.hi) shelter.add(box(0.02, hc - 0.15, 0.6, M.camera, -5.59, 0.22 + hc / 2, z), box(0.04, 0.14, 0.03, M.steelDark, -5.57, 0.3 + hc / 2, z + 0.22));
    });
    shelter.add(box(4.2, 0.62, 4.6, M.concrete, -6, -0.1, 1));
  }
  root.add(bake(shelter));

  // ---- Camera maintenance stand, on its own foundation to the north ----
  const stand = tagged(new THREE.Group(), 'stand'), SZ = -18.5;
  {
    const s0 = [], y = 0.32;
    for (const x of [-1.3, 1.3]) {
      s0.push([v(x, y + 0.1, SZ - 2), v(x, y + 0.1, SZ + 2)], [v(x, y, SZ - 1.4), v(x, y + 1.5, SZ - 1.4)], [v(x, y, SZ + 1.2), v(x, y + 0.9, SZ + 1.2)], [v(x, y + 1.5, SZ - 1.4), v(x, y + 0.9, SZ + 1.2)], [v(x, y + 0.1, SZ + 1.9), v(x, y + 0.9, SZ + 1.2)]);
    }
    for (const [yy, z] of [[y + 0.1, SZ - 1.9], [y + 0.1, SZ + 1.9], [y + 1.4, SZ - 1.4], [y + 0.85, SZ + 1.2]]) s0.push([v(-1.3, yy, z), v(1.3, yy, z)]);
    stand.add(girders(s0, 0.14, 0.18, M.mstRed, UP), box(5, 0.72, 5.6, M.concrete, 0, -0.04, SZ));
  }
  root.add(bake(stand));

  return {
    kind: 'MST', info: MST_INFO, root, az, el, pixels, pixPts: cameraFace.pts, camR: 1.2, pixPitch: CAM_PIX_PITCH, F, camZ: CAM_Z, dishZ: DISH_Z, pivotH: PIVOT_H,
    labelHeight: 30, slewRate: 4, // illustrative; MSTs slew more slowly than LSTs
    parts: { mirrors, frame, quad },
    facetPts, surfZ, focus,
    pads: [[0, 0, 6.2], [-6, 1, 4], [0, SZ, 4.2]],
  };
}
