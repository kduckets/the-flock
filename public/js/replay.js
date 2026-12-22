// The Flock Cam: remembers the last few seconds of flight and replays the good bits in a corner of the screen.
import * as THREE from 'three';
import { Bird } from './bird.js';
import { sandwich } from './snacks.js';
import { moment } from './moments.js';
import { TRICKS } from './tricks.js';
import { GRAVITY, TRICK_BONUS } from './scoring.js';

const KEEP = 16, RATE = 1 / 30, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), { clamp, lerp } = THREE.MathUtils;
export const TRICK_WORTH = 4, TRICK_REST = 30; // how good a run of tricks must be to get a replay, and seconds between those
export const BIG_HIT = 1500;                   // hits worth this much always get one, as do creatures, lucky hits, crashes and sandwiches

export class FlockCam {
  constructor(scene) { this.scene = scene; this.film = []; this.runs = new Map(); this.drops = new Map(); this.downs = new Map(); this.next = null; this.now = null; this.restUntil = 0; this.trickAt = -1e9; this.cam = new THREE.PerspectiveCamera(46, 1, 0.3, 60000); this.ball = new THREE.Mesh(new THREE.SphereGeometry(1, 14, 10), new THREE.MeshBasicMaterial({ color: '#ffffff' })); this.ball.visible = false; this.ball.frustumCulled = false; scene.add(this.ball); }

  /** Note where everyone is. Positions are kept in the flock's own coordinates, so they survive a change of map. */
  record(t, birds, beasts, off) {
    if (this.film.length && t - this.film.at(-1).t < RATE) return; const b = new Map(), c = new Map();
    for (const [id, bird] of birds) { if (!bird.root.visible) continue; const { position: p, quaternion: q } = bird.root; b.set(id, { p: V(p.x + off.x, p.y, p.z + off.z), q: q.clone(), pose: bird.pose }); }
    for (const o of beasts) { const { position: p, quaternion: q, scale } = o.root; c.set(o.id, { p: V(p.x + off.x, p.y, p.z + off.z), q: q.clone(), s: scale.x }); }
    this.film.push({ t, b, c }); while (this.film[0].t < t - KEEP) this.film.shift();
  }
  /** Tricks are judged as a run, once the bird has levelled out. */
  trick(id, k, t) { const r = this.runs.get(id); if (r && t - r.last < TRICKS[r.list.at(-1)].time + 1.2) { r.list.push(k); r.last = t; } else this.runs.set(id, { list: [k], from: t, last: t }); }
  judge(t) { // returns runs that have just finished and were worth seeing again
    const out = []; for (const [id, r] of this.runs) { const end = r.last + TRICKS[r.list.at(-1)].time; if (t < end + 0.35) continue; this.runs.delete(id); const worth = Math.max(...r.list.map(k => TRICK_BONUS[k].mult)) + r.list.length - 1; if (worth >= TRICK_WORTH && t - this.trickAt > TRICK_REST) out.push({ id, list: r.list, from: Math.max(r.from - 0.3, end - 5), to: end + 0.3, worth }); } return out;
  }
  dropped(id, t, from, vel, hit, time) { this.drops.set(id, { t, from, vel, hit, time }); }
  fell(id, t) { this.downs.set(id, t); }

  /** Ask for a replay. The best one waiting goes next; anything stale is forgotten. */
  ask(e) { if (!this.next || e.score >= this.next.score) this.next = e; }
  start(t) {
    const e = this.next; if (!e || this.now || t < this.restUntil) return; this.next = null; if (t - e.asked > 7) return; const from = Math.min(...e.shots.map(s => s.from)) - 0.8, film = this.film.filter(f => f.t >= from); if (film.length < 8 || !film.some(f => f.b.has(e.id))) return;
    if (e.shots.some(s => s.kind === 'trick')) this.trickAt = t; this.ghost = new Bird(e.look); this.ghost.root.visible = false; this.scene.add(this.ghost.root); if (e.snack) { this.prop = sandwich(); this.prop.visible = false; this.scene.add(this.prop); }
    if (e.moment) { this.set = moment(e.moment); if (this.set) { this.set.root.visible = false; this.scene.add(this.set.root); } }
    this.now = { ...e, film, shot: 0, at: e.shots[0].from, turn: Math.random() < 0.5 ? 1 : -1, to: Math.max(...e.shots.map(s => s.to)) };
  }
  stop(t = 0) { this.now = null; this.restUntil = t + 2.5; if (this.ghost) { this.scene.remove(this.ghost.root); this.ghost = null; } if (this.prop) { this.scene.remove(this.prop); this.prop.traverse(o => { o.geometry?.dispose(); o.material?.dispose(); }); this.prop = null; } if (this.set) { this.scene.remove(this.set.root); this.set.root.traverse(o => { o.geometry?.dispose(); o.material?.dispose(); }); this.set = null; } }

  #at(film, key, id, t) { // where something was, between two remembered moments
    let a = null, b = null; for (const f of film) { const v = f[key].get(id); if (!v) continue; if (f.t <= t) a = { t: f.t, v }; else { b = { t: f.t, v }; break; } } if (!a || !b) return (a || b)?.v || null; if (a.v.p.distanceTo(b.v.p) > 60) return a.v;
    const k = (t - a.t) / (b.t - a.t); return { p: a.v.p.clone().lerp(b.v.p, k), q: a.v.q.clone().slerp(b.v.q, k), pose: a.v.pose, s: a.v.s };
  }
  /** Lift the camera until buildings and hills no longer block the view. */
  #clear(eye, look, world) { const p = V(), h = eye.y; for (let up = 0; up <= 90; up += 6) { eye.y = h + up; let ok = eye.y > world.surface(eye.x, eye.z) + 1.6; for (let k = 0.15; ok && k < 0.9; k += 0.15) { p.lerpVectors(eye, look, k); ok = p.y > world.surface(p.x, p.z) - 0.5; } if (ok) break; } return eye; }
  /** The side to watch from: least hidden by slopes and walls, and near the first choice when it makes no odds. */
  #open(hit, base, first, top, world) {
    const far = first.length(); let best = null; for (let i = 0; i < 16; i++) { const w = first.clone().normalize().applyAxisAngle(V(0, 1, 0), (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 0.3927); let shut = 0; for (let k = 0.2; k <= 1.05; k += 0.17) shut = Math.max(shut, world.surface(hit.x + w.x * far * k, hit.z + w.z * far * k) - lerp(base, top - 1, k)); const cost = shut * 3 + i * 0.05; if (!best || cost < best.cost) best = { cost, w }; } return best.w;
  }
  #steady(film, id, t, w = 0.7) { const p = V(); let n = 0; for (let i = -4; i <= 4; i++) { const v = this.#at(film, 'b', id, t + i / 4 * w); if (v) { p.add(v.p); n++; } } return n ? p.divideScalar(n) : null; }

  /** Move the replay on. Returns false when there is nothing to show. */
  play(dt, t, world) {
    this.start(t); const n = this.now; if (!n) return false; let s = n.shots[n.shot]; n.at += dt * s.rate; if (n.at > s.to) { s = n.shots[++n.shot]; if (!s) { this.stop(t); return false; } n.at = s.from; n.eye = null; }
    if (n.at > this.film.at(-1).t) n.at = this.film.at(-1).t; if (n.film.at(-1) !== this.film.at(-1) && n.film.at(-1).t < n.to) n.film.push(...this.film.filter(f => f.t > n.film.at(-1).t)); // still being filmed
    const o = world.off, me = this.#at(n.film, 'b', n.id, n.at), cam = this.cam, loc = p => V(p.x - o.x, p.y, p.z - o.z), k = clamp((n.at - s.from) / (s.to - s.from), 0, 1); if (!me) { this.stop(t); return false; } n.me = me; n.dt = dt * s.rate; let eye, look;
    if (s.kind === 'drop') { // down on the ground, looking up as it arrives
      const d = n.drop, q = clamp(n.at - d.t, 0, d.time), dir = V(d.vel.x, 0, d.vel.z); if (dir.lengthSq() < 1) dir.set(0, 0, -1); dir.normalize(); const p = d.from.clone().addScaledVector(d.vel, q); p.y -= GRAVITY * q * q / 2; const m = this.set, end = d.hit.clone(); if (m) { if (n.base == null) { let top = d.hit.y; for (let i = 0; i < 8; i++) top = Math.max(top, world.surface(d.hit.x - o.x + Math.sin(i * 0.785) * 2, d.hit.z - o.z + Math.cos(i * 0.785) * 2)); n.base = (Math.min(top, d.hit.y + 2.4) + d.hit.y) / 2; } end.y = n.base + m.land.y; } p.lerp(end, (q / Math.max(d.time, 0.01)) ** 6); n.ball = n.at - d.t < d.time ? loc(p) : null; const far = n.beast ? 40 : m ? 9.5 * m.far : 13, seen = n.beast && this.#at(n.film, 'c', n.beast.id, n.at), then = n.beast && this.#at(n.film, 'c', n.beast.id, d.t + d.time);
      const hit = then ? loc(then.p) : loc(d.hit), side = V(-dir.z, 0, dir.x).multiplyScalar(n.turn * far * 0.55); eye = hit.clone().addScaledVector(dir, far * (0.95 - k * 0.12)).add(side).add({ x: 0, y: n.beast ? 11 : m ? n.base - d.hit.y + 2.2 + m.up + m.land.y * 0.3 : 4, z: 0 }); if (m) { n.view ??= this.#open(hit, n.base, V(eye.x - hit.x, 0, eye.z - hit.z), eye.y, world); const l = Math.hypot(eye.x - hit.x, eye.z - hit.z); eye.x = hit.x + n.view.x * l; eye.z = hit.z + n.view.z * l; const a = n.view; n.face ??= Math.atan2(-a.x, -a.z) - n.turn * 0.35; } look = (seen ? loc(seen.p) : hit.clone()).add({ x: 0, y: n.beast ? 9 : m ? n.base - d.hit.y + m.land.y * 0.62 : 0.5, z: 0 }).lerp(loc(p), n.ball ? (m ? 0.12 : 0.25) : 0);
    } else if (s.kind === 'snack') { // waiting beside the sandwich as the bird flies in
      const at = loc(n.snack), a = this.#at(n.film, 'b', n.id, s.from).p, dir = V(n.snack.x - a.x, 0, n.snack.z - a.z).normalize(), side = V(-dir.z, 0, dir.x).multiplyScalar(n.turn * 5.5); eye = at.clone().addScaledVector(dir, 15 - k * 3).add(side).add({ x: 0, y: 2.5, z: 0 }); look = at.lerp(loc(me.p), n.at < n.snack.t ? 0.12 : clamp(0.25 + (n.at - n.snack.t) * 2.5, 0, 0.9));
    } else {
      n.ball = null; const mid = loc(this.#steady(n.film, n.id, n.at, s.kind === 'fall' ? 0.3 : 0.7)), a = this.#at(n.film, 'b', n.id, s.from).p, b = this.#at(n.film, 'b', n.id, s.to).p, dir = b.clone().sub(a).setY(0); if (dir.lengthSq() < 4) dir.copy(V(0, 0, -1).applyQuaternion(me.q)).setY(0); dir.normalize();
      const ang = n.turn * lerp(0.55, 1.5, k), far = s.far || 8, w = dir.clone().applyAxisAngle(V(0, 1, 0), ang); eye = mid.clone().addScaledVector(w, far).add({ x: 0, y: s.kind === 'fall' ? 3.5 : 0.8, z: 0 }); look = mid.lerp(loc(me.p), 0.8); if (n.drop && n.at > n.drop.t) { const q = n.at - n.drop.t, p = n.drop.from.clone().addScaledVector(n.drop.vel, q); p.y -= GRAVITY * q * q / 2; n.ball = q < n.drop.time ? loc(p) : null; }
    }
    const h = eye.y, lift = this.#clear(eye, look, world).y - h; n.lift = n.eye ? n.lift + (lift - n.lift) * (1 - Math.exp(-dt * 6)) : lift; n.eye = eye; n.eye.y = Math.max(h + n.lift, world.surface(n.eye.x, n.eye.z) + 1.6); cam.position.copy(n.eye); cam.up.set(0, 1, 0); cam.lookAt(look); cam.updateMatrixWorld(); return true;
  }
  /** Put the past on stage for one picture, then put the present back exactly as it was. */
  shoot(world, birds, draw) {
    const n = this.now, o = world.off, undo = [], pose = (r, v) => { const p = r.position.clone(), q = r.quaternion.clone(), was = r.visible; undo.push(() => { r.position.copy(p); r.quaternion.copy(q); r.visible = was; }); if (!v) { r.visible = false; return; } r.position.set(v.p.x - o.x, v.p.y, v.p.z - o.z); r.quaternion.copy(v.q); };
    for (const [id, b] of birds) pose(b.root, id === n.id ? null : this.#at(n.film, 'b', id, n.at));
    const g = this.ghost, m = n.me; g.root.visible = true; g.root.position.set(m.p.x - o.x, m.p.y, m.p.z - o.z); g.root.quaternion.copy(m.q); g.animate(n.dt, m.pose || {});
    this.ball.visible = !!n.ball; if (n.ball) { this.ball.position.copy(n.ball); const r = Math.max(0.16, n.ball.distanceTo(this.cam.position) * 0.011); this.ball.scale.set(r, r * 1.6, r); }
    if (n.beast) { const b = n.beast, r = b.root, v = this.#at(n.film, 'c', b.id, n.at), gone = !r.parent, sc = r.scale.x; if (gone) { this.scene.add(r); undo.push(() => { this.scene.remove(r); r.traverse(q => q.geometry?.dispose()); }); } pose(r, v); if (v) r.visible = true; undo.push(() => r.scale.setScalar(sc)); if (v) r.scale.setScalar(v.s); if (b.mess) { b.mess.visible = n.at >= n.drop.t + n.drop.time; undo.push(() => { b.mess.visible = true; }); } }
    if (this.prop) { const s = n.snack; this.prop.visible = n.at < s.t; this.prop.position.set(s.x - o.x, s.y, s.z - o.z); this.prop.rotation.set(0.32, n.at * 0.9, 0.1); }
    if (this.set && n.base != null) { const m = this.set, r = m.root; r.visible = true; r.position.set(n.drop.hit.x - o.x, n.base, n.drop.hit.z - o.z); r.rotation.y = n.face; m.move(n.at - n.drop.t + 3, n.at - n.drop.t - n.drop.time); }
    const mark = n.mark?.(); if (mark && (this.set || n.at < n.drop.t + n.drop.time)) { mark.visible = false; undo.push(() => { mark.visible = true; }); }
    draw(this.cam); for (const u of undo.reverse()) u(); g.root.visible = this.ball.visible = false; if (this.prop) this.prop.visible = false; if (this.set) this.set.root.visible = false;
  }
}
