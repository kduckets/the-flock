// Totals and splat logs for every flock. Saved to a file, or to Upstash Redis when configured.
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { SPOT } from '../public/js/scoring.js';
import { TEAMS } from '../public/js/battlelist.js';

const LOG = 400, PLAYERS = 300, CLAIMS = 5000, FLOCKS = 300, HATS = 300;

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
        for (const [name, f] of Object.entries(old)) { const now = this.flocks[name]; if (!now) { this.flocks[name] = f; continue; } if (now.round) { now.log = [...now.log, ...f.log].slice(0, LOG); continue; } now.round = f.round; for (const e of now.log) e.round = f.round; for (const [id, p] of Object.entries(f.players)) { const q = now.players[id]; if (!q) now.players[id] = p; else { q.total += p.total; q.drops += p.drops; if (p.crashes) q.crashes = (q.crashes || 0) + p.crashes; if (p.best && p.best.pts > (q.best?.pts || 0)) q.best = p.best; } } now.claims = { ...now.claims, ...f.claims }; now.log = [...now.log, ...f.log].slice(0, LOG); }
        for (const f of Object.values(this.flocks)) { f.claims ||= {}; for (const [pid, p] of Object.entries(f.players)) { for (const key of Object.keys(p.hits || {})) if (/^Q\d+$/.test(key)) f.claims[key] ||= { pid, name: p.name }; delete p.hits; } } // scores from before places could be claimed
        this.loaded = true; if (this.dirty) this.#later(); return;
      } catch (e) { console.warn('Scores could not be loaded, retrying:', e.message); await new Promise(r => setTimeout(r, wait).unref()); }
    }
  }
  #flock(name) { return this.flocks[name] ||= { players: {}, log: [], claims: {}, t: Date.now() }; }
  /** A new flight: everyone is back on zero and every place is up for grabs. The splat log is kept. */
  newRound(flock) { const f = this.#flock(flock); f.players = {}; f.claims = {}; f.hats = []; f.won = null; f.round = f.t = Date.now(); this.dirty = true; this.#later(); }
  /** Who won this round: { pid, name, bird, total, rows }. */
  winner(flock) { return this.flocks[flock]?.won || null; }
  setWinner(flock, won) { const f = this.#flock(flock); f.won = won; this.dirty = true; this.#later(); }
  rename(flock, pid, bird) { const p = this.flocks[flock]?.players[pid]; if (p) { p.name = bird.name; p.species = bird.species; this.dirty = true; this.#later(); } }
  round(flock) { return this.flocks[flock]?.round; }
  claims(flock) { return this.flocks[flock]?.claims || {}; }
  /** Whoever lands first owns the spot. Returns the earlier owner, or null if this player just claimed it. */
  claim(flock, pid, name, { key, spot }) {
    const c = this.#flock(flock).claims, me = { pid, name };
    if (spot) { // plain ground: compare with splats in this map square and the ones around it
      const [u, v] = spot, i = Math.floor(u / SPOT), j = Math.floor(v / SPOT);
      for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) for (const o of c[`g:${i + a},${j + b}`] || []) if (Math.hypot(o.u - u, o.v - v) < SPOT) return o;
      (c[`g:${i},${j}`] ||= []).push({ ...me, u, v });
    } else if (!key) return null; else if (Object.hasOwn(c, key)) return c[key]; else c[key] = me;
    const keys = Object.keys(c); if (keys.length > CLAIMS) delete c[keys.find(k => k.startsWith('g:')) || keys.find(k => !/^Q\d+$/.test(k)) || keys[0]]; // forget plain ground first, landmarks last
    return null;
  }
  /** Who got to each planet first. */
  planets(flock) { return Object.fromEntries(Object.entries(this.flocks[flock]?.claims || {}).filter(([k]) => k.startsWith('planet:')).map(([k, c]) => [k.slice(7), c.name])); }
  /** A hat left on a claimed spot: { x, z, hat, color, mark }. */
  hat(flock, h) { const f = this.#flock(flock), l = f.hats ||= []; l.push(h); if (l.length > HATS) l.splice(Math.max(0, l.findIndex(o => !o.mark)), 1); return h; }
  hats(flock) { return this.flocks[flock]?.hats || []; }
  add(flock, pid, bird, e) {
    const f = this.#flock(flock), p = f.players[pid] ||= { total: 0, drops: 0, best: null }; f.t = Date.now();
    p.name = bird.name; p.species = bird.species; p.total += e.pts; if (e.kind !== 'snack' && e.kind !== 'share') p.drops++; if (e.kind !== 'share' && e.pts > (p.best?.pts || 0)) p.best = { what: e.what, pts: e.pts };
    f.log.unshift({ t: Date.now(), round: f.round, pid, name: bird.name, ...e }); f.log.length = Math.min(f.log.length, LOG);
    const ids = Object.keys(f.players); if (ids.length > PLAYERS) delete f.players[ids.sort((a, b) => f.players[a].total - f.players[b].total).find(i => i !== pid)];
    const names = Object.keys(this.flocks); if (names.length > FLOCKS) delete this.flocks[names.sort((a, b) => this.flocks[a].t - this.flocks[b].t)[0]];
    this.dirty = true; this.#later(); return p.total;
  }
  /** A crash costs whatever the ground it hit is worth, but never takes anyone below zero. Returns what was lost. */
  lose(flock, pid, bird, e) {
    const f = this.#flock(flock), p = f.players[pid] ||= { total: 0, drops: 0, best: null }, lost = Math.min(p.total, e.pts); f.t = Date.now(); p.name = bird.name; p.species = bird.species; p.total -= lost; p.crashes = (p.crashes || 0) + 1;
    f.log.unshift({ t: Date.now(), round: f.round, pid, name: bird.name, ...e, pts: -lost }); f.log.length = Math.min(f.log.length, LOG); this.dirty = true; this.#later(); return { lost, total: p.total };
  }
  /** The winning team shares out everything the losers had. Returns the pot, and what each player gained or lost. */
  spoils(flock, won, lost, place) {
    const f = this.#flock(flock), of = s => { const p = f.players[s.pid] ||= { total: 0, drops: 0, best: null }; p.name = s.bird?.name || s.name; if (s.bird) p.species = s.bird.species; return p; }, pids = l => [...new Map(l.map(s => [s.pid, s])).values()];
    const W = pids(won).sort((a, b) => !!a.out - !!b.out), L = pids(lost).filter(s => !W.some(w => w.pid === s.pid)), gains = new Map(); let pot = 0; for (const s of L) { const p = of(s); pot += p.total; gains.set(s.pid, -p.total); p.total = 0; }
    W.forEach((s, i) => { const n = Math.floor(pot / W.length) + (i < pot % W.length ? 1 : 0); of(s).total += n; gains.set(s.pid, n); }); // whoever is still flying gets any odd point
    const against = l => l.length === 1 ? of(l[0]).name : `the ${TEAMS[l[0]?.team ?? 0].toLowerCase()} team`; for (const [l, other, win] of [[L, W, false], [W, L, true]]) if (other.length) for (const s of l) f.log.unshift({ t: Date.now(), round: f.round, pid: s.pid, name: of(s).name, kind: 'battle', what: against(other), won: win, base: Math.abs(gains.get(s.pid)), pts: gains.get(s.pid), place });
    f.t = Date.now(); f.log.length = Math.min(f.log.length, LOG); this.dirty = true; this.#later(); return { pot, gains };
  }
  total(flock, pid) { return this.flocks[flock]?.players[pid]?.total || 0; }
  view(flock) { const f = this.flocks[flock]; return { round: f?.round, won: f?.won ? { name: f.won.name, pid: f.won.pid } : null, players: Object.entries(f?.players || {}).map(([pid, { name, species, total, drops, best }]) => ({ pid, name, species, total, drops, best })).sort((a, b) => b.total - a.total).slice(0, 100), log: (f?.log || []).slice(0, 200) }; }
  #later() { if (this.loaded) this.timer ||= setTimeout(() => { this.timer = null; this.save(); }, 1500); }
  async save() { // never writes before the old scores are safely in memory
    if (!this.loaded || !this.dirty) return; this.dirty = false; const body = JSON.stringify(this.flocks);
    this.writing = (this.writing || Promise.resolve()).then(async () => { if (this.redis) await this.#ask(['SET', 'the-flock:scores', body]); else { await fs.mkdir(path.dirname(this.file), { recursive: true }); await fs.writeFile(this.file + '.tmp', body); await fs.rename(this.file + '.tmp', this.file); } }).catch(e => { console.warn('Scores could not be saved:', e.message); this.dirty = true; this.timer ||= setTimeout(() => { this.timer = null; this.save(); }, 10000); });
    return this.writing;
  }
}
