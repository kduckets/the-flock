// Poop battles: the rules, shared by browser and server. Tune them here.
export const HITS = 3;               // hits before a bird is out
export const ROOM = 70;              // radius of the cage for two birds
export const room = birds => Math.min(196, ROOM + (birds - 2) * 9); // and for more
export const HALF = 40;              // the cage is split down the middle: each side keeps to a flat wall this far back from it
export const span = r => Math.sqrt(r * r - HALF * HALF) - 7; // how far a bird can go from the middle of its wall...
export const TALL = 0.7;            // ...and this much of that up and down
export const RALLY = 2500;           // everyone this close is swept into the cage
export const TEAMS = ['Red', 'Blue'];
export const READY = 6;              // seconds from the challenge until the first shot is allowed...
export const FACE = 3.2;             // ...the last of them spent lined up, facing the other team
export const LIMIT = 240;            // seconds before the team with more birds left is given the match
export const RELOAD = 1.4;           // seconds between shots inside the cage
export const TRUCE = 20;             // seconds afterwards when neither bird can be dragged into another
export const LEFT = 8;               // seconds a fighter may be gone (tab hidden, connection lost) before giving up the fight

export const TAP = 0.2, FULL = 1.1;  // a press shorter than TAP just drops; FULL more seconds is the hardest throw
export const SIGHT = 270;            // how far away a bird can be locked on to
export const GRAB = 30;              // how far a locked shot can bend towards a bird that turns
export const DODGE = 0.8;            // a trick started this recently shakes a shot off...
export const DODGE_REST = 1.8;       // ...but not two in quick succession
export const DROP_HIT = 6;           // how close an unguided one must pass

// Inside the cage nothing is guided: a shot flies dead straight across from where the bird is, and has to hit. A held one is faster and bigger.
export const CAGE_FULL = 0.7;        // seconds of holding for the biggest
export const shotSpeed = charge => 125 + 60 * charge;
export const shotSize = (charge, huge) => huge ? 15 : 5.5 + 2 * charge; // how close to a bird's middle counts as a hit
export const HURT = 2.5;             // seconds after a hit when another cannot land
export const PERKS = {               // things to grab in the cage
  rapid: { name: 'Beef, heavy: rapid fire', secs: 10, reload: 0.4 },
  shield: { name: 'Shield: blocks the next hit' },
  sure: { name: 'Golden egg: your next shot is huge' },
};
export const loom = d => Math.min(5, Math.max(1, d / 18)); // fighters across the cage are drawn larger, about as big as they are to hit
export const PERK_EVERY = 5, PERK_MAX = 4, PERK_REACH = 11; // seconds between them, how many at once, how close is close enough

/** Holding longer throws further, and higher. */
export const reach = charge => 75 + 205 * charge;
export const airtime = (dist, charge) => Math.min(2.2, 0.2 + dist / 140 + 0.35 * charge);
export const loft = (dist, charge) => 2 + 24 * charge * Math.min(1, 0.35 + dist / 160);

/** Which way a team's wall lies from the middle of the cage. Birds there face the other way. */
export const wall = (b, team) => { const a = b.id % 628 / 100, s = team ? -1 : 1; return { x: Math.cos(a) * s, z: Math.sin(a) * s }; };
/** Where a fighter starts: lined up with its team, facing the other one across the cage. */
export function corner(b, id) {
  const me = b.sides.find(s => s.id === id), team = b.sides.filter(s => s.team === me.team), n = team.length, wide = n > 4 ? Math.ceil(n / 2) : n, i = team.indexOf(me), row = Math.floor(i / wide), across = Math.min(wide, n - row * wide), side = (i % wide - (across - 1) / 2) * 17, w = wall(b, me.team);
  return { x: b.x + w.x * HALF - w.z * side, y: b.y + (n > wide ? 8 - row * 16 : 0), z: b.z + w.z * HALF + w.x * side, yaw: Math.atan2(w.x, w.z) };
}
