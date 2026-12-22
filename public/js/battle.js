// What a poop battle looks like: the golden cage, the shots, and the mess they leave.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { ROOM, READY, GRAB, SIGHT } from './battlelist.js';
import { GRAVITY } from './scoring.js';
import { AIR } from './sky.js';

const V = a => new THREE.Vector3(...a), clamp = THREE.MathUtils.clamp, UP = new THREE.Vector3(0, 1, 0);
let cageGeo; function cage() { // a birdcage: upright bars drawn together at the top, a few hoops, and a ring to hang it by
  if (cageGeo) return cageGeo; const parts = [], bars = 14, bar = 0.3;
  for (let i = 0; i < bars; i++) parts.push(new THREE.TorusGeometry(1, bar / ROOM, 6, 120).rotateY(i / bars * Math.PI));
  for (const y of [-0.72, -0.3, 0.12, 0.54, 0.86]) parts.push(new THREE.TorusGeometry(Math.sqrt(1 - y * y), (bar * 1.25) / ROOM, 6, 120).rotateX(Math.PI / 2).translate(0, y, 0));
  parts.push(new THREE.TorusGeometry(0.085, 0.011, 8, 40).translate(0, 1.085, 0), new THREE.SphereGeometry(0.03, 16, 10).translate(0, 1.005, 0)); return cageGeo = mergeGeometries(parts);
}
const gilt = () => { // bars right beside the camera melt away instead of filling the view
  const m = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false }); m.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('void main() {', 'varying float vNear;\nvoid main() {').replace('#include <project_vertex>', '#include <project_vertex>\nvNear = -mvPosition.z;'); s.fragmentShader = s.fragmentShader.replace('void main() {', 'varying float vNear;\nvoid main() {').replace('#include <opaque_fragment>', 'diffuseColor.a *= smoothstep(3., 30., vNear);\n#include <opaque_fragment>'); }; return m;
};
const smear = new THREE.SphereGeometry(1, 12, 8);

export class Arena {
  constructor(scene) { this.scene = scene; this.cages = new Map(); this.shots = []; this.stains = []; this.white = new THREE.MeshBasicMaterial(); this.ball = new THREE.SphereGeometry(1, 14, 10); }
  set(b) { let c = this.cages.get(b.id); if (!c) { c = { m: new THREE.Mesh(cage(), gilt()), grow: 0 }; c.m.renderOrder = 5; c.m.frustumCulled = false; this.scene.add(c.m); this.cages.set(b.id, c); } c.b = b; return c; }
  end(id) { const c = this.cages.get(id); if (c) c.over = true; return c?.b; }
  sync(list) { for (const id of this.cages.keys()) if (!list.some(b => b.id === id)) this.end(id); for (const b of list) this.set(b); }
  /** The battle this bird is in. */
  of(id) { for (const c of this.cages.values()) if (!c.over && c.b.sides.some(s => s.id === id)) return c.b; return null; }
  get live() { return [...this.cages.values()].filter(c => !c.over).map(c => c.b); }
  throw(m) { const ball = new THREE.Mesh(this.ball, this.white); ball.frustumCulled = false; this.scene.add(ball); this.shots.push({ ...m, ball, from: V(m.from), aim: V(m.aim), age: 0, last: V(m.from), v: new THREE.Vector3() }); }
  /** A shot found its bird, or did not. */
  settle(id, to, hit) { const s = this.shots.find(s => s.id === id && s.to === to && !s.free); if (s) if (hit) s.done = true; else s.free = true; }
  /** Splat on the bird itself. It wears off. */
  stain(bird) {
    const g = new THREE.Group(), [len, fat] = [bird.sp.body[0], bird.sp.body[1]], a = (Math.random() - 0.5) * 1.5, y = Math.cos(a) * fat * 0.92, x = Math.sin(a) * fat * 0.92; g.position.set(x, y, (Math.random() - 0.6) * len * 0.5); g.quaternion.setFromUnitVectors(UP, new THREE.Vector3(x, y, 0).normalize());
    for (let i = 0; i < 6; i++) { const m = new THREE.Mesh(smear, this.white), r = i ? 0.02 + Math.random() * 0.04 : 0.1, q = Math.random() * 6.28; m.scale.set(r, 0.022, r * (1 + Math.random() * 0.5)); if (i) m.position.set(Math.cos(q) * 0.12, -0.012, Math.sin(q) * 0.12); g.add(m); } bird.body.add(g); this.stains.push({ g, t: 25 });
  }
  /** `where(id)` gives a bird's place on screen. */
  update(dt, t, off, cam, where, specks) {
    this.white.color.copy(AIR.uSunCol.value).multiplyScalar(0.3).add(AIR.uAmb.value).addScalar(0.12);
    for (const [id, c] of this.cages) {
      c.grow = clamp(c.grow + (c.over ? -dt / 0.8 : dt / 1.6), 0, 1); if (c.over && !c.grow) { this.scene.remove(c.m); c.m.material.dispose(); this.cages.delete(id); continue; }
      const k = c.grow, e = 1 - (1 - k) ** 3; c.m.position.set(c.b.x - off.x, c.b.y + (c.over ? 1 - e : 0) * 30, c.b.z - off.z); c.m.scale.setScalar(ROOM * (0.55 + 0.45 * e)); c.m.rotation.y = c.b.at + t * 0.02;
      c.m.material.color.set('#ffc65c').multiply(this.white.color).multiplyScalar(1.15).addScalar(0.06); c.m.material.opacity = 0.85 * e;
    }
    this.shots = this.shots.filter(s => {
      s.age += dt; const k = s.age / s.time, target = s.short ? null : where(s.to), pos = new THREE.Vector3(); if (s.done) { this.scene.remove(s.ball); return false; }
      if (!s.free && (k <= 1 || !s.short && k < 1.35)) { const end = s.aim.clone().sub({ x: off.x, y: 0, z: off.z }), u = Math.min(1, k); if (target) end.add(target.clone().sub(end).clampLength(0, GRAB)); const from = s.from.clone().sub({ x: off.x, y: 0, z: off.z }); pos.lerpVectors(from, end, u); pos.y += s.loft * 4 * u * (1 - u); s.v.copy(pos).sub(s.last).divideScalar(Math.max(dt, 1e-3)).clampLength(0, 220); if (k > 1) s.v.set(0, 0, 0); }
      else { s.free = true; s.v.y -= GRAVITY * 2 * dt; pos.copy(s.last).addScaledVector(s.v, dt); }
      s.last.copy(pos); s.ball.position.copy(pos); if (s.v.lengthSq() > 1) s.ball.quaternion.setFromUnitVectors(UP, s.v.clone().normalize()); const size = Math.max(0.2, pos.distanceTo(cam) * 0.0095); s.ball.scale.set(size, size * (1.2 + Math.min(1.2, s.v.length() / 90)), size);
      if (Math.random() < dt * 70) specks.add(pos, s.v.clone().multiplyScalar(0.3), 0.6, size * 0.4, 0.6, 1, 6); if (s.age < s.time + 2.5) return true; this.scene.remove(s.ball); return false;
    });
    this.stains = this.stains.filter(s => { if ((s.t -= dt) > 0) { if (s.t < 1) s.g.scale.setScalar(Math.max(0.01, s.t)); return true; } s.g.removeFromParent(); return false; });
  }
  shift(d) { for (const s of this.shots) s.last.sub(d); }
  dispose() { for (const c of this.cages.values()) c.m.material.dispose(); this.cages.clear(); }
}

/** Which bird is in the sights: the one nearest the middle of the view, favouring closer ones. `birds` is [{ id, pos }]. */
export function sights(birds, from, camera, wide) {
  let best = null, v = new THREE.Vector3(); for (const b of birds) {
    const d = b.pos.distanceTo(from); if (d > SIGHT) continue; v.copy(b.pos).project(camera); if (v.z > 1 || Math.abs(v.x) > (wide ? 1.05 : 0.7) || Math.abs(v.y) > (wide ? 1.05 : 0.75)) continue;
    const w = Math.hypot(v.x, v.y) + d / 400; if (!best || w < best.w) best = { ...b, d, w, x: v.x, y: v.y };
  } return best;
}
/** Where a fighter starts: facing the other one across the cage. */
export const corner = (b, side) => { const a = b.id % 628 / 100, s = side ? -1 : 1, r = ROOM * 0.62; return { x: b.x + Math.cos(a) * r * s, y: b.y, z: b.z + Math.sin(a) * r * s, yaw: Math.atan2(Math.cos(a) * s, Math.sin(a) * s) }; };
export { READY, ROOM };
