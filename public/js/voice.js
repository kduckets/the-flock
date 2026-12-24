// Peer-to-peer voice. The server introduces players and audio flows directly between them. Where two networks refuse that,
// whoever hears nothing asks for the backup route: the other side then sends its microphone through the server.
import { EchoGuard, pureNote } from './echoguard.js';
const PATIENCE = 6000, RETRY = 12000, EXPIRES = 26000;
export class Voice {
  constructor(sound, sendTo, { silent = () => false, send = () => {} } = {}) { this.silent = silent; this.sendSound = send; this.relays = new Map(); setInterval(() => this.#check(), 1000); this.sound = sound; this.sendTo = sendTo; this.peers = new Map(); this.muted = true; this.level = 0; this.ice = []; this.guard = new EchoGuard(); this.onecho = () => {}; this.after = () => false; }
  get supported() { return !!navigator.mediaDevices?.getUserMedia; }
  async enable() { // throws if the player says no
    if (!this.track || this.track.readyState === 'ended') {
      const ask = audio => navigator.mediaDevices.getUserMedia({ audio }); let s;
      try { s = await ask({ echoCancellation: true, noiseSuppression: true, autoGainControl: true }); } catch (e) { if (/NotAllowed|Security|NotFound/.test(e.name)) throw e; s = await ask(true); } // some machines refuse the extras
      this.track = s.getAudioTracks()[0]; this.#listen(s); await this.#clean();
      for (const p of this.peers.values()) p.send?.replaceTrack(this.out).catch(() => {});
    }
    this.track.enabled = true; this.muted = false; this.guard.reset(this.cut ? 300 : 0); this.cut = false; // turned back on by hand after an echo: give it 15 seconds more
  }
  /** Watch how loud the player is, to move their beak. Only for show, so a failure here must never cost anyone their voice:
   *  Firefox refuses when the microphone and the speakers run at different rates, so then try a separate context at other rates. */
  #listen(s) {
    this.src?.disconnect(); this.meter = this.src = null; this.ears?.close().catch(() => {}); this.ears = null; const A = window.AudioContext || window.webkitAudioContext, rate = this.track.getSettings?.().sampleRate;
    for (const r of [0, ...new Set([rate, 48000, 44100, 16000].filter(Boolean))]) { let c = null; try { c = r ? new A({ sampleRate: r }) : this.sound.ctx; const src = c.createMediaStreamSource(s), a = c.createAnalyser(); a.fftSize = 512; src.connect(a); this.src = src; this.meter = a; if (r) { this.ears = c; c.resume?.().catch(() => {}); } return; } catch (e) { console.warn('mic meter', r || 'shared', e.name, e.message); if (r) c?.close().catch(() => {}); } }
  }
  /** What friends hear: the filtered microphone while the filter is running, otherwise the microphone as it is. */
  get out() { return this.clean && this.src?.context.state === 'running' ? this.clean : this.track; }
  #send() { const t = this.out; for (const p of this.peers.values()) if (p.send && p.send.track !== t) p.send.replaceTrack(t).catch(() => {}); }
  /** Take rumble and background hiss off the microphone. Anything going wrong here leaves the plain microphone in place. */
  async #clean() {
    this.clean?.stop(); this.clean = this.gate = null; const src = this.src, c = src?.context; if (!c?.audioWorklet) return;
    try {
      await Promise.race([(async () => { await (c.micFilter ||= c.audioWorklet.addModule('/js/micfilter.js')); await c.resume(); })(), new Promise((_, no) => setTimeout(() => no(new Error('slow to start')), 2500))]); if (this.src !== src) return;
      const low = new BiquadFilterNode(c, { type: 'highpass', frequency: 95, Q: 0.7 }), gate = new AudioWorkletNode(c, 'mic-filter', { numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [1], channelCount: 1, channelCountMode: 'explicit' }), end = new MediaStreamAudioDestinationNode(c, { channelCount: 1 });
      src.connect(low).connect(gate).connect(end); gate.onprocessorerror = () => { this.clean = null; this.#send(); }; src.disconnect(this.meter); gate.connect(this.meter); this.clean = end.stream.getAudioTracks()[0]; this.gate = gate;
      if (!c.watched) { c.watched = true; c.addEventListener('statechange', () => this.#send()); }
    } catch (e) { c.micFilter = null; console.warn('mic filter', e.name, e.message); }
  }
  /** What to tell the player when the microphone will not start. */
  async trouble(e) {
    if (!this.supported) return 'The microphone needs an https:// or localhost address.'; const name = e?.name || 'Error', mac = /Mac/.test(navigator.platform), app = /Firefox/.test(navigator.userAgent) ? 'Firefox' : /Edg/.test(navigator.userAgent) ? 'Edge' : /Chrome/.test(navigator.userAgent) ? 'Chrome' : 'your browser';
    const system = mac ? `Open System Settings, Privacy & Security, Microphone, turn on ${app}, then quit and reopen it.` : `Check that your computer lets ${app} use the microphone.`;
    if (name === 'NotAllowedError' || name === 'SecurityError') { let state = ''; try { state = (await navigator.permissions.query({ name: 'microphone' })).state; } catch { /* older browsers cannot say */ } return state === 'granted' ? `${app} allows the microphone, but your computer may be blocking it. ${system}` : `The microphone is blocked for this page. Clear the block next to the address, reload and choose Allow. Still blocked? ${system}`; }
    if (name === 'NotFoundError') return `No microphone found. ${system}`; if (name === 'NotReadableError' || name === 'AbortError') return `The microphone would not start. Close other apps that may be using it, or restart ${app}.`; return `The microphone would not start (${name}). Reload the page and try again.`;
  }
  mute() { if (this.track) this.track.enabled = false; this.muted = true; }

  #peer(id) {
    let p = this.peers.get(id); if (p) return p;
    const pc = new RTCPeerConnection({ iceServers: this.ice }); p = { pc, queue: [], level: 0, volume: 1, lost: performance.now(), tried: performance.now() }; this.peers.set(id, p);
    pc.onicecandidate = e => e.candidate && this.sendTo(id, { ice: e.candidate });
    pc.onconnectionstatechange = () => { const up = pc.connectionState === 'connected', t = performance.now(); if (up) p.flow = t; else if (p.state === 'connected') p.lost = t; p.state = pc.connectionState; };
    pc.ontrack = e => {
      const c = this.sound.ctx, stream = new MediaStream([e.track]);
      // Chrome only feeds remote audio to Web Audio while an element is also playing it.
      p.el = new Audio(); p.el.muted = true; p.el.srcObject = stream; p.el.play().catch(() => {});
      try { p.src = c.createMediaStreamSource(stream); } catch (err) { console.warn('voice', err.name, err.message); p.el.muted = false; p.el.play().catch(() => {}); return; } // plain playback beats silence
      this.#ear(p); p.src.connect(p.meter); p.src.connect(p.gain);
    };
    return p;
  }
  /** Where a friend's voice goes, whichever way it arrives. */
  #ear(p) { if (p.gain) return; const c = this.sound.ctx; p.gain = c.createGain(); p.pan = c.createStereoPanner(); p.meter = c.createAnalyser(); p.meter.fftSize = 512; p.gain.connect(p.pan).connect(this.sound.out); }

  /** Once a second: is every friend's voice really arriving? If not, ask for the backup route, and keep trying the direct one. */
  #check() {
    const now = performance.now();
    for (const [id, p] of this.peers) {
      if (p.state === 'connected') { if (this.silent(id)) p.flow = now; else p.pc.getStats().then(s => { let n = 0; s.forEach(r => { if (r.type === 'inbound-rtp') n += r.packetsReceived || 0; }); if (n > (p.got || 0)) p.flow = performance.now(); p.got = n; }).catch(() => { p.flow = performance.now(); }); }
      else if (p.caller && now - p.tried > RETRY && p.pc.signalingState !== 'closed') { p.tried = now; this.#offer(id, p, true).catch(() => {}); }
      const need = p.state === 'connected' ? now - (p.flow || now) > PATIENCE : now - p.lost > PATIENCE;
      if (need !== !!p.relay || need && now - p.asked > 10000) { p.relay = need; p.asked = now; this.sendTo(id, { relay: need }); }
    }
    for (const [id, t] of this.relays) if (now > t) this.relays.delete(id); this.#tap();
  }
  /** Start or stop sending the microphone through the server, for friends who asked. */
  async #tap() {
    const from = this.relays.size && this.track && !this.muted ? this.gate || this.src : null; if (this.tap && this.tap.from === from || !this.tap && !from || this.tapping) return;
    if (this.tap) { this.tap.low.disconnect(); this.tap.node.port.onmessage = null; try { this.tap.from.disconnect(this.tap.low); } catch { /* already replaced */ } this.tap = null; } if (!from) return;
    this.tapping = true; try { const c = from.context; await this.#kit(c); const low = new BiquadFilterNode(c, { type: 'lowpass', frequency: 7000, Q: 0.6 }), node = new AudioWorkletNode(c, 'mic-tap', { numberOfInputs: 1, numberOfOutputs: 1, channelCount: 1, channelCountMode: 'explicit' }); node.port.onmessage = e => { if (!this.muted) this.sendSound([...this.relays.keys()], e.data); }; from.connect(low).connect(node).connect(c.destination); this.tap = { from, low, node }; } catch (e) { console.warn('voice backup', e.name, e.message); } this.tapping = false;
  }
  #kit(c) { return c.relayKit ||= c.audioWorklet.addModule('/js/relayaudio.js').catch(e => { c.relayKit = null; throw e; }); }
  /** A friend's voice, by way of the server. */
  async hear(id, bytes) {
    const p = this.peers.get(id), c = this.sound.ctx; if (!p?.relay || !c) return;
    if (!p.via) { if (p.fetching) return; p.fetching = true; try { await this.#kit(c); this.#ear(p); const node = new AudioWorkletNode(c, 'voice-out', { numberOfInputs: 0, numberOfOutputs: 1, outputChannelCount: [1] }), low = new BiquadFilterNode(c, { type: 'lowpass', frequency: 7200, Q: 0.6 }); node.connect(low); low.connect(p.gain); low.connect(p.meter); p.via = node; p.viaLow = low; } catch (e) { console.warn('voice backup', e.name, e.message); } p.fetching = false; if (!p.via) return; }
    p.via.port.postMessage(bytes, [bytes.buffer]);
  }
  async #offer(id, p, iceRestart = false) { await p.pc.setLocalDescription(await p.pc.createOffer({ iceRestart })); this.sendTo(id, { sdp: p.pc.localDescription }); }
  async call(id) { this.drop(id); const p = this.#peer(id); p.caller = true; const tr = p.pc.addTransceiver('audio', { direction: 'sendrecv' }); p.send = tr.sender; if (this.track) await p.send.replaceTrack(this.out); await this.#offer(id, p); }
  async receive(id, d) {
    try {
      if (typeof d?.relay === 'boolean') { if (d.relay) { this.#peer(id); this.relays.set(id, performance.now() + EXPIRES); } else this.relays.delete(id); return this.#tap(); }
      if (d?.sdp) {
        if (d.sdp.type === 'offer') {
          if (this.peers.get(id)?.caller) this.drop(id);
          const p = this.#peer(id); await p.pc.setRemoteDescription(d.sdp); const tr = p.pc.getTransceivers()[0]; tr.direction = 'sendrecv'; p.send = tr.sender; if (this.track) await p.send.replaceTrack(this.out);
          await p.pc.setLocalDescription(await p.pc.createAnswer()); this.sendTo(id, { sdp: p.pc.localDescription }); this.#flush(p);
        } else { const p = this.peers.get(id); if (!p) return; await p.pc.setRemoteDescription(d.sdp); this.#flush(p); }
      } else if (d?.ice) { const p = this.#peer(id); if (p.pc.remoteDescription) await p.pc.addIceCandidate(d.ice); else p.queue.push(d.ice); }
    } catch (e) { console.warn('voice', e.message); }
  }
  #flush(p) { for (const c of p.queue.splice(0)) p.pc.addIceCandidate(c).catch(() => {}); }
  drop(id) { this.relays.delete(id); const p = this.peers.get(id); if (!p) return; p.pc.close(); p.viaLow?.disconnect(); p.via?.disconnect(); p.src?.disconnect(); p.gain?.disconnect(); p.pan?.disconnect(); if (p.el) p.el.srcObject = null; this.peers.delete(id); }
  dropAll() { for (const id of [...this.peers.keys()]) this.drop(id); }
  /** Voices come from where the bird is, but never fade out while the flock is together. */
  place(id, distance, pan) { const p = this.peers.get(id); if (p?.el && !p.gain) p.el.volume = p.volume * Math.max(0.42, Math.min(1, 1.15 - distance / 420)); if (!p?.gain) return; const t = this.sound.ctx.currentTime, v = p.volume * Math.max(0.42, Math.min(1, 1.15 - distance / 420)); if (t - (p.placed ?? -1) < 0.12) return; p.placed = t; for (const [a, to] of [[p.gain.gain, v], [p.pan.pan, pan * 0.65]]) { a.cancelScheduledValues(t); a.setTargetAtTime(to, t, 0.2); } } // a few gentle moves a second, not one per frame
  #rms(a) { const b = this.buf ||= new Float32Array(512); a.getFloatTimeDomainData(b); let s = 0; for (const v of b) s += v * v; return Math.sqrt(s / b.length) * 7; }
  meters() { this.raw = this.meter && !this.muted ? this.#rms(this.meter) : 0; this.level = Math.min(1, this.raw); for (const p of this.peers.values()) { p.raw = p.meter ? this.#rms(p.meter) : 0; p.level = Math.min(1, p.raw); } if ([...this.peers.values()].some(p => p.volume > 0 && p.level > 0.12)) this.heard = performance.now(); this.sound.duck(performance.now() - (this.heard ?? -1e4) < 2600); this.#echo(); }
  /** Mute a microphone that is picking up the speakers. */
  #echo() {
    if (this.muted || !this.meter || !this.peers.size) return; let far = 0, all = 0, main = null, who = ''; for (const [id, p] of this.peers) { const l = (p.raw || 0) * p.volume; all += l * l; if (l > far) { far = l; main = p; who = id; } }
    const why = this.guard.hear(performance.now(), this.raw, Math.sqrt(all), () => { const a = pureNote(this.meter), b = a && main?.meter ? pureNote(main.meter) : 0; return b && Math.abs(a - b) < 190; }, this.after(who)); if (!why) return; this.mute(); this.cut = true; this.onecho(why);
  }
}
