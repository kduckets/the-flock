// The lobby: a small hollow in the clouds where everyone who is in flies about until takeoff.
import * as THREE from 'three';
import { Bird } from './bird.js';
import { TRICKS } from './tricks.js';
import { Clouds } from './sky.js';
import { Ribbons } from './effects.js';

const R = 13, LOW = -3.2, HIGH = 5, { clamp, lerp, smoothstep: ss } = THREE.MathUtils, wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), r2 = v => Math.round(v * 100) / 100;

/** Puffs for the floor and the low wall round the hollow. */
function hollow() {
  let s = 4211; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647, puffs = [];
  const heap = (cx, cy, cz, w, n) => { for (let k = 0; k < n; k++) { const a = rnd() * 6.28, r = Math.sqrt(rnd()), x = cx + Math.cos(a) * r * w, z = cz + Math.sin(a) * r * w, y = cy + (1 - r * r) * rnd() * w * 0.5; puffs.push({ x, y, z, c: 0, cx, cy, cz, w, size: w * (0.4 + 0.3 * rnd()), seed: rnd(), d: 0 }); } };
  for (let i = 0; i < 15; i++) { const a = i / 15 * 6.283 + rnd() * 0.2, r = R + 19 + rnd() * 6; heap(Math.sin(a) * r, -9 + rnd() * 3, Math.cos(a) * r, 8 + rnd() * 4, 10); }
  for (let i = 0; i < 9; i++) { const a = i * 2.4, r = 5 * Math.sqrt(i); heap(Math.sin(a) * r, -17, Math.cos(a) * r, 6 + rnd() * 2, 8); }
  return puffs;
}

/** One bird in the hollow. The walls turn it round gently, and left alone it circles. */
class Guest {
  constructor(scene, look, i) {
    this.bird = new Bird(look); scene.add(this.bird.root); this.ribbons = new Ribbons(scene); this.look = look;
    const a = i * 2.4; this.ring = 5.5 + i % 4 * 1.6; this.level = (i % 3 - 1) * 1.5 + 0.5; this.pos = new THREE.Vector3(Math.sin(a) * this.ring, this.level, Math.cos(a) * this.ring); this.yaw = a - Math.PI / 2;
    this.pitch = this.roll = this.rate = this.call = this.kick = this.side = 0; this.speed = 6; this.flap = 0.5; this.idle = 9; this.heard = -9; this.vel = new THREE.Vector3(); this.want = null;
  }
  trick(k) { this.bird.trick.start(k); }
  step(dt, { x = 0, y = 0, flap, dive, slow } = {}) {
    const p = this.pos, r = Math.hypot(p.x, p.z), home = Math.atan2(p.x, p.z); this.idle = x || y || flap || dive || slow ? 0 : this.idle + dt; let turn = -x * 2.3;
    if (this.idle > 1.5) { turn = clamp(wrap(home - Math.PI / 2 + clamp((r - this.ring) * 0.25, -1, 1) - this.yaw) * 2, -1.3, 1.3); y = clamp((this.level - p.y) * 0.3, -0.5, 0.5); }
    const inward = wrap(home - this.yaw); turn += clamp(inward * 2, -1, 1) * 4.5 * ss(r, R * 0.68, R) * ss(Math.abs(inward), 0.5, 1.5);
    this.rate = lerp(this.rate, turn, 1 - Math.exp(-dt * 6)); this.yaw = wrap(this.yaw + this.rate * dt); this.roll = lerp(this.roll, clamp(this.rate * 0.32, -0.9, 0.9), 1 - Math.exp(-dt * 6));
    this.pitch = lerp(this.pitch, clamp(y * 0.65, -Math.max(0, p.y - LOW) * 0.4, Math.max(0, HIGH - p.y) * 0.4), 1 - Math.exp(-dt * 5));
    this.speed = lerp(this.speed, 6 + (flap ? 4 : 0) + (dive ? 3 : 0) - (slow ? 3.5 : 0), 1 - Math.exp(-dt * 3)); this.kick *= Math.exp(-dt * 2); this.side *= Math.exp(-dt * 3);
    const v = this.speed + this.kick, c = Math.cos(this.pitch), sy = Math.sin(this.yaw), cy = Math.cos(this.yaw); this.flap = slow ? 0.9 : flap ? 1 : 0.45 + Math.max(0, this.pitch) * 0.6;
    p.x += (-sy * c * v + cy * this.side) * dt; p.y += Math.sin(this.pitch) * v * dt; p.z += (-cy * c * v - sy * this.side) * dt; const q = Math.hypot(p.x, p.z); if (q > R) { p.x *= R / q; p.z *= R / q; } p.y = clamp(p.y, LOW, HIGH);
  }
  hear(s, now) { // where a friend says they are
    const p = new THREE.Vector3(s[0], s[1], s[2]); if (this.want && now - this.heard < 0.5) this.vel.lerp(p.clone().sub(this.want).divideScalar(Math.max(now - this.heard, 0.03)).clampLength(0, 16), 0.5); else this.vel.set(0, 0, 0);
    if (!this.want) { this.pos.copy(p); this.yaw = s[3]; } this.want = p; this.heard = now; this.to = s;
  }
  follow(dt) { this.want.addScaledVector(this.vel, dt * 0.8); this.pos.addScaledVector(this.vel, dt).lerp(this.want, 1 - Math.exp(-dt * 8)); const k = 1 - Math.exp(-dt * 10), s = this.to; this.yaw = wrap(this.yaw + wrap(s[3] - this.yaw) * k); this.pitch = lerp(this.pitch, s[4], k); this.roll = lerp(this.roll, s[5], k); this.flap = s[6]; }
  draw(dt, eye) {
    const b = this.bird; b.root.position.copy(this.pos); b.root.rotation.set(this.pitch, this.yaw, this.roll); b.trick.apply(dt, b.root, this.yaw); this.call = Math.max(0, this.call - dt * 2.4);
    b.animate(dt, { flap: this.flap, bank: this.roll, pitch: this.pitch, mouth: Math.max((this.talk || 0) * 1.3, Math.sin(Math.min(1, this.call) * Math.PI)) }); this.ribbons.update(b, b.trick.power * 0.7, eye, dt);
  }
  leave(scene) { scene.remove(this.bird.root); this.ribbons.dispose(); this.el?.remove(); }
}

export class Lounge {
  /** `say` sends to the others; `tags` holds the names; `heard(look)` plays a friend's call. */
  constructor(scene, { me, look, order, say, tags, heard }) {
    Object.assign(this, { scene, id: me, say, tags, heard }); this.guests = new Map(); this.t = this.sent = 0; this.me = new Guest(scene, look, order);
    this.clouds = new Clouds(0, { puffs: hollow(), span: 400 }); scene.add(this.clouds.mesh); this.eye = null; this.aim = new THREE.Vector3(); this.v = new THREE.Vector3();
  }
  /** Who is in: `[{ id, bird }]`, in the order they joined. */
  crew(list, me) {
    this.id = me; list.forEach(({ id, bird, muted }, i) => {
      if (id === me) return; const old = this.guests.get(id); if (old) { old.muted = muted; return; } const g = new Guest(this.scene, bird, i); g.el = document.createElement('div'); g.el.className = 'tag'; g.el.append(document.createElement('span')); g.el.firstChild.textContent = bird.name; this.tags.append(g.el); g.muted = muted; this.guests.set(id, g);
    });
    for (const [id, g] of this.guests) if (!list.some(o => o.id === id)) { g.leave(this.scene); this.guests.delete(id); }
  }
  /** Beaks move and names light up with whoever is talking. */
  voices(voice, camera) {
    this.me.talk = voice.level; for (const [id, g] of this.guests) { g.talk = g.muted ? 0 : voice.peers.get(id)?.level || 0; g.el.classList.toggle('talk', g.talk > 0.12); const v = this.v.copy(g.pos).applyMatrix4(camera.matrixWorldInverse), d = v.length(); voice.place(id, d, d > 0.1 ? clamp(v.x / d, -1, 1) * 0.7 : 0); }
  }
  hear(m) {
    if (m.b) for (const [id, s] of Object.entries(m.b)) this.guests.get(id)?.hear(s, this.t);
    const g = this.guests.get(m.id); if (g && TRICKS[m.k]) g.trick(m.k); if (g && m.call) { g.call = 1; this.heard(g.look); }
  }
  doTrick(k) { if (k === 'uturn') k = 'backflip'; const g = this.me, T = TRICKS[k]; if (!T || g.bird.trick.kind) return; g.trick(k); g.idle = 0; if (T.dash) g.side = T.dash * 9; if (T.kick || T.surge) g.kick = 5; this.say({ k }); } // no room to turn a U
  call() { this.me.call = 1; this.say({ call: 1 }); }
  update(dt, input, camera, W, H) {
    this.t += dt; const me = this.me, p = me.pos; me.step(dt, input);
    for (const g of this.guests.values()) { if (g.want && this.t - g.heard < 1.5) g.follow(dt); else g.step(dt); const d = this.v.copy(p).sub(g.pos), l = d.length(); if (l < 2.6) p.addScaledVector(l > 0.01 ? d.divideScalar(l) : d.set(1, 0, 0), (2.6 - l) * dt * 3); } // a little elbow room
    const wide = W > H, sy = Math.sin(me.yaw), cy = Math.cos(me.yaw), back = wide ? 7.5 : 10, eye = new THREE.Vector3(p.x + sy * back, p.y + 2.3, p.z + cy * back), aim = new THREE.Vector3(p.x - sy * 3, p.y + 0.3, p.z - cy * 3).multiplyScalar(wide ? 0.82 : 0.94); aim.y = p.y + 0.5; const er = Math.hypot(eye.x, eye.z); if (er > R + 4) { eye.x *= (R + 4) / er; eye.z *= (R + 4) / er; }
    if (!this.eye) { this.eye = eye.clone(); this.aim.copy(aim); } this.eye.lerp(eye, 1 - Math.exp(-dt * 2.6)); this.aim.lerp(aim, 1 - Math.exp(-dt * 4));
    camera.up.set(0, 1, 0); camera.zoom = 1; camera.fov = 52; camera.position.copy(this.eye); camera.lookAt(this.aim); camera.clearViewOffset(); camera.updateProjectionMatrix(); camera.updateMatrixWorld();
    me.draw(dt, this.eye); this.clouds.update(camera.position);
    for (const g of this.guests.values()) { g.draw(dt, this.eye); const v = this.v.copy(g.pos); v.y += 1.1; v.project(camera); const on = v.z < 1 && Math.abs(v.x) < 1.1 && Math.abs(v.y) < 1.1; g.el.style.display = on ? '' : 'none'; if (on) g.el.style.transform = `translate(${((v.x + 1) / 2 * W).toFixed(1)}px, ${((1 - v.y) / 2 * H).toFixed(1)}px)`; }
    if (this.t - this.sent > 0.066) { this.sent = this.t; this.say({ s: [p.x, p.y, p.z, me.yaw, me.pitch, me.roll, me.flap].map(r2) }); }
  }
  dispose() { this.me.leave(this.scene); for (const g of this.guests.values()) g.leave(this.scene); this.scene.remove(this.clouds.mesh); this.clouds.mesh.geometry.dispose(); this.clouds.mesh.material.dispose(); }
}
