// Works out what is really at a point on the map. Landmarks come from Wikidata, everything else from OpenStreetMap.
import { PLACES } from '../public/js/places.js';
import { promises as fs, readFileSync } from 'node:fs';
import path from 'node:path';
import { VectorTile } from '@mapbox/vector-tile';
import { PbfReader } from 'pbf';
import { toWorld, toMerc, toEarth, metres, mapZoom, mercX, mercY } from '../public/js/geo.js';
import { MODELS, LOCALS, apart, santaSpot } from '../public/js/citylist.js';
import { famePoints, ease, THINGS, CHAINS, GROUND, FUNNY, FUNNY_CHANCE, UNIQUE_BONUS, landmarkReach, thingReach, DATA_CENTER, PEAK } from '../public/js/scoring.js';

const UA = { 'User-Agent': 'TheFlockGame/1.0 (multiplayer browser game with server-side cache)' };
const YES = /statue|sculpture|monument|building|skyscraper|tower|bridge|church|cathedral|basilica|chapel|mosque|temple|synagogue|abbey|monastery|museum|castle|fort|palace|stadium|arena|ballpark|lighthouse|windmill|volcano|mountain|summit|peak|butte|canyon|island|lake|glacier|waterfall|fjord|beach|cave|park|zoo|garden|aquarium|amusement|airport|aerodrome|railway station|metro station|dam|ruins|archaeological|square|hotel|library|opera|theat|shipwreck|observatory|trail|aerial tram|cable car|pier|market|lodge|cabin|landform|plateau|valley|tree|roller coaster|ferris|fountain|gate|arch|tunnel|house|villa|mansion|racetrack|circuit|museum ship|studio|power station|prison|rock formation|viewpoint/i;
const NO = /\b(city|town|village|borough|municipality|settlement|unincorporated|census|commune|parish|county|province|region|district of|quarter|neighbou?rhood|locality|diocese|archdiocese|company|business|network|television|radio|battle|conflict|protest|riot|eruption|earthquake|attack|disaster|crash|event|tournament|language|team|club|genre|destroyed|former|demolished|school|university|college|hospital|mountain range|river|road|street|cemetery|biosphere|national park|sea)\b/i;
const SOMBRE = /\.com\b|porn|\bprison\b|san quentin|rehabilitation center|\boperation\b|\boperação\b|\braid\b|\bcrimes?\b|shootout|shooting|killing|murder|assassinat|bombing|terror|hostage|lynching|execution|slave|internment|crash of|disaster|famine|tomb of the unknown|memorial|holocaust|genocide|massacre|concentration camp|9\/11|september 11|world trade center|victims|cemetery|graveyard|burial|hiroshima|auschwitz/i; // not a joke to be made
const BIG = /mountain|volcano|summit|peak|canyon|island|lake|glacier|park|airport|aerodrome|beach|plateau|valley|fjord/i;

const HOME = 5000, CELL = 6000; // the area around the starting point, and the squares beyond it

// Real data centers, sorted into one-degree squares so only nearby ones are ever looked at. scripts/datacenters.mjs refreshes the list.
const CENTERS = new Map(); try { for (const d of JSON.parse(readFileSync(new URL('../data/datacenters.json', import.meta.url), 'utf8'))) { const k = Math.floor(d[2]) + ',' + Math.floor(d[3]); CENTERS.has(k) ? CENTERS.get(k).push(d) : CENTERS.set(k, [d]); } } catch (e) { console.warn('data centers', e.message); }
/** Data centers within `half` units of (x, z). Anywhere on the building counts. */
function centers(place, x = 0, z = 0, half = 5000) {
  const { lat, lon } = toEarth(place, x, z), a = Math.floor(lat), o = Math.floor(lon), mpu = metres(place.lat, place.z), out = [];
  for (let i = a - 1; i <= a + 1; i++) for (let j = o - 1; j <= o + 1; j++) for (const [id, name, la, lo, size] of CENTERS.get(i + ',' + ((j + 540) % 360 - 180)) || []) { const p = toWorld(place, la, lo); if (Math.max(Math.abs(p.x - x), Math.abs(p.z - z)) <= half) out.push({ id, name, x: p.x, z: p.z, links: 0, type: 'data center', unique: false, pts: DATA_CENTER, r: Math.max(landmarkReach(DATA_CENTER), Math.min(70, size * 0.9 / mpu)) }); }
  return out;
}
// The highest peak of every country, state and province we know of, in the same squares. scripts/peaks.mjs refreshes the list.
const PEAKS = new Map(), SUMMITS = new Set(); try { for (const p of JSON.parse(readFileSync(new URL('../data/peaks.json', import.meta.url), 'utf8'))) { const k = Math.floor(p[2]) + ',' + Math.floor(p[3]); SUMMITS.add(p[0]); PEAKS.has(k) ? PEAKS.get(k).push(p) : PEAKS.set(k, [p]); } } catch (e) { console.warn('peaks', e.message); }
// How high they are, in feet, along with every other mountain in the landmarks that ship with the game.
let HEIGHTS = {}; try { HEIGHTS = JSON.parse(readFileSync(new URL('../data/heights.json', import.meta.url), 'utf8')); } catch (e) { console.warn('heights', e.message); }
const UP = /(^|\|)(mountain|summit|peak|butte|mesa|granite dome|dome|mountain ridge|rock formation|rock|inselberg|monolith|[a-z ]*volcano)(\||$)|^hill(\||$)/i;
/** Flags within `half` units of (x, z). */
function peaks(place, x = 0, z = 0, half = 5000) {
  const { lat, lon } = toEarth(place, x, z), a = Math.floor(lat), o = Math.floor(lon), wide = lat > 65 || lat < -65 ? 3 : 1, out = [];
  for (let i = a - 1; i <= a + 1; i++) for (let j = o - wide; j <= o + wide; j++) for (const [id, name, la, lo, of, country] of PEAKS.get(i + ',' + ((j + 540) % 360 - 180)) || []) { const p = toWorld(place, la, lo), pts = country === 1 ? PEAK.country : PEAK.state; if (Math.max(Math.abs(p.x - x), Math.abs(p.z - z)) <= half) out.push({ id, name, x: p.x, z: p.z, links: 0, type: (country === 2 ? 'one of the highest peaks in ' : 'the highest peak in ') + of, unique: false, pts, big: true, flag: true, feet: HEIGHTS[id], r: landmarkReach(pts, true) }); }
  return out;
}
const locals = place => LOCALS.map(l => l.id === 'local-santa' ? { ...l, ...santaSpot(place.start) } : l).map(({ id, name, type, pts, lat, lon, big, secret, shy, reach = 0 }) => { const { x, z } = toWorld(place, lat, lon); return { id, name, x, z, links: 0, type, unique: true, pts, big, secret, shy, r: Math.max(landmarkReach(pts, big), reach) }; });
export function pickLandmarks(place, rows) {
  const byId = new Map();
  for (const [id, name, lon, lat, links, types, high] of rows) {
    const near = toWorld(place, lat, lon), model = MODELS.find(m => { if (!m.landmark?.test(name) || /station|metro|exhibition|visitor|school|street/i.test(name) || /(metro|underground|railway) station/i.test(types)) return false; const p = toWorld(place, m.lat, m.lon); return Math.hypot(p.x - near.x, p.z - near.z) < 100; });
    if (byId.has(id) || /^Q\d+$/.test(name) || !model && (!YES.test(types) || NO.test(types.replace(/ancient city/gi, 'ruins')) || SOMBRE.test(name + ' ' + types))) continue;
    const { x, z } = model ? toWorld(place, model.lat, model.lon) : near; if (Math.max(Math.abs(x), Math.abs(z)) > 5000) continue;
    byId.set(id, { id, name: model?.name || name, x, z, links, type: types.split('|')[0], big: BIG.test(types), model, feet: UP.test(types) && (HEIGHTS[id] || (high > 30 ? Math.round(high * 3.28084) : 0)) || undefined, ...(model?.half ? { az: model.az, half: model.half / metres(place.lat, place.z) } : {}) });
  }
  const all = [...byId.values()].sort((a, b) => b.links - a.links), count = {}; for (const l of all) count[l.type] = (count[l.type] || 0) + 1;
  const kept = [...locals(place).filter(l => Math.max(Math.abs(l.x), Math.abs(l.z)) <= 5000), ...centers(place), ...peaks(place)], room = kept.length + 90;
  for (const l of all) {
    if (SUMMITS.has(l.id) || !l.model && l.big && kept.some(k => k.flag && Math.hypot(k.x - l.x, k.z - l.z) < 60)) continue; // the flag stands for it
    if (!l.model && kept.some(k => Math.hypot(k.x - l.x, k.z - l.z) < (/^phish/.test(k.id) ? 50 : /^act-/.test(k.id) ? 34 : 22))) continue; // one target per spot
    l.unique = count[l.type] === 1; l.pts = Math.round(ease(famePoints(l.links) * (l.unique ? UNIQUE_BONUS : 1)) / 10) * 10; const solid = l.model || MODELS.find(m => { if (!m.base && !m.reach) return false; const p = toWorld(place, m.lat, m.lon); return Math.hypot(p.x - l.x, p.z - l.z) < 14; }), wide = solid?.reach || solid?.base / 2 || 0; l.r = Math.max(landmarkReach(l.pts, l.big && !solid), wide / metres(place.lat, place.z)); // anywhere on a wide landmark is a hit
    kept.push(l); if (kept.length >= room) break;
  }
  return kept;
}

async function askWikidata(place, km, min) {
  const q = `SELECT ?i ?iLabel ?c ?s (GROUP_CONCAT(DISTINCT ?tl;separator="|") AS ?t) (MAX(?e) AS ?h) WHERE { SERVICE wikibase:around { ?i wdt:P625 ?c. bd:serviceParam wikibase:center "Point(${place.lon} ${place.lat})"^^geo:wktLiteral; wikibase:radius "${km}". } ?i wikibase:sitelinks ?s. FILTER(?s >= ${min}) ?i wdt:P31 ?ty. ?ty rdfs:label ?tl. FILTER(LANG(?tl)="en") OPTIONAL { ?i p:P2044/psn:P2044/wikibase:quantityAmount ?e } SERVICE wikibase:label { bd:serviceParam wikibase:language "en,mul,es,fr,de,it,pt,no,nl,sv,pl". } } GROUP BY ?i ?iLabel ?c ?s ORDER BY DESC(?s) LIMIT 400`;
  const r = await fetch('https://query.wikidata.org/sparql?format=json&query=' + encodeURIComponent(q), { headers: UA, signal: AbortSignal.timeout(55000) });
  if (!r.ok) throw new Error(`Wikidata ${r.status}`);
  return (await r.json()).results.bindings.map(b => { const [lon, lat] = b.c.value.match(/-?[\d.]+/g).map(Number); return [b.i.value.split('/').pop(), b.iLabel.value, lon, lat, Number(b.s.value), b.t.value, ...(b.h ? [Math.round(Number(b.h.value))] : [])]; });
}

export class Targets {
  constructor({ bundled, cache }) { this.bundled = bundled; this.cache = cache; this.areas = new Map(); this.tiles = new Map(); }
  /** The squares of map whose landmarks matter within `r` of a point. Around the start that is just the home area. */
  squares(x, z, r = 0) {
    const out = new Map(); for (const a of [x - r, x + r]) for (const b of [z - r, z + r]) { const home = Math.max(Math.abs(a), Math.abs(b)) <= HOME, i = home ? 0 : Math.round(a / CELL), j = home ? 0 : Math.round(b / CELL); out.set(i + ',' + j, [i, j]); }
    return [...out.values()];
  }
  /** Landmarks in one square, in the flock's coordinates. */
  async square(place, [i, j]) {
    if (!i && !j) return this.landmarks(place);
    const c = toEarth(place, i * CELL, j * CELL); if (Math.abs(c.lat) > 84) return []; const half = CELL / 2;
    return (await this.landmarks({ ...c, z: place.z ?? mapZoom(place.lat), start: place.start })).filter(l => Math.max(Math.abs(l.x), Math.abs(l.z)) <= half).map(l => ({ ...l, x: l.x + i * CELL, z: l.z + j * CELL })).filter(l => Math.max(Math.abs(l.x), Math.abs(l.z)) > HOME);
  }
  /** The town whose borders this point is really inside, or null. One lookup a second at most, as the map service asks. */
  async inside(place, x, z) {
    const { lat, lon } = toEarth(place, x, z), key = Math.round(lat * 250) + ',' + Math.round(lon * 250); this.borders ||= new Map(); if (this.borders.has(key)) return this.borders.get(key);
    const now = Date.now(), at = Math.max(now, (this.nextAsk || 0)); if (now < (this.bordersDown || 0)) throw new Error('Borders are down'); if (at - now > 4000) throw new Error('Too many lookups'); this.nextAsk = at + 1100; if (at > now) await new Promise(r => setTimeout(r, at - now));
    const down = e => { this.bordersDown = Date.now() + 60000; throw e; }, r = await fetch(`https://nominatim.openstreetmap.org/reverse?lat=${lat.toFixed(4)}&lon=${lon.toFixed(4)}&zoom=10&format=json&accept-language=en`, { headers: UA, signal: AbortSignal.timeout(4000) }).catch(down); if (!r.ok) down(new Error(`Borders ${r.status}`)); // when the service is out, leave it alone for a minute
    const a = (await r.json()).address || {}, name = a.city || a.town || a.village || null; if (this.borders.size > 3000) this.borders.delete(this.borders.keys().next().value); this.borders.set(key, name && String(name).slice(0, 48)); return this.borders.get(key);
  }
  /** The nearest town on the map tiles, for when there is no border to go by: its name when over it, "Near" it when not, null when there is none for miles. */
  async town(place, x, z) { return await this.#nearest(place, x, z, 11, 6000).catch(() => null) || this.#nearest(place, x, z, 9, 120000); } // close by, where small towns are drawn too, then further out
  async #nearest(place, x, z, zoom, most) {
    const { mx, my } = toMerc(place, x, z), n = 2 ** zoom, tx = Math.floor(mx * n), ty = Math.floor(my * n), size = 40075016.7 * Math.cos(toEarth(place, x, z).lat * Math.PI / 180) / n, jobs = []; let best = null;
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) if (ty + j >= 0 && ty + j < n) jobs.push(this.#tile((((tx + i) % n) + n) % n, ty + j, zoom).then(t => [t?.layers.place, i, j]));
    const got = (await Promise.allSettled(jobs)).filter(r => r.status === 'fulfilled').map(r => r.value); if (!got.length) throw new Error('No map tiles');
    for (const p of PLACES) if (p.town) { const d = Math.hypot(mercX(p.lon) - mx, mercY(p.lat) - my) * n * size / 1.1; if (!best || d < best.d) best = { d, name: p.name, over: 4000 }; } // the map leaves some of our own towns out
    for (const [l, i, j] of got) for (let q = 0; q < (l?.length || 0); q++) {
      const f = l.feature(q), w = { city: 1.3, town: 1.1, village: 1 }[f.properties.class], name = f.properties['name:en'] || f.properties['name:latin'] || f.properties.name; if (!w || !name) continue; const g = f.loadGeometry()[0]?.[0]; if (!g) continue;
      const d = Math.hypot(tx + i + g.x / l.extent - mx * n, ty + j + g.y / l.extent - my * n) * size / w; if (!best || d < best.d) best = { d, name: String(name).slice(0, 48), over: f.properties.class === 'city' ? 8000 : 4000 }; // metres, with bigger places reaching further
    }
    return best && best.d < most ? (best.d < best.over ? '' : 'Near ') + best.name : null;
  }
  /** Landmarks around a destination. Popular places ship with the game; the rest are looked up once. */
  landmarks(place) {
    const file = `${place.lat.toFixed(2)}_${place.lon.toFixed(2)}`, key = `${place.lat.toFixed(4)}_${place.lon.toFixed(4)}_${place.z ?? ''}${place.lat > 79 ? '_' + santaSpot(place.start).lon + santaSpot(place.start).lat : ''}`; let job = this.areas.get(key);
    if (!job) {
      job = (async () => {
        for (const dir of [this.bundled, path.join(this.cache, 'landmarks')]) { try { return pickLandmarks(place, JSON.parse(await fs.readFile(path.join(dir, file + '.json'), 'utf8'))); } catch {} }
        const km = Math.min(45, 5000 * metres(place.lat, place.z) / 1000 * 1.1);
        const rows = await (this.line = (this.line || Promise.resolve()).catch(() => {}).then(() => askWikidata(place, km.toFixed(1), 3).catch(() => askWikidata(place, km.toFixed(1), 20)))); // one question at a time
        const dir = path.join(this.cache, 'landmarks'); await fs.mkdir(dir, { recursive: true }); await fs.writeFile(path.join(dir, file + '.json'), JSON.stringify(rows)).catch(() => {});
        return pickLandmarks(place, rows);
      })().catch(e => { console.warn('landmarks', e.message); this.areas.delete(key); return pickLandmarks(place, []); });
      this.areas.set(key, job); if (this.areas.size > 300) this.areas.delete(this.areas.keys().next().value);
    }
    return job;
  }
  tile(x, y) { return this.#tile(x, y); }
  #tile(x, y, z = 14) {
    const key = z + '/' + x + '/' + y; let job = this.tiles.get(key);
    if (!job) {
      job = (async () => {
        this.src ||= fetch('https://tiles.openfreemap.org/planet', { headers: UA, signal: AbortSignal.timeout(6000) }).then(r => r.json()).then(j => j.tiles[0]).catch(e => { this.src = null; throw e; });
        const r = await fetch((await this.src).replace('{z}', z).replace('{x}', x).replace('{y}', y), { headers: UA, signal: AbortSignal.timeout(6000) });
        if (r.status === 404 || r.status === 204) return null; if (!r.ok) throw new Error(`map tile ${r.status}`);
        const b = new Uint8Array(await r.arrayBuffer()); return b.length ? new VectorTile(new PbfReader(b)) : null;
      })(); job.catch(() => this.tiles.delete(key));
      this.tiles.set(key, job); if (this.tiles.size > 80) this.tiles.delete(this.tiles.keys().next().value);
    }
    return job;
  }

  /** Targets near a point that need no looking up: our own places, hidden characters and data centers. */
  known(place, x = 0, z = 0, half = 6500) { return [...locals(place).filter(l => Math.max(Math.abs(l.x - x), Math.abs(l.z - z)) <= half), ...centers(place, x, z, half), ...peaks(place, x, z, half)]; }

  /** What does (x, z) hit? `ground` is the surface the player's game saw. */
  async hit(place, x, z, ground, random = Math.random) {
    const own = [...locals(place), ...centers(place, x, z, 80), ...peaks(place, x, z, 80)].filter(l => apart(l, x, z) < l.r); // known without asking anyone, however far the flock has flown
    const near = (own.length ? own : await Promise.race([this.square(place, this.squares(x, z)[0]), new Promise(r => setTimeout(r, 3000, []))])).map(l => ({ l, d: apart(l, x, z) })).filter(h => h.d < h.l.r).sort((a, b) => b.l.pts / (1 + b.d / 40) - a.l.pts / (1 + a.d / 40))[0];
    if (near) return { key: near.l.id, what: near.l.name, kind: 'landmark', pts: near.l.pts, unique: near.l.unique, type: near.l.type };
    let found = null, floor = GROUND[ground] ? ground : 'land', town = false;
    try { ({ found, floor, town } = await this.#ordinary(place, x, z, floor)); } catch (e) { console.warn('ordinary', e.message); }
    if ((!found || found.pts < 130) && random() < FUNNY_CHANCE) { // not one of the last few again
      const list = FUNNY[floor === 'sea' || floor === 'lake' || floor === 'river' ? 'water' : floor === 'snow' ? 'snow' : town ? 'town' : 'wild'], fresh = list.filter(([w]) => !(this.lately ||= []).includes(w)), [what, pts] = fresh[Math.floor(random() * fresh.length)]; this.lately.push(what); if (this.lately.length > 6) this.lately.shift();
      return { what, kind: 'lucky', pts };
    }
    const m = toMerc(place, x, z); return found || { spot: [m.mx / m.k, m.my / m.k], what: GROUND[floor][1], kind: 'ground', pts: GROUND[floor][0] };
  }

  async #ordinary(place, x, z, floor) {
    const { mx, my, k } = toMerc(place, x, z), n = 2 ** 14, tx = Math.floor(mx * n), ty = Math.floor(my * n), t = await this.#tile(((tx % n) + n) % n, ty); let found = null, town = false;
    if (!t) return { found, floor, town };
    const unit = 1 / (n * k); // world units across this tile
    const scale = l => l.extent / unit, at = l => [(mx * n - tx) * l.extent, (my * n - ty) * l.extent];
    const kinds = {}, list = [];
    for (const layer of ['poi', 'mountain_peak', 'aerodrome_label']) {
      const l = t.layers[layer]; if (!l) continue; const [px, py] = at(l), S = scale(l);
      for (let i = 0; i < l.length; i++) {
        const f = l.feature(i), p = f.properties, kind = layer === 'poi' ? (THINGS[p.subclass] ? p.subclass : THINGS[p.class] ? p.class : null) : layer; if (!kind) continue;
        const name = String(p['name:latin'] || p.name || '').slice(0, 60); if (SOMBRE.test(name)) continue; kinds[kind] = (kinds[kind] || 0) + 1;
        const g = f.loadGeometry()[0]?.[0]; if (!g) continue; const d = Math.hypot(g.x - px, g.y - py); if (d < thingReach(THINGS[kind][0]) * S) list.push({ kind, name, d: d / scale(l), at: `${Math.round((((tx % n) + n) % n + g.x / l.extent) * 4096)},${Math.round((ty + g.y / l.extent) * 4096)}` });
      }
      if (layer === 'poi' && l.length > 60) town = true;
    }
    for (const h of list) {
      const [base, plain] = THINGS[h.kind], chain = CHAINS.test(h.name), only = kinds[h.kind] === 1 && base >= 40;
      const o = { key: h.kind + ':' + h.at, what: h.name || plain, kind: h.kind, type: h.name ? plain.replace(/\..*$/, '').replace(/^(an?|the|some) /, '') : null, pts: Math.round((chain ? 10 : base) * (only ? UNIQUE_BONUS : 1)), unique: only };
      const w = o.pts / (1 + h.d / 5); if (!found || w > found.w) { o.w = w; found = o; }
    }
    // Otherwise, what is the ground made of here?
    const inside = (layer, test) => {
      const l = t.layers[layer]; if (!l) return null; const [px, py] = at(l);
      for (let i = 0; i < l.length; i++) { const f = l.feature(i); if (f.type !== 3 || (test && !test(f.properties))) continue; let c = false; for (const r of f.loadGeometry()) for (let a = 0, b = r.length - 1; a < r.length; b = a++) if ((r[a].y > py) !== (r[b].y > py) && px < (r[b].x - r[a].x) * (py - r[a].y) / (r[b].y - r[a].y) + r[a].x) c = !c; if (c) return f.properties; }
      return null;
    };
    if (floor !== 'sea' && !found) {
      const water = inside('water'); if (water) floor = { ocean: 'sea', river: 'river' }[water.class] || 'lake';
      else if (inside('building')) floor = 'roof';
      else { const c = inside('landcover'); floor = { sand: 'sand', ice: 'snow', farmland: 'farm', wood: 'wood', grass: 'grass', rock: 'rock' }[c?.class] || floor; }
    }
    if (inside('landuse', p => ['residential', 'commercial', 'retail', 'industrial'].includes(p.class))) town = true;
    return { found, floor, town };
  }
}
