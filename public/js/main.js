import { Radar } from './radar.js';
import * as THREE from 'three';
import { AIR, setTime, makeSky, Clouds, DAY_SECONDS } from './sky.js';
import { Space } from './space.js';
import { AIRLESS } from './planetlist.js';
import { loadWorld } from './world.js';
import { Terrain } from './terrain.js';
import { Bird } from './bird.js';
import { SPECIES, PLUMAGES, HATS, HAT_COLORS, ONE_COLOR, CALLS, voiceOf, speciesById } from './species.js';
import { FlockPath, Flyer, ChaseCam, forward, WARN, GRACE, FLOCK_SPEED } from './flight.js';
import { Ribbons, Specks, Post } from './effects.js';
import { Sound } from './audio.js';
import { Voice } from './voice.js';
import { TRICKS } from './tricks.js';
import { predict, dropVelocity, Droppings, Landmarks } from './poop.js';
import { ScoreBoard, why } from './scores.js';
import { COOLDOWN, GRAVITY } from './scoring.js';
import { groups, middle, leader, LINK } from './groups.js';
import { metres, TILE, toEarth, FEET, MPH, far } from './geo.js';
import { City } from './city.js';
import { Hazard } from './hazards.js';
import { DOWN, LEAD } from './hazardlist.js';
import { SpotHats } from './spothats.js';
import { Beasts, findSpot } from './beasts.js';
import { Snacks, findSky, sandwich } from './snacks.js';
import { SNACK } from './snacklist.js';
import { Arena, sights, corner } from './battle.js';
import { Links } from './links.js';
import { NERVE } from './allylist.js';
import { HITS, READY, FACE, TEAMS, RELOAD, TAP, FULL, CAGE_FULL, PERKS, PERK_REACH, HALF, shotSize, loom, reach, airtime } from './battlelist.js';
import { Net } from './net.js';
import { Governor, guessLevel, LEVELS } from './governor.js';
import { Shaders } from './warm.js';
import { FlockCam, BIG_HIT } from './replay.js';
import { Globe } from './globe.js';
import { Lounge } from './lounge.js';

const $ = id => document.getElementById(id), { clamp, lerp, smoothstep: ss } = THREE.MathUtils;
const params = new URLSearchParams(location.search), flockName = params.get('flock') || 'main';
const touch = matchMedia('(pointer: coarse)').matches, calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const pick = a => a[Math.random() * a.length | 0];
const stage = s => { document.body.dataset.stage = s; };
const wrapPi = a => Math.atan2(Math.sin(a), Math.cos(a));

/* ------------------------------------------------------------- renderer */

const canvas = $('view');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
renderer.toneMapping = THREE.NoToneMapping; renderer.info.autoReset = false;
const camera = new THREE.PerspectiveCamera(50, 1, 0.6, 60000), post = new Post(renderer), shaders = new Shaders(renderer, post.rt);
let W = 1, H = 1; const sharp = () => Math.min(devicePixelRatio, touch ? 1.5 : 1.75, governor.now.px);
let radarBox = null; const resize = () => { W = innerWidth; H = innerHeight; radarBox = null; post.size(W, H, sharp()); camera.aspect = W / H; camera.updateProjectionMatrix(); };
addEventListener('resize', resize);
/** Fit the picture to what this machine can draw. Level 0 changes nothing. */
function fit(v = governor.now) { post.fit(v); if (!game) return; game.terrain.fit(v); game.clouds.share = v.clouds; if (game.city) { game.city.reach = v.reach; game.city.at = 0; } }
let refit = null; // a new quality level waits for the start of the next frame: resizing wipes the canvas, so it must be drawn on again before anyone sees it
const governor = new Governor(v => { refit = v; }, { fixed: { high: 0, light: LEVELS.length - 2 }[params.get('quality')], guess: guessLevel(renderer.getContext()), store: (() => { try { return localStorage; } catch { return null; } })() });

const sunLamp = new THREE.DirectionalLight(), skyLamp = new THREE.HemisphereLight();
function light(scene) { // keep the birds under the same light as the landscape
  if (sunLamp.parent !== scene) scene.add(sunLamp, sunLamp.target, skyLamp);
  sunLamp.color.copy(AIR.uSunCol.value); sunLamp.intensity = 1.45; sunLamp.position.copy(AIR.uLight.value); 
  skyLamp.color.copy(AIR.uAmb.value).lerp(AIR.uZen.value, 0.15); skyLamp.groundColor.copy(AIR.uHor.value).multiplyScalar(0.5); skyLamp.intensity = 2.7;
}

/* ---------------------------------------------------------------- lobby */

const saved = (() => { try { return JSON.parse(localStorage.flockBird) || {}; } catch { return {}; } })();
let built = !!saved.species; // until they choose something, everyone gets a fresh random bird, and Next flies off with the one on show
const look = { name: '', species: pick(SPECIES).id, plumage: Math.random() < 0.5 ? 'natural' : pick(PLUMAGES).id, hat: pick(HATS.slice(1)).id, hatColor: pick(HAT_COLORS), call: pick(CALLS).id, ...saved };
if (!SPECIES.some(s => s.id === look.species)) look.species = 'goose';
if (!PLUMAGES.some(s => s.id === look.plumage)) look.plumage = 'natural';
if (!HATS.some(s => s.id === look.hat)) look.hat = 'none';

const lobby = new THREE.Scene(), lobbyClouds = new Clouds(-520, { count: 90, span: 6500, spread: 60, seed: 5 });
lobby.add(makeSky(), lobbyClouds.mesh);
const model = new Bird(look), turntable = new THREE.Group(); turntable.add(model.root); lobby.add(turntable);
const globe = new Globe($('pins'), p => { $('pickName').textContent = p.name; $('pickNote').textContent = p.note || ''; $('fly').disabled = false; });
globe.group.visible = false; lobby.add(globe.group);
let turn = 2.5, turnV = 0, dressHop = 0, lounge = null;

function thumbs() { // draw every option with the real models
  const s = new THREE.Scene(), cam = new THREE.PerspectiveCamera(24, 1, 0.1, 50), px = 144;
  s.add(new THREE.AmbientLight('#cfe0ff', 1.6)); const d = new THREE.DirectionalLight('#fff2dc', 3.4); d.position.set(-2, 3, -2.5); s.add(d);
  const rt = new THREE.WebGLRenderTarget(px, px, { samples: 4, colorSpace: THREE.SRGBColorSpace }), buf = new Uint8Array(px * px * 4), bird = new Bird({ species: 'goose', plumage: 'natural', hat: 'none' });
  s.add(bird.root); const col = new THREE.Color();
  let bun; return (cv, lk, close) => {
    bird.root.visible = lk !== 'beef'; if (bun) bun.visible = !bird.root.visible;
    if (lk === 'beef') { if (!bun) s.add(bun = sandwich()); cam.position.set(0, 6.5, -20); cam.lookAt(0, 0.3, 0); } else {
    bird.setLook(lk); bird.flapAmt = 0.4; bird.phase = 0.9; bird.animate(0.0001, { flap: 0.4 }); bird.root.rotation.set(0, close ? -0.75 : -0.95, 0);
    const sp = speciesById(lk.species), h = bird.head.position.clone().multiplyScalar(sp.size).applyEuler(bird.root.rotation);
    for (const w of bird.wings) w.visible = !close;
    if (close) { h.y += sp.head * 0.55; cam.position.copy(h).add(new THREE.Vector3(0, 0.12, -1).multiplyScalar(sp.head * 12.5)); cam.lookAt(h); }
    else { cam.position.set(0, 1.5, -6.6 * (0.36 + sp.wing.span * sp.size * 0.30)); cam.lookAt(0, 0.12, 0); } }
    renderer.setRenderTarget(rt); renderer.setClearColor(0, 0); renderer.clear(); renderer.render(s, cam); renderer.readRenderTargetPixels(rt, 0, 0, px, px, buf); renderer.setRenderTarget(null);
    cv.width = cv.height = px; const g = cv.getContext('2d'), im = g.createImageData(px, px);
    for (let y = 0; y < px; y++) for (let x = 0; x < px; x++) { const i = ((px - 1 - y) * px + x) * 4, o = (y * px + x) * 4; col.setRGB(buf[i] / 255, buf[i + 1] / 255, buf[i + 2] / 255); im.data[o] = col.r * 255; im.data[o + 1] = col.g * 255; im.data[o + 2] = col.b * 255; im.data[o + 3] = buf[i + 3]; }
    g.putImageData(im, 0, 0);
  };
}
const drawThumb = thumbs(); for (const c of document.querySelectorAll('.pin.beef canvas')) drawThumb(c, 'beef');
const option = (box, label, on, make) => { const b = document.createElement('button'); b.type = 'button'; b.title = label; b.setAttribute('aria-label', label); b.onclick = () => { built = true; on(); dress(); }; make?.(b); $(box).append(b); return b; };
const thumbCv = b => b.append(document.createElement('canvas'));
const spBtns = SPECIES.map(s => option('species', s.name, () => { look.species = s.id; sound.start(); sound.call(voiceOf(look), 0.35); }, thumbCv));
const plBtns = PLUMAGES.map(p => option('plumage', p.name, () => { look.plumage = p.id; }, b => { b.style.background = p.ramp ? `linear-gradient(135deg, ${p.ramp[1]} 50%, ${p.ramp[2]} 50%)` : 'conic-gradient(#4a3322, #d8c9b2, #a9b6c2, #4a3322)'; }));
const hatBtns = HATS.map(h => option('hats', h.name, () => { look.hat = h.id; }, thumbCv));
const hcBtns = HAT_COLORS.map((c, i) => option('hatColors', `Hat colour ${i + 1}`, () => { look.hatColor = c; }, b => { b.style.background = c; }));
const callBtns = CALLS.map(c => option('calls', c.name, () => { look.call = c.id; sound.start(); sound.call(voiceOf(look), 0.45); }, b => { b.textContent = c.name; b.removeAttribute('title'); }));
let drawn = {}, jobs = [];
function dress(first) {
  const mark = (btns, list, id) => btns.forEach((b, i) => { const on = (list[i].id ?? list[i]) === id; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
  mark(spBtns, SPECIES, look.species); mark(plBtns, PLUMAGES, look.plumage); mark(hatBtns, HATS, look.hat); mark(hcBtns, HAT_COLORS, look.hatColor); mark(callBtns, CALLS, CALLS.some(c => c.id === look.call) ? look.call : 'own');
  $('hatColors').style.display = ONE_COLOR.includes(look.hat) ? 'none' : '';
  model.setLook(look); if (!first) dressHop = 1; const s = speciesById(look.species); $('plate').children[0].textContent = s.name; $('plate').children[1].textContent = s.latin;
  jobs = []; if (drawn.p !== look.plumage) SPECIES.forEach((sp, i) => jobs.push(() => drawThumb(spBtns[i].firstChild, { species: sp.id, plumage: look.plumage, hat: 'none' })));
  const hk = look.species + look.plumage + look.hatColor; if (drawn.h !== hk) HATS.forEach((h, i) => jobs.push(() => drawThumb(hatBtns[i].firstChild, { ...look, hat: h.id }, true)));
  drawn = { p: look.plumage, h: hk }; save();
}
const save = () => { try { localStorage.flockBird = JSON.stringify(built ? look : { name: look.name }); } catch {} };
$('name').value = look.name; $('name').oninput = e => { look.name = e.target.value; save(); };

/* -------------------------------------------------------- who goes where */

const sound = new Sound(), voice = new Voice(sound, (to, d) => net.send({ t: 'rtc', to, d }), { silent: id => !!(game ? game.birds.get(id) : lounge?.guests.get(id))?.muted, send: (ids, bytes) => net.voice(ids, bytes) });
let room = {}, ready = false, wantMic = true, world = null, loading = null, loadKey = '', game = null, joining = false, picking = false, moved = null, told = null, closed = false, late = false, myPid = null;
const away = () => document.hidden || picking; // not looking at the sky: hold formation and stay out of trouble
const token = (() => { try { return localStorage.flockToken ||= crypto.getRandomValues(new Uint32Array(4)).join('-'); } catch { return ''; } })(); // remembers your score on this browser
const board = new ScoreBoard(() => net.send({ t: 'scores' }));
const net = new Net(flockName, onMessage);

$('design').onsubmit = async e => {
  e.preventDefault(); if (picking === 'dress') return stopPicking(); look.name = look.name.trim() || 'Bird'; $('name').blur(); sound.start(); wantMic = $('wantMic').checked; ready = true; closed = false; net.send({ t: 'ready', bird: look }); route();
  if (wantMic) { try { await voice.enable(); } catch (e) { console.warn('mic', e.name, e.message); wantMic = false; toast(`${await voice.trouble(e)} You can still listen.`, 14000); } micState(); }
};
$('back').onclick = $('waitBack').onclick = () => { if (picking) return stopPicking(); ready = false; moved = null; voice.dropAll(); if (!voice.muted) { voice.mute(); micState(); } net.send({ t: 'unready' }); lobby.add(turntable); stage('design'); };
$('fly').onclick = () => { if (globe.selected) { $('fly').disabled = true; net.send({ t: picking ? 'move' : 'place', place: globe.selected, teams: $('teams').checked }); } };
$('winPick').onclick = () => { // the winner opens the globe
  if (!game || picking || !game.over) return; picking = true; trickMenu(false); board.close(); if (game.flyer.mode === 'fly') game.flyer.auto = true; keys.clear(); Object.assign(stick, { on: false, x: 0, y: 0 }); globe.reset(); globe.selected = null; globe.custom.v = null; for (const q of globe.pins) q.el.classList.remove('on'); $('fly').disabled = true; $('pickName').textContent = 'Nowhere yet'; $('pickNote').textContent = 'Choose a spot on the globe';
  $('teamsRow').hidden = true; $('chooseTitle').textContent = 'Where to next?'; $('chooseText').textContent = 'The whole flock goes with you, and everyone starts again on zero.'; $('back').textContent = 'Not yet'; stage('choose');
};
function endedAt(g, f) { const c = f.pos.y > AIRLESS && f.space?.centre || f.pos, e = toEarth(g.place, c.x + world.off.x, c.z + world.off.z); return { lat: clamp(e.lat, -79.9, 79.9), lon: e.lon }; } // the map stops at 80
$('winStay').onclick = () => net.send({ t: 'move', place: game.over?.from || game.place }); // carries on from where this bird was when the round ended
/** Back to the bird builder without leaving the flock: the bird glides on in formation and everyone sees the new look. */
$('rebird').onclick = () => {
  if (!game || picking) return; picking = 'dress'; if (game.flyer.mode === 'fly') game.flyer.auto = true; keys.clear(); Object.assign(stick, { on: false, x: 0, y: 0 }); trickMenu(false); board.close();
  $('next').textContent = 'Back to the flock'; $('wantMic').parentNode.style.display = 'none'; $('name').value = look.name; lobby.add(turntable); stage('design'); dress(true);
};
function undress() { lobby.remove(turntable); $('wantMic').parentNode.style.display = ''; look.name = look.name.trim() || 'Bird'; $('name').blur(); save(); }
function stopPicking() { const was = picking; picking = false; if (was === 'dress') { undress(); if (game) { game.me.setLook(look); net.send({ t: 'look', bird: look }); roster(); } } if (game) stage('fly'); }
/** Someone won. The game stops where it is, and after a moment to see the winning hit, everyone gets a good look at the winner. */
function won(m) {
  const g = game, f = g.flyer; if (!g.over) net.send({ t: 'miles', n: Math.round(trip.miles * 10) / 10, last: true }); if (picking === 'dress') stopPicking(); g.over = { ...m, until: performance.now() + m.left * 1000, at: g.over?.at ?? performance.now() + 2600, shown: g.over?.shown, champ: g.over?.champ, from: g.over?.from ?? { ...endedAt(g, f), name: $('placeName').textContent.replace(/^Near /, '') } }; hold = null; g.lob = null; keys.clear(); Object.assign(stick, { on: false, x: 0, y: 0 }); trickMenu(false); board.close();
  g.arena.sync([]); f.orbit = null; if (f.cage) f.cageOut(); document.body.classList.remove('caged'); f.homing = false; f.auto = true; for (const h of g.hazards.splice(0)) h.dispose(); g.beasts.set([]); g.snacks.set(null); if (g.over.shown) podium();
}
function podium() {
  const o = game.over, me = o.picker === net.id, ol = $('winRows'); if (!o.shown) { o.shown = true; o.champ = new Bird(o.bird); o.champ.wearCrown(true); game.scene.add(o.champ.root); sound.chime([523, 659, 784, 1046, 784, 1046, 1318], 0.1); sound.call(voiceOf(o.bird), 0.4); }
  $('winTitle').textContent = o.id === net.id ? 'You win!' : `${o.name} wins!`; $('winPoints').textContent = `${fmt(o.total)} points`; ol.textContent = ''; const rows = o.rows.map((r, i) => ({ ...r, n: i + 1, me: r.pid === myPid }));
  for (const r of rows.filter(r => r.n < 6 || r.me)) { const li = document.createElement('li'); for (const [tag, text] of [['i', r.n], ['span', r.me ? `${r.name} (you)` : r.name], ['em', r.miles == null ? '' : `${distance(r.miles)} mi`], ['b', fmt(r.total)]]) { const e = document.createElement(tag); e.textContent = text; li.append(e); } li.className = r.me ? 'me' : ''; ol.append(li); }
  $('winWait').textContent = me ? 'Where should the next round be?' : o.pickerName ? `${o.pickerName} is picking where to fly next` : 'Picking where to fly next'; $('winRow').hidden = !me; $('win').classList.add('show'); document.body.classList.add('over');
}
/** Seconds left to pick before the turn passes to the next bird on the board. */
setInterval(() => { // counting down to the first place of a game
  const left = !game && ready && !room.place && room.until ? Math.max(0, Math.ceil((room.until - performance.now()) / 1000)) : null, mine = room.chooser === net.id; if (left != null) late = true; const say = left == null ? '' : `${left} second${left === 1 ? '' : 's'} left to pick`;
  if (!game && room.place) { const g = gathering(), was = room.gathered; room.gathered = g; if (was && !g) route(); const v = g ? `Taking off in ${g} second${g === 1 ? '' : 's'}` : ''; if ($('waitLeft').textContent !== v) $('waitLeft').textContent = v; if (g && !ready) { $('who').textContent = `The flock takes off over ${room.place.name} in ${g} second${g === 1 ? '' : 's'}.`; $('next').textContent = `Join the flock (${g})`; } return; }
  if (!game) for (const [id, on] of [['pickLeft', mine], ['waitLeft', !mine && !room.place]]) if ($(id).textContent !== (on ? say : '')) $(id).textContent = on ? say : ''; if (left === 0 && mine && !$('fly').disabled) $('fly').click(); // a spot already tapped counts
}, 200);
setInterval(() => { const o = game?.over, s = o?.shown && game.birds.size ? String(Math.max(0, Math.ceil((o.until - performance.now()) / 1000))) : ''; if (game) for (const id of ['winLeft', 'pickLeft']) { const e = $(id), v = id === 'pickLeft' && s ? `${s} seconds left to pick` : s; if (e.textContent !== v) e.textContent = v; } }, 200);
function unpodium() { const o = game?.over; $('win').classList.remove('show'); document.body.classList.remove('over'); if (o?.champ) { game.scene.remove(o.champ.root); game.me.root.visible = true; } if (o) game.over = null; }
/** The winner, up close, gliding along in place of your own bird. */
function showcase(dt, now, f) {
  const o = game.over, c = o.champ, p = c.root.position; game.me.root.visible = false; const w = game.birds.get(o.id); if (w) w.root.visible = false; p.copy(f.pos); p.y += Math.sin(now / 1300) * 0.12; c.root.rotation.set(Math.sin(now / 1900) * 0.05, f.yaw, Math.sin(now / 1500) * 0.08); c.animate(dt, { flap: 0.42 + Math.sin(now / 2600) * 0.2, bank: Math.sin(now / 1500) * 0.3 });
  const A = W / H, d = c.sp.wing.span * c.sp.size / (Math.tan(0.35) * Math.min(A * 0.86, H < 500 ? 0.6 : 0.62)), a = f.yaw + Math.PI + 0.35 + (calm ? 0 : Math.sin(now / 5200) * 0.75); camera.fov = 40; camera.up.set(0, 1, 0); camera.position.set(p.x + Math.sin(a) * d, Math.max(p.y + d * 0.2, world.surface(p.x, p.z) + 2), p.z + Math.cos(a) * d); camera.lookAt(p);
  camera.setViewOffset(W, H, H < 500 ? W * 0.16 : 0, H < 500 ? 0 : H * 0.05, W, H); camera.updateProjectionMatrix(); camera.updateMatrixWorld();
}

function route() { // decide which lobby screen fits the state of the flock
  const n = room.flying?.length || 0, names = room.flying || [];
  $('who').textContent = room.place ? `${n ? (n === 1 ? names[0] + ' is' : n + ' birds are') + ' flying' : 'The flock is gathering'} over ${room.place.name}.` : closed ? 'Your last game ended while everyone was away. Start a new one whenever you like.' : 'Pick a bird. Pick a hat. Poop somewhere beautiful. Together.';
  $('next').textContent = picking ? 'Back to the flock' : room.place ? 'Join the flock' : 'Next';
  if (room.place) prepare(room.place);
  if (game) return;
  if (!ready) return stage('design');
  if (room.place) { $('waitTitle').textContent = room.place.name; $('waitText').textContent = moved ? `${moved}Everyone starts again on zero.` : room.place.lucky && late ? 'Time ran out, so the wind picked this one.' : 'Shaping the mountains and finding the wind…'; const g = gathering(), crew = room.crew || []; if (g) $('waitText').textContent = `${moved || ''}${room.place.lucky && late ? 'Time ran out, so the wind picked this one. ' : ''}${crew.length > 1 ? `${listed(crew)} are in` : 'Waiting for friends to join'}`; $('waitGo').hidden = !(g && room.by === net.id); $('waitBack').style.display = g ? '' : 'none'; stage('wait'); return enter(); }
  $('waitBar').parentNode.style.display = 'none'; $('waitGo').hidden = true; $('waitBack').style.display = '';
  if (room.chooser === net.id) { $('teamsRow').hidden = false; if (globe.selected) $('fly').disabled = false; stage('choose'); }
  else { $('waitTitle').textContent = `${room.chooserName || 'Someone'} is choosing where to fly`; $('waitText').textContent = 'They got here first. You take off together as soon as they decide.'; stage('wait'); }
}
function prepare(place, off) { // start loading as soon as the destination is known, even while people are still dressing
  const base = place.lat + ',' + place.lon; if (!off && loadKey.startsWith(base + '@')) return loading; off ||= { x: 0, z: 0 }; const key = `${base}@${off.x},${off.z}`; if (key === loadKey) return loading;
  loadKey = key; world = null; return loading = loadWorld(place, f => { $('waitBar').parentNode.style.display = ''; $('waitBar').style.transform = `scaleX(${f})`; }, off).then(w => { if (loadKey === key) world = w; return w; });
}
let whereAt = null; const snap = (x, z) => ({ x: Math.round(x / TILE) * TILE, z: Math.round(z / TILE) * TILE });
const gathering = () => room.place && room.opensAt ? Math.max(0, Math.ceil((room.opensAt - performance.now()) / 1000)) : 0, listed = a => a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a.at(-1)}`;
$('waitGo').onclick = () => { $('waitGo').hidden = true; net.send({ t: 'go' }); };
async function enter() {
  if (joining) return; joining = true;
  try {
    await loading; while (ready && room.place && gathering() > 0) await new Promise(r => setTimeout(r, 60)); // friends are still getting in
    const at = room.flying?.length ? await new Promise(r => { whereAt = r; net.send({ t: 'at' }); setTimeout(r, 2500, []); }) : [];
    if (at.length && world) { const c = middle(groups(at).all[0]); if (Math.max(Math.abs(c.x - world.off.x), Math.abs(c.z - world.off.z)) > 4000) await prepare(room.place, snap(c.x, c.z)); } // they have wandered: load the land they are over now
    await new Promise(r => setTimeout(r, 60)); if (ready && room.place && world) net.send({ t: 'join', bird: look, token, k: world.k, start: room.place.start }); else { joining = false; if (ready && room.place && !game) setTimeout(route, 400); } }
  catch (e) { console.error(e); joining = false; loadKey = ''; $('waitTitle').textContent = 'The map would not load'; $('waitText').textContent = 'Check your connection. Trying again in a few seconds.'; setTimeout(route, 4000); }
}

function onMessage(m) {
  if (m.t === 'voice') return voice.hear(m.from, m.sound); if (m.t === 'hover') return lounge?.hear(m);
  if (m.t === 'hello') { told = null; voice.ice = m.ice; if (game) net.send({ t: 'join', bird: look, token, k: world.k, hidden: document.hidden, resume: { ...game.place, route: game.route } }); else if (ready) { joining = false; net.send({ t: 'ready', bird: look }); micState(); } }
  else if (m.t === 'lobby') { room = m; room.until = m.left == null ? 0 : performance.now() + m.left * 1000; room.opensAt = m.opens ? performance.now() + m.opens * 1000 : 0; route(); meet(); if (game && m.place?.start === game.place.start) game.place = m.place; }
  else if (m.t === 'moving') endFlight(m);
  else if (m.t === 'ended') ended();
  else if (m.t === 'gone' && !game) voice.drop(m.id); else if (m.t === 'rtc') { if (ready) voice.receive(m.from, m.d); } else if (m.t === 'mic' && !game) { const g = lounge?.guests.get(m.id); if (m.muted) voice.guard.reset(); if (g) g.muted = m.muted; }
  else if (m.t === 'full') { stage('wait'); $('waitTitle').textContent = 'This flock is full'; $('waitText').textContent = `${m.max} birds are already flying. Add ?flock=yourname to the address to start another.`; }
  else if (m.t === 'at') whereAt?.(m.at);
  else if (m.t === 'joined') { joining = false; myPid = m.pid; begin(m); }
  else if (m.t === 'offline') { joining = false; voice.dropAll(); if (game) { toast('Lost the connection. Reconnecting…', 5000); for (const id of [...game.birds.keys()]) removeBird(id); } }
  else if (game) {
    if (m.t === 'w') { for (const id in m.b) if (id !== net.id) game.birds.get(id)?.buf.push(m.b[id]); }
    else if (m.t === 'bird') { addBird(m, true); toast(`${m.bird.name} joined the flock`); sound.chime([587, 880], 0.09); }
    else if (m.t === 'gone') { const b = game.birds.get(m.id); if (b) toast(`${b.look.name} flew off`); removeBird(m.id); }
    else if (m.t === 'mic') { const b = game.birds.get(m.id); if (m.muted) voice.guard.reset(); if (b) { b.muted = m.muted; roster(); } }
    else if (m.t === 'call') { const b = game.birds.get(m.id); if (b) squawk(b); }
    else if (m.t === 'boost') { const b = game.birds.get(m.id); if (b) { b.boost = m.side ? 0.7 : 1; if (m.coast) { b.coast = Math.max(b.coast || 0, m.coast); b.coastAt = performance.now(); } } }
    else if (m.t === 'trick') { const b = game.birds.get(m.id); if (b && TRICKS[m.k]) { b.trick.start(m.k); game.replay.trick(m.id, m.k, performance.now() / 1000); } }
    else if (m.t === 'look') { const b = game.birds.get(m.id); if (b) { b.look = m.bird; b.setLook(m.bird); b.el.firstChild.textContent = m.bird.name; roster(); toast(`${m.bird.name} has a new look`); } }
    else if (m.t === 'poop') { const V = a => new THREE.Vector3(...a); const o = V([world.off.x, 0, world.off.z]); game.poop.drop(V(m.from).sub(o), V(m.vel), V(m.hit).sub(o), m.time); game.poop.air.at(-1).id = m.id; game.replay.dropped(m.id, performance.now() / 1000, V(m.from), V(m.vel), V(m.hit), m.time); }
    else if (m.t === 'fling') { game.arena.throw(m, m.id === net.id); if (m.id === net.id) game.poop.watch = null; const b = m.id === net.id ? null : game.birds.get(m.id); if (b) { const h = hear(b.root.position); sound.poop({ charge: m.straight ? 0.2 : 0.5, flat: !!m.straight, time: m.time, peak: 0.5, vol: h.vol * 0.8, pan: h.pan }); } if (m.short && m.id === net.id) toast('Too short. Hold longer to throw further.', 2600); }
    else if (m.t === 'missed') { game.arena.settle(m.id, m.to, false); if (m.id === net.id) toast(`${game.birds.get(m.to)?.look.name || 'They'} got out of the way`, 2200); else if (m.to === net.id) { toast('You dodged it!', 2200); sound.chime([784, 1046], 0.08); } }
    else if (m.t === 'struck') struck(m);
    else if (m.t === 'battle') battle(m);
    else if (m.t === 'quit') { game.arena.set(m.battle); toast(`${m.name} left the battle`, 3000); if (m.id === net.id && game.flyer.cage) knockedOut(); }
    else if (m.t === 'battleover') battleOver(m);
    else if (m.t === 'route') { game.route = m.route; game.path = game.flyer.path = new FlockPath(world, m.route); }
    else if (m.t === 'where') { game.town = m.name; if (!game.space.high) $('placeName').textContent = m.name; }
    else if (m.t === 'space') game.spaceAt = m.at;
    else if (m.t === 'toss') game.space.toss(m);
    else if (m.t === 'nopoop') { game.poopAt = performance.now() + m.wait * 1000; }
    else if (m.t === 'splat') splat(m);
    else if (m.t === 'scout') scout(m);
    else if (m.t === 'snackspot') { const f = game.flyer, s = !away() && f.mode === 'fly' && findSky(world, f.pos, f.yaw); if (s) net.send({ t: 'snackspot', n: m.n, x: s.x + world.off.x, y: s.y, z: s.z + world.off.z }); }
    else if (m.t === 'snack') { game.snacks.set(m.s); toast(`${SNACK.name} spotted nearby. Go and eat it!`, 6000); sound.chime([392, 494, 587, 784, 988], 0.09); }
    else if (m.t === 'ate') ate(m);
    else if (m.t === 'sight') { const f = game.flyer, s = !away() && f.mode === 'fly' && findSpot(world, f.pos, f.yaw, m.kinds, (x, z) => game.targets.list.some(l => Math.hypot(l.x - x, l.z - z) < l.r + 30)); if (s) net.send({ t: 'sight', n: m.n, kind: s.kind, x: s.x + world.off.x, z: s.z + world.off.z }); }
    else if (m.t === 'beast') { game.beasts.add(m.b); const i = game.beasts.list.at(-1).info; if (Math.hypot(m.b.x - world.off.x - game.flyer.pos.x, m.b.z - world.off.z - game.flyer.pos.z) < 2600) { toast(`${i.name} spotted nearby`, 4500); sound.chime([440, 622, 554, 831], 0.08); } }
    else if (m.t === 'hazard') hazard(m.h);
    else if (m.t === 'ravendown') ravenDown(m);
    else if (m.t === 'float') game.arena.set(m.battle);
    else if (m.t === 'grabbed') grabbed(m);
    else if (m.t === 'veer') { const h = game.hazards.find(h => h.id === m.id); if (h) h.veer = m.veer; }
    else if (m.t === 'down') { const b = game.birds.get(m.id); if (b) { b.downUntil = performance.now() + DOWN * 1000; b.trick.stop(); game.replay.fell(m.id, performance.now() / 1000); feathers(b.root.position); sound.bonk(hear(b.root.position).vol * 0.5); sound.call(voiceOf(b.look), 0.4); } }
    else if (m.t === 'crashed') crashed(m);
    else if (m.t === 'marks') game.targets.add(m.list);
    else if (m.t === 'won') won(m);
    else if (m.t === 'picker') { if (game.over) { Object.assign(game.over, { picker: m.id, pickerName: m.name, until: performance.now() + m.left * 1000 }); if (picking === true && m.id !== net.id) stopPicking(); if (game.over.shown) podium(); } }
    else if (m.t === 'crown') game.king = m.id;
    else if (m.t === 'allies') { game.links.set(m); roster(); }
    else if (m.t === 'linked') linked(m);
    else if (m.t === 'unlinked') unlinked(m);
    else if (m.t === 'scores') board.data(m);
  }
}

/* ----------------------------------------------------------------- game */

/** The flock is off somewhere new. Put this sky away; the lobby message that follows loads the next one. Voices stay connected. */
function endFlight(m) {
  moved = m.id === net.id ? 'Good choice. ' : m.name ? `${m.name} picked the next stop. ` : 'The flock has moved on. '; joining = false; const g = game; if (!g) return; hold = null; sound.life(0); sound.jam(0); g.arena.dispose(); g.links.dispose(); g.hats.dispose(); document.body.classList.remove('caged'); for (const id of ['battle', 'lock']) $(id).classList.remove('show');
  if (picking === 'dress') undress(); unpodium(); picking = false; board.close(); $('flockCam').classList.remove('show'); $('poopCam').classList.remove('show'); trickMenu(false); controlList(false); keys.clear(); Object.assign(stick, { on: false, x: 0, y: 0 }); $('back').textContent = 'Back'; for (const id of ['warning', 'alarm', 'toast', 'splat']) $(id).classList.remove('show', 'down');
  for (const b of g.birds.values()) { b.ribbons.dispose(); b.el.remove(); } for (const h of g.hazards.splice(0)) h.dispose(); g.city?.dispose(); g.space.dispose(); document.body.classList.remove('space'); g.ribbons.dispose(); g.snacks.clear(); g.tag?.remove(); game = null; $('marks').textContent = ''; $('roster').textContent = '';
  g.scene.remove(g.terrain.group); g.terrain.dispose(); world?.dispose(); g.scene.traverse(o => { if (o !== sunLamp && o !== skyLamp) o.geometry?.dispose(); }); world = null; loadKey = ''; ready = true; stage('wait');
}

/** The game closed because nobody was playing. Back to the start, with the microphone off. */
function ended() {
  const flew = !!game; endFlight({}); moved = null; ready = false; voice.dropAll(); if (!voice.muted) { voice.mute(); micState(); }
  $('wantMic').parentNode.style.display = ''; lobby.add(turntable); stage('design'); dress(true); closed = flew; route();
}

/** The lobby opens with the takeoff countdown and closes when the flock is up, or when you go back to change your bird. */
function meet() { // the later of two arrivals starts the call
  const list = room.waiting || [], i = list.findIndex(c => c.id === net.id); if (game || !ready || i < 0 || !gathering()) return;
  for (const c of list.slice(0, i)) { const p = voice.peers.get(c.id); if (!p || p.state !== 'connected' && !p.caller && performance.now() - p.tried > 3000) voice.call(c.id); }
}
function hangOut() {
  const on = !game && ready && room.place && document.body.dataset.stage === 'wait' && (lounge || gathering() > 0);
  if (on && !lounge) { lounge = new Lounge(lobby, { me: net.id, look: { ...look }, order: Math.max(0, (room.waiting || []).findIndex(c => c.id === net.id)), say: m => net.send({ t: 'hover', ...m }), tags: $('tags'), heard: l => sound.call(voiceOf(l), 0.35) }); document.activeElement?.blur?.(); }
  else if (!on && lounge) { lounge.dispose(); lounge = null; keys.clear(); Object.assign(stick, { on: false, x: 0, y: 0 }); }
  if (lounge && lounge.list !== room.waiting) lounge.crew(lounge.list = room.waiting || [], net.id); document.body.classList.toggle('lounge', !!lounge); return lounge;
}
function begin(m) {
  if (lounge) { lounge.dispose(); lounge = null; document.body.classList.remove('lounge'); }  if (game) { game.place = m.place; game.n = m.n; game.asked = null; if (m.route) { game.route = m.route; game.path = game.flyer.path = new FlockPath(world, m.route); } game.poopAt = performance.now() + m.wait * 1000; myTotal(m.total); game.beasts.set(m.beasts); game.snacks.set(m.snack); game.arena.sync(m.battles || []); game.hats.set(m.hats); setTimeout(() => { if (game?.flyer.cage && !game.arena.of(net.id)) game.flyer.cageOut(); }, 1500); for (const b of m.birds) { addBird(b); voice.call(b.id); } micState(); game.king = m.crown; game.links.set(m.allies); roster(); unpodium(); return; } // reconnected
  const scene = new THREE.Scene(), path = new FlockPath(world, m.route), terrain = new Terrain(renderer, world, world), clouds = new Clouds(cloudBase(world), { seed: 11, spread: 190 });
  const sky = makeSky(); scene.add(sky, terrain.group, clouds.mesh); const specks = new Specks(); scene.add(specks.mesh);
  const me = new Bird(look); scene.add(me.root); const flyer = new Flyer(world, path, me), cam = new ChaseCam(camera);
  game = { sky, town: m.place.name, n: m.n, route: m.route, scene, path, terrain, clouds, specks, me, flyer, cam, place: m.place, birds: new Map(), ribbons: new Ribbons(scene), hazards: [], start: performance.now(), sent: 0 };
  game.replay = new FlockCam(scene); game.links = new Links(scene); game.links.set(m.allies); game.arena = new Arena(scene); game.hats = new SpotHats(scene, touch ? 20 : 40); game.hats.set(m.hats); game.arena.sync(m.battles || []); game.reload = COOLDOWN; game.space = new Space(scene, m.place, $('planets')); game.spaceAt = m.space; game.space.claims = m.planets || {}; game.poop = new Droppings(scene, world, specks, sound); game.targets = new Landmarks(scene, world, $('marks')); game.beasts = new Beasts(scene, $('marks')); game.beasts.set(m.beasts); game.snacks = new Snacks(scene, $('marks')); game.snacks.set(m.snack); game.poopAt = performance.now() + m.wait * 1000; myTotal(m.total);
  if (!params.has('flat')) game.city = new City(scene, world, m.place, touch, () => { if (game) game.built = performance.now(); });
  for (const b of m.birds) { addBird(b, true); const p = voice.peers.get(b.id); if (!p || p.state !== 'connected' && !p.relay && performance.now() - p.tried > 4000) voice.call(b.id); } // most are already talking, from the lobby
  fit();
  for (const b of game.birds.values()) moveRemote(b, 0.016); flyer.flock = company(); if (flyer.flock.size === 1 && !flyer.flock.stray && flyer.flock.other) flyer.flock = { ...flyer.flock, lead: flyer.flock.other, onRoute: near2(game.path.at(flockTime()).pos, flyer.flock.other) }; // land beside your friends, wherever they are
  flyer.spawn(flockTime(), mySlot()); $('placeName').textContent = m.place.name; stage('fly'); micState(); roster(); sound.chime([440, 587, 740, 880], 0.08);
  const alone = !m.birds.length; alarm(`First to ${fmt(m.goal)} points wins!`, moved ? `Welcome to ${m.place.name}. A new round starts now.` : alone ? "You're flying solo. Go anywhere you like." : 'You joined the flock', 6500); moved = null; game.king = m.crown;
  if (!touch) world.sharpen(renderer); lobby.remove(turntable);
}
const flockTime = () => (net.now() - game.place.start) / 1000;
const ranks = () => [net.id, ...game.birds.keys()].sort();
const mySlot = () => ranks().indexOf(net.id);

/* ------------------------------------------------- company and travel */

const cloudBase = w => new FlockPath(w, { x: w.off.x, z: w.off.z, yaw: 0, t: 0 }).midAlt + 165;
const near2 = (a, b) => Math.hypot(a.x - b.x, a.z - b.z) < WARN;
/** Where everyone is, who the majority are, and whether this bird has strayed from them. */
function company() {
  const g = game, f = g.flyer, o = world.off, me = { id: net.id, n: g.n, x: f.pos.x, y: f.pos.y, z: f.pos.z, yaw: f.yaw, speed: f.speed, pts: g.pts }, all = [me];
  for (const b of g.birds.values()) { const s = b.buf[b.buf.length - 1]; if (!s || b.stale || b.downUntil > performance.now() || g.arena.of(b.id)) continue; const p = away() || !b.base ? { x: s[1] - o.x, y: s[2], z: s[3] - o.z } : b.base; all.push({ id: b.id, n: b.n, pts: b.pts, name: b.look.name, x: p.x, y: p.y, z: p.z, yaw: b.yaw ?? s[4], speed: b.speed }); }
  const up = f.cage || f.crashed ? [] : all.slice(1).filter(b => b.y > AIRLESS), gap = b => Math.hypot(b.x - me.x, b.y - me.y, b.z - me.z), pal = up.sort((a, b) => (b.id === f.chase) - (a.id === f.chase) || gap(a) - gap(b))[0]; f.pal = pal ? { id: pal.id, name: pal.name, pos: new THREE.Vector3(pal.x, pal.y, pal.z) } : null; // someone to visit in space
  if (f.cage) { const foe = rival(); g.stray = false; return { size: 1, stray: false, home: foe?.base ? foe.base.clone() : null, label: foe?.look.name || '', lead: null, onRoute: false, reachable: true, first: false }; } // nobody leaves a battle early
  if (f.pos.y > AIRLESS && !f.crashed) { // in space everyone roams free. The nearest friend up here is worth pointing at
    g.stray = false; g.back = null; return { to: null, size: 1, stray: false, home: pal ? new THREE.Vector3(pal.x, pal.y, pal.z) : null, label: pal?.name || 'Flock', lead: null, onRoute: false, reachable: false, first: false };
  } for (let i = all.length; --i;) if (all[i].y > AIRLESS) all.splice(i, 1); // and whoever is up there is not part of the flock down here
  if (f.orbit && !f.crashed) { g.stray = false; return { to: null, size: 1, stray: false, home: f.orbit.pos.clone(), label: 'Battle', lead: null, onRoute: false, reachable: true, first: false }; } // watching: free to go anywhere
  if (f.crashed) { // out of action: whoever is still flying is the flock to go back to
    const q = groups(all.slice(1)), team = q.main || q.all[0], path = g.path.at(flockTime()).pos; g.stray = false; if (!team) return { size: 1, stray: false, home: null, label: 'Flock', lead: null, onRoute: Math.hypot(path.x - me.x, path.z - me.z) < 3000, reachable: true };
    const c = middle(team); return { size: team.length + 1, stray: false, home: new THREE.Vector3(c.x, c.y, c.z), label: team.length > 1 ? 'Flock' : team[0].name, lead: leader(team), onRoute: near2(path, c), reachable: true };
  }
  const gr = groups(all, g.stray ? LINK - 60 : LINK), mine = gr.all.find(q => q.includes(me)), stray = !!gr.main && gr.main !== mine; g.stray = stray;
  if (stray) g.back = gr.main.map(q => q.id); // who the wind is taking this bird to: settled before it sets off, and kept until it lands
  const back = f.mode === 'return' && g.back ? all.filter(q => g.back.includes(q.id)) : [];
  if (back.length) { const c = middle(back); g.stray = true; return { size: back.length + 1, stray: true, home: new THREE.Vector3(c.x, c.y, c.z), label: 'Flock', lead: leader(back), onRoute: near2(g.path.at(flockTime()).pos, c), reachable: true }; }
  const team = stray ? gr.main : mine, apart = !stray && all.length > mine.length ? gr.all.filter(q => q !== mine).flat().sort((a, b) => Math.hypot(a.x - me.x, a.z - me.z) - Math.hypot(b.x - me.x, b.z - me.z))[0] : null;
  const c = middle(team), head = leader(mine), path = g.path.at(flockTime()).pos, onRoute = mine.some(q => Math.hypot(q.x - path.x, q.z - path.z) < 260) || near2(path, stray ? middle(mine) : c); // autopilot stays with its own group until then
  const home = team.length > 1 || stray ? new THREE.Vector3(c.x, c.y, c.z) : apart ? new THREE.Vector3(apart.x, apart.y, apart.z) : null;
  const pals = stray ? gr.main : mine.length > 1 ? mine.filter(q => q !== me) : apart ? gr.all.find(q => q.includes(apart)) : null, to = pals && { lead: leader(pals), onRoute: pals.some(q => Math.hypot(q.x - path.x, q.z - path.z) < 260) };
  return { to, size: mine.length, tied: gr.tie && mine.length === team.length, stray, home, label: apart && team.length < 2 ? apart.name : 'Flock', other: apart, lead: head === me ? null : head, onRoute, first: head === me, reachable: !stray || Math.max(Math.abs(c.x), Math.abs(c.z)) < 5200 };
}
/** Keep the detailed map under the bird (or under the friends it is being returned to), and the formation route with whoever is gliding. */
function travel(co) {
  const g = game, f = g.flyer, now = performance.now(), o = world.off, goal = (co.stray && f.grace < 5 || f.mode === 'down' && f.downFor < 9 && co.home) && f.dist > 4000 ? co.home : f.pos;
  if (f.auto && !f.homing && f.mode === 'fly' && co.first && !co.stray && !co.onRoute && now - (g.routeAt || -1e4) > 3000) { g.routeAt = now; const d = 60; net.send({ t: 'route', x: f.pos.x + o.x - Math.sin(f.yaw) * d, z: f.pos.z + o.z - Math.cos(f.yaw) * d, yaw: f.yaw }); }
  if (g.space.high) g.asked = null; const x = f.pos.x + o.x, z = f.pos.z + o.z; if (!g.space.high && (!g.asked || Math.hypot(x - g.asked.x, z - g.asked.z) > 200 && now - g.asked.t > 4000)) { g.asked = { x, z, t: now }; net.send({ t: 'near', x, z }); }
  const hurry = goal === f.pos ? Math.max(0, Math.min(1, (f.speed - 120) / 250)) : 0; // a stretch of map takes some 8 seconds to load, so at turbo speed ask early, for where the bird will be by then
  const c = f.space?.centre; if (g.space.high && (f.vel.y >= 0 && !f.homing || f.pos.y > 7600 || c && Math.hypot(f.pos.x - c.x, f.pos.z - c.z) > 3400)) return; // no map needed among the planets
  if (g.moving || now < (g.retry || 0) || Math.max(Math.abs(goal.x), Math.abs(goal.z)) < 3400 - 2050 * hurry || hurry && goal.x * Math.sin(f.yaw) + goal.z * Math.cos(f.yaw) > 0) return;
  const ahead = goal === f.pos ? 1200 + (Math.min(4000, f.speed * 8) - 1200) * hurry : 0, off = snap(goal.x + o.x - Math.sin(f.yaw) * ahead, goal.z + o.z - Math.cos(f.yaw) * ahead); if (off.x === o.x && off.z === o.z) return;
  g.moving = true; loadWorld({ ...g.place, k: world.k }, null, off, true).then(async w => { await w.warm(renderer); if (!touch && game === g) await Promise.race([w.sharpen(renderer), new Promise(r => { const left = () => 5400 - Math.max(Math.abs(f.pos.x), Math.abs(f.pos.z)), t0 = performance.now(), t = setInterval(() => { if (game === g && !w.sharp && goal === f.pos && left() > f.speed * 1.5 && performance.now() - t0 < 15000) return; clearInterval(t); r(); }, 200); })]); if (game === g) moveMap(w); else w.dispose(); }).catch(e => { console.warn('map', e.message); g.retry = performance.now() + 6000; }).finally(() => { g.moving = false; });
}
/** Switch to a freshly loaded map. Everything keeps its real position; only the numbers change. */
function moveMap(w) {
  const g = game, old = world, d = new THREE.Vector3(w.off.x - old.off.x, 0, w.off.z - old.off.z), before = g.terrain; world = w;
  g.terrain = new Terrain(renderer, w, w); if (governor.level) g.terrain.fit(governor.now); g.scene.remove(before.group); g.scene.add(g.terrain.group); g.path = new FlockPath(w, g.route); g.flyer.shift(d, w, g.path); g.me.root.position.sub(d); g.clouds.shift(d.x, d.z, cloudBase(w));
  for (const b of g.birds.values()) { b.base?.sub(d); b.root.position.sub(d); b.ribbons.shift(d); } g.ribbons.shift(d); g.specks.shift(d); g.arena.shift(d); g.poop.shift(d, w); g.city?.use(w); g.built = 1; g.targets.shift(w); camera.position.sub(d);
  setTimeout(() => { before.dispose(); old.dispose(); }, 1500); // once the new land has been drawn: it shares the old one's compiled shaders
  if (!touch) setTimeout(() => { if (world === w && !w.sharp) w.sharpen(renderer); }, 400);
}

function addBird({ id, n, bird, muted, s, down, total }, keep) {
  removeBird(id, keep); const b = new Bird(bird), el = document.createElement('div'); el.className = 'tag'; el.append(document.createElement('span')); el.firstChild.textContent = bird.name; $('tags').append(el);
  Object.assign(b, { id, n, pts: total || 0, look: bird, muted, buf: s ? [s] : [], el, ribbons: new Ribbons(game.scene), downUntil: performance.now() + (down || 0), speed: FLOCK_SPEED, call: 0 }); b.root.visible = false; game.scene.add(b.root); game.birds.set(id, b); roster();
}
function removeBird(id, keep) { const b = game?.birds.get(id); if (!keep) voice.drop(id); if (!b) return; game.scene.remove(b.root); b.ribbons.dispose(); b.el.remove(); game.birds.delete(id); roster(); }

/** The band you can hear from here. Phish carry a couple of miles; a city's own act plays softly all over town, and swells as you fly up to the venue. */
function band(g, p) { let best = 0, who = null; if (!g.space.high) for (const l of g.targets.list) { const act = /^(phish|act)-(.*)/.exec(l.id); if (!act) continue; const d = Math.hypot(l.x - p.x, l.z - p.z, (p.y - l.y) * 1.5), k = act[1] === 'phish' ? clamp(1.15 - d / 650, 0, 1) : Math.max(0.2 * clamp((3000 - d) / 700, 0, 1), clamp(1.1 - d / 850, 0, 1) ** 1.5); if (k > best) { best = k; who = act[1] === 'phish' ? 'phish' : act[2]; } } sound.jam(best, who); }
/** How busy it is below, 0 to 1: streets full of buildings, or a crowd of targets. Sets how lively the music is. */
function liveliness(g, p) {
  const ramp = (v, a, b) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); }, near = g.targets.list.reduce((n, l) => n + (!l.secret && !l.shy && Math.hypot(l.x - p.x, l.z - p.z) < 1500), 0);
  return Math.max(ramp(g.city?.density(p) || 0, 0.05, 0.2), ramp(near, 38, 65) * 0.8);
}
/** Remote birds are drawn slightly in the past, then carried forward by their own velocity. */
function moveRemote(b, dt) {
  const DELAY = 160, now = net.now() - game.place.start, at = now - DELAY, q = b.buf; while (q.length > 2 && q[1][0] <= at) q.shift(); if (!q.length) return; if (now - q[q.length - 1][0] > 5000) b.stale = true; else b.stale = false;
  const A = q[0], B = q[1] || A, t = B === A ? 0 : clamp((at - A[0]) / Math.max(B[0] - A[0], 1), 0, 1), p = new THREE.Vector3(lerp(A[1], B[1], t) - world.off.x, lerp(A[2], B[2], t), lerp(A[3], B[3], t) - world.off.z);
  const yaw = A[4] + wrapPi(B[4] - A[4]) * t, pitch = lerp(A[5], B[5], t), roll = A[6] + wrapPi(B[6] - A[6]) * t; b.speed = lerp(A[7], B[7], t); b.yaw = yaw; if (b.coast > 0 && b.speed < 60 && performance.now() - b.coastAt > 1500) b.coast = 0; // braked out of it
  const extra = clamp((at - A[0]) - (B[0] - A[0]) * t, 0, 700) + DELAY, v = b.speed * extra / 1000; p.x -= Math.sin(yaw) * Math.cos(pitch) * v; p.y += Math.sin(pitch) * v; p.z -= Math.cos(yaw) * Math.cos(pitch) * v; const going = new THREE.Vector3(-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)).multiplyScalar(b.speed);
  if ((b.trick.move?.about || game.arena.of(b.id)) && B !== A) { p.x += Math.sin(yaw) * Math.cos(pitch) * v; p.y -= Math.sin(pitch) * v; p.z += Math.cos(yaw) * Math.cos(pitch) * v; going.set(B[1] - A[1], B[2] - A[2], B[3] - A[3]).multiplyScalar(1000 / Math.max(B[0] - A[0], 20)).clampLength(0, 200); p.addScaledVector(going, extra / 1000); } // a U-turn, or dodging in a cage: not flying the way it faces
  if (!b.base || b.base.distanceTo(p) > 60) { b.base = p.clone(); b.root.visible = true; } else { const est = b.base.clone().addScaledVector(going, dt); b.base.copy(est.lerp(p, 1 - Math.exp(-dt * 9))); }
  b.root.position.copy(b.base); b.root.rotation.set(pitch, yaw, roll); b.grown = (b.grown || 1) + ((game.arena.of(b.id) ? Math.max(1, loom(b.base.distanceTo(camera.position)) * 1.3 / b.sp.size) : 1) - (b.grown || 1)) * Math.min(1, dt * 5); b.root.scale.setScalar(b.grown); b.trick.apply(dt, b.root, yaw); b.call = Math.max(0, b.call - dt * 2.4); const lvl = b.muted ? 0 : voice.peers.get(b.id)?.level || 0; b.level = lvl;
  b.animate(dt, { flap: B[8], tuck: Math.min(1, B[9]), stand: B[9] > 1.5 ? 1 : 0, mouth: Math.max(lvl * 1.3, Math.sin(Math.min(1, b.call) * Math.PI)), bank: clamp(roll, -1, 1), pitch }); b.ribbons.update(b, clamp((b.speed - 58) / 60, 0, 0.55) + Math.max(0, Math.abs(roll) - 0.7) * 0.4 + b.trick.power * 0.8, camera.position, dt);
}

/* ------------------------------------------------------------- controls */

const keys = new Set(), stick = { on: false, x: 0, y: 0 }; let lastTap = {}, invert = (() => { try { return localStorage.flockInvert === '1'; } catch { return false; } })(), tapFlap = 0, tDive = false, tSlow = false;
const flipUpDown = on => { invert = $('invert').checked = on; try { localStorage.flockInvert = on ? '1' : ''; } catch {} }; // remembered on this browser
$('invert').checked = invert; $('invert').onchange = e => flipUpDown(e.target.checked);
const typing = () => /INPUT|TEXTAREA/.test(document.activeElement?.tagName) && document.activeElement.type !== 'checkbox';
addEventListener('keydown', e => {
  if (lounge && !game) {
    if (typing() || e.metaKey || e.ctrlKey || e.altKey) return; if (/^(Space|Arrow)/.test(e.code)) { e.preventDefault(); if (document.activeElement !== document.body) document.activeElement.blur(); } if (e.repeat) return; keys.add(e.code);
    const now = performance.now(), k = { KeyA: 'rollL', ArrowLeft: 'rollL', KeyD: 'rollR', ArrowRight: 'rollR', KeyW: 'frontflip', ArrowUp: 'frontflip', KeyS: 'uturn', ArrowDown: 'uturn' }[e.code]; if (k) { if (now - (lastTap[k] || 0) < 230) lounge.doTrick(k); lastTap[k] = now; }
    if (/^Digit[1-7]$/.test(e.code)) lounge.doTrick(Object.keys(TRICKS).find(k => TRICKS[k].key === e.code[5])); if (e.code === 'KeyQ') lounge.doTrick('rollL'); if (e.code === 'KeyE') lounge.doTrick('rollR'); if (e.code === 'KeyC') { lounge.call(); sound.call(voiceOf(look), 0.6); } if (e.code === 'KeyI') flipUpDown(!invert); if (e.code === 'KeyM') $('mic').click(); if (e.code === 'KeyN') $('sound').click(); return;
  }
  if (picking && e.code === 'Escape') return stopPicking(); if (!game || picking || (board.open && e.code !== 'KeyL') || typing() || game.over && !/^Key[MN]$/.test(e.code) || e.metaKey || e.ctrlKey || e.altKey) return; if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) { e.preventDefault(); if (document.activeElement !== document.body) document.activeElement.blur(); }
  if (e.repeat) return; keys.add(e.code); const f = game.flyer, now = performance.now(), side = { KeyA: 'rollL', ArrowLeft: 'rollL', KeyD: 'rollR', ArrowRight: 'rollR', KeyW: 'frontflip', ArrowUp: 'frontflip', KeyS: 'uturn', ArrowDown: 'uturn' }[e.code];
  if (side) { if (now - (lastTap[side] || 0) < 230) f.doTrick(side); lastTap[side] = now; }
  if (/^Digit[1-7]$/.test(e.code)) f.doTrick(Object.keys(TRICKS).find(k => TRICKS[k].key === e.code[5]));
  ({ KeyQ: () => f.doTrick('rollL'), KeyE: () => f.doTrick('rollR'), Space: press, KeyL: () => board.toggle(), KeyT: () => $('tricks').click(), Escape: () => { if (unlock()) return; trickMenu(false); controlList(false); }, KeyH: () => $('controls').click(), KeyF: goBack, KeyB: () => f.cage || $('rebird').click(), KeyV: () => f.cage || $('radarBtn').click(), KeyZ: () => { if (radar.on && !f.cage) radar.zoom(); }, KeyM: () => $('mic').click(), KeyC: () => unlock() || $('call').click(), KeyN: () => $('sound').click(), KeyI: () => { flipUpDown(!invert); toast(invert ? 'Up and down swapped' : 'Up and down back to normal'); } })[e.code]?.();
});
addEventListener('keyup', e => { keys.delete(e.code); if (e.code === 'Space') letGo(); }); addEventListener('blur', () => { keys.clear(); stick.on = false; hold = null; });
let pt = null;
/* Two fingers on the globe: spread to zoom, move to turn. */
const fingers = new Map(), spreadOf = () => { const [a, b] = [...fingers.values()]; return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, d: Math.max(20, Math.hypot(a.x - b.x, a.y - b.y)) }; };
canvas.addEventListener('pointerdown', e => { if (e.pointerType === 'touch') { if (e.isPrimary) fingers.clear(); fingers.set(e.pointerId, { x: e.clientX, y: e.clientY }); } });
for (const k of ['pointerup', 'pointercancel']) addEventListener(k, e => fingers.delete(e.pointerId));
function pinch(e) {
  const f = fingers.get(e.pointerId); if (!f) return false; if (document.body.dataset.stage !== 'choose' || fingers.size !== 2) { f.x = e.clientX; f.y = e.clientY; return false; }
  const a = spreadOf(); f.x = e.clientX; f.y = e.clientY; const b = spreadOf(); globe.zoom(b.d / a.d, b.x - W / 2, b.y - H / 2); globe.drag(b.x - a.x, b.y - a.y); if (pt) { pt.sx = -1e4; const p = fingers.get(pt.id); if (p) { pt.x = p.x; pt.y = p.y; } } return true; // never ends as a tap
}
for (const [id, by] of [['zoomIn', 2], ['zoomOut', 0.5]]) $(id).onclick = () => globe.zoom(by);
canvas.addEventListener('pointerdown', e => { if (pt) return; canvas.setPointerCapture(e.pointerId); pt = { id: e.pointerId, x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, orbit: e.button === 2 }; if ((game && !picking || lounge) && !pt.orbit) Object.assign(stick, { on: true, x: 0, y: 0 }); document.activeElement?.blur?.(); });
canvas.addEventListener('pointermove', e => {
  if (pinch(e)) return; if (!pt || e.pointerId !== pt.id) return; const dx = e.clientX - pt.x, dy = e.clientY - pt.y; pt.x = e.clientX; pt.y = e.clientY; const r = Math.min(W, H) * 0.2;
  if (!game && !lounge || picking) { if (document.body.dataset.stage === 'choose') globe.drag(dx, dy); else turnV = dx * 0.6; if (document.body.dataset.stage === 'design') turn += dx * 0.009; }
  else if (pt.orbit) { if (game) game.cam.orbit -= dx * 0.006; } else { stick.x = clamp((pt.x - pt.sx) / r, -1, 1); stick.y = clamp((pt.sy - pt.y) / r, -1, 1); }
});
canvas.addEventListener('pointermove', e => { if (e.pointerType === 'mouse') canvas.style.cursor = document.body.dataset.stage === 'choose' && globe.hover(e.clientX, e.clientY) ? 'pointer' : ''; });
const release = e => { if (!pt || e.pointerId !== pt.id) return; if ((!game || picking) && document.body.dataset.stage === 'choose' && Math.hypot(e.clientX - pt.sx, e.clientY - pt.sy) < 6) { const r = new THREE.Raycaster(); r.setFromCamera(new THREE.Vector2(e.clientX / W * 2 - 1, 1 - e.clientY / H * 2), camera); globe.tap(e.clientX, e.clientY, e.pointerType === 'touch', r); } pt = null; Object.assign(stick, { on: false, x: 0, y: 0 }); };
canvas.addEventListener('pointerup', release); canvas.addEventListener('pointercancel', release); canvas.addEventListener('contextmenu', e => e.preventDefault());
// Two quick taps anywhere on a touch screen: front flip, with its burst of speed. Works with a second finger while the first one steers.
const downs = new Map(); let tapped = null;
canvas.addEventListener('pointerdown', e => { if (e.pointerType === 'touch') downs.set(e.pointerId, { x: e.clientX, y: e.clientY, t: performance.now() }); });
canvas.addEventListener('pointercancel', e => { downs.delete(e.pointerId); tapped = null; });
canvas.addEventListener('pointerup', e => {
  const d = downs.get(e.pointerId), now = performance.now(); downs.delete(e.pointerId); if (!d || !(lounge && !game) && (!game || picking || game.over || document.body.dataset.stage !== 'fly')) return;
  if (now - d.t > 260 || Math.hypot(e.clientX - d.x, e.clientY - d.y) > 16) { tapped = null; return; } // a hold or a drag
  tapFlap = now + 700; if (tapped && now - tapped.t < 340 && Math.hypot(e.clientX - tapped.x, e.clientY - tapped.y) < 80) { tapped = null; if (!game) return lounge.doTrick('frontflip'); const f = game.flyer; if (f.mode === 'fly') { f.auto = f.homing = false; f.idle = 0; f.doTrick('frontflip'); } } else tapped = { x: e.clientX, y: e.clientY, t: now };
});
canvas.addEventListener('wheel', e => { if (document.body.dataset.stage === 'choose') return globe.zoom(Math.exp(-clamp(e.deltaY * (e.deltaMode ? 30 : 1), -300, 300) * (e.ctrlKey ? 0.01 : 0.0022)), e.clientX - W / 2, e.clientY - H / 2); if (game) game.cam.zoom = clamp(game.cam.zoom * Math.exp(e.deltaY * 0.001), 0.6, 3); }, { passive: true });
for (const [id, set] of [['tDive', v => tDive = v], ['tSlow', v => tSlow = v]]) { $(id).onpointerdown = e => { e.target.setPointerCapture(e.pointerId); set(true); }; $(id).onpointerup = $(id).onpointercancel = () => set(false); }
const padHeld = {};
function readInput() {
  if (game?.over) { game.flyer.auto = true; return { x: 0, y: 0 }; }
  const k = (...c) => c.some(x => keys.has(x)) ? 1 : 0, curve = v => Math.sign(v) * Math.pow(Math.abs(v), 1.3); let x = k('KeyD', 'ArrowRight') - k('KeyA', 'ArrowLeft'), y = k('KeyW', 'ArrowUp') - k('KeyS', 'ArrowDown'), flap = !!k('KeyR') || performance.now() < tapFlap, dive = !!k('ShiftLeft', 'ShiftRight') || tDive, slow = !!k('KeyX') || tSlow;
  if (stick.on) { x ||= curve(stick.x); y ||= curve(stick.y); }
  for (const g of navigator.getGamepads?.() || []) if (g?.connected) { const d = v => Math.abs(v) < 0.14 ? 0 : v; x ||= d(g.axes[0]); y ||= -d(g.axes[1]); flap ||= g.buttons[0]?.pressed || g.buttons[7]?.pressed; dive ||= g.buttons[1]?.pressed; slow ||= g.buttons[6]?.pressed; [[4, 'rollL'], [5, 'rollR'], [3, 'backflip'], [2, 'frontflip'], [12, 'loop'], [13, 'corkscrew'], [14, 'helicopter'], [15, 'rodeo']].forEach(([i, k]) => { const p = g.buttons[i]?.pressed; if (p && !padHeld[i]) (game?.flyer || lounge).doTrick(k); padHeld[i] = p; }); }
  return { x, y: invert ? -y : y, flap, dive, slow };
}
function goBack() {
  const f = game.flyer; if (f.mode !== 'fly') return; f.idle = 0; if (f.cage) return toast('No way out until the battle is over', 2200);
  if (f.orbit) { f.homing = false; f.auto = true; return toast('Circling the cage. Steer any time to take over.', 3000); }
  if (f.homing) { f.homing = false; f.auto = false; return toast('You have control'); }
  if (f.pos.y > AIRLESS && f.space) { f.homing = true; f.auto = false; return toast('Flying you back to Earth. Steer any time to take over.', 5000); }
  if (!f.flock?.to && f.pal) { f.chase = f.pal.id; f.homing = true; f.auto = false; return toast(`Flying you up to ${f.pal.name}. Steer any time to take over.`, 5000); }
  if (!f.flock?.to) return toast(game.birds.size ? 'Nobody to fly to just now. Try again in a moment.' : "You're flying solo, so there's no flock to go back to.");
  f.homing = f.auto = true; if (f.dist > 170) toast(`Flying you back to ${f.flock.label === 'Flock' ? 'the flock' : f.flock.label}. Steer any time to take over.`, 5000);
}
document.addEventListener('pointerdown', e => { const c = $('credit'); if (c.open && !c.contains(e.target)) c.open = false; }); $('credit').addEventListener('toggle', () => document.activeElement?.blur?.());

/* ------------------------------------------------------------------ HUD */

let toastT; function toast(s, ms = 3200) { const t = $('toast'); t.textContent = s; t.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), ms); }
voice.after = id => String(net.id) > String(id); voice.onecho = why => { micState(); toast(`Your mic was making ${why === 'echo' ? 'an echo' : 'feedback'}, so it's muted. Headphones fix it.`, 9000); };
$('waitMic').onclick = () => { $('waitMic').blur(); $('mic').click(); };
function micState() { const on = !voice.muted; $('mic').classList.toggle('on', on); $('mic').classList.toggle('cut', !on); $('mic').lastElementChild.textContent = on ? 'Mic on' : 'Mic off'; $('waitMic').textContent = on ? 'Mic on' : 'Mic off'; $('waitMic').classList.toggle('off', !on); net.send({ t: 'mic', muted: !on }); if (game) roster(); }
$('mic').onclick = async () => { if (!voice.muted) voice.mute(); else { try { await voice.enable(); } catch (e) { console.warn('mic', e.name, e.message); toast(await voice.trouble(e), 14000); } } micState(); };
const trickMenu = open => { $('trickMenu').classList.toggle('show', open); $('tricks').setAttribute('aria-expanded', open); };
$('tricks').onclick = () => { controlList(false); trickMenu(!$('trickMenu').classList.contains('show')); };
for (const [k, m] of Object.entries(TRICKS)) { const b = document.createElement('button'), s = document.createElement('span'), q = document.createElement('kbd'); s.textContent = k === 'rollL' ? 'Barrel roll left' : k === 'rollR' ? 'Barrel roll right' : m.name; q.textContent = m.key || (k === 'rollL' ? 'Q' : 'E'); b.append(s, q); b.onclick = () => { game.flyer.doTrick(k); b.blur(); }; $('trickMenu').append(b); }
let trickT; function trickName(combo) { const el = $('trickName'), n = combo.length; el.children[0].textContent = TRICKS[combo[n - 1]].name; el.children[1].textContent = n > 1 ? `${n} in a row` : ''; el.classList.remove('pop'); void el.offsetWidth; el.classList.add('pop'); clearTimeout(trickT); trickT = setTimeout(() => el.classList.remove('pop'), 1700); }
$('home').onclick = goBack; $('call').onclick = () => { net.send({ t: 'call' }); game.myCall = 1; sound.call(voiceOf(game.me.look), 0.6); };
$('sound').onclick = () => { const on = sound.toggle(); $('sound').classList.toggle('cut', !on); $('sound').lastElementChild.textContent = on ? 'Sound' : 'Sound off'; };
const controlList = open => { $('controlList').classList.toggle('show', open); $('controls').setAttribute('aria-expanded', open); if (open) { trickMenu(false); $('controlList').classList.toggle('padded', [...navigator.getGamepads?.() || []].some(g => g?.connected)); } };
$('controls').onclick = () => controlList(!$('controlList').classList.contains('show')); $('controlsClose').onclick = () => controlList(false);
function squawk(b) { b.call = 1; const { vol, pan } = hear(b.root.position); sound.call(voiceOf(b.look), vol, pan); }
function hear(p) { const d = p.distanceTo(camera.position), r = new THREE.Vector3(1, 0, 0).applyQuaternion(camera.quaternion), v = p.clone().sub(camera.position).normalize(); return { d, vol: clamp(1 - d / 500, 0.06, 0.7), pan: clamp(v.dot(r), -1, 1) }; }
const tally = () => [game.pts || 0, ...[...game.birds.values()].map(b => b.pts || 0)].join();
function roster() {
  if (!game) return; const ul = $('roster'); ul.textContent = ''; const row = (name, muted, id, pts = 0) => { const li = document.createElement('li'), b = document.createElement('button'), s = document.createElement('span'), i = document.createElement('i'), n = document.createElement('b'); s.textContent = name; const team = game.arena?.side(id || net.id)?.team; if (team != null) s.className = `on ${TEAMS[team].toLowerCase()}`; n.textContent = fmt(pts); n.title = 'Points'; b.append(s, n, i); if (muted) b.className = 'off'; const who = id || net.id, mine = game.links?.mate(net.id); if (game.links?.traitors.has(who)) b.classList.add('traitor'); else if (game.links?.mate(who)) b.classList.add('bond', who === mine || mine && who === net.id ? 'mine' : 'theirs'); b.title = id ? 'Click to silence or hear this bird' : 'You'; if (id) { if (voice.peers.get(id)?.volume === 0) b.classList.add('hush'); b.onclick = () => { const p = voice.peers.get(id); if (p) { p.volume = p.volume ? 0 : 1; b.classList.toggle('hush', !p.volume); } }; } li.append(b); ul.append(li); return i; };
  // most points on top; level scores stay in the order people joined
  const all = [{ n: game.n ?? 0, pts: game.pts || 0 }, ...[...game.birds.values()].map(b => ({ n: b.n, pts: b.pts || 0, b }))].sort((p, q) => q.pts - p.pts || p.n - q.n);
  game.meters = all.map(({ b, pts }) => b ? [row(b.look.name, b.muted, b.id, pts), b] : [row(look.name + ' (you)', voice.muted, null, pts), null]); game.tally = tally();
}
const POINTS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'], letters = [...document.querySelectorAll('#compass [data-dir]')];
/** North is -z on the map, so a yaw of 0 faces north and turning right lowers it. */
function compass(f) {
  const turn = f.yaw * 180 / Math.PI, deg = ((Math.round(-turn) % 360) + 360) % 360, home = f.home?.pos; $('rose').setAttribute('transform', `rotate(${turn.toFixed(1)})`); for (const l of letters) l.setAttribute('transform', `rotate(${(-turn).toFixed(1)})`);
  $('facing').textContent = POINTS[Math.round(deg / 45) % 8]; $('degrees').textContent = `${deg}°`;
  const b = game.beasts.nearest(f.pos, world.off), near = b && b.d < 2600; $('beastDot').style.display = near ? '' : 'none'; if (near) $('beastDot').setAttribute('transform', `rotate(${(Math.atan2(b.x - f.pos.x, f.pos.z - b.z) * 180 / Math.PI).toFixed(1)})`);
  const s = game.snacks.it; $('snackDot').style.display = s && !s.gone ? '' : 'none'; if (s) $('snackDot').setAttribute('transform', `rotate(${(Math.atan2(s.x - world.off.x - f.pos.x, f.pos.z - s.z + world.off.z) * 180 / Math.PI).toFixed(1)})`);
  const far = home && f.dist > 60; $('flockDot').style.display = far ? '' : 'none'; if (far) $('flockDot').setAttribute('transform', `rotate(${(Math.atan2(home.x - f.pos.x, f.pos.z - home.z) * 180 / Math.PI).toFixed(1)})`);
}
function hud(t) {
  compass(game.flyer); battleHud(t); if (game.tally !== tally()) roster();
  const f = game.flyer, co = f.flock, w = $('warning'), v = new THREE.Vector3();
  const word = f.peak && !f.perch ? 'Land' : 'Slow'; if ($('tSlow').textContent !== word) $('tSlow').textContent = word;
  $('stats').textContent = `${Math.round((f.cage ? f.vel.length() : f.speed) * 1.35 * MPH)} mph, ${Math.round(Math.max(0, f.pos.y) / world.k * FEET).toLocaleString('en-US')} ft up`;
  $('home').classList.toggle('on', !!f.homing); const up = f.pos.y > AIRLESS; $('home').classList.toggle('dim', !game.birds.size && !up); const way = up ? 'To Earth' : f.pal && !f.flock?.to ? 'To friend' : 'To flock'; if (game.homeUp !== way) { game.homeUp = way; $('home').lastElementChild.textContent = way; } $('mic').style.setProperty('--v', voice.level); for (const [i, b] of game.meters || []) i.style.setProperty('--v', b ? b.level || 0 : voice.level);
  const away = f.mode === 'fly' && co.stray && !f.homing, back = f.mode === 'return', down = f.mode === 'down'; w.classList.toggle('show', away || back || down); w.classList.toggle('down', down);
  if (down) { w.children[0].textContent = f.landed ? `Back in the air in ${Math.ceil(f.downFor)}` : `Hit by ${game.by}!`; w.children[1].textContent = f.landed ? '' : 'Brace for landing'; w.children[2].style.display = f.landed ? '' : 'none'; w.querySelector('i').style.transform = `scaleX(${1 - f.downFor / DOWN})`; }
  if (away) { w.children[0].textContent = f.flock.tied ? 'The other group has more points' : "You're losing the flock"; w.children[1].textContent = f.grace > 0 ? `${f.flock.tied ? 'Rejoin them' : 'Turn back'}, or the wind will carry you to them in ${Math.ceil(f.grace)}` : 'The wind is coming for you'; w.children[2].style.display = ''; w.querySelector('i').style.transform = `scaleX(${f.grace / GRACE})`; }
  if (back) { w.children[0].textContent = 'The wind has you'; w.children[1].textContent = game.birds.size ? 'Carrying you back to your friends' : 'Back up you go'; w.children[2].style.display = 'none'; }
  const arrow = $('homeArrow'); const foe = f.cage && f.home && (v.copy(f.home.pos).project(camera), v.z > 1 || Math.abs(v.x) > 0.97 || Math.abs(v.y) > 0.97); if (f.home && (foe || !f.cage && f.dist > (f.orbit ? f.orbit.r + 170 : 170)) && !back) {
    v.copy(f.home.pos).project(camera); const behind = v.z > 1; let x = v.x, y = v.y; if (behind) { x = -x; y = -y; } const off = behind || Math.abs(x) > 0.86 || Math.abs(y) > 0.78; let ang = 180; if (off) { const k = Math.max(Math.abs(x) / 0.86, Math.abs(y) / 0.72); x /= k; y /= k; ang = Math.atan2(x * W, y * H) * 180 / Math.PI; } else y += 0.07;
    arrow.style.display = 'block'; arrow.style.transform = `translate(${(x * 0.5 + 0.5) * W}px, ${(0.5 - y * 0.5) * H}px)`; arrow.firstElementChild.style.transform = `rotate(${ang}deg)`; arrow.lastElementChild.textContent = `${co.label}, ${far(f.dist)}`;
  } else arrow.style.display = 'none';
  const own = game.tag ||= (() => { const e = document.createElement('div'); e.className = 'tag'; e.append(document.createElement('span')); $('tags').append(e); return e; })(); if (f.cage) own.firstChild.textContent = look.name || 'You'; // your own name shows too, in your team's colours
  for (const b of [...game.birds.values(), { id: net.id, el: own, root: game.me.root, sp: game.me.sp, own: true, level: voice.level }]) { const s = game.arena.side(b.id), k = b.el.classList; k.toggle('red', s?.team === 0); k.toggle('blue', s?.team === 1); k.toggle('out', !!s?.out); k.toggle('bond', !f.cage && !b.own && game.links.mate(net.id) === b.id); k.toggle('traitor', game.links.traitors.has(b.id)); if (b.own && !f.cage) { b.el.style.display = 'none'; continue; } v.copy(b.root.position); v.y += 1.1 * b.sp.size * (b.grown || 1); const d = v.distanceTo(camera.position); v.project(camera); const show = b.root.visible && v.z < 1 && d < 1500; b.el.style.display = show ? '' : 'none'; if (show) { b.el.style.transform = `translate(${(v.x * 0.5 + 0.5) * W}px, ${(0.5 - v.y * 0.5) * H}px) scale(${clamp(22 / d, 0.72, 1.1)})`; b.el.classList.toggle('talk', b.level > 0.12); } }
  $('help').classList.toggle('gone', performance.now() - game.start > 24000);
}

/* --------------------------------------------------------------- points */

const fmt = n => n.toLocaleString('en-US'), say = s => s.replace(/\.$/, '');
const the = m => (m.kind === 'landmark' && /^(statue|museum|temple|headquarters|cathedral|palace)\b|\b(building|museum|zoo|watchtower|monument|lighthouse|national archives)$/i.test(m.what) ? 'the ' : '') + m.what;
const myTotal = n => { game.pts = n; $('score').textContent = `${fmt(n)} points`; };
const poopWait = () => Math.max(0, (game.poopAt - performance.now()) / 1000);
const reloaded = () => { game.reload = game.flyer.cage ? (performance.now() < (game.rapid || 0) ? PERKS.rapid.reload : RELOAD) : COOLDOWN; game.poopAt = performance.now() + game.reload * 1000; };
/* Tap to drop, hold to fling. */
let hold = null;
function press() { if (game?.flyer.mode === 'fly' && !hold) hold = { t: performance.now(), from: game.me.root.position.clone(), vel: dropVelocity(game.flyer), world }; }
/** Not looking for a fight: let go of the bird in the sights, and aim this throw at the ground. A second time puts the throw away. */
function unlock() { if (!hold || !game || game.flyer.cage) return false; if (hold.free) hold = null; else { const had = $('lock').classList.contains('show') && !$('lock').classList.contains('free'); hold.free = true; if (had) sound.chime([587, 392], 0.05); } return true; }
/** How hard a held throw would be, 0 to 1. Null for a quick tap. */
const charge = () => { if (!hold) return null; const now = performance.now(); return now - hold.t < TAP * 1000 ? null : clamp((now - Math.max(hold.t + TAP * 1000, game.poopAt)) / 1000 / (game.flyer.cage ? CAGE_FULL : FULL), 0, 1); };
const lobVelocity = (f, c) => dropVelocity(f).addScaledVector(forward(f.yaw, f.pitch), 18 + 70 * c).add({ x: 0, y: 5 + 22 * c, z: 0 });
/** Everyone on the other team still flying. */
const foes = () => { const b = game.arena.of(net.id), me = b?.sides.find(s => s.id === net.id); return me ? b.sides.filter(s => s.team !== me.team && !s.out).map(s => game.birds.get(s.id)).filter(Boolean) : []; };
/** The nearest of them. Sticks with one until another is clearly closer. */
function rival() { const p = game.flyer.pos, d = b => (b.base?.distanceTo(p) ?? 1e9) - (b.id === game.foe ? 30 : 0), b = foes().sort((a, b) => d(a) - d(b))[0]; game.foe = b?.id; return b; }
function locked() { // the bird in the sights
  const f = game.flyer, now = performance.now(), out = !f.cage && game.arena.side(net.id), list = (f.cage || out ? [] : [...game.birds.values()]).filter(b => b?.root.visible && !b.stale && b.downUntil < now).map(b => ({ id: b.id, pos: b.root.position, b })), mate = game.links.mate(net.id), friend = list.find(b => b.id === mate);
  if (f.cage || hold?.free || game.space.high) return null; for (const h of game.hazards) if (h.info.pack && h.group.visible) h.parts.forEach((p, i) => { if (!p.fall && !p.gone) list.push({ id: 'r' + i, pos: p.pos, h, i }); });
  const best = sights(list.filter(b => b !== friend), f.pos, camera); if (best || !friend || !hold || game.arena.of(mate) || now < Math.max(hold.t + TAP * 1000, game.poopAt) + (FULL + NERVE) * 1000) return best;
  const s = sights([friend], f.pos, camera); if (!s || !hold.stab && (Math.abs(s.x) > 0.35 || Math.abs(s.y) > 0.45)) return null; hold.stab = true; return { ...s, stab: true }; // held on past the hardest throw, with nobody else in view: they mean it
}
function letGo() {
  const c = charge(), was = hold, aim = was && game && !picking && !game.flyer.cage && c != null ? locked() : null; hold = null; if (!was || !game || picking) return;
  if (game.flyer.cage) { if (game.flyer.mode !== 'fly' || poopWait() > 0) return; const p = game.me.root.position; reloaded(); net.send({ t: 'fling', from: [p.x + world.off.x, p.y, p.z + world.off.z], charge: c || 0 }); return sound.poop({ charge: c || 0, flat: true, time: 0.5 }); } // straight across
  if (c == null) return poop(null, was.world === world ? was : null); // a tap drops from where the key went down, just as the ring showed
  const f = game.flyer, w = poopWait(); if (f.mode !== 'fly') return; if (w > 0) return toast(`Not ready yet. ${Math.ceil(w)} seconds to go.`, 1600); if (!aim) return poop(lobVelocity(f, c), null, c, was.free);
  const p = game.me.root.position, o = world.off; if (aim.h) { // lead a rival bird: it will be further along by the time this gets there
    const from = [p.x + o.x, p.y, p.z + o.z], T = flockTime() - aim.h.at, gap = q => Math.hypot(q.x - from[0], q.y - from[1], q.z - from[2]); let q = aim.h.ahead(aim.i, T); for (let k = 0; k < 4; k++) q = aim.h.ahead(aim.i, T + airtime(gap(q), c));
    q.y = Math.max(q.y, world.land(q.x - o.x, q.z - o.z) + 24); reloaded(); net.send({ t: 'fling', raven: [aim.h.id, aim.i], from, aim: q.toArray(), charge: c }); return sound.poop({ charge: c, time: airtime(gap(q), c), peak: 0.5 });
  } let floor = -1e9; for (let i = -10; i <= 10; i++) for (let j = -10; j <= 10; j++) if (i * i + j * j < 101) floor = Math.max(floor, world.surface(aim.pos.x + i * 33, aim.pos.z + j * 33)); // so a cage can clear whatever is below
  reloaded(); net.send({ t: 'fling', to: aim.id, from: [p.x + o.x, p.y, p.z + o.z], charge: c || 0, floor }); sound.poop({ charge: c || 0, time: airtime(aim.d, c || 0), peak: 0.5 });
}
function struck(m) {
  const g = game, b = m.to === net.id ? g.me : g.birds.get(m.to), me = m.id === net.id, own = m.to === net.id, name = id => id === net.id ? 'You' : g.birds.get(id)?.look.name || 'Someone';
  g.arena.settle(m.id, m.to, true, m.shot); if (m.via === 'drop') g.poop.lose(m.id); if (m.battle) g.arena.set(m.battle); if (!b) return;
  g.arena.stain(b); const p = b.root.position, h = hear(p); const n = m.battle?.sides.find(s => s.id === m.to)?.got || 0, hard = n > 0 && !m.blocked; g.specks.add(p.clone(), new THREE.Vector3(0, 3, 0), 7, 0.12, 0.8, 22, 10); if (hard) wallop(b, n, m.out, me, own, h); else sound.splat(own ? 0.7 : Math.max(h.vol, me ? 0.45 : 0)); if (own) { g.flyer.roll += Math.random() < 0.5 ? -1 : 1; g.myCall = 1; sound.call(voiceOf(g.me.look), 0.4); } else squawk(b);
  if (m.blocked) { sound.chime([1175, 1568], 0.06); if (me || own) toast(own ? 'Your shield took it' : `${name(m.to)}'s shield took it`, 1800); return; }
  if (own && m.battle) g.flyer.slide = (Math.random() < 0.5 ? -1 : 1) * 55; // knocked aside
  if (m.truce && me) return toast(`${name(m.to)} is having a breather. Try again in a bit.`, 3500); if (!m.battle) return;
  if (m.out && m.battle.sides.length === 2) return; // the result says it all
  if (m.out) { sound.chime(own ? [523, 440, 349] : [784, 988, 1175], 0.08); toast(own ? "You're out! Fly where you like, or stay and watch." : me ? `You knocked out ${name(m.to)}!` : `${name(m.to)} is out`, own ? 5000 : 2600); if (own && g.flyer.cage) knockedOut(); return; }
  if (me) { sound.chime([659, 880], 0.1); toast(`You hit ${name(m.to)}. ${HITS - n} to go!`, 2400); } else if (own) toast(`${name(m.id)} hit you. ${HITS - n} more and you're out!`, 2600);
}
/** A hit that counts: the bird reels, the camera feels it, and the last one is the biggest. */
function wallop(b, n, out, me, own, h) {
  sound.smack(n, out, own ? 1 : me ? 0.95 : h.vol * 0.8, own ? 0 : h.pan); b.hit(out); const p = b.root.position; game.specks.add(p.clone(), new THREE.Vector3(0, 2, 0), out ? 20 : 13, out ? 0.34 : 0.24, out ? 1.3 : 0.8, out ? 70 : 34, 12); if (!me && !own) return;
  if (!calm) game.cam.jolt = Math.max(game.cam.jolt, own ? (out ? 2.4 : 1.6) : out ? 1.5 : 0.6 + 0.15 * n); navigator.vibrate?.(out ? [40, 40, 90] : own ? 60 : 30); if (!me) return;
  const v = p.clone().project(camera), e = $('hitMark'); if (v.z > 1) return; e.style.left = `${(v.x * 0.5 + 0.5) * W}px`; e.style.top = `${(0.5 - v.y * 0.5) * H}px`; e.className = ''; void e.offsetWidth; e.className = out ? 'show out' : 'show';
}
function battle({ battle: b, again, stab, by, on }) {
  const g = game, f = g.flyer, me = b.sides.find(s => s.id === net.id), o = world.off; g.arena.set(b); for (const s of b.sides) { const q = g.birds.get(s.id); if (q) q.downUntil = 0; }
  if (stab) sound.stab(); if (!me || me.out) { if (!again) { toast(stab ? `${called(by)} stabbed ${called(on)} in the back!` : b.sides.length === 2 ? `${b.sides[0].name} and ${b.sides[1].name} are in a poop battle! Fling poop at either one to join in.` : 'A poop battle has started! Press To flock to go and watch.', 6000); sound.chime([392, 494, 587], 0.09); } return; }
  const left = b.at + READY - flockTime(), k = corner(b, net.id), fly = again && left < FACE ? 0.6 : Math.max(0.3, left - FACE); hold = null; g.rapid = 0; g.counted = null; f.orbit = null; board.close(); trickMenu(false); $('alarm').classList.remove('show');
  f.cageIn({ pos: new THREE.Vector3(b.x - o.x, b.y, b.z - o.z), r: b.r, yaw: k.yaw }, { pos: new THREE.Vector3(k.x - o.x, k.y, k.z - o.z), yaw: k.yaw }, fly, Math.max(0, left - fly)); g.reload = READY; g.poopAt = performance.now() + Math.max(0, left) * 1000;
  if (!again) { const duo = b.sides.length === 2; alarm(stab && by === net.id ? `You stabbed ${called(on)} in the back!` : stab && on === net.id ? `${called(by)} stabbed you in the back!` : duo ? `Poop battle with ${b.sides.find(s => s !== me).name}!` : `You're on the ${TEAMS[me.team].toLowerCase()} team!`, duo ? `First to land ${HITS} hits takes all the points.` : `${HITS} hits and you're out. Last team flying takes the points.`, Math.max(800, (left - 3) * 1000)); sound.chime([392, 392, 523, 659, 784], 0.11); }
}
const called = id => id === net.id ? 'you' : game.birds.get(id)?.look.name || 'someone';
/** Two birds matched a trick or answered a call. */
function linked(m) {
  const g = game, me = m.a === net.id || m.b === net.id, o = g.birds.get(m.a === net.id ? m.b : m.a), at = id => id === net.id ? g.me.root.position : g.birds.get(id)?.root.position; g.links.flash(m.a); for (const id of [m.a, m.b]) { const p = at(id); if (p) g.specks.add(p.clone(), new THREE.Vector3(0, 2, 0), 6, 0.16, 1.2, 16, 3); }
  if (me) { sound.chime([392, 523, 659, 784, 1046, 1318], 0.11); alarm(`You and ${o?.look.name || 'a friend'} are wingmates!`, 'Fly close and every hit pays you both', 4200); navigator.vibrate?.([20, 40, 20]); } else { sound.chime([523, 784], 0.06); toast(`${called(m.a)} and ${called(m.b)} are wingmates`, 3500); }
  const t = performance.now() / 1000, id = m.b === net.id ? m.b : m.a, to = id === m.a ? m.b : m.a; setTimeout(() => { if (game === g) replay(id, `and ${called(to)} linked up`, 6500, [{ kind: 'bird', from: t - 1.2, to: t + 2, rate: 0.8, far: 13 }]); }, me ? 2600 : 1300);
}
function unlinked(m) {
  if (m.by) return; const [a, b] = m.names, me = m.a === net.id ? b : m.b === net.id ? a : null; if (me) { toast(`You and ${me} drifted apart`, 3500); sound.chime([523, 392], 0.08); }
}
function knockedOut() { const g = game; g.flyer.knockedOut(); hold = null; g.rapid = 0; g.reload = COOLDOWN; g.poopAt = performance.now(); }
function grabbed(m) {
  const g = game, me = m.id === net.id, b = me ? g.me : g.birds.get(m.id); g.arena.set(m.battle); if (b) g.specks.add(b.root.position.clone(), new THREE.Vector3(0, 4, 0), 5, 0.16, 0.9, 14, 4);
  if (me) { if (m.kind === 'rapid') { g.rapid = performance.now() + PERKS.rapid.secs * 1000; g.poopAt = performance.now(); } sound.chime([784, 1046, 1318], 0.06); toast(PERKS[m.kind].name, 2400); } else if (g.arena.of(net.id)?.id === m.battle.id) toast(`${b?.look.name || 'They'} got the ${{ rapid: 'beef, heavy', shield: 'shield', sure: 'golden egg' }[m.kind]}`, 2000);
}
/** Fly through something in the cage to take it. */
function reachFor(b) {
  const g = game, o = world.off, p = g.flyer.pos, now = performance.now(); if (now - (g.reached || 0) < 300) return; const it = b.items?.find(i => Math.hypot(i.x - o.x - p.x, i.y - p.y, i.z - o.z - p.z) < PERK_REACH); if (it) { g.reached = now; net.send({ t: 'grab', id: it.id }); }
}
function battleOver(m) {
  const g = game, b = g.arena.end(m.id), me = b?.sides.find(s => s.id === net.id), row = m.rows?.find(r => r.id === net.id); board.refresh(); for (const r of m.rows || []) { const w = g.birds.get(r.id); if (w) w.pts = r.total; else if (r.id === net.id) myTotal(r.total); }
  if (g.flyer.cage) { g.flyer.cageOut(); g.flyer.orbit = null; hold = null; g.reload = COOLDOWN; g.poopAt = performance.now(); $('alarm').classList.remove('show'); } if (!b) return;
  if (m.team == null) return toast('Nobody won the battle. Everyone keeps their points.', 5000);
  const won = me?.team === m.team, one = b.sides.length === 2, champ = one ? b.sides.find(s => s.team === m.team).name : `The ${TEAMS[m.team].toLowerCase()} team`, other = b.sides.find(s => s.team !== m.team).name; if (m.how === 'hits') lastOut(m);
  if (!me) return void toast(`${champ} won the poop battle and took ${fmt(m.pts)} points`, 6000);
  const el = $('splat'), [a, p, y] = el.children, n = Math.abs(row?.got || 0); a.textContent = won ? (one ? `You beat ${other}!` : 'Your team won!') : one ? `${champ} beat you` : `${champ} won`; p.textContent = n ? `${won ? '+' : '−'}${fmt(n)}` : won ? 'They had no points to take' : 'You had nothing to lose'; y.textContent = n ? (won ? (one ? 'Every point they had is yours' : 'Your share of their points') : 'They took every point you had') : ''; el.className = won ? 'show big' : 'show loss'; clearTimeout(splatT); splatT = setTimeout(() => el.className = '', 6500);
  sound.chime(won ? [523, 659, 784, 1046, 1318, 1568] : [440, 370, 311, 262], 0.11);
}
function lastOut(m) { const t = performance.now() / 1000; if (m.last) replay(m.last, m.rows.length === 2 ? 'lost a poop battle' : 'was the last one out', 12000, [{ kind: 'bird', from: t - 1.3, to: t + 0.7, rate: 0.6, far: 8 }]); }
/** One team's half of the score panel: every bird, and the lives it has left. */
function teamPanel(e, b, team) {
  const all = b.sides.filter(s => s.team === team), mine = all.some(s => s.id === net.id); e.className = TEAMS[team].toLowerCase(); e.firstElementChild.textContent = b.sides.length === 2 ? (mine ? 'You' : all[0].name) : mine ? 'Your team' : `${TEAMS[team]} team`; const box = e.lastElementChild; box.textContent = '';
  for (const s of all) { const q = document.createElement('em'), left = s.out ? 0 : HITS - s.got; q.className = `${s.out ? 'out' : ''} ${s.id === net.id ? 'me' : ''}`; q.setAttribute('aria-label', `${s.name}: ${left} of ${HITS} lives left`); for (let k = 0; k < HITS; k++) { const i = document.createElement('i'); i.className = k < left ? 'on' : k === left && s.got > (box.was?.[s.id] ?? s.got) ? 'lost' : ''; q.append(i); } if (all.length <= 3 && b.sides.length > 2) { const n = document.createElement('small'); n.textContent = s.id === net.id ? 'You' : s.name; q.append(n); } box.append(q); }
  box.was = Object.fromEntries(all.map(s => [s.id, s.got]));
}
/** Teams, lives and countdown for the match this bird is in, or one it is watching. */
function battleHud(t) {
  sound.wind(hold && game.flyer.mode === 'fly' && poopWait() === 0 && performance.now() > (game.rapid || 0) ? charge() : null);
  const g = game, f = g.flyer, o = world.off, live = g.arena.live, far = b => Math.hypot(b.x - o.x - f.pos.x, b.z - o.z - f.pos.z), b = g.arena.of(net.id) || live.find(b => b.sides.some(s => s.id === net.id)) || live.sort((p, q) => far(p) - far(q))[0], near = b && (f.cage || g.arena.side(net.id) || Math.hypot(b.x - o.x - f.pos.x, b.z - o.z - f.pos.z) < 700 + b.r), el = $('battle'), wait = b ? b.at + READY - t : 0; el.classList.toggle('show', !!near); document.body.classList.toggle('caged', !!f.cage);
  if (!f.cage) f.orbit = b && (g.arena.side(net.id) || ![...g.birds.values()].some(q => !q.stale && !g.arena.of(q.id))) ? { pos: new THREE.Vector3(b.x - o.x, b.y, b.z - o.z), r: b.r } : null;
  if (near) { const mine = g.arena.side(net.id)?.team || 0, key = JSON.stringify([b.id, b.sides, mine]); if (el.key !== key) { el.key = key; teamPanel(el.children[0], b, mine); teamPanel(el.children[2], b, 1 - mine); roster(); } } else if (el.key) { el.key = null; roster(); }
  const n = near && wait > -0.9 && wait <= 3 ? (wait > 0 ? String(Math.ceil(wait)) : 'Go!') : '', c0 = $('count'); if (g.counted !== n) { g.counted = n; c0.textContent = n; c0.classList.remove('pop'); if (n) { void c0.offsetWidth; c0.classList.add('pop'); sound.chime(n === 'Go!' ? [784, 1046] : [523], 0.12); } }
  if (b && f.cage && f.mode === 'fly' && wait < 0) reachFor(b);
  if (f.cage) { if (hold && performance.now() < (game.rapid || 0) && poopWait() === 0) { letGo(); press(); } return crosshair(f); } // rapid fire: just keep it held
  const c = charge(), ready = f.mode === 'fly' && c != null, aim = ready ? locked() : null, L = $('lock'); L.classList.toggle('show', !!aim || c != null); g.lob = c != null && !aim && poopWait() === 0 ? c : null;
  if (aim || c != null) { const { x, y } = aim || { x: 0, y: 0 }; L.style.transform = `translate(${(x * 0.5 + 0.5) * W}px, ${(0.5 - y * 0.5) * H}px)`; L.style.setProperty('--c', c || 0); L.classList.toggle('on', !!aim && c != null && reach(c) + 10 >= aim.d); L.classList.toggle('free', !aim); L.classList.toggle('ground', !aim); L.classList.toggle('stab', !!aim?.stab); const s = !aim || c == null ? '' : aim.stab ? 'Betray!' : reach(c) + 10 >= aim.d ? 'Let go!' : 'Hold…'; if (L.lastElementChild.textContent !== s) L.lastElementChild.textContent = s; }
}
/** In a cage: where a shot would land on the far wall. It turns gold when somebody is there. */
function crosshair(f) {
  const L = $('lock'), c = charge(), show = f.mode === 'fly', p = f.pos.clone().add({ x: -Math.sin(f.cage.yaw) * HALF * 2, y: 0, z: -Math.cos(f.cage.yaw) * HALF * 2 }), v = p.clone().project(camera), on = show && poopWait() === 0 && foes().some(b => b?.root.visible && b.root.position.distanceTo(p) < shotSize(c || 0));
  L.classList.toggle('show', show); L.classList.toggle('on', on); L.classList.toggle('free', !on); L.classList.remove('ground'); L.style.setProperty('--c', c || 0); L.style.transform = `translate(${(v.x * 0.5 + 0.5) * W}px, ${(0.5 - v.y * 0.5) * H}px)`; if (L.lastElementChild.textContent) L.lastElementChild.textContent = ''; game.lob = null;
}
function poop(throwing, tap, c = 0, peace) {
  if (game?.over) return;
  const f = game.flyer, w = poopWait(); if (f.mode !== 'fly') return; if (w > 0) return toast(`Not ready yet. ${Math.ceil(w)} seconds to go.`, 1600);
  if (game.space.high) return spacePoop();
  const from = (tap?.from || game.me.root.position.clone()).add({ x: 0, y: -0.3, z: 0 }), vel = throwing || tap?.vel || dropVelocity(f), { hit, time } = predict(world, from, vel); reloaded(); game.arena.watch = null;
  const o = world.off, abs = v => [v.x + o.x, v.y, v.z + o.z]; net.send({ t: 'poop', from: abs(from), vel: vel.toArray(), hit: abs(hit), time, ground: world.kind(hit.x, hit.z), peace: peace || undefined }); game.poop.drop(from, vel, hit, time, true, !f.cage && !!game.beasts.over(hit.x, hit.z, flockTime() + time, o)); game.poop.air.at(-1).id = net.id; sound.poop({ charge: c, time, peak: Math.max(0, vel.y) / GRAVITY / time }); const w3 = a => new THREE.Vector3(...a); game.replay.dropped(net.id, performance.now() / 1000, w3(abs(from)), vel.clone(), w3(abs(hit)), time);
}
/** With no ground to fall to, it flies wherever you are looking, or to the planet you are beside. */
function spacePoop() {
  const f = game.flyer, s = game.space.aim(f.pos, forward(f.yaw, f.pitch)), r = v => v.toArray().map(Math.round); reloaded(); game.space.toss(s, true); net.send({ t: 'poop', planet: s.id || '', from: r(s.from), to: r(s.to), time: s.time }); sound.poop({ charge: 0.4, time: s.time, peak: 0.5 }); if (!s.id) toast('Lost in space', 2500);
}
let splatT; function splat(m) {
  if (m.planet) { game.space.claims[m.planet] = m.by; if (game.space.high) { sound.splat(m.id === net.id ? 0.8 : 0.3); const cry = { cow: [170, 0.8, 'groan'], dog: [420, 0.18, 'squawk'], duck: [1250, 0.22, 'honk'], whale: [95, 1.4, 'groan'] }[m.planet] || (/^alien/.test(m.planet) && [m.what === 'the mothership' ? 80 : 980, m.what === 'the mothership' ? 1.3 : 0.35, m.what === 'the mothership' ? 'groan' : 'squawk']); if (cry) sound.call(cry, m.id === net.id ? 0.6 : 0.2); } }
  board.refresh(); replayHit(m); game.hats.add(m.left); if (m.beast) { const b = game.beasts.hit(m.beast); if (b) { const { vol, pan } = hear(b.root.position); sound.call(b.kind === 'suzy' ? [330, 0.8, 'meow'] : b.kind === 'batcat' ? [620, 0.55, 'meow'] : b.kind === 'clyde' ? [300, 0.22, 'honk'] : b.kind === 'buddy' ? [190, 0.5, 'hoho'] : b.kind === 'jackalope' ? [1500, 0.3, 'squawk'] : b.kind === 'chupacabra' ? [760, 0.6, 'squawk'] : b.kind === 'moby' ? [85, 1.1, 'groan'] : b.kind === 'tuna' ? [210, 0.3, 'honk'] : [150, 0.5, 'groan'], Math.max(vol, m.id === net.id ? 0.5 : 0), pan); } } if (m.mark) game.targets.claim(m.mark, m.by); const mine = m.id === net.id, who = game.birds.get(m.id), also = m.mate && game.birds.get(m.mate.id); if (who) who.pts = m.total; if (also) also.pts = m.mate.total; if (!mine && m.mate?.id !== net.id) { const b = game.birds.get(m.id); if (b) toast(m.taken ? `${b.look.name} hit ${say(the(m))}, but it was already claimed` : `${b.look.name} hit ${say(the(m))} for ${fmt(m.pts)}`, 4500); return; }
  if (m.what === 'Santa') sound.call([140, 0.5, 'hoho'], 0.8); else if (m.what === 'Rudolph') sound.call([300, 0.45, 'honk'], 0.7); else if (/ the Elf$/.test(m.what)) sound.call([950, 0.3, 'squawk'], 0.4); if (m.mate) game.links.flash(m.id); myTotal(mine ? m.total : m.mate.total); const el = $('splat'), [a, p, y] = el.children; a.textContent = `${mine ? 'You' : who?.look.name || 'Your wingmate'} hit ${the(m)}`; p.textContent = m.taken ? 'No points' : `+${fmt(m.pts)}`; y.textContent = m.taken ? (m.own ? 'You already claimed this spot' : `${m.taken} got here first`) : [m.type && (m.type[0].toUpperCase() + m.type.slice(1)), why(mine ? m : { ...m, shared: null }), !mine && 'your share'].filter(Boolean).map(s => s[0].toUpperCase() + s.slice(1)).join('. ');
  el.className = m.pts >= 1500 ? 'show big' : 'show'; clearTimeout(splatT); splatT = setTimeout(() => el.className = '', 5500); sound.chime(m.pts >= 1500 ? [523, 659, 784, 1046, 1318, 1568] : m.pts >= 300 ? [587, 784, 988] : m.pts >= 60 ? [523, 659] : [330], 0.1); $('score').classList.remove('bump'); void $('score').offsetWidth; $('score').classList.add('bump');
}
$('score').onclick = () => board.toggle(); for (const id of ['poop', 'tPoop']) { const b = $(id); b.onpointerdown = e => { if (e.button) return; b.setPointerCapture(e.pointerId); press(); }; b.onpointermove = e => { if (!hold || hold.free) return; const r = b.getBoundingClientRect(); if (Math.max(r.left - e.clientX, e.clientX - r.right, r.top - e.clientY, e.clientY - r.bottom) > 14) unlock(); }; b.onpointerup = letGo; b.onpointercancel = () => hold = null; b.onclick = e => { if (!e.detail) poop(); }; b.oncontextmenu = e => e.preventDefault(); } // no pointer: pressed from the keyboard

/* ----------------------------------------------------------- obstacles */

/** The server wants an obstacle: say where this bird, and so its flock, will be when it arrives. */
function scout(m) {
  const f = game.flyer; if (away() || f.cage || f.orbit || f.mode !== 'fly' || game.birds.size && f.flock?.stray) return; const t = flockTime(), at = t + LEAD, o = world.off, p = f.auto && !f.homing && f.flock.onRoute ? game.path.at(at - 20 / FLOCK_SPEED) : null, v = p ? FLOCK_SPEED : clamp(f.speed * 0.5 + 24, 30, 90), yaw = p ? p.yaw : f.yaw;
  const x = p ? p.pos.x : f.pos.x - Math.sin(yaw) * v * LEAD, z = p ? p.pos.z : f.pos.z - Math.cos(yaw) * v * LEAD, y = p ? p.pos.y : Math.max(f.pos.y - 4, world.surface(x, z) + 24); net.send({ t: 'hazard', n: m.n, x: x + o.x, y, z: z + o.z, yaw, v, at });
}
function hazard(h) { const z = new Hazard(h, game.scene); game.hazards.push(z); if (!away() && !game.flyer.cage && game.flyer.mode !== 'down') sound.chime([988, 740, 988, 740], 0.09); }
let alarmT; function alarm(a, b = '', ms = 4200) { const e = $('alarm'); e.children[0].textContent = a; e.children[1].textContent = b; e.classList.add('show'); clearTimeout(alarmT); alarmT = setTimeout(() => e.classList.remove('show'), ms); }
const feathers = p => game.specks.add(p, new THREE.Vector3(0, 3, 0), 5, 0.13, 2.6, 14, 2);
function ravenDown(m) { // someone's poop found a rival bird
  const h = game.hazards.find(h => h.id === m.h), p = h?.drop(m.i), me = m.id === net.id; game.arena.settle(m.id, 'r' + m.i, true); if (!p) return; const v = hear(p), drone = h.kind === 'drones'; if (drone) { game.specks.add(p, new THREE.Vector3(0, 6, 0), 10, 0.28, 0.8, 16, 14); sound.bonk(Math.max(v.vol, me ? 0.3 : 0), 1.8); } else { feathers(p); sound.call([240, 0.3, 'croak'], Math.max(v.vol, me ? 0.3 : 0)); } sound.splat(Math.max(v.vol, me ? 0.45 : 0)); if (me) { sound.chime([659, 880], 0.1); toast(`Got one! That ${drone ? 'drone' : 'rival'} is out of the way.`, 2600); }
}
/** A poop on its way down can take a rival bird with it. */
function ravenCheck() {
  const h = game.hazards.find(h => h.info.pack && h.group.visible); if (!h) return; for (const d of game.poop.air) { if (d.id !== net.id || d.used) continue; const at = d.m.position, was = d.seen || at.clone(), mid = was.clone().add(at).multiplyScalar(0.5), i = h.parts.findIndex(p => !p.fall && !p.gone && Math.min(p.pos.distanceTo(at), p.pos.distanceTo(mid)) < 4); d.seen = at.clone(); if (i >= 0) { d.used = true; net.send({ t: 'raven', h: h.id, i }); } }
}
const hazardFx = {
  thud: p => game.specks.add(p, new THREE.Vector3(0, 5, 0), 5, 0.3, 1, 10, 8),
  boom: (p, r) => { game.specks.add(p, new THREE.Vector3(0, 14, 0), 20 + r * 5, 0.5 + r * 0.3, 1.5, 18, 10); const d = p.distanceTo(game.flyer.pos); sound.bonk(clamp(0.3 - d / 1500, 0, 0.25), 0.4); },
  smoke: (p, r) => game.specks.add(p, new THREE.Vector3(0, 2, 0), 2.5, r * 0.45, 1.4, 1, -1),
};
function obstacles(t, dt) {
  const g = game, f = g.flyer; let warn = null; ravenCheck();
  g.hazards = g.hazards.filter(h => {
    const T = t - h.at; if (T < -h.info.before) { h.group.visible = false; return true; } h.group.visible = true; const on = h.update(T, dt, t, world.off, world, hazardFx);
    if (f.mode === 'fly' && !f.safe && !f.cage) { if (h.touches(f.pos, 0.55)) { f.crash(DOWN); g.replay.fell(net.id, performance.now() / 1000); net.send({ t: 'crash', id: h.id }); feathers(f.pos); sound.bonk(0.3, 0.7); sound.call(voiceOf(g.me.look), 0.5); g.by = h.info.by; h.done = true; $('alarm').classList.remove('show'); } } else for (const p of h.parts) p.was = null;
    if (!h.done && T > 2.5 && f.mode === 'fly') { h.done = true; if (h.near < 6) { toast('That was close!', 2200); sound.chime([784, 1046], 0.08); } } if ((!h.done || T < 1) && !f.cage) warn = h; if (!on) h.dispose(); return on;
  });
  const el = $('danger'), p = warn && f.mode === 'fly' && warn.group.visible && warn.nearest(f.pos); el.style.display = p ? 'block' : 'none';
  if (p) { const v = p.clone().project(camera), behind = v.z > 1; let x = behind ? -v.x : v.x, y = behind ? -v.y : v.y; const off = behind || Math.abs(x) > 0.88 || y > 0.8 || y < -0.62; if (off) { const k = Math.max(Math.abs(x) / 0.88, Math.abs(y) / 0.62); x /= k; y /= k; } el.classList.toggle('off', off); el.style.transform = `translate(${(x * 0.5 + 0.5) * W}px, ${(0.5 - y * 0.5) * H}px)`; el.firstElementChild.style.transform = `rotate(${Math.atan2(x * W, y * H) * 180 / Math.PI}deg)`; el.lastElementChild.textContent = far(p.distanceTo(f.pos)); }
}
const crumbs = p => { game.specks.add(p, new THREE.Vector3(0, 4, 0), 4, 0.18, 1.2, 14, 6); };
function ate(m) {
  const mine = m.id === net.id, b = mine ? game.me : game.birds.get(m.id); if (b && !mine) b.pts = m.total; replaySnack(m); game.snacks.eaten(m.snack, b?.root); board.refresh(); const v = mine ? 0.5 : b ? hear(b.root.position).vol * 0.5 : 0; for (const [i, d] of [0, 130, 260].entries()) setTimeout(() => sound.bonk(v * (1 - i * 0.2), 1.5), d); // nom nom nom
  if (!mine) { if (b) { b.call = 1; toast(`${b.look.name} ate ${SNACK.what} for ${fmt(m.pts)}`, 4500); } return; }
  game.myCall = 1; myTotal(m.total); sound.chime([523, 659, 784, 1046, 1318], 0.1); const el = $('splat'), [a, p, y] = el.children; a.textContent = `You ate ${SNACK.what}`; p.textContent = `+${fmt(m.pts)}`; y.textContent = `${SNACK.note}. Speed boost!`; game.flyer.fuel(SNACK.rush); el.className = 'show big'; clearTimeout(splatT); splatT = setTimeout(() => el.className = '', 5000);
}
const beastFx = { poof: p => game.specks.add(p.clone().add({ x: 0, y: 6, z: 0 }), new THREE.Vector3(0, 6, 0), 6, 1.1, 2, 10, 0), smoke: p => game.specks.add(p, new THREE.Vector3(0, 3, 0), 1.5, 0.9, 2, 1, -2), splash: p => game.specks.add(p, new THREE.Vector3(0, 5, 0), 3, 0.35, 0.8, 2, 12) };
function crashed(m) {
  board.refresh(); replayCrash(m); const who = game.birds.get(m.id); if (who) who.pts = m.total; const loss = m.lost ? `−${fmt(m.lost)}` : 'Nothing to lose'; if (m.id !== net.id) { const b = game.birds.get(m.id); if (b) toast(`${b.look.name} was hit by ${m.by} and crashed into ${say(the(m))}${m.lost ? `. ${loss}` : ''}`, 5000); return; }
  myTotal(m.total); const el = $('splat'), [a, p, y] = el.children; a.textContent = `You crashed into ${say(the(m))}`; p.textContent = loss; y.textContent = m.lost && m.lost < m.worth ? `It was worth ${fmt(m.worth)}, but that was all you had` : ''; el.className = 'show loss'; clearTimeout(splatT); splatT = setTimeout(() => el.className = '', 6000);
}

/* ----------------------------------------------------------- Flock Cam */

const flyers = () => new Map([[net.id, game.me], ...game.birds]), whose = id => id === net.id ? { name: 'You', look } : { name: game.birds.get(id)?.look.name, look: game.birds.get(id)?.look };
function replay(id, caption, score, shots, more) { const w = whose(id); if (!w.look || away() || governor.level === LEVELS.length - 1 && governor.fps < 22) return; game.replay.ask({ id, look: { ...w.look }, caption: `${w.name} ${caption}`, score, shots, asked: performance.now() / 1000, ...more }); }
function replayHit(m) { // the bird letting go, then the view from below
  const d = game.replay.drops.get(m.id); if (!d || m.taken || !(m.beast || m.kind === 'lucky' || m.pts >= BIG_HIT)) return; const land = d.t + d.time, beast = m.beast && game.beasts.list.find(b => b.id === m.beast);
  const mark = () => game.poop.marks.filter(s => Math.hypot(s.m.position.x + world.off.x - d.hit.x, s.m.position.z + world.off.z - d.hit.z) < 2).at(-1)?.m; replay(m.id, `hit ${say(the(m))}`, (m.beast ? 9000 : m.kind === 'lucky' ? 5000 : 0) + m.pts, [{ kind: 'bird', from: d.t - 0.9, to: d.t + Math.min(0.6, d.time * 0.5), rate: 0.75, far: 5.5 }, { kind: 'drop', from: land - Math.min(0.8, d.time * 0.5), to: land + (m.kind === 'lucky' ? 2.2 : 1.3), rate: 0.75 }], { drop: d, beast, mark, moment: m.kind === 'lucky' ? m.what : null });
}
function replayCrash(m) { const t = performance.now() / 1000, hit = game.replay.downs.get(m.id); if (hit && t - hit < 14) replay(m.id, `got hit by ${m.by}`, 7000, [{ kind: 'bird', from: hit - 0.9, to: hit + 0.7, rate: 0.6, far: 8 }, { kind: 'fall', from: Math.max(hit + 0.7, t - 1.3), to: t + 0.8, rate: 0.8, far: 9 }]); }
function replaySnack(m) { const t = performance.now() / 1000, s = game.snacks.it; if (s?.id === m.snack) replay(m.id, `ate ${SNACK.what}`, 8000, [{ kind: 'snack', from: t - 1.3, to: t + 0.5, rate: 0.5 }], { snack: { t, x: s.x, y: s.y, z: s.z } }); }
/** Keep place names and arrows from showing on top of a round camera view. */
function keepClear(lenses) { for (const e of document.querySelectorAll('#marks > *, #tags > *, #homeArrow')) { const m = /translate\(([-\d.e]+)px, ([-\d.e]+)px/.exec(e.style.transform), hide = m && e.style.display !== 'none' && lenses.some(([x, y, s]) => Math.abs(m[1] - x - s / 2) < s / 2 + 45 && m[2] > y - 8 && m[2] < y + s + 70), v = hide ? 'hidden' : ''; if (e.style.visibility !== v) e.style.visibility = v; } }
let lenses = [];
function flockCam(dt, now, t, filming) {
  const g = game; if (g.space.high) { $('flockCam').classList.remove('show'); return; } const r = g.replay, s0 = now / 1000, all = flyers(); for (const [id, b] of all) if (id !== net.id && b.root.position.y > AIRLESS) all.delete(id); r.record(s0, all, g.beasts.list, world.off); for (const j of r.judge(s0)) { const n = j.list.length, len = j.to - j.from; replay(j.id, n > 1 ? `did ${n} tricks in a row` : `did a ${TRICKS[j.list[0]].name.toLowerCase()}`, 100 * j.worth, [{ kind: 'trick', from: j.from, to: j.to, rate: clamp(len / 3.6, 0.5, 1), far: j.list.includes('loop') || j.list.includes('uturn') ? 10 : 5.5 }]); }
  const busy = !!g.flyer.cage || !!g.over?.shown || !r.now && (filming || $('alarm').classList.contains('show') || $('win').classList.contains('show')), on = !busy && r.play(dt, s0, world), el = $('flockCam'); el.classList.toggle('show', !!on); if (!on) return;
  const old = g.snacks.it?.gone && g.snacks.it.root; const small = W < 760; let s = small ? 150 : Math.min(250, H * 0.4), x = W - s - (small ? 12 : 26), y = small ? H * 0.42 : Math.min(Math.max(190, $('roster').getBoundingClientRect().bottom + 14), Math.max(60, H - s - 170)); const R = radar.on && H >= 500 && radarBox; if (R && small) { x = 12; y = 150; if (filming) s = clamp(poopLens()[1] - 200, 90, 150); } else if (R) { const room = R.top - 70 - y; if (room >= 150) { x += Math.max(0, s - room); s = Math.min(s, room); } else x = R.left - s - 16; } el.style.left = `${x + s / 2}px`; el.style.top = `${y + s}px`; el.style.width = `${s + 10}px`; if (el.lastChild.textContent !== r.now.caption) el.lastChild.textContent = r.now.caption;
  lenses.push([x, y, s]); g.clouds.mesh.visible = g.poop.ring.visible = false; if (old) old.visible = false; r.shoot(world, all, cam => { const seen = id => { const b = id === r.now?.id ? r.ghost : all.get(id); return b?.root.visible ? b : null; }; g.links.place(t, seen, cam.position); g.terrain.aim(cam); peek(g, cam, x, y, s, !filming); }); if (old) old.visible = true; g.clouds.mesh.visible = true;
}

/* ----------------------------------------------------------------- loop */

/** Draw one of the small round views. Slow machines redraw it every other frame, without woodland. */
let odd = 0; function peek(g, cam, x, y, s, alone) { const lite = governor.now.lite, skip = lite && alone && ++odd % 2; if (lite) g.terrain.wooded(false); post.inset(g.scene, cam, x, y, s, H, skip); if (lite) g.terrain.wooded(true); }
const radar = new Radar($('radar')); $('radarBtn').onclick = () => { radar.on = !radar.on; radar.at = 0; radarBox = null; $('radar').classList.toggle('show', radar.on); $('radarBtn').setAttribute('aria-pressed', radar.on); };
$('radar').onclick = () => radar.zoom(); $('radar').addEventListener('wheel', e => { e.preventDefault(); const l = radar.level + Math.sign(e.deltaY); if (l >= 0 && l < 4 && performance.now() - (radar.wheel || 0) > 250) { radar.wheel = performance.now(); radar.zoom(Math.sign(e.deltaY)); } }, { passive: false });
function scan(g, f, now) {
  if (!radar.on || f.cage || g.space.high) return; world.widen(); if (now - (radar.fit || 0) > 400) { radar.fit = now; $('radar').style.setProperty('--rt', `${clamp($('roster').getBoundingClientRect().bottom + 12, 150, 210)}px`); radarBox = $('radar').getBoundingClientRect(); } const o = world.off, mate = g.links.mate(net.id), birds = [...g.birds.values()].filter(b => b.base && !b.stale).map(b => { const s = g.arena.side(b.id); return { pos: b.base, yaw: b.yaw || 0, name: b.look.name, mate: b.id === mate, hex: s ? s.team ? '#6db4ff' : '#ff6b5e' : b.id === mate ? '#ffe08a' : '#8fe3ff' }; });
  const s = g.snacks.it, finds = g.beasts.list.filter(b => !b.out && Math.hypot(b.x - o.x - f.pos.x, b.z - o.z - f.pos.z) < 2600).map(b => ({ x: b.x - o.x, z: b.z - o.z, hex: '#b06cff' })); if (s && !s.gone) finds.push({ x: s.x - o.x, z: s.z - o.z, hex: '#ff5a48' }); // the same colours as the compass
  radar.draw(now, world, f, { birds, spots: [...(g.targets.all?.values() || [])].filter(l => !l.secret).map(l => ({ x: l.x - o.x, z: l.z - o.z, pts: l.pts, by: l.by })), finds, threats: g.hazards.flatMap(h => h.parts.map(p => p.pos)), cages: g.arena.live.map(b => ({ x: b.x - o.x, z: b.z - o.z, r: b.r })) }, governor.now.lite ? 90 : 32);
}
/** On a phone held sideways the radar is on the left, so the Poop Cam moves over for it. */
const poopLens = () => { const [x, y, s] = lensSpot(); return radar.on && !game.flyer.cage && H < 500 && radarBox ? [radarBox.right + 12, y, s] : [x, y, s]; };
const lensSpot = () => { if (H < 500) return [124, 104, Math.min(140, H - 210)]; const free = H - (W <= 900 ? 240 : 134) - 20; if (W < 760) { const y = Math.max(150, Math.min(H * 0.42, free - 150)); return [12, y, clamp(free - y, 90, 150)]; } return [26, 176, clamp(free - 176, 90, Math.min(250, H * 0.38))]; }; // left, top, size: always below the buttons and clear of the compass
const poopCam = new THREE.PerspectiveCamera(58, 1, 0.6, 60000);
let last = performance.now();
/** Thin the air with height, and show what is above it. */
const TO_SUN = new THREE.Vector3(), WHITE = new THREE.Color(3.2, 3.1, 2.95);
function outThere(g, f, dt) {
  const o = world.off, at = g.spaceAt ||= f.pos.y > 3000 ? { x: f.pos.x + o.x, z: f.pos.z + o.z } : null, was = g.space.high; if (at) { f.space ||= { centre: new THREE.Vector3() }; f.space.centre.set(at.x - o.x, 0, at.z - o.z); } f.worlds = g.space;
  const k = Space.air(camera.position.y); g.space.update(dt, camera.position.y, f.space?.centre || f.pos, { x: 0, z: 0 }, camera, W, H, f.pos, flockTime()); const spat = g.space.bump(f, g.me.root); if (spat) { g.cam.first = true; sound.call([70, 1.2, 'groan'], 0.6); toast(`The black hole spat you out near ${spat}`, 5000); }
  if (g.space.struck && f.mode === 'fly' && !f.homing && performance.now() > (g.clipped || 0)) { g.clipped = performance.now() + 2500; f.speed *= 0.35; f.turbos = []; f.yaw += (Math.random() - 0.5) * 1.6; f.doTrick(Math.random() < 0.5 ? 'rollL' : 'rollR'); feathers(f.pos); sound.bonk(0.6, 0.7); } f.open = g.space.high ? g.space.open : 0; const far = g.space.high ? 600000 : 60000; if (camera.far !== far) { camera.far = far; camera.near = g.space.high ? 1.5 : 0.6; camera.updateProjectionMatrix(); } if (g.space.high !== was) { document.body.classList.toggle('space', g.space.high); if (!g.space.high) $('placeName').textContent = g.town; } if (g.space.high) { const w = g.space.where(); if ($('placeName').textContent !== w) $('placeName').textContent = w; }
  if (k > 0) { g.space.sunward(f.pos, TO_SUN); sunLamp.color.lerp(WHITE, k); sunLamp.position.lerp(TO_SUN, k); skyLamp.intensity = 2.7 * (1 - k) + 0.9 * k; skyLamp.color.lerp(COOL, k); skyLamp.groundColor.lerp(COOL, k); }
} const COOL = new THREE.Color(0.35, 0.45, 0.7);
/** Real miles over the map this round. Being carried in one jump (a return, a crash) does not count. Survives a reload or a change of bird. */
let trip = { round: null, miles: 0 }; try { trip = JSON.parse(sessionStorage.getItem('trip')) || trip; } catch { /* private window */ }
const distance = m => m < 100 ? m.toFixed(1) : fmt(Math.floor(m));
function odometer(g, f, dt, now) {
  const round = params.get('flock') + '/' + g.place.start; if (trip.round !== round) trip = { round, miles: 0 }; const o = world.off, at = (g.wasAt ||= new THREE.Vector3(NaN, 0, 0)), x = f.pos.x + o.x, z = f.pos.z + o.z, d = Math.hypot(x - at.x, f.pos.y - at.y, z - at.z); at.set(x, f.pos.y, z);
  if (d < 25 + f.vel.length() * dt * 3 && !f.cage && !g.over && f.mode !== 'down' && f.mode !== 'return') trip.miles += d * (g.scale ||= metres(toEarth(g.place, x, z).lat, g.place.z)) / 1609.344;
  if (!g.over && now - (g.milesSent || 0) > 2000) { g.milesSent = now; net.send({ t: 'miles', n: Math.round(trip.miles * 10) / 10 }); }
  if (now - (g.milesAt || 0) < 500) return; g.milesAt = now; g.scale = null; const m = trip.miles, n = distance(m); $('miles').textContent = `${n} ${n === '1.0' ? 'mile' : 'miles'} flown`; try { sessionStorage.setItem('trip', JSON.stringify(trip)); } catch { /* full or private */ }
}
function flyFrame(dt, now) {
  const g = game, t = flockTime(), f = g.flyer; AIR.uTime.value = t % 20000;
  setTime(((t / DAY_SECONDS) + 0.035 + (params.has('time') ? Number(params.get('time')) : 0)) % 1, g.place.lat); light(g.scene); voice.meters();
  const others = []; for (const b of g.birds.values()) { moveRemote(b, dt); if (b.root.visible) others.push(b.root.position); }
  if (now - (g.lifeAt || 0) > 1000) { g.lifeAt = now; sound.life(g.life = liveliness(g, f.pos)); band(g, f.pos); }
  if (g.city && !g.space.high) { g.city.update(f.pos, now); if (g.built && now - g.built > 700) { g.built = 0; g.path.clear(world.roof); g.targets.redraw(); } g.path.settle(dt); }
  g.myCall = Math.max(0, (g.myCall || 0) - dt * 2.4); f.mouth = Math.max(voice.level * 1.3, Math.sin(Math.min(1, g.myCall) * Math.PI)); const co = company(); f.flagged = g.targets.list; f.update(dt, t, readInput(), mySlot(), others, co); travel(co); obstacles(t, dt); odometer(g, f, dt, now);
  for (const e of f.events.splice(0)) ({ perched: () => sound.chime([392, 523, 659], 0.05),  trick: () => { const k = f.combo[f.combo.length - 1], n = f.combo.length; net.send({ t: 'trick', k }); trickName(f.combo); g.replay.trick(net.id, k, now / 1000); if (n > 1) sound.chime([523, 587, 659, 784, 880, 1046].slice(Math.min(n - 2, 4), Math.min(n, 6)), 0.07); }, warn: () => sound.chime([660, 523], 0.1), dash: () => net.send({ t: 'boost' }), turbo: () => { const p = f.fell; net.send({ t: 'boost', dive: Math.round((2 + 5 * p) * 10) / 10 }); const el = $('trickName'); el.children[0].textContent = 'Turbo'; el.children[1].textContent = ''; el.classList.remove('pop'); void el.offsetWidth; el.classList.add('pop'); sound.chime([330, 440, 587, 784, 1046].slice(0, 2 + Math.round(p * 3)), 0.05); }, coast: () => { net.send({ t: 'boost', coast: true }); const el = $('trickName'); el.children[0].textContent = 'Full speed'; el.children[1].textContent = ''; el.classList.remove('pop'); void el.offsetWidth; el.classList.add('pop'); sound.chime([392, 523, 659, 784, 1046, 1318], 0.06); }, boost: () => { net.send({ t: 'boost' }); sound.chime([523, 784], 0.05); }, rejoined: () => toast("You're back with your friends. Steer any time to break away."), landed: () => { const o = world.off; net.send({ t: 'landed', x: f.pos.x + o.x, z: f.pos.z + o.z, ground: world.kind(f.pos.x, f.pos.z) }); feathers(f.pos); g.specks.add(f.pos, new THREE.Vector3(0, 4, 0), 5, 0.35, 1.4, 12, 8); sound.bonk(0.25, 0.6); }, home: () => { sound.chime([523, 659, 784, 1046], 0.09); toast(g.birds.size ? 'Back with the flock' : 'Back in the air'); } })[e]?.();
  if (f.mode === 'down' && f.landed && !calm) g.cam.orbit += pt?.orbit ? 0 : dt * 0.22; else if (!pt?.orbit) g.cam.orbit *= Math.exp(-dt * 3); g.cam.update(dt, f, world, W / H); if (g.over) { if (!g.over.shown && now > g.over.at) podium(); if (g.over.shown) showcase(dt, now, f); } g.me.wearCrown(g.king === net.id); for (const b of g.birds.values()) b.wearCrown(g.king === b.id); outThere(g, f, dt);
  if (f.overSea && f.low < 7 && f.speed > 30) g.specks.add(new THREE.Vector3(f.pos.x, 0.15, f.pos.z), f.vel.clone().multiplyScalar(0.5).setY(2), 3.4 - f.low * 0.3, 0.1, 0.8, f.low < 3 ? 7 : 2);
  g.links.update(dt, t, id => { const b = id === net.id ? g.me : g.birds.get(id); return b?.root.visible && !(b.downUntil > now) && !(b === g.me && f.mode === 'down') ? b : null; }, camera.position); g.specks.update(dt); g.ribbons.update(g.me, clamp((f.speed - 56) / 70, 0, 0.6) + Math.max(0, Math.abs(f.roll) - 0.65) * 0.5 + g.me.trick.power * 0.9 + (f.mode === 'return' ? 0.5 : 0), camera.position, dt);
  const L = AIR.uLight.value, sl = Math.min(f.low / Math.max(L.y, 0.3), 400); g.terrain.uniforms.uShade.value.set(f.pos.x - L.x * sl, f.pos.z - L.z * sl, 1.4 + f.low * 0.05, clamp(0.6 - f.low / 90, 0, 0.6));
  g.terrain.update(camera); g.clouds.update(camera.position); post.final.uniforms.uRush.value = calm ? 0 : ss(f.speed, 70 + 830 * (f.thin || 0), 160 + 9000 * (f.thin || 0));
  for (const b of g.birds.values()) { const h = hear(b.root.position); voice.place(b.id, h.d, h.pan); }
  if (now - g.sent > 66) { g.sent = now; const r = v => Math.round(v * 1000) / 1000; net.send({ t: 's', s: [Math.round(net.now() - g.place.start), r(f.pos.x + world.off.x), r(f.pos.y), r(f.pos.z + world.off.z), r(f.yaw), r(f.pitch), r(f.roll), f.mode === 'down' ? 0 : r(f.speed), r(f.flap), f.perch?.down > 0.5 ? 2 : r(f.tuck)] }); }
  const ready = !g.over && !g.space.high && poopWait() === 0 && f.mode === 'fly', shot = ready && (!f.perch || g.lob != null) ? predict(world, g.me.root.position, g.lob != null ? lobVelocity(f, g.lob) : dropVelocity(f)) : null, aim = g.lobAt = shot?.hit, beast = aim && !f.cage && g.beasts.over(aim.x, aim.z, t + shot.time, world.off), target = aim && !beast && !f.cage && g.targets.over(aim.x, aim.z), open = !!beast || !!target && !target.by; g.poop.aim(!!shot && (!f.cage || g.lob != null), aim, open, g.lob, camera.position); g.arena.update(dt, t, world.off, camera.position, id => id === net.id ? g.me.root.position : typeof id === 'string' ? g.hazards.find(h => h.info.pack)?.parts[+id.slice(1)]?.pos : g.birds.get(id)?.root.position, g.specks); g.poop.update(dt, camera.position); g.hats.update(dt, world, f.pos, g.targets.all); const labels = g.beasts.update(dt, t, world, camera, W, H, beast, beastFx), snack = g.snacks.it; if (g.snacks.update(dt, t, world.off, camera, W, H, f.mode === 'fly' ? f.pos : null, crumbs) && t - (snack.asked || -9) > 1) { snack.asked = t; net.send({ t: 'eat', id: snack.id }); } if (snack?.label) labels.push(snack.label); g.targets.update(camera, W, H, target, labels);
  const cd = poopWait(), lab = cd ? `${Math.ceil(cd)}s` : 'Poop'; for (const id of ['poop', 'tPoop']) { const b = $(id), s = b.lastElementChild; if (s.textContent !== lab) { s.textContent = lab; b.classList.toggle('cooling', cd > 0); } b.style.setProperty('--c', 1 - Math.min(1, cd / g.reload)); }
  hud(t); scan(g, f, now); const back = g.space.hide(new Set([g.sky, g.me.root, ...[...g.birds.values()].filter(b => b.root.position.y > 3000).map(b => b.root)])); shaders.prime(g.scene, camera, now); post.render(g.scene, camera); back();
  const filming = (g.arena.film(poopCam, dt, world) || (g.space.high ? g.space.film(poopCam, dt) : g.poop.film(poopCam, dt)) && !g.flyer.cage) && !g.over?.shown, label = $('poopCam'); label.classList.toggle('show', !!filming);
  if (filming) {
    const [x, y, s] = poopLens(); label.style.left = `${x + s / 2}px`; label.style.top = `${y + s}px`; g.terrain.aim(poopCam); const was = g.clouds.mesh.visible, show = g.space.hide(new Set([g.sky, g.me.root, ...[...g.birds.values()].map(b => b.root)])); g.clouds.mesh.visible = false; peek(g, poopCam, x, y, s, !g.replay.now); g.clouds.mesh.visible = was; show();
  }
  const had = lenses.length; lenses = filming ? [poopLens()] : []; flockCam(dt, now, t, filming); if (had || lenses.length) keepClear(lenses);
}
function lobbyFrame(dt, now) {
  AIR.uTime.value = now / 1000; AIR.uSpace.value = 0; AIR.uFog.value = 1.25e-4; setTime(0.07, 40); light(lobby); const st = document.body.dataset.stage, choosing = st === 'choose', wide = W > 760; if (jobs.length) jobs.shift()();
  if (hangOut()) { voice.meters(); $('waitMic').style.setProperty('--v', voice.level); lounge.voices(voice, camera); turntable.visible = globe.group.visible = false; lounge.update(dt, readInput(), camera, W, H); lobbyClouds.update(camera.position); post.final.uniforms.uRush.value = 0; return post.render(lobby, camera); }
  if (choosing || globe.mapAsked) { if (!globe.mapAsked) { globe.mapAsked = true; import('./world.js').then(w => { globe.closeUp = w.globeCloseUp; return w.worldMap(); }).then(c => globe.setMap(c)).catch(() => {}); } }
  if (!pt) { turn += dt * 0.22 * (calm ? 0 : 1) + turnV * dt; turnV *= Math.exp(-dt * 4); } dressHop = Math.max(0, dressHop - dt * 1.7);
  model.root.rotation.set(Math.sin(now / 1900) * 0.05, turn, Math.sin(now / 1500) * 0.06); model.root.position.y = Math.sin(now / 1300) * 0.05 + Math.sin(dressHop * Math.PI) * 0.18; model.animate(dt, { flap: 0.42 + Math.sin(now / 2600) * 0.2 + dressHop * 0.5, bank: Math.sin(now / 1500) * 0.3 });
  turntable.visible = !choosing; globe.group.visible = choosing; camera.up.set(0, 1, 0); camera.fov = 36; camera.zoom = choosing ? globe.z : 1; camera.position.set(0, 0.7, wide ? 6.6 : 9.5);
  if (choosing) { camera.position.set(0, 0, W / H > 1 ? 4.1 : 4.1 / Math.max(W / H, 0.45)); camera.lookAt(0, 0, 0); } else { camera.lookAt(0, 0.05, 0); }
  camera.setViewOffset(W, H, st === 'design' && wide ? 200 : 0, st === 'design' && !wide ? H * 0.24 : 0, W, H); camera.updateMatrixWorld(); if (choosing) { globe.update(dt, camera, W, H); $('zoomIn').disabled = globe.tz >= 40; $('zoomOut').disabled = globe.tz <= 1; }
  lobbyClouds.update(camera.position); post.final.uniforms.uRush.value = 0; post.render(lobby, camera);
}
function frame(now) {
  requestAnimationFrame(frame); const raw = (now - last) / 1000, dt = clamp(raw, 0.001, 0.05); last = now; renderer.info.reset(); if (refit) { const v = refit; refit = null; fit(v); resize(); }
  if (game && !picking) { camera.zoom = 1; camera.clearViewOffset(); flyFrame(dt, now); } else lobbyFrame(dt, now);
  if (document.hidden) governor.pause(); else governor.tick(raw, !!game?.city?.loading);
}
dress(true); resize(); stage('design'); requestAnimationFrame(frame);
setInterval(() => { const gone = !!away(), now = `${gone} ${document.hidden}`; if (told !== now) { told = now; net.send({ t: 'away', on: gone, hidden: document.hidden }); } if (game && gone) flyHidden(); }, 200); // stay with the flock while the tab is in the background
function flyHidden() { // hold formation with friends; on your own, wait where you are
  const f = game.flyer, t = flockTime(); for (const b of game.birds.values()) if (b.buf.length > 3) b.buf.splice(0, b.buf.length - 2);
  if (f.mode === 'down' && f.downFor > 0) { if (!f.landed) f.update(0.05, t, { x: 0, y: 0 }, mySlot(), [], company()); return net.send({ t: 's', s: [Math.round(net.now() - game.place.start), f.pos.x + world.off.x, f.pos.y, f.pos.z + world.off.z, f.yaw, f.pitch, f.roll, 0, 0, 0] }); }
  if (f.cage) { if (f.mode === 'gather') { f.mode = 'fly'; f.pos.copy(f.corner.pos); } hold = null; return net.send({ t: 's', s: [Math.round(net.now() - game.place.start), f.pos.x + world.off.x, f.pos.y, f.pos.z + world.off.z, f.yaw, 0, 0, 0, 0.6, 0] }); }
  if (f.perch) { f.pos.copy(f.perch.to); return net.send({ t: 's', s: [Math.round(net.now() - game.place.start), f.pos.x + world.off.x, f.pos.y, f.pos.z + world.off.z, f.yaw, 0, 0, 0, 0, 2] }); } // still sitting on its mountain
  const co = f.flock = company(); if (f.crashed) { f.crashed = false; f.roll = f.pitch = 0; f.pos.y += 75; f.safe = 6; } f.mode = 'fly'; for (const h of game.hazards.splice(0)) h.dispose(); let v = 0; if (f.auto || co.size > 1 || co.stray) { f.auto = true; const s = f.station(t, mySlot()); if (co.lead || co.onRoute) { f.pos.copy(s.pos); f.yaw = s.yaw; f.pitch = s.pitch || 0; f.roll = s.slotBank; v = s.speed; } }
  travel(co); net.send({ t: 's', s: [Math.round(net.now() - game.place.start), f.pos.x + world.off.x, f.pos.y, f.pos.z + world.off.z, f.yaw, f.pitch, f.roll, v, 0.4, 0] });
}
window.__flock = { post, get game() { return game; }, get lounge() { return lounge; }, get world() { return world; }, voice, net, camera, renderer, governor, get quality() { return sharp(); }, keys };
