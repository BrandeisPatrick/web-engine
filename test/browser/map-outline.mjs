// Pictures of a map that is not a square (city.json v2) on samples/dev/map-outline.html: the L-shaped
// test/fixtures/map-outline.json (or --map=<city.json>) from above, its reflex corner and a street's end at the edge,
// with the edge wall's colliders drawn red and the whole corner map (outline, uncharted land as paper) top left. Fails
// on a page error; otherwise look at the pictures (test/browser/out/map-outline/<view>.png).
//   node test/browser/map-outline.mjs [--map=path/to/city.json]
import fs from 'node:fs';
import path from 'node:path';
import { startVite, launchChrome, watchErrors, parseArgs, repoRoot, withTimeout } from './playwright.config.mjs';

const args = parseArgs();
const OUT = path.join(repoRoot, 'test/browser/out/map-outline');
fs.mkdirSync(OUT, { recursive: true });
const VIEWS = [ // bake frame: [camera, target]
  { name: 'above', pos: [0, 2100, 1], at: [0, 0, 0] },
  { name: 'corner', pos: [-420, 140, -420], at: [-100, 0, -100] },
  { name: 'street-end', pos: [690, 3, -446], at: [800, 1.5, -446] },
];
const vite = await startVite();
const browser = await launchChrome();
let failed = false;
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errors = watchErrors(page);
  await page.goto(`${vite.base}/dev/map-outline.html?w=1280&h=720${args.map ? `&map=/@fs${path.resolve(args.map)}` : ''}`);
  await withTimeout(page.waitForFunction(() => window.__mo && window.__mo.ready, null, { timeout: 180000 }), 200000, 'load')
    .catch((e) => { throw new Error(`${e.message}\n  ${errors.join('\n  ')}`); });
  for (const v of args.map ? VIEWS.slice(0, 1) : VIEWS) {
    await page.evaluate(([p, a]) => window.__mo.view(...p, ...a), [v.pos, v.at]);
    const file = path.join(OUT, `${v.name}.png`);
    await page.screenshot({ path: file });
    console.log(file);
  }
  console.log(JSON.stringify(await page.evaluate(() => window.__mo.stats())));
  if (errors.length) { failed = true; console.log(`errors:\n  ${errors.join('\n  ')}`); }
} finally {
  await browser.close();
  await vite.close();
}
if (failed) process.exit(1);
