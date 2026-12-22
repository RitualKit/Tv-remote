// node test/run.js [level] [-v]
const { World, DT } = require('../js/sim.js'), levels = require('../js/levels.js'), { director } = require('./bots.js');
const only = process.argv[2] && !process.argv[2].startsWith('-') ? process.argv[2] : null, v = process.argv.includes('-v'); let bad = 0;
for (const l of levels) {
  if (only && l.id !== only) continue;
  const w = new World(l), d = director(w, l.id); let n = 0, last = '', err = null;
  while (!w.done && n < 60 * 240 && !err) {
    try { w.step(d.next()); } catch (e) { err = e.message; }
    n++;
    for (const e of w.events) if (['die', 'ouch', 'solve', 'checkpoint'].includes(e.t) && v) console.log('   ', (n * DT).toFixed(1), e.t, e.p ?? '', e.why || '', e.x.toFixed(1), e.y.toFixed(1), e.z.toFixed(1));
    w.events.length = 0; if (w.deaths && !err) err = 'someone fell';
  }
  const ok = w.done && !err; if (!ok) bad++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${l.id} ${(n * DT).toFixed(1)}s ${err || ''}`);
  if (!ok) d.bots.forEach(b => console.log(`     ${b.i ? 'Bean  ' : 'Button'} at ${b.p.x.toFixed(2)}, ${b.p.y.toFixed(2)}, ${b.p.z.toFixed(2)} ground=${b.p.ground ? b.p.ground.look || 'partner' : '-'} dead=${b.p.dead.toFixed(1)} : ${b.note}`));
}
process.exit(bad ? 1 : 0);
