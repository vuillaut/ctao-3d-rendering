// Home page: one gamma ray in the cameras of the four LSTs (data/events.js), pixel by pixel as the light arrives.
(() => {
  const canvas = document.getElementById('film'), g = canvas.getContext('2d');
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const SIZE = 1100, SWEEP = 2.4; // canvas pixels; seconds for the light to cross
  canvas.width = canvas.height = SIZE;
  const views = HERO_EVENT.tels.filter((t) => t.kind === 'LST').map((t) => Object.assign(readImage(t), { name: t.name }));
  let i0 = 1, t0 = 0, raf = 0, last = -1e9;
  function play() {
    i0 = (i0 + 1) % views.length; const v = views[i0];
    document.getElementById('filmcap').textContent = `The same gamma ray in telescope ${v.name}. The light took ${v.span.toFixed(0)} billionths of a second to arrive; here it is slowed down ${Math.round(SWEEP / v.span * 100) * 10} million times. The flicker is starlight and other light of the night sky.`;
    t0 = performance.now(); last = -1e9; if (still) draw(t0 + 1e5);
  }
  function draw(now) {
    if (!still) raf = requestAnimationFrame(draw);
    if (now - last < 30) return; last = now;
    const v = views[i0], tns = ((now - t0) / 1000 - 0.5) / SWEEP * v.span, clock = still ? 0 : now / 450;
    g.clearRect(0, 0, SIZE, SIZE);
    paintCamera(g, SIZE / 2, SIZE / 2, SIZE / 2.4, (i) => levelAt(v, i, tns, clock));
  }
  document.getElementById('again').onclick = play;
  play();
  let seen = false; // runs only while it is on screen
  if (!still) new IntersectionObserver(([e]) => { cancelAnimationFrame(raf); if (!e.isIntersecting) return; if (!seen) { seen = true; i0--; play(); } raf = requestAnimationFrame(draw); }, { threshold: 0.25 }).observe(canvas);
})();
