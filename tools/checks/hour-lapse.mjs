// the pilot's start view in play with the clock running (?clock=4: a day in 4 minutes), a picture at six hours
const { openPage } = await import('./lib.mjs');
const [prefix, tier = 'desktop'] = process.argv.slice(2);
const { page, errors, close } = await openPage('atlanta', `autostart=1&pilot&notraffic&quality=${tier}&t=golden&clock=4`, { size: [1280, 800] });
const at = [17.6, 18.35, 18.8, 19.3, 20.2, 21.9];
for (const hr of at) {
  await page.waitForFunction((hr) => window.__sample.game.world.atmo.hours >= hr, hr, { timeout: 300000, polling: 100 });
  const f = `${prefix}-${hr.toFixed(2)}.png`;
  await page.screenshot({ path: f });
  const s = await page.evaluate(() => { const g = window.__sample.game; return { h: g.world.atmo.hours.toFixed(2), d: g.world.atmo.darkness.toFixed(2), cl: g.lampsClustered, clock: document.querySelector('.city-clock')?.textContent }; });
  console.log('lapse', f, JSON.stringify(s));
}
const pr = await page.evaluate(() => window.__sample.game.renderer.info.programs.length);
console.log('programs at the end', pr, 'errors', errors.slice(0, 3));
await close();
process.exit(0);
