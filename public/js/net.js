// WebSocket link to the server, with a shared clock and automatic reconnection.
export class Net {
  constructor(flock, on) { this.on = on; this.offset = 0; this.best = Infinity; this.url = `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws?flock=${encodeURIComponent(flock)}`; this.tries = 0; this.#open(); setInterval(() => this.#sync(), 4000); }
  now() { return Date.now() + this.offset; }
  send(m) { if (this.ws.readyState === 1) this.ws.send(JSON.stringify(m)); }
  #sync() { this.best *= 1.15; this.send({ t: 'time', c: performance.now() }); }
  #open() {
    const ws = this.ws = new WebSocket(this.url); let full = false;
    ws.onopen = () => { this.tries = 0; this.best = Infinity; for (let i = 0; i < 4; i++) setTimeout(() => this.#sync(), i * 250); };
    ws.onmessage = e => {
      const m = JSON.parse(e.data);
      if (m.t === 'time') { const rtt = performance.now() - m.c; if (rtt <= this.best) { this.best = rtt; this.offset = m.now + rtt / 2 - Date.now(); } return; }
      if (m.t === 'hello') { this.id = m.id; this.offset = m.now - Date.now(); } if (m.t === 'full') full = true; this.on(m);
    };
    ws.onclose = () => { if (full) return; this.on({ t: 'offline' }); setTimeout(() => this.#open(), Math.min(8000, 600 * 2 ** this.tries++)); };
  }
}
