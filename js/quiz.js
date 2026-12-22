// "Gamma ray or cosmic ray?": simulated showers from data/quiz.js, to look at and to sort.
(() => {
  const $ = (id) => document.getElementById(id), still = matchMedia('(prefers-reduced-motion: reduce)').matches, LAST = 5; // s on screen for one recording
  const cams = [...document.querySelectorAll('#cams figure')], ctx = cams.map((f) => f.firstElementChild.getContext('2d'));
  const decks = { all: [], 1: [], 0: [] };
  let e = null, images = [], open = false, right = 0, tried = 0, t0 = 0, last = -1e9, raf = 0;
  const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const deal = (k) => { if (!decks[k].length) decks[k] = shuffle(QUIZ.filter((x) => k === 'all' || x.g === k)); return decks[k].pop(); };
  const energy = (E) => E < 1 ? `${Math.round(E * 100) * 10} GeV` : `${E.toFixed(1)} TeV`;
  const LOOK = {
    1: 'A gamma ray makes one narrow cascade of electrons and positrons, so each telescope records a thin, smooth streak.',
    0: 'This one was a proton. It broke up in the air, and the pieces started cascades of their own, which usually makes the images wider and patchier. A ring means that a muon, one of those pieces, passed close to the telescope.',
  };

  function draw(now) {
    const ns = still ? RECORD : ((now - t0) / 1000 - 0.2) / LAST * RECORD;
    if (ns < RECORD) raf = requestAnimationFrame(draw);          // then the pictures are complete, and stay
    if (now - last < 30 && ns < RECORD) return; last = now;
    images.forEach((im, k) => {
      const g = ctx[k], n = g.canvas.width; g.clearRect(0, 0, n, n);
      paintCamera(g, n / 2, n / 2, n / 2.43, (i) => levelAt(im, i, ns));
    });
  }
  const flash = () => { t0 = performance.now(); last = -1e9; cancelAnimationFrame(raf); if (still) draw(t0); else raf = requestAnimationFrame(draw); };
  function show(x) {
    e = x; images = e.tels.map((t, k) => readQuizImage(t, e.id[1] * 4 + k));
    cams.forEach((f, k) => { f.lastElementChild.textContent = e.tels[k][0].startsWith('LST') ? 'Large telescope' : 'Medium telescope'; });
    flash();
  }
  const facts = () => `${energy(e.E)}, seen by ${e.n} telescopes${e.n > 4 ? '. These are four of the images' : ''}.`;
  function tell(head, cls) {
    open = false; $('ask').hidden = true; $('told').hidden = false;
    $('said').innerHTML = `<b class="${cls}">${head}</b>${LOOK[e.g]} ${facts()}`;
    $('next').focus({ preventScroll: true });
  }
  function ask() { show(deal('all')); open = true; $('ask').hidden = false; $('told').hidden = true; }
  function answer(g) {
    if (!open) return;
    const ok = g === e.g; tried++; right += ok; document.body.classList.add('begun');
    $('tally').textContent = `${right} of ${tried} right`;
    tell(`${ok ? 'Yes' : 'No'}, ${e.g ? 'a gamma ray' : 'a cosmic ray'}`, ok ? 'right' : 'wrong');
  }
  const example = (g) => { show(deal(g)); tell(g ? 'A gamma ray' : 'A cosmic ray', ''); };
  $('isG').onclick = () => answer(1); $('isP').onclick = () => answer(0); $('next').onclick = ask; $('replay').onclick = flash;
  $('seeG').onclick = () => example(1); $('seeP').onclick = () => example(0);
  addEventListener('keydown', (ev) => { if (ev.metaKey || ev.ctrlKey) return; const c = ev.key.toLowerCase(); if (c === 'g') answer(1); else if (c === 'c') answer(0); });
  ask();
})();
