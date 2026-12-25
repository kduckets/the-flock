// Fetches one tile of buildings and turns it into two meshes (tall, and everything else) plus a grid of roof heights.
import earcut from '/vendor/three/src/extras/lib/earcut.js';
import { VectorTile } from '/vendor/vector-tile/index.js';
import { PbfReader } from '/vendor/pbf/index.js';
import { boil } from './boil.js';
import { either } from './sources.js';
export const GRID = 256;
const STONE = [[196, 182, 156], [178, 172, 160], [150, 156, 162], [116, 138, 156], [206, 198, 180], [134, 120, 104]];
const hash = (a, b) => { let h = (a * 374761393 + b * 668265263) | 0; h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967296; };

class Mesh {
  constructor() { this.p = []; this.n = []; this.c = []; this.w = []; this.i = []; this.count = 0; }
  v(x, y, z, nx, ny, nz, c, seed, along, up) { this.p.push(x, y, z); this.n.push(nx * 127, ny * 127, nz * 127, this.plain ? 127 : 0); this.c.push(c[0], c[1], c[2], seed); this.w.push(along, up); return this.count++; }
  done() { return this.count ? { p: new Float32Array(this.p), n: new Int8Array(this.n), c: new Uint8Array(this.c), w: new Uint16Array(this.w), i: new Uint32Array(this.i) } : null; }
}

function build(d, { size, V, ground, G, mpu, tallFrom, style }) {
  const S = size / 4096, tall = new Mesh(), low = new Mesh(), roof = new Float32Array(GRID * GRID).fill(-1e9), cell = size / GRID; let top = 0, built = 0;
  for (let o = 0; o < d.length;) { const nr = d[o], l0 = d[o + 4]; let n = 0; for (let i = 0; i < nr; i++) n += d[o + 4 + i]; const p = o + 4 + nr; let a = 0; for (let i = 0, j = l0 - 1; i < l0; j = i++) a += d[p + j * 2] * d[p + i * 2 + 1] - d[p + i * 2] * d[p + j * 2 + 1]; built += Math.abs(a) / 2; o = p + n * 2; } const dense = built / 4096 ** 2; // how built-up it is, to guess heights the map does not know
  const land = (x, z) => { const u = Math.min(G - 1.001, Math.max(0, x / size * (G - 1))), v = Math.min(G - 1.001, Math.max(0, z / size * (G - 1))), i = u | 0, j = v | 0, f = u - i, g = v - j, k = j * G + i; return (ground[k] * (1 - f) + ground[k + 1] * f) * (1 - g) + (ground[k + G] * (1 - f) + ground[k + G + 1] * f) * g; };
  for (let o = 0; o < d.length;) {
    const nr = d[o++]; let H = d[o++]; const B = d[o++], col = d[o++], len = []; for (let i = 0; i < nr; i++) len.push(d[o++]); const pts = []; let n = 0; for (const l of len) n += l; for (let i = 0; i < n; i++) pts.push(d[o++] * S, d[o++] * S);
    let g = 1e9, cx = 0, cz = 0; let gm = 0, ar = 0; for (let i = 0, j = len[0] - 1; i < len[0]; j = i++) { const q = land(pts[i * 2], pts[i * 2 + 1]); g = Math.min(g, q); gm = Math.max(gm, q); ar += pts[j * 2] * pts[i * 2 + 1] - pts[i * 2] * pts[j * 2 + 1]; cx += pts[i * 2]; cz += pts[i * 2 + 1]; } g = Math.max(g, 0); cx = Math.round(cx / len[0] / S); cz = Math.round(cz / len[0] / S);
    const r = hash(cx, cz), r2 = hash(cz, cx + 7), m2 = Math.abs(ar) / 2 * mpu * mpu, pal = H > 450 ? STONE : style.wall, pick = pal[(r * pal.length) | 0]; let c = col ? [(col >> 10 & 31) * 8.2, (col >> 5 & 31) * 8.2, (col & 31) * 8.2] : pick; if (col) c = c.map((v, i) => v * 0.8 + pick[i] * 0.2); const b = 0.9 + r2 * 0.2; c = c.map(v => Math.min(235, Math.max(38, v * b)));
    if (H === 50 && !B) H = Math.round((dense > 0.22 && m2 > 90 ? 10 + 16 * r2 * r2 + 6 * r : 4.5 + 3.5 * r) * 10);
    const seed = 1 + r * 254 | 0, M = H >= tallFrom * 10 ? tall : low, y1 = Math.max(g + H / 10 * V, B ? 0 : gm + H / 20 * V), y0 = B ? g + B / 10 * V : g - 2.5, u0 = B; top = Math.max(top, y1); let at = 0;
    for (const l of len) { for (let i = 0; i < l; i++) { const a = at + i, q = at + (i + 1) % l, x0 = pts[a * 2], z0 = pts[a * 2 + 1], x1 = pts[q * 2], z1 = pts[q * 2 + 1], dx = x1 - x0, dz = z1 - z0, L = Math.hypot(dx, dz); if (L < 1e-3) continue; const nx = dz / L, nz = -dx / L, w = Math.min(6000, L * mpu * 5), v = [M.v(x0, y0, z0, nx, 0, nz, c, seed, 6400 - w, u0), M.v(x1, y0, z1, nx, 0, nz, c, seed, 6400 + w, u0), M.v(x1, y1, z1, nx, 0, nz, c, seed, 6400 + w, H), M.v(x0, y1, z0, nx, 0, nz, c, seed, 6400 - w, H)]; M.i.push(v[0], v[2], v[1], v[0], v[3], v[2]); } at += l; }
    if (style.pitched && nr === 1 && len[0] === 4 && !B && H < 120 && m2 < 420 && dense < 0.32) { // a little house: gable ends and a sloping roof
      const P = i => [pts[(i % 4) * 2], pts[(i % 4) * 2 + 1]], D = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]), k = D(P(0), P(1)) < D(P(1), P(2)) ? 0 : 1, [a, b, e, f] = [P(k), P(k + 1), P(k + 2), P(k + 3)], w = D(a, b), rise = Math.min(4.5 / mpu, w * 0.42) * V * mpu, m1 = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], m2_ = [(e[0] + f[0]) / 2, (e[1] + f[1]) / 2], yr = y1 + rise, tint = (style.roof || [92, 86, 84]).map(v => v * (0.75 + r2 * 0.5)); M.plain = true;
      const face = (ps, c) => { const [p, q, r] = ps, ux = q[0] - p[0], uy = q[1] - p[1], uz = q[2] - p[2], vx = r[0] - p[0], vy = r[1] - p[1], vz = r[2] - p[2]; let n = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx]; const mid = [(a[0] + e[0]) / 2, y1, (a[1] + e[1]) / 2], out = n[0] * (p[0] - mid[0]) + n[1] * 0.5 + n[2] * (p[2] - mid[2]) < 0; const l = Math.hypot(...n) || 1; n = n.map(x => x / l * (out ? -1 : 1)); const v = ps.map(s => M.v(s[0], s[1], s[2], ...n, c, seed, 6400, H)); for (let i = 1; i + 1 < v.length; i++) out ? M.i.push(v[0], v[i + 1], v[i]) : M.i.push(v[0], v[i], v[i + 1]); };
      face([[a[0], y1, a[1]], [b[0], y1, b[1]], [m1[0], yr, m1[1]]], c); face([[e[0], y1, e[1]], [f[0], y1, f[1]], [m2_[0], yr, m2_[1]]], c); face([[b[0], y1, b[1]], [e[0], y1, e[1]], [m2_[0], yr, m2_[1]], [m1[0], yr, m1[1]]], tint); face([[f[0], y1, f[1]], [a[0], y1, a[1]], [m1[0], yr, m1[1]], [m2_[0], yr, m2_[1]]], tint); M.plain = false;
    } else {
    const holes = []; let s = 0; for (let i = 1; i < len.length; i++) holes.push(s += len[i - 1]); const tri = earcut(pts, holes.length ? holes : null, 2), first = M.count, t = 0.62 + r2 * 0.3, rc = style.roof && H < 200 ? style.roof.map(v => Math.min(240, v * (0.85 + r2 * 0.3))) : r2 > 0.8 ? [196, 194, 188] : [128 * t + c[0] * 0.3, 126 * t + c[1] * 0.3, 124 * t + c[2] * 0.3]; for (let i = 0; i < n; i++) M.v(pts[i * 2], y1, pts[i * 2 + 1], 0, 1, 0, rc, seed, 0, H);
    for (let i = 0; i < tri.length; i += 3) { const [p, q, u] = [tri[i], tri[i + 1], tri[i + 2]], up = (pts[q * 2 + 1] - pts[p * 2 + 1]) * (pts[u * 2] - pts[p * 2]) - (pts[q * 2] - pts[p * 2]) * (pts[u * 2 + 1] - pts[p * 2 + 1]); up > 0 ? M.i.push(first + p, first + q, first + u) : M.i.push(first + p, first + u, first + q); }
    }
    // roof heights, one scan line at a time
    let zmin = 1e9, zmax = -1e9; for (let i = 0; i < len[0]; i++) { zmin = Math.min(zmin, pts[i * 2 + 1]); zmax = Math.max(zmax, pts[i * 2 + 1]); }
    for (let j = Math.max(0, Math.floor(zmin / cell)); j <= Math.min(GRID - 1, Math.floor(zmax / cell)); j++) { const z = (j + 0.5) * cell, xs = []; let k = 0; for (const l of len) { for (let i = 0; i < l; i++) { const a = k + i, q = k + (i + 1) % l, za = pts[a * 2 + 1], zb = pts[q * 2 + 1]; if (za > z !== zb > z) xs.push(pts[a * 2] + (z - za) / (zb - za) * (pts[q * 2] - pts[a * 2])); } k += l; } xs.sort((a, b) => a - b); for (let e = 0; e + 1 < xs.length; e += 2) for (let i = Math.max(0, Math.round(xs[e] / cell)); i < Math.min(GRID, Math.round(xs[e + 1] / cell)); i++) { const k = j * GRID + i; if (roof[k] < y1) roof[k] = y1; } }
  }
  return { tall: tall.done(), low: low.done(), roof, top };
}

let source; const planet = () => source ||= fetch('https://tiles.openfreemap.org/planet').then(r => { if (!r.ok) throw new Error('map ' + r.status); return r.json(); }).then(j => j.tiles[0]).catch(e => { source = null; throw e; });
async function direct({ x, y }, signal) {
  const r = await fetch((await planet()).replace('{z}', 14).replace('{x}', x).replace('{y}', y), { signal }); if (r.status === 404 || r.status === 204) return new Int16Array(0); if (!r.ok) throw new Error('map ' + r.status);
  const b = new Uint8Array(await r.arrayBuffer()); return b.length ? boil(new VectorTile(new PbfReader(b)), x, y) : new Int16Array(0);
}
const backup = async m => { const r = await fetch(m.url); if (!r.ok) throw new Error('buildings ' + r.status); return new Int16Array(await r.arrayBuffer()); };
onmessage = async ({ data: m }) => {
  try {
    const out = build(await either('city', s => direct(m, s), () => backup(m)), m), move = [out.roof.buffer]; for (const k of ['tall', 'low']) if (out[k]) for (const a of Object.values(out[k])) move.push(a.buffer); postMessage({ key: m.key, out }, move);
  } catch (e) { postMessage({ key: m.key, err: e.message }); }
};
