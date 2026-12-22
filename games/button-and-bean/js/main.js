/* Ties it together: menus, the loop, split screen, hints, saving. */
{
const $ = id => document.getElementById(id), { World, DT } = Sim, view = new View($('c')), FULL = [0, 1];
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches; view.calm = calm;
const POWERS = { cocoa: ['Button: frosty breath', 'Bean: warm breath'], magnet: ['Button: magnet that pulls', 'Bean: magnet that pushes'], moon: ['Button: lantern', 'Bean: lullaby'], ribbon: ['Both: grab stars', 'Both: reel yourself in'] };
const TINT = { meadow: ['#b5e893', '#5fa84a'], kitchen: ['#ffd0a8', '#a8623a'], toybox: ['#cfd3ff', '#7a78d8'], forest: ['#9fd8d2', '#2a5f86'], sky: ['#ffc6da', '#8a5fc0'] };
let mode = 'title', world = null, cur = 0, acc = 0, last = 0, clock = 0, hintAt = ['', ''], introT = 0, winT = 0, ending = 0, auto = null, back = 'title', step = 0;
let link = null, lobby = null, sess = null, me = 0, held = null, noteT = 0; // online: the pairing, the running session, who we are, where we were when the partner dropped out
const NAME = ['Button', 'Bean'], online = () => !!sess;
let save = { won: {}, best: {}, time: {}, last: 0, view: [0, 0], code: '' }; try { save = Object.assign(save, JSON.parse(localStorage.getItem('button-and-bean') || '{}')); } catch (e) { /* storage is optional */ }
if (!Array.isArray(save.view) || save.view.length !== 2 || !save.view.every(v => v === 0 || v === 1 || v === 2)) save.view = [0, 0];
const store = () => { try { localStorage.setItem('button-and-bean', JSON.stringify(save)); } catch (e) { /* storage is optional */ } };
const mins = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

/* ---------- screens ---------- */
const sheets = ['worlds', 'controls', 'pause', 'won', 'online', 'left'];
function show(m) {
  mode = m; $('title').hidden = m !== 'title'; $('hud').hidden = !['play', 'pause'].includes(m) && !(back === 'pause' && ['controls', 'worlds'].includes(m)); sheets.forEach(s => $(s).hidden = s !== m); $('touch').hidden = !(m === 'play' && Input.isTouch());
  $('emotes').hidden = !(online() && m === 'play'); if (lobby) { lobby.pausing = online() && !['play', 'won'].includes(m); lobby.say(); } if (m === 'pause') { $('ptitle').textContent = online() ? 'Menu' : 'Paused'; $('restart').textContent = online() ? 'Start this world again, both of us' : 'Start this world again'; }
  Input.capture = m === 'play'; const f = { title: 'play', pause: 'resume', won: 'next' }[m]; if (f) $(f).focus({ preventScroll: true }); else if (sheets.includes(m)) $(m).querySelector('button').focus(); else if (document.activeElement) document.activeElement.blur();
}
function titleScene() { world = new World(Levels[0]); for (let i = 0; i < 30; i++) world.step([{}, {}]); world.events.length = 0; view.load(world); FULL.forEach(k => view.setMode(k, 0)); Sound.song('title'); Sound.air(null); world.players.forEach((p, i) => { p.x = p.ox = i ? 0.62 : -0.62; p.z = p.oz = 3; p.yaw = p.oyaw = i ? -0.35 : 0.35; }); const won = Levels.filter(l => save.won[l.id]).length; $('play').textContent = won && won < 5 ? 'Keep going' : 'Play together'; }
function start(i, keep, w) {
  cur = i; world = w || new World(Levels[i]); acc = 0; clock = 0; Input.endFrame(); if (!w) endOnline(); $('net').hidden = !w; winT = ending = 0; hintAt = ['', '']; view.load(world); save.last = i; store();
  if (keep) { if (!w) world.resume(keep); clock = keep.clock || 0; } else if (!calm) view.cams.forEach(c => { c.fly = 1; });
  const l = Levels[i], box = $('intro'); box.querySelector('h2').textContent = l.name; box.querySelector('p').textContent = l.line; box.querySelector('ul').replaceChildren(...(POWERS[l.powers] || ['Button: plush bunny', 'Bean: plush frog']).map(t => el('li', t))); box.classList.toggle('off', !!keep); introT = keep ? 0 : 6; if (Input.isTouch()) buildTouch();
  coins(); FULL.forEach(k => setView(k, save.view[k])); Sound.song(l.id); Sound.air(l.id); show('play');
}
const el = (t, s) => { const e = document.createElement(t); if (s !== undefined) e.textContent = s; return e; };
const note = () => Object.assign(world.progress(), { clock });
let coinText = ''; const coins = () => { const t = `${world.got} of ${world.coins.length}`; if (t !== coinText) $('coins').textContent = coinText = t; };
function win() {
  const l = Levels[cur]; save.won[l.id] = true; save.best[l.id] = Math.max(save.best[l.id] || 0, world.got); save.time[l.id] = Math.min(save.time[l.id] || 1e9, clock); store();
  const lastOne = cur === Levels.length - 1, h = $('won').querySelector('h2'); h.textContent = lastOne ? 'The music box plays again' : `${l.name}: done`;
  const total = Levels.reduce((a, x) => a + (save.best[x.id] || 0), 0), of = Levels.reduce((a, x) => a + new World(x).coins.length, 0);
  $('stats').textContent = lastOne ? `Button and Bean are home, and dancing. You found ${total} of ${of} lost buttons. Thank you for playing together.` : `${mins(clock)} together, ${world.got} of ${world.coins.length} lost buttons found.`;
  $('pieces').innerHTML = Levels.map(x => `<svg viewBox="0 0 24 24" class="${save.won[x.id] ? 'got' : ''}"><path d="M12 21C5 15 2 12 2 8a5 5 0 0 1 10-1 5 5 0 0 1 10 1c0 4-3 7-10 13z"/></svg>`).join('');
  $('next').textContent = lastOne ? 'Back to the title' : 'Next world'; $('home').hidden = lastOne; $('won').classList.toggle('end', lastOne); show('won');
}
function listWorlds() {
  $('list').replaceChildren(...Levels.map((l, i) => { const b = el('button'), [a, c] = TINT[l.id]; b.style.background = `linear-gradient(${a} 45%, ${c}66)`; b.append(el('b', l.name), el('span', save.won[l.id] ? `Done in ${mins(save.time[l.id])}. ${save.best[l.id]} buttons` : 'Not finished yet')); b.onclick = () => go(i); return b; }));
}
const key = (i, w) => { const t = Input.label(i, w); return w === 'move' ? document.createTextNode(t) : el('kbd', t); };
function controls() {
  $('keys').replaceChildren(...['Button, the bunny', 'Bean, the frog'].map((n, i) => { if (online() && i !== me) return ''; const s = el('section'), d = el('dl'); [['move', 'Run'], ['jump', 'Jump, twice for a second hop'], ['power', 'Use your power'], ['hug', 'Hug, when you both hold it'], ...(Input.isTouch() ? [] : [['view', 'Change your view']]), ...(Input.isTouch() ? [] : [['emote', 'Say something']])].forEach(([k, t]) => { const dt = el('dt'), dd = el('dd', t); dt.append(key(i, k)); d.append(dt, dd); }); s.append(el('h3', n), d); return s; }));
  const n = Input.padCount(); $('pads').textContent = online() ? 'You are playing from two devices, so the arrow keys, Enter and any gamepad on this device all move you.' : n === 0 ? 'Gamepads work too: connect one or two and press a button.' : n === 1 ? `One gamepad found. It plays ${Input.padOwner(0) ? 'Button' : 'Bean'}, and the other player uses the keyboard.` : 'Two gamepads found, one for each of you.'; $('swap').hidden = !n || online();
}
function hintText(i, s) { const box = $('h' + i).querySelector('.hint'); box.replaceChildren(...s.split(/(\{\w+\})/).map(t => /^\{/.test(t) ? key(i, t.slice(1, -1)) : document.createTextNode(t))); }

/* ---------- layout ---------- */
function views() {
  const W = innerWidth, H = innerHeight, g = 4; if (mode === 'title' || ending || (mode !== 'play' && mode !== 'left' && !online() && mode !== 'pause' && mode !== 'controls' && mode !== 'worlds' && mode !== 'won') || (back === 'title' && (mode === 'controls' || mode === 'worlds'))) return [{ i: 0, x: 0, y: 0, w: W, h: H }];
  if (online() || mode === 'left') return [{ i: me, x: 0, y: 0, w: W, h: H }];
  if (W >= H) { const w = Math.floor((W - g) / 2); return FULL.map(i => ({ i, x: i * (w + g), y: 0, w, h: H })); } const h = Math.floor((H - g) / 2); return FULL.map(i => ({ i, x: 0, y: i * (h + g), w: W, h }));
}
const v3 = new THREE.Vector3();
let laid = ''; const put = (e, k, v) => { if (e['_' + k] !== v) { e['_' + k] = v; e.style[k] = v; } }; // touch the page only when something changed
function spot(x, y, z, v) { // where a place in the world is inside one half: [x, y] in pixels, and whether it can be seen
  const W = innerWidth, H = innerHeight, one = shown([0, 0]).length === 1 && !online(); v3.set(x, y, z).project(view.cams[one ? 0 : v.i].cam); const seen = v3.z < 1 && Math.abs(v3.x) < 1 && Math.abs(v3.y) < 1; return one ? [(v3.x * 0.5 + 0.5) * W - v.x, (0.5 - v3.y * 0.5) * H - v.y, seen, v3.z > 1] : [(v3.x * 0.5 + 0.5) * v.w, (0.5 - v3.y * 0.5) * v.h, seen, v3.z > 1];
}
function hud(vs) {
  const key = JSON.stringify(vs); if (key !== laid) { laid = key; FULL.forEach(i => { $('h' + i).hidden = !vs.some(v => v.i === i); }); document.body.classList.toggle('solo', vs.length === 1); for (const v of vs) { const st = $('h' + v.i).style; st.left = v.x + 'px'; st.top = v.y + 'px'; st.width = v.w + 'px'; st.height = v.h + 'px'; } }
  for (const v of vs) {
    const i = v.i, h = $('h' + i), p = world.players[i], box = h.querySelector('.hint'); let best = '', bd = 1e9; for (const q of world.hints) { const d = Math.hypot(q.x - p.x, q.z - p.z); if (d < q.r && d / q.r < bd) { bd = d / q.r; best = q.text[i]; } }
    if (best !== hintAt[i]) { hintAt[i] = best; if (best) hintText(i, best); } box.classList.toggle('on', !!best && (introT < 1 || v.h > 640));
    // little pin that points to a partner who is out of view
    const o = world.players[1 - i], pin = h.querySelector('.mate'), at = spot(o.x, o.y + 0.7, o.z, v), out = !at[2] && !o.dead && !view.join && !(view.cams[i].fly > 0.1); put(pin, 'display', out ? 'block' : 'none');
    if (out) { let x = at[0] / v.w * 2 - 1, y = 1 - at[1] / v.h * 2; if (at[3]) { x = -x; y = -y; } const k = 1 / Math.max(Math.abs(x), Math.abs(y), 1e-3); x *= k; y *= k; put(pin, 'transform', `translate(${(v.w / 2 + x * (v.w / 2 - 34)).toFixed(0)}px, ${(v.h / 2 - y * (v.h / 2 - 34)).toFixed(0)}px) rotate(${(Math.atan2(-y, x) * 180 / Math.PI + 135).toFixed(0)}deg)`); }
    // speech bubbles
    says.forEach((q, k) => { const b = h.querySelectorAll('.say')[k]; if (!q || q.t <= 0) { put(b, 'opacity', '0'); return; } if (b._k !== q.k) { b._k = q.k; b.textContent = SAYS[q.k][0]; } const g = view.plush[k].root.position, s = spot(g.x, g.y + 1.75, g.z, v), own = k === i && view.cams[i].mode === 2; let x = s[0], y = s[1]; if (own) { x = v.w / 2; y = v.h * 0.72; } else if (!view.joined) { x = Math.max(60, Math.min(v.w - 60, s[3] ? v.w / 2 : x)); y = Math.max(110, Math.min(v.h - 20, s[3] ? v.h / 2 : y)); } put(b, 'opacity', Math.min(1, q.t * 3).toFixed(2)); put(b, 'transform', `translate(${x.toFixed(0)}px, ${y.toFixed(0)}px) translate(-50%, -100%)`); });
  }
}

/* ---------- little messages ---------- */
const SAYS = [['Love you!', 'hearts'], ['Over here!', 'stars'], ['Wait for me', 'dots'], ['Yay!', 'stars']], says = [null, null];
function say(who, k) {
  if (!SAYS[k] || !world || mode === 'title') return; says[who] = { k, t: 2.6 }; const p = world.players[who]; Sound.fx({ t: 'say', k, p: who }); view.plush[who].squash(4);
  view.burst(SAYS[k][1], p.x, p.y + 1.1, p.z, k === 2 ? 5 : 12, { c: k ? Looks.PASTEL : ['#ff5f86', '#ff9ab4', '#fff'], sp: 1.6, up: 2.2, s: 0.17, life: 1.2, g: k ? 3 : -0.4 });
}
Input.onemote = (i, k) => { if (mode !== 'play') return; if (online()) lobby.emote(k); else say(i, k); };
SAYS.forEach(([t], k) => { const b = document.createElement('button'); b.textContent = t; b.onpointerdown = e => { e.preventDefault(); if (lobby && online()) lobby.emote(k); }; $('emotes').append(b); });

const FLOOR = { meadow: 'soft', kitchen: 'hard', toybox: 'wood', forest: 'soft', sky: 'cloud' }, WOOD = /wood|plank|bridge|stump|log|train|block|seesaw/;
view.onstep = (i, look) => { if (mode !== 'play') return; const [a, b] = world.players, far = online() && i !== me ? Math.min(1, 6 / (6 + Math.hypot(a.x - b.x, a.z - b.z))) : 1; Sound.foot(WOOD.test(look) ? 'wood' : FLOOR[Levels[cur].id], far); };

/* ---------- ways of looking ---------- */
const setView = (i, m) => { view.setMode(i, m); save.view[i] = m; document.querySelectorAll('.vb').forEach((b, k) => { const t = View.VIEWS[save.view[k]]; if (b.textContent !== t) { b.textContent = t; b.setAttribute('aria-label', `${NAME[k]}'s view: ${t}. Press to change`); } }); };
const nextView = i => { if (online()) i = me; if (!world || !['play', 'pause'].includes(mode)) return; setView(i, (save.view[i] + 1) % View.VIEWS.length); store(); };
document.querySelectorAll('.vb').forEach((b, i) => { b.onclick = () => { nextView(i); b.blur(); }; }); Input.onview = nextView;
{ // drag anywhere on the picture to look round
  const held = new Map(), cv = $('c'); cv.addEventListener('pointerdown', e => { if (mode !== 'play') return; const v = views().find(v => e.clientX >= v.x && e.clientX < v.x + v.w && e.clientY >= v.y && e.clientY < v.y + v.h); if (!v) return; held.set(e.pointerId, [v.i, e.clientX, e.clientY]); try { cv.setPointerCapture(e.pointerId); } catch (x) { /* pointer already gone */ } });
  cv.addEventListener('pointermove', e => { const q = held.get(e.pointerId); if (!q) return; Input.drag(q[0], e.clientX - q[1], e.clientY - q[2]); q[1] = e.clientX; q[2] = e.clientY; }); for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) cv.addEventListener(t, e => held.delete(e.pointerId));
}

/* ---------- two devices ---------- */
const other = () => NAME[1 - me];
function endOnline() { if (lobby && lobby.role) lobby.leave(); if (link && link.role) link.stop(); sess = null; held = null; Input.solo = false; }
// Starting, restarting and changing worlds goes through whoever hosts, so both devices always do the same thing.
function go(i) { if (online()) lobby.ask('level', i); else start(i); }
const firstOpen = () => Math.max(0, Levels.findIndex(l => !save.won[l.id]));
function lobbyText(t, wait) { $('ostate').textContent = t; $('owait').hidden = !wait; }
const linkTrouble = () => link && { offline: 'Cannot reach the meeting point. Check the internet connection; trying again.', old: 'This browser cannot connect two devices. Try a newer one.' }[link.trouble];
function drawLobby() {
  if (mode !== 'online') return; const free = lobby && !lobby.dead && !lobby.role, busy = !!(link && link.role);
  if (link && link.role === 'guest' && free && lobby.hosts.length) { lobby.join(lobby.hosts[0].peer); return; } // the code has been typed already, nothing left to ask
  $('opick').hidden = !free || busy; $('onew').hidden = $('ojoin').hidden = !link || !free || busy; $('ocancel').hidden = !(lobby && (lobby.role || busy)); const waiting = link && link.role === 'host'; $('ocode').hidden = !waiting; if (waiting) $('ocode').querySelector('b').textContent = link.code;
  $('hosts').replaceChildren(...(free && !link ? lobby.hosts : []).map(h => { const b = el('button', `Join as ${NAME[1 - h.who]}. ${NAME[h.who]} is waiting for you`); b.className = 'big'; b.onclick = () => { lobby.join(h.peer); drawLobby(); }; return b; }));
  if (!lobby) return; if (lobby.dead) return lobbyText('The live connection closed. Reload the page to try again.');
  if (link) {
    if (busy && linkTrouble()) return lobbyText(linkTrouble(), true); if (link.role === 'host') return lobbyText(`You are ${NAME[lobby.who]}. Send your partner the link, or let them type this code under "Two devices":`, true);
    if (link.role === 'guest') return lobbyText(lobby.role === 'guest' ? 'Joining your partner' : link.trouble === 'away' ? `Nobody is waiting at ${link.code} yet. Is the code right, and does your partner have the game open? Still trying.` : `Looking for ${link.code}`, true); return lobbyText('Each on your own device, wherever you are.');
  }
  if (lobby.role === 'host') return lobbyText(`You are ${NAME[lobby.who]}. Now your partner opens this same game on their device, presses "Two devices", and joins you.`, true); if (lobby.role === 'guest') return lobbyText('Joining your partner', true);
  lobbyText(lobby.hosts.length ? 'Someone is waiting to play.' : 'One of you picks who to be. The other opens this same game on their own device and joins.');
}
const joinUrl = () => `${location.href.split('#')[0]}#join=${link.code}`;
async function shareCode() {
  const b = $('oshare'), url = joinUrl(); try { if (navigator.share && Input.isTouch()) { await navigator.share({ title: 'Button and Bean', text: 'Come and play Button and Bean with me', url }); return; } } catch (e) { if (e.name === 'AbortError') return; }
  try { await navigator.clipboard.writeText(url); b.textContent = 'Link copied'; } catch (e) { b.textContent = 'Read out the code instead'; } setTimeout(() => { b.textContent = 'Send the link'; }, 2500);
}
function dial(code) { code = Link.clean(code); if (!Link.valid(code)) { lobbyText(`A code has ${Link.LEN} letters and numbers. Have another look at it.`); return; } if (lobby.role) lobby.leave(); link.dial(code); $('ocodein').value = ''; $('ocodein').blur(); drawLobby(); }
const script = src => new Promise((ok, no) => { const s = el('script'); s.src = src; s.onload = ok; s.onerror = no; document.head.append(s); });
let asking = false;
async function openOnline(code) {
  back = 'title'; show('online'); drawLobby(); if (lobby && !lobby.dead) { if (typeof code === 'string') dial(code); return; } if (asking) return; asking = true; lobbyText('Connecting', true); let room = null;
  try { if (window.claude && window.claude.use) room = await window.claude.use('room'); } catch (e) { room = null; }
  if (!room && !(window.claude && window.claude.use)) try { if (!window.Peer) await script('lib/peerjs.min.js'); room = link = link || new Link(); link.onstate = () => { if (link.role === 'host') { save.code = link.code; store(); } drawLobby(); }; } catch (e) { room = null; } // an ordinary web address
  asking = false;
  if (!room) { lobbyText('Playing from two devices works when you both open this game on claude.ai while signed in. If your partner cannot open it, invite them from the Share menu first. Sharing one screen always works.'); return; }
  lobby = new Net.Lobby(room, {
    start(s, l, e, keep) { if (!Levels[l]) return; const w = s.begin(e, Levels[l], keep); sess = s; me = lobby.who; held = null; Input.solo = true; Game.epochAt = Date.now(); start(l, keep, w); controls(); },
    joined() { const h = held; held = null; if (h) lobby.launch(h.l, h.k); else lobby.launch(firstOpen(), null); },
    command(what, arg) { if (!online()) return; if (what === 'level' && Levels[arg]) lobby.launch(arg, null); else if (what === 'regroup') lobby.launch(cur, note()); else if (what === 'sync' && Date.now() - Game.epochAt > 3000) lobby.launch(cur, note()); },
    refused() { drawLobby(); lobbyText('That game has already started with someone else.'); }, closed() { if (online()) this.left(); drawLobby(); }, change: drawLobby, emote: say,
    left() { if (!sess) { drawLobby(); return; } held = { l: cur, k: note(), done: winT > 0 }; if (held.done) held = { l: Math.min(cur + 1, Levels.length - 1), k: null }; const host = lobby.role === 'host'; sess = null; ending = 0; $('ltext').textContent = host ? `${other()} is no longer connected. Your place is kept: when they open the game and join again, you carry on together.` : `${other()} is no longer connected. When they are back, look for their game again.`; $('lfind').hidden = host; show('left'); },
  }); if (link && typeof code === 'string') dial(code); else drawLobby();
}
const invited = () => { const m = /#join=(\w+)/.exec(location.hash); if (!m) return; history.replaceState(null, '', location.href.split('#')[0]); if (online()) return; endOnline(); titleScene(); openOnline(m[1]); }; addEventListener('hashchange', invited);
setInterval(() => { if (lobby) lobby.tick(); }, 33);
function netNote(dt) { // one quiet line under the bar when something is worth knowing
  const t = lobby.lost ? `Lost sight of ${other()}, waiting for them` : lobby.matePausing ? `${other()} is in the menu` : sess.waiting || !sess.heard ? `Waiting for ${other()}` : sess.ping > 350 ? 'Slow connection' : ''; noteT = t ? noteT + dt : 0; const shownT = noteT > 0.7 ? t : ''; if ($('net').textContent !== shownT) $('net').textContent = shownT; $('net').classList.toggle('on', noteT > 0.7);
}

/* ---------- loop ---------- */
const steer = i => { const n = Input.read(i), eyes = view.cams[i].mode === 2, a = view.heading(i, n.x, n.z), s = Math.sin(a), c = Math.cos(a), x = eyes ? n.x * 0.45 : n.x; return { x: x * c + n.z * s, z: n.z * c - x * s, jump: n.jump, power: n.power, hug: n.hug, look: { x: n.ox, y: n.oy, tx: n.tx, ty: n.ty, sx: n.x, sz: n.z, skip: view.cams[i].fly < 0.85 && !!(n.jump || n.x || n.z) } }; };
function stepOnline(dt) {
  const inp = [null, null]; inp[me] = mode === 'play' ? steer(me) : {}; acc = sess.update(dt, auto ? auto.next : inp[me]) * DT; if (sess.ran) Input.endFrame(); if (!sess.doneFor) clock += sess.ran * DT;
  if (sess.events.length) { view.events(sess.events); for (const e of sess.events) Sound.fx(e); sess.events.length = 0; } coins(); netNote(dt);
  if (sess.desync && !sess.doneFor && !sess.asked) { sess.asked = true; lobby.ask('sync'); }
  after(dt, sess && sess.doneFor); return inp;
}
function after(dt, done) {
  for (const q of says) if (q) q.t -= dt;
  if (introT > 0) { introT -= dt; if (introT <= 0.5) $('intro').classList.add('off'); }
  if (done && !winT) winT = 0.001; if (winT) { winT += dt; if (cur === Levels.length - 1 && winT > 0.8) ending = ending || 0.001; if (winT > (ending ? 5 : 1.7) && ['play', 'pause', 'worlds', 'controls'].includes(mode)) win(); }
}
function stepGame(dt) {
  const inp = auto ? null : FULL.map(steer);
  acc = Math.min(acc + dt, 0.1); let ran = false; while (acc >= DT) { acc -= DT; ran = true; world.step(auto ? auto.next() : inp); if (!world.done) clock += DT; } if (ran) Input.endFrame();
  if (world.events.length) { view.events(world.events); for (const e of world.events) { Sound.fx(e); if (e.t === 'coin') coins(); } world.events.length = 0; }
  after(dt, world.done); return inp;
}
function dance(dt) { // the last scene: round and round on the music box
  ending += dt; const e = world.exit; world.players.forEach((p, i) => { const a = ending * 0.9 + i * Math.PI; p.x = p.ox = e.x + Math.cos(a) * 0.75; p.z = p.oz = e.z + Math.sin(a) * 0.75; p.y = p.oy = e.y; p.vx = p.vy = p.vz = 0; p.ground = p.ground || world.cols[0]; p.yaw = p.oyaw = -a - Math.PI / 2; p.power = p.zip = p.pushing = false; p.stun = 0; });
  if (Math.random() < dt * 5) view.burst('hearts', e.x, e.y + 1.4, e.z, 1, { c: ['#ff5f86', '#ff9ab4', '#fff'], sp: 1.4, up: 1.6, s: 0.2, life: 2, g: -0.5 }); if (Math.random() < dt * 3) view.burst('stars', e.x + (Math.random() - 0.5) * 16, e.y + 5 + Math.random() * 4, e.z - 5, 14, { c: Looks.PASTEL, sp: 4, up: 3, s: 0.22, life: 1.4, g: 4 });
  $('hud').hidden = true; view.exit.rings.forEach(r => r.visible = false); const c = view.cams[0].cam, a = 0.5 + ending * 0.12, side = innerWidth > innerHeight ? 1.5 : 0, low = side ? 0 : 0.9; c.position.set(e.x + Math.sin(a) * 6.4, e.y + 2.1, e.z + Math.cos(a) * 6.4); c.lookAt(e.x - Math.cos(a) * side, e.y + 1.35 - low, e.z + Math.sin(a) * side);
}
function titleCam(dt, W, H) { const c = view.cams[0], cam = c.cam, t = view.time, tall = W < H, off = tall ? 0 : 1.75; c.look.set(0, 0, 3); cam.position.set(Math.sin(t * 0.18) * 0.5 - off * 0.55, 1.25, 7.9 + (tall ? 1.4 : 0)); cam.lookAt(-off * 0.75, tall ? 0.1 : 0.85, 3); }
const shown = vs => vs.length === 2 && view.joined ? [{ i: 0, x: 0, y: 0, w: innerWidth, h: innerHeight }] : vs; // split screen or, for a while, one picture
let menuHeld = true;
function padMenu() {
  const m = Input.menu(), any = m.up || m.down || m.ok || m.start; if (!any) { menuHeld = false; return; } if (menuHeld) return; menuHeld = true; Sound.boot(); if (m.start && (mode === 'play' || mode === 'pause')) return toggle(); if (mode === 'play') return;
  const box = mode === 'title' ? $('title') : $(mode), bs = [...box.querySelectorAll('button')].filter(b => !b.hidden), i = bs.indexOf(document.activeElement); if (m.ok) (bs[i] || bs[0]).click(); else bs[(i + (m.down ? 1 : -1) + bs.length) % bs.length].focus();
}
function toggle() { if (mode === 'play' && !winT) show('pause'); else if (mode === 'pause') show('play'); }
function frame(now) {
  requestAnimationFrame(frame); const real = (now - last) / 1000, dt = Math.min(0.1, real || 0.016); last = now; if (!world) return; padMenu();
  let inp = null; if (online()) inp = stepOnline(dt); else if (mode === 'play') inp = stepGame(dt); if (ending) dance(dt);
  const run = online() || mode === 'play' || mode === 'title' || (mode === 'online' && !held) || ending; if (run) view.sync((mode === 'play' || online()) && !ending ? acc / DT : 1, dt, { dance: ending ? 2 : mode === 'title' || mode === 'online' ? 1 : 0, fix: online() && !ending ? sess.fix : null });
  const W = innerWidth, H = innerHeight, vs = views();
  const game = vs.length === 2 || (online() && !ending);
  if (mode !== 'left' && !game) { const v = vs[0], cam = view.cams[0].cam; view.joined = false; view.join = 0; cam.aspect = v.w / v.h; cam.near = 0.1; cam.fov = cam.aspect < 0.8 ? 58 : 42; if (ending) cam.fov = 50; else titleCam(dt, W, H); cam.updateProjectionMatrix(); cam.updateMatrixWorld(); }
  if (mode !== 'left' && game) { const still = !(mode === 'play' || online()); for (const v of vs) view.follow(v.i, still ? 0 : dt, (inp && inp[v.i] && inp[v.i].look) || {}, v.w / v.h); if (vs.length === 2) view.together(still ? 0 : dt, vs, W, H); else { view.joined = false; view.join = 0; } for (const v of vs) view.cams[v.i].cam.updateMatrixWorld(); }
  Sound.rush(mode === 'play' && game ? Math.max(...vs.map(v => world.players[v.i].dead ? 0 : view.cams[v.i].rush || 0)) : 0);
  view.render(shown(vs), W, H); if (game || online()) hud(vs); pace(real);
}

// How much to draw: [effects 0 to 2, share of the full resolution]. Automatic keeps to the highest step that runs smoothly.
const LITE = Stage.LITE, STEPS = LITE ? [[1, 1], [1, 0.86], [1, 0.74], [0, 0.82], [0, 0.7], [0, 0.55]] : [[2, 1], [2, 0.78], [1, 1], [1, 0.78], [0, 1], [0, 0.72], [0, 0.55]], GFX = [['Automatic', LITE ? 1 : 0], ['High', 0], ['Medium', LITE ? 1 : 2], ['Low', LITE ? 3 : 4]];
let took = [], wait = 3, first = 0, good = 0, bads = 0, need = 8, capped = false;
function pace(real) {
  if (mode !== 'play' || Game.fixedQuality || save.gfx) return; if (introT > 3 || real > 0.5) { wait = 1; took = []; return; } if (wait > 0) { wait -= real; return; } took.push(real * 1000); if (took.length < 60) return;
  took.sort((a, b) => a - b); const ms = took[30], bad = ms > 19.5 || took[45] > 30; took = [];
  if (!bad) { bads = 0; if (++good >= need && step > 0 && !capped) { detail(step - 1); wait = 1; good = 0; first = 0; } return; } // room to spare: try one step up
  good = 0; if (capped || ++bads < 2) return; bads = 0; if (!first) first = ms; need = Math.min(120, need * 2); // one hiccup is not slowness; and the longer, the rarer we try going up
  if (step < STEPS.length - (ms > 36 ? 1 : 2)) { detail(step + 1); wait = 1; } // the last step is blurry: only for devices that are really stuck
  else if (ms > first * 0.92 && ms < 36) { capped = true; detail(GFX[0][1]); } // nothing helped: the device itself holds the picture rate down, as phones do to save power
}
function detail(n) { const q = STEPS[n], was = view.quality; step = n; view.stage.scale = q[1]; if (q[0] !== was) view.setQuality(q[0]); }
function graphics(n) { save.gfx = n; detail(GFX[n][1]); took = []; wait = 1; first = good = bads = 0; need = 8; capped = false; gfx(); }
function gfx() { $('gfx').textContent = `Graphics: ${GFX[save.gfx || 0][0].toLowerCase()}`; }

/* ---------- touch ---------- */
function buildTouch() {
  const box = $('touch'); box.replaceChildren(); views2().forEach((v, i) => {
    const h = el('div'); h.className = 'half'; Object.assign(h.style, { left: v.x + 'px', top: v.y + 'px', width: v.w + 'px', height: v.h + 'px' }); const t = Input.touch[v.i], s = el('div'), base = el('i'), nub = el('b'); s.className = 'pad stick'; base.append(nub); s.append(base); let id = null;
    const mv = e => { const r = base.getBoundingClientRect(), dx = (e.clientX - r.left - r.width / 2) / (r.width / 2), dy = (e.clientY - r.top - r.height / 2) / (r.height / 2), m = Math.max(1, Math.hypot(dx, dy)); t.x = Math.abs(dx) < 0.15 ? 0 : dx / m; t.z = Math.abs(dy) < 0.15 ? 0 : dy / m; nub.style.transform = `translate(${dx / m * 34}px, ${dy / m * 34}px)`; }, end = e => { if (e.pointerId !== id) return; id = null; t.x = t.z = 0; nub.style.transform = ''; };
    s.onpointerdown = e => { id = e.pointerId; s.setPointerCapture(id); mv(e); }; s.onpointermove = e => { if (e.pointerId === id) mv(e); }; s.onpointerup = s.onpointercancel = end; h.append(s);
    [['j', 'jump', 'Jump'], ['p', 'power', 'Power'], ['h', 'hug', 'Hug']].forEach(([c, k, n]) => { const b = el('div', n); b.className = 'tb ' + c; b.onpointerdown = e => { b.setPointerCapture(e.pointerId); t[k] = true; b.classList.add('on'); }; b.onpointerup = b.onpointercancel = () => { t[k] = false; b.classList.remove('on'); }; h.append(b); }); box.append(h);
  });
}
const views2 = () => { const m = mode, e = ending; mode = 'play'; ending = 0; const v = views(); mode = m; ending = e; return v; };
addEventListener('pointerdown', e => { Sound.boot(); if (e.pointerType === 'touch' && !Input.isTouch()) { Input.setTouch(true); document.body.classList.add('touching'); buildTouch(); $('touch').hidden = mode !== 'play'; } }, true);
addEventListener('keydown', e => { Sound.boot(); if (mode === 'play' || !/^Arrow/.test(e.code)) return; const box = mode === 'title' ? $('title') : $(mode), bs = [...box.querySelectorAll('button')].filter(b => !b.hidden), i = bs.indexOf(document.activeElement); bs[(i + (/Down|Right/.test(e.code) ? 1 : -1) + bs.length) % bs.length].focus(); e.preventDefault(); });
addEventListener('resize', () => { if (Input.isTouch()) buildTouch(); });
addEventListener('gamepadconnected', controls); addEventListener('gamepaddisconnected', () => { controls(); if (mode === 'play' && !online()) show('pause'); });
document.addEventListener('visibilitychange', () => { if (document.hidden && mode === 'play' && !winT && !online()) show('pause'); });

/* ---------- buttons ---------- */
document.addEventListener('click', e => { if (e.target.closest('button')) Sound.fx({ t: 'ui' }); });
$('play').onclick = () => start(firstOpen()); $('two').onclick = () => openOnline(); $('pick').onclick = () => { back = 'title'; listWorlds(); show('worlds'); };
$('how').onclick = () => { back = 'title'; controls(); show('controls'); }; $('how2').onclick = () => { back = 'pause'; controls(); show('controls'); };
document.querySelectorAll('[data-back]').forEach(b => b.onclick = () => { show(back); back = 'title'; }); $('swap').onclick = () => { Input.swap(); controls(); };
$('menu').onclick = toggle; $('resume').onclick = toggle; $('regroup').onclick = () => { if (online()) return lobby.ask('regroup'); world.regroup(); show('play'); }; $('restart').onclick = () => go(cur); $('pick2').onclick = () => { back = 'pause'; listWorlds(); show('worlds'); };
const home = () => { endOnline(); ending = 0; back = 'title'; titleScene(); show('title'); }; $('quit').onclick = $('home').onclick = $('lhome').onclick = home;
document.querySelectorAll('[data-be]').forEach(b => { b.onclick = () => { if (link) { save.code = link.open(save.code); store(); } lobby.host(+b.dataset.be); drawLobby(); }; }); $('ocancel').onclick = () => { endOnline(); drawLobby(); }; $('oshare').onclick = shareCode; $('ojoin').onsubmit = e => { e.preventDefault(); dial($('ocodein').value); }; $('oback').onclick = home;
$('lhere').onclick = () => { const h = held; start(h.l, h.k); }; $('lfind').onclick = () => { titleScene(); held = null; openOnline(); };
$('gfx').onclick = () => { graphics(((save.gfx || 0) + 1) % GFX.length); store(); };
$('next').onclick = () => { if (cur === Levels.length - 1) home(); else go(cur + 1); }; $('again').onclick = () => go(cur);
[['snd', 'sound', 'Sound'], ['mus', 'music', 'Music']].forEach(([id, k, n]) => { $(id).onclick = () => { const v = !Sound.st[k]; Sound.set(k, v); $(id).setAttribute('aria-pressed', v); $(id).textContent = `${n} ${v ? 'on' : 'off'}`; }; });
Input.onpause = toggle; Input.onlabels = () => { controls(); hintAt = ['', '']; }; Input.onblur = () => { if (mode === 'play' && !winT && !auto && !online()) show('pause'); };

const Game = window.Game = { start, view, get world() { return world; }, get mode() { return mode; }, get ending() { return ending; }, get session() { return sess; }, get lobby() { return lobby; }, get link() { return link; }, epochAt: 0, play: a => { auto = a; }, fixedQuality: false, draw: () => { const vs = views(); introT = 0; vs.forEach(v => view.cams[v.i].cam.updateMatrixWorld()); view.render(shown(vs), innerWidth, innerHeight); if (vs.length === 2 || online()) hud(vs); }, step: n => detail(n), get at() { return step; }, pace, graphics, quality: q => detail((LITE ? [3, 1, 0] : [4, 2, 0])[q]) };
view.setQuality(2); if (!GFX[save.gfx || 0]) save.gfx = 0; detail(GFX[save.gfx || 0][1]); gfx();
const boot = d => { titleScene(); show('title'); const k = d && Levels[d.lvl] && Net.cleanKeep(d); if (k) start(d.lvl, k); invited(); requestAnimationFrame(frame); };
const hot = window.claude && window.claude.hot; if (hot) hot.snapshot(() => !online() && (mode === 'play' || mode === 'pause') ? Object.assign({ lvl: cur }, note()) : {});
if (hot && hot.ready) hot.ready(boot); else boot(hot && hot.data);
}
