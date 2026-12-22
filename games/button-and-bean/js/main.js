/* Ties it together: menus, the loop, split screen, hints, saving. */
{
const $ = id => document.getElementById(id), { World, DT } = Sim, view = new View($('c')), FULL = [0, 1];
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches; view.calm = calm;
const POWERS = { cocoa: ['Button: frosty breath', 'Bean: warm breath'], magnet: ['Button: magnet that pulls', 'Bean: magnet that pushes'], moon: ['Button: lantern', 'Bean: lullaby'], ribbon: ['Both: grab stars', 'Both: reel yourself in'] };
const TINT = { meadow: ['#b5e893', '#5fa84a'], kitchen: ['#ffd0a8', '#a8623a'], toybox: ['#cfd3ff', '#7a78d8'], forest: ['#9fd8d2', '#2a5f86'], sky: ['#ffc6da', '#8a5fc0'] };
let mode = 'title', world = null, cur = 0, acc = 0, last = 0, clock = 0, hintAt = ['', ''], introT = 0, winT = 0, ending = 0, auto = null, back = 'title', step = 0, slow = 0, frames = 0;
let lobby = null, sess = null, me = 0, held = null, noteT = 0; // online: the pairing, the running session, who we are, where we were when the partner dropped out
const NAME = ['Button', 'Bean'], online = () => !!sess;
let save = { won: {}, best: {}, time: {}, last: 0 }; try { save = Object.assign(save, JSON.parse(localStorage.getItem('button-and-bean') || '{}')); } catch (e) { /* storage is optional */ }
const store = () => { try { localStorage.setItem('button-and-bean', JSON.stringify(save)); } catch (e) { /* storage is optional */ } };
const mins = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

/* ---------- screens ---------- */
const sheets = ['worlds', 'controls', 'pause', 'won', 'online', 'left'];
function show(m) {
  mode = m; $('title').hidden = m !== 'title'; $('hud').hidden = !['play', 'pause'].includes(m) && !(back === 'pause' && ['controls', 'worlds'].includes(m)); sheets.forEach(s => $(s).hidden = s !== m); $('touch').hidden = !(m === 'play' && Input.isTouch());
  $('emotes').hidden = !(online() && m === 'play'); if (lobby) { lobby.pausing = online() && !['play', 'won'].includes(m); lobby.say(); } if (m === 'pause') { $('ptitle').textContent = online() ? 'Menu' : 'Paused'; $('restart').textContent = online() ? 'Start this world again, both of us' : 'Start this world again'; }
  Input.capture = m === 'play'; const f = { title: 'play', pause: 'resume', won: 'next' }[m]; if (f) $(f).focus({ preventScroll: true }); else if (sheets.includes(m)) $(m).querySelector('button').focus(); else if (document.activeElement) document.activeElement.blur();
}
function titleScene() { world = new World(Levels[0]); for (let i = 0; i < 30; i++) world.step([{}, {}]); world.events.length = 0; view.load(world); Sound.song('title'); world.players.forEach((p, i) => { p.x = p.ox = i ? 0.62 : -0.62; p.z = p.oz = 3; p.yaw = p.oyaw = i ? -0.35 : 0.35; }); const won = Levels.filter(l => save.won[l.id]).length; $('play').textContent = won && won < 5 ? 'Keep going' : 'Play together'; }
function start(i, keep, w) {
  cur = i; world = w || new World(Levels[i]); acc = 0; clock = 0; Input.endFrame(); if (!w) endOnline(); $('net').hidden = !w; winT = ending = 0; hintAt = ['', '']; view.load(world); save.last = i; store();
  if (keep) { if (!w) world.resume(keep); clock = keep.clock || 0; } else if (!calm) view.cams.forEach(c => { c.fly = 1; });
  const l = Levels[i], box = $('intro'); box.querySelector('h2').textContent = l.name; box.querySelector('p').textContent = l.line; box.querySelector('ul').replaceChildren(...(POWERS[l.powers] || ['Button: plush bunny', 'Bean: plush frog']).map(t => el('li', t))); box.classList.toggle('off', !!keep); introT = keep ? 0 : 6; if (Input.isTouch()) buildTouch();
  coins(); Sound.song(l.id); show('play');
}
const el = (t, s) => { const e = document.createElement(t); if (s !== undefined) e.textContent = s; return e; };
const note = () => Object.assign(world.progress(), { clock });
const coins = () => { $('coins').textContent = `${world.got} of ${world.coins.length}`; };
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
  $('keys').replaceChildren(...['Button, the bunny', 'Bean, the frog'].map((n, i) => { if (online() && i !== me) return ''; const s = el('section'), d = el('dl'); [['move', 'Run'], ['jump', 'Jump, twice for a second hop'], ['power', 'Use your power'], ['hug', 'Hug, when you both hold it'], ...(Input.isTouch() ? [] : [['emote', 'Say something']])].forEach(([k, t]) => { const dt = el('dt'), dd = el('dd', t); dt.append(key(i, k)); d.append(dt, dd); }); s.append(el('h3', n), d); return s; }));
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
function hud(vs) {
  FULL.forEach(i => { $('h' + i).hidden = !vs.some(v => v.i === i); });
  vs.forEach(v => { const i = v.i;
    const h = $('h' + i), st = h.style; st.left = v.x + 'px'; st.top = v.y + 'px'; st.width = v.w + 'px'; st.height = v.h + 'px';
    const p = world.players[i], box = h.querySelector('.hint'); let best = '', bd = 1e9; for (const q of world.hints) { const d = Math.hypot(q.x - p.x, q.z - p.z); if (d < q.r && d / q.r < bd) { bd = d / q.r; best = q.text[i]; } }
    if (best !== hintAt[i]) { hintAt[i] = best; if (best) hintText(i, best); } box.classList.toggle('on', !!best && (introT < 1 || v.h > 640));
    // little pin that points to a partner who is out of view
    const o = world.players[1 - i], pin = h.querySelector('.mate'); v3.set(o.x, o.y + 0.7, o.z).project(view.cams[i].cam); const behind = v3.z > 1, out = behind || Math.abs(v3.x) > 1 || Math.abs(v3.y) > 1;
    pin.style.display = out && !o.dead && !(view.cams[i].fly > 0.1) ? 'block' : 'none'; if (out) { let x = behind ? -v3.x : v3.x, y = behind ? -v3.y : v3.y; const k = 1 / Math.max(Math.abs(x), Math.abs(y), 1e-3); x *= k; y *= k; pin.style.left = v.w / 2 + x * (v.w / 2 - 34) + 'px'; pin.style.top = v.h / 2 - y * (v.h / 2 - 34) + 'px'; pin.style.transform = `rotate(${Math.atan2(-y, x) * 180 / Math.PI + 135 - 0}deg)`; }
    // speech bubbles
    says.forEach((q, k) => { const b = h.querySelectorAll('.say')[k]; if (!q || q.t <= 0) { b.style.opacity = 0; return; } const g = view.plush[k].root.position; v3.set(g.x, g.y + 1.75, g.z).project(view.cams[i].cam); const away = v3.z > 1; b.textContent = SAYS[q.k][0]; b.style.opacity = Math.min(1, q.t * 3); b.style.left = Math.max(60, Math.min(v.w - 60, (away ? 0.5 : v3.x * 0.5 + 0.5) * v.w)) + 'px'; b.style.top = Math.max(110, Math.min(v.h - 20, (away ? 0.5 : 0.5 - v3.y * 0.5) * v.h)) + 'px'; });
  });
}

/* ---------- little messages ---------- */
const SAYS = [['Love you!', 'hearts'], ['Over here!', 'stars'], ['Wait for me', 'dots'], ['Yay!', 'stars']], says = [null, null];
function say(who, k) {
  if (!SAYS[k] || !world || mode === 'title') return; says[who] = { k, t: 2.6 }; const p = world.players[who]; Sound.fx({ t: 'say', k, p: who }); view.plush[who].squash(4);
  view.burst(SAYS[k][1], p.x, p.y + 1.1, p.z, k === 2 ? 5 : 12, { c: k ? Looks.PASTEL : ['#ff5f86', '#ff9ab4', '#fff'], sp: 1.6, up: 2.2, s: 0.17, life: 1.2, g: k ? 3 : -0.4 });
}
Input.onemote = (i, k) => { if (mode !== 'play') return; if (online()) lobby.emote(k); else say(i, k); };
SAYS.forEach(([t], k) => { const b = document.createElement('button'); b.textContent = t; b.onpointerdown = e => { e.preventDefault(); if (lobby && online()) lobby.emote(k); }; $('emotes').append(b); });

/* ---------- two devices ---------- */
const other = () => NAME[1 - me];
function endOnline() { if (lobby && lobby.role) lobby.leave(); sess = null; held = null; Input.solo = false; }
// Starting, restarting and changing worlds goes through whoever hosts, so both devices always do the same thing.
function go(i) { if (online()) lobby.ask('level', i); else start(i); }
const firstOpen = () => Math.max(0, Levels.findIndex(l => !save.won[l.id]));
function lobbyText(t, wait) { $('ostate').textContent = t; $('owait').hidden = !wait; }
function drawLobby() {
  if (mode !== 'online') return; const free = lobby && !lobby.dead && !lobby.role; $('opick').hidden = !free; $('ocancel').hidden = !(lobby && lobby.role);
  $('hosts').replaceChildren(...(free ? lobby.hosts : []).map(h => { const b = el('button', `Join as ${NAME[1 - h.who]}. ${NAME[h.who]} is waiting for you`); b.className = 'big'; b.onclick = () => { lobby.join(h.peer); drawLobby(); }; return b; }));
  if (!lobby) return; if (lobby.dead) return lobbyText('The live connection closed. Reload the page to try again.'); if (lobby.role === 'host') return lobbyText(`You are ${NAME[lobby.who]}. Now your partner opens this same game on their device, presses "Two devices", and joins you.`, true); if (lobby.role === 'guest') return lobbyText('Joining your partner', true);
  lobbyText(lobby.hosts.length ? 'Someone is waiting to play.' : 'One of you picks who to be. The other opens this same game on their own device and joins.');
}
let asking = false;
async function openOnline() {
  back = 'title'; show('online'); drawLobby(); if (lobby && !lobby.dead) return; if (asking) return; asking = true; lobbyText('Connecting', true); let room = null;
  try { if (window.claude && window.claude.use) room = await window.claude.use('room'); } catch (e) { room = null; } asking = false;
  if (!room) { lobbyText('Playing from two devices works when you both open this game on claude.ai while signed in. If your partner cannot open it, invite them from the Share menu first. Sharing one screen always works.'); return; }
  lobby = new Net.Lobby(room, {
    start(s, l, e, keep) { if (!Levels[l]) return; const w = s.begin(e, Levels[l], keep); sess = s; me = lobby.who; held = null; Input.solo = true; Game.epochAt = Date.now(); start(l, keep, w); controls(); },
    joined() { const h = held; held = null; if (h) lobby.launch(h.l, h.k); else lobby.launch(firstOpen(), null); },
    command(what, arg) { if (!online()) return; if (what === 'level' && Levels[arg]) lobby.launch(arg, null); else if (what === 'regroup') lobby.launch(cur, note()); else if (what === 'sync' && Date.now() - Game.epochAt > 3000) lobby.launch(cur, note()); },
    refused() { drawLobby(); lobbyText('That game has already started with someone else.'); }, closed() { if (online()) this.left(); drawLobby(); }, change: drawLobby, emote: say,
    left() { if (!sess) return; held = { l: cur, k: note(), done: winT > 0 }; if (held.done) held = { l: Math.min(cur + 1, Levels.length - 1), k: null }; const host = lobby.role === 'host'; sess = null; ending = 0; $('ltext').textContent = host ? `${other()} is no longer connected. Your place is kept: when they open the game and join again, you carry on together.` : `${other()} is no longer connected. When they are back, look for their game again.`; $('lfind').hidden = host; show('left'); },
  }); drawLobby();
}
setInterval(() => { if (lobby) lobby.tick(); }, 33);
function netNote(dt) { // one quiet line under the bar when something is worth knowing
  const t = lobby.lost ? `Lost sight of ${other()}, waiting for them` : lobby.matePausing ? `${other()} is in the menu` : sess.waiting || !sess.heard ? `Waiting for ${other()}` : sess.ping > 350 ? 'Slow connection' : ''; noteT = t ? noteT + dt : 0; $('net').textContent = noteT > 0.7 ? t : ''; $('net').classList.toggle('on', noteT > 0.7);
}

/* ---------- loop ---------- */
const steer = i => { const n = Input.read(i), a = view.cams[i].yaw, s = Math.sin(a), c = Math.cos(a); return { x: n.x * c + n.z * s, z: n.z * c - n.x * s, jump: n.jump, power: n.power, hug: n.hug, ox: n.ox, oy: n.oy, skip: view.cams[i].fly < 0.85 && !!(n.jump || n.x || n.z) }; };
function stepOnline(dt) {
  const inp = [null, null]; inp[me] = mode === 'play' ? steer(me) : { ox: 0, oy: 0 }; acc = sess.update(dt, auto ? auto.next : inp[me]) * DT; if (sess.ran) Input.endFrame(); if (!sess.doneFor) clock += sess.ran * DT;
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
  if (mode !== 'left') vs.forEach(v => { const a = v.w / v.h, cam = view.cams[v.i].cam; if (vs.length === 1 && (!online() || ending)) { cam.aspect = a; cam.fov = a < 0.8 ? 58 : 42; if (ending) cam.fov = 50; else titleCam(dt, W, H); cam.updateProjectionMatrix(); cam.updateMatrixWorld(); } else { const n = (inp && inp[v.i]) || {}; view.follow(v.i, mode === 'play' || online() ? dt : 0, { x: n.ox, y: n.oy, skip: n.skip }, a); cam.updateMatrixWorld(); } });
  view.render(vs, W, H); if (vs.length === 2 || online()) hud(vs);
  // drop detail on slower machines
  if (mode === 'play' && real < 1) { frames++; slow += real; if (frames === 90 || slow > 3) { if (slow / frames > 0.0245 && step < STEPS.length - 1 && !Game.fixedQuality && !save.gfx) detail(step + 1); frames = slow = 0; } }
}

// How much to draw: [effects 0 to 2, share of the full resolution]. Automatic walks down this list until it runs smoothly.
const STEPS = [[2, 1], [2, 0.78], [1, 1], [1, 0.78], [0, 1], [0, 0.72]], GFX = [['Automatic', 0], ['High', 0], ['Medium', 2], ['Low', 4]];
function detail(n) { const q = STEPS[n], was = view.quality; step = n; view.stage.scale = q[1]; if (q[0] !== was) view.setQuality(q[0]); }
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
$('play').onclick = () => start(firstOpen()); $('two').onclick = openOnline; $('pick').onclick = () => { back = 'title'; listWorlds(); show('worlds'); };
$('how').onclick = () => { back = 'title'; controls(); show('controls'); }; $('how2').onclick = () => { back = 'pause'; controls(); show('controls'); };
document.querySelectorAll('[data-back]').forEach(b => b.onclick = () => { show(back); back = 'title'; }); $('swap').onclick = () => { Input.swap(); controls(); };
$('menu').onclick = toggle; $('resume').onclick = toggle; $('regroup').onclick = () => { if (online()) return lobby.ask('regroup'); world.regroup(); show('play'); }; $('restart').onclick = () => go(cur); $('pick2').onclick = () => { back = 'pause'; listWorlds(); show('worlds'); };
const home = () => { endOnline(); ending = 0; back = 'title'; titleScene(); show('title'); }; $('quit').onclick = $('home').onclick = $('lhome').onclick = home;
document.querySelectorAll('[data-be]').forEach(b => { b.onclick = () => { lobby.host(+b.dataset.be); drawLobby(); }; }); $('ocancel').onclick = () => { lobby.leave(); drawLobby(); }; $('oback').onclick = home;
$('lhere').onclick = () => { const h = held; start(h.l, h.k); }; $('lfind').onclick = () => { titleScene(); held = null; openOnline(); };
$('gfx').onclick = () => { save.gfx = ((save.gfx || 0) + 1) % GFX.length; store(); detail(GFX[save.gfx][1]); gfx(); };
$('next').onclick = () => { if (cur === Levels.length - 1) home(); else go(cur + 1); }; $('again').onclick = () => go(cur);
[['snd', 'sound', 'Sound'], ['mus', 'music', 'Music']].forEach(([id, k, n]) => { $(id).onclick = () => { const v = !Sound.st[k]; Sound.set(k, v); $(id).setAttribute('aria-pressed', v); $(id).textContent = `${n} ${v ? 'on' : 'off'}`; }; });
Input.onpause = toggle; Input.onlabels = () => { controls(); hintAt = ['', '']; }; Input.onblur = () => { if (mode === 'play' && !winT && !auto && !online()) show('pause'); };

const Game = window.Game = { start, view, get world() { return world; }, get mode() { return mode; }, get ending() { return ending; }, get session() { return sess; }, get lobby() { return lobby; }, epochAt: 0, play: a => { auto = a; }, fixedQuality: false, draw: () => { const vs = views(); introT = 0; vs.forEach(v => view.cams[v.i].cam.updateMatrixWorld()); view.render(vs, innerWidth, innerHeight); if (vs.length === 2 || online()) hud(vs); }, quality: q => detail([4, 2, 0][q]) };
view.setQuality(2); if (!GFX[save.gfx || 0]) save.gfx = 0; detail(save.gfx ? GFX[save.gfx][1] : matchMedia('(pointer: coarse)').matches ? 2 : 0); gfx();
const boot = d => { titleScene(); show('title'); const k = d && Levels[d.lvl] && Net.cleanKeep(d); if (k) start(d.lvl, k); requestAnimationFrame(frame); };
const hot = window.claude && window.claude.hot; if (hot) hot.snapshot(() => !online() && (mode === 'play' || mode === 'pause') ? Object.assign({ lvl: cur }, note()) : {});
if (hot && hot.ready) hot.ready(boot); else boot(hot && hot.data);
}
