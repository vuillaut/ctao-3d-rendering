// Home page: one gamma ray in the cameras of the four LSTs (data/events.js), pixel by pixel as the light arrives.
(() => {
  const canvas = document.getElementById('film'), g = canvas.getContext('2d'), N = LSTCAM_PIXELS.length / 2;
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const SIZE = 1100, R = 1.2, k = SIZE / 2 / R, r = 0.05 / Math.sqrt(3) * 0.93, SWEEP = 2.4; // pixels are 0.05 m flat to flat; s
  canvas.width = canvas.height = SIZE;
  const corner = [...Array(6)].map((_, i) => { const a = LSTCAM_ROT + Math.PI / 6 + i * Math.PI / 3; return [r * k * Math.cos(a), r * k * Math.sin(a)]; });
  const views = HERO_EVENT.tels.filter((t) => t.kind === 'LST').map((t) => Object.assign(readImage(t), { name: t.name }));
  let i0 = 1, t0 = 0, playing = false;
  function play() {
    i0 = (i0 + 1) % views.length; const v = views[i0];
    document.getElementById('filmcap').textContent = `The same gamma ray in telescope ${v.name}. The light took ${v.span.toFixed(0)} billionths of a second to arrive; here it is slowed down ${Math.round(SWEEP / v.span * 100) * 10} million times.`;
    t0 = performance.now(); if (!playing) { playing = true; requestAnimationFrame(draw); }
  }
  function draw(now) {
    const v = views[i0], s = still ? 99 : (now - t0) / 1000 - 0.35, tns = s / SWEEP * v.span;
    g.clearRect(0, 0, SIZE, SIZE);
    for (let i = 0; i < N; i++) { // as seen on the sky: up is up
      g.fillStyle = `rgb(${imageColour(levelAt(v, i, tns))})`;
      const x = SIZE / 2 + LSTCAM_PIXELS[2 * i + 1] * k, y = SIZE / 2 - LSTCAM_PIXELS[2 * i] * k;
      g.beginPath(); corner.forEach(([cx, cy], j) => j ? g.lineTo(x + cx, y + cy) : g.moveTo(x + cx, y + cy)); g.fill();
    }
    if (s < SWEEP + 2) requestAnimationFrame(draw); else playing = false;
  }
  document.getElementById('again').onclick = play;
  play();
  if (!still) new IntersectionObserver((e, o) => { if (e[0].isIntersecting) { i0--; play(); o.disconnect(); } }, { threshold: 0.5 }).observe(canvas);
})();
