// The candy canes and gingerbread people of the North Pole. Shared by browser and server, so each one can be a target of its own. The models are in wonders.js.
import { metres } from './geo.js';
const R = '#c8202c', G = '#2f8f4a', S = [R, G, '#3a6fd0', '#e8b23a', '#a84fc0'], TAU = Math.PI * 2;
const cane = (x, z, h, ry, hex = R, twin) => ({ x, z, h, ry, hex, twin }), ginger = (x, z, ry, k, up, hex) => ({ ginger: true, x, z, ry, k, up, hex });
export const SWEET_POINTS = 345, PATCH = 2.6, POLE = 2.8; // the last two: world units to a unit here
/** Around the cabin: a lane of canes up to the door, and people waiting beside it. */
export const POLE_SWEETS = [...[0, 1, 2, 3, 4, 5].flatMap(i => [-1, 1].map(s => cane(15 + s * 3.6, 3.4 + i * 4.2, 7.5, -s * Math.PI / 2, i % 2 ? G : R))), cane(9.4, 1.4, 10, 2.2), cane(20.8, 1.4, 10, -2.2), ginger(8.4, 5, 0.3, 0.9, 1, G), ginger(22, 5.4, -0.3, 0.9, -1, R), ginger(2.6, 5, 0.2, 1.1, 1, S[2]), ginger(-3, 3, 0.35, 0.8, 0, G), ginger(15, 22, 0, 0.75, 1, S[3])];
const LAYOUTS = [
  n => [...[-1, 1].flatMap(s => [0, 1, 2, 3].map(i => cane(s * 5.2, i * 6 - 9, 11, -s * Math.PI / 2, i % 2 ? G : R))), ginger(0, 4, 0, 1.15, 1, S[n % 5]), ginger(-1.6, -7, 0.4, 0.8, -1, S[(n + 1) % 5])],
  () => [...[0, 1, 2, 3, 4].map(i => ginger(Math.sin(i / 5 * TAU) * 5.4, Math.cos(i / 5 * TAU) * 5.4, i / 5 * TAU, 0.85, 0, S[i])), cane(0, 0, 13, 0.6, R, G)],
  n => [cane(-5, 0, 14, 1.9), cane(4.6, -2, 11, -1.7, G), cane(7, 3, 8, -2.4), ginger(0, 0, 0, 1.3, 1, S[n % 5]), ginger(-3.4, 4.6, 0.5, 0.65, 0, S[(n + 2) % 5]), ginger(3.4, 4.4, -0.5, 0.65, -1, S[(n + 3) % 5])],
  n => [ginger(0, 0, 0, 1.4, n % 2 ? 1 : -1, S[n % 5])], // someone out for a walk alone
  n => [cane(-2.6, 0, 12, Math.PI / 2, n % 2 ? G : R), cane(2.6, 0, 12, -Math.PI / 2, n % 2 ? G : R)], // two canes leaning into a heart
  n => [ginger(-2.6, 0, 0.25, 1, 1, S[n % 5]), ginger(2.6, 0.4, -0.25, 1, -1, S[(n + 2) % 5]), cane(0, -4, 12, 0, n % 2 ? G : R)], // a pair saying hello
];
/** Patches in the snow: latitude, longitude, the way they face, and a layout. */
export const PATCHES = [
  [79.749, -75.99, 300, 0], [79.7585, -76.005, 150, 1], [79.76, -75.915, 220, 2], [79.7462, -75.925, 20, 0], [79.7715, -75.96, 200, 1], [79.756, -76.115, 90, 2], [79.735, -76.035, 340, 0], [79.747, -75.79, 280, 1], [79.778, -75.88, 215, 2], [79.77, -76.105, 130, 0],
  [79.7525, -76.045, 80, 3], [79.7405, -75.968, 0, 5], [79.7668, -76.03, 160, 4], [79.7648, -75.812, 250, 3], [79.7365, -75.885, 330, 4], [79.7272, -75.99, 10, 5], [79.7865, -75.96, 180, 3], [79.7418, -76.16, 60, 5], [79.7625, -76.185, 100, 3], [79.789, -76.07, 170, 5], [79.7845, -75.79, 230, 4], [79.7555, -75.72, 270, 5], [79.7335, -75.8, 300, 3], [79.7195, -76.06, 20, 3], [79.7235, -76.23, 50, 4], [79.752, -76.27, 90, 5], [79.7755, -76.22, 120, 4], [79.8, -75.9, 190, 5], [79.798, -76.15, 160, 3], [79.7105, -75.96, 5, 4], [79.7715, -75.69, 255, 3], [79.7395, -75.71, 290, 5],
].map(([lat, lon, az, look], n) => ({ lat, lon, az, small: look > 2, sweets: LAYOUTS[look](n) }));
const spot = (at, scale, { x, z }) => { const a = at.az * Math.PI / 180, m = metres(at.lat) * scale, east = (Math.sin(a) * z - Math.cos(a) * x) * m, north = (Math.cos(a) * z + Math.sin(a) * x) * m; return { lat: at.lat + north / 111320, lon: at.lon + east / (111320 * Math.cos(at.lat * Math.PI / 180)) }; };
const SAY = { ginger: ['an extra layer of icing', 'run, run, as fast as you can', 'right on the gumdrop buttons', 'still smiling', 'half baked anyway'], cane: ['no longer mint condition', 'now with a third stripe', 'right on the hook', 'peppermint with a twist'] };
/** Every sweet as a target, given where the pole is. */
export const sweetTargets = pole => [[pole, POLE, POLE_SWEETS], ...PATCHES.map(p => [p, PATCH, p.sweets])].flatMap(([at, scale, list], n) => list.map((s, i) => { const say = SAY[s.ginger ? 'ginger' : 'cane']; return { id: `sweet-${n}-${i}`, name: s.ginger ? 'Gingerbread person' : 'Candy cane', type: say[(n + i) % say.length], ...spot(at, scale, s), pts: SWEET_POINTS, secret: true }; }));
