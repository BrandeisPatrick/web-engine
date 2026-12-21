// Run the engine's map checks against the combined city. Most of the ordinary multi-city suites use
// city.json alone, so a new connection can pass them even when it stops inside the expanded outline.
import './helpers/dom-shim.mjs';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmdirSync, unlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gunzipSync } from 'node:zlib';
import { addCorridors } from '../samples/atlanta-drive/metro/index.js';
import { wayfinding } from '../samples/atlanta-drive/metro/places.js';

const root = fileURLToPath(new URL('../', import.meta.url));
const map = name => readFileSync(join(root, 'samples/public/atlanta/map', name));
const metro = JSON.parse(gunzipSync(map('metro.json.gz')));
const data = addCorridors(JSON.parse(map('city.json')), metro, wayfinding(metro, true));
const scratch = mkdtempSync(join(tmpdir(), 'atlanta-drive-'));
const file = join(scratch, 'combined.json');
const suites = ['world-standard', 'road-overlaps', 'buried-roads', 'world-bridges', 'deck-barriers', 'road-smoothness', 'roadside'];
const failed = [];
writeFileSync(file, JSON.stringify(data));
try {
  for (const suite of suites) {
    console.log('\nAtlanta Drive · ' + suite);
    const result = spawnSync(process.execPath, [
      '--import', './test/helpers/dom-shim.mjs', 'test/' + suite + '.mjs', '--city=atlanta', '--map=' + file,
    ], { cwd: root, stdio: 'inherit' });
    if (result.error) throw result.error;
    if (result.status !== 0) failed.push(suite);
  }
} finally {
  unlinkSync(file);
  rmdirSync(scratch);
}
if (failed.length) throw Error('Failed on the combined city — ' + failed.join(', '));
console.log(`\nAll ${suites.length} Atlanta Drive map suites passed.`);
