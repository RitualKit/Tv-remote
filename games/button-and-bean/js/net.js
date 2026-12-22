/* Playing from two devices. Both run the whole simulation and send each other only what they press.
 * Your own presses count at once. The partner's are guessed (they keep doing what they did) and when the real ones
 * arrive the world is wound back to the last tick everyone agrees on and played forward again. Nobody feels lag. */
(function (root) {
'use strict';
const S = typeof module !== 'undefined' && module.exports ? require('./sim.js') : root.Sim, { World, DT } = S;
const DELAY = 2, FAR = 110, Q = 63; // local input delay in ticks, how far ahead of the partner we may run, stick steps
const enc = n => { const c = v => Math.max(0, Math.min(Q * 2, Math.round((v || 0) * Q) + Q)); let x = n.x || 0, z = n.z || 0; const m = Math.hypot(x, z); if (m > 1) { x /= m; z /= m; } return c(x) + c(z) * 128 + (n.jump ? 16384 : 0) + (n.power ? 32768 : 0) + (n.hug ? 65536 : 0); };
const IDLE = enc({}), dec = c => ({ x: ((c & 127) - Q) / Q, z: (((c >> 7) & 127) - Q) / Q, jump: !!(c & 16384), power: !!(c & 32768), hug: !!(c & 65536) });
const int = (v, a, b) => Number.isInteger(v) && v >= a && v <= b;

class Session {
  constructor(me) { this.me = me; this.epoch = 0; this.world = null; this.events = []; }
  begin(epoch, level, keep) {
    this.epoch = epoch; this.level = level; const w = this.world = new World(level); if (keep) w.resume(keep);
    this.tick = 0; this.acc = 0; this.mine = new Array(DELAY).fill(IDLE); this.theirs = []; this.acked = -1; this.sure = 0; this.good = w.save(); this.dirty = false;
    this.told = []; this.hashes = new Map(); this.lastHash = null; this.desync = false; this.theirAdv = 0; this.theirTick = 0; this.ping = 0; this.heard = false; this.rolled = 0; this.fix = [[0, 0, 0], [0, 0, 0]]; this.doneFor = false; this.waiting = false;
    return w;
  }
  inputs(t) { const a = dec(this.mine[t] === undefined ? this.mine[this.mine.length - 1] : this.mine[t]), b = dec(t < this.theirs.length ? this.theirs[t] : this.theirs.length ? this.theirs[this.theirs.length - 1] : IDLE); return this.me ? [b, a] : [a, b]; }
  stepOnce(t) {
    const w = this.world; w.step(this.inputs(t));
    // A replayed tick must not repeat its sounds and sparks.
    for (const e of w.events) { if (this.told.some(o => o.t === e.t && o.p === e.p && o.id === e.id && Math.abs(o.tick - t) < 14)) continue; this.told.push({ t: e.t, p: e.p, id: e.id, tick: t }); this.events.push(e); }
    w.events.length = 0; while (this.told.length && this.told[0].tick < t - 200) this.told.shift();
  }
  replay() {
    this.dirty = false; const w = this.world, upto = Math.min(this.theirs.length, this.tick); if (upto <= this.sure) return;
    const was = w.players.map(p => [p.x, p.y, p.z, p.dead]); w.load(this.good); this.rolled = this.tick - this.sure;
    for (let t = this.sure; t < upto; t++) { this.stepOnce(t); if ((t + 1) % 60 === 0) { this.hashes.set(t + 1, this.lastHash = [t + 1, w.hash()]); this.hashes.delete(t + 1 - 60 * 12); } }
    this.sure = upto; this.good = w.save(); this.doneFor = w.done; for (let t = upto; t < this.tick; t++) this.stepOnce(t);
    // Whatever moved is eased over on screen instead of jumping.
    w.players.forEach((p, i) => { const d = [was[i][0] - p.x, was[i][1] - p.y, was[i][2] - p.z]; if (!p.dead && !was[i][3] && S.hyp(...d) < 3) for (let k = 0; k < 3; k++) this.fix[i][k] += d[k]; });
  }
  // Called once per frame. input: {x, z, jump, power, hug}. Returns how far we are into the next tick.
  update(dt, input) {
    if (this.dirty) this.replay();
    const e = Math.exp(-dt * 11); for (const f of this.fix) for (let k = 0; k < 3; k++) f[k] *= e;
    // Whoever runs ahead slows down a touch, so both wait equally little.
    const lead = this.heard ? ((this.tick - this.theirTick) - this.theirAdv) / 2 : 0; this.acc = Math.min(this.acc + dt * (1 - Math.max(-0.06, Math.min(0.06, lead * 0.012))), 0.15); this.waiting = false; let n = 0; const code = typeof input === 'function' ? null : enc(input);
    while (this.acc >= DT) {
      if (this.tick - this.theirs.length >= FAR) { this.waiting = true; this.acc = 0; break; }
      this.acc -= DT; this.mine[this.tick + DELAY] = code === null ? enc(input()) : code; this.stepOnce(this.tick); this.tick++; n++;
    }
    this.ran = n; return this.acc / DT;
  }
  // Everything the partner has not confirmed yet, as [ticks since the last change, buttons]. Safe to lose: the next one repeats it.
  message() {
    const from = this.acked + 1, last = this.mine.length - 1, r = []; let prev = -1, at = from;
    for (let t = from; t <= last; t++) if (this.mine[t] !== prev) { r.push(t - at, prev = this.mine[t]); at = t; }
    return { e: this.epoch, f: from, l: last, i: r, a: this.theirs.length - 1, k: this.tick, v: Math.round(this.tick - this.theirTick), h: this.lastHash };
  }
  receive(m) { // comes from outside: check everything
    if (!this.world || !m || m.e !== this.epoch || !int(m.f, 0, 1e8) || !int(m.l, 0, 1e8) || !int(m.a, -1, 1e8) || !int(m.k, 0, 1e8) || !Array.isArray(m.i) || m.i.length > 600) return false;
    if (m.l > this.tick + FAR * 3 || m.f > this.theirs.length || m.a >= this.mine.length) return false;
    let t = m.f; const run = []; for (let i = 0; i < m.i.length; i += 2) { if (!int(m.i[i], 0, 1e4) || !int(m.i[i + 1], 0, 131071)) return false; t += m.i[i]; run.push([t, m.i[i + 1]]); }
    if (!run.length && m.l >= m.f) return false;
    if (m.l >= this.theirs.length) { let j = 0; for (let q = this.theirs.length; q <= m.l; q++) { while (j + 1 < run.length && run[j + 1][0] <= q) j++; this.theirs[q] = run[j][1]; } this.dirty = true; }
    this.acked = Math.max(this.acked, m.a); if (m.k >= this.theirTick) { this.theirTick = m.k; this.theirAdv = int(m.v, -1e4, 1e4) ? m.v : 0; } this.heard = true;
    const rtt = Math.max(0, this.mine.length - 1 - m.a); this.ping += (rtt / 60 * 1000 - this.ping) * 0.1;
    if (Array.isArray(m.h) && int(m.h[0], 0, 1e8) && this.hashes.has(m.h[0]) && this.hashes.get(m.h[0])[1] !== m.h[1]) this.desync = true;
    return true;
  }
}
// A checked copy of the "where were we" note that travels with a new start.
const cleanKeep = k => { if (!k || !Array.isArray(k.cp) || k.cp.length !== 2 || !k.cp.every(v => int(v, 0, 60)) || !Array.isArray(k.got) || !Array.isArray(k.on)) return null; return { cp: k.cp.slice(), got: k.got.filter(v => int(v, 0, 60)).slice(0, 60), on: k.on.filter(v => typeof v === 'string' && v.length < 20).slice(0, 20), clock: k.clock >= 0 && k.clock < 1e6 ? +k.clock : 0 }; };

/* Finding each other, on top of the page's live channel. Everything we say is one small object that is always current. */
class Lobby {
  constructor(room, on) {
    this.room = room; this.on = on; this.role = null; this.who = 0; this.mate = null; this.session = null; this.start = null; this.epoch = 0; this.cmd = [0, '', 0]; this.seenCmd = 0; this.pausing = false; this.last = 0; this.hosts = []; this.dead = false; this.lost = 0; this.em = [0, 0]; this.seenEm = null;
    this.off = room.onPeers(c => this.peers(c.peers), () => { this.dead = true; this.on.closed && this.on.closed(); });
  }
  get me() { const p = this.room.peers().find(p => p.sameTab); return p ? p.peer : null; }
  peers(list) {
    const others = list.filter(p => !p.sameTab && p.kind === 'viewer' && p.presence && p.presence.bb === 2), me = this.me;
    this.hosts = others.filter(p => p.presence.role === 'host' && !p.presence.mate).map(p => ({ peer: p.peer, who: p.presence.who === 1 ? 1 : 0, mine: p.isMe }));
    if (this.role === 'host' && (!this.mate || this.lost)) { const g = others.find(p => p.peer !== this.mate && p.presence.role === 'guest' && p.presence.host === me); if (g) { this.mate = g.peer; this.lost = 0; this.seenEm = null; this.seenCmd = 0; this.say(); this.on.joined && this.on.joined(); this.say(); } }
    const m = this.mate && others.find(p => p.peer === this.mate);
    if (this.role === 'guest' && this.want) { const h = others.find(p => p.peer === this.want); if (h && h.presence.mate === me && !this.mate) { this.mate = h.peer; this.who = h.presence.who === 1 ? 0 : 1; } else if (!this.mate) { if (h) this.missed = 0; else if (!this.missed) this.missed = Date.now(); if (h ? h.presence.mate && h.presence.mate !== me : Date.now() - this.missed > 12000) { this.want = null; this.role = null; this.on.refused && this.on.refused(); this.say(); } } }
    if (m && this.mate && m.presence.role !== (this.role === 'host' ? 'guest' : 'host')) return this.gone(); // said goodbye
    if (this.mate && !m) { if (!this.lost) this.lost = Date.now(); } else if (m) { this.lost = 0; this.hear(m.presence); }
    this.on.change && this.on.change();
  }
  hear(p) {
    this.matePausing = !!p.pause; if (Array.isArray(p.em) && int(p.em[0], 0, 1e9) && int(p.em[1], 0, 9)) { if (this.seenEm !== null && this.seenEm !== p.em[0] && p.em[0]) this.on.emote && this.on.emote(1 - this.who, p.em[1]); this.seenEm = p.em[0]; }
    if (this.role === 'guest' && p.start && int(p.start.e, 1, 1e9) && int(p.start.l, 0, 20) && p.start.e !== this.epoch) { this.epoch = p.start.e; const s = this.session = new Session(this.who); this.on.start(s, p.start.l, p.start.e, cleanKeep(p.start.k)); }
    if (this.role === 'host' && Array.isArray(p.cmd) && int(p.cmd[0], 1, 1e9) && p.cmd[0] !== this.seenCmd) { this.seenCmd = p.cmd[0]; this.on.command(String(p.cmd[1]), int(p.cmd[2], 0, 20) ? p.cmd[2] : 0); }
    if (this.session && this.session.world && p.net) this.session.receive(p.net);
  }
  host(who) { this.role = 'host'; this.who = who; this.mate = this.want = null; this.start = null; this.say(); }
  join(peer) { this.missed = 0; this.role = 'guest'; this.want = peer; this.mate = null; this.epoch = 0; this.say(); this.peers(this.room.peers()); }
  launch(l, keep) { this.epoch++; this.start = { e: this.epoch, l, k: keep || null }; this.session = new Session(this.who); this.on.start(this.session, l, this.epoch, keep || null); this.say(); }
  ask(what, arg) { if (this.role === 'host') this.on.command(what, arg || 0); else { this.cmd = [this.cmd[0] + 1, what, arg || 0]; this.say(); } }
  gone() { this.lost = 0; this.mate = null; if (this.role === 'guest') this.role = this.want = null; this.session = null; this.start = null; this.say(); this.on.left && this.on.left(); }
  emote(k) { this.em = [this.em[0] + 1, k]; this.on.emote && this.on.emote(this.who, k); this.say(); }
  leave() { this.role = this.mate = this.want = this.session = this.start = null; this.lost = 0; this.say(); }
  say() { this.last = Date.now(); const s = this.session; Promise.resolve(this.room.presence({ bb: 2, role: this.role, who: this.who, host: this.want || null, mate: this.mate, start: this.start, cmd: this.cmd, pause: this.pausing, em: this.em, net: s && s.world && this.mate ? s.message() : null })).catch(() => {}); }
  tick() {
    if (this.missed && this.want && !this.mate && Date.now() - this.missed > 12000) this.peers(this.room.peers());
    if (this.lost && Date.now() - this.lost > (this.role === 'host' ? 5000 : 12000)) this.gone();
    if (!this.dead && this.role && Date.now() - this.last >= (this.session ? 30 : 700)) this.say();
  }
}
const api = { Session, Lobby, enc, dec, cleanKeep, DELAY };
if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Net = api;
})(typeof window !== 'undefined' ? window : globalThis);
