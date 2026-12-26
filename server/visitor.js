// Notes what kind of visitor wakes the server, as VISITOR lines in its own log: "Googlebot opened the page", "Safari on iPhone, a game already open".
// Only the kind is kept: no address, no version, no flock name. The first few kinds after each start are enough.
const MOST = 6, safe = s => String(s).replace(/[^\w ./-]/g, '').slice(0, 40);
export function kindOf(ua) {
  ua = String(ua || '').slice(0, 400); if (!ua) return 'Something that gave no name';
  const bot = /[\w-]*(?:bot|crawler|spider|scanner|preview|externalhit|monitor)\b[\w-]*/i.exec(ua); if (bot) return safe(bot[0]);
  const on = /iPhone/.test(ua) ? 'iPhone' : /iPad/.test(ua) ? 'iPad' : /Android/.test(ua) ? 'Android' : /CrOS/.test(ua) ? 'Chromebook' : /Macintosh/.test(ua) ? 'Mac' : /Windows/.test(ua) ? 'Windows' : /Linux/.test(ua) ? 'Linux' : null;
  const by = /Edg/.test(ua) ? 'Edge' : /OPR\//.test(ua) ? 'Opera' : /Firefox|FxiOS/.test(ua) ? 'Firefox' : /Headless/.test(ua) ? 'Automated Chrome' : /Chrome|CriOS/.test(ua) ? 'Chrome' : /Safari/.test(ua) ? 'Safari' : null;
  return by && on ? `${by} on ${on}` : safe(ua.split(/[/ (]/)[0]) || 'Something unnamed'; // tools such as curl
}
export class Visitors {
  constructor(write = l => console.log(l)) { this.write = write; this.seen = new Set(); this.pages = new Set(); }
  /** A request: `live` for the game's own connection rather than a page. */
  note(req, live) {
    if (this.seen.size >= MOST) return; const path = String(req.url).split('?')[0], kind = kindOf(req.headers['user-agent']); if (path === '/healthz') return; // the host checking up on us
    if (!live) this.pages.add(kind); else if (this.pages.has(kind)) return; // came by the page, which is already noted
    if (this.seen.has(kind)) return; this.seen.add(kind); this.write(`VISITOR ${kind}${live ? ', a game already open' : path === '/' ? ' opened the page' : ' asked for ' + safe(path)}`);
  }
}
