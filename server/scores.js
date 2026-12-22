// Totals and splat logs for every flock. Saved to a file, or to Upstash Redis when configured.
import { promises as fs } from 'node:fs';
import path from 'node:path';

const LOG = 400, PLAYERS = 300, FLOCKS = 300;

export class Scores {
  constructor(dir, env = process.env) {
    this.file = path.join(dir, 'scores.json'); this.redis = env.UPSTASH_REDIS_REST_URL && env.UPSTASH_REDIS_REST_TOKEN ? { url: env.UPSTASH_REDIS_REST_URL.replace(/\/$/, ''), token: env.UPSTASH_REDIS_REST_TOKEN } : null;
    this.flocks = {}; this.ready = this.#load();
  }
  async #ask(cmd) { const r = await fetch(this.redis.url, { method: 'POST', headers: { Authorization: `Bearer ${this.redis.token}`, 'Content-Type': 'application/json' }, body: JSON.stringify(cmd), signal: AbortSignal.timeout(8000) }); if (!r.ok) throw new Error(`Redis ${r.status}`); return (await r.json()).result; }
  async #load() {
    for (let wait = 1000; ; wait = Math.min(wait * 2, 60000)) {
      try {
        let raw; if (this.redis) raw = await this.#ask(['GET', 'the-flock:scores']); else { try { raw = await fs.readFile(this.file, 'utf8'); } catch (e) { if (e.code !== 'ENOENT') throw e; } }
        const old = raw ? JSON.parse(raw) : {}; // merge, in case someone scored while this was loading
        for (const [name, f] of Object.entries(old)) { const now = this.flocks[name]; if (!now) { this.flocks[name] = f; continue; } for (const [id, p] of Object.entries(f.players)) { const q = now.players[id]; if (!q) now.players[id] = p; else { q.total += p.total; q.drops += p.drops; if (p.best && p.best.pts > (q.best?.pts || 0)) q.best = p.best; Object.assign(q.hits, p.hits); } } now.log = [...now.log, ...f.log].slice(0, LOG); }
        this.loaded = true; if (this.dirty) this.#later(); return;
      } catch (e) { console.warn('Scores could not be loaded, retrying:', e.message); await new Promise(r => setTimeout(r, wait).unref()); }
    }
  }
  #flock(name) { return this.flocks[name] ||= { players: {}, log: [], t: Date.now() }; }
  seen(flock, pid, key) { return !!this.flocks[flock]?.players[pid]?.hits[key]; }
  add(flock, pid, bird, e) {
    const f = this.#flock(flock), p = f.players[pid] ||= { total: 0, drops: 0, best: null, hits: {} }; f.t = Date.now();
    p.name = bird.name; p.species = bird.species; p.total += e.pts; p.drops++; if (!p.best || e.pts > p.best.pts) p.best = { what: e.what, pts: e.pts };
    if (e.key && !e.key.startsWith('ground:')) p.hits[e.key] = 1; const keys = Object.keys(p.hits); if (keys.length > 500) delete p.hits[keys[0]];
    const { key, ...entry } = e; f.log.unshift({ t: Date.now(), pid, name: bird.name, ...entry }); f.log.length = Math.min(f.log.length, LOG);
    const ids = Object.keys(f.players); if (ids.length > PLAYERS) delete f.players[ids.sort((a, b) => f.players[a].total - f.players[b].total).find(i => i !== pid)];
    const names = Object.keys(this.flocks); if (names.length > FLOCKS) delete this.flocks[names.sort((a, b) => this.flocks[a].t - this.flocks[b].t)[0]];
    this.dirty = true; this.#later(); return p.total;
  }
  total(flock, pid) { return this.flocks[flock]?.players[pid]?.total || 0; }
  view(flock) { const f = this.flocks[flock]; return { players: Object.entries(f?.players || {}).map(([pid, { name, species, total, drops, best }]) => ({ pid, name, species, total, drops, best })).sort((a, b) => b.total - a.total).slice(0, 100), log: (f?.log || []).slice(0, 200) }; }
  #later() { if (this.loaded) this.timer ||= setTimeout(() => { this.timer = null; this.save(); }, 1500); }
  async save() { // never writes before the old scores are safely in memory
    if (!this.loaded || !this.dirty) return; this.dirty = false; const body = JSON.stringify(this.flocks);
    this.writing = (this.writing || Promise.resolve()).then(async () => { if (this.redis) await this.#ask(['SET', 'the-flock:scores', body]); else { await fs.mkdir(path.dirname(this.file), { recursive: true }); await fs.writeFile(this.file + '.tmp', body); await fs.rename(this.file + '.tmp', this.file); } }).catch(e => { console.warn('Scores could not be saved:', e.message); this.dirty = true; this.timer ||= setTimeout(() => { this.timer = null; this.save(); }, 10000); });
    return this.writing;
  }
}
