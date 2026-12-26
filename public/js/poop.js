// Dropping, falling, splatting, and the glowing targets worth aiming for.
import * as THREE from 'three';
import { GRAVITY } from './scoring.js';
import { AIR } from './sky.js';
import { apart } from './citylist.js';
import { flag } from './adrift.js';

const UP = new THREE.Vector3(0, 1, 0), Zp = new THREE.Vector3(0, 0, 1), clamp = THREE.MathUtils.clamp;
const SEG = 64; // steps round the aiming ring
const fmt = n => n.toLocaleString('en-US');

/** Where something let go at `from` with velocity `vel` will land. */
export function predict(world, from, vel) {
  const p = from.clone(), dt = 0.05; let t = 0, vy = vel.y, py = p.y;
  while (t < 14) { py = p.y; vy -= GRAVITY * dt; p.x += vel.x * dt; p.z += vel.z * dt; p.y += vy * dt; t += dt; let s = world.surface(p.x, p.z); const d = world.deck ? world.deck(p.x, p.z) : -1e9; if (d > s && py >= d && p.y <= d) return { hit: p.setY(d), time: t }; if (p.y <= s) { const k = clamp((p.y - s) / Math.min(p.y - py, -1e-4), 0, 1); t -= dt * k; p.x -= vel.x * dt * k; p.z -= vel.z * dt * k; break; } }
  p.y = world.surface(p.x, p.z); return { hit: p, time: t };
}
export const dropVelocity = f => new THREE.Vector3(f.vel.x, f.vel.y * 0.6 - 1, f.vel.z);

function splatShape() { // a lumpy blob with a few flung droplets
  const pts = [], n = 22, lobes = Array.from({ length: n }, (_, i) => 0.62 + 0.2 * Math.sin(i * 1.7 + Math.random()) + (i % 4 === 0 ? 0.3 * Math.random() + 0.12 : 0));
  for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2; pts.push(new THREE.Vector2(Math.cos(a) * lobes[i], Math.sin(a) * lobes[i])); }
  const blob = new THREE.Shape(); blob.moveTo(pts[0].x, pts[0].y); blob.splineThru([...pts.slice(1), pts[0]]); const shapes = [blob]; for (let k = 0; k < 6; k++) { const a = Math.random() * 6.28, r = 1.05 + Math.random() * 0.5, s = new THREE.Shape(); s.absarc(Math.cos(a) * r, Math.sin(a) * r, 0.06 + Math.random() * 0.1, 0, 6.28); shapes.push(s); }
  return new THREE.ShapeGeometry(shapes, 8);
}

export class Droppings {
  constructor(scene, world, specks, sound) {
    Object.assign(this, { scene, world, specks, sound }); this.air = []; this.marks = [];
    this.white = new THREE.MeshBasicMaterial(); this.geo = new THREE.SphereGeometry(1, 14, 10);
    // The aiming ring is draped over the ground, vertex by vertex. A second one on the same points fills up with the throw.
    const mat = () => new THREE.MeshBasicMaterial({ transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide }), pos = new THREE.BufferAttribute(new Float32Array((SEG + 1) * 6), 3).setUsage(THREE.DynamicDrawUsage), idx = []; for (let i = 0; i < SEG; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    const band = (m, at = pos) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', at); g.setIndex(idx); const r = new THREE.Mesh(g, m); r.frustumCulled = false; r.renderOrder = 9; return r; };
    this.ring = band(mat()); this.power = band(mat()); this.power.renderOrder = 10; this.ring.add(this.power); this.ring.visible = false; scene.add(this.ring);
    this.dot = new THREE.Mesh(new THREE.CircleGeometry(0.16, 20), mat()); this.ring.add(this.dot); this.dot.renderOrder = 10;
    this.edge = band(mat(), pos.clone()); this.rim = new THREE.Mesh(this.dot.geometry, this.edge.material); this.edge.material.color.set('#0b1a2c'); this.edge.material.opacity = 0.42; this.edge.renderOrder = this.rim.renderOrder = 8; this.rim.scale.setScalar(1.45); this.dot.add(this.rim); this.ring.add(this.edge); // a soft dark edge, so it shows on pale roofs
  }
  #normal(x, z, y = -1e9) { const w = this.world; if (Math.max(y, w.surface(x, z)) > w.land(x, z) + 1) return new THREE.Vector3(0, 1, 0); const e = 3, n = new THREE.Vector3(w.surface(x - e, z) - w.surface(x + e, z), 2 * e, w.surface(x, z - e) - w.surface(x, z + e)); return n.normalize(); }
  drop(from, vel, hit, time, mine = false, big = false) { const m = new THREE.Mesh(this.geo, this.white); m.frustumCulled = false; this.scene.add(m); this.air.push({ m, from: from.clone(), vel: vel.clone(), hit: hit.clone(), time, t: 0 }); if (mine) this.watch = { m, hit: hit.clone(), dir: vel.clone().setY(0).normalize(), left: time + (big ? 2.6 : 1.9), big, cam: null }; }
  /** This player's latest one hit a bird instead of the ground. */
  lose(id) { const i = this.air.findLastIndex(p => p.id === id); if (i < 0) return; const [p] = this.air.splice(i, 1); this.scene.remove(p.m); if (this.watch?.m === p.m) this.watch = null; }
  /** Chase the player's own drop down to the ground. Returns false once there is nothing to see. */
  film(cam, dt) {
    const w = this.watch; if (!w) return false; if ((w.left -= dt) <= 0) { this.watch = null; return false; }
    const down = w.left < (w.big ? 2.6 : 1.9), at = down ? w.hit : w.m.position, want = at.clone().addScaledVector(w.dir, down ? (w.big ? -38 : -11) : -5).add({ x: 0, y: down ? (w.big ? 22 : 8) : 4.5, z: 0 });
    if (!w.cam) w.cam = want.clone(); else w.cam.add(want.sub(w.cam).multiplyScalar(1 - Math.exp(-dt * 14))); w.cam.y = Math.max(w.cam.y, this.world.surface(w.cam.x, w.cam.z) + 2.5);
    cam.position.copy(w.cam); cam.up.set(0, 1, 0); cam.lookAt(at.clone().lerp(w.hit, down ? 1 : 0.12).add({ x: 0, y: w.big && down ? 10 : 0, z: 0 })); cam.updateMatrixWorld(); return true;
  }
  shift(d, world) { this.world = world; for (const p of this.air) { p.from.sub(d); p.hit.sub(d); } for (const s of this.marks) s.m.position.sub(d); if (this.watch) { this.watch.hit.sub(d); this.watch.cam?.sub(d); } }
  /** Lay the ring where the next one will land. `charge` is how hard it is being thrown (null for a plain drop), `eye` the camera. */
  aim(show, spot, gold, charge = null, eye = null) {
    this.ring.visible = show; if (!show) { this.roofed = null; return; } const w = this.world, held = charge != null, far = held && eye ? spot.distanceTo(eye) : 0, r = Math.max(gold ? 5.5 : 4.5, Math.min(28, far * 0.036)), P = this.ring.geometry.attributes.position, E = this.edge.geometry.attributes.position, base = w.land(spot.x, spot.z), up = Math.max(0, spot.y - base), flat = up > 1; // on a roof or a deck it lies flat; anywhere else it follows the ground and takes no notice of the buildings around it
    this.roofed = this.roofed == null ? up : this.roofed + (up - this.roofed) * 0.3;
    for (let i = 0; i <= SEG; i++) { const a = i / SEG * Math.PI * 2, c = Math.sin(a), s = Math.cos(a); for (const [A, k, q] of [[P, 0, held ? 0.76 : 0.8], [P, 1, 1], [E, 0, held ? 0.64 : 0.68], [E, 1, 1.13]]) { const x = c * r * q, z = s * r * q, y = flat ? 0 : clamp(w.land(spot.x + x, spot.z + z) - base, -r, r); A.setXYZ(i * 2 + k, x, y + 0.6, z); } } P.needsUpdate = E.needsUpdate = true;
    this.ring.position.copy(spot).setY(base + this.roofed); const n = this.#normal(spot.x, spot.z, spot.y); this.dot.position.copy(n).multiplyScalar(0.6); if (held && eye) this.dot.lookAt(eye); else this.dot.quaternion.setFromUnitVectors(Zp, n); this.dot.scale.setScalar(Math.max(r, far * 0.06)); // while held it faces you, so a far landing spot still shows
    this.power.visible = held; if (held) this.power.geometry.setDrawRange(0, Math.round(charge * SEG) * 6);
        const town = w.roof && (flat || [0, 1, 2, 3, 4, 5, 6, 7].some(i => w.roof(spot.x + Math.sin(i * 0.785) * (i % 2 ? 18 : 40), spot.z + Math.cos(i * 0.785) * (i % 2 ? 18 : 40)) > base)), snow = !town && w.kind(spot.x, spot.z) === 'snow'; this.edge.visible = this.rim.visible = !snow; this.edge.material.opacity = town ? 0.72 : 0.3; // white on white would vanish, so on snow it is a soft slate: faint, but there
    this.ring.material.color.set(snow ? (gold ? '#e39a1c' : '#4c6d8f') : gold ? '#ffc845' : '#ffffff').multiplyScalar(snow ? 1 : gold ? 1.6 : 1.1); this.ring.material.opacity = snow ? (gold ? 0.85 : 0.6) : gold ? 0.95 : town ? 0.95 : 0.5;
    this.power.material.color.copy(this.ring.material.color); this.dot.material.color.copy(this.ring.material.color); this.dot.material.opacity = held ? 1 : this.ring.material.opacity; this.power.material.opacity = snow ? 0.85 : 1; if (held) this.ring.material.opacity *= 0.7;
  }
  update(dt, cam) {
    this.white.color.copy(AIR.uSunCol.value).multiplyScalar(0.3).add(AIR.uAmb.value).addScalar(0.12);
    this.air = this.air.filter(p => {
      p.t += dt; const t = Math.min(p.t, p.time), v = p.vel.clone(); v.y -= GRAVITY * t; const pos = p.from.clone().addScaledVector(p.vel, t); pos.y -= GRAVITY * t * t / 2; const k = t / Math.max(p.time, 0.01); pos.lerp(p.hit, k ** 6);
      p.m.position.copy(pos); p.m.quaternion.setFromUnitVectors(UP, v.clone().normalize()); const size = Math.max(0.13, pos.distanceTo(cam) * 0.0045); p.m.scale.set(size, size * (1.3 + v.length() / 60), size);
      if (Math.random() < dt * 40) this.specks.add(pos, v.multiplyScalar(0.7), 0.4, size * 0.35, 0.5, 1, 6);
      if (p.t < p.time) return true; this.scene.remove(p.m); this.#splat(p.hit, cam); return false;
    });
    this.marks = this.marks.filter(s => { s.t += dt; s.m.scale.setScalar(s.r * Math.min(1, 1 - (1 - Math.min(1, s.t * 6)) ** 3) * (s.sea ? 1 + s.t * 0.5 : 1)); s.m.material.opacity = 0.96 * clamp((s.life - s.t) / 3, 0, 1); if (s.t < s.life) return true; this.scene.remove(s.m); s.m.geometry.dispose(); s.m.material.dispose(); return false; });
    for (const s of this.marks) s.m.material.color.copy(this.white.color);
  }
  #splat(hit, cam) {
    const n = this.#normal(hit.x, hit.z, hit.y), m = new THREE.Mesh(splatShape(), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -8, polygonOffsetUnits: -8 })), sea = this.world.ground(hit.x, hit.z) < 0 && hit.y < 2;
    m.position.copy(hit).addScaledVector(n, 0.5); m.quaternion.setFromUnitVectors(Zp, n).multiply(new THREE.Quaternion().setFromAxisAngle(Zp, Math.random() * 6.28)); m.renderOrder = 3; m.scale.setScalar(0.01); this.scene.add(m);
    this.marks.push({ m, t: 0, r: 3.4, life: sea ? 6 : 90, sea }); const d = hit.distanceTo(cam); this.specks.add(hit.clone().addScaledVector(n, 0.6), n.clone().multiplyScalar(9), 6, 0.22, 0.9, 12, 14); this.sound.splat(clamp(1.1 - d / 420, 0.12, 0.8), sea);
  }
}

/** Beams of light over every famous place, with its name and what it is worth. */
export class Landmarks {
  constructor(scene, world, layer) { Object.assign(this, { scene, world, layer }); this.list = []; this.els = Array.from({ length: 7 }, () => { const e = document.createElement('div'); e.className = 'mark'; e.innerHTML = '<div><strong><em></em><small></small></strong><span></span></div>'; e.style.display = 'none'; layer.append(e); return e; }); this.v = new THREE.Vector3(); }
  /** Landmarks arrive in the flock's own coordinates, area by area; show the ones on the current map. */
  add(list) { this.all ||= new Map(); for (const l of list) this.all.set(l.id, l); this.redraw(); }
  shift(world) { this.world = world; this.redraw(); }
  redraw() { const o = this.world.off; this.#set([...(this.all?.values() || [])].map(l => ({ ...l, x: l.x - o.x, z: l.z - o.z })).filter(l => Math.max(Math.abs(l.x), Math.abs(l.z)) < 12000)); }
  #set(list) {
    if (this.mesh) { this.scene.remove(this.mesh); this.mesh.geometry.dispose(); this.mesh.material.dispose(); this.mesh = null; } for (const e of this.els) e.k = null; this.list = list.map(l => ({ ...l, y: this.world.surface(l.x, l.z) })); this.#plant(); const N = list.length; if (!N) return;
    const g = new THREE.InstancedBufferGeometry(), b = new THREE.CylinderGeometry(1, 1, 1, 20, 1, true).translate(0, 0.5, 0); g.index = b.index; g.setAttribute('position', b.attributes.position); const a = new Float32Array(N * 4), c = new Float32Array(N * 4), col = new THREE.Color();
    this.list.forEach((l, i) => { a.set([l.x, l.y - 3, l.z, 60 + Math.min(120, Math.sqrt(l.pts) * 1.3)], i * 4); col.set(l.pts >= 2000 ? '#ffc22e' : l.pts >= 450 ? '#ff7d54' : '#dff1ff'); if (l.by) col.multiplyScalar(0.25); if (l.secret || l.shy) col.setScalar(0); c.set([col.r, col.g, col.b, l.pts >= 2000 ? 2.4 : l.pts >= 450 ? 1.7 : 1.1], i * 4); });
    g.setAttribute('aPos', new THREE.InstancedBufferAttribute(a, 4)); g.setAttribute('aCol', new THREE.InstancedBufferAttribute(c, 4));
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uTime: AIR.uTime },
      vertexShader: 'attribute vec4 aPos, aCol; varying vec3 vC; varying float vA, vY; void main(){ float d = length(aPos.xyz - cameraPosition); vec3 p = vec3(position.x * aCol.a * (1. + d / 700.), position.y * aPos.w, position.z * aCol.a * (1. + d / 700.)) + aPos.xyz; vC = aCol.rgb; vY = position.y; vA = smoothstep(3800., 1500., d) * smoothstep(40., 170., d); gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); }',
      fragmentShader: 'varying vec3 vC; varying float vA, vY; uniform float uTime; void main(){ float a = pow(max(1. - vY, 0.), 1.6) * vA * .3; gl_FragColor = vec4(vC * a, a); }' })); this.mesh.frustumCulled = false; this.mesh.renderOrder = 4; this.scene.add(this.mesh);
  }
  /** Flags on the highest peaks: one model each, kept as the map moves. */
  #plant() { const old = this.flags || new Map(), now = this.flags = new Map(); for (const l of this.list) if (l.flag) { let f = old.get(l.id); old.delete(l.id); if (!f) { f = flag({ value: 1 }, this.light ||= { value: new THREE.Color() }); f.scale.setScalar(0.17); this.scene.add(f); } f.position.set(l.x, l.y, l.z); now.set(l.id, f); } for (const f of old.values()) { this.scene.remove(f); f.traverse(m => { m.geometry?.dispose(); m.material?.dispose(); }); } }
  /** Someone scored this one: dim its beam and show whose it is. */
  claim(id, by) { const full = this.all?.get(id); if (full) full.by ||= by; const l = this.list.find(l => l.id === id); if (!l || l.by) return; l.by = by; const a = this.mesh.geometry.attributes.aCol, i = this.list.indexOf(l); a.setXYZ(i, a.getX(i) * 0.25, a.getY(i) * 0.25, a.getZ(i) * 0.25); a.needsUpdate = true; for (const e of this.els) e.k = null; }
  over(x, z) { return this.list.find(l => apart(l, x, z) < l.r); }
  update(cam, W, H, target, taken = []) {
    if (this.flags?.size) { this.light.value.copy(AIR.uSunCol.value).multiplyScalar(0.3).add(AIR.uAmb.value).addScalar(0.1); for (const f of this.flags.values()) { const dx = cam.position.x - f.position.x, dz = cam.position.z - f.position.z; f.visible = Math.hypot(dx, dz) < 4200; f.rotation.y = Math.atan2(dx, dz); } } // blown round to face whoever is looking
    const c = [], placed = []; for (const l of this.list) { const d = Math.hypot(l.x - cam.position.x, l.z - cam.position.z); if (d > (l.secret ? 260 : l.shy ? 600 : 2600)) continue; const top = this.all?.get(l.id)?.top; this.v.set(l.x, top ?? l.y + (l.flag ? 34 : 14), l.z).project(cam); if (this.v.z > 1 || Math.abs(this.v.x) > 0.96 || this.v.y > 0.72 || this.v.y < -0.62) continue; c.push({ l, d, x: (this.v.x * 0.5 + 0.5) * W, y: (0.5 - this.v.y * 0.5) * H, w: (l === target ? 1e6 : 0) + Math.sqrt(l.pts) * (l.by && !(top && d < 900) ? 30 : 90) / (d + 160) }); }
    c.sort((a, b) => b.w - a.w); for (const k of c) { if (placed.length >= (W < 760 ? 3 : 6)) break; if ([...taken, ...placed].every(p => Math.abs(p.x - k.x) > (p.l?.feet || k.l.feet ? 200 : 150) || Math.abs(p.y - k.y) > 46)) placed.push(k); }
    this.els.forEach((e, i) => { const k = placed[i]; if (!k) { e.style.display = 'none'; return; } e.style.display = ''; e.style.transform = `translate(${k.x}px, ${k.y}px)`; e.style.opacity = clamp(((k.l.shy ? 600 : 2600) - k.d) / (k.l.shy ? 120 : 600), 0, 1); if (e.k !== k.l) { e.k = k.l; const [n, s] = e.firstChild.children; n.firstChild.textContent = k.l.name; n.lastChild.textContent = k.l.feet ? `, ${fmt(k.l.feet)} ft` : ''; s.textContent = k.l.by ? `Claimed by ${k.l.by}` : fmt(k.l.pts); e.classList.toggle('taken', !!k.l.by); } e.classList.toggle('hot', k.l === target); });
  }
}
