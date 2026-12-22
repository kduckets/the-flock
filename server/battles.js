// Poop battles between two birds. The server decides every hit, so everyone sees the same fight.
import crypto from 'node:crypto';
import { HITS, READY, LIMIT, RELOAD, TRUCE, LEFT, GRAB, DODGE, DODGE_REST, DROP_HIT, SIGHT, reach, airtime, loft, ROOM, CAGE_GRAB, cageTime, HURT, PERKS, PERK_EVERY, PERK_MAX, PERK_REACH } from '../public/js/battlelist.js';
import { GRAVITY } from '../public/js/scoring.js';

const nums = a => Array.isArray(a) && a.length === 3 && a.every(Number.isFinite), wait = s => new Promise(r => setTimeout(r, s * 1000));

export class Battles {
  /** `cast(flock, msg)` tells everyone, `scores` moves the points, `clock(flock)` is the flock's shared time, `won(flock, client, total)` runs after a win. */
  constructor(tools) { Object.assign(this, tools); }
  of(f, c) { return f.battles?.find(b => b.sides.some(s => s.id === c.id)) || null; }
  view(b) { return { id: b.id, at: b.at, x: b.x, y: b.y, z: b.z, sides: b.sides.map(s => ({ id: s.id, name: s.name, got: s.got, shield: s.shield || undefined, sure: s.sure || undefined })), items: b.items }; }
  side(f, c) { return this.of(f, c)?.sides.find(s => s.id === c.id); }
  list(f) { return (f.battles || []).map(b => this.view(b)); }
  reload(f, c) { return this.side(f, c)?.rapid > Date.now() ? PERKS.rapid.reload : RELOAD; }
  /** Where a bird is right now, `ahead` seconds on. */
  #at(f, c, ahead = 0) {
    const [t, x, y, z, yaw, pitch, , speed] = c.last, d = Math.min(0.6, Math.max(0, this.clock(f) - t / 1000)) + ahead, v = speed * d;
    return [x - Math.sin(yaw) * Math.cos(pitch) * v, y + Math.sin(pitch) * v, z - Math.cos(yaw) * Math.cos(pitch) * v];
  }
  /** A trick shakes off a shot, but only for its first moments and not over and over. */
  trick(c) { const now = Date.now(); if (now - (c.dodged || 0) > DODGE_REST * 1000) c.dodged = now; }

  /** A locked-on throw. Returns false if it was not allowed. */
  async fling(f, me, m) {
    const to = f.clients.get(m.to), b = this.of(f, me), now = Date.now(); if (!to?.flying || to === me || !to.last || !me.last || to.down > now || !nums(m.from) || !Number.isFinite(m.charge)) return false;
    if (b && (!b.sides.some(s => s.id === to.id) || this.clock(f) < b.at + READY - 0.3)) return false;
    if (Math.hypot(m.from[0] - me.last[1], m.from[1] - me.last[2], m.from[2] - me.last[3]) > 160) return false;
    const charge = Math.min(1, Math.max(0, m.charge)), p = this.#at(f, to), dist = Math.hypot(p[0] - m.from[0], p[1] - m.from[1], p[2] - m.from[2]); if (!b && dist > SIGHT + 80) return false; if (b) return this.#duel(f, b, me, to, m, charge, dist);
    const time = airtime(dist, charge), far = reach(charge) + 10, short = dist > far, aim = short ? m.from.map((v, i) => v + (p[i] - v) * far / dist) : this.#at(f, to, time), place = f.place;
    me.truce = 0; this.cast(f, { t: 'fling', id: me.id, to: to.id, from: m.from, aim, time, loft: loft(dist, charge), short: short || undefined });
    wait(time).then(() => {
      if (short || f.place !== place || !to.flying || !me.flying || to.down > Date.now()) return; const q = this.#at(f, to);
      if (Math.hypot(q[0] - aim[0], q[1] - aim[1], q[2] - aim[2]) > GRAB || Date.now() - (to.dodged || 0) < DODGE * 1000) return this.cast(f, { t: 'missed', id: me.id, to: to.id });
      this.hit(f, me, to, 'fling', m.floor);
    });
    return true;
  }
  /** A shot between the two in the cage. */
  #duel(f, b, me, to, m, charge, dist) {
    const mine = this.side(f, me), sure = !!mine.sure, time = cageTime(dist, charge), aim = this.#at(f, to, time), grab = CAGE_GRAB[0] + (CAGE_GRAB[1] - CAGE_GRAB[0]) * charge; mine.sure = false;
    this.cast(f, { t: 'fling', id: me.id, to: to.id, from: m.from, aim, time, loft: 1 + dist * 0.04, big: charge > 0.8 || undefined, sure: sure || undefined });
    wait(time).then(() => {
      if (!f.battles?.includes(b) || !to.flying || !me.flying) return; const q = this.#at(f, to);
      if (!sure && (Math.hypot(q[0] - aim[0], q[1] - aim[1], q[2] - aim[2]) > grab || Date.now() - (to.dodged || 0) < DODGE * 1000)) return this.cast(f, { t: 'missed', id: me.id, to: to.id });
      this.hit(f, me, to, 'fling');
    }); return true;
  }
  /** A fighter reached something floating in the cage. */
  grab(f, c, id) {
    const b = this.of(f, c), s = this.side(f, c), i = b?.items.findIndex(q => q.id === id); if (!s || !(i >= 0) || !c.last) return; const it = b.items[i], p = this.#at(f, c); if (Math.hypot(p[0] - it.x, p[1] - it.y, p[2] - it.z) > PERK_REACH + 45) return;
    b.items.splice(i, 1); s[it.kind] = it.kind === 'rapid' ? Date.now() + PERKS.rapid.secs * 1000 : true; if (it.kind === 'rapid') this.ready(c); this.cast(f, { t: 'grabbed', id: c.id, item: id, kind: it.kind, battle: this.view(b) });
  }
  #float(f, b) { const now = this.clock(f); if (now < (b.next ||= b.at + READY + PERK_EVERY) || b.items.length >= PERK_MAX) return; b.next = now + PERK_EVERY; this.#add(b); this.cast(f, { t: 'float', battle: this.view(b) }); }
  #add(b) {
    const kinds = Object.keys(PERKS).filter(k => k !== b.lastKind), kind = b.lastKind = kinds[crypto.randomInt(kinds.length)], a = Math.random() * 6.283, r = ROOM * (0.15 + Math.random() * 0.5); b.items.push({ id: crypto.randomInt(1e9), kind, x: b.x + Math.cos(a) * r, y: b.y + (Math.random() - 0.5) * ROOM * 0.5, z: b.z + Math.sin(a) * r });
  }
  /** Follow an unguided one down, in case a fighting bird is in the way. Resolves true if it hit one. */
  async fall(f, me, from, vel, time) {
    const place = f.place, t0 = Date.now(); for (let t = 0; t < time;) {
      await wait(Math.min(0.04, time - t)); t = Math.min(time, (Date.now() - t0) / 1000); if (f.place !== place || !f.battles?.length) continue;
      const x = from[0] + vel[0] * t, y = from[1] + vel[1] * t - GRAVITY * t * t / 2, z = from[2] + vel[2] * t; if (t < 0.12) continue;
      for (const b of f.battles) for (const s of b.sides) { const c = f.clients.get(s.id); if (!c?.last || c === me || !this.#counts(f, b, me)) continue; const p = this.#at(f, c); if (Math.hypot(p[0] - x, p[1] - y, p[2] - z) < DROP_HIT) { this.hit(f, me, c, 'drop'); return true; } }
    }
    return false;
  }
  #counts(f, b, me) { const mine = this.of(f, me); return this.clock(f) >= b.at + READY && (!mine || mine === b); } // the other fighter, or anyone outside
  hit(f, me, to, via, floor) {
    const b = this.of(f, to), now = Date.now(), say = more => this.cast(f, { t: 'struck', id: me.id, to: to.id, via, ...more });
    if (b) {
      if (!this.#counts(f, b, me) || now - (to.hurt || 0) < HURT * 1000) return say(); to.hurt = now; const s = b.sides.find(s => s.id === to.id); if (s.shield) { s.shield = false; return say({ blocked: true, battle: this.view(b) }); } s.got++; say({ battle: this.view(b) });
      if (s.got >= HITS) this.finish(f, b, b.sides.find(o => o !== s)); return;
    }
    if (this.of(f, me) || via !== 'fling') return say(); // caught by a stray one from someone else's fight
    if (to.truce > now || to.away || me.away) return say({ truce: true });
    const [, x, y, z] = to.last, low = Number.isFinite(floor) ? Math.min(y + 500, floor + ROOM + 6) : y; // the cage hangs clear of hills and rooftops
    const n = { id: crypto.randomInt(1e9), at: this.clock(f), x, y: Math.max(y, low), z, items: [], sides: [me, to].map(c => ({ id: c.id, pid: c.pid, name: c.bird.name, got: c === to ? 1 : 0, gone: 0 })) };
    this.#add(n); this.#add(n); (f.battles ||= []).push(n); me.hurt = to.hurt = 0; for (const c of [me, to]) this.ready(c); say(); this.cast(f, { t: 'battle', battle: this.view(n) });
  }
  /** `winner` is a side, or null when nobody won. */
  finish(f, b, winner, how = 'hits') {
    f.battles = f.battles.filter(o => o !== b); const until = Date.now() + TRUCE * 1000; for (const s of b.sides) { const c = f.clients.get(s.id); if (c) { c.truce = until; this.ready(c); } }
    if (!winner) return this.cast(f, { t: 'battleover', id: b.id, how }); const loser = b.sides.find(s => s !== winner), who = f.clients.get(winner.id);
    const { pts, total } = this.scores.steal(f.name, winner, loser, who?.where || f.place.name, who?.bird, f.clients.get(loser.id)?.bird);
    this.cast(f, { t: 'battleover', id: b.id, how, pts, winner: { id: winner.id, name: winner.name, total }, loser: { id: loser.id, name: loser.name, total: this.scores.total(f.name, loser.pid) } }); if (who) this.won(f, who, total);
  }
  /** A fighter's tab was hidden, or their connection dropped (or came back). */
  gone(f, c, on) { const s = this.of(f, c)?.sides.find(s => s.id === c.id); if (s) s.gone = on ? s.gone || Date.now() : 0; }
  /** The same player is back on a new connection: put them back in their cage. */
  back(f, c) { for (const b of f.battles || []) { const s = b.sides.find(s => s.pid === c.pid && s.gone && !f.clients.get(s.id)?.flying); if (s) { s.id = c.id; s.gone = 0; this.cast(f, { t: 'battle', battle: this.view(b), again: true }); return; } } }
  tick(f) {
    const now = Date.now(); for (const b of [...(f.battles || [])]) {
      const out = b.sides.filter(s => s.gone && now - s.gone > LEFT * 1000);
      if (out.length) this.finish(f, b, out.length > 1 ? null : b.sides.find(s => s !== out[0]), 'left'); else if (this.clock(f) > b.at + READY + LIMIT) this.finish(f, b, null, 'time'); else this.#float(f, b);
    }
  }
}
