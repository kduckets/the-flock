// Bigfoot and friends: models, wandering, labels. All built from simple painted shapes, facing -z, roughly ten units tall.
import * as THREE from 'three';
import { BEASTS, REACH, STAY, whereabouts } from './beastlist.js';
import { paint, box, solid } from './hazards.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0), { clamp } = THREE.MathUtils, SIZE = 1.5;
const ball = (x, y, z, rx, ry, rz, hex) => paint(new THREE.SphereGeometry(1, 20, 14).scale(rx, ry, rz).translate(x, y, z), hex);
const shag = (x, y, z, rx, ry, rz, hex) => { // a shaggy ball: tufts pushed out and down
  const g = new THREE.SphereGeometry(1, 26, 20).toNonIndexed(), P = g.attributes.position; for (let i = 0; i < P.count; i++) { const a = P.getX(i), b = P.getY(i), c = P.getZ(i), k = 1 + 0.11 * Math.sin(a * 13 + b * 7) * Math.sin(c * 13 - b * 9) + 0.05 * Math.sin(b * 31 + a * 11); P.setXYZ(i, a * k, b * k, c * k); } g.computeVertexNormals(); return paint(g.scale(rx, ry, rz).translate(x, y, z), hex);
};
const rod = (a, b, r0, r1, hex) => { const d = b.clone().sub(a), g = new THREE.CylinderGeometry(r1, r0, d.length(), 12).translate(0, d.length() / 2, 0); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, d.normalize())).translate(a.x, a.y, a.z); return paint(g, hex); };
const tube = (pts, r, hex, thin = 1) => { // `thin` is how much of its thickness is left at the far end
  const c = new THREE.CatmullRomCurve3(pts), n = 26, g = new THREE.TubeGeometry(c, n, r, 12), P = g.attributes.position; for (let i = 0; i <= n; i++) { const m = c.getPointAt(i / n), k = 1 + (thin - 1) * i / n; for (let j = 0; j <= 12; j++) { const q = i * 13 + j; P.setXYZ(q, m.x + (P.getX(q) - m.x) * k, m.y + (P.getY(q) - m.y) * k, m.z + (P.getZ(q) - m.z) * k); } } g.computeVertexNormals(); return paint(g, hex);
};
const eyes = (y, z, gap, r, white = '#ffffff') => [-1, 1].flatMap(s => [ball(s * gap, y, z, r, r, r * 0.7, white), ball(s * gap * 0.95, y, z - r * 0.55, r * 0.5, r * 0.5, r * 0.4, '#14161c')]);
const soft = parts => solid(parts, { roughness: 0.85 });
const hinge = (g, x, y, z, parts) => { const m = soft(parts); m.position.set(x, y, z); g.add(m); return m; };

function biped(g, { fur, legs, feet, arms, hands, reach = 4.3, thick = 0.8 }) {
  const blob = fur ? shag : ball, L = [-1, 1].map(s => hinge(g, s * 0.95, 4.2, 0, [blob(0, -1.9, 0, thick * 1.05, 2.3, thick * 1.05, legs), ball(0, -4, -0.45, 0.75, 0.42, 1.25, feet)])), A = [-1, 1].map(s => hinge(g, s * 2, 7.5, 0, [blob(s * 0.2, -reach * 0.45, 0, thick * 0.8, reach * 0.52, thick * 0.8, arms), ball(s * 0.25, -reach * 0.95, -0.1, 0.55, 0.65, 0.55, hands)])); return { L, A };
}
const stride = (l, t, k = 0.55) => { l.L[0].rotation.x = Math.sin(t) * k; l.L[1].rotation.x = -Math.sin(t) * k; l.A[0].rotation.x = -Math.sin(t) * k; l.A[1].rotation.x = Math.sin(t) * k; };
const four = (g, xs, zs, y, make) => zs.flatMap(z => xs.map(x => hinge(g, x, y, z, make(z)))), trot = (l, t, k) => l.forEach((m, i) => m.rotation.x = Math.sin(t + (i === 1 || i === 2 ? Math.PI : 0)) * k);

/** Each returns { top: where a direct hit sits, move(t, dt) }. */
const MODELS = {
  bigfoot(g) {
    const f = '#6b4226', d = '#54321c', s = '#a9805c'; g.add(soft([shag(0, 6, 0, 1.9, 2.7, 1.4, f), shag(0, 7.4, 0.1, 2.2, 1.3, 1.45, d), shag(0, 9.3, -0.3, 1.15, 1.35, 1.15, f), ball(0, 9.1, -1.1, 0.78, 0.8, 0.5, s), ball(0, 8.7, -1.45, 0.5, 0.3, 0.3, '#c39a74'), ball(0, 9.05, -1.6, 0.2, 0.16, 0.16, '#3a2416'), box(1.3, 0.22, 0.3, d, 0, 9.62, -1.42), ...eyes(9.35, -1.5, 0.32, 0.17)]));
    const l = biped(g, { fur: true, legs: d, feet: s, arms: f, hands: s, reach: 5 }); return { top: V(0, 10.6, -0.3), move: t => { stride(l, t * 3.2); g.rotation.z = Math.sin(t * 3.2) * 0.05; } };
  },
  troll(g) { // hunched and mossy, all nose, dragging a club
    const f = '#7f9468', d = '#5f744e', m = '#4c7a35', h = '#3a2f22', n = '#a5a97c', w = '#f1e8cc', cone = (r, l, x, y, z, hex, tilt = 0) => paint(new THREE.ConeGeometry(r, l, 8).rotateZ(tilt).translate(x, y, z), hex);
    g.add(soft([ball(0, 5.3, 0, 2.5, 2.5, 2, f), ball(0, 4.9, -0.75, 2.05, 1.9, 1.6, '#9aab7c'), ball(0, 7.3, 0.45, 2.9, 1.7, 1.75, d), shag(0, 8.35, 0.95, 2.1, 0.75, 1.3, m), shag(-1.9, 7.9, 0.4, 0.95, 0.55, 0.9, m), ...[[1.7, 8.5, 0.2, 0.34], [2.3, 7.7, -0.6, 0.26], [-1, 6.2, -1.95, 0.2]].map(([x, y, z, r]) => ball(x, y, z, r, r, r, d)), // body, with moss on its back
      ball(0, 8.3, -1.9, 1.55, 1.35, 1.35, f), ball(0, 7.45, -2.35, 1.3, 0.75, 1.05, f), ball(0, 8.15, -3.55, 0.55, 0.62, 0.95, n), ball(0, 7.95, -4.3, 0.62, 0.56, 0.5, n), box(1.7, 0.34, 0.5, d, 0, 8.98, -2.95), box(1.35, 0.2, 0.3, '#2a2119', 0, 7.35, -3.3), ...eyes(8.62, -3, 0.62, 0.26, '#ffd95a'), ball(0.45, 8.35, -4.2, 0.15, 0.15, 0.15, m),
      ...[-1, 1].flatMap(s => [cone(0.17, 0.8, s * 0.55, 7.7, -3.38, w), ball(s * 1.85, 8.5, -1.75, 0.85, 0.42, 0.24, f), cone(0.3, 1.1, s * 2.75, 8.75, -1.7, f, -s * 1.25)]), ...[-0.7, -0.3, 0.1, 0.5].map((x, i) => rod(V(x, 9.45, -1.7), V(x * 1.7, 10.7 - (i % 2) * 0.4, -1.1 + i * 0.12), 0.26, 0.03, h)),
      paint(new THREE.CylinderGeometry(2.15, 2.5, 1.5, 11, 1, true).translate(0, 3.9, 0), '#6b4a2c'), paint(new THREE.TorusGeometry(2.2, 0.17, 8, 26).rotateX(Math.PI / 2).translate(0, 4.6, 0), h), ball(0, 4.55, -2.2, 0.36, 0.4, 0.26, w)]));
    const l = biped(g, { legs: d, feet: f, arms: f, hands: n, reach: 5.6, thick: 1.05 }); for (const [i, a] of l.A.entries()) a.position.x = (i ? 1 : -1) * 2.6; for (const [i, L] of l.L.entries()) { L.position.x = (i ? 1 : -1) * 1.15; L.add(soft([-0.42, 0, 0.42].map(x => ball(x, -4.1, -1.6, 0.2, 0.18, 0.2, w)))); }
    l.A[1].add(soft([rod(V(0.25, -5.1, 0.9), V(0.25, -5.9, -3.6), 0.3, 0.95, '#7a5632'), ball(0.25, -5.95, -3.7, 0.95, 0.95, 0.75, '#7a5632'), ...[0, 1.26, 2.51, 3.77, 5.03].map(a => ball(0.25 + Math.sin(a) * 0.92, -5.8 + Math.cos(a) * 0.92, -3.2, 0.2, 0.2, 0.2, w))]));
    return { top: V(0, 9.6, -1.9), tall: 11, move: t => { const k = t * 2.3; stride(l, k, 0.42); l.A[1].rotation.x = 0.5 + Math.sin(k) * 0.3; g.rotation.z = Math.sin(k) * 0.09; g.position.y = Math.abs(Math.cos(k)) * 0.25; } };
  },
  yeti(g) {
    const f = '#f2f7fb', d = '#d3e2ee', s = '#7fa9c9'; g.add(soft([shag(0, 6, 0, 2.3, 2.8, 1.7, f), shag(0, 7.6, 0.1, 2.6, 1.5, 1.7, d), shag(0, 9.5, -0.3, 1.35, 1.4, 1.3, f), ball(0, 9.2, -1.25, 0.95, 0.9, 0.55, s), box(1, 0.5, 0.3, '#20364a', 0, 8.75, -1.68), ...[-0.32, 0.32].map(x => paint(new THREE.ConeGeometry(0.12, 0.42, 6).rotateX(Math.PI).translate(x, 8.8, -1.85), '#ffffff')), ...eyes(9.5, -1.7, 0.38, 0.2), ...[-1, 1].map(q => rod(V(q * 0.9, 10.3, -0.2), V(q * 1.7, 11.3, -0.3), 0.32, 0.05, '#8a94a3'))]));
    const l = biped(g, { fur: true, legs: d, feet: s, arms: f, hands: s, reach: 4.8, thick: 0.95 }); return { top: V(0, 10.9, -0.3), move: t => { stride(l, t * 3); l.A[0].rotation.z = -2.5 + Math.sin(t * 5) * 0.2; l.A[1].rotation.z = 2.5 - Math.sin(t * 5) * 0.2; } };
  },
  clyde(g) {
    const skin = '#e8b48c', shirt = '#ff6b4a', parts = [ball(0, 6.1, 0, 1.75, 2.1, 1.35, shirt), ball(0, 5.6, -0.45, 1.5, 1.35, 1.15, shirt), ball(0, 4.45, 0, 1.45, 0.75, 1.15, '#d9c59a'), rod(V(0, 7.8, 0), V(0, 8.6, -0.05), 0.5, 0.5, skin), ball(0, 9.3, -0.1, 0.98, 1.12, 0.98, skin), ball(0, 9.15, -1.12, 0.2, 0.26, 0.26, '#dd9d74'), ball(-0.28, 8.86, -1, 0.4, 0.15, 0.2, '#6b4a2c'), ball(0.28, 8.86, -1, 0.4, 0.15, 0.2, '#6b4a2c'), box(1.55, 0.13, 0.15, '#15181f', 0, 9.6, -0.95), ...[-0.42, 0.42].map(x => ball(x, 9.48, -0.96, 0.36, 0.28, 0.14, '#15181f')), ...[-1, 1].map(s => ball(s * 0.98, 9.25, 0, 0.16, 0.3, 0.22, skin)), paint(new THREE.CylinderGeometry(0.85, 1.05, 0.85, 20).translate(0, 10.4, -0.1), '#f4efe0'), paint(new THREE.CylinderGeometry(1.05, 1.75, 0.35, 24).translate(0, 9.98, -0.1), '#f4efe0'), paint(new THREE.CylinderGeometry(1.07, 1.07, 0.2, 20).translate(0, 10.15, -0.1), '#25a3a0')];
    for (let i = 0; i < 26; i++) { const a = i * 2.4, y = -0.75 + i / 26 * 1.5, r = Math.sqrt(1 - y * y); parts.push(ball(Math.sin(a) * r * 1.74, 6.1 + y * 2.09, Math.cos(a) * r * 1.34, 0.26, 0.26, 0.26, i % 2 ? '#fff3c9' : '#25a3a0')); }
    g.add(soft(parts)); const l = biped(g, { legs: skin, feet: '#8a5a33', arms: skin, hands: skin, reach: 3.7, thick: 0.62 }); for (const m of l.L) m.add(soft([ball(0, -0.7, 0, 0.92, 1.25, 0.95, '#d9c59a'), ball(0, -3.3, 0, 0.55, 0.5, 0.55, '#ffffff')])); l.A.forEach((m, i) => m.add(soft([ball(i ? 0.15 : -0.15, -0.5, 0, 0.8, 0.95, 0.8, shirt)])));
    l.A[0].add(soft([rod(V(-0.3, -3.7, -0.4), V(-0.3, -3.4, -1.7), 0.12, 0.42, '#d99a4e'), ball(-0.3, -3.25, -2, 0.52, 0.52, 0.52, '#ffc3d4')])); return { top: V(0, 11, -0.1), move: t => { stride(l, t * 3.4, 0.4); l.A[0].rotation.x = 0.9; l.A[1].rotation.x = 0; l.A[1].rotation.z = 2.55 + Math.sin(t * 8) * 0.4; } };
  },
  jackalope(g) {
    const f = '#b98a58', w = '#f6ead6', hop = new THREE.Group(); g.add(hop); const horn = s => [rod(V(s * 0.45, 7.2, -2.4), V(s * 1.3, 9.2, -2), 0.17, 0.12, '#5d4330'), rod(V(s * 1.3, 9.2, -2), V(s * 1.1, 10.6, -2.5), 0.12, 0.03, '#5d4330'), rod(V(s * 1.05, 8.6, -2.1), V(s * 1.95, 9.5, -2.7), 0.1, 0.03, '#5d4330'), rod(V(s * 1.3, 9.2, -2), V(s * 2.2, 10.4, -1.7), 0.1, 0.03, '#5d4330')];
    hop.add(soft([shag(0, 3.4, 0.8, 1.9, 2, 2.5, f), ball(0, 3, -1, 1.3, 1.4, 1, w), shag(0, 5.9, -2.2, 1.35, 1.35, 1.45, f), ball(0, 5.5, -3.4, 0.7, 0.55, 0.5, w), ball(0, 5.75, -3.85, 0.2, 0.16, 0.14, '#e58a94'), ball(0, 3.8, 3.4, 0.85, 0.85, 0.85, '#ffffff'), ...[-1, 1].flatMap(s => [ball(s * 0.55, 8.4, -1.5, 0.36, 1.9, 0.22, f), ball(s * 0.55, 8.4, -1.68, 0.2, 1.5, 0.1, '#f0b9b4'), ball(s * 1.12, 6.2, -2.85, 0.24, 0.3, 0.24, '#14161c'), ball(s * 1.4, 1.5, 1.9, 0.8, 1.3, 1.4, f), ball(s * 1.4, 0.45, 1.2, 0.5, 0.45, 1.7, w), ball(s * 0.75, 1, -1.5, 0.4, 1.2, 0.45, f), ...horn(s)])]));
    return { top: V(0, 7.3, -2.2), tall: 11, move: t => { const h = Math.abs(Math.sin(t * 4.2)); hop.position.y = h * 2.4; hop.rotation.x = Math.cos(t * 4.2) * Math.sign(Math.sin(t * 4.2)) * 0.22; } };
  },
  unicorn(g) {
    const w = '#fbf6ff', m = ['#ff8fc4', '#ffc845', '#7ad0ff', '#b48cff'], parts = [ball(0, 5.6, 0, 1.6, 1.6, 3, w), rod(V(0, 6.2, -2), V(0, 9.4, -3.5), 1.15, 0.75, w), ball(0, 9.8, -4, 0.85, 0.85, 1.1, w), ball(0, 9.35, -5, 0.6, 0.58, 0.9, '#f7dfee'), paint(new THREE.ConeGeometry(0.28, 2.6, 10).rotateX(-0.5).translate(0, 11.4, -4.9), '#ffc845'), ...[-1, 1].flatMap(s => [paint(new THREE.ConeGeometry(0.25, 0.9, 8).translate(s * 0.5, 10.9, -3.6), w), ball(s * 0.74, 10, -4.4, 0.16, 0.22, 0.2, '#2b1b3a')])]; for (let i = 0; i < 10; i++) parts.push(ball(Math.sin(i * 2) * 0.25, 10.6 - i * 0.48, -3.2 + i * 0.24, 0.45, 0.7, 0.62, m[i % 4]));
    g.add(soft(parts)); const tail = hinge(g, 0, 6.3, 2.8, m.map((c, i) => tube([V(i * 0.22 - 0.33, 0, 0), V(i * 0.3 - 0.45, 0.2, 1), V(i * 0.36 - 0.5, -1.6, 1.8), V(i * 0.4 - 0.6, -3.4, 1.7)], 0.36, c, 0.3))), l = four(g, [-0.85, 0.85], [-1.9, 1.9], 4.8, () => [rod(V(), V(0, -4.2, 0), 0.52, 0.32, w), paint(new THREE.CylinderGeometry(0.36, 0.45, 0.6, 12).translate(0, -4.45, 0), '#ffc845')]);
    return { top: V(0, 10.7, -3.8), move: t => { trot(l, t * 5, 0.5); g.position.y = Math.abs(Math.sin(t * 5)) * 0.4; tail.rotation.y = Math.sin(t * 2.4) * 0.35; } };
  },
  dragon(g) {
    const f = '#2f9e62', b = '#ffd98a', s = '#1f7a49', spine = [V(0, 3.6, 3.5), V(0, 4.6, 1), V(0, 5.4, -1.6), V(0, 8, -3), V(0, 10.4, -3.4), V(0, 11, -4.6)], c = new THREE.CatmullRomCurve3(spine), parts = [ball(0, 3.8, 1, 2.5, 2.5, 3.8, f), ball(0, 3.3, 0.4, 2.1, 2.1, 3.7, b), tube([V(0, 4.4, -1.4), V(0, 6.6, -3), V(0, 9.4, -3.2), V(0, 10.9, -4)], 1.25, f, 0.65), ball(0, 11.1, -4.5, 1.15, 0.95, 1.3, f), ball(0, 10.75, -5.9, 0.8, 0.55, 1.1, f), ...eyes(11.7, -5, 0.6, 0.32, '#ffe14d'), ...[-1, 1].flatMap(q => [ball(q * 0.35, 11.05, -6.7, 0.14, 0.12, 0.14, '#123d26'), rod(V(q * 0.6, 11.7, -4), V(q * 1.1, 13.2, -2.9), 0.28, 0.04, b), ball(q * 2.2, 1.9, 2.6, 1.1, 2, 1.6, f), ball(q * 2.3, 0.45, 1.6, 0.8, 0.45, 1.4, s), ball(q * 1.7, 1.7, -1.7, 0.7, 1.8, 0.8, f), ball(q * 1.7, 0.4, -2.3, 0.7, 0.4, 1, s)])]; for (let i = 0; i < 9; i++) { const p = c.getPoint(i / 9); parts.push(paint(new THREE.ConeGeometry(0.42, 1.3, 5).rotateX(0.5).translate(0, p.y + (i < 4 ? 1.7 : 0.6), p.z + (i < 4 ? 0 : 1.2)), '#f2603c')); }
    g.add(soft(parts)); const tail = hinge(g, 0, 3.4, 4, [tube([V(0, 0, 0), V(0.6, -1.2, 2.4), V(2.4, -2.2, 4.2), V(4.8, -2.3, 4.3)], 1.35, f, 0.2), paint(new THREE.ConeGeometry(0.9, 1.8, 4).rotateZ(-Math.PI / 2).translate(5.5, -2.2, 4.3), '#f2603c')]);
    const wings = [-1, 1].map(q => { const sh = new THREE.Shape([[0, 0], [2, 3.8], [8, 5], [7, 2.2], [5.6, 2.4], [4.8, 0], [3.6, 0.8], [2.4, -1.4]].map(p => new THREE.Vector2(p[0] * q, p[1]))), m = hinge(g, q * 1.4, 5.6, 0.4, [paint(new THREE.ExtrudeGeometry(sh, { depth: 0.12, bevelEnabled: false }), '#f2803c'), rod(V(0, 0, 0), V(q * 2, 3.8, 0), 0.3, 0.22, f), rod(V(q * 2, 3.8, 0), V(q * 8, 5, 0), 0.22, 0.06, f)]); return m; });
    return { top: V(0, 12, -4.5), smoke: V(0, 11.2, -7.2), move: t => { wings.forEach((m, i) => { m.rotation.z = (i ? 1 : -1) * (Math.sin(t * 2) * 0.22 + 0.05); m.rotation.y = (i ? -1 : 1) * 0.35; }); tail.rotation.y = Math.sin(t * 1.3) * 0.3; g.scale.y = 1 + Math.sin(t * 2) * 0.012; } };
  },
  suzy(g) { // a very large, very black cat
    const f = '#1d1d24', d = '#131318', k = '#2b2b35', pink = '#d98a97', head = new THREE.Group(), ear = s => [paint(new THREE.ConeGeometry(0.95, 2.1, 4).rotateY(Math.PI / 4).scale(1, 1, 0.5).rotateZ(-s * 0.2).translate(s * 1.25, 2.35, 0.1), f), paint(new THREE.ConeGeometry(0.55, 1.4, 4).rotateY(Math.PI / 4).scale(1, 1, 0.4).rotateZ(-s * 0.2).translate(s * 1.22, 2.2, -0.22), pink)];
    g.add(soft([ball(0, 6.6, 0.4, 2.3, 2.35, 4.6, f), ball(0, 6.8, 3.4, 2.35, 2.5, 2.3, f), ball(0, 6.8, -3, 2.05, 2.3, 2, f), rod(V(0, 7.4, -3.4), V(0, 9.6, -5.2), 1.7, 1.35, f)])); head.position.set(0, 10.6, -5.9); g.add(head);
    head.add(soft([ball(0, 0, 0, 2.15, 1.85, 1.8, f), ...[-1, 1].flatMap(s => [ball(s * 0.55, -0.72, -1.55, 0.72, 0.55, 0.6, k), ball(s * 1.35, -0.45, -0.8, 0.85, 0.85, 0.85, f), ball(s * 0.88, 0.28, -1.5, 0.56, 0.52, 0.32, '#b9e24a'), ball(s * 0.88, 0.28, -1.78, 0.14, 0.44, 0.1, '#0b0b0e'), ball(s * 0.8, 0.45, -1.84, 0.1, 0.1, 0.05, '#ffffff'), ...[-0.14, 0.08, 0.3].map(a => rod(V(s * 0.8, -0.65, -1.9), V(s * 3.1, -0.75 + a * 3, -2), 0.045, 0.015, '#e9ecf2')), ...ear(s)]), ball(0, -0.32, -1.98, 0.27, 0.19, 0.18, pink), ball(0, -1.15, -1.35, 0.55, 0.36, 0.5, k)]));
    g.add(soft([paint(new THREE.TorusGeometry(1.62, 0.24, 10, 30).rotateX(Math.PI / 2 - 0.85).translate(0, 9.15, -4.75), '#d8334a'), ball(0, 7.95, -6.05, 0.5, 0.5, 0.24, '#ffc845')]));
    const l = four(g, [-1.25, 1.25], [-3.2, 3.5], 5.9, z => [z > 0 ? ball(0, -0.4, 0, 1.15, 2, 1.5, f) : ball(0, -0.4, 0, 0.95, 1.7, 1.05, f), rod(V(0, -1, 0), V(0, -5.2, 0), 0.8, 0.58, f), ball(0, -5.4, -0.4, 0.82, 0.5, 1.1, d)]), tail = [], N = 7; let at = g, y = 7.7, z = 5.2; for (let i = 0; i < N; i++) { const m = soft([rod(V(), V(0, 1.65, 0), 0.62 - i * 0.045, 0.58 - i * 0.045, f), ball(0, 1.65, 0, 0.58 - i * 0.045, 0.58 - i * 0.045, 0.58 - i * 0.045, f)]); m.position.set(0, y, z); at.add(m); tail.push(m); at = m; y = 1.65; z = 0; }
    return { top: V(0, 12.4, -5.9), tall: 15.5, move: t => { trot(l, t * 2.6, 0.42); g.position.y = Math.abs(Math.sin(t * 2.6)) * 0.2; head.rotation.set(Math.sin(t * 1.3) * 0.06, Math.sin(t * 0.7) * 0.3, Math.sin(t * 0.9) * 0.08); tail.forEach((m, i) => { m.rotation.x = i ? (i < 3 ? -0.3 : 0.22) : 1.05; m.rotation.z = Math.sin(t * 1.7 - i * 0.55) * 0.17; }); } };
  },
  nessie(g) {
    const f = '#2f8f83', b = '#bfe6c4', d = '#1f6b66', neck = new THREE.Group(); g.add(neck); neck.add(soft([tube([V(0, -2, 0), V(0, 3.5, -0.8), V(0, 8, 0.2), V(0, 10.3, -1.6)], 1.35, f, 0.6), tube([V(0, -2, -0.75), V(0, 3.4, -1.45), V(0, 7.6, -0.5)], 0.85, b, 0.6), ball(0, 10.6, -2.3, 1.1, 0.9, 1.5, f), ball(0, 10.2, -3.4, 0.85, 0.55, 0.9, b), ...eyes(11.2, -3, 0.62, 0.34), ...[-1, 1].flatMap(s => [rod(V(s * 0.45, 11.3, -1.8), V(s * 0.6, 12.2, -1.6), 0.13, 0.1, d), ball(s * 0.6, 12.3, -1.6, 0.24, 0.24, 0.24, d)])]));
    const humps = [[4.2, 2.5, 3], [9, 2, 2.5], [13, 1.4, 1.9]].map(([z, h, r]) => { const m = soft([ball(0, 0, 0, r * 0.62, h * 1.15, r, f), ...[-0.5, 0, 0.5].map(k => paint(new THREE.ConeGeometry(0.4, 1, 5).translate(0, h * 1.15 * Math.sqrt(1 - k * k) + 0.25, k * r), d))]); m.position.z = z; g.add(m); return m; });
    return { top: V(0, 11.5, -2.2), wet: 3.2, move: t => { neck.rotation.set(Math.sin(t * 1.1) * 0.06, Math.sin(t * 0.7) * 0.25, 0); humps.forEach((m, i) => m.position.y = Math.sin(t * 1.8 - i * 1.1) * 0.7 - 0.2); } };
  },
  kraken(g) {
    const f = '#c8475f', d = '#8f2c48', p = '#ffc2c0'; const body = new THREE.Group(); g.add(body); body.add(soft([ball(0, 5, 0.6, 3.4, 5, 3.3, f), ball(0, 1.6, 0, 3.7, 2.2, 3.6, d), ...[[1.6, 7.4, 2.4], [-1.9, 6.6, 2], [0.4, 8.9, 1.6], [-1.2, 8.4, -1.2], [2, 6, -1.5]].map(([x, y, z]) => ball(x, y, z, 0.7, 0.7, 0.7, d)), ...eyes(3.7, -2.9, 1.5, 0.95, '#ffe9a8'), ...[-1, 1].map(s => box(2, 0.4, 0.5, d, s * 1.5, 4.75, -3.2).rotateZ(0))]));
    const arms = Array.from({ length: 8 }, (_, i) => { const a = (i + 0.5) / 8 * 6.2832, h = 5 + (i * 37 % 5), m = soft([tube([V(0, -2, 0), V(0, h * 0.5, -1.4), V(0, h, -0.2), V(0, h * 1.15, 1.7), V(0, h * 0.86, 2.2)], 0.95, f, 0.22), ...[0.3, 0.45, 0.6, 0.75].map((k, j) => ball(0, h * k * 1.1, -1.5 + j * 0.28, 0.4 - j * 0.05, 0.4 - j * 0.05, 0.28, p))]); m.position.set(Math.sin(a) * 6.4, 0, Math.cos(a) * 6.4); m.rotation.y = a; m.rotation.order = 'YXZ'; g.add(m); return m; });
    return { top: V(0, 10, 0.6), wet: 7, move: t => { body.position.y = Math.sin(t * 1.2) * 0.4 - 0.4; arms.forEach((m, i) => { m.rotation.x = Math.sin(t * 1.5 + i * 1.9) * 0.24; m.rotation.z = Math.sin(t * 1.1 + i) * 0.26; }); } };
  },
};

/** Pick somewhere sensible for one of these kinds, near this bird and mostly ahead of it. Null if there is nowhere. */
export function findSpot(world, pos, yaw, kinds, busy) {
  for (const kind of kinds) for (let i = 0; i < 40; i++) {
    const { water, roam } = BEASTS[kind], a = yaw + (Math.random() - 0.5) * 2.6, d = 380 + Math.random() * 750, x = pos.x - Math.sin(a) * d, z = pos.z - Math.cos(a) * d; if (Math.max(Math.abs(x), Math.abs(z)) > 5400 || busy(x, z)) continue; const y = world.surface(x, z), r = roam + (water ? 12 : 4);
    if ([[0, 0], [r, 0], [-r, 0], [0, r], [0, -r]].every(([p, q]) => { const k = world.kind(x + p, z + q); return (k === 'sea' || k === 'lake') === !!water && Math.abs(world.surface(x + p, z + q) - y) < (water ? 1.5 : r * 0.55); })) return { kind, x, z };
  }
  return null;
}

export class Beasts {
  constructor(scene, layer) { Object.assign(this, { scene, layer }); this.list = []; this.v = V(); }
  set(list) { for (const b of this.list) this.#remove(b); this.list = []; for (const b of list || []) this.add(b); }
  add(b) {
    if (this.list.some(o => o.id === b.id)) return; const root = new THREE.Group(), g = new THREE.Group(), info = BEASTS[b.kind]; root.add(g); root.scale.setScalar(0.01); const m = MODELS[b.kind](g), el = document.createElement('div'); el.className = 'mark beast'; el.innerHTML = '<div><strong></strong><span></span></div>'; el.style.display = 'none'; el.firstChild.children[0].textContent = info.name; el.firstChild.children[1].textContent = info.pts.toLocaleString('en-US'); this.layer.append(el);
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(3.4, 3.4, 150, 20, 1, true).translate(0, 75, 0), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { k: { value: 1 } }, vertexShader: 'varying float h, d; void main(){ h = position.y / 150.; vec4 w = modelMatrix * vec4(position, 1.); d = length(w.xyz - cameraPosition); gl_Position = projectionMatrix * viewMatrix * w; }', fragmentShader: 'varying float h, d; uniform float k; void main(){ float a = pow(clamp(1. - h, 0., 1.), 1.5) * .5 * k * smoothstep(50., 200., d) * smoothstep(3600., 2200., d); gl_FragColor = vec4(vec3(1., .93, .8) * a * .8, a); }' })); beam.renderOrder = 4;
    this.scene.add(root, beam); this.list.push({ ...b, info, root, g, m, el, beam, t: b.seed % 10, grow: 0, y: null });
  }
  #remove(b) { this.scene.remove(b.root, b.beam); b.root.traverse(o => o.geometry?.dispose()); b.beam.geometry.dispose(); b.beam.material.dispose(); b.el.remove(); }
  /** Direct hit: it wears the evidence, complains, and runs away. */
  hit(id) { const b = this.list.find(b => b.id === id); if (!b || b.out) return; b.out = 0.001; const m = soft([ball(0, 0, 0, 1.15, 0.42, 1.15, '#ffffff'), ball(0.8, -0.35, -0.6, 0.35, 0.8, 0.3, '#ffffff'), ball(-0.7, -0.3, 0.5, 0.3, 0.65, 0.3, '#ffffff'), ball(0.1, 0.35, 0, 0.55, 0.35, 0.55, '#ffffff')]); m.position.copy(b.m.top); b.g.add(m); b.mess = m; const [n, s] = b.el.firstChild.children; n.textContent = b.info.cry; s.textContent = ''; return b; }
  /** What a drop landing at (x, z) after `delay` seconds would hit. Local coordinates. */
  over(x, z, clock, off) { return this.list.find(b => { if (b.out) return false; const p = whereabouts(b, clock); return Math.hypot(p.x - off.x - x, p.z - off.z - z) < (b.info.reach || REACH); }); }
  nearest(pos, off) { return this.list.filter(b => !b.out).map(b => ({ b, x: b.x - off.x, z: b.z - off.z })).map(q => ({ ...q, d: Math.hypot(q.x - pos.x, q.z - pos.z) })).sort((a, b) => a.d - b.d)[0]; }
  /** Moves everything and returns where the labels went, so place names can keep clear of them. */
  update(dt, clock, world, cam, W, H, target, fx) {
    const o = world.off, taken = []; this.list = this.list.filter(b => {
      b.t += dt; if (b.out) b.out += dt; const late = clock - b.at > STAY; if (late && !b.out) { b.out = 1.8; } b.grow = b.out ? clamp((3 - b.out) / 0.7, 0.01, 1) : Math.min(1, b.grow + dt * 1.4); if (b.out > 3) { fx.poof(b.root.position); this.#remove(b); return false; }
      const p = whereabouts(b, clock), q = whereabouts(b, clock + 0.2), x = p.x - o.x, z = p.z - o.z, y = world.surface(x, z); b.y = b.y == null ? y : b.y + (y - b.y) * (1 - Math.exp(-dt * 8)); const r = b.root; r.position.set(x, b.y, z); r.rotation.y = Math.atan2(-(q.x - p.x), -(q.z - p.z)); const near = Math.hypot(x - cam.position.x, z - cam.position.z); const size = SIZE * (b.info.big || 1); r.scale.setScalar(size * b.grow); r.visible = near < 2600; b.beam.position.set(x, b.y - 3, z); b.beam.material.uniforms.k.value = b.out ? 0 : b.grow;
      if (r.visible) { b.m.move(b.out ? b.t + b.out * 4 : b.t); if (b.out && b.out < 2.4 && !b.info.water) r.position.y += Math.abs(Math.sin(b.out * 9)) * 3; if (b.m.smoke && Math.random() < dt * 3) fx.smoke(b.m.smoke.clone().multiplyScalar(SIZE).applyAxisAngle(UP, r.rotation.y).add(r.position)); if (b.m.wet && near < 900 && Math.random() < dt * 9) { const a = Math.random() * 6.28; fx.splash(V(x + Math.sin(a) * b.m.wet * SIZE, b.y + 0.3, z + Math.cos(a) * b.m.wet * SIZE)); } }
      this.v.set(x, b.y + ((b.m.tall || b.m.top.y) + 2.5) * size * b.grow, z).project(cam); const v = this.v, show = v.z < 1 && Math.abs(v.x) < 0.95 && v.y < 0.76 && v.y > -0.66 && near < 2600 && !(late && b.out); b.el.style.display = show ? '' : 'none'; if (show) { const X = (v.x * 0.5 + 0.5) * W, Y = (0.5 - v.y * 0.5) * H; b.el.style.transform = `translate(${X}px, ${Y}px)`; b.el.style.opacity = clamp((2600 - near) / 500, 0, 1); b.el.classList.toggle('hot', b === target || !!b.out); taken.push({ x: X, y: Y }); } return true;
    }); return taken;
  }
}
