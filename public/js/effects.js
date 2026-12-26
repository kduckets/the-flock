// Small things that sell speed: wingtip ribbons, spray, and the final image grade.
import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { AIR } from './sky.js';

const LEN = 46;
export class Ribbons {
  constructor(scene) {
    this.scene = scene; this.trails = [0, 1].map(() => {
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(LEN * 6), 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('alpha', new THREE.BufferAttribute(new Float32Array(LEN * 2), 1).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('glow', new THREE.BufferAttribute(new Float32Array(LEN * 2), 1).setUsage(THREE.DynamicDrawUsage));
      const i = []; for (let k = 0; k < LEN - 1; k++) i.push(k * 2, k * 2 + 1, k * 2 + 2, k * 2 + 1, k * 2 + 3, k * 2 + 2); g.setIndex(i);
      const m = new THREE.Mesh(g, Ribbons.mat ||= new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: AIR, vertexShader: 'attribute float alpha, glow; varying float vA, vG; varying vec3 vP; void main(){ vA = alpha; vG = glow; vP = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }', fragmentShader: 'varying float vA, vG; varying vec3 vP; uniform vec3 uSunCol, uAmb; void main(){ vec3 hot = mix(vec3(3.2, .7, .05), vec3(4.2, 2.3, .35), vG); gl_FragColor = vec4(mix(uSunCol * .45 + uAmb * .7 + .1, hot, smoothstep(0., .35, vG)), vA * smoothstep(3., 12., length(vP - cameraPosition))); }' }));
      m.frustumCulled = false; m.renderOrder = 6; scene.add(m); return { m, pts: [] };
    }); this.v = new THREE.Vector3(); this.a = new THREE.Vector3(); this.b = new THREE.Vector3();
  }
  /** `bird.boost` (1 fading to 0) turns the trails wide and golden: a burst of speed. */
  update(bird, strength, cam, dt) {
    if (bird.coast > 0) { bird.coast -= dt; bird.boost = Math.max(bird.boost || 0, Math.min(0.8, bird.coast / 2)); } const hot = bird.boost || 0; bird.boost = Math.max(0, hot - dt / 2); strength = Math.max(strength, Math.min(1.6, hot * 3));
    const sp = bird.sp, { uA, uB, uFold } = bird.w, L = sp.wing.span, j = L * 0.42;
    this.trails.forEach((tr, q) => {
      const s = q ? -1 : 1, reach = (L - j) * Math.cos(uFold.value * 1.5);
      const p = new THREE.Vector3(s * (sp.body[1] * 0.6 + Math.cos(uA.value) * j + Math.cos(uB.value) * reach * 0.96), sp.body[1] * 0.4 + Math.sin(uA.value) * j + Math.sin(uB.value) * reach, 0.15 + uFold.value * L * 0.55).multiplyScalar(sp.size); p.y += bird.body.position.y;
      p.applyEuler(bird.root.rotation).add(bird.root.position);
      tr.pts.unshift({ p, a: strength, t: 0, g: hot }); if (tr.pts.length > LEN) tr.pts.pop();
      const P = tr.m.geometry.attributes.position, A = tr.m.geometry.attributes.alpha, G = tr.m.geometry.attributes.glow;
      for (let k = 0; k < LEN; k++) {
        const c = tr.pts[Math.min(k, tr.pts.length - 1)], n = tr.pts[Math.min(k + 1, tr.pts.length - 1)]; if (k < tr.pts.length) c.t += dt;
        this.a.copy(n.p).sub(c.p); this.b.copy(cam).sub(c.p); this.v.crossVectors(this.a, this.b).normalize().multiplyScalar(0.014 + c.t * 0.014 + Math.min(1, c.g * 1.6) * (0.07 + c.t * 0.05));
        P.setXYZ(k * 2, c.p.x + this.v.x, c.p.y + this.v.y, c.p.z + this.v.z); P.setXYZ(k * 2 + 1, c.p.x - this.v.x, c.p.y - this.v.y, c.p.z - this.v.z);
        const fade = c.a * Math.max(0, 1 - k / (LEN - 2)) * Math.min(1, k / 3) * 0.8; // the shader fades it near the camera, pixel by pixel: a trail passing the lens must not flash
        G.setX(k * 2, c.g); G.setX(k * 2 + 1, c.g); A.setX(k * 2, fade); A.setX(k * 2 + 1, fade);
      } P.needsUpdate = A.needsUpdate = G.needsUpdate = true; tr.m.visible = tr.pts.some(x => x.a > 0.01);
    });
  }
  shift(d) { for (const t of this.trails) for (const q of t.pts) q.p.sub(d); }
  dispose() { for (const t of this.trails) { this.scene.remove(t.m); t.m.geometry.dispose(); } }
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

const VERT = 'varying vec2 v; void main(){ v = uv; gl_Position = vec4(position.xy, 0., 1.); }';
/** One broken pixel would otherwise spread through the glow and flash. */
const SAFE = 'vec3 safe(vec3 c){ float s = c.r + c.g + c.b; return s < 1e4 && s > -1. ? c : vec3(0.); }';
/** The glow, left in its own small picture: the last step adds it, so the full-size one is written only once. */
class Glow extends UnrealBloomPass {
  constructor(...a) { super(...a); const m = this.materialHighPassFilter, was = 'texture2D( tDiffuse, vUv )'; if (!m.fragmentShader.includes(was)) throw new Error('glow'); m.fragmentShader = m.fragmentShader.replace('void main() {', `${SAFE}\nvoid main() {`).replace(was, `vec4(safe(${was}.rgb), 1.)`); this.texture = this.renderTargetsHorizontal[0].texture; }
  render(r, source) {
    const auto = r.autoClear, q = this._fsQuad, draw = (mat, to) => { q.material = mat; r.setRenderTarget(to); q.render(r); }; r.autoClear = false; // every one of these covers its whole target
    this.highPassUniforms.tDiffuse.value = source; this.highPassUniforms.luminosityThreshold.value = this.threshold; draw(this.materialHighPassFilter, this.renderTargetBright); let from = this.renderTargetBright;
    for (let i = 0; i < this.nMips; i++) { const m = this.separableBlurMaterials[i], u = m.uniforms, a = this.renderTargetsHorizontal[i], b = this.renderTargetsVertical[i]; u.colorTexture.value = from.texture; u.direction.value = UnrealBloomPass.BlurDirectionX; draw(m, a); u.colorTexture.value = a.texture; u.direction.value = UnrealBloomPass.BlurDirectionY; draw(m, b); from = b; }
    const u = this.compositeMaterial.uniforms; u.bloomStrength.value = this.strength; u.bloomRadius.value = this.radius; u.bloomTintColors.value = this.bloomTintColors; draw(this.compositeMaterial, this.renderTargetsHorizontal[0]); r.autoClear = auto;
  }
}
/** Sun shafts, gathered at quarter resolution. */
class Rays {
  constructor(sun) {
    this.rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false });
    this.quad = new FullScreenQuad(new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { t: { value: null }, uSunUv: sun }, vertexShader: VERT, fragmentShader: `varying vec2 v; uniform sampler2D t; uniform vec3 uSunUv; ${SAFE}
      void main(){ float a = 0.; if (uSunUv.z > .01) { vec2 d = (uSunUv.xy - v) / 26., u = v + d * fract(sin(dot(v, vec2(12.9898, 78.233))) * 43758.5453); float w = 1.; for (int i = 0; i < 26; i++) { a += smoothstep(1.1, 3., dot(safe(texture2D(t, clamp(u, .001, .999)).rgb), vec3(.333))) * w; w *= .955; u += d; } } gl_FragColor = vec4(a / 26., 0., 0., 1.); }` }));
  }
  setSize(w, h) { this.rt.setSize(Math.ceil(w / 4), Math.ceil(h / 4)); }
  render(r, source) { this.quad.material.uniforms.t.value = source; r.setRenderTarget(this.rt); this.quad.render(r); }
}

export class Post {
  constructor(renderer) {
    this.renderer = renderer; const sun = { value: new THREE.Vector3() };
    this.rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4, resolveDepthBuffer: false }); this.rays = new Rays(sun); this.bloom = new Glow(new THREE.Vector2(4, 4), 0.15, 0.6, 1.5);
    this.final = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { tDiffuse: { value: this.rt.texture }, tGlow: { value: this.bloom.texture }, uGlow: { value: 1 }, tRays: { value: null }, uSunUv: { value: null }, uRay: { value: new THREE.Color() }, uFade: { value: 1 }, uAsp: { value: 1 }, uRush: { value: 0 } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }',
      fragmentShader: /* glsl */`
        varying vec2 vUv; uniform sampler2D tDiffuse, tRays, tGlow; uniform vec3 uSunUv, uRay; uniform float uFade, uAsp, uRush, uGlow; ${SAFE}
        vec3 film(vec3 x) { x *= 0.80; return clamp((x * (2.51 * x + .03)) / (x * (2.43 * x + .59) + .14), 0., 1.); }
        void main() {
          vec2 c = vUv - .5; vec3 col = safe(texture2D(tDiffuse, vUv).rgb);
          if (uRush > .01) { vec2 s = c * .006 * uRush * dot(c, c) * 4.; col = col * .4 + .2 * safe(texture2D(tDiffuse, vUv - s).rgb + texture2D(tDiffuse, vUv - s * 2.).rgb + texture2D(tDiffuse, vUv - s * 3.).rgb); }
          col += texture2D(tGlow, vUv).rgb * uGlow;
          if (uSunUv.z > .01) {
            vec2 o = (uSunUv.xy - vUv) * vec2(uAsp, 1.); col += uRay * texture2D(tRays, vUv).r * uSunUv.z * exp(-length(o) * 1.6) * .55;
          }
          col = film(col); col = mix(vec3(dot(col, vec3(.3, .59, .11))), col, 1.10);
          col *= 1. - dot(c, c) * .34; col = pow(col, vec3(1. / 2.2)); 
          col += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - .5) / 255.; gl_FragColor = vec4(col * uFade, 1.);
        }` });
    this.final.uniforms.uSunUv = sun; this.final.uniforms.tRays.value = this.rays.rt.texture; this.last = new FullScreenQuad(this.final); this.rays.on = true; this.v = new THREE.Vector3();
  }
  fit(v) { const rt = this.rt; if (rt.samples !== v.msaa) { rt.samples = v.msaa; rt.dispose(); } if (this.small && this.small.samples !== v.msaa) { this.small.samples = v.msaa; this.small.dispose(); } this.rays.on = !v.lite; this.final.uniforms.uGlow.value = v.plain ? 0 : 1; }
  size(w, h, pr) { this.renderer.setPixelRatio(pr); this.renderer.setSize(w, h); const W = w * pr, H = h * pr; this.rt.setSize(W, H); this.rays.setSize(W, H); this.bloom.setSize(W / 2, H / 2); this.final.uniforms.uAsp.value = w / h; }
  /** A round picture-in-picture view, in CSS pixels from the top left. */
  inset(scene, cam, x, y, size, h, again = false) {
    const r = this.renderer, pr = r.getPixelRatio(), px = Math.round(size * Math.min(pr, 1.5)); this.small ||= new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 });
    this.lens ||= new FullScreenQuad(new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, uniforms: { t: { value: this.small.texture } }, vertexShader: 'varying vec2 v; void main(){ v = uv; gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: 'varying vec2 v; uniform sampler2D t; void main(){ float r = length(v - .5) * 2., w = fwidth(r); vec3 x = texture2D(t, v).rgb * .8; x = clamp((x * (2.51 * x + .03)) / (x * (2.43 * x + .59) + .14), 0., 1.); x = pow(x, vec3(1. / 2.2)); x = mix(x, vec3(1.), smoothstep(.945 - w, .945 + w, r)); gl_FragColor = vec4(x, 1. - smoothstep(1. - w * 2., 1., r)); }' }));
    if (this.small.width !== px) { this.small.setSize(px, px); again = false; } if (!again) { r.setRenderTarget(this.small); r.clear(); r.render(scene, cam); r.setRenderTarget(null); }
    const auto = r.autoClear; r.autoClear = false; r.setViewport(x, h - y - size, size, size); this.lens.render(r); r.setViewport(0, 0, innerWidth, innerHeight); r.autoClear = auto;
  }
  render(scene, cam) {
    const s = this.v.copy(AIR.uSun.value).multiplyScalar(1000).add(cam.position), front = this.v.clone().sub(cam.position).normalize().dot(cam.getWorldDirection(new THREE.Vector3())); s.project(cam);
    const edge = 1 - THREE.MathUtils.smoothstep(Math.max(Math.abs(s.x), Math.abs(s.y)), 1.0, 1.7), u = this.final.uniforms; u.uSunUv.value.set(s.x * 0.5 + 0.5, s.y * 0.5 + 0.5, front > 0 ? edge * (1 - AIR.uNight.value) * (1 - AIR.uSpace.value) : 0); u.uRay.value.copy(AIR.uSunCol.value).multiplyScalar(this.rays.on ? 0.5 : 0);
    const r = this.renderer, tex = this.rt.texture; r.setRenderTarget(this.rt); r.clear(); r.render(scene, cam); if (this.rays.on && u.uSunUv.value.z > 0.01) this.rays.render(r, tex); if (u.uGlow.value) this.bloom.render(r, tex); r.setRenderTarget(null); this.last.render(r);
  }
}
