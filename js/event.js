// Reads and draws the camera images in data/events.js and data/quiz.js. Needs lstcam.js.
function bytesOf(b64) { const s = atob(b64), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u; }
// ---- Recordings ----
// The files hold one charge and one time per pixel, not the 40 pictures. The recording is rebuilt from them, and shower light
// and noise get the same treatment: every photoelectron (p.e.) comes as a pulse 2.6 ns wide, and the pixel adds them all up.
// - Shower: the simulated charge of the pixel, at its simulated time.
// - Noise: light of the night sky, single p.e. at random times in every pixel. The rate follows from the scatter of the simulated
//   charges of dark pixels: 1.5 p.e. (LST) and 1.4 p.e. (MST) in some 7 ns, once the spread of single p.e. pulses is allowed for.
const RECORD = 40, SKY_RATE = { LST: 0.25, MST: 0.22 }; // ns, one picture per ns; p.e. per ns and pixel
const pulseSum = (u) => u <= -2 ? 0 : u >= 2 ? 1 : (u + 2) ** 2 * (4 - u) / 32; // part of a pulse that has arrived u ns after its peak
function recording(kind, level, ns, kept, seed) {
  let h = seed * 7919 + 17 | 0; const n = level.length, rnd = () => { h = h + 0x6D2B79F5 | 0; let t = Math.imul(h ^ h >>> 15, 1 | h); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const times = Array.from(ns).filter((_, i) => kept[i]).sort((a, b) => a - b), from = times[times.length * 0.05 | 0] - 2, to = times[times.length * 0.95 | 0] + 2;
  const signal = new Float32Array(n), sky = [];
  for (let i = 0; i < n; i++) {
    // the cleaning drops the faint edge of the shower; pixels well above the noise at the time of the shower belong to it
    if (kept[i] || (level[i] > 0.26 && ns[i] > from && ns[i] < to)) signal[i] = Math.pow(10, 2.5 * level[i]) - 1;
    const hits = []; for (let t = -2 - Math.log(1 - rnd()) / SKY_RATE[kind]; t < RECORD + 2; t -= Math.log(1 - rnd()) / SKY_RATE[kind]) hits.push(t);
    sky.push(Float32Array.from(hits));
  }
  return { level, ns, kept, signal, sky };
}
const keptPixels = (b64) => { const m = bytesOf(b64); return Uint8Array.from({ length: 1855 }, (_, i) => m[i >> 3] >> (i & 7) & 1); };
const readImage = (tel) => Object.assign(recording(tel.kind, Float32Array.from(bytesOf(tel.q), (x) => x / 250), Float32Array.from(bytesOf(tel.t), (x) => x / 5), keptPixels(tel.m), tel.size), { span: tel.t1 - tel.t0 });
function readQuizImage([name, levels, mask, times], seed = 1) {
  const q = bytesOf(levels), t = bytesOf(times), n = 1855, four = (i) => i & 1 ? q[i >> 1] >> 4 : q[i >> 1] & 15, kept = keptPixels(mask); let k = 0;
  return recording(name.slice(0, 3), Float32Array.from({ length: n }, (_, i) => four(i) / 15), Float32Array.from({ length: n }, (_, i) => kept[i] || four(i) >= 4 ? t[k++] / 5 : 0), kept, seed + 1);
}
// Level of a pixel at time t (ns) of the recording: log10(1 + p.e. so far) / 2.5
function levelAt(im, i, t) {
  t = Math.min(t, RECORD); if (t <= 0) return 0;
  let pe = im.signal[i] && im.signal[i] * pulseSum(t - im.ns[i]);
  for (const s of im.sky[i]) { if (s > t + 2) break; pe += pulseSum(t - s) - pulseSum(-s); }
  return Math.log10(1 + pe) / 2.5;
}
// Colours of a recording, at 0, 3, 10, 18, 26, 40, 110 and 250 p.e.: the night sky adds up to about 10 p.e. and stays dim
const RECORD_STOPS = [[0, 17, 25, 47], [0.24, 22, 38, 74], [0.417, 26, 48, 92], [0.51, 32, 68, 128], [0.57, 50, 116, 200], [0.645, 84, 178, 255], [0.82, 255, 232, 130], [0.96, 255, 255, 255]];
function recordColour(level) {
  let i = 1; while (i < RECORD_STOPS.length - 1 && level > RECORD_STOPS[i][0]) i++;
  const a = RECORD_STOPS[i - 1], b = RECORD_STOPS[i], f = Math.min(1, (level - a[0]) / (b[0] - a[0]));
  return [1, 2, 3].map((k) => Math.round(a[k] + (b[k] - a[k]) * f));
}
// Colour of a pixel in images without noise, as [r, g, b] from 0 to 255
const IMAGE_STOPS = [[22, 32, 58], [34, 84, 160], [84, 178, 255], [255, 232, 130], [255, 255, 255]];
function imageColour(level) {
  const x = Math.min(0.9999, Math.max(0, (level - 0.2) / 0.72)) * (IMAGE_STOPS.length - 1), i = x | 0, f = x - i;
  return IMAGE_STOPS[i].map((c, j) => Math.round(c + (IMAGE_STOPS[i + 1][j] - c) * f));
}
// Draws a camera as seen on the sky, up at the top and east to the right, centred on (x0, y0), s canvas pixels per metre.
// levelOf(i) gives the level of pixel i, or -1 to leave it out. Pixels of one colour go in one path, which is quick.
const SHADES = 64, shadesOf = (f) => Array.from({ length: SHADES }, (_, b) => `rgb(${f((b + 0.5) / SHADES)})`), CLEAN_CSS = shadesOf(imageColour), RECORD_CSS = shadesOf(recordColour);
const shadeOf = (L) => Math.min(SHADES - 1, L * SHADES | 0), shadeBins = CLEAN_CSS.map(() => []);
// The sky view swaps the camera's x and y, which mirrors the hexagonal lattice, so the hexagons turn the other way too
const PIXEL_CORNERS = Array.from({ length: 6 }, (_, k) => { const a = LSTCAM_ROT + Math.PI / 6 + k * Math.PI / 3, r = 0.05 / Math.sqrt(3) * 0.94; return [-r * Math.cos(a), r * Math.sin(a)]; });
function paintCamera(g, x0, y0, s, levelOf, css = RECORD_CSS, alphaOf) {
  for (const b of shadeBins) b.length = 0;
  for (let i = 0; i < 1855; i++) { const L = levelOf(i); if (L >= 0) shadeBins[shadeOf(L)].push(i); }
  const c = PIXEL_CORNERS.map(([a, b]) => [a * s, b * s]);
  shadeBins.forEach((bin, b) => {
    if (!bin.length) return;
    g.fillStyle = css[b]; if (alphaOf) g.globalAlpha = alphaOf((b + 0.5) / SHADES);
    g.beginPath();
    for (const i of bin) {
      const x = x0 + LSTCAM_PIXELS[2 * i + 1] * s, y = y0 - LSTCAM_PIXELS[2 * i] * s;
      g.moveTo(x + c[0][0], y + c[0][1]); for (let k = 1; k < 6; k++) g.lineTo(x + c[k][0], y + c[k][1]); g.closePath();
    }
    g.fill();
  });
  g.globalAlpha = 1;
}
