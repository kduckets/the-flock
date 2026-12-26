// Nothing new should ever freeze the picture. Shaders are built in the background before the thing that needs them is shown,
// and once built they are kept: three.js would throw one away with its last user, and stall again the next time.
import * as THREE from 'three';

const kept = new Set(), dispose = THREE.Material.prototype.dispose;
THREE.ShaderMaterial.prototype.dispose = function () { const k = this.vertexShader + this.fragmentShader; if (!this.built || kept.has(k)) return dispose.call(this); kept.add(k); }; // the first of each kind stays, and holds the place

export class Shaders {
  constructor(renderer, target) { Object.assign(this, { renderer, target }); this.seen = new WeakSet(); this.waiting = []; this.count = 0; }
  /** Call before drawing. `now` in ms. The very first picture of a scene is not held back. */
  prime(scene, camera, now) {
    const r = this.renderer, first = this.scene !== scene, fresh = []; this.scene = scene; if (first) this.free();
    if (this.waiting.length) this.waiting = this.waiting.filter(w => { if (!w.p.every(p => p.isReady()) && now - w.at < 2500) return true; w.o.layers.mask = w.mask; return false; });
    const stack = [scene]; while (stack.length) { const o = stack.pop(); for (const c of o.children) stack.push(c); if (this.seen.has(o)) continue; this.seen.add(o); if (o.material && (o.isMesh || o.isPoints || o.isLine || o.isSprite)) fresh.push(o); }
    if (!fresh.length) return; const was = r.getRenderTarget(); r.setRenderTarget(this.target); r.compile({ traverse: f => fresh.forEach(f), traverseVisible() {} }, camera, scene); r.setRenderTarget(was);
    for (const o of fresh) for (const m of [o.material].flat()) m.built = true;
    const all = r.info.programs; for (const p of all) if (!p.kept) { p.kept = true; p.usedTimes++; }
    if (!first) for (const o of fresh) for (const m of [o.material].flat()) { const p = [...r.properties.get(m).programs?.values() || []]; if (!p.every(q => q.isReady())) { this.waiting.push({ o, p, at: now, mask: o.layers.mask }); o.layers.mask = 0; break; } }
  }
  free() { for (const w of this.waiting) w.o.layers.mask = w.mask; this.waiting = []; }
}
