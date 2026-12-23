// Creatures that turn up on the map, and Clyde. Shared by browser and server.
export const FIRST = [20, 40], GAP = [50, 95]; // seconds before the first sighting, then between them
export const STAY = 240, MOST = 3;             // how long one stays, and how many at once in one area
export const REACH = 10;                       // land this close, in world units, and it counts (a creature's own `reach` wins)

// `what` finishes "You hit ...". `cry` is what it says about it.
export const BEASTS = {
  bigfoot: { name: 'Bigfoot', what: 'Bigfoot', pts: 4000, note: 'Nobody will ever believe you', cry: 'Hrrngh!', roam: 13, pace: 0.2 },
  troll: { name: 'Troll', what: 'a troll', pts: 4000, note: 'It smelled bad already', cry: 'Grubbah!', roam: 10, pace: 0.15 },
  yeti: { name: 'Yeti', what: 'a yeti', pts: 4500, note: 'Abominable aim. Well done', cry: 'Rrraugh!', roam: 12, pace: 0.2 },
  jackalope: { name: 'Jackalope', what: 'a jackalope', pts: 3500, note: 'Small, fast and now furious', cry: 'Eep!', roam: 15, pace: 0.3 },
  unicorn: { name: 'Unicorn', what: 'a unicorn', pts: 5000, note: 'Its horn did not help', cry: 'Neigh!', roam: 15, pace: 0.24 },
  chupacabra: { name: 'Chupacabra', what: 'a chupacabra', pts: 5500, note: 'The goats send their thanks', cry: 'Skreeee!', roam: 14, pace: 0.26 },
  clyde: { name: 'Clyde', what: 'Clyde', pts: 6500, note: 'He was having such a nice day', cry: 'Hey! Not again!', roam: 9, pace: 0.2 },
  dragon: { name: 'Dragon', what: 'a dragon', pts: 9000, note: 'You should probably leave', cry: 'ROAR!', roam: 5, pace: 0.16 },
  suzy: { name: 'Suzy', what: 'Suzy the giant black cat', pts: 7000, note: 'She will remember this', cry: 'MEOW!', roam: 14, pace: 0.16, big: 1.8, reach: 17 },
  batcat: { name: 'Batcat', what: 'Batcat', pts: 7500, note: 'It has nine lives and a grudge', cry: 'Mreeeek!', roam: 18, pace: 0.24, big: 1.25, reach: 12 },
  buddy: { name: 'Buddy the Elf', what: 'Buddy the Elf', pts: 6000, note: 'He still wants to hug you', cry: 'I love poop!', roam: 16, pace: 0.2, big: 3.2, reach: 24, pole: true, odds: 3000 }, // only up north, where he is easier to find than his points suggest
  tuna: { name: 'Wicked Tuna', what: 'a wicked tuna', pts: 4500, note: 'They felt that in Gloucester', cry: 'Fish on!', roam: 20, pace: 0.24, water: true, big: 1.3, reach: 13 },
  moby: { name: 'Moby Dick', what: 'Moby Dick', pts: 6000, note: 'Ahab would be proud', cry: 'Thar I blow!', roam: 18, pace: 0.12, water: true, big: 1.7, reach: 18 },
  nessie: { name: 'Loch Ness Monster', what: 'the Loch Ness Monster', pts: 7500, note: 'Finally, some proof', cry: 'Blub!', roam: 18, pace: 0.15, water: true },
  kraken: { name: 'Kraken', what: 'the Kraken', pts: 8000, note: 'Eight arms and not one umbrella', cry: 'Glorp!', roam: 6, pace: 0.15, water: true },
};
/** Which creatures to look for next, best first. The more one is worth, the less often it comes up: twice the points, a quarter as likely. */
export function drawKinds(seen = [], n = 3, pole = false) {
  return Object.keys(BEASTS).filter(k => !seen.includes(k) && (pole || !BEASTS[k].pole)).map(k => [Math.random() ** ((BEASTS[k].odds || BEASTS[k].pts) / 1000) ** 2, k]).sort((a, b) => b[0] - a[0]).slice(0, n).map(k => k[1]);
}
/** Where a creature is at a moment on the flock's clock, in the flock's coordinates: a lazy figure of eight. */
export function whereabouts(b, clock) {
  const { roam, pace } = BEASTS[b.kind], a = (clock - b.at) * pace + b.seed % 628 / 100; return { x: b.x + Math.sin(a) * roam, z: b.z + Math.sin(a * 2) * roam * 0.5 };
}
