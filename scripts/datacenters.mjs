// Rebuilds data/datacenters.json: every data center OpenStreetMap knows about. Run: node scripts/datacenters.mjs [saved-overpass-answer.json]
import fs from 'node:fs';
const Q = '[out:json][timeout:50];(nwr["telecom"~"^data_cent(er|re)$"];nwr["building"~"^data_cent(er|re)$"];nwr["man_made"="data_center"];);out tags bb qt;';
const raw = process.argv[2] ? JSON.parse(fs.readFileSync(process.argv[2], 'utf8')) : await (await fetch('https://overpass-api.de/api/interpreter', { method: 'POST', headers: { 'User-Agent': 'TheFlockGame/1.0' }, body: new URLSearchParams({ data: Q }) })).json();
const all = raw.elements.map(e => {
  const t = e.tags || {}, b = e.bounds; if (t.building === 'construction' || ['construction', 'proposed', 'planned', 'abandoned', 'construction:telecom', 'construction:building', 'proposed:building', 'planned:building'].some(k => t[k])) return null;
  let name = (t['name:en'] || t.name || t['operator:en'] || t.operator || t.brand || '').trim(); if (/salle technique|local technique/i.test(name)) return null; // broadcasters' equipment rooms
  if (name.length > 44) name = name.slice(0, 43).trimEnd() + '…'; if (!name) name = 'Data center'; else if (!/data ?-?cent|データセンター|数据中心|數據中心|rechenzentrum|datacent|centre de données|supercomput/i.test(name)) name += ' data center';
  const lat = b ? (b.minlat + b.maxlat) / 2 : e.lat, lon = b ? (b.minlon + b.maxlon) / 2 : e.lon, m = 111320, half = b ? Math.min((b.maxlat - b.minlat) * m, (b.maxlon - b.minlon) * m * Math.cos(lat * Math.PI / 180)) / 2 : 0;
  return { id: 'dc-' + e.type[0] + e.id, name, lat, lon, half, b, rank: (t.building ? 0 : b ? 1 : 2) + (t.name ? 0 : 0.5) };
}).filter(Boolean).sort((a, b) => a.rank - b.rank || (a.id < b.id ? -1 : 1));
const grid = new Map(), kept = [], cell = v => Math.floor(v * 50), inside = (b, p) => b && p.lat > b.minlat && p.lat < b.maxlat && p.lon > b.minlon && p.lon < b.maxlon;
for (const d of all) { // one target per building: skip a pin on top of one, or a campus outline around several
  const i = cell(d.lat), j = cell(d.lon), near = []; for (let a = -1; a < 2; a++) for (let c = -1; c < 2; c++) near.push(...(grid.get(`${i + a},${j + c}`) || []));
  if (near.some(k => Math.hypot(k.lat - d.lat, (k.lon - d.lon) * Math.cos(d.lat * Math.PI / 180)) * 111320 < 40 || inside(k.b, d) || d.rank >= 1 && inside(d.b, k))) continue;
  kept.push(d); const key = `${i},${j}`; grid.has(key) ? grid.get(key).push(d) : grid.set(key, [d]);
}
fs.writeFileSync(new URL('../data/datacenters.json', import.meta.url), '[\n' + kept.map(d => JSON.stringify([d.id, d.name, +d.lat.toFixed(5), +d.lon.toFixed(5), Math.round(d.half)])).join(',\n') + '\n]\n');
console.log(raw.elements.length, 'mapped,', kept.length, 'kept');
