// node test/browser.js [picture folder] : the real page in a real browser. Needs Playwright.
const { chromium } = require('playwright'), path = require('path'), assert = require('assert'); const out = process.argv[2];
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }); let bad = 0;
  const open = async (o, init) => { const c = await b.newContext(Object.assign({ viewport: { width: 640, height: 360 } }, o)), p = await c.newPage(); p.errs = []; p.on('pageerror', e => p.errs.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/ERR_|Failed to load/.test(m.text())) p.errs.push(m.text().slice(0, 300)); }); if (init) await p.addInitScript(init); await p.goto('file://' + path.resolve(__dirname, '../index.html')); await p.addScriptTag({ path: path.join(__dirname, 'bots.js') }); await p.evaluate(() => { Game.fixedQuality = true; Game.quality(0); }); return p; };
  const pos = (p, i) => p.evaluate(i => { const q = Game.world.players[i]; return { x: q.x, y: q.y, z: q.z, hug: q.hug, power: q.power }; }, i), mode = p => p.evaluate(() => Game.mode), shot = async (p, n) => out && p.screenshot({ path: `${out}/${n}.png` });
  const test = async (name, f, o, init) => { let p; try { p = await open(o, init); await f(p); assert.deepEqual(p.errs, []); console.log('ok   ' + name); } catch (e) { bad++; console.log('FAIL ' + name + '\n     ' + e.message.split('\n').slice(0, 4).join(' ')); if (p) await shot(p, 'fail-' + name.replace(/\W+/g, '-')).catch(() => {}); } if (p) await p.context().close(); };
  const until = (p, f, a) => p.waitForFunction(f, a, { timeout: 40000, polling: 50 });

  const jobs = [
    ['keyboard: both players move, jump and hug at the same time', async p => {
      await p.keyboard.press('Enter'); await until(p, () => Game.mode === 'play'); await p.waitForTimeout(300); const a = await pos(p, 0), c = await pos(p, 1);
      await p.keyboard.down('KeyW'); await p.keyboard.down('ArrowRight'); await p.keyboard.down('Space'); await until(p, () => Game.world.players[0].y > 0.5); await until(p, z => Game.world.players[0].z < z - 1.5, a.z); await until(p, x => Game.world.players[1].x > x + 1.5, c.x); for (const k of ['KeyW', 'ArrowRight', 'Space']) await p.keyboard.up(k);
      await p.keyboard.down('Slash'); await p.keyboard.down('Period'); await until(p, () => Game.world.players[1].hug && Game.world.players[1].power); await p.keyboard.up('Slash'); await p.keyboard.up('Period');
      await p.keyboard.press('Escape'); assert.equal(await mode(p), 'pause'); const t = await p.evaluate(() => Game.world.t); await p.waitForTimeout(300); assert.equal(await p.evaluate(() => Game.world.t), t, 'world must stand still while paused'); await shot(p, 'pause');
      await p.click('#regroup'); assert.equal(await mode(p), 'play'); const r = await pos(p, 0); assert(Math.abs(r.x + 0.9) < 0.2); await p.keyboard.press('Escape'); await p.click('#how2'); assert.equal(await mode(p), 'controls'); await shot(p, 'controls'); await p.click('#controls [data-back]'); assert.equal(await mode(p), 'pause'); await p.click('#mus'); await p.click('#quit'); assert.equal(await mode(p), 'title'); await p.click('#pick'); await shot(p, 'worlds'); await p.click('#list button:nth-child(4)'); assert.equal(await p.evaluate(() => Game.world.level.id), 'forest');
    }],
    ['gamepads: two pads drive two players, and the menu', async p => {
      await p.evaluate(() => { PAD[0].buttons[0].pressed = true; }); await until(p, () => Game.mode === 'play'); await p.evaluate(() => { PAD[0].buttons[0].pressed = false; PAD[0].axes[1] = -1; PAD[1].axes[0] = 1; PAD[1].buttons[0].pressed = true; }); await until(p, () => Game.world.players[0].z < 2 && Game.world.players[1].x > 2 && Game.world.players[1].y > 0.4);
      await p.evaluate(() => { PAD[0].axes[1] = 0; PAD[1].axes[0] = 0; PAD[1].buttons[0].pressed = false; }); await p.waitForTimeout(300); await p.evaluate(() => { PAD[0].buttons[9].pressed = true; }); await until(p, () => Game.mode === 'pause');
    }, {}, () => { const mk = i => ({ index: i, connected: true, axes: [0, 0, 0, 0], buttons: Array.from({ length: 16 }, () => ({ pressed: false, value: 0 })) }); window.PAD = [mk(0), mk(1)]; navigator.getGamepads = () => PAD; }],
    ['touch: sticks and buttons on each half', async p => {
      await p.touchscreen.tap(320, 10); await p.evaluate(() => Game.start(0)); await until(p, () => !document.getElementById('touch').hidden); const n = await p.locator('.stick').count(); assert.equal(n, 2);
      await p.evaluate(() => { const s = document.querySelectorAll('.stick')[1], r = s.querySelector('i').getBoundingClientRect(); s.setPointerCapture = () => {}; s.dispatchEvent(new PointerEvent('pointerdown', { pointerId: 5, clientX: r.left + r.width / 2, clientY: r.top - 10, bubbles: true, pointerType: 'touch' })); const j = document.querySelectorAll('.tb.j')[0]; j.setPointerCapture = () => {}; j.dispatchEvent(new PointerEvent('pointerdown', { pointerId: 6, bubbles: true, pointerType: 'touch' })); });
      await until(p, () => Game.world.players[1].z < 2.5 && Game.world.players[0].y > 0.4); await shot(p, 'touch');
    }, { viewport: { width: 844, height: 390 }, hasTouch: true }],
    ['portrait window stacks the two views', async p => { await p.evaluate(() => Game.start(1)); await p.waitForTimeout(700); const r = await p.evaluate(() => ['h0', 'h1'].map(i => document.getElementById(i).getBoundingClientRect().toJSON())); assert(r[1].top > r[0].bottom - 1 && r[0].width === 400); await shot(p, 'portrait'); }, { viewport: { width: 400, height: 760 } }],
  ];
  // Each level start to finish in the page: win screen, saving, next world, ending.
  for (const id of ['meadow', 'kitchen', 'toybox', 'forest', 'sky']) jobs.push([`play through in the page: ${id}`, async p => {
    await p.evaluate(id => { Game.start(Levels.findIndex(l => l.id === id)); const w = Game.world, d = Bots.director(w, id); let n = 0; while (!w.done && n++ < 60 * 120) { w.step(d.next()); if (n % 4 === 0) { Game.view.events(w.events); w.events.length = 0; Game.view.sync(1, 1 / 15, {}); [0, 1].forEach(i => Game.view.follow(i, 1 / 15, {}, 0.9)); } } if (!w.done) throw new Error('did not finish'); Game.play({ next: () => [{}, {}] }); }, id);
    if (id === 'sky') { await until(p, () => Game.ending > 2); await shot(p, 'ending'); } await until(p, () => Game.mode === 'won'); await shot(p, 'won-' + id); assert(await p.evaluate(id => JSON.parse(localStorage.getItem('button-and-bean')).won[id], id)); await p.click('#next'); assert.equal(await mode(p), id === 'sky' ? 'title' : 'play');
  }]);
  // three at a time: the browser draws in software here
  const run = async () => { for (let j; (j = jobs.shift());) await test(...j); }; await Promise.all([run(), run(), run()]);
  await b.close(); process.exit(bad ? 1 : 0);
})();
