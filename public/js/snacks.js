// The sandwich: model, floating, being eaten.
import * as THREE from 'three';
import { SNACK, BITE, STAY } from './snacklist.js';
import { paint, solid } from './hazards.js';

const { clamp } = THREE.MathUtils, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const ball = (x, y, z, rx, ry, rz, hex) => paint(new THREE.SphereGeometry(1, 14, 10).scale(rx, ry, rz).translate(x, y, z), hex);
const turned = (pts, hex) => paint(new THREE.LatheGeometry(new THREE.SplineCurve(pts.map(p => new THREE.Vector2(...p))).getPoints(20), 40), hex);
const slice = (y, r, seed, hex) => { // a thin, ruffled fold of beef
  const g = new THREE.CylinderGeometry(r, r, 0.17, 72, 3), P = g.attributes.position; for (let i = 0; i < P.count; i++) { const x = P.getX(i), z = P.getZ(i), a = Math.atan2(z, x), d = Math.hypot(x, z) / r, k = 1 + d * (0.09 * Math.sin(a * 5 + seed) + 0.05 * Math.sin(a * 11 + seed * 2)); P.setXYZ(i, x * k, P.getY(i) + d * d * 0.2 * Math.sin(a * 9 + seed * 3), z * k); } g.computeVertexNormals(); return paint(g.translate(Math.sin(seed) * 0.15, y, Math.cos(seed) * 0.15), hex);
};
const drip = (a, r, y, len, w, hex) => [ball(Math.sin(a) * r, y, Math.cos(a) * r, w * 1.5, w * 0.7, w * 1.5, hex), ball(Math.sin(a) * (r + 0.12), y - len * 0.5, Math.cos(a) * (r + 0.12), w * 0.75, len * 0.6, w * 0.75, hex), ball(Math.sin(a) * (r + 0.14), y - len, Math.cos(a) * (r + 0.14), w, w * 1.1, w, hex)];

function sandwich() {
  const bun = [turned([[0, -1.75], [2.6, -1.75], [3.3, -1.45], [3.35, -1.05], [3.1, -0.85], [0, -0.85]], '#d58a3a'), turned([[0, -0.86], [3.05, -0.86], [3.1, -0.8], [0, -0.78]], '#f6dfae'), turned([[0, 2.95], [1.4, 2.78], [2.6, 2.2], [3.35, 1.35], [3.3, 0.95], [2.9, 0.82], [0, 0.82]], '#c9762b')], seeds = [];
  for (let i = 0; i < 46; i++) { const a = i * 2.39996, d = Math.sqrt((i + 0.5) / 46) * 2.5, y = 2.98 - (d / 3.35) ** 2.3 * 1.55, g = new THREE.SphereGeometry(1, 8, 6).scale(0.09, 0.07, 0.17).rotateY(i * 1.7).rotateX(d * 0.25).translate(0, y, d).rotateY(a); seeds.push(paint(g, '#fff3d2')); }
  const pinks = ['#b5524f', '#9c3f3c', '#c56a62', '#8a4335', '#b9574f', '#a24a42'], beef = Array.from({ length: 9 }, (_, i) => slice(-0.68 + i * 0.125, 3.35 + (i % 3) * 0.12, i * 1.9 + 1, pinks[i % 6]));
  const c = new THREE.BoxGeometry(5.6, 0.13, 5.6, 14, 1, 14), P = c.attributes.position; for (let i = 0; i < P.count; i++) { const d = Math.hypot(P.getX(i), P.getZ(i)); P.setY(i, P.getY(i) - Math.max(0, d - 2.9) ** 1.5 * 0.55); } c.computeVertexNormals(); const cheese = paint(c.rotateY(0.5).translate(0, 0.62, 0), '#ffe9a6');
  const wet = [paint(new THREE.CylinderGeometry(3.2, 3.3, 0.14, 40).translate(0, 0.76, 0), '#fffdf4')]; for (const [a, l] of [[0.3, 0.7], [1.9, 0.5], [3.3, 0.85], [5, 0.6]]) wet.push(...drip(a, 3.3, 0.72, l, 0.24, '#fffdf4')); for (const [a, l] of [[1.1, 1], [2.6, 0.75], [4.2, 1.05], [5.7, 0.8]]) wet.push(...drip(a, 3.38, 0.55, l, 0.26, '#7a1f10'));
  const g = new THREE.Group(); g.add(solid([...bun, ...seeds], { roughness: 0.55 }), solid([...beef, cheese], { roughness: 0.5 }), solid(wet, { roughness: 0.18 })); return g;
}
const glow = () => { const m = new THREE.Mesh(new THREE.PlaneGeometry(26, 26), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { t: { value: 0 } }, vertexShader: 'varying vec2 u; void main(){ u = uv * 2. - 1.; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: 'varying vec2 u; uniform float t; void main(){ float r = length(u), a = atan(u.y, u.x), k = pow(clamp(1. - r, 0., 1.), 2.) * (.62 + .38 * sin(a * 12. + t)); gl_FragColor = vec4(vec3(1., .72, .28) * k * .75, k); }' })); m.renderOrder = 4; return m; };

/** An open bit of sky ahead of this bird, well clear of the ground. */
export function findSky(world, pos, yaw) {
  for (let i = 0; i < 30; i++) { const a = yaw + (Math.random() - 0.5) * 1.8, d = 420 + Math.random() * 480, x = pos.x - Math.sin(a) * d, z = pos.z - Math.cos(a) * d; if (Math.max(Math.abs(x), Math.abs(z)) > 5400) continue; const y = Math.max(world.surface(x, z) + 60, pos.y - 35 + Math.random() * 80); if (y < world.top + 600) return { x, y, z }; } return null;
}

export class Snacks {
  constructor(scene, layer) { Object.assign(this, { scene, layer }); this.v = V(); }
  set(s) { this.clear(); if (!s) return; const root = new THREE.Group(), body = sandwich(), halo = glow(), el = document.createElement('div'); root.add(body, halo); root.scale.setScalar(0.01); this.scene.add(root); el.className = 'mark snack'; el.innerHTML = '<div><strong></strong><span></span></div>'; el.firstChild.children[0].textContent = SNACK.name; el.firstChild.children[1].textContent = SNACK.pts.toLocaleString('en-US'); this.layer.append(el); this.it = { ...s, root, body, halo, el, grow: 0, was: null }; }
  clear() { const s = this.it; if (!s) return; this.scene.remove(s.root); s.root.traverse(o => { o.geometry?.dispose(); o.material?.dispose(); }); s.el.remove(); this.it = null; }
  /** Someone got to it. `eater` is the bird it vanishes into. */
  eaten(id, eater) { const s = this.it; if (s?.id === id) { s.eater = eater; s.gone = 0.001; s.el.style.display = 'none'; } }
  update(dt, clock, off, cam, W, H, me, fx) { // returns true on the frame this bird reaches it
    const s = this.it; if (!s) return false; const r = s.root, p = r.position; if (clock - s.at > STAY && !s.gone) s.gone = 0.001;
    if (s.gone) { s.gone += dt; if (s.eater) p.lerp(s.eater.position, 1 - Math.exp(-dt * 14)); r.scale.setScalar(Math.max(0.01, 1 - s.gone / 0.35)); if (s.gone > 0.35) { if (s.eater) fx(p); this.clear(); } return false; }
    s.grow = Math.min(1, s.grow + dt * 1.5); r.scale.setScalar(Math.max(0.01, s.grow)); p.set(s.x - off.x, s.y + Math.sin(clock * 1.1) * 2, s.z - off.z); s.body.rotation.set(0.32 + Math.sin(clock * 0.8) * 0.1, clock * 0.9, Math.sin(clock * 0.6) * 0.12); s.halo.quaternion.copy(cam.quaternion); s.halo.material.uniforms.t.value = clock * 1.5 % 6.2832;
    const far = p.distanceTo(cam.position), v = this.v.copy(p).add({ x: 0, y: 6.5, z: 0 }).project(cam), show = v.z < 1 && Math.abs(v.x) < 0.95 && v.y < 0.76 && v.y > -0.66 && far < 2600; r.visible = far < 2600; s.el.style.display = show ? '' : 'none'; if (show) { s.label = { x: (v.x * 0.5 + 0.5) * W, y: (0.5 - v.y * 0.5) * H }; s.el.style.transform = `translate(${s.label.x}px, ${s.label.y}px)`; s.el.style.opacity = clamp((2600 - far) / 500, 0, 1); } else s.label = null;
    if (!me) { s.was = null; return false; } const rel = me.clone().sub(p), was = s.was; s.was = rel.clone(); if (was) { const step = rel.clone().sub(was), k = clamp(-was.dot(step) / Math.max(step.lengthSq(), 1e-6), 0, 1); rel.copy(was).addScaledVector(step, k); } return rel.length() < BITE; // checks the whole path since the last frame
  }
}
