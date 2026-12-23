// The globe the first player spins to decide where the flock will fly.
import * as THREE from 'three';
import { AIR, AIR_GLSL } from './sky.js';
import { PLACES } from './places.js';

const MAX = 40, RAD = Math.PI / 180, clamp = THREE.MathUtils.clamp;

const toVec = (lat, lon, r = 1) => { const a = lat * Math.PI / 180, o = lon * Math.PI / 180; return new THREE.Vector3(Math.cos(a) * Math.sin(o) * r, Math.sin(a) * r, Math.cos(a) * Math.cos(o) * r); };
export const coordName = (lat, lon) => `${Math.abs(lat).toFixed(1)}° ${lat < 0 ? 'S' : 'N'}, ${Math.abs(lon).toFixed(1)}° ${lon < 0 ? 'W' : 'E'}`;

export class Globe {
  constructor(layer, onPick) {
    this.group = new THREE.Group(); this.spin = new THREE.Group(); this.group.add(this.spin); this.onPick = onPick; this.layer = layer; this.lat = 25; this.lon = -60; this.tl = 25; this.to = -60; this.selected = null; this.z = this.tz = 1; this.still = 0; this.near = { value: this.blank() }; this.box = { value: new THREE.Vector4(0.5, 0.5, 1, 0) };
    this.map = { value: new THREE.DataTexture(new Uint8Array([40, 70, 105, 255]), 1, 1) }; this.map.value.needsUpdate = true;
    this.ball = new THREE.Mesh(new THREE.SphereGeometry(1, 96, 64), new THREE.ShaderMaterial({ uniforms: { ...AIR, uMap: this.map, uNear: this.near, uBox: this.box },
      vertexShader: 'varying vec3 vL, vW, vP; void main(){ vL = position; vW = normalize(mat3(modelMatrix) * normal); vP = (modelMatrix * vec4(position, 1.)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.); }',
      fragmentShader: `varying vec3 vL, vW, vP; uniform sampler2D uMap, uNear; uniform vec4 uBox; ${AIR_GLSL}
        void main(){ vec3 n = normalize(vL), V = normalize(cameraPosition - vP); float lat = asin(clamp(n.y, -.9962, .9962)), u = atan(n.x, n.z) / 6.2831853 + .5;
          float v = .5 - log((1. + sin(lat)) / (1. - sin(lat))) / 12.5663706; vec3 c = textureGrad(uMap, vec2(u, v), vec2(dFdx(n.x), 0.) * .16, vec2(0., dFdy(n.y)) * .16).rgb;
          vec2 q = vec2(fract(u - uBox.x + .5) - .5, v - uBox.y) / uBox.z; float rim = 1. - smoothstep(.45, .5, max(abs(q.x), abs(q.y))); c = mix(c, textureLod(uNear, clamp(q + .5, 0., 1.), 0.).rgb, rim * uBox.w); // sharper, where someone has zoomed in
          float close = rim * uBox.w, sea = smoothstep(mix(.004, -.001, close), mix(.014, .004, close), c.b - c.g); float l = dot(c, vec3(.3, .55, .15)); c = max(mix(vec3(l), c, 1.25), 0.) * 2.0; c /= 1. + l * 1.6; c = c / (1. + c * .5); 
          c = mix(c, vec3(.03, .20, .36), sea * mix(.75, .88, close)); if (abs(n.y) > .985) c = mix(c, vec3(.85, .9, .95), smoothstep(.985, .9962, abs(n.y)));
          vec3 L = normalize(vec3(-.45, .55, .75)); float d = max(dot(vW, L), 0.); vec3 col = c * (.28 + d * 1.5); vec3 H = normalize(L + V); col += sea * pow(max(dot(vW, H), 0.), 90.) * .28;
          float r = pow(1. - max(dot(vW, V), 0.), 2.6); col = mix(col, vec3(.45, .75, 1.2), r * .6); gl_FragColor = vec4(col, 1.); }` }));
    this.spin.add(this.ball);
    const halo = new THREE.Mesh(new THREE.SphereGeometry(1.14, 64, 48), new THREE.ShaderMaterial({ side: THREE.BackSide, transparent: true, depthWrite: false, vertexShader: 'varying vec3 vW, vP; void main(){ vW = normalize(mat3(modelMatrix) * normal); vP = (modelMatrix * vec4(position, 1.)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.); }', fragmentShader: 'varying vec3 vW, vP; void main(){ float r = abs(dot(vW, normalize(cameraPosition - vP))); gl_FragColor = vec4(vec3(.6, .88, 1.3), pow(smoothstep(0., .52, r), 2.4) * .75); }' })); this.group.add(halo);
    this.pins = PLACES.map(p => { const el = document.createElement('button'); el.className = 'pin'; el.innerHTML = '<i></i><span></span>'; el.lastChild.textContent = p.name; if (p.beef) { el.classList.add('beef'); el.lastChild.append(document.createElement('canvas')); } el.onclick = () => this.choose(p, true); layer.append(el); return { p, el, v: toVec(...(p.pin || [p.lat, p.lon])) }; });
    const el = document.createElement('div'); el.className = 'pin custom'; el.innerHTML = '<i></i>'; layer.append(el); this.custom = { el, v: null };
  }
  setMap(cv) { const t = new THREE.CanvasTexture(cv); t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.anisotropy = 8; this.map.value = t; }
  choose(p, turn) { this.selected = p; this.custom.v = PLACES.includes(p) ? null : toVec(p.lat, p.lon); for (const q of this.pins) q.el.classList.toggle('on', q.p === p); if (turn) { this.tl = this.tz > 1.5 ? p.lat : clamp(p.lat * 0.8, -60, 60); this.to = p.lon; } this.onPick(p); }
  blank() { const t = new THREE.DataTexture(new Uint8Array(4), 1, 1); t.needsUpdate = true; return t; }
  /** Degrees a drag of one pixel turns the globe: a little brisk from afar, and exactly under the finger up close. */
  drag(dx, dy) { const k = (1 + 1 / this.z) / (this.R || 357) / this.z / RAD, wide = THREE.MathUtils.lerp(1, Math.cos(this.lat * RAD), 1 - 1 / this.z); this.to -= dx * k / Math.max(0.2, wide); this.tl = clamp(this.tl + dy * k, -80, 80); this.touched = true; }
  /** Zoom by a factor, keeping whatever is (dx, dy) pixels from the middle where it is. */
  zoom(by, dx = 0, dy = 0) {
    const was = this.tz; this.tz = clamp(was * by, 1, MAX); this.touched = true; const R = this.R || 357, a = d => Math.asin(clamp(d / R / was, -0.9, 0.9)) - Math.asin(clamp(d / R / this.tz, -0.9, 0.9));
    this.tl = clamp(this.tl - a(dy) / RAD, -80, 80); this.to += a(dx) / RAD / Math.max(0.2, Math.cos(this.tl * RAD));
  }
  reset() { this.tz = this.z = 1; }
  /** Once the view settles, fetch a sharper picture of what is in it. */
  async #sharpen(w, h) {
    if (this.busy || !this.closeUp) return; const cos = Math.max(0.17, Math.cos(this.lat * RAD)), part = Math.min(1, Math.max(w, h) * 1.15 / (this.R * this.z * 2 * Math.PI * cos)), most = Math.min(w, h) < 600 ? 8 : 10, t = Math.min(11, Math.floor(Math.log2(most / part))); if (t < 4) return;
    const n = 2 ** t, span = Math.min(n, Math.ceil(part * n)), s = Math.sin(this.lat * RAD), mx = ((this.lon / 360 + 0.5) % 1 + 1) % 1, my = clamp(0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI), span / 2 / n, 1 - span / 2 / n), b = this.box.value;
    if (this.tile === t && Math.max(Math.abs(mx - b.x), Math.abs(my - b.y)) * n < 0.12 * span) return; this.busy = true;
    try {
      const img = await this.closeUp({ mx, my, z: t, span }), old = this.near.value, tex = new THREE.Texture(img); tex.flipY = false; tex.colorSpace = THREE.SRGBColorSpace; tex.generateMipmaps = false; tex.minFilter = tex.magFilter = THREE.LinearFilter; tex.needsUpdate = true; tex.onUpdate = () => { img.close(); tex.onUpdate = null; };
      const snap = v => (Math.round((v * n - span / 2) * 256) / 256 + span / 2) / n; this.near.value = tex; old.dispose(); b.set(snap(mx), snap(my), span / n, this.tile === undefined ? 0 : b.w); this.tile = t;
    } catch (e) { console.warn('globe', e.message); this.wait = performance.now() + 5000; }
    this.busy = false;
  }
  /** The marker or name under a point on the screen. Worked out here, not left to the buttons, because phones pull a tap towards any button close by. */
  under(x, y, touch) {
    const live = this.pins.filter(q => q.at), near = live.map(q => ({ q, d: Math.hypot(q.at[0] - x, q.at[1] - y) })).sort((a, b) => a.d - b.d)[0]; if (near?.d < (touch ? 13 : 9)) return near.q;
    return live.find(q => { const s = q.el.lastChild; if (s.style.visibility === 'hidden') return false; const r = s.getBoundingClientRect(); return x > r.left && x < r.right && y > r.top && y < r.bottom; });
  }
  hover(x, y) { const q = this.under(x, y); for (const p of this.pins) p.el.classList.toggle('near', p === q); return !!q; }
  tap(x, y, touch, ray) { const q = this.under(x, y, touch); if (q) this.choose(q.p, true); else this.click(ray); }
  click(ray) { const hit = ray.intersectObject(this.ball)[0]; if (!hit) return; const n = this.spin.worldToLocal(hit.point.clone()).normalize(), lat = Math.asin(n.y) * 180 / Math.PI, lon = Math.atan2(n.x, n.z) * 180 / Math.PI; if (Math.abs(lat) > 78) return; this.choose({ name: coordName(lat, lon), lat, lon, note: 'Somewhere only your flock knows' }, false); }
  /** Give each name a free side of its pin, or hide it until there is room. The chosen place goes first. */
  #labels(w) {
    const live = this.pins.filter(q => q.at).sort((a, b) => (b.p === this.selected) - (a.p === this.selected)), used = live.map(q => ({ q, x0: q.at[0] - 6, x1: q.at[0] + 6, y0: q.at[1] - 6, y1: q.at[1] + 6 }));
    for (const q of live) { const s = q.el.lastChild; q.wide ||= s.offsetWidth; const [x, y] = q.at, W = q.wide, spots = [[10, -11], [-10 - W, -11], [-W / 2, -29], [-W / 2, 8], [-8, 8]], order = [q.side ?? 0, 0, 1, 2, 3, 4];
      const side = order.find(i => { const [a, b] = spots[i], r = { x0: x + a, x1: x + a + W, y0: y + b + 2, y1: y + b + 20 }; if (r.x0 < 4 || r.x1 > w - 4 || used.some(u => u.q !== q && r.x0 < u.x1 && r.x1 > u.x0 && r.y0 < u.y1 && r.y1 > u.y0)) return false; used.push({ q, ...r }); return true; });
      if (side === q.side && q.set) continue; q.set = true; q.side = side; s.style.visibility = side === undefined ? 'hidden' : ''; if (side !== undefined) { s.style.left = spots[side][0] + 'px'; s.style.top = spots[side][1] + 'px'; } }
  }
  update(dt, cam, w, h) {
    if (!this.touched && !this.selected) this.to += dt * 4; const k = 1 - Math.exp(-dt * 9); this.z *= (this.tz / this.z) ** k; if (Math.abs(this.tz / this.z - 1) < 0.001) this.z = this.tz; let d = (this.to - this.lon) % 360; if (d > 180) d -= 360; if (d < -180) d += 360; this.lon += d * k; this.lat += (this.tl - this.lat) * k;
    this.spin.quaternion.setFromEuler(new THREE.Euler(this.lat * Math.PI / 180, -this.lon * Math.PI / 180, 0, 'XYZ')); this.group.updateMatrixWorld(true);
    const c = this.group.getWorldPosition(new THREE.Vector3()); this.R = h / 2 / Math.tan(cam.fov * RAD / 2) / (cam.position.length() - 1);
    const spread = 1 - Math.min(1, Math.log(this.z) / Math.log(10)); if (spread !== this.spread) { this.spread = spread; for (const q of this.pins) if (q.p.pin) q.v = toVec(q.p.lat, q.p.lon).lerp(toVec(...q.p.pin), spread).normalize(); } // pins nudged apart go home as you zoom in
    const moving = Math.abs(d) * this.z > 1.5 || Math.abs(this.tl - this.lat) * this.z > 1.5 || Math.abs(this.tz / this.z - 1) > 0.05; this.still = moving ? 0 : this.still + dt; if (this.z > 1.6 && this.still > 0.12 && performance.now() > (this.wait || 0)) this.#sharpen(w, h);
    if (this.tile !== undefined) this.box.value.w = Math.min(1, this.box.value.w + dt * 3);
    for (const q of [...this.pins, this.custom]) { if (!q.v) { q.el.style.display = 'none'; continue; } const p = this.spin.localToWorld(q.v.clone()), n = p.clone().sub(c).normalize(), face = n.dot(cam.position.clone().sub(p).normalize()); p.project(cam); q.el.style.display = face > 0.12 ? '' : 'none'; q.el.style.opacity = Math.min(1, (face - 0.12) * 5); q.el.style.transform = `translate(${(p.x * 0.5 + 0.5) * w}px, ${(0.5 - p.y * 0.5) * h}px)`; q.at = face > 0.12 ? [(p.x * 0.5 + 0.5) * w, (0.5 - p.y * 0.5) * h] : null; }
    this.#labels(w);
  }
}
