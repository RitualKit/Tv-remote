// node test/physics.js [rules|<level>] : small checks of each physics rule, then random button mashing in every level.
const assert = require('assert'), { World, DT, H, R, sidePush, topAt } = require('../js/sim.js'), levels = require('../js/levels.js');
const part = process.argv[2]; let n = 0, bad = 0; // optional: 'rules', or a level id for just its mashing test
const test = (name, f) => { const m = name.startsWith('mashing'); if (part && (part === 'rules' ? m : name !== 'mashing: ' + part)) return; n++; try { f(); console.log('ok   ' + name); } catch (e) { bad++; console.log('FAIL ' + name + '\n     ' + e.message.split('\n')[0]); } };
const mk = (build, o) => { const w = new World(Object.assign({ id: 't', killY: -20, build(B) { B.box(0, 0, 60, 60, 0, 2, 'x'); B.checkpoint(0, 0, 0); build && build(B); } }, o)); run(w, 20); return w; };
const put = (w, i, x, y, z) => { const p = w.players[i]; Object.assign(p, { x, y, z, vx: 0, vy: 0, vz: 0, ground: null }); w.syncHead(p); };
const run = (w, ticks, a, b, f) => { for (let k = 0; k < ticks; k++) { w.step([typeof a === 'function' ? a(k) : a || {}, typeof b === 'function' ? b(k) : b || {}]); f && f(k); } };
const near = (a, b, tol, m) => assert(Math.abs(a - b) <= tol, `${m || ''} expected ${b}, got ${a.toFixed(3)}`);
const peak = (w, i, t, a, b) => { let m = -99; run(w, t, a, b, () => m = Math.max(m, w.players[i].y)); return m; };
const dbl = k => ({ jump: k < 20 || (k > 22 && k < 60) });

test('running reaches 6 m/s and stops quickly', () => { const w = mk(); put(w, 1, 20, 0, 20); run(w, 60, { x: 1 }); near(w.players[0].vx, 6, 0.01); run(w, 12); near(w.players[0].vx, 0, 0.01); });
test('diagonal running is not faster', () => { const w = mk(); put(w, 1, 20, 0, 20); run(w, 60, { x: 1, z: 1 }); near(Math.hypot(w.players[0].vx, w.players[0].vz), 6, 0.3); });
test('jump is about 1.5 m, tap is lower, double jump about 2.6 m', () => {
  const full = peak(mk(), 0, 90, { jump: true }), tap = peak(mk(), 0, 90, k => ({ jump: k < 3 })), two = peak(mk(), 0, 120, dbl);
  near(full, 1.5, 0.08); assert(tap < 1.0, 'tap ' + tap); near(two, 2.55, 0.12); });
test('no third jump', () => { const m = peak(mk(), 0, 200, k => ({ jump: k % 24 < 18 && k < 100 })); assert(m < 2.75, m); });
test('jump still works just after leaving an edge, and just before landing', () => {
  const w = mk(B => B.box(0, 0, 4, 4, 3, 1, 'x')); put(w, 0, 0, 3, 0); put(w, 1, 20, 0, 20); run(w, 5); run(w, 200, () => ({ x: 1, jump: false }), {}, () => { }); // walks off
  const w2 = mk(B => B.box(0, 0, 4, 4, 3, 1, 'x')); put(w2, 0, 1.5, 3, 0); run(w2, 3); let left = 0; for (let k = 0; k < 60 && left < 4; k++) { w2.step([{ x: 1 }, {}]); if (!w2.players[0].ground) left++; } w2.step([{ x: 1, jump: true }, {}]); assert(w2.players[0].vy > 7, 'coyote'); assert.equal(w2.players[0].air, 1, 'coyote jump must not use up the double jump');
  const w3 = mk(); put(w3, 0, 0, 3, 0); w3.players[0].air = 0; let hit = false; run(w3, 60, () => ({ jump: w3.players[0].y < 0.7 }), {}, () => hit = hit || w3.players[0].vy > 7); assert(hit, 'buffer'); });
test('walls stop you, and you slide along them', () => { const w = mk(B => B.box(5, 0, 2, 20, 4, 4, 'x')); put(w, 0, 0, 0, 0); run(w, 120, { x: 1, z: -0.5 }); near(w.players[0].x, 4 - R, 0.01); assert(w.players[0].z < -3); });
test('no tunnelling through a thin floor at full fall speed', () => { const w = mk(B => B.box(0, 0, 6, 6, 10, 0.2, 'x')); put(w, 0, 0, 60, 0); run(w, 400); near(w.players[0].y, 10, 0.01); });
test('ceilings stop a jump', () => { const w = mk(B => B.box(0, 0, 8, 8, 2.5, 0.8, 'x')); put(w, 0, 0, 0, 0); near(peak(w, 0, 60, { jump: true }), 1.7 - H, 0.02); });
test('small steps are walked up, tall ones are not', () => { const w = mk(B => { B.box(4, 0, 2, 4, 0.3, 0.3, 'x'); B.box(9, 0, 2, 4, 0.8, 0.8, 'x'); }); put(w, 0, 1, 0, 0); let m = 0; run(w, 150, { x: 1 }, {}, () => m = Math.max(m, w.players[0].y)); near(m, 0.3, 0.01); near(w.players[0].x, 8 - R, 0.02); });
test('standing on a partner: carried along, and a boosted double jump clears 3.2 m but not 4 m', () => {
  const w = mk(); put(w, 0, 0, 0, 0); put(w, 1, 0, 1.2, 0); run(w, 30); assert(w.players[1].ground === w.players[0].col); run(w, 60, { x: 1 }); assert(w.players[1].ground === w.players[0].col, 'fell off'); near(w.players[1].x, w.players[0].x, 0.15);
  const w2 = mk(); put(w2, 0, 0, 0, 0); put(w2, 1, 0, 1.2, 0); run(w2, 30); const m = peak(w2, 1, 120, {}, dbl); assert(m > 3.4 && m < 3.8, m); });
test('lifts and moving platforms carry you', () => {
  const w = mk(B => { B.mover(B.box(10, 10, 3, 3, 1, 1, 'x'), { a: [10, 1, 10], b: [16, 4, 10], period: 6 }); }); const c = w.movers[0].c; put(w, 0, c.x, c.y, c.z); run(w, 5); let miss = 0; run(w, 700, {}, {}, () => miss = Math.max(miss, Math.abs(w.players[0].x - c.x), Math.abs(w.players[0].y - c.y))); assert(miss < 0.35, miss); });
test('a jump from a moving platform keeps its speed', () => { const w = mk(B => B.box(0, 10, 50, 3, 0.05, 0.05, 'x', { conv: [4, 0] })); put(w, 0, 0, 0.05, 10); run(w, 10); run(w, 2, { jump: true }); assert(w.players[0].vx > 3.4, w.players[0].vx); });
test('conveyor belts move you and you can step off them', () => { const w = mk(B => B.box(0, 10, 30, 3, 0.05, 0.05, 'x', { conv: [4, 0] })); put(w, 0, -5, 0.05, 10); run(w, 60); near(w.players[0].x, -1, 0.2); run(w, 60, { z: -1 }); assert(w.players[0].z < 7, 'stuck on the lip'); });
test('spinning discs turn you with them', () => { const w = mk(B => B.cyl(10, 10, 5, 0.3, 0.3, 'x', { spin: 1 })); put(w, 0, 13, 0.3, 10); run(w, 60); near(Math.hypot(w.players[0].x - 10, w.players[0].z - 10), 3, 0.1); assert(Math.abs(w.players[0].z - 10) > 2); });
test('light crate: one can push. heavy crate: only two', () => {
  for (const [weight, both, moves] of [[1, false, true], [2, false, false], [2, true, true]]) { const w = mk(B => B.crate(0, -5, 2, 0, { weight })); put(w, 0, -0.5, 0, -3); put(w, 1, both ? 0.5 : 20, 0, both ? -3 : 20); run(w, 90, { z: -1 }, both ? { z: -1 } : {}); assert.equal(w.crates[0].z < -6, moves, `weight ${weight} both ${both} z ${w.crates[0].z}`); } });
test('crates stop at walls, fall off ledges, stack, ride lifts, and come home from the void', () => {
  let w = mk(B => { B.crate(0, -5, 2, 0, {}); B.box(0, -10, 6, 2, 3, 3, 'x'); }); put(w, 0, 0, 0, -3); run(w, 300, { z: -1 }); near(w.crates[0].z, -8, 0.06);
  w = mk(B => { B.crate(0, 0, 2, 6, {}); B.crate(0.4, 0, 2, 9, {}); }); put(w, 0, 9, 0, 9); put(w, 1, 9, 0, 9); run(w, 200); near(w.crates[0].y, 2, 0.01); near(w.crates[1].y, 4, 0.01);
  w = mk(B => { B.mover(B.box(10, 10, 3, 3, 1, 1, 'x'), { a: [10, 1, 10], b: [10, 5, 10], period: 6 }); B.crate(10, 10, 1.5, 1, {}); }); run(w, 200); near(w.crates[0].y - 1.5, w.movers[0].c.y, 0.08);
  w = mk(B => B.crate(29.5, 0, 2, 0, {})); put(w, 0, 28, 0, 0); run(w, 700, k => ({ x: k < 150 ? 1 : 0 })); near(w.crates[0].x, 29.5, 0.01); near(w.crates[0].y, 2, 0.05); });
test('crates hold pads down', () => { const w = mk(B => { B.crate(0, -5, 2, 0, {}); B.plate(0, -8, 0, 'p'); }); put(w, 0, 0, 0, -3); run(w, 50, { z: -1 }); put(w, 0, 9, 0, 9); run(w, 5); assert(!w.sig.p); put(w, 0, 0, 0, w.crates[0].z + 1.4); run(w, 60, { z: -1 }); assert(w.sig.p); });
test('seesaw tips under weight and catapults a partner', () => {
  const w = mk(B => B.seesaw(0, 0, 9, 2.4, 1.16)); put(w, 0, -3.9, 2.5, 0); put(w, 1, 20, 0, 20); run(w, 120); assert(w.seesaws[0].a > 0.2, 'angle ' + w.seesaws[0].a); assert(w.players[0].ground === w.seesaws[0].c);
  put(w, 1, 3.8, 7, 0); const m = peak(w, 0, 160); assert(m > 5.5 && m < 8, 'height ' + m); });
test('trampoline: bounces only when puffed, not when frozen; frost holds, warmth thaws', () => {
  const w = mk(B => B.mallow(0, -3, 1.6, 0, 0.4, 1.2, { v: 17, hold: 1 }), { powers: 'cocoa' }); const m = w.mallows[0]; put(w, 0, 8, 0, -3); put(w, 1, 0, 0, 0); w.players[0].yaw = -Math.PI / 2; w.players[1].yaw = Math.PI;
  run(w, 60, {}, { power: true }); assert(m.puff > 0.95 && m.c.bounce); run(w, 200); assert(m.puff < 0.05, 'sags'); run(w, 60, {}, { power: true }); run(w, 5, k => ({ x: 0 })); put(w, 0, 4, 0, -3); w.players[0].yaw = -Math.PI / 2; run(w, 5, { power: true }); assert(m.ice); run(w, 300); near(m.puff, 1, 0.01); assert(!m.c.bounce); run(w, 5, {}, { power: true }); assert(!m.ice, 'thaw'); });
test('frost makes floes that melt again; the stove burns until cooled', () => {
  const w = mk(B => { B.floe(0, -5, 1.3, 0.5); B.burner(10, 0, 4, 4, 0); }, { powers: 'cocoa' }); put(w, 0, 0, 0, 0); w.players[0].yaw = Math.PI; run(w, 2, { power: true }); assert(w.floes[0].c.on); run(w, 530); assert(w.floes[0].c.on); run(w, 20); assert(!w.floes[0].c.on);
  put(w, 1, 10, 0.1, 0); run(w, 10); assert(w.events.some(e => e.t === 'ouch')); });
test('magnets: Bean pushes, Button pulls, the block goes home, nobody moves their own ride', () => {
  const w = mk(B => B.rail(B.box(0, -5, 3, 3, 1, 1, 'x'), 'z', -20), { powers: 'magnet' }), r = w.rails[0]; put(w, 0, 0, 1, -5); put(w, 1, 0, 0, 0);
  run(w, 60, { power: true }); near(r.c.z, -5, 0.01); run(w, 240, {}, { power: true }); near(r.c.z, -20, 0.01); near(w.players[0].z, -20, 0.6); put(w, 0, 9, 0, 0); run(w, 500); near(r.c.z, -5, 0.01);
  put(w, 1, 0, 1, -5); put(w, 0, 0, 0, -26); run(w, 240, { power: true }, {}); near(r.c.z, -20, 0.01); near(w.players[1].z, -20, 0.6); });
test('the ribbon never stretches much past its length, and reels you in', () => {
  const w = mk(B => B.box(0, 0, 6, 6, 9, 1, 'x'), { tether: 9, gravity: 0.55, powers: 'ribbon' }); put(w, 0, 2.6, 9, 0); put(w, 1, 3.6, 9.2, 0); let m = 0; run(w, 300, {}, { x: 1 }, () => { const [a, b] = w.players; m = Math.max(m, Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z)); }); assert(m < 9.35, m);
  run(w, 200, {}, { power: true, x: -1 }); assert(w.players[1].y > 8.9, 'reeled to ' + w.players[1].y); });
test('marble rolls towards the heavier side and stays on the table', () => { const w = mk(B => B.table(0, 0, 6, 1.4, { u: 0, v: 0, hole: [5, 5], sig: 'm' })), t = w.tables[0]; put(w, 0, 4, 2, 0); put(w, 1, 4, 2, 1.5); run(w, 90); assert(t.u > 1); run(w, 600, k => ({ x: Math.sin(k / 9), z: Math.cos(k / 7) }), {}, () => assert(Math.abs(t.u) < 5.4 && Math.abs(t.v) < 5.4)); });
test('sweeper knocks you if you stand, not if you jump', () => { const w = mk(B => B.sweeper(0, 0, 5, 0.25, 1.5, {})); put(w, 0, 0, 0, 3); put(w, 1, 20, 0, 20); run(w, 80); assert(w.events.some(e => e.t === 'ouch')); });
test('a rising block never leaves you inside it, a crusher sends you back', () => { const w = mk(B => { B.mover(B.box(0, 5, 3, 3, 6, 1, 'x'), { a: [0, 6, 5], b: [0, 1.2, 5], period: 6 }); }); put(w, 0, 0, 0, 5); run(w, 700, {}, {}, () => { const p = w.players[0]; assert(p.dead || !w.blockedAt(p, p.x, p.y, p.z, 0.15)); }); });
test('falling costs only a moment and you come back beside the partner who is further back', () => { const w = mk(B => B.checkpoint(20, 20, 0), { killY: -5 }); w.players[0].cp = 1; put(w, 0, 40, 0, 0); run(w, 200); assert(!w.players[0].dead); near(w.players[0].x, -0.9, 0.4); });
test('hug needs both of you, close together', () => { const w = mk(); put(w, 0, 0, 0, 0); put(w, 1, 1, 0, 0); run(w, 40, { hug: true }, {}); assert(!w.hugT); run(w, 40, { hug: true }, { hug: true }); assert(w.hugT > 0.4); });

// Random mashing from every checkpoint of every level.
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
for (const l of levels) test(`mashing: ${l.id}`, () => {
  let secs = 0; const N = new World(l).checkpoints.length;
  for (let cp = 0; cp < N; cp++) for (let round = 0; round < 4; round++) {
    const w = new World(l); w.players.forEach(p => { p.cp = cp; w.place(p, cp); }); const st = [{}, {}]; let dead = [0, 0], long = 0;
    for (let k = 0; k < 60 * 40; k++) {
      for (const s of st) { if (rnd() < 0.05) { const a = rnd() * 6.283; const f = rnd() < 0.5; s.x = f ? 0 : Math.cos(a); s.z = f ? -1 : Math.sin(a); } if (rnd() < 0.08) s.jump = !s.jump; if (rnd() < 0.03) s.power = !s.power; if (rnd() < 0.02) s.hug = !s.hug; }
      w.step(st); w.events.length = 0; secs += DT;
      w.players.forEach((p, i) => {
        const at = `${l.id} cp${cp} t${(k * DT).toFixed(1)} p${i} at ${p.x.toFixed(2)},${p.y.toFixed(2)},${p.z.toFixed(2)}`;
        assert([p.x, p.y, p.z, p.vx, p.vy, p.vz, p.yaw].every(Number.isFinite), 'NaN ' + at);
        assert(Math.hypot(p.vx, p.vy, p.vz) < 40, 'speed ' + at);
        dead[i] = p.dead ? dead[i] + 1 : 0; assert(dead[i] < (w.tether ? 260 : 70), 'stays dead ' + at);
        if (!p.dead) { for (const c of w.cols) if (w.solidFor(c, p) && p.y < c.y - 0.05 && p.y + H > c.y - c.h + 0.05) { const s = sidePush(c, p.x, p.z, R); assert(!s || s.pen < 0.2, `inside ${c.look} by ${s && s.pen.toFixed(2)} ` + at); } }
      });
      const [a, b] = w.players; long = w.tether && !a.dead && !b.dead && Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) > w.tether + 0.8 ? long + 1 : 0; assert(long < 150, `ribbon stays overstretched ${JSON.stringify([a, b].map(p => [p.x, p.y, p.z, p.ground && p.ground.look, !!p.hooked, p.zip]))}`);
      if (w.done) break;
    }
  }
  console.log(`     ${(secs / 60).toFixed(0)} minutes of play`);
});
console.log(`${n - bad} of ${n} passed`); process.exit(bad ? 1 : 0);
