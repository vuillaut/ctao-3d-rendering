// Array pages: labels, pointing, air showers, event display, picking, on top of the scene in array-scene.js.
// initArray(SITE) reads its controls from fixed element ids (see ctao-north.html).

function initArray(SITE) {
  const $ = (id) => document.getElementById(id);
  const { renderer, scene, cam, controls, M, sky, telescopes, array, terrainH, groundY, inner, vegetation, landmarks, pose, center: [cE, cN] } = buildArray(SITE, $('view'));

  // ---- Labels ----
  const labelLayer = $('labels');
  for (const t of [...telescopes, ...landmarks]) {
    const d = document.createElement('div');
    d.className = 'label ' + (t.context || t.kind === 'context' ? 'context' : t.kind.toLowerCase());
    d.textContent = t.name;
    labelLayer.appendChild(d);
    t.label = d;
  }

  const clock = new THREE.Clock(), RAD = Math.PI / 180;
  const pointingDir = (azDeg, elDeg) => v(Math.sin(azDeg * RAD) * Math.cos(elDeg * RAD), Math.sin(elDeg * RAD), -Math.cos(azDeg * RAD) * Math.cos(elDeg * RAD));

  // ---- Pointing ----
  const azIn = $('az'), elIn = $('el');
  let tgtAz = 0, tgtEl = 60, parked = false, burst = null;
  function setTarget(a, e, park = false) {
    tgtAz = ((a % 360) + 360) % 360; tgtEl = e; parked = park;
    azIn.value = Math.round(tgtAz); elIn.value = Math.round(Math.max(0, e));
    $('azv').textContent = azIn.value;
    $('elv').textContent = Math.round(e);
  }
  const free = (a, e, park) => { leaveTarget(); endBurst(); setTarget(a, e, park); };
  azIn.oninput = () => free(+azIn.value, +elIn.value);
  elIn.oninput = () => free(+azIn.value, +elIn.value);
  $('park').onclick = () => free(0, 0, true);
  $('zenith').onclick = () => free(tgtAz, 90);
  const azErr = (t) => Math.abs(((tgtAz - t.curAz + 540) % 360) - 180);
  const onTargetNow = (t) => azErr(t) < 0.3 && Math.abs((parked && t.kind === 'LST' ? -5 : tgtEl) - t.curEl) < 0.3;
  function stepPointing(dt) {
    let onTarget = 0;
    for (const t of telescopes) {
      const wantEl = parked && t.kind === 'LST' ? -5 : tgtEl; // LSTs park slightly below the horizon
      const dAz = ((tgtAz - t.curAz + 540) % 360) - 180;       // shortest way round
      const [stepAz, stepEl] = slewStep(t, t.curEl, dAz, wantEl, t.slewRate * dt);
      if (stepAz || stepEl) pose(t, t.curAz + stepAz, t.curEl + stepEl);
      if (!t.context && onTargetNow(t)) onTarget++;
    }
    return onTarget;
  }

  // ---- Targets: turn the sky until the source stands well placed, then point and look at it ----
  const skyMark = document.createElement('div'); skyMark.className = 'skymark'; skyMark.hidden = true; labelLayer.appendChild(skyMark);
  let target = null, markDir = v(0, 1, 0), skyMove = null, camMove = null;
  const leaveTarget = () => { target = null; skyMark.hidden = true; for (const b of $('targets').children) b.setAttribute('aria-pressed', 'false'); $('targetText').textContent = 'Pointing by hand.'; };
  // Behind the array and a little to the side, looking the way the telescopes look
  function viewTowards(azDeg) {
    const D = SITE.viewDist * (innerWidth < innerHeight ? 1.35 : 1), b = (azDeg + 180 + 28) * RAD, a = azDeg * RAD;
    const p = v(cE + Math.sin(b) * D, 0, -cN - Math.cos(b) * D); p.y = Math.max(terrainH(p.x, -p.z) + 0.04 * D, groundY(cE, cN) + 0.17 * D);
    return { p, look: v(cE + Math.sin(a) * 0.15 * D, groundY(cE, cN) + 0.31 * D, -cN - Math.cos(a) * 0.15 * D) };
  }
  // Fly to a view. up: on the way, look up at that place in the sky for a moment
  function flyTo({ p, look }, seconds, up = null) {
    if (!seconds) { cam.position.copy(p); controls.target.copy(look); return; }
    camMove = { t: 0, T: seconds, p0: cam.position.clone(), l0: controls.target.clone(), p1: p, l1: look, up };
  }
  const foldPanel = () => { if (innerWidth <= 640) $('controls').open = false; }; // on a phone the panel hides the scene
  const upLook = new THREE.Vector3();
  function stepCamera(dt) {
    const m = camMove; m.t = Math.min(1, m.t + dt / m.T); const k = smoothstep(0, m.up ? 0.45 : 1, m.t);
    cam.position.lerpVectors(m.p0, m.p1, k); cam.position.y = Math.max(cam.position.y, groundY(cam.position.x, -cam.position.z) + 3);
    controls.target.lerpVectors(m.l0, m.l1, k);
    if (m.up) {
      const w = smoothstep(0.05, 0.4, m.t) * (1 - smoothstep(0.62, 1, m.t)), d = controls.target.distanceTo(cam.position);
      upLook.subVectors(controls.target, cam.position).normalize().lerp(m.up, w).normalize().multiplyScalar(d).add(cam.position); cam.lookAt(upLook);
    } else cam.lookAt(controls.target);
    if (m.t >= 1) camMove = null;
  }
  function choose(g, first = false) {
    endBurst();
    target = g; g = SITE.targets.find((x) => x === g);
    let culm = 90 - Math.abs(SITE.latitude - g.dec), L = siderealAtAltitude(SITE.latitude, g.ra, g.dec, Math.min(62, culm - 1.5), g.side || -1);
    const from = sky.sidereal, d = ((L - from + 540) % 360) - 180;
    sky.setTime(L); const [az, el] = sky.azAlt(g.ra, g.dec); markDir = sky.direction(g.ra, g.dec).clone();
    if (!first) { sky.setTime(from); skyMove = { t: 0, from, d }; }
    skyMark.textContent = g.name; skyMark.className = 'skymark'; skyMark.hidden = false;
    [...$('targets').children].forEach((b, i) => b.setAttribute('aria-pressed', String(SITE.targets[i] === g)));
    $('targetText').textContent = g.text;
    setTarget(az, el);
    if (first) for (const t of telescopes) pose(t, az, el);
    flyTo(viewTowards(az), first ? 0 : 7, markDir);
  }
  for (const g of SITE.targets) { const b = document.createElement('button'); b.type = 'button'; b.textContent = g.name; b.onclick = () => { choose(g); foldPanel(); }; $('targets').appendChild(b); }
  controls.addEventListener('start', () => { camMove = null; });

  // ---- Gamma-ray burst: a random place in the sky, and a clock in real time ----
  const fast = array.some((t) => t.kind === 'LST') ? 'LST' : array.some((t) => t.kind === 'MST') ? 'MST' : 'SST';
  const alertBox = $('alert');
  function endBurst() { if (!burst) return; burst = null; alertBox.hidden = true; }
  $('grb').onclick = () => {
    endBurst(); leaveTarget(); foldPanel();
    const lead = array.find((t) => t.kind === fast), az = lead.curAz + (Math.random() < 0.5 ? -1 : 1) * (110 + Math.random() * 65), el = 38 + Math.random() * 30;
    setTarget(az, el); markDir = pointingDir(az, el);
    burst = { t0: clock.elapsedTime, done: 0, text: '' }; $('targetText').textContent = 'A gamma-ray burst, somewhere in the sky.';
    skyMark.textContent = 'Gamma-ray burst'; skyMark.className = 'skymark burst'; skyMark.hidden = false;
    flyTo(viewTowards(az), 7, markDir); alertBox.hidden = false;
  };
  function stepBurst(now) {
    if (!burst) return;
    const s = now - burst.t0, list = array.filter((t) => t.kind === fast), n = list.filter(onTargetNow).length;
    if (!burst.done && n === list.length) { burst.done = s; nextShower = Math.min(nextShower, now + 0.6); }
    const all = array.every(onTargetNow);
    const text = burst.done
      ? `<b>${burst.done.toFixed(1)} s</b> The ${fast}s are on it, and the first showers come in.${all || array.every((t) => t.kind === fast) ? '' : ' The others are still turning.'}`
      : `<b>${s.toFixed(1)} s</b> Gamma-ray burst! A star collapsed, billions of light-years away, and the flash has just reached us. It fades within minutes, so the ${fast}s turn as fast as they can. ${n}/${list.length} there.`;
    if (text !== burst.text) { alertBox.innerHTML = text; burst.text = text; }
    skyMark.style.setProperty('--glow', burst.done ? Math.max(0.35, 1 - (s - burst.done) / 60) : 1);
    if (burst.done && s > burst.done + 45) endBurst();
  }

  // ---- Air showers ----
  // Physics-based toy model, numbers and sources in SHOWER_MODEL.md:
  // - energy from a power law (spread evenly in log E, or Crab-like E^-2.5)
  // - shower maximum X_max = X0 ln(E/Ec), longitudinal profile from the Greisen formula, in an
  //   exponential atmosphere; the axis is parallel to the pointing
  // - photon density on the ground rho(R, E) ~ 90 ph/m² per TeV inside the ~120 m pool, with an
  //   energy-dependent ring and fall-off; photoelectrons = rho × mirror area × 10 % efficiency
  // - each emission point is projected into every camera with a lateral spread of ~10 m;
  //   arrival times include path length and the refractive delay of the air
  // Real times are ns; display times are seconds.
  const C_LIGHT = 0.2998;     // m/ns
  const DESCENT = 2.0;        // s of shower development on screen, before the light comes near the ground
  const NEAR = 700;           // m: from here down the light is slowed further
  const INTRA = 0.12;         // display s per ns inside one image
  const X0 = 36.7, EC = 83e-6, X_SEA = 1030, H_ATM = 7600; // g/cm², TeV, g/cm², m (fits US Std 5-13 km)
  const H_OBS = SITE.refAlt, X_OBS = X_SEA * Math.exp(-H_OBS / H_ATM);
  const N1_OBS = 2.92e-4 * Math.exp(-H_OBS / 8400); // refractivity n - 1 at the site
  const EFF = 0.1, LAT_SPREAD = 10;                  // photon → p.e. efficiency; m
  const MIRROR = { LST: 369, MST: 88, SST: 6 };      // effective mirror area, m²
  const TRIG_SIZE = 50, TRIG_PE = 5, TRIG_PIX = 3;   // image size and pixels needed to trigger
  for (const t of array) { t.level = new Float32Array(t.pixPts.length); t.hits = null; t.dirty = true; t.lastSize = 0; }

  const greisen = (t, y) => { const s = 3 * t / (t + 2 * y); return 0.31 / Math.sqrt(y) * Math.exp(t * (1 - 1.5 * Math.log(s))); };
  const gauss = () => Math.sqrt(-2 * Math.log(1 - Math.random())) * Math.cos(2 * Math.PI * Math.random());
  const fmtE = (E) => E < 1 ? `${Number((E * 1000).toPrecision(2))} GeV` : `${E < 10 ? E.toFixed(1) : E.toFixed(0)} TeV`;
  function sampleEnergy() {
    const [Emin, Emax] = SITE.energy, u = Math.random();
    if (!$('spectrum') || $('spectrum').value !== 'crab') return Emin * Math.pow(Emax / Emin, u); // even in log E
    const a = 1 - 2.5;                                                                          // dN/dE ∝ E^-2.5
    return Math.pow(Math.pow(Emin, a) + u * (Math.pow(Emax, a) - Math.pow(Emin, a)), 1 / a);
  }

  const view = makeShowerView(scene), pool = makeLightPool(scene, groundY);
  pool.U.band.value = SITE.viewDist * 0.13; pool.U.trace.value = 0.3;
  let shower = null, eventCount = 0, nextShower = 1.2;
  function simulateShower(E) {
    const s = pointingDir(tgtAz, tgtEl), sinEl = Math.max(0.15, s.y);
    const Rimp = SITE.impactRadius + 150 * Math.max(0, Math.log10(E));   // brighter showers trigger from further out
    const rr = Rimp * Math.sqrt(Math.random()), ra = Math.random() * Math.PI * 2;
    const IE = cE + rr * Math.cos(ra), IN = cN + rr * Math.sin(ra);
    const I = world(IE, IN, terrainH(IE, IN));
    // longitudinal profile along the axis, in radiation lengths of slant depth
    const y = Math.log(E / EC), shift = gauss() * 0.95;                  // ~35 g/cm² shower-to-shower jitter
    const tGround = X_OBS / sinEl / X0, K = 40, samples = [];
    let wsum = 0;
    for (let k = 0; k < K; k++) {
      const t = 0.3 + (tGround - 0.3) * (k + 0.5) / K, tt = t - shift;
      if (tt <= 0.05) continue;
      const hAsl = H_ATM * Math.log(X_SEA / (t * X0 * sinEl)), D = hAsl - H_OBS;
      if (D < 30) continue;
      const w = greisen(tt, y);
      samples.push({ P: I.clone().addScaledVector(s, D / sinEl), d: D / sinEl, D, w });
      wsum += w;
    }
    for (const sm of samples) sm.w /= wsum;
    const used = samples.filter(sm => sm.w > 2e-3);
    const xMax = (y + shift) * X0, hMax = H_ATM * Math.log(X_SEA / (xMax * sinEl));

    const q = new THREE.Quaternion(), T = new THREE.Vector3(), u = new THREE.Vector3(), rel = new THREE.Vector3();
    const tels = [];
    for (const t of array) {
      t.el.updateMatrixWorld(true);
      t.el.localToWorld(T.set(0, 0, t.dishZ));
      t.el.getWorldQuaternion(q).invert();
      rel.subVectors(T, I);
      const R = rel.clone().addScaledVector(s, -rel.dot(s)).length();  // distance from the shower axis
      const size = rhoCherenkov(R, E) * MIRROR[t.kind] * EFF;         // photoelectrons collected by the mirror
      if (size < TRIG_SIZE) { tels.push({ t, R, size: 0, triggered: false, hits: [] }); continue; }
      const psf = t.pixPitch * 0.5, pixA = t.kind === 'SST' ? t.pixPitch ** 2 : t.pixPitch ** 2 * Math.sqrt(3) / 2;
      const img = [];
      for (const sm of used) {
        u.subVectors(sm.P, T);
        const dist = u.length();
        u.divideScalar(dist).applyQuaternion(q);
        if (u.z >= -0.5) continue;
        const sig = Math.hypot(t.F * LAT_SPREAD / dist, psf);
        // light from higher up crosses more air: path difference plus refractive delay (ns)
        const delay = N1_OBS * 8400 * (1 - Math.exp(-sm.D / 8400)) / sinEl;
        img.push({ x: t.F * u.x / u.z, y: t.F * u.y / u.z, w: sm.w * pixA / (2 * Math.PI * sig * sig), sig, s2: 2 * sig * sig, cut: 4 * sig, tns: (dist - sm.d + delay) / C_LIGHT });
      }
      const hits = [];
      let inCam = 0;
      for (let i = 0; i < t.pixPts.length; i++) {
        const [x, yy] = t.pixPts[i];
        let sum = 0, st = 0;
        for (const p of img) {
          const dx = x - p.x, dy = yy - p.y;
          if (dx > p.cut || dx < -p.cut || dy > p.cut || dy < -p.cut) continue;
          const g = p.w * Math.exp(-(dx * dx + dy * dy) / p.s2);
          sum += g; st += g * p.tns;
        }
        const pe = size * sum;
        inCam += pe;
        if (pe >= 1) hits.push([i, pe, st / sum]);
      }
      const triggered = inCam >= TRIG_SIZE && hits.filter(h => h[1] >= TRIG_PE).length >= TRIG_PIX;
      tels.push({ t, R, size: inCam, triggered, hits: triggered ? hits : [], tmin: triggered ? Math.min(...hits.map(h => h[2])) : 0 });
    }
    return { tels, I, s, IE, IN, E, hMax, trig: tels.filter(x => x.triggered) };
  }
  function showShower(now, forcedE) {
    // most showers land where few telescopes see them; redraw the impact until at least two do
    const E = forcedE || (burst ? 0.03 * Math.pow(10, Math.random() * 1.2) : sampleEnergy());
    let r = simulateShower(E);
    for (let k = 0; k < 12 && r.trig.length < 2; k++) r = simulateShower(E);
    const { tels, I, s, IE, IN, hMax, trig } = r;
    // the drawing: a cascade of particle tracks along the same axis
    const sh = simulateTracks({ E, s, I, siteAlt: SITE.refAlt + I.y, seed: 1 + Math.floor(Math.random() * 1e9), maxTracks: 9000, photons: 5000, spread: 3, groundY: (x, z) => groundY(x, -z) });
    eventCount++;
    view.load(sh); pool.load({ I, s, d0: sh.d0, E });
    const Rv = pool.U.R.value, start = Math.min(sh.d0 - NEAR, Math.max(0, sh.d0 - 24000)), end = Math.max(...tels.map((x) => x.at = arrivalAt(x.t.root.position, I, s, sh.d0))) + 60;
    const speed = (end - sh.d0 + NEAR) / 3.6; // m per second of display, near the ground
    shower = { start: now, d0: sh.d0, from: start, near: sh.d0 - NEAR, speed, told: false, low: now + DESCENT + (Math.min(...tels.map((x) => x.at)) - sh.d0 + NEAR) / speed };
    for (const x of tels) {
      x.t.lastSize = x.triggered ? x.size : 0;
      // pixel brightness on a log scale: ~5 p.e. faint blue, ~300 p.e. saturated yellow
      x.t.hits = x.triggered ? { start: now + DESCENT + (x.at - sh.d0 + NEAR) / speed, list: x.hits.map(([i, pe, tns]) => [i, Math.log10(1 + pe) / 2.5, Math.min(1.0, (tns - x.tmin) * INTRA)]) } : null;
      x.t.label.classList.remove('hit');
      x.t.dirty = true;
    }
    const bright = Math.min(1, 0.45 + 0.14 * Math.log10(E / 0.01));        // brighter showers, brighter light
    pool.U.gain.value = bright; pool.F.gain.value = 0.55 * bright; view.U.blue.value = 1.1 * bright;
    const best = trig.reduce((a, b) => (b.size > (a ? a.size : 0) ? b : a), null);
    const byKind = ['LST', 'MST', 'SST'].map(k => [k, trig.filter(x => x.t.kind === k).length, array.filter(t => t.kind === k).length]).filter(([, , n]) => n);
    shower.caption = `<b>${fmtE(E)}</b> gamma ray, seen by <b>${trig.length} of ${array.length}</b> telescopes (` + byKind.map(([k, c, n]) => `${c}/${n} ${k}`).join(', ') + ')<br>' +
      `Cascade brightest ${(hMax / 1000).toFixed(1)} km above the sea, light ${Math.round(2 * Rv / 50) * 50} m across` + (best ? `, best image ${Math.round(best.size).toLocaleString('en')} photoelectrons in ${best.t.name}` : '') + '.';
  }
  const badge = $('badge'), round2 = (x) => { x = +x.toPrecision(2); return x >= 1e6 ? `${x / 1e6} million` : x.toLocaleString('en'); };
  function updateShowerVisuals(now) {
    const age = shower ? now - shower.start : 99;
    if (age > DESCENT + 4.6) { if (view.lines.visible) { view.show(false); pool.show(false); badge.textContent = ''; } return; }
    // the front speeds along at first, then slows down for the last kilometre
    const u = Math.min(1, age / DESCENT), run = shower.near - shower.from, h = u * u * (3 - 2 * u);
    const F = age < DESCENT ? shower.from + run * h + DESCENT * (u * (1 - u) ** 2 * 1.8 * run / DESCENT - u * u * (1 - u) * shower.speed) : shower.near + (age - DESCENT) * shower.speed;
    view.show(true); pool.show(true, F < shower.d0 + 400); pool.move(F);
    view.U.front.value = F; view.U.tail.value = 1200; view.U.trace.value = 0.22 * (1 - smoothstep(DESCENT, DESCENT + 1.2, age)); view.U.gain.value = 0.85 * (1 - smoothstep(DESCENT + 0.8, DESCENT + 2.6, age));
    if (!shower.told && now > shower.low) { shower.told = true; $('evcap').innerHTML = shower.caption; }
    const phase = age < DESCENT ? 1 : 2; // the light covers 300 000 km in a real second
    if (phase !== shower.phase) { shower.phase = phase; badge.textContent = `Slowed down ${round2(2.998e8 / (phase === 1 ? run / DESCENT : shower.speed))} times`; }
  }
  const tmp = new THREE.Color(), pixCol = (L) => { const [r, g, b] = imageColour(L); return tmp.setRGB(r / 255, g / 255, b / 255).convertSRGBToLinear(); };
  for (const t of array) t.pixels.material.toneMapped = false;
  function paintCameras(now) {
    for (const t of array) {
      if (!t.hits && !t.dirty) continue;
      t.level.fill(0);
      let active = false;
      if (t.hits) {
        for (const [i, val, dt] of t.hits.list) {
          const tau = now - t.hits.start - dt;
          if (tau >= 0 && !t.hits.seen) { t.hits.seen = true; t.label.classList.add('hit'); }
          if (tau < 0) { active = true; continue; }
          const p = tau < 0.04 ? tau / 0.04 : Math.exp(-Math.max(0, tau - 2.2) / 0.4);
          if (p > 0.01) active = true;
          t.level[i] = val * p;
        }
        if (!active) { t.hits = null; }
        if (!t.hits) t.label.classList.remove('hit');
      }
      for (let i = 0; i < t.level.length; i++) t.pixels.setColorAt(i, pixCol(t.level[i] + 0.16 * Math.random()));
      t.pixels.instanceColor.needsUpdate = true;
      t.dirty = !!t.hits;
    }
  }

  // ---- Event display: every array camera, grouped by type ----
  const evc = $('evcanvas'), ev = evc.getContext('2d'), W = evc.width;
  const CELLS = [];
  {
    let y = 8;
    for (const kind of ['LST', 'MST', 'SST']) {
      const list = array.filter(t => t.kind === kind);
      if (!list.length) continue;
      const size = kind === 'LST' ? 170 : kind === 'MST' ? (list.length > 10 ? 97 : 132) : 75;
      const perRow = Math.floor(W / size);
      list.forEach((t, i) => {
        const row = Math.floor(i / perRow), col = i % perRow, n = Math.min(perRow, list.length - row * perRow);
        CELLS.push({ t, cx: W / 2 + (col - (n - 1) / 2) * size, cy: y + row * (size + 4) + size * 0.45, r: size * 0.4, size });
      });
      y += Math.ceil(list.length / perRow) * (size + 4) + 6;
    }
    evc.height = Math.ceil(y);
    evc.style.height = (evc.height / 2) + 'px';
  }
  const evBg = document.createElement('canvas'); evBg.width = evc.width; evBg.height = evc.height;
  {
    const g = evBg.getContext('2d');
    g.fillStyle = '#0a1122'; g.fillRect(0, 0, evBg.width, evBg.height);
    g.textAlign = 'center';
    for (const c of CELLS) {
      const k = c.r / c.t.camR, px = Math.max(1.2, c.t.pixPitch * k * 0.95);
      g.fillStyle = `rgb(${imageColour(0)})`;
      for (const [x, y] of c.t.pixPts) g.fillRect(c.cx + x * k - px / 2, c.cy - y * k - px / 2, px, px);
      g.font = `600 ${c.size > 100 ? 18 : 13}px system-ui, sans-serif`;
      g.fillStyle = { LST: '#ffd27a', MST: '#8fd3ff', SST: '#b8f0a0' }[c.t.kind];
      g.fillText(c.t.name, c.cx, c.cy + c.r + (c.size > 100 ? 18 : 13));
    }
  }
  function drawEventDisplay() {
    ev.drawImage(evBg, 0, 0);
    for (const c of CELLS) {
      if (!c.t.hits) continue;
      const k = c.r / c.t.camR, L = c.t.level, px = Math.max(1.6, c.t.pixPitch * k * 1.05);
      for (let i = 0; i < L.length; i++) {
        if (L[i] < 0.05) continue;
        const [x, y] = c.t.pixPts[i];
        ev.fillStyle = `rgb(${imageColour(L[i])})`;
        ev.fillRect(c.cx + x * k - px / 2, c.cy - y * k - px / 2, px, px);
      }
    }
  }

  // ---- Fly-to, picking ----
  const flyto = $('flyto');
  for (const t of telescopes) { const o = document.createElement('option'); o.value = t.name; o.textContent = t.name + (t.context ? ` (${t.contextNote || 'not in the array'})` : ''); flyto.appendChild(o); }
  controls.maxPolarAngle = Math.PI * 0.62; cam.fov = 52; cam.updateProjectionMatrix();
  function overview() { flyTo(viewTowards(tgtAz), 1.5); }
  choose(SITE.targets[0], true);
  flyto.onchange = () => {
    const t = telescopes.find(x => x.name === flyto.value);
    if (!t) return overview();
    const p = t.root.position, out = v(p.x - cE, 0, p.z + cN).normalize();
    if (out.lengthSq() < 0.1) out.set(1, 0, 1).normalize();
    const dist = { LST: 75, MST: 45, SST: 18, MAGIC: 60 }[t.kind];
    flyTo({ p: v(p.x + out.x * dist, p.y + dist * 0.45, p.z + out.z * dist), look: v(p.x, p.y + t.pivotH, p.z) }, 1.8);
  };
  const ray = new THREE.Raycaster(), mouse = new THREE.Vector2();
  let downAt = null;
  renderer.domElement.addEventListener('pointerdown', e => downAt = [e.clientX, e.clientY]);
  renderer.domElement.addEventListener('pointerup', e => {
    if (!downAt || Math.hypot(e.clientX - downAt[0], e.clientY - downAt[1]) > 5) return;
    mouse.set(e.clientX / innerWidth * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
    ray.setFromCamera(mouse, cam);
    const targets = telescopes.filter(t => t.root.visible).map(t => t.root).concat([inner]);
    const hit = ray.intersectObjects(targets, true)[0];
    if (!hit) return;
    $('info').classList.remove('idle');
    let o = hit.object, part = null, tel = null;
    for (; o; o = o.parent) { if (!part && o.userData.info) part = o.userData.info; if (o.userData.tel) { tel = o.userData.tel; break; } }
    if (tel) {
      const [pt, pd] = (part && tel.info[part]) || [tel.kind, ''];
      $('infoTitle').textContent = `${tel.name} · ${pt}`;
      $('infoMeta').textContent = `E ${tel.E.toFixed(1)} m, N ${tel.N.toFixed(1)} m · ground ≈ ${(SITE.refAlt + tel.ground).toFixed(0)} m a.s.l.` +
        (tel.context ? ` · ${tel.contextNote || 'not in the array'}` : '') + (tel.lastSize ? ` · last image ${Math.round(tel.lastSize).toLocaleString('en')} p.e.` : '');
      $('infoText').textContent = pd;
    } else {
      $('infoTitle').textContent = 'Terrain';
      $('infoMeta').textContent = `E ${hit.point.x.toFixed(0)} m, N ${(-hit.point.z).toFixed(0)} m · ≈ ${(SITE.refAlt + hit.point.y).toFixed(0)} m a.s.l.`;
      $('infoText').textContent = SITE.terrainText;
    }
  });

  // ---- Loop ----
  const status = $('status'), projV = new THREE.Vector3();
  let evFrame = 0, forcedE = null;
  if ($('fireLow')) $('fireLow').onclick = () => { forcedE = 0.05; nextShower = 0; foldPanel(); };
  if ($('fireHigh')) $('fireHigh').onclick = () => { forcedE = 30; nextShower = 0; foldPanel(); };
  const kinds = ['LST', 'MST', 'SST'].filter(k => array.some(t => t.kind === k));
  function tick() {
    const dt = Math.min(clock.getDelta(), 0.1), now = clock.elapsedTime;
    const onTarget = stepPointing(dt);
    const tracking = !parked && (onTarget === array.length || !!(burst && burst.done));
    stepBurst(now);
    if (skyMove) { skyMove.t = Math.min(1, skyMove.t + dt / 2.5); sky.setTime(skyMove.from + skyMove.d * smoothstep(0, 1, skyMove.t)); if (skyMove.t === 1) skyMove = null; }
    if (camMove) stepCamera(dt); else controls.update();
    status.innerHTML = parked ? (onTarget === array.length ? '<b>Parked</b>' : `<b>Parking</b> · ${onTarget}/${array.length} in position`)
      : onTarget === array.length ? `<b>Tracking</b>${target ? ' ' + target.name : ''} · azimuth ${tgtAz.toFixed(0)}°, elevation ${tgtEl.toFixed(0)}°`
      : '<b>Slewing</b> · ' + kinds.map(k => {
        const l = array.filter(t => t.kind === k);
        return `${k}s ${l.filter(t => azErr(t) < 0.3 && Math.abs(tgtEl - t.curEl) < 0.3).length}/${l.length}`;
      }).join(', ') + ' on target';
    if ($('tShowers').checked && tracking && now > nextShower) {
      showShower(now, forcedE);
      forcedE = null;
      nextShower = now + DESCENT + 5.2 + Math.random() * 1.2;
    }
    updateShowerVisuals(now);
    paintCameras(now);
    if (evFrame++ % 2 === 0) drawEventDisplay();

    const lv = $('tLabels').checked;
    for (const t of [...telescopes, ...landmarks]) {
      if (!lv || !t.root.visible) { t.label.style.display = 'none'; continue; }
      projV.copy(t.root.position); projV.y += t.labelHeight;
      projV.project(cam);
      const vis = projV.z < 1 && Math.abs(projV.x) < 1.1 && Math.abs(projV.y) < 1.1;
      t.label.style.display = vis ? 'block' : 'none';
      if (vis) { t.label.style.left = ((projV.x + 1) / 2 * innerWidth) + 'px'; t.label.style.top = ((1 - projV.y) / 2 * innerHeight) + 'px'; }
    }
    const floor = groundY(cam.position.x, -cam.position.z) + 2; if (cam.position.y < floor) cam.position.y = floor;
    sky.update(cam, now);
    if (!skyMark.hidden) {
      projV.copy(target && skyMove ? sky.direction(target.ra, target.dec) : markDir).multiplyScalar(4e4).add(cam.position).project(cam);
      const vis = projV.z < 1 && Math.abs(projV.x) < 1.05 && Math.abs(projV.y) < 1.05; skyMark.style.visibility = vis ? 'visible' : 'hidden';
      if (vis) skyMark.style.transform = `translate(${(projV.x + 1) / 2 * innerWidth}px, ${(1 - projV.y) / 2 * innerHeight}px)`;
    }
    renderer.render(scene, cam);
    requestAnimationFrame(tick);
  }
  tick();

  return { renderer, scene, cam, controls, telescopes, array, vegetation, terrainH, M, flyto };
}
