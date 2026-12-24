// Shared light and air: time of day, sky colour, haze, sun, moon, stars, aurora and clouds.
import * as THREE from 'three';

export const DAY_SECONDS = 15 * 60;
const c = h => new THREE.Color(h);
// Keyed by sun elevation in radians.
const KEYS = [
  { e: -0.40, zen: c('#0a1836'), hor: c('#24406b'), glow: c('#1c3358'), sun: c('#000000'), amb: c('#4a6796'), k: 0, a: 0.62 },
  { e: -0.13, zen: c('#1a2f63'), hor: c('#8a6f9c'), glow: c('#d9708a'), sun: c('#000000'), amb: c('#7a7fb5'), k: 0, a: 0.6 },
  { e: -0.01, zen: c('#33599c'), hor: c('#f0a08c'), glow: c('#ff8a4c'), sun: c('#ff7a3d'), amb: c('#a99bc9'), k: 0.9, a: 0.75 },
  { e: 0.12, zen: c('#2f6dbd'), hor: c('#f3bd92'), glow: c('#ffb765'), sun: c('#ffb06a'), amb: c('#a9b8dd'), k: 2.7, a: 0.85 },
  { e: 0.34, zen: c('#1f6bc4'), hor: c('#b4d3e8'), glow: c('#ffe3b0'), sun: c('#ffe0b5'), amb: c('#a6c6ec'), k: 3.2, a: 0.95 },
  { e: 0.90, zen: c('#165fbe'), hor: c('#a4cfec'), glow: c('#fff2d6'), sun: c('#fff3dc'), amb: c('#a6cbf2'), k: 3.4, a: 1.0 },
];

function noiseTexture() { // tileable multi-octave value noise in four channels
  const n = 256, out = new Uint8Array(n * n * 4);
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let ch = 0; ch < 4; ch++) {
    const acc = new Float32Array(n * n); let amp = 1, sum = 0;
    for (let f = [4, 8, 16, 32][ch]; f <= 128; f *= 2, amp *= 0.55) {
      const g = Float32Array.from({ length: f * f }, rnd); sum += amp;
      for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
        const u = x / n * f, v = y / n * f, i = u | 0, j = v | 0; let a = u - i, b = v - j;
        a = a * a * (3 - 2 * a); b = b * b * (3 - 2 * b); const i1 = (i + 1) % f, j1 = (j + 1) % f;
        acc[y * n + x] += amp * ((g[j * f + i] * (1 - a) + g[j * f + i1] * a) * (1 - b) + (g[j1 * f + i] * (1 - a) + g[j1 * f + i1] * a) * b);
      }
    }
    for (let i = 0; i < acc.length; i++) out[i * 4 + ch] = 255 * Math.min(1, Math.max(0, (acc[i] / sum - 0.5) * 1.7 + 0.5));
  }
  const t = new THREE.DataTexture(out, n, n); t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true;
  return t;
}

export const AIR = {
  uSun: { value: new THREE.Vector3(0.6, 0.3, 0.5).normalize() },   // true sun position
  uLight: { value: new THREE.Vector3(0, 1, 0) },                   // sun or moon, whichever lights the scene
  uSunCol: { value: new THREE.Color() }, uAmb: { value: new THREE.Color() },
  uZen: { value: new THREE.Color() }, uHor: { value: new THREE.Color() }, uGlow: { value: new THREE.Color() },
  uNight: { value: 0 }, uFog: { value: 1.3e-4 }, uTime: { value: 0 }, uAurora: { value: 0 }, uSpace: { value: 0 },
  uNoise: { value: noiseTexture() },
};

export const AIR_GLSL = /* glsl */`
  uniform vec3 uSun, uLight, uSunCol, uAmb, uZen, uHor, uGlow;
  uniform float uNight, uFog, uTime, uAurora, uSpace; uniform sampler2D uNoise;
  vec3 skyCol(vec3 d) {
    float h = max(d.y, 0.0), mu = max(dot(d, uSun), 0.0);
    vec2 sh = normalize(uSun.xz + 1e-5), dh = d.xz / max(length(d.xz), 1e-4);
    float side = 0.5 + 0.5 * dot(sh, dh), low = 1.0 - smoothstep(0.0, 0.6, uSun.y);
    vec3 hor = mix(uHor, mix(uHor * vec3(.62, .68, .9), uHor * 1.08, side), low);
    vec3 col = mix(hor, uZen, 1.0 - exp(-h * 3.6));
    float band = exp(-h * 5.0);
    col += uGlow * (pow(mu, 5.0) * 0.32 * mix(0.35, 1.0, band) + pow(mu, 48.0) * 0.55) * (1.0 - uNight * 0.85);
    return mix(col, vec3(.0012, .0016, .004), uSpace);
  }
  vec3 haze(vec3 col, vec3 rel) {
    float d = length(rel); vec3 v = rel / max(d, 1e-4);
    float f = 1.0 - exp(-pow(d * uFog, 1.3));
    return mix(col, skyCol(normalize(vec3(v.x, max(v.y, 0.015), v.z))), f);
  }
`;

const tmp = new THREE.Color();
/** Set the air for a moment in the day. phase 0 = sunrise, .25 = noon, .5 = sunset. */
export function setTime(phase, lat = 40) {
  const th = phase * Math.PI * 2, e = Math.sin(th) * 0.58 + 0.27, hemi = lat < 0 ? -1 : 1;
  const x = Math.cos(th), z = 0.55 * hemi, l = Math.hypot(x, z), ce = Math.cos(e);
  AIR.uSun.value.set(x / l * ce, Math.sin(e), z / l * ce);
  let i = 0; while (i < KEYS.length - 2 && e > KEYS[i + 1].e) i++;
  const A = KEYS[i], B = KEYS[i + 1], t = THREE.MathUtils.clamp((e - A.e) / (B.e - A.e), 0, 1);
  const mix = (k, out) => out.copy(A[k]).lerp(B[k], t);
  mix('zen', AIR.uZen.value); mix('hor', AIR.uHor.value); mix('glow', AIR.uGlow.value);
  mix('amb', AIR.uAmb.value).multiplyScalar(A.a + (B.a - A.a) * t);
  const night = THREE.MathUtils.smoothstep(-e, 0.04, 0.26);
  AIR.uNight.value = night;
  AIR.uAurora.value = Math.abs(lat) > 52 ? night : 0;
  const sunK = (A.k + (B.k - A.k) * t) * THREE.MathUtils.smoothstep(e, -0.06, 0.03);
  if (sunK > 0.001) {
    AIR.uLight.value.copy(AIR.uSun.value); AIR.uLight.value.y = Math.max(AIR.uLight.value.y, 0.03); AIR.uLight.value.normalize();
    mix('sun', AIR.uSunCol.value).multiplyScalar(sunK);
  } else {
    AIR.uLight.value.set(-AIR.uSun.value.x, 0.62, -AIR.uSun.value.z).normalize();
    AIR.uSunCol.value.copy(tmp.set('#9db9ea')).multiplyScalar(0.95 * THREE.MathUtils.smoothstep(-e, 0.06, 0.24));
  }
  return e;
}

export function makeSky() {
  const m = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), new THREE.ShaderMaterial({
    uniforms: AIR, side: THREE.BackSide, depthWrite: false, depthTest: false,
    vertexShader: `varying vec3 vD; void main(){ vD = position; vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position * 100.0, 1.0); gl_Position = p; }`,
    fragmentShader: /* glsl */`
      varying vec3 vD; ${AIR_GLSL}
      float h31(vec3 p){ p = fract(p * vec3(.1031,.1030,.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
      void main() {
        vec3 d = normalize(vD), col = skyCol(d); float up = max(smoothstep(-0.01, 0.12, d.y), uSpace), dark = max(uNight, uSpace), air = 1.0 - uSpace;
        if (dark > 0.01) {
          vec3 q = d * 190.0, id = floor(q), f = fract(q) - 0.5; float r = h31(id);
          float tw = 0.7 + 0.3 * sin(uTime * (1.0 + r * 3.0) + r * 90.0);
          float s = smoothstep(0.24, 0.0, length(f)) * smoothstep(0.984 - 0.008 * uSpace, 1.0, r) * mix(tw, 1.0, uSpace);
          float band = pow(max(1.0 - abs(dot(d, normalize(vec3(.5, .35, -.7)))) * 2.4, 0.0), 2.0);
          float dust = texture2D(uNoise, d.xz * 1.6 + d.y).r;
          if (uSpace > 0.0) { vec3 ax = normalize(vec3(.5, .35, -.7)), ay = normalize(cross(ax, vec3(0., 1., 0.))), az = cross(ax, ay); vec2 g = vec2(atan(dot(d, ay), dot(d, az)) / 6.2831853 * 3., dot(d, ax) * .9); // wrapped round the band, so it never smears
            dust = mix(dust, texture2D(uNoise, g).r * .45 + texture2D(uNoise, g * 3. + .4).g * .4 + texture2D(uNoise, g * 7.).b * .15, uSpace); }
          col += dark * up * (s * 2.4 * mix(vec3(.9, .95, 1.1), vec3(1.2, 1., .85), step(.6, fract(r * 977.)) * uSpace) + band * dust * dust * vec3(.10, .12, .2) * (1.0 + 1.2 * uSpace));
          if (uSpace > 0.0) { // the heart of the galaxy, and faint clouds of colour round it
            vec3 w = pow(abs(d), vec3(5.)); w /= w.x + w.y + w.z; vec4 n1 = texture2D(uNoise, d.yz * .42) * w.x + texture2D(uNoise, d.zx * .42 + .3) * w.y + texture2D(uNoise, d.xy * .42 + .6) * w.z, n2 = texture2D(uNoise, d.yz * 1.5 + .2) * w.x + texture2D(uNoise, d.zx * 1.5 + .5) * w.y + texture2D(uNoise, d.xy * 1.5 + .8) * w.z;
            float hub = max(dot(d, normalize(vec3(-.42, .86, .13))), 0.), g = smoothstep(.45, .85, n1.r * .65 + n2.g * .35), h = smoothstep(.5, .9, n1.b * .6 + n2.r * .4);
            col += uSpace * (vec3(.30, .19, .10) * pow(hub, 9.) * (.25 + 1.1 * dust) + vec3(.15, .04, .12) * g * n2.b * .4 + vec3(.02, .09, .16) * h * n2.g * .5); }
          vec3 md = normalize(vec3(-uSun.x, 0.62, -uSun.z)); float mm = dot(d, md);
          float disc = smoothstep(0.99955, 0.99968, mm);
          float mar = texture2D(uNoise, (d.xy - md.xy) * 9.0).r;
          col += uNight * air * (disc * (0.9 + mar * 0.8) * vec3(1.9, 1.95, 2.1) + pow(max(mm, 0.0), 350.0) * vec3(.22, .28, .42));
        }
        if (uAurora > 0.01 && d.y > 0.02) {
          vec3 a = vec3(0.0);
          float jit = h31(d * 791.0);
          for (int i = 0; i < 10; i++) {
            float hgt = 1.0 + (float(i) + jit) * 0.09; vec2 p = d.xz / (d.y + 0.12) * hgt * 0.11;
            float n = texture2D(uNoise, p * vec2(.7, .35) + uTime * vec2(.0016, .0007)).r;
            float ray = exp(-abs(n - 0.5) * 34.0) * (0.55 + 0.9 * texture2D(uNoise, p * 3.1 + uTime * .003).b);
            a += ray * mix(vec3(.12, 1.0, .5), vec3(.55, .2, .95), float(i) / 9.0) * (1.0 - float(i) * 0.075);
          }
          col += a * 0.2 * air * uAurora * smoothstep(0.02, 0.25, d.y);
        }
        // high thin cloud
        if (d.y > 0.0) {
          vec2 p = d.xz / (d.y + 0.14); float w = texture2D(uNoise, p * vec2(.05, .13) + uTime * 0.0006).r;
          float cir = texture2D(uNoise, p * vec2(.11, .34) + w * .35 + uTime * .0009).g;
          float m = smoothstep(0.5, 0.95, cir * 0.55 + w * 0.6) * smoothstep(0.02, 0.3, d.y);
          float mu = max(dot(d, uLight), 0.0);
          col = mix(col, uHor * 0.55 + uSunCol * (0.16 + 0.5 * pow(mu, 8.0)) + uGlow * .12, m * 0.34 * air * (1.0 - uNight * .7));
        }
        float mu = dot(d, uSun);
        col += uSunCol * smoothstep(0.99972, 0.99990, mu) * 14.0 * smoothstep(-0.02, 0.0, d.y) * (1.0 - uNight) * air;
        gl_FragColor = vec4(col, 1.0);
      }`,
  }));
  m.frustumCulled = false; m.renderOrder = -10; return m;
}

/** Cumulus built from lit puffs that wrap endlessly around the camera. */
export class Clouds {
  /** The map moved underneath: keep every cloud in the same place in the sky, then ease to a height that suits the new land. */
  shift(dx, dz, altitude) { for (const p of this.puffs) { p.x -= dx; p.cx -= dx; p.z -= dz; p.cz -= dz; } this.climb += altitude - this.altitude; this.altitude = altitude; this.tick = 0; }
  constructor(altitude, { count = 78, span = 9000, seed = 3, spread = 170, puffs } = {}) { // `puffs`: ones placed by hand, which stay put
    let s = seed * 7919; const R = () => (s = (s * 16807) % 2147483647) / 2147483647;
    this.span = span; this.puffs = puffs || []; this.still = !!puffs; if (puffs) count = 0; this.altitude = altitude; this.climb = 0;
    for (let i = 0; i < count; i++) {
      const big = R() ** 2, w = 90 + big * 330, hgt = w * (0.28 + R() * 0.3), cx = R() * span, cz = R() * span, ang = R() * 6.28;
      const cy = altitude + (R() - 0.36) * 2 * spread + big * 60, n = 12 + big * 22 | 0;
      for (let k = 0; k < n; k++) {
        const a = R() * 6.28, r = Math.sqrt(R()), px = Math.cos(a) * r * w, pz = Math.sin(a) * r * w * 0.6, up = (1 - r * r) * R();
        const size = w * (0.34 + 0.3 * R()) * (1.15 - r * 0.5);
        this.puffs.push({ x: cx + px * Math.cos(ang) - pz * Math.sin(ang), y: cy + up * hgt, z: cz + px * Math.sin(ang) + pz * Math.cos(ang),
          c: i / count, cx, cy: cy + hgt * 0.2, cz, w, size, seed: R(), d: 0 });
      }
    }
    const N = this.N = this.puffs.length, g = new THREE.InstancedBufferGeometry();
    const q = new THREE.PlaneGeometry(2, 2); g.index = q.index; g.setAttribute('position', q.attributes.position);
    this.aPos = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4).setUsage(THREE.DynamicDrawUsage);
    this.aRel = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('aPos', this.aPos); g.setAttribute('aRel', this.aRel);
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: { ...AIR, uSpan: { value: span } }, transparent: true, depthWrite: false, premultipliedAlpha: true,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: /* glsl */`
        attribute vec4 aPos, aRel; varying vec2 vUv; varying vec3 vRel, vN, vR, vU, vF; varying float vSeed, vFade;
        uniform float uSpan;
        void main() {
          vUv = position.xy; vSeed = aRel.w; vN = aRel.xyz;
          vec3 rel = aPos.xyz - cameraPosition; float d = length(rel);
          vF = rel / d; vR = normalize(cross(vF, vec3(0., 1., 0.))); vU = cross(vR, vF);
          float a = aRel.w * 6.28; mat2 rot = mat2(cos(a), -sin(a), sin(a), cos(a));
          vec2 o = position.xy * aPos.w;
          vFade = smoothstep(aPos.w * 0.7, aPos.w * 2.2, d) * (1.0 - smoothstep(uSpan * 0.40, uSpan * 0.49, length(rel.xz)));
          vec3 wp = aPos.xyz + vR * o.x + vU * o.y; vRel = wp - cameraPosition;
          gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
          if (vFade <= 0.0) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
        }`,
      fragmentShader: /* glsl */`
        varying vec2 vUv; varying vec3 vRel, vN, vR, vU, vF; varying float vSeed, vFade; ${AIR_GLSL}
        void main() {
          float r = length(vUv); if (r > 1.0) discard;
          vec2 nuv = vUv * 0.23 + vec2(vSeed * 7.3, vSeed * 3.1);
          float n = texture2D(uNoise, nuv + uTime * 0.0012).r, n2 = texture2D(uNoise, nuv * 2.6 - uTime * 0.002).g;
          float body = 1.0 - r + (n - 0.5) * 0.75 + (n2 - 0.5) * 0.34;
          float a = smoothstep(0.10, 0.62, body) * smoothstep(1.0, 0.72, r) * vFade; if (a < 0.004) discard;
          vec3 ln = normalize(vR * (vUv.x + (n - .5) * .7) + vU * (vUv.y + (n2 - .5) * .7) - vF * sqrt(max(1.0 - r * r, 0.0)));
          vec3 nn = normalize(ln * 0.6 + vN);
          float dif = smoothstep(-0.55, 0.95, dot(nn, uLight)), mu = max(dot(normalize(vRel), uLight), 0.0);
          vec3 shade = uAmb * 0.62 + uHor * 0.24 + uZen * .06;
          vec3 col = shade * (0.78 + 0.3 * nn.y) + uSunCol * (dif * 0.35 + 0.05);
          col += uSunCol * pow(mu, 10.0) * (1.0 - a * 0.72) * 0.65;
          col = haze(col, vRel * 0.85);
          gl_FragColor = vec4(col * a * 0.94, a * 0.94);
        }`,
    }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 5; this.tick = 0; this.share = 1;
  }
  update(cam) {
    if (Math.abs(this.climb) > 0.5) { const s = this.climb * 0.006; this.climb -= s; for (const p of this.puffs) { p.y += s; p.cy += s; } }
    const S = this.span, H = S / 2, drift = this.still ? 0 : AIR.uTime.value * 2.2;
    if (this.tick++ % 6 === 0) {
      for (const p of this.puffs) {
        // Wrap whole clouds, not single puffs, so none is ever cut in half.
        const ox = Math.round((cam.x - p.cx - drift) / S) * S + drift, oz = Math.round((cam.z - p.cz) / S) * S;
        p.ox = ox; p.oz = oz; p.d = (p.x + ox - cam.x) ** 2 + (p.y - cam.y) ** 2 + (p.z + oz - cam.z) ** 2;
      }
      this.puffs.sort((a, b) => b.d - a.d);
      const P = this.aPos.array, Q = this.aRel.array;
      const shown = this.share < 1 ? this.puffs.filter(p => p.c < this.share) : this.puffs; this.mesh.geometry.instanceCount = shown.length; shown.forEach((p, i) => {
        P.set([p.x + p.ox, p.y, p.z + p.oz, p.size], i * 4);
        Q.set([(p.x - p.cx) / p.w * 0.9, (p.y - p.cy) / p.w * 2.4, (p.z - p.cz) / p.w * 0.9, p.seed], i * 4);
      });
      this.aPos.needsUpdate = this.aRel.needsUpdate = true;
    }
  }
}
