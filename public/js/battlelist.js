// Poop battles: the rules, shared by browser and server. Tune them here.
export const HITS = 3;               // hits before a bird is out
export const ROOM = 150;             // radius of the cage for two birds
export const room = birds => Math.min(330, ROOM + (birds - 2) * 14); // and for more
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

// Inside the cage shots always carry, and home in. A held one is a big one that is harder to outfly.
export const CAGE_FULL = 0.7, CAGE_GRAB = [15, 32]; // seconds for a big one; how far a tapped and a held shot can bend
export const cageTime = (dist, charge) => 0.35 + dist / 130 + 0.1 * charge;
export const HURT = 2.5;             // seconds after a hit when another cannot land
export const PERKS = {               // things to grab in the cage
  rapid: { name: 'Beef, heavy: rapid fire', secs: 7, reload: 0.4 },
  shield: { name: 'Shield: blocks the next hit' },
  sure: { name: 'Golden egg: your next shot can\'t be dodged' },
};
export const loom = d => Math.min(3.4, Math.max(1, d / 38)); // fighters are drawn larger with distance, so nobody is ever a speck
export const PERK_EVERY = 5, PERK_MAX = 3, PERK_REACH = 15; // seconds between them, how many at once, how close is close enough

/** Holding longer throws further, and higher. */
export const reach = charge => 75 + 205 * charge;
export const airtime = (dist, charge) => Math.min(2.2, 0.2 + dist / 140 + 0.35 * charge);
export const loft = (dist, charge) => 2 + 24 * charge * Math.min(1, 0.35 + dist / 160);
