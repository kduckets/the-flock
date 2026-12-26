// Loads real elevation and satellite tiles around a point and turns them into a flyable heightfield.
import * as THREE from 'three';

import { INNER, mapZoom, metres, toMerc, latOf } from './geo.js';
import { OUTER, N0, N1, mosaic } from './mapdata.js';

export { INNER, OUTER };
const PHONE = matchMedia('(pointer: coarse)').matches;
const clamp01 = v => v < 0 ? 0 : v > 1 ? 1 : v;

let worker, jobs = new Map(), nextJob = 0;
function ask(job, args, tick) {
  if (!worker) { worker = new Worker(new URL('./mapworker.js', import.meta.url), { type: 'module' }); worker.onmessage = ({ data: m }) => { const j = jobs.get(m.id); if (m.tick) return j.tick?.(); jobs.delete(m.id); m.err ? j.no(new Error(m.err)) : j.ok(m.r); }; worker.onerror = e => { for (const j of jobs.values()) j.no(new Error(e.message || 'Map worker failed')); jobs.clear(); worker = null; }; }
  return new Promise((ok, no) => { const id = nextJob++; jobs.set(id, { ok, no, tick }); worker.postMessage({ id, job, args }); });
}


const dataTex = (data, n, format, type, filter) => {
  const t = new THREE.DataTexture(data, n, n, format, type);
  t.minFilter = t.magFilter = filter; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  if (filter === THREE.LinearFilter) { t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 4; }
  t.needsUpdate = true; return t;
};
const photoTex = cv => {
  const t = new THREE.Texture(cv); t.needsUpdate = true; t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; return t;
};

const frameGone = () => new Promise(r => { requestAnimationFrame(r); setTimeout(r, 60); });
/** Hand a big photo to the graphics card a strip per frame, so flying never waits for it. */
async function feed(renderer, strips, gone = () => false) {
  const n = strips[0].width, t = new THREE.DataTexture(null, n, n); t.source.dataReady = false; t.colorSpace = THREE.SRGBColorSpace; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.needsUpdate = true; renderer.initTexture(t); t.generateMipmaps = false;
  let y = 0; for (const bit of strips) { await frameGone(); if (gone()) { t.dispose(); return null; } const s = new THREE.Texture(bit); s.flipY = false; s.colorSpace = THREE.SRGBColorSpace; t.generateMipmaps = y + bit.height >= n; renderer.copyTextureToTexture(s, t, null, new THREE.Vector2(0, y)); s.dispose(); y += bit.height; }
  await frameGone(); return t;
}
/** Heights and surface types, a few rows per frame. */
async function feedData(renderer, whole) {
  const { data, width: n } = whole.image, size = data.length / n, rows = n / 16, mips = whole.generateMipmaps, t = whole.clone(); t.source = new THREE.TextureSource({ data: null, width: n, height: n }); t.source.dataReady = false; t.generateMipmaps = false; t.needsUpdate = true; renderer.initTexture(t);
  for (let y = 0; y < n; y += rows) { await frameGone(); const s = new THREE.DataTexture(data.subarray(y * size, (y + rows) * size), n, rows, whole.format, whole.type); t.generateMipmaps = mips && y + rows >= n; renderer.copyTextureToTexture(s, t, null, new THREE.Vector2(0, y)); s.dispose(); }
  return t;
}
const join = strips => { const n = strips[0].width, c = new OffscreenCanvas(n, n), g = c.getContext('2d'); let y = 0; for (const b of strips) { g.drawImage(b, 0, y); y += b.height; } return c.transferToImageBitmap(); }, close = strips => { for (const b of strips) b.close(); };

/** Load the land around `off`, a whole number of tiles from where the flock first set off. */
export async function loadWorld(place, onProgress, off = { x: 0, z: 0 }, cut = false) { // `cut`: photos come in strips, for `warm` to hand over while flying
  const { mx, my } = toMerc(place, off.x, off.z), z = place.z ?? mapZoom(place.lat), lat = latOf(my), where = { mx, my, z }, far = PHONE ? N1 : N1 * 2; // phones keep a lighter horizon
  let done = 0; const { a, b, k, top, p0, p1, m0, m1 } = await ask('map', { ...where, mpu: metres(place.lat, z), k: place.k, cut, far }, () => onProgress?.(Math.min(1, ++done / (180 + 2 * (far / 256) ** 2))));
  const lin = (h, n, ext, x, zz) => {
    const u = (x / ext + 0.5) * n - 0.5, v = (zz / ext + 0.5) * n - 0.5;
    const x0 = Math.min(n - 2, Math.max(0, Math.floor(u))), y0 = Math.min(n - 2, Math.max(0, Math.floor(v)));
    const fx = clamp01(u - x0), fy = clamp01(v - y0), i = y0 * n + x0;
    return (h[i] * (1 - fx) + h[i + 1] * fx) * (1 - fy) + (h[i + n] * (1 - fx) + h[i + n + 1] * fx) * fy;
  };
  const edge0 = INNER * 0.455, edge1 = INNER * 0.495;
  const ground = (x, zz) => {
    const m = Math.max(Math.abs(x), Math.abs(zz));
    if (m >= edge1) return lin(b.out, far, OUTER, x, zz);
    const hi0 = lin(a.out, N0, INNER, x, zz);
    if (m <= edge0) return hi0;
    let t = (m - edge0) / (edge1 - edge0); t = t * t * (3 - 2 * t);
    return hi0 * (1 - t) + lin(b.out, far, OUTER, x, zz) * t;
  };

  const uniforms = {
    uH0: { value: dataTex(a.out, N0, THREE.RedFormat, THREE.FloatType, THREE.NearestFilter) },
    uH1: { value: dataTex(b.out, far, THREE.RedFormat, THREE.FloatType, THREE.NearestFilter) },
    uS0: { value: dataTex(a.surf, N0, THREE.RGBAFormat, THREE.UnsignedByteType, THREE.LinearFilter) },
    uS1: { value: dataTex(b.surf, far, THREE.RGBAFormat, THREE.UnsignedByteType, THREE.LinearFilter) },
    uP0: { value: cut ? null : photoTex(p0) }, uP1: { value: cut ? null : photoTex(p1) },
    uOff: { value: new THREE.Vector2(((off.x % 7680) + 7680) % 7680, ((off.z % 7680) + 7680) % 7680) }, // keeps every tree where it was when the map moves
    uLit: { value: null }, uGlade: { value: new THREE.Vector3() }, // x, z and radius of a clearing with no trees
  };

  const sea = a.sea + b.sea > 0.0005 ? 0 : -1e9, land = (x, zz) => Math.max(ground(x, zz), sea);
  return {
    place, uniforms, maps: [[m1, OUTER], [m0, INNER]], ground, land, roof: null, deck: null, hasSea: a.sea + b.sea > 0.0005, kind(x, zz) { // rough surface type, for scoring
      if (ground(x, zz) < 0) return 'sea'; const i = (Math.min(N0 - 1, Math.max(0, Math.round((zz / INNER + 0.5) * N0))) * N0 + Math.min(N0 - 1, Math.max(0, Math.round((x / INNER + 0.5) * N0)))) * 4;
      if (a.surf[i + 2]) return 'lake'; if (a.surf[i + 3] > 90) return 'wood'; return a.snow[i / 4] ? 'snow' : Math.hypot(a.surf[i] - 127.5, a.surf[i + 1] - 127.5) > 55 ? 'rock' : 'land';
    }, k, top, off, lat, z,
    /** The highest thing here: land, water or a roof. */
    surface(x, zz) { const h = land(x, zz); return this.roof ? Math.max(h, this.roof(x, zz)) : h; },
    /** The land far beyond the edge of the world, for the radar only. */
    async widen() { if (this.wide) return; this.wide = true; try { const m = await ask('wide', where); if (this.gone) m.close(); else this.maps.unshift([m, OUTER * 4]); } catch (e) { console.warn('radar', e.message); } },
    /** Swap in sharper satellite imagery once the player is already flying. */
    async sharpen(renderer) {
      try { const old = uniforms.uP0.value, img = await ask('sharp', where); let t; if (!this.gone) try { t = await feed(renderer, img, () => this.gone); } catch { t = photoTex(join(img)); } close(img); if (!t) return; if (this.gone) return t.dispose(); uniforms.uP0.value = t; this.sharp = true; old.dispose(); old.image?.close?.(); } catch (e) { console.warn('photo', e.message); }
    },
    /** Hand the new textures to the graphics card one per frame, so the switch itself is instant. */
    async warm(renderer) { for (const [k, img] of [['uP0', p0], ['uP1', p1]]) { try { uniforms[k].value = await feed(renderer, img); } catch { renderer.initTexture(uniforms[k].value = photoTex(join(img))); } close(img); } for (const u of Object.values(uniforms)) if (u.value?.isDataTexture && u !== uniforms.uP0 && u !== uniforms.uP1) { try { u.value = await feedData(renderer, u.value); } catch (e) { console.warn('heights', e.message); renderer.initTexture(u.value); await frameGone(); } } },
    dispose() { this.gone = true; for (const [m] of this.maps.splice(0)) m.close(); for (const u of Object.values(uniforms)) { u.value?.dispose?.(); u.value?.image?.close?.(); if (u !== uniforms.uLit && u.value?.isTexture) u.value.source.data = null; } }, // the pictures and heights are large: let go of them now
  };
}

export const WORLD_GLSL = /* glsl */`
  precision highp sampler2D;
  uniform sampler2D uH0, uH1, uS0, uS1, uP0, uP1, uLit;
  const float INNER = ${INNER}.0, OUTER = ${OUTER}.0;
  float texH(sampler2D t, vec2 uv) {
    int n = textureSize(t, 0).x;
    vec2 p = uv * float(n) - 0.5; vec2 f = clamp(p - floor(p), 0.0, 1.0);
    ivec2 i = clamp(ivec2(floor(p)), ivec2(0), ivec2(n - 2));
    return mix(mix(texelFetch(t, i, 0).r, texelFetch(t, i + ivec2(1, 0), 0).r, f.x),
               mix(texelFetch(t, i + ivec2(0, 1), 0).r, texelFetch(t, i + ivec2(1, 1), 0).r, f.x), f.y);
  }
  float outerMix(vec2 p) { vec2 a = abs(p); return smoothstep(INNER * 0.455, INNER * 0.495, max(a.x, a.y)); }
  float groundH(vec2 p) {
    float m = outerMix(p);
    float a = m < 1.0 ? texH(uH0, p / INNER + 0.5) : 0.0;
    float b = m > 0.0 ? texH(uH1, p / OUTER + 0.5) : 0.0;
    return mix(a, b, m);
  }
`;

/** A map of the whole planet for the destination globe. */
export const globeCloseUp = args => ask('globe', args);
export const worldMap = () => mosaic('photo', 3, 0.5, 0.5, 8, 2048);
