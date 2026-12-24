// Hand-made landmarks. Measured in metres with the feet at zero, then enlarged so they read from the air.
import * as THREE from 'three';
import { PHISH_MODELS } from './phish.js';
import { ACT_MODELS } from './acts.js';
import { paint, box, solid } from './hazards.js';
import { WONDERS } from './wonders.js';
import { EGG_MODELS } from './eggs.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const limb = (a, b, r0, r1, hex, sides = 14) => { const d = b.clone().sub(a), g = new THREE.CylinderGeometry(r1, r0, d.length(), sides).translate(0, d.length() / 2, 0); return paint(g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.normalize())).translate(a.x, a.y, a.z), hex); };
const ball = (x, y, z, rx, ry, rz, hex) => paint(new THREE.SphereGeometry(1, 20, 14).scale(rx, ry, rz).translate(x, y, z), hex);

function liberty(mpu) {
  const C = '#74b09b', D = '#5f9a87', L = '#8cc3ae', K = '#cdbb9d', K2 = '#b7a585', BIG = 2.1, copper = [], stone = [];
  // the robe: a turned profile, pushed in and out into long folds
  const prof = [[5.7, 0], [5.5, 3], [5, 8], [4.6, 13], [4.3, 18], [4.15, 21], [4.3, 24], [4.1, 26.4], [3.2, 28.2], [1.5, 29.4], [1.25, 30.6]], robe = new THREE.LatheGeometry(new THREE.SplineCurve(prof.map(p => new THREE.Vector2(...p))).getPoints(60), 96), P = robe.attributes.position;
  for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i), z = P.getZ(i), a = Math.atan2(x, z), k = Math.max(0, 1 - y / 29), f = 1 + (0.085 * Math.sin(a * 13 + Math.sin(y * 0.22) * 0.8) + 0.045 * Math.sin(a * 23 + y * 0.1)) * (0.25 + k) + 0.05 * Math.sin(a * 3 + y * 0.35) * (1 - k); P.setXYZ(i, x * f, y, z * f * 0.86); } robe.computeVertexNormals(); copper.push(paint(robe, C));
  for (let i = 0; i < 7; i++) { const y = 25.5 - i * 1.5, c = new THREE.CatmullRomCurve3([V(-3.6, y + 1.8, 1.4), V(-1.6, y + 0.4, 3.9), V(1.4, y - 0.8, 3.9), V(3.7, y - 0.2, 1.6)]); copper.push(paint(new THREE.TubeGeometry(c, 20, 0.34, 7), i % 2 ? D : L)); } // the shawl across her front
  copper.push(paint(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(3.6, 27, 0.8), V(4.4, 20, 1.4), V(4.7, 12, 1.2), V(4.6, 5, 1)]), 20, 0.9, 8), D));
  // head, hair, crown and its seven rays
  copper.push(ball(0, 32.6, 0.2, 1.75, 2.25, 1.85, C), ball(0, 33.1, -0.7, 1.95, 2, 1.7, D), ball(0, 32.3, 2.02, 0.28, 0.55, 0.35, L), paint(new THREE.CylinderGeometry(2.3, 2.05, 1, 28, 1, false).rotateX(-0.12).translate(0, 34.3, 0), L));
  for (let i = 0; i < 7; i++) { const a = (i - 3) * 0.43, d = V(Math.sin(a), 0.36 + 0.5 * Math.cos(a), 0.42 * Math.cos(a)).normalize(); copper.push(limb(V(d.x * 1.9, 34.6 + d.y * 0.6, d.z * 1.6), V(d.x * 1.9, 34.6, d.z * 1.6).addScaledVector(d, 4.6), 0.34, 0.03, L)); }
  // her right arm lifts the torch, her left holds the tablet
  copper.push(ball(-3, 27.4, 0, 1.6, 1.6, 1.5, C), limb(V(-3, 27.4, 0), V(-4.3, 33, 0.5), 1.55, 1.15, C), limb(V(-4.3, 32.6, 0.5), V(-4.5, 38.6, 0.9), 1.05, 0.7, L), ball(-4.5, 39, 0.9, 0.85, 0.9, 0.85, L), limb(V(-4.5, 37.6, 0.9), V(-4.5, 41.2, 0.9), 0.35, 0.6, D), paint(new THREE.CylinderGeometry(1.6, 1.1, 0.8, 20).translate(-4.5, 41.5, 0.9), D), paint(new THREE.TorusGeometry(1.6, 0.13, 6, 24).rotateX(Math.PI / 2).translate(-4.5, 42.4, 0.9), L));
  copper.push(ball(3, 26.6, 0.3, 1.6, 1.7, 1.5, C), limb(V(3.1, 26.6, 0.3), V(4.5, 21.4, 1), 1.45, 1.15, C), limb(V(4.5, 21.4, 1), V(3.3, 21, 4), 1.05, 0.7, L)); const tab = new THREE.BoxGeometry(3.9, 6.8, 0.65).rotateX(-0.28).rotateZ(-0.16).rotateY(0.5).translate(4, 23.4, 3.7); copper.push(paint(tab, L));
  const flame = new THREE.Mesh(new THREE.LatheGeometry(new THREE.SplineCurve([[0, 0], [1.05, 0.5], [1.15, 1.4], [0.6, 2.7], [0, 4]].map(p => new THREE.Vector2(...p))).getPoints(16), 18).translate(-4.5, 42.2, 0.9), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.5, 0.95, 0.25) }));
  // pedestal and the eleven-pointed fort under it
  const step = (y0, y1, w0, w1, hex) => stone.push(paint(new THREE.CylinderGeometry(w1 * Math.SQRT1_2, w0 * Math.SQRT1_2, y1 - y0, 4, 1).rotateY(Math.PI / 4).translate(0, (y0 + y1) / 2, 0), hex));
  step(-36, -32, 30, 28, K2); step(-32, -28, 24, 22, K); step(-28, -8, 18.5, 15, K); step(-8, -6.6, 17.5, 17.5, K2); step(-6.6, -2, 14, 13.4, K); step(-2, -0.9, 16, 16, K2); step(-0.9, 0.1, 13.5, 13, K); for (const s of [0, 1, 2, 3]) for (const x of [-4.4, -1.5, 1.5, 4.4]) stone.push(box(1.1, 9, 0.9, K2, x, -14, 8.1).rotateY(s * Math.PI / 2)); for (const s of [0, 1, 2, 3]) for (const x of [-3, 0, 3]) stone.push(box(1.7, 7.4, 0.3, '#4d4437', x, -14, 7.95).rotateY(s * Math.PI / 2));
  const star = new THREE.Shape(); for (let i = 0; i < 22; i++) { const a = i / 22 * Math.PI * 2, r = i % 2 ? 23 : 32; star[i ? 'lineTo' : 'moveTo'](Math.sin(a) * r, Math.cos(a) * r); } star.closePath(); const wall = h => new THREE.ExtrudeGeometry(star, { depth: h, bevelEnabled: false }).rotateX(-Math.PI / 2); stone.push(paint(wall(13).translate(0, -49, 0), '#a59880'), paint(wall(0.5).scale(0.93, 1, 0.93).translate(0, -36.2, 0), '#7f9a5e'));
  const g = new THREE.Group(), a = solid(copper, { roughness: 0.6 }), b = solid(stone, { roughness: 0.85 }), s = BIG / mpu; a.material.emissive = new THREE.Color('#5fa890'); b.material.emissive = new THREE.Color('#8a6f4a'); g.add(a, b, flame); g.scale.setScalar(s); for (const m of g.children) m.position.y = 47; const az = 150 * Math.PI / 180; g.rotation.y = Math.atan2(Math.sin(az), -Math.cos(az)); // she looks out to sea
  g.userData.night = n => { a.material.emissiveIntensity = n * 0.5; b.material.emissiveIntensity = n * 0.35; flame.material.color.setRGB(1.5 + n * 1.6, 0.95 + n * 0.75, 0.25 + n * 0.1); };
  return { mesh: g, top: d => { const m = d / s; return m < 5.5 ? 84 * s : m < 9 ? 47 * s : m < 25 ? 12 * s : -1e9; }, r: 30 };
}

function eiffel(mpu) {
  const C = '#8a6a4c', D = '#765a40', parts = [], half = y => 62.5 * Math.exp(-y / 92) + (y > 115 ? 0 : 0) + 0.6, beam = (a, b, r, hex = C) => parts.push(limb(a, b, r, r, hex, 5));
  const cross = (A, B, r) => { for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; beam(A[i], B[j], r, D); beam(A[j], B[i], r, D); beam(B[i], B[j], r, D); } };
  const square = (x, z, w, y) => [V(x - w, y, z - w), V(x + w, y, z - w), V(x + w, y, z + w), V(x - w, y, z + w)];
  const low = [0, 14, 28, 42, 57, 72, 87, 101, 115]; for (const sx of [-1, 1]) for (const sz of [-1, 1]) for (let i = 0; i < 8; i++) { const [p, q] = [low[i], low[i + 1]].map(y => { const h = half(y), w = 12.5 - y * 0.065; return square(sx * (h - w), sz * (h - w), w, y); }); for (let k = 0; k < 4; k++) beam(p[k], q[k], 1.5); cross(p, q, 0.65); } // four legs
  for (let y = 115; y < 276;) { const n = Math.min(276, y + 7 + (276 - y) * 0.07), p = square(0, 0, half(y) - (y < 160 ? 0.5 : 0), y), q = square(0, 0, half(n), n); for (let k = 0; k < 4; k++) beam(p[k], q[k], 1.25); cross(p, q, 0.55); y = n; }
  for (const [y, w, h] of [[57, 36, 5], [115, 20.5, 4.5], [276, 6.5, 4]]) parts.push(box(w * 2, h, w * 2, C, 0, y, 0), box(w * 2 + 2.5, 1, w * 2 + 2.5, D, 0, y + h / 2, 0)); parts.push(box(7, 10, 7, C, 0, 284, 0), limb(V(0, 288, 0), V(0, 330, 0), 1.6, 0.35, C, 6));
  for (let k = 0; k < 4; k++) parts.push(paint(new THREE.TorusGeometry(37, 1.7, 5, 26, Math.PI).scale(1, 1.05, 1).translate(0, 14, half(28) + 1).rotateY(k * Math.PI / 2), C)); // the arches
  const g = new THREE.Group(), a = solid(parts, { roughness: 0.7 }), s = 1.3 / mpu; a.material.emissive = new THREE.Color('#ffae42'); g.add(a); g.scale.setScalar(s); g.rotation.y = Math.PI / 4; g.userData.night = n => { a.material.emissiveIntensity = n * 0.75; };
  return { mesh: g, top: d => { const m = d / s; return m < 6 ? 300 * s : m < 21 ? 117 * s : -1e9; }, r: 40 };
}

function christ(mpu) {
  const C = '#dcd8cb', D = '#c6c1b2', parts = [], robe = new THREE.LatheGeometry(new THREE.SplineCurve([[3.6, 8], [3.3, 12], [3, 18], [3.1, 24], [3.4, 29], [2.9, 31.6], [1.3, 32.8], [1.1, 33.6]].map(p => new THREE.Vector2(...p))).getPoints(40), 72), P = robe.attributes.position;
  for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i), z = P.getZ(i), a = Math.atan2(x, z), f = 1 + 0.07 * Math.sin(a * 11 + y * 0.12) * Math.max(0, 1 - (y - 8) / 24); P.setXYZ(i, x * f, y, z * f * 0.8); } robe.computeVertexNormals(); parts.push(paint(robe, C));
  for (const s of [-1, 1]) { parts.push(limb(V(s * 2, 30, 0), V(s * 11, 30.4, 0.2), 1.75, 1.3, C), limb(V(s * 10.8, 30.4, 0.2), V(s * 13.2, 30.5, 0.3), 0.75, 0.6, D), box(1.9, 0.5, 1.1, D, s * 13.9, 30.5, 0.35)); const w = new THREE.Shape([new THREE.Vector2(s * 1.5, 29), new THREE.Vector2(s * 11, 29.4), new THREE.Vector2(s * 10.8, 26.6), new THREE.Vector2(s * 6, 26.4), new THREE.Vector2(s * 2.4, 22)]); parts.push(paint(new THREE.ExtrudeGeometry(w, { depth: 1.5, bevelEnabled: false }).translate(0, 0, -0.7), C)); } // arms wide, sleeves hanging
  parts.push(paint(new THREE.SphereGeometry(1, 18, 14).scale(1.45, 1.95, 1.6).translate(0, 35.4, 0.3), C), paint(new THREE.SphereGeometry(1, 18, 14).scale(1.7, 2, 1.5).translate(0, 35.3, -0.4), D), paint(new THREE.ConeGeometry(0.8, 1.6, 10).rotateX(Math.PI).translate(0, 33.7, 1.2), D), box(8.5, 8, 8.5, '#6f6a62', 0, 4, 0), box(10, 1, 10, '#8b857a', 0, 0.3, 0), box(9.2, 0.7, 9.2, '#8b857a', 0, 7.9, 0));
  const g = new THREE.Group(), a = solid(parts, { roughness: 0.7 }), s = 3.2 / mpu, az = 83 * Math.PI / 180; a.material.emissive = new THREE.Color('#f4ead0'); g.add(a); g.scale.setScalar(s); g.rotation.y = Math.atan2(Math.sin(az), -Math.cos(az)); g.userData.night = n => { a.material.emissiveIntensity = n * 0.55; };
  return { mesh: g, top: d => { const m = d / s; return m < 3.5 ? 36 * s : m < 6 ? 8 * s : -1e9; }, r: 12 };
}

function pyramid(mpu, { base, height, cap }) {
  const N = 34, parts = [], tones = ['#cfae78', '#c4a26c', '#d6b782', '#bd9a64']; for (let i = 0; i < N; i++) { const w = base * (1 - i / N), h = height / N; parts.push(box(w, h + 0.4, w, cap && i > N * 0.76 ? '#e2d3b0' : tones[(i * 7) % 4], 0, h * (i + 0.5), 0)); } parts.push(box(base, 80, base, '#c4a26c', 0, -40, 0));
  const g = new THREE.Group(), a = solid(parts, { roughness: 0.95 }), s = 1.75 / mpu; a.material.emissive = new THREE.Color('#d99a4a'); g.add(a); g.scale.setScalar(s); g.userData.night = n => { a.material.emissiveIntensity = n * 0.3; };
  return { mesh: g, top: d => { const k = 1 - d / s / (base * 0.55); return k > 0 ? height * k * s : -1e9; }, r: base * 0.6 * s, foot: base * 0.72 * s };
}

export const MAKE = { liberty, eiffel, christ, pyramid, ...WONDERS, ...PHISH_MODELS, ...ACT_MODELS, ...EGG_MODELS };
