// Turns real elevation and satellite tiles into heights and surface types. Runs in a worker so flying never stutters.
import { INNER } from './geo.js';
import { tile } from './sources.js';

export const OUTER = INNER * 4, N0 = 2048, N1 = 1024;

async function fetchBitmap(kind, z, x, y) {
  return createImageBitmap(await tile(kind, z, x, y), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
}

/** Draw every tile covering a square of `span` tiles centred on (mx,my) into a size×size canvas. */
export async function mosaic(kind, z, mx, my, span, size, onTile) {
  const n = 2 ** z, x0 = mx * n - span / 2, y0 = my * n - span / 2, px = size / span;
  const cv = new OffscreenCanvas(size, size);
  const g = cv.getContext('2d', { willReadFrequently: true, alpha: false });
  // Snap to whole pixels so elevation bytes are never blended together.
  const ox = Math.round(x0 * px), oy = Math.round(y0 * px);
  const jobs = [];
  for (let ty = Math.floor(oy / px); ty * px < oy + size; ty++) for (let tx = Math.floor(ox / px); tx * px < ox + size; tx++) {
    if (ty < 0 || ty >= n) continue;
    jobs.push([tx, ty]);
  }
  let failed = 0; const total = jobs.length;
  const worker = async () => {
    for (let j; (j = jobs.pop());) {
      const [tx, ty] = j;
      try {
        const bmp = await fetchBitmap(kind, z, ((tx % n) + n) % n, ty);
        g.imageSmoothingEnabled = px !== 256;
        g.drawImage(bmp, tx * px - ox, ty * px - oy, px, px); bmp.close();
      } catch { failed++; }
      onTile?.();
    }
  };
  await Promise.all(Array.from({ length: 16 }, worker));
  if (failed > total * 0.25) throw new Error('Could not load the map for this place.');
  return cv;
}

function decodeHeights(cv, n) {
  const d = cv.getContext('2d').getImageData(0, 0, n, n).data, h = new Float32Array(n * n);
  for (let i = 0, j = 0; i < h.length; i++, j += 4) {
    const v = d[j] * 256 + d[j + 1] + d[j + 2] / 256;
    h[i] = v === 0 ? 0 : v - 32768;
  }
  // Remove single-pixel spikes and voids.
  for (let y = 1; y < n - 1; y++) for (let x = 1; x < n - 1; x++) {
    const i = y * n + x, a = (h[i - 1] + h[i + 1] + h[i - n] + h[i + n]) / 4;
    if (Math.abs(h[i] - a) > 220) h[i] = a;
  }
  return h;
}

const clamp01 = v => v < 0 ? 0 : v > 1 ? 1 : v;

/** Heights (m) → world units, plus a surface map: normal.x, normal.z, still water, woodland. */
function bake(h, photo, n, extent, k) {
  const p = photo.getContext('2d').getImageData(0, 0, n, n).data;
  const out = new Float32Array(n * n), surf = new Uint8Array(n * n * 4), snow = new Uint8Array(n * n);
  let sea = 0;
  for (let i = 0; i < h.length; i++) {
    const r = p[i * 4], g = p[i * 4 + 1], b = p[i * 4 + 2];
    snow[i] = r > 150 && b > 150 ? 1 : 0;
    if (h[i] <= 0.4) {
      const blue = b > r + 4 || r + g + b < 75;
      if (blue || h[i] < -120) { out[i] = Math.min(h[i], -6) * k * 0.6 - 2.5; sea++; } else out[i] = 0.5 * k + 0.6;
    } else out[i] = h[i] * k + 0.6;
  }
  const cell = extent / n;
  if (sea) { // Seafloor data is often flat near coasts, so shelve the bottom gently away from the shoreline.
    const D = new Float32Array(n * n), far = 1e6; for (let i = 0; i < D.length; i++) D[i] = out[i] < 0 ? far : 0;
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const i = y * n + x; if (!D[i]) continue; let d = D[i]; if (x) d = Math.min(d, D[i - 1] + 1); if (y) { d = Math.min(d, D[i - n] + 1); if (x) d = Math.min(d, D[i - n - 1] + 1.41); if (x < n - 1) d = Math.min(d, D[i - n + 1] + 1.41); } D[i] = d; }
    for (let y = n - 1; y >= 0; y--) for (let x = n - 1; x >= 0; x--) { const i = y * n + x; if (!D[i]) continue; let d = D[i]; if (x < n - 1) d = Math.min(d, D[i + 1] + 1); if (y < n - 1) { d = Math.min(d, D[i + n] + 1); if (x) d = Math.min(d, D[i + n - 1] + 1.41); if (x < n - 1) d = Math.min(d, D[i + n + 1] + 1.41); } D[i] = d; const s = d * cell; out[i] = -Math.min(Math.max(-out[i], 1.5 + s * 0.3), 1.5 + s * 0.45 + Math.max(0, s - 60) * 2); }
  }
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const i = y * n + x, xl = x ? i - 1 : i, xr = x < n - 1 ? i + 1 : i, yu = y ? i - n : i, yd = y < n - 1 ? i + n : i;
    let nx = (out[xl] - out[xr]) / (2 * cell), nz = (out[yu] - out[yd]) / (2 * cell);
    const slope = Math.hypot(nx, nz), inv = 1 / Math.sqrt(1 + slope * slope), o = i * 4;
    const r = p[o], g = p[o + 1], b = p[o + 2];
    const flat = h[i] > 0.4 && Math.abs(h[xl] - h[xr]) + Math.abs(h[yu] - h[yd]) < 0.35;
    const wet = flat && b >= r - 2 && r + g + b < 210;
    const green = clamp01(((2 * g - r - b) / (r + g + b + 1) - 0.015) / 0.12) * clamp01((250 - (r + g + b)) / 90);
    surf[o] = nx * inv * 127.5 + 127.5; surf[o + 1] = nz * inv * 127.5 + 127.5;
    surf[o + 2] = wet ? 255 : 0;
    surf[o + 3] = out[i] < 0 || wet ? 0 : 255 * green * clamp01((1.35 - slope) / 0.6);
  }
  return { out, surf, snow, sea: sea / h.length };
}

const small = (cv, n) => { const c = new OffscreenCanvas(n, n), g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(cv, 0, 0, n, n); g.globalCompositeOperation = 'color-dodge'; g.fillStyle = '#6a6a6a'; g.fillRect(0, 0, n, n); const px = g.getImageData(0, 0, n, n), d = px.data; for (let i = 0; i < d.length; i += 4) { const r = d[i], e = d[i + 1], b = d[i + 2], w = Math.min(1, Math.max(0, (b - Math.max(r * 1.2, e * 1.08)) / 14)) * 0.85; d[i] += (24 - r) * w; d[i + 1] += (54 - e) * w; d[i + 2] += (88 - b) * w; } g.putImageData(px, 0, 0); /* open ocean comes as flat navy: give all deep water one colour */ return c.transferToImageBitmap(); }; // for the radar, brightened so it reads at a glance
/** A much wider picture for the radar, fetched only once somebody opens it. */
export const widePhoto = async ({ mx, my, z }) => small(await mosaic('photo', z - 5, mx, my, 4, 1024), 1024);

/** Cut a photo into strips, each small enough to hand to the graphics card within one frame. Drawn afresh, because Firefox uploads the wrong rows from a cropped picture. */
const strips = (cv, parts = 16) => Array.from({ length: parts }, (_, i) => { const n = cv.width, h = n / parts, c = new OffscreenCanvas(n, h); c.getContext('2d', { alpha: false }).drawImage(cv, 0, -i * h); return c.transferToImageBitmap(); });
/** Everything needed for the land around (mx, my). `k` is units of height per metre; without it, one is chosen to suit the place. */
export async function buildMap({ mx, my, z, mpu, k, cut, far = N1 }, tick) {
  const [hc0, pc0, hc1, pc1] = await Promise.all([
    mosaic('height', z, mx, my, 8, N0, tick), mosaic('photo', z, mx, my, 8, N0, tick),
    mosaic('height', z - (far > N1 ? 2 : 3), mx, my, far / 256, far, tick), mosaic('photo', z - (far > N1 ? 2 : 3), mx, my, far / 256, far, tick),
  ]);
  const h0 = decodeHeights(hc0, N0), h1 = decodeHeights(hc1, far);
  if (!k) { // stretch gentle landscapes and leave dramatic ones alone, so every place has relief worth flying over
    const s = []; for (let y = 300; y < N0 - 300; y += 12) for (let x = 300; x < N0 - 300; x += 12) s.push(Math.max(0, h0[y * N0 + x]));
    s.sort((a, b) => a - b); k = Math.min(2.6, Math.max(1, 460 * mpu / Math.max(s[s.length * 0.985 | 0] - s[s.length * 0.03 | 0], 1))) / mpu;
  }
  const a = bake(h0, pc0, N0, INNER, k), b = bake(h1, pc1, far, OUTER, k); let top = 0; for (let i = 0; i < a.out.length; i += 7) if (a.out[i] > top) top = a.out[i];
  return { a, b, k, top, m0: small(pc0, 1024), m1: small(pc1, 1536), p0: cut ? strips(pc0) : pc0.transferToImageBitmap(), p1: cut ? strips(pc1) : pc1.transferToImageBitmap() };
}
/** A close-up of part of the planet, for zooming in on the globe. */
export const globePhoto = async ({ mx, my, z, span }) => (await mosaic('photo', z, mx, my, span, span * 256)).transferToImageBitmap();
export const sharpPhoto = async ({ mx, my, z }) => strips(await mosaic('photo', z + 1, mx, my, 16, 4096), 32);
