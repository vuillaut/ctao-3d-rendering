// Reads the camera images in data/events.js: brightness level (0 to 1, log scale), arrival time (ns) and cleaning mask per pixel.
function bytesOf(b64) { const s = atob(b64), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u; }
function readImage(tel) {
  const q = bytesOf(tel.q), t = bytesOf(tel.t), m = bytesOf(tel.m), n = q.length;
  return {
    level: Float32Array.from(q, (x) => x / 250),
    ns: Float32Array.from(t, (x) => (x - 20) / 10),
    kept: Uint8Array.from({ length: n }, (_, i) => m[i >> 3] >> (i & 7) & 1),
    span: tel.t1 - tel.t0,
  };
}
// Level of a pixel at time tns (ns after the first light): the noise of the night sky is always there, the signal
// arrives, flashes and stays
function levelAt(im, i, tns) {
  if (!im.kept[i]) return im.level[i];
  const tau = tns - im.ns[i];
  return tau < 0 ? 0.1 * im.level[i] : im.level[i] * Math.min(1, tau / 0.15) * (1 + 0.35 * Math.exp(-tau / 0.7));
}
// Colour of a pixel, as [r, g, b] from 0 to 255: dark for the noise of the night sky, then blue, yellow and white
const IMAGE_STOPS = [[22, 32, 58], [34, 84, 160], [84, 178, 255], [255, 232, 130], [255, 255, 255]];
function imageColour(level) {
  const x = Math.min(0.9999, Math.max(0, (level - 0.2) / 0.72)) * (IMAGE_STOPS.length - 1), i = x | 0, f = x - i;
  return IMAGE_STOPS[i].map((c, j) => Math.round(c + (IMAGE_STOPS[i + 1][j] - c) * f));
}
