// Keeps slow machines smooth. Everyone starts at level 0, the full picture. Only a machine that measurably cannot keep up
// moves down the list, and it always tries to move back up once things run smoothly again. `?quality=high` or `?quality=light` fixes the level.
export const LEVELS = [
  { px: 9, reach: 1, wood: 1, clouds: 1, detail: 2.6, msaa: 4 },
  { px: 1.45, reach: 1, wood: 1, clouds: 1, detail: 2.6, msaa: 4 }, // all but invisible. Changing `msaa` stalls the graphics card for a moment, so that comes later
  { px: 1.25, reach: 0.75, wood: 0.75, clouds: 1, detail: 2.6, msaa: 4 },
  { px: 1, reach: 0.55, wood: 0.5, clouds: 0.65, detail: 2.1, msaa: 2, lite: true },
  { px: 0.8, reach: 0.4, wood: 0.36, clouds: 0.45, detail: 1.8, msaa: 0, lite: true, plain: true },
  { px: 0.6, reach: 0.3, wood: 0.25, clouds: 0.3, detail: 1.6, msaa: 0, lite: true, plain: true },
];
const FIRST = 5, LONGEST = 400; // smooth spells needed before trying a better picture; each failed try waits six times longer
const KEY = 'flockPicture', DAYS = 14 * 864e5, LAST = LEVELS.length - 1, GENTLE = 1, WINDOW = 1.5, SETTLE = 1.2;

export class Governor {
  constructor(apply, { fixed = null, guess = 0, store = null } = {}) {
    Object.assign(this, { apply, store, fixed: fixed != null, level: fixed ?? guess, capped: false, need: FIRST, held: 0 }); this.frames = 0; this.sum = 0; this.worst = []; this.rest = SETTLE; this.poor = 0; this.good = 0; this.sinceUp = 1e9; this.trial = null;
    if (!this.fixed) try { const s = JSON.parse(store?.[KEY] || 'null'); if (s && Date.now() - s.at < DAYS && s.level >= 0 && s.level <= LAST) { this.level = s.level; this.need = Math.max(FIRST, Math.min(30, s.need || FIRST)); } } catch { /* start fresh */ }
  }
  get now() { return LEVELS[this.level]; }
  #go(level) { level = Math.max(0, Math.min(LAST, level)); if (level === this.level) return; this.level = level; this.rest = SETTLE; this.poor = this.good = this.held = 0; this.apply(this.now, level); if (!level) this.#save(); }
  /** Remember a lower level only once it has lasted a while, so a busy minute on a fast computer is not held against it. */
  #save() { try { if (this.store) this.store[KEY] = JSON.stringify({ level: this.level, need: this.need, at: Date.now() }); } catch { /* private window */ } }
  /** Back from another tab: forget what was being measured. */
  pause() { this.frames = this.sum = this.poor = 0; this.worst = []; this.rest = SETTLE; }
  /** Call every frame with the real time it took. `busy` means scenery is still arriving, when some stutter is normal. */
  tick(dt, busy = false) {
    if (this.fixed || dt > 4) return; this.sinceUp += dt; const h = this.held; this.held += dt; if (h < 60 && this.held >= 60) this.#save(); if (this.sinceUp > 25 && this.sinceUp - dt <= 25) this.need = FIRST; if ((this.rest -= dt) > 0) return; this.frames++; this.sum += dt; this.worst = [...this.worst, dt].sort((a, b) => b - a).slice(0, 4); if (this.sum < WINDOW || this.frames < 3) return;
    // A true average, because an overloaded graphics card hands out frames in quick bursts and then stalls. A few long frames among many good ones are forgiven.
    const spare = this.frames >= 40 ? this.worst : [], uneven = spare[3] * this.frames / this.sum > 1.5, fps = this.fps = (this.frames - spare.length) / (this.sum - spare.reduce((a, b) => a + b, 0)); this.frames = this.sum = 0; this.worst = [];
    const thirty = fps > 27.5 && fps < 32; if (this.trial) { const from = this.trial.level; this.trial = null; if (thirty) { this.capped = true; return this.#go(from); } } // held at 30 by the browser or a battery saver: drawing less will not help
    const want = this.capped || busy ? 26 : 42, judder = uneven && !this.capped && this.level < GENTLE; // a few frames missed every second is worth a step nobody can see
    if (fps < want || judder) {
      this.good = 0; if (++this.poor < (fps < 28 ? 2 : 3) || this.level === LAST) return; // poor spells in a row, so one hiccup counts for nothing
      const back = this.sinceUp < 25; if (back) { this.need = Math.min(LONGEST, this.need * 6); this.sinceUp = 1e9; } if (thirty) this.trial = { level: this.level }; this.#go(this.level + (back ? 1 : fps < 20 ? 3 : fps < 28 ? 2 : 1));
    } else { this.poor = 0; this.good = !(uneven && this.level <= GENTLE) && fps > (this.capped ? 28 : 52) ? this.good + 1 : 0; if (this.level && !busy && this.good >= this.need) { this.sinceUp = 0; this.#go(this.level - 1); } }
  }
}

/** A first guess, so the very slowest machines are not greeted by a slideshow. Anything unknown gets the full picture. */
export function guessLevel(gl) { let name = ''; try { const e = gl.getExtension('WEBGL_debug_renderer_info'); name = String(gl.getParameter(e ? e.UNMASKED_RENDERER_WEBGL : gl.RENDERER)); } catch { /* hidden */ } if (/swiftshader|llvmpipe|softpipe|software|basic render/i.test(name)) return LAST; return /HD Graphics (3000|4000|5000|6000)\b/i.test(name) ? 2 : 0; }
