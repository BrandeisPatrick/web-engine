// Run the engine's map checks against the combined city. Most of the ordinary multi-city suites use
// city.json alone, so a new connection can pass them even when it stops inside the expanded outline.
import './helpers/dom-shim.mjs';
import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, rmdirSync, unlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gunzipSync } from 'node:zlib';
import { unpackMap } from '../src/world/MapPack.js';
import { addCorridors } from '../samples/atlanta-drive/metro/index.js';
import { wayfinding } from '../samples/atlanta-drive/metro/places.js';
import { roadsideStores } from '../samples/atlanta-drive/metro/stores.js';

const root = fileURLToPath(new URL('../', import.meta.url));
const map = name => readFileSync(join(root, 'samples/public/atlanta/map', name));
const metro = unpackMap(JSON.parse(gunzipSync(map('metro.json.gz'))));
const data = addCorridors(JSON.parse(map('city.json')), metro, wayfinding(metro, true),
  null, roadsideStores(JSON.parse(map('sites.json')).sites, true)); // (the stores' driveways and car parks too)
const scratch = mkdtempSync(join(tmpdir(), 'atlanta-drive-'));
const file = join(scratch, 'combined.json');
const suites = ['world-standard', 'road-overlaps', 'buried-roads', 'world-bridges', 'deck-barriers', 'road-smoothness', 'roadside', 'freeway-lanes'];
const terrain = join(root, 'samples/public/atlanta/map/terrain.bin.gz');
const failed = [];
writeFileSync(file, JSON.stringify(data));
// Each suite builds the city for itself on its real hills. Three at a time: a world of this size takes about 1 GB.
const run = suite => new Promise((done, fail) => {
  const child = spawn(process.execPath, [
    '--import', './test/helpers/dom-shim.mjs', 'test/' + suite + '.mjs', '--city=atlanta', '--map=' + file, '--terrain=' + terrain,
  ], { cwd: root }), out = [], t = Date.now();
  for (const s of [child.stdout, child.stderr]) s.on('data', d => out.push(d));
  child.on('error', fail);
  child.on('close', status => {
    console.log(`\nAtlanta Drive · ${suite} (${((Date.now() - t) / 1000).toFixed(0)} s)\n${Buffer.concat(out)}`);
    if (status !== 0) failed.push(suite);
    done();
  });
});
try {
  const queue = suites.slice();
  await Promise.all([0, 1, 2].map(async () => { while (queue.length) await run(queue.shift()); }));
} finally {
  unlinkSync(file);
  rmdirSync(scratch);
}
if (failed.length) throw Error('Failed on the combined city — ' + failed.join(', '));
console.log(`\nAll ${suites.length} Atlanta Drive map suites passed.`);
