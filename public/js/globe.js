// The globe the first player spins to decide where the flock will fly.
import * as THREE from 'three';
import { AIR, AIR_GLSL } from './sky.js';
import { PLACES } from './places.js';

const toVec = (lat, lon, r = 1) => { const a = lat * Math.PI / 180, o = lon * Math.PI / 180; return new THREE.Vector3(Math.cos(a) * Math.sin(o) * r, Math.sin(a) * r, Math.cos(a) * Math.cos(o) * r); };
export const coordName = (lat, lon) => `${Math.abs(lat).toFixed(1)}° ${lat < 0 ? 'S' : 'N'}, ${Math.abs(lon).toFixed(1)}° ${lon < 0 ? 'W' : 'E'}`;

export class Globe {
  constructor(layer, onPick) {
    this.group = new THREE.Group(); this.spin = new THREE.Group(); this.group.add(this.spin); this.onPick = onPick; this.layer = layer; this.lat = 25; this.lon = -60; this.tl = 25; this.to = -60; this.selected = null;
    this.map = { value: new THREE.DataTexture(new Uint8Array([40, 70, 105, 255]), 1, 1) }; this.map.value.needsUpdate = true;
    this.ball = new THREE.Mesh(new THREE.SphereGeometry(1, 96, 64), new THREE.ShaderMaterial({ uniforms: { ...AIR, uMap: this.map },
      vertexShader: 'varying vec3 vL, vW, vP; void main(){ vL = position; vW = normalize(mat3(modelMatrix) * normal); vP = (modelMatrix * vec4(position, 1.)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.); }',
      fragmentShader: `varying vec3 vL, vW, vP; uniform sampler2D uMap; ${AIR_GLSL}
        void main(){ vec3 n = normalize(vL), V = normalize(cameraPosition - vP); float lat = asin(clamp(n.y, -.9962, .9962)), u = atan(n.x, n.z) / 6.2831853 + .5;
          float v = .5 - log((1. + sin(lat)) / (1. - sin(lat))) / 12.5663706; vec3 c = textureGrad(uMap, vec2(u, v), vec2(dFdx(n.x), 0.) * .16, vec2(0., dFdy(n.y)) * .16).rgb;
          float sea = smoothstep(.004, .014, c.b - c.g); float l = dot(c, vec3(.3, .55, .15)); c = max(mix(vec3(l), c, 1.25), 0.) * 2.0; c /= 1. + l * 1.6; c = c / (1. + c * .5); 
          c = mix(c, vec3(.03, .20, .36), sea * .75); if (abs(n.y) > .985) c = mix(c, vec3(.85, .9, .95), smoothstep(.985, .9962, abs(n.y)));
          vec3 L = normalize(vec3(-.45, .55, .75)); float d = max(dot(vW, L), 0.); vec3 col = c * (.28 + d * 1.5); vec3 H = normalize(L + V); col += sea * pow(max(dot(vW, H), 0.), 90.) * .28;
          float r = pow(1. - max(dot(vW, V), 0.), 2.6); col = mix(col, vec3(.45, .75, 1.2), r * .6); gl_FragColor = vec4(col, 1.); }` }));
    this.spin.add(this.ball);
    const halo = new THREE.Mesh(new THREE.SphereGeometry(1.14, 64, 48), new THREE.ShaderMaterial({ side: THREE.BackSide, transparent: true, depthWrite: false, vertexShader: 'varying vec3 vW, vP; void main(){ vW = normalize(mat3(modelMatrix) * normal); vP = (modelMatrix * vec4(position, 1.)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.); }', fragmentShader: 'varying vec3 vW, vP; void main(){ float r = abs(dot(vW, normalize(cameraPosition - vP))); gl_FragColor = vec4(vec3(.6, .88, 1.3), pow(smoothstep(0., .52, r), 2.4) * .75); }' })); this.group.add(halo);
    this.pins = PLACES.map(p => { const el = document.createElement('button'); el.className = 'pin'; el.innerHTML = '<i></i><span></span>'; el.lastChild.textContent = p.name; if (p.beef) { el.classList.add('beef'); el.lastChild.append(document.createElement('canvas')); } el.onclick = () => this.choose(p, true); layer.append(el); return { p, el, v: toVec(...(p.pin || [p.lat, p.lon]), 1.005) }; });
    const el = document.createElement('div'); el.className = 'pin custom'; el.innerHTML = '<i></i>'; layer.append(el); this.custom = { el, v: null };
  }
  setMap(cv) { const t = new THREE.CanvasTexture(cv); t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.anisotropy = 8; this.map.value = t; }
  choose(p, turn) { this.selected = p; this.custom.v = PLACES.includes(p) ? null : toVec(p.lat, p.lon, 1.005); for (const q of this.pins) q.el.classList.toggle('on', q.p === p); if (turn) { this.tl = THREE.MathUtils.clamp(p.lat * 0.8, -60, 60); this.to = p.lon; } this.onPick(p); }
  drag(dx, dy) { this.to -= dx * 0.28; this.tl = THREE.MathUtils.clamp(this.tl + dy * 0.28, -75, 75); this.touched = true; }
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
    if (!this.touched && !this.selected) this.to += dt * 4; const k = 1 - Math.exp(-dt * 6); let d = (this.to - this.lon) % 360; if (d > 180) d -= 360; if (d < -180) d += 360; this.lon += d * k; this.lat += (this.tl - this.lat) * k;
    this.spin.quaternion.setFromEuler(new THREE.Euler(this.lat * Math.PI / 180, -this.lon * Math.PI / 180, 0, 'XYZ')); this.group.updateMatrixWorld(true);
    const c = this.group.getWorldPosition(new THREE.Vector3());
    for (const q of [...this.pins, this.custom]) { if (!q.v) { q.el.style.display = 'none'; continue; } const p = this.spin.localToWorld(q.v.clone()), n = p.clone().sub(c).normalize(), face = n.dot(cam.position.clone().sub(p).normalize()); p.project(cam); q.el.style.display = face > 0.12 ? '' : 'none'; q.el.style.opacity = Math.min(1, (face - 0.12) * 5); q.el.style.transform = `translate(${(p.x * 0.5 + 0.5) * w}px, ${(0.5 - p.y * 0.5) * h}px)`; q.at = face > 0.12 ? [(p.x * 0.5 + 0.5) * w, (0.5 - p.y * 0.5) * h] : null; }
    this.#labels(w);
  }
}
