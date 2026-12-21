// Modelling kit shared by the telescope builders. Needs three.js r128 and common.js.
// M.hi (from makeMaterials) picks full detail or the lighter geometry used on the array pages.

// ---- Struts and nodes ----
// Tapered ends, like the conical fittings of a space-frame strut
const strutGeoHi = (() => {
  const g = new THREE.LatheGeometry([[0.4, -0.5], [0.42, -0.488], [1, -0.455], [1, 0.455], [0.42, 0.488], [0.4, 0.5]].map(p => new THREE.Vector2(...p)), 10);
  return g;
})();
const strutGeoLo = new THREE.CylinderGeometry(1, 1, 1, 6, 1, true);
const tubeGeoHi = new THREE.CylinderGeometry(1, 1, 1, 14);
const nodeGeoHi = new THREE.SphereGeometry(1, 14, 10), nodeGeoLo = new THREE.OctahedronGeometry(1, 1);

function memberMesh(geo, segs, radius, mat) {
  const mesh = new THREE.InstancedMesh(geo, mat, segs.length);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = v(0, 0, 0), mid = v(0, 0, 0), dir = v(0, 0, 0);
  segs.forEach(([a, b], i) => {
    dir.subVectors(b, a);
    const len = dir.length();
    q.setFromUnitVectors(UP, dir.normalize());
    mesh.setMatrixAt(i, m.compose(mid.addVectors(a, b).multiplyScalar(0.5), q, s.set(radius, len, radius)));
  });
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}
const struts = (M, segs, r, mat) => memberMesh(M.hi ? strutGeoHi : strutGeoLo, segs, r, mat);  // tapered ends
const pipes = (M, segs, r, mat) => memberMesh(M.hi ? tubeGeoHi : strutGeoLo, segs, r, mat);     // plain tubes
function nodes(M, pts, r, mat) {
  const mesh = new THREE.InstancedMesh(M.hi ? nodeGeoHi : nodeGeoLo, mat, pts.length), m = new THREE.Matrix4();
  pts.forEach((p, i) => mesh.setMatrixAt(i, m.makeScale(r, r, r).setPosition(p)));
  mesh.castShadow = M.hi; mesh.receiveShadow = true;
  return mesh;
}
// Thin tension members: real tubes up close, lines on the array pages
const ropes = (M, segs, r = 0.018, mat = M.ropeDark) => M.hi ? memberMesh(unitCyl, segs, r, mat) : lines([].concat(...segs), M.rope);

// Box girders: square section given by width (across) and depth (along `out`), oriented so depth follows `out`
function girders(segs, width, depth, mat, out = v(0, 0, 1)) {
  const mesh = new THREE.InstancedMesh(unitBox, mat, segs.length);
  const m = new THREE.Matrix4(), y = v(0, 0, 0), x = v(0, 0, 0), z = v(0, 0, 0);
  segs.forEach(([a, b], i) => {
    y.subVectors(b, a); const len = y.length(); y.normalize();
    x.crossVectors(y, out);
    if (x.lengthSq() < 1e-6) x.set(1, 0, 0);
    x.normalize(); z.crossVectors(x, y);
    m.makeBasis(x.clone().multiplyScalar(width), y.clone().multiplyScalar(len), z.clone().multiplyScalar(depth)).setPosition((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
    mesh.setMatrixAt(i, m);
  });
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}

// ---- Solids ----
// Box with bevelled edges, so that they catch the light
function roundBox(M, w, h, d, mat, x, y, z, b = 0.05) {
  if (!M.hi) return box(w, h, d, mat, x, y, z);
  b = Math.min(b, w / 3, h / 3, d / 3);
  const s = new THREE.Shape(), a = w / 2 - b, c = h / 2 - b;
  s.moveTo(-a, -c); s.lineTo(a, -c); s.lineTo(a, c); s.lineTo(-a, c); s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: d - 2 * b, bevelEnabled: true, bevelSize: b, bevelThickness: b, bevelSegments: 2, curveSegments: 2 });
  g.translate(0, 0, -(d / 2 - b));
  const mesh = new THREE.Mesh(g, mat);
  mesh.position.set(x, y, z);
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}
function solid(geo, mat, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = m.receiveShadow = true;
  return m;
}
const cyl = (r0, r1, h, mat, x, y, z, seg = 40) => solid(new THREE.CylinderGeometry(r1, r0, h, seg), mat, x, y, z); // r0 at the bottom
function cylX(r, len, mat, x, y, z, seg = 32) { const c = cyl(r, r, len, mat, x, y, z, seg); c.rotation.z = Math.PI / 2; return c; }
function cylZ(r, len, mat, x, y, z, seg = 32) { const c = cyl(r, r, len, mat, x, y, z, seg); c.rotation.x = Math.PI / 2; return c; }
// Ring of revolution about y from a closed (r, y) profile, listed counter-clockwise. Sharp edges.
function revolve(profile, mat, seg = 120) {
  return profile.map((a, i) => {
    const b = profile[(i + 1) % profile.length], len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const nr = (b[1] - a[1]) / len, ny = -(b[0] - a[0]) / len, pos = [], nor = [], uv = [], idx = [];
    for (let k = 0; k <= seg; k++) {
      const t = k / seg * Math.PI * 2, c = Math.cos(t), s = Math.sin(t);
      pos.push(a[0] * c, a[1], a[0] * s, b[0] * c, b[1], b[0] * s);
      nor.push(nr * c, ny, nr * s, nr * c, ny, nr * s);
      uv.push(k / 8, 0, k / 8, len);
      if (k) { const q = 2 * k; idx.push(q - 2, q - 1, q, q, q - 1, q + 1); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    return solid(g, mat);
  });
}

// Bolts (or anything small) on a circle in the horizontal plane
function boltCircle(M, R, n, r, h, mat, y) {
  const mesh = new THREE.InstancedMesh(new THREE.CylinderGeometry(1, 1, 1, 6), mat, n), m = new THREE.Matrix4(), q = new THREE.Quaternion();
  for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2; mesh.setMatrixAt(i, m.compose(v(R * Math.cos(a), y, R * Math.sin(a)), q, v(r, h, r))); }
  mesh.castShadow = true;
  return mesh;
}

// ---- Mirror facets ----
// Hexagonal panel facing -Z with a concave front of radius `roc`, pointing vertices along ±y.
// Material groups: 0 edge, 1 mirror, 2 back.
function facetGeometry(flat, thick, roc, rings) {
  const R = flat / Math.sqrt(3), pos = [], nor = [], uv = [], groups = [[], [], []];
  const corner = (k) => { const a = Math.PI / 2 + k * Math.PI / 3; return [R * Math.cos(a), R * Math.sin(a)]; };
  const front = (x, y) => ({ p: [x, y, -(x * x + y * y) / (2 * roc)], n: v(-x / roc, -y / roc, -1).normalize().toArray() });
  const tri = (g, A, B, C) => {
    const a = v(...A.p), b = v(...B.p), c = v(...C.p), f = b.clone().sub(a).cross(c.clone().sub(a));
    if (f.dot(v(...A.n)) < 0) [B, C] = [C, B];
    groups[g].push(A, B, C);
  };
  for (let k = 0; k < 6; k++) {
    const [ax, ay] = corner(k), [bx, by] = corner(k + 1);
    const at = (i, j) => front((ax * (i - j) + bx * j) / rings, (ay * (i - j) + by * j) / rings);
    for (let i = 0; i < rings; i++) for (let j = 0; j <= i; j++) {
      tri(1, at(i, j), at(i + 1, j), at(i + 1, j + 1));
      if (j < i) tri(1, at(i, j), at(i + 1, j + 1), at(i, j + 1));
    }
    const ez = front(ax, ay).p[2], n = [Math.cos(Math.PI / 2 + (k + 0.5) * Math.PI / 3), Math.sin(Math.PI / 2 + (k + 0.5) * Math.PI / 3), 0];
    const P = (x, y, z, nn = n) => ({ p: [x, y, z], n: nn });
    tri(0, P(ax, ay, ez), P(bx, by, ez), P(bx, by, thick)); tri(0, P(ax, ay, ez), P(bx, by, thick), P(ax, ay, thick));
    tri(2, P(0, 0, thick, [0, 0, 1]), P(ax, ay, thick, [0, 0, 1]), P(bx, by, thick, [0, 0, 1]));
  }
  const geo = new THREE.BufferGeometry();
  let start = 0;
  groups.forEach((list, g) => {
    for (const { p, n } of list) { pos.push(...p); nor.push(...n); uv.push(p[0] / flat + 0.5, p[1] / flat + 0.5); }
    geo.addGroup(start, list.length, g); start += list.length;
  });
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  return geo;
}
// place(x, y) -> { p, n }: facet centre and the direction it faces
function facetMesh(M, pts, place, flat, thick, roc) {
  const mesh = new THREE.InstancedMesh(facetGeometry(flat, thick, roc, M.hi ? 4 : 1), [M.steelDark, M.mirror, M.mirrorBack], pts.length);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), one = v(1, 1, 1);
  pts.forEach(([x, y], i) => {
    const { p, n } = place(x, y);
    mesh.setMatrixAt(i, m.compose(p, q.setFromUnitVectors(v(0, 0, -1), n), one));
  });
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}

// ---- Platforms, railings, stairs ----
function grate(w, d, M, x, y, z, frame = M.galv) {
  const g = new THREE.PlaneGeometry(w, d), uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w * 2.5, uv.getY(i) * d * 2.5);
  g.rotateX(-Math.PI / 2);
  const out = [solid(g, M.grating, x, y, z)];
  for (const s of [-1, 1]) out.push(box(w, 0.16, 0.06, frame, x, y - 0.06, z + s * d / 2), box(0.06, 0.16, d, frame, x + s * w / 2, y - 0.06, z));
  return out;
}
// Handrail with a mid rail along a polyline of floor points
function handrail(M, path, h = 1.1, mat = M.galv) {
  const segs = [];
  for (let i = 0; i < path.length - 1; i++) {
    const a = path[i], b = path[i + 1], n = Math.max(1, Math.round(a.distanceTo(b) / 1.4));
    for (const t of [h, h * 0.66, h * 0.33]) segs.push([a.clone().setY(a.y + t), b.clone().setY(b.y + t)]);
    for (let k = 0; k <= n; k++) { const p = a.clone().lerp(b, k / n); segs.push([p, p.clone().setY(p.y + h)]); }
  }
  return M.hi ? memberMesh(unitCyl, segs, 0.022, mat) : lines([].concat(...segs), M.rail);
}
const rect = (x0, x1, z0, z1, y) => [v(x0, y, z0), v(x1, y, z0), v(x1, y, z1), v(x0, y, z1), v(x0, y, z0)];
// Straight flight from a to b (centre line), width w across `side`
function stairs(M, a, b, w, side, mat = M.galv) {
  const g = new THREE.Group(), o = side.clone().multiplyScalar(w / 2);
  g.add(girders([[a.clone().add(o), b.clone().add(o)], [a.clone().sub(o), b.clone().sub(o)]], 0.05, 0.22, mat, UP));
  const n = Math.max(2, Math.round(Math.abs(b.y - a.y) / (M.hi ? 0.2 : 0.5))), steps = [];
  for (let i = 0; i <= n; i++) { const p = a.clone().lerp(b, i / n); steps.push([p.clone().add(o), p.clone().sub(o)]); }
  const run = v(b.x - a.x, 0, b.z - a.z).normalize();
  g.add(girders(steps, 0.03, 0.24, mat, run));
  g.add(handrail(M, [a.clone().add(o), b.clone().add(o)]), handrail(M, [a.clone().sub(o), b.clone().sub(o)]));
  return g.children.slice();
}

// ---- Scale references ----
function person(M, vest = 0xd8f000) {
  const g = new THREE.Group(), c = (hex, r = 0.8) => new THREE.MeshStandardMaterial({ color: srgb(hex), roughness: r });
  const trousers = c(0x27303d), top = c(vest, 0.7), skin = c(0xb98a68), helmet = c(0xf4f4f2, 0.35), boots = c(0x1c1a18);
  const limb = (a, b, r, m) => { const x = memberMesh(new THREE.CylinderGeometry(1, 0.85, 1, 10), [[a, b]], r, m); return x; };
  for (const s of [-1, 1]) {
    g.add(limb(v(s * 0.1, 0.08, 0), v(s * 0.09, 0.88, 0), 0.085, trousers), solid(new THREE.BoxGeometry(0.1, 0.09, 0.27), boots, s * 0.1, 0.045, 0.04));
    g.add(limb(v(s * 0.29, 0.86, 0.04), v(s * 0.21, 1.42, 0), 0.05, top), solid(new THREE.SphereGeometry(0.05, 10, 8), skin, s * 0.29, 0.82, 0.05));
  }
  const torso = solid(new THREE.CylinderGeometry(0.2, 0.16, 0.62, 14), top, 0, 1.17, 0); torso.scale.z = 0.62;
  const head = solid(new THREE.SphereGeometry(0.105, 16, 12), skin, 0, 1.61, 0);
  const hat = solid(new THREE.SphereGeometry(0.135, 18, 8, 0, Math.PI * 2, 0, Math.PI / 2), helmet, 0, 1.635, 0);
  g.add(torso, solid(new THREE.CylinderGeometry(0.055, 0.06, 0.12, 10), skin, 0, 1.51, 0), head, hat, solid(new THREE.CylinderGeometry(0.17, 0.17, 0.012, 20), helmet, 0, 1.64, 0.02));
  return g;
}
// Corrugated shipping container, origin at the centre of its base
function container(M, L = 6.06, H = 2.6, W = 2.44, mat = M.camera) {
  const g = new THREE.Group();
  g.add(box(L - 0.06, H - 0.1, W - 0.06, mat, 0, H / 2, 0));
  const ribs = [], n = Math.round(L / 0.28);
  for (const s of [-1, 1]) for (let i = 1; i < n; i++) ribs.push([v(-L / 2 + i * L / n, 0.18, s * (W / 2 - 0.02)), v(-L / 2 + i * L / n, H - 0.18, s * (W / 2 - 0.02))]);
  if (M.hi) g.add(girders(ribs, 0.12, 0.05, mat));
  const f = [], c = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => [a * L / 2, b * W / 2]);
  for (let k = 0; k < 4; k++) {
    const [x, z] = c[k], [x2, z2] = c[(k + 1) % 4];
    f.push([v(x, 0, z), v(x, H, z)], [v(x, 0.06, z), v(x2, 0.06, z2)], [v(x, H - 0.06, z), v(x2, H - 0.06, z2)]);
  }
  g.add(girders(f, 0.13, 0.13, mat));
  return g;
}

// ---- Baking ----
// Merge the plain meshes of a tagged group into one mesh per material, to keep draw calls low.
function bake(group) {
  const buckets = new Map();
  for (const c of group.children.slice()) {
    if (!c.isMesh || c.isInstancedMesh || Array.isArray(c.material) || c.material.transparent) continue;
    c.updateMatrix();
    const g = (c.geometry.index ? c.geometry.toNonIndexed() : c.geometry.clone()).applyMatrix4(c.matrix);
    if (!buckets.has(c.material)) buckets.set(c.material, []);
    buckets.get(c.material).push(g);
    group.remove(c);
  }
  for (const [mat, list] of buckets) {
    const n = list.reduce((s, g) => s + g.attributes.position.count, 0), out = new THREE.BufferGeometry();
    for (const [name, k] of [['position', 3], ['normal', 3], ['uv', 2]]) {
      const arr = new Float32Array(n * k);
      let o = 0;
      for (const g of list) { if (g.attributes[name]) arr.set(g.attributes[name].array, o); o += g.attributes.position.count * k; }
      out.setAttribute(name, new THREE.BufferAttribute(arr, k));
    }
    const m = new THREE.Mesh(out, mat);
    m.castShadow = m.receiveShadow = true;
    group.add(m);
  }
  return group;
}

// One slewing step (degrees in azimuth and elevation). An LST first lifts its camera off the access
// tower (t.clearEl) before turning, and turns back above it before parking.
function slewStep(t, curEl, dAz, wantEl, step) {
  const turning = Math.abs(dAz) > 0.05, guard = t.clearEl != null && turning;
  if (guard) wantEl = Math.max(wantEl, t.clearEl);
  const dEl = wantEl - curEl;
  return [guard && curEl < t.clearEl - 0.1 ? 0 : Math.sign(dAz) * Math.min(Math.abs(dAz), step), Math.sign(dEl) * Math.min(Math.abs(dEl), step * 0.5)];
}
