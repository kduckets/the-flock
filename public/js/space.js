// Above the atmosphere: the Earth as a globe, the Sun, the Moon and every planet.
import * as THREE from 'three';
import { AIR, AIR_GLSL } from './sky.js';
import { PLANETS, REACH, NEBULA } from './planetlist.js';
import { THINGS, NEAR, SLOTS, VISIT, alien, whereIs } from './spacelist.js';
import { build, galaxies, nebula, blackHole, Showers } from './adrift.js';
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), ss = (v, a, b) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }, fmt = n => n.toLocaleString('en-US'), V = a => new THREE.Vector3(...a);
const HAZE = [2800, 4500, 6800]; // where the air whites out, where the ground turns into a globe, and where it is clear again
const SUN = V(PLANETS.find(p => p.id === 'sun').at);
const VERT = 'varying vec3 vP, vN, vW; void main(){ vP = normalize(position); vN = normalize(mat3(modelMatrix) * position); vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz - cameraPosition; gl_Position = projectionMatrix * viewMatrix * w; }';
const NOISE = `
  vec4 tri(vec3 p){ vec3 w = pow(abs(vP), vec3(4.)); w /= w.x + w.y + w.z; return texture2D(uNoise, p.yz) * w.x + texture2D(uNoise, p.zx + .37) * w.y + texture2D(uNoise, p.xy + .71) * w.z; }
  float fbm(vec3 p){ return tri(p).r * .5 + tri(p * 2.3 + .3).g * .3 + tri(p * 5.1 + .6).b * .2; }
  vec3 h33(vec3 p){ p = fract(p * vec3(.1031, .1030, .0973)); p += dot(p, p.yxz + 33.33); return fract((p.xxy + p.yxx) * p.zyx); }
  float crater(vec3 p){ vec3 b = floor(p - .5); float s = 0.; for (int i = 0; i < 8; i++) { vec3 c = b + vec3(i & 1, (i >> 1) & 1, (i >> 2) & 1), h = h33(c); float r = .12 + .26 * h.x * h.y, d = length(p - c - .5 - (h - .5) * .5) / r; s += (smoothstep(.75, .98, d) * smoothstep(1.35, 1., d) * .9 - smoothstep(.9, .5, d) * .55) * step(.35, h.z); } return s; }`;
const ROCK = (a, b, extra = '') => `float n = fbm(vP * .55); c = mix(vec3(${a}), vec3(${b}), smoothstep(.3, .7, n)); c *= 1. + (crater(vP * 3.) + crater(vP * 7. + 4.) * .8 + crater(vP * 17. + 9.) * .6) * .42; c *= .8 + .4 * tri(vP * 3.).a; ${extra}`;
const BANDS = (stops, warp, freq) => `float w = (fbm(vP * vec3(.5, 1.6, .5)) - .5) * ${warp}, y = vP.y + w + (tri(vP * vec3(1.1, 3.5, 1.1)).b - .5) * ${warp} * .35, q = .5 + .5 * sin(y * ${freq}) * .75 + (tri(vec3(y * 1.7)).g - .5) * .5; c = mix(vec3(${stops[0]}), vec3(${stops[1]}), smoothstep(.15, .6, q)); c = mix(c, vec3(${stops[2]}), smoothstep(.62, .95, q));`;
const LOOK = {
  moon: { glsl: ROCK('.30,.30,.32', '.62,.61,.59') },
  mercury: { glsl: ROCK('.33,.27,.23', '.62,.54,.46') },
  pluto: { glsl: ROCK('.42,.28,.2', '.75,.62,.5', 'vec2 q = vP.xy * 2.4 + vec2(.1, .35); q.y -= .62 * sqrt(abs(q.x)); c = mix(c, vec3(.95, .9, .82), smoothstep(.62, .5, length(q)) * step(0., vP.z));'), halo: '#8fb4e8', air: 0.25, turn: [0, -1.9, 0] },
  venus: { glsl: 'vec3 p = vP + (tri(vP * .8).rgb - .5) * .5; float n = fbm(p * vec3(.4, 1.3, .4)); c = mix(vec3(.62, .36, .14), vec3(1., .84, .55), smoothstep(.25, .75, n));', halo: '#ffd89a', air: 0.8 },
  mars: { glsl: 'float n = fbm(vP * .6), m = fbm(vP * 1.7 + 3.); c = mix(vec3(.33, .13, .07), vec3(.72, .4, .25), smoothstep(.36, .6, n)); c = mix(c, vec3(.93, .6, .38), smoothstep(.55, .8, m) * .6); c *= 1. + (crater(vP * 5.) + crater(vP * 13.)) * .22; c *= 1. - .5 * smoothstep(.035, .0, abs(vP.y + .1 + (m - .5) * .12)) * smoothstep(.1, .5, vP.z); c = mix(c, vec3(.95), smoothstep(.9, .94, abs(vP.y) + (n - .5) * .12));', halo: '#ff9d6b', air: 0.45, tilt: 0.44, turn: [0, 1.2, 0] },
  jupiter: { glsl: BANDS(['.56,.36,.24', '.86,.71,.55', '.96,.91,.83'], '.16', '26.') + 'vec2 s = vec2(atan(vP.x, vP.z) - .5, (vP.y + .36) * 2.) * vec2(1., 1.); float d = length(s / vec2(.3, .27)); c = mix(c, mix(vec3(.72, .2, .08), vec3(.95, .55, .35), .5 + .5 * sin(d * 9. + atan(s.y, s.x) * 2.)), smoothstep(1., .82, d)); c = mix(c, vec3(.97, .92, .85), smoothstep(1.35, 1.05, d) * smoothstep(.95, 1.05, d) * .8);', halo: '#ffdcb0', air: 0.35, tilt: 0.05, turn: [0, 0.9, 0] },
  saturn: { glsl: BANDS(['.62,.46,.26', '.9,.76,.5', '.98,.9,.7'], '.03', '21.'), halo: '#ffe6b5', air: 0.35, tilt: 0.47, ring: [1.28, 2.35, '#e8d3a6', 1] },
  uranus: { glsl: 'c = mix(vec3(.42, .78, .82), vec3(.66, .92, .92), smoothstep(-.6, .9, vP.y) + (fbm(vP * vec3(.3, 1.4, .3)) - .5) * .35);', halo: '#a8f3f5', air: 0.6, tilt: 1.7, ring: [1.6, 1.72, '#a9c9cf', 0.4] },
  neptune: { glsl: 'float n = fbm(vP * vec3(.4, 2.4, .4) + .2); c = mix(vec3(.06, .16, .62), vec3(.2, .46, .95), n); c = mix(c, vec3(.9, .96, 1.), smoothstep(.62, .8, tri(vP * vec3(.7, 5., .7)).g) * .5); vec2 s = vec2(atan(vP.x, vP.z) - .2, (vP.y + .28) * 2.); c *= 1. - .65 * smoothstep(1., .6, length(s / vec2(.3, .2)));', halo: '#6ea4ff', air: 0.7, tilt: 0.5, turn: [0, 1.3, 0] },
};
LOOK.hole = { glsl: 'c = vec3(0.);' };
LOOK.proxb = { glsl: 'float n = fbm(vP * .7 + .4), m = fbm(vP * 2.1 + 1.7); c = mix(vec3(.03, .2, .3), vec3(.42, .16, .46), smoothstep(.47, .53, n)); c = mix(c, vec3(.75, .42, .6), smoothstep(.56, .72, n) * m); c = mix(c, vec3(.95, .9, 1.), smoothstep(.55, .75, tri(vP * vec3(.8, 1.9, .8) + .2).g) * .75);', halo: '#c79bff', air: 0.7, tilt: 0.3 };
const FADE = { value: 0 }; // planets come out like stars at dusk
const BLOB = new THREE.SphereGeometry(1, 14, 10);

export class Space {
  constructor(scene, place, layer) {
    Object.assign(this, { scene, place, layer }); this.group = new THREE.Group(); this.group.visible = false; scene.add(this.group); this.bodies = []; this.air = []; this.claims = {}; this.v = new THREE.Vector3(); this.map = { value: null };
  }
  /** Built the first time anyone heads up, so it costs nothing down here. */
  #build() {
    if (this.built) return; this.built = true; const ball = new THREE.SphereGeometry(1, 96, 64);
    for (const p of PLANETS) {
      const look = LOOK[p.id], at = V(p.at), toSun = SUN.clone().sub(at).normalize(); let mesh;
      if (p.star || p.id === 'sun') mesh = new THREE.Mesh(ball, new THREE.ShaderMaterial({ transparent: true, uniforms: { uFade: FADE, uNoise: AIR.uNoise, uTime: AIR.uTime }, vertexShader: VERT, fragmentShader: `varying vec3 vP, vN, vW; uniform float uFade; uniform sampler2D uNoise; uniform float uTime; ${NOISE} void main(){ vec3 p = vP + (tri(vP * .9 + uTime * .002).rgb - .5) * .25; float n = fbm(p * 1.5 + uTime * .0015), e = max(dot(vN, -normalize(vW)), 0.); vec3 c = mix(vec3(${p.star?.[0] || '1., .3, .03'}), vec3(${p.star?.[1] || '1., .78, .3'}), smoothstep(.25, .7, n)); gl_FragColor = vec4(c * (1.1 + 1.5 * e * smoothstep(.2, .8, n)), uFade); }` }));
      else mesh = new THREE.Mesh(ball, new THREE.ShaderMaterial({ transparent: true, uniforms: { uFade: FADE, uNoise: AIR.uNoise, uTo: { value: toSun }, uAir: { value: new THREE.Color(look.halo || '#000').multiplyScalar(look.air || 0) } }, vertexShader: VERT,
        fragmentShader: `varying vec3 vP, vN, vW; uniform float uFade; uniform sampler2D uNoise; uniform vec3 uTo, uAir; ${NOISE} void main(){ vec3 c; ${look.glsl} float l = dot(vN, uTo), lit = smoothstep(-.08, 1., l) * 1.75, rim = pow(1. - max(dot(vN, -normalize(vW)), 0.), 3.); gl_FragColor = vec4(c * c * (lit + .035) + uAir * rim * smoothstep(-.25, .6, l), uFade); }` }));
      mesh.position.copy(at); mesh.scale.setScalar(p.r); mesh.rotation.set(0, look?.turn?.[1] || 0, look?.tilt || 0); this.group.add(mesh); const b = { ...p, mesh, pos: at, el: this.#label() }; this.bodies.push(b);
      if (p.id === 'sun') this.#halo(at, p.r, '#ffb14a', 0.8, 0.26, 3); else if (p.star) this.#halo(at, p.r, '#ff5a2a', 0.7, 0.22, 3); else if (p.id === 'hole') { this.hole = blackHole(p.r, FADE); this.hole.root.position.copy(at); this.group.add(this.hole.root); } else if (look.halo) this.#halo(at, p.r, look.halo, look.air * 0.7, 0.03, 1.25);
      if (look?.ring) { const [a, z, hex, k] = look.ring, ring = new THREE.Mesh(new THREE.RingGeometry(a, z, 160, 1), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uFade: FADE, uNoise: AIR.uNoise, uHex: { value: new THREE.Color(hex) }, uIn: { value: new THREE.Vector3(a, z, k) } }, vertexShader: 'varying vec2 vR; void main(){ vR = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: 'varying vec2 vR; uniform float uFade; uniform sampler2D uNoise; uniform vec3 uHex, uIn; void main(){ float r = (length(vR) - uIn.x) / (uIn.y - uIn.x), n = texture2D(uNoise, vec2(r * .9, .21)).g * .6 + texture2D(uNoise, vec2(r * 3.7, .63)).b * .4; float a = smoothstep(0., .04, r) * smoothstep(1., .96, r) * (.35 + .75 * smoothstep(.3, .65, n)) * (1. - .92 * smoothstep(.012, .0, abs(r - .66) - .018)); gl_FragColor = vec4(uHex * uHex * (.75 + .5 * n), a * uIn.z * uFade); }' })); ring.rotation.x = -Math.PI / 2; ring.renderOrder = 2; mesh.add(ring); }
    }
    this.sky = galaxies(FADE); this.cloud = nebula(NEBULA.at, NEBULA.r, FADE); this.showers = new Showers(this.group); this.group.add(this.sky.root, this.cloud.root); this.things = THINGS.map(b => this.#adrift(b, b.id)); this.aliens = [];
    // The Earth, turned so that the flock's own patch of it is on top.
    const la = this.place.lat * Math.PI / 180, lo = this.place.lon * Math.PI / 180, up = V([Math.cos(la) * Math.sin(lo), Math.sin(la), Math.cos(la) * Math.cos(lo)]), east = V([Math.cos(lo), 0, -Math.sin(lo)]), south = east.clone().cross(up).negate(); south.crossVectors(east, up);
    this.earth = new THREE.Mesh(new THREE.SphereGeometry(1, 192, 128), new THREE.ShaderMaterial({ uniforms: { ...AIR, uMap: this.map, uHas: { value: 0 }, uTo: { value: new THREE.Vector3(0, 1, 0) }, uE: { value: east }, uU: { value: up }, uS: { value: south }, uVeil: { value: 0 } }, vertexShader: VERT,
      fragmentShader: `varying vec3 vP, vN, vW; ${AIR_GLSL} uniform sampler2D uMap; uniform float uHas, uVeil; uniform vec3 uTo, uE, uU, uS; ${NOISE}
        void main(){ vec3 g = uE * vP.x + uU * vP.y + uS * vP.z, d = normalize(vW); float s = clamp(g.y, -.9962, .9962), lon = atan(g.x, g.z); vec2 uv = vec2(lon / 6.2831853 + .5, .5 + log((1. + s) / (1. - s)) / 12.5663706);
          vec2 gx = dFdx(uv), gy = dFdy(uv); gx.x -= floor(gx.x + .5); gy.x -= floor(gy.x + .5); vec3 c = mix(vec3(.02, .07, .16), textureGrad(uMap, uv, gx, gy).rgb, uHas); float sea = smoothstep(.0, .06, c.b - c.r);
          vec3 q = vP + (tri(vP * .8).rgb - .5) * .07; float n = fbm(q * vec3(1.3, 2.1, 1.3) + uTime * .00012), cl = smoothstep(.5, .78, n) * .8; float l = dot(vN, uTo), lit = smoothstep(-.12, .9, l) * 1.9, spec = pow(max(dot(reflect(d, vN), uTo), 0.), 60.) * sea * (1. - cl);
          c = mix(c, vec3(.92), cl) * (lit + .03) + vec3(1., .85, .6) * spec * .7; float rim = pow(1. - max(dot(vN, -d), 0.), 2.6); c = mix(c, vec3(.25, .52, 1.) * (lit * .7 + .03), rim * .8);
          gl_FragColor = vec4(mix(c, skyCol(normalize(vec3(d.x, max(d.y, .015), d.z))), uVeil), 1.); }` }));
    this.group.add(this.earth); this.earthAir = this.#halo(new THREE.Vector3(), 1, '#5aa2ff', 0.9, 0.022, 1.2); this.earthEl = this.#label();
    import('./world.js').then(w => w.worldMap()).then(c => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.anisotropy = 8; this.map.value = t; this.earth.material.uniforms.uHas.value = 1; }).catch(() => {});
  }
  #adrift(b, kind) { const m = build(kind, b.r); this.group.add(m.root); m.root.visible = false; return { ...b, ...m, small: true, pos: new THREE.Vector3(), el: this.#label(), gap: 1e9 }; }
  #label() { const e = document.createElement('div'); e.className = 'mark planet'; e.innerHTML = '<div><strong></strong><span></span></div>'; e.style.display = 'none'; this.layer.append(e); return e; }
  /** Glow round a body, measured by how close the line of sight passes to it. */
  #halo(at, r, hex, k, fall, size) {
    const m = new THREE.Mesh(new THREE.SphereGeometry(1, 64, 48), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.BackSide, blending: THREE.AdditiveBlending, uniforms: { uFade: FADE, uC: { value: at.clone() }, uR: { value: r }, uHex: { value: new THREE.Color(hex).multiplyScalar(k) }, uFall: { value: fall }, uSize: { value: size }, uTo: { value: SUN.clone().sub(at).normalize() }, uAll: { value: size > 2 ? 1 : 0 } },
      vertexShader: 'varying vec3 vW; uniform vec3 uC; varying vec3 vC; void main(){ vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz - cameraPosition; vC = (modelMatrix * vec4(0., 0., 0., 1.)).xyz - cameraPosition; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: 'varying vec3 vW, vC; uniform float uFade, uR, uFall, uSize, uAll; uniform vec3 uHex, uTo; void main(){ vec3 d = normalize(vW), p = d * max(dot(d, vC), 0.) - vC; float b = length(p) / uR, a = exp(-max(b - 1., 0.) / uFall) * smoothstep(uSize, 1. + (uSize - 1.) * .4, b), l = max(uAll, smoothstep(-.35, .6, dot(p / max(length(p), 1e-3), uTo))); gl_FragColor = vec4(uHex * a * l * uFade * smoothstep(-.3, .5, dot(d, normalize(vC))), 1.); }' }));
    m.position.copy(at); m.scale.setScalar(r * size); m.renderOrder = 3; m.userData.size = size; this.group.add(m); return m;
  }
  /** Bend the light and the air to how high this camera is. Returns how far into space it is, 0 to 1. */
  static air(y) { const k = ss(y, 3600, HAZE[2]); AIR.uSpace.value = k; AIR.uFog.value = 1.25e-4 + 1.6e-3 * ss(y, HAZE[0], HAZE[1]) * (1 - ss(y, 5200, HAZE[2])); return k; }
  /** `centre` is where the flock left the Earth; `off` where the map is. */
  update(dt, y, centre, off, cam, W, H, body, clock) {
    this.clock = clock; this.struck = false;
    if (y > 1800) this.#build(); this.high = y > HAZE[1]; if (!this.built) return; if (!this.high) this.dustOld = null; this.group.visible = this.high; this.group.position.set(centre.x - off.x, 0, centre.z - off.z); this.layer.style.display = this.high ? 'block' : 'none'; if (!this.high) return;
    const away = Math.hypot(body.x - this.group.position.x, y, body.z - this.group.position.z), R = 14000 - 9000 * ss(away, 5500, 13000), e = this.earth; e.scale.setScalar(R); e.position.set(0, -R, 0); e.material.uniforms.uVeil.value = 1 - ss(y, HAZE[1], HAZE[2]); this.earthAir.position.copy(e.position); this.earthAir.scale.setScalar(R * 1.2); this.earthAir.material.uniforms.uR.value = R; this.earthAir.material.uniforms.uHex.value.set('#5aa2ff').multiplyScalar(0.9 * ss(y, 5200, HAZE[2]));
    const to = SUN.clone().sub(e.position).normalize(); e.material.uniforms.uTo.value.copy(to); this.earthAir.material.uniforms.uTo.value.copy(to); const k = ss(y, 5600, 7600); FADE.value = ss(y, 4700, 7000); this.taken = [];
    this.near = null; let best = 1e9; const f = this.v.set(0, 0, -1).applyQuaternion(cam.quaternion).clone();
    for (const b of this.bodies) { const p = b.pos.clone().add(this.group.position), to = p.clone().sub(body), gap = b.gap = to.length() - b.r; if (gap < REACH) { const s = gap - 500 * to.normalize().dot(f); if (s < best) { best = s; this.near = b; } } }
    this.#drift(dt, clock, cam, body, f, best);
    this.open = Math.min(away - 5500, ...this.bodies.map(b => b.gap), ...this.small.map(b => b.gap + 350)); this.bodies.sort((a, b) => a.gap - b.gap); for (const b of this.bodies) this.#place(b.el, b.name, this.claims[b.id] ? `${this.claims[b.id]} was here` : fmt(b.pts), b.pos.clone().add(this.group.position).add({ x: 0, y: b.r * 1.12, z: 0 }), cam, W, H, k, b === this.near, !!this.claims[b.id], b.gap, this.#behind(b, cam));
    for (const b of this.small) this.#place(b.el, b.name, this.claims[b.id] ? `${this.claims[b.id]} was here` : fmt(b.pts), b.pos.clone().add(this.group.position).add({ x: 0, y: b.r * 1.25, z: 0 }), cam, W, H, !b.root.visible ? 0 : k * (1 - ss(b.gap, b.secret ? 1100 : 6500, b.secret ? 1700 : 8500)), b === this.near, !!this.claims[b.id], b.gap, this.#behind(b, cam));
    this.#place(this.earthEl, 'Earth', 'Home', e.position.clone().add(this.group.position).add({ x: 0, y: R * 1.02, z: 0 }), cam, W, H, away > 9500 ? k : 0, false, false, away);
    this.air = this.air.filter(p => { p.t += dt; const u = clamp(p.t / p.time, 0, 1); p.m.position.lerpVectors(p.from, p.to, u); if (p.arc) p.m.position.addScaledVector(p.arc, Math.sin(u * Math.PI)); const d = p.m.getWorldPosition(this.v).distanceTo(cam.position); p.m.scale.setScalar(Math.max(0.2, d * 0.006)); if (p.t < p.time) return true; this.group.remove(p.m); if (p.body) this.#stain(p.body, p.to); return false; });
  }
  /** Everything small: move it, turn it, and see whether it is the thing in front of you. */
  #drift(dt, clock, cam, body, f, best) {
    const me = body.clone().sub(this.group.position), speed = this.last ? me.distanceTo(this.last) / Math.max(dt, 1e-3) : 0; this.last = me; const o = [0, 0, 0], t = this.v;
    for (let s = 0; s < SLOTS; s++) { const a = alien(s, clock), was = this.aliens[s]; if (was?.id === a.id) continue; if (was) { this.group.remove(was.root); was.root.traverse(m => { m.geometry?.dispose(); m.material?.dispose(); }); was.el.remove(); } this.aliens[s] = this.#adrift(a, a.kind); }
    this.small = [...this.things, ...this.aliens]; const sun = SUN;
    for (const b of this.small) {
      b.pos.set(...whereIs(b, clock, o)); const to = b.pos.clone().sub(me); b.gap = to.length() - b.r; const r = b.root; r.visible = b.gap < (b.far || 9000); if (!r.visible) continue; r.position.copy(b.pos);
      if (b.home) { const age = clock - b.since; r.scale.setScalar(b.full * Math.max(0.001, ss(age, 0, 3) * ss(VISIT - age, 0, 3))); if (b.kind !== 'jelly') { t.copy(me).setY(b.pos.y + (me.y - b.pos.y) * 0.25); r.lookAt(t.add(this.group.position)); } } else if (b.id === 'comet') r.lookAt(t.copy(sun).add(this.group.position)); else if (b.ring) { whereIs(b, clock + 1, o); r.lookAt(t.set(...o).add(this.group.position)); }
      b.hurt = Math.max(0, (b.hurt || 0) - dt / 2.2); const j = b.hurt * b.hurt; b.g.rotation.set(b.sway ? Math.sin(clock * 0.5 + b.r) * 0.16 : 0, (b.spin || 0) * clock + (b.id === 'comet' ? 0 : j * 14), (b.sway ? Math.sin(clock * 0.37 + b.r) * 0.14 : 0) + Math.sin(j * 20) * j * 0.4); b.tick?.(clock);
      if (b.gap < NEAR) { const dot = to.normalize().dot(f), s = b.gap - 700 * dot - 400; if (dot > 0.6 && s < best) { best = s; this.near = b; } }
    }
    this.sky.follow(t.copy(cam.position).sub(this.group.position)); this.cloud.root.visible = me.distanceTo(this.cloud.root.position) < 400000; this.cloud.update(cam); this.hole.face(cam.quaternion); this.struck = !!this.showers.update(clock, me, speed, ss(me.y, 6800, 7800));
  }
  /** Is another planet in the way? */
  #behind(b, cam) { const to = b.pos.clone().add(this.group.position).sub(cam.position), l = to.length(); to.divideScalar(l); return [...this.bodies, ...this.small.filter(o => o.gap < 700 && o.root.visible)].some(o => { if (o === b) return false; const c = o.pos.clone().add(this.group.position).sub(cam.position), t = c.dot(to); return t > 0 && t < l && c.addScaledVector(to, -t).length() < o.r; }); }
  #place(el, name, sub, p, cam, W, H, k, hot, taken, gap, hid) {
    const v = p.project(cam), px = (v.x * 0.5 + 0.5) * W, py = Math.max(96, (0.5 - v.y * 0.5) * H), clash = hid || this.taken.some(([x, y]) => Math.abs(x - px) < 92 && Math.abs(y - py) < 42), show = !clash && k > 0.02 && v.z < 1 && Math.abs(v.x) < 1.05 && Math.abs(v.y) < 1.05; el.style.display = show ? 'block' : 'none'; if (!show) return; this.taken.push([px, py]);
    el.style.transform = `translate(${(v.x * 0.5 + 0.5) * W}px, ${clamp((0.5 - v.y * 0.5) * H, 96, H)}px)`; el.style.opacity = k * (hot ? 1 : 0.9 - 0.3 * ss(gap, 30000, 160000)); const s = name + sub + hot; if (el.k === s) return; el.k = s; el.className = `mark planet${hot ? ' hot' : ''}${taken ? ' taken' : ''}`; el.querySelector('strong').textContent = name[0].toUpperCase() + name.slice(1); el.querySelector('span').textContent = sub;
  }
  #stain(id, at) { const s0 = this.small?.find(q => q.id === id); if (s0) { s0.hurt = 1; if (s0.kind === 'jelly' || id === 'comet') return; const q = s0.g.getWorldQuaternion(new THREE.Quaternion()).invert(), n = at.clone().sub(s0.pos).normalize().applyQuaternion(q), z = s0.size, mat = this.white ||= new THREE.MeshBasicMaterial({ color: new THREE.Color(0.9, 0.9, 0.86) }); for (let i = 0; i < 5; i++) { const m = new THREE.Mesh(BLOB, mat); m.position.copy(n).multiplyScalar(z * 0.55).add({ x: Math.sin(i * 2.4) * z * 0.11 * !!i, y: Math.cos(i * 2.4) * z * 0.11 * !!i, z: 0 }); m.scale.setScalar(z * (i ? 0.06 : 0.11)); s0.g.add(m); } return; }
    const b = this.bodies.find(q => q.id === id); if (!b || id === 'sun' || b.star || id === 'hole') return; const n = at.clone().sub(b.pos).normalize(), s = clamp(b.r * 0.03, 9, 40), mat = this.white ||= new THREE.MeshBasicMaterial({ color: new THREE.Color(0.9, 0.9, 0.86) }), g = new THREE.Group(); for (let i = 0; i < 9; i++) { const m = new THREE.Mesh(BLOB, mat), a = i * 2.4, d = i ? s * (0.55 + 0.14 * i) : 0, q = s * (i ? 0.52 - i * 0.04 : 1); m.position.set(Math.cos(a) * d, Math.sin(a) * d, 0); m.scale.set(q, q, q * 0.25); g.add(m); } g.position.copy(b.pos).addScaledVector(n, b.r); g.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), n); this.group.add(g); (this.stains ||= []).push(g); if (this.stains.length > 40) this.group.remove(this.stains.shift()); }
  /** Let one go. Towards `id` if there is a planet in reach, or off into the void. Points are from the middle of the system. */
  aim(from, dir) { const b = this.near, a = from.clone().sub(this.group.position); if (b?.small) { const time = clamp(b.gap / 420, 0.4, 1.4), to = V(whereIs(b, this.clock + time)); return { id: b.id, from: a, to: to.addScaledVector(a.clone().sub(to).normalize(), b.r * 0.6), time }; } if (!b) return { from: a, to: a.clone().addScaledVector(dir, 900), time: 2.5 }; const o = a.clone().sub(b.pos), B = o.dot(dir), D = B * B - (o.lengthSq() - b.r * b.r), hit = D > 0 && B < 0 ? a.clone().addScaledVector(dir, -B - Math.sqrt(D)) : b.pos.clone().addScaledVector(o.clone().normalize(), b.r); return { id: b.id, from: a, to: hit, time: clamp(a.distanceTo(hit) / 420, 0.5, 2.6) }; }
  toss({ id, from, to, time }) { this.#build(); const m = new THREE.Mesh(BLOB, this.white ||= new THREE.MeshBasicMaterial({ color: new THREE.Color(0.9, 0.9, 0.86) })); m.frustumCulled = false; this.group.add(m); const a = new THREE.Vector3().copy(from), b = new THREE.Vector3().copy(to); m.position.copy(a); this.air.push({ m, from: a, to: b, time, t: 0, body: id }); }
  /** Nobody flies through a planet: slide round it instead. */
  bump(f, root) { if (!this.high) return; for (const b of this.small) if (b.r >= 80 && b.root.visible) { const c = b.pos.clone().add(this.group.position), d = f.pos.clone().sub(c), l = d.length(), r = b.r * 1.05 + 12; if (l < r) { f.pos.copy(c).addScaledVector(d.divideScalar(l || 1), r); root.position.copy(f.pos); } }
    const hole = this.bodies.find(b => b.id === 'hole'); if (hole.gap < 60 && !f.homing) { // in one end and out of the other, somewhere else entirely
      const all = this.bodies.filter(b => !b.star && !['sun', 'hole'].includes(b.id)), b = all[Math.floor(Math.random() * all.length)], a = Math.random() * 6.283, out = b.r * (b.id === 'saturn' ? 3 : 1.6) + 900; f.pos.copy(b.pos).add(this.group.position).add({ x: Math.cos(a) * out, y: out * 0.2, z: Math.sin(a) * out }); f.yaw = Math.atan2(Math.cos(a), Math.sin(a)); f.pitch = 0; f.speed = 260; root.position.copy(f.pos); this.last = null; return b.name; }
    for (const b of this.bodies) { const c = b.pos.clone().add(this.group.position), d = f.pos.clone().sub(c), r = b.r * (b.id === 'sun' ? 1.1 : 1) + 45, l = d.length(); if (l < r) { f.pos.copy(c).addScaledVector(d.divideScalar(l || 1), r); root.position.copy(f.pos); } } }
  sunward(p, out) { return out.copy(SUN).add(this.group.position).sub(p).normalize(); }
  /** Where the top left says you are. */
  where() { const b = this.bodies.reduce((a, q) => !a || q.gap - q.r < a.gap - a.r ? q : a, null); return b && b.gap < b.r * 2.2 + 1500 ? `Near ${b.name}` : this.last?.distanceTo(this.cloud.root.position) < NEBULA.r * 0.8 ? 'Inside the nebula' : this.showers.on ? 'Meteor shower' : 'Outer space'; }
  /** Which things in the scene stay in view up here. */
  hide(keep) { if (!this.high) return () => {}; const out = this.scene.children.filter(c => c.visible && !c.isLight && c !== this.group && !c.userData.air && !keep.has(c)); for (const c of out) c.visible = false; return () => { for (const c of out) c.visible = true; }; }
  dispose() { this.layer.textContent = ''; this.layer.style.display = 'none'; this.map.value?.dispose(); AIR.uSpace.value = 0; }
}
