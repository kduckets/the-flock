// Notices when the microphone is picking up the speakers. It listens to nothing itself: it compares loudness figures the game
// already has, 20 times a second. An echo is a microphone that rises and falls just like the friends' voices, a moment later.
// Feedback is one steady note, in the microphone and coming back from friends at once.
const BIN = 50, SPAN = 100, LATE = 12, EARLY = 4; // ms in a step; steps in the window (5 s); how late an echo may be; how far to look the other way
export const LIKENESS = 0.8, TWICE = 3;           // how alike counts, and how many looks in a row (half a second apart)
export class EchoGuard {
  constructor() { this.mic = new Float32Array(SPAN); this.far = new Float32Array(SPAN); this.reset(); }
  reset(rest = 0) { this.n = 0; this.a = this.b = this.c = 0; this.t = 0; this.hits = 0; this.steady = 0; this.rest = rest; this.like = 0; }
  /** Call every frame with both loudness levels. `note()` is only asked for when things sound suspicious. `wait` holds back one of the two players in a howl,
   *  as muting the other is enough to stop it. Returns 'echo', 'feedback' or null. */
  hear(now, mic, far, note, wait = false) {
    if (!this.t || now - this.t > 1000) { const { rest } = this; this.reset(rest); this.t = now; } this.a += mic; this.b += far; this.c++; if (now - this.t < BIN) return null;
    const m = this.a / this.c, f = this.b / this.c; this.t += BIN * Math.floor((now - this.t) / BIN); this.a = this.b = this.c = 0;
    this.mic[this.n % SPAN] = Math.sqrt(m); this.far[this.n % SPAN] = Math.sqrt(f); this.n++;
    if (m > 0.25 && f > 0.25) { this.steady++; if (this.steady >= 12 && this.steady % 2 === 0 && !note()) this.steady = 0; if (this.steady >= (wait ? 56 : 24)) return 'feedback'; } else this.steady = 0;
    if (this.n < SPAN + this.rest || this.n % 10) return null; this.like = this.#alike(); this.hits = this.like > LIKENESS ? this.hits + 1 : 0; return this.hits >= (wait ? TWICE + 3 : TWICE) ? 'echo' : null;
  }
  /** How closely the microphone follows the friends' voices, 0 to 1; 0 when it does not come after them. */
  #alike() {
    const { mic, far, n } = this; let loud = 0, heard = 0; for (let i = 0; i < SPAN; i++) { loud += far[i] > 0.25; heard += mic[i] > 0.12; } if (loud < 25 || heard < 15) return 0;
    let best = 0, at = 0; for (let lag = -EARLY; lag <= LATE; lag++) {
      const len = SPAN - Math.abs(lag), from = n - SPAN; let sx = 0, sy = 0, xx = 0, yy = 0, xy = 0;
      for (let i = 0; i < len; i++) { const x = mic[(from + i + Math.max(lag, 0)) % SPAN], y = far[(from + i + Math.max(-lag, 0)) % SPAN]; sx += x; sy += y; xx += x * x; yy += y * y; xy += x * y; }
      const v = (xx - sx * sx / len) * (yy - sy * sy / len), r = v > 1e-6 ? (xy - sx * sy / len) / Math.sqrt(v) : 0; if (r > best) { best = r; at = lag; }
    }
    return at >= 1 ? best : 0;
  }
}
/** The pitch of a sound that is nearly all one note, or 0. */
export function pureNote(analyser) {
  const n = analyser.frequencyBinCount, a = new Float32Array(n); analyser.getFloatFrequencyData(a); let top = 1; for (let i = 2; i < n; i++) if (a[i] > a[top]) top = i; let all = 0, near = 0; for (let i = 1; i < n; i++) { const e = 10 ** (a[i] / 10); all += e; if (Math.abs(i - top) <= 2) near += e; }
  return near > all * 0.85 ? top * analyser.context.sampleRate / analyser.fftSize : 0;
}
