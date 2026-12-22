// Peer-to-peer voice. The server only introduces players; audio flows directly between them.
export class Voice {
  constructor(sound, sendTo) { this.sound = sound; this.sendTo = sendTo; this.peers = new Map(); this.muted = true; this.level = 0; this.ice = []; }
  get supported() { return !!navigator.mediaDevices?.getUserMedia; }
  async enable() { // throws if the player says no
    if (!this.track || this.track.readyState === 'ended') {
      const s = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
      this.track = s.getAudioTracks()[0]; const a = this.meter = this.sound.ctx.createAnalyser(); a.fftSize = 512; this.src = this.sound.ctx.createMediaStreamSource(s); this.src.connect(a);
      for (const p of this.peers.values()) p.send?.replaceTrack(this.track).catch(() => {});
    }
    this.track.enabled = true; this.muted = false;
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
      p.src = c.createMediaStreamSource(stream); p.gain = c.createGain(); p.pan = c.createStereoPanner(); p.meter = c.createAnalyser(); p.meter.fftSize = 512;
      p.src.connect(p.meter); p.src.connect(p.gain).connect(p.pan).connect(this.sound.out);
    };
    return p;
  }
  async #offer(id, p, iceRestart = false) { await p.pc.setLocalDescription(await p.pc.createOffer({ iceRestart })); this.sendTo(id, { sdp: p.pc.localDescription }); }
  async call(id) { this.drop(id); const p = this.#peer(id); p.caller = true; const tr = p.pc.addTransceiver('audio', { direction: 'sendrecv' }); p.send = tr.sender; if (this.track) await p.send.replaceTrack(this.track); await this.#offer(id, p); }
  async receive(id, d) {
    try {
      if (d?.sdp) {
        if (d.sdp.type === 'offer') {
          if (this.peers.get(id)?.caller) this.drop(id);
          const p = this.#peer(id); await p.pc.setRemoteDescription(d.sdp); const tr = p.pc.getTransceivers()[0]; tr.direction = 'sendrecv'; p.send = tr.sender; if (this.track) await p.send.replaceTrack(this.track);
          await p.pc.setLocalDescription(await p.pc.createAnswer()); this.sendTo(id, { sdp: p.pc.localDescription }); this.#flush(p);
        } else { const p = this.peers.get(id); if (!p) return; await p.pc.setRemoteDescription(d.sdp); this.#flush(p); }
      } else if (d?.ice) { const p = this.#peer(id); if (p.pc.remoteDescription) await p.pc.addIceCandidate(d.ice); else p.queue.push(d.ice); }
    } catch (e) { console.warn('voice', e.message); }
  }
  #flush(p) { for (const c of p.queue.splice(0)) p.pc.addIceCandidate(c).catch(() => {}); }
  drop(id) { const p = this.peers.get(id); if (!p) return; p.pc.close(); p.src?.disconnect(); p.gain?.disconnect(); p.pan?.disconnect(); if (p.el) p.el.srcObject = null; this.peers.delete(id); }
  dropAll() { for (const id of [...this.peers.keys()]) this.drop(id); }
  /** Voices come from where the bird is, but never fade out while the flock is together. */
  place(id, distance, pan) { const p = this.peers.get(id); if (!p?.gain) return; const t = this.sound.ctx.currentTime; p.gain.gain.setTargetAtTime(p.volume * Math.max(0.42, Math.min(1, 1.15 - distance / 420)), t, 0.1); p.pan.pan.setTargetAtTime(pan * 0.65, t, 0.1); }
  #rms(a) { const b = this.buf ||= new Float32Array(512); a.getFloatTimeDomainData(b); let s = 0; for (const v of b) s += v * v; return Math.min(1, Math.sqrt(s / b.length) * 7); }
  meters() { this.level = this.meter && !this.muted ? this.#rms(this.meter) : 0; for (const p of this.peers.values()) p.level = p.meter ? this.#rms(p.meter) : 0; if ([...this.peers.values()].some(p => p.volume > 0 && p.level > 0.12)) this.heard = performance.now(); this.sound.duck(performance.now() - (this.heard ?? -1e4) < 900); }
}
