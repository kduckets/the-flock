// Peer-to-peer voice. The server only introduces players; audio flows directly between them.
export class Voice {
  constructor(sound, sendTo) { this.sound = sound; this.sendTo = sendTo; this.peers = new Map(); this.muted = true; this.level = 0; this.ice = []; }
  get supported() { return !!navigator.mediaDevices?.getUserMedia; }
  async enable() { // throws if the player says no
    if (!this.track || this.track.readyState === 'ended') {
      const ask = audio => navigator.mediaDevices.getUserMedia({ audio }); let s;
      try { s = await ask({ echoCancellation: true, noiseSuppression: true, autoGainControl: true }); } catch (e) { if (/NotAllowed|Security|NotFound/.test(e.name)) throw e; s = await ask(true); } // some machines refuse the extras
      this.track = s.getAudioTracks()[0]; this.#listen(s); await this.#clean();
      for (const p of this.peers.values()) p.send?.replaceTrack(this.out).catch(() => {});
    }
    this.track.enabled = true; this.muted = false;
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
    this.clean?.stop(); this.clean = null; const src = this.src, c = src?.context; if (!c?.audioWorklet) return;
    try {
      await Promise.race([(async () => { await (c.micFilter ||= c.audioWorklet.addModule('/js/micfilter.js')); await c.resume(); })(), new Promise((_, no) => setTimeout(() => no(new Error('slow to start')), 2500))]); if (this.src !== src) return;
      const low = new BiquadFilterNode(c, { type: 'highpass', frequency: 95, Q: 0.7 }), gate = new AudioWorkletNode(c, 'mic-filter', { numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [1], channelCount: 1, channelCountMode: 'explicit' }), end = new MediaStreamAudioDestinationNode(c, { channelCount: 1 });
      src.connect(low).connect(gate).connect(end); gate.onprocessorerror = () => { this.clean = null; this.#send(); }; src.disconnect(this.meter); gate.connect(this.meter); this.clean = end.stream.getAudioTracks()[0];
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
    const pc = new RTCPeerConnection({ iceServers: this.ice }); p = { pc, queue: [], level: 0, volume: 1 }; this.peers.set(id, p);
    pc.onicecandidate = e => e.candidate && this.sendTo(id, { ice: e.candidate });
    pc.onconnectionstatechange = () => { p.state = pc.connectionState; if (pc.connectionState === 'failed' && p.caller) this.#offer(id, p, true); };
    pc.ontrack = e => {
      const c = this.sound.ctx, stream = new MediaStream([e.track]);
      // Chrome only feeds remote audio to Web Audio while an element is also playing it.
      p.el = new Audio(); p.el.muted = true; p.el.srcObject = stream; p.el.play().catch(() => {});
      try { p.src = c.createMediaStreamSource(stream); } catch (err) { console.warn('voice', err.name, err.message); p.el.muted = false; p.el.play().catch(() => {}); return; } // plain playback beats silence
      p.gain = c.createGain(); p.pan = c.createStereoPanner(); p.meter = c.createAnalyser(); p.meter.fftSize = 512;
      p.src.connect(p.meter); p.src.connect(p.gain).connect(p.pan).connect(this.sound.out);
    };
    return p;
  }
  async #offer(id, p, iceRestart = false) { await p.pc.setLocalDescription(await p.pc.createOffer({ iceRestart })); this.sendTo(id, { sdp: p.pc.localDescription }); }
  async call(id) { this.drop(id); const p = this.#peer(id); p.caller = true; const tr = p.pc.addTransceiver('audio', { direction: 'sendrecv' }); p.send = tr.sender; if (this.track) await p.send.replaceTrack(this.out); await this.#offer(id, p); }
  async receive(id, d) {
    try {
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
  drop(id) { const p = this.peers.get(id); if (!p) return; p.pc.close(); p.src?.disconnect(); p.gain?.disconnect(); p.pan?.disconnect(); if (p.el) p.el.srcObject = null; this.peers.delete(id); }
  dropAll() { for (const id of [...this.peers.keys()]) this.drop(id); }
  /** Voices come from where the bird is, but never fade out while the flock is together. */
  place(id, distance, pan) { const p = this.peers.get(id); if (p?.el && !p.gain) p.el.volume = p.volume * Math.max(0.42, Math.min(1, 1.15 - distance / 420)); if (!p?.gain) return; const t = this.sound.ctx.currentTime; p.gain.gain.setTargetAtTime(p.volume * Math.max(0.42, Math.min(1, 1.15 - distance / 420)), t, 0.1); p.pan.pan.setTargetAtTime(pan * 0.65, t, 0.1); }
  #rms(a) { const b = this.buf ||= new Float32Array(512); a.getFloatTimeDomainData(b); let s = 0; for (const v of b) s += v * v; return Math.min(1, Math.sqrt(s / b.length) * 7); }
  meters() { this.level = this.meter && !this.muted ? this.#rms(this.meter) : 0; for (const p of this.peers.values()) p.level = p.meter ? this.#rms(p.meter) : 0; if ([...this.peers.values()].some(p => p.volume > 0 && p.level > 0.12)) this.heard = performance.now(); this.sound.duck(performance.now() - (this.heard ?? -1e4) < 900); }
}
