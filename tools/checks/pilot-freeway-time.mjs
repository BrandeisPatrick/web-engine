// What the pilot's freeway part costs: ms per frame (the bench harness with its live hooks), draws and triangles at the
// fw-* views of data/atlanta-pilot-cars.json, with and without ?pilot, alternated over two rounds. A measurement, no
// verdict: run it as one job of the main GPU queue under quiet.sh. Written 2026-12-16 and not run yet.
//   node tools/checks/pilot-freeway-time.mjs <desktop|mobile> <out.json>
import fs from 'node:fs';
import { openPage } from './lib.mjs';
const [quality, out] = process.argv.slice(2);
const shots = JSON.parse(fs.readFileSync(new URL('./data/atlanta-pilot-cars.json', import.meta.url), 'utf8')).filter((x) => x.name.startsWith('fw-'));
const res = {};
for (const round of [1, 2]) for (const side of ['off', 'on']) {
  const { page, close } = await openPage('atlanta-drive', `autostart=1&quality=${quality}&nostream=1&notraffic${side === 'on' ? '&pilot=highway' : ''}`, { size: [1280, 800] });
  try {
    for (const sh of shots) {
      await page.evaluate((at) => { const g = window.__sample.game, o = g.world.offset; g.placeCar(at[0] - o.x, at[1] - o.z, -at[2] * Math.PI / 180); g.rig.snap(); }, sh.car);
      await page.waitForTimeout(2500);
      const ms = await page.evaluate(() => { const h = window.__sample; h.freeze(); const v = []; for (let i = 0; i < 3; i++) v.push(h.bench(24, { warmup: 12 })); h.resume && h.resume(); return v; });
      const info = await page.evaluate(() => window.__sample.info());
      (res[sh.name] ||= { off: [], on: [], draws: {} })[side].push(...ms); res[sh.name].draws[side] = info.drawCalls;
      console.log(round, side, sh.name, ms.map((x) => x.toFixed(2)).join(' '), 'draws', info.drawCalls, 'tris', info.triangles);
    }
  } finally { await close(); }
}
fs.writeFileSync(out, JSON.stringify(res, null, 1));
