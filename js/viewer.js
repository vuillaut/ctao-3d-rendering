// Single-telescope page: site, light, pointing, views, picking and demo shower images.
// Needs three.js r128, OrbitControls, common.js, parts.js and one telescope builder.
//
// initViewer({
//   build, site: 'lapalma' | 'paranal', shadowExtent, flat (m, radius kept level),
//   overview: { pos, target }, camView: { side: 1 | -1, dist }, elRange, startEl,
//   toggles: { elementId: part or [parts] }, rays(tel) -> Object3D, people: [[x, z, turn]], extras(scene, M),
//   info: { key: [title, text] },
// })

const SITES = {
  lapalma: {
    info: ['Roque de los Muchachos, La Palma', 'CTAO-North, about 2200 m above sea level, often above the clouds. The landscape here is illustrative.'],
    soil: [0x6f5d49, 0x7f6d55, 0x55493d], shrubs: [0x4a4f2b, 0x5a5a33, 0x3b4325, 0x68623c], rocks: [0x5d534a, 0x74685b], nShrub: 1700, nRock: 700, cloudSea: -330,
    // slope down to the sea in the north, rising towards the crater rim in the south
    height(x, z, r, flat) {
      const k = smoothstep(flat, flat * 4, r), far = smoothstep(150, 1500, r);
      return k * (fbm(x / 70, z / 70) * 5 + 0.1 * z * smoothstep(flat, 260, r)) + far * (0.12 * z + 95 * fbm(x / 520 + 7, z / 520, 5) + (z > 0 ? 90 : -160) * far);
    },
  },
  paranal: {
    info: ['Paranal, Chile', 'CTAO-South lies in the Atacama Desert, near the VLT, at about 2100 m. All 37 SSTs of the Alpha Configuration go there. The landscape here is illustrative.'],
    soil: [0xa07a58, 0xb28b66, 0x85634a], shrubs: null, rocks: [0x7a5a45, 0x96705a, 0x5f4738], nShrub: 0, nRock: 1500, cloudSea: null,
    height(x, z, r, flat) {
      const k = smoothstep(flat, flat * 5, r), far = smoothstep(150, 1600, r);
      return k * fbm(x / 60, z / 60) * 1.6 + far * (110 * Math.abs(fbm(x / 640 + 3, z / 640 - 2, 5)) + 260 * Math.exp(-((x - 1500) ** 2 + (z - 1500) ** 2) / 520 ** 2));
    },
  },
};

// sun: [azimuth, elevation] in degrees; colours are linear radiance; lift: extra reflected light on
// the telescope only, so that it stays readable at night
const LIGHTS = {
  day: { sun: [318, 36], key: 0xfff1dd, power: 2.7, hemi: 0.6, zenith: [0.13, 0.31, 0.72], horizon: [0.5, 0.68, 0.92], glow: [1.0, 0.85, 0.6], clouds: 0.75, stars: 0, fog: 0xa9c3de, exposure: 0.86 },
  dusk: { sun: [300, 7], key: 0xffc08c, power: 1.9, hemi: 0.55, zenith: [0.1, 0.16, 0.42], horizon: [0.62, 0.36, 0.3], glow: [1.6, 0.62, 0.2], clouds: 0.8, stars: 0.25, fog: 0x9a7f86, exposure: 1.0 },
  night: { sun: [325, 42], key: 0xc9d8ff, power: 0.6, hemi: 0.16, zenith: [0.007, 0.013, 0.038], horizon: [0.03, 0.045, 0.09], glow: [0.02, 0.025, 0.04], clouds: 0.0, stars: 1, fog: 0x0b1222, exposure: 1.35, lift: 4 },
};

function skyMaterial(ground) {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { sun: { value: v(0, 1, 0) }, zenith: { value: v(0, 0, 0) }, horizon: { value: v(0, 0, 0) }, glow: { value: v(0, 0, 0) }, clouds: { value: 0 }, ground: { value: ground }, lit: { value: 1 } },
    vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `
      uniform vec3 sun, zenith, horizon, glow, ground; uniform float clouds, lit; varying vec3 vP;
      float h2(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
      float n2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(h2(i), h2(i+vec2(1,0)), f.x), mix(h2(i+vec2(0,1)), h2(i+vec2(1,1)), f.x), f.y); }
      float fb(vec2 p){ float s = 0.0, a = 0.5; for (int i = 0; i < 6; i++) { s += a * n2(p); p = p * 2.03 + 17.0; a *= 0.5; } return s; }
      void main(){
        vec3 d = normalize(vP); float up = max(d.y, 0.0), c = max(dot(d, sun), 0.0);
        vec3 col = mix(horizon, zenith, pow(smoothstep(0.0, 0.9, up), 0.55));
        col += glow * (0.35 * pow(c, 6.0) * (1.0 - up) + 0.5 * pow(c, 60.0) + 6.0 * smoothstep(0.99988, 0.99996, c));
        if (clouds > 0.0 && d.y > 0.01) {
          vec2 q = d.xz / (d.y + 0.12) * vec2(0.9, 1.7);
          float m = smoothstep(0.52, 0.86, fb(q + 0.7 * fb(q * 1.7))) * smoothstep(0.02, 0.2, d.y) * clouds;
          col = mix(col, horizon * 0.75 + glow * (0.28 + 0.5 * pow(c, 4.0)), m);
        }
        if (d.y < 0.0) col = mix(horizon, ground * lit, smoothstep(0.0, -0.06, d.y));
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <encodings_fragment>
      }`,
  });
}

// Lumpy boulder or bush
function lumpGeometry(detail, seed, squash, smooth = false) {
  const g = new THREE.IcosahedronGeometry(1, detail), p = g.attributes.position, d = v(0, 0, 0);
  for (let i = 0; i < p.count; i++) {
    d.fromBufferAttribute(p, i).normalize();
    const k = 1 + 0.45 * fbm(d.x * 1.8 + seed, d.y * 1.8 + d.z * 1.4 + seed * 2, 3);
    p.setXYZ(i, d.x * k, d.y * k * squash, d.z * k);
  }
  if (smooth) { // rounded foliage: normals point away from the centre
    const n = g.attributes.normal;
    for (let i = 0; i < p.count; i++) { d.fromBufferAttribute(p, i); d.y /= squash; d.normalize(); const q = (o) => 0.75 * fbm(d.x * 6 + o + seed, d.y * 6 + d.z * 5 - o, 2); d.add(v(q(1), q(5), q(9))).normalize(); n.setXYZ(i, d.x, d.y, d.z); }
  } else g.computeVertexNormals();
  return g;
}

function buildSite(scene, site, flat, pads) {
  const seg = 180, rings = 130, rMax = 5200, pos = [], col = [], uv = [], idx = [], c = new THREE.Color();
  const [A, B, D] = site.soil.map(srgb), scrub = srgb(0x4b4c2c), H = (x, z) => site.height(x, z, Math.hypot(x, z), flat);
  for (let i = 0; i <= rings; i++) {
    const r = rMax * Math.pow(i / rings, 2.6);
    for (let k = 0; k <= seg; k++) {
      const a = k / seg * Math.PI * 2, x = r * Math.cos(a), z = r * Math.sin(a);
      pos.push(x, H(x, z), z); uv.push(x / 7, z / 7);
      const n = fbm(x / 38, z / 38), m = fbm(x / 9 + 5, z / 9, 3);
      c.copy(A).lerp(B, smoothstep(-0.3, 0.4, n)).lerp(D, Math.max(0, m) * 0.7);
      if (site.shrubs) c.lerp(scrub, 0.8 * smoothstep(60, 500, r) * smoothstep(-0.3, 0.3, n + 0.8 * fbm(x / 150, z / 110, 5)));
      col.push(c.r, c.g, c.b);
      if (i && k) { const q = i * (seg + 1) + k, w = q - seg - 1; idx.push(q, q - 1, w, w, q - 1, w - 1); }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx); geo.computeVertexNormals();
  // gravel: fine noise with scattered stones
  const cv = noiseCanvas(512, 185, 255, [48, 120, 256]), g = cv.getContext('2d');
  for (let i = 0; i < 2600; i++) { const s = 130 + Math.random() * 125 | 0; g.fillStyle = `rgba(${s},${s - 6},${s - 14},${0.15 + 0.35 * Math.random()})`; g.beginPath(); g.ellipse(Math.random() * 512, Math.random() * 512, 0.8 + Math.random() * 2.6, 0.7 + Math.random() * 1.8, Math.random() * 3, 0, 7); g.fill(); }
  const map = canvasTexture(cv), ground = tagged(new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, map, bumpMap: canvasTexture(cv, 1, false), bumpScale: 0.05, roughness: 1 })), 'ground');
  ground.receiveShadow = true; ground.position.y = -0.03;
  scene.add(ground);

  const scatter = (n, geo, colours, size, rMin) => {
    const mesh = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ roughness: 1 }), n), m = new THREE.Matrix4(), q = new THREE.Quaternion();
    for (let i = 0; i < n; i++) {
      let x, z, tries = 0;
      do { const r = rMin + (420 - rMin) * Math.pow(Math.random(), 1.6), a = Math.random() * 7; x = r * Math.cos(a); z = r * Math.sin(a); }
      while (tries++ < 20 && pads.some(([px, pz, pr]) => Math.hypot(x - px, z - pz) < pr + 2));
      const k = size * (0.45 + Math.random() * Math.random() * 1.6);
      mesh.setMatrixAt(i, m.compose(v(x, H(x, z) + 0.15 * k, z), q.setFromAxisAngle(UP, Math.random() * 7), v(k, k * (0.7 + 0.5 * Math.random()), k * (0.7 + 0.5 * Math.random()))));
      mesh.setColorAt(i, c.copy(srgb(colours[Math.random() * colours.length | 0])).multiplyScalar(0.8 + 0.4 * Math.random()));
    }
    mesh.castShadow = mesh.receiveShadow = true;
    scene.add(tagged(mesh, 'ground'));
  };
  if (site.nShrub) { scatter(site.nShrub / 2 | 0, lumpGeometry(3, 1.3, 0.62, true), site.shrubs, 0.95, flat); scatter(site.nShrub / 2 | 0, lumpGeometry(3, 8.1, 0.55, true), site.shrubs, 0.7, flat); }
  scatter(site.nRock, lumpGeometry(1, 4.2, 0.6), site.rocks, 0.32, flat * 0.8);

  if (site.cloudSea != null) { // the sea of clouds below the observatory
    const G = new THREE.PlaneGeometry(60000, 60000, 1, 1); G.rotateX(-Math.PI / 2);
    const sea = new THREE.Mesh(G, new THREE.MeshStandardMaterial({ map: canvasTexture(noiseCanvas(512, 175, 255, [6, 18, 50, 120]), 26), roughness: 1 }));
    sea.position.y = site.cloudSea; scene.add(sea);
  }
}

function initViewer(cfg) {
  const $ = (id) => document.getElementById(id), site = SITES[cfg.site], ext = cfg.shadowExtent, coarse = matchMedia('(pointer: coarse)').matches;
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.setSize(innerWidth, innerHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputEncoding = THREE.sRGBEncoding;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  $('view').appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0xffffff, 250, 7000);
  const cam = new THREE.PerspectiveCamera(38, innerWidth / innerHeight, cfg.near || 0.1, 40000);
  const controls = new THREE.OrbitControls(cam, renderer.domElement);
  controls.enableDamping = true; controls.maxDistance = ext * 8;

  // ---- Light and sky ----
  const M = makeMaterials({ hi: true });
  const groundCol = srgb(site.soil[0]), skyMat = skyMaterial(v(groundCol.r, groundCol.g, groundCol.b));
  const dome = new THREE.Mesh(new THREE.SphereGeometry(30000, 48, 32), skyMat);
  dome.frustumCulled = false; dome.renderOrder = -1; scene.add(dome);
  const envScene = new THREE.Scene(); envScene.add(new THREE.Mesh(new THREE.SphereGeometry(50, 48, 32), skyMat));
  const pmrem = new THREE.PMREMGenerator(renderer), hemi = new THREE.HemisphereLight(0xcfe0ff, site.soil[1], 0.2), key = new THREE.DirectionalLight(0xffffff, 1);
  key.castShadow = true; key.shadow.mapSize.set(coarse ? 2048 : 4096, coarse ? 2048 : 4096); key.shadow.bias = -0.0004; key.shadow.normalBias = 0.02;
  Object.assign(key.shadow.camera, { left: -ext, right: ext, top: ext, bottom: -ext, near: 1, far: ext * 8 });
  key.target.position.set(...cfg.overview.target).setY(ext * 0.3);
  scene.add(hemi, key, key.target);
  const stars = (() => {
    const n = 3500, pos = new Float32Array(n * 3), col = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const u = Math.random() * 7, y = 0.02 + Math.random() * 0.98, r = Math.sqrt(1 - y * y), b = 0.12 + 0.88 * Math.pow(Math.random(), 5);
      pos.set([29000 * r * Math.cos(u), 29000 * y, 29000 * r * Math.sin(u)], i * 3); col.set([b, b, b * 1.05], i * 3);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const s = new THREE.Points(g, new THREE.PointsMaterial({ size: 2.2 * renderer.getPixelRatio(), sizeAttenuation: false, vertexColors: true, fog: false, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    s.frustumCulled = false; scene.add(s); return s;
  })();
  let env = null;
  function setLight(name) {
    const L = LIGHTS[name], a = THREE.MathUtils.degToRad(L.sun[0]), e = THREE.MathUtils.degToRad(L.sun[1]);
    const dir = v(Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e)), U = skyMat.uniforms;
    U.sun.value.copy(dir); U.zenith.value.set(...L.zenith); U.horizon.value.set(...L.horizon); U.glow.value.set(...L.glow); U.clouds.value = L.clouds; U.lit.value = name === 'day' ? 0.8 : name === 'dusk' ? 0.35 : 0.02;
    key.position.copy(key.target.position).addScaledVector(dir, ext * 4); key.color.copy(srgb(L.key)); key.intensity = L.power; hemi.intensity = L.hemi;
    scene.fog.color.copy(srgb(L.fog)); renderer.toneMappingExposure = L.exposure;
    stars.material.opacity = L.stars; stars.visible = L.stars > 0;
    if (env) env.dispose();
    env = pmrem.fromScene(envScene, 0, 0.1, 100); scene.environment = env.texture;
    for (const m of Object.values(M)) if (m && m.isMeshStandardMaterial) m.envMapIntensity = L.lift || 1;
    document.querySelectorAll('[data-light]').forEach(b => b.setAttribute('aria-pressed', b.dataset.light === name));
  }
  document.querySelectorAll('[data-light]').forEach(b => b.onclick = () => setLight(b.dataset.light));
  setLight(new URLSearchParams(location.search).get('light') in LIGHTS ? new URLSearchParams(location.search).get('light') : 'day');

  // ---- Telescope and surroundings ----
  const tel = cfg.build(M);
  scene.add(tel.root);
  buildSite(scene, site, cfg.flat, tel.pads);
  const people = tagged(new THREE.Group(), 'person');
  (cfg.people || []).forEach(([x, z, turn, vest]) => { const p = person(M, vest); p.position.set(x, 0, z); p.rotation.y = turn; people.add(p); });
  scene.add(people);
  if (cfg.extras) cfg.extras(scene, M);
  const INFO = Object.assign({ ground: site.info, person: ['A person, 1.75 m tall', 'For scale.'] }, tel.info, cfg.info);
  const rays = cfg.rays(tel); rays.visible = false; tel.el.add(rays);

  // ---- Pointing ----
  const azIn = $('az'), elIn = $('el');
  let az = 0, elv = cfg.startEl == null ? 35 : cfg.startEl, target = null;
  function pose() {
    tel.az.rotation.y = -THREE.MathUtils.degToRad(az);
    tel.el.rotation.x = THREE.MathUtils.degToRad(elv);
    if (tel.onElevation) tel.onElevation();
    azIn.value = Math.round(((az % 360) + 360) % 360); elIn.value = Math.round(elv);
    $('azv').textContent = azIn.value; $('elv').textContent = Math.round(elv);
  }
  azIn.oninput = () => { target = null; az = +azIn.value; pose(); };
  elIn.oninput = () => { target = null; elv = +elIn.value; pose(); };
  document.querySelectorAll('[data-goto]').forEach(b => b.onclick = () => {
    const [e, a] = b.dataset.goto.split(',');
    target = { el: +e, az: a === 'null' ? az : az + (((+a - az) % 360 + 540) % 360) - 180, rate: Math.max(10, tel.slewRate) };
  });
  $('slew').onclick = () => { target = { az: az + 180, el: 30 + Math.random() * 50, rate: tel.slewRate }; };

  // ---- Toggles ----
  for (const [id, parts] of Object.entries(cfg.toggles)) $(id).onchange = e => [].concat(parts(tel)).forEach(o => { o.visible = e.target.checked; });
  $('tRays').onchange = e => { rays.visible = e.target.checked; };
  if ($('tPeople')) $('tPeople').onchange = e => { people.visible = e.target.checked; };
  let eventsOn = true;
  $('tEvents').onchange = e => { eventsOn = e.target.checked; };

  // ---- Views ----
  function frame() { // on phones the panel covers the top of the screen: draw the scene lower
    if (cam.aspect < 1) cam.setViewOffset(innerWidth, innerHeight, 0, -0.13 * innerHeight, innerWidth, innerHeight); else cam.clearViewOffset();
  }
  function overview() {
    frame();
    controls.maxPolarAngle = Math.PI * 0.497;
    const t = v(...cfg.overview.target), p = v(...cfg.overview.pos).sub(t);
    if (cam.aspect < 1) p.multiplyScalar(Math.min(1.9, 0.95 / cam.aspect));   // step back on narrow screens
    controls.target.copy(t); cam.position.copy(t).add(p); cam.position.y = Math.max(cam.position.y, 1.7);
  }
  overview();
  $('overview').onclick = overview;
  $('camView').onclick = () => {
    tel.el.updateMatrixWorld(true);
    const p = tel.el.localToWorld(v(0, 0, tel.camZ)), n = v(0, 0, cfg.camView.side).transformDirection(tel.el.matrixWorld);
    // On the optical axis, below the camera once the dish tilts up, so lift the ground clamp.
    // Stop just short of the pole, where OrbitControls flips.
    controls.maxPolarAngle = Math.PI - 1e-3;
    controls.target.copy(p);
    cam.position.copy(p).addScaledVector(n, cfg.camView.dist);
    if (Math.abs(n.y) > 0.9999) cam.position.x += 1e-3;
  };

  // ---- Picking ----
  const ray = new THREE.Raycaster(), mouse = new THREE.Vector2();
  ray.params.Line.threshold = 0.05;
  let downAt = null;
  renderer.domElement.addEventListener('pointerdown', e => { downAt = [e.clientX, e.clientY]; });
  renderer.domElement.addEventListener('pointerup', e => {
    if (!downAt || Math.hypot(e.clientX - downAt[0], e.clientY - downAt[1]) > 5) return;
    mouse.set(e.clientX / innerWidth * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
    ray.setFromCamera(mouse, cam);
    for (const hit of ray.intersectObjects(scene.children, true)) {
      let o = hit.object, visible = true;
      for (let p = o; p; p = p.parent) if (!p.visible) visible = false;
      if (!visible) continue;
      while (o && !o.userData.info) o = o.parent;
      if (o && INFO[o.userData.info]) {
        [$('infoTitle').textContent, $('infoText').textContent] = INFO[o.userData.info];
        return;
      }
    }
  });

  // ---- Demo shower images ----
  // Light from a shower reaches the camera as a front sweeping along the image's major axis
  // (a few ns end to end in real data). Here it is slowed by ~1e8 so the sweep is visible.
  const SWEEP = 0.5, PULSE = 0.3, R = tel.camR, PIX = tel.pixPts, level = new Float32Array(PIX.length), tmp = new THREE.Color();
  let events = [];
  function newEvent(t) {
    const r = Math.random() * 0.58 * R, th = Math.random() * Math.PI * 2, cx = r * Math.cos(th), cy = r * Math.sin(th);
    const phi = th + (Math.random() - 0.5) * 0.6;                    // images point roughly away from the centre
    const a = R * (0.1 + Math.random() * 0.17), b = a * (0.2 + Math.random() * 0.15), hits = [];
    PIX.forEach(([x, y], i) => {
      const dx = x - cx, dy = y - cy, u = dx * Math.cos(phi) + dy * Math.sin(phi), w = -dx * Math.sin(phi) + dy * Math.cos(phi);
      const s = Math.exp(-0.5 * (u * u / (a * a) + w * w / (b * b)));
      if (s > 0.08) hits.push([i, s, Math.min(1, Math.max(0, (u + 2 * a) / (4 * a)))]);
    });
    events.push({ t0: t, hits });
  }
  function paintPixels(t) {
    level.fill(0);
    events = events.filter(e => t - e.t0 < SWEEP + 4 * PULSE);
    for (const e of events) for (const [i, s, f] of e.hits) {
      const tau = t - e.t0 - f * SWEEP;
      if (tau >= 0) level[i] = Math.max(level[i], s * (tau < 0.04 ? tau / 0.04 : Math.exp(-(tau - 0.04) / PULSE)));
    }
    for (let i = 0; i < level.length; i++) tel.pixels.setColorAt(i, pixelColor(level[i] + 0.04 * Math.random(), tmp));
    tel.pixels.instanceColor.needsUpdate = true;
  }

  // ---- Loop ----
  pose(); paintPixels(0);
  const clock = new THREE.Clock();
  let nextEvent = 0;
  function tick() {
    const dt = Math.min(clock.getDelta(), 0.1), t = clock.elapsedTime;
    if (target) {
      const dAz = target.az - az, dEl = target.el - elv, [sa, se] = slewStep(tel, elv, dAz, target.el, target.rate * dt);
      az += sa; elv += se;
      if (Math.abs(dAz) < 1e-3 && Math.abs(dEl) < 1e-3) { az = ((az % 360) + 360) % 360; target = null; }
      pose();
    }
    if (eventsOn && t > nextEvent) { newEvent(t); nextEvent = t + 0.6 + Math.random() * 1.2; }
    paintPixels(t);
    controls.update();
    renderer.render(scene, cam);
    requestAnimationFrame(tick);
  }
  tick();

  addEventListener('resize', () => {
    cam.aspect = innerWidth / innerHeight; frame();
    cam.updateProjectionMatrix();
    renderer.setSize(innerWidth, innerHeight);
  });
  return { scene, cam, controls, renderer, tel, setLight, point(a, e) { target = null; az = a; elv = e; pose(); } };
}

// Parallel rays reflected to the prime focus (LST, MST)
function primeFocusRays(tel) {
  const g = new THREE.Group(), pts = [];
  tel.facetPts.filter((_, i) => i % 4 === 0).forEach(([x, y]) => {
    const p = v(x, y, tel.surfZ(x, y) - 0.05);
    pts.push(v(x, y, tel.camZ - tel.F * 0.4), p, p, tel.focus);
  });
  g.add(lines(pts, new THREE.LineBasicMaterial({ color: 0x5cc8ff, transparent: true, opacity: 0.6 })));
  return g;
}
