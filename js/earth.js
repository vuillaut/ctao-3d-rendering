// The Earth from high up, for the descent in the tour: sea, clouds, islands and city lights from data/earth.js, seen through
// a curved atmosphere. Needs three.js, common.js and data/earth.js. Axes as in the array scenes; y = 0 lies refAlt m above the sea.
// The air is computed: molecules that thin out with a scale height of 8 km scatter blue light most, so the ground turns
// blue with distance and the horizon carries a bright rim. The light is that of a bright Moon.
function makeEarth(scene, refAlt) {
  const R = 6371, AIR = `
    const float R = ${R.toFixed(1)}; const vec3 BETA = vec3(0.0058, 0.0135, 0.0331);          // Rayleigh scattering per km at sea level
    const vec3 MOONLIGHT = vec3(0.020, 0.042, 0.090);
    // Amount of air along a ray, in km of sea-level air. h: height of the start (km); up: vertical part of the direction
    float column(float h, float up, float len){
      float s = 0.0, d = len / 22.0;
      for (int i = 0; i < 22; i++) { float t = (float(i) + 0.5) * d; s += exp(-(h + t * up + t * t * (1.0 - up * up) / (2.0 * R)) / 8.0); }
      return s * d;
    }
    vec3 through(vec3 col, float air){ vec3 T = exp(-BETA * air); return col * T + MOONLIGHT * (1.0 - T); }`;
  let loading = 2 + 2 * EARTH.islands.length; // pictures still to decode
  const done = () => { loading--; };
  const tex = (uri) => { const t = new THREE.TextureLoader().load(uri, done); t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.anisotropy = 8; return t; };
  const group = new THREE.Group(), moon = new THREE.Vector3(Math.sin(150 * Math.PI / 180) * 0.82, 0.57, -Math.cos(150 * Math.PI / 180) * 0.82).normalize();
  const U = { farMap: { value: tex(EARTH.far.map) }, nearMap: { value: tex(EARTH.near.map) }, eye: { value: new THREE.Vector3() }, moon: { value: moon } };

  // ---- Sea, clouds, and the air above the horizon ----
  const ball = new THREE.Mesh(new THREE.SphereGeometry(50000, 48, 32), new THREE.ShaderMaterial({
    uniforms: U, side: THREE.BackSide, depthWrite: false, depthTest: false, transparent: true, fog: false,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `
      uniform sampler2D farMap, nearMap; uniform vec3 eye, moon; varying vec3 vP; ${AIR}
      float h2(vec2 p){ p = fract(p * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
      float n2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y); }
      float bright(vec2 p){
        float a = texture2D(farMap, p / ${(2 * EARTH.far.half).toFixed(1)} + 0.5).r, b = texture2D(nearMap, p / ${(2 * EARTH.near.half).toFixed(1)} + 0.5).r;
        return mix(b, a, smoothstep(0.86, 0.99, max(abs(p.x), abs(p.y)) / ${EARTH.near.half.toFixed(1)}));
      }
      void main(){
        vec3 d = normalize(vP); float h = eye.y, b = (R + h) * d.y, q = b * b - h * (2.0 * R + h), t = -b - sqrt(max(q, 0.0));
        if (q < 0.0 || d.y > 0.0) {                                                            // sky
          float up = d.y, air = column(h, up, up > 0.0 ? min(400.0, 60.0 / max(up, 0.02)) : 2.0 * -b + 500.0);
          vec3 T = exp(-BETA * air);
          float glow = 1.0 / sqrt(max(0.02, 1.0 - pow((R + h) / (R + 95.0), 2.0) * (1.0 - up * up)));  // airglow, a thin layer 95 km up
          vec3 col = MOONLIGHT * (1.0 - T) + vec3(0.0006, 0.0017, 0.0009) * (glow - 1.0) * T;
          gl_FragColor = vec4(col, clamp(1.0 - T.g, 0.0, 1.0));
        } else {
          vec2 p = eye.xz * vec2(1.0, -1.0) + d.xz * vec2(1.0, -1.0) * t;                      // km east and north
          float edge = smoothstep(${(0.8 * EARTH.far.half).toFixed(1)}, ${(0.98 * EARTH.far.half).toFixed(1)}, max(abs(p.x), abs(p.y)));
          float near = 1.0 - smoothstep(30.0, 140.0, t), c = bright(p), relief = c - bright(p + normalize(moon.xz * vec2(1.0, -1.0)) * 1.1);
          float fine = n2(p * 2.3) * 0.5 + n2(p * 5.1 + 7.0) * 0.3 + n2(p * 11.7 + 3.0) * 0.2 - 0.5;
          c += near * fine * 0.5 * smoothstep(0.20, 0.34, c) * (1.0 - smoothstep(0.7, 0.95, c));
          float cloud = smoothstep(0.24, 0.72, c) * (1.0 - edge);
          vec3 n = normalize(vec3((n2(p * 1.7) - 0.5) * 0.05, 1.0, (n2(p * 1.7 + 9.0) - 0.5) * 0.05));
          float glint = pow(max(0.0, dot(reflect(d, n), moon)), 26.0);
          vec3 sea = vec3(0.0012, 0.0036, 0.0095) + vec3(0.050, 0.070, 0.100) * glint;
          vec3 col = mix(sea, vec3(0.095, 0.140, 0.230) * (0.55 + 0.45 * c + 1.5 * clamp(relief, -0.25, 0.3)), cloud);
          gl_FragColor = vec4(through(col, column(h, d.y, t)), 1.0);
        }
        #include <tonemapping_fragment>
        #include <encodings_fragment>
      }`,
  }));
  ball.frustumCulled = false; ball.renderOrder = -2.5; group.add(ball);

  // ---- Islands, with their relief ----
  // The far islands lie beyond the reach of the depth buffer, so depth is clamped there and they are drawn from the back.
  const vertex = (body) => `uniform vec3 eye; varying float vAir; ${AIR}
    void main(){ ${body}
      vec3 e = p / 1000.0 - vec3(eye.x, eye.y - ${(refAlt / 1000).toFixed(4)}, eye.z); float len = length(e); vAir = column(eye.y, e.y / len, len);
      gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); gl_Position.z = min(gl_Position.z, 0.99999 * gl_Position.w); }`;
  const drop = (x, z) => (x * x + z * z) / (2000 * R); // m that the ground falls below the horizontal
  EARTH.islands.forEach((I, k) => {
    const im = new Image(), far = k > 0;
    im.onload = () => {
      const c = document.createElement('canvas'), [w, h] = I.n; c.width = w; c.height = h; const g = c.getContext('2d'); g.drawImage(im, 0, 0);
      const px = g.getImageData(0, 0, w, h).data, pos = new Float32Array(3 * w * h), uv = new Float32Array(2 * w * h), idx = [], H = new Float32Array(w * h), [x0, x1, y0, y1] = I.box;
      for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
        const n = j * w + i, x = 1000 * (x0 + (x1 - x0) * i / (w - 1)), z = -1000 * (y1 + (y0 - y1) * j / (h - 1));
        H[n] = 3 * (256 * px[4 * n] + px[4 * n + 1]); pos.set([x, H[n] - refAlt - drop(x, z), z], 3 * n); uv.set([i / (w - 1), 1 - j / (h - 1)], 2 * n);
      }
      for (let j = 0; j < h - 1; j++) for (let i = 0; i < w - 1; i++) { const n = j * w + i; if (H[n] + H[n + 1] + H[n + w] + H[n + w + 1] > 0) idx.push(n, n + w, n + 1, n + 1, n + w, n + w + 1); }
      const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); geo.setIndex(idx);
      const mesh = new THREE.Mesh(geo, new THREE.ShaderMaterial({
        uniforms: { eye: U.eye, map: { value: tex(I.map) } }, transparent: true, fog: false, depthWrite: true,
        vertexShader: 'varying vec2 vU;' + vertex('vec3 p = position; vU = uv;'),
        fragmentShader: `uniform sampler2D map; varying vec2 vU; varying float vAir; ${AIR}
          void main(){ vec4 t = texture2D(map, vU); if (t.a < 0.02) discard; vec3 c = pow(t.rgb, vec3(2.0)); c = mix(vec3(dot(c, vec3(0.3, 0.5, 0.2))), c, 0.62);
            gl_FragColor = vec4(through(c * vec3(0.19, 0.24, 0.34), vAir), t.a);
            #include <tonemapping_fragment>
            #include <encodings_fragment>
          }`,
      }));
      mesh.frustumCulled = false; mesh.renderOrder = far ? -1.6 : -1.5; group.add(mesh); done();
    };
    im.src = I.heights;
  });

  // ---- City lights ----
  const s = atob(EARTH.lights), u = Uint8Array.from(s, (c) => c.charCodeAt(0)), dv = new DataView(u.buffer), n = u.length / 6, pos = new Float32Array(3 * n), lum = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const x = 20 * dv.getInt16(6 * i, true), z = -20 * dv.getInt16(6 * i + 2, true); pos.set([x, 15 * u[6 * i + 4] + 25 - refAlt - drop(x, z), z], 3 * i); lum[i] = u[6 * i + 5] / 255;
  }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('lum', new THREE.BufferAttribute(lum, 1));
  const lights = new THREE.Points(geo, new THREE.ShaderMaterial({
    uniforms: { eye: U.eye, px: { value: Math.min(devicePixelRatio, 2) } }, transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending,
    vertexShader: 'uniform float px; attribute float lum; varying float vL;' + vertex('vec3 p = position; float r = length(p / 1000.0 - eye); vL = lum * lum * clamp(180.0 / r, 0.9, 5.0); gl_PointSize = px * clamp(110.0 / r, 2.6, 8.0);'),
    fragmentShader: `varying float vL, vAir; ${AIR} void main(){ float r = 2.0 * length(gl_PointCoord - 0.5); if (r > 1.0) discard;
      gl_FragColor = vec4(vec3(1.0, 0.60, 0.27) * vL * (0.9 * smoothstep(0.55, 0.1, r) + 0.25 * pow(1.0 - r, 2.0)) * exp(-BETA * vAir), 1.0); }`,
  }));
  lights.frustumCulled = false; lights.renderOrder = -1.4; group.add(lights);
  group.visible = false; scene.add(group);
  return {
    group, ready: () => !loading,
    update(cam) { U.eye.value.set(cam.position.x / 1000, (cam.position.y + refAlt) / 1000, cam.position.z / 1000); ball.position.copy(cam.position); },
  };
}
