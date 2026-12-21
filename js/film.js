// Home page: one simulated shower image in the LST camera, played as the light arrives.
// Same toy image as the telescope pages (js/viewer.js): an elongated blob, lit from one end to the other.
(() => {
  const canvas = document.getElementById('film'), g = canvas.getContext('2d'), N = LSTCAM_PIXELS.length / 2;
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const SIZE = 1100, R = 1.2, k = SIZE / 2 / R, r = 0.05 / Math.sqrt(3) * 0.93; // pixels are 0.05 m flat to flat
  canvas.width = canvas.height = SIZE;
  const corner = [...Array(6)].map((_, i) => { const a = LSTCAM_ROT + Math.PI / 6 + i * Math.PI / 3; return [r * k * Math.cos(a), r * k * Math.sin(a)]; });
  const STOPS = [[24, 36, 64], [38, 92, 168], [96, 190, 255], [255, 240, 150]];
  const colour = (s) => { const t = Math.min(0.9999, Math.max(0, s)) * 3, i = t | 0, f = t - i; return `rgb(${STOPS[i].map((c, j) => Math.round(c + (STOPS[i + 1][j] - c) * f))})`; };
  const noise = new Float32Array(N), light = new Float32Array(N), when = new Float32Array(N);
  let t0 = 0, playing = false;

  function shower() {
    const th = Math.random() * Math.PI * 2, d = 0.3 + 0.25 * Math.random(), cx = d * Math.cos(th), cy = d * Math.sin(th);
    const phi = th + (Math.random() - 0.5) * 0.5, a = 0.2 + 0.1 * Math.random(), b = a * (0.24 + 0.1 * Math.random());
    for (let i = 0; i < N; i++) {
      const dx = LSTCAM_PIXELS[2 * i] - cx, dy = LSTCAM_PIXELS[2 * i + 1] - cy;
      const u = dx * Math.cos(phi) + dy * Math.sin(phi), w = dy * Math.cos(phi) - dx * Math.sin(phi);
      light[i] = 1.1 * Math.exp(-0.5 * (u * u / (a * a) + w * w / (b * b))) * (0.85 + 0.3 * Math.random());
      when[i] = Math.min(1, Math.max(0, (u + 2.4 * a) / (4.8 * a)));
      noise[i] = 0.12 * Math.random();
    }
    t0 = performance.now(); if (!playing) { playing = true; requestAnimationFrame(draw); }
  }
  function draw(now) {
    const t = still ? 9 : (now - t0) / 1000 - 0.35;
    g.clearRect(0, 0, SIZE, SIZE);
    for (let i = 0; i < N; i++) {
      const tau = t - when[i] * 1.1; // about 1.1 s for a sweep that lasts some ten nanoseconds
      const flash = tau < 0 ? 0 : Math.min(1, tau / 0.05) * (0.8 + 0.5 * Math.exp(-tau / 0.25));
      g.fillStyle = colour(noise[i] + light[i] * flash);
      const x = SIZE / 2 + LSTCAM_PIXELS[2 * i] * k, y = SIZE / 2 - LSTCAM_PIXELS[2 * i + 1] * k;
      g.beginPath(); corner.forEach(([cx, cy], j) => j ? g.lineTo(x + cx, y - cy) : g.moveTo(x + cx, y - cy)); g.fill();
    }
    if (t < 3) requestAnimationFrame(draw); else playing = false;
  }
  document.getElementById('again').onclick = shower;
  shower();
  if (!still) new IntersectionObserver((e, o) => { if (e[0].isIntersecting) { shower(); o.disconnect(); } }, { threshold: 0.5 }).observe(canvas);
})();
