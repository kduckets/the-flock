// How it feels to fly: the flock's route, the player's flight model, the pull home, and the chase camera.
import * as THREE from 'three';

import { TRICKS, climb } from './tricks.js';
import { HALF, TALL, span } from './battlelist.js';
import { AIRLESS } from './planetlist.js';

const { lerp, clamp, smoothstep: ss } = THREE.MathUtils;
const ease = (rate, dt) => 1 - Math.exp(-rate * dt);
const wrapPi = a => Math.atan2(Math.sin(a), Math.cos(a));
export const forward = (yaw, pitch, out = new THREE.Vector3()) => out.set(-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch));

export const FLOCK_SPEED = 46, WARN = 1200, HARD = 1800, GRACE = 10;
const SLOW = 22; // how slow you get while holding the brake
const CRUISE = 47; // easy flying speed
const FLIPS = 5, COAST = 10, COAST_SPEED = 210; // this many front flips in a row, for this many seconds of coasting this fast
const TOP = 500; const SPACE_CRUISE = 230, SPACE_TOP = 1500; // the last two are for space
// TOP: the most any pile of turbos adds up to
const DROP = [30, 260]; // how far you must dive for any turbo on the way up, and for the biggest one
const DASH = 44; // sideways speed from a barrel roll
const STRAFE = 40; // how fast you can dodge in a cage

/** A figure-of-eight over the landscape, the route the flock glides along. Everyone derives the same position from the shared clock.
 *  `route` moves it: { x, z, yaw, t } is where, which way and when (seconds) it sets off, in the flock's own coordinates. */
export class FlockPath {
  constructor(world, route = null) {
    this.from = route ? 0 : -700; this.t0 = route ? route.t : 0;
    const N = this.N = 900, P = this.pts = [];
    for (let i = 0; i < N; i++) { const a = i / N * Math.PI * 2; P.push(new THREE.Vector3(3200 * Math.sin(a) + 260 * Math.sin(3 * a + 1), 0, 2200 * Math.sin(2 * a) + 300 * Math.sin(a * 5))); }
    const off = P[0].clone(); for (const p of P) p.sub(off).setY(0); // pass right over the chosen spot
    if (route) { const a = P[1].clone().sub(P[N - 1]), q = new THREE.Quaternion().setFromAxisAngle(THREE.Object3D.DEFAULT_UP, route.yaw - Math.atan2(-a.x, -a.z)); for (const p of P) { p.applyQuaternion(q); p.x += route.x; p.z += route.z; } }
    for (const p of P) { p.x -= world.off.x; p.z -= world.off.z; }
    let h = P.map(p => { let m = 0; for (let k = -3; k <= 3; k++) for (let j = -3; j <= 3; j++) m = Math.max(m, world.surface(p.x + k * 32, p.z + j * 32)); return m; });
    h = h.map((_, i) => { let m = 0; for (let k = -9; k <= 9; k++) m = Math.max(m, h[(i + k + N) % N]); return m; });
    for (let r = 0; r < 4; r++) h = h.map((_, i) => { let s = 0; for (let k = -9; k <= 9; k++) s += h[(i + k + N) % N]; return s / 19; });
    P.forEach((p, i) => { p.y = h[i] + 62; }); this.low = P.map(p => p.y); this.goal = this.low.slice();
    this.cum = [0]; for (let i = 0; i < N; i++) this.cum.push(this.cum[i] + Math.hypot(P[(i + 1) % N].x - P[i].x, P[(i + 1) % N].z - P[i].z));
    this.len = this.cum[N]; this.midAlt = h.reduce((a, b) => a + b) / N + 62; this.top = Math.max(...h);
  }
  /** Buildings have appeared: plan to pass over them. */
  clear(roof) {
    const N = this.N; let h = this.pts.map(p => { let m = -1e9; for (let k = -2; k <= 2; k++) for (let j = -2; j <= 2; j++) m = Math.max(m, roof(p.x + k * 9, p.z + j * 9)); return m + 26; }).map((v, i) => Math.max(v, this.low[i]));
    h = h.map((_, i) => { let m = 0; for (let k = -5; k <= 5; k++) m = Math.max(m, h[(i + k + N) % N]); return m; }); for (let r = 0; r < 3; r++) h = h.map((_, i) => { let s = 0; for (let k = -4; k <= 4; k++) s += h[(i + k + N) % N]; return s / 9; }); this.goal = h;
  }
  settle(dt) { const k = ease(1.2, dt); for (let i = 0; i < this.N; i++) this.pts[i].y += (this.goal[i] - this.pts[i].y) * k; }
  point(d, out = new THREE.Vector3()) {
    d = ((d % this.len) + this.len) % this.len; let lo = 0, hi = this.N;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (this.cum[m] <= d) lo = m; else hi = m; }
    const t = (d - this.cum[lo]) / (this.cum[lo + 1] - this.cum[lo]), P = this.pts, n = this.N;
    const a = P[(lo - 1 + n) % n], b = P[lo], c = P[(lo + 1) % n], e = P[(lo + 2) % n];
    for (const k of ['x', 'y', 'z']) out[k] = b[k] + 0.5 * t * (c[k] - a[k] + t * (2 * a[k] - 5 * b[k] + 4 * c[k] - e[k] + t * (3 * (b[k] - c[k]) + e[k] - a[k])));
    return out;
  }
  /** t = seconds since the flock set off. */
  at(t) {
    const d = (t - this.t0) * FLOCK_SPEED + this.from, pos = this.point(d), a = this.point(d + 12).sub(this.point(d - 12)).normalize(), b = this.point(d + 70).sub(this.point(d + 46)).normalize();
    const yaw = Math.atan2(-a.x, -a.z);
    return { pos, dir: a, yaw, bank: clamp(wrapPi(Math.atan2(-b.x, -b.z) - yaw) * 2.6, -0.7, 0.7), pitch: Math.asin(clamp(a.y, -1, 1)) };
  }
  /** Position n in the V, drifting a little so the formation breathes.  */
  slot(n, t) {
    const row = Math.ceil(n / 2), side = n % 2 ? 1 : -1, back = row * 3.4 + 15, w = n * 2.13;
    const f = this.at(t - back / FLOCK_SPEED), r = new THREE.Vector3(Math.cos(f.yaw), 0, -Math.sin(f.yaw));
    const sx = side * row * 4.4 + Math.sin(t * 0.31 + w) * 0.9, sy = Math.sin(t * 0.43 + w * 1.7) * 0.7 - row * 0.12;
    f.pos.addScaledVector(r, sx); f.pos.y += sy - sx * Math.sin(f.bank) * 0.45; f.slotBank = f.bank + Math.cos(t * 0.31 + w) * 0.05; return f;
  }
}

/** The mountain top within reach of (x, z), or null: a real summit well above the land around it, or any peak with a flag on it. */
export function peakBy(world, x, z, flags = []) {
  const flag = flags.find(l => l.flag && Math.hypot(l.x - x, l.z - z) < 85); if (flag) return { x: flag.x, z: flag.z, y: world.land(flag.x, flag.z), flag: true };
  const land = world.land; let h = land(x, z); const x0 = x, z0 = z;
  for (let s = 32; s >= 1; s /= 2) for (let n = 0, up = true; up && n < 12; n++) { up = false; for (let a = 0; a < 8; a++) { const nx = x + Math.cos(a * 0.7854) * s, nz = z + Math.sin(a * 0.7854) * s, q = land(nx, nz); if (q > h) { h = q; x = nx; z = nz; up = true; break; } } if (Math.hypot(x - x0, z - z0) > 85) return null; }
  if (h / world.k < 300) return null; let drop = 0; for (let a = 0; a < 16; a++) drop += h - land(x + Math.cos(a * 0.3927) * 150, z + Math.sin(a * 0.3927) * 150); return drop / 16 < 45 ? null : { x, z, y: h };
}

export class Flyer {
  constructor(world, path, bird) { this.turbos = [];
    Object.assign(this, { world, path, bird }); this.pos = new THREE.Vector3(); this.vel = new THREE.Vector3();
    this.yaw = this.pitch = this.roll = 0; this.speed = FLOCK_SPEED; this.auto = true; this.idle = 0; this.flap = 0.5; this.tuck = 0; this.lift = 0;
    this.combo = []; this.comboT = 0; this.mode = 'fly'; this.grace = GRACE; this.dist = 0; this.draft = 0; this.g = 0; this.events = [];
  }
  /** Where this bird belongs: on the shared route if the group is near it, otherwise beside the group's leader. */
  station(t, slot, group = this.flock) {
    const L = group?.lead; if (group?.onRoute ?? true) return { ...this.path.slot(slot, t), speed: FLOCK_SPEED };
    if (!L && this.mode === 'return') return { pos: this.from.clone().setY(this.world.surface(this.from.x, this.from.z) + 75).addScaledVector(forward(this.fromYaw, 0), 60), dir: forward(this.fromYaw, 0), yaw: this.fromYaw, slotBank: 0, speed: FLOCK_SPEED }; // alone after a crash: straight back up
    if (!L) return { pos: this.pos.clone().addScaledVector(forward(this.yaw, 0), 20), dir: forward(this.yaw, 0), yaw: this.yaw, slotBank: 0, speed: FLOCK_SPEED }; // alone: just glide
    if (L.speed < 4) { const a = t * 0.62 + slot * 1.1, c = Math.cos(a), s = Math.sin(a), pos = new THREE.Vector3(L.x + c * 48, L.y + 14, L.z + s * 48); pos.y = Math.max(pos.y, this.world.surface(pos.x, pos.z) + 10); const dir = new THREE.Vector3(-s, 0, c); return { pos, dir, yaw: Math.atan2(-dir.x, -dir.z), slotBank: -0.35, speed: 30 }; } // they are sitting on a mountain: circle round
    const row = 1 + (slot >> 1), side = slot % 2 ? 1 : -1, dir = forward(L.yaw, 0), pos = new THREE.Vector3(L.x, L.y, L.z).addScaledVector(dir, -(7 + row * 3.4)); pos.x += Math.cos(L.yaw) * side * row * 4.4; pos.z -= Math.sin(L.yaw) * side * row * 4.4; pos.y = Math.max(pos.y, this.world.surface(pos.x, pos.z) + 8);
    return { pos, dir, yaw: L.yaw, slotBank: 0, speed: clamp(L.speed || FLOCK_SPEED, 30, 150) };
  }
  /** Autopilot back to the friends in `flock.to`, over whatever is in the way. Hands over to gliding alongside on arrival. */
  #homeward(dt, t, slot) {
    const to = this.flock.to; if (!to) { this.homing = false; return false; }
    const s = this.station(t, slot, to), d = s.pos.clone().sub(this.pos), l = d.length(), near = Math.hypot(to.lead.x - this.pos.x, to.lead.y - this.pos.y, to.lead.z - this.pos.z);
    if (l < 25 || near < 45) { this.homing = false; this.beside = true; this.slow = 0; this.events.push('rejoined'); return false; }
    const flat = Math.hypot(d.x, d.z) || 1, pull = Math.min(l * 0.75, clamp(l * 0.2, 60, 170)), want = d.multiplyScalar(pull / l).addScaledVector(s.dir, s.speed * clamp(1.3 - l / 400, 0, 1)); if (l > 400) want.multiplyScalar(1 + 40 / Math.max(want.length(), 1));
    if (flat > 80) { let top = -1e9; for (const k of [0, 0.5, 1, 1.8, 2.8]) top = Math.max(top, this.world.surface(this.pos.x + want.x * k, this.pos.z + want.z * k)); const up = top + 30 - this.pos.y; if (up > 0) want.y = Math.max(want.y, Math.min(90, up)); else want.y = Math.max(want.y, up * 0.8); }
    this.#glide(dt, t, slot, want, l, s); return true;
  }
  /** The map moved underneath. */
  shift(d, world, path) { this.pos.sub(d); this.from?.sub(d); this.cage?.pos.sub(d); this.orbit?.pos.sub(d); this.corner?.pos.sub(d); this.perch?.from.sub(d); this.perch?.to.sub(d); this.peak = null; this.space?.centre?.sub(d); this.palAt?.sub(d); this.world = world; this.path = path; }
  spawn(t, slot) { // glide in from behind the flock
    const s = this.station(t, slot); this.pos.copy(s.pos).addScaledVector(s.dir, -70); this.pos.y += 18; this.yaw = s.yaw; this.auto = true;
  }
  /** Knocked out of the sky. The clock keeps running even if the tab is in the background. */
  crash(seconds) {
    this.bird.trick.stop(); this.turbos = []; this.combo = []; this.mode = 'down'; this.auto = this.homing = false; this.landed = false; this.crashed = true; this.upAt = performance.now() + seconds * 1000; this.warned = false; this.grace = GRACE;
    this.vel.multiplyScalar(0.55); this.vel.y = Math.max(this.vel.y, 4); this.spinX = 7 + Math.random() * 4; this.spinZ = (Math.random() < 0.5 ? -1 : 1) * (5 + Math.random() * 4); this.tumble = 0; this.flap = 0.5; this.lift = 0;
  }
  get downFor() { return this.mode === 'down' ? Math.max(0, (this.upAt - performance.now()) / 1000) : 0; }
  #down(dt) {
    const h = this.world.surface(this.pos.x, this.pos.z), sea = this.world.hasSea && h <= 0;
    if (!this.landed) {
      this.vel.y -= 24 * dt; this.pos.addScaledVector(this.vel, dt); const old = this.pos.clone().addScaledVector(this.vel, -dt); if (this.world.surface(this.pos.x, this.pos.z) > this.pos.y + 4 && this.world.surface(old.x, old.z) <= old.y + 4) { this.pos.addScaledVector(this.vel, -dt); this.vel.x *= -0.35; this.vel.z *= -0.35; } // bounce off walls
      this.tumble += this.spinX * dt; this.roll += this.spinZ * dt; this.pitch = Math.sin(this.tumble) * 1.3; this.flap = 1; this.tuck = 0.3; this.speed = this.vel.length();
      const g = this.world.surface(this.pos.x, this.pos.z); if (this.pos.y <= g + 0.4) { this.pos.y = g + 0.4; this.landed = true; this.speed = 0; this.vel.set(0, 0, 0); this.roll = wrapPi(this.roll); this.events.push('landed'); }
    } else { // flat on its back, feet in the air
      const k = ease(7, dt); this.pitch += (0.12 - this.pitch) * k; this.roll += (Math.PI * (this.roll < 0 ? -1 : 1) - this.roll) * k; this.flap = 0; this.tuck = 0; this.pos.y = h + (sea ? 0.35 + Math.sin(performance.now() / 700) * 0.15 : 0.45);
      if (this.downFor <= 0) { this.roll = wrapPi(this.roll); this.#sweep(); }
    }
    this.low = this.pos.y - h; this.overSea = false;
  }
  /** Start a trick, or queue it if one is under way so moves flow into each other. */
  doTrick(kind) { if (!TRICKS[kind] || this.mode !== 'fly' || this.cage && TRICKS[kind].about) return; const tr = this.bird.trick; if (!tr.kind) this.#begin(kind); else if (tr.q > 0.35) tr.next = kind; }
  #begin(kind) { this.bird.trick.start(kind); if (TRICKS[kind].about) { this.auto = this.homing = false; this.about = this.yaw; } this.idle = 0; if (kind !== 'frontflip' || performance.now() - (this.flipAt || 0) > 2000) this.flips = 0; this.combo.push(kind); this.comboT = 1.1; this.speed = Math.max(this.speed, Math.min(190, this.speed + 6 + Math.min(this.combo.length, 5) * 2)); this.events.push('trick'); }

  /** `flock` says who this bird is with: { size, stray, home, lead, onRoute, reachable }, and `to`, the friends to head for when asked to go back. */
  update(dt, t, input, slot, others, flock) {
    if (this.perch && (this.mode !== 'fly' || this.cage || this.homing || this.bird.trick.kind)) this.#liftOff(false);
    this.flock = flock; this.home = flock.home ? { pos: flock.home } : null; this.dist = flock.home ? this.pos.distanceTo(flock.home) : 0;
    this.safe = Math.max(0, (this.safe || 0) - dt); if (this.auto || this.cage) this.turbos = this.turbos.filter(b => !b.trail); if (this.auto || this.cage || this.mode !== 'fly') this.dive = null; this.bird.coast = this.coast || 0;
    if (this.mode === 'gather') this.#gather(dt); else if (this.mode === 'down') this.#down(dt); else if (this.mode === 'return') this.#return(dt, t, slot);
    else {
      this.thin = this.cage ? 0 : ss(this.pos.y, Math.min(this.world.top + 300, 2200), 3600); const high = this.pos.y > AIRLESS;
      if (!input.slow) this.stay = false; if ((this.look = (this.look || 0) - dt) <= 0) { this.look = 0.2; this.peak = this.perch || this.cage || high || this.pos.y - this.world.land(this.pos.x, this.pos.z) > 160 ? null : this.#reachable(); }
      if (this.peak && input.slow && !this.stay && !this.perch && !this.cage && !this.bird.trick.kind) this.#settle(others);
      const active = input.x || input.y || input.flap || input.dive || input.slow;
      if (!this.homing) { this.falling = false; this.chase = null; } if (!this.auto) this.beside = false; if (active) { this.auto = this.homing = false; this.idle = 0; } else if (!this.auto && (this.idle += dt) > (flock.size > 1 ? 14 : 180) && !flock.stray && !this.cage && !high) this.auto = true; // alone, coasting is up to you
      if (this.perch) this.#perched(dt, input); else if (this.cage) this.#dodge(dt, input); else if (this.bird.trick.move?.about) this.#about(dt); else if (this.auto && this.orbit) this.#circle(dt); else if (this.homing && this.chase && this.#skyward(dt)); else if (this.homing && this.space && (high || this.falling)) this.#earthward(dt); else if (this.homing && this.#homeward(dt, t, slot)); else if (this.auto) this.#formation(dt, t, slot); else this.#fly(dt, input, others);
      if (!this.cage) this.#leash(dt);
    }
    if (this.mode === 'fly' && !this.cage && !this.perch) this.#rise(dt); else this.hop = 0;
    if (this.perch) { this.low = 2.4; this.overSea = false; } else if (this.mode !== 'down') this.#ground(dt);
    const b = this.bird; b.root.position.copy(this.pos); this.flare = (this.flare || 0) + ((input.slow && this.mode === 'fly' && !this.auto && this.speed > SLOW - 2 ? 0.2 + clamp((this.speed - SLOW) / 60, 0, 0.35) : 0) - (this.flare || 0)) * ease(5, dt); b.root.rotation.set(this.pitch + this.flare, this.yaw, this.roll); // leaning back on the air
    const tr = b.trick, did = tr.move; tr.apply(dt, b.root, this.yaw); if (did?.kick && !tr.kind && this.mode === 'fly') { this.kick = (this.kick || 0) + did.kick; this.flipAt = performance.now(); this.flips = (this.flips || 0) + 1; if (this.flips >= FLIPS && !this.cage) { this.flips = 0; this.auto = this.homing = false; this.idle = 0; this.turbo(COAST_SPEED - CRUISE, COAST); this.events.push('coast'); } if (this.cage || this.auto && !this.homing) this.kick = 0; else { b.boost = 1; this.events.push('boost'); } } // out of it with a burst of speed
    if (!tr.kind) { if (tr.next) { const n = tr.next; tr.next = null; this.#begin(n); } else if (this.combo.length && (this.comboT -= dt) <= 0) this.combo = []; }
    b.animate(dt, { flap: this.flap, tuck: this.tuck, mouth: this.mouth || 0, bank: this.roll, pitch: this.pitch, stand: this.perch ? this.perch.down : 0 });
    if (b.beat && this.flap > 0.3) this.events.push('beat');
  }

  /** The peak this bird could come down on from here, if any. */
  #reachable() {
    const f = forward(this.yaw, 0), p = peakBy(this.world, this.pos.x + f.x * 25, this.pos.z + f.z * 25, this.flagged); if (!p) return null; const dx = p.x - this.pos.x, dz = p.z - this.pos.z, d = Math.hypot(dx, dz), up = this.pos.y - p.y; return d < 95 && up < 90 && up > -30 && (d < 30 || (dx * f.x + dz * f.z) / d > 0.2) ? p : null;
  }
  /** Glide down onto the peak, beside the flag or anyone already there. */
  #settle(others) {
    const p = this.peak, from = this.pos.clone(), back = Math.atan2(from.z - p.z, from.x - p.x); let at = p.flag ? 4 : 0, a = back; const spot = () => new THREE.Vector3(p.x + Math.cos(a) * at, 0, p.z + Math.sin(a) * at); let to = spot();
    for (let i = 0; i < 14 && others.some(o => Math.hypot(o.x - to.x, o.z - to.z) < 2.6); i++) { at = Math.max(at, 3.2) + (i % 7 === 6 ? 3 : 0); a = back + (i % 2 ? -1 : 1) * Math.ceil((i % 7 + 1) / 2) * 0.85; to = spot(); }
    to.y = this.world.land(to.x, to.z) + this.bird.stance; const d = from.distanceTo(to); this.perch = { from, to, vel: this.vel.clone().clampLength(0, 60), T: clamp(d / 26, 0.9, 3), t: 0, down: 0 }; this.auto = this.homing = false; this.turbos = []; this.combo = []; this.kick = this.slide = this.hop = 0; this.dive = null; this.peak = null;
  }
  #perched(dt, inp) {
    const p = this.perch, was = this.pos.clone(); this.auto = false; this.idle = 0; this.safe = Math.max(this.safe, 0.5); p.t += dt; const u = Math.min(1, p.t / p.T);
    if (u < 1) { // a swoop in, wings spread and beating at the end
      const a = u * u, b = a * u; this.pos.copy(p.from).multiplyScalar(2 * b - 3 * a + 1).addScaledVector(p.vel, (b - 2 * a + u) * p.T).addScaledVector(p.to, 3 * a - 2 * b).add({ x: 0, y: (b - a) * -14 * p.T * 0.5, z: 0 }); this.pos.y = Math.max(this.pos.y, this.world.land(this.pos.x, this.pos.z) + lerp(2.4, this.bird.stance, ss(u, 0.6, 1)));
      this.vel.copy(this.pos).sub(was).divideScalar(Math.max(dt, 1e-3)); this.speed = this.vel.length(); const k = ease(4, dt), flat = Math.hypot(this.vel.x, this.vel.z); if (flat > 4) this.yaw += wrapPi(Math.atan2(-this.vel.x, -this.vel.z) - this.yaw) * k;
      this.roll += -this.roll * k; this.pitch += (0.5 * ss(u, 0.35, 0.8) * (1 - ss(u, 0.88, 1)) - this.pitch) * ease(7, dt); this.flap += ((u > 0.45 ? 0.95 : 0.25) - this.flap) * ease(6, dt); this.tuck = this.lift = this.draft = this.g = 0; p.down = ss(u, 0.75, 1);
      if (inp.dive || inp.flap) this.#liftOff(); return;
    }
    if (!p.set) { p.set = true; this.events.push('perched'); } p.down = 1;
    this.pos.set(p.to.x, this.world.land(p.to.x, p.to.z) + this.bird.stance, p.to.z); this.vel.set(0, 0, 0); this.speed = this.lift = this.draft = this.g = 0; const k = ease(8, dt); this.pitch += -this.pitch * k; this.roll += -this.roll * k; this.flap += -this.flap * k; this.tuck = 1;
    this.turn = (this.turn || 0) + (inp.x * 1.5 - (this.turn || 0)) * ease(6, dt); this.yaw -= this.turn * dt; // have a look round
    if (inp.y > 0.5 || inp.flap || inp.dive) this.#liftOff();
  }
  /** Off the peak and into the air. */
  #liftOff(spring = true) { const set = this.perch?.set; this.perch = null; this.stay = true; this.look = 1.5; this.idle = 0; this.turn = 0; if (this.mode !== 'fly' || this.cage) return; this.tuck = 0; this.flap = 1; if (set) { this.pos.y += 1.2; this.speed = 32; if (spring) { this.pitch = 0.5; this.kick = 14; } this.events.push('beat'); } else this.speed = Math.max(this.speed, 28); this.vel.copy(forward(this.yaw, this.pitch)).multiplyScalar(this.speed); }

  /** Something good was eaten: a burst of speed that lasts while you fly. */
  fuel(seconds) { this.turbo(75, seconds, false); this.speed = Math.min(TOP, this.speed + 45); }
  /** A burst of `v` more speed for `t` seconds. Every one still running adds to the others. */
  turbo(v, t, trail = true) { this.turbos.push({ v, t, trail }); }
  /** Seconds of golden trail left. */
  get coast() { return this.turbos.reduce((m, b) => b.trail ? Math.max(m, b.t) : m, 0); }
  /** The path of a U-turn: up and over, coming out the other way. The bird's own rolling is in tricks.js. */
  #about(dt) {
    const tr = this.bird.trick, q = Math.min(1, tr.q + dt / tr.move.time), v = clamp(this.speed, 40, 85), s = q * q * (3 - 2 * q);
    this.vel.lerp(forward(this.about, climb(q)).multiplyScalar(v), ease(14, dt)); this.pos.addScaledVector(this.vel, dt); this.yaw = q >= 1 ? wrapPi(this.about + Math.PI) : this.about + Math.PI * s;
    this.pitch += (0 - this.pitch) * ease(5, dt); this.roll += (0 - this.roll) * ease(6, dt); this.flap += (0.7 * (1 - s) - this.flap) * ease(6, dt); this.tuck = this.lift = this.draft = this.g = 0;
  }
  /** Into a cage for a battle: swept to a corner, then left to dodge from there. `c` is { pos, r, yaw }, `at` { pos, yaw }. */
  cageIn(c, at, seconds, hold = 0) { this.bird.trick.stop(); this.combo = []; this.turbos = []; Object.assign(this, { cage: c, corner: at, mode: seconds > 0.2 ? 'gather' : 'fly', auto: false, homing: false, crashed: false, gt: 0, gT: seconds, hold, since: performance.now(), from: this.pos.clone(), fromYaw: this.yaw, warned: false, grace: GRACE }); if (seconds <= 0.2) { this.pos.copy(at.pos); this.yaw = at.yaw; } }
  /** Out of the match: lifted through the bars, then left circling the cage to watch. */
  knockedOut() {
    const { pos: c, r } = this.cage, n = this.pos.clone().sub(c).setY(0); if (n.lengthSq() < 1) n.set(1, 0, 0); n.normalize(); const pos = c.clone().addScaledVector(n, r + 55); pos.y += r * 0.12;
    this.cageIn(null, { pos, yaw: Math.atan2(n.z, -n.x) }, 2.4); this.orbit = { pos: c.clone(), r }; this.safe = 6;
  }
  #circle(dt) {
    const { pos: c, r } = this.orbit, n = this.pos.clone().sub(c), high = c.y + r * 0.12 - this.pos.y; n.y = 0; const l = n.length() || 1; n.divideScalar(l); const off = l - r - 55, v = 42 + clamp(Math.abs(off) * 0.4, 0, 110), pull = clamp(off / 70, -1, 1), want = new THREE.Vector3(-n.z, 0, n.x).multiplyScalar(Math.sqrt(1 - pull * pull * 0.96)).addScaledVector(n, -pull).multiplyScalar(v); want.y = clamp(high * 0.5, -25, 25);
    this.vel.lerp(want, ease(1.8, dt)); this.pos.addScaledVector(this.vel, dt); this.speed = this.vel.length(); const dy = wrapPi(Math.atan2(-this.vel.x, -this.vel.z) - this.yaw), k = ease(3, dt); this.yaw += dy * k; this.pitch += (Math.asin(clamp(this.vel.y / Math.max(this.speed, 1), -0.9, 0.9)) - this.pitch) * k; this.roll += (clamp(-dy * 2.2, -0.5, 0.5) - 0.12 - this.roll) * k; this.flap = 0.35; this.tuck = this.lift = 0;
  }
  cageOut() { this.cage = null; this.speed = FLOCK_SPEED; this.slide = 0; this.hold = 0; if (this.mode === 'gather') this.mode = 'fly'; this.safe = Math.max(this.safe, 6); this.idle = 0; }
  #gather(dt) {
    const age = (performance.now() - this.since) / 1000, wait = this.gT + this.hold - age; // by the clock, so a slow computer is never late to the line
    if (this.gt >= 1 && wait > 0) { this.pos.copy(this.corner.pos); this.pos.y += Math.sin(wait * 3) * 0.4; this.vel.set(0, 0, 0); this.speed = 0; this.yaw = this.corner.yaw; this.pitch += (0.12 - this.pitch) * ease(5, dt); this.roll += -this.roll * ease(5, dt); this.flap = 0.9; this.tuck = this.lift = 0; return; } // hovering in line for the countdown
    this.gt = Math.min(1, age / this.gT); const u = this.gt, k = u * u * u * (u * (u * 6 - 15) + 10), prev = this.pos.clone(); this.pos.lerpVectors(this.from, this.corner.pos, k); this.pos.y += Math.sin(Math.PI * k) * 12;
    this.vel.copy(this.pos).sub(prev).divideScalar(Math.max(dt, 1e-3)); this.speed = lerp(this.speed, FLOCK_SPEED, ease(4, dt)); this.yaw = this.fromYaw + wrapPi(this.corner.yaw - this.fromYaw) * k; this.pitch += -this.pitch * ease(5, dt); this.roll = Math.sin(Math.PI * k) * 0.5 * Math.sign(wrapPi(this.corner.yaw - this.fromYaw) || 1); this.flap = 0.8; this.tuck = this.lift = 0;
    if (u >= 1 && wait <= 0) { this.mode = 'fly'; this.auto = !this.cage && !!this.orbit; this.idle = 0; this.speed = this.cage ? 0 : FLOCK_SPEED; this.su = this.sv = this.slide = 0; this.vel.copy(forward(this.yaw, 0)).multiplyScalar(this.speed); }
  }
  /** In a cage: always facing the other side, and only ever moving across your own half of it, side to side and up and down. */
  #dodge(dt, inp) {
    const { pos: c, r, yaw } = this.cage, X = Math.cos(yaw), Z = -Math.sin(yaw), R = span(r), k = ease(9, dt), mv = this.bird.trick.move; this.yaw = yaw;
    let u = (this.pos.x - c.x) * X + (this.pos.z - c.z) * Z, h = this.pos.y - c.y; const up = clamp(inp.y + (inp.flap ? 1 : 0) - (inp.dive ? 1 : 0), -1, 1); this.su = (this.su || 0) + (inp.x * STRAFE - (this.su || 0)) * k; this.sv = (this.sv || 0) + (up * STRAFE * 0.85 - (this.sv || 0)) * k;
    if (mv?.dash) { if (this.dashed !== mv) { this.bird.boost = Math.max(this.bird.boost || 0, 0.7); this.events.push('dash'); } this.slide = lerp(this.slide || 0, mv.dash * DASH, ease(9, dt)); } else this.slide = (this.slide || 0) * (1 - ease(4, dt)); this.dashed = mv?.dash ? mv : null;
    const u0 = u, h0 = h; u += (this.su + this.slide) * dt; h += this.sv * dt; const l = Math.hypot(u, h / TALL); if (l > R) { u *= R / l; h *= R / l; } // slide along the bars
    this.pos.set(c.x + Math.sin(yaw) * HALF + X * u, c.y + h, c.z + Math.cos(yaw) * HALF + Z * u); const vu = (u - u0) / dt, vh = (h - h0) / dt; this.vel.set(X * vu, vh, Z * vu); this.at = [u / R, h / R / TALL];
    this.roll += (-clamp(vu / STRAFE, -1.2, 1.2) * 0.55 - this.roll) * ease(8, dt); this.pitch += (vh / STRAFE * 0.4 + 0.06 - this.pitch) * ease(8, dt); this.flap += (0.55 + Math.max(0, vh) / STRAFE * 0.4 - this.flap) * ease(6, dt); this.speed = this.tuck = this.lift = this.draft = this.g = this.kick = 0;
  }
  #fly(dt, inp, others) {
    const low = this.pos.y - this.world.surface(this.pos.x, this.pos.z), v = this.speed;
    // Turning: roll in quickly, out gently, and let bank do the steering.
    this.roll += (-inp.x * 1.12 - this.roll) * ease(inp.x ? 4.2 : 2.6, dt);
    this.yaw += Math.sin(this.roll) * 1.28 * Math.pow(50 / Math.max(v, 30), 0.3) * dt;
    let tp = inp.y * 0.95; if (inp.dive) tp = Math.min(tp, 0) * 0.3 - 1.02; else if (!inp.y) tp = inp.flap ? 0.16 : -0.015;
    if (v < 27 && tp > 0.2) tp = lerp(0.1, tp, clamp((v - 20) / 7, 0, 1)); // stalls soften instead of dropping you
    const ahead = this.pos.clone().addScaledVector(forward(this.yaw, 0), v * 0.55), rise = this.world.land(ahead.x, ahead.z) + 5 - (this.pos.y + Math.sin(this.pitch) * v * 0.55);
    if (rise > 0) tp = Math.max(tp, Math.min(1.1, rise / (v * 0.4)));
    if (this.hop > 4) tp = Math.max(tp, Math.min(0.95, Math.atan2(this.hop, v)));
    const thin = this.thin, warp = thin * clamp(((this.open || 0) - 900) * 0.55, 0, 9000), top = lerp(TOP, SPACE_TOP, thin) + warp, soar = ss(low, 150, 900) * clamp(this.pitch * 1.6 - 0.2, 0, 1); // climbing on and on finds a rising wind, the way up to space; the higher, the less air to hold you back or gravity to pull you down
    const old = this.pitch; this.pitch += (tp - this.pitch) * ease(inp.dive ? 2.9 : 2.5, dt); this.g = (this.pitch - old) / Math.max(dt, 1e-3) * v / 60;

    // Pull up out of a dive and the drop comes back as a turbo: the longer the dive, the bigger and longer the push.
    if (this.pitch < -0.35) { this.dive ||= { top: this.pos.y, t: 0 }; this.dive.t = 0; } else if (this.dive) {
      this.dive.t += dt; if (this.pitch > 0.1) { const p = clamp((this.dive.top - this.pos.y - DROP[0]) / (DROP[1] - DROP[0]), 0, 1), fell = this.dive.top - this.pos.y > DROP[0]; this.dive = null; if (fell && !inp.slow) { const secs = 2 + 5 * p; this.kick = (this.kick || 0) + 18 + 72 * p; this.turbo(38 + 115 * p, secs); this.bird.boost = 1; this.fell = p; this.events.push('turbo'); } }
      else if (this.dive.t > 1.6) this.dive = null; // levelled off instead
    }
    this.draft = 0; const f = forward(this.yaw, this.pitch);
    for (const o of others) { const dx = o.x - this.pos.x, dy = o.y - this.pos.y, dz = o.z - this.pos.z, d = Math.hypot(dx, dy, dz); if (d < 17 && d > 0.5 && (dx * f.x + dy * f.y + dz * f.z) / d > 0.25) this.draft = Math.max(this.draft, 1 - d / 17); }
    // Energy: height becomes speed, speed becomes height.
    let extra = 0; this.turbos = this.turbos.filter(b => (b.t -= dt) > 0); for (const b of this.turbos) extra += b.v * ss(b.t, 0, b.trail ? 2 : 1); const cruise = Math.min(top, lerp(CRUISE + 115 * soar, SPACE_CRUISE, thin) + warp + extra * (1 + 1.5 * thin)) + this.draft * 24 + clamp(1 - low / 14, 0, 1) * 10;
    let a = -Math.sin(this.pitch) * (this.pitch < 0 ? (inp.dive ? 66 : 42) : 30 * (1 - 0.8 * soar)) * (1 - thin); if (inp.dive) a += 160 * thin;
    a -= (v - cruise) * (v > cruise ? lerp(inp.dive ? 0.10 : 0.17, 1.6, thin) : 0.55); // out in the open you fly far faster, and slow down again as something gets near
    if (inp.flap) a += 34 * (0.55 + 0.75 * Math.max(0, -Math.cos(this.bird.phase))) * clamp(1.5 - v / 105, 0, 1);
    if (this.kick > 0) { const k = Math.min(this.kick, 80 * dt); this.kick -= k; a += k / Math.max(dt, 1e-3); }
    if (inp.slow) { a = Math.min(a, (SLOW - v) * 1.7); this.kick = 0; this.turbos = []; } // wings out, braking
    this.speed = clamp(v + a * dt, 20, top);
    this.lift += ((inp.flap ? 7.5 : 0) - this.lift) * ease(3, dt);
    const want = inp.flap ? 1 : inp.slow ? 0.72 : inp.dive ? 0 : clamp(0.16 + Math.max(0, this.pitch) * 1.5 + (44 - this.speed) * 0.035 - Math.max(0, this.speed - 60) * 0.02, 0.0, 0.95);
    this.flap += (want - this.flap) * ease(6, dt); this.tuck = inp.slow ? 0 : inp.dive ? 1 : clamp((this.speed - 95) / 60, 0, 0.55);
    this.vel.copy(f).multiplyScalar(this.speed); this.vel.y += this.lift;
    const mv = this.bird.trick.move; if (mv?.surge) this.speed = Math.min(top, this.speed + mv.surge * dt);
    // A barrel roll shoves you to its own side, and you keep sliding a moment after it.
    if (mv?.dash) { if (this.dashed !== mv) { this.bird.boost = Math.max(this.bird.boost || 0, 0.7); this.events.push('dash'); } this.slide = lerp(this.slide || 0, mv.dash * DASH, ease(7, dt)); } else this.slide = (this.slide || 0) * (1 - ease(3, dt)); this.dashed = mv?.dash ? mv : null;
    if (Math.abs(this.slide) > 0.1) { this.vel.x += Math.cos(this.yaw) * this.slide; this.vel.z -= Math.sin(this.yaw) * this.slide; }
    this.pos.addScaledVector(this.vel, dt); this.#edge(dt);
  }
  /** Up to a friend in space: straight up out of the air, then across, round any planet in the way. False once there is nobody to follow. */
  #skyward(dt) {
    const pal = this.pal?.id === this.chase ? this.pal : null; if (pal) { const v = this.palV ||= new THREE.Vector3(); if (this.palAt && this.palFor === pal.id) v.lerp(pal.pos.clone().sub(this.palAt).divideScalar(Math.max(dt, 0.004)).clampLength(0, 150000), ease(2, dt)); else v.set(0, 0, 0); this.palAt = pal.pos.clone(); this.palFor = pal.id; this.palGone = 0; } else if ((this.palGone = (this.palGone || 0) + dt) > 3 || !this.palAt) { this.chase = this.palAt = null; return false; }
    const goal = this.palAt.clone().add({ x: Math.cos(this.yaw) * 30, y: 6, z: -Math.sin(this.yaw) * 30 }), want = goal.clone().sub(this.pos), l = want.length(), y = this.pos.y;
    if (l < 45) { this.homing = false; this.chase = this.palAt = null; this.turbos = []; this.idle = 0; const v = this.palV.length(); this.speed = clamp(v, CRUISE, 9000); if (v > 100) { this.yaw = Math.atan2(-this.palV.x, -this.palV.z); this.pitch = Math.asin(clamp(this.palV.y / v, -0.95, 0.95)); } this.events.push('rejoined'); return true; }
    if (y < 7000 && l > 1500) want.multiplyScalar(0.02).setY(clamp(110 + (y - 300) * 0.28, 110, 1700)); // clear of the hills and the haze first
    else {
      const dir = want.clone().divideScalar(l), root = this.worlds?.group.position; if (root) for (const b of this.worlds.bodies) { const c = b.pos.clone().add(root).sub(this.pos), t = c.dot(dir), r = b.r * 1.35 + 150; if (t < 0 || t > l - b.r * 0.5) continue; const off = dir.clone().multiplyScalar(t).sub(c), miss = off.length(); if (miss < r && t < r * 6) dir.addScaledVector(miss < 1 ? off.set(0, 1, 0) : off.divideScalar(miss), (r - miss) / Math.max(t, r * 0.5) * 1.4).normalize(); }
      want.copy(dir).multiplyScalar(clamp(l * 0.6, 60, 7000)).add(this.palV);
    }
    this.vel.lerp(want, ease(1.8, dt)); this.pos.addScaledVector(this.vel, dt); this.speed = this.vel.length(); const flat = Math.hypot(this.vel.x, this.vel.z), dy = flat > this.speed * 0.15 ? wrapPi(Math.atan2(-this.vel.x, -this.vel.z) - this.yaw) : 0, k = ease(2.5, dt); this.yaw += dy * k; this.pitch += (Math.asin(clamp(this.vel.y / Math.max(this.speed, 1), -0.8, 0.9)) - this.pitch) * k; this.roll += (clamp(-dy * 2, -0.8, 0.8) - this.roll) * k; this.flap = 0.35; this.tuck = 0.4; this.lift = 0; return true;
  }
  /** Home from space: across to above the Earth, then down into the air. */
  #earthward(dt) {
    this.falling = true; const floor = this.world.surface(this.pos.x, this.pos.z) + 170, c = this.space.centre, dx = c.x - this.pos.x, dz = c.z - this.pos.z, flat = Math.hypot(dx, dz), want = new THREE.Vector3(dx, (flat > 1500 && this.pos.y > 4300 ? 7300 : floor - 40) - this.pos.y, dz), l = want.length(); want.multiplyScalar(clamp(l * 0.45, 70, 7000) / l);
    this.vel.lerp(want, ease(1.6, dt)); this.pos.addScaledVector(this.vel, dt); this.speed = this.vel.length(); const dy = flat > 150 ? wrapPi(Math.atan2(-this.vel.x, -this.vel.z) - this.yaw) : 0, k = ease(2.5, dt); this.yaw += dy * k; this.pitch += (Math.asin(clamp(this.vel.y / Math.max(this.speed, 1), -0.8, 0.9)) - this.pitch) * k; this.roll += (clamp(-dy * 2, -0.8, 0.8) - this.roll) * k; this.flap = 0.1; this.tuck = 0.5; this.lift = 0;
    this.#edge(dt); if (this.pos.y < 3000 && this.flock.to || this.pos.y < floor) { this.homing = !!this.flock.to; this.falling = false; this.turbos = []; this.idle = 0; }
  }
  /** The only way down is over the Earth, and not before there is a map to land on. */
  #edge(dt) {
    const c = this.space?.centre; if (!c || this.pos.y < 4300) return; const flat = Math.hypot(this.pos.x - c.x, this.pos.z - c.z), over = Math.max(Math.abs(this.pos.x), Math.abs(this.pos.z)) < 5600, floor = Math.max(4300 + 2700 * ss(flat, 3200, 5200), over ? 0 : 4650), up = floor - this.pos.y; if (up > 0 && this.vel.y < 60) { this.pos.y += up * ease(3, dt); this.pitch += (0.1 - this.pitch) * ease(3, dt); }
  }

  #formation(dt, t, n) {
    // Having flown back to friends, stay by them wherever they roam. Two birds trailing each other would crawl, so then the usual rules decide who leads.
    const to = this.beside ? this.flock.to : null; if (to && to.lead.speed < 36) { if ((this.slow += dt) > 3) this.beside = false; } else this.slow = 0;
    const s = this.station(t, n, to || this.flock), d = s.pos.clone().sub(this.pos), l = d.length();
    const want = s.dir.clone().multiplyScalar(s.speed).add(d.multiplyScalar(Math.min(0.75, 75 / Math.max(l, 1)))); this.#glide(dt, t, n, want, l, s);
  }
  #glide(dt, t, n, want, l, s) {
    this.vel.lerp(want, ease(2.2, dt)); this.pos.addScaledVector(this.vel, dt);
    this.speed = this.vel.length(); const yaw = Math.atan2(-this.vel.x, -this.vel.z), dy = wrapPi(yaw - this.yaw), k = ease(3, dt); this.yaw += dy * k;
    this.pitch += (Math.asin(clamp(this.vel.y / Math.max(this.speed, 1), -0.9, 0.9)) - this.pitch) * k;
    this.roll += (clamp(l < 30 ? s.slotBank + dy : dy * 2.2, -1, 1) - this.roll) * ease(2.2, dt);
    const cyc = Math.sin(t * 0.5 + n * 1.9); this.flap += (clamp(0.34 + cyc * 0.3 + this.pitch * 1.6 + (this.speed - 50) * 0.02, 0, 1) - this.flap) * ease(2, dt); this.tuck = 0; this.lift = 0; this.draft = l < 12 ? 0.6 : 0; this.g = 0;
  }

  #leash(dt) {
    if (this.flock.stray) { // the majority is elsewhere
      if (!this.warned) this.events.push('warn'); this.warned = true; if (!this.homing) this.grace = Math.max(0, this.grace - dt); // already on the way: no need for the wind
      if ((this.grace <= 0 || this.dist > HARD && this.dist < HARD * 2) && this.flock.reachable) this.#sweep();
    } else { this.warned = false; this.grace = Math.min(GRACE, this.grace + dt * 2); }
  }
  #sweep() { this.homing = false; this.bird.trick.stop(); this.combo = []; this.mode = 'return'; this.rt = 0; this.far = this.dist; this.from = this.pos.clone(); this.fromYaw = this.yaw; this.fromVel = this.vel.clone(); this.events.push('return'); }
  #return(dt, t, n) { // a gust lifts the bird over whatever is in the way and sets it down in formation
    const T = 4.2 + Math.min(3, this.far / 9000); this.rt = Math.min(1, this.rt + dt / T); const u = this.rt, s = this.station(t, n), k = u * u * u * (u * (u * 6 - 15) + 10), prev = this.pos.clone();
    const a = this.from.clone().addScaledVector(this.fromVel, Math.min(u * T, 1.2) * (1 - u)); this.pos.copy(a).lerp(s.pos, k); this.pos.y += Math.sin(Math.PI * k) * (40 + Math.min(this.dist, 4000) * 0.05);
    const floor = this.world.surface(this.pos.x, this.pos.z) + 14; this.over = (this.over || 0) + (Math.max(0, floor - this.pos.y) - (this.over || 0)) * ease(7, dt); this.pos.y += this.over;
    this.vel.copy(this.pos).sub(prev).divideScalar(Math.max(dt, 1e-3)); const sp = this.vel.length(); this.speed = lerp(this.speed, Math.min(sp, 260), ease(6, dt));
    if (sp > 5) { const end = ss(u, 0.86, 1), yaw = Math.atan2(-this.vel.x, -this.vel.z), dy = wrapPi(yaw - this.yaw); this.yaw += dy * ease(5, dt); this.yaw += wrapPi(s.yaw - this.yaw) * end; this.pitch = lerp(this.pitch, clamp(this.vel.y / sp, -0.6, 0.6), ease(4, dt)); this.roll = lerp(this.roll, clamp(dy * 1.5, -0.9, 0.9), ease(4, dt)); }
    this.flap = 0.25; this.tuck = Math.sin(Math.PI * u) * 0.7;
    if (u >= 1) { this.mode = 'fly'; this.auto = !this.crashed || !!this.flock.lead || this.flock.onRoute; this.crashed = false; this.safe = 6; this.warned = false; this.grace = GRACE; this.vel.copy(s.dir).multiplyScalar(s.speed); this.speed = s.speed; this.events.push('home'); }
  }
  /** Air pushes up in front of buildings, so birds sweep over rooftops instead of hitting walls. Streets are left alone. */
  #rise(dt) {
    let need = 0; const w = this.world; if (w.roof) { const v = Math.max(20, Math.hypot(this.vel.x, this.vel.z)), dx = this.vel.x / v, dz = this.vel.z / v; for (let s = 2; s < v * 1.25; s += 2.5) { const h = w.roof(this.pos.x + dx * s, this.pos.z + dz * s) + 4 - this.pos.y; if (h > 0) need = Math.max(need, h / Math.max(s - 2, 2) * v - Math.max(0, this.vel.y)); } }
    this.hop = (this.hop || 0) + (Math.min(need, 130) - (this.hop || 0)) * ease(need > this.hop ? 9 : 4, dt); if (this.hop > 0.1) this.pos.y += this.hop * dt;
  }
  #ground(dt) {
    const h = this.world.surface(this.pos.x, this.pos.z), sea = this.world.hasSea && h <= 0; this.low = this.pos.y - h; this.overSea = sea;
    const min = sea ? 1.1 : 2.4; if (this.low < min) { const wall = h - this.world.land(this.pos.x, this.pos.z) > 1 && h + min - this.pos.y > 1.5; this.pos.y = wall ? Math.min(h + min, this.pos.y + 150 * dt) : h + min; if (wall) { this.pitch = lerp(this.pitch, 0.9, ease(6, dt)); this.low = min; return; } if (this.pitch < 0.05) { this.pitch = lerp(this.pitch, 0.12, ease(12, dt)); } this.speed = Math.max(24, this.speed - (sea ? 6 : 22) * dt); this.low = min; }
  }
}

export class ChaseCam {
  constructor(camera) { this.cam = camera; this.dir = new THREE.Vector3(0, 0, -1); this.zoom = 1; this.fov = 62; this.roll = 0; this.orbit = 0; this.shake = 0; this.jolt = 0; this.bump = 0; this.up = 0; this.first = true; }
  update(dt, f, world, aspect) {
    const v = lerp(f.speed, Math.min(110, f.speed / 4), f.thin || 0), tr = f.bird.trick; this.wide = (this.wide || 1) + ((tr.move ? tr.move.wide || 1.1 : 1) - (this.wide || 1)) * ease(3.5, dt); (this.follow ||= new THREE.Vector3()).lerp(tr.offset, ease(11, dt));
    const fwd = forward(f.yaw, f.mode === 'down' ? (f.landed ? -0.32 : -0.25) : f.cage ? 0 : f.pitch * 0.8), k = this.first ? 1 : ease(f.mode === 'return' ? 2.6 : 3.6, dt); this.first = false; if (f.cage && f.at && f.mode === 'fly') { fwd.y = -f.at[1] * 0.2; fwd.applyAxisAngle(THREE.Object3D.DEFAULT_UP, f.at[0] * 0.24); } else if (f.orbit && f.auto) fwd.lerp(f.orbit.pos.clone().sub(f.pos).normalize(), 0.88).normalize(); // circling, it watches the cage
    this.dir.lerp(fwd, k).normalize();
    const s = clamp((v - 40) / 110, 0, 1), box = this.box = (this.box || 0) + ((f.cage ? 1 : 0) - (this.box || 0)) * ease(2.5, dt), hot = this.hot = (this.hot || 0) + (clamp((v - 150) / 200, 0, 1) - (this.hot || 0)) * ease(2, dt), rest = this.rest = (this.rest || 0) + ((f.perch?.set ? 1 : 0) - (this.rest || 0)) * ease(1.2, dt), d = lerp((6.6 + s * 3.2 - hot * 3.6 + rest * 1.6) * f.bird.sp.size, 10, box) * this.zoom * this.wide * (aspect < 0.8 ? 1.35 : 1); // in a cage: higher and further back, looking straight across
    this.bump += (f.lift * 0.03 - this.bump) * ease(5, dt);
    const dir = this.dir.clone(); if (this.orbit) dir.applyAxisAngle(THREE.Object3D.DEFAULT_UP, this.orbit);
    const cam = this.cam; cam.position.copy(f.pos).addScaledVector(dir, -d); cam.position.y += (1.75 - s * 0.4 - hot * 0.35 + 3.4 * box) * this.zoom - this.bump;
    this.shake += (clamp((v - 105) / 85, 0, 1.2) - this.shake) * ease(4, dt); const T = performance.now() / 1000;
    cam.position.x += Math.sin(T * 41) * 0.05 * this.shake; cam.position.y += Math.sin(T * 53 + 1) * 0.05 * this.shake;
    if (this.jolt > 0.01) { this.jolt *= Math.exp(-dt * 7); cam.position.x += Math.sin(T * 67) * 0.3 * this.jolt; cam.position.y += Math.sin(T * 83 + 2) * 0.3 * this.jolt; } else this.jolt = 0; // a hit landing
    cam.position.y = Math.max(cam.position.y, world.land(cam.position.x, cam.position.z) + 1.4);
    if (world.roof && f.mode === 'down' && f.landed) { // narrow streets: look down from above instead
      const a = f.pos, b = cam.position; let shut = false; for (let i = 1; i <= 6; i++) if (world.roof(lerp(a.x, b.x, i / 5), lerp(a.z, b.z, i / 5)) > a.y + 1.5) shut = true; this.above = (this.above || 0) + ((shut ? 1 : 0) - (this.above || 0)) * ease(6, dt); b.lerp({ x: lerp(a.x, b.x, 0.12), y: a.y + 10, z: lerp(a.z, b.z, 0.12) }, this.above); }
    else if (world.roof) { this.above = 0; let k = 1; const a = f.pos, b = cam.position; for (let i = 2; i <= 10; i++) { const u = i / 10; if (world.roof(lerp(a.x, b.x, u), lerp(a.z, b.z, u)) > lerp(a.y, b.y, u) - 0.5) { k = Math.max(0.3, (i - 1.5) / 10); break; } } this.pull = (this.pull ?? 1) + (k - (this.pull ?? 1)) * ease(k < (this.pull ?? 1) ? 16 : 2.5, dt); b.lerpVectors(a, b.clone(), this.pull); if (this.pull < 0.98) b.y += (1 - this.pull) * 1.2; } // come in closer rather than through a wall
    this.roll += ((f.mode === 'down' ? 0 : f.roll * 0.34 * (1 - box * 0.85)) - this.roll) * ease(3, dt); cam.up.set(0, 1, 0);
    const o = this.follow; cam.position.y += o.y * 0.35; const near = Math.min(1, o.length() / 7) * 0.72; // the bigger the move, the more the camera watches the bird itself
    cam.lookAt(f.pos.clone().addScaledVector(dir, (14 + 28 * box) * (1 - (this.above || 0)))
      .add({ x: 0, y: -1.0, z: 0 }).lerp(f.pos.clone().add(o), near)); cam.rotateZ(this.roll);
    const fov = 60 + (f.cage ? 8 : 0) + s * 30 + (aspect < 0.8 ? 12 : 0); this.fov += (fov - this.fov) * ease(3, dt); cam.fov = this.fov - 5 * Math.min(1, this.jolt); cam.updateProjectionMatrix(); cam.updateMatrixWorld();
  }
}
