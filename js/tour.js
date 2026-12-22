// The guided tour: one simulated gamma ray, from the sky to the sky map. The whole tour is a function of the time T
// (seconds), so that it can be paused, moved and replayed. Needs the array scene, shower.js, event.js, earth.js and the data files.
(() => {
  const $ = (id) => document.getElementById(id), H = HERO_EVENT, RAD = Math.PI / 180;
  const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), ease = (a, b, x) => smoothstep(a, b, x), mix = (a, b, t) => a + (b - a) * t;
  const kiosk = /[?&]kiosk/.test(location.search);

  // ---- Scene: the telescopes at their positions in the simulation that made the event ----
  const site = Object.assign({}, NORTH, { layout: H.tels.map((t) => ({ name: t.name, kind: t.kind, E: t.E, N: t.N, z: t.z })).concat(NORTH.layout.filter((t) => t.context)) });
  const { renderer, scene, cam, controls, sky, telescopes, array, terrainH, groundY, clouds, pose } = buildArray(site, $('view'));
  controls.enabled = false;
  const onGround = scene.children.filter((o) => !o.isLight && ![sky.dome, sky.stars, sky.dipper].includes(o)); // hidden while the tour is high up
  const earth = makeEarth(scene, NORTH.refAlt);
  const SOURCE = [153.767, 49.434], SIDEREAL = 153.92; // 1ES 1011+496 (J2000) due north at 69.4°, as in the simulation
  sky.setTime(SIDEREAL);
  const dirOf = (az, el) => v(Math.sin(az * RAD) * Math.cos(el * RAD), Math.sin(el * RAD), -Math.cos(az * RAD) * Math.cos(el * RAD));

  // ---- Shower ----
  const PAIR = 24, PAIR_DIR = dirOf(35, 0); // m; across the view when the pair appears
  const s = dirOf(H.az, H.alt), I = world(H.core[0], H.core[1], terrainH(H.core[0], H.core[1]));
  const sh = simulateTracks({ E: H.energy, s, I, siteAlt: NORTH.refAlt + I.y, hFirst: H.hFirst, seed: 1, maxTracks: 45000, photons: 12000, spread: 3, 
    pair: { half: PAIR, dir: PAIR_DIR }, groundY: (x, z) => groundY(x, -z) });
  const view = makeShowerView(scene), pool = makeLightPool(scene, groundY), d0 = sh.d0;
  view.load(sh); pool.load({ I, s, d0, E: H.energy }); view.show(true); pool.mesh.visible = true;
  const altitude = (F) => NORTH.refAlt + I.y + (d0 - F) * s.y;
  const alive = (() => { // electrons and positrons in the drawing, against the distance travelled
    const n = 600, h = new Float32Array(n + 1);
    for (let i = 0; i < sh.N; i++) if (sh.kind[i] === 1) for (let k = Math.ceil(sh.t[2 * i] / d0 * n); k <= sh.t[2 * i + 1] / d0 * n; k++) h[k]++;
    return (F) => h[Math.round(clamp(F / d0) * n)];
  })();
  const flash = new THREE.DirectionalLight(0x1f5cff, 0);
  flash.position.copy(I).addScaledVector(s, 900); flash.target.position.copy(I);
  scene.add(flash, flash.target);

  // ---- Telescopes and their images ----
  const glowTex = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'), r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.25, 'rgba(140,200,255,0.55)'); r.addColorStop(1, 'rgba(40,110,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 128, 128);
    return new THREE.CanvasTexture(c);
  })();
  const tels = H.tels.map((e, i) => {
    const t = array[i], im = readImage(e), halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, fog: false, opacity: 0 }));
    t.pixels.material.toneMapped = false; pose(t, 0, 70); t.root.updateMatrixWorld(true);
    halo.scale.setScalar(t.kind === 'LST' ? 46 : 26); halo.position.copy(t.el.localToWorld(v(0, 0, -t.F))); scene.add(halo);
    return { e, t, im, halo, at: arrivalAt(t.el.localToWorld(v(0, 0, 0)), I, s, d0), shown: null, stamped: null };
  });
  const col = new THREE.Color(), pixCol = (L) => { const [r, g2, b] = recordColour(L); return col.setRGB(r / 255, g2 / 255, b / 255).convertSRGBToLinear(); };
  const spark = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, fog: false, opacity: 0 }));
  spark.position.copy(I).addScaledVector(s, d0); scene.add(spark);
  function paint(x, ns) { // ns of the recording: 0 for an empty camera, RECORD for the complete picture
    if (x.shown === ns) return;
    x.shown = ns;
    for (let i = 0; i < x.im.level.length; i++) x.t.pixels.setColorAt(i, pixCol(levelAt(x.im, i, ns)));
    x.t.pixels.instanceColor.needsUpdate = true;
  }
  const inside = tels[2]; // LSTN-03: the light crosses its camera in 6 ns, 14 ns after the start of the recording

  // ---- Chapters and captions ----
  const CH = [
    [0, 'La Palma'], [13, 'The target'], [26, 'The gamma ray'], [47, 'The flash'], [61, 'The camera'], [74, 'Thirteen eyes'], [90, 'The map'], [106, ''],
  ];
  const END = 106;
  const CAPTIONS = [
    [0.8, 6.4, 'Night on La Palma, 2200 m up. These are the telescopes of CTAO-North, as they will stand once the array is built.'],
    [6.9, 12.8, 'They are waiting for gamma rays: the most energetic light there is, and no eye can see it.'],
    [13.4, 18.8, 'Find the Big Dipper. Tonight the telescopes point next to its bowl.'],
    [19.3, 25.8, 'A galaxy lies there, 2.6 billion light-years away, with a giant black hole at its centre. Its name is 1ES&nbsp;1011+496.'],
    [26.6, 31.2, 'One gamma ray from that galaxy reaches the Earth. It carries 500 billion times the energy of visible light.'],
    [31.7, 36.4, '42 km up it meets the air and turns into matter: an electron and its antiparticle, a positron.'],
    [36.9, 41.6, 'They make new gamma rays, which make new pairs. Within a few kilometres there are more than a thousand.'],
    [42.1, 46.8, 'These particles outrun light itself, which is slower in air. That makes them shine, in blue.'],
    [47.4, 53.4, 'The particles die out high above the ground. Their blue light lands: a disc 250 m wide and about a metre thick.'],
    [53.9, 60.6, 'It crosses the array in less than a millionth of a second. An eye would miss it.'],
    [61.6, 65.4, 'This is the camera of a 23 m telescope: 1855 sensors that take a billion pictures per second.'],
    [65.8, 69.6, 'The flash crosses it in 6 billionths of a second. The streak is a picture of the cascade, 10 km up.'],
    [70, 73.7, 'After 40 pictures the recording stops. The blue grain all over is noise: light of the night sky, adding up.'],
    [74.5, 79.4, 'All thirteen telescopes saw the same cascade, each from its own side.'],
    [79.9, 84.6, 'Lay the pictures on top of one another and draw a line along each streak.'],
    [85.1, 89.6, 'The lines cross where the gamma ray came from. This one is right to 0.04°, less than a tenth of the width of the full Moon.'],
    [90.4, 96.4, 'One gamma ray makes one dot. Most dots are not even gamma rays: cosmic rays rain in from everywhere.'],
    [96.9, 105.4, 'Keep counting, and one spot stands out. That is the galaxy.'],
  ];
  // Front of the shower: distance travelled since the first interaction (m) against T
  const FRONT = [[26, -21000], [31.2, -260], [34.6, 760], [36.8, 20500], [38.5, 27000], [42, 32000], [47, 37500], [47.8, d0 - 1250], [50.8, d0 - 400], [58.6, d0 + 230], [61, d0 + 520], [62, d0 + 3000]];
  function curve(K, T) { // monotone cubic through the points
    if (T <= K[0][0]) return K[0][1]; const n = K.length; if (T >= K[n - 1][0]) return K[n - 1][1];
    let i = 0; while (T > K[i + 1][0]) i++;
    const sl = (j) => (K[j + 1][1] - K[j][1]) / (K[j + 1][0] - K[j][0]), m = (j) => { if (j <= 0) return sl(0); if (j >= n - 1) return sl(n - 2); const a = sl(j - 1), b = sl(j); return a * b <= 0 ? 0 : 2 * a * b / (a + b); };
    const h = K[i + 1][0] - K[i][0], t = (T - K[i][0]) / h, t2 = t * t, t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * K[i][1] + (t3 - 2 * t2 + t) * h * m(i) + (3 * t2 - 2 * t3) * K[i + 1][1] + (t3 - t2) * h * m(i + 1);
  }
  const front = (T) => curve(FRONT, T);
  // Times at which the recording is played: in the camera, then in all thirteen at once
  const CAM_T0 = 63.2, CAM_T1 = 72.8, ALL_T0 = 75.2, ALL_T1 = 79, record = (T, a, b) => RECORD * clamp((T - a) / (b - a));

  // ---- Camera shots: { p, q, fov }. fov is that of a wide window; narrow ones get more height ----
  const helper = new THREE.PerspectiveCamera();
  const shot = (p, look, fov, up = UP) => { helper.up.copy(up); helper.position.copy(p); helper.lookAt(look); return { p: p.clone(), q: helper.quaternion.clone(), fov }; };
  const blend = (a, b, t) => ({ p: a.p.clone().lerp(b.p, t), q: a.q.clone().slerp(b.q, t), fov: Math.exp(mix(Math.log(a.fov), Math.log(b.fov), t)) });
  const at = (E, N, up) => world(E, N, terrainH(E, N) + up);
  const srcDir = sky.direction(...SOURCE);
  function opening(T) {
    const p = at(mix(-36, -4, T / 26), mix(-226, -196, T / 26), 3.2), wide = shot(p, p.clone().add(dirOf(mix(4, 32, ease(1, 14, T)), mix(17, 44, ease(5, 15.5, T)))), mix(60, 72, ease(8, 15, T)));
    if (T < 18) return wide;
    const near = shot(p, p.clone().add(srcDir), 15);
    return blend(wide, near, ease(18, 24.5, T));
  }
  // Beside the shower, looking across it, with the front a little below the middle of the picture
  function chase(T) {
    const F = Math.max(front(T), -21000), P = I.clone().addScaledVector(s, d0 - F), az = mix(300, 335, ease(28, 47, T)) * RAD;
    const dist = curve([[26, 900], [31, 330], [34.4, 420], [38.2, 1500], [42.5, 2500], [47, 3000]], T), rise = curve([[26, 0.2], [38, 0.2], [47, 0.4]], T);
    const p = P.clone().add(v(Math.sin(az) * dist, rise * dist, -Math.cos(az) * dist));
    return shot(p, P.clone().addScaledVector(s, 0.13 * dist), 48);
  }
  const site0 = world(20, -30, 45);
  function sweep(T) {
    const a = mix(222, 196, ease(47, 61, T)) * RAD, r = mix(560, 470, ease(47, 61, T)), p = at(20 + r * Math.sin(a), -30 + r * Math.cos(a), 0); p.y = Math.max(p.y + 20, mix(210, 150, ease(47, 58, T)));
    return shot(p, site0.clone().add(v(0, curve([[47, 640], [50.5, 300], [54, 45], [61, 10]], T), 0)), 52);
  }
  const local = (x, y, z) => inside.t.el.localToWorld(v(x, y, z)), upCam = local(0, 1, 0).sub(local(0, 0, 0));
  function inCamera(T) {
    const F = inside.t.F, z = mix(6.6, 5.1, ease(63, 74, T));
    return shot(local(mix(1.0, 0.25, ease(63, 74, T)), 0.1, -F + z), local(0, -0.55, -F), 40, upCam);
  }
  function dive(T) {
    const a = sweep(T), b = inCamera(T), t = ease(60.8, 63.6, T), F = inside.t.F, via = local(-10, -4, -F + 26), out = blend(a, b, t);
    const p = a.p.clone().multiplyScalar((1 - t) ** 2).addScaledVector(via, 2 * t * (1 - t)).addScaledVector(b.p, t * t);
    const face = shot(p, local(0, 0, -F), out.fov, UP.clone().lerp(upCam, ease(0.3, 1, t)).normalize());
    face.q = a.q.clone().slerp(face.q, ease(0, 0.45, t)).slerp(b.q, ease(0.7, 1, t));
    return face;
  }
  const shotAt = (T) => T < 26 ? opening(T) : T < 47 ? chase(T) : T < 60.8 ? sweep(T) : T < 63.6 ? dive(T) : inCamera(T);

  // ---- Flat pictures: the thirteen images, then the sky map ----
  const cv = $('flat'), g = cv.getContext('2d'), SKY = H.source;
  const WIDTH = { LST: 4.8, MST: 8.5 }; // degrees
  // One camera, as seen on the sky: east to the right, up at the top. 640 px across.
  const stamp = (x, c, levelOf, css, alphaOf) => paintCamera(c.getContext('2d'), 320, 320, 640 / WIDTH[x.e.kind] / (H.focal[x.e.kind] * RAD), levelOf, css, alphaOf);
  function replay(x, ns) { // the picture at time ns; pixels only ever get brighter, so going forwards only those that changed are drawn
    const back = x.stamped === null || ns < x.stamped; if (back) { x.full.getContext('2d').clearRect(0, 0, 640, 640); x.shades = new Int8Array(1855).fill(-1); }
    stamp(x, x.full, (i) => { const L = levelAt(x.im, i, ns), b = shadeOf(L); if (b === x.shades[i]) return -1; x.shades[i] = b; return L; });
    x.stamped = ns;
  }
  for (const x of tels) {
    for (const k of ['full', 'clean']) { x[k] = document.createElement('canvas'); x[k].width = x[k].height = 640; }
    replay(x, 0); stamp(x, x.clean, (i) => x.im.kept[i] ? x.im.level[i] : -1, CLEAN_CSS, (L) => clamp(0.25 + L));
  }
  const COL = { LST: '#ffd27a', MST: '#8fd3ff' };
  // sky map: reconstructed directions, first the hero event
  const pairs = (b) => { const a = decode16(b), o = []; for (let i = 0; i < a.length; i += 2) o.push([a[i] / 5000, a[i + 1] / 5000]); return o; };
  const gam = pairs(SKYMAP.gamma).slice(0, 350), pro = pairs(SKYMAP.proton), rnd = mulberry(5), dots = [H.reco];
  for (let i = pro.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [pro[i], pro[j]] = [pro[j], pro[i]]; } // the simulation reuses showers, so neighbours in the file look alike
  for (let a = 0, b = 0; a < gam.length || b < pro.length;) { if (b >= pro.length || (a < gam.length && rnd() < gam.length / (gam.length + pro.length))) dots.push(gam[a++]); else dots.push(pro[b++]); }
  const MAP = 220, HALF = 2.3, map = document.createElement('canvas'); map.width = map.height = MAP;
  const mg = map.getContext('2d'), mapImg = mg.createImageData(MAP, MAP), dens = new Float32Array(MAP * MAP), SIG = 0.075 / (2 * HALF) * MAP, KR = Math.ceil(3 * SIG);
  let counted = 0;
  function count(n) {
    if (n < counted) { dens.fill(0); counted = 0; }
    for (; counted < n; counted++) {
      const [x, y] = dots[counted], u = (x - SKY[0] + HALF) / (2 * HALF) * MAP, w = (HALF - (y - SKY[1])) / (2 * HALF) * MAP;
      for (let j = Math.max(0, Math.ceil(w - KR)); j < Math.min(MAP, w + KR); j++) for (let i = Math.max(0, Math.ceil(u - KR)); i < Math.min(MAP, u + KR); i++) dens[j * MAP + i] += Math.exp(-((i - u) ** 2 + (j - w) ** 2) / (2 * SIG * SIG));
    }
  }
  const RAMP = [[10, 16, 32], [20, 44, 104], [36, 110, 200], [120, 200, 255], [255, 236, 150], [255, 255, 255]];
  const mapCount = (T) => Math.round(Math.min(dots.length, T < 91 ? 1 : 1 + Math.pow((T - 91) / 13, 2.6) * dots.length));
  function drawFlat(T) {
    const a = ease(74, 75, T); cv.style.opacity = a; cv.style.visibility = a ? 'visible' : 'hidden';
    if (!a) return;
    const W = cv.width, Hh = cv.height, px = W / cv.clientWidth, top = (innerWidth < 760 ? 56 : 16) * px, room = Hh - top - (innerHeight < 560 ? 130 : 176) * px, S = Math.min(W, room), cx = W / 2, cy = top + room / 2;
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'source-over'; g.fillStyle = '#0a1020'; g.fillRect(0, 0, W, Hh);
    const m = ease(79.4, 82.6, T), z = ease(82, 89, T), toMap = ease(89.6, 91, T), deg = mix(mix(S / 5, S / 4.1, z), S / (2 * HALF), toMap);
    const X = (lon) => cx + (lon - SKY[0] * m) * deg, Y = (lat) => cy - (lat - SKY[1] * Math.max(z, toMap)) * deg;
    if (toMap < 1) {
      const wide = W > Hh, cols = wide ? 5 : 3, rows = Math.ceil(13 / cols), cell = Math.min(W * 0.94 / cols, room / rows);
      g.font = `600 ${13 * px}px Archivo, sans-serif`; g.textAlign = 'center';
      tels.forEach((x, i) => {
        const row = Math.floor(i / cols), n = Math.min(cols, 13 - row * cols), gx = cx + (i % cols - (n - 1) / 2) * cell, gy = cy + (row - (rows - 1) / 2) * cell, inn = ease(74.2 + i * 0.05, 74.8 + i * 0.05, T);
        const sz = mix(cell * 0.88, WIDTH[x.e.kind] * deg, m), mx = mix(gx, X(0), m), my = mix(gy - 8 * px, Y(0), m);
        g.globalAlpha = inn * (1 - ease(0, 0.3, m)); if (g.globalAlpha > 0) { g.drawImage(x.full, mx - sz / 2, my - sz / 2, sz, sz); g.fillStyle = COL[x.e.kind]; g.fillText(x.e.name, mx, my + cell * 0.5); }
        g.globalCompositeOperation = 'lighter'; g.globalAlpha = inn * ease(0, 0.25, m) * 0.62 * (1 - 0.45 * z) * (1 - toMap); if (g.globalAlpha > 0) g.drawImage(x.clean, mx - sz / 2, my - sz / 2, sz, sz);
        g.globalCompositeOperation = 'source-over';
        // the axis of the streak, growing out of its centre of gravity
        const d = ease(82.4 + i * 0.16, 83.8 + i * 0.16, T) * 3.2; g.globalAlpha = 0.75 * (1 - toMap);
        if (d > 0) { const [lx, ly] = x.e.axis, [u, w] = x.e.cog; g.strokeStyle = COL[x.e.kind]; g.lineWidth = (x.e.kind === 'LST' ? 1.8 : 1) * px; g.beginPath(); g.moveTo(X(u - lx * d), Y(w - ly * d)); g.lineTo(X(u + lx * d), Y(w + ly * d)); g.stroke(); }
      });
      const f = ease(85.4, 86.4, T) * (1 - toMap);
      if (f) { const x = X(H.reco[0]), y = Y(H.reco[1]); g.globalAlpha = f; const r = 90 * px; g.globalCompositeOperation = 'lighter'; g.drawImage(glowTex.image, x - r, y - r, 2 * r, 2 * r); g.globalCompositeOperation = 'source-over'; }
    }
    if (toMap > 0) {
      const n = mapCount(T), hot = Math.max(3.2, dens.reduce((p, c) => Math.max(p, c), 0)); count(n);
      for (let i = 0; i < dens.length; i++) { const u = Math.min(0.999, Math.pow(dens[i] / hot, 0.62)) * (RAMP.length - 1), k = u | 0, f = u - k; for (let c = 0; c < 3; c++) mapImg.data[4 * i + c] = mix(RAMP[k][c], RAMP[k + 1][c], f); mapImg.data[4 * i + 3] = 255; }
      mg.putImageData(mapImg, 0, 0);
      const side = 2 * HALF * deg; g.globalAlpha = toMap; g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
      g.save(); g.beginPath(); g.arc(cx, cy, side / 2, 0, 7); g.clip(); g.drawImage(map, cx - side / 2, cy - side / 2, side, side); g.restore();
      g.strokeStyle = 'rgba(160,200,255,0.35)'; g.lineWidth = px; g.beginPath(); g.arc(cx, cy, side / 2, 0, 7); g.stroke();
      g.fillStyle = '#fff';
      const fresh = Math.max(24, n * 0.05); // the newest showers show as white dots
      for (let i = Math.max(0, Math.floor(n - fresh)); i < n; i++) { const [x, y] = dots[i]; if (Math.hypot(x - SKY[0], y - SKY[1]) > HALF) continue; g.globalAlpha = toMap * 0.85 * (1 - (n - 1 - i) / fresh) * (T > 104.2 ? 0 : 1); g.beginPath(); g.arc(X(x), Y(y), 2 * px, 0, 7); g.fill(); }
      g.globalAlpha = toMap; g.strokeStyle = 'rgba(255,255,255,0.7)'; g.lineWidth = 1.2 * px; const mr = 0.26 * deg, bx = Math.min(W - mr - 26 * px, cx + side / 2 - mr * 0.9), by = cy + side / 2 - mr;
      g.beginPath(); g.arc(bx, by, mr, 0, 7); g.stroke(); g.font = `${13 * px}px Archivo, sans-serif`; g.textAlign = 'center'; g.fillText('Full Moon', bx, by - mr - 7 * px);
      const lab = ease(99.5, 100.5, T); if (lab) { g.globalAlpha = lab; g.font = `640 ${15 * px}px Archivo, sans-serif`; g.textAlign = 'left'; g.fillText('1ES 1011+496', cx + 0.3 * deg, cy - 0.22 * deg); }
      g.globalAlpha = 1;
    }
  }

  // ---- What stands on the screen besides ----
  const capEl = $('caption'), badge = $('badge'), hud = $('hud'), fade = $('fade'), ring = $('ring'), chapters = $('chapters'), proj = new THREE.Vector3();
  CH.slice(0, -1).forEach(([t, name], i) => {
    const b = document.createElement('button'); b.type = 'button'; b.style.flexGrow = CH[i + 1][0] - t; b.innerHTML = `<i></i><span>${name}</span>`; b.setAttribute('aria-label', `Go to: ${name}`);
    b.onclick = () => { go(t); }; chapters.appendChild(b);
  });
  const bars = [...chapters.children];
  const sig = (x) => { const p = Math.pow(10, Math.floor(Math.log10(x)) - 1), n = Math.round(x / p) * p; return n >= 1e9 ? `${+(n / 1e9).toPrecision(2)} billion` : n >= 1e6 ? `${+(n / 1e6).toPrecision(2)} million` : Math.round(n).toLocaleString('en'); };
  function slowdown(T) {
    if (T >= CAM_T0 && T < CAM_T1) return 1e9 * (CAM_T1 - CAM_T0) / RECORD;
    if (T >= ALL_T0 && T < ALL_T1) return 1e9 * (ALL_T1 - ALL_T0) / RECORD;
    if (T < 26.4 || T > 60.8) return 0;
    const f = (front(T + 0.05) - front(T - 0.05)) / 0.1; return f > 1 ? 2.998e8 / f : 0;
  }
  const names = [...document.querySelectorAll('#names span')], namesMid = (F) => new THREE.Vector3().copy(I).addScaledVector(s, d0 - F).project(cam).x;
  let lastCap = '', lastBadge = '', badgeAt = -9;
  function overlay(T) {
    const c = started && T < END && CAPTIONS.find(([a, b]) => T >= a && T < b), txt = c ? c[2] : ''; if (txt !== lastCap) { if (txt) capEl.innerHTML = txt; capEl.classList.toggle('on', !!txt); lastCap = txt; }
    const S = slowdown(T); if (Math.abs(T - badgeAt) > 0.35 || !S !== !lastBadge) { const b = S ? `Slowed down ${sig(S)} times` : ''; if (b) badge.textContent = b; badge.classList.toggle('on', !!b); lastBadge = b; badgeAt = T; }
    const F = front(T), h = T > 28 && T < 47 ? `<b>${(altitude(F) / 1000).toFixed(F < 0 || altitude(F) > 2e4 ? 0 : 1)} km</b> above the sea` + (F > 200 ? `<br><b>${alive(F).toLocaleString('en')}</b> electrons and positrons` : '')
      : T > CAM_T0 && T < 79.4 && !(T > 74 && T < ALL_T0) ? `picture <b>${Math.max(1, Math.ceil(T < 74 ? record(T, CAM_T0, CAM_T1) : record(T, ALL_T0, ALL_T1)))}</b> of ${RECORD}`
      : T > 91 ? `<b>${mapCount(T).toLocaleString('en')}</b> ${mapCount(T) > 1 ? 'showers' : 'shower'}` : '';
    if (hud.innerHTML !== h) hud.innerHTML = h; hud.classList.toggle('on', !!h);
    fade.style.opacity = Math.max(1 - Math.min(Math.abs(T - 26) / 0.55, 1), 1 - Math.min(Math.abs(T - 47) / 0.5, 1), T < 1.2 ? 1 - T / 1.2 : 0);
    // names on the particles where the gamma ray turns into two
    const spread = PAIR * (1 - Math.exp(-Math.max(0, F) / 260)), across = PAIR_DIR.clone().addScaledVector(s, -PAIR_DIR.dot(s)).normalize();
    for (const [el, side, a] of [[names[0], 0, ease(27.4, 28, T) * (F < 0 ? 1 : 0)], [names[1], 1, ease(32.3, 32.8, T) * (1 - ease(35, 35.5, T))], [names[2], -1, ease(32.3, 32.8, T) * (1 - ease(35, 35.5, T))]]) {
      el.style.opacity = a; if (!a) continue;
      proj.copy(I).addScaledVector(s, d0 - F).addScaledVector(across, side * spread).project(cam);
      el.style.transform = `translate(${(proj.x + 1) / 2 * innerWidth}px, ${(1 - proj.y) / 2 * innerHeight}px)`; if (side) el.classList.toggle('left', proj.x < namesMid(F));
    }
    const r = ease(21, 23, T) * (T < 26 ? 1 : 0); ring.style.opacity = r;
    if (r) { proj.copy(srcDir).multiplyScalar(5e4).add(cam.position).project(cam); ring.style.transform = `translate(${(proj.x + 1) / 2 * innerWidth}px, ${(1 - proj.y) / 2 * innerHeight}px)`; }
    bars.forEach((b, i) => { b.firstChild.style.transform = `scaleX(${clamp((T - CH[i][0]) / (CH[i + 1][0] - CH[i][0]))})`; b.classList.toggle('now', T >= CH[i][0] && T < CH[i + 1][0]); });
  }

  // ---- One frame ----
  let turn = 0;
  const cloudColour = clouds.material.color.clone();
  function frame(T, time) {
    const F = front(T), S = shotAt(T), k = ease(8, 14.5, T);
    for (const t of telescopes) if (T < 15 || t.curEl !== 70) pose(t, mix(-32, 0, k), mix(38, 70, k)); // LSTs turn faster than this
    cam.position.copy(S.p); cam.quaternion.copy(S.q);
    cam.fov = cam.aspect >= 1.3 ? S.fov : Math.min(100, 2 * Math.atan(Math.tan(S.fov * RAD / 2) * Math.pow(1.3 / cam.aspect, 0.72)) / RAD);
    cam.near = T > 61 ? 0.3 : 1; cam.updateProjectionMatrix(); cam.updateMatrixWorld();
    const showerOn = T > 26 && T < 61.5;
    view.show(showerOn); pool.show(T > 47 && T < 62, T < 61.2); pool.move(F);
    const high = T >= 26 && T < 47; earth.group.visible = high; if (high) earth.update(cam);
    for (const o of onGround) o.visible = !high;
    spark.material.opacity = T < 47 && F > 0 ? 0.55 * Math.exp(-F / 160) : 0; spark.scale.setScalar(16); // a small mark where the gamma ray ends
    view.U.front.value = F; view.U.tail.value = T < 47 ? 1500 : 400; view.U.trace.value = T < 47 ? 0.3 : 0.10; view.U.gain.value = T < 47 ? mix(1.5, 0.2, ease(35, 41, T)) : 0.6;
    view.U.dot.value = T < 47 ? mix(2.6, 1, ease(34.5, 37, T)) : 0.9; view.U.blue.value = T < 47 ? 0.8 : 1.25; view.rain.visible = T > 40 && T < 61.5;
    flash.intensity = T > 47 && T < 62 ? 1.0 * Math.exp(-(((F - d0 - 20) / 190) ** 2)) : 0;
    clouds.material.color.copy(cloudColour).multiplyScalar(1 / (1 + 9 * flash.intensity)); // the flash lights the array, not the clouds far below
    for (const x of tels) {
      const late = F - x.at, lit = T > 47 && late > 0;
      x.halo.material.opacity = lit && T < 62 ? (0.85 * Math.exp(-late / 90) + 0.22) * (1 - ease(60.6, 61.8, T)) : 0;
      if (T < 60.8) paint(x, lit ? RECORD : 0);
    }
    if (T >= 60.8 && T < 75.2) paint(inside, record(T, CAM_T0, CAM_T1));
    if (T > 73) { // redraw the flat pictures that are out of date, a few per frame
      const ns = Math.round(2 * record(T, ALL_T0, ALL_T1)) / 2; let n = 4;
      for (let i = 0; i < tels.length && n; i++) { const x = tels[turn = (turn + 1) % tels.length]; if (x.stamped !== ns) { replay(x, ns); n--; } }
    }
    renderer.toneMappingExposure = mix(1.05, 0.55, ease(47, 49, T) * (1 - ease(59.5, 62, T))); // darker night while the light lands
    sky.dipper.visible = T > 13 && T < 26; sky.dipU.draw.value = ease(13.6, 17, T); sky.dipU.fade.value = 1 - ease(20, 23, T);
    sky.starU.gain.value = mix(1, 6, ease(19, 24, T) * (T < 26 ? 1 : 0));
    sky.update(cam, time);
    drawFlat(T); overlay(T);
    if (T < 75.2) renderer.render(scene, cam);
  }

  // ---- Playing ----
  let warm = 0, T = 0, playing = false, started = false, last = 0;
  const playBtn = $('play');
  const setPlaying = (p) => { playing = p; playBtn.classList.toggle('paused', !p); playBtn.setAttribute('aria-label', p ? 'Pause' : 'Play'); };
  function go(t) { T = clamp(t, 0, END); $('end').hidden = true; document.body.classList.remove('ended'); if (!started) begin(t); setPlaying(true); }
  function begin(t = 0) { started = true; T = t; $('start').hidden = true; document.body.classList.add('running'); setPlaying(true); }
  function finish() { setPlaying(false); if (kiosk) return setTimeout(() => go(0), 6000); $('end').hidden = false; document.body.classList.add('ended'); $('end').querySelector('a, button').focus({ preventScroll: true }); }
  $('go').onclick = () => begin();
  $('again').onclick = () => go(0);
  $('skip').onclick = () => { T = END; frame(T, 0); finish(); };
  playBtn.onclick = () => { if (T >= END) go(0); else setPlaying(!playing); };
  $('full').onclick = () => { if (document.fullscreenElement) document.exitFullscreen(); else if (document.documentElement.requestFullscreen) document.documentElement.requestFullscreen(); };
  const dlg = $('real'); document.querySelectorAll('[data-real]').forEach((b) => { b.onclick = () => { const was = playing; setPlaying(false); dlg.showModal(); dlg.scrollTop = 0; dlg.onclose = () => { if (was) setPlaying(true); }; }; });
  addEventListener('keydown', (e) => {
    if (dlg.open || !started) return;
    if (e.key === ' ' && !(e.target.closest && e.target.closest('button, a'))) { e.preventDefault(); playBtn.click(); }
    const i = CH.findIndex(([t], j) => j < CH.length - 1 && T >= t && T < CH[j + 1][0]);
    if (e.key === 'ArrowRight') { if (i >= 0 && i < CH.length - 2) go(CH[i + 1][0]); else $('skip').click(); }
    if (e.key === 'ArrowLeft') go(T - CH[Math.max(0, i)][0] > 2 || i <= 0 ? CH[Math.max(0, i)][0] : CH[i - 1][0]);
  });
  const size = () => { const d = Math.min(devicePixelRatio, 2); cv.width = innerWidth * d; cv.height = innerHeight * d; }; size(); addEventListener('resize', size);
  const WARM = [30, 45, 48, 57, 66, 76, 82, 90.3, 95];
  function tick(now) {
    const dt = Math.min(0.1, (now - last) / 1000); last = now;
    if (playing) { T += dt; if (T >= END) { T = END; finish(); } }
    // Draw moments from later chapters once, out of sight, so that nothing has to be compiled or uploaded while the tour runs
    if (warm < WARM.length && (warm || earth.ready())) frame(WARM[warm++], 0);
    frame(started ? T : 3.2 + 2 * Math.sin(now / 9000), now / 1000);
    requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);
  if (kiosk) begin();
  window.tour = { go, freeze: (t) => { go(t); setPlaying(false); }, get T() { return T; } };
})();
