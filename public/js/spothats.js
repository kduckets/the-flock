// Whoever claims a spot leaves their hat on it.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { buildHat } from './hats.js';

const FAR = 1700, BIG = 5, SMALL = 2.6, cache = new Map(); // sizes in world units: on a landmark, and anywhere else
/** One mesh per material, however many pieces the hat is made of. */
function model(id, color) {
  const key = id + color; if (cache.has(key)) return cache.get(key); const src = buildHat(id, color), by = new Map(), box = new THREE.Box3(); src.updateMatrixWorld(true);
  src.traverse(o => { if (!o.isMesh) return; let g = o.geometry.clone().applyMatrix4(o.matrixWorld); if (g.index) g = g.toNonIndexed(); if (!g.attributes.normal) g.computeVertexNormals(); for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k); g.morphAttributes = {}; const m = Array.isArray(o.material) ? o.material[0] : o.material; by.has(m) ? by.get(m).push(g) : by.set(m, [g]); });
  const parts = [...by].map(([m, gs]) => ({ m, g: mergeGeometries(gs) })); for (const p of parts) { p.g.computeBoundingBox(); box.union(p.g.boundingBox); } const made = { parts, low: parts.length ? box.min.y : 0, high: parts.length ? box.max.y : 0 }; cache.set(key, made); return made;
}

export class SpotHats {
  constructor(scene, most = 40) { Object.assign(this, { scene, most }); this.list = []; this.t = 0; }
  set(list) { for (const h of this.list) this.#hide(h); this.list = (list || []).map(h => ({ ...h, age: 9 })); this.t = 0; }
  add(h) { if (h) { this.list.push({ ...h, age: 0 }); this.t = 0; } }
  #hide(h) { if (h.root) this.scene.remove(h.root); h.root = null; }
  /** `marks` knows where each landmark really is, so its hat goes on top of it and not where the splat ran off to. */
  update(dt, world, pos, marks) {
    const o = world.off; if ((this.t -= dt) <= 0 || this.world !== world) { this.t = 1.2; this.world = world;
      for (const h of this.list) { const l = h.mark && marks?.get(h.mark); h.X = l ? l.x : h.x; h.Z = l ? l.z : h.z; h.d = Math.hypot(h.X - o.x - pos.x, h.Z - o.z - pos.z); }
      const near = new Set(this.list.filter(h => h.d < FAR).sort((a, b) => a.d - b.d).slice(0, this.most));
      for (const h of this.list) { if (!near.has(h)) { this.#hide(h); continue; } this.#place(h, world); const l = h.mark && marks?.get(h.mark); if (l) l.top = h.py + model(h.hat, h.color).high * h.s + 2; }
    }
    for (const h of this.list) if (h.root) { h.age += dt; const k = Math.min(1, h.age / 0.7), e = 1 - (1 - k) ** 3; h.root.position.set(h.px - o.x, h.py + (1 - e) * 14, h.pz - o.z); h.root.scale.setScalar(h.s * Math.max(0.01, e)); }
  }
  #place(h, w) { // buildings arrive after the land does, so this is looked at again now and then
    const o = w.off, top = (x, z) => Math.max(w.surface(x - o.x, z - o.z), w.deck ? w.deck(x - o.x, z - o.z) : -1e9); let y = top(h.X, h.Z), x = h.X, z = h.Z; if (h.mark) for (let i = -3; i <= 3; i++) for (let j = -3; j <= 3; j++) { const q = top(h.X + i * 2, h.Z + j * 2); if (q > y + 0.5) { y = q; x = h.X + i * 2; z = h.Z + j * 2; } }
    const m = model(h.hat, h.color); h.s = h.mark ? BIG : SMALL; h.px = x; h.pz = z; h.py = y - (m.low + 0.12) * h.s;
    if (!h.root) { h.root = new THREE.Group(); for (const p of m.parts) h.root.add(new THREE.Mesh(p.g, p.m)); h.root.rotation.y = (h.x * 0.37 + h.z * 0.53) % 6.28; this.scene.add(h.root); }
  }
  dispose() { for (const h of this.list) this.#hide(h); this.list = []; }
}
