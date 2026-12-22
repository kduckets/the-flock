// A gentle noise filter for the microphone, run on the audio thread. It learns how loud the room is when nobody is talking,
// and turns the sound down (never off) between words. The sound is held back a few milliseconds so words keep their first letter.
const QUIET = 0.18;     // how much of the room is left between words
const MARGIN = 1.8;     // speech has to be this much louder than the room
const HOLD = 0.4;       // seconds to stay open after the last loud moment
const LOUDEST = 0.02;   // never mistake anything louder than this for the room
class MicFilter extends AudioWorkletProcessor {
  constructor() { super(); this.n = Math.round(sampleRate * 0.022); this.buf = new Float32Array(this.n); this.i = 0; this.level = 0; this.gain = 1; this.hold = 1; this.mins = new Float32Array(8).fill(1); this.slot = 0; this.t = 0; }
  process([input], [output]) {
    const x = input[0], y = output[0]; if (!x) { y.fill(0); return true; }
    let s = 0; for (const v of x) s += v * v; const dt = x.length / sampleRate, rms = Math.sqrt(s / x.length); this.level += (rms - this.level) * (rms > this.level ? 0.6 : 0.12);
    if (this.level > 1e-6) this.mins[this.slot] = Math.min(this.mins[this.slot], this.level); if ((this.t += dt) > 0.3) { this.t = 0; this.slot = (this.slot + 1) % 8; this.mins[this.slot] = 1; } // the quietest moment of the last two seconds or so
    const room = Math.min(LOUDEST, Math.min(...this.mins)); if (this.level > Math.max(0.0025, room * MARGIN)) this.hold = HOLD; else this.hold -= dt;
    const want = this.hold > 0 ? 1 : QUIET, k = 1 - Math.exp(-1 / (sampleRate * (want > this.gain ? 0.003 : 0.12)));
    for (let j = 0; j < x.length; j++) { this.gain += (want - this.gain) * k; y[j] = this.buf[this.i] * this.gain; this.buf[this.i] = x[j]; this.i = (this.i + 1) % this.n; }
    return true;
  }
}
registerProcessor('mic-filter', MicFilter);
