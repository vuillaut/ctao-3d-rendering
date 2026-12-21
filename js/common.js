// Shared helpers for the CTAO telescope models (classic script, defines globals).
// Needs three.js r128 loaded first.

const UP = new THREE.Vector3(0, 1, 0);
const unitCyl = new THREE.CylinderGeometry(1, 1, 1, 8);
const unitBox = new THREE.BoxGeometry(1, 1, 1);
const v = (x, y, z) => new THREE.Vector3(x, y, z);
const tagged = (obj, key) => { obj.userData.info = key; return obj; };

// ---- Smooth noise, used for terrain and skies ----
const smoothstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const hash = (i, j) => { const h = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return h - Math.floor(h); };
function vnoise(x, y) {
  const i = Math.floor(x), j = Math.floor(y), fx = x - i, fy = y - j;
  const u = fx * fx * (3 - 2 * fx), w = fy * fy * (3 - 2 * fy);
  const a = hash(i, j), b = hash(i + 1, j), c = hash(i, j + 1), d = hash(i + 1, j + 1);
  return (a + (b - a) * u + (c - a) * w + (a - b - c + d) * u * w) * 2 - 1;
}
const fbm = (x, y, oct = 4) => { let s = 0, a = 0.5, f = 1; for (let o = 0; o < oct; o++) { s += a * vnoise(x * f, y * f); a *= 0.5; f *= 2.03; } return s; };

// hex colours are sRGB; r128 materials expect linear values
const srgb = (hex) => new THREE.Color(hex).convertSRGBToLinear();

// Tileable greyscale noise, used to break up flat paint and metal
function noiseCanvas(size, lo, hi, cells = [8, 24, 64]) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  const g = c.getContext('2d'), img = g.createImageData(size, size), acc = new Float32Array(size * size);
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  cells.forEach((n, o) => {
    const grid = Array.from({ length: n * n }, rnd), amp = 1 / (o + 1.5);
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const u = x / size * n, w = y / size * n, i = u | 0, j = w | 0, fx = u - i, fy = w - j;
      const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy), G = (a, b) => grid[(b % n) * n + (a % n)];
      acc[y * size + x] += amp * ((G(i, j) * (1 - sx) + G(i + 1, j) * sx) * (1 - sy) + (G(i, j + 1) * (1 - sx) + G(i + 1, j + 1) * sx) * sy);
    }
  });
  let mn = Infinity, mx = -Infinity;
  for (const a of acc) { mn = Math.min(mn, a); mx = Math.max(mx, a); }
  for (let i = 0; i < acc.length; i++) { const k = lo + (hi - lo) * (acc[i] - mn) / (mx - mn); img.data.set([k, k, k, 255], i * 4); }
  g.putImageData(img, 0, 0);
  return c;
}
function canvasTexture(c, repeat = 1, colour = true) {
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat, repeat);
  t.anisotropy = 8;
  if (colour) t.encoding = THREE.sRGBEncoding;
  return t;
}
// Alpha cut-outs: bar grating (platform floors) and round holes (perforated sheet)
function cutoutTexture(kind) {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d');
  if (kind === 'grating') {
    g.fillStyle = '#fff';
    for (let i = 0; i < 128; i += 16) g.fillRect(i, 0, 5, 128);
    g.fillRect(0, 0, 128, 8); g.fillRect(0, 64, 128, 8);
  } else {
    g.fillStyle = '#fff'; g.fillRect(0, 0, 128, 128);
    g.globalCompositeOperation = 'destination-out';
    for (let y = 0; y < 2; y++) for (let x = 0; x < 2; x++) { g.beginPath(); g.arc(32 + 64 * x, 32 + 64 * y, 19, 0, 7); g.fill(); }
  }
  return canvasTexture(c);
}

// hi: full detail for the single-telescope pages. The array pages use lighter geometry.
function makeMaterials({ hi = false } = {}) {
  const std = (hex, metalness, roughness, extra) => new THREE.MeshStandardMaterial(Object.assign({ color: srgb(hex), metalness, roughness }, extra));
  const worn = canvasTexture(noiseCanvas(256, 234, 255)), spangle = canvasTexture(noiseCanvas(256, 200, 255, [20, 46, 90]));
  const rough = canvasTexture(noiseCanvas(256, 150, 255), 1, false);
  const grating = cutoutTexture('grating'), holes = cutoutTexture('holes');
  return {
    hi,
    white: std(0xeceeee, 0.0, 0.42, { map: worn }),                              // painted CFRP tubes
    grey: std(0xc3c8cc, 0.3, 0.5, { map: spangle }),
    galv: std(0xc6cbcf, 0.35, 0.52, { map: spangle, roughnessMap: rough }),      // hot-dip galvanised steel
    steelDark: std(0x949ba1, 0.35, 0.5, { map: spangle }),
    alu: std(0xdde0e3, 0.5, 0.38),
    lstRed: std(0xac2820, 0.05, 0.42, { map: worn }),
    mstRed: std(0xab241f, 0.05, 0.4, { map: worn }),
    sstRed: std(0xab241e, 0.05, 0.42, { map: worn }),
    cfrp: std(0x5b6067, 0.3, 0.55),
    mirror: std(0xf6f9fc, 1.0, 0.045),
    mirrorBack: std(0xd8d3c8, 0.2, 0.5),                                        // back sheet of the sandwich panels
    camera: std(0xf1f3f2, 0.0, 0.35),
    concrete: std(0xb3b0a9, 0.0, 0.95, { map: worn }),
    dark: std(0x1b1e22, 0.3, 0.45),
    black: std(0x3a3e43, 0.1, 0.6),
    glass: new THREE.MeshStandardMaterial({ color: 0xdfe9f5, metalness: 0.6, roughness: 0.05, transparent: true, opacity: 0.14, depthWrite: false }),
    grating: std(0xc6cbcf, 0.35, 0.5, { map: grating, alphaTest: 0.5, side: THREE.DoubleSide }),
    perfRed: std(0xb02a22, 0.05, 0.45, { map: holes, alphaTest: 0.5, side: THREE.DoubleSide }),
    ropeDark: std(0x3c4045, 0.1, 0.6),
    rope: new THREE.LineBasicMaterial({ color: 0x5d6670, transparent: true, opacity: 0.8 }),
    rail: new THREE.LineBasicMaterial({ color: 0x8d949b }),
    cable: new THREE.LineBasicMaterial({ color: 0x4a4f57 }),
  };
}

// Reflections for the telescopes in the night scenes. Brighter than the real night sky, so that
// mirrors and steel stay readable; the terrain keeps the dark sky.
function telescopeEnvironment(renderer, M) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 256;
  const ctx = c.getContext('2d'), grad = ctx.createLinearGradient(0, 0, 0, 256);
  [[0, '#5b7fc0'], [0.3, '#7f9fd6'], [0.49, '#c3d2ea'], [0.52, '#6b6a63'], [1, '#4a4843']].forEach(([t, col]) => grad.addColorStop(t, col));
  ctx.fillStyle = grad; ctx.fillRect(0, 0, 512, 256);
  const tex = canvasTexture(c); tex.mapping = THREE.EquirectangularReflectionMapping;
  const env = new THREE.PMREMGenerator(renderer).fromEquirectangular(tex).texture;
  for (const m of Object.values(M)) if (m && m.isMeshStandardMaterial) m.envMap = env;
}

// One InstancedMesh for many members: segs = [[a, b], ...]. square = box section (girders).
function tubes(segs, radius, mat, square = false) {
  const geo = square ? unitBox : unitCyl, k = square ? 2 : 1;
  const mesh = new THREE.InstancedMesh(geo, mat, segs.length);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), mid = new THREE.Vector3(), dir = new THREE.Vector3();
  segs.forEach(([a, b], i) => {
    dir.subVectors(b, a);
    const len = dir.length();
    q.setFromUnitVectors(UP, dir.normalize());
    mid.addVectors(a, b).multiplyScalar(0.5);
    m.compose(mid, q, s.set(radius * k, len, radius * k));
    mesh.setMatrixAt(i, m);
  });
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}
const lines = (pts, mat) => new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(pts), mat);
function box(w, h, d, mat, x, y, z) {
  const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  b.position.set(x, y, z);
  b.castShadow = b.receiveShadow = true;
  return b;
}
// Rectangular railing around [x0,x1]×[z0,z1] at height y
function railing(x0, x1, z0, z1, y, mat, h = 1.1) {
  const pts = [], c = [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];
  for (let i = 0; i < 4; i++) {
    const [ax, az] = c[i], [bx, bz] = c[(i + 1) % 4];
    for (const t of [h, h / 2]) pts.push(v(ax, y + t, az), v(bx, y + t, bz));
    const n = Math.max(1, Math.round(Math.hypot(bx - ax, bz - az) / 1.5));
    for (let k = 0; k < n; k++) {
      const x = ax + (bx - ax) * k / n, z = az + (bz - az) * k / n;
      pts.push(v(x, y, z), v(x, y + h, z));
    }
  }
  return lines(pts, mat);
}
// Lattice box with X-bracing. Corners interpolate from a base to a top footprint.
function lattice(xa, xb, zBase, zTop, y0, y1, levels) {
  const segs = [];
  const ring = (i) => {
    const t = i / levels, y = y0 + (y1 - y0) * t, z = zBase + (zTop - zBase) * t;
    return [v(xa, y, -z), v(xb, y, -z), v(xb, y, z), v(xa, y, z)];
  };
  for (let i = 0; i <= levels; i++) {
    const r = ring(i);
    for (let k = 0; k < 4; k++) segs.push([r[k], r[(k + 1) % 4]]);
    if (i === 0) continue;
    const p = ring(i - 1);
    for (let k = 0; k < 4; k++) {
      const k2 = (k + 1) % 4;
      segs.push([p[k], r[k]], [p[k], r[k2]], [p[k2], r[k]]);
    }
  }
  return segs;
}
// Hex grid with neighbours along ±x, trimmed to the n cells nearest the centre
function hexGrid(pitch, n, skipCentre = false) {
  const R = Math.ceil(Math.sqrt(n)) + 2, pts = [];
  for (let j = -R; j <= R; j++)
    for (let i = -R; i <= R; i++) {
      if (skipCentre && i === 0 && j === 0) continue;
      const x = pitch * (i + j / 2), y = pitch * j * Math.sqrt(3) / 2;
      pts.push([x, y, Math.hypot(x, y) + 1e-6 * Math.atan2(y, x)]);
    }
  return pts.sort((a, b) => a[2] - b[2]).slice(0, n);
}

// Camera face at z = camZ, facing +Z (toward the dish): 1855 light-guide pixels (positions from js/lstcam.js) behind a round window.
const CAM_PIX_PITCH = 0.05;
const cameraFace = (() => {
  const pts = lstcamPoints(), rot = LSTCAM_ROT;
  const r = CAM_PIX_PITCH / Math.sqrt(3) * 0.94;
  const geo = new THREE.CylinderGeometry(r, r * 0.6, 0.04, 6); // tapered like a light guide
  geo.rotateX(Math.PI / 2);
  return { pts, rot, geo };
})();
function addCameraFace(group, camZ, M) {
  const pixels = new THREE.InstancedMesh(cameraFace.geo, new THREE.MeshBasicMaterial(), cameraFace.pts.length);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion().setFromAxisAngle(v(0, 0, 1), cameraFace.rot);
  cameraFace.pts.forEach(([x, y], i) => { m.compose(v(x, y, camZ + 0.03), q, v(1, 1, 1)); pixels.setMatrixAt(i, m); });
  group.add(pixels);
  const glass = new THREE.Mesh(new THREE.CircleGeometry(1.3, 72), M.glass);
  glass.position.set(0, 0, camZ + 0.09);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(1.32, 0.05, 8, 72), M.dark);
  rim.position.copy(glass.position);
  group.add(glass, rim);
  return pixels;
}

// Twilight sky: gradient dome, stars, environment map, lights. Returns the key light.
function addTwilightSky(scene, renderer, { domeRadius = 900, shadowExtent = 60, night = false } = {}) {
  const SKY = night ? { top: 0x02040c, mid: 0x060c1e, horizon: 0x101a30, hemi: 0.13, key: 0.26 } : { top: 0x0f2a6b, mid: 0x4a74c4, horizon: 0xb9c9e6, hemi: 0.55, key: 1.3 };
  const dome = new THREE.Mesh(new THREE.SphereGeometry(domeRadius, 48, 24), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { top: { value: new THREE.Color(SKY.top) }, mid: { value: new THREE.Color(SKY.mid) }, horizon: { value: new THREE.Color(SKY.horizon) } },
    vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: 'uniform vec3 top, mid, horizon; varying vec3 vP; void main(){ float h = max(vP.y, 0.0); vec3 c = mix(horizon, mid, smoothstep(0.0, 0.25, h)); c = mix(c, top, smoothstep(0.25, 1.0, h)); if (vP.y < 0.0) c = mix(horizon, vec3(0.32,0.38,0.5) * ' + (night ? '0.12' : '1.0') + ', smoothstep(0.0,-0.2,vP.y)); gl_FragColor = vec4(c, 1.0); }',
  }));
  dome.frustumCulled = false;
  scene.add(dome);
  const n = 3000, pos = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const u = Math.random() * Math.PI * 2, y = 0.08 + Math.random() * 0.92, r = Math.sqrt(1 - y * y);
    pos.set([0.94 * domeRadius * r * Math.cos(u), 0.94 * domeRadius * y, 0.94 * domeRadius * r * Math.sin(u)], i * 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const stars = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xffffff, size: 1.6, sizeAttenuation: false, fog: false, transparent: true, opacity: 0.85 }));
  stars.frustumCulled = false;
  scene.add(stars);

  // equirectangular gradient matching the dome, so mirrors reflect a blue twilight sky
  const c = document.createElement('canvas'); c.width = 512; c.height = 256;
  const ctx = c.getContext('2d'), grad = ctx.createLinearGradient(0, 0, 0, 256);
  if (night) {
    grad.addColorStop(0, '#02040c'); grad.addColorStop(0.3, '#050a1a'); grad.addColorStop(0.49, '#101a30');
    grad.addColorStop(0.52, '#0a0d0a'); grad.addColorStop(1, '#050605');
  } else {
    grad.addColorStop(0, '#0f2a6b'); grad.addColorStop(0.3, '#3d66b8'); grad.addColorStop(0.49, '#b9c9e6');
    grad.addColorStop(0.52, '#55604a'); grad.addColorStop(1, '#2c3324');
  }
  ctx.fillStyle = grad; ctx.fillRect(0, 0, 512, 256);
  const tex = new THREE.CanvasTexture(c);
  tex.mapping = THREE.EquirectangularReflectionMapping;
  tex.encoding = THREE.sRGBEncoding;
  scene.environment = new THREE.PMREMGenerator(renderer).fromEquirectangular(tex).texture;

  scene.add(new THREE.HemisphereLight(0xb8cdf5, 0x3c4630, SKY.hemi));
  const key = new THREE.DirectionalLight(0xdfe8ff, SKY.key);
  key.position.set(-0.6, 0.8, -0.4).multiplyScalar(shadowExtent * 1.6);
  key.castShadow = true;
  key.shadow.mapSize.set(4096, 4096);
  key.shadow.bias = -0.0005;
  Object.assign(key.shadow.camera, { left: -shadowExtent, right: shadowExtent, top: shadowExtent, bottom: -shadowExtent, far: shadowExtent * 5 });
  scene.add(key, key.target);
  return key;
}

// Pixel colours: idle light guides, then blue → yellow with signal
// hex values are sRGB; convert so they render as written with sRGB output
const PIX_IDLE = new THREE.Color(0x3c4a5c).convertSRGBToLinear(), PIX_MID = new THREE.Color(0x3fa9ff).convertSRGBToLinear(), PIX_HOT = new THREE.Color(0xffe066).convertSRGBToLinear();
function pixelColor(s, out) {
  return out.copy(PIX_IDLE).lerp(s < 0.5 ? PIX_MID : PIX_HOT, Math.min(1, s * 1.6));
}
// CSS colour for 2D canvases, which expect sRGB
const _pixCss = new THREE.Color();
const pixelStyle = (s) => pixelColor(s, _pixCss).convertLinearToSRGB().getStyle();
