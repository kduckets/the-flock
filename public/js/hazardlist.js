// Things that get in the flock's way. Shared by browser and server.
export const FIRST = [50, 90], GAP = [100, 200]; // seconds before the first one, then between them
export const DOWN = 20;                          // seconds on the ground after a crash
export const LEAD = 7;                           // seconds of warning
export const VEER = [-3, -0.4];                  // seconds before it arrives: it corrects its course towards a bird, by up to `veer`, then holds. Dodge late!
/** Where to correct to, for a bird that would be at `p` when it arrives. */
export const veerTo = (h, p) => { const d = [p.x - h.x, p.y - h.y, p.z - h.z], l = Math.hypot(...d), k = Math.min(1, HAZARDS[h.kind].veer / (l || 1)); return d.map(v => v * k); };
// `by` finishes "Ana was hit by ...". Roughly easiest first. A `pack` is that many separate flyers: hit one with poop and it drops.
export const HAZARDS = {
  balloons: { name: 'Hot air balloons', by: 'a hot air balloon', before: 13, after: 16, veer: 28 },
  helicopter: { name: 'Helicopter', by: 'a helicopter', before: 11, after: 11, veer: 80 },
  plane: { name: 'Plane', by: 'a plane', before: 9, after: 8, veer: 95 },
  rivals: { name: 'Rival birds', by: 'a rival bird', before: 10, after: 9, veer: 100, pack: 13 },
  drones: { name: 'Drone swarm', by: 'a drone', before: 11, after: 9, veer: 62, pack: 18 },
  satellite: { name: 'Falling satellite', by: 'a falling satellite', before: 8, after: 6, veer: 130 },
  meteors: { name: 'Meteors', by: 'a meteor', before: 7, after: 7, veer: 130 },
};
