// Everything adrift among the planets, shared by browser and server. Where each one is depends only on the flock's clock, so everyone
// sees the same thing in the same place. Same units and origin as planetlist.js.
import { PLANETS } from './planetlist.js';
const of = (id, x = 0, y = 0, z = 0) => { const p = PLANETS.find(p => p.id === id).at; return [p[0] + x, p[1] + y, p[2] + z]; };
export const NEAR = 450; // how close to one you must be to hit it
/** `ring`: circles `at` this far out, at `v` units a second, tilted by `tilt`. `secret`: no name until you are close. `fixed`: does not drift, and has to be aimed at. */
export const THINGS = [
  { id: 'station', name: 'the Space Station', type: 'Someone has to go out and wipe that', pts: 1200, r: 62, at: [0, 8300, 0], ring: 3400, v: 48, tilt: 0.22, ph: 0.4 },
  { id: 'hubble', name: 'the Hubble Telescope', type: 'The pictures are blurry again', pts: 1500, r: 42, at: [0, 9000, 0], ring: 4600, v: 58, tilt: -0.3, ph: 2.6 },
  { id: 'dish', name: 'a TV satellite', type: 'Half of Ohio just missed the game', pts: 1000, r: 40, at: [0, 7900, 0], ring: 2300, v: 40, tilt: 0.1, ph: 4.4 },
  { id: 'sputnik', name: 'Sputnik', type: 'Beep. Beep. Splat', pts: 2000, r: 34, at: [0, 9600, 0], ring: 5600, v: 75, tilt: 0.5, ph: 5.4 },
  { id: 'astronaut', name: 'an astronaut', type: 'Houston, we have a splat', pts: 140, r: 40, at: [1100, 8500, -1700], ring: 600, v: 9, tilt: 0.25, ph: 1.7 },
  { id: 'golf', name: 'the golf ball', type: 'Still in play', pts: 2500, r: 44, at: of('moon'), ring: 960, v: 62, tilt: 0.35, ph: 1 },
  { id: 'flag', name: 'the flockify flag', type: 'One small poop for a bird', pts: 4200, r: 48, at: [3489, 10472, -10390], fixed: true },
  { id: 'comet', name: 'the comet', type: 'It will be back to complain', pts: 3000, r: 130, at: [12000, 27000, 4000], ring: 26000, v: 130, tilt: 0.3, ph: 3.6, far: 90000 },
  { id: 'cow', name: 'a cow', type: 'It was only jumping over the Moon', pts: 3000, r: 46, at: of('moon'), ring: 1180, v: 70, tilt: 1.35, ph: 3, secret: true },
  { id: 'teapot', name: 'the teapot', type: 'Nobody could prove it was here', pts: 3500, r: 44, at: [-12400, 8900, -12700], secret: true },
  { id: 'dog', name: 'a very good space dog', type: 'Still a very good dog', pts: 3500, r: 40, at: of('venus', -900, 500, 1500), secret: true },
  { id: 'sock', name: 'the other sock', type: 'So this is where they go', pts: 3000, r: 40, at: of('mercury', 700, 350, -900), secret: true },
  { id: 'car', name: 'a red convertible', type: 'The driver did not look back', pts: 4000, r: 46, at: of('mars'), ring: 1700, v: 55, tilt: 0.15, ph: 2, secret: true },
  { id: 'slab', name: 'the monolith', type: 'It taught the apes nothing about this', pts: 5000, r: 90, at: of('jupiter', 5300, 700, 900), secret: true },
  { id: 'beef', name: 'the great beef, heavy', type: 'Extra cosmic sauce', pts: 5500, r: 90, at: of('saturn'), ring: 7300, v: 60, tilt: 0.47, ph: 5, secret: true },
  { id: 'duck', name: 'a rubber duck', type: 'Squeak', pts: 4500, r: 60, at: of('uranus', 1900, 300, 1700), secret: true },
  { id: 'whale', name: 'a very surprised whale', type: 'It was having a lovely time', pts: 6000, r: 130, at: of('neptune', -1900, 500, -1500), secret: true },
  { id: 'voyager', name: 'Voyager 1', type: 'It came all this way for that', pts: 5000, r: 46, at: of('pluto', -2200, 900, 1500), secret: true },
];
export const ALIENS = {
  saucer: { name: 'a flying saucer', type: 'They came in peace', pts: 3000, r: 52 },
  jelly: { name: 'a space jellyfish', type: 'It glowed a little brighter', pts: 2500, r: 60 },
  tourist: { name: 'an alien tourist', type: 'That is going in the holiday photos', pts: 4000, r: 40 },
  mother: { name: 'the mothership', type: 'Take that to your leader', pts: 6500, r: 190 },
};
const KINDS = ['saucer', 'saucer', 'saucer', 'jelly', 'jelly', 'jelly', 'tourist', 'tourist', 'tourist', 'mother'], SPOTS = ['earth', 'earth', 'moon', 'venus', 'mars', 'mercury', 'jupiter', 'saturn', 'uranus', 'neptune', 'pluto', 'proxb'];
export const SLOTS = 6, VISIT = 160; // how many aliens are about at once, and for how many seconds each stays
export const rnd = (...n) => { let h = 2166136261; for (const v of n) { h = Math.imul(h ^ (v | 0), 16777619); h = Math.imul(h ^ (h >>> 13), 1274126177); } return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
/** The alien in this slot now, or the one with this turn. Slot 0 always stays near the Earth. */
export function alien(slot, clock, turn = Math.floor(clock / VISIT + slot / SLOTS)) {
  const q = i => rnd(slot + 1, turn + 7, i), kind = KINDS[Math.floor(q(1) * KINDS.length)], a = ALIENS[kind], spot = slot ? SPOTS[Math.floor(q(2) * SPOTS.length)] : 'earth', p = PLANETS.find(p => p.id === spot), out = p ? p.r * (spot === 'saturn' ? 2.6 : 1.2) + a.r + 500 + q(3) * 900 : 1500 + q(3) * 2200, w = q(4) * 6.283, c = p ? p.at : [0, 8800, 0];
  return { ...a, id: `alien:${slot}:${turn}`, kind, slot, turn, since: (turn - slot / SLOTS) * VISIT, home: [c[0] + Math.cos(w) * out, c[1] + (q(5) - 0.3) * out * 0.5, c[2] + Math.sin(w) * out], w: q(6) * 6.283 };
}
/** Where one of these is at this time, written into `out`. */
export function whereIs(b, clock, out = [0, 0, 0]) {
  if (b.home) { const t = clock, k = b.kind === 'mother' ? 0.4 : 1; out[0] = b.home[0] + Math.sin(t * 0.11 * k + b.w) * 330; out[1] = b.home[1] + Math.sin(t * 0.17 * k + b.w * 2) * 130; out[2] = b.home[2] + Math.cos(t * 0.09 * k + b.w) * 330; return out; }
  if (b.fixed) { out[0] = b.at[0]; out[1] = b.at[1]; out[2] = b.at[2]; return out; }
  if (!b.ring) { out[0] = b.at[0]; out[1] = b.at[1] + Math.sin(clock * 0.2) * 20; out[2] = b.at[2]; return out; }
  const a = b.ph + clock * b.v / b.ring, x = Math.cos(a) * b.ring; out[0] = b.at[0] + x * Math.cos(b.tilt); out[1] = b.at[1] + x * Math.sin(b.tilt); out[2] = b.at[2] + Math.sin(a) * b.ring; return out;
}
/** Look one up by id. An alien that has just left still counts for a moment. */
export function thing(id, clock) {
  const m = /^alien:(\d):(-?\d+)$/.exec(id); if (!m) return THINGS.find(b => b.id === id); if (+m[1] >= SLOTS) return null; const b = alien(+m[1], clock, +m[2]), age = clock - b.since; return age > -1 && age < VISIT + 5 ? b : null;
}
// Meteor showers: the same rocks everywhere, repeating through space, so friends flying together dodge the same ones.
export const BOX = 2400, ROCKS = 110, SPELL = 45;
export function shower(clock) { const n = Math.floor(clock / SPELL), t = clock - n * SPELL, on = rnd(n, 91) < 0.4, a = rnd(n, 5) * 6.283, v = 330 + rnd(n, 6) * 200; return { n, k: on ? Math.min(1, t / 5, (SPELL - t) / 5) : 0, vel: [Math.cos(a) * v, -v * 0.35, Math.sin(a) * v] }; }
