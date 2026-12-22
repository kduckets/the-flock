// Aerobatics. A trick is a rotation plus a path laid over normal flight, so every player sees the same move.
import * as THREE from 'three';

const TAU = Math.PI * 2, bell = q => Math.sin(Math.PI * q), ease = q => q * q * (3 - 2 * q);
const clamp = v => Math.min(1, Math.max(0, v));
/** How far round the half loop of a U-turn is, in radians. */
export const climb = q => Math.PI * ease(clamp(q / 0.58));
const helix = (r, a, dir = 1) => [dir * r * Math.sin(a), r * (1 - Math.cos(a)), 0];

// turn(q) -> [flip, spin, roll] in radians. path(q) -> [right, up, forward] in world units. q runs 0 to 1.
export const TRICKS = {
  rollL: { name: 'Barrel roll', time: 0.8, turn: e => [0, 0, TAU * e], path: e => helix(1.3, TAU * e, -1), tuck: 0.6, dash: -1 },
  rollR: { name: 'Barrel roll', time: 0.8, turn: e => [0, 0, -TAU * e], path: e => helix(1.3, TAU * e), tuck: 0.6, dash: 1 },
  backflip: { name: 'Backflip', key: '1', time: 0.95, turn: e => [TAU * e, 0, 0], path: (e, q) => [0, 3.4 * bell(q), 1.2 * Math.sin(TAU * e)], tuck: 0.35 },
  frontflip: { name: 'Front flip', key: '2', time: 0.9, turn: e => [-TAU * e, 0, 0], path: (e, q) => [0, 2.8 * bell(q), 0.8 * bell(q)], tuck: 0.65, kick: 26 },
  loop: { name: 'Loop the loop', key: '3', time: 2.1, turn: e => [TAU * e, 0, 0], path: e => [0, 6 * (1 - Math.cos(TAU * e)), 5 * Math.sin(TAU * e)], tuck: 0.15, wide: 1.7 },
  corkscrew: { name: 'Corkscrew', key: '4', time: 1.6, turn: e => [0, 0, -TAU * 4 * e], path: (e, q) => helix(2.4 * bell(q), TAU * 2 * e), tuck: 0.9, wide: 1.15, surge: 20 },
  helicopter: { name: 'Helicopter', key: '5', time: 1.35, turn: (e, q) => [0.35 * bell(q), -TAU * 3 * e, 0], path: (e, q) => [0, 3.6 * bell(q), 0], tuck: 0 },
  rodeo: { name: 'Rodeo flip', key: '6', time: 1.3, turn: e => [TAU * e, 0, -TAU * 2 * e], path: (e, q) => [1.6 * Math.sin(TAU * e), 4.6 * bell(q), 0], tuck: 0.45, wide: 1.15 },
  // Half a loop, then half a roll, to come out higher and heading home. `about` means the flight path itself turns round (see Flyer).
  uturn: { name: 'U-turn', key: '7', time: 1.5, turn: (e, q) => [climb(q), 0, Math.PI * ease(clamp((q - 0.52) / 0.42))], path: () => [0, 0, 0], tuck: 0.3, wide: 1.6, about: true },
};

const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1);
const qa = new THREE.Quaternion(), qb = new THREE.Quaternion();

export class Trickster {
  constructor() { this.kind = null; this.q = 0; this.next = null; this.offset = new THREE.Vector3(); }
  get move() { return TRICKS[this.kind]; }
  get power() { return this.kind ? bell(this.q) : 0; }
  start(kind) { this.kind = kind; this.q = 0; this.from = null; }
  stop() { this.kind = this.next = null; this.offset.set(0, 0, 0); }
  /** Advance, then pose `root`, which must already hold the bird's normal position and heading. */
  apply(dt, root, yaw) {
    if (!this.kind) return; const m = this.move; this.q += dt / m.time;
    if (this.q >= 1) { this.kind = null; this.offset.set(0, 0, 0); return; }
    const e = ease(this.q), [flip, spin, roll] = m.turn(e, this.q), [r, u, f] = m.path(e, this.q), s = Math.sin(yaw), c = Math.cos(yaw);
    this.offset.set(c * r - s * f, u, -s * r - c * f); root.position.add(this.offset);
    if (m.about) { // the heading swings round underneath, so pose from the one it began with and ease in and out
      this.from ??= yaw; qb.setFromAxisAngle(Y, this.from).multiply(qa.setFromAxisAngle(X, flip)).multiply(qa.setFromAxisAngle(Z, roll)); root.quaternion.slerp(qb, clamp(this.q / 0.12) * clamp((1 - this.q) / 0.12)); return;
    }
    root.quaternion.multiply(qa.setFromAxisAngle(X, flip)).multiply(qa.setFromAxisAngle(Y, spin)).multiply(qa.setFromAxisAngle(Z, roll));
  }
}
