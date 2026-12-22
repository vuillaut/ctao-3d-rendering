// Reads and draws the camera images in data/events.js and data/quiz.js. Needs lstcam.js.
function bytesOf(b64) { const s = atob(b64), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u; }
// Per pixel: brightness level (0 to 1, log scale), time at which its light arrived (ns from the start of the recording) and
// whether the image cleaning kept it as shower light. The other pixels hold noise, mostly light of the night sky. Their
// levels and times come from the simulation as well.
const RECORD = 40; // ns; a recording is 40 pictures, one per ns, and then it stops
const readImage = (tel) => {
  const m = bytesOf(tel.m), level = Float32Array.from(bytesOf(tel.q), (x) => x / 250);
  return { level, ns: Float32Array.from(bytesOf(tel.t), (x) => x / 5), kept: Uint8Array.from(level, (_, i) => m[i >> 3] >> (i & 7) & 1), span: tel.t1 - tel.t0, first: tel.t0 };
};
function readQuizImage([, levels, mask, times]) {
  const q = bytesOf(levels), t = bytesOf(times), m = bytesOf(mask), n = 1855, four = (i) => i & 1 ? q[i >> 1] >> 4 : q[i >> 1] & 15; let k = 0;
  const kept = Uint8Array.from({ length: n }, (_, i) => m[i >> 3] >> (i & 7) & 1);
  return { level: Float32Array.from({ length: n }, (_, i) => four(i) / 15), kept, ns: Float32Array.from({ length: n }, (_, i) => kept[i] || four(i) >= 4 ? t[k++] / 5 : 0) }; // the rest is too faint to see
}
// Level of a pixel at time ns of the recording. Shower light and noise follow the same rule: a pixel lights up when its
// light arrives and keeps it, so the picture adds up until the recording stops.
const levelAt = (im, i, ns) => im.level[i] * Math.min(1, Math.max(0, (Math.min(ns, RECORD) - im.ns[i]) / 0.5));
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
