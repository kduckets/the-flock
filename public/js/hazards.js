// Planes, balloons, meteors and other surprises. Each one's path depends only on what the server sent and the shared
// clock, so every player dodges exactly the same thing. Lengths are world units; time runs from the moment of closest approach.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { featherMaterial, Bird } from './bird.js';
import { HAZARDS, VEER } from './hazardlist.js';

const { clamp, lerp } = THREE.MathUtils, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0);
const random = seed => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
export const paint = (g, hex) => { g = g.index ? g.toNonIndexed() : g; const c = new THREE.Color(hex), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); g.deleteAttribute('uv'); return g; };
export const box = (w, h, d, hex, x = 0, y = 0, z = 0) => paint(new THREE.BoxGeometry(w, h, d).translate(x, y, z), hex);
export const solid = (parts, o = {}) => new THREE.Mesh(mergeGeometries(parts), featherMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.45, ...o }));
const wing = (root, tip, span, sweep, thick, hex, dihedral = 0) => { // one swept panel towards +x
  const s = new THREE.Shape([new THREE.Vector2(0, -root / 2), new THREE.Vector2(span, sweep - tip / 2), new THREE.Vector2(span, sweep + tip / 2), new THREE.Vector2(0, root / 2)]); return paint(new THREE.ExtrudeGeometry(s, { depth: thick, bevelEnabled: false }).rotateX(Math.PI / 2).rotateZ(dihedral), hex);
};
const mirror = g => { const m = g.clone().scale(-1, 1, 1), p = m.attributes; for (const k of ['position', 'normal', 'color']) { const a = p[k].array; for (let i = 0; i < a.length; i += 9) for (let j = 0; j < 3; j++) [a[i + 3 + j], a[i + 6 + j]] = [a[i + 6 + j], a[i + 3 + j]]; } return m; };

/* Models face -z, the way birds do. */
const MODELS = {
  plane() {
    const pts = [[0, -21], [0.9, -20.4], [1.8, -18.6], [2.3, -15.5], [2.4, -10], [2.4, 8], [1.9, 14], [1, 19], [0.25, 22]].map(([r, y]) => new THREE.Vector2(r, y)), parts = [paint(new THREE.LatheGeometry(pts, 28).rotateX(Math.PI / 2), '#f7f4ec')];
    const w = wing(8, 2.4, 20, 9, 0.45, '#dfe4e8', 0.09).translate(1.6, -0.9, -1), t = wing(4, 1.6, 7.5, 3.6, 0.3, '#f2603c', 0.06).translate(0.6, 0.8, 18); parts.push(w, mirror(w), t, mirror(t));
    parts.push(paint(new THREE.ExtrudeGeometry(new THREE.Shape([[0, 0], [5.5, 0], [6.6, 8], [4, 8]].map(p => new THREE.Vector2(...p))), { depth: 0.4, bevelEnabled: false }).rotateY(-Math.PI / 2).translate(0.2, 1.4, 15), '#f2603c'));
    for (const s of [-1, 1]) { parts.push(paint(new THREE.CylinderGeometry(1.25, 1, 4.6, 18).rotateX(Math.PI / 2).translate(s * 7.2, -2, -0.5), '#16304a'), paint(new THREE.TorusGeometry(1.25, 0.2, 8, 20).translate(s * 7.2, -2, -2.8), '#ffc845')); for (let i = 0; i < 22; i++) parts.push(box(0.1, 0.62, 0.5, '#22384f', s * 2.36, 0.55, -13 + i * 1.12)); parts.push(box(0.08, 0.5, 26, '#f2603c', s * 2.4, -0.5, -2)); }
    parts.push(paint(new THREE.SphereGeometry(1.75, 16, 8, 0, 6.29, 0, 1.1).rotateX(-0.9).translate(0, 0.65, -17.6), '#22384f')); return { mesh: solid(parts) };
  },
  helicopter() {
    const parts = [paint(new THREE.SphereGeometry(1, 24, 16).scale(2.3, 2.3, 3.7), '#f2603c'), paint(new THREE.SphereGeometry(1, 20, 14).scale(2.05, 1.9, 2.4).translate(0, 0.3, -1.75), '#1d3c58'), paint(new THREE.CylinderGeometry(0.75, 0.28, 8.5, 12).rotateX(-Math.PI / 2).translate(0, 0.7, 6.6), '#f2603c'), box(0.25, 2.8, 1.5, '#ffc845', 0, 1.9, 10.6), box(3, 0.16, 0.9, '#ffc845', 0, 0.8, 9.4), paint(new THREE.CylinderGeometry(0.3, 0.45, 1.3, 10).translate(0, 2.7, 0), '#22384f')];
    for (const s of [-1, 1]) { parts.push(paint(new THREE.CapsuleGeometry(0.14, 6, 4, 8).rotateX(Math.PI / 2).translate(s * 1.8, -3, -0.3), '#22384f')); for (const z of [-1.6, 1.4]) parts.push(paint(new THREE.CylinderGeometry(0.1, 0.1, 1.7, 6).rotateZ(s * 0.35).translate(s * 1.5, -2.2, z), '#22384f')); }
    const g = new THREE.Group(), rotor = solid([box(16, 0.1, 0.55, '#22384f'), box(0.55, 0.1, 16, '#22384f')]), tail = solid([box(0.08, 3.2, 0.3, '#22384f'), box(0.08, 0.3, 3.2, '#22384f')]), disc = new THREE.Mesh(new THREE.CircleGeometry(8, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#dfe9f2', transparent: true, opacity: 0.16, side: THREE.DoubleSide, depthWrite: false }));
    rotor.position.y = disc.position.y = 3.35; tail.position.set(0.35, 1.9, 10.9); g.add(solid(parts), rotor, tail, disc); return { mesh: g, spin: dt => { rotor.rotation.y += dt * 24; tail.rotation.x += dt * 30; } };
  },
  balloon(R) {
    const sets = [['#f2603c', '#fdf8ee', '#ffc845'], ['#25a3a0', '#fdf8ee', '#16304a'], ['#ffc845', '#e4483a', '#fdf8ee'], ['#7a5cc8', '#ffc845', '#f7a6b8'], ['#2f7fd0', '#fdf8ee', '#f2603c']], set = sets[Math.floor(R() * sets.length)], pts = [[1.6, -11], [3.4, -8.6], [6.6, -4.4], [8.9, 0.4], [9.2, 3.8], [8, 7.4], [5.2, 10], [2, 11.2], [0, 11.5]].map(p => new THREE.Vector2(...p));
    const env = new THREE.LatheGeometry(new THREE.SplineCurve(pts).getPoints(22), 48).toNonIndexed(), P = env.attributes.position, C = new Float32Array(P.count * 3), c = new THREE.Color(), zig = R() < 0.5; for (let i = 0; i < P.count; i += 3) { const x = (P.getX(i) + P.getX(i + 1) + P.getX(i + 2)) / 3, z = (P.getZ(i) + P.getZ(i + 1) + P.getZ(i + 2)) / 3, y = (P.getY(i) + P.getY(i + 1) + P.getY(i + 2)) / 3, a = Math.floor((Math.atan2(z, x) / 6.2832 + 0.5) * 12 + 1e-3); c.set(zig && Math.abs(y - 2) < 2.6 ? set[2] : set[a % 2]); for (let j = 0; j < 3; j++) C.set([c.r, c.g, c.b], (i + j) * 3); }
    env.setAttribute('color', new THREE.BufferAttribute(C, 3)); env.deleteAttribute('uv'); const parts = [env, box(3, 2, 3, '#9a6a3c', 0, -17, 0), box(3.3, 0.35, 3.3, '#6e4826', 0, -16, 0)]; for (const x of [-1.3, 1.3]) for (const z of [-1.3, 1.3]) parts.push(paint(new THREE.CylinderGeometry(0.05, 0.05, 5.2, 5).translate(x, -13.5, z), '#3b2c1e'));
    const g = new THREE.Group(), fire = new THREE.Mesh(new THREE.ConeGeometry(0.55, 2.6, 10).translate(0, -12.6, 0), new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 1.5, 0.35), transparent: true, opacity: 0.9 })); g.add(solid(parts, { roughness: 0.8 }), fire); const o = R() * 9; return { mesh: g, spin: (dt, T) => { fire.visible = Math.sin(T * 1.3 + o) > 0.1; fire.scale.set(1, 0.8 + 0.3 * Math.sin(T * 31), 1); } };
  },
  rock(R, r) {
    const g = new THREE.IcosahedronGeometry(r, 3), P = g.attributes.position, v = V(), s = R() * 9; for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i); const n = v.clone().normalize(); v.multiplyScalar(1 + 0.16 * Math.sin(n.x * 5 + s) * Math.sin(n.y * 6 + s) + 0.1 * Math.sin(n.z * 11 + s)); P.setXYZ(i, v.x, v.y, v.z); } g.computeVertexNormals();
    const grp = new THREE.Group(), core = new THREE.Mesh(paint(g, '#6b4634'), featherMaterial({ vertexColors: true, roughness: 1, emissive: '#ff5a1a', emissiveIntensity: 0.3 })); grp.add(core, trail(r * 1.5, r * 17)); return { mesh: grp, spin: dt => { core.rotation.x += dt * 4; core.rotation.y += dt * 2.6; }, burning: true };
  },
  satellite() {
    const parts = [box(3.4, 3.4, 5, '#d9a441'), box(3.5, 0.3, 5.1, '#8a6420'), paint(new THREE.SphereGeometry(2.2, 20, 8, 0, 6.29, 0, 1.05).rotateX(-Math.PI / 2).translate(0, 0, -1.2), '#eef2f5'), paint(new THREE.CylinderGeometry(0.08, 0.08, 2.4, 6).rotateX(Math.PI / 2).translate(0, 0, -3.8), '#eef2f5')];
    for (const s of [-1, 1]) { parts.push(box(1.6, 0.2, 0.2, '#c8ced4', s * 2.4)); for (let i = 0; i < 3; i++) { parts.push(box(3, 0.12, 4.2, '#1d4f9c', s * (4.8 + i * 3.2))); for (const z of [-1, 0, 1]) parts.push(box(2.9, 0.16, 0.08, '#9fc0ea', s * (4.8 + i * 3.2), 0, z)); } }
    const g = new THREE.Group(), body = solid(parts, { metalness: 0.35, roughness: 0.35 }); g.add(body, trail(3.2, 38)); return { mesh: g, spin: dt => { body.rotation.x += dt * 1.7; body.rotation.z += dt * 1.1; }, burning: true };
  },
  scrap(R) { const g = new THREE.Group(), b = solid([box(1 + R() * 2, 0.3, 1 + R() * 1.6, R() < 0.5 ? '#1d4f9c' : '#d9a441')], { metalness: 0.3 }); g.add(b, trail(0.9, 14)); const k = 3 + R() * 6; return { mesh: g, spin: dt => { b.rotation.x += dt * k; b.rotation.y += dt * k * 0.7; }, burning: true }; },
  drone(R) { // a quadcopter with running lights: green at the front, red behind
    const K = drone.made ||= (() => {
      const dk = '#23272f', gy = '#59626f', w = '#eef2f5', parts = [paint(new THREE.SphereGeometry(1, 20, 12).scale(0.95, 0.42, 1.3), w), paint(new THREE.SphereGeometry(1, 18, 10).scale(0.72, 0.3, 0.9).translate(0, 0.24, 0.1), dk), paint(new THREE.SphereGeometry(0.42, 16, 12).translate(0, -0.45, -0.95), dk), paint(new THREE.CylinderGeometry(0.2, 0.24, 0.2, 14).rotateX(Math.PI / 2).translate(0, -0.47, -1.35), '#2b6fd1')], air = [], front = [], back = [];
      for (const x of [-1, 1]) { for (const z of [-1, 1]) { const X = x * 1.85, Z = z * 1.75; parts.push(paint(new THREE.BoxGeometry(0.26, 0.2, 2.5).rotateY(Math.atan2(X, Z)).translate(X / 2, 0.1, Z / 2), gy), paint(new THREE.CylinderGeometry(0.26, 0.3, 0.55, 12).translate(X, 0.25, Z), dk), paint(new THREE.TorusGeometry(1.25, 0.07, 6, 26).rotateX(Math.PI / 2).translate(X, 0.55, Z), '#f2603c')); air.push(new THREE.CircleGeometry(1.2, 24).rotateX(-Math.PI / 2).translate(X, 0.58, Z)); (z < 0 ? front : back).push(new THREE.SphereGeometry(0.2, 10, 8).translate(X, -0.12, Z)); } parts.push(paint(new THREE.CapsuleGeometry(0.08, 1.9, 4, 8).rotateX(Math.PI / 2).translate(x * 0.75, -0.95, 0), gy), paint(new THREE.CylinderGeometry(0.06, 0.06, 0.7, 6).rotateZ(x * 0.3).translate(x * 0.65, -0.6, 0), gy)); }
      const glow = (r, g, b) => new THREE.MeshBasicMaterial({ color: new THREE.Color(r, g, b) }); return { parts, air: mergeGeometries(air), front: mergeGeometries(front), back: mergeGeometries(back), blur: new THREE.MeshBasicMaterial({ color: '#dfe9f2', transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false }), green: glow(0.3, 3, 0.8), red: glow(3.4, 0.25, 0.2) };
    })(), g = new THREE.Group(), tilt = new THREE.Group(), red = new THREE.Mesh(K.back, K.red), o = R() * 6; tilt.add(solid(K.parts), new THREE.Mesh(K.air, K.blur), new THREE.Mesh(K.front, K.green), red); tilt.rotation.x = -0.22; tilt.scale.setScalar(1.25); g.add(tilt); return { mesh: g, spin: (dt, T) => { red.visible = (T * 1.6 + o) % 1 < 0.6; tilt.rotation.z = Math.sin(T * 2.3 + o) * 0.12; } };
  },
  rival() { const b = new Bird({ species: 'raven', plumage: 'natural', hat: 'none' }), g = new THREE.Group(); b.root.scale.setScalar(1.7); g.add(b.root); return { mesh: g, spin: dt => b.animate(dt, { flap: 0.75, mouth: 0.4 + 0.4 * Math.sin(b.phase * 0.7) }) }; },
};
const drone = {}; // what every drone shares
function trail(r, len) { // fire streaming out behind, towards +z
  const m = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 1, 1, 22, 12, true).rotateX(Math.PI / 2).translate(0, 0, 0.5).scale(r, r, len), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { t: trail.t ||= { value: 0 }, L: { value: len } }, vertexShader: 'varying float k; varying vec2 u; uniform float t, L; void main(){ k = position.z / L; u = position.xy; vec3 p = position; p.xy *= 1. + .16 * sin(k * 26. - t * 34.) * k; gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.); }', fragmentShader: 'varying float k; varying vec2 u; uniform float t; void main(){ float f = pow(clamp(1. - k, 0., 1.), 1.7) * (.75 + .25 * sin(k * 40. - t * 50. + u.x * 2.)); gl_FragColor = vec4(mix(vec3(3.2, 1.9, .6), vec3(1.7, .3, .06), smoothstep(0., .5, k)) * f * .55, f); }' })); m.renderOrder = 5; return m;
}

/** The moving pieces of a hazard. `at(T, out)` gives position T seconds from closest approach; `hit` lists solid spheres [forward, right, up, radius]. */
function plan(h) {
  const R = random(h.seed), f = V(-Math.sin(h.yaw), 0, -Math.cos(h.yaw)), r = V(Math.cos(h.yaw), 0, -Math.sin(h.yaw)), P = V(h.x, h.y, h.z), side = R() < 0.5 ? -1 : 1, put = (o, a, b, c) => o.copy(P).addScaledVector(f, a).addScaledVector(r, b).add({ x: 0, y: c, z: 0 }), flow = h.v; // how far ahead the flock has got by time T
  if (h.kind === 'plane') { const a = side * (1 + R() * 0.7), d = f.clone().multiplyScalar(Math.cos(a)).addScaledVector(r, Math.sin(a)); return [{ model: 'plane', at: (T, o) => o.copy(P).addScaledVector(d, T * 115).add({ x: 0, y: T * T * 0.35, z: 0 }), hit: [[18, 0, 0, 2.2], [13, 0, 0, 2.6], [8, 0, 0, 2.6], [3, 0, 0, 2.6], [-2, 0, 0, 2.6], [-7, 0, 0, 2.6], [-12, 0, 0, 2.4], [-18, 0, 3, 2.6], ...[-1, 1].flatMap(s => [[0, s * 6, -0.8, 2.4], [-3, s * 11, 0, 1.9], [-6, s * 16, 0.6, 1.7], [-8, s * 20, 1, 1.4]])] }]; }
  if (h.kind === 'helicopter') { const w = R() * 6, s0 = Math.sin(w) * 24, c0 = Math.sin(w * 1.7) * 7; return [{ model: 'helicopter', at: (T, o) => put(o, -T * 34, side * (Math.sin(T * 1.05 + w) * 24 - s0), Math.sin(T * 1.6 + w * 1.7) * 7 - c0), hit: [[1, 0, 0, 3], [-4, 0, 0.5, 1.6], [-9, 0, 1, 1.8], [0, 0, 3.2, 3], ...[[5, 0], [-5, 0], [0, 5], [0, -5]].map(([a, b]) => [a, b, 3.3, 2.6])] }]; }
  if (h.kind === 'balloons') return Array.from({ length: 10 }, (_, i) => { const a = i ? 20 + R() * 230 : 0, b = i ? side * (i % 2 ? 1 : -1) * (16 + i * 6.5 + R() * 12) : R() * 8 - 4, c = i ? (R() - 0.5) * 60 : 2, k = R() * 6, sway = R() * 3; return { model: 'balloon', grow: 1.5, level: true, at: (T, o) => put(o, a, b + Math.sin(T * 0.3 + k) * sway, c + Math.min(0, T + 3) * 4 + Math.max(0, T - 6) * 3), hit: [[0, 0, 3, 9.2], [0, 0, -4, 6.6], [0, 0, -9, 3], [0, 0, -16.5, 2.4]] }; });
  if (h.kind === 'rivals') return Array.from({ length: HAZARDS.rivals.pack }, (_, i) => { const row = Math.ceil(i / 2), s = i % 2 ? 1 : -1, k = R() * 6, w = 4 + R() * 5; return { model: 'rival', at: (T, o) => put(o, row * 5.5 - T * 42, s * row * 5.6 + (Math.sin(T * 1.3 + k) - Math.sin(k)) * w * 0.5, Math.sin(T * 1.7 + k) * 2.4), hit: [[0, 0, 0, 1.5]] }; });
  if (h.kind === 'drones') { const spin = side * (0.55 + R() * 0.25), n = HAZARDS.drones.pack; return Array.from({ length: n }, (_, i) => { // two rings turning against each other round a leader, opening and closing as they come
    const inner = i <= 6, k = inner ? (i - 1) / 6 : (i - 7) / (n - 7), a0 = k * Math.PI * 2 + R() * 0.25, w = spin * (inner ? 1 : -0.7), rad = i ? (inner ? 9.5 : 21) : 0, deep = i ? (inner ? 5 : -6) + (R() - 0.5) * 5 : 0, q = R() * 6; return { model: 'drone', at: (T, o) => { const a = a0 + w * T, r2 = rad * (1 + 0.16 * Math.sin(T * 0.9)); return put(o, deep - T * 36, Math.cos(a) * r2, Math.sin(a) * r2 * 0.72 + (Math.sin(T * 2 + q) - (i ? 0 : Math.sin(q))) * 0.7); }, hit: [[0, 0, 0, 2.2]] }; }); }
  const met = h.kind === 'meteors', n = met ? 12 : 12; // falling things, arriving from ahead
  return Array.from({ length: n }, (_, i) => {
    const late = i ? (met ? (R() - 0.3) * 4 : (R() - 0.4) * 1.8) : 0, lat = i ? (R() - 0.5) * (met ? 130 : 84) : 0, size = met ? (i ? 1.8 + R() * 2.2 : 3.6) : 0, sp = met ? 135 : 88, drop = met ? 0.62 + R() * 0.2 : 0.5, sx = side * (met ? 0.35 : 0.5) + (R() - 0.5) * 0.2, big = !met && !i;
    return { model: met ? 'rock' : big ? 'satellite' : 'scrap', size, falls: true, at: (T, o) => { const u = (T - late) * sp; return put(o, flow * late - u * Math.sqrt(1 - drop * drop) * 0.9, lat + u * sx * 0.6, -u * drop); }, hit: big ? [[0, 0, 0, 4], [0, 6, 0, 2.6], [0, -6, 0, 2.6]] : [[0, 0, 0, met ? size * 1.15 : 1.3]] };
  });
}

export class Hazard {
  constructor(h, scene) {
    Object.assign(this, h, { scene, info: HAZARDS[h.kind] }); const R = random(h.seed + 77); this.near = 1e9; this.group = new THREE.Group(); scene.add(this.group);
    this.parts = plan(h).map(p => { const m = MODELS[p.model](R, p.size); m.mesh.traverse(o => o.frustumCulled = false); m.mesh.rotation.order = 'YXZ'; this.group.add(m.mesh); return { ...p, ...m, pos: V(), was: null, dir: V(0, 0, -1) }; });
  }
  #at(p, T, o) { p.at(T, o); if (this.veer) { const u = clamp((T - VEER[0]) / (VEER[1] - VEER[0]), 0, 1), k = u * u * (3 - 2 * u); o.x += this.veer[0] * k; o.y += this.veer[1] * k; o.z += this.veer[2] * k; } return o; }
  /** Move everything. `off` turns shared coordinates into this player's. Returns false once it is over. */
  update(T, dt, clock, off, world, fx) {
    if (trail.t) trail.t.value = clock % 100; const a = V(), b = V();
    for (const p of this.parts) {
      if (p.fall) { const q = p.fall, m = p.mesh; if (p.gone) continue; if (!q.v) q.v = p.dir.clone().multiplyScalar(26).add({ x: 0, y: 5, z: 0 }); q.t += dt; q.v.y -= 34 * dt; p.pos.addScaledVector(q.v, dt); m.position.copy(p.pos); m.rotation.x += dt * 7; m.rotation.z += dt * 4.5; if (p.pos.y < world.surface(p.pos.x, p.pos.z) || q.t > 14) { p.gone = true; m.visible = false; if (q.t < 14) fx.thud?.(p.pos); } continue; }
      this.#at(p, T, a); this.#at(p, T + 0.05, b); p.pos.set(a.x - off.x, a.y, a.z - off.z); p.dir.copy(b).sub(a).normalize(); const floor = world.land(p.pos.x, p.pos.z);
      if (p.falls && !p.gone && p.pos.y < floor) { p.gone = true; p.mesh.visible = false; if (T > -this.info.before + 0.5) fx.boom(p.pos.clone().setY(floor), p.size || 3); }
      if (!p.falls && p.pos.y < floor + 24) p.pos.y = floor + 24;
      const m = p.mesh; m.position.copy(p.pos); if (p.grow) m.scale.setScalar(clamp((T + this.info.before) / p.grow, 0.01, 1) * clamp((this.info.after - T) / p.grow, 0.01, 1));
      if (!p.level) { const yaw = Math.atan2(-p.dir.x, -p.dir.z), turn = p.yaw == null ? 0 : Math.atan2(Math.sin(yaw - p.yaw), Math.cos(yaw - p.yaw)); p.bank = lerp(p.bank || 0, clamp(turn / Math.max(dt, 1e-3) * 0.6, -0.6, 0.6), 0.08); p.yaw = yaw; m.rotation.set(Math.asin(clamp(p.dir.y, -1, 1)), yaw, p.falls ? 0 : p.bank); }
      p.spin?.(dt, clock); if (p.burning && !p.gone && Math.random() < dt * 24) fx.smoke(p.pos, p.size || 1.4);
    }
    return T < this.info.after;
  }
  /** Did this bird touch anything since the last frame? Checks the whole path between frames, so nothing is too fast to count. */
  touches(pos, radius) {
    let hit = false; const r = V(), u = V(), c = V(), rel = V(), step = V();
    for (const p of this.parts) {
      if (p.gone || p.fall) { p.was = null; continue; } r.crossVectors(p.dir, UP).normalize(); u.crossVectors(r, p.dir); if (p.level) { r.set(1, 0, 0); u.copy(UP); } const now = p.hit.map(([f, s, h, R]) => { c.copy(p.pos).addScaledVector(r, s).addScaledVector(u, h); if (!p.level) c.addScaledVector(p.dir, f); return [c.x - pos.x, c.y - pos.y, c.z - pos.z, R]; });
      now.forEach(([x, y, z, R], i) => { rel.set(x, y, z); const w = p.was?.[i]; if (w) { step.set(x - w[0], y - w[1], z - w[2]); const k = clamp(rel.dot(step) / Math.max(step.lengthSq(), 1e-6), 0, 1); rel.addScaledVector(step, -k); } const d = rel.length() - R - radius; this.near = Math.min(this.near, d); if (d < 0) hit = true; }); p.was = now;
    }
    return hit;
  }
  /** Knock one bird out of the sky. It is harmless from now on. */
  drop(i) { const p = this.parts[i]; if (!p || p.fall || p.gone) return null; p.fall = { t: 0 }; p.was = null; return p.pos; }
  /** Where one bird will be `s` seconds from now, in shared coordinates. */
  ahead(i, T) { const p = this.parts[i], a = V(); this.#at(p, T, a); return a; }
  /** The nearest piece still on its way, for the warning arrow. */
  nearest(pos) { return this.parts.filter(p => !p.gone && !p.fall).sort((a, b) => a.pos.distanceToSquared(pos) - b.pos.distanceToSquared(pos))[0]?.pos; }
  dispose() { this.scene.remove(this.group); this.group.traverse(o => { if (o.isMesh && !o.material.isMeshBasicMaterial) o.geometry?.dispose(); }); }
}
