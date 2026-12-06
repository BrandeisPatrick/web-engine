// Pictures of freeway merges, exits and lane tapers (world/RoadMerges.js) on samples/dev/road-merges.html: the merge,
// the exit and the lane drop of test/fixtures/road-merges.json (on the ground and on decks) and a merge and an exit of a
// real city.json, from above and from a driver's eye, after and (with --base) before. Not a pass / fail check: look at
// the pictures (test/browser/out/road-merges/<map>-<view>-<after|before>.png).
//   node test/browser/road-merges.mjs [--city=path/to/city.json --merge=x,z --exit=x,z] [--base=path/to/old/src] [--only=map]
import fs from 'node:fs';
import path from 'node:path';
import { startVite, launchChrome, watchErrors, parseArgs, repoRoot, withTimeout } from './playwright.config.mjs';

const args = parseArgs();
const OUT = path.join(repoRoot, 'test/browser/out/road-merges');
fs.mkdirSync(OUT, { recursive: true });
const fixture = JSON.parse(fs.readFileSync(path.join(repoRoot, 'test/fixtures/road-merges.json'), 'utf8'));

/** Main carriageway direction (traffic) and half width at node (x, z) of a city.json's oneway motorway / trunk. */
function mainAt(map, x, z) {
  for (const r of map.roads) {
    if (!/^(motorway|trunk)$/.test(r.c) || !r.o) continue;
    const i = r.p.findIndex((p) => Math.hypot(p[0] - x, p[1] - z) < 1.5);
    if (i < 0) continue;
    const a = r.p[Math.max(0, i - 1)], b = r.p[Math.min(r.p.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    return { x: r.p[i][0], z: r.p[i][1], dx: (b[0] - a[0]) / l, dz: (b[1] - a[1]) / l, hw: ((r.l || 3) * 3.7) / 2, y: r.b ? 8 : 0 };
  }
  throw new Error(`no oneway motorway / trunk vertex at ${x}, ${z}`);
}
/** Views of a merge (gore upstream of the node, extra lane after it) or an exit (extra lane before the node, gore after
 *  it): above, and a driver's eye (merge: in the acceleration lane; exit, lane drop: in the right lane before it). */
function views(map, name, x0, z0, merge, y0 = null) {
  const m = mainAt(map, x0, z0), x = m.x, z = m.z, rx = -m.dz, rz = m.dx, y = y0 ?? m.y;
  const P = (along, right, up) => [x + m.dx * along + rx * right, y + up, z + m.dz * along + rz * right];
  return [
    { name: `${name}-above`, pos: P(merge ? -120 : -170, 32, 34), at: P(merge ? 20 : -10, 0, 0) },
    name === 'lanedrop' ? { name: `${name}-driver`, pos: P(-120, m.hw - 1.85, 1.25), at: P(60, m.hw - 3, 0.6) }
      : { name: `${name}-driver`, pos: merge ? P(5, m.hw + 1.85, 1.25) : P(-230, m.hw - 1.85, 1.25), at: merge ? P(150, m.hw, 0.6) : P(-60, m.hw + 2, 0.6) },
  ];
}
let sets = [
  { map: 'fixture', url: '', shots: [...views(fixture, 'merge', 0, 400, true), ...views(fixture, 'exit', 0, -100, false), ...views(fixture, 'lanedrop', 0, -500, true)] },
  { map: 'fixture-deck', url: '&deck=1', shots: [...views(fixture, 'merge', 0, 400, true, 8), ...views(fixture, 'exit', 0, -100, false, 8),
    { name: 'merge-below', pos: [45, 1.7, 470], at: [0, 7, 400] }] },
];
if (args.city) {
  const city = JSON.parse(fs.readFileSync(path.resolve(args.city), 'utf8')), xz = (s) => s.split(',').map(Number);
  const shots = [];
  if (args.merge) shots.push(...views(city, 'merge', ...xz(args.merge), true));
  if (args.exit) shots.push(...views(city, 'exit', ...xz(args.exit), false));
  sets.push({ map: path.basename(args.city, '.json'), url: `&map=/@fs${path.resolve(args.city)}`, shots });
}

if (args.only) sets = sets.filter((S) => S.map === args.only);
const vite = await startVite();
const browser = await launchChrome();
try {
  for (const engine of args.base ? ['after', 'before'] : ['after']) {
    const base = engine === 'before' ? `&base=/@fs${path.resolve(args.base)}` : '';
    for (const S of sets) {
      const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
      const errors = watchErrors(page);
      await page.goto(`${vite.base}/dev/road-merges.html?w=1280&h=720${S.url}${base}`);
      await withTimeout(page.waitForFunction(() => window.__rm && window.__rm.ready, null, { timeout: 180000 }), 200000, 'load')
        .catch((e) => { throw new Error(`${S.map} (${engine}): ${e.message}\n  ${errors.join('\n  ')}`); });
      await page.evaluate(() => window.__rm.run(25));
      for (const v of S.shots) {
        await page.evaluate(([p, a]) => window.__rm.view(...p, ...a), [v.pos, v.at]);
        const file = path.join(OUT, `${S.map}-${v.name}-${engine}.png`);
        await page.locator('canvas').screenshot({ path: file });
        console.log(file);
      }
      if (errors.length) console.log(`${S.map} (${engine}) errors:\n  ${errors.join('\n  ')}`);
      console.log(`${S.map} (${engine}):`, JSON.stringify(await page.evaluate(() => window.__rm.stats())));
      await page.close();
    }
  }
} finally {
  await browser.close();
  await vite.close();
}
