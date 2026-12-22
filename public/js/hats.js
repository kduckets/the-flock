// Hats, modelled around a head of radius 1. y = 0 is roughly the brow line.
import * as THREE from 'three';
import { featherMaterial } from './bird.js';

const mats = new Map();
const mat = (color, roughness = 0.7, metalness = 0) => { const k = color + roughness + metalness; if (!mats.has(k)) mats.set(k, featherMaterial({ color, roughness, metalness, side: THREE.DoubleSide })); return mats.get(k); };
const mesh = (g, m, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); return o; };
const lathe = pts => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), 32);
const cyl = (a, b, h, y) => new THREE.CylinderGeometry(a, b, h, 32).translate(0, y, 0);
const ball = r => new THREE.SphereGeometry(r, 18, 14);
const torus = (r, t, y) => new THREE.TorusGeometry(r, t, 12, 36).rotateX(Math.PI / 2).translate(0, y, 0);
const darker = (c, k) => '#' + new THREE.Color(c).multiplyScalar(k).getHexString();

/** A cone that flops backwards towards its tip. */
function floppy(r, h, bend, seg = 14) {
  const g = new THREE.CylinderGeometry(0.06, r, h, 28, seg, true).translate(0, h / 2, 0), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const t = p.getY(i) / h, a = bend * t * t; const y = p.getY(i), z = p.getZ(i); p.setY(i, y * Math.cos(a * 0.9) - z * Math.sin(a)); p.setZ(i, z * Math.cos(a) + y * Math.sin(a * 0.9)); }
  g.computeVertexNormals(); g.userData.tip = [0, h * Math.cos(bend * 0.9), h * Math.sin(bend * 0.9)]; return g;
}

const HAT = {
  tophat(g, c) { g.add(mesh(lathe([[0, 1.5], [0.78, 1.5], [0.82, 1.44], [0.7, 0.7], [0.74, 0.12], [1.28, 0.06], [1.36, 0.16], [1.3, 0.0], [0.7, 0.02]]), mat(c, 0.45)), mesh(cyl(0.735, 0.76, 0.26, 0.3), mat(darker(c, 0.3), 0.4))); },
  party(g, c) {
    g.add(mesh(new THREE.ConeGeometry(0.72, 1.7, 28, 1, true).translate(0, 0.9, 0), mat(c)), mesh(ball(0.2), mat('#fff6df'), 0, 1.78, 0));
    for (let i = 0; i < 14; i++) { const t = i / 14, a = i * 2.4, r = 0.72 * (1 - t) * 0.98 + 0.02; g.add(mesh(ball(0.085), mat(['#fff6df', '#ffd34d', '#5bd0c2'][i % 3]), Math.cos(a) * r, 0.12 + t * 1.6, Math.sin(a) * r)); }
  },
  santa(g, c) { const f = floppy(0.84, 1.75, 1.35); g.add(mesh(f, mat(c === '#26262e' ? c : c, 0.85)), mesh(torus(0.82, 0.2, 0.05), mat('#fffaf0', 1)), mesh(ball(0.27), mat('#fffaf0', 1), ...f.userData.tip)); },
  wizard(g, c) {
    g.add(mesh(floppy(0.76, 2.2, 0.55), mat(c, 0.8)), mesh(lathe([[0.7, 0.08], [1.35, 0.0], [1.5, 0.05], [1.35, -0.04], [0.7, 0.0]]), mat(c, 0.8)), mesh(torus(0.76, 0.07, 0.14), mat('#ffd34d', 0.35, 0.5)));
    for (const [a, y] of [[0.2, 0.55], [2.2, 0.8], [4.2, 0.6], [1.2, 1.15], [3.3, 1.2], [5.4, 1.0]]) { const r = 0.76 * (1 - y / 2.25) + 0.05, s = mesh(new THREE.OctahedronGeometry(0.1), mat('#ffe48a', 0.3, 0.3), Math.sin(a) * r, y, Math.cos(a) * r + y * y * 0.13); g.add(s); }
  },
  cowboy(g, c) {
    const b = lathe([[0.72, 0.08], [1.2, 0.02], [1.65, 0.1], [1.6, 0.03], [1.2, -0.05], [0.7, 0.0]]), p = b.attributes.position;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i); if (Math.abs(x) > 0.7) p.setY(i, p.getY(i) + (Math.abs(x) - 0.7) ** 1.4 * 0.75); } b.computeVertexNormals();
    const crown = lathe([[0, 0.86], [0.3, 0.98], [0.55, 1.0], [0.66, 0.86], [0.74, 0.05]]); crown.scale(0.92, 1, 1.12);
    g.add(mesh(b, mat(c, 0.8)), mesh(crown, mat(c, 0.8)), mesh(torus(0.75, 0.075, 0.16), mat(darker(c, 0.35))));
  },
  beanie(g, c) {
    const k = lathe([[0.02, 1.0], [0.4, 0.93], [0.7, 0.68], [0.86, 0.3], [0.88, 0.05]]), p = k.attributes.position; for (let i = 0; i < p.count; i++) { const a = Math.atan2(p.getZ(i), p.getX(i)), s = 1 + 0.025 * Math.cos(a * 16); p.setX(i, p.getX(i) * s); p.setZ(i, p.getZ(i) * s); } k.computeVertexNormals();
    g.add(mesh(k, mat(c, 1)), mesh(torus(0.87, 0.14, 0.08), mat('#fff4e2', 1)), mesh(ball(0.3), mat('#fff4e2', 1), 0, 1.15, 0));
  },
  crown(g) {
    const m = mat('#f5c33b', 0.28, 0.75), n = 8, b = new THREE.CylinderGeometry(0.84, 0.74, 0.72, n * 4, 1, true).translate(0, 0.36, 0), p = b.attributes.position; const row = n * 4 + 1;
    for (let i = 0; i < row; i++) { const k = i % 4, h = [1, 0.7, 0.42, 0.7][k]; p.setY(i, 0.72 * h + 0.1); } b.computeVertexNormals(); g.add(mesh(b, m), mesh(torus(0.75, 0.07, 0.03), m));
    for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2; g.add(mesh(ball(0.085), mat(['#e23b52', '#2f7de0', '#28b07a'][i % 3], 0.15), Math.sin(a) * 0.85, 0.86, Math.cos(a) * 0.85), mesh(ball(0.075), mat('#e23b52', 0.15), Math.sin(a + 0.39) * 0.78, 0.18, Math.cos(a + 0.39) * 0.78)); }
  },
  aviator(g, c) {
    const cap = new THREE.SphereGeometry(1.06, 28, 16, 0, Math.PI * 2, 0, Math.PI * 0.5).translate(0, -0.55, 0.1); g.add(mesh(cap, mat('#6b4226', 0.6)));
    for (const s of [1, -1]) { const o = mesh(new THREE.TorusGeometry(0.29, 0.075, 10, 28), mat(c, 0.3, 0.5), s * 0.34, 0.16, -0.86); o.rotation.y = s * -0.42; o.rotation.x = -0.35; const l = mesh(new THREE.SphereGeometry(0.28, 16, 10).scale(1, 1, 0.4), mat('#9fd8e8', 0.05, 0.3)); o.add(l); g.add(o); }
    g.add(mesh(torus(0.99, 0.06, 0.0).rotateX(-0.16), mat('#2c1c12')));
  },
  propeller(g, c) {
    const cols = [c, '#ffd34d', '#3c8be0', '#f4f1e8']; for (let i = 0; i < 8; i++) g.add(mesh(new THREE.SphereGeometry(0.92, 8, 12, i * Math.PI / 4, Math.PI / 4 + 0.01, 0, Math.PI / 2).scale(1, 0.72, 1), mat(cols[i % 4])));
    g.add(mesh(new THREE.CylinderGeometry(0.62, 0.7, 0.05, 24, 1, false, Math.PI * 0.5, Math.PI).translate(0, 0.02, 0), mat(c), 0, 0, -0.62), mesh(cyl(0.035, 0.035, 0.34, 0.8), mat('#c9ccd2', 0.3, 0.7)));
    const s = new THREE.Group(); s.position.y = 0.98; for (const q of [0, 1]) { const b = mesh(new THREE.SphereGeometry(1, 14, 8).scale(0.42, 0.03, 0.13), mat(q ? '#ffd34d' : '#e4572e', 0.4), q ? 0.42 : -0.42); b.rotation.x = q ? 0.35 : -0.35; s.add(b); } s.add(mesh(ball(0.08), mat('#f4f1e8'))); g.add(s); g.userData.spin = s;
  },
  pirate(g, c) {
    const k = mat(c === '#e4572e' ? '#23222a' : c, 0.75), sh = new THREE.Shape(); sh.moveTo(-1.45, 0.1); sh.quadraticCurveTo(-0.9, 0.55, -0.55, 0.95); sh.quadraticCurveTo(0, 1.35, 0.55, 0.95); sh.quadraticCurveTo(0.9, 0.55, 1.45, 0.1); sh.quadraticCurveTo(0, -0.28, -1.45, 0.1);
    const f = new THREE.ExtrudeGeometry(sh, { depth: 0.07, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.03, bevelSegments: 2 }); const a = mesh(f, k, 0, 0.05, -0.68), b = mesh(f, k, 0, 0.05, 0.5); a.rotation.x = 0.2; b.rotation.x = -0.2;
    g.add(a, b, mesh(new THREE.SphereGeometry(0.82, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), k), mesh(ball(0.21).scale(1, 1, 0.45), mat('#f7f3ea'), 0, 0.66, -0.66), mesh(new THREE.BoxGeometry(0.2, 0.14, 0.09), mat('#f7f3ea'), 0, 0.45, -0.70));
    for (const s of [1, -1]) { g.add(mesh(ball(0.055), mat('#1a1a1e'), s * 0.085, 0.67, -0.76)); const o = mesh(new THREE.CapsuleGeometry(0.035, 0.6, 4, 8), mat('#f7f3ea'), 0, 0.36, -0.75); o.rotation.z = s * 1.15; g.add(o); }
  },
  chef(g) { const w = mat('#fffdf6', 0.95); g.add(mesh(cyl(0.76, 0.74, 0.62, 0.3), w)); for (let i = 0; i < 7; i++) { const a = i / 7 * Math.PI * 2; g.add(mesh(ball(0.46), w, Math.cos(a) * 0.52, 0.86 + 0.05 * (i % 2), Math.sin(a) * 0.52)); } g.add(mesh(ball(0.62), w, 0, 1.0, 0)); },
  viking(g, c) {
    const st = mat('#aeb6bf', 0.3, 0.8), br = mat('#c79a3e', 0.35, 0.7); g.add(mesh(new THREE.SphereGeometry(0.94, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2), st), mesh(torus(0.93, 0.09, 0.02), br), mesh(new THREE.TorusGeometry(0.93, 0.07, 8, 24, Math.PI).rotateY(Math.PI / 2), br));
    for (const s of [1, -1]) { const cv = new THREE.CatmullRomCurve3([[0.85, 0.2, 0], [1.3, 0.3, 0], [1.6, 0.7, 0], [1.55, 1.25, 0]].map(([x, y, z]) => new THREE.Vector3(x * s, y, z))); const t = new THREE.TubeGeometry(cv, 18, 0.2, 12), p = t.attributes.position; for (let i = 0; i <= 18; i++) { const ctr = cv.getPointAt(i / 18), k = 1 - (i / 18) * 0.93; for (let j = 0; j <= 12; j++) { const q = i * 13 + j; p.setXYZ(q, ctr.x + (p.getX(q) - ctr.x) * k, ctr.y + (p.getY(q) - ctr.y) * k, ctr.z + (p.getZ(q) - ctr.z) * k); } } t.computeVertexNormals(); g.add(mesh(t, mat('#f3e7cc', 0.5))); }
  },
  flowers(g, c) {
    g.add(mesh(torus(0.86, 0.07, 0.08), mat('#4c7a35'))); const cols = [c, '#fff4e4', '#ffc93f', '#f28bb0'];
    for (let i = 0; i < 9; i++) { const a = i / 9 * Math.PI * 2, f = new THREE.Group(); f.position.set(Math.sin(a) * 0.9, 0.12, Math.cos(a) * 0.9); f.rotation.y = a; for (let k = 0; k < 5; k++) { const b = k / 5 * Math.PI * 2; f.add(mesh(ball(0.13).scale(1, 1, 0.45), mat(cols[i % 4]), Math.cos(b) * 0.14, Math.sin(b) * 0.14, 0.04)); } f.add(mesh(ball(0.085), mat(i % 4 === 2 ? '#a65a1c' : '#ffc93f'), 0, 0, 0.1)); g.add(f); }
  },
  grad(g, c) {
    const k = mat(c, 0.75); g.add(mesh(cyl(0.8, 0.84, 0.5, 0.2), k)); const b = mesh(new THREE.BoxGeometry(1.75, 0.08, 1.75), k, 0, 0.5, 0); b.rotation.y = Math.PI / 4; g.add(b, mesh(ball(0.08), mat('#ffd34d'), 0, 0.57, 0));
    const cv = new THREE.CatmullRomCurve3([[0, 0.57, 0], [0.6, 0.6, 0.2], [0.98, 0.5, 0.35], [1.0, 0.05, 0.4]].map(v => new THREE.Vector3(...v))); g.add(mesh(new THREE.TubeGeometry(cv, 16, 0.03, 6), mat('#ffd34d')), mesh(new THREE.ConeGeometry(0.1, 0.32, 10), mat('#ffd34d'), 1.0, -0.08, 0.4));
  },
  halo(g) { const m = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.9, 1.3, 0.35) }), o = mesh(torus(0.8, 0.075, 0.95), m); o.rotation.x = -0.12; g.add(o); },
};
export function buildHat(id, color) { const g = new THREE.Group(); HAT[id]?.(g, color); return g; }
