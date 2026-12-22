// node test/net.js [rules|<level>] : two devices with a bad line between them play every level; both worlds must stay identical.
const assert = require('assert'), { World, sin, cos, atan2 } = require('../js/sim.js'), { Session, enc, dec, DELAY } = require('../js/net.js'), levels = require('../js/levels.js'), { scripts, Bot, director } = require('./bots.js'); let bad = 0; const only = process.argv[2] === 'rules' ? null : process.argv[2], rules = process.argv[2] === 'rules';
const test = (n, f) => { try { console.log('ok   ' + n + (f() || '')); } catch (e) { bad++; console.log('FAIL ' + n + '\n     ' + e.message.split('\n')[0]); } };
let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
if (!only) {
  test('own sin, cos and atan2 agree with the real ones', () => { for (let i = 0; i < 20000; i++) { const x = rnd() * 60 - 30, y = rnd() * 9 - 4.5, z = rnd() * 9 - 4.5; assert(Math.abs(sin(x) - Math.sin(x)) < 1e-8 && Math.abs(cos(x) - Math.cos(x)) < 1e-8 && Math.abs(atan2(y, z) - Math.atan2(y, z)) < 1e-7); } });
  for (const l of levels) test('save, wander off, restore, replay: same world, ' + l.id, () => {
    for (let cp = 0; cp < new World(l).checkpoints.length; cp += 2) { const w = new World(l); w.players.forEach(p => { p.cp = cp; w.place(p, cp); }); const st = [{}, {}], mash = () => st.map(s => { if (rnd() < 0.06) { s.x = rnd() * 2 - 1; s.z = rnd() * 2 - 1.4; } if (rnd() < 0.1) s.jump = !s.jump; if (rnd() < 0.04) s.power = !s.power; return Object.assign({}, s); });
      for (let r = 0; r < 25; r++) { for (let i = 0; i < 40; i++) w.step(mash()); const s = w.save(), plan = Array.from({ length: 90 }, mash); plan.forEach(i => w.step(i)); const h = w.hash(); for (let i = 0; i < 30; i++) w.step(mash()); w.load(s); plan.forEach(i => w.step(i)); assert.equal(w.hash(), h, `cp ${cp} round ${r}`); } } });
}
// Two devices on a line with delay, jitter and loss. feed(me, session) gives each side its buttons.
function play(l, delay, jitter, loss, feed, max) {
  const side = [0, 1].map(me => { const s = new Session(me); s.begin(1, l); return { s, input: feed(me, s), box: [], t: me ? 0 : 0.4, rate: me ? 1.002 : 1 }; }); let now = 0, roll = 0, most = 0;
  while (now < max && !side.every(d => d.s.doneFor)) { now += 1 / 60; side.forEach((d, i) => { if (now < d.t) return; const o = side[1 - i]; while (d.box.length && d.box[0].at <= now) d.s.receive(JSON.parse(d.box.shift().m)); d.s.update(d.rate / 60, d.input); d.s.events.length = 0; roll = Math.max(roll, d.s.rolled); assert(!d.s.desync, 'worlds drifted apart');
    if (Math.floor(now * 30) !== Math.floor((now - 1 / 60) * 30) && rnd() >= loss) { const m = JSON.stringify(d.s.message()); most = Math.max(most, m.length); o.box.push({ at: now + delay + rnd() * jitter, m }); o.box.sort((a, b) => a.at - b.at); } }); }
  // The agreed world must be exactly what one machine would have worked out from the same buttons.
  const n = Math.min(side[0].s.sure, side[1].s.sure), w = new World(l), at = {}; for (let t = 0; t < n; t++) { w.step([dec(side[0].s.mine[t]), dec(side[1].s.mine[t])]); if ((t + 1) % 60 === 0) at[t + 1] = w.hash(); } let seen = 0; for (const d of side) for (const [t, h] of d.s.hashes.values()) if (at[t] !== undefined) { assert.equal(h, at[t], 'differs from the offline run'); seen++; } assert(seen > 4);
  return { side, now, roll, most, w };
}
const LINES = [[0.03, 0.01, 0], [0.09, 0.04, 0.03], [0.2, 0.1, 0.12]];
for (const l of levels) if (!rules && (!only || only === l.id)) {
  // a finished run, written down button by button
  const w = new World(l), d = director(w, l.id), rec = []; while (!w.done && rec.length < 9000) { const n = rec.length < DELAY ? [{}, {}] : d.next(), c = n.map(enc); rec.push(c); w.step(c.map(dec)); }
  test(`recording finishes: ${l.id}`, () => assert(w.done));
  for (const [delay, jitter, loss] of LINES) test(`online: ${l.id}, ${delay * 1000} ms each way, ${loss * 100}% lost`, () => {
    const r = play(l, delay, jitter, loss, me => { let t = DELAY; return () => dec((rec[t++] || [enc({}), enc({})])[me]); }, 140); assert(r.side.every(q => q.s.doneFor), 'not finished'); assert.equal(r.w.deaths, w.deaths);
    return ` (${r.now.toFixed(0)} s, replayed up to ${r.roll} ticks, largest message ${r.most} bytes)`; });
}
// Bots that react to what their own, partly guessed, screen shows them. They cannot recover from a fall, so only count how far they get.
if (!rules) { let ok = 0, n = 0; for (const l of levels) if (!only || only === l.id) for (const [delay, jitter, loss] of LINES.slice(0, 2)) { n++; const r = play(l, delay, jitter, loss, (me, s) => { const b = [new Bot(s.world, 0), new Bot(s.world, 1)], run = scripts[l.id](s.world, b[0], b[1])[me](); return () => { const v = run.next(); return v.done ? b[me].out() : v.value; }; }, 110); const f = r.side.every(q => q.s.doneFor); ok += f; if (!f) console.log(`     reacting bots stopped in ${l.id} at ${delay * 1000} ms after ${r.w.deaths} falls`); } test(`reacting bots finished ${ok} of ${n}`, () => assert(ok >= n / 2)); }
process.exit(bad ? 1 : 0);
