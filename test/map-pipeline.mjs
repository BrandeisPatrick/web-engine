// The map pipeline (tools/map/run.mjs, docs/MAP_TOOLS.md) on a city of its own, with no network and no GPU: a copy of
// test/fixtures/map-outline.json with one map edit, in a temporary folder with its own cache (MAP_CACHE). Its status
// before a build; a dry run that writes nothing; a build that runs the edits and fit stages (the edit applied, stamps
// and reports written); a second build that runs none; the edits file changed in its text only (edits runs again, fit
// does not: city.json came out the same); a new edit (edits, then fit, which reads what edits wrote; a step on a way
// not in the map reported with its place); --force; --adopt (a city never built stamped as it is, its map untouched); a
// manifest with an option no stage has; the generated docs up to date; and status and a dry run on the four cities'
// manifests (read only).
//   node test/map-pipeline.mjs
import { applyMapEdits } from '../tools/map-edits.mjs';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
let failures = 0;
const check = (name, ok, detail = '') => { if (!ok) failures++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${!ok && detail !== '' ? `\n${detail}` : ''}`); };

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'map-pipeline-')), cache = path.join(tmp, 'cache', 'fixture');
const env = { ...process.env, MAP_CACHE: path.join(tmp, 'cache') };
const map = (...a) => { const r = spawnSync(process.execPath, ['tools/map/run.mjs', ...a], { cwd: root, env, encoding: 'utf8' }); return { code: r.status, out: `${r.stdout}${r.stderr}` }; };
const ran = (out) => [...out.matchAll(/^ {2}(\S+)\s+runs /gm)].map((m) => m[1]).join(',');
const json = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));
const write = (f, j) => fs.writeFileSync(f, JSON.stringify(j, null, 1));

// ---- the fixture city: its map, one edit (Short Street gets 3 lanes), a manifest with bake (opt-in) and design (pending)
fs.mkdirSync(path.join(tmp, 'map'));
const cityFile = path.join(tmp, 'map', 'city.json'), editsFile = path.join(tmp, 'map-edits.json'), manifest = path.join(tmp, 'city.manifest.json');
fs.copyFileSync(new URL('./fixtures/map-outline.json', import.meta.url), cityFile);
const edit = (n, way, why) => ({ says: 'two lanes', builds: `${n} lanes`, why, steps: [['lanes', n, way]] });
const edits = { about: 'test/map-pipeline.mjs', edits: [edit(3, 'residential -800,450>-100,450', 'a test')] };
write(editsFile, edits);
write(manifest, { v: 1, id: 'fixture', page: 'fixture', name: 'Fixture', frame: { lat: 0, lon: 0 }, map: path.join(tmp, 'map'),
  stages: { bake: { size: 1600 }, edits: { file: 'map-edits.json' }, design: {}, fit: {} } });
const road = (name) => json(cityFile).roads.find((r) => r.n === name);

try {
  let r = map(manifest, 'status');
  check('status before a build: edits and fit never built, fetch and bake opt-in, design pending', r.code === 0 && /edits\s+stale\s+never built/.test(r.out)
    && /fit\s+stale\s+never built/.test(r.out) && /fetch\s+opt-in/.test(r.out) && /bake\s+opt-in/.test(r.out) && /design\s+pending/.test(r.out), r.out);

  const before = fs.readFileSync(cityFile, 'utf8');
  r = map(manifest, 'build', '--dry-run');
  check('a dry run names the stages it would run and runs none', r.code === 0 && /edits\s+would run\s+never built: node tools\/map-edits\.mjs/.test(r.out)
    && /fit\s+would run\s+never built/.test(r.out) && ran(r.out) === '', r.out);
  check('a dry run writes nothing', fs.readFileSync(cityFile, 'utf8') === before && !fs.existsSync(cache));

  r = map(manifest, 'build');
  check('a build runs edits then fit', r.code === 0 && ran(r.out) === 'edits,fit', ran(r.out));
  check('the edit is applied', road('Short Street').l === 3, road('Short Street').l);
  check('each stage is stamped', ['edits', 'fit'].every((s) => fs.existsSync(path.join(cache, `${s}.json`))));
  const rep = json(path.join(cache, 'reports', 'edits.json'));
  check('each stage writes its report { stage, city, ok, counts, issues, ms }', ['stage', 'city', 'ok', 'counts', 'issues', 'ms'].every((k) => k in rep)
    && rep.stage === 'edits' && rep.city === 'fixture' && rep.ok && rep.counts.edits === 1 && rep.counts.skipped === 0 && fs.existsSync(path.join(cache, 'reports', 'fit.json')), JSON.stringify(rep));

  r = map(manifest, 'build');
  check('a second build runs no stage', r.code === 0 && ran(r.out) === '' && /0 stage\(s\) ran/.test(r.out), ran(r.out));
  r = map(manifest, 'status');
  check('status after it: every stage fresh', /edits\s+fresh/.test(r.out) && /fit\s+fresh/.test(r.out), r.out);

  edits.edits[0].why = 'a test, said again';
  write(editsFile, edits);
  r = map(manifest, 'build', '--dry-run');
  check('a dry run after an edits change: edits would run, and fit after it on what edits writes', /edits\s+would run .*map-edits\.json changed/.test(r.out)
    && /fit\s+would run .*city\.json changes before it/.test(r.out), r.out);
  r = map(manifest, 'build');
  check('the edits file changed in its text only: edits runs, fit does not (city.json came out the same)', r.code === 0 && ran(r.out) === 'edits', ran(r.out));

  edits.edits.push({ ...edit(1, 'secondary -450,-800>-450,800', 'a second test'), steps: [['lanes', 1, 'secondary -450,-800>-450,800'], ['drop', 'residential 1,2>3,4']] });
  write(editsFile, edits);
  r = map(manifest, 'build');
  check('a new edit: edits runs, then fit on the map it changed', r.code === 0 && ran(r.out) === 'edits,fit' && road('Cross Street').l === 1, ran(r.out));
  const rep2 = json(path.join(cache, 'reports', 'edits.json'));
  check('a step on a way not in the map is in the report with its place', rep2.counts.skipped === 1 && rep2.issues.length === 1 && String(rep2.issues[0].at) === '1,2', JSON.stringify(rep2.issues));
  check('and the build after it runs none', ran(map(manifest, 'build').out) === '');
  check('--force runs every stage', ran(map(manifest, 'build', '--force').out) === 'edits,fit');

  fs.rmSync(cache, { recursive: true });
  const kept = fs.readFileSync(cityFile, 'utf8');
  r = map(manifest, 'build', '--adopt');
  check('--adopt on a city never built stamps its stages as they are: nothing runs, the map is not rewritten', r.code === 0 && ran(r.out) === ''
    && /edits\s+adopted/.test(r.out) && /fit\s+adopted/.test(r.out) && fs.readFileSync(cityFile, 'utf8') === kept, r.out);
  check('and the build after it runs none', ran(map(manifest, 'build').out) === '' && /fit\s+fresh/.test(map(manifest, 'status').out));

  const bad = path.join(tmp, 'bad.manifest.json');
  write(bad, { ...json(manifest), stages: { fit: { width: 3 } } });
  r = map(bad, 'status');
  check('a manifest option no stage has is refused', r.code === 2 && /stages\.fit\.width is not an option of fit/.test(r.out), r.out);

  r = map('docs', '--check');
  check('docs/MAP_TOOLS.md is what the registry generates, every ready tool\'s script, proof and docs anchor exists', r.code === 0, r.out);

  const M = { buildings: [], roads: [{ c: 'motorway', p: [[0, 0], [100, 0]], w: 11.1, l: 3 }, { c: 'motorway', p: [[0, 20], [100, 20]], b: 1, ly: 1 }], piers: [] }, ring = [[0, -8], [100, -8], [100, 2], [0, 2]];
  const E = [{ says: '', builds: '', why: '', steps: [['width', 7.4, 'motorway 0,0>100,0'], ['viaduct', 8.3, 'motorway 0,20>100,20'], ['pier', ring]] }];
  const first = applyMapEdits(M, E), again = applyMapEdits(M, E);
  check('edits: a way\'s paved width, a viaduct\'s height, a pier under a shore road; run again, the pier is there once', M.roads[0].w === 7.4 && M.roads[0].l === 3 && M.roads[1].vh === 8.3 && M.piers.length === 1 && JSON.stringify(M.piers[0].p) === JSON.stringify(ring)
    && !first.some((l) => l.startsWith('skipped')) && again.some((l) => l.startsWith('skipped pier')), JSON.stringify([first, again]));

  for (const city of ['atlanta', 'chicago', 'miami', 'nyc']) {
    const s = map(city, 'status'), d = map(city, 'build', '--dry-run');
    check(`${city}: status and a dry run from its manifest`, s.code === 0 && d.code === 0 && /edits\s+(stale|fresh)/.test(s.out) && /fit\s+(would run|fresh)/.test(d.out)
      && ran(d.out) === '' && /fetch\s+opt-in/.test(s.out), `${s.out}\n${d.out}`);
  }
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}
console.log(failures ? `\n${failures} check(s) FAILED` : '\nall map pipeline checks passed');
process.exit(failures ? 1 : 0);
