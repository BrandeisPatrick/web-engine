// Run the engine's map checks against the combined city. Most of the ordinary multi-city suites use
// city.json alone, so a new connection can pass them even when it stops inside the expanded outline.
import './helpers/dom-shim.mjs';
import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, rmdirSync, unlinkSync, writeFileSync } from 'node:fs';
import { freemem, tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { addCorridors } from '../samples/atlanta-drive/metro/index.js';
import { wayfinding } from '../samples/atlanta-drive/metro/places.js';
import { roadsideStores } from '../samples/atlanta-drive/metro/stores.js';
import { readMetro } from '../samples/atlanta-drive/tools/maps.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const map = name => readFileSync(join(root, 'samples/public/atlanta/map', name));
const metro = readMetro();
const data = addCorridors(JSON.parse(map('city.json')), metro, wayfinding(metro, true),
  null, roadsideStores(JSON.parse(map('sites.json')).sites, true)); // (the stores' driveways and car parks too)
// The suites start at the road nearest the middle of the map's box, and lay the ground's 5 m lattice from there. Their known
// places were found from the middle the map had when it ended at I-285: keep it, by a box as wide on both sides of it.
const MIDDLE = [2568.4, -827.8], box = data.bounds, half = [Math.max(MIDDLE[0] - box.minX, box.maxX - MIDDLE[0]), Math.max(MIDDLE[1] - box.minZ, box.maxZ - MIDDLE[1])];
data.bounds = { minX: MIDDLE[0] - half[0], minZ: MIDDLE[1] - half[1], maxX: MIDDLE[0] + half[0], maxZ: MIDDLE[1] + half[1] };
const scratch = mkdtempSync(join(tmpdir(), 'atlanta-drive-'));
const file = join(scratch, 'combined.json');
const suites = ['world-standard', 'road-overlaps', 'buried-roads', 'world-bridges', 'deck-barriers', 'road-smoothness', 'roadside', 'freeway-lanes'];
const terrain = join(root, 'samples/public/atlanta/map/terrain.bin.gz');
const failed = []; let ran = 0;
const flag = name => process.argv.find(a => a.startsWith(`--${name}=`))?.split('=')[1];
const jobs = +flag('jobs') || Math.max(1, Math.min(3, Math.floor(freemem() / 7e9)));
writeFileSync(file, JSON.stringify(data));
// Each suite builds the city for itself on its real hills: up to 7 GB each. --jobs=N of them at a time (default: what fits),
// --only=a,b some of them.
const run = suite => new Promise((done, fail) => {
  const child = spawn(process.execPath, [
    '--import', './test/helpers/dom-shim.mjs', 'test/' + suite + '.mjs', '--city=atlanta', '--map=' + file, '--terrain=' + terrain,
  ], { cwd: root }), out = [], t = Date.now();
  for (const s of [child.stdout, child.stderr]) s.on('data', d => out.push(d));
  child.on('error', fail);
  child.on('close', (status, signal) => {
    console.log(`\nAtlanta Drive · ${suite} (${((Date.now() - t) / 1000).toFixed(0)} s)\n${Buffer.concat(out)}`);
    if (status !== 0) failed.push(suite + (signal ? ` (killed by ${signal}: out of memory? fewer --jobs)` : ''));
    ran++;
    done();
  });
});
try {
  const queue = suites.filter(s => !flag('only') || flag('only').split(',').includes(s));
  await Promise.all(Array.from({ length: jobs }, async () => { while (queue.length) await run(queue.shift()); }));
} finally {
  unlinkSync(file);
  rmdirSync(scratch);
}
if (failed.length) throw Error('Failed on the combined city — ' + failed.join(', '));
console.log(`\nAll ${ran} Atlanta Drive map suites passed.`);
