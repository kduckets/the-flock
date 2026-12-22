// Poop battles: the rules, shared by browser and server. Tune them here.
export const HITS = 3;               // hits on one bird that end it
export const ROOM = 80;              // radius of the cage
export const READY = 3.4;            // seconds from the challenge until the first shot is allowed
export const LIMIT = 150;            // seconds before it is called off with no winner
export const RELOAD = 2.5;           // seconds between shots inside the cage
export const TRUCE = 20;             // seconds afterwards when neither bird can be dragged into another
export const LEFT = 8;               // seconds a fighter may be gone (tab hidden, connection lost) before giving up the fight

export const TAP = 0.2, FULL = 1.1;  // a press shorter than TAP just drops; FULL more seconds is the hardest throw
export const SIGHT = 270;            // how far away a bird can be locked on to
export const GRAB = 30;              // how far a locked shot can bend towards a bird that turns
export const DODGE = 0.65;           // a trick started this recently shakes a shot off...
export const DODGE_REST = 2.2;       // ...but not two in quick succession
export const DROP_HIT = 6;           // how close an unguided one must pass

/** Holding longer throws further, and higher. */
export const reach = charge => 75 + 205 * charge;
export const airtime = (dist, charge) => Math.min(2.2, 0.2 + dist / 140 + 0.35 * charge);
export const loft = (dist, charge) => 2 + 24 * charge * Math.min(1, 0.35 + dist / 160);
