// The ribbon of light between wingmates: bright side by side, gone when they are too far apart to share.
import * as THREE from 'three';
import { AIR } from './sky.js';
import { NEAR } from './allylist.js';

const N = 40, { clamp } = THREE.MathUtils;
const material = () => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uTime: AIR.uTime, uPower: { value: 0 }, uFlash: { value: 0 } },
  vertexShader: 'attribute vec2 at; varying vec2 vAt; varying vec3 vP; void main(){ vAt = at; vP = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }',
  fragmentShader: `varying vec2 vAt; varying vec3 vP; uniform float uTime, uPower, uFlash; void main(){
    float x = vAt.x, y = abs(vAt.y), core = smoothstep(.45, 0., y), halo = smoothstep(1., 0., y); halo *= halo;
    float flow = .72 + .28 * sin(x * 22. - uTime * 5.) * sin(x * 9. + uTime * 2.3), ends = smoothstep(0., .1, x) * smoothstep(1., .9, x);
    vec3 col = mix(vec3(1.5, .78, .3), vec3(1.9, 1.55, 1.), core) * (1. + uFlash * 1.4);
    gl_FragColor = vec4(col, (core * .7 + halo * .4) * flow * ends * uPower * smoothstep(1.5, 7., length(vP - cameraPosition))); }` });

export class Links {
  constructor(scene) { this.scene = scene; this.pairs = []; this.traitors = new Set(); this.live = new Map(); this.a = new THREE.Vector3(); this.b = new THREE.Vector3(); this.c = new THREE.Vector3(); }
  set({ pairs, traitors } = {}) { this.pairs = pairs || []; this.traitors = new Set(traitors); }
  mate(id) { const p = this.pairs.find(p => p.includes(id)); return p ? p[0] === id ? p[1] : p[0] : null; }
  #make() {
    const g = new THREE.BufferGeometry(), at = new Float32Array(N * 4), ix = []; for (let i = 0; i < N; i++) { at.set([i / (N - 1), -1, i / (N - 1), 1], i * 4); if (i < N - 1) ix.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); }
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 6), 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('at', new THREE.BufferAttribute(at, 2)); g.setIndex(ix); const m = new THREE.Mesh(g, material()); m.frustumCulled = false; m.renderOrder = 6; this.scene.add(m); return { m, flash: 0, power: 0 };
  }
  #drop(k) { const l = this.live.get(k); if (!l) return; this.scene.remove(l.m); l.m.geometry.dispose(); l.m.material.dispose(); this.live.delete(k); }
  flash(id) { for (const [k, l] of this.live) if (k.includes(id)) l.flash = 1; this.fresh = id; }
  /** `where(id)` gives a bird, or null if it is not in sight. */
  update(dt, t, where, cam) {
    const keep = new Set(); for (const p of this.pairs) { const k = p.join(); keep.add(k); let l = this.live.get(k); if (!l) { this.live.set(k, l = this.#make()); if (p.includes(this.fresh)) l.flash = 1; } l.p = p; l.flash = Math.max(0, l.flash - dt / 1.6); l.m.material.uniforms.uFlash.value = l.flash; this.#lay(l, t, where, cam, dt); }
    this.fresh = null; for (const k of [...this.live.keys()]) if (!keep.has(k)) this.#drop(k);
  }
  /** Lay the ribbons again for a view of the past, from another camera. */
  place(t, where, cam) { for (const l of this.live.values()) this.#lay(l, t, where, cam, 0); }
  #lay(l, t, where, cam, dt) {
    const A = where(l.p[0]), B = where(l.p[1]), a = this.a, b = this.b; l.m.visible = !!(A && B); if (!l.m.visible) return; a.copy(A.root.position); b.copy(B.root.position); const d = a.distanceTo(b), want = clamp((NEAR - d) / 50, 0, 1); l.power += (want - l.power) * Math.min(1, dt * 4); l.m.material.uniforms.uPower.value = dt ? l.power : Math.max(l.power, want); if (l.m.material.uniforms.uPower.value < 0.01) { l.m.visible = false; return; }
    const P = l.m.geometry.attributes.position, p = this.p ||= new THREE.Vector3(), q = this.q ||= new THREE.Vector3(), v = this.v ||= new THREE.Vector3(), sag = Math.min(5, d * 0.13), at = (x, o) => o.lerpVectors(a, b, x).add({ x: 0, y: -Math.sin(x * Math.PI) * sag + Math.sin(x * 7 - t * 3.1) * Math.sin(x * Math.PI) * Math.min(1, d * 0.03), z: 0 });
    for (let i = 0; i < N; i++) { const x = i / (N - 1); at(x, p); at(x + 0.01, q); v.copy(q).sub(p).cross(this.c.copy(cam).sub(p)).normalize().multiplyScalar(0.34 + p.distanceTo(cam) * 0.0035 + l.flash * 0.5); P.setXYZ(i * 2, p.x - v.x, p.y - v.y, p.z - v.z); P.setXYZ(i * 2 + 1, p.x + v.x, p.y + v.y, p.z + v.z); } P.needsUpdate = true;
  }
  dispose() { for (const k of [...this.live.keys()]) this.#drop(k); }
}
