// Wingmates: the rules, shared by browser and server. Tune them here.
export const SHARE = 0.75;     // what each of a pair gets when either hits something. Half each would leave nobody better off for teaming up
export const MEET = 130;       // how close two birds must be to link
export const NEAR = 190;       // how close they must stay to share
export const ANSWER = 4;       // seconds to match a trick or answer a call
export const PART = 30;        // seconds apart before the link breaks
export const REST = 8;         // seconds before a bird can link again
export const NERVE = 0.7;      // seconds of holding past the hardest throw before it will lock onto a wingmate
/** Rolling either way is the same trick: mirroring looks best. */
export const move = k => /^roll/.test(k) ? 'roll' : k;
export const split = pts => Math.round(pts * SHARE);
