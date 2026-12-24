// All sound is synthesised: soft, slow music, bird calls and short cues. No wind or other noise, so voices stay clear.
import { Band } from './jams.js';
const MUSIC = 1; // music volume

export class Sound {
  // A slightly roomy buffer: a few hundredths of a second later, but it does not break up when the computer is busy drawing.
  constructor() { this.on = true; }
  start() {
    if (this.ctx) return this.ctx.resume(); const c = this.ctx = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: this.#buffer() });
    const lim = (o, to) => { const d = c.createDynamicsCompressor(); for (const k in o) d[k].value = o[k]; d.connect(to); return d; };
    // Voices and game sounds are levelled apart, so a loud splat never squashes someone talking. The last limiter only catches peaks.
    const end = lim({ threshold: -4, knee: 4, ratio: 20, attack: 0.002, release: 0.15 }, c.destination), trim = c.createGain(); trim.gain.value = 0.6; trim.connect(end); this.out = lim({ threshold: -14, knee: 12, ratio: 4, attack: 0.005, release: 0.25 }, end); this.fx = c.createGain(); this.fx.gain.value = this.on ? 1 : 0; this.fx.connect(lim({}, trim)); this.bed = c.createGain(); this.bed.gain.value = this.fx.gain.value; this.bed.connect(lim({}, trim)); // the music has a limiter of its own, so hits do not make it pump
    const ir = c.createBuffer(2, c.sampleRate * 2.5 | 0, c.sampleRate); for (let ch = 0; ch < 2; ch++) { const q = ir.getChannelData(ch); for (let i = 0; i < q.length; i++) q[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / q.length, 2.6); }
    this.rev = c.createConvolver(); this.rev.buffer = ir; const rg = c.createGain(); rg.gain.value = 0.5; this.rev.connect(rg).connect(this.bed); this.music = c.createGain(); this.music.gain.value = MUSIC; this.music.connect(this.bed); this.music.connect(this.rev); this.pulse = c.createGain(); this.pulse.gain.value = 0; const soft = c.createBiquadFilter(); soft.type = 'lowpass'; soft.frequency.value = 2400; this.pulse.connect(soft).connect(this.music); this.beat = c.createGain(); this.beat.gain.value = 0; this.beat.connect(this.bed); this.stage = c.createGain(); this.stage.gain.value = 0; this.stage.connect(this.bed); this.next = c.currentTime + 1; this.bar = 0; this.timer = setInterval(() => { this.#score(); this.#groove(); this.#gaps(); }, 400);
  }
  /** When a new sound should begin. The audio thread works in blocks and may start the next one while a sound is still being put together; anything timed for `currentTime` then loses its first few milliseconds and clicks. */
  get now() { const c = this.ctx; return c.currentTime + Math.min(0.06, (c.baseLatency || 0.02) + 0.004); }
  #buffer() { try { return +localStorage.flockBuffer || 0.04; } catch { return 0.04; } }
  /** Where the browser counts gaps in the sound, a computer that keeps having them gets a longer buffer from the next visit. */
  #gaps() { const n = this.ctx.playbackStats?.underrunEvents; if (n == null) return; this.gaps0 ??= n; if (n - this.gaps0 > 5 && !this.roomier) { this.roomier = true; try { localStorage.flockBuffer = 0.08; } catch {} } }
  toggle() { this.on = !this.on; for (const g of [this.fx, this.bed]) g?.gain.setTargetAtTime(this.on ? 1 : 0, this.ctx.currentTime, 0.15); return this.on; }
  /** Dip the music while anyone is speaking, then let it drift back. */
  duck(talking) { if (!this.ctx || talking === this.ducked) return; this.ducked = talking; this.#calm(talking ? 0.35 : 1.6); this.#beat(talking ? 0.35 : 1.6); this.#stage(talking ? 0.35 : 1.6); }
  /** How lively the place below is, 0 (wild) to 1 (a big city). The calm music never changes; a pulse fades in and out on top of it. */
  life(k) { this.lively = k; if (!this.ctx) return; this.pulse.gain.setTargetAtTime(k, this.ctx.currentTime, 2.5); this.#beat(2.5); }
  /** How near a stage with a band on it, 0 to 1: they get louder as you fly in, and drop back when somebody talks. */
  jam(k, who = this.who) { if (who && who !== this.who) { this.who = who; this.jamAt = 0; } if (Math.abs(k - (this.near || 0)) < 0.01) return; const from = this.near || 0; this.near = k; if (this.ctx) { this.#stage(k > from ? 0.9 : 0.8); this.#calm(1.2); this.#beat(1.2); } }
  get #hush() { return 1 - Math.min(1, (this.near || 0) * 6); }
  #calm(slow) { this.music.gain.setTargetAtTime(MUSIC * (this.ducked ? 0.35 : 1) * (0.05 + 0.95 * this.#hush), this.ctx.currentTime, slow); } // the calm music makes way for the band
  #stage(slow) { this.stage.gain.setTargetAtTime((this.near || 0) * (this.ducked ? 0.35 : 1), this.ctx.currentTime, slow); }
  #beat(slow) { this.beat.gain.setTargetAtTime((this.lively || 0) * this.#hush * (this.ducked ? 0.35 : 1), this.ctx.currentTime, slow); }
  #env(g, t, a, peak, d) { g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); }
  /** One swept tone: `line` is [[seconds, Hz], ...], loudest `a` seconds in, gone at the end. */
  #sweep(t, line, peak, a, { type = 'sine', low = 0, pan = 0, hold = false } = {}) {
    const c = this.ctx, o = c.createOscillator(), g = c.createGain(), p = c.createStereoPanner(), end = line.at(-1)[0]; o.type = type; p.pan.value = pan; line.forEach(([at, hz], i) => i ? o.frequency.exponentialRampToValueAtTime(hz, t + at) : o.frequency.setValueAtTime(hz, t)); if (hold) { g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(peak, t + a); g.gain.linearRampToValueAtTime(peak * 0.45, t + end - 0.05); g.gain.linearRampToValueAtTime(0, t + end); } else this.#env(g, t, a, peak, end - a); // `hold` stays audible right to the end
    if (low) { const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = low; o.connect(f).connect(g); } else o.connect(g); g.connect(p).connect(this.fx); o.start(t); o.stop(t + end + 0.05); return g;
  }
  /** Letting go. A tap (`charge` 0) is a short plop; a full hold is a deep thwoomp. The whistle follows the flight: up to the top of the arc (`peak`, 0 to 1 of the way) and down again, for as long as it is in the air (`time`). */
  poop({ charge = 0, time = 1.4, peak = 0, flat = false, vol = 1, pan = 0 } = {}) {
    const c = this.ctx; if (!c || vol < 0.03) return; const t = this.now, q = charge, o = { pan };
    this.#sweep(t, [[0, 230 - 90 * q], [0.055 + 0.05 * q, 640 - 170 * q], [0.1 + 0.08 * q, 520 - 150 * q]], (0.42 + 0.1 * q) * vol, 0.008, o); // the plop
    this.#sweep(t, [[0, 175 - 25 * q], [0.09 + 0.14 * q, 58 - 14 * q], [0.16 + 0.3 * q, 40]], (0.38 + 0.42 * q) * vol, 0.006, o); // the weight behind it
    if (q > 0.15) this.#sweep(t + 0.02, [[0, 120], [0.1, 330 + 120 * q], [0.2 + 0.16 * q, 150]], 0.2 * q * vol, 0.05, { type: 'sawtooth', low: 700, pan }); // air rushing out after it
    const d = Math.min(3.2, Math.max(0.25, time)), at = t + 0.05, top = 760 + 520 * q, air = { pan, hold: true }; if (flat) return void this.#sweep(at, [[0, 620 + 200 * q], [d * 0.3, 980 + 260 * q], [d, 480]], 0.05 * vol, d * 0.25, air);
    const up = Math.min(0.75, peak) * time; if (up > 0.12 && up < d - 0.15) this.#sweep(at, [[0, 430], [up, top], [d, 330]], (0.04 + 0.025 * q) * vol, up * 0.8, air); else this.#sweep(at, [[0, 1150], [d, 360]], 0.045 * vol, Math.min(0.25, d * 0.3), air);
  }
  /** Straining to throw further. Call every frame while holding, with null once let go; it fades by itself if the calls stop. */
  wind(q) {
    const c = this.ctx; if (!c || q == null && !this.winding) return; const t = c.currentTime;
    if (!this.strain) { const o = c.createOscillator(), o2 = c.createOscillator(), g = c.createGain(), w = c.createOscillator(), wg = c.createGain(), f = c.createBiquadFilter(); o.type = 'triangle'; o2.type = 'sawtooth'; f.type = 'lowpass'; f.frequency.value = 520; g.gain.value = 0; w.connect(wg); wg.connect(o.frequency); wg.connect(o2.frequency); o.connect(f); o2.connect(f); f.connect(g).connect(this.fx); for (const x of [o, o2, w]) x.start(); this.strain = { o, o2, g, w, wg }; }
    const { o, o2, g, w, wg } = this.strain; g.gain.cancelScheduledValues(t); this.winding = q != null; if (q == null) return void g.gain.setTargetAtTime(0, t, 0.012);
    const hz = 120 * 2 ** (1.5 * q); o.frequency.setTargetAtTime(hz, t, 0.03); o2.frequency.setTargetAtTime(hz * 1.005, t, 0.03); w.frequency.setTargetAtTime(7 + 12 * q, t, 0.05); wg.gain.setTargetAtTime(hz * (0.02 + 0.05 * q), t, 0.05); g.gain.setTargetAtTime(0.05 + 0.07 * q, t, 0.04); g.gain.setTargetAtTime(0, t + 0.25, 0.04);
  }
  /** Poop meeting bird in a battle. `n` is how many that makes; the last one, `out`, is the big one. */
  smack(n = 1, out = false, vol = 1, pan = 0) {
    const c = this.ctx; if (!c || vol < 0.03) return; const t = this.now, k = out ? 1 : 0.35 + 0.2 * n, o = { pan };
    this.#sweep(t, [[0, 1500], [0.018, 420], [0.06, 170]], 0.5 * vol, 0.002, { type: 'triangle', pan }); // slap
    this.#sweep(t, [[0, 240], [0.07, 90], [0.2 + 0.25 * k, 36]], (0.55 + 0.35 * k) * vol, 0.004, o); // thump
    for (let i = 0; i < 3; i++) this.#sweep(t + 0.05 + i * 0.045, [[0, 380 - i * 70], [0.05, 160 - i * 25]], (0.24 - i * 0.05) * vol, 0.006, o); // wet bits
    if (out) { this.#sweep(t + 0.09, [[0, 170], [0.9, 30]], 0.6 * vol, 0.03, o); this.#sweep(t + 0.12, [[0, 900], [0.75, 170]], 0.09 * vol, 0.05, { type: 'triangle', pan }); } // and down it goes
  }
  splat(vol = 0.5, sea = false) { const c = this.ctx; if (!c) return; const t = this.now, o = c.createOscillator(), g = c.createGain(); o.frequency.setValueAtTime(260, t); o.frequency.exponentialRampToValueAtTime(55, t + 0.13); this.#env(g, t, 0.004, vol, 0.16); o.connect(g).connect(this.fx); o.start(t); o.stop(t + 0.3); }
  /** A soft, low thump. `deep` slows it down for something big landing far away. */
  bonk(vol = 0.5, deep = 1) { const c = this.ctx; if (!c || vol < 0.01) return; const t = this.now, o = c.createOscillator(), g = c.createGain(); o.type = 'triangle'; o.frequency.setValueAtTime(230 * deep, t); o.frequency.exponentialRampToValueAtTime(42 * deep + 12, t + 0.22 / deep); this.#env(g, t, 0.004, vol, 0.34 / deep); o.connect(g).connect(this.fx); o.start(t); o.stop(t + 0.5 / deep + 0.1); }
  /** A sting for a stab in the back. */
  stab() { const c = this.ctx; if (!c) return; [[196, 0], [185, 0.02], [98, 0.05], [311, 0.16], [277, 0.34]].forEach(([f, t]) => this.#note(f, this.now + t, 1.3, 0.12, 'triangle')); }
  chime(notes, vol = 0.12) { const c = this.ctx; if (!c) return; const t = this.now; notes.forEach((n, i) => this.#note(n, t + i * 0.13, 1.1, vol, 'triangle')); }
  /** A funk jam made up as it goes along: drums, bass, chopped keys, and a guitar that finds a lick, chews on it, and climbs to a peak every sixteen bars or so. Two bars at a time. */
  #leave() { if (this.band) { this.band.drop(); this.band = null; } }
  #groove() {
    const c = this.ctx; if (!(this.near > 0.02) || document.hidden) { this.jamAt = 0; this.#leave(); return; } if (this.jamAt && c.currentTime < this.jamAt - 0.7) return; if (this.who && this.who !== 'phish') { if (this.band?.act !== this.who) { this.#leave(); this.band = new Band(c, this.stage, this.who); } const at = Math.max(this.jamAt || 0, c.currentTime + 0.08); this.jamAt = at + this.band.bar(at); return; } this.#leave();
    const t = Math.max(this.jamAt || 0, c.currentTime + 0.08), step = 0.1328, len = step * 32, D = 146.83, hz = n => D * 2 ** (n / 12), bus = this.stage, n0 = this.jamBar = (this.jamBar ?? -1) + 1, heat = (n0 % 8) / 7, [root, ...chord] = [[0, 16, 21, 24], [0, 16, 21, 24], [-7, 14, 17, 21], [-5, 14, 17, 23]][(n0 >> 1) % 4]; this.jamAt = t + len; // D, D, G, A over and over
    if (!this.hiss) { this.hiss = c.createBuffer(1, c.sampleRate * 0.25, c.sampleRate); const d = this.hiss.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
    const noise = (at, v, d, f) => { const s = c.createBufferSource(), h = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.hiss; h.type = 'highpass'; h.frequency.value = f; g.gain.setValueAtTime(v, at); g.gain.exponentialRampToValueAtTime(0.0001, at + d); s.connect(h).connect(g).connect(bus); s.start(at); s.stop(at + d + 0.02); };
    const kick = at => { const o = c.createOscillator(), g = c.createGain(); o.frequency.setValueAtTime(125, at); o.frequency.exponentialRampToValueAtTime(46, at + 0.1); this.#env(g, at, 0.004, 0.17, 0.2); o.connect(g).connect(bus); o.start(at); o.stop(at + 0.3); };
    for (let i = 0; i < 32; i++) {
      const at = t + i * step, b = i % 16; if ([0, 7, 10].includes(b)) kick(at); if (b === 4 || b === 12 || heat > 0.8 && i > 27) noise(at, 0.09, 0.13, 1500); if (i % 2 === 0) noise(at, i % 4 ? 0.035 : 0.022, 0.045, 7000);
      const n = { 0: 0, 3: 0, 6: 12, 8: 7, 11: 10, 14: 12 }[b]; if (n != null) this.#note(hz(root + n) / 2, at, 0.26, 0.14, 'triangle', 0, bus);
      if ([2, 5, 9, 13].includes(b)) for (const k of chord) this.#note(hz(k), at, 0.12, 0.016, 'square', 0.35, bus);
    }
    // One guitar playing one line: each note slides or hammers on from the last.
    const S = [7, 9, 12, 14, 16, 17, 19, 21, 24, 26, 28, 31, 33], P = Math.random, line = []; if (n0 % 4 === 0 || !this.lick) { let i = 0; this.lick = []; while (i < 8) { const d = [1, 1, 1, 2, 2, 3][P() * 6 | 0]; this.lick.push([d, (P() * 5 | 0) - 2]); i += d; } }
    let k = 2 + Math.round(heat * 6), i = n0 % 8 === 0 ? 4 : 0; while (i < 32) { if (heat > 0.6 && P() < 0.4) { for (let q = 0; q < 4 && i < 32; q++, i++) line.push([i, 1, k + [2, 1, 0, 1][q]]); continue; } for (const [d, m] of this.lick) { if (i >= 32) break; line.push([i, d, k + m]); i += d; } k += P() < 0.65 ? 1 : -1; if (P() < 0.3 * (1 - heat)) i += 3; k = Math.max(2, Math.min(9, k)); }
    const o = c.createOscillator(), f = c.createBiquadFilter(), g = c.createGain(), w = c.createOscillator(), wg = c.createGain(); o.type = 'sawtooth'; f.type = 'lowpass'; f.Q.value = 2.5; w.frequency.value = 5.7; wg.gain.value = 0; w.connect(wg).connect(o.detune); g.gain.setValueAtTime(0.0001, t);
    for (const [q, d, m] of line) { const at = t + q * step + 0.004, h = hz(S[Math.max(0, Math.min(12, m))]), v = 0.05 + 0.02 * heat, end = at + d * step * 0.93; o.frequency.setValueAtTime(d > 1 ? h * 0.944 : h * 0.99, at); o.frequency.exponentialRampToValueAtTime(h, at + (d > 1 ? 0.07 : 0.015)); f.frequency.setValueAtTime(2300 + 900 * heat, at); f.frequency.setTargetAtTime(1150, at + 0.02, 0.12); g.gain.setTargetAtTime(v, at, 0.006); g.gain.setTargetAtTime(v * 0.55, at + 0.05, 0.12); g.gain.setTargetAtTime(0.0001, end, 0.014); wg.gain.setValueAtTime(d > 2 ? 22 : 0, at + (d > 2 ? 0.12 : 0)); }
    o.connect(f).connect(g); g.connect(bus); const echo = this.jamEcho ||= (() => { const l = c.createDelay(1), b = c.createGain(), a = c.createGain(); l.delayTime.value = step * 3; b.gain.value = 0.32; a.gain.value = 0.3; l.connect(b).connect(l); l.connect(a).connect(bus); return l; })(); g.connect(echo); for (const x of [o, w]) { x.start(t); x.stop(t + len + 0.2); }
  }
  /** One bar of city: a rippling pluck on the same chord, a warm bass and a soft heartbeat underneath. */
  #city(chord, D, t, len) {
    const c = this.ctx, step = len / 32, k = this.lively, order = [0, 2, 1, 3, 2, 4, 3, 1], hz = n => D * 2 ** (n / 12);
    for (let i = 0; i < 32; i++) {
      const at = t + i * step; if (i % 2 === 0 || Math.random() < k * 0.85) this.#note(hz(chord[order[(i + (i >> 3)) % 8]] + 12), at, 0.5, (i % 4 ? 0.02 : 0.03), 'triangle', i % 2 ? 0.35 : -0.35, this.pulse);
      if ([0, 3, 6].includes(i % 8)) this.#note(hz(chord[0]) / (chord[0] < 0 ? 1 : 2), at, 0.75, 0.05, 'triangle', 0, this.pulse);
      if (i % 4 === 0 || (k > 0.6 && i % 4 === 2)) { const o = c.createOscillator(), g = c.createGain(); o.frequency.setValueAtTime(120, at); o.frequency.exponentialRampToValueAtTime(48, at + 0.12); this.#env(g, at, 0.006, i % 4 ? 0.05 : 0.1, 0.28); o.connect(g).connect(this.beat); o.start(at); o.stop(at + 0.5); }
    }
  }
  #note(f, t, d, v, type = 'sine', pan = 0, bus = null) { const c = this.ctx, o = c.createOscillator(), g = c.createGain(), p = c.createStereoPanner(); o.type = type; o.frequency.value = f; p.pan.value = pan; this.#env(g, t, Math.min(0.05, d / 4), v, d); o.connect(g).connect(p); if (bus) p.connect(bus); else { p.connect(this.fx); p.connect(this.rev); } o.start(t); o.stop(t + d + 0.2); }
  #score() {
    const c = this.ctx; if (c.currentTime < this.next - 0.6 || document.hidden) return; const D = 146.83, chords = [[0, 7, 14, 16, 21], [-3, 4, 12, 16, 19], [-7, 5, 12, 14, 21], [-5, 7, 14, 17, 19]][this.bar++ % 4], t = Math.max(this.next, c.currentTime + 0.08), len = 8.5;
    chords.forEach((n, i) => { const o = c.createOscillator(), o2 = c.createOscillator(), g = c.createGain(), f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 620; o.type = 'sawtooth'; o2.type = 'sine'; o.frequency.value = D * 2 ** (n / 12); o2.frequency.value = o.frequency.value * 1.003; o.detune.value = (i % 2 ? 6 : -6); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.013, t + 3.2); g.gain.linearRampToValueAtTime(0.0001, t + len + 3); o.connect(f); o2.connect(f); f.connect(g); g.connect(this.music); for (const q of [o, o2]) { q.start(t); q.stop(t + len + 3.2); } });
    if ((this.lively || 0) > 0.1) this.#city(chords, D, t, len);
    const scale = [12, 14, 16, 19, 21, 24, 26, 28]; for (let i = 0; i < 6; i++) if (Math.random() < 0.55) this.#note(D * 2 ** (scale[Math.random() * 8 | 0] / 12), t + 0.6 + i * 1.25 + (Math.random() < 0.3 ? 0.42 : 0), 2.4, 0.022 + Math.random() * 0.016, 'sine', Math.random() * 1.2 - 0.6, this.music);
    this.next = t + len;
  }
  call([f, dur, kind], vol = 1, pan = 0) {
    const c = this.ctx; if (!c || vol < 0.01) return; const t1 = this.now, go = (t0, f0, f1, d, type, v, fm = 0, fr = 30) => { const o = c.createOscillator(), g = c.createGain(), p = c.createStereoPanner(), bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 1.1; bp.frequency.value = Math.max(500, f0 * 2.6); p.pan.value = pan; o.type = type; const t = t1 + t0; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + d); if (fm) { const m = c.createOscillator(), mg = c.createGain(); m.frequency.value = fr; mg.gain.value = fm; m.connect(mg).connect(o.frequency); m.start(t); m.stop(t + d + 0.1); } this.#env(g, t, 0.025, v * vol, d); if (type === 'sine') o.connect(g); else o.connect(bp).connect(g); g.connect(p); p.connect(this.fx); p.connect(this.rev); o.start(t); o.stop(t + d + 0.1); };
    // A throat: a rich buzz shaped by the mouth (`formants`), following a pitch line of [seconds, Hz].
    const sing = (t0, line, v, { formants = null, rough = 0, rate = 70, attack = 0.02 } = {}) => {
      const t = t1 + t0, end = line[line.length - 1][0], o = c.createOscillator(), g = c.createGain(), p = c.createStereoPanner(); p.pan.value = pan; o.type = formants ? 'sawtooth' : 'sine';
      line.forEach(([at, hz], i) => i ? o.frequency.exponentialRampToValueAtTime(hz, t + at) : o.frequency.setValueAtTime(hz, t)); if (rough) { const m = c.createOscillator(), mg = c.createGain(); m.type = 'triangle'; m.frequency.value = rate; mg.gain.value = rough; m.connect(mg).connect(o.frequency); m.start(t); m.stop(t + end + 0.1); }
      g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v * vol, t + attack); g.gain.setValueAtTime(v * vol, t + Math.max(attack, end * 0.6)); g.gain.exponentialRampToValueAtTime(0.0001, t + end + 0.04);
      if (formants) for (const [hz, q, amt] of formants) { const b = c.createBiquadFilter(), a = c.createGain(); b.type = 'bandpass'; b.frequency.value = hz; b.Q.value = q; a.gain.value = amt; o.connect(b).connect(a).connect(g); } else o.connect(g); g.connect(p); p.connect(this.fx); p.connect(this.rev); o.start(t); o.stop(t + end + 0.1);
    };
    if (kind === 'meow') { sing(0, [[0, f * 1.05], [dur * 0.25, f * 1.75], [dur * 0.55, f * 1.6], [dur, f * 0.95]], 0.34, { formants: [[720, 4, 1], [1350, 6, 0.8], [2700, 7, 0.35]], rough: 7, rate: 27, attack: 0.09 }); return; } // mee-ow, from something large
    if (kind === 'hoho') { for (const [t, h, d] of [[0, 150, 0.3], [0.42, 138, 0.3], [0.84, 122, 0.55]]) sing(t, [[0, h * 0.9], [0.05, h * 1.12], [d, h * 0.8]], 0.75, { formants: [[430, 4, 1], [820, 5, 0.7], [2500, 6, 0.12]], attack: 0.05 }); return; } // someone jolly
    const AW = [[1150, 2.2, 1], [1750, 3, 0.8], [3000, 3, 0.35]], NASAL = [[950, 3, 1], [2100, 4, 0.9], [3100, 4, 0.3]], CROW = [[900, 2, 1], [1700, 2.5, 0.8], [2800, 3, 0.4]];
    ({
      caw: () => { for (let i = 0; i < 3; i++) sing(i * 0.46, [[0, 430], [0.05, 560], [0.17, 530], [0.31, 390]].map(([a, h]) => [a, h * (1 - i * 0.03)]), 0.6, { formants: AW, rough: 95, rate: 83 }); },
      quack: () => { for (let i = 0; i < 4; i++) sing(i * 0.23, [[0, 300 - i * 14], [0.03, 330 - i * 16], [0.15, 205 - i * 10]], 0.75 - i * 0.12, { formants: NASAL, rough: 22, rate: 55, attack: 0.008 }); },
      hoot: () => { for (const [t, d, h] of [[0, 0.2, 350], [0.36, 0.13, 345], [0.56, 0.5, 352]]) sing(t, [[0, h * 0.94], [0.06, h], [d, h * 0.93]], 0.5, { attack: 0.05 }); },
      tweet: () => { for (const [t, a, b, d] of [[0, 3100, 4300, 0.09], [0.15, 3100, 4300, 0.09], [0.32, 4500, 2900, 0.13], [0.52, 3600, 3900, 0.05], [0.6, 3600, 3900, 0.05], [0.68, 3600, 3900, 0.05], [0.76, 3800, 4700, 0.12]]) sing(t, [[0, a], [d, b]], 0.16, { attack: 0.012 }); },
      coo: () => { for (const [t, d, h] of [[0, 0.2, 400], [0.27, 0.55, 455], [0.92, 0.3, 390]]) sing(t, [[0, h * 0.86], [d * 0.35, h], [d, h * 0.84]], 0.42, { rough: 14, rate: 27, attack: 0.05 }); },
      gobble: () => { for (let i = 0; i < 9; i++) { const h = 640 - Math.abs(i - 2.5) * 34; sing(i * 0.085, [[0, h * 0.72], [0.025, h], [0.075, h * 0.62]], 0.6 - i * 0.035, { formants: NASAL, rough: 30, rate: 48, attack: 0.008 }); } },
      cuckoo: () => { for (const t of [0, 0.85]) { sing(t, [[0, 640], [0.03, 668], [0.17, 655]], 0.34, { attack: 0.02 }); sing(t + 0.28, [[0, 520], [0.03, 530], [0.32, 518]], 0.36, { attack: 0.02 }); } },
      rooster: () => { sing(0, [[0, 480], [0.05, 640], [0.14, 590]], 0.5, { formants: CROW, rough: 24 }); sing(0.2, [[0, 620], [0.09, 660]], 0.45, { formants: CROW, rough: 24 }); sing(0.34, [[0, 700], [0.08, 860], [0.24, 780]], 0.55, { formants: CROW, rough: 28 }); sing(0.64, [[0, 760], [0.12, 930], [0.5, 860], [0.95, 470]], 0.6, { formants: CROW, rough: 34 }); },
      honk: () => { go(0, f, f * 1.35, dur, 'sawtooth', 0.5, 18, 42); go(dur * 0.95, f * 1.3, f * 1.05, dur * 0.8, 'sawtooth', 0.45, 18, 42); }, screech: () => { for (let i = 0; i < 4; i++) go(i * 0.13, f * (1.25 - i * 0.06), f * 0.92, 0.13, 'triangle', 0.4, 60, 60); go(0.52, f * 1.1, f * 0.72, dur, 'triangle', 0.4, 90, 48); }, squawk: () => { go(0, f * 1.2, f * 0.85, dur, 'sawtooth', 0.42, f * 0.22, 88); }, hiss: () => { go(0, f, f * 1.6, dur, 'sawtooth', 0.2, f * 0.5, 170); }, groan: () => { go(0, f, f * 1.25, dur, 'sawtooth', 0.6, 14, 26); go(dur, f * 1.2, f * 0.9, dur * 0.7, 'sawtooth', 0.5, 14, 26); }, croak: () => { for (let i = 0; i < 3; i++) go(i * dur * 0.75, f * 1.05, f * 0.85, dur * 0.55, 'sawtooth', 0.55, f * 0.18, 58); }, cry: () => { for (let i = 0; i < 4; i++) go(i * dur * 0.62, f * (1.3 - i * 0.05), f * 0.86, dur * 0.55, 'sawtooth', 0.34, 24, 36); }, chirp: () => { for (let i = 0; i < 6; i++) go(i * 0.075, f * (1 + (i % 2) * 0.18), f * 1.25, 0.05, 'sine', 0.16); } })[kind]?.();
  }
}
