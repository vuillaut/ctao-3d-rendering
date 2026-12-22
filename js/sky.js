// Night sky with the real stars (data/stars.js) and an illustrative Milky Way, for a latitude and a sidereal time.
// Needs three.js and data/stars.js. World axes as in the array scenes: x = east, y = up, z = south.

function decode16(b64, signed = true) {
  const s = atob(b64), u = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i);
  return signed ? new Int16Array(u.buffer) : new Uint16Array(u.buffer);
}
const equatorial = (raDeg, decDeg) => {
  const a = raDeg * Math.PI / 180, d = decDeg * Math.PI / 180;
  return new THREE.Vector3(Math.cos(d) * Math.cos(a), Math.cos(d) * Math.sin(a), Math.sin(d));
};

// Rotation from equatorial (x towards RA 0, z towards the north celestial pole) to world axes
function skyMatrix(latDeg, siderealDeg, out = new THREE.Matrix4()) {
  const p = latDeg * Math.PI / 180, L = siderealDeg * Math.PI / 180, cL = Math.cos(L), sL = Math.sin(L), cp = Math.cos(p), sp = Math.sin(p);
  // columns: images of the three equatorial axes, from meridian (0, cos p, sin p), west (-1, 0, 0) and pole (0, sin p, -cos p)
  return out.set(
    -sL, cL, 0, 0,
    cp * cL, cp * sL, sp, 0,
    sp * cL, sp * sL, -cp, 0,
    0, 0, 0, 1);
}

const DIPPER = [[206.885, 49.313], [200.981, 54.925], [193.507, 55.960], [183.857, 57.033], [178.458, 53.695], [165.460, 56.382], [165.932, 61.751], [183.857, 57.033]];

function makeNightSky(scene, latitude) {
  const R = 58000, toWorld = new THREE.Matrix4(), toEq3 = new THREE.Matrix3();
  // equatorial (J2000) to galactic
  const GAL = new THREE.Matrix3().set(-0.0548756, -0.8734371, -0.4838350, 0.4941094, -0.4448296, 0.7469822, -0.8676661, -0.1980764, 0.4559838);
  const domeU = { toGal: { value: new THREE.Matrix3() }, milky: { value: 1 }, glow: { value: 1 }, high: { value: 0 } };
  const dome = new THREE.Mesh(new THREE.SphereGeometry(60000, 64, 40), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false, uniforms: domeU,
    vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `
      uniform mat3 toGal; uniform float milky, glow, high; varying vec3 vP;
      float h3(vec3 p){ p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
      float n3(vec3 p){ vec3 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
        return mix(mix(mix(h3(i), h3(i+vec3(1,0,0)), f.x), mix(h3(i+vec3(0,1,0)), h3(i+vec3(1,1,0)), f.x), f.y),
                   mix(mix(h3(i+vec3(0,0,1)), h3(i+vec3(1,0,1)), f.x), mix(h3(i+vec3(0,1,1)), h3(i+vec3(1,1,1)), f.x), f.y), f.z); }
      float fb(vec3 p){ float s = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { s += a * n3(p); p = p * 2.07 + 11.0; a *= 0.5; } return s; }
      void main(){
        vec3 d = normalize(vP); float dip = sqrt(high / 3186.0), up = max(d.y + dip, 0.0);   // high: km above the ground, the horizon drops
        vec3 col = mix(vec3(0.0052, 0.0104, 0.0300), vec3(0.0010, 0.0020, 0.0072), pow(smoothstep(0.0, 0.75, up), 0.6)) * glow;
        vec3 g = toGal * d; // x towards the Galactic Centre, z towards the north galactic pole
        float lat = asin(clamp(g.z, -1.0, 1.0)), toCentre = 0.5 + 0.5 * g.x / max(1e-4, length(g.xy)), bulge = exp(-2.2 * (1.0 - g.x)) ;
        float w = mix(0.10, 0.15, toCentre) + 0.12 * bulge, clump = fb(g * 9.0);
        float band = exp(-pow(abs(lat) / w, 1.5)) * (0.25 + 0.75 * toCentre + 1.1 * bulge) * smoothstep(0.18, 0.75, clump + 0.12);
        float rift = smoothstep(0.42, 0.68, fb(g * vec3(6.0, 6.0, 13.0) + 4.0)) * exp(-pow((lat - 0.02) / 0.075, 2.0)) * toCentre;
        band *= 1.0 - 0.85 * rift;
        col += milky * band * mix(vec3(0.046, 0.058, 0.090), vec3(0.086, 0.073, 0.068), bulge) * smoothstep(0.0, 0.25, up);
        float air = smoothstep(4.0, 30.0, high);
        col += air * (vec3(0.010, 0.034, 0.075) * exp(-up * 34.0) + vec3(0.004, 0.016, 0.010) * exp(-pow((up - 0.045) / 0.012, 2.0)));  // the atmosphere from above, with its airglow
        if (d.y + dip < 0.0) col = mix(mix(vec3(0.0052, 0.0104, 0.0300), vec3(0.003, 0.0045, 0.008), smoothstep(0.0, -0.15, d.y + dip)), vec3(0.007, 0.019, 0.042), air) * glow;
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <encodings_fragment>
      }`,
  }));
  dome.frustumCulled = false; dome.renderOrder = -3;
  scene.add(dome);

  // ---- Stars: size and brightness follow the magnitude, colour follows B-V ----
  const raw = decode16(STARS), rau = decode16(STARS, false), n = raw.length / 4;
  const pos = new Float32Array(n * 3), col = new Float32Array(n * 3), mag = new Float32Array(n);
  const tint = (bv) => { const t = Math.min(1, Math.max(0, (bv + 0.3) / 2)); return t < 0.35 ? [0.72 + 0.8 * t, 0.83 + 0.49 * t, 1] : [1, 1 - 0.55 * (t - 0.35), 1 - 1.15 * (t - 0.35)]; };
  for (let i = 0; i < n; i++) {
    const p = equatorial(rau[4 * i] / 65536 * 360, raw[4 * i + 1] / 32767 * 90).multiplyScalar(R);
    pos.set([p.x, p.y, p.z], 3 * i); mag[i] = raw[4 * i + 2] / 1000; col.set(tint(raw[4 * i + 3] / 1000), 3 * i);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.BufferAttribute(col, 3)); geo.setAttribute('mag', new THREE.BufferAttribute(mag, 1));
  const starU = { px: { value: Math.min(devicePixelRatio, 2) }, gain: { value: 1 }, time: { value: 0 } };
  const stars = new THREE.Points(geo, new THREE.ShaderMaterial({
    uniforms: starU, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
    vertexShader: `
      uniform float px, gain, time; attribute float mag; varying vec3 vC; varying float vS;
      void main(){
        vec4 w = modelMatrix * vec4(position, 1.0);
        float alt = normalize(w.xyz - cameraPosition).y, air = smoothstep(-0.01, 0.22, alt);        // stars fade near the horizon
        float flux = pow(10.0, -0.4 * (mag - 2.0)) * gain;
        float tw = 1.0 + 0.22 * (1.0 - 0.7 * alt) * sin(time * (5.0 + fract(position.x) * 6.0) + position.y);
        float s = clamp(1.9 + 2.3 * pow(flux, 0.36), 1.8, 12.0);
        vC = color * min(1.6, 0.30 + 1.1 * pow(flux, 0.45)) * air * tw; vS = s;
        gl_PointSize = s * 1.7 * px; gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: `
      varying vec3 vC; varying float vS;
      void main(){ float r = 2.0 * length(gl_PointCoord - 0.5); if (r > 1.0) discard;
        float core = smoothstep(0.55, 0.12, r), halo = 0.28 * pow(1.0 - r, 2.5) * smoothstep(3.0, 7.0, vS);
        gl_FragColor = vec4(vC * (core + halo), 1.0); }`,
  }));
  stars.frustumCulled = false; stars.renderOrder = -2;
  scene.add(stars);

  // ---- The Big Dipper, drawn on request ----
  const dip = new THREE.BufferGeometry(), dp = [], du = [];
  DIPPER.slice(1).forEach((b, i) => { // leave a gap round each star
    const A = equatorial(...DIPPER[i]), B = equatorial(...b), k = 0.011 / A.distanceTo(B);
    const a1 = A.clone().lerp(B, k), b1 = B.clone().lerp(A, k); dp.push(...a1.multiplyScalar(R).toArray(), ...b1.multiplyScalar(R).toArray()); du.push(i / 7, (i + 1) / 7);
  });
  dip.setAttribute('position', new THREE.Float32BufferAttribute(dp, 3)); dip.setAttribute('u', new THREE.Float32BufferAttribute(du, 1));
  const dipU = { draw: { value: 0 }, fade: { value: 1 } };
  const dipper = new THREE.LineSegments(dip, new THREE.ShaderMaterial({ uniforms: dipU, transparent: true, depthWrite: false, fog: false,
    vertexShader: 'attribute float u; varying float vU; void main(){ vU = u; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'uniform float draw, fade; varying float vU; void main(){ if (vU > draw) discard; gl_FragColor = vec4(0.62, 0.80, 1.0, 0.62 * fade); }' }));
  dipper.frustumCulled = false; dipper.renderOrder = -2; dipper.visible = false;
  scene.add(dipper);

  const api = {
    dome, stars, dipper, domeU, starU, dipU, sidereal: 0,
    setTime(siderealDeg) {
      api.sidereal = ((siderealDeg % 360) + 360) % 360;
      skyMatrix(latitude, siderealDeg, toWorld);
      for (const o of [stars, dipper]) { o.matrixAutoUpdate = false; o.matrix.copy(toWorld); o.matrixWorldNeedsUpdate = true; }
      toEq3.setFromMatrix4(toWorld).transpose();
      domeU.toGal.value.multiplyMatrices(GAL, toEq3);
    },
    // Keep the sky centred on the camera; call it every frame
    update(cam, time) {
      dome.position.copy(cam.position);
      for (const o of [stars, dipper]) { o.matrix.setPosition(cam.position); o.matrixWorldNeedsUpdate = true; }
      domeU.high.value = Math.max(0, cam.position.y) / 1000; starU.time.value = time;
    },
    // Unit vector and (azimuth, altitude) in degrees of a J2000 position
    direction: (ra, dec) => equatorial(ra, dec).applyMatrix4(toWorld),
    azAlt(ra, dec) { const d = api.direction(ra, dec); return [(Math.atan2(d.x, -d.z) * 180 / Math.PI + 360) % 360, Math.asin(d.y) * 180 / Math.PI]; },
  };
  api.setTime(0);
  return api;
}
// Sidereal time (degrees) at which a source stands at a given altitude: rising (side = -1) or setting (side = 1).
function siderealAtAltitude(latDeg, raDeg, decDeg, altDeg, side = -1) {
  const k = Math.PI / 180, c = (Math.sin(altDeg * k) - Math.sin(latDeg * k) * Math.sin(decDeg * k)) / (Math.cos(latDeg * k) * Math.cos(decDeg * k));
  return raDeg + side * Math.acos(Math.min(1, Math.max(-1, c))) / k; // at culmination if it never gets that high
}
