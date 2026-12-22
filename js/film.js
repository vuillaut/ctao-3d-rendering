// Home page: one gamma ray in the cameras of the four LSTs (data/events.js), pixel by pixel as the light arrives.
(() => {
  const canvas = document.getElementById('film'), g = canvas.getContext('2d');
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const SIZE = 1100, LAST = 8; // canvas pixels; seconds on screen for one recording
  canvas.width = canvas.height = SIZE;
  const views = HERO_EVENT.tels.filter((t) => t.kind === 'LST').map((t) => Object.assign(readImage(t), { name: t.name }));
  let i0 = 1, t0 = 0, raf = 0, last = -1e9;
  function play() {
    i0 = (i0 + 1) % views.length; const v = views[i0];
    document.getElementById('filmcap').textContent = `The same gamma ray in telescope ${v.name}. The camera records for ${RECORD} billionths of a second, shown here ${LAST / RECORD * 1000} million times slower. The flash itself takes ${v.span.toFixed(0)}. The rest of the picture fills up with noise, light of the night sky.`;
    t0 = performance.now(); last = -1e9; cancelAnimationFrame(raf); if (still) draw(t0 + 1e5); else raf = requestAnimationFrame(draw);
  }
  function draw(now) {
    const v = views[i0], ns = ((now - t0) / 1000 - 0.3) / LAST * RECORD;
    if (ns < RECORD) raf = requestAnimationFrame(draw);          // then the picture is complete, and stays
    if (now - last < 30 && ns < RECORD) return; last = now;
    g.clearRect(0, 0, SIZE, SIZE);
    paintCamera(g, SIZE / 2, SIZE / 2, SIZE / 2.4, (i) => levelAt(v, i, ns));
  }
  document.getElementById('again').onclick = play;
  play();
  if (!still) new IntersectionObserver(([e], o) => { if (e.isIntersecting) { i0--; play(); o.disconnect(); } }, { threshold: 0.5 }).observe(canvas);
})();
