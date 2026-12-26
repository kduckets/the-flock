// Draws the landscape: continuous level-of-detail ground, woodland, sea, and sun shadows cast by mountains.
import * as THREE from 'three';
import { INNER, OUTER, WORLD_GLSL } from './world.js';
import { AIR, AIR_GLSL } from './sky.js';

const LEAF = 192, GRID = 32, RANGE = 2.6, MAX = 700;

const CELLS = {}; // tree layouts, nearest first: always the same, so worked out once
export class Terrain {
  constructor(renderer, world, place) {
    this.renderer = renderer; this.world = world; this.group = new THREE.Group();
    this.uniforms = { ...AIR, ...world.uniforms, uShade: { value: new THREE.Vector4(0, 0, 1, 0) }, uRange: { value: RANGE }, uWood: { value: 1 } };
    this.#light(); this.#ground(); this.#trees(place); if (world.hasSea) this.#sea(place);
    this.frame = 0;
  }

  #light() { // top-down map of which ground the sun can see
    this.litRT = new THREE.WebGLRenderTarget(1024, 1024, { type: THREE.UnsignedByteType, depthBuffer: false });
    this.world.uniforms.uLit.value = this.litRT.texture;
    this.litScene = new THREE.Scene(); this.litCam = new THREE.Camera();
    const { uLit, ...u } = this.uniforms;
    this.litScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
      uniforms: u, depthTest: false, depthWrite: false,
      vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }`,
      fragmentShader: /* glsl */`
        varying vec2 vUv; ${AIR_GLSL} ${WORLD_GLSL}
        void main() {
          vec2 p = (vUv - 0.5) * INNER; float h0 = max(groundH(p), 0.0) + 2.0;
          vec2 dir = normalize(uLight.xz); float rise = uLight.y / max(length(uLight.xz), .02);
          float lit = 1.0, t = 14.0;
          for (int i = 0; i < 48; i++) {
            float h = groundH(p + dir * t), ray = h0 + rise * t;
            lit = min(lit, 0.5 + (ray - h) / (t * 0.05 + 3.0)); if (lit <= 0.0) break;
            t *= 1.13; t += 6.0;
          }
          float ao = 0.0; // how enclosed the ground is
          for (int k = 0; k < 8; k++) { float a = float(k) * .785; vec2 d = vec2(cos(a), sin(a));
            ao += max(0.0, max((groundH(p + d * 40.) - h0) / 40., (groundH(p + d * 130.) - h0) / 130.)); }
          gl_FragColor = vec4(clamp(lit, 0., 1.), 1.0 / (1.0 + ao * 0.22), 0., 1.);
        }`,
    })));
  }

  #ground() {
    const g = new THREE.InstancedBufferGeometry(), q = new THREE.PlaneGeometry(1, 1, GRID, GRID).rotateX(-Math.PI / 2).translate(0.5, 0, 0.5);
    g.index = q.index; g.setAttribute('position', q.attributes.position);
    this.patches = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 3), 3).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('aPatch', this.patches); this.geo = g;
    const mat = new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      vertexShader: /* glsl */`
        attribute vec3 aPatch; uniform float uRange; varying vec3 vP; ${WORLD_GLSL}
        void main() {
          vec2 uv = position.xz, w = aPatch.xy + uv * aPatch.z;
          float d = length(max(abs(w - cameraPosition.xz), 0.0)), far = aPatch.z * uRange;
          float k = clamp((d / far - 0.72) / 0.24, 0.0, 1.0);
          uv -= step(0.25, fract(uv * ${GRID / 2}.0 + 1e-3)) * k / ${GRID}.0;
          w = aPatch.xy + uv * aPatch.z;
          float h = groundH(w); if (h < 0.0) h -= d * 0.006;
          vP = vec3(w.x, h, w.y); gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.0);
        }`,
      fragmentShader: /* glsl */`
        varying vec3 vP; uniform vec4 uShade; ${AIR_GLSL} ${WORLD_GLSL}
        void main() {
          vec3 rel = vP - cameraPosition; float d = length(rel); vec3 V = -rel / d;
          float m = outerMix(vP.xz); vec2 u0 = vP.xz / INNER + 0.5, u1 = vP.xz / OUTER + 0.5;
          vec4 s = mix(texture2D(uS0, u0), texture2D(uS1, u1), m);
          vec3 alb = mix(texture2D(uP0, u0).rgb, texture2D(uP1, u1).rgb, m);
          vec2 nx = (s.xy * 2.0 - 1.0); vec3 N = normalize(vec3(nx.x, sqrt(max(1.0 - dot(nx, nx), .02)), nx.y));
          float slope = 1.0 - N.y, lum = dot(alb, vec3(.3, .55, .15)), chroma = 1.0 - min(alb.r, min(alb.g, alb.b)) / max(max(alb.r, max(alb.g, alb.b)), 1e-3);
          // The satellite photo gives the true colour; lift it, enrich it, then add close-up texture.
          float pale = smoothstep(.16, .42, lum) * (1.0 - smoothstep(.34, .62, chroma));
          alb.b = mix(alb.b, max(alb.b, min(alb.r, alb.g) * .64), smoothstep(.07, .26, lum) * smoothstep(.5, .74, alb.g / max(alb.r, .001))); // pale rock and dust stay stone, not lemon
          alb = max(mix(vec3(lum), alb, mix(1.24, .62, pale)), 0.0) * 2.25; alb = alb / (1.0 + alb * 0.42);
          float near = exp(-d / 520.0), midd = exp(-d / 2200.0); vec4 n4 = texture2D(uNoise, vP.xz / 21.0 + .37), n1 = texture2D(uNoise, vP.xz / 47.0), n2 = texture2D(uNoise, vP.xz / 310.0);
          #ifdef LITE
          vec4 n3 = vec4(.5), n5 = n3; float strata = .5;
          #else
          vec4 n5 = texture2D(uNoise, (vP.xz + vP.y * .7) / 3.4), n3 = texture2D(uNoise, vP.xz / 9.0);
          float strata = texture2D(uNoise, vec2(vP.y / 38.0, (vP.x + vP.z) / 900.0)).b;
          #endif
          float rock = smoothstep(0.16, 0.42, slope), snow = smoothstep(0.42, 0.66, lum) * (1.0 - rock * .4) * (1.0 - smoothstep(.16, .38, chroma));
          float det = mix((n1.g - .5) * .55 + (n3.g - .5) * .5 * near, (strata - .5) * .5 + (n1.b - .5) * .45 + (n3.b - .5) * .55 * near, rock) + ((n4.b - .5) * .5 + (n5.g - .5) * .55 * near);
          alb *= mix(1.0, .6, smoothstep(.5, .95, dot(alb, vec3(.3, .55, .15))) * (1.0 - snow)); // pale sand should not glare
          alb *= 1.0 + det * (0.25 + 0.75 * midd) * (1.0 - snow * .8) + (n2.r - .5) * .3 * (1.0 - snow);
          float wood = s.a * (1.0 - rock);
          alb *= mix(1.0, 0.62 + 0.55 * n1.b, wood * 0.75);
          alb = mix(alb, alb * vec3(.9, 1.12, .72), wood * .55 + .0);
          float amp = mix(0.55, 1.1, max(rock, wood)) * (1.0 - snow * .6) * midd;
          N = normalize(N + vec3(n1.g - .5, 0., n1.b - .5) * amp + vec3(n4.g - .5, 0., n4.b - .5) * amp * .8 + vec3(n3.r - .5, 0., n3.g - .5) * amp * near + vec3(n5.b - .5, 0., n5.g - .5) * amp * near * .8);
          vec2 L = mix(texture2D(uLit, u0).rg, vec2(1.), m);
          float cl = texture2D(uNoise, vP.xz / 5200.0 + vec2(-uTime * .00042, 0.)).r;
          float sunv = smoothstep(0.32, 0.72, L.r) * mix(1.0, 0.45, smoothstep(.52, .72, cl));
          float ndl = max(dot(N, uLight), 0.0);
          vec3 hemi = uAmb * (0.60 + 0.4 * N.y) * L.g + uHor * .10;
          vec3 bounce = uSunCol * alb * 0.07 * L.g;
          vec3 col = alb * (hemi * .82 + uSunCol * ndl * sunv * 0.62 + bounce);
          col += alb * uSunCol * snow * sunv * .10;
          float Y = dot(col, vec3(.333)); if (Y > .62) col *= (.62 + .4 * (1. - exp(-(Y - .62) / .4))) / Y; // sunlit snow stays just under the level that glows and throws light shafts
          float wet = s.b * step(.5, 1.0 - m) + s.b * m;
          if (wet > 0.02) {
            vec2 wn = texture2D(uNoise, vP.xz / 60. + uTime * .012).gb + texture2D(uNoise, vP.zx / 34. - uTime * .015).gb - 1.0;
            vec3 WN = normalize(vec3(wn.x * .10, 1., wn.y * .10)), R = reflect(-V, WN); R.y = abs(R.y);
            float fr = .03 + .97 * pow(1. - max(dot(V, WN), 0.), 5.);
            vec3 w = mix(alb * .5 * (hemi + uSunCol * .3) + vec3(.004, .02, .025), skyCol(R), fr);
            w += uSunCol * pow(max(dot(R, uLight), 0.), 420.) * 7. * sunv; col = mix(col, w, smoothstep(.1, .8, wet));
          }
          float sh = length(vP.xz - uShade.xy) / uShade.z; col *= 1.0 - uShade.w * exp(-sh * sh * 2.5);
          gl_FragColor = vec4(haze(col, rel), 1.0);
        }`,
    });
    const mesh = new THREE.Mesh(g, mat); mesh.frustumCulled = false; this.group.add(mesh); this.mats = [mat];
    this.frustum = new THREE.Frustum(); this.pv = new THREE.Matrix4(); this.box = new THREE.Box3();
  }

  #trees(place) { // round trees are costly, so only the closest get the full shape
    if (Math.abs(place.lat) > 36) return this.#wood(place, 210, 0, 1e5, 0); this.#wood(place, 48, 0, 150, 1); this.#wood(place, 210, 150, 1e5, 0);
  }
  #wood(place, n, from, to, fine) {
    const conifer = Math.abs(place.lat) > 36, sp = 7.5, span = 210, parts = [];
    if (conifer) for (const [r, h, y] of [[0.34, 0.6, 0.34], [0.25, 0.52, 0.72]]) parts.push(new THREE.ConeGeometry(r, h, 6, 1, true).translate(0, y, 0));
    else for (const [r, x, y, z] of fine ? [[0.36, 0, 0.42, 0], [0.27, 0.27, 0.3, 0.1], [0.25, -0.2, 0.32, 0.2], [0.24, -0.08, 0.3, -0.27]] : [[0.4, 0, 0.42, 0], [0.33, 0.2, 0.32, 0.12]]) { const b = new THREE.IcosahedronGeometry(r, fine); if (!fine) b.attributes.normal.array.set(b.attributes.position.array.map(v => v / r)); parts.push(b.scale(1, 0.8, 1).translate(x, y, z)); }
    const pos = [], nor = [];
    for (let p of parts) { if (p.index) p = p.toNonIndexed(); pos.push(...p.attributes.position.array); nor.push(...p.attributes.normal.array); }
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    const { at, cell } = CELLS[n] ||= (() => { const at = Array.from({ length: n * n }, (_, i) => [i % n - n / 2, (i / n | 0) - n / 2]).sort((a, b) => Math.hypot(...a) - Math.hypot(...b)); return { at, cell: new Float32Array(at.flat()) }; })(); // nearest first, so distant ones can be left out
    g.setAttribute('aCell', new THREE.InstancedBufferAttribute(cell, 2)); g.userData.count = k => { const r = Math.min(span * sp / 2 * k, to) / sp + 1.5; let c = at.findIndex(a => Math.hypot(...a) > r); return c < 0 ? n * n : c; }; g.instanceCount = g.userData.count(1);
    const mat = new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      vertexShader: /* glsl */`
        attribute vec2 aCell; uniform vec3 uGlade; uniform vec2 uOff; uniform float uWood; varying vec3 vP, vN, vC; varying float vY; ${WORLD_GLSL}
        float h21(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
        void main() {
          vec2 id = floor((cameraPosition.xz + uOff) / ${sp}) + aCell, hid = mod(id, 1024.); float r1 = h21(hid), r2 = h21(hid + 91.7), r3 = h21(hid + 17.3);
          vec2 w = (id + vec2(r1, r2)) * ${sp} - uOff; vec2 uv = w / INNER + 0.5; float d = length(w - cameraPosition.xz);
          if (distance(w, uGlade.xy) < uGlade.z || d < ${from.toFixed(1)} || d >= ${to.toFixed(1)}) { gl_Position = vec4(2., 2., 2., 1.); return; }
          float wood = textureLod(uS0, uv, 0.0).a;
          float sc = step(r3, wood * 1.15 - 0.12) * smoothstep(${(span * sp / 2).toFixed(1)} * uWood, ${(span * sp / 2 * 0.72).toFixed(1)} * uWood, d) * step(max(abs(w.x), abs(w.y)), INNER * .45);
          if (sc <= 0.0) { gl_Position = vec4(2., 2., 2., 1.); return; }
          float size = mix(3.4, 6.6, r1 * r1 + .2 * r2) * sc, a = r2 * 6.28; mat2 R = mat2(cos(a), -sin(a), sin(a), cos(a));
          vec3 p = position * size; p.xz = R * p.xz; vN = normal; vN.xz = R * vN.xz; vY = position.y;
          vP = vec3(w.x, groundH(w) - .4, w.y) + p;
          vec3 c = textureLod(uP0, uv, 2.0).rgb; float l = dot(c, vec3(.33));
          vC = max(mix(vec3(l), c, 1.25), 0.0) * ${conifer ? 'vec3(1.75, 2.2, 1.35)' : 'vec3(1.7, 1.7, 1.15)'} * mix(.7, 1.3, r3 / max(wood, .2));
          gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.0);
        }`,
      fragmentShader: /* glsl */`
        varying vec3 vP, vN, vC; varying float vY; ${AIR_GLSL} ${WORLD_GLSL}
        void main() {
          vec3 rel = vP - cameraPosition, N = normalize(vN + vec3(0., .35, 0.)); vec2 L = texture2D(uLit, vP.xz / INNER + .5).rg;
          float s = smoothstep(.32, .72, L.r), wrap = max(dot(N, uLight) * .7 + .3, 0.), back = pow(max(dot(normalize(rel), uLight), 0.), 4.);
          vec3 col = vC * (uAmb * (.55 + .35 * N.y) + uSunCol * s * (wrap * .7 + back * .5)) * (.35 + .75 * smoothstep(0.1, .9, vY));
          gl_FragColor = vec4(haze(col, rel), 1.0);
        }`,
    });
    const t = new THREE.Mesh(g, mat); t.frustumCulled = false; this.group.add(t); (this.trees ||= []).push(t);
  }

  #sea(place) {
    const warm = THREE.MathUtils.smoothstep(46 - Math.abs(place.lat), 0, 22);
    const mat = new THREE.ShaderMaterial({
      uniforms: { ...this.uniforms, uShal: { value: new THREE.Color('#2b7f86').lerp(new THREE.Color('#25c2bb'), warm) }, uDeep: { value: new THREE.Color('#0b3350').lerp(new THREE.Color('#0a4a80'), warm) } },
      vertexShader: `varying vec3 vP; void main(){ vP = vec3(position.x + cameraPosition.x, 0., position.z + cameraPosition.z); gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.); }`,
      fragmentShader: /* glsl */`
        varying vec3 vP; uniform vec3 uShal, uDeep; uniform vec4 uShade; ${AIR_GLSL} ${WORLD_GLSL}
        void main() {
          vec3 rel = vP - cameraPosition; float d = length(rel); vec3 V = -rel / d; vec2 p = vP.xz; float dep = -groundH(p);
          if (dep < -1.5) discard;
          vec2 a = texture2D(uNoise, p / 190. + uTime * vec2(.006, .003)).rg, b = texture2D(uNoise, p.yx / 71. - uTime * vec2(.011, .007)).gb;
          #ifdef LITE
          vec2 c = b.yx;
          #else
          vec2 c = texture2D(uNoise, p / 23. + uTime * vec2(-.02, .025)).gb;
          #endif
          float nr = exp(-d / 500.), calm = 1. / (1. + d / 1100.);
          vec2 g = ((a - .5) * .34 + (b - .5) * .26 + (c - .5) * .30 * nr) * calm; vec3 N = normalize(vec3(g.x, 1., g.y));
          vec3 R = reflect(-V, N); R.y = abs(R.y) + .01; R = normalize(R);
          float fr = .02 + .98 * pow(1. - max(dot(N, V), 0.), 5.) * (1. - .35 * smoothstep(0., 3000., d));
          float lit = mix(smoothstep(.32, .72, texture2D(uLit, p / INNER + .5).r), 1., outerMix(p));
          float k = 1. - exp(-max(dep - 1.5, 0.) * .055);
          vec3 light = uAmb * .62 + uSunCol * lit * (.12 + .32 * uLight.y);
          vec3 body = mix(uShal, uDeep, k) * light; body += uShal * uSunCol * lit * max(a.r - .55, 0.) * pow(max(dot(-V, uLight), 0.), 3.) * .8;
          vec3 col = mix(body, skyCol(R), fr);
          vec3 H = normalize(uLight + V); float sp = pow(max(dot(N, H), 0.), 900. * calm + 60.);
          col += uSunCol * sp * lit * (1.2 + 6. * calm);
          float swash = sin(uTime * .7 + a.r * 14. + dep * .8) * .5 + .5;
          float foam = smoothstep(4.9 + swash * 1.6, 2.8, dep + (b.r - .5) * 2.4) * smoothstep(.35, .62, c.r * .5 + b.g * .6);
          foam += smoothstep(.86, 1.0, b.r * .62 + a.g * .48) * .3 * nr; col = mix(col, light * 1.25, clamp(foam, 0., .85) * exp(-d / 3500.));
          float sh = length(p - uShade.xy) / uShade.z; col *= 1. - uShade.w * .7 * exp(-sh * sh * 2.5);
          gl_FragColor = vec4(haze(col, rel), 1.);
        }`,
    });
    const m = new THREE.Mesh(new THREE.CircleGeometry(OUTER * 0.49, 64).rotateX(-Math.PI / 2), mat); m.frustumCulled = false; m.renderOrder = 1; this.group.add(m); this.mats.push(mat);
  }

  #select(x, z, size, cam, out) {
    const dx = Math.max(x - cam.x, 0, cam.x - x - size), dz = Math.max(z - cam.z, 0, cam.z - z - size);
    this.box.min.set(x, -400, z); this.box.max.set(x + size, 2600, z + size);
    if (!this.frustum.intersectsBox(this.box)) return;
    if (size > LEAF && Math.hypot(dx, dz) < size / 2 * this.uniforms.uRange.value) {
      const s = size / 2; this.#select(x, z, s, cam, out); this.#select(x + s, z, s, cam, out); this.#select(x, z + s, s, cam, out); this.#select(x + s, z + s, s, cam, out);
    } else if (out.length < MAX * 3) out.push(x, z, size);
  }

  dispose() { this.litRT.dispose(); this.group.traverse(o => { o.geometry?.dispose(); o.material?.dispose(); }); this.litScene.traverse(o => { o.geometry?.dispose(); o.material?.dispose(); }); }
  /** Draw less on machines that need it: coarser distant hills, woodland closer in, plainer ground and water up close. */
  fit(v) { this.uniforms.uRange.value = v.detail; this.uniforms.uWood.value = v.wood; this.lite = !!v.lite; for (const t of this.trees) t.geometry.instanceCount = t.geometry.userData.count(v.wood); for (const m of this.mats) if (!!m.defines?.LITE !== this.lite) { m.defines = this.lite ? { LITE: 1 } : {}; m.needsUpdate = true; } }
  wooded(on) { for (const t of this.trees) t.visible = on; }
  aim(camera) { // choose which ground to draw for this view
    this.pv.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); this.frustum.setFromProjectionMatrix(this.pv);
    const list = []; this.#select(-OUTER / 2, -OUTER / 2, OUTER, camera.position, list);
    this.patches.array.set(list); this.patches.needsUpdate = true; this.geo.instanceCount = list.length / 3;
  }
  update(camera) {
    this.aim(camera);
    if (this.lite && this.frame > 32 && (this.beat = !this.beat)) return;
    // Refresh the shadow map a strip at a time so no single frame pays for all of it.
    const r = this.renderer, rt = r.getRenderTarget(), auto = r.autoClear, n = 32, f = this.frame++;
    this.litRT.scissorTest = f > 0; this.litRT.scissor.set(0, (f % n) * 1024 / n, 1024, 1024 / n);
    r.autoClear = false; r.setRenderTarget(this.litRT); r.render(this.litScene, this.litCam); r.setRenderTarget(rt); r.autoClear = auto;
  }
}
