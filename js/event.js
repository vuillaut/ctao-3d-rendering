// Reads and draws the camera images in data/events.js and data/quiz.js. Needs lstcam.js.
function bytesOf(b64) { const s = atob(b64), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u; }
// Per pixel: brightness level (0 to 1, log scale), arrival time (ns) and whether the image cleaning kept it. "dark" holds
// the levels of the pixels without shower light: the noise of the night sky, as simulated for this very image.
function cameraImage(level, ns, m, span) {
  const kept = Uint8Array.from(level, (_, i) => m[i >> 3] >> (i & 7) & 1);
  return { level, ns, kept, span, dark: level.filter((_, i) => !kept[i]) };
}
const readImage = (tel) => cameraImage(Float32Array.from(bytesOf(tel.q), (x) => x / 250), Float32Array.from(bytesOf(tel.t), (x) => (x - 20) / 10), bytesOf(tel.m), tel.t1 - tel.t0);
function readQuizImage([, levels, mask, times, span]) {
  const q = bytesOf(levels), t = bytesOf(times), m = bytesOf(mask), ns = new Float32Array(1855); let k = 0;
  for (let i = 0; i < 1855; i++) if (m[i >> 3] >> (i & 7) & 1) ns[i] = (t[k++] - 16) / 8;
  return cameraImage(Float32Array.from(ns, (_, i) => (i & 1 ? q[i >> 1] >> 4 : q[i >> 1] & 15) / 15), ns, m, Math.max(1.5, span));
}
// Noise of pixel i: photons of the night sky arrive at random, each a short blip. "clock" counts blips; every blip takes
// its size at random from the dark pixels of the same image.
function noiseAt(dark, i, clock) {
  const p = clock + (i * 0.618034) % 1, k = Math.floor(p), f = p - k, N = dark.length;
  const pick = (c) => { let h = Math.imul(i + 1, 374761393) + Math.imul(c, 668265263) | 0; h = Math.imul(h ^ h >>> 13, 1274126177); return dark[((h ^ h >>> 16) >>> 0) % N]; };
  return Math.max(pick(k) * (f < 0.15 ? f / 0.15 : Math.exp(-1.3 * (f - 0.15))), pick(k - 1) * Math.exp(-1.3 * (f + 0.85)));
}
// Level of a pixel at time tns (ns after the first light): the shower light arrives, flashes and stays, over the noise
function levelAt(im, i, tns, clock) {
  const noise = noiseAt(im.dark, i, clock), tau = tns - im.ns[i];
  return !im.kept[i] || tau < 0 ? noise : Math.max(noise, im.level[i] * Math.min(1, tau / 0.15) * (1 + 0.35 * Math.exp(-tau / 0.7)));
}
// Colour of a pixel, as [r, g, b] from 0 to 255: dark for the noise of the night sky, then blue, yellow and white
const IMAGE_STOPS = [[22, 32, 58], [34, 84, 160], [84, 178, 255], [255, 232, 130], [255, 255, 255]];
function imageColour(level) {
  const x = Math.min(0.9999, Math.max(0, (level - 0.2) / 0.72)) * (IMAGE_STOPS.length - 1), i = x | 0, f = x - i;
  return IMAGE_STOPS[i].map((c, j) => Math.round(c + (IMAGE_STOPS[i + 1][j] - c) * f));
}
// Draws a camera as seen on the sky, up at the top and east to the right, centred on (x0, y0), s canvas pixels per metre.
// levelOf(i) gives the level of pixel i, or -1 to leave it out. Pixels of one colour go in one path, which is quick.
const SHADES = 48, SHADE_CSS = Array.from({ length: SHADES }, (_, b) => `rgb(${imageColour((b + 0.5) / SHADES)})`), shadeBins = SHADE_CSS.map(() => []);
// The sky view swaps the camera's x and y, which mirrors the hexagonal lattice, so the hexagons turn the other way too
const PIXEL_CORNERS = Array.from({ length: 6 }, (_, k) => { const a = LSTCAM_ROT + Math.PI / 6 + k * Math.PI / 3, r = 0.05 / Math.sqrt(3) * 0.94; return [-r * Math.cos(a), r * Math.sin(a)]; });
function paintCamera(g, x0, y0, s, levelOf, alphaOf) {
  for (const b of shadeBins) b.length = 0;
  for (let i = 0; i < 1855; i++) { const L = levelOf(i); if (L >= 0) shadeBins[Math.min(SHADES - 1, L * SHADES | 0)].push(i); }
  const c = PIXEL_CORNERS.map(([a, b]) => [a * s, b * s]);
  shadeBins.forEach((bin, b) => {
    if (!bin.length) return;
    g.fillStyle = SHADE_CSS[b]; if (alphaOf) g.globalAlpha = alphaOf((b + 0.5) / SHADES);
    g.beginPath();
    for (const i of bin) {
      const x = x0 + LSTCAM_PIXELS[2 * i + 1] * s, y = y0 - LSTCAM_PIXELS[2 * i] * s;
      g.moveTo(x + c[0][0], y + c[0][1]); for (let k = 1; k < 6; k++) g.lineTo(x + c[k][0], y + c[k][1]); g.closePath();
    }
    g.fill();
  });
  g.globalAlpha = 1;
}
