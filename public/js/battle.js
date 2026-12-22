// What a poop battle looks like: the golden cage, the shots, and the mess they leave.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { ROOM, READY, GRAB, SIGHT, loom, wall, corner } from './battlelist.js';
import { sandwich, glow } from './snacks.js';
import { GRAVITY } from './scoring.js';
import { AIR } from './sky.js';

const V = a => new THREE.Vector3(...a), clamp = THREE.MathUtils.clamp, UP = new THREE.Vector3(0, 1, 0);
let cageGeo; function cage() { // a birdcage: upright bars drawn together at the top, a few hoops, and a ring to hang it by
  if (cageGeo) return cageGeo; const parts = [], bars = 20, bar = 0.5;
  for (let i = 0; i < bars; i++) parts.push(new THREE.TorusGeometry(1, bar / ROOM, 6, 120).rotateY(i / bars * Math.PI));
  for (const y of [-0.72, -0.3, 0.12, 0.54, 0.86]) parts.push(new THREE.TorusGeometry(Math.sqrt(1 - y * y), (bar * 1.25) / ROOM, 6, 120).rotateX(Math.PI / 2).translate(0, y, 0));
  parts.push(new THREE.TorusGeometry(0.085, 0.011, 8, 40).translate(0, 1.085, 0), new THREE.SphereGeometry(0.03, 16, 10).translate(0, 1.005, 0)); return cageGeo = mergeGeometries(parts);
}
let netGeo; const net = () => netGeo ||= mergeGeometries([new THREE.TorusGeometry(1, 0.008, 6, 120), ...[-0.6, -0.2, 0.2, 0.6].flatMap(y => { const l = 2 * Math.sqrt(1 - y * y), g = new THREE.CylinderGeometry(0.0022, 0.0022, l, 5); return [g.clone().translate(y, 0, 0), g.rotateZ(Math.PI / 2).translate(0, y, 0)]; })].map(g => g.toNonIndexed())); // what splits the cage in two
const gilt = () => { // bars right beside the camera melt away instead of filling the view
  const m = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false }); m.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('void main() {', 'varying float vNear;\nvoid main() {').replace('#include <project_vertex>', '#include <project_vertex>\nvNear = -mvPosition.z;'); s.fragmentShader = s.fragmentShader.replace('void main() {', 'varying float vNear;\nvoid main() {').replace('#include <opaque_fragment>', 'diffuseColor.a *= smoothstep(3., 30., vNear);\n#include <opaque_fragment>'); }; return m;
};
const smear = new THREE.SphereGeometry(1, 12, 8);

// Things to grab: a beef, heavy, a soap bubble, a golden egg.
const bubble = r => new THREE.Mesh(new THREE.SphereGeometry(r, 36, 24), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, vertexShader: 'varying vec3 n, v; void main(){ vec4 p = modelViewMatrix * vec4(position, 1.); n = normalize(normalMatrix * normal); v = normalize(-p.xyz); gl_Position = projectionMatrix * p; }', fragmentShader: 'varying vec3 n, v; void main(){ float r = 1. - abs(dot(n, v)); vec3 c = mix(vec3(.5, .85, 1.), vec3(1., .75, .95), .5 + .5 * sin(n.y * 5. + n.x * 3.)); gl_FragColor = vec4(c * (.7 + r), .1 + .75 * pow(r, 2.2)); }' }));
const egg = r => new THREE.Mesh(new THREE.SphereGeometry(r, 28, 20).scale(0.78, 1, 0.78), new THREE.MeshStandardMaterial({ color: '#ffc02e', emissive: '#a35c00', emissiveIntensity: 0.6, metalness: 0.5, roughness: 0.25 }));
function perk(kind) { const g = new THREE.Group(), halo = glow(); g.add(kind === 'rapid' ? sandwich() : kind === 'shield' ? bubble(4.2) : egg(4)); halo.scale.setScalar(1.15); g.add(halo); g.halo = halo; g.scale.setScalar(0.01); return g; }

export class Arena {
  constructor(scene) { this.scene = scene; this.cages = new Map(); this.shots = []; this.stains = []; this.white = new THREE.MeshBasicMaterial(); this.ball = new THREE.SphereGeometry(1, 14, 10); }
  set(b) { let c = this.cages.get(b.id); if (!c) { c = { m: new THREE.Mesh(cage(), gilt()), grow: 0, items: new Map(), shields: new Map() }; c.m.renderOrder = 5; c.m.frustumCulled = false; const w = wall(b, 0); c.net = new THREE.Mesh(net(), c.m.material); c.net.frustumCulled = false; c.net.renderOrder = 5; c.net.rotation.y = Math.atan2(w.x, w.z); this.scene.add(c.m, c.net); this.cages.set(b.id, c); } c.b = b; for (const it of b.items || []) if (!c.items.has(it.id)) { const g = perk(it.kind); this.scene.add(g); c.items.set(it.id, { ...it, g, t: 0 }); } return c; }
  /** Clear away whatever hangs in a cage. */
  #empty(c) { for (const it of c.items.values()) this.scene.remove(it.g); for (const s of c.shields.values()) this.scene.remove(s); c.items.clear(); c.shields.clear(); }
  end(id) { const c = this.cages.get(id); if (c) c.over = true; return c?.b; }
  sync(list) { for (const id of this.cages.keys()) if (!list.some(b => b.id === id)) this.end(id); for (const b of list) this.set(b); }
  /** The match this bird is still fighting in. */
  of(id) { for (const c of this.cages.values()) if (!c.over && c.b.sides.some(s => s.id === id && !s.out)) return c.b; return null; }
  /** This bird's place in the match going on, even if it is already out. */
  side(id) { for (const c of this.cages.values()) if (!c.over) { const s = c.b.sides.find(s => s.id === id); if (s) return s; } return null; }
  get live() { return [...this.cages.values()].filter(c => !c.over).map(c => c.b); }
  throw(m, mine = false) { const ball = new THREE.Mesh(this.ball, m.size > 10 ? this.gold ||= new THREE.MeshBasicMaterial({ color: '#ffc02e' }) : this.white); ball.frustumCulled = false; this.scene.add(ball); this.shots.push({ ...m, ball, from: V(m.from), aim: V(m.aim), age: 0, last: V(m.from), v: new THREE.Vector3() }); if (mine) this.watch = { s: this.shots.at(-1), left: 0.9, cam: null, end: null }; }
  /** Poop Cam for a throw at a bird: ride behind it, then stay a moment on whoever it was meant for. False once there is nothing to see. */
  film(cam, dt, world) {
    const w = this.watch; if (!w || !this.where) return false; const s = w.s, live = this.shots.includes(s) && !s.free, bird = this.where(s.to), b = bird || s.aim.clone().sub({ x: this.off.x, y: 0, z: this.off.z });
    if (!live && (w.left -= dt) <= 0 || w.end && b.distanceTo(w.end) > 60) { this.watch = null; return false; } w.end = b.clone();
    if (live) { const d = b.clone().sub(s.last).setY(0); if (d.lengthSq() > 4) w.dir = d.normalize(); } const dir = w.dir ||= new THREE.Vector3(0, 0, -1), at = live ? s.last : b, want = at.clone().addScaledVector(dir, live ? -6 : -9).add({ x: 0, y: live ? 2.2 : 3, z: 0 });
    if (!w.cam) w.cam = want.clone(); else w.cam.lerp(want, 1 - Math.exp(-dt * 12)); w.cam.y = Math.max(w.cam.y, world.surface(w.cam.x, w.cam.z) + 2.5); cam.position.copy(w.cam); cam.up.set(0, 1, 0); cam.lookAt(at.clone().lerp(b, 0.35)); cam.updateMatrixWorld(); return true;
  }
  /** A shot found its bird, or did not. */
  settle(id, to, hit, n) { const s = this.shots.find(s => n ? s.straight === n : s.id === id && s.to === to && !s.free); if (s) if (hit) s.done = true; else s.free = true; }
  /** Splat on the bird itself. It wears off. */
  stain(bird) {
    const g = new THREE.Group(), [len, fat] = [bird.sp.body[0], bird.sp.body[1]], a = (Math.random() - 0.5) * 1.5, y = Math.cos(a) * fat * 0.92, x = Math.sin(a) * fat * 0.92; g.position.set(x, y, (Math.random() - 0.6) * len * 0.5); g.quaternion.setFromUnitVectors(UP, new THREE.Vector3(x, y, 0).normalize());
    for (let i = 0; i < 6; i++) { const m = new THREE.Mesh(smear, this.white), r = i ? 0.02 + Math.random() * 0.04 : 0.1, q = Math.random() * 6.28; m.scale.set(r, 0.022, r * (1 + Math.random() * 0.5)); if (i) m.position.set(Math.cos(q) * 0.12, -0.012, Math.sin(q) * 0.12); g.add(m); } bird.body.add(g); this.stains.push({ g, t: 25 });
  }
  /** `where(id)` gives a bird's place on screen. */
  update(dt, t, off, cam, where, specks) {
    this.off = off; this.where = where;
    this.white.color.copy(AIR.uSunCol.value).multiplyScalar(0.3).add(AIR.uAmb.value).addScalar(0.12);
    for (const [id, c] of this.cages) {
      c.grow = clamp(c.grow + (c.over ? -dt / 0.8 : dt / 1.6), 0, 1); if (c.over && !c.grow) { this.#empty(c); this.scene.remove(c.m, c.net); c.m.material.dispose(); this.cages.delete(id); continue; }
      const k = c.grow, e = 1 - (1 - k) ** 3; c.m.position.set(c.b.x - off.x, c.b.y + (c.over ? 1 - e : 0) * 30, c.b.z - off.z); c.m.scale.setScalar(c.b.r * (0.55 + 0.45 * e)); c.m.rotation.y = c.b.at + t * 0.02; c.net.position.copy(c.m.position); c.net.scale.copy(c.m.scale);
      c.m.material.color.set('#ffc65c').multiply(this.white.color).multiplyScalar(1.15).addScalar(0.06); c.m.material.opacity = (cam.distanceTo(c.m.position) < c.b.r + 14 ? 0.42 : 0.85) * e; // fainter from inside
      for (const [k, it] of c.items) { const here = !c.over && c.b.items?.some(q => q.id === k); it.t = clamp(it.t + (here ? dt * 2 : -dt * 5), 0, 1); if (!here && !it.t) { this.scene.remove(it.g); c.items.delete(k); continue; } it.g.position.set(it.x - off.x, it.y + Math.sin(t * 1.3 + k % 7) * 1.5, it.z - off.z); it.g.scale.setScalar(Math.max(0.01, it.t * 1.25)); it.g.children[0].rotation.y = t * 1.2; it.g.halo.lookAt(cam); it.g.halo.material.uniforms.t.value = t * 1.5 % 6.2832; }
      for (const s of c.b.sides) { let m = c.shields.get(s.id); const on = s.shield && !c.over && where(s.id); if (on) { if (!m) { m = bubble(2.1); m.renderOrder = 6; this.scene.add(m); c.shields.set(s.id, m); } m.position.copy(on); m.scale.setScalar(loom(on.distanceTo(cam)) * (1 + Math.sin(t * 5) * 0.03)); } else if (m) { this.scene.remove(m); c.shields.delete(s.id); } }
    }
    this.shots = this.shots.filter(s => {
      s.age += dt; const k = s.age / s.time, target = s.short ? null : where(s.to), pos = new THREE.Vector3(); if (s.done) { this.scene.remove(s.ball); return false; }
      if (s.straight) { pos.lerpVectors(s.from, s.aim, k).sub({ x: off.x, y: 0, z: off.z }); s.v.copy(s.aim).sub(s.from).divideScalar(s.time); if (k > 1.5) { this.scene.remove(s.ball); return false; } }
      else if (!s.free && (k <= 1 || !s.short && k < 1.35)) { const end = s.aim.clone().sub({ x: off.x, y: 0, z: off.z }), u = Math.min(1, k); if (target) end.add(target.clone().sub(end).clampLength(0, GRAB)); const from = s.from.clone().sub({ x: off.x, y: 0, z: off.z }); pos.lerpVectors(from, end, u); pos.y += s.loft * 4 * u * (1 - u); s.v.copy(pos).sub(s.last).divideScalar(Math.max(dt, 1e-3)).clampLength(0, 220); if (k > 1) s.v.set(0, 0, 0); }
      else { s.free = true; s.v.y -= GRAVITY * 2 * dt; pos.copy(s.last).addScaledVector(s.v, dt); }
      s.last.copy(pos); s.ball.position.copy(pos); if (s.v.lengthSq() > 1) s.ball.quaternion.setFromUnitVectors(UP, s.v.clone().normalize()); const size = Math.max(0.2, pos.distanceTo(cam) * 0.0095) * (s.size ? s.size / 4 : 1); s.ball.scale.set(size, size * (1.2 + Math.min(1.2, s.v.length() / 90)), size);
      if (Math.random() < dt * 70) specks.add(pos, s.v.clone().multiplyScalar(0.3), 0.6, size * 0.4, 0.6, 1, 6); if (s.age < s.time + 2.5) return true; this.scene.remove(s.ball); return false;
    });
    this.stains = this.stains.filter(s => { if ((s.t -= dt) > 0) { if (s.t < 1) s.g.scale.setScalar(Math.max(0.01, s.t)); return true; } s.g.removeFromParent(); return false; });
  }
  shift(d) { for (const s of this.shots) s.last.sub(d); this.watch?.cam?.sub(d); this.watch?.end?.sub(d); }
  dispose() { for (const c of this.cages.values()) { this.#empty(c); c.m.material.dispose(); } this.cages.clear(); }
}

/** Which bird is in the sights: the one nearest the middle of the view, favouring closer ones. `birds` is [{ id, pos }]. */
export function sights(birds, from, camera, wide) {
  let best = null, v = new THREE.Vector3(); for (const b of birds) {
    const d = b.pos.distanceTo(from); if (d > SIGHT && !wide) continue; v.copy(b.pos).project(camera); if (v.z > 1 || Math.abs(v.x) > (wide ? 1.05 : 0.7) || Math.abs(v.y) > (wide ? 1.05 : 0.75)) continue;
    const w = Math.hypot(v.x, v.y) + d / 400; if (!best || w < best.w) best = { ...b, d, w, x: v.x, y: v.y };
  } return best;
}
export { READY, corner };
