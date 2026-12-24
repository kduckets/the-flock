// Boils a map tile down to its buildings: Int16 numbers, [rings, height, base, colour, ...ring lengths, ...x, y] for each.
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { gzipSync } from 'node:zlib';
import { mercX, mercY, metres } from '../public/js/geo.js';
import { CITY_ZOOM, CITY_VERSION, MODELS, apart } from '../public/js/citylist.js';

const NAMES = { white: 'f2f0ea', black: '2a2b2e', grey: '8d8f91', gray: '8d8f91', lightgrey: 'c9cbcc', lightgray: 'c9cbcc', darkgrey: '6b6e71', darkgray: '6b6e71', silver: 'b9bdc1', beige: 'e3dbc0', tan: 'c9ab82', brown: '7c5237', maroon: '6e2b28', red: '9c4236', darkred: '7a2d26', brick: '9a5140', yellow: 'd9bd62', gold: 'c9a244', orange: 'c4783c', green: '5f7f62', darkgreen: '3f5d47', olive: '7d7a4c', blue: '4f76a0', lightblue: '9dbbd0', navy: '33445f', teal: '4b7f80', pink: 'd3a5a0', cream: 'ece2c6', ivory: 'eee8d5' };
const colour = c => { if (!c) return 0; let h = NAMES[String(c).toLowerCase()] || (/^#[0-9a-f]{6}$/i.test(c) ? c.slice(1) : /^#[0-9a-f]{3}$/i.test(c) ? [...c.slice(1)].map(x => x + x).join('') : null); if (!h) return 0; const n = parseInt(h, 16); return ((n >> 19 & 31) << 10 | (n >> 11 & 31) << 5 | (n >> 3 & 31)) || 1; }; // 5 bits each
const area = r => { let a = 0; for (let i = 0, j = r.length - 1; i < r.length; j = i++) a += r[j].x * r[i].y - r[i].x * r[j].y; return a / 2; };
const tidy = r => { // drop repeated points and ones on a straight line
  const p = r.slice(0, r[0].x === r[r.length - 1].x && r[0].y === r[r.length - 1].y ? -1 : undefined); for (let i = 0; i < p.length && p.length > 3;) { const a = p[(i + p.length - 1) % p.length], b = p[i], c = p[(i + 1) % p.length], l = Math.hypot(c.x - a.x, c.y - a.y); if (l > 0 && Math.abs((b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x)) / l < 0.6 && (b.x - a.x) * (c.x - b.x) + (b.y - a.y) * (c.y - b.y) >= 0) p.splice(i, 1); else i++; } return p;
};

export function boil(tile, x, y) {
  const l = tile?.layers.building; if (!l) return new Int16Array(0); const out = [], E = l.extent, n = 2 ** CITY_ZOOM, holes = MODELS.map(m => { const k = E / (metres(m.lat, 12) * 384); const a = (m.az || 0) * Math.PI / 180, on = (m.ahead || 0) * k; return { x: (mercX(m.lon) * n - x) * E + Math.sin(a) * on, z: (mercY(m.lat) * n - y) * E - Math.cos(a) * on, r: m.clear * k, az: m.az, half: m.half && m.half * k }; });
  for (let i = 0; i < l.length; i++) {
    const f = l.feature(i), p = f.properties; if (f.type !== 3 || p.hide_3d) continue; const top = Math.min(900, Number(p.render_height) || 5), base = Math.max(0, Number(p.render_min_height) || 0); if (top - base < 1) continue; const polys = [];
    for (const r of f.loadGeometry()) { if (r.length < 4) continue; const a = area(r); if (Math.abs(a) < 30) continue; const t = tidy(r); if (t.length < 3) continue; if (a > 0) polys.push([t]); else polys[polys.length - 1]?.push(t); }
    for (const rings of polys) {
      let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (const q of rings[0]) { x0 = Math.min(x0, q.x); x1 = Math.max(x1, q.x); y0 = Math.min(y0, q.y); y1 = Math.max(y1, q.y); } const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, cut = x0 < -60 || y0 < -60 || x1 > E + 60 || y1 > E + 60;
      if (!cut && (cx < 0 || cy < 0 || cx >= E || cy >= E)) continue; // the neighbouring tile has it whole
      if (holes.some(h => apart(h, cx, cy) < h.r)) continue;
      out.push(rings.length, Math.round(top * 10), Math.round(base * 10), colour(p.colour), ...rings.map(r => r.length)); for (const r of rings) for (const q of r) out.push(Math.round(q.x), Math.round(q.y));
    }
  }
  return Int16Array.from(out);
}

export class City {
  constructor(targets, cache) { this.targets = targets; this.dir = path.join(cache, 'city'); this.jobs = new Map(); }
  /** Gzipped buildings for one tile. */
  get(x, y) {
    const key = `${x}-${y}`; let job = this.jobs.get(key); if (job) return job;
    job = (async () => {
      const file = path.join(this.dir, `${key}.v${CITY_VERSION}.gz`); try { return await fs.readFile(file); } catch {}
      const b = boil(await this.targets.tile(x, y), x, y), z = gzipSync(Buffer.from(b.buffer, b.byteOffset, b.byteLength)); await fs.mkdir(this.dir, { recursive: true }); const tmp = `${file}.${process.pid}.tmp`; await fs.writeFile(tmp, z).then(() => fs.rename(tmp, file)).catch(() => {}); return z;
    })().finally(() => this.jobs.delete(key)); this.jobs.set(key, job); return job;
  }
}
