// Builds and animates birds: a painted body, individually laid feathers, a bending wing, and a hat.
import * as THREE from 'three';
import { AIR, AIR_GLSL } from './sky.js';
import { speciesById, PLUMAGES } from './species.js';
import { buildHat, crownOn } from './hats.js';
import { Trickster } from './tricks.js';

const lerp = THREE.MathUtils.lerp, clamp = THREE.MathUtils.clamp, ss = THREE.MathUtils.smoothstep;
const C = h => new THREE.Color(h);

/* --------------------------------------------------------------- material */

export function featherMaterial(opts = {}, wing = null) {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.78, metalness: 0, ...opts });
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, AIR, wing || {});
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
        varying vec3 vRelW;
        ${wing ? `uniform float uA, uB, uFold, uTwist, uSpanL;
        vec2 r2(vec2 p, float a) { float c = cos(a), s = sin(a); return vec2(c * p.x - s * p.y, s * p.x + c * p.y); }
        vec3 bend(vec3 p, inout vec3 n) {
          float j = uSpanL * 0.42, w = smoothstep(j * 0.8, j * 1.25, p.x), th = uFold * 1.25 * w;
          p.xz = r2(p.xz - vec2(j, 0.0), th) + vec2(j, 0.0);
          p.xz = r2(p.xz, uFold * 0.5 * smoothstep(0.0, 0.15, p.x));
          p.y -= p.z * uTwist * smoothstep(0.0, uSpanL, p.x);
          float x = max(p.x, 0.0), over = max(x - j, 0.0), k = smoothstep(j * 0.7, j * 1.4, x), a = mix(uA, uB, k);
          vec2 q = vec2(cos(uA), sin(uA)) * min(x, j) + vec2(cos(uB), sin(uB)) * over; q.x += min(p.x, 0.0);
          q += vec2(-sin(a), cos(a)) * p.y; n.xy = r2(n.xy, a);
          return vec3(q, p.z);
        }` : ''}`)
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
        ${wing ? 'vec3 bentP = bend(position, objectNormal);' : ''}`)
      .replace('#include <begin_vertex>', wing ? 'vec3 transformed = bentP;' : '#include <begin_vertex>')
      .replace('#include <project_vertex>', `#include <project_vertex>
        vRelW = (modelMatrix * vec4(transformed, 1.0)).xyz - cameraPosition;`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vRelW; ${AIR_GLSL}`)
      .replace('#include <fog_fragment>', `
        vec3 wN = normalize((vec4(normal, 0.0) * viewMatrix).xyz), wV = normalize(-vRelW);
        float rim = pow(1.0 - clamp(abs(dot(wN, wV)), 0.0, 1.0), 3.0);
        gl_FragColor.rgb += diffuseColor.rgb * (skyCol(normalize(wN + vec3(0., .4, 0.))) * rim * 0.55);
        ${wing ? `float thru = max(dot(-wV, uLight), 0.0); // sun glowing through flight feathers
        gl_FragColor.rgb += diffuseColor.rgb * uSunCol * (0.10 + 0.5 * pow(thru, 3.0)) * max(-dot(wN, uLight), 0.0) * 1.4;` : ''}
        gl_FragColor.rgb = haze(gl_FragColor.rgb, vRelW);`);
  };
  m.customProgramCacheKey = () => wing ? 'wing' : 'plain';
  return m;
}

/* ------------------------------------------------------------- geometry */

class Mesher {
  constructor() { this.p = []; this.c = []; this.i = []; }
  v(x, y, z, col) { this.p.push(x, y, z); this.c.push(col.r, col.g, col.b); return this.p.length / 3 - 1; }
  quad(a, b, c, d) { this.i.push(a, b, d, b, c, d); }
  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.setIndex(this.i); g.computeVertexNormals(); return g;
  }
  /** One feather: a cambered strip from (x,y,z) heading along angle a (0 = outward +x, π/2 = back +z). */
  feather(x, y, z, a, len, wid, base, tip, { tipAt = 0.72, sharp = 0.5, droop = 0, narrow = 0 } = {}) {
    const S = 7, dx = Math.cos(a), dz = Math.sin(a), rows = [], col = new THREE.Color(), shaft = new THREE.Color();
    for (let k = 0; k <= S; k++) {
      const t = k / S, w = wid * lerp(0.75, 1, Math.min(1, t * 2)) * (1 - narrow * ss(t, 0.35, 0.8)) * (t > 0.7 ? Math.pow(Math.max(0, 1 - ((t - 0.7) / 0.3) ** 2), sharp) : 1);
      col.copy(base).lerp(tip, ss(t, tipAt - 0.12, tipAt + 0.12)); shaft.copy(col).multiplyScalar(0.72);
      const cx = x + dx * len * t, cz = z + dz * len * t, cy = y - droop * t * t;
      rows.push([this.v(cx - dz * w, cy - w * 0.14, cz + dx * w, col), this.v(cx, cy + 0.003, cz, shaft), this.v(cx + dz * w, cy - w * 0.14, cz - dx * w, col)]);
    }
    for (let k = 0; k < S; k++) for (let q = 0; q < 2; q++) this.quad(rows[k][q], rows[k][q + 1], rows[k + 1][q + 1], rows[k + 1][q]);
  }
  /** Tube along rings of [x,y,z,rx,ry]; paint(ring, angle, nx, ny) returns a colour. */
  tube(rings, seg, paint) {
    const rows = rings.map((r, ri) => Array.from({ length: seg + 1 }, (_, s) => {
      const a = s / seg * Math.PI * 2, sx = Math.sin(a), cy = Math.cos(a);
      return this.v(r[0] + sx * r[3], r[1] + cy * r[4], r[2], paint(ri, sx, cy));
    }));
    for (let r = 0; r < rows.length - 1; r++) for (let s = 0; s < seg; s++) this.quad(rows[r][s], rows[r][s + 1], rows[r + 1][s + 1], rows[r + 1][s]);
  }
}
const weld = g => { // smooth the seam where a tube closes on itself
  const p = g.attributes.position, n = g.attributes.normal, map = new Map();
  for (let i = 0; i < p.count; i++) { const k = `${p.getX(i).toFixed(4)},${p.getY(i).toFixed(4)},${p.getZ(i).toFixed(4)}`; (map.get(k) || map.set(k, []).get(k)).push(i); }
  const v = new THREE.Vector3();
  for (const l of map.values()) if (l.length > 1) { v.set(0, 0, 0); for (const i of l) v.x += n.getX(i), v.y += n.getY(i), v.z += n.getZ(i); v.normalize(); for (const i of l) n.setXYZ(i, v.x, v.y, v.z); }
  return g;
};

function palette(sp, plumageId) {
  const ramp = PLUMAGES.find(p => p.id === plumageId)?.ramp?.map(C);
  const cache = new Map();
  return hex => {
    if (cache.has(hex)) return cache.get(hex);
    let c = C(hex);
    if (ramp) { const l = Math.pow(c.r * 0.3 + c.g * 0.55 + c.b * 0.15, 0.45); c = l < 0.55 ? ramp[0].clone().lerp(ramp[1], l / 0.55) : ramp[1].clone().lerp(ramp[2], (l - 0.55) / 0.45); }
    c.multiplyScalar(0.86); cache.set(hex, c); return c; // leave headroom so white birds keep their shading
  };
}

function bodyGeometry(sp, dye) {
  const [L, R] = sp.body, [nl, nr, rise] = sp.neck, H = sp.head, z0 = -0.40 * L, hz = z0 - nl - H * 0.75, hy = rise + 0.035;
  // Control rings: x is implied; [z, y, radius, zone]
  const K = [[0.56 * L, 0.03, 0.02], [0.48 * L, 0.03, R * 0.34], [0.32 * L, 0.015, R * 0.66], [0.1 * L, -0.01, R * 0.95], [-0.1 * L, -0.02, R], [-0.27 * L, -0.012, R * 0.88], [z0, 0.005, lerp(R * 0.6, nr, 0.35)]];
  if (nl > 0.2) K.push([z0 - nl * 0.3, rise * 0.3, nr * 1.12], [z0 - nl * 0.65, rise * 0.75, nr]);
  const ff = sp.flatFace ? 0.72 : 1;
  for (const [o, r] of [[-0.86, 0.62], [-0.5, 0.88], [0, 1], [0.4, 0.93], [0.72, 0.72], [0.93, 0.4], [1.0, 0.02]]) K.push([hz - o * H * (o > 0 ? ff : 1), hy, Math.max(H * r, o < -0.4 ? nr * 0.95 : 0)]);
  const N = 84, rings = [], at = (k, i) => K[clamp(i, 0, K.length - 1)][k];
  for (let r = 0; r <= N; r++) {
    const f = r / N * (K.length - 1), i = Math.min(K.length - 2, Math.floor(f)), t = f - i;
    const cr = k => { const a = at(k, i - 1), b = at(k, i), c = at(k, i + 1), d = at(k, i + 2); return b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a))); };
    const rad = Math.max(cr(2), 0.004); rings.push([0, cr(1), cr(0), rad, rad * (cr(0) > z0 ? 0.94 : 1)]);
  }
  const m = new Mesher(), out = new THREE.Color();
  m.tube(rings, 30, (ri, sx, cy) => {
    const [, y, z, rad] = rings[ri]; let zone, base; const p = { up: cy, b: clamp((0.56 * L - z) / (0.96 * L), 0, 1), n: clamp((z0 - z) / Math.max(nl, 0.01), 0, 1) };
    p.hx = sx * rad / H; p.hy = (cy * rad + y - hy) / H; p.hz = -(z - hz) / H;
    if (z > z0) { zone = 'body'; base = out.copy(dye(sp.c.belly)).lerp(dye(sp.c.back), ss(cy, -0.25, 0.3)); base.lerp(dye(sp.c.neck), ss(p.b, 0.9, 1)); }
    else if (p.hz < -0.8) { zone = 'neck'; base = out.copy(dye(sp.c.neck)); } else { zone = 'head'; base = out.copy(dye(sp.c.head)); }
    const over = sp.paint?.(zone, p); if (over) base.copy(dye(over));
    // soft scalloping so the body reads as feathers, not plastic
    const sc = zone === 'body' ? 0.07 : 0.035; base.multiplyScalar(1 - sc + sc * Math.sin(z * 62 + Math.cos(sx * 13) * 1.4) * Math.cos(sx * 11));
    return base;
  });
  return { geo: weld(m.build()), head: new THREE.Vector3(0, hy, hz), faceZ: ff };
}

function wingGeometry(sp, dye) {
  const { span, chord, point, slot } = sp.wing, m = new Mesher(), jit = new THREE.Color();
  const lead = s => -0.24 * chord * Math.sin(Math.min(1, s / 0.42) * Math.PI * 0.5) + 0.75 * chord * Math.max(0, s - 0.42) ** 1.3; // leading edge
  const shade = (c, k) => jit.copy(c).multiplyScalar(0.92 + 0.13 * ((k * 0.618) % 1)).clone();
  const wing = dye(sp.c.wing), tip = dye(sp.c.tip), cov = dye(sp.c.covert), arm = dye(sp.c.arm || sp.c.covert), bar = sp.c.bar && dye(sp.c.bar);
  const nS = 10, nP = 10;
  for (let k = 0; k < nS; k++) { // secondaries
    const s = 0.03 + 0.46 * k / nS, a = Math.PI / 2 - 0.06 - 0.10 * k / nS;
    m.feather(s * span, -0.012 + k * 0.0012, lead(s) + 0.1 * chord, a, chord * (0.98 - 0.08 * Math.sin(k)), chord * 0.115, shade(bar || wing, k), bar ? C('#fbfaf5') : tip, { tipAt: 0.88, sharp: 0.45 });
  }
  for (let k = 0; k < nP; k++) { // primaries, fanning out to the wingtip
    const t = k / (nP - 1), s = 0.49 + 0.17 * t, a = lerp(Math.PI / 2 - 0.2, 0.2, Math.pow(t, 0.92));
    const full = span * (1 - s) / Math.max(0.55, Math.cos(a * 0.72)), len = lerp(chord * 0.98, lerp(span * 0.42, full * 1.02, 0.5 + point * 0.5), Math.pow(t, lerp(0.75, 1.35, point))) * (k === nP - 1 && point < 0.7 ? 0.9 : 1);
    m.feather(s * span, 0.0 + k * 0.0016, lead(s) + 0.06 * chord, a, len, chord * lerp(0.125, 0.105, t), shade(wing, k + 4), tip, { tipAt: 0.62, sharp: lerp(0.5, 0.9, point), narrow: slot * t * 0.62, droop: -0.02 });
  }
  for (const [row, ln, y, n] of [[0, 0.62, 0.014, 13], [1, 0.4, 0.026, 13]]) for (let k = 0; k < n; k++) { // coverts, above and below
    const t = k / (n - 1), s = 0.02 + 0.62 * t, a = lerp(Math.PI / 2, 0.75, ss(t, 0.6, 1)), c = shade(row ? arm : cov, k + row * 5), L = chord * ln * lerp(1, 0.85, t);
    m.feather(s * span, y + k * 0.0006, lead(s) + 0.05 * chord, a, L, chord * 0.095, c, jit.copy(c).multiplyScalar(0.86).clone(), { tipAt: 0.9 });
    m.feather(s * span, -y - 0.016, lead(s) + 0.05 * chord, a, L * 0.9, chord * 0.095, shade(cov, k + 3), cov, { tipAt: 0.9 });
  }
  const rings = []; // the fleshy arm along the leading edge
  for (let k = 0; k <= 16; k++) { const s = k / 16 * 0.74, th = 0.05 * (1 - (k / 16) ** 2 * 0.86) * (0.6 + chord); rings.push([s * span - 0.05, 0.002, lead(s) + chord * 0.07, chord * 0.12 * (1 - k / 16 * 0.6), th]); }
  const rows = rings.map(([x, y, z, rz, ry]) => Array.from({ length: 11 }, (_, q) => { const a = q / 10 * Math.PI * 2; return m.v(x, y + Math.cos(a) * ry, z + Math.sin(a) * rz, arm); }));
  for (let r = 0; r < rows.length - 1; r++) for (let q = 0; q < 10; q++) m.quad(rows[r][q], rows[r][q + 1], rows[r + 1][q + 1], rows[r + 1][q]);
  return m.build();
}

function tailGeometry(sp, dye) {
  const { n, len, spread, taper = 0, eye, lift = 0 } = sp.tail, m = new Mesher(), base = dye(sp.c.tail), tip = dye(sp.id === 'macaw' ? '#2f6cc4' : sp.tail.tip || sp.c.tail), far = sp.tail.tip ? 0.86 : 0.6;
  for (let k = 0; k < n; k++) {
    const u = n > 1 ? k / (n - 1) * 2 - 1 : 0, l = len * (1 - taper * Math.abs(u)) * (1 + 0.06 * Math.abs(u) * (taper ? 0 : 1));
    m.feather(0, 0.02 - Math.abs(u) * 0.012 + k * 0.0004, 0, Math.PI / 2 + u * spread * 0.5, l + 0.16, 0.042 + 0.05 * Math.min(len, 0.5), base.clone().multiplyScalar(0.92 + 0.08 * (k % 2)), tip, { tipAt: eye ? 0.5 : far, sharp: 0.55, droop: -lift * len });
    if (eye) for (const [at, L, w, c] of [[0.84, 0.17, 0.066, '#d9a83a'], [0.865, 0.12, 0.048, '#22b6c4'], [0.885, 0.075, 0.03, '#1b2f9a']]) for (const s of [1, -1]) { const a = Math.PI / 2 + u * spread * 0.5, r = (l + 0.16) * at - 0.02, q = dye(c); m.feather(Math.cos(a) * r, 0.02 - Math.abs(u) * 0.012 + k * 0.0004 + s * (0.004 + at * 0.02 - 0.012), Math.sin(a) * r, a, L, w, q, q, { sharp: 0.5 }); }
  }
  return m.build();
}

function beakGeometry(sp, lower) {
  const { type, len, w, h, c } = sp.beak, cols = c.map(C), m = new Mesher(), N = 22, rings = [];
  const O = { hook: [0.55, 0.55, 1.5], bill: [0.12, -0.05, 0.3], cone: [0.12, 0.05, 1.1], needle: [0.02, 0, 1], toucan: [0.42, 0.24, 0.55], puffin: [0.3, 0.2, 0.75], pouch: [0.05, 0.0, 0.7], bent: [0.75, 0.35, 0.7] }[type];
  const L = lower ? len * (type === 'hook' ? 0.6 : 0.96) : len;
  for (let k = 0; k <= N; k++) {
    const t = k / N, tp = Math.pow(1 - t, O[2] > 1 ? 1 : O[2]) * (1 - (O[2] > 1 ? 0.25 * t : 0)), q = Math.max(tp, 0.02);
    let y = -O[0] * h * Math.pow(t, 2.4) * (lower ? 0.75 : 1), rh = h * 0.5 * q, rw = w * q;
    if (type === 'bent') y = -h * 1.5 * ss(t, 0.35, 1);
    if (type === 'bill') { rw = w * (0.8 + 0.35 * Math.sin(t * 2.6)) * (t > 0.86 ? Math.sqrt(Math.max(0.01, 1 - ((t - 0.86) / 0.14) ** 2)) : 1); rh = h * 0.5 * lerp(1, 0.28, ss(t, 0, 0.6)) * (t > 0.95 ? 0.6 : 1); }
    if (type === 'hook' && !lower) y += h * 0.12 * Math.sin(t * Math.PI);
    if (type === 'pouch' && lower) rh *= 1 + 3.2 * Math.sin(Math.min(1, t * 1.15) * Math.PI) ** 0.8 * (1 - t * 0.4);
    if (type === 'pouch') rw = w * lerp(0.95, 0.5, t) * (t > 0.95 ? 0.5 : 1);
    rings.push([0, y - (lower ? rh * 0.55 : -rh * 0.35), -L * t, rw * (lower ? 0.9 : 1), rh * (lower ? 0.62 : 0.85), t]);
  }
  m.tube(rings, 14, ri => { const f = rings[ri][5] * (cols.length - 0.001), i = Math.floor(f); return cols[i].clone().lerp(cols[Math.min(i + 1, cols.length - 1)], ss(f - i, 0.8, 1)); });
  return weld(m.build());
}

const geoCache = new Map();
function parts(sp, plumage) {
  const key = sp.id + plumage; if (geoCache.has(key)) return geoCache.get(key);
  const dye = palette(sp, plumage), body = bodyGeometry(sp, dye);
  const crest = sp.crest && (() => { const m = new Mesher(); const cs = sp.crest.map(dye); for (let k = 0; k < 7; k++) { m.feather(0, 0, 0, 0.25 + k * 0.24, 0.34 - k * 0.018, 0.034, cs[1], cs[k % 2 ? 2 : 3], { tipAt: 0.6 }); } return m.build(); })();
  const out = { ...body, wing: wingGeometry(sp, dye), tail: tailGeometry(sp, dye), beakU: beakGeometry(sp, false), beakL: beakGeometry(sp, true), crest };
  geoCache.set(key, out); return out;
}

const eyeGeo = new THREE.SphereGeometry(1, 16, 12);
const flat = {}; const flatMat = (hex, rough = 0.5) => flat[hex + rough] ||= featherMaterial({ color: hex, roughness: rough });

/* ----------------------------------------------------------------- bird */

const LEAN = 0.42; // how upright a bird sits
const REST = [1, -1].map(s => { const m = new THREE.Matrix4().makeBasis(new THREE.Vector3(-0.1, -0.06, 1).normalize(), new THREE.Vector3(1, 0.25, 0.1).normalize(), new THREE.Vector3(-0.25, 1, 0.04).normalize()), q = new THREE.Quaternion().setFromRotationMatrix(m); return s > 0 ? q : new THREE.Quaternion(q.x, -q.y, -q.z, q.w); }); // each wing folded back
export class Bird {
  constructor(look) {
    this.root = new THREE.Group(); this.root.rotation.order = 'YXZ'; // world position and heading
    this.body = new THREE.Group(); this.root.add(this.body);
    this.trick = new Trickster(); this.phase = Math.random() * 6; this.flapAmt = 1; this.tuck = 0; this.mouth = 0; this.roll = 0; this.spin = 0;
    this.setLook(look);
  }
  setLook(look) {
    this.look = { ...look }; const sp = this.sp = speciesById(look.species), g = parts(sp, look.plumage);
    this.body.clear(); this.hips = []; this.hat = null; this.wings = [];
    this.body.scale.setScalar(sp.size);
    const mat = featherMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: sp.shine ? 0.38 : 0.8, metalness: sp.shine ? 0.35 : 0 });
    this.body.add(new THREE.Mesh(g.geo, mat));
    this.w = { uA: { value: 0 }, uB: { value: 0 }, uFold: { value: 0 }, uTwist: { value: 0 }, uSpanL: { value: sp.wing.span } };
    const wm = featherMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: sp.shine ? 0.45 : 0.82, metalness: sp.shine ? 0.25 : 0 }, this.w);
    for (const s of [1, -1]) {
      const w = new THREE.Mesh(g.wing, wm); w.scale.x = s; w.position.set(s * sp.body[1] * 0.62, sp.body[1] * 0.42, -0.17 * sp.body[0]); w.frustumCulled = false; this.body.add(w); this.wings.push(w);
    }
    this.tail = new THREE.Mesh(g.tail, mat); this.tail.position.set(0, 0.035, 0.40 * sp.body[0]); this.body.add(this.tail);

    const H = sp.head, head = this.head = new THREE.Group(); head.position.copy(g.head); this.body.add(head);
    const bz = -H * 0.84 * g.faceZ, drop = sp.flatFace ? -0.16 * H : -0.10 * H;
    const beakM = featherMaterial({ vertexColors: true, roughness: 0.42, side: THREE.DoubleSide });
    const up = new THREE.Mesh(g.beakU, beakM); up.position.set(0, drop, bz); this.jaw = new THREE.Mesh(g.beakL, beakM); this.jaw.position.set(0, drop - 0.004, bz); head.add(up, this.jaw);
    const er = H * 0.19 * (sp.bigEye || 1.12);
    for (const s of [1, -1]) {
      const dir = sp.flatFace ? new THREE.Vector3(s * 0.42, 0.14, -0.70) : new THREE.Vector3(s * 0.80, 0.24, -0.46), at = dir.clone().multiplyScalar(H * (sp.flatFace ? 0.92 : 0.95));
      if (sp.eye) { const i = new THREE.Mesh(eyeGeo, flatMat(sp.eye)); i.scale.setScalar(er * 1.32); i.position.copy(at).multiplyScalar(0.86); head.add(i); }
      const e = new THREE.Mesh(eyeGeo, flatMat('#0b0a0c', 0.12)); e.scale.setScalar(er); e.position.copy(at); head.add(e);
      const glint = new THREE.Mesh(eyeGeo, Bird.glint ||= new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, 1.6, 1.6) })); glint.scale.setScalar(er * 0.28);
      glint.position.copy(at).addScaledVector(dir.clone().normalize(), er * 0.72).add(new THREE.Vector3(0, er * 0.42, -er * 0.25)); head.add(glint);
    }
    const bare = ['none', 'halo', 'aviator', 'bowtie', 'headset', 'potter'].includes(look.hat), blob = (x, y, z, rx, ry, rz, hex) => { const o = new THREE.Mesh(eyeGeo, flatMat(hex, 0.55)); o.position.set(x * H, y * H, z * H); o.scale.set(rx * H, ry * H, rz * H); head.add(o); };
    if (sp.comb && bare) for (const [z, y, r] of [[-0.62, 0.86, 0.26], [-0.28, 1.1, 0.33], [0.1, 1.14, 0.34], [0.48, 1.0, 0.3], [0.78, 0.72, 0.26]]) blob(0, y, z, 0.1, r * 1.25, r * 0.78, sp.comb);
    if (sp.wattle) for (const s of [1, -1]) blob(s * 0.2, -1.02, -0.62, 0.15, 0.42, 0.24, sp.wattle);
    if (sp.snood) blob(0.2, -0.32, -1.18, 0.09, 0.4, 0.1, sp.snood);
    if (sp.plume) { const o = new THREE.Mesh(Bird.plumeGeo ||= new THREE.ConeGeometry(0.16, 2.6, 8).rotateX(Math.PI / 2).scale(1, 0.4, 1).translate(0, 0, 1.3), flatMat(sp.plume)); o.scale.setScalar(H); o.position.set(0, H * 0.72, H * 0.2); o.rotation.x = -0.2; head.add(o); }
    if (g.crest && bare) {
      // Lay the fan in the vertical plane, sweeping up and back from the forehead.
      const c = new THREE.Mesh(g.crest, mat); c.position.set(0, H * 0.72, -H * 0.3); c.scale.setScalar(sp.crestSize || 1);
      c.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 0.72, -0.69), new THREE.Vector3(-1, 0, 0), new THREE.Vector3(0, 0.69, 0.72))); if (sp.crestBack) c.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), sp.crestBack)); head.add(c); }

    const legM = flatMat(sp.legs, 0.6), ll = sp.longLegs || 0.17, y0 = -sp.body[1] * 0.5;
    for (const s of [1, -1]) {
      const hip = new THREE.Group(), leg = new THREE.Mesh(Bird.legGeo ||= new THREE.CylinderGeometry(0.014, 0.012, 1, 6).rotateX(Math.PI / 2).translate(0, 0, 0.5), legM); leg.scale.z = ll; hip.position.set(s * 0.075, y0 * (sp.longLegs ? 0.55 : 1), 0.26 * sp.body[0]); leg.rotation.x = sp.longLegs ? 0.02 : -0.12;
      const foot = new THREE.Mesh(Bird.footGeo ||= new THREE.ConeGeometry(0.055, 0.15, 5).rotateX(-Math.PI / 2).scale(1, 0.28, 1), legM); foot.position.set(0, sp.longLegs ? -0.02 : 0.02, ll + 0.05); hip.add(leg, foot); hip.userData.foot = foot; this.body.add(hip); this.hips.push(hip);
    }
    if (look.hat && look.hat !== 'none') { this.hat = buildHat(look.hat, look.hatColor, sp.flatFace ? { x: 0.42, y: 0.14, z: -0.70 } : { x: 0.80, y: 0.24, z: -0.46 }); this.hat.scale.setScalar(H); if (look.hat !== 'potter') { this.hat.position.set(0, H * 0.62, H * 0.12); this.hat.rotation.x = 0.12; } head.add(this.hat); }
    const on = this.crowned; this.crowned = false; this.crown = null; this.wearCrown(on);
  }
  /** The bird in the lead wears a crown, over any hat. */
  wearCrown(on) {
    if (!!on === !!this.crowned) return; this.crowned = !!on; if (!on) { this.crown.removeFromParent(); this.crown.traverse(o => o.geometry?.dispose()); this.crown = null; return; }
    const H = this.sp.head, g = this.crown = new THREE.Group(); g.add(crownOn(this.hat, this.look.hat)); g.scale.setScalar(H); g.position.set(0, H * 0.62, H * 0.12); g.rotation.x = 0.12; this.head.add(g);
  }
  /** How high the middle of the bird is above its feet when standing. */
  get stance() { const sp = this.sp, y = sp.body[1] * 0.5 * (sp.longLegs ? 0.55 : 1), z = 0.26 * sp.body[0], l = sp.longLegs || 0.17; return (y * Math.cos(LEAN) + z * Math.sin(LEAN) + l * (sp.longLegs ? 1 : 1.5) + 0.02) * sp.size; }
  /** flap 0..1 effort, tuck 0..1, mouth 0..1, bank for tail steering. */
  /** Knocked about by a hit; `out` sends it tumbling. */
  hit(out = false) { this.reel = { t: 0, out, side: Math.random() < 0.5 ? -1 : 1 }; }
  animate(dt, { flap = 0.5, tuck = 0, mouth = 0, bank = 0, pitch = 0, stand = 0 } = {}) {
    const mv = this.trick.move; if (mv) { const p = Math.min(1, this.trick.power * 1.8); tuck = lerp(tuck, mv.tuck, p); flap = lerp(flap, 0.12, p); }
    this.pose = { flap, tuck, mouth, bank, pitch, stand };
    const k = 1 - Math.exp(-dt * 7), sp = this.sp, w = this.w;
    this.flapAmt += (flap - this.flapAmt) * k; this.tuck += (tuck - this.tuck) * (1 - Math.exp(-dt * 9)); this.mouth += (mouth - this.mouth) * (1 - Math.exp(-dt * 22));
    const f = this.flapAmt, prev = this.phase; this.phase += dt * (5.2 + 4.6 * f) * sp.flap;
    this.beat = Math.floor(this.phase / 6.2832) !== Math.floor(prev / 6.2832); // true on the frame a new wingbeat starts
    const p = this.phase, amp = lerp(0.035, 0.78, f) * (1 - this.tuck * 0.9), s = Math.sin(p);
    const wob = Math.sin(p * 0.31) * 0.03, dih = lerp(0.16, 0.10, f) * (1 - this.tuck);
    w.uA.value = dih + s * amp + wob - this.tuck * 0.12;
    w.uB.value = dih * 0.6 + Math.sin(p - 0.95) * amp * 1.25 + wob * 1.6 - this.tuck * 0.2;
    w.uFold.value = this.tuck * 0.92 + 0.34 * f * Math.max(0, Math.cos(p - 0.1)) ** 1.5 * (1 - this.tuck) + 0.02;
    w.uTwist.value = Math.cos(p) * -0.35 * f * (1 - this.tuck);
    this.body.position.y = -s * 0.085 * f * sp.size; this.up = (this.up || 0) + (stand - (this.up || 0)) * (1 - Math.exp(-dt * 10)); const u = this.up > 0.002 ? this.up : 0; this.body.rotation.x = Math.cos(p) * 0.03 * f + LEAN * u; this.head.rotation.x = -LEAN * 0.9 * u; if (u || this.stood) for (const h of this.hips) { h.rotation.x = (Math.PI / 2 - LEAN + (this.sp.longLegs ? 0 : 0.12)) * u; h.scale.z = 1 + (this.sp.longLegs ? 0 : 0.5) * u; const o = h.userData.foot; o.rotation.x = -(Math.PI / 2 + (this.sp.longLegs ? 0 : 0.12)) * u; o.position.z = (this.sp.longLegs || 0.17) + 0.05 * (1 - u); o.position.y = lerp(this.sp.longLegs ? -0.02 : 0.02, 0.03, u); } if (u || this.stood) { // wings laid along its sides, longest feathers over the tail
      w.uA.value *= 1 - u; w.uB.value *= 1 - u; w.uFold.value *= 1 - u; w.uTwist.value *= 1 - u; const b = sp.body, len = Math.min(1, b[0] * 1.35 / sp.wing.span);
      this.wings.forEach((m, i) => { const s = i ? -1 : 1; m.quaternion.identity().slerp(s > 0 ? REST[0] : REST[1], u); m.scale.set(s * lerp(1, len, u), 1, lerp(1, 0.62, u)); m.position.set(s * b[1] * lerp(0.62, 0.84, u), b[1] * lerp(0.42, 0.02, u), b[0] * lerp(-0.17, -0.3, u)); });
    } this.stood = !!u; // on its feet, or legs tucked behind
    if (this.reel) { const r = this.reel, L = r.out ? 1.15 : 0.7; r.t += dt; const u = Math.min(1, r.t / L), e = 1 - (1 - u) ** 3; this.body.rotation.z = r.side * (r.out ? Math.PI * 4 * e : Math.sin(u * 15) * 0.85 * (1 - u) ** 1.6); this.body.rotation.y = r.side * Math.sin(u * 11) * 0.4 * (1 - u); this.body.position.y -= Math.sin(u * Math.PI) * (r.out ? 0.9 : 0.35) * sp.size; if (u === 1) { this.body.rotation.z = this.body.rotation.y = 0; this.reel = null; } } // just been hit
    this.tail.rotation.z = clamp(-bank * 0.45, -0.5, 0.5); this.tail.rotation.x = clamp(-pitch * 0.35, -0.3, 0.3); this.tail.scale.x = lerp(1, 0.55, this.tuck) * (1 + Math.abs(bank) * 0.25);
    this.head.rotation.z = clamp(-bank * 0.55, -0.6, 0.6); this.head.rotation.y = clamp(-bank * 0.18, -0.3, 0.3);
    this.jaw.rotation.x = -this.mouth * 0.62; this.spin += dt * (6 + 30 * f);
    if (this.hat?.userData.spin) this.hat.userData.spin.rotation.y = this.spin;
  }
}
