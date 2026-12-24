// The solar system above the clouds, shared by browser and server. Places are in world units from the spot where the flock left the
// atmosphere: x towards the Sun, y up. Sizes and distances are made for flying, not for astronomers, but the order is right.
export const AIRLESS = 3400;  // a bird this high is on its way to space, and out of the flock's business on the ground
export const REACH = 1000;    // how close to the surface you must be to hit a planet
export const PLANETS = [
  { id: 'moon', name: 'the Moon', type: 'Magnificent desolation', at: [1400, 8600, -2600], r: 420, pts: 1000 },
  { id: 'venus', name: 'Venus', type: 'The hottest planet of them all', at: [6500, 10000, 1800], r: 700, pts: 1500 },
  { id: 'mercury', name: 'Mercury', type: 'Small, fast and freshly decorated', at: [11000, 12000, -1800], r: 400, pts: 2000 },
  { id: 'sun', name: 'the Sun', type: 'It evaporated, but it counts', at: [18500, 15000, 1500], r: 3400, pts: 3000 },
  { id: 'mars', name: 'Mars', type: 'The first sign of life', at: [-4800, 10200, -3200], r: 560, pts: 1500 },
  { id: 'jupiter', name: 'Jupiter', type: 'Now with two spots', at: [-11000, 13000, 2500], r: 2400, pts: 2500 },
  { id: 'saturn', name: 'Saturn', type: 'Ringed, and dinged', at: [-19000, 14500, -4500], r: 1900, pts: 3500 },
  { id: 'uranus', name: 'Uranus', type: 'No comment', at: [-26000, 17500, 1500], r: 1100, pts: 4000 },
  { id: 'neptune', name: 'Neptune', type: 'The windiest planet', at: [-32500, 16000, -3000], r: 1050, pts: 4500 },
  { id: 'pluto', name: 'Pluto', type: 'Still a planet to us', at: [-37500, 19000, 1500], r: 220, pts: 5000 },
];
