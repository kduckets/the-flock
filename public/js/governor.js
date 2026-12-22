// Keeps slow machines smooth. Everyone starts at level 0, the full picture. Only a machine that measurably cannot keep up
// moves down the list, and it moves back up when there is room. `?quality=high` or `?quality=light` fixes the level.
export const LEVELS = [
  { px: 9, reach: 1, wood: 1, clouds: 1, detail: 2.6, msaa: 4 },
  { px: 1.25, reach: 0.75, wood: 0.75, clouds: 1, detail: 2.6, msaa: 4 },
  { px: 1, reach: 0.55, wood: 0.5, clouds: 0.65, detail: 2.1, msaa: 2, lite: true },
  { px: 0.8, reach: 0.4, wood: 0.36, clouds: 0.45, detail: 1.8, msaa: 0, lite: true, plain: true },
  { px: 0.6, reach: 0.3, wood: 0.25, clouds: 0.3, detail: 1.6, msaa: 0, lite: true, plain: true },
];
const KEY = 'flockLevel', DAYS = 14 * 864e5, LAST = LEVELS.length - 1, WINDOW = 1.5, SETTLE = 1.2;

export class Governor {
  constructor(apply, { fixed = null, guess = 0, store = null } = {}) {
    Object.assign(this, { apply, store, fixed: fixed != null, level: fixed ?? guess, capped: false, locked: false }); this.frames = 0; this.sum = 0; this.worst = []; this.rest = SETTLE; this.poor = 0; this.good = 0; this.sinceUp = 1e9; this.trial = null;
    if (!this.fixed) try { const s = JSON.parse(store?.[KEY] || 'null'); if (s && Date.now() - s.at < DAYS && s.level >= 0 && s.level <= LAST) { this.level = s.level; this.locked = !!s.locked; } } catch { /* start fresh */ }
  }
  get now() { return LEVELS[this.level]; }
  #go(level) { level = Math.max(0, Math.min(LAST, level)); if (level === this.level) return; this.level = level; this.rest = SETTLE; this.poor = this.good = 0; this.apply(this.now, level); try { if (this.store) this.store[KEY] = JSON.stringify({ level, locked: this.locked, at: Date.now() }); } catch { /* private window */ } }
  /** Back from another tab: forget what was being measured. */
  pause() { this.frames = this.sum = this.poor = 0; this.worst = []; this.rest = SETTLE; }
  /** Call every frame with the real time it took. `busy` means scenery is still arriving, when some stutter is normal. */
  tick(dt, busy = false) {
    if (this.fixed || dt > 4) return; this.sinceUp += dt; if ((this.rest -= dt) > 0) return; this.frames++; this.sum += dt; this.worst = [...this.worst, dt].sort((a, b) => b - a).slice(0, 4); if (this.sum < WINDOW || this.frames < 3) return;
    // A true average, because an overloaded graphics card hands out frames in quick bursts and then stalls. A few long frames among many good ones are forgiven.
    const spare = this.frames >= 40 ? this.worst : [], fps = this.fps = (this.frames - spare.length) / (this.sum - spare.reduce((a, b) => a + b, 0)); this.frames = this.sum = 0; this.worst = [];
    const thirty = fps > 27.5 && fps < 32; if (this.trial) { const from = this.trial.level; this.trial = null; if (thirty) { this.capped = true; return this.#go(from); } } // held at 30 by the browser or a battery saver: drawing less will not help
    const want = this.capped || busy ? 26 : 42;
    if (fps < want) {
      this.good = 0; if (++this.poor < 2 || this.level === LAST) return; // two poor spells in a row, so one hiccup counts for nothing
      if (this.sinceUp < 25) this.locked = true; if (thirty) this.trial = { level: this.level }; this.#go(this.level + (fps < 20 ? 2 : 1));
    } else { this.poor = 0; this.good = fps > (this.capped ? 28 : 56) ? this.good + 1 : 0; if (this.level && !this.locked && !busy && this.good >= 16) { this.sinceUp = 0; this.#go(this.level - 1); } }
  }
}

/** A first guess, so the very slowest machines are not greeted by a slideshow. Anything unknown gets the full picture. */
export function guessLevel(gl) { let name = ''; try { const e = gl.getExtension('WEBGL_debug_renderer_info'); name = String(gl.getParameter(e ? e.UNMASKED_RENDERER_WEBGL : gl.RENDERER)); } catch { /* hidden */ } if (/swiftshader|llvmpipe|softpipe|software|basic render/i.test(name)) return LAST; return /HD Graphics (3000|4000|5000|6000)\b/i.test(name) ? 1 : 0; }
