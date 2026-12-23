// Poop battles: one on one, or (if whoever started the game chose it) the whole flock in one cage, red against blue, until one side has nobody left. The server decides every hit, so everyone sees the same fight.
import crypto from 'node:crypto';
import { HITS, READY, LIMIT, RELOAD, TRUCE, LEFT, GRAB, DODGE, DODGE_REST, DROP_HIT, SIGHT, reach, airtime, loft, room, RALLY, HALF, TALL, span, wall, shotSpeed, shotSize, HURT, PERKS, PERK_EVERY, PERK_MAX, PERK_REACH } from '../public/js/battlelist.js';
import { GRAVITY } from '../public/js/scoring.js';

const nums = a => Array.isArray(a) && a.length === 3 && a.every(Number.isFinite), wait = s => new Promise(r => setTimeout(r, s * 1000));

export class Battles {
  /** `cast(flock, msg)` tells everyone, `scores` moves the points, `clock(flock)` is the flock's shared time, `won(flock, client, total)` runs after a win. */
  constructor(tools) { Object.assign(this, tools); }
  /** The match this bird is still fighting in. */
  of(f, c) { return f.battles?.find(b => b.sides.some(s => s.id === c.id && !s.out)) || null; }
  view(b) { return { id: b.id, at: b.at, x: b.x, y: b.y, z: b.z, r: b.r, sides: b.sides.map(s => ({ id: s.id, name: s.name, team: s.team, got: s.got, out: s.out || undefined, shield: s.shield || undefined, sure: s.sure || undefined })), items: b.items }; }
  side(f, c) { return this.of(f, c)?.sides.find(s => s.id === c.id); }
  list(f) { return (f.battles || []).map(b => this.view(b)); }
  reload(f, c) { return this.side(f, c)?.rapid > Date.now() ? PERKS.rapid.reload : RELOAD; }
  /** Where a bird is right now, `ahead` seconds on. */
  #at(f, c, ahead = 0) {
    if (c.was && this.of(f, c)) { // dodging: carry on the way it was going
      const [t, ...p] = c.last, dt = (t - c.was[0]) / 1000, on = Math.min(0.3, Math.max(0, this.clock(f) - t / 1000)), v = [0, 1, 2].map(i => dt > 0.01 && dt < 0.5 ? (p[i] - c.was[i + 1]) / dt : 0); return [0, 1, 2].map(i => p[i] + (Math.hypot(...v) < 140 ? v[i] * on : 0)); }
    const [t, x, y, z, yaw, pitch, , speed] = c.last, d = Math.min(0.6, Math.max(0, this.clock(f) - t / 1000)) + ahead, v = speed * d;
    return [x - Math.sin(yaw) * Math.cos(pitch) * v, y + Math.sin(pitch) * v, z - Math.cos(yaw) * Math.cos(pitch) * v];
  }
  /** A trick shakes off a shot, but only for its first moments and not over and over. */
  trick(c) { const now = Date.now(); if (now - (c.dodged || 0) > DODGE_REST * 1000) c.dodged = now; }

  /** A locked-on throw. Returns false if it was not allowed. */
  async fling(f, me, m) {
    const b = this.of(f, me); if (b) return this.#shoot(f, b, me, m); const to = f.clients.get(m.to), now = Date.now(); if (!to?.flying || to === me || !to.last || !me.last || to.down > now || !nums(m.from) || !Number.isFinite(m.charge)) return false;
    if (this.of(f, to) && !this.#counts(f, this.of(f, to), me, this.side(f, to))) return false;
    if (Math.hypot(m.from[0] - me.last[1], m.from[1] - me.last[2], m.from[2] - me.last[3]) > 160) return false;
    const charge = Math.min(1, Math.max(0, m.charge)), p = this.#at(f, to), dist = Math.hypot(p[0] - m.from[0], p[1] - m.from[1], p[2] - m.from[2]); if (dist > SIGHT + 80 || this.allies.mate(f, me) === to && (charge < 0.95 || this.of(f, to))) return false; // turning on a wingmate takes a full throw, so it is never an accident
    const time = airtime(dist, charge), far = reach(charge) + 10, short = dist > far, aim = short ? m.from.map((v, i) => v + (p[i] - v) * far / dist) : this.#at(f, to, time), place = f.place;
    me.truce = 0; this.cast(f, { t: 'fling', id: me.id, to: to.id, from: m.from, aim, time, loft: loft(dist, charge), short: short || undefined });
    wait(time).then(() => {
      if (short || f.place !== place || !to.flying || !me.flying || to.down > Date.now()) return; const q = this.#at(f, to);
      if (Math.hypot(q[0] - aim[0], q[1] - aim[1], q[2] - aim[2]) > GRAB || Date.now() - (to.dodged || 0) < DODGE * 1000) return this.cast(f, { t: 'missed', id: me.id, to: to.id });
      this.hit(f, me, to, 'fling', m.floor);
    });
    return true;
  }
  /** A shot in the cage: straight across from where the bird is. Whoever is in its way when it reaches the far wall is hit. */
  #shoot(f, b, me, m) {
    const mine = this.side(f, me); if (this.clock(f) < b.at + READY - 0.3 || !me.last || !nums(m.from) || !Number.isFinite(m.charge)) return false;
    const now = this.#at(f, me), from = Math.hypot(...m.from.map((v, i) => v - now[i])) < 45 ? m.from : now, w = wall(b, mine.team), far = (from[0] - b.x) * w.x + (from[2] - b.z) * w.z + HALF; if (far < 20) return false;
    const charge = Math.min(1, Math.max(0, m.charge)), huge = !!mine.sure, aim = [from[0] - w.x * far, from[1], from[2] - w.z * far], time = far / shotSpeed(charge), n = crypto.randomInt(1e9); mine.sure = false;
    this.cast(f, { t: 'fling', id: me.id, from, aim, time, straight: n, size: shotSize(charge, huge) });
    wait(time).then(() => {
      if (!f.battles?.includes(b) || !me.flying) return; let best = shotSize(charge, huge), hit = null;
      for (const s of b.sides) { const c = f.clients.get(s.id); if (s.out || s.team === mine.team || !c?.flying || !c.last) continue; const p = this.#at(f, c), d = Math.hypot((p[0] - aim[0]) * w.z - (p[2] - aim[2]) * w.x, p[1] - aim[1]); if (d < best) { best = d; hit = c; } }
      if (hit) return this.hit(f, me, hit, 'fling', undefined, n);
      const beef = b.items.find(q => q.kind === 'rapid' && Math.hypot((q.x - aim[0]) * w.z - (q.z - aim[2]) * w.x, q.y - aim[1]) < shotSize(charge, huge) + 4 && Math.hypot((q.x - aim[0]) * w.x + (q.z - aim[2]) * w.z) < 5); if (beef && !mine.out) this.#take(f, b, me, beef); // shot down from across the cage
    }); return true;
  }
  /** A fighter reached something floating in the cage. */
  grab(f, c, id) {
    const b = this.of(f, c), s = this.side(f, c), i = b?.items.findIndex(q => q.id === id); if (!s || !(i >= 0) || !c.last) return; const it = b.items[i], p = this.#at(f, c); if (Math.hypot(p[0] - it.x, p[1] - it.y, p[2] - it.z) > PERK_REACH + 45) return;
    this.#take(f, b, c, it);
  }
  #take(f, b, c, it) {
    const s = this.side(f, c); b.items.splice(b.items.indexOf(it), 1); s[it.kind] = it.kind === 'rapid' ? Date.now() + PERKS.rapid.secs * 1000 : true; if (it.kind === 'rapid') this.ready(c); this.cast(f, { t: 'grabbed', id: c.id, item: it.id, kind: it.kind, battle: this.view(b) });
  }
  #float(f, b) { const now = this.clock(f); if (now < (b.next ||= b.at + READY + PERK_EVERY) || b.items.length >= PERK_MAX + b.sides.length / 3) return; b.next = now + Math.max(2, PERK_EVERY * 2 / b.sides.length); this.#add(b); this.cast(f, { t: 'float', battle: this.view(b) }); }
  #add(b) {
    const kinds = Object.keys(PERKS).filter(k => k !== b.lastKind), kind = b.lastKind = kinds[crypto.randomInt(kinds.length)]; // the same for both sides
    for (const team of [0, 1]) { const w = wall(b, team), a = Math.random() * 6.283, r = span(b.r) * (0.35 + Math.random() * 0.55), u = Math.cos(a) * r; b.items.push({ id: crypto.randomInt(1e9), kind, x: b.x + w.x * HALF - w.z * u, y: b.y + Math.sin(a) * r * TALL, z: b.z + w.z * HALF + w.x * u }); }
  }
  /** Follow an unguided one down, in case a fighting bird is in the way. Resolves true if it hit one. */
  async fall(f, me, from, vel, time) {
    const place = f.place, t0 = Date.now(); for (let t = 0; t < time;) {
      await wait(Math.min(0.04, time - t)); t = Math.min(time, (Date.now() - t0) / 1000); if (f.place !== place || !f.battles?.length) continue;
      const x = from[0] + vel[0] * t, y = from[1] + vel[1] * t - GRAVITY * t * t / 2, z = from[2] + vel[2] * t; if (t < 0.12) continue;
      for (const b of f.battles) for (const s of b.sides) { const c = f.clients.get(s.id); if (!c?.last || c === me || s.out || !this.#counts(f, b, me, s)) continue; const p = this.#at(f, c); if (Math.hypot(p[0] - x, p[1] - y, p[2] - z) < DROP_HIT) { this.hit(f, me, c, 'drop'); return true; } }
    }
    return false;
  }
  /** The other team, or anyone who was never in this match. Friendly fire and birds that are out do nothing. */
  #counts(f, b, me, s) { const mine = b.sides.find(o => o.id === me.id); return this.clock(f) >= b.at + READY && (!mine ? !this.of(f, me) && this.allies.mate(f, me)?.id !== s.id : !mine.out && mine.team !== s.team); }
  hit(f, me, to, via, floor, shot) {
    if (f.over) return;
    const b = this.of(f, to), now = Date.now(), say = more => this.cast(f, { t: 'struck', id: me.id, to: to.id, via, shot, ...more });
    if (b) {
      const s = this.side(f, to); if (!this.#counts(f, b, me, s) || now - (to.hurt || 0) < HURT * 1000) return say(); to.hurt = now; if (s.shield) { s.shield = false; return say({ blocked: true, battle: this.view(b) }); }
      if (++s.got >= HITS) { s.out = true; b.last = s.id; } say({ battle: this.view(b), out: s.out }); if (s.out) { this.ready(to); this.#check(f, b, 'hits'); } return;
    }
    if (this.of(f, me) || f.place.teams && f.battles?.length || via !== 'fling') return say(); // team matches go one at a time
    if (to.truce > now || to.away || me.away) return say({ truce: true }); const stab = this.allies.mate(f, me) === to; if (stab) this.allies.betray(f, me); this.#start(f, me, to, floor, stab); say(); this.cast(f, { t: 'battle', battle: this.view(f.battles.at(-1)), stab: stab || undefined, by: me.id, on: to.id });
  }
  /** Split birds into two sides, the first one bigger if the number is odd. Wingmates stay together, `foes` are kept apart, and `top` gets the spare teammate; if all three cannot be had, `top` gives way first. */
  #sides(f, all, foes, top) {
    const mix = l => { l = [...l]; for (let i = l.length - 1; i > 0; i--) { const j = crypto.randomInt(i + 1); [l[i], l[j]] = [l[j], l[i]]; } return l; }, max = [Math.ceil(all.length / 2), Math.floor(all.length / 2)]; let best = null;
    for (let go = 0; go < 60 && best?.cost !== 0; go++) {
      const out = [[], []], done = new Set(), put = (u, t) => { for (const c of u) { if (out[t].length >= max[t]) t = 1 - t; out[t].push(c); done.add(c); } }, unit = c => { const m = this.allies.mate(f, c); return m && all.includes(m) ? [c, m] : [c]; };
      const units = mix(all).map(unit), first = foes ? mix(foes) : []; if (foes) { put([first[0]], 0); put([first[1]], 1); } if (go < 30 && !done.has(top)) put(unit(top), 0);
      for (const n of [2, 1]) for (const u of units) if (u.length === n && !done.has(u[0])) { const t = crypto.randomInt(2); put(u, out[t].length + n <= max[t] ? t : 1 - t); }
      const cost = units.filter(u => u.length === 2 && out[0].includes(u[0]) !== out[0].includes(u[1])).length * 2 + (max[0] > max[1] && !out[0].includes(top) ? 1 : 0); if (!best || cost < best.cost) best = { cost, out };
    }
    return best.out;
  }
  /** One on one unless the flock plays in teams: then everyone nearby is in it. A backstabber's victim starts one hit down. */
  #start(f, me, to, floor, stab) {
    const [, x, y, z] = to.last, all = [...f.clients.values()].filter(c => c === me || c === to || f.place.teams && c.flying && !this.of(f, c) && !c.away && c.last && Math.hypot(c.last[1] - x, c.last[3] - z) < RALLY);
    const pts = c => this.scores.total(f.name, c.pid), top = all.reduce((a, c) => pts(c) > pts(a) ? c : a), big = crypto.randomInt(2), teams = this.#sides(f, all, stab ? [me, to] : null, top), r = room(all.length);
    const low = Number.isFinite(floor) ? Math.min(y + 700, floor + r + 6) : y, n = { id: crypto.randomInt(1e9), at: this.clock(f), x, y: Math.max(y, low), z, r, items: [], sides: teams.flat().map(c => ({ id: c.id, pid: c.pid, name: c.bird.name, team: teams[0].includes(c) ? big : 1 - big, got: stab && c === to ? 1 : 0, gone: 0 })) }; // the cage hangs clear of hills and rooftops
    for (let i = 0; i < 1 + all.length / 6; i++) this.#add(n); (f.battles ||= []).push(n); for (const c of all) { c.hurt = c.down = 0; this.ready(c); }
  }
  /** Is it over? */
  #check(f, b, how) { const left = [0, 1].map(t => b.sides.filter(s => s.team === t && !s.out).length); if (!left[0] || !left[1]) this.finish(f, b, left[0] ? 0 : left[1] ? 1 : null, how); }
  /** `team` won, or null when nobody did. The losers' points are shared out among the winners. */
  finish(f, b, team, how = 'hits') {
    if (f.over) return; // someone already won the round
    f.battles = f.battles.filter(o => o !== b); const until = Date.now() + TRUCE * 1000, live = s => f.clients.get(s.id); for (const s of b.sides) { const c = live(s); if (c) { c.truce = until; this.ready(c); } }
    if (team === null) return this.cast(f, { t: 'battleover', id: b.id, how }); const side = t => b.sides.filter(s => s.team === t).map(s => ({ ...s, bird: live(s)?.bird })), won = side(team), lost = side(1 - team);
    const { pot, gains } = this.scores.spoils(f.name, won, lost, f.place.name), rows = [...won, ...lost].map(s => ({ id: s.id, name: s.name, got: gains.get(s.pid) || 0, total: this.scores.total(f.name, s.pid) }));
    this.cast(f, { t: 'battleover', id: b.id, how, team, pts: pot, last: b.last, rows }); const all = s => this.scores.total(f.name, s.pid); for (const s of won.sort((p, q) => all(q) - all(p))) { const c = live(s); if (c?.flying) this.won(f, c, all(s)); }
  }
  /** A fighter's tab was hidden, or their connection dropped (or came back). */
  gone(f, c, on) { const s = this.of(f, c)?.sides.find(s => s.id === c.id); if (s) s.gone = on ? s.gone || Date.now() : 0; }
  /** The same player is back on a new connection: put them back in their place. */
  back(f, c) { for (const b of f.battles || []) { const s = b.sides.find(s => s.pid === c.pid && !f.clients.get(s.id)?.flying); if (s) { s.id = c.id; s.gone = 0; this.cast(f, { t: 'battle', battle: this.view(b), again: true }); return; } } }
  tick(f) {
    const now = Date.now(); for (const b of [...(f.battles || [])]) {
      const quit = b.sides.filter(s => !s.out && s.gone && now - s.gone > LEFT * 1000); for (const s of quit) { s.out = true; this.cast(f, { t: 'quit', id: s.id, name: s.name, battle: this.view(b) }); }
      if (quit.length) this.#check(f, b, 'left'); if (!f.battles.includes(b)) continue;
      if (this.clock(f) > b.at + READY + LIMIT) { const n = [0, 1].map(t => b.sides.filter(s => s.team === t && !s.out).reduce((a, s) => a + 100 - s.got, 0)); this.finish(f, b, n[0] === n[1] ? null : n[0] > n[1] ? 0 : 1, 'time'); } else this.#float(f, b); // most birds left, then fewest hits taken
    }
  }
}
