// Things that get in the flock's way. Shared by browser and server.
export const FIRST = [50, 90], GAP = [100, 200]; // seconds before the first one, then between them
export const DOWN = 20;                          // seconds on the ground after a crash
export const RIVALS = 13;                        // birds in the rival flock. Hit one with poop and it drops
export const LEAD = 9;                           // seconds of warning
// `by` finishes "Ana was hit by ...". Roughly easiest first.
export const HAZARDS = {
  balloons: { name: 'Hot air balloons', by: 'a hot air balloon', before: 13, after: 16 },
  helicopter: { name: 'Helicopter', by: 'a helicopter', before: 11, after: 11 },
  plane: { name: 'Plane', by: 'a plane', before: 9, after: 8 },
  rivals: { name: 'Rival birds', by: 'a rival bird', before: 10, after: 9 },
  satellite: { name: 'Falling satellite', by: 'a falling satellite', before: 8, after: 6 },
  meteors: { name: 'Meteors', by: 'a meteor', before: 7, after: 7 },
};
