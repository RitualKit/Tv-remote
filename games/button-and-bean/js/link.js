/* The live channel for the game on an ordinary web address: two devices, straight to each other over WebRTC, found by a
 * short code. A public meeting point (PeerJS) only introduces them. Offers the same few methods as the `room` of
 * claude.ai, so net.js does not know which of the two it is talking through. */
(function (root) {
'use strict';
const ABC = 'ABCDEFGHJKLMNPRTUVWXYZ34679', LEN = 5, PRE = 'button-and-bean-'; // no letters that look alike
const rnd = n => Array.from(crypto.getRandomValues(new Uint32Array(n)), v => ABC[v % ABC.length]).join('');
const clean = s => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, LEN), valid = s => s.length === LEN && [...s].every(c => ABC.includes(c));
const QUIET = 5000, DEAD = 16000; // ms without a word: not here just now, gone. Loading a world can keep a slow device silent for some seconds.

class Link {
  constructor() {
    this.uid = rnd(12); this.code = ''; this.role = null; this.peer = null; this.conns = new Map(); this.subs = []; this.mine = {}; this.n = 0; this.sent = 0; this.pend = null; this.redial = 0; this.trouble = ''; this.tries = 0; this.was = ''; this.onstate = null;
    setInterval(() => this.beat(), 250); addEventListener('pagehide', () => { if (this.peer) this.peer.destroy(); this.peer = null; }); addEventListener('pageshow', () => { if (this.role && !this.peer) this.begin(); });
    document.addEventListener('visibilitychange', () => { if (!document.hidden) this.wake(); });
  }
  peers() { const now = Date.now(); return [{ peer: this.uid, isMe: true, sameTab: true, kind: 'viewer', presence: this.mine }].concat([...this.conns].filter(([, c]) => c.said && now - c.at < QUIET).map(([peer, c]) => ({ peer, isMe: false, sameTab: false, kind: 'viewer', presence: c.said }))); }
  onPeers(f) { this.subs.push(f); return () => { this.subs = this.subs.filter(g => g !== f); }; }
  tell() { const l = { peers: this.peers(), joined: [], left: [], updated: [] }; this.was = l.peers.map(p => p.peer).join(); this.subs.forEach(f => f(l)); }
  presence(o) { this.mine = Object.assign({}, this.mine, o); this.send(); return Promise.resolve(); }
  send() { this.sent = Date.now(); const m = { u: this.uid, n: ++this.n, p: this.mine }; for (const { conn } of this.conns.values()) this.put(conn, m); if (this.pend && this.pend.open) this.put(this.pend, m); }
  put(conn, m) { const d = conn.dataChannel; if (conn.open && !(d && d.bufferedAmount > 60000)) try { conn.send(m); } catch (e) { /* closing */ } }
  /* host: wait under a code. guest: keep knocking on one until someone opens, also after the line drops. */
  open(code) { this.stop(); this.role = 'host'; this.code = valid(clean(code)) ? clean(code) : rnd(LEN); this.begin(); return this.code; }
  dial(code) { this.stop(); this.role = 'guest'; this.code = clean(code); this.begin(); }
  stop() { this.send(); this.role = null; this.trouble = ''; this.tries = 0; const p = this.peer, cs = [...this.conns.values()]; this.peer = this.pend = null; this.conns.clear(); clearTimeout(this.later); if (p) setTimeout(() => { cs.forEach(c => c.conn.close()); p.destroy(); }, 200); this.tell(); } // a moment, so that the goodbye gets out
  state(t) { if (this.trouble !== t) { this.trouble = t; this.onstate && this.onstate(); } }
  again(ms) { clearTimeout(this.later); this.later = setTimeout(() => { if (this.role) this.begin(); }, ms); }
  wake() { const p = this.peer; if (!this.role) return; if (!p || p.destroyed) this.begin(); else if (p.disconnected) p.reconnect(); }
  begin() {
    const old = this.peer; this.peer = null; if (old) old.destroy(); this.pend = null; const p = this.peer = new root.Peer(this.role === 'host' ? PRE + this.code : PRE + 'guest-' + this.uid + rnd(3), Object.assign({}, root.LINK_SERVER)), ours = f => (...a) => { if (this.peer === p) f(...a); };
    p.on('open', ours(() => { this.tries = 0; this.state(''); if (this.role === 'guest') this.knock(); })); p.on('connection', ours(c => { if (this.role === 'host' && this.conns.size < 4) this.take(c); else c.close(); }));
    p.on('disconnected', ours(() => { clearTimeout(this.later); this.later = setTimeout(ours(() => { if (!p.destroyed && p.disconnected) p.reconnect(); }), 1500); }));
    p.on('error', ours(e => {
      if (e.type === 'peer-unavailable') { this.pend = null; this.redial = Date.now() + 2000; this.state('away'); }
      else if (e.type === 'unavailable-id') { if (++this.tries > 2 && this.role === 'host') { this.code = rnd(LEN); this.onstate && this.onstate(); } this.again(1500); } // our own old visit may still be on the books
      else if (e.type === 'browser-incompatible') this.state('old'); else if (['network', 'server-error', 'socket-error', 'socket-closed'].includes(e.type)) { this.state('offline'); if (p.destroyed || !p.open) this.again(3000); }
    }));
  }
  knock() { const p = this.peer; if (!p || p.disconnected || !p.open) return; if (this.pend) this.pend.close(); this.redial = Date.now() + 10000; const c = this.pend = p.connect(PRE + this.code, { reliable: false, serialization: 'json' }); if (c) this.take(c); }
  take(conn) {
    let id = null; conn.on('open', () => { this.put(conn, { u: this.uid, n: ++this.n, p: this.mine }); });
    conn.on('data', m => { // from outside: check it
      if (!m || typeof m !== 'object' || typeof m.u !== 'string' || !/^[A-Z0-9]{12}$/.test(m.u) || m.u === this.uid || !Number.isInteger(m.n) || !m.p || typeof m.p !== 'object' || !this.role) return;
      if (id === null) { id = m.u; const o = this.conns.get(id); if (o && o.conn !== conn) o.conn.close(); this.conns.set(id, { conn, n: 0, at: 0, said: null }); this.put(conn, { u: this.uid, n: ++this.n, p: this.mine }); if (this.pend === conn) this.pend = null; this.state(''); }
      const c = this.conns.get(id); if (m.u !== id || !c || c.conn !== conn || m.n <= c.n) return; c.n = m.n; c.at = Date.now(); c.said = m.p; this.tell();
    });
    const end = () => { const c = this.conns.get(id); if (c && c.conn === conn) { this.conns.delete(id); this.redial = 0; this.tell(); } if (this.pend === conn) this.pend = null; }; conn.on('close', end); conn.on('error', end);
  }
  beat() {
    const now = Date.now(), froze = now - (this.beaten || now); this.beaten = now; if (froze > 700) for (const c of this.conns.values()) c.at = Math.min(now, c.at + froze); // it was us who were not listening
    if (!this.role) return; if (now - this.sent > 400) this.send();
    for (const c of [...this.conns.values()]) if (c.at && now - c.at > DEAD) c.conn.close();
    if (this.peers().map(p => p.peer).join() !== this.was) this.tell(); if (this.role === 'guest' && !this.conns.size && now > this.redial) this.knock();
  }
}
root.Link = Object.assign(Link, { clean, valid, LEN });
})(window);
