// Audio-thread halves of the backup voice route: `mic-tap` packs the microphone into small packets, `voice-out` plays them.
// Late packets make the player hold a little more in hand (`need`), so a shaky connection costs delay instead of broken words.
// Packets are 40 ms of 16 kHz mu-law, one byte a sample, and nothing is sent while a player is silent.
const RATE = 16000, PACKET = 640;
const pack = v => { const s = v < 0 ? 128 : 0, m = Math.min(1, Math.abs(v)); return s | Math.round(Math.log(1 + 255 * m) / Math.log(256) * 127); };
const TABLE = Float32Array.from({ length: 256 }, (_, b) => (b & 128 ? -1 : 1) * (256 ** ((b & 127) / 127) - 1) / 255);
class MicTap extends AudioWorkletProcessor {
  constructor() { super(); this.step = sampleRate / RATE; this.at = 0; this.prev = 0; this.out = new Uint8Array(PACKET); this.n = 0; this.sum = 0; this.hold = 0; this.last = null; }
  process([input]) {
    const x = input[0]; if (!x) return true;
    while (this.at < x.length) { const i = Math.floor(this.at), a = i ? x[i - 1] : this.prev, v = a + (x[i] - a) * (this.at - i); this.at += this.step; this.sum += v * v; this.out[this.n++] = pack(v); if (this.n === PACKET) this.#full(); }
    this.at -= x.length; this.prev = x[x.length - 1]; return true;
  }
  #full() {
    const loud = Math.sqrt(this.sum / PACKET) > 0.0025, was = this.hold > 0; this.hold = loud ? 12 : this.hold - 1; const p = this.out; this.out = new Uint8Array(PACKET); this.n = 0; this.sum = 0;
    if (this.hold > 0) { if (!was && this.last) this.port.postMessage(this.last); this.port.postMessage(p); this.last = null; } else this.last = p; // starts with the packet before, so words keep their first letter
  }
}
class VoiceOut extends AudioWorkletProcessor {
  constructor() { super(); this.step = RATE / sampleRate; this.q = []; this.have = 0; this.at = 0; this.i = 0; this.a = 0; this.b = 0; this.on = false; this.waited = 0; this.need = 0.12; this.clock = 0; this.dry = -9; this.calm = 0; this.port.onmessage = e => { if (!this.on && !this.have && this.clock - this.dry < 0.35) { this.need = Math.min(0.42, this.need + 0.07); this.calm = this.clock; } this.dry = -9; this.q.push(e.data); this.have += e.data.length; while (this.have > RATE * 0.75) this.have -= this.q.shift().length - (this.#skip()); }; }
  #skip() { const i = this.i; this.i = 0; return i; } // the part of the dropped packet that had been played already
  process(_, [output]) {
    const y = output[0]; this.clock += y.length / sampleRate; if (this.clock - this.calm > 15) { this.calm = this.clock; this.need = Math.max(0.12, this.need - 0.04); } if (!this.on) { if (this.have) this.waited += y.length / sampleRate; if (this.have > RATE * this.need || this.waited > this.need + 0.04) { this.on = true; this.waited = 0; } }
    for (let j = 0; j < y.length; j++) { this.at += this.step; while (this.at >= 1) { this.at -= 1; this.a = this.b; this.b = this.#next(); } y[j] = this.a + (this.b - this.a) * this.at; }
    return true;
  }
  #next() { if (!this.on) return this.b * 0.96; const p = this.q[0]; if (!p) { this.on = false; this.have = 0; this.dry = this.clock; return this.b * 0.96; } const v = TABLE[p[this.i++]]; this.have--; if (this.i >= p.length) { this.q.shift(); this.i = 0; } return v; }
}
registerProcessor('mic-tap', MicTap); registerProcessor('voice-out', VoiceOut);
