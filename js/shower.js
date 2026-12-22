// An air shower made of particle tracks, and the Cherenkov light it sends to the ground.
// Needs three.js. The cascade is a small Monte Carlo of its own, not CORSIKA:
// - electrons and positrons split after 0.6 of a radiation length (36.7 g/cm²) on average, photons after 9/7 of that, and
//   share their energy at random, down to 83 MeV (critical energy in air), where they die out; 0.6 puts the maximum
//   near the depth X0 ln(E / 83 MeV) of real showers;
// - electrons are deflected by multiple scattering, 21 MeV / E per square root of a radiation length;
// - a proton makes pions: neutral ones feed electromagnetic cascades, charged ones interact again or decay to muons;
// - branches are thinned at random when a shower holds more particles than can be drawn;
// - Cherenkov photons leave the tracks at the Cherenkov angle of the local air density.
// Distances are metres. "Front" is the distance travelled since the shower started, at the speed of light.

const mulberry = (a) => () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };

// { E (TeV), primary: 'gamma' | 'proton', s: unit vector towards the source, I: impact point, siteAlt (m a.s.l.),
//   hFirst (m a.s.l., optional), seed, maxTracks, photons, groundY(x, z),
//   spread: how many times wider than in the model the tracks are drawn;
//   pair: { half (m), dir }: draw the first electron and positron this far apart, along dir, so that they show as two }
function simulateTracks({ E, primary = 'gamma', s, I, siteAlt, hFirst, seed = 1, maxTracks = 14000, photons = 7000, spread = 1, pair, groundY }) {
  const rnd = mulberry(seed), X_SEA = 1030, H = 7600, X0 = 36.7, EC = 0.083, sin = Math.max(0.2, s.y), GeV = E * 1000;
  const depth = (d) => X_SEA * Math.exp(-(siteAlt + d * sin) / H) / sin;            // slant depth at distance d from the ground
  const distAt = (X) => (H * Math.log(X_SEA / (X * sin)) - siteAlt) / sin;
  const expo = () => -Math.log(1 - rnd()), gauss = () => Math.sqrt(-2 * Math.log(1 - rnd())) * Math.cos(2 * Math.PI * rnd());
  const d0 = hFirst ? (hFirst - siteAlt) / sin : distAt((primary === 'gamma' ? 47 : 80) * Math.max(0.12, expo()));
  // particle: [kind, energy GeV, distance to ground, x, y, slope x, slope y, weight]; kinds: 0 photon, 1 electron, 2 muon, 3 hadron
  let segs = []; const stack = [];
  // Thinning, as in CORSIKA: below the energy "thin" each splitting keeps its branches with a probability equal to
  // their share of the energy, and the survivors count for more. Showers up to about 1 TeV are drawn in full.
  let thin = 0, parent = null;
  for (const full = (th) => GeV / th * (2 + 2.2 * Math.log(th / EC)); GeV * 27 > maxTracks && full(Math.max(thin, 0.1)) > maxTracks * 0.8;) thin = Math.max(0.1, thin * 1.15);
  const push = (k, e, d, x, y, ax, ay) => {
    let w = parent[7];
    if (k < 2 && e < thin) { const p = Math.min(1, e / Math.min(thin, parent[1])); if (rnd() > p) return; w /= p; }
    stack.push([k, e, d, x, y, ax, ay, w, parent[8]]);
  };
  const track = (p, d1, bend) => {
    let [k, e, d, x, y, ax, ay] = p; d1 = Math.max(0, d1);
    const L = d - d1, x1 = x + ax * L, y1 = y + ay * L;
    segs.push([k, e, d, x, y, d1, x1, y1, p[7], p[8]]);
    if (bend) { ax += bend * gauss(); ay += bend * gauss(); }
    return [x1, y1, ax, ay];
  };
  if (primary === 'gamma') { stack.push([1, GeV * 0.6, d0, 0, 0, 0, 0, 1, 1], [1, GeV * 0.4, d0, 0, 0, 0, 0, 1, -1]); } else stack.push([4, GeV, d0, 0, 0, 0, 0, 1, 0]);
  while (stack.length && segs.length < maxTracks) {
    const p = parent = stack.pop(), [k, e, d] = p, X = depth(d);
    if (k === 0 || k === 1) {
      const t = 0.6 * (k === 0 ? 9 / 7 * expo() : 0.25 + 0.75 * expo()), dead = e < EC, bend = k === 1 ? 0.021 / Math.max(e, 0.02) * Math.sqrt(t) : 0;
      const [x, y, ax, ay] = track(p, distAt(X + X0 * (dead ? 0.6 : t)), Math.min(0.5, bend));
      const left = k === 1 ? e - EC * t : e, dn = Math.max(0, distAt(X + X0 * (dead ? 0.6 : t)));
      if (dead || dn <= 0 || left < 0.02) continue;
      const u = 0.08 + 0.84 * rnd(), o = 0.0006 / Math.max(0.02, left) * gauss();
      push(1, left * u, dn, x, y, ax + o, ay); push(k === 0 ? 1 : 0, left * (1 - u), dn, x, y, ax - o, ay);
    } else if (k === 2) {
      track(p, 0, 0);                                                                 // muons reach the ground
    } else {                                                                          // hadron, or the primary proton (4)
      const dn = k === 4 ? d : Math.max(0, distAt(X + 100 * expo()));
      const [x, y, ax, ay] = k === 4 ? [0, 0, 0, 0] : track(p, dn, 0);
      if (dn <= 0) continue;
      if (k === 3 && e < 20) { push(2, e * 0.75, dn, x, y, ax + 0.03 / Math.max(e, 1) * gauss(), ay + 0.03 / Math.max(e, 1) * gauss()); continue; }
      const n = Math.min(26, Math.round(5 + 2.2 * Math.log(e)));                      // secondaries, about a third neutral pions
      const share = Array.from({ length: n }, expo), sum = share.reduce((a, b) => a + b, 0) * 1.15;
      for (const w of share) {
        const en = e * w / sum, pt = 0.35 * Math.sqrt(expo()), ph = 2 * Math.PI * rnd(), th = Math.min(0.35, pt / Math.max(en, 0.3)), sx = ax + th * Math.cos(ph), sy = ay + th * Math.sin(ph);
        if (rnd() < 0.34) { push(0, en / 2, dn, x, y, sx + 0.07 / Math.max(en, 0.5) * gauss(), sy); push(0, en / 2, dn, x, y, sx - 0.07 / Math.max(en, 0.5) * gauss(), sy); }
        else if (en > 1.5) push(3, en, dn, x, y, sx, sy);
      }
    }
  }
  // depth at which the shower holds the most charged particles
  const hist = new Float64Array(110);
  for (const [k, , d, , , d1, , , w] of segs) if (k === 1) for (let i = Math.ceil(depth(d) / 10); i <= depth(d1) / 10 && i < 110; i++) hist[i] += w;
  const xMax = 10 * hist.indexOf(Math.max(...hist)), nMax = Math.max(...hist);
  segs.push([4, GeV, d0 + 25000, 0, 0, d0, 0, 0, 1, 0]);                                 // the primary, on its way in
  // ---- to world coordinates ----
  const U = new THREE.Vector3(0, 1, 0).cross(s).normalize(), V = s.clone().cross(U);
  const at = (d, x, y, o, i) => { o[i] = I.x + s.x * d + U.x * x + V.x * y; o[i + 1] = I.y + s.y * d + U.y * x + V.y * y; o[i + 2] = I.z + s.z * d + U.z * x + V.z * y; };
  // The two halves of the shower start apart and close up again as they widen
  const [pu, pv] = pair ? [pair.dir.dot(U), pair.dir.dot(V)].map((c, _, a) => c / Math.hypot(...a)) : [0, 0];
  const apart = (d) => { const F = Math.max(0, d0 - d); return pair ? pair.half * (1 - Math.exp(-F / 260)) * Math.exp(-F / 7000) : 0; };
  if (pair) segs = segs.flatMap((g) => { // the first two tracks are long: cut them up, so that they can bend
    const [k, e, d, x, y, d1, x1, y1, w, side] = g; if (d < d0 || !side) return [g];
    const F = [0, 40, 80, 130, 190, 270, 370, 500, 700, 1000, 1500, 2300, 3500, 5000, 7000, 10000].filter((f) => f < d0 - d1).concat(d0 - d1), at = (f) => f / (d0 - d1);
    return F.slice(1).map((f, i) => [k, e, d0 - F[i], x + (x1 - x) * at(F[i]), y + (y1 - y) * at(F[i]), d0 - f, x + (x1 - x) * at(f), y + (y1 - y) * at(f), w, side]);
  });
  const N = segs.length, a = new Float32Array(3 * N), b = new Float32Array(3 * N), t = new Float32Array(2 * N), kind = new Float32Array(N), light = [];
  let total = 0;
  segs.forEach(([k, e, d, x, y, d1, x1, y1, w, side], i) => {
    const o = side * apart(d), o1 = side * apart(d1);
    at(d, x * spread + o * pu, y * spread + o * pv, a, 3 * i); at(d1, x1 * spread + o1 * pu, y1 * spread + o1 * pv, b, 3 * i); t[2 * i] = d0 - d; t[2 * i + 1] = d0 - d1; kind[i] = k;
    const h = siteAlt + 0.5 * (d + d1) * sin, eta = 2.92e-4 * Math.exp(-h / 8400), min = 0.000511 / Math.sqrt(2 * eta);   // Cherenkov threshold
    if ((k === 1 && e > min) || (k === 2 && e > 207 * min)) { total += w * (depth(d1) - depth(d)); light.push([total, i]); }
  });
  // ---- Cherenkov photons: start on a track, end on the ground ----
  const P = light.length ? photons : 0, pa = new Float32Array(3 * P), pb = new Float32Array(3 * P), pt = new Float32Array(2 * P), v3 = new THREE.Vector3(), dir = new THREE.Vector3();
  let n = 0;
  for (let j = 0; j < P; j++) {
    const w = rnd() * total; let lo = 0, hi = light.length - 1;
    while (lo < hi) { const m = (lo + hi) >> 1; if (light[m][0] < w) lo = m + 1; else hi = m; }
    const [, , d, x, y, d1, x1, y1] = segs[light[lo][1]], f = rnd(), dd = d + (d1 - d) * f;
    const eta = 2.92e-4 * Math.exp(-(siteAlt + dd * sin) / 8400), th = Math.sqrt(2 * eta), ph = 2 * Math.PI * rnd(), L = Math.max(1, d - d1);
    const sx = (x1 - x) / L + th * Math.cos(ph), sy = (y1 - y) / L + th * Math.sin(ph);
    at(dd, x + (x1 - x) * f, y + (y1 - y) * f, pa, 3 * n);
    dir.copy(s).negate().addScaledVector(U, sx).addScaledVector(V, sy).normalize();
    v3.set(pa[3 * n], pa[3 * n + 1], pa[3 * n + 2]);
    let len = (I.y - v3.y) / dir.y;
    if (dir.y > -0.1 || len <= 0) continue;
    if (groundY) for (let q = 0; q < 2; q++) len = (groundY(v3.x + dir.x * len, v3.z + dir.z * len) + 0.5 - v3.y) / dir.y;
    if (Math.hypot(v3.x + dir.x * len - I.x, v3.z + dir.z * len - I.z) > 1500) continue;
    v3.addScaledVector(dir, len); pb.set([v3.x, v3.y, v3.z], 3 * n);
    if (spread !== 1) at(dd, (x + (x1 - x) * f) * spread, (y + (y1 - y) * f) * spread, pa, 3 * n); pt[2 * n] = d0 - dd; pt[2 * n + 1] = d0 - dd + len; n++;
  }
  return { N, a, b, t, kind, d0, xMax, nMax, photons: { n, a: pa.slice(0, 3 * n), b: pb.slice(0, 3 * n), t: pt.slice(0, 2 * n) } };
}

// The drawing: tracks as thin lines with a bright head, particles and photons as glowing points
function makeShowerView(scene) {
  const U = { front: { value: -1 }, tail: { value: 1500 }, trace: { value: 0.12 }, gain: { value: 1 }, px: { value: Math.min(devicePixelRatio, 2) }, dot: { value: 1 }, blue: { value: 1 }, linger: { value: 60 } };
  // photon, electron, muon, hadron, primary
  const COLOURS = 'vec3 tint(float k){ return k < 0.5 ? vec3(0.16, 0.34, 1.0) : k < 1.5 ? vec3(0.24, 0.55, 1.0) : k < 2.5 ? vec3(0.55, 1.0, 0.66)  : k < 3.5 ? vec3(1.0, 0.66, 0.36) : vec3(1.0); }';
  const opts = { uniforms: U, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false };
  const lines = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.ShaderMaterial(Object.assign({}, opts, {
    vertexShader: `attribute float when, kind; varying float vT; varying vec3 vC; ${COLOURS} void main(){ vT = when; vC = tint(kind); gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }`,
    fragmentShader: 'uniform float front, tail, trace, gain; varying float vT; varying vec3 vC; void main(){ float d = front - vT; if (d < 0.0) discard; gl_FragColor = vec4(vC * gain * (trace + 0.75 * exp(-d / tail)), 1.0); }',
  })));
  const dots = (body, colour) => new THREE.Points(new THREE.BufferGeometry(), new THREE.ShaderMaterial(Object.assign({}, opts, {
    vertexShader: `uniform float front, px, dot, gain, blue, linger; attribute vec3 to; attribute vec2 when; attribute float kind; varying vec3 vC; ${COLOURS}
      void main(){ float f = (front - when.x) / max(when.y - when.x, 1.0); float a = 1.0; vec3 p = mix(position, to, clamp(f, 0.0, 1.0)); ${body}
        vec4 m = viewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * m; if (a <= 0.003) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
        vC = ${colour} * a * gain; }`,
    fragmentShader: 'varying vec3 vC; void main(){ float r = 2.0 * length(gl_PointCoord - 0.5); if (r > 1.0) discard; float g = pow(1.0 - r, 2.0); gl_FragColor = vec4(vC * g, 1.0); }',
  })));
  const heads = dots('if (f < 0.0 || f > 1.0) a = 0.0; gl_PointSize = dot * px * 5.0;', 'tint(kind) * 0.55');
  const rain = dots('if (f < 0.0) a = 0.0; if (f > 1.0) a = exp(-(front - when.y) / linger); gl_PointSize = dot * px * 3.2;', 'vec3(0.16, 0.42, 1.0) * blue');
  for (const o of [lines, heads, rain]) { o.frustumCulled = false; o.visible = false; o.renderOrder = 3; scene.add(o); }
  const set = (g, name, arr, k) => g.setAttribute(name, new THREE.BufferAttribute(arr, k));
  return {
    U, lines, heads, rain,
    load(sh) {
      const g = new THREE.BufferGeometry(), pos = new Float32Array(6 * sh.N), kind = new Float32Array(2 * sh.N);
      for (let i = 0; i < sh.N; i++) for (let c = 0; c < 3; c++) { pos[6 * i + c] = sh.a[3 * i + c]; pos[6 * i + 3 + c] = sh.b[3 * i + c]; kind[2 * i] = kind[2 * i + 1] = sh.kind[i]; }
      set(g, 'position', pos, 3); set(g, 'when', sh.t, 1); set(g, 'kind', kind, 1);
      const h = new THREE.BufferGeometry(); set(h, 'position', sh.a, 3); set(h, 'to', sh.b, 3); set(h, 'when', sh.t, 2); set(h, 'kind', sh.kind, 1);
      const r = new THREE.BufferGeometry(); set(r, 'position', sh.photons.a, 3); set(r, 'to', sh.photons.b, 3); set(r, 'when', sh.photons.t, 2); set(r, 'kind', new Float32Array(sh.photons.n), 1);
      for (const [o, geo] of [[lines, g], [heads, h], [rain, r]]) { o.geometry.dispose(); o.geometry = geo; }
    },
    show(on) { lines.visible = heads.visible = rain.visible = on; },
  };
}

// Photon density on the ground (photons/m², 300-550 nm) at distance R (m) from the axis, for a gamma ray of energy E (TeV)
function rhoCherenkov(R, E) {
  const Rc = 120, A = E <= 1 ? 0.3 : 0.3 / (1 + Math.log10(E)), R0 = 45 * Math.pow(E / 0.1, 0.15);
  let f = R <= Rc ? 1 + A * Math.exp(-(((R - Rc) / 25) ** 2)) : (1 + A) * Math.exp(-(R - Rc) / R0);
  if (E > 1) f *= 1 + 0.5 * Math.log10(E) * Math.exp(-R / 30); // deep showers fill in the core
  return 90 * E * f;
}
// Distance at which the density drops to 3 % of its value at the ring
function poolRadius(E) {
  const ref = 0.03 * rhoCherenkov(120, E);
  let R = 150;
  while (R < 1500 && rhoCherenkov(R, E) > ref) R += 10;
  return R;
}

// The light on the ground: a sheet draped on the terrain. The light arrives as a thin disc at right angles to the axis,
// so it sweeps across the ground from the side of the source. The band is drawn wider than it is (a few metres).
function makeLightPool(scene, groundAt) {
  const U = { front: { value: -1e9 }, d0: { value: 0 }, I: { value: new THREE.Vector3() }, s: { value: new THREE.Vector3(0, 1, 0) }, rho: { value: null }, R: { value: 1 }, gain: { value: 1 }, band: { value: 45 }, trace: { value: 0.16 }, fade: { value: 700 } };
  const mesh = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.ShaderMaterial({
    uniforms: U, transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }',
    fragmentShader: `
      uniform float front, d0, R, gain, band, trace, fade; uniform vec3 I, s; uniform sampler2D rho; varying vec3 vP;
      void main(){
        vec3 r = vP - I; float along = dot(r, s), perp = length(r - along * s), q = perp / R; if (q > 1.0) discard;
        float late = front - (d0 - along + perp * perp / 16000.0); if (late < 0.0) discard;
        float a = texture2D(rho, vec2(q, 0.5)).r * (1.0 - smoothstep(0.8, 1.0, q));
        float glow = smoothstep(0.0, 4.0, late) * exp(-late / band) + trace * exp(-late / fade);
        gl_FragColor = vec4(mix(vec3(0.05, 0.22, 0.95), vec3(0.45, 0.75, 1.0), glow * a) * a * glow * gain, 1.0);
      }`,
  }));
  mesh.frustumCulled = false; mesh.visible = false; mesh.renderOrder = 2;
  // the disc of light in the air, on its way down
  const F = { rho: U.rho, gain: { value: 0.5 } }, disc = new THREE.Mesh(new THREE.CircleGeometry(1, 96), new THREE.ShaderMaterial({
    uniforms: F, transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    vertexShader: 'varying vec2 vQ; void main(){ vQ = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'uniform sampler2D rho; uniform float gain; varying vec2 vQ; void main(){ float q = length(vQ); float a = texture2D(rho, vec2(q, 0.5)).r * (1.0 - smoothstep(0.75, 1.0, q)); gl_FragColor = vec4(mix(vec3(0.05, 0.25, 1.0), vec3(0.35, 0.7, 1.0), a * a) * a * a * gain, 1.0); }',
  }));
  disc.frustumCulled = false; disc.visible = false; disc.renderOrder = 2;
  scene.add(mesh, disc);
  return {
    U, F, mesh, disc,
    // Move the disc to where the light is. It grows on the way down from the shower maximum, some 8 km up.
    move(front) {
      U.front.value = front;
      const h = U.d0.value - front;
      disc.position.copy(U.I.value).addScaledVector(U.s.value, h);
      disc.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), U.s.value);
      disc.scale.setScalar(U.R.value * Math.min(1.15, Math.max(0.02, 1 - h / 8000)));
    },
    show(on, inAir = on) { mesh.visible = on; disc.visible = on && inAir; },
    load({ I, s, d0, E }) {
      const R = poolRadius(E), n = 256, data = new Uint8Array(4 * n);
      let peak = 0;
      for (let i = 0; i < n; i++) peak = Math.max(peak, rhoCherenkov(i / n * R, E));
      for (let i = 0; i < n; i++) data[4 * i] = 255 * Math.sqrt(rhoCherenkov(i / n * R, E) / peak);
      const tex = new THREE.DataTexture(data, n, 1, THREE.RGBAFormat); tex.magFilter = tex.minFilter = THREE.LinearFilter; tex.needsUpdate = true;
      if (U.rho.value) U.rho.value.dispose();
      U.rho.value = tex; U.R.value = R; U.d0.value = d0; U.I.value.copy(I); U.s.value.copy(s);
      const size = 2 * R / Math.max(0.5, s.y), geo = new THREE.PlaneGeometry(size, size, 140, 140), pos = geo.attributes.position;
      geo.rotateX(-Math.PI / 2);
      for (let i = 0; i < pos.count; i++) { const x = pos.getX(i) + I.x, z = pos.getZ(i) + I.z; pos.setXYZ(i, x, groundAt(x, -z) + 0.9, z); }
      mesh.geometry.dispose(); mesh.geometry = geo;
      return R;
    },
  };
}
// Distance travelled by the front when the light reaches a point
const arrivalAt = (p, I, s, d0) => {
  const x = p.x - I.x, y = p.y - I.y, z = p.z - I.z, along = x * s.x + y * s.y + z * s.z;
  return d0 - along + (x * x + y * y + z * z - along * along) / 16000;
};
