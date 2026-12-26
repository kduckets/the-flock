// Real buildings. Tiles load around the bird: everything nearby, only the tall ones further out, each rising as you approach.
import * as THREE from 'three';
import { AIR, AIR_GLSL } from './sky.js';
import { mercX, mercY, toMerc, latOf, metres } from './geo.js';
import { CITY_ZOOM, CITY_VERSION, MODELS, apart, styleAt, santaSpot } from './citylist.js';
import { MAKE } from './monuments.js';

const GRID = 256, G = 97, N = 2 ** CITY_ZOOM, TALL = 32, STRETCH = 1.3; // metres that count as tall; how much taller than life

const material = (far, uniforms) => new THREE.ShaderMaterial({ uniforms: { ...AIR, ...uniforms, uFar: far },
  vertexShader: /* glsl */`
    attribute vec4 aN, aC; attribute vec2 aW; uniform vec2 uFar; uniform float uV; varying vec3 vP, vN, vC; varying vec2 vW; varying float vSeed, vGrow, vPlain;
    void main() { vPlain = aN.w; vec4 w = modelMatrix * vec4(position, 1.); float d = length(w.xz - cameraPosition.xz); vGrow = 1. - smoothstep(uFar.x, uFar.y, d); float up = aW.y * .1 * uV; w.y -= up * (1. - vGrow) + (1. - step(.001, vGrow)) * 30.; vP = w.xyz; vN = aN.xyz; vC = aC.rgb * aC.rgb; vC = mix(vec3(dot(vC, vec3(.3, .55, .15))), vC, .54); vSeed = aC.a; vW = aW * .1; gl_Position = projectionMatrix * viewMatrix * w; }`,
  fragmentShader: /* glsl */`
    varying vec3 vP, vN, vC; varying vec2 vW; varying float vSeed, vGrow, vPlain; uniform sampler2D uLit; uniform float uInner; ${AIR_GLSL}
    float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
    void main() {
      if (vGrow < .002) discard; vec3 N = normalize(vN), rel = vP - cameraPosition, V = normalize(-rel), base = vC; float roof = step(.5, N.y), seed = floor(vSeed * 255. + .5);
      float glass = smoothstep(.015, .09, base.b - base.r) , blind = .55 + .35 * glass; vec3 add = vec3(0.);
      vec2 cell = mix(vec2(3.2, 3.7), vec2(2.4, 3.9), glass), g = vW / cell, w = fwidth(g), id = floor(g), f = fract(g) - .5; float near = 1. - smoothstep(.3, .8, max(w.x, w.y));
      vec2 half2 = mix(vec2(.26, .29), vec2(.44, .4), glass), e = smoothstep(half2 + w * .7, half2 - w * .7, abs(f)); float cover = half2.x * half2.y * 4., win = mix(cover, e.x * e.y, near) * (1. - max(roof, step(.5, vPlain))) * smoothstep(1.2, 2., vW.y);
      vec3 R = reflect(-V, N), sky = skyCol(normalize(vec3(R.x, abs(R.y) + .04, R.z))); float fres = .22 + .5 * pow(1. - max(dot(N, V), 0.), 3.);
      vec2 sun = mix(texture2D(uLit, vP.xz / uInner + .5).rg, vec2(1.), smoothstep(0., 40., vW.y)); float ao = mix(mix(.5, 1., smoothstep(-1., 26., vW.y)), .94, roof), nl = max(dot(N, uLight), 0.);
      vec3 light = uAmb * (.72 + .38 * N.y) * ao + uSunCol * nl * sun.r * .92; if (roof > .5) { float n = texture2D(uNoise, vP.xz * .05 + seed * .13).r; base *= .82 + .4 * n; }
      base *= 1. - .1 * step(.86, fract(vW.y / 14.8 + seed * .01)) * near * (1. - roof); vec3 col = base * light, pane = mix(base * .22, vec3(.03, .045, .06), .6) * light + sky * fres * (.45 + .4 * glass); col = mix(col, pane, win * blind / .9);
      float far = 1. - near, r1 = h21(id + seed * 1.7), r2 = h21(floor(id / vec2(3., 2.)) + seed * 3.1), busy = .5 + .5 * fract(seed * .37), on = mix(step(1. - .42 * busy, r1), .4 * busy * (.55 + .9 * r2), far); // lights come on after dark
      add = mix(vec3(1.5, .92, .42), vec3(1.1, 1.15, 1.2), step(.72, fract(r2 * 7.3))) * on * win * (.55 + .7 * r2); col += add * uNight * mix(.9, .62, far);
      gl_FragColor = vec4(haze(col, rel), 1.);
    }` });

const mesh = (d, mat, size, top) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(d.p, 3)); g.setAttribute('aN', new THREE.BufferAttribute(d.n, 4, true)); g.setAttribute('aC', new THREE.BufferAttribute(d.c, 4, true)); g.setAttribute('aW', new THREE.BufferAttribute(d.w, 2)); g.setIndex(new THREE.BufferAttribute(d.i, 1)); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(size / 2, top / 2, size / 2), Math.hypot(size * 0.75, top / 2 + 4)); for (const a of [...Object.values(g.attributes), g.index]) a.onUpload(function () { this.array = null; }); return new THREE.Mesh(g, mat); }; // once on the graphics card, the copy in memory can go

export class City {
  constructor(scene, world, place, small, changed) {
    Object.assign(this, { scene, world, place, changed }); this.tiles = new Map(); this.reach = 1; this.base = small ? [620, 1500] : [1050, 2500]; this.k = toMerc(place, 0, 0).k; this.size = 1 / (N * this.k); this.mpu = metres(place.lat, place.z); this.V = STRETCH / this.mpu; this.at = 0;
    const shared = { uLit: world.uniforms.uLit, uInner: { value: 12288 }, uV: { value: this.V } }; this.near = material({ value: new THREE.Vector2() }, shared); this.far = material({ value: new THREE.Vector2() }, shared); this.monuments = []; this.back = []; this.todo = [];
    this.use(world);
  }
  /** Point everything at the current map. */
  use(world) {
    this.world = world; for (const m of [this.near, this.far]) m.uniforms.uLit = world.uniforms.uLit; world.deck = (x, z) => this.deck(x + world.off.x, z + world.off.z); world.roof = (x, z) => this.roof(x + world.off.x, z + world.off.z); for (const t of this.tiles.values()) this.#put(t);
    for (const m of this.monuments) m.mesh.removeFromParent(); this.monuments = []; let glade = 1e9; for (const [n, base] of MODELS.entries()) { const m = base.kind === 'santa' ? { ...base, ...santaSpot(this.place.start) } : base; const x = (mercX(m.lon) - mercX(this.place.lon)) / this.k, z = (mercY(m.lat) - mercY(this.place.lat)) / this.k, lx = x - world.off.x, lz = z - world.off.z; if (Math.max(Math.abs(lx), Math.abs(lz)) > 5900) continue; const made = (this.made ||= {})[n] ||= MAKE[m.kind](this.mpu, m), y = made.sea ? 0 : made.level ? Math.max(world.land(lx, lz), ...Array.from({ length: 16 }, (_, i) => world.land(lx + Math.sin(i / 2.55) * made.level * (i % 2 ? 1 : 0.5), lz + Math.cos(i / 2.55) * made.level * (i % 2 ? 1 : 0.5)))) : made.foot ? Math.max(world.land(lx, lz) - made.top(0) * 0.6, Math.min(...Array.from({ length: 12 }, (_, i) => world.land(lx + Math.sin(i / 1.91) * made.foot, lz + Math.cos(i / 1.91) * made.foot)))) : world.land(lx, lz); made.mesh.position.set(lx, y, lz); this.scene.add(made.mesh); this.monuments.push({ ...made, x, y, z, az: m.az }); const band = { phish: [26, 56], act: [14, 40] }[m.kind]; if (band && Math.hypot(lx, lz) < glade) { glade = Math.hypot(lx, lz); world.uniforms.uGlade.value.set(lx + Math.sin(m.az * Math.PI / 180) * band[0], lz - Math.cos(m.az * Math.PI / 180) * band[0], band[1]); } }
  }
  #origin(i, j) { return [(i / N - mercX(this.place.lon)) / this.k, (j / N - mercY(this.place.lat)) / this.k]; }
  #put(t) { for (const m of [t.tall, t.low]) if (m) { m.position.set(t.x - this.world.off.x, 0, t.z - this.world.off.z); m.updateMatrixWorld(); m.matrixAutoUpdate = false; m.updateMatrix(); } }
  /** A bridge deck overhead or underfoot, if there is one. Birds can pass beneath it. */
  deck(x, z) { for (const m of this.monuments) if (m.deck && apart({ x: m.x, z: m.z, az: m.az, half: m.deck.half }, x, z) < m.deck.wide) return m.y + m.deck.y; return -1e9; }
  /** Height of whatever is built here, in the flock's coordinates. */
  roof(x, z) {
    let h = -1e9; for (const m of this.monuments) { const d = Math.hypot(x - m.x, z - m.z); if (d < m.r) h = Math.max(h, m.y + m.top(d, x - m.x, z - m.z)); }
    const u = x / this.size + mercX(this.place.lon) * N, v = z / this.size + mercY(this.place.lat) * N, i = Math.floor(u), j = Math.floor(v), t = this.tiles.get(i * 65536 + j); return t?.roof ? Math.max(h, t.roof[Math.floor((v - j) * GRID) * GRID + Math.floor((u - i) * GRID)]) : h;
  }
  #ask(t) {
    if (!this.worker) { this.worker = new Worker(new URL('./cityworker.js', import.meta.url), { type: 'module' }); this.worker.onmessage = ({ data }) => this.back.push(data); this.worker.onerror = e => { console.warn('buildings', e.message); this.broken = true; }; }
    const ground = new Float32Array(G * G), o = this.world.off; for (let j = 0; j < G; j++) for (let i = 0; i < G; i++) ground[j * G + i] = this.world.ground(t.x - o.x + i / (G - 1) * this.size, t.z - o.z + j / (G - 1) * this.size);
    t.busy = true; this.worker.postMessage({ key: t.key, x: ((t.i % N) + N) % N, y: t.j, url: `/tiles/city/${((t.i % N) + N) % N}/${t.j}?v=${CITY_VERSION}`, style: styleAt(t.lat, t.lon), size: this.size, V: this.V, mpu: this.mpu, tallFrom: TALL, ground, G });
  }
  /** Tiles come back in bunches. Only one is unpacked per frame. */
  #got({ key, out, err }) {
    const t = this.tiles.get(key); this.busy--; if (!t) return; t.busy = false; if (err) { t.retry = performance.now() + 5000 * (t.fails = (t.fails || 0) + 1); return; } t.roof = out.roof; t.done = true; if (t.roof) { let n = 0; for (const h of t.roof) if (h > -1e8) n++; t.built = n / t.roof.length; }
    if (out.tall) { t.tall = mesh(out.tall, this.far, this.size, out.top); this.scene.add(t.tall); } if (out.low) { t.low = mesh(out.low, this.near, this.size, out.top); t.low.visible = false; this.scene.add(t.low); } this.#put(t); this.changed?.();
  }
  #drop(t) { for (const m of [t.tall, t.low]) if (m) { this.scene.remove(m); m.geometry.dispose(); } this.tiles.delete(t.key); }
  /** How built up it is round here: the share of ground under a roof. */
  density(p, far = 1000) {
    const x = p.x + this.world.off.x - this.size / 2, z = p.z + this.world.off.z - this.size / 2; let n = 0, sum = 0; for (const t of this.tiles.values()) if (t.done && Math.hypot(t.x - x, t.z - z) < far) { n++; sum += t.built || 0; } return n ? sum / n : 0;
  }
  update(p, now) {
    for (const m of this.monuments) m.mesh.userData.night?.(AIR.uNight.value); const [n, f] = this.base.map(b => Math.min(b * this.reach, this.size * 7.5)); this.near.uniforms.uFar.value.set(n * 0.72, n); this.far.uniforms.uFar.value.set(f * 0.86, f); if (this.back.length) this.#got(this.back.shift()); else if (this.todo.length) { const t = this.todo.shift(); if (this.tiles.get(t.key) === t) this.#ask(t); } if (now - this.at < 300 || this.broken) return; this.at = now; this.busy ||= 0;
    const x = p.x + this.world.off.x, z = p.z + this.world.off.z, { mx, my } = toMerc(this.place, x, z); const s = this.size, ci = Math.floor(mx * N), cj = Math.floor(my * N), r = Math.ceil(f / s), gap = t => Math.hypot(Math.max(0, Math.abs(t.x + s / 2 - x) - s / 2), Math.max(0, Math.abs(t.z + s / 2 - z) - s / 2)), want = [];
    for (const t of this.tiles.values()) { const d = gap(t); if (t.low) t.low.visible = d < n; if (d > f + 500 && !t.busy) this.#drop(t); }
    for (let j = cj - r; j <= cj + r; j++) for (let i = ci - r; i <= ci + r; i++) { const key = i * 65536 + j; let t = this.tiles.get(key); if (t && (t.done || t.busy || t.retry > now)) continue; if (j < 0 || j >= N) continue; const lat = latOf((j + 0.5) / N), lon = ((((i + 0.5) / N) % 1) + 1) % 1 * 360 - 180; if (!t) { const [a, b] = this.#origin(i, j); t = { key, i, j, lat, lon, x: a, z: b }; } const d = gap(t); if (d < f && Math.max(Math.abs(t.x + s / 2 - this.world.off.x), Math.abs(t.z + s / 2 - this.world.off.z)) < 5700) want.push([d, t]); }
    want.sort((a, b) => a[0] - b[0]); for (const [, t] of want.slice(0, Math.max(0, 6 - this.busy))) { this.tiles.set(t.key, t); this.busy++; t.busy = true; this.todo.push(t); } this.loading = want.length;
  }
  dispose() { this.worker?.terminate(); for (const t of [...this.tiles.values()]) this.#drop(t); for (const m of this.monuments) m.mesh.removeFromParent(); }
}
