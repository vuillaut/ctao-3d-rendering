// CTAO array scene: terrain, telescopes, roads, landmarks, night sky. Shared by the array pages and the tour.
// Needs three.js r128, OrbitControls, common.js, parts.js, sky.js and the telescope builders loaded first.
// buildArray(SITE, element) draws into the element; the caller runs the render loop.
//
// SITE = {
//   latitude,                       // degrees north
//   refAlt,                         // reference altitude of the layout (m a.s.l.)
//   layout: [{ name, kind, id, E, N, z?, context? }],  // z = elevation-axis height above refAlt
//                                   // (null: sit on the terrain); context = shown, but not in the array
//   terrainSamples: [[E, N, ground]],  // extra ground heights (optional)
//   center: [E, N], residualFade: [r0, r1], innerSize, innerSeg,
//   regional(E, N, r) -> dh,        // large-scale shape outside the measured area
//   noise: [amp, scale, ampMid, scaleMid, ampFar, scaleFar],
//   palette: { rock, scrub, dark }, groundTint,
//   vegetation: { count, colors } | null, clouds: { y } | null,
//   accessRoad: [E, N] | null, landmarks: [{ name, E, N, build(world, M) -> Object3D }],
//   overview: { pos: [x, y, z], target: [x, y, z] }, maxDistance, fog: [near, far], shadowExtent,
//   impactRadius (m), energy: [Emin, Emax] (TeV), terrainText,
//   targets: [{ name, ra, dec, side, text }],  // J2000 degrees; side: -1 rising in the east, 1 setting in the west
//   viewDist (m)                    // distance of the camera when it turns to a target
// }

const AXIS_H = { LST: 16.5, MST: 10.4, SST: 3.6, MAGIC: 9.5 };
const world = (E, N, y = 0) => new THREE.Vector3(E, y, -N); // x = East, z = South

function buildArray(SITE, view) {
  // ---- Renderer, scene ----
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.setSize(innerWidth, innerHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputEncoding = THREE.sRGBEncoding;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  view.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(new THREE.Color(0.0052, 0.0104, 0.03), SITE.fog[0], SITE.fog[1]);
  const cam = new THREE.PerspectiveCamera(45, innerWidth / innerHeight, 0.3, 80000);
  const controls = new THREE.OrbitControls(cam, renderer.domElement);
  controls.enableDamping = true;
  controls.maxPolarAngle = Math.PI * 0.49;
  controls.maxDistance = SITE.maxDistance;
  const M = makeMaterials();
  telescopeEnvironment(renderer, M);
  const [cE, cN] = SITE.center;
  const key = addTwilightSky(scene, renderer, { shadowExtent: SITE.shadowExtent, night: true });
  const sky = makeNightSky(scene, SITE.latitude);
  key.target.position.copy(world(cE, cN));
  key.position.add(key.target.position);

  // ---- Terrain function: plane + smooth residual through the measured ground heights ----
  const sites = SITE.layout.map(s => Object.assign({}, s));
  const samples = [];
  for (const s of sites) if (s.z != null) samples.push([s.E, s.N, s.z - AXIS_H[s.kind]]);
  for (const p of SITE.terrainSamples || []) samples.push(p);
  const plane = (() => {
    const S = [0, 0, 0, 0, 0, 0, 0, 0, 0], r = [0, 0, 0];
    for (const [E, N, g] of samples) {
      const a = [E, N, 1];
      for (let i = 0; i < 3; i++) { r[i] += a[i] * g; for (let j = 0; j < 3; j++) S[3 * i + j] += a[i] * a[j]; }
    }
    const det = (m) => m[0] * (m[4] * m[8] - m[5] * m[7]) - m[1] * (m[3] * m[8] - m[5] * m[6]) + m[2] * (m[3] * m[7] - m[4] * m[6]);
    const D = det(S), out = [];
    for (let c = 0; c < 3; c++) { const m = S.slice(); for (let i = 0; i < 3; i++) m[3 * i + c] = r[i]; out.push(det(m) / D); }
    return out;
  })();
  const planeH = (E, N) => plane[0] * E + plane[1] * N + plane[2];
  const res = samples.map(([E, N, g]) => [E, N, g - planeH(E, N)]);
  const [na, ns, nma, nms, nfa, nfs] = SITE.noise;
  const [f0, f1] = SITE.residualFade;
  const flats = []; // [E, N, radius, height]
  function terrainH(E, N, flatten = true) {
    const r = Math.hypot(E - cE, N - cN);
    let h = planeH(E, N);
    if (r < f1) {
      let ws = 0, acc = 0;
      for (const [sE, sN, sr] of res) { const w = 1 / ((E - sE) ** 2 + (N - sN) ** 2 + 1600); ws += w; acc += w * sr; }
      h += (acc / ws) * (1 - smoothstep(f0, f1, r));
    }
    h += SITE.regional(E, N, r);
    h += fbm(E / ns, N / ns) * na + fbm(E / nms, N / nms) * nma * smoothstep(f0 * 0.5, f1, r) + fbm(E / nfs, N / nfs, 5) * nfa * smoothstep(f1, f1 * 3, r);
    if (flatten) for (const [fe, fn, fr, fh] of flats) {
      const t = smoothstep(fr, fr + 16, Math.hypot(E - fe, N - fn));
      if (t < 1) h = fh + (h - fh) * t;
    }
    return h;
  }

  // ---- Telescopes ----
  const builders = { LST: buildLST, MST: buildMST, SST: buildSST, MAGIC: buildMAGIC };
  const telescopes = [];
  for (const s of sites) {
    const ground = s.z != null ? s.z - AXIS_H[s.kind] : terrainH(s.E, s.N, false);
    const t = Object.assign(builders[s.kind](M), s, { ground });
    t.root.position.copy(world(s.E, s.N, ground));
    t.root.userData.tel = t;
    for (const [x, z, r] of t.pads) flats.push([s.E + x, s.N - z, r, ground]);
    scene.add(t.root);
    telescopes.push(t);
  }
  const array = telescopes.filter(t => !t.context);

  // ---- Terrain meshes: detailed inner square, coarse outer skirt ----
  const P = SITE.palette;
  const ROCK = new THREE.Color(P.rock), SCRUB = new THREE.Color(P.scrub), DARK = new THREE.Color(P.dark), tmpC = new THREE.Color();
  function groundTexture() {
    const c = document.createElement('canvas'); c.width = c.height = 256;
    const g = c.getContext('2d');
    g.fillStyle = SITE.groundTint || '#d8d2c8'; g.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 12000; i++) {
      const s = 150 + Math.random() * 105 | 0;
      g.fillStyle = `rgba(${s},${s - 8},${s - 20},${0.25 + Math.random() * 0.5})`;
      g.fillRect(Math.random() * 256, Math.random() * 256, 1 + Math.random() * 3, 1 + Math.random() * 3);
    }
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.encoding = THREE.sRGBEncoding;
    return tex;
  }
  const half = SITE.innerSize / 2;
  function terrainMesh(size, seg, repeat, sink) {
    const geo = new THREE.PlaneGeometry(size, size, seg, seg);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position, col = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) {
      const E = pos.getX(i) + cE, N = -pos.getZ(i) + cN;
      let h = terrainH(E, N);
      if (sink && Math.abs(E - cE) < half - 10 && Math.abs(N - cN) < half - 10) h -= 3; // hidden under the inner mesh
      pos.setXYZ(i, E, h, -N);
      const n1 = fbm(E / 90, N / 90), n2 = fbm(E / 17, N / 17, 2);
      tmpC.copy(ROCK).lerp(SCRUB, smoothstep(-0.25, 0.35, n1)).lerp(DARK, Math.max(0, n2) * 0.5);
      col.set([tmpC.r, tmpC.g, tmpC.b], i * 3);
    }
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    geo.computeVertexNormals();
    const map = groundTexture(); map.repeat.set(repeat, repeat);
    const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, map, roughness: 1 }));
    mesh.receiveShadow = true;
    return mesh;
  }
  const inner = terrainMesh(SITE.innerSize, SITE.innerSeg, SITE.innerSize / 5.8, false);
  // Height of the drawn surface: read off the inner mesh, much quicker than terrainH
  const surf = inner.geometry.attributes.position, cell = SITE.innerSize / SITE.innerSeg, nSeg = SITE.innerSeg;
  function groundY(E, N) {
    const u = (E - cE + half) / cell, w = (half - (N - cN)) / cell;
    if (!(u >= 0 && w >= 0 && u < nSeg && w < nSeg)) return terrainH(E, N);
    const i = u | 0, j = w | 0, f = u - i, g = w - j, k = j * (nSeg + 1) + i;
    return (surf.getY(k) * (1 - f) + surf.getY(k + 1) * f) * (1 - g) + (surf.getY(k + nSeg + 1) * (1 - f) + surf.getY(k + nSeg + 2) * f) * g;
  }
  const outer = terrainMesh(40000, 260, 2600, true);
  scene.add(inner, outer);

  let clouds = null;
  if (SITE.clouds) {
    const c = document.createElement('canvas'); c.width = c.height = 512;
    const g = c.getContext('2d'), img = g.createImageData(512, 512);
    for (let y = 0; y < 512; y++) for (let x = 0; x < 512; x++) {
      const n = (fbm(x / 64, y / 64, 5) + 1) / 2, s = 200 + 55 * n;
      img.data.set([s, s, s + 6, 255], (y * 512 + x) * 4);
    }
    g.putImageData(img, 0, 0);
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(30, 30); tex.encoding = THREE.sRGBEncoding;
    clouds = new THREE.Mesh(new THREE.PlaneGeometry(90000, 90000), new THREE.MeshStandardMaterial({ map: tex, roughness: 1, color: 0xe6ecf5 }));
    clouds.rotation.x = -Math.PI / 2; clouds.position.y = SITE.clouds.y;
    scene.add(clouds);
  }

  // ---- Roads: minimum spanning tree between telescopes, plus an access road ----
  const roadEdges = [];
  {
    const pts = sites.map(s => [s.E, s.N]);
    const inTree = [0], rest = pts.map((_, i) => i).slice(1);
    const dist = pts.map(a => pts.map(b => Math.hypot(a[0] - b[0], a[1] - b[1])));
    const best = pts.map((_, i) => [dist[0][i], 0]);
    while (rest.length) {
      let bi = rest[0];
      for (const i of rest) if (best[i][0] < best[bi][0]) bi = i;
      roadEdges.push([pts[best[bi][1]], pts[bi]]);
      inTree.push(bi); rest.splice(rest.indexOf(bi), 1);
      for (const i of rest) if (dist[bi][i] < best[i][0]) best[i] = [dist[bi][i], bi];
    }
    if (SITE.accessRoad) {
      const [aE, aN] = SITE.accessRoad;
      const near = pts.reduce((a, b) => Math.hypot(b[0] - aE, b[1] - aN) < Math.hypot(a[0] - aE, a[1] - aN) ? b : a);
      roadEdges.push([near, [aE, aN]]);
    }
    const padR = (e, n) => { const t = telescopes.find(t => t.E === e && t.N === n); return t ? t.pads[0][2] - 1 : 0; };
    const verts = [], idx = [], W = 2.6;
    for (const [[e0, n0], [e1, n1]] of roadEdges) {
      const len = Math.hypot(e1 - e0, n1 - n0), ux = (e1 - e0) / len, un = (n1 - n0) / len;
      // stop at the edge of each foundation
      const a = padR(e0, n0), run = len - a - padR(e1, n1), steps = Math.ceil(run / 3);
      for (let k = 0; k <= steps; k++) {
        const E = e0 + ux * (a + run * k / steps), N = n0 + un * (a + run * k / steps);
        for (const s of [-1, 1]) {
          const e = E - un * W * s, n = N + ux * W * s;
          verts.push(e, terrainH(e, n) + 0.12, -n);
        }
        if (k) { const b = verts.length / 3 - 4; idx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2); }
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
    geo.setIndex(idx); geo.computeVertexNormals();
    const road = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: SITE.roadColor || 0xa69a86, roughness: 1, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2 }));
    road.receiveShadow = true;
    scene.add(road);
  }
  const distToRoad = (E, N) => {
    let best = Infinity;
    for (const [[e0, n0], [e1, n1]] of roadEdges) {
      const dx = e1 - e0, dn = n1 - n0, t = Math.max(0, Math.min(1, ((E - e0) * dx + (N - n0) * dn) / (dx * dx + dn * dn)));
      best = Math.min(best, Math.hypot(E - e0 - t * dx, N - n0 - t * dn));
    }
    return best;
  };

  // ---- Vegetation / rocks ----
  const vegetation = new THREE.Group();
  if (SITE.vegetation) {
    const V = SITE.vegetation, shrubs = [], rocks = [];
    let tries = 0;
    while (shrubs.length + rocks.length < V.count && tries++ < V.count * 6) {
      const E = cE + (Math.random() * 2 - 1) * (half - 10), N = cN + (Math.random() * 2 - 1) * (half - 10);
      if (flats.some(([fe, fn, fr]) => Math.hypot(E - fe, N - fn) < fr + 4) || distToRoad(E, N) < 5) continue;
      if (fbm(E / 90, N / 90) < -0.15 && Math.random() < 0.7) continue;
      (Math.random() < V.shrubFraction ? shrubs : rocks).push([E, N]);
    }
    const mk = (list, geo, colors, sx, sy) => {
      const mesh = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ roughness: 1, flatShading: true }), Math.max(1, list.length));
      const m = new THREE.Matrix4(), q = new THREE.Quaternion(), c = new THREE.Color();
      list.forEach(([E, N], i) => {
        const k = 0.6 + Math.random() * 1.0;
        q.setFromAxisAngle(UP, Math.random() * 6.28);
        m.compose(world(E, N, terrainH(E, N) + sy * k * 0.35), q, v(sx * k * (0.8 + Math.random() * 0.4), sy * k, sx * k * (0.8 + Math.random() * 0.4)));
        mesh.setMatrixAt(i, m);
        mesh.setColorAt(i, c.set(colors[Math.random() * colors.length | 0]));
      });
      mesh.count = list.length;
      mesh.castShadow = mesh.receiveShadow = true;
      return mesh;
    };
    vegetation.add(mk(shrubs, new THREE.IcosahedronGeometry(1, 0), V.shrubColors, 1.3, 0.9));
    vegetation.add(mk(rocks, new THREE.DodecahedronGeometry(1, 0), V.rockColors, 0.9, 0.6));
    scene.add(vegetation);
  }

  // ---- Landmarks ----
  const landmarks = [];
  for (const L of SITE.landmarks || []) {
    const obj = L.build(M);
    obj.userData.landmark = true;
    obj.position.copy(world(L.E, L.N, terrainH(L.E, L.N)));
    scene.add(obj);
    landmarks.push({ name: L.name, root: obj, labelHeight: L.labelHeight || 60, kind: 'context' });
  }

  // Turn a telescope to (azimuth, elevation) in degrees
  function pose(t, azDeg, elDeg) {
    t.curAz = azDeg; t.curEl = elDeg;
    t.az.rotation.y = -THREE.MathUtils.degToRad(azDeg);
    t.el.rotation.x = THREE.MathUtils.degToRad(elDeg);
    if (t.onElevation) t.onElevation();
  }
  addEventListener('resize', () => {
    cam.aspect = innerWidth / innerHeight;
    cam.updateProjectionMatrix();
    renderer.setSize(innerWidth, innerHeight);
  });
  return { renderer, scene, cam, controls, M, sky, telescopes, array, terrainH, groundY, inner, vegetation, clouds, landmarks, pose, center: [cE, cN] };
}
