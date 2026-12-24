// The solar system above the clouds, shared by browser and server. Places are in world units from the spot where the flock left the
// atmosphere: x east, y up, z south. Sizes and distances are made for flying, not for
// astronomers: they lie in every direction, further out in roughly the right order, with a lot of nothing in between.
export const AIRLESS = 3400;  // a bird this high is on its way to space, and out of the flock's business on the ground
export const REACH = 1000;    // how close to the surface you must be to hit a planet
export const PLANETS = [
  { id: 'moon', name: 'the Moon', type: 'Magnificent desolation', at: [3800, 10000, -10500], r: 520, pts: 1000 },
  { id: 'venus', name: 'Venus', type: 'The hottest planet of them all', at: [30000, 13800, -8000], r: 900, pts: 1500 },
  { id: 'mercury', name: 'Mercury', type: 'Small, fast and freshly decorated', at: [30200, 32100, 23600], r: 520, pts: 2000 },
  { id: 'sun', name: 'the Sun', type: 'It evaporated, but it counts', at: [77200, 24000, 13600], r: 6500, pts: 3000 },
  { id: 'mars', name: 'Mars', type: 'The first sign of life', at: [-23900, 13000, -26500], r: 720, pts: 1500 },
  { id: 'jupiter', name: 'Jupiter', type: 'Now with two spots', at: [-66500, 35700, 9300], r: 3400, pts: 2500 },
  { id: 'saturn', name: 'Saturn', type: 'Ringed, and dinged', at: [-54200, 32600, 77500], r: 2700, pts: 3500 },
  { id: 'uranus', name: 'Uranus', type: 'No comment', at: [-18100, 70500, -102900], r: 1500, pts: 4000 },
  { id: 'neptune', name: 'Neptune', type: 'The windiest planet', at: [37700, 36300, 140600], r: 1450, pts: 4500 },
  { id: 'pluto', name: 'Pluto', type: 'Still a planet to us', at: [-111900, 132300, -40700], r: 420, pts: 5000 },
  // Past the edge of the solar system.
  { id: 'proxima', name: 'Proxima Centauri', type: 'The star next door', at: [-131600, 152000, 76000], r: 2300, pts: 6000, star: ['.75, .03, .0', '1., .2, .05'] },
  { id: 'proxb', name: 'Proxima b', type: 'There goes the neighborhood', at: [-122500, 148500, 70500], r: 900, pts: 6500 },
  { id: 'hole', name: 'the black hole', type: 'It got away with it, and so did you', at: [163600, 40800, -163600], r: 3000, pts: 7000 },
];
export const NEBULA = { name: 'the nebula', at: [77300, 120200, 92100], r: 26000 };
