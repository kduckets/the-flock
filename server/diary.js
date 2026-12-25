// Notes who flew, for how long, and what they gained, as PLAYED lines in the server's own log. Only the owner can read that log,
// and it outlives a restart, which the free server's files do not. Flocks named flocktest… are left out.
import { createHash } from 'node:crypto';
const EVERY = 5 * 60000, LEAST = 5;

export class Diary {
  /** `points` and `miles` give a player's running figures for the round; `round` says which round that is. */
  constructor({ round, points, miles, awake, write = l => console.log(l), now = Date.now }) { Object.assign(this, { round, points, miles, awake, write, now }); this.open = new Map(); }
  #see(f, c) { return { round: this.round(f), pts: this.points(f, c), mi: this.miles(f, c) }; }
  /** Called every couple of seconds for each flock. */
  tick(f) { if (/^flocktest/i.test(f.name)) return; const seen = new Set(); for (const c of f.clients.values()) if (c.flying && !seen.has(c.pid)) { seen.add(c.pid); this.#note(f, c); } }
  #note(f, c) {
    const key = f.name + ' ' + c.pid, t = this.now(), s = this.#see(f, c); let e = this.open.get(key);
    if (!e) { this.open.set(key, { pid: c.pid, name: c.bird.name, secs: 0, pts: 0, miles: 0, t, since: t, last: s }); return; }
    if (this.awake(c)) e.secs += Math.min(10, (t - e.t) / 1000); e.t = t; e.name = c.bird.name; const same = s.round === e.last.round;
    e.pts += (s.pts || 0) - (same ? e.last.pts || 0 : 0);
    if (s.mi !== undefined) { const before = same ? e.last.mi ?? (s.mi > 8 ? s.mi : 0) : 0; e.miles += Math.max(0, s.mi - before); } else if (same) s.mi = e.last.mi; // someone back after a restart brings miles that are already written down
    e.last = s; if (t - e.since > EVERY) this.#write(e);
  }
  #write(e) { if (e.secs >= LEAST || e.pts) { this.write('PLAYED ' + JSON.stringify({ id: createHash('sha256').update(String(e.pid)).digest('hex').slice(0, 10), name: e.name, secs: Math.round(e.secs), pts: e.pts, miles: Math.round(e.miles * 10) / 10 })); e.secs = e.pts = e.miles = 0; } e.since = this.now(); }
  /** They left: count the last moments and write them down. */
  leave(f, c) { const key = f.name + ' ' + c.pid, e = this.open.get(key); if (!e || [...f.clients.values()].some(o => o !== c && o.flying && o.pid === c.pid)) return; if (c.flying) this.#note(f, c); this.#write(e); this.open.delete(key); }
  close() { for (const e of this.open.values()) this.#write(e); this.open.clear(); }
}
