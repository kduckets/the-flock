// Loads real elevation and satellite tiles around a point and turns them into a flyable heightfield.
import * as THREE from 'three';

import { INNER, mercX, mercY, mapZoom, metres } from './geo.js';

export { INNER };
export const OUTER = INNER * 4;   // units across the distant backdrop
const N0 = 2048, N1 = 1024;


async function fetchBitmap(url) {
  const r = await fetch(url); if (!r.ok) throw new Error(url);
  return createImageBitmap(await r.blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
}

/** Draw every tile covering a square of `span` tiles centred on (mx,my) into a size×size canvas. */
async function mosaic(kind, z, mx, my, span, size, onTile) {
  const n = 2 ** z, x0 = mx * n - span / 2, y0 = my * n - span / 2, px = size / span;
  const cv = document.createElement('canvas'); cv.width = cv.height = size;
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
        const bmp = await fetchBitmap(`/tiles/${kind}/${z}/${((tx % n) + n) % n}/${ty}`);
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
function bake(h, photo, n, extent, mpu, exag) {
  const p = photo.getContext('2d').getImageData(0, 0, n, n).data;
  const out = new Float32Array(n * n), surf = new Uint8Array(n * n * 4), k = exag / mpu;
  let sea = 0;
  for (let i = 0; i < h.length; i++) {
    const r = p[i * 4], g = p[i * 4 + 1], b = p[i * 4 + 2];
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
  return { out, surf, sea: sea / h.length };
}

const dataTex = (data, n, format, type, filter) => {
  const t = new THREE.DataTexture(data, n, n, format, type);
  t.minFilter = t.magFilter = filter; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  if (filter === THREE.LinearFilter) { t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 4; }
  t.needsUpdate = true; return t;
};
const photoTex = cv => {
  const t = new THREE.CanvasTexture(cv); t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; return t;
};

export async function loadWorld(place, onProgress) {
  const mx = mercX(place.lon), my = mercY(place.lat);
  const z = mapZoom(place.lat), mpu = metres(place.lat); // metres per world unit
  let done = 0; const tick = () => onProgress?.(Math.min(1, ++done / 212));
  const [hc0, pc0, hc1, pc1] = await Promise.all([
    mosaic('height', z, mx, my, 8, N0, tick), mosaic('photo', z, mx, my, 8, N0, tick),
    mosaic('height', z - 3, mx, my, 4, N1, tick), mosaic('photo', z - 3, mx, my, 4, N1, tick),
  ]);
  const h0 = decodeHeights(hc0, N0), h1 = decodeHeights(hc1, N1);

  // Stretch gentle landscapes and leave dramatic ones alone, so every place has relief worth flying over.
  const sample = [];
  for (let y = 300; y < N0 - 300; y += 12) for (let x = 300; x < N0 - 300; x += 12) sample.push(Math.max(0, h0[y * N0 + x]));
  sample.sort((a, b) => a - b);
  const lo = sample[sample.length * 0.03 | 0], hi = sample[sample.length * 0.985 | 0];
  const exag = Math.min(2.6, Math.max(1, 460 * mpu / Math.max(hi - lo, 1)));

  const a = bake(h0, pc0, N0, INNER, mpu, exag), b = bake(h1, pc1, N1, OUTER, mpu, exag);
  const lin = (h, n, ext, x, zz) => {
    const u = (x / ext + 0.5) * n - 0.5, v = (zz / ext + 0.5) * n - 0.5;
    const x0 = Math.min(n - 2, Math.max(0, Math.floor(u))), y0 = Math.min(n - 2, Math.max(0, Math.floor(v)));
    const fx = clamp01(u - x0), fy = clamp01(v - y0), i = y0 * n + x0;
    return (h[i] * (1 - fx) + h[i + 1] * fx) * (1 - fy) + (h[i + n] * (1 - fx) + h[i + n + 1] * fx) * fy;
  };
  const edge0 = INNER * 0.455, edge1 = INNER * 0.495;
  const ground = (x, zz) => {
    const m = Math.max(Math.abs(x), Math.abs(zz));
    if (m >= edge1) return lin(b.out, N1, OUTER, x, zz);
    const hi0 = lin(a.out, N0, INNER, x, zz);
    if (m <= edge0) return hi0;
    let t = (m - edge0) / (edge1 - edge0); t = t * t * (3 - 2 * t);
    return hi0 * (1 - t) + lin(b.out, N1, OUTER, x, zz) * t;
  };

  const pc = pc0.getContext('2d'), photo0 = (x, zz) => pc.getImageData(Math.round((x / INNER + 0.5) * N0), Math.round((zz / INNER + 0.5) * N0), 1, 1).data;
  const uniforms = {
    uH0: { value: dataTex(a.out, N0, THREE.RedFormat, THREE.FloatType, THREE.NearestFilter) },
    uH1: { value: dataTex(b.out, N1, THREE.RedFormat, THREE.FloatType, THREE.NearestFilter) },
    uS0: { value: dataTex(a.surf, N0, THREE.RGBAFormat, THREE.UnsignedByteType, THREE.LinearFilter) },
    uS1: { value: dataTex(b.surf, N1, THREE.RGBAFormat, THREE.UnsignedByteType, THREE.LinearFilter) },
    uP0: { value: photoTex(pc0) }, uP1: { value: photoTex(pc1) },
    uLit: { value: null },
  };

  return {
    place, uniforms, ground, hasSea: a.sea + b.sea > 0.0005, kind(x, zz) { // rough surface type, for scoring
      if (ground(x, zz) < 0) return 'sea'; const i = (Math.min(N0 - 1, Math.max(0, Math.round((zz / INNER + 0.5) * N0))) * N0 + Math.min(N0 - 1, Math.max(0, Math.round((x / INNER + 0.5) * N0)))) * 4;
      if (a.surf[i + 2]) return 'lake'; if (a.surf[i + 3] > 90) return 'wood'; const [r, , b0] = photo0(x, zz); return r > 150 && b0 > 150 ? 'snow' : Math.hypot(a.surf[i] - 127.5, a.surf[i + 1] - 127.5) > 55 ? 'rock' : 'land';
    }, exag, mpu,
    surface: (x, zz) => Math.max(ground(x, zz), a.sea + b.sea > 0.0005 ? 0 : -1e9),
    /** Swap in sharper satellite imagery once the player is already flying. */
    async sharpen() {
      try {
        const cv = await mosaic('photo', z + 1, mx, my, 16, 4096);
        const old = uniforms.uP0.value; uniforms.uP0.value = photoTex(cv); old.dispose();
      } catch {}
    },
    dispose() { for (const u of Object.values(uniforms)) u.value?.dispose?.(); },
  };
}

export const WORLD_GLSL = /* glsl */`
  precision highp sampler2D;
  uniform sampler2D uH0, uH1, uS0, uS1, uP0, uP1, uLit;
  const float INNER = ${INNER}.0, OUTER = ${OUTER}.0;
  float texH(sampler2D t, vec2 uv, int n) {
    vec2 p = uv * float(n) - 0.5; vec2 f = clamp(p - floor(p), 0.0, 1.0);
    ivec2 i = clamp(ivec2(floor(p)), ivec2(0), ivec2(n - 2));
    return mix(mix(texelFetch(t, i, 0).r, texelFetch(t, i + ivec2(1, 0), 0).r, f.x),
               mix(texelFetch(t, i + ivec2(0, 1), 0).r, texelFetch(t, i + ivec2(1, 1), 0).r, f.x), f.y);
  }
  float outerMix(vec2 p) { vec2 a = abs(p); return smoothstep(INNER * 0.455, INNER * 0.495, max(a.x, a.y)); }
  float groundH(vec2 p) {
    float m = outerMix(p);
    float a = m < 1.0 ? texH(uH0, p / INNER + 0.5, ${N0}) : 0.0;
    float b = m > 0.0 ? texH(uH1, p / OUTER + 0.5, ${N1}) : 0.0;
    return mix(a, b, m);
  }
`;

/** A map of the whole planet for the destination globe. */
export const worldMap = () => mosaic('photo', 3, 0.5, 0.5, 8, 2048);
