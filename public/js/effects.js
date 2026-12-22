// Small things that sell speed: wingtip ribbons, streaking air, spray, and the final image grade.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { AIR } from './sky.js';

const LEN = 46;
export class Ribbons {
  constructor(scene) {
    this.scene = scene; this.trails = [0, 1].map(() => {
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(LEN * 6), 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('alpha', new THREE.BufferAttribute(new Float32Array(LEN * 2), 1).setUsage(THREE.DynamicDrawUsage));
      const i = []; for (let k = 0; k < LEN - 1; k++) i.push(k * 2, k * 2 + 1, k * 2 + 2, k * 2 + 1, k * 2 + 3, k * 2 + 2); g.setIndex(i);
      const m = new THREE.Mesh(g, Ribbons.mat ||= new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: AIR, vertexShader: 'attribute float alpha; varying float vA; void main(){ vA = alpha; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }', fragmentShader: 'varying float vA; uniform vec3 uSunCol, uAmb; void main(){ gl_FragColor = vec4(uSunCol * .45 + uAmb * .7 + .1, vA); }' }));
      m.frustumCulled = false; m.renderOrder = 6; scene.add(m); return { m, pts: [] };
    }); this.v = new THREE.Vector3(); this.a = new THREE.Vector3(); this.b = new THREE.Vector3();
  }
  update(bird, strength, cam, dt) {
    const sp = bird.sp, { uA, uB, uFold } = bird.w, L = sp.wing.span, j = L * 0.42;
    this.trails.forEach((tr, q) => {
      const s = q ? -1 : 1, reach = (L - j) * Math.cos(uFold.value * 1.5);
      const p = new THREE.Vector3(s * (sp.body[1] * 0.6 + Math.cos(uA.value) * j + Math.cos(uB.value) * reach * 0.96), sp.body[1] * 0.4 + Math.sin(uA.value) * j + Math.sin(uB.value) * reach, 0.15 + uFold.value * L * 0.55).multiplyScalar(sp.size); p.y += bird.body.position.y;
      p.applyEuler(bird.root.rotation).add(bird.root.position);
      tr.pts.unshift({ p, a: strength, t: 0 }); if (tr.pts.length > LEN) tr.pts.pop();
      const P = tr.m.geometry.attributes.position, A = tr.m.geometry.attributes.alpha;
      for (let k = 0; k < LEN; k++) {
        const c = tr.pts[Math.min(k, tr.pts.length - 1)], n = tr.pts[Math.min(k + 1, tr.pts.length - 1)]; if (k < tr.pts.length) c.t += dt;
        this.a.copy(n.p).sub(c.p); this.b.copy(cam).sub(c.p); this.v.crossVectors(this.a, this.b).normalize().multiplyScalar(0.014 + c.t * 0.014);
        P.setXYZ(k * 2, c.p.x + this.v.x, c.p.y + this.v.y, c.p.z + this.v.z); P.setXYZ(k * 2 + 1, c.p.x - this.v.x, c.p.y - this.v.y, c.p.z - this.v.z);
        const fade = c.a * Math.max(0, 1 - k / (LEN - 2)) * Math.min(1, k / 3) * THREE.MathUtils.smoothstep(this.b.length(), 2.5, 8) * 0.8; A.setX(k * 2, fade); A.setX(k * 2 + 1, fade);
      } P.needsUpdate = A.needsUpdate = true; tr.m.visible = tr.pts.some(x => x.a > 0.01);
    });
  }
  shift(d) { for (const t of this.trails) for (const q of t.pts) q.p.sub(d); }
  dispose() { for (const t of this.trails) { this.scene.remove(t.m); t.m.geometry.dispose(); } }
}

/** Fine streaks of air that stretch with speed. */
export class AirStreaks {
  constructor(n = 260) {
    const s = new Float32Array(n * 6), e = new Float32Array(n * 2); for (let i = 0; i < n; i++) { const r = [Math.random(), Math.random(), Math.random()]; s.set([...r, ...r], i * 6); e[i * 2 + 1] = 1; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(s, 3)); g.setAttribute('end', new THREE.BufferAttribute(e, 1));
    this.u = { ...AIR, uVel: { value: new THREE.Vector3() }, uPow: { value: 0 } };
    this.mesh = new THREE.LineSegments(g, new THREE.ShaderMaterial({ uniforms: this.u, transparent: true, depthWrite: false,
      vertexShader: 'attribute float end; uniform vec3 uVel; uniform float uPow; varying float vA; void main(){ float B = 70.; vec3 p = (fract(position - cameraPosition / B) - .5) * B; float d = length(p); p -= uVel * end * .034; vA = (1. - end) * uPow * smoothstep(35., 16., d) * smoothstep(2.5, 8., d); gl_Position = projectionMatrix * viewMatrix * vec4(p + cameraPosition, 1.); }',
      fragmentShader: 'varying float vA; uniform vec3 uSunCol, uAmb; void main(){ gl_FragColor = vec4(uSunCol * .4 + uAmb * .8, vA); }' }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 7;
  }
  update(vel, speed) { this.u.uVel.value.copy(vel).clampLength(0, 170); this.u.uPow.value = THREE.MathUtils.clamp((speed - 50) / 90, 0, 0.6); }
}

export class Specks { // spray and loose feathers
  constructor(n = 420) {
    this.n = n; this.k = 0; this.p = Array.from({ length: n }, () => ({ life: 0, x: new THREE.Vector3(), v: new THREE.Vector3() })); const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('d', new THREE.BufferAttribute(new Float32Array(n * 2), 2));
    this.mesh = new THREE.Points(g, new THREE.ShaderMaterial({ uniforms: AIR, transparent: true, depthWrite: false,
      vertexShader: 'attribute vec2 d; varying float vA; void main(){ vA = d.y; vec4 m = viewMatrix * vec4(position, 1.); gl_PointSize = d.x * 900. / max(-m.z, .5); gl_Position = projectionMatrix * m; }',
      fragmentShader: 'varying float vA; uniform vec3 uSunCol, uAmb; void main(){ float r = length(gl_PointCoord - .5) * 2.; float a = smoothstep(1., .1, r) * vA; if (a < .01) discard; gl_FragColor = vec4(uSunCol * .5 + uAmb * .9, a); }' }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 6;
  }
  add(pos, vel, spread, size, life, count, grav = 14) { for (let i = 0; i < count; i++) { const q = this.p[this.k = (this.k + 1) % this.n], R = () => (Math.random() - 0.5) * 2; q.x.copy(pos).add({ x: R() * 0.5, y: 0, z: R() * 0.5 }); q.v.copy(vel).add({ x: R() * spread, y: Math.random() * spread, z: R() * spread }); q.s = size * (0.5 + Math.random()); q.life = q.max = life * (0.6 + Math.random() * 0.6); q.g = grav; } }
  shift(d) { for (const q of this.p) q.x.sub(d); }
  update(dt) { const P = this.mesh.geometry.attributes.position, D = this.mesh.geometry.attributes.d; this.p.forEach((q, i) => { if (q.life > 0) { q.life -= dt; q.v.y -= q.g * dt; q.x.addScaledVector(q.v, dt); P.setXYZ(i, q.x.x, q.x.y, q.x.z); D.setXY(i, q.s * (1 + (1 - q.life / q.max) * 1.6), Math.max(0, q.life / q.max) * 0.55); } else D.setXY(i, 0, 0); }); P.needsUpdate = D.needsUpdate = true; }
}

/** Draws the scene multisampled, then hands one resolved copy to the rest of the chain. */
class ScenePass extends Pass {
  constructor() { super(); this.needsSwap = false; this.rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 }); this.quad = new FullScreenQuad(new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { t: { value: this.rt.texture } }, vertexShader: 'varying vec2 v; void main(){ v = uv; gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: 'varying vec2 v; uniform sampler2D t; void main(){ gl_FragColor = texture2D(t, v); }' })); }
  setSize(w, h) { this.rt.setSize(w, h); }
  render(r, _, read) { r.setRenderTarget(this.rt); r.clear(); r.render(this.scene, this.camera); r.setRenderTarget(read); this.quad.render(r); }
}
/** Sun shafts, gathered at quarter resolution. */
class RayPass extends Pass {
  constructor(sun) {
    super(); this.needsSwap = false; this.rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false });
    this.quad = new FullScreenQuad(new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { t: { value: null }, uSunUv: sun }, vertexShader: 'varying vec2 v; void main(){ v = uv; gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: `varying vec2 v; uniform sampler2D t; uniform vec3 uSunUv;
      void main(){ float a = 0.; if (uSunUv.z > .01) { vec2 d = (uSunUv.xy - v) / 26., u = v + d * fract(sin(dot(v, vec2(12.9898, 78.233))) * 43758.5453); float w = 1.; for (int i = 0; i < 26; i++) { a += smoothstep(1.1, 3., dot(texture2D(t, clamp(u, .001, .999)).rgb, vec3(.333))) * w; w *= .955; u += d; } } gl_FragColor = vec4(a / 26., 0., 0., 1.); }` }));
  }
  setSize(w, h) { this.rt.setSize(Math.ceil(w / 4), Math.ceil(h / 4)); }
  render(r, _, read) { this.quad.material.uniforms.t.value = read.texture; r.setRenderTarget(this.rt); this.quad.render(r); }
}

export class Post {
  constructor(renderer) {
    this.renderer = renderer; const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false }), sun = { value: new THREE.Vector3() };
    this.comp = new EffectComposer(renderer, rt); this.rp = new ScenePass(); this.rays = new RayPass(sun); this.bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), 0.15, 0.6, 1.5);
    this.final = new ShaderPass({ uniforms: { tDiffuse: { value: null }, tRays: { value: null }, uSunUv: { value: null }, uRay: { value: new THREE.Color() }, uFade: { value: 1 }, uAsp: { value: 1 }, uRush: { value: 0 } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }',
      fragmentShader: /* glsl */`
        varying vec2 vUv; uniform sampler2D tDiffuse, tRays; uniform vec3 uSunUv, uRay; uniform float uFade, uAsp, uRush;
        vec3 film(vec3 x) { x *= 0.80; return clamp((x * (2.51 * x + .03)) / (x * (2.43 * x + .59) + .14), 0., 1.); }
        void main() {
          vec2 c = vUv - .5; vec3 col = texture2D(tDiffuse, vUv).rgb;
          if (uRush > .01) { vec2 s = c * .010 * uRush * dot(c, c) * 4.; col = col * .4 + .2 * (texture2D(tDiffuse, vUv - s).rgb + texture2D(tDiffuse, vUv - s * 2.).rgb + texture2D(tDiffuse, vUv - s * 3.).rgb); }
          if (uSunUv.z > .01) {
            vec2 o = (uSunUv.xy - vUv) * vec2(uAsp, 1.); col += uRay * texture2D(tRays, vUv).r * uSunUv.z * exp(-length(o) * 1.6) * .55;
          }
          col = film(col); col = mix(vec3(dot(col, vec3(.3, .59, .11))), col, 1.10);
          col *= 1. - dot(c, c) * .34; col = pow(col, vec3(1. / 2.2)); 
          col += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - .5) / 255.; gl_FragColor = vec4(col * uFade, 1.);
        }` });
    this.final.uniforms.uSunUv = sun; this.final.uniforms.tRays.value = this.rays.rt.texture; const size = this.bloom.setSize.bind(this.bloom); this.bloom.setSize = (w, h) => size(w / 2, h / 2);
    this.comp.addPass(this.rp); this.comp.addPass(this.rays); this.comp.addPass(this.bloom); this.comp.addPass(this.final); this.v = new THREE.Vector3();
  }
  size(w, h, pr) { this.renderer.setPixelRatio(pr); this.renderer.setSize(w, h); this.comp.setPixelRatio(pr); this.comp.setSize(w, h); this.final.uniforms.uAsp.value = w / h; }
  /** A round picture-in-picture view, in CSS pixels from the top left. */
  inset(scene, cam, x, y, size, h) {
    const r = this.renderer, pr = r.getPixelRatio(), px = Math.round(size * Math.min(pr, 1.5)); this.small ||= new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 });
    this.lens ||= new FullScreenQuad(new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, uniforms: { t: { value: this.small.texture } }, vertexShader: 'varying vec2 v; void main(){ v = uv; gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: 'varying vec2 v; uniform sampler2D t; void main(){ float r = length(v - .5) * 2., w = fwidth(r); vec3 x = texture2D(t, v).rgb * .8; x = clamp((x * (2.51 * x + .03)) / (x * (2.43 * x + .59) + .14), 0., 1.); x = pow(x, vec3(1. / 2.2)); x = mix(x, vec3(1.), smoothstep(.945 - w, .945 + w, r)); gl_FragColor = vec4(x, 1. - smoothstep(1. - w * 2., 1., r)); }' }));
    if (this.small.width !== px) this.small.setSize(px, px); r.setRenderTarget(this.small); r.clear(); r.render(scene, cam); r.setRenderTarget(null);
    const auto = r.autoClear; r.autoClear = false; r.setViewport(x, h - y - size, size, size); this.lens.render(r); r.setViewport(0, 0, innerWidth, innerHeight); r.autoClear = auto;
  }
  render(scene, cam) {
    this.rp.scene = scene; this.rp.camera = cam; const s = this.v.copy(AIR.uSun.value).multiplyScalar(1000).add(cam.position), front = this.v.clone().sub(cam.position).normalize().dot(cam.getWorldDirection(new THREE.Vector3())); s.project(cam);
    const edge = 1 - THREE.MathUtils.smoothstep(Math.max(Math.abs(s.x), Math.abs(s.y)), 1.0, 1.7), u = this.final.uniforms; u.uSunUv.value.set(s.x * 0.5 + 0.5, s.y * 0.5 + 0.5, front > 0 ? edge * (1 - AIR.uNight.value) : 0); u.uRay.value.copy(AIR.uSunCol.value).multiplyScalar(0.5);
    this.comp.render();
  }
}
