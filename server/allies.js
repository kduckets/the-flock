// Wingmates: two birds that matched a trick, or answered a call, share what they hit while they fly close. Hitting your wingmate breaks it off and starts a battle.
import { MEET, NEAR, ANSWER, PART, REST, move } from '../public/js/allylist.js';

const gap = (a, b) => a.last && b.last ? Math.hypot(a.last[1] - b.last[1], a.last[2] - b.last[2], a.last[3] - b.last[3]) : Infinity;

export class Allies {
  /** `cast(flock, msg)` tells everyone, `busy(flock, client)` is true for birds in a battle. Pairs go by player, not connection, so a dropout does not end one. */
  constructor(tools) { Object.assign(this, tools); }
  #up(f, pid) { return [...f.clients.values()].find(c => c.flying && c.pid === pid); }
  #pair(f, c) { return f.pairs?.find(p => p.pids.includes(c.pid)); }
  /** This bird's wingmate, if they are here. */
  mate(f, c) { const p = this.#pair(f, c); return p ? this.#up(f, p.pids.find(i => i !== c.pid)) || null : null; }
  /** The wingmate who shares in what this bird hits right now. */
  sharer(f, c) { const m = this.mate(f, c); return m && !(m.down > Date.now()) && gap(c, m) < NEAR ? m : null; }
  view(f) { const id = p => this.#up(f, p)?.id; return { pairs: (f.pairs || []).map(p => p.pids.map(id)).filter(p => p[0] && p[1]), traitors: (f.traitors || []).map(id).filter(Boolean) }; }
  tell(f) { this.cast(f, { t: 'allies', ...this.view(f) }); }
  clear(f) { f.pairs = []; f.traitors = []; for (const c of f.clients.values()) { c.offers = null; c.unlinked = 0; } }

  /** A trick or a call. If someone close by just did the same, they are wingmates. */
  signal(f, me, k) {
    const now = Date.now(), key = move(k), free = c => c.flying && !c.away && !(c.down > now) && !this.#pair(f, c) && !this.busy(f, c) && now - (c.unlinked || 0) > REST * 1000; if (f.over || !free(me)) return;
    const to = [...f.clients.values()].filter(c => c !== me && c.pid !== me.pid && free(c) && now - (c.offers?.[key] || 0) < ANSWER * 1000 && gap(c, me) < MEET).sort((a, b) => gap(a, me) - gap(b, me))[0];
    if (!to) { (me.offers ||= {})[key] = now; return; } me.offers = to.offers = null; (f.pairs ||= []).push({ pids: [to.pid, me.pid], names: [to.bird.name, me.bird.name], apart: 0 });
    this.tell(f); this.cast(f, { t: 'linked', a: to.id, b: me.id, k: key });
  }
  #end(f, p, more) { const now = Date.now(), ids = p.pids.map(i => this.#up(f, i)?.id ?? null); f.pairs = f.pairs.filter(o => o !== p); for (const i of p.pids) { const c = this.#up(f, i); if (c) { c.unlinked = now; c.offers = null; } } this.tell(f); this.cast(f, { t: 'unlinked', a: ids[0], b: ids[1], names: p.names, ...more }); }
  /** `me` hit their own wingmate. Everyone will know. */
  betray(f, me) { const p = this.#pair(f, me); if (!p) return; if (!(f.traitors ||= []).includes(me.pid)) f.traitors.push(me.pid); this.#end(f, p, { by: me.id }); }
  tick(f) {
    if (f.over) return; const now = Date.now(); for (const p of [...(f.pairs || [])]) {
      const [a, b] = p.pids.map(i => this.#up(f, i)), held = [a, b].some(c => c && (c.down > now || this.busy(f, c))); // a crash or a battle is not drifting apart
      if (held || a && b && gap(a, b) < NEAR) p.apart = 0; else if (now - (p.apart ||= now) > PART * 1000) this.#end(f, p, {});
    }
  }
}
