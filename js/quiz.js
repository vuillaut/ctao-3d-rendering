// "Gamma ray or cosmic ray?": rounds of ten showers from data/quiz.js, against the answers of a random forest.
(() => {
  const $ = (id) => document.getElementById(id), ROUND = 10, still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const cams = [...document.querySelectorAll('#cams figure')], marks = $('marks');
  let deck = [], round = [], k = 0, mine = 0, theirs = 0, open = false, raf = 0;
  const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const energy = (E) => E < 1 ? `${Math.round(E * 100) * 10} GeV` : `${E.toFixed(1)} TeV`;
  const R = 1.215, corner = [...Array(6)].map((_, i) => { const a = LSTCAM_ROT + Math.PI / 6 + i * Math.PI / 3, r = 0.05 / Math.sqrt(3) * 0.93; return [r * Math.cos(a), r * Math.sin(a)]; });

  function levels(b64) { const u = bytesOf(b64); return Float32Array.from({ length: 1855 }, (_, i) => (i & 1 ? u[i >> 1] >> 4 : u[i >> 1] & 15) / 15); }
  function paint(cv, L, shown) { // as seen on the sky: the camera turned by half a turn
    const n = cv.width, g = cv.getContext('2d'), s = n / 2 / R; g.clearRect(0, 0, n, n);
    for (let i = 0; i < L.length; i++) {
      const x = n / 2 + LSTCAM_PIXELS[2 * i + 1] * s, y = n / 2 - LSTCAM_PIXELS[2 * i] * s;
      g.fillStyle = `rgb(${imageColour(L[i] * shown)})`; g.beginPath(); corner.forEach(([a, b], j) => j ? g.lineTo(x + a * s, y + b * s) : g.moveTo(x + a * s, y + b * s)); g.fill();
    }
  }
  function show() {
    const e = round[k], im = e.tels.map((t) => levels(t[1])), t0 = performance.now(); cancelAnimationFrame(raf);
    cams.forEach((f, i) => { f.hidden = !e.tels[i]; if (e.tels[i]) f.lastElementChild.textContent = e.tels[i][0].startsWith('LST') ? 'Large telescope' : 'Medium telescope'; });
    const step = (now) => { const t = still ? 1 : Math.min(1, (now - t0) / 350); im.forEach((L, i) => paint(cams[i].firstElementChild, L, t)); if (t < 1) raf = requestAnimationFrame(step); };
    raf = requestAnimationFrame(step);
    open = true; $('ask').hidden = false; $('told').hidden = true;
    marks.children[k].className = 'now'; marks.lastElementChild.textContent = `${k + 1} of ${ROUND}`;
  }
  function answer(g) {
    if (!open) return; open = false;
    const e = round[k], ok = g === e.g, pc = e.p >= 0.5 ? 1 : 0; mine += ok; theirs += pc === e.g;
    marks.children[k].className = ok ? 'right' : 'wrong';
    document.body.classList.add('begun');
    const sure = Math.min(99, Math.round(100 * (pc ? e.p : 1 - e.p)));
    $('said').innerHTML = `<b class="${ok ? 'right' : 'wrong'}">${ok ? 'Right' : 'No'}: ${e.g ? 'a gamma ray' : 'a cosmic ray'} of ${energy(e.E)}</b>` +
      `The computer said ${pc ? 'gamma ray' : 'cosmic ray'}, ${sure}% sure${pc === e.g ? '' : ', and got it wrong'}. ${e.n} telescopes saw this shower${e.n > 4 ? '; these are the four brightest images' : ''}.`;
    $('ask').hidden = true; $('told').hidden = false; $('next').textContent = k === ROUND - 1 ? 'See the score' : 'Next shower'; $('next').focus({ preventScroll: true });
  }
  function next() {
    if (++k < ROUND) return show();
    $('play').hidden = true; $('result').hidden = false; $('mine').textContent = mine; $('theirs').textContent = theirs;
    $('verdict').textContent = mine > theirs ? 'You beat the computer.' : mine === theirs ? 'You and the computer are level.' : mine >= 7 ? 'The computer wins, but you have a good eye.' : mine > 5 ? 'The computer wins this one.' : 'The computer wins. Look for thin, clean streaks next time.';
  }
  function start() {
    if (deck.length < ROUND) deck = shuffle(QUIZ.slice());
    round = deck.splice(0, ROUND); k = mine = theirs = 0;
    marks.innerHTML = '<i></i>'.repeat(ROUND) + '<span></span>'; $('play').hidden = false; $('result').hidden = true; show();
  }
  $('isG').onclick = () => answer(1); $('isP').onclick = () => answer(0); $('next').onclick = next; $('more').onclick = start;
  addEventListener('keydown', (ev) => { if (ev.metaKey || ev.ctrlKey || $('play').hidden) return; const c = ev.key.toLowerCase(); if (c === 'g') answer(1); else if (c === 'c') answer(0); });
  start();
})();
