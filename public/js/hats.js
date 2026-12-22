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

/** A block letter B, `s` tall, wrapped on to a round front. `at(x, y)` gives how far forward the surface is there. */
function letterB(s, grow, at) {
  const b = new THREE.Shape(), w = grow; b.moveTo(-0.36 - w, -0.5 - w); b.lineTo(0.08, -0.5 - w); b.absarc(0.08, -0.22, 0.28 + w, -Math.PI / 2, Math.PI / 2 - 0.35, false); b.absarc(0.05, 0.25, 0.25 + w, -Math.PI / 2 + 0.55, Math.PI / 2, false); b.lineTo(-0.36 - w, 0.5 + w); b.lineTo(-0.36 - w, 0.34 - w); b.lineTo(-0.26 - w, 0.34 - w); b.lineTo(-0.26 - w, -0.34 + w); b.lineTo(-0.36 - w, -0.34 + w); b.closePath();
  if (!grow) for (const [y, r] of [[-0.22, 0.125], [0.25, 0.1]]) { const h = new THREE.Path(); h.moveTo(-0.08, y - r); h.lineTo(-0.08, y + r); h.lineTo(0.05, y + r); h.absarc(0.05, y, r, Math.PI / 2, -Math.PI / 2, true); h.closePath(); b.holes.push(h); }
  const g = new THREE.ExtrudeGeometry(b, { depth: 0.03, bevelEnabled: false, curveSegments: 10 }), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = -p.getX(i) * s, y = p.getY(i) * s; p.setXYZ(i, x, y, -at(x, y) - p.getZ(i)); } g.computeVertexNormals(); return g;
}
const curve = pts => new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p)));
const pipe = (pts, r, n = 24) => new THREE.TubeGeometry(curve(pts), n, r, 10);

let GLASS;
const HAT = {
  redsox(g) {
    const navy = mat('#0c2340', 0.85), red = '#c8102e', up = y => 0.98 * Math.sqrt(Math.max(0, 1 - (y / 0.86) ** 2)); g.add(mesh(new THREE.SphereGeometry(0.98, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.88, 1), navy), mesh(ball(0.09).scale(1, 0.6, 1), mat(red), 0, 0.88, 0));
    for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2 + 0.52, pts = []; for (let k = 0; k <= 8; k++) { const t = k / 8 * 1.5; pts.push([Math.sin(a) * Math.sin(t) * 0.985, Math.cos(t) * 0.865 + 0.01, Math.cos(a) * Math.sin(t) * 0.985]); } g.add(mesh(pipe(pts, 0.012, 12), mat('#1d3a63', 0.8))); }
    const bill = new THREE.CylinderGeometry(0.93, 0.93, 0.06, 36, 4, false, Math.PI * 0.5, Math.PI), p = bill.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), f = Math.max(0, -z); p.setZ(i, z * 0.92); p.setY(i, p.getY(i) - x * x * 0.24 * (0.4 + f)); } bill.computeVertexNormals(); g.add(mesh(bill, navy, 0, 0.05, -0.62));
    const at = o => (x, y) => { const r = up(y + 0.45); return Math.sqrt(Math.max(0.02, r * r - x * x)) + o; }; g.add(mesh(letterB(0.6, 0.045, at(0.005)), mat('#fff'), 0, 0.45, 0), mesh(letterB(0.6, 0, at(0.03)), mat(red, 0.7), 0, 0.45, 0));
  },
  bruins(g) {
    const K = mat('#16161a', 1), Y = mat('#fcb514', 0.95), ribs = (pts, m) => { const k = lathe(pts), p = k.attributes.position; for (let i = 0; i < p.count; i++) { const s = 1 + 0.02 * Math.cos(Math.atan2(p.getZ(i), p.getX(i)) * 16); p.setX(i, p.getX(i) * s); p.setZ(i, p.getZ(i) * s); } k.computeVertexNormals(); return mesh(k, m); };
    g.add(ribs([[0.02, 1.2], [0.4, 1.13], [0.62, 0.98]], K), ribs([[0.62, 0.98], [0.76, 0.82], [0.83, 0.68]], Y), ribs([[0.83, 0.68], [0.9, 0.4], [0.92, 0.0]], K), ribs([[0.92, -0.06], [1.0, -0.02], [1.02, 0.18], [0.99, 0.4], [0.9, 0.42]], Y)); for (let i = 0; i < 26; i++) { const y = 1 - 2 * (i + 0.5) / 26, r = Math.sqrt(1 - y * y), a = i * 2.4; g.add(mesh(ball(0.13), i % 2 ? Y : K, Math.cos(a) * r * 0.2, 1.36 + y * 0.2, Math.sin(a) * r * 0.2)); }
    const badge = new THREE.Group(); badge.position.set(0, 0.42, -1.0); badge.rotation.x = 0.12; badge.add(mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.06, 32).rotateX(Math.PI / 2), mat('#16161a', 0.8)), mesh(new THREE.TorusGeometry(0.4, 0.045, 10, 36), Y)); for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2 + Math.PI / 8; badge.add(mesh(new THREE.BoxGeometry(0.055, 0.2, 0.05).translate(0, 0.29, 0).rotateZ(a), Y, 0, 0, -0.03)); }
    badge.add(mesh(letterB(0.42, 0.06, () => 0.035), mat('#16161a')), mesh(letterB(0.42, 0, () => 0.06), Y)); g.add(badge);
  },
  bowtie(g, c) { // worn at the throat, not on top
    const o = new THREE.Group(); o.position.set(0, -1.5, -0.8); o.rotation.x = 0.5; const m = mat(c, 0.55), d = mat(darker(c, 0.6), 0.6);
    for (const s of [1, -1]) { const w = new THREE.SphereGeometry(1, 20, 14), p = w.attributes.position; for (let i = 0; i < p.count; i++) { const t = (p.getX(i) + 1) / 2, k = 0.2 + 0.8 * t ** 0.8; p.setXYZ(i, s * (0.06 + t * 0.95), p.getY(i) * k * 0.55 * (1 + 0.12 * t), p.getZ(i) * (0.1 + 0.08 * t)); } w.computeVertexNormals(); g.add(o); o.add(mesh(w, m)); for (const y of [-0.12, 0.12]) o.add(mesh(ball(0.05).scale(4.5, 0.6, 0.6), d, s * 0.36, y, -0.13)); for (const [x, y] of [[0.62, 0.22], [0.62, -0.22], [0.84, 0]]) o.add(mesh(ball(0.075).scale(1, 1, 0.4), mat('#fff6df'), s * x, y, -0.155)); }
    o.add(mesh(ball(0.19).scale(0.85, 1.1, 0.95), d));
  },
  lobster(g) {
    const R = mat('#d63a22', 0.4), D = mat('#a82412', 0.45), K = mat('#120c0c', 0.2), o = new THREE.Group(); o.position.y = 0.42; g.add(o); o.add(mesh(ball(1).scale(0.42, 0.34, 0.62), R, 0, 0.05, -0.12)); for (let i = 0; i < 5; i++) o.add(mesh(ball(1).scale(0.38 - i * 0.045, 0.27 - i * 0.025, 0.17), i % 2 ? D : R, 0, 0.02 - i * i * 0.02, 0.5 + i * 0.2)); for (const a of [-0.7, -0.35, 0, 0.35, 0.7]) { const f = mesh(ball(1).scale(0.12, 0.05, 0.26).translate(0, 0, 0.2), D, 0, -0.36, 1.38); f.rotation.y = a; o.add(f); }
    for (const s of [1, -1]) { o.add(mesh(pipe([[0.3 * s, 0.05, -0.45], [0.72 * s, 0.2, -0.6], [0.92 * s, 0.42, -0.85]], 0.085), R)); const c = new THREE.Group(); c.position.set(0.95 * s, 0.6, -1.0); c.rotation.set(-0.5, 0, -0.25 * s); c.add(mesh(ball(1).scale(0.25, 0.36, 0.16), R), mesh(new THREE.ConeGeometry(0.15, 0.46, 12).scale(1, 1, 0.75).rotateZ(-0.2), R, -0.1, 0.46, 0), mesh(new THREE.ConeGeometry(0.09, 0.38, 12).rotateZ(0.35), D, 0.17, 0.4, 0)); o.add(c); o.add(mesh(pipe([[0.12 * s, 0.2, -0.62], [0.3 * s, 0.75, -0.95], [0.62 * s, 1.1, -0.5], [0.8 * s, 1.15, 0.15]], 0.022), D), mesh(pipe([[0.15 * s, 0.22, -0.58], [0.18 * s, 0.38, -0.66]], 0.04), R), mesh(ball(0.085), K, 0.18 * s, 0.42, -0.68)); for (let i = 0; i < 3; i++) o.add(mesh(pipe([[0.32 * s, 0, -0.2 + i * 0.24], [0.68 * s, 0.1, -0.2 + i * 0.28], [0.84 * s, -0.42, -0.18 + i * 0.32]], 0.04, 12), D)); }
  },
  poop(g) {
    const m = mat('#7a4a26', 0.5), pts = []; for (let i = 0; i <= 90; i++) { const t = i / 90, a = t * Math.PI * 6.4, r = 0.68 * (1 - t) ** 0.8; pts.push([Math.cos(a) * r, 0.14 + t * 1.12, Math.sin(a) * r]); } pts.push([0.1, 1.42, -0.05]); const cv = curve(pts), n = 170, t = new THREE.TubeGeometry(cv, n, 0.3, 12), p = t.attributes.position; for (let i = 0; i <= n; i++) { const c = cv.getPointAt(i / n), k = Math.max(0.04, 1 - (i / n) ** 1.6 * 0.96); for (let j = 0; j <= 12; j++) { const q = i * 13 + j; p.setXYZ(q, c.x + (p.getX(q) - c.x) * k, c.y + (p.getY(q) - c.y) * k, c.z + (p.getZ(q) - c.z) * k); } } t.computeVertexNormals(); g.add(mesh(t, m), mesh(ball(1).scale(0.7, 0.5, 0.7), m, 0, 0.3, 0), mesh(ball(0.3), m, 0.68, 0.14, 0));
    for (const s of [1, -1]) g.add(mesh(ball(0.17), mat('#fff', 0.2), s * 0.24, 0.62, -0.72), mesh(ball(0.085), mat('#1a1010', 0.15), s * 0.23, 0.62, -0.86)); const w = mesh(new THREE.TorusGeometry(0.24, 0.05, 8, 20, Math.PI).rotateZ(Math.PI), mat('#fff', 0.4), 0, 0.33, -0.93); g.add(w);
  },
  duck(g) {
    const Y = mat('#ffd21f', 0.25), O = mat('#f47b20', 0.35), b = new THREE.SphereGeometry(1, 28, 18), p = b.attributes.position; for (let i = 0; i < p.count; i++) { const z = p.getZ(i), y = p.getY(i); p.setXYZ(i, p.getX(i) * 0.66, y * 0.46 + (z > 0.3 ? (z - 0.3) ** 1.5 * 0.55 : 0), z * 0.86); } b.computeVertexNormals(); g.add(mesh(b, Y, 0, 0.46, 0.1), mesh(ball(0.46), Y, 0, 1.18, -0.34), mesh(ball(1).scale(0.25, 0.07, 0.24), O, 0, 1.12, -0.84), mesh(ball(1).scale(0.2, 0.06, 0.18), O, 0, 1.03, -0.8));
    for (const s of [1, -1]) { const w = mesh(ball(1).scale(0.12, 0.25, 0.42), mat('#ffc400', 0.3), s * 0.64, 0.55, 0.2); w.rotation.x = 0.3; g.add(w, mesh(ball(0.075), mat('#14100c', 0.1), s * 0.22, 1.3, -0.71), mesh(ball(0.026), mat('#fff', 0.1), s * 0.2, 1.33, -0.78)); }
  },
  plunger(g, c) { g.add(mesh(lathe([[0.94, -0.05], [0.98, 0.02], [0.92, 0.14], [0.86, 0.4], [0.62, 0.64], [0.3, 0.72], [0.24, 0.9], [0.12, 0.94]]), mat(c, 0.4)), mesh(torus(0.94, 0.06, 0.02), mat(darker(c, 0.6), 0.4)), mesh(cyl(0.085, 0.095, 1.7, 1.7), mat('#c9955a', 0.6)), mesh(ball(0.105), mat('#c9955a', 0.6), 0, 2.55, 0)); },
  cone(g) { const O = mat('#ff6a13', 0.5), W = mat('#fdfdf8', 0.25), r = y => 0.72 - y * 0.335; const seg = (a, b, m) => mesh(new THREE.CylinderGeometry(r(b), r(a), b - a, 32, 1, true).translate(0, (a + b) / 2, 0), m); g.add(mesh(new THREE.BoxGeometry(1.85, 0.13, 1.85), O, 0, 0.05, 0), seg(0.08, 0.5, O), seg(0.5, 0.86, W), seg(0.86, 1.15, O), seg(1.15, 1.4, W), seg(1.4, 1.85, O), mesh(torus(0.1, 0.025, 1.85), O)); },
  hotdog(g) {
    const B = mat('#dd9a4c', 0.75), o = new THREE.Group(); o.position.y = 0.3; o.rotation.y = Math.PI / 2; g.add(o); for (const s of [1, -1]) { const b = mesh(new THREE.CapsuleGeometry(0.33, 1.45, 8, 20).rotateX(Math.PI / 2), B, s * 0.29, 0.02, 0); b.rotation.z = s * -0.3; o.add(b); } o.add(mesh(ball(1).scale(0.5, 0.2, 0.95), mat('#f0cf95', 0.9), 0, -0.08, 0));
    o.add(mesh(new THREE.TubeGeometry(curve([[0, 0.38, -1.22], [0, 0.27, -0.6], [0, 0.25, 0], [0, 0.27, 0.6], [0, 0.38, 1.22]]), 30, 0.22, 14), mat('#b5402a', 0.3)), mesh(ball(0.22), mat('#b5402a', 0.3), 0, 0.38, -1.22), mesh(ball(0.22), mat('#b5402a', 0.3), 0, 0.38, 1.22)); const z = []; for (let i = 0; i <= 26; i++) z.push([Math.sin(i * 1.25) * 0.13, 0.47 + Math.abs(i / 13 - 1) ** 2 * 0.1, -1.05 + i / 26 * 2.1]); o.add(mesh(pipe(z, 0.052, 130), mat('#ffcc1c', 0.3)));
  },
  egg(g) {
    const w = new THREE.CircleGeometry(1, 48, 0).rotateX(-Math.PI / 2), n = new THREE.SphereGeometry(1, 48, 12, 0, Math.PI * 2, 0, Math.PI / 2), p = n.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), a = Math.atan2(z, x), r = Math.hypot(x, z), R = 1.22 + 0.13 * Math.sin(a * 3 + 1) + 0.08 * Math.sin(a * 5); p.setXYZ(i, x * R, 0.44 - (r * R) ** 2 * 0.36 + p.getY(i) * 0.08, z * R); } n.computeVertexNormals(); w.dispose(); g.add(mesh(n, mat('#fffdf5', 0.3)), mesh(ball(1).scale(0.44, 0.3, 0.44), mat('#ffb000', 0.12), 0.05, 0.48, -0.12), mesh(ball(1).scale(0.08, 0.03, 0.05), mat('#fff', 0.05), -0.12, 0.75, -0.26));
  },
  banana(g) {
    const Y = mat('#ffd935', 0.55), I = mat('#fff3bf', 0.8); for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2 + 0.5, cv = curve([[0, 0.85, 0], [0.32, 0.72, 0], [0.82, 0.32, 0], [1.12, -0.22, 0], [1.42, -0.42, 0]]), mk = (r, off, m) => { const t = new THREE.TubeGeometry(cv, 24, r, 10), p = t.attributes.position; for (let i = 0; i <= 24; i++) { const c = cv.getPointAt(i / 24), w = Math.sin(Math.PI * Math.min(1, 0.16 + i / 24 * 0.82)) ** 0.7; for (let j = 0; j <= 10; j++) { const q = i * 11 + j; p.setXYZ(q, c.x + (p.getX(q) - c.x) * w * 0.35, c.y + (p.getY(q) - c.y) * w * 0.3 + off, (p.getZ(q) - c.z) * w * 1.5); } } t.rotateY(a); t.computeVertexNormals(); g.add(mesh(t, m)); }; mk(0.26, 0, Y); mk(0.225, -0.05, I); }
    g.add(mesh(pipe([[0, 0.78, 0], [0.02, 1.05, 0.02], [0.12, 1.32, 0.05]], 0.12), Y), mesh(ball(0.13).scale(1, 0.7, 1), mat('#5b3d18'), 0.13, 1.34, 0.05));
  },
  jester(g, c) {
    const cols = [c, '#ffd34d', darker(c, 0.35)]; g.add(mesh(new THREE.SphereGeometry(0.93, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.62, 1), mat(c)), mesh(torus(0.92, 0.1, 0.03), mat('#ffd34d', 0.4)));
    for (let k = 0; k < 3; k++) { const a = k * Math.PI * 2 / 3 + Math.PI / 6, cv = curve([[0, 0.3, 0], [0.3, 0.95, 0], [0.85, 1.25, 0], [1.35, 0.85, 0], [1.45, 0.45, 0]]), t = new THREE.TubeGeometry(cv, 28, 0.46, 14), p = t.attributes.position; for (let i = 0; i <= 28; i++) { const q0 = cv.getPointAt(i / 28), w = 1 - (i / 28) * 0.88; for (let j = 0; j <= 14; j++) { const q = i * 15 + j; p.setXYZ(q, q0.x + (p.getX(q) - q0.x) * w, q0.y + (p.getY(q) - q0.y) * w, p.getZ(q) * w); } } t.rotateY(a); t.computeVertexNormals(); g.add(mesh(t, mat(cols[k])), mesh(ball(0.17), mat('#f5c33b', 0.25, 0.7), Math.cos(a) * 1.46, 0.36, -Math.sin(a) * 1.46)); }
  },
  sombrero(g, c) {
    g.add(mesh(lathe([[0, 1.42], [0.2, 1.4], [0.36, 1.22], [0.56, 0.62], [0.76, 0.14], [1.2, 0.04], [1.75, 0.16], [2.02, 0.46], [2.06, 0.5], [2.0, 0.44], [1.72, 0.09], [1.2, -0.03], [0.72, 0.02]]), mat(c, 0.8)), mesh(torus(0.72, 0.075, 0.26), mat('#fff4e2')), mesh(torus(2.03, 0.05, 0.49), mat('#ffd34d', 0.5)));
    const cols = ['#ffd34d', '#fff4e2', '#2a9d74', '#e4572e'].filter(k => k !== c); for (let i = 0; i < 24; i++) { const a = i / 24 * Math.PI * 2; g.add(mesh(ball(0.085), mat(cols[i % cols.length]), Math.sin(a) * 1.68, i % 2 ? 0.16 : 0.18, Math.cos(a) * 1.68)); } for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2; g.add(mesh(ball(0.075), mat('#fff4e2'), Math.sin(a) * 2.06, 0.38, Math.cos(a) * 2.06)); }
  },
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
  headset(g, c) { // over the top, a cup on each ear, and a microphone by the beak
    const K = mat('#24262c', 0.45), P = mat('#3a3d45', 0.95), C = mat(c, 0.35), S = mat('#c9ccd2', 0.3, 0.7), Y = -0.5, arc = (r, t, w, from, to) => { const pts = []; for (let i = 0; i <= 20; i++) { const a = from + (to - from) * i / 20; pts.push([Math.cos(a) * r, Y + Math.sin(a) * r, 0]); } return pipe(pts, t, 40).scale(1, 1, w); };
    g.add(mesh(arc(1.2, 0.075, 2.4, 0.12, Math.PI - 0.12), K), mesh(arc(1.27, 0.04, 2.6, 0.75, Math.PI - 0.75), C), mesh(arc(1.11, 0.07, 2.2, 1.0, Math.PI - 1.0), P));
    for (const s of [1, -1]) { const e = new THREE.Group(); e.position.set(s * 1.06, Y - 0.05, 0); const disc = (r, h, x, m) => e.add(mesh(new THREE.CylinderGeometry(r, r, h, 32).rotateZ(Math.PI / 2), m, s * x, 0, 0)); e.add(mesh(new THREE.TorusGeometry(0.33, 0.13, 12, 32).rotateY(Math.PI / 2), P)); disc(0.44, 0.16, 0.16, K); disc(0.34, 0.05, 0.26, C); disc(0.12, 0.05, 0.29, S); g.add(e); }
    g.add(mesh(pipe([[1.24, -0.68, -0.2], [1.28, -0.95, -0.6], [1.08, -1.14, -1.1], [0.66, -1.18, -1.45]], 0.04, 30), K), mesh(ball(0.15).scale(1.25, 1, 1), P, 0.6, -1.18, -1.48), mesh(ball(0.07), C, 1.25, -0.72, -0.26));
  },
  potter(g, c, eye = { x: 0.76, y: 0.23, z: -0.44 }) { // round wire rims, one round each eye wherever this bird keeps them, and tape on the bridge
    const K = mat('#17171b', 0.35, 0.3), W = 0.042, R = 0.4, glass = GLASS ||= new THREE.MeshStandardMaterial({ color: '#dff1ff', transparent: true, opacity: 0.2, roughness: 0.05, depthWrite: false }), front = new THREE.Vector3(0, 0, -1), n = new THREE.Vector3(eye.x, eye.y * 0.6, eye.z).normalize(), at = new THREE.Vector3(eye.x, eye.y, eye.z).normalize().multiplyScalar(1.13), look = n.clone().lerp(front, 0.22).normalize();
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), look), rim = a => new THREE.Vector3(Math.cos(a) * R, Math.sin(a) * R, 0).applyQuaternion(q).add(at), pts = Array.from({ length: 48 }, (_, i) => rim(i / 48 * Math.PI * 2)), inner = pts.reduce((a, p) => p.x - p.y * 0.35 < a.x - a.y * 0.35 ? p : a), outer = pts.reduce((a, p) => p.z + p.y * 0.3 > a.z + a.y * 0.3 ? p : a);
    for (const s of [1, -1]) { const e = new THREE.Group(), o = mesh(new THREE.TorusGeometry(R, W, 10, 44), K), l = mesh(new THREE.CircleGeometry(R, 32), glass); e.position.set(at.x * s, at.y, at.z); e.quaternion.set(q.x, q.y * s, q.z * s, q.w); e.add(o, l); g.add(e, mesh(pipe([[outer.x * s, outer.y, outer.z], [Math.max(1.04, outer.x) * s, outer.y + 0.02, outer.z + 0.35], [0.98 * s, outer.y - 0.04, 0.55], [0.86 * s, outer.y - 0.3, 0.82]], W * 0.85), K)); }
    const z = Math.min(inner.z - 0.06, -1.1), y = inner.y + 0.12; g.add(mesh(pipe([[inner.x, inner.y, inner.z], [inner.x * 0.5, y, z + 0.02], [0, y + 0.03, z], [-inner.x * 0.5, y, z + 0.02], [-inner.x, inner.y, inner.z]], W), K), mesh(new THREE.CylinderGeometry(W * 1.7, W * 1.7, 0.17, 14).rotateZ(Math.PI / 2), mat('#f4efe2', 0.9), 0, y + 0.03, z));
  },
  halo(g) { const m = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.9, 1.3, 0.35) }), o = mesh(torus(0.8, 0.075, 0.95), m); o.rotation.x = -0.12; g.add(o); },
};
export function buildHat(id, color, eye) { const g = new THREE.Group(); HAT[id]?.(g, color, eye); return g; }

/** The leader's crown. Returns it placed on a bare head, or perched on top of `hat` (any hat built above). */
export function crownOn(hat, id) {
  const g = new THREE.Group(); HAT.crown(g); if (!hat || ['bowtie', 'halo', 'aviator', 'headset', 'potter'].includes(id)) { g.position.y = id === 'headset' ? 0.42 : id === 'aviator' ? 0.16 : 0; return g; }
  const v = new THREE.Vector3(), pts = [], k = 0.78, inv = new THREE.Matrix4(); hat.updateMatrixWorld(true); inv.copy(hat.matrixWorld).invert();
  hat.traverse(o => { const p = o.geometry?.attributes.position; if (p) for (let i = 0; i < p.count; i++) pts.push(v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld).applyMatrix4(inv).clone()); });
  const top = Math.max(...pts.map(p => p.y)), tip = pts.filter(p => p.y > top - 0.22), c = tip.reduce((a, p) => a.add(p), new THREE.Vector3()).divideScalar(tip.length); let y = top - 0.6; // slide it down until the hat is as wide as the crown
  for (const p of pts) if (p.y > y && Math.hypot(p.x - c.x, p.z - c.z) > 0.52) y = p.y; g.scale.setScalar(k); g.position.set(c.x, y, c.z); return g;
}
