// The backup route for buildings: fetches a map tile, boils it down and keeps the result.
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { gzipSync } from 'node:zlib';
import { boil } from '../public/js/boil.js';
import { CITY_VERSION } from '../public/js/citylist.js';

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
