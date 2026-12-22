// node test/shots.js <outdir> <level|title> <seconds,seconds,...> [WxH] : plays a level with the scripted pair in the real page and takes pictures.
const { chromium } = require('playwright'), path = require('path');
(async () => {
  const [, , out, what, times, size] = process.argv, [W, H] = (size || '1280x720').split('x').map(Number);
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }), p = await b.newPage({ viewport: { width: W, height: H } });
  p.on('console', m => { if (['error', 'warning'].includes(m.type()) && !/GPU stall|deprecated|fonts|ERR_|Failed to load/.test(m.text())) console.log('console:', m.text().slice(0, 400)); }); p.on('pageerror', e => console.log('PAGE ERROR', e.message, (e.stack || '').split('\n')[1]));
  await p.route(/^https?:/, r => r.abort()); await p.addInitScript(() => { localStorage.setItem('button-and-bean', '{"gfx":3}'); });
  await p.goto('file://' + path.resolve(__dirname, '../index.html') + (process.env.HASH || '')); await p.addScriptTag({ path: path.join(__dirname, 'bots.js') });
  await p.evaluate(() => { Game.fixedQuality = true; Game.quality(1); });
  if (what === 'title') { await p.waitForTimeout(1500); await p.screenshot({ path: `${out}/title-${W}.png` }); }
  else {
    // Step the simulation by hand up to each moment, then let the page draw it.
    await p.evaluate(id => { Game.start(Levels.findIndex(l => l.id === id)); window.D = Bots.director(Game.world, id); window.N = 0; Game.play({ next: () => [{}, {}] }); window.requestAnimationFrame = () => 0; }, what);
    for (const t of times.split(',')) {
      const r = await p.evaluate(sec => { const w = Game.world; while (N < sec * 60 && !w.done) { w.step(D.next()); N++; if (N % 2 === 0) { Game.view.events(w.events); w.events.length = 0; Game.view.sync(1, 1 / 30, {}); const land = innerWidth >= innerHeight; [0, 1].forEach(i => Game.view.follow(i, 1 / 30, {}, land ? innerWidth / 2 / innerHeight : innerWidth / (innerHeight / 2))); } } return [N / 60, w.done]; }, +t);
      await p.evaluate(() => { document.getElementById('intro').style.display = 'none'; Game.draw(); }); await p.waitForTimeout(400); await p.screenshot({ path: `${out}/${what}-${t}.png` }); console.log(what, t, r.join());
    }
  }
  await b.close();
})();
