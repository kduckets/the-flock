// The Flock — static files, map-tile cache, flock state relay and voice signalling.
import http from 'node:http';
import { promises as fs } from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { promisify } from 'node:util';
import { brotliCompress, gzip, constants } from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';
import { Targets } from './server/targets.js';
import { Scores } from './server/scores.js';
import { Diary } from './server/diary.js';
import { Visitors } from './server/visitor.js';
import { HAZARDS, FIRST, GAP, DOWN, VEER, veerTo } from './public/js/hazardlist.js';
import { BEASTS, FIRST as BEAST_FIRST, GAP as BEAST_GAP, STAY, MOST, REACH, whereabouts, drawKinds } from './public/js/beastlist.js';
import { SNACK, FIRST as SNACK_FIRST, GAP as SNACK_GAP, STAY as SNACK_STAY, BITE } from './public/js/snacklist.js';
import { Battles } from './server/battles.js';
import { Allies } from './server/allies.js';
import { split } from './public/js/allylist.js';
import { PLACES } from './public/js/places.js';
import { SIGHT, reach, airtime, loft } from './public/js/battlelist.js';
import { groups } from './public/js/groups.js';
import { City } from './server/city.js';
import { CITY_ZOOM } from './public/js/citylist.js';
import { toEarth } from './public/js/geo.js';
import { GOAL, COOLDOWN, TRICK_BONUS, CHAIN_BONUS, CHAIN_MAX, worth } from './public/js/scoring.js';
import { PLANETS, AIRLESS, REACH as PLANET_REACH } from './public/js/planetlist.js';
import { thing, whereIs, NEAR } from './public/js/spacelist.js';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT) || 3000;
const MAX_BIRDS = Number(process.env.MAX_BIRDS) || 16;
const CACHE = process.env.TILE_CACHE || path.join(ROOT, 'cache');

const targets = new Targets({ bundled: path.join(ROOT, 'data/landmarks'), cache: CACHE });
const city = new City(targets, CACHE);
const scores = new Scores(process.env.DATA_DIR || path.join(ROOT, 'data'));
const lastDrop = new Map(); // player -> time, kept outside connections so reconnecting does not reset it

// STUN covers most home networks. Set TURN_URL / TURN_USER / TURN_PASS to relay for strict ones.
const ICE = [{ urls: 'stun:stun.l.google.com:19302' }];
if (process.env.TURN_URL) {
  ICE.push({ urls: process.env.TURN_URL.split(','), username: process.env.TURN_USER, credential: process.env.TURN_PASS });
}

/* ---------------------------------------------------------------- static */

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.woff2': 'font/woff2', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml' };
const MOUNTS = [
  ['/vendor/vector-tile/', path.join(ROOT, 'node_modules/@mapbox/vector-tile/')],
  ['/vendor/point-geometry/', path.join(ROOT, 'node_modules/@mapbox/point-geometry/')],
  ['/vendor/pbf/', path.join(ROOT, 'node_modules/pbf/')],
  ['/vendor/three/', path.join(ROOT, 'node_modules/three/')],
  ['/vendor/fonts/caprasimo/', path.join(ROOT, 'node_modules/@fontsource/caprasimo/files/')],
  ['/vendor/fonts/figtree/', path.join(ROOT, 'node_modules/@fontsource-variable/figtree/files/')],
  ['/', path.join(ROOT, 'public/')],
];

/** Files as they are sent: text compressed once and kept, with a tag so a browser that has it already is told so instead. */
const packed = new Map(), squeeze = promisify(brotliCompress), zip = promisify(gzip);
async function pack(file) {
  const { mtimeMs, size } = await fs.stat(file), old = packed.get(file); if (old?.mtimeMs === mtimeMs && old.size === size) return old.job;
  const job = (async () => {
    let body = await fs.readFile(file); if (file.includes('vector-tile')) body = Buffer.from(body.toString().replace("'@mapbox/point-geometry'", "'/vendor/point-geometry/index.js'")); // workers cannot use the import map
    const text = /\.(js|css|html|svg)$/.test(file) && body.length > 500, tag = crypto.createHash('sha1').update(body).digest('base64url').slice(0, 16);
    return { body, tag, ...(text && { br: await squeeze(body, { params: { [constants.BROTLI_PARAM_QUALITY]: 9 } }), gzip: await zip(body) }) };
  })(); packed.set(file, { mtimeMs, size, job }); job.catch(() => packed.delete(file)); return job;
}
async function serveStatic(pathname, res, asks = {}) {
  if (pathname === '/') pathname = '/index.html';
  const [prefix, dir] = MOUNTS.find(([p]) => pathname.startsWith(p));
  const file = path.join(dir, pathname.slice(prefix.length));
  if (!file.startsWith(dir)) return end(res, 403, 'Forbidden');
  try {
    const p = await pack(file), takes = String(asks['accept-encoding'] || ''), how = p.br && /\bbr\b/.test(takes) ? 'br' : p.gzip && /\bgzip\b/.test(takes) ? 'gzip' : null, tag = `"${p.tag}${how ? '-' + how : ''}"`, has = String(asks['if-none-match'] || '').includes(p.tag);
    res.writeHead(has ? 304 : 200, {
      ETag: tag, Vary: 'Accept-Encoding', ...(how && !has && { 'Content-Encoding': how }),
      'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream',
      'Cache-Control': prefix === '/' ? 'no-cache' : 'public, max-age=604800',
      'X-Content-Type-Options': 'nosniff',
    });
    res.end(has ? undefined : how ? p[how] : p.body);
  } catch { end(res, 404, 'Not found'); }
}
const end = (res, code, text) => { res.writeHead(code, { 'Content-Type': 'text/plain' }); res.end(text); };

/* ----------------------------------------------------------- tile proxy */

const SOURCES = {
  height: { ext: 'png', max: 12, url: (z, x, y) => `https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${z}/${x}/${y}.png` },
  photo: { ext: 'jpg', max: 13, url: (z, x, y) => `https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless_3857/default/g/${z}/${y}/${x}.jpg` },
};
const inflight = new Map();
let active = 0; const waiting = [];
const slot = async () => { if (active >= 24) await new Promise(r => waiting.push(r)); active++; };
const release = () => { active--; waiting.shift()?.(); };

async function getTile(kind, z, x, y) {
  const src = SOURCES[kind];
  const file = path.join(CACHE, kind, `${z}-${x}-${y}.${src.ext}`);
  try { return await fs.readFile(file); } catch {}
  if (inflight.has(file)) return inflight.get(file);
  const job = (async () => {
    await slot();
    try {
      for (let attempt = 0; ; attempt++) {
        try {
          const r = await fetch(src.url(z, x, y), { signal: AbortSignal.timeout(12000) });
          if (!r.ok) throw new Error(`upstream ${r.status}`);
          const buf = Buffer.from(await r.arrayBuffer());
          await fs.mkdir(path.dirname(file), { recursive: true });
          const tmp = `${file}.${process.pid}.tmp`;
          await fs.writeFile(tmp, buf); await fs.rename(tmp, file);
          return buf;
        } catch (e) { if (attempt >= 2) throw e; await new Promise(r => setTimeout(r, 300 * (attempt + 1))); }
      }
    } finally { release(); inflight.delete(file); }
  })();
  inflight.set(file, job);
  return job;
}

async function serveTile(m, res) {
  const [, kind, z, x, y] = m; const Z = +z, X = +x, Y = +y, n = 2 ** Z;
  if (Z > SOURCES[kind].max || X >= n || Y >= n) return end(res, 404, 'No such tile');
  try {
    const buf = await getTile(kind, Z, X, Y);
    res.writeHead(200, { 'Content-Type': TYPES['.' + SOURCES[kind].ext], 'Cache-Control': 'public, max-age=604800' });
    res.end(buf);
  } catch { end(res, 502, 'Map tile unavailable'); }
}

async function serveCity(x, y, res) {
  const n = 2 ** CITY_ZOOM; if (x >= n || y >= n) return end(res, 404, 'No such tile');
  try { const b = await city.get(x, y); res.writeHead(200, { 'Content-Type': 'application/octet-stream', 'Content-Encoding': 'gzip', 'Cache-Control': 'public, max-age=604800' }); res.end(b); } catch { end(res, 502, 'Buildings unavailable'); }
}

const visitors = new Visitors();
const server = http.createServer((req, res) => {
  visitors.note(req);
  let pathname;
  try { pathname = decodeURIComponent(new URL(req.url, 'http://x').pathname); } catch { return end(res, 400, 'Bad request'); }
  if (req.method !== 'GET') return end(res, 405, 'Method not allowed');
  if (pathname === '/healthz') return end(res, 200, 'ok');
  const m = /^\/tiles\/(height|photo)\/(\d{1,2})\/(\d{1,5})\/(\d{1,5})$/.exec(pathname);
  const c = /^\/tiles\/city\/(\d{1,5})\/(\d{1,5})$/.exec(pathname);
  (c ? serveCity(+c[1], +c[2], res) : m ? serveTile(m, res) : serveStatic(pathname, res, req.headers)).catch(() => res.headersSent || end(res, 500, 'Error'));
});

/* --------------------------------------------------------------- flocks */

/** flock: { name, clients:Map<id,client>, place:null|{name,lat,lon,start}, dirty:Map } */
const flocks = new Map();
let readyCount = 0;
const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 32 * 1024 });

const send = (c, msg) => { if (c.ws.readyState === 1) c.ws.send(JSON.stringify(msg)); };
const cast = (flock, msg, except) => { const s = JSON.stringify(msg); for (const c of flock.clients.values()) if (c !== except && c.ws.readyState === 1) c.ws.send(s); };
const inside = (flock, c) => c && (c.flying || c.moving || c.ready && flock.place); // in the game or its lobby, so can talk
const hang = (flock, msg, except) => { const s = JSON.stringify(msg); for (const c of flock.clients.values()) if (c !== except && c.ready && !c.flying && c.ws.readyState === 1) c.ws.send(s); }; // only those in the lobby
const str = (v, max) => String(v ?? '').replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g, '').trim().slice(0, max);
const hex = v => /^#[0-9a-f]{6}$/i.test(v) ? v : null;
const slug = v => /^[a-z0-9_]{1,24}$/i.test(v) ? v : null;

const cleanBird = b => ({
  name: str(b?.name, 18) || 'Bird', species: slug(b?.species) || 'goose', plumage: slug(b?.plumage) || 'natural',
  hat: slug(b?.hat) || 'none', hatColor: hex(b?.hatColor) || '#e4572e', call: slug(b?.call) || 'own',
});
const cleanPlace = p => {
  const lat = Number(p?.lat), lon = Number(p?.lon);
  if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 80 || Math.abs(lon) > 180) return null;
  return { name: str(p.name, 48) || 'Somewhere on Earth', lat, lon };
};
// The map scale and the flock's route are chosen once and shared, so every player's world lines up.
const cleanScale = k => Number.isFinite(k) && k > 0.01 && k < 3 ? k : undefined;
const cleanRoute = r => r && ['x', 'z', 'yaw', 't'].every(k => Number.isFinite(r[k]) && Math.abs(r[k]) < 1e8) ? { x: r.x, z: r.z, yaw: r.yaw, t: r.t } : null;
function mark(flock, me, l) { const c = scores.claims(flock.name); if (l.length) send(me, { t: 'marks', list: l.map(({ id, name, x, z, pts, r, az, half, secret, shy, flag, feet }) => ({ id, name, x: Math.round(x), z: Math.round(z), pts, r, az, half, secret, shy, flag, feet, by: c[id]?.name })) }); }
/** Landmarks and a place name for wherever this player has got to. */
async function near(flock, me, x, z) {
  const place = flock.place; for (const s of targets.squares(x, z, 1500)) {
    const key = s.join(); if (me.seen.has(key)) continue; me.seen.add(key); mark(flock, me, targets.known(place, x, z)); // no need to wait for the rest
    targets.square(place, s).then(l => { if (!l.length || flock.place !== place) return; mark(flock, me, l); }).catch(e => console.warn('square', e.message));
  }
  const turn = me.whereN = (me.whereN || 0) + 1, away = Math.max(Math.abs(x), Math.abs(z)), pin = PLACES.find(p => p.name === place.name), home = !pin ? 0 : pin.town || pin.city ? 250 : 600; // a town's name only holds inside its borders; a scenic spot's reaches a little further where there is no town, and a hand-picked spot has none
  let where = place.name; if (away >= home) {
    const town = await targets.inside(place, x, z).catch(() => null), here = toEarth(place, x, z);
    where = town || (pin && !pin.town && !pin.city && away < 1500 ? place.name : await targets.town(place, x, z).catch(() => null) || `${Math.abs(here.lat).toFixed(1)}° ${here.lat < 0 ? 'S' : 'N'}, ${Math.abs(here.lon).toFixed(1)}° ${here.lon < 0 ? 'W' : 'E'}`);
  }
  if (flock.place !== place || me.whereN !== turn) return; me.where = where; send(me, { t: 'where', name: me.where });
}
const IDLE = (Number(process.env.IDLE_SECONDS) || 300) * 1000, EMPTY = 10000; // a tab left in the background this long does not count as playing; a game with nobody playing ends after EMPTY
const asleep = c => !!c.hidden && Date.now() - c.hidden > IDLE;
/** Nobody is left in this game: close it, so whoever comes next starts fresh. */
function endGame(f) {
  clearPlace(f); f.place = null; for (const c of f.clients.values()) if (c.flying || c.moving || c.ready) { c.flying = c.moving = false; c.ready = 0; send(c, { t: 'ended' }); } pushLobby(f);
}
setInterval(() => {
  for (const f of flocks.values()) {
    const busy = [...f.clients.values()].some(c => (c.flying || c.moving || c.ready) && !asleep(c)); if (busy || !f.place) f.emptyAt = null; else if (Date.now() - (f.emptyAt ||= Date.now()) > EMPTY) { f.emptyAt = null; endGame(f); }
    const id = chooser(f)?.id; if (!f.place && f.asked !== id) { f.asked = id; pushLobby(f); } // whoever was choosing has wandered off
    if (id && timeLeft(f) <= -1.5) start(f, { ...PLACES[Math.random() * PLACES.length | 0] }, false, true); // time is up: the wind chooses (the wait past zero lets a spot already tapped on the globe arrive first)
  }
}, 1000);
// The first player to finish their bird chooses the destination; if they leave, the next one does.
const chooser = f => f.place ? null : [...f.clients.values()].filter(c => c.ready && !asleep(c)).sort((a, b) => a.ready - b.ready)[0];
/** Seconds the player choosing where to fly has left. The clock starts when their turn does. */
const timeLeft = f => { const id = chooser(f)?.id; if (!id) { f.turn = null; return null; } if (f.turn?.id !== id) f.turn = { id, at: Date.now() }; return (f.turn.at + PATIENCE - Date.now()) / 1000; };
/** Set off for the first place of a game. `teams`: whole-flock cage matches instead of one on one. `lucky`: nobody picked in time. */
const wait = (f, id) => [...f.clients.values()].some(c => c.id !== id && !asleep(c)) ? GATHER : 0; // on your own there is nobody to wait for
function start(f, place, teams, lucky) { const p = cleanPlace(place); if (!p) return; f.by = chooser(f)?.id; f.opens = Date.now() + wait(f, f.by); f.place = { ...p, start: Date.now(), teams, lucky }; targets.landmarks(p); pushLobby(f); }
const GATHER = Number(process.env.GATHER_SECONDS ?? 30) * 1000; // a new game waits this long before taking off, so friends can get in
const lobby = f => ({
  t: 'lobby', place: f.place, chooser: chooser(f)?.id ?? null, chooserName: chooser(f)?.bird?.name ?? null, left: timeLeft(f), by: f.by, opens: f.place ? Math.max(0, (f.opens || 0) - Date.now()) / 1000 : 0, crew: [...f.clients.values()].filter(c => c.ready && !c.flying).sort((a, b) => a.ready - b.ready).map(c => c.bird.name), waiting: [...f.clients.values()].filter(c => c.ready && !c.flying).sort((a, b) => a.ready - b.ready).map(c => ({ id: c.id, bird: c.bird, muted: c.muted })),
  flying: [...f.clients.values()].filter(c => c.flying).map(c => c.bird.name),
});
const pushLobby = f => cast(f, lobby(f));

const cooldown = me => Math.max(0, (battles.of(me.flock, me) ? battles.reload(me.flock, me) : COOLDOWN) - (Date.now() - (lastDrop.get(me.pid) || 0)) / 1000);
const allies = new Allies({ cast: (f, m) => cast(f, m), busy: (f, c) => !!battles.of(f, c) });
const battles = new Battles({ allies, cast: (f, m) => cast(f, m), clock: f => flockClock(f), won: (f, c, total) => reached(f, c, total), ready: c => lastDrop.delete(c.pid), get scores() { return scores; } });
setInterval(() => { for (const f of flocks.values()) { if (f.battles?.length) battles.tick(f); if (f.pairs?.length) allies.tick(f); } }, 500);
/** Thrown at another bird. */
async function fling(flock, me, m) {
  if (!me.flying || me.down > Date.now()) return; const wait = cooldown(me); if (wait > (battles.of(flock, me) ? 0.2 : 0.5)) return send(me, { t: 'nopoop', wait });
  if (Array.isArray(m.raven)) { if (atRaven(flock, me, m)) lastDrop.set(me.pid, Date.now()); else send(me, { t: 'nopoop', wait: 0 }); return; }
  if (await battles.fling(flock, me, m)) lastDrop.set(me.pid, Date.now()); else send(me, { t: 'nopoop', wait: 0 });
}
/** The rival birds passing through right now, if `i` is one still flying. */
const ravenUp = (flock, id, i) => { const h = flock.hazard, T = h && flockClock(flock) - h.at; const k = HAZARDS[h?.kind]; return k?.pack && h.id === id && Number.isInteger(i) && i >= 0 && i < k.pack && !(h.fallen ||= []).includes(i) && T > -k.before - 1 && T < k.after + 1 ? h : null; };
function ravenDown(flock, id, i, by) { const h = ravenUp(flock, id, i); if (h) { h.fallen.push(i); cast(flock, { t: 'ravendown', h: id, i, id: by }); } }
/** Thrown at a rival bird. Everyone sees the same ones in the same place, so the thrower says where it will be. */
function atRaven(flock, me, m) {
  const ok = a => Array.isArray(a) && a.length === 3 && a.every(Number.isFinite), [id, i] = m.raven; if (!me.last || battles.of(flock, me) || !ok(m.from) || !ok(m.aim) || !Number.isFinite(m.charge) || !ravenUp(flock, id, i)) return false;
  const [, x, y, z] = me.last, d = Math.hypot(m.aim[0] - m.from[0], m.aim[1] - m.from[1], m.aim[2] - m.from[2]), c = Math.min(1, Math.max(0, m.charge)); if (Math.hypot(m.from[0] - x, m.from[1] - y, m.from[2] - z) > 160 || d > SIGHT + 40) return false;
  const far = reach(c) + 10, short = far < d, time = airtime(d, c), aim = short ? m.from.map((v, k) => v + (m.aim[k] - v) * far / d) : m.aim; cast(flock, { t: 'fling', id: me.id, to: 'r' + i, from: m.from, aim, time, loft: loft(d, c), short: short || undefined }); if (!short) setTimeout(() => ravenDown(flock, id, i, me.id), time * 1000); return true;
}
/** What the trick under way multiplies a hit by. */
function flair(me, now) { const b = me.trick && TRICK_BONUS[me.trick.k]; return b && now - me.trick.t < (b.time + 0.25) * 1000 ? { mult: b.mult + Math.min(CHAIN_MAX, me.run * CHAIN_BONUS), trick: b.name } : { mult: 1, trick: null }; }
/** Let go out in space: at the planet alongside, or into the void. */
function toss(flock, me, m) {
  const ok = a => Array.isArray(a) && a.length === 3 && a.every(Number.isFinite), at = flock.space; if (!me.flying || me.down > Date.now() || !me.last || me.last[2] < AIRLESS || !at || !ok(m.from) || !ok(m.to) || !Number.isFinite(m.time)) return;
  const wait = cooldown(me), small = typeof m.planet === 'string' && !PLANETS.some(p => p.id === m.planet) ? thing(m.planet, flockClock(flock)) : null, p = small || PLANETS.find(p => p.id === m.planet), c = small ? whereIs(small, flockClock(flock)) : p?.at, gap = p && Math.hypot(me.last[1] - at.x - c[0], me.last[2] - c[1], me.last[3] - at.z - c[2]) - p.r; if (wait > 0.5 || p && gap > (small ? NEAR : PLANET_REACH) + 500) return send(me, { t: 'nopoop', wait });
  const now = Date.now(), time = Math.min(3, Math.max(0.3, m.time)), round = scores.round(flock.name), { mult, trick } = flair(me, now); lastDrop.set(me.pid, now); cast(flock, { t: 'toss', id: p?.id, from: m.from, to: m.to, time }, me); if (!p) return;
  setTimeout(() => {
    if (!me.flying || scores.round(flock.name) !== round || flock.over) return; const h = { what: p.name, kind: 'planet', type: p.type, pts: p.pts, key: `planet:${p.id}` }, owner = scores.claim(flock.name, me.pid, me.bird.name, h), full = owner ? 0 : worth(h, mult), mate = full ? allies.sharer(flock, me) : null, pts = mate ? split(full) : full;
    const e = { what: h.what, kind: h.kind, type: h.type, base: h.pts, pts, mult, trick, taken: owner ? owner.name : undefined, own: owner?.pid === me.pid || undefined, shared: mate?.bird.name, place: 'Outer space' }, total = scores.add(flock.name, me.pid, me.bird, e), also = mate ? scores.add(flock.name, mate.pid, mate.bird, { what: h.what, kind: 'share', base: h.pts, pts, by: me.bird.name, place: e.place }) : 0;
    cast(flock, { t: 'splat', id: me.id, total, mate: mate ? { id: mate.id, total: also } : undefined, ...e, planet: p.id, by: owner?.name || me.bird.name }); reached(flock, me, total); if (mate) reached(flock, mate, also);
  }, time * 1000);
}
/** The first bird to climb out of the air decides where the planets hang for everyone, until nobody is up there. */
function above(f, me) { const [, x, y, z] = me.last; if (!f.space && y > 2800) { f.space = { x, z }; cast(f, { t: 'space', at: f.space }); } else if (f.space && y < 2500 && ![...f.clients.values()].some(c => c.flying && c.last?.[2] > 2500)) { f.space = null; cast(f, { t: 'space', at: null }); } }
/** Someone let go. The server decides what it hit and what that is worth. */
async function drop(flock, me, m) {
  const ok = a => Array.isArray(a) && a.length === 3 && a.every(Number.isFinite); if (!me.flying || me.down > Date.now() || !me.last || !ok(m.from) || !ok(m.vel) || !ok(m.hit) || !Number.isFinite(m.time)) return;
  const wait = cooldown(me); if (wait > 0.5) return send(me, { t: 'nopoop', wait });
  const [, x, y, z] = me.last; if (Math.hypot(m.from[0] - x, m.from[1] - y, m.from[2] - z) > 160 || Math.hypot(m.hit[0] - x, m.hit[2] - z) > 2500) return send(me, { t: 'nopoop', wait: 0 });
  const now = Date.now(), place = flock.place, time = Math.min(15, Math.max(0.1, m.time)); lastDrop.set(me.pid, now); if (lastDrop.size > 5000) lastDrop.delete(lastDrop.keys().next().value);
  const { mult, trick } = flair(me, now);
  me.dropped = now + time * 1000; cast(flock, { t: 'poop', id: me.id, from: m.from, vel: m.vel, hit: m.hit, time }, me);
  const fighting = !!battles.of(flock, me), round = scores.round(flock.name), [found, bird] = await Promise.all([fighting ? null : targets.hit(place, m.hit[0], m.hit[2], str(m.ground, 8)), m.peace && !fighting ? null : battles.fall(flock, me, m.from, m.vel, time)]);
  if (bird || fighting) return; // hit a fighter on the way down, or came from one: only the fight counts
  if (scores.round(flock.name) !== round || flock.over) return; // that flight is over
  const h = strike(flock, m.hit[0], m.hit[2]) || found;
  const owner = scores.claim(flock.name, me.pid, me.bird.name, h), full = owner ? 0 : worth(h, mult), mate = full ? allies.sharer(flock, me) : null, pts = mate ? split(full) : full; // a wingmate close by gets the same again; lucky hits are people, not places, so they are never claimed
  const e = { what: h.what, kind: h.kind, type: h.type || undefined, base: h.pts, pts, mult, trick, unique: h.unique || undefined, taken: owner ? owner.name : undefined, own: owner?.pid === me.pid || undefined, shared: mate?.bird.name, place: me.where || place.name };
  const left = !owner && (h.key || h.spot) && me.bird.hat !== 'none' ? scores.hat(flock.name, { x: Math.round(m.hit[0] * 10) / 10, z: Math.round(m.hit[2] * 10) / 10, hat: me.bird.hat, color: me.bird.hatColor, mark: h.kind === 'landmark' ? h.key : undefined }) : undefined; // their hat stays on the spot
  const total = scores.add(flock.name, me.pid, me.bird, e), also = mate ? scores.add(flock.name, mate.pid, mate.bird, { what: h.what, kind: 'share', base: h.pts, pts, by: me.bird.name, place: e.place }) : 0; cast(flock, { t: 'splat', id: me.id, total, mate: mate ? { id: mate.id, total: also } : undefined, left, ...e, mark: h.kind === 'landmark' ? h.key : undefined, beast: h.beast, by: owner?.name || me.bird.name }); reached(flock, me, total); if (mate) reached(flock, mate, also);
}

const goal = Number(process.env.WIN_POINTS) || GOAL, STOPPED = new Set(['poop', 'fling', 'grab', 'eat', 'crash', 'landed', 'hazard', 'sight', 'snackspot', 'raven', 'trick', 'boost']);
/** The first to reach the goal wins: the game stops, and the winner picks where the next round is. */
/** Miles flown this round, or nothing if they never said. */
const milesOf = (f, pid) => f.miles && f.miles.round === scores.round(f.name) ? f.miles.by.get(pid) : undefined; // after a restart there may be neither miles nor a round, and those two must not count as a match
function reached(flock, me, total) {
  if (flock.over || total < goal) return; crown(flock); const here = [...flock.clients.values()].filter(c => c.flying), seen = new Set();
  const rows = here.map(c => ({ pid: c.pid, name: c.bird.name, total: scores.total(flock.name, c.pid), miles: milesOf(flock, c.pid) })).filter(r => !seen.has(r.pid) && seen.add(r.pid)).sort((a, b) => b.total - a.total || (b.pid === me.pid) - (a.pid === me.pid));
  const won = { pid: me.pid, name: me.bird.name, bird: me.bird, total, rows }; scores.setWinner(flock.name, won); stop(flock, won); cast(flock, over(flock));
}
/** Nothing more can happen in this round. */
function stop(flock, won) {
  flock.over = { ...won, picker: won.pid, since: Date.now() + 2600, tried: [won.pid] }; flock.battles = []; flock.beasts = []; for (const k of ['scout', 'hazard', 'hazardAt', 'sight', 'beastAt', 'menu', 'snack', 'snackAt']) flock[k] = null;
}
const diary = new Diary({ round: f => scores.round(f.name), points: (f, c) => scores.total(f.name, c.pid), miles: (f, c) => milesOf(f, c.pid), awake: c => !asleep(c) });
setInterval(() => { for (const f of flocks.values()) diary.tick(f); }, 2000);
const byPid = (flock, pid) => [...flock.clients.values()].find(c => c.flying && c.pid === pid);
const PATIENCE = (Number(process.env.PICK_SECONDS) || 60) * 1000; // how long anyone has to pick a place: after a win the next bird on the board gets a turn, at the start of a game it goes somewhere at random
const over = f => { const o = f.over, p = byPid(f, o.picker); return { t: 'won', id: byPid(f, o.pid)?.id ?? null, name: o.name, bird: o.bird, total: o.total, goal, rows: o.rows, picker: p?.id ?? null, pickerName: p?.bird.name ?? null, left: Math.max(0, o.since + PATIENCE - Date.now()) / 1000 }; };
const mayChoose = (flock, me) => me.flying && flock.over?.picker === me.pid;
setInterval(() => {
  const now = Date.now(); for (const f of flocks.values()) {
    if (!f.place) continue; const o = f.over; if (!o || byPid(f, f.king)) crown(f); if (!o) continue;
    const p = byPid(f, o.picker); o.gone = p && !asleep(p) ? null : o.gone || now; if (!(o.gone && now - o.gone > 10000) && now - o.since < PATIENCE) continue;
    const up = [...f.clients.values()].filter(c => c.flying && !asleep(c) && c.pid !== o.picker).sort((a, b) => o.tried.includes(a.pid) - o.tried.includes(b.pid) || scores.total(f.name, b.pid) - scores.total(f.name, a.pid)); if (!up.length) continue;
    o.picker = up[0].pid; o.since = now; o.gone = null; if (o.tried.includes(o.picker)) o.tried = []; o.tried.push(o.picker); cast(f, { t: 'picker', id: up[0].id, name: up[0].bird.name, left: PATIENCE / 1000 });
  }
}, 300);
/** Whoever is on top wears the crown, and keeps it until someone pulls ahead. */
function crown(f) {
  const up = [...f.clients.values()].filter(c => c.flying), t = c => scores.total(f.name, c.pid), now = up.find(c => c.pid === f.king); let k = now && t(now) > 0 ? now : null; for (const c of up) if (t(c) > (k ? t(k) : 0)) k = c;
  if ((k?.pid ?? null) === (f.king ?? null) && (k?.id ?? null) === (f.kingId ?? null)) return; f.king = k?.pid ?? null; f.kingId = k?.id ?? null; cast(f, { t: 'crown', id: f.kingId });
}
/** Forget everything about the current game except who is here. */
function clearPlace(flock) {
  for (const k of ['space', 'route', 'scout', 'hazard', 'hazardAt', 'sight', 'beastAt', 'menu', 'snack', 'snackAt', 'routed', 'over', 'king', 'kingId']) flock[k] = null; flock.beasts = []; flock.battles = []; allies.clear(flock); flock.dirty.clear();
}
/** Take everyone somewhere new and start a fresh round. Each game reloads the land and joins again. */
function move(flock, me, p) {
  const teams = !!flock.place?.teams; clearPlace(flock); flock.place = { ...p, start: Date.now(), teams }; scores.newRound(flock.name); targets.landmarks(p);
  for (const c of flock.clients.values()) { c.moving = c.flying || c.moving; c.flying = false; if (c.moving) c.ready ||= ++readyCount; c.last = c.falling = c.trick = null; c.down = 0; }
  flock.by = me.id; flock.opens = Date.now() + wait(flock, me.id); cast(flock, { t: 'moving', name: me.bird.name, id: me.id, place: flock.place }); pushLobby(flock);
}

/* Obstacles. The server decides when and what; one player's game works out where, since it knows the land and the route. */
const every = Number(process.env.HAZARD_SECONDS) || 0, between = ([a, b]) => (every || a + Math.random() * (b - a)) * 1000, flockClock = f => (Date.now() - f.place.start) / 1000;
setInterval(() => {
  const now = Date.now(); for (const f of flocks.values()) {
    if (f.over) continue; const up = [...f.clients.values()].filter(c => c.flying && c.last && !(c.down > now)); if (!up.length) { f.hazardAt = null; continue; }
    f.hazardAt ||= now + between(FIRST); if (now < f.hazardAt) continue;
    const g = groups(up.map(c => ({ c, x: c.last[1], z: c.last[3] }))).all[0], who = g[Math.floor(Math.random() * g.length)].c, kinds = process.env.HAZARD_KIND ? [process.env.HAZARD_KIND] : Object.keys(HAZARDS).filter(k => k !== f.lastKind);
    f.scout = { n: crypto.randomInt(1e9), id: who.id, kind: kinds[crypto.randomInt(kinds.length)], seed: 1 + crypto.randomInt(1e9) }; f.hazardAt = now + 6000; // ask someone else if this player does not answer
    send(who, { t: 'scout', n: f.scout.n, kind: f.scout.kind });
  }
}, 1000);
function launch(f, me, m) {
  const s = f.scout, clock = f.place && flockClock(f); if (!s || s.n !== m.n || s.id !== me.id || !me.last || ![m.x, m.y, m.z, m.yaw, m.v, m.at].every(Number.isFinite) || Math.hypot(m.x - me.last[1], m.z - me.last[3]) > 2000 || Math.abs(m.y) > 5000 || m.at < clock + 4 || m.at > clock + 16) return;
  const place = f.place; setTimeout(() => { // partway in, it corrects towards where that bird is heading now
    const h = f.hazard, l = me.last; if (f.place !== place || h?.id !== s.n || !me.flying || me.down > Date.now() || battles.of(f, me) || !l) return; const ahead = Math.min(6, Math.max(0, h.at - l[0] / 1000)), v = l[7] * ahead, c = Math.cos(l[5]);
    h.veer = veerTo(h, { x: l[1] - Math.sin(l[4]) * c * v, y: l[2] + Math.sin(l[5]) * v, z: l[3] - Math.cos(l[4]) * c * v }); cast(f, { t: 'veer', id: h.id, veer: h.veer });
  }, Math.max(0, m.at + VEER[0] - 0.25 - flockClock(f)) * 1000);
  f.scout = null; f.lastKind = s.kind; f.hazardAt = Date.now() + between(GAP); f.hazard = { id: s.n, kind: s.kind, seed: s.seed, x: m.x, y: m.y, z: m.z, yaw: m.yaw, v: Math.min(120, Math.max(0, m.v)), at: m.at }; cast(f, { t: 'hazard', h: f.hazard });
}
/** Where a stricken bird came down, and what that costs. */
async function landed(f, me, m) {
  if (!(me.down > Date.now()) || !me.falling || !Number.isFinite(m.x) || !Number.isFinite(m.z) || Math.hypot(m.x - me.last[1], m.z - me.last[3]) > 600) return; const by = me.falling; me.falling = null;
  const round = scores.round(f.name), h = await targets.hit(f.place, m.x, m.z, str(m.ground, 8), () => 1); if (scores.round(f.name) !== round || f.over) return;
  const { lost, total } = scores.lose(f.name, me.pid, me.bird, { what: h.what, kind: 'crash', by, base: h.pts, pts: h.pts, place: me.where || f.place.name });
  cast(f, { t: 'crashed', id: me.id, what: h.what, kind: h.kind, by, worth: h.pts, lost, total });
}

/* Creatures. Again the server decides when, and a player's game finds them a sensible patch of land or water. */
const beastEvery = Number(process.env.BEAST_SECONDS) || 0, soon = ([a, b]) => (beastEvery || a + Math.random() * (b - a)) * 1000;
setInterval(() => {
  const now = Date.now(); for (const f of flocks.values()) {
    if (f.over) continue; const up = [...f.clients.values()].filter(c => c.flying && c.last && !(c.down > now)); if (!up.length) { f.beastAt = null; continue; } const clock = flockClock(f); f.beasts = (f.beasts || []).filter(b => clock - b.at < STAY);
    f.beastAt ||= now + soon(BEAST_FIRST); if (now < f.beastAt) continue; f.beastAt = now + (beastEvery || 20) * 1000; const who = up[crypto.randomInt(up.length)]; if (f.beasts.filter(b => Math.hypot(b.x - who.last[1], b.z - who.last[3]) < 3000).length >= MOST) continue;
    const kinds = drawKinds(f.seen || [], 3, f.place.lat > 78); f.sight = { n: crypto.randomInt(1e9), id: who.id, kinds }; send(who, { t: 'sight', n: f.sight.n, kinds }); // if none of these suits the land or water here, nothing turns up this time
  }
}, 1000);
function sighted(f, me, m) {
  const s = f.sight; if (!s || s.n !== m.n || s.id !== me.id || !me.last || !s.kinds.includes(m.kind) || !Number.isFinite(m.x) || !Number.isFinite(m.z) || Math.hypot(m.x - me.last[1], m.z - me.last[3]) > 2000) return;
  f.sight = null; f.beastAt = Date.now() + soon(BEAST_GAP); f.seen = [m.kind]; const b = { id: s.n, kind: m.kind, x: m.x, z: m.z, at: flockClock(f), seed: crypto.randomInt(1e6) }; (f.beasts ||= []).push(b); cast(f, { t: 'beast', b });
}
/** The creature a drop landed on, if any. It is gone from then on, so only the first hit counts. */
function strike(f, x, z) {
  const clock = flockClock(f), b = f.beasts?.find(b => { const p = whereabouts(b, clock); return clock - b.at < STAY && Math.hypot(p.x - x, p.z - z) < (BEASTS[b.kind].reach || REACH) + 2; }); if (!b) return null; // a little slack for the network
  f.beasts = f.beasts.filter(o => o !== b); const { what, pts, note } = BEASTS[b.kind]; return { what, kind: 'creature', pts, type: note, beast: b.id };
}

/* Sandwiches. One at a time, and seldom. */
const snackEvery = Number(process.env.SNACK_SECONDS) || 0, later = ([a, b]) => (snackEvery || a + Math.random() * (b - a)) * 1000;
setInterval(() => {
  const now = Date.now(); for (const f of flocks.values()) {
    if (f.over) continue; const up = [...f.clients.values()].filter(c => c.flying && c.last && !(c.down > now)); if (!up.length) { f.snackAt = null; continue; } if (f.snack && flockClock(f) - f.snack.at > SNACK_STAY) { f.snack = null; f.snackAt = now + later(SNACK_GAP); } if (f.snack) continue;
    f.snackAt ||= now + later(SNACK_FIRST); if (now < f.snackAt) continue; f.snackAt = now + 8000; const who = up[crypto.randomInt(up.length)]; f.menu = { n: crypto.randomInt(1e9), id: who.id }; send(who, { t: 'snackspot', n: f.menu.n });
  }
}, 1000);
function serve(f, me, m) {
  const s = f.menu; if (!s || s.n !== m.n || s.id !== me.id || !me.last || ![m.x, m.y, m.z].every(Number.isFinite) || Math.hypot(m.x - me.last[1], m.z - me.last[3]) > 1500 || Math.abs(m.y) > 9000) return;
  f.menu = null; f.snack = { id: s.n, x: m.x, y: m.y, z: m.z, at: flockClock(f) }; cast(f, { t: 'snack', s: f.snack });
}
function eat(f, me, m) {
  const s = f.snack; if (!s || s.id !== m.id || !me.flying || !me.last || me.down > Date.now() || Math.hypot(s.x - me.last[1], s.y - me.last[2], s.z - me.last[3]) > BITE + 45) return; f.snack = null; f.snackAt = Date.now() + later(SNACK_GAP); // positions arrive 15 times a second, so allow for a fast bird
  const e = { what: SNACK.what, kind: 'snack', base: SNACK.pts, pts: SNACK.pts, mult: 1, place: me.where || f.place.name }, total = scores.add(f.name, me.pid, me.bird, e); cast(f, { t: 'ate', id: me.id, snack: s.id, total, pts: SNACK.pts }); reached(f, me, total);
}

/** Backup route for voices, when two players' networks refuse a direct link. In: how many listeners, their ids, sound. Out: who is talking, sound. */
function passVoice(flock, me, raw) {
  const n = raw[0]; if (!n || n > MAX_BIRDS || raw.length < 2 + n * 4 || raw.length > 1200 + n * 4 || !inside(flock, me) || me.muted) return;
  const out = Buffer.concat([Buffer.from(me.id, 'hex'), raw.subarray(1 + n * 4)]); for (let i = 0; i < n; i++) { const to = flock.clients.get(raw.toString('hex', 1 + i * 4, 5 + i * 4)); if (to !== me && inside(flock, to) && to.ws.readyState === 1 && to.ws.bufferedAmount < 48000) to.ws.send(out); }
}

wss.on('connection', (ws, req) => {
  visitors.note(req, true);
  ws.on('error', () => {}); // before anything else: a broken connection with nobody listening for it would stop the server
  const q = new URL(req.url, 'http://x').searchParams;
  const name = (slug(q.get('flock')) || 'main').toLowerCase();
  let flock = flocks.get(name);
  if (!flock) flocks.set(name, flock = { name, clients: new Map(), place: null, dirty: new Map() });
  const me = { id: crypto.randomBytes(4).toString('hex'), ws, bird: null, ready: 0, flying: false, muted: true, alive: true, budget: 600, flock };
  if (flock.clients.size >= MAX_BIRDS) { send(me, { t: 'full', max: MAX_BIRDS }); return ws.close(); }
  flock.clients.set(me.id, me);
  send(me, { t: 'hello', id: me.id, ice: ICE, now: Date.now(), flock: name });
  pushLobby(flock);

  ws.on('pong', () => { me.alive = true; });
  ws.on('message', (raw, binary) => {
    if (--me.budget < 0) return; if (binary) return passVoice(flock, me, raw);
    let m; try { m = JSON.parse(raw); } catch { return; }
    if (!m || typeof m !== 'object') return;
    if (flock.over && STOPPED.has(m.t)) return;
    switch (m.t) {
      case 'time': return send(me, { t: 'time', c: m.c, now: Date.now() });
      case 'ready':
        me.bird = cleanBird(m.bird); me.ready ||= ++readyCount; return pushLobby(flock);
      case 'unready': // went back to change their bird
        if (inside(flock, me)) cast(flock, { t: 'gone', id: me.id }, me); me.ready = 0; me.moving = false; flock.hover?.delete(me.id); return pushLobby(flock);
      case 'place': {
        if (chooser(flock) !== me) return;
        return start(flock, m.place, !!m.teams);
      }
      case 'go': if (flock.place && flock.by === me.id && flock.opens > Date.now()) { flock.opens = 0; pushLobby(flock); } return; // whoever picked the place can start early
      case 'hover': { // flying about in the lobby before takeoff: [x,y,z, yaw,pitch,roll, flap], a trick or a call
        if (!me.ready || me.flying || !flock.place) return; if (Array.isArray(m.s) && m.s.length === 7 && m.s.every(v => Number.isFinite(v) && Math.abs(v) < 50)) (flock.hover ||= new Map()).set(me.id, m.s);
        const k = slug(m.k); if (k && TRICK_BONUS[k] || m.call) hang(flock, { t: 'hover', id: me.id, k: k && TRICK_BONUS[k] ? k : undefined, call: m.call ? 1 : undefined }, me); return;
      }
      case 'join': {
        if (m.resume && m.hidden && !flock.place && chooser(flock)) return send(me, { t: 'ended' }); // a forgotten tab waking up must not take over someone's fresh start
        if (m.resume && !flock.place) { // server restarted or everyone dropped: carry on where we were
          const p = cleanPlace(m.resume);
          if (p) flock.place = { ...p, start: Number.isFinite(m.resume.start) ? Math.min(m.resume.start, Date.now()) : Date.now(), k: cleanScale(m.resume.k), teams: !!m.resume.teams }; flock.route = cleanRoute(m.resume.route);
        }
        if (!flock.place || me.flying) return;
        const { lat, lon, start } = m.resume || {}, old = m.resume ? lat !== flock.place.lat || lon !== flock.place.lon || Number.isFinite(start) && start !== flock.place.start : Number.isFinite(m.start) && m.start !== flock.place.start;
        if (old) { me.ready ||= ++readyCount; send(me, { t: 'moving', place: flock.place }); return send(me, lobby(flock)); } // the flock moved on while they were away or loading
        if (!m.resume && ![...flock.clients.values()].some(c => c.flying)) { scores.newRound(flock.name); flock.battles = []; allies.clear(flock); flock.beasts = []; flock.beastAt = null; flock.snack = null; flock.snackAt = null; flock.over = flock.king = flock.kingId = null; } // first bird up starts a round; reconnecting does not
        me.bird = cleanBird(m.bird); me.flying = true; me.moving = false; me.n = flock.joins = (flock.joins || 0) + 1; me.seen = new Set(['0,0']); me.where = null; flock.place.k ||= cleanScale(m.k);
        me.pid = crypto.createHash('sha256').update(str(m.token, 64) || me.id).digest('hex').slice(0, 12); // the token itself is never shown to others
        const birds = [...flock.clients.values()].filter(c => c.flying && c !== me).map(c => ({ id: c.id, n: c.n, bird: c.bird, muted: c.muted, s: c.last, total: scores.total(flock.name, c.pid), down: Math.max(0, (c.down || 0) - Date.now()) }));
        send(me, { t: 'joined', place: flock.place, route: flock.route || null, snack: flock.snack || null, beasts: (flock.beasts || []).filter(b => flockClock(flock) - b.at < STAY), birds, n: me.n, pid: me.pid, total: scores.total(flock.name, me.pid), wait: cooldown(me), goal, battles: battles.list(flock), hats: scores.hats(flock.name), crown: flock.kingId ?? null, space: flock.space || null, planets: scores.planets(flock.name), allies: allies.view(flock) }); battles.back(flock, me); if (allies.mate(flock, me) || flock.traitors?.includes(me.pid)) allies.tell(flock);
        if (!flock.over && scores.winner(flock.name)?.rows) stop(flock, scores.winner(flock.name)); if (flock.over) send(me, over(flock)); // the server restarted after someone won, or they came back to a finished round
        const here = flock.place; mark(flock, me, targets.known(here)); Promise.all([targets.landmarks(flock.place), Promise.race([scores.ready, new Promise(r => setTimeout(r, 3000))])]).then(([l]) => { if (!me.flying || flock.place !== here) return; mark(flock, me, l); });
        cast(flock, { t: 'bird', id: me.id, n: me.n, bird: me.bird, muted: me.muted, total: scores.total(flock.name, me.pid) }, me);
        return pushLobby(flock);
      }
      case 's': { // [time, x,y,z, yaw,pitch,roll, speed, flap, tuck]
        if (!me.flying || !Array.isArray(m.s) || m.s.length !== 10 || !m.s.every(Number.isFinite)) return;
        me.was = me.last; me.last = m.s; flock.dirty.set(me.id, m.s); above(flock, me); return;
      }
      case 'at': return send(me, { t: 'at', at: [...flock.clients.values()].filter(c => c.flying && c.last).map(c => ({ id: c.id, x: c.last[1], z: c.last[3] })) }); // where to load the map before joining
      case 'near': if (me.flying && Number.isFinite(m.x) && Number.isFinite(m.z) && Math.abs(toEarth(flock.place, m.x, m.z).lat) < 85 && Date.now() - (me.asked || 0) > 1500) { me.asked = Date.now(); near(flock, me, m.x, m.z).catch(() => {}); } return;
      case 'route': { // the shared route moves to whoever is gliding far from it
        if (!me.flying || !me.last || ![m.x, m.z, m.yaw].every(Number.isFinite) || Math.hypot(m.x - me.last[1], m.z - me.last[3]) > 400 || Date.now() - (flock.routed || 0) < 2500) return;
        flock.routed = Date.now(); flock.route = { x: m.x, z: m.z, yaw: m.yaw, t: (Date.now() - flock.place.start) / 1000 }; return cast(flock, { t: 'route', route: flock.route });
      }
      case 'hazard': return launch(flock, me, m);
      case 'sight': return sighted(flock, me, m);
      case 'snackspot': return serve(flock, me, m);
      case 'eat': return eat(flock, me, m);
      case 'crash': { // each game decides whether its own bird was hit; the server checks that the obstacle was there
        const h = flock.hazard, T = h && flockClock(flock) - h.at; if (!me.flying || !h || h.id !== m.id || me.down > Date.now() || battles.of(flock, me) || T < -HAZARDS[h.kind].before - 1 || T > HAZARDS[h.kind].after + 1) return;
        me.down = Date.now() + DOWN * 1000; me.falling = HAZARDS[h.kind].by; return cast(flock, { t: 'down', id: me.id, by: me.falling }, me);
      }
      case 'raven': if (me.flying && me.dropped > Date.now() - 1000) { me.dropped = 0; ravenDown(flock, m.h, m.i, me.id); } return; // a falling one met a rival bird on the way
      case 'landed': return landed(flock, me, m).catch(e => console.warn('landed', e.message));
      case 'look': if (me.flying) { me.bird = cleanBird(m.bird); scores.rename(flock.name, me.pid, me.bird); cast(flock, { t: 'look', id: me.id, bird: me.bird }, me); } return; // changed their bird mid-flight
      case 'miles': { const n = Number(m.n); if (me.flying && n >= 0 && n < 1e6) (flock.miles && flock.miles.round === scores.round(flock.name) ? flock.miles : flock.miles = { round: scores.round(flock.name), by: new Map() }).by.set(me.pid, Math.round(n * 10) / 10); const row = m.last && flock.over?.rows?.find(r => r.pid === me.pid); if (row && !row.final) { row.final = true; row.miles = Math.round(n * 10) / 10; cast(flock, over(flock)); } return; }
      case 'mic': me.muted = !!m.muted; return cast(flock, { t: 'mic', id: me.id, muted: me.muted }, me);
      case 'call': if (me.flying) { cast(flock, { t: 'call', id: me.id }, me); allies.signal(flock, me, 'call'); } return;
      case 'boost': { if (m.dive) { const now = Date.now(); if (me.flying && Number(m.dive) > 0 && now - (me.doveAt || 0) > 1000) { me.doveAt = now; cast(flock, { t: 'boost', id: me.id, coast: Math.min(7, Number(m.dive)) }, me); } return; } const side = /^roll/.test(me.trick?.k); if (me.flying && (side || me.trick?.k === 'frontflip') && Date.now() - me.trick.t < 4000) cast(flock, { t: 'boost', id: me.id, side: side || undefined, coast: !side && m.coast ? 10 : undefined }, me); return; } // the golden trail of a burst of speed
      case 'trick': { const k = slug(m.k); if (!me.flying || !TRICK_BONUS[k]) return; const now = Date.now();
        me.run = me.trick && now - me.trick.t < (TRICK_BONUS[me.trick.k].time + 1.3) * 1000 ? me.run + 1 : 0; me.trick = { k, t: now }; battles.trick(me); cast(flock, { t: 'trick', id: me.id, k }, me); allies.signal(flock, me, k); return; }
      case 'poop': return typeof m.planet === 'string' ? toss(flock, me, m) : drop(flock, me, m).catch(e => console.warn('drop', e.message));
      case 'grab': return battles.grab(flock, me, m.id);
      case 'fling': return fling(flock, me, m).catch(e => console.warn('fling', e.message));
      case 'away': me.away = !!m.on; me.hidden = m.hidden ? me.hidden || Date.now() : 0; return battles.gone(flock, me, me.away);
      case 'move': { const p = cleanPlace(m.place); if (p && mayChoose(flock, me)) move(flock, me, p); return; }
      case 'scores': return send(me, { t: 'scores', me: me.pid, goal, ...scores.view(flock.name) });
      case 'rtc': { const to = flock.clients.get(m.to); if (inside(flock, to) && inside(flock, me)) send(to, { t: 'rtc', from: me.id, d: m.d }); return; }
    }
  });
  ws.on('close', () => {
    diary.leave(flock, me);
    battles.gone(flock, me, true); flock.clients.delete(me.id); flock.dirty.delete(me.id);
    flock.hover?.delete(me.id); if (inside(flock, me)) cast(flock, { t: 'gone', id: me.id });
    if (!flock.clients.size) flocks.delete(flock.name); else pushLobby(flock);
  });
});

setInterval(() => { // relay positions, 15 times a second
  for (const f of flocks.values()) {
    if (f.hover?.size) { hang(f, { t: 'hover', b: Object.fromEntries(f.hover) }); f.hover.clear(); }
    if (!f.dirty.size) continue;
    cast(f, { t: 'w', b: Object.fromEntries(f.dirty) }); f.dirty.clear();
  }
}, 66);
setInterval(() => { for (const f of flocks.values()) for (const c of f.clients.values()) c.budget = 600; }, 2000);
setInterval(() => {
  for (const f of flocks.values()) for (const c of f.clients.values()) {
    if (!c.alive) { c.ws.terminate(); continue; }
    c.alive = false; c.ws.ping();
  }
}, 15000);

// One player's bad luck must not end everyone's flight: note an unexpected error, in full, and carry on. The same one is noted once a minute at most.
const noted = new Map();
const oops = e => { const s = String(e?.stack || e), last = noted.get(s) || 0; if (Date.now() - last < 60000) return; if (noted.size > 200) noted.clear(); noted.set(s, Date.now()); console.error('UNEXPECTED', s); };
process.on('uncaughtException', e => { oops(e); if (!server.listening) process.exit(1); }); // it never got going, so let the host try again
process.on('unhandledRejection', oops);

for (const sig of ['SIGTERM', 'SIGINT']) process.on(sig, async () => { diary.close(); await Promise.race([scores.save(), new Promise(r => setTimeout(r, 4000))]); process.exit(0); });

server.listen(PORT, () => console.log(`The Flock is flying at http://localhost:${PORT}`));
