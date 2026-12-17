// The map toolchain's data contracts (docs/bigmaps/contracts.md): every committed file passed between the toolchain's
// stages, and from the toolchain to the engine, holds to its schema (tools/map/schemas/, tools/map/schema.mjs), and a
// broken copy of each fails naming the bad field. Files are found by where they live, not by a city list: the baked
// maps, each page folder's map files, the drives and shots, the budgets, the fixtures that are maps. A contract whose
// files exist only on another branch (must-keep, manifests, map costs, region files) is skipped with a note until they
// are here; its schema is still checked to resolve, and the plan's own examples of the manifest and the stage report
// are validated. A file that disagrees with its contract and is not this test's to change is listed in KNOWN.
//   node test/map-contracts.mjs
import fs from 'node:fs';
import { validate, loadSchema } from '../tools/map/schema.mjs';
import { longMap } from './fixtures/long-map.mjs';

const root = new URL('../', import.meta.url).pathname;
let failures = 0;
const check = (name, ok, detail = '') => { if (!ok) failures++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail !== '' ? `  (${detail})` : ''}`); };
const note = (s) => console.log(`NOTE  ${s}`);
const has = (f) => fs.existsSync(root + f);
const read = (f) => JSON.parse(fs.readFileSync(root + f, 'utf8'));
const dirs = (d) => fs.readdirSync(root + d, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => `${d}/${e.name}`);
const files = (d, re) => fs.readdirSync(root + d).filter((n) => re.test(n)).map((n) => `${d}/${n}`);

/**
 * Disagreements in files this test may not change, each with its errors exactly: printed as KNOWN. A new error fails,
 * and so does a known one that is gone (then drop it here). The list may only shrink.
 */
const KNOWN = {
  // the start is { name, x, z, h }, read so by samples/dev/long-map.js; the contract (MapData, the bake, area.json) is { name, p: [x, z], h }
  'test/fixtures/long-map.mjs': ['starts[0].p: missing', 'starts[0]: unknown field "x"', 'starts[0]: unknown field "z"'],
};

/** A broken copy per contract: break it in place, return the path the error must name. */
const BREAK = {
  city: (j) => { j.roads[0].c = 'freeway'; return 'roads[0].c'; },
  'map-edits': (j) => { j.edits[0].steps[0][0] = 'remove'; return 'edits[0].steps[0][0]'; },
  area: (j) => { j.parts[0].kind = 'zone'; return 'parts[0].kind'; },
  edges: (j) => { j.ends[0].type = 'wall'; return 'ends[0].type'; },
  routes: (j) => { j['zz-broken'] = [[0, 0], [1, '12']]; return '["zz-broken"][1][1]'; },
  shots: (j) => { j[0].fov = '60'; return '[0].fov'; },
  budgets: (j) => { const k = Object.keys(j.views)[0]; delete j.views[k].ms; return `views[${JSON.stringify(k)}].ms`; },
  'must-keep': (j) => { j.places[0].kind = 'tower'; return 'places[0].kind'; },
  manifest: (j) => { j.frame.lat = '33.76'; return 'frame.lat'; },
  'map-costs': (j) => { j.atlanta.km2 = 'large'; return 'atlanta.km2'; },
  'stage-report': (j) => { j.issues[0].at = [1155]; return 'issues[0].at'; },
  'regions-index': (j) => { j.region = '1024'; return 'region'; },
  region: (j) => { j.i = 0.5; return 'i'; },
};

/** Validate one instance and a broken copy of it (`make` returns a fresh parse). */
function contract(schema, name, make) {
  const S = loadSchema(schema), errs = validate(make(), S), known = KNOWN[name] || [];
  const extra = errs.filter((e) => !known.includes(e)), gone = known.filter((e) => !errs.includes(e));
  check(`${schema}: ${name}`, !extra.length && !gone.length, [...extra.slice(0, 5), ...gone.map((e) => `known, no longer seen: ${e}`)].join('; '));
  for (const e of known.filter((k) => errs.includes(k))) console.log(`KNOWN ${name}: ${e}`);
  const j = make(), at = BREAK[schema](j), bad = validate(j, S);
  check(`${schema}: ${name}, broken, fails naming ${at}`, bad.some((e) => e.startsWith(`${at}: `)), bad.slice(0, 2).join('; ') || 'it passed');
}
const each = (schema, list, why) => {
  for (const f of list) contract(schema, f, () => read(f));
  if (!list.length) (why ? note(`${schema}: ${why}`) : check(`${schema}: at least one file`, false, 'none found'));
};

// ---- every schema loads, and every $ref in it resolves (also for the contracts with no file on this branch)
const SCHEMAS = files('tools/map/schemas', /\.schema\.json$/).map((f) => f.replace(/^.*\/|\.schema\.json$/g, ''));
const doc = has('docs/bigmaps/contracts.md') ? fs.readFileSync(root + 'docs/bigmaps/contracts.md', 'utf8') : '';
for (const name of SCHEMAS) {
  const S = loadSchema(name), bad = [];
  const walk = (o) => { if (o && typeof o === 'object') for (const [k, v] of Object.entries(o)) { if (k === '$ref') { const [f, p = ''] = v.split('#'); if (!p.split('/').slice(1).reduce((x, q) => x && x[q], f ? loadSchema(f) : S)) bad.push(v); } else walk(v); } };
  walk(S);
  check(`schema ${name}: its refs resolve, and docs/bigmaps/contracts.md lists it`, !bad.length && doc.includes(`${name}.schema.json`), bad.length ? `unresolved ${bad.join(', ')}` : doc ? '' : 'no docs/bigmaps/contracts.md');
}

// ---- the committed files
const pages = dirs('samples');
each('city', dirs('samples/public').map((d) => `${d}/map/city.json`).filter(has));
each('city', ['test/fixtures/map-outline.json', 'test/fixtures/road-merges.json'].filter(has));
contract('city', 'test/fixtures/long-map.mjs', () => longMap({ km: 5, angle: 20 }));
each('map-edits', pages.map((d) => `${d}/map-edits.json`).filter(has));
each('area', pages.map((d) => `${d}/area.json`).filter(has));
each('edges', pages.map((d) => `${d}/edges.json`).filter(has));
each('routes', files('tools/checks/data', /-routes\.json$/));
each('shots', files('tools/checks/data', /-shots\.json$/));
{
  const shot = { name: 'cutting', cam: [3, -4.5, 4], look: [7, 0, 5], absolute: true };
  const schema = loadSchema('shots');
  check('a shot can use absolute elevations in a cutting', validate([shot], schema).length === 0);
  check('the absolute setting must be a boolean', validate([{ ...shot, absolute: 'true' }], schema).some(e => e.includes('absolute')));
}
each('budgets', ['bench/budgets.json']);
each('must-keep', pages.map((d) => `${d}/must-keep.json`).filter(has), 'no samples/<page>/must-keep.json on this branch (feat/map-inspect writes Atlanta\'s): skipped');
each('manifest', pages.map((d) => `${d}/city.manifest.json`).filter(has), 'no samples/<page>/city.manifest.json on this branch (feat/map-pipeline writes them): skipped');
each('map-costs', ['bench/map-costs.json'].filter(has), 'no bench/map-costs.json on this branch (feat/map-scale writes it): skipped');

// ---- the plan's own examples, for the contracts whose writer is not on this branch yet
contract('manifest', 'the plan\'s example (section 2)', () => ({
  v: 1, id: 'atlanta', page: 'atlanta-drive', name: 'Atlanta', frame: { lat: 33.7606, lon: -84.3905 }, map: 'samples/public/atlanta/map',
  stages: { bake: { area: 'area.json' }, edits: { file: 'map-edits.json' }, design: { module: 'design.mjs' }, fit: {}, align: {}, split: { region: 1024 } },
  world: { roads: { freeway: 'concrete', cut: { at: [1155.5, 650] }, rail: true, wear: true, markings: 'atlanta' }, edges: 'edges.json', streetKit: 'atlanta' },
  check: { mustKeep: 'must-keep.json', routes: 'routes.json', shots: 'shots.json', gates: { roadside: 'judged', rail: 'judged', 'real-map': 'counted' } },
  budget: { views: ['atlanta-drive', 'atlanta-drive-mobile'], costs: 'bench/map-costs.json' }, doc: 'DESIGN.md',
}));
contract('stage-report', 'the plan\'s shape (section 2)', () => ({
  stage: 'edits', city: 'atlanta', ok: true, counts: { edits: 35, skipped: 0 }, ms: 412,
  issues: [{ t: 'skipped drop motorway_link 10,-1284>9,-1083: not in the map', at: [10, -1284], way: 'motorway_link 10,-1284>9,-1083' }],
}));

// ---- region files: split as the split stage writes them, when the splitter is on this branch
if (has('tools/split-map.mjs')) {
  const { splitMap } = await import('../tools/split-map.mjs');
  for (const f of ['test/fixtures/map-outline.json', 'samples/public/atlanta/map/city.json'].filter(has)) {
    const { index, regions } = splitMap(read(f)), text = JSON.stringify(index);
    contract('regions-index', `${f} split`, () => JSON.parse(text));
    const [key, first] = regions.entries().next().value;
    contract('region', `${f} split, region ${key}`, () => JSON.parse(first));
    const bad = [...regions].filter(([, s]) => validate(JSON.parse(s), loadSchema('region')).length).map(([k]) => k);
    check(`region: ${f} split, all ${regions.size} region files`, !bad.length, bad.slice(0, 5).join(', '));
  }
} else note('regions-index, region: no tools/split-map.mjs on this branch (feat/map-regions writes it): skipped');

// ---- versions: a missing v reads as 1; a file reads at its contract's version and the one before, no other
{
  const S = loadSchema('city'), V = (v) => validate({ v, buildings: [], roads: [] }, S);
  check('versions: city.json reads v 1 (and a missing v) and v 2', !V(1).length && !V(2).length && !validate({ buildings: [], roads: [] }, S).length);
  check('versions: city.json v 3 and v 0 fail on v', [3, 0, '2'].every((v) => V(v).some((e) => e.startsWith('v: '))), V(3)[0]);
  const b = read('bench/budgets.json'); b.v = 2;
  check('versions: bench/budgets.json (a v 1 contract) fails as v 2', validate(b, loadSchema('budgets')).some((e) => e.startsWith('v: ')));
}

if (failures) { process.stdout.write(`${failures} failed\n`); process.exit(1); }
