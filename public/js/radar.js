// A round map from above, turned so the way you are flying is up. It redraws only while it is open.
export const ZOOMS = [[3400, 0], [8000, 150], [18000, 400], [36000, 700]]; // world units from the middle to the rim, and the least a target must be worth to show
const TAU = Math.PI * 2, GOLD = '#ffc845';

export class Radar {
  constructor(canvas) { this.cv = canvas; this.c = canvas.getContext('2d'); this.on = false; this.at = 0; this.level = 1; this.reach = ZOOMS[1][0]; }
  /** Step out, and from the widest back to the closest. */
  zoom(by = 1) { this.level = (this.level + by + ZOOMS.length) % ZOOMS.length; this.at = 0; }
  /** `me` is the flyer. `birds` [{ pos, yaw, name, hex, mate }], `spots` [{ x, z, pts, by }], `finds` [{ x, z, hex }], `threats` [{ x, z }], `cages` [{ x, z, r }]: all in the coordinates of `world`. */
  draw(now, world, me, { birds, spots, finds, threats, cages }, gap = 32) {
    if (!this.on || now - this.at < gap) return; this.at = now; const cv = this.cv, c = this.c, css = cv.clientWidth, dpr = Math.min(2, devicePixelRatio || 1), n = Math.round(css * dpr); if (!n) return; if (cv.width !== n) cv.width = cv.height = n;
    const [far, least] = ZOOMS[this.level], step = Math.min(1, gap / 130), was = this.reach; this.reach = Math.abs(far / was - 1) < 0.004 ? far : was * (far / was) ** step; const R = css / 2, k = R / this.reach, x0 = me.pos.x, z0 = me.pos.z, cos = Math.cos(me.yaw), sin = Math.sin(me.yaw), at = (x, z) => { const a = (x - x0) * k, b = (z - z0) * k; return [a * cos - b * sin, a * sin + b * cos]; };
    c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, css, css); c.translate(R, R); c.save(); c.beginPath(); c.arc(0, 0, R, 0, TAU); c.clip(); c.fillStyle = '#17405f'; c.fillRect(-R, -R, css, css);
    c.save(); c.rotate(me.yaw); c.scale(k, k); c.translate(-x0, -z0); if (world.maps) for (const [img, w] of world.maps) c.drawImage(img, -w / 2, -w / 2, w, w); c.restore();
    c.fillStyle = 'rgb(9 28 50 / .12)'; c.fillRect(-R, -R, css, css); c.strokeStyle = 'rgb(255 255 255 / .22)'; c.lineWidth = 1; c.beginPath(); c.arc(0, 0, R / 2, 0, TAU); c.stroke();
    const dot = (x, y, r, hex, edge = 'rgb(10 28 50 / .85)') => { c.beginPath(); c.arc(x, y, r, 0, TAU); c.fillStyle = hex; c.fill(); if (edge) { c.strokeStyle = edge; c.lineWidth = 1; c.stroke(); } };
    for (const q of spots) { if (q.pts < least) continue; const [x, y] = at(q.x, q.z); if (Math.hypot(x, y) > R + 4) continue; c.globalAlpha = q.by ? 0.35 : 1; dot(x, y, q.pts >= 5000 ? 4.2 : q.pts >= 1000 ? 3.2 : q.pts >= 300 ? 2.3 : 1.6, q.by ? '#dfe6ee' : GOLD); } c.globalAlpha = 1;
    for (const q of cages) { const [x, y] = at(q.x, q.z); c.beginPath(); c.arc(x, y, Math.max(5, q.r * k), 0, TAU); c.strokeStyle = GOLD; c.lineWidth = 2; c.stroke(); }
    const rim = (x, y, r) => { const d = Math.hypot(x, y), m = R - r; return d > m ? [x / d * m, y / d * m, true] : [x, y, false]; };
    for (const q of finds) { const [x, y] = rim(...at(q.x, q.z), 6); dot(x, y, 4.2, q.hex, '#fff'); }
    for (const q of threats) { const [x, y] = rim(...at(q.x, q.z), 6); c.globalAlpha = 0.55 + 0.45 * Math.sin(now / 90); c.beginPath(); c.moveTo(x, y - 6); c.lineTo(x + 5.5, y + 4); c.lineTo(x - 5.5, y + 4); c.closePath(); c.fillStyle = '#ff4a2e'; c.fill(); c.globalAlpha = 1; }
    const wing = (x, y, a, s, hex) => { c.save(); c.translate(x, y); c.rotate(a); c.beginPath(); c.moveTo(0, -s); c.lineTo(s * 0.72, s * 0.8); c.lineTo(0, s * 0.4); c.lineTo(-s * 0.72, s * 0.8); c.closePath(); c.fillStyle = hex; c.strokeStyle = 'rgb(10 28 50 / .9)'; c.lineWidth = 1.2; c.fill(); c.stroke(); c.restore(); };
    c.font = '700 10px Figtree, system-ui, sans-serif'; c.textAlign = 'center'; c.lineJoin = 'round'; const used = [];
    for (const b of birds) { const [x, y, off] = rim(...at(b.pos.x, b.pos.z), 8); if (b.mate) { const [u, v] = at(x0, z0); c.strokeStyle = 'rgb(255 214 130 / .8)'; c.lineWidth = 1.5; c.beginPath(); c.moveTo(u, v); c.lineTo(x, y); c.stroke(); } wing(x, y, off ? Math.atan2(x, -y) : me.yaw - b.yaw, 6.5, b.hex); if (!off && css > 160 && Math.hypot(x, y) > 14 && !used.some(q => Math.hypot(q[0] - x, q[1] - y) < 16)) { used.push([x, y]); c.strokeStyle = 'rgb(10 28 50 / .85)'; c.lineWidth = 3; c.strokeText(b.name, x, y + 16); c.fillStyle = '#fff'; c.fillText(b.name, x, y + 16); } }
    wing(0, 0, 0, 8.5, '#fff'); c.font = '800 12px Figtree, system-ui, sans-serif'; c.textBaseline = 'middle'; c.strokeStyle = 'rgb(10 28 50 / .85)'; c.lineWidth = 3; const nx = sin * (R - 10), ny = -cos * (R - 10); c.strokeText('N', nx, ny); c.fillStyle = '#ff8f73'; c.fillText('N', nx, ny); c.textBaseline = 'alphabetic'; c.restore();
  }
}
