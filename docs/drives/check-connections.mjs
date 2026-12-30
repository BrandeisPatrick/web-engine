// node docs/drives/check-connections.mjs [from-to ...] [--small] [--profile] [--size=844x475] [--capture=dir]
// Isolate each trip in a fresh browser. Keep going after failures so a long
// run can be repeated with just the affected directions.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { highways, highway, onward } from '../../samples/shared/drives/catalog.js';
import { parseArgs, parseSize } from '../../test/browser/playwright.config.mjs';

const options = parseArgs();
const check = fileURLToPath(new URL('./check-highway.mjs', import.meta.url));
const cases = [
  ['atlanta-nyc', 'crossover', 'nyc-broadway', '--retry'],
  ['atlanta-chicago', 'v8-coupe', 'chi-el', '--touch'],
  ['miami-atlanta', 'v8-coupe', 'atl-peachtree'],
  ['miami-nyc', 'pickup-crew', 'nyc-hudson', '--retry', '--touch'],
  ['nyc-chicago', 'pickup-crew', 'chi-lake', '--full'],
  ['chicago-nyc', 'saloon', 'nyc-bridges', '--retry', '--drop'],
  ['nyc-miami', 'crossover', 'mia-causeway'],
  ['nyc-atlanta', 'saloon', 'atl-skyline', '--retry'],
  ['miami-chicago', 'saloon', 'chi-lantern', '--touch', '--retry'],
  ['atlanta-miami', 'pickup-crew', null, '--full'],
  ['chicago-atlanta', 'pickup-crew', 'atl-lightshow', '--touch', '--fallback', '--retry', '--reset', '--drop'],
  // Tap through a real cold load, including the longest automatic trip.
  ['chicago-miami', 'saloon', 'mia-ocean', '--approach=chi-lake', '--touch', '--full'],
];
const ids = cases.map(([id]) => id);
assert.deepEqual(ids.sort(), highways.flatMap(([a, b]) => [a + '-' + b, b + '-' + a]).sort());
for (const id of options._) assert.ok(ids.includes(id), 'Unknown direction ' + id);
const failed = [], size = parseSize(options.size || '844x475');
for (const [id, car, drive, ...flags] of cases) {
  const [from, to] = id.split('-'), trip = highway(from, to);
  if (drive) assert.ok(onward(trip, drive), id + ' must arrive at a drive in ' + to);
  if (options._.length && !options._.includes(id)) continue;
  const args = ['--from=' + from, '--to=' + to, '--car=' + car, '--size=' + size.w + 'x' + size.h, ...flags];
  if (drive) args.push('--drive=' + drive);
  if (options.small) args.push('--small');
  if (options.profile) args.push('--profile');
  if (options.capture) args.push('--capture=' + options.capture + '/' + id);
  console.log('Checking', id, ...args);
  const result = spawnSync(process.execPath, [check, ...args], { stdio: 'inherit' });
  if (result.status !== 0) failed.push(id);
}
if (failed.length) {
  console.error('Failed directions', ...failed);
  process.exitCode = 1;
}
