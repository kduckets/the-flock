// More hand-made landmarks, in metres with the ground at zero. Each model's +z side faces the compass bearing `az` in citylist.js.
import * as THREE from 'three';
import { paint, box, solid } from './hazards.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0), { lerp } = THREE.MathUtils, TAU = Math.PI * 2;
const limb = (a, b, r0, r1, hex, sides = 6) => { const d = b.clone().sub(a), g = new THREE.CylinderGeometry(r1, r0, d.length(), sides).translate(0, d.length() / 2, 0); return paint(g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, d.normalize())).translate(a.x, a.y, a.z), hex); };
const bar = (a, b, w, hex) => { const d = b.clone().sub(a), l = d.length(); return paint(new THREE.BoxGeometry(w, l, w).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, d.normalize())).translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2), hex); };
const flat = g => { g = g.toNonIndexed(); g.computeVertexNormals(); return g; }; // crisp edges for square shapes
const cyl = (r1, r0, h, x, y, z, hex, n = 16) => { const g = new THREE.CylinderGeometry(r1, r0, h, n).translate(x, y + h / 2, z); return paint(n <= 8 && r0 > 4 ? flat(g) : g, hex); }; // y is its foot
const turn = (pts, hex, n = 28, x = 0, y = 0, z = 0) => paint(new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(...p)), n).translate(x, y, z), hex);
const smooth = (pts, k = 24) => new THREE.SplineCurve(pts.map(p => new THREE.Vector2(...p))).getPoints(k).map(p => [Math.max(0, p.x), p.y]);
const tube = (pts, r, hex, n = 40) => paint(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), n, r, 5), hex);
const ONION = smooth([[0.82, 0], [1.02, 0.16], [1.06, 0.36], [0.84, 0.62], [0.4, 0.84], [0.1, 1], [0, 1.16]]);
const onion = (r, h, x, y, z, hex, n = 26) => turn(ONION.map(([a, b]) => [a * r, b * h]), hex, n, x, y, z);
const recolour = (g, f) => { const p = g.attributes.position, c = g.attributes.color, k = new THREE.Color(); for (let i = 0; i < p.count; i += 3) { const x = (p.getX(i) + p.getX(i + 1) + p.getX(i + 2)) / 3, y = (p.getY(i) + p.getY(i + 1) + p.getY(i + 2)) / 3, z = (p.getZ(i) + p.getZ(i + 1) + p.getZ(i + 2)) / 3; k.set(f(x, y, z)); for (let j = 0; j < 3; j++) c.setXYZ(i + j, k.r, k.g, k.b); } return g; };
const grid = (f, nu, nv, hex) => { const p = []; for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const a = f(i / nu, j / nv), b = f((i + 1) / nu, j / nv), c = f((i + 1) / nu, (j + 1) / nv), d = f(i / nu, (j + 1) / nv); for (const q of [a, b, c, a, c, d]) p.push(q.x, q.y, q.z); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.computeVertexNormals(); return paint(g, hex); };

/** Wrap parts up as a landmark. `tops` = [[radius, height], …] says how high it stands at each distance from the middle. */
function done(parts, mpu, m, { big = 1.3, tall = 1, glow = '#ffd9a0', night = 0.4, rough = 0.75, tops = [], deck = null, pad = null, ...more } = {}) {
  if (pad) parts.push(box(pad[0], 60, pad[1], pad[2], 0, -30, 0)); // foundations, for slopes
  const g = new THREE.Group(), a = solid(parts, { roughness: rough }), s = big / mpu; a.material.emissive = new THREE.Color(glow); a.material.emissiveIntensity = 0; g.add(a); g.scale.set(s, s * tall, s); const az = (m.az || 0) * Math.PI / 180; g.rotation.y = Math.atan2(Math.sin(az), -Math.cos(az)); g.userData.night = n => { a.material.emissiveIntensity = n * night; };
  return { mesh: g, top: d => { const k = tops.find(([r]) => d / s < r); return k ? k[1] * s * tall : -1e9; }, r: (tops.at(-1)?.[0] || 0) * s, level: pad && Math.max(pad[0], pad[1]) * 0.42 * s, deck: deck && { half: deck[0] * s, wide: deck[1] * s, y: deck[2] * s * tall }, ...more };
}

function opera(mpu, m) {
  const W = '#f1ede2', parts = [box(92, 13, 172, '#b99c86', 0, 6.5, 0), box(100, 4, 180, '#a98d78', 0, 2, 0)]; for (let i = 0; i < 6; i++) parts.push(box(84, 2.1, 5, '#c4a893', 0, 1 + i * 2, -101 + i * 5));
  const shell = (x, z, w, h, l, dir, yaw) => { // two halves, each a fan of ribs rising from one foot to the ridge
    const M = new THREE.Matrix4().makeRotationY(yaw + (dir < 0 ? Math.PI : 0)).setPosition(x, 13, z), B = V(0, h * 0.1, -l), K = V(0, h * 1.02, -l * 0.62), T = V(0, h, l * 0.34), ridge = t => V(0, 0, 0).addScaledVector(B, (1 - t) ** 2).addScaledVector(K, 2 * t * (1 - t)).addScaledVector(T, t * t);
    const rib = (s, a, t) => { const C = V(s * w / 2, 0, 0), E = ridge(1 - a), Q = C.clone().add(E).multiplyScalar(0.5).add(V(s * w * 0.21, h * 0.2, -l * 0.1 * a)); return V(0, 0, 0).addScaledVector(C, (1 - t) ** 2).addScaledVector(Q, 2 * t * (1 - t)).addScaledVector(E, t * t).applyMatrix4(M); };
    for (const s of [-1, 1]) parts.push(grid((a, t) => rib(s, a, t), 12, 12, W)); parts.push(grid((u, t) => rib(-1, 0.4, t).lerp(rib(1, 0.4, t), u), 6, 10, '#5a4a3c')); // bronze glass behind the mouth
  };
  for (const [x, yaw, k] of [[-21, 0.05, 1], [22, -0.05, 0.86]]) { shell(x - yaw * 60, 62, 30 * k, 25 * k, 24 * k, 1, yaw); shell(x - yaw * 30, 36, 38 * k, 40 * k, 34 * k, 1, yaw); shell(x, 4, 45 * k, 54 * k, 42 * k, 1, yaw); shell(x + yaw * 30, -34, 36 * k, 27 * k, 28 * k, -1, yaw); }
  shell(-34, -66, 16, 14, 14, 1, 0.1); shell(-33, -78, 14, 10, 11, -1, 0.1);
  return done(parts, mpu, m, { rough: 0.42, glow: '#cfd8ff', night: 0.42, tops: [[30, 44], [48, 26], [88, 13]] });
}

/** An open lattice tower: four legs that join at `split`, narrowing as `half` says. */
function lattice(parts, half, levels, split, legW, colour, r) {
  const sq = (x, z, w, y) => [V(x - w, y, z - w), V(x + w, y, z - w), V(x + w, y, z + w), V(x - w, y, z + w)], join = (p, q, c, k) => { for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; parts.push(bar(p[i], q[i], r * k * 2, c), bar(p[i], q[j], r * k, c), bar(p[j], q[i], r * k, c), bar(q[i], q[j], r * k, c)); } };
  for (let i = 0; i + 1 < levels.length; i++) { const [y0, y1] = [levels[i], levels[i + 1]], c = colour((y0 + y1) / 2); if (y0 < split) for (const sx of [-1, 1]) for (const sz of [-1, 1]) join(...[y0, y1].map(y => { const w = lerp(legW, half(split) / 2, y / split), h = half(y) - w; return sq(sx * h, sz * h, w, y); }), c, 0.8); else join(sq(0, 0, half(y0), y0), sq(0, 0, half(y1), y1), c, 1); }
}
function tokyotower(mpu, m) {
  const O = '#e8481c', W = '#f4f1ea', c = y => y < 96 ? O : Math.floor((y - 96) / 28) % 2 ? O : W, parts = [], half = y => 42 * Math.exp(-y / 78) + 2.1, L = [0, 13, 26, 39, 52, 64, 76]; while (L.at(-1) < 250) L.push(L.at(-1) + 6 + (250 - L.at(-1)) * 0.04); L[L.length - 1] = 250; lattice(parts, half, L, 76, 8, c, 1.15);
  parts.push(box(62, 17, 44, '#cfccc4', 0, 8.5, 0), box(27, 9, 27, W, 0, 150, 0), box(27.4, 2.6, 27.4, '#42617c', 0, 148.5, 0), box(27.4, 2.6, 27.4, '#42617c', 0, 152.5, 0), box(20, 3, 20, O, 0, 156, 0), cyl(6.5, 6, 6, 0, 246, 0, W, 16), cyl(6.7, 6.7, 1.8, 0, 248.5, 0, '#42617c', 16)); for (let i = 0; i < 8; i++) parts.push(cyl(1.9 - i * 0.2, 2.1 - i * 0.2, 10.2, 0, 252 + i * 10, 0, i % 2 ? O : W, 8));
  return done(parts, mpu, m, { glow: '#ff7a2c', night: 0.7, tops: [[5, 252], [15, 156], [30, 17]] });
}

/** A long bridge along z with two towers. Deck and cable shapes come from citylist.js. */
function suspension(mpu, m) {
  const { span, side, deck, tower, wide, colour, stone } = m, parts = [], H = span / 2, end = H + side, C = colour, K = stone ? '#b9a68c' : C, x = wide / 2; parts.push(box(wide, 2.2, end * 2, stone ? '#8d8478' : '#6d6a68', 0, deck, 0)); for (const s of [-1, 1]) parts.push(box(1.4, stone ? 5 : 7.5, end * 2, C, s * x, deck - (stone ? 0 : 1.5), 0), box(0.8, 0.8, end * 2, C, s * x, deck + (stone ? 4 : 4), 0));
  for (const t of [-1, 1]) { const z = t * H; if (stone) { // granite, with a pair of pointed arches
      for (const px of [-1, 0, 1]) parts.push(box(7, tower - 12, 14, K, px * (x + 1), (tower - 12) / 2, z)); parts.push(box(wide + 9, deck - 4, 16, '#a8957b', 0, (deck - 4) / 2, z), box(wide + 9, 17, 14.5, K, 0, tower - 9, z), box(wide + 12, 2.5, 17, '#cbb99d', 0, tower, z)); for (const s of [-1, 1]) for (const q of [-1, 1]) parts.push(paint(flat(new THREE.CylinderGeometry(0.01, 5.5, 14, 4, 1)).rotateY(Math.PI / 4).rotateX(Math.PI).scale(0.62, 1, 1.8).translate(s * (x + 1) / 2 + q * (x / 2 - 3.4), tower - 24, z), K)); }
    else { for (const s of [-1, 1]) for (let i = 0; i < 4; i++) { const a = [0, deck + 6, lerp(deck, tower, 0.4), lerp(deck, tower, 0.72), tower]; parts.push(box(7.6 - i * 1.1, a[i + 1] - a[i], 12 - i * 1.7, C, s * x, (a[i] + a[i + 1]) / 2, z)); } for (const [k, h] of [[0.32, 9], [0.56, 8], [0.77, 7], [0.96, 7]]) parts.push(box(wide, h, 6, C, 0, lerp(deck, tower, k), z)); parts.push(bar(V(-x, 6, z), V(x, deck - 8, z), 3, C), bar(V(x, 6, z), V(-x, deck - 8, z), 3, C), box(wide + 26, 9, 34, '#9b958a', 0, 0, z)); } }
  const low = deck + 6, cable = z => { const a = Math.abs(z); return a <= H ? low + (tower - low) * (a / H) ** 2 : lerp(tower, deck + 2, ((a - H) / side) ** 0.9); }, cx = stone ? [-x, 0, x] : [-x, x];
  for (const s of cx) { const P = []; for (let i = 0; i <= 60; i++) { const z = -end + i / 60 * end * 2; P.push(V(s, cable(z), z)); } P.push(V(s, tower, -H), V(s, tower, H)); P.sort((a, b) => a.z - b.z); for (let i = 0; i + 1 < P.length; i++) if (P[i + 1].z - P[i].z > 0.1) parts.push(limb(P[i], P[i + 1], stone ? 0.7 : 1.1, stone ? 0.7 : 1.1, C, 5)); for (let z = -end + 16; z < end; z += 16) if (Math.abs(Math.abs(z) - H) > 6 && cable(z) > deck + 3) parts.push(box(0.45, cable(z) - deck, 0.45, C, s, (cable(z) + deck) / 2, z)); if (stone) for (const t of [-1, 1]) for (let k = 1; k < 9; k++) for (const d of [-1, 1]) parts.push(bar(V(s, tower - 1, t * H), V(s, deck, t * H + d * k * 14), 0.35, C)); }
  return done(parts, mpu, m, { big: 1, tall: 1.4, night: 0.45, glow: stone ? '#ffcf8a' : '#ff6a3c', deck: [end, x + 3, deck + 1.2], sea: true });
}
function harbourbridge(mpu, m) {
  const C = '#6f7a80', parts = [], H = 251, x = 15, lo = z => 8 + 108 * (1 - (z / H) ** 2), hi = z => 66 + 68 * (1 - (Math.abs(z) / H) ** 2.1), N = 28; parts.push(box(49, 3, 1000, '#5f6568', 0, 52, 0));
  for (const s of [-x, x]) for (let i = 0; i < N; i++) { const a = -H + i / N * H * 2, b = -H + (i + 1) / N * H * 2, P = V(s, lo(a), a), Q = V(s, lo(b), b), R = V(s, hi(a), a), S = V(s, hi(b), b); parts.push(bar(P, Q, 3.4, C), bar(R, S, 3, C), bar(P, R, 1.5, C), i < N / 2 ? bar(R, Q, 1.3, C) : bar(P, S, 1.3, C)); if (lo(a) > 55) parts.push(box(0.9, lo(a) - 52, 0.9, C, s, (lo(a) + 52) / 2, a)); if (s < 0 && i % 2 === 0) parts.push(box(x * 2, 1.4, 1.4, C, 0, hi(a), a), lo(a) > 62 || lo(a) < 42 ? box(x * 2, 1.4, 1.4, C, 0, lo(a), a) : box(1, 1, 1, C, 0, 52, a)); }
  for (const t of [-1, 1]) for (const s of [-1, 1]) parts.push(paint(flat(new THREE.CylinderGeometry(9, 11, 89, 4)).rotateY(Math.PI / 4).translate(s * 30, 44.5, t * (H + 14)), '#c2b49b'), box(15, 3, 15, '#a99b82', s * 30, 80, t * (H + 14))); for (const t of [-1, 1]) for (let k = 1; k < 5; k++) for (const s of [-1, 1]) parts.push(box(5, 52, 5, '#a99b82', s * 16, 26, t * (H + 14 + k * 48)));
  return done(parts, mpu, m, { big: 1, tall: 1.4, night: 0.3, deck: [500, 25, 53.6], sea: true });
}
function towerbridge(mpu, m) {
  const K = '#c9bda3', K2 = '#b2a589', B = '#4f97c4', R = '#5d6672', parts = [box(16, 1.8, 250, '#7a7c80', 0, 9, 0)];
  for (const s of [-1, 1]) { parts.push(box(1, 3, 250, B, s * 8, 10.4, 0)); for (const y of [42, 46]) parts.push(box(3.6, 0.9, 62, B, s * 5, y, 0)); for (let z = -28; z <= 28; z += 7) parts.push(bar(V(s * 6.7, 42, z - 3.5), V(s * 6.7, 46, z + 3.5), 0.5, '#e6edf0'), box(3.7, 4, 0.5, '#e6edf0', s * 5, 44, z)); }
  for (const t of [-1, 1]) { const z = t * 41; parts.push(box(34, 9, 22, K2, 0, 3, z), box(17, 14, 15, K, 0, 33, z), box(17.4, 1.2, 15.4, K2, 0, 26, z), box(17.4, 1.2, 15.4, K2, 0, 40, z)); for (const s of [-1, 1]) parts.push(box(4.4, 20, 15, K, s * 6.3, 17, z)); parts.push(box(17, 6, 15, K, 0, 24, z), cyl(0.3, 10.5, 15, 0, 41, z, R, 4).rotateY(0), cyl(0.15, 0.3, 5, 0, 55, z, '#d9b64a', 5)); for (const sx of [-1, 1]) for (const sz of [-1, 1]) parts.push(cyl(2.1, 2.3, 42, sx * 8.2, 5, z + sz * 7.2, K, 8), cyl(0.05, 2.7, 9, sx * 8.2, 47, z + sz * 7.2, R, 8)); for (const s of [-1, 1]) for (const y of [30, 36]) for (const w of [-4, 0, 4]) parts.push(box(17.3, 3.6, 1.6, '#3d4650', 0, y, z + w), box(1.6, 3.6, 15.3, '#3d4650', w, y, z)); parts.push(box(20, 20, 9, K, 0, 12, t * 124), box(9, 11, 9.4, '#3a4048', 0, 13, t * 124));
    for (const s of [-1, 1]) { const top = V(s * 8, 40, t * 49), P = []; for (let i = 0; i <= 12; i++) { const u = i / 12; P.push(V(s * 8, 12 + 28 * (1 - u) ** 2 + (u > 0.72 ? (u - 0.72) * 34 : 0), t * (49 + u * 72))); } for (let i = 0; i < 12; i++) { parts.push(bar(P[i], P[i + 1], 1.7, B)); if (i && P[i].y > 13) parts.push(box(0.5, P[i].y - 10, 0.5, '#e6edf0', P[i].x, (P[i].y + 10) / 2, P[i].z)); } } }
  return done(parts, mpu, m, { tall: 1.25, night: 0.45, deck: [125, 9, 10], sea: true });
}

function taj(mpu, m) {
  const W = '#f0ebe1', S = '#dcd5c8', D = '#8f8a86', parts = [box(97, 7, 97, W, 0, 3.5, 0), box(99, 1, 99, S, 0, 7, 0), box(112, 3, 112, '#b06a4a', 0, 0.6, 0)];
  const body = new THREE.Shape(); [[-28, -18], [-18, -28], [18, -28], [28, -18], [28, 18], [18, 28], [-18, 28], [-28, 18]].forEach((p, i) => body[i ? 'lineTo' : 'moveTo'](...p)); body.closePath(); parts.push(paint(new THREE.ExtrudeGeometry(body, { depth: 23, bevelEnabled: false }).rotateX(-Math.PI / 2).translate(0, 7, 0), W));
  const arch = (w, h, d, x, y, z, ry, hex) => { const s = new THREE.Shape(); s.moveTo(-w / 2, 0); s.lineTo(-w / 2, h * 0.62); s.quadraticCurveTo(-w / 2, h * 0.86, 0, h); s.quadraticCurveTo(w / 2, h * 0.86, w / 2, h * 0.62); s.lineTo(w / 2, 0); return paint(new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false }).translate(0, 0, z).rotateY(ry).translate(x, y, 0), hex); };
  for (let i = 0; i < 4; i++) { const r = i * Math.PI / 2; parts.push(box(20, 27.5, 2, W, 0, 20.7, 28.2).rotateY(r), arch(13, 21, 0.4, 0, 7.5, 29.1, r, D)); for (const s of [-1, 1]) for (const y of [8.5, 19]) parts.push(arch(5.4, 8.6, 0.4, 0, y, 28, r, D).translate(Math.cos(r) * s * 14, 0, -Math.sin(r) * s * 14)); for (const y of [8.5, 19]) parts.push(arch(6, 8.6, 0.4, 0, y, 32.5, r + Math.PI / 4, D)); }
  parts.push(cyl(10.6, 11, 9, 0, 30, 0, W, 32), onion(12.6, 23, 0, 38.5, 0, W, 40), cyl(0.15, 0.7, 9, 0, 63, 0, '#d9b64a', 8)); for (const a of [1, 3, 5, 7]) { const x = Math.cos(a * Math.PI / 4) * 21, z = Math.sin(a * Math.PI / 4) * 21; for (let i = 0; i < 8; i++) parts.push(cyl(0.45, 0.45, 5, x + Math.cos(i * TAU / 8) * 3.6, 30, z + Math.sin(i * TAU / 8) * 3.6, W, 6)); parts.push(cyl(4.6, 4.6, 0.7, x, 35, z, S, 16), onion(4.4, 6.4, x, 35.6, z, W, 20)); }
  for (const x of [-45, 45]) for (const z of [-45, 45]) { parts.push(cyl(2.3, 3.1, 33, x, 7, z, W, 16)); for (const y of [17, 27, 38]) parts.push(cyl(3.6, 3.2, 1, x, y, z, S, 16)); parts.push(cyl(1.9, 2, 5, x, 39, z, W, 8), onion(2.6, 4, x, 43.6, z, W, 16)); }
  return done(parts, mpu, m, { big: 1.6, pad: [111, 111, '#a5624a'], rough: 0.5, glow: '#cdd9ff', night: 0.38, tops: [[11, 60], [30, 31], [50, 7]] });
}

function pisa(mpu, m) {
  const W = '#ece6d8', S = '#cfc7b5', D = '#a59d8d', parts = [cyl(7.7, 7.9, 10.5, 0, 0, 0, W, 30), cyl(8.6, 8.6, 0.8, 0, 10.5, 0, S, 30)]; for (let i = 0; i < 15; i++) { const a = i / 15 * TAU; parts.push(cyl(0.4, 0.4, 10, Math.sin(a) * 8, 0, Math.cos(a) * 8, S, 6)); }
  for (let f = 0; f < 6; f++) { const y = 11.3 + f * 5.9; parts.push(cyl(6.1, 6.1, 5.9, 0, y, 0, D, 24), cyl(8.4, 8.2, 1.3, 0, y + 4.6, 0, W, 30)); for (let i = 0; i < 26; i++) { const a = i / 26 * TAU; parts.push(cyl(0.3, 0.3, 4.6, Math.sin(a) * 7.7, y, Math.cos(a) * 7.7, W, 6)); } }
  parts.push(cyl(5.4, 5.6, 7.5, 0, 46.7, 0, W, 24), cyl(6, 6, 0.8, 0, 54, 0, S, 24)); for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; parts.push(box(1.9, 4.4, 0.4, '#5b554b', 0, 50, 5.5).rotateY(a)); } const lean = parts.map(p => p.rotateX(5.5 * Math.PI / 180)); lean.push(cyl(12, 12.5, 1, 0, -0.4, 0, S, 30)); // a touch more than the real four degrees
  return done(lean, mpu, m, { big: 2.3, tops: [[8.5, 55]] });
}

function colosseum(mpu, m) {
  const K = '#d2b48a', K2 = '#bb9a70', D = '#5c4632', parts = [], ex = 1.2, ring = (r0, r1, y0, y1, a0, a1, hex) => paint(new THREE.LatheGeometry([[r0, y0], [r1, y0], [r1, y1], [r0, y1], [r0, y0]].map(p => new THREE.Vector2(...p)), Math.ceil((a1 - a0) * 13), a0, a1 - a0).scale(1, 1, ex), hex);
  parts.push(ring(60, 70, -40, 0, 0, TAU, K2), ring(70, 78, -40, 0, 0.45, 3.75, K2), ring(66, 70, 0, 27, 0, TAU, K), ring(73, 78, 0, 48.5, 0.45, 3.75, K), ring(70, 74, 0, 36, 0.3, 3.95, K2)); for (const [y, r, a, b] of [[12, 70.6, 0, TAU], [24, 70.6, 0, TAU], [12, 78.7, 0.45, 3.75], [24, 78.7, 0.45, 3.75], [36, 78.7, 0.45, 3.75], [47.6, 79, 0.45, 3.75]]) parts.push(ring(r - 2, r, y, y + 1.3, a, b, K2));
  for (let i = 0; i < 80; i++) { const a = i / 80 * TAU, big = a > 0.5 && a < 3.7, r = big ? 78 : 70, p = V(Math.sin(a) * r, 0, Math.cos(a) * r * ex), n = Math.atan2(Math.sin(a), Math.cos(a) / ex); for (const y of big ? [6, 18, 30] : [6, 18]) { const s = new THREE.Shape(); s.moveTo(-1.9, -4.6); s.lineTo(-1.9, 1.4); s.absarc(0, 1.4, 1.9, Math.PI, 0, true); s.lineTo(1.9, -4.6); parts.push(paint(new THREE.ExtrudeGeometry(s, { depth: 0.5, bevelEnabled: false, curveSegments: 6 }).rotateY(n).translate(p.x, y, p.z), D)); } if (big && i % 2) parts.push(box(1.6, 2.2, 0.5, D, 0, 0, 0).rotateY(n).translate(p.x, 42, p.z)); }
  parts.push(paint(new THREE.LatheGeometry([[0, 2], [40, 2], [40, 5], [47, 9], [48, 11], [56, 17], [57, 20], [66, 26]].map(p => new THREE.Vector2(...p)), 64).scale(1, 1, ex), '#c0a27a')); for (let i = -8; i <= 8; i++) parts.push(box(1.4, 2.6, 2 * Math.sqrt(Math.max(0, 38 * 38 - (i * 4.4) ** 2)) * ex, K2, i * 4.4, 3, 0));
  return done(parts, mpu, m, { big: 1.35, pad: [100, 120, '#bb9a70'], rough: 0.9, glow: '#ffb35c', night: 0.55, tops: [[42, 4], [58, 15], [70, 27], [86, 40]] });
}

function stonehenge(mpu, m) {
  const parts = [cyl(27, 28, 1, 0, -0.6, 0, '#6c7f45', 40)], T = ['#9a9a92', '#8a8b85', '#a7a59b', '#7f817c'], stone = (w, h, d, x, y, z, ry, i) => { const g = new THREE.BoxGeometry(w, h, d, 2, 4, 2), P = g.attributes.position; for (let k = 0; k < P.count; k++) { const a = P.getX(k), b = P.getY(k), c = P.getZ(k), t = 1 - 0.12 * (b / h + 0.5), j = 0.05 * Math.sin(a * 3 + b * 2 + i * 7) + 0.05 * Math.sin(c * 4 + b * 3 + i * 3); P.setXYZ(k, a * t + j, b, c * t + j); } g.computeVertexNormals(); parts.push(paint(g.rotateY(ry).translate(x, y + h / 2, z), T[i % 4])); };
  const gone = new Set([8, 9, 12, 13, 14, 17, 18, 19, 24]); for (let i = 0; i < 30; i++) { if (gone.has(i)) continue; const a = i / 30 * TAU; stone(2.2, 4.4, 1.2, Math.sin(a) * 15.5, 0, Math.cos(a) * 15.5, a, i); if (!gone.has((i + 1) % 30) && i !== 5 && i !== 22) { const b = a + TAU / 60; stone(3.3, 0.9, 1.2, Math.sin(b) * 15.5, 4.4, Math.cos(b) * 15.5, b, i + 1); } }
  for (const [k, h] of [[-2, 6], [-1, 6.5], [0, 7.3], [1, 6.5], [2, 6]]) { const a = Math.PI + k * 0.78, x = Math.sin(a) * 7.6, z = Math.cos(a) * 7.6; for (const s of [-1, 1]) if (!(k === 1 && s === 1)) stone(2.2, h, 1.3, x + Math.cos(a) * s * 1.6, 0, z - Math.sin(a) * s * 1.6, a, k + 5 + s); if (k !== 1) stone(5, 1.1, 1.4, x, h, z, a, k + 6); else stone(1.4, 1.2, 6, x * 0.6, 0, z * 0.6, 1, 3); } for (let i = 0; i < 18; i++) if (i % 5 !== 3) { const a = i / 18 * TAU; stone(0.9, 1.7, 0.7, Math.sin(a) * 11.6, 0, Math.cos(a) * 11.6, a, i); } stone(2.4, 1, 5, 9, 0, -20, 0.4, 2);
  return done(parts, mpu, m, { big: 6, pad: [36, 36, '#6c7f45'], rough: 0.95, night: 0.15, tops: [[18, 5.4]] });
}

function needle(mpu, m) {
  const W = '#efece4', parts = [], r = y => 5 + 11.5 * ((y - 112) / 112) ** 2, tilt = 3; for (let k = 0; k < 3; k++) { const a = k * TAU / 3; for (const s of [-1, 1]) { const P = []; for (let i = 0; i <= 14; i++) { const y = i / 14 * 150, q = y > 112 ? 5 + (y - 112) ** 2 * 0.0035 : r(y), b = a + s * 2.1 / q * 0.8; P.push(V(Math.sin(b) * q, y, Math.cos(b) * q)); } parts.push(tube(P, 1, W, 26)); } } parts.push(cyl(3, 3.4, 150, 0, 0, 0, '#c9c6bf', 6)); for (const y of [30, 60, 90, 120]) parts.push(cyl(r(Math.min(y, 112)) + 0.8, r(Math.min(y, 112)) + 0.8, 1.2, 0, y, 0, W, 12));
  parts.push(turn([[3, 146], [9, 149], [19, 152.5], [21, 153.5], [21, 154.5], [14, 156]], W, 40), turn([[13.5, 155.5], [14.5, 158.5]], '#33434e', 40), turn([[21.5, 158.4], [21.5, 159.4], [13, 161.5], [5, 165], [2, 170], [0.9, 173], [0.3, 184], [0, 184]], W, 40), turn([[20.9, 154.6], [21, 154.9], [20, 154.9]], '#f0a23c', 40), cyl(10, 12, 7, 0, 0, 0, '#b7b3aa', 24));
  return done(parts, mpu, m, { big: 1.5, night: 0.45, tops: [[5, 170], [21, 160]] });
}
function cntower(mpu, m) {
  const C = '#cfcac0', D = '#aaa59b', parts = [cyl(5, 9, 446, 0, 0, 0, C, 6)]; for (let k = 0; k < 3; k++) parts.push(paint(new THREE.BufferGeometry().copy(grid((u, t) => V((u - 0.5) * lerp(7, 3.5, t), t * 330, lerp(27, 7, t ** 0.72)), 4, 24, C)).rotateY(k * TAU / 3), C), ...[-1, 1].map(s => grid((u, t) => V(s * lerp(3.5, 1.75, t), t * 330, u * lerp(27, 7, t ** 0.72)), 2, 24, D).rotateY(k * TAU / 3)));
  parts.push(turn(smooth([[7, 328], [14, 333], [19.5, 338], [19.8, 343]], 14), '#e9e6de', 40), turn([[19.8, 343], [18.4, 344], [18.4, 350]], '#33424d', 40), turn([[19, 350], [19, 352], [16, 353], [16, 357], [12, 361], [6, 366]], C, 40), turn([[5, 442], [8.5, 446], [8.5, 450], [5, 454], [3, 458]], '#e9e6de', 24)); for (let i = 0; i < 6; i++) parts.push(cyl(2.2 - i * 0.34, 2.5 - i * 0.34, 16.5, 0, 455 + i * 16.3, 0, i % 2 ? '#c8432f' : '#f0eee8', 8));
  return done(parts, mpu, m, { glow: '#7f8cff', night: 0.4, tops: [[6, 455], [19, 353]] });
}

function arch(mpu, m) { // a weighted catenary with a triangular section, wide at the feet
  const N = 60, k = 0.0329, X = 94, T = Math.cosh(k * X) - 1, at = u => { const x = (u * 2 - 1) * X; return V(0, 190 * (1 - (Math.cosh(k * x) - 1) / T), x); }, ring = u => { const p = at(u), d = at(Math.min(1, u + 0.004)).sub(at(Math.max(0, u - 0.004))).normalize(), n = V(0, d.z, -d.y).normalize(), w = lerp(5.2, 16.5, Math.abs(u * 2 - 1) ** 1.6) / 2, s = V(1, 0, 0); if (n.y < 0) n.negate(); return [p.clone().addScaledVector(n, -w * 1.1), p.clone().addScaledVector(n, w * 0.6).addScaledVector(s, w), p.clone().addScaledVector(n, w * 0.6).addScaledVector(s, -w)]; };
  const parts = [0, 1, 2].map(i => grid((u, t) => { const r = ring(u); return r[i].clone().lerp(r[(i + 1) % 3], t); }, N, 1, i === 1 ? '#dfe4e8' : '#c3cad0')); for (const s of [-1, 1]) parts.push(box(15, 40, 13, '#c3cad0', 0, -20, s * 94)); return done(parts, mpu, m, { rough: 0.22, glow: '#e6ecff', night: 0.45 });
}
const obelisk = (mpu, m) => done([paint(flat(new THREE.CylinderGeometry(7.4, 11.9, 152, 4)).rotateY(Math.PI / 4).translate(0, 76, 0), '#ece6da'), paint(flat(new THREE.CylinderGeometry(0.01, 7.4, 17, 4)).rotateY(Math.PI / 4).translate(0, 160.5, 0), '#f4efe5'), cyl(26, 27, 1.5, 0, -0.5, 0, '#cfc8b8', 32)], mpu, m, { night: 0.45, tops: [[8.5, 160]] });

function sagrada(mpu, m) {
  const K = '#cdb189', K2 = '#b89a72', D = '#5f4c36', parts = [], spire = (x, z, r, h, y0 = 0, tip = '#d9574a') => { const P = smooth([[r, 0], [r * 0.98, h * 0.35], [r * 0.8, h * 0.62], [r * 0.46, h * 0.84], [r * 0.2, h * 0.95], [0, h]], 18); parts.push(turn(P, K, 14, x, y0, z), paint(new THREE.IcosahedronGeometry(r * 0.36, 1).translate(x, y0 + h, z), tip)); for (let k = 0; k < 8; k++) for (let j = 0; j < 5; j++) { const t = 0.36 + j * 0.095, q = P[Math.round(t * 18)][0], a = (k + 0.5) / 8 * TAU; parts.push(box(r * 0.2, h * 0.055, 0.5, D, 0, 0, q + 0.02).rotateY(a).translate(x, y0 + t * h, z)); } };
  parts.push(box(45, 45, 88, K, 0, 22.5, 0), box(62, 40, 30, K, 0, 20, 6), paint(flat(new THREE.CylinderGeometry(0.1, 24, 16, 4)).rotateY(Math.PI / 4).scale(1, 1, 2.3).translate(0, 52, 0), K2), cyl(21, 22, 42, 0, 0, -40, K, 18), cyl(4, 21, 14, 0, 42, -40, K2, 18)); for (let i = -4; i <= 4; i++) for (const s of [-1, 1]) parts.push(box(1, 22, 4, D, s * 22.6, 26, i * 9), cyl(0.1, 2.4, 9, s * 22, 44, i * 9 + 4.5, i % 2 ? '#c8763a' : '#7f9a4c', 8));
  for (const s of [-1, 1]) { [-15, -5.2, 5.2, 15].forEach((z, i) => spire(s * 34, 6 + z, 4.7, i === 0 || i === 3 ? 98 : 107)); for (const z of [-9, 0, 9]) parts.push(paint(new THREE.ConeGeometry(4.6, 26, 4).translate(s * 37, 24, 6 + z), K2), box(1.5, 12, 4, D, s * 39, 6, 6 + z)); }
  for (const [x, z] of [[-11, -5], [11, -5], [-11, 17], [11, 17]]) spire(x, z, 6, 92, 43, '#f2ead2'); spire(0, -34, 7.5, 92, 46, '#f7f2dc'); spire(0, 6, 8.6, 122, 45, '#f2ead2'); parts.push(box(1.8, 14, 1.8, '#f7f2e4', 0, 171, 6), box(9, 1.8, 1.8, '#f7f2e4', 0, 173, 6));
  return done(parts, mpu, m, { rough: 0.85, pad: [60, 88, '#b89a72'], glow: '#ffc67a', night: 0.42, tops: [[8, 165], [20, 90], [38, 60]] });
}

function basil(mpu, m) {
  const B = '#a8432f', W = '#efe6d6', G = '#4f7d55', parts = [box(48, 7, 48, '#b8543c', 0, 3.5, 0), box(50, 1.2, 50, W, 0, 7, 0)]; for (let i = -5; i <= 5; i++) for (const r of [0, 1, 2, 3]) parts.push(box(2.4, 4.4, 0.5, W, i * 4.2, 3, 24.1).rotateY(r * Math.PI / 2));
  const tower = (x, z, r, h, dr, f) => { parts.push(cyl(r, r * 1.06, h - 7, x, 7, z, B, 8)); for (const y of [0.42, 0.62, 0.84]) parts.push(cyl(r * 1.13, r * 1.13, 0.9, x, 7 + (h - 7) * y, z, W, 8)); for (let k = 0; k < 8; k++) parts.push(box(r * 0.26, (h - 7) * 0.13, 0.4, '#3b2a26', 0, 7 + (h - 7) * 0.73, r * 0.95).rotateY((k + 0.5) / 8 * TAU).translate(x, 0, z), paint(new THREE.ConeGeometry(r * 0.36, r * 0.75, 4).translate(0, 7 + (h - 7) * 0.5, r * 0.98).rotateY((k + 0.5) / 8 * TAU).translate(x, 0, z), k % 2 ? G : W)); parts.push(cyl(dr * 0.72, dr * 0.72, 2, x, h - 0.6, z, W, 14), recolour(onion(dr, dr * 2.15, x, h + 1, z, W, 32), (a, b, c) => f(Math.atan2(a - x, c - z), (b - h) / (dr * 2.15))), cyl(0.1, 0.3, 4, x, h + 1 + dr * 2.35, z, '#e2b93b', 6), box(1.6, 0.35, 0.35, '#e2b93b', x, h + 3.4 + dr * 2.35, z)); };
  const st = (n, c1, c2, w = 0) => (a, y) => ((a / TAU * n + y * w) % 1 + 1) % 1 < 0.5 ? c1 : c2, scale = (n, m2, c1, c2) => (a, y) => (Math.floor(a / TAU * n) + Math.floor(y * m2)) % 2 ? c1 : c2;
  const D = [[0, 17, 5, 34, 5.8, st(10, '#2f6fae', '#f2efe6')], [17, 0, 5, 34, 5.8, st(8, '#3c8a55', '#e8c95a', 3)], [0, -17, 5, 34, 5.8, scale(16, 9, '#c8402f', '#f0e7d2')], [-17, 0, 5, 34, 5.8, scale(16, 9, '#3f8f63', '#c8432f')], [13.5, 13.5, 3.8, 24, 4.2, st(9, '#d9483a', '#f3ead6', 2.4)], [13.5, -13.5, 3.8, 24, 4.2, st(10, '#2f8f86', '#efe3b8', -3)], [-13.5, -13.5, 3.8, 24, 4.2, st(8, '#e0b13c', '#3f7f4f', 2.6)], [-13.5, 13.5, 3.8, 24, 4.2, st(8, '#2f63a6', '#f3efe2', 2)]]; for (const d of D) tower(...d);
  parts.push(cyl(7, 7.6, 27, 0, 7, 0, B, 8), cyl(7.8, 7.8, 1.2, 0, 33, 0, W, 8), recolour(cyl(1.5, 6.6, 21, 0, 34, 0, B, 8), (x, y) => Math.floor(y / 2.6) % 3 === 0 ? W : B), cyl(1.4, 1.5, 2.4, 0, 55, 0, W, 8), onion(2.5, 5, 0, 57, 0, '#f0c23a', 20), cyl(0.12, 0.3, 4, 0, 62, 0, '#e2b93b', 6), box(2, 0.4, 0.4, '#e2b93b', 0, 64.6, 0));
  return done(parts, mpu, m, { big: 2, pad: [48, 48, '#a84a34'], rough: 0.6, night: 0.42, tops: [[6, 58], [22, 38], [26, 8]] });
}

function burj(mpu, m) {
  const parts = [], H = 285, sec = t => { const d = 62 * Math.sqrt(Math.max(0, 1 - t ** 1.9)) + 5, w = 0.62 * d + 6; return [V(0, t * H, -26), V(w, t * H, -26 + d), V(-w, t * H, -26 + d)]; };
  for (const [i, c] of [[0, '#7fa5bd'], [1, '#f3f1ec'], [2, '#7fa5bd']]) { const g = grid((t, u) => { const s = sec(t), p = s[i].clone().lerp(s[(i + 1) % 3], u); if (i === 1) p.z += Math.sin(u * Math.PI) * 5; return p; }, 44, 10, c); parts.push(i === 1 ? recolour(g, (x, y) => Math.floor(y / 23) % 2 ? '#f3f1ec' : '#e6e4df') : recolour(g, (x, y) => Math.floor(y / 6.5) % 2 ? '#5f8aa6' : '#dfe5e8')); }
  for (const s of [-1, 1]) { const P = []; for (let i = 0; i <= 20; i++) { const q = sec(i / 20)[1]; P.push(V(s * (q.x + 2), q.y, q.z + 3)); } parts.push(tube(P, 2, '#f7f7f5', 40)); for (const y of [45, 110, 175]) parts.push(bar(V(s * 3, y + 48, -27), V(s * (sec(y / H)[1].x + 1), y, sec(y / H)[1].z), 2.6, '#f7f7f5')); }
  parts.push(limb(V(0, 0, -29), V(0, 321, -29), 3.2, 1, '#f7f7f5', 8), cyl(12, 11, 1.6, 0, 212, 36, '#d7dcdf', 24), bar(V(0, 200, 14), V(0, 211, 34), 3, '#f7f7f5'), cyl(17, 17, 5, 0, 200, -34, '#dfe3e6', 20), box(96, 5, 96, '#d9cdb4', 0, 0, 0));
  return done(parts, mpu, m, { rough: 0.4, glow: '#8fb4ff', night: 0.5, tops: [[14, 285], [34, 180]] });
}

export const WONDERS = { opera, tokyotower, suspension, harbourbridge, towerbridge, taj, pisa, colosseum, stonehenge, needle, cntower, arch, obelisk, sagrada, basil, burj };
