// The leaderboard and splat log.
import { speciesById } from './species.js';
const $ = id => document.getElementById(id), fmt = n => n.toLocaleString('en-US');
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const ago = t => { const s = Math.max(0, (Date.now() - t) / 1000); return s < 60 ? 'just now' : s < 3600 ? `${Math.floor(s / 60)} min ago` : s < 86400 ? `${Math.floor(s / 3600)} h ago` : new Date(t).toLocaleDateString(); };
/** "Backflip ×2, one of a kind": why a hit was worth what it was. */
export const why = e => e.kind === 'battle' ? (e.won ? 'Winner takes all' : 'Lost everything') : e.kind === 'crash' ? `Hit by ${e.by}` : e.kind === 'share' ? `${e.by} hit it` : e.taken ? (e.own ? 'already claimed, by you' : `${e.taken} got there first`) : [e.trick && `${e.trick} ×${e.mult}`, e.unique && 'the only one around here', e.shared && `shared with ${e.shared}`].filter(Boolean).join(', ');

export class ScoreBoard {
  constructor(ask) {
    this.ask = ask; this.tab = 'board'; this.only = null; $('scoresClose').onclick = () => this.close(); $('scores').addEventListener('click', e => { if (e.target === $('scores')) this.close(); });
    for (const t of ['board', 'log']) $(t + 'Tab').onclick = () => { this.tab = t; if (t === 'log') this.only = null; this.draw(); };
  }
  get open() { return $('scores').open; }
  toggle() { this.open ? this.close() : this.show(); }
  show() { this.ask(); $('scores').showModal(); this.draw(); }
  close() { $('scores').close(); }
  refresh() { if (this.open) this.ask(); }
  data(d) { this.d = d; if (this.open) this.draw(); }
  draw() {
    const box = $('scoresBody'), d = this.d; box.textContent = ''; for (const t of ['board', 'log']) $(t + 'Tab').setAttribute('aria-selected', this.tab === t); if (!d) return box.append(el('p', 'none', 'Fetching scores…'));
    if (this.tab === 'board' && d.goal) box.append(el('p', 'none goal', `First to ${fmt(d.goal)} wins the round and picks where to fly next.`));
    if (!(this.tab === 'log' ? d.log : d.players).length) return box.append(el('p', 'none', 'No hits this round yet. Press Space over something interesting.'));
    if (this.tab === 'board') { const ol = el('ol', 'board'); d.players.forEach((p, i) => { const li = el('li'), b = el('button', p.pid === d.me ? 'me' : ''), n = el('div'); b.type = 'button'; n.append(el('strong', '', p.name + (p.pid === d.me ? ' (you)' : '')), el('span', '', `${speciesById(p.species).name}. ${p.best ? `Best: ${p.best.what.replace(/\.$/, '')}, ${fmt(p.best.pts)}` : 'Nothing claimed yet'}`)); b.append(el('b', '', i + 1), n, el('em', '', fmt(p.total))); b.title = `See everything ${p.name} hit`; b.onclick = () => { this.tab = 'log'; this.only = p.pid; this.draw(); }; li.append(b); ol.append(li); }); return box.append(ol); }
    const who = d.players.find(p => p.pid === this.only); if (who) { const r = el('div', 'filter'), b = el('button', 'quiet', 'Show everyone'); b.type = 'button'; b.onclick = () => { this.only = null; this.draw(); }; r.append(el('strong', '', `${who.name}: ${who.drops} ${who.drops === 1 ? 'drop' : 'drops'}, ${fmt(who.total)} points`), b); box.append(r); }
    const ul = el('ul', 'log'); let round = d.round; for (const e of d.log.filter(e => !this.only || e.pid === this.only && e.round === d.round)) { if (e.round !== round) { round = e.round; ul.append(el('li', 'round', 'Earlier round')); } const li = el('li'), n = el('div'); n.append(el('strong', '', e.kind === 'battle' ? `${this.only ? (e.won ? 'Beat' : 'Lost to') : e.name + (e.won ? ' beat' : ' lost to')} ${e.what} in a poop battle` : e.kind === 'crash' ? `${this.only ? 'Crashed' : e.name + ' crashed'} into ${e.what.replace(/\.$/, '')}` : e.kind === 'share' ? `${this.only ? 'Shared' : e.name + ' shared'} ${e.what.replace(/\.$/, '')}` : e.kind === 'snack' ? `${this.only ? 'Ate' : e.name + ' ate'} ${e.what}` : (this.only ? '' : e.name + ' hit ') + (this.only ? e.what[0].toUpperCase() + e.what.slice(1) : e.what)), el('span', '', [why(e), e.place, ago(e.t)].filter(Boolean).join('. '))); li.append(n, el('em', '', e.pts > 0 ? '+' + fmt(e.pts) : e.pts < 0 ? '−' + fmt(-e.pts) : '0')); ul.append(li); } box.append(ul.children.length ? ul : el('p', 'none', 'Those hits are too old to list.'));
  }
}
